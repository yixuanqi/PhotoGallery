export function parkRandom(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}

const lane = new Map([
  ['border', { width: 1.45, points: [[-40, 14], [-25, 10.8], [-15.8, 10.5], [-8.9, 8.96],
    [-3.7, 9.01], [3.7, 9.03], [9, 9.02], [15.2, 10.5], [20.7, 16], [33, 22], [45, 24]] }],
  ['meadow', { width: 0.9, points: [[-18.8, 10.6], [-18.3, 16], [-12.4, 19.6], [-3.2, 18.4],
    [3.8, 17.3], [11.1, 19.6], [16, 16.6], [17.25, 12.2]] }],
  ['approach', { width: 0.95, points: [[-23.8, -18], [-17.9, -9], [-15.8, -2.3], [-15.4, 4],
    [-15.7, 8.7], [-15.8, 10.5]] }],
]);

const textureSpan = 80;
const textureHalf = textureSpan / 2;
const meadowExtent = 88;
const meshStep = 2;

function worldToPaint([x, z]) { return [x + textureHalf, textureHalf - z]; }

function traceTrail(ctx, points) {
  const route = points.map(worldToPaint);
  ctx.beginPath();
  ctx.moveTo(...route[0]);
  for (let index = 1; index < route.length - 1; index++) {
    const [x, y] = route[index];
    const [nextX, nextY] = route[index + 1];
    ctx.quadraticCurveTo(x, y, (x + nextX) / 2, (y + nextY) / 2);
  }
  ctx.lineTo(...route.at(-1));
}

function stain(ctx, x, y, rx, ry, color, alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const falloff = ctx.createRadialGradient(0, 0, 0.15, 0, 0, 1);
  falloff.addColorStop(0, color);
  falloff.addColorStop(1, `${color}00`);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = falloff;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function drawMeadow(pc, app) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  ctx.scale(canvas.width / textureSpan, canvas.height / textureSpan);
  ctx.fillStyle = '#788654';
  ctx.fillRect(0, 0, textureSpan, textureSpan);
  const random = parkRandom(5713);
  const greens = ['#a2a367', '#63774e', '#889662', '#566a47', '#87995f'];
  for (let index = 0; index < 155; index++) {
    stain(ctx, random() * textureSpan, random() * textureSpan,
      1.9 + random() * 5.8, 1.1 + random() * 4.0, greens[index % greens.length], 0.17 + random() * 0.25);
  }
  for (const [x, z, rx, rz] of [[-11.8, 5.2, 3.45, 3.1], [-10.8, 13.3, 4.8, 2.9],
    [11.5, 13.7, 4.8, 2.9], [13.1, 2.4, 4.5, 4.6], [-7.9, -9.3, 4.6, 2.8], [8.8, -9.8, 5.8, 3.0]]) {
    const [px, py] = worldToPaint([x, z]);
    stain(ctx, px, py, rx, rz, '#576846', 0.62);
  }
  for (const [x, z, spread] of [[-12, 5.1, 2.6], [-10.2, 12.7, 3.6], [11.9, 12.3, 4.4], [13.7, 3.3, 3.2],
    [-8.4, -10.5, 3.4], [8.8, -9.6, 4.5]]) {
    const [px, py] = worldToPaint([x, z]);
    for (let index = 0; index < 82; index++) {
      const size = 0.035 + random() * 0.11;
      const angle = random() * Math.PI * 2;
      const distance = spread * Math.sqrt(random());
      ctx.fillStyle = greens[index % greens.length];
      ctx.globalAlpha = 0.32 + random() * 0.14;
      ctx.beginPath();
      ctx.ellipse(px + Math.cos(angle) * distance, py + Math.sin(angle) * distance * 0.79,
        size * 2.0, size, angle, 0, 2 * Math.PI);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [name, { width, points }] of lane) {
    traceTrail(ctx, points);
    ctx.strokeStyle = '#7f8254';
    ctx.lineWidth = width + 0.36;
    ctx.stroke();
    ctx.strokeStyle = name === 'border' ? '#b5a785' : '#9f966f';
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = '#d9c59b';
    ctx.lineWidth = width * 0.72;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  for (const [x, z] of [[-5.6, 9.44], [5.5, 9.43]]) {
    const [px, py] = worldToPaint([x, z]);
    ctx.fillStyle = '#c2b493';
    ctx.beginPath();
    ctx.roundRect(px - 0.95, py - 0.64, 1.9, 1.28, 0.34);
    ctx.fill();
  }
  ctx.globalAlpha = 0.12;
  for (let index = 0; index < 8600; index++) {
    ctx.fillStyle = index % 4 ? '#beb578' : '#4a6847';
    ctx.fillRect(random() * textureSpan, random() * textureSpan, 0.025 + random() * 0.1, 0.025 + random() * 0.07);
  }
  const texture = new pc.Texture(app.graphicsDevice, { name: 'Painted grass and gravel paths', mipmaps: true,
    anisotropy: 8, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE });
  texture.setSource(canvas);
  const material = new pc.StandardMaterial();
  material.diffuseMap = texture;
  material.gloss = 0.015;
  material.update();
  return material;
}

export function parkMeadowHeight(field, x, z) {
  const margin = Math.max(field.minX - x, x - field.maxX, field.minZ - z, z - field.maxZ);
  const blend = Math.min(1, Math.max(0, (margin - 2.2) / 16));
  const rolling = 0.77 * Math.sin(x * 0.19 + z * 0.13) + 0.54 * Math.sin(z * 0.28 - x * 0.14)
    + 0.26 * Math.cos(x * 0.53 + z * 0.25);
  return -0.039 + blend ** 2 * rolling;
}

export function buildParkMeadow(pc, app, field, parent) {
  const size = 2 * meadowExtent / meshStep;
  const positions = [];
  const uv = [];
  const indices = [];
  for (let row = 0; row <= size; row++) {
    const z = row * meshStep - meadowExtent;
    for (let column = 0; column <= size; column++) {
      const x = column * meshStep - meadowExtent;
      positions.push(x, parkMeadowHeight(field, x, z), z);
      uv.push((x + textureHalf) / textureSpan, (textureHalf - z) / textureSpan);
      if (column === size || row === size) continue;
      const near = row * (size + 1) + column;
      const far = near + size + 1;
      if ((column + row) % 2 === 0) indices.push(near, far, far + 1, near, far + 1, near + 1);
      else indices.push(near, far, near + 1, near + 1, far, far + 1);
    }
  }
  const mesh = new pc.Mesh(app.graphicsDevice);
  mesh.setPositions(positions);
  mesh.setNormals(pc.calculateNormals(positions, indices));
  mesh.setUvs(0, uv);
  mesh.setIndices(indices);
  mesh.update(pc.PRIMITIVE_TRIANGLES);
  const ground = new pc.Entity('Park meadow and gravel paths', app);
  ground.addComponent('render', {
    meshInstances: [new pc.MeshInstance(mesh, drawMeadow(pc, app))], castShadows: false
  });
  parent.addChild(ground);
}
