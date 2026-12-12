import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createJourney, readSave, writeSave } from '../src/storage.js';
import { levels } from '../src/levels.js';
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
  for (let id = 2; id < 6; id++) {
    journey.remember({ ...createGame(id), won: true });
    assert.deepEqual(readSave(), {
      level: id + 1, unlocked: id + 1, checkpoint: 0, progress: 0, skipped: [], finished: false,
    });
  }
  journey.remember({ ...createGame(6), won: true });
  assert.ok(journey.save.finished);
  assert.deepEqual(readSave(), journey.save);
  assert.equal(journey.save.level, 6);
  assert.ok(journey.select(2));
  assert.equal(journey.replay, false);
  journey.remember(createGame(2));
  assert.equal(readSave().level, 2);
  assert.equal(readSave().unlocked, 6);
  assert.equal(readSave().finished, false);
});

test('a completed three-level v1 journey resumes at the forest, even after a replay', (t) => {
  storage(t, { level: 3, unlocked: 3, checkpoint: 0, progress: 0, skipped: [], finished: true });
  const journey = createJourney();
  const forest = { level: 4, unlocked: 4, checkpoint: 0, progress: 0, skipped: [], finished: false };
  assert.deepEqual(journey.save, forest);
  assert.equal(journey.select(5), false);
  assert.ok(journey.select(3));
  journey.remember({ ...createGame(3), won: true });
  assert.deepEqual(readSave(), forest);
  journey.leaveReplay();
  journey.remember(createGame(4, undefined, 1));
  assert.deepEqual(readSave(), { ...forest, progress: 1 });
});

test('bridge checkpoints are limited to the stages of each crossing', (t) => {
  storage(t, null);
  for (const [index, max] of [0, 1, 1, 1, 1, 2].entries()) {
    const level = index + 1;
    writeSave({ level, unlocked: level, progress: 0, checkpoint: max });
    assert.equal(readSave().checkpoint, 0);
    for (const checkpoint of [0, 1, 2, 3, -1, '1', 1.5]) {
      writeSave({ level, unlocked: level, checkpoint });
      const valid = Number.isInteger(checkpoint) && checkpoint >= 0 && checkpoint <= max;
      assert.equal(readSave().checkpoint, valid ? checkpoint : 0);
    }
  }
});

test('replaying an unlocked level keeps the second ferry crossing and detour', (t) => {
  const saved = {
    level: 6, unlocked: 6, checkpoint: 2, progress: levels[6].gates.length + 1,
    skipped: [2], finished: false,
  };
  storage(t, saved);
  const journey = createJourney();
  assert.ok(journey.select(6));
  journey.remember(createGame(6));
  journey.remember({ ...createGame(6), won: true });
  assert.deepEqual(journey.save, saved);
  assert.deepEqual(readSave(), saved);
});

test('invalid saves and locked or malformed chapter selections cannot skip levels', (t) => {
  storage(t, null);
  for (const [level, unlocked] of [[0, 1], [7, 7], [5, 4], [1, 7], ['2', 3], [2, 3.5]]) {
    writeSave({ level, unlocked });
    assert.equal(readSave(), null);
  }
  writeSave({ level: 4, unlocked: 4, progress: 999, skipped: [0], finished: true });
  const journey = createJourney();
  assert.deepEqual(journey.save, { level: 4, unlocked: 4, checkpoint: 0, skipped: [], finished: false });
  for (const id of [5, 7, '2', 'constructor', 0, 1.5]) assert.equal(journey.select(id), false);
  assert.equal(journey.replay, false);
  writeSave({ level: 6, unlocked: 6, progress: 3, skipped: [-1, 2, 2, 1.5, 3, '2'] });
  assert.deepEqual(readSave().skipped, [2]);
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
