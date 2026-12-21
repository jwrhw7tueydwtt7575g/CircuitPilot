import { checkStatus, incomplete, providerCall } from "./errors";
import { z } from "zod";
import type { ModelAdapter } from "./index";

export const model = "deepseek/deepseek-v4-flash";
export const flash41 = "deepseek/deepseek-v4.1-flash";
type Flash = typeof model | typeof flash41;
export const url = "https://api.commandcode.ai/provider/v1/chat/completions";

export function request(
  key: string,
  prompt: string,
  signal: AbortSignal,
  selected: Flash = model,
) {
  if (selected !== model && selected !== flash41)
    throw Error("Unsupported Command Code model");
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
      model: selected,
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
  if (!parsed.success) {
    const choice = z
      .object({
        choices: z.array(
          z.object({
            finish_reason: z.unknown(),
            message: z
              .object({
                reasoning: z.unknown().optional(),
                reasoning_content: z.unknown().optional(),
              })
              .optional(),
          }),
        ),
      })
      .safeParse(data).data?.choices[0];
    throw incomplete(
      choice?.finish_reason,
      Boolean(choice?.message?.reasoning || choice?.message?.reasoning_content),
      true,
    );
  }
  return {
    text: parsed.data.choices[0].message.content,
    usage: parsed.data.usage?.total_tokens,
  };
}
export function commandCode(
  key: string,
  selected: Flash = model,
): ModelAdapter {
  return {
    capabilities: { tools: false, json: "prompt", stream: false },
    async chat(prompt, signal, emit) {
      const result = await providerCall(signal, 90, async (deadline) => {
        const response = await fetch(request(key, prompt, deadline, selected));
        checkStatus(response);
        return readCompletion(response);
      });
      signal.throwIfAborted();
      if (result.text.includes(key.trim()))
        throw Error("Sensitive response blocked");
      emit(result.text);
      return result;
    },
  };
}
