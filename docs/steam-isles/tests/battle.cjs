// Drive the public entry with actual keyboard events. Only the browser frame
// clock is stepped. The game exposes immutable observations under ?inspect.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { run } = require('./browser.cjs');

function player(s) {
  const unit = s.units.find(u => u.id === s.active);
  assert.equal(unit?.team, s.team, 'Player must control a member of their selected team');
  return unit;
}

function kickoff(s, team) {
  assert.equal(s.screen, 'play');
  assert.equal(s.team, team);
  assert.ok(s.time >= 0 && s.time <= .21, 'The new match still has an old clock');
  assert.equal(s.shots, 0);
  assert.equal(s.dashes, 0);
  assert.equal(s.winner, null);
  assert.equal(new Set(s.units.map(u => u.id)).size, 6);
  for (const side of ['duck', 'bear'])
    assert.equal(s.units.filter(u => u.team === side && u.hp > 0).length, 3);
  const forward = team === 'duck' ? 1 : -1;
  assert.ok(Math.cos(player(s).yaw) * forward > .99, 'Incorrect starting orientation');
}

run(async ({ browser, url, evidence }) => {
  const errors = [], samples = [];
  const target = url + (url.includes('?') ? '&' : '?') + 'inspect';
  async function check(width, height, desktop) {
    const context = await browser.newContext({
      viewport: { width, height }, deviceScaleFactor: 1, hasTouch: !desktop, isMobile: !desktop,
    });
    const page = await context.newPage();
    const key = page.keyboard;
    page.on('pageerror', e => errors.push(e.stack || e.message));
    page.on('console', e => { if (e.type() === 'error') errors.push(e.text()); });
    page.on('response', res => { if (res.status() >= 400) errors.push(res.status() + ' ' + res.url()); });
    page.on('requestfailed', req => errors.push(req.url() + ' ' + req.failure()?.errorText));
    await page.addInitScript(() => {
      const pending = new Map();
      let serial = 0, now;
      window.requestAnimationFrame = cb => { pending.set(++serial, cb); return serial; };
      window.cancelAnimationFrame = id => pending.delete(id);
      window.battleFrames = count => {
        for (let i = 0; i < count; i++) {
          now = now === undefined ? performance.now() : now + 100;
          for (const id of [...pending.keys()]) {
            const cb = pending.get(id);
            pending.delete(id);
            cb?.(now);
          }
        }
        return window.bayState();
      };
    });
    const frames = (count = 1) => page.evaluate(n => window.battleFrames(n), count);
    async function ready() {
      await page.waitForFunction(() => typeof window.bayState === 'function', null,
        { polling: 50, timeout: 20000 });
      assert.equal((await frames(2)).mode, 'brawl');
      const state = await press('ArrowDown');
      assert.equal(state.mode, 'castle');
      assert.equal(state.screen, 'team');
      assert.ok(['duck', 'bear'].includes(state.team));
      return state;
    }
    async function press(...keys) {
      for (const name of keys) await key.press(name);
      return frames();
    }
    async function shot(label, screen) {
      const name = 'v02-' + width + '-' + label;
      const state = await frames(0);
      const layout = await page.evaluate(() => {
        const doc = document.documentElement;
        return {
          width: innerWidth, height: innerHeight,
          overflowX: doc.scrollWidth - innerWidth, overflowY: doc.scrollHeight - innerHeight,
          canvas: [...document.querySelectorAll('canvas')].some(canvas => {
            const r = canvas.getBoundingClientRect();
            return canvas.width > 0 && canvas.height > 0 && r.width > 0 && r.height > 0;
          }),
        };
      });
      samples.push({ name, layout, ...state });
      await page.screenshot({ path: path.join(evidence, name + '.png'), timeout: 15000 });
      assert.equal(state.screen, screen, name);
      assert.ok(Math.abs(layout.width - width) <= 1 && Math.abs(layout.height - height) <= 1,
        name + ' viewport mismatch: ' + JSON.stringify(layout));
      assert.ok(layout.overflowX <= 1 && layout.overflowY <= 1, name + ' page overflows viewport');
      if (screen === 'play') assert.ok(layout.canvas, name + ' game canvas has no dimensions');
      return state;
    }
    async function kickoffClock() {
      const protectedStart = await frames(10);
      assert.ok(protectedStart.time > .5 && protectedStart.time < 2);
      assert.ok(protectedStart.units.every(u => u.hp > 0));
      const live = await frames(12);
      assert.ok(live.time >= 2 && live.screen === 'play');
      return live;
    }
    async function switchTeam() {
      assert.equal((await press('Escape')).screen, 'pause');
      assert.equal((await press('ArrowDown', 'ArrowDown', 'Enter')).screen, 'team');
    }
    try {
      await page.goto(target, { waitUntil: 'load' });
      const initial = await ready();
      await shot('team', 'team');
      if (!desktop) {
        kickoff(await press('Enter'), initial.team);
        await kickoffClock();
        await shot('play', 'play');
        await switchTeam();
        console.log('Keyboard entry and return passed', width, height);
        return;
      }

      assert.equal((await press('ArrowDown')).mode,'relay');
      if (initial.team === 'bear') await press('ArrowLeft');
      assert.equal((await press('ArrowRight')).team, 'bear');
      assert.equal((await press('ArrowLeft')).team, 'duck');
      kickoff(await press('Enter'), 'duck');
      await shot('countdown', 'play');
      const live = await kickoffClock();
      console.log('WebGL', live.gpu, 'draws', live.draws);
      const start = player(live);
      await key.down('w');
      await key.down('a');
      const turn = player(await frames(3));
      await key.up('a');
      const moving = player(await frames(3));
      await key.up('w');
      assert.ok(turn.yaw < -.05 && moving.x > start.x && moving.z < start.z,
        'W+A did not move diagonally');
      assert.ok(Math.abs(turn.yaw - moving.yaw) < .001, 'Released steering must not snap to an axis');
      await key.down('d');
      await key.down('s');
      const braking = player(await frames(4));
      await key.up('d');
      const reverse = player(await frames(4));
      await key.up('s');
      assert.ok(reverse.yaw > moving.yaw && reverse.x < braking.x, 'S+D did not reverse and turn');
      const dash = await press('Space');
      assert.equal(dash.dashes, live.dashes + 1);
      await key.down('ArrowRight');
      await key.down('ArrowUp');
      const diagonal = await frames(14);
      assert.ok(Math.cos(player(diagonal).aim + Math.PI / 4) > .96, 'Diagonal aim failed');
      assert.ok(diagonal.shots >= dash.shots + 2, 'Holding direction keys must repeat fire');
      await shot('action', 'play');
      await key.up('ArrowUp');
      await key.up('ArrowRight');
      // Start fresh so a relay or cooldown from keyboard play cannot mask mouse input.
      await press('Escape');
      kickoff(await press('ArrowDown', 'Enter'), 'duck');
      const fresh = await kickoffClock();
      const mouse = page.mouse;
      function aimed(s, x, y) {
        const angle = Math.atan2((y - s.aimOrigin.y) / .7, x - s.aimOrigin.x);
        assert.equal(s.active, fresh.active);
        assert.equal(player(s).yaw, player(fresh).yaw, 'Pointer turned the vehicle');
        assert.ok(Math.cos(player(s).aim - angle) > .999, 'Aim missed the projected pointer');
        assert.ok(Math.cos(s.renderedAim-angle) > .999, 'Rendered model did not turn with aim');
      }
      async function reticle(x, y) {
        const aim = page.locator('#aim');
        assert.ok(await aim.isVisible(), 'Pointer moved but the reticle was hidden');
        const box = await aim.boundingBox();
        assert.ok(Math.abs(box.x + box.width / 2 - x) < 1 && Math.abs(box.y + box.height / 2 - y) < 1,
          'Reticle did not follow the mouse in CSS pixels');
      }
      // Reproduce an overlay intercepting the event instead of the WebGL canvas.
      async function hitLayer(id, x, y) {
        const hit = await page.evaluate(([id,x,y]) =>
          document.getElementById(id).contains(document.elementFromPoint(x,y)), [id,x,y]);
        assert.ok(hit, 'Expected the mouse to hit #' + id);
      }
      const hud = await page.addStyleTag({ content: '#play { pointer-events: auto !important }' });
      await hitLayer('play', 720, 550);
      await mouse.move(720, 550);
      const hover = await frames();
      aimed(hover, 720, 550);
      await reticle(720, 550);
      assert.equal(hover.shots, 0);
      await mouse.click(720, 550); // Press and release before the next frame.
      const single = await frames();
      const ball = single.orbs.find(b => b.owner === single.active);
      assert.ok(ball, 'Left click did not create a player ball');
      assert.ok(Math.cos(Math.atan2(ball.dz,ball.dx)-single.renderedAim) > .999,
        'Ball did not follow the visible model');
      assert.equal((await frames(5)).shots, 1);
      await hud.evaluate(el => el.remove());
      const fx = await page.addStyleTag({ content: '#fx { pointer-events: auto !important }' });
      await hitLayer('fx', 720, 550);
      await mouse.down();
      aimed(await frames(2), 720, 550);
      await mouse.move(440, 170);
      const stream = await frames(5);
      aimed(stream, 440, 170);
      await reticle(440, 170);
      assert.ok(stream.shots >= 3, 'Held left button must repeat fire');
      await shot('mouse-aim','play');
      await key.down('ArrowDown');
      assert.ok(Math.sin(player(await frames()).aim) > .999, 'Arrow key must override mouse');
      await key.up('ArrowDown');
      await key.down('f');
      const front = player(await frames());
      assert.ok(Math.cos(front.aim - front.yaw) > .999, 'F must override mouse');
      await key.up('f');
      await mouse.up();
      const released = await frames(0);
      assert.equal((await frames(6)).shots, released.shots, 'Release must stop fire');
      await fx.evaluate(el => el.remove());
      const overlay = await page.evaluateHandle(() => {
        const layer = document.createElement('div');
        layer.id = 'test-overlay';
        layer.style.cssText = 'position:fixed;inset:0;z-index:9999;pointer-events:auto';
        return document.body.appendChild(layer);
      });
      await hitLayer('test-overlay', 835, 475);
      await mouse.move(835, 475);
      await mouse.down();
      const dragging = await frames();
      aimed(dragging, 835, 475);
      await reticle(835, 475);
      assert.equal(dragging.shots, released.shots + 1);
      await mouse.move(-20, 475);
      assert.equal((await frames(6)).shots, dragging.shots, 'Leaving the window retained fire');
      await mouse.up();
      await overlay.evaluate(el => el.remove());
      await mouse.move(640, 330);
      const returned = await frames(6);
      await reticle(640, 330);
      aimed(returned, 640, 330);
      assert.equal(returned.shots, dragging.shots, 'Re-entry without a new press fired again');
      await mouse.down();
      const held = await frames();
      assert.equal(held.shots, returned.shots + 1);
      assert.equal((await press('Escape')).screen, 'pause');
      assert.equal((await press('Escape')).screen, 'play');
      assert.equal((await frames(6)).shots, held.shots, 'Resume kept a stale left button');
      await mouse.up();
      await key.down('Tab');
      assert.equal((await frames()).tab, true);
      await shot('score', 'play');
      await key.up('Tab');
      assert.equal((await frames()).tab, false);

      const pause = await press('Escape');
      assert.equal(pause.screen, 'pause');
      assert.equal((await frames(3)).time, pause.time, 'Pause advanced the clock');
      await shot('pause', 'pause');
      const resumed = await press('Escape');
      assert.equal(resumed.screen, 'play');
      assert.ok((await frames(2)).time > pause.time);
      await press('Escape');
      kickoff(await press('ArrowDown', 'Enter'), 'duck');
      await switchTeam();
      assert.equal((await press('ArrowRight')).team, 'bear');
      kickoff(await press('Enter'), 'bear');
      await kickoffClock();
      await key.down('w');
      const bearStart = player(await frames(0));
      assert.ok(player(await frames(6)).x < bearStart.x, 'Bear team should face left');
      await key.up('w');
      await key.down('ArrowLeft');
      await frames(5);
      let state = await shot('bear', 'play');
      // End naturally via team victory or time. Batch frames to reduce IPC,
      // leaving the 60 Hz simulation, rendering and damage logic intact.
      for (let batch = 0; batch < 70 && state.screen === 'play'; batch++) state = await frames(12);
      await key.up('ArrowLeft');
      assert.equal(state.screen, 'result', 'No result after a full round');
      assert.ok(['duck', 'bear', 'draw'].includes(state.winner));
      assert.ok(state.time >= 2 && state.time <= 77.1);
      await shot('result', 'result');
      kickoff(await press('Enter'), 'bear');
      await page.reload({ waitUntil: 'load' });
      await ready();
      console.log('3v3 complete', state.winner, state.time, 'seconds, shots', state.shots);
    } finally {
      await context.close();
    }
  }

  try {
    await check(1366, 768, true);
    await check(844, 390, false);
    await check(390, 844, false);
    assert.deepEqual(errors, []);
  } finally {
    fs.writeFileSync(path.join(evidence, 'v02-battle.json'), JSON.stringify({ errors, samples }, null, 2));
    if (errors.length) console.error(errors);
  }
}).catch(error => { console.error(error); process.exitCode = 1; });
