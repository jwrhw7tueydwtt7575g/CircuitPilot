import {
  verifyExecutable,
  trustedExecutable,
} from "../arduino-tools/executable";
import { spawn } from "node:child_process";
import path from "node:path";
import { stripVTControlCharacters } from "node:util";
import { z } from "zod";
import { intact, type Binary } from "../arduino-tools/build";
export const assertion = z.strictObject({
  id: z.string(),
  origin: z.enum(["static", "build", "simulation", "hardware", "user"]),
  expected: z.string(),
  actual: z.string(),
  status: z.enum(["PASS", "FAIL", "BLOCKED", "NOT_RUN", "UNSUPPORTED"]),
  evidence: z.string(),
  timestamp: z.number(),
});
type Assertion = z.infer<typeof assertion>;
export function summary(items: Assertion[]) {
  return items.some((x) => x.status === "FAIL")
    ? "FAIL"
    : items.length && items.every((x) => x.status === "PASS")
      ? "PASS"
      : "INCOMPLETE";
}
export interface SimulationAdapter {
  readonly timed: boolean;
  prepare(target: string, binary: Binary): string[];
  start(
    target: string,
    binary: Binary,
    signal: AbortSignal,
    log: (s: string) => void,
  ): Promise<Assertion>;
}
export function pulses(text: string) {
  return stripVTControlCharacters(text)
    .split(/\r?\n/)
    .slice(0, -1)
    .filter((l) => /^PULSE\.{0,2}$/.test(l)).length;
}
export const simulationSetup =
  "UNSUPPORTED. Simulate is optional and requires an external compatible simavr executable. The uno-cycles timing probe is Linux x86_64 only.";
export function simulatorKind(
  file: string,
  platform = process.platform,
  arch = process.arch,
) {
  const api = platform === "win32" ? path.win32 : path.posix;
  if (!api.isAbsolute(file)) throw Error(simulationSetup);
  const name = api.basename(file);
  if (platform === "linux" && arch === "x64" && name === "uno-cycles")
    return "timing";
  if (platform === "win32" ? /^simavr\.exe$/i.test(name) : name === "simavr")
    return "serial";
  throw Error(simulationSetup);
}
export class Simavr implements SimulationAdapter {
  constructor(
    readonly executable: string,
    private readonly timeoutMs = 20000,
    private readonly digest?: string,
  ) {}
  get timed() {
    return simulatorKind(this.executable) === "timing";
  }
  prepare(target: string, b: Binary) {
    if (target !== "arduino:avr:uno" || !b.file.endsWith(".ino.hex"))
      throw Error(simulationSetup);
    const kind = simulatorKind(this.executable);
    if (!intact(b)) throw Error("Stale firmware");
    if (kind === "timing") return [b.file];
    return ["-m", "atmega328p", "-f", "16000000", b.file];
  }
  async start(
    target: string,
    b: Binary,
    signal: AbortSignal,
    log: (s: string) => void,
  ): Promise<Assertion> {
    signal.throwIfAborted();
    const args = this.prepare(target, b);
    const file = this.digest
      ? verifyExecutable(this.executable, this.digest)
      : trustedExecutable(this.executable).file;
    if (simulatorKind(file) !== simulatorKind(this.executable))
      throw Error(simulationSetup);
    return new Promise((resolve, reject) => {
      const proc = spawn(file, args, {
        windowsHide: true,
        shell: false,
        env:
          process.platform === "win32"
            ? { SystemRoot: process.env.SystemRoot, WINDIR: process.env.WINDIR }
            : {},
        stdio: ["ignore", "pipe", "pipe"],
      });
      let text = "",
        serial = "",
        reason = "";
      function stop(why: string) {
        if (!reason) reason = why;
        proc.kill("SIGKILL");
      }
      const cancel = () => stop("cancel");
      const timer = setTimeout(() => stop("timeout"), this.timeoutMs);
      signal.addEventListener("abort", cancel, { once: true });
      for (const stream of [proc.stdout, proc.stderr])
        stream.on("data", (chunk) => {
          if (reason) return;
          text += chunk.toString();
          if (stream === (this.timed ? proc.stdout : proc.stderr))
            serial += chunk.toString();
          log(text.slice(-8000));
          if (text.length > 64000) stop("limit");
          else if (!this.timed && pulses(serial) >= 3) stop("observed");
        });
      proc.on("error", () => reject(Error(simulationSetup)));
      proc.on("close", (code, sig) => {
        clearTimeout(timer);
        signal.removeEventListener("abort", cancel);
        const cycles = Array.from(serial.matchAll(/^(\d+) PULSE\n/gm), (m) =>
          Number(m[1]),
        );
        const passed = this.timed
          ? code === 0 &&
            !reason &&
            cycles.length === 3 &&
            cycles.every(
              (n, i) => !i || Math.abs(n - cycles[i - 1] - 16000000) <= 400000,
            )
          : reason === "observed" && (sig === "SIGKILL" || code === 0);
        resolve(
          assertion.parse({
            id: "uno-serial",
            origin: "simulation",
            expected: this.timed
              ? "3 PULSE lines, 1000 ± 25 ms"
              : "3 PULSE lines",
            actual: JSON.stringify({
              cycles,
              count: this.timed ? cycles.length : pulses(serial),
              reason,
              code,
              sig,
            }),
            status: signal.aborted
              ? "NOT_RUN"
              : passed && intact(b)
                ? "PASS"
                : "FAIL",
            evidence: b.digest,
            timestamp: Date.now(),
          }),
        );
      });
    });
  }
}
