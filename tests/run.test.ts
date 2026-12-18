import { expect, test } from "vitest";
import { patch, run, type Stage } from "../packages/agent-core/run";
import { hash } from "../packages/agent-core/context";
import { diagnose } from "../packages/arduino-tools/build";
test("no progress", () => expect(() => patch("a", "a", "a")).toThrow());
test.each(["ok", "repeat", "cancel", "decline", "stale", "shell", "429"])(
  "scripted %s",
  async (mode) => {
    const events: Stage[] = [];
    let text = "x";
    const result = await run(
      "repair",
      {
        context: () => ({
          root: "r",
          file: "f",
          version: 1,
          text,
          fqbn: "arduino:avr:uno",
        }),
        record: (e) => events.push(e.stage),
        model: {
          capabilities: { json: "prompt", stream: true, tools: false },
          async chat() {
            if (mode === "429") throw Error("HTTP 429");
            return {
              usage: 0,
              text: JSON.stringify({
                plan: "test",
                assertions: [],
                tool: mode === "shell" ? "shell" : "replace",
                find: text,
                replacement: text + "x",
              }),
            };
          },
        },
        approve: async () => {
          if (mode === "stale") text = "user";
          return mode !== "decline";
        },
        save: async (after) => {
          text = after;
          return true;
        },
        compile: async (c) => ({
          status: mode === "ok" ? "BUILD_PASSED" : "FAILED",
          code: mode === "ok" ? 0 : 1,
          source: hash(text),
          target: c.fqbn!,
          success: mode === "ok",
          details: null,
          log: "",
          diagnostics: [diagnose("x.ino:1: error: typo")],
          binaries: [{ file: "scripted", digest: "fixture" }],
        }),
      },
      mode === "cancel" ? AbortSignal.abort() : new AbortController().signal,
    );
    expect(result).toBe(
      mode === "cancel"
        ? "CANCELLED"
        : mode === "ok"
          ? "COMPLETE"
          : mode === "decline"
            ? "PAUSED"
            : "FAILED",
    );
    if (mode === "repeat")
      expect(events.filter((x) => x === "BUILD")).toHaveLength(2);
    if (mode === "stale") expect(text).toBe("user");
  },
);
test("normalize only one complete Markdown code block", async () => {
  const { sourceBlock } = await import("../packages/agent-core/run");
  const fence = String.fromCharCode(96).repeat(3);
  expect(sourceBlock(fence + "cpp\nvoid loop(){}\n" + fence)).toBe(
    "void loop(){}\n",
  );
  expect(() =>
    sourceBlock("text " + fence + "\nvoid loop(){}\n" + fence),
  ).toThrow();
});
test("recovery binds source, sketch, board and port without restoring approvals", async () => {
  const { canRecheck, run } = await import("../packages/agent-core/run");
  const c = {
    root: "/a",
    file: "/a/a.ino",
    version: 1,
    text: "x",
    fqbn: "arduino:avr:uno",
    port: "COM1",
  };
  let event: import("../packages/agent-core/run").Event | undefined;
  const denied = async () => {
    throw Error("unexpected operation");
  };
  await run(
    "stop",
    {
      context: () => c,
      record: (e) => {
        event = e;
      },
      model: {
        capabilities: { tools: false, json: "prompt", stream: true },
        chat: denied,
      },
      approve: denied,
      save: denied,
      compile: denied,
    },
    AbortSignal.abort(),
  );
  expect(canRecheck(event, c)).toBe(true);
  for (const change of [
    { file: "b" },
    { text: "new" },
    { fqbn: "other" },
    { port: "COM2" },
  ])
    expect(canRecheck(event, { ...c, ...change })).toBe(false);
  expect(canRecheck(undefined, c)).toBe(false);
});
