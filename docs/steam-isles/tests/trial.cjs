// Only the animation clock is controlled. Movement, casting and all progression
// go through browser input. The inspect endpoint returns snapshots only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { run } = require('./browser.cjs');

run(async ({ browser, url, evidence }) => {
  const errors = [], samples = [];
  async function open(width, height, touch = false) {
    const context = await browser.newContext({
      viewport: { width, height }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch,
    });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.stack || error.message));
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    page.on('response', res => { if (res.status() >= 400) errors.push(res.status() + ' ' + res.url()); });
    page.on('requestfailed', req => errors.push(req.url() + ' ' + req.failure()?.errorText));
    await page.addInitScript(() => {
      const pending = new Map();
      let next = 0, now;
      window.requestAnimationFrame = cb => { pending.set(++next, cb); return next; };
      window.cancelAnimationFrame = id => pending.delete(id);
      window.renderFrames = count => {
        for (let i = 0; i < count; ++i) {
          now = now === undefined ? performance.now() : now + 100;
          const batch = [...pending.keys()];
          for (const id of batch) {
            const cb = pending.get(id);
            pending.delete(id);
            if (cb) cb(now);
          }
        }
        return window.trialState?.();
      };
    });
    const frames = (count = 1) => page.evaluate(n => window.renderFrames(n), count);
    async function ready() {
      await page.waitForFunction(() => typeof window.trialState === 'function', null,
        { polling: 50, timeout: 20000 });
      const state = await frames(2);
      assert.equal(state.screen, 'cover');
      assert.ok(await page.evaluate(() => document.querySelector('#scene')?.width > 0));
    }
    async function shot(name) {
      const state = await frames(0);
      const dom = await page.evaluate(() => ({
        screen: document.body.dataset.screen,
        overflow: document.documentElement.scrollWidth - innerWidth,
      }));
      assert.equal(dom.screen, state.screen);
      assert.ok(dom.overflow <= 1, name + ' horizontal overflow');
      samples.push({ name, width, height, ...state });
      await page.screenshot({ path: path.join(evidence, name + '.png'), timeout: 15000 });
      return state;
    }
    async function click(id) {
      await page.evaluate(id => {
        const el = document.getElementById(id);
        if (!el || !el.getClientRects().length || el.disabled) throw Error('Unavailable control #' + id);
        el.click();
      }, id);
      return frames();
    }
    await page.goto(url + 'trial.html?inspect', { waitUntil: 'load' });
    await ready();
    return { page, context, frames, ready, shot, click };
  }

  async function desktop() {
    const { page, context, frames, ready, shot, click } = await open(1366, 768);
    const key = page.keyboard;
    async function until(label, done, limit, batch = 1) {
      let state = await frames(0);
      for (let i = 0; i < limit && state.screen === 'play' && !done(state); i += batch) {
        state = await frames(batch);
      }
      assert.ok(done(state), label + ' stalled at ' + JSON.stringify(state));
      return state;
    }
    async function reach(x) {
      await key.down('w');
      await until('Drive to ' + x, s => s.p.x >= x, 85);
      await key.up('w');
      return frames(9); // Include the real coast after releasing the throttle.
    }
    const cover = await shot('cover');
    console.log('Renderer', cover.gpu, 'draws', cover.draws);
    const bestText = () => page.locator('#best').textContent();
    const previous = await bestText();
    assert.equal((await click('start')).screen, 'play');
    await key.down('w');
    await key.down('a');
    const turning = await frames(4);
    await key.up('a');
    const diagonal = await frames(4);
    await key.up('w');
    assert.ok(turning.p.yaw < -.1 && diagonal.p.x > turning.p.x && diagonal.p.z < turning.p.z);
    assert.equal(turning.p.yaw, diagonal.p.yaw, 'Releasing turn must preserve heading');
    await frames(9);
    await key.down('s');
    await key.down('d');
    const reversing = await frames(5);
    await key.up('d');
    await key.up('s');
    assert.ok(reversing.p.yaw > diagonal.p.yaw && reversing.p.speed < 0);
    await key.press('Space');
    const boost = await frames();
    assert.ok(boost.p.burst > 0 && boost.p.pressure < 3);
    await key.press('e');
    assert.equal((await frames()).mode, 'replay');
    await until('Record history', s => s.ticks > 365, 60, 4);
    await key.press('q');
    assert.equal((await frames()).ghost, true);
    await shot('replay');
    await key.press('Escape');
    const paused = await frames();
    assert.equal(paused.screen, 'pause');
    assert.equal((await frames(6)).ticks, paused.ticks, 'Pause must freeze simulation');
    assert.equal((await click('resume')).screen, 'play');
    assert.equal((await click('pause')).screen, 'pause');
    const restart = await click('restart');
    assert.ok(restart.screen === 'play' && restart.stage === 0 && restart.ticks <= 12);
    if (restart.mode !== 'stay') { await key.press('e'); await frames(); }
    assert.equal((await frames(0)).mode, 'stay');

    const first = await reach(-6.5);
    assert.ok(Math.abs(first.p.x + 6) < .65);
    await shot('first-plate');
    const combat = await until('First plate', s => s.stage === 1, 45);
    assert.equal(combat.foes, 2);
    await key.down('f');
    await reach(-.8);
    await shot('clockwork');
    await until('Clockwork encounter', s => s.stage === 2, 180, 4);
    await key.up('f');
    const plateA = await reach(.5);
    assert.ok(Math.abs(plateA.p.x - 1) < .65);
    await key.press('q');
    assert.equal((await frames()).ghost, true);
    await shot('echo');
    const plateB = await reach(3.5);
    assert.ok(Math.abs(plateB.p.x - 4) < .65);
    await until('Paired plates', s => s.stage === 3, 35);
    await key.down('f');
    await frames(4);
    await shot('bellkeeper');
    await frames(12);
    await key.press('q'); // catch the first mist while firing
    assert.equal((await frames()).ghost, true);
    await frames(101);
    await key.press('q');
    const won = await until('Finish', s => s.screen === 'won', 680, 8);
    await key.up('f');
    assert.equal(won.outcome, 'won');
    assert.ok(won.p.hp > 0 && won.ticks < 110 * 120);
    await shot('won');
    const record = () => page.evaluate(() => JSON.parse(localStorage.getItem('steam-isles.trial.v1'))?.best);
    const time = await record();
    assert.ok(time > 0, 'Missing record after victory');
    const again = await click('again');
    assert.ok(again.stage === 0 && again.screen === 'play' && !again.ghost);
    await page.reload({ waitUntil: 'load' });
    await ready();
    assert.equal(await record(), time);
    assert.notEqual(await bestText(), previous, 'Cover did not show the saved best time');
    await context.close();
    console.log('Keyboard clear', won.ticks, 'ticks, HP', won.p.hp, 'saved best', time);
  }

  async function mobile(width, height) {
    const { page, context, frames, shot } = await open(width, height, true);
    const cdp = await context.newCDPSession(page);
    const send = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    const center = selector => page.locator(selector).evaluate(el => {
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      if (!r.width || !r.height || !el.contains(document.elementFromPoint(x, y))) {
        throw Error('Obstructed touch target #' + el.id);
      }
      return { x, y };
    });
    await shot('touch-cover-' + width);
    await send('touchStart', { id: 1, ...await center('#start') });
    await send('touchEnd');
    const start = await frames(2);
    assert.equal(start.screen, 'play');
    const left = { id: 1, ...await center('#leftStick') };
    const right = { id: 2, ...await center('#rightStick') };
    const gas = { ...left, y: left.y - 44 };
    await send('touchStart', left);
    await send('touchMove', gas);
    await send('touchStart', gas, right);
    const moved = await frames(6);
    assert.ok(moved.p.x > start.p.x + .35, 'Left thumb did not drive');
    assert.ok(moved.p.shot > 0, 'Right thumb did not cast');
    await shot('touch-drive-' + width);
    await send('touchEnd', right);
    const solo = await frames(5);
    assert.ok(solo.p.x > moved.p.x && !solo.p.shot, 'Release must preserve the other stick');
    await send('touchEnd');
    const stopped = await frames(10);
    assert.ok(Math.abs(stopped.p.speed) < .001 && !stopped.p.shot);
    await context.close();
    console.log('Dual touch', width, height, 'passed');
  }

  try {
    await desktop();
    await mobile(390, 844);
    await mobile(844, 390);
    assert.deepEqual(errors, []);
  } finally {
    fs.writeFileSync(path.join(evidence, 'trial.json'), JSON.stringify({ errors, samples }, null, 2));
    if (errors.length) console.error(errors);
  }
}).catch(error => { console.error(error); process.exitCode = 1; });
