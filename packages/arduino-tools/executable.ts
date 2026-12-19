import fs from "node:fs";
import path from "node:path";
import { hash } from "../agent-core/context";
import { regularFile } from "../agent-core/paths";
import { ToolError } from "./preflight";

export function trustedExecutable(value: string) {
  try {
    const { file, stat } = regularFile(value);
    if (!stat.size || stat.size > 256 * 1024 * 1024) throw Error();
    if (process.platform !== "win32") {
      if (stat.mode & 0o002) throw Error();
      fs.accessSync(file, fs.constants.X_OK);
    } else if (
      path.extname(file) === "" &&
      [".exe", ".com"].some((ext) => fs.existsSync(file + ext))
    ) {
      // Windows process creation can append an extension to an unqualified name.
      throw Error();
    }
    return { file, digest: hash(fs.readFileSync(file)) };
  } catch {
    throw new ToolError(
      "Select a trusted executable at its real path. Check permissions and avoid symlinks or world-writable files.",
    );
  }
}
export function executableHash(file: string) {
  return trustedExecutable(file).digest;
}
export function verifyExecutable(file: string, digest: string) {
  const current = trustedExecutable(file);
  if (current.digest !== digest)
    throw new ToolError(
      "Executable changed. Verify its origin and select it again.",
    );
  return current.file;
}
