import { expect, test } from "vitest";
import { request, readCompletion } from "../packages/providers/commandcode";
import { redact } from "../packages/providers";
import { message } from "../packages/extension/ui";

test("Command Code request is locked to the exact Flash model", async () => {
  const req = request(
    "test-credential",
    "Reply OK",
    new AbortController().signal,
  );
  expect(req.method).toBe("POST");
  expect(req.url).toBe(
    "https://api.commandcode.ai/provider/v1/chat/completions",
  );
  expect(req.redirect).toBe("error");
  expect(req.headers.get("authorization")).toBe("Bearer test-credential");
  expect(req.headers.get("content-type")).toBe("application/json");
  expect(await req.json()).toEqual({
    model: "deepseek/deepseek-v4-flash",
    messages: [{ role: "user", content: "Reply OK" }],
  });
});
test("reject endpoint, model and credential overrides in panel messages", () => {
  for (const action of ["testconnection", "agent", "ask"]) {
    expect(
      message.safeParse({ action, fields: { task: "test" } }).success,
    ).toBe(true);
    for (const field of ["base", "provider", "model", "key"])
      expect(
        message.safeParse({ action, fields: { [field]: "other" } }).success,
      ).toBe(false);
  }
  for (const action of ["preferences", "findmodels"])
    expect(message.safeParse({ action, fields: {} }).success).toBe(false);
});
test("Command Code credential safety", () => {
  expect(() => request(" ", "test", new AbortController().signal)).toThrow();
  expect(() => request("fixture", "test", AbortSignal.abort())).toThrow();
  expect(redact("user_" + "x".repeat(44))).toBe("[redacted]");
});
test("Command Code accepts completed JSON and rejects partial and HTTP errors", async () => {
  const payload = {
    choices: [{ message: { content: "OK" }, finish_reason: "stop" }],
    usage: { total_tokens: 23 },
  };
  expect(await readCompletion(Response.json(payload))).toEqual({
    text: "OK",
    usage: 23,
  });
  payload.choices[0].finish_reason = "length";
  await expect(readCompletion(Response.json(payload))).rejects.toThrow(
    "Incomplete",
  );
  await expect(
    readCompletion(new Response("private", { status: 401 })),
  ).rejects.toThrow(/^HTTP 401$/);
  await expect(readCompletion(new Response("invalid"))).rejects.toThrow(
    "Invalid",
  );
});
