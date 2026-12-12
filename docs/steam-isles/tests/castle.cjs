// Exercise the public controller with real keyboard events. Only advance the
// browser's animation clock, never teleport a driver or modify match state.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { run } = require('./browser.cjs');

const sides = ['duck', 'bear'];
const byTeam = (items, side) => items.find(item => item.team === side);
const driver = (s, id = s.active) => s.units.find(unit => unit.id === id);
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function newRound(s, team) {
  assert.equal(s.mode, 'castle');
  assert.equal(s.screen, 'play');
  assert.equal(s.team, team);
  assert.equal(driver(s).team, team);
  assert.ok(s.time <= .2 && !s.winner && !s.shots && !s.dashes);
  assert.equal(s.forts.length, 2);
  assert.equal(s.bases.length, 2);
  for (const side of sides) {
    const fort = byTeam(s.forts, side), base = byTeam(s.bases, side);
    assert.ok(fort.maxHp > 0 && fort.hp === fort.maxHp && fort.r > 0);
    assert.ok(base.online && base.r > 0);
    const members = s.units.filter(u => u.team === side);
    assert.equal(members.length, 3);
    assert.ok(members.every(u => u.hp > 0 && u.returns === 0 && !u.respawn));
  }
}

run(async ({ browser, url, evidence }) => {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
  const key = page.keyboard, errors = [], samples = [], events = [];
  page.on('pageerror', e => errors.push(e.stack || e.message));
  page.on('console', e => { if (e.type() === 'error') errors.push(e.text()); });
  page.on('requestfailed', req => errors.push(req.url() + ' ' + req.failure()?.errorText));
  page.on('response', res => { if (res.status() >= 400) errors.push(res.status() + ' ' + res.url()); });
  await page.addInitScript(() => {
    const pending = new Map();
    let serial = 0, now;
    window.requestAnimationFrame = cb => { pending.set(++serial, cb); return serial; };
    window.cancelAnimationFrame = id => pending.delete(id);
    window.castleFrames = count => {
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
  const frames = (n = 1) => page.evaluate(count => window.castleFrames(count), n);
  async function press(...keys) {
    for (const name of keys) await key.press(name);
    return frames();
  }
  async function shot(label) {
    const s = await frames(0);
    const name = 'v03-' + label;
    samples.push({ name, ...s });
    await page.screenshot({ path: path.join(evidence, name + '.png'), timeout: 15000 });
    assert.ok(await page.evaluate(() => {
      const root = document.documentElement;
      return root.scrollWidth <= innerWidth + 1 && root.scrollHeight <= innerHeight + 1;
    }), name + ' overflows the viewport');
    return s;
  }

  try {
    const target = new URL(url);
    target.searchParams.set('inspect', '');
    target.searchParams.set('seed', '123');
    await page.goto(target.href, { waitUntil: 'load' });
    await page.waitForFunction(() => typeof window.bayState === 'function', null,
      { polling: 50, timeout: 20000 });
    assert.equal((await frames(2)).mode, 'brawl');
    const first = await press('ArrowDown');
    assert.equal(first.screen, 'team');
    assert.equal(first.mode, 'castle');
    assert.equal(first.team, 'duck');
    await shot('team');
    assert.equal((await press('ArrowDown')).mode, 'relay');
    assert.equal((await press('ArrowRight')).team, 'bear');
    assert.equal((await press('ArrowUp')).mode, 'castle');
    newRound(await press('Enter'), 'bear');
    await shot('bear');
    await press('Escape');
    assert.equal((await press('ArrowDown', 'ArrowDown', 'Enter')).screen, 'team');
    await press('ArrowLeft');
    newRound(await press('Enter'), 'duck');
    const warmup = await frames(10);
    assert.ok(warmup.time > 0 && warmup.time < 2);
    assert.match(await page.locator('time').innerText(), /0?1:30/);
    await frames(21);
    const frozen = await press('Escape');
    assert.equal(frozen.screen, 'pause');
    const paused = await frames(4);
    for (const field of ['time', 'units', 'bases', 'forts']) assert.deepEqual(paused[field], frozen[field]);
    await shot('pause');
    assert.equal((await press('Escape')).screen, 'play');
    assert.ok((await frames(2)).time > paused.time);
    await press('Escape');
    const start = await press('ArrowDown', 'Enter');
    newRound(start, 'duck');
    await shot('opening');
    console.log('Castle seed 123, renderer', start.gpu, 'draws', start.draws);

    // Approach the middle of the bay, then let this round resolve on its own.
    let state = await frames(21);
    await key.down('w');
    for (let i = 0; i < 28 && driver(state).x < -.75; i++) state = await frames();
    await key.up('w');
    assert.ok(driver(state).x > driver(start).x + 1, 'No driving after the countdown');
    await shot('field');
    await key.down('Tab');
    assert.equal((await frames()).tab, true);
    assert.ok(await page.locator('#modal table').isVisible(), 'Missing live scoreboard');
    await shot('scores');
    await key.up('Tab');
    state = await frames();
    assert.equal(state.tab, false);

    const moved = new Set(), fallen = new Set(), waiting = new Map(), captured = new Set();
    const lostCamp = new Map();
    async function once(label) {
      if (captured.has(label)) return;
      captured.add(label);
      await shot(label);
    }
    // Sample pending returns more closely near zero. An offline camp can
    // legitimately cancel a countdown before it finishes.
    for (let batch = 0; batch < 500; batch++) {
      for (const side of sides) {
        const base = byTeam(state.bases, side), fort = byTeam(state.forts, side);
        assert.equal(distance(base, byTeam(start.bases, side)), 0, 'Camp moved with its castle');
        if (distance(fort, byTeam(start.forts, side)) > .05) moved.add(side);
        assert.ok(fort.hp >= 0 && fort.hp <= fort.maxHp);
        assert.equal(base.online, fort.hp > 0);
        if (fort.hp < fort.maxHp) await once('damage');
        if (!base.online && !fallen.has(side)) {
          fallen.add(side);
          events.push({ type: 'fall', side, time: state.time });
          await once('fallen');
        }
      }
      for (const u of state.units) {
        const base = byTeam(state.bases, u.team);
        const prior = waiting.get(u.id);
        const mine = u.id === start.active;
        if (!base.online) {
          assert.ok(!(u.respawn > 0), 'Respawn continued after the castle fell');
          if (!lostCamp.has(u.id)) lostCamp.set(u.id, u.returns);
          assert.equal(u.returns, lostCamp.get(u.id), 'Returned to a disabled camp');
          waiting.delete(u.id);
          continue;
        }
        if (mine) assert.equal(state.active, u.id, 'Castle mode must keep the original driver');
        if (u.respawn > 0) {
          assert.ok(!u.hp && u.respawn <= 4.01);
          if (!prior) {
            assert.ok(u.respawn >= 3.35, 'Expected a four second respawn countdown');
            waiting.set(u.id, { due: state.time + u.respawn, count: u.returns });
            events.push({ type: 'out', id: u.id, time: state.time, left: u.respawn });
            await once(mine ? 'driver-out' : 'out');
          } else assert.ok(Math.abs(state.time + u.respawn - prior.due) < .04);
        } else if (prior) {
          assert.equal(u.returns, prior.count + 1);
          assert.ok(Math.abs(state.time - prior.due) < .14, 'Unexpected return time');
          assert.ok(u.hp > 0 && u.shield <= 2.01);
          // Bots can end protection early by firing. Our driver stays idle.
          if (mine) assert.ok(u.shield >= 1.83, 'Missing spawn protection');
          assert.ok(distance(u, base) <= base.r + .5, 'Respawn was outside the camp');
          waiting.delete(u.id);
          events.push({ type: 'return', id: u.id, time: state.time, shield: u.shield });
          await once(mine ? 'driver-return' : 'return');
        }
      }
      if (state.screen !== 'play') break;
      const due = Math.min(...[...waiting.values()].map(w => w.due));
      state = await frames(Math.max(1, Math.min(6, Math.floor((due - state.time) * 10))));
    }
    await shot('result');
    assert.ok(events.some(e=>e.type==='return' && e.id===start.active),'Expected an actual player revival');
    assert.ok(fallen.size, 'Expected at least one disabled camp');
    assert.deepEqual(moved, new Set(sides), 'Both castles should move independently of their camps');
    assert.equal(state.screen, 'result');
    assert.ok(state.time > 2 && state.time <= 92.1);
    assert.ok([...sides, 'draw'].includes(state.winner));
    console.log('Castle result', state.time, state.winner, 'returns', state.units.map(u => u.returns),
      'fallen', [...fallen], 'driver events', events.filter(e => e.id === start.active));
    newRound(await press('Enter'), 'duck');
    // Fire from spawn, then drive to the centre and hit the moving blue fort.
    await page.mouse.move(1120,355);
    await frames(21);
    await shot('range');
    await page.mouse.click(1120,355);
    await key.down('w');
    for (let i=0;i<28 && driver(await frames(0)).x < -.75;i++) await frames();
    await key.up('w');
    await page.mouse.move(1110,365);
    await page.mouse.down();
    const attack = await frames(28);
    await page.mouse.up();
    await shot('attack');
    assert.ok(driver(attack).siege > 0,'Player shots should damage the blue castle');
    const blue = byTeam(attack.forts,'bear');
    assert.ok(blue.hp < blue.maxHp);
    assert.ok((await page.locator('#score .bear b').innerText()).includes(String(blue.hp)));
    assert.deepEqual(errors, []);
  } finally {
    fs.writeFileSync(path.join(evidence, 'v03-castle.json'), JSON.stringify({ samples, events, errors }, null, 2));
    if (errors.length) console.error(errors);
    await page.close();
  }
}).catch(error => { console.error(error); process.exitCode = 1; });
