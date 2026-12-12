import { turnout, gateStates, updateTrail, callGate } from './trail.js';
import { levels } from './levels.js';
import { dt, drive, vehicle } from './physics.js';
import { makeFlock, follow } from './flock.js';
import { createPuzzle, restorePuzzle, callCrossing } from './crossings.js';
import { crossRiver } from './river.js';
import { bay } from './bay.js';
import { followBay, gatherBay } from './bay-flock.js';

export function bridgeStart(id) {
  return createGame(id, undefined, levels[id].gates.length + 1);
}

export function createGame(id, sound = () => {}, progress = 0, skipped = []) {
  const level = id === bay.id ? bay : levels[id];
  const [x, z] = level === bay && !progress ? [level.origin, level.base] : turnout(level, progress);
  return {
    level,
    puzzle: level === bay
      ? { rings: level.bells.map(() => -1), chorus: -1, singing: false, called: -1 }
      : createPuzzle(level),
    player: { ...vehicle(level, x), z },
    ducks: makeFlock(level, x),
    progress,
    skipped: [...skipped],
    gates: gateStates(level, progress, skipped),
    onBridge: progress > level.gates.length,
    bubble: null,
    burst: null,
    cooldown: 0,
    docked: false,
    ferry: 0,
    pulling: false,
    pullTime: 0,
    time: 0,
    tilt: 0,
    omega: 0,
    won: false,
    checkpoint: 0,
    crossing: false,
    lift: 0,
    after: 0,
    sound,
  };
}

export function recover(g) {
  const fresh = createGame(
    g.level.id,
    g.sound,
    g.checkpoint ? g.level.gates.length + 1 : g.progress,
    g.skipped
  );
  if (g.level === bay) {
    gatherBay(g);
    fresh.time = g.time;
    fresh.puzzle = g.puzzle;
  } else if (g.checkpoint && fresh.puzzle) restorePuzzle(fresh, g.checkpoint);
  else if (g.checkpoint) {
    const middle = g.level.id === 2;
    Object.assign(fresh.player, {
      x: 0,
      y: middle ? g.level.height : -g.level.height,
      z: middle ? g.level.base : -3.38,
    });
    fresh.ducks.forEach((d, i) =>
      Object.assign(
        d,
        middle
          ? { stage: 2, x: 1.14 - i * 1.14, y: g.level.height }
          : { stage: 0, x: -g.level.edge - 0.66 - i * 1.14 }
      )
    );
    fresh.checkpoint = 1;
    fresh.docked = !middle;
  }
  Object.assign(g, fresh);
}

export function whistle(g) {
  for (const d of g.ducks) d.call = 1;
  callGate(g);
  if (g.level === bay) gatherBay(g);
  else if (g.puzzle) callCrossing(g);
  if (g.docked && !g.pulling && !g.crossing) {
    g.pulling = true;
    g.sound('wood');
  }
  g.sound('call');
}

export function step(g, x = 0, z = 0, relative = false) {
  if (g.won) {
    g.time += dt;
    g.after += dt;
    for (const [i, d] of g.ducks.entries()) {
      d.cheer = Math.max(0, 1 - ((g.after + i * 0.16) % 1.9));
      d.yaw = Math.max(-Math.PI, d.yaw - dt * 4.4);
    }
    if (g.level.id === 3) {
      if (g.after >= 0.34 && g.after - dt < 0.34) g.sound('lift');
      const t = Math.max(0, Math.min(1, (g.after - 0.34) / 1.8));
      g.lift = t * t * (3 - 2 * t) * g.level.height;
      g.player.y = -g.level.height + g.lift;
    }
    return;
  }
  g.time += dt;
  const previous = g.tilt, previousX = g.player.x;
  updateTrail(g, dt);
  drive(g, x, z, relative);
  if (g.docked && !g.crossing) {
    const p = g.player;
    p.pitch *= 0.89;
    p.lean *= 0.89;
    p.roll *= 0.89;
    p.yaw *= 0.89;
    p.y = -g.level.height;
    if (g.pulling) {
      const t = Math.min(1, (g.pullTime += dt) / 1.65);
      g.ferry = t * t * (3 - 2 * t);
      p.z = -3.38 * (1 - g.ferry);
      if (t === 1) {
        p.pitch = p.lean = p.roll = p.yaw = 0;
        g.crossing = true;
        g.sound('wood');
      }
    }
  }
  if (Math.abs(previous) < 0.92 && Math.abs(g.tilt) >= 0.92) g.sound('wood');
  if (g.level === bay) followBay(g);
  else if (g.puzzle) crossRiver(g, previousX);
  else follow(g);
  if (g.won) {
    Object.assign(g.player, { speed: 0, travel: 0, turnRate: 0, vx: 0, vz: 0, lean: 0 });
    g.sound('win', g.level.id);
  }
}
