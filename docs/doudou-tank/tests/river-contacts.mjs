// Exercise the three river crossings through the same whistle, bubble and
// driving inputs as play. The support measurements come from world matrices,
// never the height or collision functions used to move the vehicle.
import { box, gap, hides, penetration } from './boxes.mjs';
import { top, footHeight } from './retreat.mjs';
import { mat } from '../src/kit.js';
import { createTank } from '../src/tank.js';
import { createDuck } from '../src/ducks.js';
import { makeCamera } from '../src/camera.js';
import { meadow } from '../src/meadow.js';
import { forest } from '../src/forest.js';
import { waterworks } from '../src/waterworks.js';
import { ferry } from '../src/ferry.js';
import { bridgeStart, step, whistle } from '../src/simulation.js';
import { blow } from '../src/trail.js';
import { dt } from '../src/physics.js';

const inventory = {
  4: { build: forest, spans: [['forest-left', 8], ['forest-right', 8]] },
  5: { build: waterworks, spans: [['canal-bridge', 18]] },
  6: { build: ferry, spans: [['reed-raft', 10]] },
};

function boxes(root, include) {
  const result = [];
  root.traverse((mesh) => {
    if (!mesh.isMesh || !include(mesh)) return;
    for (let i = 0; i < (mesh.isInstancedMesh ? mesh.count : 1); i++) {
      const b = box(mesh, mesh.isInstancedMesh ? i : -1);
      b.mesh = mesh;
      if (root.name) b.name = root.name;
      result.push(b);
    }
  });
  return result;
}

function phaseName(g) {
  const q = g.puzzle;
  if (q.phase) return q.phase;
  if (g.checkpoint) return 'cross';
  if (g.level.id === 4) return q.open ? 'lower' : q.press ? 'sink' : 'push';
  return q.locked ? 'lock' : q.level > q.target ? 'drain' : 'fill';
}

function play(g, inspect) {
  const { puzzle: q, level: l, player: p } = g;
  function press(key) {
    if (key === 'space') whistle(g);
    if (key === 'f') blow(g);
    step(g, Number(key === 'w') - Number(key === 's'), 0, true);
    inspect(key);
  }
  function until(done, key = '') {
    for (let i = 0; i < 1440; i++) {
      if (done()) return;
      press(key);
    }
    throw Error('Stalled river route ' + JSON.stringify([l.id, p.x, q, key]));
  }
  if (l.id === 4) {
    // Leave a partly pushed crate behind and come back to it.
    until(() => q.box > -11, 'w');
    until(() => p.x < -16.5, 's');
  }
  until(() => p.x > l.start + 0.2 && p.speed === 0, 'w');
  if (l.id === 6) {
    for (const next of ['wait', 'drive']) {
      press('space');
      until(() => q.phase === 'ready');
      press('f');
      until(() => q.phase === 'back');
      until(() => q.phase === next);
    }
  } else {
    if (l.id === 5) {
      // Overshoot the green band. The floating deck must descend before lock.
      for (let i = 0; i < 3; i++) {
        until(() => !g.bubble && !g.cooldown);
        press('f');
      }
      until(() => q.level > 0.39);
      until(() => q.level <= 0.2);
    }
    press('space');
    until(() => g.checkpoint === 1, 'w');
  }
  until(() => g.won, 'w');
}

export function riverRun(level, limits, screens, vehicleParts) {
  const g = bridgeStart(level);
  const { puzzle: q, level: l, player: p } = g;
  const r = {
    id: 'river-' + level, level, keys: [], ticks: 0, failedTicks: 0, longestFailure: 0,
    duckSamples: 0, boardSamples: 0, duckOnDeck: [0, 0, 0], supportedTicks: 0, movingTicks: 0, phases: {},
    depth: 0, blocked: 0, maxGap: 0, maxFootGap: 0, maxBodyGap: 0, maxStep: 0,
  };
  function requireSample(ok, label) {
    if (!ok) throw Error(r.id + ' tick ' + r.ticks + ' invalid coverage: ' + label);
  }
  const scene = new THREE.Group();
  meadow(scene, l);
  const animate = inventory[level].build(scene, l);
  scene.updateMatrixWorld(true);
  const isBlock = (o) => o.geometry.type.startsWith('Box');
  const banks = boxes(scene, (o) => isBlock(o) && o.material === mat.meadowGrass);
  requireSample(banks.length > 0, 'banks');
  for (const bank of banks) bank.update();
  const decks = inventory[level].spans.map(([name, count]) => {
    const group = scene.getObjectByName(name);
    requireSample(group, name);
    const boards = boxes(group, (o) => isBlock(o) && [mat.boards, mat.woodWarm].includes(o.material));
    requireSample(boards.length === count, name + ' inventory');
    return boards;
  });
  const boards = decks.flat();
  r.planks = boards.length;
  const crate = scene.getObjectByName('forest-crate');
  const walls = crate ? boxes(crate, isBlock) : [];
  if (level === 4) requireSample(walls.length === 15, 'crate walls');
  const tank = createTank();
  const { parts, hubs } = vehicleParts(tank);
  const ducks = g.ducks.map((_, i) => {
    const model = createDuck(i);
    const feet = model.root.children.filter((o) => o.name === 'duck-foot');
    requireSample(feet.length === 2, 'feet');
    return { ...model, feet };
  });
  const views = screens.map(([w, h]) => {
    const rig = makeCamera();
    rig.camera.aspect = w / h;
    rig.camera.updateProjectionMatrix();
    return { ...rig, width: w };
  });
  const eye = new THREE.Vector3();
  const previous = boards.map(() => new THREE.Vector3());
  let streak = 0;
  play(g, (key) => {
    r.ticks++;
    if (r.keys.at(-1)?.[0] !== key) r.keys.push([key, 0]);
    r.keys.at(-1)[1]++;
    const phase = phaseName(g);
    r.phases[phase] = (r.phases[phase] || 0) + 1;
    const pose = () => ({ tick: r.ticks, phase, x: p.x, y: p.y, z: p.z });
    let failed = false;
    function check(ok, reason) {
      if (ok) return;
      failed = true;
      r.firstFailure ??= { ...pose(), reason };
    }
    animate(g, dt);
    tank.update(p, g.time, dt);
    scene.updateMatrixWorld(true);
    tank.root.updateMatrixWorld(true);
    let move = 0;
    for (const [i, b] of boards.entries()) {
      b.update();
      for (let o = b.mesh; o; o = o.parent) check(o.visible, 'hidden deck');
      if (r.ticks > 1) move = Math.max(move, previous[i].distanceTo(b.center));
      previous[i].copy(b.center);
      const flat = b.axes[1].y > 0.999999;
      if (level !== 4 || g.checkpoint)
        check(flat && Math.abs(b.center.y + b.size[1] - (q.level ?? 0)) < 1e-5, 'deck height');
    }
    if (move > 1e-6) r.movingTicks++;
    r.maxStep = Math.max(r.maxStep, move);
    // The fastest motion is the empty return at 5.2 units/s.
    check(move <= 5.2 * dt + 1e-5, 'deck jumped');
    if (level === 4) {
      for (const wall of walls) wall.update();
      const maxY = Math.max(...walls.map((b) => b.center.y + b.ext.y));
      const minX = Math.min(...walls.map((b) => b.center.x - b.ext.x));
      check(Math.abs(minX - (q.box - 1.1)) < 1e-5, 'crate position');
      check(crate.visible === (q.press < 1) && (q.open === 0 || maxY < 0), 'crate clearance');
      for (const [i, deck] of decks.entries()) {
        const normal = deck[0].axes[1];
        if (!q.open) check((i ? 1 : -1) * normal.x > 0.5, 'raised leaf');
      }
    }
    // Check all seams, including the two banks and the middle joint, once
    // open. A moving raft only has to reach the bank at its current mooring.
    if (level === 6 || g.checkpoint) {
      const mid = q.raft ?? 0;
      const half = level === 6 ? 3 : l.edge;
      const pitch = 2 * half / boards.length;
      const sorted = [...boards].sort((a, b) => a.center.x - b.center.x);
      for (const [i, b] of sorted.entries()) {
        check(Math.abs(b.center.x - mid + half - (i + 0.5) * pitch) < 1e-5 &&
          Math.abs(b.size[0] * 2 + 0.026 - pitch) < 1e-5, 'plank seam');
        check(Math.abs(b.center.z + 0.38) < 1e-5 && Math.abs(b.ext.z - 3.7) < 1e-5,
          'shared deck alignment');
      }
    }
    const solids = crate?.visible ? boards.concat(walls) : boards;
    // A single supported tread cannot mask a missing plank under the other.
    const clearance = [Infinity, Infinity];
    const overWater = Math.abs(p.x) < l.edge - 2.52;
    for (const part of parts) {
      part.update();
      for (const b of solids) {
        const depth = penetration(part, b);
        if (depth > r.depth) {
          r.depth = depth;
          r.deepest = { ...pose(), part: part.name, index: part.index, obstacle: b.name };
        }
        check(depth <= (walls.includes(b) ? limits.forbidden : limits.lane), 'penetration');
      }
      if (part.name !== 'track-cleat') continue;
      const side = Number(part.center.z > p.z);
      for (const b of boards) clearance[side] = Math.min(clearance[side], gap(part, b));
      if (!overWater)
        for (const bank of banks) clearance[side] = Math.min(clearance[side], gap(part, bank));
    }
    if (overWater) r.supportedTicks++;
    requireSample(clearance.every(Number.isFinite), 'vehicle without support');
    r.maxGap = Math.max(r.maxGap, ...clearance);
    check(Math.max(...clearance) <= limits.hover, 'hover');
    if (phase === 'sailing') check(overWater && Math.abs(tank.root.position.x - q.raft) < 1e-5, 'raft drift');
    for (const hub of hubs) hub.update();
    for (const { camera, frame, width } of views) {
      frame(g, dt, r.ticks === 1, 'playing');
      requireSample(Number.isFinite(camera.position.lengthSq()), 'camera pose');
      let count = 0;
      for (const hub of hubs) {
        eye.copy(hub.center).addScaledVector(hub.axes[2], hub.size[2]);
        if (solids.some((b) => hides(camera.position, eye, b))) count++;
      }
      if (count > r.blocked) {
        r.blocked = count;
        r.obscured = { ...pose(), width };
      }
      check(count <= limits.blockedHubs, 'hidden hub');
    }
    for (const [i, model] of ducks.entries()) {
      const d = g.ducks[i];
      model.update(d, g.time, dt);
      model.root.updateMatrixWorld(true);
      const { x, y, z } = model.root.position;
      const bank = top(banks, x, z, 1e-5);
      const support = Number.isFinite(bank) ? bank : top(boards, x, z, 0.01301);
      requireSample(Number.isFinite(support), 'duck ' + i + ' without support');
      if (!Number.isFinite(bank)) {
        r.boardSamples++;
        r.duckOnDeck[i]++;
      }
      if (phase === 'out' && (q.delivered ? i === 2 : i < 2)) {
        const seat = q.raft + [0.8, -0.8, 0][i];
        check(!Number.isFinite(bank) && Math.abs(x - seat) < 1e-5, 'duck drift ' + i);
      }
      const foot = footHeight(model.feet) - support;
      const hop = d.cheer > 0 || d.call > 0;
      r.duckSamples++;
      r.maxBodyGap = Math.max(r.maxBodyGap, Math.abs(y - support));
      if (!hop) r.maxFootGap = Math.max(r.maxFootGap, Math.abs(foot));
      check(Math.abs(y - support) <= 0.02 && foot >= -0.04 && foot <= (hop ? 0.30 : 0.04), 'duck ' + i);
    }
    if (failed) {
      r.failedTicks++;
      r.longestFailure = Math.max(r.longestFailure, ++streak);
    } else streak = 0;
  });
  requireSample(r.supportedTicks > 50 && r.duckOnDeck.every((n) => n > 100) && r.movingTicks > 100,
    'deck motion and use');
  requireSample(g.won && g.ducks.every((d) => d.x > l.edge && d.stage === 5), 'landing');
  const required = {
    4: ['push', 'sink', 'lower', 'cross'],
    5: ['fill', 'drain', 'lock', 'cross'],
    6: ['boarding', 'ready', 'out', 'unloading', 'back', 'drive', 'sailing', 'landed'],
  };
  for (const phase of required[level]) requireSample(r.phases[phase] > 0, phase);
  for (const key of ['depth', 'maxGap', 'maxFootGap', 'maxBodyGap', 'maxStep'])
    r[key] = +r[key].toFixed(6);
  return r;
}
