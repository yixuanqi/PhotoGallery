// Phase 2 · Layer 0: 全大陆 32 px 宏观 LUT (1000 × 594) + 大陆级日照长阴影 + 5通道生物群系 + 1600×950 舆图画布
// 启动一次性构建（目标 < 180 ms，内存 ~9.5 MB + 6.1 MB 舆图画布），彻底消除 Layer 1 跨片阴影接缝与 Layer 2 FBM 瓶颈。

import { clamp, lerp } from '../core/math.js';
import {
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
  // 5 通道生物群系权重 Uint8 [snow, burnt, citadel, river, danxia]（仅 2.97 MB）
  const biomePacked = new Uint8Array(total * 5);
  const regionCode = new Uint8Array(total);

  const tmp = { z: 0, river: 0, road: 0, stone: 0 };
  const bwTmp = { snow: 0, burnt: 0, citadel: 0, river: 0, danxia: 0 };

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
      const bo = idx * 5;
      biomePacked[bo] = Math.round(bw.snow * 255);
      biomePacked[bo + 1] = Math.round(bw.burnt * 255);
      biomePacked[bo + 2] = Math.round(bw.citadel * 255);
      biomePacked[bo + 3] = Math.round(bw.river * 255);
      biomePacked[bo + 4] = Math.round(bw.danxia * 255);

      regionCode[idx] = resolveBasinAtPoint(wx, wy).code;
    }
  }

  // 第 2 遍：全大陆西北高空光线步进长阴影（跨 26 步 × 32 px ≈ 830 px，零瓦片边界接缝！）
  const sunStepX = -0.82;
  const sunStepY = -0.60;
  const sunStepZ = 0.088;
  for (let my = 0; my < MACRO_H; my++) {
    const rowOff = my * MACRO_W;
    for (let mx = 0; mx < MACRO_W; mx++) {
      const idx = rowOff + mx;
      const z0 = zMacro[idx];
      let occ = 0;
      let sx = mx;
      let sy = my;
      let sz = z0 + 0.06;
      for (let s = 1; s <= 18; s++) {
        sx += sunStepX;
        sy += sunStepY;
        sz += sunStepZ;
        const ix = sx | 0;
        const iy = sy | 0;
        if (ix < 0 || ix >= MACRO_W || iy < 0 || iy >= MACRO_H) break;
        const diff = zMacro[iy * MACRO_W + ix] - sz;
        if (diff > 0) {
          const v = clamp(diff * 2.2 * (1 - s / 22), 0, 1);
          if (v > occ) occ = v;
          if (occ >= 0.92) break;
        }
      }
      shadowMacro[idx] = occ;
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
        const bo = idx * 5;
        const snow = biomePacked[bo] * (1 / 255);
        const burnt = biomePacked[bo + 1] * (1 / 255);
        const citadel = biomePacked[bo + 2] * (1 / 255);
        const riverB = biomePacked[bo + 3] * (1 / 255);
        const danxia = biomePacked[bo + 4] * (1 / 255);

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
        if (rv > 0.08 && z < 0.25) {
          r += (82 - r) * (rv * 0.85);
          g += (114 - g) * (rv * 0.85);
          b += (118 - b) * (rv * 0.85);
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
    const o00 = (y0 * MACRO_W + x0) * 5;
    const o10 = o00 + 5;
    const o01 = o00 + MACRO_W * 5;
    const o11 = o01 + 5;

    out.snow = biomePacked[o00] * w00 + biomePacked[o10] * w10 + biomePacked[o01] * w01 + biomePacked[o11] * w11;
    out.burnt = biomePacked[o00 + 1] * w00 + biomePacked[o10 + 1] * w10 + biomePacked[o01 + 1] * w01 + biomePacked[o11 + 1] * w11;
    out.citadel = biomePacked[o00 + 2] * w00 + biomePacked[o10 + 2] * w10 + biomePacked[o01 + 2] * w01 + biomePacked[o11 + 2] * w11;
    out.river = biomePacked[o00 + 3] * w00 + biomePacked[o10 + 3] * w10 + biomePacked[o01 + 3] * w01 + biomePacked[o11 + 3] * w11;
    out.danxia = biomePacked[o00 + 4] * w00 + biomePacked[o10 + 4] * w10 + biomePacked[o01 + 4] * w01 + biomePacked[o11 + 4] * w11;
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
