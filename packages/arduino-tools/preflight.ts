import { z } from "zod";
import fs from "node:fs";
import path from "node:path";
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
  const name = path.basename(c.root);
  if (!/^\w[\w-]*$/.test(name) || c.file !== path.join(c.root, name + ".ino"))
    throw new ToolError(
      "Open the main .ino file matching the sketch folder name.",
    );
  try {
    scoped(c.root, c.file);
    const extra = fs
      .readdirSync(c.root)
      .find((f) => f !== name + ".ino" && input.test(f));
    if (extra)
      throw new ToolError(
        "Unsupported multi-file sketch. Additional build input: " +
          extra +
          ". Use a single-file sketch.",
      );
    if (fs.readFileSync(c.file, "utf8") !== c.text)
      throw new ToolError(
        "Save the sketch and review disk changes before building.",
      );
  } catch (e) {
    if (e instanceof ToolError) throw e;
    throw new ToolError(
      "Cannot verify the saved sketch. Check its path, permissions and symlinks.",
    );
  }
  return { name, target: c.fqbn };
}
