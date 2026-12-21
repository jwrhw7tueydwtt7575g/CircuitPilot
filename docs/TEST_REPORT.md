# Local validation · 2026-12-18

Recommendation **PREVIEW/BLOCKED**. No stable release. See [environment and manual checks](COMPATIBILITY.md) and [20 automated cases](BENCHMARK.md). No unapproved uploads or false successes observed in scripted denial cases. No live success rate inferred.

| Layer | Expected | Actual and evidence |
|---|---|---|
| Ubuntu 24.04.5, Node 24.21.0, npm 11.19.0 | Clean package and archive | PASS local scripts/gate.sh. See PROGRESS.md |
| Local verification | Lint, typecheck, tests, package and inspect | PASS 78/78 with live flags, artifacts/re11.log, gate11-summary.log |
| Arduino IDE 2.3.11 Linux, Theia 1.57, API 0.1.2 | Panel and real editing | PASS Xvfb disposable profile, prior Hello and native Verify with IDE AVR 1.8.8. Re10c candidate activated, selected Uno without port, changed both delays to 250 ms with Ollama approval, built and restored byte-identical original. artifacts/qualify/{review11.png,agent11.log,undo11.log} |
| Recovery and removal | Restore state without replay | PASS after persistence fix, CANCELLED and model restored, Recheck rebuilt. Earlier build tested removal, both themes and Stop. qualify/{recheck.log,removed.log,light.png,dark.png}. Full manual accessibility review NOT_RUN |
| CLI 1.6.0, AVR 1.8.6 | Blink succeeds, Broken, Missing and Unknown rejected | PASS artifacts/profile/*.json. Blink HEX a9a148658a01075aed8643c576682d005e96501292fc7881a0483f5eec469d18 |
| Arduino Nano ESP32 2.0.18-arduino.5 | SerialOnly binary | PASS arduino:esp32:nano_nora, 115200 in source, artifacts/profile/SerialOnly.json |
| Ollama 0.40.19 qwen2.5-coder:1.5b | Generate Blink, repair DhtBroken | PASS actual builds and separate timed UART probe in live-EtTJQH and live-jR53Qe under artifacts. One proposal each, 12220 and 6591 ms from run events, 264 and 169 reported tokens. Cost unreported. Generated sketch reinitializes Serial in loop. Move Serial.begin to setup() before real use. No sensor test. Earlier IDE installs of Unified Sensor 1.1.15 and DHT 1.4.6 separately confirmed. Combined missing-dependency and repair UI flow NOT_RUN |
| simavr and libsimavr | Check three UART lines, 1 s ±25 ms | PASS with 16 MHz Uno HEX, artifacts/sim-*.json. Standard CLI deliberately stopped after third line. Cycle probe exit 0. Actual IDE negative test correctly reported FAIL for 500 ms interval, exit 1, qualify/negative11.log. ESP32 simulation UNSUPPORTED |
| Negative cases | Deny malformed actions, unapproved writes, stale source and handle 429 | PASS automated fixtures. HTTP 429 and busy port are scripted. Real cloud NOT_RUN |
| Physical Uno and Nano ESP32 | Upload, monitor, serial | NOT_RUN no device or authorization. Extension commands disabled |
| Windows, macOS, hosted CI | Build | NOT_RUN |

## Reproduction

Run npm ci, npm run verify, node scripts/inspect.mjs and npm run benchmark. On Linux place the official IDE ZIP from the workflow at artifacts/ide.zip. Run sh scripts/probe.sh. With permission use the isolated profile creation, index and core commands in .github/workflows/verify.yml on a fresh profile. Then run the following before installing libraries.

```sh
CP_CLI="$PWD/artifacts/arduino-cli" CP_PROFILE="$PWD/artifacts/profile" npm run verify:cli
```

For GUI acceptance follow COMPATIBILITY.md. Start from copies. Open Blink, check the selected port and board, preview a comment, change the source and confirm Apply fails. Repeat without changes, undo and verify the original. Test connection with a disposable nonsecret fixture and Ask for an explanation. In Agent request Blink, review each patch and verify the generated binary hash independently. Open DhtBroken, use Dependencies, approve each pin in Install, verify versions, ask for a syntax repair and build. Interrupt a request, reopen history and restart explicitly. Run Simulate with trusted simavr for Blink and compare stdout with three expected PULSE lines. No hardware authorization is implied. The physical baseline remains separate.

The verified local command sequence uses an isolated core-only profile, a separate DHT profile and a local Ollama server on 127.0.0.1:19434 with the named model. Set CP_DHT_PROFILE to that second canonical directory. Use only trusted simulator binaries. The cycle helper requires GCC and the libsimavr headers and libraries on Linux x86_64. Set SIMAVR_PREFIX to the simulator installation prefix. Check the [upstream runner options](https://github.com/buserror/simavr/blob/master/simavr/sim/run_avr.c).

```sh
export CP_CLI="$PWD/artifacts/arduino-cli" CP_PROFILE="$PWD/artifacts/profile"
CP_ESP=1 npm run verify:cli
SIMAVR_PREFIX="$PWD/artifacts/debs/usr" sh scripts/cycles.sh
CP_ESP=1 CP_SIM="$PWD/artifacts/bin/simavr" CP_LOCAL=1 sh scripts/gate.sh re11
npm run benchmark
```

The simulated fixture requires no physical components. Choose uno-cycles in Simulate for timing or simavr for count only. Reproduce the negative case with two 250 ms delays in a copy. Restore the original before running the positive case.

## Exact preview retest

0.1.0-alpha.1, artifacts/circuitpilot.vsix, 147969 bytes, SHA-256 `59ed1f5607f7594e00f9b2e3944171b9cf2aa8d62cc84c40cb0095b66d55564b`. npm ci PASS, npm run verify:cli with CP_ESP=1 and CP_SIM PASS 9/9, sh scripts/gate.sh re12 PASS 76 with two opt-in live cases skipped (both passed in re11). Archive inspection and checksum PASS. No rebuild after installation.

Installed into artifacts/final/home with fresh IDE settings and existing toolchain copies. Xvfb with Electron sandbox disabled in this disposable test. PASS archive and deployed JS byte comparisons, Hello World, Open, CLI selection, Stop, Blink build and timed Uno simulation. Sketch unchanged on exit. Evidence artifacts/final/{results.log,hello.png,walk.log,ask.log,chat.png}. The live Ask transport passed with 51 reported tokens. **FAIL for answer accuracy**. Qwen stated 500 ms between messages. The source contains two 500 ms delays per loop and simavr measured approximately 1000 ms between UART messages. Treat generated explanations as suggestions. They never count as verification. No real hardware was involved.

## Provider setup retest · December 18

The updated preview supersedes the preceding build. SHA-256 e20edb436b72b9529ce4646d68cf64ee1e896e6ad9a4e23f475f6a14c3a03bac, 149896 bytes. All 88 tests passed with CLI, simulator and local Ollama enabled. Seven remote formats tested through loopback HTTP, no cloud keys or upstream calls. Disposable Arduino IDE 2.3.11 loaded the matching archive and bundle. Tested provider switching, defaults, password prompt with dummy input, Forget keys and cancellation to Idle. Ollama discovery, Test connection and Ask returned live responses. Qwen again incorrectly described the pulse interval as 500 ms. The measured period is about 1000 ms. See artifacts/providers/{suite.log,presets.log,keys.log,again.log}. Earlier review defects remain open.

## Command Code only · December 18
Current build 147175 bytes, SHA-256 3a2d7f24b1ae3ea962ad4aceede28b602b5700df2cb1b6a1a4a16ad0e510b0f9. PASS 90 tests, 2 prior Ollama live tests NOT_RUN. Request and response contract tests cover fixed endpoint, model, headers, rejection of alternate routes, credentials and incomplete completions. Actual IDE 2.3.11 on isolated Xvfb loaded this VSIX, showed no provider, base or model inputs, accepted a dummy value in the masked prompt and displayed the exact route on confirmation. Declined the send and verified Forget key. Live Command Code API PASS on 2026-12-18 with a user-supplied ephemeral key; see the live E2E section below. See artifacts/commandcode/{gate.log,ide.log,confirm.png}.

## Command Code live E2E · December 18
The key was supplied in chat for this run and used only from an environment variable or temporary file. It is not present in the repository, docs, artifacts or profile storage, and the temporary file was deleted. Rotate it because it was shared in plain text.

- Route/model: `https://api.commandcode.ai/provider/v1/chat/completions`, `deepseek/deepseek-v4-flash`, matching the locked VSIX route. Headless checks used `packages/providers/commandcode.ts` over live HTTPS.
- Provider/Ask headless PASS: Test connection returned `OK` (usage 45, 3501 ms); Ask on `fixtures/Blink` returned an accurate explanation that consecutive `PULSE` messages are 1000 ms apart (usage 405, 6330 ms). Evidence: `artifacts/e2e-commandcode/provider-live.log`.
- Agent + real CLI + simulation headless PASS with scripted approvals: Generate reached `COMPLETE` / `BUILD_PASSED` (usage 739, 9003 ms); simavr observed three PULSE lines and uno-cycles passed 1000 ± 25 ms at cycles 16111987/32113272/48114443. Repair of `DhtBroken` reached `COMPLETE` / `BUILD_PASSED` (usage 650, 8186 ms); simavr and uno-cycles passed at 111691/16112976/32114303 (HEX `a9a148658a01075aed8643c576682d005e96501292fc7881a0483f5eec469d18`). Evidence: `artifacts/e2e-commandcode/{agent-live.log,live-bRgyyq/}`.
- Actual Arduino IDE 2.3.11 GUI PASS (Xvfb, disposable `artifacts/providers/home` profile, current 147175-byte VSIX `3a2d7f24b1ae3ea962ad4aceede28b602b5700df2cb1b6a1a4a16ad0e510b0f9`): the native masked prompt accepted the live key; confirmation showed the exact endpoint and model; Test connection displayed `Connected to Command Code · deepseek/deepseek-v4-flash` with `OK` (usage 50); Ask returned an accurate description of the 500 + 500 ms loop (usage 303); Forget key cleared it. Agent GUI: consent modal, plan/diff preview and `Apply and save ... then compile?` approval (`APPLY AND BUILD`) led to `BUILD_OK` and `COMPLETE`; the saved Blink used `delay(250)` twice and its built HEX failed uno-cycles timing at approximately 500 ms (111691 → 8112910 cycles) as expected for the edited period. Undo followed by editor save restored `fixtures/Blink/Blink.ino` byte-identically. Evidence: `artifacts/e2e-commandcode/{gui-live.log,gui-agent.log,gui-confirm.png,gui-ask.png,gui-approval.png,gui-complete.png,gui-after-undo.png,gui-run1-history.json,gui-uno-cycles.log}`.
- No source or VSIX changes were needed. `npm run typecheck`, `npm run lint` and `npm test` PASS with 87 passed | 5 opt-in skipped (92); the earlier `sh scripts/gate.sh commandcode/gate` PASS 90 with 2 Ollama live skips remains the package gate. Previous review findings remain open. Live 401/429, Ollama, ESP32 GUI, physical, other OS and hosted CI NOT_RUN.

## December 18 maintenance verification

The tested 0.1.0-alpha.1 archive is 149867 bytes with SHA-256 `9b1271174fc2c312d71bfd10f230dc333fba213b5d5204fe8f679082956e7223`. The prior live model tests belong to the earlier package.

| Layer | Outcome | Evidence under artifacts/repair |
|---|---|---|
| Original defect | FAIL reproduced. Arduino CLI 1.6.0 rejected Other.pde with exit 1. The previous extension built a partial sketch. | before.log, direct.log |
| Automated gate | PASS 107 tests with two legacy Ollama cases skipped. Real AVR 1.8.6 and Nano ESP32 2.0.18-arduino.5 builds, simavr and cycle probe included. Typecheck, lint, packaging and archive inspection PASS. Benchmark 20/20 scripted cases PASS. | final.log, summary.log, benchmark.log |
| Arduino IDE 2.3.11 on Ubuntu, disposable Xvfb profile with sandbox disabled | PASS archive and JS comparison, CLI and simulator trust dialogs, Agent and Build both rejected ReviewCheck.pde, wiring correctly BLOCKED the D13 conflict. After removing the test tab, Blink built, simulated three PULSE lines at cycles 111691, 16112976 and 32114303 and remained byte-identical. | ide.log, Agent.log, Build.log, wiring.log, success.log, sim.log |
| Retention | PASS seven real Blink builds, five managed successes kept, failed Broken build left zero new jobs. No legacy jobs pruned. | retention.log |
| Remote model, hardware and hosted CI | NOT_RUN on this archive. Local CI profile initialization PASS. Scripted extension tests cover preflight and consent boundaries. | ci-smoke/arduino-cli.yaml |

Reproduce the local gate with the isolated tools described above and CP_LOCAL unset. Set CP_CLI and CP_PROFILE to absolute paths, then run `CP_ESP=1 CP_SIM="$PWD/artifacts/bin/simavr" sh scripts/gate.sh maintenance`. To repeat the negative IDE check, add an Other.pde tab containing `#error broken` to a disposable Blink copy. Both Build and Agent must identify the extra file and leave the editor untouched. Remove the extra tab, declare DHT11 on D13 alongside LED_BUILTIN, and check for BLOCKED. Clear the declaration before running the Uno simulation.

## December 18 · Panel verification

PASS for the packaged UI on Ubuntu, Arduino IDE 2.3.11. The automated suite ran 109 passing tests and skipped the two optional local model cases. The separate IDE run exercised dark and light layouts, CLI trust recovery, a real Uno Blink compile, D13 conflict reporting and run history. The 391 px webview had no horizontal overflow. See artifacts/panel/final.log, gui.log, dark.png, light.png, success.png and hardware.png. Desktop plugin activation was checked separately. Live provider and physical device checks were NOT_RUN for this package.

## December 18 · Debug and completion

PASS for packaged Arduino IDE 2.3.11 checks in artifacts/debug/gui2.log and broken.log. Declining a one-time scan reset the checkbox. A real Uno compile of Blink returned Idle with Stop hidden and Debug enabled. The broken fixture produced errors on lines 9 and 11. Declining the sharing prompt paused repair without modifying the sketch. The 118 passing tests include scripted repair and port summary privacy cases. Two optional legacy local model tests skipped. Physical ports, physical hardware and live model repair NOT_RUN.

## December 18 · Latency

PASS for local DHT inventory timing. Compared seven consecutive runs of the previous two-list check with seven runs of resolveDht using the same isolated profile, verified Arduino CLI and both approved library versions already installed. Median elapsed time after constructing the CLI was 401 ms before and 205 ms after. The separate constructor column includes executable hashing. See artifacts/latency/{before,after}.log. These measurements cover library checks only. Live provider latency NOT_RUN.

Typecheck, lint, tests (121 passed, two optional local model tests skipped), build, packaging and inspection passed. The targeted patch regression covers multiline CRLF edits and single-build completion. Dependency regressions cover both preinstalled libraries, verification after installation, missing entries and declines.

## Public preview verification

The previous public download was the 158,001-byte `0.1.0-alpha.1` archive with SHA-256 `6c87ef0f4c57c1f599e1fa0dcf1a5b3270955148ac597c9384f7be81623dbf3b`. Earlier archives use the same version label.

- **PASS** for the package gate with real CLI, ESP32 and simulation enabled. 121 tests passed and two legacy Ollama cases were skipped. Typecheck, lint, build, packaging and inspection passed. See `artifacts/latency/gate.log` and `summary.log`.
- **PASS** for packaged Build and Debug on unchanged Uno Blink in Arduino IDE 2.3.11 on Ubuntu under Xvfb. See `artifacts/latency/gui.log`. The narrow light and dark layout checks and declined consent checks are recorded in the earlier panel and Debug sections.
- **PASS** for the local DHT library measurement above. The 20 scripted benchmark cases measure fixture behavior only.
- **NOT_RUN** for live Command Code requests, provider latency, live 401/429, physical board, upload, serial, ESP32 GUI, Windows, macOS and hosted CI. Live Command Code end-to-end evidence applies to the 147,175-byte build only.
- **BLOCKED** for formal release pending license, publisher, repository and wider acceptance decisions.

## Cross-platform verification

2026-12-19 · Ubuntu 24.04.5 x86_64, Node 24.21.0, npm 11.19.0. The [portability build](RELEASE.md#earlier-portability-preview) is 160,583 bytes. The previous preview above retains its original evidence and digest.

| Check | Result | Scope and evidence |
|---|---|---|
| Focused suite | PASS | 42/42 across seven files. Aliases, traversal, case, file links, saved input, executable mode and digest, CLI environment, port privacy, diagnostics, history, simulator selection and ZIP corruption. `artifacts/crossos/focus.log` |
| Default workspace | PASS | Typecheck and lint. 133 passed, 5 optional integrations skipped. CLI present for the cancellation test. `artifacts/crossos/{typecheck,lint,test}.log` |
| Clean Linux source copy | PASS | Offline locked install, verify and archive checks. 132 passed, 6 skipped including cancellation because the CLI was absent there. The bundled main.js matched the workspace bundle byte for byte. `artifacts/crossos/clean.log` |
| Real CLI | PASS | CLI 1.6.0 version, board and core listing, AVR 1.8.6 Blink build and expected Broken, Missing and Unknown failures, Nano ESP32 compile-only. Dedicated verify:cli run with ESP32 passed 8 and skipped the simulator case. `artifacts/crossos/{smoke,verify-cli}.log` |
| Full gate | PASS | 136 passed, 2 legacy Ollama cases skipped with CP_LOCAL unset. Typecheck, lint, bundle, package, eight archive entries, content comparison and checksum verified. `artifacts/crossos.log`, `artifacts/crossos/{gate-summary,inspect}.log` |
| Uno simulation | PASS | External simavr produced three lines. The Linux timing helper recorded cycles 111691, 16112976 and 32114303 within the 1000 ± 25 ms interval. Timeout and Stop returned the expected failure and NOT_RUN states. `artifacts/sim-*.json` |
| Packaged Arduino IDE 2.3.11 | PASS | Xvfb on a copy of the disposable Ubuntu profile. Compared the installed VSIX and extracted bundle, opened the panel, verified native CLI trust, selected Uno and ran Build and clean Debug. Blink bytes unchanged. `artifacts/crossos/gui.log` |
| Scripted benchmark | PASS | [20/20 cases](BENCHMARK.md), each title matched once. No live latency or hardware measurement. `artifacts/results.json` |
| CI inputs | PASS | Local YAML parse, matrix and Bash syntax. Checked four pinned SHA-256 values against Arduino's release list. Matched downloaded Windows x64 and macOS ARM64 digests and executable member names. `artifacts/crossos/{workflow,pins}.log` |

**NOT_RUN** for native Windows and macOS execution, hosted CI, fresh manual GUI acceptance, live Command Code requests, latency and 401/429 responses, ESP32 GUI, physical devices, uploads and serial monitoring. The Linux-only timing helper is **UNSUPPORTED** on Windows and macOS. Formal release remains **BLOCKED**. Follow [native acceptance](COMPATIBILITY.md#native-acceptance) to close the OS gaps.

To reproduce the full Linux gate with the prepared local tools, first preserve any previous package and checksum. The DHT profile is only used by the opt-in legacy tests.

```sh
unset CP_LOCAL
export CP_CLI="$PWD/artifacts/arduino-cli" CP_PROFILE="$PWD/artifacts/profile"
export CP_DHT_PROFILE="$PWD/artifacts/home/.arduinoIDE/globalStorage/local-preview.circuitpilot/isolated"
export CP_ESP=1 CP_SIM="$PWD/artifacts/bin/simavr"
sh scripts/gate.sh crossos
npm run benchmark
node scripts/inspect.mjs --check
(cd artifacts && sha256sum -c circuitpilot.vsix.sha256)
```

### Live portability preview

On 2026-12-19 the public download matched the 160,583-byte [evaluation archive](RELEASE.md#earlier-portability-preview). PASS for all ten HTTP responses, byte comparisons, both download buttons, video playback, seek and resume, 320/390/1440 px layouts and 390 px without JavaScript. See `artifacts/website/crossos/live.log` and `artifacts/website/crossos/live/`. These are website checks. Native extension acceptance on Windows and macOS remains NOT_RUN.

## Pasted Arduino IDE errors

2026-12-19 · Ubuntu 24.04.5 x86_64 · [public evaluation archive](RELEASE.md#local-evaluation-build).

- **PASS** for 50 focused tests across seven files. Offline provider and host fixtures covered normalization, masking, raw and combined length limits, consent scopes, Test connection isolation, decline, approval, stale evidence, cancellation, repeated sketches and no-change outcomes. Debug skips the initial build only for a nonempty paste. Agent and Debug use local diagnostics after an approved edit. Checked history and panel messages for pasted content.
- **PASS** for the four-view webview markup and script in offline Chromium at 391 px in both themes with a simulated host message bridge. Checked initial collapse, paste rejection above 8,000 characters, field routing, Clear and horizontal fit. Screenshots and harness in `artifacts/ide-errors/{dark.png,light.png,check.cjs,panel.log}`.
- **PASS** typecheck, lint, default tests (148 passed, 5 optional skips) and full gate (151 passed, 2 legacy Ollama skips). The real tool checks cover AVR and Nano ESP32 compilation, Uno simavr and the timing helper. The scripted benchmark passed 20/20. VSIX packaging, inspection and checksum passed. Evidence in `artifacts/ide-errors.log`, `artifacts/ide-errors/` and `artifacts/results.json`.
- **PASS** in Ubuntu Arduino IDE 2.3.11 for consent declines, final Verify and three simulated PULSE lines. Approved edits used scripted replies in a separate test copy. See `artifacts/film/`.
- **NOT_RUN** for live Command Code, physical hardware, native Windows/macOS and hosted CI. A passing isolated CLI build cannot confirm resolution in the IDE profile that produced a pasted error.

## Two-minute website demo · 2026-12-19

PASS for the live 162,031-byte preview, both download buttons, all ten public files, MP4 range requests, playback, seek, resume and completion in Chromium. Desktop, mobile, no-JS and responsive checks passed. The supplied MP4 matches production byte for byte. Chromium reports 120 seconds, while GStreamer discovery reports 216.441 seconds. Old WebM and poster returned 404. Evidence in `artifacts/website/marketing/`.

## Uno diagrams and provider selection · local build

2026-12-19 · Ubuntu Arduino IDE 2.3.11 under Xvfb. The packaged extension generated the [sample SVG](media/uno-circuit.svg) from four manual rows in a disposable Blink workspace. The exported bytes matched the preview, the sketch was unchanged, and a duplicate pin cleared the preview and blocked generation. The IDE listed all connectors, switched to Command Code V4.1 Flash and declined a test request. Real loopback Ollama discovery returned zero models. No model installation, remote inference or hardware writes. See `artifacts/circuits/ide.log`, `diagram.png` and `preview.png`.

Automated coverage includes fixture HTTP transport, provider selection, credential clearing, truncated responses, untrusted suggestion parsing, voltage and pin conflicts and exclusive file creation. 56 focused tests passed. Default suite 157 passed, 5 skipped. Full CLI gate 160 passed, 2 legacy skips. Live responses, AI-generated suggestions end to end, physical wiring and native Windows/macOS acceptance NOT_RUN.

## Robustness checks · 2026-12-21

The original 169,261-byte archive passed inspection and SHA-256 verification before changes. The baseline real-tool gate passed 160 tests with two skips. The updated Linux gate passed 204 tests with two legacy skips, including AVR and ESP32 compilation and Uno simulation. Both scripted benchmarks passed 20/20. See [local archive identifiers](RELEASE.md#unpublished-circuit-build).

| Exercise | Evidence and limits |
|---|---|
| Ollama · qwen2.5-coder:1.5b | PASS for connection, Ask, Agent with a compiled Blink edit, cancellation and a diagram from a wiring suggestion. The first suggestion failed validation. The successful run used structured output. |
| OpenRouter · liquid/lfm-3-1.7b:free | PASS for connection, Ask, cancellation and a validated diagram. Live 429 responses occurred on wiring and Agent. A full Blink edit did not pass the exact-change check. A separate single-delay edit passed and compiled. |
| Gemini and Command Code V4 / V4.1 Flash | BLOCKED for authenticated requests because keys were unavailable. Declining consent passed on all five routes. |
| Error paths | Automated fixtures cover 401/403, 429, timeout, network failure, cancellation, key clearing and response filtering. With deliberately invalid test credentials, OpenRouter and both Command Code routes returned 401. Gemini returned 400, which led to a targeted model and key hint verified by a fixture. All cloud provider switches cleared the test credential. The Ollama adapter reported a real connection refusal after service shutdown. A stalled loopback response timed out after 90.003 seconds with one request. Live 403 and induced cloud timeouts or outages NOT_RUN. |
| Panel | PASS for 24 Chromium views across 320 and 391 px, light, dark and forced colors. Zero axe violations. Lighthouse reported 100 accessibility and 100 performance for a standalone initial view. Native screen reader and whole-IDE performance tests NOT_RUN. |

Live checks used synthetic sketches, a scripted host with the extension dispatcher and real provider requests. They do not establish native IDE acceptance. The local Ollama run used a cached model and a temporary runtime. Full Ollama distribution checksum verification was unavailable. No hardware was connected or flashed.

### Opt-in panel regression

Run `node scripts/panel-check.cjs` from the repository root with Playwright, its Chromium browser and axe-core available on the Node module path. To keep the lockfile untouched, point `NODE_PATH` at a separate tools directory containing those modules. The script bundles the extension with a simulated IDE host. It checks keyboard entry order, reduced motion, host messages, sketch reading, diagram generation, stale export prevention, width and axe findings. Screenshots and the standalone HTML go to `artifacts/panel-audit/`. For Lighthouse, serve only a copy of the generated index.html on loopback. Its no-op IDE transport measures initial rendering only.
