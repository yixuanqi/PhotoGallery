import { add, group, mat as M, batch } from './kit.js';

export function planks(parent, x, y, z, length, width, count) {
  const deck = group(parent, x, y, z);
  const step = length / count;
  for (let i = 0; i < count; i++) {
    const x = step * (i + 0.5) - length / 2;
    add(deck, 'box', i % 3 === 1 ? M.woodWarm : M.boards, x, -0.1, 0, step - 0.026, 0.2, width);
    for (const side of [-1, 1])
      add(deck, 'post', M.trackShoe, x, 0.004, side * (width / 2 - 0.21), 0.045, 0.022, 0.045);
  }
  for (const side of [-1, 1]) {
    const rail = side * (width / 2 - 0.14);
    add(deck, 'box', M.brown, 0, -0.32, rail, length, 0.26, 0.21);
    add(deck, 'box', M.accentYellow, 0, -0.2, rail, length, 0.042, 0.24);
    for (const end of [-1, 1]) {
      add(deck, 'box', M.accentCoral, end * (length / 2 - 0.14), -0.122, rail, 0.28, 0.26, 0.31);
    }
  }
  return batch(deck);
}
export function bridge(scene, l) {
  const { edge: e, base: b, lane: z, island: r, height: h } = l;
  if (l.id === 1) return springBoard(scene, l);
  const pivot = group(scene, 0, h, 0);
  const rear = planks(pivot, 0, 0, b, e * 2, 4.68, 22);
  rear.name = 'seesaw';
  const fixed = group(scene);
  const feet = [];
  for (const s of [-1, 1]) {
    const wing = planks(scene, (s * (e + r)) / 2, h, z, e - r, 2.16, 8);
    const apron = planks(scene, s * (e + l.bank.apron / 2), 0, b, l.bank.apron, 4.68, 6);
    wing.name = 'duck-wing';
    apron.name = 'apron';
    feet.push({ wing, apron, s });
    for (const x of [s * 1.26, s * 1.57]) {
      add(fixed, 'post', M.brown, x, -0.68, z + 0.57, 0.17, 3.05, 0.17);
      add(fixed, 'post', M.boards, x, 0.47, z + 0.57, 0.19, 0.18, 0.19);
    }
  }
  // A small stone island stands apart from the two moving footboards.
  add(fixed, 'post', M.stairMoss, 0, -0.69, 2.1, 1.77, 3.2, 1.23);
  add(fixed, 'box', M.stairStone, 0, h - 0.18, 2.04, r * 2, 0.36, 2.58);
  for (let j = -2; j <= 2; j++)
    add(fixed, 'box', M.stairMoss, j * 0.72, h - 0.23, 3.35, 0.67, 0.24, 0.09);
  for (const [radius, depth, m] of [
    [0.86, 3.53, M.brown],
    [0.68, 3.61, M.accentCoral],
    [0.46, 3.69, M.hullCream],
    [0.2, 3.79, M.accentYellow],
  ])
    add(fixed, 'post', m, 0, h - 0.94, depth, radius, 0.18, radius, 0, Math.PI / 2);
  for (const s of [-1, 1]) {
    add(fixed, 'box', M.brown, s * 0.98, -0.79, b, 0.43, 2.74, 2, -s * 0.36);
    add(fixed, 'post', M.stairMoss, s * 1.4, -1.83, b, 0.92, 0.72, 1.63);
  }
  batch(fixed);
  return (g) => {
    pivot.rotation.z = Math.atan((g.tilt * h) / e);
    rear.scale.x = Math.hypot(1, (g.tilt * h) / e);
    for (const { wing, apron, s } of feet) {
      const tip = h * (1 + s * g.tilt);
      wing.position.y = (h + tip) / 2 + 0.012;
      wing.rotation.z = Math.atan(((tip - h) * s) / (e - r));
      wing.scale.x = 1 / Math.cos(wing.rotation.z);
      apron.position.y = tip / 2;
      apron.rotation.z = -s * Math.atan(tip / l.bank.apron);
      apron.scale.x = 1 / Math.cos(apron.rotation.z);
    }
  };
}
function springBoard(scene, l) {
  // The two end boards hinge against the grass as the pressure pad travels.
  const near = l.lane - 0.93,
    far = l.base - 2.4;
  const center = (near + far) / 2,
    width = near - far;
  const chassis = planks(scene, 0, 0, center, (l.edge - l.lip) * 2, width, 12);
  const lips = [-1, 1].map((s) => {
    const lip = planks(scene, s * (l.edge - l.lip / 2), 0, center, l.lip, width, 1);
    lip.name = 'pressure-lip';
    return { s, lip };
  });
  const path = planks(scene, 0, 0, l.lane, l.edge * 2, 1.8, 14);
  chassis.name = 'pressure-pad';
  path.name = 'duck-path';
  const frame = group(scene);
  const coils = [];
  for (const x of [-3.32, 3.32]) {
    add(frame, 'box', M.brown, x, -1.61, 0.1, 0.8, 1.62, 6);
    add(frame, 'box', M.woodWarm, x, -0.89, 0.1, 0.97, 0.22, 6.1);
    add(frame, 'post', M.brown, x, -0.68, 2.46, 0.18, 0.92, 0.18);
    const coil = group(scene, x, -0.83, 2.5);
    for (let i = 0; i < 6; i++)
      add(coil, 'post', M.accentYellow, 0, 0.085 + i * 0.162, 0, 0.21, 0.07, 0.21);
    coils.push(batch(coil));
  }
  batch(frame);
  return (g) => {
    const lift = (1 - g.tilt) * l.height;
    const travel = (1 - g.tilt) * l.travel;
    chassis.position.y = travel;
    for (const { s, lip } of lips) {
      lip.position.y = travel / 2;
      lip.rotation.z = -s * Math.atan(travel / l.lip);
      lip.scale.x = 1 / Math.cos(lip.rotation.z);
    }
    path.position.y = lift / 2;
    path.rotation.z = Math.atan(lift / (l.edge * 2));
    path.scale.x = 1 / Math.cos(path.rotation.z);
    coils.forEach((o, i) => (o.scale.y = 0.5 + lift * (i ? 0.93 : 0.07)));
  };
}
