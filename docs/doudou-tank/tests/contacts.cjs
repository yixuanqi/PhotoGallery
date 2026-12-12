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
  // On a CPU-only runner, drawing every keyboard frame dominates the check.
  // Both paths use the same independent, per-physics-step mesh measurements.
  if (process.argv.includes('--models')) {
    await page.screenshot({ path: evidence + '/cover.jpg', quality: 90 });
    return measure(page, browser, evidence, errors, [], []);
  }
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
  const drive = require('./keyboard.cjs')(page, read, wait);
  const road = () => require('./route.cjs')({
    read,
    wait,
    drive,
    stop: () => wait(() => readGame().player.speed === 0),
    bubble: () => page.keyboard.press('f'),
    whistle: () => page.keyboard.press('Space'),
  });
  await road();
  for (const ticks of [424, 460]) {
    await page.keyboard.press('r');
    await hold('d', 90);
    await advance(60);
    const pivot = (await read()).player;
    assert.ok(pivot.yaw < -1.9 && pivot.speed === 0);
    // The checkpoint is on the lawn. Steer back before pressing W.
    await hold('a', 90);
    await advance(60);
    const face = (await read()).player;
    assert.ok(Math.abs(face.yaw) < 1e-6 && face.x === pivot.x && face.z === pivot.z);
    await hold('w', ticks);
    await advance(180);
    const { level, mode, player, tilt } = await page.evaluate(() => readGame());
    assert.equal(mode, 'playing');
    assert.equal(level.id, 1);
    assert.ok(Math.abs(player.x - (ticks === 424 ? 4.29 : 5.61)) < 0.07);
    assert.ok(player.speed === 0 && tilt < 0.6);
    shots.push({ ticks, pivot: pivot.yaw, face: face.yaw, player, tilt });
    await page.screenshot({ path: evidence + '/exit-' + ticks + '.jpg', quality: 94 });
  }
  console.log(
    'Keyboard',
    shots.map(({ ticks, player: p, tilt }) => [ticks, p.x, p.z, tilt])
  );
  const retreats = await page.evaluate(async () => (await import('./tests/retreat.mjs')).retreats);
  const split = [];
  for (const { level, keys, returnTicks } of retreats) {
    if (level === 2) {
      await page.keyboard.press('Enter');
      await road();
    }
    await page.keyboard.press('r');
    for (const [key, ticks] of keys) {
      if (key) await hold(key, ticks);
      else await advance(ticks);
    }
    const g = await read();
    const waiting = level === 1 ? 1 : 2;
    const refuge = g.ducks.slice(0, waiting).map(d => d.x);
    const views = [];
    for (const [width, height] of [[1366, 768], [390, 844], [844, 390]]) {
      if (width !== 1366) {
        await page.setViewportSize({ width, height });
        await page.waitForFunction(w => document.querySelector('#world').clientWidth === w, width);
        await advance(1);
      }
      const { subjects } = (await read()).stats;
      const suffix = width === 1366 ? '' : '-' + width;
      await page.screenshot({ path: evidence + '/retreat-' + level + suffix + '.jpg', quality: 94 });
      assert.ok(subjects.every(([x, y]) =>
        x > width * 0.035 && x < width * 0.965 && y > 10 && y < height - 10
      ), JSON.stringify({ level, width, subjects }));
      views.push({ width, height, subjects });
    }
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.waitForFunction(() => document.querySelector('#world').clientWidth === 1366);
    assert.equal(g.level.id, level);
    assert.ok(!g.onBridge && !g.won);
    assert.ok(g.ducks.slice(waiting).every(d => d.x < g.level.start && d.stage === 0 && d.y === 0));
    assert.ok(g.ducks.slice(0, waiting).every(d => level === 1
      ? d.stage === 5 && d.x > g.level.edge
      : d.stage === 2 && Math.abs(d.x) < g.level.island && d.y === g.level.height));
    await hold('w', returnTicks);
    await advance(1440);
    const restored = await read();
    await page.screenshot({ path: evidence + '/reentry-' + level + '.jpg', quality: 94 });
    assert.ok(restored.onBridge && !restored.won && Math.abs(restored.tilt) < 0.001);
    assert.deepEqual(restored.ducks.slice(0, waiting).map(d => d.x), refuge);
    assert.ok(restored.ducks.slice(waiting).every(d => d.x < -g.level.edge));
    split.push({ level, keys, returnTicks, views, retreat: g.ducks, reentry: restored.ducks });
    if (level === 1) await drive('forward', () => readGame().player.x > -0.54);
    else {
      await drive('forward', () => readGame().player.x > -5.1);
      await wait(() => readGame().checkpoint === 1);
      await drive('forward', () => readGame().player.x > 4);
    }
    await wait(() => readGame().mode === 'finished');
    assert.ok((await read()).ducks.every(d => d.stage === 5 && d.x > g.level.edge));
  }
  await measure(page, browser, evidence, errors, shots, split);
});

async function measure(page, browser, evidence, errors, shots, split) {
  const report = await page.evaluate(async () => (await import('./tests/contacts.mjs')).audit());
  const filename = shots.length ? 'contacts.json' : 'models.json';
  fs.writeFileSync(
    evidence + '/' + filename,
    JSON.stringify(
      {
        browser: browser.version(),
        shots,
        split,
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
      depth: r.depth ?? '-',
      worstBlocked: r.blocked ?? '-',
      footGap: r.maxFootGap?.toFixed(6) ?? '-',
      failedTicks: r.failedTicks,
    }))
  );
  assert.deepEqual(errors, []);
  for (const id of ['retreat-1', 'retreat-2', 'river-4', 'river-5', 'river-6', 'bay-shore', 'bay-hill']) {
    const route = report.runs.find((r) => r.id === id);
    assert.ok(route?.ticks > 0 && route.duckSamples === route.ticks * 3, id + ' coverage');
  }
  for (let level = 1; level <= 6; level++) {
    for (const name of ['approach-keys-', 'approach-stick-']) {
      const route = report.runs.find((r) => r.id === name + level);
      assert.ok(route?.ticks > 0 && route.supportedTicks === route.ticks, name + level);
    }
    assert.ok(report.runs.some((r) => r.id === 'all-detours-' + level && r.ticks > 0));
    for (const name of ['trail-', 'detour-']) {
      const route = report.runs.find((r) => r.id === name + level);
      assert.ok(route?.observed.length && route.observed.every((n) => n > 0), name + level);
    }
  }
  assert.deepEqual(report.failures, [], 'See ' + filename + ' for the input sequence and worst frame');
}
