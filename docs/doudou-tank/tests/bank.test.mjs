import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bridgeStart, step, whistle, recover } from '../src/simulation.js';
import { blow, cue } from '../src/trail.js';
import { drive } from './drive.mjs';

function hold(g, ticks, x, z = 0) {
  for (let t = 0; t < ticks; t++) step(g, x, z);
}

for (const id of [4, 5, 6]) {
  test('a pivot clears both the near verge and the obstacle on bank ' + id, () => {
    const g = bridgeStart(id);
    hold(g, 100, 0, 1);
    drive(g, 0.5);
    hold(g, 440, 1);
    drive(g, 0.5);
    const { x, z } = g.player;
    assert.ok(Math.abs(z + 1.12) < 1e-6 && g.player.speed === 0);
    assert.ok(Math.abs(x - (id === 4 ? -10.72 : -g.level.edge - 2.52)) < 1e-6);
    hold(g, 240, 0, -1);
    assert.ok(Math.abs(g.player.yaw - Math.PI / 2) < 0.001);
    assert.ok(g.player.x < x && g.player.z < z - 0.5 && !g.checkpoint);
    if (id === 4) assert.equal(g.puzzle.box, -7.1);
  });
}

test('the pond allows a turn from the near corner directly into the ramp', () => {
  const g = bridgeStart(3);
  hold(g, 100, 0, 1);
  hold(g, 150, 1);
  assert.ok(Math.abs(g.player.z + 1.12) < 0.01 && Math.abs(g.player.x + 10.4) < 0.01);
  assert.match(cue(g, true), /上方/);
  hold(g, 240, 0, -1);
  assert.ok(Math.abs(g.player.z + 4.05) < 0.01);
  hold(g, 600, 1);
  assert.ok(g.docked && !g.pulling && !g.won);
});

test('the orchard apron supports the road, not the grass beside it', () => {
  const g = bridgeStart(2);
  const park = () => drive(g, 0.5);
  hold(g, 250, -1);
  park();
  hold(g, 165, 0, -1);
  park();
  hold(g, 490, 1);
  park();
  assert.ok(g.player.x > -12.52 && g.player.z < -5);
  assert.ok(Math.abs(g.player.y) < 1e-4 && Math.abs(g.player.pitch) < 1e-4);
  assert.ok(!g.checkpoint && !g.won);
  hold(g, 100, -1);
  park();
  assert.ok(g.player.x < -14);
});

test('passing the long side of the crate cannot move it or open the wings', () => {
  const g = bridgeStart(4);
  const x = g.puzzle.box;
  hold(g, 90, 0, -1);
  drive(g, 0.5);
  hold(g, 80, 0, -1);
  drive(g, 0.5);
  hold(g, 240, 1);
  drive(g, 0.5);
  assert.ok(g.player.z < -4.9 && g.player.x > x && g.onBridge);
  whistle(g);
  hold(g, 180, 0, 1);
  assert.equal(g.puzzle.box, x);
  assert.ok(!g.puzzle.pressed && !g.checkpoint && g.puzzle.open === 0);
});

test('an off-lane whistle does not sink a loaded crate', () => {
  const g = bridgeStart(4);
  drive(g, 6, 1);
  assert.equal(g.puzzle.box, -7.1);
  drive(g, 1.8, 0, -1);
  assert.ok(g.player.z < -3 && g.player.x > -12.4);
  whistle(g);
  drive(g, 3);
  assert.ok(!g.puzzle.pressed && !g.checkpoint);
});

test('the canal bank beside the gauge cannot trigger the sluice or bypass the bridge', () => {
  for (const locked of [false, true]) {
    const g = bridgeStart(5);
    if (locked) {
      drive(g, 3, 1);
      blow(g);
      drive(g, 1.2);
      blow(g);
      drive(g, 1.2);
      whistle(g);
      drive(g, 1);
      assert.equal(g.checkpoint, 1);
      recover(g);
    }
    const initial = g.puzzle.level;
    drive(g, 3, 0, -1);
    drive(g, 4, 1);
    assert.ok(g.player.z < -9 && g.player.x >= -9 && g.onBridge);
    for (let i = 0; i < 2; i++) {
      blow(g);
      drive(g, 1.1, 1);
      assert.equal(g.puzzle.level, initial);
    }
    whistle(g);
    drive(g, 3, 1);
    assert.ok(g.player.x <= -7.52 + 1e-8 && !g.won);
    assert.equal(g.puzzle.locked, locked);
    drive(g, 2, -1);
    assert.ok(g.player.x < -13);
  }
});
