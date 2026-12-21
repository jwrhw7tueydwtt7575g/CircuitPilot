import { afterEach, expect, test, vi } from "vitest";
import path from "node:path";
import os from "node:os";
import fs from "node:fs";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { spawn } from "node:child_process";
import { Cli, cliTimeout } from "../packages/arduino-tools/cli";
import { acquireProfile } from "../packages/arduino-tools/lock";
import { cleanOldBuilds } from "../packages/arduino-tools/cleanup";
import { parse } from "../packages/arduino-tools/build";

vi.mock("node:child_process", () => ({ spawn: vi.fn() }));
const dirs: string[] = [];
function temporary() {
  const dir = fs.mkdtempSync(
    path.join(fs.realpathSync.native(os.tmpdir()), "cp-tools-"),
  );
  dirs.push(dir);
  return dir;
}
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  for (const dir of dirs.splice(0))
    fs.rmSync(dir, { recursive: true, force: true });
});
test("CLI bounds the override and keeps the first failure across buffered output and cancellation", async () => {
  expect(cliTimeout("900000")).toBe(900000);
  for (const v of ["9", "-9999", "1e6", "900001", "Infinity", "12.5"])
    expect(() => cliTimeout(v)).toThrow("CP_CLI_TIMEOUT_MS");
  const dir = temporary(),
    file = path.join(dir, "arduino-cli");
  fs.writeFileSync(file, "fixture", { mode: 0o700 });
  const cli = new Cli(file, dir);
  vi.useFakeTimers();
  vi.stubEnv("CP_CLI_TIMEOUT_MS", "1200");
  for (const limit of [true, false]) {
    const proc = Object.assign(new EventEmitter(), {
      stdout: new PassThrough(),
      stderr: new PassThrough(),
      kill: vi.fn(),
    });
    vi.mocked(spawn).mockReturnValueOnce(
      proc as unknown as ReturnType<typeof spawn>,
    );
    const controller = new AbortController();
    const promise = cli.run("listCores", "", controller.signal);
    if (limit) proc.stdout.emit("data", "X".repeat(2000001));
    vi.advanceTimersByTime(1201);
    controller.abort();
    proc.stderr.emit("data", "late");
    proc.emit("error", new Error());
    proc.emit("close", null);
    expect(proc.kill).toHaveBeenCalledTimes(1);
    await expect(promise).rejects.toThrow(
      limit ? "CLI output limit" : "1.2 seconds",
    );
    expect(fs.existsSync(path.join(dir, "busy"))).toBe(false);
  }
});
test("profile ownership uses host, time and local PID without breaking a stale lock", () => {
  const dir = temporary(),
    release = acquireProfile(dir);
  const file = path.join(dir, "busy", "owner.json"),
    info = JSON.parse(fs.readFileSync(file, "utf8"));
  expect(info).toMatchObject({
    host: os.hostname(),
    pid: process.pid,
    started: expect.any(String),
  });
  expect(() => acquireProfile(dir)).toThrow("PID is in use");
  release();
  fs.mkdirSync(path.dirname(file));
  fs.writeFileSync(
    file,
    JSON.stringify({ ...info, host: "foreign-host.test" }),
  );
  expect(() => acquireProfile(dir)).toThrow("another host");
  fs.writeFileSync(file, JSON.stringify({ ...info, pid: 1234567 }));
  vi.spyOn(process, "kill").mockImplementation(() => {
    throw Object.assign(new Error(), { code: "ESRCH" });
  });
  expect(() => acquireProfile(dir)).toThrow("no longer exists");
  expect(fs.existsSync(file)).toBe(true);
});
test("ANSI, VT and CRLF normalization retains multiline context, positions and stable diagnostics", () => {
  const message = "C:\\dir\\X.ino:17:3: error: missing ;";
  const decorated = "\x1b[31m" + message + "\x1b[0m\r\n   statement()\r\n   ^";
  const parsed = parse(
    JSON.stringify({
      success: false,
      compiler_err: decorated,
      compiler_out: "\x1b[1mX.ino:1: warning: prior\x1b[0m",
    }),
    "\x1b[2K",
  );
  expect(parsed.log).not.toMatch(/[\r\x1b]/);
  expect(parsed.log).toContain("statement()\n   ^");
  expect(parsed.diagnostics[0]).toEqual(parse(message, "").diagnostics[0]);
  expect(parsed.diagnostics[1].severity).toBe("warning");
});
function legacy(dir: string) {
  const root = fs.mkdtempSync(path.join(dir, "run-")),
    output = path.join(root, "output"),
    src = path.join(output, "sketch");
  fs.mkdirSync(src, { recursive: true });
  fs.writeFileSync(
    path.join(output, "build.options.json"),
    JSON.stringify({
      fqbn: "arduino:avr:uno",
      sketchLocation: path.join(root, "Blink"),
    }),
  );
  fs.writeFileSync(path.join(src, "Blink.ino.cpp"), "generated");
  return root;
}
function age(root: string) {
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const file = path.join(root, entry.name);
    if (entry.isDirectory()) age(file);
    else if (entry.isFile()) fs.utimesSync(file, 1, 1);
  }
  fs.utimesSync(root, 1, 1);
}
test("cleanup revalidates snapshots and leaves recent, managed, linked, unknown and declined jobs alone", async () => {
  const dir = temporary(),
    signal = new AbortController().signal;
  const old = legacy(dir),
    extra = legacy(dir),
    recent = legacy(dir),
    managed = legacy(dir),
    linked = legacy(dir);
  fs.writeFileSync(path.join(extra, "output", "keep.txt"), "private");
  fs.writeFileSync(path.join(managed, ".circuitpilot-complete"), "[]");
  fs.symlinkSync(extra, path.join(linked, "output", "core"), "junction");
  for (const job of [old, extra, managed, linked]) age(job);
  const run = (answer: boolean) =>
    cleanOldBuilds(dir, signal, async (names) => {
      expect(names).toEqual([path.basename(old)]);
      return answer;
    });
  expect(await run(false)).toContain("declined");
  await expect(
    cleanOldBuilds(dir, signal, async () => {
      fs.writeFileSync(path.join(old, "new.txt"), "keep");
      return true;
    }),
  ).rejects.toThrow("changed");
  expect(fs.existsSync(path.join(old, "new.txt"))).toBe(true);
  fs.unlinkSync(path.join(old, "new.txt"));
  age(old);
  expect(await run(true)).toContain("Removed 1");
  expect(fs.existsSync(old)).toBe(false);
  for (const root of [recent, managed, linked, extra])
    expect(fs.existsSync(root)).toBe(true);
});

test("legacy ESP32 jobs allow only known nested compiler outputs", async () => {
  const dir = temporary(),
    signal = new AbortController().signal;
  const old = legacy(dir),
    unknown = legacy(dir);
  for (const root of [old, unknown]) {
    const out = path.join(root, "output"),
      nested = path.join(out, "core", "libb64");
    fs.mkdirSync(nested, { recursive: true });
    fs.writeFileSync(
      path.join(out, "build.options.json"),
      JSON.stringify({
        fqbn: "arduino:esp32:nano_nora",
        sketchLocation: path.join(root, "Blink"),
      }),
    );
    fs.writeFileSync(
      path.join(nested, root === old ? "cencode.c.o" : "personal.txt"),
      "data",
    );
    age(root);
  }
  const link = path.join(dir, "alias");
  fs.symlinkSync(dir, link, "junction");
  await expect(cleanOldBuilds(link, signal, async () => true)).rejects.toThrow(
    "isolated profile",
  );
  fs.unlinkSync(link);
  await cleanOldBuilds(dir, signal, async (names) => {
    expect(names).toEqual([path.basename(old)]);
    return true;
  });
  expect(fs.existsSync(old)).toBe(false);
  expect(fs.existsSync(unknown)).toBe(true);
});
