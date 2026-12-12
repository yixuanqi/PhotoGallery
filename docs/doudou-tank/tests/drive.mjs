import assert from 'node:assert/strict';
import { step } from '../src/simulation.js';
export function drive(game, seconds, x = 0, z = 0) {
  for (let i = 0; i < Math.round(seconds * 120); i++) step(game, x, z);
}
export function park(game, x) {
  const sign = Math.sign(x - game.player.x);
  for (let i = 0; i < 720 && sign * (x - game.player.x) > 0.42; i++) step(game, sign, 0);
  drive(game, 1);
  if (game.won) return; // Last duck can land during a corrective manoeuvre.
  assert.ok(Math.abs(game.player.x - x) < 0.55, game.player.x + ' vs ' + x);
  assert.equal(game.player.speed, 0);
}
