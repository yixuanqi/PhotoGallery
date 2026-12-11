const laneWidth = 0.78;
const station = (x, centerZ, width = laneWidth) => Object.freeze({
  x, minZ: centerZ - width / 2, maxZ: centerZ + width / 2
});

const corridor = Object.freeze([
  station(-0.75, 1), station(-0.40, 1.13), station(0, 0.90),
  station(0.37, 1.10), station(0.60, 1, 0.70), station(1.45, 1, 0.70)
]);

export function crawlLaneAt(x) {
  if (x <= corridor[0].x) return corridor[0];
  const next = corridor.findIndex(entry => entry.x >= x);
  if (next < 0) return corridor.at(-1);
  const start = corridor[next - 1];
  const end = corridor[next];
  const fraction = (x - start.x) / (end.x - start.x);
  return { minZ: start.minZ + (end.minZ - start.minZ) * fraction,
    maxZ: start.maxZ + (end.maxZ - start.maxZ) * fraction };
}

const stopStart = corridor.at(-2);
const stopEnd = corridor.at(-1);
const stop = Object.freeze({ minX: stopStart.x, maxX: stopEnd.x, minZ: stopEnd.minZ, maxZ: stopEnd.maxZ });

export const CRAWL_COURSE = Object.freeze({
  title: '慢爬挑战',
  description: '原厂车可先试 25% 油门：Q 调到 50% 档，按 Shift + W。慢速翻过泥脊，在停车袋内按空格停稳。',
  spawn: Object.freeze({ x: -1.65, y: 0.272, z: 1, yaw: 90 }),
  camera: Object.freeze({ position: [-0.15, 2.15, -3.7], target: [-0.05, 0.20, 0.95] }),
  corridor,
  gates: Object.freeze([[-0.75, '入口'], [-0.30, '第一泥脊'], [0.33, '第二泥脊'], [0.57, '入袋']].map(([x, label]) =>
    Object.freeze({ x, label, minY: 0.2, ...crawlLaneAt(x) }))),
  stop,
  ridges: Object.freeze([
    Object.freeze({ x: -0.30, z: 1.12, height: 0.024, halfLength: 0.14, halfWidth: 0.18 }),
    Object.freeze({ x: 0.25, z: 0.98, height: 0.035, halfLength: 0.11, halfWidth: 0.48 })
  ]),
  refinement: Object.freeze({ minX: -2.35, maxX: 2.05, minZ: 0.23, maxZ: 1.77, subdivisions: 6 })
});

function smoothStep(value) {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}

function roundedRidge(distance) {
  return Math.abs(distance) < 1 ? (Math.cos(distance * Math.PI) + 1) / 2 : 0;
}

export function crawlHeightAt(x, z, mudHeight) {
  const { refinement, corridor: stations, stop, ridges } = CRAWL_COURSE;
  if (x <= refinement.minX || x >= refinement.maxX || z <= refinement.minZ || z >= refinement.maxZ) return mudHeight;
  const start = stations[0].x;
  const onTrail = smoothStep((x - refinement.minX) / 0.42) *
    smoothStep((refinement.maxX - x) / (refinement.maxX - stop.maxX));
  const nearCenter = Math.abs(z - 1);
  const across = 1 - smoothStep((nearCenter - 0.47) / 0.26);
  const blend = onTrail * across;
  const grade = 0.20 + 0.018 * Math.max(0, Math.min(x, stop.minX) - start);
  let height = mudHeight + (grade - mudHeight) * blend;
  for (const ridge of ridges) {
    height += ridge.height * roundedRidge((x - ridge.x) / ridge.halfLength) *
      roundedRidge((z - ridge.z) / ridge.halfWidth);
  }
  return height;
}

// Replace coarse cells inside the refinement rectangle. Only the immediate
// neighbors need transition triangles to meet the finer shared edges.
export function appendCrawlTriangles(indices, nx, nz, bounds, addVertex) {
  const { minX, maxX, minZ, maxZ, subdivisions: sub } = CRAWL_COURSE.refinement;
  const colFor = x => (x - bounds.minX) * nx / (bounds.maxX - bounds.minX);
  const rowFor = z => (z - bounds.minZ) * nz / (bounds.maxZ - bounds.minZ);
  const firstCol = Math.floor(colFor(minX));
  const endCol = Math.ceil(colFor(maxX));
  const firstRow = Math.floor(rowFor(minZ));
  const endRow = Math.ceil(rowFor(maxZ));
  const isFine = (col, row) => col >= firstCol && col < endCol && row >= firstRow && row < endRow;
  const fineVertices = new Map();

  function vertex(col, row) {
    if (col % sub === 0 && row % sub === 0) return row / sub * (nx + 1) + col / sub;
    const key = row * (nx * sub + 1) + col;
    if (!fineVertices.has(key)) fineVertices.set(key, addVertex(col / sub, row / sub));
    return fineVertices.get(key);
  }

  function quad(col, row, span) {
    const a = vertex(col, row);
    const b = vertex(col, row + span);
    const c = vertex(col + span, row + span);
    const d = vertex(col + span, row);
    indices.push(a, b, c, a, c, d);
  }

  for (let row = 0; row < nz; row++) {
    for (let col = 0; col < nx; col++) {
      const x = col * sub;
      const z = row * sub;
      if (isFine(col, row)) {
        for (let dz = 0; dz < sub; dz++) {
          for (let dx = 0; dx < sub; dx++) quad(x + dx, z + dz, 1);
        }
        continue;
      }
      const splitEdges = [isFine(col - 1, row), isFine(col, row + 1), isFine(col + 1, row), isFine(col, row - 1)];
      if (!splitEdges.includes(true)) {
        quad(x, z, sub);
        continue;
      }
      const rim = [];
      const corners = [[x, z], [x, z + sub], [x + sub, z + sub], [x + sub, z]];
      for (let edge = 0; edge < corners.length; edge++) {
        const [fromX, fromZ] = corners[edge];
        const [toX, toZ] = corners[(edge + 1) % corners.length];
        const segments = splitEdges[edge] ? sub : 1;
        for (let segment = 0; segment < segments; segment++) {
          rim.push(vertex(fromX + (toX - fromX) * segment / segments, fromZ + (toZ - fromZ) * segment / segments));
        }
      }
      const center = vertex(x + sub / 2, z + sub / 2);
      for (let edge = 0; edge < rim.length; edge++) indices.push(center, rim[edge], rim[(edge + 1) % rim.length]);
    }
  }
}
