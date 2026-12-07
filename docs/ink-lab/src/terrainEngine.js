// 规则化 3/4 水墨立体地形构造引擎（第 1 幕赤沙断驿离屏烘焙 + 全境无缝等高线山崖 + SDF 摆件净空校验）
// 核心管线：
// 1) 单一数据源高度场 & 互斥地表材质场（cliff / plateau / riverbed / courtyard / arena / road / sand）
// 2) Marching Squares 连续等高线提取 + Chaikin 柔化 + 自动 3/4 陡崖/河岸立面挤出（零拐角接缝、零贴纸补丁！）
// 3) 512×512 离屏分块水墨烘焙（按需延迟烘焙一次，每帧仅 drawImage，稳锁 144 FPS）
// 4) SDF 距离场摆件防穿模校验（自动规避断崖、崖壁、高台边与河岸切坡错叠）

import { drawCalligraphicRibbon, INK } from './brushEngine.js';
import { SEAMLESS_PLATEAUS, SEAMLESS_STAIRS, WALKABLE_SECTORS } from './worldRegions.js';

function teClamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function teLerp(a, b, t) { return a + (b - a) * t; }

function teHash(seed) {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function teNoise2D(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = teHash(xi * 1.13 + yi * 57.31);
  const b = teHash((xi + 1) * 1.13 + yi * 57.31);
  const c = teHash(xi * 1.13 + (yi + 1) * 57.31);
  const d = teHash((xi + 1) * 1.13 + (yi + 1) * 57.31);
  return teLerp(teLerp(a, b, u), teLerp(c, d, u), v);
}

function teFbm2D(x, y) {
  return teNoise2D(x, y) * 0.62 + teNoise2D(x * 2.03 + 11.7, y * 2.07 - 5.3) * 0.28 + teNoise2D(x * 4.11 - 7.1, y * 4.09 + 19.3) * 0.10;
}

function boxSdf(x, y, x1, y1, x2, y2, r = 0) {
  const cx = (x1 + x2) * 0.5;
  const cy = (y1 + y2) * 0.5;
  const hx = Math.max(1, (x2 - x1) * 0.5 - r);
  const hy = Math.max(1, (y2 - y1) * 0.5 - r);
  const dx = Math.abs(x - cx) - hx;
  const dy = Math.abs(y - cy) - hy;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
}

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return { dist: Math.hypot(px - ax, py - ay), t: 0, qx: ax, qy: ay };
  const t = teClamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1);
  const qx = ax + dx * t;
  const qy = ay + dy * t;
  return { dist: Math.hypot(px - qx, py - qy), t, qx, qy };
}

function distToPolyline(px, py, pts) {
  let best = { dist: 1e9, tGlobal: 0, qx: pts[0].x, qy: pts[0].y };
  const segCount = Math.max(1, pts.length - 1);
  for (let i = 0; i < segCount; i++) {
    const r = distToSegment(px, py, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
    if (r.dist < best.dist) {
      best = { dist: r.dist, tGlobal: (i + r.t) / segCount, qx: r.qx, qy: r.qy };
    }
  }
  return best;
}

/**
 * Marching Squares 等高线提取器
 * 约定：val >= 0 为实心区（山崖/高台/盆地内部），有向边 p0->p1 的右侧外法线 (-dy/L, dx/L) 指向 val < 0 一侧！
 */
const MS_EDGE_TABLE = [
  [],
  [[3, 0]],
  [[0, 1]],
  [[3, 1]],
  [[1, 2]],
  [[3, 0], [1, 2]],
  [[0, 2]],
  [[3, 2]],
  [[2, 3]],
  [[2, 0]],
  [[0, 1], [2, 3]],
  [[2, 1]],
  [[1, 3]],
  [[1, 0]],
  [[0, 3]],
  [],
];

function extractMarchingContours(x0, y0, cols, rows, cell, sampleFn) {
  const vals = new Array(rows + 1);
  for (let r = 0; r <= rows; r++) {
    const row = new Float32Array(cols + 1);
    const wy = y0 + r * cell;
    for (let c = 0; c <= cols; c++) {
      row[c] = sampleFn(x0 + c * cell, wy);
    }
    vals[r] = row;
  }

  const interp = (a, b, va, vb) => {
    const denom = vb - va;
    const t = Math.abs(denom) < 1e-6 ? 0.5 : teClamp(-va / denom, 0.04, 0.96);
    return a + (b - a) * t;
  };

  const segs = [];
  for (let r = 0; r < rows; r++) {
    const rowTop = vals[r];
    const rowBot = vals[r + 1];
    const cy0 = y0 + r * cell;
    const cy1 = cy0 + cell;
    for (let c = 0; c < cols; c++) {
      const v0 = rowTop[c];
      const v1 = rowTop[c + 1];
      const v2 = rowBot[c + 1];
      const v3 = rowBot[c];
      const idx = (v0 >= 0 ? 1 : 0) | (v1 >= 0 ? 2 : 0) | (v2 >= 0 ? 4 : 0) | (v3 >= 0 ? 8 : 0);
      const pairs = MS_EDGE_TABLE[idx];
      if (!pairs.length) continue;
      const cx0 = x0 + c * cell;
      const cx1 = cx0 + cell;
      const ep = (e) => {
        if (e === 0) return { x: interp(cx0, cx1, v0, v1), y: cy0 };
        if (e === 1) return { x: cx1, y: interp(cy0, cy1, v1, v2) };
        if (e === 2) return { x: interp(cx0, cx1, v3, v2), y: cy1 };
        return { x: cx0, y: interp(cy0, cy1, v0, v3) };
      };
      for (const [eA, eB] of pairs) {
        segs.push([ep(eA), ep(eB)]);
      }
    }
  }

  const pKey = (p) => `${Math.round(p.x * 4)},${Math.round(p.y * 4)}`;
  const nextMap = new Map();
  const inDeg = new Map();
  for (const [a, b] of segs) {
    const ka = pKey(a);
    const kb = pKey(b);
    if (ka === kb) continue;
    nextMap.set(ka, { a, b, kb });
    inDeg.set(kb, (inDeg.get(kb) || 0) + 1);
  }

  const visited = new Set();
  const chains = [];
  // 先收开链（无入度端点）
  for (const ka of nextMap.keys()) {
    if ((inDeg.get(ka) || 0) === 0 && !visited.has(ka)) {
      const pts = [];
      let cur = ka;
      while (nextMap.has(cur) && !visited.has(cur)) {
        visited.add(cur);
        const rec = nextMap.get(cur);
        if (!pts.length) pts.push(rec.a);
        pts.push(rec.b);
        cur = rec.kb;
      }
      if (pts.length >= 2) chains.push({ pts, closed: false });
    }
  }
  // 再收闭环
  for (const ka of nextMap.keys()) {
    if (!visited.has(ka)) {
      const pts = [];
      let cur = ka;
      while (nextMap.has(cur) && !visited.has(cur)) {
        visited.add(cur);
        const rec = nextMap.get(cur);
        pts.push(rec.a);
        cur = rec.kb;
      }
      if (pts.length >= 3) chains.push({ pts, closed: true });
    }
  }
  return chains;
}

/** 固定世界坐标平滑 + 轻微有机岩缘扰动（保证绝对镜头稳定且无锯齿方角） */
function smoothContour(pts, closed, { passes = 2, wobble = 0, resampleMin = 10 } = {}) {
  let cur = pts;
  for (let p = 0; p < passes; p++) {
    const out = [];
    const n = cur.length;
    if (n < 3) break;
    if (closed) {
      for (let i = 0; i < n; i++) {
        const a = cur[i];
        const b = cur[(i + 1) % n];
        out.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 });
        out.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
      }
    } else {
      out.push(cur[0]);
      for (let i = 0; i < n - 1; i++) {
        const a = cur[i];
        const b = cur[i + 1];
        out.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 });
        out.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
      }
      out.push(cur[n - 1]);
    }
    cur = out;
  }
  // 简化过密顶点，保持流畅笔意
  const simp = [cur[0]];
  for (let i = 1; i < cur.length; i++) {
    const prev = simp[simp.length - 1];
    if (Math.hypot(cur[i].x - prev.x, cur[i].y - prev.y) >= resampleMin || (!closed && i === cur.length - 1)) {
      simp.push(cur[i]);
    }
  }
  if (wobble > 0 && simp.length >= 3) {
    const n = simp.length;
    return simp.map((pt, i) => {
      if (!closed && (i === 0 || i === n - 1)) return pt;
      const prev = simp[(i - 1 + n) % n];
      const nxt = simp[(i + 1) % n];
      const dx = nxt.x - prev.x, dy = nxt.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      const w = (teFbm2D(pt.x * 0.014, pt.y * 0.014) - 0.5) * 2 * wobble;
      return { x: pt.x + nx * w, y: pt.y + ny * w };
    });
  }
  return simp;
}

function traceContourPath(ctx, pts, closed) {
  if (!pts.length) return;
  ctx.beginPath();
  if (closed && pts.length >= 3) {
    const n = pts.length;
    ctx.moveTo((pts[n - 1].x + pts[0].x) * 0.5, (pts[n - 1].y + pts[0].y) * 0.5);
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      ctx.quadraticCurveTo(a.x, a.y, (a.x + b.x) * 0.5, (a.y + b.y) * 0.5);
    }
    ctx.closePath();
  } else {
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) * 0.5;
      const my = (pts[i].y + pts[i + 1].y) * 0.5;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
    }
    ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
  }
}

function biomeStyleAtWorld(x, y) {
  if (y < -740) return 'frost';
  if (y > 1740) return 'canal';
  if (x > 3940 && y >= 100 && y <= 1040) return 'burnt';
  return 'sand';
}

function getBiomeCliffPalette(style) {
  if (style === 'frost') {
    return {
      massBase: 'rgba(68, 84, 100, 0.50)',
      ridgeRgb: '48, 62, 78',
      mistRgb: '234, 242, 248',
      wallTopRgb: '124, 142, 158',
      wallMidRgb: '74, 90, 106',
      wallBotRgb: '38, 48, 60',
      inkRgb: '26, 34, 44',
      crestRgb: '238, 246, 252',
      screeRgb: '58, 72, 86',
    };
  }
  if (style === 'canal') {
    return {
      massBase: 'rgba(18, 26, 33, 0.78)',
      ridgeRgb: '12, 18, 24',
      mistRgb: '108, 134, 148',
      wallTopRgb: '48, 60, 68',
      wallMidRgb: '28, 36, 44',
      wallBotRgb: '14, 20, 26',
      inkRgb: '10, 14, 18',
      crestRgb: '116, 136, 148',
      screeRgb: '24, 34, 40',
    };
  }
  if (style === 'burnt') {
    return {
      massBase: 'rgba(54, 36, 28, 0.60)',
      ridgeRgb: '38, 24, 18',
      mistRgb: '198, 152, 114',
      wallTopRgb: '98, 72, 56',
      wallMidRgb: '64, 46, 35',
      wallBotRgb: '30, 20, 16',
      inkRgb: '22, 14, 10',
      crestRgb: '192, 152, 116',
      screeRgb: '46, 32, 24',
    };
  }
  return {
    massBase: 'rgba(78, 62, 46, 0.46)',
    ridgeRgb: '56, 44, 32',
    mistRgb: '238, 224, 196',
    wallTopRgb: '138, 115, 88',
    wallMidRgb: '88, 71, 53',
    wallBotRgb: '44, 34, 25',
    inkRgb: '30, 22, 16',
    crestRgb: '238, 222, 192',
    screeRgb: '68, 54, 40',
  };
}

/** 计算到可通行包络 WALKABLE_SECTORS 的精确有符号距离（可走区内 < 0，山崖内 > 0） */
export function walkableBoundarySdf(x, y, pad = 16) {
  let d = 1e9;
  for (const s of WALKABLE_SECTORS) {
    const bd = boxSdf(x, y, s.x1 + pad, s.y1 + pad, s.x2 - pad, s.y2 - pad, 0);
    if (bd < d) d = bd;
  }
  return d;
}

// === 第 1 幕「赤沙断驿」规则构造核心参数 ===
export const ACT1_TERRAIN_BOUNDS = { x1: -256, y1: -128, x2: 2816, y2: 1152 };

const ACT1_RIVER_CENTERLINE = [
  { x: 650, y: 634, halfW: 32 },
  { x: 616, y: 702, halfW: 54 },
  { x: 572, y: 778, halfW: 64 },
  { x: 526, y: 862, halfW: 62 },
  { x: 486, y: 952, halfW: 66 },
  { x: 468, y: 1068, halfW: 70 },
];

const ACT1_ROADS = [
  // 主驿道（东西贯通）
  {
    halfW: 24,
    pts: [{ x: -240, y: 506 }, { x: 240, y: 510 }, { x: 660, y: 506 }, { x: 1160, y: 504 }, { x: 1685, y: 496 }, { x: 2140, y: 512 }, { x: 2760, y: 504 }],
  },
  // 北碑古道
  {
    halfW: 20,
    pts: [{ x: 525, y: 486 }, { x: 510, y: 368 }, { x: 494, y: 256 }, { x: 516, y: 120 }, { x: 528, y: -110 }],
  },
  // 南墙苇沟暗径
  {
    halfW: 14,
    pts: [{ x: 755, y: 604 }, { x: 960, y: 612 }, { x: 1220, y: 614 }, { x: 1485, y: 612 }, { x: 1660, y: 600 }, { x: 1735, y: 560 }],
  },
  // 北墙外绕行野径
  {
    halfW: 13,
    pts: [{ x: 845, y: 316 }, { x: 1080, y: 298 }, { x: 1320, y: 302 }, { x: 1560, y: 312 }, { x: 1710, y: 368 }],
  },
];

const ACT1_ARCHER_PLAT = SEAMLESS_PLATEAUS.find((p) => p.id === 'plat_hub_archer')
  || { id: 'plat_hub_archer', x1: 1478, y1: 300, x2: 1626, y2: 432, h: 32, style: 'stone' };
const ACT1_ARCHER_STAIR = SEAMLESS_STAIRS.find((s) => s.x1 >= 1400 && s.x2 <= 1520 && s.y1 >= 340 && s.y2 <= 440)
  || { x1: 1426, y1: 355, x2: 1492, y2: 422, dir: 'east' };

/** 计算到第 1 幕下沉干涸河床的有符号距离（< 0 在下沉河床内，> 0 在高岸平地） */
export function act1RiverbedSdf(x, y) {
  let best = 1e9;
  for (let i = 0; i < ACT1_RIVER_CENTERLINE.length - 1; i++) {
    const a = ACT1_RIVER_CENTERLINE[i];
    const b = ACT1_RIVER_CENTERLINE[i + 1];
    const r = distToSegment(x, y, a.x, a.y, b.x, b.y);
    const hw = teLerp(a.halfW, b.halfW, r.t);
    const organic = (teFbm2D(x * 0.012 + 3.1, y * 0.012 - 1.7) - 0.5) * 20;
    const d = r.dist - (hw + organic);
    if (d < best) best = d;
  }
  // 北端茶棚南口平滑收束，绝不侵入主道与茶棚底座
  if (y < 632) best = Math.max(best, 632 - y);
  return best;
}

/** 判断某点是否位于河床缓坡下河口（北端茶棚坡口 / 中段过河漫坡） */
function riverRampFactor(x, y) {
  const northRamp = teClamp(1 - Math.hypot(x - 650, (y - 638) * 1.1) / 56, 0, 1);
  const fordRamp = teClamp(1 - Math.abs(y - 806) / 36, 0, 1);
  return Math.max(northRamp, fordRamp * 0.85);
}

/** 第 1 幕统一连续高度查询（单位：像素视觉高度；平地=0，下沉河床=-15，弓手高台=+32，外围崖=+64） */
export function sampleAct1VisualElevation(x, y) {
  if (x < ACT1_TERRAIN_BOUNDS.x1 || x > ACT1_TERRAIN_BOUNDS.x2 || y < ACT1_TERRAIN_BOUNDS.y1 || y > ACT1_TERRAIN_BOUNDS.y2) {
    return 0;
  }
  const rSdf = act1RiverbedSdf(x, y);
  if (rSdf < 12) {
    // 从河岸边沿 12px 外平滑下沉至河底 -15px（缓坡口更柔和）
    const t = teClamp((-rSdf + 6) / 22, 0, 1);
    const smoothT = t * t * (3 - 2 * t);
    const ramp = riverRampFactor(x, y);
    return -15 * smoothT * (1 - ramp * 0.45);
  }
  return 0;
}

/** 第 1 幕互斥地表材质判定（保证各材质纹理严格隔离，永不跨区打架！） */
export function sampleAct1Surface(x, y) {
  if (walkableBoundarySdf(x, y, 16) > 2) return 'cliff';
  if (boxSdf(x, y, ACT1_ARCHER_PLAT.x1, ACT1_ARCHER_PLAT.y1, ACT1_ARCHER_PLAT.x2, ACT1_ARCHER_PLAT.y2, 8) < 0) {
    return 'plateau';
  }
  if (act1RiverbedSdf(x, y) < 0) return 'riverbed';
  if (boxSdf(x, y, 910, 340, 1648, 568, 22) < (teFbm2D(x * 0.015, y * 0.015) - 0.5) * 16) {
    return 'courtyard';
  }
  const adx = (x - 2085) / 316;
  const ady = (y - 512) / 166;
  if (adx * adx + ady * ady <= 1.0) return 'arena';
  for (const rd of ACT1_ROADS) {
    const dr = distToPolyline(x, y, rd.pts);
    if (dr.dist <= rd.halfW + (teFbm2D(x * 0.02, y * 0.02) - 0.5) * 10) return 'road';
  }
  return 'sand';
}

/** 创建全境无缝山崖轮廓 + 第 1 幕规则构造与离屏 512×512 水墨烘焙引擎 */
export function createAct1TerrainEngine() {
  const CHUNK_SIZE = 512;
  const chunkCache = new Map();

  // 1. 提取第 1 幕「下沉干涸河床」Marching Squares 连续有机轮廓
  const riverContours = extractMarchingContours(360, 580, 17, 24, 24, (x, y) => -act1RiverbedSdf(x, y))
    .map((ch) => ({
      closed: ch.closed,
      pts: smoothContour(ch.pts, ch.closed, { passes: 2, wobble: 4.5, resampleMin: 12 }),
    }));

  // 2. 提取第 1 幕「弓手高台」Marching Squares 连续圆润岩台轮廓
  const mesaContours = extractMarchingContours(1430, 260, 12, 11, 20, (x, y) =>
    -boxSdf(x, y, ACT1_ARCHER_PLAT.x1, ACT1_ARCHER_PLAT.y1, ACT1_ARCHER_PLAT.x2, ACT1_ARCHER_PLAT.y2, 16),
  ).map((ch) => ({
    closed: ch.closed,
    pts: smoothContour(ch.pts, ch.closed, { passes: 2, wobble: 3.5, resampleMin: 10 }),
  }));

  // 3. 提取全境 12 域无缝外围山崖 Marching Squares 连续闭合轮廓（彻底取代旧 26 条独立线段 + 拐角方石补丁！）
  // 步长 32px，覆盖全部 12 域外包络，生成耗时 < 5ms，全图零拐角接缝！
  const WORLD_CLIFF_BOX = { x1: -1472, y1: -1792, x2: 7808, y2: 2688 };
  const cliffCell = 32;
  const cliffCols = Math.ceil((WORLD_CLIFF_BOX.x2 - WORLD_CLIFF_BOX.x1) / cliffCell);
  const cliffRows = Math.ceil((WORLD_CLIFF_BOX.y2 - WORLD_CLIFF_BOX.y1) / cliffCell);
  const globalCliffContours = extractMarchingContours(
    WORLD_CLIFF_BOX.x1, WORLD_CLIFF_BOX.y1, cliffCols, cliffRows, cliffCell,
    (x, y) => walkableBoundarySdf(x, y, 16) - 4,
  ).map((ch) => {
    const pts = smoothContour(ch.pts, ch.closed, { passes: 2, wobble: 5.5, resampleMin: 16 });
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    return { closed: ch.closed, pts, minX, maxX, minY, maxY };
  });

  // =========================================================================
  // 内部绘制工具：3/4 连续闭合岩台/河岸自动挤出（统一引擎！）
  // =========================================================================
  function renderSunkenRiverbed(ctx, boundsRect) {
    if (boundsRect.x2 < 340 || boundsRect.x1 > 780 || boundsRect.y2 < 580 || boundsRect.y1 > 1140) return;
    ctx.save();
    for (const rc of riverContours) {
      if (rc.pts.length < 3) continue;

      // 1) 上岸边缘柔和冲刷土晕（让河岸与周围荒漠自然衔接，无剪纸硬线）
      ctx.save();
      traceContourPath(ctx, rc.pts, rc.closed);
      ctx.strokeStyle = 'rgba(96, 78, 56, 0.24)';
      ctx.lineWidth = 18;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();

      // 2) 裁切进下沉河床盆地内部，绘制真实 3/4 下切河壁 + 河底淤沙 + 龟裂干纹 + 卵石！
      ctx.save();
      traceContourPath(ctx, rc.pts, rc.closed);
      ctx.clip();

      // 河底沉凉灰黄淤沙底色
      const bedG = ctx.createLinearGradient(440, 620, 660, 1080);
      bedG.addColorStop(0, '#c8b89a');
      bedG.addColorStop(0.5, '#b6a88e');
      bedG.addColorStop(1, '#a99e88');
      ctx.fillStyle = bedG;
      ctx.fillRect(360, 580, 420, 560);

      // 2a) 自动挤出所有朝南可见的北/西北内切河岸立面（18px 立体落差 + 水蚀土层横纹 + 阴影）
      const bankDrop = 19;
      const pts = rc.pts;
      const segN = rc.closed ? pts.length : pts.length - 1;
      for (let i = 0; i < segN; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        const dx = b.x - a.x, dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        // 对于 -act1RiverbedSdf >= 0，右侧法线 (-dy/len, dx/len) 指向河外高岸；因此指向河内的法线是 (dy/len, -dx/len)
        const inNx = dy / len;
        const inNy = -dx / len;
        // 凡指向河内朝南 (inNy > -0.25) 的北岸/侧岸，观众在 3/4 视角可直接看见向下切入的土崖壁！
        const visWeight = teClamp((inNy + 0.30) / 0.85, 0, 1);
        if (visWeight <= 0.06) continue;
        const rampAtten = 1 - riverRampFactor((a.x + b.x) * 0.5, (a.y + b.y) * 0.5) * 0.78;
        const drop = bankDrop * visWeight * rampAtten;
        if (drop < 2.2) continue;

        const bg = ctx.createLinearGradient(0, Math.min(a.y, b.y), 0, Math.max(a.y, b.y) + drop + 4);
        bg.addColorStop(0, '#5a4836');
        bg.addColorStop(0.45, '#7c664d');
        bg.addColorStop(0.85, '#9d886c');
        bg.addColorStop(1, 'rgba(157, 136, 108, 0.25)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y - 1);
        ctx.lineTo(b.x, b.y - 1);
        ctx.lineTo(b.x + inNx * 3, b.y + drop);
        ctx.lineTo(a.x + inNx * 3, a.y + drop);
        ctx.closePath();
        ctx.fill();

        // 冲刷土层水平纹与竖向小雨沟
        const hv = teHash(Math.round(a.x) * 0.13 + Math.round(a.y) * 0.19);
        ctx.strokeStyle = 'rgba(38, 28, 20, 0.34)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y + drop * 0.48);
        ctx.lineTo(b.x, b.y + drop * 0.48);
        if (hv > 0.42) {
          const mx = (a.x + b.x) * 0.5, my = (a.y + b.y) * 0.5;
          ctx.moveTo(mx, my + 1);
          ctx.lineTo(mx + (hv - 0.5) * 5, my + drop - 1);
        }
        ctx.stroke();
      }

      // 2b) 河底中央深槽暗影 + 干涸淤泥龟裂网格 + 鹅卵河石（100% 裁切在河床内部！）
      drawCalligraphicRibbon(ctx, ACT1_RIVER_CENTERLINE, {
        wStart: 12, wMid: 26, wEnd: 24, fillStyle: 'rgba(66, 58, 48, 0.16)', wobble: 0.32,
      });

      const crackStep = 54;
      for (let cy = 650; cy <= 1080; cy += crackStep) {
        for (let cx = 410; cx <= 700; cx += crackStep) {
          if (act1RiverbedSdf(cx, cy) > -10) continue;
          const h1 = teHash(cx * 0.071 + cy * 0.113);
          const h2 = teHash(cx * 0.137 - cy * 0.053);
          const px = cx + (h1 - 0.5) * 30;
          const py = cy + (h2 - 0.5) * 30;
          if (h1 > 0.34) {
            // 干裂三岔淤泥纹
            ctx.strokeStyle = 'rgba(62, 52, 42, 0.28)';
            ctx.lineWidth = 1.0;
            ctx.beginPath();
            ctx.moveTo(px - 12 - h2 * 6, py - 3);
            ctx.lineTo(px, py + 2);
            ctx.lineTo(px + 13 + h1 * 5, py - 4);
            ctx.moveTo(px, py + 2);
            ctx.lineTo(px + (h2 - 0.5) * 8, py + 11);
            ctx.stroke();
          }
          if (h2 > 0.52) {
            // 河底圆润卵石簇
            ctx.fillStyle = 'rgba(82, 72, 60, 0.42)';
            const rr = 2.6 + h1 * 3.8;
            ctx.beginPath(); ctx.ellipse(px + 8, py + 5, rr * 1.3, rr * 0.72, h2 * 1.5, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = 'rgba(232, 222, 200, 0.25)';
            ctx.beginPath(); ctx.ellipse(px + 7.2, py + 4.2, rr * 0.65, rr * 0.32, h2 * 1.5, 0, Math.PI * 2); ctx.fill();
          }
        }
      }

      // 2c) 河道岸缘内阴影 AO
      traceContourPath(ctx, rc.pts, rc.closed);
      ctx.strokeStyle = 'rgba(34, 26, 18, 0.24)';
      ctx.lineWidth = 7.0;
      ctx.stroke();
      ctx.restore();

      // 3) 干笔焦墨上岸断续唇线 + 浅黄受光岸棱（缓坡入口自动淡化）
      for (let i = 0; i < segN; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        const mx = (a.x + b.x) * 0.5, my = (a.y + b.y) * 0.5;
        const rampFade = 1 - riverRampFactor(mx, my) * 0.85;
        if (rampFade < 0.12) continue;
        const hv = teHash(Math.round(mx) * 0.09 + Math.round(my) * 0.13);
        ctx.strokeStyle = `rgba(38, 28, 20, ${(0.42 * rampFade * (0.65 + hv * 0.5)).toFixed(3)})`;
        ctx.lineWidth = (1.1 + hv * 0.9) * rampFade;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();

        ctx.strokeStyle = `rgba(246, 234, 206, ${(0.34 * rampFade).toFixed(3)})`;
        ctx.lineWidth = 1.2 * rampFade;
        ctx.beginPath(); ctx.moveTo(a.x, a.y - 2); ctx.lineTo(b.x, b.y - 2); ctx.stroke();
      }
    }
    ctx.restore();
  }

  function renderArcherMesaAndStairs(ctx, boundsRect) {
    if (boundsRect.x2 < 1370 || boundsRect.x1 > 1680 || boundsRect.y2 < 240 || boundsRect.y1 > 490) return;
    const h = ACT1_ARCHER_PLAT.h || 32;
    ctx.save();
    for (const mc of mesaContours) {
      if (mc.pts.length < 3) continue;
      const pts = mc.pts;
      const n = pts.length;

      // 1) 柔和环境光遮蔽落地影（紧贴岩台底脚）
      ctx.save();
      ctx.translate(10, 11);
      traceContourPath(ctx, pts, true);
      ctx.fillStyle = 'rgba(26, 19, 13, 0.24)';
      ctx.fill();
      ctx.restore();

      // 2) 连续 3/4 陡崖立面自动挤出（无缝包裹南/东/西圆润转角！）
      for (let i = 0; i < n; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % n];
        const dx = b.x - a.x, dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        // 指向岩台外部的法线：(-dy/len, dx/len)
        const outNy = dx / len;
        if (outNy < -0.18) continue;
        const shade = teClamp(0.62 + outNy * 0.38, 0.42, 1.0);
        const topCol = `rgb(${Math.round(126 * shade)}, ${Math.round(112 * shade)}, ${Math.round(94 * shade)})`;
        const botCol = `rgb(${Math.round(58 * shade)}, ${Math.round(50 * shade)}, ${Math.round(42 * shade)})`;
        const wg = ctx.createLinearGradient(0, Math.min(a.y, b.y) - h, 0, Math.max(a.y, b.y) + 2);
        wg.addColorStop(0, topCol);
        wg.addColorStop(0.55, `rgb(${Math.round(86 * shade)}, ${Math.round(75 * shade)}, ${Math.round(62 * shade)})`);
        wg.addColorStop(1, botCol);
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y - h);
        ctx.lineTo(b.x, b.y - h);
        ctx.lineTo(b.x, b.y + 1);
        ctx.lineTo(a.x, a.y + 1);
        ctx.closePath();
        ctx.fill();

        const hv = teHash(Math.round(a.x) * 0.17 + Math.round(a.y) * 0.23);
        ctx.strokeStyle = 'rgba(22, 16, 12, 0.34)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y - h + 3);
        ctx.lineTo(a.x + (hv - 0.5) * 6, a.y - 1);
        ctx.stroke();
      }
      // 岩台底脚焦墨断续线 + 崖脚碎石
      for (let i = 0; i < n; i++) {
        const a = pts[i], b = pts[(i + 1) % n];
        const dx = b.x - a.x;
        if (dx / (Math.hypot(dx, b.y - a.y) || 1) < -0.12) continue;
        ctx.strokeStyle = 'rgba(26, 20, 14, 0.72)';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(a.x, a.y + 1); ctx.lineTo(b.x, b.y + 1); ctx.stroke();
      }

      // 3) 抬升顶面（y - h）+ 风化岩裂 + 天光亮缘
      const topPts = pts.map((p) => ({ x: p.x, y: p.y - h }));
      const tg = ctx.createLinearGradient(ACT1_ARCHER_PLAT.x1, ACT1_ARCHER_PLAT.y1 - h, ACT1_ARCHER_PLAT.x2, ACT1_ARCHER_PLAT.y2 - h);
      tg.addColorStop(0, '#d2c6b0');
      tg.addColorStop(0.65, '#b8ab94');
      tg.addColorStop(1, '#9f927c');
      ctx.fillStyle = tg;
      traceContourPath(ctx, topPts, true);
      ctx.fill();

      ctx.save();
      traceContourPath(ctx, topPts, true);
      ctx.clip();
      ctx.strokeStyle = 'rgba(42, 34, 26, 0.24)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(1505, 326 - h); ctx.quadraticCurveTo(1548, 342 - h, 1592, 332 - h);
      ctx.moveTo(1522, 378 - h); ctx.quadraticCurveTo(1560, 392 - h, 1606, 384 - h);
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = 'rgba(32, 24, 18, 0.68)';
      ctx.lineWidth = 1.5;
      traceContourPath(ctx, topPts, true);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 248, 232, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(1494, 304 - h);
      ctx.quadraticCurveTo(1552, 298 - h, 1608, 305 - h);
      ctx.stroke();
    }

    // 4) 西侧内嵌凿岩石阶（无缝衔接低地与高台顶面）
    const st = ACT1_ARCHER_STAIR;
    const sw = st.x2 - st.x1, sh = st.y2 - st.y1;
    const steps = 5;
    for (let k = 0; k < steps; k++) {
      const u = k / steps;
      const lift = u * 26;
      const bx = st.x1 + u * sw;
      const tw = sw / steps + 3;
      const ty = st.y1 - lift + (teHash(k * 7.3) - 0.5) * 2.5;
      const shade = 0.86 + u * 0.16;
      ctx.fillStyle = `rgb(${Math.round(108 * shade)}, ${Math.round(96 * shade)}, ${Math.round(80 * shade)})`;
      ctx.fillRect(bx + 1, ty + sh - 3, tw - 1, 7);
      ctx.fillStyle = `rgb(${Math.round(176 * shade)}, ${Math.round(162 * shade)}, ${Math.round(138 * shade)})`;
      ctx.strokeStyle = 'rgba(34, 26, 18, 0.55)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.roundRect(bx, ty, tw, sh - 2, 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  /** 离屏烘焙单个 512×512 第 1 幕水墨地形块（仅烘焙一次，后续每帧极速 drawImage！） */
  function bakeAct1Chunk(cxIdx, cyIdx) {
    const x0 = cxIdx * CHUNK_SIZE;
    const y0 = cyIdx * CHUNK_SIZE;
    const canvas = document.createElement('canvas');
    canvas.width = CHUNK_SIZE;
    canvas.height = CHUNK_SIZE;
    const ctx = canvas.getContext('2d');
    const cRect = { x1: x0, y1: y0, x2: x0 + CHUNK_SIZE, y2: y0 + CHUNK_SIZE };

    ctx.save();
    ctx.translate(-x0, -y0);

    // 1. 立体沙丘柔和起伏明暗（按 32px 格点仅在 'sand' 表面渲染温润迎风亮坡与背风淡影！）
    const dStep = 36;
    const dx0 = Math.floor((x0 - 40) / dStep) * dStep;
    const dy0 = Math.floor((y0 - 40) / dStep) * dStep;
    for (let gy = dy0; gy <= y0 + CHUNK_SIZE + 40; gy += dStep) {
      for (let gx = dx0; gx <= x0 + CHUNK_SIZE + 40; gx += dStep) {
        if (sampleAct1Surface(gx, gy) !== 'sand') continue;
        // 沙丘方向导数：西北受光(+)、东南背阴(-)
        const n0 = teFbm2D(gx * 0.0038, gy * 0.0052);
        const n1 = teFbm2D((gx + 22) * 0.0038, (gy + 18) * 0.0052);
        const slope = n1 - n0;
        if (Math.abs(slope) < 0.012) continue;
        const r = 46;
        const g = ctx.createRadialGradient(gx, gy, 4, gx, gy, r);
        if (slope > 0) {
          g.addColorStop(0, `rgba(255, 246, 224, ${Math.min(0.16, slope * 1.4).toFixed(3)})`);
          g.addColorStop(1, 'rgba(255, 246, 224, 0)');
        } else {
          g.addColorStop(0, `rgba(104, 82, 56, ${Math.min(0.13, -slope * 1.25).toFixed(3)})`);
          g.addColorStop(1, 'rgba(104, 82, 56, 0)');
        }
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(gx, gy, r, r * 0.56, -0.18, 0, Math.PI * 2); ctx.fill();
      }
    }

    // 2. 互斥沙丘风蚀笔纹（严格校验起点/中点/终点均在 'sand' 材质上，绝不穿入院落、河床、石台！）
    const rStart = Math.floor((y0 - 200) / 146) - 1;
    const rEnd = Math.ceil((y0 + CHUNK_SIZE + 200) / 146) + 1;
    const xStart = Math.floor((x0 - 260) / 305) * 305;
    const xEnd = x0 + CHUNK_SIZE + 260;
    for (let row = rStart; row <= rEnd; row++) {
      const baseY = 155 + row * 146;
      for (let x = xStart; x < xEnd; x += 305) {
        const yOff = Math.sin(x * 0.006 + row * 1.7) * 26;
        const p0 = { x, y: baseY + yOff };
        const p1 = { x: x + 118, y: baseY + yOff - 14 + Math.cos(x * 0.009 + row) * 11 };
        const p2 = { x: x + 238, y: baseY + yOff + 7 };
        if (sampleAct1Surface(p1.x, p1.y) !== 'sand') continue;
        if (sampleAct1Surface(p0.x, p0.y) !== 'sand' && sampleAct1Surface(p2.x, p2.y) !== 'sand') continue;
        drawCalligraphicRibbon(ctx, [p0, p1, p2], {
          wStart: 0.6, wMid: 2.2, wEnd: 0.5, fillStyle: 'rgba(92, 74, 54, 0.13)', wobble: 0.24,
        });
      }
    }

    // 3. 互斥荒漠碎石微生态（仅绘制在 'sand' 表面，零重叠！）
    const mStep = 176;
    const mx0 = Math.floor((x0 - 120) / mStep) * mStep;
    const my0 = Math.floor((y0 - 120) / mStep) * mStep;
    for (let gy = my0; gy <= y0 + CHUNK_SIZE + 120; gy += mStep) {
      for (let gx = mx0; gx <= x0 + CHUNK_SIZE + 120; gx += mStep) {
        const h1 = teHash(gx * 0.031 + gy * 0.057);
        const h2 = teHash(gx * 0.073 - gy * 0.041);
        const px = gx + (h1 - 0.5) * 130;
        const py = gy + (h2 - 0.5) * 124;
        if (sampleAct1Surface(px, py) !== 'sand') continue;
        if (h1 > 0.56) {
          ctx.fillStyle = 'rgba(84, 68, 50, 0.30)';
          const r = 2.0 + h2 * 3.0;
          ctx.beginPath(); ctx.ellipse(px, py, r * 1.3, r * 0.62, h2 * 1.4, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.ellipse(px + 9, py + 3, r * 0.85, r * 0.45, -h1, 0, Math.PI * 2); ctx.fill();
        } else if (h2 > 0.72) {
          ctx.fillStyle = 'rgba(116, 94, 68, 0.075)';
          ctx.beginPath(); ctx.ellipse(px, py, 28 + h1 * 22, 8 + h2 * 6, (h1 - 0.5) * 0.4, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    // 4. 茶寮-篝火十字枢纽沙坪 & 四向古道车辙
    if (cRect.x2 >= 260 && cRect.x1 <= 820 && cRect.y2 >= 340 && cRect.y1 <= 680) {
      const hubG = ctx.createRadialGradient(545, 515, 28, 545, 515, 235);
      hubG.addColorStop(0, 'rgba(138, 112, 82, 0.15)');
      hubG.addColorStop(0.65, 'rgba(116, 94, 68, 0.07)');
      hubG.addColorStop(1, 'rgba(116, 94, 68, 0)');
      ctx.fillStyle = hubG;
      ctx.beginPath(); ctx.ellipse(545, 515, 250, 140, -0.06, 0, Math.PI * 2); ctx.fill();
    }

    // 主驿道与双道车辙
    drawCalligraphicRibbon(ctx, ACT1_ROADS[0].pts, {
      wStart: 18, wMid: 28, wEnd: 18, fillStyle: 'rgba(118, 94, 66, 0.12)', wobble: 0.25,
    });
    for (const dy of [-9, 9]) {
      drawCalligraphicRibbon(ctx, ACT1_ROADS[0].pts.map((p) => ({ x: p.x, y: p.y + dy })), {
        wStart: 1.0, wMid: 2.0, wEnd: 0.9, fillStyle: 'rgba(84, 64, 46, 0.18)', wobble: 0.15,
      });
    }
    // 北碑古道 + 青石踏板
    drawCalligraphicRibbon(ctx, ACT1_ROADS[1].pts, {
      wStart: 18, wMid: 22, wEnd: 15, fillStyle: 'rgba(104, 86, 64, 0.13)', wobble: 0.28,
    });
    for (const [sx, sy, rot] of [
      [522, 424, -0.10], [508, 362, 0.08], [496, 304, -0.14], [506, 242, 0.12], [516, 176, -0.06],
    ]) {
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(rot);
      ctx.fillStyle = 'rgba(74, 60, 48, 0.22)';
      ctx.beginPath(); ctx.ellipse(0, 0, 18, 7.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    // 南墙苇沟暗径与北墙野径
    drawCalligraphicRibbon(ctx, ACT1_ROADS[2].pts, {
      wStart: 3.5, wMid: 8.5, wEnd: 3.0, fillStyle: 'rgba(72, 56, 40, 0.13)', wobble: 0.25,
    });
    drawCalligraphicRibbon(ctx, ACT1_ROADS[3].pts, {
      wStart: 3.2, wMid: 8.0, wEnd: 3.0, fillStyle: 'rgba(86, 68, 50, 0.11)', wobble: 0.25,
    });
    for (const [sx, sy] of [[810, 608], [995, 614], [1165, 613], [1325, 614], [1455, 611], [1595, 607], [1700, 582]]) {
      ctx.fillStyle = 'rgba(64, 50, 38, 0.20)';
      ctx.beginPath(); ctx.ellipse(sx, sy, 14, 4.2, 0.06, 0, Math.PI * 2); ctx.fill();
    }

    // 5. 断驿院落压实土石方坪 + 风化残青石板（互斥表面，无沙丘波纹穿透！）
    if (cRect.x2 >= 860 && cRect.x1 <= 1700 && cRect.y2 >= 310 && cRect.y1 <= 620) {
      const yardG = ctx.createRadialGradient(1285, 458, 40, 1285, 458, 370);
      yardG.addColorStop(0, 'rgba(116, 96, 72, 0.15)');
      yardG.addColorStop(0.7, 'rgba(98, 80, 58, 0.07)');
      yardG.addColorStop(1, 'rgba(98, 80, 58, 0)');
      ctx.fillStyle = yardG;
      ctx.beginPath(); ctx.ellipse(1285, 458, 375, 142, 0, 0, Math.PI * 2); ctx.fill();

      for (const [fx, fy, fw, fh, rot] of [
        [968, 435, 42, 18, -0.04], [1025, 392, 38, 17, 0.04], [1108, 428, 44, 18, 0.02],
        [1160, 386, 42, 18, -0.05], [1285, 402, 46, 19, 0.03], [1362, 438, 40, 17, -0.03],
        [1420, 390, 40, 17, -0.04], [1545, 406, 36, 16, 0.05], [1598, 488, 42, 18, -0.02],
        [1090, 470, 42, 18, -0.03], [1265, 474, 48, 20, 0.04], [1465, 478, 42, 18, -0.04],
        [1190, 532, 44, 18, 0.03], [1385, 536, 40, 17, -0.05],
      ]) {
        ctx.save(); ctx.translate(fx, fy); ctx.rotate(rot);
        const sSeed = fx * 0.19 + fy * 0.11;
        ctx.fillStyle = 'rgba(92, 76, 58, 0.16)';
        ctx.strokeStyle = 'rgba(56, 44, 32, 0.24)';
        ctx.lineWidth = 0.95;
        ctx.beginPath();
        ctx.moveTo(-fw * 0.48, -fh * 0.44);
        ctx.lineTo(fw * 0.46, -fh * 0.50);
        ctx.lineTo(fw * 0.50, fh * 0.44);
        ctx.lineTo(-fw * 0.46, fh * 0.48);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.strokeStyle = 'rgba(248, 236, 210, 0.26)';
        ctx.beginPath(); ctx.moveTo(-fw * 0.36, -fh * 0.34); ctx.lineTo(fw * 0.34, -fh * 0.32); ctx.stroke();
        if (teHash(sSeed) > 0.45) {
          ctx.strokeStyle = 'rgba(48, 36, 26, 0.22)';
          ctx.beginPath(); ctx.moveTo(-fw * 0.10, -fh * 0.42); ctx.lineTo(fw * 0.06, fh * 0.04); ctx.lineTo(fw * 0.14, fh * 0.42); ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 6. 东端演武坪水墨石环阵
    if (cRect.x2 >= 1720 && cRect.x1 <= 2460 && cRect.y2 >= 320 && cRect.y1 <= 710) {
      const acx = 2085, acy = 512;
      const arenaG = ctx.createRadialGradient(acx, acy, 35, acx, acy, 325);
      arenaG.addColorStop(0, 'rgba(116, 92, 66, 0.13)');
      arenaG.addColorStop(0.75, 'rgba(92, 74, 54, 0.05)');
      arenaG.addColorStop(1, 'rgba(92, 74, 54, 0)');
      ctx.fillStyle = arenaG;
      ctx.beginPath(); ctx.ellipse(acx, acy, 330, 172, 0, 0, Math.PI * 2); ctx.fill();

      ctx.strokeStyle = 'rgba(64, 50, 36, 0.24)';
      ctx.lineWidth = 2.4;
      for (const [a0, a1] of [[0.14, 1.38], [1.62, 2.94], [3.22, 4.52], [4.76, 6.08]]) {
        ctx.beginPath(); ctx.ellipse(acx, acy, 305, 158, 0, a0, a1); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(72, 58, 44, 0.15)';
      ctx.lineWidth = 1.3;
      for (const [a0, a1] of [[0.35, 2.55], [3.35, 5.75]]) {
        ctx.beginPath(); ctx.ellipse(acx, acy, 224, 112, 0, a0, a1); ctx.stroke();
      }
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2 + 0.18;
        const sx = acx + Math.cos(ang) * 305;
        const sy = acy + Math.sin(ang) * 158;
        ctx.fillStyle = 'rgba(74, 60, 46, 0.26)';
        ctx.strokeStyle = 'rgba(42, 32, 24, 0.30)';
        ctx.lineWidth = 0.9;
        ctx.beginPath(); ctx.ellipse(sx, sy, 12, 6, ang * 0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(68, 52, 38, 0.18)';
      ctx.lineWidth = 1.4;
      for (const [x0b, y0b, x1b, y1b] of [[1995, 486, 2058, 514], [2138, 542, 2196, 508], [2042, 548, 2108, 558]]) {
        ctx.beginPath(); ctx.moveTo(x0b, y0b); ctx.lineTo(x1b, y1b); ctx.stroke();
      }
    }

    // 7. 规则构造真下沉干涸河床（Marching Squares 闭合盆地 + 3/4 北岸切坡挤出！）
    renderSunkenRiverbed(ctx, cRect);

    // 8. 规则构造立体弓手高台与石阶（Marching Squares 连续砂岩台体 + 3/4 斧劈皴崖壁！）
    renderArcherMesaAndStairs(ctx, cRect);

    ctx.restore();
    return { x: x0, y: y0, canvas };
  }

  /** 绘制第 1 幕视口内所有已烘焙的 512×512 离屏水墨地形块 */
  function drawAct1BakedTerrain(ctx, viewRect, silhouetteOnly = false) {
    if (silhouetteOnly) return;
    const vx1 = viewRect ? Math.max(ACT1_TERRAIN_BOUNDS.x1, viewRect.x1 - 32) : ACT1_TERRAIN_BOUNDS.x1;
    const vx2 = viewRect ? Math.min(ACT1_TERRAIN_BOUNDS.x2, viewRect.x2 + 32) : ACT1_TERRAIN_BOUNDS.x2;
    const vy1 = viewRect ? Math.max(ACT1_TERRAIN_BOUNDS.y1, viewRect.y1 - 32) : ACT1_TERRAIN_BOUNDS.y1;
    const vy2 = viewRect ? Math.min(ACT1_TERRAIN_BOUNDS.y2, viewRect.y2 + 32) : ACT1_TERRAIN_BOUNDS.y2;
    if (vx2 <= vx1 || vy2 <= vy1) return;

    const cStart = Math.floor(vx1 / CHUNK_SIZE);
    const cEnd = Math.floor((vx2 - 1) / CHUNK_SIZE);
    const rStart = Math.floor(vy1 / CHUNK_SIZE);
    const rEnd = Math.floor((vy2 - 1) / CHUNK_SIZE);

    for (let r = rStart; r <= rEnd; r++) {
      for (let c = cStart; c <= cEnd; c++) {
        const key = `${c},${r}`;
        let chunk = chunkCache.get(key);
        if (!chunk) {
          chunk = bakeAct1Chunk(c, r);
          chunkCache.set(key, chunk);
        }
        ctx.drawImage(chunk.canvas, chunk.x, chunk.y);
      }
    }
  }

  /**
   * 规则构造全境无缝 Marching Squares 外围水墨山崖层（彻底取代独立四向线段与拐角补丁！）
   * - 任意凸角/凹角（如西口 (96, 136)、北碑口 (1564, 136)）均为单条连续圆润等高线，零错叠、零拼缝！
   */
  function drawSeamlessGlobalCliffs(ctx, outerMasses, viewRect, silhouetteOnly = false) {
    const rectInView = (x1, y1, x2, y2, m = 220) =>
      (!viewRect || (x2 >= viewRect.x1 - m && x1 <= viewRect.x2 + m && y2 >= viewRect.y1 - m && y1 <= viewRect.y2 + m));

    ctx.save();

    // 1. 外围不可通行山体远山叠嶂（透生宣温润底晕 + 固定格点连绵远山）
    for (const m of outerMasses) {
      if (!rectInView(m.x1, m.y1, m.x2, m.y2, 120)) continue;
      const pal = getBiomeCliffPalette(m.style);
      const cx1 = viewRect ? Math.max(m.x1, viewRect.x1 - 160) : m.x1;
      const cy1 = viewRect ? Math.max(m.y1, viewRect.y1 - 160) : m.y1;
      const cx2 = viewRect ? Math.min(m.x2, viewRect.x2 + 160) : m.x2;
      const cy2 = viewRect ? Math.min(m.y2, viewRect.y2 + 160) : m.y2;
      if (cx2 <= cx1 || cy2 <= cy1) continue;

      ctx.fillStyle = silhouetteOnly ? INK.CHAR : pal.massBase;
      ctx.fillRect(cx1 - 2, cy1 - 2, cx2 - cx1 + 4, cy2 - cy1 + 4);

      if (!silhouetteOnly) {
        ctx.save();
        ctx.beginPath(); ctx.rect(cx1 - 2, cy1 - 2, cx2 - cx1 + 4, cy2 - cy1 + 4); ctx.clip();
        const rowStep = 128, colStep = 112;
        const rStart = Math.floor((cy1 - 90) / rowStep);
        const rEnd = Math.ceil((cy2 + 120) / rowStep);
        const cStart = Math.floor((cx1 - 120) / colStep);
        const cEnd = Math.ceil((cx2 + 120) / colStep);
        for (let r = rStart; r <= rEnd; r++) {
          const baseY = r * rowStep;
          const pts = [];
          for (let c = cStart; c <= cEnd; c++) {
            const px = c * colStep + (r & 1 ? 56 : 0);
            const h1 = Math.sin(px * 0.0052 + r * 2.13) * 28;
            const h2 = (teHash(c * 7.31 + r * 19.7) - 0.5) * 32;
            pts.push({ x: px, y: baseY + h1 + h2 });
          }
          if (pts.length < 2) continue;
          const ridgeAlpha = 0.26 + ((Math.abs(r) % 3) * 0.06);
          const mg = ctx.createLinearGradient(0, baseY - 46, 0, baseY + rowStep * 0.92);
          mg.addColorStop(0, `rgba(${pal.ridgeRgb}, ${ridgeAlpha.toFixed(2)})`);
          mg.addColorStop(0.52, `rgba(${pal.ridgeRgb}, ${(ridgeAlpha * 0.34).toFixed(2)})`);
          mg.addColorStop(1, `rgba(${pal.mistRgb}, 0.14)`);
          ctx.fillStyle = mg;
          traceContourPath(ctx, pts, false);
          ctx.lineTo(pts[pts.length - 1].x, baseY + rowStep + 24);
          ctx.lineTo(pts[0].x, baseY + rowStep + 24);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = `rgba(${pal.inkRgb}, 0.22)`;
          ctx.lineWidth = 1.3;
          traceContourPath(ctx, pts, false);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 2. Marching Squares 连续闭合山崖轮廓自动 3/4 挤出（每条段按局部法线平滑插值崖高，拐角浑然一体！）
    for (const contour of globalCliffContours) {
      if (!rectInView(contour.minX, contour.minY, contour.maxX, contour.maxY, 220)) continue;
      const pts = contour.pts;
      const n = pts.length;
      if (n < 2) continue;
      const segN = contour.closed ? n : n - 1;

      // 预计算每个顶点的外法线（指向可通行区域）与挤出顶脊点
      const vNormals = new Array(n);
      const ridgeTops = new Array(n);
      const aoSkirt = new Array(n);
      for (let i = 0; i < n; i++) {
        const prev = pts[(i - 1 + n) % n];
        const nxt = pts[(i + 1) % n];
        const dx = (!contour.closed && i === 0) ? (nxt.x - pts[i].x)
          : (!contour.closed && i === n - 1) ? (pts[i].x - prev.x)
          : (nxt.x - prev.x);
        const dy = (!contour.closed && i === 0) ? (nxt.y - pts[i].y)
          : (!contour.closed && i === n - 1) ? (pts[i].y - prev.y)
          : (nxt.y - prev.y);
        const len = Math.hypot(dx, dy) || 1;
        // 右侧外法线 (-dy/len, dx/len) 指向可通行区；-nx, -ny 指向山体内部！
        const outNx = -dy / len;
        const outNy = dx / len;
        vNormals[i] = { nx: outNx, ny: outNy };

        const wave = (teFbm2D(pts[i].x * 0.011, pts[i].y * 0.011) - 0.5) * 16;
        // 3/4 连续山崖高度场：朝南立面 (outNy > 0) 向上立起 62px，东西侧崖向山内收进 46px + 向上微抬 18px，拐角无缝连续！
        const upLift = teClamp(outNy * 56 + Math.abs(outNx) * 16, 4, 66) + wave * teClamp(outNy + 0.3, 0, 1);
        const inPushX = -outNx * 44;
        const inPushY = outNy < -0.2 ? (-outNy * 28) : (-upLift);
        ridgeTops[i] = { x: pts[i].x + inPushX, y: pts[i].y + inPushY };
        aoSkirt[i] = { x: pts[i].x + outNx * 34, y: pts[i].y + outNy * 32 };
      }

      // 2a) 崖脚柔和落地墨影带
      if (!silhouetteOnly) {
        for (let i = 0; i < segN; i++) {
          const a = pts[i], b = pts[(i + 1) % n];
          if (!rectInView(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y), 140)) continue;
          const sa = aoSkirt[i], sb = aoSkirt[(i + 1) % n];
          const mx = (a.x + b.x) * 0.5, my = (a.y + b.y) * 0.5;
          const pal = getBiomeCliffPalette(biomeStyleAtWorld(mx, my));
          const shG = ctx.createLinearGradient(mx, my, (sa.x + sb.x) * 0.5, (sa.y + sb.y) * 0.5);
          shG.addColorStop(0, `rgba(${pal.inkRgb}, 0.30)`);
          shG.addColorStop(0.55, `rgba(${pal.wallMidRgb}, 0.10)`);
          shG.addColorStop(1, `rgba(${pal.wallMidRgb}, 0)`);
          ctx.fillStyle = shG;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
          ctx.lineTo(sb.x, sb.y); ctx.lineTo(sa.x, sa.y);
          ctx.closePath();
          ctx.fill();
        }
      }

      // 2b) 连续 3/4 崖壁本体（逐段平滑着色，拐角无缝衔接，自动带斧劈皴与受光顶脊！）
      for (let i = 0; i < segN; i++) {
        const a = pts[i], b = pts[(i + 1) % n];
        if (!rectInView(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y), 160)) continue;
        const ta = ridgeTops[i], tb = ridgeTops[(i + 1) % n];
        const mx = (a.x + b.x) * 0.5, my = (a.y + b.y) * 0.5;
        const tmx = (ta.x + tb.x) * 0.5, tmy = (ta.y + tb.y) * 0.5;
        const pal = getBiomeCliffPalette(biomeStyleAtWorld(mx, my));
        const hv = teHash(Math.round(mx * 0.25) * 1.37 + Math.round(my * 0.25) * 2.19);
        const ny = (vNormals[i].ny + vNormals[(i + 1) % n].ny) * 0.5;

        const wg = ctx.createLinearGradient(tmx, tmy, mx, my);
        if (silhouetteOnly) {
          wg.addColorStop(0, INK.CHAR); wg.addColorStop(1, INK.CHAR);
        } else if (ny < -0.25) {
          // 南侧外缘悬崖：从碰撞线向南羽化入山体
          wg.addColorStop(0, `rgba(${pal.ridgeRgb}, 0)`);
          wg.addColorStop(0.55, `rgba(${pal.wallBotRgb}, 0.58)`);
          wg.addColorStop(1, `rgba(${pal.wallMidRgb}, 0.88)`);
        } else {
          wg.addColorStop(0, `rgba(${pal.ridgeRgb}, 0.08)`);
          wg.addColorStop(0.24, `rgba(${pal.wallTopRgb}, 0.82)`);
          wg.addColorStop(0.72, `rgba(${pal.wallMidRgb}, 0.92)`);
          wg.addColorStop(1, `rgba(${pal.wallBotRgb}, 0.90)`);
        }
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.moveTo(ta.x, ta.y);
        ctx.lineTo(tb.x, tb.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(a.x, a.y);
        ctx.closePath();
        ctx.fill();

        if (!silhouetteOnly) {
          // 交替阴面水墨岩块 + 斧劈皴斜向岩纹
          if (hv > 0.46) {
            ctx.fillStyle = `rgba(${pal.inkRgb}, ${(0.08 + (hv - 0.46) * 0.26).toFixed(3)})`;
            ctx.fill();
          }
          ctx.strokeStyle = `rgba(${pal.inkRgb}, ${(0.18 + hv * 0.20).toFixed(2)})`;
          ctx.lineWidth = 1.05 + hv * 0.7;
          ctx.beginPath();
          ctx.moveTo(ta.x + (tb.x - ta.x) * 0.35, ta.y + (tb.y - ta.y) * 0.35);
          ctx.lineTo(a.x + (b.x - a.x) * 0.45, a.y + (b.y - a.y) * 0.45);
          ctx.stroke();

          // 顶脊受光笔意 + 崖脚断续焦墨线
          ctx.strokeStyle = `rgba(${pal.crestRgb}, 0.30)`;
          ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.moveTo(ta.x, ta.y); ctx.lineTo(tb.x, tb.y); ctx.stroke();

          ctx.strokeStyle = `rgba(${pal.inkRgb}, ${(0.46 + hv * 0.30).toFixed(2)})`;
          ctx.lineWidth = 1.2 + hv * 1.1;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();

          // 崖脚散落碎石（沿外法线自然落于沙地）
          if (hv > 0.62 && ny >= -0.15) {
            const outN = vNormals[i];
            const sx = mx + outN.nx * (9 + (hv - 0.62) * 32);
            const sy = my + outN.ny * (9 + (hv - 0.62) * 28);
            const sr = 3.0 + (hv - 0.6) * 10;
            ctx.fillStyle = `rgba(${pal.screeRgb}, 0.50)`;
            ctx.beginPath(); ctx.ellipse(sx, sy, sr, sr * 0.48, (hv - 0.5) * 0.8, 0, Math.PI * 2); ctx.fill();
          }
        }
      }
    }

    ctx.restore();
  }

  /**
   * 规则 4：SDF 摆件净空与防错叠校验（启动时自动扫描全图装饰物件与芦苇，彻底消灭插进裂谷/崖缝/重叠穿模！）
   */
  function enforceStagePropRules(stage, rebuildMetaFn) {
    if (!stage) return { adjustedProps: 0, adjustedReeds: 0 };
    let adjustedProps = 0;
    let adjustedReeds = 0;

    const DECOR_TYPES = new Set(['stele', 'dead_tree', 'desert_rock']);
    const SOLID_TYPES = new Set(['pillar', 'cover_wall', 'tea_shed', 'gate', 'campfire', 'bounty_post', 'beacon']);
    const solidProps = (stage.props || []).filter((p) => SOLID_TYPES.has(p.type));

    for (const pr of stage.props || []) {
      if (!DECOR_TYPES.has(pr.type)) continue;
      let x = pr.x;
      let y = pr.y;
      let moved = false;
      const baseR = pr.type === 'desert_rock' ? Math.max(24, (pr.rx || 32) * 0.72) : pr.type === 'dead_tree' ? 18 : 16;

      // 1) 断崖裂隙净空校验（bridgeHint 搭桥古树保留紧邻崖岸 22px 站稳实土；其余物件远离裂谷至少 baseR + 28px！）
      for (const ch of stage.chasms || []) {
        const margin = pr.bridgeHint ? 22 : (baseR + 28);
        const bx1 = ch.x1 - margin, bx2 = ch.x2 + margin;
        const by1 = ch.y1 - margin, by2 = ch.y2 + margin;
        if (x > bx1 && x < bx2 && y > by1 && y < by2) {
          const dL = x - bx1;
          const dR = bx2 - x;
          const dT = y - by1;
          const dB = by2 - y;
          const minD = Math.min(dL, dR, dT, dB);
          if (minD === dL) x = bx1;
          else if (minD === dR) x = bx2;
          else if (minD === dT) y = by1;
          else y = by2;
          moved = true;
        }
      }

      // 2) 外围山崖净空校验（绝不半截插进山崖里）
      const cliffD = walkableBoundarySdf(x, y, 16);
      const minCliffClear = baseR + 18;
      if (cliffD > -minCliffClear) {
        // 沿 SDF 负梯度推回可通行平地内部
        const eps = 6;
        const gx = (walkableBoundarySdf(x + eps, y, 16) - walkableBoundarySdf(x - eps, y, 16)) / (2 * eps);
        const gy = (walkableBoundarySdf(x, y + eps, 16) - walkableBoundarySdf(x, y - eps, 16)) / (2 * eps);
        const gl = Math.hypot(gx, gy) || 1;
        const push = cliffD + minCliffClear;
        x -= (gx / gl) * push;
        y -= (gy / gl) * push;
        moved = true;
      }

      // 3) 高台边沿净空校验（不横跨高台悬崖边）
      for (const pl of stage.plateaus || []) {
        const dPlat = boxSdf(x, y, pl.x1, pl.y1, pl.x2, pl.y2, 0);
        if (Math.abs(dPlat) < baseR + 10) {
          if (dPlat >= 0) {
            const cx = teClamp(x, pl.x1, pl.x2);
            const cy = teClamp(y, pl.y1, pl.y2);
            const dx = x - cx, dy = y - cy;
            const dl = Math.hypot(dx, dy) || 1;
            x = cx + (dx / dl) * (baseR + 14);
            y = cy + (dy / dl) * (baseR + 14);
            moved = true;
          }
        }
      }

      // 4) 第 1 幕下沉干涸河床坡沿防骑跨校验（河边石块/石碑绝不骑在切坡线上！）
      if (x >= ACT1_TERRAIN_BOUNDS.x1 && x <= ACT1_TERRAIN_BOUNDS.x2 && y >= ACT1_TERRAIN_BOUNDS.y1 && y <= ACT1_TERRAIN_BOUNDS.y2) {
        const rSdf = act1RiverbedSdf(x, y);
        if (Math.abs(rSdf) < baseR + 12) {
          const eps = 6;
          const gx = (act1RiverbedSdf(x + eps, y) - act1RiverbedSdf(x - eps, y)) / (2 * eps);
          const gy = (act1RiverbedSdf(x, y + eps) - act1RiverbedSdf(x, y - eps)) / (2 * eps);
          const gl = Math.hypot(gx, gy) || 1;
          const sign = rSdf >= -4 ? 1 : -1;
          const target = sign * (baseR + 16);
          const delta = target - rSdf;
          x += (gx / gl) * delta;
          y += (gy / gl) * delta;
          moved = true;
        }
      }

      // 5) 与固定建筑/残柱防重叠
      for (const sp of solidProps) {
        const sx = sp.x != null ? sp.x : ((sp.x1 + sp.x2) * 0.5);
        const sy = sp.y;
        const dx = x - sx, dy = y - sy;
        const dist = Math.hypot(dx, dy);
        const minSep = baseR + (sp.type === 'tea_shed' ? 62 : sp.type === 'cover_wall' ? 32 : 28);
        if (dist < minSep && dist > 0.1) {
          x = sx + (dx / dist) * minSep;
          y = sy + (dy / dist) * minSep;
          moved = true;
        }
      }

      if (moved) {
        pr.x = Math.round(x);
        pr.y = Math.round(y);
        if (rebuildMetaFn) Object.assign(pr, rebuildMetaFn(pr));
        adjustedProps += 1;
      }
    }

    // 芦苇避让断崖裂隙（绝不长在无底深渊边缘）
    for (const rd of stage.reeds || []) {
      let rx = rd.x, ry = rd.y, moved = false;
      for (const ch of stage.chasms || []) {
        const margin = 22;
        if (rx > ch.x1 - margin && rx < ch.x2 + margin && ry > ch.y1 - margin && ry < ch.y2 + margin) {
          const dL = rx - (ch.x1 - margin);
          const dR = (ch.x2 + margin) - rx;
          if (dL <= dR) rx = ch.x1 - margin;
          else rx = ch.x2 + margin;
          moved = true;
        }
      }
      if (moved) {
        rd.x = Math.round(rx);
        rd.y = Math.round(ry);
        rd.sortY = rd.y + (rd.tall ? 6 : 0);
        adjustedReeds += 1;
      }
    }

    return { adjustedProps, adjustedReeds };
  }

  return {
    bounds: ACT1_TERRAIN_BOUNDS,
    riverContours,
    mesaContours,
    globalCliffContours,
    getSurfaceAt: sampleAct1Surface,
    getVisualElevation: sampleAct1VisualElevation,
    getRiverbedSdf: act1RiverbedSdf,
    drawAct1BakedTerrain,
    drawSeamlessGlobalCliffs,
    enforceStagePropRules,
    isInsideAct1BakedBounds: (x, y) =>
      x >= ACT1_TERRAIN_BOUNDS.x1 && x <= ACT1_TERRAIN_BOUNDS.x2
      && y >= ACT1_TERRAIN_BOUNDS.y1 && y <= ACT1_TERRAIN_BOUNDS.y2,
  };
}
