import { createGame, step, whistle } from '../src/simulation.js';
import { blow } from '../src/trail.js';

// Depart the last hay checkpoint. Ease into the near lane and stop at the
// same bearing shown in the report. Throttle alone must not undo the turn.
export function dockApproach(stick = false, inspect = () => {}) {
  const g = createGame(6, undefined, 4);
  const { player: p, level: l, puzzle: q } = g;
  const keys = [];
  let heading, maxSlip = 0, maxTurn = 0;
  function hold(key, ticks) {
    keys.push([key, ticks]);
    const x = key === 'stick' ? Math.cos(heading) : Number(key === 'w') - Number(key === 's');
    const z = key === 'stick' ? -Math.sin(heading) : Number(key === 'd') - Number(key === 'a');
    for (let i = 0; i < ticks; i++) {
      const { x: oldX, z: oldZ } = p;
      step(g, x, z, key !== 'stick');
      if (heading != null) maxTurn = Math.max(maxTurn, Math.abs(p.yaw - heading));
      const slip = (p.x - oldX) * Math.sin(p.yaw) + (p.z - oldZ) * Math.cos(p.yaw);
      maxSlip = Math.max(maxSlip, Math.abs(slip));
      inspect(g);
    }
  }
  function stroke(key, ticks) {
    hold(key, ticks);
    hold('', 60);
  }
  const pose = () => ({ x: p.x, z: p.z, yaw: p.yaw });
  stroke('d', 70);
  stroke('w', 60);
  stroke('a', 70);
  stroke('w', 488);
  stroke('a', 43);
  const from = pose();
  // Keep setup and reverse identical. Compare keyboard throttle with a
  // full stick input in that same direction for the diagonal segment.
  heading = p.yaw;
  stroke(stick ? 'stick' : 'w', 192);
  const diagonal = pose();
  heading = undefined;
  const clear = Math.abs(from.x + 17) < 0.2 && Math.abs(from.z - l.base) < 0.15 &&
    Math.abs(from.yaw - 0.9675) < 0.01 && diagonal.x > l.start + 0.8 &&
    diagonal.z < -6.7 && maxTurn < 1e-6;
  stroke('s', 192);
  const returned = pose();
  const reversed = Math.hypot(returned.x - from.x, returned.z - from.z) < 0.05 &&
    Math.abs(returned.yaw - from.yaw) < 1e-6;
  stroke('d', 43);
  stroke('w', 210);
  const dock = pose();
  const passed = clear && reversed && maxSlip < 1e-9 && p.x >= -l.edge - 4.3 &&
    p.x <= -l.edge - 2.5 && Math.abs(p.z - l.base) < 0.18 && q.phase === 'wait';
  return { g, report: { keys, from, diagonal, returned, dock, maxTurn, maxSlip, clear, reversed, passed } };
}

export function finishFerry(g) {
  const drive = (n, x = 0) => {
    for (let i = 0; i < n; i++) step(g, x, 0, true);
  };
  for (let i = 0; i < 2; i++) {
    whistle(g);
    drive(360);
    blow(g);
    drive(840);
  }
  drive(1080, 1);
  return g.won && g.ducks.every((d) => d.stage === 5 && d.x > g.level.edge);
}
