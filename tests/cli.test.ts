import path from "node:path";
import { test, expect } from "vitest";
import { args, Cli, ports, dependencies } from "../packages/arduino-tools/cli";
test("deny external index", () =>
  expect(() => args("installCore", "https://example.org", true)).toThrow());
test("require permission", () =>
  expect(() => args("installCore", "arduino:avr@1.8.6")).toThrow());
test("invalid args", () =>
  expect(() => args("getBoardDetails", "--help")).toThrow());
test("missing CLI", () =>
  expect(
    () => new Cli(path.resolve("missing", "arduino-cli"), process.cwd()),
  ).toThrow());
test("ambiguous device", () =>
  expect(
    ports(
      JSON.stringify({
        detected_ports: [
          {
            port: { address: "COM1", protocol: "serial" },
            matching_boards: [
              { name: "a", fqbn: "a:b:c" },
              { name: "b", fqbn: "d:e:f" },
            ],
          },
        ],
      }),
    )[0].choices,
  ).toHaveLength(2));
test("include resolution", () =>
  expect(
    dependencies(
      '#include "a.h"\n#include <DHT.h>\n#include <foo.h>',
      [],
      ["a.h"],
    ).map((d) => d.status),
  ).toEqual([
    "installed",
    "DHT sensor library@1.4.6 (Uno candidate)",
    "unknown",
  ]));
test("CLI 1.6 empty result", () =>
  expect(ports('{"detected_ports":[]}')).toEqual([]));
test("architecture, duplicate candidates and pins", async () => {
  const { resolveLibrary } = await import("../packages/arduino-tools/cli");
  const library = {
    name: "DHT sensor library",
    version: "1.4.6",
    install_dir: "local",
    architectures: ["avr"],
    provides_includes: ["DHT.h"],
  };
  expect(resolveLibrary("DHT.h", "avr", [], [library, library]).status).toBe(
    "ambiguous",
  );
  expect(resolveLibrary("DHT.h", "esp32", [], [library]).status).toBe(
    "unknown",
  );
  expect(resolveLibrary("DHT.h", "avr", [], []).required).toEqual([
    "Adafruit Unified Sensor@1.1.15",
    "DHT sensor library@1.4.6",
  ]);
});
