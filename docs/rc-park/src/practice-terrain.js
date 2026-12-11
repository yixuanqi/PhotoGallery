import { FIELD } from './course.js';

const surfaces = Object.freeze({
  hardstand: Object.freeze({ id: 'hardstand', label: '硬地' }),
  // Bullet impulse limits for the practice scenarios. Real surface calibration remains unmeasured.
  sand: Object.freeze({ id: 'sand', label: '松沙', tireFrictionSlip: 0.30 }),
  wet: Object.freeze({ id: 'wet', label: '湿滑路面', tireFrictionSlip: 0.52 }),
});

const sand = { minX: -4.35, maxX: -1.35, minZ: 0.30, maxZ: 1.70 };
const wet = { minX: -4.35, maxX: -1.35, minZ: -3.55, maxZ: -2.39 };
const rollers = { minX: -4.20, maxX: -1.45, minZ: -1.68, maxZ: -0.52 };
const hill = [
  [-4.20, 0], [-4.05, 0.012], [-3.85, 0.039], [-3.63, 0.077], [-3.40, 0.108], [-3.19, 0.12],
  [-2.54, 0.12], [-2.33, 0.108], [-2.10, 0.077], [-1.88, 0.039], [-1.68, 0.012], [-1.53, 0],
];

function contains(area, x, z) {
  return x >= area.minX && x <= area.maxX && z >= area.minZ && z <= area.maxZ;
}

function material(pc, color) {
  const finish = new pc.StandardMaterial();
  finish.diffuse = new pc.Color().fromString(color);
  finish.gloss = 0.03;
  finish.update();
  return finish;
}

function texturedSurface(pc, app, color, details, seed) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const draw = canvas.getContext('2d');
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  draw.fillStyle = color;
  draw.fillRect(0, 0, canvas.width, canvas.height);
  draw.globalAlpha = 0.26;
  for (let index = 0; index < 1100; index++) {
    draw.fillStyle = details[index % details.length];
    draw.fillRect(random() * canvas.width, random() * canvas.height, 1 + random() * 5, 1 + random() * 2);
  }
  const texture = new pc.Texture(app.graphicsDevice, { mipmaps: true, anisotropy: 4 });
  texture.setSource(canvas);
  const finish = material(pc, '#ffffff');
  finish.diffuseMap = texture;
  finish.update();
  return finish;
}

function buildGroundTiles(pc, app, group, concrete) {
  const paint = [
    { name: 'Practice sand', bounds: sand, finish: texturedSurface(pc, app, '#cda873', ['#e4c595', '#af8a57'], 64) },
    { name: 'Practice wet pavement', bounds: wet, finish: texturedSurface(pc, app, '#718a87', ['#8fa9a6', '#5a7372'], 49) },
    { name: 'Practice rollers', bounds: rollers, finish: texturedSurface(pc, app, '#887965', ['#baaa8f', '#716455'], 30) },
  ];
  const background = { name: 'Hardstand', bounds: FIELD, finish: concrete };
  const layers = [background, ...paint];
  const edges = axis => [...new Set(layers.flatMap(({ bounds }) => [bounds[`min${axis}`], bounds[`max${axis}`]]))]
    .sort((a, b) => a - b);
  const xs = edges('X');
  const zs = edges('Z');
  for (const layer of layers) layer.cells = [];

  // Use matching vertices along all tile edges. Every floor point is covered by one material at y=0,
  // leaving the field collider and the contact shadow projection at their original heights.
  for (let i = 1; i < xs.length; i++) for (let j = 1; j < zs.length; j++) {
    const x0 = xs[i - 1], x1 = xs[i], z0 = zs[j - 1], z1 = zs[j];
    const layer = paint.find(({ bounds }) => contains(bounds, (x0 + x1) / 2, (z0 + z1) / 2)) ?? background;
    layer.cells.push([[x0, z0], [x0, z1], [x1, z1], [x1, z0]]);
  }

  for (const layer of layers) {
    const { name, bounds, finish, cells } = layer;
    const positions = [], normals = [], uv = [], indices = [];
    for (const cell of cells) {
      const first = positions.length / 3;
      for (const [x, z] of cell) {
        positions.push(x, 0, z);
        normals.push(0, 1, 0);
        uv.push((x - bounds.minX) / (bounds.maxX - bounds.minX), (z - bounds.minZ) / (bounds.maxZ - bounds.minZ));
      }
      indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
    const mesh = new pc.Mesh(app.graphicsDevice);
    mesh.setPositions(positions);
    mesh.setNormals(normals);
    mesh.setUvs(0, uv);
    mesh.setIndices(indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);

    const ground = new pc.Entity(name, app);
    ground.addComponent('render', { meshInstances: [new pc.MeshInstance(mesh, finish)], castShadows: false });
    group.addChild(ground);
    layer.entity = ground;
  }
  return paint.map(({ bounds, entity }) => ({ bounds, entity }));
}

function addProfile(pc, app, parent, name, profile, minZ, maxZ, finish, collisions) {
  const positions = [];
  const indices = [];
  function quad(a, b, c, d) {
    const index = positions.length / 3;
    positions.push(...a, ...b, ...c, ...d);
    indices.push(index, index + 1, index + 2, index, index + 2, index + 3);
  }

  for (let segment = 1; segment < profile.length; segment++) {
    const [x0, y0] = profile[segment - 1];
    const [x1, y1] = profile[segment];
    quad([x0, y0, minZ], [x0, y0, maxZ], [x1, y1, maxZ], [x1, y1, minZ]);
    quad([x0, 0, minZ], [x0, y0, minZ], [x1, y1, minZ], [x1, 0, minZ]);
    quad([x1, 0, maxZ], [x1, y1, maxZ], [x0, y0, maxZ], [x0, 0, maxZ]);
  }
  const mesh = new pc.Mesh(app.graphicsDevice);
  mesh.setPositions(positions);
  mesh.setNormals(pc.calculateNormals(positions, indices));
  mesh.setIndices(indices);
  mesh.update(pc.PRIMITIVE_TRIANGLES);

  const obstacle = new pc.Entity(name, app);
  obstacle.addComponent('render', { meshInstances: [new pc.MeshInstance(mesh, finish)] });
  parent.addChild(obstacle);
  if (collisions) {
    obstacle.addComponent('collision', { type: 'mesh', render: { meshes: [mesh] } });
    obstacle.addComponent('rigidbody', { type: pc.BODYTYPE_STATIC, friction: 0.86, restitution: 0.02 });
  }
}

function buildPracticeTerrain(pc, app, parent, collisions, concrete) {
  const group = new pc.Entity('Sandbox practice terrain', app);
  parent.addChild(group);
  const paving = buildGroundTiles(pc, app, group, concrete);
  addProfile(pc, app, group, 'Practice hill', hill, 2.44, 3.66, material(pc, '#b38a62'), collisions);

  const finish = material(pc, '#a49172');
  const hump = (center, height) => [
    [center - 0.23, 0], [center - 0.15, height * 0.26], [center - 0.055, height * 0.90],
    [center + 0.055, height], [center + 0.15, height * 0.32], [center + 0.23, 0],
  ];
  const tracks = [
    { z: -0.955, locations: [-3.80, -2.91, -2.00], heights: [0.044, 0.033, 0.046] },
    { z: -1.245, locations: [-3.45, -2.50, -1.72], heights: [0.036, 0.046, 0.034] },
  ];
  for (const track of tracks) {
    track.locations.forEach((x, index) => {
      addProfile(pc, app, group, 'Staggered wheel hump', hump(x, track.heights[index]),
        track.z - 0.106, track.z + 0.106, finish, collisions);
    });
  }
  return { group, paving };
}

export function createPracticeTerrain(pc, app, parent, { collisions = true } = {}) {
  const hardstand = parent.findByName('Hardstand');
  let practice;
  let active = false;
  return {
    setActive(enabled) {
      if (enabled && !practice) practice = buildPracticeTerrain(pc, app, parent, collisions, hardstand.render.meshInstances[0].material);
      if (practice) practice.group.enabled = enabled;
      hardstand.enabled = !enabled;
      active = enabled;
    },
    findPavingAt(x, z) {
      const painted = active ? practice.paving.find(({ bounds }) => contains(bounds, x, z)) : null;
      return painted?.entity ?? null;
    },
    gripAt(x, z) {
      if (!active) return null;
      if (contains(sand, x, z)) return surfaces.sand;
      if (contains(wet, x, z)) return surfaces.wet;
      return surfaces.hardstand;
    },
  };
}
