// The two fingers use separate Chrome touch IDs. Only the game clock is controlled.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { run } = require('./browser.cjs');

run(async ({ browser, url, evidence }) => {
  const dir = evidence + '/touch';
  fs.mkdirSync(dir, { recursive: true });
  const journeys = [];
  for (const [width, height] of [
    [390, 844],
    [844, 390],
  ]) {
    const viewport = { width, height };
    const context = await browser.newContext({ viewport, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    const samples = [];
    const interactions = [];
    const errors = [];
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
      window.advanceTouch = (steps) => {
        while (steps > 0) {
          const n = Math.min(8, steps);
          now += (n * 1000) / 120;
          tick(now);
          steps -= n;
        }
      };
      document.addEventListener('pointerdown', (e) => {
        if (e.target.id === 'steer' && e.isTrusted) window.lastSteer = e.pointerId;
      });
    });

    const read = () => page.evaluate(() => readGame());
    const advance = (n) => page.evaluate((steps) => advanceTouch(steps), n);
    const send = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    const origin = { id: 1, x: 95, y: height - 102 };
    const drag = async (dx, dy) => {
      const tip = { id: 1, x: origin.x + dx, y: origin.y + dy };
      await send('touchStart', origin);
      await send('touchMove', tip);
      return tip;
    };
    const second = async (finger, button) => {
      const b = await page.locator('#' + button).boundingBox();
      const tap = { id: 2, x: b.x + b.width / 2, y: b.y + b.height / 2 };
      const { axis } = await read();
      await send('touchStart', finger, tap);
      await advance(8);
      // End just the second finger. An empty list would lift both thumbs.
      await send('touchEnd', tap);
      const g = await read();
      assert.deepEqual(g.axis, axis, button + ' interrupted steering');
      if (button === 'bubble') assert.ok(g.bubble);
      else assert.ok(g.ducks.every((d) => d.call > 0.8));
      interactions.push({ button, stick: g.axis, bubble: !!g.bubble, calls: g.ducks.map(d => d.call) });
    };
    const released = async (name) => {
      const { axis, mode } = await read();
      const captured = await page.evaluate(() => {
        if (!Number.isInteger(window.lastSteer)) throw Error('No trusted steering input');
        return document.querySelector('#steer').hasPointerCapture(window.lastSteer);
      });
      assert.deepEqual(axis, [0, 0, false], name);
      assert.ok(await page.evaluate(() => !document.querySelector('#stick.moving')), name);
      assert.equal(captured, false, name + ' retained pointer capture');
      if (name !== 'touchEnd') interactions.push({ release: name, axis, mode, captured });
    };
    const stop = async (type = 'touchEnd') => {
      await send(type);
      await released(type);
      await advance(60);
      assert.equal((await read()).player.speed, 0, type);
    };
    async function drive(dx, dy, reached) {
      await drag(dx, dy);
      for (let i = 0; i < 100; i++) {
        await advance(8);
        if (reached((await read()).player)) return stop();
      }
      throw Error('Touch route stalled: ' + JSON.stringify((await read()).player));
    }
    async function snapshot(name, photo = false) {
      const g = await read();
      const { x, z, yaw } = g.player;
      const open = g.gates[0].open;
      samples.push({ name, x, z, yaw, open, axis: g.axis, save: g.save, mode: g.mode });
      assert.equal(g.ducks.length, 3);
      for (const [i, d] of g.ducks.entries()) {
        assert.ok(Number.isFinite(d.x + d.y + d.z) && d.stage === 0 && d.y === 0);
        if (i) assert.ok(g.ducks[i - 1].x - d.x > 1.099);
      }
      assert.equal(g.save.progress, g.progress);
      assert.deepEqual(g.save.skipped, g.skipped);
      if (photo) {
        await page.waitForSelector('#chapter', { state: 'hidden' });
        await page.screenshot({ path: dir + '/' + name + '-' + width + '.jpg', quality: 92 });
      }
      return g;
    }
    async function restore(skipped) {
      await page.reload();
      await page.tap('#start');
      await advance(48);
      const g = await snapshot(skipped ? 'restored' : 'cleared');
      assert.equal(g.level.id, 1);
      assert.ok(g.storageOK && g.player.x > -71 && g.progress === 1);
      assert.deepEqual(g.skipped, skipped ? [0] : []);
      assert.equal(g.gates[0].open, skipped ? 0 : 1);
    }
    try {
      await page.goto(url + '?inspect');
      await page.tap('#start');
      await advance(60);
      const start = await snapshot('start');
      const finger = await drag(32, -56);
      await advance(120);
      const moving = await read();
      assert.ok(moving.axis[0] > 0.4 && moving.axis[1] < -0.8 && moving.player.speed > 4);
      assert.ok(moving.player.x > start.player.x && moving.player.z < start.player.z);
      await second(finger, 'bubble');
      await second(finger, 'whistle');
      await advance(24);
      const diagonal = await snapshot('diagonal', true);
      assert.ok(diagonal.player.x > moving.player.x && diagonal.player.z < moving.player.z);
      await stop();
      await drag(0, -60);
      await advance(100);
      await stop('touchCancel');

      await drag(0, -60);
      await advance(60);
      await page.setViewportSize({ width: height, height: width });
      await page.waitForFunction(() => !document.querySelector('#stick.moving'));
      await advance(60);
      await released('rotation');
      assert.equal((await read()).player.speed, 0);
      await send('touchEnd');
      await page.setViewportSize(viewport);
      await page.waitForFunction((w) => innerWidth === w, width);
      await advance(60);

      // A second tab in the same context gives Chrome a real focus transition.
      await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: false });
      await drag(60, 0);
      await advance(80);
      const frozen = await read();
      assert.ok(frozen.axis[0] > 0.9);
      const away = await context.newPage();
      await away.bringToFront();
      await page.waitForFunction(() => readGame().mode === 'paused', null, { polling: 50 });
      await released('background');
      await advance(120);
      assert.equal((await read()).time, frozen.time);
      await page.bringToFront();
      await away.close();
      await send('touchEnd');
      await page.tap('#resume');
      await advance(60);
      assert.equal((await read()).player.speed, 0);
      await page.tap('#pause');
      await page.tap('#recover');
      await advance(60);

      await drive(0, -64, (p) => p.z < -12);
      await drive(64, 0, (p) => p.x > -75.6);
      const detour = await snapshot('detour', true);
      assert.ok(detour.player.z < -11.5 && Math.abs(detour.player.x + 75) < 0.4);
      await drive(64, 0, (p) => p.x > -70.4);
      assert.deepEqual((await snapshot('past')).skipped, [0]);
      await restore(true);
      await drive(-64, 0, (p) => p.x < -71);
      assert.ok((await read()).player.x > -72);
      await drive(0, -64, (p) => p.z < -12);
      await drive(-64, 0, (p) => p.x < -74.4);
      const back = await snapshot('return', true);
      assert.ok(back.player.z < -11.5 && Math.abs(back.player.x + 75) < 0.4);
      assert.deepEqual(back.skipped, [0]);
      await drive(-64, 0, (p) => p.x < -83.5);
      await drive(0, 64, (p) => p.z > -2.4);
      const again = await snapshot('origin');
      assert.ok(Math.hypot(again.player.x - start.player.x, again.player.z - start.player.z) < 0.5);
      const forward = await drag(64, 0);
      await advance(68);
      await second(forward, 'bubble');
      await advance(240);
      await stop();
      assert.equal((await read()).gates[0].open, 1);
      await restore(false);

      // On a hybrid device a touch release must not release a held hardware key.
      await page.keyboard.down('w');
      await drag(0, -64);
      await send('touchCancel');
      const held = (await read()).axis;
      assert.deepEqual(held, [1, 0, true]);
      interactions.push({ key: 'w', afterCancel: held });
      await page.keyboard.up('w');
      await released('hybrid');
      assert.deepEqual(errors, []);
      journeys.push({ width, height, samples, interactions, errors });
      console.log('PASS touch', width, height);
    } catch (e) {
      console.log(width, errors, samples, (await read()).player);
      await page.screenshot({ path: dir + '/failure-' + width + '.jpg' });
      throw e;
    } finally {
      await context.close();
    }
  }
  fs.writeFileSync(
    dir + '/touch.json',
    JSON.stringify({ browser: browser.version(), journeys }, null, 2) + '\n'
  );
});
