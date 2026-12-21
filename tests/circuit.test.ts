import { expect, test, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  diagram,
  exportSvg,
  readRows,
  suggestedRows,
} from "../packages/extension/circuit";
import { profile } from "../packages/validation";

const uno = profile.fqbn;
const rows = readRows({
  parta: "LED+resistor",
  pina: "9",
  volta: "5",
  partb: "DHT11",
  pinb: "2",
  voltb: "5",
  partc: "Adafruit BME280 SDA",
  pinc: "18",
  voltc: "5",
  partd: "Adafruit BME280 SCL",
  pind: "19",
  voltd: "5",
});
test("one logical Uno, polarity, pull-up and paired level-shifted breakout", () => {
  const svg = diagram(
    uno,
    rows,
    "DHT sensor(2,DHT11); digitalWrite(9,HIGH); Wire.begin(); // <script>evil</script>",
  );
  for (const label of [
    "D9",
    "330 Ω",
    "Cathode",
    "10 kΩ",
    "D2",
    "NC",
    "A4 / SDA",
    "SDI",
    "A5 / SCL",
    "SCK",
    "VIN",
    "GND",
  ])
    expect(svg).toContain(label);
  expect(svg.match(/Adafruit BME280/g)).toHaveLength(1);
  expect(svg).not.toMatch(/script|href|foreignObject|evil|onload/);
  expect(diagram(uno, rows, "")).toBe(svg);
});
test("no SVG for unsupported, incomplete, unsafe, conflicting or indeterminate wiring", () => {
  expect(() => diagram("other", rows, "")).toThrow("UNSUPPORTED");
  expect(() => diagram(uno, [], "")).toThrow("Select");
  for (const parts of [
    rows.slice(0, 3),
    [rows[0], rows[0]],
    [{ ...rows[0], pin: 0 }],
    [{ ...rows[0], voltage: 3.3 }],
    [{ ...rows[2], component: "BME280-SDA" as const }],
  ])
    expect(() => diagram(uno, parts, "")).toThrow("BLOCKED");
  for (const source of [
    "digitalWrite(2,HIGH);",
    "DHT x(2,DHT22);",
    "digitalWrite(A4,HIGH);",
    "pinMode(9,INPUT);",
    "digitalWrite(6,HIGH);",
  ])
    expect(() => diagram(uno, rows, source)).toThrow("BLOCKED");
  expect(() => diagram(uno, rows, "digitalWrite(x,HIGH);")).toThrow("UNKNOWN");
});
test("strict suggestions reject markup, extra keys, unsafe voltages and excess rows", () => {
  expect(suggestedRows(JSON.stringify(rows))).toEqual(rows);
  for (const payload of [
    "<svg/>",
    [],
    [...rows, rows[0]],
    [{ ...rows[0], markup: "x" }],
    [{ ...rows[0], voltage: 12 }],
    [{ ...rows[0], component: "<svg/>" }],
  ])
    expect(() => suggestedRows(JSON.stringify(payload))).toThrow("No usable");
  expect(() =>
    readRows({ parta: "DHT11", pina: "0x02", volta: "5" }),
  ).toThrow();
});
test("export creates a new SVG only inside the approved sketch root", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "circuit-"));
  const file = path.join(root, "Sketch.ino");
  const clock = vi.spyOn(Date, "now").mockReturnValue(123);
  try {
    fs.writeFileSync(file, "");
    const svg = diagram(uno, rows, "");
    const name = exportSvg(root, file, svg);
    expect(name).toBe("CircuitPilot-123.svg");
    const second = exportSvg(root, file, svg);
    expect(second).not.toBe(name);
    expect(fs.readFileSync(path.join(root, second), "utf8")).toBe(svg);
    expect(() => exportSvg(root, file, "changed")).toThrow();
    expect(fs.readFileSync(path.join(root, name), "utf8")).toBe(svg);
    expect(() => exportSvg(path.dirname(root), file, svg)).toThrow();
    expect(fs.readFileSync(file, "utf8")).toBe("");
  } finally {
    clock.mockRestore();
    fs.rmSync(root, { recursive: true, force: true });
  }
});
