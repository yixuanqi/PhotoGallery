import { approach, dt } from './physics.js';
import { walk, followMeadow } from './flock.js';
import { plate, contact, mooring, home, canPush } from './crossings.js';

function forest(g, q, previousX) {
  const p = g.player;
  if (q.friend < 0 && Math.abs(p.x - g.level.gates[0].x) <= 3 && p.z < -9.5) {
    q.friend = 0;
    g.sound('safe', 1);
  }
  if (q.friend >= 0) q.friend += dt;
  if (p.x > previousX && g.onBridge && q.box < plate && canPush(g, p.x, p.z, p.yaw)) {
    q.box = Math.min(plate, Math.max(q.box, p.x + contact));
    if (q.box >= plate - 1e-8) {
      q.box = plate;
      g.sound('wood');
    }
  }
  if (!q.pressed) return;
  q.press = approach(q.press, 1, dt / 0.72);
  if (q.press === 1) q.open = approach(q.open, 1, dt / 1.2);
  if (q.open === 1) g.checkpoint = 1;
}

function canal(g, q) {
  // The spillway slowly drains excess water into the green band. Players
  // can wait for the correct level again even after an extra bubble.
  if (q.level === 0.4) q.target = 0.15;
  const pace = !q.locked && q.target < q.level ? 0.16 : 1.08;
  q.level = approach(q.level, q.target, pace * dt);
  if (q.locked && q.level === 0) g.checkpoint = 1;
}

function arrive(g, d, i) {
  const x = home(g.level, i);
  walk(d, x, 4.25);
  if (d.x !== x) return;
  Object.assign(d, { stage: 5, speed: 0, waiting: true, cheer: 1 });
  g.sound('safe', i);
}

function followBank(g, d, i, gap, stop) {
  if (followMeadow(g, d, i)) return;
  const x = Math.min(stop, g.player.x - (d.call ? 0.52 : 1.12) - gap);
  walk(d, x, 4.8);
}

function ferry(g, q) {
  const { level: l, player: p, ducks } = g;
  const right = mooring(l);
  // Never advance the raft until every member of this batch is on board.
  const count = q.delivered ? 1 : 2;
  const end = q.delivered + count;
  let boarded = 0;
  if (q.phase === 'out' || q.phase === 'sailing') q.raft = approach(q.raft, right, dt * 3.6);
  for (let i = q.delivered; i < ducks.length; i++) {
    const d = ducks[i];
    if (d.stage === 5) continue;
    const index = i - q.delivered;
    const seat = q.raft + (count === 1 ? 0 : index === 0 ? 0.8 : -0.8);
    if (q.phase === 'wait' || q.phase === 'back' || i >= end) {
      const gap = 1.14 * index;
      followBank(g, d, i, gap, -l.edge - 0.66 - gap);
    } else if (q.phase === 'unloading') {
      arrive(g, d, i);
    } else if (q.phase === 'boarding') {
      walk(d, Math.min(seat, i ? ducks[i - 1].x - 1.1 : Infinity), 4.35);
      if (d.x === seat) boarded++;
    } else {
      Object.assign(d, { x: seat, stage: 1, waiting: true, speed: 0 });
    }
  }
  if (q.phase === 'boarding' && boarded === count) {
    q.phase = 'ready';
    g.sound('safe', 0);
  } else if (q.phase === 'out' && q.raft === right) {
    q.phase = 'unloading';
  } else if (q.phase === 'unloading' && ducks[end - 1].stage === 5) {
    q.delivered = end;
    g.checkpoint = end === ducks.length ? 2 : 1;
    q.phase = 'back';
  } else if (q.phase === 'back') {
    q.raft = approach(q.raft, -right, dt * 5.2);
    if (q.raft === -right) {
      q.phase = q.delivered === ducks.length ? 'drive' : 'wait';
      g.sound('wood');
    }
  } else if (q.phase === 'drive' && p.x >= -right - 1e-8) {
    q.phase = 'sailing';
    Object.assign(p, { travel: 0, speed: 0, turnRate: 0, vx: 0, vz: 0, pitch: 0, roll: 0, lean: 0, y: 0 });
    g.sound('wood');
  } else if (q.phase === 'sailing') {
    p.x = q.raft;
    if (q.raft === right) {
      q.phase = 'landed';
      g.sound('open');
    }
  }
}

export function crossRiver(g, previousX) {
  const { level: l, player: p, puzzle: q } = g;
  const clear = p.x >= l.edge + 2.52;
  for (const [i, d] of g.ducks.entries()) {
    d.call = Math.max(0, d.call - dt);
    d.cheer = Math.max(0, d.cheer - dt);
    if (d.stage === 5) d.yaw = approach(d.yaw, -Math.PI, dt * 4.4);
    else d.z = l.lane + Math.sin(g.time * 2 + i * 2) * 0.05;
  }
  if (l.puzzle === 'ferry') ferry(g, q);
  else {
    const wasOpen = g.checkpoint;
    if (l.puzzle === 'forest') forest(g, q, previousX);
    else canal(g, q);
    if (!wasOpen && g.checkpoint) g.sound('open');
    for (const [i, d] of g.ducks.entries()) {
      if (d.stage === 5) continue;
      const gap = 1.14 * i;
      if (clear) arrive(g, d, i);
      else followBank(g, d, i, gap, g.checkpoint ? home(l, i) : -l.edge - 0.66 - gap);
    }
  }
  g.won = clear && g.ducks.every((d) => d.stage === 5);
}
