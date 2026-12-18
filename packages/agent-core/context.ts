import { createHash } from "node:crypto";
import { realpathSync, lstatSync } from "node:fs";
import path from "node:path";
export type Capability = "available" | "unsupported";
export type Context = {
  root: string;
  file: string;
  text: string;
  version: number;
  fqbn?: string;
  port?: string;
};
export interface HostAdapter {
  context(): Context;
  capability(name: string): Capability;
}
export type ToolResult<T> =
  { ok: true; value: T } | { ok: false; error: string; retryable: boolean };
export type Patch = { before: Context; after: string };
export const hash = (s: string | Buffer) =>
  createHash("sha256").update(s).digest("hex");
export function scoped(root: string, file: string) {
  if (
    !path.isAbsolute(root) ||
    realpathSync(root) !== root ||
    path.dirname(file) !== root ||
    !lstatSync(file).isFile() ||
    realpathSync(file) !== file ||
    !/^[-\w.]+\.(ino|cpp|h)$/.test(path.basename(file)) ||
    /secret|credential|password/i.test(file.slice(root.length))
  )
    throw Error("Outside approved sketch files");
}
export function fresh(a: Context, b: Context) {
  if (
    a.root !== b.root ||
    a.file !== b.file ||
    a.version !== b.version ||
    hash(a.text) !== hash(b.text) ||
    a.fqbn !== b.fqbn ||
    a.port !== b.port
  )
    throw Error("Stale approval. Review again.");
}
export class CliContext {
  capability(_name: string): Capability {
    return "unsupported";
  }
}
