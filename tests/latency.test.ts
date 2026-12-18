import { test, expect, vi } from "vitest";
import { resolveDht } from "../packages/extension/dht";
import { run } from "../packages/agent-core/run";
import { hash } from "../packages/agent-core/context";
const deps = [
  { name: "Adafruit Unified Sensor", version: "1.1.15", install_dir: "a" },
  { name: "DHT sensor library", version: "1.4.6", install_dir: "b" },
];
test("one inventory request covers both installed dependencies", async () => {
  const list = vi.fn(async () => deps),
    install = vi.fn(async () => false);
  expect(await resolveDht(list, install)).toBe(true);
  expect(list).toHaveBeenCalledTimes(1);
  expect(install).not.toHaveBeenCalled();
});
test("installation refreshes and verifies the inventory before continuing", async () => {
  const list = vi
    .fn(async () => deps)
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce(deps.slice(0, 1));
  const install = vi.fn(async () => true);
  expect(await resolveDht(list, install)).toBe(true);
  expect(list).toHaveBeenCalledTimes(3);
  expect(install).toHaveBeenCalledTimes(2);
  await expect(resolveDht(async () => [], install)).rejects.toThrow(
    "Install failed",
  );
  expect(
    await resolveDht(
      async () => [],
      async () => false,
    ),
  ).toBe(false);
});
test("a short exact edit preserves unrelated source and CRLF, then builds once", async () => {
  let text = "void setup() {}\r\nvoid loop() {\r\n  delay(100);\r\n}\r\n";
  const expected = text.replace("100", "200");
  let builds = 0;
  const result = await run(
    "increase delay",
    {
      context: () => ({
        text,
        root: "r",
        file: "Blink.ino",
        version: 1,
        fqbn: "arduino:avr:uno",
      }),
      record: () => {},
      model: {
        capabilities: { json: "prompt", stream: false, tools: false },
        async chat(prompt) {
          expect(prompt).toContain("unique exact source");
          return {
            text: JSON.stringify({
              plan: "increase delay",
              assertions: [],
              tool: "replace",
              find: "  delay(100);\n}",
              replacement: "  delay(200);\n}",
            }),
            usage: 1,
          };
        },
      },
      approve: async (_, after) => after === expected,
      save: async (after) => {
        text = after;
        return true;
      },
      compile: async (c) => {
        builds++;
        return {
          code: 0,
          success: true,
          source: hash(c.text),
          target: c.fqbn!,
          status: "BUILD_PASSED",
          diagnostics: [],
          binaries: [{ file: "fixture", digest: "fixture" }],
          details: null,
          log: "",
        };
      },
    },
    new AbortController().signal,
  );
  expect(text).toBe(expected);
  expect(result).toBe("COMPLETE");
  expect(builds).toBe(1);
});
