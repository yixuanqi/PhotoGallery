import { createGame, step } from '../src/simulation.js';
import { blow } from '../src/trail.js';

// Same keys as the browser repro. Stay on this line in both directions,
// then try to turn in the narrow space alongside the flowers.
export function hedgePass(level, inspect = () => {}) {
  const g = createGame(level);
  const gate = g.level.gates[1];
  function hold(ticks, x = 0, z = 0) {
    for (let i = 0; i < ticks; i++) {
      step(g, x, z, true);
      inspect(g);
    }
  }
  blow(g);
  hold(228);
  hold(582, 1);
  hold(60);
  hold(70, 0, -1);
  hold(60);
  hold(84, 1);
  hold(60);
  hold(70, 0, 1);
  hold(60);
  const result = { start: g.player.x, lane: g.player.z, blocked: 0 };
  for (const direction of [1, -1]) {
    for (let i = 0; i < 369; i++) {
      hold(1, direction);
      if (!g.player.speed) result.blocked++;
    }
    hold(60);
    if (direction === 1) {
      result.past = g.player.x;
      result.progress = g.progress;
    } else result.returned = g.player.x;
  }
  hold(180, 1);
  hold(60);
  result.pivotX = g.player.x;
  hold(70, 0, -1);
  hold(70, 0, 1);
  result.passed = !result.blocked && result.progress === 2 && result.past > gate.x + 4.55 &&
    Math.abs(result.returned - result.start) < 0.01 && Math.abs(result.pivotX - gate.x) < 0.3;
  return result;
}
