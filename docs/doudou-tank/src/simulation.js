import { levels } from './levels.js';
import { dt, drive, vehicle } from './physics.js';
import { makeFlock, follow } from './flock.js';

export function createGame(id, sound = () => {}) {
  const level = levels[id];
  return {
    level,
    player: vehicle(level, level.start),
    ducks: makeFlock(level),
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
  const fresh = createGame(g.level.id, g.sound);
  if (g.checkpoint) {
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
  }
  Object.assign(g, fresh);
}

export function whistle(g) {
  for (const d of g.ducks) d.call = 1;
  g.sound('call');
}

export function step(g, x = 0, z = 0) {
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
  const previous = g.tilt;
  drive(g, x, z);
  if (Math.abs(previous) < 0.92 && Math.abs(g.tilt) >= 0.92) g.sound('wood');
  follow(g);
  if (g.won) {
    Object.assign(g.player, { speed: 0, vx: 0, vz: 0, lean: 0 });
    g.sound('win', g.level.id);
  }
}
