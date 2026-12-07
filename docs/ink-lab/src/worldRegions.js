import { INK } from './brushEngine.js';
import { clamp } from './combatActions.js';
import { BLADE_SCARS } from './worldFacts.js';
import { HERO_INSCRIPTIONS, MAP_STAMP_TYPES, RUMOR_ENTRIES } from './heroBuild.js';

export const DEFAULT_REGION_ID = '0,0';

/**
 * Step 13: 无缝连续大世界总边界与分区定义（零黑屏切图、零边缘传送门）
 * 全 11 域共处同一全局世界坐标系 (x ∈ [-1360..6340], y ∈ [-1680..2560])，
 * 相机随主角连续漫游，高低台、阶梯、断崖轻功裂隙、可碎路障、冰面与浅水自然衔接。
 */
export const SEAMLESS_WORLD_BOUNDS = { x1: -1360, x2: 7680, y1: -1680, y2: 2560 };

/** 全部 11 个无缝地理分区（定义地貌调色、暗度/阵风规则、地名与舆图落点） */
export const REGION_GRID = {
  '0,0': {
    id: '0,0', cx: 0, cy: 0,
    name: '赤沙断驿', subTitle: '孤烟古道', shortLabel: '赤沙断驿',
    terrain: 'post_main',
    bounds: { x1: 80, x2: 2520, y1: 120, y2: 960 },
    hasHubCore: true,
    restPointIds: ['campfire', 'tea_shed'],
  },
  '-1,0': {
    id: '-1,0', cx: -1, cy: 0,
    name: '西风沙口', subTitle: '大朔西界', shortLabel: '西风沙口',
    terrain: 'west_pass',
    bounds: { x1: -1360, x2: 80, y1: 120, y2: 960 },
    restPointIds: [],
  },
  '0,-1': {
    id: '0,-1', cx: 0, cy: -1,
    name: '北荒残碑林', subTitle: '流民旧案', shortLabel: '北荒残碑林',
    terrain: 'north_steles',
    bounds: { x1: 80, x2: 1580, y1: -760, y2: 120 },
    restPointIds: ['north_camp'],
  },
  '0,-2': {
    id: '0,-2', cx: 0, cy: -2,
    name: '霜骨绝壁', subTitle: '朔风雪栈', shortLabel: '霜骨绝壁',
    terrain: 'frost_cliff',
    galeSpec: { period: 11.5, warnDur: 2.2, surgeDur: 4.0, forceX: -148, forceY: 22 },
    bounds: { x1: 80, x2: 1760, y1: -1680, y2: -760 },
    restPointIds: ['cliff_camp'],
  },
  '1,-2': {
    id: '1,-2', cx: 1, cy: -2,
    name: '绝壁剑冢', subTitle: '断剑问风', shortLabel: '绝壁剑冢',
    terrain: 'sword_tomb',
    galeSpec: { period: 10.5, warnDur: 2.0, surgeDur: 3.8, forceX: -162, forceY: 18 },
    bounds: { x1: 1760, x2: 3260, y1: -1680, y2: -760 },
    restPointIds: [],
  },
  '0,1': {
    id: '0,1', cx: 0, cy: 1,
    name: '干涸古河床', subTitle: '苇谷暗道', shortLabel: '干涸古河床',
    terrain: 'south_riverbed',
    bounds: { x1: 80, x2: 1680, y1: 960, y2: 1780 },
    restPointIds: [],
  },
  '0,2': {
    id: '0,2', cx: 0, cy: 2,
    name: '枯河暗渠', subTitle: '暗水迷廊', shortLabel: '枯河暗渠',
    terrain: 'canal_tunnels',
    darkness: 0.78,
    bounds: { x1: 80, x2: 1760, y1: 1780, y2: 2560 },
    restPointIds: ['canal_camp'],
  },
  '1,2': {
    id: '1,2', cx: 1, cy: 2,
    name: '无灯水闸', subTitle: '赤苇伏影', shortLabel: '无灯水闸',
    terrain: 'canal_sanctum',
    darkness: 0.84,
    bounds: { x1: 1760, x2: 3260, y1: 1780, y2: 2560 },
    restPointIds: [],
  },
  '1,0': {
    id: '1,0', cx: 1, cy: 0,
    name: '东关古烽道', subTitle: '镇抚关隘', shortLabel: '东关古烽道',
    terrain: 'east_frontier',
    bounds: { x1: 2520, x2: 3960, y1: 120, y2: 960 },
    restPointIds: ['east_camp'],
  },
  '2,0': {
    id: '2,0', cx: 2, cy: 0,
    name: '焚粮荒营', subTitle: '焦土营垒', shortLabel: '焚粮荒营',
    terrain: 'burnt_camp',
    bounds: { x1: 3960, x2: 5160, y1: 120, y2: 960 },
    restPointIds: ['burnt_camp'],
  },
  '3,0': {
    id: '3,0', cx: 3, cy: 0,
    name: '铁闸关', subTitle: '重甲焚城', shortLabel: '铁闸关',
    terrain: 'iron_gate',
    bounds: { x1: 5160, x2: 6340, y1: 120, y2: 960 },
    restPointIds: [],
  },
  '4,0': {
    id: '4,0', cx: 4, cy: 0,
    name: '凉州镇抚总坛', subTitle: '玄墨终局', shortLabel: '凉州总坛',
    terrain: 'iron_gate',
    bounds: { x1: 6340, x2: 7680, y1: 120, y2: 960 },
    restPointIds: ['citadel_camp'],
  },
};

export const VALID_REGION_IDS = Object.keys(REGION_GRID);

/**
 * 连续可通行地理包络（11 大区 + 4 条自然连通峡谷/暗渠/悬索/吊桥通道）
 * 任何移动都平滑贴合这组地形边界，杜绝走出空白虚空，同时彻底取消黑屏切区！
 */
export const WALKABLE_SECTORS = [
  // 11 主地理区
  { id: 'sec_hub',        x1: 80,    x2: 2520, y1: 120,   y2: 960 },
  { id: 'sec_west',       x1: -1360, x2: 120,  y1: 120,   y2: 960 },
  { id: 'sec_north',      x1: 80,    x2: 1580, y1: -760,  y2: 160 },
  { id: 'sec_cliff',      x1: 80,    x2: 1780, y1: -1680, y2: -720 },
  { id: 'sec_tomb',       x1: 1740,  x2: 3260, y1: -1680, y2: -720 },
  { id: 'sec_river',      x1: 80,    x2: 1680, y1: 920,   y2: 1780 },
  { id: 'sec_canal',      x1: 80,    x2: 1780, y1: 1740,  y2: 2560 },
  { id: 'sec_sluice',     x1: 1740,  x2: 3260, y1: 1740,  y2: 2560 },
  { id: 'sec_east',       x1: 2480,  x2: 3960, y1: 120,   y2: 960 },
  { id: 'sec_burnt',      x1: 3920,  x2: 5160, y1: 120,   y2: 960 },
  { id: 'sec_iron',       x1: 5120,  x2: 6340, y1: 120,   y2: 960 },
  { id: 'sec_citadel',    x1: 6300,  x2: 7680, y1: 120,   y2: 960 },
  // 4 条自然山谷/暗道连通走廊（由真实断崖/悬索/水闸/吊桥物理守护！）
  { id: 'cor_river_east', x1: 1640,  x2: 2860, y1: 920,   y2: 1340 }, // 干涸古河床东折爬坡直上东关南麓
  { id: 'cor_north_zip',  x1: 2580,  x2: 2940, y1: -760,  y2: 160 },  // 绝壁剑冢悬索峡谷 -> 东关北口
  { id: 'cor_south_slc',  x1: 2660,  x2: 2980, y1: 920,   y2: 1780 }, // 无灯水闸排水暗道 -> 东关南口
  { id: 'cor_drawbridge', x1: 1960,  x2: 5820, y1: 920,   y2: 1200 }, // 铁闸吊桥南归通道 -> 东关/断驿演武坪南侧
];

/**
 * 立体高台（el = 1）与阶梯（stairs）：真正拥有高度差与制高点压制！
 * - 从低处只能走阶梯上去，或用 Space 轻功掠影飞跃登台
 * - 从高台任意边缘均可顺势纵身跃下至低处
 */
export const SEAMLESS_PLATEAUS = [
  // 赤沙断驿院落东北弓手瞭望高台
  { id: 'plat_hub_archer',   x1: 1478, y1: 300,   x2: 1626, y2: 432,   h: 32, style: 'stone' },
  // 西风沙口西崖高台（眺望大漠沙道）
  { id: 'plat_west_ridge',   x1: -1020, y1: 210,  x2: -760, y2: 390,   h: 32, style: 'sand' },
  // 北荒残碑林中央古碑石坛
  { id: 'plat_north_altar',  x1: 585,  y1: -565,  x2: 955,  y2: -380,  h: 32, style: 'stone' },
  // 霜骨绝壁雪崖高栈
  { id: 'plat_cliff_ledge',  x1: 1180, y1: -1460, x2: 1520, y2: -1240, h: 32, style: 'frost' },
  // 绝壁剑冢沈孤鸿演武雪台
  { id: 'plat_tomb_dais',    x1: 2240, y1: -1450, x2: 2960, y2: -1020, h: 32, style: 'frost' },
  // 干涸古河床东岸残桥高坡
  { id: 'plat_river_bank',   x1: 1080, y1: 1030,  x2: 1420, y2: 1205,  h: 30, style: 'sand' },
  // 枯河暗渠中段高架石桥（避开浅水区！）
  { id: 'plat_canal_walk',   x1: 680,  y1: 2110,  x2: 1280, y2: 2235,  h: 28, style: 'stone' },
  // 东关古烽道瞭望台
  { id: 'plat_east_watch',   x1: 3440, y1: 220,   x2: 3740, y2: 390,   h: 32, style: 'stone' },
  // 焚粮荒营火雷手木质哨台
  { id: 'plat_burnt_tower',  x1: 4680, y1: 225,   x2: 4980, y2: 390,   h: 32, style: 'wood' },
  // 凉州总坛北侧玄甲箭楼高台
  { id: 'plat_citadel_wall', x1: 6660, y1: 215,   x2: 6960, y2: 380,   h: 32, style: 'stone' },
];

export const SEAMLESS_STAIRS = [
  { x1: 1426, y1: 355,   x2: 1492, y2: 422,   dir: 'east' },   // 登赤沙断驿弓手高台
  { x1: -775, y1: 285,   x2: -712, y2: 365,   dir: 'west' },   // 登西风沙口沙崖台
  { x1: 710,  y1: -395,  x2: 830,  y2: -332,  dir: 'north' },  // 登北荒碑林石坛
  { x1: 1126, y1: -1385, x2: 1196, y2: -1305, dir: 'east' },   // 登霜骨绝壁高栈
  { x1: 2175, y1: -1295, x2: 2260, y2: -1175, dir: 'east' },   // 登绝壁剑冢雪台
  { x1: 1025, y1: 1090,  x2: 1095, y2: 1175,  dir: 'east' },   // 登干涸河床东岸
  { x1: 625,  y1: 2135,  x2: 695,  y2: 2215,  dir: 'east' },   // 登枯河暗渠石桥西阶
  { x1: 1265, y1: 2135,  x2: 1335, y2: 2215,  dir: 'west' },   // 登枯河暗渠石桥东阶
  { x1: 3388, y1: 280,   x2: 3456, y2: 365,   dir: 'east' },   // 登东关哨塔高台
  { x1: 4628, y1: 280,   x2: 4696, y2: 365,   dir: 'east' },   // 登焚粮荒营哨台
  { x1: 6604, y1: 275,   x2: 6672, y2: 360,   dir: 'east' },   // 登凉州总坛箭楼
];

/**
 * 断崖裂隙与护城深壑（chasms）：
 * - 无桥时步行踩入将坠崖折返，必须用 Space 墨影瞬移（或二段掠）凌空飞跃！
 * - 将非 Boss 敌兵击退入断崖可直接触发「坠崖绝杀」！
 * - 带 bridgeFact 的深壑在开启对应机关（悬索/水闸/吊桥）后永久铺桥畅通！
 */
export const SEAMLESS_CHASMS = [
  // 北荒残碑林西北断崖裂谷（自北崖缘切入，东岸古树可劈倒成桥或轻功掠跃参悟滞墨双闪！）
  { id: 'chasm_north_scar',  x1: 392,  y1: -748,  x2: 482,  y2: -455,  style: 'abyss', bridgeAtY: -610, taperTop: true, taperBottom: true },
  // 霜骨绝壁中段贯通大断崖（横斩整个雪崖，中央保留风化断桥木桩！）
  { id: 'chasm_cliff_mid',   x1: 995,  y1: -1680, x2: 1090, y2: -760,  style: 'frost', bridgeAtY: -1240 },
  // 霜骨绝壁通往剑冢的飞雪绝隙（贯通两岸雪崖，中央断桥通向剑冢！）
  { id: 'chasm_cliff_east',  x1: 1620, y1: -1680, x2: 1712, y2: -760,  style: 'frost', bridgeAtY: -1240 },
  // 绝壁剑冢南崖深渊（先胜沈孤鸿放悬索 dropped_cliff_zipline 后铺成悬索桥直通东关！）
  { id: 'chasm_tomb_zip',    x1: 2580, y1: -835,  x2: 2940, y2: -710,  style: 'frost', bridgeFact: 'dropped_cliff_zipline', bridgeLabel: '悬索桥' },
  // 干涸古河床东段裂谷（沿河床南缘贯通切开，中段断木栈桥通向踏墨二段掠残锋！）
  { id: 'chasm_river_scar',  x1: 1320, y1: 1205,  x2: 1412, y2: 1780,  style: 'abyss', bridgeAtY: 1356, taperTop: true },
  // 无灯水闸北侧蓄水深渠（先胜赤苇娘子启水闸 drained_canal_gate 后排水露出石桥直通东关！）
  { id: 'chasm_sluice_gate', x1: 2660, y1: 1715,  x2: 2980, y2: 1835,  style: 'water', bridgeFact: 'drained_canal_gate', bridgeLabel: '排水石桥' },
  // 铁闸关南侧护城深壕（先胜严拓放吊桥 dropped_east_drawbridge 后落桥直归赤沙断驿！）
  { id: 'chasm_iron_moat',   x1: 5460, y1: 885,   x2: 5800, y2: 1005,  style: 'abyss', bridgeFact: 'dropped_east_drawbridge', bridgeLabel: '玄铁吊桥' },
];

/** 真实冰面打滑区（低摩擦惯性滑行） */
export const SEAMLESS_ICE_ZONES = [
  { x1: 560,  y1: -1360, x2: 960,  y2: -1080 },
  { x1: 1140, y1: -1420, x2: 1580, y2: -1060 },
  { x1: 2020, y1: -1460, x2: 3020, y2: -980 },
];

/** 真实浅水区（涉水减速、水波声纹、踩水灭火） */
export const SEAMLESS_WATER_ZONES = [
  { x1: 825,  y1: 1122, x2: 1175, y2: 1242 },
  { x1: 220,  y1: 1940, x2: 1640, y2: 2095 },
  { x1: 380,  y1: 2255, x2: 1640, y2: 2425 },
  { x1: 1980, y1: 1920, x2: 3080, y2: 2430 },
];

/** 东线焦土连环黑火油沟（遇火星整段爆燃！） */
export const SEAMLESS_OIL_TRENCHES = [
  { id: 'trench_1',      x1: 4320, y1: 458, x2: 4660, y2: 534, ignited: false },
  { id: 'trench_2',      x1: 4780, y1: 442, x2: 5060, y2: 526, ignited: false },
  { id: 'trench_boss_n', x1: 5540, y1: 318, x2: 6040, y2: 374, ignited: false },
  { id: 'trench_boss_s', x1: 5540, y1: 642, x2: 6040, y2: 698, ignited: false },
];

/** 动态可滑行铁索道（靠近两端索桩按 E 或 G 挂索高速滑行，途中可随时按 J 天降坠星劈！） */
export const SEAMLESS_ZIPLINES = [];

/** 大漠流沙漩涡（轻装疾跑可踏过；引诱重甲盾卫/力士踩入将令其深陷卸防！） */
export const SEAMLESS_QUICKSANDS = [
  { id: 'qsand_west',  x: -655, y: 515, rx: 76, ry: 46 },
  { id: 'qsand_burnt', x: 4635, y: 525, rx: 82, ry: 48 },
];

/** 外延区域全部芦苇（全局世界坐标，与赤沙断驿主域无缝融为一体） */
export const SEAMLESS_OUTER_REEDS = [
  // 西风沙口 (-1,0)
  { x: -1080, y: 430 }, { x: -890, y: 615, tall: true }, { x: -620, y: 390, tall: true },
  { x: -420, y: 605, tall: true }, { x: -195, y: 415 }, { x: -135, y: 600 },
  { x: -960, y: 260 }, { x: -400, y: 245 }, { x: -740, y: 765 },
  // 北荒残碑林 (0,-1)
  { x: 310, y: -190 }, { x: 465, y: -140, tall: true }, { x: 560, y: -220, tall: true },
  { x: 960, y: -160, tall: true }, { x: 1120, y: -230 }, { x: 1290, y: -170 },
  { x: 240, y: -460 }, { x: 530, y: -490, tall: true }, { x: 985, y: -505, tall: true },
  { x: 1145, y: -580, tall: true }, { x: 1320, y: -440 }, { x: 745, y: -665 },
  // 霜骨绝壁 (0,-2)
  { x: 260, y: -1420 }, { x: 520, y: -1095, tall: true }, { x: 890, y: -1480 },
  { x: 1150, y: -1090, tall: true }, { x: 1480, y: -1465 },
  // 干涸古河床 (0,1)
  { x: 640, y: 1105, tall: true }, { x: 925, y: 1118, tall: true },
  { x: 520, y: 1260, tall: true }, { x: 635, y: 1315, tall: true },
  { x: 855, y: 1270, tall: true }, { x: 1020, y: 1295, tall: true },
  { x: 1210, y: 1280, tall: true }, { x: 465, y: 1475, tall: true },
  { x: 740, y: 1495, tall: true }, { x: 1120, y: 1480, tall: true },
  // 枯河暗渠 (0,2) & 无灯水闸 (1,2)
  { x: 540, y: 1990, tall: true }, { x: 690, y: 2015, tall: true },
  { x: 950, y: 1980, tall: true }, { x: 1180, y: 2010, tall: true },
  { x: 1430, y: 1995, tall: true }, { x: 620, y: 2345, tall: true },
  { x: 890, y: 2365, tall: true }, { x: 1210, y: 2340, tall: true },
  { x: 2120, y: 2005, tall: true }, { x: 2340, y: 1965, tall: true },
  { x: 2710, y: 1965, tall: true }, { x: 2920, y: 2010, tall: true },
  { x: 2130, y: 2360, tall: true }, { x: 2690, y: 2390, tall: true },
  // 东关古烽道 (1,0) & 焚粮荒营 (2,0)
  { x: 2750, y: 405 }, { x: 2925, y: 605, tall: true }, { x: 3100, y: 390, tall: true },
  { x: 3170, y: 740, tall: true }, { x: 3385, y: 730, tall: true },
  { x: 3560, y: 380, tall: true }, { x: 4260, y: 310 }, { x: 4410, y: 690, tall: true },
];

/** 外延区域与地形交互物件（全全局坐标，含可劈木栅、脆岩暗墙、残锋、故人、篝火与机关） */
export const SEAMLESS_OUTER_PROPS = [
  // --- 赤沙断驿新增交互地形：断涧搭桥古树、残积寒泉与寒髓冰石、路障 ---
  { type: 'wood_barricade', id: 'bar_hub_flank', x: 1706, y: 604, hp: 2, maxHp: 2 },

  // --- 西风沙口 (-1,0: x ∈ -1360..80) ---
  {
    type: 'lore_tablet', id: 'lore_west_caravan', x: -740, y: 446,
    factKey: 'read_west_caravan',
    promptLabel: 'E · 阅界碑残牍',
    title: '大朔西界碑 · 商旅残牍',
    lines: [
      '“出西风沙口东行三里，即见赤沙断驿西口篝火。近来官道断绝，惟余几名欠饷戍卒与废茶棚老马。”',
      '“捉钱客若为三百两官银而来，不妨先往驿北残碑林走一遭，再决定此刀该向谁落。”',
    ],
  },
  { type: 'cracked_rock', id: 'crock_west_secret', x: -1095, y: 452, hp: 2, maxHp: 2 },
  { type: 'blade_scar', id: 'scar_parry_ember', x: -1205, y: 452 },
  { type: 'beacon', id: 'beacon_west', x: -945, y: 278, lit: true, smokeT: 0, vistaRegionIds: ['-1,0', '0,0', '0,-1'] },
  { type: 'traveler_npc', id: 'traveler_aqi', role: 'raider', x: -910, y: 520, faceSign: 1 },
  { type: 'banner', id: 'flag_west_pass', x: -815, y: 412, height: 158, label: '朔' },
  { type: 'stele', id: 'wst_1', x: -970, y: 430, h: 122, tilt: -0.06 },
  { type: 'stele', id: 'wst_2', x: -290, y: 365, h: 96, tilt: 0.08 },
  { type: 'wine_jar', id: 'wine_w1', x: -535, y: 545, intact: true, hasGourd: true },
  { type: 'dead_tree', id: 'wtree_1', x: -1115, y: 315, h: 116, flip: 1 },
  { type: 'dead_tree', id: 'wtree_2', x: -490, y: 735, h: 102, flip: -1 },
  { type: 'desert_rock', id: 'wrock_1', x: -1140, y: 585, rx: 52, ry: 24, h: 36 },
  { type: 'desert_rock', id: 'wrock_2', x: -635, y: 245, rx: 48, ry: 22, h: 32 },

  // --- 北荒残碑林 (0,-1: y ∈ -760..120) ---
  { type: 'campfire', id: 'camp_north', restPointId: 'north_camp', x: 690, y: -315, lit: true, pulse: 0 },
  {
    type: 'lore_tablet', id: 'lore_north_stele', x: 760, y: -510,
    factKey: 'read_north_stele',
    promptLabel: 'E · 读残碑铭文',
    title: '北境流民碑 · 残铭',
    lines: [
      '“景元九年冬，北境大旱，流民三千叩关求活。镇抚司下令闭关清野，惟赤沙驿百户裴骁夜开偏门放粮。”',
      '石碑下半截被利刃劈裂，裂口旁残留着新近用血炭写就的四个字：粮尽人散，唯留孤关。',
    ],
  },
  { type: 'blade_scar', id: 'scar_echo_iaido', x: 255, y: -620 },
  { type: 'traveler_npc', id: 'traveler_xiaolin', role: 'archer', x: 830, y: -440, faceSign: -1 },
  { type: 'stele', id: 'nst_1', x: 520, y: -432, h: 112, tilt: -0.09 },
  { type: 'stele', id: 'nst_2', x: 1015, y: -442, h: 116, tilt: 0.08 },
  { type: 'stele', id: 'nst_3', x: 612, y: -624, h: 102, tilt: -0.05 },
  { type: 'stele', id: 'nst_4', x: 912, y: -618, h: 108, tilt: 0.07 },
  { type: 'stele', id: 'nst_5', x: 422, y: -258, h: 94, tilt: 0.10 },
  { type: 'stele', id: 'nst_6', x: 1098, y: -265, h: 96, tilt: -0.07 },
  { type: 'banner', id: 'flag_north', x: 865, y: -545, height: 150, label: '荒' },
  { type: 'wine_jar', id: 'wine_n1', x: 290, y: -530, intact: true, hasGourd: true },
  { type: 'oil_jar', id: 'oil_n1', x: 1030, y: -372, intact: true },
  { type: 'dead_tree', id: 'ntree_1', x: 240, y: -330, h: 112, flip: 1 },
  { type: 'dead_tree', id: 'ntree_2', x: 1295, y: -570, h: 106, flip: -1 },
  { type: 'dead_tree', id: 'btree_north_scar', x: 502, y: -560, h: 142, flip: -1, bridgeHint: true },

  // --- 霜骨绝壁 (0,-2: x ∈ 80..1760, y ∈ -1680..-760) ---
  { type: 'campfire', id: 'camp_cliff', restPointId: 'cliff_camp', x: 408, y: -1268, lit: true, pulse: 0 },
  {
    type: 'lore_tablet', id: 'lore_cliff_inscription', x: 640, y: -1445,
    factKey: 'read_cliff_inscription',
    promptLabel: 'E · 读霜崖剑铭',
    title: '断碑古宗 · 霜骨剑铭',
    lines: [
      '“朔风过崖，六息一狂。绝壁断隙唯轻功掠影可飞越；重石碑盾正面难破，蓄力崩山可一击裂碑。”',
      '碑角刻着极小的一行新字：三年前从沉沙谷救回的那名黑衣伤客，曾在此崖练刀百日，终究还是下山去了。',
    ],
  },
  { type: 'banner', id: 'flag_cliff_1', x: 515, y: -1370, height: 158, label: '霜' },
  { type: 'banner', id: 'flag_cliff_2', x: 1160, y: -1388, height: 162, label: '风' },
  { type: 'stele', id: 'fst_1', x: 760, y: -1388, h: 118, tilt: -0.08 },
  { type: 'stele', id: 'fst_2', x: 1120, y: -1128, h: 114, tilt: 0.06 },
  { type: 'stele', id: 'fst_3', x: 1465, y: -1138, h: 122, tilt: -0.05 },
  { type: 'pillar', id: 'fpil_1', x: 1295, y: -1174, hp: 2, maxHp: 2, shake: 0, collapseT: 0, collapseDir: 1 },
  { type: 'wine_jar', id: 'wine_f1', x: 510, y: -1195, intact: true, hasGourd: true },
  { type: 'dead_tree', id: 'ftree_1', x: 255, y: -1490, h: 114, flip: 1 },
  { type: 'dead_tree', id: 'btree_cliff_mid', x: 974, y: -1155, h: 144, flip: 1, bridgeHint: true },
  { type: 'beacon', id: 'beacon_cliff', x: 1455, y: -1385, lit: true, smokeT: 0, vistaRegionIds: ['0,-2', '1,-2', '0,-1'] },

  // --- 绝壁剑冢 (1,-2: x ∈ 1760..3260, y ∈ -1680..-760) ---
  { type: 'zipline_post', id: 'zipline_south_post', x: 2760, y: -888, opened: false },
  { type: 'banner', id: 'flag_tomb_1', x: 2140, y: -1445, height: 168, label: '剑' },
  { type: 'banner', id: 'flag_tomb_2', x: 2885, y: -1445, height: 168, label: '冢' },
  { type: 'stele', id: 'tst_1', x: 2280, y: -1492, h: 126, tilt: -0.10 },
  { type: 'stele', id: 'tst_2', x: 2600, y: -1528, h: 138, tilt: 0.02 },
  { type: 'stele', id: 'tst_3', x: 2920, y: -1492, h: 126, tilt: 0.09 },
  { type: 'pillar', id: 'tpil_1', x: 2420, y: -1355, hp: 2, maxHp: 2, shake: 0, collapseT: 0, collapseDir: 1 },
  { type: 'pillar', id: 'tpil_2', x: 2840, y: -1145, hp: 2, maxHp: 2, shake: 0, collapseT: 0, collapseDir: -1 },
  { type: 'wine_jar', id: 'wine_t1', x: 1995, y: -1255, intact: true, hasGourd: true },

  // --- 干涸古河床 (0,1: x ∈ 80..1680, y ∈ 960..1780) ---
  {
    type: 'lore_tablet', id: 'lore_river_letter', x: 560, y: 1200,
    factKey: 'read_river_letter',
    promptLabel: 'E · 拾河床遗笺',
    title: '干涸河床 · 商队暗记',
    lines: [
      '“大路过赤沙断驿须过三道岗哨；若绕南面古河床向东，经干枯苇谷可直插东关烽道南麓，避开正面箭雨。”',
      '“东岸裂谷对面留着一处昔年步法残锋，须以轻功掠影跃过深隙。”',
    ],
  },
  { type: 'wood_barricade', id: 'bar_river_east', x: 1655, y: 1185, hp: 2, maxHp: 2 },
  { type: 'blade_scar', id: 'scar_double_blink', x: 1515, y: 1356 },
  { type: 'traveler_npc', id: 'traveler_laochen', role: 'spearman', x: 642, y: 1332, faceSign: 1 },
  { type: 'cover_wall', id: 'rwall_1', x1: 690, x2: 880, y: 1405, h: 40 },
  { type: 'cover_wall', id: 'rwall_2', x1: 1060, x2: 1240, y: 1395, h: 42 },
  { type: 'pillar', id: 'rpil_1', x: 955, y: 1308, hp: 2, maxHp: 2, shake: 0, collapseT: 0, collapseDir: 1 },
  { type: 'oil_jar', id: 'oil_s1', x: 1140, y: 1322, intact: true },
  { type: 'lantern', id: 'lan_s1', x: 1140, y: 1312, anchorY: 1132, state: 'hanging', curY: 1196, vy: 0, swing: 0.2, swingV: 0 },
  { type: 'wine_jar', id: 'wine_s1', x: 650, y: 1455, intact: true, hasGourd: true },
  { type: 'stele', id: 'rst_1', x: 390, y: 1130, h: 86, tilt: -0.11 },
  { type: 'dead_tree', id: 'rtree_1', x: 260, y: 1180, h: 108, flip: 1 },
  { type: 'dead_tree', id: 'btree_river_scar', x: 1300, y: 1465, h: 142, flip: 1, bridgeHint: true },

  // --- 枯河暗渠 (0,2: x ∈ 80..1760, y ∈ 1780..2560) ---
  { type: 'campfire', id: 'camp_canal', restPointId: 'canal_camp', x: 398, y: 2132, lit: true, pulse: 0 },
  { type: 'canal_brazier', id: 'brz_c1', x: 660, y: 2165, lit: true, pulse: 0 },
  { type: 'canal_brazier', id: 'brz_c2', x: 1040, y: 2165, lit: false, pulse: 0 },
  { type: 'canal_brazier', id: 'brz_c3', x: 1410, y: 2165, lit: true, pulse: 0 },
  {
    type: 'lore_tablet', id: 'lore_canal_ledger', x: 850, y: 1902,
    factKey: 'read_canal_ledger',
    promptLabel: 'E · 翻阅暗渠湿账',
    title: '无灯地下集 · 湿透密账',
    lines: [
      '“景元九年冬活下来的流民躲进枯河暗渠，借暗水与苇影避过玄墨卫追杀，立下无灯之约：凡持火把闯渠者，以钩锁拖入光中审问。”',
      '“水闸东侧由赤苇娘子独守——若她割焰熄灯遁入水雾，唯重燃暗渠油灯或迎锋弹反方可破其伏影。”',
    ],
  },
  { type: 'cover_wall', id: 'cwall_1', x1: 580, x2: 780, y: 2052, h: 42 },
  { type: 'cover_wall', id: 'cwall_3', x1: 1320, x2: 1510, y: 2052, h: 42 },
  { type: 'pillar', id: 'cpil_1', x: 865, y: 2292, hp: 2, maxHp: 2, shake: 0, collapseT: 0, collapseDir: 1 },
  { type: 'pillar', id: 'cpil_2', x: 1245, y: 2292, hp: 2, maxHp: 2, shake: 0, collapseT: 0, collapseDir: -1 },
  { type: 'oil_jar', id: 'oil_c1', x: 1110, y: 2286, intact: true },
  { type: 'wine_jar', id: 'wine_c1', x: 520, y: 2230, intact: true, hasGourd: true },

  // --- 无灯水闸 (1,2: x ∈ 1760..3260, y ∈ 1780..2560) ---
  { type: 'canal_brazier', id: 'brz_b1', x: 2220, y: 2055, lit: true, pulse: 0 },
  { type: 'canal_brazier', id: 'brz_b2', x: 2820, y: 2055, lit: true, pulse: 0 },
  { type: 'canal_brazier', id: 'brz_b3', x: 2220, y: 2305, lit: true, pulse: 0 },
  { type: 'canal_brazier', id: 'brz_b4', x: 2820, y: 2305, lit: false, pulse: 0 },
  { type: 'sluice_wheel', id: 'sluice_north_wheel', x: 2820, y: 1910, opened: false },
  { type: 'pillar', id: 'bpil_1', x: 2325, y: 2180, hp: 2, maxHp: 2, shake: 0, collapseT: 0, collapseDir: 1 },
  { type: 'pillar', id: 'bpil_2', x: 2715, y: 2180, hp: 2, maxHp: 2, shake: 0, collapseT: 0, collapseDir: -1 },
  { type: 'oil_jar', id: 'oil_b1', x: 2520, y: 2325, intact: true },
  { type: 'wine_jar', id: 'wine_b1', x: 1990, y: 2180, intact: true, hasGourd: true },

  // --- 东关古烽道 (1,0: x ∈ 2520..3960, y ∈ 120..960) ---
  { type: 'campfire', id: 'camp_east', restPointId: 'east_camp', x: 2850, y: 468, lit: true, pulse: 0 },
  {
    type: 'lore_tablet', id: 'lore_east_order', x: 3735, y: 448,
    factKey: 'read_east_order',
    promptLabel: 'E · 读关隘残碑',
    title: '镇抚司调令 · 残碑',
    lines: [
      '“奉镇抚司钧谕：赤沙断驿既有逆卒私纵流民，即刻停发冬饷，命东关戍卫封锁古道，勿使一人东入凉州。”',
      '“官道已绝，唯南麓干涸古河床尚可通往断驿外围。”',
    ],
  },
  { type: 'cracked_rock', id: 'crock_east_pass', x: 3710, y: 570, hp: 2, maxHp: 2 },
  {
    type: 'lore_tablet', id: 'lore_east_pass_box', x: 3825, y: 570,
    factKey: 'obtained_liangzhou_pass',
    promptLabel: 'E · 查封存路引匣',
    title: '凉州路引匣 · 扣押官印',
    lines: [
      '木匣封条印着镇抚司玄墨暗纹，里头整整齐齐码着七张本该发给赤沙驿戍卒的凉州归乡路引。',
      '最上面一张写着：凉州老陈。你已将路引匣收入怀中。',
    ],
  },
  { type: 'blade_scar', id: 'scar_iron_breaker', x: 3860, y: 268 },
  { type: 'beacon', id: 'beacon_east', x: 3665, y: 285, lit: true, smokeT: 0, vistaRegionIds: ['1,0', '2,0', '3,0', '4,0'] },
  { type: 'banner', id: 'flag_east_pass', x: 2965, y: 412, height: 162, label: '关' },
  { type: 'cover_wall', id: 'ewall_1', x1: 3140, x2: 3330, y: 585, h: 42 },
  { type: 'pillar', id: 'epil_1', x: 3320, y: 426, hp: 2, maxHp: 2, shake: 0, collapseT: 0, collapseDir: 1 },
  { type: 'pillar', id: 'epil_2', x: 3580, y: 572, hp: 2, maxHp: 2, shake: 0, collapseT: 0, collapseDir: -1 },
  { type: 'oil_jar', id: 'oil_e1', x: 3430, y: 505, intact: true },
  { type: 'lantern', id: 'lan_e1', x: 3430, y: 495, anchorY: 315, state: 'hanging', curY: 378, vy: 0, swing: -0.2, swingV: 0 },
  { type: 'wine_jar', id: 'wine_e1', x: 3055, y: 545, intact: true, hasGourd: true },

  // --- 焚粮荒营 (2,0: x ∈ 3960..5160, y ∈ 120..960) ---
  { type: 'campfire', id: 'camp_burnt', restPointId: 'burnt_camp', x: 4160, y: 486, lit: true, pulse: 0 },
  {
    type: 'lore_tablet', id: 'lore_red_sand_sacks', x: 4680, y: 690,
    factKey: 'found_red_sand_sacks',
    promptLabel: 'E · 割开焦黑粮袋',
    title: '焚毁粮仓 · 赤沙假袋',
    lines: [
      '刀尖划破焦黑官粮麻袋，倾泻而出的竟不是粟米，而是沉甸甸的赤红沙砾——整座粮营三十万石赈粮早在启运前就被掉包！',
      '账册残页上盖着镇抚司玄墨私印：真粮早已变卖入私库，这把火只为毁尸灭迹。',
    ],
  },
  { type: 'wood_barricade', id: 'bar_burnt_gate', x: 5110, y: 505, hp: 2, maxHp: 2 },
  { type: 'banner', id: 'flag_burnt_1', x: 4280, y: 390, height: 158, label: '焚' },
  { type: 'cover_wall', id: 'bwall_1', x1: 4380, x2: 4550, y: 382, h: 42 },
  { type: 'cover_wall', id: 'bwall_2', x1: 4720, x2: 4910, y: 612, h: 42 },
  { type: 'pillar', id: 'bpil_c1', x: 4560, y: 580, hp: 2, maxHp: 2, shake: 0, collapseT: 0, collapseDir: 1 },
  { type: 'oil_jar', id: 'oil_ec1', x: 4440, y: 495, intact: true },
  { type: 'oil_jar', id: 'oil_ec2', x: 4895, y: 486, intact: true },
  { type: 'wine_jar', id: 'wine_ec1', x: 4265, y: 565, intact: true, hasGourd: true },

  // --- 铁闸关 (3,0: x ∈ 5160..6340, y ∈ 120..960) ---
  { type: 'drawbridge_lever', id: 'east_drawbridge_lever', x: 5630, y: 808, opened: false },
  {
    type: 'lore_tablet', id: 'lore_liangzhou_gate_seal', x: 6225, y: 505,
    promptLabel: 'E · 读总坛门阙血书',
    title: '铁闸东门 · 凉州镇抚总坛前阙',
    lines: [
      '穿过此道玄铁门阙，即是玄墨大都督谢无咎坐镇的「凉州镇抚总坛」。',
      '门柱刀痕斑驳：若不探索四方亦可单刀直闯总坛死战；若先启水闸淹其火药库、寻路引聚断驿故人，决战之势将大不相同。',
    ],
  },
  { type: 'gate', id: 'iron_east_gate', x: 6145, y: 425 },
  { type: 'pillar', id: 'ypil_1', x: 5450, y: 432, hp: 2, maxHp: 2, shake: 0, collapseT: 0, collapseDir: 1 },
  { type: 'pillar', id: 'ypil_2', x: 5865, y: 586, hp: 2, maxHp: 2, shake: 0, collapseT: 0, collapseDir: -1 },
  { type: 'oil_jar', id: 'oil_y1', x: 5650, y: 356, intact: true },
  { type: 'oil_jar', id: 'oil_y2', x: 5650, y: 664, intact: true },
  { type: 'wine_jar', id: 'wine_y1', x: 5255, y: 505, intact: true, hasGourd: true },

  // --- 第 12 域：凉州镇抚总坛 (4,0: x ∈ 6340..7680, y ∈ 120..960) ---
  { type: 'campfire', id: 'camp_citadel', restPointId: 'citadel_camp', x: 6425, y: 482, lit: true, pulse: 0 },
  { type: 'banner', id: 'flag_citadel_1', x: 6580, y: 395, height: 172, label: '玄' },
  { type: 'banner', id: 'flag_citadel_2', x: 7020, y: 385, height: 178, label: '墨' },
  { type: 'pillar', id: 'zpil_1', x: 6960, y: 425, hp: 2, maxHp: 2, shake: 0, collapseT: 0, collapseDir: 1 },
  { type: 'pillar', id: 'zpil_2', x: 7340, y: 590, hp: 2, maxHp: 2, shake: 0, collapseT: 0, collapseDir: -1 },
  { type: 'oil_jar', id: 'oil_z1', x: 7080, y: 362, intact: true },
  { type: 'oil_jar', id: 'oil_z2', x: 7080, y: 658, intact: true },
  { type: 'wine_jar', id: 'wine_z1', x: 6520, y: 568, intact: true, hasGourd: true },
];

/** 全无缝世界外延敌兵配置（含初始高低台站位 elevation！） */
export const SEAMLESS_OUTER_ENEMIES = [
  // 西风沙口（劫道沙匪）
  {
    key: 'raider_w1', archetype: 'raider', faction: 'west', x: -420, y: 495, elevation: 0,
    name: '沙口游匪 · 秃鹫', shortName: '秃鹫',
    story: {
      suspiciousLines: ['嘿，西口摸进个带刀的肥羊？', '谁躲在沙坡那头？出来！'],
      relaxLines: ['风卷沙子罢了，商队早绝迹了。'],
    },
  },
  // 北荒残碑林（玄墨暗哨，持密捕令推动“悬赏灭口”主线真相！）
  {
    key: 'raider_n1', archetype: 'raider', faction: 'north', x: 960, y: -365, elevation: 0,
    name: '玄墨暗哨 · 独眼七', shortName: '独眼七',
    story: {
      suspiciousLines: ['别动！谁让你靠近流民碑的？', '上面交代过，盯死北碑林，活口一个不留！'],
      relaxLines: ['……许是野狼，这鬼碑林阴森得很。'],
    },
    dropClue: {
      id: 'clue_north_ambush',
      factKey: 'intel_north_ambush',
      toastText: '截获「玄墨密捕令」· 已握真相铁证（裴骁战可折印留命！）',
      title: '玄墨密捕令 · 独眼七怀中密函',
      lines: [
        '“借西关悬赏之名，诱杀流亡捉钱客与裴骁残部。凡探查北荒流民碑者，无论官民，就地格杀。”',
        '【剧情推进】：已证实三百两悬赏实为谢无咎的借刀杀人局——回演武坪战裴骁时，可将其打至残血按 E 折印留命！',
      ],
    },
  },
  {
    key: 'archer_n1', archetype: 'archer', faction: 'north', x: 1150, y: -470, elevation: 0,
    name: '玄墨斥候 · 灰隼', shortName: '灰隼',
    story: {
      suspiciousLines: ['有人摸进碑林了！独眼七，拦住他！', '站在碑后那个，别想看碑文！'],
      relaxLines: ['风刮得碑灰直掉，看走眼了。'],
    },
  },
  // 霜骨绝壁 & 绝壁剑冢（断碑宗守山弟子，听命于沈孤鸿；沈孤鸿折服后全员停手！）
  {
    key: 'monolith_f1', archetype: 'monolith', faction: 'cliff', x: 860, y: -1240, elevation: 0,
    name: '断碑宗 · 负碑力士', shortName: '铁碑',
    story: {
      suspiciousLines: ['止步！剑冢乃断碑宗禁地，外人不得惊扰沈剑师！', '来者这路刀风……莫非是玄墨卫派来寻仇的？'],
      relaxLines: ['风雪太急，守紧碑阵。'],
    },
    dropClue: {
      id: 'clue_cliff_oath',
      factKey: 'intel_cliff_oath',
      toastText: '得「断碑宗守山令」· 已明沈孤鸿雪崖旧誓',
      title: '断碑宗守山令 · 沉沙旧誓',
      lines: [
        '“三年前沈剑师自沉沙谷背回一名濒死横刀客，在此雪崖养伤百日。玄墨卫近日频繁叩山，众弟子死守裂谷，绝不放鹰犬过崖！”',
        '【线索推进】：原来守崖众人把你错认成了玄墨鹰犬。越过东侧裂谷直面沈孤鸿，一试当年旧锋即可解开误会并放下通往东关的悬索。',
      ],
    },
  },
  {
    key: 'archer_f1', archetype: 'archer', faction: 'cliff', x: 1350, y: -1350, elevation: 1,
    name: '雪崖劲弓 · 寒羽', shortName: '寒羽',
    story: {
      suspiciousLines: ['何人强闯霜骨绝壁？！休怪箭下无情！', '朔风起时我箭借风势，退下崖去！'],
      relaxLines: ['雪雾散了些……守好高台。'],
    },
  },
  {
    key: 'monolith_f2', archetype: 'monolith', faction: 'cliff', x: 1480, y: -1160, elevation: 0,
    name: '断碑宗 · 镇崖力士', shortName: '石岳',
    story: {
      suspiciousLines: ['想见沈剑师？先接住这面断碑再说！', '刀意倒有几分眼熟……可宗门有令，不验真锋不放行！'],
      relaxLines: ['剑冢风寒，纹丝不动。'],
    },
  },
  {
    key: 'boss_shen', archetype: 'shen', faction: 'cliff', x: 2660, y: -1240, elevation: 1, aggroX: 2100, isBoss: true,
    name: '断碑旧剑师 · 沈孤鸿', shortName: '沈孤鸿',
  },
  // 干涸古河床（暗渠外哨）
  {
    key: 'raider_s1', archetype: 'raider', faction: 'canal', x: 890, y: 1345, elevation: 0,
    name: '苇谷暗哨 · 断水', shortName: '断水',
    story: {
      suspiciousLines: ['南边暗渠藏着百姓，官府鹰犬休想再进半步！', '苇丛里谁在踩水？亮明来意！'],
      relaxLines: ['兴许是下河找水的流民。'],
    },
  },
  {
    key: 'spearman_s1', archetype: 'spearman', faction: 'canal', x: 1245, y: 1120, elevation: 1,
    name: '断桥枪哨 · 铁芦', shortName: '铁芦',
    story: {
      suspiciousLines: ['高坡上是通东关的捷径，赤苇娘子下令封道！', '站住！拿横刀的，你是镇抚司的人？'],
      relaxLines: ['……干河风紧，莫走神。'],
    },
  },
  // 枯河暗渠 & 无灯水闸（赤苇娘子流民护卫队，赤苇折服后全员停手！）
  {
    key: 'hookman_c1', archetype: 'hookman', faction: 'canal', x: 840, y: 2170, elevation: 1,
    name: '提灯钩客 · 阴钩', shortName: '阴钩',
    story: {
      suspiciousLines: ['水里有脚步声！拿灯照过去，别放玄墨探子进水闸！', '暗渠不迎带刀客，滚回地面去！'],
      relaxLines: ['暗渠滴水罢了，灯火莫灭。'],
    },
  },
  {
    key: 'raider_c1', archetype: 'raider', faction: 'canal', x: 1155, y: 2020, elevation: 0,
    name: '暗渠水鬼 · 游鳞', shortName: '游鳞',
    story: {
      suspiciousLines: ['有人涉水摸进来了！快护住后面的流民窝棚！', '别靠近水闸，找死！'],
      relaxLines: ['黑漆漆的，怕是渠鼠。'],
    },
  },
  {
    key: 'hookman_c2', archetype: 'hookman', faction: 'canal', x: 1455, y: 2185, elevation: 0,
    name: '提灯钩客 · 铁灯', shortName: '铁灯',
    story: {
      suspiciousLines: ['再往前就是赤苇娘子的无灯水闸，休想坏了咱们的活路！', '举灯！盯死这个黑斗笠！'],
      relaxLines: ['水闸没动静……今晚太平。'],
    },
    dropClue: {
      id: 'clue_canal_valve',
      factKey: 'intel_canal_valve',
      toastText: '得「暗渠水闸秘图」· 知晓放水可淹总坛火药库！',
      title: '暗渠水闸秘图 · 倒灌总坛之策',
      lines: [
        '“水闸一开，蓄水不仅退去露出一道直通东关的干石桥，暗渠洪流更将顺废涵洞倒灌凉州镇抚总坛，尽数浸湿谢无咎的地下黑火药库！”',
        '【战略推进】：东进无灯水闸折服赤苇娘子后旋开北侧水闸，终局决战谢无咎时将彻底废掉其黑火雷齐射！',
      ],
    },
  },
  {
    key: 'boss_chiwei', archetype: 'chiwei', faction: 'canal', x: 2640, y: 2180, elevation: 0, aggroX: 2120, isBoss: true,
    name: '暗渠影主 · 赤苇娘子', shortName: '赤苇娘子',
  },
  // 东关古烽道（镇抚司东关封路哨）
  {
    key: 'spearman_e1', archetype: 'spearman', faction: 'east', x: 3365, y: 508, elevation: 0,
    name: '东关枪卫 · 秦铁', shortName: '秦铁',
    story: {
      suspiciousLines: ['总坛死令：东关只许进不许出，捉钱客立刻缴械！', '严将军就在铁闸关后，你闯不过去的！'],
      relaxLines: ['这批路引封了三年，上头到底在怕什么……'],
    },
  },
  {
    key: 'archer_e1', archetype: 'archer', faction: 'east', x: 3590, y: 310, elevation: 1,
    name: '烽台劲弩 · 沈羽', shortName: '沈羽',
    story: {
      suspiciousLines: ['关道有人硬闯！秦铁，顶住正面，我从高台压制！', '休想靠近东边那堆脆岩！'],
      relaxLines: ['高台风大，盯紧官道就行。'],
    },
  },
  // 焚粮荒营 & 铁闸关（严拓东营兵马，焚毁假粮现场！严拓倒下后残部全员收兵！）
  {
    key: 'shield_e1', archetype: 'shieldman', faction: 'east', x: 4470, y: 502, elevation: 0,
    name: '玄铁盾卫 · 镇营盾卒', shortName: '盾卒',
    story: {
      suspiciousLines: ['列盾！绝不能让外人看见焚粮营里的麻袋！', '大都督有令，靠近火油沟者杀无赦！'],
      relaxLines: ['满营烧的都是红沙……这差事干得心里发毛。'],
    },
  },
  {
    key: 'bomber_e1', archetype: 'bomber', faction: 'east', x: 4825, y: 312, elevation: 1,
    name: '火雷掷手 · 焦火手', shortName: '焦火手',
    story: {
      suspiciousLines: ['高台点火！把火油沟连着这刺客一块烧成灰！', '嘿，尝尝镇抚司黑火雷！'],
      relaxLines: ['火药潮了一半，省着点丢。'],
    },
  },
  {
    key: 'shield_e2', archetype: 'shieldman', faction: 'east', x: 4860, y: 518, elevation: 0,
    name: '玄铁盾卫 · 铁壁卒', shortName: '铁壁卒',
    story: {
      suspiciousLines: ['盾阵合拢！护住铁闸关门户！', '别让他把火雷抽回来炸碎盾牌！'],
      relaxLines: ['严将军脾气越来越躁了，守好岗吧。'],
    },
  },
  {
    key: 'bomber_e2', archetype: 'bomber', faction: 'east', x: 5015, y: 472, elevation: 0,
    name: '火雷掷手 · 裂雷手', shortName: '裂雷手',
    story: {
      suspiciousLines: ['快把验粮簿烧干净！有人杀进后营了！', '挡住他，别让他翻出假粮铁证！'],
      relaxLines: ['赶紧把这最后几车红沙点着交差……'],
    },
    dropClue: {
      id: 'clue_east_red_sand',
      factKey: 'found_red_sand_sacks',
      toastText: '夺得「东营赤沙验粮簿」· 假粮铁证确凿（真结局关键！）',
      title: '东营赤沙验粮簿 · 谢无咎贪墨铁证',
      lines: [
        '“景元九年冬赈粮三十万石，实入玄墨私库；拨付西关之粮袋尽数掺满赤沙，命东营纵火毁证、严拓守闸灭口。”',
        '【主线铁证已获】：真粮去向水落石出！破铁闸关东入凉州总坛，足以在谢无咎面前揭穿沉沙血案真相！',
      ],
    },
  },
  {
    key: 'boss_yantuo', archetype: 'yantuo', faction: 'east', x: 5790, y: 510, elevation: 0, aggroX: 5280, isBoss: true,
    name: '镇关铁壁 · 严拓', shortName: '严拓',
  },
  // 凉州镇抚总坛（玄墨亲卫与终局 Boss 谢无咎）
  {
    key: 'shield_z1', archetype: 'shieldman', faction: 'citadel', x: 6765, y: 512, elevation: 0,
    name: '玄墨亲卫 · 镇坛铁甲', shortName: '镇坛铁甲',
    story: {
      suspiciousLines: ['竟真有人从赤沙断驿一路杀到了凉州总坛？！', '护驾！绝不可让这沉沙余孽踏上正殿！'],
      relaxLines: ['今夜血月当空，大都督正在殿内候客。'],
    },
  },
  {
    key: 'archer_z1', archetype: 'archer', faction: 'citadel', x: 6810, y: 292, elevation: 1,
    name: '总坛城楼 · 玄墨劲弩', shortName: '玄墨劲弩',
    story: {
      suspiciousLines: ['放箭！把这刺客钉死在总坛阶下！', '城外好像也有人影……先解决阶下这个！'],
      relaxLines: ['守死总坛前阶，谁来射谁。'],
    },
  },
  {
    key: 'boss_xiewujiu', archetype: 'xiewujiu', faction: 'citadel', x: 7240, y: 510, elevation: 0, aggroX: 6880, isBoss: true,
    name: '玄墨大都督 · 谢无咎', shortName: '谢无咎',
  },
];

/** 快捷调试传送坐标（保留供右侧调试台一键跳转体验各区地形与 Boss） */
export const REGION_WARP_SPOTS = {
  '0,0':  { x: 318,   y: 506,   elevation: 0 },
  '-1,0': { x: -640,  y: 500,   elevation: 0 },
  '0,-1': { x: 642,   y: -265,  elevation: 0 },
  '0,-2': { x: 365,   y: -1245, elevation: 0 },
  '1,-2': { x: 1960,  y: -1240, elevation: 0 },
  '0,1':  { x: 690,   y: 1180,  elevation: 0 },
  '0,2':  { x: 355,   y: 2150,  elevation: 0 },
  '1,2':  { x: 1960,  y: 2180,  elevation: 0 },
  '1,0':  { x: 2800,  y: 512,   elevation: 0 },
  '2,0':  { x: 4120,  y: 512,   elevation: 0 },
  '3,0':  { x: 5250,  y: 510,   elevation: 0 },
  '4,0':  { x: 6455,  y: 510,   elevation: 0 },
};

export function getRegionDef(regionId) {
  return REGION_GRID[regionId] || REGION_GRID[DEFAULT_REGION_ID];
}

export function listRegionDefs() {
  return Object.values(REGION_GRID);
}

/** 根据任意连续世界坐标 (x, y) 解析其所属地理分区 */
export function resolveRegionAtPoint(x, y) {
  for (const def of Object.values(REGION_GRID)) {
    const b = def.bounds;
    if (x >= b.x1 && x <= b.x2 && y >= b.y1 && y <= b.y2) return def;
  }
  // 若位于连通走廊，吸附至最近分区
  let best = REGION_GRID[DEFAULT_REGION_ID];
  let bestD = Infinity;
  for (const def of Object.values(REGION_GRID)) {
    const b = def.bounds;
    const cx = clamp(x, b.x1, b.x2);
    const cy = clamp(y, b.y1, b.y2);
    const d = Math.hypot(x - cx, y - cy);
    if (d < bestD) { bestD = d; best = def; }
  }
  return best;
}

function biomeStyleForPoint(x, y) {
  if (y < -740) return 'frost';
  if (y > 1740) return 'canal';
  if (x > 3940 && y >= 100 && y <= 1040) return 'burnt';
  return 'sand';
}

/**
 * 由 WALKABLE_SECTORS 精确推导全境 100% 匹配碰撞线的外缘山崖边界线段与外围不可通行山体块
 * 确保玩家触碰到的每一寸边界都有真实水墨岩崖/雪壁/暗渠石墙，彻底根除空气墙！
 */
function buildWorldBoundaryGeometry(pad = 16) {
  const rects = WALKABLE_SECTORS.map((s) => ({
    x1: s.x1 + pad,
    x2: s.x2 - pad,
    y1: s.y1 + pad,
    y2: s.y2 - pad,
  }));
  const PAD_OUT = 1100;
  const xSet = new Set([SEAMLESS_WORLD_BOUNDS.x1 - PAD_OUT, SEAMLESS_WORLD_BOUNDS.x2 + PAD_OUT, 3940]);
  const ySet = new Set([SEAMLESS_WORLD_BOUNDS.y1 - PAD_OUT, SEAMLESS_WORLD_BOUNDS.y2 + PAD_OUT, -740, 1740]);
  for (const r of rects) {
    xSet.add(r.x1); xSet.add(r.x2);
    ySet.add(r.y1); ySet.add(r.y2);
  }
  const xs = Array.from(xSet).sort((a, b) => a - b);
  const ys = Array.from(ySet).sort((a, b) => a - b);
  const W = xs.length - 1;
  const H = ys.length - 1;

  const isWalk = (cx, cy) => rects.some((r) => cx >= r.x1 && cx <= r.x2 && cy >= r.y1 && cy <= r.y2);
  const grid = Array.from({ length: W }, (_, i) =>
    Array.from({ length: H }, (_, j) => isWalk((xs[i] + xs[i + 1]) * 0.5, (ys[j] + ys[j + 1]) * 0.5)),
  );

  // 1. 合并外围不可通行山体/岩块矩形（按行合并，且不跨地貌风格）
  const outerMasses = [];
  for (let j = 0; j < H; j++) {
    let runStart = -1;
    let runStyle = null;
    for (let i = 0; i <= W; i++) {
      const unwalkable = i < W && !grid[i][j];
      const st = unwalkable ? biomeStyleForPoint((xs[i] + xs[i + 1]) * 0.5, (ys[j] + ys[j + 1]) * 0.5) : null;
      if (unwalkable && runStart === -1) {
        runStart = i;
        runStyle = st;
      } else if (unwalkable && st !== runStyle) {
        outerMasses.push({ x1: xs[runStart], y1: ys[j], x2: xs[i], y2: ys[j + 1], style: runStyle });
        runStart = i;
        runStyle = st;
      } else if (!unwalkable && runStart !== -1) {
        outerMasses.push({ x1: xs[runStart], y1: ys[j], x2: xs[i], y2: ys[j + 1], style: runStyle });
        runStart = -1;
        runStyle = null;
      }
    }
  }

  // 2. 提取并合并全部可通行区与不可通行区之间的外缘边界线段
  const rawEdges = [];
  for (let i = 0; i < W; i++) {
    for (let j = 0; j < H; j++) {
      if (!grid[i][j]) continue;
      const mx = (xs[i] + xs[i + 1]) * 0.5;
      const my = (ys[j] + ys[j + 1]) * 0.5;
      const st = biomeStyleForPoint(mx, my);
      if (i === 0 || !grid[i - 1][j]) rawEdges.push({ side: 'west',  x1: xs[i],     y1: ys[j],     x2: xs[i],     y2: ys[j + 1], style: st });
      if (i === W - 1 || !grid[i + 1][j]) rawEdges.push({ side: 'east', x1: xs[i + 1], y1: ys[j],     x2: xs[i + 1], y2: ys[j + 1], style: st });
      if (j === 0 || !grid[i][j - 1]) rawEdges.push({ side: 'north', x1: xs[i],     y1: ys[j],     x2: xs[i + 1], y2: ys[j],     style: st });
      if (j === H - 1 || !grid[i][j + 1]) rawEdges.push({ side: 'south', x1: xs[i], y1: ys[j + 1], x2: xs[i + 1], y2: ys[j + 1], style: st });
    }
  }

  const edges = [];
  for (const side of ['north', 'south', 'west', 'east']) {
    const horiz = side === 'north' || side === 'south';
    const groups = new Map();
    for (const e of rawEdges) {
      if (e.side !== side) continue;
      const key = `${horiz ? e.y1 : e.x1}|${e.style}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(e);
    }
    for (const segs of groups.values()) {
      segs.sort((a, b) => (horiz ? a.x1 - b.x1 : a.y1 - b.y1));
      let cur = { ...segs[0] };
      for (let k = 1; k < segs.length; k++) {
        const s = segs[k];
        if (horiz ? s.x1 <= cur.x2 + 0.5 : s.y1 <= cur.y2 + 0.5) {
          if (horiz) cur.x2 = Math.max(cur.x2, s.x2);
          else cur.y2 = Math.max(cur.y2, s.y2);
        } else {
          edges.push(cur);
          cur = { ...s };
        }
      }
      edges.push(cur);
    }
  }
  // 3. 提取所有横纵山崖交汇拐角点，用于在渲染层叠绘自然水墨转角岩峰与谷岚，彻底消除直角拼缝
  const cornerMap = new Map();
  for (const e of edges) {
    for (const [cx, cy] of [[e.x1, e.y1], [e.x2, e.y2]]) {
      const k = `${Math.round(cx)},${Math.round(cy)}`;
      if (!cornerMap.has(k)) {
        cornerMap.set(k, { x: cx, y: cy, style: e.style, sides: new Set() });
      }
      cornerMap.get(k).sides.add(e.side);
    }
  }
  const corners = [];
  for (const c of cornerMap.values()) {
    const hasH = c.sides.has('north') || c.sides.has('south');
    const hasV = c.sides.has('west') || c.sides.has('east');
    if (hasH && hasV) {
      corners.push({
        x: c.x,
        y: c.y,
        style: c.style,
        hasNorth: c.sides.has('north'),
        hasSouth: c.sides.has('south'),
        hasWest: c.sides.has('west'),
        hasEast: c.sides.has('east'),
      });
    }
  }
  return { outerMasses, edges, corners };
}

const _WORLD_BOUNDARY_GEO = buildWorldBoundaryGeometry(16);
export const WORLD_OUTER_MASSES = _WORLD_BOUNDARY_GEO.outerMasses;
export const WORLD_BOUNDARY_EDGES = _WORLD_BOUNDARY_GEO.edges;
export const WORLD_BOUNDARY_CORNERS = _WORLD_BOUNDARY_GEO.corners;

/** 将角色坐标平滑约束在无缝可通行地形包络（WALKABLE_SECTORS）内，绝不穿进虚空也绝不卡拐角 */
export function clampToWalkableSectors(x, y, pad = 16) {
  for (const s of WALKABLE_SECTORS) {
    if (x >= s.x1 + pad && x <= s.x2 - pad && y >= s.y1 + pad && y <= s.y2 - pad) {
      return { x, y, clamped: false };
    }
  }
  let bestX = x, bestY = y, bestDistSq = Infinity;
  for (const s of WALKABLE_SECTORS) {
    const cx = clamp(x, s.x1 + pad, s.x2 - pad);
    const cy = clamp(y, s.y1 + pad, s.y2 - pad);
    const dSq = (x - cx) * (x - cx) + (y - cy) * (y - cy);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestX = cx;
      bestY = cy;
    }
  }
  return { x: bestX, y: bestY, clamped: true };
}

function computeMapProjection(viewW, viewH) {
  const scrollW = Math.min(840, viewW - 36);
  const scrollH = Math.min(596, viewH - 28);
  const sx = Math.round((viewW - scrollW) * 0.5);
  const sy = Math.round((viewH - scrollH) * 0.5);
  const mapX1 = sx + 32, mapX2 = sx + scrollW - 32;
  const mapY1 = sy + 84, mapY2 = sy + scrollH - 108;
  const wb = SEAMLESS_WORLD_BOUNDS;
  const scale = Math.min((mapX2 - mapX1) / (wb.x2 - wb.x1), (mapY2 - mapY1) / (wb.y2 - wb.y1));
  const mapOffX = (mapX1 + mapX2) * 0.5 - ((wb.x1 + wb.x2) * 0.5) * scale;
  const mapOffY = (mapY1 + mapY2) * 0.5 - ((wb.y1 + wb.y2) * 0.5) * scale;
  return { scrollW, scrollH, sx, sy, mapX1, mapX2, mapY1, mapY2, scale, mapOffX, mapOffY };
}

/** 将舆图上的鼠标点击坐标反算为真实世界坐标（用于点击宣纸盖下/擦除自定义朱砂目印！） */
export function screenPointToWorldOnMap(mx, my, viewW, viewH) {
  const p = computeMapProjection(viewW, viewH);
  if (mx >= p.sx + p.scrollW - 195 && mx <= p.sx + p.scrollW - 24 && my >= p.sy + 18 && my <= p.sy + 52) {
    return { hitTabToggle: true };
  }
  if (mx < p.mapX1 || mx > p.mapX2 || my < p.mapY1 || my > p.mapY2) return null;
  return {
    wx: (mx - p.mapOffX) / p.scale,
    wy: (my - p.mapOffY) / p.scale,
  };
}

/**
 * 无缝连续大世界手绘生宣舆图 & 《江湖风闻 · 三才刀装录》双页长卷（按 Tab 展开/收起，按 Q 翻页）
 */
export function drawInkWorldMapOverlay(ctx, viewW, viewH, {
  currentRegionId = DEFAULT_REGION_ID,
  visitedRegions = new Set([DEFAULT_REGION_ID]),
  hero = null,
  bossDefeated = false,
  timeLabel = '暮沙残阳',
  learnedScars = [],
  earnedSeals = [],
  worldFacts = null,
  heroBuild = null,
  mapPage = 'map',
  activeStampType = 'puzzle',
} = {}) {
  ctx.save();
  ctx.fillStyle = 'rgba(18, 14, 10, 0.74)';
  ctx.fillRect(0, 0, viewW, viewH);

  const proj = computeMapProjection(viewW, viewH);
  const { scrollW, scrollH, sx, sy, scale, mapOffX, mapOffY } = proj;

  const parchment = ctx.createLinearGradient(sx, sy, sx + scrollW, sy + scrollH);
  parchment.addColorStop(0, '#efe3c6');
  parchment.addColorStop(0.55, '#e5d4b0');
  parchment.addColorStop(1, '#d6c198');
  ctx.fillStyle = parchment;
  ctx.strokeStyle = '#3a2c1e';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(sx, sy, scrollW, scrollH, 8);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(58, 44, 30, 0.42)';
  ctx.lineWidth = 1.0;
  ctx.strokeRect(sx + 10, sy + 10, scrollW - 20, scrollH - 20);

  // 右上翻页签按钮（点击或按 Q 在「疆域舆图」与「风闻·刀装」间翻页）
  const tabBtnX = sx + scrollW - 190, tabBtnY = sy + 20;
  ctx.fillStyle = 'rgba(156, 43, 34, 0.14)';
  ctx.strokeStyle = '#8c281e';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.roundRect(tabBtnX, tabBtnY, 162, 28, 5);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = 'bold 12px "Songti SC", serif';
  ctx.fillStyle = '#7a1e16';
  ctx.fillText(mapPage === 'map' ? 'Q · 翻阅《风闻·刀装》' : 'Q · 返回《疆域舆图》', tabBtnX + 81, tabBtnY + 18.5);

  if (mapPage === 'rumors') {
    ctx.textAlign = 'left';
    ctx.font = 'bold 20px "Songti SC", "STSong", serif';
    ctx.fillStyle = '#201811';
    ctx.fillText('江 湖 风 闻 录  ·  三 才 刀 装', sx + 28, sy + 42);

    const bSt = heroBuild ? heroBuild.state : null;
    ctx.font = '12.5px "Songti SC", serif';
    ctx.fillStyle = '#5a3e28';
    const soulTxt = bSt
      ? `古剑魄 ×${bSt.swordSouls}  |  枯苇绒 ×${bSt.materials.reed_herb} · 霜髓晶 ×${bSt.materials.frost_grass} · 赤硝铁 ×${bSt.materials.iron_nitre}（篝火按 E 淬刃/煎茶/易铭）`
      : '';
    ctx.fillText(soulTxt, sx + 28, sy + 66);

    // 三才刀装栏
    if (bSt) {
      let slotY = sy + 94;
      ctx.font = 'bold 13.5px "Songti SC", serif';
      ctx.fillStyle = '#7c2218';
      ctx.fillText('【当前三才刀装】', sx + 28, slotY);
      slotY += 22;
      for (const [slotKey, slotLabel] of [['guard', '刀镡'], ['tassel', '刀穗'], ['clasp', '鞘扣']]) {
        const eqId = bSt.equipped[slotKey];
        const info = eqId ? HERO_INSCRIPTIONS[eqId] : null;
        ctx.font = 'bold 12.5px "Songti SC", serif';
        ctx.fillStyle = '#261b12';
        ctx.fillText(`${slotLabel}：${info ? info.name : '未佩'}`, sx + 34, slotY);
        ctx.font = '12px "Songti SC", serif';
        ctx.fillStyle = 'rgba(54, 42, 30, 0.85)';
        ctx.fillText(info ? `— ${info.shortDesc}` : '', sx + 148, slotY);
        slotY += 22;
      }
    }

    ctx.strokeStyle = 'rgba(66, 52, 38, 0.26)';
    ctx.beginPath(); ctx.moveTo(sx + 26, sy + 190); ctx.lineTo(sx + scrollW - 26, sy + 190); ctx.stroke();

    // 江湖风闻手札列表
    ctx.font = 'bold 13.5px "Songti SC", serif';
    ctx.fillStyle = '#7c2218';
    ctx.fillText('【沿途所闻手札】', sx + 28, sy + 214);
    const activeRumors = RUMOR_ENTRIES.filter((r) => worldFacts && r.check(worldFacts, visitedRegions));
    let ry = sy + 240;
    if (!activeRumors.length) {
      ctx.font = '12.5px "Songti SC", serif';
      ctx.fillStyle = 'rgba(68, 54, 40, 0.72)';
      ctx.fillText('风沙初起，尚未听闻关外秘辛。不妨与废茶棚老马叙话，或留心戍卒碑铭。', sx + 34, ry);
    } else {
      for (const rm of activeRumors) {
        if (ry > sy + scrollH - 52) break;
        ctx.font = 'bold 12.5px "Songti SC", serif';
        ctx.fillStyle = '#2c1d12';
        ctx.fillText(`◆ ${rm.title}`, sx + 32, ry);
        ctx.font = '12px "Songti SC", serif';
        ctx.fillStyle = 'rgba(52, 40, 28, 0.86)';
        ctx.fillText(rm.text, sx + 46, ry + 19);
        ry += 44;
      }
    }

    ctx.textAlign = 'center';
    ctx.font = '11.5px "Songti SC", serif';
    ctx.fillStyle = 'rgba(54, 42, 30, 0.74)';
    ctx.fillText('按 Q 返回舆图 · 按 Tab / Esc 收卷', sx + scrollW * 0.5, sy + scrollH - 16);
    ctx.restore();
    return;
  }

  // 标题与当前所处地理分区
  ctx.textAlign = 'left';
  ctx.font = 'bold 20px "Songti SC", "STSong", serif';
  ctx.fillStyle = '#201811';
  ctx.fillText('赤 沙 无 缝 疆 域 舆 图', sx + 28, sy + 42);

  ctx.font = '12px "Songti SC", "STSong", serif';
  ctx.fillStyle = 'rgba(54, 42, 30, 0.82)';
  const visitedCount = VALID_REGION_IDS.filter((id) => visitedRegions.has(id)).length;
  const curDef = getRegionDef(currentRegionId);
  const stampTypeObj = MAP_STAMP_TYPES.find((t) => t.id === activeStampType) || MAP_STAMP_TYPES[2];
  ctx.fillText(`当前：${curDef.name} · ${timeLabel} · 已探 ${visitedCount}/${VALID_REGION_IDS.length} 域  |  目印[1战/2碑/3疑/4宝]：当前「${stampTypeObj.label}」（左键图面落印/消印）`, sx + 28, sy + 64);

  const toM = (wx, wy) => ({ x: wx * scale + mapOffX, y: wy * scale + mapOffY });

  // 1. 先绘制已解锁连通走廊
  ctx.save();
  for (const cor of WALKABLE_SECTORS.filter((s) => s.id.startsWith('cor_'))) {
    const p1 = toM(cor.x1, cor.y1);
    const p2 = toM(cor.x2, cor.y2);
    ctx.fillStyle = 'rgba(128, 108, 82, 0.24)';
    ctx.fillRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
  }
  ctx.restore();

  // 2. 绘制各连续地理区域（按真实世界矩形无缝相接！）
  for (const def of listRegionDefs()) {
    const isVis = visitedRegions.has(def.id);
    const b = def.bounds;
    const p1 = toM(b.x1, b.y1);
    const p2 = toM(b.x2, b.y2);
    const w = p2.x - p1.x;
    const h = p2.y - p1.y;
    const isCur = def.id === currentRegionId;

    ctx.save();
    if (isVis) {
      let fill = '#e5d4b2';
      if (def.terrain === 'frost_cliff' || def.terrain === 'sword_tomb') fill = '#dde5eb';
      else if (def.terrain === 'canal_tunnels' || def.terrain === 'canal_sanctum') fill = '#b8c4c8';
      else if (def.terrain === 'burnt_camp' || def.terrain === 'iron_gate') fill = '#d8bfa8';
      else if (def.terrain === 'south_riverbed') fill = '#d9d3c0';
      ctx.fillStyle = fill;
      ctx.strokeStyle = isCur ? '#b52b20' : 'rgba(58, 45, 32, 0.58)';
      ctx.lineWidth = isCur ? 2.2 : 1.1;
      ctx.beginPath(); ctx.roundRect(p1.x + 1, p1.y + 1, w - 2, h - 2, 4); ctx.fill(); ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(130, 114, 92, 0.14)';
      ctx.strokeStyle = 'rgba(84, 68, 52, 0.24)';
      ctx.lineWidth = 0.9;
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.roundRect(p1.x + 2, p1.y + 2, w - 4, h - 4, 4); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  // 3. 绘制已探索区内的水脉、冰原、断崖线与高台轮廓
  ctx.save();
  for (const wz of SEAMLESS_WATER_ZONES) {
    const p1 = toM(wz.x1, wz.y1), p2 = toM(wz.x2, wz.y2);
    ctx.fillStyle = 'rgba(42, 84, 98, 0.34)';
    ctx.fillRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
  }
  for (const ch of SEAMLESS_CHASMS) {
    const p1 = toM(ch.x1, ch.y1), p2 = toM(ch.x2, ch.y2);
    const bridged = Boolean(ch.bridgeFact && worldFacts && worldFacts.has(ch.bridgeFact));
    ctx.fillStyle = bridged ? 'rgba(166, 128, 72, 0.72)' : 'rgba(22, 18, 16, 0.72)';
    ctx.fillRect(p1.x, p1.y, Math.max(3, p2.x - p1.x), Math.max(3, p2.y - p1.y));
  }
  ctx.restore();

  // 4. 绘制区域地名与篝火橙点
  for (const def of listRegionDefs()) {
    const isVis = visitedRegions.has(def.id);
    const b = def.bounds;
    const mid = toM((b.x1 + b.x2) * 0.5, (b.y1 + b.y2) * 0.5);
    const isCur = def.id === currentRegionId;
    ctx.save();
    ctx.textAlign = 'center';
    if (isVis) {
      ctx.font = `bold ${isCur ? 12.5 : 11.5}px "Songti SC", "STSong", serif`;
      ctx.fillStyle = isCur ? '#8a1e16' : '#241b13';
      ctx.fillText(def.name, mid.x, mid.y + 4);
      if (def.restPointIds && def.restPointIds.length) {
        const pCorner = toM(b.x1 + 140, b.y1 + 130);
        ctx.fillStyle = '#d4822a';
        ctx.beginPath(); ctx.arc(pCorner.x, pCorner.y, 3.2, 0, Math.PI * 2); ctx.fill();
      }
      if (def.id === '0,0' && bossDefeated) {
        const pB = toM(2415, 438);
        ctx.fillStyle = '#c43222';
        ctx.fillRect(pB.x - 5, pB.y - 5, 10, 10);
      }
    } else {
      ctx.font = 'bold 13px "Songti SC", serif';
      ctx.fillStyle = 'rgba(72, 58, 44, 0.45)';
      ctx.fillText('？', mid.x, mid.y + 4);
    }
    ctx.restore();
  }

  // 5. 玩家手动盖下的朱砂目印（战/碑/疑/宝）+ 已勘破古刀冢金点 + 主角朱砂印！
  if (heroBuild && heroBuild.state) {
    for (const shId of heroBuild.state.solvedShrines) {
      const shProp = SEAMLESS_OUTER_PROPS.find((p) => p.id === shId);
      if (!shProp) continue;
      const sp = toM(shProp.x, shProp.y);
      ctx.fillStyle = '#c8962e';
      ctx.beginPath(); ctx.arc(sp.x, sp.y, 3.2, 0, Math.PI * 2); ctx.fill();
    }
    for (const st of heroBuild.state.mapStamps) {
      const mp = toM(st.x, st.y);
      const tInfo = MAP_STAMP_TYPES.find((t) => t.id === st.typeId) || MAP_STAMP_TYPES[2];
      ctx.save();
      ctx.fillStyle = 'rgba(250, 242, 224, 0.90)';
      ctx.strokeStyle = tInfo.color;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(mp.x - 8, mp.y - 8, 16, 16, 3); ctx.fill(); ctx.stroke();
      ctx.font = 'bold 10.5px "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = tInfo.color;
      ctx.fillText(tInfo.label, mp.x, mp.y + 4);
      ctx.restore();
    }
  }

  if (hero) {
    const hp = toM(hero.x, hero.y);
    ctx.save();
    ctx.fillStyle = 'rgba(186, 36, 26, 0.28)';
    ctx.beginPath(); ctx.arc(hp.x, hp.y, 7.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = INK.CINNABAR || '#c02b20';
    ctx.beginPath(); ctx.arc(hp.x, hp.y, 3.8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff3d6';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();
  }

  // 6. 底部自绘行迹栏
  const footerY = sy + scrollH - 82;
  ctx.strokeStyle = 'rgba(66, 52, 38, 0.28)';
  ctx.lineWidth = 1.0;
  ctx.beginPath(); ctx.moveTo(sx + 26, footerY - 12); ctx.lineTo(sx + scrollW - 26, footerY - 12); ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = 'bold 12px "Songti SC", serif';
  ctx.fillStyle = '#382a1d';
  const scarText = learnedScars.length
    ? `已悟残锋：${learnedScars.map((id) => (BLADE_SCARS[id] ? BLADE_SCARS[id].name : id)).join('  ·  ')}`
    : '已悟残锋：尚未参悟（荒野古石间偶见深刀痕）';
  ctx.fillText(scarText, sx + 28, footerY + 6);

  if (earnedSeals.length) {
    ctx.fillStyle = '#6c241b';
    ctx.fillText('江湖行迹：', sx + 28, footerY + 30);
    let stampX = sx + 96;
    ctx.font = 'bold 11px "Songti SC", serif';
    for (const s of earnedSeals) {
      const tw = ctx.measureText(s.label).width + 12;
      if (stampX + tw > sx + scrollW - 24) break;
      ctx.fillStyle = 'rgba(176, 40, 30, 0.12)';
      ctx.strokeStyle = 'rgba(176, 40, 30, 0.68)';
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.roundRect(stampX, footerY + 17, tw, 18, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#922018';
      ctx.fillText(s.label, stampX + 6, footerY + 30);
      stampX += tw + 8;
    }
  } else {
    ctx.font = '12px "Songti SC", serif';
    ctx.fillStyle = 'rgba(72, 58, 44, 0.72)';
    ctx.fillText('江湖行迹：风沙初起，诸事未明', sx + 28, footerY + 30);
  }

  ctx.textAlign = 'center';
  ctx.font = '11.5px "Songti SC", "STSong", serif';
  ctx.fillStyle = 'rgba(54, 42, 30, 0.74)';
  ctx.fillText('左键点击舆图：落印/消印 · 1~4切印章 · Q翻阅《风闻与刀装》 · Tab/Esc收卷', sx + scrollW * 0.5, sy + scrollH - 16);
  ctx.restore();
}
