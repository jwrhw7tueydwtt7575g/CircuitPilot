import { test, expect, vi, afterEach } from "vitest";
import type { ExtensionContext } from "vscode";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { activate } from "../packages/extension/main";
import { hash } from "../packages/agent-core/context";
const ui = vi.hoisted(() => ({
  activeTextEditor: { document: { isDirty: false } },
  createWebviewPanel: vi.fn(),
  onDidChangeActiveTextEditor: vi.fn(),
  showQuickPick: vi.fn(),
  showInputBox: vi.fn(),
  showWarningMessage: vi.fn(),
}));
vi.mock("vscode", () => ({
  window: ui,
  ViewColumn: { Beside: 2 },
  extensions: { getExtension: () => undefined },
  commands: { registerCommand: vi.fn() },
  languages: { createDiagnosticCollection: vi.fn() },
  workspace: {
    onDidSaveTextDocument: vi.fn(),
    onDidChangeTextDocument: vi.fn(),
  },
}));
import { commands, workspace } from "vscode";
import { ArduinoIDEAdapter } from "../packages/ide-adapters/host";

const dirs: string[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
  for (const dir of dirs.splice(0))
    fs.rmSync(dir, { recursive: true, force: true });
});
async function setup() {
  const dir = fs.mkdtempSync(
    path.join(fs.realpathSync.native(os.tmpdir()), "dispatch-"),
  );
  dirs.push(dir);
  const root = path.join(dir, "Demo"),
    file = path.join(root, "Demo.ino");
  fs.mkdirSync(root);
  fs.writeFileSync(file, "void setup(){}");
  const c = {
    root,
    file,
    text: "void setup(){}",
    version: 1,
    port: undefined,
    fqbn: "arduino:avr:uno",
  };
  vi.spyOn(ArduinoIDEAdapter.prototype, "context").mockImplementation(() => ({
    ...c,
  }));
  let receive: (m: unknown) => Promise<void>, dispose: () => void;
  const values: Record<string, string> = {},
    memory = new Map<string, unknown>();
  ui.createWebviewPanel.mockImplementation(() => ({
    onDidDispose: (cb: () => void) => (dispose = cb),
    webview: {
      onDidReceiveMessage: (cb: typeof receive) => (receive = cb),
      postMessage: ({ id, value }: { id: string; value: string }) => {
        values[id] = value;
      },
    },
  }));
  const ctx = {
    subscriptions: [],
    globalStorageUri: { fsPath: dir },
    globalState: {
      get: (k: string) => memory.get(k),
      update: (k: string, v: unknown) => memory.set(k, v),
    },
  } as unknown as ExtensionContext;
  await activate(ctx);
  const open = vi
    .mocked(commands.registerCommand)
    .mock.calls.find(([name]) => name === "circuitpilot.open")![1];
  open();
  return {
    c,
    values,
    memory,
    open,
    close: () => dispose(),
    send: (action: string, fields: Record<string, string> = {}) =>
      receive({ action, fields }),
  };
}
const fields = { parta: "DHT11", pina: "2", volta: "5" };
test("picker persists only validated provider/model per sketch, forgets credentials and ignores forged messages", async () => {
  const { values, c, memory, open, close, send } = await setup();
  ui.showInputBox
    .mockResolvedValueOnce("private-key")
    .mockResolvedValueOnce("vendor/model");
  await send("setapikey");
  expect(values.key).toContain("Session");
  ui.showQuickPick.mockResolvedValue("OpenRouter");
  await send("connector");
  expect(values.key).toBe("");
  expect([...memory]).toEqual([
    [
      "connector." + hash(c.root),
      { provider: "OpenRouter", model: "vendor/model" },
    ],
  ]);
  close();
  open();
  expect(values.connector).toBe("OpenRouter · vendor/model");
  expect(values.key).toBe("");
  await send("connector", { provider: "Ollama" });
  expect(ui.showQuickPick).toHaveBeenCalledTimes(1);
  memory.set("connector." + hash(c.root), {
    provider: "OpenRouter",
    model: "vendor/model",
    base: "https://other",
  });
  close();
  open();
  expect(values.connector).toContain("Command Code");
  c.root += "2";
  await send("ready");
  expect(values.key).toBe("");
});
test("declined replacement preserves preview, accepted replacement invalidates export", async () => {
  const { values, send } = await setup();
  await send("generatecircuit", fields);
  const svg = values.diagram;
  expect(svg).toBeTruthy();
  vi.stubGlobal("fetch", async () =>
    Response.json({
      choices: [
        {
          message: { content: '[{"component":"DHT11","pin":4,"voltage":5}]' },
          finish_reason: "stop",
        },
      ],
    }),
  );
  ui.showInputBox.mockResolvedValue("dummy");
  ui.showWarningMessage
    .mockResolvedValueOnce("Send")
    .mockResolvedValueOnce(undefined);
  await send("suggestwiring", fields);
  expect(values.suggestion).toBeUndefined();
  expect(values.diagram).toBe(svg);
  ui.showWarningMessage
    .mockResolvedValueOnce("Send")
    .mockResolvedValueOnce("Replace rows");
  await send("suggestwiring", fields);
  expect(JSON.parse(values.suggestion)[0].pin).toBe(4);
  expect(values.diagram).toBe("");
  await send("exportimage", fields);
  expect(values.error).toMatch(/Generate Circuit/);
});
test("export requires identical rows and context even during native confirmation", async () => {
  const { values, send, c } = await setup();
  await send("generatecircuit", fields);
  await send("exportimage", { ...fields, pina: "3" });
  expect(values.error).toMatch(/Generate Circuit/);
  await send("generatecircuit", fields);
  ui.showWarningMessage.mockImplementationOnce(() => {
    c.version++;
    return "Export Image";
  });
  await send("exportimage", fields);
  expect(values.error).toContain("Stale");
  expect(fs.readdirSync(c.root)).toEqual(["Demo.ino"]);
  await send("generatecircuit", fields);
  vi.mocked(workspace.onDidSaveTextDocument).mock.calls[0][0](
    ui.activeTextEditor.document as import("vscode").TextDocument,
  );
  expect(values.diagram).toBe("");
  await send("generatecircuit", fields);
  ui.showWarningMessage.mockResolvedValueOnce("Export Image");
  await send("exportimage", fields);
  expect(fs.readdirSync(c.root).filter((f) => f.endsWith(".svg"))).toHaveLength(
    1,
  );
});
