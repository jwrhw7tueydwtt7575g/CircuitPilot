import { buildReport, wiringReport } from "./report";
import { stripVTControlCharacters } from "node:util";
import path from "node:path";
import { executableHash } from "../arduino-tools/executable";
import { recovery } from "./recovery";
import { canRecheck } from "../agent-core/run";
import { model as modelId } from "../providers/commandcode";
import { Simavr } from "../simulation";
import { validate, lookup } from "../validation";
import { agent } from "./agent";
import { build } from "../arduino-tools/build";
import { client, trust } from "./tools";
import { fresh } from "../agent-core/context";
import { tools } from "./tools";
import { Connection, promptText } from "./provider";
import * as v from "vscode";
import type { ArduinoContext } from "vscode-arduino-api";
import { ArduinoIDEAdapter } from "../ide-adapters/host";
import type { Patch } from "../agent-core/context";
import { html, message, update } from "./ui";
export async function activate(ctx: v.ExtensionContext) {
  const bridge = v.extensions.getExtension<ArduinoContext>(
    "dankeboy36.vscode-arduino-api",
  );
  const api =
    bridge?.packageJSON.version === "0.1.2"
      ? await bridge.activate().then(
          (x) => x,
          () => undefined,
        )
      : undefined;
  const host = new ArduinoIDEAdapter(api);

  const problems = v.languages.createDiagnosticCollection("CircuitPilot");
  ctx.subscriptions.push(
    problems,
    v.workspace.onDidChangeTextDocument((e) => problems.delete(e.document.uri)),
  );
  ctx.subscriptions.push(
    v.commands.registerCommand("circuitpilot.hello", () =>
      v.window.showInformationMessage("Hello World from CircuitPilot"),
    ),
    v.commands.registerCommand("circuitpilot.open", () => {
      const panel = v.window.createWebviewPanel(
        "circuitpilot",
        "CircuitPilot",
        v.ViewColumn.Beside,
        {
          enableScripts: true,
          localResourceRoots: [],
          retainContextWhenHidden: true,
        },
      );
      const show = (id: string, value: string) =>
        panel.webview.postMessage(
          update.parse({ id, value: value.slice(-240000) }),
        );
      const history = () =>
        recovery(ctx.globalStorageUri.fsPath, host.context().root);
      const connection = new Connection();
      let pending: Patch | undefined, running: AbortController | undefined;
      let lastDirty: boolean | undefined;
      function refresh() {
        lastDirty = host.editor?.document.isDirty;
        const trusted = ctx.globalState.get<{ file: string; digest: string }>(
          "trustedCli",
        );
        show(
          "cli",
          trusted?.digest ? "Selected · " + path.basename(trusted.file) : "",
        );
        show("key", connection.configured ? "Session key set" : "");
        show("pending", pending ? "yes" : "");
        show("undo", host.undo ? "yes" : "");
        try {
          const c = host.context();
          show(
            "info",
            path.basename(c.file) +
              (host.editor?.document.isDirty ? " · Unsaved" : ""),
          );
          show(
            "board",
            c.fqbn === "arduino:avr:uno"
              ? "Arduino Uno"
              : c.fqbn === "arduino:esp32:nano_nora"
                ? "Nano ESP32"
                : (c.fqbn ?? ""),
          );
          show("port", c.port ?? "");
        } catch {
          show("info", "Select a sketch tab");
          show("board", "");
          show("port", "");
        }
      }
      const subscriptions = [
        v.workspace.onDidSaveTextDocument(refresh),
        v.workspace.onDidChangeTextDocument((e) => {
          if (
            e.document === host.editor?.document &&
            lastDirty !== e.document.isDirty
          )
            refresh();
        }),
        v.window.onDidChangeActiveTextEditor((e) => {
          if (e) {
            host.editor = e;
            refresh();
          }
        }),
        ...(["fqbn", "port", "sketchPath"] as const).map((k) =>
          api?.onDidChange(k)(refresh),
        ),
      ];
      panel.onDidDispose(() => {
        running?.abort();
        connection.clear();
        subscriptions.forEach((s) => s?.dispose());
      });
      panel.webview.onDidReceiveMessage(async (raw) => {
        const data = message.safeParse(raw);
        if (!data.success) return;
        const { action, fields } = data.data;
        if (action === "ready") {
          refresh();
          return;
        }
        if (action === "stop") {
          running?.abort();
          return;
        }
        if (running) return;
        const controller = (running = new AbortController());
        show("progress", "Working");
        try {
          if (
            !["apply", "setapikey", "forgetkey", "choosecli"].includes(action)
          )
            pending = undefined;
          if (action === "clear") {
            pending = undefined;
            for (const id of ["output", "diff", "activity", "plan"])
              show(id, "");
            return;
          }
          if (action === "forgetkey") {
            connection.clear();
            show("connection", "Command Code key cleared.");
            return;
          }
          if (action === "setapikey") {
            await connection.setKey(controller.signal);
            show(
              "connection",
              "Command Code key set for this session. Test connection to verify.",
            );
            return;
          }
          if (action === "history" || action === "export") {
            const events = history().read().runs;
            const safe = JSON.stringify(
              events.map(({ time, stage, count, attempt }) => ({
                time,
                stage,
                count,
                attempt,
              })),
              null,
              2,
            );
            show(
              "output",
              action === "history"
                ? events
                    .map(
                      (e) =>
                        new Date(e.time).toLocaleString() +
                        "  ·  " +
                        e.stage.replaceAll("_", " ") +
                        "  ·  attempt " +
                        (e.attempt + 1),
                    )
                    .reverse()
                    .join("\n") || "No Agent runs for this sketch yet."
                : safe,
            );
            if (
              action === "export" &&
              (await v.window.showInformationMessage(
                "Copy displayed stages, counts and timestamps only?",
                { modal: true },
                "Copy",
              )) === "Copy"
            )
              await v.env.clipboard.writeText(safe);
            return;
          }
          const c = host.context();
          if (
            ["simulate", "build", "agent", "debug", "recheck"].includes(
              action,
            ) &&
            host.editor?.document.isDirty
          )
            throw Error("Save before build");
          if ((action === "agent" || action === "debug") && !c.fqbn)
            throw Error(
              "Choose a target board in the Arduino IDE toolbar. Ask also works without a board or CLI.",
            );
          if (action === "simulate") {
            if (
              c.fqbn !== "arduino:avr:uno" ||
              Object.keys(fields).some((k) => k.startsWith("part") && fields[k])
            )
              throw Error("UNSUPPORTED. Uno built-in LED and Serial only");
            const cli = client(ctx);
            const file = (
              await v.window.showOpenDialog({
                canSelectMany: false,
                openLabel: "Trust simavr or uno-cycles for PULSE test",
              })
            )?.[0];
            if (!file) return;
            const digest = executableHash(file.fsPath);
            if (!(await trust(file.fsPath, digest, controller.signal))) return;
            fresh(c, host.context());
            const r = await build(cli, c, controller.signal);
            fresh(c, host.context());
            const hex = r.binaries.find((b) => b.file.endsWith(".ino.hex"));
            if (!hex || r.status !== "BUILD_PASSED")
              throw Error(r.log || "No firmware");
            const simulator = new Simavr(file.fsPath, 20000, digest);
            const result = await simulator.start(
              c.fqbn,
              hex,
              controller.signal,
              (s) => show("output", stripVTControlCharacters(s)),
            );
            fresh(c, host.context());
            show(
              result.status === "PASS" ? "notice" : "error",
              "Simulation · " + result.status + " · " + result.expected,
            );
            show(
              "activity",
              simulator.timed
                ? "Measured in simulated CPU cycles. Hardware untested."
                : "Serial count only. Timing and hardware untested.",
            );
            show("details", JSON.stringify(result, null, 2));
          }
          if (action === "sources") {
            const matches = lookup(
              fields.query.trim(),
              c.fqbn === "arduino:esp32:nano_nora"
                ? "nano"
                : c.fqbn === "arduino:avr:uno"
                  ? "uno"
                  : "unsupported",
            );
            show(
              "output",
              matches.map((m) => m.component + "\n" + m.url).join("\n\n") ||
                "No matching reference. Select Uno or Nano ESP32 and try a different keyword.",
            );
          }
          if (action === "checkwiring") {
            const rows = ["a", "b", "c"]
              .filter((k) => fields["part" + k])
              .map((k) => {
                const pin = fields["pin" + k].trim(),
                  voltage = fields["volt" + k].trim();
                if (
                  !pin ||
                  !voltage ||
                  !Number.isInteger(Number(pin)) ||
                  !Number.isFinite(Number(voltage))
                )
                  throw Error(
                    "Enter a digital pin number and logic voltage for each selected part.",
                  );
                return {
                  component: fields["part" + k],
                  pin: Number(pin),
                  voltage: Number(voltage),
                };
              });
            const report = validate(c.fqbn, rows, c.text);
            show(
              report.status === "NO_DETECTED_CONFLICT" ? "notice" : "error",
              report.status.replaceAll("_", " "),
            );
            show("output", wiringReport(report));
            show("details", JSON.stringify(report, null, 2));
          }
          const publishDiagnostics = (r: Awaited<ReturnType<typeof build>>) => {
            const doc = host.editor!.document;
            problems.set(
              doc.uri,
              r.diagnostics.flatMap((x) => {
                if (
                  !x.line ||
                  !x.file ||
                  x.line > doc.lineCount ||
                  x.line < 1 ||
                  !x.file.endsWith("/" + c.file.split("/").pop())
                )
                  return [];
                const item = new v.Diagnostic(
                  doc.lineAt(x.line - 1).range,
                  x.message,
                  x.severity === "warning"
                    ? v.DiagnosticSeverity.Warning
                    : v.DiagnosticSeverity.Error,
                );
                item.source = "CircuitPilot";
                return [item];
              }),
            );
          };
          if (action === "agent" || action === "debug") {
            await agent(
              ctx,
              host,
              fields,
              connection,
              controller.signal,
              show,
              action === "debug",
              publishDiagnostics,
            );
            return;
          }
          if (
            action === "recheck" &&
            !canRecheck(history().read().runs.at(-1), c)
          )
            throw Error(
              "No matching interrupted run. Review the saved sketch, board and port before starting a new build.",
            );
          if (action === "build" || action === "recheck") {
            const cli = client(ctx);
            show("activity", "Compiling " + path.basename(c.file) + "…");
            const r = await build(cli, c, controller.signal).finally(() =>
              show("activity", ""),
            );
            fresh(c, host.context());
            show(
              r.status === "BUILD_PASSED" ? "notice" : "error",
              r.status === "BUILD_PASSED" ? "Build passed" : "Build failed",
            );
            publishDiagnostics(r);
            show("output", buildReport(r));
            show("details", JSON.stringify(r, null, 2));
          }
          if (["choosecli", "scan", "dependencies", "install"].includes(action))
            show(
              "output",
              await tools(
                ctx,
                c,
                action,
                controller.signal,
                () => fresh(c, host.context()),
                (s) => show("activity", s),
              ),
            );
          if (action === "ask" || action === "testconnection") {
            const ask = action === "ask";
            const model = await connection.connect(
              ask
                ? "task and filtered active file " + c.file
                : "test message only",
              controller.signal,
            );
            let output = "";
            const result = await model.chat(
              ask
                ? promptText(fields.task || "Explain Blink", c.text)
                : "Reply OK",
              controller.signal,
              (s) => {
                output += s;
                show("output", output);
              },
            );
            show("connection", "Connected to Command Code · " + modelId);
            show(
              "activity",
              modelId +
                " usage " +
                JSON.stringify(result.usage ?? "unreported"),
            );
          }
          if (action === "read") show("output", c.text);
          if (action === "previewcomment") {
            const line =
              "// " + (fields.task || "CircuitPilot").replace(/[\r\n\\]/g, " ");
            pending = { before: c, after: line + "\n" + c.text };
            show("diff", "+ " + line);
            show("plan", "Insert a comment at line 1. Apply to approve.");
          }
          if (action === "apply" && !pending)
            throw Error("Preview a comment first.");
          if (action === "undo" && !host.undo)
            throw Error("No reversible edit in this session.");
          if (action === "apply" && pending) {
            if (
              (await v.window.showWarningMessage(
                "Insert this comment in " + pending.before.file + "?",
                { modal: true, detail: pending.after.split("\n")[0] },
                "Apply",
              )) !== "Apply"
            )
              return;
            controller.signal.throwIfAborted();
            await host.apply(pending);
            pending = undefined;
            show("diff", "Applied in editor");
          }
          if (action === "undo" && host.undo) {
            await host.apply(host.undo, true);
            show("diff", "Restored");
          }
          controller.signal.throwIfAborted();
        } catch (e) {
          if (["testconnection", "ask", "setapikey"].includes(action))
            show(
              "connection",
              controller.signal.aborted
                ? "Stopped"
                : e instanceof Error
                  ? /^HTTP (401|403)/.test(e.message)
                    ? "Access denied. Use Set API key and check model access."
                    : e.message
                  : "Connection failed",
            );
          const error = controller.signal.aborted
            ? "Stopped. Review any changes before restarting."
            : e instanceof Error
              ? e.message
              : "Action failed.";
          show(
            error === "Declined" || controller.signal.aborted
              ? "notice"
              : "error",
            error,
          );
        } finally {
          running = undefined;
          show("progress", "Idle");
          refresh();
        }
      });
      panel.webview.html = html();
      refresh();
    }),
  );
}
