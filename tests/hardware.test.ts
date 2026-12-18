import { test, expect } from "vitest";
import { validate, profile, lookup } from "../packages/validation";
const led = { component: "LED+resistor", pin: 3, voltage: 5 };
test.each([
  ["valid", [led], "const int P=3; pinMode(P,OUTPUT);", "NO_DETECTED_CONFLICT"],
  ["duplicate", [led, led], "", "BLOCKED"],
  ["voltage", [{ ...led, voltage: 12 }], "", "BLOCKED"],
  ["ADC", [led], "analogRead(3)", "BLOCKED"],
  ["dynamic", [led], "pinMode(x+2,OUTPUT)", "UNKNOWN"],
  ["wrong pin", [led], "pinMode(4,OUTPUT)", "BLOCKED"],
] as const)("%s", (_, rows, src, result) =>
  expect(validate(profile.fqbn, rows, src).status).toBe(result),
);
test("unsupported", () =>
  expect(validate("clone", [], "").status).toBe("UNSUPPORTED"));
test("sources", () => expect(lookup("I2C")).toHaveLength(2));
test("level-shifted breakout needs both bus lines", () => {
  const rows = [
    { component: "Adafruit BME280 SDA", pin: 18, voltage: 5 },
    { component: "Adafruit BME280 SCL", pin: 19, voltage: 5 },
  ];
  expect(validate(profile.fqbn, rows, "Wire.begin();").status).toBe(
    "NO_DETECTED_CONFLICT",
  );
  expect(validate(profile.fqbn, rows, "digitalWrite(A4,HIGH);").status).toBe(
    "BLOCKED",
  );
  expect(validate(profile.fqbn, rows.slice(1), "").status).toBe("BLOCKED");
});
test("Uno reference and explicit D13 role conflict", () => {
  expect(profile.source).toContain("A000066-datasheet.pdf");
  expect(
    validate(
      profile.fqbn,
      [{ component: "DHT11", pin: 13, voltage: 5 }],
      "DHT sensor(13,DHT11);digitalWrite(LED_BUILTIN,HIGH);",
    ).status,
  ).toBe("BLOCKED");
  expect(
    validate(profile.fqbn, [], "pinMode(LED_BUILTIN,OUTPUT);").status,
  ).toBe("NO_DETECTED_CONFLICT");
});
test("ignore comments and string literals without losing line numbers", () => {
  const source =
    '// pinMode(99,OUTPUT);\n/* Wire.begin();\nSerial.begin(9600); */\nSerial.println("digitalWrite(8,HIGH)");\nanalogWrite(2,42);';
  const r = validate(profile.fqbn, [], source);
  expect(r.baud).toBeUndefined();
  expect(r.problems).toEqual([
    "Capability mismatch line 5",
    "Undeclared pin line 5",
  ]);
});
