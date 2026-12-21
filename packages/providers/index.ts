import { checkStatus, incomplete, providerCall } from "./errors";
import { z } from "zod";
export const bases = {
  Ollama: "http://127.0.0.1:11434",
  DeepSeek: "https://api.deepseek.com",
  OpenAI: "https://api.openai.com/v1",
  Groq: "https://api.groq.com/openai/v1",
  OpenRouter: "https://openrouter.ai/api/v1",
  Gemini: "https://generativelanguage.googleapis.com/v1beta",
  Anthropic: "https://api.anthropic.com/v1",
  Custom: "",
};
export type Provider = keyof typeof bases;
export const presets: Partial<Record<Provider, string>> = {
  DeepSeek: "deepseek-flash",
  Gemini: "gemini-3.5-flash-lite",
};
export const modelId = z
  .string()
  .regex(/^[\w.:/-]{1,120}$/)
  .refine(
    (id) => !/(?:sk-[\w-]{10}|AIza[\w-]{20})/.test(id),
    "Use the API key prompt",
  );
export const settings = z.object({
  provider: z.enum(
    Object.keys(bases) as [keyof typeof bases, ...(keyof typeof bases)[]],
  ),
  model: modelId,
  base: z.string().max(256).optional(),
});
// Detect credential values, not ordinary identifiers or discussion of them.
export function redact(text: string) {
  return text
    .replace(
      /-----BEGIN [^\r\n]*PRIVATE KEY-----[\s\S]*?(?:-----END [^\r\n]*PRIVATE KEY-----|$)/g,
      "[redacted]",
    )
    .replace(
      /\b(?:user_(?:[a-zA-Z0-9]{32,}|(?=[\w-]*\d)(?=[\w-]*[A-Z])[\w-]{32,})|sk-[\w-]{10,}|AIza[\w-]{20,})\b/g,
      "[redacted]",
    )
    .replace(/\bbearer[ \t]+[^\s"',;]+/gi, "[redacted]")
    .replace(
      /\bwifi\s*\.\s*(?:begin|softAP)\s*\([^)]*["'][^)]*\)/gi,
      "[redacted]",
    )
    .replace(
      /(?:#define[ \t]+\w*(?:secret|password|passwd|ssid|token|api_?key|wifi_pass|private_key)\w*[ \t]+|\b[\w-]{0,64}(?:secret|password|passwd|ssid|token|api[ _-]?key|authorization|wifi_pass|private[ _-]?key)[\w-]{0,64}(?:\[\])?["']?[ \t]*(?:=(?!=)|:|[ \t]+is\b)[ \t]*)(?:"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|[^\s,;]+)/gi,
      (assignment: string, offset: number, input: string) => {
        // Typed numeric declarations are common in tokenizers and Wi-Fi status checks.
        const preceding = input.slice(Math.max(0, offset - 32), offset);
        if (
          /\b(?:int|long|short|bool|byte|size_t|u?int\d+_t)[ \t]+$/i.test(
            preceding,
          ) &&
          /^(?:\w*token\w*|wifiStatus)\s*=\s*(?:\d+|true|false)$/i.test(
            assignment,
          )
        )
          return assignment;
        return "[redacted]";
      },
    );
}
export const proposal = z.strictObject({
  plan: z.string().max(1500),
  assertions: z.array(z.string().max(200)).max(10),
  tool: z.literal("replace"),
  find: z.string().max(32000),
  replacement: z.string().max(32000),
});
export interface ModelAdapter {
  capabilities: { tools: boolean; json: "prompt"; stream: boolean };
  chat(
    prompt: string,
    signal: AbortSignal,
    emit: (text: string) => void,
    structured?: boolean | z.core.JSONSchema.BaseSchema,
  ): Promise<{ text: string; usage: unknown }>;
}
export function modelAdapter(
  config: z.infer<typeof settings>,
  key: string,
): ModelAdapter & { url: string } {
  const { provider: p, model } = config;
  const root = endpoint(config);
  const oll = p === "Ollama",
    gem = p === "Gemini",
    ant = p === "Anthropic";
  const url =
    root.href.replace(/\/$/, "") +
    (oll
      ? "/api/chat"
      : gem
        ? "/models/" +
          encodeURIComponent(model) +
          ":streamGenerateContent?alt=sse"
        : ant
          ? "/messages"
          : "/chat/completions");
  return {
    url,
    capabilities: { tools: false, json: "prompt", stream: true },
    async chat(
      prompt,
      signal,
      emit,
      structured: boolean | z.core.JSONSchema.BaseSchema = false,
    ) {
      if (prompt.length > 32000) throw Error("Input too long");
      const headers = authHeaders(p, key);
      const messages = [{ role: "user", content: prompt }];
      const body = gem
        ? {
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { maxOutputTokens: 2048 },
          }
        : {
            model,
            messages,
            stream: true,
            ...(p === "DeepSeek" ? { thinking: { type: "disabled" } } : {}),
            ...(oll
              ? {
                  options: {
                    num_predict: 2048,
                    temperature: structured ? 0 : 0.3,
                  },
                  ...(structured
                    ? {
                        format:
                          typeof structured === "object"
                            ? structured
                            : z.toJSONSchema(
                                proposal.extend({ find: z.literal("@sketch") }),
                              ),
                      }
                    : {}),
                }
              : p === "OpenAI"
                ? {
                    max_completion_tokens: 2048,
                    stream_options: { include_usage: true },
                  }
                : { max_tokens: 2048 }),
          };
      return providerCall(signal, 90, async (deadline) => {
        const response = await fetch(url, {
          method: "POST",
          headers,
          body: JSON.stringify(body),
          redirect: "error",
          signal: deadline,
        });
        checkStatus(response, p);
        if (!response.body) throw incomplete(null, false);
        let finishReason: unknown,
          reasoning = false;
        let text = "",
          buf = "",
          usage: unknown,
          done = false,
          total = 0;
        const decoder = new TextDecoder("utf-8", { fatal: true });
        function line(s: string) {
          if (!oll && !s.startsWith("data:")) return;
          const data = (oll ? s : s.slice(5)).trim();
          if (!data) return;
          if (!gem && !oll && !ant && data === "[DONE]") {
            done = true;
            return;
          }
          let x;
          try {
            x = JSON.parse(data);
          } catch {
            throw Error("Invalid provider JSON");
          }
          if (x.error) throw Error("Provider stream error");
          const finish = oll
            ? x.done_reason
            : gem
              ? x.candidates?.[0]?.finishReason
              : x.choices?.[0]?.finish_reason;
          finishReason = finish ?? finishReason;
          reasoning ||= Boolean(
            x.choices?.[0]?.delta?.reasoning ||
            x.choices?.[0]?.delta?.reasoning_content ||
            x.message?.thinking ||
            x.candidates?.[0]?.content?.parts?.some?.(
              (part: { thought?: boolean }) => part.thought,
            ),
          );
          if (finish && finish !== (gem ? "STOP" : "stop"))
            throw incomplete(finishReason, reasoning);
          const chunk = oll
            ? x.message?.content
            : gem
              ? geminiText(x.candidates?.[0]?.content?.parts)
              : ant
                ? x.delta?.text
                : x.choices?.[0]?.delta?.content;
          if (typeof chunk === "string") {
            text += chunk;
            emit(chunk);
          }
          usage = x.usage ?? x.usageMetadata ?? x.eval_count ?? usage;
          done ||= !!(
            (oll && x.done === true) ||
            (ant && x.type === "message_stop") ||
            (gem && finish === "STOP")
          );
        }
        for await (const bytes of response.body) {
          if ((total += bytes.length) > 500000) throw Error("Stream limit");
          buf += decoder.decode(bytes, { stream: true });
          const lines = buf.split("\n");
          buf = lines.pop()!;
          lines.forEach(line);
          if (text.length > 32000) throw Error("Output limit");
        }
        line(buf + decoder.decode());
        if (text.length > 32000) throw Error("Output limit");
        if (!text || !done) throw incomplete(finishReason, reasoning);
        return { text, usage };
      });
    },
  };
}

export async function localModels(base: string, signal: AbortSignal) {
  const url = new URL(base || bases.Ollama);
  if (
    !["127.0.0.1", "localhost"].includes(url.hostname) ||
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    throw Error("Choose a loopback Ollama server");
  return providerCall(signal, 10, async (deadline) => {
    const r = await fetch(new URL("/api/tags", url), {
      signal: deadline,
      redirect: "error",
    });
    checkStatus(r, "Ollama");
    if (!r.body) throw Error("Ollama unavailable");
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let data = "";
    for await (const part of r.body) {
      data += decoder.decode(part, { stream: true });
      if (data.length > 500000) throw Error("Too many models");
    }
    return z
      .object({ models: z.array(z.object({ name: settings.shape.model })) })
      .parse(JSON.parse(data + decoder.decode()))
      .models.map((x) => x.name);
  });
}

type Target = Pick<z.infer<typeof settings>, "provider" | "base">;
export function endpoint(config: Target) {
  const p = config.provider;
  if (!config.base && !bases[p])
    throw Error(
      "Enter a base URL including the API version, e.g. https://host.example/v1",
    );
  const root = new URL(config.base || bases[p]);
  if (
    root.username ||
    root.password ||
    root.search ||
    root.hash ||
    !(
      root.protocol === "https:" ||
      (root.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(root.hostname))
    )
  )
    throw Error("Use HTTPS or local HTTP");

  return root;
}
function geminiText(parts: unknown) {
  if (!Array.isArray(parts)) return "";
  return parts
    .flatMap((part) =>
      part && !part.thought && typeof part.text === "string" ? [part.text] : [],
    )
    .join("");
}
function authHeaders(p: Provider, key: string) {
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  if (p === "Anthropic")
    Object.assign(headers, {
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
    });
  else if (p === "Gemini") headers["x-goog-api-key"] = key;
  else if (key) headers.authorization = "Bearer " + key;

  return headers;
}
export class PanelKeys {
  private readonly keys = new Map<string, string>();
  private scope(target: Target) {
    return JSON.stringify([
      target.provider,
      endpoint(target).href.replace(/\/$/, ""),
    ]);
  }
  get(target: Target) {
    return this.keys.get(this.scope(target));
  }
  set(target: Target, key: string) {
    if (!key.trim() || /[\r\n]/.test(key)) throw Error("Invalid API key");
    this.keys.set(this.scope(target), key.trim());
  }
  clear() {
    this.keys.clear();
  }
}
export function catalogUrl(target: Target) {
  return (
    endpoint(target).href.replace(/\/$/, "") +
    (target.provider === "Ollama" ? "/api/tags" : "/models")
  );
}
export async function listModels(
  target: Target,
  key: string,
  signal: AbortSignal,
) {
  const url = catalogUrl(target);
  if (target.provider === "Ollama" && !key)
    return localModels(target.base || "", signal);
  return providerCall(signal, 20, async (deadline) => {
    const r = await fetch(url, {
      headers: authHeaders(target.provider, key),
      redirect: "error",
      signal: deadline,
    });
    checkStatus(r, target.provider);
    if (!r.body) throw Error("Missing model list. Enter a model ID manually.");
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let body = "";
    for await (const chunk of r.body) {
      body += decoder.decode(chunk, { stream: true });
      if (body.length > 5000000)
        throw Error("Model list too large. Enter a model ID manually.");
    }
    let data: unknown;
    try {
      data = JSON.parse(body + decoder.decode());
    } catch {
      throw Error("Invalid model list. Enter a model ID manually.");
    }
    const parsed = z
      .object({
        models: z
          .array(
            z.object({
              name: z.string(),
              supportedGenerationMethods: z.array(z.string()).optional(),
            }),
          )
          .optional(),
        data: z.array(z.object({ id: z.string() })).optional(),
      })
      .safeParse(data);
    if (!parsed.success)
      throw Error("Unrecognized model list. Enter a model ID manually.");
    const ids =
      target.provider === "Gemini" || target.provider === "Ollama"
        ? (parsed.data.models ?? [])
            .filter(
              (m) =>
                !m.supportedGenerationMethods ||
                m.supportedGenerationMethods.includes("generateContent"),
            )
            .map((m) => m.name.replace(/^models\//, ""))
        : (parsed.data.data ?? []).map((m) => m.id);
    return [...new Set(ids.filter((id) => modelId.safeParse(id).success))];
  });
}
