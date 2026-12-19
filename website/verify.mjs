import assert from "node:assert/strict";
import { readFileSync, readdirSync, lstatSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL(".", import.meta.url)));
const file = "circuitpilot-0.1.0-alpha.1.vsix";
const digest =
  "067fad5bc23faf390c6c4c457fd3bfea5f5220c13a8441572114285fd488ccbc";
const size = 160583;
const read = (name) => readFileSync(name, "utf8");
const html = read("index.html");
const css = read("styles.css");
const js = read("app.js");
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
assert.equal(ids.length, new Set(ids).size, "Duplicate ID");
for (const id of [
  "main",
  "features",
  "whats-new",
  "platforms",
  "modes",
  "tour",
  "how-it-works",
  "install",
  "security",
  "status",
  "download",
  "faq",
  "tabs",
  "blink-sketch",
  ...Array.from({ length: 7 }, (_, i) => "example-" + i),
]) {
  assert(ids.includes(id), "Missing " + id);
}
for (const [, refs] of html.matchAll(
  /(?:aria-controls|aria-labelledby)="([^"]+)"/g,
)) {
  for (const id of refs.split(/\s+/))
    assert(ids.includes(id), "Missing ARIA target " + id);
}
const targets = new Set(
  [
    ...html.matchAll(/(?:href|src|poster)="([^"]+)"/g),
    ...html.matchAll(/content="(assets\/[^"]+)"/g),
    ...css.matchAll(/url\(['"]?([^'")]+)['"]?\)/g),
  ].map((m) => m[1]),
);
for (const target of targets) {
  if (target.startsWith("#")) assert(ids.includes(target.slice(1)), target);
  else {
    assert(!/^(?:\/|\w+:)|\.\./.test(target), target);
    assert(lstatSync(target).isFile(), target);
  }
}
for (const phrase of [
  "No change proposed for the compiler error.",
  "Selected board is a candidate on the selected port.",
  "401 ms → 205 ms",
  "136 tests passed",
  "42 focused tests on Linux",
  "Native tests pending",
  "Get-FileHash .\\" + file + " -Algorithm SHA256",
  "shasum -a 256 " + file,
  "147,175-byte",
])
  assert(html.replace(/\s+/g, " ").includes(phrase), phrase);
assert.doesNotMatch(html, /6c87ef0f|158,?001|121 tests passed|9b1271|149,?867|107 (?:tests|passed)/);
console.log("PASS sections and", targets.size, "distinct references");
assert(targets.has("assets/blink.jpg") && targets.has("assets/blink.webm"));
assert.equal(readFileSync("assets/blink.webm").readUInt32BE(0), 0x1a45dfa3);
const endpoint =
  "<code>https://api.commandcode.ai/provider/v1/chat/completions</code>";
assert(html.includes(endpoint));
const runtime = html.replace(endpoint, "") + css + js;
assert.doesNotMatch(
  runtime,
  /(?:https?:)?\/\/[^\s]|@import\b|\b(?:fetch|XMLHttpRequest|WebSocket|sendBeacon)\s*\(/i,
);
assert.doesNotMatch(runtime, /\b(?:TODO|lorem|undefined|example\.com)\b/i);
for (const name of targets)
  if (name.endsWith(".svg")) {
    assert.doesNotMatch(
      read(name).replaceAll("http://www.w3.org/2000/svg", ""),
      /https?:|href="(?!#)|<script/i,
    );
  }
console.log("PASS local assets and content (provider address is inert text)");
const path = "downloads/" + file;
const bytes = readFileSync(path);
assert.equal(bytes.length, size);
assert.equal(createHash("sha256").update(bytes).digest("hex"), digest);
const downloads = [...html.matchAll(/<a\s[^>]*>/g)].filter(([tag]) =>
  /\sdownload(?=[\s=>])/.test(tag),
);
assert.equal(downloads.length, 2);
for (const [tag] of downloads) assert(tag.includes('href="' + path + '"'));
assert(html.includes(size.toLocaleString("en-US") + " bytes"));
assert(html.includes("<code>" + digest + "</code>"));
assert.deepEqual(
  html.match(/\b[a-f0-9]{64}\b/gi),
  Array(4).fill(digest),
  "Unexpected checksum in install, download or footer",
);
assert.equal(
  html.split('echo "' + digest + "  " + file + '" | sha256sum -c -').length,
  3,
);
console.log("PASS download links, size, SHA-256 and both commands");
execFileSync(process.execPath, ["--check", "app.js"]);
console.log("PASS app.js syntax");

if (process.argv.includes("--distribution")) {
  const staging = "../artifacts/website/circuitpilot";
  const files = [
    "index.html",
    "styles.css",
    "app.js",
    path,
    ...[
      "blink.jpg",
      "blink.webm",
      "favicon.svg",
      "logo.svg",
      "og-image.svg",
      "traces.svg",
    ].map((name) => "assets/" + name),
  ];
  const directories = ["assets", "downloads"];
  for (const folder of ["dist", staging]) {
    assert(lstatSync(folder).isDirectory(), folder);
    const allowed = new Set([...files, ...directories]);
    if (folder === staging) {
      allowed.add(".vercel");
      allowed.add(".gitignore");
    }
    for (const sub of ["", ...directories]) {
      const dir = sub ? folder + "/" + sub : folder;
      assert(lstatSync(dir).isDirectory(), dir);
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const name = sub ? sub + "/" + entry.name : entry.name;
        assert(
          allowed.has(name) && !entry.isSymbolicLink(),
          "Unexpected distribution entry " + folder + "/" + name,
        );
      }
    }
    for (const name of files) {
      const copy = folder + "/" + name;
      assert(
        lstatSync(copy).isFile() &&
          readFileSync(name).equals(readFileSync(copy)),
        "Stale distribution file " + copy,
      );
    }
    console.log("PASS", folder, files.length, "public files");
  }
  assert.equal(
    JSON.parse(read(staging + "/.vercel/project.json")).projectName,
    "circuitpilot",
  );
  console.log("PASS linked CircuitPilot project");
}
