import { clamp } from './physics.js';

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
    const left = Math.min(g.ducks[2].x - 0.86, p.x - 3.05);
    const right = Math.max(g.ducks[0].x + 0.9, p.x + 3.2);
    const span = right - left;
    const ditch = g.level.id === 3;
    const close = ditch && g.crossing && !g.won;
    // Look over the returning footboard before the nearest wheels reach its hinge.
    const approachExit = g.level.id === 1 && !title ? clamp((p.x + 0.8) / 3.4) : 0;
    const minWidth = title ? 15.8 : close ? 12.5 : ditch ? 18 : g.level.id === 1 ? 19.1 : 22.1;
    const lead = portrait ? 0.18 : ditch ? 0.72 : 1.18;
    const aim = clamp((right + left) / 2 + lead, -13, 13);
    const k = snap ? 1 : 1 - Math.exp(-dt * (close ? 2.4 : 4.8));
    x += ((title ? -10.7 : close ? 0.35 : g.won && ditch ? 2.21 : aim) - x) * k;
    y += ((title ? 2.09 : close ? 0.34 : ditch ? 1.16 : 1.65 + g.level.height * 0.34) - y) * k;
    z += ((ditch && !g.crossing ? -1.55 : 0) - z) * k;
    const target = portrait ? (close ? 10.9 : 11.4) : minWidth * Math.max(1, aspect / 2);
    width += (Math.max(target, span + (portrait ? 2.12 : 3.3)) - width) * k;
    angle += ((title ? 0.34 : close ? 0.08 : ditch ? -0.14 : 0.18) - angle) * k;
    elevation +=
      ((title
        ? portrait
          ? 0.29
          : 0.225
        : close
          ? 0.2
          : ditch && !g.won
            ? 0.51
            : portrait
              ? 0.46 + approachExit * 0.11
              : 0.297 + approachExit * 0.23) -
        elevation) *
      k;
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
