const { run } = require('./browser.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
run(async ({ browser, url, evidence }) => {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto(url + '?inspect');
  await page.click('#start');
  const wait = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 18000 });
  await require('./route.cjs')({
    read: () => page.evaluate(() => readGame()),
    wait,
    drive: async (key, until, arg) => {
      await page.keyboard.down(key);
      try {
        await wait(until, arg);
      } finally {
        await page.keyboard.up(key);
      }
    },
    stop: () => wait(() => readGame().player.speed === 0),
    bubble: () => page.keyboard.press('f'),
    whistle: () => page.keyboard.press('Space'),
  });
  // Visit both ends first, so lazy GPU uploads cannot mimic a resource leak.
  await page.keyboard.down('d');
  await page.waitForFunction(() => readGame().player.x > 7.5);
  await page.keyboard.up('d');
  await page.keyboard.press('r');
  await page.waitForTimeout(1000);
  const metrics = [];
  const record = async () => {
    const g = await page.evaluate(() => readGame());
    const { frame, calls, geometries, textures } = g.stats;
    const heap = await page.evaluate(() => performance.memory?.usedJSHeapSize);
    const sample = {
      sinceReset: +g.time.toFixed(2),
      elapsed: (Date.now() - start) / 1000,
      frame,
      calls,
      geometries,
      textures,
      heap,
    };
    assert.ok(Number.isFinite(g.player.x + g.player.z + g.tilt));
    assert.ok(g.ducks.every((d) => Number.isFinite(d.x + d.y + d.z)));
    assert.equal(g.mode, 'playing');
    metrics.push(sample);
    console.log(sample);
  };
  const start = Date.now();
  await record();
  for (let k = 0; k < 24; k++) {
    // Exercise exhaust, spring suspension, sound, steering, grass and reset.
    await page.keyboard.down('d');
    await page.waitForTimeout(1250);
    await page.keyboard.up('d');
    await page.keyboard.press('Space');
    await page.keyboard.down('a');
    await page.waitForTimeout(1150);
    await page.keyboard.up('a');
    await page.keyboard.press('r');
    await page.waitForTimeout(2600);
    if ((k + 1) % 4 === 0) await record();
  }
  assert.deepEqual(errors, []);
  const first = metrics[1],
    end = metrics.at(-1);
  assert.ok(end.frame > first.frame + 600 && end.elapsed >= 120);
  assert.equal(end.geometries, first.geometries);
  assert.equal(end.textures, first.textures);
  fs.writeFileSync(
    evidence + '/soak.json',
    JSON.stringify(
      {
        browser: browser.version(),
        viewport: [1366, 768],
        wallSeconds: (Date.now() - start) / 1000,
        metrics,
        errors,
      },
      null,
      2
    ) + '\n'
  );
});
