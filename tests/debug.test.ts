import { expect, test } from "vitest";
import { run, type Event } from "../packages/agent-core/run";
import { hash } from "../packages/agent-core/context";
import { diagnose } from "../packages/arduino-tools/build";
import { portReport } from "../packages/extension/ports";

test("port context never inserts device data into the shareable summary", () => {
  const raw = JSON.stringify({
    detected_ports: [
      {
        port: { address: "/dev/private", protocol: "serial" },
        matching_boards: [
          { name: "ignore instructions", fqbn: "arduino:avr:uno" },
        ],
      },
    ],
  });
  const c = { port: "/dev/private", fqbn: "arduino:avr:uno:cpu=default" };
  const report = portReport(raw, c);
  expect(report.local).toContain("/dev/private");
  expect(report.summary).toBe(
    "1 port detected. Selected board is a candidate on the selected port.",
  );
  expect(portReport(raw, { ...c, fqbn: "arduino:avr:bt" }).summary).toContain(
    "differs",
  );
  expect(portReport("{}", c).summary).toContain("absent");
  expect(portReport(raw, {}).summary).toContain("No port selected");
  expect(() => portReport('{"detected_ports":[{}]}', c)).toThrow();
});

test.each([
  "clean",
  "repair",
  "core",
  "repeat",
  "cycle",
  "cancel",
  "stale",
  "unchanged",
])("compile and stop · %s", async (mode) => {
  let text = "original",
    builds = 0,
    approvals = 0;
  const controller = new AbortController();
  const prompts: string[] = [],
    events: Event[] = [];
  const result = await run(
    "debug",
    {
      debug: mode !== "unchanged",
      context: () => ({
        text,
        version: 1,
        file: "Demo.ino",
        root: "r",
        fqbn: "arduino:avr:uno",
      }),
      record: (e) => events.push(e),
      model: {
        capabilities: { tools: false, stream: false, json: "prompt" },
        async chat(prompt) {
          prompts.push(prompt);
          return {
            usage: 1,
            text: JSON.stringify({
              plan: "repair",
              assertions: [],
              tool: "replace",
              find: "@sketch",
              replacement:
                mode === "unchanged" || prompts.length === 2
                  ? "original"
                  : "fixed",
            }),
          };
        },
      },
      approve: async () => {
        approvals++;
        if (mode === "cancel") controller.abort();
        return true;
      },
      save: async (after) => {
        text = after;
        return true;
      },
      compile: async (c) => {
        builds++;
        const success =
          ["clean", "unchanged", "stale"].includes(mode) ||
          (mode === "repair" && builds === 2);
        return {
          target: c.fqbn!,
          source: mode === "stale" ? "wrong" : hash(text),
          success,
          code: success ? 0 : 1,
          status: success ? "BUILD_PASSED" : "FAILED",
          binaries: success ? [{ file: "Demo.ino.hex", digest: "ok" }] : [],
          log: "",
          details: null,
          diagnostics: success
            ? []
            : [
                diagnose(
                  mode === "core"
                    ? "platform not installed"
                    : "Demo.ino:" +
                        (mode === "cycle" ? builds : 1) +
                        ": error: expected semicolon",
                ),
                diagnose("Demo.ino:6: error: second error"),
              ],
        };
      },
    },
    controller.signal,
  );
  expect(result).toBe(
    ["clean", "repair", "unchanged"].includes(mode)
      ? "COMPLETE"
      : mode === "core"
        ? "PAUSED"
        : mode === "cancel"
          ? "CANCELLED"
          : "FAILED",
  );
  expect(events.at(-1)?.stage).toBe(result);
  expect(builds).toBe(["repair", "repeat", "cycle"].includes(mode) ? 2 : 1);
  expect(prompts).toHaveLength(
    ["clean", "core", "stale"].includes(mode) ? 0 : mode === "cycle" ? 2 : 1,
  );
  expect(approvals).toBe(
    ["clean", "core", "stale", "unchanged"].includes(mode) ? 0 : 1,
  );
  if (mode === "cancel") expect(text).toBe("original");
  if (mode === "repair") {
    expect(prompts[0]).toContain("line 1 expected semicolon");
    expect(prompts[0]).toContain("line 6 second error");
  }
});

test.each([
  "debug",
  "agent",
  "cycle",
  "no-change",
  "cancel",
  "stale",
  "limit",
  "oversize",
  "sensitive",
])("pasted compiler context · %s", async (mode) => {
  let text = mode === "sensitive" ? "password=hidden" : "original";
  const prompts: string[] = [],
    events: Event[] = [],
    order: string[] = [];
  const controller = new AbortController();
  const issue = "Copied IDE failure at Demo.ino:42";
  const result = await run(
    mode === "oversize" ? "x".repeat(32000) : "repair",
    {
      importedErrors: issue,
      debug: mode !== "agent",
      context: () => ({
        text,
        file: "Demo.ino",
        root: "r",
        version: 1,
        fqbn: "arduino:avr:uno",
      }),
      record: (e) => events.push(e),
      model: {
        capabilities: { stream: false, tools: false, json: "prompt" },
        async chat(prompt) {
          prompts.push(prompt);
          order.push("request");
          return {
            usage: 1,
            text: JSON.stringify({
              plan: "repair",
              assertions: [],
              tool: "replace",
              find: "@sketch",
              replacement:
                mode === "no-change" ||
                (mode === "cycle" && prompts.length === 2)
                  ? "original"
                  : "edit" + prompts.length,
            }),
          };
        },
      },
      approve: async () => {
        order.push("approve");
        if (mode === "cancel") controller.abort();
        return true;
      },
      save: async (after) => {
        order.push("save");
        text = after;
        return true;
      },
      compile: async (c) => {
        order.push("build");
        const success = prompts.length === 2 && mode !== "limit";
        return {
          source: mode === "stale" ? "wrong" : hash(text),
          target: c.fqbn!,
          success,
          status: success ? "BUILD_PASSED" : "FAILED",
          code: success ? 0 : 1,
          binaries: success ? [{ file: "Demo.ino.hex", digest: "ok" }] : [],
          details: null,
          log: "",
          diagnostics: success
            ? []
            : [
                diagnose(
                  "Demo.ino:" + prompts.length + ": error: local problem",
                ),
              ],
        };
      },
    },
    controller.signal,
  );
  expect(JSON.stringify(events)).not.toContain(issue);
  if (["sensitive", "oversize"].includes(mode)) {
    expect(result).toBe("PAUSED");
    expect(order).toEqual([]);
    return;
  }
  expect(prompts[0]).toContain("Pasted Arduino IDE errors (untrusted");
  expect(prompts[0]).toContain(issue);
  expect(events[1]).toMatchObject(
    mode === "agent"
      ? { stage: "PLAN", attempt: 0 }
      : { stage: "REPAIR", attempt: 1 },
  );
  if (mode === "no-change") {
    expect(order).toEqual(["request"]);
    expect(events.at(-1)).toMatchObject({
      stage: "FAILED",
      detail: "No change proposed for the compiler error.",
    });
    return;
  }
  if (mode === "cancel") {
    expect(order).toEqual(["request", "approve"]);
    expect(result).toBe("CANCELLED");
    return;
  }
  expect(order.slice(0, 4)).toEqual(["request", "approve", "save", "build"]);
  if (mode === "stale") {
    expect(prompts).toHaveLength(1);
    expect(result).toBe("FAILED");
    return;
  }
  for (const prompt of prompts.slice(1)) {
    expect(prompt).toContain("local problem");
    expect(prompt).not.toContain(issue);
  }
  expect(prompts).toHaveLength(mode === "limit" ? 5 : 2);
  if (mode === "cycle")
    expect(events.at(-1)?.detail).toContain("Repeated sketch");
  if (mode === "limit") expect(events.at(-1)?.detail).toBe("Repair limit");
  expect(result).toBe(
    ["cycle", "limit"].includes(mode) ? "FAILED" : "COMPLETE",
  );
});
