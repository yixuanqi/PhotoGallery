import { obstructed, stopDistance } from './trail.js';
import { limits, contact, onBank, canEnter, canPush, noseLimit, plate, besideApron } from './crossings.js';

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
  const along = (bearing = 0) => {
    target = bearing;
    p.straightening = null;
    throttle = x;
    if (Math.abs(angle(target - before)) > 0.72) throttle = 0;
  };
  // Saving on the grass must never override the player's steering.
  const free = onBank(g);
  if (free) {
    if (!canEnter(g, p.z, before) || !canEnter(g, p.z, target))
      maxX = besideApron(l, p.z) ? -l.edge - 2.52 : noseLimit(l);
    if (ditch && p.x >= l.start - 0.5 && p.z >= l.bank.lane) minZ = l.bank.lane;
    if (g.puzzle?.pressed && !g.checkpoint && p.z >= l.bank.lane && p.x <= plate - contact)
      maxX = plate - contact;
    if (canPush(g, p.x, p.z, before) && canPush(g, p.x, p.z, target)) {
      maxX = plate - contact;
      if (p.x + contact >= g.puzzle.box - 0.65) throttle = Math.min(throttle, 0.5);
    }
  } else if (l.puzzle) {
    along();
    [minX, maxX] = limits(g);
  } else if (!ditch) {
    // Bridge rails keep the treads on the broad deck and off the duck walk.
    along();
    minZ = l.base - 0.68;
    maxZ = l.base + 0.42;
    if (!x && z) target = -0.105 * z;
  } else {
    minZ = l.bank.lane;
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
  const pivot = !throttle && (x !== 0 || z !== 0);
  // At the verge, start backing off while the tracks are still parallel
  // to it. Once turned, backing up can be blocked by the verge itself.
  let clearanceYaw = before + turn;
  if (free && pivot && !before && p.x > -20 &&
      ((turn > 0 && p.z > maxZ - 0.18) || (turn < 0 && p.z < minZ + 0.18))) {
    const corner = turn > 0 ? Math.atan2(1.70, 2.36) : -Math.atan2(1.4, 2.52);
    if (obstructed(g, p.x, p.z, corner)) clearanceYaw = corner;
  }
  if (turn && free && obstructed(g, p.x, p.z, clearanceYaw)) {
    turn = 0;
    p.straightening = null;
    const c = Math.cos(before), s = Math.sin(before);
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
