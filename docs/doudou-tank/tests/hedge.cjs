// Reproduce the apparent wall just above the first flower hedge. Drive the
// same line using real page inputs, controlling only the animation clock.
const { run } = require('./browser.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');

run(async ({ browser, url, evidence }) => {
  const dir = evidence + '/hedge';
  fs.mkdirSync(dir, { recursive: true });
  const visits = [];
  for (const [width, height] of [[1366, 768], [390, 844], [844, 390]]) {
    const touch = width < 1000;
    const page = await browser.newPage({
      viewport: { width, height }, isMobile: touch, hasTouch: touch,
    });
    const cdp = touch && await page.context().newCDPSession(page);
    const errors = [], samples = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('requestfailed', (r) => errors.push(r.url()));
    await page.addInitScript(() => {
      const raf = requestAnimationFrame.bind(window);
      let tick, clock;
      window.requestAnimationFrame = (cb) => {
        if (cb.name !== 'tick') return raf(cb);
        tick = cb;
        if (clock === undefined) tick(clock = performance.now());
      };
      window.framesFor = (n) => {
        while (n > 0) {
          const steps = Math.min(n, 6);
          tick(clock += (1000 * steps) / 120);
          n -= steps;
        }
      };
    });
    const advance = (steps) => page.evaluate((n) => framesFor(n), steps);
    const send = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    async function hold(key, steps, during) {
      if (touch) {
        const p = { id: 1, x: 95, y: height - 102 };
        await send('touchStart', p);
        await send('touchMove', key === 'up' ? { ...p, y: p.y - 64 } : { ...p, x: p.x + 64 });
      } else await page.keyboard.down(key);
      await advance(steps);
      if (during) await during();
      if (touch) await send('touchEnd');
      else await page.keyboard.up(key);
      await advance(60);
    }
    async function sample(name) {
      const g = await page.evaluate(() => readGame());
      const { x, z, yaw, speed } = g.player;
      samples.push({ name, x, z, yaw, speed, time: g.time, progress: g.progress,
        saved: g.save.progress, skipped: g.skipped, axis: g.axis });
      assert.equal(g.mode, 'playing');
      assert.equal(g.gates[0].open, 1);
      assert.ok(g.stats.subjects.every(([u, v]) => u > 0 && u < width && v > 0 && v < height));
      await page.screenshot({ path: dir + '/' + name + '-' + width + '.jpg', quality: 94 });
    }
    await page.goto(url + '?inspect');
    await page.waitForSelector('#start');
    if (touch) {
      await page.tap('#start');
      await page.tap('#bubble');
    } else {
      await page.keyboard.press('Enter');
      await page.keyboard.press('f');
    }
    await advance(228);
    await hold('w', 582);
    if (touch) await hold('up', 133);
    else {
      await hold('a', 70);
      await hold('w', 84);
      await hold('d', 70);
    }
    await page.waitForSelector('#chapter', { state: 'hidden' });
    // The stick needs 49 additional ticks to pivot before moving forward.
    await hold('w', touch ? 169 : 120, async () => {
      await sample('corner');
      await advance(74);
      await sample('alongside');
      await advance(175);
    });
    await sample('past');
    console.log('Hedge', width, samples.map(({ x, z, speed }) => [x, z, speed]));
    visits.push({ width, height, input: touch ? 'touch' : 'keyboard', samples, errors });
    await page.close();
  }
  fs.writeFileSync(dir + '/hedge.json', JSON.stringify({ browser: browser.version(), visits }, null, 2) + '\n');
  for (const { width, samples, errors } of visits) {
    assert.deepEqual(errors, []);
    const [corner, alongside, past] = samples;
    for (const s of samples) {
      assert.ok(Math.abs(s.z + 4.47) < 0.1 && Math.abs(s.yaw) < 0.01);
      assert.deepEqual(s.skipped, []);
      assert.equal(s.saved, s.progress);
    }
    assert.equal(corner.progress, 1);
    assert.ok(corner.speed > 4 && alongside.speed > 4, 'Stopped beside hedge at ' + width);
    assert.ok(Math.abs(alongside.x + 57) < 0.15, 'Not abreast of hedge at ' + width);
    assert.ok(past.x > -52.45 && past.progress === 2 && past.speed === 0);
  }
});
