import { constrain, slope } from './ditch.js';

export const dt = 1 / 120;
export const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(n, b));
export function approach(a, b, by) {
  return a + clamp(b - a, -by, by);
}

export function vehicle(level, x) {
  return {
    x,
    y: 0,
    z: level.base,
    vx: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    roll: 0,
    distance: 0,
    speed: 0,
    lean: 0,
  };
}

// A pressure couple sampled at both ends of the tracks. Counterweights return
// the bridge to horizontal. The abutments are inelastic mechanical stops.
function load(g) {
  const { player: p, level: l } = g;
  let torque = 0;
  for (const wheel of [-1.35, -0.45, 0.45, 1.35]) {
    const x = p.x + wheel;
    const onDeck = clamp(l.edge + 0.5 - Math.abs(x));
    torque += ((l.id === 1 ? 4.4 : -x) * onDeck) / 4;
  }
  return clamp(torque / 3.2, -1, 1);
}

export function deck(g, x, duck = false) {
  const { level: l, tilt } = g;
  if (l.id === 3) return duck || (g.player.x <= -8.45 && g.player.z > -2.72) ? 0 : slope(x);
  if (Math.abs(x) > l.edge && duck) return 0;
  if (l.id === 1) {
    const arm = clamp((x + l.edge) / (2 * l.edge));
    return (1 - tilt) * (duck ? l.height * arm : l.travel * clamp((l.edge - Math.abs(x)) / l.lip));
  }
  const span = duck ? l.island : 0;
  const arm = Math.sign(x) * clamp((Math.abs(x) - span) / (l.edge - span));
  // Short articulated aprons connect the vehicle lane to each bank.
  const apron = 1 - clamp((Math.abs(x) - l.edge) / 3.5);
  return l.height * (1 + arm * tilt) * apron;
}

// Fit a rigid tread to the top of the lane, not the chord under a convex joint.
// On each transformed rail the difference of heights is piecewise linear. Its
// maximum lies at an endpoint or a hinge. Rotation order matches tank.js (YZX).
function support(g) {
  const { player: p, level: l } = g;
  const cy = Math.cos(p.yaw),
    sy = Math.sin(p.yaw);
  const back = deck(g, p.x - 1.38 * cy),
    front = deck(g, p.x + 1.38 * cy);
  const pitch = Math.atan2(front - back, 2.76);
  p.pitch = pitch + p.lean;
  const cp = Math.cos(p.pitch),
    sp = Math.sin(p.pitch);
  p.roll =
    -Math.atan((Math.tan(pitch) * Math.tan(p.yaw)) / cp) + Math.sin(p.distance * 6) * p.speed * 0.002;
  const sr = Math.sin(p.roll),
    cr = Math.cos(p.roll);
  const edge = l.id === 1 ? l.edge - l.lip : l.edge;
  const span = 1.47,
    dx = cy * cp;
  let base = -Infinity;
  for (const v of [-1.38, -0.9, 0.9, 1.38]) {
    const x = p.x + v * (cy * sp * sr + sy * cr);
    const y = -v * cp * sr;
    for (const u of [-span, span]) {
      base = Math.max(base, deck(g, x + u * dx) - y - u * sp);
    }
    // The apron toes and the bottom of the ramp are concave, so only the
    // upper slope breaks can raise the chassis above its two end contacts.
    const crest = l.id === 3 ? -7.65 : Math.sign(p.x) * edge;
    const u = (crest - x) / dx;
    if (Math.abs(u) < span) base = Math.max(base, deck(g, crest) - y - u * sp);
  }
  p.y = Math.abs(base) < 1e-9 ? 0 : base;
}

export function drive(g, x, z) {
  const { level: l, player: p } = g;
  if (g.crossing) return;
  const mag = Math.max(1, Math.hypot(x, z));
  const lastX = p.x,
    lastZ = p.z,
    old = p.vx;
  p.vx = approach(p.vx, (4.4 * x) / mag, dt * (x ? 10 : 19));
  p.vz = approach(p.vz, (3.4 * z) / mag, dt * (z ? 10 : 18));
  p.x = clamp(p.x + p.vx * dt, l.start - 1.6, l.end);
  p.z += p.vz * dt;
  if (l.id === 3) constrain(p, lastX, lastZ, dt);
  else p.z = clamp(p.z, l.base - 0.68, l.base + 0.42);
  if (p.x === lastX) p.vx = 0;
  if (p.z === lastZ) p.vz = 0;
  p.speed = Math.hypot(p.vx, p.vz);
  p.distance += Math.sign(p.vx || p.vz) * p.speed * dt;
  const turn = l.id === 3 ? 0.22 * clamp((-p.x - 1.8) / 2) : 0.29;
  p.yaw += (((-turn * p.vz) / 3.4) * Math.sign(p.vx || 1) - p.yaw) * dt * 8;
  if (l.id !== 3) {
    // Keep the outer cream strip, not just the center, inside the vehicle lane.
    // 2.8 bounds the projected half-length including pitch, 1.4/1.72 the sides.
    const room = Math.min(p.z - (l.base - 2.34) - 1.4, 0.75 - p.z - 1.72);
    const limit = Math.max(0, room / 2.8);
    p.yaw = clamp(p.yaw, -limit, limit);
  }
  p.lean += (clamp(p.vx - old, -0.2, 0.2) * 0.42 - p.lean) * dt * 9;
  if (l.id === 3) {
    if (p.x > -0.7) g.checkpoint = 1;
    if (Math.abs(p.x) < 0.13 && p.z > -0.03 && Math.abs(p.yaw) < 0.025 && p.speed < 0.1) {
      g.crossing = true;
      Object.assign(p, {
        x: 0,
        y: -l.height,
        z: 0,
        pitch: 0,
        yaw: 0,
        roll: 0,
        lean: 0,
        vx: 0,
        vz: 0,
        speed: 0,
      });
      g.sound('wood');
      return;
    }
  }
  const torque = l.id === 3 ? 0 : load(g);
  g.omega += ((torque - g.tilt) * 60 - g.omega * 13) * dt;
  g.tilt = clamp(g.tilt + g.omega * dt, -1, 1);
  if (Math.abs(g.tilt) === 1) g.omega = 0;
  support(g);
}
