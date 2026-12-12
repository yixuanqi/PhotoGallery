import { add, batch, color, group, mat as M } from './kit.js';
import { seed } from './paint.js';

// The treads leave two bands of straw. Each tuft remembers the direction
// it was brushed and recovers independently, even after reversing.
function field(scene, level, rnd) {
  const tufts = [];
  function patch(x, z, cols, rows) {
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        if (rnd() < 0.17) continue;
        const h = 0.21 + rnd() * 0.23;
        tufts.push({
          x: x + i * 0.31 + rnd() * 0.21,
          z: z + j * 0.29 + rnd() * 0.18,
          h,
          phase: rnd() * 6.28,
          flower: rnd() < 0.15,
          bend: 0,
          dir: 1,
        });
      }
    }
  }
  patch(-8.47, level.base - 1.82, 13, 13);
  patch(-12.5, level.base - 1.88, 7, 3);
  patch(-12.85, level.base + 1.07, 10, 3);
  patch(5.38, level.base - 1.84, 7, 5);
  patch(4.44, level.base + 0.96, 9, 3);

  const white = color(0xffffff);
  const oval = new THREE.SphereGeometry(1, 6, 4);
  const temp = new THREE.Object3D();
  function instances(count, material = white) {
    const mesh = new THREE.InstancedMesh(oval, material, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }
  const leaves = instances(tufts.length * 3);
  const buds = instances(tufts.filter((t) => t.flower).length);
  const straw = instances(tufts.length, color(0xdec76f));
  const palette = [0x499b51, 0x6daf3f, 0xa5cd4d, 0x78bc49].map((c) => new THREE.Color(c));
  const blossoms = [0xffce50, 0xff8e80, 0xfff4c9].map((c) => new THREE.Color(c));
  let flower = 0;
  for (const [i, t] of tufts.entries()) {
    for (let k = 0; k < 3; k++) leaves.setColorAt(i * 3 + k, palette[(i + k) % 4]);
    if (t.flower) buds.setColorAt(flower++, blossoms[i % 3]);
  }

  function put(mesh, i, x, y, z, width, height, depth, angle) {
    temp.position.set(x, y, z);
    temp.rotation.z = angle;
    temp.scale.set(width, height, depth);
    temp.updateMatrix();
    mesh.setMatrixAt(i, temp.matrix);
  }
  let lastTime = -1;
  return (g, dt = 0) => {
    const p = g.player;
    const cos = Math.cos(p.yaw),
      sin = Math.sin(p.yaw);
    const reset = g.time < lastTime;
    lastTime = g.time;
    let bloom = 0,
      marks = 0;
    for (let i = 0; i < tufts.length; i++) {
      const t = tufts[i];
      const dx = t.x - p.x,
        dz = t.z - p.z;
      const along = dx * cos - dz * sin;
      const across = Math.abs(dx * sin + dz * cos);
      const contact = Math.max(0, Math.min(1, (2.15 - Math.abs(along)) * 2.6));
      const pressure = Math.max(0, Math.min(1, (0.47 - Math.abs(across - 1.14)) * 5)) * contact;
      if (reset) t.bend = 0;
      if (pressure > t.bend && t.bend < 0.25) t.dir = along < 0 ? -1 : 1;
      t.bend = Math.max(pressure, t.bend - dt * 0.16);
      const sway = 0.115 * Math.sin(g.time * 2.7 + t.phase + t.x);
      const tilt = sway * (1 - t.bend) - t.dir * t.bend * 1.46;
      for (let k = -1; k <= 1; k++) {
        const a = tilt + k * 0.48 * (1 - t.bend);
        const h = t.h * (k === 0 ? 0.55 : 0.4);
        const x = t.x - h * Math.sin(a),
          y = h * Math.cos(a);
        put(leaves, i * 3 + k + 1, x, y, t.z + k * 0.058, 0.061, h, 0.045, a);
        if (k === 0 && t.flower) {
          put(buds, bloom++, 2 * x - t.x, 2 * y, t.z, 0.085, 0.085 - 0.061 * t.bend, 0.085, 0);
        }
      }
      if (t.bend > 0.03) {
        put(straw, marks++, t.x, 0.003, t.z, 0.33 * t.bend, 0.009, 0.167 * t.bend, 0);
      }
    }
    straw.count = marks;
    for (const m of [leaves, buds, straw]) m.instanceMatrix.needsUpdate = true;
  };
}

function puffballs(root, x, z, size) {
  for (const [dx, scale, lean] of [
    [0, 1, -0.16],
    [0.47, 0.64, -0.34],
    [-0.28, 0.53, 0.34],
  ]) {
    const h = size * scale,
      r = 0.235 * h;
    const tip = x + dx * size - h * Math.sin(lean);
    const y = h * Math.cos(lean);
    add(root, 'post', M.leaf, (tip + x + dx * size) / 2, y * 0.5, z, 0.023, h, 0.023, lean);
    for (const sign of [-1, 1]) {
      add(root, 'oval', M.lime, x + dx * size + sign * 0.11, 0.14, z, 0.071, 0.22, 0.074, -sign * 0.85);
    }
    add(root, 'oval', M.bright, tip, y, z, r * 0.95, r * 0.95, r * 0.95);
    // Spiral the cottony outer tufts over the globe.
    for (let n = 0; n < 24; n++) {
      const u = n / 12 - 0.96,
        a = n * 2.4;
      const ring = Math.sqrt(1 - u * u) * r;
      add(
        root,
        'bud',
        M.cloudWhite,
        tip + Math.cos(a) * ring,
        y + u * r,
        z + Math.sin(a) * ring,
        r * 0.36,
        r * 0.35,
        r * 0.38
      );
    }
  }
}

function mushrooms(root, x, z, scale) {
  for (const [dx, dz, factor] of [
    [0, 0, 1],
    [-0.52, 0.16, 0.61],
    [0.41, 0.26, 0.48],
  ]) {
    const s = scale * factor,
      cx = x + dx * scale,
      cz = z + dz * scale;
    add(root, 'oval', M.hullCream, cx, 0.245 * s, cz, 0.176 * s, 0.312 * s, 0.18 * s);
    add(root, 'oval', M.berry, cx, 0.52 * s, cz, 0.39 * s, 0.27 * s, 0.39 * s);
    add(root, 'oval', M.hullCream, cx, 0.416 * s, cz, 0.37 * s, 0.088 * s, 0.37 * s);
    for (let j = 0; j < 5; j++) {
      const a = j * 1.26 + factor;
      add(
        root,
        'bud',
        M.bright,
        cx + Math.cos(a) * 0.303 * s,
        0.679 * s,
        cz + Math.sin(a) * 0.303 * s,
        0.071 * s,
        0.049 * s,
        0.071 * s
      );
    }
    add(root, 'bud', M.bright, cx - 0.05 * s, 0.785 * s, cz, 0.092 * s, 0.023 * s, 0.088 * s);
  }
}

function butterfly(scene, x, y, z, paint) {
  const body = group(scene, x, y, z);
  body.rotation.x = 0.52;
  add(body, 'oval', M.brown, 0, 0, 0, 0.029, 0.128, 0.03);
  const wings = [-1, 1].map((s) => {
    const wing = group(body);
    add(wing, 'oval', paint, s * 0.135, 0.071, 0, 0.167, 0.098, 0.026, s * 0.61);
    add(wing, 'oval', paint, s * 0.086, -0.068, 0, 0.092, 0.071, 0.024, -s * 0.5);
    add(wing, 'bud', M.bright, s * 0.18, 0.113, 0.02, 0.035, 0.034, 0.014);
    return wing;
  });
  return (time) => {
    const a = time * 1.18 + x;
    body.position.set(x + Math.sin(a) * 1.22, y + Math.sin(a * 2.7) * 0.21, z + Math.cos(a) * 0.46);
    body.rotation.z = -0.58 * Math.cos(a);
    const flap = 0.56 + 0.76 * Math.sin(time * 19 + x);
    wings[0].rotation.y = flap;
    wings[1].rotation.y = -flap;
  };
}

export function garden(scene, level) {
  const rnd = seed(71);
  const updateGrass = field(scene, level, rnd);
  const border = group(scene);
  puffballs(border, -8.58, -4.13, 1.42);
  puffballs(border, -14.37, 4.46, 1.19);
  puffballs(border, 6.72, -4.17, 1.17);
  mushrooms(border, -6.84, 4.64, 1.17);
  mushrooms(border, 5.24, 4.21, 0.91);
  mushrooms(border, -13.58, -4.1, 0.84);
  batch(border);

  const flutters = [
    butterfly(scene, -7.85, 1.92, -3.37, M.blush),
    butterfly(scene, 6.37, 1.63, -2.94, M.accentYellow),
  ];
  const seeds = group(scene);
  for (let i = 0; i < 19; i++) {
    const x = -10 + 16 * rnd(),
      y = 1.86 + rnd() * 1.41,
      z = -5 + rnd() * 2.3;
    add(seeds, 'bud', M.cloudWhite, x, y, z, 0.067, 0.037, 0.038, -0.38);
    add(seeds, 'bud', M.bright, x - 0.046, y - 0.062, z, 0.013, 0.074, 0.013, -0.58);
  }
  batch(seeds);
  seeds.traverse((o) => (o.castShadow = false));
  return (g, dt) => {
    updateGrass(g, dt);
    for (const flutter of flutters) flutter(g.time);
    seeds.position.x = 2.3 * Math.sin(g.time * 0.33);
    seeds.position.y = 0.21 * Math.sin(g.time * 1.26);
    seeds.rotation.z = 0.045 * Math.cos(g.time * 0.84);
  };
}
