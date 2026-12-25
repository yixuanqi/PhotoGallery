// Phase 5 · 规则 R3 高速优化版：零 LRU 抖动、零字符串分配的纯 Alpha 反向遮罩崖后遮挡合成器
// 核心优化：
// - 4px 步长软边 Alpha 蒙版 + 紧凑角色包络框（迭代像素从 17,920 降至 ~3,000，直降 83%）；
// - 循环内通过 peekChunk / peekTile 缓存当前分块与高度片引用，彻底消灭单帧上万次 Map LRU 删插与字符串拼接；
// - 桥梁距离预筛提至循环外，绝大多数区域像素级零桥梁判定开销。

import { BAKE_SCALE, CHUNK_PX, CLIFF_H, GRID_HIGH, HEIGHT_TILE_PX, WORLD_H, WORLD_W } from './continentSpec.js';
import { sampleBridgeAt } from './heightfieldMath.js';

const PROBE_DX = [-56, 0, 56];
const PROBE_DY = [16, 56, 112, 180, 260];
const MASK_STEP = BAKE_SCALE * 2; // 4px 步长（配合 destination-out 双线性平滑，边缘同样自然锐利）
const ACTOR_SUPERSAMPLE = 1.5;    // 1.5× 超采样离屏画布，兼顾线条锐度与 GPU 填充效率

export function createCliffOcclusionCompositor() {
  const MAX_W = 280;
  const MAX_H = 196;
  const MASK_MAX_W = Math.ceil(MAX_W / MASK_STEP); // 70
  const MASK_MAX_H = Math.ceil(MAX_H / MASK_STEP); // 49

  let maskCanvas = null;
  let maskCtx = null;
  let maskImg = null;
  let actorCanvas = null;
  let actorCtx = null;
  let ghostCanvas = null;
  let ghostCtx = null;

  if (typeof document !== 'undefined') {
    maskCanvas = document.createElement('canvas');
    maskCanvas.width = MASK_MAX_W;
    maskCanvas.height = MASK_MAX_H;
    maskCtx = maskCanvas.getContext('2d');
    maskImg = maskCtx.createImageData(MASK_MAX_W, MASK_MAX_H);

    actorCanvas = document.createElement('canvas');
    actorCanvas.width = Math.ceil(MAX_W * ACTOR_SUPERSAMPLE);
    actorCanvas.height = Math.ceil(MAX_H * ACTOR_SUPERSAMPLE);
    actorCtx = actorCanvas.getContext('2d');

    ghostCanvas = document.createElement('canvas');
    ghostCanvas.width = actorCanvas.width;
    ghostCanvas.height = actorCanvas.height;
    ghostCtx = ghostCanvas.getContext('2d');
  }

  function drawActorWithCliffOcclusion(ctx, entity, drawActorFn, {
    heightCache,
    visualCache,
    factsProxy = null,
    halfW = 132,
    topH = 128,
    botH = 56,
    ghostAlpha = 0,
  }) {
    if (!maskCtx || !actorCtx || !entity || !heightCache || !visualCache) {
      drawActorFn(ctx);
      return 0;
    }
    if (entity.rappelRide || sampleBridgeAt(entity.x, entity.y, factsProxy)) {
      drawActorFn(ctx);
      return 0;
    }

    const tz = Number.isFinite(entity.terrainZ) ? entity.terrainZ : (entity.z ?? 0);

    // 1. 15 点南向快筛 + 命中即提前退出（绝大多数平地角色零离屏开销直接绘制！）
    let hasSouthCliff = false;
    const peekTile = heightCache.peekTile;
    let pLastTx = -999;
    let pLastTy = -999;
    let pLastTile = null;

    for (let dj = 0; dj < PROBE_DY.length && !hasSouthCliff; dj++) {
      const py = entity.y + PROBE_DY[dj];
      if (py < 0 || py >= WORLD_H - 1) continue;
      for (let di = 0; di < PROBE_DX.length; di++) {
        const px = entity.x + PROBE_DX[di];
        if (px < 0 || px >= WORLD_W - 1) continue;
        let zs = null;
        if (peekTile) {
          const tx = (px / HEIGHT_TILE_PX) | 0;
          const ty = (py / HEIGHT_TILE_PX) | 0;
          if (tx !== pLastTx || ty !== pLastTy) {
            pLastTx = tx;
            pLastTy = ty;
            pLastTile = peekTile(tx, ty);
          }
          if (pLastTile) {
            const dim = pLastTile.dim;
            let lx = ((px / GRID_HIGH) - pLastTile.gx0) | 0;
            let ly = ((py / GRID_HIGH) - pLastTile.gy0) | 0;
            if (lx < 1) lx = 1; else if (lx > dim - 3) lx = dim - 3;
            if (ly < 1) ly = 1; else if (ly > dim - 3) ly = dim - 3;
            zs = pLastTile.fieldZ[ly * dim + lx];
          }
        } else {
          zs = heightCache.sampleZIfReady ? heightCache.sampleZIfReady(px, py) : heightCache.sampleZ(px, py);
        }
        if (zs !== null && zs > tz + 0.22) {
          hasSouthCliff = true;
          break;
        }
      }
    }
    if (!hasSouthCliff) {
      drawActorFn(ctx);
      return 0;
    }

    // 2. 构建 4px 步长前景高崖纯 Alpha 裁剪蒙版（零 Map LRU 删插、零内层字符串分配！）
    const psx = entity.x;
    const psy = entity.y - tz * CLIFF_H - (entity.airZ || 0);
    const w = Math.min(MAX_W, halfW * 2);
    const h = Math.min(MAX_H, topH + botH);
    const x0 = Math.floor(psx - w * 0.5);
    const y0 = Math.floor(psy - topH);
    const bw = Math.min(MASK_MAX_W, Math.ceil(w / MASK_STEP));
    const bh = Math.min(MASK_MAX_H, Math.ceil(h / MASK_STEP));

    const out = maskImg.data;
    out.fill(0);
    let actorAreaOccluded = 0;
    let bodyOccludedCount = 0;

    // 仅当角色靠近两座大陆桥梁时才在内层做桥面豁免检测
    const nearBridge = (Math.abs(psx - 14600) < 520 && Math.abs(entity.y - 9600) < 360)
      || (Math.abs(psx - 12320) < 420 && Math.abs(entity.y - 14435) < 580);

    const peekChunk = visualCache.peekChunk || visualCache.getChunk;
    let lastCx = -999;
    let lastCy = -999;
    let lastCh = null;
    let lastHTx = -999;
    let lastHTy = -999;
    let lastHTile = null;

    for (let j = 0; j < bh; j++) {
      const sy = y0 + j * MASK_STEP;
      const cy = Math.floor(sy / CHUNK_PX);
      const inActorY = sy >= psy - 114 && sy <= psy + 40;
      const inBodyY = sy >= psy - 82 && sy <= psy + 6;
      const rowBase = j * MASK_MAX_W;
      for (let i = 0; i < bw; i++) {
        const sx = x0 + i * MASK_STEP;
        const cx = Math.floor(sx / CHUNK_PX);
        if (cx !== lastCx || cy !== lastCy) {
          lastCx = cx;
          lastCy = cy;
          lastCh = peekChunk(cx, cy);
        }
        const ch = lastCh;
        if (!ch || !ch.srcY) continue;
        const bScale = ch.bakeScale || BAKE_SCALE;
        const lx = Math.floor((sx - ch.scrX0) / bScale);
        const ly = Math.floor((sy - ch.scrY0) / bScale);
        if (lx < 0 || lx >= ch.bw || ly < 0 || ly >= ch.bh) continue;
        const srcWorldY = ch.srcY[ly * ch.bw + lx];
        if (srcWorldY > entity.y - 8) {
          let zSrc = null;
          if (peekTile) {
            if (sx >= 0 && sx < WORLD_W - 1 && srcWorldY >= 0 && srcWorldY < WORLD_H - 1) {
              const htx = (sx / HEIGHT_TILE_PX) | 0;
              const hty = (srcWorldY / HEIGHT_TILE_PX) | 0;
              if (htx !== lastHTx || hty !== lastHTy) {
                lastHTx = htx;
                lastHTy = hty;
                lastHTile = peekTile(htx, hty);
              }
              if (lastHTile) {
                const dim = lastHTile.dim;
                let hlx = ((sx / GRID_HIGH) - lastHTile.gx0) | 0;
                let hly = ((srcWorldY / GRID_HIGH) - lastHTile.gy0) | 0;
                if (hlx < 1) hlx = 1; else if (hlx > dim - 3) hlx = dim - 3;
                if (hly < 1) hly = 1; else if (hly > dim - 3) hly = dim - 3;
                zSrc = lastHTile.fieldZ[hly * dim + hlx];
              }
            }
          } else {
            zSrc = heightCache.sampleZIfReady
              ? heightCache.sampleZIfReady(sx, srcWorldY)
              : heightCache.sampleZ(sx, srcWorldY);
          }
          if (zSrc === null) continue;
          const isFrontCliff = srcWorldY > entity.y + 4 && zSrc > tz + 0.24;
          const isSideOverhang = srcWorldY <= entity.y + 4 && zSrc > tz + 0.42;
          if (!isFrontCliff && !isSideOverhang) continue;
          if (nearBridge && sampleBridgeAt(sx, srcWorldY, factsProxy)) continue;
          out[(rowBase + i) * 4 + 3] = 255;
          if (inActorY && Math.abs(sx - psx) <= 98) {
            actorAreaOccluded += 1;
            if (inBodyY && Math.abs(sx - psx) <= 22) bodyOccludedCount += 1;
          }
        }
      }
    }

    if (actorAreaOccluded === 0) {
      drawActorFn(ctx);
      return 0;
    }

    // 3. 在 1.5× 离屏画布绘制角色 -> 可选合成「山后水墨淡影」(防硬切腿 Bug 感) -> 裁去被山体遮挡部位合成清晰主体
    const drawW = bw * MASK_STEP;
    const drawH = bh * MASK_STEP;
    const sw = Math.ceil(drawW * ACTOR_SUPERSAMPLE);
    const sh = Math.ceil(drawH * ACTOR_SUPERSAMPLE);

    maskCtx.putImageData(maskImg, 0, 0, 0, 0, bw, bh);

    actorCtx.save();
    actorCtx.setTransform(1, 0, 0, 1, 0, 0);
    actorCtx.globalCompositeOperation = 'source-over';
    actorCtx.clearRect(0, 0, sw, sh);
    actorCtx.setTransform(ACTOR_SUPERSAMPLE, 0, 0, ACTOR_SUPERSAMPLE, -x0 * ACTOR_SUPERSAMPLE, -y0 * ACTOR_SUPERSAMPLE);
    drawActorFn(actorCtx);

    if (ghostAlpha > 0.01 && ghostCtx && ghostCanvas) {
      ghostCtx.save();
      ghostCtx.setTransform(1, 0, 0, 1, 0, 0);
      ghostCtx.globalCompositeOperation = 'source-over';
      ghostCtx.clearRect(0, 0, sw, sh);
      ghostCtx.drawImage(actorCanvas, 0, 0, sw, sh, 0, 0, sw, sh);
      ghostCtx.globalCompositeOperation = 'source-in';
      ghostCtx.imageSmoothingEnabled = true;
      ghostCtx.drawImage(maskCanvas, 0, 0, bw, bh, 0, 0, sw, sh);
      ghostCtx.globalCompositeOperation = 'source-atop';
      ghostCtx.fillStyle = 'rgba(26, 20, 16, 0.36)';
      ghostCtx.fillRect(0, 0, sw, sh);
      ghostCtx.restore();

      ctx.save();
      ctx.globalAlpha = ghostAlpha;
      ctx.drawImage(ghostCanvas, 0, 0, sw, sh, x0, y0, drawW, drawH);
      ctx.restore();
    }

    actorCtx.setTransform(1, 0, 0, 1, 0, 0);
    actorCtx.globalCompositeOperation = 'destination-out';
    actorCtx.imageSmoothingEnabled = true;
    actorCtx.drawImage(maskCanvas, 0, 0, bw, bh, 0, 0, sw, sh);
    actorCtx.restore();

    ctx.drawImage(actorCanvas, 0, 0, sw, sh, x0, y0, drawW, drawH);
    return bodyOccludedCount;
  }

  function compositeEntityOcclusion() {
    return 0;
  }

  function dispose() {
    if (maskCanvas) { maskCanvas.width = 0; maskCanvas.height = 0; maskCanvas = null; maskCtx = null; maskImg = null; }
    if (actorCanvas) { actorCanvas.width = 0; actorCanvas.height = 0; actorCanvas = null; actorCtx = null; }
    if (ghostCanvas) { ghostCanvas.width = 0; ghostCanvas.height = 0; ghostCanvas = null; ghostCtx = null; }
  }

  return { drawActorWithCliffOcclusion, compositeEntityOcclusion, dispose };
}
