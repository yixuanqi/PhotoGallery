const physicsHz = 60;
const sampleHz = 15;
const stride = physicsHz / sampleHz;
const retainedTicks = 6 * 60 * physicsHz;
const capacity = retainedTicks + 1;
const labels = { route: '绕桩停车', brake: '直线刹停', slalom: '交替绕桩', sandbox: '地形试车',
  explore:'松溪自由探索', reverseBay:'倒车入库', eight:'双向八字', circle:'顺逆定圆', escapePit:'坑底脱困', descent:'下坡控速',
  'hill-sand': '沙地爬坡', 'hill-mud': '泥地爬坡', crawl: '溪谷慢爬' };

const finite = value => Number.isFinite(value) ? value : null;
const channel = value => Number.isFinite(value) && Math.abs(value) <= 1 ? value : null;
const text = value => typeof value === 'string' ? value.slice(0, 64) : null;

function sampleFrom(tick, vehicle, training) {
  if (!Number.isSafeInteger(tick) || tick < 0 ||
    ![vehicle?.x, vehicle?.y, vehicle?.z, vehicle?.speed, vehicle?.heading].every(Number.isFinite)) return null;
  const control = vehicle.control;
  return {
    ...(training?.cones && { cones:training.cones }),
    ...(Number.isInteger(training?.coneTouches) && { coneTouches:training.coneTouches, hardContacts:training.hardContacts }),
    ...(training?.interrupted && { interrupted:training.interrupted }),
    ...(training?.metrics && { metrics:{ ...training.metrics } }),
    ...(training?.feedback && { feedback:text(training.feedback) }),
    ...(training?.reason && { reason:text(training.reason) }),
    ...(training?.controller && { controller:training.controller, assisted:training.assisted, step:training.step }),
    tick, xM: vehicle.x, yM: vehicle.y, zM: vehicle.z,
    headingDeg: vehicle.heading, speedMps: vehicle.speed,
    planarSpeedMps: Number.isFinite(vehicle.planarSpeed) && vehicle.planarSpeed >= 0
      ? vehicle.planarSpeed : Math.abs(vehicle.speed),
    steeringAngleRad: finite(vehicle.steering), yawRateRadPerS: finite(vehicle.yawRate),
    throttle: channel(control?.throttle), steering: channel(control?.steering),
    brake: typeof control?.brake === 'boolean' ? control.brake : null,
    escState: text(control?.escState), rearWheelForceN: finite(control?.engineForceN),
    trainingPhase: text(training?.phase ?? training?.status), contacts: finite(training?.contacts),
  };
}

export function createRunRecorder() {
  const ring = new Array(capacity);
  let mode = 'route';
  let session = null;
  let head = 0, length = 0, firstTick = null, latest = null, storedTick = null;
  let peakSpeedMps = 0, archived = null, finished = false, endReason = null;

  function store(sample) {
    ring[(head + length) % capacity] = sample;
    length++;
    storedTick = sample.tick;
  }

  function current() {
    if (firstTick === null) return null;
    const project = sample => ({ ...sample, timeSeconds: (sample.tick - firstTick) / physicsHz });
    const samples = Array.from({ length }, (_, i) => project(ring[(head + i) % capacity]));
    if (storedTick !== latest.tick) samples.push(project(latest));
    const events = [];
    for (let i = 1; i < samples.length; i++) {
      const before = samples[i-1], sample = samples[i];
      const log = (type,value) => events.push({type,value,tick:sample.tick,timeSeconds:sample.timeSeconds});
      if (sample.contacts > before.contacts) log('contact',sample.contacts);
      if (sample.step > before.step) log('gate',sample.step);
      if (sample.reason && before.reason !== sample.reason) log('correction',sample.reason);
      if (sample.trainingPhase !== before.trainingPhase) log('phase',sample.trainingPhase);
    }
    return {
      schemaVersion: 1, mode, physicsHz, sampleHz, events, ...(endReason && {endReason}),
      ...(session?.courseId && { courseId:session.courseId, reverseMode:session.reverseMode, ruleVersion:3 }),
      truncated: samples[0].tick > firstTick,
      durationSeconds: (latest.tick - firstTick) / physicsHz,
      peakSpeedMps, samples, ...(session && { map: session.map, setup: { ...session.setup },
        ...(session.routeId && { routeId: session.routeId }) }),
    };
  }

  function record(tick, vehicle, training) {
    if (finished || (latest && tick <= latest.tick)) return;
    const sample = sampleFrom(tick, vehicle, training);
    if (!sample) return;
    const previous = latest;
    latest = sample;
    if (firstTick === null) {
      const active = sample.planarSpeedMps >= 0.04 || Math.abs(sample.throttle ?? 0) > 0 ||
        Math.abs(sample.steering ?? 0) > 0;
      if (!active) return;
      firstTick = previous?.tick ?? tick;
      if (previous) store(previous);
    }
    peakSpeedMps = Math.max(peakSpeedMps, sample.planarSpeedMps);
    while (length && ring[head].tick < tick - retainedTicks) {
      ring[head] = undefined;
      head = (head + 1) % capacity;
      length--;
    }
    const transition = previous && (sample.brake !== previous.brake || sample.escState !== previous.escState ||
      sample.trainingPhase !== previous.trainingPhase || sample.contacts !== previous.contacts || sample.step !== previous.step || sample.reason !== previous.reason);
    finished = sample.trainingPhase === 'complete' || sample.trainingPhase === 'failed';
    if (storedTick === null || tick - storedTick >= stride || transition || finished) store(sample);
  }

  return {
    record,
    end(reason) {
      if (firstTick !== null && !finished) endReason ??= reason;
    },
    reset(nextMode, nextSession = null) {
      archived = current() ?? archived;
      mode = Object.hasOwn(labels, nextMode) ? nextMode : 'route';
      session = nextSession;
      ring.fill(undefined);
      head = length = peakSpeedMps = 0;
      firstTick = latest = storedTick = null;
      finished = false;
      endReason = null;
    },
    hasRun() { return firstTick !== null || archived !== null; },
    snapshot() {
      const run = current();
      if (run) return run;
      return archived && { ...archived, samples: archived.samples.map(sample => ({ ...sample })) };
    },
  };
}

function dialogForReview() {
  const dialog = document.createElement('dialog');
  dialog.id = 'rc-review';
  dialog.setAttribute('aria-labelledby', 'rc-review-title');
  dialog.innerHTML = `
    <header class="review-header">
      <div><h2 id="rc-review-title">驾驶复盘</h2><p id="rc-review-mode"></p></div>
      <button id="rc-review-close" type="button">关闭</button>
    </header>
    <div class="review-plot">
      <canvas id="rc-review-map" width="736" height="408" aria-label="车辆实际行驶轨迹"></canvas>
      <p><span class="review-key"></span> 已查看路段</p>
    </div>
    <dl class="review-metrics">
      <div><dt>车速</dt><dd id="rc-review-speed">0.00 m/s</dd></div>
      <div><dt>峰值</dt><dd id="rc-review-peak">0.00 m/s</dd></div>
      <div><dt>油门</dt><dd id="rc-review-throttle">—</dd></div>
      <div><dt>转向</dt><dd id="rc-review-steering">—</dd></div>
      <div><dt>制动</dt><dd id="rc-review-brake">—</dd></div>
    </dl>
    <p id="rc-review-note"></p>
    <div class="review-timeline">
      <label for="rc-review-timeline">模拟时间</label><output id="rc-review-time" for="rc-review-timeline" aria-live="off"></output>
      <input id="rc-review-timeline" type="range" min="0" step="1" value="0">
    </div>
    <footer class="review-actions">
      <button id="rc-review-play" type="button" aria-pressed="false">播放轨迹</button>
      <button id="rc-review-export" type="button">导出 JSON</button>
    </footer>`;
  document.body.append(dialog);
  return dialog;
}

function plotProjection(samples, width, height) {
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const { xM, zM } of samples) {
    minX = Math.min(minX, xM);
    minZ = Math.min(minZ, zM);
    maxX = Math.max(maxX, xM);
    maxZ = Math.max(maxZ, zM);
  }
  const scale = Math.min((width - 92) / Math.max(1.8, maxX - minX), (height - 90) / Math.max(1.8, maxZ - minZ));
  const xCenter = (minX + maxX) / 2;
  const zCenter = (minZ + maxZ) / 2;
  return {
    scale, xCenter, zCenter,
    x: value => width / 2 + (value - xCenter) * scale,
    y: value => height / 2 - (value - zCenter) * scale,
  };
}

function drawPlot(canvas, projection, samples, cursor) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  const { scale, xCenter, zCenter, x, y } = projection;
  ctx.fillStyle = '#17241c';
  ctx.fillRect(0, 0, width, height);
  const unit = [0.25, 0.5, 1, 2, 5, 10].find(m => m * scale >= 44) ?? 10;
  ctx.strokeStyle = '#324336';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let value = Math.ceil((xCenter - width / (2 * scale)) / unit) * unit; x(value) < width; value += unit) {
    ctx.moveTo(x(value), 0);
    ctx.lineTo(x(value), height);
  }
  for (let value = Math.ceil((zCenter - height / (2 * scale)) / unit) * unit; y(value) > 0; value += unit) {
    ctx.moveTo(0, y(value));
    ctx.lineTo(width, y(value));
  }
  ctx.stroke();

  function path(end, color, thickness) {
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness;
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x(samples[0].xM), y(samples[0].zM));
    for (let i = 1; i <= end; i++) ctx.lineTo(x(samples[i].xM), y(samples[i].zM));
    ctx.stroke();
  }
  path(samples.length - 1, '#799180', 4);
  path(cursor, '#ffca81', 4);

  const sample = samples[cursor];
  for (const cone of sample.cones || []) {
    ctx.fillStyle=cone.touches ? '#fc7652' : '#ffd889';
    ctx.beginPath();
    ctx.arc(x(cone.x),y(cone.z),5,0,Math.PI*2);
    ctx.fill();
    ctx.strokeStyle='#342e23';
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(x(sample.xM), y(sample.zM));
  ctx.rotate(sample.headingDeg * Math.PI / 180);
  ctx.fillStyle = '#fff3d8';
  ctx.strokeStyle = '#17241c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -12);
  ctx.lineTo(8, 8);
  ctx.lineTo(0, 5);
  ctx.lineTo(-8, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.font = '14px system-ui, sans-serif';
  ctx.fillStyle = '#d7e1d1';
  ctx.fillText(`${unit} m`, 26, height - 27);
  ctx.strokeStyle = '#d7e1d1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(26, height - 18);
  ctx.lineTo(26 + unit * scale, height - 18);
  ctx.stroke();
}

function controlLabel(value, positive, negative) {
  if (value === null) return '—';
  if (value === 0) return '0%';
  return `${value > 0 ? positive : negative} ${Math.round(Math.abs(value) * 100)}%`;
}

export function createReview({ onOpen, onClose } = {}) {
  const recorder = createRunRecorder();
  let dialog, parts, run, projection;
  let cursor = 0, animationId = null;

  function render() {
    const sample = run.samples[cursor];
    parts.note.textContent = [({reset:'已复位',switch:'已换场',garage:'已进车库',hidden:'页面切到后台',blur:'窗口失焦',gamepad:'手柄断开'})[run.endReason] || '', sample.feedback || '', sample.contacts ? (sample.coneTouches != null
      ? '触锥 ' + sample.coneTouches + ' · 硬碰撞 ' + sample.hardContacts
      : '接触 ' + sample.contacts + ' 次') : '',
      sample.interrupted ? '练习已中断，本次不记最佳' : '',
      sample.assisted ? '辅助视角' : ''].filter(Boolean).join(' · ');
    parts.note.hidden = !parts.note.textContent;
    parts.timeline.value = cursor;
    const elapsed = `${sample.timeSeconds.toFixed(2)} / ${run.durationSeconds.toFixed(2)} s`;
    parts.timeline.setAttribute('aria-valuetext', elapsed);
    parts.time.textContent = elapsed;
    parts.speed.textContent = `${sample.speedMps.toFixed(2)} m/s`;
    parts.throttle.textContent = controlLabel(sample.throttle, '前', '后');
    parts.steering.textContent = controlLabel(sample.steering, '左', '右');
    parts.brake.textContent = sample.brake || sample.escState === 'braking' || sample.escState === 'await-neutral'
      ? '制动' : sample.brake === null ? '—' : '松开';
    drawPlot(parts.map, projection, run.samples, cursor);
  }

  function stop() {
    if (animationId !== null) cancelAnimationFrame(animationId);
    animationId = null;
    parts.play.textContent = '播放轨迹';
    parts.play.setAttribute('aria-pressed', 'false');
  }

  function togglePlayback() {
    if (animationId !== null) { stop(); return; }
    const last = run.samples.length - 1;
    if (cursor === last) { cursor = 0; render(); }
    const startAtS = run.samples[cursor].timeSeconds;
    let startedMs = null;
    parts.play.textContent = '暂停';
    parts.play.setAttribute('aria-pressed', 'true');
    function advance(nowMs) {
      if (!dialog.open || document.hidden) { stop(); return; }
      startedMs ??= nowMs;
      const playbackS = startAtS + (nowMs - startedMs) / 1000;
      const previousCursor = cursor;
      while (cursor < last && run.samples[cursor + 1].timeSeconds <= playbackS) cursor++;
      if (cursor !== previousCursor) render();
      if (cursor === last) stop();
      else animationId = requestAnimationFrame(advance);
    }
    animationId = requestAnimationFrame(advance);
  }

  function download() {
    const blob = new Blob([JSON.stringify(run, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = `rc-run-${run.mode}.json`;
    link.href = url;
    dialog.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  function initialize() {
    dialog = dialogForReview();
    const names = ['mode','note', 'close', 'map', 'speed', 'peak', 'throttle', 'steering', 'brake', 'timeline', 'time', 'play', 'export'];
    parts = Object.fromEntries(names.map(name => [name, dialog.querySelector(`#rc-review-${name}`)]));
    dialog.addEventListener('keydown', event => event.stopPropagation());
    dialog.addEventListener('close', () => {
      if (dialog.open) return;
      stop();
      run = null;
      onClose?.();
    });
    parts.close.addEventListener('click', () => dialog.close());
    parts.timeline.addEventListener('input', () => {
      stop();
      cursor = Number(parts.timeline.value);
      render();
    });
    parts.play.addEventListener('click', togglePlayback);
    parts.export.addEventListener('click', download);
  }

  return {
    record: recorder.record,
    end: recorder.end,
    reset: recorder.reset,
    hasRun: recorder.hasRun,
    open() {
      if (dialog?.open || !recorder.hasRun()) return false;
      run = recorder.snapshot();
      if (!dialog) initialize();
      cursor = run.samples.length - 1;
      projection = plotProjection(run.samples, parts.map.width, parts.map.height);
      parts.mode.textContent = `${labels[run.mode]}${run.truncated ? ' · 保留最近 6 分钟' : ''}`;
      parts.peak.textContent = `${run.peakSpeedMps.toFixed(2)} m/s`;
      parts.timeline.max = cursor;
      parts.timeline.disabled = parts.play.disabled = cursor === 0;
      render();
      dialog.showModal();
      onOpen?.();
      return true;
    },
  };
}
