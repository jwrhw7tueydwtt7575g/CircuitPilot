import fs from "node:fs";
import path from "node:path";
import { hash } from "../agent-core/context";
import { ToolError } from "./preflight";

export function executableHash(file: string) {
  try {
    if (!path.isAbsolute(file) || fs.realpathSync(file) !== file) throw Error();
    const stat = fs.lstatSync(file);
    if (
      !stat.isFile() ||
      !stat.size ||
      stat.size > 256 * 1024 * 1024 ||
      (process.platform !== "win32" && stat.mode & 0o002)
    )
      throw Error();
    fs.accessSync(file, fs.constants.X_OK);
    return hash(fs.readFileSync(file));
  } catch {
    throw new ToolError(
      "Select a trusted executable at its real path. Check permissions and avoid symlinks or world-writable files.",
    );
  }
}
export function verifyExecutable(file: string, digest: string) {
  if (executableHash(file) !== digest)
    throw new ToolError(
      "Executable changed. Verify its origin and select it again.",
    );
}
