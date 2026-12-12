import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bridgeStart as createGame, recover, whistle } from '../src/simulation.js';
import { drive, park } from './drive.mjs';

test('the garden board rises on release, then settles under either track', () => {
  const g = createGame(1);
  drive(g, 6, 1);
  drive(g, 4);
  assert.ok(!g.won && g.tilt < 0.03);
  park(g, 1.4);
  drive(g, 7);
  assert.ok(g.won);
});
test('a low ditch is reachable from the side and the deck supports all three', () => {
  const g = createGame(3);
  drive(g, 4, 1);
  whistle(g);
  drive(g, 5);
  assert.ok(!g.won && g.player.x < -5);
  drive(g, 2, 0, -1);
  drive(g, 4, 1);
  assert.ok(g.player.y < -1.4 && g.player.z < -2);
  assert.equal(g.checkpoint, 1);
  recover(g);
  assert.ok(g.docked);
  whistle(g);
  drive(g, 2.5, 0, 1);
  assert.ok(g.crossing);
  assert.ok(g.ducks.some((d) => Math.abs(d.x) < 2.3));
  drive(g, 7, -1, -1);
  assert.ok(g.won && Math.abs(g.player.x) < 0.16);
});
