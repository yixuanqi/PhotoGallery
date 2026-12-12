import { approach, clamp, deck, dt } from './physics.js';

export function makeFlock(l, start = l.start) {
  return [0, 1, 2].map((i) => ({
    x: start - 1.15 - i * 1.14,
    y: 0,
    z: start < l.start ? Math.max(2.1, l.lane) : l.lane,
    yaw: 0,
    speed: 0,
    waiting: false,
    cheer: 0,
    call: 0,
    stage: 0,
  }));
}

export function walk(d, x, speed) {
  const before = d.x;
  d.x = approach(before, x, speed * dt);
  d.speed = Math.abs(d.x - before) / dt;
  d.waiting = d.speed < 0.02;
  const direction = d.x < before ? -Math.PI : 0;
  d.yaw = approach(d.yaw, direction, dt * 9);
}
// The car can leave the bridge before its passengers. Only a duck already
// on the starting bank may switch back to the meadow's flat walking path.
export function followMeadow(g, d, i) {
  const { level: l, player: p } = g;
  if (g.onBridge || d.x >= -l.edge) return false;
  d.stage = 0;
  d.y = 0;
  const gate = l.gates[g.progress];
  const gather =
    gate?.kind === 'call' && g.gates[g.progress].called && gate.x - p.x < 10.2 && p.x < gate.x - 0.12;
  const lane = l.lane + Math.max(0, 2.1 - l.lane) * clamp((l.start - p.x) / 8);
  const aim = d.picnicTarget ??
    (Math.max(l.origin - 5.25, gather ? gate.x - 1.25 : p.x - (d.call ? 0.45 : 1.12)) - 1.14 * i);
  const limit = i ? g.ducks[i - 1].x - 1.1 : Infinity;
  walk(d, Math.min(limit, aim), clamp(2.56 + Math.abs(aim - d.x) * 1.8, 2.6, 5.5));
  if (i) d.x = Math.min(limit, d.x);
  const room = gather
    ? 0
    : clamp((p.z + 1.6) * 2) * clamp(3.6 - Math.abs(p.x - d.x)) * Math.abs(Math.sin(p.yaw));
  d.z = lane + Math.sin(g.time * 2 + i * 2) * 0.06 + 0.42 * room;
  return true;
}

export function follow(g) {
  const { level: l, player: p, ducks: flock } = g;
  if (l.id !== 2) return singleSpan(g);
  const near = deck(g, -l.edge, true) < 0.09;
  const far = deck(g, l.edge, true) < 0.09;
  for (const [i, d] of flock.entries()) {
    const gap = i * 1.14;
    const rest = 1.14 - gap;
    const home = l.edge + 3.25 - gap;
    d.call = Math.max(0, d.call - dt);
    d.cheer = Math.max(0, d.cheer - dt);
    if (followMeadow(g, d, i)) continue;
    const pace = (d.call > 0 ? 3.85 : 2.65) - i * 0.07;
    const prev = flock[i - 1];
    let target;
    if (d.stage === 0) {
      // Move with the player on the bank. A call gathers stragglers at the lip.
      const stop = -l.edge - 0.66 - gap;
      target = Math.min(stop, Math.max(l.start - 1.15 - gap, p.x - 0.8 - gap));
      if (d.call > 0 || g.tilt > 0.3 || flock[0].stage > 0) target = stop;
      if (near && d.x >= stop - 0.05) d.stage = 1;
    }
    if (d.stage === 1) {
      if (!near && d.x < -l.edge) {
        d.stage = 0;
        target = -l.edge - 0.66 - gap;
      } else {
        target = rest;
        if (d.x >= rest - 0.01) {
          d.x = rest;
          d.stage = 2;
          d.cheer = 1;
          g.sound('safe', i);
        }
      }
    }
    if (d.stage === 2) {
      target = rest;
      if (far && g.checkpoint) d.stage = 3;
    }
    if (d.stage === 3) {
      // Leave a step of clearance if the outer end lifts. Return to the
      // island as a queue, so even a very early release can be retried.
      target = far ? home : rest;
      if (d.x > l.edge) d.stage = 4;
    }
    if (d.stage >= 4) target = home;
    if (prev) target = Math.min(target, prev.x - 1.1);
    walk(d, target, pace);
    if (prev) d.x = Math.min(d.x, prev.x - 1.1);
    d.y = deck(g, d.x, true);
    d.z = l.lane + Math.sin(g.time * 2 + i * 2) * 0.08;
    if (d.stage === 4 && d.x >= home - 0.01) {
      Object.assign(d, { stage: 5, x: home, speed: 0, waiting: true, cheer: 1 });
      g.sound('safe', i);
    }
  }
  if (!g.checkpoint && flock.every((d) => d.stage >= 2)) g.checkpoint = 1;
  if (flock.every((d) => d.stage === 5)) g.won = true;
}

function singleSpan(g) {
  const { ducks, player: p, level: l } = g;
  const back = l.id === 3;
  const pass = back ? g.crossing : deck(g, l.edge, true) < 0.09;
  for (const [i, d] of ducks.entries()) {
    const gap = i * 1.14;
    const stop = -l.edge - 0.66 - gap;
    const home = l.edge + 3.3 - gap;
    const prev = ducks[i - 1];
    d.call = Math.max(0, d.call - dt);
    d.cheer = Math.max(0, d.cheer - dt);
    if (followMeadow(g, d, i)) continue;
    const gathered = d.call > 0 || g.checkpoint || g.tilt > 0.12 || ducks[0].stage > 0;
    const onBank = gathered ? stop : clamp(p.x - 0.8 - gap, l.start - 1.15 - gap, stop);
    if (pass && !d.stage) d.stage = 1;
    let target = d.stage === 0 ? onBank : pass || d.stage >= 4 ? home : stop;
    if (prev) target = Math.min(target, prev.x - 1.1);
    const pace = back && g.crossing ? 1.54 - i * 0.035 : (d.call > 0 ? 3.8 : 2.68) - i * 0.06;
    const old = d.x;
    walk(d, target, pace);
    if (prev) d.x = Math.min(d.x, prev.x - 1.1);
    d.y = deck(g, d.x, true);
    if (back && d.x > 3.04) d.y = 0.035;
    d.z = l.lane + Math.sin(g.time * 2 + i * 2) * 0.055;
    if (d.stage === 1 && d.x > l.edge) d.stage = 4;
    if (back && old < -1.9 && d.x >= -1.9) g.sound('step', i);
    if (d.stage === 4 && d.x >= home - 0.01) {
      Object.assign(d, { stage: 5, x: home, speed: 0, waiting: true, cheer: 1 });
      g.sound('safe', i);
    }
  }
  g.won = ducks.every((d) => d.stage === 5);
}
