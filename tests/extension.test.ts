import { test, expect, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import type * as vscode from "vscode";
import { agent } from "../packages/extension/agent";
import { Connection } from "../packages/extension/provider";
import { ArduinoIDEAdapter } from "../packages/ide-adapters/host";
import { trust } from "../packages/extension/tools";
vi.mock("vscode", () => ({ window: { showWarningMessage: vi.fn() } }));

test("Agent rejects other tabs before reading CLI settings, asking consent or touching the editor", async () => {
  const temp = fs.mkdtempSync(
    path.join(fs.realpathSync.native(os.tmpdir()), "cp-agent-"),
  );
  try {
    const root = path.join(temp, "Demo");
    fs.mkdirSync(root);
    const main = path.join(root, "Demo.ino"),
      other = path.join(root, "Other.pde");
    fs.writeFileSync(main, "void loop(){}");
    fs.writeFileSync(other, "#error broken");
    const host = new ArduinoIDEAdapter();
    const connection = new Connection();
    const connect = vi.spyOn(connection, "connect");
    const edit = vi.spyOn(host, "apply");
    const ctx = {} as vscode.ExtensionContext;
    for (const file of [main, other]) {
      host.context = () => ({
        file,
        root,
        text: fs.readFileSync(file, "utf8"),
        version: 1,
        fqbn: "arduino:avr:uno",
        port: undefined,
      });
      await expect(
        agent(
          ctx,
          host,
          { task: "fix" },
          connection,
          new AbortController().signal,
          () => {},
        ),
      ).rejects.toThrow(file === main ? "Other.pde" : "main .ino");
    }
    expect(connect).not.toHaveBeenCalled();
    expect(edit).not.toHaveBeenCalled();
    expect(fs.readFileSync(main, "utf8")).toBe("void loop(){}");
  } finally {
    fs.rmSync(temp, { recursive: true });
  }
});
test("native trust dialog requires affirmative choice and respects cancellation", async () => {
  const { window } = await import("vscode");
  const dialog = vi.mocked(window.showWarningMessage);
  dialog.mockResolvedValueOnce(undefined);
  expect(await trust("/cli", "digest", new AbortController().signal)).toBe(
    false,
  );
  expect(dialog).toHaveBeenCalledWith(
    expect.any(String),
    expect.objectContaining({
      modal: true,
      detail: expect.stringContaining("digest"),
    }),
    "Trust",
  );
  await expect(trust("/cli", "digest", AbortSignal.abort())).rejects.toThrow();
  expect(dialog).toHaveBeenCalledTimes(1);
});
