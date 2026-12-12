// Each obstacle has a safe turnout in front of it. Crossing the far edge
// commits a checkpoint, so calling the flock back never closes a gate on it.
export const stopDistance = 4.55;
export const farLane = -5.8;
export const nearLane = -1.5;
export const clearSide = (gate, z) => (gate.targets[0] === 0 ? z <= -4.98 : z >= -1.92);
export const pastTrail = (g) => g.progress > g.level.gates.length;

export function turnout(level, progress) {
  if (progress > level.gates.length) return [level.start, level.base];
  if (!progress) return [level.origin, -1.85];
  const gate = level.gates[progress - 1];
  return [gate.x + stopDistance, gate.kind === 'hedge' ? (gate.targets[0] ? nearLane : farLane) : -3.45];
}

export function gateStates(level, progress) {
  return level.gates.map(({ targets, kind }, i) => ({
    open: +(i < progress && kind !== 'hedge'),
    lit: targets.map(() => i < progress && kind === 'mill'),
    pressure: +(i < progress),
    active: i < progress && kind !== 'hedge',
    called: false,
  }));
}

export function callGate(g) {
  const gate = g.level.gates[g.progress];
  if (gate?.kind === 'call' && gate.x - g.player.x < 9.8) {
    g.gates[g.progress].called = true;
  }
}

export function blow(g) {
  if (g.won || g.aiming || g.bubble || g.cooldown > 0 || g.pulling || g.crossing) return;
  // At a turnout an upward/downward move ends facing the verge. Turn the
  // whole toy back towards the road before blowing a bubble.
  const next = g.level.gates[g.progress];
  if (next && next.x - g.player.x < 11 && Math.abs(g.player.yaw) > 0.08) {
    g.aiming = true;
    return;
  }
  const p = g.player;
  const dx = Math.cos(p.yaw),
    dz = -Math.sin(p.yaw);
  g.bubble = { x: p.x + dx * 2.67, y: p.y + 1.64, z: p.z + dz * 2.67, dx, dz, age: 0 };
  g.cooldown = 0.47;
  g.sound('bubble');
}

function pop(g, hit) {
  const { x, y, z } = g.bubble;
  g.burst = { x, y, z, age: 0, hit };
  g.bubble = null;
  g.sound('pop');
}

export function updateTrail(g, dt) {
  g.cooldown = Math.max(0, g.cooldown - dt);
  if (g.burst && (g.burst.age += dt) > 0.75) g.burst = null;
  if (g.aiming && Math.abs(g.player.yaw) < 0.02) {
    g.aiming = false;
    blow(g);
  }
  const gate = g.level.gates[g.progress],
    state = g.gates[g.progress];
  const b = g.bubble;
  if (b) {
    b.age += dt;
    b.x += 12 * dt * b.dx;
    b.z += 12 * dt * b.dz;
    b.y += dt * 0.24 * Math.cos(7 * b.age);
    if (
      gate &&
      !state.active &&
      b.x >= gate.x - 1.15 &&
      b.x < gate.x + 0.1 &&
      b.z >= -8.4 &&
      b.z <= 0.88
    ) {
      let hit = false;
      if (gate.kind === 'mill') {
        const i = gate.targets.findIndex((z) => Math.abs(z - b.z) < 1.32);
        if (i >= 0 && !state.lit[i]) {
          state.lit[i] = true;
          hit = true;
          state.active = state.lit.every(Boolean);
        }
      } else if (gate.kind === 'hay') hit = state.active = true;
      pop(g, hit);
    } else if (b.age >= 0.85) pop(g, false);
  }
  if (!gate) return;
  if (gate.kind === 'call' && state.called && !state.active) {
    state.pressure = g.ducks.filter((d, i) => d.x >= gate.x - 1.3 - i * 1.14).length / 3;
    if (state.pressure === 1) state.active = true;
  }
  if (state.active && state.open < 1) {
    if (state.open === 0) g.sound('open');
    state.open = Math.min(1, state.open + dt / 0.85);
  }
}

// Short, diegetic cues appear only after stopping at a closed passage.
export function cue(g, touch) {
  if (g.docked && !g.pulling && !g.crossing)
    return touch ? '吹哨，叫小鸭来帮忙' : '按空格，叫小鸭来帮忙';
  const gate = g.level.gates[g.progress];
  if (!gate || gate.x - g.player.x > 7.6 || g.gates[g.progress].active) return '';
  const pop = touch ? '点泡泡' : '按 F 吹泡泡';
  const up = touch ? '向上推' : '按 ↑ 或 W',
    down = touch ? '向下推' : '按 ↓ 或 S';
  if (gate.kind === 'hay') return pop + '，让草捆飘起来';
  if (gate.kind === 'call')
    return g.gates[g.progress].called ? '' : touch ? '吹哨，叫伙伴来踩脚印' : '按空格，叫伙伴来踩脚印';
  if (gate.kind === 'hedge')
    return clearSide(gate, g.player.z) ? '' : (gate.targets[0] ? down : up) + '，绕开花丛';
  const remaining = gate.targets.filter((z, i) => !g.gates[g.progress].lit[i]);
  if (remaining.some((z) => Math.abs(g.player.z - z) < 1.32)) return pop + '，转动小风车';
  return (remaining[0] < g.player.z ? up : down) + '，对准风车';
}
