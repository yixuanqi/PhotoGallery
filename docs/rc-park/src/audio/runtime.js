import { defaultEnabled, lookAheadS, maxQueuedSteps, readMix } from './config.js';
import { createMixer } from './mixer.js';

// Retain only the powertrain and ground fields in normal play. The full four-wheel
// snapshot belongs to the solver for the duration of captureStep only.
function retain(dst, src) {
  dst.epoch = src.epoch;
  dst.step = src.step;
  dst.simS = src.simS;
  dst.dtS = src.dtS;
  dst.model = src.model;
  dst.esc = src.esc;
  dst.forwardMps = src.forwardMps;
  dst.steerRad = src.steerRad;
  dst.driveRequestN = src.driveRequestN;
  dst.brakeRequestNs = src.brakeRequestNs;
  for (let i=0; i<4; ++i) {
    const wheel = src.wheels[i], out = dst.wheels[i];
    out.inContact = wheel.inContact;
    out.radiusM = wheel.radiusM;
    out.soundKey = wheel.soundKey;
    out.loadN = wheel.loadN;
    out.longitudinalSpeedMps = wheel.longitudinalSpeedMps;
    out.lateralSlipMps = wheel.lateralSlipMps;
    out.driveNm = wheel.driveNm;
    out.relativeOmegaRadS = wheel.relativeOmegaRadS;
  }
}

function valid(step) {
  if (!(step.dtS > 0 && Number.isFinite(step.dtS) && Number.isFinite(step.simS)
    && Number.isSafeInteger(step.step) && Number.isFinite(step.forwardMps)
    && Number.isFinite(step.steerRad) && Number.isFinite(step.driveRequestN)
    && Number.isFinite(step.brakeRequestNs) && step.wheels?.length === 4)) return false;
  for (const w of step.wheels) {
    if (!Number.isFinite(w.radiusM) || w.radiusM <= 0 ||
        (w.loadN != null && !(w.loadN >= 0 && Number.isFinite(w.loadN)))) return false;
    if (step.model === 'C' && !(Number.isFinite(w.relativeOmegaRadS) && Number.isFinite(w.driveNm))) return false;
  }
  return true;
}

// M1 implements the step and lifecycle ports. No collision or UI event
// producers are wired in this build.
export function createAudioRuntime({ model, audioOverride, mix, borrowContext, diagnostics, onState }) {
  const bypassed = audioOverride === 'off' || (audioOverride === 'inherit' && !defaultEnabled);
  const pauses = new Set();
  const queue = bypassed ? [] : Array.from({ length:maxQueuedSteps }, () => ({wheels:[{},{},{},{}]}));
  const counts = {capturedSteps:0, processedSteps:0, stepOverflows:0, invalidInputs:0,
    staleDrops:0, duplicates:0, graphErrors:0, unlockFailures:0};
  let depth = 0, epoch = 0, serial = 0;
  let lastStep = null, lastClosedStep = null, lastScheduleDelayMs = null;
  let lastAt = 0, prevSim = null, ctx, graph, pending, deviceState;
  let disposed = false, unsupported = false;
  const state = () => disposed ? 'disposed' : bypassed ? 'bypassed' : unsupported ? 'unsupported'
    : pauses.size ? 'paused' : graph && ctx.state === 'running' ? 'running' : 'locked';
  const announce = () => onState?.(state(),mix);
  function fail() {
    counts.graphErrors++;
    unsupported = true;
    depth = 0;
    try { graph?.dispose(); } catch { /* The device may have gone away. */ }
    graph = null;
    announce();
  }
  function apply() {
    try { graph?.apply(mix, state() !== 'running'); }
    catch { fail(); }
    announce();
  }
  function reset() {
    if (disposed || bypassed) return;
    epoch++;
    depth = 0;
    lastAt = 0;
    prevSim = lastStep = lastClosedStep = lastScheduleDelayMs = null;
    try { graph?.clear(ctx.currentTime); }
    catch { fail(); }
  }
  function setPaused(reason, active) {
    if (disposed || bypassed || pauses.has(reason) === active) return;
    const before = pauses.size;
    if (active) pauses.add(reason);
    else pauses.delete(reason);
    if (!before || !pauses.size) {
      reset();
      apply();
    }
  }
  function deviceChanged() {
    // Chromium can deliver the initial running event *after* the first turn
    // has already scheduled sound. Only a genuine transition invalidates it.
    if (disposed || !graph || ctx.state === deviceState) return;
    deviceState = ctx.state;
    reset();
    apply();
  }
  function unlockFromGesture() {
    if (disposed || bypassed || unsupported) return Promise.resolve(state());
    if (pending) return pending;
    if (graph && ctx.state === 'running') return Promise.resolve('running');
    const token = ++serial;
    let resume;
    try {
      if (!ctx) {
        ctx = borrowContext();
        if (!ctx) {
          unsupported = true;
          announce();
          return Promise.resolve('unsupported');
        }
        ctx.addEventListener?.('statechange',deviceChanged);
      }
      // resume must be called inside the browser gesture, before any await.
      if (ctx.state !== 'running') resume = ctx.resume();
    } catch {
      counts.unlockFailures++;
      announce();
      return Promise.resolve('blocked');
    }
    pending = Promise.resolve(resume).then(() => {
      if (disposed || serial !== token) return 'stale';
      if (ctx.state !== 'running') { counts.unlockFailures++; return 'blocked'; }
      try {
        if (!graph) graph = createMixer(ctx);
        deviceState = ctx.state;
        reset();
        apply();
        return unsupported ? 'unsupported' : 'running';
      } catch {
        fail();
        return 'unsupported';
      }
    }, () => {
      if (disposed) return 'stale';
      counts.unlockFailures++;
      announce();
      return 'blocked';
    }).finally(() => { pending = null; });
    return pending;
  }
  /** @param {import('../../contracts/audio/data/step.ts').AudioStep} step */
  function captureStep(step) {
    if (bypassed || disposed || unsupported || pauses.size) return;
    if (step.epoch !== epoch) { counts.staleDrops++; return; }
    if (step.model !== model || !valid(step)) { counts.invalidInputs++; return; }
    const prior = depth ? queue[depth-1].step : lastClosedStep;
    if (prior != null && step.step <= prior) { counts.duplicates++; return; }
    if (depth === queue.length) { counts.stepOverflows++; return; }
    retain(queue[depth++],step);
    counts.capturedSteps++;
    if (diagnostics) lastStep = structuredClone(step);
  }
  // Called only once the engine has closed all substeps for this tick.
  function flush() {
    if (!depth) return;
    const live = state() === 'running';
    const now = live ? ctx.currentTime : 0;
    try {
      for (let i=0; i<depth; ++i) {
        const s = queue[i];
        if (live) {
          // Preserve substep spacing, with bounded lead even in accelerated QA.
          const next = prevSim === null ? now + lookAheadS : lastAt + (s.simS - prevSim);
          lastAt = Math.max(now, lastAt, Math.min(now+0.033, next < now-0.02 ? now+lookAheadS : next));
          graph.update(s,lastAt);
          lastScheduleDelayMs = (lastAt-now)*1000;
          prevSim = s.simS;
        }
        lastClosedStep = s.step;
        counts.processedSteps++;
      }
    } catch { fail(); }
    depth = 0;
  }
  function readDiagnostics() {
    if (!diagnostics) return null;
    return {model, state:state(), muted:mix.master.muted, epoch, ...counts,
      activeNodes:graph?.nodeCount ?? 0, queueDepth:depth, lastClosedStep, lastScheduleDelayMs,
      pausedReasons:[...pauses], lastStep:structuredClone(lastStep),
      ground:structuredClone(graph?.ground.read() ?? null), powertrain:structuredClone(graph?.powertrain.read() ?? null)};
  }
  function dispose() {
    if (disposed) return;
    reset();
    disposed = true;
    serial++;
    ctx?.removeEventListener?.('statechange',deviceChanged);
    try { graph?.dispose(); } catch { counts.graphErrors++; }
    graph = ctx = null;
    pauses.clear();
  }
  return { model, bypassed, state, currentEpoch:() => epoch, captureStep, flush, unlockFromGesture,
    reset, setPaused, getMix:() => mix, setMix(next) { mix = readMix(next); apply(); }, readDiagnostics, dispose };
}
