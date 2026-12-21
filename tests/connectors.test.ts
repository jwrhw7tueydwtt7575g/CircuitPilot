import { test, expect, vi, afterEach } from "vitest";
import { Connection } from "../packages/extension/provider";
import { model, flash41, request } from "../packages/providers/commandcode";
const { pick, input, confirm } = vi.hoisted(() => ({
  pick: vi.fn(),
  input: vi.fn(),
  confirm: vi.fn(),
}));
vi.mock("vscode", () => ({
  window: {
    showQuickPick: pick,
    showInputBox: input,
    showWarningMessage: confirm,
  },
}));
const signal = new AbortController().signal;
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});
test("native picker supports both fixed Command Code models and preserves cancellation", async () => {
  const c = new Connection();
  expect(c.identity).toBe(model);
  pick.mockResolvedValueOnce("Command Code · DeepSeek V4.1 Flash");
  await c.choose(signal);
  expect(c.identity).toBe(flash41);
  expect((await request("fixture", "Hi", signal, flash41).json()).model).toBe(
    "deepseek/deepseek-v4.1-flash",
  );
  await c.choose(signal);
  expect(c.identity).toBe(flash41);
});
test.each(["Gemini", "OpenRouter"])(
  "%s uses selected origin and fresh credential only after consent",
  async (provider) => {
    const c = new Connection(),
      gem = provider === "Gemini";
    const id = gem ? "gemini-2.5-flash" : "vendor/model:free";
    input
      .mockResolvedValueOnce("old-token")
      .mockResolvedValueOnce(id)
      .mockResolvedValueOnce("new-token");
    await c.setKey(signal);
    pick.mockResolvedValueOnce(provider);
    await c.choose(signal);
    expect(c.configured).toBe(false);
    const fetcher = vi.fn(async (url: string, init: RequestInit) => {
      expect(url).toBe(
        gem
          ? "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:streamGenerateContent?alt=sse"
          : "https://openrouter.ai/api/v1/chat/completions",
      );
      expect(init.redirect).toBe("error");
      expect(JSON.stringify(init)).not.toContain("old-token");
      expect(
        new Headers(init.headers).get(gem ? "x-goog-api-key" : "authorization"),
      ).toBe(gem ? "new-token" : "Bearer new-token");
      return new Response(
        gem
          ? 'data: {"candidates":[{"content":{"parts":[{"text":"OK"}]},"finishReason":"STOP"}]}'
          : 'data: {"choices":[{"delta":{"content":"OK"}}]}\ndata: [DONE]',
      );
    });
    vi.stubGlobal("fetch", fetcher);
    await expect(c.connect("test", signal)).rejects.toThrow("Declined");
    expect(fetcher).not.toHaveBeenCalled();
    confirm.mockResolvedValueOnce("Send");
    const adapter = await c.connect("test", signal);
    expect(confirm.mock.calls.at(-1)?.[0]).toContain(id);
    expect((await adapter.chat("Hi", signal, () => {})).text).toBe("OK");
    expect(fetcher).toHaveBeenCalledTimes(1);
  },
);
test("Ollama discovery and chat use loopback, no key and no cloud fallback", async () => {
  const c = new Connection();
  pick.mockResolvedValueOnce("Ollama").mockResolvedValueOnce("qwen:1");
  const fetcher = vi.fn(async (url: URL | string, init: RequestInit) => {
    expect(new Headers(init.headers).has("authorization")).toBe(false);
    if (String(url) === "http://127.0.0.1:11434/api/tags")
      return Response.json({
        models: [{ name: "qwen:1" }, { name: "remote:cloud" }],
      });
    expect(url).toBe("http://127.0.0.1:11434/api/chat");
    return new Response('{"message":{"content":"OK"},"done":true}');
  });
  vi.stubGlobal("fetch", fetcher);
  await c.choose(signal);
  expect(pick.mock.calls[1][0]).toEqual(["qwen:1"]);
  confirm.mockResolvedValueOnce("Send");
  const adapter = await c.connect("test", signal);
  expect((await adapter.chat("Hi", signal, () => {})).text).toBe("OK");
  expect(input).not.toHaveBeenCalled();
});
test("invalid model selection preserves current connector and partial streams stay private", async () => {
  const c = new Connection();
  pick.mockResolvedValue("OpenRouter");
  input
    .mockResolvedValueOnce("https://invalid")
    .mockResolvedValueOnce("vendor/model")
    .mockResolvedValueOnce("fixture-token");
  await expect(c.choose(signal)).rejects.toThrow("Invalid model");
  expect(c.identity).toBe(model);
  await c.choose(signal);
  confirm.mockResolvedValue("Send");
  const adapter = await c.connect("test", signal);
  const emit = vi.fn();
  for (const output of [
    '{"delta":{"content":"bad"},"finish_reason":"length"}',
    '{"delta":{"content":"fixture-token"}}',
  ]) {
    vi.stubGlobal(
      "fetch",
      async () =>
        new Response('data: {"choices":[' + output + "]}\ndata: [DONE]"),
    );
    await expect(adapter.chat("Hi", signal, emit)).rejects.toThrow();
  }
  expect(emit).not.toHaveBeenCalled();
});

test.each(["Gemini", "OpenRouter", "Ollama"])(
  "%s buffers incomplete streams and blocks credential echoes",
  async (provider) => {
    const c = new Connection(),
      local = provider === "Ollama",
      gem = provider === "Gemini";
    pick.mockResolvedValueOnce(provider).mockResolvedValueOnce("qwen:1");
    input
      .mockResolvedValueOnce(gem ? "gemini-2.5-flash" : "vendor/model")
      .mockResolvedValueOnce("fixture-key");
    vi.stubGlobal("fetch", async () =>
      Response.json({ models: [{ name: "qwen:1" }] }),
    );
    await c.choose(signal);
    confirm.mockResolvedValue("Send");
    const adapter = await c.connect("test", signal);
    const emit = vi.fn();
    const stream = (text: string, complete: boolean) =>
      local
        ? JSON.stringify({ message: { content: text }, done: complete })
        : gem
          ? "data: " +
            JSON.stringify({
              candidates: [
                {
                  content: { parts: [{ text }] },
                  finishReason: complete ? "STOP" : null,
                },
              ],
            })
          : "data: " +
            JSON.stringify({ choices: [{ delta: { content: text } }] }) +
            (complete ? "\ndata: [DONE]" : "");
    vi.stubGlobal("fetch", async () => new Response(stream("partial", false)));
    await expect(adapter.chat("hi", signal, emit)).rejects.toThrow(
      "Incomplete",
    );
    if (!local) {
      vi.stubGlobal(
        "fetch",
        async () => new Response(stream("fixture-key", true)),
      );
      await expect(adapter.chat("hi", signal, emit)).rejects.toThrow(
        "Sensitive",
      );
    }
    expect(emit).not.toHaveBeenCalled();
  },
);
