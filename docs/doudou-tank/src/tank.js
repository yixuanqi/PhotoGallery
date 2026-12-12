// The original little toy from lab.html. Local +X is forward, +Z faces the player.
// Keep the origin at tread contact so the deck and the duck path share coordinates.
import { MATERIALS, createSketchedMesh, makeStorybookMat } from './paint.js';

const CHASSIS = 0.8;
const HALF_TRACK = 1.14;
const TAU = 2 * Math.PI;

function makeDeck(parent) {
  // A broad, unobstructed strip of cream enamel, including the bevel in its size.
  const shape = new THREE.Shape();
  const x = 2.28,
    z = 0.445,
    r = 0.15;
  shape.moveTo(-x + r, -z);
  shape.lineTo(x - r, -z);
  shape.quadraticCurveTo(x, -z, x, -z + r);
  shape.lineTo(x, z - r);
  shape.quadraticCurveTo(x, z, x - r, z);
  shape.lineTo(-x + r, z);
  shape.quadraticCurveTo(-x, z, -x, z - r);
  shape.lineTo(-x, -z + r);
  shape.quadraticCurveTo(-x, -z, -x + r, -z);
  const board = new THREE.ExtrudeGeometry(shape, {
    depth: 0.095,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 3,
    curveSegments: 6,
  });
  board.rotateX(-Math.PI / 2);
  const deck = createSketchedMesh(board, MATERIALS.hullCream, 50);
  deck.name = 'duck-deck';
  deck.position.set(0, 1.42 - 0.115, 1.22);
  parent.add(deck);
  const trim = createSketchedMesh(new THREE.BoxGeometry(4.28, 0.11, 0.65), MATERIALS.hullSage, 45);
  trim.position.set(0, 1.25, 1.15);
  parent.add(trim);
}

function makeBody(parent) {
  const hullVisualGroup = new THREE.Group();
  hullVisualGroup.position.y = CHASSIS;
  parent.add(hullVisualGroup);
  const turretGroup = new THREE.Group();
  turretGroup.position.set(-0.08, 0.42, -0.15);
  hullVisualGroup.add(turretGroup);
  const gunPitchGroup = new THREE.Group();
  gunPitchGroup.position.set(0.72, 0.28, 0);
  gunPitchGroup.rotation.z = 0.05;
  turretGroup.add(gunPitchGroup);

  // 1. Plump, Rounded Storybook Hull (with beveled ExtrudeGeometry for soft toy-like edges!)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-1.95, -0.2);
  hullShape.lineTo(1.52, -0.2);
  hullShape.quadraticCurveTo(2.24, -0.05, 2.18, 0.24);
  hullShape.quadraticCurveTo(2.05, 0.48, 1.45, 0.48);
  hullShape.lineTo(-1.78, 0.48);
  hullShape.quadraticCurveTo(-2.18, 0.45, -2.15, 0.12);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    steps: 1,
    depth: 1.78 - 0.16,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.08,
    bevelSegments: 4,
  });
  hullGeo.translate(0, 0, -(1.78 - 0.16) * 0.5);
  hullVisualGroup.add(createSketchedMesh(hullGeo, MATERIALS.hullSage, 52));

  // Cream decorative stripe & top deck
  const deckPlate = createSketchedMesh(new THREE.BoxGeometry(3.0, 0.09, 1.56), MATERIALS.hullCream, 45);
  deckPlate.position.set(-0.12, 0.48, 0);
  hullVisualGroup.add(deckPlate);

  makeDeck(parent);
  const fender = createSketchedMesh(new THREE.BoxGeometry(4.32, 0.075, 0.44), MATERIALS.hullCream, 45);
  fender.position.set(0, 0.39, -1.12);
  hullVisualGroup.add(fender);
  for (const side of [-1, 1]) {
    const cap = createSketchedMesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.08, 16).rotateZ(Math.PI / 2),
      MATERIALS.accentCoral,
      85
    );
    cap.position.set(2.16, 0.32, side * 1.12);
    hullVisualGroup.add(cap);
  }

  // 2. Cute Oversized Frog-Eye Glowing Headlights
  [-0.58, 0.58].forEach(function (zLamp) {
    const housing = createSketchedMesh(new THREE.SphereGeometry(0.15, 14, 12), MATERIALS.accentYellow, 90);
    housing.position.set(1.98, 0.36, zLamp);
    hullVisualGroup.add(housing);

    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), MATERIALS.headlightGlow);
    lens.position.set(2.06, 0.36, zLamp);
    hullVisualGroup.add(lens);
  });

  // 3. Rear Adventure Gear: Wooden Supply Crate, Rolled Blanket & Brass Exhaust Pipe
  const crateMesh = createSketchedMesh(new THREE.BoxGeometry(0.55, 0.42, 0.88), MATERIALS.woodWarm, 40);
  crateMesh.position.set(-1.62, 0.68, 0.22);
  hullVisualGroup.add(crateMesh);

  const bedrollGeo = new THREE.CylinderGeometry(0.16, 0.16, 1.15, 14);
  bedrollGeo.rotateX(Math.PI / 2);
  const bedrollMesh = createSketchedMesh(bedrollGeo, MATERIALS.accentCoral, 85);
  bedrollMesh.position.set(-1.98, 0.44, 0.0);
  hullVisualGroup.add(bedrollMesh);

  // Vertical Brass Exhaust Pipe that puffs cartoon clouds
  const exhaustPipe = createSketchedMesh(
    new THREE.CylinderGeometry(0.065, 0.08, 0.58, 12),
    MATERIALS.accentYellow,
    85
  );
  exhaustPipe.position.set(-1.92, 0.62, -0.56);
  hullVisualGroup.add(exhaustPipe);

  // 4. Chubby Rounded Dome Turret
  const turretBaseGeo = new THREE.SphereGeometry(0.86, 20, 16);
  turretBaseGeo.scale(1.12, 0.68, 0.92);
  const turretDome = createSketchedMesh(turretBaseGeo, MATERIALS.hullSage, 85);
  turretDome.position.set(0, 0.22, 0);
  turretGroup.add(turretDome);

  // Cream turret cheek band
  const turretBand = createSketchedMesh(
    new THREE.CylinderGeometry(0.85, 0.89, 0.14, 18),
    MATERIALS.hullCream,
    85
  );
  turretBand.position.set(0, 0.16, 0);
  turretGroup.add(turretBand);

  // Warm Wooden Commander Hatch
  const cupolaMesh = createSketchedMesh(
    new THREE.CylinderGeometry(0.32, 0.35, 0.14, 16),
    MATERIALS.woodWarm,
    80
  );
  cupolaMesh.position.set(-0.18, 0.72, -0.22);
  turretGroup.add(cupolaMesh);

  // Cute Little Yellow Rubber Ducky Mascot on top of the hatch!
  const duckMascotGroup = new THREE.Group();
  duckMascotGroup.position.set(-0.18, 0.92, -0.22);
  const duckBody = createSketchedMesh(new THREE.SphereGeometry(0.15, 12, 10), MATERIALS.duckYellow, 90);
  duckBody.scale.set(1.2, 0.9, 0.95);
  duckMascotGroup.add(duckBody);

  const duckHead = createSketchedMesh(new THREE.SphereGeometry(0.11, 12, 10), MATERIALS.duckYellow, 90);
  duckHead.position.set(0.08, 0.14, 0);
  duckMascotGroup.add(duckHead);

  const duckBeak = createSketchedMesh(
    new THREE.ConeGeometry(0.045, 0.1, 8).rotateZ(-Math.PI / 2),
    MATERIALS.duckBeak,
    90
  );
  duckBeak.position.set(0.2, 0.14, 0);
  duckMascotGroup.add(duckBeak);

  // Tiny aviator helmet on the duck!
  const duckHelmet = createSketchedMesh(
    new THREE.SphereGeometry(0.118, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.48),
    MATERIALS.woodWarm,
    90
  );
  duckHelmet.position.set(0.07, 0.167, 0);
  duckMascotGroup.add(duckHelmet);
  turretGroup.add(duckMascotGroup);
  duckMascotGroup.scale.setScalar(1.52);
  const eyes = makeStorybookMat(0x392820, true);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.021, 10, 8), eyes);
    eye.position.set(0.142, 0.148, side * 0.088);
    duckMascotGroup.add(eye);
    const wing = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), MATERIALS.accentYellow);
    wing.position.set(-0.037, 0.013, side * 0.118);
    wing.scale.set(1.25, 0.74, 0.44);
    duckMascotGroup.add(wing);
  }

  // Bouncy Spring Antenna with Red Pennant Flag
  const antennaSpringGroup = new THREE.Group();
  antennaSpringGroup.position.set(-0.62, 0.65, 0.35);
  const rod = createSketchedMesh(new THREE.CylinderGeometry(0.018, 0.025, 0.95, 8), MATERIALS.woodWarm, 90);
  rod.position.y = 0.47;
  antennaSpringGroup.add(rod);

  const flagGeo = new THREE.ConeGeometry(0.14, 0.38, 3);
  flagGeo.rotateZ(Math.PI / 2);
  const flagMesh = createSketchedMesh(flagGeo, MATERIALS.accentCoral, 60);
  flagMesh.position.set(-0.18, 0.85, 0);
  antennaSpringGroup.add(flagMesh);
  turretGroup.add(antennaSpringGroup);

  // 5. Chubby Short Cartoon Barrel & Flared Muzzle
  const mantletMesh = createSketchedMesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.56, 14).rotateX(Math.PI / 2),
    MATERIALS.accentYellow,
    80
  );
  gunPitchGroup.add(mantletMesh);

  const barrelGeo = new THREE.CylinderGeometry(0.105, 0.135, 1.75, 16);
  barrelGeo.rotateZ(-Math.PI / 2);
  const barrelMesh = createSketchedMesh(barrelGeo, MATERIALS.hullCream, 85);
  barrelMesh.position.set(0.92, 0, 0);
  gunPitchGroup.add(barrelMesh);

  const muzzleGeo = new THREE.CylinderGeometry(0.18, 0.13, 0.28, 16);
  muzzleGeo.rotateZ(-Math.PI / 2);
  const muzzleMesh = createSketchedMesh(muzzleGeo, MATERIALS.accentCoral, 85);
  muzzleMesh.position.set(1.82, 0, 0);
  gunPitchGroup.add(muzzleMesh);
  return { mascot: duckMascotGroup, flag: antennaSpringGroup };
}

// The belt moves from nose to tail on the ground. Sample by arc length so
// the spacing stays uniform on the round ends as well as the straight runs.
function treadPath() {
  const path = [];
  let length = 0;
  function point(x, y) {
    if (path.length) {
      const prev = path[path.length - 1];
      length += Math.hypot(x - prev.x, y - prev.y);
      prev.angle = Math.atan2(y - prev.y, x - prev.x);
    }
    path.push({ x, y, at: length });
  }
  function arc(x, y, radius, start, end) {
    for (let i = 0; i <= 14; i++) {
      const a = start + ((end - start) * i) / 14;
      point(x + Math.cos(a) * radius, y + Math.sin(a) * radius);
    }
  }
  arc(-2.06, 0.76, 0.354, Math.PI / 2, Math.PI * 1.35);
  point(-1.38, 0.053);
  point(1.38, 0.053);
  arc(2.08, 0.72, 0.314, -Math.PI * 0.35, Math.PI / 2);
  point(1.05, 1.104);
  point(0, 1.078);
  point(-1.05, 1.104);
  point(path[0].x, path[0].y);
  return { path, length };
}

function makeRunningGear(parent) {
  const temp = new THREE.Object3D();
  function batch(geometry, material, count) {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function place(mesh, index, x, y, z, angle, sx = 1, sy = 1, sz = 1) {
    temp.position.set(x, y, z);
    temp.rotation.z = angle;
    temp.scale.set(sx, sy, sz);
    temp.updateMatrix();
    mesh.setMatrixAt(index, temp.matrix);
  }
  const wheels = [
    ...[-1.38, -0.83, -0.28, 0.28, 0.83, 1.38].map((x) => [x, 0.387, 0.31]),
    [2.08, 0.72, 0.29],
    [-2.06, 0.76, 0.33],
  ];
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 20).rotateX(Math.PI / 2);
  const tire = batch(cylinder, MATERIALS.wheelRubber, 16);
  const hub = batch(cylinder, MATERIALS.wheelHub, 16);
  const bar = batch(new THREE.BoxGeometry(0.34, 0.07, 0.41), MATERIALS.hullCream, 16);
  const rollers = batch(cylinder, MATERIALS.accentYellow, 6);
  const pivots = batch(new THREE.BoxGeometry(0.43, 0.105, 0.15), MATERIALS.woodWarm, 12);
  const teeth = batch(new THREE.BoxGeometry(0.11, 0.08, 0.35), MATERIALS.trackShoe, 20);
  const links = 44;
  const shoe = batch(new THREE.BoxGeometry(0.19, 0.042, 0.48), MATERIALS.trackShoe, links * 2);
  const cleat = batch(new THREE.BoxGeometry(0.055, 0.038, 0.44), MATERIALS.accentYellow, links * 2);
  shoe.name = 'track-shoe';
  cleat.name = 'track-cleat';
  hub.name = 'wheel-hub';
  const movingParts = [bar, teeth, shoe, cleat];
  for (const mesh of movingParts) mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const { path, length } = treadPath();
  for (let side = 0; side < 2; side++) {
    const z = side ? HALF_TRACK : -HALF_TRACK;
    for (const [i, [x, y, r]] of wheels.entries()) {
      const index = side * wheels.length + i;
      if (i < 6) place(pivots, side * 6 + i, x + 0.12, y + 0.137, z * 0.81, 0.86);
      place(tire, index, x, y, z, 0, r, r, 0.37);
      place(hub, index, x, y, z, 0, r * 0.62, r * 0.62, 0.39);
      hub.setColorAt(index, new THREE.Color(i === 6 ? 0xff8066 : 0xffffff));
    }
    for (let i = 0; i < 3; i++) {
      place(rollers, side * 3 + i, (i - 1) * 1.05, i === 1 ? 0.934 : 0.96, z, 0, 0.12, 0.12, 0.24);
    }
  }

  let prevDistance,
    prevYaw,
    turn = 0;
  return (distance, yaw) => {
    if (prevYaw === yaw && prevDistance === distance) return;
    if (prevYaw !== undefined) {
      const angle = yaw - prevYaw;
      turn += Math.atan2(Math.sin(angle), Math.cos(angle));
    }
    prevYaw = yaw;
    prevDistance = distance;
    for (let side = 0; side < 2; side++) {
      const z = side ? HALF_TRACK : -HALF_TRACK;
      const travel = distance + turn * z;
      for (let i = 0; i < wheels.length; i++) {
        const [x, y, r] = wheels[i];
        place(bar, side * wheels.length + i, x, y, z, -travel / r);
      }
      for (let i = 0; i < 10; i++) {
        const a = (i * TAU) / 10 - travel / 0.33;
        place(
          teeth,
          side * 10 + i,
          -2.06 + Math.cos(a) * 0.3,
          0.76 + Math.sin(a) * 0.3,
          z,
          a + Math.PI / 2
        );
      }
      const spacing = length / links;
      const phase = ((-travel % spacing) + spacing) % spacing;
      // Near a full link the last sample can round beyond the closed path.
      // Use its equivalent first sample at the seam, including after resets.
      const offset = spacing - phase < Number.EPSILON * length ? 0 : phase;
      let segment = 0;
      for (let i = 0; i < links; i++) {
        const s = offset + i * spacing;
        while (path[segment + 1].at < s) segment++;
        const a = path[segment],
          b = path[segment + 1];
        const t = (s - a.at) / (b.at - a.at);
        const x = a.x + t * (b.x - a.x);
        const y = a.y + t * (b.y - a.y);
        place(shoe, side * links + i, x, y, z, a.angle);
        place(
          cleat,
          side * links + i,
          x + 0.034 * Math.sin(a.angle),
          y - 0.034 * Math.cos(a.angle),
          z,
          a.angle
        );
      }
    }
    for (const mesh of movingParts) mesh.instanceMatrix.needsUpdate = true;
  };
}

function makeSteam(parent) {
  const geometry = new THREE.SphereGeometry(0.11, 10, 8);
  const steam = Array.from({ length: 6 }, () => {
    const material = MATERIALS.cloudWhite.clone();
    material.transparent = true;
    material.depthWrite = false;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.visible = false;
    parent.add(mesh);
    return { mesh, origin: new THREE.Vector3(), age: 1 };
  });
  const inverse = new THREE.Quaternion();
  let cooldown = 0,
    next = 0;
  return (speed, dt) => {
    cooldown -= dt;
    if (speed > 0.25 && cooldown <= 0) {
      const puff = steam[next];
      next = (next + 1) % steam.length;
      puff.origin
        .set(-1.92, CHASSIS + 0.96, -0.56)
        .applyQuaternion(parent.quaternion)
        .add(parent.position);
      puff.age = 0;
      cooldown = 0.14;
    }
    inverse.copy(parent.quaternion).invert();
    for (const puff of steam) {
      puff.age += dt;
      const t = puff.age / 0.78;
      puff.mesh.visible = t < 1 && puff.origin.distanceToSquared(parent.position) < 36;
      if (!puff.mesh.visible) continue;
      puff.mesh.position.copy(puff.origin).sub(parent.position);
      puff.mesh.position.y += 0.66 * t;
      puff.mesh.position.applyQuaternion(inverse);
      puff.mesh.scale.setScalar(0.64 + 1.42 * t);
      puff.mesh.material.opacity = 0.82 * (1 - t);
    }
  };
}

export function createTank() {
  const root = new THREE.Group();
  const { flag, mascot } = makeBody(root);
  const tracks = makeRunningGear(root);
  const steam = makeSteam(root);
  tracks(0, 0);

  function update(player, time, dt) {
    const { x, y, z, yaw, pitch, roll, speed, distance } = player;
    root.position.set(x, y, z);
    root.rotation.set(roll, yaw, pitch, 'YZX');
    tracks(distance, yaw);
    const motion = Math.min(1, speed / 3);
    mascot.position.y = 0.92 + Math.abs(Math.sin(time * 9)) * 0.055 * motion;
    mascot.rotation.z = Math.sin(time * 6) * 0.08;
    mascot.rotation.y = -0.35 + 0.3 * Math.sin(time * 1.32);
    flag.rotation.z = (0.028 + motion * 0.055) * Math.sin(time * 12) + motion * 0.17;
    flag.rotation.x = Math.cos(time * 10) * 0.05;
    steam(speed, dt);
  }
  return { root, update };
}
