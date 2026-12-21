import { modelJson } from "../providers/json";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import fs from "node:fs";
import path from "node:path";
import { scoped } from "../agent-core/context";
import { validate, wire } from "../validation";

export const slots = ["a", "b", "c", "d"] as const;
const schema = z.array(wire).max(slots.length);
export const wiringFormat = z.toJSONSchema(schema.min(1));
type Row = z.infer<typeof wire>;

export function readRows(fields: Record<string, string>) {
  return schema.parse(
    slots
      .filter((k) => fields["part" + k])
      .map((k) => {
        const pin = fields["pin" + k]?.trim(),
          voltage = fields["volt" + k]?.trim();
        if (
          !/^\d{1,2}$/.test(pin ?? "") ||
          !/^\d+(?:\.\d+)?$/.test(voltage ?? "")
        )
          throw Error(
            "Enter a digital pin number and logic voltage for each selected part.",
          );
        return {
          component: fields["part" + k],
          pin: Number(pin),
          voltage: Number(voltage),
        };
      }),
  );
}

export function suggestedRows(text: string) {
  try {
    const rows = schema.min(1).parse(modelJson(text));
    if (
      rows.some(
        (r) =>
          r.component.startsWith("BME") ||
          r.pin < 2 ||
          r.pin > 19 ||
          r.voltage !== 5,
      )
    )
      throw Error();
    return rows;
  } catch {
    throw Error("No usable wiring suggestion. Enter the parts manually.");
  }
}

const ink = "#142d3b",
  power = "#c33442",
  signal = "#08786d",
  clock = "#6c44bb";
const label = (x: number, y: number, text: string, color = ink, size = 17) =>
  `<text x="${x}" y="${y}" fill="${color}" font-size="${size}">${text}</text>`;
const line = (d: string, color = ink) =>
  `<path d="${d}" stroke="${color}" stroke-width="4" fill="none" stroke-linejoin="round"/>`;
const dot = (x: number, y: number, color = ink) =>
  `<circle cx="${x}" cy="${y}" r="6" fill="${color}"/>`;
const resistor = (x: number, y: number) =>
  `<g transform="translate(${x} ${y})"><rect x="-32" y="-10" width="64" height="20" rx="6" fill="#f7d69b" stroke="#795834"/>${["#bf531c", "#bf531c", "#70381e", "#ab821e"].map((c, i) => `<rect x="${-22 + i * 13}" y="-10" width="6" height="20" fill="${c}"/>`).join("")}</g>`;
function card(row: Row, index: number) {
  const pin = row.pin < 14 ? "D" + row.pin : "A" + (row.pin - 14);
  const led = row.component === "LED+resistor",
    dht = row.component === "DHT11";
  const port = (name: string, y: number, d: string, color: string) =>
    label(34, y + 6, name, "white", 18) +
    line("M145 " + y + d, color) +
    dot(145, y, "#f8ce69");
  const body = led
    ? port(pin, 83, "H433V75", signal) +
      port("GND", 144, "H469V75", ink) +
      resistor(275, 83) +
      label(239, 60, "330 Ω") +
      label(406, 66, "+", signal, 22) +
      label(482, 66, "−", ink, 22) +
      '<path d="M420 75V56a31 31 0 0 1 62 0V75Z" fill="#ef5350" stroke="#9e2838" stroke-width="3"/><rect x="415" y="72" width="72" height="8" rx="3" fill="#ad2e3d"/>' +
      label(490, 106, "Anode +") +
      label(490, 132, "Cathode −")
    : dht
      ? port("5V", 62, "H350V139H407V112", power) +
        port(pin, 174, "H451V112", signal) +
        port("GND", 205, "H539V112", ink) +
        line("M231 62V174", signal) +
        dot(231, 62, power) +
        dot(231, 174, signal) +
        '<rect x="221" y="89" width="20" height="58" rx="5" fill="#f7d69b" stroke="#795834"/>' +
        label(249, 112, "10 kΩ") +
        label(249, 133, "pull-up", ink, 15) +
        '<rect x="382" y="12" width="182" height="102" rx="10" fill="#1976a6"/>' +
        [0, 1, 2, 3]
          .map(
            (i) =>
              `<path d="M397 ${28 + i * 13}h152" stroke="#0a456e" stroke-width="7"/>` +
              label(401 + i * 44, 101, String(i + 1), "white"),
          )
          .join("") +
        line("M495 114V133", "#9caeb7") +
        label(482, 153, "NC") +
        label(367, 165, "VCC", power, 14) +
        label(459, 184, "DATA", signal, 14) +
        label(548, 202, "GND", ink, 14)
      : '<rect x="365" y="16" width="238" height="191" rx="12" fill="#285875"/>' +
        '<rect x="500" y="66" width="76" height="76" rx="6" fill="#c2d6de"/><circle cx="519" cy="85" r="6" fill="#294351"/>' +
        [
          ["5V", "VIN", power],
          ["A4 / SDA", "SDI", signal],
          ["A5 / SCL", "SCK", clock],
          ["GND", "GND", ink],
        ]
          .map(([name, to, color], i) => {
            const y = 43 + i * 45;
            return (
              port(name, y, "H380", color) +
              dot(380, y, "#f8ce69") +
              label(399, y + 6, to, "white", 18)
            );
          })
          .join("") +
        label(487, 174, "I²C", "white");
  return `<g transform="translate(0 ${94 + index * 274})">${label(20, 0, led ? "External LED · series resistor" : dht ? "DHT11 · bare sensor, front view" : "Adafruit BME280 · 5 V compatible breakout", ink, 21)}<g transform="translate(0 16)"><rect x="18" width="604" height="224" rx="14" fill="white"/><rect x="18" width="137" height="224" rx="12" fill="#125765"/>${label(34, 21, "UNO R3", "#a8f4de", 14)}${body}</g></g>`;
}
export function diagram(
  target: string | undefined,
  rows: Row[],
  source: string,
) {
  const report = validate(target, rows, source);
  if (report.status !== "NO_DETECTED_CONFLICT")
    throw Error(report.status + " · Resolve wiring checks first.");
  if (!rows.length) throw Error("Select at least one component.");
  const cards = rows.filter((r) => r.component !== "Adafruit BME280 SCL");
  const h = 94 + cards.length * 274 + 40;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="${h}" viewBox="0 0 640 ${h}" font-family="sans-serif" font-weight="600"><title>Arduino Uno R3 connection diagram</title><rect width="640" height="${h}" fill="#edf3f5"/>${label(20, 35, "CircuitPilot   /   Uno R3", ink, 26)}${label(20, 59, "One board · shared 5V and GND · logical connections", signal, 16)}${cards.map(card).join("")}${label(20, h - 20, "Power off. Verify pinout, polarity and ratings before wiring.", ink, 16)}</svg>`;
}

export function exportSvg(root: string, file: string, svg: string) {
  const approved = scoped(root, file);
  if (!svg.startsWith("<svg ") || !svg.endsWith("</svg>"))
    throw Error("Invalid SVG");
  const time = Date.now();
  for (let i = 0; i < 3; i++) {
    const name =
      "CircuitPilot-" + time + (i ? "-" + randomUUID() : "") + ".svg";
    try {
      fs.writeFileSync(path.join(approved.root, name), svg, {
        flag: "wx",
        mode: 0o600,
      });
      return name;
    } catch (e) {
      if (!(e instanceof Error && "code" in e && e.code === "EEXIST")) throw e;
    }
  }
  throw Error("Cannot create a unique SVG file.");
}
