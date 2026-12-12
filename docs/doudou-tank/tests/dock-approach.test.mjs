import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dockApproach, finishFerry } from './dock-approach.mjs';
import { bridgeStart, recover, step, whistle } from '../src/simulation.js';
import { blow } from '../src/trail.js';

for (const stick of [false, true]) {
  test((stick ? 'stick' : 'keyboard') + ': head diagonally across the ferry lawn and drive back to board', () => {
    const { g, report } = dockApproach(stick);
    assert.ok(report.clear, JSON.stringify(report));
    assert.ok(report.reversed, JSON.stringify(report.returned));
    assert.ok(report.passed, JSON.stringify(report.dock));
    assert.ok(finishFerry(g));
  });
}

test('a parked raft does not grab a turn at the lip or a vehicle outside the lane', () => {
  for (const turn of [-1, 1]) {
    const g = bridgeStart(6);
    g.checkpoint = 2;
    recover(g);
    const hold = (ticks, throttle, steer) => {
      for (let i = 0; i < ticks; i++) step(g, throttle, steer, true);
    };
    hold(137, 1, 0);
    hold(60, 0, 0);
    assert.ok(Math.abs(g.player.x + 9.935) < 0.01);
    hold(120, 0, turn);
    assert.ok(Math.abs(g.player.yaw) > 0.8);
    assert.equal(g.puzzle.phase, 'drive');
    assert.ok(g.player.x < -g.level.edge - 2.52);
  }
});

test('the upstream grass is outside the whistle and launch area on every visit', () => {
  for (const checkpoint of [0, 1, 2]) {
    const g = bridgeStart(6);
    g.checkpoint = checkpoint;
    recover(g);
    for (let i = 0; i < 90; i++) step(g, 0, -1);
    for (let i = 0; i < 360; i++) step(g, 1);
    assert.ok(g.player.x >= -g.level.edge - 4.3 && g.player.z < -2.5);
    whistle(g);
    blow(g);
    for (let i = 0; i < 480; i++) step(g, 1);
    assert.equal(g.puzzle.phase, checkpoint === 2 ? 'drive' : 'wait');
    assert.ok(g.player.x <= -g.level.edge - 2.52 && !g.won);
  }
});
