import { CAMERA_CONFIG, createCameras } from './cameras.js';
import { COURSE, FIELD, buildCourse, createRoute } from './course.js';
import { buildParkScenery } from './scenery.js';
import { carSpec, createVehicle, loadPhysics } from './vehicle.js';
import { createPlayerInput } from './player-input.js';
import { createPracticeTerrain } from './practice-terrain.js';
import { createTraining, createSlalomMarkers, createBrakeLane, TRAINING_MODES, TRAINING_REASONS } from './training.js';
import { createTrainingProgress } from './training-progress.js';
import { createReview } from './review.js';
import { OFFROAD_MAPS, createOffroadMaps } from './offroad-maps.js';
import { DEFAULT_SETUP, GARAGE_OPTIONS, normalizeSetup } from './garage-options.js';
import { HILL_REASONS, createHillChallenge } from './hill-challenge.js';
import { CRAWL_REASONS, createCrawlChallenge } from './crawl-challenge.js';
import { CRAWL_COURSE } from './crawl-course.js';
import { createExpeditionMenu } from './expedition-menu.js';
import { createGarageScene } from './garage-scene.js';
import { createGarageCinematic } from './garage-cinematic.js';
import { createPavingLookup } from './garage-floor.js';
import { observePhysicsSubsteps } from './wheel-ground.js';

const pc = globalThis.pc;
const canvas = document.querySelector('#park');
const stageElement = document.querySelector('#stage');
const status = document.querySelector('#status');
const cameraButton = document.querySelector('#camera');
const orbitButton = document.querySelector('#orbit');
const orbitHelp = document.querySelector('#orbit-help');
const resetButton = document.querySelector('#reset');
const reverseLink = document.querySelector('#reverse-mode');
const reverseHelp = document.querySelector('#reverse-help');
const speedLabel = document.querySelector('#speed');
const throttleLimitLabel = document.querySelector('#throttle-limit');
const throttleCommandLabel = document.querySelector('#throttle-command');
const steps = [...document.querySelectorAll('#route li')];
const modeSelect = document.querySelector('#practice-mode');
const instruction = document.querySelector('#practice-instruction');
const practiceResult = document.querySelector('#practice-result');
const practiceBest = document.querySelector('#practice-best');
const practiceTime = document.querySelector('#practice-time');
const practiceDistance = document.querySelector('#practice-distance');
const practiceContacts = document.querySelector('#practice-contacts');
const practiceDevice = document.querySelector('#practice-device');
const reviewButton = document.querySelector('#review-run');
const worldButton = document.querySelector('#world-menu');
const fieldName = document.querySelector('#field-name');
const hillProgress = document.querySelector('#hill-progress');
const installedSetup = document.querySelector('#installed-setup');
const garageButton = document.querySelector('#enter-garage');
const garagePanel = document.querySelector('#garage-panel');
const garageWorkbench = garagePanel.querySelector('.garage-workbench');
const garagePress = document.querySelector('#garage-press');
const garageBay = document.querySelector('#garage-bay');
const garageBodyHeight = document.querySelector('#garage-body-height');
const garageMass = document.querySelector('#garage-mass');
const garageNote = document.querySelector('#garage-action-note');
const tireNote = document.querySelector('#garage-tire-note');
const garageViews = [...document.querySelectorAll('[data-garage-view]')];
const SPEED_UNIT = '<small>m/s</small>';
const simulationTick = 1 / 60;
const throttleStep = 10;
const driveKeys = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD']);
const query = new URLSearchParams(location.search);
const testEnabled = query.get('qa') === '1';
const reverseMode = query.get('reverse') === 'experiment' ? 'experiment' : 'classic';
const maps = { park: { title: '公园训练场', description: '硬地穿门、直线制动、绕桩，或在练习区自由试车。', spawn: COURSE.spawn },
  ...OFFROAD_MAPS };
const savedSetupKey = 'rc-park-garage-v1';

function setLighting(app, parent) {
  app.scene.ambientLight = new pc.Color(0.56, 0.59, 0.64);
  app.scene.exposure = 1;
  app.scene.fog.type = pc.FOG_LINEAR;
  app.scene.fog.color = new pc.Color(0.69, 0.75, 0.82);
  app.scene.fog.start = 21;
  app.scene.fog.end = 82;
  const sun = new pc.Entity('Late afternoon sun');
  sun.addComponent('light', {
    type: 'directional', color: new pc.Color(1, 0.95, 0.89), intensity: 1.48,
    castShadows: true, shadowResolution: 2048, shadowDistance: 37,
    shadowBias: 0.16, normalOffsetBias: 0.012, shadowType: pc.SHADOW_PCF5
  });
  sun.setEulerAngles(-46, 0, -31);
  parent.addChild(sun);
}

async function start() {
  await loadPhysics(pc);
  const app = new pc.Application(canvas, {
    keyboard: new pc.Keyboard(window),
    graphicsDeviceOptions: { antialias: true, alpha: false, depth: true, powerPreference: 'high-performance' }
  });
  app.autoRender = false;
  app.timeScale = 0;
  app.setCanvasFillMode(pc.FILLMODE_NONE);
  app.setCanvasResolution(pc.RESOLUTION_AUTO);
  const resize = () => {
    app.resizeCanvas(stageElement.clientWidth, stageElement.clientHeight);
    app.renderNextFrame = true;
  };
  new ResizeObserver(resize).observe(stageElement);
  resize();

  const park = new pc.Entity('RC Park');
  app.root.addChild(park);
  const courseParent = new pc.Entity('Practice hardstand');
  const sceneryParent = new pc.Entity('Park perimeter');
  park.addChild(courseParent);
  park.addChild(sceneryParent);
  const cameras = createCameras(pc, park, canvas, () => { app.renderNextFrame = true; });
  setLighting(app, park);
  app.start();

  const { markers, curbs } = buildCourse(pc, app, courseParent);
  const playerInput = createPlayerInput(window);
  const terrain = createPracticeTerrain(pc, app, courseParent);
  const offroad = createOffroadMaps(pc, app, park);
  const slalom = createSlalomMarkers(pc, app, courseParent);
  const brakeLane = createBrakeLane(pc, courseParent);
  const neutral = { throttle: 0, steering: 0, brake: false };
  const activeDriveKeys = new Set();
  let keyboardThrottleLimit = 100;
  let garageActive = false;
  let reviewOpen = false;
  let menuOpen = false;
  function readInput(keyboard) {
    if (garageActive || reviewOpen || menuOpen || document.activeElement instanceof HTMLSelectElement) return neutral;
    if (keyboard.throttle <= 0 || keyboardThrottleLimit === 100) return playerInput.read(keyboard);
    return playerInput.read({ ...keyboard, throttle: keyboard.throttle * keyboardThrottleLimit / 100 });
  }
  const vehicle = createVehicle(pc, app, COURSE.spawn, {
    model: testEnabled && query.get('art') === 'kenney' ? 'kenney' : 'quaternius',
    captureTelemetry: testEnabled,
    reverseMode,
    inputAdapter: readInput,
    canUseKeyboardKey: code => activeDriveKeys.has(code),
    curbs,
    surfaceAt: (x, z) => garageActive ? null : offroad.surfaceAt(x, z) ?? terrain.gripAt(x, z)
  });
  await Promise.all([vehicle.ready, buildParkScenery(pc, app, { parent: sceneryParent, ...FIELD })]);
  const garage = createGarageScene(pc, app, park, canvas, garageWorkbench, vehicle, () => { app.renderNextFrame = true; });
  const getPaving = createPavingLookup(pc);
  const cinematic = createGarageCinematic(pc, garage, vehicle,
    opening => garagePanel.style.setProperty('--garage-opening', opening));

  const route = createRoute(carSpec.length, carSpec.width);
  const coneSet = new Set(Object.values(markers));
  let training = createTraining('route');
  let mapId = 'park';
  let routeId = 'standard';
  let stopCrawlObservation = null;
  let lastTrainingStatus = training.getState().status;
  const slalomCones = new Set(slalom.markers);
  let storage;
  try { storage = window.localStorage; } catch { /* Browser storage is optional. */ }
  let setup = DEFAULT_SETUP;
  try { setup = normalizeSetup(JSON.parse(storage?.getItem(savedSetupKey) ?? 'null')); }
  catch { /* A damaged local record falls back to the stock configuration. */ }
  vehicle.setSetup(setup);
  const progressStores = new Map();
  function progressForSelection() {
    const batteryKey = setup.battery && setup.battery !== 'stock' ? `:${setup.battery}` : '';
    const routeKey = routeId === 'crawl' ? ':crawl' : '';
    const profile = [mapId, setup.tires, setup.gearing, setup.suspension].join(':') + batteryKey + routeKey;
    const key = profile === 'park:stock:stock:stock' ? 'rc-park-best-v1' : `rc-park-best-v2:${profile}`;
    if (!progressStores.has(key)) progressStores.set(key, createTrainingProgress(storage, key));
    return progressStores.get(key);
  }
  let progress = progressForSelection();
  vehicle.entity.collision.on('collisionstart', ({ other }) => {
    if (garageActive || cinematic.active || routeId === 'crawl') return;
    const courseCone = coneSet.has(other);
    if (courseCone) route.touch();
    if (training.getState().mode !== 'route' &&
        (courseCone || slalomCones.has(other) || other.name.endsWith('curb collider') ||
        other.name.startsWith('Offroad barrier'))) training.touch();
  });
  let tick = 0;
  let frameRemainder = 0;
  let displayStage = -1;
  let displaySpeed = '';
  let fixedCamera = CAMERA_CONFIG.selected;
  let orbitActive = false;
  let setupAtEntry;
  function recenterInputs() {
    activeDriveKeys.clear();
    playerInput.recenter();
    vehicle.recenterInput();
    updateThrottleHud(null);
  }
  function pauseScene() {
    recenterInputs();
    training.pause?.();
    frameRemainder = 0;
    app.autoRender = false;
  }
  function resumeScene() {
    recenterInputs();
    app.autoRender = !testEnabled;
    app.renderNextFrame = true;
    canvas.focus({ preventScroll: true });
  }
  const review = createReview({
    onOpen() {
      reviewOpen = true;
      pauseScene();
    },
    onClose() {
      reviewOpen = false;
      resumeScene();
    }
  });
  review.reset('route');
  const menu = createExpeditionMenu({
    maps, garage: Object.fromEntries(['tires', 'gearing', 'suspension'].map(slot => [slot, GARAGE_OPTIONS[slot]])), defaults: DEFAULT_SETUP,
    onPause() { menuOpen = true; pauseScene(); },
    onResume() { menuOpen = false; resumeScene(); },
    onLaunch: launchMap
  });
  const garageFields = Object.entries(GARAGE_OPTIONS).map(([slot, options]) => {
    const field = document.querySelector(`#garage-${slot}`);
    for (const [id, option] of Object.entries(options)) field.add(new Option(option.label, id));
    field.addEventListener('change', () => {
      applyGarageSetup({ ...setup, [slot]: field.value });
      if (slot === 'battery') garage.setBayOpen(true);
      if (slot === 'tires') garage.setFocus('tires');
      updateGarageHud();
    });
    return { slot, field };
  });

  // Keep control and route updates aligned to Bullet regardless of rendering cadence.
  // Preserve the engine's render loop and advance its update at fixed 60 Hz intervals.
  const updateTick = app.update.bind(app);
  function simulateTick() {
    if (cinematic.active) { cinematic.advance(simulationTick); return; }
    if (garageActive) garage.beforeTick(simulationTick);
    updateTick(simulationTick);
  }
  function advanceFrame(dt, { beforeTick, afterTick } = {}) {
    if (!Number.isFinite(dt) || dt < 0) throw new RangeError('Expected finite, non-negative frame time');
    const elapsed = Math.min(dt, app.maxDeltaTime);
    if (garageActive && !cinematic.active) garage.advanceCamera(elapsed);
    frameRemainder += elapsed;
    while (frameRemainder + 1e-9 >= simulationTick) {
      frameRemainder = Math.max(0, frameRemainder - simulationTick);
      beforeTick?.(tick + 1);
      simulateTick();
      afterTick?.(tick);
    }
  }
  app.update = dt => {
    if (dt <= 0 || reviewOpen || menuOpen) return;
    if (cinematic.active) cinematic.advance(dt);
    else advanceFrame(dt);
  };

  function setText(element, value) {
    if (element.textContent !== value) element.textContent = value;
  }

  function applyGarageSetup(nextSetup) {
    setup = normalizeSetup(nextSetup);
    vehicle.setSetup(setup);
    try { storage?.setItem(savedSetupKey, JSON.stringify(setup)); } catch { /* Keep this setup in memory. */ }
    progress = progressForSelection();
  }

  function resetRunReview() {
    const mode = training.getState().mode;
    review.reset(mode === 'hill' ? `hill-${mapId}` : mode,
      { map: mapId, setup, ...(routeId === 'crawl' && { routeId }) });
  }

  function updateGarageHud(pose = vehicle.getState()) {
    const current = garage.getState();
    setText(garageBodyHeight, `${(current.referenceHeightM * 1000).toFixed(1)} mm`);
    setText(garageMass, Number.isFinite(pose.massKg) ? `${pose.massKg.toFixed(2)} kg` : '');
    setText(tireNote, GARAGE_OPTIONS.tires[setup.tires].description);
    setText(garageNote, current.phase === 'pressing' ? `正在下压 · ${current.pressForceNewtons} N` :
      current.phase === 'recovering' ? '载荷已撤除 · 观察回弹' : '可用同一机位比较悬架回弹。');
    garagePress.disabled = current.phase !== 'idle';
    garageBay.setAttribute('aria-pressed', String(current.bayOpen));
    setText(garageBay, current.bayOpen ? '关闭电池仓' : '打开电池仓');
    for (const { slot, field } of garageFields) if (field.value !== setup[slot]) field.value = setup[slot];
    for (const button of garageViews) button.setAttribute('aria-pressed', String(button.dataset.garageView === current.focus));
  }

  function enterGarage() {
    if (garageActive || cinematic.active || menuOpen || reviewOpen) return;
    const field = cameras.getShot();
    const { heading, x, z } = vehicle.getState();
    const ground = mapId === 'park'
      ? terrain.findPavingAt(x, z) ?? courseParent.findByName('Hardstand')
      : offroad.getActiveTerrain();
    cameras.setEnabled(false);
    setupAtEntry = setup;
    recenterInputs();
    training.pause?.();
    frameRemainder = 0;
    stageElement.dataset.scene = 'garage-transition';
    garagePanel.style.setProperty('--garage-opening', 0);
    garagePanel.hidden = false;
    garagePanel.inert = true;
    cinematic.enter(field, heading, getPaving(ground), () => {
      garageActive = true;
      vehicle.setReplayInput(null);
      vehicle.setGarageInspection(true);
      garage.setReady(true);
      stageElement.dataset.scene = 'garage';
      garagePanel.inert = false;
      updateGarageHud();
    });
    canvas.focus({ preventScroll: true });
    app.renderNextFrame = true;
  }

  function leaveGarage() {
    if (!garageActive) return;
    garageActive = false;
    garage.setReady(false);
    garage.close();
    vehicle.setGarageInspection(false);
    delete stageElement.dataset.scene;
    garagePanel.hidden = true;
    cameras.setEnabled(true);
  }

  function returnToField() {
    if (!garageActive || cinematic.active || menuOpen) return;
    garagePanel.inert = true;
    stageElement.dataset.scene = 'garage-transition';
    canvas.focus({ preventScroll: true });
    cinematic.exit(() => {
      leaveGarage();
      recenterInputs();
      cameras.follow(vehicle.getState());
      if (['tires', 'gearing', 'suspension', 'battery'].some(slot => setup[slot] !== setupAtEntry[slot])) {
        route.reset();
        training.reset();
        lastTrainingStatus = training.getState().status;
        resetRunReview();
      }
      updateHud();
      updateTrainingHud();
    });
  }

  function brakeLabel(brake) {
    return `${brake.startSpeedMps.toFixed(2)} m/s → 0 · ${brake.stopDistanceM.toFixed(3)} m · ${brake.stopSeconds.toFixed(2)} s`;
  }

  function updateTrainingHud() {
    const state = training.getState();
    const hill = state.mode === 'hill';
    const crawl = state.mode === 'crawl';
    const objectives = TRAINING_MODES[state.mode]?.objectives;
    const best = progress.get(state.mode);
    const device = playerInput.getState();
    setText(practiceTime, `${state.elapsedSeconds.toFixed(1)} s`);
    setText(practiceDistance, `${state.distanceM.toFixed(1)} m`);
    setText(practiceContacts, String(state.contacts));
    if (crawl) {
      const gate = CRAWL_COURSE.gates[state.step];
      setText(instruction, gate ? `沿标线慢行 · ${gate.label}` : state.status === 'complete'
        ? '已在停车袋内停稳' : '松油门，在停车袋内按空格停稳');
      setText(hillProgress, `过门 ${state.reached}/${state.totalCheckpoints} · 停稳 ${(state.stoppedSubsteps / 120).toFixed(2)}/0.35 s`);
    } else if (hill) {
      const upcoming = maps[mapId].checkpoints[state.step];
      setText(instruction, upcoming ? `沿标线驶向 ${state.step + 1} 号检查点 · ${upcoming.label}` :
        state.status === 'settling' ? '松开油门，在坡顶方框内按住空格停稳。' : '已通过最后一个检查点');
      setText(hillProgress, `检查点 ${state.reached}/${state.totalCheckpoints} · 爬升 ${state.elevationGainM.toFixed(2)} m`);
    } else {
      setText(instruction, state.mode === 'sandbox' ? '从起点看，正前方是沙地，左侧是缓坡，右侧有错位起伏和湿滑路面。' :
        objectives[Math.min(state.step, objectives.length - 1)] ?? '');
    }
    hillProgress.hidden = !hill && !crawl;
    installedSetup.hidden = mapId === 'park' && Object.entries(setup).every(([slot, option]) => option === DEFAULT_SETUP[slot]);
    if (!installedSetup.hidden) setText(installedSetup, Object.entries(setup)
      .map(([slot, option]) => GARAGE_OPTIONS[slot][option].label).join(' · '));
    reviewButton.disabled = !review.hasRun();
    practiceDevice.hidden = !device.connected;
    setText(practiceDevice, device.ready ? '手柄就绪' : '手柄回中');
    const enoughForFeedback = state.reason || state.status === 'complete' || state.status === 'failed' || state.status === 'invalid';
    practiceResult.hidden = !enoughForFeedback;
    if (enoughForFeedback) {
      const message = CRAWL_REASONS[state.reason] ?? HILL_REASONS[state.reason] ?? TRAINING_REASONS[state.reason] ??
        (state.status === 'failed' || state.status === 'invalid' ? '本次练习未完成 · R 重试' :
        state.brake ? brakeLabel(state.brake) : '已完成 · R 再练一次');
      setText(practiceResult, message);
    }
    practiceBest.hidden = !best;
    if (best) {
      const gateResult = state.mode === 'slalom' ? ` · 错桩 ${best.misses} 次` : '';
      setText(practiceBest, best.brake ? `最佳制动 ${brakeLabel(best.brake)}` :
        `最佳 ${best.elapsedSeconds.toFixed(1)} s · 碰撞 ${best.contacts} 次${gateResult}`);
    }
  }

  function updateHud(pose = vehicle.getState()) {
    updateThrottleHud(pose.control);
    const speed = Math.abs(pose.speed).toFixed(1);
    if (speed !== displaySpeed) {
      speedLabel.innerHTML = `${speed} ${SPEED_UNIT}`;
      displaySpeed = speed;
    }

    const current = route.getState().stage;
    if (current === displayStage) return;
    displayStage = current;
    steps.forEach((step, index) => {
      step.classList.toggle('current', index === current);
      step.classList.toggle('complete', index < current);
      if (index === current) step.setAttribute('aria-current', 'step');
      else step.removeAttribute('aria-current');
    });
    steps[2].textContent = current === 3 ? '停车完成' : '迎面停入框';
  }

  function updateThrottleHud(control) {
    const throttle = control?.throttle ?? 0;
    const magnitude = `${Number((Math.abs(throttle) * 100).toFixed(1))}%`;
    const braking = control?.escState === 'braking' || control?.escState === 'await-neutral';
    setText(throttleLimitLabel, `${keyboardThrottleLimit}%`);
    setText(throttleCommandLabel, braking ? '制动' : `${throttle > 0 ? '前进' : throttle < 0 ? '倒车' : '中位'} ${magnitude}`);
  }

  function getState() {
    const pose = vehicle.getState();
    // PlayCanvas advances its rigidbody system before the app update listeners set wheel commands.
    if (pose.control) pose.control = { ...pose.control, commandTick: tick, physicsApplyTick: tick + 1 };
    const session = training.getState();
    let camera = cameras.getState();
    if (garageActive || cinematic.active) {
      const shot = garage.getShot();
      camera = { ...camera, id: 'garage', path: 'RC Park/Workshop/Garage inspection camera',
        position: [shot.position.x, shot.position.y, shot.position.z], target: [shot.target.x, shot.target.y, shot.target.z],
        rotation: [shot.rotation.x, shot.rotation.y, shot.rotation.z, shot.rotation.w], fov: shot.fov, viewportWidth: shot.width };
    }
    return { map: mapId, routeId, keyboardThrottleLimit, vehicle: pose, camera, route: route.getState(), tick, training: session,
      garage: garage.getState(), transition: cinematic.getState(), best: progress.get(session.mode), device: playerInput.getState() };
  }
  function selectCamera(id) {
    cameras.select(id, vehicle.getState());
    orbitActive = id === 'orbit';
    if (!orbitActive) fixedCamera = id;
    cameraButton.querySelector('span').textContent = `机位 ${fixedCamera}`;
    orbitButton.setAttribute('aria-pressed', String(orbitActive));
    orbitHelp.hidden = !orbitActive;
    if (orbitActive) canvas.setAttribute('aria-describedby', 'orbit-help');
    else canvas.removeAttribute('aria-describedby');
    app.renderNextFrame = true;
  }
  function toggleCamera() {
    if (orbitActive) selectCamera(fixedCamera);
    else selectCamera(fixedCamera === 'A' ? 'B' : 'A');
  }
  function toggleOrbit() {
    selectCamera(orbitActive ? fixedCamera : 'orbit');
  }
  function reset() {
    recenterInputs();
    vehicle.reset(routeId === 'crawl' ? CRAWL_COURSE.spawn : maps[mapId].spawn);
    route.reset();
    training.reset();
    if (routeId === 'crawl' && !stopCrawlObservation) training.observeSubstep(null);
    lastTrainingStatus = training.getState().status;
    resetRunReview();
    const pose = vehicle.getState();
    cameras.follow(pose);
    updateHud(pose);
    updateTrainingHud();
    app.renderNextFrame = true;
  }

  function selectTraining(mode) {
    if (!Object.hasOwn(TRAINING_MODES, mode)) return;
    training = createTraining(mode);
    terrain.setActive(mode === 'sandbox');
    slalom.setActive(mode === 'slalom');
    brakeLane.setActive(mode === 'brake');
    document.querySelector('#route').hidden = mode !== 'route';
    reset();
  }

  function launchMap(id, nextSetup, nextRouteId = 'standard') {
    if (cinematic.active || !Object.hasOwn(maps, id)) return;
    leaveGarage();
    stopCrawlObservation?.();
    stopCrawlObservation = null;
    mapId = id;
    routeId = id === 'mud' && nextRouteId === 'crawl' ? 'crawl' : 'standard';
    applyGarageSetup({ ...setup, ...nextSetup });
    const parkActive = id === 'park';
    courseParent.enabled = sceneryParent.enabled = parkActive;
    offroad.setActive(parkActive ? null : id, routeId);
    vehicle.setSetup(setup);
    progress = progressForSelection();
    modeSelect.closest('.training-selector').hidden = !parkActive;
    fieldName.textContent = parkActive ? '公园 RC 练习场' : routeId === 'crawl'
      ? `${maps[id].title} · ${CRAWL_COURSE.title}` : maps[id].title;
    const camera = routeId === 'crawl' ? CRAWL_COURSE.camera ?? maps[id].camera : maps[id].camera;
    cameras.configureField(camera, maps[id].sky);
    selectCamera(CAMERA_CONFIG.selected);
    if (parkActive) {
      selectTraining(modeSelect.value);
      return;
    }
    terrain.setActive(false);
    slalom.setActive(false);
    brakeLane.setActive(false);
    document.querySelector('#route').hidden = true;
    if (routeId === 'crawl') {
      training = createCrawlChallenge(id, CRAWL_COURSE, carSpec);
      if (vehicle.getState().model === 'quaternius') {
        stopCrawlObservation = observePhysicsSubsteps(app.systems.rigidbody, sample => {
          if (!garageActive && !cinematic.active && !menuOpen && !reviewOpen) training.observeSubstep(sample);
        });
      }
    } else {
      training = createHillChallenge(id, maps[id].checkpoints, maps[id].summitStop);
    }
    reset();
  }

  app.on('update', (dt) => {
    if (dt <= 0) return;
    tick++;
    const pose = vehicle.getState();
    if (garageActive) {
      updateGarageHud(pose);
      return;
    }
    cameras.follow(pose);
    if (routeId !== 'crawl') {
      if (training.getState().mode === 'route') route.update(pose, dt);
      training.update(pose, dt, { route: route.getState() });
    }
    const session = training.getState();
    const priorStatus = lastTrainingStatus;
    lastTrainingStatus = session.status;
    if (session.status === 'complete' && priorStatus !== 'complete') progress.save(session);
    review.record(tick, pose, session);
    updateHud(pose);
    if (tick % 6 === 0 || session.status !== priorStatus) updateTrainingHud();
  });
  const handled = new Set([...driveKeys, 'KeyQ', 'KeyE', 'KeyC', 'KeyV', 'KeyR', 'KeyM', 'KeyG']);
  const garageKeys = {
    ArrowLeft: () => garage.move(-.11), ArrowRight: () => garage.move(.11),
    ArrowUp: () => garage.move(0, .08), ArrowDown: () => garage.move(0, -.08),
    Equal: () => garage.move(0, 0, -.16), NumpadAdd: () => garage.move(0, 0, -.16),
    Minus: () => garage.move(0, 0, .16), NumpadSubtract: () => garage.move(0, 0, .16),
    KeyP: () => garage.press(), KeyB: () => garage.setBayOpen(!garage.getState().bayOpen),
    KeyM: () => menu.open(mapId, setup, '车库', routeId), Escape: returnToField
  };
  window.addEventListener('keydown', event => {
    if (reviewOpen || menuOpen || cinematic.active || event.target instanceof HTMLSelectElement) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (garageActive) {
      const action = garageKeys[event.code];
      if (action) { event.preventDefault(); action(); }
      return;
    }
    if (!handled.has(event.code) && !(event.code === 'Escape' && orbitActive)) return;
    if (event.code === 'Space' && event.target instanceof HTMLButtonElement) return;
    event.preventDefault();
    if (event.repeat) return;
    if (driveKeys.has(event.code)) activeDriveKeys.add(event.code);
    if (event.code === 'KeyQ' || event.code === 'KeyE') {
      const delta = event.code === 'KeyQ' ? -throttleStep : throttleStep;
      keyboardThrottleLimit = pc.math.clamp(keyboardThrottleLimit + delta, throttleStep, 100);
      updateThrottleHud(vehicle.getState().control);
    }
    if (event.code === 'KeyC') toggleCamera();
    if (event.code === 'KeyV' || event.code === 'Escape') toggleOrbit();
    if (event.code === 'KeyR') reset();
    if (event.code === 'KeyM') menu.open(mapId, setup, undefined, routeId);
    if (event.code === 'KeyG') enterGarage();
  });
  window.addEventListener('keyup', event => activeDriveKeys.delete(event.code));
  window.addEventListener('blur', recenterInputs);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) recenterInputs();
  });
  cameraButton.addEventListener('click', () => { toggleCamera(); canvas.focus(); });
  orbitButton.addEventListener('click', () => { toggleOrbit(); canvas.focus(); });
  resetButton.addEventListener('click', () => { reset(); canvas.focus(); });
  modeSelect.addEventListener('change', () => { selectTraining(modeSelect.value); canvas.focus(); });
  modeSelect.addEventListener('focus', recenterInputs);
  reviewButton.addEventListener('click', () => review.open());
  worldButton.addEventListener('click', () => menu.open(mapId, setup, undefined, routeId));
  garageButton.addEventListener('click', enterGarage);
  garagePress.addEventListener('click', () => { garage.press(); updateGarageHud(); });
  garageBay.addEventListener('click', () => { garage.setBayOpen(!garage.getState().bayOpen); updateGarageHud(); });
  document.querySelector('#garage-factory').addEventListener('click', () => { applyGarageSetup(DEFAULT_SETUP); updateGarageHud(); });
  document.querySelector('#garage-exit').addEventListener('click', returnToField);
  document.querySelector('#garage-maps').addEventListener('click', () => menu.open(mapId, setup, '车库', routeId));
  for (const button of garageViews) button.addEventListener('click', () => { garage.setFocus(button.dataset.garageView); updateGarageHud(); });
  if (reverseMode === 'experiment') {
    reverseHelp.textContent = '刹停，松开，再按倒车';
    reverseLink.textContent = '返回默认倒车';
    reverseLink.href = './';
  }

  window.rcPark = {
    getState,
    ...(testEnabled && { qa: {
      pause() { app.timeScale = 0; app.autoRender = false; frameRemainder = 0; },
      step(ticks) {
        if (!Number.isInteger(ticks) || ticks < 1 || ticks > 240) throw new RangeError('Expected 1–240 ticks');
        for (let index = 0; index < ticks; index++) {
          if (garageActive && !cinematic.active) garage.advanceCamera(simulationTick);
          simulateTick();
        }
      },
      setInput: vehicle.setReplayInput,
      frame: advanceFrame,
      renderFrame() { app.render(); },
      setCamera: selectCamera,
      render() { app.renderNextFrame = true; },
      vehicleTelemetry: vehicle.getTelemetry,
      observePhysicsSubsteps: listener => observePhysicsSubsteps(app.systems.rigidbody, listener),
      project: point => garageActive || cinematic.active ? garage.project(point) : cameras.project(point)
    } })
  };
  cameraButton.disabled = orbitButton.disabled = resetButton.disabled = modeSelect.disabled = worldButton.disabled = garageButton.disabled = false;
  updateTrainingHud();
  status.hidden = true;
  canvas.focus({ preventScroll: true });
  app.timeScale = testEnabled ? 0 : 1;
  app.autoRender = !testEnabled;
  app.renderNextFrame = true;
}

start().catch(error => {
  status.textContent = '载入失败。请通过本地 HTTP 启动，并检查浏览器是否支持 WebGL 2。';
  console.error(error);
  throw error;
});
