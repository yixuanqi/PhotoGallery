// Survey grid east/north -> world x = east - 48, z = 36 - north.
// Public vertices are in metres. Zone y denotes the ground, not chassis height.
const anchors = {
  A: ['松棚营地', -8, 24, 0, 180],
  B: ['三浪坡', -14, 15.25, 0.24, 180],
  C: ['黄沙回头湾', -31, 7, 0.9, -90],
  D: ['采石碗坑', 4, 12, -0.6, -90],
  E: ['红桥溪床', 29, 12, 0.35, 90],
  F: ['松根石阶', 23, -13, 1.5, 0],
  G: ['风旗山脊', -4, -24, 4.2, 90],
  H: ['旧料台', -29, -17, 1.7, 90]
};
export const SONGXI_ZONES = Object.fromEntries(Object.entries(anchors).map(([id, [title, x, z, y, yaw]]) =>
  [id, { id, title, x, z, y, yaw }]));

export const SONGXI = {
  id: 'songxi', title: '松溪矿坑公园', description: '从松棚出发，左穿三浪坡，右探碗坑。沿山路到风旗台。',
  spawn: { x: -8, y: 0.082, z: 24, yaw: 180 },
  camera: { position: [-7.4, 1.20, 26.9], target: [-8.3, 0.26, 22.5] },
  sky: [0.62, 0.77, 0.86]
};

// Round each junction in the centre line without changing its end anchors.
function trail(...points) {
  const line = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const [x, z] = points[i];
    const trim = ([px, pz]) => {
      const f = Math.min(0.46, 2.25 / Math.hypot(px - x, pz - z));
      return [(px - x) * f, (pz - z) * f];
    };
    const [ax, az] = trim(points[i - 1]);
    const [bx, bz] = trim(points[i + 1]);
    for (let part = 0; part <= 6; part++) {
      const u = (part / 6) ** 2, v = (1 - part / 6) ** 2;
      line.push([x + v * ax + u * bx, z + v * az + u * bz]);
    }
  }
  line.push(points.at(-1));
  return line;
}

const A = [-8,24], B = [-11,7], C = [-31,7], D = [14,12], E = [29,12];
const F = [23,-13], G = [-4,-24], H = [-29,-17];
export const SONGXI_PATHS = {
  AB: trail(A, [-8,21], [-11,21], B),
  BC: trail(B, [-16,7], [-21,5], [-26,8], C),
  CH: trail(C, [-40,3], [-32,0], [-26,-2], [-36,-9], H),
  HG: trail(H, [-22,-17], [-17,-21], [-23,-26], [-11,-31], G),
  GF: trail(G, [5,-24], [8,-23], [10,-21], [10,-16], [15,-11], F),
  FE: trail(F, [29,-11], [39,-2], [39,8], [36,12], E),
  ED: [E,D],
  DA: trail(D, [11.5,17], [7,20], [-2,24], A),
  BD: trail(B, [-6,7], [0,4.5], [8,4.5], [12,7], D),
  DF: trail([10,6], [13,0], [23,-2], [17,-7], F),
  rim: trail([-6,7], [-6,15], [-3,19], [4,20], [7,20]),
  camp: trail(A, [-8,20], [-6,15], [-6,12]),
  runIn: trail([-8,21], [-20,21], [-20,18.5]),
  runOut: trail([-20,9], [-20,7], B),
  jump: [[-20,21],[-20,7]],
  waves: [[-17,21],[-17,7]],
  table: [[-14,21],[-14,7]],
  bypass: [[-11,21],B],
  pitWest: [[4,12],[-6,12]],
  pitEast: [[4,12],[11.5,17]],
  pitNorth: [[4,12],[4,4.5]],
  creek: trail([22,12], [25,16], [33,16], [36,12]),
  steps: trail(F,[23,-6],[28,-3],[34,-6]),
  sand: trail([-35,5.22], [-29,2], [-26,-2]),
  lumber: trail([-35,-10], [-32,-20.5], [-26,-20.5], [-23,-17]),
  shortcut: trail([-26,-2], [-19,-7], [-19,-15], [-17,-21])
};

// A coarse spatial index keeps path grading and material queries local.
// Centre lines drive all three layers: solid elevation, paint, and surface ID.
const bins = new Map();
const bin = (x,z) => Math.floor(x / 4) * 128 + Math.floor(z / 4);
for (const [name, line] of Object.entries(SONGXI_PATHS)) {
  let total = 0;
  const items = [];
  for (let i = 1; i < line.length; i++) {
    const [x,z] = line[i-1], [u,v] = line[i];
    const dx = u - x, dz = v - z, length = Math.hypot(dx,dz);
    const edge = { name, x, z, dx, dz, length, start: total };
    items.push(edge);
    total += length;
    for (let a = Math.floor((Math.min(x,u)-5)/4); a <= Math.floor((Math.max(x,u)+5)/4); a++) {
      for (let b = Math.floor((Math.min(z,v)-5)/4); b <= Math.floor((Math.max(z,v)+5)/4); b++) {
        const key = a * 128 + b;
        if (!bins.has(key)) bins.set(key, []);
        bins.get(key).push(edge);
      }
    }
  }
  for (const item of items) item.total = total;
}

export function nearestTrails(x,z) {
  const near = Object.create(null);
  for (const e of bins.get(bin(x,z)) || []) {
    const t = Math.min(1, Math.max(0, ((x - e.x)*e.dx + (z - e.z)*e.dz)/(e.length*e.length)));
    const d2 = (x-e.x-e.dx*t)**2 + (z-e.z-e.dz*t)**2;
    if (d2 >= 25 || d2 >= (near[e.name]?.d2 ?? 25)) continue;
    near[e.name] = { d2, distance: Math.sqrt(d2), travel: e.start + e.length * t, length: e.total };
  }
  return near;
}

// For scenery exclusion a five-metre search radius is sufficient.
export function songxiRoadDistance(x,z) {
  let best = 5;
  for (const edge of Object.values(nearestTrails(x,z))) best = Math.min(best, edge.distance);
  return best;
}
