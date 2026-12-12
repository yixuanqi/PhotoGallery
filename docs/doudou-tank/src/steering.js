import { clearSide, nearLane, farLane, stopDistance, turnout, pastTrail } from './trail.js';

const clamp = (n, a, b) => Math.max(a, Math.min(n, b));
const move = (n, target, delta) => n + clamp(target - n, -delta, delta);

// Screen-space directions request a bearing. Only the signed longitudinal
// speed can translate the chassis. Stops clip the whole displacement vector.
export function steer(g, x, z, dt) {
  const { player: p, level: l, progress: i } = g;
  const gate = l.gates[i];
  const entered = pastTrail(g);
  const ditch = entered && l.id === 3;
  const [safeX] = turnout(l, i);
  let minX = entered ? l.start - 1.6 : safeX - (i === 0 ? 1.6 : 0);
  let maxX = l.end,
    minZ = farLane,
    maxZ = nearLane;
  let target = p.yaw;
  const power = Math.min(1, Math.hypot(x, z));
  let throttle = (x < 0 ? -1 : 1) * power;
  const along = () => {
    target = 0;
    throttle = clamp(x, -1, 1);
  };
  if (power) target = x < 0 ? Math.atan2(z, -x) : Math.atan2(-z, x);
  let guiding = false;
  if (gate) {
    // A diagonal stick pushed into the verge should keep rolling along it.
    if (x && ((p.z <= minZ + 0.001 && z < 0) || (p.z >= maxZ - 0.001 && z > 0))) along();
    const hedge = gate.kind === 'hedge';
    const gap = gate.x - p.x;
    if (hedge && gap < stopDistance - 0.0001) {
      // Keep both corners clear while threading the narrow gap.
      along();
    } else if (
      hedge
        ? !clearSide(gate, p.z) || Math.abs(target) > 0.001 || Math.abs(p.yaw) > 0.001
        : g.gates[i].open < 1
    ) {
      maxX = gate.x - stopDistance;
    }
  } else if (!entered) {
    // The approach curves gently from either side of the open road into
    // the bridge lane. Steering is applied through the treads, never a snap.
    along();
    maxZ = -1;
    guiding = true;
    target = Math.atan2((p.z - l.base) * 1.45, Math.max(0.65, l.start - p.x - 0.6));
    if (x < 0) target = 0;
  } else if (!ditch) {
    along();
    minZ = l.base - 0.68;
    maxZ = l.base + 0.42;
    if (!x && z) target = -0.105 * z;
  } else if (p.x <= -10.4 + 1e-7) {
    minZ = -4.05;
    maxZ = -1.22;
    if (z > 0 && p.z >= -1.23) along();
    if (p.z > -3.08 || Math.abs(p.yaw) > 0.001 || Math.abs(target) > 0.001) maxX = -10.4;
  } else {
    along();
    minZ = -4.05;
    maxZ = -3;
    guiding = true;
    if (x >= 0) target = Math.atan2((p.z + 3.38) * 1.55, Math.max(0.7, -p.x - 1.2));
    maxX = 0;
  }

  if (g.aiming) {
    target = 0;
    throttle = 0;
  }
  const old = p.travel;
  const bigTurn = Math.abs(target - p.yaw) > 0.14;
  if (bigTurn && Math.abs(old) > 0.08 && !guiding) {
    throttle = 0;
  } else {
    p.yaw = move(p.yaw, target, dt * (guiding ? 2.2 : 3.5));
    if (!guiding && Math.abs(target - p.yaw) > 0.001) throttle = 0;
  }
  // Release the brake after a pivot. Opposite horizontal input backs up.
  const speed = move(old, 4.4 * throttle, (throttle && old * throttle >= 0 ? 10 : 19) * dt);
  const dx = Math.cos(p.yaw) * speed * dt,
    dz = -Math.sin(p.yaw) * speed * dt;
  let factor = 1;
  if (Math.abs(dx) > 1e-10) factor = Math.min(factor, ((dx > 0 ? maxX : minX) - p.x) / dx);
  if (Math.abs(dz) > 1e-10) factor = Math.min(factor, ((dz > 0 ? maxZ : minZ) - p.z) / dz);
  factor = clamp(factor, 0, 1);
  p.x += dx * factor;
  p.z += dz * factor;
  p.distance += speed * dt * factor;
  p.travel = factor < 1 ? 0 : speed;
  p.vx = Math.cos(p.yaw) * p.travel;
  p.vz = -Math.sin(p.yaw) * p.travel;
  p.speed = Math.abs(p.travel);
  p.lean += (clamp(p.travel - old, -0.2, 0.2) * 0.42 - p.lean) * dt * 9;
  if (!entered && p.x >= (gate ? gate.x + stopDistance : l.start)) {
    g.progress++;
  }
  if (ditch && p.x >= -0.00001) {
    g.docked = true;
    g.checkpoint = 1;
    p.travel = p.vx = p.vz = p.speed = 0;
    g.sound('wood');
  }
}
