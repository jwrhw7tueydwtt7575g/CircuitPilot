import * as v from "vscode";
import type { ArduinoContext } from "vscode-arduino-api";
import {
  scoped,
  fresh,
  type Patch,
  type HostAdapter,
} from "../agent-core/context";
export class ArduinoIDEAdapter implements HostAdapter {
  editor = v.window.activeTextEditor;
  undo?: Patch;
  constructor(readonly api?: ArduinoContext) {}
  capability(name: string) {
    return this.api && ["port", "fqbn", "sketchPath"].includes(name)
      ? ("available" as const)
      : ("unsupported" as const);
  }
  context() {
    const d = this.editor?.document;
    if (!d || d.isClosed || d.uri.scheme !== "file")
      throw Error("Select a sketch tab");
    const root =
      this.api?.sketchPath ?? v.workspace.getWorkspaceFolder(d.uri)?.uri.fsPath;
    if (!root) throw Error("No approved sketch");
    scoped(root, d.fileName);
    return {
      root,
      file: d.fileName,
      text: d.getText(),
      version: d.version,
      fqbn: this.api?.fqbn,
      port: this.api?.port?.address,
    };
  }
  async apply(p: Patch, undo = false) {
    const e = this.editor!;
    fresh(p.before, this.context());
    const d = e.document;
    if (d.isDirty && !undo) throw Error("Save changes first");
    const ok = await e.edit((b) =>
      b.replace(
        new v.Range(d.positionAt(0), d.positionAt(p.before.text.length)),
        p.after,
      ),
    );
    if (
      !ok ||
      this.editor !== e ||
      d.getText().replaceAll("\r\n", "\n") !== p.after.replaceAll("\r\n", "\n")
    )
      throw Error("Edit conflict. Inspect editor.");
    this.undo = undo
      ? undefined
      : { before: this.context(), after: p.before.text };
  }
}
