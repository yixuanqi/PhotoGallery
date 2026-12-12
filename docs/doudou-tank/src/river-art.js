import { add, batch, group, mat as M } from './kit.js';
import { seed } from './paint.js';

const front = Math.PI / 2;

function lotus(root, x, z, radius) {
  add(root, 'post', M.pad, x, 0.022, z, radius, 0.048, radius * 0.84);
  add(root, 'post', M.leaf, x + radius, 0.014, z - radius * 0.62, radius * 0.56, 0.035, radius * 0.44);
  for (let j = -1; j <= 1; j++) {
    add(root, 'bud', M.treeFoliageSakura, x + j * 0.12, 0.21, z, 0.106, 0.195, 0.11, -j * 0.72);
    add(root, 'bud', M.bright, x + j * 0.1, 0.13, z + 0.09, 0.101, 0.114, 0.093, -j);
  }
  add(root, 'bud', M.duckYellow, x, 0.23, z + 0.12, 0.089, 0.093, 0.076);
}

// Keep floating plants at the waterline, independent of the deck's motion.
export function river(scene, edge) {
  const random = seed(471);
  const surface = group(scene);
  add(surface, 'box', M.river, 0, -0.3, 24, 90, 0.6, 106).castShadow = false;
  const shine = group(surface);
  const pads = group(surface);
  for (let i = 0; i < 124; i++) {
    const r = random();
    const x = (random() - 0.5) * (edge * 2 + 4);
    const z = random() * 35 - 15;
    const ripple = add(shine, 'bud', i % 3 ? M.foam : M.pond, x, 0.003, z, 0.14 + r * 0.52, 0.012, 0.025 + r * 0.035);
    ripple.castShadow = false;
  }
  for (const side of [-1, 1]) {
    lotus(pads, side * edge * 0.57, 4.84 - side * 0.28, 0.48);
    lotus(pads, side * edge * 0.32, 7.35 + side * 0.57, 0.59);
    lotus(pads, side * (edge - 1.1), -5.66, 0.39);
    for (let j = 0; j < 5; j++) {
      const x = side * (0.45 + random() * (edge + 0.5));
      const z = 6.6 + j * 1.81 + random() * 0.68;
      const r = 0.32 + random() * 0.27;
      const dx = (j % 2 ? 1 : -1) * (r + 0.29);
      add(pads, 'post', j % 2 ? M.pad : M.leaf, x, 0.021, z, r, 0.042, r * 0.79);
      add(pads, 'post', M.pad, x + dx, 0.017, z + 0.33, 0.268, 0.036, 0.234);
    }
  }
  batch(shine);
  batch(pads);
  return (time, level) => {
    surface.position.y = level;
    shine.position.z = 0.3 * Math.sin(time * 0.77);
    shine.position.x = 0.15 * Math.sin(time * 1.12);
    pads.position.x = 0.085 * Math.sin(time * 0.8);
    pads.position.z = 0.09 * Math.sin(time * 0.53);
  };
}

// Enamel signs use the same duck silhouette at the sluice and the ferry.
export function badge(parent, x, y, z) {
  const root = group(parent, x, y, z);
  add(root, 'post', M.brown, 0, 0, 0, 0.87, 0.23, 0.87, 0, front);
  add(root, 'post', M.bright, 0, 0, 0.124, 0.78, 0.046, 0.78, 0, front);
  add(root, 'post', M.pine, 0, 0, 0.15, 0.687, 0.05, 0.687, 0, front);

  const duck = group(root, 0, 0, 0.23);
  add(duck, 'oval', M.duckYellow, -0.05, -0.15, 0, 0.418, 0.24, 0.096);
  add(duck, 'oval', M.duckYellow, 0.147, 0.166, 0, 0.286, 0.286, 0.103);
  add(duck, 'bud', M.duckYellow, -0.365, -0.078, 0, 0.209, 0.11, 0.083, -0.64);
  add(duck, 'bud', M.duckBeak, 0.421, 0.108, 0.046, 0.142, 0.085, 0.073);
  add(duck, 'bud', M.trackShoe, 0.24, 0.217, 0.102, 0.048, 0.056, 0.03);
  add(duck, 'oval', M.accentYellow, -0.095, -0.146, 0.085, 0.208, 0.114, 0.059, -0.18);
  batch(duck);

  const check = group(root, 0, 0, 0.24);
  add(check, 'box', M.bright, -0.26, -0.1, 0, 0.49, 0.153, 0.081, -0.81);
  add(check, 'box', M.bright, 0.156, 0.036, 0, 0.86, 0.153, 0.084, 0.84);
  batch(check);
  check.visible = false;
  const bubbles = group(root, 0, 0, 0.24);
  for (const [x, y, r] of [[-0.105, -0.124, 0.381], [0.266, 0.278, 0.176], [-0.228, 0.396, 0.084]]) {
    add(bubbles, 'oval', M.foam, x, y, 0, r, r, 0.095);
    add(bubbles, 'oval', M.river, x, y, 0.06, r * 0.83, r * 0.83, 0.081);
    add(bubbles, 'oval', M.bright, x - r * 0.4, y + r * 0.42, 0.132, r * 0.215, r * 0.139, 0.032, 0.67);
  }
  batch(bubbles);
  bubbles.visible = false;
  return { root, duck, check, bubbles };
}
