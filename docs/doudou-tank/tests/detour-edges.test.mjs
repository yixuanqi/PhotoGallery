import { test } from 'node:test';
import assert from 'node:assert/strict';
import { edgePass } from './detour-edges.mjs';
import { obstructed } from '../src/trail.js';
import { createGame } from '../src/simulation.js';

for (const level of [4, 6]) {
  test('drive both ways and pivot beside the closed detour in level ' + level, () => {
    const result = edgePass(level, (g) => {
      assert.ok(!obstructed(g, g.player.x, g.player.z));
    });
    assert.ok(result.passed, JSON.stringify(result));
  });
}

test('the tracks and duck deck can skim the outer edges but cannot enter them', () => {
  for (const level of [1, 2, 3, 4, 6]) {
    const g = createGame(level);
    for (const gate of g.level.gates) {
      if (gate.kind !== 'hay' && !gate.detour) continue;
      const edge = gate.kind === 'hay' ? -6.63 : -7.43;
      for (const yaw of [0, Math.PI]) {
        const lane = edge - (yaw === 0 ? 1.7 : 1.4);
        assert.ok(!obstructed(g, gate.x, lane - 0.05, yaw));
        assert.ok(obstructed(g, gate.x, lane + 0.1, yaw));
        assert.ok(obstructed(g, gate.x, lane - 0.05, yaw + Math.PI / 2));
      }
    }
  }
});
