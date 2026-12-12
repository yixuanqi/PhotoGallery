// Exercise the original prototype's wrong path and both halves of the seesaw.
// All state reads are snapshots. Inputs travel via a keyboard or a touch device.
const assert = require('node:assert/strict');
module.exports = async ({ drive, wait, read, photo, recover, whistle, refresh, stop }) => {
  await drive('d', () => readGame().player.x > 4);
  await stop();
  await whistle();
  const start = (await read()).time;
  await wait((t) => readGame().time > t + 1.3, start);
  const wrong = await read();
  assert.ok(!wrong.won && wrong.ducks.some((d) => d.x < -6.5));
  await photo('wrong');
  await recover();
  assert.equal((await read()).player.x, -11);
  await drive('d', () => readGame().player.x > -5.14);
  await stop();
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
  assert.ok(reset.ducks.every((d) => Math.abs(d.x) < 1.4));
  await drive('d', () => readGame().player.x > 4.1);
  await stop();
  await wait(() => readGame().tilt < -0.92 && readGame().ducks[1].x > 2.5);
  await photo('out');
  // Release too early, return to the island and try again.
  await drive('a', () => readGame().player.x < 0.85);
  await stop();
  await wait(() => readGame().ducks[2].x < 0);
  assert.ok(!(await read()).won);
  await recover();
  assert.equal((await read()).player.x, 0);
  await drive('d', () => readGame().player.x > 4.12);
  await wait(() => readGame().mode === 'finished');
  assert.equal((await read()).save.unlocked, 3);
};
