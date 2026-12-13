import { RULES } from './rules.js';

// Version 1. Fixed post-vehicle poses in world metres: x y z qx qy qz qw.
// Frame i is at i / 120 s except the final pose, at the true gate crossing.
// No wheel re-solving or engine calls: the solver lends us a single snapshot.
const wheels = ['Front Left', 'Front Right', 'Rear Left', 'Rear Right'];
const stride = 35;
const pageSize = 512;
const maxFrames = RULES.timeoutSteps + 1;
const { hz } = RULES;

function writePose(dst, i, p, q) {
  if (!p || !q || !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z) ||
      !Number.isFinite(q.x) || !Number.isFinite(q.y) || !Number.isFinite(q.z) || !Number.isFinite(q.w) ||
      !Number.isFinite(Math.fround(p.x)) ||
      !Number.isFinite(Math.fround(p.y)) || !Number.isFinite(Math.fround(p.z))) return false;
  const norm = Math.hypot(q.x, q.y, q.z, q.w);
  if (!(Math.abs(norm - 1) < .001)) return false;
  dst[i] = p.x; dst[i+1] = p.y; dst[i+2] = p.z;
  dst[i+3] = q.x / norm; dst[i+4] = q.y / norm;
  dst[i+5] = q.z / norm; dst[i+6] = q.w / norm;
  return true;
}

// Shortest arc including antipodal representations. dst may alias the right endpoint.
function interpolate(frames, left, t, dst, offset) {
  for (let j = 0; j < stride; j += 7) {
    const a = left + j, b = a + stride, i = offset + j;
    for (let k = 0; k < 3; k++)
      dst[i+k] = frames[a+k] + (frames[b+k] - frames[a+k]) * t;
    let dot = 0;
    for (let k = 3; k < 7; k++) dot += frames[a+k] * frames[b+k];
    const sign = dot < 0 ? -1 : 1;
    let u = 1 - t, v = t * sign;
    if (Math.abs(dot) < .9995) {
      const angle = Math.acos(Math.abs(dot)), sin = Math.sin(angle);
      u = Math.sin((1-t)*angle) / sin;
      v = sign * Math.sin(t*angle) / sin;
    }
    let normSq = 0;
    for (let k = 3; k < 7; k++) {
      const value = u * frames[a+k] + v * frames[b+k];
      dst[i+k] = value;
      normSq += value * value;
    }
    const scale = 1 / Math.sqrt(normSq);
    for (let k = 3; k < 7; k++) dst[i+k] *= scale;
  }
  return dst;
}

function hasLayout(trace) {
  if (trace?.version !== 1 || !Number.isSafeInteger(trace.runId) || trace.runId < 1 ||
      !(trace.frames instanceof Float32Array) || !Number.isFinite(trace.duration)) return false;
  const count = trace.frames.length / stride;
  return Number.isInteger(count) && count >= 2 && count <= maxFrames &&
    trace.duration > (count - 2)/hz && trace.duration <= (count - 1)/hz;
}

// Full validation once on load, not on every rendered frame.
export function validTrace(trace) {
  if (!hasLayout(trace)) return false;
  const a = trace.frames;
  for (let i = 0; i < a.length; i += 7) {
    if (!Number.isFinite(a[i]) || !Number.isFinite(a[i+1]) || !Number.isFinite(a[i+2])) return false;
    const normSq = a[i+3]**2 + a[i+4]**2 + a[i+5]**2 + a[i+6]**2;
    if (!(Math.abs(normSq - 1) < .0001)) return false;
  }
  return true;
}

export function sampleTrace(trace, seconds, out = new Float32Array(stride)) {
  if (!hasLayout(trace) || !Number.isFinite(seconds) || seconds < 0 ||
      seconds > trace.duration || out.length < stride || out.buffer === trace.frames.buffer) return null;
  const { frames, duration } = trace;
  const last = frames.length / stride - 1;
  if (seconds === duration) {
    out.set(frames.subarray(last * stride));
    return out;
  }
  const i = Math.min(Math.floor(seconds * hz), last - 1);
  const end = i + 1 === last ? duration : (i + 1) / hz;
  const t = Math.max(0, Math.min(1, (seconds - i/hz) / (end - i/hz)));
  return interpolate(frames, i * stride, t, out, 0);
}

export function createRecorder() {
  let runId = null, origin = null, count = 0, bytes = 0;
  const pages = [];

  function reset() {
    pages.length = count = bytes = 0;
    runId = origin = null;
    return null;
  }

  function append({ body, wheels: raw }) {
    if (count >= maxFrames || raw?.length !== wheels.length) return false;
    const slot = count % pageSize;
    if (slot === 0) {
      const page = new Float32Array(Math.min(pageSize, maxFrames - count) * stride);
      pages.push(page);
      bytes += page.byteLength;
    }
    const dst = pages[pages.length - 1], offset = slot * stride;
    if (!writePose(dst, offset, body?.position, body?.rotation)) return false;
    for (let i = 0; i < wheels.length; i++) {
      const w = raw[i];
      if (w?.name !== wheels[i] || !writePose(dst, offset + 7*(i+1), w.position, w.quaternion)) return false;
    }
    count++;
    return true;
  }

  function step(sample, events) {
    let finish;
    for (const e of events) {
      if (e.substep !== sample.substep || e.type === 'invalid') return reset();
      if (e.type === 'go') {
        if (runId !== null || !Number.isSafeInteger(e.runId) || e.runId < 1) return reset();
        origin = sample.substep;
        runId = e.runId;
      }
      if (e.runId !== runId) return reset();
      if (e.type === 'finish') {
        if (finish) return reset();
        finish = e;
      }
    }
    if (runId === null) return null;
    if ((sample.runId !== undefined && sample.runId !== runId) ||
        !Number.isSafeInteger(sample.substep) || sample.substep !== origin + count ||
        !(Math.abs(sample.dt - 1/hz) <= 1e-8) || !append(sample)) return reset();
    if (!finish) return null;

    const { alpha, atSeconds:duration } = finish;
    if (count < 2 || !(alpha > 0 && alpha <= 1) ||
        duration !== (count - 2 + alpha)/hz || duration <= (count - 2)/hz) return reset();
    // A completed run owns an exact-length buffer. No subsequent retry can mutate it.
    const frames = new Float32Array(count * stride);
    let cursor = 0;
    for (const page of pages) {
      const n = Math.min(page.length, frames.length - cursor);
      frames.set(page.subarray(0, n), cursor);
      cursor += n;
    }
    if (alpha < 1) interpolate(frames, frames.length - 2*stride, alpha, frames, frames.length - stride);
    const trace = Object.freeze({ version:1, runId, duration, frames });
    reset();
    return trace;
  }
  return { reset, step, stats:()=>({ runId, frameCount:count, allocatedBytes:bytes }) };
}
