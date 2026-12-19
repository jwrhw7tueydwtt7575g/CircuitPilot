import { expect, test } from "vitest";
import {
  diagnose,
  intact,
  parse,
  build,
} from "../packages/arduino-tools/build";
import { Cli } from "../packages/arduino-tools/cli";
import path from "node:path";
import fs from "node:fs";
test("compiler line", () =>
  expect(diagnose("a.ino:7:3: error: expected ;")).toMatchObject({
    file: "a.ino",
    line: 7,
    category: "syntax/type",
  }));
test("missing", () =>
  expect(
    diagnose("fatal error: DHT.h: No such file or directory").category,
  ).toBe("missing header"));
test("unknown text", () => expect(parse("ok", "").success).toBe(false));
test("platform JSON", () =>
  expect(
    parse(
      '{"success":false,"error":"Error during build: platform not installed"}',
      "",
    ).diagnostics[0].category,
  ).toBe("core"));
test("stale binary", () =>
  expect(intact({ file: "fixtures/Blink/Blink.ino", digest: "wrong" })).toBe(
    false,
  ));
test.runIf(!!process.env.CP_CLI)(
  "actual CLI cases",
  async () => {
    const cli = new Cli(process.env.CP_CLI!, process.env.CP_PROFILE!);
    for (const name of ["Blink", "Broken", "Missing", "Unknown"]) {
      const base = name === "Unknown" ? "Blink" : name;
      const root = path.resolve("fixtures", base),
        file = path.join(root, base + ".ino");
      const r = await build(
        cli,
        {
          file,
          root,
          version: 1,
          text: fs.readFileSync(file, "utf8"),
          fqbn: name === "Unknown" ? "unknown:bad:target" : "arduino:avr:uno",
        },
        new AbortController().signal,
      );
      fs.writeFileSync(path.join(cli.dir, name + ".json"), JSON.stringify(r));
    }
    for (const [name, expected] of Object.entries({
      Blink: "BUILD_PASSED",
      Broken: "syntax/type",
      Missing: "missing header",
      Unknown: "core",
    })) {
      const r = JSON.parse(
        fs.readFileSync(path.join(cli.dir, name + ".json"), "utf8"),
      );
      if (name === "Blink") expect(r.status).toBe(expected);
      else {
        expect(r.code).not.toBe(0);
        expect(r.diagnostics).toContainEqual(
          expect.objectContaining({
            category: expected,
            ...(name === "Broken" ? { line: expect.any(Number) } : {}),
          }),
        );
      }
    }
  },
  240000,
);
test("CLI 1.6 omits unused libraries and absent memory metrics", () => {
  const valid = parse(
    JSON.stringify({
      success: true,
      builder_result: {
        board_platform: { version: "1.8.6" },
        executable_sections_size: [
          { name: "text", size: 1960, max_size: 32256 },
        ],
        build_properties: ["-Wno-error"],
      },
    }),
    "",
  );
  expect(valid.success).toBe(true);
  expect(valid.diagnostics).toEqual([]);
  const broken = parse(
    JSON.stringify({
      success: false,
      compiler_err: "Broken.ino:9:3: error: expected ;\n",
      builder_result: { diagnostics: [] },
    }),
    "",
  );
  expect(broken.diagnostics[0]).toMatchObject({
    file: "Broken.ino",
    line: 9,
    message: "expected ;",
  });
});

test.runIf(process.env.CP_ESP === "1")(
  "Nano ESP32 serial firmware",
  async () => {
    const cli = new Cli(process.env.CP_CLI!, process.env.CP_PROFILE!);
    const root = path.resolve("fixtures/SerialOnly");
    const file = path.join(root, "SerialOnly.ino");
    const r = await build(
      cli,
      {
        file,
        root,
        text: fs.readFileSync(file, "utf8"),
        version: 1,
        fqbn: "arduino:esp32:nano_nora",
      },
      new AbortController().signal,
    );
    fs.writeFileSync(path.join(cli.dir, "SerialOnly.json"), JSON.stringify(r));
    expect(r.status).toBe("BUILD_PASSED");
    expect(
      r.binaries.some(
        (b) => b.file.endsWith("SerialOnly.ino.bin") && intact(b),
      ),
    ).toBe(true);
  },
  200000,
);

test.runIf(!!process.env.CP_SIM)(
  "real simavr sequence and timing",
  async () => {
    const { Simavr } = await import("../packages/simulation");
    const cli = new Cli(process.env.CP_CLI!, process.env.CP_PROFILE!);
    const root = path.resolve("fixtures/Blink");
    const file = path.join(root, "Blink.ino");
    const target = "arduino:avr:uno";
    const r = await build(
      cli,
      {
        file,
        root,
        text: fs.readFileSync(file, "utf8"),
        version: 1,
        fqbn: target,
      },
      new AbortController().signal,
    );
    expect(r.status).toBe("BUILD_PASSED");
    const hex = r.binaries.find((b) => b.file.endsWith(".ino.hex"))!;
    for (const [name, exe, ms, status] of [
      ["serial", process.env.CP_SIM!, 20000, "PASS"],
      ["cycles", path.resolve("artifacts/uno-cycles"), 20000, "PASS"],
      ["timeout", process.env.CP_SIM!, 5, "FAIL"],
      ["stop", process.env.CP_SIM!, 20000, "NOT_RUN"],
    ] as const) {
      if (
        name === "cycles" &&
        (process.platform !== "linux" || process.arch !== "x64")
      ) {
        expect(() => new Simavr(exe).prepare(target, hex)).toThrow(
          "UNSUPPORTED",
        );
        continue;
      }
      const controller = new AbortController();
      let output = "";
      const result = await new Simavr(exe, ms).start(
        target,
        hex,
        controller.signal,
        (s) => {
          output = s;
          if (name === "stop") controller.abort();
        },
      );
      fs.writeFileSync(
        "artifacts/sim-" + name + ".json",
        JSON.stringify({ result, output }),
      );
      expect(result.status).toBe(status);
      if (name === "timeout") expect(result.actual).toContain("timeout");
    }
  },
  90000,
);
