import { group, mat as M } from './kit.js';
import { seed } from './paint.js';
import { clamp } from './physics.js';

// Wind carries petals behind the action. At the landing a short gust lifts
// them from both verges, leaving the centre free for the three ducklings.
export function breeze(parent, level) {
  const root = group(parent);
  const rnd = seed(level.id + 260);
  const geometry = new THREE.SphereGeometry(1, 7, 4);
  const sample = new THREE.Object3D();
  const petals = [M.treeFoliageSakura, M.bright, M.accentYellow].map((material) => {
    const mesh = new THREE.InstancedMesh(geometry, material, 20);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(mesh);
    return mesh;
  });
  const seeds = Array.from({ length: 60 }, () => [rnd(), rnd(), rnd(), rnd()]);
  return (g) => {
    const t = g.time;
    const x = level.id === 3 ? 2 : level.edge + 1;
    for (const [k, mesh] of petals.entries()) {
      let n = 0;
      for (let i = 0; i < 20; i++) {
        const [a, b, c, j] = seeds[k * 20 + i];
        if (i < 6) {
          const life = (t * (0.064 + b * 0.04) + a) % 1;
          const size = 0.081 * Math.sin(Math.PI * life);
          sample.scale.set(size, 0.54 * size, 0.16 * size);
          sample.position.set(
            c * 33 - 17 + life * 3 + Math.sin(1.4 * t + j * 5),
            5 - 4.7 * life,
            -5 + j * 2
          );
        } else {
          const life = (g.after - 0.43 * a) / (2.4 + c);
          if (!g.won || life <= 0 || life >= 1) continue;
          const size = 0.092 * clamp((1 - life) * 4);
          sample.scale.set(size, size * 0.5, size * 0.22);
          sample.position.set(
            x + (i % 2 ? 1 : -1) * (2.9 + b * 2 + life * (a - 0.7) * 5) + 0.28 * Math.sin(4 * t + c),
            0.45 + (3.6 + 2.4 * j) * 4 * life * (1 - life),
            1.5 + c * 1.8
          );
        }
        sample.rotation.set(t * 3 + a * 6, t * 2 + c * 6, t * 4 + j * 6);
        sample.updateMatrix();
        mesh.setMatrixAt(n++, sample.matrix);
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
}
