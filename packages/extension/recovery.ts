import { settings, modelId, type Provider } from "../providers";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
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
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (fs.realpathSync(dir) !== dir) throw Error("Untrusted recovery directory");
  const file = path.join(dir, "history-" + hash(root) + ".json");
  function read() {
    if (!fs.existsSync(file)) return state.parse({});
    const stat = fs.lstatSync(file);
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
    fs.renameSync(tmp, file);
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
