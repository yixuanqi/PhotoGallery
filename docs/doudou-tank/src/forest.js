import { add, group, mat as M, batch, color } from './kit.js';
import { planks } from './bridge.js';
import { plate as plateX } from './crossings.js';

const russet = color(0xd86f32);
const bark = color(0x995332);
const dark = color(0x432a29);
const smooth = (u) => u * u * (3 - 2 * u);

export function pine(root, x, z, size) {
  add(root, 'post', M.woodWarm, x, size * 0.73, z, size * 0.16, size * 1.46, size * 0.16);
  for (const [i, m] of [M.pine, M.leaf, M.treeFoliage1].entries()) {
    const r = (1 - i * 0.21) * size;
    const y = (0.97 + i * 0.72) * size;
    add(root, 'cone', m, x, y + 0.72 * size, z, r, 1.44 * size, r);
    add(root, 'oval', m, x, y, z, r, r * 0.3, r);
  }
}

export function mushroom(root, x, z, s) {
  add(root, 'oval', M.bright, x, 0.28 * s, z, 0.18 * s, 0.32 * s, 0.18 * s);
  add(root, 'oval', M.berry, x, 0.56 * s, z, 0.46 * s, 0.28 * s, 0.46 * s);
  for (const [dx, dy, dz] of [[-0.22, 0.7, 0.27], [0.21, 0.65, 0.33], [0.04, 0.79, -0.1]])
    add(root, 'bud', M.bright, x + dx * s, dy * s, z + dz * s, 0.1 * s, 0.082 * s, 0.1 * s);
}

function acorn(root, x, y, z, s, depth) {
  add(root, 'oval', M.ochre, x, y - 0.11 * s, z, 0.32 * s, 0.37 * s, 0.33 * depth);
  add(root, 'oval', bark, x, y + 0.11 * s, z, 0.4 * s, 0.2 * s, 0.41 * depth);
  add(root, 'post', M.brown, x + 0.04 * s, y + 0.33 * s, z, 0.05 * s, 0.27 * s, 0.05 * depth, -0.32);
  add(root, 'oval', M.leaf, x - 0.13 * s, y + 0.38 * s, z, 0.19 * s, 0.08 * s, 0.1 * depth, -0.34);
  add(root, 'bud', M.bright, x - 0.15 * s, y - 0.19 * s, z + 0.27 * depth, 0.05 * s, 0.08 * s, 0.04 * depth);
}

// Same stamped acorn on the crate and the pressure plate.
function badge(root, x, y, z, s, flat) {
  const seal = group(root, x, y, z);
  if (flat) seal.rotation.x = -Math.PI / 2;
  add(seal, 'post', M.teal, 0, 0, 0, 0.68 * s, 0.022, 0.68 * s, 0, Math.PI / 2);
  add(seal, 'post', M.bright, 0, 0, 0.014, 0.58 * s, 0.012, 0.58 * s, 0, Math.PI / 2);
  acorn(seal, 0, 0, 0.023, s, 0.044);
}

function crate(root) {
  const box = group(root);
  box.name = 'forest-crate';
  add(box, 'box', M.brown, 0, 0.97, 0, 2.08, 1.9, 1.93);
  for (let i = 0; i < 4; i++) {
    const m = i % 2 ? M.boards : M.woodWarm;
    add(box, 'box', m, 0, 0.246 + i * 0.48, 0, 2.14, 0.45, 2);
    add(box, 'box', m, 0, 1.93, (i - 1.5) * 0.49, 2.14, 0.055, 0.47);
  }
  for (const side of [-1, 1]) {
    add(box, 'box', M.hullCream, side * 0.8, 1, 0, 0.23, 2, 2.07);
    for (const y of [0.18, 1.78]) {
      add(box, 'box', M.brown, side * 1.064, y, 0, 0.072, 0.22, 2.01);
      for (const z of [-1.052, 1.052])
        add(box, 'post', M.ochre, side * 0.8, y, z, 0.066, 0.046, 0.066, 0, Math.PI / 2);
    }
  }
  badge(box, 0, 1, 1.016, 1, false);
  badge(box, 0, 1.959, 0, 0.95, true);
  return batch(box);
}

function pressurePlate(root, x, z) {
  const plate = group(root, x, 0, z);
  plate.name = 'forest-plate';
  const glow = new THREE.MeshBasicMaterial({ color: M.duckYellow.color });
  add(plate, 'post', M.brown, 0, 0, 0, 1.59, 0.04, 1.59);
  add(plate, 'post', glow, 0, 0.022, 0, 1.51, 0.017, 1.51);
  badge(plate, 0, 0.037, 0, 1.93, true);
  const arrows = group(plate);
  for (let i = 0; i < 3; i++)
    for (const s of [-1, 1])
      add(arrows, 'box', M.bright, i * 0.72 - 3.88, 0.035, s * 0.24, 0.25, 0.033, 0.71, 0, 0, -s * 0.66);
  batch(arrows);
  return (g) => {
    const { press, box } = g.puzzle;
    arrows.visible = box < x - 2.4;
    arrows.position.x = Math.sin(g.time * 4) * 0.145;
    glow.color.copy(M.duckYellow.color).lerp(M.foam.color, press);
    plate.scale.y = 1 - 0.8 * smooth(press);
  };
}

function squirrel(root) {
  const pet = group(root);
  const tail = group(pet, 0.24, 0.26, -0.1);
  add(tail, 'oval', russet, 0.44, 0.43, 0, 0.36, 0.71, 0.31, -0.62);
  add(tail, 'oval', russet, 0.71, 0.95, 0, 0.49, 0.58, 0.4, 0.41);
  add(tail, 'oval', M.peach, 0.54, 1.22, 0.14, 0.32, 0.33, 0.31);
  add(pet, 'oval', russet, 0, 0.55, 0, 0.51, 0.58, 0.44);
  add(pet, 'oval', M.bright, 0, 0.47, 0.26, 0.39, 0.43, 0.25);
  add(pet, 'oval', russet, 0, 1.25, 0.06, 0.64, 0.54, 0.57);
  const paws = group(pet, 0, 0.61, 0.54);
  acorn(paws, 0, 0, 0.1, 0.68, 0.68);
  for (const s of [-1, 1]) {
    add(pet, 'oval', russet, 0.32 * s, 0.12, 0.23, 0.21, 0.14, 0.29);
    add(pet, 'oval', russet, 0.36 * s, 1.68, 0, 0.17, 0.32, 0.15, -0.28 * s);
    add(pet, 'oval', M.peach, 0.36 * s, 1.74, 0.092, 0.11, 0.19, 0.08, -0.28 * s);
    add(pet, 'oval', M.bright, 0.19 * s, 1.11, 0.49, 0.26, 0.18, 0.165);
    add(pet, 'oval', dark, 0.27 * s, 1.38, 0.57, 0.07, 0.089, 0.055);
    add(pet, 'bud', M.bright, 0.27 * s - 0.019, 1.414, 0.62, 0.022, 0.023, 0.021);
    add(pet, 'oval', M.blush, 0.42 * s, 1.21, 0.48, 0.12, 0.071, 0.061);
    add(paws, 'oval', russet, 0.306 * s, 0.01, -0.07, 0.145, 0.21, 0.21, -s * 0.32);
  }
  add(pet, 'oval', dark, 0, 1.19, 0.666, 0.085, 0.059, 0.061);
  const heart = group(pet);
  for (const s of [-1, 1])
    add(heart, 'oval', M.berry, 0.115 * s, 0, 0, 0.17, 0.31, 0.13, -0.68 * s);
  [tail, pet, paws, heart].forEach(batch);
  return (time, age) => {
    const hop = Math.max(0, Math.min(1, age * 1.45));
    const lift = smooth(hop);
    pet.position.set(-0.23 * lift, 0.24 - 0.24 * lift + Math.sin(hop * Math.PI) * 0.91, 1.57 + lift);
    pet.rotation.y = -0.31 + Math.sin(time * 1.74) * 0.1;
    tail.rotation.z = Math.sin(time * 3.2) * 0.12;
    paws.position.y = 0.37 + lift * 0.31 + Math.sin(time * 4.2) * 0.04;
    heart.visible = age > 0.18 && age < 2.45;
    if (heart.visible) {
      heart.position.set(0.11, 2.15 + age * 0.46, 0);
      heart.scale.setScalar(Math.min(1, (age - 0.18) * 4, (2.45 - age) * 3));
    }
  };
}

export function treeHollow(root, x, z) {
  const home = group(root, x, 0, z);
  home.name = 'squirrel-hollow';
  add(home, 'post', M.woodWarm, 0, 1.56, 0, 1.76, 3.13, 1.37);
  add(home, 'post', M.sand, 0, 3.15, 0, 1.68, 0.08, 1.3);
  add(home, 'oval', M.boards, 0, 1.32, 1.13, 1.31, 1.49, 0.31);
  add(home, 'oval', dark, 0, 1.29, 1.23, 1.13, 1.29, 0.26);
  add(home, 'oval', M.boards, 0, 0.13, 1.34, 1.27, 0.17, 0.75);
  for (const s of [-1, 1]) {
    add(home, 'oval', M.woodWarm, 1.57 * s, 0.3, 0.46, 0.64, 0.89, 0.62, s * 0.88);
    add(home, 'oval', M.treeFoliage1, s * 1.45, 3.15, -0.06, 0.65, 0.42, 0.83);
    mushroom(home, s * 1.68, 1.57, 1.14);
    mushroom(home, s * 2.35, 1.34, 0.69);
  }
  acorn(home, -0.93, 3.55, 0.35, 0.92, 0.92);
  acorn(home, -0.2, 3.49, 0.51, 0.78, 0.78);
  batch(home);
  const greet = squirrel(home);
  return (g, age) => {
    home.visible = Math.abs(g.player.x - x) < 26;
    if (home.visible) greet(g.time, age);
  };
}

export function forest(scene, l) {
  const root = group(scene);
  const wings = [-1, 1].map((side) => {
    const pivot = group(root, side * l.edge, 0, -0.38);
    pivot.name = side < 0 ? 'forest-left' : 'forest-right';
    planks(pivot, -side * l.edge * 0.5, 0, 0, l.edge, 7.4, 8);
    return pivot;
  });
  const box = crate(root);
  const plate = pressurePlate(root, plateX, l.base);
  const greet = treeHollow(root, l.edge + 3.45, -8.55);
  for (const [x, z, s] of [
    [5.63, -11, 1.67],
    [9.3, -11.83, 2.15],
    [11.46, -9.2, 1.36],
    ...l.bank.pines,
    [-13.66, -16.62, 1.47],
  ])
    pine(root, x, z, s);
  for (const x of [-7, -10.8, 6.65, 11.94]) {
    mushroom(root, x, 4.73, 0.83);
    mushroom(root, x + 0.53, 4.89, 0.54);
  }
  batch(root);
  let greetedAt;
  return (g) => {
    const { press, open } = g.puzzle;
    const angle = (1 - open) * 1.11;
    wings[0].rotation.z = angle;
    wings[1].rotation.z = -angle;
    box.position.set(g.puzzle.box, -2.06 * smooth(press), l.base);
    box.visible = press < 1;
    plate(g);
    if (open === 0 || greetedAt > g.time) greetedAt = undefined;
    if (open === 1 && g.player.x >= l.edge - 0.5) greetedAt ??= g.time;
    greet(g, greetedAt == null ? -1 : g.time - greetedAt);
  };
}
