import { createGame, step, whistle } from '../src/simulation.js';

// Keyboard input at 120 Hz. The outer lane clears the bundles in the forest
// and the last windmill post at the ferry, without opening either obstacle.
export function edgePass(level, inspect = () => {}) {
  const g = createGame(level);
  const p = g.player;
  const forest = level === 4;
  const index = forest ? 0 : 2;
  const gate = g.level.gates[index];
  const keys = [];
  let blocked = 0;
  function hold(key, ticks) {
    keys.push([key, ticks]);
    const x = Number(key === 'w') - Number(key === 's');
    const z = Number(key === 'd') - Number(key === 'a');
    if (key === 'space') whistle(g);
    for (let i = 0; i < ticks; i++) {
      step(g, x, z, true);
      if (x && !p.speed) blocked++;
      inspect(g);
    }
  }
  if (!forest) hold('space', 340);
  hold('a', 70);
  hold('', 60);
  hold('w', forest ? 214 : 218);
  hold('', 60);
  hold('d', 70);
  hold('', 60);
  const lane = p.z, start = p.x;
  hold('w', forest ? 480 : 1400);
  hold('', 60);
  const past = p.x;
  const skipped = g.skipped.includes(index) && !g.gates[index].open;
  hold('s', forest ? 480 : 1400);
  hold('', 60);
  const returned = p.x;
  // A straight pass fits, but a broadside pivot at the gate must stop.
  hold('w', forest ? 258 : 1213);
  hold('', 60);
  const pivot = p.x;
  hold('a', 70);
  const turn = p.yaw;
  const passed = !blocked && skipped && past > gate.x + 4.55 && Math.abs(returned - start) < 0.01 &&
    Math.abs(pivot - gate.x) < 0.1 && turn > 0.05 && turn < Math.PI / 2;
  return { index, keys, start, lane, past, returned, skipped, blocked, pivot, turn, passed };
}
