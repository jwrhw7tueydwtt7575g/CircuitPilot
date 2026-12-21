import { afterEach, expect, test, vi } from "vitest";
import { modelAdapter, proposal } from "../packages/providers";
import {
  commandCode,
  flash41,
  model,
  readCompletion,
} from "../packages/providers/commandcode";
import { modelJson } from "../packages/providers/json";
import { checkStatus } from "../packages/providers/errors";

afterEach(() => vi.unstubAllGlobals());
for (const provider of [
  "Gemini",
  "OpenRouter",
  "Ollama",
  model,
  flash41,
] as const) {
  const adapter =
    provider === model || provider === flash41
      ? commandCode("fixture", provider)
      : modelAdapter(
          { provider, model: "demo" },
          provider === "Ollama" ? "" : "fixture",
        );
  test.each([
    [401, provider === "Ollama" ? "Local model access denied" : "Set API key"],
    [403, "model access"],
    [429, "Retry after 17 seconds"],
    ["TimeoutError", "90 seconds"],
    ["network", "network failure"],
    ["cancel", "AbortError"],
  ] as const)(
    provider + " %s maps errors without retry or response leaks",
    async (status, expected) => {
      const controller = new AbortController(),
        emit = vi.fn();
      const fetcher = vi.fn(async () => {
        if (status === "cancel") {
          controller.abort();
          throw controller.signal.reason;
        }
        if (status === "network") throw new TypeError("fetch failed");
        if (status === "TimeoutError")
          throw new DOMException("private", "TimeoutError");
        return new Response("private", {
          status,
          headers: { "retry-after": "17" },
        });
      });
      vi.stubGlobal("fetch", fetcher);
      const result = adapter.chat("Hello", controller.signal, emit);
      if (status === "cancel")
        await expect(result).rejects.toMatchObject({ name: expected });
      else await expect(result).rejects.toThrow(expected);
      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(emit).not.toHaveBeenCalled();
    },
  );
}
test("only a single JSON value can reach the strict edit schema", () => {
  const edit = {
    plan: "repair",
    tool: "replace",
    assertions: [],
    find: "x",
    replacement: 'Serial.print("}");',
  };
  const json = JSON.stringify(edit);
  for (const reply of [
    json,
    "Here is the patch:\n" + json + "\nDone.",
    "Notes\n```json\r\n" + json + "\r\n```\nEnd.",
  ])
    expect(proposal.parse(modelJson(reply))).toEqual(edit);
  for (const bad of [
    json + json,
    "not JSON",
    "[" + json,
    "```json\n" + json,
    "```json\n" + json + "\n```\n```json\n" + json + "\n```",
  ])
    expect(() => modelJson(bad)).toThrow();
  expect(() => proposal.parse(modelJson('{"tool":"shell"}'))).toThrow();
});
test("incomplete responses disclose reason categories only", async () => {
  const error = readCompletion(
    Response.json({
      choices: [
        {
          finish_reason: "length",
          message: { content: "", reasoning_content: "private" },
        },
      ],
    }),
  );
  await expect(error).rejects.toThrow(
    /finish_reason: length, reasoning returned/,
  );
  await expect(error).rejects.not.toThrow("private");
  expect(() =>
    checkStatus(
      new Response("", { status: 429, headers: { "retry-after": "private" } }),
    ),
  ).toThrow(/Wait before/);
  expect(() =>
    checkStatus(
      new Response("", {
        status: 429,
        headers: { "retry-after": new Date(Date.now() + 60000).toUTCString() },
      }),
    ),
  ).toThrow(/Retry after \d+ seconds/);
});

test("Gemini invalid request suggests checking the model and key without exposing the response", async () => {
  vi.stubGlobal("fetch", async () => new Response("private", { status: 400 }));
  const result = modelAdapter(
    { provider: "Gemini", model: "gemini-test" },
    "fixture",
  ).chat("hello", new AbortController().signal, () => {});
  await expect(result).rejects.toThrow(/HTTP 400 .*model ID.*Set API key/);
  await expect(result).rejects.not.toThrow("private");
});
