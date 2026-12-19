import { createHash } from "node:crypto";
import {
  canonicalDirectory,
  regularFile,
  isDirectChild,
  pathKey,
  sameLocation,
} from "./paths";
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
  const dir = canonicalDirectory(root);
  const target = regularFile(file).file;
  for (const value of [root, dir, file, target]) {
    if (/secret|credential|password/i.test(value))
      throw Error("Outside approved sketch files");
  }
  if (
    !isDirectChild(dir, target) ||
    !/^[-\w.]+\.(ino|cpp|h)$/.test(pathKey(path.basename(target)))
  )
    throw Error("Outside approved sketch files");
  return { root: dir, file: target };
}
export function fresh(a: Context, b: Context) {
  if (
    !sameLocation(a.root, b.root) ||
    !sameLocation(a.file, b.file) ||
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
