import { obstructed, stopDistance } from './trail.js';
import { limits, contact, onFerryBank, canBoard } from './crossings.js';

const clamp = (n, a, b) => Math.max(a, Math.min(n, b));
const move = (n, target, delta) => n + clamp(target - n, -delta, delta);
const angle = (n) => Math.atan2(Math.sin(n), Math.cos(n));
const quarter = Math.PI / 2;

// Keyboard throttle and turn are independent. A thumbstick points into the
// scene instead, with a short reverse stroke for backing out of tight spaces.
export function steer(g, x, z, dt, relative) {
  const { player: p, level: l } = g;
  const before = p.yaw;
  let throttle = x,
    target = before,
    rate = 3.5;
  if (relative) {
    if (z) {
      rate = 2.7 - (0.88 * p.speed) / 4.4;
      target = before - z * rate * dt;
      // A small detent on release helps line up with a path after a long turn.
      // Short taps and diagonal bearings stay exactly where the player left them.
      p.sweep = p.sweep - z * rate * dt;
      const straight = Math.round(target / quarter) * quarter;
      p.straightening = Math.abs(p.sweep) > 0.36 && Math.abs(target - straight) < 0.16 ? straight : null;
    }
  } else if (x || z) {
    const reverse = x < 0 && Math.abs(z) < 0.01;
    throttle = Math.min(1, Math.hypot(x, z)) * (reverse ? -1 : 1);
    target = reverse ? 0 : Math.atan2(-z, x);
    p.straightening = null;
    if (Math.abs(angle(target - before)) > 0.15) throttle = 0;
  }
  if (!(relative && z)) {
    p.sweep = 0;
    if (p.straightening != null) {
      target = p.straightening;
      if (Math.abs(angle(target - before)) < 1e-7) p.straightening = null;
    }
  }
  let minX = l.origin - 5,
    maxX = l.end,
    minZ = -12.4,
    maxZ = -1.12;
  const ditch = l.id === 3;
  const last = l.gates.at(-1).x + stopDistance;
  const along = (bearing = 0) => {
    target = bearing;
    p.straightening = null;
    throttle = x;
    if (Math.abs(angle(target - before)) > 0.72) throttle = 0;
  };
  // The ferry checkpoint is on open grass. Keep the player's bearing here,
  // even after saving. Engage the deck rails only as the nose goes aboard.
  const ferryBank = onFerryBank(g);
  const free = !g.onBridge || ferryBank;
  if (ferryBank) {
    if (!canBoard(g, p.z, before) || !canBoard(g, p.z, target)) maxX = -l.edge - 2.52;
  } else if (!g.onBridge) {
    // The final few metres funnel into the ramp. Let the player turn around,
    // or drive back into the meadow at any time before committing to a crossing.
    if (!relative || z || x <= 0 || p.x < last) p.guiding = false;
    if (p.x >= last && g.progress >= l.gates.length) {
      const remaining = l.start - p.x;
      const entry = ditch && p.z < -3.08 && g.progress > l.gates.length ? -3.4 : l.base;
      const delta = p.z - entry;
      let guide = Math.atan2(delta * 1.65, Math.max(0.2, remaining - 0.9));
      if (remaining < 0.25) guide = Math.abs(delta) > 0.13 ? Math.sign(delta) * quarter : 0;
      if (p.z < -3.05 && p.x >= -15.5 && entry !== -3.4) guide = -quarter;
      if (!relative || !z) {
        if (x > 0 && (!relative || p.guiding || Math.abs(before) < 1.38)) {
          p.guiding = true;
          along(guide);
        }
        if (x < 0 && !relative) along();
      }
      if (p.z < -3.05 && p.x >= -15.5 && entry !== -3.4) maxX = p.x;
      if (p.x > -15.5) minZ = ditch ? -4.05 : -3.05;
      if (remaining < 0.13 && (Math.abs(delta) > 0.17 || Math.abs(before) > 0.14)) maxX = p.x;
    }
  } else if (l.puzzle) {
    along();
    [minX, maxX] = limits(g);
    if (l.puzzle === 'forest' && !g.checkpoint && p.x + contact >= g.puzzle.box - 0.65)
      throttle = Math.min(throttle, 0.5);
  } else if (!ditch) {
    // Bridge rails keep the treads on the broad deck and off the duck walk.
    along();
    minZ = l.base - 0.68;
    maxZ = l.base + 0.42;
    if (!x && z) target = -0.105 * z;
  } else if (p.x <= -10.4 + 1e-7) {
    minZ = -4.05;
    maxZ = -1.22;
    if (p.z > -3.08 || Math.abs(before) > 0.03 || Math.abs(target) > 0.03) maxX = -10.4;
    if (relative && !z && x > 0 && p.z <= -3.08 && Math.abs(before) < 0.65) along();
  } else {
    minZ = -4.05;
    maxZ = -3;
    along(x < 0 ? 0 : Math.atan2((p.z + 3.38) * 1.55, Math.max(0.7, -p.x - 1.2)));
    maxX = 0;
  }
  // On a shallow approach to the lawn edge, follow the verge instead of
  // stalling on a tiny sideways component. Turning always takes priority.
  if (free && throttle && !(relative && z)) {
    const sideSpeed = -Math.sin(target) * throttle;
    if ((p.z <= minZ + 0.01 && sideSpeed < 0) || (p.z >= maxZ - 0.01 && sideSpeed > 0)) {
      const parallel = Math.round(target / Math.PI) * Math.PI;
      if (Math.abs(target - parallel) < 0.32) target = parallel;
    }
  }
  let turn = clamp(angle(target - before), -rate * dt, rate * dt);
  // A corner can hit the flowers during a pivot even with zero travel.
  // If the stick cannot turn, still accept motion along the current tracks
  // so pulling away from a hedge can back out of an angled stop.
  if (turn && free && obstructed(g, p.x, p.z, before + turn)) {
    const clearanceYaw = ferryBank ? before + turn : before;
    turn = 0;
    p.straightening = null;
    const c = Math.cos(before), s = Math.sin(before);
    const pivot = !throttle && (x !== 0 || z !== 0);
    if (!relative) throttle = clamp(x * c - z * s, -1, 1);
    // When the nose or tail is flush against the hedge, a pivot needs a
    // little room. Ease away along the tracks only while actively turning.
    if (pivot) {
      const blocked = (distance) => obstructed(g, p.x + c * distance, p.z - s * distance, clearanceYaw);
      if (blocked(0.1)) throttle = -0.35;
      else if (blocked(-0.1)) throttle = 0.35;
    }
  }
  p.yaw = angle(before + turn);
  if (Math.abs(p.yaw) < 1e-10) p.yaw = 0;
  p.turnRate = turn / dt;
  const old = p.travel;
  const speed = move(old, 4.4 * throttle, (throttle && old * throttle >= 0 ? 10 : 19) * dt);
  const dx = Math.cos(p.yaw) * speed * dt,
    dz = -Math.sin(p.yaw) * speed * dt;
  let factor = 1;
  if (Math.abs(dx) > 1e-10) factor = Math.min(factor, ((dx > 0 ? maxX : minX) - p.x) / dx);
  if (Math.abs(dz) > 1e-10) factor = Math.min(factor, ((dz > 0 ? maxZ : minZ) - p.z) / dz);
  factor = clamp(factor, 0, 1);
  if (free && obstructed(g, p.x + dx * factor, p.z + dz * factor)) factor = 0;
  p.x += dx * factor;
  p.z += dz * factor;
  p.distance += speed * dt * factor;
  p.travel = factor < 1 ? 0 : speed;
  p.vx = Math.cos(p.yaw) * p.travel;
  p.vz = -Math.sin(p.yaw) * p.travel;
  p.speed = Math.abs(p.travel);
  p.lean += (clamp(p.travel - old, -0.2, 0.2) * 0.42 - p.lean) * dt * 9;
  const gate = l.gates[g.progress];
  if (gate && p.x >= gate.x + stopDistance) {
    if (gate.kind !== 'hedge' && g.gates[g.progress].open < 1) g.skipped.push(g.progress);
    g.progress++;
  }
  if (!g.onBridge && p.x >= l.start) {
    g.onBridge = true;
    g.progress = l.gates.length + 1;
  } else if (g.onBridge && p.x < l.start - 0.6) g.onBridge = false;
  if (ditch && p.x >= -0.00001) {
    g.docked = true;
    g.checkpoint = 1;
    p.travel = p.turnRate = p.vx = p.vz = p.speed = 0;
    g.sound('wood');
  }
}
