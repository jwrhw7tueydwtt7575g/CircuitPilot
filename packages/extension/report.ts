import { portableBasename } from "../agent-core/paths";
import type { build } from "../arduino-tools/build";
import type { validate } from "../validation";

export function buildReport(r: Awaited<ReturnType<typeof build>>) {
  const errors = r.diagnostics.map((d) =>
    [
      d.file && portableBasename(d.file),
      d.line && "line " + d.line,
      d.severity,
      d.message,
    ]
      .filter(Boolean)
      .join(" · "),
  );
  const firmware = r.binaries
    .filter((b) => /\.ino\.(bin|hex)$/.test(b.file))
    .map((b) => portableBasename(b.file));
  return [
    r.target,
    ...errors,
    ...firmware,
    r.status === "BUILD_PASSED"
      ? "Compiled only. No device was flashed."
      : !errors.length
        ? r.log || "Firmware was not generated."
        : "",
  ]
    .filter(Boolean)
    .join("\n");
}
export function wiringReport(r: ReturnType<typeof validate>) {
  if (!r.problems)
    return r.reason ?? "Select Arduino Uno in the IDE to check wiring.";
  return [
    ...r.problems,
    ...(r.unknown ?? []),
    r.baud ? "Serial · " + r.baud + " baud" : "",
    "Static checks only. Verify the physical setup separately.",
  ]
    .filter(Boolean)
    .join("\n");
}
