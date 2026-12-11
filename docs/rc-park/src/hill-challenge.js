export const HILL_REASONS = Object.freeze({
  'hill-off-course': '车辆驶出爬坡线路。按 R 回到坡脚。',
  'hill-wrong-way': '请车头朝坡顶向前通过标记。按 R 重试。',
  'hill-too-low': '车辆未到标记的坡面高度。按 R 沿坡道重试。',
  'hill-missed-start': '请从坡脚开始。按 R 回到起点。',
  'hill-stop-box': '驶出了坡顶停车区，按 R 重试。',
});

const startSpeedMps = 0.12;
const signedSpeedToleranceMps = 0.001;

function interpolate(from, to, fraction) {
  return from + (to - from) * fraction;
}

export function createHillChallenge(mapId, checkpoints, summitStop = null) {
  if (!Array.isArray(checkpoints) || !checkpoints.length || checkpoints.some((gate, index) =>
    !gate || ![gate.x, gate.minY, gate.minZ, gate.maxZ].every(Number.isFinite) ||
    gate.minZ >= gate.maxZ || (index > 0 && gate.x <= checkpoints[index - 1].x))) {
    throw new RangeError('Hill checkpoints need finite geometry and increasing X positions');
  }
  const route = checkpoints.map(gate => ({ ...gate }));
  const finish = route.at(-1);
  if (summitStop && (!Number.isFinite(summitStop.maxX) || summitStop.maxX - finish.x < 0.7)) {
    throw new RangeError('The summit box must extend beyond the last checkpoint');
  }
  const crossesCorridor = ({ minZ, maxZ }, z) => z >= minZ && z <= maxZ;
  let state, previous, startHeightM, gatePasses, stoppedSeconds;

  function reset() {
    state = { mode: 'hill', mapId, status: 'ready', step: 0, elapsedSeconds: 0, distanceM: 0,
      peakSpeedMps: 0, contacts: 0, brake: null, misses: 0, reason: null, elevationGainM: 0 };
    previous = null;
    startHeightM = null;
    gatePasses = [];
    stoppedSeconds = 0;
  }

  function fail(reason) {
    state.status = 'failed';
    state.reason = reason;
    state.misses++;
  }

  function checkCrossings(pose, dt) {
    while (state.step < route.length) {
      const gate = route[state.step];
      if (!(previous.x < gate.x && pose.x >= gate.x)) return;
      const fraction = (gate.x - previous.x) / (pose.x - previous.x);
      const y = interpolate(previous.y, pose.y, fraction);
      const z = interpolate(previous.z, pose.z, fraction);
      const speed = interpolate(previous.speed, pose.speed, fraction);
      if (speed <= signedSpeedToleranceMps) return fail('hill-wrong-way');
      if (!crossesCorridor(gate, z)) return fail('hill-off-course');
      if (y < gate.minY) return fail('hill-too-low');
      gatePasses.push({ x: gate.x, y, z, elapsedSeconds: state.elapsedSeconds - dt * (1 - fraction) });
      state.step++;
    }
    state.status = summitStop ? 'settling' : 'complete';
  }

  function checkSummitStop(pose, dt) {
    if (pose.x > summitStop.maxX || pose.x < finish.x - 0.03 || !crossesCorridor(finish, pose.z) || pose.y < finish.minY) {
      return fail('hill-stop-box');
    }
    // Require clearance for the body inside the marked box, plus a continuous stationary window.
    const inside = pose.x >= finish.x + 0.25 && pose.x <= summitStop.maxX - 0.25 &&
      pose.z >= finish.minZ + 0.17 && pose.z <= finish.maxZ - 0.17;
    stoppedSeconds = inside && pose.planarSpeed <= 0.08 ? stoppedSeconds + dt : 0;
    if (stoppedSeconds + 1e-9 >= 0.35) state.status = 'complete';
  }

  function checkCorridor(pose) {
    if (state.status !== 'active' || state.step === 0 || pose.x < route[0].x) return;
    const next = route.findIndex(gate => gate.x > pose.x);
    if (next <= 0) return;
    const before = route[next - 1];
    const after = route[next];
    const fraction = (pose.x - before.x) / (after.x - before.x);
    if (!crossesCorridor({
      minZ: interpolate(before.minZ, after.minZ, fraction),
      maxZ: interpolate(before.maxZ, after.maxZ, fraction),
    }, pose.z)) fail('hill-off-course');
  }

  function update(pose, dt) {
    if (state.status === 'complete' || state.status === 'failed' || !Number.isFinite(dt) || dt <= 0 ||
        !pose || ![pose.x, pose.y, pose.z, pose.speed, pose.planarSpeed].every(Number.isFinite)) return;
    if (!previous) {
      startHeightM = pose.y;
      if (pose.x >= route[0].x) return fail('hill-missed-start');
    }
    if (state.status === 'ready' && (pose.planarSpeed >= startSpeedMps || previous?.x < route[0].x && pose.x >= route[0].x)) {
      state.status = 'active';
    }
    if (state.status === 'active' || state.status === 'settling') {
      state.elapsedSeconds += dt;
      state.peakSpeedMps = Math.max(state.peakSpeedMps, pose.planarSpeed);
      state.elevationGainM = Math.max(state.elevationGainM, pose.y - startHeightM);
      if (previous) {
        state.distanceM += Math.hypot(pose.x - previous.x, pose.z - previous.z);
        if (state.status === 'active') {
          checkCrossings(pose, dt);
          checkCorridor(pose);
        }
        if (state.status === 'settling') checkSummitStop(pose, dt);
      }
    }
    previous = { x: pose.x, y: pose.y, z: pose.z, speed: pose.speed };
  }

  reset();
  return {
    update, reset,
    touch() {
      if (state.status === 'ready' || state.status === 'active' || state.status === 'settling') state.contacts++;
    },
    getState() {
      return { ...state, reached: state.step, totalCheckpoints: route.length,
        gatePasses: gatePasses.map(point => ({ ...point })) };
    },
  };
}
