// Phase 2 · 规则 R3：全包围盒像素级崖后遮挡合成器（零 getImageData GPU 回读）
// - 覆盖角色完整视觉包络（身躯 + 兵刃 + 刀光 + 地面长影 = 240 × 176 px），彻底杜绝刀尖戳出山体或影子缺角；
// - 仅当像素来源地形真实位于角色南侧前方且高于角色海拔（srcWorldY > entity.y + 4 且 zSrc > tz + 0.06）时覆写；
// - 返回被遮挡像素计数，供主循环为主角叠加 22% 淡墨山后轮廓剪影，确保操作可读性。

import { BAKE_SCALE, CHUNK_PX, CLIFF_H } from './continentSpec.js';
import { sampleBridgeAt } from './heightfieldMath.js';

const PROBE_DX = [-56, 0, 56];
const PROBE_DY = [32, 76, 136, 208];

export function createCliffOcclusionCompositor() {
  let occludeCanvas = null;
  let occludeCtx = null;
  if (typeof document !== 'undefined') {
    occludeCanvas = document.createElement('canvas');
    occludeCanvas.width = 128;
    occludeCanvas.height = 96;
    occludeCtx = occludeCanvas.getContext('2d');
  }

  /**
   * 为单个实体合成全包围盒崖后遮挡。
   * @returns {number} 被前景山崖遮挡的烘焙像素数（0 表示完全未被遮挡）
   */
  function compositeEntityOcclusion(ctx, entity, {
    heightCache,
    visualCache,
    factsProxy = null,
    halfW = 120,
    topH = 116,
    botH = 60,
  }) {
    if (!occludeCtx || !entity) return 0;
    // 规则 R3 补强：滑索空中人物与桥面人物严禁被下方地形像素误覆写（防止切碎桥板或腰斩滑索角色！）
    if (entity.rappelRide) return 0;
    if (sampleBridgeAt(entity.x, entity.y, factsProxy)) return 0;
    const tz = Number.isFinite(entity.terrainZ) ? entity.terrainZ : (entity.z ?? 0);

    // 宽扇面南向快筛：覆盖角色身躯 + 左右兵刃/地面长影全范围，避免漏判导致剑尖或影子穿出山坡
    let maxZSouth = tz;
    for (let di = 0; di < PROBE_DX.length; di++) {
      const px = entity.x + PROBE_DX[di];
      for (let dj = 0; dj < PROBE_DY.length; dj++) {
        const zs = heightCache.sampleZ(px, entity.y + PROBE_DY[dj]);
        if (zs > maxZSouth) maxZSouth = zs;
      }
    }
    if (maxZSouth <= tz + 0.08) return 0;

    const psx = entity.x;
    const psy = entity.y - tz * CLIFF_H - (entity.airZ || 0);
    const x0 = Math.floor(psx - halfW);
    const y0 = Math.floor(psy - topH);
    const w = halfW * 2;
    const h = topH + botH;
    const bw = Math.min(occludeCanvas.width, Math.ceil(w / BAKE_SCALE));
    const bh = Math.min(occludeCanvas.height, Math.ceil(h / BAKE_SCALE));

    const outImg = occludeCtx.createImageData(bw, bh);
    const out = outImg.data;
    let occludedCount = 0;
    let bodyOccludedCount = 0;

    for (let j = 0; j < bh; j++) {
      const sy = y0 + j * BAKE_SCALE;
      const cy = Math.floor(sy / CHUNK_PX);
      const inBodyY = sy >= psy - 84 && sy <= psy + 6;
      for (let i = 0; i < bw; i++) {
        const sx = x0 + i * BAKE_SCALE;
        const cx = Math.floor(sx / CHUNK_PX);
        const ch = visualCache.getChunk(cx, cy);
        if (!ch || !ch.rgba || !ch.srcY) continue;
        const lx = Math.floor((sx - ch.scrX0) / BAKE_SCALE);
        const ly = Math.floor((sy - ch.scrY0) / BAKE_SCALE);
        if (lx < 0 || lx >= ch.bw || ly < 0 || ly >= ch.bh) continue;
        const srcWorldY = ch.srcY[ly * ch.bw + lx];
        if (srcWorldY > entity.y + 4) {
          // 严格校验该像素对应的真实地形高于角色所在海拔，且不覆盖任何激活桥梁
          if (heightCache.sampleZ(sx, srcWorldY) <= tz + 0.06) continue;
          if (sampleBridgeAt(sx, srcWorldY, factsProxy)) continue;
          const sOff = (ly * ch.bw + lx) * 4;
          const dOff = (j * bw + i) * 4;
          out[dOff] = ch.rgba[sOff];
          out[dOff + 1] = ch.rgba[sOff + 1];
          out[dOff + 2] = ch.rgba[sOff + 2];
          out[dOff + 3] = 255;
          occludedCount += 1;
          if (inBodyY && Math.abs(sx - psx) <= 22) bodyOccludedCount += 1;
        }
      }
    }

    if (occludedCount > 0) {
      occludeCtx.putImageData(outImg, 0, 0);
      ctx.drawImage(occludeCanvas, 0, 0, bw, bh, x0, y0, bw * BAKE_SCALE, bh * BAKE_SCALE);
    }
    return bodyOccludedCount;
  }

  return { compositeEntityOcclusion };
}
