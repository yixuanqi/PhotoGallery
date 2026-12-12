// A loose page of the book. Only numbered chapters belong to the saved journey.
export const bay = {
  id: 'bay',
  name: '风铃湾',
  title: '番外 · 风铃湾',
  puzzle: 'bay',
  bells: [-36, -28, -20],
  bank: { lane: -2.38 },
  gates: [],
  origin: -50,
  start: -10,
  base: -1.75,
  lane: 2.1,
  edge: 3.6,
  end: 9.4,
  height: 0,
};

function smooth(a, b, t) {
  const f = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return f * f * (3 - 2 * f);
}

export function bayHeight(x, z) {
  return 0.88 * smooth(-49, -36, x) * smooth(8, 20, -x) * smooth(3.5, 11, -z);
}

// Fit the tracks to the same hill as the painted mesh, in the player's
// local axes. Unlike a bridge, its slope can run across both tracks.
export function supportHill(p) {
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  const ground = (u, v) => bayHeight(p.x + u * c + v * s, p.z - u * s + v * c);
  const pitch = Math.atan2(ground(1.38, 0) - ground(-1.38, 0), 2.76);
  p.pitch = pitch + p.lean;
  const cp = Math.cos(p.pitch), sp = Math.sin(p.pitch);
  p.roll = Math.atan2(ground(0, -1.38) - ground(0, 1.38), 2.76 * cp);
  const sr = Math.sin(p.roll), cr = Math.cos(p.roll);
  let base = -Infinity;
  for (const v of [-1.38, -0.9, 0.9, 1.38]) {
    for (let i = -3; i <= 3; i++) {
      const u = i * 0.49;
      const floor = ground(u * cp + v * sp * sr, v * cr);
      base = Math.max(base, floor - u * sp + v * cp * sr);
    }
  }
  p.y = base;
}

export function bayCue(g, touch) {
  const { player: p, puzzle: q, level: l } = g;
  const missed = q.rings.some((time) => time < 0);
  if (q.singing) return touch ? '听小鸭合唱，或吹哨集合' : '听小鸭合唱，或按空格集合';
  if (p.x > -l.edge - 2.52) return p.x >= l.edge + 2.52 ? '等小鸭们上岸' : '一起过桥 →';
  if (p.x > -17 && p.z < l.bank.lane) return '往画面下方开，回到桥头 ↓';
  if (p.x > -17 && Math.abs(p.yaw) > 0.14) return '朝右对准桥面 →';
  if (p.x > -17 && missed) return '往右过桥，也能回头找风铃';
  if (!missed) return '沿着花瓣去小桥 →';
  if (p.z > -7.5) return '沿岸直走，或往上开到花坡 ↑';
  const i = q.rings.findIndex((t, j) => t < 0 && l.bells[j] > p.x);
  return i < 0 ? '还有风铃在左边 ←' : '从风铃下经过 →';
}
