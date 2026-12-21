# Architecture
The extension owns the host boundary and command lifetime. esbuild bundles local TypeScript with vscode supplied by the IDE. Other workspaces remain independent of the editor.

Open uses a command panel beside the editor because sidebar contributions are unverified. Only the active top-level sketch file is editable. The editor holds unsaved changes. A second edit requires save. Undo requires unchanged version, text, target and path.

The panel owns a single session connection. The host chooses fixed endpoints and prompts for credentials outside the webview. Only the native picker can switch providers. A change discards the old key. AI wiring suggestions pass through a strict component schema and the Uno validator before filling editable rows. Manual generation and export use the same validation locally. The extension renders fixed SVG templates, keeps a preview with the sketch context and compares it again before an approved, exclusive file creation.
