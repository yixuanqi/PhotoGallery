// Race rules are independent of tyre contact, displayed flags and the camera.
export const RULES = Object.freeze({
  rev: '1',
  hz: 120, countdownSteps: 360, timeoutSteps: 36000,
  gridTolerance: .005, maxStep: .25, // 30 m/s, well beyond the RC car's normal speed
  halfWidth: 1.35, warningSteps: 30, invalidSteps: 90, invalidDistance: 2
});

const EPS = 1e-9;
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Sweep the centre of mass. A stationary or parallel segment on the plane
// cannot register. Test width at the intersection, not at the end of the tick.
function crossing(a, b, gate, width) {
  const { x, z, dx, dz } = gate;
  const d0 = (a.x - x) * dx + (a.z - z) * dz;
  const d1 = (b.x - x) * dx + (b.z - z) * dz;
  if (!(d0 < 0 && d1 >= 0)) return null;
  const alpha = -d0 / (d1 - d0);
  const px = a.x + alpha * (b.x - a.x) - x;
  const pz = a.z + alpha * (b.z - a.z) - z;
  return Math.abs(px * dz - pz * dx) <= width + EPS ? alpha : null;
}

function facing(q, gate) {
  // Rotate local +Z into world XZ. Ignore vertical pitch and roll components.
  const dx = 2 * (q.x * q.z + q.w * q.y);
  const dz = 1 - 2 * (q.x * q.x + q.y * q.y);
  return dx * gate.dx + dz * gate.dz > EPS;
}

// Walk adjacent edges from the last legal projection. Stop at a distant
// vertex so a nearby parallel return road cannot attract the car. A full
// projection outside the window is rejected, never pulled closer each tick.
function project(path, last, p, window) {
  let best = null, bestDistance = RULES.halfWidth + EPS;
  function consider(i) {
    const a = path[i], b = path[i + 1], length = b.s - a.s;
    const dx = b.x - a.x, dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (length * length)));
    const s = a.s + t * length;
    if (Math.abs(s - last.s) > window + EPS) return;
    const d = Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz);
    if (d < bestDistance) {
      bestDistance = d;
      best = { edge: i, s };
    }
  }
  consider(last.edge);
  for (let i = last.edge + 1; i + 1 < path.length; i++) {
    if (path[i].s > last.s + window || distance(p, path[i]) > RULES.halfWidth + RULES.maxStep) break;
    consider(i);
  }
  for (let i = last.edge - 1; i >= 0; i--) {
    if (path[i + 1].s < last.s - window || distance(p, path[i + 1]) > RULES.halfWidth + RULES.maxStep) break;
    consider(i);
  }
  return best;
}

export function createCourseJudge({ path, gates }) {
  let last = { edge: 0, s: 0 }, offSteps = 0, offDistance = 0;

  function advance(a, b, q, next) {
    const travel = distance(a, b);
    if (travel > RULES.maxStep) return { reason: '车辆位置跳变' };
    // An excursion can only rejoin locally. It cannot skip a gate, even when
    // the line segment intersects the gate on its way back onto the route.
    const window = offSteps ? offDistance + travel + RULES.maxStep : 2 * RULES.halfWidth + travel;
    const projection = project(path, last, b, window);
    if (!projection) {
      offSteps++;
      offDistance += travel;
      if (offSteps >= RULES.invalidSteps || offDistance + EPS >= RULES.invalidDistance) {
        return { reason: '驶离赛道' };
      }
      return { stationM: last.s, offTrack: true, warning: offSteps >= RULES.warningSteps };
    }

    const gate = gates[next];
    if (offSteps) {
      const bypassed = gates.some((g, i) => i >= next && last.s < g.s && projection.s >= g.s);
      if (bypassed || offDistance + travel + EPS >= RULES.invalidDistance) return { reason: '离道绕行' };
    }
    const alpha = !offSteps && facing(q, gate) ? crossing(a, b, gate, gate.halfWidth) : null;
    for (let i = next + 1; i < gates.length; i++) {
      if (crossing(a, b, gates[i], RULES.halfWidth) !== null) {
        return { reason: alpha === null ? '漏过 ' + gate.id : '单步跨越多门' };
      }
    }
    last = projection;
    offDistance = offSteps = 0;
    return { stationM: last.s, offTrack: false, warning: false, alpha };
  }
  return { advance };
}
