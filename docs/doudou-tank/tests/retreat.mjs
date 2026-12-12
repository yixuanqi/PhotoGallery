// Independent foot placement check for the two bridge exits. Sample the top
// faces of transformed meshes, including individual planks and grass instances.
import { box } from './boxes.mjs';
import { mat } from '../src/kit.js';
import { meadow } from '../src/meadow.js';
import { bridge } from '../src/bridge.js';
import { createDuck } from '../src/ducks.js';
import { dt } from '../src/physics.js';
import { bridgeStart, step } from '../src/simulation.js';

export const retreats = [
  { level: 1, keys: [['w', 300], ['', 288], ['s', 540], ['', 480]], returnTicks: 280 },
  { level: 2, keys: [['w', 192], ['s', 360], ['', 360]], returnTicks: 200 },
];

function surfaces(scene) {
  const banks = [], moving = [];
  scene.traverse(mesh => {
    if (!mesh.isMesh || !mesh.geometry.type.startsWith('Box')) return;
    const walk = mesh.parent.name.startsWith('duck-') &&
      [mat.woodWarm, mat.boards].includes(mesh.material);
    if (!walk && ![mat.meadowGrass, mat.stairStone].includes(mesh.material)) return;
    const list = walk ? moving : banks;
    if (mesh.isInstancedMesh) {
      for (let i = 0; i < mesh.count; i++) list.push(box(mesh, i).update());
    } else list.push(box(mesh).update());
  });
  if (!banks.length || !moving.length) throw Error('Missing retreat surfaces');
  return { banks, moving };
}

// World height of an oriented box at the duck's support point. Bridge boards
// have 0.026-wide decorative seams. Extend each top by half a seam at most.
export function top(list, x, z, seam) {
  let y = -Infinity;
  for (const { center, size, axes } of list) {
    const dx = x - center.x, dz = z - center.z;
    const n = axes[1];
    const dy = (size[1] - n.x * dx - n.z * dz) / n.y;
    const u = axes[0], v = axes[2];
    if (Math.abs(dx * u.x + dy * u.y + dz * u.z) > size[0] + seam) continue;
    if (Math.abs(dx * v.x + dy * v.y + dz * v.z) > size[2] + 1e-5) continue;
    y = Math.max(y, center.y + dy);
  }
  return y;
}

export function footHeight(feet) {
  let y = Infinity;
  for (const foot of feet) {
    const m = foot.matrixWorld.elements;
    const vertices = foot.geometry.attributes.position.array;
    for (let j = 0; j < vertices.length; j += 3)
      y = Math.min(y, m[1]*vertices[j] + m[5]*vertices[j+1] + m[9]*vertices[j+2] + m[13]);
  }
  return y;
}

export function retreatRun({ level, keys, returnTicks }) {
  const g = bridgeStart(level);
  const scene = new THREE.Group();
  const animate = bridge(scene, g.level);
  meadow(scene, g.level);
  scene.updateMatrixWorld(true);
  const { banks, moving } = surfaces(scene);
  const models = g.ducks.map((_, i) => {
    const duck = createDuck(i);
    const feet = duck.root.children.filter(o => o.name === 'duck-foot');
    if (feet.length !== 2) throw Error('Missing duck feet');
    return { ...duck, feet };
  });
  const r = { id: 'retreat-' + level, level, ticks: 0, failedTicks: 0, duckSamples: 0,
    boardSamples: 0, splitTicks: 0, maxBodyGap: 0, maxFootGap: 0 };
  const route = [...keys, ['w', returnTicks], ['', 1440]];
  for (const [key, ticks] of route) {
    for (let i = 0; i < ticks; i++) {
      step(g, key === 'w' ? 1 : key === 's' ? -1 : 0, 0, !!key);
      r.ticks++;
      animate(g, dt);
      scene.updateMatrixWorld(true);
      for (const plank of moving) plank.update();
      if (!g.onBridge && g.ducks[0].stage && !g.ducks[2].stage) r.splitTicks++;
      let failed = false;
      for (const [j, model] of models.entries()) {
        const d = g.ducks[j];
        model.update(d, g.time, dt);
        model.root.updateMatrixWorld(true);
        const { x, y, z } = model.root.position;
        const bank = top(banks, x, z, 1e-5);
        const board = top(moving, x, z, 0.01301);
        const support = Number.isFinite(bank) ? bank : board;
        if (!Number.isFinite(support)) throw Error('No duck support at ' + [level, r.ticks, x, z]);
        if (!Number.isFinite(bank)) r.boardSamples++;
        const foot = footHeight(model.feet) - support;
        const body = Math.abs(y - support);
        if (!Number.isFinite(foot + body)) throw Error('Invalid pose at ' + [level, r.ticks, j]);
        // The seesaw walkway is offset by 0.012 above the island. One foot
        // stays down during a stride, except for the short celebration hops.
        const hop = d.cheer > 0 || d.call > 0;
        r.duckSamples++;
        r.maxBodyGap = Math.max(r.maxBodyGap, body);
        if (!hop) r.maxFootGap = Math.max(r.maxFootGap, Math.abs(foot));
        if (body > 0.02 || foot < -0.04 || foot > (hop ? 0.30 : 0.04) ||
            (d.stage >= 4 && x < g.level.edge)) {
          failed = true;
          r.firstFailure ??= { tick: r.ticks, duck: j, x, y, z, stage: d.stage, support, foot };
        }
      }
      if (failed) r.failedTicks++;
    }
  }
  if (!r.boardSamples || !g.onBridge || g.won || g.player.x >= -g.level.edge)
    throw Error('Retreat did not exercise the bridge and reentry');
  if (!r.splitTicks) r.coverageError = 'No separated group observed';
  return r;
}
