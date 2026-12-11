export const FIELD = Object.freeze({ minX: -8.5, maxX: 8.5, minZ: -7.2, maxZ: 8 });
export const COURSE = Object.freeze({
  spawn: { x: -5, z: 1, yaw: 90 },
  traverse: { x: -3, z: 1 },
  gate: { x: -0.5, minZ: 0.55, maxZ: 1.45 },
  turn: { x: 2.65, z: 4.6 },
  return: { x: 3.4, z: 4.5, yaw: 180 },
  parking: { minX: 2.24, maxX: 3.36, minZ: 0.35, maxZ: 1.65, yaw: 180 }
});

function makeMaterial(pc, rgb) {
  const material = new pc.StandardMaterial();
  material.diffuse = new pc.Color(...rgb.map(channel => channel / 255));
  material.gloss = 0.02;
  material.update();
  return material;
}

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function hardstandMaterial(pc, app) {
  const surface = document.createElement('canvas');
  surface.width = surface.height = 1024;
  const ctx = surface.getContext('2d');
  const random = seededRandom(217);
  ctx.fillStyle = '#af9383';
  ctx.fillRect(0, 0, 1024, 1024);
  const colors = ['#c5a590', '#947a6d', '#b6a08f', '#a08778', '#b8927e', '#8e7b72'];
  for (let index = 0; index < 2200; index++) {
    const x = random() * 1024;
    const y = random() * 1024;
    const width = 6 + random() * 38;
    const depth = 3 + random() * 24;
    ctx.globalAlpha = 0.07 + random() * 0.11;
    ctx.fillStyle = colors[index % colors.length];
    ctx.beginPath();
    ctx.moveTo(x - width, y);
    ctx.lineTo(x - width * 0.35, y - depth);
    ctx.lineTo(x + width * 0.75, y - depth * 0.70);
    ctx.lineTo(x + width, y + depth * 0.30);
    ctx.lineTo(x - width * 0.20, y + depth * 0.79);
    ctx.fill();
  }
  for (let index = 0; index < 31000; index++) {
    ctx.globalAlpha = 0.055 + random() * 0.12;
    ctx.fillStyle = colors[index % colors.length];
    ctx.fillRect(random() * 1024, random() * 1024, 1 + random() * 2, 1);
  }
  ctx.globalAlpha = 0.12;
  ctx.strokeStyle = '#7e6558';
  ctx.lineWidth = 0.85;
  for (const offset of [255, 512, 769]) {
    ctx.beginPath();
    ctx.moveTo(offset, 0);
    ctx.lineTo(offset, 1024);
    ctx.moveTo(0, offset);
    ctx.lineTo(1024, offset);
    ctx.stroke();
  }
  const texture = new pc.Texture(app.graphicsDevice, { name: 'Warm concrete albedo', mipmaps: true, anisotropy: 8 });
  texture.setSource(surface);
  const material = makeMaterial(pc, [255, 255, 255]);
  material.diffuseMap = texture;
  material.update();
  return material;
}

function staticBox(entity, pc, size) {
  entity.addComponent('collision', {
    type: 'box', halfExtents: new pc.Vec3(...size.map(axis => axis / 2))
  });
  entity.addComponent('rigidbody', { type: pc.BODYTYPE_STATIC, friction: 0.86, restitution: 0.02 });
}

export function buildCourse(pc, app, parent, { collisions = true } = {}) {
  const concrete = hardstandMaterial(pc, app);
  const paint = makeMaterial(pc, [240, 225, 190]);
  const curbPalettes = [[167, 148, 120], [161, 143, 118], [176, 154, 128], [169, 147, 121]];
  const curbMaterials = curbPalettes.map(color => makeMaterial(pc, color));
  const orange = makeMaterial(pc, [237, 116, 48]);
  const white = makeMaterial(pc, [249, 236, 205]);

  function primitive(name, type, position, size, material, castShadows = true) {
    const entity = new pc.Entity(name, app);
    entity.setLocalPosition(...position);
    entity.setLocalScale(...size);
    entity.addComponent('render', { type, material, castShadows });
    parent.addChild(entity);
    return entity;
  }

  const width = FIELD.maxX - FIELD.minX;
  const depth = FIELD.maxZ - FIELD.minZ;
  const centerX = (FIELD.maxX + FIELD.minX) / 2;
  const centerZ = (FIELD.maxZ + FIELD.minZ) / 2;
  const curbs = [];
  primitive('Hardstand', 'plane', [centerX, 0, centerZ], [width, 1, depth], concrete, false);
  if (collisions) {
    const ground = new pc.Entity('Hardstand collider', app);
    ground.setPosition(centerX, -0.12, centerZ);
    parent.addChild(ground);
    staticBox(ground, pc, [width, 0.24, depth]);
  }

  function curbRun(name, alongX, fixed, start, end) {
    const length = end - start;
    const count = Math.round(length / 0.64);
    const spacing = length / count;
    for (let index = 0; index < count; index++) {
      const slot = start + (index + 0.5) * spacing;
      const position = alongX ? [slot, 0.048, fixed] : [fixed, 0.048, slot];
      const size = alongX ? [spacing - 0.016, 0.105, 0.17] : [0.17, 0.105, spacing - 0.016];
      primitive(`${name} stone`, 'box', position, size, curbMaterials[index % curbMaterials.length]);
    }
    if (!collisions) return;
    const barrier = new pc.Entity(`${name} collider`, app);
    barrier.setPosition(...(alongX ? [(start + end) / 2, 0.05, fixed] : [fixed, 0.05, (start + end) / 2]));
    parent.addChild(barrier);
    // A triangle mesh gives the suspension rays the actual faces of this long, thin curb.
    const halfExtents = alongX ? new pc.Vec3(length / 2, 0.05, 0.085) : new pc.Vec3(0.085, 0.05, length / 2);
    const mesh = pc.Mesh.fromGeometry(app.graphicsDevice, new pc.BoxGeometry({ halfExtents }));
    barrier.addComponent('collision', { type: 'mesh', render: { meshes: [mesh] } });
    barrier.addComponent('rigidbody', { type: pc.BODYTYPE_STATIC, friction: 0.86, restitution: 0.02 });
    const axis = alongX ? 'z' : 'x';
    const inward = fixed > (alongX ? centerZ : centerX) ? -1 : 1;
    curbs.push({ barrier, axis, inward, halfExtents });
  }

  curbRun('Rear curb', true, FIELD.maxZ, FIELD.minX, FIELD.maxX);
  curbRun('Right curb', false, FIELD.maxX, FIELD.minZ, FIELD.maxZ);
  curbRun('Left curb', false, FIELD.minX, FIELD.minZ, FIELD.maxZ);
  curbRun('Near curb', true, FIELD.minZ, FIELD.minX, FIELD.maxX);

  const bands = [
    [0.009, 0.079, 0.084, 0.060, orange],
    [0.079, 0.124, 0.060, 0.045, white],
    [0.124, 0.233, 0.045, 0.017, orange]
  ].map(([bottom, top, baseRadius, peakRadius, material]) => ({
    y: (bottom + top) / 2,
    mesh: pc.Mesh.fromGeometry(app.graphicsDevice, new pc.ConeGeometry({
      baseRadius, peakRadius, height: top - bottom, capSegments: 10, heightSegments: 1
    })),
    material
  }));

  function cone(name, x, z) {
    primitive(`${name} base`, 'box', [x, 0.012, z], [0.226, 0.023, 0.226], orange);
    const marker = new pc.Entity(name, app);
    marker.setPosition(x, 0.10, z);
    parent.addChild(marker);
    if (collisions) staticBox(marker, pc, [0.16, 0.20, 0.16]);
    for (const band of bands) {
      const part = new pc.Entity('Cone band', app);
      part.setPosition(x, band.y, z);
      part.addComponent('render', { meshInstances: [new pc.MeshInstance(band.mesh, band.material)] });
      parent.addChild(part);
    }
    return marker;
  }

  const nearGate = cone('Near gate post', COURSE.gate.x, COURSE.gate.minZ);
  const farGate = cone('Far gate post', COURSE.gate.x, COURSE.gate.maxZ);
  const turnPole = cone('Turn post', COURSE.turn.x, COURSE.turn.z);
  const bay = COURSE.parking;
  const across = (bay.minX + bay.maxX) / 2;
  const along = (bay.minZ + bay.maxZ) / 2;
  const bayWidth = bay.maxX - bay.minX;
  const bayDepth = bay.maxZ - bay.minZ;
  const stripe = 0.050;
  for (const x of [bay.minX, bay.maxX]) {
    primitive('Parking side line', 'box', [x, 0.002, along], [stripe, 0.004, bayDepth], paint, false);
  }
  for (const z of [bay.minZ, bay.maxZ]) {
    primitive('Parking end line', 'box', [across, 0.002, z], [bayWidth + stripe, 0.004, stripe], paint, false);
  }

  return { markers: { nearGate, farGate, turnPole }, curbs };
}

export function createRoute(vehicleLength, vehicleWidth) {
  const halfLength = vehicleLength / 2;
  const halfWidth = vehicleWidth / 2;
  let stage, previous, crown, settling, touches, complete;
  function reset() {
    stage = 0;
    previous = null;
    crown = false;
    settling = 0;
    touches = 0;
    complete = false;
  }
  reset();
  function update(pose, dt) {
    const { x, z, heading, planarSpeed, yawRate } = pose;
    const gate = COURSE.gate;
    if (stage === 0 && previous && previous.x < gate.x && x >= gate.x) {
      const crossing = previous.z + (z - previous.z) * (gate.x - previous.x) / (x - previous.x);
      if (crossing >= gate.minZ + 0.18 && crossing <= gate.maxZ - 0.18) stage = 1;
    }
    const facingBack = Math.abs(heading) >= 140;
    if (stage === 1) {
      if (z >= COURSE.turn.z + 0.24 && z <= COURSE.turn.z + 2.3 && x > 0.65 && x < 4.40) crown = true;
      if (crown && x >= COURSE.turn.x + 0.28 && x < 4.75 && z <= COURSE.turn.z - 0.10 && facingBack) stage = 2;
    }
    if (stage === 2) {
      const bay = COURSE.parking;
      const yaw = heading * Math.PI / 180;
      const halfX = Math.abs(Math.sin(yaw)) * halfLength + Math.abs(Math.cos(yaw)) * halfWidth;
      const halfZ = Math.abs(Math.cos(yaw)) * halfLength + Math.abs(Math.sin(yaw)) * halfWidth;
      const inBay = x - halfX >= bay.minX && x + halfX <= bay.maxX &&
        z - halfZ >= bay.minZ && z + halfZ <= bay.maxZ;
      settling = inBay && facingBack && planarSpeed < 0.08 && Math.abs(yawRate) < 0.15 ? settling + dt : 0;
      if (settling >= 0.5) {
        complete = true;
        stage = 3;
      }
    }
    previous = { x, z };
  }
  return {
    reset,
    update,
    touch() { touches++; },
    getState() { return { stage, gatePassed: stage >= 1, turned: stage >= 2, parked: complete, coneTouches: touches }; }
  };
}
