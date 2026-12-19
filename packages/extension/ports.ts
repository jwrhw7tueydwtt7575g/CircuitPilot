import { portKey } from "../arduino-tools/serial";
import { ports, type Cli } from "../arduino-tools/cli";
import type { Context } from "../agent-core/context";

export function portReport(raw: string, c: Pick<Context, "port" | "fqbn">) {
  const list = ports(raw);
  const current = list.find(
    (p) => portKey(p.address) === portKey(c.port ?? ""),
  );
  const matches = current?.choices.some(
    (b) => b.fqbn === c.fqbn?.split(":").slice(0, 3).join(":"),
  );
  const summary = [
    list.length + (list.length === 1 ? " port detected." : " ports detected."),
    !c.port
      ? "No port selected."
      : !current
        ? "Selected port absent."
        : !current.choices.length
          ? "Selected port detected. Board unidentified."
          : matches
            ? "Selected board is a candidate on the selected port."
            : "Selected board differs from detected candidates.",
  ].join(" ");
  const lines = list.map((p) =>
    [
      p.address,
      p.protocol,
      portKey(p.address) === portKey(c.port ?? "") ? "Selected" : "",
      p.choices.map((b) => b.name + " (" + b.fqbn + ")").join(", ") ||
        "Board unidentified",
    ]
      .filter(Boolean)
      .join(" · "),
  );
  return {
    summary,
    local: [
      summary,
      ...lines,
      "Select a board and port in the IDE. You can compile without a connected board.",
    ].join("\n"),
  };
}
export async function scanPorts(cli: Cli, c: Context, signal: AbortSignal) {
  const result = await cli.run("listBoards", "", signal);
  signal.throwIfAborted();
  if (result.code !== 0)
    throw Error("Port scan failed. Check the Arduino CLI configuration.");
  try {
    return portReport(result.out, c);
  } catch {
    throw Error("Unreadable Arduino CLI port list. Check the CLI version.");
  }
}
