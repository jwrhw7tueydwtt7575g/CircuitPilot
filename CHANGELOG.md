# Changes

## 0.1.0-alpha.1 · evaluation preview

The [downloadable archive](https://circuitpilot.vercel.app/#download) is the maintenance build with single-file validation. The later panel and Debug changes below belong to the development workspace. See [release notes](docs/RELEASE.md) for the two archive digests.

### Development workspace

Debug compiles before requesting help. Agent stops on repeated proposals, reports completion and optionally checks ports once with permission.

Responsive Assistant, Build, Hardware and History views with live setup guidance, inline diagnostics and expandable technical reports.

### Preview history

Initial command panel, context adapter, read-only provider requests, reversible edits, isolated CLI runner, repair loop, static Uno checks and experimental simavr integration. Physical acceptance outstanding.

Added optional libsimavr UART cycle checks, Nano ESP32 compile coverage, per-sketch recovery and revalidation. Linux preview only. No device upload or monitor.

Added DeepSeek V4.1 Flash and Gemini Flash-Lite presets, session keys scoped by provider and endpoint, model discovery and per-sketch provider selection. Custom endpoints require OpenAI-compatible chat completions.

Current preview pins all IDE model calls to deepseek/deepseek-v4-flash through Command Code. Earlier provider selection is disabled.

Fixed incomplete sketch builds, early Agent edits on unsupported projects, Uno D13 validation and board references, credential filtering, diagnostic selection and timeout reporting. Added digest checks, managed build retention and IDE integration tests.
