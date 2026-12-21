import { expect, test } from "vitest";
import { Script } from "node:vm";
import { html, message } from "../packages/extension/ui";
import { panelScript } from "../packages/extension/panelScript";

test("panel exposes each supported user action exactly once and sends only allowed fields", () => {
  const markup = html().split("<body>")[1].split("<script")[0];
  const values = (attr: string) =>
    Array.from(
      markup.matchAll(new RegExp(" " + attr + '="([^"]+)"', "g")),
      (m) => m[1],
    );
  const ids = values("id");
  expect(new Set(ids).size).toBe(ids.length);
  expect(values("data-page")).toEqual([
    "assistant",
    "builds",
    "hardware",
    "runs",
  ]);
  for (const page of values("data-page")) expect(ids).toContain(page);
  const actions = [...values("data-action"), "ready"];
  expect(actions.sort()).toEqual([...message.shape.action.options].sort());
  const fields = Object.fromEntries(values("name").map((name) => [name, ""]));
  for (const action of actions)
    expect(message.safeParse({ action, fields }).success).toBe(true);
});
test("webview script parses, uses text sinks and starts without empty result panels", () => {
  expect(() => new Script(panelScript)).not.toThrow();
  expect(panelScript).not.toMatch(
    /innerHTML|insertAdjacentHTML|document.write/,
  );
  expect(html()).toContain('send("ready")');
  expect(html().match(/class="result" hidden/g)).toHaveLength(5);
  expect(html()).toContain('name="scanports" value="yes"');
  expect(html()).toContain("DeepSeek V4 Flash");
});

test("optional compiler paste is collapsed, bounded and uses existing actions", () => {
  const markup = html();
  expect(markup).toContain(
    '<details class="box" id="ide-errors"><summary>Arduino IDE errors',
  );
  expect(markup).toMatch(
    /<textarea name="ideerrors"[^>]*maxlength="8000"[^>]*spellcheck="false"/,
  );
  for (const action of message.shape.action.options)
    expect(
      message.safeParse({ action, fields: { ideerrors: "error: expected ;" } })
        .success,
    ).toBe(true);
  expect(
    message.safeParse({ action: "ask", fields: { ideErrors: "invalid" } })
      .success,
  ).toBe(false);
  expect(
    message.safeParse({
      action: "ask",
      fields: Object.fromEntries(
        Array.from({ length: 31 }, (_, i) => ["a".repeat(i + 1), ""]),
      ),
    }).success,
  ).toBe(false);
});
