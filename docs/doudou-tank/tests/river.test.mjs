import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bridgeStart, createGame, recover, step, whistle } from '../src/simulation.js';
import { blow, cue } from '../src/trail.js';
import { drive } from './drive.mjs';
import { approachBridge } from './trail-drive.mjs';

function finish(g) {
  drive(g, 10, 1);
  assert.ok(g.won && g.player.x >= g.level.edge + 2.52);
  assert.ok(g.ducks.every((d) => d.stage === 5 && d.speed === 0 && d.x > g.level.edge));
}

test('the outer trail still explains a gate that spans the whole lawn', () => {
  for (const level of [4, 5, 6]) {
    const g = createGame(level);
    drive(g, 4, 0, -1);
    drive(g, 20, 1);
    assert.ok(g.player.z < -12 && g.player.speed === 0);
    if (level === 5) assert.match(cue(g, false), /对准小风车/);
    else {
      assert.match(cue(g, true), /吹哨/);
      whistle(g);
      drive(g, 4, 1);
      assert.ok(g.gates.some((gate) => gate.called && gate.open === 1));
    }
  }
});

test('the squirrel visits only the hidden trail, backing up never pulls the crate', () => {
  const g = approachBridge(4);
  assert.equal(g.puzzle.friend, -1);
  assert.ok(approachBridge(4, () => {}, true).puzzle.friend >= 0);
  drive(g, 1.3, 1);
  drive(g, 0.3); // the tracks coast to rest before engaging reverse
  const x = g.puzzle.box;
  assert.ok(x > -12.7 && x < -7.1);
  whistle(g);
  drive(g, 2, -1);
  assert.ok(!g.onBridge && !g.checkpoint && !g.puzzle.open);
  assert.equal(g.puzzle.box, x);
  drive(g, 8, 1);
  assert.equal(g.puzzle.box, -7.1);
  assert.ok(g.player.x <= -10.7);
  assert.match(cue(g, true), /吹哨/);
  whistle(g);
  drive(g, 1.3, 1);
  assert.ok(g.puzzle.open > 0 && !g.checkpoint && g.player.x < -10);
  drive(g, 1);
  assert.equal(g.checkpoint, 1);
  recover(g);
  assert.ok(g.puzzle.open === 1 && g.puzzle.press === 1);
  finish(g);
});

test('only the green band locks the canal and excess water drains safely', () => {
  const g = approachBridge(5);
  blow(g);
  drive(g, 2, 1);
  assert.equal(g.puzzle.level, -1.45);
  whistle(g);
  for (let i = 0; i < 3; i++) {
    blow(g);
    blow(g);
    drive(g, 0.92, 1);
    if (i === 0) {
      assert.ok(g.puzzle.level < -0.6);
      whistle(g);
    }
  }
  whistle(g);
  assert.ok(!g.puzzle.locked && g.puzzle.level > 0.2);
  drive(g, 2, 1);
  assert.ok(!g.checkpoint && g.player.x < -7.5 && g.ducks.every((d) => d.x < -5));
  assert.match(cue(g, false), /绿线/);
  whistle(g);
  blow(g);
  drive(g, 1);
  assert.equal(g.checkpoint, 1);
  recover(g);
  assert.equal(g.puzzle.level, 0);
  assert.ok(g.puzzle.locked);
  finish(g);
});

test('the raft waits for a full batch, remembers both landings and carries the car last', () => {
  const g = approachBridge(6);
  whistle(g);
  drive(g, 4, 1);
  assert.equal(g.puzzle.phase, 'wait');
  for (const [i, count] of [2, 3].entries()) {
    drive(g, 2, 1);
    whistle(g);
    blow(g);
    drive(g, 3, 1);
    assert.equal(g.puzzle.phase, 'ready');
    assert.equal(g.ducks.filter((d) => Math.abs(d.x - g.puzzle.raft) < 1).length, i ? 1 : 2);
    assert.ok(g.player.x < -9.9);
    blow(g);
    drive(g, 1, 1);
    assert.equal(g.puzzle.phase, 'out');
    assert.equal(g.checkpoint, i);
    drive(g, 3.5);
    assert.equal(g.checkpoint, i + 1);
    recover(g);
    assert.equal(g.puzzle.delivered, count);
    assert.equal(g.ducks.filter((d) => d.stage === 5 && d.x > 7.4).length, count);
    assert.ok(!g.won);
  }
  drive(g, 3, 1);
  assert.equal(g.puzzle.phase, 'sailing');
  const distance = g.player.distance;
  drive(g, 1, -1, 1);
  assert.equal(g.player.distance, distance);
  assert.equal(g.player.x, g.puzzle.raft);
  drive(g, 5, -1);
  assert.ok(!g.won && g.player.x >= 4.4);
  finish(g);
});

test('a return to the meadow while boarding never strands the last passenger', () => {
  const g = bridgeStart(6);
  drive(g, 2, 1);
  whistle(g);
  drive(g, 5, -1);
  assert.ok(!g.onBridge && g.puzzle.phase === 'ready');
  blow(g);
  drive(g, 2);
  assert.equal(g.puzzle.raft, -4.4);
  for (let i = 0; i < 900 && g.player.x < -10; i++) step(g, 1);
  blow(g);
  drive(g, 6);
  assert.equal(g.puzzle.delivered, 2);
  whistle(g);
  drive(g, 3);
  blow(g);
  drive(g, 6);
  finish(g);
});
