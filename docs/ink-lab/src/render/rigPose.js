// A render-only view of the solved skeleton. Never write back to a saved rig,
// a hit-test segment or an afterimage. The weak entries follow actor lifetime.
const states = new WeakMap();
const limit = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const sector = Math.PI / 4;

export function facingOctant(angle, previous) {
  if (previous != null) {
    const d = Math.abs(angle - previous * sector) % (2 * Math.PI);
    if (Math.min(d, 2 * Math.PI - d) <= sector * .61) return previous;
  }
  return Math.round(angle / sector) & 7;
}

export function updatePaintFacing(rig, dt) {
  const x = Number.isFinite(rig.facing) ? Math.cos(rig.facing) : rig.faceSign || 1;
  const depth = limit(rig.depthFacing ?? Math.sin(rig.facing || 0), -1, 1);
  // Use the actor's continuously wrapped heading, not the fraction of the
  // projected skeleton facing the camera (which shrinks during attacks).
  const angle = Number.isFinite(rig.facing) ? rig.facing : Math.atan2(depth, x);
  let s = states.get(rig);
  if (!s) {
    s = { dir: Math.round(angle / sector) & 7, yaw: x, sign: rig.faceSign || 1,
      pose: {}, near: {}, far: {}, elbowN: {}, elbowF: {} };
    states.set(rig, s);
  }
  // Eight sectors starting at east, clockwise. A 5 degree dead band survives
  // stick noise, including crossing the -PI/PI seam.
  s.dir = facingOctant(angle, s.dir);
  const attacking = Boolean(rig.combat?.activeMove);
  const goal = attacking ? rig.faceSign || 1 : x;
  s.yaw += (goal - s.yaw) * (attacking ? 1 : Math.min(1, 22 * dt));
  if (Math.abs(s.yaw) > .24 || attacking) s.sign = Math.sign(s.yaw) || 1;
  return s;
}

// Restrain the sleeve root to the rib cage during a torso twist. Move only
// the elbow's share of that correction. The wrist remains on the live grip.
function sleeve(root, bend, chest, shoulder, elbow, hand, sign, sc, span) {
  const width = (shoulder.x - chest.x) * sign;
  root.x = chest.x + sign * limit(width, span * .45, span * 1.23);
  root.y = limit(shoulder.y, chest.y - 5 * sc, chest.y + 5 * sc);
  bend.x = elbow.x + (root.x - shoulder.x) * .5;
  bend.y = elbow.y + (root.y - shoulder.y) * .5;
  // A nearly folded elbow should not pop through the opposite shoulder.
  if (Math.abs(hand.x - root.x) < span && hand.y > chest.y - 6 * sc) {
    const inward = (bend.x - chest.x) * sign;
    if (inward < -span * .35) bend.x = chest.x - sign * span * .35;
  }
}

export function currentOctant(rig) {
  return states.get(rig)?.dir ?? facingOctant(rig.facing || 0);
}

export function resolvePaintPose(rig) {
  const j = rig.joints;
  if (!j?.shNear || !j.shFar || !j.handNear || !j.handFar) return j;
  const s = states.get(rig) || updatePaintFacing(rig, 1 / 60);
  const p = Object.assign(s.pose, j);
  const sc = rig.scale || 1, f = rig.faceSign || 1;
  const v = j.verticalBlend || 0;
  const span = (rig.profile ? 13.5 * (rig.profile.shoulderScale || 1) * (1 + .18 * v) : 10.8 + 3.6 * v) * sc;
  sleeve(s.near, s.elbowN, j.chest, j.shNear, j.elbowNear, j.handNear, -f, sc, span);
  sleeve(s.far, s.elbowF, j.chest, j.shFar, j.elbowFar, j.handFar, f, sc, span);
  p.shNear = s.near; p.elbowNear = s.elbowN;
  p.shFar = s.far; p.elbowFar = s.elbowF;
  p.direction = s.dir;
  p.yaw = s.yaw;
  p.paintSign = s.sign;
  const front = s.dir >= 1 && s.dir <= 3;
  const back = s.dir >= 5;
  // Make a single decision for hat, lapels, sleeves, scabbard and cape.
  p.backBlend = back ? Math.max(.51, j.backBlend) : Math.min(.44, j.backBlend);
  p.frontBlend = front ? Math.max(.51, j.frontBlend) : Math.min(.44, j.frontBlend);
  p.farForward = front;
  p.nearBehind = back && (s.dir === 6 || j.handNear.y < j.pelvis.y + 8 * sc);
  return p;
}
