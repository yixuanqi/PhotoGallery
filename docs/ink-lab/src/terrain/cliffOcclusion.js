// Phase 5 · 规则 R3 升级版：纯 Alpha 反向遮罩崖后遮挡合成器（零矩形蒙板、零误裁前景物件、零擦除 1:1 水墨描边！）
// 核心原理：
// - 不再把旧 264×264 光栅地形 ch.rgba 贴回主画布（原方案会在角色脚下贴出 240×176 矩形蒙板，切碎前景石灯/芦苇/残墙并抹掉 1:1 矢量勾边）；
// - 改为仅当角色南侧存在更高山崖时，先将「单个角色自身」绘入 2× 超采样离屏缓冲，再用前景山崖像素深度生成纯 Alpha 蒙版执行 destination-out 裁剪角色被遮部分，
//   最后将裁剪后的角色合入主画布——对地形与前景建筑/植被 100% 零侵扰！

import { BAKE_SCALE, CHUNK_PX, CLIFF_H } from './continentSpec.js';
import { sampleBridgeAt } from './heightfieldMath.js';

const PROBE_DX = [-56, 0, 56];
const PROBE_DY = [24, 68, 128, 196];
const ACTOR_SUPERSAMPLE = 2; // 2× 超采样离屏画布，保证高分屏下角色线条与直接绘制同样锐利

export function createCliffOcclusionCompositor() {
  const MAX_W = 320;
  const MAX_H = 224;
  const MASK_MAX_W = Math.ceil(MAX_W / BAKE_SCALE);
  const MASK_MAX_H = Math.ceil(MAX_H / BAKE_SCALE);

  let maskCanvas = null;
  let maskCtx = null;
  let actorCanvas = null;
  let actorCtx = null;

  if (typeof document !== 'undefined') {
    maskCanvas = document.createElement('canvas');
    maskCanvas.width = MASK_MAX_W;
    maskCanvas.height = MASK_MAX_H;
    maskCtx = maskCanvas.getContext('2d');

    actorCanvas = document.createElement('canvas');
    actorCanvas.width = MAX_W * ACTOR_SUPERSAMPLE;
    actorCanvas.height = MAX_H * ACTOR_SUPERSAMPLE;
    actorCtx = actorCanvas.getContext('2d');
  }

  /**
   * 带精确崖后遮罩的角色绘制入口（在 drawQueue 精确 Y 深度处调用）：
   * - 无前景高崖时走零开销直绘通道；
   * - 有前景高崖遮挡时仅裁剪角色被山崖挡住的像素，绝不覆盖任何地形像素或前景物件！
   * @returns {number} 被前景山崖遮挡的角色核心像素数
   */
  function drawActorWithCliffOcclusion(ctx, entity, drawActorFn, {
    heightCache,
    visualCache,
    factsProxy = null,
    halfW = 152,
    topH = 140,
    botH = 76,
  }) {
    if (!maskCtx || !actorCtx || !entity || !heightCache || !visualCache) {
      drawActorFn(ctx);
      return 0;
    }
    // 滑索空中人物与桥面人物严禁被下方地形裁剪
    if (entity.rappelRide || sampleBridgeAt(entity.x, entity.y, factsProxy)) {
      drawActorFn(ctx);
      return 0;
    }

    const tz = Number.isFinite(entity.terrainZ) ? entity.terrainZ : (entity.z ?? 0);

    // 1. 南向快筛：若南侧 24..196 px 内不存在高于角色海拔的地形，直接零开销绘制！
    let maxZSouth = tz;
    for (let di = 0; di < PROBE_DX.length; di++) {
      const px = entity.x + PROBE_DX[di];
      for (let dj = 0; dj < PROBE_DY.length; dj++) {
        const zs = heightCache.sampleZ(px, entity.y + PROBE_DY[dj]);
        if (zs > maxZSouth) maxZSouth = zs;
      }
    }
    if (maxZSouth <= tz + 0.08) {
      drawActorFn(ctx);
      return 0;
    }

    // 2. 构建前景高崖纯 Alpha 裁剪蒙版（只写 alpha 通道，零 RGB 覆写）
    const psx = entity.x;
    const psy = entity.y - tz * CLIFF_H - (entity.airZ || 0);
    const w = Math.min(MAX_W, halfW * 2);
    const h = Math.min(MAX_H, topH + botH);
    const x0 = Math.floor(psx - w * 0.5);
    const y0 = Math.floor(psy - topH);
    const bw = Math.min(MASK_MAX_W, Math.ceil(w / BAKE_SCALE));
    const bh = Math.min(MASK_MAX_H, Math.ceil(h / BAKE_SCALE));

    const maskImg = maskCtx.createImageData(bw, bh);
    const out = maskImg.data;
    let actorAreaOccluded = 0;
    let bodyOccludedCount = 0;

    for (let j = 0; j < bh; j++) {
      const sy = y0 + j * BAKE_SCALE;
      const cy = Math.floor(sy / CHUNK_PX);
      const inActorY = sy >= psy - 118 && sy <= psy + 44;
      const inBodyY = sy >= psy - 84 && sy <= psy + 6;
      for (let i = 0; i < bw; i++) {
        const sx = x0 + i * BAKE_SCALE;
        const cx = Math.floor(sx / CHUNK_PX);
        const ch = visualCache.getChunk(cx, cy);
        if (!ch || !ch.srcY) continue;
        const lx = Math.floor((sx - ch.scrX0) / BAKE_SCALE);
        const ly = Math.floor((sy - ch.scrY0) / BAKE_SCALE);
        if (lx < 0 || lx >= ch.bw || ly < 0 || ly >= ch.bh) continue;
        const srcWorldY = ch.srcY[ly * ch.bw + lx];
        if (srcWorldY > entity.y + 4) {
          if (heightCache.sampleZ(sx, srcWorldY) <= tz + 0.06) continue;
          if (sampleBridgeAt(sx, srcWorldY, factsProxy)) continue;
          const dOff = (j * bw + i) * 4;
          out[dOff + 3] = 255;
          if (inActorY && Math.abs(sx - psx) <= 108) {
            actorAreaOccluded += 1;
            if (inBodyY && Math.abs(sx - psx) <= 22) bodyOccludedCount += 1;
          }
        }
      }
    }

    // 若前景山崖像素并未实际落在角色包络区，直接绘制角色即可
    if (actorAreaOccluded === 0) {
      drawActorFn(ctx);
      return 0;
    }

    // 3. 在 2× 离屏画布中绘制角色 -> 用前景山崖 Alpha 蒙版执行 destination-out 精准裁去被山体遮挡的部位 -> 合成回主画布
    const drawW = bw * BAKE_SCALE;
    const drawH = bh * BAKE_SCALE;
    const sw = drawW * ACTOR_SUPERSAMPLE;
    const sh = drawH * ACTOR_SUPERSAMPLE;

    maskCtx.clearRect(0, 0, bw, bh);
    maskCtx.putImageData(maskImg, 0, 0);

    actorCtx.save();
    actorCtx.setTransform(1, 0, 0, 1, 0, 0);
    actorCtx.globalCompositeOperation = 'source-over';
    actorCtx.clearRect(0, 0, sw, sh);
    actorCtx.setTransform(ACTOR_SUPERSAMPLE, 0, 0, ACTOR_SUPERSAMPLE, -x0 * ACTOR_SUPERSAMPLE, -y0 * ACTOR_SUPERSAMPLE);
    drawActorFn(actorCtx);

    actorCtx.setTransform(1, 0, 0, 1, 0, 0);
    actorCtx.globalCompositeOperation = 'destination-out';
    actorCtx.imageSmoothingEnabled = true;
    actorCtx.drawImage(maskCanvas, 0, 0, bw, bh, 0, 0, sw, sh);
    actorCtx.restore();

    ctx.drawImage(actorCanvas, 0, 0, sw, sh, x0, y0, drawW, drawH);
    return bodyOccludedCount;
  }

  /** 兼容保留空实现：遮挡已前移至 drawQueue 内部按角色反向裁剪，严禁再向主画布回贴地形矩形 */
  function compositeEntityOcclusion() {
    return 0;
  }

  return { drawActorWithCliffOcclusion, compositeEntityOcclusion };
}
