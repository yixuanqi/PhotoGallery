const { run } = require('./browser.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
run(async ({ browser, url, evidence }) => {
  const errors = [];
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  // Observe the sample sent to the live Web Audio API, without changing it.
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    window.played = [];
    AudioBufferSourceNode.prototype.start = function (...args) {
      const data = this.buffer.getChannelData(0);
      let peak = 0;
      for (const v of data) peak = Math.max(Math.abs(v), peak);
      window.played.push({ peak, duration: this.buffer.duration, state: this.context.state });
      return start.apply(this, args);
    };
  });
  await page.goto(url);
  await page.waitForSelector('#start');
  assert.equal(await page.evaluate(() => typeof window.readGame), 'undefined');
  assert.equal(await page.locator('canvas').count(), 1);
  await page.evaluate(() => localStorage.setItem('doudou.journey.v1', '{'));
  await page.reload();
  await page.tap('#start');
  await page.waitForTimeout(650);
  await page.tap('#whistle');
  await page.waitForFunction(() => window.played.length >= 2);
  const clips = await page.evaluate(() => window.played);
  assert.ok(clips.some((s) => s.peak > 0.01 && s.peak < 1 && s.duration > 1 && s.state === 'running'));
  // Chromium can acknowledge the new viewport before it delivers resize to WebGL.
  async function rotate(width, height) {
    await page.setViewportSize({ width, height });
    await page.waitForFunction(([w, h]) => {
      const canvas = document.querySelector('#world');
      return innerWidth === w && innerHeight === h &&
        canvas.clientWidth === w && canvas.clientHeight === h;
    }, [width, height], { timeout: 5000 });
    const viewport = await page.locator('#world').boundingBox();
    assert.deepEqual([viewport.width, viewport.height], [width, height]);
  }
  await rotate(844, 390);
  await page.tap('#pause');
  await rotate(390, 844);
  await page.tap('#resume');
  await page.waitForSelector('#pause');
  assert.deepEqual(errors, []);
  await page.close();

  const noStorage = await browser.newPage();
  await noStorage.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw Error('denied');
      },
    })
  );
  await noStorage.goto(url + '?inspect');
  await noStorage.click('#start');
  assert.ok(await noStorage.evaluate(() => readGame().mode === 'playing' && !readGame().storageOK));
  await noStorage.close();

  const noGPU = await browser.newPage();
  await noGPU.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
      return kind.includes('webgl') ? null : original.call(this, kind, ...args);
    };
  });
  await noGPU.goto(url);
  await noGPU.waitForFunction(() => document.querySelector('#loading').textContent.includes('WebGL'));
  assert.equal(await noGPU.isVisible('#start'), false);
  const fallback = await noGPU.innerText('#loading');
  await noGPU.close();
  const results = {
    browser: browser.version(),
    audio: clips,
    rotation: '390x844 to 844x390 and back',
    deviceScaleFactor: 2,
    corruptSave: 'new game',
    storageDenied: 'memory only',
    noWebGL: fallback,
    errors,
  };
  console.log(results);
  fs.writeFileSync(evidence + '/platform.json', JSON.stringify(results, null, 2) + '\n');
});
