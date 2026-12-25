// Phase 2: 32,000 × 19,000 px 连续大陆单一地理规格（严格对齐 WORLD_MAP_DESIGN.md v3.2）
// 所有地形基元、流域包围盒、河道/古道样条、斜坡、桥梁、降索、dashGap 与 12 营火共用此真源。

import { prepPolySegs, sampleCatmullRom } from '../core/math.js';

export const WORLD_W = 56000;
export const WORLD_H = 35000;
export const CLIFF_H = 152;             // 1.0 海拔层 = 152 px 视觉抬升（0.54 缩放人高约 60 px：1 层主崖 2.5× 人高，2 层孤台绝壁 5× 人高）
export const GRID_MACRO = 48;           // Layer 0 宏观 LUT 粒度 (1167 × 730，56k×35k 控载 < 35 ms)
export const MACRO_W = Math.ceil(WORLD_W / GRID_MACRO); // 1167
export const MACRO_H = Math.ceil(WORLD_H / GRID_MACRO); // 730
export const GRID_HIGH = 4;             // Layer 1 高清高度片粒度 (4 px)
export const HEIGHT_TILE_PX = 1024;
export const MAX_HEIGHT_TILE_X = Math.ceil(WORLD_W / HEIGHT_TILE_PX) - 1; // 54
export const MAX_HEIGHT_TILE_Y = Math.ceil(WORLD_H / HEIGHT_TILE_PX) - 1; // 34
export const HEIGHT_BLEED_CELLS = 8;    // 每侧 8 格 (32 px) 出血边 => 272 × 272
export const CHUNK_PX = 512;            // Layer 2 视觉分块尺寸
export const CHUNK_PAD = 8;             // 零白线出血边 => 528 px
export const BAKE_SCALE = 2;            // 264 × 264 离屏块

/** Phase D: 8 通道数据驱动生物群系注册表（兼容旧 5 通道 + 苍翠雨林 / 苍茫草原 / 紫电雷台） */
export const BIOME_CHANNELS = Object.freeze([
  'snow',
  'burnt',
  'citadel',
  'river',
  'danxia',
  'rainforest',
  'grassland',
  'thunder',
]);
export const BIOME_CHANNEL_COUNT = BIOME_CHANNELS.length;

export function createBiomeWeightObj() {
  return {
    snow: 0,
    burnt: 0,
    citadel: 0,
    river: 0,
    danxia: 0,
    rainforest: 0,
    grassland: 0,
    thunder: 0,
  };
}

export const MAX_WALKABLE_SLOPE = 0.015;     // 严格对齐岩壁渲染起始坡度，彻底杜绝角色踩上棕色/青灰陡崖岩面！
export const MAX_NORTH_BACKFACE_NY = 0.0052; // 规则 R2a：北向迎坡 ∂z/∂y 上限（严格小于 1/152 ≈ 0.00658，杜绝 2.5D 背坡折返穿模）
export const MAX_CLIFF_BURIAL_PX = 6;        // 规则 R2b：北崖视觉盲区最大埋没深度 <= 6 px（彻底消除崖后半身穿模）
export const MAX_SUBSTEP_DZ = 0.16;
export const MAX_BRIDGE_SUBSTEP_DZ = 0.24;
export const MAX_WALKABLE_Z = 2.72;
export const MIN_WATER_Z = -1.75;            // 兼容 Phase E1-R1 雨林深渊古榕天坑 (z=-1.40) 与环流浅溪 (z=-1.60)

/** Phase D 16 流域精确互斥包围盒（旧 11 流域 100% 零位移 + 新 5 流域，活跃盆地 1713.04 M + 外围群山 246.96 M = 1960.00 M px²，100.00% 闭环） */
export const BASIN_DEFS = Object.freeze([
  // --- 旧核心大陆 11 流域（坐标 100% 零位移！） ---
  { id: 'nw_transition',   code: 1,  name: '西北河源过渡谷',       subTitle: '河源缓坡',           style: 'C', x1: 1400,  x2: 4000,  y1: 1400,  y2: 7100 },
  { id: 'north_snow',      code: 2,  name: '北域雪岭',             subTitle: '残碑·霜崖·剑冢',     style: 'A', x1: 4000,  x2: 24600, y1: 1400,  y2: 7100 },
  { id: 'ne_transition',   code: 3,  name: '东北雪麓与北翼',       subTitle: '雪麓退路·北翼绝壁',  style: 'A', x1: 24600, x2: 30600, y1: 1400,  y2: 7100 },
  { id: 'west_pass',       code: 4,  name: '西风沙口',             subTitle: '丹霞岩林',           style: 'C', x1: 1400,  x2: 8200,  y1: 7100,  y2: 12400 },
  { id: 'plateau',         code: 5,  name: '丹霞孤台',             subTitle: '云崖断驿 · 初始高台', style: 'C', x1: 8200,  x2: 16400, y1: 7100,  y2: 12400 },
  { id: 'east_road',       code: 6,  name: '东关古道 · 焚粮营 · 铁闸关', subTitle: '焦土关隘',     style: 'C', x1: 16400, x2: 24600, y1: 7100,  y2: 12400 },
  { id: 'citadel_stairs',  code: 7,  name: '百级玄石登阶带',       subTitle: '玄石登阶',           style: 'C', x1: 24600, x2: 26400, y1: 7100,  y2: 12400 },
  { id: 'citadel',         code: 8,  name: '凉州镇抚总坛',         subTitle: '玄墨终局',           style: 'C', x1: 26400, x2: 30600, y1: 7100,  y2: 12400 },
  { id: 'sw_transition',   code: 9,  name: '西南沙洲缓坡',         subTitle: '冲积河湾',           style: 'C', x1: 1400,  x2: 4400,  y1: 12400, y2: 17600 },
  { id: 'south_river',     code: 10, name: '干涸古河床 · 枯河暗渠', subTitle: '百丈崖下 · 苇谷暗道', style: 'C', x1: 4400,  x2: 25200, y1: 12400, y2: 17600 },
  { id: 'se_transition',   code: 11, name: '东南水门暗道与南翼谷', subTitle: '暗渠南翼 · 落日瀑口', style: 'C', x1: 25200, x2: 30600, y1: 12400, y2: 17600 },
  // --- Phase D 新增 3 倍大陆 5 大外域流域 ---
  { id: 'thunder_gorge',   code: 12, name: '极东断雷峡谷',         subTitle: '雷索云桥 · 东境门户', style: 'C', x1: 30600, x2: 36800, y1: 1400,  y2: 17600 },
  { id: 'thunder_plateau', code: 13, name: '紫电雷台',             subTitle: '玄黑焦岩 · 古铜引雷', style: 'C', x1: 36800, x2: 54600, y1: 1400,  y2: 17600 },
  { id: 'grassland',       code: 14, name: '苍茫大草原',           subTitle: '风吹草低 · 古牧荒原', style: 'C', x1: 1400,  x2: 26600, y1: 17600, y2: 33600 },
  { id: 'marsh_pass',      code: 15, name: '南荒泽林古道',         subTitle: '浅滩古道 · 泽林通衢', style: 'C', x1: 26600, x2: 32600, y1: 17600, y2: 33600 },
  { id: 'rainforest',      code: 16, name: '苍翠雨林',             subTitle: '百丈落日巨瀑 · 黛青秘林', style: 'C', x1: 32600, x2: 54600, y1: 17600, y2: 33600 },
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
  // 8. P3 东关古道 · 焚粮荒营主场北眺焦台（L1.00 -> L1.56，南缘俯瞰焚粮场双油沟与重盾阵）
  { id: 'terrace_er_granary_watch',   cx: 21230, cy: 9550,  rx: 220, ry: 105, z: 1.56, cosA: 0.99,  sinA: 0.10,  sq: 0.56 },
  // 9. P3 东关古道 · 东关南火油沟防线北瞭望台（L1.00 -> L1.56，南缘居高引燃连环油沟！）
  { id: 'terrace_er_oil_watch',       cx: 18930, cy: 10100, rx: 220, ry: 105, z: 1.56, cosA: 0.995, sinA: -0.10, sq: 0.56 },
  // 10. P3 南河谷 · 枯河废石磨坊北岸石崖台（L0.05 -> L0.62，南缘俯瞰磨坊双柱与酒坛阵）
  { id: 'terrace_sr_mill_bluff',      cx: 15230, cy: 13540, rx: 225, ry: 105, z: 0.62, cosA: 0.99,  sinA: 0.10,  sq: 0.56 },
  // 11. P3 北域雪岭 · 剑冢外阵北雪崖台（L2.00 -> L2.56，南缘俯瞰断碑宗外阵战鼓）
  { id: 'terrace_ns_tomb_watch',      cx: 22230, cy: 3120,  rx: 220, ry: 105, z: 2.56, cosA: 0.995, sinA: -0.10, sq: 0.56 },
  // 12. P3 凉州镇抚总坛 · 外城箭楼火药阵北翼高台（L2.02 -> L2.56，潜行登台压制箭楼与火药阵！）
  { id: 'terrace_cit_rampart_watch',  cx: 28100, cy: 9200,  rx: 220, ry: 100, z: 2.56, cosA: 0.99,  sinA: 0.08,  sq: 0.56 },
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
  [32100, 17350, 360], // 奔向东南百丈落日巨瀑崖唇
  [33600, 18120, 390], // 百丈落日巨瀑瀑口（z≈0.0 悬崖跌水！）
  [33600, 19450, 440], // 雨林深潭瀑底（z=-1.05）
  // Phase E1-R4.2c 宏观主河与瀑源水杉谷 Smooth-Min 清溪严格合流（彻底消除观瀑烽下方“双河重叠”鬼影！）
  [34140, 19795, 300],
  [34395, 19995, 260],
  [34690, 20095, 330],
  [35020, 20115, 380],
  [35520, 20310, 380],
  [37200, 22600, 440],
  [42800, 26600, 460],
  [49200, 30400, 440],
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

// Phase D-Polish: 新增外域支流水系（苍茫大草原清河 + 苍翠雨林东翼溪流）与三大外域古道，彻底告别空白方块！
const GRASSLAND_RIVER_PTS = Object.freeze([
  [4400, 20600, 230],
  [7600, 23200, 290],
  [12400, 25800, 380],
  [17800, 26600, 360],
  [23600, 25600, 340],
  [28400, 25200, 320],
  [33400, 24800, 360],
  [37200, 22600, 410],
]);
const RAINFOREST_EAST_STREAM_PTS = Object.freeze([
  [51200, 19800, 220],
  [48600, 22200, 270],
  [45400, 24600, 310],
  [42800, 26600, 380],
]);
// Phase E1-R1 苍翠雨林穿林分汊溪网：西支苔溪（避开观瀑烽 34200,20200）+ 古榕天坑环流支溪
const RAINFOREST_WEST_FORK_PTS = Object.freeze([
  [33600, 19450, 250],
  [33320, 21150, 240],
  [33580, 23150, 250],
  [33400, 24800, 280],
]);
const RAINFOREST_SINKHOLE_CREEK_PTS = Object.freeze([
  [42600, 26400, 270],
  [42720, 27850, 250],
  [42620, 29350, 240],
  [43850, 30550, 250],
  [45250, 29450, 240],
  [46800, 29600, 270],
]);
const GRASSLAND_ROAD_PTS = Object.freeze([
  [4200, 18950, 56],
  [7800, 21400, 58],
  [12400, 23600, 60],
  [15800, 24600, 62],
  [21200, 24800, 60],
  [27400, 25200, 62],
  [32400, 25100, 58],
  [34200, 20200, 56],
]);
const THUNDER_ROAD_PTS = Object.freeze([
  [30460, 6200, 58],
  [32600, 6200, 60],
  [36400, 6200, 62],
  [39200, 7900, 60],
  [41200, 9600, 64],
  [44400, 8800, 62],
  [47400, 8100, 64],
]);

export const RIVER_POLY = sampleCatmullRom(RIVER_CONTROL_PTS, 14);
const GRASSLAND_RIVER_POLY = sampleCatmullRom(GRASSLAND_RIVER_PTS, 12);
const RAINFOREST_STREAM_POLY = sampleCatmullRom(RAINFOREST_EAST_STREAM_PTS, 10);
const RAINFOREST_WEST_FORK_POLY = sampleCatmullRom(RAINFOREST_WEST_FORK_PTS, 10);
const RAINFOREST_SINKHOLE_POLY = sampleCatmullRom(RAINFOREST_SINKHOLE_CREEK_PTS, 10);
export const ROAD_POLY = sampleCatmullRom(ROAD_CONTROL_PTS, 12);
export const NORTH_ROAD_POLY = sampleCatmullRom(NORTH_ROAD_CONTROL_PTS, 12);
const GRASSLAND_ROAD_POLY = sampleCatmullRom(GRASSLAND_ROAD_PTS, 10);
const THUNDER_ROAD_POLY = sampleCatmullRom(THUNDER_ROAD_PTS, 10);

export const ALL_RIVER_POLYS = Object.freeze([
  { id: 'river_main', name: '干涸古河道→落日巨瀑→雨林主河', poly: RIVER_POLY },
  { id: 'river_grassland', name: '苍茫草原清河', poly: GRASSLAND_RIVER_POLY },
  { id: 'river_rainforest_east', name: '苍翠雨林东翼溪流', poly: RAINFOREST_STREAM_POLY },
  { id: 'river_rainforest_west_fork', name: '苍翠雨林西支苔溪', poly: RAINFOREST_WEST_FORK_POLY },
  { id: 'river_rainforest_sinkhole', name: '深渊古榕天坑环流溪', poly: RAINFOREST_SINKHOLE_POLY },
]);

export const RIVER_SEGS = prepPolySegs(RIVER_POLY)
  .concat(prepPolySegs(GRASSLAND_RIVER_POLY))
  .concat(prepPolySegs(RAINFOREST_STREAM_POLY))
  .concat(prepPolySegs(RAINFOREST_WEST_FORK_POLY))
  .concat(prepPolySegs(RAINFOREST_SINKHOLE_POLY));
export const ROAD_SEGS = prepPolySegs(ROAD_POLY)
  .concat(prepPolySegs(NORTH_ROAD_POLY))
  .concat(prepPolySegs(sampleCatmullRom(PLATEAU_BRANCH_SOUTH, 8)))
  .concat(prepPolySegs(sampleCatmullRom(PLATEAU_BRANCH_NORTH, 8)))
  .concat(prepPolySegs(GRASSLAND_ROAD_POLY))
  .concat(prepPolySegs(THUNDER_ROAD_POLY));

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
  // 7. 西南冲积缓坡（1340 px，贴西风沙口东肩避开古河主槽）：西风沙口 L1.0 -> 古河床北岸 L0.04
  { id: 'ramp_sw_river', x1: 5450, y1: 12050, z1: 1.00, x2: 6350, y2: 13050, z2: 0.04, w: 230, feather: 140, stone: false },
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
  // 20. P3 东关焚粮荒营北台石阶（L1.00 -> L1.56）
  { id: 'ramp_er_granary_watch', x1: 20790, y1: 9570, z1: 1.00, x2: 21060, y2: 9550, z2: 1.56, w: 85, feather: 55, stone: true },
  // 21. P3 东关南火油沟北台石阶（L1.00 -> L1.56）
  { id: 'ramp_er_oil_watch', x1: 18490, y1: 10120, z1: 1.00, x2: 18760, y2: 10100, z2: 1.56, w: 85, feather: 55, stone: true },
  // 22. P3 南河谷废石磨坊北台石阶（L0.06 -> L0.62）
  { id: 'ramp_sr_mill_bluff', x1: 14790, y1: 13560, z1: 0.06, x2: 15060, y2: 13540, z2: 0.62, w: 85, feather: 55, stone: true },
  // 23. P3 北域剑冢外阵北台石阶（L2.00 -> L2.56）
  { id: 'ramp_ns_tomb_watch', x1: 21790, y1: 3140, z1: 2.00, x2: 22060, y2: 3120, z2: 2.56, w: 85, feather: 55, stone: true },
  // 24. P3 凉州总坛外城北翼高台石阶（L2.02 -> L2.56）
  { id: 'ramp_cit_rampart_watch', x1: 27660, y1: 9220, z1: 2.02, x2: 27930, y2: 9200, z2: 2.56, w: 85, feather: 55, stone: true },
  // 25. Phase D 通道 2 · 西南断崖风道（西南沙洲 L0.96 -> 苍茫大草原 L0.06，南向下坡 ny < 0，零北向背坡！）
  { id: 'ramp_sw_grassland_pass', x1: 4200, y1: 16950, z1: 0.96, x2: 4200, y2: 18950, z2: 0.06, w: 160, feather: 95, stone: false },
  // 26. Phase D 通道 4 · 南荒泽林古道（苍茫草原 L0.06 -> 苍翠雨林 L-1.00，东西向超缓下坡）
  { id: 'ramp_marsh_to_rainforest', x1: 28200, y1: 25200, z1: 0.06, x2: 31800, y2: 25200, z2: -1.00, w: 175, feather: 105, stone: false },
  // 27. Phase D 通道 3b · 极东断雷峡谷登台古道（断雷峡谷 L1.00 -> 紫电雷台 L2.00，东西向超缓石道）
  { id: 'ramp_thunder_gorge_ascent', x1: 34400, y1: 6200, z1: 1.00, x2: 37600, y2: 6200, z2: 2.00, w: 155, feather: 95, stone: true },
  // 28. Phase E1-R1 雨林内部阶梯通道 A：中层密林泽域 L-1.00 -> 东翼上林高台 L-0.58（东西向超缓苔坡）
  { id: 'ramp_rf_upper_terrace', x1: 44200, y1: 23800, z1: -1.00, x2: 46120, y2: 23800, z2: -0.58, w: 155, feather: 90, stone: false },
  // 29. Phase E1-R1 雨林内部阶梯通道 B：中层密林泽域 L-1.00 -> 深渊古榕天坑 L-1.40（西北向东南下坡 ny <= 0）
  { id: 'ramp_rf_sinkhole_entry', x1: 41600, y1: 27500, z1: -1.00, x2: 42950, y2: 28750, z2: -1.40, w: 165, feather: 95, stone: false },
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
  // Phase D 通道 3 · 极东断雷铁索云桥（东北雪麓东缘 -> 极东断雷峡谷，跨断雷深渊，全程非线性常开）
  {
    id: 'bridge_thunder_suspension',
    kind: 'stone',
    requiresFact: null,
    x1: 30460,
    y1: 6200,
    z1: 1.00,
    x2: 31940,
    y2: 6200,
    z2: 1.00,
    archLift: 0.14,
    halfW: 72,
  },
]);

/** Phase D 可交互百丈飞瀑通道规格（未穿蛟龙鳞甲靠近受激流物理推回；装备蛟龙鳞甲可顺瀑俯冲直下与逆瀑跃升！） */
export const WATERFALL_PASSAGES = Object.freeze([
  {
    id: 'wf_sunset_rainforest',
    name: '百丈落日巨瀑',
    lipX: 33600,
    lipY: 18310,
    lipSafeX: 33480,
    lipSafeY: 18170,
    lipRadius: 150,
    poolX: 33600,
    poolY: 18690,
    poolSafeX: 33600,
    poolSafeY: 18790,
    poolRadius: 155,
    cascadeX: 33600,
    cascadeY: 18440,
    cascadeW: 235,
    destRegionName: '苍 翠 雨 林',
    destSubTitle: '百丈落日巨瀑 · 黛青秘林',
    returnRegionName: '东 南 水 岸',
    returnSubTitle: '落日瀑巅 · 古河东翼',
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

/** 极远地标天际线剪影定义（供孤台崖边俯瞰视差层 + 常驻水墨远山方位罗盘） */
export const SKYLINE_LANDMARKS = Object.freeze([
  { id: 'sky_citadel', label: '凉州黑墨城阙', shortLabel: '凉州城阙', x: 28400, y: 9600, kind: 'citadel_silhouette' },
  { id: 'sky_burnt_smoke', label: '焚粮荒营黑烟', shortLabel: '焚粮黑烟', x: 20200, y: 9500, kind: 'soot_plume' },
  { id: 'sky_north_peaks', label: '霜骨雪峰', shortLabel: '霜骨雪峰', x: 15800, y: 2100, kind: 'snow_peaks' },
  { id: 'sky_sword_tomb', label: '绝壁断剑碑', shortLabel: '断剑碑', x: 24200, y: 5600, kind: 'sword_peak' },
  { id: 'sky_west_mesas', label: '西风丹霞岩柱', shortLabel: '西风岩柱', x: 4600, y: 9600, kind: 'danxia_pillars' },
  { id: 'sky_river_smoke', label: '古河床流民炊烟', shortLabel: '古河炊烟', x: 11400, y: 13600, kind: 'white_smoke' },
  { id: 'sky_mother_tree', label: '擎天建木 · 盘根母榕', shortLabel: '擎天母榕', x: 40150, y: 23375, kind: 'mother_tree_skyline' },
  { id: 'sky_steppe_beacon', label: '牧野望风烽', shortLabel: '牧野望烽', x: 15800, y: 24600, kind: 'steppe_beacon' },
  { id: 'sky_thunder_altar', label: '天雷玄坛', shortLabel: '天雷玄坛', x: 47600, y: 8200, kind: 'thunder_altar' },
  { id: 'sky_sunset_waterfall', label: '百丈落日巨瀑', shortLabel: '落日巨瀑', x: 33600, y: 18440, kind: 'waterfall_plume' },
]);


/**
 * Phase D-Polish / Gate E3 单一真源：3 倍新大陆关键锚点与跨区通道工笔造景表
 * 由 continentWorld.js 实装渲染、validate_world.mjs Gate E3 同步审计密度与 90px 净空。
 */
export const EXPANSION_SCENERY_PROPS = Object.freeze([
  // 1) 东南百丈落日巨瀑 · 上游两岸 (33600, 18310) —— 宋元「一角半边」偏岸聚生（打破左右镜像，镜像率 0%）
  { id: 'pd_wf_lip_rock_w1', type: 'mossy_boulder',   x: 33255, y: 18318, scale: 1.42 },
  { id: 'pd_wf_lip_rock_w2', type: 'mossy_boulder',   x: 33095, y: 18215, scale: 0.96 },
  { id: 'pd_wf_lip_rock_e1', type: 'mossy_boulder',   x: 33995, y: 18372, scale: 1.24 },
  { id: 'pd_wf_lip_rock_e2', type: 'mossy_boulder',   x: 34145, y: 18155, scale: 0.88 },
  { id: 'pd_wf_lip_pine_w',  type: 'pine_tree',       x: 33080, y: 18025, scale: 1.32 },
  { id: 'pd_wf_lip_pine_e',  type: 'pine_tree',       x: 34055, y: 18125, scale: 1.04 },
  { id: 'pd_wf_lip_palm_w',  type: 'rainforest_palm', x: 33195, y: 18145, scale: 1.18 },
  { id: 'pd_wf_lip_palm_e',  type: 'rainforest_palm', x: 33965, y: 18040, scale: 0.94 },
  { id: 'pd_wf_lip_lantern', type: 'stone_lantern',   x: 33335, y: 18065, scale: 1.00 },

  // 2) 苍翠雨林 · 落日巨瀑碧潭密林 (33600, 18690，非对称聚生乔木 + 龟背竹 + 巨蕨 + 菌簇 + 朽木，镜像率 0%)
  { id: 'pd_rf_banyan_w1',   type: 'rainforest_banyan', x: 33135, y: 18820, scale: 1.46 },
  { id: 'pd_rf_giant_e1',    type: 'canopy_giant',      x: 34115, y: 18775, scale: 1.38 },
  { id: 'pd_rf_banyan_sw',   type: 'rainforest_banyan', x: 33285, y: 19235, scale: 1.12 },
  { id: 'pd_rf_banyan_se',   type: 'rainforest_banyan', x: 33985, y: 19065, scale: 1.28 },
  { id: 'pd_rf_monstera_1',  type: 'monstera_clump',    x: 33255, y: 18945, scale: 1.28 },
  { id: 'pd_rf_monstera_2',  type: 'monstera_clump',    x: 33955, y: 18835, scale: 1.06 },
  { id: 'pd_rf_palm_1',      type: 'rainforest_palm',   x: 33355, y: 18845, scale: 1.16 },
  { id: 'pd_rf_palm_2',      type: 'rainforest_palm',   x: 33885, y: 18975, scale: 1.24 },
  { id: 'pd_rf_palm_3',      type: 'rainforest_palm',   x: 33415, y: 19180, scale: 0.96 },
  { id: 'pd_rf_palm_5',      type: 'rainforest_palm',   x: 33080, y: 19040, scale: 1.32 },
  { id: 'pd_rf_fern_1',      type: 'fern_cluster',      x: 33275, y: 19055, scale: 1.30 },
  { id: 'pd_rf_fern_2',      type: 'fern_cluster',      x: 33880, y: 19135, scale: 1.14 },
  { id: 'pd_rf_fern_3',      type: 'fern_cluster',      x: 33370, y: 18745, scale: 1.08 },
  { id: 'pd_rf_mush_1',      type: 'glow_mushroom',     x: 33200, y: 18890, scale: 1.15 },
  { id: 'pd_rf_mush_2',      type: 'glow_mushroom',     x: 34015, y: 18825, scale: 1.02 },
  { id: 'pd_rf_log_w',       type: 'mossy_fallen_log',  x: 33185, y: 19120, scale: 1.20 },
  { id: 'pd_rf_rock_w1',     type: 'mossy_boulder',     x: 33290, y: 18715, scale: 1.36 },
  { id: 'pd_rf_rock_e1',     type: 'mossy_boulder',     x: 33995, y: 18765, scale: 1.14 },
  { id: 'pd_rf_taro_pool',   type: 'giant_taro',        x: 33790, y: 19025, scale: 1.16 },

  // 2b) 苍翠观瀑烽 (34200, 20200) 西南压角非对称密林聚落（100% Gate E3-d 0 违规 + Gate Q1 0% 镜像）
  { id: 'pd_rf_beacon_b1',   type: 'rainforest_banyan', x: 33915, y: 20095, scale: 1.34 },
  { id: 'pd_rf_beacon_g1',   type: 'canopy_giant',      x: 34465, y: 20330, scale: 1.22 },
  { id: 'pd_rf_beacon_b2',   type: 'rainforest_banyan', x: 34005, y: 20355, scale: 1.12 },
  { id: 'pd_rf_beacon_m1',   type: 'monstera_clump',    x: 34095, y: 20365, scale: 1.14 },
  { id: 'pd_rf_beacon_p2',   type: 'rainforest_palm',   x: 34335, y: 20365, scale: 1.08 },
  { id: 'pd_rf_beacon_f1',   type: 'fern_cluster',      x: 33975, y: 20195, scale: 1.22 },
  { id: 'pd_rf_beacon_f2',   type: 'fern_cluster',      x: 34375, y: 20275, scale: 1.12 },
  { id: 'pd_rf_beacon_ms1',  type: 'glow_mushroom',     x: 33995, y: 20135, scale: 1.02 },
  { id: 'pd_rf_beacon_r1',   type: 'mossy_boulder',     x: 34035, y: 20040, scale: 1.16 },
  { id: 'pd_rf_beacon_r2',   type: 'mossy_boulder',     x: 34345, y: 20295, scale: 1.04 },
  { id: 'pd_rf_beacon_l1',   type: 'stone_lantern',     x: 34282, y: 20132, scale: 1.00 },

  // 3) 极东「紫电雷台」· 断雷引电烽 (41200, 9600) —— 彻底打散 93% 历史镜像阵，重构为西北陡岩聚势 + 东南留白（镜像率 0%）
  { id: 'pd_th_pillar_nw',   type: 'thunder_pillar', x: 40925, y: 9445, scale: 1.24 },
  { id: 'pd_th_pillar_ne',   type: 'thunder_pillar', x: 41355, y: 9385, scale: 0.96 },
  { id: 'pd_th_pillar_sw',   type: 'thunder_pillar', x: 41030, y: 9835, scale: 1.08 },
  { id: 'pd_th_pillar_se',   type: 'thunder_pillar', x: 41520, y: 9740, scale: 0.88 },
  { id: 'pd_th_spire_w1',    type: 'basalt_spire',   x: 40765, y: 9545, scale: 1.48 },
  { id: 'pd_th_spire_w2',    type: 'basalt_spire',   x: 40855, y: 9325, scale: 1.12 },
  { id: 'pd_th_spire_w3',    type: 'basalt_spire',   x: 40795, y: 9835, scale: 1.22 },
  { id: 'pd_th_spire_n1',    type: 'basalt_spire',   x: 41485, y: 9330, scale: 1.30 },
  { id: 'pd_th_spire_e1',    type: 'basalt_spire',   x: 41635, y: 9635, scale: 0.94 },
  { id: 'pd_th_spire_s2',    type: 'basalt_spire',   x: 41410, y: 9920, scale: 1.16 },
  { id: 'pd_th_wall_n',      type: 'ruined_wall',    x: 41115, y: 9360, w: 162, h: 36 },
  { id: 'pd_th_dead_w',      type: 'dead_tree',      x: 40915, y: 9715, scale: 1.18 },
  { id: 'pd_th_dead_ne',     type: 'dead_tree',      x: 41560, y: 9475, scale: 0.92 },
  { id: 'pd_th_lantern_w',   type: 'stone_lantern',  x: 41075, y: 9575, scale: 1.02 },
  { id: 'pd_th_lantern_se',  type: 'stone_lantern',  x: 41345, y: 9725, scale: 0.96 },

  // 4) 苍茫大草原 · 牧野望风烽 (15800, 24600) —— 彻底打散 57% 镜像阵，重构为西北老榆夯土聚落 + 东南风草留白（镜像率 0%，Gate E3-d 0 违规）
  { id: 'pd_gr_elm_nw',      type: 'steppe_elm',           x: 15485, y: 24410, scale: 1.30 },
  { id: 'pd_gr_elm_e',       type: 'steppe_elm',           x: 16175, y: 24535, scale: 0.96 },
  { id: 'pd_gr_wall_n',      type: 'steppe_earth_wall',    x: 15745, y: 24385, w: 148, h: 36 },
  { id: 'pd_gr_post_w',      type: 'steppe_hitching_post', x: 15625, y: 24485, scale: 1.04 },
  { id: 'pd_gr_grass_sw',    type: 'steppe_tall_grass',    x: 15595, y: 24705, scale: 1.24 },
  { id: 'pd_gr_grass_se',    type: 'steppe_tall_grass',    x: 16055, y: 24755, scale: 1.04 },
  { id: 'pd_gr_flower_ne',   type: 'steppe_wildflower',    x: 15955, y: 24455, scale: 1.12 },

  // 5) 通道 2 · 西南断崖风道南口 (4200, 18950) —— 打破 57% 镜像，形成西密东疏风口造景（镜像率 0%）
  { id: 'pd_sw_pass_pine_w', type: 'pine_tree',      x: 3895, y: 18825, scale: 1.32 },
  { id: 'pd_sw_pass_pine_e', type: 'pine_tree',      x: 4565, y: 18945, scale: 1.04 },
  { id: 'pd_sw_pass_rock_w', type: 'rock',           x: 3945, y: 19045, scale: 1.28 },
  { id: 'pd_sw_pass_rock_e', type: 'rock',           x: 4415, y: 19135, scale: 0.96 },
  { id: 'pd_sw_pass_wall_w', type: 'ruined_wall',    x: 3925, y: 18705, w: 130, h: 34 },
  { id: 'pd_sw_pass_lant_e', type: 'stone_lantern',  x: 4365, y: 18915, scale: 1.00 },
  { id: 'pd_sw_pass_dead_e', type: 'dead_tree',      x: 4595, y: 18735, scale: 1.08 },

  // 6) 通道 3 · 极东断雷铁索云桥东桥头 (31940, 6200) —— 打破南北镜像，北重南轻雷谷哨口（镜像率 0%）
  { id: 'pd_tb_pillar_n',    type: 'thunder_pillar', x: 32075, y: 6005, scale: 1.22 },
  { id: 'pd_tb_pillar_s',    type: 'thunder_pillar', x: 32185, y: 6415, scale: 0.98 },
  { id: 'pd_tb_spire_n',     type: 'basalt_spire',   x: 32315, y: 5955, scale: 1.40 },
  { id: 'pd_tb_spire_s',     type: 'basalt_spire',   x: 32425, y: 6455, scale: 1.10 },
  { id: 'pd_tb_lantern_n',   type: 'stone_lantern',  x: 32015, y: 6095, scale: 1.02 },
  { id: 'pd_tb_lantern_s',   type: 'stone_lantern',  x: 32110, y: 6335, scale: 0.96 },
  { id: 'pd_tb_dead_e',      type: 'dead_tree',      x: 32465, y: 6185, scale: 1.12 },

  // 7) 通道 4 · 南荒泽林古道东口 (31800, 25200) —— 打破对称，北密南疏泽林渡口（镜像率 0%）
  { id: 'pd_mp_banyan_n',    type: 'rainforest_banyan', x: 31695, y: 24925, scale: 1.34 },
  { id: 'pd_mp_banyan_s',    type: 'rainforest_banyan', x: 31945, y: 25495, scale: 1.10 },
  { id: 'pd_mp_palm_nw',     type: 'rainforest_palm',   x: 31525, y: 25025, scale: 1.20 },
  { id: 'pd_mp_palm_se',     type: 'rainforest_palm',   x: 32095, y: 25395, scale: 0.96 },
  { id: 'pd_mp_rock_n',      type: 'mossy_boulder',     x: 32015, y: 24985, scale: 1.26 },
  { id: 'pd_mp_rock_s',      type: 'mossy_boulder',     x: 31585, y: 25415, scale: 1.02 },
  { id: 'pd_mp_lantern',     type: 'stone_lantern',     x: 31765, y: 25075, scale: 1.00 },
]);

export const EXPANSION_SCENERY_REEDS = Object.freeze([
  { id: 'pd_reed_wf_w', x: 33255, y: 18005, rx: 118, ry: 56 },
  { id: 'pd_reed_wf_e', x: 33985, y: 18085, rx: 94,  ry: 48 },
  { id: 'pd_reed_rf_w', x: 33315, y: 19045, rx: 132, ry: 62 },
  { id: 'pd_reed_rf_e', x: 33935, y: 19125, rx: 102, ry: 52 },
  { id: 'pd_reed_mp_1', x: 31505, y: 25295, rx: 124, ry: 56 },
  { id: 'pd_reed_mp_2', x: 32145, y: 25115, rx: 104, ry: 48 },
]);

/**
 * Phase E1-R1 山川流域自然划分器（Watershed & Ridge Partitioning）：
 * - 旧核心大陆 (1400..30600, 1400..17600) 11 流域 100% 冻结零位移；
 * - 外域 (wx > 30600 或 wy > 17600) 废弃规整矩形切块，按真实山脊曲线、河谷与海拔分水岭归属！
 */
export function resolveBasinAtPoint(wx, wy) {
  if (wx < 1400 || wx > WORLD_W - 1400 || wy < 1400 || wy > WORLD_H - 1400) {
    return { id: 'outer_mountains', code: 0, name: '外围雪岭丹霞群山', subTitle: '不可攀绝壁', style: 'A' };
  }
  // 1) 旧核心大陆 11 流域（100% 保持原精确坐标闭环，零回归）
  if (wx <= 30600 && wy <= 17600) {
    for (let i = 0; i < 11; i++) {
      const b = BASIN_DEFS[i];
      if (wx >= b.x1 && wx <= b.x2 && wy >= b.y1 && wy <= b.y2) return b;
    }
  }
  // 2) 外域按山脉脊线与水系分水岭曲线自然归属（与 heightfieldMath.js 地质构造同源！）
  const thunderRainforestRidgeY = 17950
    + Math.sin((wx - 33600) * 0.00028) * 1100
    + Math.cos((wx - 33600) * 0.00062) * 400;
  if (wx > 30600 && wy <= thunderRainforestRidgeY) {
    const thunderGorgeEdgeX = 36600 + Math.sin(wy * 0.00038 + 0.5) * 1050;
    return wx < thunderGorgeEdgeX ? BASIN_BY_ID.thunder_gorge : BASIN_BY_ID.thunder_plateau;
  }
  const grassMarshCurveX = 26800 + Math.sin(wy * 0.00030 + 0.7) * 1250;
  if (wx < grassMarshCurveX) {
    return BASIN_BY_ID.grassland;
  }
  const marshRainforestCurveX = 32000 + Math.sin(wy * 0.00032 + 1.1) * 1350;
  if (wx < marshRainforestCurveX) {
    return BASIN_BY_ID.marsh_pass;
  }
  return BASIN_BY_ID.rainforest;
}
