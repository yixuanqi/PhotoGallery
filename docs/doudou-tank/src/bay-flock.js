import { walk } from './flock.js';
import { clamp, dt } from './physics.js';
import { home } from './crossings.js';

export function gatherBay(g) {
  const q = g.puzzle;
  q.called = g.time;
  if (q.singing) {
    q.singing = false;
    g.sound('hush');
  }
  for (const d of g.ducks) d.sing = d.lookFlowers = 0;
}

function listen(g) {
  const { player: p, level: l, puzzle: q, time } = g;
  for (const [i, x] of l.bells.entries()) {
    if (q.rings[i] >= 0 || p.z > -7.5 || Math.abs(p.x - x) > 2.5) continue;
    q.rings[i] = time;
    g.sound('chime', i);
    if (q.rings.every((t) => t >= 0)) {
      q.chorus = time;
      q.singing = true;
      g.sound('harmony');
    }
  }
  if (q.singing && time - q.chorus > 2.65) q.singing = false;
}

export function followBay(g) {
  const { player: p, level: l, ducks, puzzle: q, time } = g;
  listen(g);
  const clear = p.x >= l.edge + 2.52;
  for (const [i, d] of ducks.entries()) {
    const ring = q.rings[i];
    const elapsed = time - ring;
    const reply = ring > q.called && elapsed < 0.78;
    const beat = time - q.chorus - i * 0.25;
    d.sing = q.singing && beat >= 0 ? clamp(beat * 10) * clamp((q.chorus + 2.65 - time) * 5) :
      reply ? Math.sin(Math.PI * elapsed / 0.78) : 0;
    d.lookFlowers = q.singing || reply ? 1 : 0;
    d.call = Math.max(0, d.call - dt);
    d.cheer = Math.max(0, d.cheer - dt);
    // The waterside path stays clear of the tracks, even on the way back.
    // Stop to listen, but keep enough space behind the duck in front.
    const stop = q.singing || reply;
    const target = stop ? d.x : clear ? home(l, i) : p.x - (d.call ? 0.45 : 1.12) - 1.14 * i;
    const limit = i ? ducks[i - 1].x - 1.1 : Infinity;
    // When backing up, yield to the duck ahead even halfway through a note.
    const pace = d.x > limit ? 6.2 : clamp(2.6 + Math.abs(target - d.x) * 1.75, 2.6, 6.2);
    walk(d, Math.min(target, limit), pace);
    if (stop) d.yaw += (1.28 - d.yaw) * (1 - Math.exp(-dt * 18));
    d.z = l.lane + Math.sin(time * 2 + 2 * i) * 0.055;
    const arrived = clear && d.x === home(l, i);
    if (arrived && d.stage !== 5) {
      d.cheer = 1;
      g.sound('safe', i);
    }
    if (arrived) {
      d.waiting = true;
      d.speed = 0;
    }
    d.stage = arrived ? 5 : d.x > -l.edge ? 1 : 0;
  }
  g.won = clear && ducks.every((d) => d.stage === 5);
}
