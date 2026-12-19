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

## Model and privacy

Only Command Code is supported. Test connection, Ask, Agent and approved Debug repairs use deepseek/deepseek-v4-flash at api.commandcode.ai. Enter a session-only key in the native masked prompt. Review what will be shared before approving any request. Filtering can miss secrets. Port addresses and device names stay local. Treat every patch as untrusted.
