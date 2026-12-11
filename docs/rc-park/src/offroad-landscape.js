const ringDistances = [0, 0.23, 0.46, 0.72, 1.02, 1.35, 1.73, 2.15, 2.62, 3.12, 3.64, 4.2, 4.83,
  5.55, 6.36, 7.3, 8.4, 9.65, 11.1, 12.8, 14.8, 17.2, 20.0, 23.5, 27.8, 33.2, 40.0, 49.0, 61.0, 78.0, 104, 144];

const blend = (a, b, amount) => a.map((channel, index) => channel + (b[index] - channel) * amount);
const smooth = value => {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
};
const bell = value => Math.exp(-(value ** 2));
const creekCenter = x => 11.84 + 1.58 * Math.sin(x * 0.25 - 0.5) + 0.32 * Math.sin(x * 0.62);
const creekWidth = x => 1.1 + 0.31 * Math.cos(x * 0.32 + 0.7);
const waterY = 0.055;
const linearByte = value => Math.round(255 * ((value / 255) ** 2.2));

function seededRandom(state) {
  return () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function landscapeTint(id, x, y, z) {
  const laneSide = Math.abs(z - 1 - 0.07 * Math.sin(x * 0.65));
  const laneExtent = 1 - smooth((Math.abs(x) - 7.6) / 4.7);
  const lane = (1 - smooth((laneSide - 0.54) / 1.36)) * laneExtent;
  const tread = bell((laneSide - 0.53) / 0.16) * laneExtent;
  const mottling = 0.5 + 0.29 * Math.sin(x * 0.91 - z * 0.64) * Math.cos(z * 1.1 + x * 0.38) +
    0.18 * Math.cos(x * 1.94 + z) * Math.sin(z * 1.8);
  if (id === 'sand') {
    const ripple = 0.5 + 0.5 * Math.sin(x * 0.63 + z * 1.1 + Math.sin(x * 0.14) * 2.2);
    const dune = blend([165, 115, 75], [215, 169, 113], smooth(y * 0.48 + ripple * 0.45 + mottling * 0.35));
    const packedSand = blend([149, 99, 61], [191, 139, 88], 0.28 + mottling * 0.52);
    return blend(blend(dune, packedSand, lane * 0.64), [124, 84, 53], tread * 0.14);
  }
  const riverDistance = Math.abs(z - creekCenter(x)) / creekWidth(x);
  const verge = blend([70, 79, 55], [102, 114, 74], mottling);
  const bank = blend([113, 91, 65], [64, 89, 73], smooth((1.45 - riverDistance) / 0.72));
  const shoulder = blend(verge, bank, 1 - smooth((riverDistance - 1.06) / 0.78));
  const damp = bell((z + 3.1 + Math.sin(x * 0.58) * 0.8) / 1.15) * bell((x - 1.8) / 5.2);
  const grass = blend(shoulder, [68, 91, 79], damp * 0.43);
  const path = blend(grass, blend([87, 58, 41], [145, 103, 67], mottling), lane);
  return blend(path, [63, 45, 34], tread * 0.23);
}

function relief(id, x, z) {
  if (id === 'sand') {
    const ripples = 0.16 + 0.19 * Math.sin(x * 0.24 + z * 0.58) + 0.15 * Math.cos(z * 0.43 - x * 0.29);
    const crest = 1.4 * bell((z - 13.6 - 2.0 * Math.sin(x * 0.15)) / 4.2) * (0.78 + 0.22 * Math.sin(x * 0.35));
    const dunes = 3.25 * bell((z - 24.0 - 3.0 * Math.cos(x * 0.12)) / 5.3) * (0.74 + 0.26 * Math.cos(x * 0.21));
    const sides = 0.87 * bell((Math.abs(x) - 13.2 + 1.7 * Math.cos(z * 0.32)) / 4.6) * smooth((z + 8) / 10);
    return ripples + crest + dunes + sides;
  }
  const hills = 1.03 * bell((z - 18.6 + 2.4 * Math.cos(x * 0.21)) / 4.1) +
    2.18 * bell((z - 31.0 - 5.1 * Math.sin(x * 0.11)) / 8.5) +
    0.60 * bell((Math.abs(x) - 16 + 1.3 * Math.cos(z * 0.22)) / 5.2) * smooth((z + 7.5) / 6.8);
  const grade = 0.19 + hills + 0.12 * Math.sin(x * 0.42 + z * 0.77) * Math.cos(z * 0.42);
  const fromCreek = Math.abs(z - creekCenter(x)) / creekWidth(x);
  const channel = smooth((1.67 - fromCreek) / 0.87);
  return grade + (-0.22 - grade) * channel;
}

export function landscapeFinish(pc, app, id) {
  const random = seededRandom(9241);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const pen = canvas.getContext('2d');
  pen.fillStyle = '#f8f8f8';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < 2048; i++) {
    const opacity = 0.07 + random() * 0.12;
    pen.fillStyle = `rgba(99, 83, 67, ${opacity})`;
    pen.beginPath();
    pen.ellipse(random() * canvas.width, random() * canvas.height, 0.7 + random() * 2.3, 0.45 + random() * 1.1, -0.3, 0, Math.PI * 2);
    pen.fill();
  }
  const texture = new pc.Texture(app.graphicsDevice, { name: `${id} ground grain`, mipmaps: true, anisotropy: 8,
    addressU: pc.ADDRESS_REPEAT, addressV: pc.ADDRESS_REPEAT });
  texture.setSource(canvas);
  const finish = new pc.StandardMaterial();
  finish.diffuse.set(1, 1, 1);
  finish.diffuseVertexColor = true;
  finish.diffuseMap = texture;
  finish.gloss = 0.045;
  finish.update();
  return finish;
}

export function appendTerrainAppearance(colors, uv, id, x, y, z) {
  colors.push(...landscapeTint(id, x, y, z).map(linearByte), 255);
  uv.push(x / 2.14, z / 2.14);
}

function visualMesh(pc, app, parent, name, geometry, finish, castShadows = false) {
  const { positions, indices, normals, uv, colors } = geometry;
  const mesh = new pc.Mesh(app.graphicsDevice);
  mesh.setPositions(positions);
  mesh.setNormals(normals ?? pc.calculateNormals(positions, indices));
  mesh.setColors32(new Uint8Array(colors));
  if (uv) mesh.setUvs(0, uv);
  mesh.setIndices(indices);
  mesh.update(pc.PRIMITIVE_TRIANGLES);
  const node = new pc.Entity(name, app);
  node.addComponent('render', { meshInstances: [new pc.MeshInstance(mesh, finish, node)], castShadows });
  parent.addChild(node);
}

export function buildOffroadLandscape(pc, app, parent, id, bounds, field, finish) {
  const { nx, nz, positions: fieldPositions, normals: fieldNormals } = field;
  const stride = nx + 1;
  const perimeter = [];
  for (let row = 0; row <= nz; row++) perimeter.push(row * stride);
  for (let col = 1; col <= nx; col++) perimeter.push(nz * stride + col);
  for (let row = nz - 1; row >= 0; row--) perimeter.push(row * stride + nx);
  for (let col = nx - 1; col > 0; col--) perimeter.push(col);
  const positions = [];
  const uv = [];
  const indices = [];
  const colors = [];
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerZ = (bounds.minZ + bounds.maxZ) / 2;
  const width = (bounds.maxX - bounds.minX) / 2;
  const depth = (bounds.maxZ - bounds.minZ) / 2;
  for (const [ring, distance] of ringDistances.entries()) {
    for (const [index, edge] of perimeter.entries()) {
      const vertex = edge * 3;
      const [ex, ey, ez] = fieldPositions.slice(vertex, vertex + 3);
      const dx = (ex - centerX) * distance / width;
      const dz = (ez - centerZ) * distance / depth;
      const x = ex + dx;
      const z = ez + dz;
      const normalY = Math.max(0.25, fieldNormals[vertex + 1]);
      const edgeSlope = -(fieldNormals[vertex] * dx + fieldNormals[vertex + 2] * dz) / normalY;
      const bank = ey + edgeSlope * Math.exp(-distance / 1.15);
      const relaxed = smooth(distance / 3.8);
      const y = bank + (relief(id, x, z) - bank) * relaxed;
      positions.push(x, y, z);
      appendTerrainAppearance(colors, uv, id, x, y, z);
      if (ring === ringDistances.length - 1) continue;
      const next = (index + 1) % perimeter.length;
      const a = ring * perimeter.length + index;
      const d = ring * perimeter.length + next;
      indices.push(a, a + perimeter.length, d + perimeter.length, a, d + perimeter.length, d);
    }
  }
  const normals = pc.calculateNormals(positions, indices);
  perimeter.forEach((edge, index) => {
    for (let channel = 0; channel < 3; channel++) normals[index * 3 + channel] = fieldNormals[edge * 3 + channel];
  });
  visualMesh(pc, app, parent, `${id} landscape surround`, { positions, uv, indices, normals, colors }, finish);

  // Seat decoration on the same indexed triangles used for the displayed landscape.
  const meshHeight = (x, z) => {
    const rx = Math.abs(x - centerX) - width;
    const rz = Math.abs(z - centerZ) - depth;
    const distance = Math.max(rx, rz, 0);
    const end = ringDistances.findIndex(radius => radius >= distance);
    const first = x < centerX ? 0 : nz + nx;
    const onXSide = rx >= rz;
    const along = onXSide ? (z - centerZ) / (depth + distance) : (x - centerX) / (width + distance);
    const side = onXSide ? (x < centerX ? along : -along) : (z > centerZ ? along : -along);
    const offset = onXSide ? first : z > centerZ ? nz : 2 * nz + nx;
    const count = onXSide ? nz : nx;
    const t = Math.min(count, Math.max(0, (side + 1) * count * 0.5));
    const cell = Math.min(count - 1, Math.floor(t));
    const ring = Math.max(1, end);
    const corner = (r, col) => {
      const start = (r * perimeter.length + (offset + col) % perimeter.length) * 3;
      return positions.slice(start, start + 3);
    };
    const a = corner(ring - 1, cell);
    const b = corner(ring, cell);
    const c = corner(ring, cell + 1);
    const d = corner(ring - 1, cell + 1);
    const barycentric = (u, v) => {
      const bx = u[0] - a[0];
      const bz = u[2] - a[2];
      const cx = v[0] - a[0];
      const cz = v[2] - a[2];
      const dx = x - a[0];
      const dz = z - a[2];
      const determinant = bx * cz - bz * cx;
      const bWeight = (dx * cz - dz * cx) / determinant;
      const cWeight = (dz * bx - dx * bz) / determinant;
      return { bWeight, cWeight, y: a[1] + bWeight * (u[1] - a[1]) + cWeight * (v[1] - a[1]) };
    };
    const firstTriangle = barycentric(b, c);
    return firstTriangle.bWeight >= 0 && firstTriangle.cWeight >= 0 ? firstTriangle.y : barycentric(c, d).y;
  };
  buildBorderDetail(pc, app, parent, id, bounds, meshHeight);
  if (id === 'mud') buildCreek(pc, app, parent);
}

function triangle(geometry, a, b, c, rgb) {
  const at = geometry.positions.length / 3;
  geometry.positions.push(...a, ...b, ...c);
  geometry.indices.push(at, at + 1, at + 2);
  const pigment = rgb.map(linearByte);
  for (let count = 0; count < 3; count++) geometry.colors.push(...pigment, 255);
}

function angularClump(geometry, random, x, y, z, width, height, depth, rgb, sides = 7) {
  const turn = random() * Math.PI * 2;
  const bands = [-0.55, 0.08, 0.53].map((level, rank) => Array.from({ length: sides }, (_, index) => {
    const angle = turn + (index + rank * 0.21) * Math.PI * 2 / sides;
    const bump = (rank === 1 ? 1 : 0.66) * (0.80 + random() * 0.28);
    return [x + width * Math.cos(angle) * bump, y + height * (level + random() * 0.13), z + depth * Math.sin(angle) * bump];
  }));
  const bright = () => rgb.map(channel => Math.round(Math.min(255, channel * (0.89 + random() * 0.15))));
  for (let side = 0; side < sides; side++) {
    const next = (side + 1) % sides;
    triangle(geometry, bands[0][side], bands[0][next], [x, y - height * 0.64, z], bright());
    for (let row = 0; row < bands.length - 1; row++) {
      const tint = bright();
      triangle(geometry, bands[row][side], bands[row + 1][side], bands[row + 1][next], tint);
      triangle(geometry, bands[row][side], bands[row + 1][next], bands[row][next], tint);
    }
    triangle(geometry, bands.at(-1)[side], [x + width * 0.18, y + height * 0.81, z], bands.at(-1)[next], bright());
  }
}

function buildBorderDetail(pc, app, parent, id, bounds, terrainY) {
  const random = seededRandom(id === 'sand' ? 101 : 895);
  const spread = (low, high) => low + random() * (high - low);
  const onField = (x, z) => x >= bounds.minX && x <= bounds.maxX && z >= bounds.minZ && z <= bounds.maxZ;
  const pieces = { positions: [], indices: [], colors: [] };
  const greens = [[97, 116, 62], [117, 130, 78], [79, 98, 55], [133, 134, 75]];
  const grey = [[119, 112, 94], [142, 136, 116], [88, 93, 81]];
  const clay = [[154, 110, 74], [177, 132, 91], [119, 88, 63]];
  const sand = id === 'sand';
  const stonePockets = sand ? [[-8.8, 4.7], [-6.8, 9.1], [5.4, 8.6], [9.5, -1.6], [12.2, 9.4], [-13.5, 14], [-4.9, 19.7], [9.3, 23.1], [-6.7, -7.4], [4.7, -8.6]]
    : [[-9.1, 0.5], [10.8, 3.8], [-6.1, -7.2], [4.9, -7.8], [-7.0, 9.7], [3.1, 11.7], [-11, 14], [8.83, 10.0], [14.0, 9.2]];
  for (const [pocket, [cx, cz]] of stonePockets.entries()) {
    for (let index = 0; index < 7; index++) {
      const x = cx + spread(-1.55, 1.55);
      const z = cz + spread(-0.85, 0.85);
      if (onField(x, z)) continue;
      const size = index === 0 ? spread(0.42, 0.92) : spread(0.11, 0.44);
      const color = (sand ? clay : grey)[(pocket + index) % 3];
      angularClump(pieces, random, x, terrainY(x, z) + size * 0.14, z, size, size * spread(0.5, 0.85), size * spread(0.61, 1.15), color);
    }
  }

  if (!sand) {
    const groves = [[-14, 13, 5], [-7.0, 16.8, 6], [1.6, 15.2, 4], [8.2, 17.8, 6], [14.2, 13.0, 5], [-20.7, 1.6, 4], [18.0, 4.2, 4], [-15.8, -10.8, 5], [15.1, -11.5, 4], [0.0, 25, 7]];
    for (const [cx, cz, count] of groves) {
      for (let index = 0; index < count; index++) {
        const angle = index * 2.39996 + spread(-0.2, 0.2);
        const reach = Math.sqrt(index) * spread(1.05, 1.65);
        const x = cx + Math.cos(angle) * reach;
        const z = cz + Math.sin(angle) * reach;
        if (onField(x, z)) continue;
        const ground = terrainY(x, z);
        if (ground <= waterY) continue;
        const height = spread(1.25, 3.5);
        const trunk = height * 0.13;
        const lean = spread(-0.30, 0.30) * height;
        // A narrow trunk and separated angular foliage from alternating palettes.
        angularClump(pieces, random, x, ground + height * 0.41, z, trunk * 0.45, height * 0.78, trunk * 0.5, [87, 65, 47], 5);
        for (let crown = 0; crown < 3; crown++) {
          const wide = height * spread(0.29, 0.45);
          angularClump(pieces, random, x + lean * (crown - 1), ground + height * (0.82 + crown * 0.12), z + spread(-0.32, 0.32),
            wide, wide * spread(0.97, 1.23), wide * spread(0.9, 1.2), greens[(index + crown) % greens.length], 6);
        }
      }
    }
  }

  const grassPockets = sand ? [[-9.0, -2.3], [8.9, -3.2], [2.2, 9.0], [-4.1, 8.7], [4.0, -7.16], [-8.8, 3.8]]
    : [[-8.9, -3.4], [9.8, -1.8], [-7.4, -8.35], [4.6, -7.35], [-4.6, 8.75], [3.0, 8.55],
      [-11.8, 10.2], [-5.8, 10.15], [2.3, 10.2], [8.3, 12.3], [13.5, 10.85], [0.7, 14.8], [-6.6, 13.3]];
  for (const [cx, cz] of grassPockets) {
    for (let bunch = 0; bunch < 14; bunch++) {
      const x = cx + spread(-1.35, 1.35);
      const z = cz + spread(-0.52, 0.52);
      if (onField(x, z)) continue;
      const y = terrainY(x, z);
      if (y < waterY) continue;
      const length = sand ? spread(0.08, 0.26) : spread(0.13, 0.48);
      for (let blade = 0; blade < 6; blade++) {
        const angle = blade * Math.PI * 2 / 6 + random() * 0.3;
        const width = spread(0.015, 0.045);
        const base = [x + Math.cos(angle) * 0.05, y - 0.018, z + Math.sin(angle) * 0.05];
        const side = [base[0] + width * Math.sin(angle), base[1], base[2] - width * Math.cos(angle)];
        const tip = [base[0] + Math.cos(angle) * length * 0.46, y + length * spread(0.62, 1), base[2] + Math.sin(angle) * length * 0.46];
        triangle(pieces, base, tip, side, sand ? [154, 132, 71] : greens[blade % greens.length]);
      }
    }
  }

  const finish = new pc.StandardMaterial();
  finish.diffuse.set(1, 1, 1);
  finish.diffuseVertexColor = true;
  finish.gloss = 0.02;
  finish.cull = pc.CULLFACE_NONE;
  finish.update();
  visualMesh(pc, app, parent, sand ? 'Sand rim rocks and grasses' : 'Creekside grove, reeds and stones', pieces, finish, true);
}

function buildCreek(pc, app, parent) {
  const positions = [];
  const indices = [];
  const colors = [];
  const strips = 6;
  for (let row = 0; row <= 216; row++) {
    const x = (row - 108) * 0.63;
    for (let strip = 0; strip <= strips; strip++) {
      const across = strip / strips * 2 - 1;
      const z = creekCenter(x) + across * creekWidth(x) * (1.26 + 0.055 * Math.sin(x * 1.52 + across));
      positions.push(x, waterY, z);
      const edge = Math.abs(across);
      const reflectance = 0.5 + 0.27 * Math.cos(x * 0.97 + across * 4.1) + 0.17 * Math.sin(x * 3.5 - across * 2.6);
      colors.push(...blend([57, 88, 94], [125, 150, 135], smooth(reflectance * 0.62 + edge * 0.53)).map(linearByte), 255);
      if (row === 216 || strip === strips) continue;
      const i = row * (strips + 1) + strip;
      const next = i + strips + 1;
      indices.push(i, i + 1, next + 1, i, next + 1, next);
    }
  }
  const finish = new pc.StandardMaterial();
  finish.diffuse.set(1, 1, 1);
  finish.diffuseVertexColor = true;
  finish.gloss = 0.38;
  finish.update();
  visualMesh(pc, app, parent, 'mud creek water', { positions, indices, colors }, finish);
}
