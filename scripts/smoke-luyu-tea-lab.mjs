import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";

const origin = "http://127.0.0.1:8796";
const server = spawn("python3", ["-m", "http.server", "8796", "--bind", "127.0.0.1", "--directory", "docs"], { stdio: "ignore" });
let browser;
try {
  for (let i = 0; i < 50; i++) {
    if (server.exitCode !== null) throw Error("Static server exited");
    if (await fetch(origin).then(r => r.ok).catch(() => false)) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  await mkdir("screenshots", { recursive: true });
  browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN || "/usr/bin/google-chrome",
    args: ["--enable-unsafe-swiftshader", "--disable-dev-shm-usage"]
  });
  for (const [device, width, height] of [["desktop", 1280, 800], ["touch", 844, 390]]) {
    const touch = device === "touch";
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("response", r => {
      if (r.status() >= 400 && !r.url().endsWith("favicon.ico")) errors.push(r.status() + " " + r.url());
    });
    const press = selector => touch ? page.tap(selector) : page.click(selector);
    const res = await page.goto(origin + "/luyu-tea-lab/");
    assert.equal(res.status(), 200);
    assert.match(await page.title(), /陆羽 · 茶境 v4\.6/);
    await page.locator("#canvas-wrap canvas").waitFor();
    await press("#mode-ink");
    await page.locator("body.ink-mode").waitFor();
    await press("[data-amb=winter]");
    await page.locator("[data-amb=winter].active").waitFor();
    await page.screenshot({ path: "screenshots/luyu-" + device + ".png" });
    await press("#btn-note");
    await page.locator("#note-overlay.open").waitFor();
    assert.match(await page.locator("#note-meta").textContent(), /冬寒/);
    await press("#note-close");
    await page.locator("#note-overlay.open").waitFor({ state: "detached" });
    await page.setViewportSize({ width: height, height: width });
    await page.reload();
    await page.locator("#canvas-wrap canvas").waitFor();
    assert.deepEqual(errors, []);
    console.log(device + " tea table loaded, switched mode and season, opened notes and reloaded.");
    await page.close();
  }
} finally {
  server.kill();
  await browser?.close();
}
