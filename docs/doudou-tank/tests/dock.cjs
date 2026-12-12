// Check that the ferry approach keeps the bearing selected by the player.
// The saved turnout after the last hay gate is the same for both versions.
const { run } = require('./browser.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');

run(async ({ browser, url, evidence }) => {
  const baseline = process.argv.includes('--before');
  const dir = evidence + '/dock/' + (baseline ? 'before' : 'after');
  fs.mkdirSync(dir, { recursive: true });
  const visits = [];
  for (const [width, height] of [[1509, 724], [844, 390], [390, 844]]) {
    const touch = width < 1000;
    const page = await browser.newPage({
      viewport: { width, height }, hasTouch: touch, isMobile: touch,
    });
    const cdp = touch && await page.context().newCDPSession(page);
    const errors = [], samples = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.addInitScript(() => {
      localStorage.setItem('doudou.journey.v1', JSON.stringify({
        level: 6, unlocked: 6, checkpoint: 0, progress: 4, skipped: [], finished: false,
      }));
      const raf = requestAnimationFrame.bind(window);
      let tick, clock;
      window.requestAnimationFrame = (cb) => {
        if (cb.name !== 'tick') return raf(cb);
        tick = cb;
        if (clock === undefined) tick(clock = performance.now());
      };
      window.advance = (n) => {
        while (n > 0) {
          const count = Math.min(n, 12);
          tick(clock += 1000 * count / 120);
          n -= count;
        }
      };
    });
    const advance = (n) => page.evaluate((n) => advance(n), n);
    const send = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    async function hold(key, ticks) {
      if (touch) {
        const [dx, dy] = key;
        const p = { x: 80, y: height - 110, id: 1 };
        await send('touchStart', p);
        await send('touchMove', { x: p.x + dx, y: p.y + dy, id: 1 });
      } else await page.keyboard.down(key);
      await advance(ticks);
      if (touch) await send('touchEnd');
      else await page.keyboard.up(key);
      await advance(60);
    }
    async function sample(name) {
      const g = await page.evaluate(() => readGame());
      const { x, z, yaw } = g.player;
      samples.push({ name, x, z, yaw, onBridge: g.onBridge, progress: g.progress, phase: g.puzzle.phase });
      await page.screenshot({ path: dir + '/' + name + '-' + width + '.jpg', quality: 92 });
      assert.ok(g.stats.subjects.every(([u, v]) => u > 0 && u < width && v > 0 && v < height));
    }
    await page.goto(url + '?inspect');
    await page.waitForSelector('#start');
    if (touch) {
      await page.tap('#start');
      await hold([0, 64], 109);
      await hold([64, 0], 537);
    } else {
      await page.keyboard.press('Enter');
      for (const [key, n] of [['d', 70], ['w', 60], ['a', 70], ['w', 488], ['a', 43]])
        await hold(key, n);
    }
    await page.waitForSelector('#chapter', { state: 'hidden' });
    await sample('start');
    await hold(touch ? [36, -52] : 'w', touch ? 220 : 192);
    await sample('diagonal');
    const [a, b] = samples;
    const pass = Math.abs(b.yaw - (touch ? Math.atan2(52, 36) : a.yaw)) < 0.04 &&
      b.x - a.x > 3 && b.z - a.z < -4.8 && b.x > -14.5;
    visits.push({ width, height, touch, samples, pass, errors });
    console.log(width, samples, pass);
    await page.close();
  }
  fs.writeFileSync(dir + '/drive.json', JSON.stringify(visits, null, 2) + '\n');
  for (const visit of visits) {
    assert.deepEqual(visit.errors, []);
    assert.equal(visit.pass, !baseline, 'diagonal motion at ' + visit.width);
  }
});
