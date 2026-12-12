import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bridgeStart, recover, step, whistle } from '../src/simulation.js';
import { drive, park } from './drive.mjs';
import { cue } from '../src/trail.js';

const key = (g, ticks, input = 0) => {
  for (let i = 0; i < ticks; i++) step(g, input, 0, input !== 0);
};

for (const level of [1, 2]) {
  test('retreat ' + level + ': keep the party on its own side, rejoin and finish', () => {
    const g = bridgeStart(level);
    key(g, level === 1 ? 300 : 192, 1);
    if (level === 1) key(g, 288);
    key(g, level === 1 ? 540 : 360, -1);
    key(g, level === 1 ? 480 : 360);
    assert.ok(!g.onBridge && g.player.x < g.level.start - 4);
    assert.ok(g.ducks.at(-1).x < g.level.start);
    assert.equal(g.ducks.at(-1).y, 0);
    const waiting = level === 1 ? 1 : 2;
    for (const [i, d] of g.ducks.entries()) {
      if (i < waiting) {
        assert.equal(d.stage, level === 1 ? 5 : 2);
        assert.ok(level === 1 ? d.x > g.level.edge : Math.abs(d.x) < g.level.island);
      } else assert.equal(d.stage, 0);
    }
    const positions = g.ducks.slice(0, waiting).map(d => d.x);
    whistle(g);
    key(g, level === 1 ? 280 : 200, 1);
    key(g, 1440);
    assert.ok(g.onBridge && !g.won && Math.abs(g.tilt) < 0.001);
    assert.deepEqual(g.ducks.slice(0, waiting).map(d => d.x), positions);
    assert.ok(g.ducks.slice(waiting).every(d => d.x < -g.level.edge));
    park(g, level === 1 ? 0 : -4.6);
    drive(g, 6);
    if (level === 2) {
      assert.equal(g.checkpoint, 1);
      park(g, 4.6);
      drive(g, 6);
    }
    assert.ok(g.won && g.ducks.every(d => d.stage === 5 && d.x > g.level.edge));
  });
}

test('island checkpoint survives a trip back through the orchard', () => {
  const g = bridgeStart(2);
  park(g, -4.6);
  drive(g, 6);
  assert.equal(g.checkpoint, 1);
  key(g, 1000, -1);
  key(g, 120);
  assert.ok(!g.onBridge && g.player.x < -30);
  assert.ok(g.ducks.every(d => d.stage === 2 && d.y === g.level.height));
  recover(g);
  assert.ok(g.onBridge && g.player.x === 0 && g.checkpoint === 1);
  park(g, 4.6);
  drive(g, 6);
  assert.ok(g.won);
});

test('two banks: the hint counts the island and the far bank separately', () => {
  const g = bridgeStart(2);
  park(g, -4.6);
  drive(g, 6);
  park(g, 4.6);
  drive(g, 0.4);
  drive(g, 7, -1);
  drive(g, 3);
  assert.deepEqual(g.ducks.map((d) => d.stage), [5, 3, 3]);
  assert.match(cue(g, true), /桥上 2 只，对岸 1 只/);
  drive(g, 4, 1);
  park(g, 4.6);
  drive(g, 6);
  assert.ok(g.won);
});

test('1,092 retreats: every duck stays supported, even when some have crossed', () => {
  for (const level of [1, 2]) {
    let returns = 0, split = 0;
    for (let w = 10; w <= 35; w++) {
      for (let wait = 0; wait <= 40; wait += 2) {
        const g = bridgeStart(level);
        key(g, w * 12, 1);
        key(g, wait * 12);
        key(g, 600, -1);
        key(g, 600);
        if (g.won) continue;
        const at = 'level ' + level + ', forward ' + w/10 + ', idle ' + wait/10;
        assert.ok(!g.onBridge && g.player.x < g.level.start - 1, at);
        returns++;
        if (g.ducks[0].stage && !g.ducks[2].stage) split++;
        for (const d of g.ducks) {
          assert.equal(d.speed, 0, at);
          if (d.x < -g.level.edge) {
            assert.equal(d.y, 0, at);
            assert.equal(d.stage, 0, at);
          } else if (level === 2) {
            assert.ok(Math.abs(d.x) <= g.level.island && d.y === g.level.height, at);
            assert.equal(d.stage, 2, at);
          } else {
            assert.ok(d.x > g.level.edge && d.y === 0, at);
            assert.equal(d.stage, 5, at);
          }
        }
      }
    }
    assert.ok(returns >= (level === 1 ? 491 : 462) && split > 0);
    console.log({ level, returns, split });
  }
});
