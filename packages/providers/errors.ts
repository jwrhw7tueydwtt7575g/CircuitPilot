// Never display remote error bodies, raw network exceptions, or reasoning text.
export class ProviderError extends Error {}
export function checkStatus(response: Response, provider = "Command Code") {
  if (response.ok) return;
  const prefix = "HTTP " + response.status;
  if (provider === "Gemini" && response.status === 400)
    throw new ProviderError(
      prefix +
        " · Gemini rejected the request. Check the model ID, request size and API key using Set API key.",
    );
  if (
    provider === "Ollama" &&
    (response.status === 401 || response.status === 403)
  )
    throw new ProviderError(
      prefix +
        " · Local model access denied. Check the loopback Ollama service and installed model. CircuitPilot sends no key to Ollama.",
    );
  if (response.status === 401 || response.status === 403)
    throw new ProviderError(
      prefix + " · Access denied. Use Set API key and check model access.",
    );
  if (response.status === 429) {
    const raw = response.headers.get("retry-after")?.trim() ?? "";
    const wait = /^\d{1,9}$/.test(raw)
      ? Number(raw)
      : /^[A-Z][a-z]{2}, \d{2} [A-Z][a-z]{2} \d{4} \d\d:\d\d:\d\d GMT$/.test(
            raw,
          )
        ? Math.max(0, Math.ceil((Date.parse(raw) - Date.now()) / 1000))
        : NaN;
    throw new ProviderError(
      prefix +
        " · Rate limit reached. " +
        (Number.isFinite(wait)
          ? "Retry after " + wait + " seconds."
          : "Wait before trying again."),
    );
  }
  throw new ProviderError(
    prefix + " · Check provider status and model access before retrying.",
  );
}
export async function providerCall<T>(
  signal: AbortSignal,
  seconds: number,
  call: (deadline: AbortSignal) => Promise<T>,
) {
  signal.throwIfAborted();
  const deadline = AbortSignal.any([
    signal,
    AbortSignal.timeout(seconds * 1000),
  ]);
  try {
    const result = await call(deadline);
    deadline.throwIfAborted();
    return result;
  } catch (e) {
    signal.throwIfAborted();
    if (deadline.aborted || (e instanceof Error && e.name === "TimeoutError"))
      throw new ProviderError(
        "Provider timed out after " +
          seconds +
          " seconds. Check connectivity or try a shorter request.",
      );
    if (
      e instanceof TypeError ||
      (e instanceof Error &&
        /^(fetch failed|network error|terminated)$/i.test(e.message))
    )
      throw new ProviderError(
        "Provider network failure. Check the connection and whether the service is running, then try again.",
      );
    throw e;
  }
}
export function incomplete(
  finish: unknown,
  reasoning: boolean,
  command = false,
) {
  const reason =
    typeof finish === "string" &&
    /^(stop|length|max_tokens|safety|content_filter|tool_calls|error|recitation|other)$/i.test(
      finish,
    )
      ? finish
      : "unknown";
  return new ProviderError(
    "Incomplete " +
      (command ? "Command Code" : "model") +
      " response (finish_reason: " +
      reason +
      (reasoning ? ", reasoning returned" : "") +
      "). Try a shorter task or check the selected model.",
  );
}
