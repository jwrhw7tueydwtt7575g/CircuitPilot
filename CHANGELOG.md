# Changes

## Unpublished local build

- Model selection follows the sketch. Requests surface timeouts and rate limits. Wiring suggestions require approval to replace populated rows.
- Builds report lock ownership, preserve the first failure and normalize colored diagnostics. Legacy output cleanup requires confirmation.

- Hardware generates offline Uno SVGs and exports new files after review. Optional wiring suggestions use the selected model.
- Assistant supports Gemini, OpenRouter, local Ollama and Command Code DeepSeek V4 or V4.1 Flash. Switching clears the previous key.

## 0.1.0-alpha.1 · evaluation preview

The [downloadable archive](https://circuitpilot.vercel.app/#download) is the 162,031-byte preview with SHA-256 `5e3968d07a6075c13b22b7e9b8e86019b908970033dd055d18b7d487feeb8de9`. Earlier builds share this version label. See the [release notes](docs/RELEASE.md).

### Pasted compiler errors

Assistant accepts up to 8,000 characters from Arduino IDE Output for Ask, Debug and Agent. Sharing requires confirmation. Debug skips the initial compile when errors are supplied. Later repairs use local build results. Clear removes the paste. Watch the [two-minute walkthrough](https://circuitpilot.vercel.app/#how-it-works).

### Public preview

The portability update handles Windows compiler paths and COM names, macOS directory aliases and recovery across workspace aliases. Native Windows and macOS testing remains pending.

In the previous preview, local DHT library checks fell from 401 ms to 205 ms median over seven runs per build. Model latency remains unmeasured. Exact patches support CRLF, and the panel avoids streaming cumulative compiler JSON.

Without pasted errors, Debug compiles before requesting help. Agent stops on repeated proposals, reports completion and optionally checks ports once with permission.

Responsive Assistant, Build, Hardware and History views with live setup guidance, inline diagnostics and expandable technical reports.

### Preview history

Initial command panel, context adapter, read-only provider requests, reversible edits, isolated CLI runner, repair loop, static Uno checks and experimental simavr integration. Physical acceptance outstanding.

Added optional libsimavr UART cycle checks, Nano ESP32 compile coverage, per-sketch recovery and revalidation. Linux preview only. No device upload or monitor.

Added DeepSeek V4.1 Flash and Gemini Flash-Lite presets, session keys scoped by provider and endpoint, model discovery and per-sketch provider selection. Custom endpoints require OpenAI-compatible chat completions.

Current preview pins all IDE model calls to deepseek/deepseek-v4-flash through Command Code. Earlier provider selection is disabled.

Fixed incomplete sketch builds, early Agent edits on unsupported projects, Uno D13 validation and board references, credential filtering, diagnostic selection and timeout reporting. Added digest checks, managed build retention and IDE integration tests.
