import { createGame, step, whistle } from '../src/simulation.js';
import { blow } from '../src/trail.js';

// Replay with driving inputs. No teleporting, shortcuts or writes to scene state.
export function approachBridge(id, inspect = () => {}) {
  const g = createGame(id);
  function tick(x = 0, z = 0) {
    const { x: oldX, z: oldZ } = g.player;
    step(g, x, z);
    const p = g.player;
    const slip = (p.x - oldX) * Math.sin(p.yaw) + (p.z - oldZ) * Math.cos(p.yaw);
    if (Math.abs(slip) > 1e-9) throw Error('sideways displacement ' + slip);
    inspect(g);
  }
  function until(fn, x = 0, z = 0) {
    for (let i = 0; i < 1440; i++) {
      if (fn()) return;
      tick(x, z);
    }
    throw Error(JSON.stringify([g.level.id, g.progress, g.player, g.gates]));
  }
  function lane(far) {
    until(() => (far ? g.player.z <= -5.75 : g.player.z >= -1.55), 0, far ? -1 : 1);
    until(() => !g.player.speed);
  }
  for (const [i, gate] of g.level.gates.entries()) {
    until(() => g.player.x >= gate.x - 4.57, 1);
    until(() => !g.player.speed);
    const state = g.gates[i];
    if (gate.kind === 'hedge') {
      const far = gate.targets[0] === 0;
      if (far ? g.player.z > -4.98 : g.player.z < -1.92) lane(far);
      continue;
    }
    if (gate.kind === 'hay') blow(g);
    if (gate.kind === 'call') whistle(g);
    if (gate.kind === 'mill')
      for (const [j, z] of gate.targets.entries()) {
        if (Math.abs(z - g.player.z) > 1) lane(z < -3);
        blow(g);
        until(() => state.lit[j] && !g.cooldown);
      }
    until(() => state.open === 1);
  }
  until(() => g.progress > g.level.gates.length, 1);
  until(() => !g.player.speed);
  return g;
}
