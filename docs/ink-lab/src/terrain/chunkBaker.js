// Phase 2 · Layer 2 核心像素烘焙器（512 px + 8 px 出血边，BAKE_SCALE = 2 => 264 × 264）
// - 完整复刻 prototype_plateau_v3.html 的 A/B/C/D 四套水墨立体丹霞画风（含 Style C 雪山暖色衰减、Style B 道路避让等高线）；
// - 性能优化：生物群系与大陆长阴影直接查 Layer 0 宏观 LUT（0 次 FBM），颗粒纹理查 256×256 预计算噪声 LUT；
// - 直接返回 CPU 侧 { rgba: Uint8ClampedArray, srcY: Uint16Array }，彻底消除运行时 getImageData GPU 回读！

import { clamp, hash1, lerp, noise2, smoothstep } from '../core/math.js';
import {
  BAKE_SCALE,
  CHUNK_PAD,
  CHUNK_PX,
  CLIFF_H,
  GRID_HIGH,
  HEIGHT_TILE_PX,
  WORLD_H,
  WORLD_W,
} from './continentSpec.js';

export const TERRAIN_STYLES = Object.freeze({
  A: {
    id: 'A', name: 'A 明度结构',
    tier: 1.0, shadow: 0.46, cool: 1.0, fog: 0.40, rim: 0.52, lip: 0.42,
    cliff: 1.00, strata: 1.0, joint: 1.0, grain: 1.0, paper: 0.32, sat: 1.00, warm: 0.00,
    ink: 0.0, mist: 1.0, poster: 0,
  },
  B: {
    id: 'B', name: 'B 水墨线描',
    tier: 0.85, shadow: 0.30, cool: 0.6, fog: 0.24, rim: 0.88, lip: 0.18,
    cliff: 0.92, strata: 0.45, joint: 1.5, grain: 0.5, paper: 0.58, sat: 0.52, warm: -0.02,
    ink: 1.0, mist: 0.65, poster: 0,
  },
  C: {
    id: 'C', name: 'C 暮色丹霞',
    tier: 1.25, shadow: 0.60, cool: 1.35, fog: 0.54, rim: 0.46, lip: 0.52,
    cliff: 1.10, strata: 1.2, joint: 1.0, grain: 0.8, paper: 0.16, sat: 1.38, warm: 0.05,
    ink: 0.0, mist: 1.45, poster: 0,
  },
  D: {
    id: 'D', name: 'D 扁平色块',
    tier: 1.35, shadow: 0.52, cool: 0.8, fog: 0.30, rim: 0.72, lip: 0.30,
    cliff: 1.16, strata: 0.25, joint: 0.3, grain: 0.0, paper: 0.08, sat: 1.12, warm: 0.00,
    ink: 0.6, mist: 0.8, poster: 1,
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

/** 4 点双线性周期无缝采样（零拼接缝、零 42px 块状条纹） */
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

function gradeInto(r, g, b, S, snowWeight, outRgb) {
  const l = r * 0.299 + g * 0.587 + b * 0.114;
  r = l + (r - l) * S.sat;
  g = l + (g - l) * S.sat;
  b = l + (b - l) * S.sat;
  // Style C 雪山保护：snow > 0.45 自动衰减暖偏，确保北域雪山清冷洁白
  const warmScale = snowWeight > 0.45 ? Math.max(0, 1 - (snowWeight - 0.45) * 1.82) : 1.0;
  const wShift = S.warm * 120 * warmScale;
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
  const grain = ((fastNoise(wx * 0.65, wy * 0.65) - 0.5) * 4
    + (fastNoise(wx * 0.18, wy * 0.18) - 0.5) * 7) * S.grain;
  const macro = ((fastNoise(wx * 0.024 + 17, wy * 0.024 + 41) - 0.5) * 0.20
    + (fastNoise(wx * 0.088 + 9, wy * 0.088 + 73) - 0.5) * 0.09) * (0.35 + 0.65 * S.grain);

  const hi = smoothstep(1.30, 2.02, z);
  const lo = smoothstep(0.80, 0.12, z);
  const T = S.tier;
  let r = lerp(210, 210 + 28 * T, hi);
  let g = lerp(192, 192 + 22 * T, hi);
  let b = lerp(158, 158 + 14 * T, hi);
  r = lerp(r, 182, lo * 0.55 * T);
  g = lerp(g, 183, lo * 0.55 * T);
  b = lerp(b, 176, lo * 0.45 * T);

  if (bw.danxia > 0.004) {
    const k = bw.danxia * 0.7;
    r += (224 - r) * k;
    g += (194 - g) * k;
    b += (152 - b) * k;
  }
  if (bw.river > 0.004) {
    const k = bw.river;
    r += (174 - r) * (k * 0.78);
    g += (168 - g) * (k * 0.72);
    b += (146 - b) * (k * 0.65);
  }
  if (bw.snow > 0.004) {
    const k = bw.snow;
    r += (228 - r) * (k * 0.88);
    g += (232 - g) * (k * 0.88);
    b += (232 - b) * (k * 0.90);
  }
  if (bw.burnt > 0.004) {
    const k = bw.burnt;
    r += (108 - r) * (k * 0.78);
    g += (97 - g) * (k * 0.78);
    b += (86 - b) * (k * 0.76);
  }
  if (bw.citadel > 0.004) {
    const k = bw.citadel;
    r += (114 - r) * (k * 0.75);
    g += (116 - g) * (k * 0.75);
    b += (118 - b) * (k * 0.72);
  }

  if (z > 2.55) {
    const peakM = smoothstep(2.55, 3.02, z);
    r += (76 - r) * (peakM * 0.72);
    g += (84 - g) * (peakM * 0.70);
    b += (89 - b) * (peakM * 0.64);
  }

  if (road > 0.04) {
    const wear = smoothstep(0.08, 0.95, road + grain * 0.025);
    // 古驿道青石板微缝与车辙肌理
    const slab = stone
      ? (Math.abs(((wx * 0.042) % 1) - 0.5) < 0.05 || Math.abs(((wy * 0.055) % 1) - 0.5) < 0.05 ? -10 : 0)
      : Math.sin(wy * 0.14 + fastNoise(wx * 0.02, wy * 0.02) * 2.5) * 4.2;
    r = lerp(r, (stone ? 182 : 196) + slab, wear * 0.78);
    g = lerp(g, (stone ? 160 : 156) + slab * 0.92, wear * 0.74);
    b = lerp(b, (stone ? 130 : 108) + slab * 0.85, wear * 0.72);
  } else if (bw.danxia > 0.25 && z > 0.65) {
    // 丹霞台地风蚀沙纹与细石肌理（消除纯色大块空白感）
    const ripple = Math.sin(wx * 0.014 + wy * 0.038 + fastNoise(wx * 0.015, wy * 0.015) * 4.2) * 4.4 * bw.danxia;
    r += ripple;
    g += ripple * 0.88;
    b += ripple * 0.72;
  }

  if (river > 0.05 && z < 0.25) {
    const wM = smoothstep(0.05, 0.55, river);
    const wave = Math.sin(wx * 0.045 + wy * 0.03) * 6;
    r = lerp(r, 82 + wave * 0.4, wM * 0.88);
    g = lerp(g, 112 + wave * 0.5, wM * 0.88);
    b = lerp(b, 114 + wave * 0.6, wM * 0.88);
  }

  const hill = clamp(-nx * 18 - ny * 16, -0.35, 0.28);
  const altTint = clamp((z - 1.0) * 0.08, -0.12, 0.14);
  const sh = clamp(shadow * 1.25, 0, 1);
  const light = (1.0 + hill * 0.60 + altTint) * (1 + macro) * (1 - sh * S.shadow);

  r = r * light + grain;
  g = g * light + grain * 0.95;
  b = b * light + grain * 0.85;

  const cool = clamp(sh * S.cool, 0, 1);
  r = lerp(r, r * 0.84, cool);
  b = lerp(b, b * 1.05, cool);

  const valleyFog = smoothstep(1.05, 0.0, z) * S.fog;
  r = lerp(r, 172, valleyFog);
  g = lerp(g, 188, valleyFog);
  b = lerp(b, 196, valleyFog);

  if (foot > 0) {
    const talus = smoothstep(0.15, 0.75, foot);
    const peb = fastNoise(wx * 1.28, wy * 1.28);
    r = lerp(r, 146 + peb * 28, talus * 0.55);
    g = lerp(g, 131 + peb * 24, talus * 0.55);
    b = lerp(b, 118 + peb * 20, talus * 0.55);
    const ao = 1 - smoothstep(0.35, 1.0, foot) * 0.34;
    r *= ao;
    g *= ao;
    b *= ao * 1.03;
  }

  if (rim > 0) {
    const lip = smoothstep(0.12, 0.56, rim);
    const ink = smoothstep(0.56, 0.94, rim);
    const grass = fastNoise(wx * 0.88, wy * 0.88);
    r = lerp(r, 228 + grass * 16, lip * S.lip);
    g = lerp(g, 210 + grass * 14, lip * S.lip);
    b = lerp(b, 178 + grass * 10, lip * S.lip);
    const k = 1 - ink * Math.min(0.72, S.rim * 1.18);
    r *= k;
    g *= k;
    b *= k;
  }

  gradeInto(r, g, b, S, bw.snow, outRgb);
}

function computeRockFaceColor(x, y, z, nx, ny, shadow, biome, rim, foot, S, outRgb) {
  const wash = fastNoise(x * 0.064, y * 0.112);
  const warm = biome.danxia;
  const dk = 2 - S.cliff;
  let r = (138 + warm * 30) * dk;
  let g = (108 - warm * 14) * dk;
  let b = (86 - warm * 22) * dk;
  r = lerp(r, 112, biome.snow);
  g = lerp(g, 128, biome.snow);
  b = lerp(b, 138, biome.snow);
  const darkRock = Math.max(biome.burnt, biome.citadel);
  r = lerp(r, 88, darkRock);
  g = lerp(g, 84, darkRock);
  b = lerp(b, 79, darkRock);

  const bandCoord = z * 3.1 + (wash - 0.5) * 1.1;
  const bandId = Math.floor(bandCoord);
  const bf = bandCoord - bandId;
  const bandTone = hash1(bandId) - 0.5;
  const seam = smoothstep(0.09, 0.0, bf) + smoothstep(0.91, 1.0, bf);

  const jx = x * 0.34 + (wash - 0.5) * 16;
  const joint = smoothstep(0.80, 0.97, fastNoise(jx, z * 2.6));
  const block = fastNoise(x * 0.17 + 26, z * 10.4) - 0.5;

  const jc = x * 0.013 + y * 0.003 + z * 0.26 + (wash - 0.5) * 0.34;
  const f = jc - Math.floor(jc);
  const facet = smoothstep(0.03, 0.38, f) - smoothstep(0.58, 0.97, f) - 0.42;

  const slope = Math.hypot(nx, ny);
  const flat = 1 - smoothstep(0.006, 0.022, slope);
  const normalLength = Math.hypot(nx, ny, 0.014);
  let light = 0.94 + (nx * 0.18 + ny * 0.13) / normalLength
    - clamp(shadow * 1.25, 0, 1) * 0.30 * (S.shadow / 0.46);
  light += smoothstep(0.25, 0.90, rim) * flat * 0.30;
  light -= smoothstep(0.30, 1.00, foot) * 0.36;

  const pigment = (bandTone * 26 - seam * 18 + block * 18 + facet * 22) * S.strata
    - joint * 34 * S.joint;
  r = r * light + pigment;
  g = g * light + pigment * 0.92;
  b = b * light + pigment * 0.82;

  const ink = 1 - smoothstep(0.80, 0.98, rim) * flat * 0.34 * (S.rim / 0.52);
  r *= ink;
  g *= ink;
  b *= ink;

  const fog = smoothstep(0.35, 1.0, foot) * 0.26 * (S.fog / 0.40);
  r = lerp(r, 158, fog);
  g = lerp(g, 172, fog);
  b = lerp(b, 180, fog);

  gradeInto(r, g, b, S, biome.snow, outRgb);
}

/**
 * 烘焙单个 512 px（含 8 px 出血边）2.5D 列投影视觉分块
 * @returns {{ cx, cy, bw, bh, scrX0, scrY0, rgba: Uint8ClampedArray, srcY: Uint16Array, bakeMs: number }}
 */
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
  const maxLiftPx = Math.ceil(3.3 * CLIFF_H) + 16;

  const wyStart = Math.max(0, Math.floor(scrY0 - 16));
  const wyEnd = Math.min(WORLD_H - 1, Math.ceil(scrY0 + fullSize + maxLiftPx));

  // 预取该视觉块纵向覆盖的全部 Layer 1 高度片（至多 2×2 片），内层循环零 Map 查找！
  const txMin = clamp(Math.floor(Math.max(0, scrX0) / HEIGHT_TILE_PX), 0, 31);
  const txMax = clamp(Math.floor(Math.min(WORLD_W - 1, scrX0 + fullSize) / HEIGHT_TILE_PX), 0, 31);
  const tyMin = clamp(Math.floor(wyStart / HEIGHT_TILE_PX), 0, 18);
  const tyMax = clamp(Math.floor(wyEnd / HEIGHT_TILE_PX), 0, 18);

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
  const tightWyStart = minTileZ > 0.1 && minTileZ < 90
    ? Math.max(wyStart, Math.floor(scrY0 + Math.floor(minTileZ * CLIFF_H) - 16))
    : wyStart;
  const tightWyEnd = Math.min(wyEnd, Math.ceil(scrY0 + fullSize + Math.ceil(maxTileZ * CLIFF_H) + 14));

  const bwObj = { snow: 0, burnt: 0, citadel: 0, river: 0, danxia: 0 };
  const colRgb = [0, 0, 0];
  const faceRgb = [0, 0, 0];
  const prevRgb = [0, 0, 0];

  for (let px = 0; px < bw; px++) {
    const wx = clamp(scrX0 + px * BAKE_SCALE, 0, WORLD_W - 1.001);
    const txIdx = clamp(((wx / HEIGHT_TILE_PX) | 0) - txMin, 0, txMax - txMin);
    let prevPy = null;
    let hasPrev = false;
    let shadow = 0;
    let macroStep = 0;

    for (let wy = tightWyStart; wy <= tightWyEnd; wy += BAKE_SCALE) {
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
      const py = Math.floor((wy - z * CLIFF_H - scrY0) * 0.5);

      if (((prevPy === null || prevPy < 0) && py < 0) || (prevPy !== null && prevPy >= bh && py >= bh)) {
        prevPy = py;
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
      const road = tile.fieldRoad[i00];
      const stone = tile.fieldStone[i00];
      const river = tile.fieldRiver[i00];
      const rim = tile.fieldRim[i00];
      const foot = tile.fieldFoot[i00];
      // Layer 0 宏观表分辨率为 32 px，每 8 px（4 步）采样一次即可获得 4× 超采样精度，节省 75% 查表耗时
      if ((macroStep & 3) === 0) {
        shadow = macroLut.sampleMacroShadow(wx, wy);
        macroLut.sampleMacroBiome(wx, wy, bwObj);
      }
      macroStep += 1;

      computeGroundColor(wx, wy, z, road, stone > 0, river, shadow, nx, ny, bwObj, rim, foot, S, colRgb);

      const rock = smoothstep(0.009, 0.034, slope) * (1 - stone * 0.95);
      if (rock > 0) {
        computeRockFaceColor(wx, wy, z, nx, ny, shadow, bwObj, rim, foot, S, faceRgb);
        colRgb[0] = lerp(colRgb[0], faceRgb[0], rock);
        colRgb[1] = lerp(colRgb[1], faceRgb[1], rock);
        colRgb[2] = lerp(colRgb[2], faceRgb[2], rock);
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

      // Style B / D 常驻等高线乘以 (1 - road) 避让道路与石阶（规格 §4.2）
      if (S.ink > 0 && slope > 0.004) {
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

      prevPy = py;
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
  };
}
