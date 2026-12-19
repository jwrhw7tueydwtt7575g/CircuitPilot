import { scanPorts } from "./ports";
import { inventory, resolveLibrary } from "../arduino-tools/cli";
import * as v from "vscode";
import fs from "node:fs";
import path from "node:path";
import {
  Cli,
  cliExecutable,
  dependencies,
  pins,
  type Tool,
} from "../arduino-tools/cli";
import type { Context } from "../agent-core/context";
export function client(ctx: v.ExtensionContext) {
  const trusted = ctx.globalState.get<{ file: string; digest: string }>(
    "trustedCli",
  );
  if (!trusted?.file || !trusted.digest)
    throw Error("Use Choose CLI to verify a trusted executable first.");
  const dir = path.join(ctx.globalStorageUri.fsPath, "isolated");
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (!fs.lstatSync(dir).isDirectory())
    throw Error("Untrusted CLI profile directory");
  return new Cli(trusted.file, dir, trusted.digest);
}
export async function tools(
  ctx: v.ExtensionContext,
  c: Context,
  action: string,
  signal: AbortSignal,
  revalidate: () => void,
  progress: (s: string) => void,
) {
  if (action === "choosecli") {
    const file = (
      await v.window.showOpenDialog({
        canSelectMany: false,
        openLabel: "Trust Arduino CLI executable",
      })
    )?.[0];
    if (!file) return "Cancelled";
    signal.throwIfAborted();
    const cli = cliExecutable(file.fsPath);
    if (!(await trust(cli.file, cli.digest, signal))) return "Declined";
    await ctx.globalState.update("trustedCli", {
      file: cli.file,
      digest: cli.digest,
    });
    return "Trusted Arduino CLI · " + cli.file;
  }
  const cli = client(ctx);
  async function call(tool: Tool, input = "", approved = false) {
    const r = await cli.run(tool, input, signal, approved);
    if (r.code !== 0) throw Error(r.err || r.out || "CLI failed");
    return r.out;
  }
  if (action === "scan") {
    const report = await scanPorts(cli, c, signal);
    revalidate();
    return report.local;
  }
  if (action === "dependencies") {
    const libraries = await call("listLibraries");
    const installed = inventory(libraries);
    const files = fs.readdirSync(c.root);
    const headers = dependencies(c.text, files, []).map(({ header }) =>
      resolveLibrary(header, c.fqbn?.split(":")[1] ?? "", files, installed),
    );
    return [
      headers
        .map(
          (h) =>
            h.header +
            " · " +
            h.status +
            (h.required?.length ? " · " + h.required.join(", ") : ""),
        )
        .join("\n") || "No library includes found.",
      "Installed libraries",
      installed.map((l) => l.name + " " + l.version).join("\n") ||
        "None in this profile.",
    ].join("\n\n");
  }
  if (action === "install") {
    const pick = await v.window.showQuickPick([...pins]);
    if (
      !pick ||
      (await v.window.showWarningMessage(
        "Install official index entry " +
          pick +
          " into " +
          cli.dir +
          "? Existing version may change.",
        { modal: true },
        "Install",
      )) !== "Install"
    )
      return "Declined";
    signal.throwIfAborted();
    revalidate();
    progress("Installing " + pick);
    const core = pick === pins[0];
    await call(core ? "installCore" : "installLibrary", pick, true);
    return await call(core ? "listCores" : "listLibraries");
  }
  throw Error("Unsupported");
}

export async function trust(file: string, digest: string, signal: AbortSignal) {
  signal.throwIfAborted();
  const result = await v.window.showWarningMessage(
    "Trust this executable? Verify its source and SHA-256 before running it.",
    { modal: true, detail: file + "\nSHA-256 " + digest },
    "Trust",
  );
  signal.throwIfAborted();
  return result === "Trust";
}
