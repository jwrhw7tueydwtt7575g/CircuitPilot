import { ideErrors, errorActivity } from "./ideErrors";
import { resolveDht } from "./dht";
import { scanPorts } from "./ports";
import { buildReport } from "./report";
import { preflight } from "../arduino-tools/preflight";
import { model as modelId } from "../providers/commandcode";
import { recovery } from "./recovery";
import { inventory } from "../arduino-tools/cli";
import * as v from "vscode";
import { run } from "../agent-core/run";
import type { ArduinoIDEAdapter } from "../ide-adapters/host";
import type { Connection } from "./provider";
import { client } from "./tools";
import { build } from "../arduino-tools/build";
import { fresh } from "../agent-core/context";
export async function agent(
  ctx: v.ExtensionContext,
  host: ArduinoIDEAdapter,
  fields: Record<string, string>,
  connection: Connection,
  signal: AbortSignal,
  show: (id: string, value: string) => unknown,
  debug = false,
  diagnostics?: (result: Awaited<ReturnType<typeof build>>) => void,
) {
  const importedErrors = ideErrors(fields.ideerrors);
  const initial = host.context();
  if (host.editor?.document.isDirty) throw Error("Save before starting");
  preflight(initial);
  const cli = client(ctx);
  if (!debug && !fields.task?.trim())
    throw Error("Describe a change or use Debug to check the current sketch.");
  let model: Awaited<ReturnType<Connection["connect"]>> | undefined;
  let portSummary: string | undefined;
  if (fields.scanports === "yes") {
    const choice = await v.window.showWarningMessage(
      "Allow one local Arduino CLI port scan? Addresses and device names stay local. Sharing the count and board match requires separate approval.",
      { modal: true },
      "Scan once",
    );
    signal.throwIfAborted();
    if (choice !== "Scan once")
      throw Error("Port scan declined. Run again without the port check.");
    fresh(initial, host.context());
    show("activity", "Checking available ports…");
    const report = await scanPorts(cli, initial, signal);
    fresh(initial, host.context());
    portSummary = report.summary;
    show("devices", report.local);
  }
  const history = recovery(ctx.globalStorageUri.fsPath, initial.root);
  let log = errorActivity(importedErrors);
  let before = initial;
  await run(
    debug
      ? "Repair compilation errors only. Keep the existing behavior and wiring."
      : fields.task,
    {
      context: () => host.context(),
      debug,
      importedErrors,
      portSummary,
      model: {
        capabilities: { tools: false, stream: false, json: "prompt" },
        async chat(prompt, s, emit, structured) {
          const current = host.context();
          model ??= await connection.connect(
            (debug ? "Compiler repair request" : "Task") +
              ", board target, filtered source and compiler errors" +
              (importedErrors ? ", plus pasted Arduino IDE errors" : "") +
              (portSummary
                ? ", plus this port summary (" + portSummary + ")"
                : "") +
              " for up to " +
              (debug ? 5 : 6) +
              " calls",
            s,
          );
          s.throwIfAborted();
          fresh(current, host.context());
          preflight(current);
          return model.chat(prompt, s, emit, structured);
        },
      },
      preflight,
      identity: modelId,
      async resolve(after, s) {
        if (
          initial.fqbn !== "arduino:avr:uno" ||
          !/^\s*#\s*include\s*[<"]DHT(?:_U)?\.h[>"]/m.test(after)
        )
          return true;
        const current = host.context();
        const list = async () => {
          const data = await cli.run("listLibraries", "", s);
          if (data.code) throw Error("Library discovery failed");
          return inventory(data.out);
        };
        return resolveDht(list, async (pin) => {
          s.throwIfAborted();
          fresh(current, host.context());
          if (
            (await v.window.showWarningMessage(
              "Install " +
                pin +
                " in isolated profile for " +
                current.file +
                "?",
              { modal: true, detail: after },
              "Install",
            )) !== "Install"
          )
            return false;
          fresh(current, host.context());
          preflight(current);
          show("activity", "Installing " + pin);
          const result = await cli.run("installLibrary", pin, s, true);
          if (result.code !== 0) throw Error("Install failed");
          fresh(current, host.context());
          return true;
        });
      },
      record: (e) => {
        history.record(e);
        const title = debug ? "Debug" : "Agent";
        const terminal = ["COMPLETE", "PAUSED", "FAILED", "CANCELLED"].includes(
          e.stage,
        );
        const label = {
          DISCOVER: "Checking sketch",
          PLAN: "Planning changes",
          BUILD: "Compiling sketch",
          BUILD_OK: "Build passed",
          CHECK: "Hardware behavior untested",
          DIAGNOSE: "Reading compiler errors",
          REPAIR: "Preparing repair " + e.attempt,
          RESOLVE_DEPS: "Checking dependencies",
          EDIT: "Waiting for edit approval",
          COMPLETE: "Finished",
          FAILED: "Failed",
          PAUSED: "Paused",
          CANCELLED: "Stopped",
        }[e.stage];
        log += (log ? "\n" : "") + label;
        if (terminal)
          show(
            e.stage === "FAILED" ? "error" : "notice",
            title +
              " · " +
              (e.stage === "COMPLETE"
                ? "Finished. Build passed. No device was flashed." +
                  (importedErrors
                    ? " Only the local build was verified. Recheck in Arduino IDE, which may use a different toolchain or library profile."
                    : "")
                : label + " · " + e.detail),
          );
        show("activity", log);
      },
      async approve(p, after, deps) {
        before = host.context();
        show("plan", [p.plan, ...p.assertions, deps].join("\n"));
        show("diff", "- " + p.find + "\n+ " + p.replacement);
        return (
          (await v.window.showWarningMessage(
            "Apply and save this change to " +
              before.file +
              " then compile? " +
              before.fqbn,
            { modal: true, detail: "- " + p.find + "\n+ " + p.replacement },
            "Apply and build",
          )) === "Apply and build"
        );
      },
      async save(after, s) {
        fresh(before, host.context());
        preflight(before);
        const d = host.editor!.document;
        await host.apply({ before, after });
        s.throwIfAborted();
        fresh({ ...before, text: after, version: d.version }, host.context());
        return d.save();
      },
      async compile(c, s) {
        const r = await build(cli, c, s);
        s.throwIfAborted();
        fresh(c, host.context());
        preflight(c);
        diagnostics?.(r);
        show("output", buildReport(r));
        show("details", JSON.stringify(r, null, 2));
        return r;
      },
    },
    signal,
  );
}
