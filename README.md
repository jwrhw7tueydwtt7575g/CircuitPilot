# CircuitPilot

[![CircuitPilot · The Arduino IDE copilot that shows its work. In two seconds, the original Blink sketch emits two UART messages and the edited sketch emits four.](docs/media/circuitpilot.svg)](https://circuitpilot.vercel.app/#how-it-works)

<p align="center">
  <a href="docs/RELEASE.md"><img src="docs/media/preview.svg" alt="Preview 0.1.0-alpha.1"></a>
  <a href="docs/COMPATIBILITY.md"><img src="docs/media/ide.svg" alt="Arduino IDE 2.3.11"></a>
  <a href="docs/COMPATIBILITY.md"><img src="docs/media/cli.svg" alt="Arduino CLI 1.6.0"></a>
  <a href="docs/TEST_REPORT.md#pasted-arduino-ide-errors"><img src="docs/media/gate.svg" alt="Public archive gate, 151 tests passed"></a>
</p>

<p align="center">
  <strong><a href="https://circuitpilot.vercel.app/downloads/circuitpilot-0.1.0-alpha.1.vsix">Download the VSIX</a></strong> ·
  <a href="https://circuitpilot.vercel.app/#how-it-works">Watch the two-minute Arduino IDE walkthrough</a> ·
  <a href="https://circuitpilot.vercel.app/#tour">Explore the tour</a> ·
  <a href="https://circuitpilot.vercel.app/">Website</a>
</p>

CircuitPilot opens beside your sketch in Arduino IDE. Ask what the code does, review a proposed edit line by line, then compile it with Arduino CLI. For Uno Blink, you can check the resulting firmware against a simulated serial timing requirement before touching a board.

**Start locally.** Reading, comment previews, compilation and simulation work without a model key. Without pasted errors, Debug compiles locally first. A clean build finishes without contacting a model. Ask, Agent and optional compiler repairs use the selected model after confirmation. The website download still uses Command Code only. The extension has no upload, flashing or serial monitor command.

[Install](#install-on-linux-windows-and-macos) · [Try Blink](#try-blink) · [Features](#choose-an-action) · [Privacy](#model-and-privacy) · [Evidence](#what-was-tested) · [Development](#build-from-source) · [Troubleshooting](#troubleshooting)

## Try Blink

**Can a sketch compile successfully and still blink at the wrong rate?** In the Blink fixture below, the loop prints `PULSE` once and waits twice. Changing both delays changes the interval between messages.

| Sketch | Both delays | Compile | Time between messages | Timing check |
| --- | ---: | --- | ---: | --- |
| Original | 500 ms each | PASS | ≈ 1,000 ms | PASS |
| Edited | 250 ms each | PASS | ≈ 500 ms | FAIL |

The timing probe expects **1,000 ± 25 ms** at 16 MHz. The edited case is an intentional negative test from an earlier IDE run. [See the recorded runs](docs/TEST_REPORT.md).

1. Open a disposable copy of `Blink/Blink.ino`. Use the example below, which prints at 9600 baud. The ordinary LED-only Blink example lacks the required messages.
2. Run **CircuitPilot: Open** from the command palette. Use the Assistant setup checklist for your key, board and CLI. Explore Build, Hardware and History alongside Assistant. Select **Read**, then try **Preview comment → Apply → Undo**. Save the original.
3. After [setting up the CLI](#install-on-ubuntu), run **Debug** on the saved sketch, then select **Build**. With a trusted external `simavr`, check for three complete `PULSE` lines. Use `uno-cycles` to check the spacing.
4. Optionally ask **“Why is there one second between messages?”** Then give Agent the task **“Change both Blink delays to 250 ms. Keep the serial output unchanged.”**
5. Review both changes before **Apply and build**. Run the timing check again. Use **Undo**, save and rebuild to restore the original behavior.

<details>
<summary>Copy the complete Blink sketch</summary>

Save this as `Blink/Blink.ino` in its own sketch folder.

```cpp
void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(9600);
}
void loop() {
  digitalWrite(LED_BUILTIN, HIGH);
  Serial.println("PULSE");
  delay(500);
  digitalWrite(LED_BUILTIN, LOW);
  delay(500);
}
```

</details>

<a id="install-on-ubuntu"></a>

## Install on Linux, Windows and macOS

Tested on **Ubuntu 24.04.5 x64** with **Arduino IDE 2.3.11**. Use a disposable profile and a non-sensitive sketch. The CLI, cores, simulators and model are separate from the extension.

**Windows and macOS IDE acceptance is NOT_RUN.** The [public preview](docs/RELEASE.md#local-evaluation-build) includes the portability changes. Follow the [native test checklist](docs/COMPATIBILITY.md#native-acceptance) before relying on either platform. Use a saved main sketch such as `Blink/Blink.ino` with no other build inputs. LF and CRLF are supported.

### 1. Verify the preview

[Download CircuitPilot 0.1.0-alpha.1](https://circuitpilot.vercel.app/downloads/circuitpilot-0.1.0-alpha.1.vsix) · **162,031 bytes** · publisher ID `local-preview`. On Linux run this in the download directory and stop unless it reports `OK`.

```sh
echo "5e3968d07a6075c13b22b7e9b8e86019b908970033dd055d18b7d487feeb8de9  circuitpilot-0.1.0-alpha.1.vsix" | sha256sum -c -
```

On macOS use `shasum -a 256 circuitpilot-0.1.0-alpha.1.vsix`. On Windows use PowerShell `Get-FileHash .\circuitpilot-0.1.0-alpha.1.vsix -Algorithm SHA256`. Check the full digest above and the byte count for this public download. Version labels are shared across builds.

### 2. Install and open the panel

Start the IDE once and confirm its plugin directory in the startup log. Close all IDE windows. If updating, follow the [rollback instructions](#update-or-remove) first. For the tested Linux directory, run:

```sh
mkdir -p ~/.arduinoIDE/plugins
cp -i circuitpilot-0.1.0-alpha.1.vsix ~/.arduinoIDE/plugins/circuitpilot.vsix
```

For Windows and macOS, use the native file manager to copy the verified archive as `circuitpilot.vsix` into the user plugin directory confirmed in that IDE's startup log. Stop if the log does not identify it. Never replace bundled plugins.

Restart the IDE, open your sketch and open the command palette (**Ctrl+Shift+P** on Ubuntu). Run **CircuitPilot: Hello World**, then **CircuitPilot: Open**. If either command is missing, check the loader log before continuing.

### 3. Choose the toolchain

- **Choose CLI** → select a trusted `arduino-cli` 1.6.0 (`arduino-cli.exe` on Windows) → compare its absolute path and SHA-256 against an independent trusted copy → **Trust**. Repeat after replacing the executable.
- Select **Arduino Uno** in the IDE. In **Build**, approve installation of `arduino:avr@1.8.6`. The isolated CLI profile may download indexes and built-in tools. **Scan** lists local ports and is optional.
- For DHT sketches, approve **Adafruit Unified Sensor 1.1.15** first, then **DHT sensor library 1.4.6**. Blink needs neither library.
- Simulation is optional. Verify the external `simavr` (`simavr.exe` on Windows) and digest. The timing helper requires Linux x86_64. See the [simulator setup and test procedure](docs/TEST_REPORT.md#reproduction).

## Choose an action

**Arduino IDE errors.** In the [public preview](docs/RELEASE.md#local-evaluation-build), open **Assistant → Arduino IDE errors** and paste up to 8,000 characters from Output. Review paths and secrets before choosing **Send**. Recognized secrets are masked. **Clear** removes the paste. Collapsing the field keeps it included.

- **Ask** explains the error without editing. The task, pasted errors, sketch and prompt instructions must fit within 32,000 characters.
- **Debug** uses the paste for its first repair request and skips the initial compile. Leave it empty to compile first and finish locally on a clean build.
- **Agent** still requires a task and includes the errors in its first plan. Both editing modes require a saved single-file sketch, board, trusted CLI and approval for each change. After an edit, repairs use local compiler output. Recheck in Arduino IDE because its toolchain and libraries may differ.

| Action | What happens | What you control |
| --- | --- | --- |
| Read / Ask | Inspect the active sketch locally or request a concise read-only explanation without a board or CLI. | Confirm before sending filtered source and your question. |
| Preview comment | Review a small editor edit. | Apply explicitly. Undo requires the same unchanged edit and context. |
| Debug | Start with pasted errors if supplied. Otherwise compile locally and offer repair only for compiler errors. Repeated proposals stop. | Approve sharing filtered source and compiler errors for up to five calls. Approve each edit individually. |
| Agent | Review a plan and diff. After approval, the extension saves and compiles. Repairs are bounded to five attempts and six model calls. | Approve each edit. Stop if the plan or scope changes. |
| Build | Compile with real tools, record source and binary SHA-256 digests and retain up to five managed successes per profile. | Check the board and saved source. Preserve older firmware separately. |
| Check wiring | Compare declared parts and sketch pin use against the Uno R3 profile. | Inspect the wiring yourself. A static result cannot establish physical safety. |
| Simulate | Check UART message count or timing against a compiled Blink artifact. | Choose and verify the simulator. Physical behavior remains unverified. |
| History / Recheck / Export | Review up to 100 events per workspace and copy sanitized stages, counts and timestamps. | Recheck only an unchanged saved sketch on the same board and port after interruption. |

**Single-file scope.** Build, Debug and Agent require one saved main `.ino` matching the folder name. Additional `.ino`, `.pde`, C/C++, assembly or header files, `src/` and custom build inputs such as `sketch.yaml` block the operation. Keep multi-file projects intact. Only use a separate copy if it is self-contained.

### Inside Arduino IDE

![Arduino IDE with Blink open beside CircuitPilot. The Hardware tab shows a DHT11 assigned to D13 and a BLOCKED result.](docs/media/uno-wiring.png)

*Ubuntu IDE test capture of the four-view panel.* The DHT11 declaration uses D13, which Blink already drives through `LED_BUILTIN`. The conflict is detected without connecting a board.

| Board | Verified scope |
| --- | --- |
| Uno R3 · A000066 | AVR 1.8.6 compilation, Blink simulation and static checks for conflicting pins, voltage, UART, ADC/PWM, I2C and supported BME280 breakout pins. |
| Nano ESP32 · ABX00083 | Compilation only with an externally provisioned `2.0.18-arduino.5` core. |

Static outcomes are `NO_DETECTED_CONFLICT`, `BLOCKED`, `UNKNOWN` and `UNSUPPORTED`. Physical verification remains `NOT_RUN`.

## Local build checks

See [the robustness report](docs/TEST_REPORT.md#robustness-checks--2026-12-21) for live provider results, failures and panel audits. The [extension guide](packages/extension/README.md#reliability-and-cleanup) covers per-sketch model selection, slow builds and confirmed cleanup. These changes are separate from the public evaluation download.

## Circuit diagrams · local build

The [website preview](#what-was-tested) predates SVGs and provider switching. Build this checkout with `npm run verify` to use both features. Open a saved, single-file Uno R3 sketch and choose **Hardware**.

1. Enter external components, digital pin numbers and logic voltage. This works offline. Alternatively, expand **Suggest parts with AI**, describe the wiring and approve sending the request and filtered sketch. Review the suggested rows and confirm before replacing existing entries. A suggestion cannot export a file.
2. Choose **Check Wiring** or **Generate Circuit**. Generation always checks the active sketch. Only a nonempty configuration with no detected conflict produces a diagram.
3. Choose **Export Image** and confirm the sketch directory. The extension creates a new `CircuitPilot-<timestamp>.svg` with a unique suffix if needed. Save and regenerate after edits.

![Example generated by the packaged extension with an external LED, DHT11 and Adafruit BME280](docs/media/uno-circuit.svg)

The repeated Uno labels refer to one board. The example uses a 330 Ω series resistor for an external LED, a bare [four-pin DHT11](https://learn.adafruit.com/dht/connecting-to-a-dhtxx-sensor) with a 10 kΩ pull-up and a [5 V compatible Adafruit BME280 breakout](https://learn.adafruit.com/adafruit-bme280-humidity-barometric-pressure-temperature-sensor-breakout/arduino-test) with SDA on 18 (A4) and SCL on 19 (A5). A bare BME280 is unsupported. Verify your actual components, polarity, pinout, current limits and common ground with power off. These are logical connections. Static checks do not establish physical safety or simulate the external circuit.

## Model and privacy

In the local build open **Assistant → Setup → Choose provider**. Command Code offers DeepSeek V4 Flash and [V4.1 Flash](https://commandcode.ai/blog/deepseek-v4-1-flash-60-usage-is-now-permanent). For Gemini enter the model ID. For OpenRouter enter the vendor/model ID. Ollama lists installed models on `127.0.0.1:11434` and needs no key. Verify that the chosen model runs locally. Switching clears the previous session key. There is no automatic fallback.

For cloud providers choose **Set API key** in the native masked prompt, then **Test connection**. Review the destination and confirm **Send**. A successful test returns `OK`. Provider charges may apply.

| Setting | Behavior |
| --- | --- |
| Website preview provider | Command Code only · `deepseek/deepseek-v4-flash` |
| Command Code endpoint | `https://api.commandcode.ai/provider/v1/chat/completions` |
| Key lifetime | Panel memory only. **Forget key** or close the panel to clear it. |
| One-run port check | Agent and Debug can scan once with permission. Declining resets the checkbox. Addresses and device names stay local. Only the count and board match can be shared after separate approval. |
| Agent sharing | One consent prompt covers up to six calls, including subsequent source and compiler errors. Each edit still requires approval. |
| Local controls | Scoped paths, symlink checks, restricted CLI arguments, executable trust checks and no telemetry. |

Never put credentials in the task, sketch or logs. Redaction can miss arbitrary literals. Stop cannot retract data already sent. Review [security and data handling](SECURITY.md) before using model features.

## What was tested

Earlier builds share the version label `0.1.0-alpha.1`. Verify the full SHA-256 above before installing.

| Evidence for the 162,031-byte public preview | Status | Scope |
| --- | --- | --- |
| Automated gate | PASS | 151 passed, 2 legacy Ollama cases skipped with real CLI, ESP32 and simulation enabled. Typecheck, lint, build, packaging and inspection passed. |
| Ubuntu IDE 2.3.11 | PASS | Panel, Build and Debug harness on Blink with unchanged source. An earlier panel check at 391 px passed in both themes. |
| Local DHT library checks on the previous preview | PASS | Median fell from 401 ms to 205 ms across seven runs per build in the isolated CLI profile. |
| Live Command Code | NOT_RUN | Request, latency and live 401/429 handling. End-to-end testing passed only on an earlier 147,175-byte archive. |
| Other environments | NOT_RUN | Physical boards, upload, serial, Nano ESP32 GUI, Windows, macOS and hosted CI. |
| Formal release | BLOCKED | License, publisher, repository decisions and wider acceptance remain open. |

The [20/20 benchmark](docs/BENCHMARK.md) uses scripted cases. [Public preview evidence](docs/TEST_REPORT.md#pasted-arduino-ide-errors) · [Compatibility](docs/COMPATIBILITY.md) · [Release notes](docs/RELEASE.md)

## Build from source

These developer commands require a full source workspace with the root `package.json`, lockfile and packages. For the evaluation preview, follow the [installation guide](#install-on-linux-windows-and-macos).

Use Node 24.21.0 and npm 11.19.0. Archive inspection uses a Node ZIP reader and built-in zlib without a system unzip command. Back up any existing local package and checksum before running these commands from the project root.

```sh
npm ci
npm run verify
node scripts/inspect.mjs --write-checksum
node scripts/inspect.mjs --check
npm run benchmark
```

The verification command builds and packages `artifacts/circuitpilot.vsix`. Packaging may change the digest. Keep each archive with its own checksum. The public checksum above applies only to the downloaded preview.

The [OS matrix](docs/COMPATIBILITY.md) explains real CLI checks and host testing. `npm test` scans only `tests/` so disposable copies under `artifacts/` cannot duplicate benchmark cases. The local Linux gate passed 151 tests with two optional legacy cases skipped. See [preview verification](docs/TEST_REPORT.md#pasted-arduino-ide-errors).

[Package guide](packages/README.md) · [Architecture](docs/ARCHITECTURE.md) · [Website guide](website/README.md) · [Changelog](CHANGELOG.md)

## Troubleshooting

| Symptom | Next check |
| --- | --- |
| Board or core missing | Confirm the IDE board selection, CLI trust and isolated profile's core list. Never guess a port. |
| Serial output looks wrong | The fixture uses 9600 baud. Check the USB data cable and close any external monitor you own. CircuitPilot has no monitor command. |
| 401 or 429 | Verify the fixed destination and enter a fresh key for 401. Respect the retry interval for 429. |
| Run interrupted | Inspect saved source and partial installs. Open History. No task, consent or pending edit is replayed automatically. |
| Simulation timing fails | Check both delays, the compiled artifact and the 16 MHz target. Three messages alone do not prove the interval. |

### Update or remove

Close the IDE. Confirm the plugin and extraction paths from the startup log. On Ubuntu move aside only the copied `~/.arduinoIDE/plugins/circuitpilot.vsix` and its matching `~/.arduinoIDE/deployedPlugins/circuitpilot` cache. On Windows or macOS move only the matching archive and cache at their confirmed locations. Install the verified replacement or restore the previous VSIX. Leave both out to uninstall. Restart and check the command palette. Keep sketches, settings and bundled plugins intact.

## Project status

The public download is an evaluation preview. **Formal release is BLOCKED** pending license, publisher, repository and wider acceptance decisions. See [LICENSE](LICENSE), [third-party notices](NOTICE) and [release notes](docs/RELEASE.md).

Independent project. Not affiliated with or endorsed by Arduino.

**Topics** · `arduino-ide` · `arduino-cli` · `arduino-uno` · `embedded-systems` · `typescript` · `simavr` · `uart` · `ai-assistant`
