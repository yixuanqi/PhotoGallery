import { createDrivingHud } from './driving-hud.js';
import { createTireUse } from './tire-use.js';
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
import { createConeSession } from './cones.js';
import { SKILLS, createSkill, createSkillMarkers } from './skills.js';
import { SONGXI, SONGXI_ZONES, songxiHeightAt, songxiSurfaceAt, createSongxiTerrain } from './songxi-terrain.js';
import { createSongxiScenery } from './songxi-scenery.js';
import { createOuting, zoneNotes } from './outing.js';
import { createGarageCinematic } from './garage-cinematic.js';
import { createPavingLookup } from './garage-floor.js';
import { isTractionSession, createTractionSession } from './traction-session.js';
import { telemetrySchema, tractionTelemetrySchema } from './physics-substep.js';
import { attachAudio, audioLink } from './audio/ui.js';
import { observerCount, observePhysicsSubsteps } from './wheel-ground.js';

const pc = globalThis.pc;
const canvas = document.querySelector('#park');
const stageElement = document.querySelector('#stage');
const status = document.querySelector('#status');
const cameraButton = document.querySelector('#camera');
const walkButton = document.querySelector('#walk-camera');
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
const goExplore = document.querySelector('#go-explore');
const goTraining = document.querySelector('#go-training');
const areaHint = document.querySelector('#area-hint');
const outingNote = document.querySelector('#outing-note');
const scoreGroup = document.querySelector('#score-group');
const historyBest = document.querySelector('#legacy-best');
const garageBay = document.querySelector('#garage-bay');
const garageBodyHeight = document.querySelector('#garage-body-height');
const garageMass = document.querySelector('#garage-mass');
const garageNote = document.querySelector('#garage-action-note');
const tireNote = document.querySelector('#garage-tire-note');
const garageViews = [...document.querySelectorAll('[data-garage-view]')];
const SPEED_UNIT = '<small>m/s</small>';
const simulationTick = 1 / 60;
const hardstandHeight = () => 0;
const throttleStep = 10;
const driveKeys = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD']);
const query = new URLSearchParams(location.search);
const experiment = isTractionSession(query);
const testEnabled = query.get('qa') === '1';
const reverseMode = query.get('reverse') === 'experiment' ? 'experiment' : 'classic';
const maps = { park: { title: '公园训练场', description: '硬地穿门、直线制动、绕桩，或在练习区自由试车。', spawn: COURSE.spawn },
  ...OFFROAD_MAPS, songxi: SONGXI };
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

let startupStage = '物理引擎';
async function start() {
  await loadPhysics(pc);
  startupStage = 'WebGL 2 图形设备';
  const app = new pc.Application(canvas, {
    keyboard: new pc.Keyboard(window),
    graphicsDeviceOptions: { antialias: true, alpha: false, depth: true, powerPreference: 'high-performance' }
  });
  startupStage = '场地';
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
  const cameras = createCameras(pc, park, canvas, () => { app.renderNextFrame = true; }, app.systems.rigidbody);
  setLighting(app, park);
  app.start();

  const highlands = new pc.Entity('Songxi Quarry Park', app);
  park.addChild(highlands);
  highlands.enabled = false;
  const outdoorProps = new pc.Entity('Songxi outdoor props', app);
  highlands.addChild(outdoorProps);
  if (query.get('mode') === 'rally') {
    startupStage = '松溪拉力赛段';
    const { startRally } = await import('./rally/session.js');
    await startRally({ pc, app, highlands, outdoorProps, cameras, canvas, stageElement, query, testEnabled });
    status.hidden = true;
    return;
  }
  let relief, rockMesh;
  let mapId = 'park';
  let courseId = 'route';
  let routeId = 'standard';
  let assisted = false;
  let controller = 'keyboard';
  let interrupted = null;
  const { markers, curbs, parking } = buildCourse(pc, app, courseParent);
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
  startupStage = '车辆和场景模型';
  const vehicle = createVehicle(pc, app, COURSE.spawn, {
    model: testEnabled && query.get('art') === 'kenney' ? 'kenney' : 'quaternius',
    captureTelemetry: testEnabled, traction: experiment,
    reverseMode,
    inputAdapter: readInput,
    canUseKeyboardKey: code => activeDriveKeys.has(code),
    curbs,
    getRockMesh: () => mapId === 'songxi' && !garageActive && rockMesh?.enabled ? rockMesh : null,
    surfaceAt: (x, z) => garageActive ? null : mapId === 'songxi'
      ? songxiSurfaceAt(x, z) : offroad.surfaceAt(x, z) ?? terrain.gripAt(x, z)
  });
  await Promise.all([vehicle.ready, buildParkScenery(pc, app, { parent: sceneryParent, ...FIELD })]);
  startupStage = '车库';
  const garage = createGarageScene(pc, app, park, canvas, garageWorkbench, vehicle, () => { app.renderNextFrame = true; }, outdoorProps);
  const getPaving = createPavingLookup(pc);
  const cinematic = createGarageCinematic(pc, garage, vehicle,
    opening => garagePanel.style.setProperty('--garage-opening', opening));

  startupStage = '车辆配置和驾驶控制';
  const route = createRoute(carSpec.length, carSpec.width);
  let training = createTraining('route');
  const marks = createSkillMarkers(pc, app, park, songxiHeightAt);
  const cones = createConeSession(pc, app, vehicle, markers, slalom, () => {
    if (garageActive || cinematic.active) return;
    if (courseId === 'route') route.touch();
    else training.touch('cone');
  });
  for (const [id, spec] of Object.entries(SKILLS)) {
    if (spec.map === 'park') modeSelect.add(new Option(spec.title, id));
  }
  let stopCrawlObservation = null;
  let lastTrainingStatus = training.getState().status;
  let storage;
  try { if (!experiment) storage = window.localStorage; } catch { /* Browser storage is optional. */ }
  let setup = DEFAULT_SETUP;
  try { setup = normalizeSetup(JSON.parse(storage?.getItem(savedSetupKey) ?? 'null')); }
  catch { /* A damaged local record falls back to the stock configuration. */ }
  vehicle.setSetup(setup);
  const audio = attachAudio({app, vehicle, query, model:experiment ? 'C' : 'A', storage,
    diagnostics:testEnabled, legacy:testEnabled && query.get('art') === 'kenney'});
  const hud = createDrivingHud(stageElement,canvas);
  const tireUse = createTireUse({ storage, root: document.querySelector('#tire-use') });
  let recording = true;
  let sampling = false;
  function trackTires(enabled) {
    enabled = enabled && !experiment && recording;
    if (sampling !== enabled) {
      sampling = enabled;
      vehicle.setWearSampler(enabled ? tireUse.sample : null);
    }
    tireUse.setDriving(enabled, setup.tires);
  }
  window.addEventListener('pagehide', () => { trackTires(false); tireUse.save(); });
  const outing = createOuting(storage, SONGXI_ZONES, songxiHeightAt, SONGXI.spawn);
  let legacy;
  const progressStores = new Map();
  function progressForSelection() {
    const batteryKey = setup.battery && setup.battery !== 'stock' ? `:${setup.battery}` : '';
    const routeKey = routeId === 'crawl' ? ':crawl' : '';
    const profile = [mapId, setup.tires, setup.gearing, setup.suspension].join(':') + batteryKey + routeKey;
    const oldKey = profile === 'park:stock:stock:stock' ? 'rc-park-best-v1' : 'rc-park-best-v2:' + profile;
    const key = ['rc-park-best-v3', profile, courseId, reverseMode, controller, assisted ? 'assist' : 'standard'].join(':');
    for (const id of [oldKey, key]) {
      if (!progressStores.has(id)) progressStores.set(id, createTrainingProgress(storage, id));
    }
    legacy = progressStores.get(oldKey);
    return progressStores.get(key);
  }
  let progress = progressForSelection();
  vehicle.entity.collision.on('collisionstart', ({ other }) => {
    if (garageActive || cinematic.active || routeId === 'crawl') return;
    if (other.tags.has('hard-obstacle')) training.touch?.();
  });
  let tick = 0;
  let frameRemainder = 0;
  let displayStage = -1;
  let displaySpeed = '';
  let fixedCamera = CAMERA_CONFIG.selected;
  let orbitActive = false;
  let baseCamera = fixedCamera;
  let setupAtEntry;
  function recenterInputs() {
    activeDriveKeys.clear();
    playerInput.recenter();
    vehicle.recenterInput();
    updateThrottleHud(null);
  }
  function pauseScene() {
    hud.close();
    trackTires(false);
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
  const reviewEvents = {
    onOpen() {
      reviewOpen = true;
      audio.setPaused('review',true);
      pauseScene();
    },
    onClose() {
      reviewOpen = false;
      audio.setPaused('review',false);
      resumeScene();
    }
  };
  const trials = experiment ? createTractionSession({
    query, stage:stageElement, system:app.systems.rigidbody, vehicle, reviewEvents,
    canRecord: () => !garageActive && !cinematic.active && !menuOpen && !reviewOpen,
    launch: id => { launchMap(id, setup, 'standard', 'explore'); canvas.focus(); }
  }) : null;
  const review = trials?.review ?? createReview(reviewEvents);
  if (!experiment) review.reset('route');
  function openReview() {
    if (!review.open() && experiment && !reviewOpen) notify('先开一段，再按 P 查看轮胎曲线。');
  }
  const menu = createExpeditionMenu({
    maps, garage: Object.fromEntries(['tires', 'gearing', 'suspension'].map(slot => [slot, GARAGE_OPTIONS[slot]])), defaults: DEFAULT_SETUP,
    onPause() { menuOpen = true; audio.setPaused('menu',true); pauseScene(); },
    onResume() { menuOpen = false; audio.setPaused('menu',false); resumeScene(); },
    onLaunch(id, nextSetup, routeId, course, startPoint) {
      if (course === 'explore') trials?.free();
      launchMap(id, nextSetup, routeId, course, startPoint);
    },
    current: () => ({ courseId, outing: { ...outing.state(), station: courseId === 'explore'
        ? cameras.station() : outing.station }, savedSetup: outing.setup })
  });
  const garageFields = Object.entries(GARAGE_OPTIONS).map(([slot, options]) => {
    const field = document.querySelector(`#garage-${slot}`);
    for (const [id, option] of Object.entries(options)) field.add(new Option(option.label, id));
    field.addEventListener('change', () => {
      applyGarageSetup({ ...setup, [slot]: field.value });
      if (slot === 'battery') garage.setBayOpen(true);
      if (slot === 'tires') garage.setFocus('tires');
      if (slot === 'suspension') canvas.focus({ preventScroll: true });
      updateGarageHud();
    });
    return { slot, field };
  });

  // Keep control and route updates aligned to Bullet regardless of rendering cadence.
  // Preserve the engine's render loop and advance its update at fixed 60 Hz intervals.
  const updateTick = app.update.bind(app);
  function simulateTick() {
    if (cinematic.active) { cinematic.advance(simulationTick); return; }
    trackTires(courseId==='explore' && !garageActive && !menuOpen && !reviewOpen);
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
    audio.reset('vehicle');
    setup = normalizeSetup(nextSetup);
    trackTires(false);
    vehicle.setSetup(setup);
    try { storage?.setItem(savedSetupKey, JSON.stringify(setup)); } catch { /* Keep this setup in memory. */ }
    progress = progressForSelection();
  }

  function resetRunReview(spawn) {
    if (trials) return trials.reset(setup,spawn);
    const mode = training.getState().mode;
    review.reset(mode === 'hill' ? `hill-${mapId}` : mode,
      { map: mapId, setup, courseId, reverseMode, ...(routeId === 'crawl' && { routeId }) });
  }

  function updateGarageHud(pose = vehicle.getState()) {
    const current = garage.getState();
    setText(garageBodyHeight, `${(current.referenceHeightM * 1000).toFixed(1)} mm`);
    setText(garageMass, Number.isFinite(pose.massKg) ? `${pose.massKg.toFixed(2)} kg` : '');
    setText(tireNote, GARAGE_OPTIONS.tires[setup.tires].description);
    setText(garageNote, GARAGE_OPTIONS.suspension[setup.suspension].description);
    garageBay.setAttribute('aria-pressed', String(current.bayOpen));
    setText(garageBay, current.bayOpen ? '关闭电池仓' : '打开电池仓');
    for (const { slot, field } of garageFields) if (field.value !== setup[slot]) field.value = setup[slot];
    for (const button of garageViews) button.setAttribute('aria-pressed', String(button.dataset.garageView === current.focus));
  }

  function enterGarage() {
    if (garageActive || cinematic.active || menuOpen || reviewOpen) return;
    if (courseId === 'explore' && !(trials?.route ? vehicle.getState().planarSpeed < .055 : outing.ready)) {
      notify('请在平地停稳后进车库，也可按 M 返回营地。');
      return;
    }
    hud.close();
    trackTires(false);
    audio.setPaused('garage-transition',true);
    const field = cameras.getShot();
    interruptAttempt('garage');
    const { heading, x, z } = vehicle.getState();
    const ground = mapId === 'park'
      ? terrain.findPavingAt(x, z) ?? courseParent.findByName('Hardstand')
      : mapId === 'songxi' ? (relief?.render ? relief : null) : offroad.getActiveTerrain();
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
      cones.pause(true);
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
    audio.setPaused('garage-transition',false);
    cones.pause(false);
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
      cameras.follow(vehicle.getState(),0);
      if (trials || interrupted === 'garage') {
        reset();
        return;
      }
      if (['tires', 'gearing', 'suspension', 'battery'].some(slot => setup[slot] !== setupAtEntry[slot])) {
        route.reset();
        training.reset();
        resetMarkers();
        resetCategory();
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
    practiceContacts.title = state.coneTouches == null ? '' :
      '触锥 ' + state.coneTouches + ' 次 · 硬碰撞 ' + state.hardContacts + ' 次';
    if (state.mode === 'explore') {
      const place = outing.area;
      setText(fieldName, trials ? '试驾 · ' + trials.label : '松溪 · ' + place.title);
      setText(areaHint, cameras.needsNewStand(vehicle.getState())
        ? '视线受限，按 X 随行或停稳后按 F 换站。' : zoneNotes[place.id]);
    } else if (SKILLS[state.mode]) {
      setText(instruction, state.instruction || SKILLS[state.mode].description);
    } else if (crawl) {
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
    installedSetup.hidden = state.mode === 'explore' || mapId === 'park' && Object.entries(setup).every(([slot, option]) => option === DEFAULT_SETUP[slot]);
    if (!installedSetup.hidden) setText(installedSetup, Object.entries(setup)
      .map(([slot, option]) => GARAGE_OPTIONS[slot][option].label).join(' · '));
    reviewButton.disabled = !review.hasRun();
    practiceDevice.hidden = !device.connected;
    setText(practiceDevice, device.ready ? '手柄就绪' : '手柄回中');
    const enoughForFeedback = state.feedback || state.reason || state.status === 'complete' || state.status === 'failed' || state.status === 'invalid';
    practiceResult.hidden = !enoughForFeedback;
    if (enoughForFeedback) {
      const message = state.feedback || (CRAWL_REASONS[state.reason] ?? HILL_REASONS[state.reason] ?? TRAINING_REASONS[state.reason] ??
        (state.status === 'failed' || state.status === 'invalid' ? '本次练习未完成 · R 重试' :
        state.brake ? brakeLabel(state.brake) : '已完成 · R 再练一次'));
      setText(practiceResult, message);
    }
    hud.update(state, outing.area, instruction.textContent, practiceResult.textContent);
    const prior = legacy.get(state.mode);
    historyBest.hidden = !prior;
    if (prior) setText(historyBest, '旧版记录 · ' + prior.elapsedSeconds.toFixed(1) + ' s · 单独保留');
    scoreGroup.hidden = state.mode === 'explore' || state.mode === 'sandbox';
    if (!scoreGroup.hidden) setText(scoreGroup, interrupted ? '练习已中断，不计最佳 · R 重试' : (assisted ? '辅助视角' : '标准站位') + ' · ' +
      ({keyboard:'键盘',gamepad:'手柄',mixed:'混合输入'})[controller] + '组');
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
    return { ...(experiment && { traction: { ...vehicle.getTraction(), trial: trials.trial } }),
      map: mapId, routeId, courseId, assisted, controller, interrupted, legacyBest:legacy.get(session.mode),
      cones:cones.snapshot(), outing:outing.state(), keyboardThrottleLimit, vehicle: pose, camera, route: route.getState(), tick, training: session,
      garage: garage.getState(), transition: cinematic.getState(), best: progress.get(session.mode), device: playerInput.getState() };
  }
  function selectCamera(id, remember = true) {
    const exploring = courseId === 'explore';
    if (id === 'walk' && !exploring) return;
    cameras.select(id, vehicle.getState());
    orbitActive = id === 'orbit';
    if (orbitActive && !exploring && !assisted && lastTrainingStatus !== 'complete') {
      assisted = true;
      progress = progressForSelection();
    }
    if (!orbitActive) baseCamera = id;
    if (id === 'A' || id === 'B') fixedCamera = id;
    if (remember && exploring) outing.setCamera(id,cameras.station());
    cameraButton.querySelector('span').textContent = id === fixedCamera ? '站位 ' + id : '固定站位';
    cameraButton.setAttribute('aria-pressed',String(id === fixedCamera));
    walkButton.hidden = !exploring;
    walkButton.setAttribute('aria-pressed',String(id === 'walk'));
    orbitButton.setAttribute('aria-pressed',String(orbitActive));
    orbitHelp.hidden = !orbitActive;
    if (orbitActive) canvas.setAttribute('aria-describedby', 'orbit-help');
    else canvas.removeAttribute('aria-describedby');
    app.renderNextFrame = true;
  }
  function toggleCamera() {
    if (orbitActive || baseCamera === 'walk') {
      if (courseId === 'explore' && baseCamera === 'walk') cameras.relocate(vehicle.getState());
      selectCamera(fixedCamera);
    } else selectCamera(fixedCamera === 'A' ? 'B' : 'A');
  }
  function toggleOrbit() {
    selectCamera(orbitActive ? baseCamera : 'orbit');
  }
  function interruptAttempt(reason) {
    if (courseId !== 'explore' && ['active','settling'].includes(training.getState().status)) {
      interrupted ??= reason;
    }
  }
  function resetCategory() {
    interrupted = null;
    assisted = courseId !== 'explore' && orbitActive;
    controller = 'keyboard';
    progress = progressForSelection();
  }
  function resetMarkers() {
    parking.enabled = courseId === 'route';
    cones.reset(mapId === 'park' ? courseId : null);
    marks.setActive(trials?.route?.map === 'park' ? trials.trial : SKILLS[courseId] ? courseId : null);
    marks.update(training.getState());
  }
  function reset(startPoint) {
    audio.reset('respawn');
    hud.reset();
    trackTires(false);
    review.end(interrupted || 'reset');
    recenterInputs();
    const start = trials?.route;
    const spawn = start ? { ...start, y:.082 + (mapId === 'songxi' ? songxiHeightAt(start.x,start.z) : 0) }
      : courseId === 'explore' ? outing.select(startPoint)
      : SKILLS[courseId]?.spawn ?? (routeId === 'crawl' ? CRAWL_COURSE.spawn : maps[mapId].spawn);
    vehicle.reset(spawn);
    route.reset();
    training.reset();
    resetCategory();
    resetMarkers();
    if (routeId === 'crawl' && !stopCrawlObservation) training.observeSubstep(null);
    lastTrainingStatus = training.getState().status;
    resetRunReview(spawn);
    const pose = vehicle.getState();
    if (courseId === 'explore' && mapId === 'songxi') {
      if (!cameras.restoreStation(outing.station, pose)) {
        if (Math.hypot(pose.x - SONGXI.spawn.x, pose.z - SONGXI.spawn.z) > .8) cameras.relocate(pose);
        else cameras.configureField(SONGXI.camera, SONGXI.sky, songxiHeightAt);
      }
      outing.observe(pose, 1);
    } else if (trials) cameras.relocate(pose);
    cameras.follow(pose,0);
    updateHud(pose);
    updateTrainingHud();
    app.renderNextFrame = true;
  }

  function selectTraining(mode) {
    if (Object.hasOwn(TRAINING_MODES,mode) || SKILLS[mode]?.map === 'park') launchMap('park', setup, 'standard', mode);
  }

  function launchMap(id, nextSetup, nextRouteId = 'standard', selected, startPoint) {
    if (cinematic.active || !Object.hasOwn(maps, id)) return;
    const next = selected ?? (id === 'park' ? modeSelect.value : nextRouteId === 'crawl' ? 'crawl' : id);
    if (experiment && next !== 'explore') {
      location.assign(audioLink('?mode=training&course=' + encodeURIComponent(next),query));
      return;
    }
    if (courseId === 'explore' && next !== 'explore') outing.depart(setup, orbitActive ? 'orbit' : baseCamera, cameras.station());
    review.end('switch');
    leaveGarage();
    stopCrawlObservation?.();
    stopCrawlObservation = null;
    mapId = id;
    courseId = next;
    routeId = next === 'crawl' ? 'crawl' : 'standard';
    const spec = SKILLS[next];
    const parkActive = id === 'park';
    const exploring = courseId === 'explore';
    const mountain = id === 'songxi';
    const crawl = routeId === 'crawl';
    courseParent.enabled = sceneryParent.enabled = parkActive;
    if (!mountain) highlands.enabled = false;
    terrain.setActive(next === 'sandbox');
    brakeLane.setActive(next === 'brake' || trials?.trial === 'lane');
    offroad.setActive(OFFROAD_MAPS[id] ? id : null, routeId);
    if (mountain && !relief) {
      relief = createSongxiTerrain(pc, app, highlands);
      const { rocks, rockEntity } = createSongxiScenery(pc, app, outdoorProps);
      rockMesh = rockEntity;
      outing.setRocks(rocks);
    }
    highlands.enabled = mountain;
    applyGarageSetup({ ...setup, ...nextSetup });
    if (parkActive && !exploring) modeSelect.value = next;
    modeSelect.closest('.training-selector').hidden = !parkActive || exploring;
    document.querySelector('#route').hidden = next !== 'route';
    document.querySelector('#explore-tools').hidden = !exploring;
    outingNote.hidden = true;
    stageElement.dataset.mode = exploring ? 'explore' : 'training';
    goExplore.setAttribute('aria-pressed', String(exploring));
    goTraining.setAttribute('aria-pressed', String(!exploring));
    fieldName.textContent = parkActive ? '公园 RC 练习场' : spec?.title ??
      (crawl ? maps[id].title + ' · ' + CRAWL_COURSE.title : maps[id].title);
    const view = spec?.camera ?? (crawl ? CRAWL_COURSE.camera : null) ?? maps[id].camera;
    const ground = mountain ? songxiHeightAt : trials && parkActive ? hardstandHeight : null;
    cameras.configureField(view, maps[id].sky, ground, exploring);
    selectCamera(CAMERA_CONFIG.selected, false);
    if (spec) training = createSkill(next, carSpec);
    else if (exploring || parkActive) training = createTraining(next);
    else if (crawl) training = createCrawlChallenge(id, CRAWL_COURSE, carSpec);
    else training = createHillChallenge(id, maps[id].checkpoints, maps[id].summitStop);
    if ((crawl || (mountain && spec)) && vehicle.getState().model === 'quaternius') {
      stopCrawlObservation = observePhysicsSubsteps(app.systems.rigidbody, sample => {
        if (!garageActive && !cinematic.active && !menuOpen && !reviewOpen) training.observeSubstep(sample);
      });
    }
    reset(startPoint);
    if (exploring) {
      const inspect = !trials?.route && startPoint === 'rock';
      if (inspect || outing.camera === 'orbit') baseCamera = 'walk';
      selectCamera(inspect ? 'orbit' : outing.camera,false);
      if (inspect) cameras.inspectRightSide(vehicle.getState());
    }
    if (!testEnabled) {
      try { storage?.setItem('rc-last-course-v1', JSON.stringify(courseId)); } catch { /* Optional. */ }
    }
  }

  app.on('update', (dt) => {
    if (dt <= 0) return;
    tick++;
    const pose = vehicle.getState();
    if (garageActive) {
      updateGarageHud(pose);
      return;
    }
    cameras.follow(pose,dt);
    if (courseId === 'explore' && mapId === 'songxi') outing.observe(pose, vehicle.entity.up.y);
    cones.update();
    audio.flush();
    if (routeId !== 'crawl') {
      if (training.getState().mode === 'route') route.update(pose, dt);
      training.update(pose, dt, { route: route.getState() });
    }
    const session = training.getState();
    if (SKILLS[courseId]) marks.update(session);
    const source = playerInput.getState().source;
    if (controller !== source && controller !== 'mixed' &&
        (pose.control?.throttle || pose.control?.steering || pose.control?.brake)) {
      controller = lastTrainingStatus === 'ready' ? source : 'mixed';
      progress = progressForSelection();
    }
    const priorStatus = lastTrainingStatus;
    lastTrainingStatus = session.status;
    if (!experiment && session.status === 'complete' && priorStatus !== 'complete') progress.save({ ...session, interrupted });
    if (!experiment && recording) review.record(tick, pose, { ...session, assisted, controller, interrupted,
      ...(courseId === 'route' || courseId === 'slalom' ? { cones:cones.snapshot() } : {}) });
    updateHud(pose);
    if (tick % 6 === 0 || session.status !== priorStatus) updateTrainingHud();
  });
  let noteTimer;
  function notify(message) {
    hud.hint(message,3000);
    setText(outingNote, message);
    outingNote.hidden = false;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => { outingNote.hidden = true; }, 3500);
  }
  function moveStand() {
    if (courseId !== 'explore') return;
    const pose = vehicle.getState();
    if (pose.planarSpeed > .08) return notify('停车后按 F 换站，行车中可按 V 环绕。');
    cameras.relocate(pose);
    selectCamera(fixedCamera);
    notify('已移到车旁，车位和方向保持不变。');
  }
  const handled = new Set([...driveKeys, 'KeyQ', 'KeyE', 'KeyC', 'KeyV', 'KeyR', 'KeyM', 'KeyG', 'KeyF', 'KeyX', 'KeyH', 'KeyI', 'Escape']);
  if (experiment) handled.add('KeyP');
  const garageKeys = {
    ArrowLeft: () => garage.move(-.11), ArrowRight: () => garage.move(.11),
    ArrowUp: () => garage.move(0, .08), ArrowDown: () => garage.move(0, -.08),
    Equal: () => garage.move(0, 0, -.16), NumpadAdd: () => garage.move(0, 0, -.16),
    Minus: () => garage.move(0, 0, .16), NumpadSubtract: () => garage.move(0, 0, .16),
    KeyB: () => garage.setBayOpen(!garage.getState().bayOpen),
    KeyM: () => menu.open(mapId, setup, '车库', routeId), Escape: returnToField
  };
  window.addEventListener('keydown', event => {
    if (reviewOpen || menuOpen || cinematic.active) return;
    if (event.target instanceof HTMLSelectElement) {
      if (!garageActive && event.code === 'Escape') hud.close();
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (garageActive) {
      const action = garageKeys[event.code];
      if (action) { event.preventDefault(); action(); }
      return;
    }
    if (!handled.has(event.code)) return;
    if (event.code === 'Space' && event.target instanceof HTMLButtonElement) return;
    event.preventDefault();
    if (event.repeat) return;
    if (hud.key(event.code)) return;
    if (driveKeys.has(event.code)) {
      hud.close();
      activeDriveKeys.add(event.code);
    }
    if (event.code === 'KeyQ' || event.code === 'KeyE') {
      const delta = event.code === 'KeyQ' ? -throttleStep : throttleStep;
      keyboardThrottleLimit = pc.math.clamp(keyboardThrottleLimit + delta, throttleStep, 100);
      updateThrottleHud(vehicle.getState().control);
      hud.hint('档位 ' + keyboardThrottleLimit + '%',1200);
    }
    if (event.code === 'KeyX' && courseId === 'explore') selectCamera('walk');
    if (event.code === 'KeyC') toggleCamera();
    if (event.code === 'KeyF') moveStand();
    if (event.code === 'KeyV' || (event.code === 'Escape' && orbitActive)) toggleOrbit();
    if (event.code === 'KeyR') reset();
    if (event.code === 'KeyP') openReview();
    if (event.code === 'KeyM') menu.open(mapId, setup, undefined, routeId);
    if (event.code === 'KeyG') enterGarage();
  });
  window.addEventListener('keyup', event => activeDriveKeys.delete(event.code));
  window.addEventListener('blur', () => { interruptAttempt('blur'); recenterInputs(); });
  window.addEventListener('gamepaddisconnected', () => {
    if (controller !== 'keyboard') { interruptAttempt('gamepad'); recenterInputs(); }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { interruptAttempt('hidden'); recenterInputs(); }
  });
  walkButton.addEventListener('click', () => { selectCamera('walk'); canvas.focus(); });
  cameraButton.addEventListener('click', () => { toggleCamera(); canvas.focus(); });
  orbitButton.addEventListener('click', () => { toggleOrbit(); canvas.focus(); });
  resetButton.addEventListener('click', () => { reset(); canvas.focus(); });
  modeSelect.addEventListener('change', () => { selectTraining(modeSelect.value); canvas.focus(); });
  modeSelect.addEventListener('focus', recenterInputs);
  reviewButton.addEventListener('click', openReview);
  worldButton.addEventListener('click', () => menu.open(mapId, setup, undefined, routeId));
  garageButton.addEventListener('click', enterGarage);
  goTraining.addEventListener('click', () => experiment ? location.assign(audioLink('?mode=training',query)) :
    menu.open(mapId, setup, '驾驶', routeId, 'training'));
  goExplore.addEventListener('click', () => {
    if (courseId === 'explore') menu.open(mapId, setup, '驾驶', routeId, 'explore');
    else { launchMap('songxi', outing.setup || setup, 'standard','explore'); canvas.focus(); }
  });
  document.querySelector('#new-stand').addEventListener('click', () => { moveStand(); canvas.focus(); });
  document.querySelector('#mark-stop').addEventListener('click', () => {
    notify(outing.mark() ? '已收藏车位，可按 M 从此处出发。' : '请在平地停稳后收藏。');
    canvas.focus();
  });
  garageBay.addEventListener('click', () => { garage.setBayOpen(!garage.getState().bayOpen); updateGarageHud(); });
  document.querySelector('#garage-factory').addEventListener('click', () => { applyGarageSetup(DEFAULT_SETUP); updateGarageHud(); });
  document.querySelector('#garage-exit').addEventListener('click', returnToField);
  document.querySelector('#garage-maps').addEventListener('click', () => menu.open(mapId, setup, '车库', routeId));
  for (const button of garageViews) button.addEventListener('click', () => { garage.setFocus(button.dataset.garageView); updateGarageHud(); });
  if (reverseMode === 'experiment') {
    reverseHelp.textContent = '刹停，松开，再按倒车';
    reverseLink.textContent = '返回默认倒车';
    if (!experiment) reverseLink.href = './';
  }

  for (const link of [document.querySelector('#rally-enter'),reverseLink,document.querySelector('#traction-enter'),document.querySelector('#traction-exit')]) {
    if (query.has('audio')) link.href = audioLink(link.href,query);
  }
  window.rcPark = {
    getState,
    ...(testEnabled && { qa: {
      audioDiagnostics: () => ({ ...audio.readDiagnostics(), observerCount:observerCount(app.systems.rigidbody) }),
      setAudioMuted: muted => audio.setMuted(Boolean(muted)),
      pause() { app.timeScale = 0; app.autoRender = false; frameRemainder = 0; },
      step(ticks) {
        if (!Number.isInteger(ticks) || ticks < 1 || ticks > 240) throw new RangeError('Expected 1–240 ticks');
        for (let index = 0; index < ticks; index++) {
          if (garageActive && !cinematic.active) garage.advanceCamera(simulationTick);
          simulateTick();
        }
      },
      place({x,z,yaw}) {
        if (![x,z,yaw].every(Number.isFinite)) throw new TypeError('finite x/z/yaw required');
        recenterInputs();
        audio.reset('qa-place');
        vehicle.reset({x,z,yaw,y: .082 + (mapId === 'songxi' ? songxiHeightAt(x,z) : 0)});
        if (courseId === 'explore') cameras.relocate(vehicle.getState());
        cameras.follow(vehicle.getState(),0);
      },
      setInput: vehicle.setReplayInput,
      frame: advanceFrame,
      renderFrame() { app.render(); },
      setCamera: selectCamera,
      render() { app.renderNextFrame = true; },
      tireUse: () => tireUse.snapshot(),
      telemetrySchema: experiment ? tractionTelemetrySchema : telemetrySchema,
      setRecording(enabled) {
        recording = Boolean(enabled);
        if (!recording) trackTires(false);
        trials?.setRecording(recording);
      },
      ...(trials && {
        setTractionTires(tires) {
          if (!Object.hasOwn(GARAGE_OPTIONS.tires,tires)) throw new RangeError('Unknown tires');
          applyGarageSetup({ ...setup, tires });
          reset();
        },
        tractionReview: () => review.snapshot()
      }),
      vehicleTelemetry: vehicle.getTelemetry,
      observePhysicsSubsteps: listener => observePhysicsSubsteps(app.systems.rigidbody, listener),
      project: point => garageActive || cinematic.active ? garage.project(point) : cameras.project(point)
    } })
  };
  startupStage = '驾驶场地';
  let previous;
  try { previous = JSON.parse(storage?.getItem('rc-last-course-v1') || 'null'); } catch { /* Fresh session. */ }
  const requested = query.get('skill');
  const selected = experiment ? 'explore' : Object.hasOwn(SKILLS,requested) ? requested :
    query.get('mode') === 'training' && (query.has('course') || query.has('traction')) ? query.get('course') || 'route' :
    query.get('map') === 'songxi' ? 'explore' :
    testEnabled || query.get('mode') === 'training' ? 'route' : previous || 'explore';
  const first = typeof selected === 'string' && (Object.hasOwn(SKILLS,selected) || Object.hasOwn(TRAINING_MODES,selected) ||
      ['explore','sand','mud','crawl'].includes(selected)) ? selected : 'explore';
  launchMap(trials?.route?.map ?? SKILLS[first]?.map ?? ({explore:'songxi',sand:'sand',mud:'mud',crawl:'mud'}[first] || 'park'),
    setup, first==='crawl' ? 'crawl' : 'standard',first,first==='explore' && query.get('start')==='rock' ? 'rock' : undefined);
  if (first === 'explore' && query.get('view') === 'walk') selectCamera('walk');
  goExplore.disabled = goTraining.disabled = false;
  cameraButton.disabled = orbitButton.disabled = resetButton.disabled = modeSelect.disabled = worldButton.disabled = garageButton.disabled = false;
  updateTrainingHud();
  hud.ready();
  if (trials) hud.hint(trials.label + ' · H 选路段 · P 复盘', 3300);
  status.hidden = true;
  canvas.focus({ preventScroll: true });
  app.timeScale = testEnabled ? 0 : 1;
  app.autoRender = !testEnabled;
  app.renderNextFrame = true;
}

// The HTML entry already explains file: URLs and missing engine scripts.
if (location.protocol !== 'file:' && pc) {
  start().catch(error => {
    const reason = String(error?.message || error).split('\n')[0].slice(0, 160);
    status.hidden = false;
    status.textContent = `${startupStage}载入失败。${reason}`;
    console.error(startupStage, error);
  });
}
