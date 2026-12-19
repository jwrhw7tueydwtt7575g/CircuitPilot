# CircuitPilot package guide

The extension owns the IDE session. The other six packages separate editor access, model requests, compiler execution and evidence. Start with [a Blink run](../README.md#try-blink) or follow the source below.

## Follow one edit

| Stage | Source | What to check |
| --- | --- | --- |
| Open | [extension/main.ts](extension/main.ts) · [extension/ui.ts](extension/ui.ts) | Command registration, webview lifetime, allowed messages and strict field limits. |
| Read | [ide-adapters/host.ts](ide-adapters/host.ts) · [agent-core/context.ts](agent-core/context.ts) · [paths.ts](agent-core/paths.ts) | Sketch root, selected document, editor version and board context. |
| Preflight | [arduino-tools/preflight.ts](arduino-tools/preflight.ts) | Saved text must match disk. The folder name, main file and compilation inputs must agree. |
| Ask | [extension/provider.ts](extension/provider.ts) · [providers/commandcode.ts](providers/commandcode.ts) | Native key handling, sharing consent, redaction, fixed model and destination. |
| Propose | [agent-core/run.ts](agent-core/run.ts) · [extension/agent.ts](extension/agent.ts) | Review the plan, proposed edit, approval boundary, repeated errors and repair limits. |
| Compile | [arduino-tools/cli.ts](arduino-tools/cli.ts) · [build.ts](arduino-tools/build.ts) | Use a trusted executable and isolated profile. Bind diagnostics and firmware to the saved input. |
| Check | [simulation/index.ts](simulation/index.ts) · [validation/index.ts](validation/index.ts) | Treat simulated UART and static wiring as separate evidence. Neither establishes physical behavior. |
| Recover | [extension/recovery.ts](extension/recovery.ts) · [arduino-tools/retention.ts](arduino-tools/retention.ts) | Preserve bounded history, guard Recheck and limit managed successful builds. |

## Panel in the current source

- **Assistant** handles Ask, Agent and Debug. In the task box, Ctrl+Enter or Cmd+Enter sends the question through Ask after consent. Expand Setup for the CLI and Command Code key.
- **Build** contains compilation, dependency checks and simulation. Debug compiles the saved sketch before deciding whether to offer remote repair.
- **Hardware** checks declared Uno wiring and exposes reference lookups. D13 and the built-in LED are the same resource on this profile.
- **History** shows run stages. Recheck starts a fresh compilation for matching context. Export previews sanitized data for the clipboard.

For a screenshot and the exact test scope see [the project README](../README.md#inside-arduino-ide).

## Choose a test

Run commands from the repository root after installing the locked dependencies with `npm ci`.

| Goal | Command |
| --- | --- |
| Check OS paths, process environment and VSIX parsing | `npm test -- portability.test.ts archive.test.mjs` |
| Check host messaging and editor guards | `npm test -- tests/editor.test.ts tests/panel.test.ts` |
| Check saved input and compile regressions | `npm test -- tests/preflight.test.ts tests/build.test.ts` |
| Check task limits and recovery | `npm test -- tests/agent-regression.test.ts tests/run.test.ts tests/debug.test.ts` |
| Check provider routing and masks | `npm test -- tests/commandcode.test.ts tests/provider.test.ts` |
| Check simulated output and wiring rules | `npm test -- tests/sim.test.ts tests/hardware.test.ts` |
| Build a VSIX and check its contents | `npm run verify && node scripts/inspect.mjs` |

The ordinary suite skips opt-in integrations when their tools or flags are missing. To run real compiler checks, point `CP_CLI` and `CP_PROFILE` at separately verified absolute paths and use `npm run verify:cli`. The isolated profile must contain the required cores. See [the reproduction guide](../docs/TEST_REPORT.md#reproduction) for simulator and ESP32 flags.

## Fixtures worth reading

- [Blink](../fixtures/Blink/Blink.ino) emits a serial marker once per loop. Compare the count and interval checks.
- [Broken](../fixtures/Broken) exercises compiler diagnostics. [Missing](../fixtures/Missing) exercises include failures.
- [DhtBroken](../fixtures/DhtBroken) separates dependency setup from code repair.
- [SerialOnly](../fixtures/SerialOnly) is the Nano ESP32 compilation fixture.

Keep credentials and test profiles outside the source tree. Read the [security boundaries](../SECURITY.md) before changing any action that sends data, runs a tool or writes a file.
