import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bridgeStart as createGame, step, whistle, recover } from '../src/simulation.js';
import { drive, park } from './drive.mjs';
import { readSave, writeSave } from '../src/storage.js';

test('reverse and early exits cannot split, overlap or strand the queue', () => {
  let state = 1947;
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (const level of [1, 2, 3])
    for (let trial = 0; trial < 70; trial++) {
      const g = createGame(level);
      for (let n = 0; n < 24 && !g.won; n++) {
        if (random() < 0.14) whistle(g);
        if (random() < 0.045) recover(g);
        const x = random() * 2 - 0.65,
          z = random() * 2 - 1;
        const ticks = Math.floor(random() * 150) + 1;
        for (let i = 0; i < ticks; i++) {
          step(g, x, z);
          assert.ok(Number.isFinite(g.player.x + g.player.y + g.player.z + g.tilt));
          assert.ok(Math.abs(g.tilt) <= 1);
          for (const [i, d] of g.ducks.entries()) {
            assert.ok(Number.isFinite(d.x + d.y + d.z));
            if (i) assert.ok(g.ducks[i - 1].x - d.x > 1.0999);
            if (level === 3 && !g.crossing) assert.ok(d.x < -g.level.edge);
          }
        }
      }
      if (g.won) continue;
      drive(g, 0.5);
      if (g.won) continue;
      // An off-axis stop on grass no longer aims itself at a bridge. Make
      // space for a pivot and steer back to the near lane before parking.
      const p = g.player;
      if (level < 3 && (p.z < -2 || Math.abs(p.yaw) > 0.14)) {
        drive(g, 1.4, -1);
        drive(g, 0.5);
        for (let i = 0; i < 600 && p.z < -2; i++) step(g, 0, 1);
        drive(g, 0.5);
      }
      if (level === 1) {
        park(g, 0);
      } else if (level === 2) {
        if (!g.checkpoint) {
          park(g, -4.65);
          drive(g, 6);
        }
        if (!g.won) park(g, 4.65);
      } else {
        // Reach the pond's ramp entrance before requesting the far lane.
        if (p.x < -10.4) {
          if (p.z < -4.05) drive(g, 2, 0, 1);
          drive(g, 2, 1);
          drive(g, 0.5);
        }
        drive(g, 2, 0, -1);
        drive(g, 5, 1);
        whistle(g);
        drive(g, 2, 0, 1);
      }
      drive(g, 10);
      assert.ok(g.won, 'unrecoverable level ' + level + ' seed iteration ' + trial);
    }
});

test('ditch approach stays on grass and entering the narrow lift stops steering', () => {
  const g = createGame(3);
  drive(g, 3, 1);
  assert.equal(g.player.y, 0);
  assert.ok(Math.abs(g.player.pitch) < 0.001);
  drive(g, 2, 0, -1);
  drive(g, 3, 1);
  drive(g, 0.75, 0, 1);
  assert.ok(Math.abs(g.player.yaw) < 0.01);
  assert.ok(g.docked && !g.crossing);
  whistle(g);
  drive(g, 2, 0, 1);
  assert.equal(g.player.pitch, 0);
  assert.ok(g.crossing);
});

test('blocked storage and malformed progress gracefully fall back', () => {
  const save = { level: 2, unlocked: 3, checkpoint: 1, finished: false };
  let raw;
  globalThis.localStorage = {
    getItem: () => raw,
    setItem: (key, value) => {
      raw = value;
    },
  };
  for (const value of [null, '{', '{}', '{"level":3,"unlocked":1}', '{"level":7,"unlocked":7}']) {
    raw = value;
    assert.equal(readSave(), null);
  }
  assert.ok(writeSave(save));
  assert.deepEqual(readSave(), save);
  const blocked = () => {
    throw new Error('blocked');
  };
  globalThis.localStorage = { getItem: blocked, setItem: blocked };
  assert.equal(readSave(), null);
  assert.equal(writeSave(save), false);
  delete globalThis.localStorage;
});
