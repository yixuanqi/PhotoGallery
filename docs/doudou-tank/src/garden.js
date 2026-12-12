import { add, batch, color, group, mat as M } from './kit.js';
import { seed } from './paint.js';

// The treads leave two bands of straw. Each tuft remembers the direction
// it was brushed and recovers independently, even after reversing.
function field(scene, level, rnd) {
  const tufts = [];
  function patch(x, z, cols, rows) {
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        if (rnd() < .17) continue;
        const h = .21 + rnd() * .23;
        tufts.push({
          x: x + i * .31 + rnd() * .21,
          z: z + j * .29 + rnd() * .18,
          h, phase: rnd() * 6.28, flower: rnd() < .15,
          bend: 0, dir: 1
        });
      }
    }
  }
  patch(-8.47, level.base - 1.82, 13, 13);
  patch(-12.5, level.base - 1.88, 7, 3);
  patch(-12.85, level.base + 1.07, 10, 3);
  patch(5.38, level.base - 1.84, 7, 5);
  patch(4.44, level.base + .96, 9, 3);

  const white = color(0xffffff);
  const oval = new THREE.SphereGeometry(1, 7, 5);
  const temp = new THREE.Object3D();
  function instances(count, material = white) {
    const mesh = new THREE.InstancedMesh(oval, material, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }
  const leaves = instances(tufts.length * 3);
  const buds = instances(tufts.filter(t => t.flower).length);
  const straw = instances(tufts.length, color(0xdec76f));
  const palette = [0x499b51, 0x6daf3f, 0xa5cd4d, 0x78bc49].map(c => new THREE.Color(c));
  const blossoms = [0xffce50, 0xff8e80, 0xfff4c9].map(c => new THREE.Color(c));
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
    const cos = Math.cos(p.yaw), sin = Math.sin(p.yaw);
    const reset = g.time < lastTime;
    lastTime = g.time;
    let bloom = 0, marks = 0;
    for (let i = 0; i < tufts.length; i++) {
      const t = tufts[i];
      const dx = t.x - p.x, dz = t.z - p.z;
      const along = dx * cos - dz * sin;
      const across = Math.abs(dx * sin + dz * cos);
      const contact = Math.max(0, Math.min(1, (2.15 - Math.abs(along)) * 2.6));
      const pressure = Math.max(0, Math.min(1, (.47 - Math.abs(across - 1.14)) * 5)) * contact;
      if (reset) t.bend = 0;
      if (pressure > t.bend && t.bend < .25) t.dir = along < 0 ? -1 : 1;
      t.bend = Math.max(pressure, t.bend - dt * .16);
      const sway = .115 * Math.sin(g.time * 2.7 + t.phase + t.x);
      const tilt = sway * (1 - t.bend) - t.dir * t.bend * 1.46;
      for (let k = -1; k <= 1; k++) {
        const a = tilt + k * .48 * (1 - t.bend);
        const h = t.h * (k === 0 ? .55 : .4);
        const x = t.x - h * Math.sin(a), y = h * Math.cos(a);
        put(leaves, i * 3 + k + 1, x, y, t.z + k * .058, .061, h, .045, a);
        if (k === 0 && t.flower) {
          put(buds, bloom++, 2 * x - t.x, 2 * y, t.z, .085, .085 - .061 * t.bend, .085, 0);
        }
      }
      if (t.bend > .03) {
        put(straw, marks++, t.x, .003, t.z, .33 * t.bend, .009, .167 * t.bend, 0);
      }
    }
    straw.count = marks;
    for (const m of [leaves, buds, straw]) m.instanceMatrix.needsUpdate = true;
  };
}

function puffballs(root, x, z, size) {
  for (const [dx, scale, lean] of [[0, 1, -.16], [.47, .64, -.34], [-.28, .53, .34]]) {
    const h = size * scale, r = .235 * h;
    const tip = x + dx * size - h * Math.sin(lean);
    const y = h * Math.cos(lean);
    add(root, 'post', M.leaf, (tip + x + dx * size) / 2, y * .5, z, .023, h, .023, lean);
    for (const sign of [-1, 1]) {
      add(root, 'oval', M.lime, x + dx * size + sign * .11, .14, z, .071, .22, .074, -sign * .85);
    }
    add(root, 'oval', M.bright, tip, y, z, r * .95, r * .95, r * .95);
    // Spiral the cottony outer tufts over the globe.
    for (let n = 0; n < 24; n++) {
      const u = n / 12 - .96, a = n * 2.4;
      const ring = Math.sqrt(1 - u * u) * r;
      add(root, 'bud', M.cloudWhite, tip + Math.cos(a) * ring, y + u * r,
        z + Math.sin(a) * ring, r * .36, r * .35, r * .38);
    }
  }
}

function mushrooms(root, x, z, scale) {
  for (const [dx, dz, factor] of [[0, 0, 1], [-.52, .16, .61], [.41, .26, .48]]) {
    const s = scale * factor, cx = x + dx * scale, cz = z + dz * scale;
    add(root, 'oval', M.hullCream, cx, .245 * s, cz, .176 * s, .312 * s, .18 * s);
    add(root, 'oval', M.berry, cx, .52 * s, cz, .39 * s, .27 * s, .39 * s);
    add(root, 'oval', M.hullCream, cx, .416 * s, cz, .37 * s, .088 * s, .37 * s);
    for (let j = 0; j < 5; j++) {
      const a = j * 1.26 + factor;
      add(root, 'bud', M.bright, cx + Math.cos(a) * .303 * s, .679 * s,
        cz + Math.sin(a) * .303 * s, .071 * s, .049 * s, .071 * s);
    }
    add(root, 'bud', M.bright, cx - .05 * s, .785 * s, cz, .092 * s, .023 * s, .088 * s);
  }
}

function butterfly(scene, x, y, z, paint) {
  const body = group(scene, x, y, z);
  body.rotation.x = .52;
  add(body, 'oval', M.brown, 0, 0, 0, .029, .128, .03);
  const wings = [-1, 1].map(s => {
    const wing = group(body);
    add(wing, 'oval', paint, s * .135, .071, 0, .167, .098, .026, s * .61);
    add(wing, 'oval', paint, s * .086, -.068, 0, .092, .071, .024, -s * .5);
    add(wing, 'bud', M.bright, s * .18, .113, .02, .035, .034, .014);
    return wing;
  });
  return time => {
    const a = time * 1.18 + x;
    body.position.set(x + Math.sin(a) * 1.22, y + Math.sin(a * 2.7) * .21, z + Math.cos(a) * .46);
    body.rotation.z = -.58 * Math.cos(a);
    const flap = .56 + .76 * Math.sin(time * 19 + x);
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
  mushrooms(border, 5.24, 4.21, .91);
  mushrooms(border, -13.58, -4.1, .84);
  batch(border);

  const flutters = [
    butterfly(scene, -7.85, 1.92, -3.37, M.blush),
    butterfly(scene, 6.37, 1.63, -2.94, M.accentYellow)
  ];
  const seeds = group(scene);
  for (let i = 0; i < 19; i++) {
    const x = -10 + 16 * rnd(), y = 1.86 + rnd() * 1.41, z = -5 + rnd() * 2.3;
    add(seeds, 'bud', M.cloudWhite, x, y, z, .067, .037, .038, -.38);
    add(seeds, 'bud', M.bright, x - .046, y - .062, z, .013, .074, .013, -.58);
  }
  batch(seeds);
  seeds.traverse(o => o.castShadow = false);
  return (g, dt) => {
    updateGrass(g, dt);
    for (const flutter of flutters) flutter(g.time);
    seeds.position.x = 2.3 * Math.sin(g.time * .33);
    seeds.position.y = .21 * Math.sin(g.time * 1.26);
    seeds.rotation.z = .045 * Math.cos(g.time * .84);
  };
}
