const { chromium } = require("playwright");
const assert = require("node:assert/strict"),
  fs = require("node:fs");
const live = process.env.CP_LIVE === "1";
const base = live
    ? "https://circuitpilot.vercel.app/"
    : "http://127.0.0.1:4173/",
  dir = "artifacts/website/crossos/" + (live ? "live/" : "local/");
const file = "downloads/circuitpilot-0.1.0-alpha.1.vsix";
const blink = fs
  .readFileSync("fixtures/Blink/Blink.ino", "utf8")
  .replaceAll("\r\n", "\n");
function verifyDownload(bytes) {
  assert.equal(bytes.length, 160583);
  const digest = require("node:crypto")
    .createHash("sha256")
    .update(bytes)
    .digest("hex");
  assert.equal(
    digest,
    "067fad5bc23faf390c6c4c457fd3bfea5f5220c13a8441572114285fd488ccbc",
  );
  assert(bytes.equals(fs.readFileSync("website/" + file)));
  console.log("PASS", bytes.length, digest);
}
(async () => {
  console.log(base);
  fs.mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch();
  try {
    for (const target of [
      "",
      "styles.css",
      "app.js",
      "assets/logo.svg",
      "assets/favicon.svg",
      "assets/traces.svg",
      "assets/og-image.svg",
      "assets/blink.webm",
      "assets/blink.jpg",
      file,
    ]) {
      const r = await fetch(base + target);
      assert.equal(r.status, 200);
      const bytes = Buffer.from(await r.arrayBuffer());
      assert(
        bytes.equals(fs.readFileSync("website/" + (target || "index.html"))),
        target || "index.html",
      );
      if (target === file) verifyDownload(bytes);
      console.log(200, target || "/", bytes.length);
    }
    const range = await fetch(base + "assets/blink.webm", {
      headers: { Range: "bytes=1024-2047" },
    });
    assert.equal(range.status, 206);
    assert(
      Buffer.from(await range.arrayBuffer()).equals(
        fs.readFileSync("website/assets/blink.webm").subarray(1024, 2048),
      ),
    );
    console.log("PASS video byte range");
    for (let [width, height, js = true] of [
      [1440, 900],
      [390, 844],
      [320, 740],
      [390, 844, false],
    ]) {
      console.log("Checking", width, height, "JS", js);
      const errors = [];
      const page = await browser.newPage({
        viewport: { width, height },
        javaScriptEnabled: js,
        permissions: ["clipboard-write", "clipboard-read"],
        reducedMotion: "reduce",
      });
      page.setDefaultTimeout(live ? 45000 : 5000);
      page.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text());
      });
      page.on("pageerror", (e) => errors.push(e.message));
      await page.route("**/*", (r) => {
        if (!r.request().url().startsWith(base)) {
          errors.push(r.request().url());
          return r.abort();
        }
        return r.continue();
      });
      await page.goto(base);
      const fit = async () =>
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          "overflow " + width,
        );
      await fit();
      const inViewport = async (selector) => {
        const rect = await page.locator(selector).boundingBox();
        const header = await page.locator("header").boundingBox();
        assert(
          rect &&
            rect.y >= header.y + header.height - 1 &&
            rect.y + rect.height <= page.viewportSize().height + 1,
          selector + " offscreen at " + width + "px " + JSON.stringify(rect),
        );
      };
      // Poll from Node so the check also works when page scripts are disabled.
      async function waitForVideo(test) {
        for (let i = 0; i < (live ? 500 : 100); i++) {
          if (await page.evaluate(test)) return;
          await new Promise((resolve) => setTimeout(resolve, 80));
        }
        throw Error("Video condition timed out: " + test);
      }
      for (const id of ["whats-new", "modes", "tour", "download"])
        assert(await page.isVisible("#" + id));
      await page.click("figure summary");
      assert(await page.isVisible("figure details[open] p"));
      await page.click("figure summary");
      const video = page.locator("#blink-video");
      // Playback promises may stay pending while the network stalls. Check progress
      // with the bounded poll above, including in a script-disabled context.
      const play = () =>
        video.evaluate((player) => {
          if (!player.paused) throw Error("Unexpected autoplay");
          void player.play();
        });
      await play();
      await waitForVideo(
        () => document.querySelector("video").currentTime > 0.2,
      );
      await video.evaluate((player) => {
        player.pause();
        if (Math.abs(player.duration - 30) > 0.1) throw Error("Wrong duration");
        player.currentTime = 15;
      });
      await waitForVideo(() => {
        const v = document.querySelector("video");
        return (
          v.readyState >= 2 && !v.seeking && Math.abs(v.currentTime - 15) < 0.2
        );
      });
      console.log("PASS playback and seek");
      await video.scrollIntoViewIfNeeded();
      await fit();
      if (js) {
        await page.screenshot({ path: dir + width + "-video.png" });
        await page.reload();
        await waitForVideo(() => {
          const v = document.querySelector("video");
          return (
            v.readyState >= 2 &&
            v.paused &&
            !v.seeking &&
            Math.abs(v.currentTime - 15) < 0.2
          );
        });
        await play();
        await waitForVideo(
          () => document.querySelector("video").currentTime > 15.2,
        );
        await video.evaluate((player) => player.pause());
        console.log(
          "PASS decoded frame at restored position and resumed playback",
        );
      }
      await video.evaluate((player) => {
        player.currentTime = 29.6;
      });
      await waitForVideo(() => {
        const v = document.querySelector("video");
        return (
          v.readyState >= 2 &&
          !v.seeking &&
          Math.abs(v.currentTime - 29.6) < 0.2
        );
      });
      await play();
      await waitForVideo(() => document.querySelector("video").ended);
      if (js)
        assert.equal(
          await page.evaluate(() =>
            sessionStorage.getItem("cp-blink-debug-position"),
          ),
          null,
        );
      console.log("PASS video end");
      await page.goto(base);
      assert.equal(await page.locator("#platforms article").count(), 3);
      assert.equal(await page.locator("#platforms small").allTextContents().then(rows=>rows.filter(t=>t==="Native tests pending").length), 2);
      const snap = (name) => page.screenshot({ path: dir + name + ".png" });
      if (js) {
        await snap(width);
        assert.equal(
          await page.evaluate(() => document.getAnimations().length),
          0,
        );
        if (width < 1000) {
          await page.click("#menu");
          await page.waitForSelector("#links.open");
          await page.keyboard.press("Escape");
          assert.equal(
            await page.getAttribute("#menu", "aria-expanded"),
            "false",
          );
          await page.click("#menu");
          await page.click('#links a[href="#tour"]');
          assert(page.url().endsWith("#tour"));
          assert.equal(
            await page.getAttribute("#menu", "aria-expanded"),
            "false",
          );
          await page.goto(base);
        }
        await page.click("#theme");
        await page.reload();
        assert.equal(await page.getAttribute("html", "data-theme"), "light");
        await fit();
        await snap(width + "-light");
        await page.click("#theme");
        await page.click(".actions .outline");
        if (width < 1000) await page.waitForSelector(".scrolled .btn.small");
        assert.deepEqual(await page.locator("#tabs button").allTextContents(), [
          "Ask",
          "Debug",
          "Agent",
          "Ports",
          "Build",
          "Simulate",
          "Guardrails",
        ]);
        for (const step of [1, 3, 4]) {
          await page.click('.cards a[href="#example-' + step + '"]');
          await page.waitForSelector("#tab-" + step + ":focus");
          await inViewport("#example-" + step + " h3");
          assert.equal(
            await page.getAttribute("#tab-" + step, "aria-selected"),
            "true",
          );
        }
        if (width === 390) {
          await page.reload();
          await page.waitForSelector("#tab-4:focus");
          await inViewport("#example-4 h3");
        }
        for (let i = 0; i < 7; i++) {
          await page.click("#tab-" + i);
          assert(await page.isVisible("#example-" + i));
          await fit();
          if ([1, 3, 4].includes(i)) {
            await page.click("#example-" + i + " summary");
            assert(await page.isVisible("#example-" + i + " details[open] p"));
            await fit();
          }
          if (i === 2) {
            assert.deepEqual(
              await page.locator(".diff s").allTextContents(),
              Array(2).fill("− delay(500);"),
            );
            assert.deepEqual(
              await page.locator(".diff ins").allTextContents(),
              Array(2).fill("+ delay(250);"),
            );
            assert.equal(
              await page.locator(".diff span").textContent(),
              blink.split("\n")[8].trim(),
            );
          }
          if (i === 3) {
            await page
              .locator(".tourbox")
              .evaluate((el) => el.scrollIntoView());
            await snap(width + "-tour");
          }
        }
        await page.keyboard.press("ArrowRight");
        assert(await page.isVisible("#example-0"));
        await page.keyboard.press("End");
        assert(await page.isVisible("#example-6"));
        await page.keyboard.press("ArrowLeft");
        assert(await page.isVisible("#example-5"));
        await page.keyboard.press("Home");
        assert(await page.isVisible("#example-0"));
        await page.click('#install a[href="#blink-sketch"]');
        await inViewport(".sketch-bar button");
        await page.click(".sketch-bar button");
        await page
          .locator(".sketch-bar")
          .getByText("Copied", { exact: true })
          .waitFor();
        assert.equal(
          await page.evaluate(() => navigator.clipboard.readText()),
          blink,
        );
        await page.click('header a[href="#download"]');
        await page.waitForSelector(
          'header a[href="#download"][aria-current="location"]',
        );
        assert.equal(await page.locator("header [aria-current]").count(), 1);
        if (width === 390) {
          await page.click("#menu");
          await page.setViewportSize({ width: 1100, height });
          await page.waitForSelector('#menu[aria-expanded="false"]', {
            state: "attached",
          });
          await page.setViewportSize({ width: 844, height: 390 });
          await page.click("#menu");
          await page.click('#links a[href="#install"]');
          await page.locator(".guide .textlink").focus();
          await inViewport(".guide .textlink");
          await page.setViewportSize({ width, height });
          assert.equal(await page.isVisible("#links"), false);
        }
        const copies = page.locator(".copy");
        assert.equal(await copies.count(), 7);
        for (const block of await copies.all()) {
          await block.locator("button").click();
          await block.getByText("Copied", { exact: true }).waitFor();
          assert.equal(
            await page.evaluate(() => navigator.clipboard.readText()),
            await block.locator("code").textContent(),
          );
          await fit();
        }
      } else {
        assert.equal(
          await page.locator(".examples article:visible").count(),
          7,
        );
        await page.click('.cards a[href="#example-4"]');
        await inViewport("#example-4 h3");
        await page.click('#install a[href="#blink-sketch"]');
        await inViewport("#blink-sketch .file");
        assert.equal(
          await page.locator("#blink-sketch pre").innerText(),
          blink.trimEnd(),
        );
        await page.click('#links a[href="#faq"]');
      }
      for (const s of await page.locator("#faq summary").all()) {
        await s.click();
        await fit();
      }
      assert.equal(await page.locator("#faq details[open]").count(), 15);
      assert.equal(await page.locator("a[download]").count(), 2);
      for (const link of await page.locator("a[download]").all()) {
        const [d] = await Promise.all([
          page.waitForEvent("download"),
          link.click(),
        ]);
        assert.equal(d.suggestedFilename(), file.split("/")[1]);
        verifyDownload(fs.readFileSync(await d.path()));
      }
      assert.deepEqual(errors, []);
      console.log("PASS", width, height, "js", js);
      await page.close();
    }
    const p = await browser.newPage();
    await p.goto(base);
    for (let width of [
      320, 359, 360, 375, 390, 412, 520, 521, 600, 601, 740, 760, 761, 880, 999,
      1000, 1001, 1051, 1150, 1151, 1280, 1440,
    ]) {
      await p.setViewportSize({ width, height: 900 });
      const bad = await p.evaluate(() =>
        [
          ...document.querySelectorAll(
            "body, .editor, .ide, .bar, .examples, .box, .cards, .copy, .pilot, .pipeline, .mini, .sketch-bar, .views",
          ),
        ]
          .filter(
            (el) =>
              el.scrollWidth > el.clientWidth + 1 ||
              (el.scrollHeight > el.clientHeight + 1 && el.matches(".ide")),
          )
          .map((el) => [
            el.className,
            el.scrollWidth,
            el.clientWidth,
            el.scrollHeight,
            el.clientHeight,
          ]),
      );
      assert.deepEqual(bad, [], "Overflow at " + width);
    }
    await p.emulateMedia({ reducedMotion: "reduce" });
    await p.screenshot({ path: dir + "full.png", fullPage: true });
    console.log("PASS responsive sweep");
  } finally {
    await browser.close();
  }
})();
