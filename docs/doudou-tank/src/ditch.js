// Collision follows the two banks and a downward-sloping service lane.
// The stone cheeks guide the last fraction of a vehicle width into the gap.
export function constrain(p, lastX, lastZ, dt) {
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  p.z = clamp(p.z, -4.05, 0);
  if (lastX <= -8.45 && p.z > -2.72) p.x = Math.min(-8.45, p.x);
  if (p.x > -8.45 && p.x < -1.4) p.z = Math.min(-2.72, p.z);
  if (lastZ > -2.72 && lastX >= -1.4) p.x = Math.max(-1.4, p.x);
  if (p.x <= -8.45) p.z = Math.min(p.z, -1.16);
  if (p.z > -2.72 && p.x >= -1.4) {
    p.x = Math.max(p.x, -1.4 * clamp((-p.z - 1.64) / 1.08, 0, 1) - 0.025);
    p.x *= Math.exp(-dt * 5);
    if (p.z > -0.62 && p.vz >= 0) p.z = Math.min(0, p.z + dt * 1.45);
  }
}
export function slope(x) {
  return -1.42 * Math.max(0, Math.min(1, (x + 7.65) / 5.1));
}
