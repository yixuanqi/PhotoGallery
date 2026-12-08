// Phase 5 · 优化 Step 1: 2D 手绘水墨地形核心像素烘焙器 + 1:1 矢量勾边皴擦精绘器
// - 陡崖立面逐行按真实插值海拔 zRow 重采样丹霞沉积岩层（含赭红/暖砂/青灰岩脉与竖向裂隙），彻底消灭竖向拉伸与规律黑点；
// - 逐行连续采样柔化长阴影 + 四点双线性采样道路/石板/河道/崖缘/崖脚，彻底消除 8 px 横向百叶窗条纹与锯齿泥糊；
// - 错缝手砌青石板 + 沙土羽化边，彻底取代正交机械网格；
// - 配套 paintChunkInkDetails() 在 1:1 (528×528) 离屏块上叠加焦墨崖唇勾边、斧劈短皴、东西侧崖立体岩阶、地表干裂、碎石与贴崖枯草（零运行时逐帧开销）。

import { clamp, hash1, lerp, smoothstep } from '../core/math.js';
import {
  BAKE_SCALE,
  CHUNK_PAD,
  CHUNK_PX,
  CLIFF_H,
  GRID_MACRO,
  HEIGHT_TILE_PX,
  MACRO_H,
  MACRO_W,
  WORLD_H,
  WORLD_W,
} from './continentSpec.js';

export const TERRAIN_STYLES = Object.freeze({
  A: {
    id: 'A', name: 'A 明度结构',
    tier: 1.0, shadow: 0.44, cool: 0.92, fog: 0.34, rim: 0.56, lip: 0.44,
    cliff: 1.00, strata: 1.05, joint: 1.0, grain: 1.0, paper: 0.32, sat: 1.00, warm: 0.00,
    ink: 0.0, mist: 1.0, poster: 0,
  },
  B: {
    id: 'B', name: 'B 水墨线描',
    tier: 0.85, shadow: 0.28, cool: 0.55, fog: 0.22, rim: 0.88, lip: 0.20,
    cliff: 0.92, strata: 0.55, joint: 1.45, grain: 0.5, paper: 0.58, sat: 0.52, warm: -0.02,
    ink: 1.0, mist: 0.65, poster: 0,
  },
  C: {
    id: 'C', name: 'C 暮色丹霞',
    tier: 1.18, shadow: 0.52, cool: 1.10, fog: 0.40, rim: 0.54, lip: 0.52,
    cliff: 1.06, strata: 1.25, joint: 1.05, grain: 0.85, paper: 0.18, sat: 1.28, warm: 0.04,
    ink: 0.0, mist: 1.35, poster: 0,
  },
  D: {
    id: 'D', name: 'D 扁平色块',
    tier: 1.30, shadow: 0.46, cool: 0.75, fog: 0.26, rim: 0.72, lip: 0.30,
    cliff: 1.14, strata: 0.32, joint: 0.35, grain: 0.0, paper: 0.08, sat: 1.10, warm: 0.00,
    ink: 0.6, mist: 0.8, poster: 1,
  },
  E: {
    id: 'E', name: 'E 玄墨领域',
    tier: 0.0, shadow: 0.0, cool: 0.0, fog: 0.0, rim: 1.0, lip: 0.0,
    cliff: 1.0, strata: 0.40, joint: 1.3, grain: 0.35, paper: 1.0, sat: 0.0, warm: 0.0,
    ink: 1.45, mist: 0.0, poster: 0, domain: true,
  },
});

// 预计算 256×256 严格周期无缝噪声 LUT（周期 P = 32，首尾 0 与 256 精确连续，彻底杜绝任何拼接缝！）
const NOISE_LUT_SIZE = 256;
const NOISE_LUT_MASK = NOISE_LUT_SIZE - 1;
const NOISE_LUT = new Float32Array(NOISE_LUT_SIZE * NOISE_LUT_SIZE);
{
  const PERIOD = 32;
  const grid = new Float32Array(PERIOD * PERIOD);
  let seed = 918273;
  for (let i = 0; i < grid.length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    grid[i] = (seed >>> 8) / 16777216;
  }
  const periodicNoise = (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const x0 = ((xi % PERIOD) + PERIOD) % PERIOD;
    const x1 = (x0 + 1) % PERIOD;
    const y0 = ((yi % PERIOD) + PERIOD) % PERIOD;
    const y1 = (y0 + 1) % PERIOD;
    const aa = grid[y0 * PERIOD + x0];
    const ba = grid[y0 * PERIOD + x1];
    const ab = grid[y1 * PERIOD + x0];
    const bb = grid[y1 * PERIOD + x1];
    const top = aa + (ba - aa) * u;
    const bot = ab + (bb - ab) * u;
    return top + (bot - top) * v;
  };
  for (let y = 0; y < NOISE_LUT_SIZE; y++) {
    const py = (y / NOISE_LUT_SIZE) * PERIOD;
    for (let x = 0; x < NOISE_LUT_SIZE; x++) {
      const px = (x / NOISE_LUT_SIZE) * PERIOD;
      NOISE_LUT[y * NOISE_LUT_SIZE + x] = periodicNoise(px, py);
    }
  }
}

/** 4 点双线性周期无缝采样（零拼接缝、零块状条纹） */
function fastNoise(x, y) {
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  const tx = x - fx;
  const ty = y - fy;
  const x0 = fx & NOISE_LUT_MASK;
  const y0 = fy & NOISE_LUT_MASK;
  const x1 = (x0 + 1) & NOISE_LUT_MASK;
  const y1 = (y0 + 1) & NOISE_LUT_MASK;
  const r0 = y0 << 8;
  const r1 = y1 << 8;
  const v00 = NOISE_LUT[r0 | x0];
  const v10 = NOISE_LUT[r0 | x1];
  const v01 = NOISE_LUT[r1 | x0];
  const v11 = NOISE_LUT[r1 | x1];
  const top = v00 + (v10 - v00) * tx;
  const bot = v01 + (v11 - v01) * tx;
  return top + (bot - top) * ty;
}

/**
 * 列主序专用噪声采样：列内 x 恒定，故 x 向四项（LUT 两列插值 top/bot）只与 y 单元有关。
 * 每个调用点缓存「当前 y 单元 -> top/bot」，y 单元不变时直接复用（低频噪声命中率 > 90%）。
 * 算术与 fastNoise 完全逐位一致（同一批 NOISE_LUT 取值、同一插值顺序）。
 * NX 布局：每调用点 6 个 double —— [y0Cache, top, bot, x0, x1, tx]
 */
const NOISE_SITES = 18;
const NOISE_STRIDE = 6;

function bindNoiseColumnX(NX, k, x) {
  const fx = Math.floor(x);
  const x0 = fx & NOISE_LUT_MASK;
  const b = k * NOISE_STRIDE;
  NX[b] = -1;
  NX[b + 3] = x0;
  NX[b + 4] = (x0 + 1) & NOISE_LUT_MASK;
  NX[b + 5] = x - fx;
}

function colNoise(NX, k, y) {
  const b = k * NOISE_STRIDE;
  const fy = Math.floor(y);
  const y0 = fy & NOISE_LUT_MASK;
  let top;
  let bot;
  if (y0 === NX[b]) {
    top = NX[b + 1];
    bot = NX[b + 2];
  } else {
    const y1 = (y0 + 1) & NOISE_LUT_MASK;
    const r0 = y0 << 8;
    const r1 = y1 << 8;
    const x0 = NX[b + 3];
    const x1 = NX[b + 4];
    const tx = NX[b + 5];
    const v00 = NOISE_LUT[r0 | x0];
    const v10 = NOISE_LUT[r0 | x1];
    const v01 = NOISE_LUT[r1 | x0];
    const v11 = NOISE_LUT[r1 | x1];
    top = v00 + (v10 - v00) * tx;
    bot = v01 + (v11 - v01) * tx;
    NX[b] = y0;
    NX[b + 1] = top;
    NX[b + 2] = bot;
  }
  const ty = y - fy;
  return top + (bot - top) * ty;
}

/** 细锐山脊裂纹噪声（返回值 0..1，1 = 细裂纹中心，绝不产生规律黑点阵！） */
function ridgeNoise(x, y) {
  const n = fastNoise(x, y);
  return 1.0 - Math.abs(n * 2.0 - 1.0);
}

/** 确定性 2D 单元格哈希 [0, 1) */
function cellHash(ix, iy, salt = 0) {
  let h = (Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263) + Math.imul(salt | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function gradeInto(r, g, b, S, snowWeight, outRgb) {
  const l = r * 0.299 + g * 0.587 + b * 0.114;
  r = l + (r - l) * S.sat;
  g = l + (g - l) * S.sat;
  b = l + (b - l) * S.sat;
  // Style C 雪山保护：snow > 0.45 自动衰减暖偏，确保北域雪山清冷洁白
  const warmScale = snowWeight > 0.45 ? Math.max(0, 1 - (snowWeight - 0.45) * 1.82) : 1.0;
  const wShift = S.warm * 112 * warmScale;
  r += wShift;
  b -= wShift;
  if (S.poster) {
    const q = 7;
    r = Math.round(r / q) * q;
    g = Math.round(g / q) * q;
    b = Math.round(b / q) * q;
  }
  outRgb[0] = clamp(r, 14, 248);
  outRgb[1] = clamp(g, 14, 248);
  outRgb[2] = clamp(b, 14, 248);
}

function computeGroundColor(wx, wy, z, road, stone, river, shadow, nx, ny, bw, rim, foot, S, NX, outRgb) {
  const grain = ((colNoise(NX, 0, wy * 0.58) - 0.5) * 5.2
    + (colNoise(NX, 1, wy * 0.16) - 0.5) * 8.5) * S.grain;
  const wash = ((colNoise(NX, 2, wy * 0.022 + 41) - 0.5) * 0.19
    + (colNoise(NX, 3, wy * 0.078 + 73) - 0.5) * 0.11) * (0.40 + 0.60 * S.grain);

  const hi = smoothstep(1.25, 2.02, z);
  const lo = smoothstep(0.85, 0.08, z);
  const T = S.tier;
  let r = lerp(204, 212 + 24 * T, hi);
  let g = lerp(180, 188 + 18 * T, hi);
  let b = lerp(142, 148 + 10 * T, hi);
  r = lerp(r, 152, lo * 0.62 * T);
  g = lerp(g, 150, lo * 0.58 * T);
  b = lerp(b, 142, lo * 0.52 * T);

  if (bw.danxia > 0.004) {
    const k = bw.danxia * 0.76;
    // 丹霞台地暖砂岩与微赭土晕染（取代死板单调纯黄！）
    const ochrePatch = smoothstep(0.32, 0.76, colNoise(NX, 4, wy * 0.044 + 11));
    const dr = lerp(224, 202, ochrePatch);
    const dg = lerp(190, 152, ochrePatch);
    const db = lerp(144, 112, ochrePatch);
    r += (dr - r) * k;
    g += (dg - g) * k;
    b += (db - b) * k;
  }
  if (bw.river > 0.004) {
    const k = bw.river;
    const silt = colNoise(NX, 5, wy * 0.052 + 19);
    r += (lerp(154, 174, silt) - r) * (k * 0.78);
    g += (lerp(148, 166, silt) - g) * (k * 0.72);
    b += (lerp(132, 146, silt) - b) * (k * 0.65);
  }
  if (bw.snow > 0.004) {
    const k = bw.snow;
    r += (228 - r) * (k * 0.88);
    g += (232 - g) * (k * 0.88);
    b += (233 - b) * (k * 0.90);
  }
  if (bw.burnt > 0.004) {
    const k = bw.burnt;
    r += (104 - r) * (k * 0.78);
    g += (93 - g) * (k * 0.78);
    b += (82 - b) * (k * 0.76);
  }
  if (bw.citadel > 0.004) {
    const k = bw.citadel;
    r += (114 - r) * (k * 0.75);
    g += (115 - g) * (k * 0.75);
    b += (118 - b) * (k * 0.72);
  }

  if (z > 2.55) {
    const peakM = smoothstep(2.55, 3.02, z);
    r += (74 - r) * (peakM * 0.72);
    g += (80 - g) * (peakM * 0.70);
    b += (84 - b) * (peakM * 0.64);
  }

  // 细腻风蚀砂岩水彩斑驳（取代低频闭合暗圈，保持平地干净透气且具手绘宣纸层次！）
  if (z > 0.35 && bw.snow < 0.55) {
    const speckle = (colNoise(NX, 6, wy * 0.28 + 23) - 0.5) * 10
      + (colNoise(NX, 7, wy * 0.16 + 5) - 0.5) * 7;
    const sk = (1 - bw.snow) * (1 - road * 0.70);
    r += speckle * sk;
    g += speckle * 0.88 * sk;
    b += speckle * 0.74 * sk;
  }

  // 古驿道与风蚀沙石路面（彻底废除砖墙砌缝感，改用自然夯土车辙 + 局部半埋沙中的散落踏石与柔和过渡！）
  if (road > 0.04 || stone > 0.06) {
    const edgeNoise = (colNoise(NX, 8, wy * 0.055) - 0.5) * 0.28;
    const wear = smoothstep(0.08, 0.88, Math.max(road, stone * 0.90) + edgeNoise);
    const rut = Math.sin(wy * 0.11 + colNoise(NX, 9, wy * 0.024) * 3.2) * 3.6;
    const roadGrain = (colNoise(NX, 10, wy * 0.34) - 0.5) * 9.0;
    // 夯土古道基色（与周围丹霞沙地和谐过渡，绝不突兀）
    let rr = 192 + rut + roadGrain;
    let rg = 158 + rut * 0.88 + roadGrain * 0.90;
    let rb = 118 + rut * 0.74 + roadGrain * 0.80;
    // 石阶/桥头区域：仅叠加半埋沙土中的自然青灰磨圆踏石斑块（零砖墙直线缝！）
    if (stone > 0.12) {
      const stMask = smoothstep(0.16, 0.82, stone + edgeNoise * 0.7);
      const slabN = colNoise(NX, 11, wy * 0.115 + 13);
      const slab = smoothstep(0.42, 0.68, slabN) * stMask;
      const stVar = (colNoise(NX, 12, wy * 0.04) - 0.5) * 14;
      rr = lerp(rr, 174 + stVar, slab * 0.62);
      rg = lerp(rg, 160 + stVar * 0.92, slab * 0.62);
      rb = lerp(rb, 138 + stVar * 0.85, slab * 0.62);
    }
    r = lerp(r, rr, wear * 0.72);
    g = lerp(g, rg, wear * 0.72);
    b = lerp(b, rb, wear * 0.72);
  } else if (bw.danxia > 0.25 && z > 0.65) {
    // 丹霞台地风蚀沙纹与细石肌理
    const ripple = Math.sin(wx * 0.015 + wy * 0.040 + colNoise(NX, 13, wy * 0.018) * 4.4) * 5.2 * bw.danxia;
    r += ripple;
    g += ripple * 0.86;
    b += ripple * 0.68;
  }

  if (river > 0.05 && z < 0.25) {
    const wM = smoothstep(0.05, 0.55, river);
    const wave = Math.sin(wx * 0.045 + wy * 0.03 + colNoise(NX, 14, wy * 0.03) * 2.4) * 7;
    r = lerp(r, 78 + wave * 0.4, wM * 0.88);
    g = lerp(g, 108 + wave * 0.5, wM * 0.88);
    b = lerp(b, 112 + wave * 0.6, wM * 0.88);
  }

  const hill = clamp(-nx * 19 - ny * 16, -0.34, 0.28);
  const altTint = clamp((z - 1.0) * 0.075, -0.11, 0.13);
  const sh = clamp(shadow * 1.18, 0, 1);
  const light = (1.0 + hill * 0.60 + altTint) * (1 + wash) * (1 - sh * S.shadow);

  r = r * light + grain;
  g = g * light + grain * 0.94;
  b = b * light + grain * 0.84;

  const cool = clamp(sh * S.cool, 0, 1);
  r = lerp(r, r * 0.85, cool * 0.72);
  b = lerp(b, b * 1.05, cool * 0.72);

  // 低谷暖青烟岚（保留谷底岩石纹理与远景层次，绝不糊成一片死灰！）
  const valleyFog = smoothstep(0.92, -0.05, z) * S.fog * 0.66;
  if (valleyFog > 0.01) {
    const valleyTex = (colNoise(NX, 15, wy * 0.055) - 0.5) * 18;
    r = lerp(r, 148 + valleyTex, valleyFog);
    g = lerp(g, 152 + valleyTex * 0.9, valleyFog);
    b = lerp(b, 146 + valleyTex * 0.75, valleyFog);
  }

  if (foot > 0.02) {
    const talus = smoothstep(0.10, 0.75, foot);
    const peb = colNoise(NX, 16, wy * 0.75);
    const darkSlope = 1 - smoothstep(0.28, 1.0, foot) * 0.30;
    r = lerp(r, 138 + peb * 26, talus * 0.48) * darkSlope;
    g = lerp(g, 114 + peb * 20, talus * 0.48) * darkSlope;
    b = lerp(b, 96 + peb * 16, talus * 0.48) * darkSlope;
  }

  if (rim > 0.02) {
    const lip = smoothstep(0.10, 0.56, rim) * (1 - road * 0.65);
    const ink = smoothstep(0.58, 0.95, rim) * (1 - road * 0.75);
    const edgeTex = colNoise(NX, 17, wy * 0.62);
    r = lerp(r, 232 + edgeTex * 14, lip * S.lip);
    g = lerp(g, 206 + edgeTex * 12, lip * S.lip);
    b = lerp(b, 168 + edgeTex * 8, lip * S.lip);
    const k = 1 - ink * Math.min(0.68, S.rim * 1.05);
    r *= k;
    g *= k;
    b *= k;
  }

  gradeInto(r, g, b, S, bw.snow, outRgb);
}

/**
 * 丹霞/雪崖/玄岩立面逐行高精度岩层着色器：
 * - 多频扭曲沉积岩层（赭红/暖砂/焦褐 + 天然青灰矿脉夹层），彻底告别糊泥和规律黑点；
 * - 细锐锯齿竖向裂隙（ridgeNoise）+ 斜向斧劈岩面明暗，逐像素随真实海拔 zRow 演化！
 */
function computeRockFaceColor(x, y, z, nx, ny, shadow, biome, rim, foot, S, outRgb) {
  const warp1 = (fastNoise(x * 0.028 + 13, y * 0.032 + 7) - 0.5) * 1.15;
  const warp2 = (fastNoise(x * 0.095 + 31, z * 4.5 + 19) - 0.5) * 0.34;
  const warm = biome.danxia;
  const dk = 2.0 - S.cliff;

  // 多层沉积岩色带（随真实海拔 z 逐行变化，绝不竖向拉伸！）
  const strataCoord = z * 5.6 + warp1 * 0.95 + warp2;
  const bandId = Math.floor(strataCoord);
  const bf = strataCoord - bandId;
  const bandSeed = hash1(bandId * 13.7 + 5.1);
  // 层间细锐暗缝
  const seam = smoothstep(0.11, 0.0, bf) + smoothstep(0.90, 1.0, bf);

  // 基色：丹霞赭红 / 暖黄砂岩 / 偶见青灰矿脉夹层（极大提升手绘地质质感！）
  let r = (148 + warm * 38) * dk;
  let g = (102 - warm * 6) * dk;
  let b = (76 - warm * 14) * dk;

  if (warm > 0.25 && biome.snow < 0.45) {
    if (bandSeed < 0.16) {
      // 极克制的浅褐灰岩夹层（与丹霞暖红自然融合，绝不跳脱发青！）
      r = lerp(r, 142, warm * 0.42);
      g = lerp(g, 120, warm * 0.42);
      b = lerp(b, 102, warm * 0.42);
    } else if (bandSeed < 0.58) {
      // 暖赭砂岩亮层
      r = lerp(r, 198, warm * 0.52);
      g = lerp(g, 138, warm * 0.52);
      b = lerp(b, 94, warm * 0.52);
    } else if (bandSeed > 0.78) {
      // 沉稳赤褐暗层
      r = lerp(r, 136, warm * 0.56);
      g = lerp(g, 76, warm * 0.56);
      b = lerp(b, 54, warm * 0.56);
    }
  }

  if (biome.snow > 0.04) {
    r = lerp(r, 118 + bandSeed * 36, biome.snow * 0.88);
    g = lerp(g, 132 + bandSeed * 32, biome.snow * 0.88);
    b = lerp(b, 144 + bandSeed * 28, biome.snow * 0.88);
  }
  const darkRock = Math.max(biome.burnt, biome.citadel);
  if (darkRock > 0.04) {
    r = lerp(r, 82 + bandSeed * 24, darkRock * 0.85);
    g = lerp(g, 78 + bandSeed * 20, darkRock * 0.85);
    b = lerp(b, 74 + bandSeed * 18, darkRock * 0.85);
  }

  // 非周期竖向断层裂隙（用扭曲 ridgeNoise 替代旧周期点阵！）
  const crackX = x * 0.072 + warp1 * 1.9 + z * 0.85;
  const crackY = z * 1.45 + y * 0.012;
  const vertCrack = smoothstep(0.84, 0.975, ridgeNoise(crackX, crackY));
  const fineCrack = smoothstep(0.88, 0.985, ridgeNoise(x * 0.19 - warp2 * 4, z * 4.2));

  // 斜向斧劈块面明暗（给东西侧崖与正面悬崖提供立体棱角！）
  const facetCoord = x * 0.022 + z * 0.92 + warp1 * 0.65;
  const ff = facetCoord - Math.floor(facetCoord);
  const facet = smoothstep(0.05, 0.42, ff) - smoothstep(0.56, 0.95, ff) - 0.36;

  // 方向光照：强化东西侧崖受光面（nx < 0 迎西北光）与背光面（nx > 0 沉暗）对比
  const normalLength = Math.hypot(nx, ny, 0.015);
  let light = 0.94 + (-nx * 0.28 + ny * 0.14) / normalLength
    - clamp(shadow * 1.15, 0, 1) * 0.26 * (S.shadow / 0.46);
  const microGrain = (fastNoise(x * 0.55, z * 28.0) - 0.5) * 14 * S.grain;

  const pigment = ((bandSeed - 0.5) * 22 - seam * 24 + facet * 20) * S.strata
    - (vertCrack * 46 + fineCrack * 24) * S.joint;
  r = r * light + pigment + microGrain;
  g = g * light + pigment * 0.88 + microGrain * 0.9;
  b = b * light + pigment * 0.78 + microGrain * 0.8;

  // 崖脚轻微烟岚与阴影沉底
  const fog = smoothstep(0.45, 1.0, foot) * 0.20 * (S.fog / 0.40);
  r = lerp(r, 134, fog);
  g = lerp(g, 136, fog);
  b = lerp(b, 132, fog);

  gradeInto(r, g, b, S, biome.snow, outRgb);
}

/** Style E「玄墨领域」单点/逐行着色函数（素白宣纸 + 斧劈皴 + 避路浓黑等高线） */
function computeDomainColor(wx, wy, z, slope, road, stone, river, rim, isCliffSpan, outRgb) {
  const paperGrain = (fastNoise(wx * 0.45, wy * 0.45) - 0.5) * 7.5;
  let pr = 245 + paperGrain;
  let pg = 241 + paperGrain * 0.96;
  let pb = 230 + paperGrain * 0.88;
  const rockE = isCliffSpan ? 1.0 : smoothstep(0.011, 0.036, slope) * (1 - stone * 0.92);
  if (rockE > 0) {
    const hatch = smoothstep(0.56, 0.86, ridgeNoise(wx * 0.12 + z * 3.8, z * 4.5 + wy * 0.015));
    const strataLine = smoothstep(0.10, 0.0, (z * 4.8) - Math.floor(z * 4.8));
    const shade = rockE * clamp(0.10 + hatch * 0.52 + strataLine * 0.35, 0, 0.85);
    pr = lerp(pr, 20, shade);
    pg = lerp(pg, 18, shade);
    pb = lerp(pb, 16, shade);
  }
  const rimInk = smoothstep(0.66, 0.94, rim) * clamp(1 - road * 0.85, 0, 1);
  if (rimInk > 0.02) {
    pr = lerp(pr, 17, rimInk * 0.88);
    pg = lerp(pg, 15, rimInk * 0.88);
    pb = lerp(pb, 13, rimInk * 0.88);
  }
  if (river > 0.25 && z < 0.28) {
    const rip = smoothstep(0.66, 0.84, fastNoise(wx * 0.055, wy * 0.22));
    const wk = river * (0.06 + rip * 0.22);
    pr = lerp(pr, 38, wk);
    pg = lerp(pg, 36, wk);
    pb = lerp(pb, 34, wk);
  }
  if (slope > 0.0032 && !isCliffSpan) {
    const roadAvoid = clamp(1 - road, 0, 1);
    const majorE = Math.abs(z - Math.round(z)) < 0.048;
    const halfE = Math.abs(z * 2 - Math.round(z * 2)) < 0.040;
    if (majorE || halfE) {
      const kE = (majorE ? 0.88 : 0.42) * roadAvoid;
      pr = lerp(pr, 17, kE);
      pg = lerp(pg, 15, kE);
      pb = lerp(pb, 13, kE);
    }
  }
  outRgb[0] = clamp(pr, 14, 248);
  outRgb[1] = clamp(pg, 14, 248);
  outRgb[2] = clamp(pb, 14, 248);
}

/**
 * 烘焙单个 512 px（含 8 px 出血边）2.5D 列投影视觉分块数据 + 稀疏矢量描线锚点
 * @returns {{ cx, cy, bw, bh, scrX0, scrY0, rgba: Uint8ClampedArray, srcY: Uint16Array, bakeMs: number, inkFeatures: object }}
 */
/**
 * 计算一组视觉分块在烘焙时必然触及的 Layer 1 高度片矩形（与 bakeVisualChunkData 的取片范围同源）。
 * Layer 1 容量预留与压测共用，避免按视口估算时漏算出血边与崖壁抬升行。
 */
export function computeHeightTileSpanForChunks(cx0, cx1, cy0, cy1) {
  const fullSize = CHUNK_PX + CHUNK_PAD * 2;
  const maxLiftPx = Math.ceil(3.3 * CLIFF_H) + 16;
  const scrX0 = cx0 * CHUNK_PX - CHUNK_PAD;
  const scrY0 = cy0 * CHUNK_PX - CHUNK_PAD;
  const scrX1 = cx1 * CHUNK_PX - CHUNK_PAD + fullSize;
  const scrY1 = cy1 * CHUNK_PX - CHUNK_PAD + fullSize;
  const wyStart = Math.max(0, Math.floor(scrY0 - 16));
  const wyEnd = Math.min(WORLD_H - 1, Math.ceil(scrY1 + maxLiftPx));
  const txMin = clamp(Math.floor(Math.max(0, scrX0) / HEIGHT_TILE_PX), 0, 31);
  const txMax = clamp(Math.floor(Math.min(WORLD_W - 1, scrX1) / HEIGHT_TILE_PX), 0, 31);
  const tyMin = clamp(Math.floor(wyStart / HEIGHT_TILE_PX), 0, 18);
  const tyMax = clamp(Math.floor(wyEnd / HEIGHT_TILE_PX), 0, 18);
  return {
    txMin,
    txMax,
    tyMin,
    tyMax,
    wyStart,
    wyEnd,
    count: (txMax - txMin + 1) * (tyMax - tyMin + 1),
  };
}

export function bakeVisualChunkData(cx, cy, {
  macroLut,
  heightCache,
  styleId = 'C',
  showContours = false,
}) {
  const t0 = performance.now();
  const S = TERRAIN_STYLES[styleId] || TERRAIN_STYLES.C;
  const fullSize = CHUNK_PX + CHUNK_PAD * 2; // 528
  const bw = fullSize / BAKE_SCALE;          // 264
  const bh = fullSize / BAKE_SCALE;          // 264

  const rgba = new Uint8ClampedArray(bw * bh * 4);
  const srcY = new Uint16Array(bw * bh);

  const scrX0 = cx * CHUNK_PX - CHUNK_PAD;
  const scrY0 = cy * CHUNK_PX - CHUNK_PAD;

  const { txMin, txMax, tyMin, tyMax, wyStart, wyEnd } = computeHeightTileSpanForChunks(cx, cx, cy, cy);
  const nTx = txMax - txMin + 1;
  const nTy = tyMax - tyMin + 1;

  const tileGrid = [];
  let maxTileZ = 1.2;
  let minTileZ = 99;
  const colMinZ = new Float64Array(nTx);
  const colMaxZ = new Float64Array(nTx);
  for (let ix = 0; ix < nTx; ix++) {
    colMinZ[ix] = 99;
    colMaxZ[ix] = 1.2;
  }
  for (let ty = tyMin; ty <= tyMax; ty++) {
    const row = [];
    for (let tx = txMin; tx <= txMax; tx++) {
      const ix = tx - txMin;
      const t = heightCache.getTile(tx, ty);
      if (t.maxZ > maxTileZ) maxTileZ = t.maxZ;
      if (Number.isFinite(t.minZ) && t.minZ < minTileZ) minTileZ = t.minZ;
      if (t.maxZ > colMaxZ[ix]) colMaxZ[ix] = t.maxZ;
      if (Number.isFinite(t.minZ) && t.minZ < colMinZ[ix]) colMinZ[ix] = t.minZ;
      row.push(t);
    }
    tileGrid.push(row);
  }
  const tightWyStart = minTileZ > 0.1 && minTileZ < 90
    ? Math.max(wyStart, Math.floor(scrY0 + Math.floor(minTileZ * CLIFF_H) - 16))
    : wyStart;
  const tightWyEnd = Math.min(wyEnd, Math.ceil(scrY0 + fullSize + Math.ceil(maxTileZ * CLIFF_H) + 14));

  const bwObj = { snow: 0, burnt: 0, citadel: 0, river: 0, danxia: 0 };
  const colRgb = new Float64Array(3);
  const faceRgb = new Float64Array(3);
  const rowRgb = new Float64Array(3);
  const prevRgb = new Float64Array(3);

  // 记录稀疏 1:1 矢量勾边与皴擦特征点（仅在列扫描顺便收集，几乎零开销）
  const rimSpans = [];    // [localX1, localY1, z, nx, ny, strength]
  const cliffSpans = [];  // [localX1, topY1, botY1, topZ, botZ, nx, snow]
  const sideCliffs = [];  // [localX1, localY1, z, nx, slope, snow]

  const NX = new Float64Array(NOISE_SITES * NOISE_STRIDE);
  const shadowMacro = macroLut.shadowMacro;
  const biomePacked = macroLut.biomePacked;
  const macroRowSpan = MACRO_W * 5;
  const macroMaxFx = MACRO_W - 1.001;
  const macroMaxFy = MACRO_H - 1.001;
  const lastSeqWy = tightWyStart + Math.floor((tightWyEnd - tightWyStart) / BAKE_SCALE) * BAKE_SCALE;

  for (let px = 0; px < bw; px++) {
    const wx = clamp(scrX0 + px * BAKE_SCALE, 0, WORLD_W - 1.001);
    const txIdx = clamp(((wx / HEIGHT_TILE_PX) | 0) - txMin, 0, nTx - 1);
    const localX1 = px * BAKE_SCALE;

    // 按列收紧扫描行范围：上界以下必然 py < 0、下界以上必然 py >= bh，均命中早退分支。
    // 序列奇偶与原全量扫描严格一致（步长 BAKE_SCALE），前缀只保留最后一次求值以复原状态。
    const cMinZ = colMinZ[txIdx];
    const cMaxZ = colMaxZ[txIdx];
    const colTarget = cMinZ > 0.1 && cMinZ < 90
      ? Math.max(wyStart, Math.floor(scrY0 + Math.floor(cMinZ * CLIFF_H) - 16))
      : wyStart;
    const wyFirst = colTarget >= tightWyStart
      ? tightWyStart + Math.floor((colTarget - tightWyStart) / BAKE_SCALE) * BAKE_SCALE
      : tightWyStart;
    const colThr = scrY0 + fullSize + cMaxZ * CLIFF_H;
    let wyLast = tightWyStart + Math.ceil((colThr - tightWyStart) / BAKE_SCALE) * BAKE_SCALE;
    if (wyLast > lastSeqWy) wyLast = lastSeqWy;

    // Layer 0 宏观 LUT 的列内不变量（x 向钳制 / 单元 / 插值权重）
    const mfx = clamp(wx / GRID_MACRO, 0, macroMaxFx);
    const mx0 = mfx | 0;
    const mtx = mfx - mx0;
    const mOmt = 1 - mtx;
    // 噪声调用点的列内 x 不变量（列切换时重绑；y 单元缓存随之失效）
    bindNoiseColumnX(NX, 0, wx * 0.58);
    bindNoiseColumnX(NX, 1, wx * 0.16);
    bindNoiseColumnX(NX, 2, wx * 0.022 + 17);
    bindNoiseColumnX(NX, 3, wx * 0.078 + 9);
    bindNoiseColumnX(NX, 4, wx * 0.036 + 5);
    bindNoiseColumnX(NX, 5, wx * 0.052 + 3);
    bindNoiseColumnX(NX, 6, wx * 0.28 + 11);
    bindNoiseColumnX(NX, 7, wx * 0.11 + 37);
    bindNoiseColumnX(NX, 8, wx * 0.055);
    bindNoiseColumnX(NX, 9, wx * 0.024);
    bindNoiseColumnX(NX, 10, wx * 0.34);
    bindNoiseColumnX(NX, 11, wx * 0.095 + 7);
    bindNoiseColumnX(NX, 12, wx * 0.04);
    bindNoiseColumnX(NX, 13, wx * 0.018);
    bindNoiseColumnX(NX, 14, wx * 0.03);
    bindNoiseColumnX(NX, 15, wx * 0.038);
    bindNoiseColumnX(NX, 16, wx * 0.75);
    bindNoiseColumnX(NX, 17, wx * 0.62);

    let prevPy = null;
    let prevZ = 0;
    let hasPrev = false;
    let biomeStep = 0;
    let lastRimPy = -999;
    let lastSidePy = -999;

    // 高度片字段与列内不变量（按片缓存，仅跨片时刷新）
    let curTile = null;
    let curDim = 0;
    let curGy0 = 0;
    let curLx = 0;
    let curTxFrac = 0;
    let fZ = null;
    let fNx = null;
    let fNy = null;
    let fRd = null;
    let fSt = null;
    let fRv = null;
    let fRm = null;
    let fFt = null;

    let wy = wyFirst;
    if (wyFirst > tightWyStart) {
      // 被跳过的前缀行只写入 prevPy / prevZ / hasPrev，只需保留最后一次求值
      wy = wyFirst - BAKE_SCALE;
      const tile = tileGrid[clamp(((wy / HEIGHT_TILE_PX) | 0) - tyMin, 0, nTy - 1)][txIdx];
      const dim = tile.dim;
      const fx = wx * 0.25 - tile.gx0;
      const fy = wy * 0.25 - tile.gy0;
      const lx = fx < 1 ? 1 : fx > dim - 3 ? dim - 3 : (fx | 0);
      const ly = fy < 1 ? 1 : fy > dim - 3 ? dim - 3 : (fy | 0);
      const txFrac = fx - lx;
      const tyFrac = fy - ly;
      const i00 = ly * dim + lx;
      const zf = tile.fieldZ;
      const z0 = zf[i00] + (zf[i00 + 1] - zf[i00]) * txFrac;
      const z1 = zf[i00 + dim] + (zf[i00 + dim + 1] - zf[i00 + dim]) * txFrac;
      const z = z0 + (z1 - z0) * tyFrac;
      prevPy = Math.floor((wy - z * CLIFF_H - scrY0) * 0.5);
      prevZ = z;
      hasPrev = false;
      wy = wyFirst;
    }

    for (; wy <= wyLast; wy += BAKE_SCALE) {
      const tile = tileGrid[clamp(((wy / HEIGHT_TILE_PX) | 0) - tyMin, 0, nTy - 1)][txIdx];
      if (tile !== curTile) {
        curTile = tile;
        curDim = tile.dim;
        curGy0 = tile.gy0;
        const fx = wx * 0.25 - tile.gx0;
        curLx = fx < 1 ? 1 : fx > curDim - 3 ? curDim - 3 : (fx | 0);
        curTxFrac = fx - curLx;
        fZ = tile.fieldZ;
        fNx = tile.fieldNx;
        fNy = tile.fieldNy;
        fRd = tile.fieldRoad;
        fSt = tile.fieldStone;
        fRv = tile.fieldRiver;
        fRm = tile.fieldRim;
        fFt = tile.fieldFoot;
      }
      const dim = curDim;
      const txFrac = curTxFrac;
      const fy = wy * 0.25 - curGy0;
      const ly = fy < 1 ? 1 : fy > dim - 3 ? dim - 3 : (fy | 0);
      const tyFrac = fy - ly;
      const i00 = ly * dim + curLx;
      const i10 = i00 + 1;
      const i01 = i00 + dim;
      const i11 = i01 + 1;

      const z0 = fZ[i00] + (fZ[i10] - fZ[i00]) * txFrac;
      const z1 = fZ[i01] + (fZ[i11] - fZ[i01]) * txFrac;
      const z = z0 + (z1 - z0) * tyFrac;
      const py = Math.floor((wy - z * CLIFF_H - scrY0) * 0.5);

      if (((prevPy === null || prevPy < 0) && py < 0) || (prevPy !== null && prevPy >= bh && py >= bh)) {
        prevPy = py;
        prevZ = z;
        hasPrev = false;
        continue;
      }

      const nx0 = fNx[i00] + (fNx[i10] - fNx[i00]) * txFrac;
      const nx1 = fNx[i01] + (fNx[i11] - fNx[i01]) * txFrac;
      const nx = nx0 + (nx1 - nx0) * tyFrac;
      const ny0 = fNy[i00] + (fNy[i10] - fNy[i00]) * txFrac;
      const ny1 = fNy[i01] + (fNy[i11] - fNy[i01]) * txFrac;
      const ny = ny0 + (ny1 - ny0) * tyFrac;
      const slope = Math.sqrt(nx * nx + ny * ny);

      // 全通道四点双线性采样（彻底消除道路、石板、崖缘与崖脚的 4px 锯齿块！）
      const omt = 1 - tyFrac;
      const road = (fRd[i00] + (fRd[i10] - fRd[i00]) * txFrac) * omt
        + (fRd[i01] + (fRd[i11] - fRd[i01]) * txFrac) * tyFrac;
      const stone = (fSt[i00] + (fSt[i10] - fSt[i00]) * txFrac) * omt
        + (fSt[i01] + (fSt[i11] - fSt[i01]) * txFrac) * tyFrac;
      const river = (fRv[i00] + (fRv[i10] - fRv[i00]) * txFrac) * omt
        + (fRv[i01] + (fRv[i11] - fRv[i01]) * txFrac) * tyFrac;
      const rim = (fRm[i00] + (fRm[i10] - fRm[i00]) * txFrac) * omt
        + (fRm[i01] + (fRm[i11] - fRm[i01]) * txFrac) * tyFrac;
      const foot = (fFt[i00] + (fFt[i10] - fFt[i00]) * txFrac) * omt
        + (fFt[i01] + (fFt[i11] - fFt[i01]) * txFrac) * tyFrac;

      // 逐行连续采样柔化长阴影（彻底消灭 8 px 横向百叶窗条纹！）
      // 与 macroLut.sampleMacroShadow / sampleMacroBiome 算术完全一致，仅把列内不变的 x 向项提到循环外
      const mfy = clamp(wy / GRID_MACRO, 0, macroMaxFy);
      const my0 = mfy | 0;
      const mty = mfy - my0;
      const mi00 = my0 * MACRO_W + mx0;
      const shA = shadowMacro[mi00] + (shadowMacro[mi00 + 1] - shadowMacro[mi00]) * mtx;
      const shB = shadowMacro[mi00 + MACRO_W] + (shadowMacro[mi00 + MACRO_W + 1] - shadowMacro[mi00 + MACRO_W]) * mtx;
      const shadow = shA + (shB - shA) * mty;
      if ((biomeStep & 1) === 0) {
        const mOmy = 1 - mty;
        const w00 = mOmt * mOmy * (1 / 255);
        const w10 = mtx * mOmy * (1 / 255);
        const w01 = mOmt * mty * (1 / 255);
        const w11 = mtx * mty * (1 / 255);
        const o00 = mi00 * 5;
        const o10 = o00 + 5;
        const o01 = o00 + macroRowSpan;
        const o11 = o01 + 5;
        bwObj.snow = biomePacked[o00] * w00 + biomePacked[o10] * w10 + biomePacked[o01] * w01 + biomePacked[o11] * w11;
        bwObj.burnt = biomePacked[o00 + 1] * w00 + biomePacked[o10 + 1] * w10 + biomePacked[o01 + 1] * w01 + biomePacked[o11 + 1] * w11;
        bwObj.citadel = biomePacked[o00 + 2] * w00 + biomePacked[o10 + 2] * w10 + biomePacked[o01 + 2] * w01 + biomePacked[o11 + 2] * w11;
        bwObj.river = biomePacked[o00 + 3] * w00 + biomePacked[o10 + 3] * w10 + biomePacked[o01 + 3] * w01 + biomePacked[o11 + 3] * w11;
        bwObj.danxia = biomePacked[o00 + 4] * w00 + biomePacked[o10 + 4] * w10 + biomePacked[o01 + 4] * w01 + biomePacked[o11 + 4] * w11;
      }
      biomeStep += 1;

      if (S.domain) {
        computeDomainColor(wx, wy, z, slope, road, stone, river, rim, false, colRgb);
      } else {
        computeGroundColor(wx, wy, z, road, stone, river, shadow, nx, ny, bwObj, rim, foot, S, NX, colRgb);
        // 正向陡崖 + 东西向侧崖统一立面岩化（解决侧崖 2px 锯齿细缝！）
        const sideSlope = Math.abs(nx);
        const rock = Math.max(
          smoothstep(0.009, 0.030, slope),
          smoothstep(0.013, 0.028, sideSlope) * 0.96,
        ) * (1 - stone * 0.90);
        if (rock > 0.01) {
          computeRockFaceColor(wx, wy, z, nx, ny, shadow, bwObj, rim, foot, S, faceRgb);
          colRgb[0] = lerp(colRgb[0], faceRgb[0], rock);
          colRgb[1] = lerp(colRgb[1], faceRgb[1], rock);
          colRgb[2] = lerp(colRgb[2], faceRgb[2], rock);
        }
      }

      if (showContours && slope > 0.0025) {
        const major = Math.abs(z - Math.round(z)) < 0.055;
        const minor = Math.abs(z * 4 - Math.round(z * 4)) < 0.055;
        if (major || minor) {
          const k = major ? 0.72 : 0.40;
          colRgb[0] = lerp(colRgb[0], major ? 155 : 117, k);
          colRgb[1] = lerp(colRgb[1], major ? 66 : 95, k);
          colRgb[2] = lerp(colRgb[2], major ? 44 : 76, k);
        }
      }

      if (!S.domain && S.ink > 0 && slope > 0.004) {
        if (Math.abs(z - Math.round(z)) < 0.05) {
          const k = 0.58 * S.ink * clamp(1 - road, 0, 1);
          if (k > 0.01) {
            colRgb[0] = lerp(colRgb[0], 52, k);
            colRgb[1] = lerp(colRgb[1], 46, k);
            colRgb[2] = lerp(colRgb[2], 40, k);
          }
        }
      }

      const last = prevPy === null ? py : prevPy;
      const firstRow = Math.max(0, Math.min(last, py));
      const endRow = Math.min(bh - 1, Math.max(last, py));
      const pr0 = hasPrev ? prevRgb[0] : colRgb[0];
      const pr1 = hasPrev ? prevRgb[1] : colRgb[1];
      const pr2 = hasPrev ? prevRgb[2] : colRgb[2];
      const span = py - last;
      const absSpan = span < 0 ? -span : span;

      // === 核心突破：当列投影跨越垂直陡崖（absSpan >= 2 且向南跌落）时，逐行按真实海拔 zRow 重算岩层！ ===
      const isSouthCliffDrop = hasPrev && span >= 2 && (prevZ - z > 0.022) && stone < 0.55;
      if (isSouthCliffDrop) {
        for (let row = firstRow; row <= endRow; row++) {
          const t = (row - last) / span;
          const zRow = prevZ + (z - prevZ) * t;
          const wyRow = wy - (1 - t) * BAKE_SCALE;
          const pixel = row * bw + px;
          const off = pixel * 4;
          if (S.domain) {
            computeDomainColor(wx, wyRow, zRow, Math.max(slope, 0.045), 0, 0, 0, t < 0.08 ? 0.9 : 0, true, rowRgb);
          } else {
            // 崖顶亮唇(t<0.10)与崖脚暗角(t>0.86)自然过渡，中间逐像素真沉积岩层，零拉伸！
            computeRockFaceColor(wx, wyRow, zRow, nx, Math.min(ny, -0.032), shadow, bwObj, t < 0.14 ? 1 - t / 0.14 : 0, t > 0.80 ? (t - 0.80) / 0.20 : 0, S, rowRgb);
            if (t < 0.09) {
              const lipK = 1 - t / 0.09;
              rowRgb[0] = lerp(rowRgb[0], pr0, lipK * 0.72);
              rowRgb[1] = lerp(rowRgb[1], pr1, lipK * 0.72);
              rowRgb[2] = lerp(rowRgb[2], pr2, lipK * 0.72);
            } else if (t > 0.88) {
              const ftK = (t - 0.88) / 0.12;
              rowRgb[0] = lerp(rowRgb[0], colRgb[0], ftK * 0.55);
              rowRgb[1] = lerp(rowRgb[1], colRgb[1], ftK * 0.55);
              rowRgb[2] = lerp(rowRgb[2], colRgb[2], ftK * 0.55);
            }
          }
          rgba[off] = rowRgb[0];
          rgba[off + 1] = rowRgb[1];
          rgba[off + 2] = rowRgb[2];
          rgba[off + 3] = 255;
          srcY[pixel] = Math.max(0, Math.min(65535, Math.round(wyRow)));
        }
        // 每 6px 水平间隔记录一段垂直崖面供 1:1 矢量斧劈裂隙层精绘
        if ((px & 3) === 0 && absSpan >= 4 && endRow > firstRow + 2) {
          cliffSpans.push(localX1, firstRow * BAKE_SCALE, endRow * BAKE_SCALE, prevZ, z, nx, bwObj.snow);
        }
      } else {
        for (let row = firstRow; row <= endRow; row++) {
          const t = span === 0 ? 1 : (row - last) / span;
          const pixel = row * bw + px;
          const off = pixel * 4;
          rgba[off] = pr0 + (colRgb[0] - pr0) * t;
          rgba[off + 1] = pr1 + (colRgb[1] - pr1) * t;
          rgba[off + 2] = pr2 + (colRgb[2] - pr2) * t;
          rgba[off + 3] = 255;
          srcY[pixel] = Math.max(0, Math.min(65535, Math.round(wy - (1 - t) * BAKE_SCALE)));
        }
      }

      // 收集稀疏崖唇勾边与东西侧崖锚点（供 1:1 528×528 矢量水墨层精准描骨！）
      if ((px & 1) === 0 && py >= 1 && py < bh - 1) {
        if (rim > 0.62 && road < 0.35 && stone < 0.45 && py - lastRimPy >= 2) {
          rimSpans.push(localX1, py * BAKE_SCALE, z, nx, ny, rim);
          lastRimPy = py;
        }
        if ((px & 3) === 0 && Math.abs(nx) > 0.028 && slope > 0.032 && Math.abs(ny) < 0.024 && stone < 0.30 && py - lastSidePy >= 5) {
          sideCliffs.push(localX1, py * BAKE_SCALE, z, nx, slope, bwObj.snow);
          lastSidePy = py;
        }
      }

      prevPy = py;
      prevZ = z;
      prevRgb[0] = colRgb[0];
      prevRgb[1] = colRgb[1];
      prevRgb[2] = colRgb[2];
      hasPrev = true;
    }
  }

  return {
    cx,
    cy,
    bw,
    bh,
    scrX0,
    scrY0,
    rgba,
    srcY,
    bakeMs: performance.now() - t0,
    inkFeatures: { rimSpans, cliffSpans, sideCliffs },
  };
}

/**
 * Phase 5 · 优化 Step 1 核心：1:1 (528×528) 2D 手绘水墨矢量勾边与皴擦精绘 Pass
 * 仅在视觉分块离屏烘焙时执行一次，随 Canvas 缓存复用，运行期 0 额外 CPU 耗时！
 * 所有随机细节严格按世界整数格生成，跨 512 px 块边界 100% 无缝一致。
 */
export function paintChunkInkDetails(ctx, baked, { heightCache, macroLut, styleId = 'C' }) {
  if (!ctx || !baked) return;
  const S = TERRAIN_STYLES[styleId] || TERRAIN_STYLES.C;
  const isDomain = Boolean(S.domain);
  const { scrX0, scrY0, inkFeatures } = baked;
  const fullSize = CHUNK_PX + CHUNK_PAD * 2; // 528

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // --- Pass 1: 东西向侧崖连贯水墨斧劈斜皴（彻底废除散乱贴片色块，改为顺崖壁走向的统一墨线与淡影！） ---
  const sideCliffs = inkFeatures ? inkFeatures.sideCliffs : [];
  for (let i = 0; i < sideCliffs.length; i += 6) {
    const lx = sideCliffs[i];
    const ly = sideCliffs[i + 1];
    const nx = sideCliffs[i + 3];
    const wx = scrX0 + lx;
    const hVal = cellHash(Math.floor(wx / 12), Math.floor((scrY0 + ly) / 16), 71);
    const dir = nx > 0 ? -1 : 1; // 指向低谷侧
    const strokeLen = 7 + hVal * 9;

    // 紧贴崖壁的一笔柔和暗影，过渡自然不割裂
    if (!isDomain) {
      ctx.strokeStyle = nx < 0 ? 'rgba(110, 66, 40, 0.24)' : 'rgba(54, 32, 20, 0.30)';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(lx, ly - 5);
      ctx.lineTo(lx + dir * strokeLen * 0.65, ly + 5);
      ctx.stroke();
    }
    // 稀疏细锐的国画斧劈短皴线
    if (hVal > 0.38) {
      ctx.strokeStyle = isDomain ? 'rgba(17, 15, 13, 0.62)' : 'rgba(46, 28, 18, 0.44)';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(lx, ly - 4);
      ctx.lineTo(lx + dir * strokeLen, ly + 3 + hVal * 4);
      ctx.stroke();
    }
  }
  // --- Pass 2: 陡崖立面竖向斧劈皴与分层横檐线（1:1 矢量锐利质感！） ---
  const cliffSpans = inkFeatures ? inkFeatures.cliffSpans : [];
  for (let i = 0; i < cliffSpans.length; i += 7) {
    const lx = cliffSpans[i];
    const topY = cliffSpans[i + 1];
    const botY = cliffSpans[i + 2];
    const hSpan = botY - topY;
    if (hSpan < 10) continue;
    const wx = scrX0 + lx;
    const colKey = Math.floor(wx / 8);
    const h1 = cellHash(colKey, Math.floor((scrY0 + topY) / 32), 101);
    const h2 = cellHash(colKey, Math.floor((scrY0 + topY) / 32), 107);

    // 1) 稀疏竖向折角裂隙（只在约 38% 采样列落笔，自然错落绝不均匀排排站！）
    if (h1 > 0.62) {
      const yA = topY + h2 * hSpan * 0.22;
      const yB = Math.min(botY - 2, yA + hSpan * (0.45 + h1 * 0.42));
      const midY = (yA + yB) * 0.5;
      const jagX = (h2 - 0.5) * 7.5;
      ctx.strokeStyle = isDomain ? 'rgba(17, 15, 13, 0.65)' : 'rgba(42, 24, 15, 0.54)';
      ctx.lineWidth = 1.0 + (h1 - 0.62) * 2.4;
      ctx.beginPath();
      ctx.moveTo(lx, yA);
      ctx.lineTo(lx + jagX, midY);
      ctx.lineTo(lx + jagX * 0.45, yB);
      ctx.stroke();
    }

    // 2) 横向沉积岩挑檐线与浅高光
    if (h2 > 0.52 && hSpan >= 20) {
      const ledgeY = topY + hSpan * (0.28 + h1 * 0.44);
      const halfL = 5 + h2 * 7;
      ctx.strokeStyle = isDomain ? 'rgba(17, 15, 13, 0.45)' : 'rgba(54, 30, 18, 0.44)';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(lx - halfL, ledgeY);
      ctx.lineTo(lx + halfL, ledgeY + (h1 - 0.5) * 3.0);
      ctx.stroke();
      if (!isDomain) {
        ctx.strokeStyle = 'rgba(244, 210, 158, 0.30)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(lx - halfL * 0.8, ledgeY - 1.5);
        ctx.lineTo(lx + halfL * 0.8, ledgeY - 1.5 + (h1 - 0.5) * 2.5);
        ctx.stroke();
      }
    }
  }

  // --- Pass 3: 崖唇焦墨骨线 + 暖砂高光挑边（勾出清晰的 2D 手绘崖台轮廓！） ---
  const rimSpans = inkFeatures ? inkFeatures.rimSpans : [];
  for (let i = 0; i < rimSpans.length; i += 6) {
    const lx = rimSpans[i];
    const ly = rimSpans[i + 1];
    const nx = rimSpans[i + 3];
    const ny = rimSpans[i + 4];
    const str = rimSpans[i + 5];
    const nLen = Math.hypot(nx, ny) || 1;
    // 沿崖缘切线方向落一段 7px 轻重变化的焦墨短笔触
    const tx = -ny / nLen;
    const ty = nx / nLen;
    const wx = scrX0 + lx;
    const hv = cellHash(Math.floor(wx / 6), Math.floor((scrY0 + ly) / 6), 211);
    const seg = 4.2 + hv * 3.4;

    if (!isDomain && str > 0.68) {
      ctx.strokeStyle = `rgba(246, 218, 170, ${(0.34 * str).toFixed(3)})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(lx - tx * seg, ly - ty * seg - 1.6);
      ctx.lineTo(lx + tx * seg, ly + ty * seg - 1.6);
      ctx.stroke();
    }
    ctx.strokeStyle = isDomain
      ? `rgba(17, 15, 13, ${(0.82 * str).toFixed(3)})`
      : `rgba(48, 28, 18, ${(0.58 * str).toFixed(3)})`;
    ctx.lineWidth = 1.15 + hv * 0.95;
    ctx.beginPath();
    ctx.moveTo(lx - tx * seg, ly - ty * seg);
    ctx.lineTo(lx + tx * seg, ly + ty * seg);
    ctx.stroke();
  }

  // --- Pass 4: 世界坐标确定性手绘地表微细节（石板裂纹、散落碎石、崖脚乱石与贴崖枯草，跨块 100% 无缝！） ---
  const CELL = 64;
  const gx0 = Math.floor((scrX0 - 32) / CELL);
  const gx1 = Math.floor((scrX0 + fullSize + 32) / CELL);
  const gy0 = Math.floor((scrY0 - 32) / CELL);
  const gy1 = Math.floor((scrY0 + fullSize + Math.ceil(3.0 * CLIFF_H)) / CELL);
  const bwTmp = { snow: 0, burnt: 0, citadel: 0, river: 0, danxia: 0 };

  for (let gy = gy0; gy <= gy1; gy++) {
    for (let gx = gx0; gx <= gx1; gx++) {
      const hA = cellHash(gx, gy, 307);
      if (hA < 0.28) continue; // 稀疏留白，保持宣纸透气感
      const hB = cellHash(gx, gy, 311);
      const hC = cellHash(gx, gy, 313);
      const wx = gx * CELL + hB * CELL;
      const wy = gy * CELL + hC * CELL;
      if (wx < 8 || wx >= WORLD_W - 8 || wy < 8 || wy >= WORLD_H - 8) continue;

      const z = heightCache.sampleZ(wx, wy);
      const sy = wy - z * CLIFF_H - scrY0;
      if (sy < -26 || sy > fullSize + 26) continue;
      const sx = wx - scrX0;
      if (sx < -26 || sx > fullSize + 26) continue;

      const sl = heightCache.sampleSlope(wx, wy);
      if (sl > 0.025) continue; // 陡崖由 Pass 1-3 处理，此处仅在平地与缓坡落笔
      const rv = heightCache.sampleRiver(wx, wy);
      if (rv > 0.30 && z < 0.26) continue;

      macroLut.sampleMacroBiome(wx, wy, bwTmp);
      const hType = cellHash(gx, gy, 317);

      if (hType < 0.42 && !isDomain) {
        // 1) 手绘地表砂岩小裂纹（3 段折线 + 微亮边）
        const ang = hB * Math.PI * 2;
        const len = 10 + hC * 16;
        const x1 = sx + Math.cos(ang) * len * 0.5;
        const y1 = sy + Math.sin(ang) * len * 0.32;
        const x2 = x1 + Math.cos(ang + (hA - 0.5) * 1.1) * len * 0.55;
        const y2 = y1 + Math.sin(ang + (hA - 0.5) * 1.1) * len * 0.35;
        ctx.strokeStyle = bwTmp.snow > 0.5 ? 'rgba(92, 114, 132, 0.26)' : 'rgba(72, 46, 28, 0.34)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      } else if (hType < 0.76) {
        // 2) 手绘散落风蚀碎石块（带贴地小暗影 + 受光岩面 + 焦墨外廓）
        const cnt = hA > 0.78 ? 3 : 2;
        for (let k = 0; k < cnt; k++) {
          const ox = (cellHash(gx, gy, 401 + k * 7) - 0.5) * 20;
          const oy = (cellHash(gx, gy, 403 + k * 7) - 0.5) * 11;
          const rx = 2.6 + cellHash(gx, gy, 405 + k * 7) * 4.4;
          const ry = rx * (0.50 + hC * 0.22);
          const px = sx + ox;
          const py = sy + oy;
          if (!isDomain) {
            ctx.fillStyle = 'rgba(32, 20, 12, 0.24)';
            ctx.beginPath();
            ctx.ellipse(px + 1.5, py + 1.2, rx * 1.08, ry * 0.9, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = isDomain
            ? '#201d1a'
            : bwTmp.snow > 0.5
              ? '#96a6b2'
              : (bwTmp.burnt > 0.45 ? '#5b5148' : '#b8855a');
          ctx.strokeStyle = isDomain ? '#110f0d' : 'rgba(46, 28, 18, 0.62)';
          ctx.lineWidth = 0.95;
          ctx.beginPath();
          ctx.moveTo(px - rx, py + ry * 0.2);
          ctx.lineTo(px - rx * 0.45, py - ry);
          ctx.lineTo(px + rx * 0.55, py - ry * 0.75);
          ctx.lineTo(px + rx, py + ry * 0.25);
          ctx.lineTo(px + rx * 0.2, py + ry * 0.85);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      } else if (z > 0.20) {
        // 3) 几笔细锐手绘干草/耐旱荒草丛（绝不喧宾夺主，只添生机骨力！）
        const blades = 3 + (hA > 0.72 ? 2 : 0);
        ctx.strokeStyle = isDomain
          ? 'rgba(17, 15, 13, 0.55)'
          : bwTmp.snow > 0.5
            ? 'rgba(72, 86, 94, 0.52)'
            : 'rgba(84, 72, 44, 0.58)';
        ctx.lineWidth = 1.05;
        for (let b = 0; b < blades; b++) {
          const u = (b / (blades - 1)) - 0.5;
          const bh = 6 + cellHash(gx, gy, 501 + b) * 7.5;
          const lean = u * 9 + (hB - 0.5) * 4;
          ctx.beginPath();
          ctx.moveTo(sx + u * 5, sy);
          ctx.quadraticCurveTo(sx + u * 6 + lean * 0.35, sy - bh * 0.6, sx + u * 5 + lean, sy - bh);
          ctx.stroke();
        }
      }
    }
  }

  ctx.restore();
}
