import { createCourseJudge, RULES } from './rules.js';

const milliseconds = seconds => Math.round(seconds * 1000);
const none = Object.freeze([]);

export function createRaceClock(stage) {
  let runId = 0, state, judge, previous, lastStep, lockedSteps, next, splitStart, entryTicks;

  function reset() {
    judge = stage.practice ? null : createCourseJudge(stage);
    previous = lastStep = null;
    lockedSteps = splitStart = entryTicks = 0;
    next = stage.flyingStart ? 0 : 1;
    state = {
      status: 'ready', runId: ++runId, nextId: stage.practice ? null : stage.gates[next].id,
      n0: null, countdown: 0, elapsedSeconds: 0, elapsedMs: 0,
      progressM: 0, stationM: stage.flyingStart ? -stage.approachM : 0,
      approach: !!stage.flyingStart, offTrack: false, warning: false,
      reason: null, missedGate: null, missedTurn: false, gates: [], segmentsMs: [], events: []
    };
  }

  function start() {
    if (state.status !== 'ready') return;
    state.status = 'countdown';
    state.countdown = RULES.countdownSteps / RULES.hz;
  }

  function emit(type, details = {}) {
    const event = Object.freeze({ type, runId, substep: lastStep, ...details });
    state.events.push(event);
    return event;
  }

  function invalidate(reason) {
    if (state.status !== 'running' && state.status !== 'countdown') return none;
    state.status = 'invalid';
    state.countdown = 0;
    state.reason = reason;
    state.approach = false;
    state.missedTurn = state.offTrack = state.warning = false;
    state.missedGate = null;
    return [emit('invalid', { reason })];
  }

  // The marshal's lift is not travel. Break just the position sweep, keeping
  // the timer, substep continuity, completed gates and pending turns intact.
  function relocate() {
    if (state.status === 'running') previous = null;
  }

  function record(alpha) {
    const gate = stage.gates[next++];
    // Keep the original GO substep for continuity and timeout. A flying
    // start has an independent fractional origin, never a rounded gate time.
    const crossingTicks = lastStep - 1 - state.n0 + alpha;
    if (state.approach) {
      entryTicks = crossingTicks;
      state.approach = false;
      state.elapsedSeconds = (1-alpha) / RULES.hz;
      state.elapsedMs = milliseconds(state.elapsedSeconds);
    }
    const atSeconds = (crossingTicks - entryTicks) / RULES.hz;
    const atMs = milliseconds(atSeconds);
    const entry = Object.freeze({ id: gate.id, atMs });
    state.gates.push(entry);
    state.nextId = stage.gates[next]?.id ?? null;
    state.progressM = Math.max(state.progressM, gate.s);
    const hit = { ...entry, atSeconds, alpha };
    const events = [emit('gate', hit)];
    if (gate.kind === 'split' || gate.kind === 'finish') {
      const segmentMs = atMs - splitStart;
      splitStart = atMs;
      state.segmentsMs.push(segmentMs);
      if (gate.kind === 'finish') {
        state.status = 'finished';
        state.elapsedSeconds = atSeconds;
        state.elapsedMs = atMs;
        state.progressM = stage.length;
        events.push(emit('finish', { ...hit, segmentMs }));
      } else events.push(emit('split', { ...hit, segmentMs }));
    }
    return events;
  }

  function step({ substep, dt, body, runId: sourceRun = runId }) {
    if (sourceRun !== runId || (state.status !== 'countdown' && state.status !== 'running')) return none;
    if (!Number.isSafeInteger(substep) || (lastStep !== null && substep !== lastStep + 1) ||
        !Number.isFinite(dt) || Math.abs(dt - 1 / RULES.hz) > 1e-8) {
      return invalidate('物理计时中断');
    }
    lastStep = substep;
    const p = body?.position, q = body?.rotation;
    if (!Number.isFinite(p?.x) || !Number.isFinite(p?.z) || !q ||
        !(Math.abs(Math.hypot(q.x, q.y, q.z, q.w) - 1) < .001)) {
      return invalidate('车辆姿态异常');
    }
    const position = { x: p.x, z: p.z }; // The observer may reuse its snapshot.
    if (state.status === 'countdown') {
      if (Math.hypot(p.x - stage.spawn.x, p.z - stage.spawn.z) > RULES.gridTolerance) {
        return invalidate('发车前移位');
      }
      previous = position;
      lockedSteps++;
      state.countdown = Math.ceil((RULES.countdownSteps - lockedSteps) / RULES.hz);
      if (lockedSteps < RULES.countdownSteps) return none;
      state.status = 'running';
      state.n0 = substep;
      return [emit('go', { atMs: 0 })];
    }

    const ticks = substep - state.n0;
    state.elapsedSeconds = state.approach ? 0 : (ticks-entryTicks) / RULES.hz;
    state.elapsedMs = milliseconds(state.elapsedSeconds);
    // The jump lane shares the grid and elapsed clock, but has no SS01 gates or result.
    if (stage.practice) return none;
    if (!previous) {
      previous=position;
      return ticks>=RULES.timeoutSteps ? invalidate('超过 300 秒') : none;
    }
    const result = judge.advance(previous, position, q, next);
    previous = position;
    if (result.reason) return invalidate(result.reason);
    state.offTrack = result.offTrack;
    state.warning = result.warning;
    state.stationM = result.stationM;
    state.missedGate = result.missedGate;
    // Do not jump the progress bar onto the return lane or beyond a missed gate.
    // A genuine crossing anchors it at the marker. The clock always runs.
    state.missedTurn = result.missedTurn;
    if (!result.offTrack && !result.missedGate && !result.missedTurn) {
      const limit = Math.min(stage.gates[next].s, state.progressM + 2 * result.travel);
      state.progressM = Math.max(state.progressM, Math.min(result.stationM, limit));
    }
    const events = result.alpha != null ? record(result.alpha) : none;
    if (ticks >= RULES.timeoutSteps && state.status === 'running') {
      return [...events, ...invalidate('超过 300 秒')];
    }
    return events;
  }

  function getState() {
    return { ...state, gates: state.gates.slice(), segmentsMs: state.segmentsMs.slice(), events: state.events.slice() };
  }
  reset();
  return { reset, start, invalidate, relocate, step, getState };
}
