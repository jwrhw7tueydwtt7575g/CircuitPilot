import { createServer } from "node:http";
import { test, expect } from "vitest";
import {
  modelAdapter,
  proposal,
  redact,
  bases,
  PanelKeys,
  presets,
  listModels,
  settings,
} from "../packages/providers";
async function run(
  provider: keyof typeof bases,
  status = 200,
  invalid = false,
  signal = new AbortController().signal,
) {
  let body = "";
  const server = createServer((req, res) => {
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      res.writeHead(status, { "retry-after": "3" });
      res.end(
        invalid
          ? "data: {"
          : provider === "Ollama"
            ? '{"message":{"content":"ok"},"done":true}'
            : provider === "Gemini"
              ? 'data: {"candidates":[{"content":{"parts":[{"text":"ok"}]},"finishReason":"STOP"}]}'
              : provider === "Anthropic"
                ? 'data: {"delta":{"text":"ok"}}\ndata: {"type":"message_stop"}'
                : 'data: {"choices":[{"delta":{"content":"ok"}}]}\ndata: [DONE]',
      );
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const a = server.address();
  if (!a || typeof a === "string") throw Error();
  try {
    const result = await modelAdapter(
      { provider, base: "http://127.0.0.1:" + a.port, model: "m" },
      "",
    ).chat("hello", signal, () => {});
    expect(body).toContain(provider === "Gemini" ? "contents" : "messages");
    return result.text;
  } finally {
    server.close();
    server.closeAllConnections();
  }
}
test.each([
  "OpenAI",
  "DeepSeek",
  "Gemini",
  "Anthropic",
  "Ollama",
  "Groq",
  "OpenRouter",
  "Custom",
] as const)("%s contract", async (p) => expect(await run(p)).toBe("ok"));
test.each([401, 429])("HTTP %i", async (n) =>
  expect(run("OpenAI", n)).rejects.toThrow(String(n)),
);
test("invalid", async () => {
  await expect(run("OpenAI", 200, true)).rejects.toThrow("Invalid");
  expect(proposal.safeParse({ tool: "shell" }).success).toBe(false);
});
test("cancel", async () =>
  expect(run("Ollama", 200, false, AbortSignal.abort())).rejects.toThrow());
test("mask", () => expect(redact('wifi.begin("abc")')).toBe("[redacted]"));
test("local model list rejects remote origins", async () => {
  const { localModels } = await import("../packages/providers");
  await expect(
    localModels("https://example.org", new AbortController().signal),
  ).rejects.toThrow("loopback");
});
test("panel keys are isolated by provider, host, path and panel", () => {
  const keys = new PanelKeys();
  const config = { provider: "DeepSeek" as const };
  keys.set(config, "fixture");
  expect(keys.get({ ...config, base: bases.DeepSeek + "/" })).toBe("fixture");
  expect(
    keys.get({ ...config, base: bases.DeepSeek + "/other" }),
  ).toBeUndefined();
  expect(
    keys.get({ ...config, base: "https://example.invalid" }),
  ).toBeUndefined();
  expect(
    keys.get({ provider: "Custom", base: bases.DeepSeek }),
  ).toBeUndefined();
  expect(new PanelKeys().get(config)).toBeUndefined();
  expect(() =>
    keys.set({ ...config, base: "http://example.invalid" }, "fixture"),
  ).toThrow();
  keys.clear();
  expect(keys.get(config)).toBeUndefined();
});
test("reject misplaced API tokens in model selection", () => {
  expect(
    settings.safeParse({ provider: "DeepSeek", model: "sk-" + "x".repeat(24) })
      .success,
  ).toBe(false);
});
test.each([
  "DeepSeek",
  "Gemini",
  "OpenAI",
  "Groq",
  "Anthropic",
  "OpenRouter",
  "Custom",
] as const)(
  "%s discovery and chat use provider authentication",
  async (provider) => {
    const requests: { url: string; auth?: string; body: string }[] = [];
    const gem = provider === "Gemini";
    const model = presets[provider] ?? "example/chat";
    const server = createServer((req, res) => {
      let body = "";
      req.on("data", (chunk) => (body += chunk));
      req.on("end", () => {
        requests.push({
          url: req.url ?? "",
          auth: String(
            req.headers[
              gem
                ? "x-goog-api-key"
                : provider === "Anthropic"
                  ? "x-api-key"
                  : "authorization"
            ],
          ),
          body,
        });
        if (req.method === "GET")
          res.end(
            JSON.stringify(
              gem
                ? {
                    models: [
                      {
                        name: "models/" + model,
                        supportedGenerationMethods: ["generateContent"],
                      },
                      {
                        name: "models/embed",
                        supportedGenerationMethods: ["embedContent"],
                      },
                    ],
                  }
                : {
                    data: [{ id: model }, { id: model }, { id: "invalid id" }],
                  },
            ),
          );
        else
          res.end(
            gem
              ? 'data: {"candidates":[{"content":{"parts":[{"text":"ignore","thought":true},{"text":"o"},{"text":"k"}]},"finishReason":"STOP"}]}'
              : provider === "Anthropic"
                ? 'data: {"delta":{"text":"ok"}}\ndata: {"type":"message_stop"}'
                : 'data: {"choices":[{"delta":{"content":"ok"}}]}\ndata: [DONE]',
          );
      });
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    try {
      const a = server.address();
      if (!a || typeof a === "string") throw Error();
      const config = {
        provider,
        base: "http://127.0.0.1:" + a.port + "/v1",
        model,
      };
      const signal = new AbortController().signal;
      expect(await listModels(config, "fixture", signal)).toEqual([model]);
      expect(
        (await modelAdapter(config, "fixture").chat("hello", signal, () => {}))
          .text,
      ).toBe("ok");
      expect(requests[0].url).toBe("/v1/models");
      expect(requests[0].body).toBe("");
      expect(requests[1].url).toBe(
        gem
          ? "/v1/models/" + model + ":streamGenerateContent?alt=sse"
          : provider === "Anthropic"
            ? "/v1/messages"
            : "/v1/chat/completions",
      );
      for (const req of requests)
        expect(req.auth).toBe(
          gem || provider === "Anthropic" ? "fixture" : "Bearer fixture",
        );
      if (provider === "DeepSeek")
        expect(JSON.parse(requests[1].body)).toMatchObject({
          model: "deepseek-flash",
          thinking: { type: "disabled" },
        });
    } finally {
      server.close();
      server.closeAllConnections();
    }
  },
);

test("legacy SSE decoder rejects truncated UTF-8 after a complete message", async () => {
  const server = createServer((_, res) => {
    res.write('data: {"choices":[{"delta":{"content":"ok"}}]}\ndata: [DONE]\n');
    res.end(Buffer.from([0xe2, 0x82]));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const info = server.address();
    if (!info || typeof info === "string") throw Error();
    const adapter = modelAdapter(
      {
        provider: "Custom",
        model: "fixture",
        base: "http://127.0.0.1:" + info.port,
      },
      "",
    );
    await expect(
      adapter.chat("test", new AbortController().signal, () => {}),
    ).rejects.toThrow();
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
