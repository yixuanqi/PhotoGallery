import { SONGXI, SONGXI_PATHS, songxiHeightAt } from '../songxi-terrain.js';

// Horizontal metres from A. The road junction B differs from the jump zone B.
const pathKeys = ['AB', 'BC', 'CH', 'HG'];
const stations = [
  ['START', 'grid',   0, '营地发车'],
  ['CP01',  'pass',  10, '营地直道'],
  ['CP02',  'pass',  21, '左转出口'],
  ['CP03',  'split', 36, '黄沙入口'],
  ['CP04',  'pass',  46, '回头弯前'],
  ['CP05',  'pass',  53, '回头弯后'],
  ['CP06',  'pass',  66, '第二折返'],
  ['CP07',  'pass',  77, '旧料台前'],
  ['CP08',  'split', 86, '旧料台出口'],
  ['CP09',  'pass',  98, '山脊折返'],
  ['CP10',  'pass', 108, '上坡直道'],
  ['FIN', 'finish', 120, '山脊冲线']
];

const road = [];
for (const key of pathKeys) {
  for (const [x, z] of SONGXI_PATHS[key]) {
    const p = road.at(-1);
    if (p && x === p.x && z === p.z) continue;
    road.push({ x, z, s: p ? p.s + Math.hypot(x - p.x, z - p.z) : 0 });
  }
}
const length = stations.at(-1)[2];
const end = road.at(-1).s;
if (end <= length) throw new RangeError('SS01 needs runoff beyond FIN');

function point(s) {
  if (s <= 0) return road[0];
  if (s >= end) return road.at(-1);
  const i = road.findIndex(p => p.s >= s);
  const a = road[i - 1], b = road[i], t = (s - a.s) / (b.s - a.s);
  return { x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z), s };
}

// Sampling extends through the braking area. Scored projections stop at FIN.
function at(station) {
  const { x, z, s } = point(station);
  const a = point(s - .45), b = point(s + .45);
  const d = Math.hypot(b.x - a.x, b.z - a.z);
  return { x, y: songxiHeightAt(x, z), z, s, dx: (b.x - a.x) / d, dz: (b.z - a.z) / d };
}

const gates = stations.map(([id, kind, s, name]) => {
  const center = at(s), halfWidth = .8;
  const edges = [-halfWidth, halfWidth].map(offset => {
    const x = center.x - offset * center.dz, z = center.z + offset * center.dx;
    return { x, y: songxiHeightAt(x, z), z };
  });
  return { id, kind, name, ...center, halfWidth, edges };
});

export const SS01 = {
  id: 'songxi-ss01', rev: '1', title: '松溪 · 风旗上山',
  spawn: { ...SONGXI.spawn }, length, runoff: end - length,
  path: [...road.filter(p => p.s < length), point(length)],
  gates, at
};
