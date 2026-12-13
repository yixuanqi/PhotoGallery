import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
const port = 8794;
const origin = "http://127.0.0.1:" + port;
const server = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1", "--directory", "docs"], { stdio: "ignore" });
let browser;
async function waitForServer() {
  for (let attempt = 0; attempt < 40; attempt++) {
    try { const response = await fetch(origin); if (response.ok) return; } catch {}
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error("Local static server did not start");
}
async function smokeViewport(viewport, mobile) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  page.on("console", message => { if (message.type() === "error") pageErrors.push(message.text()); });
  // Chromium probes favicon.ico by default; the game is intentionally self-contained and ships no favicon.
  await page.route("**/favicon.ico", route => route.fulfill({ status: 204, body: "" }));
  page.on("response", response => {
    if (response.status() >= 400 && !new URL(response.url()).pathname.endsWith("/favicon.ico")) {
      pageErrors.push("HTTP " + response.status() + " " + response.url());
    }
  });
  await page.goto(origin + "/ashen-bell-vow/", { waitUntil: "domcontentloaded", timeout: 45000 });
  // Each viewport has a fresh browser context. Exercise the first-run UI before the title menu.
  const consent = page.locator("#compliance-consent-modal");
  const checkbox = consent.locator("#consent-checkbox");
  const accept = consent.locator("#btn-consent-accept");
  await consent.waitFor({ state: "visible", timeout: 15000 });
  assert.equal(await checkbox.isChecked(), false, "consent must start unchecked");
  assert.ok(await accept.isDisabled(), "accept must be disabled before checking consent");
  await checkbox.check();
  await accept.click();
  await consent.waitFor({ state: "hidden" });

  // Portrait pauses the intro until the player rotates or chooses the landscape fallback.
  if (mobile && viewport.height > viewport.width) {
    await page.locator("#mobile-rotate-guard #btn-rotate-force").tap();
    await page.locator("body.force-landscape").waitFor({ state: "attached" });
  }
  await page.waitForFunction(() => {
    const canvas = document.getElementById("gameCanvas");
    return canvas && canvas.width >= 320 && canvas.height >= 240;
  }, null, { timeout: 15000 });
  const initial = await page.evaluate(() => {
    const canvas = document.getElementById("gameCanvas");
    return { title: document.title, canvasWidth: canvas.width, canvasHeight: canvas.height,
      titleVisible: !document.getElementById("title-screen").classList.contains("hidden"),
      touchControlsDisplay: getComputedStyle(document.getElementById("touch-controls")).display,
      isMobile: document.body.classList.contains("is-mobile"),
      forceLandscape: document.body.classList.contains("force-landscape"),
      gameRootWidth: document.getElementById("game-root").clientWidth,
      gameRootHeight: document.getElementById("game-root").clientHeight };
  });
  assert.match(initial.title, /灰钟残誓/);
  assert.ok(initial.canvasWidth >= 320 && initial.canvasHeight >= 240, "canvas must initialize");
  assert.equal(initial.titleVisible, true, "title screen must be visible before start");
  if (mobile) {
    assert.equal(initial.isMobile, true, "mobile class must activate on touch devices");
    assert.equal(initial.forceLandscape, viewport.height > viewport.width,
      "portrait touch devices must use virtual landscape; physical landscape must not rotate twice");
    assert.equal(initial.touchControlsDisplay, "none", "touch controls must be hidden before play");
    assert.ok(Math.abs(initial.gameRootWidth - Math.max(viewport.width, viewport.height)) <= 2,
      "game root must occupy landscape width");
    assert.ok(Math.abs(initial.gameRootHeight - Math.min(viewport.width, viewport.height)) <= 2,
      "game root must occupy landscape height");
  }
  // An early click only skips the intro. The HUD is enabled once the scene enters play.
  const start = page.locator("#title-screen.title-revealed #btn-start");
  if (mobile) await start.tap();
  else await start.click();
  await page.locator('body[data-game-state="playing"] #hud').waitFor({ state: "visible", timeout: 15000 });
  const playing = await page.evaluate(() => ({
    titleHidden: document.getElementById("title-screen").classList.contains("hidden"),
    hpText: document.getElementById("hp-text").textContent.trim(),
    canvasWidth: document.getElementById("gameCanvas").width,
    canvasHeight: document.getElementById("gameCanvas").height
  }));
  assert.equal(playing.titleHidden, true, "start action must dismiss title overlay");
  assert.ok(playing.hpText.length > 0, "player HUD must initialize");
  assert.ok(playing.canvasWidth >= 320 && playing.canvasHeight >= 240, "canvas must remain valid");
  if (mobile) {
    assert.ok(await page.locator("#touch-controls").isVisible(), "touch controls must be visible in play");
    assert.ok(await page.locator("#joystick-zone").isVisible(), "virtual joystick must be visible in play");
    assert.ok(await page.locator("#action-fan").isVisible(), "action button fan must be visible in play");
  }
  assert.deepEqual(pageErrors, [], "game must not emit uncaught page or console errors");
  const device = mobile ? "mobile" : "desktop";
  const size = viewport.width + "x" + viewport.height;
  await page.screenshot({ path: resolve(`screenshots/ashen-bell-vow-${device}-${size}.png`) });
  console.log("PASS Ashen Bell Vow", device, size);
  await page.close();
}
try {
  await waitForServer();
  await mkdir(resolve("screenshots"), { recursive: true });
  browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  await smokeViewport({ width: 1365, height: 900 }, false);
  await smokeViewport({ width: 390, height: 844 }, true);
  await smokeViewport({ width: 844, height: 390 }, true);
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}
