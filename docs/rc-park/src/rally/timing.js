import { createCourseJudge, RULES } from './rules.js';

const milliseconds = seconds => Math.round(seconds * 1000);
const none = Object.freeze([]);

export function createRaceClock(stage) {
  let runId = 0, state, judge, previous, lastStep, lockedSteps, next, splitStart;

  function reset() {
    judge = createCourseJudge(stage);
    previous = lastStep = null;
    lockedSteps = splitStart = 0;
    next = 1; // START is the standing grid, not a timing gate.
    state = {
      status: 'ready', runId: ++runId, nextId: stage.gates[next].id,
      n0: null, countdown: 0, elapsedSeconds: 0, elapsedMs: 0,
      progressM: 0, stationM: 0, offTrack: false, warning: false,
      reason: null, gates: [], segmentsMs: [], events: []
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
    return [emit('invalid', { reason })];
  }

  function record(alpha) {
    const gate = stage.gates[next++];
    const atSeconds = (lastStep - 1 - state.n0 + alpha) / RULES.hz;
    const atMs = milliseconds(atSeconds);
    const entry = Object.freeze({ id: gate.id, atMs });
    state.gates.push(entry);
    state.nextId = stage.gates[next]?.id ?? null;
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
    state.elapsedSeconds = ticks / RULES.hz;
    state.elapsedMs = milliseconds(state.elapsedSeconds);
    const result = judge.advance(previous, position, q, next);
    previous = position;
    if (result.reason) return invalidate(result.reason);
    state.offTrack = result.offTrack;
    state.warning = result.warning;
    state.stationM = result.stationM;
    state.progressM = Math.max(state.progressM, Math.min(result.stationM, stage.gates[next].s));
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
  return { reset, start, invalidate, step, getState };
}
