// Race rules are independent of tyre contact, displayed flags and the camera.
export const RULES = Object.freeze({
  solver: 'ammo-r808', // Upper-body contact geometry. Keep pre-fix records in their original keys.
  rev: '3', // SS01 requires the marked bends before CP03, CP07 and FIN.
  hz: 120, countdownSteps: 360, timeoutSteps: 36000,
  gridTolerance: .005, maxStep: .25, // 30 m/s, well beyond the RC car's normal speed
  // Outer shoulder is 1.25 m. Give the driver room to correct and debounce the warning.
  halfWidth: 1.65, rejoinWidth: 1.50, warningSteps: 60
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

// Locate the car on the actual race ribbon, not all park trails. In a hairpin
// the nearest edge can be metres away along the route, even across a few cm
// of wheel travel. A projection can clear a warning but can never score a gate.
function project(path, p, radius, lastS) {
  let station = null, bestSquared = radius * radius + EPS;
  for (let i = 1; i < path.length; i++) {
    const a = path[i-1], b = path[i];
    if (p.x < Math.min(a.x,b.x) - radius || p.x > Math.max(a.x,b.x) + radius ||
        p.z < Math.min(a.z,b.z) - radius || p.z > Math.max(a.z,b.z) + radius) continue;
    const dx = b.x-a.x, dz = b.z-a.z, x = p.x-a.x, z = p.z-a.z;
    const t = Math.max(0, Math.min(1, (x*dx + z*dz) / (dx*dx + dz*dz)));
    const squared = (x-t*dx)**2 + (z-t*dz)**2;
    const s = a.s + (b.s-a.s)*t;
    if (squared < bestSquared || (squared === bestSquared && Math.abs(s-lastS) < Math.abs(station-lastS))) {
      bestSquared = squared;
      station = s;
    }
  }
  return station;
}

// A wide line outside a marked hairpin is OK. Cutting straight across both
// legs without reaching the turn is not. Use distance to the outside ray at
// the painted arrow, so overshooting the outside shoulder remains recoverable.
function reachesTurn(p, apex) {
  const x = p.x-apex.x, z = p.z-apex.z;
  const inward = Math.max(0, (z*apex.dx - x*apex.dz) * apex.side);
  return Math.hypot(x*apex.dx + z*apex.dz, inward) <= RULES.halfWidth;
}

export function createCourseJudge({ path, road = path, gates, hairpins = [] }) {
  const required = new Array(gates.length);
  for (const h of hairpins) {
    const i = gates.findIndex((gate,j)=>j && gates[j-1].s<h.s && h.s<gate.s);
    if (i<0 || required[i]) throw new RangeError('Expected at most one marked apex per interval');
    required[i] = h;
  }
  let reachedFor = null;
  let lastS = road[0].s, offSteps = 0, missedGate = null;
  function advance(a, b, q, next) {
    const travel = distance(a,b);
    if (travel > RULES.maxStep) return { reason:'车辆位置跳变' };
    const apex = required[next];
    const roadS = project(road, b, offSteps ? RULES.rejoinWidth : RULES.halfWidth, lastS);
    if (apex && reachedFor !== next && reachesTurn(b,apex)) {
      // A legitimate wide line can be outside the road. Keep it recoverable,
      // but do not let the outside ray touch a different stretch of SS01
      // (the 28.99 m arrow also lines up with the ridge over 22 m away).
      const nearest = roadS ?? project(road,b,Infinity,lastS);
      if (nearest >= gates[next-1].s && nearest <= gates[next].s) reachedFor = next;
    }
    const pending = apex && reachedFor !== next;
    if (roadS === null) {
      offSteps++;
      return { stationM:lastS, offTrack:true, warning:offSteps >= RULES.warningSteps,
        missedGate:null, missedTurn:false, travel };
    }
    offSteps = 0;
    // Keep the re-crossing reminder visible throughout the finish runoff.
    const stationM = Math.min(roadS, gates.at(-1).s);
    lastS = stationM;
    // Only a real, front-facing crossing of the expected gate is eligible.
    // Driving through another gate (even FIN) never changes the sequence.
    const gate = gates[next];
    const alpha = !pending && facing(q,gate) ? crossing(a,b,gate,gate.halfWidth) : null;
    // The centreline ends at FIN. Use signed distance to its plane in the runoff.
    const ahead = gate.kind === 'finish'
      ? (b.x-gate.x)*gate.dx + (b.z-gate.z)*gate.dz
      : stationM - gate.s;
    if (alpha != null || ahead < 0) missedGate = null;
    else if (ahead > .12) missedGate = gate.id;
    const missedTurn = !!pending && stationM > apex.s + RULES.halfWidth;
    return { stationM, offTrack:false, warning:false, alpha, missedGate, missedTurn, travel };
  }
  return { advance };
}
