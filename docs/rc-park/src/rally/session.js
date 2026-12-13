import { createVehicle } from '../vehicle.js';
import { createPlayerInput } from '../player-input.js';
import { createSongxiTerrain, SONGXI, songxiHeightAt, songxiSurfaceAt } from '../songxi-terrain.js';
import { createSongxiScenery } from '../songxi-scenery.js';
import { observePhysicsSubsteps, observerCount } from '../wheel-ground.js';
import { telemetrySchema } from '../physics-substep.js';
import { attachAudio, audioLink } from '../audio/ui.js';
import { selectStage } from './stage.js';
import { createSectorScore } from './sector-score.js';
import { createGhost } from './ghost.js';
import { createStageMarkers } from './markers.js';
import { createRaceClock } from './timing.js';
import { createRecovery } from './recovery.js';
import { createCompetition } from './competition.js';
import { createRecorder } from './record.js';
import { createPBStore, validPB } from './pb-store.js';
import { createRallyHud } from './hud.js';
import { createActionView, readPreferences, viewKey } from './action-view.js';

const tickDuration = 1 / 60;
const gridBrake = Object.freeze({ throttle: 0, steering: 0, brake: true });
const driveKeys = new Set(['KeyW','KeyA','KeyS','KeyD','Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']);
const raceSpeed = 3.4; // 4.2 failed the optional jump landing check.

// A document owns exactly one driving session. Branch before creating a garage,
// an expedition, training progress, tyre-use tracking or an experimental car.
export async function startRally({ pc, app, highlands, outdoorProps, cameras, canvas, stageElement, query, testEnabled }) {
  const trialSpeed = Number(query.get('speed'));
  const speed = testEnabled && [2.55,3.4,4.2].includes(trialSpeed) ? trialSpeed : raceSpeed;
  const player = createPlayerInput();
  const config = selectStage(query);
  const {spawn, practice} = config;
  const full = config.mode==='full';
  const clock = createRaceClock(config);
  const competition = createCompetition({stage:config, speed, testEnabled, practice,
    store:createPBStore(), valid:validPB});
  const recorder = createRecorder();
  let retryDevice = 'keyboard';
  const system = app.systems.rigidbody;
  const recovery = createRecovery({stage:config,system,pc,heightAt:songxiHeightAt});
  let lifts=0, yArmed=false, noRoom=false;
  const updateTick = app.update.bind(app);
  // Detect an oversized delta before the engine silently clips it. Only an
  // active attempt can be invalidated. Never try to catch up a background tab.
  const maxFrame = .25;
  app.maxDeltaTime = 1;
  const held = new Set();
  const abort = new AbortController();
  const on = (target, event, fn) => target.addEventListener(event, fn, {signal:abort.signal});
  let tick = 0, remainder = 0, keysArmed = false, padArmed = false;
  let input = null, menuOpen = false, suspended = false;
  let storage;
  try { storage = window.localStorage; } catch { /* audio settings are optional */ }
  const sector = config.mode==='sector' ? createSectorScore({stage:config, testEnabled, speed, storage}) : null;

  createSongxiTerrain(pc, app, highlands);
  const { rockEntity, fades } = createSongxiScenery(pc, app, outdoorProps, {directionSigns:false, chase:true});
  highlands.enabled = true;
  const markers = practice ? null : createStageMarkers(pc, app, highlands, config);
  const vehicle = createVehicle(pc, app, spawn, {
    rallySpeed: speed, captureTelemetry: testEnabled, surfaceAt: songxiSurfaceAt,
    getRockMesh: () => rockEntity?.enabled ? rockEntity : null,
    canUseKeyboardKey: code => held.has(code), inputAdapter: readDrive
  });
  await vehicle.ready;
  const ghost = full ? createGhost(pc,app,vehicle.entity) : null;
  let diagnosticTrace=null;
  const audio = attachAudio({app, vehicle, query, model:'A', storage, diagnostics:testEnabled, legacy:false});
  const exitUrl = full ? audioLink('?mode=park',query) : audioLink('?mode=rally',query);
  const alternate = audioLink(full ? '?mode=rally&stunt=jump' : '?mode=rally',query);
  const sectorUrl = audioLink('?mode=rally&sector=sand',query);
  const preferences=readPreferences(storage);
  const ghostKey='rc.rally.ghost.v1';
  preferences.ghost=true;
  if (full && !testEnabled) {
    try { preferences.ghost=storage?.getItem(ghostKey)!=='off'; } catch { /* use default */ }
  }
  const actionView=createActionView(preferences);
  function toggleView(key) {
    preferences[key]=!preferences[key];
    hud.showPreferences();
    const {turn,jump}=preferences;
    try { storage?.setItem(viewKey,JSON.stringify({turn,jump})); } catch { /* session only */ }
  }
  function toggleGhost() {
    if (!full) return;
    preferences.ghost=!preferences.ghost;
    if (!testEnabled) {
      try { storage?.setItem(ghostKey,preferences.ghost?'on':'off'); } catch { /* session only */ }
    }
    hud.showPreferences();
    paint();
  }
  const hud = createRallyHud(stageElement, { exitUrl, start, retry, recover, toggleMenu,
    practice, config, sectorUrl, alternate, preferences, toggleView, toggleGhost });
  canvas.setAttribute('aria-label',config.title);
  document.title=config.title;
  cameras.configureField(SONGXI.camera, SONGXI.sky, songxiHeightAt, false, fades);
  cameras.select('chase',vehicle.getState());
  function checkSight() { markers?.updateSight(cameras.getShot().position,vehicle.getState()); }
  app.on('prerender',checkSight);
  let supported = false;
  let locked = false;
  const releaseClock = observePhysicsSubsteps(system, sample => {
    if (locked) supported = sample.wheels.every(wheel=>wheel.inContact);
    if (!locked) {
      actionView.observe(sample);
      recovery.observe(sample);
      if (!recovery.ready) noRoom=false;
    }
    const events=clock.step(sample);
    if (practice) return;
    sector?.sample(sample.body.linearVelocity,events);
    const trace=full ? recorder.step(sample,events) : null;
    for (const event of events) {
      if (event.type==='invalid') {
        competition.invalidate(event.reason);
        sector?.invalidate();
      }
      if (event.type==='finish') {
        if (sector) sector.finish(clock.getState());
        else competition.finish(clock.getState(),trace);
      }
    }
  });

  function invalidate(reason) {
    if (!clock.invalidate(reason).length) return;
    competition.invalidate(reason);
    sector?.invalidate();
    recorder.reset();
  }

  const free = new pc.Vec3(1,1,1);
  const hold = new pc.Vec3(0,1,0);
  const holdYaw = new pc.Vec3(1,0,1);
  function lockGrid(value) {
    if (value === locked) return;
    // Constrain translation along the grid and yaw only while staged. Gravity and the
    // four springs remain active. Release outside the substep callback.
    vehicle.entity.rigidbody.linearFactor = value ? hold : free;
    vehicle.entity.rigidbody.angularFactor = value ? holdYaw : free;
    locked = value;
  }

  function readDrive(keyboard) {
    const sample = player.read(keyboard);
    const status = clock.getState().status;
    if (status === 'ready') {
      if (player.startPressed()) padArmed = true;
      if (padArmed && !player.startPressed() && player.getState().ready) start('gamepad');
      return gridBrake;
    }
    if (status === 'countdown' || suspended || menuOpen) return gridBrake;
    lockGrid(false);
    const drive = input ?? sample;
    if (status==='running') {
      const source=player.getState().source;
      // Never change this run's group. R uses the last actual driving input,
      // even when an earlier switch made this attempt ineligible.
      if (drive.throttle || drive.steering || drive.brake) retryDevice=source;
      (sector??competition).drive(drive,source);
    }
    return status === 'finished' ? {...drive, throttle:0, brake:drive.brake || drive.throttle < 0} : drive;
  }

  function clearControls(resetClockRemainder=true) {
    held.clear();
    input = null;
    keysArmed = padArmed = yArmed = false;
    player.recenter();
    vehicle.recenterInput();
    if (resetClockRemainder) remainder = 0;
  }
  function recoveryState(status) {
    const eligible=status==='running' || status==='invalid';
    return {available:eligible && !menuOpen && !suspended && recovery.ready,
      count:lifts,used:lifts>0,noRoom};
  }
  function recover() {
    // A deliberate lift is allowed between ticks only, never in the solver.
    if (!recoveryState(clock.getState().status).available) return;
    const spot=recovery.take();
    canvas.focus({preventScroll:true});
    if (!spot) {noRoom=true;paint();return;}
    lifts++;
    noRoom=false;
    competition.invalidate('手动扶正');
    sector?.invalidate();
    recorder.reset();
    diagnosticTrace=null;
    clock.relocate();
    clearControls(false);
    audio.reset('recovery');
    vehicle.reset(spot);
    actionView.reset();
    cameras.resetChase(vehicle.getState(),actionView);
    paint();
    app.renderNextFrame=true;
  }
  function paint() {
    const race = clock.getState();
    const pose=vehicle.getState();
    if (ghost) {
      ghost.setTrace(testEnabled ? diagnosticTrace : competition.opponentTrace());
      ghost.update(race.status==='running' ? race.elapsedSeconds : null,
        pose,preferences.ghost,cameras.getShot());
    }
    markers?.setNext(race.nextId);
    hud.update(race,pose,competition.view(),{sector:sector?.view()??null,ghost:ghost?.getState()??null,
      padConnected:player.getState().connected,recovery:recoveryState(race.status)});
  }
  function start(device='keyboard') {
    if (menuOpen || suspended || clock.getState().status !== 'ready') return;
    keysArmed = padArmed = false;
    held.delete('Space');
    canvas.focus({preventScroll:true});
    retryDevice=device;
    competition.start(clock.getState().runId,device);
    sector?.start(clock.getState().runId,device);
    clock.start();
    paint();
  }
  function grid() {
    recovery.reset();
    lifts=0;
    noRoom=false;
    clearControls();
    lockGrid(true);
    vehicle.reset(spawn);
    supported = false;
    // Settling is outside both the race clock and the audio timeline. Feeding
    // 60 warm-up substeps into a single audio flush would overflow the queue.
    audio.setPaused('staging',true);
    try {
      for (let i=0;i<30;i++) updateTick(tickDuration);
    } finally {
      audio.setPaused('staging',false);
    }
    const pose = vehicle.getState();
    if (!supported || Math.hypot(pose.x-spawn.x,pose.z-spawn.z)>.005 || pose.planarSpeed>.02 ||
        Math.cos((pose.heading-spawn.yaw)*Math.PI/180)<.999) throw new Error('发车位未稳定'+JSON.stringify([pose.x,pose.y,pose.z,pose.heading,pose.planarSpeed]));
    cameras.resetChase(pose,actionView);
    paint();
    app.renderNextFrame = true;
  }
  function retry() {
    if (suspended) return;
    if (menuOpen) toggleMenu();
    clock.reset();
    recorder.reset();
    grid();
    start(retryDevice==='gamepad' && player.getState().connected?'gamepad':'keyboard');
  }
  function toggleMenu() {
    menuOpen = !menuOpen;
    if (menuOpen && !practice) invalidate('中途暂停');
    clearControls();
    audio.setPaused('menu',menuOpen);
    cameras.setInputEnabled(!menuOpen && !suspended);
    hud.setMenu(menuOpen);
    if (!menuOpen) canvas.focus({preventScroll:true});
    paint();
  }
  function suspend() {
    invalidate('窗口失焦');
    suspended = true;
    cameras.setInputEnabled(false);
    clearControls();
    paint();
  }
  function resume() {
    suspended = document.hidden || !document.hasFocus();
    cameras.setInputEnabled(!menuOpen && !suspended);
    remainder = 0;
  }
  function simulateTick() {
    if (menuOpen || suspended) return;
    // Bullet solves two substeps before applyControl. n0 belongs to the lock,
    // so held throttle first acts on the substep immediately following GO.
    updateTick(tickDuration);
    tick++;
    // Holding Y through a jump, countdown or menu must not request a lift.
    if (!player.recoverPressed()) yArmed=player.getState().ready && recovery.ready;
    else if (yArmed) { yArmed=false;recover(); }
    cameras.follow(vehicle.getState(),tickDuration,actionView);
    audio.flush();
    paint();
  }
  function advanceFrame(dt,{beforeTick,afterTick}={}) {
    if (!Number.isFinite(dt) || dt<0) throw new RangeError('Invalid frame duration');
    if (suspended || menuOpen || !dt) return;
    if (dt>maxFrame) invalidate('画面时间中断');
    remainder += Math.min(dt,maxFrame);
    while (remainder+1e-9>=tickDuration) {
      remainder = Math.max(0,remainder-tickDuration);
      beforeTick?.(tick+1);
      simulateTick();
      afterTick?.(tick);
    }
  }
  app.update = advanceFrame;

  on(window,'keydown',e=>{
    if (e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented) return;
    if (e.code==='Escape' || e.code==='KeyH') {
      if (!e.repeat) {
        if (e.code==='Escape' && !menuOpen) location.assign(exitUrl);
        else toggleMenu();
      }
      e.preventDefault();
      return;
    }
    if (menuOpen || suspended || e.target.closest?.('button,a,input,summary')) return;
    if (e.code==='KeyF') {
      if (!e.repeat) recover();
      e.preventDefault();
      return;
    }
    if (e.code==='KeyB' && full) {
      if (!e.repeat) toggleGhost();
      e.preventDefault();
      return;
    }
    if (e.code==='KeyC' || e.code==='KeyJ') {
      if (!e.repeat) toggleView(e.code==='KeyC'?'turn':'jump');
      e.preventDefault();
      return;
    }
    if (e.code==='KeyR') {
      if (!e.repeat) retry();
      e.preventDefault();
      return;
    }
    if (!driveKeys.has(e.code)) return;
    e.preventDefault();
    if (e.repeat) return;
    if (e.code==='Space' && clock.getState().status==='ready') keysArmed = true;
    else held.add(e.code);
  });
  on(window,'keyup',e=>{
    held.delete(e.code);
    if (e.code==='Space' && keysArmed) start();
  });
  on(window,'blur',suspend);
  on(window,'focus',resume);
  on(document,'visibilitychange',()=>document.hidden ? suspend() : resume());
  on(window,'gamepaddisconnected',()=>{
    invalidate('手柄已断开');
    clearControls();
    paint();
  });
  on(window,'pagehide',event=>{
    suspend();
    if (event.persisted) return;
    releaseClock();
    recovery.reset();
    recorder.reset();
    diagnosticTrace=null;
    ghost?.destroy();
    app.off('prerender',checkSight);
    player.destroy();
    markers?.destroy();
    abort.abort();
  });
  on(window,'pageshow',resume);
  grid();
  canvas.focus({preventScroll:true});
  window.rcPark = {
    getState:()=>({
      courseId:'rally', map:'songxi', tick, camera:cameras.getState(), vehicle:vehicle.getState(),
      rally:{...clock.getState(), stage:config.id, speed, menuOpen, practice, sector:sector?.view()??null,
        ghost:ghost?.getState()??null, comparison:competition.view(),
        recovery:recoveryState(clock.getState().status)}, device:player.getState()
    }),
    ...(testEnabled && {qa:{
      pause() {app.timeScale=0;app.autoRender=false;remainder=0;},
      step(n) {
        if(!Number.isInteger(n) || n<1 || n>240) throw new RangeError('Expected 1–240 ticks');
        for(let i=0;i<n;i++) simulateTick();
      },
      frame:advanceFrame,
      // Diagnostic replays never touch the official PB store.
      setGhost(trace) {
        if (!full) throw new Error('Only the full stage supports replay');
        diagnosticTrace=trace ? structuredClone(trace) : null;
        paint();
      },
      setInput(sample) {
        if(sample===null) { input=null;return; }
        const {throttle=0,steering=0,brake=false}=sample;
        if(![throttle,steering].every(n=>Number.isFinite(n) && Math.abs(n)<=1) || typeof brake!=='boolean')
          throw new TypeError('Invalid test control');
        input={throttle,steering,brake};
      },
      place({x,z,yaw}) {
        if(![x,z,yaw].every(Number.isFinite)) throw new TypeError('finite x/z/yaw required');
        if(clock.getState().status!=='running') { clock.reset();clock.start(); }
        invalidate('测试移车');
        recovery.reset();
        noRoom=false;
        clearControls();
        audio.reset('qa-place');
        lockGrid(false);
        vehicle.reset({x,z,yaw,y:.082+songxiHeightAt(x,z)});
        cameras.resetChase(vehicle.getState(),actionView);
        paint();
      },
      renderFrame:()=>app.render(), render(){app.renderNextFrame=true;},
      vehicleTelemetry:vehicle.getTelemetry, telemetrySchema,
      observePhysicsSubsteps:listener=>observePhysicsSubsteps(system,listener),
      audioDiagnostics:()=>({...audio.readDiagnostics(),observerCount:observerCount(system)}),
      setAudioMuted:muted=>audio.setMuted(Boolean(muted)),
      project:point=>cameras.project(point)
    }})
  };
  app.timeScale = testEnabled ? 0 : 1;
  app.autoRender = !testEnabled;
  app.renderNextFrame = true;
}
