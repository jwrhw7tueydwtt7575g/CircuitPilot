import { test, expect } from "vitest";
import manifest from "../packages/extension/package.json";
test("explicit activation for each command", () =>
  expect(manifest.activationEvents).toEqual(
    manifest.contributes.commands.map((c) => "onCommand:" + c.command),
  ));
