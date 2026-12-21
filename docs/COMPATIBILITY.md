# Compatibility

## Portability status · 2026-12-19

The [public evaluation build](RELEASE.md#local-evaluation-build) matches the verified 162,031-byte local archive. Use its digest to distinguish versions.

| Host | Automated checks and CLI | Arduino IDE 2.3.11 | Optional Uno simulation |
|---|---|---|---|
| Ubuntu 24.04.5 x86_64 | PASS Node 24.21.0, npm 11.19.0, CLI 1.6.0, AVR 1.8.6 and Nano ESP32 2.0.18-arduino.5 compile-only | PASS disposable Xvfb profile, panel, CLI trust, Uno Build and clean Debug. ESP32 GUI NOT_RUN | PASS external simavr and uno-cycles |
| Windows | PASS hosted Windows CLI. Drive, UNC, separator, COM and environment tests ran on Linux | NOT_RUN. Confirm user plugin and cache locations from the startup log | External simavr.exe NOT_RUN. Timing probe UNSUPPORTED |
| macOS | PASS hosted macOS CLI. Case-folding and alias tests ran on Linux | NOT_RUN. Confirm user plugin and cache locations from the startup log | External simavr NOT_RUN. Timing probe UNSUPPORTED |

Hosted CI [passed on main](https://github.com/jwrhw7tueydwtt7575g/CircuitPilot/actions/runs/50721647312) and [on the provider and toolchain branch](https://github.com/jwrhw7tueydwtt7575g/CircuitPilot/actions/runs/50723640638) on December 21. Interactive desktop acceptance remains separate. The verify matrix targets ubuntu-24.04, macos-15 and windows-2025. Each job installs locked packages, tests, packages and inspects the VSIX with Node, verifies a SHA-256 companion, then runs real discovery, core listing and AVR compilation. Linux extracts the CLI from the pinned IDE ZIP and also compiles Nano ESP32. Windows and macOS download a matching [Arduino CLI 1.6.0 release](https://github.com/arduino/arduino-cli/releases/tag/v1.6.0), verify the pinned digest before extraction with system bsdtar, and check the reported version. Only Windows x64 and macOS ARM64 archive digests and member names were checked locally. No IDE GUI or model calls run in the matrix.

## Native acceptance

In a clean disposable checkout with Node 24.21.0 and npm 11.19.0, leave CP_LOCAL, CP_ESP and CP_SIM unset. Run the following commands individually. The last command downloads the CLI on Windows and macOS, installs the pinned AVR core in a fresh profile and performs one local board scan. For Linux first follow the [IDE probe instructions](TEST_REPORT.md#reproduction). Linux setup also installs the pinned ESP32 core.

```sh
npm ci
npm run verify
node scripts/inspect.mjs --write-checksum
node scripts/inspect.mjs --check
npm run ci:cli
```

The workflow passes native paths to the next step automatically. Outside CI, use the single newly created `artifacts/ci-*` directory. In Windows PowerShell run the following commands.

```powershell
$run = Get-Item .\artifacts\ci-* | Where-Object PSIsContainer
$env:CP_CLI = Join-Path $run.FullName 'arduino-cli.exe'
$env:CP_PROFILE = Join-Path $run.FullName 'profile'
npm run verify:cli
```

On macOS use the following commands in zsh.

```sh
run=( "$PWD"/artifacts/ci-*/ )
CP_CLI="${run[1]}arduino-cli" CP_PROFILE="${run[1]}profile" npm run verify:cli
```

With an existing verified CLI and isolated AVR profile, set CP_CLI and CP_PROFILE to their absolute paths and use `npm run ci:cli -- --smoke` for version, board and core listing without installing anything. Use `npm run verify:cli` for Blink and the three negative compiler fixtures. Windows may deny file symlink creation without Developer Mode or symlink rights. Only the dedicated link test skips on EPERM or EACCES. Directory junction, scope and traversal tests still run.

1. Launch IDE 2.3.11 once in a disposable account, read the startup log and close it. The verified Ubuntu directory is `~/.arduinoIDE/plugins`. Confirm the native user directory on Windows and macOS before installing. Keep the old VSIX and its own extracted cache aside. Never change bundled plugins.
2. Verify the intended archive against its recorded hash. Copy it as `circuitpilot.vsix`, restart and check the extracted bundle. Open a backed-up single-file Blink sketch. Run CircuitPilot: Hello World and CircuitPilot: Open from the command palette. Check all four views, keyboard navigation and both themes.
3. Choose Uno and the trusted CLI via the file picker. Check the native path and SHA-256. Test local Build and clean Debug without a key. Try CRLF and a directory alias, confirm a broken sketch maps to the right line, decline repair and check the file remains unchanged. Add a second tab in a disposable sketch and confirm rejection. Repeat History after restart. Remove only the matching package and cache with the IDE closed and confirm command removal.

Simulation is optional. Supply a trusted native simavr executable named `simavr` or `simavr.exe` on Windows, with its dependencies installed. It must accept `-m atmega328p -f 16000000 <verified.ino.hex>` and emit three complete PULSE lines on stderr. Only Linux x86_64 supports the external `uno-cycles` helper built against libsimavr. Its stdout must contain three cycle-stamped PULSE lines at 1000 ± 25 ms. No simulator ships with CircuitPilot. Missing compatible tools leave simulation UNSUPPORTED. Physical behavior remains NOT_RUN.

The portable gate is `npm run verify` followed by the Node inspection commands above. `scripts/gate.sh` is a POSIX convenience wrapper for sh or Git Bash. `scripts/probe.sh` needs Linux tools including unzip and sha256sum for the Linux IDE, and `scripts/cycles.sh` needs a Linux x86_64 compiler and libsimavr. A Linux environment such as compatible WSL can exercise those helpers. That does not verify the Windows IDE.

## Initial discovery and earlier evidence

Initial environment before local setup. Development machine Ubuntu 24.04.5 x64, Node 24.21.0, npm 11.19.0. No Arduino IDE or CLI found on PATH, no ~/.arduino* profile. Ollama tags empty. No Git checkout supplied.
[IDE 2.3.11 manifest](https://github.com/arduino/arduino-ide/blob/2.3.11/electron-app/package.json) pins Theia 1.57.0, plugin-ext-vscode 1.57.0, dankeboy36.vscode-arduino-api 0.1.2. [Theia API ceiling by default](https://github.com/eclipse-theia/theia/blob/v1.57.0/dev-packages/application-package/src/api.ts) is 1.96.0. Target the conservative 1.88 API subset. [Bridge](https://github.com/dankeboy36/vscode-arduino-api/tree/0.1.2) supplies context. [Theia extension guide](https://theia-ide.org/docs/authoring_vscode_extensions/) does not guarantee Arduino distribution support.

Linux installation procedure. Close all IDE instances. In a disposable Linux account start IDE 2.3.11 once, close, confirm the plugins directory from startup log (candidate ~/.arduinoIDE/plugins). Copy artifacts/circuitpilot.vsix there, restart, open Blink. Press Ctrl+Shift+P and run CircuitPilot: Hello World then CircuitPilot: Open. Look for Hello World from CircuitPilot and panel. If absent capture plugin loader logs and stop. Quit and remove only the copied VSIX, restart and verify commands disappear. Never replace bundled plugins.

## Model connection
The public 162,031-byte VSIX uses Command Code exclusively. Test connection, Ask, Agent and approved Debug repairs use non-streaming chat completions for `deepseek/deepseek-v4-flash`. With an empty error field, Debug compiles a saved single-file sketch locally first. A clean build makes no model request. Debug can start from pasted errors after consent. Recheck the result in the original IDE profile. Port scanning is optional and sharing the count and board match requires separate consent. Credentials are session-only. Provider switching and model discovery are disabled. The earlier Ollama and cloud provider results describe previous builds. Live Command Code authentication and end-to-end testing passed on Ubuntu on 2026-12-18 only on the earlier 147,175-byte archive. That run covered Test connection, Ask, Agent generation and repair with the real CLI and simulators, IDE approval and Undo. Live requests, latency and live 401/429 handling are NOT_RUN on the 162,031-byte download. Other operating systems and physical devices remain unverified. See TEST_REPORT.md and artifacts/e2e-commandcode/.

Official Linux ZIP 2.3.11 SHA256 1e009f3c720092e6fae4e71809e0b755058e8c5d59eac7548b288d4f42b5e9b1 matched published GitHub release metadata. Inspected plugins/vscode-arduino-api/extension/package.json (0.1.2, ^1.78.0). scripts/probe.sh extracted bundled arduino-cli 1.6.0 commit 50a0e80da for inspection. Checked board, core, lib, monitor, upload and compile --help. IDE launch tested separately below. [Arduino CLI](https://docs.arduino.cc/arduino-cli/) isolated profile only. Official library_index.json.gz contains Adafruit Unified Sensor 1.1.15 and DHT sensor library 1.4.6 (architectures *). Install Unified Sensor first. Automatic updates disabled by policy.

Physical acceptance NOT_RUN. Only after explicit approval with a bare genuine Uno R3, no external connections, identify USB serial, port, FQBN and core. Review fixtures/Blink, verify and bind source and binary digests. Close other monitors. Use native Arduino Upload only after separate confirmation. Observe three PULSE lines at 9600 baud approximately 1 s apart. Stop, release port, and recheck identity after disconnect. Never retry uncertain writes. This manual baseline cannot qualify extension upload.

For a new profile, repeat installation and removal checks. After restart exercise light/dark, keyboard, narrow panel, Stop, Clear, history and sanitized export. Choose only a trusted CLI via the native file picker. Prior model preferences are ignored. Use a fresh approval after any interruption. Do not auto-resume. [simavr](https://github.com/buserror/simavr) and the optional libsimavr timing probe run externally. Neither is in the VSIX. No monitor or flash command in this preview.

## Host retest
On Ubuntu 24.04.5 with the official Linux ZIP use a disposable account and close the IDE before copying. Confirmed location ~/.arduinoIDE/plugins/circuitpilot.vsix. An unchanged filename reused an old extracted bundle on restart. On update, move the old VSIX and only its corresponding ~/.arduinoIDE/deployedPlugins/circuitpilot folder aside while closed. Restart after copying, compare the extracted dist/main.js against the archive and run Hello World. The test machine lacked a usable Electron sandbox. Tests used a temporary unsandboxed process on Xvfb with only disposable project fixtures. Use a supported sandbox for normal use.

## December 18 retest
The earlier absence of tools and models describes initial discovery. The disposable Ubuntu profile loaded CircuitPilot and verified command activation, board context, editor changes, native Verify, local Ollama, approved installs, builds and simulation. See TEST_REPORT.md for the scope of each run. Both Arduino themes rendered on Xvfb. With the IDE closed, moving just the preview VSIX and its extracted circuitpilot directory aside removed the commands on restart. Sketch bytes were unchanged. This leaves settings, cores and isolated build data intact. Other platforms remain NOT_RUN.

Select a trusted CLI again if the host loses its preference. Use History after a restart. Recheck only compiles the matching saved sketch. No task, credential, editor undo buffer, model response, port lease or approval is replayed. A new Agent request requires a fresh review. The scoped recovery JSON lives under extension global storage. Export displays only stages, attempts, counts and timestamps.

## December 18 maintenance build
The single-file restriction includes legacy tabs, C/C++ and assembly variants, headers, libraries and build configuration. Choose CLI again after upgrading from a path-only preference. Verify the digest of either simulator when prompted. Only the Command Code route is active. Earlier live results apply to the previous archive. See TEST_REPORT.md for the current package and checks.


## Local SVG and provider build

Ubuntu IDE 2.3.11 passed Uno diagram rendering, exclusive SVG export, duplicate-pin rejection and native connector selection. Only the Uno R3 profile supports diagrams. Use four rows maximum, including two rows for the Adafruit BME280 breakout. No physical or external component simulation evidence is implied. Gemini, OpenRouter and Ollama reuse the streaming adapters with completed responses buffered before display. Command Code supports V4 and V4.1 Flash. See [subsequent live provider checks](TEST_REPORT.md#robustness-checks--2026-12-21) for coverage and limitations.
