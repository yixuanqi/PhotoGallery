import { test } from 'node:test';
import assert from 'node:assert/strict';
import { grassApproach } from './approach.mjs';
import { levels } from '../src/levels.js';
import { createGame, recover, step } from '../src/simulation.js';

for (const { id } of Object.values(levels)) {
  for (const stick of [false, true]) {
    test(`lawn ${id}: ${stick ? 'stick' : 'keyboard'} keeps diagonal heading and can back out`, () => {
      const report = grassApproach(id, stick);
      assert.ok(report.passed, JSON.stringify(report));
    });
  }
}

// These four saves still have open grass on both sides. The orchard apron
// and pond ramp have their own geometry and are checked on their lanes.
for (const id of [1, 4, 5, 6]) {
  test(`lawn ${id}: the crossing save does not steer the car or prevent reversing`, () => {
    const l = levels[id];
    const g = createGame(id, undefined, l.gates.length);
    const p = g.player;
    const hold = (ticks, throttle = 0, turn = 0) => {
      for (let i = 0; i < ticks; i++) step(g, throttle, turn, true);
      for (let i = 0; i < 60; i++) step(g);
    };
    hold(70, 0, 1);
    hold(60, 1);
    hold(70, 0, -1);
    for (let t = 0; t < 600 && p.x < l.start - 2.05; t++) step(g, 1, 0, true);
    hold(0);
    hold(32, 0, -1);
    const { x, z, yaw } = p;
    assert.ok(x < l.start - 1.4 && yaw > 0.7 && !g.onBridge);
    hold(95, 1);
    assert.ok(p.x > l.start + 0.5 && p.z < z - 1.8 && g.onBridge);
    assert.ok(Math.abs(p.yaw - yaw) < 1e-6);
    hold(95, -1);
    assert.ok(!g.onBridge && Math.hypot(p.x - x, p.z - z) < 0.05);
    assert.equal(g.progress, l.gates.length + 1);
    recover(g);
    assert.equal(g.player.x, l.start);
    assert.equal(g.player.z, l.base);
  });
}
