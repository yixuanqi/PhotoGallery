// Follow the marked side path, then clear the skipped hay from its reverse side.
// The only clock override controls the game's RAF. All commands are page inputs.
const { run } = require('./browser.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');

run(async ({ browser, url, evidence }) => {
  const dir = evidence + '/picnic';
  fs.mkdirSync(dir, { recursive: true });
  const visits = [];
  for (const [width, height] of [[1366, 768], [390, 844], [844, 390]]) {
    const mobile = width < 1000;
    const page = await browser.newPage({
      viewport: { width, height },
      isMobile: mobile,
      hasTouch: mobile,
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('requestfailed', (request) => errors.push(request.url()));
    await page.addInitScript(() => {
      const raf = requestAnimationFrame.bind(window);
      let tick, clock;
      window.requestAnimationFrame = (cb) => {
        if (cb.name !== 'tick') return raf(cb);
        tick = cb;
        if (clock == null) {
          clock = performance.now();
          tick(clock);
        }
      };
      window.framesFor = (n) => {
        while (n > 0) {
          const k = Math.min(n, 6);
          tick(clock += (1000 * k) / 120);
          n -= k;
        }
      };
    });
    const advance = (n) => page.evaluate((k) => framesFor(k), n);
    const hold = async (key, n, settle = 60) => {
      await page.keyboard.down(key);
      await advance(n);
      await page.keyboard.up(key);
      await advance(settle);
    };
    const read = () => page.evaluate(() => readGame());
    const samples = [];
    async function sample(name) {
      const g = await read();
      await page.screenshot({ path: dir + '/' + name + '-' + width + '.jpg', quality: 94 });
      assert.equal(g.mode, 'playing');
      assert.ok(g.stats.subjects.every(([x, y]) => x > 0 && y > 0 && x < width && y < height));
      samples.push({
        name, time: g.time, x: g.player.x, z: g.player.z, progress: g.progress,
        picnic: g.gates[0].picnic, ducks: g.ducks.map(({ x, y, z, cheer }) => ({ x, y, z, cheer })),
        subjects: g.stats.subjects, skipped: g.skipped, open: g.gates[0].open,
      });
      return g;
    }
    await page.goto(url + '?inspect');
    await page.waitForSelector('#start');
    await page.keyboard.press('Enter');
    await advance(120);
    await page.waitForSelector('#chapter', { state: 'hidden' });
    const hint = await sample('hint');
    await hold('a', 70);
    await hold('w', 340);
    await hold('d', 70);
    await hold('w', 258);
    await advance(64);
    const gathering = await sample('gather');
    await advance(75);
    const picnic = await sample('picnic');
    assert.ok(hint.ducks[1].lookFlowers);
    assert.ok(gathering.ducks.every((d) => Math.abs(d.x - d.picnicTarget) < 0.02));
    assert.ok(picnic.ducks.every((d) => d.y === 0 && d.stage === 0));
    assert.ok(picnic.ducks.some((d) => d.cheer > 0));
    await advance(290);
    const done = await read();
    assert.equal(done.gates[0].picnic.replies, 3);
    assert.ok(done.ducks.every((d) => d.picnicTarget == null));
    assert.ok(!done.gates[0].open && !done.progress);
    await hold('w', 190);
    assert.deepEqual((await read()).save.skipped, [0]);
    await hold('d', 70);
    await hold('w', 266);
    await hold('d', 70);
    const behind = await read();
    assert.ok(Math.cos(behind.player.yaw) < -0.99 && behind.player.x > -70.45);
    await page.keyboard.press('f');
    await advance(200);
    const cleared = await sample('return');
    assert.equal(cleared.gates[0].open, 1);
    assert.deepEqual(cleared.save.skipped, []);
    await page.reload();
    await page.waitForSelector('#start');
    await page.keyboard.press('Enter');
    await advance(60);
    const restored = await read();
    assert.equal(restored.gates[0].open, 1);
    assert.equal(restored.gates[0].picnic.replies, 0);
    assert.deepEqual(errors, []);
    console.log('Picnic', width, restored.progress, samples.map((s) => s.picnic.replies));
    visits.push({ width, height, input: 'keyboard', samples, errors });
    await page.close();
  }
  fs.writeFileSync(dir + '/picnic.json', JSON.stringify({ browser: browser.version(), visits }, null, 2));
});
