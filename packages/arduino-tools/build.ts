import { stripVTControlCharacters } from "node:util";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { pathKey, relativeChild } from "../agent-core/paths";
import { hash, type Context } from "../agent-core/context";
import { preflight } from "./preflight";
import { retain } from "./retention";
import type { Cli } from "./cli";
// Compiler output may use Windows syntax even when parsed on another OS.
// Normalize only location data. Case in C++ identifiers remains significant.
function stableLocation(
  file: string | undefined,
  job: string | undefined,
  message: string,
) {
  const windows = [file, job].some(
    (value) => value && /^(?:[a-z]:[\\/]|[\\/]{2})/i.test(value),
  );
  const platform = windows
    ? "win32"
    : process.platform === "darwin"
      ? "darwin"
      : "linux";
  const key = (value: string) => pathKey(value, platform).replaceAll("\\", "/");
  let location = file && key(file);
  if (job) {
    if (file)
      location =
        relativeChild(job, file, platform)?.replaceAll("\\", "/") ?? location;
    const root = key(job)
      .replace(/\/$/, "")
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const separator = windows ? "[\\\\/]" : "/";
    const matcher = new RegExp(
      "(?<![\\w.\\\\/-])" +
        root.replaceAll("/", separator) +
        "(?=" +
        separator +
        "|$|[\\s:,'\"])((?:" +
        separator +
        "[\\w+.-]+)*)",
      platform === "linux" ? "g" : "gi",
    );
    message = message.replace(
      matcher,
      (_, suffix: string) =>
        "<build>" +
        (platform === "linux"
          ? suffix
          : suffix.replaceAll("\\", "/").toLowerCase()),
    );
  }
  return [location, message];
}
export function diagnose(line: string, job?: string) {
  line = stripVTControlCharacters(line).replace(/\r$/, "");
  const m = line.match(
    /^(.+?):(\d+)(?::(\d+))?:\s*(fatal error|error|warning):\s*(.*)/,
  );
  const msg = m?.[5] ?? line;
  const [stableFile, stableMessage] = stableLocation(m?.[1], job, msg);
  const severity =
    m?.[4] ?? (/^(?:.*?:\s*)?warning\b/i.test(line) ? "warning" : "error");
  const category = /\.h: No such file|file not found/i.test(msg)
    ? "missing header"
    : /platform|architecture|fqbn/i.test(msg)
      ? "core"
      : /undefined reference|overflow|too large/i.test(msg)
        ? "linker/memory"
        : /permission|executable|access denied/i.test(msg)
          ? "tool"
          : m
            ? "syntax/type"
            : "unknown";
  return {
    category,
    file: m?.[1],
    line: m ? Number(m[2]) : undefined,
    severity,
    message: msg,
    fingerprint: hash(
      JSON.stringify([
        category,
        severity,
        stableFile,
        m?.[2],
        m?.[3],
        stableMessage,
      ]),
    ),
    retryable: false,
  };
}
const result = z.object({
  success: z.boolean(),
  compiler_err: z.string().optional(),
  compiler_out: z.string().optional(),
  error: z.string().optional(),
  builder_result: z
    .object({
      used_libraries: z.unknown().optional(),
      board_platform: z.unknown().optional(),
      executable_sections_size: z.unknown().optional(),
    })
    .nullish(),
});
export function parse(out: string, err: string, job?: string) {
  const raw = result.safeParse(
    (() => {
      try {
        return JSON.parse(out);
      } catch {
        return null;
      }
    })(),
  );
  const r = raw.data;
  const log = stripVTControlCharacters(
    r
      ? [r.compiler_err, r.error, r.compiler_out, err]
          .filter(Boolean)
          .join("\n")
      : out + "\n" + err,
  ).replace(/\r\n?/g, "\n");
  return {
    success: r?.success === true,
    details: r?.builder_result,
    log,
    diagnostics: log
      .split("\n")
      .filter((l) =>
        /error|warning|undefined reference|permission denied|platform not installed/i.test(
          l,
        ),
      )
      .map((line) => diagnose(line, job))
      .sort(
        (a, b) =>
          Number(a.severity === "warning") - Number(b.severity === "warning") ||
          Number(!a.file) - Number(!b.file),
      ),
  };
}
export type Binary = { file: string; digest: string };
export function intact(b: Binary) {
  return (
    fs.existsSync(b.file) &&
    fs.lstatSync(b.file).isFile() &&
    hash(fs.readFileSync(b.file)) === b.digest
  );
}
export async function build(
  cli: Cli,
  c: Context,
  signal: AbortSignal,
  emit?: (s: string) => void,
) {
  signal.throwIfAborted();
  const { name, target } = preflight(c);
  const job = fs.mkdtempSync(path.join(cli.dir, "run-"));
  const sketch = path.join(job, name),
    dir = path.join(job, "output");
  let kept = false;
  try {
    fs.mkdirSync(sketch);
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(sketch, name + ".ino"), c.text);
    const { code, out, err } = await cli.compile(
      target,
      sketch,
      dir,
      signal,
      emit,
    );
    signal.throwIfAborted();
    preflight(c);
    const info = parse(out, err, job);
    const binaries = fs
      .readdirSync(dir)
      .filter((f) => f.startsWith(name + ".ino.") && /\.(hex|bin|elf)$/.test(f))
      .map((f) => path.join(dir, f))
      .filter((f) => fs.lstatSync(f).isFile() && fs.statSync(f).size > 0)
      .map((file) => ({ file, digest: hash(fs.readFileSync(file)) }));
    const ok =
      code === 0 &&
      info.success &&
      binaries.some((b) =>
        b.file.endsWith(
          name + ".ino." + (target.startsWith("arduino:avr:") ? "hex" : "bin"),
        ),
      );
    if (ok) {
      fs.rmSync(sketch, { recursive: true });
      retain(job, binaries);
      kept = true;
    }
    return {
      ...info,
      code,
      status: ok ? "BUILD_PASSED" : "FAILED",
      source: hash(c.text),
      target,
      binaries: ok ? binaries : [],
    };
  } finally {
    if (!kept) fs.rmSync(job, { recursive: true, force: true });
  }
}
