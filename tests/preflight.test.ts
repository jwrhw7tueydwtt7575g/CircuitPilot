import { test, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { preflight } from "../packages/arduino-tools/preflight";
import { retain } from "../packages/arduino-tools/retention";
import { Cli } from "../packages/arduino-tools/cli";
import { hash } from "../packages/agent-core/context";
import { diagnose, parse } from "../packages/arduino-tools/build";

test("preflight rejects auxiliary source and side inputs before compiling", () => {
  const temp = fs.mkdtempSync(
    path.join(fs.realpathSync.native(os.tmpdir()), "cp-preflight-"),
  );
  try {
    const root = path.join(temp, "Blink");
    fs.mkdirSync(root);
    const c = {
      file: path.join(root, "Blink.ino"),
      root,
      version: 1,
      text: "void loop(){}",
      fqbn: "arduino:avr:uno",
    };
    fs.writeFileSync(c.file, c.text);
    fs.writeFileSync(path.join(root, "README.md"), "notes");
    expect(preflight(c).name).toBe("Blink");
    expect(() => preflight({ ...c, text: "changed" })).toThrow("Save");
    expect(() =>
      preflight({ ...c, file: path.join(root, "other.ino") }),
    ).toThrow("main");
    for (const name of [
      "src",
      "sketch.yaml",
      "partitions.csv",
      ...[
        "pde",
        "PDE",
        "S",
        "s",
        "cxx",
        "cc",
        "cpp",
        "c",
        "ino",
        "hpp",
        "h",
        "a",
        "asm",
        "o",
      ].map((x) => "Other." + x),
    ]) {
      const file = path.join(root, name);
      fs.writeFileSync(file, "#error broken");
      expect(() => preflight(c)).toThrow(name);
      fs.unlinkSync(file);
    }
  } finally {
    fs.rmSync(temp, { recursive: true });
  }
});
test("managed retention caps completed jobs and protects unrelated and active directories", () => {
  const temp = fs.mkdtempSync(
    path.join(fs.realpathSync.native(os.tmpdir()), "cp-retain-"),
  );
  try {
    const other = fs.mkdtempSync(path.join(temp, "run-"));
    fs.writeFileSync(path.join(other, "evidence"), "preserve");
    for (let i = 0; i < 8; i++) {
      const job = fs.mkdtempSync(path.join(temp, "run-"));
      const output = path.join(job, "output");
      fs.mkdirSync(output);
      const file = path.join(output, "Blink.ino.hex");
      fs.writeFileSync(file, "hex");
      fs.mkdirSync(path.join(output, "core"));
      retain(job, [{ file, digest: hash("hex") }]);
      expect(fs.readdirSync(output)).toEqual(["Blink.ino.hex"]);
    }
    expect(fs.readdirSync(temp)).toHaveLength(6);
    expect(fs.readFileSync(path.join(other, "evidence"), "utf8")).toBe(
      "preserve",
    );
  } finally {
    fs.rmSync(temp, { recursive: true });
  }
});
test("compiler fingerprints distinguish locations and ignore random build roots", () => {
  const a = diagnose(
    "/tmp/run-123456/Blink/Blink.ino:9:5: error: expected ;",
    "/tmp/run-123456",
  );
  const b = diagnose(
    "/tmp/run-abcdef/Blink/Blink.ino:9:5: error: expected ;",
    "/tmp/run-abcdef",
  );
  expect(a.fingerprint).toBe(b.fingerprint);
  expect(a.fingerprint).not.toBe(
    diagnose("Blink/Blink.ino:11:5: error: expected ;").fingerprint,
  );
  expect(a.fingerprint).not.toBe(
    diagnose("Blink/Other.ino:9:5: error: expected ;").fingerprint,
  );
  const diagnostics = parse(
    JSON.stringify({
      success: false,
      compiler_err:
        "X.ino:1:2: warning: old\nWARNING: library mismatch\nX.ino:8:2: error: expected ;",
    }),
    "",
  ).diagnostics;
  expect(diagnostics.map((d) => d.severity)).toEqual([
    "error",
    "warning",
    "warning",
  ]);
});
test("CLI trust expires on replacement and busy locks have an actionable error", async () => {
  const temp = fs.mkdtempSync(
    path.join(fs.realpathSync.native(os.tmpdir()), "cp-cli-"),
  );
  try {
    const file = path.join(temp, "arduino-cli");
    fs.writeFileSync(file, "placeholder", { mode: 0o700 });
    const cli = new Cli(file, temp),
      signal = new AbortController().signal;
    fs.mkdirSync(path.join(temp, "busy"));
    await expect(cli.run("listBoards", "", signal)).rejects.toThrow(
      "profile is busy",
    );
    expect(fs.existsSync(path.join(temp, "busy"))).toBe(true);
    fs.writeFileSync(file, "changed");
    expect(() => new Cli(file, temp, cli.digest)).toThrow("changed");
    await expect(cli.run("listBoards", "", signal)).rejects.toThrow("changed");
  } finally {
    fs.rmSync(temp, { recursive: true });
  }
});
