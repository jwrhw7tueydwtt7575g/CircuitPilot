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
