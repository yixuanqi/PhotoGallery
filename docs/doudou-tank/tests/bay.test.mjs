import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, recover, step, whistle } from '../src/simulation.js';
import { levels, lastLevel } from '../src/levels.js';
import { createJourney } from '../src/storage.js';
import { blow } from '../src/trail.js';
import { climb, descend, shore, hill, stop } from './bay-route.mjs';

function play(g, route) {
  for (const [key, n] of route) {
    for (let i = 0; i < n; i++) {
      step(g, +(key === 'W') - (key === 'S'), +(key === 'D') - (key === 'A'), true);
      for (const [j, d] of g.ducks.entries())
        if (j) assert.ok(g.ducks[j - 1].x - d.x > 1.09999);
      const p = g.player;
      assert.ok(Number.isFinite(p.y + p.pitch + p.roll));
    }
  }
}

function visit() {
  const events = [];
  const g = createGame('bay', (name, i) => events.push([name, i]));
  return { g, events };
}

test('the shore and the flower path end on the same bank with all three ducks', () => {
  const landings = [];
  for (const route of [shore, hill]) {
    const { g, events } = visit();
    play(g, route);
    assert.ok(g.won && g.player.x > g.level.edge + 2.52);
    assert.ok(g.ducks.every((d) => d.stage === 5 && d.speed === 0));
    assert.deepEqual(events.filter(([name]) => name === 'chime').map((e) => e[1]),
      route === hill ? [0, 1, 2] : []);
    assert.equal(events.filter(([name]) => name === 'harmony').length, +(route === hill));
    assert.equal(g.puzzle.singing, false);
    landings.push(g.ducks.map((d) => d.x));
  }
  assert.deepEqual(landings[0], landings[1]);
});

test('pass the fork, turn back at the bridge and whistle during the reverse-order chorus', () => {
  const { g, events } = visit();
  play(g, [['W', 1120], stop]);
  assert.ok(g.onBridge && g.player.x < -6.12);
  whistle(g);
  blow(g);
  play(g, [['A', 70], stop, ['W', 250], stop, ['D', 70], stop, ['S', 734], stop]);
  assert.deepEqual(events.filter(([name]) => name === 'chime').map((e) => e[1]), [2, 1, 0]);
  assert.ok(g.puzzle.singing && g.ducks.every((d) => d.sing > 0));
  whistle(g);
  assert.equal(g.puzzle.singing, false);
  assert.deepEqual(events.slice(-2).map(([name]) => name), ['hush', 'call']);
  play(g, [['W', 618], stop, ...descend, ['W', 780]]);
  assert.equal(events.filter(([name]) => name === 'chime').length, 3);
  assert.ok(g.won);
});

test('the flock can finish after a single bell without the other two or a whistle', () => {
  const { g, events } = visit();
  play(g, [...climb, ['W', 270], stop, ...descend, ...shore]);
  assert.ok(g.won && g.puzzle.rings[0] > 0 && g.puzzle.rings[1] < 0);
  assert.ok(!events.some(([name]) => name === 'harmony'));
});

test('recovery keeps discovered bells, while replay starts with a fresh set', () => {
  const { g, events } = visit();
  play(g, [...climb, ['W', 270], stop]);
  assert.ok(g.player.y > 0.7);
  const first = g.puzzle.rings[0];
  recover(g);
  assert.equal(g.player.x, -50);
  play(g, [...climb, ['W', 720], stop]);
  assert.ok(g.puzzle.singing);
  assert.equal(g.puzzle.rings[0], first);
  recover(g);
  assert.equal(g.puzzle.singing, false);
  assert.equal(events.filter(([name]) => name === 'chime').length, 3);
  assert.deepEqual(visit().g.puzzle.rings, [-1, -1, -1]);
});

test('bay entry, its bridge save and its ending never write to a numbered journey', (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  let writes = 0;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true,
    value: { getItem: () => null, setItem: () => writes++ } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  assert.equal(lastLevel, 6);
  assert.equal(Object.keys(levels).length, 6);
  const { g } = visit();
  const journey = createJourney();
  journey.remember(g);
  assert.equal(journey.save, null);
  journey.remember(createGame(4));
  const save = journey.save;
  play(g, [['W', 1120], stop]);
  journey.remember(g);
  recover(g);
  assert.equal(g.player.x, -10);
  play(g, shore);
  assert.ok(g.won);
  journey.remember(g);
  assert.equal(writes, 1);
  assert.equal(journey.save, save);
});
