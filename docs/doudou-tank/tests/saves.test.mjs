import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createJourney, readSave } from '../src/storage.js';
import { createGame } from '../src/simulation.js';

function storage(t, initial, denied = false) {
  let raw = JSON.stringify(initial);
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem(key) {
        if (denied) throw Error('No storage');
        assert.equal(key, 'doudou.journey.v1');
        return raw;
      },
      setItem(key, value) {
        if (denied) throw Error('No storage');
        assert.equal(key, 'doudou.journey.v1');
        raw = value;
      },
    },
  });
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'localStorage', old);
    else delete globalThis.localStorage;
  });
}

test('chapter selection, retry and win cannot replace a saved detour', (t) => {
  const saved = { level: 3, unlocked: 3, progress: 8, skipped: [2, 4], checkpoint: 1, finished: false };
  storage(t, saved);
  const journey = createJourney();
  for (const id of [1, 3]) {
    assert.ok(journey.select(id));
    assert.ok(journey.replay);
    journey.remember(createGame(id));
    journey.remember(createGame(id, undefined, 2));
    journey.remember(createGame(id));
    journey.remember({ ...createGame(id), won: true });
    assert.deepEqual(journey.save, saved);
    assert.deepEqual(readSave(), saved);
    journey.leaveReplay();
  }
  const restored = createGame(3, undefined, journey.save.progress, journey.save.skipped);
  assert.equal(restored.gates[2].open, 0);
  assert.equal(restored.gates[4].open, 0);
  journey.remember(createGame(3));
  assert.equal(readSave().checkpoint, 0);
  assert.equal(readSave().progress, 0);
});

test('legacy checkpoints are protected and completed journeys can start a saved chapter', (t) => {
  const legacy = { level: 2, unlocked: 2, checkpoint: 1, finished: false };
  storage(t, legacy);
  const journey = createJourney();
  assert.equal(journey.select(3), false);
  assert.equal(journey.replay, false);
  assert.ok(journey.select(2));
  journey.remember(createGame(2));
  assert.deepEqual(journey.save, legacy);
  journey.leaveReplay();
  journey.remember({ ...createGame(2), won: true });
  journey.remember({ ...createGame(3), won: true });
  assert.ok(journey.save.finished);
  assert.ok(journey.select(2));
  assert.equal(journey.replay, false);
  journey.remember(createGame(2));
  assert.equal(readSave().level, 2);
  assert.equal(readSave().unlocked, 3);
  assert.equal(readSave().finished, false);
});

test('denied storage keeps an independent in-page journey while replaying', (t) => {
  storage(t, null, true);
  const journey = createJourney();
  journey.remember(createGame(2, undefined, 4, [2]));
  assert.equal(journey.storageOK, false);
  assert.ok(journey.select(1));
  journey.remember(createGame(1));
  assert.equal(journey.save.level, 2);
  assert.deepEqual(journey.save.skipped, [2]);
  assert.equal(readSave(), null);
});
