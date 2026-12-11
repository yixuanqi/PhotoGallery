import { appendTerrainAppearance, buildOffroadLandscape, landscapeFinish } from './offroad-landscape.js';

const bounds = Object.freeze({ minX: -8.3, maxX: 8.3, minZ: -6.25, maxZ: 7.75 });
const spawn = Object.freeze({ x: -5.5, z: 1, yaw: 90 });

function checkpoints(entries, halfWidth) {
  return Object.freeze(entries.map(([x, minY, label]) => Object.freeze({
    x, minY, label, minZ: spawn.z - halfWidth, maxZ: spawn.z + halfWidth
  })));
}

export const OFFROAD_MAPS = Object.freeze({
  sand: Object.freeze({
    id: 'sand', title: '黄沙山脊', description: '松沙削弱抓地。沿桩门过坡脚、持续上坡，再驶过山脊终点。',
    spawn, riseM: 0.81, camera: Object.freeze({ position: [1.6, 3.05, -13.7], target: [1.6, 0.50, 1.26] }),
    sky: [0.74, 0.81, 0.85],
    checkpoints: checkpoints([[-3.7, 0.025, '坡脚'], [-0.6, 0.34, '坡中'],
      [2.0, 0.76, '山脊'], [5.8, 0.78, '终点']], 0.74)
  }),
  mud: Object.freeze({
    id: 'mud', title: '溪谷泥径', description: '越过泥坎和低槽，驶过最后一门后，在坡顶方框内刹停。',
    spawn, riseM: 0.85, camera: Object.freeze({ position: [1.6, 3.13, -13.7], target: [1.6, 0.50, 1.26] }),
    sky: [0.59, 0.69, 0.72],
    checkpoints: checkpoints([[-3.75, 0.01, '泥径入口'], [-1.12, 0.22, '第一道泥坎'],
      [2.9, 0.60, '上岸坡'], [5.6, 0.80, '停车区']], 0.77),
    summitStop: Object.freeze({ maxX: 7.45 })
  })
});

// Sandbox tuning for Bullet's impulse limit and full-car rolling resistance; no real terrain calibration.
const sandApproach = Object.freeze({ id: 'sand', label: '压实砂', tireFrictionSlip: 0.68, rollingResistanceN: 0.45 });
const sandRidge = Object.freeze({ id: 'sand', label: '坡面松沙', tireFrictionSlip: 0.58, rollingResistanceN: 0.64 });
const sandShoulder = Object.freeze({ id: 'sand', label: '松沙坡肩', tireFrictionSlip: 0.43, rollingResistanceN: 0.74 });
const mudLane = Object.freeze({ id: 'mud', label: '泥径轮道', tireFrictionSlip: 0.62, rollingResistanceN: 1.05 });
const mudShoulder = Object.freeze({ id: 'mud', label: '湿泥坡肩', tireFrictionSlip: 0.46, rollingResistanceN: 1.20 });

const profiles = {
  sand: [[-8.3, 0], [-3.7, 0], [2.12, 0.81], [6.17, 0.81], [8.3, 0.63]],
  mud: [[-8.3, 0], [-4.0, 0], [-1.1, 0.26], [0.10, 0.15], [4.65, 0.85], [8.3, 0.85]]
};

function ease(t) {
  const clamped = Math.min(1, Math.max(0, t));
  return clamped * clamped * (3 - 2 * clamped);
}

function heightAt(id, x, z) {
  const profile = profiles[id];
  const end = profile.findIndex(([mark], index) => index > 0 && x <= mark);
  const [x0, y0] = profile[end > 0 ? end - 1 : profile.length - 2];
  const [x1, y1] = profile[end > 0 ? end : profile.length - 1];
  const ridge = y0 + (y1 - y0) * ease((x - x0) / (x1 - x0));
  const side = Math.abs(z - spawn.z);
  const shoulder = ease((side - 0.86) / 2.65);
  if (id === 'sand') {
    const dunes = 0.30 + 0.24 * Math.sin(x * 0.65 + z * 0.57) + 0.12 * Math.cos(x * 1.3 - z * 0.88);
    return ridge + shoulder * (dunes - ridge);
  }
  const wetBank = 0.13 + 0.145 * Math.sin(x * 0.74 + z * 0.61) + 0.07 * Math.cos(x * 1.57 - z);
  const ruts = 0.043 * Math.exp(-((side - 0.61) ** 2) / 0.029) * ease((x + 3.6) / 1.2) * (1 - ease((x - 3.4) / 1.45));
  return ridge + shoulder * (wetBank - ridge) - ruts;
}

function material(pc, color) {
  const value = new pc.StandardMaterial();
  value.diffuse = new pc.Color().fromString(color);
  value.gloss = 0.045;
  value.update();
  return value;
}

function paintedTexture(pc, app, name, width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'));
  const texture = new pc.Texture(app.graphicsDevice, { name, mipmaps: true, anisotropy: 8,
    addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE });
  texture.setSource(canvas);
  return texture;
}

function buildGround(pc, app, parent, id, collisions) {
  const positions = [];
  const indices = [];
  const uv = [];
  const colors = [];
  const nx = 74;
  const nz = 62;
  for (let row = 0; row <= nz; row++) {
    const v = row / nz;
    const z = bounds.minZ + v * (bounds.maxZ - bounds.minZ);
    for (let col = 0; col <= nx; col++) {
      const u = col / nx;
      const x = bounds.minX + u * (bounds.maxX - bounds.minX);
      const y = heightAt(id, x, z);
      positions.push(x, y, z);
      appendTerrainAppearance(colors, uv, id, x, y, z);
      if (row === nz || col === nx) continue;
      const a = row * (nx + 1) + col;
      const b = a + nx + 1;
      indices.push(a, b, b + 1, a, b + 1, a + 1);
    }
  }
  const normals = pc.calculateNormals(positions, indices);
  const finish = landscapeFinish(pc, app, id);
  const mesh = new pc.Mesh(app.graphicsDevice);
  mesh.setPositions(positions);
  mesh.setNormals(normals);
  mesh.setUvs(0, uv);
  mesh.setColors32(new Uint8Array(colors));
  mesh.setIndices(indices);
  mesh.update(pc.PRIMITIVE_TRIANGLES);
  const ground = new pc.Entity(`${id} driveable terrain`, app);
  ground.addComponent('render', { meshInstances: [new pc.MeshInstance(mesh, finish)], castShadows: false });
  parent.addChild(ground);
  if (collisions) {
    ground.addComponent('collision', { type: 'mesh', render: { meshes: [mesh] } });
    ground.addComponent('rigidbody', { type: pc.BODYTYPE_STATIC, friction: 0.86, restitution: 0.02 });
  }
  buildOffroadLandscape(pc, app, parent, id, bounds, { nx, nz, positions, normals }, finish);
}

function primitive(pc, app, parent, name, shape, position, scale, finish) {
  const item = new pc.Entity(name, app);
  item.setPosition(...position);
  item.setLocalScale(...scale);
  item.addComponent('render', { type: shape, material: finish });
  parent.addChild(item);
  return item;
}

function addBoundary(pc, app, parent, name, position, size) {
  const item = new pc.Entity(name, app);
  item.setPosition(...position);
  parent.addChild(item);
  item.addComponent('collision', { type: 'box', halfExtents: new pc.Vec3(...size.map(axis => axis / 2)) });
  item.addComponent('rigidbody', { type: pc.BODYTYPE_STATIC, friction: 0.62, restitution: 0.02 });
}

function addCourseMarkers(pc, app, parent, map, collisions) {
  const sand = map.id === 'sand';
  const timber = material(pc, sand ? '#563b27' : '#523e2d');
  const cloth = material(pc, sand ? '#fdcb72' : '#c8d59f');
  const finish = material(pc, '#f0f0cf');
  const gates = [{ x: map.spawn.x + 0.4, minZ: 0.26, maxZ: 1.74, label: '出发' }, ...map.checkpoints];
  for (const [index, gate] of gates.entries()) {
    const leftEdge = gate.minZ - 0.16;
    const rightEdge = gate.maxZ + 0.16;
    const goal = index === gates.length - 1;
    for (const edge of [leftEdge, rightEdge]) {
      const y = heightAt(map.id, gate.x, edge);
      primitive(pc, app, parent, 'Trail marker post', 'box', [gate.x, y + 0.23, edge], [0.065, 0.46, 0.065], timber);
      primitive(pc, app, parent, 'Trail marker color', 'box', [gate.x, y + 0.35, edge], [0.084, 0.16, 0.087], goal ? finish : cloth);
    }
    const signY = heightAt(map.id, gate.x, leftEdge) + 0.51;
    const board = primitive(pc, app, parent, `Trail sign ${gate.label}`, 'box', [gate.x, signY, leftEdge - 0.02],
      [0.57, 0.205, 0.035], timber);
    board.render.castShadows = false;
    const sign = material(pc, '#ffffff');
    sign.diffuseMap = paintedTexture(pc, app, `Gate label ${gate.label}`, 256, 96, ctx => {
      ctx.fillStyle = goal ? '#e5e6c7' : sand ? '#f4c36c' : '#bac896';
      ctx.fillRect(0, 0, 256, 96);
      ctx.fillStyle = '#352b21';
      ctx.font = 'bold 46px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(gate.label, 128, 52);
    });
    sign.update();
    const plaque = primitive(pc, app, parent, 'Trail sign face', 'plane', [gate.x, signY, leftEdge - 0.039],
      [0.53, 1, 0.185], sign);
    plaque.setEulerAngles(-90, 0, 0);
    plaque.rotateLocal(0, 180, 0);
  }
  if (map.summitStop) {
    const { x: start, minZ, maxZ } = map.checkpoints.at(-1);
    const end = map.summitStop.maxX;
    const paint = material(pc, '#f1e3ac');
    const lineWidth = 0.048;
    function summitLine(x, z, width, depth) {
      const y = heightAt(map.id, x, z);
      const line = primitive(pc, app, parent, 'Summit parking line', 'box', [x, y + 0.001, z],
        [width, 0.002, depth], paint);
      line.render.castShadows = false;
    }
    for (const z of [minZ, maxZ]) summitLine((start + end) / 2, z, end - start + lineWidth, lineWidth);
    for (const x of [start, end]) summitLine(x, (minZ + maxZ) / 2, lineWidth, maxZ - minZ - lineWidth);
  }
  if (collisions) {
    for (const [x, z, w, d] of [[bounds.minX, 0.75, 0.19, 14], [bounds.maxX, 0.75, 0.19, 14],
      [0, bounds.minZ, 16.6, 0.19], [0, bounds.maxZ, 16.6, 0.19]]) {
      addBoundary(pc, app, parent, 'Offroad boundary collider', [x, 0.62, z], [w, 1.8, d]);
    }
  }
  for (const z of [bounds.minZ + 0.13, bounds.maxZ - 0.13]) {
    for (let x = -7.8; x < 8; x += 0.75) {
      const y = heightAt(map.id, x, z);
      primitive(pc, app, parent, 'Boundary stake', 'box', [x, y + 0.17, z], [0.052, 0.34, 0.058], timber);
      primitive(pc, app, parent, 'Boundary stake cap', 'box', [x, y + 0.31, z], [0.075, 0.087, 0.075], cloth);
    }
  }
}

export function createOffroadMaps(pc, app, parent, { collisions = true } = {}) {
  const groups = new Map();
  let active = null;
  return {
    setActive(id) {
      if (id === active) return;
      if (id !== null && !Object.hasOwn(OFFROAD_MAPS, id)) throw new RangeError(`Unknown off-road map ${id}`);
      if (active) groups.get(active).enabled = false;
      if (id && !groups.has(id)) {
        const group = new pc.Entity(`${OFFROAD_MAPS[id].title}场地`, app);
        group.enabled = false;
        parent.addChild(group);
        buildGround(pc, app, group, id, collisions);
        addCourseMarkers(pc, app, group, OFFROAD_MAPS[id], collisions);
        groups.set(id, group);
      }
      if (id) groups.get(id).enabled = true;
      active = id;
    },
    surfaceAt(x, z) {
      const outsideLane = Math.abs(z - spawn.z) > 0.83;
      if (active === 'sand') return outsideLane ? sandShoulder : x < -3.4 ? sandApproach : sandRidge;
      if (active === 'mud') return outsideLane || (x > -0.9 && x < 0.3 && Math.abs(z - spawn.z) > 0.42)
        ? mudShoulder : mudLane;
      return null;
    }
  };
}
