import { acquireProfile } from "./lock";
import { canonicalDirectory, isInside } from "../agent-core/paths";
import { trustedExecutable, verifyExecutable } from "./executable";
import { ToolError, fqbn } from "./preflight";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
const term = z.string().regex(/^[\w][\w .:-]{0,75}$/);
const tools = {
  listBoards: ["board", "list"],
  getBoardDetails: ["board", "details", "-b"],
  listCores: ["core", "list"],
  searchCore: ["core", "search"],
  installCore: ["core", "install"],
  listLibraries: ["lib", "list"],
  searchLibrary: ["lib", "search"],
  installLibrary: ["lib", "install", "--no-deps"],
  listMonitorSettings: ["monitor", "--describe", "-p"],
};
export type Tool = keyof typeof tools;
export const pins = [
  "arduino:avr@1.8.6",
  "Adafruit Unified Sensor@1.1.15",
  "DHT sensor library@1.4.6",
] as const;
export function args(tool: Tool, input = "", approved = false) {
  const a = tools[tool];
  if (!a || !Object.hasOwn(tools, tool)) throw Error("Unsupported tool");
  if (tool.startsWith("install")) {
    if (
      !approved ||
      !(pins as readonly string[]).includes(input) ||
      input.startsWith("arduino:") !== (tool === "installCore")
    )
      throw Error("Install denied");
  } else if (tool === "getBoardDetails") fqbn.parse(input);
  else if (tool === "listMonitorSettings")
    z.string()
      .regex(/^(?:[Cc][Oo][Mm]\d+|\/dev\/(?:tty[\w.-]+|cu\.[\w.-]+))$/)
      .parse(input);
  else if (tool.startsWith("search")) term.parse(input);
  else if (input) throw Error("Unexpected input");
  return input ? [...a, input] : a;
}
const board = z.object({
  detected_ports: z
    .array(
      z.object({
        port: z.object({ address: z.string(), protocol: z.string() }),
        matching_boards: z
          .array(z.object({ fqbn: z.string(), name: z.string() }))
          .nullish(),
      }),
    )
    .nullish(),
});
export function ports(s: string) {
  return (board.parse(JSON.parse(s)).detected_ports ?? []).map((x) => ({
    ...x.port,
    choices: x.matching_boards ?? [],
  }));
}
export function dependencies(
  text: string,
  local: string[],
  installed: string[],
) {
  return [
    ...new Set(
      Array.from(
        text.matchAll(/^\s*#\s*include\s*[<"]([\w.\/-]+)[">]/gm),
        (m) => m[1],
      ),
    ),
  ].map((header) => ({
    header,
    status: local.includes(header)
      ? "local"
      : installed.includes(header)
        ? "installed"
        : header === "DHT.h"
          ? "DHT sensor library@1.4.6 (Uno candidate)"
          : header === "Arduino.h"
            ? "core"
            : "unknown",
  }));
}
export function profile(value: string) {
  const dir = canonicalDirectory(value);
  for (const name of ["data", "downloads", "sketchbook"]) {
    const child = fs.lstatSync(path.join(dir, name), { throwIfNoEntry: false });
    if (child && !child.isDirectory())
      throw Error("Untrusted profile directory");
  }
  const config = path.join(dir, "arduino-cli.yaml");
  const expected = JSON.stringify({
    directories: {
      data: path.join(dir, "data"),
      downloads: path.join(dir, "downloads"),
      user: path.join(dir, "sketchbook"),
    },
    board_manager: { additional_urls: [] },
  });
  if (!fs.existsSync(config))
    fs.writeFileSync(config, expected, { flag: "wx", mode: 0o600 });
  if (
    !fs.lstatSync(config).isFile() ||
    fs.readFileSync(config, "utf8") !== expected
  )
    throw Error("Untrusted profile");
  return config;
}
export function cliEnvironment(input: NodeJS.ProcessEnv = process.env) {
  const allowed =
    /^(?:PATH|HOME|USER|LANG|TMPDIR|TEMP|TMP|SystemRoot|SystemDrive|WINDIR|COMSPEC|PATHEXT|USERPROFILE|APPDATA|LOCALAPPDATA|ProgramFiles|ProgramFiles\(x86\)|ProgramW6432|ProgramData|NUMBER_OF_PROCESSORS|PROCESSOR_ARCHITECTURE|PROCESSOR_ARCHITEW6432|HOMEDRIVE|HOMEPATH)$/i;
  return Object.fromEntries(
    Object.entries(input).filter(([key]) => allowed.test(key)),
  );
}

export function cliExecutable(value: string) {
  const result = trustedExecutable(value);
  if (!/^arduino-cli(?:\.exe)?$/i.test(path.basename(result.file)))
    throw new ToolError("Select trusted Arduino CLI");
  return result;
}

export function cliTimeout(value = process.env.CP_CLI_TIMEOUT_MS) {
  if (value === undefined) return 180000;
  if (!/^\d+$/.test(value) || Number(value) < 1000 || Number(value) > 900000)
    throw new ToolError(
      "CP_CLI_TIMEOUT_MS must be an integer from 1000 to 900000 milliseconds.",
    );
  return Number(value);
}

export class Cli {
  readonly exe: string;
  readonly dir: string;
  readonly digest: string;
  compile(
    target: string,
    sketch: string,
    build: string,
    signal: AbortSignal,
    emit?: (s: string) => void,
  ) {
    fqbn.parse(target);
    sketch = canonicalDirectory(sketch);
    build = canonicalDirectory(build);
    for (const dir of [sketch, build])
      if (!isInside(this.dir, dir)) throw Error("Outside build root");
    return this.execute(
      ["compile", "--fqbn", target, "--build-path", build, sketch],
      signal,
      emit,
    );
  }
  constructor(exe: string, dir: string, expected?: string) {
    const selected = cliExecutable(exe);
    this.exe = selected.file;
    this.digest = selected.digest;
    this.dir = canonicalDirectory(dir);
    if (expected !== undefined && expected !== this.digest)
      throw new ToolError(
        "Arduino CLI changed. Verify it and use Choose CLI again.",
      );
  }
  run(tool: Tool, input: string, signal: AbortSignal, approved = false) {
    return this.execute(args(tool, input, approved), signal);
  }
  private async execute(
    argv: string[],
    signal: AbortSignal,
    emit?: (s: string) => void,
  ) {
    signal.throwIfAborted();
    const executable = verifyExecutable(this.exe, this.digest);
    const config = profile(this.dir);
    const timeout = cliTimeout();
    const release = acquireProfile(this.dir);
    try {
      return await new Promise<{
        code: number | null;
        out: string;
        err: string;
      }>((resolve, reject) => {
        const child = spawn(
          executable,
          [...argv, "--config-file", config, "--json"],
          {
            cwd: this.dir,
            env: cliEnvironment(),
            windowsHide: true,
            shell: false,
            stdio: ["ignore", "pipe", "pipe"],
          },
        );
        let out = "",
          err = "",
          failure = "";
        const fail = (reason: string) => {
          if (failure) return;
          failure = reason;
          child.kill("SIGKILL");
        };
        const stop = () => fail("CLI operation cancelled");
        const timer = setTimeout(
          () =>
            fail(
              "Arduino CLI timed out after " +
                timeout / 1000 +
                " seconds. Set CP_CLI_TIMEOUT_MS up to 900000 for slow builds.",
            ),
          timeout,
        );
        signal.addEventListener("abort", stop, { once: true });
        child.on("error", () => {
          failure ||= "CLI launch failed";
        });
        let bytes = 0;
        for (const stream of [child.stdout, child.stderr])
          stream.setEncoding("utf8").on("data", (chunk: string) => {
            if (failure) return;
            if ((bytes += Buffer.byteLength(chunk)) > 2000000) {
              fail("CLI output limit");
              return;
            }
            if (stream === child.stdout) out += chunk;
            else err += chunk;
            emit?.(chunk);
          });
        child.on("close", (code) => {
          clearTimeout(timer);
          signal.removeEventListener("abort", stop);
          if (failure.includes("timed out"))
            reject(new DOMException(failure, "TimeoutError"));
          else if (failure) reject(new ToolError(failure));
          else resolve({ code, out, err });
        });
      });
    } finally {
      release();
    }
  }
}

export function inventory(json: string) {
  return z
    .object({
      installed_libraries: z.array(
        z.object({
          library: z.object({
            name: z.string(),
            version: z.string(),
            install_dir: z.string(),
            architectures: z.array(z.string()).nullish(),
            provides_includes: z.array(z.string()).nullish(),
          }),
        }),
      ),
    })
    .parse(JSON.parse(json))
    .installed_libraries.map((x) => x.library);
}
export function resolveLibrary(
  header: string,
  architecture: string,
  local: string[],
  libraries: ReturnType<typeof inventory>,
) {
  if (local.includes(header)) return { status: "local", header };
  const candidates = libraries
    .filter(
      (l) =>
        l.provides_includes?.includes(header) &&
        l.architectures?.some((a) => a === "*" || a === architecture),
    )
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name) ||
        b.version.localeCompare(a.version, undefined, { numeric: true }),
    );
  if (candidates.length)
    return {
      header,
      status: candidates.length === 1 ? "installed" : "ambiguous",
      candidates,
    };
  const required =
    architecture === "avr"
      ? ["DHT.h", "DHT_U.h"].includes(header)
        ? pins.slice(1)
        : header === "Adafruit_Sensor.h"
          ? [pins[1]]
          : []
      : [];
  return {
    header,
    status: required.length
      ? "approval required"
      : header === "Arduino.h"
        ? "core"
        : "unknown",
    required,
  };
}
