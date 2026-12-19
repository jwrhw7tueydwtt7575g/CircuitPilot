import { test, expect } from "vitest";
import { Cli, profile } from "../packages/arduino-tools/cli";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
test("reject changed registry profile", () => {
  const dir = fs.mkdtempSync(
    path.join(fs.realpathSync.native(os.tmpdir()), "cp-"),
  );
  const f = profile(dir);
  fs.writeFileSync(
    f,
    'board_manager: {additional_urls: ["https://untrusted.invalid"]}',
  );
  expect(() => profile(dir)).toThrow();
  fs.unlinkSync(f);
  fs.rmdirSync(dir);
});
test.runIf(fs.existsSync("artifacts/arduino-cli"))(
  "cancel before spawn",
  async () => {
    const cli = new Cli(
      path.resolve("artifacts/arduino-cli"),
      path.resolve("artifacts"),
    );
    await expect(
      cli.run("listBoards", "", AbortSignal.abort()),
    ).rejects.toThrow();
  },
);
