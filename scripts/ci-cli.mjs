// The esbuild step in npm run ci:cli bundles the production profile and spawn code.
import {
  Cli,
  cliEnvironment,
  profile,
  ports,
} from "../artifacts/cli-profile.mjs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

// From the Arduino CLI v1.6.0 release checksums. Linux uses the pinned IDE probe.
const pins = {
  "darwin-x64": [
    "macOS_64bit.tar.gz",
    "af6a30cf5f57cc076b45fe55c6fd389440156f70706e7f8d3302a11a9fe32913",
  ],
  "darwin-arm64": [
    "macOS_ARM64.tar.gz",
    "dc70f037fcbc8e7add892282bed5bab5eac317ff00bf0dd2f21e4a8e1d338a1c",
  ],
  "win32-x64": [
    "Windows_64bit.zip",
    "2769b9b282ce597db9679d8ec14d726d57004ca4205ef4d7a795bf36b6cdc9d8",
  ],
  "win32-arm64": [
    "Windows_ARM64.zip",
    "ac31be09fcb5ca34af5450ba5a3106ea23394561d6a187cb9f4074756d18b0c6",
  ],
};
async function installCli(dir) {
  if (process.platform === "linux")
    return path.resolve("artifacts/arduino-cli");
  const pin = pins[process.platform + "-" + process.arch];
  assert(pin, "Unsupported runner");
  const filename = "arduino-cli_1.6.0_" + pin[0];
  const response = await fetch(
    "https://github.com/arduino/arduino-cli/releases/download/v1.6.0/" +
      filename,
    { signal: AbortSignal.timeout(90000) },
  );
  assert(response.ok, "CLI download failed: " + response.status);
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(
    createHash("sha256").update(bytes).digest("hex"),
    pin[1],
    "CLI archive digest",
  );
  writeFileSync(path.join(dir, filename), bytes, { flag: "wx" });
  // Use the OS bsdtar, including ZIP support on Windows, never Git Bash's tar.
  const windows = process.platform === "win32";
  const tar = windows
    ? path.join(process.env.SystemRoot, "System32", "tar.exe")
    : "/usr/bin/tar";
  const exe = windows ? "arduino-cli.exe" : "arduino-cli";
  execFileSync(tar, ["-xf", filename, exe], { cwd: dir, timeout: 30000 });
  return path.join(dir, exe);
}

const smoke = process.argv.includes("--smoke");
const dir = smoke ? null : mkdtempSync(path.resolve("artifacts/ci-"));
const exe = smoke ? process.env.CP_CLI : await installCli(dir);
const root = smoke ? process.env.CP_PROFILE : path.join(dir, "profile");
assert(exe && root, "Set CP_CLI and CP_PROFILE for offline smoke");
if (!smoke) mkdirSync(root, { mode: 0o700 });
const cli = new Cli(exe, root);
const config = profile(root);
const command = (args) =>
  execFileSync(cli.exe, [...args, "--config-file", config], {
    env: cliEnvironment(),
    cwd: cli.dir,
    timeout: 300000,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
    maxBuffer: 8000000,
  });
const version = JSON.parse(command(["version", "--json"]));
assert.equal(version.VersionString, "1.6.0");
console.log("Arduino CLI 1.6.0", process.platform, process.arch);
if (!smoke) {
  command(["core", "update-index"]);
  command(["core", "install", "arduino:avr@1.8.6"]);
  if (process.platform === "linux")
    command(["core", "install", "arduino:esp32@2.0.18-arduino.5"]);
}
for (const tool of ["listBoards", "listCores"]) {
  const result = await cli.run(tool, "", AbortSignal.timeout(60000));
  assert.equal(result.code, 0, tool + " failed");
  if (tool === "listBoards") ports(result.out);
  else
    assert(
      JSON.parse(result.out).platforms.some(
        (p) => p.id === "arduino:avr" && p.installed_version === "1.8.6",
      ),
      "AVR 1.8.6 required",
    );
  console.log(tool, "PASS");
}
if (!smoke && process.env.GITHUB_ENV) {
  appendFileSync(
    process.env.GITHUB_ENV,
    "CP_CLI=" + cli.exe + "\nCP_PROFILE=" + cli.dir + "\n",
  );
}
