# Architecture
The extension owns the host boundary and command lifetime. esbuild bundles local TypeScript with vscode supplied by the IDE. Other workspaces remain independent of the editor.

Open uses a command panel beside the editor because sidebar contributions are unverified. Only the active top-level sketch file is editable. The editor holds unsaved changes. A second edit requires save. Undo requires unchanged version, text, target and path.
