import { createGame, step } from '../src/simulation.js';
import { levels } from '../src/levels.js';

// Replay the 839cb37 measurements at the last gate, before the crossing save.
// Here the stick starts from rest, so its initial turn is intentional.
export function grassApproach(level, stick, inspect = () => {}) {
  const l = levels[level];
  const g = createGame(level, undefined, l.gates.length);
  const p = g.player;
  const pose = () => ({ x: p.x, z: p.z, yaw: p.yaw });
  let heading, maxTurn = 0, maxSlip = 0;
  function hold(n, x = 0, z = 0, relative = true) {
    for (let i = 0; i < n; i++) {
      const { x: oldX, z: oldZ, yaw } = p;
      step(g, x, z, relative);
      const slip = (p.x - oldX) * Math.sin(p.yaw) + (p.z - oldZ) * Math.cos(p.yaw);
      maxSlip = Math.max(maxSlip, Math.abs(slip));
      if (heading != null) {
        // A steering correction away from the chosen angle also fails mid-stroke.
        if (stick && !relative)
          maxTurn = Math.max(maxTurn, yaw - p.yaw, p.yaw - heading);
        else maxTurn = Math.max(maxTurn, Math.abs(p.yaw - heading));
      }
      inspect(g);
    }
  }
  if (!stick) {
    hold(43, 0, -1);
    hold(60);
  }
  const from = pose();
  heading = stick ? Math.atan2(52, 36) : p.yaw;
  if (stick) hold(220, Math.cos(heading), -Math.sin(heading), false);
  else hold(192, 1);
  hold(60);
  const diagonal = pose();
  const clear = Math.abs(heading - 0.9675) < 0.01 && maxTurn < (stick ? 0.04 : 1e-6) &&
    p.x - from.x > 3 && from.z - p.z > 4.8 && !g.onBridge;
  // Back out along the same tracks using the keyboard S input in both runs.
  hold(192, -1);
  hold(60);
  const returned = pose();
  const reversed = Math.hypot(p.x - from.x, p.z - from.z) < 0.05 &&
    Math.abs(p.yaw - heading) < 1e-6;
  const passed = clear && reversed && maxSlip < 1e-9 && g.progress === l.gates.length;
  return { from, diagonal, returned, maxTurn, maxSlip, clear, reversed, passed };
}
