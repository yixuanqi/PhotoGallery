// Phase 5 · 显存零泄漏优化版 Layer 2 视觉分块缓存（512 px + 8 px 出血边，1:1 矢量精绘）
// - 严格控制离屏 Canvas 总量（硬上限 96 块，约 106 MB GPU 显存上限），镜头拉近时自动回落淘汰；
// - 淘汰/切风格/清空/页面退出时显式执行 canvas.width = 0; canvas.height = 0 强制归还 Chromium GPU 纹理显存；
// - 浏览器端刷入 Canvas 后立刻丢弃冗余 rgba 数组（每块省 278 KB 堆内存），仅保留轻量 srcY 供崖后遮罩使用；
// - 保留无头 Node 环境下 entry.rgba 输出，100% 兼容 tools/test_terrain_physics.mjs。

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
  const baseMinCap = clamp(minCapacity, 24, HARD_MAX_CAPACITY);
  let maxCapacity = baseMinCap;
  let activeStyleId = styleId;
  let activeContours = showContours;
  let frameTick = 0;
  let rasterScratch = null;
  let rasterCtx = null;
  const fullSize = CHUNK_PX + CHUNK_PAD * 2; // 528

  const telemetry = {
    bakes: 0,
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

  function recycleOrReleaseEntry(entry, forceRelease = false) {
    if (!entry) return;
    if (entry.canvas) {
      if (!forceRelease && canvasPool.length < MAX_POOL_SIZE) {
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
    if (existing) {
      cache.delete(k);
      recycleOrReleaseEntry(existing, false);
    }
    const hasDom = typeof document !== 'undefined';
    let canvas = null;
    if (hasDom) {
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
    const entry = {
      cx: baked.cx,
      cy: baked.cy,
      bw: baked.bw,
      bh: baked.bh,
      scrX0: baked.scrX0,
      scrY0: baked.scrY0,
      rgba: hasDom ? null : baked.rgba,
      srcY: baked.srcY,
      bakeMs: baked.bakeMs,
      canvas,
      lastUsedFrame: frameTick,
      readyAtMs: immediate ? 0 : (typeof performance !== 'undefined' ? performance.now() : 0),
    };
    cache.set(k, entry);
    telemetry.bakes += 1;
    telemetry.lastBakeMs = baked.bakeMs;
    telemetry.totalBakeMs += baked.bakeMs;
    if (cache.size > telemetry.peakCount) telemetry.peakCount = cache.size;
    evictIfNeeded(8);
    return entry;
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
      });
    }
    return commitBakedChunk(baked, { immediate });
  }

  /** 分帧推进单个视觉分块：列扫描严格限制在 budgetMs 内，完成后独立一帧提交画布与矢量描边，彻底消灭 20ms+ 尖峰！ */
  function stepChunkBake(cx, cy, budgetMs = 2.4) {
    const k = keyOf(cx, cy);
    const cached = cache.get(k);
    if (cached) return cached;

    let rec = pendingBakes.get(k);
    if (rec && rec.bakedData) {
      pendingBakes.delete(k);
      return commitBakedChunk(rec.bakedData);
    }

    if (!rec) {
      if (pendingBakes.size >= 4) {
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
        }),
        bakedData: null,
      };
      pendingBakes.set(k, rec);
    }

    const t0 = performance.now();
    const baked = advanceVisualChunkBake(rec.bakeState, budgetMs);
    if (!baked) return null;

    rec.bakeState = null;
    // 若剩余列极少耗时 <= 0.65ms，同帧直接提交；否则延至下一帧独立执行 putImageData + 描边，杜绝单帧叠加！
    if (performance.now() - t0 <= 0.65) {
      pendingBakes.delete(k);
      return commitBakedChunk(baked);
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
        if (!getChunk(cx, cy)) {
          bakeNow(cx, cy, { immediate: true });
        }
      }
    }
  }

  /** 启动/传送/出洞全视口同步预热：按真实分辨率与缩放一次烘齐整屏所有分块，彻底消除开屏与传送时的方块加载过程！ */
  function warmUpViewport(camX, camY, viewW = 1920, viewH = 1080, zoom = 0.95, extraRing = 0) {
    const effZoom = Math.max(0.55, Number.isFinite(zoom) ? zoom : 0.95);
    const halfW = (Math.max(640, viewW) * 0.5) / effZoom + 96;
    const halfH = (Math.max(400, viewH) * 0.5) / effZoom + 96;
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

    let warmed = 0;
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        if (!getChunk(cx, cy)) {
          bakeNow(cx, cy, { immediate: true });
          warmed += 1;
        }
      }
    }
    telemetry.lastVisibleCount = needCount;
    telemetry.lastVisibleMissing = 0;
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
    const padPx = CHUNK_PAD;
    const drawW = CHUNK_PX;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : 0;
    const FADE_IN_MS = 140;

    // 高度补偿宏观底图兜底（修正 2.5D 高台抬升偏移，避免极端瞬移时的方块错位感）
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

    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const entry = getChunk(cx, cy);
        if (entry && entry.canvas) {
          const age = entry.readyAtMs > 0 ? (nowMs - entry.readyAtMs) : FADE_IN_MS;
          if (age >= 0 && age < FADE_IN_MS) {
            drawOverviewFallback(cx, cy);
            const u = clamp(age / FADE_IN_MS, 0, 1);
            const alpha = u * u * (3 - 2 * u);
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.drawImage(
              entry.canvas,
              padPx - 2, padPx - 2, drawW + 4, drawW + 4,
              cx * CHUNK_PX - 2, cy * CHUNK_PX - 2,
              CHUNK_PX + 4, CHUNK_PX + 4,
            );
            ctx.restore();
          } else {
            ctx.drawImage(
              entry.canvas,
              padPx - 2, padPx - 2, drawW + 4, drawW + 4,
              cx * CHUNK_PX - 2, cy * CHUNK_PX - 2,
              CHUNK_PX + 4, CHUNK_PX + 4,
            );
          }
        } else {
          drawOverviewFallback(cx, cy);
          const d2 = (cx * CHUNK_PX + CHUNK_PX * 0.5 - camX) ** 2 + (cy * CHUNK_PX + CHUNK_PX * 0.5 - camY) ** 2;
          missing.push({ cx, cy, d2 });
        }
      }
    }

    let spentMs = 0;
    const tStart = performance.now();
    let builtHeightTileThisFrame = false;
    let bakedThisFrame = 0;
    const maxLiftPx = Math.ceil(3.3 * CLIFF_H) + 16;

    // 辅助函数：检查目标分块所需 1024px 高度片是否全就绪；若缺片则按 <= 1.8ms 行切片增量构建并立即让出主线程！
    const ensureChunkHeightsBudgeted = (cx, cy) => {
      const sx0 = cx * CHUNK_PX - CHUNK_PAD;
      const sy0 = cy * CHUNK_PX - CHUNK_PAD;
      const tx0 = clamp(Math.floor(Math.max(0, sx0) / HEIGHT_TILE_PX), 0, MAX_HEIGHT_TILE_X);
      const tx1 = clamp(Math.floor(Math.min(WORLD_W - 1, sx0 + fullSize) / HEIGHT_TILE_PX), 0, MAX_HEIGHT_TILE_X);
      const ty0 = clamp(Math.floor(Math.max(0, sy0 - negPad) / HEIGHT_TILE_PX), 0, MAX_HEIGHT_TILE_Y);
      const ty1 = clamp(Math.floor(Math.min(WORLD_H - 1, sy0 + fullSize + maxLiftPx) / HEIGHT_TILE_PX), 0, MAX_HEIGHT_TILE_Y);
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          if (!heightCache.hasTile(tx, ty)) {
            if (!builtHeightTileThisFrame) {
              if (heightCache.stepTileBuild) {
                heightCache.stepTileBuild(tx, ty, 1.8);
              } else {
                heightCache.getTile(tx, ty);
              }
              builtHeightTileThisFrame = true;
            }
            return false;
          }
        }
      }
      return true;
    };

    if (missing.length > 0) {
      // 优先推进已处于半成品队列中的可见缺块（快速收尾上屏），否则按移动前向选取最近缺块
      const spd = Math.hypot(velX, velY);
      const leadX = spd > 30 ? camX + (velX / spd) * 260 : camX;
      const leadY = spd > 30 ? camY + (velY / spd) * 220 : camY;
      missing.sort((a, b) => {
        const aPend = pendingBakes.has(keyOf(a.cx, a.cy)) ? 0 : 1;
        const bPend = pendingBakes.has(keyOf(b.cx, b.cy)) ? 0 : 1;
        if (aPend !== bPend) return aPend - bPend;
        const da = (a.cx * CHUNK_PX + CHUNK_PX * 0.5 - leadX) ** 2 + (a.cy * CHUNK_PX + CHUNK_PX * 0.5 - leadY) ** 2;
        const db = (b.cx * CHUNK_PX + CHUNK_PX * 0.5 - leadX) ** 2 + (b.cy * CHUNK_PX + CHUNK_PX * 0.5 - leadY) ** 2;
        return da - db;
      });

      const target = missing[0];
      if (ensureChunkHeightsBudgeted(target.cx, target.cy)) {
        const entry = stepChunkBake(target.cx, target.cy, Math.min(3.2, frameBudgetMs + 0.8));
        if (entry && entry.canvas) {
          bakedThisFrame += 1;
          ctx.drawImage(
            entry.canvas,
            padPx - 2, padPx - 2, drawW + 4, drawW + 4,
            target.cx * CHUNK_PX - 2, target.cy * CHUNK_PX - 2,
            CHUNK_PX + 4, CHUNK_PX + 4,
          );
        }
      }
    } else if (frameTick > 1) {
      // 双环速度预测静默预热：全向 1 环护城河 + 移动前向第 2 环提前后台增量烘焙（<= 2.6ms/帧），疾跑与俯瞰拉远零可见加载！
      const spd = Math.hypot(velX, velY);
      const dirX = spd > 22 ? (velX / spd) : 0;
      const dirY = spd > 22 ? (velY / spd) : 0;
      const leadX = camX + dirX * (CHUNK_PX * 1.85);
      const leadY = camY + dirY * (CHUNK_PX * 1.45);
      const extraLeft = dirX < -0.25 ? 2 : 1;
      const extraRight = dirX > 0.25 ? 2 : 1;
      const extraTop = dirY < -0.25 ? 2 : 1;
      const extraBot = dirY > 0.25 ? 2 : 1;
      const px0 = Math.max(0, cx0 - extraLeft);
      const px1 = Math.min(MAX_CX, cx1 + extraRight);
      const py0 = Math.max(-1, cy0 - extraTop);
      const py1 = Math.min(MAX_CY, cy1 + extraBot);

      let bestPrefetch = null;
      let bestScore = Infinity;
      for (const rec of pendingBakes.values()) {
        if (rec.cx >= px0 && rec.cx <= px1 && rec.cy >= py0 && rec.cy <= py1 && !cache.has(keyOf(rec.cx, rec.cy))) {
          bestPrefetch = { cx: rec.cx, cy: rec.cy };
          break;
        }
      }
      if (!bestPrefetch) {
        for (let cy = py0; cy <= py1; cy++) {
          for (let cx = px0; cx <= px1; cx++) {
            if (cx >= cx0 && cx <= cx1 && cy >= cy0 && cy <= cy1) continue;
            if (cache.has(keyOf(cx, cy))) continue;
            const inRing1 = cx >= cx0 - 1 && cx <= cx1 + 1 && cy >= cy0 - 1 && cy <= cy1 + 1;
            const d2 = (cx * CHUNK_PX + CHUNK_PX * 0.5 - leadX) ** 2 + (cy * CHUNK_PX + CHUNK_PX * 0.5 - leadY) ** 2;
            const score = d2 + (inRing1 ? 0 : 1200000);
            if (score < bestScore) {
              bestScore = score;
              bestPrefetch = { cx, cy };
            }
          }
        }
      }
      if (bestPrefetch && ensureChunkHeightsBudgeted(bestPrefetch.cx, bestPrefetch.cy)) {
        const entry = stepChunkBake(bestPrefetch.cx, bestPrefetch.cy, 2.6);
        if (entry) bakedThisFrame += 1;
      }
    }
    spentMs = performance.now() - tStart;
    const pendingCount = Math.max(0, missing.length - bakedThisFrame);
    telemetry.lastFrameBakeMs = spentMs;
    telemetry.lastVisibleCount = visibleCount;
    telemetry.lastVisibleMissing = pendingCount;
    return { visibleCount, pendingCount, spentMs };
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
