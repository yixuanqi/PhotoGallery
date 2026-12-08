// Core math, deterministic noise, and Catmull-Rom spline utilities.
// Zero allocations in hot loops; shared by terrain, physics, combat, and render layers.

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function smin(a, b, k = 52) {
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1);
  return lerp(b, a, h) - k * h * (1 - h);
}

export function hash1(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// Deterministic permutation table for fast 2D value noise (matches prototype_plateau_v3.html)
const PERM = new Uint8Array(512);
{
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  let seed = 133791;
  for (let i = 255; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const t = p[i];
    p[i] = p[j];
    p[j] = t;
  }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
}

export function noise2(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const X = xi & 255;
  const Y = yi & 255;
  const px0 = PERM[X];
  const px1 = PERM[X + 1];
  const aa = PERM[px0 + Y];
  const ab = PERM[px0 + Y + 1];
  const ba = PERM[px1 + Y];
  const bb = PERM[px1 + Y + 1];
  const x0 = aa + (ba - aa) * u;
  const x1 = ab + (bb - ab) * u;
  return (x0 + (x1 - x0) * v) * (1 / 255);
}

export function fbm(x, y, oct = 3) {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < oct; i++) {
    val += noise2(x * freq, y * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return val / norm;
}

/** Sample Catmull-Rom control points [[x, y, halfWidth], ...] into dense polyline */
export function sampleCatmullRom(pts, segs = 16) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let s = 0; s < segs; s++) {
      const t = s / segs;
      const t2 = t * t;
      const t3 = t2 * t;
      const x = 0.5 * (
        (2 * p1[0])
        + (-p0[0] + p2[0]) * t
        + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2
        + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3
      );
      const y = 0.5 * (
        (2 * p1[1])
        + (-p0[1] + p2[1]) * t
        + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2
        + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3
      );
      const w = lerp(p1[2] || 70, p2[2] || 70, t);
      out.push({ x, y, w });
    }
  }
  const last = pts[pts.length - 1];
  out.push({ x: last[0], y: last[1], w: last[2] || 70 });
  return out;
}

export function prepPolySegs(poly) {
  const segs = [];
  for (let i = 0; i < poly.length - 1; i++) {
    const a = poly[i];
    const b = poly[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    segs.push({
      ax: a.x,
      ay: a.y,
      dx,
      dy,
      l2: dx * dx + dy * dy || 1,
      wa: a.w,
      wb: b.w,
      minX: Math.min(a.x, b.x),
      maxX: Math.max(a.x, b.x),
      minY: Math.min(a.y, b.y),
      maxY: Math.max(a.y, b.y),
    });
  }
  return segs;
}

export function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy || 1;
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / l2, 0, 1);
  const qx = x1 + dx * t;
  const qy = y1 + dy * t;
  return { dist: Math.hypot(px - qx, py - qy), t };
}

export function distToSegsFast(px, py, segs, maxPad) {
  let bestD2 = maxPad * maxPad;
  let bestW = 70;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    if (px < s.minX - maxPad || px > s.maxX + maxPad || py < s.minY - maxPad || py > s.maxY + maxPad) continue;
    const t = clamp(((px - s.ax) * s.dx + (py - s.ay) * s.dy) / s.l2, 0, 1);
    const qx = s.ax + s.dx * t;
    const qy = s.ay + s.dy * t;
    const d2 = (px - qx) * (px - qx) + (py - qy) * (py - qy);
    if (d2 < bestD2) {
      bestD2 = d2;
      bestW = lerp(s.wa, s.wb, t);
    }
  }
  return { dist: Math.sqrt(bestD2), width: bestW };
}
