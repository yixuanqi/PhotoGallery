import { GARAGE_OPTIONS } from './garage-options.js';

const physicsHz = 120;
const capacity = 6 * 60 * physicsHz;
const wheelOrder = ['FL', 'FR', 'RL', 'RR'];
const wheelNames = ['左前', '右前', '左后', '右后'];
// For reading the chart only. No coefficient, torque or training rule depends on these.
const readout = { slipMps: .25, nearZeroMps: .05, minDistanceM: .05, stopMps: .08 };
const finite = value => Number.isFinite(value) ? value : null;
const braking = control => control.brake || ['braking', 'await-neutral'].includes(control.escState);

function wheelReading(wheel, index, control) {
  const supported = wheel.inContact && wheel.loadN > 0 && wheel.tractionMode !== 'air';
  const sx = supported ? finite(wheel.longitudinalSlipMps) : null;
  const sy = supported ? finite(wheel.lateralSlipMps) : null;
  const speed = supported ? finite(wheel.longitudinalSpeedMps) : null;
  // Both channels are from the same solved contact frame. A fixed R*omega
  // would be wrong on the shoulder of a tyre or an oblique rock face.
  const rim = sx === null || speed === null ? null : speed - sx;
  let state;
  if (!supported) state = 'air';
  else if (rim === null || sy === null) state = 'missing';
  else if (braking(control) && Math.abs(rim) <= readout.nearZeroMps && Math.abs(speed) >= readout.slipMps) state = 'lock';
  else if (!braking(control) && index >= 2 && Math.abs(rim) - Math.abs(speed) >= readout.slipMps) state = 'spin';
  else if (Math.hypot(sx, sy) >= readout.slipMps) state = 'slide';
  else state = 'grip';
  return {
    state, surfaceId: wheel.surfaceId, rimMps: rim, longitudinalSpeedMps: speed,
    longitudinalSlipMps: sx, lateralSlipMps: sy,
    wheelRelativeOmegaRadS: finite(wheel.wheelRelativeOmegaRadS),
    frictionLossJ: finite(wheel.frictionLossJ)
  };
}

function capture(sample, control, previous, timeSeconds) {
  const { position: p, linearVelocity: v } = sample.body;
  const before = sample.tractionBefore?.linearVelocity;
  const gap = !!previous && sample.substep !== previous.substep + 1;
  return {
    substep: sample.substep, commandTick: sample.commandTick, timeSeconds, gap,
    xM: p.x, yM: p.y, zM: p.z, planarSpeedMps: Math.hypot(v.x, v.z),
    preTractionSpeedMps: before ? Math.hypot(before.x, before.z) : null,
    travelM: previous && !gap ? Math.hypot(p.x - previous.xM, p.z - previous.zM) : 0,
    control: { throttle: control.throttle, steering: control.steering, brake: control.brake, escState: control.escState },
    wheels: sample.wheels.map((w, i) => wheelReading(w, i, control))
  };
}

// All totals use actual 120 Hz rows. Never integrate the decimated display or
// replace unknown, negative or unsupported contact work by a made-up zero.
function measure(samples, offset, end) {
  const wheels = wheelOrder.map(() => ({ spinSeconds: 0, lockSeconds: 0, airSeconds: 0, slideSeconds: 0 }));
  let distanceM = 0, knownLossJ = 0, correctionJ = 0, missingEnergySteps = 0, gapCount = 0, negativeLossSteps = 0;
  for (let i = offset; i <= end; i++) {
    const sample = samples[i];
    distanceM += sample.travelM;
    if (sample.gap) gapCount++;
    for (let j = 0; j < wheels.length; j++) {
      const { state, frictionLossJ } = sample.wheels[j];
      if (state !== 'missing' && state !== 'grip') wheels[j][state + 'Seconds'] += 1 / physicsHz;
      if (frictionLossJ === null || (state === 'air' && frictionLossJ !== 0)) missingEnergySteps++;
      else {
        if (frictionLossJ < 0) negativeLossSteps++;
        // Keep low-amplitude contributions even after long high-slip intervals.
        const term = frictionLossJ - correctionJ, sum = knownLossJ + term;
        correctionJ = (sum - knownLossJ) - term;
        knownLossJ = sum;
      }
    }
  }
  const frictionLossJ = missingEnergySteps || gapCount ? null : knownLossJ;
  const lossPerMeterJ = distanceM >= readout.minDistanceM && frictionLossJ !== null ? frictionLossJ / distanceM : null;
  return {
    durationSeconds: (end - offset + 1) / physicsHz, distanceM, wheels,
    frictionLossJ, lossPerMeterJ, knownLossJ, missingEnergySteps, gapCount, negativeLossSteps
  };
}

function compare(samples, meta, truncated) {
  const origin = samples[0], angle = meta.yaw * Math.PI / 180;
  if (meta.trial === 'sand' && meta.distanceM > 0 && Number.isFinite(angle)) {
    // Keep the same surveyed 6 m finish even when parked on a slope.
    const along = s => (s.xM - (meta.x ?? origin.xM))*Math.sin(angle) + (s.zM - (meta.z ?? origin.zM))*Math.cos(angle);
    const end = samples.findIndex(s => s.gap || along(s) >= meta.distanceM);
    const reached = !truncated && end >= 0 && !samples[end].gap;
    return { ...measure(samples, 0, reached ? end : samples.length - 1), reached,
      forwardM: truncated || (end >= 0 && samples[end].gap) ? null : along(reached ? samples[end] : samples.at(-1)) };
  }
  if (['brake', 'turn', 'lane'].includes(meta.trial)) {
    const entry = i => samples[i].preTractionSpeedMps ?? samples[i-1]?.planarSpeedMps;
    let start = samples.findIndex((s,i) => braking(s.control) && entry(i) > readout.stopMps);
    const mode = start < 0 ? 'coast' : 'brake';
    if (mode === 'coast') start = samples.findIndex((s,i) => s.control.escState === 'neutral'
      && samples[i-1]?.control.throttle && entry(i) > readout.stopMps);
    if (start < 0 || truncated) return null;
    const from = samples[start-1] ?? samples[start];
    let end = start, reached = false, interrupted = false;
    for (let i=start; i<samples.length; i++) {
      const row = samples[i];
      if (row.gap || (row.control.throttle && !braking(row.control))) { interrupted = true; break; }
      end = i;
      if (row.planarSpeedMps <= readout.stopMps) { reached = true; break; }
    }
    const last = samples[end];
    const lateralM = Math.abs((last.xM - from.xM)*Math.cos(angle) - (last.zM - from.zM)*Math.sin(angle));
    return { ...measure(samples, start, end), mode, reached, interrupted, lateralM: finite(lateralM),
      startSeconds: samples[start].timeSeconds - 1/physicsHz, entrySpeedMps: entry(start) };
  }
  return null;
}

function summarize(run) {
  const { buffer, size, meta, modelVersion, endReason } = run;
  const count = Math.min(size, capacity);
  const samples = Array.from({ length: count }, (_, i) => buffer[(size - count + i) % capacity]);
  const truncated = size > count;
  return { meta, modelVersion, endReason, truncated, samples, ...measure(samples, 0, count - 1),
    comparison: compare(samples, meta, truncated) };
}

export function createTractionReview(callbacks = {}) {
  let current, dialog;
  const archive = [];
  function reset(meta = {}) {
    if (current?.size) {
      archive.unshift(current);
      archive.length = Math.min(2, archive.length);
    }
    current = { buffer: [], size: 0, meta: { ...meta }, endReason: null };
  }
  function record(sample, control) {
    if (dialog?.open || sample.schemaVersion !== 3 || !control || sample.wheels.length !== 4) return;
    if (current.endReason) reset(current.meta);
    const { buffer, size } = current;
    if (size === 0) {
      if (!control.throttle && !control.steering && !control.brake) return;
      current.modelVersion = sample.modelVersion;
      archive.length = Math.min(1, archive.length);
    }
    const previous = buffer[(size - 1) % capacity];
    if (previous && sample.substep <= previous.substep) return;
    buffer[size % capacity] = capture(sample, control, previous, (size + 1) / physicsHz);
    current.size++;
  }
  function snapshot() {
    const runs = current.size ? [current, ...archive] : archive;
    return runs.length ? { schemaVersion: 1, model: 'traction', physicsHz, wheelOrder, readout,
      runs: runs.map(summarize) } : null;
  }
  reset();
  return {
    reset, record, snapshot,
    end(reason) { if (current.size) current.endReason ??= reason; },
    hasRun() { return !!(current.size || archive.length); },
    open() {
      if (dialog?.open) return false;
      const data = snapshot();
      if (!data) return false;
      dialog ??= buildDialog(callbacks);
      dialog.present(data);
      return true;
    }
  };
}

const states = {
  grip: ['接地', '#82ceb2'], spin: ['空转', '#ffbe67'], lock: ['抱死', '#ff8077'],
  slide: ['擦滑', '#cfb2ff'], air: ['离地', '#94a7ad'], missing: ['缺样', '#edf1d9']
};
const number = n => n == null ? '—' : n.toFixed(2).replace(/^-0\.00$/, '0.00');
const left = 41, right = 15;

function drawChart(canvas, samples, wheelIndex) {
  const {clientWidth: width, clientHeight: height} = canvas;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  const n = samples.length, dx = (width - left - right) / Math.max(1, n - 1);
  const x = i => left + dx*i, bottom = height - 38;
  let low = 0, high = .1;
  for (const sample of samples) {
    const wheel = sample.wheels[wheelIndex];
    if (wheel.rimMps !== null) {
      low = Math.min(low, wheel.rimMps, wheel.longitudinalSpeedMps);
      high = Math.max(high, wheel.rimMps, wheel.longitudinalSpeedMps);
    }
  }
  const scale = Math.pow(10, Math.floor(Math.log10((high - low) / 3)));
  const step = [1, 2, 5, 10].find(unit => unit * scale >= (high - low)/4) * scale;
  const min = Math.floor(low / step), max = Math.ceil(high / step);
  const y = v => bottom - (bottom - 10) * (v/step - min) / (max - min);
  ctx.font = '11px system-ui';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#d0ddcb';
  for (let i=min; i<=max; i++) {
    const value = i*step;
    ctx.lineWidth = 1;
    ctx.strokeStyle = i === 0 ? '#b6d2be80' : '#b6d2be30';
    ctx.beginPath();
    ctx.moveTo(left, y(value));
    ctx.lineTo(width - right, y(value));
    ctx.stroke();
    ctx.fillText(String(Number(value.toFixed(2))), left - 8, y(value)+3);
  }
  const divisions = width > 500 ? 6 : 3;
  for (let i = 0; i <= divisions; i++) {
    const index = Math.round((n-1)*i/divisions);
    ctx.textAlign = !i ? 'left' : i === divisions ? 'right' : 'center';
    ctx.fillText(number(samples[index].timeSeconds) + ' s', x(index), height - 5);
    ctx.fillRect(x(index), bottom + 2, 1, 4);
  }
  // Draw every change at its real substep. A narrow spike or contact gap
  // must not disappear when the chart has fewer pixels than samples.
  const stateAt = i => samples[i].gap ? 'missing' : samples[i].wheels[wheelIndex].state;
  for (let i=0; i<n;) {
    const state = stateAt(i);
    const start = i ? x(i) - dx/2 : left;
    while (i<n && stateAt(i) === state) i++;
    const width = Math.max(1, (i<n ? x(i)-dx/2 : x(n-1)) - start);
    ctx.fillStyle = states[state][1];
    ctx.fillRect(start, bottom + 8, width, 7);
    if (state === 'air' || state === 'missing') {
      ctx.fillStyle = '#c0d0d022';
      ctx.fillRect(start, 6, width, bottom - 6);
    }
  }
  for (const [field, color] of [['rimMps', '#ffbe67'], ['longitudinalSpeedMps', '#89e6cf']]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = field === 'rimMps' ? 3 : 2;
    ctx.setLineDash(field === 'rimMps' ? [] : [6, 3]);
    ctx.beginPath();
    let connected = false, surface;
    for (let i=0; i<n; i++) {
      const row = samples[i], wheel = row.wheels[wheelIndex], speed = wheel[field];
      if (speed === null || wheel.state === 'missing') { connected = false; continue; }
      if (!connected || row.gap || surface !== wheel.surfaceId) ctx.moveTo(x(i), y(speed));
      ctx.lineTo(x(i)+.1, y(speed));
      surface = wheel.surfaceId;
      connected = true;
    }
    ctx.stroke();
  }
}

function buildDialog({ onOpen, onClose }) {
  const dialog = document.createElement('dialog');
  dialog.id = 'traction-review';
  dialog.setAttribute('aria-labelledby', 'traction-heading');
  dialog.innerHTML = `
    <header>
      <div><h2 id="traction-heading">轮胎复盘</h2><span id="traction-route"></span></div>
      <div class="tr-wheels" role="group" aria-label="查看轮位">
        ${wheelOrder.map((key,i) => '<button data-wheel="' + key + '">' + wheelNames[i] + '</button>').join('')}
      </div>
      <button id="traction-close" autofocus>关闭</button>
    </header>
    <figure>
      <figcaption>
        <span class="tr-rim">轮周 <b id="traction-rim"></b></span>
        <span class="tr-car">车速 <b id="traction-speed"></b></span>
        <span>纵滑 <b id="traction-slip"></b> m/s</span>
        <strong id="traction-state"></strong>
      </figcaption>
      <div class="tr-plot">
        <canvas id="traction-chart" aria-label="同轮接触面上的周向速度与车速，单位为米每秒。下方色带显示接地状态"></canvas>
        <i id="traction-cursor"></i>
      </div>
      <div class="tr-legend">
        ${Object.entries(states).filter(([key]) => key !== 'missing').map(([, [name, color]]) =>
          '<span style="--swatch:' + color + '">' + name + '</span>').join('')}
      </div>
    </figure>
    <div class="tr-time">
      <output id="traction-time" for="traction-timeline"></output>
      <input id="traction-timeline" type="range" aria-label="模拟时间" min="0" step="1">
      <span id="traction-input"></span>
    </div>
    <div id="traction-runs" role="group" aria-label="切换趟次"></div>
    <footer>
      <p id="traction-note"></p>
      <button id="traction-export">导出 JSON</button>
    </footer>`;
  document.body.append(dialog);
  const part = key => dialog.querySelector('#traction-' + key);
  const timeline = part('timeline'), canvas = part('chart'), rows = part('runs');
  const wheelButtons = [...dialog.querySelectorAll('[data-wheel]')];
  let data, run, wheel = 3;

  function inspect() {
    const row = run.samples[timeline.valueAsNumber];
    const reading = row.wheels[wheel];
    const [state, color] = states[reading.state];
    const time = number(row.timeSeconds) + ' s';
    part('time').textContent = time;
    part('state').textContent = state;
    part('state').style.color = color;
    part('rim').textContent = number(reading.rimMps);
    part('speed').textContent = number(reading.longitudinalSpeedMps);
    part('slip').textContent = number(reading.longitudinalSlipMps);
    part('input').textContent = braking(row.control) ? '制动' : '油门 ' + Math.round(row.control.throttle * 100) + '%';
    const x = left + (canvas.clientWidth - left - right) * timeline.valueAsNumber / Math.max(1, run.samples.length-1);
    part('cursor').style.left = x + 'px';
    timeline.setAttribute('aria-valuetext', `${time} · ${wheelNames[wheel]}${state} · 纵滑 ${number(reading.longitudinalSlipMps)} m/s`);
  }

  function refresh() {
    if (!dialog.open || !run) return;
    drawChart(canvas, run.samples, wheel);
    inspect();
  }

  function select(next) {
    if (next !== run) {
      run = next;
      timeline.max = run.samples.length - 1;
      timeline.value = timeline.max;
      timeline.disabled = run.samples.length === 1;
    }
    part('route').textContent = run.meta.label ?? '自由试驾';
    wheelButtons.forEach((button, i) => button.setAttribute('aria-pressed', i === wheel));
    rows.innerHTML = '<div><span>起步油门 · 轮胎 · 对比区间</span><span>用时 s</span><span>里程 m</span><span>空转 s</span>' +
      '<span>抱死 s</span><span>四轮耗散 J</span><span>每米 J/m</span></div>';
    data.runs.forEach((trip,i) => {
      const button = document.createElement('button');
      button.dataset.run = i;
      button.setAttribute('aria-pressed', trip === run);
      const { meta, comparison } = trip;
      const metrics = comparison ?? trip;
      const tire = GARAGE_OPTIONS.tires[meta.tires]?.label ?? '试驾胎';
      let scope = '全程';
      if (trip.truncated) scope = '近 6 分钟';
      else if (comparison && meta.trial === 'sand') scope = (comparison.reached ? '前 ' : '未达 ') + meta.distanceM + ' m';
      else if (comparison) scope = (comparison.mode === 'coast' ? '滑行' : '制动') +
        (comparison.interrupted ? '中断' : comparison.reached ? '至停' : '未停');
      const initial = trip.samples[0].control.throttle;
      const start = !trip.truncated && Number.isFinite(initial) ? Math.round(initial*100) + '%' : '—';
      const cells = [[start, tire, scope].join(' · '), metrics.durationSeconds, metrics.distanceM,
        metrics.wheels[wheel].spinSeconds, metrics.wheels[wheel].lockSeconds, metrics.frictionLossJ, metrics.lossPerMeterJ];
      cells.forEach((value, j) => {
        const span = document.createElement('span');
        span.textContent = j ? number(value) : value;
        if (!j) {
          const tag = document.createElement('strong');
          tag.textContent = i ? '上趟' : '本趟';
          span.prepend(tag);
        }
        button.append(span);
      });
      button.addEventListener('click', () => {
        select(trip);
        rows.querySelector('[aria-pressed=true]').focus({preventScroll:true});
      });
      rows.append(button);
    });
    const info = [];
    if (run.gapCount || run.missingEnergySteps) info.push('采样中断，耗散不完整');
    if (run.comparison?.entrySpeedMps) info.push('入口速度 ' + number(run.comparison.entrySpeedMps) + ' m/s');
    if (run.comparison?.lateralM != null) info.push('横向偏移 ' + number(run.comparison.lateralM) + ' m');
    if (run.comparison?.forwardM != null) info.push('沿起步方向前进 ' + number(run.comparison.forwardM) + ' m');
    if (data.runs.length === 1) info.push('按 R 复位再跑一趟，可对比两次记录');
    else if (data.runs[0].meta.trial !== data.runs[1].meta.trial) info.push('两趟场地不同');
    info.push('仅本次试驾，不计成绩');
    part('note').textContent = info.join(' · ');
    refresh();
  }

  wheelButtons.forEach((button, i) => button.addEventListener('click', () => { wheel = i; select(run); }));
  timeline.addEventListener('input', inspect);
  new ResizeObserver(refresh).observe(canvas);
  dialog.addEventListener('keydown', event => event.stopPropagation());
  function close() {
    if (!data) return;
    if (dialog.open) dialog.close();
    run = data = null;
    rows.replaceChildren();
    onClose?.();
  }
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.addEventListener('close', () => { if (!dialog.open) close(); });
  part('close').addEventListener('click', close);
  part('export').addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], {type:'application/json'}));
    const link = document.createElement('a');
    link.download = 'rc-traction-' + run.meta.trial + '.json';
    link.href = url;
    dialog.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  });
  dialog.present = next => {
    data = next;
    dialog.showModal();
    onOpen?.();
    select(data.runs[0]);
  };
  return dialog;
}
