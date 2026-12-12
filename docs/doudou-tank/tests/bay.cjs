// node tests/bay.cjs [1509|844|390]. Optional DOUDOU_BAY_URL points at a published game.
// Only the animation clock is controlled. Each route starts with the same unfinished ferry trip.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { run } = require('./browser.cjs');
const key = 'doudou.journey.v1';
const save = { level: 6, unlocked: 6, checkpoint: 1, progress: 5, skipped: [2], finished: false };
const sizes = [[1509, 724], [844, 390], [390, 844]];

run(async ({ browser, url, evidence }) => {
  const start = new URL(process.env.DOUDOU_BAY_URL || url);
  start.search = '?bay&inspect';
  const dir = evidence + '/bay';
  fs.mkdirSync(dir, { recursive: true });
  const widths = process.argv.slice(2).map(Number);
  assert.ok(widths.every((w) => sizes.some(([width]) => w === width)), 'choose 1509, 844 or 390');
  for (const [width, height] of sizes)
    if (!widths.length || widths.includes(width)) await visit(width, height);

  async function visit(width, height) {
    const touch = width < 1000;
    const context = await browser.newContext({
      viewport: { width, height }, hasTouch: touch, isMobile: touch,
      storageState: {
        cookies: [],
        origins: [{ origin: start.origin, localStorage: [{ name: key, value: JSON.stringify(save) }] }],
      },
    });
    const page = await context.newPage();
    const cdp = touch && await context.newCDPSession(page);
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
      window.advance = (n) => {
        while (n > 0) {
          const steps = Math.min(n, 12);
          tick(clock += 1000 * steps / 120);
          n -= steps;
        }
      };
    });
    const read = () => page.evaluate(() => readGame());
    const advance = (n) => page.evaluate((n) => advance(n), n);
    const press = (id) => touch ? page.tap('#' + id) : page.click('#' + id);
    const photo = (name) => page.screenshot({ path: dir + '/' + name + '-' + width + '.jpg', quality: 92 });
    const wait = async (fn, arg) => {
      for (let i = 0; i < 240; i++) {
        if (await page.evaluate(fn, arg)) return;
        await advance(8);
      }
      throw Error('Bay route stalled at ' + JSON.stringify((await read()).player));
    };
    const keyboard = require('./keyboard.cjs')(page, read, wait);
    async function move(direction, target) {
      const [dx, dz] = {
        forward: [1, 0], back: [-1, 0], near: [0, 1], far: [0, -1],
      }[direction];
      const reached = ([dx, dz, value]) => {
        const { player: { x, z }, won } = readGame();
        // Release before the target to allow for braking and the 8-step sample interval.
        return won || dx * (x - value) + dz * (z - value) >= -0.61;
      };
      const args = [dx, dz, target];
      if (touch) {
        const send = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
        const finger = { x: 95, y: height - 102, id: 1 };
        await send('touchStart', finger);
        await send('touchMove', { x: finger.x + 64 * dx, y: finger.y + 64 * dz, id: 1 });
        try { await wait(reached, args); }
        finally { await send('touchEnd'); }
      } else await keyboard(direction, reached, args);
      await advance(42);
      assert.equal((await read()).player.speed, 0);
    }
    async function checkSave() {
      assert.equal(await page.evaluate((k) => localStorage.getItem(k), key), JSON.stringify(save));
      assert.deepEqual((await read()).save, save);
    }
    async function sample(name, bells, mode = 'playing') {
      const g = await read();
      assert.equal(g.level.id, 'bay');
      assert.equal(g.mode, mode);
      await checkSave();
      const { x, y, z, yaw } = g.player;
      const { rings, singing } = g.puzzle;
      assert.equal(rings.length, 3);
      const lit = await page.locator('#bells svg').evaluateAll((els) => els.map((e) => e.classList.contains('rung')));
      assert.deepEqual(lit, rings.map((v) => v >= 0));
      assert.deepEqual(rings.map((t, i) => t >= 0 ? i : -1).filter((i) => i >= 0)
        .sort((a, b) => rings[a] - rings[b]), bells, name);
      const { subjects, calls, triangles } = g.stats;
      assert.equal(subjects.length, 4);
      const buttons = await page.locator('#controls button:visible,#stick:visible')
        .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().toJSON()));
      for (const [u, v] of subjects) {
        assert.ok(u > 0 && u < width && v > 0 && v < height, name + ' clipped ' + [u, v]);
        for (const b of buttons)
          assert.ok(u < b.left || u > b.right || v < b.top || v > b.bottom, name + ' covered ' + [u, v]);
      }
      const ducks = g.ducks.map(({ x, y, z, stage, sing }) => ({ x, y, z, stage, sing }));
      samples.push({ name, mode, time: g.time, x, y, z, yaw, rings, singing, ducks, subjects, calls, triangles });
      await photo(name);
      console.log(width, name, x.toFixed(2), z.toFixed(2), bells);
      return g;
    }
    async function finish(route, bells) {
      await move('forward', 0);
      await sample(route + '-bridge', bells);
      await move('forward', 9.4);
      await wait(() => readGame().mode === 'finished');
      const g = await sample(route + '-end', bells, 'finished');
      assert.match(await page.innerText('#ending'), bells.length === 3 ? /风铃/ : /浪花/);
      assert.ok(g.won && g.player.x > g.level.edge + 2.52);
      assert.ok(g.ducks.every((d) => d.x > g.level.edge && d.stage === 5 && d.speed === 0));
    }
    async function climb() {
      await move('forward', -46);
      await move('far', -10.5);
      await move('forward', -36);
    }
    try {
      await page.goto(start.href);
      await page.waitForFunction(() => window.readGame && readGame().mode === 'playing');
      await advance(60);
      await page.waitForSelector('#chapter', { state: 'hidden' });
      await sample('fork', []);
      if (!touch) {
        await move('forward', -9.2);
        await page.keyboard.press('r');
        await advance(48);
        assert.equal((await sample('checkpoint', [])).player.x, -10);
        await finish('shore', []);

        await press('bay-again');
        await advance(60);
        await checkSave();
        assert.equal((await read()).player.x, -50);
        await page.waitForSelector('#chapter', { state: 'hidden' });
        // Pass the entire fork first, then return along the upper trail in reverse.
        await move('forward', -9.5);
        await move('far', -10.5);
        await move('back', -20);
        await sample('return', [2]);
        await move('back', -28);
        await sample('middle', [2, 1]);
        await move('back', -36);
        const g = await sample('chorus', [2, 1, 0]);
        assert.ok(g.puzzle.singing && g.ducks.every((d) => d.sing > 0));
        await page.keyboard.press('Space');
        await advance(24);
        assert.ok(!(await sample('whistle', [2, 1, 0])).puzzle.singing);
        await move('forward', -14);
        const back = await sample('revisit', [2, 1, 0]);
        assert.deepEqual(back.puzzle.rings, g.puzzle.rings);
        await move('near', -1.75);
        await finish('detour', [2, 1, 0]);
      } else {
        await climb();
        const first = await sample('chime', [0]);
        assert.ok(first.player.y > 0.5);
        await press('pause');
        await press(width === 390 ? 'recover' : 'retry');
        await advance(60);
        const restored = await sample('restart', width === 390 ? [0] : []);
        assert.equal(restored.player.x, -50);
        await page.waitForSelector('#chapter', { state: 'hidden' });
        await climb();
        await move('forward', -28);
        await sample('middle', [0, 1]);
        await move('forward', -20);
        const g = await sample('chorus', [0, 1, 2]);
        assert.ok(g.puzzle.singing && g.ducks.every((d) => d.sing > 0));
        await advance(420);
        assert.ok(!(await sample('listen', [0, 1, 2])).puzzle.singing);
        await move('forward', -14);
        await move('near', -1.75);
        await finish('detour', [0, 1, 2]);
      }
      await press('next');
      await advance(60);
      assert.equal((await read()).mode, 'title');
      assert.ok(!new URL(page.url()).searchParams.has('bay'));
      await checkSave();
      await photo('cover');
      await press('bay');
      assert.ok(new URL(page.url()).searchParams.has('bay'));
      await advance(60);
      await sample('from-cover', []);
      await press('pause');
      await press('coverBtn');
      await checkSave();
      await press('start');
      await advance(48);
      const g = await read();
      assert.equal(g.level.id, 6);
      assert.equal(g.puzzle.delivered, 2);
      await checkSave();
      assert.deepEqual(errors, []);
      const report = { browser: browser.version(), width, height, touch, samples, resumed: g.save, errors };
      fs.writeFileSync(dir + '/run-' + width + '.json', JSON.stringify(report, null, 2) + '\n');
      console.log('PASS bay', width, height);
    } catch (e) {
      console.log(width, errors, await page.evaluate(() => window.readGame?.().player));
      await photo('failure');
      throw e;
    } finally {
      await context.close();
    }
  }
});
