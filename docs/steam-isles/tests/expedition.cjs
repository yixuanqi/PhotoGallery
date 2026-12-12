// Real keyboard events navigate all four modes. Only the animation clock is
// advanced manually, without editing any driver, opponent or wave state.
const assert = require('node:assert/strict');
const path = require('node:path');
const { run } = require('./browser.cjs');

function selection(state, mode, team, mapId, model) {
  assert.deepEqual([state.mode, state.team, state.mapId, state.model], [mode, team, mapId, model]);
}

function opening(state, ...choice) {
  selection(state, ...choice);
  assert.equal(state.screen, 'play');
  const driver = state.units.find(u => u.id === state.active);
  assert.equal(driver.team, state.team);
  assert.equal(driver.model, state.model);
  assert.equal(driver.maxHp, { standard:100, swift:80, heavy:140 }[driver.model]);
  assert.equal(driver.hp, driver.maxHp);
  assert.equal(state.forts.length, state.mode === 'castle' ? 2 : 0);
  assert.equal(state.bases.length, state.mode === 'castle' ? 2 : 0);
  assert.equal(state.shots, 0);
  assert.equal(state.orbs.length, 0);
  assert.ok(!state.echo && !state.echoCooldown && !state.winner);
  if (state.mode === 'survival') assert.equal(state.wave, 1);
}

run(async ({ browser, url, evidence }) => {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const key = page.keyboard, errors = [];
  page.on('pageerror', e => errors.push(e.stack || e.message));
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  await page.addInitScript(() => {
    let serial = 0, now = performance.now();
    const pending = new Map();
    window.requestAnimationFrame = cb => { pending.set(++serial, cb); return serial; };
    window.cancelAnimationFrame = id => pending.delete(id);
    window.expeditionFrames = count => {
      for (let i = 0; i < count; i++) {
        now += 100;
        for (const [id, cb] of [...pending]) if (pending.delete(id)) cb(now);
      }
      return window.bayState();
    };
  });
  const frames = (n = 1) => page.evaluate(count => window.expeditionFrames(count), n);
  async function press(...keys) {
    for (const name of keys) await key.press(name);
    return frames();
  }
  const snap = name => page.screenshot({ path: path.join(evidence, 'v05-' + name + '.png') });
  const click = async action => {
    const box = await page.locator('[data-pick='+action+']').boundingBox();
    await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
    return frames();
  };
  const target = new URL(url);
  target.searchParams.set('inspect', '');
  target.searchParams.set('seed', '123');
  await page.goto(target.href);
  await page.waitForFunction(() => typeof window.bayState === 'function', null, { polling: 50 });

  assert.equal((await frames(2)).mode, 'brawl');
  const initial = await press('ArrowDown');
  assert.equal(initial.screen, 'team');
  selection(initial, 'castle', 'duck', 'bay', 'standard');
  await snap('bay-team');
  const orchard = ['castle', 'bear', 'orchard', 'swift'];
  selection(await press('ArrowRight', 'z', 'x'), ...orchard);
  assert.equal((await frames()).renderedMap,'orchard');
  await snap('orchard-team');
  opening(await press('Enter'), ...orchard);
  await frames(29);
  await snap('orchard');
  // Z and X are menu choices only. Switching modes must remove both forts.
  selection(await press('z', 'x'), ...orchard);
  const menu = await press('Escape', 'ArrowUp', 'Enter');
  assert.equal(menu.screen, 'team');
  selection(menu, ...orchard);

  const snow = ['survival', 'duck', 'snow', 'heavy'];
  assert.equal((await press('ArrowUp')).mode, 'brawl');
  selection(await press('ArrowUp'), 'survival', 'bear', 'orchard', 'swift');
  selection(await press('ArrowLeft', 'z', 'x'), ...snow);
  await snap('snow-team');
  opening(await press('Enter'), ...snow);
  const wave = await frames(29);
  assert.equal(wave.wave, 1);
  assert.equal(wave.renderedMap,'snow');
  const live = wave.units.filter(u => u.hp > 0);
  assert.equal(live.filter(u => u.team === wave.team).length, 1);
  assert.equal(live.filter(u => u.team !== wave.team).length, 1);
  await snap('snow');

  await key.down('w');
  await key.down('f');
  const moving = await frames(13);
  await key.up('w');
  await key.up('f');
  assert.ok(moving.shots > 0);
  const replay = await press('q');
  assert.ok(replay.echo && replay.echo.team === replay.team && replay.renderedEcho);
  await frames(4);
  await snap('survival-echo');
  const paused = await press('Escape');
  assert.equal(paused.screen, 'pause');
  const still = await frames(8);
  for (const field of ['time', 'wave', 'units', 'echo', 'echoCooldown']) {
    assert.deepEqual(still[field], paused[field]);
  }
  opening(await press('ArrowDown', 'Enter'), ...snow);
  assert.equal((await press('Escape', 'ArrowUp', 'Enter')).screen, 'team');

  // Wrap both selectors, exercise the forward mode cycle, then verify that
  // the new round starts on the original map without stale challenge state.
  const relay = ['relay', 'duck', 'bay', 'standard'];
  assert.equal((await press('ArrowDown')).mode, 'brawl');
  selection(await press('ArrowDown'), 'castle', 'duck', 'snow', 'heavy');
  selection(await press('z', 'x'), 'castle', 'duck', 'bay', 'standard');
  selection(await press('ArrowDown'), ...relay);
  assert.equal((await press('ArrowDown')).mode, 'survival');
  selection(await press('ArrowUp'), ...relay);
  opening(await press('Enter'), ...relay);
  await frames(35);
  const classic = await press('q');
  assert.ok(!classic.echo && !classic.renderedEcho);
  assert.equal(classic.units.filter(u => u.hp).length, 6);
  assert.equal(classic.renderedMap,'bay');

  // Drive a real two-wave challenge, then let the second wave finish the run.
  await press('Escape','ArrowUp','Enter');
  await click('survival');
  await click('model');
  await click('model');
  const challenge = ['survival','duck','bay','heavy'];
  opening(await click('start'),...challenge);
  await frames(19);
  await key.down('w');
  await key.down('f');
  let battle = await frames(20);
  await key.up('w');
  for(let i=0;i<30 && !battle.intermission;i++) battle=await frames(4);
  await key.up('f');
  assert.equal(battle.cleared,1);
  assert.equal(battle.incoming.length,2);
  assert.equal(battle.units[battle.active].points,1);
  assert.equal(battle.units[battle.active].hp,140);
  assert.ok(battle.intermission>0 && !battle.orbs.length);
  await snap('rest');
  const pausedRest=await press('Escape');
  assert.equal((await frames(10)).intermission,pausedRest.intermission);
  await press('Escape');
  battle=await frames(32);
  assert.equal(battle.wave,2);
  assert.equal(battle.units.filter(u=>u.hp>0).length,3);
  await snap('wave2');
  for(let i=0;i<12 && battle.screen==='play';i++) battle=await frames(60);
  assert.equal(battle.screen,'result');
  assert.equal(battle.reason,'survival');
  assert.equal(battle.units[battle.active].hp,0);
  await snap('result');
  assert.match(await page.locator('#info').innerText(),/1 波/);
  await press('Escape');
  assert.match(await page.locator('.lesson').innerText(),/1 波/);
  await press('x');
  assert.match(await page.locator('.lesson').innerText(),/0 波/);
  console.log('Real wave cleared, repair, pause, wave 2, result and separate best records passed.');
  assert.deepEqual(errors, []);
  console.log('Orchard, snow, all vehicle selections, solo first wave, echo, pause, restart and relay reset passed.');
}).catch(error => { console.error(error); process.exitCode = 1; });
