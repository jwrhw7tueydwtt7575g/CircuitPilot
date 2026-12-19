import { test, expect, afterEach } from "vitest";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import { scoped } from "../packages/agent-core/context";
import {
  isInside,
  matchesDiagnostic,
  pathKey,
  portableBasename,
  relativeChild,
  samePath,
} from "../packages/agent-core/paths";
import { preflight } from "../packages/arduino-tools/preflight";
import { diagnose } from "../packages/arduino-tools/build";
import {
  Cli,
  cliEnvironment,
  profile,
  args,
} from "../packages/arduino-tools/cli";
import {
  executableHash,
  verifyExecutable,
} from "../packages/arduino-tools/executable";
import { recovery } from "../packages/extension/recovery";
import { portReport } from "../packages/extension/ports";
import { simulatorKind } from "../packages/simulation";

function temp() {
  const dir = fs.mkdtempSync(
    path.join(fs.realpathSync.native(os.tmpdir()), "cp space-"),
  );
  afterEachCleanup.push(dir);
  return dir;
}
const afterEachCleanup: string[] = [];
afterEach(() => {
  for (const dir of afterEachCleanup.splice(0))
    fs.rmSync(dir, { recursive: true, force: true });
});
function alias(target: string, link: string) {
  fs.symlinkSync(
    target,
    link,
    process.platform === "win32" ? "junction" : "dir",
  );
}

test("platform keys preserve Linux case and fold macOS and Windows names", () => {
  expect(samePath("/Home/A", "/home/a", "linux")).toBe(false);
  expect(samePath("/Home/A", "/home/a", "darwin")).toBe(true);
  expect(pathKey("C:/Sketch/A", "win32")).toBe(
    pathKey("c:\\sketch\\a", "win32"),
  );
  expect(relativeChild("C:/Sketch", "c:\\SKETCH\\A/B.ino", "win32")).toBe(
    "a\\b.ino",
  );
  for (const outside of [
    "c:/sketch",
    "C:/SketchOld/file",
    "D:/Sketch/file",
    "C:/Sketch/../outside",
  ])
    expect(relativeChild("C:/Sketch", outside, "win32")).toBeUndefined();
  expect(
    relativeChild("//server/share", "//server/other/file", "win32"),
  ).toBeUndefined();
  expect(relativeChild("//server/share", "//SERVER/share/f", "win32")).toBe(
    "f",
  );
});

test("canonical workspace aliases permit only direct regular sketch files", () => {
  const dir = temp(),
    root = path.join(dir, "Blink"),
    link = path.join(dir, "Shortcut");
  fs.mkdirSync(root);
  alias(root, link);
  const file = path.join(root, "Blink.ino"),
    text = "void loop(){}\r\n";
  fs.writeFileSync(file, text);
  const c = {
    root: link,
    file: path.join(link, "Blink.ino"),
    text,
    version: 1,
    fqbn: "arduino:avr:uno",
  };
  expect(scoped(link, c.file)).toEqual({ root, file });
  expect(preflight(c).name).toBe("Blink");
  const sub = path.join(root, "sub");
  fs.mkdirSync(sub);
  for (const outside of [
    path.join(sub, "file.h"),
    path.join(dir, "other.ino"),
    path.join(root, "secret.h"),
    path.join(root, "Credentials.cpp"),
    path.join(root, "Password.ino"),
    path.join(root, "file.txt"),
  ]) {
    fs.writeFileSync(outside, "");
    expect(() => scoped(link, outside)).toThrow();
  }
  expect(() => scoped(root, [sub, "..", "Blink.ino"].join(path.sep))).toThrow();
  const hidden = path.join(dir, "secret");
  alias(root, hidden);
  expect(() => scoped(hidden, file)).toThrow();
  expect(() => preflight({ ...c, root: hidden, file })).toThrow();
  expect(() => preflight(c)).toThrow("multi-file");
});

test("main sketch casing follows the platform and a second case variant is never ignored", () => {
  const root = path.join(temp(), "Blink");
  fs.mkdirSync(root);
  const file = path.join(root, "blink.ino");
  fs.writeFileSync(file, "");
  const c = { file, root, text: "", version: 1, fqbn: "arduino:avr:uno" };
  if (process.platform === "win32" || process.platform === "darwin")
    expect(preflight(c).name).toBe("Blink");
  else expect(() => preflight(c)).toThrow("main");
  const main = path.join(root, "Blink.ino");
  if (!fs.existsSync(main)) {
    fs.writeFileSync(main, "");
    expect(() => preflight({ ...c, file: main })).toThrow("multi-file");
  }
});

test("profile aliases share exact config and reject linked data directories and escaping builds", () => {
  const dir = temp(),
    root = path.join(dir, "base"),
    link = path.join(dir, "alias"),
    outside = path.join(dir, "base2");
  for (const d of [root, outside]) fs.mkdirSync(d);
  alias(root, link);
  const config = profile(link);
  expect(config).toBe(profile(root));
  const text = fs.readFileSync(config, "utf8");
  fs.writeFileSync(config, text + " ");
  expect(() => profile(link)).toThrow("Untrusted");
  fs.writeFileSync(config, text);
  const escaped = path.join(root, "data");
  alias(outside, escaped);
  expect(() => profile(root)).toThrow("Untrusted");
  expect(isInside(link, escaped)).toBe(false);
  const exe = path.join(root, "arduino-cli.exe");
  fs.writeFileSync(exe, "fixture", { mode: 0o700 });
  const cli = new Cli(exe, link);
  const good = path.join(link, "build");
  fs.mkdirSync(good);
  expect(isInside(root, good)).toBe(true);
  for (const bad of [escaped, outside, root])
    expect(() =>
      cli.compile("arduino:avr:uno", bad, good, new AbortController().signal),
    ).toThrow("Outside");
});

test("executable checks cover regular files, canonical parents, modes, CLI basename and replacement", () => {
  const dir = temp(),
    link = path.join(dir, "alias"),
    root = path.join(dir, "bin");
  fs.mkdirSync(root);
  alias(root, link);
  expect(() => executableHash(link)).toThrow();
  const file = path.join(link, "arduino-cli.exe");
  fs.writeFileSync(file, "", { mode: 0o700 });
  expect(() => executableHash(file)).toThrow();
  fs.writeFileSync(file, "fixture");
  const digest = executableHash(file);
  expect(verifyExecutable(file, digest)).toBe(
    path.join(root, "arduino-cli.exe"),
  );
  expect(new Cli(file, dir).digest).toBe(digest);
  if (process.platform !== "win32") {
    for (const mode of [0o600, 0o777]) {
      fs.chmodSync(file, mode);
      expect(() => executableHash(file)).toThrow();
    }
    fs.chmodSync(file, 0o700);
  }
  fs.writeFileSync(file, "changed");
  expect(() => verifyExecutable(file, digest)).toThrow("changed");
  const other = path.join(root, "arduino-cli.cmd");
  fs.renameSync(file, other);
  expect(() => new Cli(other, dir)).toThrow("Select trusted");
});

test("recovery uses one private history across directory aliases and repeated replacements", () => {
  const root = temp(),
    link = path.join(root, "alias"),
    storage = path.join(root, "storage");
  fs.mkdirSync(storage);
  alias(storage, link);
  recovery(link, storage).model("first");
  recovery(storage, link).model("second");
  expect(recovery(link, storage).read().model).toBe("second");
  const files = fs.readdirSync(storage);
  expect(files).toHaveLength(1);
  if (process.platform !== "win32")
    expect(fs.statSync(path.join(storage, files[0])).mode & 0o077).toBe(0);
});
test("compiler basenames match both separators and distinguish other files", () => {
  expect(portableBasename("C:\\Temp\\Blink.ino")).toBe("Blink.ino");
  expect(matchesDiagnostic("C:/Temp\\BLINK.ino", "c:\\Sketch\\Blink.ino")).toBe(
    true,
  );
  expect(matchesDiagnostic("Blink.ino", "/sketch/Blink.ino")).toBe(true);
  expect(matchesDiagnostic("/job/Other.ino", "C:\\Sketch\\Blink.ino")).toBe(
    false,
  );
});
test("compiler fingerprints normalize mixed Windows roots without hiding source or location changes", () => {
  const root = "C:\\Work space\\run-A";
  const a = diagnose(
    "c:/WORK space/run-a/Blink\\Blink.ino:9:3: error: Foo at C:\\Work space\\RUN-a\\Blink\\x.h\r",
    root,
  );
  const text = "D:\\b/Blink/blink.ino:9:3: error: Foo at d:/b/blink/x.h";
  expect(diagnose(text, "d:/B").fingerprint).toBe(a.fingerprint);
  for (const variant of [
    text.replace("9:3", "9:4"),
    text.replace("Foo", "foo"),
    text.replace("blink.ino", "other.ino"),
    text.replace("D:\\b", "D:\\bad"),
  ])
    expect(diagnose(variant, "d:/B").fingerprint).not.toBe(a.fingerprint);
});
test("CLI children see platform toolchain variables without secrets or runtime injection", () => {
  const safe = Object.fromEntries(
    "Path HOME USER TEMP TMP TMPDIR LANG SystemRoot SystemDrive WINDIR COMSPEC PATHEXT APPDATA LOCALAPPDATA ProgramFiles ProgramFiles(x86) ProgramData PROCESSOR_ARCHITECTURE NUMBER_OF_PROCESSORS USERPROFILE"
      .split(" ")
      .map((k) => [k, "v"]),
  );
  expect(
    cliEnvironment({
      ...safe,
      AWS_SECRET_ACCESS_KEY: "deny",
      COMMAND_CODE_API_KEY: "deny",
      NODE_OPTIONS: "deny",
      LD_PRELOAD: "deny",
      DYLD_INSERT_LIBRARIES: "deny",
      PATH_TOKEN: "deny",
    }),
  ).toEqual(safe);
});
test("Windows and macOS port addresses are validated locally and only the match is summarized", () => {
  for (const name of [
    "com1",
    "CoM12",
    "/dev/cu.usbmodem-01",
    "/dev/tty.usbserial",
    "/dev/ttyACM0",
  ])
    expect(args("listMonitorSettings", name).at(-1)).toBe(name);
  for (const name of ["COM-1", "COM1 & run", "/dev/cu.", "/dev/tty/../../x"])
    expect(() => args("listMonitorSettings", name)).toThrow();
  const fqbn = "arduino:avr:uno";
  const result = portReport(
    JSON.stringify({
      detected_ports: [
        {
          port: { address: "COM3", protocol: "serial" },
          matching_boards: [{ name: "private", fqbn }],
        },
      ],
    }),
    { port: "com3", fqbn },
  );
  expect(result.local).toContain("COM3");
  expect(result.summary).toBe(
    "1 port detected. Selected board is a candidate on the selected port.",
  );
});
test("external simulator names and Linux-only timing are explicit", () => {
  expect(simulatorKind("C:\\bin\\SIMAVR.EXE", "win32", "x64")).toBe("serial");
  expect(simulatorKind("/opt/simavr", "darwin", "arm64")).toBe("serial");
  expect(simulatorKind("/opt/uno-cycles", "linux", "x64")).toBe("timing");
  for (const platform of ["darwin", "linux", "win32"] as const)
    expect(() =>
      simulatorKind(
        platform === "win32" ? "C:/uno-cycles.exe" : "/opt/uno-cycles",
        platform,
        "arm64",
      ),
    ).toThrow("UNSUPPORTED");
});

test("Windows fingerprint normalization preserves non-path compiler escapes", () => {
  const build = "C:/tmp/job";
  const prefix = build + "/X.ino:2:3: error: unexpected ";
  expect(diagnose(prefix + "\\n", build).fingerprint).not.toBe(
    diagnose(prefix + "/n", build).fingerprint,
  );
});
