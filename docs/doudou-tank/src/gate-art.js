// Each mechanism is drawn in gate-local space. The road goes to the right,
// and its near edge is beside the path used by the ducklings.
import { add, batch, color, group, mat as M } from './kit.js';
import { hasDetour, bounds } from './trail.js';
import { flowers } from './meadow.js';

const PI = Math.PI;
const ocean = color(0x26768a),
  sky = color(0x68cce9),
  jade = color(0x36ce8b);
const clamp = (t) => Math.min(1, Math.max(0, t));

function badge(root, y, z, duck) {
  const sign = group(root, 0, y, z);
  sign.rotation.x = -0.43;
  add(sign, 'post', M.brown, 0, 0, 0, 0.69, 0.15, 0.69, 0, PI / 2);
  add(sign, 'post', M.boards, 0, 0, 0.06, 0.65, 0.15, 0.65, 0, PI / 2);
  add(sign, 'post', M.hullCream, 0, 0, 0.12, 0.57, 0.06, 0.57, 0, PI / 2);
  if (duck) {
    add(sign, 'oval', M.duckYellow, -0.09, -0.13, 0.16, 0.32, 0.22, 0.11);
    add(sign, 'oval', M.duckYellow, 0.07, 0.12, 0.19, 0.225, 0.221, 0.11);
    add(sign, 'oval', M.accentYellow, -0.12, -0.135, 0.259, 0.16, 0.082, 0.04, -0.18);
    add(sign, 'oval', M.duckBeak, 0.3, 0.08, 0.21, 0.13, 0.061, 0.056);
    add(sign, 'oval', M.trackShoe, 0.15, 0.16, 0.301, 0.041, 0.041, 0.02);
    for (let i = 0; i < 2; i++)
      add(
        sign,
        'box',
        M.berry,
        0.31 + i * 0.067,
        0.36 - i * 0.09,
        0.17,
        0.113,
        0.037,
        0.02,
        1 - i * 0.65
      );
  } else {
    // Echo the F button, including the two smaller bubbles and opal rim.
    for (const [x, y, r] of [
      [-0.074, -0.107, 0.312],
      [0.232, 0.223, 0.148],
      [-0.203, 0.32, 0.077],
    ]) {
      add(sign, 'oval', ocean, x, y, 0.158, r, r, 0.043);
      add(sign, 'oval', sky, x, y, 0.177, r * 0.89, r * 0.89, 0.091);
      add(
        sign,
        'oval',
        M.cloudWhite,
        x - r * 0.34,
        y + r * 0.39,
        0.251,
        r * 0.128,
        r * 0.285,
        0.016,
        -0.85
      );
    }
    add(sign, 'oval', M.treeFoliageSakura, 0.025, -0.262, 0.252, 0.114, 0.037, 0.02, 0.54);
  }
  batch(sign);
  return sign;
}

// A rounded woven bundle, reused by every parcel and its two ribbon loops.
function roundedCube() {
  const shape = new THREE.BoxGeometry(1, 1, 1, 6, 6, 6);
  const position = shape.attributes.position;
  const v = new THREE.Vector3(),
    inner = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    inner.copy(v).clampScalar(-1 / 3, 1 / 3);
    v.sub(inner)
      .setLength(1 / 6)
      .add(inner);
    position.setXYZ(i, v.x, v.y, v.z);
  }
  shape.computeVertexNormals();
  return shape;
}
const soft = roundedCube();

function hay(root) {
  const bundles = [];
  for (let i = 1; i < 5; i++) {
    const z = -7.42 + i * 1.745;
    const h = [1.48, 1.78, 1.59, 1.82, 1.47][i];
    const bale = group(root, 0, h / 2, z);
    const ribbon = [M.accentCoral, M.teal, M.accentCoral, M.blush, M.accentCoral][i];
    add(bale, soft, i % 2 ? M.accentYellow : M.ochre, 0, 0, 0, 1.22, h, 1.73);
    for (const s of [-1, 1]) {
      add(bale, soft, ribbon, 0, 0, s * 0.39, 1.25, h + 0.05, 0.16);
      add(bale, 'oval', ribbon, s * 0.173, h / 2 + 0.105, 0, 0.229, 0.099, 0.116, s * 0.4);
      for (let j = 0; j < 3; j++)
        add(
          bale,
          'box',
          M.sand,
          0.616 * s,
          0.29 - j * 0.26,
          -0.04 + 0.028 * j,
          0.021,
          0.039,
          0.37 - j * 0.04,
          0,
          0.13 * Math.cos(i + j)
        );
    }
    add(bale, 'oval', M.bright, 0, h / 2 + 0.056, 0, 0.1, 0.106, 0.132);
    batch(bale);
    bundles.push({ bale, h, z });
  }
  const stamp = badge(root, 1.26, 0.619, false);
  return (state, time) => {
    root.visible = state.open < 1;
    if (!root.visible) return;
    const t = state.open;
    stamp.position.y = 1.26 + 0.048 * Math.sin(time * 2.9) + t * 3;
    stamp.scale.setScalar(Math.max(0.001, 1 - 2 * t));
    bundles.forEach(({ bale, h, z }, i) => {
      const fly = clamp((t - 0.026 * Math.abs(i - 2)) * 1.1);
      const shrink = 1 - fly * (0.9 + 0.1 * fly);
      bale.position.set(
        fly * (1.5 + 3.4 * (i % 2) + 0.27 * i),
        h / 2 + (3.8 - i * 0.29) * fly + Math.sin(PI * fly) * (1.36 + 0.09 * i),
        z + (i - 2) * fly * 1.56
      );
      bale.scale.setScalar(Math.max(0.001, shrink));
      bale.rotation.z = fly * (i % 2 ? 2.7 : -2.2);
      bale.rotation.x = fly * (i - 2);
    });
  };
}

function hedge(root, gate) {
  const near = gate.targets[0] === 0;
  const [start, end] = bounds(gate);
  const n = near ? 5 : 4;
  for (let i = 0; i < n; i++) {
    const z = start + 0.53 + ((end - start - 1.06) * i) / (n - 1);
    const h = 0.65 + Math.sin(i * 1.6) * 0.09;
    add(root, 'oval', i % 2 ? M.leaf : M.treeFoliage1, 0, h - 0.09, z, 0.72, h + 0.035, 0.53);
    for (const side of [-1, 1]) {
      add(
        root,
        'oval',
        i % 2 ? M.treeFoliage2 : M.treeFoliage1,
        side * 0.43,
        h * 0.63,
        z,
        0.344,
        h * 0.72,
        0.46
      );
      flowers(root, 0.36 * side, z, i % 2 ? M.bright : M.blush, 1.2, 2 * h - 0.3);
      flowers(root, 0.64 * side, z + 0.19, i % 2 ? M.blush : M.bright, 0.8, h * 1.09);
    }
  }
  // Painted stepping marks lie flat in the passable half of the lane.
  const z = near ? -5.25 : -1.44;
  for (const x of [-1.3, 0, 1.3])
    for (const s of [-1, 1])
      add(root, 'box', M.hullCream, x, 0.003, z + 0.21 * s, 0.19, 0.006, 0.71, 0, 0, -s * 0.78);
  batch(root);
  return () => {};
}

function pedals(root, lane) {
  const pads = [];
  const prints = group(root);
  add(root, 'box', M.brown, -2.35, 0.005, lane, 3.9, 0.024, 1.03);
  for (let i = 0; i < 3; i++) {
    const x = -1.19 - 1.16 * i;
    const pad = add(root, 'box', M.boards, x, 0.019, lane, 1.12, 0.018, 0.96);
    // The three pads change colour as the queue reaches them, one at a time.
    pads.push(pad);
    add(prints, 'oval', M.bright, x - 0.056, 0.031, lane, 0.23, 0.008, 0.21);
    for (const s of [-1, 0, 1]) {
      add(
        prints,
        'oval',
        M.bright,
        x + 0.175 - 0.065 * Math.abs(s),
        0.031,
        lane + s * 0.197,
        0.174,
        0.008,
        0.081,
        0,
        0,
        -s * 0.53
      );
    }
  }
  batch(prints);
  return (pressure) =>
    pads.forEach((p, i) => {
      p.material = pressure * 3 >= i + 0.5 ? M.teal : M.boards;
    });
}

function vaneShape() {
  const outline = new THREE.Shape();
  outline.moveTo(-0.02, 0.03);
  outline.quadraticCurveTo(-0.4, 0.31, -0.36, 0.55);
  outline.lineTo(-0.2, 0.91);
  outline.quadraticCurveTo(0.15, 0.84, 0.26, 0.6);
  outline.lineTo(0.07, 0.1);
  outline.closePath();
  return new THREE.ExtrudeGeometry(outline, {
    depth: 0.038,
    bevelSize: 0.022,
    bevelThickness: 0.02,
    bevelSegments: 2,
    curveSegments: 5,
  });
}
const blade = vaneShape();
function pinwheel(gate, z) {
  const pivot = group(gate, -0.65, 1.65, z);
  pivot.rotation.set(-0.52, -0.65, 0, 'YXZ');
  const rotor = group(pivot);
  // The spindle sits on the back of the rail, clear of the turning sails.
  add(gate, 'box', M.woodWarm, 0.285, 1.24, z, 0.145, 1.02, 0.18);
  add(gate, 'post', M.brown, -0.16, 1.65, z, 0.089, 0.994, 0.089, PI / 2);
  for (let i = 0; i < 4; i++) {
    const turn = (PI * i) / 2;
    add(rotor, blade, i % 2 ? M.accentCoral : M.accentYellow, 0, 0, 0, 1, 1, 1, turn);
    add(
      rotor,
      'oval',
      M.hullCream,
      -0.47 * Math.sin(turn),
      0.47 * Math.cos(turn),
      0.052,
      0.061,
      0.195,
      0.028,
      turn + 0.27
    );
  }
  add(rotor, 'post', M.brown, 0, 0, 0.045, 0.211, 0.16, 0.211, 0, PI / 2);
  add(rotor, 'oval', M.bright, 0, 0, 0.143, 0.157, 0.157, 0.095);
  batch(rotor);
  const sails = rotor.children.filter((o) => o.geometry === blade);
  const colors = sails.map((o) => o.material);
  let turn = 0;
  return (lit, dt, time) => {
    if (lit) turn += dt * 5.4;
    else turn = 0;
    rotor.rotation.z = 0.77 + turn + Math.sin(time * 2.4) * 0.097;
    sails.forEach((o, i) => {
      o.material = lit ? (i ? jade : M.teal) : colors[i];
    });
  };
}

function barrier(root, level, gate) {
  const door = group(root);
  const call = gate.kind === 'call';
  const press = call ? pedals(root, Math.max(2.1, level.lane)) : null;
  const mills = call ? [] : gate.targets.map((z) => pinwheel(door, z));
  const paint = call ? M.teal : M.accentCoral;
  for (const z of [gate.detour ? -7.07 : -8.06, -3.75, call ? 0.04 : 0.5]) {
    if (gate.detour && z < -7) {
      add(door, 'box', M.woodWarm, 0, 0.56, z, 0.55, 1.12, 0.51);
      add(door, 'box', M.hullCream, 0, 1.13, z, 0.6, 0.1, 0.59);
      continue;
    }
    add(door, 'box', M.woodWarm, 0, 0.96, z, 0.55, 1.92, 0.51);
    add(door, 'box', M.hullCream, 0, 1.79, z, 0.62, 0.19, 0.61);
    add(door, 'post', paint, 0, 1.95, z, 0.35, 0.19, 0.35);
    add(door, 'oval', paint, 0, 2.03, z, 0.33, 0.159, 0.33);
    add(door, 'oval', M.accentYellow, 0, 2.22, z, 0.108, 0.123, 0.108);
  }
  if (!hasDetour(gate)) {
    // A visible continuation to the treeline marks the closed end of the lawn.
    for (const z of [-12.18, -16.3]) {
      add(door, 'box', M.woodWarm, 0, 0.82, z, 0.47, 1.64, 0.47);
      add(door, 'post', paint, 0, 1.71, z, 0.33, 0.18, 0.33);
      for (const y of [0.44, 1.04]) {
        add(door, 'box', M.boards, 0, y, z + 2.06, 0.31, 0.32, 4.12);
        for (let i = 0; i < 6; i++)
          add(
            door,
            'box',
            i % 2 ? M.hullCream : paint,
            -0.17,
            y,
            z + 0.34 + i * 0.685,
            0.04,
            0.32,
            0.68
          );
      }
    }
    add(root, 'box', M.shadow, 0, 0, -12.3, 0.82, 0.008, 8.4);
  }
  const offset = call ? 0 : 0.124;
  const center = gate.detour ? -3.25 : -3.75;
  const span = gate.detour ? 8.09 : 9.09;
  for (const y of call ? [0.49, 1.13] : [0.36, 0.91]) {
    add(door, 'box', M.boards, offset, y, center, 0.27, 0.37, span);
    for (let j = 0; j < (gate.detour ? 11 : 12); j++) {
      const z = (gate.detour ? -6.89 : -7.75) + j * 0.73;
      if (y > 0.8)
        add(door, 'box', j % 2 ? M.hullCream : paint, offset, y + 0.2, z, 0.364, 0.056, 0.715);
      for (const side of [-1, 1])
        add(
          door,
          'box',
          j % 2 ? M.hullCream : paint,
          offset + side * 0.143,
          y,
          z,
          0.034,
          0.375,
          0.71,
          0,
          -0.34
        );
    }
  }
  // The slate channel remains in the grass after the portcullis descends.
  add(root, 'box', M.shadow, 0, 0, center, 0.82, 0.008, span + 0.21);
  for (const s of [-1, 1])
    add(root, 'box', M.stairStone, s * 0.4, 0.002, center, 0.083, 0.009, span + 0.23);
  if (call) badge(door, 1.72, 0.638, true);
  batch(door);
  return (state, time, dt) => {
    press?.(state.pressure);
    const t = clamp(state.open * 1.2);
    door.position.y = -2.97 * t * t * (3 - 2 * t);
    door.visible = t < 1;
    if (door.visible) mills.forEach((spin, i) => spin(state.lit[i], dt, time));
  };
}

export function gateArt(scene, level) {
  const obstacles = level.gates.map((gate) => {
    const root = group(scene, gate.x);
    root.name = 'trail-' + gate.kind;
    const animate =
      gate.kind === 'hay'
        ? hay(root)
        : gate.kind === 'hedge'
          ? hedge(root, gate)
          : barrier(root, level, gate);
    return { root, animate };
  });
  return (g, dt = 0) => {
    obstacles.forEach(({ root, animate }, i) => {
      root.visible = Math.abs(root.position.x - g.player.x) < 25;
      if (root.visible) animate(g.gates[i], g.time, dt);
    });
  };
}
