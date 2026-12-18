import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const file = "artifacts/circuitpilot.vsix";
const unzip = (...args) =>
  execFileSync("unzip", [args[0], file, ...args.slice(1)], {
    encoding: "utf8",
    maxBuffer: 5000000,
  });
const manifest = JSON.parse(unzip("-p", "extension/package.json"));
const expected = [
  "[Content_Types].xml",
  "extension.vsixmanifest",
  "extension/icon.png",
  "extension/LICENSE.txt",
  "extension/NOTICE",
  "extension/package.json",
  "extension/readme.md",
  "extension/dist/main.js",
];
assert.deepEqual(unzip("-Z1").trim().split("\n").sort(), expected.sort());
assert.equal(
  manifest.version,
  JSON.parse(readFileSync("packages/extension/package.json", "utf8")).version,
);
assert.equal(manifest.main, "./dist/main.js");
const src = unzip("-p", "extension/dist/main.js");
assert.match(src, /require\("vscode"\)/);
for (const c of manifest.contributes.commands) assert(src.includes(c.command));
assert(
  !/-----BEGIN (?:RSA |EC )?PRIVATE KEY-----|sk-[a-zA-Z0-9_-]{30,}/.test(src),
);
const bytes = readFileSync(file);
console.log(
  manifest.version,
  bytes.length,
  createHash("sha256").update(bytes).digest("hex"),
);
assert.equal(
  unzip("-p", "extension/LICENSE.txt"),
  readFileSync("LICENSE", "utf8"),
);
assert.equal(unzip("-p", "extension/NOTICE"), readFileSync("NOTICE", "utf8"));
assert.equal(src, readFileSync("packages/extension/dist/main.js", "utf8"));
assert.equal(manifest.publisher, "local-preview");
assert.equal(manifest.name, "circuitpilot");
assert.deepEqual(
  manifest.activationEvents,
  manifest.contributes.commands.map((c) => "onCommand:" + c.command),
);
assert.equal(
  unzip("-p", "extension/readme.md"),
  readFileSync("packages/extension/README.md", "utf8"),
);
