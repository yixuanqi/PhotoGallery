// Phase E1-R4.0 · 单一水陆与表层真相源（PLACEMENT_RULES v1.0 §2）
// 100% 纯逻辑、零 DOM 依赖：浏览器渲染、物理移动、地物摆放求解器与 Node.js Gate E3-d 审计共用同一份几何真源！
// 铁律：Render = Truth —— 任何生态引擎严禁私画未注册的“装饰性假水 / 假桥 / 假路”。

import { clamp, lerp } from '../core/math.js';
import {
  CONTINENT_BRIDGES,
  INDOOR_PORTAL_SPECS,
  RIVER_SEGS,
  ROAD_SEGS,
} from './continentSpec.js';
import { CAMPFIRE_DEFS, CAMPFIRE_IDS } from '../core/saveMemory.js';
import { WATCH_BEACON_SPECS } from '../world/mapFogSystem.js';

export const DEEP_WATER_THRESHOLD = -28; // waterSignedDist <= -28 为深水区（方案 A：禁步行硬淌，需汀步石/桥梁/Space垫步/蛟龙鳞甲！）

/** 多项式 Smooth-Min 距离场并集（用于水系汇流与泉口平滑融合，100% 消灭 T 字锐角与卡纸色带！） */
export function sminPoly(a, b, k = 46) {
  const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1);
  return lerp(b, a, h) - k * h * (1 - h);
}

/** 确定性采样变宽 Catmull-Rom 河道多边形中轴（渲染与 SDF 查询 100% 同源！） */
export function sampleRibbonPolyline(ctrlPts, seed = 1.0, segs = 10) {
  const samples = [];
  if (!ctrlPts || ctrlPts.length < 2) return samples;
  for (let i = 0; i < ctrlPts.length - 1; i++) {
    const p0 = ctrlPts[Math.max(0, i - 1)];
    const p1 = ctrlPts[i];
    const p2 = ctrlPts[i + 1];
    const p3 = ctrlPts[Math.min(ctrlPts.length - 1, i + 2)];
    for (let s = 0; s < segs; s++) {
      const t = s / segs;
      const t2 = t * t;
      const t3 = t2 * t;
      const x = 0.5 * (
        (2 * p1[0])
        + (-p0[0] + p2[0]) * t
        + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2
        + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3
      );
      const y = 0.5 * (
        (2 * p1[1])
        + (-p0[1] + p2[1]) * t
        + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2
        + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3
      );
      const baseW = lerp(p1[2], p2[2], t);
      const wob = 1 + 0.16 * Math.sin((i + t) * 3.1 + seed) + 0.08 * Math.cos((i + t) * 5.7 - seed);
      samples.push({ x, y, hw: baseW * 0.5 * wob, nx: 0, ny: 1 });
    }
  }
  const last = ctrlPts[ctrlPts.length - 1];
  samples.push({ x: last[0], y: last[1], hw: last[2] * 0.5, nx: 0, ny: 1 });

  const n = samples.length;
  for (let i = 0; i < n; i++) {
    const a = samples[Math.max(0, i - 1)];
    const b = samples[Math.min(n - 1, i + 1)];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    samples[i].nx = -dy / len;
    samples[i].ny = dx / len;
  }
  return samples;
}

function buildRibbonBody(spec) {
  const samples = sampleRibbonPolyline(spec.ctrlPts, spec.seed || 1.0, 10);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, maxHw = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (s.x < minX) minX = s.x;
    if (s.x > maxX) maxX = s.x;
    if (s.y < minY) minY = s.y;
    if (s.y > maxY) maxY = s.y;
    if (s.hw > maxHw) maxHw = s.hw;
  }
  const pad = maxHw + 160;
  return Object.freeze({
    ...spec,
    samples,
    bbox: Object.freeze({ x1: minX - pad, x2: maxX + pad, y1: minY - pad, y2: maxY + pad }),
  });
}

/**
 * 苍翠雨林五大亚区权威水域注册表（世界坐标 (wx, wy) + 参考海拔 zRef）
 * rainforestBiomeEngine.js 必须直接读取此表绘制水面，杜绝“假水”！
 */
export const RAINFOREST_WATER_BODIES = Object.freeze([
  // Phase E1-R4.2 宋元平远「瀑源水杉谷」：西北无缝衔接落日巨瀑主潭 (33600,19450) -> 中段窄泓竹桥 -> 东侧开阔水杉浅滩湾！
  buildRibbonBody({
    id: 'rf_cypress_creek',
    subRegion: 'waterfall_cypress',
    kind: 'ribbon',
    zRef: -1.00,
    seed: 1.7,
    bankCol: 'rgba(20, 62, 54, 0.34)',
    outerCol: 'rgba(26, 118, 116, 0.64)',
    coreCol: 'rgba(82, 198, 186, 0.44)',
    foamCol: 'rgba(226, 254, 248, 0.44)',
    ctrlPts: Object.freeze([
      [33600, 19450, 210],
      [33860, 19610, 152],
      [34140, 19795, 142],
      [34395, 19995, 118],
      [34690, 20095, 186],
      [35020, 20115, 224],
      [35340, 20215, 174],
      [35660, 20380, 160],
    ]),
  }),
  // Phase E1-R4.3 迷蕨垂藤廊「SW→ENE 深黛幽溪与东侧浅湾」（Smooth-Min 连续 SDF 真源，有源有去！）
  buildRibbonBody({
    id: 'rf_corridor_stream',
    subRegion: 'fern_liana_corridor',
    kind: 'ribbon',
    zRef: -1.00,
    seed: 3.3,
    bankCol: 'rgba(16, 48, 40, 0.36)',
    outerCol: 'rgba(22, 94, 88, 0.66)',
    coreCol: 'rgba(62, 164, 152, 0.44)',
    foamCol: 'rgba(224, 252, 246, 0.42)',
    ctrlPts: Object.freeze([
      [34420, 22890, 128],
      [34780, 22785, 118],
      [35120, 22685, 114],
      [35445, 22675, 138],
      [35790, 22585, 162],
      [36120, 22455, 132],
      [36480, 22290, 124],
    ]),
  }),
  // Phase E1-R4.1b 宋元「一角半边」边角构图：SW -> 中下宽阔镜面浅湾 -> 东缘流出（有源有去！）
  buildRibbonBody({
    id: 'rf_mother_pool',
    subRegion: 'mother_tree_hub',
    kind: 'ribbon',
    zRef: -1.00,
    seed: 2.1,
    bankCol: 'rgba(20, 66, 58, 0.34)',
    outerCol: 'rgba(30, 128, 124, 0.68)',
    coreCol: 'rgba(84, 206, 194, 0.48)',
    foamCol: 'rgba(232, 255, 250, 0.44)',
    ctrlPts: Object.freeze([
      [39480, 24145, 114],
      [39780, 24035, 126],
      [40090, 23935, 148],
      [40410, 23850, 198],
      [40720, 23805, 228],
      [41030, 23735, 178],
      [41340, 23625, 134],
      [41660, 23510, 122],
      [41940, 23415, 118],
    ]),
  }),
  // 母树东侧根岩清泉细流：自然 S 弯蜿蜒自青苔泉石口渗出，渐宽汇入浅湾北岸（零直尺硬截断！）
  buildRibbonBody({
    id: 'rf_mother_spring',
    subRegion: 'mother_tree_hub',
    kind: 'ribbon',
    isSpring: true,
    zRef: -1.00,
    seed: 4.2,
    bankCol: 'rgba(22, 68, 58, 0.28)',
    outerCol: 'rgba(34, 138, 134, 0.58)',
    coreCol: 'rgba(98, 218, 206, 0.44)',
    foamCol: 'rgba(236, 255, 250, 0.46)',
    ctrlPts: Object.freeze([
      [40304, 23524, 18],
      [40332, 23558, 24],
      [40356, 23626, 30],
      [40414, 23688, 38],
      [40468, 23768, 52],
      [40502, 23836, 72],
    ]),
  }),
  // Phase E1-R4.4 绯花古药台 · 东翼上林高台清溪（NE->SW 与宏观东溪 100% 合流，彻底零双河鬼影！）
  buildRibbonBody({
    id: 'rf_kapok_stream',
    subRegion: 'crimson_kapok_terrace',
    kind: 'ribbon',
    zRef: -0.58,
    seed: 2.7,
    bankCol: 'rgba(24, 66, 56, 0.34)',
    outerCol: 'rgba(32, 128, 122, 0.66)',
    coreCol: 'rgba(90, 206, 194, 0.46)',
    foamCol: 'rgba(238, 255, 250, 0.46)',
    ctrlPts: Object.freeze([
      [47988, 22686, 152],
      [47665, 22933, 156],
      [47334, 23179, 162],
      [47080, 23370, 198],
      [46840, 23545, 138],
      [46600, 23720, 164],
      [46335, 23909, 168],
      [46011, 24146, 172],
    ]),
  }),
  // Phase E1-R4.4 伴生下祠 · 翡翠古榕蔓祠西南新月古药泉潭（承托真水王莲与半潜巨蟾！）
  buildRibbonBody({
    id: 'rf_shrine_pond',
    subRegion: 'crimson_kapok_terrace',
    kind: 'ribbon',
    zRef: -1.00,
    seed: 5.1,
    bankCol: 'rgba(18, 56, 48, 0.34)',
    outerCol: 'rgba(26, 114, 110, 0.66)',
    coreCol: 'rgba(78, 192, 182, 0.44)',
    foamCol: 'rgba(230, 254, 248, 0.44)',
    ctrlPts: Object.freeze([
      [37885, 25145, 86],
      [38025, 25235, 148],
      [38235, 25275, 158],
      [38415, 25235, 92],
    ]),
  }),
  // Phase E2-R2 苍茫大草原 · 弯河芦苇渡 Smooth-Min 宽湾河道（与宏观 GRASSLAND_RIVER 100% 合流，中含河心芦苇干沙洲！）
  buildRibbonBody({
    id: 'gr_reed_bend_river',
    subRegion: 'reed_bend_ford',
    kind: 'ribbon',
    zRef: 0.0,
    seed: 4.7,
    bankCol: 'rgba(120, 126, 86, 0.34)',
    outerCol: 'rgba(54, 140, 134, 0.66)',
    coreCol: 'rgba(116, 206, 198, 0.46)',
    foamCol: 'rgba(244, 255, 250, 0.48)',
    ctrlPts: Object.freeze([
      [16960, 26594, 198],
      [17440, 26602, 184],
      [17780, 26598, 146],
      [18120, 26582, 224],
      [18420, 26552, 286],
      [18760, 26518, 228],
      [19240, 26462, 200],
    ]),
  }),
  // Phase E1-R4.5 幽菌毒瘴渊 · 马蹄形深渊毒瘴水壕（环绕 NE→E→S→SW，西北敞开宽阔干地古根主入口，彻底破除死闭水环！）
  buildRibbonBody({
    id: 'rf_abyss_moat',
    subRegion: 'fungal_miasma_abyss',
    kind: 'ribbon',
    zRef: -1.40,
    seed: 6.1,
    bankCol: 'rgba(14, 48, 52, 0.40)',
    outerCol: 'rgba(18, 84, 94, 0.72)',
    coreCol: 'rgba(54, 174, 206, 0.36)',
    foamCol: 'rgba(158, 246, 255, 0.44)',
    ctrlPts: Object.freeze([
      [43895, 29112, 114],
      [44125, 29175, 134],
      [44265, 29335, 148],
      [44215, 29525, 152],
      [43985, 29655, 148],
      [43685, 29668, 144],
      [43425, 29575, 126],
      [43318, 29448, 108],
    ]),
  }),
]);

export const RAINFOREST_WATER_BY_ID = Object.freeze(
  Object.fromEntries(RAINFOREST_WATER_BODIES.map((w) => [w.id, w]))
);

/** 苍翠雨林与秘境跨水构造（竹木栈桥、青苔汀步石、青绿竹海朱栏拱桥）单一真相源 */
export const RAINFOREST_CROSSINGS = Object.freeze([
  // Phase E1-R4.2 斜跨窄泓竹木吊脚栈桥（135° 直连东北根泉营火与西南苍翠观瀑烽，方案 A 物理双侧护栏硬锁！）
  Object.freeze({
    id: 'rf_cypress_footbridge',
    subRegion: 'waterfall_cypress',
    kind: 'bamboo_bridge',
    deckSurface: 'wood',
    hasRails: true,
    zRef: -1.00,
    cx: 34395,
    cy: 19995,
    angle: 2.35619449,
    halfLen: 84,
    halfW: 26,
    endA: Object.freeze({ x: 34395 - Math.cos(2.35619449) * 84, y: 19995 - Math.sin(2.35619449) * 84 }),
    endB: Object.freeze({ x: 34395 + Math.cos(2.35619449) * 84, y: 19995 + Math.sin(2.35619449) * 84 }),
  }),
  // Phase E1-R4.3 单条自然弧弯 5 石青苔潜行渡口（连结西南迷蕨潜行海与苔溪哨西翼，方案 A 全程干爽通行！）
  Object.freeze({
    id: 'rf_corridor_stones',
    subRegion: 'fern_liana_corridor',
    kind: 'stepping_stones',
    deckSurface: 'stone',
    stonePathHalfW: 22,
    zRef: -1.00,
    endA: Object.freeze({ x: 35174, y: 22588 }),
    endB: Object.freeze({ x: 35268, y: 22772 }),
    stones: Object.freeze([
      { x: 35190, y: 22618, rx: 22, ry: 12, rot:  0.18 },
      { x: 35210, y: 22648, rx: 25, ry: 13, rot: -0.10 },
      { x: 35224, y: 22680, rx: 23, ry: 12, rot:  0.22 },
      { x: 35238, y: 22712, rx: 24, ry: 13, rot: -0.08 },
      { x: 35252, y: 22742, rx: 22, ry: 12, rot:  0.15 },
    ]),
  }),
  // Phase E1-R4.1g: 6 块天然扁青苔石渡口 + 连续可步通行石廊（踩石干爽全速，侧偏即遇深水拦截！）
  Object.freeze({
    id: 'rf_mother_stones',
    subRegion: 'mother_tree_hub',
    kind: 'stepping_stones',
    deckSurface: 'stone',
    stonePathHalfW: 24,
    zRef: -1.00,
    endA: Object.freeze({ x: 40610, y: 23670 }),
    endB: Object.freeze({ x: 40814, y: 23930 }),
    stones: Object.freeze([
      { x: 40644, y: 23712, rx: 26, ry: 14, rot:  0.22 },
      { x: 40674, y: 23750, rx: 28, ry: 15, rot:  0.10 },
      { x: 40704, y: 23788, rx: 26, ry: 14, rot:  0.26 },
      { x: 40734, y: 23828, rx: 29, ry: 16, rot:  0.14 },
      { x: 40762, y: 23866, rx: 27, ry: 15, rot:  0.20 },
      { x: 40790, y: 23902, rx: 26, ry: 14, rot:  0.12 },
    ]),
  }),
  // Phase E1-R4.4 绯花古药台 2.5D 古药青石板桥（53° 斜跨东翼高台清溪，带双侧青石低栏物理硬锁！）
  Object.freeze({
    id: 'rf_kapok_stone_bridge',
    subRegion: 'crimson_kapok_terrace',
    kind: 'stone_bridge',
    deckSurface: 'stone',
    hasRails: true,
    zRef: -0.58,
    cx: 46840,
    cy: 23545,
    angle: 0.9250245,
    halfLen: 96,
    halfW: 28,
    endA: Object.freeze({ x: 46840 - Math.cos(0.9250245) * 96, y: 23545 - Math.sin(0.9250245) * 96 }),
    endB: Object.freeze({ x: 46840 + Math.cos(0.9250245) * 96, y: 23545 + Math.sin(0.9250245) * 96 }),
  }),
  // Phase E1-R4.5 幽菌毒瘴渊 · 西南 4 石青苔汀步逃生/绕翼渡口（连结西南深渊外岸与柳青岚祭坛岛，方案 A 全程干爽通行！）
  Object.freeze({
    id: 'rf_abyss_stones',
    subRegion: 'fungal_miasma_abyss',
    kind: 'stepping_stones',
    deckSurface: 'stone',
    stonePathHalfW: 22,
    zRef: -1.40,
    endA: Object.freeze({ x: 43488, y: 29492 }),
    endB: Object.freeze({ x: 43354, y: 29662 }),
    stones: Object.freeze([
      { x: 43462, y: 29525, rx: 22, ry: 11, rot: 0.38 },
      { x: 43435, y: 29560, rx: 24, ry: 12, rot: 0.22 },
      { x: 43408, y: 29595, rx: 23, ry: 11, rot: 0.34 },
      { x: 43382, y: 29628, rx: 22, ry: 11, rot: 0.18 },
    ]),
  }),
  // Phase E2-R2 苍茫大草原 · 弯河芦苇渡 2.5D 旧木桩栈桥（96° 微斜跨窄泓，双侧粗木麻绳护栏物理硬锁！）
  Object.freeze({
    id: 'gr_reed_wood_bridge',
    subRegion: 'reed_bend_ford',
    kind: 'bamboo_bridge',
    deckSurface: 'wood',
    hasRails: true,
    zRef: 0.0,
    cx: 17780,
    cy: 26598,
    angle: 1.675516,
    halfLen: 96,
    halfW: 28,
    endA: Object.freeze({ x: 17780 - Math.cos(1.675516) * 96, y: 26598 - Math.sin(1.675516) * 96 }),
    endB: Object.freeze({ x: 17780 + Math.cos(1.675516) * 96, y: 26598 + Math.sin(1.675516) * 96 }),
  }),
  // Phase E2-R2 弯河芦苇渡 · 东翼北段 2 石汀步（北岸芦苇荡 → 河心干沙洲，方案 A 全程干爽！）
  Object.freeze({
    id: 'gr_reed_stones_n',
    subRegion: 'reed_bend_ford',
    kind: 'stepping_stones',
    deckSurface: 'stone',
    stonePathHalfW: 22,
    zRef: 0.0,
    endA: Object.freeze({ x: 18335, y: 26398 }),
    endB: Object.freeze({ x: 18392, y: 26518 }),
    stones: Object.freeze([
      { x: 18356, y: 26440, rx: 22, ry: 12, rot:  0.14 },
      { x: 18376, y: 26480, rx: 23, ry: 12, rot: -0.08 },
    ]),
  }),
  // Phase E2-R2 弯河芦苇渡 · 东翼南段 2 石汀步（河心干沙洲 → 南岸残垣后翼，方案 A 全程干爽！）
  Object.freeze({
    id: 'gr_reed_stones_s',
    subRegion: 'reed_bend_ford',
    kind: 'stepping_stones',
    deckSurface: 'stone',
    stonePathHalfW: 22,
    zRef: 0.0,
    endA: Object.freeze({ x: 18436, y: 26586 }),
    endB: Object.freeze({ x: 18495, y: 26710 }),
    stones: Object.freeze([
      { x: 18456, y: 26628, rx: 22, ry: 12, rot:  0.18 },
      { x: 18476, y: 26668, rx: 23, ry: 12, rot: -0.10 },
    ]),
  }),
  // 琴魔 · 青绿竹海朱栏木拱桥（同步接入物理侧栏护栏，彻底根治从桥栏侧面横走下水穿模！）
  Object.freeze({
    id: 'sanctuary_bamboo_arch',
    subRegion: 'sanctuary_bamboo_gorge',
    kind: 'bamboo_bridge',
    deckSurface: 'wood',
    hasRails: true,
    zRef: 0.0,
    cx: 21400,
    cy: 13062,
    angle: 0,
    halfLen: 96,
    halfW: 24,
    endA: Object.freeze({ x: 21304, y: 13062 }),
    endB: Object.freeze({ x: 21496, y: 13062 }),
  }),
]);

/** 预构建全大陆交互净空带清单（营火 / 望烽碑 / 门户 / 桥头 / 雨林 Boss 站位） */
function buildClearanceZones() {
  const zones = [];
  for (let i = 0; i < CAMPFIRE_IDS.length; i++) {
    const c = CAMPFIRE_DEFS[CAMPFIRE_IDS[i]];
    zones.push({ id: `clear:${c.id}`, kind: 'campfire', x: c.x, y: c.y, r: 115 });
  }
  for (let i = 0; i < WATCH_BEACON_SPECS.length; i++) {
    const b = WATCH_BEACON_SPECS[i];
    zones.push({ id: `clear:${b.id}`, kind: 'watch_beacon', x: b.x, y: b.y, r: 105 });
  }
  for (let i = 0; i < INDOOR_PORTAL_SPECS.length; i++) {
    const p = INDOOR_PORTAL_SPECS[i];
    zones.push({ id: `clear:${p.id}`, kind: 'portal', x: p.x, y: p.y, r: 120 });
  }
  for (let i = 0; i < RAINFOREST_CROSSINGS.length; i++) {
    const cr = RAINFOREST_CROSSINGS[i];
    if (cr.endA) zones.push({ id: `clear:${cr.id}_a`, kind: 'bridgehead', x: cr.endA.x, y: cr.endA.y, r: 78 });
    if (cr.endB) zones.push({ id: `clear:${cr.id}_b`, kind: 'bridgehead', x: cr.endB.x, y: cr.endB.y, r: 78 });
  }
  // 雨林 Boss 柳青岚初始战位净空 & 草原领主敕勒长风主初始战位净空
  zones.push({ id: 'clear:boss_liuqinglan', kind: 'boss_spawn', x: 43800, y: 29376, r: 110 });
  zones.push({ id: 'clear:boss_chile_windlord', kind: 'boss_spawn', x: 17845, y: 29210, r: 110 });
  return Object.freeze(zones);
}

export const CLEARANCE_ZONES = buildClearanceZones();

/**
 * 擎天母木心平滑融合水体 SDF（主浅湾 + 根岩细泉 + 圆形涌泉潭，经 sminPoly 46px 平滑并集）：
 * 供 bakeMotherTreeWaterSprite 离屏水墨烘焙、物理涉水/深水阻挡与 Gate E3-d 100% 同源读取！
 */
/**
 * 瀑源水杉谷连续水墨 SDF（主清溪 + 西北瀑源潭口平滑并集）：
 * 供 bakeCypressCreekWaterSprite 离屏烘焙、方案 A 水陆物理与 Gate E3-d 100% 同源读取！
 */
export function evalCypressValleyWaterSD(wx, wy) {
  const creek = RAINFOREST_WATER_BY_ID.rf_cypress_creek;
  const dCreek = evalWaterBodySignedDist(creek, wx, wy);
  // 西北巨瀑主潭出水口平滑衔接圆湾（彻底告别平直截断！）
  const ox = (wx - 33620) * 0.8;
  const oy = (wy - 19445) / 0.88;
  const dOutflow = Math.sqrt(ox * ox + oy * oy) - 96;
  return sminPoly(dCreek, dOutflow, 44);
}

/**
 * 迷蕨垂藤廊连续水墨 SDF（SW→ENE 幽溪 + 东侧静水浅湾 Smooth-Min 平滑并集）：
 * 供 bakeCorridorStreamWaterSprite 离屏烘焙、方案 A 水陆物理与 Gate E3-d 100% 同源读取！
 */
export function evalCorridorStreamWaterSD(wx, wy) {
  const stream = RAINFOREST_WATER_BY_ID.rf_corridor_stream;
  const dCreek = evalWaterBodySignedDist(stream, wx, wy);
  const bx = (wx - 35815) / 1.45;
  const by = (wy - 22575) / 0.85;
  const dBay = Math.sqrt(bx * bx + by * by) - 72;
  return sminPoly(dCreek, dBay, 36);
}

/**
 * 绯花古药台 · 东翼上林高台清溪连续 SDF（清溪 + 落瓣宽潭 Smooth-Min 融合）
 */
export function evalKapokStreamWaterSD(wx, wy) {
  const brook = RAINFOREST_WATER_BY_ID.rf_kapok_stream;
  const dBrook = evalWaterBodySignedDist(brook, wx, wy);
  const px = (wx - 47105) / 1.35;
  const py = (wy - 23355) / 0.85;
  const dPool = Math.sqrt(px * px + py * py) - 74;
  return sminPoly(dBrook, dPool, 36);
}

/**
 * 绯花古药台 · 西南翡翠古榕蔓祠新月古药泉潭连续 SDF
 */
export function evalShrinePondWaterSD(wx, wy) {
  const pond = RAINFOREST_WATER_BY_ID.rf_shrine_pond;
  const dPond = evalWaterBodySignedDist(pond, wx, wy);
  const cx = (wx - 38195) / 1.65;
  const cy = (wy - 25252) / 0.82;
  const dCore = Math.sqrt(cx * cx + cy * cy) - 72;
  return sminPoly(dPond, dCore, 32);
}

/**
 * 幽菌毒瘴渊 · 马蹄形深渊毒瘴水壕连续 SDF（马蹄水壕 + 南镜潭 + 柔圆首尾 Smooth-Min 融合）
 * 供 bakeAbyssMoatWaterSprite 离屏水墨烘焙、方案 A 水陆物理与 Gate E3-d 100% 同源读取！
 */
/**
 * 苍茫大草原 · 弯河芦苇渡连续水墨 SDF（弯河主泓 + 宽湾镜潭平滑并集，再平滑挖出河心干沙洲！）
 * 供 bakeReedBendWaterSprite 离屏水墨烘焙、方案 A 水陆物理与 Gate E3-d 100% 同源读取！
 */
const REED_ISLAND_CA = Math.cos(0.105);
const REED_ISLAND_SA = Math.sin(0.105);
export function evalReedBendWaterSD(wx, wy) {
  const riv = RAINFOREST_WATER_BY_ID.gr_reed_bend_river;
  const dRibbon = evalWaterBodySignedDist(riv, wx, wy);
  const gx = (wx - 18415) / 1.85;
  const gy = (wy - 26552) / 0.92;
  const dLagoon = Math.sqrt(gx * gx + gy * gy) - 148;
  const dWater = sminPoly(dRibbon, dLagoon, 34);
  // 平滑挖出河心干地芦苇沙洲 (18415, 26552, rx=96, ry=44, 微倾 -6°)
  const dx = wx - 18415;
  const dy = wy - 26552;
  const lx = (dx * REED_ISLAND_CA - dy * REED_ISLAND_SA) / 96;
  const ly = (dx * REED_ISLAND_SA + dy * REED_ISLAND_CA) / 44;
  const dIsland = (Math.sqrt(lx * lx + ly * ly) - 1.0) * 62;
  return -sminPoly(-dWater, dIsland, 18);
}

export function evalAbyssMoatWaterSD(wx, wy) {
  const moat = RAINFOREST_WATER_BY_ID.rf_abyss_moat;
  const dRibbon = evalWaterBodySignedDist(moat, wx, wy);
  const sx = (wx - 43865) / 1.75, sy = (wy - 29662) / 0.85;
  const dSouth = Math.sqrt(sx * sx + sy * sy) - 68;
  const nx = (wx - 43895) / 1.15, ny = (wy - 29112) / 0.90;
  const dNE = Math.sqrt(nx * nx + ny * ny) - 56;
  const wx2 = (wx - 43318) / 1.05, wy2 = (wy - 29448) / 0.95;
  const dSW = Math.sqrt(wx2 * wx2 + wy2 * wy2) - 52;
  return sminPoly(sminPoly(dRibbon, dSouth, 34), dNE < dSW ? dNE : dSW, 28);
}

export function evalMotherHubWaterSD(wx, wy) {
  const pool = RAINFOREST_WATER_BY_ID.rf_mother_pool;
  const spring = RAINFOREST_WATER_BY_ID.rf_mother_spring;
  const dBay = evalWaterBodySignedDist(pool, wx, wy);
  const dSpr = evalWaterBodySignedDist(spring, wx, wy);
  const hx = (wx - 40304) / 1.18, hy = (wy - 23524) / 0.85;
  const dHead = Math.sqrt(hx * hx + hy * hy) - 19;
  const dSprFull = sminPoly(dSpr, dHead, 20);
  return sminPoly(dBay, dSprFull, 46);
}

/** 计算点 (wx, wy) 到指定水域的有符号距离（< 0 在水内，= 0 岸线，> 0 旱地距离） */
export function evalWaterBodySignedDist(body, wx, wy) {
  const bb = body.bbox;
  if (bb && (wx < bb.x1 - 360 || wx > bb.x2 + 360 || wy < bb.y1 - 360 || wy > bb.y2 + 360)) {
    return 9999;
  }
  if (body.kind === 'ribbon') {
    const pts = body.samples;
    let bestSd = 9999;
    const lastIdx = pts.length - 1;
    for (let i = 0; i < lastIdx; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const l2 = dx * dx + dy * dy;
      let t = l2 > 0 ? ((wx - a.x) * dx + (wy - a.y) * dy) / l2 : 0;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const ex = wx - (a.x + dx * t);
      const ey = wy - (a.y + dy * t);
      const hw = a.hw + (b.hw - a.hw) * t;
      // 快速下界剔除：若曼哈顿粗下界已远大于 bestSd，跳过 sqrt
      const absEx = ex < 0 ? -ex : ex;
      const absEy = ey < 0 ? -ey : ey;
      if ((absEx > absEy ? absEx : absEy) - hw >= bestSd) continue;
      const sd = Math.sqrt(ex * ex + ey * ey) - hw;
      if (sd < bestSd) bestSd = sd;
    }
    return bestSd;
  }
  if (body.kind === 'lobed_pool') {
    const dx = wx - body.cx;
    const dy = wy - body.cy;
    const a = Math.atan2(dy / body.ry, dx / body.rx);
    const lobe = 1
      + body.lobeA * Math.sin(a * body.lobeFreqA + body.lobePhaseA)
      + body.lobeB * Math.cos(a * body.lobeFreqB + body.lobePhaseB);
    const bx = Math.cos(a) * body.rx * lobe;
    const by = Math.sin(a) * body.ry * lobe;
    return Math.sqrt(dx * dx + dy * dy) - Math.sqrt(bx * bx + by * by);
  }
  if (body.kind === 'lobed_ring') {
    const dx = wx - body.cx;
    const dy = wy - body.cy;
    const a = Math.atan2(dy / body.ry, dx / body.rx);
    const lobe = 1
      + body.lobeA * Math.sin(a * body.lobeFreqA + body.lobePhaseA)
      + body.lobeB * Math.cos(a * body.lobeFreqB + body.lobePhaseB);
    const hw = body.hwBase + body.hwAmp * Math.sin(a * body.hwFreq + body.hwPhase);
    const rxOut = body.rx * lobe + hw;
    const ryOut = body.ry * lobe + hw * 0.58;
    const rxIn = Math.max(80, body.rx * lobe - hw);
    const ryIn = Math.max(48, body.ry * lobe - hw * 0.58);
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const r = Math.sqrt(dx * dx + dy * dy);
    const rOut = Math.sqrt((ca * rxOut) * (ca * rxOut) + (sa * ryOut) * (sa * ryOut));
    const rIn = Math.sqrt((ca * rxIn) * (ca * rxIn) + (sa * ryIn) * (sa * ryIn));
    // 环内水体为负，中心祭坛岛 (r < rIn) 与环外干地 (r > rOut) 均为正！
    return Math.max(r - rOut, rIn - r);
  }
  return 9999;
}

function evalMacroRiverSignedDist(wx, wy) {
  let bestSd = 9999;
  for (let i = 0; i < RIVER_SEGS.length; i++) {
    const s = RIVER_SEGS[i];
    if (wx < s.minX - 420 || wx > s.maxX + 420 || wy < s.minY - 420 || wy > s.maxY + 420) continue;
    const t = clamp(((wx - s.ax) * s.dx + (wy - s.ay) * s.dy) / s.lenSq, 0, 1);
    const qx = s.ax + s.dx * t;
    const qy = s.ay + s.dy * t;
    const chHalf = lerp(s.wa, s.wb, t) * 0.28;
    const sd = Math.hypot(wx - qx, wy - qy) - chHalf;
    if (sd < bestSd) bestSd = sd;
  }
  return bestSd;
}

function evalRoadAndBridgeDist(wx, wy, facts = null) {
  let bestRoadSd = 9999;
  let onBridge = false;
  let onSteppingStone = false;
  let deckSurface = null;

  const hasFact = (k) => {
    if (!k) return true;
    if (!facts) return false;
    return typeof facts.has === 'function' ? Boolean(facts.has(k)) : Boolean(facts[k]);
  };

  for (let i = 0; i < CONTINENT_BRIDGES.length; i++) {
    const br = CONTINENT_BRIDGES[i];
    if (facts !== null && !hasFact(br.requiresFact)) continue;
    const dx = br.x2 - br.x1;
    const dy = br.y2 - br.y1;
    const l2 = dx * dx + dy * dy || 1;
    const t = clamp(((wx - br.x1) * dx + (wy - br.y1) * dy) / l2, 0, 1);
    const d = Math.hypot(wx - (br.x1 + dx * t), wy - (br.y1 + dy * t));
    const sd = d - (br.halfW || 64);
    if (sd <= 0) {
      onBridge = true;
      deckSurface = br.kind === 'stone' ? 'stone' : 'wood';
    }
    if (sd < bestRoadSd) bestRoadSd = sd;
  }

  for (let i = 0; i < RAINFOREST_CROSSINGS.length; i++) {
    const cr = RAINFOREST_CROSSINGS[i];
    if (cr.kind === 'bamboo_bridge' || cr.kind === 'stone_bridge') {
      const ca = Math.cos(-cr.angle);
      const sa = Math.sin(-cr.angle);
      const lx = (wx - cr.cx) * ca - (wy - cr.cy) * sa;
      const ly = (wx - cr.cx) * sa + (wy - cr.cy) * ca;
      const ox = Math.max(0, Math.abs(lx) - cr.halfLen);
      const oy = Math.max(0, Math.abs(ly) - cr.halfW);
      const sd = (ox === 0 && oy === 0)
        ? -Math.min(cr.halfLen - Math.abs(lx), cr.halfW - Math.abs(ly))
        : Math.hypot(ox, oy);
      if (sd <= 0) {
        onBridge = true;
        deckSurface = cr.deckSurface || 'wood';
      }
      if (sd < bestRoadSd) bestRoadSd = sd;
    } else if (cr.kind === 'stepping_stones' && cr.stones && cr.stones.length > 0) {
      const sts = cr.stones;
      for (let k = 0; k < sts.length; k++) {
        const st = sts[k];
        const d = Math.hypot((wx - st.x) / (st.rx + 4), (wy - st.y) / (st.ry + 4));
        const sd = (d - 1) * st.rx;
        if (sd <= 0) {
          onBridge = true;
          onSteppingStone = true;
          deckSurface = 'stone';
        }
        if (sd < bestRoadSd) bestRoadSd = sd;
      }
      const pathHalfW = cr.stonePathHalfW || 22;
      const chain = [];
      if (cr.endA) chain.push(cr.endA);
      for (let k = 0; k < sts.length; k++) chain.push(sts[k]);
      if (cr.endB) chain.push(cr.endB);
      for (let k = 0; k < chain.length - 1; k++) {
        const a = chain[k];
        const b = chain[k + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const l2 = dx * dx + dy * dy || 1;
        const t = clamp(((wx - a.x) * dx + (wy - a.y) * dy) / l2, 0, 1);
        const d = Math.hypot(wx - (a.x + dx * t), wy - (a.y + dy * t));
        const sd = d - pathHalfW;
        if (sd <= 0) {
          onBridge = true;
          onSteppingStone = true;
          deckSurface = 'stone';
        }
        if (sd < bestRoadSd) bestRoadSd = sd;
      }
    }
  }

  for (let i = 0; i < ROAD_SEGS.length; i++) {
    const s = ROAD_SEGS[i];
    if (wx < s.minX - 180 || wx > s.maxX + 180 || wy < s.minY - 180 || wy > s.maxY + 180) continue;
    const t = clamp(((wx - s.ax) * s.dx + (wy - s.ay) * s.dy) / s.lenSq, 0, 1);
    const d = Math.hypot(wx - (s.ax + s.dx * t), wy - (s.ay + s.dy * t));
    const sd = d - lerp(s.wa, s.wb, t) * 0.5;
    if (sd < bestRoadSd) bestRoadSd = sd;
  }

  return { roadSignedDist: bestRoadSd, onBridge, onSteppingStone, deckSurface };
}

/**
 * 桥梁两侧物理护栏碰撞校验（覆盖琴魔竹海朱栏拱桥、雨林竹木栈桥与大陆主桥）：
 * 仅允许从桥头两端进出桥面，彻底禁止从桥身侧面穿栏横走下水或从水里穿栏上桥！
 */
export function checkBridgeRailBlocked(curX, curY, nextX, nextY, facts = null) {
  if (!Number.isFinite(curX) || !Number.isFinite(curY)) return null;

  const hasFact = (k) => {
    if (!k) return true;
    if (!facts) return false;
    return typeof facts.has === 'function' ? Boolean(facts.has(k)) : Boolean(facts[k]);
  };

  const testOrientedBridge = (id, cx, cy, angle, halfLen, halfW) => {
    const maxR = halfLen + halfW + 40;
    if (Math.abs(curX - cx) > maxR && Math.abs(nextX - cx) > maxR) return null;
    if (Math.abs(curY - cy) > maxR && Math.abs(nextY - cy) > maxR) return null;
    const ca = Math.cos(-angle);
    const sa = Math.sin(-angle);
    const curLx = (curX - cx) * ca - (curY - cy) * sa;
    const curLy = (curX - cx) * sa + (curY - cy) * ca;
    const nxtLx = (nextX - cx) * ca - (nextY - cy) * sa;
    const nxtLy = (nextX - cx) * sa + (nextY - cy) * ca;

    const railHalfLen = Math.max(8, halfLen - 8);
    if (Math.min(Math.abs(curLx), Math.abs(nxtLx)) > railHalfLen) return null;

    const curInside = Math.abs(curLy) <= halfW;
    const nxtInside = Math.abs(nxtLy) <= halfW;
    if (curInside !== nxtInside) {
      return {
        blocked: true,
        bridgeId: id,
        tangentX: Math.cos(angle),
        tangentY: Math.sin(angle),
      };
    }
    return null;
  };

  for (let i = 0; i < RAINFOREST_CROSSINGS.length; i++) {
    const cr = RAINFOREST_CROSSINGS[i];
    if (!cr.hasRails) continue;
    const hit = testOrientedBridge(cr.id, cr.cx, cr.cy, cr.angle || 0, cr.halfLen, cr.halfW);
    if (hit) return hit;
  }

  for (let i = 0; i < CONTINENT_BRIDGES.length; i++) {
    const br = CONTINENT_BRIDGES[i];
    if (!hasFact(br.requiresFact)) continue;
    const cx = (br.x1 + br.x2) * 0.5;
    const cy = (br.y1 + br.y2) * 0.5;
    const dx = br.x2 - br.x1;
    const dy = br.y2 - br.y1;
    const halfLen = Math.hypot(dx, dy) * 0.5;
    const angle = Math.atan2(dy, dx);
    const hit = testOrientedBridge(br.id, cx, cy, angle, halfLen, (br.halfW || 64) - 4);
    if (hit) return hit;
  }

  return null;
}

function evalClearanceDist(wx, wy) {
  let best = 9999;
  let nearestId = null;
  for (let i = 0; i < CLEARANCE_ZONES.length; i++) {
    const cz = CLEARANCE_ZONES[i];
    const sd = Math.hypot(wx - cz.x, wy - cz.y) - cz.r;
    if (sd < best) {
      best = sd;
      nearestId = cz.id;
    }
  }
  return { clearanceDist: best, clearanceId: nearestId };
}

/**
 * 权威表层与水陆有符号距离查询接口（PLACEMENT_RULES §2.2 + Phase E1-R4.1g 物理真交互）
 */
/**
 * 判断世界坐标是否位于高精 Smooth-Min SDF 水墨水体替代区（水杉谷清溪 / 绯花古药台东溪）：
 * 在这些区域内，Layer 2 粗底图宏观河道已平滑淡出，由高精 SDF 全权接管渲染、摆放与方案 A 物理判定，
 * 避免桥头干岸被底层宽噪声河槽误判为涉水！
 */
export function isInHighResSdfWaterOverride(wx, wy) {
  const inCypress  = (wx > 33640 && wx < 35580 && wy > 19420 && wy < 20420);
  const inKapok    = (wx > 46140 && wx < 47860 && wy > 22800 && wy < 24030);
  const inReedBend = (wx > 17080 && wx < 19140 && wy > 26120 && wy < 26960);
  return inCypress || inKapok || inReedBend;
}

export function sampleSurfaceAt(wx, wy, { heightCache = null, facts = null, includeMacroRivers = true } = {}) {
  let waterSignedDist = 9999;
  let waterBodyId = null;

  // 0) 瀑源水杉谷连续 Smooth-Min SDF（渲染 = 物理 = Gate E3-d 100% 同源！）
  if (wx >= 33250 && wx <= 36050 && wy >= 19100 && wy <= 20750) {
    const cSd = evalCypressValleyWaterSD(wx, wy);
    if (cSd < waterSignedDist) {
      waterSignedDist = cSd;
      waterBodyId = 'rf_cypress_creek';
    }
  }

  // 1) 迷蕨垂藤廊连续 Smooth-Min SDF（渲染 = 物理 = Gate E3-d 100% 同源！）
  if (wx >= 34180 && wx <= 36750 && wy >= 22000 && wy <= 23150) {
    const flSd = evalCorridorStreamWaterSD(wx, wy);
    if (flSd < waterSignedDist) {
      waterSignedDist = flSd;
      waterBodyId = 'rf_corridor_stream';
    }
  }

  // 2) 擎天母木心连续 Smooth-Min SDF
  if (wx >= 39200 && wx <= 42300 && wy >= 23100 && wy <= 24600) {
    const mSd = evalMotherHubWaterSD(wx, wy);
    if (mSd < waterSignedDist) {
      waterSignedDist = mSd;
      waterBodyId = 'rf_mother_pool';
    }
  }

  // 3) 绯花古药台 · 东翼上林高台清溪连续 Smooth-Min SDF
  if (wx >= 45780 && wx <= 48240 && wy >= 22480 && wy <= 24360) {
    const kSd = evalKapokStreamWaterSD(wx, wy);
    if (kSd < waterSignedDist) {
      waterSignedDist = kSd;
      waterBodyId = 'rf_kapok_stream';
    }
  }

  // 4) 绯花古药台 · 翡翠古榕蔓祠新月古药泉潭连续 Smooth-Min SDF
  if (wx >= 37560 && wx <= 38760 && wy >= 24860 && wy <= 25580) {
    const sSd = evalShrinePondWaterSD(wx, wy);
    if (sSd < waterSignedDist) {
      waterSignedDist = sSd;
      waterBodyId = 'rf_shrine_pond';
    }
  }

  // 5) 幽菌毒瘴渊 · 马蹄形深渊毒瘴水壕连续 Smooth-Min SDF（渲染 = 物理 = Gate E3-d 100% 同源！）
  if (wx >= 42980 && wx <= 44660 && wy >= 28860 && wy <= 29960) {
    const aSd = evalAbyssMoatWaterSD(wx, wy);
    if (aSd < waterSignedDist) {
      waterSignedDist = aSd;
      waterBodyId = 'rf_abyss_moat';
    }
  }

  // 6) 苍茫大草原 · 弯河芦苇渡连续 Smooth-Min SDF（渲染 = 物理 = Gate E3-d 100% 同源！）
  if (wx >= 16920 && wx <= 19280 && wy >= 26080 && wy <= 27040) {
    const rbSd = evalReedBendWaterSD(wx, wy);
    if (rbSd < waterSignedDist) {
      waterSignedDist = rbSd;
      waterBodyId = 'gr_reed_bend_river';
    }
  }

  for (let i = 0; i < RAINFOREST_WATER_BODIES.length; i++) {
    const wb = RAINFOREST_WATER_BODIES[i];
    if (
      wb.id === 'rf_mother_pool' || wb.id === 'rf_mother_spring'
      || wb.id === 'rf_cypress_creek' || wb.id === 'rf_corridor_stream'
      || wb.id === 'rf_kapok_stream' || wb.id === 'rf_shrine_pond'
      || wb.id === 'rf_abyss_moat' || wb.id === 'gr_reed_bend_river'
    ) continue;
    const sd = evalWaterBodySignedDist(wb, wx, wy);
    if (sd < waterSignedDist) {
      waterSignedDist = sd;
      waterBodyId = wb.id;
    }
  }
  if (includeMacroRivers && !isInHighResSdfWaterOverride(wx, wy)) {
    const mSd = evalMacroRiverSignedDist(wx, wy);
    if (mSd < waterSignedDist) {
      waterSignedDist = mSd;
      waterBodyId = 'macro_river';
    }
  }

  const { roadSignedDist, onBridge, onSteppingStone, deckSurface } = evalRoadAndBridgeDist(wx, wy, facts);
  const { clearanceDist, clearanceId } = evalClearanceDist(wx, wy);
  const z = heightCache ? heightCache.sampleZ(wx, wy) : 0;
  const slope = heightCache ? heightCache.sampleSlope(wx, wy) : 0;

  const inDeepWater = !onBridge && waterSignedDist <= DEEP_WATER_THRESHOLD;
  const inShallowWater = !onBridge && waterSignedDist <= 0 && waterSignedDist > DEEP_WATER_THRESHOLD;
  const waterDepth01 = (!onBridge && waterSignedDist <= 0) ? clamp(-waterSignedDist / 72, 0.08, 1.0) : 0;

  let surface = 'dry_land';
  if (onBridge) surface = 'bridge';
  else if (clearanceDist <= 0) surface = 'clearance_zone';
  else if (waterSignedDist <= DEEP_WATER_THRESHOLD) surface = 'deep_water';
  else if (waterSignedDist <= 0) surface = 'shallow_water';
  else if (waterSignedDist <= 28) surface = 'shore_mud';
  else if (roadSignedDist <= 0) surface = 'road';

  return {
    surface,
    deckSurface,
    onBridge,
    onSteppingStone,
    inShallowWater,
    inDeepWater,
    waterDepth01,
    waterSignedDist,
    roadSignedDist,
    clearanceDist,
    clearanceId: clearanceDist <= 60 ? clearanceId : null,
    waterBodyId: waterSignedDist <= 140 ? waterBodyId : null,
    z,
    slope,
  };
}
