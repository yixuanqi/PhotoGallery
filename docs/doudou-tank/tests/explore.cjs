// Bypass a closed obstacle, return through the same gap and clear it later.
// Only the clock is controlled. All movement and gate actions use real keys.
const { run } = require('./browser.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');

run(async ({ browser, url, evidence }) => {
  const journeys = [];
  for (const [width, height] of [
    [1366, 768],
    [844, 390],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: width === 844,
      isMobile: width === 844,
    });
    const errors = [];
    const route = [];
    const samples = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('requestfailed', (r) => errors.push(r.url()));
    await page.addInitScript(() => {
      const raf = requestAnimationFrame.bind(window);
      let tick, now;
      window.requestAnimationFrame = (cb) => {
        if (cb.name !== 'tick') return raf(cb);
        tick = cb;
        if (now === undefined) {
          now = performance.now();
          tick(now);
        }
      };
      window.advance = (steps) => {
        while (steps > 0) {
          const n = Math.min(6, steps);
          now += (n * 1000) / 120;
          tick(now);
          const g = readGame();
          const controls = Array.from(
            document.querySelectorAll('#controls button,#stick,#chapter,#road-cue'),
            (node) => node.getBoundingClientRect()
          ).filter((b) => b.width && b.height);
          for (const [x, y] of g.stats.subjects) {
            if (!(x > 0 && x < innerWidth && y > 0 && y < innerHeight))
              throw Error('subject off screen: ' + JSON.stringify([x, y, g.player]));
            if (controls.some((b) => x >= b.left && x <= b.right && y >= b.top && y <= b.bottom))
              throw Error('subject behind controls: ' + JSON.stringify([x, y, g.player]));
          }
          steps -= n;
        }
      };
    });

    const advance = (ticks) => page.evaluate((n) => advance(n), ticks);
    const read = () => page.evaluate(() => readGame());
    async function hold(key, ticks, settle = 60) {
      route.push([key, ticks, settle]);
      await page.keyboard.down(key);
      try {
        await advance(ticks);
      } finally {
        await page.keyboard.up(key);
      }
      await advance(settle);
    }
    async function start(reload = false) {
      route.push([reload ? 'refresh' : 'start']);
      if (reload) await page.reload();
      else await page.goto(url + '?inspect');
      await page.waitForSelector('#start');
      if (reload) assert.equal(await page.innerText('#start'), '继续旅程');
      await page.keyboard.press('Enter');
      await advance(60);
    }
    async function sample(name, open, progress, image = false) {
      const g = await read();
      const { x, z, yaw, speed } = g.player;
      const skipped = progress === 1 && !open ? [0] : [];
      console.log(
        width,
        name,
        x.toFixed(2),
        z.toFixed(2),
        Math.round((yaw * 180) / Math.PI),
        g.gates[0].open,
        g.progress
      );
      samples.push({
        name,
        x,
        z,
        yaw,
        progress: g.progress,
        skipped: g.skipped,
        open: g.gates[0].open,
        subjects: g.stats.subjects,
      });
      if (image) {
        // The chapter caption runs on wall time even with a controlled RAF.
        await page.waitForSelector('#chapter', { state: 'hidden' });
        await page.screenshot({
          path: evidence + '/explore-' + name + '-' + width + '.jpg',
          quality: 94,
        });
      }
      assert.equal(g.mode, 'playing');
      assert.equal(g.level.id, 1);
      assert.equal(g.progress, progress);
      assert.equal(g.save.progress, progress);
      assert.equal(g.gates[0].open, open);
      assert.deepEqual(g.skipped, skipped);
      assert.deepEqual(g.save.skipped, skipped);
      assert.equal(speed, 0);
      assert.ok(g.storageOK && g.ducks.length === 3);
      assert.ok(g.ducks.every((d, i) => !i || g.ducks[i - 1].x - d.x >= 1.099));
      return g.player;
    }
    try {
      await start();
      const origin = await sample('start', 0, 0);
      await hold('a', 70);
      await hold('w', 340);
      await hold('d', 70);
      await hold('w', 258);
      const far = await sample('detour', 0, 0, true);
      assert.ok(Math.abs(far.x + 75) < 0.3 && far.z < -11.5);
      await hold('w', 170);
      assert.ok((await sample('past', 0, 1)).x > -70.45);
      await start(true);
      const restored = await sample('restored', 0, 1);
      assert.ok(restored.x > -71 && restored.z > -5);
      await hold('s', 130);
      const blocked = await sample('blocked', 0, 1);
      assert.ok(blocked.x < restored.x - 0.1 && blocked.x > -72);
      await hold('a', 70);
      await hold('w', 300);
      await hold('a', 70);
      await hold('w', 120);
      const back = await sample('return', 0, 1, true);
      assert.ok(Math.abs(back.x + 75) < 0.4 && back.z < -11.5 && Math.cos(back.yaw) < -0.99);
      await hold('w', 260);
      await hold('a', 70);
      await hold('w', 298);
      await hold('a', 70);
      const arrived = await sample('origin', 0, 1);
      assert.ok(
        Math.hypot(arrived.x - origin.x, arrived.z - origin.z) < 0.5 && Math.cos(arrived.yaw) > 0.99
      );
      route.push(['f']);
      await page.keyboard.press('f');
      await advance(32);
      assert.ok((await read()).bubble);
      await advance(180);
      await sample('cleared', 1, 1);
      await hold('w', 380);
      const direct = await sample('direct', 1, 1);
      assert.ok(direct.x > -72 && direct.z > -3);
      await start(true);
      await sample('reopened', 1, 1);
      assert.deepEqual(errors, []);
      journeys.push({ width, height, route, samples, errors });
    } finally {
      await page.close();
    }
  }
  fs.writeFileSync(
    evidence + '/explore.json',
    JSON.stringify({ browser: browser.version(), journeys }, null, 2) + '\n'
  );
});
