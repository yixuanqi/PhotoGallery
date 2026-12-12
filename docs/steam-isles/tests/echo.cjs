// Drive and issue orders through the public controls. Only the animation clock
// is stepped manually so even a shot from the first replay frame is observable.
const assert = require('node:assert/strict');
const path = require('node:path');
const { run } = require('./browser.cjs');

function squad(state, order) {
  assert.equal(state.order, order);
  const allies = state.units.filter(u => u.team === state.team && u.id !== state.active && u.hp);
  assert.deepEqual(allies.map(u => u.task), [order, order]);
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
    window.echoFrames = count => {
      for (let i = 0; i < count; i++) {
        now += 100;
        for (const [id, cb] of [...pending]) if (pending.delete(id)) cb(now);
      }
      return window.bayState();
    };
  });
  const frames = (n = 1) => page.evaluate(count => window.echoFrames(count), n);
  const snap = name => page.screenshot({ path: path.join(evidence, 'v04-' + name + '.png') });
  const target = new URL(url);
  target.searchParams.set('inspect', '');
  target.searchParams.set('seed', '123');
  await page.goto(target.href);
  await page.waitForFunction(() => typeof window.bayState === 'function', null, { polling: 50 });
  assert.equal((await frames()).mode, 'brawl');
  await key.press('ArrowDown');
  await key.press('Enter');
  const start = await frames(20);
  assert.equal(start.mode, 'castle');
  assert.ok(await page.locator('#tactics #echo').isVisible());
  assert.ok(await page.locator('#tactics #order').isVisible());
  squad(start, 'auto');

  await key.down('w');
  await key.down('ArrowRight');
  await frames(4);
  await key.press('q');
  assert.equal((await frames()).echo, null, 'Too little history to replay');
  await frames(8);
  await key.up('w');
  await frames(14);
  await key.up('ArrowRight');
  const recorded = await frames(3);
  const origin = start.units[start.active];
  assert.ok(recorded.units[start.active].x > origin.x + 5 && recorded.shots > 1);

  await key.press('q');
  const first = await frames();
  assert.ok(first.renderedEcho && first.echo && first.echo.team === start.team);
  assert.ok(Math.abs(first.echo.x - origin.x) < 1 && first.echo.duration > 2.5);
  assert.ok(first.echoCooldown > 11 && first.echoCooldown <= 12);
  const moving = await frames(5);
  assert.ok(moving.echo.x > first.echo.x + 1.5, 'The clone must follow the recorded drive');
  assert.ok(moving.orbs.some(b => b.echo && b.team === start.team && b.dx > .99),
    'The clone must replay the recorded shots after the key was released');
  assert.equal(moving.shots, recorded.shots);
  await snap('echo');

  await key.down('e');
  squad(await frames(3), 'attack');
  await key.down('e'); // auto-repeat while held must not advance another order
  squad(await frames(3), 'attack');
  await key.up('e');
  await key.press('Escape');
  const frozen = await frames();
  assert.equal(frozen.screen, 'pause');
  const paused = await frames(8);
  for (const field of ['time','echo','order','echoCooldown']) assert.deepEqual(paused[field], frozen[field]);
  await key.press('Escape');
  await key.press('e');
  const defending = await frames(4);
  squad(defending, 'defend');
  assert.ok(defending.echo.remaining < frozen.echo.remaining);
  await frames(20);
  await snap('defend');
  await key.press('q');
  const cooling = await frames();
  assert.equal(cooling.echo, null);
  assert.equal(cooling.renderedEcho, false);
  assert.ok(cooling.echoCooldown > 0 && cooling.echoCooldown < first.echoCooldown - 3);
  await key.press('e');
  squad(await frames(3), 'auto');

  await key.press('e');
  await frames();
  await key.press('Escape');
  await key.press('ArrowDown');
  await key.press('Enter');
  const reset = await frames();
  squad(reset, 'auto');
  assert.equal(reset.echoCooldown, 0);
  assert.equal(reset.echo, null);
  // Drive through midfield, back out and call the squad while the echo
  // re-enters the far half. The real driver has already stopped firing.
  await frames(19);
  await key.down('w');
  await key.down('f');
  await key.press('Space');
  await frames(27);
  await key.up('w');
  await key.down('s');
  await frames(8);
  await key.up('f');
  await frames(5);
  await key.press('e');
  await key.press('q');
  const approach = await frames(10);
  await key.up('s');
  assert.equal(approach.joint, false);
  const strike = await frames(14);
  squad(strike, 'attack');
  assert.ok(strike.joint && strike.echo.x>0 && strike.echo.duration === 4);
  assert.ok(await page.locator('#order.joint').isVisible());
  await snap('joint');
  const after = await frames(18);
  assert.ok(!after.echo && !after.joint);
  assert.ok(after.units[after.active].echoDamage > 0);
  assert.equal(after.shots,approach.shots);
  await key.press('Escape');
  await key.press('ArrowUp');
  await key.press('Enter');
  await key.press('ArrowDown');
  await key.press('Enter');
  await frames(35);
  await key.press('q');
  await key.press('e');
  const relay = await frames();
  assert.equal(relay.mode, 'relay');
  assert.ok(!relay.echo && !relay.renderedEcho && !relay.echoCooldown && relay.order === 'auto');
  assert.ok(await page.locator('#tactics').isHidden());
  assert.deepEqual(errors, []);
  console.log('Echo replay, shots, squad orders, joint attack, key repeat, pause, cooldown, restart and relay passed.',
    'Echo damage',after.units[after.active].echoDamage);
}).catch(error => { console.error(error); process.exitCode = 1; });
