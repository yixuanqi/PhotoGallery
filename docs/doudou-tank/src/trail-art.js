import { add, batch, color, group, mat as M } from './kit.js';
import { flowers } from './meadow.js';
import { answerOrder, hasDetour, picnicSeat } from './trail.js';
import { seed } from './paint.js';
import { windmill } from './windmill.js';
import { mushroom, pine, treeHollow } from './forest.js';

const white = color(0xffffff);
const parasol = new THREE.SphereGeometry(1, 5, 5, 0, Math.PI / 4, 0, Math.PI / 2);
const handle = new THREE.TorusGeometry(0.38, 0.048, 6, 14, Math.PI);

// A flower bed has hundreds of strokes but only a few shapes. Preserve the
// original painted materials and combine matte colours with per-instance tint.
function finish(node) {
  const byShape = new Map();
  for (const o of node.children) {
    if (!o.isMesh || !o.material.isMeshToonMaterial || o.material.map) continue;
    if (!byShape.has(o.geometry)) byShape.set(o.geometry, []);
    byShape.get(o.geometry).push(o);
  }
  for (const [geometry, parts] of byShape) {
    const mesh = new THREE.InstancedMesh(geometry, white, parts.length);
    parts.forEach((part, i) => {
      part.updateMatrix();
      mesh.setMatrixAt(i, part.matrix);
      mesh.setColorAt(i, part.material.color);
      node.remove(part);
    });
    mesh.receiveShadow = mesh.castShadow = true;
    node.add(mesh);
  }
  return batch(node);
}

function apple(root, x, y, z, r) {
  add(root, 'bud', M.berry, x, y, z, r, r * 1.06, r);
  add(root, 'bud', M.lime, x + r * 0.42, y + r, z, r * 0.55, r * 0.19, r * 0.31, 0.57);
  add(root, 'bud', M.peach, x - r * 0.29, y + r * 0.42, z + r * 0.79, 0.17 * r, 0.22 * r, 0.15 * r);
}

function tree(root, x, z, s, crown, orchard = false) {
  add(root, 'post', M.woodWarm, x, 0.8 * s, z, 0.23 * s, 1.65 * s, 0.23 * s);
  add(root, 'oval', M.brown, x, 0, z, 0.4 * s, 0.24 * s, 0.38 * s);
  for (const [a, b, c, r] of [
    [0, 2.3, 0, 1],
    [-0.6, 1.76, 0.23, 0.8],
    [0.62, 1.78, -0.1, 0.84],
    [0.2, 1.86, 0.59, 0.76],
  ]) {
    add(root, 'oval', crown, x + a * s, b * s, z + c * s, r * s, r * s * 1.08, r * s);
  }
  if (orchard) {
    for (const [a, b, c] of [
      [0.66, 1.58, 1.21],
      [-0.69, 1.98, 1.02],
      [0.22, 2.39, 1.18],
      [0.94, 2.18, 0.64],
      [-0.18, 2.87, 0.84],
    ]) {
      apple(root, x + a * s, b * s, z + c * s, 0.17 * s);
    }
  }
}

function picnic(node, x) {
  const z = -17.94;
  add(node, 'box', M.blush, x, 0.018, z, 3.65, 0.04, 2.5);
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 9; j++) {
      add(
        node,
        'box',
        i % 2 && j % 2 ? M.berry : (i + j) % 2 ? M.blush : M.bright,
        x + (j - 4) * 0.39,
        0.04,
        z + (i - 2) * 0.46,
        0.39,
        0.016,
        0.46
      );
    }
  add(node, 'post', M.woodWarm, x - 1.05, 1.1, z - 0.5, 0.061, 2.2, 0.061);
  for (let n = 0; n < 8; n++)
    add(
      node,
      parasol,
      n % 2 ? M.bright : M.blush,
      x - 1.05,
      2.06,
      z - 0.5,
      1.64,
      0.86,
      1.64,
      0,
      0,
      (n * Math.PI) / 4
    );
  add(node, 'bud', M.berry, x - 1.05, 2.93, z - 0.5, 0.11, 0.11, 0.11);
  add(node, 'box', M.boards, x + 0.54, 0.3, z, 1.12, 0.55, 0.82);
  add(node, 'box', M.brown, x + 0.54, 0.52, z, 1.18, 0.1, 0.88);
  add(node, handle, M.woodWarm, x + 0.54, 0.53, z, 1.25, 1.38, 1);
  for (let j = -1; j < 2; j++) apple(node, x + 0.53 + j * 0.33, 0.66, z + 0.18, 0.19);
  add(node, 'post', M.teal, x - 0.45, 0.39, z + 0.5, 0.18, 0.68, 0.18);
  add(node, 'post', M.bright, x - 0.45, 0.73, z + 0.5, 0.17, 0.14, 0.17);
}

function orchardCart(node, x) {
  const z = -17.54;
  for (const y of [0.52, 0.83, 1.14]) add(node, 'box', M.boards, x, y, z, 2.63, 0.26, 1.26);
  for (const side of [-1, 1]) {
    add(node, 'box', M.brown, x + side * 1.12, 0.86, z + 0.64, 0.16, 0.92, 0.11);
    for (const dz of [-0.7, 0.7]) {
      add(node, 'post', M.brown, x + side * 0.85, 0.43, z + dz, 0.44, 0.18, 0.44, 0, Math.PI / 2);
      add(node, 'post', M.sand, x + side * 0.85, 0.43, z + dz * 1.09, 0.19, 0.23, 0.19, 0, Math.PI / 2);
    }
  }
  for (let i = -2; i <= 2; i++) {
    apple(node, x + i * 0.47, 1.39, z + 0.23, 0.25);
    if (Math.abs(i) < 2) apple(node, x + i * 0.47 - 0.06, 1.71, z - 0.09, 0.26);
  }
  add(node, 'box', M.woodWarm, x + 1.77, 0.82, z, 1.26, 0.16, 0.18, 0.42);
  for (const dx of [-1.93, -1.55, 1.63]) apple(node, x + dx, 0.2, z + 0.79, 0.21);
}

function lotus(node, x, y, z, r, bloom) {
  add(node, 'post', M.pad, x, y, z, r, 0.044, r * 0.84);
  if (!bloom) return;
  for (let i = 0; i < 7; i++) {
    const a = (i * 2 * Math.PI) / 7;
    add(
      node,
      'bud',
      M.treeFoliageSakura,
      x + Math.sin(a) * r * 0.22,
      y + r * 0.32,
      z + Math.cos(a) * r * 0.22,
      r * 0.18,
      r * 0.36,
      r * 0.18,
      -0.74 * Math.sin(a),
      0.74 * Math.cos(a)
    );
  }
  add(node, 'bud', M.bright, x, y + r * 0.45, z, r * 0.19, r * 0.21, r * 0.19);
}

function pool(node, x, rnd) {
  const z = -18.93;
  add(node, 'oval', M.sand, x, -0.022, z, 4.19, 0.075, 2.61);
  add(node, 'oval', M.river, x, 0.047, z, 3.96, 0.056, 2.43);
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4;
    if (i < 6)
      lotus(
        node,
        x + Math.sin(a) * 2.53,
        0.112,
        z + Math.cos(a) * 1.45,
        0.38 + rnd() * 0.2,
        i % 2 === 0
      );
    const rx = x + Math.sin(a) * 4,
      rz = z + Math.cos(a) * 2.46;
    add(node, 'oval', M.stone, rx, 0.035, rz, 0.44, 0.28, 0.38);
    if (i % 3) continue;
    for (let j = -1; j < 2; j++) {
      const height = 0.53 + rnd() * 0.53;
      add(node, 'bud', M.leaf, rx + 0.21 * j, height / 2, rz, 0.075, height * 0.59, 0.075, -j * 0.16);
      add(node, 'bud', M.brown, rx + 0.31 * j, height, rz, 0.071, 0.21, 0.071, -j * 0.16);
    }
  }
}

function cottage(node, x) {
  const z = -20.54;
  add(node, 'box', M.hullCream, x, 1.21, z, 3.54, 2.42, 2.44);
  add(node, 'box', M.woodWarm, x, 0.89, z + 1.23, 0.79, 1.78, 0.09);
  add(node, 'box', M.brown, x - 1.23, 3.14, z, 0.44, 1.56, 0.46);
  for (const s of [-1, 1]) {
    add(node, 'box', M.accentCoral, x + s, 2.74, z, 2.46, 0.35, 2.98, -s * 0.51);
    add(node, 'box', M.teal, x + s * 1.1, 1.35, z + 1.25, 0.81, 0.91, 0.05);
    add(node, 'box', M.sand, x + s * 1.1, 1.35, z + 1.29, 0.055, 0.91, 0.05);
    add(node, 'box', M.sand, x + s * 1.1, 1.35, z + 1.29, 0.81, 0.055, 0.05);
  }
  add(node, 'box', M.hullCream, x, 2.22, z, 1.53, 1.53, 2.41, Math.PI / 4);
}

function bank(scene, level, start) {
  // Match the bank, water and far meadow edges in meadow.js exactly.
  const lip = group(scene);
  for (let j = 0; j < 27; j++) {
    const z = 5.36 - 1.05 * j;
    add(lip, 'oval', M.treeFoliage2, start + 0.08, -0.39, z, 1.02, 0.45, 1.16);
    add(
      lip,
      'oval',
      j % 3 === 0 ? M.pad : M.leaf,
      start - 0.72,
      -0.83,
      z,
      1.17 + 0.46 * Math.sin(j),
      0.74,
      1.33
    );
    add(lip, 'oval', M.stairMoss, start - 0.19, -1.9, z, 0.84, 0.75, 0.66);
    if (z < -16.4) {
      add(lip, 'oval', M.leaf, start + 0.17, 0.37, z, 1.16, 1.08, 1.18);
      flowers(lip, start + 0.9, z, M.peach, 1.2);
    }
  }
  finish(lip);
  const end = -level.edge - 20,
    width = end - start,
    x = (end + start) / 2;
  add(scene, 'box', M.earthCliff, x, -1.6, -8.2, width, 2.9, 28);
  const strips = Math.ceil(width / 16),
    dx = width / strips;
  // Flip adjacent non-instanced tiles so their hand-painted edges match.
  for (let i = 0; i < strips; i++)
    add(scene, 'box', M.meadowGrass, start + (i + 0.5) * dx, -0.14, -8.2, i % 2 ? -dx : dx, 0.28, 28.2);
  // Fill only the rear extension beside the original bridge bank. Its front
  // edge meets meadow.js at z = -15.3 without a second coplanar grass layer.
  const tail = -13 - end;
  add(scene, 'box', M.earthCliff, end + tail / 2, -1.6, -18.7, tail, 2.9, 7);
  add(scene, 'box', M.meadowGrass, end + tail / 2, -0.14, -18.8, tail, 0.28, 7);
  const horizon = start - 35;
  add(scene, 'box', M.river, (horizon - 45) / 2, -2.45, 24, -45 - horizon, 0.6, 106).castShadow = false;
  add(scene, 'box', M.meadowGrass, (horizon - 39) / 2, -1.72, -25, -39 - horizon, 2.6, 26).castShadow =
    false;
  return lip;
}

// Keep the middle of the lawn clear. The little prints are flush with the
// grass, leaving the duck path readable even when the party turns around.
function verge(node, level, w, rnd) {
  for (let i = 0; i < w; i++) {
    const x = i - w / 2;
    add(node, 'oval', M.treeFoliage2, x, -0.39, 5.79 + rnd() * 0.24, 1.04, 0.48, 0.76);
    add(node, 'oval', M.stairMoss, x, -2.21, 5.82 + rnd() * 0.46, 0.51, 0.61, 0.57);
    if (!level.gates[0].picnic || Math.abs(node.parent.position.x + x - level.gates[0].x) > 2.4) {
      const z = level.lane + Math.sin(i * 2.2) * 0.22;
      add(node, 'bud', M.sand, x, -0.003, z, 0.164, 0.012, 0.116);
      for (const s of [-1, 1])
        add(node, 'bud', M.sand, x + 0.14, -0.002, z + s * 0.099, 0.065, 0.01, 0.054);
    }
    for (let j = 0; j < 8; j++)
      add(
        node,
        'bud',
        j % 2 ? M.lime : M.treeFoliage1,
        x + rnd(),
        -0.003,
        rnd() * 18.3 - 15.2,
        0.07 + rnd() * 0.21,
        0.011,
        0.04 + rnd() * 0.055
      );
    if (i % 4 === 0) {
      const shift = 0.41 * Math.sin(i + level.id);
      const m = [M.blush, M.bright, M.peach][Math.floor(rnd() * 3)];
      for (let j = 0; j < 6; j++) {
        flowers(
          node,
          x + shift + j * 0.31,
          4.34 + rnd() * 1.09,
          j % 3 === 1 ? M.bright : m,
          0.69 + rnd() * 0.55
        );
        flowers(node, x - shift + j * 0.33, -16.12 - rnd() * 0.41, m, 0.9 + rnd() * 0.72);
      }
      add(node, 'oval', M.leaf, x + 1.92, 0.067, 5.14, 0.68, 0.34, 0.6);
      add(node, 'oval', M.treeFoliage1, x + 2.4 + shift, 0.09, 5.48, 0.5, 0.47 + shift * 0.25, 0.32);
      for (let j = -1; j <= 1; j++) {
        add(
          node,
          'bud',
          M.lime,
          x + 2.17 + j * 0.083,
          0.24,
          4.74,
          0.068,
          0.27 + 0.094 * j,
          0.052,
          -j * 0.42
        );
      }
      if (level.id === 2) apple(node, x + 1.63, 0.19, 4.51, 0.19);
    }
  }
}

function butterfly(root, pigment) {
  const body = group(root, 0, 0.32, -16.41);
  add(body, 'oval', M.brown, 0, 0, 0, 0.035, 0.14, 0.035);
  const wings = [-1, 1].map((s) => {
    const wing = group(body);
    add(wing, 'bud', pigment, s * 0.168, 0.093, 0, 0.22, 0.137, 0.035, s * 0.57);
    add(wing, 'bud', M.peach, s * 0.122, -0.081, 0, 0.138, 0.097, 0.042, -s * 0.4);
    add(wing, 'bud', M.bright, s * 0.226, 0.133, 0.033, 0.062, 0.047, 0.019);
    return finish(wing);
  });
  return (
    t,
    x = 4.32 * Math.sin(t * 0.76),
    y = 1.54 + 0.57 * Math.cos(1.63 * t),
    z = -16.42 + 0.4 * Math.sin(t)
  ) => {
    body.position.set(x, y, z);
    body.rotation.set(-0.49, 0.17, -0.55 * Math.cos(t * 0.76));
    wings[0].rotation.y = 0.43 + 0.8 * Math.sin(t * 18);
    wings[1].rotation.y = -wings[0].rotation.y;
  };
}

// A picnic on the near bank. Mark the far route with the same daisies as
// White Blossom's hair clip. All driveable markings lie flat on the lawn.
function daisy(parent, x, z, r, petal) {
  for (let j = 0; j < 6; j++) {
    const a = (Math.PI * j) / 3;
    add(parent, 'bud', petal, x + r * Math.cos(a), 0.016, z - r * Math.sin(a),
      r * 0.94, 0.012, r * 0.58, 0, 0, a);
  }
  add(parent, 'bud', M.ochre, x, 0.024, z, r * 0.72, 0.021, r * 0.72);
}

function flowerPicnic(root, lane) {
  const cloth = group(root, 0, 0, lane);
  // A woven edge and fringe. The checks are level with the grass underfoot.
  add(cloth, 'box', M.berry, 0, 0, 0.16, 4.58, 0.012, 2.36);
  for (let i = -5; i <= 5; i++) {
    for (let j = -2; j <= 2; j++) {
      const tint = i % 2 && j % 2 ? M.berry : (i + j) % 2 ? M.blush : M.bright;
      add(cloth, 'box', tint, i * 0.4, 0.008, 0.44 * j + 0.16, 0.4, 0.004, 0.44);
    }
    for (const s of [-1, 1])
      add(cloth, 'box', M.bright, s * 2.34, 0.004, 0.16 + i * 0.21, 0.18, 0.01, 0.068);
  }
  for (const s of [-1, 1]) {
    daisy(cloth, s * 6.59, -lane - 5.54, 0.23, M.bright);
    daisy(cloth, s * 6.94, -lane - 4.68, 0.12, M.bright);
    daisy(cloth, s * 5.89, -lane - 9.48, 0.16, M.bright);
    daisy(cloth, s * 3.72, -lane - 11.72, 0.18, M.bright);
  }
  finish(cloth).traverse((o) => (o.castShadow = false));
  const basket = group(root, 2.82, 0, lane + 1.53);
  add(basket, 'box', M.boards, 0, 0.19, 0, 0.94, 0.37, 0.63);
  add(basket, 'box', M.brown, 0, 0.37, 0, 1.02, 0.09, 0.71);
  add(basket, handle, M.woodWarm, 0, 0.37, 0, 1, 1.21, 1);
  for (let i = -1; i <= 1; i++) apple(basket, i * 0.29, 0.51, 0.1, 0.16);
  finish(basket);
  const flowers = answerOrder.map((i) => {
    const flower = group(root, picnicSeat(i), 0.02, lane + 0.81);
    daisy(flower, 0, 0, 0.23, [M.berry, M.bright, M.teal][i]);
    return finish(flower);
  });
  const guide = group(root);
  const flutter = butterfly(guide, M.teal);
  return (g) => {
    const { started, gathered, replies, done } = g.gates[0].picnic;
    flowers.forEach((flower, i) => {
      flower.visible = i < replies;
      if (!flower.visible) return;
      const t = Math.min(1, (g.time - gathered - i * 0.32) / 0.44);
      flower.scale.setScalar(1 - (1 - t) ** 3 + 0.26 * Math.sin(t * Math.PI));
      flower.rotation.y = 0.88 * Math.sin(Math.PI * t);
    });
    guide.visible = !done && (g.ducks[1].lookFlowers || started != null);
    if (!guide.visible) return;
    const t = g.time;
    const u = started == null ? 0 : Math.min(1, (t - started) / 1.08);
    const rise = Math.sin(Math.PI * u);
    const x = -6.35 + Math.sin(t * 2.1) * 0.53;
    const z = -8.2 + Math.cos(t * 1.8) * 1.26;
    const clear = Math.max(0, Math.min(1, 5.5 - Math.hypot(g.player.x - root.position.x - x, g.player.z - z)));
    const exit = gathered == null ? 0 : Math.max(0, g.time - gathered - 1.06) / 0.44;
    guide.position.set(
      x * (1 - u) + (2.14 + Math.sin(4 * t) * 0.53) * u,
      1.99 + 0.16 * Math.sin(t * 4.2) + (1 - u) * clear * 2.2 + 3 * rise + exit * 2.1,
      z * (1 - u) + (lane + 0.51) * u
    );
    guide.scale.setScalar(1.47 * (1 - exit));
    flutter(t, 0, 0, 0);
  };
}

// Worn patches and warm pebbles follow the arc around the outer end of
// the fence. These sit flush with the grass, like the ducks' footprints.
const clover = color(0x8ec962);
const dust = color(0xe7ce8b);
function sidePath(scene, gate, rnd, lane) {
  const root = group(scene, gate.x);
  root.name = 'butterfly-path';
  const marks = group(root);
  for (let i = -9; i <= 9; i++) {
    const a = (i * Math.PI) / 18;
    const x = Math.sin(a) * 6.5;
    const z = -11.85 + 5 * (1 - Math.cos(a)) ** 1.35;
    const turn = -Math.atan2(5 * Math.sin(a), 6.5 * Math.cos(a));
    const size = 0.7 + rnd() * 0.4;
    add(marks, 'oval', clover, x, -0.01, z, 1.03, 0.017, size, 0, 0, turn);
    add(marks, 'bud', M.lime, x + rnd() - 0.5, 0, z + rnd() - 0.5, size * 0.48, 0.01, 0.16, 0, 0, turn);
    const offset = i % 2 ? -0.17 : 0.17;
    const px = x + Math.sin(turn) * offset,
      pz = z + Math.cos(turn) * offset;
    add(marks, 'bud', i % 3 ? dust : M.sand, px, 0.009, pz, size * 0.32, 0.018, size * 0.23, 0, 0, turn);
    if (i % 3 === 0) add(marks, 'bud', dust, px + 0.38, 0.008, pz - 0.23, 0.1, 0.011, 0.09);
  }
  finish(marks).traverse((o) => (o.castShadow = false));
  const visit = gate.picnic && flowerPicnic(root, lane);

  // Flutter up from the flower bed on approach, then settle there again.
  // Leaving and coming back can start a new flight. A stationary toy cannot.
  const flock = group(root);
  const wings = [M.blush, M.teal, M.bright, M.blush].map((m) => butterfly(flock, m));
  let start = -Infinity,
    side = 1,
    near = false;
  return (g) => {
    const dx = g.player.x - gate.x;
    root.visible = Math.abs(dx) < 24;
    if (g.time < start) {
      start = -Infinity;
      near = false;
    }
    if (!root.visible) {
      near = false;
      return;
    }
    if (visit) visit(g);
    const approaching = Math.abs(dx) < 5.5 && g.player.z < -8.55;
    if (approaching && !near && g.time - start > 4.5) {
      start = g.time;
      side = dx > 0 ? -1 : 1;
    }
    near = approaching;
    const age = g.time - start;
    flock.visible = age < 3.6;
    if (!flock.visible) return;
    wings.forEach((flutter, i) => {
      const u = Math.min(1, Math.max(0, (age - i * 0.14) / 3.07));
      const t = Math.PI * u,
        arc = Math.sin(t);
      flutter(
        g.time + 1.7 * i,
        side * (-4.6 * Math.cos(t) + i - 1.5 + 0.48 * Math.sin(t * 4 + i)),
        0.32 + arc * (3.33 + 0.31 * i + 0.4 * Math.sin(t * 7 + i)),
        -16.41 + arc * arc * (4.63 + 0.96 * Math.cos(t * 3 + i * 2))
      );
    });
  };
}

function meadowFarm(node, x, i, rnd) {
  if (i % 2 === 0) cottage(node, x);
  else {
    add(node, 'oval', M.sand, x, 0.026, -19, 4.26, 0.12, 2.28);
    add(node, 'oval', M.pond, x, 0.071, -19, 3.92, 0.104, 2.08);
    for (let j = -2; j <= 2; j++) {
      add(node, 'box', M.boards, x + j * 0.49, 0.29, -17.84, 0.46, 0.16, 2.53);
      add(node, 'bud', M.foam, x + j * 1.47, 0.167, -19.48, 0.49, 0.03, 0.07);
    }
    for (const s of [-1, 1])
      add(node, 'post', M.woodWarm, x + s * 0.99, 0.39, -18.96, 0.12, 0.76, 0.12);
  }
  for (const s of [-1, 1]) {
    for (let j = 0; j < 16; j++) {
      const px = x + s * (1.68 + 0.37 * (j % 8)),
        z = -17.46 + Math.floor(j / 8) * 0.53;
      const h = 0.59 + rnd() * 0.52;
      add(node, 'bud', M.ochre, px, h / 2, z, 0.086, h * 0.55, 0.074);
      add(node, 'bud', j % 3 ? M.duckYellow : M.sand, px, h, z, 0.2, 0.44, 0.16, -s * 0.23);
      add(node, 'bud', M.lime, px + s * 0.12, h * 0.41, z, 0.083, 0.37, 0.12, -s * 0.57);
    }
  }
}

function willow(node, x, z, s) {
  add(node, 'post', M.woodWarm, x, 1.62 * s, z, 0.24 * s, 3.34 * s, 0.24 * s, 0.08);
  add(node, 'oval', M.leaf, x, 3.34 * s, z, 1.98 * s, 1.04 * s, 1.64 * s);
  for (let i = 0; i < 14; i++) {
    const a = Math.PI * i / 7;
    const dx = 1.46 * Math.sin(a),
      dz = 1.12 * Math.cos(a);
    const m = [M.lime, M.treeFoliage1, M.treeFoliage2][i % 3];
    const length = 1.48 + (i % 4) * 0.39;
    add(node, 'oval', m, x + dx * s, 3.25 * s, z + dz * s, 0.68 * s, 0.81 * s, 0.64 * s);
    add(node, 'bud', m, x + dx * s * 1.17, (3.34 - length / 2) * s, z + dz * s * 1.22,
      0.31 * s, length * 0.59 * s, 0.27 * s);
  }
}

function section(scene, x, width, i, count, level, rnd) {
  const node = group(scene, x, 0, 0),
    id = level.id;
  const banks = group(node),
    water = group(node),
    far = group(node),
    sky = group(node);
  const offset = (rnd() - 0.5) * 2;
  let blades;
  const flutter = butterfly(node, id === 1 ? M.teal : M.blush);
  verge(banks, level, width, rnd);
  if (id === 1) {
    if (i % 2 === 0) picnic(banks, offset);
    else {
      tree(banks, offset, -19.6, 1.94, M.treeFoliageSakura);
      for (let j = 0; j < 28; j++)
        flowers(
          banks,
          rnd() * 6 - 3,
          -16.6 - rnd() * 1.8,
          j % 4 === 0 ? M.blush : M.bright,
          1.6 + rnd()
        );
    }
  } else if (id === 2) {
    if (i % 3 === 0) {
      const mill = group(node, offset, 0, -19.13);
      mill.scale.setScalar(0.92);
      blades = windmill(mill, 0, 0.89, 0);
    } else orchardCart(banks, offset);
  } else if (id === 4) {
    pine(banks, offset - 1.78, -21.08, 1.73);
    pine(banks, offset + 1.35, -21.72, 2.13);
    if (Math.abs(x + offset - level.gates[0].x) > 4) {
      pine(banks, offset, -18.87, 1.47);
      mushroom(banks, offset - 1, -17.23, 1.5);
      mushroom(banks, offset - 1.91, -17.3, 0.91);
      mushroom(banks, offset + 1.67, -17.48, 1.12);
    }
    mushroom(banks, offset, 4.76, 0.87);
    mushroom(banks, offset + 0.65, 4.67, 0.54);
  } else if (id === 5) meadowFarm(banks, offset, i, rnd);
  else if (id === 6) {
    pool(banks, offset, rnd);
    willow(banks, offset + (i % 2 ? 3.47 : -3.47), -20.96, 1.22);
  } else if (i === count - 1) cottage(banks, offset);
  else if (i % 2 === 0) pool(banks, offset, rnd);
  else {
    tree(banks, offset, -19.41, 1.96, M.treeFoliageSakura);
    for (const s of [-1, 1]) {
      for (let j = 0; j < 6; j++) {
        const px = offset + s * (0.86 + 0.32 * j);
        const h = 0.74 + 0.49 * rnd();
        add(banks, 'bud', M.leaf, px, h * 0.45, -17.45, 0.073, h * 0.59, 0.083);
        add(banks, 'bud', M.brown, px, h, -17.45, 0.11, 0.28, 0.11);
        add(banks, 'oval', M.stairMoss, px, 0.056, -17.48 + rnd() * 0.33, 0.29, 0.21, 0.22);
      }
    }
  }

  for (const s of [-1, 1]) {
    const side = width * 0.35 * s;
    if (id === 4) {
      if (Math.abs(x + side - level.gates[0].x) > 3.48)
        pine(banks, side, -18.67, 1.09 + rnd() * 0.59);
      pine(banks, side, -21.58, 1.4 + rnd() * 0.52);
    } else {
      tree(
        banks,
        side,
        -19.12 + rnd(),
        1.05 + rnd() * 0.53,
        id !== 2 && (i + s) % 3 === 0 ? M.treeFoliageSakura : M.treeFoliage1,
        id === 2
      );
      if (id !== 6)
        tree(banks, side * 0.74, -21.3, 1.08 + rnd() * 0.66, i % 2 ? M.pine : M.treeFoliage2, id === 2);
    }
    for (let j = 0; j < 3; j++) {
      if (id === 4 && Math.abs(x + side + j - 1 - level.gates[0].x) <= 2.95) continue;
      add(
        banks,
        'oval',
        j % 2 ? M.treeFoliage2 : M.leaf,
        side + j - 1,
        0.29,
        -16.89 - rnd() * 0.2,
        0.67,
        0.46 + rnd() * 0.39,
        0.68
      );
    }
    for (let j = 0; j < 2; j++)
      add(
        far,
        'oval',
        j ? M.pine : M.lime,
        side * 0.8 + rnd() * 2,
        -1.4,
        -27 - j * 8 - rnd() * 3,
        6 + rnd() * 4,
        3.1 + rnd() * 3,
        6.55
      );
  }
  const cloudHeight = 5.8 + rnd() * 2.1;
  for (const [cx, cy, r] of [
    [-1.53, 0, 0.93],
    [0, 0.52, 1.45],
    [1.51, 0.22, 1.09],
    [2.61, 0, 0.62],
  ])
    add(sky, 'oval', M.cloudWhite, cx * 1.44, cloudHeight + cy, -31, r * 1.48, r, r);
  for (let j = 0; j < width * 2; j++) {
    const px = (rnd() - 0.5) * width;
    add(water, 'bud', M.foam, px, -2.141, 6.28 + rnd() * 6.94, 0.11 + rnd() * 0.5, 0.013, 0.033);
    if (j % (id === 6 ? 2 : id === 3 ? 3 : 7) === 0)
      lotus(water, px, -2.113, 7.09 + rnd() * 3.8, 0.36 + rnd() * 0.42, j % 3 === 0);
  }
  finish(banks);
  for (const layer of [far, sky, water]) finish(layer).traverse((o) => (o.castShadow = false));
  return (g) => {
    // r128 doesn't frustum-cull individual instances.
    const distance = Math.abs(g.player.x - x) - width / 2;
    node.visible = distance < 31;
    if (!node.visible) return;
    banks.visible = distance < 19;
    water.visible = distance < 15;
    flutter(g.time + i * 1.9);
    sky.position.x = 3.5 * Math.sin(g.time * 0.072 + i);
    water.position.z = 0.19 * Math.sin(g.time * 0.84 + i);
    water.position.x = 0.26 * Math.sin(g.time * 0.5 + i * 0.31);
    if (blades) blades.rotation.z = -g.time * 0.77;
  };
}

export function trailArt(scene, level) {
  const start = level.origin - 9;
  if (!(start < -level.edge - 20)) return () => {};
  const rnd = seed(1937 + level.id);
  const root = group(scene);
  const lip = bank(root, level, start);
  const length = -22 - start;
  const count = Math.max(1, Math.round(length / 18)),
    width = length / count;
  const sections = Array.from({ length: count }, (_, i) =>
    section(root, start + width * (i + 0.5), width, i, count, level, rnd)
  );
  const detours = level.gates.filter(hasDetour).map((gate) => sidePath(root, gate, rnd, level.lane));
  const greet = level.id === 4 && treeHollow(root, level.gates[0].x, -18.85);
  return (g) => {
    lip.visible = g.player.x - start < 21;
    if (greet) greet(g, g.puzzle.friend);
    for (const step of sections) step(g);
    for (const show of detours) show(g);
  };
}
