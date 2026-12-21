# CircuitPilot development preview

Independent Arduino IDE 2.3.11 extension for local evaluation. Use a disposable profile and a saved, single-file sketch such as Blink/Blink.ino. Back it up before editing.

## Install and remove

Close the IDE. Confirm its user plugin directory from the startup log. On the tested Ubuntu profile this was ~/.arduinoIDE/plugins. Windows and macOS IDE acceptance is NOT_RUN. On those systems confirm the native directory and cache paths in the log before copying anything. Verify the VSIX byte count and SHA-256 for your specific build, copy it into that plugin directory, restart and run CircuitPilot: Open from the command palette. To remove it, close the IDE and move only the copied VSIX and matching deployedPlugins/circuitpilot cache aside.

## Try a local build

Select a board in the IDE. Open Assistant and expand Setup. Select a trusted Arduino CLI 1.6.0 executable (arduino-cli.exe on Windows). Check its path and SHA-256 before approving it. Use the isolated profile and Arduino AVR Boards 1.8.6 for Uno. Build compiles locally without a connected board. Without pasted errors, Debug compiles first and only requests model repair after a compiler failure and your approval. Inspect every proposed edit before saving. Hardware shows static checks and History shows recent runs. No upload or serial monitor.

Simulation is optional. Supply a compatible external simavr (simavr.exe on Windows) for Uno serial output. The uno-cycles timing probe requires Linux x86_64. No simulator is bundled.

## Bring an error from Arduino IDE

Expand Arduino IDE errors in Assistant and paste up to 8,000 characters from Output. Ask explains the error without editing. Debug starts from the paste and skips its first compile. Agent uses the paste alongside your task. The text stays in the field until you remove it, use Clear or close the panel. Collapsing the field keeps it included.

Remove sensitive data before confirming Send. Recognized secrets are masked. The first request treats the paste as untrusted context. After each approved edit, CircuitPilot saves and builds locally. Further repairs use local diagnostics. Verify again in Arduino IDE because its board package or libraries may differ.

## Generate a wiring diagram

Open a saved single-file Uno R3 sketch and choose Hardware. Enter up to four signal rows manually for offline use. Optionally use Suggest wiring with a request and the filtered sketch after consent. Review the replacement rows carefully. Check Wiring runs static checks. Generate Circuit renders a logical pin diagram locally. Export Image creates a new time-stamped SVG beside the sketch after approval. Save and regenerate after changes.

Supported templates cover an external LED with a 330 Ω series resistor, bare four-pin DHT11 with a 10 kΩ pull-up, and the 5 V compatible Adafruit BME280 breakout (SDA on 18/A4 and SCL on 19/A5). Do not substitute a bare BME280. Each left-hand group represents the same Uno. Verify component variants, pin order, supply, common ground, polarity and resistor ratings with power off. Static checks cannot verify physical connections or all C++ behavior.

## Model and privacy

In Assistant → Setup → Choose provider, select Command Code (DeepSeek V4 Flash by default or V4.1 Flash), Gemini, OpenRouter or Ollama. Enter a Gemini model ID or OpenRouter vendor/model ID when prompted. Ollama lists models from 127.0.0.1:11434 without a key. Verify that your Ollama server and model run locally. No models are installed automatically. Switching clears the previous key. Test connection sends only a test message after confirmation. Ask, Agent, Debug repairs and wiring suggestions use the selected model without fallback. Enter a session-only key in the native masked prompt. Review what will be shared before approving any request. Filtering can miss secrets. Port addresses and device names stay local. Treat every patch as untrusted.

## Reliability and cleanup

The extension remembers the selected provider and model for each sketch. Switching sketches or providers clears the session key. Review the destination at each Send prompt. If a provider rate limits a request, wait for the suggested interval before retrying manually. Model requests time out after 90 seconds. Suggest wiring asks before replacing populated rows.

For slower builds, launch the IDE with `CP_CLI_TIMEOUT_MS` set to an integer from 1000 through 900000. The default is 180000 per CLI operation. A busy profile reports the recorded start time and local PID when available. Check for running child processes before clearing a stale lock.

Use Clean old builds to review eligible legacy compiler outputs older than 24 hours. Deletion requires confirmation. Recent jobs, managed builds, unfamiliar layouts and linked files are skipped. This action leaves installed cores, libraries and sketches in place.
