import { add, batch, group, mat as M } from './kit.js';
import { planks } from './bridge.js';
import { home } from './home.js';
import { badge, river } from './river-art.js';

const front = Math.PI / 2;

function reedBed(root, x, z, height) {
  for (let j = -3; j <= 3; j++) {
    const length = height * (0.7 + Math.cos(j * 7 + x) * 0.21);
    const dx = j * 0.167;
    const dz = 0.12 * (j % 3);
    add(root, 'oval', j % 2 ? M.leaf : M.lime, x + dx, length * 0.35, z + dz, 0.079, length * 0.57, 0.067, -dx);
    if (j % 2) continue;
    add(root, 'post', M.leaf, x + dx, length * 0.52, z + dz, 0.023, length * 1.2, 0.023);
    add(root, 'oval', M.brown, x + dx, length + 0.069, z + dz, 0.068, 0.21, 0.068);
    add(root, 'bud', M.ochre, x + dx, length + 0.287, z + dz, 0.034, 0.074, 0.034);
  }
}

function docks(scene, { edge: e, dock }) {
  const bank = group(scene);
  const reeds = group(bank, 0, -0.55, 0);
  for (const s of [-1, 1]) {
    reedBed(reeds, s * (e - 0.76), 4.4, 1.15);
    reedBed(reeds, s * (e - 1.94), 5.28, 0.87);
    reedBed(reeds, s * (e - 0.64), -5.04, 1.62);
    reedBed(reeds, s * (e - 1.51), -6.25, 2.17);
    reedBed(reeds, s * (e - 2.47), -7.73, 1.83);
    reedBed(reeds, s * (e - 0.95), -9.19, 2.24);
    for (const z of [dock.post[1], 3.88]) {
      const x = -s * dock.post[0];
      add(bank, 'post', M.woodWarm, x, -0.11, z, 0.2, 1.57, 0.2);
      add(bank, 'post', M.boards, x, 0.68, z, 0.243, 0.13, 0.243);
      for (let i = 0; i < 3; i++)
        add(bank, 'post', M.sand, x, 0.29 + i * 0.092, z, 0.227, 0.074, 0.227);
    }
  }
  batch(reeds);
  batch(bank);

  const post = group(scene, dock.sign[0], 0, dock.sign[1]);
  add(post, 'post', M.woodWarm, 0, 1.61, 0, 0.148, 3.22, 0.148);
  add(post, 'box', M.brown, 0, 1.41, 0.15, 1.68, 0.505, 0.21);
  const sign = badge(post, 0, 2.57, 0.128);
  const count = [-0.491, 0, 0.491].map((x) => {
    add(post, 'post', M.sand, x, 1.4, 0.27, 0.181, 0.073, 0.181, 0, front);
    return add(post, 'oval', M.trackShoe, x, 1.4, 0.304, 0.143, 0.143, 0.082);
  });
  return ({ phase, delivered }, time) => {
    sign.bubbles.visible = phase === 'ready';
    sign.check.visible = phase !== 'ready' && delivered === 3;
    sign.duck.visible = !sign.bubbles.visible && !sign.check.visible;
    const active = phase === 'wait' || phase === 'ready';
    sign.root.scale.setScalar(active ? 1 + 0.044 * Math.sin(time * 4) : 1);
    for (let i = 0; i < count.length; i++) count[i].material = i < delivered ? M.headlightGlow : M.trackShoe;
  };
}

function lighthouse(scene, e) {
  const tower = group(scene, e + 1.11, 0, -6.97);
  add(tower, 'post', M.stairStone, 0, 0.16, 0, 1.048, 0.36, 1.048);
  for (let i = 0; i < 5; i++) {
    const r = 0.926 - i * 0.075;
    const section = new THREE.CylinderGeometry(r - 0.075, r, 0.646, 20);
    add(tower, section, i % 2 ? M.hullCream : M.accentCoral, 0, 0.652 + 0.642 * i, 0, 1, 1, 1);
  }
  for (const [y, z] of [[1.33, 0.812], [2.59, 0.662]]) {
    add(tower, 'post', M.brown, 0, y, z, 0.21, 0.109, 0.21, 0, front);
    add(tower, 'post', M.teal, 0, y, z + 0.073, 0.145, 0.056, 0.145, 0, front);
  }
  add(tower, 'post', M.pine, 0, 3.58, 0, 0.871, 0.17, 0.871);
  add(tower, 'post', M.hullCream, 0, 3.72, 0, 0.762, 0.125, 0.762);
  const lamp = add(tower, 'post', M.headlightGlow, 0, 4.195, 0, 0.484, 0.803, 0.484);
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    add(tower, 'post', M.pine, Math.cos(a) * 0.536, 4.18, Math.sin(a) * 0.536, 0.048, 0.86, 0.048);
  }
  add(tower, 'cone', M.accentCoral, 0, 4.89, 0, 0.923, 0.686, 0.923);
  add(tower, 'oval', M.accentYellow, 0, 5.255, 0, 0.143, 0.143, 0.143);
  batch(tower);
  return (time) => {
    const pulse = 0.465 + 0.051 * Math.cos(time * 4.57);
    lamp.scale.set(pulse, 0.803, pulse);
  };
}

function raft(scene, l) {
  const deck = planks(scene, -l.edge + 3, 0, -0.38, 6, 7.4, 10);
  deck.name = 'reed-raft';
  const fittings = group(deck);
  for (const s of [-1, 1]) {
    const z = s * 3.49;
    add(fittings, 'post', M.woodWarm, 0, -0.419, z, 0.344, 5.98, 0.344, front);
    for (let i = -1; i <= 1; i++) {
      for (let j = 0; j < 3; j++)
        add(fittings, 'post', M.sand, i * 2.24 + j * 0.105, -0.419, z, 0.385, 0.084, 0.385, front);
    }
    add(fittings, 'post', M.boards, s * 2.61, 0.146, -3.315, 0.126, 0.46, 0.126);
    add(fittings, 'post', M.hullCream, s * 2.61, 0.312, -3.315, 0.143, 0.089, 0.143);
  }
  add(fittings, 'post', M.woodWarm, -2.61, 1.049, -3.315, 0.057, 2.098, 0.057);
  add(fittings, 'oval', M.accentYellow, -2.61, 2.139, -3.315, 0.106, 0.106, 0.106);
  batch(fittings);
  const flag = group(deck, -2.61, 1.746, -3.315);
  add(flag, 'cone', M.accentCoral, 0.559, 0, 0, 0.383, 1.119, 0.069, -front);
  add(flag, 'post', M.bright, 0.344, 0, 0.054, 0.132, 0.038, 0.132, 0, front);

  // Painted webbed footprints face the landing. The second trip has just one passenger.
  const seats = [-0.8, 0.8].map((x) => {
    const seat = group(deck, x, 0, l.lane - deck.position.z);
    add(seat, 'post', M.bright, 0, 0.009, 0, 0.588, 0.024, 0.602);
    add(seat, 'post', M.teal, 0, 0.024, 0, 0.507, 0.015, 0.523);
    add(seat, 'oval', M.duckYellow, -0.103, 0.04, 0, 0.203, 0.017, 0.236);
    for (const j of [-1, 0, 1])
      add(seat, 'oval', M.duckYellow, 0.087 - Math.abs(j) * 0.061, 0.04, j * 0.162, 0.242, 0.019, 0.093, 0, 0, -j * 0.63);
    return batch(seat);
  });
  const arrows = group(deck, 0, 0, l.base - deck.position.z);
  for (const x of [-1.5, -0.6, 0.3, 1.2])
    for (const s of [-1, 1])
      add(arrows, 'box', M.bright, x, 0.012, s * 0.336, 0.914, 0.026, 0.189, 0, 0, s * 0.868);
  batch(arrows);
  const wake = group(deck, 0, -0.538, 0);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 11; i++)
      add(wake, 'bud', M.foam, -2.98 + i * 0.566, 0, s * (3.91 + 0.1 * (i % 3)), 0.353, 0.032, 0.071);
  }
  batch(wake);
  return ({ raft, phase, delivered }, time) => {
    deck.position.x = raft;
    flag.rotation.y = 0.15 + 0.12 * Math.sin(time * 3.41);
    seats[0].position.x = delivered === 0 ? -0.8 : 0;
    seats[0].visible = delivered < 3;
    seats[1].visible = delivered === 0;
    arrows.visible = phase === 'drive' || phase === 'landed';
    arrows.position.x = 0.185 * Math.sin(time * 4);
    wake.visible = phase === 'out' || phase === 'back' || phase === 'sailing';
    wake.position.x = (phase === 'back' ? 1 : -1) * (0.27 + Math.sin(time * 6) * 0.22);
  };
}

export function ferry(scene, l) {
  const flow = river(scene, l.edge);
  const signal = docks(scene, l);
  const lamp = lighthouse(scene, l.edge);
  const sail = raft(scene, l);
  const animateHome = home(group(scene, l.edge + 4.45 - 6.9, 0, -4.15));
  return (g, dt) => {
    flow(g.time, -0.55);
    signal(g.puzzle, g.time);
    sail(g.puzzle, g.time);
    lamp(g.time);
    animateHome(g, dt);
  };
}
