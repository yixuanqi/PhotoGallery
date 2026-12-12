import { add, batch, group, mat as M } from './kit.js';

const front = Math.PI / 2;

function cottage(root, glass) {
  // A single bevelled casting under the two overlapping rows of roof tiles.
  const outline = new THREE.Shape();
  outline.moveTo(-1.84, 0.08);
  outline.lineTo(1.84, 0.08);
  outline.lineTo(1.84, 2.07);
  outline.lineTo(0.18, 3.33);
  outline.quadraticCurveTo(0, 3.46, -0.18, 3.33);
  outline.lineTo(-1.84, 2.07);
  outline.closePath();
  const walls = new THREE.ExtrudeGeometry(outline, {
    depth: 2.8,
    bevelSize: 0.08,
    bevelThickness: 0.08,
    bevelSegments: 4,
  });
  walls.translate(0, 0, -1.4);
  add(root, walls, M.hullCream, 0, 0, 0, 1, 1, 1);
  add(root, 'box', M.woodWarm, 0, 0.14, 0, 3.94, 0.28, 3.03);

  for (const s of [-1, 1]) {
    const slope = -s * 0.626;
    add(root, 'box', M.brown, s * 1.05, 2.66, 0, 2.63, 0.17, 3.45, slope);
    add(root, 'box', M.boards, s * 1.05, 2.67, 1.74, 2.65, 0.14, 0.08, slope);
    for (let row = 0; row < 4; row++) {
      const x = 0.3 + row * 0.533;
      for (let j = 0; j < 8; j++) {
        const tile = (j + row * 3) % 5 === 0 ? M.berry : M.accentCoral;
        add(root, 'oval', tile, s * x, 3.63 - x * 0.724, (j - 3.5) * 0.45, 0.47, 0.18, 0.31, slope);
      }
    }
    add(root, 'post', M.woodWarm, s * 1.8, 1.08, 1.46, 0.095, 2.04, 0.095);
    const x = s * 1.19;
    add(root, 'post', M.brown, x, 1.35, 1.52, 0.435, 0.13, 0.435, 0, front);
    add(root, 'post', M.boards, x, 1.35, 1.59, 0.39, 0.09, 0.39, 0, front);
    add(root, 'post', glass, x, 1.35, 1.64, 0.319, 0.04, 0.319, 0, front);
    add(root, 'box', M.hullCream, x, 1.35, 1.68, 0.067, 0.69, 0.055);
    add(root, 'box', M.hullCream, x, 1.35, 1.68, 0.69, 0.067, 0.055);

    add(root, 'box', M.brown, x, 0.58, 1.63, 0.86, 0.22, 0.29);
    for (let j = -2; j <= 2; j++) {
      add(root, 'box', M.boards, x + j * 0.18, 0.58, 1.79, 0.158, 0.31, 0.07);
      add(root, 'bud', M.leaf, x + j * 0.16, 0.74, 1.68, 0.16, 0.1, 0.135, j * 0.4);
      add(
        root,
        'bud',
        j % 2 ? M.bright : M.blush,
        x + j * 0.16,
        0.806 + 0.038 * Math.cos(j * 3),
        1.75,
        0.09,
        0.095,
        0.093
      );
    }
  }
  add(root, 'post', M.berry, 0, 3.6, 0, 0.17, 3.69, 0.17, 0, front);
  add(root, 'box', M.woodWarm, 1.16, 3.12, -0.57, 0.5, 1.27, 0.51);
  add(root, 'box', M.hullCream, 1.16, 3.61, -0.57, 0.55, 0.095, 0.56);
  add(root, 'box', M.berry, 1.16, 3.77, -0.57, 0.66, 0.24, 0.67);

  // Arched front door with a round light and a brass knob.
  for (const [material, z, radius] of [
    [M.brown, 1.53, 0.65],
    [M.teal, 1.6, 0.544],
  ]) {
    add(root, 'box', material, 0, 0.612, z, 2 * radius, 1.222, 0.13);
    add(root, 'post', material, 0, 1.21, z, radius, 0.125, radius, 0, front);
  }
  add(root, 'post', M.hullCream, 0, 1.29, 1.68, 0.241, 0.068, 0.241, 0, front);
  add(root, 'post', glass, 0, 1.29, 1.72, 0.18, 0.048, 0.18, 0, front);
  add(root, 'oval', M.accentYellow, -0.37, 0.75, 1.7, 0.074, 0.074, 0.091);
  add(root, 'box', M.stairStone, 0, 0.068, 1.77, 1.43, 0.136, 0.52);

  // An enamel duck plaque up in the gable.
  add(root, 'post', M.boards, 0, 2.47, 1.52, 0.509, 0.14, 0.509, 0, front);
  add(root, 'post', M.brown, 0, 2.47, 1.603, 0.441, 0.078, 0.441, 0, front);
  add(root, 'oval', M.duckYellow, 0.028, 2.374, 1.677, 0.258, 0.154, 0.076);
  add(root, 'oval', M.duckYellow, -0.103, 2.58, 1.685, 0.173, 0.173, 0.092);
  add(root, 'bud', M.duckYellow, 0.215, 2.445, 1.682, 0.128, 0.071, 0.066, 0.64);
  add(root, 'bud', M.trackShoe, -0.15, 2.615, 1.775, 0.033, 0.033, 0.025);
  add(root, 'bud', M.duckBeak, -0.285, 2.54, 1.71, 0.096, 0.056, 0.057);
  batch(root);
}

export function home(scene) {
  const house = group(scene, 6.9, 0, -1.9);
  const glass = new THREE.MeshBasicMaterial({ color: 0x66a5a4 });
  cottage(house, glass);
  const cold = new THREE.Color(0x66a5a4),
    warm = new THREE.Color(0xffdc72);
  const puffs = Array.from({ length: 5 }, () => {
    const cloud = add(house, 'oval', M.cloudWhite, 1.16, 3.86, -0.57, 0.1, 0.1, 0.1);
    cloud.castShadow = cloud.receiveShadow = cloud.visible = false;
    return cloud;
  });
  let elapsed = 0;
  return (g, dt) => {
    elapsed = g.won ? elapsed + dt : 0;
    glass.color.lerpColors(cold, warm, 1 - Math.exp(-6 * elapsed));
    for (const [i, puff] of puffs.entries()) {
      const age = elapsed - i * 0.23;
      puff.visible = age > 0 && age < 2.25;
      if (!puff.visible) continue;
      const t = age / 2.25;
      puff.position.set(1.16 + 0.86 * t * t + 0.1 * Math.sin(9 * t), 3.86 + 1.87 * t, -0.57);
      puff.scale.setScalar((0.165 + 0.17 * t) * Math.min(1, t * 12, (1 - t) * 4));
    }
  };
}
