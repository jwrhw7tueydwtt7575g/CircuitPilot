import { redact } from "../providers";
export const portKey = (port: string) =>
  /^com\d+$/i.test(port) ? port.toUpperCase() : port;
export function baud(source: string) {
  const rates = new Set(
    [
      ...source
        .replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "")
        .matchAll(/\bSerial\.begin\s*\(\s*(\d+)\s*\)/g),
    ].map((m) => Number(m[1])),
  );
  return rates.size === 1 ? [...rates][0] : undefined;
}
export class SerialLog {
  lines: { time: number; text: string }[] = [];
  private decoder = new TextDecoder();
  private pending = "";
  feed(bytes: Uint8Array, time: number) {
    const parts = (
      this.pending + this.decoder.decode(bytes, { stream: true })
    ).split(/\r?\n/);
    this.pending = parts.pop()!.slice(0, 1024);
    for (const line of parts)
      this.lines.push({ time, text: redact(line.slice(0, 1024)) });
    this.lines = this.lines.slice(-200);
  }
  check(
    options = { expected: "PULSE", samples: 3, interval: 1000, tolerance: 250 },
  ) {
    if (
      !Number.isSafeInteger(options.samples) ||
      options.samples < 3 ||
      options.samples > 200 ||
      !Number.isFinite(options.interval) ||
      options.interval <= 0 ||
      !Number.isFinite(options.tolerance) ||
      options.tolerance < 0 ||
      options.tolerance >= options.interval ||
      !options.expected.trim()
    )
      return "Invalid assertion";
    const rows = this.lines.slice(-options.samples);
    if (!rows.length) return "No output. Check port and baud.";
    if (rows.some((x) => /panic|reset/i.test(x.text))) return "Possible reset";
    if (rows.some((x) => /NaN|inf\b/i.test(x.text)))
      return "Check sensor connection";
    if (rows.some((x) => x.text !== options.expected))
      return "Unexpected format. Check baud.";
    if (
      rows.length < options.samples ||
      rows.some((r) => !Number.isFinite(r.time)) ||
      rows.some(
        (r, i) =>
          i &&
          Math.abs(r.time - rows[i - 1].time - options.interval) >
            options.tolerance,
      )
    )
      return "Insufficient samples or unexpected timing";
    return "SERIAL_MATCH";
  }
}
export type Identity = {
  source: string;
  binary: string;
  fqbn: string;
  core: string;
  port: string;
  serial: string;
  setup: "builtin-led";
  safe: boolean;
  rate?: number;
};
export interface Device {
  inspect(): Promise<Identity[]>;
  upload(signal: AbortSignal): Promise<boolean>;
  monitor(
    rate: number,
    signal: AbortSignal,
  ): AsyncIterable<{ bytes: Uint8Array; time: number }>;
  close(): Promise<void>;
}
const leases = new Set<string>();
const spent = new WeakSet<Identity>();
export async function verifyDevice(
  device: Device,
  approval: Identity | undefined,
  signal: AbortSignal,
  report: (stage: string) => void,
) {
  report("APPROVE_UPLOAD");
  if (
    !approval ||
    (approval.rate !== undefined &&
      (!Number.isSafeInteger(approval.rate) ||
        approval.rate <= 0 ||
        approval.rate > 115200)) ||
    !approval.safe ||
    approval.setup !== "builtin-led" ||
    approval.fqbn !== "arduino:avr:uno" ||
    !approval.serial ||
    !approval.port ||
    !approval.binary ||
    !approval.source ||
    !approval.core
  )
    return "BLOCKED";
  const expected = JSON.stringify(approval);
  const port = portKey(approval.port);
  if (leases.has(port)) return "BUSY";
  if (spent.has(approval)) return "BLOCKED";
  spent.add(approval);
  leases.add(port);
  let flashing = false;
  async function same() {
    const devices = await device.inspect();
    return devices.length === 1 && JSON.stringify(devices[0]) === expected;
  }
  try {
    if (!(await same()) || signal.aborted) return "BLOCKED";
    report("UPLOAD");
    flashing = true;
    if (!(await device.upload(signal))) return "UNKNOWN";
    flashing = false;
    report("FLASH_PASSED");
    if (!(await same()) || signal.aborted) return "PAUSED";
    report("MONITOR");
    const log = new SerialLog();
    for await (const row of device.monitor(approval.rate ?? 9600, signal)) {
      if (signal.aborted) return "PAUSED";
      log.feed(row.bytes, row.time);
      if (log.check() === "SERIAL_MATCH") {
        report("VERIFY");
        return "SERIAL_MATCH";
      }
    }
    return log.check();
  } catch {
    return flashing ? "UNKNOWN" : "PAUSED";
  } finally {
    try {
      await device.close();
    } finally {
      leases.delete(port);
    }
  }
}
