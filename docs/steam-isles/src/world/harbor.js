// The yard is a clear 30 x 20 rectangle. Keep the brass edge entirely outside
// the collision bounds. All shipyard scenery is measured in vehicle lengths.
const salt = 0xffedc4, iron = 0x253d43, black = 0x1c313b, red = 0xbd4d32;
const brass = 0xeab15d, brassShade = 0x945939, wood = 0x794331, oak = 0xb5744a;
const petrol = 0x216368, jade = 0x448781, glass = 0x355c68, lamp = 0xffda80;
const tau = 2 * Math.PI;
const sea = -0.67;

function randomStream() {
  let n = 621087;
  return () => ((n = (Math.imul(1664525, n) + 1013904223) >>> 0) / 4294967296);
}

// A repeatable end-grain and worn-panel texture, including the recesses of
// the tie-down bolts. One texture tile spans ten lengths on both axes.
function planking(random) {
  const size = 1024;
  const data = new Uint8Array(size * size * 4);
  const stains = Array.from({ length: 64 }, () => random() - 0.5);
  // Lookup tables are periodic at the tile boundary.
  const washA = Float32Array.from({ length: size }, (_, i) => 4 * Math.cos(i * tau / size));
  const grainDrift = Float32Array.from({ length: size * 16 }, (_, i) => {
    const u = i % size * tau / size, r = i >> 10;
    return Math.sin(3 * u + 3 * r) + Math.sin(u + r);
  });
  for (let j = 0; j < size; j++) {
    const v = j % 64;
    const row = j >> 6;
    const band = Math.min(v, 63 - v);
    const grain = (random() - 0.5) * 5;
    for (let i = 0; i < size; i++) {
      const u = (i + (row % 2) * 128) % 256;
      const edge = Math.min(u, 255 - u);
      const plank = stains[(row * 4 + ((i + (row % 2) * 128) >> 8)) % 64];
      const growth = Math.sin(j * 0.37 + grainDrift[row * size + i]);
      const wash = washA[(i + 2 * j) & 1023] + 0.75 * washA[(3 * i - j) & 1023];
      let h = 16 * plank + grain + 2 * growth + wash + (random() - 0.5) * 9;
      if (band === 0 || edge === 0) h -= 34;
      else if (v === 1 || u === 254) h += 16;
      else if (v >= 61 || u < 3) h -= 10;
      if (edge < 13 && band < 14) {
        const r2 = (edge - 8) ** 2 + (band - 9) ** 2;
        if (r2 < 7) h += r2 >= 3 ? -54 : 9;
      }
      const k = (j * size + i) * 4;
      data[k] = 177 + h;
      data[k + 1] = 141 + h;
      data[k + 2] = 106 + h * 0.89;
      data[k + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  map.repeat.set(3, 2);
  map.needsUpdate = true;
  return map;
}

// Bake small opaque architectural pieces into a single indexed mesh per
// landmark. Separate meshes allow the camera to cull each facade or vessel.
function architecture(scene) {
  const forms = {
    box: new THREE.BoxGeometry(),
    drum: new THREE.CylinderGeometry(1, 1, 1, 16),
    post: new THREE.CylinderGeometry(1, 1, 1, 8),
    hat: new THREE.CylinderGeometry(0.07, 1, 1, 16),
    taper: new THREE.CylinderGeometry(0.75, 1, 1, 16),
    stone: new THREE.IcosahedronGeometry(1, 0),
    ripple: new THREE.CircleGeometry(1, 4).rotateX(-Math.PI / 2),
    cloud: new THREE.SphereGeometry(1, 10, 6),
    oval: new THREE.SphereGeometry(1, 16, 9),
  };
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const pose = new THREE.Object3D();
  const p = new THREE.Vector3(), n = new THREE.Vector3();
  const tint = new THREE.Color(), normalMatrix = new THREE.Matrix3();
  const up = new THREE.Vector3(0, 1, 0);
  return function part(name, X = 0, Y = 0, Z = 0) {
    const positions = [], normals = [], colors = [], faces = [];
    function place(form, color, x, y, z, w, h, d, roll = 0, pitch = 0, yaw = 0) {
      const { attributes: a, index } = forms[form];
      pose.position.set(x, y, z);
      pose.scale.set(w, h, d);
      if (typeof roll === 'number') pose.rotation.set(pitch, yaw, roll, 'YXZ');
      else pose.quaternion.setFromUnitVectors(up, roll);
      pose.updateMatrix();
      normalMatrix.getNormalMatrix(pose.matrix);
      tint.set(color);
      const base = positions.length / 3;
      for (let i = 0; i < a.position.count; i++) {
        p.fromBufferAttribute(a.position, i).applyMatrix4(pose.matrix);
        n.fromBufferAttribute(a.normal, i).applyNormalMatrix(normalMatrix);
        positions.push(p.x, p.y, p.z);
        normals.push(n.x, n.y, n.z);
        const f = 0.94 + a.position.getY(i) * 0.065;
        colors.push(tint.r * f, tint.g * f, tint.b * f);
      }
      const count = index ? index.count : a.position.count;
      for (let i = 0; i < count; i++) faces.push(base + (index ? index.getX(i) : i));
    }
    function beam(color, x, y, z, a, b, c, width, thickness = width) {
      const axis = new THREE.Vector3(a - x, b - y, c - z);
      const length = axis.length();
      place('box', color, (a + x) / 2, (b + y) / 2, (c + z) / 2, width, length, thickness, axis.normalize());
    }
    function finish(cast = true, receive = true) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geometry.setIndex(faces);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = name;
      mesh.position.set(X, Y, Z);
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
      scene.add(mesh);
      return mesh;
    }
    return {
      place, beam, finish,
      box: (...args) => place('box', ...args),
      ring: (color, x, y, z, radius, height, pitch = 0, roll = 0) =>
        place('drum', color, x, y, z, radius, height, radius, roll, pitch),
    };
  };
}

function quay(scene, part, random) {
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(30, 20),
    new THREE.MeshLambertMaterial({ map: planking(random) }));
  deck.rotation.x = -Math.PI / 2;
  deck.name = 'harbor-deck';
  deck.receiveShadow = true;
  scene.add(deck);
  const { box, ring, place, finish } = part('quay-edge');
  box(wood, 0, -0.46, 0, 30.22, 0.9, 20.22);
  for (const side of [-1, 1]) {
    for (const alongX of [true, false]) {
      const run = alongX ? 30 : 20;
      const edge = alongX ? 10 : 15;
      function strip(color, along, offset, y, len, width, height) {
        const across = (edge + offset) * side;
        if (alongX) box(color, along, y, across, len, height, width);
        else box(color, across, y, along, width, height, len);
      }
      strip(iron, 0, 0.12, -0.08, run + 0.4, 0.24, 0.34);
      strip(brass, 0, 0.08, 0.098, run + 0.2, 0.125, 0.02);
      strip(iron, 0, -0.23, 0.002, run - 0.45, 0.077, 0.004);
      strip(0xd0ad7e, 0, -0.38, 0.002, run - 0.77, 0.045, 0.004);
      for (let i = -run / 2; i < run / 2; i += 1.25) {
        strip(oak, i + 0.625, 0.17, -0.4, 1.21, 0.2, 0.33);
        strip(brassShade, i, 0.145, -0.23, 0.096, 0.31, 0.68);
        strip(0xe9c477, i + 0.62, -0.137, 0.002, 0.69, 0.052, 0.004);
        if (i % 2.5 !== 0) continue;
        const x = alongX ? i : side * (edge + 0.17);
        const z = alongX ? side * (edge + 0.17) : i;
        ring(black, x, -0.25, z, 0.155, 0.94);
        ring(brass, x, 0.225, z, 0.164, 0.065);
        ring(iron, x, 0.271, z, 0.12, 0.035);
      }
    }
  }
  // Copper scarf joints are flush with the deck, including the start area.
  for (const x of [-12.5, -7.5, -2.5, 2.5, 7.5, 12.5]) {
    box(0x866248, x, 0.002, 0, 0.064, 0.004, 19.42);
    box(0xc79c68, x + 0.007, 0.005, 0, 0.03, 0.002, 19.42);
    for (let j = -7; j <= 7; j++) {
      const z = 1.25 * j;
      box(0xa27c59, x, 0.007, z, 0.14, 0.003, 0.105);
      for (const s of [-1, 1]) box(0x735541, x + s * 0.046, 0.009, z, 0.019, 0.002, 0.025);
    }
  }
  for (let i = 0; i < 150; i++) {
    const x = random() * 29 - 14.5, z = random() * 19 - 9.5;
    place('stone', i % 2 ? 0xbf9b74 : 0xa78261, x, 0.002, z, 0.025 + random() * 0.17, 0.001, 0.005 + random() * 0.016);
  }
  finish(false);
}

function tide(scene, part, random) {
  const water = new THREE.PlaneGeometry(154, 154, 68, 68);
  water.rotateX(-Math.PI / 2);
  const pos = water.attributes.position;
  const colors = [];
  const seaColor = new THREE.Color(), shallows = new THREE.Color(0x72d6bc);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const edge = Math.max(Math.abs(x) - 15, Math.abs(z) - 10);
    const t = 0.16 + 0.04 * Math.sin(3 * x + z) + 0.07 * Math.cos(2 * z) + random() * 0.12;
    seaColor.set(0x15657a).lerp(shallows, t + Math.exp(-Math.abs(edge - 2) / 5) * 0.6);
    colors.push(seaColor.r, seaColor.g, seaColor.b);
  }
  water.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(water, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.name = 'copper-sound';
  mesh.position.y = sea;
  mesh.receiveShadow = true;
  scene.add(mesh);
  const foam = part('wavelets', 0, sea + 0.01, 0);
  for (let i = 0; i < 1250; i++) {
    const x = random() * 66 - 33, z = random() * 52 - 26;
    if (Math.abs(x) < 14.75 && Math.abs(z) < 9.8) continue;
    foam.place('ripple', [0xbde8ce, 0x7fdcca, 0x338e91, 0x70cbbb][i % 4],
      x, 0, z, 0.04 + random() ** 2 * 0.38, 0.008, 0.014 + random() * 0.038);
  }
  const glints = foam.finish(false, false);
  return t => {
    glints.position.z = Math.cos(t * 0.6) * 0.14;
    glints.position.x = Math.sin(t * 0.66) * 0.22;
  };
}

// A banded stone light with a riveted copper gallery and a little exposed
// service pipe. Its silhouette remains clear from a low dockside camera.
function lighthouse(part, x, z) {
  const { ring, place, box, beam, finish } = part('west-light', x, 0, z);
  ring(iron, 0, -0.28, 0, 1.65, 0.95);
  ring(oak, 0, 0.18, 0, 1.6, 0.16);
  ring(brassShade, 0, 0.36, 0, 1.13, 0.32);
  for (let i = 0; i < 4; i++) {
    const r = 1.05 * 0.75 ** i;
    place('taper', i % 2 ? red : salt, 0, 0.89 + i * 0.75, 0, r, 0.754, r);
  }
  for (let i = 0; i < 3; i++) {
    const r = 0.892 * 0.75 ** i;
    ring(iron, 0, 0.92 + i * 0.75, r, 0.125, 0.08, Math.PI / 2);
    ring(lamp, 0, 0.92 + i * 0.75, r + 0.05, 0.084, 0.035, Math.PI / 2);
  }
  beam(brassShade, -1.01, 0.38, 0.39, -0.55, 3.51, 0.18, 0.085);
  beam(brass, -0.94, 0.38, 0.54, -0.48, 3.51, 0.31, 0.068);
  for (let i = 0; i < 12; i++) {
    const a = i * tau / 12;
    const ca = Math.cos(a), sa = Math.sin(a);
    beam(iron, 0.38 * ca, 3.03, 0.38 * sa, 0.8 * ca, 3.51, 0.8 * sa, 0.062);
    place('post', iron, 0.79 * ca, 3.81, 0.79 * sa, 0.027, 0.46, 0.027);
    beam(brass, 0.79 * ca, 4.02, 0.79 * sa, 0.79 * Math.cos(a + tau / 12),
      4.02, 0.79 * Math.sin(a + tau / 12), 0.038);
    if (i % 2) place('post', black, 0.41 * ca, 4.06, 0.41 * sa, 0.037, 0.85, 0.037);
  }
  ring(iron, 0, 3.53, 0, 0.87, 0.135);
  ring(brass, 0, 3.62, 0, 0.84, 0.069);
  ring(black, 0, 3.72, 0, 0.49, 0.19);
  ring(0xffeb9b, 0, 4.11, 0, 0.398, 0.61);
  ring(brass, 0, 4.44, 0, 0.55, 0.09);
  place('hat', petrol, 0, 4.75, 0, 0.59, 0.6, 0.59);
  ring(brass, 0, 5.16, 0, 0.036, 0.7);
  place('oval', brass, 0, 5.08, 0, 0.096, 0.096, 0.096);
  box(red, 0.27, 5.37, 0, 0.53, 0.21, 0.024);
  finish();
}

function guildhall(part, x, z, scale, roof = petrol) {
  const { box, ring, beam, place, finish } = part('guild-facade', x, 0, z);
  box(iron, 0, -0.32, 0, 5.3, 0.83, 3.6);
  box(oak, 0, 0.12, 0, 5.36, 0.14, 3.65);
  box(0xd59465, 0, 1.03, 0, 4.64, 1.77, 2.64);
  box(wood, 0, 0.27, 1.32, 4.74, 0.19, 0.12);
  for (const side of [-1, 1]) {
    // Ribbed metal roof and a projecting clerestory.
    box(roof, 0, 2.22, side * 0.77, 5.06, 0.15, 1.73, 0, side * 0.448);
    for (let i = -3; i <= 3; i++)
      box(roof === petrol ? jade : brassShade, i * 0.76, 2.31, side * 0.78, 0.054, 0.049, 1.74, 0, side * 0.448);
    for (let j = 0; j < 3; j++) {
      const a = side * (0.98 + j * 0.48);
      box(black, a, 1.25, 1.34, 0.4, 0.85, 0.11);
      for (const dy of [-0.157, 0.157]) box(j % 2 ? glass : lamp, a, 1.25 + dy, 1.409, 0.31, 0.26, 0.03);
      box(oak, a, 0.725, 1.41, 0.49, 0.12, 0.2);
      box(wood, side * 2.31, 1.03, (j - 1) * 0.83, 0.125, 1.78, 0.12);
    }
    for (const a of [0.71, 2.24]) box(wood, side * a, 1.02, 1.385, 0.13, 1.82, 0.17);
    box(iron, side * 1.45, 1.87, 1.48, 1.59, 0.092, 0.21);
  }
  box(iron, 0, 2.52, 0, 4.62, 0.54, 0.78);
  for (let k = -5; k <= 5; k++) box(k % 2 ? glass : lamp, k * 0.4, 2.62, 0.41, 0.28, 0.21, 0.034);
  box(roof === petrol ? jade : brassShade, 0, 2.84, 0, 4.96, 0.11, 1.05);
  box(wood, 0, 1.49, 1.23, 1.27, 2.67, 0.62);
  box(iron, 0, 0.89, 1.55, 1.08, 1.38, 0.09);
  for (let i = 0; i < 7; i++) {
    box(0x754831, 0, 0.34 + i * 0.15, 1.61, 0.96, 0.126, 0.03);
    box(i % 2 ? salt : red, (i - 3) * 0.21, 1.63, 1.685, 0.211, 0.087, 0.65, 0, 0.33);
  }
  ring(brass, 0, 2.37, 1.55, 0.486, 0.13, Math.PI / 2);
  ring(black, 0, 2.37, 1.63, 0.413, 0.065, Math.PI / 2);
  ring(salt, 0, 2.37, 1.67, 0.356, 0.03, Math.PI / 2);
  beam(iron, 0, 2.37, 1.701, 0.21, 2.54, 1.701, 0.039);
  beam(iron, 0, 2.37, 1.701, -0.13, 2.46, 1.701, 0.049);
  for (const s of [-1, 1]) box(roof, s * 0.356, 2.99, 1.19, 0.91, 0.13, 1.02, -s * 0.52);
  for (let i = 0; i < 2; i++) {
    const a = 1.33 + i * 0.52, h = 3.45 - i * 0.32;
    ring(iron, a, 0.9 + h / 2, -0.62, 0.175, h - 1.8);
    ring(brass, a, h, -0.62, 0.207, 0.13);
    ring(brassShade, a, h - 0.32, -0.62, 0.19, 0.067);
  }
  for (let i = 0; i < 2; i++) {
    const a = -1.86 + i * 0.5;
    box(oak, a, 0.42, 1.6, 0.44, 0.46, 0.43);
    for (const s of [-1, 1]) {
      box(wood, a + s * 0.2, 0.43, 1.82, 0.054, 0.45, 0.05);
      box(brassShade, a, 0.43, 1.83, 0.51, 0.06, 0.042, s * 0.78);
    }
  }
  const mesh = finish();
  mesh.scale.setScalar(scale);
  return [x + 1.33 * scale, 3.5 * scale, z - 0.62 * scale];
}

function hoist(part, x, z, direction) {
  const { box, ring, beam, finish } = part('gantry', x, 0, z);
  ring(iron, 0, -0.2, 0, 0.81, 1.03);
  ring(brass, 0, 0.38, 0, 0.77, 0.14);
  ring(petrol, 0, 0.75, 0, 0.5, 0.7);
  box(iron, 0, 1.57, 0, 0.7, 1.04, 0.66);
  box(glass, 0, 1.69, 0.34, 0.55, 0.42, 0.056);
  box(red, 0, 2.09, 0, 0.88, 0.13, 0.8);
  box(black, -0.7, 1.26, 0, 0.83, 0.5, 0.86);
  for (const s of [-1, 1]) {
    beam(brassShade, -0.25, 1.24, 0.28 * s, -0.4, 3.1, 0.14 * s, 0.12);
    beam(iron, -0.4, 3.1, 0.14 * s, 2.54, 2.63, 0.14 * s, 0.027);
    beam(iron, -1, 1.49, 0.27 * s, -0.4, 3.1, 0.14 * s, 0.034);
    beam(brass, 0.1, 1.34 + s * 0.16, 0, 2.56, 2.63 + s * 0.16, 0, 0.084, 0.26);
  }
  for (let i = 1; i < 10; i++) {
    const a = 0.1 + 0.246 * i, h = 1.34 + 0.129 * i;
    box(brassShade, a, h, 0, 0.048, 0.36, 0.161, (i % 2 ? -0.65 : 0.65));
  }
  ring(iron, 2.56, 2.63, 0, 0.19, 0.31, Math.PI / 2);
  ring(brass, 2.56, 2.63, 0, 0.094, 0.34, Math.PI / 2);
  beam(iron, 2.56, 2.63, 0, 2.56, 1.13, 0, 0.024);
  box(red, 2.56, 1.15, 0, 0.15, 0.23, 0.16);
  for (const s of [-1, 1]) beam(iron, 2.56, 1.1, 0, 2.56 + s * 0.27, 0.82, 0, 0.02);
  box(oak, 2.56, 0.57, 0, 0.6, 0.51, 0.58);
  for (const s of [-1, 1]) box(black, 2.56 + s * 0.19, 0.57, 0, 0.055, 0.54, 0.6);
  finish().rotation.y = direction;
}

// The apron joins the lighthouse and the three workshops to the cranes.
// Moorings stay on the water side of the continuous yard curb.
function apron(part) {
  const { box, beam, ring, finish } = part('back-piers');
  box(wood, -4.5, -0.22, -14.68, 37, 0.36, 1.14);
  for (let j = 0; j < 150; j++) {
    box(j % 3 === 0 ? 0xa5794f : oak, -23 + j * 0.25, -0.015, -14.68, 0.24, 0.06, 1.13);
  }
  for (let x = -22.5; x < 13.8; x += 1.25) {
    for (const z of [-14.16, -15.18]) {
      box(iron, x, -0.19, z, 0.14, 1.14, 0.14);
      box(brass, x, 0.36, z, 0.18, 0.07, 0.18);
    }
    beam(iron, x, 0.31, -15.18, x + 1.25, 0.31, -15.18, 0.046);
  }
  for (const x of [-8.48, 6.95, -4.37, 13.45]) {
    const toWarehouse = x === -4.37 || x === 13.45;
    const end = toWarehouse ? -10.2 : -11.77;
    const span = end + 14.68;
    box(wood, x, -0.13, end - span * 0.5, 0.95, 0.22, span);
    for (let j = 0; j < span / 0.25 - 0.5; j++)
      box(oak, x, 0.031, end - 0.13 - j * 0.25, 0.98, 0.095, 0.229);
    for (const side of [-1, 1]) {
      const dx = x + side * 0.46;
      beam(iron, dx, 0.37, end - 0.1, dx, 0.37, -14.61, 0.036);
      for (let z = end - 0.11; z > -14.67; z -= 1.03)
        box(iron, dx, -0.18, z, 0.099, 1.19, 0.099);
    }
  }
  for (let i = 0; i < 6; i++) {
    const x = i % 2 === 0 ? -15.99 : 15.99;
    const z = (Math.floor(i / 2) - 1) * 6.45;
    box(wood, x, -0.19, z, 1.5, 0.28, 1.48);
    for (const j of [-1, 1]) {
      box(iron, x, -0.061, z + j * 0.58, 1.54, 0.08, 0.11);
      ring(j === 1 ? petrol : red, x + j * 0.275, 0.174, z, 0.24, 0.45);
      for (const y of [0.05, 0.33]) ring(brassShade, x + j * 0.275, y, z, 0.245, 0.045);
    }
  }
  finish();
}

function packetBoat(part, x, z, angle, scale, trim) {
  const { box, ring, place, beam, finish } = part('mail-launch', x, sea, z);
  place('oval', iron, 0, 0.06, 0, 1.84, 0.41, 0.61);
  place('oval', trim, 0, 0.22, 0, 1.87, 0.205, 0.645);
  place('oval', salt, 0, 0.335, 0, 1.803, 0.132, 0.61);
  box(oak, 0, 0.57, 0, 1.93, 0.4, 0.86);
  box(salt, 0, 0.923, 0, 1.54, 0.36, 0.78);
  for (const s of [-1, 1]) {
    for (let i = -2; i <= 2; i++) {
      box(glass, i * 0.3, 0.932, s * 0.4, 0.24, 0.237, 0.024);
      if (Math.abs(i) === 2) {
        ring(black, i * 0.61, 0.324, 0.48 * s, 0.138, 0.066, Math.PI / 2);
        ring(brass, i * 0.61, 0.324, 0.48 * s, 0.074, 0.09, Math.PI / 2);
      }
    }
    beam(wood, -1.23, 0.28, 0.28 * s, 0.98, 0.26, 0.35 * s, 0.054);
  }
  box(trim, 0, 1.13, 0, 1.84, 0.12, 1);
  ring(iron, 0.415, 1.411, 0, 0.158, 0.49);
  ring(brass, 0.415, 1.532, 0, 0.163, 0.076);
  ring(black, 0.415, 1.641, 0, 0.192, 0.082);
  ring(wood, -1.084, 1.185, 0, 0.029, 1.53);
  box(red, -0.87, 1.826, 0, 0.455, 0.195, 0.025);
  const craft = finish();
  craft.scale.setScalar(scale);
  craft.rotation.y = angle;
  return t => {
    craft.position.y = sea + 0.036 * Math.sin(1.45 * t + x);
    craft.rotation.z = 0.031 * Math.cos(1.61 * t + x);
  };
}

function farShore(part, random) {
  const { place, box, ring, finish } = part('sky-reefs');
  for (let i = 0; i < 21; i++) {
    const x = i * 4.8 - 48, z = -35 - random() * 6;
    place('stone', i % 2 ? 0x548086 : 0x578b87, x, sea, z, 6 + random() * 6, 2.5 + 4 * random(), 6.1);
    place('stone', 0x327373, x, sea, z + 4.5, 5 + random() * 3, 0.8 + 1.9 * random(), 5.3);
    for (let j = 0; j < 3; j++) {
      const h = 3 + 3 * random(), a = x + j * 1.4;
      box(0x637d7a, a, -0.1 + h * 0.5, z, 1.2, h, 1.5);
      place('hat', 0x425f69, a, h + 0.63, z, 1.04, 1.57, 1.04);
    }
  }
  for (const [x, y, z, r] of [[-28, 6, -23, 2], [-13, 6.7, -35, 3.2], [4, 4.9, -27, 1.98], [19, 8.4, -32, 3.5]]) {
    place('hat', 0x70655e, x, y - r * 0.55, z, r, r * 1.23, r * 0.85, Math.PI);
    ring(0x5b8d6e, x, y + r * 0.047, z, r, r * 0.18);
    for (let i = 0; i < 8; i++) {
      const a = x + r * (random() - 0.5) * 1.5;
      const b = z + r * (random() - 0.5) * 0.8;
      const h = r * (0.22 + random() * 0.34);
      place('stone', 0x72a179, a, y + h * 0.48, b, r * 0.27, h, r * 0.29);
    }
  }
  for (let k = 0; k < 12; k++) {
    const x = k * 8 - 46, y = 4 + random() * 6;
    for (let j = 0; j < 4; j++)
      place('cloud', 0xffedce, x + (j - 1.5) * 1.14, y, -28 - (k % 3) * 5, 1.65, 0.43 + random() * 0.85, 1.51);
  }
  finish(false, false);
}

function dirigible(part, x, y, z) {
  const { box, ring, place, beam, finish } = part('postal-airship', x, y, z);
  place('oval', salt, 0, 0, 0, 2.4, 0.87, 0.94);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const d = [0.53, 1.28, 1.94][i];
      ring(i === 1 ? red : brassShade, d * side, 0, 0, 0.95 * Math.sqrt(1 - (d / 2.4) ** 2),
        i === 1 ? 0.24 : 0.073, 0, Math.PI * 0.5);
    }
    beam(iron, 1.27 * side, -0.64, 0, 0.51 * side, -1.27, 0, 0.041);
    box(red, 2.17, 0.36 * side, 0, 0.62, 0.81, 0.094, -0.41 * side);
    box(brass, 1.88, 0, 0.57 * side, 0.89, 0.057, 0.87);
  }
  place('oval', wood, 0, -1.13, 0, 0.91, 0.26, 0.35);
  box(petrol, -0.08, -1.04, 0, 1.41, 0.36, 0.48);
  for (let k = -2; k <= 2; k++) box(lamp, k * 0.23 - 0.09, -1.005, 0.27, 0.133, 0.101, 0.06);
  const craft = finish(false, false);
  craft.rotation.y = -0.31;
  return time => {
    craft.position.x = x - Math.sin(time * 0.11) * 1.5;
    craft.position.y = y + Math.sin(time * 0.32) * 0.21;
  };
}

function chimneyMist(scene, sources) {
  const count = 7;
  const puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshLambertMaterial({ color: 0xfff2d7, transparent: true, opacity: 0.39, depthWrite: false }),
    sources.length * count);
  puffs.name = 'evening-steam';
  puffs.frustumCulled = false;
  scene.add(puffs);
  const pose = new THREE.Object3D();
  return time => {
    sources.forEach(([x, y, z], j) => {
      for (let i = 0; i < count; i++) {
        const phase = (time * 0.213 + i / count + j * 0.31) % 1;
        const size = Math.sin(Math.PI * phase) ** 0.6 * (0.12 + phase * 0.52);
        pose.position.set(x + phase * phase * 2.75 + Math.sin(i * 4) * 0.063, y + phase * 1.77, z);
        pose.scale.set(size * 1.24, size, size);
        pose.rotation.z = phase * 3.6 + i;
        pose.updateMatrix();
        puffs.setMatrixAt(i + j * count, pose.matrix);
      }
    });
    puffs.instanceMatrix.needsUpdate = true;
  };
}

export function buildHarbor(scene) {
  const part = architecture(scene), random = randomStream();
  quay(scene, part, random);
  farShore(part, random);
  apron(part);
  lighthouse(part, -15.68, -13.84);
  hoist(part, -8.48, -11.77, Math.PI);
  hoist(part, 6.95, -11.77, 0);
  hoist(part, 17.16, -5.13, -Math.PI / 2);
  const stacks = [
    guildhall(part, -23.2, -14.85, 1.34),
    guildhall(part, -4.37, -13.09, 1.05),
    guildhall(part, 13.45, -13.86, 1.12, red),
  ];
  const animations = [
    tide(scene, part, random),
    packetBoat(part, -12.55, -11.52, 0.17, 0.77, petrol),
    packetBoat(part, -18.2, -3.72, 1.13, 1.08, red),
    packetBoat(part, 2.13, -11.74, -0.15, 1.23, red),
    packetBoat(part, 18.17, 4.24, -1.37, 1.17, petrol),
    dirigible(part, -14.1, 4.92, -21.48),
    chimneyMist(scene, stacks),
  ];
  return time => {
    for (const animate of animations) animate(time);
  };
}
