import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import { ToolError } from "./preflight";

const owner = z.strictObject({
  pid: z.number().int().positive().max(2147483647),
  host: z.string().min(1).max(255),
  started: z.iso.datetime(),
});

function describe(lock: string, file: string) {
  try {
    if (!fs.lstatSync(lock).isDirectory()) return "";
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.size > 1024) return "";
    const info = owner.parse(JSON.parse(fs.readFileSync(file, "utf8")));
    if (info.host !== os.hostname())
      return " Lock recorded on another host at " + info.started + ".";
    const prefix = " Owner PID " + info.pid + " since " + info.started + ".";
    try {
      process.kill(info.pid, 0);
      return prefix + " PID is in use.";
    } catch (e) {
      if (e instanceof Error && "code" in e && e.code === "ESRCH")
        return (
          prefix +
          " Owner PID no longer exists. A child process may still be running."
        );
      return prefix + " Cannot verify owner.";
    }
  } catch {
    return "";
  }
}

export function acquireProfile(dir: string) {
  const lock = path.join(dir, "busy");
  const file = path.join(lock, "owner.json");
  try {
    fs.mkdirSync(lock, { mode: 0o700 });
  } catch (e) {
    if (e instanceof Error && "code" in e && e.code === "EEXIST")
      throw new ToolError(
        "Arduino CLI profile is busy." +
          describe(lock, file) +
          " Wait for the current operation. After a crash, check for running CLI jobs before manually clearing the busy lock.",
      );
    throw e;
  }
  const data = JSON.stringify({
    pid: process.pid,
    host: os.hostname(),
    started: new Date().toISOString(),
  });
  try {
    fs.writeFileSync(file, data, { flag: "wx", mode: 0o600 });
  } catch (e) {
    fs.rmdirSync(lock);
    throw e;
  }
  return () => {
    if (
      !fs.lstatSync(lock).isDirectory() ||
      !fs.lstatSync(file).isFile() ||
      fs.readFileSync(file, "utf8") !== data
    )
      throw new ToolError("Profile lock changed. Check running jobs.");
    fs.unlinkSync(file);
    fs.rmdirSync(lock);
  };
}
