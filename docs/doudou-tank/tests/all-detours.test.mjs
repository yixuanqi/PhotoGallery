import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/simulation.js';
import { createJourney, readSave } from '../src/storage.js';
import { obstructed } from '../src/trail.js';
import { allDetours } from './all-detours.mjs';

const counts = [2, 3, 5, 2, 1, 3];
for (const [i, count] of counts.entries()) {
  const id = i + 1;
  test('level ' + id + ': skim, reverse, pivot and reload all ' + count + ' detours', (t) => {
    const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    const store = new Map();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    });
    t.after(() => {
      if (old) Object.defineProperty(globalThis, 'localStorage', old);
      else delete globalThis.localStorage;
    });

    const result = allDetours(id, (g) => {
      const p = g.player;
      assert.ok(!obstructed(g, p.x, p.z), 'overlap at ' + p.x + ', ' + p.z);
    }, (g) => {
      const journey = createJourney();
      journey.remember(g);
      const save = readSave();
      assert.equal(save.level, id);
      assert.equal(save.progress, g.progress);
      assert.deepEqual(save.skipped, g.skipped);
      return createGame(save.level, undefined, save.progress, save.skipped);
    });
    assert.equal(result.passes.length, count);
    for (const pass of result.passes) assert.ok(pass.passed, JSON.stringify(pass));
  });
}
