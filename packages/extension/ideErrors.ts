import { redact } from "../providers";

export const MAX_IDE_ERRORS = 8000;

export function ideErrors(raw = "") {
  if (raw.length > MAX_IDE_ERRORS)
    throw Error(
      `Pasted Arduino IDE errors are limited to ${MAX_IDE_ERRORS} characters.`,
    );
  return redact(raw.replace(/\r\n?/g, "\n").trim()).slice(0, MAX_IDE_ERRORS);
}

export function errorActivity(errors: string) {
  return errors
    ? `Using pasted Arduino IDE errors (${errors.length} chars)`
    : "";
}
