import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bridgeStart as createGame, step, whistle, recover } from '../src/simulation.js';

import { drive, park } from './drive.mjs';
test('neither the unloaded deck, a whistle nor driving straight through solves it', () => {
  const g = createGame(2);
  whistle(g);
  drive(g, 4);
  assert.ok(g.ducks.every((d) => d.x < -6.5));
  drive(g, 7, 1);
  drive(g, 8);
  assert.ok(!g.won && g.ducks.some((d) => d.x < -6.5));
  recover(g);
  assert.equal(g.player.x, g.level.start);
});
test('lever changes sign, refuge stays safe and both stops give a complete crossing', () => {
  const g = createGame(2);
  park(g, -4.5);
  assert.ok(g.tilt > 0.93);
  drive(g, 6);
  assert.equal(g.checkpoint, 1);
  park(g, 0);
  drive(g, 6);
  assert.ok(g.ducks.every((d) => Math.abs(d.x) < 1.6 && d.waiting));
  recover(g);
  assert.equal(g.player.x, 0);
  park(g, 4.6);
  assert.ok(g.tilt < -0.93);
  drive(g, 8);
  assert.ok(g.won);
});
