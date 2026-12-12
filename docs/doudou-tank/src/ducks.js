import { makeStorybookMat } from './paint.js';

// Bake each moving part into one indexed mesh. All three share the same toon ramp.
const plumage = makeStorybookMat(0xffffff, true);
plumage.vertexColors = true;

function part(parent, x, y, z, paint) {
  const positions = [], normals = [], colors = [], indices = [];
  function oval(hex, x, y, z, rx, ry, rz, tilt = 0, segments = 12) {
    const g = new THREE.SphereGeometry(1, segments, Math.max(6, Math.round(segments * .7)));
    g.scale(rx, ry, rz).rotateZ(tilt).translate(x, y, z);
    const c = new THREE.Color(hex);
    const start = positions.length / 3;
    for (const index of g.index.array) indices.push(start + index);
    positions.push(...g.attributes.position.array);
    normals.push(...g.attributes.normal.array);
    for (let k = 0; k < g.attributes.position.count; k++) colors.push(c.r, c.g, c.b);
    g.dispose();
  }
  paint(oval);
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  for (const [name, data] of Object.entries({ position: positions, normal: normals, color: colors })) {
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(data, 3));
  }
  const mesh = new THREE.Mesh(geometry, plumage);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

const yellow = 0xffd438, honey = 0xffb428, lemon = 0xffe265, orange = 0xff772b;
const sides = [-1, 1];

export function createDuck(i) {
  const root = new THREE.Group();
  const size = [1, .97, .91][i];
  root.scale.setScalar(size);

  const body = part(root, 0, .36, 0, oval => {
    oval(yellow, -.044, 0, 0, .39, .284, .32, 0, 24);
    oval(0xffe978, .08, -.026, 0, .291, .239, .28, 0, 16);
    oval(yellow, -.367, .105, 0, .14, .076, .108, -.63);
    // The front duck wears a coral scarf tied behind its neck.
    if (i === 0) {
      oval(0xed5940, .112, .18, 0, .265, .071, .263, -.11, 20);
      oval(0xe25335, -.174, .188, .08, .152, .05, .068, .27);
      oval(0xff7758, -.141, .187, .133, .099, .055, .055, -.44);
    }
  });

  const head = part(body, .14, .363, 0, oval => {
    oval(yellow, 0, 0, 0, .309, .304, .318, 0, 24);
    for (const s of sides) oval(0xff9b54, .125, -.07, .276 * s, .065, .036, .021);
    oval(orange, .298, -.048, 0, .127, .048, .124, -.02, 16);
    if (i === 0) {
      oval(honey, -.028, .294, 0, .038, .086, .038, .7);
      oval(lemon, .026, .3, 0, .032, .075, .035, .31);
    } else if (i === 1) {
      // A small blossom just behind the ear.
      for (let n = 0; n < 5; n++) {
        const a = n * Math.PI * .4;
        oval(0xfffce0, -.078 + .064 * Math.cos(a), .21 + .064 * Math.sin(a), .23, .061, .041, .038, a);
      }
      oval(0xff8057, -.078, .21, .262, .051, .051, .038);
    } else {
      oval(0x53a75f, -.075, .334, 0, .097, .042, .052, -.54);
      oval(0x81bb49, .046, .322, 0, .076, .04, .048, .45);
    }
  });

  const eyes = part(head, 0, .025, 0, oval => {
    for (const s of sides) {
      oval(0x39251d, .21, 0, s * .228, .043, .057, .044);
      oval(0xfffbe5, .229, .022, s * .26, .015, .015, .015, 0, 8);
    }
  });
  const jaw = part(head, .239, -.073, 0, oval => {
    oval(0xec6225, .053, -.013, 0, .109, .033, .111, -.05);
  });
  const wings = sides.map(s => part(body, -.023, .15, s * .246, oval => {
    oval(lemon, -.062, -.134, s * .05, .207, .133, .072, -.15, 16);
    oval(0xffe77b, -.164, -.177, s * .049, .113, .06, .045, .05);
  }));
  const feet = sides.map(s => part(root, 0, .046, s * .127, oval => {
    oval(orange, .03, 0, 0, .122, .046, .086);
    oval(orange, -.015, .054, 0, .046, .091, .05);
  }));

  let phase = i * 1.94, walking = 0, attention = 0;
  function update(duck, time, dt) {
    const { x, y, z, yaw, speed, waiting, cheer, call } = duck;
    root.position.set(x, y, z);
    root.rotation.y = yaw;
    const gain = 1 - Math.exp(-15 * dt);
    walking += (Math.min(1, speed * 1.65) - walking) * gain;
    attention += ((waiting ? 1 : 0) - attention) * gain;
    phase = (phase + Math.min(23, speed * (7.4 + i * .4)) * dt) % (2 * Math.PI);
    const step = Math.sin(phase);
    const idle = time * (2.8 - i * .2) + i * 2.1;
    const look = attention * Math.max(0, Math.sin(idle * .74));
    // Stagger replies and land every hop on both feet.
    const reply = Math.sin(Math.PI * Math.min(1, Math.max(0, (1 - call - i * .09) * 1.7)));
    const joy = Math.sin(Math.PI * cheer);
    const hop = joy * Math.abs(Math.sin(cheer * Math.PI * 2)) * [.18, .216, .136][i] + reply * .052;
    const bob = Math.abs(step) * .049 * walking + .008 * Math.sin(idle);
    body.position.y = .36 + bob + hop;
    body.rotation.x = step * .115 * walking;
    body.rotation.z = -.069 * walking + .041 * joy + .026 * Math.sin(idle);
    head.position.y = .363 + .034 * (reply + look) - (i === 2 ? .025 : 0);
    head.rotation.z = .21 * reply + .079 * joy + .058 * Math.sin(idle) + look * (i === 2 ? -.14 : .15);
    head.rotation.x = (i === 1 ? .37 : -.21) * look - body.rotation.x * .5;
    head.rotation.y = .28 * Math.sin(idle * .69) * attention - .23 * reply;
    eyes.scale.y = 1 - .89 * Math.pow(Math.max(0, Math.cos(idle * .74 + 1.73)), i === 2 ? 83 : 157);
    jaw.rotation.z = -.48 * (reply + joy * .55) * (.5 + .5 * Math.cos(time * 26 + i));
    const flutter = (reply * .73 + joy) * (.72 + .28 * Math.sin(time * 25 + i));
    for (let n = 0; n < 2; n++) {
      const s = sides[n];
      wings[n].rotation.x = -s * (flutter + walking * .124 + .054 * Math.sin(idle));
      wings[n].rotation.z = -.17 * walking * s * step - flutter * .18;
      feet[n].position.x = s * step * walking * .118;
      feet[n].position.y = .046 + hop + Math.max(0, s * Math.cos(phase)) * .068 * walking;
      feet[n].rotation.z = .19 * s * step * walking;
    }
  }
  return { root, update };
}
