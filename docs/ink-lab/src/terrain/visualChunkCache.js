// Phase 2 · Layer 2: 512 px 视觉分块自适应 LRU 缓存与分帧烘焙调度器
// - 动态容量 >= max(64, visibleChunks + 24)，彻底消灭 zoom=0.55 缓存抖动；
// - 烘焙时直接保留 CPU 侧 rgba + srcY（零 getImageData GPU 回读）；
// - 分帧烘焙预算 <= 4.5 ms/帧，未就绪块由 Layer 0 宏观画布兜底，永不黑屏白块；
// - 时辰切换（dusk/wind/night/dawn）零清缓存、零重烘。

import { clamp } from '../core/math.js';
import { BAKE_SCALE, CHUNK_PAD, CHUNK_PX, CLIFF_H, WORLD_H, WORLD_W } from './continentSpec.js';
import { bakeVisualChunkData, paintChunkInkDetails } from './chunkBaker.js';
import { OVERVIEW_H, OVERVIEW_W } from './macroLut.js';

const MAX_CX = Math.ceil(WORLD_W / CHUNK_PX);
const MAX_CY = Math.ceil(WORLD_H / CHUNK_PX);

export function createVisualChunkCache({
  macroLut,
  heightCache,
  minCapacity = 64,
  styleId = 'C',
  showContours = false,
}) {
  const cache = new Map();
  let maxCapacity = Math.max(64, minCapacity);
  let activeStyleId = styleId;
  let activeContours = showContours;
  let frameTick = 0;
  // 复用的 264×264 像素光栅暂存画布（零重复分配，用于平滑放大至 528×528 1:1 矢量精绘块）
  let rasterScratch = null;
  let rasterCtx = null;

  const telemetry = {
    bakes: 0,
    evictions: 0,
    thrashEvents: 0,
    totalBakeMs: 0,
    lastBakeMs: 0,
    lastFrameBakeMs: 0,
    peakCount: 0,
    rebakesOnTimeChange: 0,
  };

  function keyOf(cx, cy) {
    return `${cx},${cy}`;
  }

  function evictIfNeeded() {
    while (cache.size > maxCapacity) {
      const oldestKey = cache.keys().next().value;
      const oldest = cache.get(oldestKey);
      if (oldest && frameTick - oldest.lastUsedFrame <= 2) {
        telemetry.thrashEvents += 1;
      }
      cache.delete(oldestKey);
      telemetry.evictions += 1;
    }
  }

  function bakeNow(cx, cy) {
    const k = keyOf(cx, cy);
    const baked = bakeVisualChunkData(cx, cy, {
      macroLut,
      heightCache,
      styleId: activeStyleId,
      showContours: activeContours,
    });
    let canvas = null;
    if (typeof document !== 'undefined') {
      const fullSize = CHUNK_PX + CHUNK_PAD * 2; // 528 (1:1 世界像素精度，告别 2× 模糊放大！)
      if (!rasterScratch || rasterScratch.width !== baked.bw || rasterScratch.height !== baked.bh) {
        rasterScratch = document.createElement('canvas');
        rasterScratch.width = baked.bw;
        rasterScratch.height = baked.bh;
        rasterCtx = rasterScratch.getContext('2d');
      }
      const img = new ImageData(baked.rgba, baked.bw, baked.bh);
      rasterCtx.putImageData(img, 0, 0);

      canvas = document.createElement('canvas');
      canvas.width = fullSize;
      canvas.height = fullSize;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(rasterScratch, 0, 0, baked.bw, baked.bh, 0, 0, fullSize, fullSize);
      // 叠加 1:1 2D 矢量手绘水墨勾边、侧崖岩阶、斧劈裂隙与地表微细节（随块缓存，运行期 0 耗时！）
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
      rgba: baked.rgba,
      srcY: baked.srcY,
      bakeMs: baked.bakeMs,
      canvas,
      lastUsedFrame: frameTick,
    };
    cache.set(k, entry);
    telemetry.bakes += 1;
    telemetry.lastBakeMs = baked.bakeMs;
    telemetry.totalBakeMs += baked.bakeMs;
    if (cache.size > telemetry.peakCount) telemetry.peakCount = cache.size;
    evictIfNeeded();
    return entry;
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

  /** 冷启动或远传前同步预热落脚点附近分块（确保落脚瞬间清晰无闪烁） */
  function warmUpAround(worldX, screenY, radiusChunks = 1) {
    const ccx = Math.floor(worldX / CHUNK_PX);
    const ccy = Math.floor(screenY / CHUNK_PX);
    for (let dy = -radiusChunks; dy <= radiusChunks; dy++) {
      for (let dx = -radiusChunks; dx <= radiusChunks; dx++) {
        const cx = clamp(ccx + dx, 0, MAX_CX);
        const cy = clamp(ccy + dy, -1, MAX_CY);
        if (!getChunk(cx, cy)) {
          bakeNow(cx, cy);
        }
      }
    }
  }

  /**
   * 渲染视口内所有可见分块：
   * - 已命中 LRU 块直接 9 参数无白线 drawImage；
   * - 未命中块先以 Layer 0 宏观画布绘制兜底，并按距镜头中心由近到远在 frameBudgetMs 内分帧烘焙。
   */
  function renderVisibleChunks(ctx, {
    camX,
    camY,
    zoom,
    viewW,
    viewH,
    frameBudgetMs = 4.5,
    maxBakesPerFrame = 2,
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
    const desiredCap = Math.max(64, minCapacity, visibleCount + 24);
    if (desiredCap > maxCapacity) maxCapacity = desiredCap;

    // 同步保障 Layer 1 高度片容量覆盖视口纵向抬升范围
    const hTx0 = clamp(Math.floor(Math.max(0, minX) / 1024), 0, 31);
    const hTx1 = clamp(Math.floor(Math.min(WORLD_W - 1, maxX) / 1024), 0, 31);
    const hTy0 = clamp(Math.floor(Math.max(0, minY) / 1024), 0, 18);
    const hTy1 = clamp(Math.floor(Math.min(WORLD_H - 1, maxY + 3.3 * CLIFF_H) / 1024), 0, 18);
    heightCache.ensureMinCapacityForView((hTx1 - hTx0 + 1) * (hTy1 - hTy0 + 1));

    const missing = [];
    const padPx = CHUNK_PAD; // 8 (528×528 1:1 全清画布)
    const drawW = CHUNK_PX;  // 512

    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const entry = getChunk(cx, cy);
        if (entry && entry.canvas) {
          // 1:1 全清绘制 + 2 px 真实出血边重叠，彻底消除缩放发丝缝与 2× 模糊！
          ctx.drawImage(
            entry.canvas,
            padPx - 2, padPx - 2, drawW + 4, drawW + 4,
            cx * CHUNK_PX - 2, cy * CHUNK_PX - 2,
            CHUNK_PX + 4, CHUNK_PX + 4,
          );
        } else {
          // 未就绪块先用 Layer 0 宏观画布绘制兜底，绝不闪黑/闪白
          if (macroLut.overviewCanvas) {
            const wx0 = clamp(cx * CHUNK_PX, 0, WORLD_W - 1);
            const wy0 = clamp(cy * CHUNK_PX, 0, WORLD_H - 1);
            const sx = (wx0 / WORLD_W) * OVERVIEW_W;
            const sy = (wy0 / WORLD_H) * OVERVIEW_H;
            const sw = (CHUNK_PX / WORLD_W) * OVERVIEW_W;
            const sh = (CHUNK_PX / WORLD_H) * OVERVIEW_H;
            ctx.drawImage(
              macroLut.overviewCanvas,
              sx, sy, sw, sh,
              cx * CHUNK_PX, cy * CHUNK_PX, CHUNK_PX + 1, CHUNK_PX + 1,
            );
          }
          const d2 = (cx * CHUNK_PX + CHUNK_PX * 0.5 - camX) ** 2 + (cy * CHUNK_PX + CHUNK_PX * 0.5 - camY) ** 2;
          missing.push({ cx, cy, d2 });
        }
      }
    }

    // 分帧烘焙未命中块（由近到远，严格守住 frameBudgetMs 预算，且冷 Layer 1 瓦片与 Layer 2 烘焙分帧错峰，杜绝单帧尖刺）
    let spentMs = 0;
    if (missing.length > 0) {
      missing.sort((a, b) => a.d2 - b.d2);
      const tStart = performance.now();
      let bakedThisFrame = 0;
      const fullSize = CHUNK_PX + CHUNK_PAD * 2;
      const maxLiftPx = Math.ceil(3.3 * CLIFF_H) + 16;

      for (let i = 0; i < missing.length; i++) {
        if (bakedThisFrame >= maxBakesPerFrame) break;
        if (performance.now() - tStart >= frameBudgetMs && bakedThisFrame > 0) break;
        const m = missing[i];

        // 先检查该视觉块依赖的 Layer 1 高度片是否已预热：若存在冷片，则先热 1 片再复查预算
        if (typeof heightCache.hasTile === 'function') {
          const sx0 = m.cx * CHUNK_PX - CHUNK_PAD;
          const sy0 = m.cy * CHUNK_PX - CHUNK_PAD;
          const tx0 = clamp(Math.floor(Math.max(0, sx0) / 1024), 0, 31);
          const tx1 = clamp(Math.floor(Math.min(WORLD_W - 1, sx0 + fullSize) / 1024), 0, 31);
          const ty0 = clamp(Math.floor(Math.max(0, sy0 - 16) / 1024), 0, 18);
          const ty1 = clamp(Math.floor(Math.min(WORLD_H - 1, sy0 + fullSize + maxLiftPx) / 1024), 0, 18);
          let warmedColdTile = false;
          for (let ty = ty0; ty <= ty1; ty++) {
            for (let tx = tx0; tx <= tx1; tx++) {
              if (!heightCache.hasTile(tx, ty)) {
                heightCache.getTile(tx, ty);
                warmedColdTile = true;
                if (performance.now() - tStart >= frameBudgetMs) break;
              }
            }
            if (warmedColdTile && performance.now() - tStart >= frameBudgetMs) break;
          }
          // 若仅构建冷 L1 片已用满本帧预算，则留待下一帧再烘 L2，避免 L1+L2 叠加尖刺
          if (warmedColdTile && performance.now() - tStart >= frameBudgetMs) {
            break;
          }
        }

        const entry = bakeNow(m.cx, m.cy);
        bakedThisFrame += 1;
        if (entry && entry.canvas) {
          ctx.drawImage(
            entry.canvas,
            padPx - 2, padPx - 2, drawW + 4, drawW + 4,
            m.cx * CHUNK_PX - 2, m.cy * CHUNK_PX - 2,
            CHUNK_PX + 4, CHUNK_PX + 4,
          );
        }
      }
      spentMs = performance.now() - tStart;
    }
    telemetry.lastFrameBakeMs = spentMs;
    return { visibleCount, pendingCount: Math.max(0, missing.length - 1), spentMs };
  }

  function setStyle(nextStyleId) {
    if (nextStyleId === activeStyleId) return;
    activeStyleId = nextStyleId;
    cache.clear();
  }

  function setShowContours(flag) {
    const b = Boolean(flag);
    if (b === activeContours) return;
    activeContours = b;
    cache.clear();
  }

  function clear() {
    cache.clear();
  }

  function beginFrame() {
    frameTick += 1;
  }

  function ensureMinCapacityForView(visibleCount) {
    const desired = Math.max(64, minCapacity, visibleCount + 24);
    if (desired > maxCapacity) maxCapacity = desired;
    return maxCapacity;
  }

  return {
    beginFrame,
    ensureMinCapacityForView,
    getChunk,
    bakeNow,
    warmUpAround,
    renderVisibleChunks,
    setStyle,
    setShowContours,
    clear,
    telemetry,
    get size() { return cache.size; },
    get capacity() { return maxCapacity; },
    get styleId() { return activeStyleId; },
    get showContours() { return activeContours; },
  };
}
