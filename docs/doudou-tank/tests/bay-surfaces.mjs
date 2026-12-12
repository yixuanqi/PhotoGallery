import { createDuck } from '../src/ducks.js';
import { dt } from '../src/physics.js';
import { footHeight, top } from './retreat.mjs';

// Bucket the actual triangles by metre. Read barycentric heights from the
// rendered bank instead of sampling the equation used by the controller.
function grassSurface(mesh) {
  const buckets = new Map();
  const pos = mesh.geometry.attributes.position, idx = mesh.geometry.index.array;
  const point = (i) => new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
  for (let i = 0; i < idx.length; i += 3) {
    const tri = [point(idx[i]), point(idx[i + 1]), point(idx[i + 2])];
    const { min, max } = new THREE.Box3().setFromPoints(tri);
    for (let x = Math.floor(min.x); x <= max.x; x++)
      for (let z = Math.floor(min.z); z <= max.z; z++) {
        const key = x * 100 + z;
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(tri);
      }
  }
  return (x, z) => {
    const candidates = buckets.get(Math.floor(x) * 100 + Math.floor(z)) || [];
    for (const [a, b, c] of candidates) {
      const dx = x - a.x, dz = z - a.z;
      const bx = b.x - a.x, bz = b.z - a.z, cx = c.x - a.x, cz = c.z - a.z;
      const det = bx * cz - bz * cx;
      const u = (dx * cz - dz * cx) / det, v = (bx * dz - bz * dx) / det;
      if (u >= -1e-6 && v >= -1e-6 && u + v <= 1.000001)
        return a.y + (b.y - a.y) * u + (c.y - a.y) * v;
    }
    return -Infinity;
  };
}

export function baySurfaces(root, g, r, parts, boards, walk, limits) {
  root.updateMatrixWorld(true);
  const grass = grassSurface(root.getObjectByName('bay-grass'));
  const lane = boards.filter((b) => b.name === 'bay-deck');
  const cleats = parts.filter((p) => p.name === 'track-cleat');
  const point = new THREE.Vector3();
  const flock = g.ducks.map((_, i) => {
    const model = createDuck(i);
    const feet = model.root.children.filter((p) => p.name === 'duck-foot');
    if (feet.length !== 2) throw Error('Missing duck feet');
    return { ...model, feet };
  });
  Object.assign(r, { duckSamples: 0, duckOnDeck: [0, 0, 0], maxFootGap: 0, maxTrackGap: 0, trackDepth: 0, uphill: 0 });
  return () => {
    let ok = true;
    if (g.player.y > 0.7) r.uphill++;
    const track = [Infinity, Infinity];
    for (const link of cleats) {
      const side = Math.floor(link.index / 44);
      // The lowest corner can be downhill from the centre of a tilted
      // cleat. Compare each actual vertex to the triangle below that point.
      for (let k = 0; k < 8; k++) {
        point.copy(link.center);
        for (let i = 0; i < 3; i++)
          point.addScaledVector(link.axes[i], (k & (1 << i) ? 1 : -1) * link.size[i]);
        const { x, y, z } = point;
        const floor = Math.max(grass(x, z), top(lane, x, z, 0.01301));
        if (!Number.isFinite(floor)) throw Error('Missing track surface at ' + [x, z]);
        track[side] = Math.min(track[side], y - floor);
      }
    }
    const gap = Math.max(...track);
    r.trackDepth = Math.max(r.trackDepth, -Math.min(...track));
    if (gap > r.maxTrackGap) {
      r.maxTrackGap = gap;
      r.highestTread = { tick: r.ticks, x: g.player.x, z: g.player.z, track };
    }
    if (gap > limits.hover || Math.min(...track) < -limits.lane) ok = false;
    for (const [i, d] of g.ducks.entries()) {
      const model = flock[i];
      model.update(d, g.time, dt);
      model.root.updateMatrixWorld(true);
      const board = top(walk, d.x, d.z, 0.01301);
      if (Number.isFinite(board)) r.duckOnDeck[i]++;
      const floor = Math.max(board, grass(d.x, d.z));
      if (!Number.isFinite(floor)) throw Error('Missing walking surface at ' + [d.x, d.z]);
      const foot = footHeight(model.feet) - floor;
      const hop = d.cheer > 0 || d.call > 0;
      r.duckSamples++;
      if (!hop) r.maxFootGap = Math.max(r.maxFootGap, Math.abs(foot));
      if (Math.abs(d.y - floor) > 0.02 || foot < -0.04 || foot > (hop ? 0.30 : 0.04)) ok = false;
    }
    if (!ok) r.firstSurfaceError ??= { tick: r.ticks, x: g.player.x, z: g.player.z, track };
    return ok;
  };
}
