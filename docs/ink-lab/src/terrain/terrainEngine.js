// 规则化 3/4 水墨立体地形构造引擎（第 1 幕赤沙断驿离屏烘焙 + 全境无缝等高线山崖 + SDF 摆件净空校验）
// 核心管线：
// 1) 单一数据源高度场 & 互斥地表材质场（cliff / plateau / riverbed / courtyard / arena / road / sand）
// 2) Marching Squares 连续等高线提取 + Chaikin 柔化 + 自动 3/4 陡崖/河岸立面挤出（零拐角接缝、零贴纸补丁！）
// 3) 512×512 离屏分块水墨烘焙（按需延迟烘焙一次，每帧仅 drawImage，稳锁 144 FPS）
// 4) SDF 距离场摆件防穿模校验（自动规避断崖、崖壁、高台边与河岸切坡错叠）

import { drawCalligraphicRibbon, INK } from '../render/brushEngine.js';
import { SEAMLESS_PLATEAUS, SEAMLESS_STAIRS, SEAMLESS_WATER_ZONES, WALKABLE_SECTORS } from '../world/worldRegions.js';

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

function teSmoothstep(edge0, edge1, x) {
  const t = teClamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function teSmin(a, b, k = 52) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

const CLIFF_PALETTE_NUMS = {
  sand: {
    mass: [164, 146, 118],
    ridge: [94, 78, 58],
    mist: [228, 214, 186],
    wallTop: [148, 124, 96],
    wallMid: [96, 78, 58],
    wallBot: [52, 41, 30],
    ink: [34, 25, 18],
    crest: [242, 228, 200],
    scree: [76, 62, 46],
  },
  frost: {
    mass: [152, 168, 182],
    ridge: [74, 92, 110],
    mist: [228, 238, 246],
    wallTop: [132, 150, 168],
    wallMid: [82, 98, 116],
    wallBot: [44, 56, 70],
    ink: [28, 38, 48],
    crest: [242, 248, 254],
    scree: [66, 80, 96],
  },
  canal: {
    mass: [58, 72, 82],
    ridge: [26, 36, 44],
    mist: [112, 136, 148],
    wallTop: [62, 76, 86],
    wallMid: [36, 46, 56],
    wallBot: [18, 25, 32],
    ink: [12, 18, 24],
    crest: [134, 154, 166],
    scree: [32, 42, 50],
  },
  burnt: {
    mass: [114, 88, 70],
    ridge: [62, 42, 32],
    mist: [198, 156, 120],
    wallTop: [108, 80, 62],
    wallMid: [68, 48, 36],
    wallBot: [34, 22, 16],
    ink: [22, 14, 10],
    crest: [204, 164, 126],
    scree: [54, 38, 28],
  },
};

function mixRgb3(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function rgbStr(c) { return `${c[0]}, ${c[1]}, ${c[2]}`; }

/** 全境平滑过渡地貌山崖色板（300px 羽化混色，彻底消灭生硬的直线色块切缝！） */
function sampleBlendedCliffPalette(x, y) {
  const nWarp = (teFbm2D(x * 0.004, y * 0.004) - 0.5) * 90;
  const wFrost = teSmoothstep(-560, -900, y + nWarp);
  const wCanal = teSmoothstep(1480, 1860, y + nWarp);
  const wBurnt = teSmoothstep(3740, 4120, x + nWarp)
    * teSmoothstep(1080, 920, y) * teSmoothstep(20, 170, y);

  const pick = (key) => {
    let c = CLIFF_PALETTE_NUMS.sand[key];
    if (wFrost > 0.005) c = mixRgb3(c, CLIFF_PALETTE_NUMS.frost[key], wFrost);
    if (wCanal > 0.005) c = mixRgb3(c, CLIFF_PALETTE_NUMS.canal[key], wCanal);
    if (wBurnt > 0.005) c = mixRgb3(c, CLIFF_PALETTE_NUMS.burnt[key], wBurnt);
    return c;
  };
  const mass = pick('mass');
  return {
    massBase: `rgb(${rgbStr(mass)})`,
    massRgb: rgbStr(mass),
    ridgeRgb: rgbStr(pick('ridge')),
    mistRgb: rgbStr(pick('mist')),
    wallTopRgb: rgbStr(pick('wallTop')),
    wallMidRgb: rgbStr(pick('wallMid')),
    wallBotRgb: rgbStr(pick('wallBot')),
    inkRgb: rgbStr(pick('ink')),
    crestRgb: rgbStr(pick('crest')),
    screeRgb: rgbStr(pick('scree')),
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

/** 有机圆润峡谷视觉山崖 SDF（平滑合并走廊拐角 + 自然岩缘起伏，彻底告别 90° 乐高直角！） */
function visualCliffSdf(x, y) {
  let d = 1e9;
  for (const s of WALKABLE_SECTORS) {
    // 视觉崖壁比碰撞框略微宽敞 10px 并带 32px 圆角，确保有机岩缘永远不会挡住玩家脚步
    const bd = boxSdf(x, y, s.x1 + 6, s.y1 + 6, s.x2 - 6, s.y2 - 6, 32);
    d = d > 1e8 ? bd : teSmin(d, bd, 54);
  }
  const canyonWave = (teFbm2D(x * 0.0085 + 2.3, y * 0.0085 - 1.9) - 0.5) * 24;
  return d + canyonWave;
}

// === 第 1 幕与全境 12 域规则构造核心参数 ===
export const ACT1_TERRAIN_BOUNDS = { x1: -256, y1: -128, x2: 2816, y2: 1152 };
export const WORLD_TERRAIN_BOUNDS = { x1: -1536, y1: -1920, x2: 7936, y2: 2816 };

// 外域 11 区与 4 条走廊古道网络（自然蜿蜒 S 弯 + 断续踏石，彻底告别笔直灰胶带！）
const OUTER_WORLD_ROADS = [
  // 西风沙口古道 (-1,0 -> 0,0)
  { style: 'sand', halfW: 22, ruts: true, pts: [{ x: -1320, y: 505 }, { x: -940, y: 532 }, { x: -520, y: 484 }, { x: -180, y: 506 }] },
  // 北荒残碑林石道 (0,-1 -> 0,-2)
  { style: 'stone', halfW: 20, ruts: false, pts: [{ x: 528, y: -90 }, { x: 655, y: -265 }, { x: 760, y: -460 }, { x: 718, y: -610 }, { x: 742, y: -740 }] },
  // 霜骨绝壁 -> 绝壁剑冢雪道 (0,-2 -> 1,-2)
  { style: 'frost', halfW: 22, ruts: false, pts: [{ x: 260, y: -1235 }, { x: 680, y: -1258 }, { x: 1160, y: -1225 }, { x: 1580, y: -1248 }, { x: 2150, y: -1228 }, { x: 2600, y: -1235 }] },
  // 东关古烽道 -> 焚粮荒营 -> 铁闸关 -> 凉州总坛 东西主官道
  { style: 'sand', halfW: 24, ruts: true, pts: [{ x: 2680, y: 506 }, { x: 3180, y: 522 }, { x: 3680, y: 492 }, { x: 4220, y: 516 }, { x: 4820, y: 496 }, { x: 5360, y: 508 }, { x: 5980, y: 504 }, { x: 6580, y: 505 }, { x: 7340, y: 505 }] },
  // 走廊：干涸古河床 -> 东关南麓
  { style: 'sand', halfW: 18, ruts: false, pts: [{ x: 1620, y: 1185 }, { x: 2060, y: 1142 }, { x: 2540, y: 1118 }, { x: 2740, y: 920 }] },
  // 走廊：绝壁剑冢悬索峡谷 -> 东关北口（自然山径微弯，告别死板直线！）
  { style: 'frost', halfW: 16, ruts: false, pts: [{ x: 2755, y: -740 }, { x: 2728, y: -530 }, { x: 2782, y: -320 }, { x: 2742, y: -105 }, { x: 2765, y: 140 }] },
  // 走廊：无灯水闸排水暗道 -> 东关南口
  { style: 'canal', halfW: 16, ruts: false, pts: [{ x: 2820, y: 1780 }, { x: 2796, y: 1560 }, { x: 2844, y: 1340 }, { x: 2812, y: 1120 }, { x: 2820, y: 940 }] },
  // 走廊：铁闸吊桥南归通道
  { style: 'burnt', halfW: 18, ruts: true, pts: [{ x: 5630, y: 940 }, { x: 5630, y: 1106 }, { x: 4680, y: 1118 }, { x: 3680, y: 1102 }, { x: 2840, y: 1110 }] },
];

// 干涸古河床 (0,1) 蜿蜒主河槽中心线
const SOUTH_RIVERBED_CHANNEL = [
  { x: 468, y: 1020, halfW: 66 },
  { x: 640, y: 1190, halfW: 78 },
  { x: 920, y: 1295, halfW: 86 },
  { x: 1210, y: 1375, halfW: 74 },
  { x: 1490, y: 1480, halfW: 68 },
  { x: 1580, y: 1660, halfW: 60 },
];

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
  const CHUNK_PAD = 8;
  const chunkCache = new Map();
  const cliffChunkCache = new Map();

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

  // 3. 提取全境 12 域有机峡谷外围山崖 Marching Squares 连续闭合轮廓（采用平滑圆角+岩缘噪声 SDF，彻底消除 90° 方框拐角！）
  const WORLD_CLIFF_BOX = { x1: -1536, y1: -1856, x2: 7872, y2: 2752 };
  const cliffCell = 28;
  const cliffCols = Math.ceil((WORLD_CLIFF_BOX.x2 - WORLD_CLIFF_BOX.x1) / cliffCell);
  const cliffRows = Math.ceil((WORLD_CLIFF_BOX.y2 - WORLD_CLIFF_BOX.y1) / cliffCell);
  const globalCliffContours = extractMarchingContours(
    WORLD_CLIFF_BOX.x1, WORLD_CLIFF_BOX.y1, cliffCols, cliffRows, cliffCell,
    (x, y) => visualCliffSdf(x, y),
  ).map((ch) => {
    const pts = smoothContour(ch.pts, ch.closed, { passes: 2, wobble: 8.5, resampleMin: 14 });
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    // 预计算每个山崖轮廓顶点的法线、顶脊点与崖脚投影点（烘焙进 512×512 块时零重复分配！）
    const n = pts.length;
    const vNormals = new Array(n);
    const ridgeTops = new Array(n);
    const aoSkirt = new Array(n);
    for (let i = 0; i < n; i++) {
      const prev = pts[(i - 1 + n) % n];
      const nxt = pts[(i + 1) % n];
      const dx = (!ch.closed && i === 0) ? (nxt.x - pts[i].x)
        : (!ch.closed && i === n - 1) ? (pts[i].x - prev.x)
        : (nxt.x - prev.x);
      const dy = (!ch.closed && i === 0) ? (nxt.y - pts[i].y)
        : (!ch.closed && i === n - 1) ? (pts[i].y - prev.y)
        : (nxt.y - prev.y);
      const len = Math.hypot(dx, dy) || 1;
      const outNx = -dy / len;
      const outNy = dx / len;
      vNormals[i] = { nx: outNx, ny: outNy };
      const wave = (teFbm2D(pts[i].x * 0.011, pts[i].y * 0.011) - 0.5) * 16;
      const upLift = teClamp(outNy * 56 + Math.abs(outNx) * 16, 4, 66) + wave * teClamp(outNy + 0.3, 0, 1);
      const inPushX = -outNx * 44;
      const inPushY = outNy < -0.2 ? (-outNy * 28) : (-upLift);
      ridgeTops[i] = { x: pts[i].x + inPushX, y: pts[i].y + inPushY };
      aoSkirt[i] = { x: pts[i].x + outNx * 34, y: pts[i].y + outNy * 32 };
    }
    return { closed: ch.closed, pts, vNormals, ridgeTops, aoSkirt, minX, maxX, minY, maxY };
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

  /** 离屏烘焙第 1 幕水墨地形内容（供 bakeWorldChunk 在重叠第 1 幕区域时调用） */
  function renderAct1ChunkContent(ctx, cRect) {
    const x0 = cRect.x1;
    const y0 = cRect.y1;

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
  }

  /** 判断某点是否位于外域浅水区内（供暗渠残石板烘焙避让） */
  function isInsideOuterWater(x, y) {
    for (const wz of SEAMLESS_WATER_ZONES) {
      if (x >= wz.x1 && x <= wz.x2 && y >= wz.y1 && y <= wz.y2) return true;
    }
    return false;
  }

  /** 离屏烘焙外域 11 区与 4 条走廊水墨地表特征（古道车辙、古河槽、暗渠残石板、剑冢/铁闸/总坛演武石环！） */
  function renderOuterWorldChunk(ctx, cRect) {
    const x0 = cRect.x1, y0 = cRect.y1;
    const inAct1 = (x, y) =>
      x >= ACT1_TERRAIN_BOUNDS.x1 && x <= ACT1_TERRAIN_BOUNDS.x2
      && y >= ACT1_TERRAIN_BOUNDS.y1 && y <= ACT1_TERRAIN_BOUNDS.y2;

    // 1. 全境立体地形起伏光影 + 水墨等高线山脊坡纹（让雪原、西沙口、北碑林、焚粮营都有真实起伏地貌而非空白纸面！）
    const dStep = 40;
    const dx0 = Math.floor((x0 - 48) / dStep) * dStep;
    const dy0 = Math.floor((y0 - 48) / dStep) * dStep;
    for (let gy = dy0; gy <= cRect.y2 + 48; gy += dStep) {
      for (let gx = dx0; gx <= cRect.x2 + 48; gx += dStep) {
        if (inAct1(gx, gy) || visualCliffSdf(gx, gy) > 8) continue;
        if (gy > 1700) continue; // 暗渠由交错残石板表现
        const n0 = teFbm2D(gx * 0.0032, gy * 0.0044);
        const n1 = teFbm2D((gx + 24) * 0.0032, (gy + 18) * 0.0044);
        const slope = n1 - n0;
        const wFrost = teSmoothstep(-580, -880, gy);
        const wBurnt = teSmoothstep(3760, 4120, gx) * teSmoothstep(1040, 900, gy) * teSmoothstep(40, 180, gy);

        // 1a) 地貌坡面立体明暗（迎风亮坡 + 背阴淡墨坡）
        if (Math.abs(slope) >= 0.010) {
          const r = 56;
          const g = ctx.createRadialGradient(gx, gy, 5, gx, gy, r);
          if (slope > 0) {
            const rgb = wFrost > 0.5 ? '252, 255, 255' : wBurnt > 0.5 ? '194, 146, 108' : '255, 248, 228';
            g.addColorStop(0, `rgba(${rgb}, ${Math.min(wFrost > 0.5 ? 0.28 : 0.19, slope * 1.85).toFixed(3)})`);
            g.addColorStop(1, `rgba(${rgb}, 0)`);
          } else {
            const rgb = wFrost > 0.5 ? '106, 134, 162' : wBurnt > 0.5 ? '38, 22, 16' : '102, 80, 54';
            g.addColorStop(0, `rgba(${rgb}, ${Math.min(wFrost > 0.5 ? 0.22 : 0.17, -slope * 1.65).toFixed(3)})`);
            g.addColorStop(1, `rgba(${rgb}, 0)`);
          }
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.ellipse(gx, gy, r * 1.15, r * 0.62, -0.22, 0, Math.PI * 2); ctx.fill();
        }

        // 1b) 细腻中国山水坡阶等高线笔触（h≈0.38 / 0.58 / 0.72 处落淡墨坡脊，赋予空旷地形清晰层次感！）
        const contourBand = Math.min(Math.abs(n0 - 0.38), Math.abs(n0 - 0.56), Math.abs(n0 - 0.70));
        if (contourBand < 0.018 && teHash(gx * 0.07 + gy * 0.11) > 0.42) {
          const ang = Math.atan2(slope, 0.045) * 0.35 - 0.12;
          const len = 26 + teHash(gx * 0.13 - gy * 0.09) * 28;
          ctx.save();
          ctx.translate(gx, gy);
          ctx.rotate(ang);
          ctx.strokeStyle = wFrost > 0.5
            ? 'rgba(110, 138, 164, 0.24)'
            : wBurnt > 0.5
              ? 'rgba(48, 30, 22, 0.24)'
              : 'rgba(104, 82, 56, 0.19)';
          ctx.lineWidth = 1.35;
          ctx.beginPath();
          ctx.moveTo(-len * 0.5, 0);
          ctx.quadraticCurveTo(0, -6, len * 0.5, 2);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // 1.5 地貌过渡柔和羽化色带（沙地 <-> 霜雪 / 沙地 <-> 焦土，消除一切水平/垂直生硬切线！）
    if (cRect.y1 <= -560 && cRect.y2 >= -940) {
      const fg = ctx.createLinearGradient(0, -560, 0, -920);
      fg.addColorStop(0, 'rgba(218, 232, 244, 0)');
      fg.addColorStop(0.55, 'rgba(214, 228, 240, 0.18)');
      fg.addColorStop(1, 'rgba(210, 226, 240, 0.32)');
      ctx.fillStyle = fg;
      ctx.fillRect(cRect.x1, Math.max(cRect.y1, -940), cRect.x2 - cRect.x1, Math.min(cRect.y2, -560) - Math.max(cRect.y1, -940));
    }
    if (cRect.x1 <= 4160 && cRect.x2 >= 3760 && cRect.y1 <= 1040 && cRect.y2 >= 80) {
      const bg = ctx.createLinearGradient(3760, 0, 4160, 0);
      bg.addColorStop(0, 'rgba(72, 46, 32, 0)');
      bg.addColorStop(0.55, 'rgba(66, 42, 30, 0.14)');
      bg.addColorStop(1, 'rgba(58, 36, 26, 0.24)');
      ctx.fillStyle = bg;
      ctx.fillRect(Math.max(cRect.x1, 3760), Math.max(cRect.y1, 80), Math.min(cRect.x2, 4160) - Math.max(cRect.x1, 3760), Math.min(cRect.y2, 1040) - Math.max(cRect.y1, 80));
    }

    // 2. 外域风蚀笔纹 / 霜崖风雪纹（离屏固化，不再每帧调用 drawCalligraphicRibbon 重算！）
    const rStart = Math.floor((y0 - 200) / 146) - 1;
    const rEnd = Math.ceil((y0 + CHUNK_SIZE + 200) / 146) + 1;
    const xStart = Math.floor((x0 - 260) / 305) * 305;
    const xEnd = x0 + CHUNK_SIZE + 260;
    for (let row = rStart; row <= rEnd; row++) {
      const baseY = 155 + row * 146;
      if (baseY > 1650) continue;
      for (let x = xStart; x < xEnd; x += 305) {
        const yOff = Math.sin(x * 0.006 + row * 1.7) * 26;
        const p0 = { x, y: baseY + yOff };
        const p1 = { x: x + 118, y: baseY + yOff - 14 + Math.cos(x * 0.009 + row) * 11 };
        const p2 = { x: x + 238, y: baseY + yOff + 7 };
        if (inAct1(p1.x, p1.y) || walkableBoundarySdf(p1.x, p1.y, 16) > 2 || isInsideOuterWater(p1.x, p1.y)) continue;
        const isFrost = p1.y < -740;
        const isBurnt = p1.x >= 3960 && p1.y >= 100 && p1.y <= 980;
        const fill = isFrost ? 'rgba(134, 158, 182, 0.16)' : isBurnt ? 'rgba(42, 26, 20, 0.16)' : 'rgba(92, 74, 54, 0.13)';
        drawCalligraphicRibbon(ctx, [p0, p1, p2], { wStart: 0.6, wMid: 2.2, wEnd: 0.5, fillStyle: fill, wobble: 0.24 });
      }
    }

    // 3. 外域风化碎石与干笔沙晕（离屏固化，消除每帧散石绘制）
    const mStep = 176;
    const mx0 = Math.floor((x0 - 120) / mStep) * mStep;
    const my0 = Math.floor((y0 - 120) / mStep) * mStep;
    for (let gy = my0; gy <= y0 + CHUNK_SIZE + 120; gy += mStep) {
      for (let gx = mx0; gx <= x0 + CHUNK_SIZE + 120; gx += mStep) {
        const h1 = teHash(gx * 0.031 + gy * 0.057);
        const h2 = teHash(gx * 0.073 - gy * 0.041);
        const px = gx + (h1 - 0.5) * 130;
        const py = gy + (h2 - 0.5) * 124;
        if (py > 1680 || inAct1(px, py) || walkableBoundarySdf(px, py, 16) > 2 || isInsideOuterWater(px, py)) continue;
        const isFrost = py < -740;
        const isBurnt = px >= 3960 && py >= 100 && py <= 980;
        if (h1 > 0.56) {
          ctx.fillStyle = isFrost ? 'rgba(92, 108, 124, 0.32)' : isBurnt ? 'rgba(46, 32, 26, 0.34)' : 'rgba(84, 68, 50, 0.30)';
          const r = 2.0 + h2 * 3.0;
          ctx.beginPath(); ctx.ellipse(px, py, r * 1.3, r * 0.62, h2 * 1.4, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.ellipse(px + 9, py + 3, r * 0.85, r * 0.45, -h1, 0, Math.PI * 2); ctx.fill();
        } else if (h2 > 0.72) {
          ctx.fillStyle = isFrost ? 'rgba(156, 178, 198, 0.11)' : isBurnt ? 'rgba(56, 36, 26, 0.10)' : 'rgba(116, 94, 68, 0.075)';
          ctx.beginPath(); ctx.ellipse(px, py, 28 + h1 * 22, 8 + h2 * 6, (h1 - 0.5) * 0.4, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    // 4. 南境暗渠交错风化残青石板（从 worldStage 每帧重算迁入离屏烘焙！）
    if (cRect.y2 >= 1700 && cRect.y1 <= 2580 && cRect.x2 >= 60 && cRect.x1 <= 3300) {
      const rowH = 74, colW = 114;
      const r0 = Math.max(Math.floor(1730 / rowH), Math.floor((cRect.y1 - 60) / rowH));
      const r1 = Math.min(Math.ceil(2550 / rowH), Math.ceil((cRect.y2 + 60) / rowH));
      const c0 = Math.max(Math.floor(80 / colW), Math.floor((cRect.x1 - 80) / colW));
      const c1 = Math.min(Math.ceil(3260 / colW), Math.ceil((cRect.x2 + 80) / colW));
      for (let r = r0; r <= r1; r++) {
        const sy = r * rowH;
        const enterFade = teClamp((sy - 1715) / 195, 0, 1);
        if (enterFade <= 0.04) continue;
        const rowShift = (r & 1) ? colW * 0.5 : 0;
        for (let c = c0; c <= c1; c++) {
          const sx = c * colW + rowShift;
          const h = teHash(c * 13.7 + r * 29.3);
          if (h < 0.42) continue;
          const cx = sx + colW * 0.5, cy = sy + rowH * 0.5;
          if (walkableBoundarySdf(cx, cy, 16) > 0 || isInsideOuterWater(cx, cy)) continue;
          const sw = 72 + (h - 0.42) * 34;
          const sh = 42 + teHash(c * 7.1 - r * 19.1) * 16;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate((teHash(c * 5.3 + r * 11.7) - 0.5) * 0.08);
          ctx.fillStyle = `rgba(38, 52, 60, ${(0.11 * enterFade).toFixed(3)})`;
          ctx.strokeStyle = `rgba(22, 32, 40, ${(0.22 * enterFade).toFixed(3)})`;
          ctx.lineWidth = 1.05;
          ctx.beginPath();
          ctx.moveTo(-sw * 0.48, -sh * 0.44);
          ctx.lineTo(sw * 0.46, -sh * 0.50);
          ctx.lineTo(sw * 0.50, sh * 0.44);
          ctx.lineTo(-sw * 0.45, sh * 0.48);
          ctx.closePath();
          ctx.fill(); ctx.stroke();
          ctx.strokeStyle = `rgba(176, 198, 210, ${(0.14 * enterFade).toFixed(3)})`;
          ctx.beginPath(); ctx.moveTo(-sw * 0.36, -sh * 0.34); ctx.lineTo(sw * 0.32, -sh * 0.34); ctx.stroke();
          ctx.restore();
        }
      }
    }

    // 5. 全境古道网络与双道车辙（连通外域 11 区与 4 条走廊！）
    for (const rd of OUTER_WORLD_ROADS) {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const p of rd.pts) {
        if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
      }
      if (cRect.x2 < minX - 60 || cRect.x1 > maxX + 60 || cRect.y2 < minY - 60 || cRect.y1 > maxY + 60) continue;
      const roadFill = rd.style === 'frost'
        ? 'rgba(138, 158, 178, 0.16)'
        : rd.style === 'canal'
          ? 'rgba(42, 58, 68, 0.18)'
          : rd.style === 'burnt'
            ? 'rgba(64, 44, 34, 0.18)'
            : 'rgba(116, 92, 66, 0.13)';
      drawCalligraphicRibbon(ctx, rd.pts, { wStart: rd.halfW * 0.8, wMid: rd.halfW * 1.15, wEnd: rd.halfW * 0.8, fillStyle: roadFill, wobble: 0.24 });
      if (rd.ruts) {
        const rutColor = rd.style === 'burnt' ? 'rgba(44, 28, 22, 0.22)' : 'rgba(84, 64, 46, 0.18)';
        for (const dy of [-9, 9]) {
          drawCalligraphicRibbon(ctx, rd.pts.map((p) => ({ x: p.x, y: p.y + dy })), {
            wStart: 1.0, wMid: 2.0, wEnd: 0.9, fillStyle: rutColor, wobble: 0.15,
          });
        }
      }
    }

    // 6. 干涸古河床 (0,1) 蜿蜒主河槽 + 龟裂淤沙 + 岸坡干纹（补齐古河床地貌特征！）
    if (cRect.x2 >= 360 && cRect.x1 <= 1700 && cRect.y2 >= 980 && cRect.y1 <= 1740) {
      drawCalligraphicRibbon(ctx, SOUTH_RIVERBED_CHANNEL, {
        wStart: 56, wMid: 78, wEnd: 54, fillStyle: 'rgba(104, 96, 78, 0.22)', wobble: 0.30,
      });
      drawCalligraphicRibbon(ctx, SOUTH_RIVERBED_CHANNEL, {
        wStart: 32, wMid: 46, wEnd: 30, fillStyle: 'rgba(72, 64, 52, 0.16)', wobble: 0.26,
      });
      // 河床干裂纹与河卵石
      ctx.strokeStyle = 'rgba(56, 48, 38, 0.24)';
      ctx.lineWidth = 1.1;
      for (let i = 0; i < SOUTH_RIVERBED_CHANNEL.length - 1; i++) {
        const a = SOUTH_RIVERBED_CHANNEL[i], b = SOUTH_RIVERBED_CHANNEL[i + 1];
        for (let k = 0; k < 5; k++) {
          const u = (k + 0.5) / 5;
          const cx = teLerp(a.x, b.x, u) + (teHash(i * 11 + k * 7) - 0.5) * 44;
          const cy = teLerp(a.y, b.y, u) + (teHash(i * 17 + k * 13) - 0.5) * 32;
          ctx.beginPath();
          ctx.moveTo(cx - 12, cy - 3); ctx.lineTo(cx, cy + 4); ctx.lineTo(cx + 14, cy - 2);
          ctx.moveTo(cx, cy + 4); ctx.lineTo(cx + 3, cy + 12);
          ctx.stroke();
        }
      }
    }

    // 7. 北荒残碑林 (0,-1) 石碑古坛青石铺地
    if (cRect.x2 >= 500 && cRect.x1 <= 1040 && cRect.y2 >= -640 && cRect.y1 <= -320) {
      const ng = ctx.createRadialGradient(770, -472, 24, 770, -472, 245);
      ng.addColorStop(0, 'rgba(92, 82, 68, 0.18)');
      ng.addColorStop(1, 'rgba(92, 82, 68, 0)');
      ctx.fillStyle = ng;
      ctx.beginPath(); ctx.ellipse(770, -472, 250, 130, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(66, 56, 44, 0.20)';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(770, -472, 215, 108, 0, 0.2, 2.9); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(770, -472, 215, 108, 0, 3.3, 6.0); ctx.stroke();
    }

    // 8. 绝壁剑冢 (1,-2) 沈孤鸿霜雪演武石环 + 辐射剑痕
    if (cRect.x2 >= 2200 && cRect.x1 <= 3000 && cRect.y2 >= -1460 && cRect.y1 <= -1000) {
      const scx = 2600, scy = -1235;
      const sg = ctx.createRadialGradient(scx, scy, 30, scx, scy, 315);
      sg.addColorStop(0, 'rgba(130, 152, 174, 0.18)');
      sg.addColorStop(1, 'rgba(130, 152, 174, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.ellipse(scx, scy, 320, 170, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(72, 90, 108, 0.30)';
      ctx.lineWidth = 2.4;
      for (const [a0, a1] of [[0.12, 1.38], [1.66, 2.96], [3.24, 4.54], [4.80, 6.10]]) {
        ctx.beginPath(); ctx.ellipse(scx, scy, 288, 152, 0, a0, a1); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(84, 106, 126, 0.22)';
      ctx.lineWidth = 1.4;
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2 + 0.35;
        ctx.beginPath();
        ctx.moveTo(scx + Math.cos(ang) * 90, scy + Math.sin(ang) * 48);
        ctx.lineTo(scx + Math.cos(ang) * 230, scy + Math.sin(ang) * 122);
        ctx.stroke();
      }
    }

    // 9. 铁闸关 (3,0) 严拓焦土堡垒石坪 + 玄铁演武石环
    if (cRect.x2 >= 5320 && cRect.x1 <= 6120 && cRect.y2 >= 310 && cRect.y1 <= 710) {
      const ycx = 5720, ycy = 505;
      const yg = ctx.createRadialGradient(ycx, ycy, 36, ycx, ycy, 300);
      yg.addColorStop(0, 'rgba(64, 44, 34, 0.22)');
      yg.addColorStop(1, 'rgba(64, 44, 34, 0)');
      ctx.fillStyle = yg;
      ctx.beginPath(); ctx.ellipse(ycx, ycy, 305, 160, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(46, 30, 22, 0.34)';
      ctx.lineWidth = 2.6;
      for (const [a0, a1] of [[0.18, 1.42], [1.68, 2.95], [3.25, 4.52], [4.78, 6.04]]) {
        ctx.beginPath(); ctx.ellipse(ycx, ycy, 272, 142, 0, a0, a1); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(186, 118, 56, 0.20)';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.ellipse(ycx, ycy, 198, 102, 0, 0, Math.PI * 2); ctx.stroke();
    }

    // 10. 凉州镇抚总坛 (4,0) 谢无咎终局仪仗大道 + 官阶石坪 + 血月玄墨大坛！
    if (cRect.x2 >= 6340 && cRect.x1 <= 7660 && cRect.y2 >= 180 && cRect.y1 <= 840) {
      // 东西中轴青黑官阶御道石板
      for (let sx = 6420; sx <= 7480; sx += 92) {
        if (sx + 92 < cRect.x1 || sx - 92 > cRect.x2) continue;
        for (const sy of [442, 505, 568]) {
          ctx.fillStyle = 'rgba(38, 30, 34, 0.22)';
          ctx.strokeStyle = 'rgba(20, 16, 18, 0.32)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.roundRect(sx - 38, sy - 22, 76, 44, 2);
          ctx.fill(); ctx.stroke();
          ctx.strokeStyle = 'rgba(198, 164, 118, 0.14)';
          ctx.beginPath(); ctx.moveTo(sx - 32, sy - 16); ctx.lineTo(sx + 30, sy - 16); ctx.stroke();
        }
      }
      // 西侧三级登坛仪仗石阶 (x ≈ 6840..6895)
      if (cRect.x2 >= 6820 && cRect.x1 <= 6920) {
        for (let st = 0; st < 3; st++) {
          const sx = 6842 + st * 18;
          ctx.fillStyle = `rgba(48, 36, 38, ${(0.28 + st * 0.06).toFixed(2)})`;
          ctx.strokeStyle = 'rgba(214, 168, 86, 0.30)';
          ctx.lineWidth = 1.3;
          ctx.fillRect(sx, 336, 14, 338);
          ctx.strokeRect(sx, 336, 14, 338);
        }
      }
      // 终局玄墨总坛双重大石环阵 (cx=7210, cy=505)
      const zcx = 7210, zcy = 505;
      const zg = ctx.createRadialGradient(zcx, zcy, 40, zcx, zcy, 335);
      zg.addColorStop(0, 'rgba(84, 28, 26, 0.22)');
      zg.addColorStop(0.65, 'rgba(34, 24, 28, 0.16)');
      zg.addColorStop(1, 'rgba(34, 24, 28, 0)');
      ctx.fillStyle = zg;
      ctx.beginPath(); ctx.ellipse(zcx, zcy, 340, 180, 0, 0, Math.PI * 2); ctx.fill();

      ctx.strokeStyle = 'rgba(196, 146, 68, 0.36)';
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.ellipse(zcx, zcy, 302, 158, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(166, 44, 36, 0.34)';
      ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.ellipse(zcx, zcy, 224, 116, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(218, 174, 96, 0.26)';
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.ellipse(zcx, zcy, 124, 64, 0, 0, Math.PI * 2); ctx.stroke();

      // 八方玄墨坛柱基座石钉
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2;
        const bx = zcx + Math.cos(ang) * 302;
        const by = zcy + Math.sin(ang) * 158;
        ctx.fillStyle = 'rgba(34, 24, 26, 0.52)';
        ctx.strokeStyle = 'rgba(210, 162, 82, 0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.ellipse(bx, by, 14, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
  }

  /** 离屏烘焙单个 512×512 全境水墨地形块（带 8px 溢出出血边，彻底根除缩放时的 1px 白色接缝！） */
  function bakeWorldChunk(cxIdx, cyIdx) {
    const x0 = cxIdx * CHUNK_SIZE;
    const y0 = cyIdx * CHUNK_SIZE;
    const canvas = document.createElement('canvas');
    canvas.width = CHUNK_SIZE + CHUNK_PAD * 2;
    canvas.height = CHUNK_SIZE + CHUNK_PAD * 2;
    const ctx = canvas.getContext('2d');
    const cRect = {
      x1: x0 - CHUNK_PAD,
      y1: y0 - CHUNK_PAD,
      x2: x0 + CHUNK_SIZE + CHUNK_PAD,
      y2: y0 + CHUNK_SIZE + CHUNK_PAD,
    };

    ctx.save();
    ctx.translate(-x0 + CHUNK_PAD, -y0 + CHUNK_PAD);

    const overlapsAct1 = !(cRect.x2 < ACT1_TERRAIN_BOUNDS.x1 || cRect.x1 > ACT1_TERRAIN_BOUNDS.x2
      || cRect.y2 < ACT1_TERRAIN_BOUNDS.y1 || cRect.y1 > ACT1_TERRAIN_BOUNDS.y2);
    const fullyInsideAct1 = cRect.x1 >= ACT1_TERRAIN_BOUNDS.x1 && cRect.x2 <= ACT1_TERRAIN_BOUNDS.x2
      && cRect.y1 >= ACT1_TERRAIN_BOUNDS.y1 && cRect.y2 <= ACT1_TERRAIN_BOUNDS.y2;

    if (overlapsAct1) {
      renderAct1ChunkContent(ctx, cRect);
    }
    if (!fullyInsideAct1) {
      renderOuterWorldChunk(ctx, cRect);
    }

    ctx.restore();
    return { x: x0, y: y0, canvas };
  }

  /** 绘制全境 12 域视口内所有已烘焙的 512×512 离屏水墨地形块（源图裁剪出血边，零白线接缝！） */
  function drawAct1BakedTerrain(ctx, viewRect, silhouetteOnly = false) {
    if (silhouetteOnly) return;
    const vx1 = viewRect ? Math.max(WORLD_TERRAIN_BOUNDS.x1, viewRect.x1 - 32) : WORLD_TERRAIN_BOUNDS.x1;
    const vx2 = viewRect ? Math.min(WORLD_TERRAIN_BOUNDS.x2, viewRect.x2 + 32) : WORLD_TERRAIN_BOUNDS.x2;
    const vy1 = viewRect ? Math.max(WORLD_TERRAIN_BOUNDS.y1, viewRect.y1 - 32) : WORLD_TERRAIN_BOUNDS.y1;
    const vy2 = viewRect ? Math.min(WORLD_TERRAIN_BOUNDS.y2, viewRect.y2 + 32) : WORLD_TERRAIN_BOUNDS.y2;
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
          chunk = bakeWorldChunk(c, r);
          chunkCache.set(key, chunk);
        }
        ctx.drawImage(
          chunk.canvas,
          CHUNK_PAD - 0.5, CHUNK_PAD - 0.5, CHUNK_SIZE + 1, CHUNK_SIZE + 1,
          chunk.x - 0.5, chunk.y - 0.5, CHUNK_SIZE + 1, CHUNK_SIZE + 1,
        );
      }
    }
  }

  /** 追踪全境不可通行外围山体连续掩码（Jordan evenodd：外框减可走峡谷+保留走廊间山岛，彻底消灭矩形山体拼接！） */
  function traceMountainExteriorPath(ctx) {
    ctx.beginPath();
    ctx.rect(WORLD_CLIFF_BOX.x1 - 240, WORLD_CLIFF_BOX.y1 - 240, (WORLD_CLIFF_BOX.x2 - WORLD_CLIFF_BOX.x1) + 480, (WORLD_CLIFF_BOX.y2 - WORLD_CLIFF_BOX.y1) + 480);
    for (const contour of globalCliffContours) {
      if (!contour.closed || contour.pts.length < 3) continue;
      const pts = contour.pts;
      const n = pts.length;
      ctx.moveTo((pts[n - 1].x + pts[0].x) * 0.5, (pts[n - 1].y + pts[0].y) * 0.5);
      for (let i = 0; i < n; i++) {
        const a = pts[i], b = pts[(i + 1) % n];
        ctx.quadraticCurveTo(a.x, a.y, (a.x + b.x) * 0.5, (a.y + b.y) * 0.5);
      }
      ctx.closePath();
    }
  }

  /** 内部实际渲染全境无缝 Marching Squares 外围山崖到指定 ctx（平滑地貌混色 + 层叠水墨群山 + 无矩形接缝！） */
  function renderGlobalCliffsInto(ctx, outerMasses, clipRect, silhouetteOnly = false) {
    const rectInView = (x1, y1, x2, y2, m = 220) =>
      (!clipRect || (x2 >= clipRect.x1 - m && x1 <= clipRect.x2 + m && y2 >= clipRect.y1 - m && y1 <= clipRect.y2 + m));
    const bx1 = clipRect ? clipRect.x1 - 24 : WORLD_CLIFF_BOX.x1;
    const by1 = clipRect ? clipRect.y1 - 24 : WORLD_CLIFF_BOX.y1;
    const bx2 = clipRect ? clipRect.x2 + 24 : WORLD_CLIFF_BOX.x2;
    const by2 = clipRect ? clipRect.y2 + 24 : WORLD_CLIFF_BOX.y2;

    ctx.save();

    // 1. 全境连续有机外围山体（按平滑 evenodd 峡谷掩码裁切，再以垂直+水平平滑渐变填充，彻底消灭矩形拼块与水平色带硬切！）
    ctx.save();
    traceMountainExteriorPath(ctx);
    ctx.clip('evenodd');

    if (silhouetteOnly) {
      ctx.fillStyle = INK.CHAR;
      ctx.fillRect(bx1, by1, bx2 - bx1, by2 - by1);
    } else {
      // 平滑逐段渐变铺底（将 512px 块切分为 4×4 柔和过渡带，确保跨雪崖/暗渠/焦土界线丝滑无接缝！）
      const midX = (bx1 + bx2) * 0.5;
      const topPal = sampleBlendedCliffPalette(midX, by1);
      const midPal = sampleBlendedCliffPalette(midX, (by1 + by2) * 0.5);
      const botPal = sampleBlendedCliffPalette(midX, by2);
      const baseG = ctx.createLinearGradient(0, by1, 0, by2);
      baseG.addColorStop(0, topPal.massBase);
      baseG.addColorStop(0.5, midPal.massBase);
      baseG.addColorStop(1, botPal.massBase);
      ctx.fillStyle = baseG;
      ctx.fillRect(bx1, by1, bx2 - bx1, by2 - by1);

      // 东西向焦土平滑混色叠层（x: 3740..4120）
      if (bx2 >= 3740 && bx1 <= 4200) {
        const leftP = sampleBlendedCliffPalette(bx1, (by1 + by2) * 0.5);
        const rightP = sampleBlendedCliffPalette(bx2, (by1 + by2) * 0.5);
        if (leftP.massBase !== rightP.massBase) {
          const hg = ctx.createLinearGradient(bx1, 0, bx2, 0);
          hg.addColorStop(0, leftP.massBase);
          hg.addColorStop(1, rightP.massBase);
          ctx.fillStyle = hg;
          ctx.fillRect(bx1, by1, bx2 - bx1, by2 - by1);
        }
      }

      // 层叠水墨远山叠嶂与山间云岚（完全自然起伏，无矩形裁切硬线！）
      const rowStep = 118, colStep = 98;
      const rStart = Math.floor((by1 - 96) / rowStep);
      const rEnd = Math.ceil((by2 + 128) / rowStep);
      const cStart = Math.floor((bx1 - 128) / colStep);
      const cEnd = Math.ceil((bx2 + 128) / colStep);
      for (let r = rStart; r <= rEnd; r++) {
        const baseY = r * rowStep;
        const pts = [];
        for (let c = cStart; c <= cEnd; c++) {
          const px = c * colStep + (r & 1 ? 49 : 0);
          const h1 = Math.sin(px * 0.0056 + r * 2.13) * 32;
          const h2 = (teHash(c * 7.31 + r * 19.7) - 0.5) * 38;
          pts.push({ x: px, y: baseY + h1 + h2 });
        }
        if (pts.length < 2) continue;
        const pal = sampleBlendedCliffPalette(midX, baseY);
        const ridgeAlpha = 0.28 + ((Math.abs(r) % 3) * 0.07);
        const mg = ctx.createLinearGradient(0, baseY - 52, 0, baseY + rowStep * 0.96);
        mg.addColorStop(0, `rgba(${pal.ridgeRgb}, ${ridgeAlpha.toFixed(2)})`);
        mg.addColorStop(0.55, `rgba(${pal.ridgeRgb}, ${(ridgeAlpha * 0.36).toFixed(2)})`);
        mg.addColorStop(1, `rgba(${pal.mistRgb}, 0.16)`);
        ctx.fillStyle = mg;
        traceContourPath(ctx, pts, false);
        ctx.lineTo(pts[pts.length - 1].x, baseY + rowStep + 28);
        ctx.lineTo(pts[0].x, baseY + rowStep + 28);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = `rgba(${pal.inkRgb}, 0.24)`;
        ctx.lineWidth = 1.4;
        traceContourPath(ctx, pts, false);
        ctx.stroke();
      }
    }
    ctx.restore();

    // 2. Marching Squares 连续有机峡谷山崖自动 3/4 挤出（平滑混色 + 错落岩块皴纹，告别机械斑马条纹！）
    for (const contour of globalCliffContours) {
      if (!rectInView(contour.minX, contour.minY, contour.maxX, contour.maxY, 160)) continue;
      const { pts, vNormals, ridgeTops, aoSkirt } = contour;
      const n = pts.length;
      if (n < 2) continue;
      const segN = contour.closed ? n : n - 1;

      // 2a) 崖脚柔和落地墨影带
      if (!silhouetteOnly) {
        for (let i = 0; i < segN; i++) {
          const a = pts[i], b = pts[(i + 1) % n];
          if (!rectInView(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y), 140)) continue;
          const sa = aoSkirt[i], sb = aoSkirt[(i + 1) % n];
          const mx = (a.x + b.x) * 0.5, my = (a.y + b.y) * 0.5;
          const pal = sampleBlendedCliffPalette(mx, my);
          const shG = ctx.createLinearGradient(mx, my, (sa.x + sb.x) * 0.5, (sa.y + sb.y) * 0.5);
          shG.addColorStop(0, `rgba(${pal.inkRgb}, 0.28)`);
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

      // 2b) 连续 3/4 崖壁本体（逐段平滑地貌混色 + 错落水墨斧劈石块与崖脚滚石）
      for (let i = 0; i < segN; i++) {
        const a = pts[i], b = pts[(i + 1) % n];
        if (!rectInView(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y), 160)) continue;
        const ta = ridgeTops[i], tb = ridgeTops[(i + 1) % n];
        const mx = (a.x + b.x) * 0.5, my = (a.y + b.y) * 0.5;
        const tmx = (ta.x + tb.x) * 0.5, tmy = (ta.y + tb.y) * 0.5;
        const pal = sampleBlendedCliffPalette(mx, my);
        const hv = teHash(Math.round(mx * 0.22) * 1.37 + Math.round(my * 0.22) * 2.19);
        const ny = (vNormals[i].ny + vNormals[(i + 1) % n].ny) * 0.5;

        const wg = ctx.createLinearGradient(tmx, tmy, mx, my);
        if (silhouetteOnly) {
          wg.addColorStop(0, INK.CHAR); wg.addColorStop(1, INK.CHAR);
        } else if (ny < -0.25) {
          wg.addColorStop(0, `rgba(${pal.ridgeRgb}, 0)`);
          wg.addColorStop(0.55, `rgba(${pal.wallBotRgb}, 0.56)`);
          wg.addColorStop(1, `rgba(${pal.wallMidRgb}, 0.88)`);
        } else {
          wg.addColorStop(0, `rgba(${pal.ridgeRgb}, 0.14)`);
          wg.addColorStop(0.26, `rgba(${pal.wallTopRgb}, 0.88)`);
          wg.addColorStop(0.74, `rgba(${pal.wallMidRgb}, 0.94)`);
          wg.addColorStop(1, `rgba(${pal.wallBotRgb}, 0.92)`);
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
          // 错落自然岩面明暗与疏密相间的斧劈皴（非机械等距横纹！）
          if (hv > 0.52) {
            ctx.fillStyle = `rgba(${pal.inkRgb}, ${(0.07 + (hv - 0.52) * 0.26).toFixed(3)})`;
            ctx.fill();
          }
          if (hv > 0.34) {
            ctx.strokeStyle = `rgba(${pal.inkRgb}, ${(0.16 + hv * 0.22).toFixed(2)})`;
            ctx.lineWidth = 0.95 + hv * 0.85;
            const u0 = 0.18 + hv * 0.45;
            const u1 = teClamp(u0 + (hv - 0.5) * 0.35, 0.1, 0.9);
            ctx.beginPath();
            ctx.moveTo(ta.x + (tb.x - ta.x) * u0, ta.y + (tb.y - ta.y) * u0);
            ctx.lineTo(a.x + (b.x - a.x) * u1, a.y + (b.y - a.y) * u1);
            ctx.stroke();
          }

          // 顶脊受光笔意 + 崖脚断续焦墨线
          ctx.strokeStyle = `rgba(${pal.crestRgb}, 0.32)`;
          ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.moveTo(ta.x, ta.y); ctx.lineTo(tb.x, tb.y); ctx.stroke();

          ctx.strokeStyle = `rgba(${pal.inkRgb}, ${(0.44 + hv * 0.28).toFixed(2)})`;
          ctx.lineWidth = 1.15 + hv * 1.0;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();

          // 崖脚散落天然滚石与坡脚灌木（打破边界生硬感！）
          if (hv > 0.64 && ny >= -0.15) {
            const outN = vNormals[i];
            const sx = mx + outN.nx * (10 + (hv - 0.64) * 34);
            const sy = my + outN.ny * (10 + (hv - 0.64) * 30);
            const sr = 3.4 + (hv - 0.62) * 12;
            ctx.fillStyle = `rgba(${pal.screeRgb}, 0.52)`;
            ctx.beginPath(); ctx.ellipse(sx, sy, sr, sr * 0.50, (hv - 0.5) * 0.8, 0, Math.PI * 2); ctx.fill();
          }
        }
      }
    }

    ctx.restore();
  }

  /** 离屏烘焙单个 512×512 外围山崖块（带 8px 出血边，彻底消除白线接缝并固化所有渐变！） */
  function bakeCliffChunk(cxIdx, cyIdx, outerMasses) {
    const x0 = cxIdx * CHUNK_SIZE;
    const y0 = cyIdx * CHUNK_SIZE;
    const canvas = document.createElement('canvas');
    canvas.width = CHUNK_SIZE + CHUNK_PAD * 2;
    canvas.height = CHUNK_SIZE + CHUNK_PAD * 2;
    const ctx = canvas.getContext('2d');
    const cRect = {
      x1: x0 - CHUNK_PAD,
      y1: y0 - CHUNK_PAD,
      x2: x0 + CHUNK_SIZE + CHUNK_PAD,
      y2: y0 + CHUNK_SIZE + CHUNK_PAD,
    };
    ctx.save();
    ctx.translate(-x0 + CHUNK_PAD, -y0 + CHUNK_PAD);
    renderGlobalCliffsInto(ctx, outerMasses, cRect, false);
    ctx.restore();
    return { x: x0, y: y0, canvas };
  }

  /**
   * 全境无缝 Marching Squares 外围水墨山崖层（带 8px 出血边裁剪，每帧仅 drawImage，零白线接缝！）
   */
  function drawSeamlessGlobalCliffs(ctx, outerMasses, viewRect, silhouetteOnly = false) {
    if (silhouetteOnly || !viewRect) {
      renderGlobalCliffsInto(ctx, outerMasses, viewRect, silhouetteOnly);
      return;
    }
    const vx1 = viewRect.x1 - 32;
    const vx2 = viewRect.x2 + 32;
    const vy1 = viewRect.y1 - 32;
    const vy2 = viewRect.y2 + 32;
    const cStart = Math.floor(vx1 / CHUNK_SIZE);
    const cEnd = Math.floor((vx2 - 1) / CHUNK_SIZE);
    const rStart = Math.floor(vy1 / CHUNK_SIZE);
    const rEnd = Math.floor((vy2 - 1) / CHUNK_SIZE);
    for (let r = rStart; r <= rEnd; r++) {
      for (let c = cStart; c <= cEnd; c++) {
        const key = `${c},${r}`;
        let chunk = cliffChunkCache.get(key);
        if (!chunk) {
          chunk = bakeCliffChunk(c, r, outerMasses);
          cliffChunkCache.set(key, chunk);
        }
        ctx.drawImage(
          chunk.canvas,
          CHUNK_PAD - 0.5, CHUNK_PAD - 0.5, CHUNK_SIZE + 1, CHUNK_SIZE + 1,
          chunk.x - 0.5, chunk.y - 0.5, CHUNK_SIZE + 1, CHUNK_SIZE + 1,
        );
      }
    }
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
    bounds: WORLD_TERRAIN_BOUNDS,
    act1Bounds: ACT1_TERRAIN_BOUNDS,
    riverContours,
    mesaContours,
    globalCliffContours,
    getSurfaceAt: sampleAct1Surface,
    getVisualElevation: sampleAct1VisualElevation,
    getRiverbedSdf: act1RiverbedSdf,
    drawAct1BakedTerrain,
    drawSeamlessGlobalCliffs,
    enforceStagePropRules,
    getCacheStats: () => ({ groundChunks: chunkCache.size, cliffChunks: cliffChunkCache.size }),
    isInsideAct1BakedBounds: (x, y) =>
      x >= ACT1_TERRAIN_BOUNDS.x1 && x <= ACT1_TERRAIN_BOUNDS.x2
      && y >= ACT1_TERRAIN_BOUNDS.y1 && y <= ACT1_TERRAIN_BOUNDS.y2,
  };
}
