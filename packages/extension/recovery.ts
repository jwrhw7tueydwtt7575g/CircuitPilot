import { settings, modelId, type Provider } from "../providers";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  canonicalDirectory,
  pathKey,
  requireAbsolute,
} from "../agent-core/paths";
import { hash } from "../agent-core/context";
import type { Event } from "../agent-core/run";

const digest = z.string().regex(/^[0-9a-f]{64}$/);
const entry = z.object({
  workspace: digest,
  source: digest,
  stage: z.string().regex(/^[A-Z_]{1,32}$/),
  time: z.number(),
  count: z.number(),
  attempt: z.number(),
});
const state = z.object({
  provider: settings.shape.provider.default("Ollama"),
  model: z
    .string()
    .regex(/^[\w.:/-]{0,120}$/)
    .default(""),
  runs: z.array(entry).max(100).default([]),
});

export function recovery(dir: string, root: string) {
  requireAbsolute(dir);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  dir = canonicalDirectory(dir);
  const identity = path.isAbsolute(root) ? canonicalDirectory(root) : root;
  const file = path.join(dir, "history-" + hash(pathKey(identity)) + ".json");
  function read() {
    const stat = fs.lstatSync(file, { throwIfNoEntry: false });
    if (!stat) return state.parse({});
    if (!stat.isFile() || stat.size > 65536)
      throw Error("Invalid recovery file");
    return state.parse(JSON.parse(fs.readFileSync(file, "utf8")));
  }
  function save(value: z.infer<typeof state>) {
    const tmp = file + "." + randomUUID();
    fs.writeFileSync(tmp, JSON.stringify(state.parse(value)), {
      flag: "wx",
      mode: 0o600,
    });
    try {
      for (let attempt = 0; ; attempt++) {
        try {
          fs.renameSync(tmp, file);
          return;
        } catch (error) {
          if (
            process.platform !== "win32" ||
            attempt >= 3 ||
            !(
              error instanceof Error &&
              "code" in error &&
              (error.code === "EPERM" || error.code === "EBUSY")
            )
          )
            throw error;
          // Synchronous store. Give a transient file lock at most 70 ms in total.
          Atomics.wait(
            new Int32Array(new SharedArrayBuffer(4)),
            0,
            0,
            10 << attempt,
          );
        }
      }
    } finally {
      fs.rmSync(tmp, { force: true });
    }
  }
  return {
    read,
    model: (model: string, provider: Provider = "Ollama") =>
      save({ ...read(), model: modelId.parse(model), provider }),
    record: (e: Event) => {
      const previous = read();
      save({
        ...previous,
        runs: [...previous.runs, entry.parse(e)].slice(-100),
      });
    },
  };
}
