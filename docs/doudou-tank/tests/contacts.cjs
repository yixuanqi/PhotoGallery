// Keyboard reproduction in the real game. Only the animation clock is controlled.
const { run } = require('./browser.cjs');
const fs = require('node:fs');
const assert = require('node:assert/strict');

run(async ({ browser, url, evidence }) => {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript(() => {
    const raf = requestAnimationFrame.bind(window);
    let tick, clock;
    window.requestAnimationFrame = (fn) => {
      if (fn.name !== 'tick') return raf(fn);
      tick = fn;
      if (!clock) {
        clock = performance.now();
        tick(clock);
      }
    };
    window.advance = (count) => {
      while (count > 0) {
        const n = Math.min(6, count);
        clock += (n * 1000) / 120;
        tick(clock);
        count -= n;
      }
    };
  });
  await page.goto(url + '?inspect');
  await page.waitForFunction(() => window.readGame && readGame().stats.frame > 0);
  const advance = (n) => page.evaluate((t) => advance(t), n);
  const hold = async (key, n) => {
    await page.keyboard.down(key);
    await advance(n);
    await page.keyboard.up(key);
  };
  const shots = [];
  await page.keyboard.press('Enter');
  // Reach the bridge checkpoint through the meadow using ordinary controls.
  const read = () => page.evaluate(() => readGame());
  const wait = async (fn, arg) => {
    for (let n = 0; n < 120; n++) {
      if (await page.evaluate(fn, arg)) return;
      await advance(8);
    }
    throw Error('Route timed out at ' + JSON.stringify((await read()).player));
  };
  await require('./route.cjs')({
    read,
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
  for (const ticks of [424, 460]) {
    await page.keyboard.press('r');
    await hold('s', 90);
    // Three pivot steps first, then the original driving interval.
    await hold('d', ticks + 3);
    await advance(180);
    const { level, mode, player, tilt } = await page.evaluate(() => readGame());
    assert.equal(mode, 'playing');
    assert.equal(level.id, 1);
    assert.ok(Math.abs(player.x - (ticks === 424 ? 4.29 : 5.61)) < 0.07);
    assert.ok(player.speed === 0 && tilt < 0.6);
    shots.push({ ticks, player, tilt });
    await page.screenshot({ path: evidence + '/exit-' + ticks + '.jpg', quality: 94 });
  }
  console.log(
    'Keyboard',
    shots.map(({ ticks, player: p, tilt }) => [ticks, p.x, p.z, tilt])
  );
  const report = await page.evaluate(async () => (await import('./tests/contacts.mjs')).audit());
  fs.writeFileSync(
    evidence + '/contacts.json',
    JSON.stringify(
      {
        browser: browser.version(),
        shots,
        ...report,
        errors,
      },
      null,
      2
    ) + '\n'
  );
  console.table(
    report.runs.map((r) => ({
      id: r.id,
      ticks: r.ticks,
      depth: r.depth,
      worstBlocked: r.blocked,
      failedTicks: r.failedTicks,
    }))
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(report.failures, [], 'See contacts.json for the input sequence and worst frame');
});
