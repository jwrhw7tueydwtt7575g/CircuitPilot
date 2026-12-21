import { z } from "zod";
import { baud } from "../arduino-tools/serial";
export const nano = z
  .object({
    version: z.literal(1),
    revision: z.literal("ABX00083"),
    fqbn: z.literal("arduino:esp32:nano_nora"),
    logic: z.literal(3.3),
    flash: z.number(),
    sram: z.number(),
    source: z.string().url(),
    review: z.string(),
  })
  .parse({
    version: 1,
    revision: "ABX00083",
    fqbn: "arduino:esp32:nano_nora",
    logic: 3.3,
    flash: 16 * 1024 * 1024,
    sram: 512 * 1024,
    source:
      "https://docs.arduino.cc/resources/datasheets/ABX00083-datasheet.pdf",
    review: "2026-12-18 serial only",
  });
const unoDatasheet =
  "https://docs.arduino.cc/resources/datasheets/A000066-datasheet.pdf";
const docs = [
  { board: "nano", component: "ESP32 memory voltage", url: nano.source },
  {
    board: "nano",
    component: "GPIO ADC SDA SCL",
    url: "https://docs.arduino.cc/resources/pinouts/ABX00083-full-pinout.pdf",
  },
  {
    board: "uno",
    component: "Adafruit BME280 breakout SDA SCL",
    url: "https://learn.adafruit.com/adafruit-bme280-humidity-barometric-pressure-temperature-sensor-breakout/pinouts",
  },
  {
    board: "uno",
    component: "GPIO ADC LED UART I2C",
    url: "https://docs.arduino.cc/resources/pinouts/A000066-full-pinout.pdf",
  },
  {
    board: "uno",
    component: "memory voltage",
    url: unoDatasheet,
  },
  {
    board: "uno",
    component: "DHT11 DHT.h",
    url: "https://cdn-shop.adafruit.com/datasheets/DHT11-chinese.pdf",
  },
  {
    board: "uno",
    component: "BME280 I2C",
    url: "https://www.bosch-sensortec.com/products/environmental-sensors/humidity-sensors-bme280/",
  },
].map((x) => ({ ...x, review: "metadata only", version: "2026-12-18" }));
export const lookup = (query: string, board = "uno") =>
  docs.filter(
    (x) =>
      x.board === board &&
      x.component.toLowerCase().includes(query.toLowerCase()),
  );
export const profile = z
  .object({
    version: z.literal(1),
    revision: z.literal("A000066"),
    fqbn: z.literal("arduino:avr:uno"),
    logic: z.literal(5),
    flash: z.literal(32768),
    sram: z.literal(2048),
    adcBits: z.literal(10),
    adc: z.array(z.number()),
    uart: z.tuple([z.literal(0), z.literal(1)]),
    i2c: z.tuple([z.literal(18), z.literal(19)]),
    source: z.string().url(),
    review: z.string(),
  })
  .parse({
    version: 1,
    revision: "A000066",
    fqbn: "arduino:avr:uno",
    logic: 5,
    flash: 32768,
    sram: 2048,
    adcBits: 10,
    adc: [14, 15, 16, 17, 18, 19],
    uart: [0, 1],
    i2c: [18, 19],
    source: unoDatasheet,
    review: "2026-12-18 partial",
  });
export const wire = z.strictObject({
  component: z.enum([
    "LED+resistor",
    "DHT11",
    "BME280-SDA",
    "BME280-SCL",
    "Adafruit BME280 SDA",
    "Adafruit BME280 SCL",
  ]),
  pin: z.number().int(),
  voltage: z.number(),
});
export function validate(
  target: string | undefined,
  rows: unknown,
  source: string,
) {
  if (target === nano.fqbn)
    return {
      status: "UNSUPPORTED",
      profile: nano,
      reason: "Serial build only. Wiring not supported.",
      upload: false,
    };
  if (target !== profile.fqbn) return { status: "UNSUPPORTED" };
  // Mask comments and C++ literals without changing line locations.
  source = source.replace(
    /\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g,
    (span) => span.replace(/[^\n]/g, " "),
  );
  const wires = z.array(wire).max(20).parse(rows);
  const problems: string[] = [],
    unknown: string[] = [];
  const used = new Set<number>();
  for (const { pin, component, voltage } of wires) {
    if (used.has(pin)) problems.push("Duplicate D" + pin);
    used.add(pin);
    if (pin < 2 || pin > 19) problems.push("Reserved UART or invalid D" + pin);
    if (voltage !== 5) problems.push("Logic voltage mismatch");
    if (
      component.startsWith("Adafruit BME280") &&
      pin !== (component.endsWith("SDA") ? 18 : 19)
    )
      problems.push("Wrong breakout pin");
    if (component.startsWith("BME")) {
      if (pin !== (component.endsWith("SDA") ? 18 : 19))
        problems.push("Wrong I2C pin");
      problems.push("Bare BME280 unsupported on 5 V logic");
    }
  }
  const bus = wires.filter((w) => w.component.startsWith("Adafruit BME280"));
  if (bus.length && bus.length !== 2) problems.push("Declare both SDA and SCL");
  if (
    (bus.length || /Wire\.begin\s*\(/.test(source)) &&
    wires.some(
      (w) =>
        [18, 19].includes(w.pin) && !w.component.startsWith("Adafruit BME280"),
    )
  )
    problems.push("I2C pin conflict");
  const constants = new Map<string, number>([["LED_BUILTIN", 13]]);
  for (const m of source.matchAll(
    /(?:#define\s+|const\s+\w+\s+)(\w+)\s*=?\s*(\d+)\s*(?:;|$)/gm,
  ))
    constants.set(m[1], Number(m[2]));
  for (const m of source.matchAll(
    /\b(pinMode|digitalWrite|analogWrite|analogRead|DHT\s+\w+)\s*\(\s*([^,)]+)/g,
  )) {
    const key = m[2].trim(),
      line = source.slice(0, m.index).split("\n").length;
    const pin = /^\d+$/.test(key)
      ? Number(key)
      : /^A[0-5]$/.test(key)
        ? 14 + Number(key[1])
        : constants.get(key);
    if (pin === undefined) {
      unknown.push("Dynamic pin line " + line);
      continue;
    }
    const part = wires.find((w) => w.pin === pin)?.component;
    if (part === "DHT11" && !m[1].startsWith("DHT"))
      problems.push("DHT11 data pin used directly at line " + line);
    if (
      part === "DHT11" &&
      /^\s*,\s*(?:DHT22|DHT21|AM230[12])\b/.test(
        source.slice(m.index + m[0].length),
      )
    )
      problems.push("DHT model mismatch line " + line);
    if (
      part === "LED+resistor" &&
      (m[1] === "analogRead" ||
        (m[1] === "pinMode" &&
          /^\s*,\s*INPUT(?:_PULLUP)?\b/.test(
            source.slice(m.index + m[0].length),
          )))
    )
      problems.push("LED requires an output pin at line " + line);
    if (key === "LED_BUILTIN" && used.has(13))
      problems.push(
        "LED_BUILTIN conflicts with a declared component on D13 at line " +
          line,
      );
    if (bus.length && [18, 19].includes(pin))
      problems.push("I2C pin used directly at line " + line);
    if (
      (m[1] === "analogRead" && !profile.adc.includes(pin)) ||
      (m[1] === "analogWrite" && ![3, 5, 6, 9, 10, 11].includes(pin))
    )
      problems.push("Capability mismatch line " + line);
    if (
      !wires.some(
        (w) =>
          w.pin === pin && (!m[1].startsWith("DHT") || w.component === "DHT11"),
      ) &&
      key !== "LED_BUILTIN"
    )
      problems.push("Undeclared pin line " + line);
  }
  return {
    status: problems.length
      ? "BLOCKED"
      : unknown.length
        ? "UNKNOWN"
        : "NO_DETECTED_CONFLICT",
    problems,
    unknown,
    baud: baud(source),
    physical: "NOT_RUN",
    upload: false,
  };
}
