import { add, batch, group, mat as M } from './kit.js';
import { planks } from './bridge.js';
import { home } from './home.js';
import { flowers } from './meadow.js';

export function creek(scene, l) {
  const world = group(scene);
  const slope = planks(scene, l.bank.ramp + 5.1 / 2, -l.height / 2, -3.47, 5.1, 5.27, 11);
  slope.name = 'ramp';
  slope.rotation.z = -Math.atan(l.height / 5.1);
  slope.scale.x = 1 / Math.cos(slope.rotation.z);
  // The raised path is only a duck wide. The flared apron below it guides
  // the tracks toward the two level stone sills.
  add(world, 'box', M.stairMoss, -0.035, -1.842, -2, 4.99, 0.82, 8.18);
  for (let i = 0; i < 7; i++) {
    add(world, 'box', M.stairStone, -2.08 + i * 0.69, -1.449, -2, 0.63, 0.05, 7.81);
  }
  for (const s of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      add(world, 'box', M.stairMoss, s * (l.edge + 0.355), -0.36 - 0.51 * j, 1.18, 0.76, 0.48, 2.68);
    }
    add(world, 'box', M.stairStone, s * (l.edge + 0.435), -0.1, 1.21, 0.9, 0.24, 2.57);
    add(world, 'box', M.woodWarm, s * (l.edge + 0.26), -0.156, 2.56, 0.39, 0.27, 0.135);
    add(
      world,
      'post',
      M.accentYellow,
      s * (l.edge + 0.25),
      -0.15,
      2.65,
      0.071,
      0.05,
      0.071,
      0,
      Math.PI / 2
    );
    for (let i = 0; i < 7; i++)
      flowers(
        world,
        s * (l.edge + 0.74 + i * 0.43),
        2.7 + Math.sin(i) * 0.26,
        i % 2 ? M.bright : M.blush,
        0.87
      );
  }
  // Whitewashed kerb, matching the cream strip on the tank's back.
  for (let j = 0; j < 4; j++) {
    add(world, 'box', M.hullCream, -3.85 - j * 0.98, 0.014, 1.22, 0.92, 0.055, 0.86);
  }
  add(world, 'box', M.hullCream, 2.91, 0.013, 1.22, 0.28, 0.055, 0.86);
  for (let j = 0; j < 5; j++) {
    add(world, 'oval', M.treeFoliage2, -6.15 + j * 0.72, 0.18, -0.52, 0.57, 0.53 - j * 0.056, 0.38);
    flowers(world, -6.12 + j * 0.72, -0.27, j % 2 ? M.hullCream : M.blush, 1, 0.28);
  }
  for (let i = 0; i < 3; i++) {
    const x = -6.99 + i * 1.67;
    for (const s of [-1, 1]) {
      add(
        world,
        'box',
        M.hullCream,
        x,
        (-(x + 7.65) * l.height) / 5.1 + 0.049,
        -3.53 + s * 0.25,
        0.19,
        0.05,
        0.71,
        -0.265,
        0,
        -s * 0.65
      );
    }
  }
  batch(world);
  const light = home(scene);
  // The returning ducklings together press the brass doorstep. Its
  // counterweight lifts their friend back to the bank.
  const step = planks(scene, 4.69, 0.12, 1.22, 3.32, 1.23, 6);
  const lift = planks(scene, 0, -1.4, 0, 4.89, 3.96, 9);
  lift.name = 'lift';
  // A little trolley, with brass runners and two embedded rails.
  const rails = group(scene);
  for (const sign of [-1, 1]) {
    add(rails, 'box', M.brown, sign * 1.72, -1.413, -1.7, 0.18, 0.026, 7.5);
    add(rails, 'box', M.accentYellow, sign * 1.72, -1.395, -1.7, 0.064, 0.015, 7.5);
    for (const end of [-1, 1])
      add(lift, 'post', M.accentYellow, sign * 2.18, 0.026, end * 1.72, 0.105, 0.04, 0.105);
  }
  batch(rails);
  // A duck emblem on the front edge answers the whistle as the trolley moves.
  const bell = group(lift, 0, -0.18, 2.02);
  add(bell, 'post', M.brown, 0, 0, 0, 0.34, 0.08, 0.34, 0, Math.PI / 2);
  add(bell, 'post', M.hullCream, 0, 0, 0.055, 0.29, 0.04, 0.29, 0, Math.PI / 2);
  add(bell, 'oval', M.accentYellow, -0.04, -0.045, 0.107, 0.16, 0.11, 0.04);
  add(bell, 'oval', M.accentYellow, 0.068, 0.06, 0.11, 0.11, 0.115, 0.045);
  add(bell, 'oval', M.accentCoral, 0.172, 0.045, 0.13, 0.08, 0.035, 0.025);
  add(bell, 'oval', M.brown, 0.091, 0.093, 0.156, 0.022, 0.022, 0.012);
  const riser = group(scene, 0, -1.82, 0);
  for (const s of [-1, 1])
    for (const r of [-1, 1]) add(riser, 'post', M.accentYellow, s * 1.9, 0.5, r * 1.63, 0.16, 1, 0.16);
  batch(riser);
  let lowering = 0;
  return (g, dt) => {
    const arrived = g.ducks.filter((d) => d.x > l.edge + 0.42).length;
    lowering += (arrived / 3 - lowering) * (1 - Math.exp(-dt * 4));
    step.position.y = 0.115 - 0.082 * lowering;
    bell.rotation.z = g.docked && !g.crossing ? Math.sin(g.time * 5) * 0.22 : 0;
    lift.position.z = riser.position.z = -3.38 * (1 - g.ferry);
    lift.position.y = -l.height + g.lift;
    riser.scale.y = 0.4 + g.lift;
    light(g, dt);
  };
}
