// Exercise the original prototype's wrong path and both halves of the seesaw.
// All state reads are snapshots. Inputs travel via a keyboard or a touch device.
const assert = require('node:assert/strict');
module.exports = async ({ drive, wait, read, photo, recover, whistle, refresh, stop }) => {
  await drive('forward', () => readGame().player.x > 4);
  await stop();
  await whistle();
  const start = (await read()).time;
  await wait((t) => readGame().time > t + 1.3, start);
  const wrong = await read();
  assert.ok(!wrong.won && wrong.ducks.some((d) => d.x < -6.5));
  await photo('wrong');
  await recover();
  const bridge = await read();
  assert.equal(bridge.player.x, bridge.level.start);
  assert.equal(bridge.progress, bridge.level.gates.length + 1);
  // On a busy device touchEnd can land a few frames after the threshold.
  // Check the resting position and make a real corrective input if needed.
  async function parkOn(side) {
    for (let tries = 0; tries < 4; tries++) {
      const {
        player: { x },
      } = await read();
      const signed = side * x;
      if (signed >= 3.4 && signed <= 5.7) return;
      const right = x < side * 4.55;
      await drive(
        right ? 'forward' : 'back',
        ([goal, sign]) => (readGame().player.x - goal) * sign >= 0,
        [side * 4.55 - (right ? 0.88 : -0.88), right ? 1 : -1]
      );
      await stop();
    }
    assert.fail('Unable to park on the seesaw after correcting with drive inputs');
  }
  await parkOn(-1);
  await wait(() => readGame().tilt > 0.92 && readGame().ducks[1].x > -5);
  await photo('in');
  await wait(() => readGame().checkpoint === 1 && readGame().ducks.every((d) => d.waiting));
  const refuge = await read();
  assert.ok(refuge.ducks.every((d) => Math.abs(d.x) < 1.4));
  await photo('island');
  await refresh();
  const reset = await read();
  assert.equal(reset.level.id, 2);
  assert.equal(reset.checkpoint, 1);
  assert.equal(reset.progress, reset.level.gates.length + 1);
  assert.ok(reset.ducks.every((d) => Math.abs(d.x) < 1.4));
  await parkOn(1);
  await wait(() => readGame().tilt < -0.92 && readGame().ducks[1].x > 2.5);
  // Release immediately. On a busy GPU taking a screenshot here can let
  // all three ducks finish before the reverse input reaches the browser.
  await drive('back', () => readGame().player.x < 0.85);
  await stop();
  await wait(() => readGame().ducks[2].x < 0);
  assert.ok(!(await read()).won);
  await recover();
  assert.equal((await read()).player.x, 0);
  await parkOn(1);
  await wait(() => readGame().tilt < -0.92 && readGame().ducks[1].x > 2.5);
  await photo('out');
  await wait(() => readGame().mode === 'finished');
  assert.equal((await read()).save.unlocked, 3);
};
