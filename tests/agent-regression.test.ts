import { expect, test } from "vitest";
import { run, type Event } from "../packages/agent-core/run";
import { hash } from "../packages/agent-core/context";
import { diagnose } from "../packages/arduino-tools/build";
import { proposal, redact } from "../packages/providers";

async function scenario(source: string, timeout = false) {
  let text = source;
  const events: Event[] = [],
    prompts: string[] = [];
  const result = await run(
    "Fix token parsing and WiFi password handling. password=do-not-send",
    {
      context: () => ({
        root: "r",
        file: "Blink.ino",
        version: 1,
        text,
        fqbn: "arduino:avr:uno",
      }),
      record: (e) => events.push(e),
      model: {
        capabilities: { json: "prompt", tools: false, stream: false },
        async chat(prompt) {
          prompts.push(prompt);
          if (timeout) throw new DOMException("timed out", "TimeoutError");
          return {
            usage: 1,
            text: JSON.stringify({
              tool: "replace",
              find: "@sketch",
              replacement: text + "\n// repair",
              plan: "repair",
              assertions: [],
            }),
          };
        },
      },
      approve: async () => true,
      save: async (next) => {
        text = next;
        return true;
      },
      compile: async (c) => {
        const success = prompts.length === 3;
        return {
          success,
          status: success ? "BUILD_PASSED" : "FAILED",
          target: c.fqbn!,
          code: success ? 0 : 1,
          source: hash(text),
          binaries: success ? [{ file: "scripted", digest: "fixture" }] : [],
          log: "",
          details: null,
          diagnostics: [
            diagnose("Blink.ino:1:2: warning: unused"),
            diagnose(
              "Blink.ino:" + prompts.length + ":2: error: missing semicolon",
            ),
          ],
        };
      },
    },
    new AbortController().signal,
  );
  return { result, events, prompts };
}
test("repair skips warnings, distinguishes identical errors, preserves instructions and masks credentials", async () => {
  const { result, prompts } = await scenario(
    "#include <WiFi.h>\nint token = 0;\nWiFi.begin(ssid,password);\nvoid user_preferences_handler(){}",
  );
  expect(result).toBe("COMPLETE");
  expect(prompts).toHaveLength(3);
  expect(prompts[0]).toContain("Return JSON only");
  expect(prompts[0]).toContain("Fix token parsing and WiFi password handling");
  expect(prompts.join("")).not.toContain("do-not-send");
  expect(prompts[1]).toContain("line 1 missing semicolon");
  expect(prompts[2]).toContain("line 2 missing semicolon");
});
test.each([
  'const char* password = "do not send";',
  '#define WIFI_SSID "private"',
  'WiFi.begin("my-network","my-password");',
  'const char *k="user_' + "x".repeat(44) + '";',
])("sensitive source pauses before a request %#", async (source) => {
  const { result, prompts } = await scenario(source);
  expect(result).toBe("PAUSED");
  expect(prompts).toHaveLength(0);
});
test("provider timeout is distinct from user stop", async () => {
  const { events, result } = await scenario("x", true);
  expect(result).toBe("FAILED");
  expect(events.at(-1)?.detail).toContain("timed out");
});
test("large replacements share the model limit and oversize requests stop early", async () => {
  const replacement = "x".repeat(18000);
  expect(
    proposal.parse({
      tool: "replace",
      plan: "",
      assertions: [],
      find: "@sketch",
      replacement,
    }).replacement,
  ).toHaveLength(18000);
  const { result, prompts } = await scenario("x".repeat(32000));
  expect(result).toBe("PAUSED");
  expect(prompts).toHaveLength(0);
  expect(redact("WiFi.status(); // parse a token")).toBe(
    "WiFi.status(); // parse a token",
  );
});
test("distinguish typed counters, user functions and sensitive assignments", () => {
  expect(
    redact(
      "const int TOKEN_LENGTH = 32; user_preferences_update_network_configuration();",
    ),
  ).toBe(
    "const int TOKEN_LENGTH = 32; user_preferences_update_network_configuration();",
  );
  expect(redact("token=1234")).toBe("[redacted]");
  expect(redact("api_key = 'value here'")).toBe("[redacted]");
});
