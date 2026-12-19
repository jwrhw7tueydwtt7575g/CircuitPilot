import { z } from "zod";
import fs from "node:fs";
import path from "node:path";
import { samePath } from "../agent-core/paths";
import { scoped, type Context } from "../agent-core/context";

export const fqbn = z.string().regex(/^[\w-]+:[\w-]+:[\w-]+(:[\w=,.-]+)?$/);
export class ToolError extends Error {}

// The build sandbox copies precisely one main file. Reject other compilation
// inputs even if the selected core happens to ignore that particular suffix.
const input =
  /^(?:src|sketch\.ya?ml|sketch\.json|partitions\.csv|boards\.txt)$|\.(?:ino|pde|c|cc|cpp|cxx|c\+\+|s|asm|a|o|h|hh|hpp|hxx|h\+\+|ipp|tpp|inl|inc|ld)$/i;
export function preflight(c: Context) {
  if (!c.fqbn) throw new ToolError("Choose a target board before building.");
  if (!fqbn.safeParse(c.fqbn).success)
    throw new ToolError("Invalid board target. Choose the board again.");
  try {
    const hint = "Open the main .ino file matching the sketch folder name.";
    if (
      !/\.ino$/i.test(c.file) ||
      !fs.lstatSync(c.file, { throwIfNoEntry: false })
    )
      throw new ToolError(hint);
    const { root, file } = scoped(c.root, c.file);
    const name = path.basename(root);
    const main = path.basename(file);
    if (!/^\w[\w-]*$/.test(name) || !samePath(main, name + ".ino"))
      throw new ToolError(hint);
    const inputs = fs.readdirSync(root).filter((f) => input.test(f));
    const index = inputs.findIndex((f) => samePath(f, main));
    if (index < 0) throw Error("Main file missing");
    inputs.splice(index, 1);
    const extra = inputs[0];
    if (extra)
      throw new ToolError(
        "Unsupported multi-file sketch. Additional build input: " +
          extra +
          ". Use a single-file sketch.",
      );
    if (fs.readFileSync(file, "utf8") !== c.text)
      throw new ToolError(
        "Save the sketch and review disk changes before building.",
      );
    return { name, target: c.fqbn };
  } catch (e) {
    if (e instanceof ToolError) throw e;
    throw new ToolError(
      "Cannot verify the saved sketch. Check its path, permissions and symlinks.",
    );
  }
}
