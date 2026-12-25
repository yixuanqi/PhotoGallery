// Phase 5 · 优化 Step 1: 2D 手绘水墨地形核心像素烘焙器 + 1:1 矢量勾边皴擦精绘器
// - 陡崖立面逐行按真实插值海拔 zRow 重采样丹霞沉积岩层（含赭红/暖砂/青灰岩脉与竖向裂隙），彻底消灭竖向拉伸与规律黑点；
// - 逐行连续采样柔化长阴影 + 四点双线性采样道路/石板/河道/崖缘/崖脚，彻底消除 8 px 横向百叶窗条纹与锯齿泥糊；
// - 错缝手砌青石板 + 沙土羽化边，彻底取代正交机械网格；
// - 配套 paintChunkInkDetails() 在 1:1 (528×528) 离屏块上叠加焦墨崖唇勾边、斧劈短皴、东西侧崖立体岩阶、地表干裂、碎石与贴崖枯草（零运行时逐帧开销）。

import { paintGroundTuft } from '../render/wildInk.js';
import { paintTerrainWash } from '../render/terrainInk.js';
import { clamp, hash1, lerp, smoothstep } from '../core/math.js';
import {
  BAKE_SCALE,
  CHUNK_PAD,
  CHUNK_PX,
  CLIFF_H,
  createBiomeWeightObj,
  HEIGHT_TILE_PX,
  MAX_HEIGHT_TILE_X,
  MAX_HEIGHT_TILE_Y,
  MICRO_TERRACES,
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

/** 高频宣纸纤维/微粒单点查表（省去双线性 4 点插值，微粒质感更利落且提速 ~4×） */
function quickNoise(x, y) {
  return NOISE_LUT[(((y | 0) & NOISE_LUT_MASK) << 8) | ((x | 0) & NOISE_LUT_MASK)];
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

function gradeInto(r, g, b, S, snowWeight, outRgb, citadelWeight = 0, burntWeight = 0, coolBiomeWeight = 0) {
  const l = r * 0.299 + g * 0.587 + b * 0.114;
  r = l + (r - l) * S.sat;
  g = l + (g - l) * S.sat;
  b = l + (b - l) * S.sat;
  // Style C 冷色群系保护（雪山/玄墨王城/焦土/雨林/雷台）：防止暮沙暖偏冲淡黛青与玄紫！
  const snowCool = snowWeight > 0.45 ? Math.max(0, 1 - (snowWeight - 0.45) * 1.82) : 1.0;
  const citCool = citadelWeight > 0.28 ? Math.max(0.10, 1 - (citadelWeight - 0.28) * 1.45) : 1.0;
  const burntCool = burntWeight > 0.22 ? Math.max(0.32, 1 - (burntWeight - 0.22) * 1.05) : 1.0;
  const extCool = coolBiomeWeight > 0.25 ? Math.max(0.12, 1 - (coolBiomeWeight - 0.25) * 1.25) : 1.0;
  const warmScale = Math.min(snowCool, citCool, burntCool, extCool);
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

function computeGroundColor(wx, wy, z, road, stone, river, shadow, nx, ny, bw, rim, foot, S, outRgb) {
  // 宣纸干湿皴擦肌理（细密宣纸纤纹 + 干笔飞白颗粒 + 湿墨漫染，彻底打破模糊喷枪渐变底图感！）
  const paperFiber = (quickNoise(wx * 0.92 + wy * 0.14, wy * 0.24 - wx * 0.08) - 0.5) * 4.8
    + (quickNoise(wx * 0.26 - wy * 0.12, wy * 0.86 + wx * 0.10) - 0.5) * 3.8;
  const midN = fastNoise(wx * 0.16 + wy * 0.04 + 11, wy * 0.20 - wx * 0.03 + 7);
  const dryCun = ((1.0 - Math.abs(midN * 2.0 - 1.0)) - 0.5) * 7.2;
  const grain = ((quickNoise(wx * 0.58, wy * 0.58) - 0.5) * 5.2
    + (midN - 0.5) * 8.5
    + paperFiber * (0.55 + 0.55 * S.paper)
    + dryCun * 0.65) * S.grain;
  const wash = ((fastNoise(wx * 0.022 + 17, wy * 0.022 + 41) - 0.5) * 0.20
    + (fastNoise(wx * 0.078 + 9, wy * 0.078 + 73) - 0.5) * 0.13) * (0.42 + 0.58 * S.grain);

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
    const k = bw.danxia * 0.84;
    // 丹霞地貌三层矿物水彩晕染：向阳暖金砂岩 + 朱膘丹霞红岩层 + 岩隙微青石绿苔斑！
    const strataWave = Math.sin(wx * 0.011 + wy * 0.019 + fastNoise(wx * 0.016, wy * 0.016) * 4.2) * 0.5 + 0.5;
    const ochrePatch = smoothstep(0.28, 0.78, fastNoise(wx * 0.032 + 5, wy * 0.040 + 11) * 0.65 + strataWave * 0.35);
    const cinnabarVein = smoothstep(0.56, 0.86, fastNoise(wx * 0.022 + 31, wy * 0.028 + 17) * 0.6 + strataWave * 0.4);
    const mossCrevice = smoothstep(0.68, 0.90, fastNoise(wx * 0.048 + 53, wy * 0.048 + 29)) * (1 - road * 0.85);

    let dr = lerp(222, 196, ochrePatch);
    let dg = lerp(186, 146, ochrePatch);
    let db = lerp(138, 104, ochrePatch);

    // 丹霞赤赭岩盘晕染（赋予孤台古朴厚重的矿物层次，告别扁平亮黄沙地！）
    dr = lerp(dr, 186, cinnabarVein * 0.52);
    dg = lerp(dg, 118, cinnabarVein * 0.52);
    db = lerp(db, 82,  cinnabarVein * 0.52);

    // 岩缝与背风处极淡石绿微苔点染（与绿洲青绿遥相呼应）
    dr = lerp(dr, 146, mossCrevice * 0.36);
    dg = lerp(dg, 154, mossCrevice * 0.36);
    db = lerp(db, 114, mossCrevice * 0.36);

    r += (dr - r) * k;
    g += (dg - g) * k;
    b += (db - b) * k;
  }
  if (bw.river > 0.004) {
    const k = bw.river;
    const silt = fastNoise(wx * 0.052 + 3, wy * 0.052 + 19);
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
    // 东关焦土古道：炭黑焦斑 + 灰烬沙尘水彩晕染 + 零星余烬焦褐，立现焚粮焦土肃杀气象！
    const ashPatch = fastNoise(wx * 0.030 + 19, wy * 0.036 + 7);
    const charStreak = smoothstep(0.54, 0.86, fastNoise(wx * 0.055 + 41, wy * 0.028 + 23));
    let br = lerp(128, 86, ashPatch);
    let bg = lerp(110, 76, ashPatch);
    let bb = lerp(94,  68, ashPatch);
    br = lerp(br, 58, charStreak * 0.56);
    bg = lerp(bg, 52, charStreak * 0.56);
    bb = lerp(bb, 48, charStreak * 0.56);
    const bMix = Math.min(0.88, k * 0.88);
    r += (br - r) * bMix;
    g += (bg - g) * bMix;
    b += (bb - b) * bMix;
  }
  if (bw.citadel > 0.004) {
    const k = bw.citadel;
    // 玄墨王城「玄石墨玉砖庭」：错缝玄青大石砖 + 墨玉水彩晕染 + 中轴御道赤金镶边！
    const tileW = 68;
    const tileH = 44;
    const rowIdx = Math.floor(wy / tileH);
    const colShift = (rowIdx & 1) ? tileW * 0.5 : 0;
    const tx = ((wx + colShift) % tileW + tileW) % tileW;
    const ty = (wy % tileH + tileH) % tileH;
    const seam = (tx < 2.2 || ty < 2.0) ? 1.0 : 0.0;
    const slabH = cellHash(Math.floor((wx + colShift) / tileW), rowIdx, 91);
    const jadeWash = fastNoise(wx * 0.032 + 13, wy * 0.032 + 29);

    let cr = lerp(66, 94, slabH * 0.65 + jadeWash * 0.35);
    let cg = lerp(72, 102, slabH * 0.62 + jadeWash * 0.38);
    let cb = lerp(78, 108, slabH * 0.58 + jadeWash * 0.42);
    if (seam > 0.5) {
      cr *= 0.68;
      cg *= 0.69;
      cb *= 0.72;
    }

    // 贯穿正门至内殿的皇城中轴玄墨御道 (wy ≈ 9600, wx > 25800)
    if (wx > 25800) {
      const axisD = Math.abs(wy - 9600);
      if (axisD < 124) {
        // 中轴更深沉的抛光玄墨石板 + 两侧暗朱金御道镶边
        if (axisD > 106 && axisD < 120) {
          cr = lerp(cr, 142, 0.72);
          cg = lerp(cg, 58, 0.72);
          cb = lerp(cb, 46, 0.72);
        } else if (axisD <= 106) {
          cr = lerp(cr, 52 + slabH * 14, 0.55);
          cg = lerp(cg, 56 + slabH * 14, 0.55);
          cb = lerp(cb, 62 + slabH * 15, 0.55);
        }
      }
    }

    const blend = Math.min(0.94, k * 0.96);
    r += (cr - r) * blend;
    g += (cg - g) * blend;
    b += (cb - b) * blend;
  }
  if ((bw.rainforest || 0) > 0.004) {
    // Phase E1-R3 苍翠雨林五大生态亚区差异化青绿水墨地毯（彻底摆脱灰豆绿平涂！）
    const k = bw.rainforest * 0.96;
    const mossN = fastNoise(wx * 0.026 + 13, wy * 0.026 + 7);
    const humusPatch = smoothstep(0.42, 0.82, fastNoise(wx * 0.052 + 29, wy * 0.046 + 19));
    const wetSheen = smoothstep(0.64, 0.90, fastNoise(wx * 0.038 - 17, wy * 0.042 + 31));
    const sunDapple = smoothstep(0.58, 0.88, fastNoise(wx * 0.016 - 7, wy * 0.016 + 23));

    // 五大亚区平滑权重（零生硬边界）：
    // 1) 幽菌毒瘴渊（深渊天坑 z <= -1.20 或东南深谷）：深墨石青底 + 幽蓝荧光冷韵
    const abyssW = clamp(Math.max(smoothstep(-1.14, -1.36, z), smoothstep(2600, 1200, Math.hypot(wx - 43800, wy - 29400))), 0, 1);
    // 2) 绯花古药台（上林高台 z >= -0.78 或东北花林）：温润翠苔 + 暗红木棉落瓣点染
    const kapokW = clamp(Math.max(smoothstep(-0.82, -0.60, z) * smoothstep(37000, 41000, wx), smoothstep(2200, 900, Math.hypot(wx - 38400, wy - 25000))) * (1 - abyssW), 0, 1);
    // 3) 擎天母木心（中央主木圣坛 40600, 23600）：苍翠厚苔 + 暖金斑驳天光 + 深棕根土
    const motherW = smoothstep(2300, 850, Math.hypot(wx - 40600, wy - 23600)) * (1 - abyssW);
    // 4) 瀑源水杉谷（西北瀑布清溪）：清透翡翠浅翠 + 明亮湿石
    const cypressW = smoothstep(37400, 34400, wx) * smoothstep(22200, 20000, wy);

    // 基础深林苔绿（拉高明暗反差！）
    let rr = lerp(42, 80, mossN);
    let rg = lerp(108, 154, mossN);
    let rb = lerp(68, 98, mossN);

    // 亚区 1 瀑源水杉谷：水汽清透亮翠
    if (cypressW > 0.01) {
      rr = lerp(rr, lerp(54, 92, mossN), cypressW * 0.65);
      rg = lerp(rg, lerp(136, 178, mossN), cypressW * 0.65);
      rb = lerp(rb, lerp(96, 128, mossN), cypressW * 0.65);
    }
    // 亚区 3 擎天母木心：深润苍翠 + 暖金斑光
    if (motherW > 0.01) {
      rr = lerp(rr, lerp(58, 108, mossN), motherW * 0.55);
      rg = lerp(rg, lerp(124, 168, mossN), motherW * 0.55);
      rb = lerp(rb, lerp(68, 96, mossN), motherW * 0.55);
    }
    // 亚区 4 绯花古药台：温润暖阳岭南翠苔底色（彻底移除低频红噪点造成的泥褐脏斑！清晰落瓣交由地表层精绘）
    if (kapokW > 0.01) {
      rr = lerp(rr, lerp(74, 108, mossN), kapokW * 0.58);
      rg = lerp(rg, lerp(138, 170, mossN), kapokW * 0.58);
      rb = lerp(rb, lerp(72, 96, mossN), kapokW * 0.58);
    }
    // 亚区 5 幽菌毒瘴渊：深邃润泽的暗墨石青苔石底色（彻底移除低频蓝噪点脏斑，清晰荧光留给离线朽木菌群与水壕菌丝！）
    if (abyssW > 0.01) {
      rr = lerp(rr, lerp(24, 44, mossN), abyssW * 0.78);
      rg = lerp(rg, lerp(66, 98, mossN), abyssW * 0.78);
      rb = lerp(rb, lerp(68, 100, mossN), abyssW * 0.78);
    }

    // 湿润腐殖暗泥斑块（加重树荫层次！）
    rr = lerp(rr, 22, humusPatch * 0.54);
    rg = lerp(rg, 56, humusPatch * 0.54);
    rb = lerp(rb, 44, humusPatch * 0.54);
    // 林地浅湿水渍反光
    rr = lerp(rr, 52, wetSheen * 0.32);
    rg = lerp(rg, 128, wetSheen * 0.32);
    rb = lerp(rb, 124, wetSheen * 0.32);
    // 穿过树冠的暖金/嫩翠林隙光斑（深渊区弱化以保持幽暗荧光感）
    const dapAmp = 0.42 * (1 - abyssW * 0.68);
    rr = lerp(rr, 152, sunDapple * dapAmp);
    rg = lerp(rg, 202, sunDapple * dapAmp);
    rb = lerp(rb, 118, sunDapple * dapAmp);
    r += (rr - r) * k;
    g += (rg - g) * k;
    b += (rb - b) * k;
  }
  if ((bw.grassland || 0) > 0.004) {
    // 苍茫大草原：青黄风浪草海 + 暖金牧野高坡 + 干笔风草肌理与石土微粒过渡
    const k = bw.grassland * 0.90;
    const windWave = Math.sin(wx * 0.014 + wy * 0.020 + fastNoise(wx * 0.022, wy * 0.022) * 3.8) * 0.5 + 0.5;
    const meadowN = fastNoise(wx * 0.028 + 7, wy * 0.028 + 41);
    const turfStroke = smoothstep(0.36, 0.78, fastNoise(wx * 0.11 + wy * 0.03, wy * 0.24 - wx * 0.04));
    const soilReveal = smoothstep(0.68, 0.92, fastNoise(wx * 0.068 + 19, wy * 0.056 + 37)) * (1 - road * 0.6);
    let gr = lerp(142, 186, meadowN * 0.58 + windWave * 0.42);
    let gg = lerp(158, 190, meadowN * 0.48 + windWave * 0.52);
    let gb = lerp(88, 118, meadowN * 0.56 + windWave * 0.44);
    // 细密顺风草笔触与石土斑过渡
    gr = lerp(gr, 124, turfStroke * 0.18);
    gg = lerp(gg, 146, turfStroke * 0.18);
    gb = lerp(gb, 78,  turfStroke * 0.18);
    gr = lerp(gr, 174, soilReveal * 0.34);
    gg = lerp(gg, 152, soilReveal * 0.34);
    gb = lerp(gb, 110, soilReveal * 0.34);
    r += (gr - r) * k;
    g += (gg - g) * k;
    b += (gb - b) * k;
  }
  if ((bw.thunder || 0) > 0.004) {
    // 紫电雷台：深沉玄青玄武焦岩 + 灰银裂石板 + 斧劈碎石微粒与克制靛青雷纹矿脉
    const k = bw.thunder * 0.94;
    const basaltN = fastNoise(wx * 0.032 + 17, wy * 0.032 + 31);
    const fissure = smoothstep(0.74, 0.93, ridgeNoise(wx * 0.036 + 5, wy * 0.036 + 11));
    const slatePatch = smoothstep(0.42, 0.78, fastNoise(wx * 0.072 - 9, wy * 0.064 + 19));
    const chipGran = (fastNoise(wx * 0.36 + 3, wy * 0.36 + 29) - 0.5) * 14;
    let tr = lerp(50, 78, basaltN) + chipGran * 0.78;
    let tg = lerp(55, 83, basaltN) + chipGran * 0.82;
    let tb = lerp(68, 100, basaltN) + chipGran * 0.95;
    tr = lerp(tr, 98, slatePatch * 0.36);
    tg = lerp(tg, 104, slatePatch * 0.36);
    tb = lerp(tb, 118, slatePatch * 0.36);
    tr = lerp(tr, 102, fissure * 0.55);
    tg = lerp(tg, 118, fissure * 0.55);
    tb = lerp(tb, 160, fissure * 0.55);
    r += (tr - r) * k;
    g += (tg - g) * k;
    b += (tb - b) * k;
  }

  if (z > 2.55) {
    const peakM = smoothstep(2.55, 3.02, z);
    r += (74 - r) * (peakM * 0.72);
    g += (80 - g) * (peakM * 0.70);
    b += (84 - b) * (peakM * 0.64);
  }

  // 国画矿物颜料秘境晕染（零高度/物理改动）：
  // 1) 巨型大漠月牙绿洲下凹盆地 (6800, 15550)：外圈暖金流沙丘脊 -> 中环青苔草坡 -> 内岸碧玉浅滩！
  if (wx > 3300 && wx < 10300 && wy > 12950 && wy < 18150) {
    const od = Math.hypot((wx - 6800) / 2160, (wy - 15550) / 1560);
    // 外圈暖金大漠沙丘色（与南河灰土区分开，立现「大漠沙丘环抱绿洲」视觉奇观！）
    const duneRing = smoothstep(1.62, 1.06, od) * smoothstep(0.52, 0.92, od);
    if (duneRing > 0.01) {
      const sRip = Math.sin(wx * 0.022 + wy * 0.044 + fastNoise(wx * 0.02, wy * 0.02) * 3.8) * 8;
      const dLit = clamp(-nx * 140 - ny * 110, -0.20, 0.22);
      r = lerp(r, (214 + sRip) * (1 + dLit * 0.7), duneRing * 0.82);
      g = lerp(g, (176 + sRip * 0.84) * (1 + dLit * 0.65), duneRing * 0.82);
      b = lerp(b, (124 + sRip * 0.62) * (1 + dLit * 0.52), duneRing * 0.82);
    }
    // 盆地内坡湿润翡翠青苔林地晕染
    const lushBowl = smoothstep(0.92, 0.44, od);
    if (lushBowl > 0.01) {
      const mTex = fastNoise(wx * 0.042 + 5, wy * 0.042 + 9);
      r = lerp(r, lerp(98, 138, mTex), lushBowl * 0.68);
      g = lerp(g, lerp(144, 172, mTex), lushBowl * 0.68);
      b = lerp(b, lerp(108, 128, mTex), lushBowl * 0.68);
    }
  }
  // 2) 高山流水 · 青绿竹海秘境 (21400, 13260)：宋元石青石绿山水淡彩晕染（南延托起下碧潭与伏流砾石滩）！
  if (wx > 20200 && wx < 22600 && wy > 12100 && wy < 14480 && z < 0.45) {
    const bd = Math.hypot((wx - 21400) / 1040, (wy - 13280) / 1060);
    const bMask = smoothstep(1.06, 0.24, bd);
    if (bMask > 0.01) {
      const qTex = fastNoise(wx * 0.036 + 7, wy * 0.036 + 13);
      r = lerp(r, lerp(88, 124, qTex), bMask * 0.66);
      g = lerp(g, lerp(138, 166, qTex), bMask * 0.66);
      b = lerp(b, lerp(124, 148, qTex), bMask * 0.66);
    }
  }

  // 细腻风蚀砂岩水彩斑驳（取代低频闭合暗圈，保持平地干净透气且具手绘宣纸层次！）
  if (z > 0.35 && bw.snow < 0.55) {
    const speckle = (fastNoise(wx * 0.28 + 11, wy * 0.28 + 23) - 0.5) * 10
      + (fastNoise(wx * 0.11 + 37, wy * 0.16 + 5) - 0.5) * 7;
    const sk = (1 - bw.snow) * (1 - road * 0.70);
    r += speckle * sk;
    g += speckle * 0.88 * sk;
    b += speckle * 0.74 * sk;
  }

  // 古驿道与风蚀沙石路面（玄墨王城内保留玄石墨玉砖庭，绝不被黄沙土路覆盖！）
  // 强化夯土路心与风沙浅肩明暗辨识度，让古道在丹霞/草原/雨林/雪原上均可一眼循迹前行！
  if ((road > 0.04 || stone > 0.06) && bw.citadel < 0.35) {
    const edgeNoise = (fastNoise(wx * 0.055, wy * 0.055) - 0.5) * 0.24;
    const rawBand = Math.max(road, stone * 0.90) + edgeNoise;
    const wear = smoothstep(0.06, 0.78, rawBand);
    const core = smoothstep(0.36, 0.86, rawBand);
    // 路缘浅风沙肩（0.08~0.38 处轻微泛浅，衬托中央深色夯土车辙路带）
    const shoulder = smoothstep(0.06, 0.24, rawBand) * (1 - smoothstep(0.28, 0.54, rawBand));
    // 双车辙自然碾压暗纹
    const rutWave = Math.abs(Math.sin(wy * 0.085 + wx * 0.018 + fastNoise(wx * 0.022, wy * 0.022) * 3.0));
    const rutShade = -smoothstep(0.55, 0.92, rutWave) * 10.5 * core;
    const roadGrain = (fastNoise(wx * 0.34, wy * 0.34) - 0.5) * 8.5;
    // 夯土古道基色（按生态群系自然入画：丹霞暖赭夯土 / 东关烟熏焦土 / 雷台玄青石道 / 雨林青苔古径）
    const bk = clamp(bw.burnt * 1.15, 0, 1);
    const thk = clamp((bw.thunder || 0) * 1.15, 0, 1);
    const rfk = clamp((bw.rainforest || 0) * 1.05, 0, 1);
    let baseR = lerp(164, 102, bk);
    let baseG = lerp(130, 88,  bk);
    let baseB = lerp(94,  76,  bk);
    if (thk > 0.01) {
      baseR = lerp(baseR, 118, thk);
      baseG = lerp(baseG, 122, thk);
      baseB = lerp(baseB, 142, thk);
    }
    if (rfk > 0.01) {
      baseR = lerp(baseR, 124, rfk * 0.72);
      baseG = lerp(baseG, 128, rfk * 0.72);
      baseB = lerp(baseB, 96,  rfk * 0.72);
    }
    let rr = baseR + rutShade + roadGrain + shoulder * 16;
    let rg = baseG + rutShade * 0.88 + roadGrain * 0.90 + shoulder * 14;
    let rb = baseB + rutShade * 0.74 + roadGrain * 0.80 + shoulder * (thk > 0.2 ? 16 : 9);
    // 石阶/桥头区域：叠加半埋沙土中的自然青灰磨圆踏石斑块（零砖墙直线缝！）
    if (stone > 0.12) {
      const stMask = smoothstep(0.16, 0.82, stone + edgeNoise * 0.7);
      const slabN = fastNoise(wx * 0.095 + 7, wy * 0.115 + 13);
      const slab = smoothstep(0.42, 0.68, slabN) * stMask;
      const stVar = (fastNoise(wx * 0.04, wy * 0.04) - 0.5) * 14;
      rr = lerp(rr, 168 + stVar, slab * 0.62);
      rg = lerp(rg, 154 + stVar * 0.92, slab * 0.62);
      rb = lerp(rb, 132 + stVar * 0.85, slab * 0.62);
    }
    const blend = wear * 0.84;
    r = lerp(r, rr, blend);
    g = lerp(g, rg, blend);
    b = lerp(b, rb, blend);
  } else if (bw.danxia > 0.25 && z > 0.65) {
    // 西风沙口连绵沙丘受光金沙脊与背风赭影 + 丹霞风蚀细沙纹！
    const inWestDune = wx > 2000 && wx < 8300 && wy > 7000 && wy < 12200 && z > 0.72 && z < 1.32;
    const rippleFreq = inWestDune ? 0.048 : 0.040;
    const rippleAmp = inWestDune ? 7.8 : 5.2;
    const ripple = Math.sin(wx * 0.018 + wy * rippleFreq + fastNoise(wx * 0.018, wy * 0.018) * 4.4) * rippleAmp * bw.danxia;
    r += ripple;
    g += ripple * 0.84;
    b += ripple * 0.62;
    if (inWestDune) {
      // 强化沙丘迎风金亮脊与背风暖赭滑面明暗，让缓起伏沙海一眼如画！
      const duneLit = clamp(-nx * 145 - ny * 95, -0.22, 0.24);
      const crestWarm = smoothstep(1.03, 1.22, z) * 0.14;
      r = r * (1 + duneLit * 0.85 + crestWarm);
      g = g * (1 + duneLit * 0.76 + crestWarm * 0.72);
      b = b * (1 + duneLit * 0.58 + crestWarm * 0.42);
    }
  }

  if (river > 0.05 && z < 0.32) {
    const zWaterFade = smoothstep(0.32, 0.14, z);
    // 在高精 Smooth-Min SDF 离屏水墨溪流覆盖区（水杉谷 / 绯花古药台东溪）内平滑淡出 Layer 2 粗底图蓝带，避免噪声宽边外溢！
    const inCypressSdfBox = (wx > 33560 && wx < 35660 && wy > 19360 && wy < 20480)
      ? (smoothstep(33560, 33760, wx) * smoothstep(35660, 35460, wx) * smoothstep(19360, 19520, wy) * smoothstep(20480, 20320, wy))
      : 0;
    const inKapokSdfBox = (wx > 46080 && wx < 47920 && wy > 22740 && wy < 24090)
      ? (smoothstep(46080, 46260, wx) * smoothstep(47920, 47740, wx) * smoothstep(22740, 22920, wy) * smoothstep(24090, 23910, wy))
      : 0;
    const inReedBendSdfBox = (wx > 17020 && wx < 19200 && wy > 26060 && wy < 27020)
      ? (smoothstep(17020, 17200, wx) * smoothstep(19200, 19020, wx) * smoothstep(26060, 26220, wy) * smoothstep(27020, 26860, wy))
      : 0;
    const sdfOverrideFade = Math.max(inCypressSdfBox, inKapokSdfBox, inReedBendSdfBox);
    const wM = smoothstep(0.05, 0.52, river) * zWaterFade * (1 - sdfOverrideFade);
    const deepM = smoothstep(0.45, 0.92, river);
    const shoreFoam = smoothstep(0.08, 0.26, river) * smoothstep(0.46, 0.22, river);
    const wave = Math.sin(wx * 0.048 + wy * 0.034 + fastNoise(wx * 0.032, wy * 0.032) * 2.8) * 8;
    const isJadeWater = (bw.rainforest || 0) > 0.25 || (wx > 32200 && wy > 17600);
    let wr = isJadeWater ? lerp(64, 34, deepM) : 78;
    let wg = isJadeWater ? lerp(152, 112, deepM) : 108;
    let wb = isJadeWater ? lerp(146, 118, deepM) : 112;
    wr = lerp(wr + wave * 0.45, 220, shoreFoam * (isJadeWater ? 0.46 : 0.20));
    wg = lerp(wg + wave * 0.55, 240, shoreFoam * (isJadeWater ? 0.46 : 0.20));
    wb = lerp(wb + wave * 0.65, 236, shoreFoam * (isJadeWater ? 0.46 : 0.20));
    r = lerp(r, wr, wM * 0.92);
    g = lerp(g, wg, wM * 0.92);
    b = lerp(b, wb, wM * 0.92);
  }

  // 强化 L0 / L1 / L2+ 三层水墨明度与冷暖空气透视阶梯（雨林下沉盆地自动补偿明度，绝不发黑发灰！）
  const hill = clamp(-nx * 21 - ny * 18, -0.36, 0.30);
  const effZForTint = z + (bw.rainforest || 0) * 0.95;
  const altTint = clamp((effZForTint - 1.0) * 0.135, -0.17, 0.21);
  const sh = clamp(shadow * 1.24, 0, 1);
  const light = (1.0 + hill * 0.60 + altTint) * (1 + wash) * (1 - sh * Math.min(0.62, S.shadow * 1.12));

  r = r * light + grain;
  g = g * light + grain * 0.94;
  b = b * light + grain * 0.84;

  // 受光冷暖节奏：迎西北微坡暖金抬亮、背东南微坡青黛冷收（严守雨林/雷台冷色纯度）
  const coolZoneDamp = clamp(1 - (bw.thunder || 0) * 0.72 - (bw.rainforest || 0) * 0.55 - bw.snow * 0.65, 0.18, 1);
  if (hill > 0.02) {
    const warmPulse = hill * 11 * coolZoneDamp;
    r += warmPulse;
    g += warmPulse * 0.58;
    b -= warmPulse * 0.32;
  } else if (hill < -0.02) {
    const coolPulse = -hill * 10;
    r -= coolPulse * 0.62;
    g -= coolPulse * 0.18;
    b += coolPulse * 0.55;
  }

  const cool = clamp(sh * S.cool, 0, 1);
  r = lerp(r, r * 0.82, cool * 0.78);
  b = lerp(b, b * 1.08, cool * 0.78);

  // 两级海拔空气透视：L1 荒原叠极轻青灰中层岚气（与 L2 高台拉开层次），L0 河谷叠更深的暖青烟岚！
  const midHaze = smoothstep(1.78, 0.95, z) * S.fog * 0.24;
  if (midHaze > 0.01) {
    r = lerp(r, 162, midHaze);
    g = lerp(g, 164, midHaze);
    b = lerp(b, 168, midHaze);
  }
  const rfFogDamp = 1 - (bw.rainforest || 0) * 0.68 - (bw.grassland || 0) * 0.55;
  const valleyFog = smoothstep(0.92, -0.05, z) * S.fog * 0.78 * Math.max(0.18, rfFogDamp);
  if (valleyFog > 0.01) {
    const valleyTex = (fastNoise(wx * 0.038, wy * 0.055) - 0.5) * 18;
    const isRfFog = (bw.rainforest || 0) > 0.35;
    r = lerp(r, (isRfFog ? 126 : 138) + valleyTex, valleyFog);
    g = lerp(g, (isRfFog ? 168 : 146) + valleyTex * 0.9, valleyFog);
    b = lerp(b, (isRfFog ? 156 : 150) + valleyTex * 0.75, valleyFog);
  }

  if (foot > 0.02) {
    const talus = smoothstep(0.08, 0.72, foot);
    const peb = fastNoise(wx * 0.75, wy * 0.75);
    const darkSlope = 1 - smoothstep(0.24, 1.0, foot) * 0.26;
    r = lerp(r, 128 + peb * 26, talus * 0.54) * darkSlope;
    g = lerp(g, 108 + peb * 20, talus * 0.54) * darkSlope;
    b = lerp(b, 94 + peb * 16, talus * 0.54) * darkSlope;
  }

  if (rim > 0.02) {
    const lip = smoothstep(0.10, 0.56, rim) * (1 - road * 0.65);
    const ink = smoothstep(0.58, 0.95, rim) * (1 - road * 0.75);
    const edgeTex = fastNoise(wx * 0.62, wy * 0.62);
    r = lerp(r, 232 + edgeTex * 14, lip * S.lip);
    g = lerp(g, 206 + edgeTex * 12, lip * S.lip);
    b = lerp(b, 168 + edgeTex * 8, lip * S.lip);
    const k = 1 - ink * Math.min(0.68, S.rim * 1.05);
    r *= k;
    g *= k;
    b *= k;
  }

  gradeInto(r, g, b, S, bw.snow, outRgb, bw.citadel, bw.burnt, Math.max(bw.rainforest || 0, bw.thunder || 0));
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

  // 基色：温润水彩丹霞暖砂岩（柔化高台崖壁过重红褐条纹，与孤台/西风沙口地面和谐一体！）
  let r = (158 + warm * 30) * dk;
  let g = (118 + warm * 4) * dk;
  let b = (88 - warm * 4) * dk;

  if (warm > 0.25 && biome.snow < 0.45) {
    if (bandSeed < 0.20) {
      // 温润浅砂灰岩夹层
      r = lerp(r, 166, warm * 0.36);
      g = lerp(g, 142, warm * 0.36);
      b = lerp(b, 114, warm * 0.36);
    } else if (bandSeed < 0.62) {
      // 暖金赭砂亮层
      r = lerp(r, 204, warm * 0.44);
      g = lerp(g, 152, warm * 0.44);
      b = lerp(b, 108, warm * 0.44);
    } else if (bandSeed > 0.80) {
      // 柔和赤赭暗层（不再过深抢戏）
      r = lerp(r, 154, warm * 0.40);
      g = lerp(g, 102, warm * 0.40);
      b = lerp(b, 74, warm * 0.40);
    }
  }

  if (biome.snow > 0.04) {
    // 北域雪崖：清冷青灰冰岩 + 层间积雪亮沿，彻底消除发黑模糊横条！
    const snowLedge = smoothstep(0.68, 0.94, bf);
    let sr = 152 + bandSeed * 34;
    let sg = 168 + bandSeed * 30;
    let sb = 186 + bandSeed * 26;
    sr = lerp(sr, 224, snowLedge * 0.52);
    sg = lerp(sg, 232, snowLedge * 0.52);
    sb = lerp(sb, 240, snowLedge * 0.52);
    r = lerp(r, sr, biome.snow * 0.92);
    g = lerp(g, sg, biome.snow * 0.92);
    b = lerp(b, sb, biome.snow * 0.92);
  }
  const darkRock = Math.max(biome.burnt, biome.citadel);
  if (darkRock > 0.04) {
    r = lerp(r, 82 + bandSeed * 24, darkRock * 0.85);
    g = lerp(g, 78 + bandSeed * 20, darkRock * 0.85);
    b = lerp(b, 74 + bandSeed * 18, darkRock * 0.85);
  }
  if ((biome.rainforest || 0) > 0.04) {
    const mossLedge = smoothstep(0.55, 0.92, bf);
    let mr = lerp(74 + bandSeed * 18, 62, mossLedge * 0.6);
    let mg = lerp(92 + bandSeed * 22, 118, mossLedge * 0.6);
    let mb = lerp(80 + bandSeed * 16, 86, mossLedge * 0.6);
    r = lerp(r, mr, biome.rainforest * 0.86);
    g = lerp(g, mg, biome.rainforest * 0.86);
    b = lerp(b, mb, biome.rainforest * 0.86);
  }
  if ((biome.thunder || 0) > 0.04) {
    r = lerp(r, 68 + bandSeed * 22, biome.thunder * 0.86);
    g = lerp(g, 64 + bandSeed * 18, biome.thunder * 0.86);
    b = lerp(b, 84 + bandSeed * 24, biome.thunder * 0.86);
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

  // 方向光照：显著拉开东西侧崖受光面（nx < 0 迎西北光）与背光面（nx > 0 沉暗立面）的 3D 明暗体量感！
  const normalLength = Math.hypot(nx, ny, 0.015);
  let light = 0.92 + (-nx * 0.42 + ny * 0.16) / normalLength
    - clamp(shadow * 1.22, 0, 1) * 0.30 * (S.shadow / 0.46);
  const microGrain = (fastNoise(x * 0.55, z * 28.0) - 0.5) * 14 * S.grain;

  const snowSoft = 1 - clamp(biome.snow, 0, 1) * 0.55;
  const danxiaSoft = 1 - clamp(warm, 0, 1) * 0.34;
  const cliffSoft = Math.min(snowSoft, danxiaSoft);
  const clampedLight = lerp(light, clamp(light, 0.74, 1.12), Math.max(clamp(biome.snow, 0, 1) * 0.82, clamp(warm, 0, 1) * 0.55));
  const pigment = ((bandSeed - 0.5) * 16 - seam * 15 * cliffSoft + facet * 15) * S.strata
    - (vertCrack * 26 + fineCrack * 14) * S.joint * cliffSoft;
  r = r * clampedLight + pigment + microGrain * cliffSoft;
  g = g * clampedLight + pigment * 0.90 + microGrain * 0.9 * cliffSoft;
  b = b * clampedLight + pigment * 0.84 + microGrain * 0.85 * cliffSoft;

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
 * 创建可分帧暂停/续跑的视觉分块列切片烘焙状态（彻底消除单帧 20-26ms 烘焙尖峰！）
 */
export function createVisualChunkBakeState(cx, cy, {
  macroLut,
  heightCache,
  styleId = 'C',
  showContours = false,
  bakeScale = BAKE_SCALE,
}) {
  const S = TERRAIN_STYLES[styleId] || TERRAIN_STYLES.C;
  const effScale = bakeScale >= 6 ? 6 : bakeScale >= 4 ? 4 : BAKE_SCALE;
  const isCoarse = effScale > BAKE_SCALE;
  const fullSize = CHUNK_PX + CHUNK_PAD * 2; // 528
  const bw = fullSize / effScale;            // 264 (fine) | 132 | 88 (fast coarse LOD)
  const bh = fullSize / effScale;            // 264 (fine) | 132 | 88 (fast coarse LOD)

  const rgba = new Uint8ClampedArray(bw * bh * 4);
  const srcY = new Uint16Array(bw * bh);

  const scrX0 = cx * CHUNK_PX - CHUNK_PAD;
  const scrY0 = cy * CHUNK_PX - CHUNK_PAD;
  const maxLiftPx = Math.ceil(3.3 * CLIFF_H) + 16;

  const minDropPx = (scrY0 + fullSize >= 17400) ? (Math.ceil(1.85 * CLIFF_H) + 24) : 64;
  const wyStart = Math.max(0, Math.floor(scrY0 - minDropPx));
  const wyEnd = Math.min(WORLD_H - 1, Math.ceil(scrY0 + fullSize + maxLiftPx));

  const txMin = clamp(Math.floor(Math.max(0, scrX0) / HEIGHT_TILE_PX), 0, MAX_HEIGHT_TILE_X);
  const txMax = clamp(Math.floor(Math.min(WORLD_W - 1, scrX0 + fullSize) / HEIGHT_TILE_PX), 0, MAX_HEIGHT_TILE_X);
  const tyMin = clamp(Math.floor(wyStart / HEIGHT_TILE_PX), 0, MAX_HEIGHT_TILE_Y);
  const tyMax = clamp(Math.floor(wyEnd / HEIGHT_TILE_PX), 0, MAX_HEIGHT_TILE_Y);

  const tileGrid = [];
  let maxTileZ = 1.2;
  let minTileZ = 99;
  for (let ty = tyMin; ty <= tyMax; ty++) {
    const row = [];
    for (let tx = txMin; tx <= txMax; tx++) {
      const t = heightCache.getTile(tx, ty);
      if (t.maxZ > maxTileZ) maxTileZ = t.maxZ;
      if (Number.isFinite(t.minZ) && t.minZ < minTileZ) minTileZ = t.minZ;
      row.push(t);
    }
    tileGrid.push(row);
  }
  const localStart = minTileZ < 90
    ? Math.max(wyStart, Math.floor(scrY0 + Math.floor(minTileZ * CLIFF_H) - 24))
    : wyStart;
  // Neighbouring tiles can use different minZ. Keep both the projection
  // samples and the two-row biome cadence locked to the same world grid.
  const stride = effScale * 2;
  const tightWyStart = Math.max(wyStart, Math.floor(localStart / stride) * stride);
  const tightWyEnd = Math.min(wyEnd, Math.ceil(scrY0 + fullSize + Math.ceil(maxTileZ * CLIFF_H) + 14));

  return {
    cx,
    cy,
    S,
    macroLut,
    showContours,
    bakeScale: effScale,
    invBakeScale: 1 / effScale,
    isCoarse,
    bw,
    bh,
    scrX0,
    scrY0,
    txMin,
    txMax,
    tyMin,
    tyMax,
    tileGrid,
    tightWyStart,
    tightWyEnd,
    rgba,
    srcY,
    bwObj: createBiomeWeightObj(),
    groundRgb: [0, 0, 0],
    prevGroundRgb: [0, 0, 0],
    colRgb: [0, 0, 0],
    faceRgb: [0, 0, 0],
    rowRgb: [0, 0, 0],
    prevRgb: [0, 0, 0],
    rimSpans: [],
    cliffSpans: [],
    sideCliffs: [],
    northRidges: [],
    px: 0,
    elapsedMs: 0,
  };
}

/**
 * 按帧时间预算推进视觉分块列扫描（每 4 列检查一次预算；未完成返回 null，完成返回完整烘焙数据）
 */
export function advanceVisualChunkBake(st, budgetMs = Infinity) {
  const t0 = performance.now();
  const hasBudget = Number.isFinite(budgetMs);
  const deadline = hasBudget ? t0 + budgetMs : Infinity;
  const {
    cx, cy, S, macroLut, showContours,
    bakeScale, invBakeScale, isCoarse,
    bw, bh, scrX0, scrY0,
    txMin, txMax, tyMin, tyMax,
    tileGrid, tightWyStart, tightWyEnd,
    rgba, srcY,
    bwObj, groundRgb, prevGroundRgb, colRgb, faceRgb, rowRgb, prevRgb,
    rimSpans, cliffSpans, sideCliffs, northRidges,
  } = st;

  while (st.px < bw) {
    const px = st.px;
    const wx = clamp(scrX0 + px * bakeScale, 0, WORLD_W - 1.001);
    const txIdx = clamp(((wx / HEIGHT_TILE_PX) | 0) - txMin, 0, txMax - txMin);
    const localX1 = px * bakeScale;
    let prevPy = null;
    let prevPyF = 0;
    let prevZ = 0;
    let prevRock = 0;
    let prevFoot = 0;
    let hasPrev = false;
    let biomeStep = 0;
    let lastRimPy = -999;
    let lastSidePy = -999;
    let inNorthClimb = false;
    let climbStartZ = 0;
    let climbBestPy = 1e9;
    let climbBestZ = -99;
    let climbBestNx = 0;
    let climbBestNy = 0;
    let climbBestSlope = 0;
    let climbBestRim = 0;
    let climbBestBCode = 0;
    const flushNorthClimb = () => {
      if (inNorthClimb && (climbBestZ - climbStartZ >= 0.20) && climbBestPy >= -34 && climbBestPy <= bh + 34) {
        northRidges.push(
          localX1,
          climbBestPy * bakeScale,
          climbBestZ,
          climbBestNx,
          climbBestNy,
          Math.min(1, Math.max(climbBestSlope * 26, climbBestRim)),
          climbBestBCode,
          climbBestRim,
        );
      }
      inNorthClimb = false;
    };

    for (let wy = tightWyStart; wy <= tightWyEnd; wy += bakeScale) {
      const tyIdx = clamp(((wy / HEIGHT_TILE_PX) | 0) - tyMin, 0, tyMax - tyMin);
      const tile = tileGrid[tyIdx][txIdx];
      const dim = tile.dim;

      const fx = wx * 0.25 - tile.gx0;
      const fy = wy * 0.25 - tile.gy0;
      const lx = fx < 1 ? 1 : fx > dim - 3 ? dim - 3 : (fx | 0);
      const ly = fy < 1 ? 1 : fy > dim - 3 ? dim - 3 : (fy | 0);
      const txFrac = fx - lx;
      const tyFrac = fy - ly;
      const i00 = ly * dim + lx;
      const i10 = i00 + 1;
      const i01 = i00 + dim;
      const i11 = i01 + 1;

      const fZ = tile.fieldZ;
      const z0 = fZ[i00] + (fZ[i10] - fZ[i00]) * txFrac;
      const z1 = fZ[i01] + (fZ[i11] - fZ[i01]) * txFrac;
      const z = z0 + (z1 - z0) * tyFrac;
      const pyF = (wy - z * CLIFF_H - scrY0) * invBakeScale;
      const py = Math.floor(pyF);

      if (((prevPy === null || prevPy < 0) && py < 0) || (prevPy !== null && prevPy >= bh && py >= bh)) {
        // 跨水平分块边界连续追踪北向陡崖：在分块上下 ±80px 边距内持续累积 climbStartZ -> climbBestZ，彻底根除块缝断崖！
        if (!isCoarse && (px & 1) === 0 && py >= -42 && py <= bh + 42) {
          const fNxM = tile.fieldNx;
          const fNyM = tile.fieldNy;
          const nxM = (fNxM[i00] + (fNxM[i10] - fNxM[i00]) * txFrac) * (1 - tyFrac)
            + (fNxM[i01] + (fNxM[i11] - fNxM[i01]) * txFrac) * tyFrac;
          const nyM = (fNyM[i00] + (fNyM[i10] - fNyM[i00]) * txFrac) * (1 - tyFrac)
            + (fNyM[i01] + (fNyM[i11] - fNyM[i01]) * txFrac) * tyFrac;
          const slM = Math.sqrt(nxM * nxM + nyM * nyM);
          const fRdM = tile.fieldRoad;
          const rdM = (fRdM[i00] + (fRdM[i10] - fRdM[i00]) * txFrac) * (1 - tyFrac)
            + (fRdM[i01] + (fRdM[i11] - fRdM[i01]) * txFrac) * tyFrac;
          const fStM = tile.fieldStone;
          const stM = (fStM[i00] + (fStM[i10] - fStM[i00]) * txFrac) * (1 - tyFrac)
            + (fStM[i01] + (fStM[i11] - fStM[i01]) * txFrac) * tyFrac;
          const stepUpM = prevPy !== null ? (z - prevZ) : 0;
          const climbingM = ((nyM > 0.0052 && slM > 0.0058) || stepUpM > 0.14) && rdM < 0.35 && stM < 0.45;
          if (climbingM) {
            const fRmM = tile.fieldRim;
            const rmM = (fRmM[i00] + (fRmM[i10] - fRmM[i00]) * txFrac) * (1 - tyFrac)
              + (fRmM[i01] + (fRmM[i11] - fRmM[i01]) * txFrac) * tyFrac;
            if (!inNorthClimb) {
              macroLut.sampleMacroBiome(wx, wy, bwObj);
              inNorthClimb = true;
              climbStartZ = prevPy !== null ? prevZ : z;
              climbBestPy = py;
              climbBestZ = z;
              climbBestNx = nxM;
              climbBestNy = nyM;
              climbBestSlope = slM;
              climbBestRim = rmM;
              climbBestBCode = bwObj.snow > 0.45 ? 1
                : (bwObj.rainforest || 0) > 0.35 ? 2
                  : (bwObj.thunder || 0) > 0.35 ? 3
                    : Math.max(bwObj.citadel, bwObj.burnt) > 0.35 ? 4
                      : (bwObj.grassland || 0) > 0.35 ? 5
                        : 0;
            } else if (z >= climbBestZ) {
              climbBestZ = z;
              climbBestPy = py;
              climbBestNx = nxM;
              climbBestNy = nyM;
              if (slM > climbBestSlope) climbBestSlope = slM;
              if (rmM > climbBestRim) climbBestRim = rmM;
            }
          } else if (inNorthClimb) {
            flushNorthClimb();
          }
        } else if (inNorthClimb) {
          flushNorthClimb();
        }
        prevPy = py;
        prevPyF = pyF;
        prevZ = z;
        prevRock = 0;
        prevFoot = 0;
        hasPrev = false;
        continue;
      }

      const fNx = tile.fieldNx;
      const fNy = tile.fieldNy;
      const nx0 = fNx[i00] + (fNx[i10] - fNx[i00]) * txFrac;
      const nx1 = fNx[i01] + (fNx[i11] - fNx[i01]) * txFrac;
      const nx = nx0 + (nx1 - nx0) * tyFrac;
      const ny0 = fNy[i00] + (fNy[i10] - fNy[i00]) * txFrac;
      const ny1 = fNy[i01] + (fNy[i11] - fNy[i01]) * txFrac;
      const ny = ny0 + (ny1 - ny0) * tyFrac;
      const slope = Math.sqrt(nx * nx + ny * ny);

      // 全通道四点双线性采样（彻底消除道路、石板、崖缘与崖脚的 4px 锯齿块！）
      const fRd = tile.fieldRoad;
      const road = (fRd[i00] + (fRd[i10] - fRd[i00]) * txFrac) * (1 - tyFrac)
        + (fRd[i01] + (fRd[i11] - fRd[i01]) * txFrac) * tyFrac;
      const fSt = tile.fieldStone;
      const stone = (fSt[i00] + (fSt[i10] - fSt[i00]) * txFrac) * (1 - tyFrac)
        + (fSt[i01] + (fSt[i11] - fSt[i01]) * txFrac) * tyFrac;
      const fRv = tile.fieldRiver;
      const river = (fRv[i00] + (fRv[i10] - fRv[i00]) * txFrac) * (1 - tyFrac)
        + (fRv[i01] + (fRv[i11] - fRv[i01]) * txFrac) * tyFrac;
      const fRm = tile.fieldRim;
      const rim = (fRm[i00] + (fRm[i10] - fRm[i00]) * txFrac) * (1 - tyFrac)
        + (fRm[i01] + (fRm[i11] - fRm[i01]) * txFrac) * tyFrac;
      const fFt = tile.fieldFoot;
      const foot = (fFt[i00] + (fFt[i10] - fFt[i00]) * txFrac) * (1 - tyFrac)
        + (fFt[i01] + (fFt[i11] - fFt[i01]) * txFrac) * tyFrac;

      // 逐行连续采样柔化长阴影（彻底消灭 8 px 横向百叶窗条纹！）
      const shadow = macroLut.sampleMacroShadow(wx, wy);
      if ((biomeStep & 1) === 0) {
        macroLut.sampleMacroBiome(wx, wy, bwObj);
      }
      biomeStep += 1;

      let curRock = 0;
      if (S.domain) {
        computeDomainColor(wx, wy, z, slope, road, stone, river, rim, false, groundRgb);
        curRock = smoothstep(0.014, 0.032, slope) * (1 - stone * 0.92);
        colRgb[0] = groundRgb[0];
        colRgb[1] = groundRgb[1];
        colRgb[2] = groundRgb[2];
      } else {
        computeGroundColor(wx, wy, z, road, stone, river, shadow, nx, ny, bwObj, rim, foot, S, groundRgb);
        // 正向陡崖 + 东西向侧崖连续权重岩化（零二值跳变，彻底根除崖顶/崖底锯齿梳齿！）
        const sideSlope = Math.abs(nx);
        curRock = Math.max(
          smoothstep(0.013, 0.030, slope),
          smoothstep(0.015, 0.028, sideSlope) * 0.96,
        ) * (1 - stone * 0.90);
        if (curRock > 0.01) {
          computeRockFaceColor(wx, wy, z, nx, ny, shadow, bwObj, rim, foot, S, faceRgb);
          colRgb[0] = lerp(groundRgb[0], faceRgb[0], curRock);
          colRgb[1] = lerp(groundRgb[1], faceRgb[1], curRock);
          colRgb[2] = lerp(groundRgb[2], faceRgb[2], curRock);
        } else {
          colRgb[0] = groundRgb[0];
          colRgb[1] = groundRgb[1];
          colRgb[2] = groundRgb[2];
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

      // === 核心平滑抗锯齿：列投影跨越陡崖时，按亚像素 t 连续插值 groundRgb 与 rockFace(zRow)，彻底消灭二值梳齿！ ===
      const spanF = pyF - prevPyF;
      const isSouthCliffDrop = hasPrev && span >= 1 && (prevZ - z > 0.012) && (prevRock > 0.01 || curRock > 0.01) && stone < 0.55;
      if (isSouthCliffDrop) {
        const invSpanF = Math.abs(spanF) > 0.05 ? 1 / spanF : 0;
        for (let row = firstRow; row <= endRow; row++) {
          const t = invSpanF !== 0
            ? clamp((row + 0.5 - prevPyF) * invSpanF, 0, 1)
            : (span === 0 ? 1 : clamp((row - last) / span, 0, 1));
          const zRow = prevZ + (z - prevZ) * t;
          const wyRow = wy - (1 - t) * bakeScale;
          const rockRow = prevRock + (curRock - prevRock) * t;
          const footRow = prevFoot + (foot - prevFoot) * t;
          const pixel = row * bw + px;
          const off = pixel * 4;
          if (S.domain) {
            computeDomainColor(wx, wyRow, zRow, slope, 0, 0, 0, rim, rockRow > 0.35, faceRgb);
            const g0 = prevGroundRgb[0] + (groundRgb[0] - prevGroundRgb[0]) * t;
            const g1 = prevGroundRgb[1] + (groundRgb[1] - prevGroundRgb[1]) * t;
            const g2 = prevGroundRgb[2] + (groundRgb[2] - prevGroundRgb[2]) * t;
            rowRgb[0] = lerp(g0, faceRgb[0], rockRow);
            rowRgb[1] = lerp(g1, faceRgb[1], rockRow);
            rowRgb[2] = lerp(g2, faceRgb[2], rockRow);
          } else {
            const g0 = prevGroundRgb[0] + (groundRgb[0] - prevGroundRgb[0]) * t;
            const g1 = prevGroundRgb[1] + (groundRgb[1] - prevGroundRgb[1]) * t;
            const g2 = prevGroundRgb[2] + (groundRgb[2] - prevGroundRgb[2]) * t;
            if (rockRow > 0.01) {
              computeRockFaceColor(wx, wyRow, zRow, nx, Math.min(ny, -0.028), shadow, bwObj, rim * (1 - t), footRow, S, faceRgb);
              rowRgb[0] = lerp(g0, faceRgb[0], rockRow);
              rowRgb[1] = lerp(g1, faceRgb[1], rockRow);
              rowRgb[2] = lerp(g2, faceRgb[2], rockRow);
            } else {
              rowRgb[0] = g0;
              rowRgb[1] = g1;
              rowRgb[2] = g2;
            }
          }
          rgba[off] = rowRgb[0];
          rgba[off + 1] = rowRgb[1];
          rgba[off + 2] = rowRgb[2];
          rgba[off + 3] = 255;
          srcY[pixel] = Math.max(0, Math.min(65535, Math.round(wyRow)));
        }
        // 每 6px 水平间隔记录一段垂直崖面供 1:1 矢量斧劈裂隙层精绘（粗 LOD 跳过矢量锚点收集）
        if (!isCoarse && (px & 3) === 0 && absSpan >= 4 && endRow > firstRow + 2 && curRock > 0.45) {
          cliffSpans.push(localX1, firstRow * bakeScale, endRow * bakeScale, prevZ, z, nx, bwObj.snow);
        }
      } else {
        const invSpanF = hasPrev && Math.abs(spanF) > 0.05 ? 1 / spanF : 0;
        for (let row = firstRow; row <= endRow; row++) {
          const t = invSpanF !== 0
            ? clamp((row + 0.5 - prevPyF) * invSpanF, 0, 1)
            : (span === 0 ? 1 : clamp((row - last) / span, 0, 1));
          const pixel = row * bw + px;
          const off = pixel * 4;
          rgba[off] = pr0 + (colRgb[0] - pr0) * t;
          rgba[off + 1] = pr1 + (colRgb[1] - pr1) * t;
          rgba[off + 2] = pr2 + (colRgb[2] - pr2) * t;
          rgba[off + 3] = 255;
          srcY[pixel] = Math.max(0, Math.min(65535, Math.round(wy - (1 - t) * bakeScale)));
        }
      }

      // 收集稀疏崖唇勾边、北向陡崖唯一主脊线与东西侧崖锚点（供 1:1 528×528 矢量水墨层精准描骨；粗 LOD 跳过！）
      if (!isCoarse && (px & 1) === 0) {
        if (py >= 1 && py < bh - 1 && rim > 0.62 && road < 0.35 && stone < 0.45 && py - lastRimPy >= 2) {
          rimSpans.push(localX1, py * bakeScale, z, nx, ny, rim);
          lastRimPy = py;
        }
        // 北向陡崖（南侧更高山体折返遮挡北侧低地）：按精确 2.5D 折返斜率阈值 (ny > 0.0052) 捕获每一段反折崖脊！
        const stepUpZ = hasPrev ? (z - prevZ) : 0;
        const climbingNorthCliff = ((ny > 0.0052 && slope > 0.0058) || stepUpZ > 0.14) && road < 0.35 && stone < 0.45;
        if (climbingNorthCliff) {
          if (!inNorthClimb) {
            inNorthClimb = true;
            climbStartZ = hasPrev ? prevZ : z;
            climbBestPy = py;
            climbBestZ = z;
            climbBestNx = nx;
            climbBestNy = ny;
            climbBestSlope = slope;
            climbBestRim = rim;
            climbBestBCode = bwObj.snow > 0.45 ? 1
              : (bwObj.rainforest || 0) > 0.35 ? 2
                : (bwObj.thunder || 0) > 0.35 ? 3
                  : Math.max(bwObj.citadel, bwObj.burnt) > 0.35 ? 4
                    : (bwObj.grassland || 0) > 0.35 ? 5
                      : 0;
          } else {
            if (z >= climbBestZ) {
              climbBestZ = z;
              climbBestPy = py;
              climbBestNx = nx;
              climbBestNy = ny;
              if (slope > climbBestSlope) climbBestSlope = slope;
              if (rim > climbBestRim) climbBestRim = rim;
            }
          }
        } else if (inNorthClimb) {
          flushNorthClimb();
        }
        if ((px & 3) === 0 && py >= 1 && py < bh - 1 && Math.abs(nx) > 0.028 && slope > 0.032 && Math.abs(ny) < 0.024 && stone < 0.30 && py - lastSidePy >= 5) {
          sideCliffs.push(localX1, py * bakeScale, z, nx, slope, bwObj.snow);
          lastSidePy = py;
        }
      }

      prevPy = py;
      prevPyF = pyF;
      prevZ = z;
      prevRock = curRock;
      prevFoot = foot;
      prevGroundRgb[0] = groundRgb[0];
      prevGroundRgb[1] = groundRgb[1];
      prevGroundRgb[2] = groundRgb[2];
      prevRgb[0] = colRgb[0];
      prevRgb[1] = colRgb[1];
      prevRgb[2] = colRgb[2];
      hasPrev = true;
    }
    if (inNorthClimb) flushNorthClimb();
    st.px = px + 1;
    if (hasBudget && (st.px & 3) === 0 && st.px < bw && performance.now() >= deadline) {
      st.elapsedMs += performance.now() - t0;
      return null;
    }
  }

  st.elapsedMs += performance.now() - t0;
  return {
    cx,
    cy,
    bw,
    bh,
    bakeScale,
    isCoarse,
    scrX0,
    scrY0,
    rgba,
    srcY,
    bakeMs: st.elapsedMs,
    inkFeatures: isCoarse ? null : { rimSpans, cliffSpans, sideCliffs, northRidges },
  };
}

/**
 * 同步烘焙单个 512 px（含 8 px 出血边）2.5D 列投影视觉分块数据（完全兼容冷启动预热与无头单测）
 */
export function bakeVisualChunkData(cx, cy, opts) {
  const st = createVisualChunkBakeState(cx, cy, opts);
  return advanceVisualChunkBake(st, Infinity);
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

  // --- Pass 1: 东西向侧崖阶梯岩肩 + 崖外落影 + 崖脚落石（全合批单次 stroke，耗时骤降 85%！） ---
  const sideCliffs = inkFeatures ? inkFeatures.sideCliffs : [];
  if (sideCliffs.length > 0) {
    const rockList = [];
    if (!isDomain) {
      // 东西侧崖外侧陡降软阴影带（强化垂直阶差可读性，避免侧崖看扁）
      ctx.fillStyle = 'rgba(26, 18, 12, 0.22)';
      ctx.beginPath();
      for (let i = 0; i < sideCliffs.length; i += 6) {
        const lx = sideCliffs[i];
        const ly = sideCliffs[i + 1];
        const nx = sideCliffs[i + 3];
        const outDir = nx > 0 ? -1 : 1;
        ctx.rect(outDir > 0 ? lx : (lx - 10), ly - 6, 10, 13);
      }
      ctx.fill();
    }
    ctx.strokeStyle = isDomain ? 'rgba(17, 15, 13, 0.68)' : 'rgba(34, 18, 11, 0.58)';
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    for (let i = 0; i < sideCliffs.length; i += 6) {
      const lx = sideCliffs[i];
      const ly = sideCliffs[i + 1];
      const nx = sideCliffs[i + 3];
      const snow = sideCliffs[i + 5];
      const wx = scrX0 + lx;
      const wyScr = scrY0 + ly;
      const hVal = cellHash(Math.floor(wx / 14), Math.floor(wyScr / 22), 71);
      const hRock = cellHash(Math.floor(wx / 26), Math.floor(wyScr / 34), 97);
      const inDir = nx > 0 ? 1 : -1;
      const outDir = -inDir;
      if (hVal >= 0.52) {
        const segH = 9 + hVal * 12;
        ctx.moveTo(lx + inDir * 1.5, ly - segH * 0.45);
        ctx.lineTo(lx + inDir * (3.6 + hVal * 2.4), ly + segH * 0.55);
      }
      if (hRock > 0.84) {
        rockList.push({
          bx: lx + outDir * (7 + (hRock - 0.84) * 48),
          by: ly + (hVal - 0.5) * 8,
          rx: 4.2 + (hRock - 0.74) * 20,
          outDir,
          snow,
        });
      }
    }
    ctx.stroke();

    for (let r = 0; r < rockList.length; r++) {
      const rk = rockList[r];
      const rx = rk.rx;
      const ry = rx * 0.58;
      if (!isDomain) {
        ctx.fillStyle = 'rgba(24, 16, 12, 0.28)';
        ctx.beginPath(); ctx.ellipse(rk.bx + rk.outDir * 2, rk.by + 2.2, rx * 1.15, ry * 0.9, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = isDomain ? 'rgba(92, 98, 104, 0.46)' : (rk.snow > 0.45 ? '#8e9ea8' : '#9c6e4b');
      ctx.strokeStyle = isDomain ? 'rgba(28, 30, 34, 0.48)' : 'rgba(38, 22, 14, 0.65)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(rk.bx - rx, rk.by + ry * 0.3);
      ctx.lineTo(rk.bx - rx * 0.4, rk.by - ry);
      ctx.lineTo(rk.bx + rx * 0.6, rk.by - ry * 0.7);
      ctx.lineTo(rk.bx + rx, rk.by + ry * 0.35);
      ctx.lineTo(rk.bx + rx * 0.1, rk.by + ry * 0.85);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
  }

  // --- Pass 2: 陡崖立面稀疏主断层裂隙与横岩檐（3 次合批提交替代数百次独立 stroke！） ---
  const cliffSpans = inkFeatures ? inkFeatures.cliffSpans : [];
  if (cliffSpans.length > 0) {
    const fineCracks = [];
    const deepCracks = [];
    const ledges = [];
    for (let i = 0; i < cliffSpans.length; i += 7) {
      const lx = cliffSpans[i];
      const topY = cliffSpans[i + 1];
      const botY = cliffSpans[i + 2];
      const hSpan = botY - topY;
      if (hSpan < 14) continue;
      const wx = scrX0 + lx;
      const colKey = Math.floor(wx / 10);
      const h1 = cellHash(colKey, Math.floor((scrY0 + topY) / 36), 101);
      const h2 = cellHash(colKey, Math.floor((scrY0 + topY) / 36), 107);
      if (h1 > 0.72) {
        const yA = topY + 3 + h2 * hSpan * 0.18;
        const yB = Math.min(botY - 3, yA + hSpan * (0.42 + (h1 - 0.72) * 1.3));
        const midY = (yA + yB) * 0.5;
        const jagX = (h2 - 0.5) * 5.5;
        const dst = h1 > 0.86 ? deepCracks : fineCracks;
        dst.push(lx, yA, lx + jagX, midY, lx + jagX * 0.4, yB);
      }
      if (h2 > 0.74 && hSpan >= 28) {
        const ledgeY = topY + hSpan * (0.30 + h1 * 0.38);
        const halfL = 4 + h2 * 5;
        ledges.push(lx - halfL, ledgeY, lx + halfL, ledgeY + (h1 - 0.5) * 2.0);
      }
    }
    const strokeCracks = (arr, lw) => {
      if (!arr.length) return;
      ctx.strokeStyle = isDomain ? 'rgba(17, 15, 13, 0.62)' : 'rgba(40, 22, 14, 0.46)';
      ctx.lineWidth = lw;
      ctx.beginPath();
      for (let i = 0; i < arr.length; i += 6) {
        ctx.moveTo(arr[i], arr[i + 1]);
        ctx.lineTo(arr[i + 2], arr[i + 3]);
        ctx.lineTo(arr[i + 4], arr[i + 5]);
      }
      ctx.stroke();
    };
    strokeCracks(fineCracks, 1.25);
    strokeCracks(deepCracks, 1.95);
    if (ledges.length) {
      ctx.strokeStyle = isDomain ? 'rgba(17, 15, 13, 0.38)' : 'rgba(52, 28, 16, 0.34)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      for (let i = 0; i < ledges.length; i += 4) {
        ctx.moveTo(ledges[i], ledges[i + 1]);
        ctx.lineTo(ledges[i + 2], ledges[i + 3]);
      }
      ctx.stroke();
    }
  }

  // --- Pass 2.6: 北向陡崖（南高北低）真实 2.5D 俯视崖顶岩脊与北侧深谷落影 ---
  // 彻底根除“倒挂路缘石/灰阶人行道”视觉错觉：
  // 1) 绝不在崖线南侧绘制向下朝向的褐色砖墙带（避免大脑误判“上高下低”）；
  // 2) 北侧低谷仅绘一层连续丝滑渐隐的深谷坠落阴影（零三层灰阶台阶带）；
  // 3) 崖缘本身由高台地面自然隆起为不规则、大小错落的宋画斧劈皴岩肩群（向上探入谷影，南面柔化融入高台草地/黄沙，零底框黑线！）。
  const northRidges = inkFeatures ? inkFeatures.northRidges : [];
  if (northRidges.length > 0) {
    const chains = [];
    for (let i = 0; i < northRidges.length; i += 8) {
      const pt = {
        x: northRidges[i],
        y: northRidges[i + 1],
        z: northRidges[i + 2],
        steep: northRidges[i + 5],
        bCode: northRidges[i + 6] | 0,
      };
      let attached = false;
      for (let c = chains.length - 1; c >= 0; c--) {
        const ch = chains[c];
        const last = ch[ch.length - 1];
        const dx = pt.x - last.x;
        if (dx > 0 && dx <= 12 && Math.abs(pt.y - last.y) <= 18) {
          ch.push(pt);
          attached = true;
          break;
        }
      }
      if (!attached) chains.push([pt]);
    }

    const ridgeBw = createBiomeWeightObj();
    const sampleCliffPalette = (wxS, wyS) => {
      macroLut.sampleMacroBiome(wxS, wyS, ridgeBw);
      let litR = 202, litG = 154, litB = 104;
      let midR = 148, midG = 102, midB = 68;
      let shR = 72, shG = 48, shB = 34;
      let turfR = 194, turfG = 160, turfB = 112;
      if (ridgeBw.snow > 0.01) {
        const k = clamp(ridgeBw.snow, 0, 1);
        litR = lerp(litR, 224, k); litG = lerp(litG, 236, k); litB = lerp(litB, 246, k);
        midR = lerp(midR, 124, k); midG = lerp(midG, 144, k); midB = lerp(midB, 160, k);
        shR = lerp(shR, 58, k);    shG = lerp(shG, 74, k);    shB = lerp(shB, 90, k);
        turfR = lerp(turfR, 214, k); turfG = lerp(turfG, 224, k); turfB = lerp(turfB, 232, k);
      }
      if ((ridgeBw.rainforest || 0) > 0.01) {
        const k = clamp(ridgeBw.rainforest, 0, 1);
        litR = lerp(litR, 108, k); litG = lerp(litG, 134, k); litB = lerp(litB, 104, k);
        midR = lerp(midR, 64, k);  midG = lerp(midG, 92, k);  midB = lerp(midB, 72, k);
        shR = lerp(shR, 30, k);    shG = lerp(shG, 48, k);    shB = lerp(shB, 38, k);
        turfR = lerp(turfR, 82, k); turfG = lerp(turfG, 118, k); turfB = lerp(turfB, 80, k);
      }
      if ((ridgeBw.thunder || 0) > 0.01) {
        const k = clamp(ridgeBw.thunder, 0, 1);
        litR = lerp(litR, 108, k); litG = lerp(litG, 114, k); litB = lerp(litB, 138, k);
        midR = lerp(midR, 68, k);  midG = lerp(midG, 74, k);  midB = lerp(midB, 96, k);
        shR = lerp(shR, 34, k);    shG = lerp(shG, 38, k);    shB = lerp(shB, 54, k);
        turfR = lerp(turfR, 76, k); turfG = lerp(turfG, 82, k); turfB = lerp(turfB, 102, k);
      }
      const darkW = clamp(Math.max(ridgeBw.citadel || 0, ridgeBw.burnt || 0), 0, 1);
      if (darkW > 0.01) {
        litR = lerp(litR, 114, darkW); litG = lerp(litG, 106, darkW); litB = lerp(litB, 96, darkW);
        midR = lerp(midR, 76, darkW);  midG = lerp(midG, 70, darkW);  midB = lerp(midB, 64, darkW);
        shR = lerp(shR, 38, darkW);    shG = lerp(shG, 34, darkW);    shB = lerp(shB, 30, darkW);
        turfR = lerp(turfR, 102, darkW); turfG = lerp(turfG, 94, darkW); turfB = lerp(turfB, 84, darkW);
      }
      if ((ridgeBw.grassland || 0) > 0.01) {
        const k = clamp(ridgeBw.grassland, 0, 1);
        litR = lerp(litR, 174, k); litG = lerp(litG, 166, k); litB = lerp(litB, 118, k);
        midR = lerp(midR, 122, k); midG = lerp(midG, 114, k); midB = lerp(midB, 84, k);
        shR = lerp(shR, 58, k);    shG = lerp(shG, 54, k);    shB = lerp(shB, 42, k);
        turfR = lerp(turfR, 162, k); turfG = lerp(turfG, 164, k); turfB = lerp(turfB, 102, k);
      }
      return {
        lit: `rgb(${Math.round(litR)},${Math.round(litG)},${Math.round(litB)})`,
        mid: `rgb(${Math.round(midR)},${Math.round(midG)},${Math.round(midB)})`,
        sh: `rgb(${Math.round(shR)},${Math.round(shG)},${Math.round(shB)})`,
        turfRgba: (a) => `rgba(${Math.round(turfR)},${Math.round(turfG)},${Math.round(turfB)},${a})`,
      };
    };

    for (let c = 0; c < chains.length; c++) {
      const ch = chains[c];
      if (ch.length < 2) continue;
      const firstPt = ch[0];
      const lastPt = ch[ch.length - 1];
      const leftTouchesEdge = firstPt.x <= 10;
      const rightTouchesEdge = lastPt.x >= fullSize - 10;
      const workPts = ch.slice();
      if (leftTouchesEdge) workPts.unshift({ ...firstPt, x: firstPt.x - 16 });
      if (rightTouchesEdge) workPts.push({ ...lastPt, x: lastPt.x + 16 });

      // 1) 绝对跨块零接缝的丝滑深谷坠落影（7 层柔和宽笔触沿实际曲线逐点北移，完全不依赖分块 avgY！）
      if (!isDomain) {
        const shLayers = [
          { off: 4,  lw: 14, a: 0.16 },
          { off: 12, lw: 20, a: 0.12 },
          { off: 21, lw: 24, a: 0.09 },
          { off: 31, lw: 28, a: 0.065 },
          { off: 42, lw: 32, a: 0.045 },
          { off: 53, lw: 34, a: 0.028 },
          { off: 64, lw: 34, a: 0.014 },
        ];
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let s = 0; s < shLayers.length; s++) {
          const ly = shLayers[s];
          ctx.strokeStyle = `rgba(18, 14, 11, ${ly.a})`;
          ctx.lineWidth = ly.lw;
          ctx.beginPath();
          for (let k = 0; k < workPts.length; k++) {
            const tk = (leftTouchesEdge ? 1 : smoothstep(0, 5, k))
              * (rightTouchesEdge ? 1 : smoothstep(0, 5, workPts.length - 1 - k));
            const px = workPts[k].x;
            const py = workPts[k].y - ly.off * tk;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
        ctx.restore();
      }

      // 2) 连续有机起伏的崖顶山脊岬角（逐点世界坐标采样 + 3 层软羽化带，跨任意斜坡分块 0.0px 色差与位移！）
      const crestPts = [];
      const midBandPts = [];
      const rimBandPts = [];
      const skirtPts = [];
      for (let k = 0; k < workPts.length; k++) {
        const p = workPts[k];
        const wx = scrX0 + p.x;
        const wy = scrY0 + p.y;
        const tL = leftTouchesEdge ? 1 : smoothstep(0, 5, k);
        const tR = rightTouchesEdge ? 1 : smoothstep(0, 5, workPts.length - 1 - k);
        const taper = tL * tR;
        const nBroad = fastNoise(wx * 0.0085 + 3.1, wy * 0.004 + 1.7);
        const nMid   = fastNoise(wx * 0.024  + 11.3, wy * 0.011 + 5.9);
        const nFine  = fastNoise(wx * 0.068  + 29.7, wy * 0.022 + 13.1);
        const cH = (7.5 + nBroad * 13.0 + nMid * 6.5 + (nFine - 0.5) * 4.0 + p.steep * 5.0) * taper;
        const sH = (9.5 + nBroad * 6.5) * taper;
        crestPts.push(p.x, p.y - cH);
        midBandPts.push(p.x, p.y - cH * 0.42);
        rimBandPts.push(p.x, p.y + sH * 0.28);
        skirtPts.push(p.x, p.y + sH);
      }

      const traceBand = (upper, lower) => {
        ctx.beginPath();
        ctx.moveTo(upper[0], upper[1]);
        for (let i = 2; i < upper.length; i += 2) ctx.lineTo(upper[i], upper[i + 1]);
        for (let i = lower.length - 2; i >= 0; i -= 2) ctx.lineTo(lower[i], lower[i + 1]);
        ctx.closePath();
      };

      const xStartL = workPts[0].x;
      const yStartL = workPts[0].y;
      const xEndL = workPts[workPts.length - 1].x;
      const yEndL = workPts[workPts.length - 1].y;
      const palStart = sampleCliffPalette(scrX0 + xStartL, scrY0 + yStartL);
      const palMid = sampleCliffPalette(scrX0 + (xStartL + xEndL) * 0.5, scrY0 + (yStartL + yEndL) * 0.5);
      const palEnd = sampleCliffPalette(scrX0 + xEndL, scrY0 + yEndL);
      const makeSpanGrad = (pick) => {
        if (typeof ctx.createLinearGradient !== 'function') return pick(palMid);
        const g = ctx.createLinearGradient(xStartL, yStartL, Math.max(xStartL + 1, xEndL), yEndL);
        g.addColorStop(0, pick(palStart));
        g.addColorStop(0.5, pick(palMid));
        g.addColorStop(1, pick(palEnd));
        return g;
      };

      ctx.save();
      if (isDomain) {
        traceBand(crestPts, skirtPts);
        ctx.fillStyle = 'rgba(26, 23, 20, 0.44)';
        ctx.fill();
      } else {
        // 底层：柔和向南融进高台的暖亮岩坡
        ctx.globalAlpha = 0.42;
        traceBand(midBandPts, skirtPts);
        ctx.fillStyle = makeSpanGrad((p) => p.lit);
        ctx.fill();

        // 中层：浑厚岩肩主色
        ctx.globalAlpha = 0.88;
        traceBand(crestPts, rimBandPts);
        ctx.fillStyle = makeSpanGrad((p) => p.mid);
        ctx.fill();

        // 顶层：北侧背阴峭崖折面（上暗下亮，明确“南高北低”立体方向！）
        ctx.globalAlpha = 0.86;
        traceBand(crestPts, midBandPts);
        ctx.fillStyle = makeSpanGrad((p) => p.sh);
        ctx.fill();
        ctx.globalAlpha = 1.0;

        // 崖脊内部稀疏宋画斜向斧劈皴笔触
        if (typeof ctx.clip === 'function') {
          ctx.save();
          traceBand(crestPts, rimBandPts);
          ctx.clip();
          ctx.strokeStyle = 'rgba(30, 18, 12, 0.22)';
          ctx.lineWidth = 1.65;
          ctx.beginPath();
          for (let k = 0; k < workPts.length; k += 2) {
            const wx = scrX0 + workPts[k].x;
            const h = cellHash(Math.floor(wx / 18), 53, 311);
            if (h < 0.62) continue;
            const cx0 = crestPts[k * 2];
            const cy0 = crestPts[k * 2 + 1] + 2;
            const len = 8 + (h - 0.62) * 28;
            ctx.moveTo(cx0, cy0);
            ctx.lineTo(cx0 + len * 0.35, cy0 + len * 0.85);
          }
          ctx.stroke();
          ctx.restore();
        }

        // 崖顶受光暖边（沿中脊柔和提亮）
        ctx.strokeStyle = 'rgba(250, 236, 204, 0.28)';
        ctx.lineWidth = 1.45;
        ctx.beginPath();
        ctx.moveTo(midBandPts[0], midBandPts[1]);
        for (let i = 2; i < midBandPts.length; i += 2) ctx.lineTo(midBandPts[i], midBandPts[i + 1]);
        ctx.stroke();
      }

      // 仅勾勒北向（顶部）自然起伏的焦墨山脊线，南侧彻底融地零底框！
      ctx.strokeStyle = isDomain ? 'rgba(17, 15, 13, 0.84)' : 'rgba(34, 22, 15, 0.56)';
      ctx.lineWidth = isDomain ? 1.85 : 1.7;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(crestPts[0], crestPts[1]);
      for (let i = 2; i < crestPts.length; i += 2) ctx.lineTo(crestPts[i], crestPts[i + 1]);
      ctx.stroke();
      ctx.restore();

      // 3) 稀疏点缀的大尺度崖缘不规则卧石/岩岬（间距 ~135px，打破单一线条感，完全不重复！）
      const sampleChainYAtLocalX = (lx) => {
        if (lx <= workPts[0].x) return { y: workPts[0].y, steep: workPts[0].steep, taper: leftTouchesEdge ? 1 : 0 };
        const last = workPts[workPts.length - 1];
        if (lx >= last.x) return { y: last.y, steep: last.steep, taper: rightTouchesEdge ? 1 : 0 };
        for (let k = 0; k < workPts.length - 1; k++) {
          const a = workPts[k];
          const b = workPts[k + 1];
          if (lx >= a.x && lx <= b.x) {
            const u = (b.x - a.x) > 0.01 ? (lx - a.x) / (b.x - a.x) : 0;
            const kf = k + u;
            const tL = leftTouchesEdge ? 1 : smoothstep(0, 5, kf);
            const tR = rightTouchesEdge ? 1 : smoothstep(0, 5, workPts.length - 1 - kf);
            return { y: lerp(a.y, b.y, u), steep: lerp(a.steep, b.steep, u), taper: tL * tR };
          }
        }
        return null;
      };

      const OUTCROP_CELL = 136;
      const gMin = Math.floor((scrX0 + workPts[0].x - OUTCROP_CELL) / OUTCROP_CELL);
      const gMax = Math.ceil((scrX0 + workPts[workPts.length - 1].x + OUTCROP_CELL) / OUTCROP_CELL);
      for (let gx = gMin; gx <= gMax; gx++) {
        const h1 = cellHash(gx, 71, 409);
        if (h1 < 0.36) continue;
        const h2 = cellHash(gx, 73, 419);
        const h3 = cellHash(gx, 79, 431);
        const wxC = gx * OUTCROP_CELL + h2 * OUTCROP_CELL * 0.72;
        const lxC = wxC - scrX0;
        if (lxC < -56 || lxC > fullSize + 56) continue;
        const hit = sampleChainYAtLocalX(lxC);
        if (!hit || hit.taper < 0.45) continue;

        const pal = sampleCliffPalette(wxC, scrY0 + hit.y);
        const halfW = (26 + h3 * 24) * hit.taper;
        const crestH = (18 + h1 * 14) * hit.taper;
        const skirtH = 10 * hit.taper;
        const by = hit.y;
        const skew = (h2 - 0.5) * halfW * 0.5;
        const pts = [
          [lxC - halfW, by + skirtH * 0.4],
          [lxC - halfW * 0.78, by - crestH * 0.55],
          [lxC - halfW * 0.18 + skew, by - crestH],
          [lxC + halfW * 0.46 + skew * 0.5, by - crestH * 0.68],
          [lxC + halfW, by + skirtH * 0.4],
          [lxC + halfW * 0.35, by + skirtH],
          [lxC - halfW * 0.35, by + skirtH],
        ];
        ctx.save();
        if (isDomain) {
          ctx.fillStyle = 'rgba(24, 21, 18, 0.50)';
        } else if (typeof ctx.createLinearGradient === 'function') {
          const og = ctx.createLinearGradient(0, by - crestH, 0, by + skirtH);
          og.addColorStop(0, pal.sh);
          og.addColorStop(0.45, pal.mid);
          og.addColorStop(0.78, pal.lit);
          og.addColorStop(1, pal.turfRgba(0));
          ctx.fillStyle = og;
        } else {
          ctx.fillStyle = pal.mid;
        }
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = isDomain ? 'rgba(17, 15, 13, 0.80)' : 'rgba(34, 20, 14, 0.46)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        ctx.lineTo(pts[1][0], pts[1][1]);
        ctx.lineTo(pts[2][0], pts[2][1]);
        ctx.lineTo(pts[3][0], pts[3][1]);
        ctx.lineTo(pts[4][0], pts[4][1]);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // --- Pass 2.8 & Pass 3: 崖唇柔墨压边（1,000+ 独立描边合批为 4 次统一 stroke！） ---
  const isNearMicroTerrace = (wx0, wy0) => {
    for (let m = 0; m < MICRO_TERRACES.length; m++) {
      const mt = MICRO_TERRACES[m];
      if (Math.abs(wx0 - mt.cx) < mt.rx * 1.18 && Math.abs(wy0 - mt.cy) < mt.ry * 1.18) return true;
    }
    return false;
  };

  const rimSpans = inkFeatures ? inkFeatures.rimSpans : [];
  if (rimSpans.length > 0) {
    const hiStrong = [];
    const hiSoft = [];
    const inkStrong = [];
    const inkSoft = [];
    const capBlocks = [];

    for (let i = 0; i < rimSpans.length; i += 6) {
      const lx = rimSpans[i];
      const ly = rimSpans[i + 1];
      const nx = rimSpans[i + 3];
      const ny = rimSpans[i + 4];
      const str = rimSpans[i + 5];
      if (str < 0.66) continue;
      // 北向陡崖已由 Pass 2.6 绘制有机斧劈皴岩肩群，此处跳过纯北向虚线勾边以免破坏自然岩脊轮廓！
      if (ny > 0.0052 && Math.abs(nx) < 0.016) continue;
      const nLen = Math.hypot(nx, ny) || 1;
      const tx = -ny / nLen;
      const ty = nx / nLen;
      const outX = -nx / nLen;
      const outY = -ny / nLen;
      const isNorthOrSideDrop = ny > 0.005 || Math.abs(nx) > 0.012;
      const seg = 3.5;

      if (!isDomain) {
        const hDst = isNorthOrSideDrop ? hiStrong : hiSoft;
        hDst.push(lx - outX * 1.4 - tx * seg, ly - outY * 1.4 - ty * seg, lx - outX * 1.4 + tx * seg, ly - outY * 1.4 + ty * seg);
      }
      const iDst = isNorthOrSideDrop ? inkStrong : inkSoft;
      iDst.push(lx - tx * seg, ly - ty * seg, lx + tx * seg, ly + ty * seg);

      if (!isDomain && (i % 18 === 0)) {
        const wxR = scrX0 + lx;
        const wyR = scrY0 + ly + (rimSpans[i + 2] || 0) * CLIFF_H;
        if (isNearMicroTerrace(wxR, wyR)) {
          capBlocks.push(lx, ly);
        }
      }
    }

    const flushSegs = (arr, strokeStyle, lw) => {
      if (!arr.length) return;
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lw;
      ctx.beginPath();
      for (let i = 0; i < arr.length; i += 4) {
        ctx.moveTo(arr[i], arr[i + 1]);
        ctx.lineTo(arr[i + 2], arr[i + 3]);
      }
      ctx.stroke();
    };
    if (!isDomain) {
      flushSegs(hiSoft, 'rgba(248, 226, 182, 0.21)', 1.6);
      flushSegs(hiStrong, 'rgba(248, 226, 182, 0.30)', 2.0);
    }
    flushSegs(inkSoft, isDomain ? 'rgba(17, 15, 13, 0.72)' : 'rgba(42, 24, 15, 0.32)', isDomain ? 1.5 : 1.15);
    flushSegs(inkStrong, isDomain ? 'rgba(17, 15, 13, 0.78)' : 'rgba(42, 24, 15, 0.42)', isDomain ? 1.5 : 1.45);

    if (capBlocks.length) {
      ctx.fillStyle = 'rgba(136, 128, 114, 0.72)';
      ctx.strokeStyle = 'rgba(38, 28, 20, 0.58)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      for (let i = 0; i < capBlocks.length; i += 2) {
        ctx.rect(capBlocks[i] - 3.2, capBlocks[i + 1] - 2.6, 6.4, 4.2);
      }
      ctx.fill(); ctx.stroke();
    }
  }
  // --- Pass 4: 世界坐标确定性手绘地表微细节（石板裂纹、散落碎石、崖脚乱石与贴崖枯草，跨块 100% 无缝！） ---
  const CELL = 64;
  const gx0 = Math.floor((scrX0 - 32) / CELL);
  const gx1 = Math.floor((scrX0 + fullSize + 32) / CELL);
  const gy0 = Math.floor((scrY0 - Math.ceil(1.85 * CLIFF_H) - 32) / CELL);
  const gy1 = Math.floor((scrY0 + fullSize + Math.ceil(3.0 * CLIFF_H)) / CELL);
  const bwTmp = createBiomeWeightObj();

  for (let gy = gy0; gy <= gy1; gy++) {
    for (let gx = gx0; gx <= gx1; gx++) {
      const hA = cellHash(gx, gy, 307);
      if (hA < 0.28) continue; // 稀疏留白，保持宣纸透气感
      const hB = cellHash(gx, gy, 311);
      const hC = cellHash(gx, gy, 313);
      const wx = gx * CELL + hB * CELL;
      const wy = gy * CELL + hC * CELL;
      if (wx < 8 || wx >= WORLD_W - 8 || wy < 8 || wy >= WORLD_H - 8) continue;

      const sx = wx - scrX0;
      if (sx < -26 || sx > fullSize + 26) continue;
      const z = heightCache.sampleZIfReady ? heightCache.sampleZIfReady(wx, wy) : heightCache.sampleZ(wx, wy);
      if (z === null) continue;
      const sy = wy - z * CLIFF_H - scrY0;
      if (sy < -26 || sy > fullSize + 26) continue;

      const sl = heightCache.sampleSlopeIfReady ? heightCache.sampleSlopeIfReady(wx, wy) : heightCache.sampleSlope(wx, wy);
      if (sl === null || sl > 0.025) continue; // 陡崖由 Pass 1-3 处理，此处仅在平地与缓坡落笔
      const rv = heightCache.sampleRiverIfReady ? heightCache.sampleRiverIfReady(wx, wy) : heightCache.sampleRiver(wx, wy);
      if (rv !== null && rv > 0.30 && z < 0.26) continue;

      macroLut.sampleMacroBiome(wx, wy, bwTmp);
      const hType = cellHash(gx, gy, 317);

      // 3.5) 宣纸干湿皴擦笔触：在 1:1 烘焙块上稀疏扫出 2-3 笔宋元披麻/斧劈短皴与石土微粒，消除平滑底图感
      if (!isDomain && hA > 0.44 && hA < 0.76) {
        const isGr = (bwTmp.grassland || 0) > 0.35;
        const isTh = (bwTmp.thunder || 0) > 0.35;
        const isRf = (bwTmp.rainforest || 0) > 0.35;
        const isSn = bwTmp.snow > 0.48;
        const strokeAng = isGr ? (-0.18 + (hB - 0.5) * 0.28) : (isTh ? (0.48 + (hB - 0.5) * 0.36) : ((hB - 0.5) * 0.72));
        const strokes = hA > 0.62 ? 3 : 2;
        ctx.strokeStyle = isSn
          ? 'rgba(104, 124, 142, 0.16)'
          : isTh
            ? 'rgba(26, 32, 46, 0.24)'
            : isRf
              ? 'rgba(28, 72, 52, 0.18)'
              : isGr
                ? 'rgba(102, 112, 54, 0.20)'
                : 'rgba(98, 66, 38, 0.18)';
        ctx.lineWidth = isTh ? 1.15 : 0.95;
        ctx.beginPath();
        for (let st = 0; st < strokes; st++) {
          const ox = (cellHash(gx, gy, 701 + st * 7) - 0.5) * 26;
          const oy = (cellHash(gx, gy, 703 + st * 7) - 0.5) * 14;
          const slen = 10 + cellHash(gx, gy, 705 + st * 7) * 14;
          const dx = Math.cos(strokeAng) * slen;
          const dy = Math.sin(strokeAng) * slen * 0.58;
          ctx.moveTo(sx + ox - dx * 0.5, sy + oy - dy * 0.5);
          ctx.quadraticCurveTo(sx + ox + dy * 0.18, sy + oy - dx * 0.12, sx + ox + dx * 0.5, sy + oy + dy * 0.5);
        }
        ctx.stroke();
      }

      if ((bwTmp.rainforest || 0) > 0.42 && !isDomain && hType < 0.44) {
        // Phase E1-R1 苍翠雨林专属地被微细节：散落湿润宽阔落叶 + 小簇细嫩蕨芽（替代沙漠砂岩裂纹！）
        const leafCnt = hA > 0.65 ? 3 : 2;
        for (let k = 0; k < leafCnt; k++) {
          const lx = sx + (cellHash(gx, gy, 601 + k * 5) - 0.5) * 24;
          const ly = sy + (cellHash(gx, gy, 603 + k * 5) - 0.5) * 14;
          const ang = cellHash(gx, gy, 605 + k * 5) * Math.PI * 2;
          const lLen = 4.5 + cellHash(gx, gy, 607 + k * 5) * 4.5;
          ctx.save();
          ctx.translate(lx, ly);
          ctx.rotate(ang);
          ctx.fillStyle = k === 0 ? 'rgba(34, 86, 56, 0.58)' : (k === 1 ? 'rgba(72, 118, 66, 0.52)' : 'rgba(92, 82, 46, 0.46)');
          ctx.beginPath();
          ctx.moveTo(-lLen, 0);
          ctx.quadraticCurveTo(0, -lLen * 0.46, lLen, 0);
          ctx.quadraticCurveTo(0, lLen * 0.46, -lLen, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      } else if (hType < 0.42 && !isDomain) {
        // 1) 手绘地表砂岩小裂纹（3 段折线 + 微亮边）
        const ang = hB * Math.PI * 2;
        const len = 10 + hC * 16;
        const x1 = sx + Math.cos(ang) * len * 0.5;
        const y1 = sy + Math.sin(ang) * len * 0.32;
        const x2 = x1 + Math.cos(ang + (hA - 0.5) * 1.1) * len * 0.55;
        const y2 = y1 + Math.sin(ang + (hA - 0.5) * 1.1) * len * 0.35;
        ctx.strokeStyle = bwTmp.snow > 0.5
          ? 'rgba(92, 114, 132, 0.26)'
          : (bwTmp.thunder || 0) > 0.40
            ? 'rgba(22, 24, 34, 0.52)'
            : (bwTmp.rainforest || 0) > 0.40
              ? 'rgba(32, 66, 52, 0.30)'
              : 'rgba(72, 46, 28, 0.34)';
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
            ? 'rgba(128, 134, 140, 0.34)'
            : bwTmp.snow > 0.5
              ? '#96a6b2'
              : (bwTmp.thunder || 0) > 0.38
                ? '#3d424e'
                : (bwTmp.rainforest || 0) > 0.38
                  ? '#455c54'
                  : (bwTmp.grassland || 0) > 0.38
                    ? '#a6a48e'
                    : (bwTmp.burnt > 0.45 ? '#5b5148' : '#b8855a');
          ctx.strokeStyle = isDomain
            ? 'rgba(42, 46, 52, 0.34)'
            : (bwTmp.thunder || 0) > 0.38
              ? 'rgba(22, 26, 36, 0.42)'
              : (bwTmp.rainforest || 0) > 0.38
                ? 'rgba(24, 46, 38, 0.38)'
                : 'rgba(54, 34, 22, 0.38)';
          ctx.lineWidth = 0.85;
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
      } else if ((bwTmp.thunder || 0) < 0.42 && (z > 0.20 || (bwTmp.rainforest || 0) > 0.35 || (bwTmp.grassland || 0) > 0.35)) {
        // 3) 几笔细锐手绘草丛（雨林呈青翠蕨叶、草原呈苍劲风草、雪岭呈寒灰）
        if (!isDomain && paintGroundTuft(ctx, sx, sy, bwTmp, hA, hB)) continue;
        const blades = ((bwTmp.rainforest || 0) > 0.35 || (bwTmp.grassland || 0) > 0.35 ? 4 : 3) + (hA > 0.72 ? 2 : 0);
        ctx.strokeStyle = isDomain
          ? 'rgba(17, 15, 13, 0.55)'
          : bwTmp.snow > 0.5
            ? 'rgba(72, 86, 94, 0.52)'
            : (bwTmp.rainforest || 0) > 0.35
              ? 'rgba(34, 88, 62, 0.62)'
              : (bwTmp.grassland || 0) > 0.35
                ? 'rgba(92, 112, 54, 0.58)'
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
  if (!isDomain) paintTerrainWash(ctx, baked);
}
