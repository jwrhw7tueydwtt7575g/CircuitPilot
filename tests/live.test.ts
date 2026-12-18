import { test, expect } from "vitest";
import { run, type Event } from "../packages/agent-core/run";
import { modelAdapter } from "../packages/providers";
import { Cli } from "../packages/arduino-tools/cli";
import { build } from "../packages/arduino-tools/build";
import fs from "node:fs";
import path from "node:path";
test.runIf(process.env.CP_LOCAL === "1").each(["Generate", "Repair"])(
  "live local %s",
  async (name) => {
    const dir = fs.mkdtempSync(path.resolve("artifacts", "live-"));
    const root = path.join(dir, name);
    fs.mkdirSync(root);
    const file = path.join(root, name + ".ino");
    const generate = name === "Generate";
    fs.writeFileSync(
      file,
      generate
        ? "// TODO: Blink\n"
        : fs.readFileSync("fixtures/DhtBroken/DhtBroken.ino", "utf8"),
    );
    const cli = new Cli(process.env.CP_CLI!, process.env.CP_DHT_PROFILE!);
    const events: Event[] = [];
    const context = () => ({
      root,
      file,
      text: fs.readFileSync(file, "utf8"),
      version: 1,
      fqbn: "arduino:avr:uno",
    });
    const status = await run(
      generate
        ? 'Write complete Arduino Uno Blink sketch with setup and loop using LED_BUILTIN, HIGH and LOW, delay(500) and Serial.begin(9600) with Serial.println("PULSE") once per loop.'
        : "Fix missing semicolons after both delay(500) statements. Preserve #include <DHT.h> and all other lines.",
      {
        context,
        model: modelAdapter(
          {
            provider: "Ollama",
            model: "qwen2.5-coder:1.5b",
            base: "http://127.0.0.1:19434",
          },
          "",
        ),
        record: (e) => {
          events.push(e);
          fs.writeFileSync(
            path.join(dir, "events.json"),
            JSON.stringify(events),
          );
        },
        approve: async (_, text) => {
          fs.writeFileSync(path.join(dir, "proposal.txt"), text);
          return (
            !/^\s*#\s*include(?!\s*<DHT\.h>)/m.test(text) &&
            !text.includes("..") &&
            !text.includes(String.fromCharCode(96))
          );
        },
        save: async (text) => {
          fs.writeFileSync(file, text);
          return true;
        },
        compile: async (c, s) => {
          const result = await build(cli, c, s);
          fs.writeFileSync(
            path.join(dir, "build.json"),
            JSON.stringify(result),
          );
          return result;
        },
      },
      new AbortController().signal,
    );
    console.log(name, status, dir);
    expect(status).toBe("COMPLETE");
    expect(context().text).toContain(
      generate ? "LED_BUILTIN" : "#include <DHT.h>",
    );
    expect(context().text).toContain("PULSE");
  },
  300000,
);
