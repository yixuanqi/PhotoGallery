// Phase 2 · Layer 0: 全大陆 32 px 宏观 LUT (1000 × 594) + 大陆级日照长阴影 + 5通道生物群系 + 1600×950 舆图画布
// 启动一次性构建（目标 < 180 ms，内存 ~9.5 MB + 6.1 MB 舆图画布），彻底消除 Layer 1 跨片阴影接缝与 Layer 2 FBM 瓶颈。

import { clamp, lerp } from '../core/math.js';
import {
  BIOME_CHANNEL_COUNT,
  createBiomeWeightObj,
  GRID_MACRO,
  MACRO_H,
  MACRO_W,
  WORLD_H,
  WORLD_W,
  resolveBasinAtPoint,
} from './continentSpec.js';
import { evaluateHeightPoint, getPrimitiveBucket, sampleBiomeWeights } from './heightfieldMath.js';

export const OVERVIEW_W = MACRO_W; // 1000 (1:1 匹配 Layer 0，构建耗时 < 25 ms，GPU 双线性缩放零开销)
export const OVERVIEW_H = MACRO_H; // 594

export function createMacroLut({ buildOverviewCanvas = true } = {}) {
  const t0 = performance.now();
  const total = MACRO_W * MACRO_H;

  const zMacro = new Float32Array(total);
  const shadowMacro = new Float32Array(total);
  const riverMacro = new Uint8Array(total);
  const roadMacro = new Uint8Array(total);
  // Phase D: 8 通道生物群系权重 Uint8 [snow, burnt, citadel, river, danxia, rainforest, grassland, thunder] (~6.8 MB)
  const biomePacked = new Uint8Array(total * BIOME_CHANNEL_COUNT);
  const regionCode = new Uint8Array(total);

  const tmp = { z: 0, river: 0, road: 0, stone: 0 };
  const bwTmp = createBiomeWeightObj();

  // 第 1 遍：全大陆 1000×594 粗海拔 + 河道/道路 + 生物群系 + 流域 ID
  for (let my = 0; my < MACRO_H; my++) {
    const wy = my * GRID_MACRO;
    const rowOff = my * MACRO_W;
    for (let mx = 0; mx < MACRO_W; mx++) {
      const wx = mx * GRID_MACRO;
      const idx = rowOff + mx;
      const bucket = getPrimitiveBucket(wx, wy);
      evaluateHeightPoint(wx, wy, tmp, bucket);
      const z = tmp.z;
      zMacro[idx] = z;
      riverMacro[idx] = Math.round(clamp(tmp.river, 0, 1) * 255);
      roadMacro[idx] = Math.round(clamp(tmp.road, 0, 1) * 255);

      const bw = sampleBiomeWeights(wx, wy, z, bwTmp);
      const bo = idx * BIOME_CHANNEL_COUNT;
      biomePacked[bo] = Math.round(bw.snow * 255);
      biomePacked[bo + 1] = Math.round(bw.burnt * 255);
      biomePacked[bo + 2] = Math.round(bw.citadel * 255);
      biomePacked[bo + 3] = Math.round(bw.river * 255);
      biomePacked[bo + 4] = Math.round(bw.danxia * 255);
      biomePacked[bo + 5] = Math.round(bw.rainforest * 255);
      biomePacked[bo + 6] = Math.round(bw.grassland * 255);
      biomePacked[bo + 7] = Math.round(bw.thunder * 255);

      regionCode[idx] = resolveBasinAtPoint(wx, wy).code;
    }
  }

  // 第 2 遍：全大陆西北低斜角长阴影（26 步 ≈ 830 px）+ 全向崖脚深渊环境遮蔽（根治北崖与侧崖高度错觉！）
  const sunStepX = -0.84;
  const sunStepY = -0.54;
  const sunStepZ = 0.066 * (GRID_MACRO / 32);
  const AO_OFFS = [
    [0, 1, 1.00], [0, 2, 0.72], [0, 3, 0.44],   // 南侧高崖压向北麓低谷（北崖落差核心线索！）
    [1, 0, 0.88], [2, 0, 0.56], [-1, 0, 0.88], [-2, 0, 0.56], // 东西侧崖脚深渊压暗
    [0, -1, 0.62], [1, 1, 0.74], [-1, 1, 0.74],
  ];
  for (let my = 0; my < MACRO_H; my++) {
    const rowOff = my * MACRO_W;
    for (let mx = 0; mx < MACRO_W; mx++) {
      const idx = rowOff + mx;
      const z0 = zMacro[idx];
      let occ = 0;
      let sx = mx;
      let sy = my;
      let sz = z0 + 0.05;
      const maxSteps = Math.max(16, Math.round(26 * (32 / GRID_MACRO)));
      for (let s = 1; s <= maxSteps; s++) {
        sx += sunStepX;
        sy += sunStepY;
        sz += sunStepZ;
        const ix = sx | 0;
        const iy = sy | 0;
        if (ix < 0 || ix >= MACRO_W || iy < 0 || iy >= MACRO_H) break;
        const diff = zMacro[iy * MACRO_W + ix] - sz;
        if (diff > 0) {
          const v = clamp(diff * 2.35 * (1 - s / (maxSteps + 4)), 0, 1);
          if (v > occ) occ = v;
          if (occ >= 0.94) break;
        }
      }
      // 全向近崖深渊 AO：凡紧邻更高山崖（尤其北向背坡下沿与东西侧崖下沿）均自然沉暗，瞬间拉开上下层空间落差！
      let cliffAo = 0;
      for (let k = 0; k < AO_OFFS.length; k++) {
        const ax = mx + AO_OFFS[k][0];
        const ay = my + AO_OFFS[k][1];
        if (ax < 0 || ax >= MACRO_W || ay < 0 || ay >= MACRO_H) continue;
        const dz = zMacro[ay * MACRO_W + ax] - z0;
        if (dz > 0.36) {
          const aoV = clamp((dz - 0.36) * 0.78, 0, 0.72) * AO_OFFS[k][2];
          if (aoV > cliffAo) cliffAo = aoV;
        }
      }
      shadowMacro[idx] = Math.min(0.95, Math.max(occ, cliffAo));
    }
  }

  // 第 2.5 遍：对 32 px 宏观阴影做两遍可分离 3×3 高斯柔化（< 3 ms），彻底消除大尺度阴影锯齿与块状阶梯！
  const shadowTmp = new Float32Array(total);
  for (let pass = 0; pass < 2; pass++) {
    for (let my = 0; my < MACRO_H; my++) {
      const rowOff = my * MACRO_W;
      for (let mx = 0; mx < MACRO_W; mx++) {
        const l = mx > 0 ? shadowMacro[rowOff + mx - 1] : shadowMacro[rowOff + mx];
        const c = shadowMacro[rowOff + mx];
        const r = mx + 1 < MACRO_W ? shadowMacro[rowOff + mx + 1] : c;
        shadowTmp[rowOff + mx] = l * 0.25 + c * 0.50 + r * 0.25;
      }
    }
    for (let my = 0; my < MACRO_H; my++) {
      const rowOff = my * MACRO_W;
      const upOff = my > 0 ? (my - 1) * MACRO_W : rowOff;
      const dnOff = my + 1 < MACRO_H ? (my + 1) * MACRO_W : rowOff;
      for (let mx = 0; mx < MACRO_W; mx++) {
        shadowMacro[rowOff + mx] = shadowTmp[upOff + mx] * 0.25 + shadowTmp[rowOff + mx] * 0.50 + shadowTmp[dnOff + mx] * 0.25;
      }
    }
  }

  const macroMs = performance.now() - t0;

  // 第 3 遍：预烘 1600×950 宏观舆图/流式兜底画布（目标 < 45 ms）
  let overviewCanvas = null;
  let overviewMs = 0;
  if (buildOverviewCanvas && typeof document !== 'undefined') {
    const tOv = performance.now();
    overviewCanvas = document.createElement('canvas');
    overviewCanvas.width = OVERVIEW_W;
    overviewCanvas.height = OVERVIEW_H;
    const octx = overviewCanvas.getContext('2d');
    const img = octx.createImageData(OVERVIEW_W, OVERVIEW_H);
    const data = img.data;

    for (let my = 0; my < OVERVIEW_H; my++) {
      const rowOff = my * MACRO_W;
      for (let mx = 0; mx < OVERVIEW_W; mx++) {
        const idx = rowOff + mx;
        const z = zMacro[idx];
        const sh = shadowMacro[idx];
        const rv = riverMacro[idx] * (1 / 255);
        const rd = roadMacro[idx] * (1 / 255);
        const bo = idx * BIOME_CHANNEL_COUNT;
        const snow = biomePacked[bo] * (1 / 255);
        const burnt = biomePacked[bo + 1] * (1 / 255);
        const citadel = biomePacked[bo + 2] * (1 / 255);
        const riverB = biomePacked[bo + 3] * (1 / 255);
        const danxia = biomePacked[bo + 4] * (1 / 255);
        const rainforest = biomePacked[bo + 5] * (1 / 255);
        const grassland = biomePacked[bo + 6] * (1 / 255);
        const thunder = biomePacked[bo + 7] * (1 / 255);

        // 三级明度基色 + 流域色板
        let r = 208 + clamp((z - 1.0) * 18, -26, 30);
        let g = 189 + clamp((z - 1.0) * 14, -22, 24);
        let b = 156 + clamp((z - 1.0) * 10, -14, 16);

        if (danxia > 0.004) {
          r += (224 - r) * (danxia * 0.65);
          g += (190 - g) * (danxia * 0.65);
          b += (146 - b) * (danxia * 0.65);
        }
        if (riverB > 0.004) {
          r += (168 - r) * (riverB * 0.68);
          g += (166 - g) * (riverB * 0.65);
          b += (148 - b) * (riverB * 0.60);
        }
        if (snow > 0.004) {
          r += (228 - r) * (snow * 0.88);
          g += (232 - g) * (snow * 0.88);
          b += (234 - b) * (snow * 0.90);
        }
        if (burnt > 0.004) {
          r += (108 - r) * (burnt * 0.78);
          g += (97 - g) * (burnt * 0.78);
          b += (86 - b) * (burnt * 0.76);
        }
        if (citadel > 0.004) {
          r += (114 - r) * (citadel * 0.74);
          g += (116 - g) * (citadel * 0.74);
          b += (118 - b) * (citadel * 0.72);
        }
        if (rainforest > 0.004) {
          const rfElev = clamp((z + 1.0) * 0.45, 0, 1);
          r += (lerp(72, 114, rfElev) - r) * (rainforest * 0.84);
          g += (lerp(136, 158, rfElev) - g) * (rainforest * 0.84);
          b += (lerp(106, 118, rfElev) - b) * (rainforest * 0.82);
        }
        if (grassland > 0.004) {
          const grElev = clamp(z * 0.45, 0, 1);
          r += (lerp(168, 196, grElev) - r) * (grassland * 0.80);
          g += (lerp(178, 174, grElev) - g) * (grassland * 0.80);
          b += (lerp(114, 122, grElev) - b) * (grassland * 0.78);
        }
        if (thunder > 0.004) {
          const thElev = clamp((z - 1.0) * 0.55, 0, 1);
          r += (lerp(78, 112, thElev) - r) * (thunder * 0.84);
          g += (lerp(82, 112, thElev) - g) * (thunder * 0.84);
          b += (lerp(98, 136, thElev) - b) * (thunder * 0.84);
        }

        if (z > 2.65) {
          const pm = clamp((z - 2.65) / 0.45, 0, 1);
          r += (76 - r) * (pm * 0.72);
          g += (84 - g) * (pm * 0.70);
          b += (89 - b) * (pm * 0.64);
        }
        if (rd > 0.08) {
          r += (198 - r) * (rd * 0.65);
          g += (164 - g) * (rd * 0.65);
          b += (116 - b) * (rd * 0.65);
        }
        if (rv > 0.08 && z < 0.32) {
          const zFade = clamp((0.32 - z) / 0.18, 0, 1);
          const wr = rainforest > 0.35 ? 58 : 82;
          const wg = rainforest > 0.35 ? 148 : 114;
          const wb = rainforest > 0.35 ? 144 : 118;
          const wMix = rv * 0.88 * zFade;
          r += (wr - r) * wMix;
          g += (wg - g) * wMix;
          b += (wb - b) * wMix;
        }

        // 等高线陡崖暗棱 + 大陆投影
        const zx = mx + 1 < MACRO_W ? zMacro[idx + 1] : z;
        const zy = my + 1 < MACRO_H ? zMacro[idx + MACRO_W] : z;
        const edge = Math.hypot(zx - z, zy - z);
        if (edge > 0.16) {
          const k = clamp((edge - 0.16) * 2.2, 0, 0.52);
          r *= 1 - k;
          g *= 1 - k * 1.04;
          b *= 1 - k * 1.08;
        }
        const light = 1 - sh * 0.42;
        const off = idx * 4;
        data[off] = clamp(r * light, 14, 248);
        data[off + 1] = clamp(g * light, 14, 248);
        data[off + 2] = clamp(b * light, 14, 248);
        data[off + 3] = 255;
      }
    }
    octx.putImageData(img, 0, 0);
    overviewMs = performance.now() - tOv;
  }

  /** O(1) 双线性宏观阴影查询 */
  function sampleMacroShadow(wx, wy) {
    const fx = clamp(wx / GRID_MACRO, 0, MACRO_W - 1.001);
    const fy = clamp(wy / GRID_MACRO, 0, MACRO_H - 1.001);
    const x0 = fx | 0;
    const y0 = fy | 0;
    const tx = fx - x0;
    const ty = fy - y0;
    const i00 = y0 * MACRO_W + x0;
    const a = lerp(shadowMacro[i00], shadowMacro[i00 + 1], tx);
    const b = lerp(shadowMacro[i00 + MACRO_W], shadowMacro[i00 + MACRO_W + 1], tx);
    return lerp(a, b, ty);
  }

  /** O(1) 双线性生物群系权重查表（写入复用对象 out，零 GC 与 0 次 FBM！） */
  function sampleMacroBiome(wx, wy, out) {
    const fx = clamp(wx / GRID_MACRO, 0, MACRO_W - 1.001);
    const fy = clamp(wy / GRID_MACRO, 0, MACRO_H - 1.001);
    const x0 = fx | 0;
    const y0 = fy | 0;
    const tx = fx - x0;
    const ty = fy - y0;
    const w00 = (1 - tx) * (1 - ty) * (1 / 255);
    const w10 = tx * (1 - ty) * (1 / 255);
    const w01 = (1 - tx) * ty * (1 / 255);
    const w11 = tx * ty * (1 / 255);
    const ch = BIOME_CHANNEL_COUNT;
    const o00 = (y0 * MACRO_W + x0) * ch;
    const o10 = o00 + ch;
    const o01 = o00 + MACRO_W * ch;
    const o11 = o01 + ch;

    out.snow = biomePacked[o00] * w00 + biomePacked[o10] * w10 + biomePacked[o01] * w01 + biomePacked[o11] * w11;
    out.burnt = biomePacked[o00 + 1] * w00 + biomePacked[o10 + 1] * w10 + biomePacked[o01 + 1] * w01 + biomePacked[o11 + 1] * w11;
    out.citadel = biomePacked[o00 + 2] * w00 + biomePacked[o10 + 2] * w10 + biomePacked[o01 + 2] * w01 + biomePacked[o11 + 2] * w11;
    out.river = biomePacked[o00 + 3] * w00 + biomePacked[o10 + 3] * w10 + biomePacked[o01 + 3] * w01 + biomePacked[o11 + 3] * w11;
    out.danxia = biomePacked[o00 + 4] * w00 + biomePacked[o10 + 4] * w10 + biomePacked[o01 + 4] * w01 + biomePacked[o11 + 4] * w11;
    out.rainforest = biomePacked[o00 + 5] * w00 + biomePacked[o10 + 5] * w10 + biomePacked[o01 + 5] * w01 + biomePacked[o11 + 5] * w11;
    out.grassland = biomePacked[o00 + 6] * w00 + biomePacked[o10 + 6] * w10 + biomePacked[o01 + 6] * w01 + biomePacked[o11 + 6] * w11;
    out.thunder = biomePacked[o00 + 7] * w00 + biomePacked[o10 + 7] * w10 + biomePacked[o01 + 7] * w01 + biomePacked[o11 + 7] * w11;
    return out;
  }

  function sampleMacroZ(wx, wy) {
    const fx = clamp(wx / GRID_MACRO, 0, MACRO_W - 1.001);
    const fy = clamp(wy / GRID_MACRO, 0, MACRO_H - 1.001);
    const x0 = fx | 0;
    const y0 = fy | 0;
    const tx = fx - x0;
    const ty = fy - y0;
    const i00 = y0 * MACRO_W + x0;
    return lerp(
      lerp(zMacro[i00], zMacro[i00 + 1], tx),
      lerp(zMacro[i00 + MACRO_W], zMacro[i00 + MACRO_W + 1], tx),
      ty,
    );
  }

  return {
    width: MACRO_W,
    height: MACRO_H,
    gridStep: GRID_MACRO,
    zMacro,
    shadowMacro,
    riverMacro,
    roadMacro,
    biomePacked,
    regionCode,
    overviewCanvas,
    macroMs,
    overviewMs,
    memoryBytes: zMacro.byteLength + shadowMacro.byteLength + riverMacro.byteLength + roadMacro.byteLength + biomePacked.byteLength + regionCode.byteLength,
    sampleMacroZ,
    sampleMacroShadow,
    sampleMacroBiome,
  };
}
