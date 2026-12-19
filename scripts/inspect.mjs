import { readFileSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { readZip, maxArchive } from "./zip.mjs";

const file = "artifacts/circuitpilot.vsix";
assert(statSync(file).size <= maxArchive, "Unexpected VSIX size");
const bytes = readFileSync(file);
const entries = readZip(bytes);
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
assert.deepEqual([...entries.keys()].sort(), expected.sort());
const manifest = JSON.parse(
  entries.get("extension/package.json").toString("utf8"),
);
const original = JSON.parse(
  readFileSync("packages/extension/package.json", "utf8"),
);
assert.equal(manifest.version, original.version);
assert.equal(manifest.main, "./dist/main.js");
assert.equal(manifest.publisher, "local-preview");
assert.equal(manifest.name, "circuitpilot");
assert.deepEqual(manifest.contributes.commands, original.contributes.commands);
assert.deepEqual(
  manifest.activationEvents,
  manifest.contributes.commands.map((c) => "onCommand:" + c.command),
);
const src = entries.get("extension/dist/main.js").toString("utf8");
assert.match(src, /require\("vscode"\)/);
assert.match(src, /activate/);
for (const c of manifest.contributes.commands) assert(src.includes(c.command));
for (const [name, content] of entries) {
  assert(
    !/-----BEGIN (?:RSA |EC )?PRIVATE KEY-----|sk-[a-zA-Z0-9_-]{30,}/.test(
      content.toString("utf8"),
    ),
    "Possible secret in " + name,
  );
}
for (const [entry, source] of [
  ["LICENSE.txt", "LICENSE"],
  ["NOTICE", "NOTICE"],
  ["dist/main.js", "packages/extension/dist/main.js"],
  ["readme.md", "packages/extension/README.md"],
  ["icon.png", "packages/extension/icon.png"],
])
  assert(
    entries.get("extension/" + entry).equals(readFileSync(source)),
    "Archive mismatch: " + entry,
  );
const digest = createHash("sha256").update(bytes).digest("hex");
const checksum = digest + "  circuitpilot.vsix\n";
if (process.argv.includes("--write-checksum"))
  writeFileSync(file + ".sha256", checksum);
if (process.argv.includes("--check"))
  assert.equal(
    readFileSync(file + ".sha256", "utf8").replaceAll("\r\n", "\n"),
    checksum,
    "Archive checksum mismatch",
  );
console.log(manifest.version, bytes.length, digest);
