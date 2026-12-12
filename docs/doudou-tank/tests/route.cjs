// Follow the same signs on keyboard, touch and cadence runs. Each action
// reaches the page through ordinary controls. Snapshots only decide when to stop.
const assert = require('node:assert/strict');

module.exports = async function route({ read, wait, drive, stop, bubble, whistle, photo, refresh }) {
  const { level, progress, player } = await read();
  assert.equal(progress, 0);
  assert.equal(player.x, level.origin);
  const goTo = (x) => drive('forward', (goal) => readGame().player.x >= goal, x);
  async function changeLane(far) {
    // Account for coasting and delayed touch release on a busy GPU. Check
    // the stopped position before aiming, and steer back if we overshot.
    const goal = far ? -5.35 : -1.9;
    for (let tries = 0; tries < 4; tries++) {
      const delta = (await read()).player.z - goal;
      if (Math.abs(delta) < 0.94) {
        await drive('face');
        await stop();
        return;
      }
      const sign = Math.sign(delta);
      await drive(delta > 0 ? 'far' : 'near',
        ([z, s]) => (readGame().player.z - z) * s < 0.68, [goal, sign]);
      await stop();
    }
    assert.fail('Unable to align with lane ' + goal);
  }

  for (const [i, gate] of level.gates.entries()) {
    // Leave enough room to see the first bubble in flight on a real display.
    const firstHay = photo && level.id === 1 && i === 0;
    await goTo(gate.x - (firstHay ? 7.7 : 6.1));
    await stop();
    const approach = await read();
    assert.equal(approach.progress, i, 'wrong gate at ' + gate.x);
    assert.equal(approach.gates[i].open, 0);
    if (gate.kind === 'hedge') {
      const far = gate.targets[0] === 0;
      if (photo && level.id === 1) {
        await photo('hedge');
        await drive('far', () => readGame().player.z < -4.3);
        const turn = (await read()).player;
        assert.ok(Math.abs(Math.sin(turn.yaw)) > 0.7, 'body should face the new lane');
        await photo('turn');
      }
      const current = (await read()).player;
      if (far ? current.z > -5.34 : current.z < -1.77) await changeLane(far);
      else if (Math.abs(current.yaw) > 0.2) await drive('face');
      continue;
    }
    if (gate.kind === 'hay') {
      await bubble();
      if (firstHay) {
        await wait(() => !!readGame().bubble || readGame().gates[0].active);
        await photo('bubble');
      }
    } else if (gate.kind === 'call') {
      if (photo && level.id === 1) {
        // The toy bubble cannot substitute for a duck on the pressure plate.
        await bubble();
        await wait(() => !readGame().bubble && readGame().cooldown === 0);
        assert.equal((await read()).gates[i].open, 0);
      }
      await whistle();
      await wait((index) => {
        const gate = readGame().gates[index];
        return gate.called && gate.active;
      }, i);
      if (photo && level.id === 1) await photo('call');
    } else {
      assert.equal(gate.kind, 'mill');
      for (const [pin, z] of gate.targets.entries()) {
        if (Math.abs((await read()).player.z - z) >= 1) await changeLane(z < -3);
        await bubble();
        await wait(
          ([index, slot]) => {
            const g = readGame();
            return g.gates[index].lit[slot] && g.cooldown === 0;
          },
          [i, pin]
        );
        if (pin < gate.targets.length - 1) assert.equal((await read()).gates[i].open, 0);
        if (photo && level.id === 2 && i === 0 && pin === 0) await photo('mill');
      }
    }
    await wait((index) => readGame().gates[index].open === 1, i);
    if (refresh && level.id === 1 && i === 0) {
      await drive('forward', () => readGame().progress === 1);
      await stop();
      await refresh();
      const restored = await read();
      assert.equal(restored.level.id, level.id);
      assert.equal(restored.progress, 1);
      assert.equal(restored.gates[0].open, 1);
      assert.ok(restored.player.x > gate.x);
    }
  }
  if (level.id < 6) {
    // The open grass keeps the chosen bearing. Leave room to pivot after
    // the last gate, then aim for the near lane as in trail-drive.mjs.
    await goTo(level.gates.at(-1).x + 5.3);
    await stop();
    const clear = await read();
    assert.equal(clear.progress, level.gates.length);
    if (clear.player.z < -2.12) {
      await drive('near', () => readGame().player.z >= -2.12);
      await stop();
      await drive('face');
      await stop();
    }
  }
  await goTo(level.start);
  await stop();
  const arrived = await read();
  assert.equal(arrived.progress, level.gates.length + 1);
  assert.ok(
    !arrived.won && arrived.gates.every((g, i) => level.gates[i].kind === 'hedge' || g.open === 1)
  );
  return arrived.time;
};
