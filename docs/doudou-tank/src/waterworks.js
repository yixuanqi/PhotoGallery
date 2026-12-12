import { add, batch, group, mat as M } from './kit.js';
import { planks } from './bridge.js';
import { badge, river } from './river-art.js';

const front = Math.PI / 2;

function wheel(scene) {
  const stand = group(scene, 0.44, 1.02, -7.24);
  for (const side of [-1, 1]) {
    for (const z of [-0.84, 0.84]) {
      add(stand, 'box', M.woodWarm, side * 0.88, -1.65, z, 0.32, 4.1, 0.32, side * 0.46);
      add(stand, 'box', M.boards, side * 0.88, -1.65, z + 0.17, 0.17, 4.08, 0.064, side * 0.46);
    }
  }
  add(stand, 'post', M.brown, 0, 0, 0, 0.39, 2.3, 0.39, 0, front);
  add(stand, 'post', M.accentYellow, 0, 0, 1.17, 0.297, 0.11, 0.297, 0, front);
  add(stand, 'post', M.berry, 0, 0, 1.25, 0.138, 0.1, 0.138, 0, front);
  batch(stand);

  const rotor = group(stand);
  const rim = new THREE.TorusGeometry(2.58, 0.136, 8, 48);
  for (const side of [-1, 1]) {
    add(rotor, rim, M.brown, 0, 0, side * 0.53, 1, 1, 1);
    add(rotor, rim, M.boards, 0, 0, side * 0.54, 0.92, 0.92, 1);
  }
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8;
    const x = Math.cos(a), y = Math.sin(a);
    add(rotor, 'box', M.woodWarm, x * 2.75, y * 2.75, 0, 0.64, 0.16, 1.19, a - 0.18);
    add(rotor, 'box', M.accentCoral, x * 3.01, y * 3.01, 0, 0.148, 0.176, 1.24, a - 0.18);
    if (i % 2 === 0) {
      for (const side of [-1, 1])
        add(rotor, 'box', M.boards, x * 1.41, y * 1.41, side * 0.47, 2.34, 0.243, 0.23, a);
      add(rotor, 'post', M.accentYellow, x * 2.47, y * 2.47, 0.674, 0.111, 0.086, 0.111, 0, front);
    }
  }
  add(rotor, 'post', M.accentCoral, 0, 0, 0, 0.575, 1.33, 0.575, 0, front);
  batch(rotor);
  return rotor;
}

function sluice(scene) {
  const gate = group(scene, -3.93, 0, -7.24);
  for (const side of [-1, 1]) {
    add(gate, 'box', M.stairMoss, side * 0.81, 0.17, 0, 0.56, 5.06, 1.73);
    add(gate, 'box', M.stairStone, side * 0.81, 2.47, 0, 0.65, 0.29, 1.88);
    add(gate, 'post', M.woodWarm, side * 0.82, 3.44, 0.7, 0.124, 2.21, 0.124);
    add(gate, 'box', M.woodWarm, 0.43, 2.81, side * 0.57, 2.95, 0.53, 0.17, -0.064);
    add(gate, 'box', M.accentCoral, 0, 4.54, side * 0.52, 2.61, 0.205, 1.21, 0, side * 0.34);
  }
  add(gate, 'post', M.berry, 0, 4.79, 0, 0.127, 2.64, 0.127, front);
  add(gate, 'box', M.woodWarm, 0, 4.18, 0.71, 2.15, 0.24, 0.32);
  add(gate, 'box', M.river, 0.426, 2.84, 0, 2.93, 0.22, 1.12, -0.064);
  batch(gate);
  const shutter = group(gate);
  for (let j = 0; j < 4; j++)
    add(shutter, 'box', M.boards, 0, j * 0.283, 0.7, 1.48, 0.266, 0.19);
  add(shutter, 'box', M.teal, 0, -0.1, 0.7, 1.56, 0.126, 0.23);
  batch(shutter);

  const stream = group(gate, 1.77, 2.775, 0);
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const y = -t * t * 1.43;
    add(stream, 'oval', M.river, t * 0.61, y, 0.15 * t, 0.191, 0.229, 0.58, 0.71 - t * 0.65);
    add(stream, 'bud', M.foam, t * 0.61, y, 0.56 + 0.15 * t, 0.069, 0.183, 0.054, 0.71 - t * 0.65);
  }
  batch(stream);
  const crests = [-1, 1].map(() => {
    const crest = group(gate);
    for (let j = -3; j <= 3; j++)
      add(crest, 'bud', M.foam, j * 0.18, 0, 0.17 * Math.sin(2 * j), 0.206, 0.098, 0.188);
    return batch(crest);
  });
  const spray = Array.from({ length: 12 }, (_, j) =>
    add(gate, 'bud', j % 3 ? M.foam : M.river, 0, 0, 0, 0.087, 0.108, 0.091)
  );
  return (time, height, locked) => {
    stream.visible = !locked;
    shutter.position.y = locked ? 2.95 : 3.34;
    const contact = Math.sqrt(Math.max(0, 9 - (1.02 - height) ** 2));
    for (let i = 0; i < crests.length; i++) {
      crests[i].position.set(4.37 + (i ? 1 : -1) * contact, height, 0.67);
      crests[i].scale.y = 1.26 + 0.53 * Math.sin(time * 10 + 2 * i);
    }
    for (let i = 0; i < spray.length; i++) {
      const t = (time * 1.44 + i / spray.length) % 1;
      const x = crests[i % 2].position.x;
      spray[i].position.set(x + (i % 2 ? 1 : -1) * t * 0.86, height + (2 + i % 3) * t * (1 - t), 0.79 + t * 0.35);
      spray[i].scale.setScalar((0.09 + i % 3 * 0.025) * (1 - t * t));
    }
  };
}

function regulator(scene, [x, z]) {
  const root = group(scene, x, 0, z);
  add(root, 'post', M.woodWarm, -0.41, 1.32, 0, 0.142, 2.64, 0.142);
  add(root, 'box', M.boards, 0.12, 1.39, 0, 1.53, 0.28, 0.25);
  add(root, 'box', M.brown, 0.84, 2.02, 0, 0.81, 4.04, 0.34);
  add(root, 'post', M.accentYellow, 0.84, 0.53, 0.21, 0.116, 0.122, 0.116, 0, front);

  // Indicate the same +/- 0.20 lock window as the simulation.
  const yAt = (level) => 3.18 + 1.42 * level;
  for (const [low, high, paint] of [
    [-1.57, -0.86, M.berry],
    [-0.86, -0.2, M.accentYellow],
    [-0.2, 0.2, M.leaf],
    [0.2, 0.45, M.berry],
  ]) {
    const y = (yAt(low) + yAt(high)) / 2;
    add(root, 'box', paint, 0.84, y, 0.186, 0.62, yAt(high) - yAt(low) - 0.022, 0.068);
  }
  for (let i = -7; i <= 2; i++)
    add(root, 'box', M.bright, 0.646, yAt(i * 0.2), 0.23, i ? 0.21 : 0.44, 0.042, 0.042);
  batch(root);

  const pointer = group(root, 0.84, 0, 0.29);
  add(pointer, 'box', M.brown, 0.025, 0, 0, 0.926, 0.168, 0.105);
  add(pointer, 'box', M.bright, 0.025, 0, 0.06, 0.848, 0.082, 0.067);
  add(pointer, 'post', M.bright, 0.392, 0, 0.031, 0.239, 0.056, 0.239, 0, front);
  const bead = add(pointer, 'oval', M.berry, 0.392, 0, 0.047, 0.201, 0.201, 0.163);
  add(pointer, 'bud', M.bright, 0.311, 0.093, 0.188, 0.043, 0.041, 0.032);

  const sign = badge(root, -0.49, 2.49, 0.097);
  const drain = group(sign.root, 0, 0, 0.25);
  add(drain, 'box', M.bright, 0, 0.08, 0, 0.16, 0.736, 0.09);
  for (const s of [-1, 1])
    add(drain, 'box', M.bright, s * 0.182, -0.19, 0, 0.618, 0.16, 0.098, s * 0.8);
  batch(drain);
  return ({ level, locked }, time) => {
    const ready = Math.abs(level) <= 0.2;
    pointer.position.y = yAt(level);
    bead.material = ready ? M.lime : level < -0.86 || level > 0.2 ? M.berry : M.accentYellow;
    sign.check.visible = locked;
    sign.duck.visible = ready && !locked;
    sign.bubbles.visible = level < -0.2 && !locked;
    drain.visible = level > 0.2;
    drain.position.y = Math.cos(time * 5) * 0.096;
    sign.root.scale.setScalar(locked ? 1 : 1 + 0.044 * Math.sin(time * 4));
  };
}

export function waterworks(scene, l) {
  const flow = river(scene, l.edge);
  const rotor = wheel(scene);
  const spill = sluice(scene);
  const indicate = regulator(scene, l.bank.gauge);
  const deck = planks(scene, 0, 0, -0.38, l.edge * 2, 7.4, 18);
  deck.name = 'canal-bridge';
  for (const side of [-1, 1]) {
    add(deck, 'post', M.teal, 0, -0.448, side * 3.38, 0.302, 2 * l.edge, 0.302, front);
    for (let i = -2; i <= 2; i++)
      add(deck, 'post', M.sand, i * 2.1, -0.448, side * 3.38, 0.327, 0.167, 0.327, front);
  }
  for (let j = -4; j <= 4; j++)
    add(deck, 'box', M.bright, j * 1.06, 0.008, 1.13, 0.51, 0.02, 0.098);
  batch(deck);
  return (g) => {
    const { level, locked } = g.puzzle;
    deck.position.y = level;
    rotor.rotation.z = g.time * 0.63;
    flow(g.time, level - 0.48);
    spill(g.time, level - 0.48, locked);
    indicate(g.puzzle, g.time);
  };
}
