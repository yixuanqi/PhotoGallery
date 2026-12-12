import { bubbleCrossing, riverCue, canEnter, canPush, laneEdge } from './crossings.js';
import { bayCue } from './bay.js';

// Each obstacle has a safe turnout in front of it. Crossing the far edge
// commits a checkpoint, so calling the flock back never closes a gate on it.
export const stopDistance = 4.55;
export const farLane = -5.8;
export const nearLane = -1.5;
export const hasDetour = (gate) => gate.kind === 'hay' || gate.kind === 'hedge' || !!gate.detour;

// Keep room for a curved pass outside the rear flower bed.
export function bounds(gate) {
  if (!hasDetour(gate)) return [-17, 1.1];
  if (gate.kind === 'hay') return [-6.63, 0.62];
  if (gate.kind === 'mill') return [-7.43, 1.1];
  return gate.targets[0] ? [-7.35, -4.85] : [-2.2, 0.85];
}

// For close passes and pivots, test the tracks and the
// overhanging duck deck separately, on both world axes and both vehicle axes.
function touchesBox(cx, cz, halfX, halfZ, x, z, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const cos = Math.abs(c), sin = Math.abs(s);
  function overlaps(halfLength, halfWidth, side) {
    const dx = x - cx + side * s;
    const dz = z - cz + side * c;
    return (
      Math.abs(dx) < halfX + halfLength * cos + halfWidth * sin &&
      Math.abs(dz) < halfZ + halfLength * sin + halfWidth * cos &&
      Math.abs(dx * c - dz * s) < halfLength + halfX * cos + halfZ * sin &&
      Math.abs(dx * s + dz * c) < halfWidth + halfX * sin + halfZ * cos
    );
  }
  // Half sizes include the moving cleats, deck bevel and slight body roll.
  return overlaps(2.52, 1.4, 0) || overlaps(2.36, 0.48, 1.22);
}

export function obstructed(g, x, z, yaw = g.player.yaw) {
  const { dock, bank, edge } = g.level;
  const hits = (cx, cz, hx, hz) => touchesBox(cx, cz, hx, hz, x, z, yaw);
  if (x > -20 && x < 0) {
    // A corner can leave the bank before the nose does in a sharp turn.
    // The pond ramp has solid ground under the overhanging corners. Its
    // crest is a pivot stop, not a drop into open water.
    if (!bank?.ramp && !canEnter(g, z, yaw)) {
      if (hits(0, 0, edge - 1e-8, 20)) return true;
      if (bank?.apron && hits(-edge - bank.apron / 2, g.level.base, bank.apron / 2 - 1e-8, 2.34))
        return true;
    }
    if (bank?.sign && hits(...bank.sign, 1.02, 0.19)) return true;
    if (bank?.mill) {
      // Round stone base of the pond windmill, against both track edges.
      const dx = bank.mill[0] - x, dz = bank.mill[1] - z;
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const along = Math.max(0, Math.abs(dx * c - dz * s) - 2.52);
      const across = Math.max(0, Math.abs(dx * s + dz * c) - 1.4);
      if (along * along + across * across < 2.85 ** 2) return true;
    }
    if (bank?.fence) {
      const [left, center, count] = bank.fence;
      if (hits(left + 0.73 * count, center, 0.73 * count + 0.12, 0.125)) return true;
    }
    if (bank?.pines) {
      for (const [cx, cz, size] of bank.pines)
        if (hits(cx, cz, size * 0.16, size * 0.16)) return true;
    }
    if (g.level.puzzle === 'forest' && g.puzzle.press < 1 &&
        !canPush(g, x, z, yaw) && hits(g.puzzle.box, g.level.base, 1.1, 1.08)) return true;
    if (bank?.gauge) {
      const [gx, gz] = bank.gauge;
      if (hits(gx - 0.49, gz + 0.1, 0.87, 0.29) || hits(gx + 0.84, gz, 0.41, 0.42)) return true;
    }
  }
  if (dock && x > -edge - 6 && x < 0) {
    if (touchesBox(dock.sign[0], dock.sign[1] + 0.19, 0.85, 0.35, x, z, yaw)) return true;
    if (touchesBox(...dock.post, 0.25, 0.25, x, z, yaw)) return true;
    for (const [cx, cz, size] of dock.trees)
      if (touchesBox(cx, cz, 0.46 * size, 0.4 * size, x, z, yaw)) return true;
  }
  for (const [i, gate] of g.level.gates.entries()) {
    const gap = Math.abs(x - gate.x);
    if (gap > stopDistance || g.gates[i].open >= 1) continue;
    const [left, right] = bounds(gate);
    // Keep the original stopping room facing a gate. On its open side a
    // circular clearance would block a lane wider than the vehicle.
    if (gate.kind === 'hedge' || (hasDetour(gate) && z < left)) {
      const halfX = gate.kind === 'hay' ? 0.72 : gate.kind === 'hedge' ? 0.83 : 1.6;
      if (touchesBox(gate.x, (left + right) / 2, halfX, (right - left) / 2, x, z, yaw)) return true;
      continue;
    }
    const dz = Math.max(0, left - z, z - right);
    const dx = Math.max(0, gap - (gate.kind === 'mill' ? 1.46 : 0.96));
    if (dx * dx + dz * dz < 2.98 ** 2) return true;
  }
  return false;
}

export function turnout(level, progress) {
  if (progress > level.gates.length) return [level.start, level.base];
  if (!progress) return [level.origin, -1.85];
  const gate = level.gates[progress - 1];
  return [gate.x + stopDistance, gate.kind === 'hedge' ? (gate.targets[0] ? nearLane : farLane) : -3.45];
}

export function gateStates(level, progress, skipped) {
  return level.gates.map(({ targets, kind, picnic }, i) => {
    const open = i < progress && kind !== 'hedge' && !skipped.includes(i);
    return {
      open: +open,
      lit: targets.map(() => open && kind === 'mill'),
      pressure: +open,
      active: open,
      called: false,
      ...(picnic ? { picnic: { started: null, gathered: null, replies: 0, done: false } } : {}),
    };
  });
}

export function callGate(g) {
  const gate = g.level.gates[g.progress];
  if (gate?.kind === 'call' && gate.x - g.player.x < 9.8) {
    g.gates[g.progress].called = true;
  }
}

export function blow(g) {
  if (g.won || g.bubble || g.cooldown > 0 || g.pulling || g.crossing) return;
  const p = g.player;
  const dx = Math.cos(p.yaw),
    dz = -Math.sin(p.yaw);
  g.bubble = { x: p.x + dx * 2.67, y: p.y + 1.64, z: p.z + dz * 2.67, dx, dz, age: 0 };
  g.cooldown = 0.47;
  if (g.puzzle) bubbleCrossing(g);
  g.sound('bubble');
}

// The rug is on the safe waterside path. A butterfly comes to the ducks so
// they never have to cross the toy's tracks. Only their walking goals change.
export const picnicSeat = (i) => (1 - i) * 1.32;
export const answerOrder = [1, 0, 2];
function visitPicnic(g, visit) {
  if (visit.done) return;
  const { player, ducks, time } = g;
  const x = g.level.gates[0].x;
  const distance = Math.abs(player.x - x);
  const free = ducks.every((d) => d.stage === 0 && !d.call);
  if (visit.started == null) {
    ducks[1].lookFlowers = free && distance < 10 && !g.gates[0].active ? 1 : 0;
    if (!free || distance > 2.5 || player.z > -9.6) return;
    visit.started = time;
    ducks.forEach((d, i) => (d.picnicTarget = x + picnicSeat(i)));
  }
  // A whistle, departure or the end of the short exchange releases the flock.
  if (
    !free ||
    distance > 7.5 ||
    player.z > -7 ||
    (visit.gathered != null && time - visit.gathered > 1.5)
  ) {
    visit.done = true;
    for (const d of ducks) {
      d.picnicTarget = null;
      d.lookFlowers = 0;
    }
    return;
  }
  if (visit.gathered == null) {
    if (!ducks.every((d) => Math.abs(d.x - d.picnicTarget) < 0.02)) return;
    visit.gathered = time;
    for (const d of ducks) d.lookFlowers = -1;
  }
  if (visit.replies < 3 && time - visit.gathered >= visit.replies * 0.32) {
    const i = answerOrder[visit.replies++];
    ducks[i].cheer = 1;
    g.sound('safe', i);
  }
}

function pop(g, hit) {
  const { x, y, z } = g.bubble;
  g.burst = { x, y, z, age: 0, hit };
  g.bubble = null;
  g.sound('pop');
}

export function updateTrail(g, dt) {
  const picnic = g.gates[0]?.picnic;
  if (picnic) visitPicnic(g, picnic);
  g.cooldown = Math.max(0, g.cooldown - dt);
  if (g.burst && (g.burst.age += dt) > 0.75) g.burst = null;
  const gate = g.level.gates[g.progress],
    state = g.gates[g.progress],
    b = g.bubble;
  if (b) {
    b.age += dt;
    b.x += 12 * dt * b.dx;
    b.z += 12 * dt * b.dz;
    b.y += dt * 0.24 * Math.cos(7 * b.age);
    for (const [i, obstacle] of g.level.gates.entries()) {
      const panel = g.gates[i];
      const [low, high] = bounds(obstacle);
      if (panel.active || Math.abs(b.x - obstacle.x) > 1.12 || b.z > high + 0.2 || b.z < low - 0.2)
        continue;
      let hit = false;
      if (obstacle.kind === 'mill') {
        const pin = obstacle.targets.findIndex((z) => Math.abs(z - b.z) < 1.39);
        if (pin >= 0 && !panel.lit[pin]) {
          panel.lit[pin] = hit = true;
          panel.active = panel.lit.every(Boolean);
        }
      } else if (obstacle.kind === 'hay') hit = panel.active = true;
      pop(g, hit);
      break;
    }
    if (g.bubble && b.age >= 0.85) pop(g, false);
  }
  for (const [i, panel] of g.gates.entries()) {
    if (!panel.active || panel.open >= 1) continue;
    if (panel.open === 0) g.sound('open');
    panel.open = Math.min(1, panel.open + dt / 0.85);
    if (panel.open === 1 && g.skipped.includes(i)) g.skipped = g.skipped.filter((n) => n !== i);
  }
  if (!gate) return;
  if (gate.kind === 'call' && state.called && !state.active) {
    if (gate.x - g.player.x > 10.2) state.called = false;
    state.pressure =
      g.ducks.filter(
        (d, i) =>
          Math.abs(d.x - (gate.x - 1.25 - i * 1.14)) < 0.15 &&
          Math.abs(d.z - Math.max(2.1, g.level.lane)) < 0.2
      ).length / 3;
    if (state.pressure === 1) state.active = true;
  }
}

// Short, diegetic cues appear only after stopping at a closed passage.
export function cue(g, touch) {
  if (g.level.puzzle === 'bay') return bayCue(g, touch);
  if (g.onBridge && g.puzzle) return riverCue(g, touch);
  if (g.level.bank && g.progress >= g.level.gates.length && !g.docked) {
    const { level: l, player: p } = g;
    if (p.z < laneEdge(l) && p.x < -l.edge)
      return l.puzzle === 'forest' ? '往画面下方开，对准木箱 ↓' :
        l.bank.ramp ? '往画面下方开，找木坡 ↓' : '往画面下方开，对准桥头 ↓';
    if (l.bank.ramp && p.x >= l.start && p.z > l.bank.near) return '往画面上方开，找到白箭头 ↑';
  }
  if (g.level.id < 3 && !g.onBridge && g.ducks[0].x - g.player.x > 15) {
    const across = g.ducks.filter((d) => d.stage >= 4).length;
    const middle = g.ducks.filter((d) => d.stage > 0 && d.stage < 4).length;
    if (across && middle) return `桥上 ${middle} 只，对岸 ${across} 只，等你哦 →`;
    if (across) return `还有 ${across} 只小鸭在对岸等你 →`;
    if (middle) return `还有 ${middle} 只小鸭在${g.level.id === 2 ? '桥心' : '桥上'}等你 →`;
  }
  if (g.docked && !g.pulling && !g.crossing)
    return touch ? '吹哨，叫小鸭来帮忙' : '按空格，叫小鸭来帮忙';
  const gate = g.level.gates[g.progress];
  if (
    !gate ||
    gate.x - g.player.x > 7.6 ||
    gate.x < g.player.x ||
    g.gates[g.progress].active ||
    (g.player.z < -9.1 && hasDetour(gate))
  )
    return '';
  const pop = touch ? '点泡泡' : '按 F 吹泡泡';
  if (gate.kind === 'hay') return pop + '，或绕过草捆';
  if (gate.kind === 'call')
    return g.gates[g.progress].called ? '' : touch ? '吹哨，叫伙伴来踩脚印' : '按空格，叫伙伴来踩脚印';
  if (gate.kind === 'hedge') return '';
  if (g.player.z < -9.1) return '往近处开，对准小风车再吹泡泡';
  return pop + '，转动小风车';
}
