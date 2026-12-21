// Opt-in local regression check. Playwright and axe-core are development tools
// installed separately. All panel code and message validation are production.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { build } = require("esbuild");
const { chromium } = require("playwright");
const axe = require("axe-core");
const artifacts = path.resolve("artifacts/panel-audit");
const root = fs.realpathSync("fixtures/Blink");
const file = path.join(root, "Blink.ino");
const source = fs.readFileSync(file, "utf8");
const noop = () => ({ dispose() {} });
let open;
const bridge = {
  fqbn: "arduino:avr:uno",
  sketchPath: root,
  onDidChange: () => noop,
};
const vscode = {
  extensions: {
    getExtension: () => ({
      packageJSON: { version: "0.1.2" },
      activate: async () => bridge,
    }),
  },
  commands: {
    registerCommand(id, handler) {
      if (id === "circuitpilot.open") open = handler;
      return noop();
    },
  },
  languages: { createDiagnosticCollection: noop },
  workspace: { onDidSaveTextDocument: noop, onDidChangeTextDocument: noop },
  window: {
    onDidChangeActiveTextEditor: noop,
    activeTextEditor: {
      document: {
        uri: { scheme: "file" },
        fileName: file,
        version: 1,
        getText: () => source,
      },
    },
  },
  ViewColumn: { Beside: 2 },
};
async function run() {
  fs.mkdirSync(artifacts, { recursive: true });
  const bundle = path.join(artifacts, "panel.cjs");
  await build({
    entryPoints: ["packages/extension/main.ts"],
    platform: "node",
    bundle: true,
    outfile: bundle,
    plugins: [
      {
        name: "host",
        setup(b) {
          b.onResolve({ filter: /^vscode$/ }, () => ({
            path: "vscode",
            namespace: "host",
          }));
          b.onLoad({ filter: /.*/, namespace: "host" }, () => ({
            contents: "module.exports=globalThis.panelHost",
          }));
        },
      },
    ],
  });
  globalThis.panelHost = vscode;
  await require(bundle).activate({
    subscriptions: [],
    globalState: { get() {} },
    globalStorageUri: { fsPath: artifacts },
  });
  const browser = await chromium.launch();
  const issues = [];
  try {
    for (const width of [320, 391])
      for (const theme of ["light", "dark", "high-contrast"]) {
        const p = await browser.newPage({
          offline: true,
          viewport: { width, height: 900 },
          reducedMotion: "reduce",
          forcedColors: theme === "high-contrast" ? "active" : "none",
        });
        p.setDefaultTimeout(4000);
        const errors = [],
          sent = [];
        p.on("console", (m) => {
          if (m.type() === "error") errors.push(m.text().slice(0, 200));
        });
        p.on("pageerror", (e) => errors.push(e.message));
        p.on("request", (r) => {
          if (!r.url().startsWith("data:")) errors.push(r.url());
        });
        let handler,
          dispose,
          loaded = false;
        const webview = {
          onDidReceiveMessage: (f) => (handler = f),
          postMessage(m) {
            if (loaded)
              return p.evaluate((data) => window.postMessage(data, "*"), m);
          },
        };
        vscode.window.createWebviewPanel = () => ({
          webview,
          onDidDispose: (f) => (dispose = f),
        });
        open();
        await p.exposeFunction("dispatch", async (m) => {
          assert(
            ["ready", "read", "generatecircuit", "clear"].includes(m.action),
          );
          sent.push(m.action);
          await handler(m);
        });
        await p.evaluate(() => {
          window.acquireVsCodeApi = () => ({
            postMessage: (m) => window.dispatch(m),
          });
        });
        loaded = true;
        const doc = webview.html;
        if (width === 391 && theme === "light") {
          const html = doc.replace(
            /(<script nonce="[^"]+">)/,
            "$1window.acquireVsCodeApi=()=>({postMessage:()=>{}});",
          );
          fs.writeFileSync(path.join(artifacts, "index.html"), html);
        }
        await p.setContent(
          doc
            .replace("<body>", '<body class="vscode-' + theme + '">')
            .replace(
              ":root {",
              theme === "light"
                ? ":root {"
                : ":root {--vscode-editor-background:#171e26;--vscode-editor-foreground:#eee;",
            ),
        );
        await p.waitForFunction(
          () => document.querySelector("#info").textContent === "Blink.ino",
        );
        await p.evaluate(axe.source);
        await p.keyboard.press("Tab");
        assert.equal(
          await p.evaluate(() => document.activeElement.dataset.action),
          "clear",
        );
        await p.keyboard.press("Tab");
        assert.equal(
          await p.evaluate(() => document.activeElement.dataset.page),
          "assistant",
        );
        assert(
          await p.evaluate(
            () => matchMedia("(prefers-reduced-motion: reduce)").matches,
          ),
        );
        for (const view of ["assistant", "builds", "hardware", "runs"]) {
          await p.click('[data-page="' + view + '"]');
          assert(await p.isVisible("#" + view));
          if (view === "assistant") {
            assert(
              await p.evaluate(() =>
                Array.from(document.querySelectorAll(".composer button")).every(
                  (b) => b.scrollWidth <= b.clientWidth && b.offsetHeight < 45,
                ),
              ),
            );
            await p.click('[data-action="read"]');
            await p.waitForFunction(() =>
              document.querySelector("#output").textContent.includes("PULSE"),
            );
            await p.click("#ide-errors summary");
          }
          if (view === "hardware") {
            await p.click("#hardware summary");
            await p.selectOption("[name=parta]", "DHT11");
            await p.fill("[name=pina]", "2");
            await p.click('[data-action="generatecircuit"]');
            await p.waitForFunction(
              () => document.querySelector("#diagram").naturalWidth > 0,
            );
            assert(await p.isEnabled('[data-action="exportimage"]'));
          }
          const label = [width, theme, view].join("-");
          const result = await p.evaluate(async () => {
            const audit = await window.axe.run(document, {
              resultTypes: ["violations"],
            });
            return audit.violations.map((v) => [
              v.id,
              v.nodes.map((n) => [n.target, n.failureSummary]),
            ]);
          });
          if (result.length) issues.push({ label, result });
          if (
            !(await p.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ))
          )
            issues.push({ label, overflow: true });
          await p.evaluate(() => window.scrollTo(0, 0));
          await p.screenshot({
            path: path.join(artifacts, label + ".png"),
            fullPage: true,
          });
          if (view === "hardware") {
            await p.fill("[name=pina]", "3");
            assert(await p.isDisabled('[data-action="exportimage"]'));
            assert(await p.isHidden("#diagram"));
          }
        }
        assert.deepEqual(sent, ["ready", "read", "generatecircuit"]);
        assert.deepEqual(errors, []);
        dispose();
        await p.close();
        console.log(width, theme, "bridge and focus PASS");
      }
  } finally {
    await browser.close();
  }
  fs.writeFileSync(
    path.join(artifacts, "issues.json"),
    JSON.stringify(issues, null, 2),
  );
  assert.equal(issues.length, 0, "See artifacts/panel-audit/issues.json");
  console.log("PASS 24 panel views, axe and layout");
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
