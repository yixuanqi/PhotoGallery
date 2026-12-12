import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step } from '../src/simulation.js';
import { obstructed } from '../src/trail.js';
import { hedgePass } from './hedge-route.mjs';

test('the reported line beside the flowers is clear in both directions', () => {
  let maxTurn = 0;
  const pass = hedgePass(1, (g) => {
    const p = g.player;
    assert.ok(!obstructed(g, p.x, p.z));
    if (Math.abs(p.x + 57) < 0.3) maxTurn = Math.max(maxTurn, Math.abs(p.yaw));
  });
  assert.ok(Math.abs(pass.lane + 4.47) < 0.01);
  assert.ok(pass.passed, JSON.stringify(pass));
  assert.ok(maxTurn > 0.1 && maxTurn < Math.PI / 2, 'pivot stops before touching the hedge');
});

test('all nine hedges allow close passes and stop the tracks and overhanging deck', () => {
  let hedges = 0;
  for (const level of [1, 2, 3, 4, 5, 6]) {
    const g = createGame(level);
    for (const gate of g.level.gates.filter((h) => h.kind === 'hedge')) {
      hedges++;
      const near = gate.targets[0] === 0;
      const edge = near ? -2.2 : -4.85;
      const sign = near ? -1 : 1;
      for (const yaw of [0, Math.PI]) {
        const deckTowardsFlowers = near === (yaw === 0);
        const margin = deckTowardsFlowers ? 1.7 : 1.4;
        const clearZ = edge + sign * (margin + 0.05);
        for (let i = -80; i <= 80; i++)
          assert.equal(obstructed(g, gate.x + i / 20, clearZ, yaw), false);
        assert.ok(obstructed(g, gate.x, edge + sign * (margin - 0.1), yaw));
        assert.ok(obstructed(g, gate.x, clearZ, yaw + Math.PI / 2));
      }
    }
  }
  assert.equal(hedges, 9);
});

for (const keyboard of [true, false]) {
  test((keyboard ? 'keys' : 'stick') + ': stop at foliage, turn away and drive on', () => {
    const g = createGame(1, undefined, 1);
    const p = g.player;
    function hold(ticks, x = 0, z = 0) {
      for (let i = 0; i < ticks; i++) {
        const { x: a, z: b } = p;
        step(g, x, z, keyboard);
        assert.ok(!obstructed(g, p.x, p.z));
        assert.ok(Math.abs((p.x - a) * Math.sin(p.yaw) + (p.z - b) * Math.cos(p.yaw)) < 1e-9);
      }
    }
    hold(450, 1);
    assert.equal(p.speed, 0);
    assert.equal(g.progress, 1);
    const stop = p.x;
    hold(120);
    assert.equal(p.x, stop);
    if (keyboard) {
      for (let i = 0; i < 180 && p.yaw < 1.56; i++) hold(1, 0, -1);
      hold(60);
      assert.ok(Math.abs(p.yaw - Math.PI / 2) < 0.05);
      hold(90, 1);
      hold(60);
      hold(70, 0, 1);
      hold(60);
    } else hold(170, 0, -1);
    assert.ok(p.z < -5);
    hold(380, 1);
    assert.equal(g.progress, 2);
    assert.ok(p.x > -52.45);
  });
}
