import fs from "node:fs";
import path from "node:path";
import { canonicalDirectory } from "../agent-core/paths";
import { profile } from "./cli";
import { acquireProfile } from "./lock";
import { ToolError } from "./preflight";

// Legacy jobs have no completion marker. Require independent evidence of the
// compiler's private sketch copy and enumerate files instead of recursive rm.
function inspect(dir: string, name: string, cutoff: number) {
  if (!/^run-[a-zA-Z0-9]{6}$/.test(name)) return;
  const root = path.join(dir, name);
  const files: string[] = [],
    dirs: string[] = [],
    snapshot: string[] = [];
  let bytes = 0;
  function record(file: string, directory: boolean) {
    const stat = fs.lstatSync(file);
    if (
      stat.mtimeMs > cutoff ||
      (directory ? !stat.isDirectory() : !stat.isFile() || stat.nlink !== 1)
    )
      throw Error();
    snapshot.push(
      JSON.stringify([
        file,
        stat.dev,
        stat.ino,
        stat.size,
        stat.mtimeMs,
        stat.ctimeMs,
      ]),
    );
    if (directory) dirs.push(file);
    else {
      files.push(file);
      bytes += stat.size;
    }
    return stat;
  }
  try {
    record(root, true);
    if (fs.readdirSync(root).join() !== "output") return;
    const out = path.join(root, "output");
    record(out, true);
    const options = path.join(out, "build.options.json");
    if (record(options, false).size > 65536) return;
    const config = JSON.parse(fs.readFileSync(options, "utf8"));
    if (
      typeof config?.sketchLocation !== "string" ||
      path.dirname(config.sketchLocation) !== root ||
      !["arduino:avr:uno", "arduino:esp32:nano_nora"].includes(config.fqbn)
    )
      return;
    const base = path.basename(config.sketchLocation);
    if (!/^\w[\w-]*$/.test(base)) return;
    let generated = false;
    for (const item of fs.readdirSync(out).sort()) {
      const file = path.join(out, item);
      if (item === "build.options.json") continue;
      if (["core", "libraries", "sketch"].includes(item)) {
        record(file, true);
        for (const part of fs.readdirSync(file).sort()) {
          if (
            item === "core" &&
            part === "libb64" &&
            config.fqbn === "arduino:esp32:nano_nora"
          ) {
            const nested = path.join(file, part);
            record(nested, true);
            for (const object of fs.readdirSync(nested).sort()) {
              if (!/^c(?:en|de)code\.c\.[od]$/.test(object)) return;
              record(path.join(nested, object), false);
            }
            continue;
          }
          if (item === "sketch") {
            if (
              !part.startsWith(base + ".ino.") ||
              !/^cpp(?:\.o|\.d|\.merged(?:\.libsdetect\.d)?)?$/.test(
                part.slice(base.length + 5),
              )
            )
              return;
            generated = true;
          } else if (
            item !== "core" ||
            !/^(?:core\.a|[\w.-]+\.(?:cpp|c|S)\.[od])$/.test(part)
          )
            return;
          record(path.join(file, part), false);
        }
      } else {
        if (
          ![
            "compile_commands.json",
            "build_opt.h",
            "file_opts",
            "includes.cache",
            "libraries.cache",
            "partitions.csv",
          ].includes(item) &&
          !(
            item.startsWith(base + ".ino.") &&
            /^(?:with_bootloader\.|bootloader\.|partitions\.)?(?:elf|map|hex|bin|eep)$/.test(
              item.slice(base.length + 5),
            )
          )
        )
          return;
        record(file, false);
      }
    }
    if (generated)
      return {
        name,
        files,
        dirs: dirs.reverse(),
        bytes,
        snapshot: snapshot.join("\n"),
      };
  } catch {
    /* Skip unknown, linked or inaccessible entries. */
  }
}

export async function cleanOldBuilds(
  directory: string,
  signal: AbortSignal,
  confirm: (names: string[], bytes: number) => Promise<boolean>,
) {
  signal.throwIfAborted();
  if (!fs.lstatSync(directory).isDirectory())
    throw new ToolError("Expected an isolated profile directory.");
  const dir = canonicalDirectory(directory);
  profile(dir);
  const release = acquireProfile(dir);
  try {
    const cutoff = Date.now() - 86400000;
    const jobs = fs
      .readdirSync(dir)
      .map((n) => inspect(dir, n, cutoff))
      .filter((j) => j !== undefined);
    if (!jobs.length) return "No eligible legacy builds older than 24 hours.";
    if (
      !(await confirm(
        jobs.map((j) => j.name),
        jobs.reduce((n, j) => n + j.bytes, 0),
      ))
    )
      return "Cleanup declined.";
    signal.throwIfAborted();
    if (
      !fs.lstatSync(directory).isDirectory() ||
      canonicalDirectory(directory) !== dir
    )
      throw new ToolError("Profile changed. Start cleanup again.");
    for (const job of jobs) {
      const current = inspect(dir, job.name, cutoff);
      if (current?.snapshot !== job.snapshot)
        throw new ToolError("Build changed. Cleanup stopped.");
      for (const file of current.files) fs.unlinkSync(file);
      for (const folder of current.dirs) fs.rmdirSync(folder);
    }
    return "Removed " + jobs.length + " legacy builds.";
  } finally {
    release();
  }
}
