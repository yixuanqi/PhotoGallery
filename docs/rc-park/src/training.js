export const TRAINING_MODES = Object.freeze({
  route: {
    title: '穿门停车',
    description: '穿过桩门，绕过远桩，转头迎面驶入停车框。',
    objectives: ['穿过桩门', '绕远桩掉头', '迎面停入框', '停车完成'],
  },
  brake: {
    title: '直线刹停',
    description: '沿引导线直行，达到 1.5 m/s 后按住空格，比较不同初速的停车距离。',
    objectives: ['直线加速至 1.5 m/s', '按住空格刹车', '等车停稳', '刹停完成'],
  },
  slalom: {
    title: '交替绕桩',
    description: '沿车头初始方向前进，依次驶过标在桩远侧、近侧的色带。',
    objectives: ['第 1 桩远侧', '第 2 桩近侧', '第 3 桩远侧', '第 4 桩近侧', '通过终点线', '绕桩完成'],
  },
  sandbox: {
    title: '自由试车',
    description: '自由驾驶，观察车速、行驶距离和场地接触。',
    objectives: ['自由驾驶'],
  },
});

export const TRAINING_REASONS = Object.freeze({
  'brake-too-slow': '起刹速度低于 1.5 m/s，松开空格后重新起步。',
  'brake-outside-lane': '请沿引导线朝前直行后再刹车。',
  'brake-released': '车辆还在移动时松开了刹车，按 R 重试。',
  'brake-lane-exit': '刹车过程中驶出直线通道，按 R 重试。',
  'brake-contact': '刹车过程中发生碰撞，按 R 重试。',
  'slalom-wrong-side': '从有色带的一侧绕桩，退回这一桩前重新通过。',
  'slalom-wrong-way': '请调头前进通过色带，倒车经过不计入。',
  'slalom-finish-lane': '从终点色带内驶过，驶回终点线前重试。',
});

const BRAKE = Object.freeze({ minimumSpeed: 1.5, restSpeed: 0.08, restSeconds: 0.35,
  laneZ: 1, laneHalfWidth: 0.55, maxHeadingError: 20 });
const startSpeed = 0.12;
export const SLALOM = Object.freeze({
  centerZ: -1.25,
  minimumClearance: 0.40,
  maximumClearance: 1.40,
  gates: Object.freeze([
    Object.freeze({ x: -2.4, side: 1 }),
    Object.freeze({ x: 0.25, side: -1 }),
    Object.freeze({ x: 2.85, side: 1 }),
    Object.freeze({ x: 5.45, side: -1 }),
  ]),
  finishX: 6.65,
});

export function createTraining(mode) {
  let state, previous, brakeStart, brakeWasDown, stableSeconds;

  function reset() {
    state = { mode, status: 'ready', step: 0, elapsedSeconds: 0,
      distanceM: 0, peakSpeedMps: 0, contacts: 0, brake: null, misses: 0, reason: null };
    previous = null;
    brakeStart = null;
    brakeWasDown = false;
    stableSeconds = 0;
  }

  function startBrake(pose, pressed) {
    const aligned = Math.abs(pose.heading - 90) <= BRAKE.maxHeadingError &&
      Math.abs(pose.z - BRAKE.laneZ) <= BRAKE.laneHalfWidth;
    const enoughSpeed = pose.speed >= BRAKE.minimumSpeed;
    state.step = aligned && enoughSpeed ? 1 : 0;
    if (!pressed && state.step === 1) state.reason = null;
    if (!pressed || brakeWasDown) return;
    if (!aligned || !enoughSpeed) {
      state.reason = aligned ? 'brake-too-slow' : 'brake-outside-lane';
      return;
    }
    brakeStart = { x: pose.x, z: pose.z, elapsedSeconds: state.elapsedSeconds };
    state.step = 2;
    state.reason = null;
    state.brake = { startSpeedMps: pose.speed, stopDistanceM: null, stopSeconds: null };
  }

  function failBrake(reason) {
    state.reason = reason;
    state.status = 'failed';
  }

  function measureBrake(pose, dt, pressed) {
    if (Math.abs(pose.z - BRAKE.laneZ) > BRAKE.laneHalfWidth) {
      failBrake('brake-lane-exit');
      return;
    }
    if (pose.planarSpeed > BRAKE.restSpeed) {
      if (!pressed) {
        failBrake('brake-released');
        return;
      }
      stableSeconds = 0;
      state.status = 'active';
      state.brake.stopDistanceM = null;
      state.brake.stopSeconds = null;
      return;
    }
    if (state.status !== 'settling') {
      state.status = 'settling';
      state.brake.stopDistanceM = Math.hypot(pose.x - brakeStart.x, pose.z - brakeStart.z);
      state.brake.stopSeconds = state.elapsedSeconds - brakeStart.elapsedSeconds;
      return;
    }
    stableSeconds += dt;
    if (stableSeconds + 1e-9 < BRAKE.restSeconds) return;
    state.status = 'complete';
    state.step = 3;
  }

  function checkGate(pose) {
    const gate = SLALOM.gates[state.step];
    const gateX = gate?.x ?? SLALOM.finishX;
    if (!previous || previous.x >= gateX || pose.x < gateX) return;

    // Evaluate at the crossing plane so speed and display cadence cannot move the scored gate.
    const fraction = (gateX - previous.x) / (pose.x - previous.x);
    const crossingZ = previous.z + fraction * (pose.z - previous.z);
    const lateral = crossingZ - SLALOM.centerZ;
    const clearance = gate ? lateral * gate.side : Math.abs(lateral);
    const minimum = gate ? SLALOM.minimumClearance : 0;
    if (pose.speed <= 0.05) state.reason = 'slalom-wrong-way';
    else if (clearance < minimum || clearance > SLALOM.maximumClearance) {
      state.reason = gate ? 'slalom-wrong-side' : 'slalom-finish-lane';
    } else {
      state.reason = null;
      state.step++;
      if (!gate) state.status = 'complete';
      return;
    }
    state.misses++;
  }

  function update(pose, dt, { route, brakeRequested = pose.control?.brake ?? false } = {}) {
    if (dt <= 0 || state.status === 'complete' || state.status === 'failed') return;
    if (state.status === 'ready' && pose.planarSpeed >= startSpeed) state.status = 'active';
    if (state.status !== 'ready') {
      state.elapsedSeconds += dt;
      state.peakSpeedMps = Math.max(state.peakSpeedMps, pose.planarSpeed);
      if (previous) state.distanceM += Math.hypot(pose.x - previous.x, pose.z - previous.z);
    }
    if (mode === 'route' && route) {
      state.contacts = route.coneTouches;
      state.step = route.stage;
      if (route.parked) state.status = 'complete';
    } else if (mode === 'brake') {
      if (brakeStart) measureBrake(pose, dt, brakeRequested);
      else startBrake(pose, brakeRequested);
      brakeWasDown = brakeRequested;
    } else if (mode === 'slalom') {
      checkGate(pose);
    }
    previous = { x: pose.x, z: pose.z };
  }

  function touch() {
    if (mode === 'route' || state.status === 'complete' || state.status === 'failed') return;
    state.contacts++;
    if (mode === 'brake' && brakeStart) failBrake('brake-contact');
  }

  reset();
  return { reset, update, touch,
    getState() { return { ...state, brake: state.brake && { ...state.brake } }; } };
}

function groundMark(pc, parent, name, x, z, width, depth, material) {
  const mark = new pc.Entity(name);
  mark.setPosition(x, 0.001, z);
  mark.setLocalScale(width, 0.002, depth);
  mark.addComponent('render', { type: 'box', material, castShadows: false });
  parent.addChild(mark);
  return mark;
}

function color(pc, hex) {
  const material = new pc.StandardMaterial();
  material.diffuse = new pc.Color().fromString(hex);
  material.gloss = 0.02;
  material.update();
  return material;
}

export function createBrakeLane(pc, parent) {
  const group = new pc.Entity('Brake training guide');
  parent.addChild(group);
  group.enabled = false;
  const cream = color(pc, '#efe1bd');
  for (const side of [-1, 1]) {
    const z = BRAKE.laneZ + side * BRAKE.laneHalfWidth;
    for (let x = -5.2; x < 1.5; x += 0.55) groundMark(pc, group, 'Lane dash', x, z, 0.33, 0.045, cream);
  }
  return { setActive(active) { group.enabled = active; } };
}

export function createSlalomMarkers(pc, app, parent) {
  const group = new pc.Entity('Slalom practice course');
  parent.addChild(group);
  group.enabled = false;
  const orange = color(pc, '#ea7b42');
  const cream = color(pc, '#f0e3c5');
  const gold = color(pc, '#e6be65');
  const mint = color(pc, '#77baad');
  const bands = [
    { y: 0.055, height: 0.09, base: 0.09, peak: 0.06, material: orange },
    { y: 0.121, height: 0.043, base: 0.06, peak: 0.046, material: cream },
    { y: 0.188, height: 0.09, base: 0.046, peak: 0.016, material: orange },
  ].map(band => ({ ...band, mesh: pc.Mesh.fromGeometry(app.graphicsDevice, new pc.ConeGeometry({
    height: band.height, baseRadius: band.base, peakRadius: band.peak, capSegments: 10, heightSegments: 1,
  })) }));
  const centerZ = SLALOM.centerZ;
  const markers = SLALOM.gates.map(({ x, side }, index) => {
    const cone = new pc.Entity(`Slalom cone ${index + 1}`);
    cone.setPosition(x, 0.11, centerZ);
    cone.addComponent('collision', { type: 'box', halfExtents: new pc.Vec3(0.082, 0.11, 0.082) });
    cone.addComponent('rigidbody', { type: pc.BODYTYPE_STATIC, friction: 0.86, restitution: 0.02 });
    group.addChild(cone);
    for (const band of bands) {
      const part = new pc.Entity('Cone band');
      part.setLocalPosition(0, band.y - 0.11, 0);
      part.addComponent('render', { meshInstances: [new pc.MeshInstance(band.mesh, band.material)] });
      cone.addChild(part);
    }
    const foot = groundMark(pc, group, 'Cone foot', x, centerZ, 0.215, 0.215, orange);
    foot.setPosition(x, .012, centerZ);
    foot.setLocalScale(.215, .024, .215);
    const stripCenter = (SLALOM.minimumClearance + SLALOM.maximumClearance) / 2;
    groundMark(pc, group, 'Required side', x, centerZ + side * stripCenter,
      0.095, SLALOM.maximumClearance - SLALOM.minimumClearance, side > 0 ? gold : mint);
    return cone;
  });
  for (let section = -4; section <= 4; section++) {
    groundMark(pc, group, 'Finish stripe', SLALOM.finishX, centerZ + section * 0.30, 0.10, 0.22, cream);
  }
  return { markers, setActive(active) { group.enabled = active; } };
}
