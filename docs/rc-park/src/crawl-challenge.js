export const CRAWL_REASONS = Object.freeze({
  'crawl-missed-start': '请从慢爬入口前出发。按 R 重试。',
  'crawl-off-course': '车身越出轮道标线。按 R 重试。',
  'crawl-body-hit': '底盘撞到地形。按 R 重试。',
  'crawl-airborne': '经过检查点时车轴失去地面支撑。按 R 重试。',
  'crawl-wrong-way': '请车头向前沿标线过门。按 R 重试。',
  'crawl-gate-order': '请按顺序让前后轴都通过检查点。按 R 重试。',
  'crawl-stop-box': '冲出了停车区。按 R 重试。',
  'crawl-invalid-sample': '物理采样不连续，本次记录无效。按 R 重试。',
});

const stepSeconds = 1 / 120;
const stoppedLimitMps = 0.08;
const stopSubsteps = 42;
const horizontalToleranceM = 0.001;
const minimumForwardMps = 0.001;
const minimumSupportN = 0.05;
const contactSiteToleranceM = 0.025;

const validVector = vector => vector && [vector.x, vector.y, vector.z].every(Number.isFinite);
const validWidth = section => section && [section.minZ, section.maxZ].every(Number.isFinite) &&
  section.minZ < section.maxZ;
const interpolate = (a, b, ratio) => a + (b - a) * ratio;

function validSections(sections, minimum) {
  return Array.isArray(sections) && sections.length >= minimum &&
    sections.every((section, index) => validWidth(section) && Number.isFinite(section.x) &&
      (index === 0 || section.x > sections[index - 1].x));
}

function carBasis({ x, y, z, w }) {
  return {
    rightX: 1 - 2 * (y * y + z * z),
    rightZ: 2 * (x * z - y * w),
    forwardX: 2 * (x * z + y * w),
    forwardZ: 1 - 2 * (x * x + y * y),
  };
}

// Preserve the established raw-force support test on both legacy and v2 recordings.
// Explicit null on a new recording must invalidate the sample, not revive a stale alias.
const supportReading = wheel => Object.hasOwn(wheel, 'springRawN') ? wheel.springRawN : wheel.suspensionForce;

function axlePose(first, second) {
  return {
    x: (first.position.x + second.position.x) / 2,
    wheelZ: [first.position.z, second.position.z],
    // A suspension ray can still reach the surface at full extension while
    // the tire carries no load. Use the solved support, not the ray alone.
    supported: [first, second].some(wheel =>
      wheel.inContact && supportReading(wheel) >= minimumSupportN && wheel.contactNormal.y > 0.05),
  };
}

function readPose(sample, car) {
  const { body, wheels } = sample;
  if (!validVector(body?.position) || !validVector(body.linearVelocity) || !body.rotation ||
      !Array.isArray(body.contacts) || !body.contacts.every(contact =>
        contact && typeof contact.actualContact === 'boolean' && Number.isFinite(contact.distanceM) &&
        Number.isFinite(contact.impulseNs) && validVector(contact.positionOnVehicle)) ||
      !Array.isArray(wheels) || wheels.length !== 4 || !wheels.every(wheel =>
        validVector(wheel?.position) && (sample.schemaVersion !== 2 || Object.hasOwn(wheel, 'springRawN')) &&
        Number.isFinite(supportReading(wheel)) && typeof wheel.inContact === 'boolean' &&
        (!wheel.inContact || validVector(wheel.contactPoint) && validVector(wheel.contactNormal)))) return null;

  const { x, y, z, w } = body.rotation;
  if (Math.abs(1 - Math.hypot(x, y, z, w)) > 0.001 || ![x, y, z, w].every(Number.isFinite)) return null;
  const basis = carBasis(body.rotation);
  const { position, linearVelocity } = body;
  const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([side, end]) => ({
    x: position.x + side * car.width / 2 * basis.rightX + end * car.length / 2 * basis.forwardX,
    z: position.z + side * car.width / 2 * basis.rightZ + end * car.length / 2 * basis.forwardZ,
  }));
  return {
    corners, basis, position, linearVelocity, contacts: body.contacts,
    planarSpeed: Math.hypot(linearVelocity.x, linearVelocity.z),
    forwardSpeed: linearVelocity.x * basis.forwardX + linearVelocity.z * basis.forwardZ,
    axles: [axlePose(wheels[0], wheels[1]), axlePose(wheels[2], wheels[3])],
  };
}

function hullHalf(points) {
  const edge = [];
  for (const point of points) {
    while (edge.length >= 2) {
      const [a, b] = edge.slice(-2);
      if ((b.x - a.x) * (point.z - a.z) - (b.z - a.z) * (point.x - a.x) > 0) break;
      edge.pop();
    }
    edge.push(point);
  }
  edge.pop();
  return edge;
}

function sweptHull(previous, current) {
  const points = [...previous.corners, ...current.corners].sort((a, b) => a.x - b.x || a.z - b.z);
  return [...hullHalf(points), ...hullHalf(points.reverse())];
}

function withinWidth(z, section) {
  return z >= section.minZ - horizontalToleranceM && z <= section.maxZ + horizontalToleranceM;
}

function leavesCorridor(previous, pose, stations) {
  const footprint = sweptHull(previous, pose);
  for (let section = 1; section < stations.length; section++) {
    const a = stations[section - 1];
    const b = stations[section];
    for (let i = 0; i < footprint.length; i++) {
      const p = footprint[i];
      const q = footprint[(i + 1) % footprint.length];
      if (p.x >= a.x && p.x <= b.x) {
        const fraction = (p.x - a.x) / (b.x - a.x);
        const limits = { minZ: interpolate(a.minZ, b.minZ, fraction), maxZ: interpolate(a.maxZ, b.maxZ, fraction) };
        if (!withinWidth(p.z, limits)) return true;
      }
      // A bend can cut into the swept hull between its end points.
      for (const limit of [a, b]) {
        if (limit.x > Math.min(p.x, q.x) && limit.x < Math.max(p.x, q.x)) {
          const z = interpolate(p.z, q.z, (limit.x - p.x) / (q.x - p.x));
          if (!withinWidth(z, limit)) return true;
        }
      }
    }
  }
  return false;
}

function axleCrossings(previous, pose, route) {
  const crossings = [];
  for (let gateIndex = 0; gateIndex < route.length; gateIndex++) {
    const gate = route[gateIndex];
    for (let axle = 0; axle < pose.axles.length; axle++) {
      const before = previous.axles[axle];
      const after = pose.axles[axle];
      const forward = before.x < gate.x && after.x >= gate.x;
      const backward = before.x >= gate.x && after.x < gate.x;
      if (!forward && !backward) continue;
      const fraction = (gate.x - before.x) / (after.x - before.x);
      crossings.push({ gateIndex, axle, fraction, forward,
        supported: before.supported || after.supported,
        wheelZ: before.wheelZ.map((z, i) => interpolate(z, after.wheelZ[i], fraction)) });
    }
  }
  return crossings.sort((a, b) => a.fraction - b.fraction || a.axle - b.axle);
}

function contactSite(contact, pose) {
  const { rightX, rightZ, forwardX, forwardZ } = pose.basis;
  const x = contact.positionOnVehicle.x - pose.position.x;
  const z = contact.positionOnVehicle.z - pose.position.z;
  return { contact, object: contact.otherId ?? contact.otherName ?? null,
    rightM: rightX * x + rightZ * z, forwardM: forwardX * x + forwardZ * z };
}

function sameSite(a, b) {
  return a.object === b.object &&
    Math.hypot(a.rightM - b.rightM, a.forwardM - b.forwardM) <= contactSiteToleranceM;
}

export function createCrawlChallenge(mapId, config, car) {
  const { gates, corridor, stop, contactImpulseNs = 0.02, penetrationM = 0.002 } = config ?? {};
  if (!validSections(gates, 1) || !validSections(corridor, 2) ||
      !validWidth(stop) || ![stop.minX, stop.maxX].every(Number.isFinite) || stop.minX >= stop.maxX ||
      gates[0].x < corridor[0].x || gates.at(-1).x > stop.minX || stop.maxX > corridor.at(-1).x ||
      ![car?.length, car?.width, contactImpulseNs, penetrationM].every(value => Number.isFinite(value) && value > 0)) {
    throw new RangeError('Expected ordered crawl gates, corridor, and a parking area after the last gate');
  }

  let state, previous, lastSubstep, firstHeightM, frontCrossings, penetratingSites, gatePasses;
  function reset() {
    state = { mode: 'crawl', mapId, status: 'ready', step: 0, elapsedSeconds: 0, distanceM: 0,
      peakSpeedMps: 0, contacts: 0, brake: null, misses: 0, reason: null, elevationGainM: 0,
      stoppedSubsteps: 0, failureSubstep: null, startSubstep: null, endSubstep: null, contact: null };
    previous = lastSubstep = firstHeightM = null;
    frontCrossings = Array(gates.length).fill(null);
    penetratingSites = [];
    gatePasses = [];
  }

  function pause() {
    if (state.status === 'complete' || state.status === 'failed' || state.status === 'invalid') return;
    previous = lastSubstep = null;
    penetratingSites = [];
    state.stoppedSubsteps = 0;
  }

  function fail(reason, substep) {
    state.status = reason === 'crawl-invalid-sample' ? 'invalid' : 'failed';
    state.reason = reason;
    state.failureSubstep = Number.isInteger(substep) ? substep : null;
    state.misses++;
  }

  function checkCrossings(pose, sample) {
    let startFraction = 0;
    for (const crossing of axleCrossings(previous, pose, gates)) {
      const { gateIndex, axle, fraction, forward, supported, wheelZ } = crossing;
      const gate = gates[gateIndex];
      const worldSpeed = interpolate(previous.linearVelocity.x, pose.linearVelocity.x, fraction);
      // Steering or suspension travel can shift a wheel center across the
      // line while the chassis itself is not traveling in that direction.
      if ((forward ? worldSpeed : -worldSpeed) <= minimumForwardMps) continue;
      if (!forward || interpolate(previous.forwardSpeed, pose.forwardSpeed, fraction) <= minimumForwardMps) {
        fail('crawl-wrong-way', sample.substep);
      } else if (wheelZ.some(z => !withinWidth(z, gate))) {
        fail('crawl-off-course', sample.substep);
      } else if (!supported) {
        fail('crawl-airborne', sample.substep);
      } else if (axle === 0) {
        if (gateIndex > 0 && frontCrossings[gateIndex - 1] === null) {
          fail('crawl-gate-order', sample.substep);
        } else {
          frontCrossings[gateIndex] = sample.substep;
          if (state.status === 'ready') {
            state.startSubstep = sample.substep;
            firstHeightM = interpolate(previous.position.y, pose.position.y, fraction);
            state.status = 'active';
            startFraction = fraction;
          }
        }
      } else if (gateIndex !== state.step || frontCrossings[gateIndex] === null) {
        fail('crawl-gate-order', sample.substep);
      } else {
        gatePasses.push({ gateIndex, x: gate.x, z: (wheelZ[0] + wheelZ[1]) / 2,
          frontSubstep: frontCrossings[gateIndex], rearSubstep: sample.substep,
          elapsedSeconds: state.elapsedSeconds + (fraction - startFraction) * sample.dt });
        state.step++;
        if (state.step === gates.length) state.status = 'settling';
      }
      if (state.status === 'failed') break;
    }
    return startFraction;
  }

  function checkBodyContacts(pose, substep) {
    const actual = pose.contacts.filter(contact => contact.actualContact);
    const deep = actual.filter(contact => contact.distanceM < -penetrationM).map(contact => contactSite(contact, pose));
    const hit = actual.find(contact => contact.impulseNs >= contactImpulseNs) ??
      deep.find(site => penetratingSites.some(previousSite => sameSite(previousSite, site)))?.contact;
    penetratingSites = deep;
    if (!hit) return;
    state.contacts++;
    state.contact = { otherName: hit.otherName ?? null, otherId: hit.otherId ?? null,
      positionOnVehicle: { ...hit.positionOnVehicle }, distanceM: hit.distanceM, impulseNs: hit.impulseNs };
    fail('crawl-body-hit', substep);
  }

  function checkParking(pose, substep) {
    const inside = pose.corners.every(corner => corner.x >= stop.minX - horizontalToleranceM &&
      corner.x <= stop.maxX + horizontalToleranceM && withinWidth(corner.z, stop));
    const stopped = inside && pose.planarSpeed <= stoppedLimitMps &&
      pose.axles.some(axle => axle.supported);
    state.stoppedSubsteps = stopped ? state.stoppedSubsteps + 1 : 0;
    if (state.stoppedSubsteps >= stopSubsteps) {
      state.status = 'complete';
      state.endSubstep = substep;
    }
  }

  function observeSubstep(sample) {
    if (state.status === 'complete' || state.status === 'failed' || state.status === 'invalid') return;
    const substep = sample?.substep;
    const pose = sample && readPose(sample, car);
    if (!pose || !Number.isInteger(substep) || substep <= 0 || !Number.isFinite(sample.dt) ||
        Math.abs(sample.dt - stepSeconds) > 1e-6 || lastSubstep !== null && substep !== lastSubstep + 1) {
      fail('crawl-invalid-sample', substep);
      return;
    }
    lastSubstep = substep;
    if (!previous && state.status === 'ready' && pose.axles.some(axle => axle.x >= gates[0].x)) {
      fail('crawl-missed-start', substep);
      return;
    }
    const startFraction = previous ? checkCrossings(pose, sample) : 0;
    if (state.status === 'active' || state.status === 'settling') {
      const travelled = 1 - startFraction;
      state.elapsedSeconds += sample.dt * travelled;
      if (previous) state.distanceM += Math.hypot(pose.position.x - previous.position.x,
        pose.position.z - previous.position.z) * travelled;
      state.peakSpeedMps = Math.max(state.peakSpeedMps, pose.planarSpeed);
      state.elevationGainM = Math.max(state.elevationGainM, pose.position.y - firstHeightM);
      if (state.status === 'settling' && pose.corners.some(corner => corner.x > stop.maxX + horizontalToleranceM)) {
        fail('crawl-stop-box', substep);
      } else if (leavesCorridor(previous ?? pose, pose, corridor)) {
        fail('crawl-off-course', substep);
      } else {
        checkBodyContacts(pose, substep);
        if (state.status === 'settling') checkParking(pose, substep);
      }
    }
    previous = pose;
  }

  reset();
  return {
    observeSubstep, reset, pause,
    getState() {
      return { ...state, reached: state.step, totalCheckpoints: gates.length, stoppedSeconds: state.stoppedSubsteps / 120,
        gatePasses: gatePasses.map(pass => ({ ...pass })), contact: state.contact && {
          ...state.contact, positionOnVehicle: { ...state.contact.positionOnVehicle },
        } };
    },
  };
}
