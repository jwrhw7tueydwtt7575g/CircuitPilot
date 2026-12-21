import { slots } from "./circuit";
import { MAX_IDE_ERRORS } from "./ideErrors";
import { panelStyle } from "./panelStyle";
import { panelScript } from "./panelScript";
import { z } from "zod";
import { randomBytes } from "node:crypto";
export const message = z.strictObject({
  action: z.enum([
    "ready",
    "ask",
    "setapikey",
    "forgetkey",
    "testconnection",
    "previewcomment",
    "apply",
    "undo",
    "agent",
    "debug",
    "read",
    "stop",
    "clear",
    "choosecli",
    "scan",
    "install",
    "dependencies",
    "build",
    "cleanbuilds",
    "simulate",
    "checkwiring",
    "generatecircuit",
    "exportimage",
    "suggestwiring",
    "connector",
    "sources",
    "history",
    "recheck",
    "export",
  ]),
  fields: z
    .record(z.string().regex(/^[a-z]+$/), z.string().max(64000))
    .refine(
      (x) =>
        Object.keys(x).length <= 30 &&
        !["provider", "base", "model", "key"].some((k) => Object.hasOwn(x, k)),
    ),
});
export const update = z.strictObject({
  id: z.enum([
    "connection",
    "connector",
    "diagram",
    "suggestion",
    "info",
    "board",
    "port",
    "cli",
    "key",
    "pending",
    "undo",
    "notice",
    "error",
    "details",
    "plan",
    "devices",
    "activity",
    "diff",
    "output",
    "progress",
  ]),
  value: z.string().max(250000),
});
const icons = {
  logo: "M4 8h7l4-4h5M4 16h5l4-4h7M12 20l4-4h4M4 4h3M4 12h3 M20 4a1 1 0 1 0 0 .1M20 12a1 1 0 1 0 0 .1M20 16a1 1 0 1 0 0 .1",
  file: "M6 3h8l5 5v13H6zM14 3v6h5M9 13h7m-7 4h4",
  chip: "M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3",
  plug: "M8 3v5m8-5v5M5 8h14v3a7 7 0 0 1-14 0zM12 18v4",
  chat: "M20 14a4 4 0 0 1-4 4H9l-5 3V7a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4zM8 9h8m-8 4h5",
  terminal: "M3 5h18v14H3zM7 9l3 3-3 3m6 0h4",
  clock: "M3 12a9 9 0 1 0 2-5M3 3v5h5M12 7v5l3 2",
  spark:
    "M11 4l2.4 6.5L20 13l-6.6 2.4L11 22l-2.4-6.6L2 13l6.6-2.5zM19 2v5m-2.5-2.5h5",
  send: "M4 12h15m-6-6 6 6-6 6",
  clear: "M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
  stop: "M6 6h12v12H6z",
  code: "M8 7l-5 5 5 5m8-10 5 5-5 5m-3-13-3 16",
  undo: "M4 11l6-6m-6 6 6 6M4 11h10a6 6 0 0 1 6 6v2",
};
function icon(name: keyof typeof icons) {
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' +
    icons[name] +
    '"/></svg>'
  );
}
const pages = [
  ["assistant", "Assistant", "chat"],
  ["builds", "Build", "terminal"],
  ["hardware", "Hardware", "chip"],
  ["runs", "History", "clock"],
] as const;
export function html() {
  const n = randomBytes(20).toString("hex");
  return `<!doctype html><html lang="en"><head><title>CircuitPilot</title><meta name="viewport" content="width=device-width, initial-scale=1"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'nonce-${n}'; script-src 'nonce-${n}'"><style nonce="${n}">${panelStyle}</style></head>
<body><main>
<header><div class="brand">${icon("logo")}CircuitPilot</div><span class="status" role="status" id="progress">Idle</span><button class="quiet" data-action="clear" title="Clear results, pasted errors and pending comment">${icon("clear")}Clear</button><button id="stop" data-action="stop" hidden>${icon("stop")}Stop</button></header>
<div class="meta"><span>${icon("file")}<b id="info">Select a sketch</b></span><span>${icon("chip")}<b id="board">No board selected</b></span><span>${icon("plug")}<b id="port">No port</b></span></div>
<nav aria-label="CircuitPilot tools">${pages.map(([id, title, i]) => '<button data-page="' + id + '" aria-controls="' + id + '" aria-pressed="' + (id === "assistant") + '">' + icon(i) + title + "</button>").join("")}</nav>
<section id="assistant" class="page">
<h1>What would you like to build?</h1>
<div class="composer"><textarea name="task" aria-label="Task" placeholder="Ask about your sketch or describe a change…" maxlength="32000" spellcheck="false"></textarea>
<div class="actions"><span class="identity" id="identity">${icon("spark")}DeepSeek V4 Flash</span>
<button data-action="ask" title="Ask a question without editing · Ctrl + Enter">Ask${icon("send")}</button>
<button data-action="debug" title="Repair pasted compiler errors or compile the saved sketch first">Debug</button>
<button class="primary" data-action="agent" title="Review changes before saving and building">${icon("spark")}Agent</button></div></div>
<p class="hint">Ask for advice. Debug starts with pasted errors or compiles first. Agent proposes changes and compiles.</p>
<details class="box" id="ide-errors"><summary>Arduino IDE errors<span id="paste-state">optional</span></summary>
<textarea name="ideerrors" aria-label="Arduino IDE errors" aria-describedby="error-hint" maxlength="${MAX_IDE_ERRORS}" autocomplete="off" spellcheck="false" placeholder="Paste compiler errors copied from Arduino IDE’s Output panel…"></textarea>
<p class="hint" id="error-hint">Use with Ask, Debug or Agent. Up to ${MAX_IDE_ERRORS} characters. We treat this text as untrusted, mask recognized secrets and send it only with your approval. Check for sensitive data first. Clear removes the paste.</p>
</details>
<label class="portCheck"><input type="checkbox" name="scanports" value="yes">Check ports on the next Agent or Debug run</label>
<div class="tools"><button class="quiet" data-action="read">${icon("code")}Read</button><button class="quiet" data-action="previewcomment">Preview comment</button><button class="quiet" data-action="undo" hidden>${icon("undo")}Undo</button></div>
</section>
<section id="builds" class="page" hidden>
<h1>Build and simulate</h1><p class="hint">Compile a saved, single-file sketch. A USB port is optional.</p>
<div class="actions"><button class="primary" data-action="build">${icon("terminal")}Build</button><button data-action="simulate">Simulate</button><button data-action="cleanbuilds">Clean old builds</button></div>
<div class="box"><div class="row"><div><b>Boards and libraries</b><span class="sub">Scan for devices, review includes or install a pinned package.</span></div>
<div class="actions"><button data-action="scan">Scan</button><button data-action="dependencies">Dependencies</button><button data-action="install">Install</button></div></div></div>
<p class="hint">Optional Uno simulation needs external simavr for three PULSE messages. The uno-cycles timing probe requires Linux x86_64. Upload and serial monitoring are disabled.</p>
</section>
<section id="hardware" class="page" hidden>
<h1>Uno circuit diagram</h1><p class="hint">Uno R3 · A000066 only. Confirm wiring, resistors, voltage and ground with power off.</p>
<details class="box"><summary>Suggest parts with AI</summary>
<label for="circuitprompt">Describe the external parts and pins</label>
<textarea id="circuitprompt" name="circuitprompt" maxlength="4000" placeholder="Bare DHT11 on D2 and an external LED on D9"></textarea>
<p class="hint">Uses the provider in Assistant and your active sketch. Review the suggestion before replacing existing rows. Review before generating.</p>
<button data-action="suggestwiring">Suggest wiring</button></details>
<p class="hint">Manual mode works offline. Use 5 V logic. For the Adafruit BME280 breakout, enter SDA on 18 (A4) and SCL on 19 (A5). Bare BME280 is unsupported.</p>
<table><thead><tr><th>Component</th><th>D pin</th><th>Logic V</th></tr></thead><tbody>
${slots.map((k) => '<tr><td><select aria-label="Component ' + k + '" name="part' + k + '"><option value="">Select part</option><option>LED+resistor</option><option>DHT11</option><option>Adafruit BME280 SDA</option><option>Adafruit BME280 SCL</option><option>BME280-SDA</option><option>BME280-SCL</option></select></td><td><input aria-label="Pin ' + k + '" placeholder="2–19" inputmode="numeric" name="pin' + k + '"></td><td><input aria-label="Voltage ' + k + '" value="5" inputmode="decimal" name="volt' + k + '"></td></tr>').join("")}
</tbody></table>
<div class="actions"><button data-action="checkwiring">Check Wiring</button>
<button class="primary" data-action="generatecircuit">Generate Circuit</button>
<button data-action="exportimage" disabled title="Generate a diagram before saving an SVG">Export Image</button></div>
<img id="diagram" hidden alt="Uno R3 logical wiring diagram. See component and pin list below.">
<pre id="nets" hidden></pre>
<label for="query">Board documentation</label><div class="actions search"><input id="query" name="query" placeholder="Try ADC or I2C"><button data-action="sources">Sources</button></div>
</section>
<section id="runs" class="page" hidden>
<h1>Run history</h1><p class="hint">Review the last 100 events for this sketch. Export copies a summary after confirmation. Recheck rebuilds an unchanged interrupted sketch with the same board and port.</p>
<div class="actions"><button data-action="history">History</button><button data-action="recheck">Recheck</button><button data-action="export">Export</button></div>
</section>
<div id="notice" role="status" hidden><span id="noticeText"></span><button id="resolve" hidden></button></div>
<div id="results">
<section class="result" hidden><h2>Port scan</h2><pre id="devices"></pre></section>
<section class="result" hidden><h2>Plan</h2><pre id="plan"></pre></section>
<section class="result" hidden><h2>Changes</h2><pre id="diff"></pre><div id="review" hidden><button class="primary" data-action="apply">Apply</button></div></section>
<section class="result" hidden><h2>Activity</h2><pre id="activity" aria-live="polite"></pre></section>
<section class="result" hidden><h2 id="outputTitle">Output</h2><pre id="output"></pre><details id="details" hidden><summary>Technical details</summary><pre id="raw"></pre></details></section>
</div>
<details class="box" id="setup" open><summary>Setup<span id="setupCount"></span></summary>
<div class="row" id="keyRow"><span class="dot"></span><div><b id="providerName">Command Code</b><span id="key" class="sub">Set a session key for Ask and Agent.</span></div>
<div class="actions"><button data-action="connector">Choose provider</button><button data-action="setapikey">Set API key</button><button data-action="testconnection">Test connection</button><button data-action="forgetkey" hidden>Forget key</button></div></div>
<div id="connection" role="status"></div>
<div class="row" id="boardRow"><span class="dot"></span><div><b>Target board</b><span id="boardHelp" class="sub">Use Select Board in the Arduino IDE toolbar.</span></div></div>
<div class="row" id="cliRow"><span class="dot"></span><div><b>Arduino CLI</b><span id="cli" class="sub">Choose the executable for Agent and Build.</span></div><button data-action="choosecli">Choose CLI</button></div>
</details>
<p class="hint" id="privacy">Switching models clears the session key. Ollama uses loopback. Verify that your model runs locally. You confirm before sharing code.</p>
</main><script nonce="${n}">${panelScript}</script></body></html>`;
}
