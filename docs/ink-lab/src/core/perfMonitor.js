// 真机 / TapTap 轻量级实时性能监测浮窗与卡顿黑匣子（零外部依赖、单文件打包友好）
// 唤出方式：
//   1) 手机/TapTap：2.5 秒内连续轻点左上角角色血条框（#hero-hud）5 次
//   2) PC 键盘：按 F8 开关
//   3) URL 参数：?perf=1（直接展开）或 ?perf=pill（右上胶囊旁小药丸）
//   4) 控制台：window.__PERF_MONITOR__.open() / .close() / .exportReport()

const RING_SIZE = 180; // 最近 ~3 秒窗口
const SPIKE_LIMIT = 24;
const SPIKE_CPU_MS = 80;
const SPIKE_RAF_MS = 120;
const UI_REFRESH_MS = 250;
const MEM_REFRESH_MS = 1000;

const SUBSYSTEM_LABELS = [
  { key: 'updateMs',      label: '物理/AI',   color: '#60a5fa' },
  { key: 'terrainBakeMs', label: '地形烘焙',  color: '#f59e0b' },
  { key: 'terrainDrawMs', label: '地表渲染',  color: '#34d399' },
  { key: 'entitiesMs',    label: '角色/物件', color: '#c084fc' },
  { key: 'overlayMs',     label: '后处理HUD', color: '#f87171' },
];

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function pctFromSorted(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
  return sorted[idx];
}

function gradeColor(ms) {
  if (ms <= 14) return '#4ade80';
  if (ms <= 22) return '#facc15';
  if (ms <= 36) return '#fb923c';
  return '#f87171';
}

function fpsColor(fps) {
  if (fps >= 52) return '#4ade80';
  if (fps >= 38) return '#facc15';
  if (fps >= 25) return '#fb923c';
  return '#f87171';
}

function injectStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById('ink-perf-monitor-style')) return;
  const style = document.createElement('style');
  style.id = 'ink-perf-monitor-style';
  style.textContent = `
    #ink-perf-pill {
      position: fixed;
      top: 8px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 99990;
      display: none;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: 999px;
      background: rgba(14, 12, 10, 0.84);
      border: 1px solid rgba(214, 174, 108, 0.42);
      color: #f3e8d2;
      font: 600 11px/1.2 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      box-shadow: 0 3px 12px rgba(0, 0, 0, 0.45);
      cursor: pointer;
      user-select: none;
      -webkit-user-select: none;
      touch-action: manipulation;
      white-space: nowrap;
    }
    #ink-perf-pill.visible { display: inline-flex; }
    #ink-perf-pill .dot {
      width: 7px; height: 7px; border-radius: 50%; background: #4ade80; flex: none;
    }
    #ink-perf-panel {
      position: fixed;
      top: 8px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 99991;
      display: none;
      width: min(470px, calc(100vw - 16px));
      max-height: calc(100vh - 16px);
      overflow-y: auto;
      overscroll-behavior: contain;
      -webkit-overflow-scrolling: touch;
      touch-action: pan-y;
      background: rgba(14, 12, 10, 0.90);
      border: 1px solid rgba(214, 174, 108, 0.45);
      border-radius: 10px;
      box-shadow: 0 8px 28px rgba(0, 0, 0, 0.65);
      color: #f2e8d5;
      font: 500 11px/1.35 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      padding: 8px 10px;
      user-select: none;
      -webkit-user-select: none;
    }
    #ink-perf-panel.visible { display: block; }
    .ipm-head {
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
      padding-bottom: 5px; margin-bottom: 5px;
      border-bottom: 1px solid rgba(214, 174, 108, 0.2);
    }
    .ipm-title {
      font-weight: 700; color: #f6dfad; font-size: 11px;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0;
    }
    .ipm-btns { display: flex; gap: 3px; flex-wrap: nowrap; flex: none; }
    .ipm-btn {
      background: rgba(214, 174, 108, 0.14);
      border: 1px solid rgba(214, 174, 108, 0.34);
      color: #f2e8d5;
      border-radius: 5px;
      padding: 2px 6px;
      font: 600 10px/1.25 inherit;
      cursor: pointer;
      touch-action: manipulation;
      white-space: nowrap;
    }
    .ipm-btn:active { background: rgba(214, 174, 108, 0.32); }
    .ipm-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 4px;
      margin-bottom: 6px;
    }
    .ipm-kpi {
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.07);
      border-radius: 6px;
      padding: 4px 6px;
    }
    .ipm-kpi .k { font-size: 9.5px; color: #b7a68a; display: block; }
    .ipm-kpi .v { font-size: 12px; font-weight: 700; }
    .ipm-spark-row {
      display: flex; align-items: center; gap: 8px; margin-bottom: 6px;
    }
    #ink-perf-spark {
      width: 210px; height: 34px; flex: none;
      background: rgba(0, 0, 0, 0.4);
      border: 1px solid rgba(214, 174, 108, 0.18);
      border-radius: 4px;
    }
    .ipm-drift {
      flex: 1; min-width: 0; font-size: 10.5px; color: #d8c8ae;
    }
    .ipm-bar {
      display: flex; height: 7px; width: 100%; border-radius: 4px; overflow: hidden;
      background: rgba(255, 255, 255, 0.08); margin-bottom: 4px;
    }
    .ipm-subs {
      display: flex; flex-wrap: wrap; gap: 6px; font-size: 10px; color: #d6c7ae; margin-bottom: 6px;
    }
    .ipm-sub { display: inline-flex; align-items: center; gap: 3px; }
    .ipm-sub i { width: 7px; height: 7px; border-radius: 2px; display: inline-block; }
    .ipm-sec {
      background: rgba(255, 255, 255, 0.035);
      border: 1px solid rgba(255, 255, 255, 0.07);
      border-radius: 6px;
      padding: 5px 7px;
      margin-bottom: 6px;
      font-size: 10.5px;
      color: #dfd2bc;
      word-break: break-word;
    }
    .ipm-sec-title {
      font-size: 10px; font-weight: 700; color: #e5c68a; margin-bottom: 3px;
      display: flex; justify-content: space-between;
    }
    .ipm-spikes {
      max-height: 112px;
      overflow-y: auto;
      font-size: 10px;
      line-height: 1.4;
    }
    .ipm-spike-row {
      padding: 2px 0;
      border-bottom: 1px dashed rgba(255, 255, 255, 0.07);
    }
    .ipm-spike-row:last-child { border-bottom: none; }
    .ipm-bad { color: #f87171; font-weight: 700; }
    .ipm-warn { color: #fbbf24; font-weight: 700; }
    .ipm-ok { color: #4ade80; font-weight: 700; }
    .ipm-hint { font-size: 9.5px; color: #9c8c72; text-align: right; }
  `;
  document.head.appendChild(style);
}

function copyTextFallback(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text).then(() => true).catch(() => legacyCopy(text));
  }
  return Promise.resolve(legacyCopy(text));
}

function legacyCopy(text) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return Boolean(ok);
  } catch {
    return false;
  }
}

export function createPerfMonitor(app) {
  const hasDom = typeof document !== 'undefined' && typeof window !== 'undefined';

  // 预分配环形缓冲（零逐帧 GC）
  const cpuRing = new Float32Array(RING_SIZE);
  const rafRing = new Float32Array(RING_SIZE);
  const subRings = {
    updateMs: new Float32Array(RING_SIZE),
    terrainBakeMs: new Float32Array(RING_SIZE),
    terrainDrawMs: new Float32Array(RING_SIZE),
    entitiesMs: new Float32Array(RING_SIZE),
    overlayMs: new Float32Array(RING_SIZE),
  };

  let ringIdx = 0;
  let ringFilled = 0;

  let sessionStartMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  let totalFrames = 0;
  let over16Count = 0;
  let over33Count = 0;
  let over100Count = 0;
  let maxCpuMs = 0;
  let maxRafMs = 0;
  let peakAllCanvasMB = 0;
  let peakTerrainMB = 0;
  let peakSpriteMB = 0;
  let peakJsHeapMB = 0;
  let lastJsHeapMB = 0;
  let gcDropCount = 0;

  // 热衰减基线（按活跃游玩前 60 秒 vs 最近 60 秒分桶对比，剔除 >200ms 一次性烘焙尖刺）
  const minuteBuckets = []; // { minIdx, frames, cpuSum, rafSum }
  let activePlaySec = 0;

  // 卡顿黑匣子（即便面板隐藏也在后台极低开销记录，卡完随时呼出查看！）
  const spikes = [];
  let lastSeenSpriteBakeAt = 0;
  let lastSeenWarmUpAt = 0;

  let mode = 'hidden'; // 'hidden' | 'pill' | 'open'
  let lastUiUpdateMs = 0;
  let lastMemUpdateMs = 0;
  let cachedMem = null;

  // DOM 句柄
  let pillEl = null;
  let panelEl = null;
  let sparkCanvas = null;
  let sparkCtx = null;
  let els = {};

  function getScreenCanvasMB() {
    let bytes = 0;
    let count = 0;
    if (app.canvas && app.canvas.width > 0 && app.canvas.height > 0) {
      bytes += app.canvas.width * app.canvas.height * 4;
      count += 1;
    }
    if (app.charCanvas && app.charCanvas.width > 0 && app.charCanvas.height > 0) {
      bytes += app.charCanvas.width * app.charCanvas.height * 4;
      count += 1;
    }
    return { count, mb: Number((bytes / (1024 * 1024)).toFixed(1)) };
  }

  function sampleMemory(force = false) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!force && cachedMem && now - lastMemUpdateMs < MEM_REFRESH_MS) return cachedMem;
    lastMemUpdateMs = now;
    const mem = app.continent && app.continent.getMemoryStats ? app.continent.getMemoryStats() : null;
    const scr = getScreenCanvasMB();
    const terrainMB = mem ? (mem.totalGpuCanvasMB || 0) : 0;
    const spriteMB = mem && mem.sprites ? (mem.sprites.gpuEstMB || 0) : 0;
    const spriteCount = mem && mem.sprites ? (mem.sprites.count || 0) : 0;
    const totalMB = Number((terrainMB + spriteMB + scr.mb).toFixed(1));
    if (totalMB > peakAllCanvasMB) peakAllCanvasMB = totalMB;
    if (terrainMB > peakTerrainMB) peakTerrainMB = terrainMB;
    if (spriteMB > peakSpriteMB) peakSpriteMB = spriteMB;

    let jsUsedMB = null;
    let jsLimitMB = null;
    if (typeof performance !== 'undefined' && performance.memory) {
      jsUsedMB = Number((performance.memory.usedJSHeapSize / (1024 * 1024)).toFixed(1));
      jsLimitMB = Number((performance.memory.jsHeapSizeLimit / (1024 * 1024)).toFixed(1));
      if (lastJsHeapMB > 0 && lastJsHeapMB - jsUsedMB >= 8) {
        gcDropCount += 1;
      }
      lastJsHeapMB = jsUsedMB;
      if (jsUsedMB > peakJsHeapMB) peakJsHeapMB = jsUsedMB;
    }

    cachedMem = {
      screen: scr,
      terrainMB,
      visualChunks: mem && mem.visual ? mem.visual.chunks : 0,
      visualCap: mem && mem.visual ? mem.visual.capacity : 0,
      domainChunks: mem && mem.domain ? mem.domain.chunks : 0,
      heightTiles: mem ? (mem.heightTiles || 0) : 0,
      heightEstMB: mem ? (mem.heightEstMB || 0) : 0,
      spriteMB,
      spriteCount,
      biomes: mem && mem.sprites ? (mem.sprites.biomes || {}) : {},
      totalMB,
      jsUsedMB,
      jsLimitMB,
    };
    return cachedMem;
  }

  function detectBakeTag(nowMs) {
    const tags = [];
    const mem = app.continent && app.continent.getMemoryStats ? app.continent.getMemoryStats() : null;
    const lastBake = mem && mem.sprites ? mem.sprites.lastBakeEvent : null;
    if (lastBake && lastBake.atMs > lastSeenSpriteBakeAt && Math.abs(nowMs - lastBake.atMs) < 12000) {
      lastSeenSpriteBakeAt = lastBake.atMs;
      tags.push(`${lastBake.name} ${lastBake.ms}ms (+${lastBake.count}张/${lastBake.mb}MB)`);
    }
    const vTel = app.continent && app.continent.visualCache ? app.continent.visualCache.telemetry : null;
    if (vTel && vTel.lastWarmUpAtMs > lastSeenWarmUpAt && Math.abs(nowMs - vTel.lastWarmUpAtMs) < 12000) {
      lastSeenWarmUpAt = vTel.lastWarmUpAtMs;
      tags.push(`warmUpViewport ${vTel.lastWarmUpMs}ms (${vTel.lastWarmUpChunks}块)`);
    }
    return tags.join(' | ');
  }

  function onAfterFrame(frameCpuMs, breakdown = null) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const b = breakdown || {};
    const cpuMs = Number.isFinite(b.totalMs) ? b.totalMs : (Number.isFinite(frameCpuMs) ? frameCpuMs : 0);
    const rafMs = Number.isFinite(b.rafMs) && b.rafMs > 0 ? b.rafMs : 16.67;

    cpuRing[ringIdx] = cpuMs;
    rafRing[ringIdx] = rafMs;
    subRings.updateMs[ringIdx] = b.updateMs || 0;
    subRings.terrainBakeMs[ringIdx] = b.terrainBakeMs || 0;
    subRings.terrainDrawMs[ringIdx] = b.terrainDrawMs || 0;
    subRings.entitiesMs[ringIdx] = b.entitiesMs || 0;
    subRings.overlayMs[ringIdx] = b.overlayMs || 0;
    ringIdx = (ringIdx + 1) % RING_SIZE;
    if (ringFilled < RING_SIZE) ringFilled += 1;

    totalFrames += 1;
    if (cpuMs > 16.7) over16Count += 1;
    if (cpuMs > 33.3 || rafMs > 38) over33Count += 1;
    if (cpuMs >= 100 || rafMs >= 150) over100Count += 1;
    if (cpuMs > maxCpuMs) maxCpuMs = cpuMs;
    if (rafMs > maxRafMs) maxRafMs = rafMs;

    // 统计活跃游玩分钟桶（排除标题页/暂停/单次 >200ms 烘焙卡死，用于真实观测热降频）
    if (app.ui && !app.ui.onTitleScreen && !app.ui.paused && rafMs < 500) {
      activePlaySec += Math.min(0.2, rafMs * 0.001);
      if (cpuMs < 200) {
        const minIdx = Math.floor(activePlaySec / 60);
        let bucket = minuteBuckets[minuteBuckets.length - 1];
        if (!bucket || bucket.minIdx !== minIdx) {
          bucket = { minIdx, frames: 0, cpuSum: 0, rafSum: 0 };
          minuteBuckets.push(bucket);
          if (minuteBuckets.length > 60) minuteBuckets.shift();
        }
        bucket.frames += 1;
        bucket.cpuSum += cpuMs;
        bucket.rafSum += rafMs;
      }
    }

    // 卡顿黑匣子捕获
    if (cpuMs >= SPIKE_CPU_MS || rafMs >= SPIKE_RAF_MS) {
      let domLabel = '未知';
      let domMs = 0;
      for (let i = 0; i < SUBSYSTEM_LABELS.length; i++) {
        const m = SUBSYSTEM_LABELS[i];
        const v = b[m.key] || 0;
        if (v > domMs) { domMs = v; domLabel = m.label; }
      }
      const bakeTag = detectBakeTag(now);
      const region = app.worldState
        ? (app.worldState.activeCave ? `cave:${app.worldState.activeCave.id}` : app.worldState.currentRegion)
        : 'unknown';
      const spike = {
        atSec: Number(((now - sessionStartMs) * 0.001).toFixed(1)),
        cpuMs: Number(cpuMs.toFixed(1)),
        rafMs: Number(rafMs.toFixed(1)),
        domLabel,
        domMs: Number(domMs.toFixed(1)),
        region,
        x: app.hero ? Math.round(app.hero.x) : 0,
        y: app.hero ? Math.round(app.hero.y) : 0,
        zoom: Number((b.zoom || app.ui?.zoom || 1).toFixed(2)),
        pending: b.pendingChunks || 0,
        bakeTag,
      };
      spikes.unshift(spike);
      if (spikes.length > SPIKE_LIMIT) spikes.pop();
    }

    if (mode !== 'hidden' && now - lastUiUpdateMs >= UI_REFRESH_MS) {
      lastUiUpdateMs = now;
      renderUi();
    }
  }

  function computeWindowStats() {
    const n = ringFilled;
    if (n === 0) {
      return {
        fps: 0, low1Fps: 0, avgCpu: 0, p95Cpu: 0, avgRaf: 0, p95Raf: 0,
        subs: { updateMs: 0, terrainBakeMs: 0, terrainDrawMs: 0, entitiesMs: 0, overlayMs: 0 },
      };
    }
    const cpuArr = [];
    const rafArr = [];
    let cpuSum = 0;
    let rafSum = 0;
    const subSum = { updateMs: 0, terrainBakeMs: 0, terrainDrawMs: 0, entitiesMs: 0, overlayMs: 0 };
    for (let i = 0; i < n; i++) {
      const c = cpuRing[i];
      const r = rafRing[i];
      cpuArr.push(c);
      rafArr.push(r);
      cpuSum += c;
      rafSum += r;
      subSum.updateMs += subRings.updateMs[i];
      subSum.terrainBakeMs += subRings.terrainBakeMs[i];
      subSum.terrainDrawMs += subRings.terrainDrawMs[i];
      subSum.entitiesMs += subRings.entitiesMs[i];
      subSum.overlayMs += subRings.overlayMs[i];
    }
    cpuArr.sort((a, b) => a - b);
    rafArr.sort((a, b) => a - b);
    const avgRaf = rafSum / n;
    const p99Raf = pctFromSorted(rafArr, 0.99);
    return {
      fps: avgRaf > 0 ? Math.min(240, 1000 / avgRaf) : 0,
      low1Fps: p99Raf > 0 ? Math.min(240, 1000 / p99Raf) : 0,
      avgCpu: cpuSum / n,
      p95Cpu: pctFromSorted(cpuArr, 0.95),
      avgRaf,
      p95Raf: pctFromSorted(rafArr, 0.95),
      subs: {
        updateMs: subSum.updateMs / n,
        terrainBakeMs: subSum.terrainBakeMs / n,
        terrainDrawMs: subSum.terrainDrawMs / n,
        entitiesMs: subSum.entitiesMs / n,
        overlayMs: subSum.overlayMs / n,
      },
    };
  }

  function computeThermalDrift() {
    if (minuteBuckets.length < 2) return null;
    const first = minuteBuckets[0];
    const last = minuteBuckets[minuteBuckets.length - 1];
    if (first.frames < 30 || last.frames < 20) return null;
    const firstCpu = first.cpuSum / first.frames;
    const lastCpu = last.cpuSum / last.frames;
    const firstFps = 1000 / Math.max(1, first.rafSum / first.frames);
    const lastFps = 1000 / Math.max(1, last.rafSum / last.frames);
    const cpuPct = firstCpu > 0.5 ? ((lastCpu - firstCpu) / firstCpu) * 100 : 0;
    return {
      minutes: minuteBuckets.length,
      firstCpu: Number(firstCpu.toFixed(1)),
      lastCpu: Number(lastCpu.toFixed(1)),
      firstFps: Number(firstFps.toFixed(0)),
      lastFps: Number(lastFps.toFixed(0)),
      cpuPct: Number(cpuPct.toFixed(0)),
    };
  }

  function drawSparkline() {
    if (!sparkCtx || !sparkCanvas) return;
    const W = sparkCanvas.width;
    const H = sparkCanvas.height;
    sparkCtx.clearRect(0, 0, W, H);
    const maxRef = 50;
    const y16 = H - (16.7 / maxRef) * H;
    const y33 = H - (33.3 / maxRef) * H;
    sparkCtx.strokeStyle = 'rgba(74, 222, 128, 0.45)';
    sparkCtx.lineWidth = 1;
    sparkCtx.beginPath(); sparkCtx.moveTo(0, y16); sparkCtx.lineTo(W, y16); sparkCtx.stroke();
    sparkCtx.strokeStyle = 'rgba(248, 113, 113, 0.45)';
    sparkCtx.beginPath(); sparkCtx.moveTo(0, y33); sparkCtx.lineTo(W, y33); sparkCtx.stroke();

    const n = ringFilled;
    if (n === 0) return;
    const step = W / RING_SIZE;
    const start = ringFilled < RING_SIZE ? 0 : ringIdx;
    for (let i = 0; i < n; i++) {
      const idx = (start + i) % RING_SIZE;
      const ms = cpuRing[idx];
      const h = Math.max(1, Math.min(H, (ms / maxRef) * H));
      sparkCtx.fillStyle = gradeColor(ms);
      sparkCtx.fillRect(i * step, H - h, Math.max(1, step - 0.3), h);
    }
  }

  function buildDom() {
    if (!hasDom || pillEl) return;
    injectStyles();

    pillEl = document.createElement('div');
    pillEl.id = 'ink-perf-pill';
    pillEl.innerHTML = `<span class="dot"></span><span id="ipm-pill-txt">PERF --</span>`;
    pillEl.addEventListener('click', (e) => {
      e.stopPropagation();
      setMode('open');
    });
    document.body.appendChild(pillEl);

    panelEl = document.createElement('aside');
    panelEl.id = 'ink-perf-panel';
    panelEl.innerHTML = `
      <div class="ipm-head">
        <span class="ipm-title" id="ipm-title">性能监测 · 00:00</span>
        <div class="ipm-btns">
          <button type="button" class="ipm-btn" id="ipm-copy">复制</button>
          <button type="button" class="ipm-btn" id="ipm-export">导出</button>
          <button type="button" class="ipm-btn" id="ipm-reset">重置</button>
          <button type="button" class="ipm-btn" id="ipm-min">收起</button>
          <button type="button" class="ipm-btn" id="ipm-close">×</button>
        </div>
      </div>
      <div class="ipm-grid">
        <div class="ipm-kpi"><span class="k">FPS / 1%Low</span><span class="v" id="ipm-fps">--</span></div>
        <div class="ipm-kpi"><span class="k">CPU Avg/P95</span><span class="v" id="ipm-cpu">--</span></div>
        <div class="ipm-kpi"><span class="k">rAF Avg/P95</span><span class="v" id="ipm-raf">--</span></div>
        <div class="ipm-kpi"><span class="k">卡顿 &gt;100ms / Max</span><span class="v" id="ipm-max">--</span></div>
      </div>
      <div class="ipm-spark-row">
        <canvas id="ink-perf-spark" width="210" height="34"></canvas>
        <div class="ipm-drift" id="ipm-drift">热衰减基线采集中...</div>
      </div>
      <div class="ipm-bar" id="ipm-bar"></div>
      <div class="ipm-subs" id="ipm-subs"></div>
      <div class="ipm-sec">
        <div class="ipm-sec-title"><span>画布显存 &amp; 内存</span><span id="ipm-dpr">--</span></div>
        <div id="ipm-mem">--</div>
      </div>
      <div class="ipm-sec">
        <div class="ipm-sec-title"><span>卡顿黑匣子 (CPU&ge;80ms 或 rAF&ge;120ms)</span><span id="ipm-spike-cnt">0 次</span></div>
        <div class="ipm-spikes" id="ipm-spikes">暂无严重卡顿</div>
      </div>
      <div class="ipm-hint">手势：连点左上角角色血条 5 次开关 · PC 按 F8</div>
    `;
    panelEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    panelEl.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    document.body.appendChild(panelEl);

    sparkCanvas = panelEl.querySelector('#ink-perf-spark');
    sparkCtx = sparkCanvas ? sparkCanvas.getContext('2d') : null;
    els = {
      pillDot: pillEl.querySelector('.dot'),
      pillTxt: pillEl.querySelector('#ipm-pill-txt'),
      title: panelEl.querySelector('#ipm-title'),
      fps: panelEl.querySelector('#ipm-fps'),
      cpu: panelEl.querySelector('#ipm-cpu'),
      raf: panelEl.querySelector('#ipm-raf'),
      max: panelEl.querySelector('#ipm-max'),
      drift: panelEl.querySelector('#ipm-drift'),
      bar: panelEl.querySelector('#ipm-bar'),
      subs: panelEl.querySelector('#ipm-subs'),
      dpr: panelEl.querySelector('#ipm-dpr'),
      mem: panelEl.querySelector('#ipm-mem'),
      spikeCnt: panelEl.querySelector('#ipm-spike-cnt'),
      spikes: panelEl.querySelector('#ipm-spikes'),
    };

    panelEl.querySelector('#ipm-min').addEventListener('click', () => setMode('pill'));
    panelEl.querySelector('#ipm-close').addEventListener('click', () => setMode('hidden'));
    panelEl.querySelector('#ipm-reset').addEventListener('click', () => {
      reset();
      renderUi();
      app.showSaveToast?.('性能监测统计已重置', 1.8);
    });
    panelEl.querySelector('#ipm-copy').addEventListener('click', () => {
      const text = formatTextReport();
      copyTextFallback(text).then((ok) => {
        app.showSaveToast?.(ok ? '性能诊断报告已复制到剪贴板' : '复制受限，可点「导出JSON」或查控制台', 2.4);
      });
    });
    panelEl.querySelector('#ipm-export').addEventListener('click', () => {
      downloadJsonReport();
    });
  }

  function renderUi() {
    if (!hasDom || mode === 'hidden') return;
    buildDom();
    const st = computeWindowStats();
    const mem = sampleMemory(false);
    const elapsedSec = ((typeof performance !== 'undefined' ? performance.now() : Date.now()) - sessionStartMs) * 0.001;

    if (mode === 'pill') {
      els.pillDot.style.background = fpsColor(st.fps);
      els.pillTxt.textContent = `${Math.round(st.fps)}fps · ${st.p95Cpu.toFixed(1)}ms · ${mem.totalMB}MB${over100Count > 0 ? ` · 卡${over100Count}` : ''}`;
      return;
    }

    const region = app.worldState
      ? (app.worldState.activeCave ? `洞:${app.worldState.activeCave.id}` : app.worldState.currentRegion)
      : '-';
    els.title.textContent = `真机监测 · ${fmtTime(elapsedSec)} · ${region}`;
    els.fps.innerHTML = `<span style="color:${fpsColor(st.fps)}">${Math.round(st.fps)}</span> / <span style="color:${fpsColor(st.low1Fps)}">${Math.round(st.low1Fps)}</span>`;
    els.cpu.innerHTML = `<span style="color:${gradeColor(st.avgCpu)}">${st.avgCpu.toFixed(1)}</span> / <span style="color:${gradeColor(st.p95Cpu)}">${st.p95Cpu.toFixed(1)}</span>`;
    els.raf.innerHTML = `${st.avgRaf.toFixed(1)} / ${st.p95Raf.toFixed(1)}`;
    els.max.innerHTML = `<span class="${over100Count > 0 ? 'ipm-bad' : 'ipm-ok'}">${over100Count}</span> / <span style="color:${gradeColor(maxCpuMs)}">${Math.round(maxCpuMs)}ms</span>`;

    drawSparkline();

    const drift = computeThermalDrift();
    if (drift) {
      const cls = drift.cpuPct >= 30 ? 'ipm-bad' : (drift.cpuPct >= 15 ? 'ipm-warn' : 'ipm-ok');
      const hint = drift.cpuPct >= 30 ? '⚠ 疑似发热降频' : (drift.cpuPct >= 15 ? '轻度变慢' : '热态平稳');
      els.drift.innerHTML = `热衰减(${drift.minutes}分): <span class="${cls}">${drift.cpuPct >= 0 ? '+' : ''}${drift.cpuPct}% ${hint}</span><br/>首分 ${drift.firstCpu}ms(${drift.firstFps}fps) → 近分 ${drift.lastCpu}ms(${drift.lastFps}fps)`;
    } else {
      const left = Math.max(0, 60 - Math.floor(activePlaySec));
      els.drift.innerHTML = `热衰减基线采集中 (还需活跃游玩 ~${left}s)<br/>累计 >33ms: ${over33Count} 帧 · 总帧: ${totalFrames}`;
    }

    // 5段耗时堆叠条
    const subSum = Math.max(0.01, SUBSYSTEM_LABELS.reduce((a, m) => a + (st.subs[m.key] || 0), 0));
    els.bar.innerHTML = SUBSYSTEM_LABELS.map((m) => {
      const v = st.subs[m.key] || 0;
      const pct = (v / subSum) * 100;
      if (pct < 1) return '';
      return `<div style="width:${pct.toFixed(1)}%;background:${m.color}"></div>`;
    }).join('');
    els.subs.innerHTML = SUBSYSTEM_LABELS.map((m) => (
      `<span class="ipm-sub"><i style="background:${m.color}"></i>${m.label} ${st.subs[m.key].toFixed(1)}ms</span>`
    )).join('');

    // 显存与内存
    const cw = app.canvas ? app.canvas.width : 0;
    const ch = app.canvas ? app.canvas.height : 0;
    els.dpr.textContent = `${app.viewW}×${app.viewH} @${app.dpr}x (${cw}×${ch})`;
    const b = mem.biomes || {};
    const biomeStr = [
      b.base?.count ? `基础${b.base.mb}M(${b.base.count})` : '',
      b.rainforest?.count ? `雨林${b.rainforest.mb}M(${b.rainforest.count})` : '',
      b.grassland?.count ? `草原${b.grassland.mb}M(${b.grassland.count})` : '',
    ].filter(Boolean).join(' + ') || '未烘焙';
    const heapStr = mem.jsUsedMB != null
      ? `JS堆: <b>${mem.jsUsedMB}MB</b> / ${mem.jsLimitMB}MB (峰值 ${peakJsHeapMB}MB · GC↓${gcDropCount})`
      : 'JS堆: 浏览器未开放 performance.memory';
    els.mem.innerHTML =
      `总Canvas显存: <b class="${mem.totalMB > 180 ? 'ipm-bad' : mem.totalMB > 120 ? 'ipm-warn' : 'ipm-ok'}">${mem.totalMB}MB</b> (峰值 ${peakAllCanvasMB}MB)<br/>` +
      `├ 地形块: ${mem.terrainMB}MB (${mem.visualChunks}/${mem.visualCap}块 + 领域${mem.domainChunks}) · 高度瓦片 ${mem.heightEstMB}MB<br/>` +
      `├ 图元库: <b>${mem.spriteMB}MB</b> (${mem.spriteCount}张: ${biomeStr}) · 主屏双画布 ${mem.screen.mb}MB<br/>` +
      `└ ${heapStr}`;

    // 卡顿黑匣子
    els.spikeCnt.textContent = `${spikes.length} 条记录`;
    if (spikes.length === 0) {
      els.spikes.innerHTML = '<span style="color:#8e7f68">暂无严重卡顿（持续后台监控中）</span>';
    } else {
      els.spikes.innerHTML = spikes.slice(0, 10).map((s) => {
        const cls = s.cpuMs >= 200 || s.rafMs >= 300 ? 'ipm-bad' : 'ipm-warn';
        const bakeHtml = s.bakeTag ? ` <span class="ipm-bad">[${s.bakeTag}]</span>` : '';
        return `<div class="ipm-spike-row">@${fmtTime(s.atSec)} <span class="${cls}">CPU ${s.cpuMs}ms / rAF ${s.rafMs}ms</span> · 主因:${s.domLabel}(${s.domMs}ms) · ${s.region}(${s.x},${s.y})${bakeHtml}</div>`;
      }).join('');
    }
  }

  function setMode(nextMode) {
    mode = nextMode;
    if (!hasDom) return;
    if (mode !== 'hidden') buildDom();
    if (pillEl) pillEl.classList.toggle('visible', mode === 'pill');
    if (panelEl) panelEl.classList.toggle('visible', mode === 'open');
    if (mode !== 'hidden') renderUi();
  }

  function reset() {
    ringIdx = 0;
    ringFilled = 0;
    sessionStartMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    totalFrames = 0;
    over16Count = 0;
    over33Count = 0;
    over100Count = 0;
    maxCpuMs = 0;
    maxRafMs = 0;
    peakAllCanvasMB = 0;
    peakTerrainMB = 0;
    peakSpriteMB = 0;
    peakJsHeapMB = 0;
    gcDropCount = 0;
    activePlaySec = 0;
    minuteBuckets.length = 0;
    spikes.length = 0;
    cachedMem = null;
  }

  function exportReport() {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const st = computeWindowStats();
    const mem = sampleMemory(true);
    const spriteBakeEvents = app.continent?.getMemoryStats?.()?.sprites?.bakeEvents || [];
    return {
      generatedAt: new Date().toISOString(),
      elapsedSec: Number(((now - sessionStartMs) * 0.001).toFixed(1)),
      activePlaySec: Number(activePlaySec.toFixed(1)),
      device: {
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
        cores: typeof navigator !== 'undefined' ? (navigator.hardwareConcurrency || null) : null,
        deviceMemoryGB: typeof navigator !== 'undefined' ? (navigator.deviceMemory || null) : null,
        viewport: { w: app.viewW, h: app.viewH, dpr: app.dpr },
        canvasPx: app.canvas ? { w: app.canvas.width, h: app.canvas.height } : null,
      },
      summary: {
        totalFrames,
        over16Count,
        over33Count,
        over100Count,
        maxCpuMs: Number(maxCpuMs.toFixed(1)),
        maxRafMs: Number(maxRafMs.toFixed(1)),
        windowFps: Number(st.fps.toFixed(1)),
        windowLow1Fps: Number(st.low1Fps.toFixed(1)),
        windowCpuAvgMs: Number(st.avgCpu.toFixed(2)),
        windowCpuP95Ms: Number(st.p95Cpu.toFixed(2)),
        windowRafAvgMs: Number(st.avgRaf.toFixed(2)),
        subsystemsAvgMs: {
          updateMs: Number(st.subs.updateMs.toFixed(2)),
          terrainBakeMs: Number(st.subs.terrainBakeMs.toFixed(2)),
          terrainDrawMs: Number(st.subs.terrainDrawMs.toFixed(2)),
          entitiesMs: Number(st.subs.entitiesMs.toFixed(2)),
          overlayMs: Number(st.subs.overlayMs.toFixed(2)),
        },
        thermalDrift: computeThermalDrift(),
      },
      memory: {
        current: mem,
        peakAllCanvasMB,
        peakTerrainMB,
        peakSpriteMB,
        peakJsHeapMB,
        gcDropCount,
      },
      minuteBuckets: minuteBuckets.map((b) => ({
        minute: b.minIdx,
        frames: b.frames,
        avgCpuMs: Number((b.cpuSum / Math.max(1, b.frames)).toFixed(2)),
        avgFps: Number((1000 / Math.max(1, b.rafSum / Math.max(1, b.frames))).toFixed(1)),
      })),
      spriteBakeEvents,
      spikes: spikes.slice(),
    };
  }

  function formatTextReport() {
    const r = exportReport();
    const s = r.summary;
    const m = r.memory.current;
    const lines = [
      `=== 《赤沙悬墨》真机性能诊断报告 (${r.generatedAt}) ===`,
      `设备视口: ${r.device.viewport.w}×${r.device.viewport.h} @ DPR=${r.device.viewport.dpr} (画布 ${r.device.canvasPx?.w}×${r.device.canvasPx?.h}) | 核心数: ${r.device.cores ?? '?'}`,
      `时长: ${fmtTime(r.elapsedSec)} (活跃 ${fmtTime(r.activePlaySec)}) | 总帧: ${s.totalFrames}`,
      `帧率: ${s.windowFps} FPS (1% Low: ${s.windowLow1Fps} FPS) | CPU Avg/P95: ${s.windowCpuAvgMs}/${s.windowCpuP95Ms}ms | Max: ${s.maxCpuMs}ms (rAF Max: ${s.maxRafMs}ms)`,
      `卡顿统计: >16.7ms=${s.over16Count} | >33.3ms=${s.over33Count} | >=100ms=${s.over100Count}`,
      `五段耗时: 物理${s.subsystemsAvgMs.updateMs}ms / 烘焙${s.subsystemsAvgMs.terrainBakeMs}ms / 地表${s.subsystemsAvgMs.terrainDrawMs}ms / 角色物件${s.subsystemsAvgMs.entitiesMs}ms / 后处理${s.subsystemsAvgMs.overlayMs}ms`,
      s.thermalDrift
        ? `热衰减(${s.thermalDrift.minutes}分): ${s.thermalDrift.cpuPct >= 0 ? '+' : ''}${s.thermalDrift.cpuPct}% (首分 ${s.thermalDrift.firstCpu}ms/${s.thermalDrift.firstFps}fps → 近分 ${s.thermalDrift.lastCpu}ms/${s.thermalDrift.lastFps}fps)`
        : '热衰减: 活跃时长不足 2 分钟',
      `显存占用: 总计 ${m.totalMB}MB (峰值 ${r.memory.peakAllCanvasMB}MB) = 地形 ${m.terrainMB}MB + 图元库 ${m.spriteMB}MB(${m.spriteCount}张) + 主屏双画布 ${m.screen.mb}MB`,
      m.jsUsedMB != null ? `JS堆内存: ${m.jsUsedMB}MB / ${m.jsLimitMB}MB (峰值 ${r.memory.peakJsHeapMB}MB, GC回落 ${r.memory.gcDropCount}次)` : 'JS堆内存: 不可用',
    ];
    if (r.spriteBakeEvents.length) {
      lines.push('图元整包烘焙记录:');
      for (const ev of r.spriteBakeEvents) {
        lines.push(`  - ${ev.name}: ${ev.ms}ms (+${ev.count}张 / ${ev.mb}MB)`);
      }
    }
    if (r.spikes.length) {
      lines.push(`严重卡顿记录 (最近 ${r.spikes.length} 条):`);
      for (const sp of r.spikes.slice(0, 12)) {
        lines.push(`  - @${fmtTime(sp.atSec)} CPU=${sp.cpuMs}ms rAF=${sp.rafMs}ms 主因=${sp.domLabel}(${sp.domMs}ms) 区域=${sp.region}(${sp.x},${sp.y})${sp.bakeTag ? ` [${sp.bakeTag}]` : ''}`);
      }
    }
    return lines.join('\n');
  }

  function downloadJsonReport() {
    if (!hasDom) return;
    try {
      const data = JSON.stringify(exportReport(), null, 2);
      const blob = new Blob([data], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      a.download = `ink-lab-perf-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      app.showSaveToast?.('性能 JSON 报告已导出', 2.0);
    } catch {
      copyTextFallback(formatTextReport()).then(() => {
        app.showSaveToast?.('当前环境限制下载，已改复制到剪贴板', 2.4);
      });
    }
  }

  // 绑定唤出入口：1) 左上角 #hero-hud 5 连点  2) PC F8  3) URL ?perf=1 / ?perf=pill
  if (hasDom) {
    const heroHud = document.getElementById('hero-hud');
    if (heroHud) {
      let tapCount = 0;
      let firstTapAt = 0;
      heroHud.style.pointerEvents = 'auto';
      heroHud.addEventListener('pointerdown', () => {
        const now = performance.now();
        if (now - firstTapAt > 2500) {
          tapCount = 0;
          firstTapAt = now;
        }
        tapCount += 1;
        if (tapCount >= 5) {
          tapCount = 0;
          firstTapAt = 0;
          const next = mode === 'hidden' ? 'open' : 'hidden';
          setMode(next);
          app.showSaveToast?.(next === 'open' ? '性能监测浮窗已开启' : '性能监测浮窗已关闭', 1.8);
        }
      }, { passive: true });
    }

    window.addEventListener('keydown', (e) => {
      if (e.key === 'F8') {
        e.preventDefault();
        setMode(mode === 'hidden' ? 'open' : 'hidden');
      }
    });

    try {
      const qs = new URLSearchParams(window.location.search || '');
      const perfParam = qs.get('perf');
      if (perfParam === '1' || perfParam === 'true' || perfParam === 'open') {
        setMode('open');
      } else if (perfParam === 'pill') {
        setMode('pill');
      }
    } catch {
      // ignore
    }
  }

  const api = {
    onAfterFrame,
    open: () => setMode('open'),
    pill: () => setMode('pill'),
    close: () => setMode('hidden'),
    toggle: () => setMode(mode === 'hidden' ? 'open' : 'hidden'),
    getMode: () => mode,
    reset,
    exportReport,
    formatTextReport,
    downloadJsonReport,
  };

  if (typeof window !== 'undefined') {
    window.__PERF_MONITOR__ = api;
  }
  return api;
}
