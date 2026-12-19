import path from "node:path";
import { test, expect } from "vitest";
import { summary, pulses, Simavr, assertion } from "../packages/simulation";
const sim = new Simavr(
    path.resolve(process.platform === "win32" ? "simavr.exe" : "simavr"),
  ),
  b = { file: "missing.ino.hex", digest: "x" };
test("unsupported sim", () =>
  expect(() => sim.prepare("esp32", b)).toThrow("UNSUPPORTED"));
test("stale sim", () =>
  expect(() => sim.prepare("arduino:avr:uno", b)).toThrow("Stale"));
test("serial mismatch", () => expect(pulses("PULSE..\nX\nPULSE..\n")).toBe(2));
test("sim cancel", async () =>
  expect(sim.start("uno", b, AbortSignal.abort(), () => {})).rejects.toThrow());
test("skipped assertion", () =>
  expect(
    summary([
      assertion.parse({
        origin: "hardware",
        status: "NOT_RUN",
        expected: "x",
        actual: "",
        timestamp: 0,
        id: "x",
        evidence: "",
      }),
    ]),
  ).toBe("INCOMPLETE"));
test("partial serial line cannot pass", () =>
  expect(pulses("PULSE..X\nPULSE")).toBe(0));
