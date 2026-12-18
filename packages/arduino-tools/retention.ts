import fs from "node:fs";
import path from "node:path";
import type { Binary } from "./build";

const marker = ".circuitpilot-complete";
const keep = 5;

// Only completed jobs created by this version are eligible. Existing runs,
// incomplete jobs, symlinks and directories with unexpected content stay intact.
export function retain(job: string, binaries: Binary[]) {
  const dir = path.dirname(job);
  const output = path.join(job, "output");
  const files = binaries.map((b) => path.basename(b.file));
  for (const f of fs.readdirSync(output)) {
    if (!files.includes(f))
      fs.rmSync(path.join(output, f), { recursive: true, force: true });
  }
  fs.writeFileSync(path.join(job, marker), JSON.stringify(files.sort()), {
    flag: "wx",
  });
  const completed: { root: string; time: number }[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || !/^run-[a-zA-Z0-9]{6}$/.test(entry.name))
      continue;
    const root = path.join(dir, entry.name);
    const stamp = path.join(root, marker);
    try {
      const stat = fs.lstatSync(stamp);
      if (
        !stat.isFile() ||
        stat.size > 8192 ||
        fs.readdirSync(root).length !== 2
      )
        continue;
      const folder = path.join(root, "output");
      if (!fs.lstatSync(folder).isDirectory()) continue;
      const names = fs.readdirSync(folder).sort();
      if (
        !names.length ||
        !names.every(
          (n) =>
            /^[\w-]+\.ino\.[\w.-]*(?:hex|bin|elf)$/.test(n) &&
            fs.lstatSync(path.join(folder, n)).isFile(),
        )
      )
        continue;
      if (fs.readFileSync(stamp, "utf8") !== JSON.stringify(names)) continue;
      if (root !== job) completed.push({ root, time: stat.mtimeMs });
    } catch {
      continue;
    }
  }
  for (const { root } of completed
    .sort((a, b) => b.time - a.time)
    .slice(keep - 1))
    fs.rmSync(root, { recursive: true, force: true });
}
