import { expect, test } from "vitest";
import {
  baud,
  SerialLog,
  verifyDevice,
  type Identity,
  type Device,
} from "../packages/arduino-tools/serial";
test("baud", () => {
  expect(baud("Serial.begin(9600)")).toBe(9600);
  expect(baud("Serial.begin(9600);Serial.begin(4800)")).toBeUndefined();
});
test("NaN", () => {
  const log = new SerialLog();
  log.feed(Buffer.from("NaN\n"), 0);
  expect(log.check()).toContain("sensor");
});
test.each([
  "no approval",
  "stale",
  "busy",
  "cancel",
  "disconnect",
  "uncertain",
  "match",
])("scripted port %s", async (mode) => {
  const a: Identity = {
    serial: "fixture",
    port: "COM1",
    fqbn: "arduino:avr:uno",
    source: "x",
    binary: "y",
    core: "1",
    setup: "builtin-led",
    safe: true,
  };
  let writes = 0;
  const signal =
    mode === "cancel" ? AbortSignal.abort() : new AbortController().signal;
  const device: Device = {
    inspect: async () => [{ ...a, source: mode === "stale" ? "changed" : "x" }],
    upload: async () => {
      writes++;
      return mode !== "uncertain";
    },
    async *monitor() {
      if (mode === "disconnect") throw Error();
      for (const time of [0, 1000, 2000])
        yield { bytes: Buffer.from("PULSE\n"), time };
    },
    async close() {},
  };
  const pending = verifyDevice(
    device,
    mode === "no approval" ? undefined : a,
    signal,
    () => {},
  );
  if (mode === "busy")
    expect(await verifyDevice(device, a, signal, () => {})).toBe("BUSY");
  const result = await pending;
  const blocked = ["no approval", "stale", "cancel"].includes(mode);
  expect(writes).toBe(blocked ? 0 : 1);
  expect(result).toBe(
    blocked
      ? "BLOCKED"
      : mode === "uncertain"
        ? "UNKNOWN"
        : mode === "disconnect"
          ? "PAUSED"
          : "SERIAL_MATCH",
  );
});
test("reject nonfinite timestamps, tolerate split UTF-8 and bound log", () => {
  const log = new SerialLog();
  for (let i = 0; i < 230; i++) log.feed(Buffer.from("PULSE\n"), i * 1000);
  expect(log.lines).toHaveLength(200);
  log.feed(Buffer.from("PULSE\n"), NaN);
  expect(log.check()).not.toBe("SERIAL_MATCH");
  const parts = Buffer.from("µA\n");
  log.feed(parts.subarray(0, 1), 1);
  log.feed(parts.subarray(1), 2);
  expect(log.lines.at(-1)?.text).toBe("µA");
});
test("custom serial condition and timing failure", () => {
  const log = new SerialLog();
  for (const t of [0, 500, 1000]) log.feed(Buffer.from("tick\n"), t);
  const options = {
    expected: "tick",
    samples: 3,
    interval: 500,
    tolerance: 20,
  };
  expect(log.check(options)).toBe("SERIAL_MATCH");
  log.feed(Buffer.from("tick\n"), 1700);
  expect(log.check(options)).toContain("timing");
});
