import { box, gap, hides, penetration } from './boxes.mjs';
import { createTank } from '../src/tank.js';
import { bridge } from '../src/bridge.js';
import { creek } from '../src/creek.js';
import { makeCamera } from '../src/camera.js';
import { dt } from '../src/physics.js';
import { bridgeStart as createGame, step, whistle } from '../src/simulation.js';
import { approachBridge } from './trail-drive.mjs';
import { hedgePass } from './hedge-route.mjs';
import { edgePass } from './detour-edges.mjs';
import { gateArt } from '../src/gate-art.js';
import { mat } from '../src/kit.js';
import { retreatRun, retreats } from './retreat.mjs';
import { riverRun } from './river-contacts.mjs';
import { dockApproach } from './dock-approach.mjs';
import { meadow } from '../src/meadow.js';
import { ferry } from '../src/ferry.js';
import { levels } from '../src/levels.js';

const screens = [
  [1366, 768],
  [1920, 1080],
  [390, 844],
  [844, 390],
];
const limits = { lane: 0.01, forbidden: 0.002, hover: 0.04, blockedHubs: 0 };
const plans = [
  [
    'exit-424',
    1,
    [
      ['s', 90],
      ['d', 424],
      ['', 180],
    ],
  ],
  [
    'exit-460',
    1,
    [
      ['s', 90],
      ['d', 460],
      ['', 180],
    ],
  ],
  [
    'rebound',
    1,
    [
      ['d', 447],
      ['', 90],
      ['a', 60],
      ['s', 60],
      ['d', 91],
      ['', 130],
    ],
  ],
  [
    'reverse',
    1,
    [
      ['d', 520],
      ['a', 204],
      ['s', 56],
      ['d', 162],
      ['', 160],
    ],
  ],
  [
    'diagonal',
    1,
    [
      ['d', 388],
      ['ds', 54],
      ['', 140],
      ['aw', 76],
      ['ds', 108],
      ['', 180],
    ],
  ],
  [
    'far-edge',
    1,
    [
      ['dw', 680],
      ['a', 570],
    ],
  ],
  [
    'seesaw',
    2,
    [
      ['s', 75],
      ['d', 660],
      ['', 110],
      ['a', 550],
    ],
  ],
  [
    'seesaw-turn',
    2,
    [
      ['dw', 264],
      ['ds', 196],
      ['dw', 320],
      ['as', 650],
    ],
  ],
  [
    'ramp-turn',
    3,
    [
      ['d', 104],
      ['w', 190],
      ['d', 440],
      ['call', 1],
      ['s', 220],
      ['', 1150],
    ],
  ],
  [
    'ramp-lift',
    3,
    [
      ['w', 190],
      ['d', 440],
      ['call', 1],
      ['s', 220],
      ['', 1070],
    ],
  ],
];
const round = (n) => +n.toFixed(6);
function requireProbe(condition, reason) {
  if (!condition) throw Error('Missing or invalid coverage: ' + reason);
}

function vehicleParts(tank) {
  const parts = [],
    hubs = [];
  const deck = tank.root.getObjectByName('duck-deck');
  parts.push(box(deck));
  for (const name of ['track-cleat', 'track-shoe']) {
    const mesh = tank.root.getObjectByName(name);
    requireProbe(mesh?.count === 88, name);
    for (let i = 0; i < mesh.count; i++) parts.push(box(mesh, i));
  }
  const hub = tank.root.getObjectByName('wheel-hub');
  requireProbe(hub?.count === 16, 'wheel hubs');
  for (let i = 8; i < 14; i++) hubs.push(box(hub, i));
  return { parts, hubs };
}

function collect(root, tank, level) {
  const boards = [];
  const { parts, hubs } = vehicleParts(tank);
  root.traverse((o) => {
    if (!o.isMesh || !o.parent.name || ![mat.boards, mat.woodWarm].includes(o.material)) return;
    if (!o.isInstancedMesh) boards.push(box(o));
    else for (let i = 0; i < o.count; i++) boards.push(box(o, i));
  });
  const foreground = boards.filter((b) => b.name.startsWith('duck-'));
  requireProbe(boards.length === [0, 28, 50, 20][level], 'planks in chapter ' + level);
  requireProbe(foreground.length === [0, 14, 16, 0][level], 'foreground in chapter ' + level);
  return { boards, parts, hubs, foreground };
}

function run([id, level, keys]) {
  const g = createGame(level),
    tank = createTank(),
    root = new THREE.Group();
  const animate = (level === 3 ? creek : bridge)(root, g.level);
  const { boards, parts, hubs, foreground } = collect(root, tank, level);
  const cameras = screens.map(([width, height]) => {
    const rig = makeCamera();
    rig.camera.aspect = width / height;
    rig.camera.updateProjectionMatrix();
    return { ...rig, width };
  });
  const r = {
    id,
    level,
    keys,
    ticks: 0,
    depth: 0,
    blocked: 0,
    failedTicks: 0,
    pairs: {},
    hiddenTicks: 0,
    supportedTicks: 0,
    maxGap: 0,
    longestFailure: 0,
  };
  let consecutive = 0;
  const pose = () => ({
    tick: r.ticks,
    x: round(g.player.x),
    z: round(g.player.z),
    y: round(g.player.y),
    yaw: round(g.player.yaw),
    pitch: round(g.player.pitch),
    tilt: round(g.tilt),
  });
  let inExit = 0;
  const eyePoint = new THREE.Vector3();
  for (const [input, n] of keys)
    for (let i = 0; i < n; i++) {
      if (input === 'call') whistle(g);
      step(
        g,
        Number(input.includes('d')) - Number(input.includes('a')),
        Number(input.includes('s')) - Number(input.includes('w'))
      );
      r.ticks++;
      const p = g.player;
      if (p.x > 3.6 && p.x < 6.5) inExit++;
      animate(g, dt);
      tank.update(p, g.time, dt);
      root.updateMatrixWorld(true);
      tank.root.updateMatrixWorld(true);
      for (const b of boards) b.update();
      let failed = false;
      const onBoard = level === 3 ? g.crossing : Math.abs(p.x) < 1.4;
      let clearance = Infinity;
      for (const part of parts) {
        part.update();
        for (const b of boards) {
          if (onBoard && part.name === 'track-cleat' && !b.name.startsWith('duck-')) {
            clearance = Math.min(clearance, gap(part, b));
          }
          const d = penetration(part, b);
          if (d < 1e-6) continue;
          const pair = part.name + '/' + b.name;
          if (!r.pairs[pair] || r.pairs[pair] < d) r.pairs[pair] = d;
          if (d > r.depth) {
            r.depth = d;
            r.deepest = { ...pose(), pair, part: part.index, plank: b.index };
          }
          if (d > (b.name.startsWith('duck-') ? limits.forbidden : limits.lane)) {
            failed = true;
            if (!r.firstContact) r.firstContact = { ...pose(), pair, depth: round(d) };
          }
        }
      }
      if (onBoard) {
        r.supportedTicks++;
        requireProbe(Number.isFinite(clearance), id + ' has no contact samples');
        if (clearance > r.maxGap) {
          r.maxGap = clearance;
          r.highest = { ...pose() };
        }
        if (clearance > limits.hover) failed = true;
      }
      let blocked = 0;
      for (const hub of hubs) hub.update();
      for (const { camera, frame, width } of cameras) {
        frame(g, dt, r.ticks === 1, 'playing');
        requireProbe(Number.isFinite(camera.position.lengthSq()), 'camera pose');
        let count = 0;
        for (const hub of hubs) {
          eyePoint.copy(hub.center).addScaledVector(hub.axes[2], hub.size[2]);
          if (foreground.some((b) => hides(camera.position, eyePoint, b))) count++;
        }
        blocked = Math.max(blocked, count);
        if (count > r.blocked) {
          r.blocked = count;
          r.obscured = { ...pose(), width };
        }
      }
      if (blocked) r.hiddenTicks++;
      if (failed || blocked > limits.blockedHubs) {
        r.failedTicks++;
        r.longestFailure = Math.max(r.longestFailure, ++consecutive);
      } else consecutive = 0;
    }
  if (level < 3) requireProbe(inExit >= 20, id + ' never visited the exit');
  else requireProbe(g.won && g.lift === g.level.height, 'lift did not finish');
  requireProbe(r.supportedTicks >= 50, id + ' did not traverse a support');
  r.depth = round(r.depth);
  r.maxGap = round(r.maxGap);
  for (const k in r.pairs) r.pairs[k] = round(r.pairs[k]);
  return r;
}
function trailRun(level, scenic = false, route = approachBridge) {
  const hedge = route === hedgePass;
  const edge = route === edgePass;
  const tank = createTank(),
    root = new THREE.Group();
  const { parts } = vehicleParts(tank);
  let animate, gates;
  const r = {
    id: (edge ? 'detour-edge-' : hedge ? 'hedge-pass-' : scenic ? 'detour-' : 'trail-') + level,
    level,
    ticks: 0,
    depth: 0,
    failedTicks: 0,
    observed: [],
  };
  // Include individual rendered leaves, ribbons and mill blades. Ignore the
  // flat painted arrows, gate slots and ground markings beneath the vehicle.
  const cache = new Map();
  const result = route(
    level,
    (g) => {
      if (!animate) {
        animate = gateArt(root, g.level);
        gates = root.children;
        requireProbe(gates.length === g.level.gates.length, 'road gates');
      }
      r.ticks++;
      const p = g.player;
      const index = gates.findIndex((o) => Math.abs(o.position.x - p.x) <= 5.1);
      if (index < 0) return;
      const gate = gates[index];
      animate(g, dt);
      root.updateMatrixWorld(true);
      tank.update(p, g.time, dt);
      tank.root.updateMatrixWorld(true);
      for (const part of parts) part.update();
      let worst = 0;
      gate.traverseVisible((mesh) => {
        if (!mesh.isMesh) return;
        if (!cache.has(mesh))
          cache.set(
            mesh,
            mesh.isInstancedMesh
              ? Array.from({ length: mesh.count }, (_, i) => box(mesh, i))
              : [box(mesh)]
          );
        for (const obj of cache.get(mesh)) {
          obj.update();
          if (obj.center.y + obj.ext.y < 0.055) continue;
          r.observed[index] = (r.observed[index] || 0) + 1;
          if (
            Math.abs(obj.center.x - p.x) > obj.ext.x + 3.1 ||
            Math.abs(obj.center.z - p.z) > obj.ext.z + 3.1
          )
            continue;
          for (const part of parts) {
            const d = penetration(part, obj);
            worst = Math.max(worst, d);
            if (d > r.depth) {
              r.depth = d;
              r.deepest = {
                tick: r.ticks,
                x: p.x,
                z: p.z,
                yaw: p.yaw,
                gate: index,
                object: gate.name,
                part: part.name,
              };
            }
          }
        }
      });
      if (worst > limits.forbidden) r.failedTicks++;
    },
    scenic
  );
  if (edge) {
    r.pass = result;
    if (!result.passed) r.coverageError = 'A detour blocked a clear lane or allowed a full pivot';
  } else if (hedge) {
    r.pass = result;
    if (!result.passed) r.coverageError = 'The flower hedge blocked a clear lane';
  }
  if (level === 4 && !edge) {
    r.visitedSquirrel = result.puzzle.friend >= 0;
    requireProbe(r.visitedSquirrel === scenic, r.id + ' squirrel detour');
  }
  requireProbe(
    // The opening bubble has already removed the hay before this approach.
    edge ? r.observed[result.index] > 0 : hedge ? r.observed[1] > 0 : gates.every((_, i) => r.observed[i] > 0),
    'road gate missed in ' + level
  );
  r.depth = round(r.depth);
  return r;
}

// A turn followed by a chapter reset can leave a fractional tread offset
// smaller than one ULP of the complete path. Exercise both sides of the seam.
function checkTreadSeam() {
  const tank = createTank();
  const p = createGame(1).player;
  const deltas = [0, 1e-16, -1e-16, 2e-16, -2e-16, 1e-12, -1e-12, 0];
  for (const distance of deltas) {
    tank.update({ ...p, distance }, 0, dt);
    for (const name of ['track-shoe', 'track-cleat']) {
      const parts = tank.root.getObjectByName(name);
      requireProbe(
        parts.count === 88 && parts.instanceMatrix.array.every(Number.isFinite),
        name + ' seam'
      );
    }
  }
  return deltas.length;
}

export function detourEdgeRuns() {
  return [4, 6].map((level) => trailRun(level, false, edgePass));
}

// The ferry checkpoint and the lawn beyond it still have grass under both
// tracks. Observe that grass and the actual sign, independent of steering.
export function dockRun(stick) {
  const level = levels[6];
  const scene = new THREE.Group(), dock = new THREE.Group();
  meadow(scene, level);
  const animate = ferry(dock, level);
  const tank = createTank(), { parts } = vehicleParts(tank);
  scene.updateMatrixWorld(true);
  const banks = [], posts = [];
  scene.traverse((mesh) => {
    if (!mesh.isMesh || mesh.material !== mat.meadowGrass || !mesh.geometry.type.startsWith('Box')) return;
    for (let i = 0; i < (mesh.isInstancedMesh ? mesh.count : 1); i++) {
      const b = box(mesh, mesh.isInstancedMesh ? i : -1).update();
      if (b.center.x < 0 && Math.abs(b.center.y + b.ext.y) < 1e-5) banks.push(b);
    }
  });
  const sign = dock.children.find((o) => o.position.x < -level.edge && o.position.z < -4);
  requireProbe(sign && banks.length >= 2, 'ferry lawn and sign');
  sign.traverseVisible((mesh) => {
    if (!mesh.isMesh) return;
    if (!mesh.isInstancedMesh) posts.push(box(mesh));
    else for (let i = 0; i < mesh.count; i++) posts.push(box(mesh, i));
  });
  requireProbe(posts.length > 1, 'ferry sign parts');
  const lip = Math.max(...banks.map((b) => b.center.x + b.ext.x));
  const r = {
    id: stick ? 'dock-stick' : 'dock-keys', level: 6, ticks: 0, supportedTicks: 0,
    failedTicks: 0, longestFailure: 0, maxGap: 0, depth: 0, overhang: 0,
  };
  let streak = 0;
  const { report } = dockApproach(stick, (g) => {
    r.ticks++;
    const p = g.player;
    if (p.x < -23) return; // the earlier strip belongs to trail-art
    r.supportedTicks++;
    tank.update(p, g.time, dt);
    tank.root.updateMatrixWorld(true);
    animate(g, dt);
    dock.updateMatrixWorld(true);
    for (const b of posts) b.update();
    const clearance = [Infinity, Infinity];
    let depth = 0, overhang = 0;
    for (const part of parts) {
      part.update();
      overhang = Math.max(overhang, part.center.x + part.ext.x - lip);
      for (const b of posts) depth = Math.max(depth, penetration(part, b));
      if (part.name !== 'track-cleat') continue;
      const side = Math.floor(part.index / 44);
      for (const b of banks) clearance[side] = Math.min(clearance[side], gap(part, b));
    }
    requireProbe(clearance.every(Number.isFinite), 'both treads on bank');
    r.maxGap = Math.max(r.maxGap, ...clearance);
    r.depth = Math.max(r.depth, depth);
    r.overhang = Math.max(r.overhang, overhang);
    if (depth > limits.forbidden || overhang > limits.forbidden || Math.max(...clearance) > limits.hover) {
      r.firstFailure ??= { tick: r.ticks, x: p.x, z: p.z, yaw: p.yaw, depth, overhang, clearance };
      r.failedTicks++;
      r.longestFailure = Math.max(r.longestFailure, ++streak);
    } else streak = 0;
  });
  r.pass = report;
  requireProbe(r.supportedTicks > 500, 'ferry approach');
  if (!report.passed) r.coverageError = 'Ferry lawn forced a heading, blocked the diagonal or prevented re-entry';
  return r;
}

export function audit() {
  const seamSamples = checkTreadSeam();
  const runs = [
    ...plans.map(run),
    ...retreats.map(retreatRun),
    trailRun(1, false, hedgePass),
    ...detourEdgeRuns(),
    dockRun(false),
    dockRun(true),
    ...[1, 2, 3, 4, 5, 6].flatMap((level) => [trailRun(level), trailRun(level, true)]),
    ...[4, 5, 6].map((level) => riverRun(level, limits, screens, vehicleParts)),
  ];
  return {
    screens,
    limits,
    seamSamples,
    runs,
    failures: runs.filter((r) => r.failedTicks || r.coverageError).map((r) => r.id),
  };
}
