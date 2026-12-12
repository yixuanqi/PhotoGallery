import { makeStorybookMat } from './paint.js';

// Bake each moving part into one indexed mesh. All three share the same toon ramp.
const plumage = makeStorybookMat(0xffffff, true);
plumage.vertexColors = true;

function part(parent, x, y, z, paint) {
  const positions = [],
    normals = [],
    colors = [],
    indices = [];
  function oval(hex, x, y, z, rx, ry, rz, tilt = 0, segments = 12) {
    const g = new THREE.SphereGeometry(1, segments, Math.max(6, Math.round(segments * 0.7)));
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

const yellow = 0xffd438,
  honey = 0xffb428,
  lemon = 0xffe265,
  orange = 0xff772b;
const sides = [-1, 1];

export function createDuck(i) {
  const root = new THREE.Group();
  const size = [1, 0.97, 0.91][i];
  root.scale.setScalar(size);

  const body = part(root, 0, 0.36, 0, (oval) => {
    oval(yellow, -0.044, 0, 0, 0.39, 0.284, 0.32, 0, 24);
    oval(0xffe978, 0.08, -0.026, 0, 0.291, 0.239, 0.28, 0, 16);
    oval(yellow, -0.367, 0.105, 0, 0.14, 0.076, 0.108, -0.63);
    // The front duck wears a coral scarf tied behind its neck.
    if (i === 0) {
      oval(0xed5940, 0.112, 0.18, 0, 0.265, 0.071, 0.263, -0.11, 20);
      oval(0xe25335, -0.174, 0.188, 0.08, 0.152, 0.05, 0.068, 0.27);
      oval(0xff7758, -0.141, 0.187, 0.133, 0.099, 0.055, 0.055, -0.44);
    }
  });

  const head = part(body, 0.14, 0.363, 0, (oval) => {
    oval(yellow, 0, 0, 0, 0.309, 0.304, 0.318, 0, 24);
    for (const s of sides) oval(0xff9b54, 0.125, -0.07, 0.276 * s, 0.065, 0.036, 0.021);
    oval(orange, 0.298, -0.048, 0, 0.127, 0.048, 0.124, -0.02, 16);
    if (i === 0) {
      oval(honey, -0.028, 0.294, 0, 0.038, 0.086, 0.038, 0.7);
      oval(lemon, 0.026, 0.3, 0, 0.032, 0.075, 0.035, 0.31);
    } else if (i === 1) {
      // A small blossom just behind the ear.
      for (let n = 0; n < 5; n++) {
        const a = n * Math.PI * 0.4;
        oval(
          0xfffce0,
          -0.078 + 0.064 * Math.cos(a),
          0.21 + 0.064 * Math.sin(a),
          0.23,
          0.061,
          0.041,
          0.038,
          a
        );
      }
      oval(0xff8057, -0.078, 0.21, 0.262, 0.051, 0.051, 0.038);
    } else {
      oval(0x53a75f, -0.075, 0.334, 0, 0.097, 0.042, 0.052, -0.54);
      oval(0x81bb49, 0.046, 0.322, 0, 0.076, 0.04, 0.048, 0.45);
    }
  });

  const eyes = part(head, 0, 0.025, 0, (oval) => {
    for (const s of sides) {
      oval(0x39251d, 0.21, 0, s * 0.228, 0.043, 0.057, 0.044);
      oval(0xfffbe5, 0.229, 0.022, s * 0.26, 0.015, 0.015, 0.015, 0, 8);
    }
  });
  const jaw = part(head, 0.239, -0.073, 0, (oval) => {
    oval(0xec6225, 0.053, -0.013, 0, 0.109, 0.033, 0.111, -0.05);
  });
  const wings = sides.map((s) =>
    part(body, -0.023, 0.15, s * 0.246, (oval) => {
      oval(lemon, -0.062, -0.134, s * 0.05, 0.207, 0.133, 0.072, -0.15, 16);
      oval(0xffe77b, -0.164, -0.177, s * 0.049, 0.113, 0.06, 0.045, 0.05);
    })
  );
  const feet = sides.map((s) =>
    part(root, 0, 0.046, s * 0.127, (oval) => {
      oval(orange, 0.03, 0, 0, 0.122, 0.046, 0.086);
      oval(orange, -0.015, 0.054, 0, 0.046, 0.091, 0.05);
    })
  );
  for (const foot of feet) foot.name = 'duck-foot';

  let phase = i * 1.94,
    walking = 0,
    attention = 0,
    curious = 0;
  function update(duck, time, dt) {
    const { x, y, z, yaw, speed, waiting, cheer, call } = duck;
    root.position.set(x, y, z);
    root.rotation.y = yaw;
    const gain = 1 - Math.exp(-15 * dt);
    walking += (Math.min(1, speed * 1.65) - walking) * gain;
    attention += ((waiting ? 1 : 0) - attention) * gain;
    curious += ((duck.lookFlowers || 0) - curious) * gain;
    phase = (phase + Math.min(23, speed * (7.4 + i * 0.4)) * dt) % (2 * Math.PI);
    const step = Math.sin(phase);
    const idle = time * (2.8 - i * 0.2) + i * 2.1;
    const look = attention * Math.max(0, Math.sin(idle * 0.74));
    // Stagger replies and land every hop on both feet.
    const reply = Math.sin(Math.PI * Math.min(1, Math.max(0, (1 - call - i * 0.09) * 1.7)));
    const joy = Math.sin(Math.PI * cheer);
    const hop = joy * Math.abs(Math.sin(cheer * Math.PI * 2)) * [0.18, 0.216, 0.136][i] + reply * 0.052;
    const bob = Math.abs(step) * 0.049 * walking + 0.008 * Math.sin(idle);
    body.position.y = 0.36 + bob + hop;
    body.rotation.x = step * 0.115 * walking;
    body.rotation.z = -0.069 * walking + 0.041 * joy + 0.026 * Math.sin(idle);
    head.position.y = 0.363 + 0.034 * (reply + look) - (i === 2 ? 0.025 : 0);
    head.rotation.z = 0.21 * reply + 0.079 * joy + 0.058 * Math.sin(idle) + look * (i === 2 ? -0.14 : 0.15);
    head.rotation.x = (i === 1 ? 0.37 : -0.21) * look - body.rotation.x * 0.5;
    head.rotation.y = 0.28 * Math.sin(idle * 0.69) * attention - 0.23 * reply;
    // White Blossom peers towards the flowers before her friends join in.
    head.rotation.y += curious * Math.cos(yaw) * (0.71 + 0.12 * Math.sin(idle));
    head.rotation.z += Math.abs(curious) * (0.23 + 0.08 * Math.sin(idle * 1.7));
    head.position.x = 0.14 + Math.abs(curious) * 0.063;
    eyes.scale.y = 1 - 0.89 * Math.pow(Math.max(0, Math.cos(idle * 0.74 + 1.73)), i === 2 ? 83 : 157);
    jaw.rotation.z = -0.48 * (reply + joy * 0.55) * (0.5 + 0.5 * Math.cos(time * 26 + i));
    const song = duck.sing || 0;
    const note = song * (0.7 + 0.3 * Math.sin(time * 16 - i));
    head.rotation.z += 0.27 * note;
    jaw.rotation.z -= 0.72 * note;
    const flutter = (reply * 0.73 + joy + song * 1.08) * (0.72 + 0.28 * Math.sin(time * 25 + i));
    for (let n = 0; n < 2; n++) {
      const s = sides[n];
      wings[n].rotation.x = -s * (flutter + walking * 0.124 + 0.054 * Math.sin(idle));
      wings[n].rotation.z = -0.17 * walking * s * step - flutter * 0.18;
      feet[n].position.x = s * step * walking * 0.118;
      feet[n].position.y = 0.046 + hop + Math.max(0, s * Math.cos(phase)) * 0.068 * walking;
      feet[n].rotation.z = 0.19 * s * step * walking;
    }
  }
  return { root, update };
}
