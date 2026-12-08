// Phase 2: 32,000 × 19,000 px 连续大陆单一地理规格（严格对齐 WORLD_MAP_DESIGN.md v3.2）
// 所有地形基元、流域包围盒、河道/古道样条、斜坡、桥梁、降索、dashGap 与 12 营火共用此真源。

import { prepPolySegs, sampleCatmullRom } from '../core/math.js';

export const WORLD_W = 32000;
export const WORLD_H = 19000;
export const CLIFF_H = 152;             // 1.0 海拔层 = 152 px 视觉抬升（0.54 缩放人高约 60 px：1 层主崖 2.5× 人高，2 层孤台绝壁 5× 人高）
export const GRID_MACRO = 32;           // Layer 0 宏观 LUT 粒度 (1000 × 594)
export const MACRO_W = Math.ceil(WORLD_W / GRID_MACRO); // 1000
export const MACRO_H = Math.ceil(WORLD_H / GRID_MACRO); // 594
export const GRID_HIGH = 4;             // Layer 1 高清高度片粒度 (4 px)
export const HEIGHT_TILE_PX = 1024;
export const HEIGHT_BLEED_CELLS = 8;    // 每侧 8 格 (32 px) 出血边 => 272 × 272
export const CHUNK_PX = 512;            // Layer 2 视觉分块尺寸
export const CHUNK_PAD = 8;             // 零白线出血边 => 528 px
export const BAKE_SCALE = 2;            // 264 × 264 离屏块

export const MAX_WALKABLE_SLOPE = 0.028;
export const MAX_NORTH_BACKFACE_NY = 0.0052; // 规则 R2a：北向迎坡 ∂z/∂y 上限（严格小于 1/152 ≈ 0.00658，杜绝 2.5D 背坡折返穿模）
export const MAX_CLIFF_BURIAL_PX = 18;       // 规则 R2b：北崖视觉盲区最大埋没深度 <= 18 px（仅允许靴底略贴崖缘，绝不埋没半身变透明鬼影）
export const MAX_SUBSTEP_DZ = 0.16;
export const MAX_BRIDGE_SUBSTEP_DZ = 0.24;
export const MAX_WALKABLE_Z = 2.72;
export const MIN_WATER_Z = -0.20;

/** 精确互斥包围盒（活跃盆地 473.04 M + 外围 L3 群山 134.96 M = 608.00 M px²，100.00% 闭环） */
export const BASIN_DEFS = Object.freeze([
  { id: 'nw_transition', code: 1, name: '西北河源过渡谷', subTitle: '河源缓坡', style: 'C', x1: 1400, x2: 4000, y1: 1400, y2: 7100 },
  { id: 'north_snow',    code: 2, name: '北域雪岭',       subTitle: '残碑·霜崖·剑冢', style: 'A', x1: 4000, x2: 24600, y1: 1400, y2: 7100 },
  { id: 'ne_transition', code: 3, name: '东北雪麓与北翼', subTitle: '雪麓退路·北翼绝壁', style: 'A', x1: 24600, x2: 30600, y1: 1400, y2: 7100 },
  { id: 'west_pass',     code: 4, name: '西风沙口',       subTitle: '丹霞岩林', style: 'C', x1: 1400, x2: 8200, y1: 7100, y2: 12400 },
  { id: 'plateau',       code: 5, name: '丹霞孤台',       subTitle: '云崖断驿 · 初始高台', style: 'C', x1: 8200, x2: 16400, y1: 7100, y2: 12400 },
  { id: 'east_road',     code: 6, name: '东关古道 · 焚粮营 · 铁闸关', subTitle: '焦土关隘', style: 'C', x1: 16400, x2: 24600, y1: 7100, y2: 12400 },
  { id: 'citadel_stairs', code: 7, name: '百级玄石登阶带', subTitle: '玄石登阶', style: 'C', x1: 24600, x2: 26400, y1: 7100, y2: 12400 },
  { id: 'citadel',       code: 8, name: '凉州镇抚总坛',   subTitle: '玄墨终局', style: 'C', x1: 26400, x2: 30600, y1: 7100, y2: 12400 },
  { id: 'sw_transition', code: 9, name: '西南沙洲缓坡',   subTitle: '冲积河湾', style: 'C', x1: 1400, x2: 4400, y1: 12400, y2: 17600 },
  { id: 'south_river',   code: 10, name: '干涸古河床 · 枯河暗渠', subTitle: '百丈崖下 · 苇谷暗道', style: 'C', x1: 4400, x2: 25200, y1: 12400, y2: 17600 },
  { id: 'se_transition', code: 11, name: '东南水门暗道与南翼谷', subTitle: '暗渠南翼', style: 'C', x1: 25200, x2: 30600, y1: 12400, y2: 17600 },
]);

export const BASIN_BY_ID = Object.freeze(Object.fromEntries(BASIN_DEFS.map((b) => [b.id, b])));
export const BASIN_BY_CODE = Object.freeze(Object.fromEntries(BASIN_DEFS.map((b) => [b.code, b])));

/** 丹霞孤台核心参数（本体 X [9000..14200] × Y [8000..11200]） */
export const PLATEAU_SPEC = Object.freeze({
  cx: 11600,
  cy: 9600,
  rx: 2350,
  ry: 1420,
  spurCx: 14180,
  spurCy: 9600,
  spurRx: 440,
  spurRy: 320,
  altarCx: 13260,
  altarCy: 8740,
  altarRx: 460,
  altarRy: 310,
  chasmCx: 14600,
  chasmCy: 9600,
  chasmRx: 280,
  chasmRy: 680,
  eastHeadCx: 15060,
  eastHeadCy: 9600,
  eastHeadRx: 340,
  eastHeadRy: 340,
});

/** Phase 4.5 据点微地形高台（+0.55 层俯瞰台，陡缘 slope > 0.055 强制经缓阶登台，南向形成天然 3/4 天降暗杀视野！） */
export const MICRO_TERRACES = Object.freeze([
  // 1. 丹霞孤台 · 演武中庭北侧瞭望岩台（L2.02 -> L2.56，南缘俯瞰战鼓、油坛与巡卒）
  { id: 'terrace_pl_courtyard_watch', cx: 11680, cy: 9240, rx: 220, ry: 115, z: 2.56, cosA: 0.99, sinA: 0.14, sq: 0.58 },
  // 2. 南河谷 · 残桥流民渡口北岸断石台（L0.05 -> L0.62，南缘俯瞰河滩搜捕队与老陈苇丛）
  { id: 'terrace_sr_bridge_bluff',    cx: 12310, cy: 13500, rx: 235, ry: 115, z: 0.62, cosA: 0.995, sinA: -0.10, sq: 0.55 },
  // 3. 西风沙口 · 丹霞岩门防哨北瞭望台（L1.00 -> L1.56，南缘俯瞰岩门战鼓与巡卒）
  { id: 'terrace_wp_mesa_gate',       cx: 6680,  cy: 9430,  rx: 220, ry: 110, z: 1.56, cosA: 0.99,  sinA: 0.12,  sq: 0.56 },
  // 4. 西风沙口 · 赤峡风哨重寨北断台（L1.00 -> L1.56，南缘俯瞰赤峡重寨）
  { id: 'terrace_wp_canyon_watch',    cx: 4440,  cy: 7830,  rx: 220, ry: 110, z: 1.56, cosA: 0.995, sinA: -0.10, sq: 0.56 },
  // 5. 北域雪岭 · 残碑林校场北瞭望台（L1.00 -> L1.56，南缘俯瞰校场战鼓与负碑力士）
  { id: 'terrace_ns_stele_watch',     cx: 9580,  cy: 5330,  rx: 220, ry: 110, z: 1.56, cosA: 0.99,  sinA: 0.12,  sq: 0.56 },
  // 6. 北域雪岭 · 霜崖前哨营北冰台（L2.00 -> L2.56，南缘俯瞰霜崖营地）
  { id: 'terrace_ns_frost_watch',     cx: 17680, cy: 3330,  rx: 220, ry: 110, z: 2.56, cosA: 0.995, sinA: -0.10, sq: 0.56 },
  // 7. 东南过渡带 · 水门南翼守哨北断台（L1.00 -> L1.56，南缘俯瞰水门战鼓与钩客）
  { id: 'terrace_se_watergate_watch', cx: 28130, cy: 13330, rx: 220, ry: 110, z: 1.56, cosA: 0.99,  sinA: 0.10,  sq: 0.56 },
]);

/** 西风沙口 6 座独立丹霞岩柱（L2 天然掩体与地标，刻意避开炭窟外营火 4550,9550） */
export const WEST_MESAS = Object.freeze([
  { id: 'mesa_w1', cx: 3100, cy: 8450, rx: 460, ry: 320, z: 2.04 },
  { id: 'mesa_w2', cx: 5650, cy: 8250, rx: 420, ry: 290, z: 2.06 },
  { id: 'mesa_w3', cx: 2850, cy: 10950, rx: 520, ry: 350, z: 2.05 },
  { id: 'mesa_w4', cx: 6150, cy: 11100, rx: 480, ry: 310, z: 2.04 },
  { id: 'mesa_w5', cx: 7250, cy: 8950, rx: 360, ry: 270, z: 2.02 },
  { id: 'mesa_w6', cx: 4850, cy: 11350, rx: 380, ry: 260, z: 2.03 },
]);

/** 贯穿 32k 大陆的干涸古河道样条（西北发源 → 紧贴孤台南麓切出 2 层百丈绝壁 → 东南汇入暗渠谷） */
export const RIVER_CONTROL_PTS = Object.freeze([
  [2100, 3200, 180],
  [2750, 5600, 210],
  [3050, 8100, 230],
  [3350, 11400, 280],
  [5400, 13600, 360],
  [8800, 14450, 420],
  [11600, 14400, 460], // 孤台南麓百丈绝壁正下方（营火 11400,13600 位于北岸沙洲）
  [15200, 14650, 430],
  [19200, 16050, 440], // 暗渠水闸南侧河槽（避开营火 18520,15260 与暗渠入口 18840,15160）
  [23400, 16250, 400],
  [27600, 15950, 360],
  [30200, 16600, 340],
]);

/** 凉州主驿道与支路样条 */
export const ROAD_CONTROL_PTS = Object.freeze([
  // 孤台西口营火 -> 废茶棚 -> 演武营火 -> 东崖吊桥 -> 东关 -> 焚粮营 -> 铁闸关 -> 百级玄石阶 -> 总坛
  [9850, 9650, 42],
  [11200, 9560, 48],
  [13050, 9450, 52],
  [14320, 9600, 46],
  [14950, 9600, 50],
  [16400, 9580, 58],
  [18400, 9680, 60],
  [20200, 9500, 64],
  [22600, 9560, 62],
  [24600, 9600, 68],
  [26400, 9600, 72],
  [28400, 9620, 68],
]);

export const NORTH_ROAD_CONTROL_PTS = Object.freeze([
  [4550, 9550, 46],
  [3650, 6150, 48],
  [7800, 5950, 52],
  [11800, 5900, 54],
  [14200, 4850, 50],
  [15900, 3550, 52],
  [18900, 3650, 52],
  [21400, 3850, 54],
  [24100, 5650, 48],
]);

// 孤台内部支线古道：西口/废茶棚 -> 破山古庙 -> 南崖望河石 & 西北残车 -> 北崖 -> 试锋令坛
const PLATEAU_BRANCH_SOUTH = Object.freeze([
  [10780, 9580, 38],
  [10680, 9920, 36],
  [10620, 10280, 44],
  [11120, 10560, 34],
  [11640, 10720, 38],
]);
const PLATEAU_BRANCH_NORTH = Object.freeze([
  [9920, 9580, 34],
  [10220, 8960, 36],
  [10920, 8580, 34],
  [11520, 8420, 36],
  [12240, 8680, 36],
  [12640, 9080, 42],
]);

export const RIVER_POLY = sampleCatmullRom(RIVER_CONTROL_PTS, 14);
export const ROAD_POLY = sampleCatmullRom(ROAD_CONTROL_PTS, 12);
export const NORTH_ROAD_POLY = sampleCatmullRom(NORTH_ROAD_CONTROL_PTS, 12);

export const RIVER_SEGS = prepPolySegs(RIVER_POLY);
export const ROAD_SEGS = prepPolySegs(ROAD_POLY)
  .concat(prepPolySegs(NORTH_ROAD_POLY))
  .concat(prepPolySegs(sampleCatmullRom(PLATEAU_BRANCH_SOUTH, 8)))
  .concat(prepPolySegs(sampleCatmullRom(PLATEAU_BRANCH_NORTH, 8)));

/**
 * 全大陆自然斜坡与盘山石阶（坡度严格控制在 0.00028–0.0035，远低于 0.028 上限）
 */
export const CONTINENT_RAMPS = Object.freeze([
  // 1. 孤台内东北石阶：主台 L2.0 -> 试锋令坛 L2.5
  { id: 'ramp_plateau_altar', x1: 12640, y1: 9120, z1: 2.0, x2: 13080, y2: 8820, z2: 2.50, w: 120, feather: 80, stone: true },
  // 2. 东盘山石道（1400 px）：吊桥东端 L1.6 -> 东关古道 L1.0
  { id: 'ramp_east_descent', x1: 15000, y1: 9600, z1: 1.60, x2: 16420, y2: 9580, z2: 1.00, w: 185, feather: 120, stone: true },
  // 3. 东关 -> 焚粮营 -> 铁闸关缓升坡：L1.0 -> L1.5
  { id: 'ramp_iron_gate_rise', x1: 21800, y1: 9560, z1: 1.00, x2: 23300, y2: 9580, z2: 1.50, w: 260, feather: 160, stone: true },
  // 4. 百级玄石登阶带（1800 px，L1.5 -> L2.0，坡度 0.00028，含 11 号营火 25400,9600）
  { id: 'ramp_citadel_stairs', x1: 24560, y1: 9600, z1: 1.50, x2: 26440, y2: 9600, z2: 2.00, w: 280, feather: 150, stone: true },
  // 5. 总坛外城 -> 内殿玄墨坛石阶（L2.0 -> L2.5）
  { id: 'ramp_citadel_sanctum', x1: 28250, y1: 9600, z1: 2.00, x2: 28950, y2: 9600, z2: 2.50, w: 220, feather: 120, stone: true },
  // 6. 西北河源缓坡（1200 px）：西风沙口 L1.0 -> 西北过渡谷 L1.0 连通北荒
  { id: 'ramp_nw_headwater', x1: 3750, y1: 7250, z1: 1.00, x2: 3650, y2: 5950, z2: 1.00, w: 240, feather: 140, stone: false },
  // 7. 西南冲积缓坡（1200 px）：西风沙口 L1.0 -> 古河床 L0.0
  { id: 'ramp_sw_river', x1: 4200, y1: 12150, z1: 1.00, x2: 4950, y2: 13450, z2: 0.04, w: 240, feather: 150, stone: false },
  // 8. 东南豁口缓坡：古河床 L0.0 -> 东关南麓 L1.0
  { id: 'ramp_se_breach', x1: 18400, y1: 13200, z1: 0.06, x2: 18550, y2: 11700, z2: 1.00, w: 240, feather: 150, stone: false },
  // 9. 北域 S 弯盘山雪道（1400 px）：北荒残碑林 L1.0 -> 霜骨绝壁 L2.0
  { id: 'ramp_north_snow_pass', x1: 13750, y1: 5450, z1: 1.00, x2: 15350, y2: 3850, z2: 2.00, w: 220, feather: 140, stone: true },
  // 10. 绝壁剑冢东脊登台坡：霜骨/剑冢 L2.0 -> 剑冢东崖长索高台 L2.5 (24350, 5650)
  { id: 'ramp_sword_tomb_ridge', x1: 22600, y1: 4250, z1: 2.00, x2: 24350, y2: 5650, z2: 2.50, w: 220, feather: 140, stone: true },
  // 11. 东北雪麓公共退路（斩杀沈孤鸿后沿此安全回东线，东侧以 L3 绝壁与总坛北翼物理隔断）
  { id: 'ramp_ne_foothill_return', x1: 24150, y1: 6050, z1: 2.35, x2: 24100, y2: 8250, z2: 1.50, w: 220, feather: 140, stone: false },
  // 12. 东南水门暗道南翼谷缓升坡：暗渠东出口 (25450,14850, L0.08) -> 总坛南门 (27200,12250, L1.2) -> 总坛南翼 (27450,10850, L2.0)
  { id: 'ramp_se_south_wing_a', x1: 25450, y1: 14850, z1: 0.08, x2: 27200, y2: 12250, z2: 1.20, w: 240, feather: 140, stone: false },
  { id: 'ramp_se_south_wing_b', x1: 27200, y1: 12250, z1: 1.20, x2: 27450, y2: 10700, z2: 2.00, w: 210, feather: 120, stone: true },
  // 13. Phase 4.5 丹霞孤台演武中庭北瞭望岩台石阶（L2.02 -> L2.56，坡度 ~0.002，零北向背坡折返）
  { id: 'ramp_pl_courtyard_watch', x1: 11240, y1: 9260, z1: 2.02, x2: 11520, y2: 9240, z2: 2.56, w: 85, feather: 55, stone: true },
  // 14. Phase 4.5 南河谷残桥北岸断石台石阶（L0.06 -> L0.62，坡度 ~0.002，顺西坡潜行登台）
  { id: 'ramp_sr_bridge_bluff', x1: 11860, y1: 13530, z1: 0.06, x2: 12140, y2: 13500, z2: 0.62, w: 90, feather: 60, stone: true },
  // 15. Phase 5 西风沙口丹霞岩门北台石阶（L1.00 -> L1.56）
  { id: 'ramp_wp_mesa_gate', x1: 6240, y1: 9450, z1: 1.00, x2: 6510, y2: 9430, z2: 1.56, w: 85, feather: 55, stone: true },
  // 16. Phase 5 西风沙口赤峡重寨北台石阶（L1.00 -> L1.56）
  { id: 'ramp_wp_canyon_watch', x1: 4000, y1: 7850, z1: 1.00, x2: 4270, y2: 7830, z2: 1.56, w: 85, feather: 55, stone: true },
  // 17. Phase 5 北域残碑林校场北台石阶（L1.00 -> L1.56）
  { id: 'ramp_ns_stele_watch', x1: 9140, y1: 5350, z1: 1.00, x2: 9410, y2: 5330, z2: 1.56, w: 85, feather: 55, stone: true },
  // 18. Phase 5 北域霜崖前哨营北台石阶（L2.00 -> L2.56）
  { id: 'ramp_ns_frost_watch', x1: 17240, y1: 3350, z1: 2.00, x2: 17510, y2: 3330, z2: 2.56, w: 85, feather: 55, stone: true },
  // 19. Phase 5 东南水门南翼守哨北台石阶（L1.00 -> L1.56）
  { id: 'ramp_se_watergate_watch', x1: 27690, y1: 13350, z1: 1.00, x2: 27960, y2: 13330, z2: 1.56, w: 85, feather: 55, stone: true },
]);

/** 桥梁定义（桥面覆盖下方峡谷/浅水，通行子步高差阈值 <= 0.24） */
export const CONTINENT_BRIDGES = Object.freeze([
  {
    id: 'bridge_east_drawbridge',
    kind: 'drawbridge',
    requiresFact: 'has_iron_decree',
    x1: 14280,
    y1: 9600,
    z1: 2.00,
    x2: 14920,
    y2: 9600,
    z2: 1.60,
    halfW: 72,
  },
  {
    id: 'bridge_river_arch',
    kind: 'stone',
    requiresFact: null,
    x1: 12180,
    y1: 14050,
    z1: 0.14,
    x2: 12460,
    y2: 14820,
    z2: 0.14,
    archLift: 0.18,
    halfW: 62,
  },
]);

/** 双向物理关口门禁（未满足 requiresFact 前，东西/南北双向均不可穿越，防南/北潜入总坛后反向硬穿未开东正门！） */
export const CONTINENT_GATES = Object.freeze([
  {
    id: 'gate_east_iron',
    name: '铁闸关 · 玄铁巨闸',
    requiresFact: 'east_iron_gate_open',
    // 位于严拓演武据点 (23700..24150) 与东北雪麓退路 (24100) 以东、百级玄石阶起点 (24560) 以西
    x1: 24360,
    x2: 24520,
    y1: 7600,
    y2: 11600,
    visualX: 24440,
    visualY1: 9360,
    visualY2: 9840,
    z: 1.50,
    blockedToast: '铁闸巨门紧闭 · 须先于铁闸关解决严拓（斩杀或结盟）方可双向通行',
  },
]);

/** 唯一允许 Space 凌空飞跃的同层窄裂隙（宽 <= 130 px，两岸 |z_A - z_B| <= 0.35） */
export const CONTINENT_DASH_GAPS = Object.freeze([
  {
    id: 'gap_north_frost_crevasse',
    x1: 17560,
    y1: 3420,
    x2: 17675,
    y2: 3740,
    width: 115,
    zA: 2.00,
    zB: 2.00,
    axis: 'x',
  },
  {
    id: 'gap_south_sluice_ditch',
    x1: 14620,
    y1: 13840,
    x2: 14730,
    y2: 14120,
    width: 110,
    zA: 0.08,
    zB: 0.08,
    axis: 'x',
  },
]);

/** 定点 E 键地形降索与北崖长索规格（严禁进入战斗键位） */
export const RAPPEL_SPECS = Object.freeze([
  // 孤台三面双向绝壁降索（自动射线贴合精确崖顶/崖底，此处为搜索方向与目标海拔）
  {
    id: 'rope_plateau_west',
    kind: 'auto_plateau_rim',
    name: '西崖风口铁桩',
    destName: '西风沙口',
    requiresFact: 'has_iron_decree',
    dx: -1,
    dy: 0.05,
    maxBotZ: 1.08,
  },
  {
    id: 'rope_plateau_north',
    kind: 'auto_plateau_rim',
    name: '北崖绝壁铁桩',
    destName: '北荒残碑林',
    requiresFact: 'has_iron_decree',
    dx: 0.04,
    dy: -1,
    maxBotZ: 1.08,
  },
  {
    id: 'rope_plateau_south',
    kind: 'auto_plateau_rim',
    name: '南崖百丈铁桩',
    destName: '干涸古河床（直降两层）',
    requiresFact: 'has_iron_decree',
    dx: 0.02,
    dy: 1,
    maxBotZ: 0.30,
  },
  // 北崖长索：绝壁剑冢东崖高台 (24350, 5650, L2.5) <-> 总坛北翼 (26850, 7450, L2.2)，仅结盟沈孤鸿后激活
  {
    id: 'rope_north_citadel_zipline',
    kind: 'fixed_endpoints',
    name: '北崖绝壁长索',
    destName: '凉州总坛 · 北翼',
    returnName: '绝壁剑冢 · 东崖',
    requiresFact: 'dropped_cliff_zipline',
    top: { x: 24350, y: 5650, z: 2.50 },
    bot: { x: 26850, y: 7450, z: 2.20 },
  },
]);

/** 三处室内子空间地表门户坐标（用于校验与营火的净空间距） */
export const INDOOR_PORTAL_SPECS = Object.freeze([
  { id: 'portal_temple_entry', caveId: 'cave_ruined_shrine', x: 11100, y: 10450, label: '破山古庙 · 踏影试锋殿' },
  { id: 'portal_canal_west', caveId: 'cave_canal_crypt', x: 18840, y: 15160, label: '枯河暗渠 · 无灯水闸西口' },
  { id: 'portal_canal_east', caveId: 'cave_canal_crypt', x: 25450, y: 14850, label: '东南水门暗道 · 检修东口', requiresFact: 'canal_maintenance_gate_open' },
  { id: 'portal_granary_entry', caveId: 'cave_burnt_granary', x: 20900, y: 9200, label: '焚粮地下官仓' },
  { id: 'portal_west_charcoal_entry', caveId: 'cave_west_charcoal', x: 4150, y: 9320, label: '西崖避风炭窟' },
  { id: 'portal_west_charcoal_north', caveId: 'cave_west_charcoal', x: 8200, y: 6000, label: '西崖暗道北口', requiresFact: 'cave_wall_west_north_broken' },
  { id: 'portal_frost_healing_entry', caveId: 'cave_frost_healing', x: 16800, y: 2950, label: '霜崖养伤冰窟' },
  { id: 'portal_dry_well_entry', caveId: 'cave_dry_well_crypt', x: 15850, y: 15350, label: '枯河埋骨古井' },
  { id: 'portal_dry_well_east', caveId: 'cave_dry_well_crypt', x: 17600, y: 10850, label: '东关枯井暗道出口', requiresFact: 'cave_wall_well_east_broken' },
]);

/** 极远地标天际线剪影定义（供孤台崖边俯瞰视差层） */
export const SKYLINE_LANDMARKS = Object.freeze([
  { id: 'sky_citadel', label: '凉州黑墨城阙', x: 28400, y: 9600, kind: 'citadel_silhouette' },
  { id: 'sky_burnt_smoke', label: '焚粮荒营黑烟', x: 20200, y: 9500, kind: 'soot_plume' },
  { id: 'sky_north_peaks', label: '霜骨雪峰', x: 15800, y: 2100, kind: 'snow_peaks' },
  { id: 'sky_river_smoke', label: '古河床流民炊烟', x: 11400, y: 13600, kind: 'white_smoke' },
]);

export function resolveBasinAtPoint(wx, wy) {
  if (wx < 1400 || wx > 30600 || wy < 1400 || wy > 17600) {
    return { id: 'outer_mountains', code: 0, name: '外围雪岭丹霞群山', subTitle: '不可攀绝壁', style: 'A' };
  }
  for (let i = 0; i < BASIN_DEFS.length; i++) {
    const b = BASIN_DEFS[i];
    if (wx >= b.x1 && wx <= b.x2 && wy >= b.y1 && wy <= b.y2) return b;
  }
  return BASIN_BY_ID.plateau;
}
