import { clamp } from './physics.js';
import { laneEdge } from './crossings.js';

export function makeCamera() {
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 165);
  let x = 0,
    y = 0,
    z = 0,
    width = 0,
    angle = 0,
    elevation = 0;
  function frame(g, dt, snap = false, mode) {
    const aspect = camera.aspect;
    const portrait = aspect < 0.9;
    const title = mode === 'title';
    const p = g.player;
    // A restart, chapter cover or checkpoint can move the party across the
    // whole map. Reframe immediately instead of flying through the scenery.
    if (Math.abs(p.x - x) > 18) snap = true;
    if (g.level.puzzle === 'bay') {
      // Show the ribbons on the hill and the waterside path together.
      // The company may spread out while listening or turning back.
      const hill = Math.max(clamp((-p.x - 6) / 10), clamp((-p.z - 3.5) / 6));
      const left = Math.min(p.x - 3.1, g.ducks[2].x - 0.9);
      const right = Math.max(p.x + 3.1, g.ducks[0].x + 0.9);
      const lead = (portrait ? 1.15 : 2.7) * clamp((12 - (right - left)) / 5) *
        (1 - 2 * clamp(-p.vx / 3)) * (g.won ? 0 : 1);
      const k = snap ? 1 : 1 - Math.exp(-dt * 5);
      x += ((right + left) * 0.5 + lead - x) * k;
      y += (1.25 + hill * 1.11 - y) * k;
      z += (-hill * 3.8 - z) * k;
      const frameWidth = Math.max(13 + 2.7 * hill, (10.7 + hill * 7.1) * aspect, right - left + 5);
      width += (frameWidth - width) * k;
      angle += (0.14 - hill * 0.27 - angle) * k;
      elevation += (0.39 + hill * 0.16 + (portrait ? 0.08 : 0) - elevation) * k;
      return aimCamera(aspect);
    }
    const left = Math.min(g.ducks[2].x - 0.86, p.x - 3.05);
    // Keep a waiting group in view near the bridge. On a long detour frame
    // the car and nearby ducks instead of zooming out across the whole level.
    const separation = g.ducks[0].x - p.x;
    const distant = clamp((separation - 27) / 12);
    const river = g.onBridge && g.puzzle;
    const lookAhead = river ? clamp(g.level.edge + 3.8 - p.x, 3.2, portrait ? 8 : 11.8) : 3.2;
    const right = p.x + Math.max((separation + 0.9) * (1 - distant), lookAhead);
    const span = right - left;
    // Keep the free-driving view when exploring away from the bridge entrance.
    const upstream = clamp((laneEdge(g.level) - p.z) / 4);
    const road = title ? 0 : Math.max(upstream, clamp((g.level.start - p.x) / 7));
    const split = g.ducks[0].stage ? road * (1 - distant) * clamp((separation - 6) / 7) : 0;
    const ditch = g.level.id === 3;
    const roam = road * clamp((-p.z - 3) / 8.5);
    const wide = clamp((aspect - 0.8) / 1.1);
    const extra = roam * wide;
    const close = ditch && g.crossing && !g.won;
    // Look over the returning footboard before the nearest wheels reach its hinge.
    const approachExit = g.level.id === 1 && !title ? clamp((p.x + 0.8) / 3.4) : 0;
    const minWidth = title ? 15.8 : close ? 12.5 : ditch ? 18 : g.level.id === 1 ? 19.1 : 22.1;
    const lead = river ? 0.12 : portrait ? 0.18 + road * 0.92 : (ditch ? 0.72 : 1.18) + road * 1.43;
    const offset = (lead - road * clamp(-p.vx / 3) * 3.1) * (1 - split);
    const aim = clamp((right + left) / 2 + offset, g.level.origin - 5, 13);
    const k = snap ? 1 : 1 - Math.exp(-dt * (close ? 2.4 : 4.8));
    x += ((title ? -10.7 : close ? 0.35 : g.won && ditch ? 2.21 : aim) - x) * k;
    y +=
      ((title ? 2.09 : close ? 0.34 : ditch ? 1.16 : river && aspect > 1.9 ? 0.55 : 1.65 + g.level.height * 0.34 - road * 0.79) - y) *
      k;
    z += ((ditch && !g.crossing ? -1.55 : -road * 1.03) - roam * (ditch ? 1.36 : 1.88) - z) * k;
    const target = portrait
      ? close
        ? 10.9
        : 11.4 + road * 4.2
      : (minWidth + (21.4 - minWidth) * road + 6.5 * extra) * Math.max(1, aspect / 2);
    const rug = g.gates[0]?.picnic;
    const picnic = rug?.started != null && !rug.done && !portrait ? 1.8 : 0;
    const margin = river ? (portrait ? 2.8 : 5.5) : portrait ? 2.12 : 3.3;
    width += (Math.max(target + picnic, span + margin + 5 * split) - width) * k;
    const heading = river ? -0.09 - 0.15 * upstream : (ditch ? -0.14 : 0.18) * (1 - road) - 0.24 * road - 0.12 * roam;
    angle += ((title ? 0.34 : close ? 0.08 : heading * (1 - split)) - angle) * k;
    elevation +=
      ((title
        ? portrait
          ? 0.29
          : 0.225
        : river ? (portrait ? 0.56 : 0.46)
        : close
          ? 0.2
          : ditch && !g.won
            ? 0.51 + road * 0.1 - extra * 0.035
            : portrait
              ? 0.46 + approachExit * 0.11 + road * 0.2
              : 0.297 + approachExit * 0.23 + road * 0.29 - extra * 0.015) -
        elevation) *
      k;
    return aimCamera(aspect);
  }
  function aimCamera(aspect) {
    const distance = width / (2 * Math.tan((Math.PI * camera.fov) / 360) * aspect);
    camera.position.set(
      x + distance * Math.cos(elevation) * Math.sin(angle),
      y + distance * Math.sin(elevation),
      z + distance * Math.cos(elevation) * Math.cos(angle)
    );
    camera.lookAt(x, y, z);
    return distance;
  }
  return { camera, frame };
}
