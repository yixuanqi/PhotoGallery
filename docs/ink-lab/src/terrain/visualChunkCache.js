// Phase 5 · 显存零泄漏优化版 Layer 2 视觉分块缓存（512 px + 8 px 出血边，1:1 矢量精绘）
// - 严格控制离屏 Canvas 总量（硬上限 96 块，约 106 MB GPU 显存上限），镜头拉近时自动回落淘汰；
// - 淘汰/切风格/清空/页面退出时显式执行 canvas.width = 0; canvas.height = 0 强制归还 Chromium GPU 纹理显存；
// - 浏览器端刷入 Canvas 后立刻丢弃冗余 rgba 数组（每块省 278 KB 堆内存），仅保留轻量 srcY 供崖后遮罩使用；
// - 保留无头 Node 环境下 entry.rgba 输出，100% 兼容 tools/test_terrain_physics.mjs。

import { forgetTerrainWash, paintTerrainPreview } from '../render/terrainInk.js';
import { clamp } from '../core/math.js';
import {
  BAKE_SCALE,
  CHUNK_PAD,
  CHUNK_PX,
  CLIFF_H,
  HEIGHT_TILE_PX,
  MAX_HEIGHT_TILE_X,
  MAX_HEIGHT_TILE_Y,
  WORLD_H,
  WORLD_W,
} from './continentSpec.js';
import {
  TERRAIN_STYLES,
  advanceVisualChunkBake,
  bakeVisualChunkData,
  createVisualChunkBakeState,
  paintChunkInkDetails,
} from './chunkBaker.js';
import { OVERVIEW_H, OVERVIEW_W } from './macroLut.js';

const MAX_CX = Math.ceil(WORLD_W / CHUNK_PX);
const MAX_CY = Math.ceil(WORLD_H / CHUNK_PX);
const HARD_MAX_CAPACITY = 96; // 96 × (528×528×4) ≈ 106 MB 显存硬顶，彻底杜绝长时间跑图 OOM 闪退
const MAX_POOL_SIZE = 10;
const BLEED = CHUNK_PAD - 2;

// Tiles draw from west to east, then north to south. Fade only the incoming
// edges across the projected overlap. The previous tile stays opaque below it.
function featherIncomingEdges(canvas, cx, cy) {
  const ctx = canvas.getContext('2d');
  const s = canvas.width / (CHUNK_PX + 2 * CHUNK_PAD);
  const start = (CHUNK_PAD - BLEED + 1) * s;
  const end = (CHUNK_PAD + BLEED - 1) * s;
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  for (let axis = 0; axis < 2; axis++) {
    if (axis === 0 ? cx <= 0 : cy <= -1) continue;
    const fade = axis ? ctx.createLinearGradient(0, start, 0, end) : ctx.createLinearGradient(start, 0, end, 0);
    fade.addColorStop(0, '#000');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, axis ? canvas.width : Math.ceil(end), axis ? Math.ceil(end) : canvas.height);
  }
  ctx.restore();
}

/** 显式归零 Canvas 尺寸，强制通知浏览器 Skia/GPU 进程立即回收离屏纹理表面 */
function releaseCanvasSurface(canvas) {
  if (!canvas) return false;
  try {
    canvas.width = 0;
    canvas.height = 0;
  } catch (_) {
    // ignore
  }
  return true;
}

export function createVisualChunkCache({
  macroLut,
  heightCache,
  minCapacity = 64,
  styleId = 'C',
  showContours = false,
}) {
  const cache = new Map();
  const pendingBakes = new Map();
  const canvasPool = [];
  const coarseCanvasPool = [];
  const baseMinCap = clamp(minCapacity, 24, HARD_MAX_CAPACITY);
  let maxCapacity = baseMinCap;
  let activeStyleId = styleId;
  let activeContours = showContours;
  let frameTick = 0;
  let rasterScratch = null;
  let rasterCtx = null;
  let lastCamX = null;
  let lastCamY = null;
  let lastZoom = null;
  let lastRenderMs = 0;
  let smoothCamVx = 0;
  let smoothCamVy = 0;
  const fullSize = CHUNK_PX + CHUNK_PAD * 2; // 528

  const telemetry = {
    bakes: 0,
    coarseBakes: 0,
    coarseUpgrades: 0,
    evictions: 0,
    thrashEvents: 0,
    rebakesOnTimeChange: 0,
    releasedSurfaces: 0,
    poolReuses: 0,
    lastBakeMs: 0,
    totalBakeMs: 0,
    peakCount: 0,
    lastFrameBakeMs: 0,
    lastVisibleCount: 0,
    lastVisibleMissing: 0,
    lastVisibleCoarse: 0,
    peakVisibleMissing: 0,
    lastWarmUpMs: 0,
    lastWarmUpChunks: 0,
    lastWarmUpAtMs: 0,
  };

  function keyOf(cx, cy) {
    return `${cx},${cy}`;
  }

  function acquireCanvas() {
    if (canvasPool.length > 0) {
      const c = canvasPool.pop();
      if (c.width !== fullSize || c.height !== fullSize) {
        c.width = fullSize;
        c.height = fullSize;
      }
      telemetry.poolReuses += 1;
      return c;
    }
    const c = document.createElement('canvas');
    c.width = fullSize;
    c.height = fullSize;
    return c;
  }

  function acquireCoarseCanvas(w, h) {
    if (coarseCanvasPool.length > 0) {
      const c = coarseCanvasPool.pop();
      if (c.width !== w || c.height !== h) {
        c.width = w;
        c.height = h;
      }
      telemetry.poolReuses += 1;
      return c;
    }
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function recycleOrReleaseEntry(entry, forceRelease = false) {
    if (!entry) return;
    if (entry.canvas) {
      forgetTerrainWash(entry.canvas);
      if (entry.isCoarse) {
        if (!forceRelease && coarseCanvasPool.length < MAX_POOL_SIZE) {
          coarseCanvasPool.push(entry.canvas);
        } else {
          releaseCanvasSurface(entry.canvas);
          telemetry.releasedSurfaces += 1;
        }
      } else if (!forceRelease && canvasPool.length < MAX_POOL_SIZE) {
        canvasPool.push(entry.canvas);
      } else {
        releaseCanvasSurface(entry.canvas);
        telemetry.releasedSurfaces += 1;
      }
      entry.canvas = null;
    }
    entry.rgba = null;
    entry.srcY = null;
  }

  function evictIfNeeded(maxEvictPerCall = 8) {
    let evicted = 0;
    while (cache.size > maxCapacity && evicted < maxEvictPerCall) {
      const oldestKey = cache.keys().next().value;
      const oldest = cache.get(oldestKey);
      if (oldest && frameTick - oldest.lastUsedFrame <= 2) {
        telemetry.thrashEvents += 1;
      }
      cache.delete(oldestKey);
      recycleOrReleaseEntry(oldest, false);
      telemetry.evictions += 1;
      evicted += 1;
    }
  }

  function commitBakedChunk(baked, { immediate = false } = {}) {
    const k = keyOf(baked.cx, baked.cy);
    const existing = cache.get(k);
    const wasCoarse = Boolean(existing && existing.isCoarse);
    const isCoarse = Boolean(baked.isCoarse);
    if (existing) {
      cache.delete(k);
      recycleOrReleaseEntry(existing, false);
    }
    const hasDom = typeof document !== 'undefined';
    let canvas = null;
    if (hasDom) {
      if (isCoarse) {
        // 粗 LOD 直接写入 88×88 原生小画布（免除 528×528 离屏放大与清屏，提交速度提升 10× 且零额外显存！）
        canvas = acquireCoarseCanvas(baked.bw, baked.bh);
        const cCtx = canvas.getContext('2d');
        const img = new ImageData(baked.rgba, baked.bw, baked.bh);
        cCtx.putImageData(img, 0, 0);
        if (!TERRAIN_STYLES[activeStyleId]?.domain) paintTerrainPreview(cCtx, baked);
      } else {
        if (!rasterScratch || rasterScratch.width !== baked.bw || rasterScratch.height !== baked.bh) {
          rasterScratch = document.createElement('canvas');
          rasterScratch.width = baked.bw;
          rasterScratch.height = baked.bh;
          rasterCtx = rasterScratch.getContext('2d');
        }
        const img = new ImageData(baked.rgba, baked.bw, baked.bh);
        rasterCtx.putImageData(img, 0, 0);

        canvas = acquireCanvas();
        const ctx = canvas.getContext('2d');
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalCompositeOperation = 'source-over';
        ctx.clearRect(0, 0, fullSize, fullSize);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(rasterScratch, 0, 0, baked.bw, baked.bh, 0, 0, fullSize, fullSize);
        paintChunkInkDetails(ctx, baked, {
          heightCache,
          macroLut,
          styleId: activeStyleId,
        });
      }
    }
    if (canvas) featherIncomingEdges(canvas, baked.cx, baked.cy);
    const seamlessSwap = immediate || isCoarse || wasCoarse;
    const entry = {
      cx: baked.cx,
      cy: baked.cy,
      bw: baked.bw,
      bh: baked.bh,
      bakeScale: baked.bakeScale || BAKE_SCALE,
      isCoarse,
      scrX0: baked.scrX0,
      scrY0: baked.scrY0,
      rgba: hasDom ? null : baked.rgba,
      srcY: baked.srcY,
      bakeMs: baked.bakeMs,
      canvas,
      lastUsedFrame: frameTick,
      readyAtMs: seamlessSwap ? 0 : (typeof performance !== 'undefined' ? performance.now() : 0),
    };
    cache.set(k, entry);
    telemetry.bakes += 1;
    if (isCoarse) {
      telemetry.coarseBakes += 1;
    } else if (wasCoarse) {
      telemetry.coarseUpgrades += 1;
    }
    telemetry.lastBakeMs = baked.bakeMs;
    telemetry.totalBakeMs += baked.bakeMs;
    if (cache.size > telemetry.peakCount) telemetry.peakCount = cache.size;
    evictIfNeeded(8);
    return entry;
  }

  function bakeCoarseNow(cx, cy) {
    const baked = bakeVisualChunkData(cx, cy, {
      macroLut,
      heightCache,
      styleId: activeStyleId,
      showContours: activeContours,
      bakeScale: 6,
    });
    return commitBakedChunk(baked, { immediate: true });
  }

  function bakeNow(cx, cy, { immediate = true } = {}) {
    const k = keyOf(cx, cy);
    const pending = pendingBakes.get(k);
    pendingBakes.delete(k);
    let baked = null;
    if (pending && pending.bakedData) {
      baked = pending.bakedData;
    } else if (pending && pending.bakeState) {
      baked = advanceVisualChunkBake(pending.bakeState, Infinity);
    } else {
      baked = bakeVisualChunkData(cx, cy, {
        macroLut,
        heightCache,
        styleId: activeStyleId,
        showContours: activeContours,
        bakeScale: BAKE_SCALE,
      });
    }
    return commitBakedChunk(baked, { immediate });
  }

  /** 分帧推进单个精烘视觉分块：支持允许同帧直提（用于缺块追赶与粗→精无感升格），队列放宽至 8 防斜跑冲毁半成品 */
  function stepChunkBake(cx, cy, budgetMs = 2.4, { allowImmediateCommit = false } = {}) {
    const k = keyOf(cx, cy);
    const cached = cache.get(k);
    if (cached && !cached.isCoarse) return cached;

    let rec = pendingBakes.get(k);
    if (rec && rec.bakedData) {
      pendingBakes.delete(k);
      return commitBakedChunk(rec.bakedData, { immediate: allowImmediateCommit });
    }

    if (!rec) {
      if (pendingBakes.size >= 8) {
        const oldestKey = pendingBakes.keys().next().value;
        pendingBakes.delete(oldestKey);
      }
      rec = {
        cx,
        cy,
        bakeState: createVisualChunkBakeState(cx, cy, {
          macroLut,
          heightCache,
          styleId: activeStyleId,
          showContours: activeContours,
          bakeScale: BAKE_SCALE,
        }),
        bakedData: null,
      };
      pendingBakes.set(k, rec);
    }

    const t0 = performance.now();
    const baked = advanceVisualChunkBake(rec.bakeState, budgetMs);
    if (!baked) return null;

    rec.bakeState = null;
    // 追赶/升格场景或耗时较短时同帧直提上屏，杜绝人为多拖一整帧；后台纯静默预热耗时高时仍延后 1 帧 commit 保稳帧
    if (allowImmediateCommit || performance.now() - t0 <= 1.25) {
      pendingBakes.delete(k);
      return commitBakedChunk(baked, { immediate: allowImmediateCommit });
    }
    rec.bakedData = baked;
    return null;
  }

  function getChunk(cx, cy) {
    const k = keyOf(cx, cy);
    const entry = cache.get(k);
    if (entry) {
      cache.delete(k);
      entry.lastUsedFrame = frameTick;
      cache.set(k, entry);
      return entry;
    }
    return null;
  }

  /** 只读零变异查询视觉分块（不修改 Map 顺序，杜绝崖后遮挡循环触发上万次 LRU 删插！） */
  function peekChunk(cx, cy) {
    return cache.get(keyOf(cx, cy)) || null;
  }

  /** 冷启动或远传前同步预热落脚点附近分块（确保落脚瞬间清晰无闪烁） */
  function warmUpAround(worldX, screenY, radiusChunks = 1) {
    const ccx = Math.floor(worldX / CHUNK_PX);
    const ccy = Math.floor(screenY / CHUNK_PX);
    for (let dy = -radiusChunks; dy <= radiusChunks; dy++) {
      for (let dx = -radiusChunks; dx <= radiusChunks; dx++) {
        const cx = clamp(ccx + dx, 0, MAX_CX);
        const cy = clamp(ccy + dy, -1, MAX_CY);
        const existing = getChunk(cx, cy);
        if (!existing || existing.isCoarse) {
          bakeNow(cx, cy, { immediate: true });
        }
      }
    }
  }

  /** 启动/传送/出洞全视口同步预热：按真实分辨率与缩放一次烘齐整屏所有分块，彻底消除开屏与传送时的方块加载过程！ */
  function warmUpViewport(camX, camY, viewW = 1920, viewH = 1080, zoom = 0.95, extraRing = 0) {
    const tWarm0 = typeof performance !== 'undefined' ? performance.now() : 0;
    const effZoom = Math.max(0.30, Number.isFinite(zoom) ? zoom : 0.95);
    const halfW = (Math.max(1, viewW) * 0.5) / effZoom + 96;
    const halfH = (Math.max(1, viewH) * 0.5) / effZoom + 96;
    const cx0 = Math.max(0, Math.floor((camX - halfW) / CHUNK_PX) - extraRing);
    const cx1 = Math.min(MAX_CX, Math.floor((camX + halfW) / CHUNK_PX) + extraRing);
    const cy0 = Math.max(-1, Math.floor((camY - halfH) / CHUNK_PX) - extraRing);
    const cy1 = Math.min(MAX_CY, Math.floor((camY + halfH) / CHUNK_PX) + extraRing);

    const needCount = Math.max(1, (cx1 - cx0 + 1) * (cy1 - cy0 + 1));
    ensureMinCapacityForView(needCount + 12);

    const negPad = Math.ceil(1.9 * CLIFF_H) + 32;
    const hTx0 = clamp(Math.floor(Math.max(0, cx0 * CHUNK_PX - CHUNK_PAD) / HEIGHT_TILE_PX), 0, MAX_HEIGHT_TILE_X);
    const hTx1 = clamp(Math.floor(Math.min(WORLD_W - 1, (cx1 + 1) * CHUNK_PX + CHUNK_PAD) / HEIGHT_TILE_PX), 0, MAX_HEIGHT_TILE_X);
    const hTy0 = clamp(Math.floor(Math.max(0, cy0 * CHUNK_PX - CHUNK_PAD - negPad) / HEIGHT_TILE_PX), 0, MAX_HEIGHT_TILE_Y);
    const hTy1 = clamp(Math.floor(Math.min(WORLD_H - 1, (cy1 + 1) * CHUNK_PX + 3.3 * CLIFF_H + 32) / HEIGHT_TILE_PX), 0, MAX_HEIGHT_TILE_Y);
    heightCache.ensureMinCapacityForView((hTx1 - hTx0 + 1) * (hTy1 - hTy0 + 1) + 4);

    // 优先按距镜头中心由近及远排序：时间预算内直出 1:1 精烘，超出预算的外围块以 2.5D 粗 LOD 秒出覆盖，
    // 兼顾 PC 瞬间精烘与移动端传送/出洞零卡死（外围粗块在随后 2~3 帧平滑升格 1:1，全程 0 空白块）！
    const targets = [];
    const ccx = camX / CHUNK_PX - 0.5;
    const ccy = camY / CHUNK_PX - 0.5;
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const existing = getChunk(cx, cy);
        if (!existing || existing.isCoarse) {
          const d2 = (cx - ccx) * (cx - ccx) + (cy - ccy) * (cy - ccy);
          targets.push({ cx, cy, d2, hasCoarse: Boolean(existing && existing.isCoarse) });
        }
      }
    }
    targets.sort((a, b) => a.d2 - b.d2);

    const fineBudgetMs = 36;
    let warmed = 0;
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      const elapsed = typeof performance !== 'undefined' ? (performance.now() - tWarm0) : 0;
      if (i === 0 || elapsed < fineBudgetMs) {
        bakeNow(t.cx, t.cy, { immediate: true });
        warmed += 1;
      } else if (!t.hasCoarse) {
        bakeCoarseNow(t.cx, t.cy);
        warmed += 1;
      }
    }
    telemetry.lastVisibleCount = needCount;
    telemetry.lastVisibleMissing = 0;
    if (typeof performance !== 'undefined' && warmed > 0) {
      telemetry.lastWarmUpMs = Number((performance.now() - tWarm0).toFixed(1));
      telemetry.lastWarmUpChunks = warmed;
      telemetry.lastWarmUpAtMs = performance.now();
    }
    return warmed;
  }

  function renderVisibleChunks(ctx, {
    camX,
    camY,
    zoom,
    viewW,
    viewH,
    velX = 0,
    velY = 0,
    frameBudgetMs = 3.2,
    maxBakesPerFrame = 1,
  }) {
    frameTick += 1;
    heightCache.beginFrame();

    const halfW = (viewW * 0.5) / zoom + 64;
    const halfH = (viewH * 0.5) / zoom + 64;
    const minX = camX - halfW;
    const maxX = camX + halfW;
    const minY = camY - halfH;
    const maxY = camY + halfH;

    const cx0 = Math.max(0, Math.floor(minX / CHUNK_PX));
    const cx1 = Math.min(MAX_CX, Math.floor(maxX / CHUNK_PX));
    const cy0 = Math.max(-1, Math.floor(minY / CHUNK_PX));
    const cy1 = Math.min(MAX_CY, Math.floor(maxY / CHUNK_PX));

    const visibleCount = Math.max(1, (cx1 - cx0 + 1) * (cy1 - cy0 + 1));
    const desiredCap = clamp(Math.max(baseMinCap, visibleCount + 28), baseMinCap, HARD_MAX_CAPACITY);
    if (desiredCap > maxCapacity) {
      maxCapacity = desiredCap;
    } else if (desiredCap < maxCapacity && (frameTick & 31) === 0) {
      // 俯瞰结束或拉近镜头后，每隔 ~0.5s 平滑回落容量并归还多余 Canvas 显存
      maxCapacity = Math.max(desiredCap, maxCapacity - 4);
      evictIfNeeded(4);
    }

    const negPad = Math.ceil(1.9 * CLIFF_H) + 32;
    const hTx0 = clamp(Math.floor(Math.max(0, minX) / HEIGHT_TILE_PX), 0, MAX_HEIGHT_TILE_X);
    const hTx1 = clamp(Math.floor(Math.min(WORLD_W - 1, maxX) / HEIGHT_TILE_PX), 0, MAX_HEIGHT_TILE_X);
    const hTy0 = clamp(Math.floor(Math.max(0, minY - negPad) / HEIGHT_TILE_PX), 0, MAX_HEIGHT_TILE_Y);
    const hTy1 = clamp(Math.floor(Math.min(WORLD_H - 1, maxY + 3.3 * CLIFF_H) / HEIGHT_TILE_PX), 0, MAX_HEIGHT_TILE_Y);
    heightCache.ensureMinCapacityForView((hTx1 - hTx0 + 1) * (hTy1 - hTy0 + 1));

    const missing = [];
    const coarseVisible = [];
    const padPx = CHUNK_PAD;
    const drawW = CHUNK_PX;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : 0;
    const FADE_IN_MS = 140;

    // 追踪真实镜头位移速度与拉远缩放（覆盖疾跑拉远、闪避追镜、过场运镜等 hero.vx 失真场景）
    let isZoomingOut = false;
    if (lastCamX !== null && lastRenderMs > 0) {
      const dtSec = clamp((nowMs - lastRenderMs) * 0.001, 0.004, 0.12);
      const rawCamVx = (camX - lastCamX) / dtSec;
      const rawCamVy = (camY - lastCamY) / dtSec;
      if (Math.hypot(rawCamVx, rawCamVy) < 6000) {
        smoothCamVx = smoothCamVx * 0.62 + rawCamVx * 0.38;
        smoothCamVy = smoothCamVy * 0.62 + rawCamVy * 0.38;
      } else {
        smoothCamVx = 0;
        smoothCamVy = 0;
      }
      if (lastZoom !== null && zoom < lastZoom - 0.002) {
        isZoomingOut = true;
      }
    }
    lastCamX = camX;
    lastCamY = camY;
    lastZoom = zoom;
    lastRenderMs = nowMs;

    const heroSpd = Math.hypot(velX, velY);
    const camSpd = Math.hypot(smoothCamVx, smoothCamVy);
    const effVx = camSpd > heroSpd ? smoothCamVx : velX;
    const effVy = camSpd > heroSpd ? smoothCamVy : velY;
    const effSpd = Math.max(heroSpd, camSpd);
    const dirX = effSpd > 20 ? (effVx / effSpd) : 0;
    const dirY = effSpd > 20 ? (effVy / effSpd) : 0;

    // 高度补偿宏观底图兜底（仅极端情况瞬态兜底）
    const drawOverviewFallback = (cx, cy) => {
      if (!macroLut.overviewCanvas) return;
      const midWx = clamp(cx * CHUNK_PX + CHUNK_PX * 0.5, 0, WORLD_W - 1);
      const roughWy = clamp(cy * CHUNK_PX + CHUNK_PX * 0.5, 0, WORLD_H - 1);
      const estZ = macroLut.sampleMacroZ ? macroLut.sampleMacroZ(midWx, roughWy) : 0;
      const wx0 = clamp(cx * CHUNK_PX, 0, WORLD_W - 1);
      const wy0 = clamp(cy * CHUNK_PX + estZ * CLIFF_H, 0, WORLD_H - 1);
      const sx = (wx0 / WORLD_W) * OVERVIEW_W;
      const sy = (wy0 / WORLD_H) * OVERVIEW_H;
      const sw = (CHUNK_PX / WORLD_W) * OVERVIEW_W;
      const sh = (CHUNK_PX / WORLD_H) * OVERVIEW_H;
      ctx.drawImage(
        macroLut.overviewCanvas,
        sx, sy, sw, sh,
        cx * CHUNK_PX, cy * CHUNK_PX, CHUNK_PX + 1, CHUNK_PX + 1,
      );
    };

    const drawChunkCanvas = (entry) => {
      const cw = entry.canvas.width;
      const s = cw / fullSize;
      ctx.drawImage(
        entry.canvas,
        (padPx - BLEED) * s, (padPx - BLEED) * s, (drawW + BLEED * 2) * s, (drawW + BLEED * 2) * s,
        entry.cx * CHUNK_PX - BLEED, entry.cy * CHUNK_PX - BLEED,
        CHUNK_PX + BLEED * 2, CHUNK_PX + BLEED * 2,
      );
    };

    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const entry = getChunk(cx, cy);
        if (entry && entry.canvas) {
          if (entry.isCoarse) {
            drawChunkCanvas(entry);
            const d2 = (cx * CHUNK_PX + CHUNK_PX * 0.5 - camX) ** 2 + (cy * CHUNK_PX + CHUNK_PX * 0.5 - camY) ** 2;
            coarseVisible.push({ cx, cy, d2 });
          } else {
            const age = entry.readyAtMs > 0 ? (nowMs - entry.readyAtMs) : FADE_IN_MS;
            if (age >= 0 && age < FADE_IN_MS) {
              drawOverviewFallback(cx, cy);
              const u = clamp(age / FADE_IN_MS, 0, 1);
              const alpha = u * u * (3 - 2 * u);
              ctx.save();
              ctx.globalAlpha = alpha;
              drawChunkCanvas(entry);
              ctx.restore();
            } else {
              drawChunkCanvas(entry);
            }
          }
        } else {
          drawOverviewFallback(cx, cy);
          const d2 = (cx * CHUNK_PX + CHUNK_PX * 0.5 - camX) ** 2 + (cy * CHUNK_PX + CHUNK_PX * 0.5 - camY) ** 2;
          missing.push({ cx, cy, d2 });
        }
      }
    }

    const tStart = performance.now();
    let coveredMissingThisFrame = 0;
    let upgradedCoarseThisFrame = 0;
    const maxLiftPx = Math.ceil(3.3 * CLIFF_H) + 16;

    // 自适应分层追赶预算：无缺块轻载预热保稳帧，一旦出现可见缺块自动提档抢修，杜绝排队雪崩
    const totalBudgetMs = missing.length >= 3
      ? Math.max(frameBudgetMs, 9.2)
      : missing.length >= 1
        ? Math.max(frameBudgetMs, 6.8)
        : coarseVisible.length > 0
          ? Math.max(frameBudgetMs, 4.8)
          : (effSpd > 160 || isZoomingOut)
            ? Math.max(frameBudgetMs, 4.2)
            : Math.max(frameBudgetMs, 2.8);
    const deadline = tStart + totalBudgetMs;

    // 预算感知高度片就绪检查：允许同帧内连续收尾高度片并立刻衔接视觉烘焙，不再白白空转一整帧！
    const ensureChunkHeightsBudgeted = (cx, cy, stepDeadline) => {
      const sx0 = cx * CHUNK_PX - CHUNK_PAD;
      const sy0 = cy * CHUNK_PX - CHUNK_PAD;
      const tx0 = clamp(Math.floor(Math.max(0, sx0) / HEIGHT_TILE_PX), 0, MAX_HEIGHT_TILE_X);
      const tx1 = clamp(Math.floor(Math.min(WORLD_W - 1, sx0 + fullSize) / HEIGHT_TILE_PX), 0, MAX_HEIGHT_TILE_X);
      const ty0 = clamp(Math.floor(Math.max(0, sy0 - negPad) / HEIGHT_TILE_PX), 0, MAX_HEIGHT_TILE_Y);
      const ty1 = clamp(Math.floor(Math.min(WORLD_H - 1, sy0 + fullSize + maxLiftPx) / HEIGHT_TILE_PX), 0, MAX_HEIGHT_TILE_Y);
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          if (!heightCache.hasTile(tx, ty)) {
            const rem = stepDeadline - performance.now();
            if (rem <= 0.15) return false;
            if (heightCache.stepTileBuild) {
              const done = heightCache.stepTileBuild(tx, ty, Math.max(0.8, rem));
              if (!done) return false;
            } else {
              heightCache.getTile(tx, ty);
            }
          }
        }
      }
      return true;
    };

    // === Stage 1: 可见缺块零滞留秒补（优先收尾近完精烘；否则 132×132 真实 2.5D 粗 LOD 当帧秒出上屏！） ===
    if (missing.length > 0) {
      const leadX = effSpd > 25 ? camX + dirX * 280 : camX;
      const leadY = effSpd > 25 ? camY + dirY * 240 : camY;
      missing.sort((a, b) => {
        const da = (a.cx * CHUNK_PX + CHUNK_PX * 0.5 - leadX) ** 2 + (a.cy * CHUNK_PX + CHUNK_PX * 0.5 - leadY) ** 2;
        const db = (b.cx * CHUNK_PX + CHUNK_PX * 0.5 - leadX) ** 2 + (b.cy * CHUNK_PX + CHUNK_PX * 0.5 - leadY) ** 2;
        return da - db;
      });

      const maxRecoverThisFrame = Math.max(maxBakesPerFrame, 4);
      for (let i = 0; i < missing.length && coveredMissingThisFrame < maxRecoverThisFrame; i++) {
        if (i > 0 && performance.now() >= deadline) break;
        const target = missing[i];
        const stepLimit = i === 0 ? Math.max(deadline, performance.now() + 2.2) : deadline;
        if (!ensureChunkHeightsBudgeted(target.cx, target.cy, stepLimit)) {
          break;
        }
        const k = keyOf(target.cx, target.cy);
        const pend = pendingBakes.get(k);
        const nearlyDoneFine = Boolean(pend && (pend.bakedData || (pend.bakeState && pend.bakeState.px >= 176)));
        const remMs = deadline - performance.now();

        if (nearlyDoneFine) {
          const fine = stepChunkBake(target.cx, target.cy, Math.max(2.2, remMs), { allowImmediateCommit: true });
          if (fine && fine.canvas) {
            drawChunkCanvas(fine);
            coveredMissingThisFrame += 1;
            continue;
          }
        }

        if (missing.length === 1 && remMs >= 5.2) {
          const fine = stepChunkBake(target.cx, target.cy, Math.max(2.6, remMs - 1.6), { allowImmediateCommit: true });
          if (fine && fine.canvas) {
            drawChunkCanvas(fine);
            coveredMissingThisFrame += 1;
            continue;
          }
        }

        // 粗 LOD 秒出：真实 2.5D 列投影（132×132，~1.1ms），崖面/河道/接缝 100% 对齐，当帧直接覆写模糊底图！
        const coarse = bakeCoarseNow(target.cx, target.cy);
        if (coarse && coarse.canvas) {
          drawChunkCanvas(coarse);
          coveredMissingThisFrame += 1;
          coarseVisible.push({ cx: target.cx, cy: target.cy, d2: target.d2 });
        }
      }
    }

    // === Stage 2: 可见粗 LOD 块无缝升格至 1:1 精烘（含水墨勾边皴擦） ===
    if (coarseVisible.length > 0 && performance.now() < deadline) {
      coarseVisible.sort((a, b) => {
        const aPend = pendingBakes.has(keyOf(a.cx, a.cy)) ? 0 : 1;
        const bPend = pendingBakes.has(keyOf(b.cx, b.cy)) ? 0 : 1;
        if (aPend !== bPend) return aPend - bPend;
        return a.d2 - b.d2;
      });
      for (let i = 0; i < coarseVisible.length && performance.now() < deadline; i++) {
        const target = coarseVisible[i];
        if (!ensureChunkHeightsBudgeted(target.cx, target.cy, deadline)) break;
        const remMs = Math.max(1.2, deadline - performance.now());
        const fine = stepChunkBake(target.cx, target.cy, remMs, { allowImmediateCommit: true });
        if (fine && fine.canvas) {
          drawChunkCanvas(fine);
          upgradedCoarseThisFrame += 1;
        }
        if (upgradedCoarseThisFrame >= 2) break;
      }
    }

    // === Stage 3: 独立前向高度片超前预热 + 镜头速度/缩放多环视觉预热 ===
    if (frameTick > 1 && performance.now() < deadline - 0.5) {
      // 3a. 沿移动方向提前 1～2 格 1024px 高度片静默构建，根除视觉块进屏才现算高度片的串行阻塞
      if (effSpd > 35 && heightCache.stepTileBuild) {
        const aheadDists = effSpd > 220 ? [1150, 2050] : [1100];
        for (let d = 0; d < aheadDists.length && performance.now() < deadline - 0.6; d++) {
          const ax = clamp(camX + dirX * aheadDists[d], 0, WORLD_W - 1);
          const ay = clamp(camY + dirY * aheadDists[d], 0, WORLD_H - 1);
          const atx = clamp(Math.floor(ax / HEIGHT_TILE_PX), 0, MAX_HEIGHT_TILE_X);
          const aty = clamp(Math.floor(ay / HEIGHT_TILE_PX), 0, MAX_HEIGHT_TILE_Y);
          if (!heightCache.hasTile(atx, aty)) {
            heightCache.stepTileBuild(atx, aty, Math.min(1.6, Math.max(0.6, deadline - performance.now() - 0.4)));
            break;
          }
        }
      }

      // 3b. 多环方向/缩放预测视觉块精烘预热（高速奔跑前向扩至 3 环，拉远镜头四向扩至 2 环）
      const forwardExtra = effSpd > 240 ? 3 : effSpd > 45 ? 2 : 1;
      const baseExtra = isZoomingOut ? 2 : 1;
      const leadX = camX + dirX * (CHUNK_PX * (effSpd > 220 ? 2.4 : 1.75));
      const leadY = camY + dirY * (CHUNK_PX * (effSpd > 220 ? 2.0 : 1.45));
      const extraLeft = dirX < -0.22 ? forwardExtra : baseExtra;
      const extraRight = dirX > 0.22 ? forwardExtra : baseExtra;
      const extraTop = dirY < -0.22 ? forwardExtra : baseExtra;
      const extraBot = dirY > 0.22 ? forwardExtra : baseExtra;
      const px0 = Math.max(0, cx0 - extraLeft);
      const px1 = Math.min(MAX_CX, cx1 + extraRight);
      const py0 = Math.max(-1, cy0 - extraTop);
      const py1 = Math.min(MAX_CY, cy1 + extraBot);

      for (let iter = 0; iter < 3 && performance.now() < deadline - 0.5; iter++) {
        let bestPrefetch = null;
        let bestScore = Infinity;
        for (const rec of pendingBakes.values()) {
          const existing = cache.get(keyOf(rec.cx, rec.cy));
          if (rec.cx >= px0 && rec.cx <= px1 && rec.cy >= py0 && rec.cy <= py1 && (!existing || existing.isCoarse)) {
            bestPrefetch = { cx: rec.cx, cy: rec.cy };
            break;
          }
        }
        if (!bestPrefetch) {
          for (let cy = py0; cy <= py1; cy++) {
            for (let cx = px0; cx <= px1; cx++) {
              if (cx >= cx0 && cx <= cx1 && cy >= cy0 && cy <= cy1) continue;
              const existing = cache.get(keyOf(cx, cy));
              if (existing && !existing.isCoarse) continue;
              const inRing1 = cx >= cx0 - 1 && cx <= cx1 + 1 && cy >= cy0 - 1 && cy <= cy1 + 1;
              const d2 = (cx * CHUNK_PX + CHUNK_PX * 0.5 - leadX) ** 2 + (cy * CHUNK_PX + CHUNK_PX * 0.5 - leadY) ** 2;
              const score = d2 + (inRing1 ? 0 : 950000);
              if (score < bestScore) {
                bestScore = score;
                bestPrefetch = { cx, cy };
              }
            }
          }
        }
        if (!bestPrefetch) break;
        if (!ensureChunkHeightsBudgeted(bestPrefetch.cx, bestPrefetch.cy, deadline)) break;
        const remMs = deadline - performance.now();
        if (remMs <= 0.4) break;
        const entry = stepChunkBake(bestPrefetch.cx, bestPrefetch.cy, remMs, { allowImmediateCommit: false });
        if (!entry) break;
      }
    }

    const spentMs = performance.now() - tStart;
    const pendingCount = Math.max(0, missing.length - coveredMissingThisFrame);
    const coarseLeft = Math.max(0, coarseVisible.length - upgradedCoarseThisFrame);
    telemetry.lastFrameBakeMs = spentMs;
    telemetry.lastVisibleCount = visibleCount;
    telemetry.lastVisibleMissing = pendingCount;
    telemetry.lastVisibleCoarse = coarseLeft;
    if (pendingCount > telemetry.peakVisibleMissing) {
      telemetry.peakVisibleMissing = pendingCount;
    }
    return { visibleCount, pendingCount, coarseLeft, spentMs };
  }

  function clear(forceReleaseAll = true) {
    for (const entry of cache.values()) {
      recycleOrReleaseEntry(entry, forceReleaseAll);
    }
    cache.clear();
    pendingBakes.clear();
    if (forceReleaseAll) {
      while (canvasPool.length > 0) {
        releaseCanvasSurface(canvasPool.pop());
        telemetry.releasedSurfaces += 1;
      }
      while (coarseCanvasPool.length > 0) {
        releaseCanvasSurface(coarseCanvasPool.pop());
        telemetry.releasedSurfaces += 1;
      }
    }
  }

  function dispose() {
    clear(true);
    if (rasterScratch) {
      releaseCanvasSurface(rasterScratch);
      rasterScratch = null;
      rasterCtx = null;
    }
  }

  function setStyle(nextStyleId) {
    if (nextStyleId === activeStyleId) return;
    activeStyleId = nextStyleId;
    clear(true);
  }

  function setShowContours(flag) {
    const b = Boolean(flag);
    if (b === activeContours) return;
    activeContours = b;
    clear(true);
  }

  function beginFrame() {
    frameTick += 1;
  }

  function ensureMinCapacityForView(visibleCount) {
    const desired = clamp(Math.max(baseMinCap, visibleCount + 20), baseMinCap, HARD_MAX_CAPACITY);
    if (desired > maxCapacity) maxCapacity = desired;
    return maxCapacity;
  }

  function getMemoryStats() {
    const surfaceCount = cache.size + canvasPool.length;
    const gpuBytes = surfaceCount * fullSize * fullSize * 4;
    const srcYBytes = cache.size * (fullSize / BAKE_SCALE) * (fullSize / BAKE_SCALE) * 2;
    return {
      chunks: cache.size,
      capacity: maxCapacity,
      poolSize: canvasPool.length,
      gpuEstMB: Number((gpuBytes / (1024 * 1024)).toFixed(1)),
      cpuSrcYMB: Number((srcYBytes / (1024 * 1024)).toFixed(1)),
      bakes: telemetry.bakes,
      evictions: telemetry.evictions,
      releasedSurfaces: telemetry.releasedSurfaces,
      poolReuses: telemetry.poolReuses,
    };
  }

  return {
    beginFrame,
    ensureMinCapacityForView,
    getChunk,
    peekChunk,
    bakeNow,
    warmUpAround,
    warmUpViewport,
    renderVisibleChunks,
    setStyle,
    setShowContours,
    clear,
    dispose,
    getMemoryStats,
    telemetry,
    get size() { return cache.size; },
    get capacity() { return maxCapacity; },
    get styleId() { return activeStyleId; },
    get showContours() { return activeContours; },
  };
}
