import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step, whistle, recover } from '../src/simulation.js';
import { blow } from '../src/trail.js';
import { approachBridge } from './trail-drive.mjs';

function roll(g, steps, throttle = 0, turn = 0) {
  for (let n = 0; n < steps; n++) {
    step(g, throttle, turn, true);
    for (const [i, duck] of g.ducks.entries()) {
      assert.equal(duck.y, 0);
      if (i) assert.ok(g.ducks[i - 1].x - duck.x >= 1.099);
    }
  }
}

function detour(g) {
  roll(g, 70, 0, -1);
  roll(g, 60);
  roll(g, 340, 1);
  roll(g, 60);
  roll(g, 70, 0, 1);
  roll(g, 60);
  roll(g, 258, 1);
  roll(g, 60);
}

test('a daisy leads the three ducks to the rug once per visit without opening the hay', () => {
  const notes = [];
  const g = createGame(1, (name, i) => { if (name === 'safe') notes.push(i); });
  roll(g, 120);
  assert.ok(g.ducks[1].lookFlowers && !g.ducks[0].lookFlowers);
  detour(g);
  const hay = g.gates[0];
  assert.ok(g.ducks.every((d) => Number.isFinite(d.picnicTarget)));
  roll(g, 128);
  assert.ok(g.ducks.every((d) => Math.abs(d.x - d.picnicTarget) < 0.01));
  assert.ok(g.ducks[1].cheer > 0 || g.ducks[0].cheer > 0);
  roll(g, 900);
  assert.deepEqual(notes, [1, 0, 2]);
  assert.equal(hay.picnic.replies, 3);
  assert.ok(g.ducks.every((d) => d.picnicTarget == null));
  assert.equal(hay.open, 0);
  assert.equal(g.progress, 0);
  roll(g, 170, 1);
  assert.deepEqual(g.skipped, [0]);
  const restored = createGame(1, undefined, g.progress, g.skipped);
  assert.equal(restored.gates[0].picnic.replies, 0);
  assert.equal(restored.gates[0].open, 0);
});

test('the driver can recall the flock, leave or reset midway through the picnic', () => {
  for (const action of ['whistle', 'leave', 'reset']) {
    const g = createGame(1);
    detour(g);
    assert.ok(g.ducks.every((d) => d.picnicTarget != null));
    if (action === 'whistle') whistle(g);
    if (action === 'reset') recover(g);
    if (action === 'leave') roll(g, 235, 1);
    roll(g, 2);
    assert.ok(g.ducks.every((d) => d.picnicTarget == null));
    assert.ok(!g.gates[0].open && !g.won);
    if (action === 'leave') assert.equal(g.progress, 1);
    if (action === 'whistle') assert.ok(g.ducks.every((d) => d.call > 0));
    if (action === 'reset') assert.equal(g.player.x, g.level.origin);
  }
});

test('direct and scenic paths rejoin at the duck gate and the same garden bridge', () => {
  const routes = [false, true].map((scenic) => approachBridge(1, undefined, scenic));
  for (const g of routes) {
    assert.ok(g.gates[3].called && g.gates[3].open === 1 && g.onBridge);
    assert.ok(g.ducks.every((d) => !d.lookFlowers && d.picnicTarget == null));
  }
  assert.equal(routes[0].gates[0].picnic.replies, 0);
  assert.equal(routes[1].gates[0].picnic.replies, 3);
  assert.equal(routes[0].progress, routes[1].progress);
  assert.deepEqual(routes[1].skipped, [0]);
  const g = createGame(1);
  blow(g);
  roll(g, 420, 1);
  assert.ok(g.progress === 1 && g.gates[0].open === 1 && !g.ducks[1].lookFlowers);
});
