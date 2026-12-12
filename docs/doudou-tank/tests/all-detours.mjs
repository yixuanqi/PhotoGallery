import { createGame, step, recover } from '../src/simulation.js';
import { levels } from '../src/levels.js';
import { hasDetour } from '../src/trail.js';

// Approach from the preceding save. Allow 1.70 from the centerline on either
// side so the same line can be driven after turning the vehicle around.
function detour(level, index, gate, inspect, reload) {
  let g = createGame(level, undefined, index);
  const near = gate.kind === 'hedge' && gate.targets[0] === 1;
  const edge = gate.kind === 'hay' ? -6.63 : gate.kind === 'mill' ? -7.43 : near ? -4.85 : -2.2;
  const lane = edge + (near ? 1 : -1) * (1.70 + 0.22);
  let blocked = 0;
  function hold(ticks, drive = 0, turn = 0) {
    for (let i = 0; i < ticks; i++) {
      step(g, drive, turn, true);
      if (drive && !g.player.speed) blocked++;
      inspect(g);
    }
  }
  function pivot(direction, ticks = 70) {
    hold(ticks, 0, direction);
    hold(60);
  }
  function lineUp() {
    const p = g.player;
    const direction = Math.sign(lane - p.z);
    pivot(direction);
    // Release early enough to coast to the line, including short changes
    // of lane where full speed is never reached. Stopping distance is
    // speed squared divided by twice the 19 units/s² braking rate.
    for (let i = 0; i < 300 && (lane - p.z) * direction > p.speed ** 2 / (2 * 19); i++)
      hold(1, 1);
    hold(60);
    pivot(-direction);
    return p.z;
  }
  function driveTo(x, throttle) {
    const dir = Math.sign(x - g.player.x);
    for (let i = 0; i < 600 && (x - g.player.x) * dir > 0.5; i++) hold(1, throttle);
    hold(60);
    return g.player.x;
  }
  const outbound = lineUp();
  const past = driveTo(gate.x + 5, 1);
  // Back up beside the still-closed gate. A broadside pivot must stop.
  const pivotX = driveTo(gate.x, -1);
  pivot(near ? -1 : 1);
  const turn = Math.abs(g.player.yaw);
  // The browser model replay uses R. The Node test reloads a persisted save.
  if (reload) g = reload(g);
  else recover(g);
  const restored = g.progress === index + 1 && !g.gates[index].open &&
    (gate.kind === 'hedge' || g.skipped.includes(index));
  const inbound = lineUp();
  pivot(-1, 140);
  const returned = driveTo(gate.x - 5, 1);
  const passed = !blocked && restored && Math.abs(outbound - lane) < 0.06 &&
    Math.abs(inbound - lane) < 0.06 && past > gate.x + 4.55 && returned < gate.x - 4.55 &&
    Math.abs(pivotX - gate.x) < 0.06 && turn > 0.04 && turn < Math.PI / 2 &&
    Math.abs(Math.abs(g.player.yaw) - Math.PI) < 1e-6;
  return { index, passed, lane, outbound, past, pivotX, turn, restored, inbound, returned, blocked };
}

export function allDetours(level, inspect = () => {}, reload) {
  const passes = [];
  for (const [index, gate] of levels[level].gates.entries())
    if (hasDetour(gate)) passes.push(detour(level, index, gate, inspect, reload));
  return { passed: passes.every((p) => p.passed), passes };
}
