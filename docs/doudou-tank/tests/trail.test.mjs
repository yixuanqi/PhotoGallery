import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step, whistle, recover } from '../src/simulation.js';
import { blow } from '../src/trail.js';
import { drive, park } from './drive.mjs';
import { approachBridge } from './trail-drive.mjs';

test('a right-angle turn pivots before moving, reverse moves along the tracks', () => {
  const g = createGame(1);
  const p = g.player;
  const { x, z } = p;
  drive(g, 0.2, 0, -1);
  assert.ok(p.yaw > 0.6 && p.x === x && p.z === z && p.distance === 0);
  drive(g, 1, 0, -1);
  assert.ok(p.z < z - 1 && Math.abs(p.yaw - Math.PI / 2) < 0.001);
  drive(g, 2, -1);
  assert.ok(p.x < x - 1 && p.yaw === 0);
});

test('neither throttle, whistle nor an off-axis bubble bypasses the first obstacle', () => {
  for (const id of [1, 2, 3]) {
    const g = createGame(id);
    drive(g, 5, 1);
    const p = g.player;
    assert.ok(p.speed === 0 && g.progress === 0 && p.x < g.level.gates[0].x - 4);
    if (id === 1) whistle(g);
    else blow(g);
    drive(g, 3, 1);
    assert.equal(g.gates[0].open, 0);
    if (id === 2) {
      assert.deepEqual(g.gates[0].lit, [true, false]);
      blow(g);
      drive(g, 1);
      assert.equal(g.gates[0].open, 0);
    }
    recover(g);
    assert.equal(g.player.x, g.level.origin);
  }
});

test('both treads drive end to end with working safe points, no lateral motion and a complete ferry trip', () => {
  for (const id of [1, 2, 3]) {
    let progress = 0;
    const g = approachBridge(id, (s) => {
      if (progress !== s.progress) {
        assert.equal(s.progress, progress + 1);
        progress = s.progress;
        const saved = createGame(id, undefined, progress);
        assert.ok(
          saved.gates
            .slice(0, progress)
            .every((v, i) => v.open === 1 || s.level.gates[i].kind === 'hedge')
        );
      }
    });
    assert.equal(progress, g.level.gates.length + 1);
    const approach = g.time;
    if (id === 1) park(g, 0);
    else if (id === 2) {
      park(g, -4.6);
      drive(g, 5);
      park(g, 4.6);
    } else {
      drive(g, 2, 0, -1);
      drive(g, 4, 1);
      assert.ok(g.docked && !g.crossing);
      const distance = g.player.distance;
      whistle(g);
      drive(g, 2);
      assert.ok(g.crossing);
      assert.equal(g.player.distance, distance);
    }
    drive(g, 11);
    assert.ok(g.won);
    console.log('Chapter', id, 'approach', approach.toFixed(2), 'win', (g.time - g.after).toFixed(2));
  }
});

test('steering changes never slide along a barrier even under mixed analogue inputs', () => {
  let seed = 37;
  const rng = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  for (const id of [1, 2, 3]) {
    const gates = createGame(id).level.gates;
    for (let stage = 0; stage < gates.length; stage++) {
      const g = createGame(id, undefined, stage);
      for (let j = 0; j < 48; j++) {
        const x = rng() * 2 - 0.6,
          z = rng() * 2 - 1;
        for (let k = 0; k < 74; k++) {
          const { x: a, z: b } = g.player;
          step(g, x, z);
          const p = g.player;
          assert.ok(Math.abs((p.x - a) * Math.sin(p.yaw) + (p.z - b) * Math.cos(p.yaw)) < 1e-9);
          const gate = g.level.gates[g.progress];
          if (gate && gate.kind !== 'hedge') assert.ok(p.x <= gate.x - 4.549);
        }
      }
    }
  }
});
