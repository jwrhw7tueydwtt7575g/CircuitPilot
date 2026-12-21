// Extract exactly one proposal. Never choose between alternative patches.
export function modelJson(raw: string): unknown {
  let text = raw.trim();
  const fence =
    /^[^{[\x60]*\x60{3}(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n[ \t]*\x60{3}[^}\]\x60]*$/i.exec(
      text,
    );
  if (fence) text = fence[1].trim();
  else if (!text.startsWith("{") && !text.startsWith("[")) {
    const offset = text.search(/[\[{]/);
    if (offset < 0 || /[\x60}\]]/.test(text.slice(0, offset)))
      throw new SyntaxError("Expected one JSON value");
    text = text.slice(offset);
  }
  const end = Math.max(text.lastIndexOf("}"), text.lastIndexOf("]"));
  if (end < 0 || /[\x60\[{]/.test(text.slice(end + 1)))
    throw new SyntaxError("Expected one JSON value");
  return JSON.parse(text.slice(0, end + 1));
}
