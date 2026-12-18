import { test, expect } from "vitest";
import { scoped, fresh, CliContext } from "../packages/agent-core/context";
import { message, html } from "../packages/extension/ui";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
test("scope", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cp-"));
  const f = path.join(dir, "x.h");
  fs.symlinkSync(process.execPath, f);
  expect(() => scoped(dir, f)).toThrow();
  expect(() => scoped(dir, process.execPath)).toThrow();
  fs.unlinkSync(f);
  fs.rmdirSync(dir);
});
test("stale", () => {
  const a = { root: "a", file: "b", version: 1, text: "x" };
  expect(() => fresh(a, { ...a, text: "y" })).toThrow();
});
test("unsupported", () =>
  expect(new CliContext().capability("flash")).toBe("unsupported"));
test("webview", () => {
  expect(message.safeParse({ action: "run", cmd: "ls" }).success).toBe(false);
  expect(html()).toContain("default-src 'none'");
});
test("webview cannot dispatch upload or shell", () => {
  for (const action of ["upload", "shell", "__proto__"])
    expect(message.safeParse({ action, fields: {} }).success).toBe(false);
});
test("board selection expires approval", () => {
  const c = { file: "x", root: "y", version: 2, text: "", port: "COM1" };
  expect(() => fresh(c, { ...c, port: "COM2" })).toThrow();
});
test("recovery survives restart and excludes source, detail, model identity and credentials", async () => {
  const { recovery } = await import("../packages/extension/recovery");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cp-restart-"));
  const store = recovery(dir, "one");
  store.model("qwen:1", "OpenRouter");
  for (let i = 0; i < 101; i++)
    store.record({
      stage: "FAILED",
      time: i,
      attempt: 1,
      count: i,
      workspace: "a".repeat(64),
      source: "b".repeat(64),
      detail: "private text",
      model: "private identity",
      id: "private id",
    });
  const restored = recovery(dir, "one").read();
  expect(restored.model).toBe("qwen:1");
  expect(restored.provider).toBe("OpenRouter");
  expect(restored.runs).toHaveLength(100);
  expect(restored.runs[0].time).toBe(1);
  expect(
    fs.readFileSync(path.join(dir, fs.readdirSync(dir)[0]), "utf8"),
  ).not.toContain("private");
  expect(recovery(dir, "two").read().runs).toEqual([]);
  fs.rmSync(dir, { recursive: true });
});
