// Both probes start at the checkpoint immediately after the last obstacle.
// One checks every open approach, the other crosses the ferry save point.
const { run } = require('./browser.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');

run(async ({ browser, url, evidence }) => {
  const baseline = process.argv.includes('--before');
  const lawn = process.argv.includes('--approach');
  const { levels } = await import('../src/levels.js');
  const dir = evidence + (lawn ? '/approach/' : '/dock/') + (baseline ? 'before' : 'after');
  fs.mkdirSync(dir, { recursive: true });
  const visits = [];
  for (const level of lawn ? Object.values(levels) : [levels[6]]) {
    for (const [width, height] of [[1509, 724], [844, 390], [390, 844]])
      await visit(level, width, height);
  }
  async function visit(level, width, height) {
    const touch = width < 1000;
    const page = await browser.newPage({
      viewport: { width, height }, hasTouch: touch, isMobile: touch,
    });
    const cdp = touch && await page.context().newCDPSession(page);
    const errors = [], samples = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.addInitScript(({ id, gates }) => {
      localStorage.setItem('doudou.journey.v1', JSON.stringify({
        level: id, unlocked: id, checkpoint: 0, progress: gates.length, skipped: [], finished: false,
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
    }, level);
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
      assert.equal(g.level.id, level.id);
      const { x, z, yaw } = g.player;
      samples.push({ name, x, z, yaw, onBridge: g.onBridge, progress: g.progress, phase: g.puzzle?.phase });
      await page.screenshot({ path: dir + '/' + (lawn ? level.id + '-' : '') + name + '-' + width + '.jpg', quality: 92 });
      assert.ok(g.stats.subjects.every(([u, v]) => u > 0 && u < width && v > 0 && v < height));
    }
    await page.goto(url + '?inspect');
    await page.waitForSelector('#start');
    if (touch) {
      await page.tap('#start');
      if (!lawn) {
        await hold([0, 64], 109);
        await hold([64, 0], 537);
      }
    } else {
      await page.keyboard.press('Enter');
      if (!lawn) {
        for (const [key, n] of [['d', 70], ['w', 60], ['a', 70], ['w', 488]])
          await hold(key, n);
      }
      await hold('a', 43);
    }
    await page.waitForSelector('#chapter', { state: 'hidden' });
    await sample('start');
    await hold(touch ? [36, -52] : 'w', touch ? 220 : 192);
    await sample('diagonal');
    const [a, b] = samples;
    assert.equal(a.progress, level.gates.length);
    if (!touch) assert.ok(Math.abs(a.yaw - 0.9675) < 0.03);
    const pass = Math.abs(b.yaw - (touch ? Math.atan2(52, 36) : a.yaw)) < (touch ? 0.04 : 1e-6) &&
      b.x - a.x > 3 && b.z - a.z < -4.8 && (lawn ? !b.onBridge : b.x > level.start);
    visits.push({ level: level.id, width, height, touch, samples, pass, errors });
    console.log(lawn ? 'grass' : 'dock', level.id, width, b.x, b.z, b.yaw, pass);
    await page.close();
  }
  fs.writeFileSync(dir + '/drive.json', JSON.stringify(visits, null, 2) + '\n');
  for (const visit of visits) {
    assert.deepEqual(visit.errors, []);
    const expected = !baseline || (lawn && visit.level === 6);
    assert.equal(visit.pass, expected, 'diagonal motion at ' + visit.level + ' / ' + visit.width);
  }
});
