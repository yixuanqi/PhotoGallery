import { group, add, mat as M, batch } from './kit.js';
import { seed } from './paint.js';
import { windmill } from './windmill.js';

function tree(root, x, y, z, s, m) {
  add(root, 'post', M.woodWarm, x, y + s * 0.76, z, 0.225 * s, 1.55 * s, 0.225 * s);
  add(root, 'oval', M.brown, x, y, z, 0.46 * s, 0.26 * s, 0.4 * s);
  for (const [dx, dy, dz, r] of [
    [0, 1.68, 0, 0.95],
    [0.52, 1.44, 0.32, 0.69],
    [-0.52, 1.51, -0.25, 0.73],
    [-0.29, 1.55, 0.53, 0.66],
    [0.25, 2.16, -0.12, 0.69],
  ]) {
    add(root, 'oval', m, x + dx * s, y + dy * s, z + dz * s, r * s, r * s, r * s);
  }
}

function fence(root, x, z, n) {
  for (let i = 0; i <= n; i++) {
    add(root, 'box', M.woodWarm, x + i * 1.46, 0.5, z, 0.2, 1.1, 0.22, 0.04 * Math.cos(i));
    add(root, 'box', M.hullCream, x + i * 1.46, 1.0, z, 0.235, 0.16, 0.25);
    if (i < n)
      for (const y of [0.34, 0.76])
        add(
          root,
          'box',
          M.boards,
          x + 0.73 + i * 1.46,
          y,
          z + 0.03,
          1.48,
          0.14,
          0.13,
          0.02 * Math.sin(i)
        );
  }
}

function sign(root, x, z) {
  add(root, 'post', M.woodWarm, x, 0.88, z, 0.115, 1.76, 0.115);
  add(root, 'box', M.brown, x, 1.4, z, 1.98, 0.84, 0.16, -0.06);
  add(root, 'box', M.boards, x, 1.4, z + 0.08, 1.86, 0.71, 0.06, -0.06);
  add(root, 'box', M.hullCream, x + 0.35, 1.38, z + 0.128, 0.72, 0.12, 0.04, -0.06);
  for (const s of [-1, 1])
    add(root, 'box', M.hullCream, x + 0.59, 1.37 + s * 0.099, z + 0.13, 0.35, 0.125, 0.045, -s * 0.72);
  for (const [xx, y, r] of [
    [-0.45, 1.39, 0.19],
    [-0.34, 1.53, 0.133],
  ])
    add(root, 'oval', M.accentYellow, x + xx, y, z + 0.14, r, r * 0.84, 0.042);
  add(root, 'oval', M.accentCoral, x - 0.18, 1.51, z + 0.14, 0.081, 0.047, 0.03);
  add(root, 'bud', M.trackShoe, x - 0.31, 1.56, z + 0.184, 0.03, 0.03, 0.02);
}

export function flowers(root, x, z, m, scale = 1, y = 0) {
  const h = 0.28 * scale;
  add(root, 'bud', M.leaf, x, y + h * 0.48, z, 0.036, h * 0.65, 0.04, -0.06);
  add(root, 'bud', M.lime, x + 0.07, y + h * 0.5, z, 0.135 * scale, 0.042, 0.05, 0.63);
  for (let petal = 0; petal < 5; petal++) {
    const a = petal * 1.257;
    add(
      root,
      'bud',
      m,
      x + Math.sin(a) * h * 0.34,
      y + h + Math.cos(a) * h * 0.34,
      z,
      0.084 * scale,
      0.094 * scale,
      0.067 * scale,
      -a
    );
  }
  add(root, 'bud', M.accentYellow, x, y + h, z + 0.053, 0.085 * scale, 0.085 * scale, 0.065 * scale);
}

export function meadow(scene, l) {
  const rnd = seed(310 + l.id);
  const world = group(scene);
  const far = group(scene);
  const e = l.edge,
    ditch = l.id === 3;
  // Layered hills, airy gaps and distant clusters behind the waterway.
  add(far, 'box', M.meadowGrass, 0, -1.72, -25, 78, 2.6, 26);
  for (let i = 0; i < 16; i++) {
    const x = -44 + i * 5.6;
    add(
      far,
      'oval',
      i % 2 ? M.pine : M.leaf,
      x,
      -1,
      -31 - rnd() * 7,
      6 + rnd() * 5,
      2.2 + rnd() * 2.7,
      6
    );
    add(
      far,
      'oval',
      i % 3 ? M.treeFoliage2 : M.lime,
      x,
      -1.5,
      -22 - rnd() * 6,
      4 + rnd() * 5,
      2.2 + rnd() * 2.7,
      6
    );
    if (i % 2 === 0) tree(far, x, -1, x < -18 ? -21.6 : -16, 1 + rnd() * 0.73, M.treeFoliage1);
  }
  batch(far);
  far.traverse((o) => (o.castShadow = false));
  const clouds = group(scene);
  for (let i = 0; i < 10; i++) {
    const x = -45 + i * 10,
      y = 4.9 + rnd() * 3.4,
      z = -22 - rnd() * 9;
    for (const [dx, dy, r] of [
      [0, 0, 1.3],
      [1.1, -0.15, 0.95],
      [-1.05, -0.2, 0.9],
      [0.4, 0.45, 0.85],
    ])
      add(clouds, 'oval', M.cloudWhite, x + dx * 2.2, y + dy * 1.5, z, r * 2.18, r * 1.36, r * 1.5);
  }
  batch(clouds);
  clouds.traverse((o) => (o.castShadow = false));
  const mill = l.bank?.mill ?? [e + 3.3, -9.3];
  const blades = !l.puzzle && windmill(scene, mill[0], 1.12, mill[1]);
  const water = group(scene);
  const channel = l.puzzle === 'canal' || l.puzzle === 'ferry';
  // A portrait camera pulls back to include ducks waiting across the river.
  if (!channel) add(world, 'box', M.river, 0, -2.45, 24, 90, 0.6, 106).castShadow = false;
  for (const side of [-1, 1]) {
    const cx = side * (e + 10);
    if (ditch && side < 0) {
      // Leave the vehicle ramp open behind the duck path.
      for (const [x, z, w, d] of [
        [-15.06, -4.7, 14.84, 21.2],
        [-5.06, -10.7, 5.16, 9.2],
        [-5.06, 2.53, 5.16, 6.74],
      ]) {
        add(world, 'box', M.earthCliff, x, -1.6, z, w, 2.9, d);
        add(world, 'box', M.meadowGrass, x, -0.14, z, w, 0.28, d);
      }
    } else {
      add(world, 'box', M.earthCliff, cx, -1.55, -4.7, 20, 2.9, 21);
      add(world, 'box', M.meadowGrass, cx, -0.23, -4.7, 20, 0.41, 21.2);
      add(world, 'box', M.meadowGrass, cx + side * 1.8, -0.08, -4.7, 16.4, 0.16, 21.2);
      add(world, 'box', M.meadowGrass, side * (e + 1.8), -0.08, 3.55, 3.6, 0.16, 4.7);
      add(world, 'box', M.meadowGrass, side * (e + 1.8), -0.08, -9.8, 3.6, 0.16, 11);
      if (l.id !== 2) add(world, 'box', M.meadowGrass, side * (e + 1.8), -0.08, -1.55, 3.6, 0.16, 5.5);
    }
    for (let i = 0; i < 25; i++) {
      const x = side * (e + 0.3 + rnd() * 14),
        z = 5.78 + rnd() * 0.38;
      add(
        world,
        'oval',
        i % 2 ? M.meadowGrass : M.treeFoliage2,
        x,
        -0.42,
        z,
        0.95 + rnd() * 0.73,
        0.48,
        0.83
      );
    }
    for (let i = 0; i < 36; i++) {
      const z = -14 + rnd() * 20;
      const x = side * (e + 0.13);
      if (z < (ditch ? -6.6 : -4.65) || z > 3.3)
        add(world, 'oval', M.treeFoliage2, x, -0.16, z, 0.45, 0.36, 0.78);
      add(
        world,
        'oval',
        i % 2 ? M.stone : M.stairMoss,
        x - side * 0.48,
        -2.22,
        z,
        0.45 + rnd() * 0.36,
        0.38 + rnd() * 0.45,
        0.58
      );
    }
    if (l.dock && side < 0) {
      for (const [i, [x, z, size]] of l.dock.trees.entries())
        tree(world, x, 0, z, size, i ? M.treeFoliage2 : M.treeFoliageSakura);
    }
    for (let j = 0; j < 14; j++) {
      const x = side * (e + 1 + rnd() * 17);
      const z = (x < -12 ? -17.8 : x < -11 ? -11 : ditch ? -7.3 : -5.7) - rnd() * 7.6;
      if (side > 0 && x < e + 6) continue;
      const size = 0.7 + rnd() * 1.3;
      if ((l.dock || l.bank) && side < 0 && x > -12) continue;
      tree(
        world,
        x,
        0,
        z,
        size,
        [M.treeFoliage1, M.treeFoliage2, M.treeFoliageSakura, M.pine][j % 4]
      );
    }
    for (let i = 0; i < 65; i++) {
      const x = side * (e + 0.37 + rnd() * 12);
      const z =
        i % 2
          ? (x < -12 ? -16.9 : x < -11 ? -9.4 : ditch ? -6.6 : -4.7) - rnd() * 2.4
          : 3.76 + rnd() * 2.1;
      flowers(world, x, z, [M.bright, M.accentYellow, M.blush, M.hullCream][i % 4], 0.56 + rnd() * 0.82);
      add(world, 'bud', i % 2 ? M.leaf : M.lime, x + 0.22, 0.1, z, 0.1, 0.24, 0.11, 0.44);
      if (i % 6 === 0) add(world, 'oval', M.treeFoliage1, x + 0.38, 0.16, z + 0.31, 0.48, 0.35, 0.42);
    }
    for (let i = 0; i < 46; i++) {
      const x = side * (e + 0.33 + rnd() * 11);
      const z = -3.8 + rnd() * 7;
      if (ditch ? z > 0.5 : x * side > e + 3.7 || z > 1.4)
        add(world, 'bud', i % 2 ? M.lime : M.treeFoliage2, x, 0, z, 0.07 + rnd() * 0.22, 0.018, 0.06);
    }
    for (let i = 0; i < 18; i++) {
      const x = side * (e + 0.37 + rnd() * 9);
      if (ditch && x > -7.64 && x < 6.55) continue;
      add(
        world,
        'oval',
        M.sand,
        x,
        -0.022,
        l.lane + (rnd() - 0.5) * 1.12,
        0.18 + rnd() * 0.26,
        0.043,
        0.12 + rnd() * 0.14
      );
    }
    if (side < 0 && l.bank?.fence) fence(world, ...l.bank.fence);
    else if (!channel && side > 0) fence(world, e + 0.78, ditch ? -7.2 : -4.86, 6);
  }
  if (l.bank?.sign) sign(world, ...l.bank.sign);
  // The last paw gate often leaves the player in the far lane. A pair
  // of painted bends suggests the turn without changing the steering.
  const last = l.gates.at(-1);
  if (last.kind === 'call') {
    const start = last.x + 6;
    for (let i = 0; i <= 12; i++) {
      const u = i / 12;
      const x = start + u * 7.5;
      const z = -5.6 + (l.base + 5.6) * (u * u * (3 - 2 * u));
      if (i === 4 || i === 10) {
        const angle = Math.atan((l.base + 5.6) * 6 * u * (1 - u) / 7.5);
        for (const side of [-1, 1]) {
          const a = angle + side * 0.77;
          add(world, 'box', M.bright, x - 0.35 * Math.cos(a), 0.012,
            z - 0.35 * Math.sin(a), 0.84, 0.022, 0.18, 0, 0, -a);
        }
      } else {
        add(world, 'bud', M.sand, x, 0.006, z, 0.13, 0.013, 0.11);
      }
    }
  }
  // A wind-tossed string of little cloth triangles.
  if (l.id === 2) {
    for (let j = 0; j < 2; j++) {
      const xa = j === 0 ? -e - 0.65 : e + 0.65;
      add(world, 'post', M.woodWarm, xa, 2.55, -6.25, 0.07, 5.1, 0.07);
      add(world, 'oval', M.accentYellow, xa, 5.13, -6.25, 0.14, 0.14, 0.14);
    }
    const n = 13,
      step = ((e + 0.65) * 2) / n;
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5 - n / 2) * step;
      const y = 3.92 + 1.07 * (x / (e + 0.65)) ** 2;
      const a = Math.atan((2.14 * x) / (e + 0.65) ** 2);
      add(world, 'box', M.brown, x, y, -6.25, step * 1.08, 0.037, 0.037, a);
      add(
        world,
        'cone',
        [M.accentCoral, M.accentYellow, M.hullCream, M.teal][i % 4],
        x,
        y - 0.29,
        -6.25,
        Math.min(0.32, step * 0.46),
        0.58,
        0.052,
        Math.PI + a * 0.7
      );
    }
  }
  for (let i = 0; !channel && i < 95; i++) {
    const x = (rnd() - 0.5) * 38,
      z = -14 + rnd() * 29;
    add(
      water,
      'bud',
      i % 3 ? M.foam : M.pond,
      x,
      -2.146,
      z,
      0.1 + rnd() * 0.52,
      0.012,
      0.022 + rnd() * 0.032
    );
  }
  for (let i = 0; !channel && i < 26; i++) {
    const x = (rnd() - 0.5) * 22,
      z = 4.8 + rnd() * 7.45,
      r = 0.22 + rnd() * 0.35;
    add(water, 'post', M.pad, x, -2.123, z, r, 0.066, r * 0.83);
    if (i % 4 === 0) {
      for (let j = -1; j <= 1; j++)
        add(water, 'bud', M.treeFoliageSakura, x + j * 0.084, -1.98, z, 0.095, 0.19, 0.088, -j * 0.64);
      add(water, 'bud', M.bright, x, -1.99, z + 0.05, 0.115, 0.12, 0.12);
    }
  }
  batch(water);
  batch(world);
  return (time) => {
    if (blades) blades.rotation.z = -time * 0.65;
    water.position.z = 0.22 * Math.sin(time * 0.76);
    water.position.x = 0.23 * Math.sin(time * 0.53);
    clouds.position.x = 5 * Math.sin(time * 0.052);
  };
}
