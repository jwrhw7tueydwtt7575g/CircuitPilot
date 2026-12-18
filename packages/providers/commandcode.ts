import { z } from "zod";
import type { ModelAdapter } from "./index";

export const model = "deepseek/deepseek-v4-flash";
export const url = "https://api.commandcode.ai/provider/v1/chat/completions";

export function request(key: string, prompt: string, signal: AbortSignal) {
  if (!key.trim() || /[\r\n]/.test(key))
    throw Error("Enter a Command Code API key");
  if (prompt.length > 32000) throw Error("Input too long");
  signal.throwIfAborted();
  return new Request(url, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(90000)]),
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + key.trim(),
    },
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: prompt }],
    }),
  });
}
const completion = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({ content: z.string().trim().min(1).max(32000) }),
        finish_reason: z.literal("stop").nullish(),
      }),
    )
    .min(1),
  usage: z
    .object({ total_tokens: z.number().int().nonnegative().optional() })
    .nullish(),
});
export async function readCompletion(response: Response) {
  if (!response.ok) throw Error("HTTP " + response.status);
  if (!response.body) throw Error("Empty Command Code response");
  const decoder = new TextDecoder();
  let body = "";
  for await (const chunk of response.body) {
    body += decoder.decode(chunk, { stream: true });
    if (body.length > 500000) throw Error("Response too large");
  }
  let data: unknown;
  try {
    data = JSON.parse(body + decoder.decode());
  } catch {
    throw Error("Invalid Command Code response");
  }
  const parsed = completion.safeParse(data);
  if (!parsed.success) throw Error("Incomplete Command Code response");
  return {
    text: parsed.data.choices[0].message.content,
    usage: parsed.data.usage?.total_tokens,
  };
}
export function commandCode(key: string): ModelAdapter {
  return {
    capabilities: { tools: false, json: "prompt", stream: false },
    async chat(prompt, signal, emit) {
      const result = await readCompletion(
        await fetch(request(key, prompt, signal)),
      );
      signal.throwIfAborted();
      if (result.text.includes(key.trim()))
        throw Error("Sensitive response blocked");
      emit(result.text);
      return result;
    },
  };
}
