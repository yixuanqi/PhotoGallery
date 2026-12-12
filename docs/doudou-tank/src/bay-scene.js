import { add, batch, color, group, mat as M } from './kit.js';
import { seed } from './paint.js';
import { flowers } from './meadow.js';
import { planks } from './bridge.js';
import { home } from './home.js';
import { breeze } from './breeze.js';
import { bayHeight } from './bay.js';

const smooth = THREE.MathUtils.smoothstep;
const water = -0.72;
const beach = (x) => 4.25 + 0.37 * Math.sin(x * 0.72) + 0.19 * Math.cos(x * 1.2);
const back = (x) => -18.7 + 0.61 * Math.cos(x * 0.67);

// Only the colour of the grass changes at the fork. The whole bank is
// driveable, including the strip of low wildflowers between the paths.
function banks(root, level, route) {
  const positions = [], uv = [], colors = [], faces = [];
  const walls = [], tex = [], skirts = [];
  function column(x, z) {
    const i = walls.length / 3;
    walls.push(x, bayHeight(x, z), z, x, water - 0.2, z);
    tex.push(0, 0, 0, 1);
    return i;
  }
  function bank(a, b) {
    const nx = Math.ceil((b - a) * (a > 0 ? 1 : 2.5));
    const nz = 64;
    const front = [], rear = [], left = [], right = [];
    for (let j = 0; j <= nx; j++) {
      const x = a + ((b - a) * j) / nx;
      const far = back(x), near = beach(x);
      const bend = route(x);
      const pathScale = Math.hypot(1, (route(x + 0.1) - route(x - 0.1)) * 5);
      for (let k = 0; k <= nz; k++) {
        const z = far + ((near - far) * k) / nz;
        const i = positions.length / 3;
        positions.push(x, bayHeight(x, z), z);
        uv.push(x / 8, z / 8);
        if (j && k) faces.push(i - nz - 2, i - nz - 1, i, i - nz - 2, i, i - 1);
        const field = Math.abs(z - bend) / pathScale;
        const lane = Math.min(Math.abs(z - level.base), field);
        const path = 1 - smooth(lane + 0.08 * Math.sin(2 * x + z), 0.78, 1.93);
        const sand = smooth(z, near - 0.84, near - 0.06);
        const rim = 0.5 + 0.5 * Math.cos(0.67 * x + z * 1.2);
        colors.push(0.93 + path * 0.42 + rim * 0.09 + sand * 0.74,
          0.99 + path * 0.09 - sand * 0.03, 1.08 - path * 0.09 + sand * 0.19);
        if (!j) left.push(column(x, z));
        if (!k) rear.push(column(x, z));
        if (j === nx) right.push(column(x, z));
        if (k === nz) front.push(column(x, z));
      }
    }
    for (const row of [front, right.reverse(), rear.reverse(), left]) {
      for (let i = 1; i < row.length; i++) {
        const u = row[i - 1], v = row[i];
        tex[v * 2] = tex[v * 2 + 2] = i / 8;
        skirts.push(u, u + 1, v + 1, u, v + 1, v);
      }
    }
  }
  bank(-74, -level.edge);
  bank(level.edge, 28);
  function surface(xyz, indices, coords, material, name) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(coords, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.receiveShadow = true;
    root.add(mesh);
    return geometry;
  }
  const grass = M.meadowGrass.clone();
  grass.vertexColors = true;
  surface(positions, faces, uv, grass, 'bay-grass')
    .setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  surface(walls, skirts, tex, M.earthCliff, 'bay-bank');
}

function paths(land, level, route) {
  // Fit the painted chevrons to the gradient instead of floating a flat sign.
  function stone(x, z, long, wide, material, a = 0, shape = 'bud') {
    const dx = (bayHeight(x + 0.1, z) - bayHeight(x - 0.1, z)) * 5;
    const dz = (bayHeight(x, z + 0.1) - bayHeight(x, z - 0.1)) * 5;
    const pebble = add(land, shape, material, x, bayHeight(x, z) + 0.014, z, long, 0.024, wide);
    pebble.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-dx, 1, -dz).normalize());
    pebble.rotateY(-a);
    pebble.castShadow = false;
  }
  function arrow(x, z, angle) {
    for (const side of [-1, 1]) {
      const a = angle + side * 0.73;
      stone(x - 0.36 * Math.cos(a), z - 0.36 * Math.sin(a), 0.87, 0.205, M.bright, a, 'box');
    }
  }
  const bends = [-43.5, -40, -33, -25, -17, -13];
  for (let x = -46; x <= -12; x += 0.5) {
    const z = route(x);
    const a = Math.atan2(route(x + 0.1) - route(x - 0.1), 0.2);
    if (bends.includes(x)) arrow(x, z, a);
    else if (!bends.includes(x + 0.5)) {
      stone(x, z + 0.1 * Math.sin(x * 5), 0.16, 0.108, x % 1 ? M.bright : M.peach, a);
    }
  }
  for (let i = 0; i < 53; i++) {
    const x = -46 + i * 0.8;
    if ([1, 15, 28, 44, 49, 51].includes(i)) arrow(x, level.base, 0);
    else stone(x, level.base + 0.13 * Math.cos(i * 4), 0.17, 0.105, M.sand);
  }
  for (let x = -54; x <= 10; x += 0.81) {
    if (Math.abs(x) < level.edge + 0.3) continue;
    stone(x, level.lane + Math.sin(x * 4) * 0.25, 0.21, 0.13, M.sand);
  }
}

function jetty(root, shore, level) {
  const span = level.edge * 2;
  planks(root, 0, 0, -1.725, span, 4.95, 14).name = 'bay-deck';
  planks(root, 0, 0, 2.125, span, 2.15, 14).name = 'duck-bay';
  for (const x of [-2.71, 2.71]) {
    add(shore, 'box', M.brown, x, -0.43, -0.42, 0.46, 0.28, 7.6);
    for (const z of [-4.03, 3.07]) {
      add(shore, 'post', M.woodWarm, x, -0.68, z, 0.21, 0.93, 0.21);
      add(shore, 'post', M.hullCream, x, -0.34, z, 0.227, 0.065, 0.227);
    }
    const z = -4.5;
    add(shore, 'post', M.brown, x, 0.12, z, 0.14, 2.21, 0.14);
    add(shore, 'post', M.hullCream, x, 1.26, z, 0.185, 0.16, 0.185);
    add(shore, 'oval', M.accentYellow, x, 1.43, z, 0.15, 0.16, 0.15);
    add(shore, 'cone', M.accentCoral, x + 0.49, 1.03, z, 0.32, 0.94, 0.052, -Math.PI / 2);
  }
}

function lighthouse(land, x, y, z) {
  const ring = (material, bottom, height, radius) =>
    add(land, 'post', material, x, y + bottom + height / 2, z, radius, height, radius);
  ring(M.brown, 0, 0.4, 1.46);
  for (let i = 0; i < 4; i++)
    ring(i % 2 ? M.accentCoral : M.hullCream, 0.4 + i * 0.97, 0.98, 1.27 - 0.115 * i);
  ring(M.brown, 4.24, 0.26, 1.27);
  ring(M.hullCream, 4.45, 0.17, 1.23);
  ring(M.headlightGlow, 4.61, 1.05, 0.67);
  for (const i of [-1, 1]) {
    add(land, 'post', M.brown, x + i * 0.53, y + 5.15, z + 0.36, 0.074, 1.12, 0.074);
    add(land, 'post', M.pine, x, y + 2 + i * 0.98, z + 1.138 - 0.115 * i,
      0.225, 0.27, 0.225, 0, Math.PI / 2);
  }
  add(land, 'cone', M.berry, x, y + 6.09, z, 1.02, 0.99, 1.02);
  add(land, 'oval', M.accentYellow, x, y + 6.58, z, 0.18, 0.18, 0.18);
}

function sailboat(root, x, z, sail, size) {
  const boat = group(root, x, water, z);
  boat.scale.setScalar(size);
  add(boat, 'oval', M.boards, 0, 0.12, 0, 1.57, 0.37, 0.56);
  add(boat, 'oval', M.hullCream, 0, 0.29, 0, 1.54, 0.18, 0.55);
  add(boat, 'post', M.brown, -0.12, 1.69, 0, 0.055, 2.76, 0.055);
  add(boat, 'cone', M.accentCoral, 0.27, 3.04, 0, 0.2, 0.75, 0.08, -Math.PI / 2);
  for (const side of [-1, 1])
    add(boat, 'cone', side > 0 ? sail : M.hullCream, side * 0.51 - 0.05, 1.69, 0,
      side > 0 ? 0.58 : 0.49, side > 0 ? 2.29 : 1.98, 0.18, side * 0.39);
  return (t) => {
    boat.position.x = x + Math.sin(t * 0.16 + z) * 1.29;
    boat.position.y = water + Math.sin(t * 1.93 + x) * 0.052;
    boat.rotation.z = Math.sin(t * 1.4 + x) * 0.076;
  };
}

function garden(land, level, rnd) {
  const petals = [M.bright, M.blush, color(0xb6a3f6), M.accentYellow];
  const patch = (x, z, n, size) => {
    const m = petals[Math.floor(rnd() * petals.length)];
    for (let j = 0; j < n; j++) {
      const a = x + rnd() * 1.77 - 0.88, b = z + rnd() * 0.63 - 0.315;
      flowers(land, a, b, j % 3 ? m : M.bright, (0.72 + rnd() * 0.53) * size, bayHeight(a, b));
    }
  };
  for (let x = -39; x <= -16; x += 1.5) {
    patch(x, -5.34 + Math.sin(x * 1.36) * 0.51, 6, 1.14);
    patch(x, -13.63 + Math.cos(x * 2.41) * 0.59, 3, 1.24);
  }
  for (let x = -60; x < 18; x += 2.67) {
    if (Math.abs(x) < level.edge + 1) continue;
    const near = beach(x);
    patch(x, near - 0.49, 2, 0.82);
    for (let i = 0; i < 4; i++) {
      add(land, 'bud', i % 2 ? M.stairMoss : M.stairStone, x + 0.63 * i, -0.72, near + 0.21,
        0.27 + rnd() * 0.36, 0.18 + rnd() * 0.27, 0.38);
    }
    const z = x < 0 ? -16.8 : -10.44;
    const h = bayHeight(x, z);
    const opening = Math.abs(x + 47.7) < 4 || Math.abs(x + 25) < 2.8;
    if (x > 0 || (x < -8.5 && !opening && level.bells.every((a) => Math.abs(x - a) > 1.7))) {
      add(land, 'post', M.woodWarm, x, h + 0.97, z, 0.23, 1.97, 0.23);
      const m = [M.treeFoliageSakura, M.treeFoliage1, M.treeFoliage2][Math.floor(rnd() * 3)];
      for (const [dx, dy, r] of [[0, 2.66, 1.43], [-1, 2.25, 0.98], [0.93, 2, 1.05]])
        add(land, 'oval', m, x + dx, h + dy, z, r, r * 1.11, r);
    }
    patch(x, z + 1.33, 2, 1.28);
  }
  for (let i = 0; i < 302; i++) {
    const x = rnd() * 72 - 57, z = rnd() * 18 - 15;
    if (Math.abs(x) < level.edge + 0.36) continue;
    const y = bayHeight(x, z);
    add(land, 'bud', i % 2 ? M.lime : M.treeFoliage1, x, y, z, 0.19, 0.024, 0.07).castShadow = false;
  }
}

// Water laps at both sides of the spit. Keep the foreground low, especially
// when the portrait camera pulls back to frame a duck answering the bells.
export function bayScene(root, level) {
  const rnd = seed(317);
  const shore = group(root), sky = group(root), ripples = group(root);
  const route = (x) => level.base - (10 + level.base) *
    smooth(x, -47, level.bells[0]) * smooth(-x, 10, -level.bells[2]);
  banks(root, level, route);
  jetty(root, shore, level);
  paths(shore, level, route);
  garden(shore, level, rnd);
  const welcome = home(group(root, 2.2, 0, -5.38));
  for (const x of [5.77, 10.94, 13.58]) {
    add(shore, 'oval', M.treeFoliage1, x, 0, -5.98, 1.24, 0.86, 1.1);
    for (let i = 0; i < 7; i++) flowers(shore, x + rnd() * 1.84 - 0.92, -4.91 + rnd(), M.blush);
  }
  lighthouse(shore, -5.45, 0, -16.95);
  add(shore, 'box', M.river, -20, water - 0.2, -5, 140, 0.4, 130).castShadow = false;
  const boats = [
    sailboat(root, -48.2, -22.63, M.accentYellow, 1.18),
    sailboat(root, -25, -23.63, M.accentCoral, 0.94),
    sailboat(root, 0.23, -9.46, M.accentCoral, 0.83),
  ];
  for (let i = 0; i < 232; i++) {
    const x = i % 3 ? rnd() * 78 - 58 : rnd() * 6 - 3;
    const z = i % 3 ? 4.6 + rnd() * 12 : -18 + rnd() * 22;
    add(ripples, 'bud', i % 4 ? M.foam : M.pond, x, water + 0.005, z,
      0.11 + rnd() * 0.45, 0.014, 0.032 + rnd() * 0.033).castShadow = false;
  }
  for (let i = 0; i < 17; i++) {
    const x = -68 + i * 6;
    add(sky, 'oval', i % 2 ? M.teal : M.pine, x, -0.97, -36 - 4 * rnd(), 10, 2.7 + 4 * rnd(), 6);
    add(sky, 'oval', i % 3 ? M.treeFoliage2 : M.leaf, x, -1.81, -29 - 4 * rnd(), 6, 2.5 + rnd() * 2.36, 4);
    if (i % 2) continue;
    for (const dx of [-1.31, 0, 1.46])
      add(sky, 'oval', M.cloudWhite, x + dx, 7 + Math.cos(x) * 1.54 - 0.41 * Math.abs(dx), -31,
        1.8, 1.29 - Math.abs(dx) * 0.41, 1.16);
  }
  batch(shore);
  batch(ripples);
  batch(sky).traverse((o) => (o.castShadow = false));
  const petals = breeze(root, level);
  return (g, dt) => {
    boats.forEach((drift) => drift(g.time));
    ripples.position.z = 0.22 * Math.sin(g.time * 0.8);
    ripples.position.x = 0.31 * Math.sin(g.time * 0.64);
    petals(g);
    welcome(g, dt);
  };
}
