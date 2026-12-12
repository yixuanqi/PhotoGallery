// Reach the third checkpoint through the normal controls. The test only owns RAF time.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { run } = require('./browser.cjs');
const route = require('./route.cjs');

run(async ({ browser, evidence, url }) => {
  const dir = evidence + '/saves';
  fs.mkdirSync(dir, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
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
      if (clock === undefined) {
        clock = performance.now();
        tick(clock);
      }
    };
    window.advance = () => tick((clock += 8000 / 120));
  });
  const read = () => page.evaluate(() => readGame());
  const wait = async (fn, arg) => {
    for (let i = 0; i < 200; i++) {
      if (await page.evaluate(fn, arg)) return;
      await page.evaluate(() => advance());
    }
    throw Error('Timed out at ' + JSON.stringify((await read()).player));
  };
  const drive = require('./keyboard.cjs')(page, read, wait);
  const press = (key) => page.keyboard.press(key);
  const actions = {
    read,
    wait,
    drive,
    stop: () => wait(() => readGame().player.speed === 0),
    bubble: () => press('f'),
    whistle: () => press('Space'),
  };
  const log = [];
  const sample = async (name) => {
    const g = await read();
    const persisted = await page.evaluate(() => JSON.parse(localStorage.getItem('doudou.journey.v1')));
    log.push({ name, level: g.level.id, progress: g.progress, checkpoint: g.checkpoint, persisted });
    assert.deepEqual(persisted, g.save);
    return g;
  };
  const photo = async (name) => {
    // Resize reallocates the WebGL surface. Advance only after the event has fired.
    await page.waitForFunction(() => document.querySelector('#world').width === innerWidth);
    await page.evaluate(() => advance());
    await page.screenshot({ path: dir + '/' + name + '.jpg', quality: 90 });
  };
  const cover = async () => {
    await press('Escape');
    await page.click('#coverBtn');
  };
  const playFirst = async () => {
    await route(actions);
    await drive('forward', () => readGame().player.x > -0.54);
    await wait(() => readGame().mode === 'finished');
  };
  try {
    await page.goto(url + '?inspect');
    await page.click('#start');
    await playFirst();
    await press('Enter');
    await route(actions);
    await drive('forward', () => readGame().player.x > -5.1);
    await wait(() => readGame().checkpoint === 1);
    await drive('forward', () => readGame().player.x > 4);
    await wait(() => readGame().mode === 'finished');
    await press('Enter');
    await route(actions);
    await drive('far', () => readGame().player.z <= -3.8);
    await drive('forward', () => readGame().docked);
    const { save } = await sample('dock');
    assert.ok(save.level === 3 && save.checkpoint === 1 && save.progress === 8);
    const assertDock = async (name) => {
      const g = await sample(name);
      assert.deepEqual(g.save, save);
      assert.ok(g.docked && g.checkpoint === 1 && !g.pulling && !g.crossing);
    };

    await cover();
    await page.setViewportSize({ width: 390, height: 844 });
    await photo('chapters');
    await page.locator('#chapters button').first().click();
    const first = await sample('chapter one');
    assert.equal(first.level.id, 1);
    assert.deepEqual(first.save, save);
    assert.ok(first.replay);
    await press('Escape');
    await photo('replay');
    assert.match(await page.innerText('#replay-note'), /继续旅程.*第三关/);
    await page.click('#retry');
    await actions.bubble();
    await drive('forward', () => readGame().progress === 1);
    await press('r');
    const recovered = await sample('retry and recover');
    assert.equal(recovered.progress, 1);
    assert.deepEqual(recovered.save, save);
    await page.reload();
    await page.click('#start');
    await assertDock('reload');

    await cover();
    await page.locator('#chapters button').last().click();
    const same = await sample('same chapter');
    assert.ok(same.level.id === 3 && same.progress === 0 && !same.docked && same.replay);
    assert.deepEqual(same.save, save);
    await cover();
    await page.click('#start');
    await assertDock('cover');

    await page.setViewportSize({ width: 844, height: 390 });
    await cover();
    await page.locator('#chapters button').first().click();
    await playFirst();
    assert.deepEqual((await sample('replay won')).save, save);
    assert.equal(await page.innerText('#next'), '继续旅程');
    await page.click('#next');
    await assertDock('return after win');
    assert.deepEqual(errors, []);
    console.log('PASS replay, retry, restore and return to dock');
  } finally {
    fs.writeFileSync(
      dir + '/replay.json',
      JSON.stringify({ browser: browser.version(), log, errors }, null, 2) + '\n'
    );
  }
});
