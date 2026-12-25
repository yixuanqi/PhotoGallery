import { combatCell, drawTurnHead, drawTurnCoat } from '../render/directionalInk.js';
import { timerExpired } from '../core/combatClock.js';
import { currentOctant, updatePaintFacing, resolvePaintPose } from '../render/rigPose.js';
import { paintEdge, paintRelic, paintSteel, steelReady } from '../render/inkArsenal.js';
import { hasPaintedShoulder, paintArm, paintBoot, paintCoat, paintHand, paintHead, paintHem, paintLeg, paintShield } from '../render/martialPaint.js';
import {
  drawCalligraphicRibbon,
  drawCalligraphicSlashArc,
  drawCastInkShadow,
  drawDeathblowSeal,
  drawGatherQiWisps,
  drawGroundTelegraph,
  drawInkKanjiStamp,
  drawInkSilhouetteSheet,
  INK,
} from '../render/brushEngine.js';
import {
  clamp,
  ENEMY_MOVES,
  lerp,
  sampleCombatPose,
  sampleEnemyGuardPose,
  sampleEnemyStaggerPose,
} from './combatActions.js';
import { sampleGaitFoot, solve2BoneIK } from './skeletonRig.js';
import { getActorAirZ, getActorTerrainZ, LEGACY_ELEV_UNIT_PX, syncActorHeightMirrors } from '../physics/elevation.js';

const MODAO_BLADE_LEN = 108;
const MODAO_HILT_LEN = 36;

// 三套按兵种差异化的真实步态轨迹：[相位u, 前后跨距x, 抬脚高度lift, 脚掌仰俯角bootPitch]
const RAIDER_GAIT = [
  [0.00,  26.0,  0.0, -0.18],
  [0.14,  12.0,  0.0,  0.00],
  [0.28,  -4.0,  0.0,  0.00],
  [0.44, -28.0,  2.0,  0.42],
  [0.58, -28.0, 17.5,  0.60],
  [0.74,  -6.0, 14.0,  0.24],
  [0.88,  18.0,  7.5, -0.06],
  [1.00,  26.0,  0.0, -0.18],
];

const SPEARMAN_GAIT = [
  [0.00,  22.0,  0.0, -0.10],
  [0.18,   9.0,  0.0,  0.00],
  [0.36,  -5.0,  0.0,  0.00],
  [0.52, -21.0,  1.0,  0.24],
  [0.68, -14.0,  9.5,  0.28],
  [0.84,   8.0,  6.0, -0.04],
  [1.00,  22.0,  0.0, -0.10],
];

const GENERAL_GAIT = [
  [0.00,  24.0,  0.0, -0.08],
  [0.20,  10.0,  0.0,  0.00],
  [0.40,  -6.0,  0.0,  0.00],
  [0.56, -23.0,  1.0,  0.20],
  [0.72, -16.0,  8.0,  0.22],
  [0.86,   9.0,  5.0, -0.04],
  [1.00,  24.0,  0.0, -0.08],
];

const ARCHETYPE_PROFILES = {
  raider: {
    scale: 0.94,
    shoulderScale: 0.84,
    hipScale: 0.86,
    bladeLen: 66,
    hiltLen: 15,
    gripMode: 'one_handed',
    weaponType: 'saber',
    gaitKeys: RAIDER_GAIT,
    gaitRate: 10.6,
    patrolSpeed: 76,
    maxSpeed: 230,
    preferredDist: 122,
    retreatDist: 86,
    hurtMove: 'raider_hurt',
    counterMove: 'raider_slash',
    guardChance: 0.08,
    armorType: 'cloth',
  },
  spearman: {
    scale: 1.03,
    shoulderScale: 0.94,
    hipScale: 0.94,
    bladeLen: 118,
    hiltLen: 66,
    gripMode: 'polearm',
    weaponType: 'spear',
    gaitKeys: SPEARMAN_GAIT,
    gaitRate: 7.6,
    patrolSpeed: 64,
    maxSpeed: 172,
    preferredDist: 168,
    retreatDist: 118,
    hurtMove: 'spear_hurt',
    counterMove: 'spear_poke_1',
    guardChance: 0.14,
    armorType: 'garrison',
  },
  general: {
    scale: 1.15,
    shoulderScale: 1.14,
    hipScale: 1.08,
    bladeLen: MODAO_BLADE_LEN,
    hiltLen: MODAO_HILT_LEN,
    gripMode: 'two_handed',
    weaponType: 'modao',
    gaitKeys: GENERAL_GAIT,
    gaitRate: 6.4,
    patrolSpeed: 58,
    maxSpeed: 195,
    preferredDist: 164,
    retreatDist: 106,
    hurtMove: 'modao_hurt',
    counterMove: 'modao_counter',
    guardChance: 0.10,
    armorType: 'heavy',
  },
  archer: {
    scale: 0.92,
    shoulderScale: 0.84,
    hipScale: 0.86,
    bladeLen: 56,
    hiltLen: 14,
    gripMode: 'bow',
    weaponType: 'bow',
    gaitKeys: RAIDER_GAIT,
    gaitRate: 9.6,
    patrolSpeed: 68,
    maxSpeed: 205,
    preferredDist: 335,
    retreatDist: 225,
    hurtMove: 'archer_hurt',
    counterMove: 'archer_backstep',
    guardChance: 0.02,
    armorType: 'cloth',
  },
  hookman: {
    scale: 0.99,
    shoulderScale: 0.94,
    hipScale: 0.92,
    bladeLen: 58,
    hiltLen: 18,
    gripMode: 'one_handed',
    weaponType: 'hook',
    gaitKeys: SPEARMAN_GAIT,
    gaitRate: 8.4,
    patrolSpeed: 64,
    maxSpeed: 192,
    preferredDist: 230,
    retreatDist: 108,
    hurtMove: 'hook_hurt',
    counterMove: 'hook_rip',
    guardChance: 0.06,
    armorType: 'garrison',
  },
  chiwei: {
    scale: 0.97,
    shoulderScale: 0.84,
    hipScale: 0.86,
    bladeLen: 48,
    hiltLen: 14,
    gripMode: 'one_handed',
    weaponType: 'twin_daggers',
    gaitKeys: RAIDER_GAIT,
    gaitRate: 12.0,
    patrolSpeed: 84,
    maxSpeed: 286,
    preferredDist: 140,
    retreatDist: 92,
    hurtMove: 'chiwei_hurt',
    counterMove: 'chiwei_twin_flurry',
    guardChance: 0.12,
    armorType: 'cloth',
  },
  dart_stalker: {
    scale: 0.82,
    shoulderScale: 0.84,
    hipScale: 0.86,
    bladeLen: 68,
    hiltLen: 14,
    gripMode: 'one_handed',
    weaponType: 'blowpipe',
    gaitKeys: RAIDER_GAIT,
    gaitRate: 11.2,
    patrolSpeed: 68,
    maxSpeed: 218,
    preferredDist: 335,
    retreatDist: 165,
    hurtMove: 'ds_hurt',
    counterMove: 'ds_bamboo_jab',
    guardChance: 0.03,
    armorType: 'cloth',
  },
  vine_hunter: {
    scale: 1.02,
    shoulderScale: 0.90,
    hipScale: 0.88,
    bladeLen: 56,
    hiltLen: 16,
    gripMode: 'one_handed',
    weaponType: 'twin_vine_blades',
    gaitKeys: RAIDER_GAIT,
    gaitRate: 12.0,
    patrolSpeed: 84,
    maxSpeed: 268,
    preferredDist: 148,
    retreatDist: 86,
    hurtMove: 'vg_hurt',
    counterMove: 'vh_curved_combo',
    guardChance: 0.12,
    armorType: 'cloth',
  },
  moss_brute: {
    scale: 1.38,
    shoulderScale: 1.52,
    hipScale: 1.34,
    bladeLen: 92,
    hiltLen: 26,
    gripMode: 'two_handed',
    weaponType: 'moss_axe',
    gaitKeys: GENERAL_GAIT,
    gaitRate: 5.4,
    patrolSpeed: 50,
    maxSpeed: 162,
    preferredDist: 156,
    retreatDist: 96,
    hurtMove: 'mb_hurt',
    counterMove: 'mb_moss_sweep',
    guardChance: 0.08,
    armorType: 'heavy',
  },
  mire_toad: {
    scale: 1.44,
    shoulderScale: 1.40,
    hipScale: 1.40,
    bladeLen: 46,
    hiltLen: 10,
    gripMode: 'one_handed',
    weaponType: 'none',
    gaitKeys: RAIDER_GAIT,
    gaitRate: 6.8,
    patrolSpeed: 54,
    maxSpeed: 192,
    preferredDist: 185,
    retreatDist: 92,
    hurtMove: 'mt_hurt',
    counterMove: 'mt_tongue_lash',
    guardChance: 0.0,
    armorType: 'cloth',
  },
  steppe_wolf: {
    scale: 1.18,
    shoulderScale: 1.10,
    hipScale: 1.05,
    bladeLen: 42,
    hiltLen: 10,
    gripMode: 'one_handed',
    weaponType: 'none',
    gaitKeys: RAIDER_GAIT,
    gaitRate: 13.5,
    patrolSpeed: 92,
    maxSpeed: 295,
    preferredDist: 138,
    retreatDist: 72,
    hurtMove: 'sw_hurt',
    counterMove: 'sw_flank_snap',
    guardChance: 0.0,
    armorType: 'cloth',
  },
  steppe_scout: {
    scale: 0.94,
    shoulderScale: 0.90,
    hipScale: 0.88,
    bladeLen: 48,
    hiltLen: 14,
    gripMode: 'bow',
    weaponType: 'bow',
    gaitKeys: RAIDER_GAIT,
    gaitRate: 11.4,
    patrolSpeed: 82,
    maxSpeed: 242,
    preferredDist: 330,
    retreatDist: 155,
    hurtMove: 'ss_hurt',
    counterMove: 'ss_dagger_slash',
    guardChance: 0.04,
    armorType: 'cloth',
  },
  lasso_hunter: {
    scale: 1.04,
    shoulderScale: 1.02,
    hipScale: 0.94,
    bladeLen: 56,
    hiltLen: 16,
    gripMode: 'one_handed',
    weaponType: 'saber',
    gaitKeys: RAIDER_GAIT,
    gaitRate: 11.0,
    patrolSpeed: 76,
    maxSpeed: 232,
    preferredDist: 185,
    retreatDist: 88,
    hurtMove: 'lh_hurt',
    counterMove: 'lh_curved_cut',
    guardChance: 0.14,
    armorType: 'cloth',
  },
  steppe_mauler: {
    scale: 1.24,
    shoulderScale: 1.38,
    hipScale: 1.22,
    bladeLen: 92,
    hiltLen: 26,
    gripMode: 'two_handed',
    weaponType: 'steppe_maul',
    gaitKeys: RAIDER_GAIT,
    gaitRate: 8.0,
    patrolSpeed: 56,
    maxSpeed: 168,
    preferredDist: 138,
    retreatDist: 66,
    hurtMove: 'sm_hurt',
    counterMove: 'sm_maul_sweep',
    guardChance: 0.12,
    armorType: 'heavy',
  },
  chile_windlord: {
    scale: 1.24,
    shoulderScale: 1.24,
    hipScale: 1.08,
    bladeLen: 104,
    hiltLen: 28,
    gripMode: 'two_handed',
    weaponType: 'chile_modao',
    gaitKeys: RAIDER_GAIT,
    gaitRate: 10.6,
    patrolSpeed: 74,
    maxSpeed: 248,
    preferredDist: 162,
    retreatDist: 78,
    hurtMove: 'cw_hurt',
    counterMove: 'cw_gale_cleave',
    guardChance: 0.24,
    armorType: 'heavy',
  },
  thunder_halberdier: {
    scale: 1.06,
    shoulderScale: 1.04,
    hipScale: 0.96,
    bladeLen: 102,
    hiltLen: 26,
    gripMode: 'two_handed',
    weaponType: 'spear',
    gaitKeys: RAIDER_GAIT,
    gaitRate: 10.2,
    patrolSpeed: 70,
    maxSpeed: 218,
    preferredDist: 148,
    retreatDist: 82,
    hurtMove: 'th_hurt',
    counterMove: 'th_arc_sweep',
    guardChance: 0.18,
    armorType: 'garrison',
  },
  magnet_bruiser: {
    scale: 1.18,
    shoulderScale: 1.24,
    hipScale: 1.12,
    bladeLen: 94,
    hiltLen: 24,
    gripMode: 'two_handed',
    weaponType: 'steppe_maul',
    gaitKeys: GENERAL_GAIT,
    gaitRate: 7.8,
    patrolSpeed: 54,
    maxSpeed: 164,
    preferredDist: 138,
    retreatDist: 68,
    hurtMove: 'mb_hurt',
    counterMove: 'mb_iron_swing',
    guardChance: 0.12,
    armorType: 'heavy',
  },
  thunder_lord: {
    scale: 1.24,
    shoulderScale: 1.20,
    hipScale: 1.06,
    bladeLen: 108,
    hiltLen: 28,
    gripMode: 'two_handed',
    weaponType: 'chile_modao',
    gaitKeys: RAIDER_GAIT,
    gaitRate: 11.0,
    patrolSpeed: 78,
    maxSpeed: 260,
    preferredDist: 164,
    retreatDist: 80,
    hurtMove: 'tl_hurt',
    counterMove: 'tl_volt_cleave',
    guardChance: 0.26,
    armorType: 'heavy',
  },
  vineguard: {
    scale: 1.00,
    shoulderScale: 0.96,
    hipScale: 0.92,
    bladeLen: 56,
    hiltLen: 16,
    gripMode: 'one_handed',
    weaponType: 'vine_blade',
    gaitKeys: RAIDER_GAIT,
    gaitRate: 10.6,
    patrolSpeed: 76,
    maxSpeed: 232,
    preferredDist: 146,
    retreatDist: 88,
    hurtMove: 'vg_hurt',
    counterMove: 'vg_curved_slash',
    guardChance: 0.10,
    armorType: 'cloth',
  },
  liuqinglan: {
    scale: 1.05,
    shoulderScale: 0.88,
    hipScale: 0.88,
    bladeLen: 54,
    hiltLen: 16,
    gripMode: 'one_handed',
    weaponType: 'jade_fan',
    gaitKeys: RAIDER_GAIT,
    gaitRate: 11.4,
    patrolSpeed: 82,
    maxSpeed: 278,
    preferredDist: 158,
    retreatDist: 96,
    hurtMove: 'lql_hurt',
    counterMove: 'lql_fan_flurry',
    guardChance: 0.14,
    armorType: 'cloth',
  },
  monolith: {
    scale: 1.18,
    shoulderScale: 1.24,
    hipScale: 1.14,
    bladeLen: 82,
    hiltLen: 20,
    gripMode: 'two_handed',
    weaponType: 'stele_shield',
    gaitKeys: GENERAL_GAIT,
    gaitRate: 5.8,
    patrolSpeed: 50,
    maxSpeed: 158,
    preferredDist: 148,
    retreatDist: 92,
    hurtMove: 'monolith_hurt',
    counterMove: 'monolith_ram',
    guardChance: 0.18,
    armorType: 'heavy',
  },
  shen: {
    scale: 1.12,
    shoulderScale: 1.00,
    hipScale: 0.96,
    bladeLen: 80,
    hiltLen: 22,
    gripMode: 'one_handed',
    weaponType: 'broken_sword',
    gaitKeys: RAIDER_GAIT,
    gaitRate: 11.2,
    patrolSpeed: 76,
    maxSpeed: 268,
    preferredDist: 158,
    retreatDist: 98,
    hurtMove: 'shen_hurt',
    counterMove: 'shen_riposte_flash',
    guardChance: 0.24,
    armorType: 'cloth',
  },
  shieldman: {
    scale: 1.07,
    shoulderScale: 1.08,
    hipScale: 1.04,
    bladeLen: 56,
    hiltLen: 16,
    gripMode: 'one_handed',
    weaponType: 'tower_shield',
    gaitKeys: GENERAL_GAIT,
    gaitRate: 6.4,
    patrolSpeed: 54,
    maxSpeed: 154,
    preferredDist: 136,
    retreatDist: 82,
    hurtMove: 'shield_hurt',
    counterMove: 'shield_bash',
    guardChance: 0.28,
    armorType: 'heavy',
  },
  bomber: {
    scale: 0.94,
    shoulderScale: 0.86,
    hipScale: 0.88,
    bladeLen: 46,
    hiltLen: 14,
    gripMode: 'one_handed',
    weaponType: 'bomb_satchel',
    gaitKeys: RAIDER_GAIT,
    gaitRate: 9.8,
    patrolSpeed: 68,
    maxSpeed: 215,
    preferredDist: 310,
    retreatDist: 205,
    hurtMove: 'bomber_hurt',
    counterMove: 'bomber_retreat',
    guardChance: 0.02,
    armorType: 'cloth',
  },
  yantuo: {
    scale: 1.20,
    shoulderScale: 1.22,
    hipScale: 1.14,
    bladeLen: 96,
    hiltLen: 26,
    gripMode: 'one_handed',
    weaponType: 'yantuo_bastion',
    gaitKeys: GENERAL_GAIT,
    gaitRate: 6.0,
    patrolSpeed: 56,
    maxSpeed: 186,
    preferredDist: 166,
    retreatDist: 102,
    hurtMove: 'yantuo_hurt',
    counterMove: 'yantuo_shield_charge',
    guardChance: 0.16,
    armorType: 'heavy',
  },
  xiewujiu: {
    scale: 1.16,
    shoulderScale: 1.12,
    hipScale: 1.06,
    bladeLen: 98,
    hiltLen: 28,
    gripMode: 'two_handed',
    weaponType: 'modao',
    gaitKeys: RAIDER_GAIT,
    gaitRate: 10.4,
    patrolSpeed: 72,
    maxSpeed: 262,
    preferredDist: 162,
    retreatDist: 98,
    hurtMove: 'xw_hurt',
    counterMove: 'xw_counter_riposte',
    guardChance: 0.24,
    armorType: 'heavy',
  },
};

const DEFAULT_STORIES = {
  raider: {
    shortName: '阿七',
    relicTitle: '欠饷木筹 · 阿七遗物',
    relicLines: [
      '“三月饷银仍押在裴百户处。待秋风起了，便换两斗糙米寄回北坡。”',
      '木筹背面用弯刀刻了七道浅痕——那是他记着的归期。',
    ],
    suspiciousLines: ['嗯？灯架那边谁在走动？', '谁在那儿？莫躲躲藏藏！'],
    relaxLines: ['……风卷枯苇罢了，吓老子一跳。', '八成是野沙狐蹭了坛子。'],
  },
  spearman: {
    shortName: '老陈',
    relicTitle: '未寄出的家书 · 老陈遗物',
    relicLines: [
      '“青丫头，爹守完这最后一轮班，领了路引便回凉州给你买糖人。”',
      '信纸折得极齐，夹着一枚被汗渍磨亮的旧铜钱。',
    ],
    suspiciousLines: ['西口有人过来了？', '站住，哪一营的？'],
    relaxLines: ['……许是眼花了，这鬼风沙。', '老了，听风都像马蹄。'],
  },
  general: {
    shortName: '裴骁',
    relicTitle: '镇抚司残印 · 裴骁遗物',
    relicLines: [
      '“朝堂早已忘却西关，唯我手中陌刀尚记旧誓。”',
      '“来者既能接住我三合，这赤沙断驿，便交予风沙罢。”',
    ],
    suspiciousLines: ['……终于来了个敢带刀进驿的。', '既过石门，便莫藏刀。'],
    relaxLines: ['不过是风。'],
  },
  archer: {
    shortName: '小林',
    relicTitle: '断弦鹿皮护指 · 小林遗物',
    relicLines: [
      '“娘缝的鹿皮护指磨穿了指腹。再攒半年军饷，便能赎回城南那两亩薄田。”',
      '箭囊夹层里塞着半块早已风干的枣糕，外皮用油纸仔细包了两道。',
    ],
    suspiciousLines: ['那、那边有动静？谁在苇丛里？', '什么声音？先搭上箭看看……'],
    relaxLines: ['呼……还好只是沙风吹倒了枯草。', '吓死我了，手心全是汗。'],
  },
  hookman: {
    shortName: '钩客',
    relicTitle: '锈铁灯牌 · 暗渠巡夜筹',
    relicLines: [
      '“灯在人在，灯灭收钩。凡擅入暗渠带官印者，拖入火光审问。”',
      '铜牌浸满暗水青苔，背面刻着无灯地下集的暗纹。',
    ],
    suspiciousLines: ['水里有动静……举灯照照！', '谁踩水了？别藏了！'],
    relaxLines: ['……渠水漫过石阶罢了。', '暗渠潮得发霉，听风都像脚步。'],
  },
  chiwei: {
    shortName: '赤苇娘子',
    relicTitle: '无灯竹哨 · 赤苇遗信',
    relicLines: [
      '“三年前我们靠这暗渠保住三百流民。你若真要东入凉州讨玄墨血债，打开北面水闸，暗道自通东关。”',
      '竹哨系着一缕浸血赤苇丝，吹之无声，却能辨暗处风向。',
    ],
    suspiciousLines: ['……带火闯暗渠的，又是玄墨卫的鹰犬？'],
    relaxLines: ['水声静了。'],
  },
  monolith: {
    shortName: '负碑力士',
    relicTitle: '裂碑铁扣 · 断碑宗旧物',
    relicLines: [
      '“负碑十载，非为守山，乃为记下沉沙谷三千亡魂之名。”',
      '沉重玄铁环上磨出深痕，仍残着北荒风雪的霜气。',
    ],
    suspiciousLines: ['何人擅登霜骨崖？', '风里有铁器味……'],
    relaxLines: ['不过是风雪敲碑。'],
  },
  shen: {
    shortName: '沈孤鸿',
    relicTitle: '断雪剑穗 · 沈孤鸿遗物',
    relicLines: [
      '“昔年你坠崖重伤，我留你在雪崖养伤百日。今日你刀势犹胜当年，去把谢无咎欠下的账一并斩断罢。”',
      '剑穗系着一枚半裂玉佩，纹样竟与镇抚司玄墨卫旧制同源。',
    ],
    suspiciousLines: ['……这脚步，竟又有人踏上剑冢？'],
    relaxLines: ['风止，剑息。'],
  },
  shieldman: {
    shortName: '玄铁盾卫',
    relicTitle: '镇抚司铁牌 · 东营盾卫',
    relicLines: [
      '“东营令：举玄铁塔盾守死火油沟，莫教任何活口翻出焚粮营。”',
      '铁牌边缘已被营火烤得发黑卷曲。',
    ],
    suspiciousLines: ['列盾！前方有人摸近！', '谁在火油沟边走动？'],
    relaxLines: ['……焦灰罢了，守稳盾阵。'],
  },
  bomber: {
    shortName: '火雷掷手',
    relicTitle: '火药配方残签 · 焦火手',
    relicLines: [
      '“引信留三息，落地爆燃。切记避开赤沙假粮袋，莫把黑火雷甩回自家盾阵！”',
      '纸签沾满硫磺黑灰，闻来刺鼻。',
    ],
    suspiciousLines: ['点火！谁敢闯焚粮营！', '嘿嘿，尝尝镇抚司黑火雷！'],
    relaxLines: ['……风吹火星罢了，差点把引信点着。'],
  },
  yantuo: {
    shortName: '严拓',
    relicTitle: '铁闸关军符 · 严拓遗信',
    relicLines: [
      '“我严拓奉旨守死铁闸关，直到营火烧穿粮袋，才看见满仓全是红沙……朝堂早已烂透。”',
      '“放下吊桥罢。凉州孤城就在关外，去问谢无咎讨个公道。”',
    ],
    suspiciousLines: ['……敢踏进铁闸关的，连盾带火一并接下罢！'],
    relaxLines: ['铁闸未动。'],
  },
  xiewujiu: {
    shortName: '谢无咎',
    relicTitle: '玄墨都督虎符 · 谢无咎遗印',
    relicLines: [
      '“景元九年沉沙谷三十万石军粮折银入京，知情戍卒与玄墨死士皆列悬名录除之。”',
      '黑玉虎符已被你的长刀劈为两截，沉沙旧案终得昭雪。',
    ],
    suspiciousLines: ['……沉沙谷的漏网孤魂，竟敢踏进本督总坛？'],
    relaxLines: ['凉州风雪，埋得下万骨。'],
  },
};

function makeEnemyChain(x, y, count, segLen) {
  const nodes = [];
  for (let i = 0; i < count; i++) {
    nodes.push({ x: x + i * segLen * 0.35, y: y + i * segLen, ox: x + i * segLen * 0.35, oy: y + i * segLen });
  }
  return { nodes, segLen };
}

function stepEnemyChain(chain, pinX, pinY, groundY, windX, windY, dt, { gravity = 520, damping = 0.91, stiffness = 5, phaseShift = 0 } = {}) {
  const { nodes, segLen } = chain;
  const effDt = Math.min(0.033, Math.max(0, dt || 0));
  const dtSq = effDt * effDt;
  const nowSec = performance.now() * 0.001;
  // 传送/瞬步/跨区唤醒防拉丝硬保护：挂点瞬移 > 95 px 或任一节点越界/NaN，立即重置整条布链！
  const pinJump = !Number.isFinite(nodes[0].x) || !Number.isFinite(nodes[0].y) || Math.hypot(pinX - nodes[0].x, pinY - nodes[0].y) > 95;
  if (pinJump) {
    for (let i = 0; i < nodes.length; i++) {
      const nx = pinX - i * segLen * 0.22;
      const ny = Math.min(groundY - 3, pinY + i * segLen * 0.88);
      nodes[i].x = nx;
      nodes[i].y = ny;
      nodes[i].ox = nx;
      nodes[i].oy = ny;
    }
    return;
  }
  nodes[0].x = pinX;
  nodes[0].y = pinY;
  nodes[0].ox = pinX;
  nodes[0].oy = pinY;

  const maxStepVel = segLen * 1.35;
  for (let i = 1; i < nodes.length; i++) {
    const p = nodes[i];
    let vx = (p.x - p.ox) * damping;
    let vy = (p.y - p.oy) * damping;
    const vLen = Math.hypot(vx, vy);
    if (vLen > maxStepVel) {
      const s = maxStepVel / vLen;
      vx *= s;
      vy *= s;
    }
    p.ox = p.x;
    p.oy = p.y;
    const flutter = Math.sin(nowSec * 6.2 + i * 1.1 + phaseShift) * (30 + i * 14);
    p.x += vx + (windX + flutter * 0.45) * dtSq;
    p.y += vy + (gravity + windY + Math.cos(nowSec * 4.8 + i + phaseShift) * 24) * dtSq;
  }

  for (let iter = 0; iter < stiffness; iter++) {
    nodes[0].x = pinX;
    nodes[0].y = pinY;
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1];
      const b = nodes[i];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.001;
      const diff = (d - segLen) / d;
      if (i === 1) {
        b.x -= dx * diff;
        b.y -= dy * diff;
      } else {
        a.x += dx * diff * 0.30;
        a.y += dy * diff * 0.30;
        b.x -= dx * diff * 0.70;
        b.y -= dy * diff * 0.70;
      }
      if (b.y > groundY - 3) b.y = groundY - 3;
    }
  }

  // 终极防拉丝 FK 正向逐节硬锁：无论何种瞬步/卡顿，任何单节绝不超出 1.04 * segLen，绝不穿破地面！
  nodes[0].x = pinX;
  nodes[0].y = pinY;
  const maxSeg = segLen * 1.04;
  for (let i = 1; i < nodes.length; i++) {
    const a = nodes[i - 1];
    const b = nodes[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy);
    if (!Number.isFinite(d) || d > maxSeg) {
      const ang = Number.isFinite(d) && d > 0.001 ? Math.atan2(dy, dx) : Math.PI * 0.5;
      b.x = a.x + Math.cos(ang) * segLen;
      b.y = a.y + Math.sin(ang) * segLen;
      b.ox = b.x;
      b.oy = b.y;
    }
    if (b.y > groundY - 3) b.y = groundY - 3;
  }
}

function projectRayE(ox, oy, angle, len) {
  return { x: ox + Math.cos(angle) * len, y: oy + Math.sin(angle) * len };
}

function mirrorAngleE(localAng, f) {
  return f === 1 ? localAng : Math.PI - localAng;
}

function lerpAngleE(a, b, t) {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function pickInitialRoutine(archetype) {
  if (archetype === 'raider') return 'sharpen';
  if (archetype === 'spearman') return 'lean_spear';
  if (archetype === 'archer') return 'fletch_arrows';
  return 'contemplate';
}

function buildEnemyBase(archetype, x, y, { aggroX = 0, startCombat = false, name = '镇抚司悍将 · 裴骁', story = null } = {}) {
  const prof = ARCHETYPE_PROFILES[archetype] || ARCHETYPE_PROFILES.general;
  const sc = prof.scale;
  return {
    archetype,
    profile: prof,
    name,
    story: { ...(DEFAULT_STORIES[archetype] || DEFAULT_STORIES.general), ...(story || {}) },
    homeX: x,
    homeY: y,
    aggroX,
    awake: startCombat,
    alertState: startCombat ? 'combat' : 'routine', // routine | suspicious | combat
    suspicion: 0,
    suspiciousTimer: 0,
    investigateX: x,
    investigateY: y,
    stealthVulnerable: false,
    standDown: false,
    standDownRemarked: false,
    afterlightState: null, // null | 'approaching' | 'settling' | 'resting'
    afterlightT: 0,
    afterlightTarget: null,
    afterlightWaypoints: null,
    afterlightWpIdx: 0,
    weaponGrounded: false,
    phase2: false,
    x,
    y,
    elevation: 0,
    terrainZ: 0,
    airZ: 0,
    groundZ: 0,
    z: 0,
    elevVisual: 0,
    vx: 0,
    vy: 0,
    faceSign: archetype === 'raider' ? 1 : -1,
    facing: archetype === 'raider' ? 0.14 : (Math.PI - 0.14),
    depthFacing: 0.14,
    visionHalfAngle: (archetype === 'general' || archetype === 'chile_windlord' || archetype === 'thunder_lord') ? 1.24 : 1.12,
    scale: sc,
    bladeLen: prof.bladeLen,
    hiltLen: prof.hiltLen,
    isBoss: archetype === 'general' || archetype === 'chiwei' || archetype === 'shen' || archetype === 'yantuo' || archetype === 'xiewujiu' || archetype === 'liuqinglan' || archetype === 'chile_windlord' || archetype === 'thunder_lord',
    lanternIntact: archetype === 'hookman',
    lanternHits: 0,
    blindTimer: 0,
    steleIntact: archetype === 'monolith',
    steleHp: archetype === 'monolith' ? 2 : 0,
    sporeSacIntact: archetype === 'moss_brute',
    sporeSacHp: archetype === 'moss_brute' ? 2 : 0,
    shieldIntact: archetype === 'shieldman' || archetype === 'yantuo',
    shieldHp: archetype === 'yantuo' ? 4 : archetype === 'shieldman' ? 2 : 0,
    miasmaShield: archetype === 'liuqinglan' ? 100 : 0,
    maxMiasmaShield: archetype === 'liuqinglan' ? 100 : 0,
    miasmaShieldActive: archetype === 'liuqinglan',
    miasmaShieldRegenCd: 0,
    _wolfHornCd: 0,
    _skyRitualCd: 0,
    _xieRitualCd: 0,
    m3Stats: (archetype === 'chile_windlord' || archetype === 'liuqinglan' || archetype === 'thunder_lord' || archetype === 'xiewujiu') ? {
      megalithCrashes: 0,
      hornInterrupts: 0,
      hornSummons: 0,
      windBladeReflectHits: 0,
      limitParries: 0,
      shieldShatters: 0,
      sporeDetonations: 0,
      tempoChainCount: 0,
      pillarOverloads: 0,
      ritualInterrupts: 0,
      ritualCasts: 0,
      phase2Transitions: 0,
      phase3Transitions: 0,
      allyAssists: 0,
    } : null,
    berserkMode: false,
    inShadowStealth: false,
    shadowTimer: 0,
    stealthAlpha: 1.0,
    snuffCd: 3.6,
    waterRippleCd: 0,
    _leashRetreatCd: 0,
    _squadCallCd: 0,
    hp: archetype === 'xiewujiu' ? 920 : archetype === 'yantuo' ? 720 : archetype === 'shen' ? 680 : archetype === 'thunder_lord' ? 660 : archetype === 'chile_windlord' ? 640 : archetype === 'liuqinglan' ? 620 : archetype === 'general' ? 560 : archetype === 'chiwei' ? 480 : archetype === 'magnet_bruiser' ? 168 : archetype === 'steppe_mauler' ? 162 : archetype === 'moss_brute' ? 156 : archetype === 'monolith' ? 148 : archetype === 'shieldman' ? 132 : archetype === 'thunder_halberdier' ? 128 : archetype === 'mire_toad' ? 124 : archetype === 'vine_hunter' ? 116 : archetype === 'spearman' ? 115 : archetype === 'lasso_hunter' ? 114 : archetype === 'vineguard' ? 112 : archetype === 'hookman' ? 108 : archetype === 'steppe_wolf' ? 92 : archetype === 'steppe_scout' ? 80 : archetype === 'bomber' ? 82 : archetype === 'dart_stalker' ? 76 : archetype === 'archer' ? 74 : 88,
    maxHp: archetype === 'xiewujiu' ? 920 : archetype === 'yantuo' ? 720 : archetype === 'shen' ? 680 : archetype === 'thunder_lord' ? 660 : archetype === 'chile_windlord' ? 640 : archetype === 'liuqinglan' ? 620 : archetype === 'general' ? 560 : archetype === 'chiwei' ? 480 : archetype === 'magnet_bruiser' ? 168 : archetype === 'steppe_mauler' ? 162 : archetype === 'moss_brute' ? 156 : archetype === 'monolith' ? 148 : archetype === 'shieldman' ? 132 : archetype === 'thunder_halberdier' ? 128 : archetype === 'mire_toad' ? 124 : archetype === 'vine_hunter' ? 116 : archetype === 'spearman' ? 115 : archetype === 'lasso_hunter' ? 114 : archetype === 'vineguard' ? 112 : archetype === 'hookman' ? 108 : archetype === 'steppe_wolf' ? 92 : archetype === 'steppe_scout' ? 80 : archetype === 'bomber' ? 82 : archetype === 'dart_stalker' ? 76 : archetype === 'archer' ? 74 : 88,
    flameBladeTimer: 0,
    phaseInvulnTimer: 0,
    staggerHitCount: 0,
    scorchedAuraProgress: 0,
    scorchTickTimer: 0,
    scorchRegenFxTimer: 0,
    scorchChillTimer: 0,
    flameSummonCd: 0,
    flameMinionWaveCount: 0,
    isFlameMinion: false,
    summonerId: null,
    iaidoTraces: [],
    reedPetals: [],
    posture: 0,
    maxPosture: archetype === 'xiewujiu' ? 220 : archetype === 'yantuo' ? 195 : archetype === 'shen' ? 185 : archetype === 'thunder_lord' ? 180 : archetype === 'chile_windlord' ? 175 : archetype === 'liuqinglan' ? 170 : archetype === 'general' ? 160 : archetype === 'chiwei' ? 145 : archetype === 'magnet_bruiser' ? 104 : archetype === 'steppe_mauler' ? 96 : archetype === 'moss_brute' ? 90 : archetype === 'monolith' ? 84 : archetype === 'thunder_halberdier' ? 82 : archetype === 'shieldman' ? 78 : archetype === 'mire_toad' ? 74 : archetype === 'spearman' ? 72 : archetype === 'vine_hunter' ? 70 : archetype === 'vineguard' ? 68 : archetype === 'hookman' ? 64 : archetype === 'bomber' ? 50 : archetype === 'dart_stalker' ? 46 : archetype === 'archer' ? 46 : 56,
    postureRegenDelay: 0,
    animState: 'stalk',   // stalk | guard | attack | hurt | staggered | dead
    animTime: Math.random() * 6.0,
    gaitPhase: Math.random(),
    moveBlend: 0,
    deathT: 0,
    leanAngle: 0,
    crouchBlend: 0,
    torsoTwist: 0,
    headNod: 0,
    holdingFlask: false,
    hitFlash: 0,
    staggerTimer: 0,
    oiledTimer: 0,
    burnTimer: 0,
    burnTick: 0,
    poseState: null,
    poseBlendRate: 14,
    // 战前日常行为机（赋予小兵独立的生活节律与情绪，绝不僵直罚站！）
    routine: {
      act: pickInitialRoutine(archetype),
      timer: 4.5 + Math.random() * 3.0,
      targetX: x,
      targetY: y,
      subT: Math.random() * 4,
      sparkCd: 0.6,
    },
    // 非战斗低语气泡（开战即刻清除，绝不干扰战斗沉浸感）
    murmur: null,         // { text, life, maxLife }
    sharpenSparks: [],    // { x, y, vx, vy, life, maxLife }
    ai: {
      mode: 'duel',
      intent: 'stalk',
      intentTimer: 0.65,
      attackCd: 0.85 + Math.random() * 0.35,
      guardTimer: 0,
      blockedStreak: 0,
      strafeDir: Math.random() < 0.5 ? 1 : -1,
      patternIdx: 0,
      warnSignaled: false,
      backstepCd: 0,
      hitStreak: 0,
      hitStreakTimer: 0,
      counterCd: 0,
      feintCd: 0,
      flankSign: Math.random() < 0.5 ? 1 : -1,
      recentMoves: [],
      moveCooldowns: Object.create(null),
      guardFatigue: 0,
    },
    _aiVarietyStats: { totalPicks: 0, immediateRepeats: 0, uniqueMoves: [] },
    combat: {
      activeMove: null,
      elapsed: 0,
      lungeTriggered: false,
      activeTriggered: false,
      impactTriggered: false,
      glintTriggered: false,
      drawSoundPlayed: false,
      arrowFired: false,
      hookFired: false,
      waveFired: false,
      bombFired: false,
      secondGlintTriggered: false,
      hazardSpawned: false,
      roarTriggered: false,
      didHitHero: false,
      hitPillars: new Set(),
      parriedByHero: false,
      impactBlastTimer: 0,
    },
    joints: {},
    afterimages: [],
    slashArcs: [],
    activeArc: null,
    glintFlash: null,
    capeTop: makeEnemyChain(x, y - 104 * sc, (archetype === 'general' || archetype === 'xiewujiu' || archetype === 'chile_windlord' || archetype === 'thunder_lord') ? 7 : 5, ((archetype === 'general' || archetype === 'xiewujiu' || archetype === 'chile_windlord' || archetype === 'thunder_lord') ? 15.8 : 11.5) * sc),
    capeMid: makeEnemyChain(x, y - 100 * sc, (archetype === 'general' || archetype === 'xiewujiu' || archetype === 'chile_windlord' || archetype === 'thunder_lord') ? 7 : 5, ((archetype === 'general' || archetype === 'xiewujiu' || archetype === 'chile_windlord' || archetype === 'thunder_lord') ? 17.0 : 12.2) * sc),
    capeBot: makeEnemyChain(x, y - 96 * sc,  (archetype === 'general' || archetype === 'xiewujiu' || archetype === 'chile_windlord' || archetype === 'thunder_lord') ? 7 : 5, ((archetype === 'general' || archetype === 'xiewujiu' || archetype === 'chile_windlord' || archetype === 'thunder_lord') ? 15.8 : 11.5) * sc),
    plume:   makeEnemyChain(x, y - 132 * sc, archetype === 'general' ? 6 : 5, (archetype === 'general' ? 10.2 : 9.0) * sc),
    tassetL: makeEnemyChain(x, y - 68 * sc,  4, 10.5 * sc),
    tassetR: makeEnemyChain(x, y - 68 * sc,  4, 10.5 * sc),
    veilRibbonL: archetype === 'chiwei' ? makeEnemyChain(x - 14 * sc, y - 114 * sc, 9, 9.6 * sc) : null,
    veilRibbonR: archetype === 'chiwei' ? makeEnemyChain(x + 14 * sc, y - 114 * sc, 9, 9.6 * sc) : null,
    shenHairSway: 0,
    shenBeardSway: 0,
    weaponTassel: archetype === 'spearman' ? makeEnemyChain(x - 40, y - 80, 5, 8.2) : null,
  };
}

/** 1. 镇抚司悍将 · 裴骁（玄甲重陌刀 Boss） */
export function createGeneralRig(x, y, opts = {}) {
  return buildEnemyBase('general', x, y, { name: '镇抚司悍将 · 裴骁', ...opts });
}

/** 2. 断驿哨刀手 · 阿七（欠饷流民兵 · 磨刀/巡岗/望风） */
export function createRaiderRig(x, y, opts = {}) {
  return buildEnemyBase('raider', x, y, { name: '断驿哨刀手 · 阿七', ...opts });
}

/** 3. 断驿长矛卒 · 老陈（盼归边军老卒 · 拄枪打盹/扛枪巡哨/搭话） */
export function createSpearmanRig(x, y, opts = {}) {
  return buildEnemyBase('spearman', x, y, { name: '断驿长矛卒 · 老陈', ...opts });
}

/** 4. 断驿弓手 · 小林（年轻戍边弓卒 · 理箭/望风/远射与火箭引油） */
export function createArcherRig(x, y, opts = {}) {
  return buildEnemyBase('archer', x, y, { name: '断驿弓手 · 小林', ...opts });
}

/** 5. 枯河暗渠 · 提灯钩客（副手提灯照亮暗渠 + 锁链抛钩拖人；斩碎提灯即刻失明破势！） */
export function createHookmanRig(x, y, opts = {}) {
  return buildEnemyBase('hookman', x, y, { name: '提灯钩客', ...opts });
}

/** 6. 无灯水闸 Boss · 赤苇娘子（割焰熄灯遁影 + 浅水波纹伏击 + 双匕连斩） */
export function createChiweiRig(x, y, opts = {}) {
  return buildEnemyBase('chiwei', x, y, { name: '暗渠影主 · 赤苇娘子', ...opts });
}

/** 7. 霜骨绝壁 · 负碑力士（一阶段巨碑正面免疫轻斩；蓄力重劈/居合碎碑后转入狂暴徒手快攻！） */
export function createMonolithRig(x, y, opts = {}) {
  return buildEnemyBase('monolith', x, y, { name: '断碑宗 · 负碑力士', ...opts });
}

/** 8. 绝壁剑冢 Boss · 断剑客沈孤鸿（顺风剑气 + 见切反斩 + 二阶段断剑墨锋延长） */
export function createShenRig(x, y, opts = {}) {
  return buildEnemyBase('shen', x, y, { name: '断碑旧剑师 · 沈孤鸿', ...opts });
}

/** 9. 焚粮荒营 · 玄铁盾卫（正面玄铁塔盾免疫轻斩与箭矢；绕背/火雷反抽/重击破盾！） */
export function createShieldmanRig(x, y, opts = {}) {
  return buildEnemyBase('shieldman', x, y, { name: '玄铁盾卫', ...opts });
}

/** 10. 焚粮荒营 · 火雷掷手（抛掷延迟黑火雷；玩家可挥刀/弹反将黑火雷抽飞回敌阵！） */
export function createBomberRig(x, y, opts = {}) {
  return buildEnemyBase('bomber', x, y, { name: '火雷掷手', ...opts });
}

/** 11. 铁闸关 Boss · 镇关铁壁严拓（一阶段铁盾防线+连雷阵；二阶段弃盾焚营 · 末日焦土火海 + <30% 血量召唤焦焰火卒！） */
export function createYantuoRig(x, y, opts = {}) {
  return buildEnemyBase('yantuo', x, y, { name: '镇关铁壁 · 严拓', ...opts });
}

export function createVineguardRig(x, y, opts = {}) {
  return buildEnemyBase('vineguard', x, y, { name: '苍藤毒卫', ...opts });
}

export function createDartStalkerRig(x, y, opts = {}) {
  return buildEnemyBase('dart_stalker', x, y, { name: '潜蕨吹箭手', ...opts });
}

export function createVineHunterRig(x, y, opts = {}) {
  return buildEnemyBase('vine_hunter', x, y, { name: '苍藤猎手', ...opts });
}

export function createMossBruteRig(x, y, opts = {}) {
  return buildEnemyBase('moss_brute', x, y, { name: '菌甲重卫', ...opts });
}

export function createMireToadRig(x, y, opts = {}) {
  return buildEnemyBase('mire_toad', x, y, { name: '泽沼巨蟾', ...opts });
}

export function createSteppeWolfRig(x, y, opts = {}) {
  return buildEnemyBase('steppe_wolf', x, y, { name: '苍原猎狼', ...opts });
}

export function createSteppeScoutRig(x, y, opts = {}) {
  return buildEnemyBase('steppe_scout', x, y, { name: '牧野风斥候', ...opts });
}

export function createLassoHunterRig(x, y, opts = {}) {
  return buildEnemyBase('lasso_hunter', x, y, { name: '套索牧猎', ...opts });
}

export function createSteppeMaulerRig(x, y, opts = {}) {
  return buildEnemyBase('steppe_mauler', x, y, { name: '夯锤重牧', ...opts });
}

export function createChileWindlordRig(x, y, opts = {}) {
  return buildEnemyBase('chile_windlord', x, y, { name: '敕勒长风主 · 呼延朔', ...opts });
}

export function createThunderHalberdierRig(x, y, opts = {}) {
  return buildEnemyBase('thunder_halberdier', x, y, { name: '引雷铜卒', ...opts });
}

export function createMagnetBruiserRig(x, y, opts = {}) {
  return buildEnemyBase('magnet_bruiser', x, y, { name: '磁锤力士', ...opts });
}

export function createThunderLordRig(x, y, opts = {}) {
  return buildEnemyBase('thunder_lord', x, y, { name: '九霄伏雷君 · 陆沧霆', ...opts });
}

export function createLiuqinglanRig(x, y, opts = {}) {
  return buildEnemyBase('liuqinglan', x, y, { name: '碧渊瘴主 · 柳青岚', ...opts });
}

/** 11.5 严拓二境火海召唤物 · 赤焰火尸（<30% 血量自焦土火海站起：全身燃烧赤红、踉踉跄跄僵尸步逼近主角并蓄爆自爆！） */
export function createFlameMinionRig(x, y, opts = {}) {
  const rig = buildEnemyBase('raider', x, y, {
    name: '赤焰火尸',
    startCombat: true,
    ...opts,
  });
  rig.isFlameMinion = true;
  rig.isFlameSkull = true;
  rig.summonerId = opts.summonerId || 'boss_yantuo';
  rig.faction = opts.faction || 'east';
  rig.hp = 44;
  rig.maxHp = 44;
  rig.maxPosture = 36;
  rig.scale = 0.86;
  rig.awake = true;
  rig.alertState = 'combat';
  rig.flameBladeTimer = 99;
  rig.skullState = 'scurry'; // scurry | fusing | punted | exploded
  rig.skullFuseTimer = 0;
  rig.skullFuseMax = 0.78;
  rig.skullScurryPhase = Math.random() * Math.PI * 2;
  rig.skullPuntVx = 0;
  rig.skullPuntVy = 0;
  rig.skullPuntTimer = 0;
  // 站立式微驼工笔火尸 joints（与真实躯干/头盔高度对齐）
  rig.joints = {
    ground: { x, y },
    head: { x, y: y - 78 },
    chest: { x, y: y - 56 },
    pelvis: { x, y: y - 38 },
    footNear: { x: x - 10, y },
    footFar: { x: x + 10, y },
  };
  return rig;
}

/** 12. 凉州总坛终局 Boss · 玄墨大都督谢无咎（三阶段玄墨长刀+黑火雷阵+血月惊雷！） */
export function createXiewujiuRig(x, y, opts = {}) {
  return buildEnemyBase('xiewujiu', x, y, {
    name: '玄墨大都督 · 谢无咎',
    ...opts,
    story: {
      ...DEFAULT_STORIES.xiewujiu,
      ...(opts.story || {}),
    },
  });
}

/** 为未开战敌兵挂上一句极淡的日常低语（allowInCombat 时可用于 Boss 开战宣言） */
export function setEnemyMurmur(enemy, text, duration = 3.2, { allowInCombat = false } = {}) {
  if (!enemy || enemy.animState === 'dead') return;
  if (!allowInCombat && enemy.alertState === 'combat') return;
  enemy.murmur = { text, life: duration, maxLife: duration, allowInCombat };
}

/** 将敌兵切入实战态（自动清除一切日常低语气泡；裴骁触发拔刀镇关演出） */
export function alertEnemyToCombat(enemy, hero, { onEffect = null, playAwaken = true } = {}) {
  if (!enemy || enemy.animState === 'dead' || enemy.alertState === 'combat') return;
  enemy.alertState = 'combat';
  enemy.awake = true;
  enemy.suspicion = 1;
  enemy.murmur = null;
  enemy.holdingFlask = false;
  if (hero) {
    enemy.facing = Math.atan2(hero.y - enemy.y, hero.x - enemy.x);
    enemy.depthFacing = Math.sin(enemy.facing);
    enemy.faceSign = hero.x >= enemy.x ? 1 : -1;
  } else {
    enemy.faceSign = -1;
  }
  const dAlert = hero ? Math.hypot(hero.x - enemy.x, hero.y - enemy.y) : 240;
  enemy.ai.attackCd = Math.min(enemy.ai.attackCd || 0.24, dAlert < 165 ? 0.16 : 0.24);
  enemy.ai.intent = 'stalk';
  enemy.ai.intentTimer = 0.24;
  if ((enemy.archetype === 'general' || enemy.archetype === 'chiwei' || enemy.archetype === 'shen' || enemy.archetype === 'yantuo' || enemy.archetype === 'xiewujiu' || enemy.archetype === 'liuqinglan' || enemy.archetype === 'chile_windlord' || enemy.archetype === 'thunder_lord') && playAwaken && !enemy._awakenPlayed) {
    enemy._awakenPlayed = true;
    onEffect?.({ type: 'boss_awaken', name: enemy.name, archetype: enemy.archetype, x: enemy.x, y: enemy.y });
    if (enemy.archetype === 'general' && enemy.ai.mode !== 'passive') {
      startEnemyMove(enemy, 'boss_awaken_draw', { onEffect });
    }
  } else if (!enemy.isBoss) {
    onEffect?.({ type: 'enemy_alert', x: enemy.x, y: enemy.y - 108, archetype: enemy.archetype });
  }
}

/** 让未开战敌兵进入「起疑探查」态（听见响动或察觉远处动静） */
export function triggerEnemySuspicion(enemy, sourceX, { onEffect = null, customLine = null, sourceY = null, duration = 2.8 } = {}) {
  if (!enemy || enemy.animState === 'dead' || enemy.alertState === 'combat') return;
  enemy.alertState = 'suspicious';
  enemy.suspicion = Math.max(enemy.suspicion, 0.35);
  enemy.suspiciousTimer = Math.max(enemy.suspiciousTimer, duration);
  enemy.investigateX = sourceX;
  if (sourceY != null) enemy.investigateY = sourceY;
  const sy = sourceY != null ? sourceY : enemy.y;
  enemy.facing = Math.atan2(sy - enemy.y, sourceX - enemy.x);
  enemy.depthFacing = Math.sin(enemy.facing);
  enemy.faceSign = sourceX >= enemy.x ? 1 : -1;
  enemy.holdingFlask = false;
  const lines = enemy.story.suspiciousLines || [];
  const line = customLine || (lines.length ? lines[Math.floor(Math.random() * lines.length)] : null);
  if (line && !enemy.murmur) setEnemyMurmur(enemy, line, 2.2);
  onEffect?.({ type: 'enemy_suspicious', x: enemy.x, y: enemy.y - 108 });
}

/** 点灯后引导选中的存活守卫沿既定有限路点赴茶棚放械落座（绝不复活尸体；读档可直落静态构图） */
export function beginAfterlightRest(enemy, {
  targetX, targetY, faceSign = -1, immediate = false, offscreenEntry = null, waypoints = null,
} = {}) {
  if (!enemy || enemy.animState === 'dead') return;
  enemy.standDown = true;
  enemy.standDownRemarked = true;
  enemy.alertState = 'routine';
  enemy.awake = false;
  enemy.suspicion = 0;
  enemy.combat.activeMove = null;
  enemy.activeArc = null;
  enemy.murmur = null;
  enemy.holdingFlask = false;
  enemy.animState = 'stalk';
  enemy.vx = 0;
  enemy.vy = 0;
  enemy.afterlightTarget = { x: targetX, y: targetY, faceSign };
  if (immediate) {
    enemy.x = targetX;
    enemy.y = targetY;
    enemy.faceSign = faceSign;
    enemy.facing = faceSign === 1 ? 0.14 : (Math.PI - 0.14);
    enemy.depthFacing = 0.14;
    enemy.afterlightState = 'resting';
    enemy.afterlightT = 1;
    enemy.afterlightWaypoints = null;
    enemy.afterlightWpIdx = 0;
    enemy.weaponGrounded = true;
  } else {
    if (offscreenEntry) {
      enemy.x = offscreenEntry.x;
      enemy.y = offscreenEntry.y;
    }
    enemy.afterlightWaypoints = Array.isArray(waypoints) && waypoints.length
      ? waypoints.map((wp) => ({ x: wp.x, y: wp.y }))
      : [{ x: targetX, y: targetY }];
    enemy.afterlightWpIdx = 0;
    enemy.afterlightState = 'approaching';
    enemy.afterlightT = 0;
    enemy.weaponGrounded = false;
  }
}

// 四位区域首领均支持残血进入「单膝待决」（E 键收刀结盟 / J 键斩落斩杀），彻底消除强制投降串线！
const MERCY_CAPABLE_BOSSES = new Set(['general', 'chiwei', 'shen', 'yantuo']);

function triggerBossYield(enemy, { knockX = 0, dmg = 0, onEffect = null } = {}) {
  if (!enemy || enemy.yielded || enemy.animState === 'dead') return;
  enemy.yielded = true;
  enemy.hp = 1;
  enemy.posture = enemy.maxPosture;
  enemy.burnTimer = 0;
  enemy.burnTick = 0;
  enemy.oiledTimer = 0;
  enemy.frozenTimer = 0;
  enemy.stunTimer = 0;
  enemy.inShadowStealth = false;
  enemy.standDown = true;
  enemy.weaponGrounded = true;
  enemy.awake = false;
  enemy.alertState = 'routine';
  enemy.suspicion = 0;
  enemy.combat.activeMove = null;
  enemy.activeArc = null;
  enemy.glintFlash = null;
  enemy.animState = 'stalk';
  enemy.vx = (knockX || (-enemy.faceSign * 140)) * 0.5;
  enemy.vy = 0;
  onEffect?.({
    type: 'boss_yielded',
    enemy,
    x: enemy.x, y: enemy.y - 72,
    faceSign: knockX >= 0 ? 1 : -1,
    dmg,
    hitstop: 0.14,
    shake: 15,
    zoom: 0.08,
  });
}

function triggerDeath(enemy, { knockX = 0, dmg = 0, label = null, isExec = false, onEffect = null } = {}) {
  if (!enemy || enemy.animState === 'dead' || enemy.yielded) return;
  enemy.animState = 'dead';
  enemy.deathT = 0;
  enemy.burnTimer = 0;
  enemy.burnTick = 0;
  enemy.combat.activeMove = null;
  enemy.activeArc = null;
  enemy.murmur = null;
  enemy.holdingFlask = false;
  enemy.posture = enemy.maxPosture;
  enemy.vx = knockX || (-enemy.faceSign * 160);
  onEffect?.({
    type: isExec ? 'execution_hit' : 'enemy_defeated',
    enemy,
    x: enemy.x, y: enemy.y - 72,
    faceSign: knockX >= 0 ? 1 : -1,
    dmg, label,
    hitstop: isExec ? 0.16 : 0.11,
    shake: isExec ? 19 : 13,
    zoom: isExec ? 0.095 : 0.055,
  });
}

/** 环境机关直接打击敌兵（火油爆燃 / 残柱塌砸） */
export function applyEnvHazardToEnemy(enemy, { dmg = 34, postureDmg = 48, knockX = 0, ignite = false, label = '火油爆燃', mercyEligible = false, onEffect = null } = {}) {
  if (enemy.animState === 'dead' || enemy.animState === 'mercy_kneel' || enemy.yielded || (enemy.isBoss && enemy.standDown)) return { outcome: 'none' };
  enemy.awake = true;
  enemy.alertState = 'combat';
  enemy.murmur = null;
  enemy.holdingFlask = false;
  if (MERCY_CAPABLE_BOSSES.has(enemy.archetype) && mercyEligible && !enemy.mercyTriggered && enemy.hp - dmg <= 0) {
    enemy.mercyTriggered = true;
    enemy.hp = 1;
    enemy.posture = enemy.maxPosture;
    enemy.burnTimer = 0;
    enemy.oiledTimer = 0;
    enemy.mercyLockTimer = 0.75;
    enemy.animState = 'mercy_kneel';
    enemy.combat.activeMove = null;
    enemy.activeArc = null;
    enemy.glintFlash = null;
    enemy.vx += knockX * 0.45;
    enemy.hitFlash = 0.24;
    onEffect?.({
      type: 'posture_break',
      x: enemy.x, y: enemy.y - 84, faceSign: enemy.faceSign,
      hitstop: 0.14, shake: 15, zoom: 0.08,
    });
    return { outcome: 'mercy_kneel', dmg };
  }
  enemy.hp = Math.max(0, enemy.hp - dmg);
  enemy.posture = Math.min(enemy.maxPosture, enemy.posture + postureDmg);
  enemy.postureRegenDelay = 3.2;
  enemy.hitFlash = 0.24;
  enemy.vx += knockX;
  if (ignite) {
    enemy.burnTimer = Math.max(enemy.burnTimer, 3.8);
    enemy.oiledTimer = 0;
  }
  if ((enemy.archetype === 'shieldman' || enemy.archetype === 'yantuo') && enemy.shieldIntact) {
    enemy.shieldHp = Math.max(0, (enemy.shieldHp || 2) - 2);
    if (enemy.shieldHp <= 0) {
      enemy.shieldIntact = false;
      enemy.posture = Math.min(enemy.maxPosture, enemy.posture + 36);
      onEffect?.({ type: 'shield_shatter', x: enemy.x + enemy.faceSign * 18, y: enemy.y - 64, faceSign: enemy.faceSign });
    }
  }
  if (enemy.hp <= 0) {
    triggerDeath(enemy, { knockX, dmg, label, onEffect });
    return { outcome: 'killed', dmg };
  }
  checkBossPhase2(enemy, onEffect);
  if (enemy.posture >= enemy.maxPosture) {
    triggerEnemyStagger(enemy, onEffect);
    return { outcome: 'staggered', dmg };
  }
  const envMat = enemy.archetype === 'monolith' && enemy.steleIntact
    ? 'stone'
    : (enemy.profile.armorType || 'cloth');
  startEnemyMove(enemy, enemy.profile.hurtMove, { onEffect: null });
  onEffect?.({ type: 'enemy_env_hit', material: envMat, x: enemy.x, y: enemy.y - 72, dmg, label });
  return { outcome: 'hit', dmg };
}

/** 主角完美弹反羽箭反杀敌兵（对弓手瞬间破势或斩杀，对近战兵大幅削势！） */
export function applyReflectedArrowHit(enemy, { dmg = 48, postureDmg = 68, knockX = 0, fiery = false, onEffect = null } = {}) {
  if (!enemy || enemy.animState === 'dead' || enemy.animState === 'mercy_kneel' || enemy.yielded || (enemy.isBoss && enemy.standDown)) return { outcome: 'none' };
  enemy.awake = true;
  enemy.alertState = 'combat';
  enemy.murmur = null;
  enemy.holdingFlask = false;
  const finalDmg = enemy.archetype === 'archer' ? Math.max(dmg, Math.ceil(enemy.maxHp * 0.72)) : dmg;
  const finalPosture = enemy.archetype === 'archer' ? enemy.maxPosture : postureDmg;
  enemy.hp = Math.max(0, enemy.hp - finalDmg);
  enemy.posture = Math.min(enemy.maxPosture, enemy.posture + finalPosture);
  enemy.postureRegenDelay = 3.4;
  enemy.hitFlash = 0.24;
  enemy.vx += knockX;
  if (fiery) enemy.burnTimer = Math.max(enemy.burnTimer, 3.2);

  if (enemy.hp <= 0) {
    triggerDeath(enemy, { knockX, dmg: finalDmg, isExec: false, onEffect });
    return { outcome: 'killed', dmg: finalDmg };
  }
  checkBossPhase2(enemy, onEffect);
  if (enemy.posture >= enemy.maxPosture) {
    triggerEnemyStagger(enemy, onEffect);
    return { outcome: 'staggered', dmg: finalDmg };
  }
  startEnemyMove(enemy, enemy.profile.hurtMove, { onEffect: null });
  const refMat = enemy.archetype === 'monolith' && enemy.steleIntact
    ? 'stone'
    : (enemy.profile.armorType || 'cloth');
  onEffect?.({
    type: 'enemy_hit_heavy',
    material: refMat,
    x: enemy.x, y: enemy.y - 76, faceSign: knockX >= 0 ? 1 : -1,
    dmg: finalDmg, hitstop: 0.06, shake: 10, zoom: 0.04,
  });
  return { outcome: 'hit', dmg: finalDmg };
}

function getBossPhaseFloor(enemy) {
  if (!enemy || !enemy.isBoss) return 0;
  if (enemy.archetype === 'xiewujiu') {
    if (!enemy.phase2) return Math.floor(enemy.maxHp * 0.68);
    if (!enemy.phase3) return Math.floor(enemy.maxHp * 0.36);
    return 0;
  }
  if (!enemy.phase2 && (enemy.archetype === 'general' || enemy.archetype === 'chiwei' || enemy.archetype === 'shen' || enemy.archetype === 'yantuo' || enemy.archetype === 'liuqinglan' || enemy.archetype === 'chile_windlord' || enemy.archetype === 'thunder_lord')) {
    return Math.floor(enemy.maxHp * 0.55);
  }
  return 0;
}

function checkBossPhase2(enemy, onEffect) {
  const triggerYantuoP2 = enemy.archetype === 'yantuo' && (!enemy.shieldIntact || enemy.hp <= enemy.maxHp * 0.56);
  const triggerXieP2 = enemy.archetype === 'xiewujiu' && enemy.hp <= enemy.maxHp * 0.68;
  const triggerStdP2 = (enemy.archetype === 'general' || enemy.archetype === 'chiwei' || enemy.archetype === 'shen' || enemy.archetype === 'liuqinglan' || enemy.archetype === 'chile_windlord' || enemy.archetype === 'thunder_lord') && enemy.hp <= enemy.maxHp * 0.55;
  if (!enemy.phase2 && enemy.hp > 0 && (triggerStdP2 || triggerYantuoP2 || triggerXieP2)) {
    enemy.phase2 = true;
    enemy.staggerTimer = 0;
    enemy.staggerHitCount = 0;
    enemy.phaseInvulnTimer = 0.85;
    enemy.ai.hitStreak = 0;
    enemy.ai.attackCd = Math.min(enemy.ai.attackCd, 0.24);
    if (enemy.archetype === 'chiwei') enemy.snuffCd = Math.min(enemy.snuffCd || 1, 0.45);
    if (enemy.archetype === 'general') {
      enemy.flameBladeTimer = Math.max(enemy.flameBladeTimer || 0, 14.0);
    }
    if (enemy.archetype === 'shen') enemy.bladeLen = 104;
    if (enemy.archetype === 'chile_windlord') enemy.bladeLen = 114;
    if (enemy.archetype === 'thunder_lord') enemy.bladeLen = 116;
    if (enemy.archetype === 'liuqinglan') {
      enemy.miasmaShield = enemy.maxMiasmaShield || 100;
      enemy.miasmaShieldActive = true;
      enemy.miasmaShieldRegenCd = 0;
    }
    if (enemy.archetype === 'xiewujiu') {
      enemy.bladeLen = 114;
      if (enemy.m3Stats) enemy.m3Stats.phase2Transitions = (enemy.m3Stats.phase2Transitions || 0) + 1;
    }
    if (enemy.archetype === 'yantuo') {
      enemy.shieldIntact = false;
      enemy.shieldHp = 0;
      enemy.bladeLen = 110;
    }
    enemy.posture = Math.min(enemy.posture, Math.round(enemy.maxPosture * 0.25));
    startEnemyMove(enemy, 'boss_phase_roar', { onEffect: null });
    onEffect?.({ type: 'boss_phase2', x: enemy.x, y: enemy.y - 108, name: enemy.name, archetype: enemy.archetype, boss: enemy });
    return;
  }
  if (enemy.archetype === 'xiewujiu' && enemy.phase2 && !enemy.phase3 && enemy.hp > 0 && enemy.hp <= enemy.maxHp * 0.36) {
    enemy.phase3 = true;
    if (enemy.m3Stats) enemy.m3Stats.phase3Transitions = (enemy.m3Stats.phase3Transitions || 0) + 1;
    enemy.staggerTimer = 0;
    enemy.staggerHitCount = 0;
    enemy.phaseInvulnTimer = 0.85;
    enemy.ai.hitStreak = 0;
    enemy.bladeLen = 122;
    enemy.posture = Math.min(enemy.posture, Math.round(enemy.maxPosture * 0.22));
    startEnemyMove(enemy, 'boss_phase_roar', { onEffect: null });
    onEffect?.({ type: 'boss_phase3', x: enemy.x, y: enemy.y - 108, name: enemy.name, archetype: enemy.archetype, boss: enemy });
  }
}

function weaponClassForEnemy(enemy) {
  if (!enemy) return '';
  const arch = enemy.archetype;
  if (arch === 'general' || arch === 'chile_windlord' || arch === 'thunder_lord') return 'modao_heavy';
  if (arch === 'yantuo' || arch === 'shieldman' || arch === 'monolith' || arch === 'steppe_mauler' || arch === 'magnet_bruiser') return 'shield_iron';
  if (arch === 'liuqinglan') return 'fan_jade';
  if (arch === 'shen' || arch === 'chiwei' || arch === 'xiewujiu' || arch === 'vine_hunter' || arch === 'vineguard') return 'sword_light';
  if (arch === 'spearman' || arch === 'thunder_halberdier') return 'spear_pole';
  return '';
}

/**
 * 全局 Boss 防复读 + 单招冷却加权选招导演（彻底消灭全图 Boss 连续抽同一招的机械感！）
 * - 强制屏蔽上一招（候选 >= 2 时权重归零，零连续复读）
 * - 对倒数第二招降权至 0.28×，对处于单招冷却中的强招降权至 0.08×
 * - 自动记录招式多样性遥测供 boss_pacing / peixiao 门禁量化校验
 */
function pickBossMove(enemy, candidates, { onEffect = null } = {}) {
  const ai = enemy.ai;
  if (!ai.recentMoves) ai.recentMoves = [];
  if (!ai.moveCooldowns) ai.moveCooldowns = Object.create(null);
  const valid = candidates.filter((c) => c && c.id && ENEMY_MOVES[c.id] && (c.weight || 0) > 0);
  if (!valid.length) return null;

  const last1 = ai.recentMoves.length > 0 ? ai.recentMoves[ai.recentMoves.length - 1] : null;
  const last2 = ai.recentMoves.length > 1 ? ai.recentMoves[ai.recentMoves.length - 2] : null;
  const scored = valid.map((c) => {
    let w = c.weight;
    if (valid.length >= 2 && c.id === last1) w = 0;
    else if (c.id === last2) w *= 0.28;
    if ((ai.moveCooldowns[c.id] || 0) > 0) w *= 0.08;
    return { ...c, effW: w };
  });

  let totalW = scored.reduce((s, c) => s + c.effW, 0);
  if (totalW <= 0.0001) {
    // 兜底：若全部处于冷却，仍优先避开上一招
    for (const c of scored) c.effW = (valid.length >= 2 && c.id === last1) ? 0.01 : Math.max(0.1, c.weight);
    totalW = scored.reduce((s, c) => s + c.effW, 0);
  }
  let r = Math.random() * totalW;
  let chosen = scored[scored.length - 1];
  for (let i = 0; i < scored.length; i++) {
    r -= scored[i].effW;
    if (r <= 0) { chosen = scored[i]; break; }
  }

  if (!enemy._aiVarietyStats) enemy._aiVarietyStats = { totalPicks: 0, immediateRepeats: 0, uniqueMoves: [] };
  enemy._aiVarietyStats.totalPicks += 1;
  if (last1 && chosen.id === last1) enemy._aiVarietyStats.immediateRepeats += 1;
  if (!enemy._aiVarietyStats.uniqueMoves.includes(chosen.id)) enemy._aiVarietyStats.uniqueMoves.push(chosen.id);

  ai.recentMoves.push(chosen.id);
  if (ai.recentMoves.length > 3) ai.recentMoves.shift();
  if (chosen.cd && chosen.cd > 0) {
    ai.moveCooldowns[chosen.id] = chosen.cd;
  }
  startEnemyMove(enemy, chosen.id, { onEffect });
  return chosen.id;
}

function pickBossRetaliationMove(enemy, { onEffect = null, preferRanged = false } = {}) {
  const arch = enemy.archetype;
  if (arch === 'general') {
    const pool = [
      { id: 'modao_backstep_drag', weight: 0.30, cd: 3.6 },
      { id: 'modao_pommel_bash', weight: 0.22, cd: 3.4 },
      { id: 'modao_delay_feint', weight: 0.22, cd: 2.8 },
      { id: 'modao_counter', weight: 0.16, cd: 2.8 },
      { id: enemy.phase2 ? 'modao_iaido_chain_1' : 'modao_iaido_flash', weight: preferRanged ? 0.30 : 0.14, cd: 4.6 },
    ];
    if (enemy.phase2) pool.push({ id: 'modao_whirl_cleave', weight: 0.18, cd: 4.8 });
    return pickBossMove(enemy, pool, { onEffect });
  }
  if (arch === 'shen') {
    return pickBossMove(enemy, [
      { id: 'shen_riposte_flash', weight: 0.34, cd: 2.8 },
      { id: 'shen_blink_sheath', weight: 0.32, cd: 3.8 },
      { id: 'shen_counter_stance', weight: 0.22, cd: 4.0 },
      { id: 'shen_swift_1', weight: 0.18, cd: 2.4 },
    ], { onEffect });
  }
  if (arch === 'chiwei') {
    return pickBossMove(enemy, [
      { id: 'chiwei_backflip', weight: 0.36, cd: 3.2 },
      { id: 'chiwei_phantom_cross', weight: 0.34, cd: 3.6 },
      { id: 'chiwei_crimson_arc', weight: 0.30, cd: 2.8 },
    ], { onEffect });
  }
  if (arch === 'yantuo') {
    const pool = enemy.phase2
      ? [
          { id: 'yantuo_quake_ring', weight: 0.36, cd: 4.2 },
          { id: 'yantuo_flame_cleave', weight: 0.34, cd: 3.0 },
          { id: 'yantuo_inferno_whirl', weight: 0.30, cd: 4.6 },
        ]
      : [
          { id: 'yantuo_shield_charge', weight: 0.36, cd: 3.8 },
          { id: 'yantuo_heavy_chop', weight: 0.34, cd: 2.6 },
          { id: 'yantuo_bastion_brace', weight: 0.30, cd: 4.2 },
        ];
    return pickBossMove(enemy, pool, { onEffect });
  }
  if (arch === 'xiewujiu') {
    const pool = enemy.phase3
      ? [
          { id: 'xw_iaido_duel', weight: 0.34, cd: 3.8 },
          { id: 'xw_rapid_duel_flurry', weight: 0.34, cd: 3.2 },
          { id: 'xw_eclipse_cleft', weight: 0.32, cd: 4.0 },
        ]
      : enemy.phase2
        ? [
            { id: 'xw_blood_sword_array', weight: 0.36, cd: 3.8 },
            { id: 'xw_counter_riposte', weight: 0.32, cd: 2.8 },
            { id: 'xw_eclipse_cleft', weight: 0.32, cd: 3.6 },
          ]
        : [
            { id: 'xw_counter_riposte', weight: 0.42, cd: 2.6 },
            { id: 'xw_ink_surge_sweep', weight: 0.32, cd: 3.0 },
            { id: 'xw_ceremonial_cleave', weight: 0.26, cd: 2.8 },
          ];
    return pickBossMove(enemy, pool, { onEffect });
  }
  return pickBossMove(enemy, [{ id: enemy.profile.counterMove, weight: 1 }], { onEffect });
}

export function startEnemyMove(enemy, moveId, { onEffect = null } = {}) {
  const move = ENEMY_MOVES[moveId];
  if (!move) return;
  const c = enemy.combat;
  c.activeMove = move;
  c.elapsed = 0;
  c.lungeTriggered = false;
  c.activeTriggered = false;
  c.sheathSoundPlayed = false;
  c.iaidoFlashTriggered = false;
  c.inkSplashTriggered = false;
  c.inkWaveTriggered = false;
  c.blinkFlankTriggered = false;
  c.impactTriggered = false;
  c.glintTriggered = false;
  c.drawSoundPlayed = false;
  c.arrowFired = false;
  c.burstFireIdx = 0;
  c.smokeBurstFired = false;
  c.venomLobFired = false;
  c.windBladesFired = false;
  c.hornSummonFired = false;
  c.skyRitualFired = false;
  c.xieRitualFired = false;
  c.magnetShockFired = false;
  c.vortexSporeFired = false;
  c.hookFired = false;
  c.waveFired = false;
  c.bombFired = false;
  c.secondGlintTriggered = false;
  c.hazardSpawned = false;
  c.roarTriggered = false;
  c.didHitHero = false;
  c.hitPillars = new Set();
  c.parriedByHero = false;
  enemy.animState = move.isHurt ? 'hurt' : 'attack';
  enemy.activeArc = null;
  enemy.ai.guardTimer = 0;
  enemy.ai.warnSignaled = false;
  enemy.holdingFlask = false;
  enemy.murmur = null;
  enemy.poseBlendRate = move.isHurt ? 26 : 18;

  if (move.unblockable) {
    onEffect?.({ type: 'enemy_unblockable_warn', x: enemy.x, y: enemy.y - 130, faceSign: enemy.faceSign, archetype: enemy.archetype, moveId: move.id });
  } else if (move.isHornCall) {
    onEffect?.({ type: 'cw_wolf_horn_start', x: enemy.x, y: enemy.y, faceSign: enemy.faceSign });
  } else if (move.isSkyRitual) {
    onEffect?.({ type: 'tl_sky_ritual_start', x: enemy.x, y: enemy.y, faceSign: enemy.faceSign });
  } else if (move.isXieRitual) {
    onEffect?.({ type: 'xw_ink_ritual_start', x: enemy.x, y: enemy.y, faceSign: enemy.faceSign });
  } else if (move.isReposition) {
    onEffect?.({ type: 'enemy_whoosh_light', x: enemy.x, y: enemy.y - 44, faceSign: enemy.faceSign, archetype: enemy.archetype, moveId: move.id });
  } else if (move.isEvade) {
    onEffect?.({ type: 'dash', x: enemy.x, y: enemy.y });
  }
}

/** 敌将受击或格挡响应 */
export function applyHitToEnemy(enemy, hero, move, { onEffect = null, mercyEligible = false } = {}) {
  if (enemy.animState === 'dead' || enemy.yielded || (enemy.isBoss && enemy.standDown)) return { outcome: 'none' };
  // 单膝待决保护期内免疫连招误杀，确保玩家能看清并从容选择 E 结盟或 J 斩杀
  if (enemy.animState === 'mercy_kneel' && (enemy.mercyLockTimer || 0) > 0) return { outcome: 'none' };
  // 焦焰小骷髅专属受击：脆血 1-2 刀可斩灭不伤身；重劈/拔刀打中蓄爆小骷髅直接抽飞回轰严拓！
  if (enemy.isFlameSkull) {
    const isPunt = Boolean(move.heavy || move.isIaido || move.guardBreak) && enemy.skullState === 'fusing';
    if (isPunt) {
      enemy.skullState = 'punted';
      enemy.skullPuntTimer = 0.55;
      enemy.hitFlash = 0.20;
      const eAng = typeof hero.facing === 'number' ? hero.facing : (hero.faceSign === 1 ? 0 : Math.PI);
      enemy.skullPuntVx = Math.cos(eAng) * 560;
      enemy.skullPuntVy = Math.sin(eAng) * 420;
      onEffect?.({ type: 'yantuo_bomb_bat', x: enemy.x, y: enemy.y - 22 });
      return { outcome: 'hit', dmg: 12 };
    }
    const skDmg = Math.max(22, move.dmg || 22);
    enemy.hp = Math.max(0, enemy.hp - skDmg);
    enemy.hitFlash = 0.18;
    const toHX = hero.x - enemy.x, toHY = hero.y - enemy.y, toHD = Math.hypot(toHX, toHY) || 1;
    enemy.vx = -(toHX / toHD) * 185;
    enemy.vy = -(toHY / toHD) * 125;
    if (enemy.hp <= 0) {
      enemy.skullState = 'exploded';
      triggerDeath(enemy, { knockX: -(toHX / toHD) * 190, dmg: skDmg, isExec: false, onEffect });
      return { outcome: 'killed', dmg: skDmg };
    }
    onEffect?.({ type: 'enemy_hit_light', material: 'stone', x: enemy.x, y: enemy.y - 24, faceSign: hero.faceSign, dmg: skDmg, hitstop: 0.04, shake: 5 });
    return { outcome: 'hit', dmg: skDmg };
  }

  // Boss 转阶段霸体震场保护（防止转场动画期间被一顿乱砍跳过二境！）
  if (enemy.isBoss && (enemy.phaseInvulnTimer || 0) > 0 && !move.isExecution) {
    enemy.hitFlash = 0.06;
    onEffect?.({ type: 'enemy_guard', material: enemy.profile.armorType || 'heavy', x: enemy.x, y: enemy.y - 72, faceSign: -enemy.faceSign, hitstop: 0.03, shake: 4 });
    return { outcome: 'phase_guarded', dmg: 0 };
  }

  const wasUnaware = enemy.alertState !== 'combat';
  if (wasUnaware) {
    enemy.alertState = 'combat';
    enemy.awake = true;
    enemy.murmur = null;
    enemy.holdingFlask = false;
  }

  const f = enemy.faceSign;
  const eAng = typeof enemy.facing === 'number' ? enemy.facing : (f === 1 ? 0 : Math.PI);
  const toHX = hero.x - enemy.x;
  const toHY = hero.y - enemy.y;
  const toHD = Math.hypot(toHX, toHY) || 1;
  const heroViewDot = (toHX / toHD) * Math.cos(eAng) + (toHY / toHD) * Math.sin(eAng);
  const heroInFront = heroViewDot >= -0.22;
  const hasEmberStrike = Boolean(hero && hero.combat && hero.combat.emberTimer > 0);
  const canGuard = (
    !wasUnaware
    && heroInFront
    && !move.guardBreak
    && !hasEmberStrike
    && !move.isExecution
    && enemy.animState !== 'staggered'
    && enemy.animState !== 'mercy_kneel'
    && enemy.animState !== 'hurt'
    && (!enemy.combat.activeMove || enemy.ai.guardTimer > 0)
    && enemy.ai.mode !== 'passive'
  );

  // Phase E1-R2 菌甲重卫专属机制：正面厚木甲削弱轻斩，重劈/居合/绕背斩破其背负活体孢囊将当场引爆翠绿瘴雾反伤四周！
  if (enemy.archetype === 'moss_brute' && enemy.sporeSacIntact && !move.isExecution && !move.isStealthKill) {
    const canRupture = Boolean(!heroInFront || move.heavy || move.guardBreak || move.isIaido || hasEmberStrike);
    if (!canRupture) {
      enemy.posture = Math.min(enemy.maxPosture, enemy.posture + 8);
      enemy.hp = Math.max(1, enemy.hp - Math.max(3, Math.round((move.dmg || 14) * 0.35)));
      enemy.hitFlash = 0.09;
      onEffect?.({ type: 'enemy_guard', material: 'stone', x: (hero.x + enemy.x) * 0.5, y: (hero.y + enemy.y) * 0.5 - 66, faceSign: -f, angle: Math.atan2(-toHY, -toHX), hitstop: 0.045, shake: 6 });
      return { outcome: 'bark_glanced' };
    }
    enemy.sporeSacHp = Math.max(0, (enemy.sporeSacHp || 2) - (move.heavy || !heroInFront ? 2 : 1));
    if (enemy.sporeSacHp <= 0) {
      enemy.sporeSacIntact = false;
      enemy.posture = Math.min(enemy.maxPosture, enemy.posture + 42);
      enemy.stunTimer = Math.max(enemy.stunTimer || 0, 1.35);
      onEffect?.({ type: 'moss_sac_rupture', x: enemy.x, y: enemy.y, r: 165, owner: enemy });
    }
  }

  // 负碑力士专属机制：持碑态正面轻斩直接弹刀无伤；需绕背、或用重劈/崩山/居合/燃锋震裂石碑（碎碑后转入狂暴徒手！）
  if (enemy.archetype === 'monolith' && enemy.steleIntact && heroInFront && !move.isExecution && !move.isStealthKill) {
    const canCrackStele = Boolean(move.heavy || move.guardBreak || move.isIaido || hasEmberStrike);
    if (!canCrackStele) {
      enemy.posture = Math.min(enemy.maxPosture, enemy.posture + 6);
      enemy.hitFlash = 0.08;
      const midX = (hero.x + enemy.x) * 0.5;
      const midY = (hero.y + enemy.y) * 0.5 - 70;
      onEffect?.({ type: 'enemy_guard', material: 'stone', x: midX, y: midY, faceSign: -f, angle: Math.atan2(-toHY, -toHX), hitstop: 0.055, shake: 8 });
      if (hero && hero.vx != null) hero.vx = (toHX / toHD) * 145;
      return { outcome: 'stele_deflected' };
    }
    const crackPower = move.isPlunge ? 2 : ((hero && hero.skills && hero.skills.ironBreaker && move.heavy) ? 2 : 1);
    enemy.steleHp = Math.max(0, (enemy.steleHp || 2) - crackPower);
    if (enemy.steleHp <= 0) {
      enemy.steleIntact = false;
      enemy.berserkMode = true;
      enemy.posture = Math.min(enemy.maxPosture, enemy.posture + 36);
      setEnemyMurmur(enemy, '碑碎了……那就拿命来填！', 2.4);
      onEffect?.({ type: 'stele_shatter', x: enemy.x + f * 18, y: enemy.y - 68, faceSign: hero.faceSign });
    } else {
      onEffect?.({ type: 'pillar_crack', x: enemy.x + f * 18, y: enemy.y - 60, faceSign: hero.faceSign });
    }
  }

  // 玄铁盾卫 / 严拓（一阶段）塔盾正面防线：普通轻斩弹刀；绕背、抽飞火雷、重劈崩山或居合可破盾！
  if ((enemy.archetype === 'shieldman' || enemy.archetype === 'yantuo') && enemy.shieldIntact && heroInFront && !move.isExecution && !move.isStealthKill) {
    const canBreakShield = Boolean(move.heavy || move.guardBreak || move.isIaido || hasEmberStrike);
    if (!canBreakShield) {
      enemy.posture = Math.min(enemy.maxPosture, enemy.posture + 7);
      enemy.hitFlash = 0.08;
      const midX = (hero.x + enemy.x) * 0.5;
      const midY = (hero.y + enemy.y) * 0.5 - 70;
      onEffect?.({
        type: enemy.archetype === 'yantuo' ? 'yantuo_shield_clang' : 'enemy_guard',
        material: 'heavy', x: midX, y: midY, faceSign: -f, angle: Math.atan2(-toHY, -toHX), hitstop: 0.055, shake: 8,
      });
      if (enemy.archetype === 'yantuo' && !enemy.murmur) {
        setEnemyMurmur(enemy, '“轻锋岂能撼动玄铁重壁！”', 1.8, { allowInCombat: true });
      }
      if (hero && hero.vx != null) hero.vx = (toHX / toHD) * 155;
      return { outcome: 'shield_deflected' };
    }
    if (enemy.archetype === 'yantuo' && enemy.combat.activeMove && enemy.combat.activeMove.isBastionBrace) {
      enemy.combat.activeMove = null;
      enemy.posture = Math.min(enemy.maxPosture, enemy.posture + 34);
    }
    const shieldDmg = move.isPlunge ? 2 : ((hero && hero.skills && (hero.skills.ironBreaker || hero.skills.shatterGuard) && move.heavy) ? 2 : 1);
    enemy.shieldHp = Math.max(0, (enemy.shieldHp || 2) - shieldDmg);
    if (enemy.shieldHp <= 0) {
      enemy.shieldIntact = false;
      enemy.posture = Math.min(enemy.maxPosture, enemy.posture + 40);
      onEffect?.({ type: 'shield_shatter', x: enemy.x + f * 20, y: enemy.y - 66, faceSign: hero.faceSign });
      checkBossPhase2(enemy, onEffect);
    } else {
      onEffect?.({ type: 'pillar_crack', x: enemy.x + f * 20, y: enemy.y - 60, faceSign: hero.faceSign });
    }
  }

  // M3 敕勒长风主 · 呼延朔「吹角聚狼」蓄力打断博弈：重劈/拔刀斩/破防技直接斩断号角，取消刷狼并巨额反噬架势！
  if (
    enemy.archetype === 'chile_windlord'
    && enemy.combat.activeMove
    && enemy.combat.activeMove.isHornCall
    && !enemy.combat.hornSummonFired
    && !move.isExecution
    && !move.isStealthKill
  ) {
    const canBreakHorn = Boolean(move.heavy || move.isIaido || move.guardBreak || hasEmberStrike);
    if (canBreakHorn) {
      enemy.combat.activeMove = null;
      enemy.activeArc = null;
      enemy._wolfHornCd = 18.0;
      enemy.posture = Math.min(enemy.maxPosture, (enemy.posture || 0) + 48);
      enemy.animState = 'staggered';
      enemy.staggerTimer = Math.max(enemy.staggerTimer || 0, 2.4);
      enemy.hitFlash = 0.24;
      if (enemy.m3Stats) enemy.m3Stats.hornInterrupts = (enemy.m3Stats.hornInterrupts || 0) + 1;
      setEnemyMurmur(enemy, '“唔……号角竟被斩断！”', 2.4, { allowInCombat: true });
      onEffect?.({ type: 'cw_horn_interrupted', x: enemy.x, y: enemy.y - 72, boss: enemy, faceSign: hero.faceSign });
    }
  }

  // N2 九霄伏雷君 · 陆沧霆「引雷聚穹」吟唱打断博弈：重劈/拔刀斩/破防技斩断聚雷，取消天穹落雷并反噬 +50 架势！
  if (
    enemy.archetype === 'thunder_lord'
    && enemy.combat.activeMove
    && enemy.combat.activeMove.isSkyRitual
    && !enemy.combat.skyRitualFired
    && !move.isExecution
    && !move.isStealthKill
  ) {
    const canBreakRitual = Boolean(move.heavy || move.isIaido || move.guardBreak || hasEmberStrike);
    if (canBreakRitual) {
      enemy.combat.activeMove = null;
      enemy.activeArc = null;
      enemy._skyRitualCd = 16.0;
      enemy.posture = Math.min(enemy.maxPosture, (enemy.posture || 0) + 50);
      enemy.animState = 'staggered';
      enemy.staggerTimer = Math.max(enemy.staggerTimer || 0, 2.5);
      enemy.hitFlash = 0.24;
      if (enemy.m3Stats) enemy.m3Stats.ritualInterrupts = (enemy.m3Stats.ritualInterrupts || 0) + 1;
      setEnemyMurmur(enemy, '“唔……九霄雷势竟被斩散！”', 2.4, { allowInCombat: true });
      onEffect?.({ type: 'tl_ritual_interrupted', x: enemy.x, y: enemy.y - 74, boss: enemy, faceSign: hero.faceSign });
    }
  }

  // N3 玄墨大都督 · 谢无咎「血月聚墨阵」吟唱打断博弈：重劈/拔刀斩/破防技斩断血月聚墨，反噬 +55 架势并触发大破势！
  if (
    enemy.archetype === 'xiewujiu'
    && enemy.combat.activeMove
    && enemy.combat.activeMove.isXieRitual
    && !enemy.combat.xieRitualFired
    && !move.isExecution
    && !move.isStealthKill
  ) {
    const canBreakXieRitual = Boolean(move.heavy || move.isIaido || move.guardBreak || hasEmberStrike);
    if (canBreakXieRitual) {
      enemy.combat.activeMove = null;
      enemy.activeArc = null;
      enemy._xieRitualCd = 16.0;
      enemy.posture = Math.min(enemy.maxPosture, (enemy.posture || 0) + 55);
      enemy.animState = 'staggered';
      enemy.staggerTimer = Math.max(enemy.staggerTimer || 0, 2.5);
      enemy.hitFlash = 0.24;
      if (enemy.m3Stats) enemy.m3Stats.ritualInterrupts = (enemy.m3Stats.ritualInterrupts || 0) + 1;
      setEnemyMurmur(enemy, '“哼……竟敢斩断本督血墨阵！”', 2.4, { allowInCombat: true });
      onEffect?.({ type: 'xw_ritual_interrupted', x: enemy.x, y: enemy.y - 78, boss: enemy, faceSign: hero.faceSign });
    }
  }

  // 断碑剑宗 · 沈孤鸿专属博弈：「听风横剑」见切反斩 + 严惩无脑连砍 J 贪刀！
  // - 若沈孤鸿正处「听风横剑」架势，或玩家正面连续轻砍贪到第 3 刀 -> 沈孤鸿当场架剑弹飞并瞬出「见切断风反斩」！
  // - 解法：1) 重劈/拔刀斩正面破架势（直接打崩 +48 架势！）；2) 逐影瞬移/闪避绕背斩击；3) 精准弹反他的反斩！
  if (enemy.archetype === 'shen' && !wasUnaware && !move.isExecution && !move.isStealthKill && enemy.animState !== 'staggered' && enemy.animState !== 'mercy_kneel' && enemy.ai.mode !== 'passive') {
    const inCounterStance = Boolean(enemy.combat.activeMove && enemy.combat.activeMove.isCounterStance);
    const isBreakMove = Boolean(move.heavy || move.guardBreak || move.isIaido || hasEmberStrike);
    if (inCounterStance) {
      if (!heroInFront || isBreakMove) {
        // 玩家识破架势（绕背或重劈/拔刀斩强破！）-> 当场震碎横剑架势，巨额破势奖励！
        enemy.combat.activeMove = null;
        enemy.activeArc = null;
        enemy.posture = Math.min(enemy.maxPosture, enemy.posture + 48);
        enemy.shenHitChain = 0;
        setEnemyMurmur(enemy, !heroInFront ? '“好身法……！”' : '“重锋破架，痛快！”', 2.0, { allowInCombat: true });
        onEffect?.({ type: 'parry_perfect', x: enemy.x, y: enemy.y - 68 });
      } else {
        // 正面轻砍撞上听风横剑 -> 宗师见切弹刀零伤 + 瞬间滑步反斩！
        enemy.shenHitChain = 0;
        enemy.facing = Math.atan2(toHY, toHX);
        enemy.depthFacing = Math.sin(enemy.facing);
        enemy.faceSign = hero.x >= enemy.x ? 1 : -1;
        if (hero && hero.vx != null) {
          hero.vx = (toHX / toHD) * 185;
          hero.vy = (toHY / toHD) * 125;
        }
        const midX = (hero.x + enemy.x) * 0.5;
        const midY = (hero.y + enemy.y) * 0.5 - 66;
        onEffect?.({ type: 'enemy_guard', material: 'heavy', x: midX, y: midY, faceSign: -f, angle: Math.atan2(-toHY, -toHX), hitstop: 0.075, shake: 10 });
        setEnemyMurmur(enemy, '“急躁了。”', 1.8, { allowInCombat: true });
        startEnemyMove(enemy, 'shen_riposte_flash', { onEffect });
        return { outcome: 'counter_triggered' };
      }
    } else if (heroInFront && !isBreakMove) {
      enemy.shenHitChain = (enemy.shenHitChain || 0) + 1;
      if (enemy.shenHitChain >= 2) {
        enemy.shenHitChain = 0;
        enemy.facing = Math.atan2(toHY, toHX);
        enemy.depthFacing = Math.sin(enemy.facing);
        enemy.faceSign = hero.x >= enemy.x ? 1 : -1;
        if (hero && hero.vx != null) {
          hero.vx = (toHX / toHD) * 170;
          hero.vy = (toHY / toHD) * 110;
        }
        const midX = (hero.x + enemy.x) * 0.5;
        const midY = (hero.y + enemy.y) * 0.5 - 66;
        onEffect?.({ type: 'enemy_guard', material: 'heavy', x: midX, y: midY, faceSign: -f, angle: Math.atan2(-toHY, -toHX), hitstop: 0.065, shake: 9 });
        startEnemyMove(enemy, Math.random() < 0.55 ? 'shen_riposte_flash' : 'shen_blink_sheath', { onEffect });
        return { outcome: 'counter_triggered' };
      }
    } else {
      enemy.shenHitChain = 0;
    }
  }

  const maxBlocks = enemy.archetype === 'raider' ? 1 : 2;
  if (canGuard && (enemy.animState === 'guard' || enemy.ai.blockedStreak < maxBlocks)) {
    enemy.animState = 'guard';
    enemy.ai.guardTimer = enemy.archetype === 'raider' ? 0.36 : 0.55;
    enemy.ai.blockedStreak += 1;
    enemy.ai.guardFatigue = Math.min(3.5, (enemy.ai.guardFatigue || 0) + 1.0);
    enemy.posture = Math.min(enemy.maxPosture, enemy.posture + Math.round((move.postureDmg || 14) * 0.55));
    enemy.postureRegenDelay = 2.6;
    const kb = enemy.archetype === 'raider' ? 175 : 140;
    enemy.vx = -(toHX / toHD) * kb;
    enemy.vy = -(toHY / toHD) * kb * 0.72;
    enemy.hitFlash = 0.08;

    const midX = (hero.x + enemy.x) * 0.5;
    const midY = (hero.y + enemy.y) * 0.5 - 70;
    onEffect?.({
      type: 'enemy_guard',
      material: enemy.profile.armorType || 'garrison',
      weaponClass: weaponClassForEnemy(enemy),
      x: midX, y: midY, faceSign: -f, angle: Math.atan2(-toHY, -toHX), hitstop: 0.045, shake: 6,
    });

    if (enemy.posture >= enemy.maxPosture) {
      triggerEnemyStagger(enemy, onEffect);
      return { outcome: 'staggered' };
    }
    if (enemy.ai.blockedStreak >= maxBlocks && enemy.ai.mode === 'duel') {
      enemy.ai.blockedStreak = 0;
      enemy.facing = Math.atan2(toHY, toHX);
      enemy.depthFacing = Math.sin(enemy.facing);
      enemy.faceSign = hero.x >= enemy.x ? 1 : -1;
      if (enemy.archetype === 'raider' && enemy.ai.backstepCd <= 0 && Math.random() < 0.45) {
        enemy.ai.backstepCd = 2.4;
        startEnemyMove(enemy, 'raider_backstep', { onEffect });
      } else if (enemy.isBoss) {
        pickBossRetaliationMove(enemy, { onEffect });
      } else {
        startEnemyMove(enemy, enemy.profile.counterMove, { onEffect });
      }
      return { outcome: 'counter_triggered' };
    }
    return { outcome: 'blocked' };
  }

  // 真实命中（潜行暗袭对普通小兵一击断喉，对 Boss 造成巨额奇袭破势！）
  enemy.ai.blockedStreak = 0;
  const isStealth = Boolean(move.isStealthKill);
  const isExec = Boolean(move.isExecution);
  const ambushMult = wasUnaware ? 1.25 : 1.0;
  let dmg;
  let pDmg;
  const whetstoneMul = (hero && hero.skills && hero.skills.whetstone) ? 1.22 : 1.0;
  const ironBreakMul = (hero && hero.skills && hero.skills.ironBreaker && move.heavy) ? 1.28 : 1.0;
  const bastionMul = (hero && hero.inscriptions && hero.inscriptions.bastionGuard && (move.heavy || move.isPlunge)) ? 1.25 : 1.0;
  const iaidoClaspMul = (hero && hero.inscriptions && hero.inscriptions.iaidoClasp && move.isIaido) ? 1.35 : 1.0;
  const weaponDmgMul = (hero && hero.weaponDmgMult) || 1.0;
  const weaponPosMul = (hero && hero.weaponPostureMult) || 1.0;
  if (isStealth) {
    dmg = enemy.isBoss ? Math.min(move.bossDmg || 88, Math.round(enemy.maxHp * 0.16)) : Math.max(enemy.hp, move.dmg || 96);
    pDmg = enemy.isBoss ? Math.round(enemy.maxPosture * 0.42) : enemy.maxPosture;
  } else if (isExec) {
    // 对 Boss 处决：扎实 16% 最大气血爆发（不低于 72），既保留只狼忍杀爽感又杜绝 1 处决半血融化！
    dmg = enemy.isBoss ? Math.max(move.dmg || 72, Math.round(enemy.maxHp * 0.16)) : (move.dmg || 72);
    pDmg = 0;
  } else {
    const stagMul = enemy.animState === 'staggered' ? (enemy.isBoss ? 1.24 : 1.45) : 1.0;
    const rawDmg = Math.round((move.dmg || 16) * stagMul * weaponDmgMul * ambushMult * (hasEmberStrike ? 1.18 : 1.0) * iaidoClaspMul);
    // Boss 单刀护栏：非处决单次伤害封顶 11% maxHp（叠满增伤仍能稳出满额重伤与巨额破势，但不再 4 刀融化！）
    dmg = enemy.isBoss ? Math.min(rawDmg, Math.max(38, Math.round(enemy.maxHp * 0.11))) : rawDmg;
    const rawPos = Math.round((move.postureDmg || 16) * weaponPosMul * ambushMult * whetstoneMul * ironBreakMul * bastionMul * iaidoClaspMul);
    pDmg = enemy.isBoss ? Math.min(rawPos, Math.round(enemy.maxPosture * 0.34)) : rawPos;
  }
  // M3 碧渊瘴主 · 柳青岚「翠扇瘴盾」：存续期减伤至 48%，重劈/居合可持续削盾，弹反翠叶风刃则当场一击碎盾！
  if (enemy.archetype === 'liuqinglan' && enemy.miasmaShieldActive && !isExec && !isStealth && !move.isReflectedWindBlade) {
    dmg = Math.max(4, Math.round(dmg * 0.48));
    const chip = (move.heavy || move.isIaido || move.guardBreak || hasEmberStrike) ? 28 : 10;
    enemy.miasmaShield = Math.max(0, (enemy.miasmaShield || 0) - chip);
    if (enemy.miasmaShield <= 0) {
      enemy.miasmaShieldActive = false;
      enemy.miasmaShieldRegenCd = 15.0;
      pDmg += 38;
      enemy.animState = 'staggered';
      enemy.staggerTimer = Math.max(enemy.staggerTimer || 0, 2.2);
      enemy.combat.activeMove = null;
      enemy.activeArc = null;
      if (enemy.m3Stats) enemy.m3Stats.shieldShatters = (enemy.m3Stats.shieldShatters || 0) + 1;
      onEffect?.({ type: 'lql_shield_shatter', x: enemy.x, y: enemy.y - 68, boss: enemy, source: 'melee_break' });
    }
  }
  if (hero && hero.inscriptions && hero.inscriptions.fireBlade && !isExec) {
    enemy.burnTimer = Math.max(enemy.burnTimer || 0, 2.8);
  }
  if (hasEmberStrike && hero && hero.combat) {
    hero.combat.emberTimer = 0;
    enemy.burnTimer = Math.max(enemy.burnTimer || 0, 3.2);
    enemy.burnTick = 0.45;
  }
  // 寒霜冻足破冰联动：被凝冰锁足的敌兵遭受重劈/坠星劈时，冰晶炸裂造成巨额破势与增伤！
  if ((enemy.frozenTimer || 0) > 0 && (move.heavy || move.isPlunge || move.guardBreak)) {
    enemy.frozenTimer = 0;
    dmg = Math.round(dmg * 1.25);
    pDmg += 36;
    onEffect?.({ type: 'ice_shatter', x: enemy.x, y: enemy.y - 24, faceSign: hero.faceSign });
  } else if (hero && (hero.frostBladeTimer || 0) > 0 && enemy.archetype === 'yantuo' && enemy.phase2 && !isExec) {
    // 冰火化学反制：以霜风寒刃斩中二境严拓，可短暂压制其焦土火海威能与回血 3 秒！
    enemy.scorchChillTimer = Math.max(enemy.scorchChillTimer || 0, 3.0);
    pDmg += 14;
    onEffect?.({ type: 'ice_freeze', x: enemy.x, y: enemy.y - 24 });
  } else if (hero && (hero.frostBladeTimer || 0) > 0 && (enemy.wetTimer || 0) > 0 && !isExec) {
    // 阶段三雨雪化学：浑身淋湿的敌兵遭寒霜刃斩中，直接触发冰霜凝足！
    enemy.frozenTimer = Math.max(enemy.frozenTimer || 0, enemy.isBoss ? 1.5 : 2.6);
    pDmg += 16;
    onEffect?.({ type: 'ice_freeze', x: enemy.x, y: enemy.y - 20 });
  }

  // 提灯钩客专属破招：重击/居合或连击两次可当场斩碎其副手提灯，瞬间失去照明并陷入失明破势！
  if (enemy.archetype === 'hookman' && enemy.lanternIntact) {
    enemy.lanternHits = (enemy.lanternHits || 0) + (move.heavy || move.guardBreak || move.isIaido ? 2 : 1);
    if (enemy.lanternHits >= 2) {
      enemy.lanternIntact = false;
      enemy.blindTimer = 3.6;
      pDmg += 30;
      setEnemyMurmur(enemy, '我的灯！……看不清了！', 2.4);
      onEffect?.({ type: 'lantern_shatter', x: enemy.x + enemy.faceSign * 14, y: enemy.y - 64, faceSign: hero.faceSign });
    }
  }
  // 赤苇娘子专属破隐：在遁影状态下被识破击中，立刻显形并承受额外破势！
  if (enemy.archetype === 'chiwei' && enemy.inShadowStealth) {
    enemy.inShadowStealth = false;
    enemy.shadowTimer = 0;
    pDmg += 22;
  }

  // 若已查明北碑/东关真相，裴骁残血归零前进入「折印待决」单膝跪刀态（E 折印留命 / J 斩落首级）
  if (MERCY_CAPABLE_BOSSES.has(enemy.archetype) && mercyEligible && !enemy.mercyTriggered && enemy.hp - dmg <= 0) {
    enemy.mercyTriggered = true;
    enemy.hp = 1;
    enemy.posture = enemy.maxPosture;
    enemy.burnTimer = 0;
    enemy.oiledTimer = 0;
    enemy.mercyLockTimer = 0.75;
    enemy.animState = 'mercy_kneel';
    enemy.combat.activeMove = null;
    enemy.activeArc = null;
    enemy.glintFlash = null;
    enemy.vx = -(toHX / toHD) * 120;
    enemy.vy = -(toHY / toHD) * 80;
    enemy.hitFlash = 0.24;
    onEffect?.({
      type: 'posture_break',
      x: enemy.x, y: enemy.y - 84, faceSign: hero.faceSign,
      hitstop: 0.14, shake: 15, zoom: 0.08,
    });
    return { outcome: 'mercy_kneel', dmg };
  }

  const phaseFloor = getBossPhaseFloor(enemy);
  const nextHp = Math.max(0, enemy.hp - dmg);
  // 阶段锁血保护：跨入二境/三境当刀精确锁在阶段线，确保每场 Boss 战完整演完二/三阶段核心机制！
  enemy.hp = (phaseFloor > 0 && enemy.hp > phaseFloor && nextHp < phaseFloor) ? phaseFloor : nextHp;
  if (enemy.isBoss && enemy.animState === 'staggered' && !isExec) {
    enemy.staggerHitCount = (enemy.staggerHitCount || 0) + 1;
    enemy.staggerTimer = Math.max(0.18, (enemy.staggerTimer || 0) - 0.65);
  }
  enemy.hitFlash = isExec ? 0.28 : 0.16;
  enemy.postureRegenDelay = 3.0;
  const hitAng = typeof hero.facing === 'number' ? hero.facing : (hero.faceSign === 1 ? 0 : Math.PI);
  const knockSpd = move.heavy || isExec ? 260 : 130;
  enemy.vx = -(toHX / toHD) * knockSpd;
  enemy.vy = -(toHY / toHD) * knockSpd * 0.72;

  if (enemy.hp <= 0) {
    triggerDeath(enemy, { knockX: -(toHX / toHD) * 210, dmg, isExec, onEffect });
    return { outcome: 'killed', dmg };
  }

  checkBossPhase2(enemy, onEffect);

  if (isStealth) {
    enemy.posture = Math.min(enemy.maxPosture, enemy.posture + pDmg);
    startEnemyMove(enemy, enemy.profile.hurtMove, { onEffect: null });
    onEffect?.({
      type: 'stealth_hit',
      x: enemy.x, y: enemy.y - 76, faceSign: hero.faceSign, angle: hitAng,
      dmg, hitstop: 0.14, shake: 17, zoom: 0.085,
    });
    return { outcome: 'stealth_hit', dmg };
  }

  if (isExec) {
    enemy.posture = 0;
    enemy.staggerTimer = 0;
    startEnemyMove(enemy, enemy.profile.hurtMove, { onEffect });
    onEffect?.({
      type: 'execution_hit',
      x: enemy.x, y: enemy.y - 76, faceSign: hero.faceSign, angle: hitAng,
      dmg, hitstop: 0.15, shake: 18, zoom: 0.09,
    });
    return { outcome: 'executed', dmg };
  }

  enemy.posture = Math.min(enemy.maxPosture, enemy.posture + pDmg);
  if (enemy.posture >= enemy.maxPosture) {
    triggerEnemyStagger(enemy, onEffect);
    return { outcome: 'staggered', dmg };
  }

  // 反贪刀动态博弈：连吃多刀轻/重斩不再当木桩！Boss 连吃重劈/拔刀同样触发霸体见切、瞬步脱身或震地反制！
  const streakInc = (enemy.isBoss && (move.heavy || move.guardBreak || move.isIaido)) ? 1.5 : 1;
  enemy.ai.hitStreak = (enemy.ai.hitStreak || 0) + streakInc;
  enemy.ai.hitStreakTimer = 2.15;
  const activeMoveNow = enemy.combat.activeMove;
  // Boss 韧性核心：Boss 一旦起手挥招，绝不被普通重劈/拔刀打断出招（只能靠弹反、破势、撞柱、破灯拆招！）
  const bossAttackPoise = Boolean(enemy.isBoss && activeMoveNow && !activeMoveNow.isHurt && !activeMoveNow.isTaunt);
  const activeHasHyperArmor = Boolean((activeMoveNow && activeMoveNow.hyperArmor) || bossAttackPoise);
  const canRetaliateNow = (
    !wasUnaware && !isStealth && !isExec
    && enemy.animState !== 'staggered' && enemy.animState !== 'mercy_kneel'
    && enemy.ai.mode === 'duel'
    && (enemy.ai.counterCd || 0) <= 0
    && !activeHasHyperArmor
  );
  let didRetaliate = false;
  if (canRetaliateNow) {
    const archH = enemy.archetype;
    const thresh = (archH === 'shen' || archH === 'chiwei') ? 2.5 : (enemy.isBoss ? 3.0 : 3);
    const allowBreakRetaliate = enemy.isBoss || !move.guardBreak;
    if (enemy.ai.hitStreak >= thresh && allowBreakRetaliate) {
      enemy.ai.hitStreak = 0;
      enemy.ai.counterCd = enemy.isBoss ? (enemy.phase2 ? 2.05 : 2.75) : 3.2;
      enemy.facing = Math.atan2(toHY, toHX);
      enemy.depthFacing = Math.sin(enemy.facing);
      enemy.faceSign = hero.x >= enemy.x ? 1 : -1;
      const wClsH = weaponClassForEnemy(enemy);
      if (archH === 'shen' || archH === 'xiewujiu' || archH === 'general' || archH === 'chiwei' || archH === 'yantuo') {
        didRetaliate = true;
        onEffect?.({ type: 'enemy_deflect_counter', weaponClass: wClsH, x: (hero.x + enemy.x) * 0.5, y: enemy.y - 74, faceSign: enemy.faceSign });
        pickBossRetaliationMove(enemy, { onEffect, preferRanged: Boolean(move.heavy || move.isIaido) });
      } else if (archH === 'raider' && (enemy.ai.backstepCd || 0) <= 0) {
        didRetaliate = true;
        enemy.ai.backstepCd = 2.6;
        startEnemyMove(enemy, 'raider_backstep', { onEffect });
      } else if (archH === 'spearman') {
        didRetaliate = true;
        startEnemyMove(enemy, 'spear_sweep', { onEffect });
      }
    }
  }

  const interruptible = !didRetaliate && !activeHasHyperArmor && (
    enemy.isBoss
      ? (!activeMoveNow && (move.heavy || move.guardBreak || wasUnaware))
      : (!activeMoveNow || move.guardBreak || move.heavy || wasUnaware)
  );
  if (interruptible && enemy.animState !== 'staggered') {
    const hurtId = (enemy.archetype === 'general' && !move.heavy && !move.guardBreak)
      ? 'modao_flinch'
      : enemy.profile.hurtMove;
    startEnemyMove(enemy, hurtId, { onEffect });
  }
  const hitMat = enemy.archetype === 'monolith' && enemy.steleIntact
    ? 'stone'
    : (enemy.profile.armorType || 'cloth');
  onEffect?.({
    type: move.heavy ? 'enemy_hit_heavy' : 'enemy_hit_light',
    material: hitMat,
    x: enemy.x, y: enemy.y - 76, faceSign: hero.faceSign, angle: hitAng,
    dmg, hitstop: move.hitstop || 0.05, shake: move.shake || 7, zoom: move.zoom || 0.03,
  });
  return { outcome: 'hit', dmg };
}

export function triggerEnemyStagger(enemy, onEffect = null) {
  enemy.animState = 'staggered';
  enemy.staggerTimer = enemy.isBoss ? 2.35 : 3.0;
  enemy.staggerHitCount = 0;
  enemy.posture = enemy.maxPosture;
  enemy.combat.activeMove = null;
  enemy.activeArc = null;
  enemy.ai.blockedStreak = 0;
  enemy.vx = -enemy.faceSign * 190;
  enemy.poseBlendRate = 16;
  onEffect?.({
    type: 'posture_break',
    x: enemy.x, y: enemy.y - 84, faceSign: -enemy.faceSign,
    hitstop: 0.13, shake: 16, zoom: 0.08,
  });
}

export function onEnemyAttackParried(enemy, onEffect = null) {
  const curMv = enemy.combat.activeMove;
  const isBossMidCombo = Boolean(enemy.isBoss && curMv && curMv.chainTo);
  enemy.combat.didHitHero = true;
  // 只狼式连弹节奏：若 Boss 处于多段连招中段，弹反巨额加架势但 Boss 不傻停而是顺势变招追击，逼出「叮-叮-叮-破势」！
  enemy.combat.parriedByHero = !isBossMidCombo;
  const parryPosGain = enemy.isBoss
    ? (isBossMidCombo ? 30 : 38)
    : (enemy.archetype === 'general' ? 36 : 42);
  enemy.posture = Math.min(enemy.maxPosture, enemy.posture + parryPosGain);
  enemy.postureRegenDelay = 3.2;
  enemy.vx = -enemy.faceSign * (isBossMidCombo ? 110 : 220);
  enemy.hitFlash = 0.14;

  if (enemy.posture >= enemy.maxPosture) {
    triggerEnemyStagger(enemy, onEffect);
    return { brokePosture: true };
  }
  if (!isBossMidCombo) {
    startEnemyMove(enemy, enemy.profile.hurtMove, { onEffect: null });
  }
  return { brokePosture: false, continuedCombo: isBossMidCombo };
}

/** 步进敌兵战前日常行为机（磨刀、拄枪打盹、踱步巡岗、隔空搭话、饮酒望风） */
function stepEnemyRoutineAI(enemy, dt, bounds, onEffect) {
  const rt = enemy.routine;
  const arch = enemy.archetype;
  const prof = enemy.profile;
  rt.timer -= dt;
  rt.subT += dt;
  enemy.holdingFlask = false;
  enemy.headNod = 0;

  // 若脱战后离原生领地过远，先从容步回本阵巡岗（彻底杜绝跨区乱跑！）
  const homeDist = Math.hypot(enemy.x - enemy.homeX, enemy.y - enemy.homeY);
  if (homeDist > 165) {
    rt.act = 'patrol';
    rt.targetX = enemy.homeX;
    rt.targetY = enemy.homeY;
    rt.timer = Math.max(rt.timer, 1.2);
  }

  // 高台岗哨（elevation >= 1）小幅守望不走下高台；平地岗哨围绕领地积极巡逻与驻防交互，告别僵硬木桩！
  const onPlateauPost = getActorTerrainZ(enemy) >= 0.85;
  const spanX = onPlateauPost ? 28 : 118;
  const spanY = onPlateauPost ? 22 : 66;

  // Phase E1-R4.3c 雨林四兵种专属生态潜伏日常机（彻底告别沙漠匪营空地漫步/原地磨刀模板！）
  if (arch === 'moss_brute') {
    rt.act = 'dormant_statue';
    rt.timer = 4.0;
    enemy.vx *= Math.pow(0.05, dt);
    enemy.vy *= Math.pow(0.05, dt);
    enemy.faceSign = enemy.homeX >= 35450 ? -1 : 1;
    return;
  }
  if (arch === 'dart_stalker') {
    rt.act = 'ambush_fern';
    if (rt.timer <= 0) {
      rt.timer = 2.6 + Math.random() * 2.2;
      enemy.faceSign = Math.random() < 0.65 ? -1 : 1;
    }
    enemy.vx *= Math.pow(0.05, dt);
    enemy.vy *= Math.pow(0.05, dt);
    return;
  }
  if (arch === 'mire_toad') {
    rt.act = 'submerged_lurk';
    if (rt.timer <= 0) {
      rt.timer = 3.2 + Math.random() * 2.4;
      enemy.faceSign = Math.random() < 0.60 ? -1 : 1;
    }
    enemy.vx *= Math.pow(0.05, dt);
    enemy.vy *= Math.pow(0.05, dt);
    return;
  }
  if (arch === 'vine_hunter') {
    if (rt.timer <= 0) {
      const r = Math.random();
      if (rt.act === 'ambush_crouch' && r < 0.34) {
        rt.act = 'patrol';
        rt.targetX = clamp(enemy.homeX + (Math.random() - 0.5) * 76, bounds.x1 + 30, bounds.x2 - 30);
        rt.targetY = clamp(enemy.homeY + (Math.random() - 0.5) * 44, bounds.y1 + 30, bounds.y2 - 30);
        rt.timer = 2.2 + Math.random() * 1.4;
      } else {
        rt.act = 'ambush_crouch';
        rt.timer = 3.2 + Math.random() * 2.0;
        enemy.faceSign = Math.random() < 0.55 ? 1 : -1;
      }
    }
    if (rt.act === 'ambush_crouch') {
      enemy.vx *= Math.pow(0.05, dt);
      enemy.vy *= Math.pow(0.05, dt);
      return;
    }
  }

  if (arch === 'steppe_wolf') {
    if (rt.timer <= 0) {
      if (rt.act === 'patrol' && Math.random() < 0.45) {
        rt.act = 'prowl_watch';
        rt.timer = 2.0 + Math.random() * 1.4;
      } else {
        rt.act = 'patrol';
        rt.targetX = clamp(enemy.homeX + (Math.random() - 0.5) * 190, bounds.x1 + 30, bounds.x2 - 30);
        rt.targetY = clamp(enemy.homeY + (Math.random() - 0.5) * 110, bounds.y1 + 30, bounds.y2 - 30);
        rt.timer = 2.8 + Math.random() * 1.8;
      }
    }
    if (rt.act !== 'patrol') {
      enemy.vx *= Math.pow(0.06, dt);
      enemy.vy *= Math.pow(0.06, dt);
      return;
    }
  }
  if (arch === 'steppe_mauler') {
    if (rt.timer <= 0) {
      if (rt.act === 'patrol' && Math.random() < 0.72) {
        rt.act = 'guard_post';
        rt.timer = 3.6 + Math.random() * 2.0;
      } else {
        rt.act = 'patrol';
        rt.targetX = clamp(enemy.homeX + (Math.random() - 0.5) * 75, bounds.x1 + 30, bounds.x2 - 30);
        rt.targetY = clamp(enemy.homeY + (Math.random() - 0.5) * 45, bounds.y1 + 30, bounds.y2 - 30);
        rt.timer = 2.6 + Math.random() * 1.4;
      }
    }
    if (rt.act !== 'patrol') {
      enemy.vx *= Math.pow(0.06, dt);
      enemy.vy *= Math.pow(0.06, dt);
      return;
    }
  }
  if (arch === 'lasso_hunter') {
    if (rt.timer <= 0) {
      if (rt.act === 'patrol' && Math.random() < 0.60) {
        rt.act = 'ambush_crouch';
        rt.timer = 3.0 + Math.random() * 1.8;
        enemy.faceSign = Math.random() < 0.55 ? -1 : 1;
      } else {
        rt.act = 'patrol';
        rt.targetX = clamp(enemy.homeX + (Math.random() - 0.5) * 95, bounds.x1 + 30, bounds.x2 - 30);
        rt.targetY = clamp(enemy.homeY + (Math.random() - 0.5) * 55, bounds.y1 + 30, bounds.y2 - 30);
        rt.timer = 2.4 + Math.random() * 1.4;
      }
    }
    if (rt.act !== 'patrol') {
      enemy.vx *= Math.pow(0.06, dt);
      enemy.vy *= Math.pow(0.06, dt);
      return;
    }
  }
  if (arch === 'steppe_scout') {
    if (rt.timer <= 0) {
      if (rt.act === 'patrol' && Math.random() < 0.55) {
        rt.act = 'watch_post';
        rt.timer = 2.6 + Math.random() * 1.8;
        enemy.faceSign = Math.random() < 0.5 ? -1 : 1;
      } else {
        rt.act = 'patrol';
        rt.targetX = clamp(enemy.homeX + (Math.random() - 0.5) * 140, bounds.x1 + 30, bounds.x2 - 30);
        rt.targetY = clamp(enemy.homeY + (Math.random() - 0.5) * 80, bounds.y1 + 30, bounds.y2 - 30);
        rt.timer = 3.0 + Math.random() * 1.6;
      }
    }
    if (rt.act !== 'patrol') {
      enemy.vx *= Math.pow(0.06, dt);
      enemy.vy *= Math.pow(0.06, dt);
      return;
    }
  }

  if (rt.timer <= 0) {
    if (arch === 'raider' || arch === 'vineguard' || arch === 'liuqinglan') {
      const r = Math.random();
      if (rt.act === 'sharpen') rt.act = r < 0.78 ? 'patrol' : 'stretch_watch';
      else if (rt.act === 'patrol') rt.act = r < 0.45 ? 'sharpen' : 'stretch_watch';
      else rt.act = r < 0.72 ? 'patrol' : 'sharpen';
      if (rt.act === 'patrol') {
        rt.targetX = clamp(enemy.homeX + (Math.random() - 0.5) * spanX * 2, bounds.x1 + 30, bounds.x2 - 30);
        rt.targetY = clamp(enemy.homeY + (Math.random() - 0.5) * spanY * 2, bounds.y1 + 30, bounds.y2 - 30);
        rt.timer = 3.2 + Math.random() * 1.8;
      } else if (rt.act === 'sharpen') {
        rt.timer = 2.8 + Math.random() * 1.6;
        enemy.faceSign = -1;
      } else {
        rt.timer = 2.4 + Math.random() * 1.5;
        enemy.faceSign = Math.random() < 0.55 ? -1 : 1;
      }
    } else if (arch === 'spearman' || arch === 'shieldman' || arch === 'monolith' || arch === 'hookman') {
      const r = Math.random();
      if (rt.act === 'lean_spear') rt.act = r < 0.72 ? 'patrol' : 'chat_west';
      else if (rt.act === 'patrol') rt.act = r < 0.50 ? 'lean_spear' : 'chat_west';
      else rt.act = r < 0.70 ? 'patrol' : 'lean_spear';
      if (rt.act === 'patrol') {
        rt.targetX = clamp(enemy.homeX + (Math.random() - 0.5) * spanX * 2, bounds.x1 + 30, bounds.x2 - 30);
        rt.targetY = clamp(enemy.homeY + (Math.random() - 0.5) * spanY * 2, bounds.y1 + 30, bounds.y2 - 30);
        rt.timer = 3.4 + Math.random() * 1.8;
      } else {
        enemy.faceSign = -1;
        rt.timer = 2.6 + Math.random() * 1.6;
      }
    } else if (arch === 'archer' || arch === 'bomber' || arch === 'dart_stalker') {
      const r = Math.random();
      if (rt.act === 'fletch_arrows') rt.act = r < 0.65 ? 'patrol' : 'watch_post';
      else if (rt.act === 'watch_post') rt.act = r < 0.60 ? 'patrol' : 'fletch_arrows';
      else rt.act = r < 0.55 ? 'watch_post' : 'fletch_arrows';
      if (rt.act === 'patrol' && !onPlateauPost) {
        rt.targetX = clamp(enemy.homeX + (Math.random() - 0.5) * spanX * 1.6, bounds.x1 + 30, bounds.x2 - 30);
        rt.targetY = clamp(enemy.homeY + (Math.random() - 0.5) * spanY * 1.6, bounds.y1 + 30, bounds.y2 - 30);
        rt.timer = 3.2 + Math.random() * 1.8;
      } else {
        rt.act = r < 0.5 ? 'fletch_arrows' : 'watch_post';
        enemy.faceSign = -1;
        rt.timer = 2.8 + Math.random() * 1.6;
      }
    } else if (arch === 'general') {
      const r = Math.random();
      if (rt.act === 'contemplate') rt.act = r < 0.62 ? 'pace_arena' : 'drink_flask';
      else if (rt.act === 'drink_flask') rt.act = r < 0.68 ? 'pace_arena' : 'contemplate';
      else rt.act = r < 0.55 ? 'contemplate' : 'drink_flask';
      if (rt.act === 'pace_arena') {
        rt.targetX = clamp(enemy.homeX + (Math.random() - 0.5) * 165, bounds.x1 + 30, bounds.x2 - 30);
        rt.targetY = clamp(enemy.homeY + (Math.random() - 0.5) * 96, bounds.y1 + 30, bounds.y2 - 30);
        rt.timer = 3.6 + Math.random() * 1.8;
      } else if (rt.act === 'drink_flask') {
        enemy.faceSign = -1;
        rt.timer = 3.2;
        rt.subT = 0;
      } else {
        enemy.faceSign = -1;
        rt.timer = 3.2 + Math.random() * 1.8;
      }
    } else {
      // 外域四位首领（赤苇 / 沈孤鸿 / 严拓 / 谢无咎）：巡台踱步与凝思交替
      const r = Math.random();
      rt.act = (rt.act === 'contemplate' && r < 0.65) ? 'pace_arena' : 'contemplate';
      if (rt.act === 'pace_arena') {
        rt.targetX = clamp(enemy.homeX + (Math.random() - 0.5) * 135, bounds.x1 + 30, bounds.x2 - 30);
        rt.targetY = clamp(enemy.homeY + (Math.random() - 0.5) * 78, bounds.y1 + 30, bounds.y2 - 30);
        rt.timer = 3.4 + Math.random() * 1.8;
      } else {
        enemy.faceSign = -1;
        rt.timer = 3.2 + Math.random() * 1.8;
      }
    }
  }

  // 执行当前日常行为的位移与附带细节（同步更新 2D 视线角 enemy.facing，彻底消除“脸转了但视线还朝后”的错位！）
  if (rt.act === 'patrol' || rt.act === 'pace_arena') {
    const tdx = rt.targetX - enemy.x;
    const tdy = rt.targetY - enemy.y;
    const td = Math.hypot(tdx, tdy);
    if (td > 10) {
      enemy.faceSign = tdx >= 0 ? 1 : -1;
      const tgtAng = Math.atan2(tdy, tdx);
      let aDiff = tgtAng - (typeof enemy.facing === 'number' ? enemy.facing : (enemy.faceSign === 1 ? 0 : Math.PI));
      while (aDiff > Math.PI) aDiff -= Math.PI * 2;
      while (aDiff < -Math.PI) aDiff += Math.PI * 2;
      enemy.facing = (typeof enemy.facing === 'number' ? enemy.facing : tgtAng) + aDiff * Math.min(1, dt * 8);
      enemy.depthFacing = Math.sin(enemy.facing);
      const spd = prof.patrolSpeed;
      enemy.vx = lerp(enemy.vx, (tdx / td) * spd, Math.min(1, dt * 7));
      enemy.vy = lerp(enemy.vy, (tdy / td) * spd * 0.58, Math.min(1, dt * 7));
    } else {
      enemy.vx = lerp(enemy.vx, 0, Math.min(1, dt * 10));
      enemy.vy = lerp(enemy.vy, 0, Math.min(1, dt * 10));
      rt.timer = Math.min(rt.timer, 0.55);
    }
  } else {
    const idleAng = enemy.faceSign === 1 ? 0.14 : (Math.PI - 0.14);
    let aDiff = idleAng - (typeof enemy.facing === 'number' ? enemy.facing : idleAng);
    while (aDiff > Math.PI) aDiff -= Math.PI * 2;
    while (aDiff < -Math.PI) aDiff += Math.PI * 2;
    enemy.facing = (typeof enemy.facing === 'number' ? enemy.facing : idleAng) + aDiff * Math.min(1, dt * 6);
    enemy.depthFacing = Math.sin(enemy.facing);
    enemy.vx = lerp(enemy.vx, 0, Math.min(1, dt * 10));
    enemy.vy = lerp(enemy.vy, 0, Math.min(1, dt * 10));
    if (rt.act === 'sharpen' && enemy.joints.weapon) {
      rt.sparkCd -= dt;
      if (rt.sparkCd <= 0) {
        rt.sparkCd = 0.72 + Math.random() * 0.35;
        const w = enemy.joints.weapon;
        const mx = lerp(w.gripPos.x, w.bladeTip.x, 0.58);
        const my = lerp(w.gripPos.y, w.bladeTip.y, 0.58);
        for (let k = 0; k < 3; k++) {
          enemy.sharpenSparks.push({
            x: mx, y: my,
            vx: (Math.random() - 0.5) * 65 + enemy.faceSign * 22,
            vy: -35 - Math.random() * 45,
            life: 0.24 + Math.random() * 0.14,
            maxLife: 0.36,
          });
        }
        // 保留磨刀火星视觉演出，静默自动磨刀高频“嗞”声，避免探索期规律性杂音
      }
    } else if (rt.act === 'drink_flask') {
      enemy.holdingFlask = true;
      const drinkCycle = Math.sin(clamp((rt.subT - 0.6) / 2.2, 0, 1) * Math.PI);
      enemy.headNod = -drinkCycle * 0.24; // 仰头饮酒
    } else if (rt.act === 'lean_spear') {
      // 老卒偶发轻点瞌睡，随即惊醒抬头
      const cyc = (rt.subT % 4.6) / 4.6;
      enemy.headNod = cyc < 0.72 ? Math.sin((cyc / 0.72) * Math.PI * 0.5) * 0.22 : (1 - (cyc - 0.72) / 0.28) * 0.22;
    }
  }
}

/** 胜后收兵 / 茶棚放械坐歇的专属姿态（复用原骨架，无需文字即可看出收兵与落座） */
function computeAfterlightOrStandDownPose(enemy, ph, gaitU, moveBlend) {
  const prof = enemy.profile;
  const st = enemy.afterlightState;
  const breath = Math.sin(ph * 0.75) * 0.85;

  if (st === 'approaching') {
    const gNear = sampleGaitFoot(prof.gaitKeys, gaitU);
    const gFar  = sampleGaitFoot(prof.gaitKeys, gaitU + 0.5);
    const strideBias = clamp((gNear.x - gFar.x) / 52, -1, 1) * moveBlend;
    const bounce = (0.5 + 0.5 * Math.sin((gaitU - 0.34) * Math.PI * 4)) * 2.2 * moveBlend;
    enemy.headNod = 0.06;
    return {
      lean: 0.06, crouch: 1.5 - bounce, twist: -strideBias * 0.14,
      jumpY: 0,
      strideNear: lerp(-10.5, gNear.x * 0.74, moveBlend),
      strideFar:  lerp( 11.5, gFar.x  * 0.74, moveBlend),
      liftNear: gNear.lift * moveBlend * 0.74,
      liftFar:  gFar.lift  * moveBlend * 0.74,
      bootPitchNear: gNear.pitch * moveBlend * 0.65,
      bootPitchFar:  gFar.pitch  * moveBlend * 0.65,
      handNear: { x: -8 - strideBias * 4, y: 40.5 },
      handFar:  { x:  7 + strideBias * 11, y: 40.5 },
      bladeAngle: enemy.archetype === 'spearman' ? -2.35 : enemy.archetype === 'archer' ? 0.48 : 2.02,
      twoHanded: false, gripSpread: 0, bowPull: 0,
    };
  }

  if (st === 'settling') {
    const u = clamp(enemy.afterlightT, 0, 1);
    if (u < 0.48) {
      const k = u / 0.48;
      const s = k * k * (3 - 2 * k);
      enemy.headNod = lerp(0.08, 0.24, s);
      return {
        lean: lerp(0.06, 0.36, s), crouch: lerp(2, 22, s), twist: lerp(0, 0.12, s),
        jumpY: 0, strideNear: lerp(-10, -4, s), strideFar: lerp(12, 16, s),
        liftNear: 0, liftFar: 0, bootPitchNear: 0, bootPitchFar: 0,
        handNear: { x: lerp(-6, 18, s), y: lerp(38, 34, s) },
        handFar:  { x: lerp(6, 12, s),  y: lerp(38, 30, s) },
        bladeAngle: enemy.archetype === 'spearman' ? lerp(-1.4, 0.25, s) : lerp(1.9, 0.32, s),
        twoHanded: false, gripSpread: 0, bowPull: 0,
      };
    }
    const k = (u - 0.48) / 0.52;
    const s = k * k * (3 - 2 * k);
    enemy.headNod = lerp(0.24, 0.14, s);
    return {
      lean: lerp(0.36, 0.12, s), crouch: lerp(22, 28, s), twist: lerp(0.12, 0.02, s),
      jumpY: 0, strideNear: lerp(-4, 12, s), strideFar: lerp(16, 22, s),
      liftNear: 0, liftFar: 0, bootPitchNear: 0, bootPitchFar: 0,
      handNear: { x: lerp(18, 16, s), y: lerp(34, 33, s) },
      handFar:  { x: lerp(12, 10, s), y: lerp(30, 34, s) },
      bladeAngle: 0.25, twoHanded: false, gripSpread: 0, bowPull: 0,
    };
  }

  if (st === 'resting') {
    enemy.headNod = 0.14 + breath * 0.015;
    return {
      lean: 0.12, crouch: 28 + breath * 0.45, twist: 0.02,
      jumpY: 0, strideNear: 12, strideFar: 22,
      liftNear: 0, liftFar: 0, bootPitchNear: 0, bootPitchFar: 0,
      handNear: { x: 16, y: 33 + breath * 0.4 },
      handFar:  { x: 10, y: 34 + breath * 0.3 },
      bladeAngle: 0.25, twoHanded: false, gripSpread: 0, bowPull: 0,
    };
  }

  // 院落内胜后收兵站姿：兵器已放脚边、空手垂肩、微低首
  enemy.headNod = 0.18 + breath * 0.015;
  return {
    lean: 0.03, crouch: 2 + breath * 0.35, twist: 0,
    jumpY: 0, strideNear: -9.5, strideFar: 10.5,
    liftNear: 0, liftFar: 0, bootPitchNear: 0, bootPitchFar: 0,
    handNear: { x: 5, y: 39 + breath * 0.4 },
    handFar:  { x: -5, y: 39.5 + breath * 0.3 },
    bladeAngle: 0.25, twoHanded: false, gripSpread: 0, bowPull: 0,
  };
}

/** 依据日常态 / 起疑态 / 对峙态计算目标骨骼姿态（手臂舒展自然，绝不僵硬屈肘或扎马步！） */
function computeIdleOrStalkTargetPose(enemy, ph, gaitU, moveBlend, moveDirSign, hero, dist) {
  const arch = enemy.archetype;
  const prof = enemy.profile;
  const rt = enemy.routine;
  const isRoutine = enemy.alertState === 'routine';
  const isSuspicious = enemy.alertState === 'suspicious';

  // 1. 脚步与重心起伏
  let strideNear, strideFar, liftNear = 0, liftFar = 0;
  let bootPitchNear = 0, bootPitchFar = 0;
  let strideBias = 0;
  let bounce = Math.sin(ph) * 0.9;

  // 日常态脚距更合拢挺拔，彻底消除呆板大马步！
  const restNear = isRoutine ? -10.5 : (arch === 'raider' ? -15 : arch === 'spearman' ? -18 : -16);
  const restFar  = isRoutine ?  11.5 : (arch === 'raider' ?  18 : arch === 'spearman' ?  20 :  18);

  if (moveBlend > 0.03) {
    const gNear = sampleGaitFoot(prof.gaitKeys, gaitU);
    const gFar  = sampleGaitFoot(prof.gaitKeys, gaitU + 0.5);
    const backScale = moveDirSign < 0 ? 0.72 : (isRoutine ? 0.68 : 1.0);
    strideNear = lerp(restNear, gNear.x * backScale, moveBlend);
    strideFar  = lerp(restFar,  gFar.x  * backScale, moveBlend);
    liftNear   = gNear.lift * moveBlend * backScale;
    liftFar    = gFar.lift  * moveBlend * backScale;
    bootPitchNear = gNear.pitch * moveBlend * (moveDirSign < 0 ? 0.45 : 0.85);
    bootPitchFar  = gFar.pitch  * moveBlend * (moveDirSign < 0 ? 0.45 : 0.85);
    strideBias = clamp((gNear.x - gFar.x) / 52, -1, 1) * moveBlend;
    const bounceAmp = isRoutine ? 2.1 : (arch === 'raider' ? 4.0 : 2.6);
    bounce = (0.5 + 0.5 * Math.sin((gaitU - 0.34) * Math.PI * 4)) * bounceAmp * moveBlend;
  } else {
    strideNear = restNear;
    strideFar  = restFar;
  }

  // ==================== A. 战前生活日常姿态（有呼吸、有故事、自然垂臂） ====================
  if (isRoutine) {
    const isMovingRoutine = moveBlend > 0.05;

    // Phase E1-R4.3c 雨林三人形兵种专属战前生态姿态（贴地藏蕨 / 石像沉眠 / 伏木低掠，彻底去站桩模板！）
    if (arch === 'dart_stalker') {
      const scan = Math.sin(rt.subT * 1.1) * 0.08;
      return {
        lean: 0.34 + Math.sin(ph * 0.5) * 0.02,
        crouch: 14.5 + Math.sin(ph * 0.8) * 0.6,
        twist: -0.22 + scan,
        jumpY: 0,
        strideNear: -13,
        strideFar: 16,
        liftNear: 0,
        liftFar: 0,
        bootPitchNear: 0,
        bootPitchFar: 0,
        handNear: { x: 24, y: -2 + Math.sin(ph) * 0.5 },
        handFar:  { x: 14, y:  2 + Math.sin(ph) * 0.5 },
        bladeAngle: 0.04 + scan * 0.4,
        twoHanded: false,
        gripSpread: 0,
      };
    }
    if (arch === 'moss_brute') {
      // 沉蹲休眠石像姿态：重心沉底、双巨臂垂撑地面、石根重斧横卧身前，如覆苔古雕！
      return {
        lean: 0.36 + Math.sin(ph * 0.45) * 0.015,
        crouch: 16.0 + Math.sin(ph * 0.5) * 0.8,
        twist: -0.06,
        jumpY: 0,
        strideNear: -18,
        strideFar: 20,
        liftNear: 0,
        liftFar: 0,
        bootPitchNear: 0,
        bootPitchFar: 0,
        handNear: { x: 18, y: 26 + Math.sin(ph * 0.5) * 0.6 },
        handFar:  { x: 10, y: 28 + Math.sin(ph * 0.5) * 0.6 },
        bladeAngle: 0.92,
        twoHanded: true,
        gripSpread: 18,
      };
    }
    if (arch === 'vine_hunter') {
      if (isMovingRoutine) {
        return {
          lean: 0.24, crouch: 10.5 - bounce * 0.6, twist: -strideBias * 0.24,
          jumpY: 0, strideNear, strideFar, liftNear, liftFar, bootPitchNear, bootPitchFar,
          handNear: { x: -12 - strideBias * 5, y: 24 },
          handFar:  { x:  14 + strideBias * 10, y: 20 },
          bladeAngle: 1.55 + strideBias * 0.12, twoHanded: false, gripSpread: 0,
        };
      }
      // 伏木低掠警戒姿态：大步幅低重心外展双膝、反手双弯镰蓄势待发！
      return {
        lean: 0.26 + Math.sin(ph * 0.65) * 0.02,
        crouch: 12.5 + Math.sin(ph * 0.7) * 0.5,
        twist: -0.18 + Math.sin(rt.subT * 0.9) * 0.12,
        jumpY: 0,
        strideNear: -18,
        strideFar: 21,
        liftNear: 0,
        liftFar: 0,
        bootPitchNear: 0,
        bootPitchFar: 0,
        handNear: { x: -13, y: 21 + Math.sin(ph) * 0.6 },
        handFar:  { x:  18, y: 16 + Math.sin(ph) * 0.6 },
        bladeAngle: 1.38 + Math.sin(ph) * 0.04,
        twoHanded: false,
        gripSpread: 0,
      };
    }
    if (arch === 'raider') {
      if (isMovingRoutine) {
        return {
          lean: 0.06, crouch: 1.5 - bounce, twist: -strideBias * 0.16,
          jumpY: 0, strideNear, strideFar, liftNear, liftFar, bootPitchNear, bootPitchFar,
          handNear: { x: -10 - strideBias * 5, y: 41.5 },
          handFar:  { x: 7 + strideBias * 13,  y: 40.5 - Math.abs(strideBias) * 2 },
          bladeAngle: 2.02 + strideBias * 0.08, twoHanded: false, gripSpread: 0,
        };
      }
      if (rt.act === 'sharpen') {
        // 挺身横持拭刃观锋：弯刀斜抱胸前（绝不向前捅进石柱），空手沿刃慢拭，沉稳自然！
        const wipe = Math.sin(rt.subT * 2.8);
        return {
          lean: 0.04 + Math.sin(ph * 0.6) * 0.015, crouch: 2.0 + Math.sin(ph) * 0.4, twist: 0.08,
          jumpY: 0, strideNear: -10.5, strideFar: 12.5, liftNear: 0, liftFar: 0,
          bootPitchNear: 0, bootPitchFar: 0,
          handNear: { x: -6, y: 27 + Math.sin(ph) * 0.5 },
          handFar:  { x: 6 + wipe * 6.5, y: 19 - wipe * 5.2 },
          bladeAngle: -0.76 + wipe * 0.03, twoHanded: false, gripSpread: 0,
        };
      }
      const peer = Math.max(0, Math.sin(rt.subT * 0.9));
      return {
        lean: -0.02 + Math.sin(ph * 0.6) * 0.03, crouch: 0.5 - bounce * 0.4, twist: Math.sin(rt.subT * 0.7) * 0.12,
        jumpY: 0, strideNear: -10, strideFar: 11.5, liftNear: 0, liftFar: 0,
        bootPitchNear: 0, bootPitchFar: 0,
        handNear: { x: -9.5, y: 42.5 + Math.sin(ph) * 0.8 },
        handFar:  { x: lerp(8.5, 16, peer), y: lerp(41.0, -5, peer) },
        bladeAngle: 1.98 + Math.sin(ph) * 0.03, twoHanded: false, gripSpread: 0,
      };
    }

    if (arch === 'spearman') {
      if (isMovingRoutine) {
        return {
          lean: 0.05, crouch: 1.5 - bounce, twist: -strideBias * 0.12,
          jumpY: 0, strideNear, strideFar, liftNear, liftFar, bootPitchNear, bootPitchFar,
          handNear: { x: 10, y: 12 + Math.sin(ph) * 1.2 },
          handFar:  { x: 8 + strideBias * 12, y: 41.5 - Math.abs(strideBias) * 2 },
          bladeAngle: -2.42 + strideBias * 0.04, twoHanded: false, gripSpread: 0,
        };
      }
      const talkGest = rt.act === 'chat_west' ? Math.max(0, Math.sin(rt.subT * 2.6)) * 0.45 : 0;
      return {
        lean: 0.01 + Math.sin(ph * 0.5) * 0.02, crouch: 0.5 - bounce * 0.3, twist: -0.04,
        jumpY: 0, strideNear: -10.5, strideFar: 12, liftNear: 0, liftFar: 0,
        bootPitchNear: 0, bootPitchFar: 0,
        handNear: { x: 15, y: 18 + Math.sin(ph) * 0.8 },
        handFar:  { x: lerp(7.5, 19, talkGest), y: lerp(42.0, 22, talkGest) },
        bladeAngle: -1.46 + Math.sin(ph * 0.6) * 0.02, twoHanded: false, gripSpread: 0,
      };
    }

    if (arch === 'shieldman') {
      if (isMovingRoutine) {
        return {
          lean: 0.06, crouch: 3.0 - bounce, twist: -strideBias * 0.10,
          jumpY: 0, strideNear, strideFar, liftNear, liftFar, bootPitchNear, bootPitchFar,
          handNear: { x: -8 - strideBias * 4, y: 37.5 },
          handFar:  { x: 14 + strideBias * 3, y: 24.5 - bounce * 0.4 },
          bladeAngle: 1.85 + strideBias * 0.05, twoHanded: false, gripSpread: 0,
        };
      }
      return {
        lean: 0.02, crouch: 2.0 + Math.sin(ph * 0.7) * 0.5, twist: -0.06,
        jumpY: 0, strideNear: -11.5, strideFar: 13.0, liftNear: 0, liftFar: 0,
        bootPitchNear: 0, bootPitchFar: 0,
        handNear: { x: -8, y: 38.5 + Math.sin(ph) * 0.7 },
        handFar:  { x: 14, y: 25.0 + Math.sin(ph * 0.8) * 0.5 },
        bladeAngle: 1.72, twoHanded: false, gripSpread: 0,
      };
    }

    if (arch === 'bomber') {
      if (isMovingRoutine) {
        return {
          lean: 0.07, crouch: 2.0 - bounce, twist: -strideBias * 0.14,
          jumpY: 0, strideNear, strideFar, liftNear, liftFar, bootPitchNear, bootPitchFar,
          handNear: { x: 8 - strideBias * 6, y: 36.5 },
          handFar:  { x: -6 + strideBias * 10, y: 38.5 },
          bladeAngle: 0.48, twoHanded: false, gripSpread: 0,
        };
      }
      return {
        lean: 0.03, crouch: 1.5 + Math.sin(ph * 0.7) * 0.5, twist: -0.04,
        jumpY: 0, strideNear: -10, strideFar: 11.5, liftNear: 0, liftFar: 0,
        bootPitchNear: 0, bootPitchFar: 0,
        handNear: { x: 11, y: 29.0 + Math.sin(ph) * 1.0 },
        handFar:  { x: -7, y: 39.5 + Math.sin(ph * 0.8) * 0.6 },
        bladeAngle: 0.42, twoHanded: false, gripSpread: 0,
      };
    }

    if (arch === 'archer') {
      if (isMovingRoutine) {
        return {
          lean: 0.05, crouch: 1.5 - bounce, twist: -strideBias * 0.14,
          jumpY: 0, strideNear, strideFar, liftNear, liftFar, bootPitchNear, bootPitchFar,
          handNear: { x: 10 - strideBias * 4, y: 38.5 },
          handFar:  { x: 6 + strideBias * 11, y: 40.5 },
          bladeAngle: 0.45, twoHanded: false, gripSpread: 0, bowPull: 0,
        };
      }
      if (rt.act === 'fletch_arrows') {
        const fidget = Math.sin(rt.subT * 3.4);
        return {
          lean: 0.08, crouch: 4 + Math.sin(ph) * 0.5, twist: 0.08,
          jumpY: 0, strideNear: -10.5, strideFar: 12.0, liftNear: 0, liftFar: 0,
          bootPitchNear: 0, bootPitchFar: 0,
          handNear: { x: 10, y: 24 },
          handFar:  { x: 15 + fidget * 4, y: 21 + fidget * 1.8 },
          bladeAngle: 0.58, twoHanded: false, gripSpread: 0, bowPull: 0,
        };
      }
      return {
        lean: 0.01, crouch: 0.5 - bounce * 0.3, twist: -0.05,
        jumpY: 0, strideNear: -10, strideFar: 11.5, liftNear: 0, liftFar: 0,
        bootPitchNear: 0, bootPitchFar: 0,
        handNear: { x: 10.5, y: 38.5 + Math.sin(ph) * 0.8 },
        handFar:  { x: -7.5, y: 41.0 + Math.sin(ph * 0.8) * 0.6 },
        bladeAngle: 0.42, twoHanded: false, gripSpread: 0, bowPull: 0,
      };
    }

    if (arch === 'hookman') {
      // 提灯钩客：微佝身形，远手提灯前照暗渠、近手低垂铁链钩伺机！
      const lanternBob = Math.sin(ph * 1.1) * 1.8;
      return {
        lean: isMovingRoutine ? 0.14 : 0.11,
        crouch: (isMovingRoutine ? 5.5 - bounce : 4.5 + Math.sin(ph * 0.7) * 0.6),
        twist: isMovingRoutine ? -strideBias * 0.14 : 0.08,
        jumpY: 0,
        strideNear: isMovingRoutine ? strideNear : -10.5,
        strideFar: isMovingRoutine ? strideFar : 12.5,
        liftNear: isMovingRoutine ? liftNear : 0,
        liftFar: isMovingRoutine ? liftFar : 0,
        bootPitchNear: isMovingRoutine ? bootPitchNear : 0,
        bootPitchFar: isMovingRoutine ? bootPitchFar : 0,
        handNear: { x: -10 - (isMovingRoutine ? strideBias * 6 : 0), y: 36.5 + lanternBob * 0.4 },
        handFar:  { x: 20 + (isMovingRoutine ? strideBias * 4 : 0), y: 12.0 + lanternBob },
        bladeAngle: 1.72, twoHanded: false, gripSpread: 0,
      };
    }

    if (arch === 'liuqinglan') {
      const breath = Math.sin(ph * 0.95) * 1.1;
      return {
        lean: isMovingRoutine ? 0.14 : 0.06,
        crouch: isMovingRoutine ? 6.5 - bounce : 4.5 + breath * 0.4,
        twist: isMovingRoutine ? -strideBias * 0.18 : -0.14,
        jumpY: 0,
        strideNear: isMovingRoutine ? strideNear : -11.5,
        strideFar: isMovingRoutine ? strideFar : 13.5,
        liftNear: isMovingRoutine ? liftNear : 0,
        liftFar: isMovingRoutine ? liftFar : 0,
        bootPitchNear: isMovingRoutine ? bootPitchNear : 0,
        bootPitchFar: isMovingRoutine ? bootPitchFar : 0,
        handNear: { x: 18 - (isMovingRoutine ? strideBias * 5 : 0), y: 15.0 + breath },
        handFar:  { x: -12 + (isMovingRoutine ? strideBias * 4 : 0), y: 18.0 - breath * 0.5 },
        bladeAngle: 0.42, twoHanded: false, gripSpread: 0,
      };
    }

    if (arch === 'chiwei') {
      // 赤苇娘子：低伏猎影双刃姿，反握短刀随时遁入水雾！
      const breath = Math.sin(ph * 1.0) * 1.1;
      return {
        lean: isMovingRoutine ? 0.22 : 0.16,
        crouch: (isMovingRoutine ? 10.0 - bounce : 9.5 + breath * 0.5),
        twist: isMovingRoutine ? -strideBias * 0.20 : -0.14,
        jumpY: 0,
        strideNear: isMovingRoutine ? strideNear : -13.0,
        strideFar: isMovingRoutine ? strideFar : 15.0,
        liftNear: isMovingRoutine ? liftNear : 0,
        liftFar: isMovingRoutine ? liftFar : 0,
        bootPitchNear: isMovingRoutine ? bootPitchNear : 0,
        bootPitchFar: isMovingRoutine ? bootPitchFar : 0,
        handNear: { x: -13 - (isMovingRoutine ? strideBias * 6 : 0), y: 31.0 + breath },
        handFar:  { x: 16 + (isMovingRoutine ? strideBias * 8 : 0), y: 25.0 - breath * 0.6 },
        bladeAngle: 2.38, twoHanded: false, gripSpread: 0,
      };
    }

    if (arch === 'monolith') {
      // 负碑力士：双手沉稳托护巨型断碑于身前（碎碑后呈低俯狂怒徒手姿）
      const heave = Math.sin(ph * 0.75) * 1.2;
      return {
        lean: enemy.steleIntact ? 0.04 : 0.16,
        crouch: (isMovingRoutine ? 5.0 - bounce * 0.7 : 4.5 + heave * 0.4),
        twist: isMovingRoutine ? -strideBias * 0.08 : -0.04,
        jumpY: 0,
        strideNear: isMovingRoutine ? strideNear : -13.5,
        strideFar: isMovingRoutine ? strideFar : 14.5,
        liftNear: isMovingRoutine ? liftNear : 0,
        liftFar: isMovingRoutine ? liftFar : 0,
        bootPitchNear: isMovingRoutine ? bootPitchNear : 0,
        bootPitchFar: isMovingRoutine ? bootPitchFar : 0,
        handNear: enemy.steleIntact ? { x: 15, y: 18 + heave } : { x: -10, y: 32 + heave },
        handFar:  enemy.steleIntact ? { x: 10, y: 26 + heave } : { x: 16, y: 28 - heave },
        bladeAngle: enemy.steleIntact ? -1.52 : 1.95,
        twoHanded: Boolean(enemy.steleIntact), gripSpread: enemy.steleIntact ? 16 : 0,
      };
    }

    if (arch === 'shen') {
      // 沈孤鸿：霜崖剑宗孤高清立姿，断剑低斜垂手、远手负于腰侧，霜风吹袍不动如山！
      const sway = Math.sin(ph * 0.65) * 0.9;
      return {
        lean: isMovingRoutine ? 0.06 : 0.02,
        crouch: isMovingRoutine ? 2.5 - bounce : 1.5,
        twist: isMovingRoutine ? -strideBias * 0.12 : -0.10,
        jumpY: 0,
        strideNear: isMovingRoutine ? strideNear : -10.5,
        strideFar: isMovingRoutine ? strideFar : 12.5,
        liftNear: isMovingRoutine ? liftNear : 0,
        liftFar: isMovingRoutine ? liftFar : 0,
        bootPitchNear: isMovingRoutine ? bootPitchNear : 0,
        bootPitchFar: isMovingRoutine ? bootPitchFar : 0,
        handNear: { x: 14 - (isMovingRoutine ? strideBias * 4 : 0), y: 31.5 + sway },
        handFar:  { x: -13 + (isMovingRoutine ? strideBias * 6 : 0), y: 34.0 },
        bladeAngle: 0.92 + sway * 0.015, twoHanded: false, gripSpread: 0,
      };
    }

    if (arch === 'yantuo') {
      // 严拓：铁闸镇将重壁姿，远手横锁玄铁巨盾、近手沉握长刀（弃盾后转双手横刀狂势）
      const breath = Math.sin(ph * 0.75) * 0.9;
      return {
        lean: isMovingRoutine ? 0.08 : 0.04,
        crouch: isMovingRoutine ? 4.0 - bounce * 0.8 : 3.0 + breath * 0.4,
        twist: isMovingRoutine ? -strideBias * 0.10 : -0.08,
        jumpY: 0,
        strideNear: isMovingRoutine ? strideNear : -13.0,
        strideFar: isMovingRoutine ? strideFar : 14.5,
        liftNear: isMovingRoutine ? liftNear : 0,
        liftFar: isMovingRoutine ? liftFar : 0,
        bootPitchNear: isMovingRoutine ? bootPitchNear : 0,
        bootPitchFar: isMovingRoutine ? bootPitchFar : 0,
        handNear: { x: -8 - (isMovingRoutine ? strideBias * 4 : 0), y: 34.0 + breath },
        handFar:  { x: 18 + (isMovingRoutine ? strideBias * 3 : 0), y: 22.0 + breath * 0.5 },
        bladeAngle: enemy.shieldIntact ? 1.88 : -0.82,
        twoHanded: !enemy.shieldIntact, gripSpread: enemy.shieldIntact ? 0 : 16,
      };
    }

    if (arch === 'xiewujiu') {
      // 谢无咎：玄墨大都督威严负手姿，身姿笔挺、远手负背、玄墨长刀斜指血月石阶！
      const sway = Math.sin(ph * 0.6) * 0.8;
      return {
        lean: isMovingRoutine ? 0.04 : -0.01,
        crouch: isMovingRoutine ? 1.5 - bounce : 0.0,
        twist: isMovingRoutine ? -strideBias * 0.10 : -0.14,
        jumpY: 0,
        strideNear: isMovingRoutine ? strideNear : -11.0,
        strideFar: isMovingRoutine ? strideFar : 13.0,
        liftNear: isMovingRoutine ? liftNear : 0,
        liftFar: isMovingRoutine ? liftFar : 0,
        bootPitchNear: isMovingRoutine ? bootPitchNear : 0,
        bootPitchFar: isMovingRoutine ? bootPitchFar : 0,
        handNear: { x: 15 - (isMovingRoutine ? strideBias * 3 : 0), y: 26.5 + sway },
        handFar:  { x: -16, y: 30.0 },
        bladeAngle: 1.18 + sway * 0.012, twoHanded: false, gripSpread: 0,
      };
    }

    // 裴骁（general）：大开大合持陌刀踱步与举壶独酌
    if (isMovingRoutine) {
      return {
        lean: 0.05, crouch: 1.8 - bounce, twist: -0.08 - strideBias * 0.12,
        jumpY: 0, strideNear, strideFar, liftNear, liftFar, bootPitchNear, bootPitchFar,
        handNear: { x: 2 - strideBias * 4, y: 10 + Math.sin(ph) * 1.2 },
        handFar:  { x: 9 + strideBias * 11, y: 40.5 - Math.abs(strideBias) * 2 },
        bladeAngle: -2.26 + strideBias * 0.05, twoHanded: false, gripSpread: 0,
      };
    }
    if (rt.act === 'drink_flask') {
      const lift = Math.sin(clamp((rt.subT - 0.35) / 2.6, 0, 1) * Math.PI);
      return {
        lean: -0.02 - lift * 0.06, crouch: 0.5, twist: -0.06,
        jumpY: 0, strideNear: -11, strideFar: 13, liftNear: 0, liftFar: 0,
        bootPitchNear: 0, bootPitchFar: 0,
        handNear: { x: 18, y: 19 },
        handFar:  { x: lerp(10, 15, lift), y: lerp(40, -10, lift) },
        bladeAngle: 1.54, twoHanded: false, gripSpread: 0,
      };
    }
    return {
      lean: 0.01, crouch: 0.5 - bounce * 0.3, twist: -0.06,
      jumpY: 0, strideNear: -11.5, strideFar: 13.5, liftNear: 0, liftFar: 0,
      bootPitchNear: 0, bootPitchFar: 0,
      handNear: { x: 18, y: 19 + Math.sin(ph * 0.8) * 0.8 },
      handFar:  { x: -13.5, y: 35.5 },
      bladeAngle: 1.54, twoHanded: false, gripSpread: 0,
    };
  }

  // ==================== B. 起疑探查态（停活警觉、按刀张望） ====================
  if (isSuspicious) {
    if (arch === 'raider') {
      return {
        lean: 0.12, crouch: 6 - bounce * 0.6, twist: -0.10,
        jumpY: 0, strideNear, strideFar, liftNear, liftFar, bootPitchNear, bootPitchFar,
        handNear: { x: -10, y: 36 }, handFar: { x: 16, y: 24 },
        bladeAngle: 2.18, twoHanded: false, gripSpread: 0,
      };
    }
    if (arch === 'spearman') {
      return {
        lean: 0.06, crouch: 5 - bounce * 0.6, twist: -0.16,
        jumpY: 0, strideNear, strideFar, liftNear, liftFar, bootPitchNear, bootPitchFar,
        handNear: { x: 16, y: 16 }, handFar: { x: -12, y: 26 },
        bladeAngle: -0.58, twoHanded: true, gripSpread: 30,
      };
    }
    if (arch === 'archer') {
      return {
        lean: 0.08, crouch: 6 - bounce * 0.6, twist: -0.22,
        jumpY: 0, strideNear, strideFar, liftNear, liftFar, bootPitchNear, bootPitchFar,
        handNear: { x: 22, y: 10 }, handFar: { x: 4, y: 14 },
        bladeAngle: 0.06, twoHanded: false, gripSpread: 0, bowPull: 0.22,
      };
    }
    return {
      lean: 0.04, crouch: 4 - bounce * 0.6, twist: -0.12,
      jumpY: 0, strideNear, strideFar, liftNear, liftFar, bootPitchNear, bootPitchFar,
      handNear: { x: 18, y: 16 }, handFar: { x: 8, y: 28 },
      bladeAngle: 1.48, twoHanded: true, gripSpread: 16,
    };
  }

  // ==================== C. 实战对峙与游走态 ====================
  if (arch === 'raider') {
    const farX = 18 + strideBias * 14;
    const farY = 20 - Math.max(0, strideBias) * 6 + Math.sin(ph * 1.4) * 1.8;
    const nearX = -14 - strideBias * 7;
    const nearY = 30 - Math.abs(strideBias) * 2;
    return {
      lean: 0.18 + moveBlend * 0.12,
      crouch: 10 + moveBlend * 2.5 - bounce,
      twist: -0.18 - strideBias * 0.24,
      jumpY: 0, strideNear, strideFar, liftNear, liftFar, bootPitchNear, bootPitchFar,
      handNear: { x: nearX, y: nearY },
      handFar:  { x: farX,  y: farY },
      bladeAngle: 2.24 + strideBias * 0.10,
      twoHanded: false, gripSpread: 0,
    };
  }

  if (arch === 'spearman') {
    const aimTilt = clamp((hero.y - enemy.y) * 0.0015, -0.14, 0.14);
    const sway = Math.sin(ph) * 1.6;
    return {
      lean: 0.08 + moveBlend * 0.08,
      crouch: 8 + moveBlend * 2.2 - bounce,
      twist: -0.24 - strideBias * 0.14,
      jumpY: 0, strideNear, strideFar, liftNear, liftFar, bootPitchNear, bootPitchFar,
      handNear: { x: 14 - strideBias * 3, y: 20 + sway },
      handFar:  { x: -18, y: 22 + sway },
      bladeAngle: -0.06 + aimTilt + Math.sin(ph) * 0.025,
      twoHanded: true, gripSpread: 34,
    };
  }

  if (arch === 'archer') {
    const sway = Math.sin(ph) * 1.5;
    return {
      lean: 0.06 + moveBlend * 0.08,
      crouch: 8 + moveBlend * 2.0 - bounce,
      twist: -0.28 - strideBias * 0.14,
      jumpY: 0, strideNear, strideFar, liftNear, liftFar, bootPitchNear, bootPitchFar,
      handNear: { x: 22, y: 10 + sway },
      handFar:  { x: -4, y: 18 + sway },
      bladeAngle: 0.08,
      twoHanded: false, gripSpread: 0, bowPull: 0.15,
    };
  }

  if (arch === 'hookman') {
    const sway = Math.sin(ph * 1.2) * 1.8;
    return {
      lean: 0.16 + moveBlend * 0.08,
      crouch: 9 + moveBlend * 2.0 - bounce,
      twist: -0.12 - strideBias * 0.16,
      jumpY: 0, strideNear, strideFar, liftNear, liftFar, bootPitchNear, bootPitchFar,
      handNear: { x: -12 - strideBias * 5, y: 30 + sway },
      handFar:  { x: 22 + strideBias * 4, y: 12 + sway * 0.7 },
      bladeAngle: 1.92 + strideBias * 0.08, twoHanded: false, gripSpread: 0,
    };
  }

  if (arch === 'liuqinglan') {
    const sway = Math.sin(ph * 1.35) * 1.5;
    return {
      lean: 0.14 + moveBlend * 0.10,
      crouch: 9 + moveBlend * 2.2 - bounce,
      twist: -0.20 - strideBias * 0.22,
      jumpY: 0, strideNear, strideFar, liftNear, liftFar, bootPitchNear, bootPitchFar,
      handNear: { x: 24 - strideBias * 5, y: 14 + sway },
      handFar:  { x: -14 + strideBias * 7, y: 18 - sway * 0.6 },
      bladeAngle: 0.36 + strideBias * 0.12, twoHanded: false, gripSpread: 0,
    };
  }

  if (arch === 'chiwei') {
    const sway = Math.sin(ph * 1.5) * 1.8;
    return {
      lean: 0.24 + moveBlend * 0.12,
      crouch: 13 + moveBlend * 2.5 - bounce,
      twist: -0.22 - strideBias * 0.24,
      jumpY: 0, strideNear, strideFar, liftNear, liftFar, bootPitchNear, bootPitchFar,
      handNear: { x: -15 - strideBias * 6, y: 28 + sway },
      handFar:  { x: 19 + strideBias * 10, y: 21 - sway * 0.6 },
      bladeAngle: 2.38 + strideBias * 0.10, twoHanded: false, gripSpread: 0,
    };
  }

  if (arch === 'monolith') {
    const sway = Math.sin(ph * 0.9) * 1.4;
    return {
      lean: (enemy.steleIntact ? 0.06 : 0.20) + moveBlend * 0.08,
      crouch: 8 + moveBlend * 2.2 - bounce * 0.7,
      twist: -0.14 - strideBias * 0.10,
      jumpY: 0, strideNear, strideFar, liftNear, liftFar, bootPitchNear, bootPitchFar,
      handNear: enemy.steleIntact ? { x: 18, y: 14 + sway } : { x: -12, y: 28 + sway },
      handFar:  enemy.steleIntact ? { x: 10, y: 24 + sway } : { x: 20, y: 22 - sway },
      bladeAngle: enemy.steleIntact ? -1.48 : 2.05,
      twoHanded: Boolean(enemy.steleIntact), gripSpread: enemy.steleIntact ? 16 : 0,
    };
  }

  if (arch === 'shen') {
    // 沈孤鸿实战宗师架势：阔步弓马沉腰，右手斜展断剑，左手胸前捏剑指御风！
    const sway = Math.sin(ph * 1.05) * 1.3;
    const combatStrideNear = moveBlend > 0.12 ? strideNear : -20;
    const combatStrideFar  = moveBlend > 0.12 ? strideFar  : 22;
    return {
      lean: 0.08 + moveBlend * 0.07,
      crouch: 9 + moveBlend * 1.8 - bounce * 0.7,
      twist: -0.22 - strideBias * 0.16,
      jumpY: 0, strideNear: combatStrideNear, strideFar: combatStrideFar, liftNear, liftFar, bootPitchNear, bootPitchFar,
      handNear: { x: 26 - strideBias * 4, y: 12 + sway },
      handFar:  { x: -14 + strideBias * 5, y: 10 - sway * 0.5 },
      bladeAngle: 0.34 + Math.sin(ph * 0.9) * 0.025, twoHanded: false, gripSpread: 0,
    };
  }

  if (arch === 'shieldman' || arch === 'yantuo') {
    const sway = Math.sin(ph * 1.0) * 1.5;
    const hasShield = Boolean(enemy.shieldIntact);
    return {
      lean: (hasShield ? 0.08 : 0.14) + moveBlend * 0.08,
      crouch: 9 + moveBlend * 2.0 - bounce * 0.8,
      twist: -0.18 - strideBias * 0.12,
      jumpY: 0, strideNear, strideFar, liftNear, liftFar, bootPitchNear, bootPitchFar,
      handNear: hasShield ? { x: -10 - strideBias * 4, y: 31 + sway } : { x: 14, y: 20 + sway },
      handFar:  hasShield ? { x: 22 + strideBias * 3, y: 16 + sway * 0.5 } : { x: 2, y: 24 + sway },
      bladeAngle: hasShield ? 1.98 : -0.62 + Math.sin(ph) * 0.04,
      twoHanded: !hasShield, gripSpread: hasShield ? 0 : 18,
    };
  }

  if (arch === 'xiewujiu') {
    // 谢无咎实战对峙：居高临下的玄墨威压起手，三阶段重心压低如血月蓄势
    const sway = Math.sin(ph * 1.0) * 1.6;
    const p3Low = enemy.phase3 ? 5 : 0;
    return {
      lean: (enemy.phase3 ? 0.14 : 0.06) + moveBlend * 0.08,
      crouch: 5 + p3Low + moveBlend * 2.0 - bounce,
      twist: -0.24 - strideBias * 0.16,
      jumpY: 0, strideNear, strideFar, liftNear, liftFar, bootPitchNear, bootPitchFar,
      handNear: { x: 18 - strideBias * 3, y: 21 + sway },
      handFar:  { x: -14 + strideBias * 5, y: 26 - sway * 0.5 },
      bladeAngle: enemy.phase3 ? -0.34 : 0.88 + Math.sin(ph * 0.9) * 0.03,
      twoHanded: Boolean(enemy.phase3), gripSpread: enemy.phase3 ? 16 : 0,
    };
  }

  // 裴骁实战对峙
  const swaggerCarry = enemy.ai.intent === 'circle' && dist > 155;
  const sway = Math.sin(ph) * 2.0;
  if (swaggerCarry) {
    return {
      lean: 0.05 + moveBlend * 0.06,
      crouch: 5 - bounce,
      twist: -0.20 - strideBias * 0.12,
      jumpY: 0, strideNear, strideFar, liftNear, liftFar, bootPitchNear, bootPitchFar,
      handNear: { x: -4, y: -8 + sway },
      handFar:  { x: -12, y: 6 + sway },
      bladeAngle: -2.18 + Math.sin(ph) * 0.03,
      twoHanded: true, gripSpread: 18,
    };
  }
  return {
    lean: 0.07 + moveBlend * 0.09,
    crouch: 6 + moveBlend * 2.5 - bounce,
    twist: -0.18 - strideBias * 0.14,
    jumpY: 0, strideNear, strideFar, liftNear, liftFar, bootPitchNear, bootPitchFar,
    handNear: { x: 14, y: 22 + sway },
    handFar:  { x: 0,  y: 24 + sway },
    bladeAngle: -0.56 + Math.sin(ph) * 0.035,
    twoHanded: true, gripSpread: 18,
  };
}

/** 每帧更新敌兵生态日常 / 三段警戒 / 战术 AI / 平滑骨骼 / 物理布料 */
export function updateGeneralRig(enemy, hero, dt, {
  windStrength = 1.0,
  bounds = { x1: 110, x2: 1180, y1: 310, y2: 640 },
  allowAttack = true,
  sightBlocked = false,
  halfCover = false,
  stage = null,
  allies = null,
  isPrimaryMelee = true,
  weatherState = null,
  onEffect = null,
} = {}) {
  const c = enemy.combat;
  const ai = enemy.ai;
  const prof = enemy.profile;
  const arch = enemy.archetype;
  syncActorHeightMirrors(enemy, LEGACY_ELEV_UNIT_PX);
  enemy.elevVisual = lerp(
    enemy.elevVisual || 0,
    getActorTerrainZ(enemy) * LEGACY_ELEV_UNIT_PX + getActorAirZ(enemy),
    Math.min(1, dt * 16),
  );

  enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
  // === 赤焰火尸专属更新（直立踉踉跄跄僵尸步逼近主角，速度不快，贴身鼓胀蓄爆自爆！） ===
  if (enemy.isFlameSkull) {
    if (enemy.animState === 'dead') {
      enemy.deathT = Math.min(1, (enemy.deathT || 0) + dt * 2.8);
      return;
    }
    enemy.animTime = (enemy.animTime || 0) + dt;
    enemy.skullScurryPhase = (enemy.skullScurryPhase || 0) + dt * (enemy.skullState === 'fusing' ? 14 : 7.6);
    const skullHeroDead = !hero || hero.hp <= 0 || hero.animState === 'dead';
    const dxH = hero.x - enemy.x;
    const dyH = hero.y - enemy.y;
    const dH = Math.hypot(dxH, dyH) || 0.001;
    const angH = Math.atan2(dyH, dxH);

    if (enemy.skullState === 'punted') {
      enemy.skullPuntTimer -= dt;
      enemy.x = clamp(enemy.x + enemy.skullPuntVx * dt, bounds.x1 + 16, bounds.x2 - 16);
      enemy.y = clamp(enemy.y + enemy.skullPuntVy * dt, bounds.y1 + 16, bounds.y2 - 16);
      enemy.faceSign = enemy.skullPuntVx >= 0 ? 1 : -1;
      const ytTgt = Array.isArray(allies) ? allies.find((a) => a && a.archetype === 'yantuo' && a.animState !== 'dead') : null;
      const hitYt = ytTgt && Math.hypot(ytTgt.x - enemy.x, (ytTgt.y - enemy.y) * 1.2) <= 68;
      if (hitYt || enemy.skullPuntTimer <= 0) {
        enemy.skullState = 'exploded';
        enemy.hp = 0;
        enemy.animState = 'dead';
        enemy.deathT = 1;
        onEffect?.({ type: 'flame_skull_explode', x: enemy.x, y: enemy.y, punted: true, owner: enemy, radius: 108, dmg: 36 });
      }
    } else if (enemy.skullState === 'fusing') {
      // 贴近主角高举双臂燃焰鼓胀 0.78s 蓄爆，脚步极缓给足玩家闪避或抽飞反应窗口
      enemy.facing = angH;
      enemy.faceSign = dxH >= 0 ? 1 : -1;
      enemy.skullFuseTimer = Math.max(0, (enemy.skullFuseTimer || 0) - dt);
      const creepSpd = 28;
      enemy.vx = (dxH / dH) * creepSpd;
      enemy.vy = (dyH / dH) * creepSpd * 0.78;
      enemy.x = clamp(enemy.x + enemy.vx * dt, bounds.x1 + 16, bounds.x2 - 16);
      enemy.y = clamp(enemy.y + enemy.vy * dt, bounds.y1 + 16, bounds.y2 - 16);
      if (enemy.skullFuseTimer <= 0) {
        enemy.skullState = 'exploded';
        enemy.hp = 0;
        enemy.animState = 'dead';
        enemy.deathT = 1;
        onEffect?.({ type: 'flame_skull_explode', x: enemy.x, y: enemy.y, punted: false, owner: enemy, radius: 96, dmg: 16 });
      }
    } else {
      // 僵尸式踉踉跄跄慢冲（约 105 px/s，带一拐一拐的摇晃顿挫步频！）
      enemy.facing = angH;
      enemy.faceSign = dxH >= 0 ? 1 : -1;
      const shambleCadence = 0.66 + 0.52 * Math.abs(Math.sin(enemy.skullScurryPhase * 0.55));
      const baseSpd = 108 * shambleCadence;
      const swayAng = Math.sin(enemy.skullScurryPhase * 0.55) * 0.22;
      const moveA = angH + swayAng;
      enemy.vx = lerp(enemy.vx || 0, Math.cos(moveA) * baseSpd, Math.min(1, dt * 7.5));
      enemy.vy = lerp(enemy.vy || 0, Math.sin(moveA) * baseSpd * 0.80, Math.min(1, dt * 7.5));
      enemy.x = clamp(enemy.x + enemy.vx * dt, bounds.x1 + 16, bounds.x2 - 16);
      enemy.y = clamp(enemy.y + enemy.vy * dt, bounds.y1 + 16, bounds.y2 - 16);
      if (dH <= 84 && !skullHeroDead) {
        enemy.skullState = 'fusing';
        enemy.skullFuseTimer = enemy.skullFuseMax || 0.78;
        onEffect?.({ type: 'flame_skull_fuse', x: enemy.x, y: enemy.y - 34 });
      }
    }
    updatePaintFacing(enemy, dt);
    const scJ = enemy.scale || 0.86;
    enemy.joints = {
      ground: { x: enemy.x, y: enemy.y },
      head: { x: enemy.x + enemy.faceSign * 10 * scJ, y: enemy.y - 84 * scJ },
      chest: { x: enemy.x + enemy.faceSign * 5 * scJ, y: enemy.y - 62 * scJ },
      pelvis: { x: enemy.x, y: enemy.y - 42 * scJ },
      footNear: { x: enemy.x - 10 * scJ, y: enemy.y },
      footFar: { x: enemy.x + 10 * scJ, y: enemy.y },
    };
    return;
  }

  if ((enemy.phaseInvulnTimer || 0) > 0) enemy.phaseInvulnTimer = Math.max(0, enemy.phaseInvulnTimer - dt);
  if ((enemy.scorchChillTimer || 0) > 0) enemy.scorchChillTimer = Math.max(0, enemy.scorchChillTimer - dt);
  if ((enemy.flameBladeTimer || 0) > 0) enemy.flameBladeTimer = Math.max(0, enemy.flameBladeTimer - dt);
  if ((enemy._wolfHornCd || 0) > 0) enemy._wolfHornCd = Math.max(0, enemy._wolfHornCd - dt);
  if ((enemy._skyRitualCd || 0) > 0) enemy._skyRitualCd = Math.max(0, enemy._skyRitualCd - dt);
  if ((enemy._xieRitualCd || 0) > 0) enemy._xieRitualCd = Math.max(0, enemy._xieRitualCd - dt);
  if (enemy.archetype === 'liuqinglan' && !enemy.miasmaShieldActive && enemy.awake && enemy.animState !== 'dead' && enemy.animState !== 'staggered') {
    if ((enemy.miasmaShieldRegenCd || 0) > 0) {
      enemy.miasmaShieldRegenCd = Math.max(0, enemy.miasmaShieldRegenCd - dt);
    }
    if ((enemy.miasmaShieldRegenCd || 0) <= 0) {
      enemy.miasmaShield = enemy.maxMiasmaShield || 100;
      enemy.miasmaShieldActive = true;
    }
  }
  if (enemy.iaidoTraces && enemy.iaidoTraces.length > 0) {
    for (let i = enemy.iaidoTraces.length - 1; i >= 0; i--) {
      enemy.iaidoTraces[i].life -= dt;
      if (enemy.iaidoTraces[i].life <= 0) enemy.iaidoTraces.splice(i, 1);
    }
  }
  if (enemy.reedPetals && enemy.reedPetals.length > 0) {
    for (let i = enemy.reedPetals.length - 1; i >= 0; i--) {
      const rp = enemy.reedPetals[i];
      rp.life -= dt;
      rp.x += rp.vx * dt;
      rp.y += rp.vy * dt;
      rp.vx *= Math.pow(0.25, dt);
      rp.vy = rp.vy * Math.pow(0.45, dt) + 12 * dt;
      rp.rot += rp.vrot * dt;
      if (rp.life <= 0) enemy.reedPetals.splice(i, 1);
    }
  }
  if (c.impactBlastTimer > 0) c.impactBlastTimer = Math.max(0, c.impactBlastTimer - dt);
  if (ai.backstepCd > 0) ai.backstepCd = Math.max(0, ai.backstepCd - dt);
  if (ai.counterCd > 0) ai.counterCd = Math.max(0, ai.counterCd - dt);
  if (ai.feintCd > 0) ai.feintCd = Math.max(0, ai.feintCd - dt);
  if (ai.hitStreakTimer > 0) {
    ai.hitStreakTimer = Math.max(0, ai.hitStreakTimer - dt);
    if (ai.hitStreakTimer <= 0) ai.hitStreak = 0;
  }
  if (enemy.glintFlash) {
    enemy.glintFlash.life -= dt;
    if (enemy.glintFlash.life <= 0) enemy.glintFlash = null;
  }
  if (enemy.murmur) {
    enemy.murmur.life -= dt;
    if (enemy.murmur.life <= 0 || (enemy.alertState === 'combat' && !enemy.murmur.allowInCombat)) enemy.murmur = null;
  }
  for (let i = enemy.sharpenSparks.length - 1; i >= 0; i--) {
    const sp = enemy.sharpenSparks[i];
    sp.life -= dt;
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    sp.vy += 280 * dt;
    if (sp.life <= 0) enemy.sharpenSparks.splice(i, 1);
  }

  // 架势缓慢回复
  if (enemy.animState !== 'staggered' && enemy.animState !== 'dead') {
    if (enemy.postureRegenDelay > 0) enemy.postureRegenDelay = Math.max(0, enemy.postureRegenDelay - dt);
    else if (enemy.posture > 0) enemy.posture = Math.max(0, enemy.posture - 12 * dt);
  }

  // 环境异常状态（沾油减速 / 寒霜冻足 / 惊雷麻痹 / 烈焰持续灼烧）
  enemy.oiledTimer = Math.max(0, (enemy.oiledTimer || 0) - dt);
  enemy.frozenTimer = Math.max(0, (enemy.frozenTimer || 0) - dt);
  enemy.stunTimer = Math.max(0, (enemy.stunTimer || 0) - dt);
  enemy.quicksandSlowTimer = Math.max(0, (enemy.quicksandSlowTimer || 0) - dt);
  enemy.onIceTimer = Math.max(0, (enemy.onIceTimer || 0) - dt);
  enemy.lightningWarnTimer = Math.max(0, (enemy.lightningWarnTimer || 0) - dt);
  enemy.lightningRodTimer = Math.max(0, (enemy.lightningRodTimer || 0) - dt);
  enemy.wetTimer = weatherState && (weatherState.rainIntensity || 0) >= 0.35
    ? Math.max(enemy.wetTimer || 0, 2.5)
    : Math.max(0, (enemy.wetTimer || 0) - dt);
  enemy.drumBuffTimer = Math.max(0, (enemy.drumBuffTimer || 0) - dt);
  enemy._squadCallCd = Math.max(0, (enemy._squadCallCd || 0) - dt);
  if (enemy.drumBuffTimer > 0 && ai.attackCd > 0) {
    ai.attackCd = Math.max(0, ai.attackCd - dt * 0.28);
  }
  if ((enemy.mercyLockTimer || 0) > 0) enemy.mercyLockTimer = Math.max(0, enemy.mercyLockTimer - dt);
  if (enemy.burnTimer > 0 && enemy.frozenTimer > 0) {
    enemy.frozenTimer = 0;
  }
  if (enemy.archetype === 'yantuo' && enemy.phase2 && (enemy.scorchedAuraProgress || 0) > 0.25) {
    enemy.burnTimer = 0;
  }
  if (enemy.burnTimer > 0 && enemy.animState !== 'dead' && enemy.animState !== 'mercy_kneel' && !enemy.yielded && !(enemy.isBoss && enemy.standDown)) {
    enemy.burnTimer = Math.max(0, enemy.burnTimer - dt);
    enemy.burnTick = (enemy.burnTick || 0) + dt;
    if (enemy.burnTick >= 0.55) {
      enemy.burnTick = 0;
      const bDmg = arch === 'raider' ? 7 : arch === 'spearman' ? 8 : 9;
      enemy.hp = Math.max(0, enemy.hp - bDmg);
      enemy.posture = Math.min(enemy.maxPosture, enemy.posture + 7);
      enemy.hitFlash = 0.10;
      onEffect?.({ type: 'enemy_burn_tick', x: enemy.x, y: enemy.y - 68, dmg: bDmg });
      if (enemy.hp <= 0) {
        triggerDeath(enemy, { knockX: -enemy.faceSign * 140, dmg: bDmg, onEffect });
      } else {
        checkBossPhase2(enemy, onEffect);
      }
    }
  }
  const drumSpeedBoost = (enemy.drumBuffTimer || 0) > 0 ? 1.14 : 1.0;
  const sandScale = (enemy.quicksandSlowTimer || 0) > 0 ? (enemy.isBoss ? 0.78 : 0.58) : 1.0;
  const oilSpeedScale = (enemy.stunTimer || 0) > 0
    ? 0.0
    : (enemy.frozenTimer || 0) > 0
      ? (enemy.isBoss ? 0.12 : 0.0)
      : ((enemy.oiledTimer > 0 ? 0.62 : drumSpeedBoost) * sandScale);

  const dx = hero.x - enemy.x;
  const dy = hero.y - enemy.y;
  const rawDist = Math.hypot(dx, dy) || 0.001;
  const dist = Math.hypot(dx, dy * 1.25);
  const wantFace = dx >= 0 ? 1 : -1;
  const wantAngle = Math.atan2(dy, dx);
  const heroDead = !hero || hero.hp <= 0 || hero.animState === 'dead';

  // --- 0. 3/4 真 2D 视野锥 + 四档姿态/掩体遮挡感知（疾跑 > 直立 > 下蹲静步 > 掩体隐匿；彻底修复贴脸不打人！） ---
  const curFacing = typeof enemy.facing === 'number' ? enemy.facing : (enemy.faceSign === 1 ? 0 : Math.PI);
  const viewDot = (dx / rawDist) * Math.cos(curFacing) + (dy / rawDist) * Math.sin(curFacing);
  const coneCos = Math.cos(enemy.visionHalfAngle || 1.12);
  const heroSprinting = hero.animState === 'run';
  const heroStealthSlide = Boolean(hero.animState === 'dash' && hero.isStealthSlide);
  const heroCrouching = Boolean(hero.crouching);
  const heroNoisy = Boolean(hero.combat.activeMove || (hero.animState === 'dash' && !heroStealthSlide));
  const heroInCoverZone = Boolean((hero.inStealthCover || hero.inCoverShadow) && !heroSprinting && !heroNoisy);
  const heroConcealed = Boolean(heroCrouching && heroInCoverZone);
  const heroInReedsUpright = Boolean(hero.inStealthCover && !heroCrouching && !heroSprinting && !heroNoisy);
  const heroBehind = viewDot <= -0.25;
  const coneRangeVis = enemy.isBoss ? 340 : (heroConcealed ? 110 : heroCrouching ? 180 : 265);
  enemy.stealthVulnerable = false;
  enemy._ambushLabel = null;
  enemy._visionConeDebug = {
    angle: curFacing,
    halfAngle: enemy.visionHalfAngle || 1.12,
    range: coneRangeVis,
    blocked: Boolean(sightBlocked),
  };

  if (!heroDead && !enemy.standDown && enemy.alertState !== 'combat' && enemy.animState !== 'dead' && ai.mode !== 'passive') {
    const heroInSight = !sightBlocked && viewDot >= coneCos;
    let suspectDist;
    let instantDist;
    let fillRate;

    if (heroSprinting || heroNoisy) {
      // 1) 疾跑 / 挥刀 / 响亮轻功：正面远距秒警觉，背后 170px 内脚步声立刻惊动转身！
      suspectDist = enemy.isBoss ? (heroInSight ? 400 : 240) : (heroInSight ? 340 : 220);
      instantDist = enemy.isBoss ? (heroInSight ? 285 : 185) : (heroInSight ? 240 : 170);
      fillRate = 1.65;
    } else if (heroConcealed) {
      // 4) 下蹲 + 苇丛/残墙阴影隐匿：极难察觉，几乎贴身才会被发现
      suspectDist = enemy.isBoss ? (heroInSight ? 145 : 54) : (heroInSight ? 92 : 34);
      instantDist = enemy.isBoss ? (heroInSight ? 92 : 32) : (heroInSight ? 58 : 22);
      fillRate = 0.34;
    } else if (heroCrouching) {
      // 3) 开阔地下蹲静步：背后完全无声（可稳步摸背暗袭），正面压低视野半径
      suspectDist = enemy.isBoss ? (heroInSight ? 235 : 72) : (heroInSight ? 175 : 46);
      instantDist = enemy.isBoss ? (heroInSight ? 145 : 40) : (heroInSight ? 95 : 28);
      fillRate = 0.62;
    } else {
      // 2) 直立行走 / 站立（不再当作潜行！）：正面 175px 立刻开战、背后 95px 也会听见脚步声转身迎战！
      suspectDist = enemy.isBoss ? (heroInSight ? 350 : 195) : (heroInSight ? 265 : 140);
      instantDist = enemy.isBoss ? (heroInSight ? 245 : 135) : (heroInSight ? 175 : 95);
      fillRate = 1.15;
      if (heroInReedsUpright) {
        suspectDist *= 0.78;
        instantDist *= 0.76;
        fillRate *= 0.72;
      }
    }

    // 南河暗渠阴翳区 + 阶段三山雾/风沙视野衰减 + 雨声掩蔽脚步！
    const hasActiveLantern = enemy.archetype === 'hookman' && enemy.lanternIntact;
    if (hero.inDarkZone && !hasActiveLantern && !heroSprinting && !heroNoisy) {
      suspectDist *= 0.72;
      instantDist *= 0.70;
      fillRate *= 0.74;
    }
    if (weatherState) {
      const fogVis = Math.max(weatherState.fogDensity || 0, (weatherState.sandIntensity || 0) * 0.85);
      if (fogVis > 0.25 && !hasActiveLantern && heroInSight) {
        const visScale = clamp(1 - fogVis * 0.42, 0.56, 1.0);
        suspectDist *= visScale;
        instantDist *= visScale;
        fillRate *= (0.72 + visScale * 0.28);
      }
      const rainMask = weatherState.rainIntensity || 0;
      if (rainMask >= 0.32 && (!heroInSight || sightBlocked)) {
        // 骤雨雷声掩蔽足音：敌兵背后与隔墙听觉大幅削弱，极利于雨夜摸背暗袭！
        const hearScale = clamp(1 - rainMask * 0.44, 0.54, 1.0);
        suspectDist *= hearScale;
        instantDist *= hearScale;
        fillRate *= 0.68;
      }
    }

    // 半高残墙（直立露头时）：减缓警觉速度并小幅收束发现距；下蹲时已被 sightBlocked 完全阻断
    if (halfCover && !sightBlocked && heroInSight) {
      suspectDist *= 0.74;
      instantDist *= 0.68;
      fillRate *= 0.55;
    }

    // 残墙/巨岩/石柱/山脊真实阻断视线：隔墙下蹲彻底不可见，隔墙莽跑仍会被声响惊动
    if (sightBlocked) {
      if (heroCrouching) {
        suspectDist = 0;
        instantDist = 24;
        fillRate = 0.18;
      } else if (heroSprinting || heroNoisy) {
        suspectDist = Math.min(suspectDist, 165);
        instantDist = Math.min(instantDist, 108);
      } else {
        suspectDist = Math.min(suspectDist, 72);
        instantDist = Math.min(instantDist, 42);
      }
    }

    // 背刺 / 苇丛烟雾伏杀 / 残墙拐角伏杀窗口
    if (!sightBlocked && dist <= (heroConcealed ? 152 : heroCrouching ? 142 : 128) && (heroBehind || heroConcealed)) {
      enemy.stealthVulnerable = true;
      enemy._ambushLabel = heroConcealed ? 'E · 伏杀' : 'E · 暗袭';
    } else if (heroCrouching && hero.inCoverShadow && !enemy.isBoss && dist <= 118) {
      // 下蹲贴靠残墙/石柱/断车拐角：敌兵路过拐角近距时可旋身伏杀！
      enemy.stealthVulnerable = true;
      enemy._ambushLabel = 'E · 拐角伏杀';
    }

    const isBossArch = Boolean(enemy.isBoss);
    const bossInArenaBand = isBossArch && Math.abs(hero.y - enemy.homeY) <= 320 && Math.abs(hero.x - enemy.homeX) <= 560;
    const bossCrossTrigger = bossInArenaBand && enemy.aggroX > 0 && hero.x >= enemy.aggroX + (heroConcealed ? 240 : heroCrouching ? 165 : 95);
    const bossWarnTrigger = bossInArenaBand && enemy.aggroX > 0 && !heroConcealed && hero.x >= enemy.aggroX;
    const noisyRange = sightBlocked ? 155 : 235;

    const leashCd = (enemy._leashRetreatCd || 0) > 0
      ? Math.max(0, enemy._leashRetreatCd - dt)
      : 0;
    enemy._leashRetreatCd = leashCd;
    if (leashCd <= 0 && (dist < instantDist || (heroNoisy && dist < noisyRange) || bossCrossTrigger)) {
      alertEnemyToCombat(enemy, hero, { onEffect, playAwaken: true });
    } else if (leashCd <= 0 && (dist < suspectDist || bossWarnTrigger)) {
      if (enemy.alertState === 'routine') {
        triggerEnemySuspicion(enemy, hero.x, { onEffect, sourceY: hero.y });
      } else {
        enemy.investigateX = hero.x;
        enemy.investigateY = hero.y;
        enemy.suspiciousTimer = 2.4;
        enemy.suspicion = Math.min(1, enemy.suspicion + dt * fillRate);
        if (enemy.suspicion >= 1) {
          alertEnemyToCombat(enemy, hero, { onEffect, playAwaken: true });
        }
      }
    } else if (enemy.alertState === 'suspicious') {
      enemy.suspiciousTimer -= dt;
      enemy.suspicion = Math.max(0, enemy.suspicion - dt * 0.22);
      if (enemy.suspiciousTimer <= 0 && enemy.suspicion <= 0.05) {
        enemy.alertState = 'routine';
        const relaxLines = enemy.story.relaxLines || [];
        if (relaxLines.length) setEnemyMurmur(enemy, relaxLines[Math.floor(Math.random() * relaxLines.length)], 2.6);
      }
    }
  }

  const prevX = enemy.x;
  const prevY = enemy.y;

  // --- 1. 状态机与分兵种战术/日常 AI ---
  if (enemy.animState === 'dead') {
    enemy.deathT = Math.min(1, enemy.deathT + dt * 2.35);
    enemy.vx *= Math.pow(0.015, dt);
    enemy.vy *= Math.pow(0.015, dt);
    enemy.x = clamp(enemy.x + enemy.vx * dt, bounds.x1, bounds.x2);
  } else if (enemy.animState === 'mercy_kneel') {
    enemy.vx *= Math.pow(0.02, dt);
    enemy.vy *= Math.pow(0.02, dt);
    enemy.x = clamp(enemy.x + enemy.vx * dt, bounds.x1, bounds.x2);
    enemy.y = clamp(enemy.y + enemy.vy * dt, bounds.y1, bounds.y2);
    enemy.weaponGrounded = true;
  } else if (enemy.animState === 'staggered') {
    enemy.staggerTimer -= dt;
    enemy.vx *= Math.pow(0.03, dt);
    enemy.vy *= Math.pow(0.03, dt);
    enemy.x = clamp(enemy.x + enemy.vx * dt, bounds.x1, bounds.x2);
    if (enemy.staggerTimer <= 0) {
      enemy.animState = 'stalk';
      enemy.posture = Math.round(enemy.maxPosture * 0.35);
      ai.attackCd = 0.65;
    }
  } else if (c.activeMove) {
    const move = c.activeMove;
    c.elapsed += dt;
    const p = c.elapsed / move.duration;

    const lStart = move.lungeStart ?? move.activeStart;
    const lEnd   = move.lungeEnd ?? move.activeEnd;
    if (p >= lStart && p <= lEnd && move.lungeSpeed !== 0) {
      const lu = clamp((p - lStart) / Math.max(0.01, lEnd - lStart), 0, 1);
      const curve = Math.sin(lu * Math.PI * 0.85 + 0.15);
      const eAng = typeof enemy.facing === 'number' ? enemy.facing : (enemy.faceSign === 1 ? 0 : Math.PI);
      const spd = move.lungeSpeed * curve * oilSpeedScale;
      enemy.vx = Math.cos(eAng) * spd;
      enemy.vy = Math.sin(eAng) * spd * 0.80;
      if ((move.heavy || move.isEvade || move.id === 'raider_leap') && Math.floor(c.elapsed * 60) % 2 === 0) {
        pushEnemyAfterimage(enemy);
      }
    } else {
      enemy.vx *= Math.pow(0.0008, dt);
      enemy.vy *= Math.pow(0.0008, dt);
    }

    if (move.drawSoundAt && !c.drawSoundPlayed && p >= move.drawSoundAt) {
      c.drawSoundPlayed = true;
      onEffect?.({ type: 'bow_draw', x: enemy.x, y: enemy.y - 72 });
    }
    if (move.blinkFlankAt && !c.blinkFlankTriggered && p >= move.blinkFlankAt) {
      c.blinkFlankTriggered = true;
      pushEnemyAfterimage(enemy);
      const heroF = Number.isFinite(hero.facing) ? hero.facing : 0;
      const sideSign = Math.random() < 0.5 ? 1 : -1;
      const flankAng = heroF + sideSign * (Math.PI * 0.62);
      const tx = clamp(hero.x + Math.cos(flankAng) * 210, bounds.x1 + 35, bounds.x2 - 35);
      const ty = clamp(hero.y + Math.sin(flankAng) * 155, bounds.y1 + 35, bounds.y2 - 35);
      onEffect?.({ type: 'shen_blink_step', x1: enemy.x, y1: enemy.y - 42, x2: tx, y2: ty - 42 });
      enemy.x = tx;
      enemy.y = ty;
      enemy.facing = Math.atan2(hero.y - ty, hero.x - tx);
      enemy.depthFacing = Math.sin(enemy.facing);
      enemy.faceSign = Math.cos(enemy.facing) >= 0 ? 1 : -1;
      pushEnemyAfterimage(enemy);
    }
    if (move.sheathSoundAt && !c.sheathSoundPlayed && p >= move.sheathSoundAt) {
      c.sheathSoundPlayed = true;
      enemy.facing = wantAngle;
      enemy.depthFacing = Math.sin(wantAngle);
      enemy.faceSign = wantFace;
      onEffect?.({ type: 'pei_iaido_sheath', x: enemy.x, y: enemy.y - 68, faceSign: enemy.faceSign, angle: wantAngle });
    }
    if (move.iaidoFlashAt && !c.iaidoFlashTriggered && p >= move.iaidoFlashAt) {
      c.iaidoFlashTriggered = true;
      const eAng = typeof enemy.facing === 'number' ? enemy.facing : (enemy.faceSign === 1 ? 0 : Math.PI);
      const sx = enemy.x;
      const sy = enemy.y - 54;
      const ex = sx + Math.cos(eAng) * 265;
      const ey = sy + Math.sin(eAng) * 212;
      if (enemy.iaidoTraces) {
        enemy.iaidoTraces.push({ x1: sx, y1: sy, x2: ex, y2: ey, fiery: Boolean(enemy.phase2 || (enemy.flameBladeTimer || 0) > 0), life: 0.44, maxLife: 0.44 });
        if (enemy.iaidoTraces.length > 4) enemy.iaidoTraces.shift();
      }
      onEffect?.({ type: 'pei_iaido_flash', x: sx, y: sy, x2: ex, y2: ey, faceSign: enemy.faceSign, angle: eAng, fiery: Boolean(enemy.phase2 || (enemy.flameBladeTimer || 0) > 0) });
    }
    if (arch === 'yantuo' && move.id === 'yantuo_shield_charge' && stage && Array.isArray(stage.props) && p >= lStart && p <= lEnd) {
      for (let pi = 0; pi < stage.props.length; pi++) {
        const pr = stage.props[pi];
        if (!pr || pr.type !== 'pillar' || pr.collapsed || (pr.hp != null && pr.hp <= 0)) continue;
        if (Math.hypot(pr.x - enemy.x, (pr.y - enemy.y) * 1.15) < 62) {
          pr.collapsed = true;
          pr.hp = 0;
          pr.collapseT = 0.001;
          pr.fallDir = enemy.faceSign || 1;
          c.activeMove = null;
          enemy.activeArc = null;
          enemy.vx = -Math.cos(enemy.facing || 0) * 160;
          enemy.vy = -Math.sin(enemy.facing || 0) * 115;
          onEffect?.({ type: 'pillar_collapse', x: pr.x, y: pr.y, faceSign: enemy.faceSign });
          if (enemy.shieldIntact) {
            enemy.shieldHp = Math.max(0, (enemy.shieldHp || 4) - 2);
            if (enemy.shieldHp <= 0) {
              enemy.shieldIntact = false;
              onEffect?.({ type: 'shield_shatter', x: enemy.x + enemy.faceSign * 18, y: enemy.y - 66, faceSign: enemy.faceSign });
              checkBossPhase2(enemy, onEffect);
            } else {
              onEffect?.({ type: 'yantuo_shield_clang', x: enemy.x, y: enemy.y - 64 });
            }
          }
          enemy.posture = Math.min(enemy.maxPosture, enemy.posture + 48);
          enemy.animState = 'staggered';
          enemy.staggerTimer = 2.2;
          setEnemyMurmur(enemy, '“唔……这根石柱竟挡我盾路！”', 2.4, { allowInCombat: true });
          break;
        }
      }
    }
    if (arch === 'chile_windlord' && (move.id === 'cw_gale_charge' || move.id === 'cw_step_lunge') && stage && Array.isArray(stage.props) && p >= lStart && p <= lEnd) {
      for (let pi = 0; pi < stage.props.length; pi++) {
        const pr = stage.props[pi];
        if (!pr || pr.type !== 'steppe_megalith' || pr.collapsed || (pr.hp != null && pr.hp <= 0)) continue;
        if (Math.hypot(pr.x - enemy.x, (pr.y - enemy.y) * 1.15) < 68) {
          pr.collapsed = true;
          pr.hp = 0;
          c.activeMove = null;
          enemy.activeArc = null;
          enemy.animState = 'staggered';
          enemy.staggerTimer = 2.6;
          enemy.posture = Math.min(enemy.maxPosture, (enemy.posture || 0) + 45);
          enemy.vx = -Math.cos(enemy.facing || 0) * 165;
          enemy.vy = -Math.sin(enemy.facing || 0) * 120;
          if (enemy.m3Stats) enemy.m3Stats.megalithCrashes = (enemy.m3Stats.megalithCrashes || 0) + 1;
          onEffect?.({ type: 'cw_megalith_crash', x: pr.x, y: pr.y, boss: enemy, faceSign: enemy.faceSign });
          setEnemyMurmur(enemy, '“唔……竟借古石折我长风！”', 2.4, { allowInCombat: true });
          break;
        }
      }
    }
    // N2 陆沧霆「雷霆贯穹突」诱撞古铜引雷柱 -> 天雷反劈本体大破势 (+48 架势 + 导电链爆)！
    if (arch === 'thunder_lord' && move.id === 'tl_storm_rush' && stage && Array.isArray(stage.props) && p >= lStart && p <= lEnd) {
      for (let pi = 0; pi < stage.props.length; pi++) {
        const pr = stage.props[pi];
        if (!pr || (pr.type !== 'copper_conductor' && pr.type !== 'thunder_pillar') || (pr.overloadCd || 0) > 0) continue;
        if (Math.hypot(pr.x - enemy.x, (pr.y - enemy.y) * 1.15) < 72) {
          pr.overloadCd = 5.0;
          pr.arcGlow = 2.0;
          c.activeMove = null;
          enemy.activeArc = null;
          enemy.animState = 'staggered';
          enemy.staggerTimer = 2.6;
          enemy.posture = Math.min(enemy.maxPosture, (enemy.posture || 0) + 48);
          enemy.vx = -Math.cos(enemy.facing || 0) * 165;
          enemy.vy = -Math.sin(enemy.facing || 0) * 120;
          if (enemy.m3Stats) enemy.m3Stats.pillarOverloads = (enemy.m3Stats.pillarOverloads || 0) + 1;
          onEffect?.({ type: 'tl_pillar_overload', x: pr.x, y: pr.y, boss: enemy, faceSign: enemy.faceSign });
          setEnemyMurmur(enemy, '“唔……铜柱导雷反噬！”', 2.4, { allowInCombat: true });
          break;
        }
      }
    }
    if (arch === 'general' && stage && Array.isArray(stage.props) && p >= lStart && p <= lEnd) {
      for (let pi = 0; pi < stage.props.length; pi++) {
        const pr = stage.props[pi];
        if (!pr) continue;
        if (pr.type === 'brazier_stand' && (enemy.flameBladeTimer || 0) < 4.0) {
          if (Math.hypot(pr.x - enemy.x, pr.y - enemy.y) < 115) {
            enemy.flameBladeTimer = 8.0;
            onEffect?.({ type: 'fire_ignite', x: pr.x, y: pr.y - 36 });
          }
        } else if (pr.type === 'pillar' && !pr.collapsed && (move.isPeiIaido || move.id === 'modao_rush')) {
          if (Math.hypot(pr.x - enemy.x, (pr.y - enemy.y) * 1.15) < 58) {
            pr.collapsed = true;
            pr.hp = 0;
            pr.collapseT = 0.001;
            pr.fallDir = enemy.faceSign || 1;
            c.activeMove = null;
            enemy.activeArc = null;
            enemy.animState = 'staggered';
            enemy.staggerTimer = 2.2;
            enemy.posture = Math.min(enemy.maxPosture, enemy.posture + 36);
            enemy.vx = -Math.cos(enemy.facing || 0) * 140;
            enemy.vy = -Math.sin(enemy.facing || 0) * 110;
            onEffect?.({ type: 'pillar_collapse', x: pr.x, y: pr.y, faceSign: enemy.faceSign });
            setEnemyMurmur(enemy, '“唔……好借力！”', 2.4, { allowInCombat: true });
            break;
          }
        }
      }
    }

    if (move.isRanged && p < (move.fireAt || 0.7)) {
      enemy.facing = lerpAngleE(enemy.facing ?? wantAngle, wantAngle, Math.min(1, dt * 12));
      enemy.faceSign = wantFace;
    }

    if (move.glintAt && !c.glintTriggered && p >= move.glintAt && enemy.joints.weapon) {
      c.glintTriggered = true;
      const gPos = (move.unblockable || move.isRanged) ? enemy.joints.weapon.bladeTip : enemy.joints.weapon.gripPos;
      enemy.glintFlash = {
        x: gPos.x, y: gPos.y,
        life: 0.26, maxLife: 0.26,
        color: (move.unblockable || move.fiery) ? '#ff5232' : '#fff4cf',
      };
    }
    if (move.secondGlintAt && !c.secondGlintTriggered && p >= move.secondGlintAt && enemy.joints.weapon) {
      c.secondGlintTriggered = true;
      enemy.facing = wantAngle;
      enemy.depthFacing = Math.sin(wantAngle);
      enemy.faceSign = wantFace;
      const gPos = enemy.joints.weapon.bladeTip || enemy.joints.weapon.gripPos;
      enemy.glintFlash = {
        x: gPos.x, y: gPos.y,
        life: 0.28, maxLife: 0.28,
        color: '#ffe278',
      };
      onEffect?.({ type: 'enemy_whoosh_heavy', x: enemy.x, y: enemy.y - 72, faceSign: enemy.faceSign, archetype: enemy.archetype, moveId: move.id });
    }
    if (move.roarAt && !c.roarTriggered && p >= move.roarAt) {
      c.roarTriggered = true;
      onEffect?.({ type: 'boss_phase_roar_pulse', enemy, x: enemy.x, y: enemy.y, archetype: enemy.archetype });
    }
    if (move.hazardSpec && !c.hazardSpawned && p >= move.hazardSpec.at) {
      c.hazardSpawned = true;
      const hs = move.hazardSpec;
      const eAng = typeof enemy.facing === 'number' ? enemy.facing : (enemy.faceSign === 1 ? 0 : Math.PI);
      if (hs.mode === 'cross_hero') {
        const perp = eAng + Math.PI * 0.5;
        for (const sgn of [-1, 1]) {
          onEffect?.({
            type: 'spawn_hazard_strike',
            x: hero.x + Math.cos(perp) * 44 * sgn,
            y: hero.y + Math.sin(perp) * 32 * sgn,
            radius: hs.radius, delay: hs.delay, dmg: hs.dmg, postureDmg: hs.postureDmg, style: hs.style, angle: eAng,
          });
        }
      } else if (hs.mode === 'ring_around') {
        const cnt = hs.count || 3;
        for (let k = 0; k < cnt; k++) {
          const a = eAng + ((k / cnt) * Math.PI * 2);
          onEffect?.({
            type: 'spawn_hazard_strike',
            x: enemy.x + Math.cos(a) * (hs.ringDist || 160),
            y: enemy.y + Math.sin(a) * (hs.ringDist || 160) * 0.78,
            radius: hs.radius, delay: hs.delay + k * 0.14, dmg: hs.dmg, postureDmg: hs.postureDmg, style: hs.style, angle: a,
          });
        }
      } else if (hs.mode === 'ember_line') {
        // 焚沟裂岳斩：沿正前方滚出 3 道递进式焦土熔岩地缝（遇油沟即连环引燃！）
        const cnt = hs.count || 3;
        const stepD = hs.stepDist || 105;
        for (let k = 0; k < cnt; k++) {
          const distK = 95 + k * stepD;
          onEffect?.({
            type: 'spawn_hazard_strike',
            x: enemy.x + Math.cos(eAng) * distK,
            y: enemy.y + Math.sin(eAng) * distK * 0.78,
            radius: hs.radius || 74,
            delay: (hs.delay || 0.72) + k * 0.16,
            dmg: hs.dmg || 20,
            postureDmg: hs.postureDmg || 28,
            style: hs.style || 'ember',
            angle: eAng,
          });
        }
      } else if (hs.mode === 'sword_curtain') {
        // 万剑归冢 · 四道交错斜向寒剑幕（零圆形！沿交错角逐次落剑封锁退路！）
        const cnt = hs.count || 4;
        const baseA = eAng;
        const offsets = [
          [-78, -42, baseA + 0.58],
          [ 72, -36, baseA - 0.58],
          [-64,  48, baseA - 0.42],
          [ 68,  44, baseA + 0.42],
        ];
        for (let k = 0; k < Math.min(cnt, offsets.length); k++) {
          const [ox, oy, ang] = offsets[k];
          onEffect?.({
            type: 'spawn_hazard_strike',
            x: hero.x + ox,
            y: hero.y + oy,
            radius: hs.radius,
            slashLen: hs.slashLen || 205,
            delay: hs.delay + k * 0.16,
            dmg: hs.dmg,
            postureDmg: hs.postureDmg,
            style: hs.style,
            angle: ang,
          });
        }
      } else if (hs.mode === 'vine_trail') {
        const cnt = hs.count || 3;
        const stepD = hs.stepDist || 108;
        const toAng = Math.atan2(hero.y - enemy.y, hero.x - enemy.x);
        for (let k = 0; k < cnt; k++) {
          const distK = 95 + k * stepD;
          onEffect?.({
            type: 'spawn_hazard_strike',
            x: enemy.x + Math.cos(toAng) * distK,
            y: enemy.y + Math.sin(toAng) * distK * 0.78,
            radius: hs.radius || 74,
            delay: (hs.delay || 0.58) + k * 0.17,
            dmg: hs.dmg || 18,
            postureDmg: hs.postureDmg || 24,
            style: 'vine',
            angle: toAng,
          });
        }
      } else if (hs.mode === 'hero_spot') {
        onEffect?.({
          type: 'spawn_hazard_strike',
          x: hero.x, y: hero.y,
          radius: hs.radius, slashLen: hs.slashLen || null, delay: hs.delay, dmg: hs.dmg, postureDmg: hs.postureDmg, style: hs.style, angle: eAng,
        });
      } else {
        const cnt = hs.count || 2;
        const sp = hs.spacing || 105;
        for (let k = 1; k <= cnt; k++) {
          onEffect?.({
            type: 'spawn_hazard_strike',
            x: enemy.x + Math.cos(eAng) * (k * sp + 40),
            y: enemy.y + Math.sin(eAng) * (k * sp + 40) * 0.78,
            radius: hs.radius, delay: hs.delay + (k - 1) * 0.18, dmg: hs.dmg, postureDmg: hs.postureDmg, style: hs.style, angle: eAng,
          });
        }
      }
    }

    if (move.windBladesAt && !c.windBladesFired && p >= move.windBladesAt) {
      c.windBladesFired = true;
      const isXieBlade = move.windBladeStyle === 'xuanmo_gold' || move.windBladeStyle === 'xuanmo_crimson' || arch === 'xiewujiu';
      const isThunderViolet = !isXieBlade && (move.windBladeStyle === 'thunder_violet' || arch === 'thunder_lord');
      const isChileGold = !isXieBlade && !isThunderViolet && (move.windBladeStyle === 'chile_gold' || arch === 'chile_windlord');
      onEffect?.({
        type: isXieBlade ? 'xw_sword_blades' : isThunderViolet ? 'tl_arc_blades' : isChileGold ? 'cw_wind_blades' : 'lql_wind_blades',
        enemy,
        windStyle: move.windBladeStyle || (enemy.phase2 ? 'xuanmo_crimson' : 'xuanmo_gold'),
        x: enemy.x + enemy.faceSign * 18,
        y: enemy.y,
        faceSign: enemy.faceSign,
        angle: Math.atan2(hero.y - enemy.y, hero.x - enemy.x),
      });
    }

    if (move.xieRitualAt && !c.xieRitualFired && p >= move.xieRitualAt) {
      c.xieRitualFired = true;
      enemy._xieRitualCd = 15.0;
      if (enemy.m3Stats) enemy.m3Stats.ritualCasts = (enemy.m3Stats.ritualCasts || 0) + 1;
      onEffect?.({
        type: 'xw_ink_ritual_cast',
        enemy,
        x: hero.x,
        y: hero.y,
        bossX: enemy.x,
        bossY: enemy.y,
      });
    }

    if (move.skyRitualAt && !c.skyRitualFired && p >= move.skyRitualAt) {
      c.skyRitualFired = true;
      enemy._skyRitualCd = 15.0;
      if (enemy.m3Stats) enemy.m3Stats.ritualCasts = (enemy.m3Stats.ritualCasts || 0) + 1;
      onEffect?.({
        type: 'tl_sky_ritual_cast',
        enemy,
        x: hero.x,
        y: hero.y,
        bossX: enemy.x,
        bossY: enemy.y,
      });
    }

    if (move.triggersMagnetShock && !c.magnetShockFired && p >= 0.48) {
      c.magnetShockFired = true;
      onEffect?.({ type: 'thunder_chain_arc', x: enemy.x + enemy.faceSign * 34, y: enemy.y - 10, fromBruiser: true });
    }

    if (move.hornSummonAt && !c.hornSummonFired && p >= move.hornSummonAt) {
      c.hornSummonFired = true;
      enemy._wolfSummoned = true;
      onEffect?.({
        type: 'cw_wolf_horn_summon',
        enemy,
        x: enemy.x,
        y: enemy.y,
        faceSign: enemy.faceSign,
      });
    }

    if (move.isMiasmaVortex && !c.vortexSporeFired && p >= 0.46 && stage && Array.isArray(stage.props)) {
      c.vortexSporeFired = true;
      let bestPod = null;
      let bestD = 240;
      for (const pr of stage.props) {
        if (!pr || pr.type !== 'spore_pod' || pr.intact === false) continue;
        const d = Math.hypot(pr.x - enemy.x, pr.y - enemy.y);
        if (d < bestD) { bestD = d; bestPod = pr; }
      }
      if (bestPod) {
        bestPod.intact = false;
        if (bestPod.regrows) bestPod.regrowTimer = 18.0;
        if (enemy.m3Stats) enemy.m3Stats.sporeDetonations = (enemy.m3Stats.sporeDetonations || 0) + 1;
        onEffect?.({ type: 'spore_pod_burst', x: bestPod.x, y: bestPod.y, r: 155 });
      }
    }

    if (Array.isArray(move.fireTimes) && (c.burstFireIdx || 0) < move.fireTimes.length) {
      const nextT = move.fireTimes[c.burstFireIdx || 0];
      if (p >= nextT) {
        const idx = c.burstFireIdx || 0;
        c.burstFireIdx = idx + 1;
        const spreadOff = (idx - 1) * 20;
        const toAng = Math.atan2(hero.y - enemy.y, hero.x - enemy.x);
        const perpX = -Math.sin(toAng) * spreadOff;
        const perpY =  Math.cos(toAng) * spreadOff * 0.72;
        onEffect?.({
          type: 'arrow_fire',
          enemy,
          x: enemy.x + enemy.faceSign * 26,
          y: enemy.y - 36,
          targetX: hero.x + perpX,
          targetY: hero.y - 42 + perpY,
          speed: move.arrowSpeed || 690,
          dmg: move.arrowDmg || 7,
          postureDmg: move.arrowPostureDmg || 10,
          fiery: false,
          venomDart: Boolean(move.venomDart),
        });
      }
    }

    if (move.smokeBurstAt && !c.smokeBurstFired && p >= move.smokeBurstAt) {
      c.smokeBurstFired = true;
      onEffect?.({ type: 'fern_smoke_burst', x: enemy.x, y: enemy.y, faceSign: enemy.faceSign });
    }

    if (move.venomLobAt && !c.venomLobFired && p >= move.venomLobAt) {
      c.venomLobFired = true;
      onEffect?.({
        type: 'toad_venom_lob',
        enemy,
        x: enemy.x + enemy.faceSign * 26,
        y: enemy.y - 24,
        targetX: hero.x,
        targetY: hero.y,
        radius: 76,
        dmg: move.arrowDmg || 14,
        postureDmg: move.arrowPostureDmg || 18,
      });
    }

    if (move.fireAt && !c.arrowFired && p >= move.fireAt && (enemy.joints.weapon || arch === 'mire_toad')) {
      c.arrowFired = true;
      onEffect?.({
        type: 'arrow_fire',
        enemy,
        x: enemy.x + enemy.faceSign * 22,
        y: enemy.y - 44,
        targetX: hero.x,
        targetY: hero.y - 44,
        speed: move.arrowSpeed || 760,
        dmg: move.arrowDmg || 14,
        postureDmg: move.arrowPostureDmg || 16,
        fiery: Boolean(move.fiery),
        venomDart: Boolean(move.venomDart),
      });
    }

    if (move.hookAt && !c.hookFired && p >= move.hookAt && enemy.joints.weapon) {
      c.hookFired = true;
      const wp = enemy.joints.weapon;
      onEffect?.({
        type: 'hook_fire',
        enemy,
        x: wp.gripPos.x + Math.cos(enemy.facing) * 16,
        y: wp.gripPos.y,
        targetX: hero.x,
        targetY: hero.y - 48,
      });
    }

    if (move.bombAt && !c.bombFired && p >= move.bombAt) {
      c.bombFired = true;
      const count = move.bombCount || 1;
      for (let k = 0; k < count; k++) {
        const spread = count > 1 ? ((k === 0 ? -1 : 1) * 86) : 0;
        const perpX = -Math.sin(enemy.facing || 0) * spread;
        const perpY =  Math.cos(enemy.facing || 0) * spread * 0.72;
        onEffect?.({
          type: 'bomb_fire',
          owner: enemy,
          x: enemy.x + Math.cos(enemy.facing || 0) * 18,
          y: enemy.y - 12,
          targetX: hero.x + perpX,
          targetY: hero.y + perpY,
        });
      }
    }

    if (move.inkSplashAt && !c.inkSplashTriggered && p >= move.inkSplashAt) {
      c.inkSplashTriggered = true;
      const eAng = typeof enemy.facing === 'number' ? enemy.facing : (enemy.faceSign === 1 ? 0 : Math.PI);
      onEffect?.({
        type: 'chiwei_ink_splash',
        enemy,
        x: enemy.x,
        y: enemy.y,
        angle: eAng,
        count: enemy.phase2 ? 5 : 4,
        phase2: Boolean(enemy.phase2),
      });
      if (enemy.reedPetals) {
        for (let k = 0; k < 10; k++) {
          const a = eAng + (Math.random() - 0.5) * 1.9;
          const sp = 75 + Math.random() * 145;
          enemy.reedPetals.push({
            x: enemy.x, y: enemy.y - 42,
            vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.68 - 26,
            rot: Math.random() * Math.PI * 2, vrot: (Math.random() - 0.5) * 9,
            size: 5 + Math.random() * 4.5, crimson: k % 2 === 0,
            life: 0.95 + Math.random() * 0.55, maxLife: 1.5,
          });
        }
        if (enemy.reedPetals.length > 36) enemy.reedPetals.splice(0, enemy.reedPetals.length - 36);
      }
    }
    if (move.inkWaveAt && !c.inkWaveTriggered && p >= move.inkWaveAt) {
      c.inkWaveTriggered = true;
      const eAng = typeof enemy.facing === 'number' ? enemy.facing : (enemy.faceSign === 1 ? 0 : Math.PI);
      onEffect?.({
        type: 'chiwei_ink_wave',
        owner: enemy,
        x: enemy.x + Math.cos(eAng) * 32,
        y: enemy.y - 24 + Math.sin(eAng) * 20,
        groundY: enemy.y,
        angle: eAng,
        speed: enemy.phase2 ? 490 : 420,
        dmg: enemy.phase2 ? 20 : 16,
        postureDmg: 24,
        spread: Boolean(enemy.phase2),
      });
    }
    if (move.waveAt && !c.waveFired && p >= move.waveAt) {
      c.waveFired = true;
      const galeSurge = Boolean(stage && stage.galeState && stage.galeState.active && stage.galeState.phase === 'surge');
      const eAng = typeof enemy.facing === 'number' ? enemy.facing : (enemy.faceSign === 1 ? 0 : Math.PI);
      const windDot = Math.cos(eAng) * -1;
      const downwindBoost = Boolean(galeSurge && windDot > 0.22);
      const upwindPenalty = Boolean(galeSurge && windDot < -0.22);
      const angles = move.waveSpread
        ? (upwindPenalty ? [eAng] : [eAng - 0.22, eAng + 0.22])
        : (downwindBoost ? [eAng - 0.14, eAng + 0.14] : [eAng]);
      const spd = downwindBoost ? 735 : (upwindPenalty ? 445 : 565);
      for (const a of angles) {
        onEffect?.({
          type: 'sword_wave_fire',
          owner: enemy,
          team: 'enemy',
          frost: arch === 'shen',
          x: enemy.x + Math.cos(a) * 44,
          y: enemy.y - 54 + Math.sin(a) * 20,
          groundY: enemy.y,
          angle: a,
          speed: spd,
          dmg: downwindBoost ? 21 : (upwindPenalty ? 13 : 16),
          postureDmg: downwindBoost ? 26 : 18,
          heavy: Boolean(downwindBoost || enemy.phase2),
        });
      }
    }

    if (p >= move.activeStart && p <= move.activeEnd && !c.activeTriggered && !move.isHurt && !move.isEvade && !move.isTaunt) {
      c.activeTriggered = true;
      const eAng = typeof enemy.facing === 'number' ? enemy.facing : (enemy.faceSign === 1 ? 0 : Math.PI);
      onEffect?.({
        type: move.heavy ? 'enemy_whoosh_heavy' : 'enemy_whoosh_light',
        x: enemy.x + Math.cos(eAng) * 66,
        y: enemy.y - 70 + Math.sin(eAng) * 28,
        faceSign: enemy.faceSign,
        angle: eAng,
        archetype: enemy.archetype,
        moveId: move.id,
      });
    }

    const chainOk = move.chainTo && !c.parriedByHero && p >= (move.chainAt || 0.72)
      && (move.chainChance == null || Math.random() < move.chainChance || ai.mode === 'parry_drill');
    if (chainOk) {
      enemy.facing = wantAngle;
      enemy.depthFacing = Math.sin(wantAngle);
      enemy.faceSign = wantFace;
      if (arch === 'liuqinglan' && enemy.m3Stats) {
        enemy.m3Stats.tempoChainCount = (enemy.m3Stats.tempoChainCount || 0) + 1;
      }
      startEnemyMove(enemy, move.chainTo, { onEffect });
    } else if (timerExpired(c.elapsed, move.duration)) {
      const endedMove = c.activeMove;
      c.activeMove = null;
      enemy.activeArc = null;
      enemy.animState = 'stalk';
      const p2Scale = enemy.phase3 ? 0.68 : (enemy.phase2 ? 0.78 : 1.0);
      // 攻防呼吸节奏：重终结/危招/居合后留出清晰喘息反击窗，拉距步后快速衔接压迫，轻探招保持灵动变拍
      const isFinisher = Boolean(
        endedMove && (endedMove.unblockable || endedMove.heavy || endedMove.isPeiIaido || /_(2|3|finisher|slam|whirl|vortex|rush|charge|cleft)$/.test(endedMove.id || '')),
      );
      const isReposition = Boolean(endedMove && (endedMove.isReposition || endedMove.id === 'chiwei_backflip'));
      ai.attackCd = arch === 'archer'
        ? (ai.mode === 'parry_drill' ? 0.72 : (1.15 + Math.random() * 0.55))
        : ai.mode === 'parry_drill'
          ? 0.62
          : enemy.isBoss
            ? (isReposition
                ? (0.16 + Math.random() * 0.14)
                : isFinisher
                  ? (0.62 + Math.random() * 0.30) * p2Scale
                  : (0.32 + Math.random() * 0.22) * p2Scale)
            : (0.38 + Math.random() * 0.34) * p2Scale;
      ai.intent = arch === 'spearman' ? (dist < 130 ? 'retreat' : 'circle')
        : enemy.isBoss
          ? (isReposition ? 'stalk' : (isFinisher ? (Math.random() < 0.62 ? 'circle' : 'retreat') : (Math.random() < 0.74 ? 'circle' : 'stalk')))
          : (Math.random() < 0.48 ? 'circle' : 'retreat');
      ai.intentTimer = enemy.isBoss ? (isFinisher ? (0.52 + Math.random() * 0.32) : (0.32 + Math.random() * 0.24)) : (0.46 + Math.random() * 0.42);
      ai.strafeDir = Math.random() < 0.5 ? 1 : -1;
    }

    const nx = enemy.x + enemy.vx * dt;
    const ny = enemy.y + enemy.vy * dt;
    enemy.x = clamp(nx, bounds.x1, bounds.x2);
    enemy.y = clamp(ny, bounds.y1, bounds.y2);
    if (enemy.x !== nx) enemy.vx = 0;
    if (enemy.y !== ny) enemy.vy = 0;
  } else if (heroDead) {
    // 主角阵亡后停兵收势，不再贴尸追砍或触发震屏
    c.activeMove = null;
    enemy.activeArc = null;
    enemy.glintFlash = null;
    ai.guardTimer = 0;
    enemy.animState = 'stalk';
    enemy.alertState = 'routine';
    enemy.suspicion = 0;
    enemy.vx = lerp(enemy.vx, 0, Math.min(1, dt * 10));
    enemy.vy = lerp(enemy.vy, 0, Math.min(1, dt * 10));
  } else if (enemy.alertState === 'routine') {
    enemy.animState = 'stalk';
    if (enemy.afterlightState) {
      enemy.holdingFlask = false;
      const tgt = enemy.afterlightTarget || { x: 648, y: 586, faceSign: -1 };
      if (enemy.afterlightState === 'approaching') {
        const wps = enemy.afterlightWaypoints && enemy.afterlightWaypoints.length
          ? enemy.afterlightWaypoints
          : [tgt];
        let idx = clamp(enemy.afterlightWpIdx || 0, 0, wps.length - 1);
        let wp = wps[idx];
        while (idx < wps.length - 1 && Math.hypot(wp.x - enemy.x, wp.y - enemy.y) <= 10) {
          idx += 1;
          enemy.afterlightWpIdx = idx;
          wp = wps[idx];
        }
        const tdx = wp.x - enemy.x;
        const tdy = wp.y - enemy.y;
        const td = Math.hypot(tdx, tdy);
        if (idx === wps.length - 1 && td <= 8) {
          enemy.x = tgt.x;
          enemy.y = tgt.y;
          enemy.vx = 0;
          enemy.vy = 0;
          enemy.faceSign = tgt.faceSign;
          enemy.afterlightState = 'settling';
          enemy.afterlightT = 0;
          enemy.weaponGrounded = false;
        } else if (td > 0.01) {
          const spd = 192;
          if (Math.abs(tdx) > 4) enemy.faceSign = tdx >= 0 ? 1 : -1;
          const step = Math.min(td, spd * dt);
          const vxTarget = (tdx / td) * spd;
          const vyTarget = (tdy / td) * spd;
          enemy.vx = lerp(enemy.vx, vxTarget, Math.min(1, dt * 12));
          enemy.vy = lerp(enemy.vy, vyTarget, Math.min(1, dt * 12));
          enemy.x = clamp(enemy.x + (tdx / td) * step, bounds.x1, bounds.x2);
          enemy.y = clamp(enemy.y + (tdy / td) * step, bounds.y1, bounds.y2);
        }
      } else if (enemy.afterlightState === 'settling') {
        enemy.x = tgt.x;
        enemy.y = tgt.y;
        enemy.vx = 0;
        enemy.vy = 0;
        enemy.faceSign = tgt.faceSign;
        enemy.afterlightT = Math.min(1, enemy.afterlightT + dt / 1.0);
        if (enemy.afterlightT >= 0.48) enemy.weaponGrounded = true;
        if (enemy.afterlightT >= 1.0) enemy.afterlightState = 'resting';
      } else {
        enemy.x = tgt.x;
        enemy.y = tgt.y;
        enemy.vx = 0;
        enemy.vy = 0;
        enemy.faceSign = tgt.faceSign;
        enemy.weaponGrounded = true;
      }
    } else if (enemy.standDown) {
      enemy.holdingFlask = false;
      enemy.weaponGrounded = true;
      enemy.vx = lerp(enemy.vx, 0, Math.min(1, dt * 10));
      enemy.vy = lerp(enemy.vy, 0, Math.min(1, dt * 10));
    } else {
      stepEnemyRoutineAI(enemy, dt, bounds, onEffect);
      const nx = enemy.x + enemy.vx * dt;
      const ny = enemy.y + enemy.vy * dt;
      enemy.x = clamp(nx, bounds.x1, bounds.x2);
      enemy.y = clamp(ny, bounds.y1, bounds.y2);
      if (enemy.x !== nx) enemy.vx = 0;
      if (enemy.y !== ny) enemy.vy = 0;
    }
  } else if (enemy.alertState === 'suspicious') {
    enemy.animState = 'stalk';
    const idx = enemy.investigateX - enemy.x;
    const idy = (enemy.investigateY ?? enemy.y) - enemy.y;
    const idist = Math.hypot(idx, idy);
    if (idist > 8) {
      if (Math.abs(idx) > 8) enemy.faceSign = idx >= 0 ? 1 : -1;
      const invAng = Math.atan2(idy, idx);
      let invDiff = invAng - (typeof enemy.facing === 'number' ? enemy.facing : invAng);
      while (invDiff > Math.PI) invDiff -= Math.PI * 2;
      while (invDiff < -Math.PI) invDiff += Math.PI * 2;
      enemy.facing = (typeof enemy.facing === 'number' ? enemy.facing : invAng) + invDiff * Math.min(1, dt * 9);
      enemy.depthFacing = Math.sin(enemy.facing);
    }
    // 起疑时真正迈步走向石子落点/异响源查看（距离小于 38px 停步四处张望）
    if (idist > 38) {
      const spd = prof.patrolSpeed * 0.92;
      enemy.vx = lerp(enemy.vx, (idx / idist) * spd, Math.min(1, dt * 7));
      enemy.vy = lerp(enemy.vy, (idy / idist) * spd * 0.58, Math.min(1, dt * 7));
    } else {
      enemy.vx = lerp(enemy.vx, 0, Math.min(1, dt * 9));
      enemy.vy = lerp(enemy.vy, 0, Math.min(1, dt * 9));
    }
    const nx = enemy.x + enemy.vx * dt;
    const ny = enemy.y + enemy.vy * dt;
    enemy.x = clamp(nx, bounds.x1, bounds.x2);
    enemy.y = clamp(ny, bounds.y1, bounds.y2);
    if (enemy.x !== nx) enemy.vx = 0;
    if (enemy.y !== ny) enemy.vy = 0;
  } else {
    // 若玩家战后主动开火使其转入实战态，仅退出和平演练姿态，绝不改既有 standDown 规则
    if (enemy.afterlightState) {
      enemy.afterlightState = null;
      enemy.afterlightWaypoints = null;
    }
    // 领地拉脱（Leash）：若敌兵离原生领地过远且主角已拉开脱战距离，从容收刀回巢，绝不跨全图死追成无双！
    const distFromHome = Math.hypot(enemy.x - enemy.homeX, enemy.y - enemy.homeY);
    const leashMax = enemy.isBoss ? 1350 : 680;
    if (!c.activeMove && ((distFromHome > leashMax && dist > 320) || (!enemy.isBoss && dist > 780))) {
      enemy.alertState = 'routine';
      enemy.awake = false;
      enemy.suspicion = 0;
      enemy._leashRetreatCd = 2.4;
      enemy.posture = Math.max(0, enemy.posture - 20);
      enemy.routine.act = 'patrol';
      enemy.routine.targetX = enemy.homeX;
      enemy.routine.targetY = enemy.homeY;
      enemy.routine.timer = 3.0;
      enemy.vx = 0;
      enemy.vy = 0;
    }

    enemy.weaponGrounded = false;
    if (enemy.blindTimer > 0) enemy.blindTimer = Math.max(0, enemy.blindTimer - dt);
    enemy.facing = lerpAngleE(enemy.facing ?? wantAngle, wantAngle, Math.min(1, dt * (enemy.blindTimer > 0 ? 3.5 : 11)));
    if (Math.abs(Math.cos(enemy.facing)) > 0.14) enemy.faceSign = Math.cos(enemy.facing) >= 0 ? 1 : -1;
    ai.attackCd = Math.max(0, ai.attackCd - dt);
    if (ai.guardFatigue > 0) ai.guardFatigue = Math.max(0, ai.guardFatigue - dt * 0.55);
    if (ai.moveCooldowns) {
      for (const mk in ai.moveCooldowns) {
        if (ai.moveCooldowns[mk] > 0) ai.moveCooldowns[mk] = Math.max(0, ai.moveCooldowns[mk] - dt);
      }
    }
    if (arch === 'chiwei') {
      enemy.snuffCd = Math.max(0, (enemy.snuffCd ?? 4) - dt);
      enemy.waterRippleCd = Math.max(0, (enemy.waterRippleCd || 0) - dt);
      if (enemy.inShadowStealth) {
        enemy.shadowTimer = Math.max(0, enemy.shadowTimer - dt);
        const inBrightLight = Boolean(stage && stage.props && stage.props.some((pr) =>
          pr.type === 'canal_brazier' && pr.lit && Math.hypot(enemy.x - pr.x, (enemy.y - pr.y) * 1.2) < 155,
        ));
        if (inBrightLight) {
          enemy.inShadowStealth = false;
          enemy.shadowTimer = 0;
          enemy.hitFlash = 0.24;
          enemy.posture = Math.min(enemy.maxPosture, enemy.posture + 32);
          enemy.animState = 'staggered';
          enemy.staggerTimer = Math.max(enemy.staggerTimer || 0, 1.25);
          enemy.combat.activeMove = null;
          enemy.activeArc = null;
          setEnemyMurmur(enemy, '“灯火……！”', 1.8, { allowInCombat: true });
          onEffect?.({ type: 'chiwei_revealed', x: enemy.x, y: enemy.y - 64 });
        } else if (enemy.waterRippleCd <= 0) {
          enemy.waterRippleCd = 0.26;
          onEffect?.({ type: 'water_ripple', x: enemy.x, y: enemy.y, subtle: false, bright: true });
        }
      }
      const targetStealthA = enemy.inShadowStealth ? 0.11 : 1.0;
      enemy.stealthAlpha = lerp(enemy.stealthAlpha ?? 1.0, targetStealthA, Math.min(1, dt * 8));
    } else if (arch === 'dart_stalker') {
      const hiddenInFern = Boolean(
        !c.activeMove && stage && Array.isArray(stage.props)
        && stage.props.some((pr) => pr && pr.type === 'fern_cluster' && Math.hypot(pr.x - enemy.x, (pr.y - enemy.y) * 1.4) <= 95 * (pr.scale || 1)),
      );
      enemy.inFernCover = hiddenInFern;
      const targetA = hiddenInFern ? 0.42 : 1.0;
      enemy.stealthAlpha = lerp(enemy.stealthAlpha ?? 1.0, targetA, Math.min(1, dt * 6));
    } else {
      enemy.stealthAlpha = 1.0;
    }

    if (ai.guardTimer > 0) {
      // 0.30 s must consume 18 ticks. A floating-point tail must not buy an extra block.
      ai.guardTimer = timerExpired(dt, ai.guardTimer) ? 0 : ai.guardTimer - dt;
      enemy.animState = 'guard';
      enemy.vx *= Math.pow(0.02, dt);
      enemy.vy *= Math.pow(0.02, dt);
    } else if (ai.mode === 'passive') {
      enemy.animState = 'stalk';
      enemy.vx *= Math.pow(0.04, dt);
      enemy.vy *= Math.pow(0.04, dt);
    } else {
      ai.intentTimer -= dt;
      const heroAttacking = Boolean(hero.combat.activeMove || hero.combat.charging);

      if (ai.mode === 'duel' && heroAttacking && dist < 150 && hero.combat.activeMove) {
        const effGuardChance = prof.guardChance * Math.max(0.20, 1 - (ai.guardFatigue || 0) * 0.36);
        if (arch === 'raider' && ai.backstepCd <= 0 && Math.random() < 0.08) {
          ai.backstepCd = 2.6;
          startEnemyMove(enemy, 'raider_backstep', { onEffect });
        } else if (!hero.combat.activeMove.heavy && Math.random() < effGuardChance) {
          enemy.animState = 'guard';
          ai.guardTimer = arch === 'raider' ? 0.30 : 0.42;
        }
      }

      if (!c.activeMove && (enemy.stunTimer || 0) <= 0 && ai.guardTimer <= 0 && ai.attackCd <= 0 && allowAttack) {
        if (ai.mode === 'parry_drill') {
          const drillMap = {
            general: ['modao_sweep', 'modao_combo_1', 'modao_pommel_bash', 'modao_unblockable'],
            vineguard: ['vg_curved_slash', 'vg_vine_lunge'],
            dart_stalker: ['ds_dart_shot', 'ds_bamboo_jab'],
            vine_hunter: ['vh_curved_combo', 'vh_vine_whip', 'vh_water_lunge', 'vh_sidestep_cut'],
            moss_brute: ['mb_root_slam', 'mb_moss_sweep'],
            mire_toad: ['mt_tongue_lash', 'mt_leap_crush'],
            steppe_wolf: ['sw_pounce_bite', 'sw_flank_snap'],
            steppe_scout: ['ss_wind_shot', 'ss_dagger_slash'],
            lasso_hunter: ['lh_lasso_cast', 'lh_curved_cut'],
            steppe_mauler: ['sm_maul_slam', 'sm_maul_sweep'],
            chile_windlord: ['cw_gale_cleave', 'cw_wind_crescent', 'cw_whirl_tempest', 'cw_gale_charge'],
            thunder_lord: ['tl_volt_cleave', 'tl_arc_blades', 'tl_thunder_dive', 'tl_storm_rush'],
            liuqinglan: ['lql_fan_flurry', 'lql_jade_sweep', 'lql_wind_blades', 'lql_miasma_vortex'],
            raider: ['raider_slash', 'raider_backhand', 'raider_leap'],
            spearman: ['spear_poke_1', 'spear_sweep', 'spear_charge_unblockable'],
            archer: ['archer_aim_shot', 'archer_fire_shot'],
            hookman: ['hook_cast', 'hook_rip'],
            chiwei: ['chiwei_twin_flurry', 'chiwei_crimson_arc', 'chiwei_ambush_lunge'],
            monolith: ['monolith_slam', 'monolith_ram'],
            shen: ['shen_gale_draw', 'shen_riposte_flash', 'shen_sky_cleave'],
            shieldman: ['shield_bash', 'shield_thrust'],
            bomber: ['bomber_lob', 'archer_close_sweep'],
            yantuo: ['yantuo_heavy_chop', 'yantuo_flame_cleave', 'yantuo_shield_charge'],
            xiewujiu: ['xw_ceremonial_cleave', 'xw_ink_surge_sweep', 'xw_blood_sword_array', 'xw_eclipse_cleft', 'xw_iaido_duel', 'xw_rapid_duel_flurry'],
          };
          const maxDrillDist = (arch === 'archer' || arch === 'bomber') ? 460 : (arch === 'hookman' ? 300 : 210);
          if (dist <= maxDrillDist) {
            const rawSeq = drillMap[arch] || [prof.counterMove];
            const seq = rawSeq.filter((id) => ENEMY_MOVES[id]);
            if (seq.length) {
              const pick = seq[ai.patternIdx % seq.length];
              ai.patternIdx += 1;
              startEnemyMove(enemy, pick, { onEffect });
            }
          } else {
            ai.intent = 'stalk';
          }
        } else if (arch === 'xiewujiu') {
          // N3 终局总考 · 玄墨大都督三境阶梯 AI（接入全局防复读与单招冷却导演）
          if (enemy.phase3) {
            if ((enemy._xieRitualCd || 0) <= 0 && dist > 150 && Math.random() < 0.24) {
              pickBossMove(enemy, [{ id: 'xw_ink_ritual', weight: 1, cd: 8.0 }], { onEffect });
            } else if (dist > 220 && dist <= 520) {
              pickBossMove(enemy, [
                { id: 'xw_iaido_duel', weight: 0.44, cd: 3.8 },
                { id: 'xw_blood_sword_array', weight: 0.34, cd: 4.2 },
                { id: 'xiewujiu_xuanmo_cross', weight: 0.22, cd: 4.0 },
              ], { onEffect });
            } else if (dist <= 220) {
              pickBossMove(enemy, [
                { id: 'xw_rapid_duel_flurry', weight: 0.30, cd: 3.0 },
                { id: 'xw_iaido_duel', weight: 0.26, cd: 4.0 },
                { id: 'xw_eclipse_cleft', weight: 0.24, cd: 3.8 },
                { id: 'xw_blood_sword_array', weight: 0.20, cd: 4.4 },
              ], { onEffect });
            }
          } else if (enemy.phase2) {
            if ((enemy._xieRitualCd || 0) <= 0 && dist > 160 && Math.random() < 0.28) {
              pickBossMove(enemy, [{ id: 'xw_ink_ritual', weight: 1, cd: 8.5 }], { onEffect });
            } else if (dist > 220 && dist <= 500) {
              pickBossMove(enemy, [
                { id: 'xw_blood_sword_array', weight: 0.56, cd: 4.0 },
                { id: 'xw_eclipse_cleft', weight: 0.44, cd: 3.6 },
              ], { onEffect });
            } else if (dist <= 220) {
              pickBossMove(enemy, [
                { id: 'xw_blood_sword_array', weight: 0.30, cd: 4.2 },
                { id: 'xw_eclipse_cleft', weight: 0.30, cd: 3.8 },
                { id: 'xw_ceremonial_cleave', weight: 0.22, cd: 2.6 },
                { id: 'xw_counter_riposte', weight: 0.18, cd: 3.2 },
              ], { onEffect });
            }
          } else {
            if (dist > 220 && dist <= 460) {
              pickBossMove(enemy, [
                { id: 'xw_ink_surge_sweep', weight: 0.60, cd: 3.0 },
                { id: 'xw_ceremonial_cleave', weight: 0.40, cd: 2.6 },
              ], { onEffect });
            } else if (dist <= 220) {
              pickBossMove(enemy, [
                { id: 'xw_ceremonial_cleave', weight: 0.42, cd: 2.4 },
                { id: 'xw_ink_surge_sweep', weight: 0.34, cd: 3.2 },
                { id: 'xw_counter_riposte', weight: 0.24, cd: 3.4 },
              ], { onEffect });
            }
          }
        } else if (arch === 'shieldman') {
          if (dist > 135 && dist < 275 && enemy.shieldIntact) {
            startEnemyMove(enemy, 'shield_bash', { onEffect });
          } else if (dist <= 140) {
            startEnemyMove(enemy, (enemy.shieldIntact && Math.random() < 0.48) ? 'shield_bash' : 'shield_thrust', { onEffect });
          }
        } else if (arch === 'bomber') {
          const rainDampened = Boolean(weatherState && (weatherState.rainIntensity || 0) >= 0.45);
          const fireSuppressed = Boolean(rainDampened || enemy.fireMunitionsSuppressed || (stage && stage.powderFlooded && enemy.faction === 'citadel'));
          if (dist < 138 && ai.backstepCd <= 0) {
            ai.backstepCd = 2.6;
            startEnemyMove(enemy, 'bomber_retreat', { onEffect });
          } else if (fireSuppressed) {
            if (rainDampened && enemy._squadCallCd <= 0) {
              enemy._squadCallCd = 8.5;
              setEnemyMurmur(enemy, '雨太大，火雷引信受潮了！', 2.4);
            }
            if (dist < 120) startEnemyMove(enemy, 'archer_close_sweep', { onEffect });
          } else if (dist >= 125 && dist <= 490) {
            startEnemyMove(enemy, 'bomber_lob', { onEffect });
          }
        } else if (arch === 'yantuo') {
          if (!enemy.phase2 && enemy.shieldIntact) {
            if (dist > 225 && dist <= 470) {
              pickBossMove(enemy, [
                { id: 'yantuo_bastion_brace', weight: 0.46, cd: 4.5 },
                { id: 'yantuo_bomb_barrage', weight: 0.32, cd: 3.8 },
                { id: 'yantuo_shield_charge', weight: 0.22, cd: 4.2 },
              ], { onEffect });
            } else if (dist > 155 && dist <= 225) {
              pickBossMove(enemy, [
                { id: 'yantuo_shield_charge', weight: 0.42, cd: 4.0 },
                { id: 'yantuo_bastion_brace', weight: 0.32, cd: 4.5 },
                { id: 'yantuo_bomb_barrage', weight: 0.26, cd: 3.8 },
              ], { onEffect });
            } else if (dist <= 155) {
              pickBossMove(enemy, [
                { id: 'yantuo_heavy_chop', weight: 0.34, cd: 2.6 },
                { id: 'yantuo_shield_charge', weight: 0.26, cd: 4.2 },
                { id: 'yantuo_bastion_brace', weight: 0.22, cd: 4.6 },
                { id: 'yantuo_bomb_barrage', weight: 0.18, cd: 4.0 },
              ], { onEffect });
            }
          } else {
            if (dist > 215 && dist <= 460) {
              pickBossMove(enemy, [
                { id: 'yantuo_trench_slam', weight: 0.44, cd: 4.2 },
                { id: 'yantuo_bomb_barrage', weight: 0.30, cd: 3.8 },
                { id: 'yantuo_inferno_whirl', weight: 0.26, cd: 4.6 },
              ], { onEffect });
            } else if (dist <= 215) {
              pickBossMove(enemy, [
                { id: 'yantuo_trench_slam', weight: 0.28, cd: 4.2 },
                { id: 'yantuo_quake_ring', weight: 0.26, cd: 4.4 },
                { id: 'yantuo_inferno_whirl', weight: 0.24, cd: 4.6 },
                { id: 'yantuo_flame_cleave', weight: 0.22, cd: 2.8 },
              ], { onEffect });
            }
          }
        } else if (arch === 'monolith') {
          if (enemy.berserkMode || !enemy.steleIntact) {
            if (dist <= 220) {
              startEnemyMove(enemy, Math.random() < 0.68 ? 'monolith_berserk_rush' : 'monolith_berserk_smash', { onEffect });
            }
          } else if (dist > 148 && dist < 290) {
            startEnemyMove(enemy, 'monolith_ram', { onEffect });
          } else if (dist <= 155) {
            startEnemyMove(enemy, Math.random() < 0.56 ? 'monolith_slam' : 'monolith_ram', { onEffect });
          }
        } else if (arch === 'shen') {
          const galeSurge = Boolean(stage && stage.galeState && stage.galeState.active && stage.galeState.phase === 'surge');
          if (dist > 255 && dist <= 480) {
            pickBossMove(enemy, [
              { id: 'shen_blink_sheath', weight: 0.36, cd: 4.0 },
              { id: 'shen_sword_rain', weight: 0.32, cd: 4.6 },
              { id: galeSurge ? 'shen_wind_triad' : 'shen_gale_draw', weight: 0.32, cd: 3.4 },
            ], { onEffect });
          } else if (dist > 155 && dist <= 255) {
            const poolMid = [
              { id: 'shen_blink_sheath', weight: 0.30, cd: 4.0 },
              { id: 'shen_wind_triad', weight: 0.28, cd: 3.4 },
              { id: 'shen_sword_rain', weight: 0.22, cd: 4.8 },
              { id: 'shen_gale_draw', weight: 0.20, cd: 3.0 },
            ];
            if (enemy.phase2) poolMid.push({ id: 'shen_domain_flurry_1', weight: 0.30, cd: 4.2 });
            pickBossMove(enemy, poolMid, { onEffect });
          } else if (dist <= 155) {
            const poolClose = [
              { id: 'shen_counter_stance', weight: 0.22, cd: 4.4 },
              { id: 'shen_swift_1', weight: 0.28, cd: 2.6 },
              { id: 'shen_blink_sheath', weight: 0.22, cd: 4.0 },
              { id: 'shen_sky_cleave', weight: 0.20, cd: 4.2 },
            ];
            if (enemy.phase2) poolClose.push({ id: 'shen_domain_flurry_1', weight: 0.28, cd: 4.4 });
            pickBossMove(enemy, poolClose, { onEffect });
          }
        } else if (arch === 'hookman') {
          if (enemy.blindTimer > 0 || !enemy.lanternIntact) {
            if (dist <= 135) {
              startEnemyMove(enemy, 'hook_blind_flail', { onEffect });
            }
          } else if (dist >= 152 && dist <= 395 && !sightBlocked) {
            startEnemyMove(enemy, 'hook_cast', { onEffect });
          } else if (dist <= 132) {
            startEnemyMove(enemy, 'hook_rip', { onEffect });
          }
        } else if (arch === 'chiwei') {
          if (enemy.inShadowStealth) {
            if (enemy.shadowTimer <= 0 || dist <= 165) {
              enemy.inShadowStealth = false;
              enemy.facing = wantAngle;
              enemy.faceSign = wantFace;
              startEnemyMove(enemy, 'chiwei_ambush_lunge', { onEffect });
            }
          } else {
            const litBrazier = stage && stage.props
              ? stage.props.find((pr) => pr.type === 'canal_brazier' && pr.lit && Math.hypot(pr.x - enemy.x, pr.y - enemy.y) < 460)
              : null;
            if (enemy.snuffCd <= 0 && litBrazier) {
              litBrazier.lit = false;
              enemy.snuffCd = enemy.phase2 ? 5.8 : 8.2;
              enemy.inShadowStealth = true;
              enemy.shadowTimer = enemy.phase2 ? 2.2 : 2.8;
              enemy.facing = Math.atan2(litBrazier.y - enemy.y, litBrazier.x - enemy.x);
              onEffect?.({ type: 'brazier_snuff', x: litBrazier.x, y: litBrazier.y - 24 });
              startEnemyMove(enemy, 'chiwei_snuff_dash', { onEffect });
            } else if (dist > 175 && dist < 365) {
              pickBossMove(enemy, [
                { id: 'chiwei_ink_wave', weight: 0.42, cd: 3.4 },
                { id: 'chiwei_ambush_lunge', weight: 0.34, cd: 3.2 },
                { id: 'chiwei_phantom_cross', weight: 0.24, cd: 4.0 },
              ], { onEffect });
            } else if (dist <= 175) {
              pickBossMove(enemy, [
                { id: 'chiwei_phantom_cross', weight: enemy.phase2 ? 0.28 : 0.22, cd: 4.0 },
                { id: 'chiwei_crimson_arc', weight: 0.28, cd: 3.0 },
                { id: 'chiwei_twin_flurry', weight: 0.26, cd: 2.8 },
                { id: 'chiwei_ink_wave', weight: 0.18, cd: 3.6 },
                { id: 'chiwei_backflip', weight: 0.16, cd: 3.8 },
              ], { onEffect });
            }
          }
        } else if (arch === 'archer') {
          if (dist < 142 && ai.backstepCd <= 0) {
            ai.backstepCd = 2.6;
            startEnemyMove(enemy, 'archer_backstep', { onEffect });
          } else if (dist < 108) {
            startEnemyMove(enemy, 'archer_close_sweep', { onEffect });
          } else if (dist >= 135 && dist <= 560) {
            const rainDampened = Boolean(weatherState && (weatherState.rainIntensity || 0) >= 0.42);
            const fireSuppressed = Boolean(rainDampened || enemy.fireMunitionsSuppressed || (stage && stage.powderFlooded && enemy.faction === 'citadel'));
            const shot = (!fireSuppressed && Math.random() < 0.34) ? 'archer_fire_shot' : 'archer_aim_shot';
            startEnemyMove(enemy, shot, { onEffect });
          }
        } else if (arch === 'dart_stalker') {
          if (dist < 135 && ai.backstepCd <= 0) {
            ai.backstepCd = 2.5;
            startEnemyMove(enemy, 'ds_fern_retreat', { onEffect });
          } else if (dist < 105) {
            startEnemyMove(enemy, 'ds_bamboo_jab', { onEffect });
          } else if (dist >= 120 && dist <= 520) {
            startEnemyMove(enemy, 'ds_dart_shot', { onEffect });
          }
        } else if (arch === 'vine_hunter' || arch === 'vineguard') {
          if (dist > 152 && dist < 238 && Math.random() < 0.54) {
            startEnemyMove(enemy, 'vh_vine_whip', { onEffect });
          } else if (dist > 152 && dist < 335) {
            startEnemyMove(enemy, 'vh_water_lunge', { onEffect });
          } else if (dist <= 152) {
            const rV = Math.random();
            startEnemyMove(enemy, rV < 0.48 ? 'vh_curved_combo' : rV < 0.78 ? 'vh_sidestep_cut' : 'vh_vine_whip', { onEffect });
          }
        } else if (arch === 'moss_brute') {
          if (dist > 165 && dist < 340) {
            startEnemyMove(enemy, 'mb_charge_crush', { onEffect });
          } else if (dist <= 165) {
            const rM = Math.random();
            startEnemyMove(enemy, rM < 0.48 ? 'mb_root_slam' : rM < 0.82 ? 'mb_moss_sweep' : 'mb_charge_crush', { onEffect });
          }
        } else if (arch === 'mire_toad') {
          if (dist > 220 && dist <= 460) {
            startEnemyMove(enemy, 'mt_venom_spit', { onEffect });
          } else if (dist > 135 && dist <= 290) {
            startEnemyMove(enemy, Math.random() < 0.58 ? 'mt_leap_crush' : 'mt_tongue_lash', { onEffect });
          } else if (dist <= 135) {
            startEnemyMove(enemy, Math.random() < 0.64 ? 'mt_tongue_lash' : 'mt_leap_crush', { onEffect });
          }
        } else if (arch === 'steppe_wolf') {
          if (dist > 115 && dist <= 290) {
            startEnemyMove(enemy, 'sw_pounce_bite', { onEffect });
          } else if (dist <= 115) {
            startEnemyMove(enemy, Math.random() < 0.62 ? 'sw_flank_snap' : 'sw_pounce_bite', { onEffect });
          }
        } else if (arch === 'steppe_scout') {
          if (dist < 130 && ai.backstepCd <= 0) {
            ai.backstepCd = 2.4;
            startEnemyMove(enemy, 'ss_step_retreat', { onEffect });
          } else if (dist < 105) {
            startEnemyMove(enemy, 'ss_dagger_slash', { onEffect });
          } else if (dist >= 120 && dist <= 560) {
            startEnemyMove(enemy, 'ss_wind_shot', { onEffect });
          }
        } else if (arch === 'lasso_hunter') {
          if (dist >= 135 && dist <= 370 && Math.random() < 0.64) {
            startEnemyMove(enemy, 'lh_lasso_cast', { onEffect });
          } else if (dist <= 150) {
            startEnemyMove(enemy, 'lh_curved_cut', { onEffect });
          }
        } else if (arch === 'steppe_mauler') {
          if (dist > 160 && dist <= 345) {
            startEnemyMove(enemy, 'sm_charge_ram', { onEffect });
          } else if (dist <= 160) {
            const rSm = Math.random();
            startEnemyMove(enemy, rSm < 0.50 ? 'sm_maul_slam' : rSm < 0.84 ? 'sm_maul_sweep' : 'sm_charge_ram', { onEffect });
          }
        } else if (arch === 'thunder_halberdier') {
          if (dist > 140 && dist <= 310) {
            startEnemyMove(enemy, 'th_halberd_thrust', { onEffect });
          } else if (dist <= 140) {
            startEnemyMove(enemy, Math.random() < 0.56 ? 'th_arc_sweep' : 'th_halberd_thrust', { onEffect });
          }
        } else if (arch === 'magnet_bruiser') {
          if (dist <= 175) {
            startEnemyMove(enemy, Math.random() < 0.58 ? 'mb_magnet_slam' : 'mb_iron_swing', { onEffect });
          }
        } else if (arch === 'thunder_lord') {
          if (enemy.phase2 && (enemy._skyRitualCd || 0) <= 0 && enemy.hp > 1 && enemy.hp <= enemy.maxHp * 0.55) {
            pickBossMove(enemy, [{ id: 'tl_sky_ritual', weight: 1, cd: 8.5 }], { onEffect });
          } else if (dist > 180 && dist <= 470) {
            const poolFar = [
              { id: 'tl_arc_blades', weight: 0.42, cd: 3.6 },
              { id: 'tl_thunder_dive', weight: 0.28, cd: 4.0 },
            ];
            if (enemy.phase2) poolFar.push({ id: 'tl_storm_rush', weight: 0.38, cd: 4.6 });
            pickBossMove(enemy, poolFar, { onEffect });
          } else if (dist <= 180) {
            const poolClose = [
              { id: 'tl_volt_cleave', weight: 0.34, cd: 2.6 },
              { id: 'tl_thunder_dive', weight: 0.24, cd: 4.0 },
              { id: 'tl_arc_blades', weight: 0.22, cd: 3.8 },
            ];
            if (enemy.phase2) poolClose.push({ id: 'tl_storm_rush', weight: 0.30, cd: 4.6 });
            pickBossMove(enemy, poolClose, { onEffect });
          }
        } else if (arch === 'chile_windlord') {
          if (enemy.phase2 && !enemy._wolfSummoned && (enemy._wolfHornCd || 0) <= 0 && enemy.hp > 1 && enemy.hp <= enemy.maxHp * 0.48) {
            pickBossMove(enemy, [{ id: 'cw_wolf_horn_call', weight: 1, cd: 9.0 }], { onEffect });
          } else if (dist > 180 && dist <= 460) {
            const poolFar = [
              { id: 'cw_wind_crescent', weight: 0.40, cd: 3.6 },
              { id: 'cw_step_lunge', weight: 0.28, cd: 3.4 },
            ];
            if (enemy.phase2) poolFar.push({ id: 'cw_gale_charge', weight: 0.38, cd: 4.6 });
            pickBossMove(enemy, poolFar, { onEffect });
          } else if (dist <= 180) {
            const poolClose = [
              { id: 'cw_gale_cleave', weight: 0.32, cd: 2.6 },
              { id: 'cw_wind_crescent', weight: 0.24, cd: 3.8 },
              { id: 'cw_step_lunge', weight: 0.20, cd: 3.4 },
            ];
            if (enemy.phase2) {
              poolClose.push({ id: 'cw_whirl_tempest', weight: 0.28, cd: 4.6 });
              poolClose.push({ id: 'cw_gale_charge', weight: 0.24, cd: 4.8 });
            }
            pickBossMove(enemy, poolClose, { onEffect });
          }
        } else if (arch === 'liuqinglan') {
          const shieldBias = enemy.miasmaShieldActive ? 0.14 : 0;
          if (dist > 180 && dist < 440) {
            const poolFar = [
              { id: 'lql_wind_blades', weight: 0.38 + shieldBias, cd: 3.4 },
              { id: 'lql_venom_dive', weight: 0.34, cd: 3.6 },
            ];
            if (enemy.phase2) poolFar.push({ id: 'lql_vine_eruption', weight: 0.34, cd: 4.4 });
            pickBossMove(enemy, poolFar, { onEffect });
          } else if (dist <= 180) {
            const poolClose = [
              { id: 'lql_fan_flurry', weight: 0.32, cd: 2.8 },
              { id: 'lql_jade_sweep', weight: 0.26, cd: 2.8 },
              { id: 'lql_wind_blades', weight: 0.22 + shieldBias, cd: 3.6 },
            ];
            if (enemy.phase2) {
              poolClose.push({ id: 'lql_miasma_vortex', weight: 0.26, cd: 4.8 });
              poolClose.push({ id: 'lql_vine_eruption', weight: 0.22, cd: 4.6 });
            }
            pickBossMove(enemy, poolClose, { onEffect });
          }
        } else if (arch === 'raider') {
          if (dist > 148 && dist < 305) {
            startEnemyMove(enemy, 'raider_leap', { onEffect });
          } else if (dist <= 148) {
            const r = Math.random();
            startEnemyMove(enemy, r < 0.62 ? 'raider_slash' : r < 0.86 ? 'raider_backhand' : 'raider_leap', { onEffect });
          }
        } else if (arch === 'spearman') {
          if (dist > 195 && dist < 340 && Math.random() < 0.65) {
            startEnemyMove(enemy, 'spear_charge_unblockable', { onEffect });
          } else if (dist < 116) {
            startEnemyMove(enemy, Math.random() < 0.65 ? 'spear_sweep' : 'spear_poke_1', { onEffect });
          } else if (dist <= 198) {
            const r = Math.random();
            startEnemyMove(enemy, r < 0.56 ? 'spear_poke_1' : r < 0.80 ? 'spear_sweep' : 'spear_charge_unblockable', { onEffect });
          }
        } else {
          // 镇抚司悍将 · 裴骁（general）三组变拍节奏编排 + 严格防复读与单招冷却（绝不连续复读柄击/居合！）
          const iaidoMove = enemy.phase2 ? 'modao_iaido_chain_1' : 'modao_iaido_flash';
          if (hero.combat.charging && dist < 310 && dist > 110) {
            pickBossMove(enemy, [
              { id: iaidoMove, weight: 0.56, cd: 4.6 },
              { id: 'modao_rush', weight: 0.44, cd: 3.6 },
            ], { onEffect });
          } else if (dist > 205 && dist < 380 && Math.random() < 0.78) {
            pickBossMove(enemy, [
              { id: iaidoMove, weight: 0.46, cd: 4.8 },
              { id: 'modao_rush', weight: 0.40, cd: 3.8 },
              { id: 'modao_unblockable', weight: 0.14, cd: 5.2 },
            ], { onEffect });
          } else if (dist <= 112) {
            const closePool = [
              { id: 'modao_pommel_bash', weight: 0.24, cd: 3.6 },
              { id: 'modao_backstep_drag', weight: 0.26, cd: 4.0 },
              { id: 'modao_delay_feint', weight: 0.22, cd: 3.0 },
              { id: 'modao_sweep', weight: 0.16, cd: 2.6 },
              { id: 'modao_combo_1', weight: 0.16, cd: 3.2 },
            ];
            if (enemy.phase2) {
              closePool.push({ id: 'modao_whirl_cleave', weight: 0.20, cd: 4.8 });
              closePool.push({ id: 'modao_triple_1', weight: 0.18, cd: 4.4 });
            }
            pickBossMove(enemy, closePool, { onEffect });
          } else if (dist <= 205) {
            const midPool = [
              { id: 'modao_delay_feint', weight: 0.24, cd: 3.0 },
              { id: 'modao_combo_1', weight: 0.22, cd: 3.2 },
              { id: 'modao_sweep', weight: 0.18, cd: 2.6 },
              { id: iaidoMove, weight: 0.18, cd: 4.8 },
              { id: 'modao_unblockable', weight: 0.16, cd: 5.2 },
              { id: 'modao_backstep_drag', weight: 0.12, cd: 4.2 },
            ];
            if (enemy.phase2) {
              midPool.push({ id: 'modao_triple_1', weight: 0.22, cd: 4.6 });
              midPool.push({ id: 'modao_whirl_cleave', weight: 0.18, cd: 5.0 });
            }
            pickBossMove(enemy, midPool, { onEffect });
          }
        }
      }

      if (!c.activeMove && ai.guardTimer <= 0) {
        if (ai.intentTimer <= 0) {
          ai.intentTimer = 0.45 + Math.random() * 0.55;
          ai.strafeDir = Math.random() < 0.5 ? 1 : -1;
          if (dist > prof.preferredDist + 32) ai.intent = 'stalk';
          else if (dist < prof.retreatDist) ai.intent = 'retreat';
          else ai.intent = Math.random() < 0.56 ? 'circle' : 'stalk';
        }
        let targetVx = 0, targetVy = 0;
        const dLen = Math.hypot(dx, dy) || 1;
        const ux = dx / dLen, uy = dy / dLen;
        const tx = -uy * ai.strafeDir, ty = ux * ai.strafeDir;

        // 1) 高台远程固守（弓手/火雷手身处高台且主角仍在低地时，稳守高台压制射击，绝不傻走下台！）
        const holdHighGround = Boolean(
          (arch === 'archer' || arch === 'bomber')
          && getActorTerrainZ(enemy) >= 0.85 && getActorTerrainZ(hero) < 0.5
          && dist < 560,
        );
        // 2) P1 盾弓协同：盾卫/负碑力士主动前插结盾护卫后排弓手与火雷手，到位后自动举盾封线！
        let escortTarget = null;
        if ((arch === 'shieldman' || arch === 'monolith') && (enemy.shieldIntact || enemy.steleIntact) && Array.isArray(allies)) {
          let bestAlDist = 420;
          for (const al of allies) {
            if (!al || al === enemy || al.animState === 'dead') continue;
            if (al.archetype !== 'archer' && al.archetype !== 'bomber') continue;
            const dAl = Math.hypot(al.x - enemy.x, al.y - enemy.y);
            const dHeroAl = Math.hypot(hero.x - al.x, hero.y - al.y);
            if (dAl < bestAlDist && dHeroAl < 490) {
              bestAlDist = dAl;
              const ahx = hero.x - al.x, ahy = hero.y - al.y;
              const ahd = Math.hypot(ahx, ahy) || 1;
              escortTarget = {
                ally: al,
                x: al.x + (ahx / ahd) * Math.min(115, ahd * 0.46),
                y: al.y + (ahy / ahd) * Math.min(96, ahd * 0.46),
              };
            }
          }
        }
        // 2.5) P1 双向协同：弓手/火雷手主动绕至完好盾卫身后借盾掩护 + 侧移露角开火！
        let shieldCoverPos = null;
        if (!holdHighGround && (arch === 'archer' || arch === 'bomber') && dist < 310 && Array.isArray(allies)) {
          let bestShieldDist = 360;
          for (const al of allies) {
            if (!al || al === enemy || al.animState === 'dead' || al.alertState !== 'combat') continue;
            if ((al.archetype !== 'shieldman' && al.archetype !== 'monolith') || (!al.shieldIntact && !al.steleIntact)) continue;
            const dSh = Math.hypot(al.x - enemy.x, al.y - enemy.y);
            if (dSh < bestShieldDist) {
              bestShieldDist = dSh;
              const shx = al.x - hero.x, shy = al.y - hero.y;
              const shd = Math.hypot(shx, shy) || 1;
              const px = -shy / shd, py = shx / shd;
              const peekSide = (ai.flankSign || 1) * 38;
              shieldCoverPos = {
                x: al.x + (shx / shd) * 104 + px * peekSide,
                y: al.y + (shy / shd) * 84 + py * peekSide,
              };
            }
          }
        }
        // 3) 近战双人包抄（若已有同伴在正面压制主角，本兵自动沿大弧侧翼绕后包抄！）
        let shouldFlank = false;
        if ((arch === 'raider' || arch === 'spearman' || arch === 'hookman') && Array.isArray(allies)) {
          for (const al of allies) {
            if (!al || al === enemy || al.animState === 'dead' || al.alertState !== 'combat') continue;
            if (al.archetype === 'archer' || al.archetype === 'bomber') continue;
            if (Math.hypot(al.x - hero.x, al.y - hero.y) < dist - 14 && Math.hypot(al.x - enemy.x, al.y - enemy.y) < 280) {
              shouldFlank = true;
              break;
            }
          }
        }

        if (holdHighGround) {
          targetVx = 0;
          targetVy = 0;
        } else if (escortTarget) {
          const ex = escortTarget.x - enemy.x, ey = escortTarget.y - enemy.y;
          const ed = Math.hypot(ex, ey) || 1;
          if (ed > 24) {
            const spd = prof.maxSpeed * 0.98;
            targetVx = (ex / ed) * spd;
            targetVy = (ey / ed) * spd * 0.82;
          } else if (dist > 115 && dist < 260 && arch === 'shieldman' && enemy.shieldIntact) {
            // 盾卫卡位到位后自动举盾封线护弓，逼迫玩家破盾、绕侧或以暗器破阵！
            enemy.animState = 'guard';
            ai.guardTimer = Math.max(ai.guardTimer, 0.42);
            if (enemy._squadCallCd <= 0) {
              enemy._squadCallCd = 9.5;
              enemy.murmur = { text: '结盾护弓！莫放近身！', life: 2.1, maxLife: 2.1, allowInCombat: true };
            }
          }
        } else if (shieldCoverPos) {
          const cx = shieldCoverPos.x - enemy.x, cy = shieldCoverPos.y - enemy.y;
          const cd = Math.hypot(cx, cy) || 1;
          if (cd > 26) {
            const spd = prof.maxSpeed * 0.88;
            targetVx = (cx / cd) * spd;
            targetVy = (cy / cd) * spd * 0.82;
            if (enemy._squadCallCd <= 0) {
              enemy._squadCallCd = 10.5;
              enemy.murmur = {
                text: arch === 'bomber' ? '盾卫顶住！吃我火雷！' : '盾阵护前，放箭压制！',
                life: 2.1, maxLife: 2.1, allowInCombat: true,
              };
            }
          }
        } else if (arch === 'chiwei' && enemy.inShadowStealth) {
          const radial = dist > 185 ? 110 : dist < 130 ? -90 : 0;
          const tang = 235;
          targetVx = ux * radial + tx * tang;
          targetVy = (uy * radial + ty * tang) * 0.82;
        } else if (shouldFlank && dist < 275 && !isPrimaryMelee) {
          // 侧翼包抄：同伴正面压制时，辅攻兵沿外弧绕侧游走伺机而非死站外圈
          const fDir = ai.flankSign || 1;
          const fx = -uy * fDir, fy = ux * fDir;
          const radial = dist > 235 ? 105 : dist < 175 ? -70 : 12;
          const tang = prof.maxSpeed * 0.68;
          targetVx = ux * radial + fx * tang;
          targetVy = (uy * radial + fy * tang) * 0.82;
        } else if (!isPrimaryMelee && !enemy.isBoss && arch !== 'archer' && arch !== 'bomber') {
          // 非主攻近战兵保持在 210..270px 外圈谨慎游弋伺机（彻底消除多名小兵挤成一团乱砍的无双感！）
          const fDir = ai.flankSign || 1;
          const fx = -uy * fDir, fy = ux * fDir;
          const radial = dist > 270 ? 115 : dist < 205 ? -95 : 0;
          const tang = prof.maxSpeed * 0.52;
          targetVx = ux * radial + fx * tang;
          targetVy = (uy * radial + fy * tang) * 0.80;
        } else if (ai.intent === 'stalk' || dist > prof.preferredDist + 48) {
          const berserkBoost = (arch === 'monolith' && enemy.berserkMode) ? 1.52 : 1.0;
          const spd = (dist > 250 ? prof.maxSpeed : prof.maxSpeed * 0.78) * berserkBoost;
          targetVx = ux * spd;
          targetVy = uy * spd * 0.78;
        } else if (ai.intent === 'retreat') {
          const spd = prof.maxSpeed * 0.62;
          targetVx = -ux * spd + tx * 34;
          targetVy = (-uy * spd + ty * 34) * 0.80;
        } else {
          const radial = dist > prof.preferredDist ? 62 : dist < prof.retreatDist + 14 ? -54 : 0;
          const tang = arch === 'raider' ? 92 : 66;
          targetVx = ux * radial + tx * tang;
          targetVy = (uy * radial + ty * tang) * 0.80;
        }
        enemy.animState = 'stalk';
        enemy.vx = lerp(enemy.vx, targetVx * oilSpeedScale, Math.min(1, dt * 10));
        enemy.vy = lerp(enemy.vy, targetVy * oilSpeedScale, Math.min(1, dt * 10));
      }
    }

    const nx = enemy.x + enemy.vx * dt;
    const ny = enemy.y + enemy.vy * dt;
    enemy.x = clamp(nx, bounds.x1, bounds.x2);
    enemy.y = clamp(ny, bounds.y1, bounds.y2);
    if (enemy.x !== nx) enemy.vx = 0;
    if (enemy.y !== ny) enemy.vy = 0;
  }

  // --- 2. 计算平滑过渡骨骼姿态与 3/4 全向 2D 朝向 ---
  const sc = enemy.scale;
  const actualSpeed = dt > 0.0001 ? Math.hypot(enemy.x - prevX, enemy.y - prevY) / dt : 0;
  if (enemy.animState !== 'dead' && !c.activeMove) {
    if (enemy.alertState === 'routine') {
      if (actualSpeed > 14) {
        const moveAng = Math.atan2(enemy.y - prevY, enemy.x - prevX);
        enemy.facing = lerpAngleE(enemy.facing ?? moveAng, moveAng, Math.min(1, dt * 10));
      } else {
        const restAng = enemy.faceSign === 1 ? 0.14 : (Math.PI - 0.14);
        enemy.facing = lerpAngleE(enemy.facing ?? restAng, restAng, Math.min(1, dt * 6));
      }
    } else if (enemy.alertState === 'suspicious') {
      const sAng = Math.atan2((enemy.investigateY ?? enemy.y) - enemy.y, (enemy.investigateX ?? enemy.x) - enemy.x);
      enemy.facing = lerpAngleE(enemy.facing ?? sAng, sAng, Math.min(1, dt * 9));
    }
    if (Math.abs(Math.cos(enemy.facing)) > 0.16) {
      enemy.faceSign = Math.cos(enemy.facing) >= 0 ? 1 : -1;
    }
  }
  const f = enemy.faceSign;
  const targetEnemyDepth = Math.sin(enemy.facing ?? 0.14);
  enemy.depthFacing = lerp(enemy.depthFacing ?? 0.14, targetEnemyDepth, Math.min(1, dt * 10));
  const moveDirSign = (enemy.vx * f) < -18 ? -1 : 1;
  const refSpeed = enemy.alertState === 'routine' ? Math.max(28, prof.patrolSpeed * 0.72) : Math.max(32, prof.maxSpeed * 0.48);
  const targetMoveBlend = (!c.activeMove && enemy.animState === 'stalk')
    ? clamp((actualSpeed - 3.5) / refSpeed, 0, 1)
    : 0;
  enemy.moveBlend = lerp(enemy.moveBlend, targetMoveBlend, Math.min(1, dt * 12));

  const gaitBaseRate = enemy.alertState === 'routine' ? prof.gaitRate * 0.68 : prof.gaitRate;
  enemy.animTime += dt * (enemy.moveBlend > 0.15 ? gaitBaseRate : 2.0);
  if (enemy.moveBlend > 0.04) {
    const cycleRate = (gaitBaseRate / (Math.PI * 2)) * (0.48 + 0.52 * enemy.moveBlend);
    enemy.gaitPhase = (enemy.gaitPhase + dt * cycleRate * moveDirSign + 10) % 1;
  }

  let targetPose = null;
  let blendSpeed = 12;
  if (c.activeMove) {
    const prog = c.elapsed / c.activeMove.duration;
    targetPose = sampleCombatPose(c.activeMove, prog);
    targetPose.bootPitchNear = targetPose.liftNear > 4 ? 0.34 : 0;
    targetPose.bootPitchFar  = targetPose.liftFar > 4 ? 0.34 : 0;
    blendSpeed = (prog >= c.activeMove.activeStart && prog <= c.activeMove.activeEnd + 0.06) ? 38 : 22;
  } else if (enemy.animState === 'staggered' || enemy.animState === 'mercy_kneel' || enemy.animState === 'dead') {
    targetPose = sampleEnemyStaggerPose(enemy.animTime, arch);
    targetPose.bootPitchNear = 0;
    targetPose.bootPitchFar = 0;
    blendSpeed = 14;
  } else if (enemy.animState === 'guard') {
    targetPose = sampleEnemyGuardPose(arch);
    targetPose.bootPitchNear = 0;
    targetPose.bootPitchFar = 0;
    blendSpeed = 24;
  } else if (enemy.alertState === 'routine' && (enemy.afterlightState || enemy.standDown)) {
    targetPose = computeAfterlightOrStandDownPose(enemy, enemy.animTime, enemy.gaitPhase, enemy.moveBlend);
    blendSpeed = enemy.afterlightState === 'settling' ? 14 : 10;
  } else {
    targetPose = computeIdleOrStalkTargetPose(enemy, enemy.animTime, enemy.gaitPhase, enemy.moveBlend, moveDirSign, hero, dist);
    blendSpeed = enemy.alertState === 'routine' ? 8.5 : 13;
  }

  if (!enemy.poseState) {
    enemy.poseState = {
      lean: targetPose.lean,
      crouch: targetPose.crouch,
      twist: targetPose.twist,
      jumpY: targetPose.jumpY || 0,
      strideNear: targetPose.strideNear,
      strideFar: targetPose.strideFar,
      liftNear: targetPose.liftNear,
      liftFar: targetPose.liftFar,
      bootPitchNear: targetPose.bootPitchNear || 0,
      bootPitchFar: targetPose.bootPitchFar || 0,
      handNearX: targetPose.handNear.x,
      handNearY: targetPose.handNear.y,
      handFarX: targetPose.handFar.x,
      handFarY: targetPose.handFar.y,
      bladeAngle: targetPose.bladeAngle,
      twoHanded: Boolean(targetPose.twoHanded),
      gripSpread: targetPose.gripSpread ?? (arch === 'spearman' ? 34 : 18),
      bowPull: targetPose.bowPull || 0,
    };
  } else {
    const k = Math.min(1, dt * blendSpeed);
    const ps = enemy.poseState;
    ps.lean = lerp(ps.lean, targetPose.lean, k);
    ps.crouch = lerp(ps.crouch, targetPose.crouch, k);
    ps.twist = lerp(ps.twist, targetPose.twist, k);
    ps.jumpY = lerp(ps.jumpY, targetPose.jumpY || 0, k);
    ps.strideNear = lerp(ps.strideNear, targetPose.strideNear, k);
    ps.strideFar  = lerp(ps.strideFar,  targetPose.strideFar,  k);
    ps.liftNear   = lerp(ps.liftNear,   targetPose.liftNear,   k);
    ps.liftFar    = lerp(ps.liftFar,    targetPose.liftFar,    k);
    ps.bootPitchNear = lerp(ps.bootPitchNear, targetPose.bootPitchNear || 0, k);
    ps.bootPitchFar  = lerp(ps.bootPitchFar,  targetPose.bootPitchFar  || 0, k);
    ps.handNearX = lerp(ps.handNearX, targetPose.handNear.x, k);
    ps.handNearY = lerp(ps.handNearY, targetPose.handNear.y, k);
    ps.handFarX  = lerp(ps.handFarX,  targetPose.handFar.x,  k);
    ps.handFarY  = lerp(ps.handFarY,  targetPose.handFar.y,  k);
    ps.bladeAngle = lerpAngleE(ps.bladeAngle, targetPose.bladeAngle, k);
    ps.twoHanded  = Boolean(targetPose.twoHanded);
    ps.gripSpread = lerp(ps.gripSpread, targetPose.gripSpread ?? (arch === 'spearman' ? 34 : 18), k);
    ps.bowPull    = lerp(ps.bowPull || 0, targetPose.bowPull || 0, Math.min(1, dt * 18));
  }

  const ps = enemy.poseState;
  enemy.leanAngle = ps.lean;
  enemy.crouchBlend = ps.crouch;
  enemy.torsoTwist = ps.twist;

  const gx = enemy.x;
  const gy = enemy.y;
  const jumpOff = ps.jumpY * sc;

  const eDamp = (c.activeMove || enemy.afterlightState) ? 0.25 : 1.0;
  const eBackBlend  = clamp((-(enemy.depthFacing || 0) - 0.22) / 0.52, 0, 1) * eDamp;
  const eFrontBlend = clamp(((enemy.depthFacing || 0) - 0.28) / 0.52, 0, 1) * eDamp;
  const eVertBlend  = Math.max(eBackBlend, eFrontBlend);
  const eSideScale  = 1 - eVertBlend * 0.80;

  // Phase E1-R4.3c 底层骨骼比例重塑：彻底废除雨林兵种共用 65px 细长武士腿！
  if (enemy.toadFlipTimer > 0) enemy.toadFlipTimer = Math.max(0, enemy.toadFlipTimer - dt);
  const isDormantBrute = arch === 'moss_brute' && enemy.alertState === 'routine';
  const isHeavyBrute   = arch === 'moss_brute' || arch === 'steppe_mauler';
  const isSquatStalker = arch === 'dart_stalker';
  const isHunter       = arch === 'vine_hunter';

  const basePelvisH = isHeavyBrute ? 44 : (isSquatStalker ? 38 : (isHunter ? 53 : 65));
  const thighLen    = isHeavyBrute ? 23.5 : (isSquatStalker ? 22 : (isHunter ? 28.5 : 32.5));
  const shinLen     = isHeavyBrute ? 22.5 : (isSquatStalker ? 21 : (isHunter ? 27.5 : 31.5));
  const armBoneLen  = isHeavyBrute ? 30.2 : (isSquatStalker ? 22.5 : 24.5);

  const archCrouchBias = isSquatStalker ? 10 : (isDormantBrute ? 10 : (isHunter ? 4 : 0));
  const archLeanBias   = isSquatStalker ? 0.16 : (isHeavyBrute ? 0.18 : (isHunter ? 0.10 : 0));
  const rawCrouch = ps.crouch + archCrouchBias;
  // 潜蕨吹箭手与沉眠菌甲重卫绕开武士直立折半，真正实现贴地深蹲与沉蹲石像剪影！
  const effCrouch = (isSquatStalker || isDormantBrute)
    ? clamp(rawCrouch * 0.72, -4, basePelvisH - 22)
    : (rawCrouch > 10 ? (10 + (rawCrouch - 10) * 0.46) : rawCrouch);
  const stanceWiden = Math.max(0, effCrouch - 4) * (isHunter ? 0.62 : 0.45);
  const effLean = ps.lean + archLeanBias;
  const pelvisX = gx + f * (effLean * 9.5 * sc) * eSideScale;
  const pelvisY = gy - Math.max(22, basePelvisH - effCrouch) * sc - jumpOff;
  const lean = effLean * f * eSideScale;

  const torsoLen = arch === 'moss_brute' ? 40 : (isSquatStalker ? 30 : (isHunter ? 37 : 39));
  const waistX = pelvisX + Math.sin(lean * 0.85) * (torsoLen * 0.42) * sc;
  const waistY = pelvisY - Math.cos(lean * 0.85) * (torsoLen * 0.42) * sc;
  const chestX = pelvisX + Math.sin(lean) * torsoLen * sc;
  const chestY = pelvisY - Math.cos(lean) * torsoLen * sc;
  const neckX  = chestX + Math.sin(lean * 0.65) * (arch === 'moss_brute' ? 4.0 : 8.5) * sc;
  const neckY  = chestY - Math.cos(lean * 0.65) * (arch === 'moss_brute' ? 4.0 : 8.5) * sc;
  const headX  = neckX + f * ((arch === 'moss_brute' ? 7.2 : isSquatStalker ? 5.8 : 2.6) * sc) * (1 - eVertBlend);
  const headY  = neckY - (arch === 'moss_brute' ? 4.0 : isSquatStalker ? 8.5 : 10.5) * sc + eBackBlend * 1.6 * sc;

  const shW = 13.5 * sc * prof.shoulderScale * lerp(1.0, 1.18, eVertBlend);
  const hipW = (isHeavyBrute ? 10.6 : 7.4) * sc * prof.hipScale * lerp(1.0, 1.12, eVertBlend);
  const twistOff = ps.twist * 11.5 * sc * eSideScale;

  const hipNear = { x: pelvisX - f * hipW, y: pelvisY + 2.0 * sc * (1 - eVertBlend) };
  const hipFar  = { x: pelvisX + f * hipW, y: pelvisY - 1.5 * sc * (1 - eVertBlend) };
  const shNear  = { x: chestX - f * (shW - twistOff), y: chestY + 2.2 * sc * (1 - eVertBlend) };
  const shFar   = { x: chestX + f * (shW - twistOff), y: chestY - 2.0 * sc * (1 - eVertBlend) };

  const eVDir = eBackBlend >= eFrontBlend ? -1 : 1;
  const egNear = sampleGaitFoot(prof.gaitKeys, enemy.gaitPhase);
  const egFar  = sampleGaitFoot(prof.gaitKeys, enemy.gaitPhase + 0.5);
  const nearDir = ps.strideNear >= 0 ? 1 : -1;
  const farDir  = ps.strideFar  >= 0 ? 1 : -1;
  const footSpreadMul = arch === 'moss_brute' ? 1.18 : (isSquatStalker ? 0.78 : (isHunter ? 1.15 : 1.0));
  const footNearX = lerp(gx + f * (ps.strideNear * footSpreadMul + nearDir * stanceWiden) * sc, gx - f * (arch === 'moss_brute' ? 13.5 : 7.2) * sc, eVertBlend);
  const footNearY = lerp(gy + 2.6 - ps.liftNear * sc - jumpOff, gy + (eVDir * egNear.x * 0.46 - egNear.lift * 0.72) * enemy.moveBlend * sc - jumpOff, eVertBlend);
  const footFarX  = lerp(gx + f * (ps.strideFar  * footSpreadMul + farDir  * stanceWiden) * sc, gx + f * (arch === 'moss_brute' ? 13.5 : 7.2) * sc, eVertBlend);
  const footFarY  = lerp(gy - 2.6 - ps.liftFar * sc - jumpOff,  gy + (eVDir * egFar.x  * 0.46 - egFar.lift  * 0.72) * enemy.moveBlend * sc - jumpOff, eVertBlend);

  const stabilizeEnemyLeg = (hip, fx, fy, raw) => {
    // 潜蕨吹箭手与菌甲重卫保留真实深蹲/墩柱膝角，绝不被武士直立稳定器硬拉成细长直线！
    if (isSquatStalker || isHeavyBrute) {
      return { jx: raw.jx, jy: raw.jy, ex: raw.ex, ey: raw.ey };
    }
    const dx = fx - hip.x;
    const isRearBrace = dx * f < -3 * sc;
    const midX = lerp(hip.x, fx, 0.50);
    const midY = lerp(hip.y, fy, 0.49);
    let jx = raw.jx;
    let jy = raw.jy;
    if (isRearBrace) {
      jx = lerp(jx, midX + f * 3.0 * sc, 0.64);
      jy = lerp(jy, midY, 0.48);
    } else {
      const maxKneeFwd = fx + f * 6.0 * sc;
      if ((jx - maxKneeFwd) * f > 0) {
        jx = lerp(jx, maxKneeFwd, 0.68);
      }
      const maxFromMid = 10.5 * sc;
      if (Math.abs(jx - midX) > maxFromMid) {
        jx = midX + Math.sign(jx - midX) * lerp(maxFromMid, Math.abs(jx - midX), 0.35);
      }
    }
    return { jx, jy, ex: raw.ex, ey: raw.ey };
  };
  const legNearRaw = stabilizeEnemyLeg(hipNear, footNearX, footNearY, solve2BoneIK(hipNear.x, hipNear.y, footNearX, footNearY, thighLen * sc, shinLen * sc, -f));
  const legFarRaw  = stabilizeEnemyLeg(hipFar,  footFarX,  footFarY,  solve2BoneIK(hipFar.x,  hipFar.y,  footFarX,  footFarY,  thighLen * sc, shinLen * sc, -f));
  const legNear = {
    jx: lerp(legNearRaw.jx, lerp(hipNear.x, footNearX, 0.5) - f * 1.6 * sc, eVertBlend * 0.85),
    jy: lerp(legNearRaw.jy, lerp(hipNear.y, footNearY, 0.5), eVertBlend * 0.85),
    ex: legNearRaw.ex, ey: legNearRaw.ey,
  };
  const legFar = {
    jx: lerp(legFarRaw.jx, lerp(hipFar.x, footFarX, 0.5) + f * 1.6 * sc, eVertBlend * 0.85),
    jy: lerp(legFarRaw.jy, lerp(hipFar.y, footFarY, 0.5), eVertBlend * 0.85),
    ex: legFarRaw.ex, ey: legFarRaw.ey,
  };

  const bladeAng = mirrorAngleE(ps.bladeAngle, f);
  const handNearT = { x: chestX + f * ps.handNearX * sc, y: chestY + ps.handNearY * sc };
  const armNear = solve2BoneIK(shNear.x, shNear.y, handNearT.x, handNearT.y, armBoneLen * sc, armBoneLen * sc, f);

  let armFarTarget;
  if (ps.twoHanded && prof.gripMode !== 'one_handed' && prof.gripMode !== 'bow') {
    const spreadLen = clamp(ps.gripSpread, 12, 40) * sc;
    armFarTarget = projectRayE(armNear.ex, armNear.ey, bladeAng + Math.PI, spreadLen);
  } else {
    armFarTarget = { x: chestX + f * ps.handFarX * sc, y: chestY + ps.handFarY * sc };
  }
  const armFar = solve2BoneIK(shFar.x, shFar.y, armFarTarget.x, armFarTarget.y, armBoneLen * sc, armBoneLen * sc, f);

  const weapon = {
    angle: bladeAng,
    gripPos: { x: armNear.ex, y: armNear.ey },
    farHandPos: { x: armFar.ex, y: armFar.ey },
    bladeTip: projectRayE(armNear.ex, armNear.ey, bladeAng, enemy.bladeLen),
    hiltEnd:  projectRayE(armNear.ex, armNear.ey, bladeAng + Math.PI, enemy.hiltLen),
    tasselAnchor: (enemy.weaponGrounded && enemy.alertState === 'routine')
      ? { x: gx + f * 38 * sc, y: gy + 3 }
      : projectRayE(armNear.ex, armNear.ey, bladeAng, Math.max(24, enemy.bladeLen - 26)),
    bowPull: ps.bowPull || 0,
  };

  updatePaintFacing(enemy, dt);
  enemy.joints = {
    ground: { x: gx, y: gy },
    jumpOff,
    pelvis: { x: pelvisX, y: pelvisY },
    waist:  { x: waistX, y: waistY },
    chest:  { x: chestX, y: chestY },
    neck:   { x: neckX, y: neckY },
    head:   { x: headX, y: headY },
    hipNear, hipFar, shNear, shFar,
    kneeNear: { x: legNear.jx, y: legNear.jy },
    footNear: { x: legNear.ex, y: legNear.ey },
    kneeFar:  { x: legFar.jx,  y: legFar.jy },
    footFar:  { x: legFar.ex,  y: legFar.ey },
    bootPitchNear: ps.bootPitchNear,
    bootPitchFar: ps.bootPitchFar,
    elbowNear: { x: armNear.jx, y: armNear.jy },
    handNear:  { x: armNear.ex, y: armNear.ey },
    elbowFar:  { x: armFar.jx,  y: armFar.jy },
    handFar:   { x: armFar.ex,  y: armFar.ey },
    backBlend: eBackBlend,
    frontBlend: eFrontBlend,
    verticalBlend: eVertBlend,
    weapon,
  };

  // --- 3. 砸地触发 + 狂草刀光 ---
  if (c.activeMove && c.activeMove.groundImpactAt && !c.impactTriggered) {
    const pNow = c.elapsed / c.activeMove.duration;
    if (pNow >= c.activeMove.groundImpactAt) {
      c.impactTriggered = true;
      c.impactBlastTimer = 0.28;
      const eAng = typeof enemy.facing === 'number' ? enemy.facing : (f === 1 ? 0 : Math.PI);
      const eCos = Math.cos(eAng), eSin = Math.sin(eAng);
      const vW = clamp((Math.abs(eSin) - 0.22) / 0.55, 0, 1);
      const sideX = c.activeMove.isTaunt ? enemy.x + f * 24 : weapon.bladeTip.x;
      const reach2D = c.activeMove.isTaunt ? 24 : 88 * sc;
      onEffect?.({
        type: 'ground_slam',
        x: lerp(sideX, enemy.x + eCos * reach2D, vW),
        y: enemy.y + 2 + eSin * reach2D * 0.74 * vW,
        faceSign: f,
        angle: eAng,
        heavy: Boolean(c.activeMove.heavy),
        ignitesFire: Boolean(c.activeMove.ignitesFire),
        hitstop: c.activeMove.isTaunt ? 0 : 0.08,
        shake: c.activeMove.isTaunt ? 7 : 15,
        zoom: c.activeMove.isTaunt ? 0.02 : 0.065,
      });
    }
  }

  if (c.activeMove && c.activeMove.arcSpec && !c.activeMove.isHurt && !c.activeMove.isEvade && !c.activeMove.isTaunt) {
    const mv = c.activeMove;
    const p = c.elapsed / mv.duration;
    if (p >= mv.activeStart && p <= mv.activeEnd + 0.04) {
      const sp = mv.arcSpec;
      const sweepU = clamp((p - mv.activeStart) / Math.max(0.01, mv.activeEnd - mv.activeStart), 0, 1);
      const headT = 1 - Math.pow(1 - sweepU, 2.5);
      const tailT = Math.max(0, Math.pow(sweepU, 2.1) * 0.42);
      const eAng = typeof enemy.facing === 'number' ? enemy.facing : (f === 1 ? 0 : Math.PI);
      const eCos = Math.cos(eAng), eSin = Math.sin(eAng);
      const is2DArc = Math.abs(eSin) >= 0.35;
      const anchorX = is2DArc ? (chestX + eCos * Math.max(12, sp.offsetX)) : (chestX + f * sp.offsetX);
      const anchorY = is2DArc ? (chestY + 10 + eSin * 20) : (chestY + sp.offsetY);
      if (!enemy.activeArc) {
        let sAng, eAngArc, arcRot = 0, arcTiltY = 1.0, arcSX = sp.scaleX, arcSY = sp.scaleY;
        if (is2DArc) {
          const sweepDir = (sp.endAngle >= sp.startAngle ? 1 : -1) * f;
          const halfSweep = mv.heavy ? 1.50 : 1.28;
          sAng = -sweepDir * halfSweep;
          eAngArc = sweepDir * halfSweep;
          arcRot = eAng;
          arcTiltY = 0.72;
          arcSX = 1.06;
          arcSY = 0.96;
        } else {
          sAng = f === 1 ? sp.startAngle : (Math.PI - sp.startAngle);
          eAngArc = f === 1 ? sp.endAngle   : (Math.PI - sp.endAngle);
        }
        enemy.activeArc = {
          cx: anchorX, cy: anchorY,
          radius: sp.radius, scaleX: arcSX, scaleY: arcSY,
          startAngle: sAng, endAngle: eAngArc,
          rotation: arcRot, tiltY: arcTiltY,
          headT, tailT,
          thickness: sp.thickness,
          accent: mv.accent === 'gold' ? INK.GOLD : INK.CINNABAR,
          heavy: Boolean(mv.heavy),
          life: mv.heavy ? 0.30 : 0.21,
          maxLife: mv.heavy ? 0.30 : 0.21,
          seed: Math.round(performance.now() * 0.13) % 97,
        };
        enemy.slashArcs.push(enemy.activeArc);
      } else {
        enemy.activeArc.cx = lerp(enemy.activeArc.cx, anchorX, 0.72);
        enemy.activeArc.cy = lerp(enemy.activeArc.cy, anchorY, 0.72);
        enemy.activeArc.headT = Math.max(enemy.activeArc.headT, headT);
        enemy.activeArc.tailT = Math.max(enemy.activeArc.tailT, tailT);
      }
    } else {
      enemy.activeArc = null;
    }
  } else {
    enemy.activeArc = null;
  }

  for (let i = enemy.slashArcs.length - 1; i >= 0; i--) {
    const ar = enemy.slashArcs[i];
    if (ar !== enemy.activeArc) {
      ar.life -= dt;
      const fadeU = 1 - clamp(ar.life / ar.maxLife, 0, 1);
      ar.tailT = Math.min(ar.headT - 0.04, Math.max(ar.tailT, fadeU * 0.78));
    }
    if (ar.life <= 0) enemy.slashArcs.splice(i, 1);
  }

  // --- 4. 物理披风 / 围巾 / 战缨 / 长矛红缨步进 ---
  const gust = (240 + Math.sin(performance.now() * 0.002 + enemy.homeX * 0.01) * 90) * windStrength;
  const blastUp = c.impactBlastTimer > 0 ? (c.impactBlastTimer / 0.28) : 0;
  const windX = -enemy.vx * 1.8 - f * gust * 0.52 - gust * 0.36 - f * blastUp * 520;
  const windY = Math.max(-160, -enemy.vy * 0.35 - (c.activeMove ? 95 : 18)) - blastUp * 580;

  stepEnemyChain(enemy.capeTop, shFar.x - f * 3,  shFar.y + 2,  gy, windX * 1.10, windY - 20, dt, { gravity: 490, phaseShift: 0.4 });
  stepEnemyChain(enemy.capeMid, neckX - f * 7,    neckY + 8,    gy, windX * 1.00, windY,      dt, { gravity: 520, phaseShift: 1.5 });
  stepEnemyChain(enemy.capeBot, shNear.x - f * 5, shNear.y + 5, gy, windX * 0.85, windY + 20, dt, { gravity: 560, phaseShift: 2.6 });
  stepEnemyChain(enemy.plume,   headX - f * 2,    headY - (arch === 'general' ? 22 : 6) * sc, gy, windX * 1.55, windY - 85, dt, { gravity: 240, phaseShift: 0.9 });
  if (arch === 'general') {
    stepEnemyChain(enemy.tassetL, pelvisX - f * 9, pelvisY + 4, gy, windX * 0.45, windY + 55, dt, { gravity: 780, phaseShift: 1.2 });
    stepEnemyChain(enemy.tassetR, pelvisX + f * 9, pelvisY + 4, gy, windX * 0.35, windY + 55, dt, { gravity: 780, phaseShift: 2.4 });
  }
  if (enemy.weaponTassel) {
    stepEnemyChain(enemy.weaponTassel, weapon.tasselAnchor.x, weapon.tasselAnchor.y, gy, windX * 1.35, windY - 30, dt, { gravity: 380, phaseShift: 2.1 });
  }
  if (arch === 'shen') {
    const gStr = (stage && stage.galeState && stage.galeState.active) ? (stage.galeState.strength || 0) : 0;
    // 局部有界风摆角（彻底替代 Verlet 绳链，永远杜绝拉丝与穿地！）
    const rawHairTarget = clamp((-enemy.vx * 0.024) - f * (10 + gStr * 12) - gStr * 6, -24, 24);
    const rawBeardTarget = clamp((-enemy.vx * 0.012) - f * (3 + gStr * 5), -9, 9);
    enemy.shenHairSway = lerp(enemy.shenHairSway || 0, rawHairTarget, Math.min(1, dt * 8));
    enemy.shenBeardSway = lerp(enemy.shenBeardSway || 0, rawBeardTarget, Math.min(1, dt * 9));
  }
  if (arch === 'chiwei' && enemy.veilRibbonL && enemy.veilRibbonR) {
    const rWindX = windX * 1.38 - f * (enemy.phase2 ? 185 : 120);
    const rWindY = windY - 58;
    stepEnemyChain(enemy.veilRibbonL, headX - f * 12 * sc, headY - 3 * sc, gy, rWindX, rWindY, dt, { gravity: 175, phaseShift: 0.7 });
    stepEnemyChain(enemy.veilRibbonR, headX + f * 8 * sc,  headY - 2 * sc, gy, rWindX * 0.92, rWindY + 18, dt, { gravity: 195, phaseShift: 2.2 });
    if ((actualSpeed > 155 || (c.activeMove && (c.activeMove.isEvade || c.activeMove.heavy))) && Math.random() < dt * 16) {
      enemy.reedPetals.push({
        x: enemy.x + (Math.random() - 0.5) * 18,
        y: enemy.y - 34 + (Math.random() - 0.5) * 20,
        vx: -enemy.vx * 0.22 + (Math.random() - 0.5) * 36,
        vy: -14 - Math.random() * 24,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 7.5,
        size: 4.2 + Math.random() * 3.8,
        crimson: Math.random() < 0.55,
        life: 0.85 + Math.random() * 0.45,
        maxLife: 1.3,
      });
      if (enemy.reedPetals.length > 36) enemy.reedPetals.shift();
    }
  }

  for (let i = enemy.afterimages.length - 1; i >= 0; i--) {
    enemy.afterimages[i].life -= dt;
    if (enemy.afterimages[i].life <= 0) enemy.afterimages.splice(i, 1);
  }
}

function pushEnemyAfterimage(enemy) {
  if (!enemy.joints.head) return;
  if (enemy.afterimages.length > 5) enemy.afterimages.shift();
  enemy.afterimages.push({
    life: 0.26,
    maxLife: 0.26,
    joints: structuredClone(enemy.joints),
    capeTop: enemy.capeTop.nodes.map((n) => ({ x: n.x, y: n.y })),
    capeBot: enemy.capeBot.nodes.map((n) => ({ x: n.x, y: n.y })),
  });
}

// =========================================================================
// 分兵种差异化水墨绘制组件（含完整颈领衔接，零断头穿帮！）
// =========================================================================

function drawEnemyLeg(ctx, hip, knee, foot, f, sc, { fillLeg, fillGreave, bootPitch = 0, armorType, silhouetteOnly, inkOutlined = true, arch = '' } = {}) {
  const isHeavy = armorType === 'heavy';
  const isCloth = armorType === 'cloth';
  const isMossBrute = arch === 'moss_brute';
  const isVineHunter = arch === 'vine_hunter' || arch === 'vineguard';
  const isDartStalker = arch === 'dart_stalker';

  // Phase E1-R4.3c 雨林三兵种专属腿型剪影（粗短树根柱腿 / 紧身缠藤猎腿 / 蜷缩潜蕨腿，彻底打破统一军裤黑靴！）
  if (isMossBrute) {
    const thighW = 26.5 * sc;
    const kneeW  = 22.0 * sc;
    const ankleW = 18.5 * sc;
    const segPts = [hip, knee, foot];
    const widths = [thighW * 0.5, kneeW * 0.5, ankleW * 0.5];
    const leftP = [], rightP = [];
    for (let i = 0; i < 3; i++) {
      const p0 = segPts[Math.max(0, i - 1)];
      const p1 = segPts[Math.min(2, i + 1)];
      const dx = p1.x - p0.x, dy = p1.y - p0.y;
      const d = Math.hypot(dx, dy) || 1;
      const nx = -dy / d, ny = dx / d;
      leftP.push({ x: segPts[i].x + nx * widths[i], y: segPts[i].y + ny * widths[i] });
      rightP.push({ x: segPts[i].x - nx * widths[i], y: segPts[i].y - ny * widths[i] });
    }
    ctx.save();
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#382e24';
    ctx.beginPath();
    ctx.moveTo(leftP[0].x, leftP[0].y);
    ctx.lineTo(leftP[1].x, leftP[1].y);
    ctx.lineTo(leftP[2].x, leftP[2].y);
    ctx.lineTo(rightP[2].x, rightP[2].y);
    ctx.lineTo(rightP[1].x, rightP[1].y);
    ctx.lineTo(rightP[0].x, rightP[0].y);
    ctx.closePath();
    ctx.fill();
    if (!silhouetteOnly) {
      ctx.strokeStyle = '#14100c';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      // 树皮纵裂纹与膝部覆苔
      ctx.strokeStyle = 'rgba(134, 112, 86, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(hip.x, hip.y); ctx.lineTo(knee.x, knee.y); ctx.lineTo(foot.x, foot.y);
      ctx.stroke();
      ctx.fillStyle = 'rgba(66, 148, 86, 0.72)';
      ctx.beginPath(); ctx.ellipse(knee.x + f * 3 * sc, knee.y, 7.5 * sc, 4.5 * sc, 0.2, 0, Math.PI * 2); ctx.fill();
    }
    // 宽厚扎地盘根赤足（告别尖头军靴！）
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#2a221a';
    ctx.beginPath();
    ctx.ellipse(foot.x + f * 3 * sc, foot.y + 1.5 * sc, 14.5 * sc, 5.2 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
    if (!silhouetteOnly) {
      ctx.strokeStyle = '#120e0a';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // 连续一体武裤 / 丛林绑藤腿（胯 -> 膝 -> 脚踝）
  const thighW = (isDartStalker ? 14.0 : isVineHunter ? 15.2 : isHeavy ? 18.0 : isCloth ? 16.5 : 15.8) * sc;
  const kneeW  = (isDartStalker ? 10.2 : isVineHunter ? 10.6 : isHeavy ? 12.8 : isCloth ? 12.0 : 11.4) * sc;
  const ankleW = (isDartStalker ? 5.8  : isVineHunter ? 6.2  : isHeavy ? 8.2  : 7.2) * sc;
  const segPts = [hip, knee, foot];
  const widths = [thighW * 0.5, kneeW * 0.5, ankleW * 0.5];
  const leftP = [], rightP = [];
  for (let i = 0; i < 3; i++) {
    const p0 = segPts[Math.max(0, i - 1)];
    const p1 = segPts[Math.min(2, i + 1)];
    const dx = p1.x - p0.x, dy = p1.y - p0.y;
    const d = Math.hypot(dx, dy) || 1;
    const nx = -dy / d, ny = dx / d;
    leftP.push({ x: segPts[i].x + nx * widths[i], y: segPts[i].y + ny * widths[i] });
    rightP.push({ x: segPts[i].x - nx * widths[i], y: segPts[i].y - ny * widths[i] });
  }
  ctx.save();
  // 大腿裤管
  ctx.fillStyle = fillLeg;
  ctx.beginPath();
  ctx.moveTo(leftP[0].x, leftP[0].y);
  ctx.quadraticCurveTo(leftP[1].x + f * 1.5 * sc, leftP[1].y, leftP[1].x, leftP[1].y);
  ctx.lineTo(rightP[1].x, rightP[1].y);
  ctx.quadraticCurveTo(rightP[1].x - f * 1.2 * sc, rightP[1].y, rightP[0].x, rightP[0].y);
  ctx.closePath();
  ctx.fill();
  if (inkOutlined && !silhouetteOnly) {
    ctx.strokeStyle = '#181c20';
    ctx.lineWidth = 1.45;
    ctx.stroke();
  }
  // 小腿裹腿/胫甲（无缝衔接膝部折褶）
  ctx.fillStyle = silhouetteOnly ? INK.CHAR : fillGreave;
  ctx.beginPath();
  ctx.moveTo(leftP[1].x, leftP[1].y);
  ctx.lineTo(leftP[2].x, leftP[2].y);
  ctx.lineTo(rightP[2].x, rightP[2].y);
  ctx.lineTo(rightP[1].x, rightP[1].y);
  ctx.closePath();
  ctx.fill();
  if (inkOutlined && !silhouetteOnly) {
    ctx.strokeStyle = '#181c20';
    ctx.lineWidth = 1.35;
    ctx.stroke();
  }
  ctx.restore();
  if (!silhouetteOnly && isHeavy) {
    ctx.save();
    ctx.strokeStyle = 'rgba(200, 155, 68, 0.48)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(knee.x + f * 2, knee.y, 6.2 * sc, -0.7, 0.9);
    ctx.stroke();
    ctx.restore();
  }
  if (!silhouetteOnly) paintLeg(ctx, hip, knee, foot, f, sc, isHeavy, inkOutlined);
  if (!silhouetteOnly && isVineHunter) {
    // 苍藤猎手小腿交叉绑藤条纹
    ctx.save();
    ctx.strokeStyle = '#48ae68';
    ctx.lineWidth = 1.6 * sc;
    ctx.beginPath();
    ctx.moveTo(lerp(leftP[1].x, leftP[2].x, 0.25), lerp(leftP[1].y, leftP[2].y, 0.25));
    ctx.lineTo(lerp(rightP[1].x, rightP[2].x, 0.55), lerp(rightP[1].y, rightP[2].y, 0.55));
    ctx.moveTo(lerp(rightP[1].x, rightP[2].x, 0.30), lerp(rightP[1].y, rightP[2].y, 0.30));
    ctx.lineTo(lerp(leftP[1].x, leftP[2].x, 0.72), lerp(leftP[1].y, leftP[2].y, 0.72));
    ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(foot.x, foot.y);
  ctx.rotate(f * bootPitch);
  if (isVineHunter || isDartStalker) {
    // 轻巧丛林草履/裹布赤足（彻底告别笨重黑铁军靴！）
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : (isVineHunter ? '#524436' : '#263428');
    ctx.beginPath();
    ctx.ellipse(f * 2.5 * sc, 0.8 * sc, 7.6 * sc, 2.8 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = INK.CHAR;
    ctx.beginPath();
    ctx.moveTo(-f * 5.2 * sc, -3.0 * sc);
    ctx.lineTo(f * 3.4 * sc,  -3.2 * sc);
    ctx.quadraticCurveTo(f * 9.8 * sc, -1.2 * sc, f * 13.0 * sc, 1.2 * sc);
    ctx.quadraticCurveTo(f * 13.6 * sc, 3.2 * sc, f * 10.6 * sc, 3.2 * sc);
    ctx.lineTo(-f * 4.6 * sc, 3.0 * sc);
    ctx.closePath();
    ctx.fill();
    if (!silhouetteOnly) paintBoot(ctx, f, sc, isHeavy);
  }
  ctx.restore();
}


/** 沈孤鸿专属「宽袍大袖」水墨手臂（大袖自然垂摆 + 玄墨袖口滚边 + 右握断剑 / 左捏剑指！） */
function drawElderWideSleeveArm(ctx, shoulder, elbow, hand, f, sc, { isNear = true, isPhase2 = false, silhouetteOnly = false } = {}) {
  const dx = elbow.x - shoulder.x;
  const dy = elbow.y - shoulder.y;
  const d = Math.hypot(dx, dy) || 1;
  const nx = -dy / d, ny = dx / d;
  // 宽大垂坠袖腹（袖底受重力下垂，呈现地道国画武侠剑宗轮廓！）
  const topW = 8.2 * sc;
  const cuffW = 13.5 * sc;
  const bellyX = lerp(shoulder.x, elbow.x, 0.52) - f * 3.0 * sc;
  const bellyY = lerp(shoulder.y, elbow.y, 0.52) + 12.5 * sc;
  const cuffTop = { x: elbow.x + (hand.x - elbow.x) * 0.56 + nx * cuffW * 0.45, y: elbow.y + (hand.y - elbow.y) * 0.56 + ny * cuffW * 0.45 };
  const cuffBot = { x: elbow.x + (hand.x - elbow.x) * 0.56 - nx * cuffW * 0.55, y: elbow.y + (hand.y - elbow.y) * 0.56 - ny * cuffW * 0.55 + 6.5 * sc };

  ctx.save();
  // 1) 宽袖本体（雪白素绢 -> 浅青墨影 + 焦墨工笔描线）
  if (silhouetteOnly) {
    ctx.fillStyle = INK.CHAR;
  } else {
    const sg = ctx.createLinearGradient(shoulder.x, shoulder.y - 6 * sc, bellyX, bellyY + 8 * sc);
    sg.addColorStop(0, isNear ? '#f2f4f2' : '#d8e0e4');
    sg.addColorStop(0.62, isNear ? '#d6dfe4' : '#aebcc4');
    sg.addColorStop(1, isNear ? '#8a9aa4' : '#6c7c86');
    ctx.fillStyle = sg;
  }
  ctx.beginPath();
  ctx.moveTo(shoulder.x + nx * topW, shoulder.y + ny * topW);
  ctx.quadraticCurveTo(elbow.x + nx * (topW * 0.85), elbow.y + ny * (topW * 0.85), cuffTop.x, cuffTop.y);
  ctx.lineTo(cuffBot.x, cuffBot.y);
  ctx.quadraticCurveTo(bellyX, bellyY, shoulder.x - nx * topW, shoulder.y - ny * topW);
  ctx.closePath();
  ctx.fill();

  if (!silhouetteOnly) {
    // 焦墨国画衣纹外廓 + 内部一笔折袖阴影
    ctx.strokeStyle = '#1b2024';
    ctx.lineWidth = 1.65;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 袖口玄墨滚边
    ctx.strokeStyle = isPhase2 ? '#20323e' : '#263038';
    ctx.lineWidth = 3.2 * sc;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cuffTop.x, cuffTop.y);
    ctx.lineTo(cuffBot.x, cuffBot.y);
    ctx.stroke();

    // 淡墨折袖褶皱线
    ctx.strokeStyle = 'rgba(34, 46, 56, 0.42)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(shoulder.x, shoulder.y + 2 * sc);
    ctx.quadraticCurveTo(bellyX * 0.5 + elbow.x * 0.5, bellyY - 3 * sc, (cuffTop.x + cuffBot.x) * 0.5, (cuffTop.y + cuffBot.y) * 0.5);
    ctx.stroke();
  }

  // 2) 露出的束腕小臂与苍劲手掌（远手为并指剑诀！）
  ctx.strokeStyle = silhouetteOnly ? INK.CHAR : '#262e34';
  ctx.lineWidth = 4.6 * sc;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo((cuffTop.x + cuffBot.x) * 0.5, (cuffTop.y + cuffBot.y) * 0.5);
  ctx.lineTo(hand.x, hand.y);
  ctx.stroke();

  if (!silhouetteOnly) {
    paintArm(ctx, shoulder, elbow, hand, f, sc, 'shen', isNear);
    paintHand(ctx, elbow, hand, f, sc, true, isNear);
  } else {
    ctx.fillStyle = INK.CHAR;
    ctx.beginPath();
    ctx.ellipse(hand.x, hand.y, 4.2 * sc, 3.3 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (!isNear && !silhouetteOnly) {
    // 远手二指并伸「剑指」
    ctx.strokeStyle = '#e6d8c4';
    ctx.lineWidth = 2.0 * sc;
    ctx.beginPath();
    ctx.moveTo(hand.x + f * 2 * sc, hand.y - 1 * sc);
    ctx.lineTo(hand.x + f * 8.5 * sc, hand.y - 3.2 * sc);
    ctx.stroke();
  }
  ctx.restore();
}

function drawEnemyArm(ctx, shoulder, elbow, hand, f, sc, {
  fillArm, armorType, silhouetteOnly, arch = 'raider', isNear = true, phase2 = false, phase3 = false,
} = {}) {
  // 全兵种 & Boss 统一工笔一体衣袖/甲臂（零手肘圆球！严格 lerp() 插值防世界坐标偏移！）
  const isHeavy = armorType === 'heavy' || arch === 'yantuo';
  const isCloth = armorType === 'cloth';
  const isChiwei = arch === 'chiwei';
  const isXie = arch === 'xiewujiu';
  const isLiu = arch === 'liuqinglan';
  const isWide = isChiwei || isXie || isLiu;

  const dx = elbow.x - shoulder.x;
  const dy = elbow.y - shoulder.y;
  const d = Math.hypot(dx, dy) || 1;
  const nx = -dy / d, ny = dx / d;

  const topW  = (isHeavy ? 8.6 : isWide ? 7.8 : isCloth ? 6.6 : 7.4) * sc;
  const cuffW = (isXie ? 13.2 : (isChiwei || isLiu) ? 11.8 : isHeavy ? 8.2 : 7.8) * sc;
  const dropY = (isXie ? 11.5 : (isChiwei || isLiu) ? 10.2 : isHeavy ? 4.2 : 5.6) * sc;
  const bellyX = lerp(shoulder.x, elbow.x, 0.52) - f * (isWide ? 2.8 : 1.6) * sc;
  const bellyY = lerp(shoulder.y, elbow.y, 0.52) + dropY;
  const cuffFrac = isWide ? 0.50 : 0.28;
  const cuffX = lerp(elbow.x, hand.x, cuffFrac);
  const cuffY = lerp(elbow.y, hand.y, cuffFrac);
  const cuffTop = { x: cuffX + nx * cuffW * 0.46, y: cuffY + ny * cuffW * 0.46 };
  const cuffBot = { x: cuffX - nx * cuffW * 0.54, y: cuffY - ny * cuffW * 0.54 + (isWide ? 5.2 : 2.2) * sc };

  ctx.save();
  if (silhouetteOnly) {
    ctx.fillStyle = INK.CHAR;
  } else if (isLiu) {
    const lg = ctx.createLinearGradient(shoulder.x, shoulder.y, bellyX, bellyY + 8 * sc);
    lg.addColorStop(0, isNear ? '#162d27' : '#203d35');
    lg.addColorStop(0.60, phase2 ? '#1e785a' : '#265c4a');
    lg.addColorStop(1, phase2 ? '#5ae2a8' : '#4a9878');
    ctx.fillStyle = lg;
  } else if (arch === 'vineguard' || arch === 'vine_hunter' || arch === 'dart_stalker') {
    ctx.fillStyle = isNear ? '#244434' : '#2e5540';
  } else if (arch === 'moss_brute') {
    ctx.fillStyle = isNear ? '#344032' : '#263026';
  } else if (isChiwei) {
    const cg = ctx.createLinearGradient(shoulder.x, shoulder.y, bellyX, bellyY + 6 * sc);
    cg.addColorStop(0, isNear ? '#261c1f' : '#352529');
    cg.addColorStop(0.65, phase2 ? '#9a221c' : '#6c1e1b');
    cg.addColorStop(1, phase2 ? '#d63628' : '#8f2420');
    ctx.fillStyle = cg;
  } else if (isXie) {
    const xg = ctx.createLinearGradient(shoulder.x, shoulder.y, bellyX, bellyY + 8 * sc);
    xg.addColorStop(0, '#1c1522');
    xg.addColorStop(0.62, phase3 ? '#581624' : '#2d1f38');
    xg.addColorStop(1, phase3 ? '#9a2232' : '#422c4e');
    ctx.fillStyle = xg;
  } else if (isHeavy) {
    const hg = ctx.createLinearGradient(shoulder.x, shoulder.y, cuffX, cuffY);
    hg.addColorStop(0, arch === 'yantuo' ? '#36322f' : '#322620');
    hg.addColorStop(1, '#1c1714');
    ctx.fillStyle = hg;
  } else {
    ctx.fillStyle = fillArm || '#2f2720';
  }

  ctx.beginPath();
  ctx.moveTo(shoulder.x + nx * topW, shoulder.y + ny * topW);
  ctx.quadraticCurveTo(elbow.x + nx * (topW * 0.84), elbow.y + ny * (topW * 0.84), cuffTop.x, cuffTop.y);
  ctx.lineTo(cuffBot.x, cuffBot.y);
  ctx.quadraticCurveTo(bellyX, bellyY, shoulder.x - nx * topW, shoulder.y - ny * topW);
  ctx.closePath();
  ctx.fill();

  if (!silhouetteOnly) {
    ctx.strokeStyle = '#141210';
    ctx.lineWidth = isWide ? 1.55 : 1.35;
    ctx.lineJoin = 'round';
    ctx.stroke();

    if (isChiwei || isXie) {
      ctx.strokeStyle = isChiwei
        ? 'rgba(242, 224, 212, 0.65)'
        : (phase3 ? 'rgba(255, 198, 108, 0.85)' : 'rgba(214, 174, 92, 0.72)');
      ctx.lineWidth = 2.4 * sc;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cuffTop.x, cuffTop.y);
      ctx.lineTo(cuffBot.x, cuffBot.y);
      ctx.stroke();
    } else if (isHeavy) {
      ctx.strokeStyle = arch === 'yantuo'
        ? (phase2 ? 'rgba(244, 118, 52, 0.65)' : 'rgba(182, 174, 162, 0.45)')
        : 'rgba(214, 168, 78, 0.52)';
      ctx.lineWidth = 1.6 * sc;
      ctx.beginPath();
      ctx.moveTo(cuffTop.x, cuffTop.y);
      ctx.lineTo(cuffBot.x, cuffBot.y);
      ctx.stroke();
    }
  }

  const fx = hand.x - cuffX, fy = hand.y - cuffY;
  const fd = Math.hypot(fx, fy) || 1;
  const fnx = -fy / fd, fny = fx / fd;
  const bw0 = (isHeavy ? 5.4 : isWide ? 3.8 : 4.4) * sc;
  const bw1 = (isHeavy ? 3.8 : 2.9) * sc;
  ctx.fillStyle = silhouetteOnly ? INK.CHAR : (isHeavy ? '#221c18' : '#1b1816');
  ctx.beginPath();
  ctx.moveTo(cuffX + fnx * bw0, cuffY + fny * bw0);
  ctx.lineTo(hand.x + fnx * bw1, hand.y + fny * bw1);
  ctx.lineTo(hand.x - fnx * bw1, hand.y - fny * bw1);
  ctx.lineTo(cuffX - fnx * bw0, cuffY - fny * bw0);
  ctx.closePath();
  ctx.fill();
  if (!silhouetteOnly) {
    ctx.strokeStyle = '#12100e';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  const usePlate = !silhouetteOnly && hasPaintedShoulder(arch);
  if (!usePlate && isNear && (arch === 'raider' || arch === 'archer' || arch === 'spearman' || arch === 'hookman')) {
    // Overlapping leather lames turn with the upper arm. Keep the blade hand clear.
    ctx.save();
    ctx.translate(shoulder.x, shoulder.y);
    ctx.rotate(Math.atan2(-dx, dy));
    ctx.scale(sc, sc);
    const w = isCloth ? 8.5 : 10.5;
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : isCloth ? '#543327' : '#35393c';
    ctx.beginPath();
    ctx.moveTo(-w, 9); ctx.quadraticCurveTo(-w, -9, 0, -7);
    ctx.quadraticCurveTo(w, -6, w, 9); ctx.lineTo(0, 13);
    ctx.closePath(); ctx.fill();
    if (!silhouetteOnly) {
      ctx.strokeStyle = '#251d19'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.strokeStyle = isCloth ? '#ba8357' : '#d0b07a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-w + 2, 0); ctx.quadraticCurveTo(0, -8, w - 2, 0);
      ctx.moveTo(-w + 1, 5); ctx.lineTo(0, 8); ctx.lineTo(w - 1, 5);
      ctx.stroke();
    }
    ctx.restore();
  } else if (!usePlate && (isHeavy || isXie)) {
    ctx.save();
    ctx.translate(shoulder.x, shoulder.y);
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : (isXie ? '#251a2e' : arch === 'yantuo' ? '#2c2926' : '#261e1a');
    ctx.strokeStyle = '#14110f';
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.ellipse(0, -1 * sc, (isHeavy ? 12.2 : 10.6) * sc, (isHeavy ? 7.8 : 6.4) * sc, -f * 0.22, 0, Math.PI * 2);
    ctx.fill();
    if (!silhouetteOnly) {
      ctx.stroke();
      ctx.strokeStyle = isXie
        ? (phase3 ? '#ff6454' : '#d8ad56')
        : arch === 'yantuo'
          ? (phase2 ? '#f47a38' : '#a8a298')
          : (phase2 ? '#f08c3c' : '#d6a64c');
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, -1 * sc, (isHeavy ? 9.8 : 8.4) * sc, Math.PI * 0.95, Math.PI * 1.95);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (!silhouetteOnly) {
    paintArm(ctx, shoulder, elbow, hand, f, sc, arch, isNear);
    paintHand(ctx, elbow, hand, f, sc * (isHeavy ? 1.12 : 1), isChiwei || isXie || isLiu, isNear);
  } else {
    ctx.fillStyle = INK.CHAR;
    ctx.beginPath();
    ctx.ellipse(hand.x, hand.y, (isHeavy ? 4.6 : 3.9) * sc, (isHeavy ? 3.8 : 3.2) * sc, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCurvedSaber(ctx, w, f, { bladeLen = 66, hiltLen = 15, silhouetteOnly } = {}) {
  ctx.save();
  ctx.translate(w.gripPos.x, w.gripPos.y);
  ctx.rotate(w.angle);
  if (!silhouetteOnly && steelReady()) {
    paintSteel(ctx, 'dadao', bladeLen, hiltLen, f);
    ctx.restore();
    return;
  }
  const bend = f * -9.5;

  ctx.fillStyle = INK.CHAR;
  ctx.beginPath();
  ctx.roundRect(-hiltLen, -2.2, hiltLen + 3, 4.4, 2);
  ctx.fill();
  ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#8f6b43';
  ctx.fillRect(1, -5.8, 3.0, 11.6);

  ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#e2dac8';
  ctx.beginPath();
  ctx.moveTo(4, -2.6);
  ctx.quadraticCurveTo(bladeLen * 0.56, -4.5 + bend * 0.5, bladeLen, -3.5 + bend);
  ctx.quadraticCurveTo(bladeLen * 0.84, 5.5 + bend * 0.65, bladeLen * 0.48, 4.6 + bend * 0.3);
  ctx.quadraticCurveTo(bladeLen * 0.22, 3.4, 4, 2.6);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = INK.CHAR;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(4, -2.6);
  ctx.quadraticCurveTo(bladeLen * 0.56, -4.5 + bend * 0.5, bladeLen, -3.5 + bend);
  ctx.stroke();
  ctx.restore();
}

function drawLongSpear(ctx, w, enemy, { silhouetteOnly, unblockable = false } = {}) {
  const bladeLen = enemy.bladeLen || 118;
  const hiltLen = enemy.hiltLen || 66;
  ctx.save();
  ctx.translate(w.gripPos.x, w.gripPos.y);
  ctx.rotate(w.angle);

  if (!silhouetteOnly && steelReady()) {
    const halberd = enemy.archetype === 'thunder_halberdier';
    paintSteel(ctx, halberd ? 'halberd' : 'spear', bladeLen, hiltLen, enemy.faceSign || 1);
    if (unblockable) {
      ctx.strokeStyle = '#f3502d';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(bladeLen - 30, 0);
      ctx.lineTo(bladeLen, 0);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#382a1e';
    ctx.strokeStyle = INK.CHAR;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-hiltLen, -2.4, hiltLen + bladeLen - 24, 4.8, 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = silhouetteOnly ? INK.CHAR : INK.GOLD;
    ctx.fillRect(-hiltLen - 4, -2.6, 7, 5.2);

    const neckX = bladeLen - 26;
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : (unblockable ? '#e03e2d' : INK.GOLD);
    ctx.fillRect(neckX - 3, -4.2, 6, 8.4);

    ctx.fillStyle = silhouetteOnly ? INK.CHAR : (unblockable ? '#ffd6cc' : '#eae2d2');
    ctx.beginPath();
    ctx.moveTo(neckX + 2, -4.6);
    ctx.quadraticCurveTo(neckX + 14, -5.6, bladeLen + 4, 0);
    ctx.quadraticCurveTo(neckX + 14, 5.6, neckX + 2, 4.6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = unblockable && !silhouetteOnly ? '#b8251a' : INK.CHAR;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    if (!silhouetteOnly) {
      ctx.strokeStyle = unblockable ? '#ff5038' : 'rgba(255, 250, 236, 0.85)';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(neckX + 4, 0); ctx.lineTo(bladeLen, 0); ctx.stroke();
    }
  }
  ctx.restore();

  if (enemy.weaponTassel) {
    drawCalligraphicRibbon(ctx, enemy.weaponTassel.nodes, {
      wStart: 6.2, wMid: 8.5, wEnd: 1.0,
      fillStyle: silhouetteOnly ? INK.CHAR : '#b0241b',
      wobble: 0.35, dryStreaks: silhouetteOnly ? 0 : 1,
    });
  }
}

function drawMoDao(ctx, w, f, { silhouetteOnly, unblockable = false, isPeiXiao = false, darkSteel = false, flaming = false, bladeLen = MODAO_BLADE_LEN, hiltLen = MODAO_HILT_LEN } = {}) {
  ctx.save();
  ctx.translate(w.gripPos.x, w.gripPos.y);
  ctx.rotate(w.angle);
  const nowS = typeof performance !== 'undefined' ? performance.now() * 0.008 : 0;

  ctx.fillStyle = INK.CHAR;
  ctx.beginPath();
  ctx.roundRect(-hiltLen, -3.2, hiltLen + 4, 6.4, 2);
  ctx.fill();
  if (isPeiXiao && !silhouetteOnly) {
    ctx.strokeStyle = 'rgba(218, 170, 74, 0.65)';
    ctx.lineWidth = 1.1;
    for (let xw = -hiltLen + 7; xw < -2; xw += 7) {
      ctx.beginPath(); ctx.moveTo(xw, -3.0); ctx.lineTo(xw + 3, 3.0); ctx.stroke();
    }
    ctx.fillStyle = INK.GOLD;
    ctx.beginPath(); ctx.arc(-hiltLen - 2, 0, 3.4, 0, Math.PI * 2); ctx.fill();
    const sway1 = Math.sin(nowS * 1.4) * 5.5;
    const sway2 = Math.cos(nowS * 1.7 + 1.2) * 4.5;
    ctx.strokeStyle = flaming ? '#ff5834' : '#b8281c';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-hiltLen - 4, 0);
    ctx.quadraticCurveTo(-hiltLen - 15, 4 + sway1, -hiltLen - 26, 8 + sway1 * 1.4);
    ctx.stroke();
    ctx.strokeStyle = '#e6b85c';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-hiltLen - 4, 0);
    ctx.quadraticCurveTo(-hiltLen - 12, -3 + sway2, -hiltLen - 20, -2 + sway2 * 1.3);
    ctx.stroke();
  }

  const curve = f * (isPeiXiao ? -3.6 : -3.0);
  const hotGlow = unblockable || flaming;
  if (!silhouetteOnly && steelReady()) {
    paintSteel(ctx, darkSteel ? 'night' : 'dragon', bladeLen, hiltLen, f, isPeiXiao ? 1 : .91);
    if (hotGlow) paintEdge(ctx, bladeLen, f, '#ffecae', '#fa4223', darkSteel ? 4.8 : 1.2);
  } else {
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : (unblockable || flaming ? '#e84828' : INK.GOLD);
    ctx.fillRect(1.5, isPeiXiao ? -11.5 : -9.5, isPeiXiao ? 5.6 : 4.5, isPeiXiao ? 23.0 : 19.0);
    if (isPeiXiao && !silhouetteOnly) {
      ctx.fillStyle = '#2a1d16';
      ctx.fillRect(2.6, -6.5, 3.4, 13.0);
    }


    ctx.fillStyle = silhouetteOnly ? INK.CHAR : (hotGlow ? '#ffe0c8' : (isPeiXiao ? '#e6dfd0' : '#dcd3c2'));
    ctx.beginPath();
    ctx.moveTo(6, isPeiXiao ? -4.8 : -3.8);
    ctx.quadraticCurveTo(bladeLen * 0.56, (isPeiXiao ? -6.6 : -5.2) + curve, bladeLen, -1.5 + curve * 0.7);
    ctx.lineTo(bladeLen - 14, (isPeiXiao ? 4.8 : 3.8) + curve * 0.7);
    ctx.quadraticCurveTo(bladeLen * 0.52, (isPeiXiao ? 4.2 : 3.4) + curve, 6, isPeiXiao ? 3.8 : 3.2);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = hotGlow && !silhouetteOnly ? '#c42c1a' : INK.CHAR;
    ctx.lineWidth = isPeiXiao ? 2.8 : 2.4;
    ctx.beginPath();
    ctx.moveTo(6, isPeiXiao ? -4.8 : -3.8);
    ctx.quadraticCurveTo(bladeLen * 0.56, (isPeiXiao ? -6.6 : -5.2) + curve, bladeLen, -1.5 + curve * 0.7);
    ctx.stroke();

    if (!silhouetteOnly) {
      ctx.strokeStyle = hotGlow ? '#ff6234' : (isPeiXiao ? 'rgba(186, 46, 32, 0.72)' : 'rgba(200, 155, 68, 0.62)');
      ctx.lineWidth = isPeiXiao ? 1.8 : 1.4;
      ctx.beginPath();
      ctx.moveTo(12, -1.0);
      ctx.quadraticCurveTo(bladeLen * 0.52, -1.8 + curve, bladeLen - 16, 0.3 + curve * 0.7);
      ctx.stroke();
    }
  }
  if (!silhouetteOnly && flaming) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 118, 42, 0.68)';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(14, -2);
    ctx.quadraticCurveTo(bladeLen * 0.55, -7 + curve + Math.sin(nowS * 2.2) * 3, bladeLen - 4, -2 + curve * 0.7);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 236, 154, 0.85)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(18, -1.5);
    ctx.quadraticCurveTo(bladeLen * 0.55, -5.5 + curve + Math.cos(nowS * 2.6) * 2.5, bladeLen - 6, -1.5 + curve * 0.7);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawBackQuiver(ctx, j, f, sc, silhouetteOnly) {
  ctx.save();
  ctx.translate(j.chest.x - f * 9 * sc, j.chest.y + 4 * sc);
  ctx.rotate(-f * 0.42);
  // 箭筒本体
  ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#4d3724';
  ctx.strokeStyle = INK.CHAR;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-4.5 * sc, -18 * sc, 9 * sc, 28 * sc, 2.5);
  ctx.fill();
  ctx.stroke();
  // 露出的三支白羽箭尾
  if (!silhouetteOnly) {
    for (const ox of [-2.4, 0, 2.4]) {
      ctx.strokeStyle = '#d6cab4';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(ox * sc, -18 * sc);
      ctx.lineTo(ox * sc * 1.3, -27 * sc);
      ctx.stroke();
      ctx.fillStyle = ox === 0 ? '#b82c20' : '#efe3c6';
      ctx.beginPath();
      ctx.ellipse(ox * sc * 1.3, -26 * sc, 2.1 * sc, 3.6 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawWarBow(ctx, w, f, sc, { silhouetteOnly, fiery = false } = {}) {
  const pull = clamp(w.bowPull || 0, 0, 1);
  const gx = w.gripPos.x;
  const gy = w.gripPos.y;
  const ang = w.angle;
  const bowH = 30 * sc;
  const flex = pull * 8.5 * sc;

  ctx.save();
  ctx.translate(gx, gy);
  ctx.rotate(ang);

  const topTip = { x: -7 * sc - flex, y: -bowH };
  const botTip = { x: -7 * sc - flex, y:  bowH };
  const pullBack = -8 * sc - pull * 26 * sc;
  const nock = { x: pullBack, y: 0 };

  // 弓弦
  ctx.strokeStyle = silhouetteOnly ? INK.CHAR : 'rgba(235, 224, 198, 0.85)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(topTip.x, topTip.y);
  ctx.lineTo(nock.x, nock.y);
  ctx.lineTo(botTip.x, botTip.y);
  ctx.stroke();

  // 反曲角弓弓臂
  ctx.strokeStyle = silhouetteOnly ? INK.CHAR : '#3c2a1b';
  ctx.lineWidth = 4.2 * sc;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(topTip.x, topTip.y);
  ctx.quadraticCurveTo(9 * sc, -bowH * 0.45, 2 * sc, 0);
  ctx.quadraticCurveTo(9 * sc,  bowH * 0.45, botTip.x, botTip.y);
  ctx.stroke();

  ctx.strokeStyle = silhouetteOnly ? INK.CHAR : '#c49454';
  ctx.lineWidth = 1.4 * sc;
  ctx.stroke();
  if (!silhouetteOnly) {
    ctx.fillStyle = '#742d21';
    ctx.fillRect(-.5 * sc, -6 * sc, 5 * sc, 12 * sc);
    ctx.fillStyle = '#e8c681';
    for (let i = -2; i <= 2; i++) ctx.fillRect(-.5 * sc, i * 2.6 * sc, 5 * sc, sc);
  }

  // 搭在弦上的羽箭（拉弓时显露，火箭带赤金火簇！）
  if (pull > 0.14) {
    const tipX = pullBack + 44 * sc;
    ctx.strokeStyle = INK.CHAR;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(nock.x, 0);
    ctx.lineTo(tipX, 0);
    ctx.stroke();

    ctx.fillStyle = silhouetteOnly ? INK.CHAR : (fiery ? '#ff6430' : '#f4ecd8');
    ctx.beginPath();
    ctx.moveTo(tipX + 7 * sc, 0);
    ctx.lineTo(tipX - 2 * sc, -3.4 * sc);
    ctx.lineTo(tipX - 2 * sc,  3.4 * sc);
    ctx.closePath();
    ctx.fill();

    if (fiery && !silhouetteOnly) {
      const fl = 0.75 + Math.sin(performance.now() * 0.035) * 0.25;
      const g = ctx.createRadialGradient(tipX + 3, 0, 1, tipX + 3, 0, 14 * fl);
      g.addColorStop(0, 'rgba(255, 232, 148, 0.95)');
      g.addColorStop(0.5, 'rgba(232, 76, 34, 0.65)');
      g.addColorStop(1, 'rgba(232, 76, 34, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(tipX + 3, 0, 14 * fl, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

function drawChainHookWeapon(ctx, w, f, sc, { silhouetteOnly } = {}) {
  ctx.save();
  ctx.translate(w.gripPos.x, w.gripPos.y);
  ctx.rotate(w.angle);
  if (!silhouetteOnly) ctx.scale(1, f);
  if (silhouetteOnly || !paintRelic(ctx, 'hook', -14 * sc, 68 * sc, 24 * sc)) {
    if (!silhouetteOnly) ctx.scale(1, f);
    ctx.fillStyle = INK.CHAR;
    ctx.fillRect(-14 * sc, -2.5 * sc, 24 * sc, 5 * sc);
    ctx.strokeStyle = silhouetteOnly ? INK.CHAR : '#c6ccd2';
    ctx.lineWidth = 3.2 * sc;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(8 * sc, 0);
    ctx.lineTo(38 * sc, -1 * sc);
    ctx.quadraticCurveTo(56 * sc, -3 * sc, 52 * sc, f * 15 * sc);
    ctx.quadraticCurveTo(46 * sc, f * 22 * sc, 36 * sc, f * 12 * sc);
    ctx.stroke();
  }
  ctx.restore();
}

function drawTwinDaggers(ctx, j, f, sc, { silhouetteOnly, unblockable = false, phase2 = false } = {}) {
  const nowS = typeof performance !== 'undefined' ? performance.now() * 0.01 : 0;
  const drawSingle = (pos, ang, isOffhand) => {
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(ang);
    ctx.fillStyle = INK.CHAR;
    ctx.beginPath(); ctx.roundRect(-12 * sc, -2.2 * sc, 14 * sc, 4.4 * sc, 1.5); ctx.fill();
    if (!silhouetteOnly) {
      ctx.strokeStyle = '#c83428';
      ctx.lineWidth = 1.6 * sc;
      ctx.beginPath();
      ctx.moveTo(-12 * sc, 0);
      ctx.quadraticCurveTo(-19 * sc, Math.sin(nowS + (isOffhand ? 1.8 : 0)) * 5 * sc, -24 * sc, Math.cos(nowS) * 4 * sc);
      ctx.stroke();
      ctx.fillStyle = '#c83428';
      ctx.fillRect(1 * sc, -5.2 * sc, 2.8 * sc, 10.4 * sc);
    }
    if (!silhouetteOnly && steelReady()) {
      paintSteel(ctx, 'dagger', 52 * sc, 12 * sc, f, sc);
    } else {
      ctx.fillStyle = silhouetteOnly ? INK.CHAR : (unblockable || phase2 ? '#ffe0d4' : '#e4eef0');
      ctx.beginPath();
      ctx.moveTo(3 * sc, -2.8 * sc);
      ctx.quadraticCurveTo(28 * sc, -6.2 * sc, 52 * sc, -1.2 * sc);
      ctx.lineTo(44 * sc, 3.6 * sc);
      ctx.lineTo(38 * sc, 1.4 * sc);
      ctx.quadraticCurveTo(20 * sc, 3.8 * sc, 3 * sc, 2.4 * sc);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = (unblockable || phase2) && !silhouetteOnly ? '#c82b20' : INK.CHAR;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    if (!silhouetteOnly && (phase2 || unblockable)) {
      ctx.strokeStyle = 'rgba(232, 54, 42, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(8 * sc, -1.2 * sc); ctx.quadraticCurveTo(28 * sc, -4.2 * sc, 48 * sc, -1.0 * sc); ctx.stroke();
    }
    ctx.restore();
  };
  drawSingle(j.weapon.gripPos, j.weapon.angle, false);
  drawSingle(j.handFar, j.weapon.angle + f * 0.42 + Math.PI * 0.85, true);
}

function drawSteleShieldWeapon(ctx, w, enemy, f, sc, { silhouetteOnly } = {}) {
  if (!enemy.steleIntact) {
    ctx.save();
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#c83426';
    ctx.beginPath(); ctx.arc(w.gripPos.x, w.gripPos.y, 7.5 * sc, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.translate(w.gripPos.x, w.gripPos.y);
  ctx.rotate(w.angle);
  const grad = ctx.createLinearGradient(-10 * sc, -16 * sc, 78 * sc, 16 * sc);
  if (silhouetteOnly) {
    grad.addColorStop(0, INK.CHAR); grad.addColorStop(1, INK.CHAR);
  } else {
    grad.addColorStop(0, '#625a50');
    grad.addColorStop(0.55, '#3b352e');
    grad.addColorStop(1, '#1e1a16');
  }
  ctx.fillStyle = grad;
  ctx.strokeStyle = INK.CHAR;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-14 * sc, -15 * sc);
  ctx.lineTo(74 * sc, -13 * sc);
  ctx.lineTo(82 * sc, 0);
  ctx.lineTo(74 * sc, 13 * sc);
  ctx.lineTo(-14 * sc, 15 * sc);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (!silhouetteOnly) {
    ctx.strokeStyle = enemy.steleHp === 1 ? 'rgba(248, 202, 92, 0.85)' : 'rgba(226, 214, 190, 0.24)';
    ctx.lineWidth = enemy.steleHp === 1 ? 2.2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(8 * sc, -8 * sc); ctx.lineTo(44 * sc, 4 * sc); ctx.lineTo(66 * sc, -5 * sc);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBrokenInkSword(ctx, w, enemy, f, sc, { silhouetteOnly, unblockable = false } = {}) {
  ctx.save();
  ctx.translate(w.gripPos.x, w.gripPos.y);
  ctx.rotate(w.angle);
  if (!silhouetteOnly && steelReady()) {
    // Clip the jade jian at the original fracture. Phase two extends it separately.
    ctx.save();
    ctx.scale(sc, sc);
    ctx.beginPath();
    ctx.moveTo(-20, -12);
    ctx.lineTo(48, -12);
    ctx.lineTo(48, -2.4);
    ctx.lineTo(42, .5);
    ctx.lineTo(50, 2.8);
    ctx.lineTo(50, 12);
    ctx.lineTo(-20, 12);
    ctx.closePath();
    ctx.clip();
    paintSteel(ctx, 'jade', 80, 18, f);
    ctx.restore();
  } else {
    ctx.fillStyle = INK.CHAR;
    ctx.fillRect(-18 * sc, -2.5 * sc, 20 * sc, 5 * sc);
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#c8b48a';
    ctx.fillRect(0, -8 * sc, 3.6 * sc, 16 * sc);

    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#e6eef4';
    ctx.beginPath();
    ctx.moveTo(3 * sc, -3.2 * sc);
    ctx.lineTo(48 * sc, -2.4 * sc);
    ctx.lineTo(42 * sc, 0.5 * sc);
    ctx.lineTo(50 * sc, 2.8 * sc);
    ctx.lineTo(3 * sc, 3.2 * sc);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK.CHAR;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  if (!silhouetteOnly) {
    const tS = typeof performance !== 'undefined' ? performance.now() * 0.008 : 0;
    ctx.strokeStyle = enemy.phase2 ? '#b6ecff' : '#d6dfe6';
    ctx.lineWidth = 1.6 * sc;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-18 * sc, 0);
    ctx.quadraticCurveTo(-26 * sc, Math.sin(tS) * 5 * sc, -33 * sc, Math.cos(tS * 1.2) * 4 * sc);
    ctx.stroke();
  }
  if (enemy.phase2 && !silhouetteOnly) {
    const tI = typeof performance !== 'undefined' ? performance.now() * 0.014 : 0;
    const wob = Math.sin(tI) * 2.2 * sc;
    const extGrad = ctx.createLinearGradient(40 * sc, 0, 118 * sc, 0);
    extGrad.addColorStop(0, 'rgba(22, 30, 38, 0.95)');
    extGrad.addColorStop(0.55, unblockable ? 'rgba(218, 52, 40, 0.90)' : 'rgba(66, 134, 166, 0.88)');
    extGrad.addColorStop(0.88, unblockable ? 'rgba(255, 206, 146, 0.72)' : 'rgba(212, 246, 255, 0.78)');
    extGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = extGrad;
    ctx.beginPath();
    ctx.moveTo(40 * sc, -4.4 * sc);
    ctx.quadraticCurveTo(76 * sc, -6.2 * sc + wob, 118 * sc, wob * 0.4);
    ctx.quadraticCurveTo(76 * sc, 6.2 * sc - wob, 40 * sc, 4.4 * sc);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = unblockable ? 'rgba(255, 232, 186, 0.92)' : 'rgba(226, 250, 255, 0.88)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(44 * sc, 0);
    ctx.quadraticCurveTo(80 * sc, wob * 0.6, 112 * sc, wob * 0.25);
    ctx.stroke();
  }
  ctx.restore();
}

function drawIronTowerShield(ctx, pos, enemy, f, sc, { silhouetteOnly } = {}) {
  if (!enemy.shieldIntact) return;
  ctx.save();
  ctx.translate(pos.x + f * 8 * sc, pos.y + 4 * sc);
  const w = 18 * sc, h = 44 * sc;
  const g = ctx.createLinearGradient(-w, -h * 0.5, w, h * 0.5);
  if (silhouetteOnly) {
    g.addColorStop(0, INK.CHAR); g.addColorStop(1, INK.CHAR);
  } else {
    g.addColorStop(0, '#504b46');
    g.addColorStop(0.55, '#2b2825');
    g.addColorStop(1, '#151311');
  }
  ctx.fillStyle = g;
  ctx.strokeStyle = INK.CHAR;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-w * 0.7, -h * 0.52);
  ctx.lineTo(w * 0.8, -h * 0.46);
  ctx.lineTo(w * 0.85, h * 0.42);
  ctx.lineTo(0, h * 0.56);
  ctx.lineTo(-w * 0.75, h * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (!silhouetteOnly) {
    const isBracing = Boolean(enemy.combat && enemy.combat.activeMove && enemy.combat.activeMove.isBastionBrace);
    const dmgStage = enemy.archetype === 'yantuo' ? Math.max(0, 4 - (enemy.shieldHp || 0)) : Math.max(0, 2 - (enemy.shieldHp || 0));
    ctx.strokeStyle = enemy.shieldHp <= 1 ? 'rgba(255, 132, 48, 0.95)' : (isBracing ? 'rgba(255, 222, 128, 0.86)' : 'rgba(218, 178, 102, 0.48)');
    ctx.lineWidth = enemy.shieldHp <= 1 ? 2.4 : (isBracing ? 2.0 : 1.4);
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.36); ctx.lineTo(0, h * 0.36);
    ctx.moveTo(-w * 0.45, 0); ctx.lineTo(w * 0.45, 0);
    ctx.stroke();
    paintShield(ctx, w, h, enemy.archetype === 'yantuo');
    // 盾甲受损裂纹（反抽火雷轰裂后盾面绽放焦橙热纹，直觉反馈破盾进度！）
    if (dmgStage >= 1) {
      ctx.strokeStyle = dmgStage >= 3 ? 'rgba(255, 152, 54, 0.94)' : 'rgba(232, 108, 42, 0.72)';
      ctx.lineWidth = dmgStage >= 3 ? 2.1 : 1.5;
      ctx.beginPath();
      ctx.moveTo(-w * 0.42, -h * 0.24); ctx.lineTo(0, -h * 0.05); ctx.lineTo(w * 0.36, -h * 0.16);
      if (dmgStage >= 2) {
        ctx.moveTo(0, -h * 0.05); ctx.lineTo(-w * 0.28, h * 0.24); ctx.lineTo(w * 0.22, h * 0.34);
      }
      ctx.stroke();
    }
    if (isBracing) {
      // 铁壁固守竖向盾气铁芒（非圆形！）
      ctx.strokeStyle = 'rgba(255, 224, 138, 0.72)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(w * 1.05, -h * 0.56); ctx.lineTo(w * 1.05, h * 0.52);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawBombSatchelWeapon(ctx, j, f, sc, { silhouetteOnly } = {}) {
  ctx.save();
  ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#3a2c1e';
  ctx.strokeStyle = INK.CHAR;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(j.chest.x - f * 18 * sc, j.chest.y - 10 * sc, 14 * sc, 24 * sc, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = INK.CHAR;
  ctx.beginPath();
  ctx.arc(j.handNear.x, j.handNear.y, 7.2 * sc, 0, Math.PI * 2);
  ctx.fill();
  if (!silhouetteOnly) {
    const p = 0.65 + Math.sin(performance.now() * 0.025) * 0.35;
    ctx.fillStyle = '#ff9838';
    ctx.beginPath(); ctx.arc(j.handNear.x + f * 5, j.handNear.y - 6, 3.6 * p, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff4be';
    ctx.beginPath(); ctx.arc(j.handNear.x + f * 5, j.handNear.y - 6, 1.8 * p, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/** 绘制赤苇娘子专属 9 节物理朱砂水墨红绸飘带（宽窄收锋 + 焦墨朱红渐变 + 飞白丝纹） */
function drawChiweiVeilRibbon(ctx, chain, isPhase2, silhouetteOnly) {
  if (!chain || !chain.nodes || chain.nodes.length < 3) return;
  const nodes = chain.nodes;
  const leftPts = [];
  const rightPts = [];
  for (let i = 0; i < nodes.length; i++) {
    const prev = nodes[Math.max(0, i - 1)];
    const next = nodes[Math.min(nodes.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const u = i / (nodes.length - 1);
    const halfW = (2.4 + Math.sin(u * Math.PI * 0.90) * 5.2) * (1 - u * 0.42);
    leftPts.push([nodes[i].x + nx * halfW, nodes[i].y + ny * halfW]);
    rightPts.push([nodes[i].x - nx * halfW, nodes[i].y - ny * halfW]);
  }
  const head = nodes[0];
  const tail = nodes[nodes.length - 1];
  ctx.save();
  if (silhouetteOnly) {
    ctx.fillStyle = INK.CHAR;
  } else {
    const g = ctx.createLinearGradient(head.x, head.y, tail.x, tail.y);
    g.addColorStop(0, isPhase2 ? 'rgba(224, 42, 32, 0.92)' : 'rgba(186, 38, 30, 0.88)');
    g.addColorStop(0.55, isPhase2 ? 'rgba(164, 24, 22, 0.80)' : 'rgba(128, 24, 24, 0.72)');
    g.addColorStop(0.88, 'rgba(36, 18, 18, 0.48)');
    g.addColorStop(1, 'rgba(24, 14, 14, 0.05)');
    ctx.fillStyle = g;
  }
  ctx.beginPath();
  ctx.moveTo(leftPts[0][0], leftPts[0][1]);
  for (let i = 1; i < leftPts.length; i++) ctx.lineTo(leftPts[i][0], leftPts[i][1]);
  for (let i = rightPts.length - 1; i >= 0; i--) ctx.lineTo(rightPts[i][0], rightPts[i][1]);
  ctx.closePath();
  ctx.fill();
  if (!silhouetteOnly) {
    ctx.strokeStyle = isPhase2 ? 'rgba(255, 198, 146, 0.56)' : 'rgba(244, 182, 162, 0.42)';
    ctx.lineWidth = 0.95;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(leftPts[0][0], leftPts[0][1]);
    for (let i = 1; i < leftPts.length - 1; i++) ctx.lineTo(leftPts[i][0], leftPts[i][1]);
    ctx.stroke();
  }
  ctx.restore();
}

function drawEnemyHeadgear(ctx, j, enemy, silhouetteOnly) {
  const f = j.paintSign || enemy.faceSign;
  const sc = enemy.scale;
  const arch = enemy.archetype;
  const backBlend = j.backBlend || 0;
  const vBlend = j.verticalBlend || 0;

  // 飘带/战缨（赤苇娘子改用双股 9 节水墨红绸飘带，更飘逸写意！）
  if (arch === 'chiwei') {
    drawChiweiVeilRibbon(ctx, enemy.veilRibbonL, Boolean(enemy.phase2), silhouetteOnly);
    drawChiweiVeilRibbon(ctx, enemy.veilRibbonR, Boolean(enemy.phase2), silhouetteOnly);
  } else if (arch === 'shen') {
    // 沈孤鸿垂发老者：头部锚定双层披肩水墨长银发（严格有界 <= 42*sc，零拉丝、柔顺垂落肩背！）
    const tH = performance.now() * 0.0042;
    const hSway = clamp((enemy.shenHairSway || (-f * 12)) + Math.sin(tH * 1.3) * 3.8, -26, 26);
    const dirBack = hSway === 0 ? -f : Math.sign(hSway);
    const reachX = clamp(hSway * 1.15 - f * 12, -36, 36) * sc;
    const hx = j.head.x;
    const hy = j.head.y;
    ctx.save();
    // 下层银灰厚发缕（披肩垂落至背脊中部）
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#b4c2ca';
    ctx.strokeStyle = '#1b2024';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(hx - f * 4 * sc, hy - 3 * sc);
    ctx.quadraticCurveTo(hx + reachX * 0.55 - f * 8 * sc, hy + 12 * sc, hx + reachX * 0.92 - f * 5 * sc, hy + 30 * sc);
    ctx.quadraticCurveTo(hx + reachX * 0.45 - f * 11 * sc, hy + 24 * sc, hx - f * 9 * sc, hy + 7 * sc);
    ctx.closePath();
    ctx.fill();
    if (!silhouetteOnly) ctx.stroke();

    // 上层雪白长发飘丝（随崖风轻扬，优雅收锋）
    const tipX = hx + reachX * 1.08 - f * 7 * sc;
    const tipY = hy + (19 + Math.cos(tH * 1.5) * 2.5) * sc;
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#f2f6f8';
    ctx.beginPath();
    ctx.moveTo(hx - f * 2 * sc, hy - 6 * sc);
    ctx.quadraticCurveTo(hx + reachX * 0.58 - f * 5 * sc, hy - 2 * sc, tipX, tipY);
    ctx.quadraticCurveTo(hx + reachX * 0.52 - f * 9 * sc, hy + 14 * sc, hx - f * 8 * sc, hy + 5 * sc);
    ctx.closePath();
    ctx.fill();
    if (!silhouetteOnly) {
      ctx.strokeStyle = 'rgba(26, 32, 38, 0.72)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      // 内部 2 笔细发丝墨线
      ctx.strokeStyle = 'rgba(42, 54, 64, 0.42)';
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(hx - f * 4 * sc, hy - 2 * sc);
      ctx.quadraticCurveTo(hx + reachX * 0.5 - f * 6 * sc, hy + 5 * sc, tipX - dirBack * 4 * sc, tipY - 2 * sc);
      ctx.stroke();
    }
    ctx.restore();
  } else {
    drawCalligraphicRibbon(ctx, enemy.plume.nodes, {
      wStart: (arch === 'general' ? 7.5 : 4.8) * sc,
      wMid:   (arch === 'general' ? 9.2 : 5.4) * sc,
      wEnd: 0.9,
      fillStyle: silhouetteOnly ? INK.CHAR : (arch === 'general' ? '#9c231b' : arch === 'spearman' ? '#7a251d' : '#6e5236'),
      wobble: 0.35, dryStreaks: silhouetteOnly ? 0 : 1,
    });
  }

  const tilt = f * (0.07 + enemy.leanAngle * 0.35 + (enemy.headNod || 0)) * (1 - vBlend * 0.85);
  if (!silhouetteOnly && !enemy.isFlameMinion && !(arch === 'monolith' && enemy.berserkMode) &&
      paintHead(ctx, j, arch, f, sc, tilt)) return;

  ctx.save();
  ctx.translate(j.head.x, j.head.y);
  ctx.rotate(tilt);

  if (enemy.isFlameMinion) {
    // 焦焰火卒：焦炭黑铁面首 + 熔岩炽目 + 柔羽火晕（一眼区别于普通兵卒，零三角形！）
    const tF = performance.now() * 0.01;
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#1c1210';
    ctx.strokeStyle = silhouetteOnly ? INK.CHAR : '#ff7a28';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(0, 1.2 * sc, 8.2 * sc, 8.8 * sc, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (!silhouetteOnly) {
      const hg = ctx.createRadialGradient(0, -6 * sc, 2, 0, -9 * sc, 16 * sc);
      hg.addColorStop(0, 'rgba(255, 232, 146, 0.92)');
      hg.addColorStop(0.5, 'rgba(242, 92, 24, 0.72)');
      hg.addColorStop(1, 'rgba(180, 28, 12, 0)');
      ctx.fillStyle = hg;
      ctx.beginPath(); ctx.arc(0, -8 * sc + Math.sin(tF) * 1.5, 15 * sc, 0, Math.PI * 2); ctx.fill();
      if (backBlend <= 0.45) {
        ctx.fillStyle = '#fff0a6';
        ctx.beginPath(); ctx.ellipse(f * 3.8 * sc, 0.5 * sc, 2.4 * sc, 1.2 * sc, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
    return;
  }

  if (arch === 'shieldman') {
    ctx.fillStyle = INK.CHAR;
    ctx.beginPath(); ctx.ellipse(0, 1.5 * sc, 9.8 * sc, 10.2 * sc, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#3e3a36';
    ctx.strokeStyle = INK.CHAR; ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-14 * sc, -2 * sc);
    ctx.quadraticCurveTo(0, -21 * sc, 14 * sc, -2 * sc);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
    return;
  }

  if (arch === 'bomber') {
    ctx.fillStyle = INK.CHAR;
    ctx.beginPath(); ctx.ellipse(0, 1.5 * sc, 8.8 * sc, 9.2 * sc, 0, 0, Math.PI * 2); ctx.fill();
    if (!silhouetteOnly) {
      ctx.fillStyle = '#5a4636';
      ctx.beginPath(); ctx.ellipse(0, -5 * sc, 10.5 * sc, 6.2 * sc, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c83a24';
      ctx.fillRect(-9 * sc, -3 * sc, 18 * sc, 2.8 * sc);
    }
    ctx.restore();
    return;
  }

  if (arch === 'xiewujiu') {
    // 玄墨大都督 · 谢无咎专属紫金束发高冠 + 血玉金箍！
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#e6d8c6';
    ctx.strokeStyle = '#141016';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(0, 1.8 * sc, 8.6 * sc, 9.4 * sc, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK.CHAR;
    ctx.beginPath(); ctx.arc(0, -2.0 * sc, 9.0 * sc, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : (enemy.phase3 ? '#4c1420' : '#24192d');
    ctx.strokeStyle = silhouetteOnly ? INK.CHAR : (enemy.phase3 ? '#ff624c' : '#d8ad52');
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-10.5 * sc, -6 * sc);
    ctx.lineTo(-7.2 * sc, -23 * sc);
    ctx.lineTo(0, -28 * sc);
    ctx.lineTo(7.2 * sc, -23 * sc);
    ctx.lineTo(10.5 * sc, -6 * sc);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    if (!silhouetteOnly) {
      ctx.strokeStyle = enemy.phase3 ? '#ff5846' : '#e4b85c';
      ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(-9.5 * sc, -6.5 * sc); ctx.lineTo(9.5 * sc, -6.5 * sc); ctx.stroke();
      ctx.fillStyle = enemy.phase3 ? '#ff3c46' : '#c83428';
      ctx.beginPath(); ctx.arc(0, -14 * sc, 2.8 * sc, 0, Math.PI * 2); ctx.fill();
      if (backBlend <= 0.45) {
        ctx.fillStyle = enemy.phase3 ? '#ff5442' : '#d8b468';
        ctx.beginPath(); ctx.ellipse(f * 3.8 * sc, 0.8 * sc, 2.2 * sc, 1.0 * sc, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
    return;
  }

  if (arch === 'yantuo') {
    ctx.fillStyle = INK.CHAR;
    ctx.beginPath(); ctx.ellipse(0, 2 * sc, 10.4 * sc, 10.8 * sc, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : (enemy.phase2 ? '#5c261c' : '#4a3d32');
    ctx.strokeStyle = INK.CHAR; ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-17 * sc, -2 * sc);
    ctx.quadraticCurveTo(-14 * sc, -22 * sc, 0, -27 * sc);
    ctx.quadraticCurveTo(14 * sc, -22 * sc, 17 * sc, -2 * sc);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    if (!silhouetteOnly) {
      ctx.fillStyle = enemy.phase2 ? '#ff7438' : INK.GOLD;
      ctx.beginPath(); ctx.arc(0, -26 * sc, 3.6 * sc, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (arch === 'monolith') {
    ctx.fillStyle = INK.CHAR;
    ctx.beginPath(); ctx.ellipse(0, 1.5 * sc, 10.2 * sc, 10.6 * sc, 0, 0, Math.PI * 2); ctx.fill();
    if (!silhouetteOnly) {
      ctx.fillStyle = enemy.berserkMode ? '#c83424' : '#7a7268';
      ctx.fillRect(-10.5 * sc, -6.5 * sc, 21 * sc, 3.6 * sc);
    }
    ctx.restore();
    return;
  }

  if (arch === 'shen') {
    // 垂发白须剑宗老者头面：清癯面容 + 焦墨线描 + 霜白鬓发与道髻 + 垂胸飘动长白须！
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#efe5d6';
    ctx.strokeStyle = '#1b2024';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(0, 1.4 * sc, 8.8 * sc, 9.6 * sc, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // 披拂额际与两鬓的雪白长发顶冠 + 高束白发道髻
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#f2f6f8';
    ctx.beginPath();
    ctx.moveTo(-9.2 * sc, 1.5 * sc);
    ctx.quadraticCurveTo(-10.5 * sc, -9.5 * sc, 0, -11.2 * sc);
    ctx.quadraticCurveTo(10.2 * sc, -9.5 * sc, 8.8 * sc, 0.5 * sc);
    ctx.quadraticCurveTo(2 * sc, -4.5 * sc, -9.2 * sc, 1.5 * sc);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // 头顶白发道髻 + 乌木发环 + 青玉长簪
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#eef3f6';
    ctx.beginPath(); ctx.ellipse(-f * 1.0 * sc, -13.2 * sc, 5.4 * sc, 4.6 * sc, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (!silhouetteOnly) {
      ctx.fillStyle = '#242c32';
      ctx.fillRect(-4.6 * sc - f * 1.0 * sc, -10.8 * sc, 9.2 * sc, 2.8 * sc);
      ctx.strokeStyle = '#242c32';
      ctx.lineWidth = 1.9;
      ctx.beginPath(); ctx.moveTo(-12.5 * sc, -13.2 * sc); ctx.lineTo(11.5 * sc, -13.8 * sc); ctx.stroke();

      if (backBlend <= 0.45) {
        // 银白长寿眉 + 凌厉冷目 + 颌下短髭
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(f * 1.2 * sc, -1.6 * sc); ctx.lineTo(f * 7.8 * sc, -2.4 * sc); ctx.stroke();
        ctx.strokeStyle = '#1b2024';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(f * 2.2 * sc, 0.2 * sc); ctx.lineTo(f * 6.8 * sc, 0.4 * sc); ctx.stroke();
        // 两侧垂颊霜鬓
        ctx.strokeStyle = '#e8eff2';
        ctx.lineWidth = 2.6 * sc;
        ctx.beginPath(); ctx.moveTo(-f * 5.8 * sc, -1 * sc); ctx.lineTo(-f * 7.2 * sc, 9 * sc); ctx.stroke();
      }
    }
    ctx.restore();

    // 垂胸长白须（头部锚定贝塞尔水墨须缕，硬锁长度 <= 22*sc，永不拉丝穿地！）
    if (backBlend <= 0.48) {
      const tB = performance.now() * 0.0046;
      const bSw = clamp((enemy.shenBeardSway || 0) + Math.sin(tB * 1.4) * 2.0, -10, 10) * sc;
      const bx0 = j.head.x + f * 3.5 * sc;
      const by0 = j.head.y + 5.8 * sc;
      const bTipX = bx0 + bSw + f * 1.2 * sc;
      const bTipY = by0 + 19.5 * sc;
      ctx.save();
      ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#f4f7f9';
      ctx.strokeStyle = '#1b2024';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(bx0 - f * 3.2 * sc, by0 - 0.5 * sc);
      ctx.quadraticCurveTo(bx0 + f * 3.6 * sc, by0 + 1.5 * sc, bx0 + f * 3.4 * sc, by0 + 4.5 * sc);
      ctx.quadraticCurveTo(bx0 + bSw * 0.55 + f * 3.2 * sc, by0 + 12 * sc, bTipX, bTipY);
      ctx.quadraticCurveTo(bx0 + bSw * 0.45 - f * 3.2 * sc, by0 + 12.5 * sc, bx0 - f * 3.2 * sc, by0 - 0.5 * sc);
      ctx.closePath();
      ctx.fill();
      if (!silhouetteOnly) {
        ctx.stroke();
        ctx.strokeStyle = 'rgba(42, 54, 64, 0.44)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(bx0 + f * 0.5 * sc, by0 + 2 * sc);
        ctx.quadraticCurveTo(bx0 + bSw * 0.5, by0 + 10.5 * sc, bTipX - f * 0.4 * sc, bTipY - 2 * sc);
        ctx.stroke();
      }
      ctx.restore();
    }
    return;
  }

  if (arch === 'chiwei') {
    const tW = typeof performance !== 'undefined' ? performance.now() * 0.0045 : 0;
    const swayL = Math.sin(tW * 1.4) * 3.8 * sc;
    const swayR = Math.cos(tW * 1.6 + 0.8) * 3.4 * sc;
    // 柔润侧颜与墨发轮廓
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#e6d8c4';
    ctx.beginPath(); ctx.ellipse(0, 1.2 * sc, 6.4 * sc, 7.2 * sc, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = INK.CHAR;
    ctx.beginPath(); ctx.arc(0, -1.5 * sc, 6.8 * sc, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();

    // 多层水墨朱砂薄纱垂帘（左右轻分褶皱 + 宣纸晕染透明下摆，彻底告别硬边红梯形！）
    if (!silhouetteOnly) {
      for (const [side, sw, al] of [[-1, swayL, 0.72], [1, swayR, 0.64]]) {
        const vg = ctx.createLinearGradient(0, -2 * sc, 0, 26 * sc);
        vg.addColorStop(0, enemy.phase2 ? `rgba(218, 38, 30, ${al})` : `rgba(176, 36, 30, ${al})`);
        vg.addColorStop(0.58, `rgba(124, 22, 22, ${(al * 0.56).toFixed(2)})`);
        vg.addColorStop(1, 'rgba(64, 14, 16, 0)');
        ctx.fillStyle = vg;
        ctx.beginPath();
        ctx.moveTo(side * 2 * sc, 1 * sc);
        ctx.quadraticCurveTo(side * 16 * sc, 2 * sc, side * 27 * sc, -3 * sc);
        ctx.quadraticCurveTo(side * 26 * sc + sw, 12 * sc, side * 20 * sc + sw * 1.2, 24 * sc);
        ctx.quadraticCurveTo(side * 9 * sc + sw * 0.5, 27 * sc, side * 1 * sc + sw * 0.25, 21 * sc);
        ctx.closePath();
        ctx.fill();
      }
      // 纱后冷冽眸光（迎战/二境透出幽微红玉亮芒）
      if (backBlend <= 0.45 && (enemy.phase2 || enemy.alertState === 'combat')) {
        ctx.fillStyle = enemy.phase2 ? 'rgba(255, 124, 88, 0.94)' : 'rgba(232, 250, 242, 0.84)';
        ctx.beginPath(); ctx.ellipse(f * 3.6 * sc, 2.0 * sc, 2.4 * sc, 1.0 * sc, 0, 0, Math.PI * 2); ctx.fill();
      }
    }

    // 宽檐玄竹笠（优雅微翘笠檐 + 细腻放射竹篾纹理 + 焦墨红结顶）
    const hatG = ctx.createLinearGradient(-28 * sc, -18 * sc, 28 * sc, 0);
    if (silhouetteOnly) {
      hatG.addColorStop(0, INK.CHAR); hatG.addColorStop(1, INK.CHAR);
    } else {
      hatG.addColorStop(0, '#3a2c24');
      hatG.addColorStop(0.45, '#221916');
      hatG.addColorStop(1, '#140f0d');
    }
    ctx.fillStyle = hatG;
    ctx.beginPath();
    ctx.moveTo(-31 * sc, -3 * sc);
    ctx.quadraticCurveTo(-15 * sc, -11 * sc, 0, -21 * sc);
    ctx.quadraticCurveTo(15 * sc, -11 * sc, 31 * sc, -3 * sc);
    ctx.quadraticCurveTo(0, (backBlend > 0.45 ? 10 : 4.2) * sc, -31 * sc, -3 * sc);
    ctx.closePath();
    ctx.fill();
    if (!silhouetteOnly) {
      // 细腻竹篾弧线与暖金笠缘高光
      ctx.strokeStyle = 'rgba(218, 186, 134, 0.36)';
      ctx.lineWidth = 1.05;
      for (const rx of [-18, -9, 9, 18]) {
        ctx.beginPath();
        ctx.moveTo(0, -20 * sc);
        ctx.quadraticCurveTo(rx * 0.55 * sc, -10 * sc, rx * sc, -2 * sc);
        ctx.stroke();
      }
      ctx.strokeStyle = enemy.phase2 ? 'rgba(232, 68, 48, 0.78)' : 'rgba(186, 46, 36, 0.65)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-29 * sc, -3 * sc);
      ctx.quadraticCurveTo(0, 3.6 * sc, 29 * sc, -3 * sc);
      ctx.stroke();
      // 笠顶朱砂苇结
      ctx.fillStyle = enemy.phase2 ? '#ff5840' : '#c83428';
      ctx.beginPath(); ctx.arc(0, -21 * sc, 3.2 * sc, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (arch === 'liuqinglan') {
    const tL = typeof performance !== 'undefined' ? performance.now() * 0.0046 : 0;
    const swL = Math.sin(tL * 1.5) * 3.4 * sc;
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#eadcc8';
    ctx.beginPath(); ctx.ellipse(0, 1.2 * sc, 6.4 * sc, 7.2 * sc, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = INK.CHAR;
    ctx.beginPath(); ctx.arc(0, -1.8 * sc, 6.9 * sc, Math.PI * 0.9, Math.PI * 2.1); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-f * 2 * sc, -10.5 * sc, 5.2 * sc, 4.4 * sc, -f * 0.15, 0, Math.PI * 2); ctx.fill();
    if (!silhouetteOnly) {
      ctx.strokeStyle = enemy.phase2 ? '#8cf8cc' : '#4ec496';
      ctx.lineWidth = 2.1 * sc;
      ctx.beginPath(); ctx.moveTo(-12 * sc, -14 * sc); ctx.lineTo(12 * sc, -8.5 * sc); ctx.stroke();
      ctx.fillStyle = enemy.phase2 ? '#a8ffdc' : '#6ae0b2';
      ctx.beginPath(); ctx.arc(12 * sc, -8.5 * sc, 2.8 * sc, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = enemy.phase2 ? 'rgba(118, 244, 188, 0.78)' : 'rgba(72, 168, 128, 0.72)';
      ctx.lineWidth = 2.0 * sc;
      ctx.beginPath();
      ctx.moveTo(-f * 5 * sc, -9 * sc);
      ctx.quadraticCurveTo(-f * 14 * sc + swL, 2 * sc, -f * 18 * sc + swL * 1.3, 18 * sc);
      ctx.stroke();
      if (backBlend <= 0.45 && (enemy.phase2 || enemy.alertState === 'combat')) {
        ctx.fillStyle = enemy.phase2 ? 'rgba(128, 255, 198, 0.96)' : 'rgba(180, 246, 224, 0.85)';
        ctx.beginPath(); ctx.ellipse(f * 3.5 * sc, 2.0 * sc, 2.2 * sc, 1.0 * sc, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
    return;
  }

  // 敕勒长风主 · 呼延朔（零斗笠！）：苍雕双金羽狼皮战冠 + 暗金额环 + 狂风烈目！
  if (arch === 'thunder_halberdier') {
    // 紫电雷台「引雷铜卒」（零斗笠！）：玄铁发髻 + 氧化铜绿避雷额箍 + 静电磁光
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#c6a488';
    ctx.beginPath(); ctx.ellipse(0, 0, 7.6 * sc, 8.2 * sc, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#24222c';
    ctx.beginPath(); ctx.arc(0, -2.5 * sc, 8.2 * sc, Math.PI * 0.92, Math.PI * 2.08); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-f * 2 * sc, -11.5 * sc, 4.4 * sc, 4.8 * sc, 0, 0, Math.PI * 2); ctx.fill();
    if (!silhouetteOnly) {
      ctx.strokeStyle = '#78b09a';
      ctx.lineWidth = 2.6 * sc;
      ctx.beginPath(); ctx.moveTo(-7.5 * sc, -3.5 * sc); ctx.lineTo(7.5 * sc, -3.5 * sc); ctx.stroke();
      ctx.fillStyle = '#c8b4ff';
      ctx.beginPath(); ctx.arc(f * 3 * sc, -3.5 * sc, 2.0 * sc, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    return;
  }
  if (arch === 'magnet_bruiser') {
    // 紫电雷台「磁锤力士」（零斗笠！）：玄铁赤铜双角重盔 + 紫电矿脉护额
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#b89476';
    ctx.beginPath(); ctx.ellipse(0, 1 * sc, 8.8 * sc, 9.0 * sc, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#2e2b38';
    ctx.beginPath();
    ctx.moveTo(-10.5 * sc, -2 * sc); ctx.quadraticCurveTo(-10 * sc, -15 * sc, 0, -17 * sc);
    ctx.quadraticCurveTo(10 * sc, -15 * sc, 10.5 * sc, -2 * sc); ctx.closePath();
    ctx.fill();
    if (!silhouetteOnly) {
      ctx.strokeStyle = '#a46e54';
      ctx.lineWidth = 2.8 * sc;
      ctx.beginPath();
      ctx.moveTo(-8 * sc, -10 * sc); ctx.quadraticCurveTo(-16 * sc, -16 * sc, -13 * sc, -24 * sc);
      ctx.moveTo(8 * sc, -10 * sc); ctx.quadraticCurveTo(16 * sc, -16 * sc, 13 * sc, -24 * sc);
      ctx.stroke();
      ctx.strokeStyle = '#b498ff';
      ctx.lineWidth = 1.6 * sc;
      ctx.beginPath(); ctx.moveTo(-7 * sc, -5 * sc); ctx.lineTo(7 * sc, -5 * sc); ctx.stroke();
    }
    ctx.restore();
    return;
  }
  if (arch === 'thunder_lord') {
    // 九霄伏雷君 · 陆沧霆（零斗笠！）：紫金避雷道冠 + 垂肩玄紫雷纹冠带 + 苍紫电目！
    const tL = typeof performance !== 'undefined' ? performance.now() * 0.0068 : 0;
    const sw = Math.sin(tL) * 4.2 * sc;
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#d4b89c';
    ctx.beginPath(); ctx.ellipse(0, 0.5 * sc, 8.2 * sc, 8.8 * sc, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#1e1928';
    ctx.beginPath(); ctx.arc(0, -2.5 * sc, 8.8 * sc, Math.PI * 0.9, Math.PI * 2.1); ctx.fill();
    // 紫金避雷道冠
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#4c3b68';
    ctx.beginPath();
    ctx.moveTo(-7.5 * sc, -8 * sc); ctx.lineTo(-5 * sc, -22 * sc); ctx.lineTo(0, -27 * sc);
    ctx.lineTo(5 * sc, -22 * sc); ctx.lineTo(7.5 * sc, -8 * sc);
    ctx.closePath();
    ctx.fill();
    if (!silhouetteOnly) {
      ctx.strokeStyle = enemy.phase2 ? '#e2d2ff' : '#c8a056';
      ctx.lineWidth = 2.0 * sc;
      ctx.beginPath(); ctx.moveTo(-6 * sc, -11 * sc); ctx.lineTo(6 * sc, -11 * sc); ctx.stroke();
      ctx.strokeStyle = enemy.phase2 ? 'rgba(202, 174, 255, 0.85)' : 'rgba(136, 114, 198, 0.72)';
      ctx.lineWidth = 2.2 * sc;
      ctx.beginPath();
      ctx.moveTo(-f * 5 * sc, -10 * sc);
      ctx.quadraticCurveTo(-f * 18 * sc + sw, -2 * sc, -f * 26 * sc + sw * 1.4, 16 * sc);
      ctx.stroke();
      if (backBlend <= 0.45 && (enemy.phase2 || enemy.alertState === 'combat')) {
        ctx.fillStyle = enemy.phase2 ? 'rgba(224, 206, 255, 0.98)' : 'rgba(176, 152, 248, 0.88)';
        ctx.beginPath(); ctx.ellipse(f * 3.5 * sc, 1.5 * sc, 2.3 * sc, 1.0 * sc, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
    return;
  }
  if (arch === 'chile_windlord') {
    const tW = typeof performance !== 'undefined' ? performance.now() * 0.007 : 0;
    const fWave = Math.sin(tW + (enemy.x || 0) * 0.02) * (enemy.phase2 ? 5.2 : 2.8) * sc;
    ctx.strokeStyle = silhouetteOnly ? INK.CHAR : '#dfd0a6';
    ctx.lineWidth = 3.2 * sc;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-f * 2 * sc, -12 * sc);
    ctx.quadraticCurveTo(-f * 16 * sc, -28 * sc + fWave * 0.4, -f * 32 * sc, -24 * sc + fWave);
    ctx.moveTo( f * 2 * sc, -13 * sc);
    ctx.quadraticCurveTo(-f * 10 * sc, -32 * sc - fWave * 0.3, -f * 25 * sc, -30 * sc - fWave * 0.6);
    ctx.stroke();
    if (!silhouetteOnly) {
      ctx.strokeStyle = '#c88c32';
      ctx.lineWidth = 1.6 * sc;
      ctx.beginPath();
      ctx.moveTo(-f * 20 * sc, -26 * sc + fWave * 0.7);
      ctx.lineTo(-f * 32 * sc, -24 * sc + fWave);
      ctx.stroke();
    }
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#c29872';
    ctx.strokeStyle = '#18120c';
    ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.ellipse(0, 0, 8.6 * sc, 9.2 * sc, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#3e3024';
    ctx.beginPath();
    ctx.moveTo(-10.5 * sc, -2 * sc);
    ctx.quadraticCurveTo(-11 * sc, -15 * sc, 0, -17 * sc);
    ctx.quadraticCurveTo(11 * sc, -15 * sc, 10.5 * sc, -2 * sc);
    ctx.lineTo(8 * sc, -5 * sc);
    ctx.lineTo(-8 * sc, -5 * sc);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    if (!silhouetteOnly) {
      ctx.strokeStyle = '#d4a44a';
      ctx.lineWidth = 2.6 * sc;
      ctx.beginPath(); ctx.moveTo(-9.5 * sc, -5.5 * sc); ctx.quadraticCurveTo(0, -8.5 * sc, 9.5 * sc, -5.5 * sc); ctx.stroke();
      ctx.fillStyle = enemy.phase2 ? '#ffaa38' : '#f4cf62';
      ctx.beginPath(); ctx.arc(f * 4.8 * sc, -1.0 * sc, 2.0 * sc, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    return;
  }

  // 夯锤重牧（零斗笠！）：宽大卷曲野羊角皮盔 + 厚实毛毡翻领 + 沉稳铜铆额甲！
  if (arch === 'steppe_mauler') {
    ctx.strokeStyle = silhouetteOnly ? INK.CHAR : '#c2ab7e';
    ctx.lineWidth = 4.6 * sc;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-7 * sc, -9 * sc);
    ctx.bezierCurveTo(-18 * sc, -24 * sc, -27 * sc, -14 * sc, -21 * sc, -3 * sc);
    ctx.moveTo( 7 * sc, -9 * sc);
    ctx.bezierCurveTo( 18 * sc, -24 * sc,  27 * sc, -14 * sc,  21 * sc, -3 * sc);
    ctx.stroke();
    if (!silhouetteOnly) {
      ctx.strokeStyle = 'rgba(42, 32, 20, 0.55)';
      ctx.lineWidth = 1.25 * sc;
      ctx.stroke();
    }
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#4a3a2c';
    ctx.strokeStyle = '#18120c';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-11 * sc, 5 * sc);
    ctx.lineTo(-12 * sc, -8 * sc);
    ctx.quadraticCurveTo(0, -16 * sc, 12 * sc, -8 * sc);
    ctx.lineTo(11 * sc, 5 * sc);
    ctx.quadraticCurveTo(0, 8.5 * sc, -11 * sc, 5 * sc);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    if (!silhouetteOnly) {
      ctx.fillStyle = '#9a7a44';
      ctx.fillRect(-2.4 * sc, -11 * sc, 4.8 * sc, 9.5 * sc);
      ctx.strokeStyle = '#bca47c';
      ctx.lineWidth = 3.2 * sc;
      ctx.beginPath(); ctx.moveTo(-11 * sc, 5 * sc); ctx.quadraticCurveTo(0, 9 * sc, 11 * sc, 5 * sc); ctx.stroke();
      ctx.fillStyle = '#ffd262';
      ctx.beginPath(); ctx.arc(f * 4.5 * sc, -2 * sc, 2.0 * sc, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    return;
  }

  // 套索牧猎（零斗笠！）：草原粗狼皮护耳帽 + 褐红毛毡斜肩颈巾 + 盘挂胸侧的牛筋套索圈！
  if (arch === 'lasso_hunter') {
    const tW = typeof performance !== 'undefined' ? performance.now() * 0.0055 : 0;
    const sWave = Math.sin(tW + (enemy.x || 0) * 0.02) * 3.0 * sc;
    if (!silhouetteOnly) {
      ctx.strokeStyle = '#9c3c28';
      ctx.lineWidth = 4.6 * sc;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-f * 4 * sc, 6 * sc);
      ctx.quadraticCurveTo(-f * 16 * sc, 10 * sc + sWave * 0.4, -f * 26 * sc, 16 * sc + sWave);
      ctx.stroke();
      ctx.strokeStyle = '#d4b46c';
      ctx.lineWidth = 2.4 * sc;
      ctx.beginPath(); ctx.ellipse(-f * 6 * sc, 16 * sc, 8.5 * sc, 5.2 * sc, -0.35, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#bf946e';
    ctx.strokeStyle = '#1d1610';
    ctx.lineWidth = 1.25;
    ctx.beginPath(); ctx.ellipse(0, 0, 8.0 * sc, 8.6 * sc, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#524438';
    ctx.strokeStyle = '#1b1510';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(-9.5 * sc, -2 * sc);
    ctx.quadraticCurveTo(-10 * sc, -13 * sc, 0, -14.5 * sc);
    ctx.quadraticCurveTo(10 * sc, -13 * sc, 9.5 * sc, -2 * sc);
    ctx.lineTo(7.5 * sc, -5 * sc);
    ctx.lineTo(-7.5 * sc, -5 * sc);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    if (!silhouetteOnly) {
      ctx.strokeStyle = '#b4a690';
      ctx.lineWidth = 2.6 * sc;
      ctx.beginPath(); ctx.moveTo(-8.5 * sc, -4.5 * sc); ctx.quadraticCurveTo(0, -7.2 * sc, 8.5 * sc, -4.5 * sc); ctx.stroke();
      ctx.fillStyle = '#f2c852';
      ctx.beginPath(); ctx.arc(f * 4.6 * sc, -0.8 * sc, 1.7 * sc, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    return;
  }

  // 牧野风斥候（零斗笠！）：草原游牧兽骨额带 + 飞扬粗麻辫发 + 琥珀鹰瞳 + 侧插雕翎！
  if (arch === 'steppe_scout') {
    const tHair = typeof performance !== 'undefined' ? performance.now() * 0.006 : 0;
    const hWave = Math.sin(tHair + (enemy.x || 0) * 0.02) * 3.2 * sc;
    // 脑后顺西风飞扬的束辫与浅赭风带
    ctx.strokeStyle = silhouetteOnly ? INK.CHAR : '#1e1915';
    ctx.lineWidth = 3.8 * sc;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-f * 4 * sc, -5 * sc);
    ctx.quadraticCurveTo(-f * 15 * sc, -9 * sc + hWave * 0.4, -f * 23 * sc, 2 * sc + hWave);
    ctx.stroke();
    if (!silhouetteOnly) {
      ctx.strokeStyle = '#c88c38';
      ctx.lineWidth = 2.2 * sc;
      ctx.beginPath();
      ctx.moveTo(-f * 5 * sc, -6 * sc);
      ctx.quadraticCurveTo(-f * 14 * sc, -2 * sc - hWave * 0.4, -f * 22 * sc, 6 * sc - hWave * 0.5);
      ctx.stroke();
    }
    // 头颅与粗犷风霜面容
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#c69e78';
    ctx.strokeStyle = '#1d1610';
    ctx.lineWidth = 1.25;
    ctx.beginPath(); ctx.ellipse(0, 0, 7.6 * sc, 8.2 * sc, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // 墨发发冠 + 皮质兽骨额带 + 斜插长鹰羽（强游牧辨识剪影！）
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#241e18';
    ctx.beginPath(); ctx.arc(-f * 1 * sc, -4.5 * sc, 7.4 * sc, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#7c4c2a';
    ctx.fillRect(-8 * sc, -6.5 * sc, 16 * sc, 3.6 * sc);
    if (!silhouetteOnly) {
      // 额前白骨饰扣与斜插苍雕羽
      ctx.fillStyle = '#efe2c2';
      ctx.beginPath(); ctx.ellipse(f * 3.5 * sc, -4.6 * sc, 2.8 * sc, 2.0 * sc, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#d8c8a2';
      ctx.lineWidth = 2.4 * sc;
      ctx.beginPath(); ctx.moveTo(-f * 3 * sc, -7 * sc); ctx.quadraticCurveTo(-f * 11 * sc, -19 * sc, -f * 16 * sc, -26 * sc); ctx.stroke();
      ctx.fillStyle = '#f2c258';
      ctx.beginPath(); ctx.arc(f * 4.8 * sc, -0.8 * sc, 1.7 * sc, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    return;
  }

  // ① 潜蕨吹箭手（零斗笠！）：鸟喙木雕毒面 + 苔蕨叶兜帽 + 幽绿微光双瞳！
  if (arch === 'dart_stalker') {
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#1e3828';
    ctx.strokeStyle = '#0e1d14';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(-f * 2 * sc, 0, 8.8 * sc, 8.2 * sc, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    if (!silhouetteOnly) {
      for (const [ang, len, col] of [[-0.45, 16, '#2a6842'], [-0.15, 18, '#3d8e58'], [0.22, 14, '#245838']]) {
        ctx.save();
        ctx.translate(-f * 6 * sc, -2 * sc);
        ctx.rotate(f * ang);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(-f * len * 0.5, -5.5 * sc, -f * len * sc, 1 * sc);
        ctx.quadraticCurveTo(-f * len * 0.5, 4.5 * sc, 0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#6b533e';
    ctx.strokeStyle = '#18120c';
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(f * 1 * sc, -7.2 * sc);
    ctx.quadraticCurveTo(f * 10 * sc, -5.5 * sc, f * 17.5 * sc, 0.5 * sc);
    ctx.quadraticCurveTo(f * 9 * sc, 5.2 * sc, f * 1 * sc, 6.2 * sc);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    if (!silhouetteOnly) {
      ctx.fillStyle = '#78f8be';
      ctx.beginPath(); ctx.arc(f * 7.2 * sc, -1.6 * sc, 2.2 * sc, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(130, 224, 152, 0.65)';
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(f * 2 * sc, -3.5 * sc); ctx.lineTo(f * 12 * sc, -0.5 * sc); ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // ③ 菌甲重卫（零斗笠！）：埋于双巨肩之间的粗犷枯木鬼盔 + 分叉枯枝鹿角 + 苔顶 + 翡翠光瞳！
  if (arch === 'moss_brute') {
    ctx.strokeStyle = silhouetteOnly ? INK.CHAR : '#6a523c';
    ctx.lineCap = 'round';
    ctx.lineWidth = 3.2 * sc;
    ctx.beginPath();
    ctx.moveTo(-6 * sc, -9 * sc); ctx.quadraticCurveTo(-15 * sc, -21 * sc, -19 * sc, -30 * sc);
    ctx.moveTo(-13 * sc, -19 * sc); ctx.lineTo(-22 * sc, -22 * sc);
    ctx.moveTo( 6 * sc, -9 * sc); ctx.quadraticCurveTo( 15 * sc, -21 * sc,  19 * sc, -30 * sc);
    ctx.moveTo( 13 * sc, -19 * sc); ctx.lineTo( 22 * sc, -22 * sc);
    ctx.stroke();

    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#44382c';
    ctx.strokeStyle = '#14100c';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-11 * sc, 6 * sc);
    ctx.lineTo(-12.5 * sc, -9 * sc);
    ctx.quadraticCurveTo(0, -16 * sc, 12.5 * sc, -9 * sc);
    ctx.lineTo(11 * sc, 6 * sc);
    ctx.quadraticCurveTo(0, 9.5 * sc, -11 * sc, 6 * sc);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    if (!silhouetteOnly) {
      ctx.fillStyle = '#489e64';
      ctx.beginPath(); ctx.ellipse(0, -11 * sc, 11 * sc, 4.6 * sc, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#92fae0';
      ctx.beginPath(); ctx.ellipse(f * 4.2 * sc, -1.5 * sc, 2.6 * sc, 1.7 * sc, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-f * 2.2 * sc, -1.5 * sc, 1.8 * sc, 1.4 * sc, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    return;
  }

  // ② 苍藤猎手（零斗笠！）：南疆双角赤青木雕傩面 + 狂野飞扬黑马尾 + 金瞳！
  if (arch === 'vineguard' || arch === 'vine_hunter') {
    const tHair = typeof performance !== 'undefined' ? performance.now() * 0.006 : 0;
    const hairWave = Math.sin(tHair + (enemy.x || 0) * 0.02) * 3.5 * sc;
    ctx.strokeStyle = silhouetteOnly ? INK.CHAR : '#181d1a';
    ctx.lineWidth = 4.2 * sc;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-f * 4 * sc, -7 * sc);
    ctx.quadraticCurveTo(-f * 16 * sc, -13 * sc + hairWave * 0.4, -f * 25 * sc, -4 * sc + hairWave);
    ctx.stroke();
    if (!silhouetteOnly) {
      ctx.strokeStyle = '#c4362a';
      ctx.lineWidth = 2.2 * sc;
      ctx.beginPath();
      ctx.moveTo(-f * 5 * sc, -7 * sc);
      ctx.quadraticCurveTo(-f * 13 * sc, -5 * sc - hairWave * 0.3, -f * 21 * sc, 2 * sc - hairWave * 0.5);
      ctx.stroke();
    }
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#1e2c24';
    ctx.beginPath(); ctx.ellipse(0, 0, 7.6 * sc, 8.2 * sc, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = silhouetteOnly ? INK.CHAR : '#d8ccb0';
    ctx.lineWidth = 2.4 * sc;
    ctx.beginPath();
    ctx.moveTo(-f * 1 * sc, -8 * sc); ctx.quadraticCurveTo(-f * 5 * sc, -16 * sc, -f * 9 * sc, -20 * sc);
    ctx.moveTo( f * 5 * sc, -8 * sc); ctx.quadraticCurveTo( f * 9 * sc, -16 * sc,  f * 12 * sc, -21 * sc);
    ctx.stroke();
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#a43628';
    ctx.strokeStyle = '#18100e';
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(-f * 3 * sc, -9 * sc);
    ctx.lineTo( f * 8.5 * sc, -8.5 * sc);
    ctx.lineTo( f * 9.5 * sc,  5.5 * sc);
    ctx.quadraticCurveTo(f * 3 * sc, 9.5 * sc, -f * 3 * sc, 5.5 * sc);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    if (!silhouetteOnly) {
      ctx.strokeStyle = '#62d49a';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(-f * 1 * sc, -5 * sc); ctx.lineTo(f * 7.5 * sc, -6.5 * sc); ctx.stroke();
      ctx.fillStyle = '#ffe478';
      ctx.beginPath(); ctx.arc(f * 5.2 * sc, -1.5 * sc, 1.9 * sc, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (arch === 'hookman') {
    ctx.fillStyle = INK.CHAR;
    ctx.beginPath(); ctx.ellipse(0, 2 * sc, 9.0 * sc, 9.2 * sc, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#38342c';
    ctx.strokeStyle = INK.CHAR;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.ellipse(0, -4 * sc, 22 * sc, (backBlend > 0.45 ? 13 : 7.5) * sc, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (arch === 'archer') {
    if (backBlend > 0.45) {
      // 背面俯视毡帽圆顶 + 后垂白翎羽
      ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#3d3328';
      ctx.strokeStyle = INK.CHAR;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(0, -3 * sc, 15 * sc, 10.5 * sc, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (!silhouetteOnly) {
        ctx.fillStyle = '#a82a20';
        ctx.beginPath(); ctx.ellipse(0, -4.5 * sc, 6 * sc, 3.8 * sc, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#efe3c6';
        ctx.lineWidth = 2.0;
        ctx.beginPath(); ctx.moveTo(0, -6 * sc); ctx.quadraticCurveTo(-f * 7 * sc, -16 * sc, -f * 12 * sc, -21 * sc); ctx.stroke();
      }
      ctx.restore();
      return;
    }
    // 弓手尖顶毡帽 + 侧面单根白翎羽，剪影干练易辨
    ctx.fillStyle = INK.CHAR;
    ctx.beginPath(); ctx.ellipse(0, 1.5 * sc, 8.8 * sc, 9.2 * sc, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#3d3328';
    ctx.beginPath();
    ctx.moveTo(-14 * sc, -3 * sc);
    ctx.quadraticCurveTo(-8 * sc, -13 * sc, 0, -17 * sc);
    ctx.quadraticCurveTo(9 * sc, -13 * sc, 15 * sc, -3 * sc);
    ctx.quadraticCurveTo(0, 1 * sc, -14 * sc, -3 * sc);
    ctx.closePath();
    ctx.fill();
    if (!silhouetteOnly) {
      ctx.strokeStyle = '#efe3c6';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-f * 4 * sc, -11 * sc);
      ctx.quadraticCurveTo(-f * 13 * sc, -20 * sc, -f * 18 * sc, -24 * sc);
      ctx.stroke();
      ctx.fillStyle = '#a82a20';
      ctx.fillRect(-10 * sc, -5 * sc, 20 * sc, 2.6 * sc);
    }
    ctx.restore();
    return;
  }

  if (arch === 'raider') {
    ctx.fillStyle = INK.CHAR;
    ctx.beginPath(); ctx.ellipse(0, 1 * sc, 9.0 * sc, 9.4 * sc, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#52402e';
    ctx.beginPath(); ctx.ellipse(0, -5 * sc, 11.2 * sc, 7.0 * sc, -f * 0.14, 0, Math.PI * 2); ctx.fill();
    if (!silhouetteOnly) {
      ctx.strokeStyle = 'rgba(232, 214, 178, 0.40)';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-9 * sc, -4 * sc); ctx.quadraticCurveTo(0, -8 * sc, 10 * sc, -3 * sc); ctx.stroke();
      ctx.fillStyle = '#382c21';
      ctx.fillRect(-8 * sc, 1 * sc, 16 * sc, 6.5 * sc);
    }
    ctx.restore();
    return;
  }

  if (arch === 'spearman') {
    if (backBlend > 0.45) {
      // 背面俯视铁笠圆顶 + 金顶珠
      ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#383028';
      ctx.strokeStyle = INK.CHAR;
      ctx.lineWidth = 1.9;
      ctx.beginPath(); ctx.ellipse(0, -3.5 * sc, 21 * sc, 12.5 * sc, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (!silhouetteOnly) {
        ctx.fillStyle = '#a82a20';
        ctx.beginPath(); ctx.ellipse(0, -5 * sc, 7.5 * sc, 4.5 * sc, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#c89b44';
        ctx.beginPath(); ctx.arc(0, -5.5 * sc, 3.0 * sc, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
      return;
    }
    ctx.fillStyle = INK.CHAR;
    ctx.beginPath(); ctx.ellipse(0, 2 * sc, 9.2 * sc, 9.5 * sc, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#383028';
    ctx.beginPath();
    ctx.moveTo(-22 * sc, -4 * sc);
    ctx.lineTo(-10 * sc, -13 * sc);
    ctx.lineTo(10 * sc, -13 * sc);
    ctx.lineTo(22 * sc, -4 * sc);
    ctx.quadraticCurveTo(0, 0.5 * sc, -22 * sc, -4 * sc);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK.CHAR;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    if (!silhouetteOnly) {
      ctx.fillStyle = '#a82a20';
      ctx.fillRect(-9 * sc, -11.5 * sc, 18 * sc, 2.6 * sc);
      ctx.fillStyle = '#c89b44';
      ctx.beginPath(); ctx.arc(0, -14 * sc, 2.6 * sc, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    return;
  }

  ctx.fillStyle = INK.CHAR;
  ctx.beginPath();
  ctx.moveTo(-11 * sc, 11 * sc); ctx.lineTo(-9 * sc, -4 * sc);
  ctx.lineTo(10 * sc, -4 * sc);  ctx.lineTo(9 * sc, 9 * sc);
  ctx.closePath();
  ctx.fill();

  const helmGrad = ctx.createLinearGradient(-12 * sc, -24 * sc, 12 * sc, 0);
  if (silhouetteOnly) {
    helmGrad.addColorStop(0, INK.CHAR); helmGrad.addColorStop(1, INK.CHAR);
  } else {
    helmGrad.addColorStop(0, '#4c423b'); helmGrad.addColorStop(0.5, '#251f1b'); helmGrad.addColorStop(1, '#120e0b');
  }
  ctx.fillStyle = helmGrad;
  ctx.beginPath();
  ctx.moveTo(-15 * sc, -2 * sc);
  ctx.quadraticCurveTo(-13 * sc, -17 * sc, 0, -25 * sc);
  ctx.quadraticCurveTo(13 * sc, -17 * sc, 16 * sc, -2 * sc);
  ctx.quadraticCurveTo(0, 2.5 * sc, -15 * sc, -2 * sc);
  ctx.closePath();
  ctx.fill();

  if (!silhouetteOnly) {
    if (arch === 'general') {
      ctx.strokeStyle = enemy.phase2 ? '#ff9c4a' : '#dfb054';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-14.5 * sc, -3.5 * sc);
      ctx.quadraticCurveTo(0, -8.5 * sc, 15.5 * sc, -3.5 * sc);
      ctx.stroke();
      ctx.fillStyle = enemy.phase2 ? '#c43622' : '#c89b44';
      ctx.beginPath();
      ctx.moveTo(-12 * sc, -10 * sc); ctx.lineTo(-22 * sc, -21 * sc); ctx.lineTo(-9 * sc, -16 * sc); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(12 * sc, -10 * sc); ctx.lineTo(22 * sc, -21 * sc); ctx.lineTo(9 * sc, -16 * sc); ctx.closePath(); ctx.fill();
      ctx.fillStyle = INK.GOLD;
      ctx.beginPath();
      ctx.moveTo(-2.4 * sc, -24 * sc); ctx.lineTo(0, -34 * sc); ctx.lineTo(2.4 * sc, -24 * sc); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(232, 224, 210, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-13 * sc, -2.5 * sc); ctx.quadraticCurveTo(-10 * sc, -15 * sc, -1, -24 * sc); ctx.stroke();
    ctx.fillStyle = INK.GOLD;
    ctx.beginPath(); ctx.arc(0, backBlend > 0.45 ? -14.5 * sc : -24.5 * sc, 3.2 * sc, 0, Math.PI * 2); ctx.fill();
    if (backBlend <= 0.45) {
      ctx.strokeStyle = enemy.phase2 ? 'rgba(255, 92, 48, 0.96)' : 'rgba(236, 188, 86, 0.84)';
      ctx.lineWidth = arch === 'general' ? 1.8 : 1.4;
      ctx.beginPath(); ctx.moveTo(f * 3 * sc, -1 * sc); ctx.lineTo(f * 8.5 * sc, 2.5 * sc); ctx.stroke();
    }
  }
  ctx.restore();
}

function drawTelegraphGlint(ctx, gl) {
  const u = 1 - gl.life / gl.maxLife;
  const s = Math.sin(u * Math.PI);
  if (s <= 0.02) return;
  const r = 10 + s * 22;
  ctx.save();
  ctx.translate(gl.x, gl.y);
  ctx.globalAlpha = s * 0.95;
  ctx.fillStyle = gl.color;
  for (const rot of [0, Math.PI * 0.5]) {
    ctx.save();
    ctx.rotate(rot + 0.2);
    ctx.beginPath();
    ctx.moveTo(-r, 0); ctx.lineTo(0, -3.2 * s); ctx.lineTo(r, 0); ctx.lineTo(0, 3.2 * s);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/** 非战斗态极淡宣纸低语气泡（仅平时偷听/起疑时浮现，一旦开战瞬间清空，绝不破坏战斗沉浸感） */
function drawAmbientMurmur(ctx, x, y, murmur) {
  if (!murmur || murmur.life <= 0) return;
  const fadeIn = clamp((murmur.maxLife - murmur.life) / 0.25, 0, 1);
  const fadeOut = clamp(murmur.life / 0.45, 0, 1);
  const alpha = Math.min(fadeIn, fadeOut) * 0.92;
  if (alpha <= 0.02) return;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = '12px "Songti SC", "STSong", serif';
  ctx.textAlign = 'center';
  const tw = ctx.measureText(murmur.text).width;
  const bw = tw + 18;
  const bh = 23;
  const bx = x - bw * 0.5;
  const by = y - bh;

  ctx.fillStyle = 'rgba(24, 18, 13, 0.72)';
  ctx.strokeStyle = 'rgba(216, 178, 114, 0.40)';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#efe0be';
  ctx.fillText(murmur.text, x, by + 15.5);
  ctx.restore();
}

function drawEnemyCollapseAndFallen(ctx, bank, enemy, silhouetteOnly) {
  const f = enemy.faceSign || 1;
  const sc = enemy.scale || 1;
  const gx = enemy.x, gy = enemy.y;
  const t = clamp(enemy.deathT, 0, 1);
  const ease = 1 - Math.pow(1 - t, 3);
  const arch = enemy.archetype;
  const isBoss = Boolean(enemy.isBoss);

  ctx.save();

  // 1. 水墨晕沙血墨渍（随倒地缓缓洇开，朱砂混焦墨，克制苍凉）
  if (!silhouetteOnly) {
    const stainR = Math.max(4, (16 + ease * 26) * (sc || 1));
    const stX = gx + f * 6 * (sc || 1);
    const stY = gy + 2;
    if (Number.isFinite(stX) && Number.isFinite(stY) && Number.isFinite(stainR)) {
      const sg = ctx.createRadialGradient(stX, stY, 3, stX, stY, stainR);
      sg.addColorStop(0, `rgba(68, 18, 14, ${(0.44 * ease).toFixed(3)})`);
      sg.addColorStop(0.55, `rgba(38, 16, 12, ${(0.24 * ease).toFixed(3)})`);
      sg.addColorStop(1, 'rgba(38, 16, 12, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(stX, stY, stainR * 1.25, stainR * 0.48, f * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }
    // 几滴飞溅墨点
    ctx.fillStyle = `rgba(54, 16, 13, ${(0.38 * ease).toFixed(3)})`;
    for (let k = 0; k < 4; k++) {
      const ang = (k * 1.47 + (gx % 7) * 0.3);
      const dist = (14 + k * 7) * sc * ease;
      ctx.beginPath();
      ctx.ellipse(stX + Math.cos(ang) * dist * 1.2, stY + Math.sin(ang) * dist * 0.42, (2.8 - k * 0.4) * sc, (1.6 - k * 0.2) * sc, ang, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const bodyRise = (1 - ease) * 40 * sc;
  const span = (14 + ease * 32) * sc;
  const hipX = gx - f * (span * 0.25);
  const hipY = gy - 7 * sc - bodyRise * 0.45;
  const chestX = gx + f * (span * 0.42);
  const chestY = gy - 11 * sc - bodyRise * 0.82;
  const headX = gx + f * (span * 0.78);
  const headY = gy - 9 * sc - bodyRise * 0.96;

  const armorDark = isBoss ? '#1c1816' : arch === 'spearman' ? '#242220' : '#29221c';
  const cloakTint = isBoss ? '#6c1e18' : arch === 'raider' ? '#584431' : arch === 'archer' ? '#4a3d2e' : '#3a322b';
  const beltTint = isBoss ? '#c99b42' : arch === 'raider' ? '#8c2c22' : '#74624c';

  // 2. 后侧伏地长袍/战披褶皱
  if (!silhouetteOnly) {
    ctx.fillStyle = cloakTint;
    ctx.beginPath();
    ctx.moveTo(hipX - f * 18 * sc, gy + 2);
    ctx.quadraticCurveTo(hipX, hipY - 12 * sc, chestX + f * 6 * sc, chestY - 4 * sc);
    ctx.quadraticCurveTo(chestX - f * 4 * sc, gy + 7, hipX - f * 22 * sc, gy + 5);
    ctx.closePath();
    ctx.fill();
  }

  // 3. 分节双腿与绑腿战靴（一腿微曲、一腿后拖，彻底告别单条黑虫轮廓）
  const knee1X = hipX - f * 16 * sc;
  const knee1Y = gy - 10 * sc - bodyRise * 0.22;
  const foot1X = hipX - f * 32 * sc;
  const foot1Y = gy - 1;
  const knee2X = hipX - f * 12 * sc;
  const knee2Y = gy - 2 - bodyRise * 0.12;
  const foot2X = hipX - f * 26 * sc;
  const foot2Y = gy + 6;
  drawCalligraphicRibbon(ctx, [{ x: hipX, y: hipY }, { x: knee2X, y: knee2Y }, { x: foot2X, y: foot2Y }], {
    wStart: 9.5 * sc, wMid: 8.0 * sc, wEnd: 5.5 * sc, fillStyle: silhouetteOnly ? INK.CHAR : '#1d1814', wobble: 0.16,
  });
  drawCalligraphicRibbon(ctx, [{ x: hipX, y: hipY - 2 }, { x: knee1X, y: knee1Y }, { x: foot1X, y: foot1Y }], {
    wStart: 10.5 * sc, wMid: 8.8 * sc, wEnd: 5.8 * sc, fillStyle: silhouetteOnly ? INK.CHAR : '#2a231c', wobble: 0.16,
  });
  // 靴尖
  ctx.fillStyle = INK.CHAR;
  ctx.beginPath();
  ctx.ellipse(foot1X - f * 3 * sc, foot1Y - 1, 5.2 * sc, 3.0 * sc, f * 0.35, 0, Math.PI * 2);
  ctx.ellipse(foot2X - f * 2 * sc, foot2Y, 4.8 * sc, 2.8 * sc, f * 0.2, 0, Math.PI * 2);
  ctx.fill();

  // 4. 侧卧胸甲/战袍躯干 + 腰带 + 肩甲
  drawCalligraphicRibbon(ctx, [
    { x: hipX - f * 2 * sc, y: hipY },
    { x: (hipX + chestX) * 0.5, y: (hipY + chestY) * 0.5 - 3 * sc },
    { x: chestX, y: chestY },
  ], {
    wStart: 15 * sc, wMid: (isBoss ? 22 : 17.5) * sc, wEnd: 13 * sc,
    fillStyle: silhouetteOnly ? INK.CHAR : armorDark, wobble: 0.22,
  });
  if (!silhouetteOnly) {
    // 腰带与肩甲高光边
    ctx.strokeStyle = beltTint;
    ctx.lineWidth = 3.2 * sc;
    ctx.beginPath();
    ctx.moveTo(hipX + f * 3 * sc, hipY - 7 * sc);
    ctx.lineTo(hipX + f * 1 * sc, hipY + 7 * sc);
    ctx.stroke();

    ctx.fillStyle = isBoss ? '#302824' : '#3a3028';
    ctx.strokeStyle = INK.CHAR;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(chestX - f * 3 * sc, chestY - 5 * sc, (isBoss ? 10.5 : 8) * sc, (isBoss ? 7 : 5.5) * sc, f * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // 5. 垂落双臂（前臂向前摊开伸向脱手兵器）
  const elbowX = chestX + f * 10 * sc;
  const elbowY = chestY + 8 * sc + ease * 3;
  const handX = chestX + f * 22 * sc;
  const handY = gy + 4;
  drawCalligraphicRibbon(ctx, [{ x: chestX, y: chestY - 1 }, { x: elbowX, y: elbowY }, { x: handX, y: handY }], {
    wStart: 7.5 * sc, wMid: 6.2 * sc, wEnd: 4.5 * sc, fillStyle: silhouetteOnly ? INK.CHAR : '#261f19', wobble: 0.15,
  });

  // 6. 脱手兵器（复用真实水墨兵刃绘制，斜落手侧沙地）
  const wt = enemy.profile ? enemy.profile.weaponType : 'saber';
  const wDropX = handX + f * (6 + ease * 10) * sc;
  const wDropY = gy + 7;
  if (wt === 'spear') {
    drawLongSpear(ctx, { gripPos: { x: gx - f * 12 * sc, y: wDropY }, angle: f === 1 ? 0.10 : (Math.PI - 0.10) }, enemy, { silhouetteOnly, unblockable: false });
  } else if (wt === 'bow') {
    drawWarBow(ctx, { gripPos: { x: wDropX, y: wDropY - 2 }, angle: f === 1 ? 1.42 : (Math.PI - 1.42), bowPull: 0 }, f, sc * 0.90, { silhouetteOnly, fiery: false });
  } else if (wt === 'modao' || isBoss) {
    drawMoDao(ctx, { gripPos: { x: wDropX - f * 10 * sc, y: wDropY }, angle: f === 1 ? 0.14 : (Math.PI - 0.14) }, f, { silhouetteOnly, unblockable: false, bladeLen: (enemy.bladeLen || 110) * 0.9, hiltLen: enemy.hiltLen || 36 });
  } else {
    drawCurvedSaber(ctx, { gripPos: { x: wDropX - f * 6 * sc, y: wDropY }, angle: f === 1 ? 0.16 : (Math.PI - 0.16) }, f, { bladeLen: (enemy.bladeLen || 78) * 0.92, hiltLen: enemy.hiltLen || 22, silhouetteOnly });
  }
  if (arch === 'shieldman' && !silhouetteOnly) {
    ctx.save();
    ctx.translate(gx - f * 4 * sc, gy + 8);
    ctx.rotate(f * 0.24);
    ctx.fillStyle = '#3d342d';
    ctx.strokeStyle = INK.CHAR;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 18 * sc, 9 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 7. 头部与滚落一旁的铁盔 / 尖笠 / 红缨
  ctx.fillStyle = INK.CHAR;
  ctx.beginPath();
  ctx.ellipse(headX, headY, 7.6 * sc, 6.6 * sc, f * 0.22, 0, Math.PI * 2);
  ctx.fill();

  const helmX = headX + f * (12 + ease * 16) * sc;
  const helmY = gy - 2 - bodyRise * 0.65;
  ctx.save();
  ctx.translate(helmX, helmY);
  ctx.rotate(f * (0.36 + ease * 0.45));
  if (arch === 'archer' || arch === 'raider') {
    // 滚落尖笠 / 铁斗笠
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#3f3224';
    ctx.strokeStyle = INK.CHAR;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-16 * sc, 2);
    ctx.quadraticCurveTo(0, -13 * sc, 16 * sc, 2);
    ctx.quadraticCurveTo(0, 6 * sc, -16 * sc, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // 滚落铁盔 + 残红缨
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#2c2927';
    ctx.strokeStyle = INK.CHAR;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, 9.5 * sc, Math.PI, 0);
    ctx.lineTo(12 * sc, 2);
    ctx.lineTo(-12 * sc, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (!silhouetteOnly && (isBoss || arch === 'spearman')) {
      ctx.strokeStyle = '#a8261e';
      ctx.lineWidth = 2.6 * sc;
      ctx.beginPath();
      ctx.moveTo(0, -9 * sc);
      ctx.quadraticCurveTo(-f * 8 * sc, -13 * sc, -f * 15 * sc, -6 * sc);
      ctx.stroke();
    }
  }
  ctx.restore();
  ctx.restore();
}

/** 收兵 / 茶棚坐歇时平放于脚边沙地的专属兵器（复用原水墨兵器笔法） */
function drawGroundedWeapon(ctx, enemy, silhouetteOnly) {
  const f = enemy.faceSign;
  const sc = enemy.scale;
  const gx = enemy.x;
  const gy = enemy.y + 4;
  const wt = enemy.profile.weaponType;
  if (wt === 'saber') {
    const w = { gripPos: { x: gx - f * 12 * sc, y: gy + 1 }, angle: f === 1 ? 0.08 : (Math.PI - 0.08) };
    drawCurvedSaber(ctx, w, f, { bladeLen: enemy.bladeLen * 0.92, hiltLen: enemy.hiltLen, silhouetteOnly });
  } else if (wt === 'spear') {
    const w = { gripPos: { x: gx - f * 16 * sc, y: gy + 2 }, angle: f === 1 ? 0.03 : (Math.PI - 0.03) };
    drawLongSpear(ctx, w, enemy, { silhouetteOnly, unblockable: false });
  } else if (wt === 'bow') {
    const w = { gripPos: { x: gx + f * 16 * sc, y: gy - 1 }, angle: f === 1 ? 1.48 : (Math.PI - 1.48), bowPull: 0 };
    drawWarBow(ctx, w, f, sc * 0.92, { silhouetteOnly, fiery: false });
  } else {
    const w = { gripPos: { x: gx - f * 18 * sc, y: gy + 2 }, angle: f === 1 ? 0.06 : (Math.PI - 0.06) };
    drawMoDao(ctx, w, f, { silhouetteOnly, unblockable: false, bladeLen: enemy.bladeLen, hiltLen: enemy.hiltLen });
  }
}


/**
 * 赤焰火尸 · 精细工笔水墨绘制（彻底告别简笔画火柴人与胶囊人！）
 * - 造型：被严拓末日火海焚魂复生的残甲焦红边军火尸（零白骨、零趴地，小一号微驼直立身形）
 * - 美术层次：深焦血墨外廓 + 裂纹焦红战甲/残袍 + 炙红熔金甲缝与灼边破袖 + 歪斜裂铁盔与燃烧散缨 + 工笔一体武裤软靴 + 伸展焦红鬼爪
 * - 动作：一拐一拐踉踉跄跄僵尸拖步、肩背摇晃前探；蓄爆时仰头举爪、甲缝迸发白金炽光！
 */
function drawFlameSkullInk(ctx, enemy, { silhouetteOnly = false, actorScale = 0.62, timeId = 'dusk' } = {}) {
  const elevLift = enemy.elevVisual || 0;
  const f = enemy.faceSign || 1;
  const sc = (enemy.scale || 0.86);
  const ph = enemy.skullScurryPhase || 0;
  const isFusing = enemy.skullState === 'fusing';
  const isPunted = enemy.skullState === 'punted';
  const fuseU = isFusing ? clamp(1 - (enemy.skullFuseTimer || 0) / Math.max(0.1, enemy.skullFuseMax || 0.78), 0, 1) : 0;
  const puff = isFusing ? (1.0 + fuseU * 0.16 + Math.sin(performance.now() * 0.065) * 0.03) : 1.0;
  const jitX = isFusing ? Math.sin(performance.now() * 0.12) * (1.5 + fuseU * 2.4) : 0;
  const nowS = performance.now() * 0.0068;
  const seed = (enemy.homeX || 17) * 0.031 + (enemy.homeY || 11) * 0.017;

  // 踉踉跄跄不对称僵尸拖步（左脚拖沓、右脚踉跄抬踏，上半身前倾摇晃）
  const strideSin = Math.sin(ph);
  const strideCos = Math.cos(ph);
  const limpDrop = Math.max(0, strideSin) * 3.8 + (1 - Math.abs(strideCos)) * 1.4;
  const hunchLean = isFusing
    ? (-0.12 - fuseU * 0.10 + Math.sin(nowS * 5.2) * 0.05)
    : (0.28 + Math.sin(ph * 0.5) * 0.10);

  ctx.save();
  if (Math.abs(elevLift) > 0.1) ctx.translate(0, -elevLift);
  if (actorScale !== 1) {
    ctx.translate(enemy.x, enemy.y);
    ctx.scale(actorScale, actorScale);
    ctx.translate(-enemy.x, -enemy.y);
  }

  // 1) 蓄爆地面断笔水墨预警弧（非实心圆，清晰提示即将自爆！）
  if (isFusing && !silhouetteOnly) {
    const blastR = 92 / Math.max(0.35, actorScale);
    const curR = blastR * (0.42 + 0.58 * fuseU);
    ctx.save();
    ctx.translate(enemy.x, enemy.y);
    ctx.scale(1.0, 0.62);
    const bg = ctx.createRadialGradient(0, 0, 6, 0, 0, curR);
    bg.addColorStop(0, `rgba(255, 224, 128, ${(0.22 + fuseU * 0.34).toFixed(3)})`);
    bg.addColorStop(0.58, `rgba(232, 56, 18, ${(0.18 + fuseU * 0.28).toFixed(3)})`);
    bg.addColorStop(1, 'rgba(160, 22, 12, 0)');
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.arc(0, 0, curR, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = fuseU > 0.65 ? '#fff2b6' : `rgba(244, 96, 28, ${(0.58 + fuseU * 0.40).toFixed(3)})`;
    ctx.lineWidth = fuseU > 0.65 ? 3.2 : 2.2;
    ctx.lineCap = 'round';
    for (let s = 0; s < 4; s++) {
      const a0 = nowS * 0.7 + s * (Math.PI * 0.5);
      ctx.beginPath(); ctx.arc(0, 0, blastR * 0.88, a0, a0 + 0.92); ctx.stroke();
    }
    ctx.restore();
  }

  // 2) 3/4 俯视落地焦影（锚定人物，在明亮火海上提供扎实基底对比）
  if (!silhouetteOnly) {
    drawCastInkShadow(ctx, enemy.x, enemy.y + 1, {
      height: 76 * sc,
      radiusX: 22 * sc * puff,
      radiusY: 8.2 * sc * puff,
      timeId,
      shape: 'human',
      alphaScale: 0.92,
    });
  }

  ctx.translate(enemy.x + jitX, enemy.y);
  if (isPunted) {
    ctx.translate(0, -44 * sc);
    ctx.rotate(nowS * 2.8 * f);
    ctx.translate(0, 44 * sc);
  }
  ctx.scale(f * sc * puff, sc * puff);

  // 统一「深焦血墨 + 炙红熔岩 + 灼金火边」工笔色板（确保在橙红火海上轮廓锐利、通体燃烧赤红！）
  const inkLine   = '#1e0605';
  const emberEdge = isFusing ? '#ffe68c' : '#ff5e1c';
  const emberCore = isFusing ? '#fff7cf' : '#ffaa38';
  const hitGlow   = enemy.hitFlash > 0 && !silhouetteOnly;

  // 关键骨骼点（局部坐标，面向 +X，脚底 y=0）
  const pelvis = { x: -1, y: -46 + limpDrop };
  const waist  = { x: pelvis.x + Math.sin(hunchLean * 0.8) * 14, y: pelvis.y - Math.cos(hunchLean * 0.8) * 14 };
  const chest  = { x: pelvis.x + Math.sin(hunchLean) * 32,       y: pelvis.y - Math.cos(hunchLean) * 32 };
  const neck   = { x: chest.x  + Math.sin(hunchLean * 1.15) * 7, y: chest.y  - Math.cos(hunchLean * 1.15) * 7 };
  const head   = { x: neck.x   + 3.5 + (isFusing ? -2 : 2.5),    y: neck.y   - 9.5 };
  const shFar  = { x: chest.x + 8.5,  y: chest.y - 2.0 };
  const shNear = { x: chest.x - 8.5,  y: chest.y + 2.5 };
  const hipFar = { x: pelvis.x + 5.5, y: pelvis.y - 1.0 };
  const hipNear= { x: pelvis.x - 5.5, y: pelvis.y + 2.0 };

  // === 底层：贴合身形的柔和赤红热浪微光与几粒缓升火星（彻底告别尖锐刺猬毛刺！） ===
  if (!silhouetteOnly) {
    const auraG = ctx.createRadialGradient(chest.x, chest.y + 4, 6, chest.x - 2, chest.y + 2, 42);
    auraG.addColorStop(0, isFusing ? 'rgba(255, 224, 128, 0.42)' : 'rgba(224, 48, 18, 0.28)');
    auraG.addColorStop(0.55, 'rgba(132, 18, 10, 0.16)');
    auraG.addColorStop(1, 'rgba(42, 8, 6, 0)');
    ctx.fillStyle = auraG;
    ctx.beginPath(); ctx.ellipse(chest.x - 1, chest.y + 4, 30, 42, -0.06, 0, Math.PI * 2); ctx.fill();

    // 5 粒细腻缓升的赤金微火星（零尖刺！）
    for (let k = 0; k < 5; k++) {
      const sp = (nowS * 0.34 + k * 0.21 + seed * 0.13) % 1;
      const env = Math.sin(sp * Math.PI);
      const ex = chest.x - 12 + (k * 6.5) + Math.sin(nowS * 2 + k * 2) * 4;
      const ey = pelvis.y + 4 - sp * 56;
      ctx.fillStyle = k % 2 === 0
        ? `rgba(255, 228, 128, ${(env * 0.86).toFixed(3)})`
        : `rgba(248, 108, 30, ${(env * 0.82).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(ex, ey, 1.5 + (k % 2) * 0.7, 0, Math.PI * 2); ctx.fill();
    }
  }

  // === 工具 1：工笔一体焦红武裤与残破绑腿软靴（远/近双腿，彻底告别火柴棍！） ===
  const drawBurningLeg = (hip, footX, footY, isNearLeg) => {
    const legIK = solve2BoneIK(hip.x, hip.y, footX, footY, 24.5, 23.5, -1);
    const knee = { x: lerp(legIK.jx, (hip.x + footX) * 0.5 + 4.5, 0.32), y: legIK.jy };
    const foot = { x: legIK.ex, y: legIK.ey };
    const pts = [hip, knee, foot];
    const hws = [7.2, 5.2, 3.2];
    const lp = [], rp = [];
    for (let i = 0; i < 3; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[Math.min(2, i + 1)];
      const dx = p1.x - p0.x, dy = p1.y - p0.y;
      const d = Math.hypot(dx, dy) || 1;
      const nx = -dy / d, ny = dx / d;
      lp.push({ x: pts[i].x + nx * hws[i], y: pts[i].y + ny * hws[i] });
      rp.push({ x: pts[i].x - nx * hws[i], y: pts[i].y - ny * hws[i] });
    }
    ctx.save();
    // 焦红燃烧大腿裤管
    const lg = ctx.createLinearGradient(hip.x, hip.y, foot.x, foot.y);
    if (silhouetteOnly) { lg.addColorStop(0, INK.CHAR); lg.addColorStop(1, INK.CHAR); }
    else if (hitGlow) { lg.addColorStop(0, '#ffe6b0'); lg.addColorStop(1, '#c83418'); }
    else if (isNearLeg) {
      lg.addColorStop(0, isFusing ? '#e64216' : '#8c160e');
      lg.addColorStop(0.55, isFusing ? '#ff6e20' : '#b82012');
      lg.addColorStop(1, '#3d0c09');
    } else {
      lg.addColorStop(0, isFusing ? '#b82c10' : '#580e0a');
      lg.addColorStop(0.60, isFusing ? '#d84618' : '#7a140e');
      lg.addColorStop(1, '#2a0806');
    }
    ctx.fillStyle = lg;
    ctx.strokeStyle = inkLine;
    ctx.lineWidth = 1.45;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lp[0].x, lp[0].y);
    ctx.quadraticCurveTo(lerp(lp[0].x, lp[1].x, 0.52) + 1.5, lerp(lp[0].y, lp[1].y, 0.52), lp[1].x, lp[1].y);
    ctx.lineTo(lp[2].x, lp[2].y);
    ctx.lineTo(rp[2].x, rp[2].y);
    ctx.lineTo(rp[1].x, rp[1].y);
    ctx.quadraticCurveTo(lerp(rp[1].x, rp[0].x, 0.48) - 1.2, lerp(rp[1].y, rp[0].y, 0.48), rp[0].x, rp[0].y);
    ctx.closePath();
    ctx.fill();
    if (!silhouetteOnly) {
      ctx.stroke();
      // 膝甲灼裂火缝 + 绑腿灼红纹
      ctx.strokeStyle = emberEdge;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(lerp(hip.x, knee.x, 0.45), lerp(hip.y, knee.y, 0.45));
      ctx.lineTo(knee.x + 1.5, knee.y);
      ctx.lineTo(lerp(knee.x, foot.x, 0.52), lerp(knee.y, foot.y, 0.52));
      ctx.stroke();
    }
    // 焦黑铁靴（平底稳踏）
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#240907';
    ctx.strokeStyle = inkLine;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(foot.x - 4.2, foot.y - 2.6);
    ctx.lineTo(foot.x + 2.8, foot.y - 2.8);
    ctx.quadraticCurveTo(foot.x + 9.2, foot.y - 0.8, foot.x + 10.8, foot.y + 1.6);
    ctx.quadraticCurveTo(foot.x + 11.2, foot.y + 3.0, foot.x + 8.6, foot.y + 3.0);
    ctx.lineTo(foot.x - 4.0, foot.y + 2.8);
    ctx.closePath();
    ctx.fill();
    if (!silhouetteOnly) ctx.stroke();
    ctx.restore();
  };

  // === 工具 2：工笔焦红破袖 + 焦铁护腕 + 伸展焦红鬼爪（彻底告别圆头线条臂！） ===
  const drawBurningZombieArm = (shoulder, handTarget, isNearArm) => {
    const armIK = solve2BoneIK(shoulder.x, shoulder.y, handTarget.x, handTarget.y, 18.5, 17.5, 1);
    const elbow = { x: armIK.jx, y: armIK.jy };
    const hand  = { x: armIK.ex, y: armIK.ey };
    const dx = elbow.x - shoulder.x, dy = elbow.y - shoulder.y;
    const d = Math.hypot(dx, dy) || 1;
    const nx = -dy / d, ny = dx / d;
    const cuffX = lerp(elbow.x, hand.x, 0.36);
    const cuffY = lerp(elbow.y, hand.y, 0.36);
    const topW = 6.4, cuffW = 8.8;
    const bellyX = lerp(shoulder.x, elbow.x, 0.54) - 1.5;
    const bellyY = lerp(shoulder.y, elbow.y, 0.54) + 6.8;
    const cuffTop = { x: cuffX + nx * cuffW * 0.45, y: cuffY + ny * cuffW * 0.45 };
    const cuffBot = { x: cuffX - nx * cuffW * 0.55, y: cuffY - ny * cuffW * 0.55 + 3.5 };

    ctx.save();
    // 1) 残破垂坠焦红战袖（袖底锯齿烧焦破口 + 灼亮火边！）
    const sg = ctx.createLinearGradient(shoulder.x, shoulder.y - 4, bellyX, bellyY + 6);
    if (silhouetteOnly) { sg.addColorStop(0, INK.CHAR); sg.addColorStop(1, INK.CHAR); }
    else if (hitGlow) { sg.addColorStop(0, '#ffe8b4'); sg.addColorStop(1, '#d23618'); }
    else if (isNearArm) {
      sg.addColorStop(0, isFusing ? '#f2581c' : '#a81c10');
      sg.addColorStop(0.58, isFusing ? '#ff7c24' : '#d62814');
      sg.addColorStop(1, '#4a0d09');
    } else {
      sg.addColorStop(0, isFusing ? '#c63612' : '#6c120b');
      sg.addColorStop(0.62, isFusing ? '#e6521a' : '#8f190f');
      sg.addColorStop(1, '#320806');
    }
    ctx.fillStyle = sg;
    ctx.strokeStyle = inkLine;
    ctx.lineWidth = 1.4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(shoulder.x + nx * topW, shoulder.y + ny * topW);
    ctx.quadraticCurveTo(elbow.x + nx * (topW * 0.86), elbow.y + ny * (topW * 0.86), cuffTop.x, cuffTop.y);
    ctx.lineTo(cuffBot.x, cuffBot.y);
    ctx.quadraticCurveTo(bellyX, bellyY, shoulder.x - nx * topW, shoulder.y - ny * topW);
    ctx.closePath();
    ctx.fill();
    if (!silhouetteOnly) {
      ctx.stroke();
      // 烧焦炽红袖口滚边
      ctx.strokeStyle = emberEdge;
      ctx.lineWidth = 2.0;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cuffTop.x, cuffTop.y); ctx.lineTo(cuffBot.x, cuffBot.y); ctx.stroke();
    }

    // 2) 焦红束腕前臂（锥形一体过渡至手爪）
    const fx = hand.x - cuffX, fy = hand.y - cuffY;
    const fd = Math.hypot(fx, fy) || 1;
    const fnx = -fy / fd, fny = fx / fd;
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : (isNearArm ? '#7c140d' : '#4e0d09');
    ctx.strokeStyle = inkLine;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(cuffX + fnx * 4.0, cuffY + fny * 4.0);
    ctx.lineTo(hand.x + fnx * 2.6, hand.y + fny * 2.6);
    ctx.lineTo(hand.x - fnx * 2.6, hand.y - fny * 2.6);
    ctx.lineTo(cuffX - fnx * 4.0, cuffY - fny * 4.0);
    ctx.closePath();
    ctx.fill();
    if (!silhouetteOnly) ctx.stroke();

    // 3) 伸展抓握的燃烧赤红鬼爪（手掌 + 3 根曲指！）
    const hAng = Math.atan2(fy, fx);
    ctx.save();
    ctx.translate(hand.x, hand.y);
    ctx.rotate(hAng);
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : (isFusing ? '#ff9834' : '#d62e16');
    ctx.strokeStyle = inkLine;
    ctx.lineWidth = 1.15;
    ctx.beginPath(); ctx.ellipse(1.5, 0, 3.8, 3.0, 0, 0, Math.PI * 2); ctx.fill();
    if (!silhouetteOnly) {
      ctx.stroke();
      ctx.strokeStyle = isFusing ? '#fff0a6' : '#ff7224';
      ctx.lineWidth = 1.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(3.5, -2.0); ctx.lineTo(8.5, -3.2);
      ctx.moveTo(4.0,  0.0); ctx.lineTo(9.4,  0.2);
      ctx.moveTo(3.2,  2.0); ctx.lineTo(7.8,  3.6);
      ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
  };

  // === 3) 破烂燃烧后披残巾（随僵尸踉跄步态向后飞扬！） ===
  const flapSw = Math.sin(nowS * 2.2 + seed) * 6.5;
  ctx.save();
  const cloakG = ctx.createLinearGradient(chest.x, chest.y, pelvis.x - 28, pelvis.y + 30);
  if (silhouetteOnly) { cloakG.addColorStop(0, INK.CHAR); cloakG.addColorStop(1, INK.CHAR); }
  else {
    cloakG.addColorStop(0, '#4a0d09');
    cloakG.addColorStop(0.55, isFusing ? '#e64818' : '#9c180f');
    cloakG.addColorStop(1, isFusing ? '#ffd268' : '#e84418');
  }
  ctx.fillStyle = cloakG;
  ctx.strokeStyle = inkLine;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(shNear.x - 2, shNear.y - 2);
  ctx.quadraticCurveTo(pelvis.x - 18 + flapSw * 0.4, pelvis.y + 6, pelvis.x - 30 + flapSw, pelvis.y + 28);
  ctx.lineTo(pelvis.x - 21 + flapSw * 0.8, pelvis.y + 20);
  ctx.lineTo(pelvis.x - 16 + flapSw * 0.7, pelvis.y + 32);
  ctx.lineTo(pelvis.x - 6, pelvis.y + 18);
  ctx.closePath();
  ctx.fill();
  if (!silhouetteOnly) {
    ctx.stroke();
    ctx.strokeStyle = emberEdge;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(pelvis.x - 30 + flapSw, pelvis.y + 28);
    ctx.lineTo(pelvis.x - 21 + flapSw * 0.8, pelvis.y + 20);
    ctx.lineTo(pelvis.x - 16 + flapSw * 0.7, pelvis.y + 32);
    ctx.stroke();
  }
  ctx.restore();

  // === 4) 远侧腿 & 远侧平伸僵尸臂 ===
  const farFootX  = -2 - strideSin * 14.5;
  const farFootY  = -Math.max(0, -strideSin) * 7.5;
  const nearFootX =  3 + strideSin * 15.5;
  const nearFootY = -Math.max(0,  strideSin) * 5.5;
  drawBurningLeg(hipFar, farFootX, farFootY, false);

  const armJiggle = Math.sin(ph * 1.1) * 4.5;
  const farHandT = isFusing
    ? { x: chest.x + 28, y: chest.y - 12 + armJiggle * 0.35 }
    : { x: chest.x + 31, y: chest.y - 5  - armJiggle * 0.5 };
  drawBurningZombieArm(shFar, farHandT, false);

  // === 5) 焦红裂甲微驼躯干 + 残破燃烧战裙下摆 + 炙亮熔岩胸甲裂隙 ===
  const shL = { x: shFar.x + 4.5,  y: shFar.y - 2.5 };
  const shR = { x: shNear.x - 4.5, y: shNear.y - 1.5 };
  const wL  = { x: waist.x + 9.2,  y: waist.y + 1.0 };
  const wR  = { x: waist.x - 9.2,  y: waist.y + 1.5 };
  const hL  = { x: pelvis.x + 11.0, y: pelvis.y + 6.0 };
  const hR  = { x: pelvis.x - 11.5, y: pelvis.y + 6.0 };

  ctx.save();
  // 5a) 裂甲焦红战躯
  const torsoG = ctx.createLinearGradient(0, shL.y, 0, hL.y);
  if (silhouetteOnly) { torsoG.addColorStop(0, INK.CHAR); torsoG.addColorStop(1, INK.CHAR); }
  else if (hitGlow) { torsoG.addColorStop(0, '#fff0be'); torsoG.addColorStop(1, '#c82c14'); }
  else {
    torsoG.addColorStop(0, isFusing ? '#ff6e20' : '#a81c10');
    torsoG.addColorStop(0.45, isFusing ? '#e03614' : '#7a130c');
    torsoG.addColorStop(1, '#2b0806');
  }
  ctx.fillStyle = torsoG;
  ctx.strokeStyle = inkLine;
  ctx.lineWidth = 1.65;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(shL.x, shL.y);
  ctx.quadraticCurveTo(wL.x, wL.y, hL.x, hL.y);
  ctx.lineTo(hR.x, hR.y);
  ctx.quadraticCurveTo(wR.x, wR.y, shR.x, shR.y);
  ctx.closePath();
  ctx.fill();
  if (!silhouetteOnly) {
    ctx.stroke();
    // 焦黑残破胸甲片 + 从甲缝迸射的熔岩赤金火脉！
    ctx.fillStyle = isFusing ? '#4a140d' : '#2c0a08';
    ctx.strokeStyle = emberEdge;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(shL.x - 2, shL.y + 3);
    ctx.lineTo(shR.x + 3, shR.y + 3);
    ctx.lineTo(wR.x + 2, wR.y);
    ctx.lineTo(wL.x - 2, wL.y);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // 胸口裂开的「炽金燃魂火缝」（取代圆点，极富工笔质感！）
    ctx.strokeStyle = emberCore;
    ctx.lineWidth = isFusing ? 2.6 : 1.9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(chest.x - 4, chest.y - 2);
    ctx.lineTo(chest.x + 3, chest.y + 6);
    ctx.lineTo(waist.x - 2, waist.y - 1);
    ctx.moveTo(chest.x + 3, chest.y + 6);
    ctx.lineTo(chest.x + 7, chest.y + 11);
    ctx.stroke();

    // 焦红残破束腰带
    ctx.fillStyle = '#380b08';
    ctx.strokeStyle = emberEdge;
    ctx.lineWidth = 1.25;
    ctx.beginPath(); ctx.roundRect(waist.x - 10, waist.y - 2.5, 20, 5.2, 1.5); ctx.fill(); ctx.stroke();
  }
  ctx.restore();

  // 5b) 近侧腿（画在战躯之后、前残裙之前，保证自然遮挡）
  drawBurningLeg(hipNear, nearFootX, nearFootY, true);

  // 5c) 垂落大腿前侧的焦红残破战裙下摆（锯齿灼边）
  ctx.save();
  const skirtG = ctx.createLinearGradient(0, pelvis.y, 0, pelvis.y + 24);
  if (silhouetteOnly) { skirtG.addColorStop(0, INK.CHAR); skirtG.addColorStop(1, INK.CHAR); }
  else {
    skirtG.addColorStop(0, '#5a0f0a');
    skirtG.addColorStop(0.65, isFusing ? '#e64618' : '#b82012');
    skirtG.addColorStop(1, isFusing ? '#ffd872' : '#ff5e1c');
  }
  ctx.fillStyle = skirtG;
  ctx.strokeStyle = inkLine;
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.moveTo(hR.x + 1, hR.y - 2);
  ctx.lineTo(hL.x - 1, hL.y - 2);
  ctx.lineTo(hL.x + 4, hL.y + 18);
  ctx.lineTo(pelvis.x + 2, hL.y + 11);
  ctx.lineTo(pelvis.x - 4, hL.y + 20);
  ctx.lineTo(hR.x - 3, hR.y + 14);
  ctx.closePath();
  ctx.fill();
  if (!silhouetteOnly) ctx.stroke();
  ctx.restore();

  const emberFrame = !silhouetteOnly && !hitGlow && combatCell('ember_revenant',
    currentOctant(enemy));
  const nearHandT = isFusing
    ? { x: chest.x + 24, y: chest.y - 2 - armJiggle * 0.35 }
    : { x: chest.x + 28, y: chest.y + 4  + armJiggle * 0.5 };
  const armBehind = emberFrame && currentOctant(enemy) >= 5;
  if (armBehind) drawBurningZombieArm(shNear, nearHandT, true);
  if (emberFrame) {
    // The limb painter is in facing-local space. Cancel that reflection
    // around the neck so the separately authored left views remain intact.
    ctx.save();
    ctx.translate(neck.x, neck.y);
    ctx.scale(f, 1);
    const pivot = { x: 0, y: 0 };
    drawTurnCoat(ctx, emberFrame, pivot, { x: f * (pelvis.x - neck.x), y: pelvis.y - neck.y }, 1, 0);
    drawTurnHead(ctx, emberFrame, pivot, 1, f * (isFusing ? -.2 : .22 + Math.sin(ph) * .09));
    ctx.restore();
  } else {
    // === 6) 颈柱 + 微低歪斜的燃烧赤红头颅 + 裂纹焦铁残盔 + 燃烧赤红战缨（彻底零白骨！） ===
    ctx.save();
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#520e0a';
    ctx.beginPath();
    ctx.moveTo(head.x - 4.5, head.y + 2);
    ctx.lineTo(head.x + 4.5, head.y + 2);
    ctx.lineTo(chest.x + 8.5, chest.y + 3);
    ctx.lineTo(chest.x - 8.5, chest.y + 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(head.x, head.y);
    ctx.rotate(isFusing ? -0.20 : (0.22 + Math.sin(ph) * 0.09));

    // 焦红阴影武者侧颜（非胶囊、非白骨，被战盔压低阴影且隐隐透出火红！）
    const faceG = ctx.createRadialGradient(2, 0, 1.5, 0, 1, 10.5);
    if (silhouetteOnly) { faceG.addColorStop(0, INK.CHAR); faceG.addColorStop(1, INK.CHAR); }
    else {
      faceG.addColorStop(0, isFusing ? '#ff9428' : '#b82214');
      faceG.addColorStop(0.65, isFusing ? '#c62812' : '#5e100b');
      faceG.addColorStop(1, '#260705');
    }
    ctx.fillStyle = faceG;
    ctx.strokeStyle = inkLine;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 1.4, 8.2, 8.8, 0.08, 0, Math.PI * 2);
    ctx.fill();
    if (!silhouetteOnly) ctx.stroke();

    // 歪斜龟裂的「边军焦铁残盔」（压低眉檐、盔身焦黑裂出赤红火缝！）
    ctx.save();
    ctx.rotate(-0.14);
    const helmG = ctx.createLinearGradient(0, -16, 0, 2);
    if (silhouetteOnly) { helmG.addColorStop(0, INK.CHAR); helmG.addColorStop(1, INK.CHAR); }
    else {
      helmG.addColorStop(0, isFusing ? '#8c2212' : '#4a120d');
      helmG.addColorStop(0.55, '#2b0907');
      helmG.addColorStop(1, '#180504');
    }
    ctx.fillStyle = helmG;
    ctx.strokeStyle = inkLine;
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    ctx.moveTo(-12.5, -1.0);
    ctx.quadraticCurveTo(-11.0, -14.0, 0, -16.5);
    ctx.quadraticCurveTo(11.5, -13.5, 13.0, -0.5);
    ctx.quadraticCurveTo(0, 2.5, -12.5, -1.0);
    ctx.closePath();
    ctx.fill();
    if (!silhouetteOnly) {
      ctx.stroke();
      // 铁盔焦红灼亮沿边 + 盔顶裂开火缝
      ctx.strokeStyle = emberEdge;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-11.5, -1.0); ctx.quadraticCurveTo(0, 1.8, 12.0, -0.5);
      ctx.moveTo(-1.0, -15.5); ctx.lineTo(2.0, -8.5); ctx.lineTo(-1.5, -3.5);
      ctx.stroke();
      // 盔后自然低垂的短焦红护颈布（顺肩下垂，绝不朝天竖成尖角！）
      const plSw = Math.sin(nowS * 2.2 + seed) * 2.4;
      ctx.fillStyle = isFusing ? '#b82812' : '#580e0a';
      ctx.strokeStyle = inkLine;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-9.5, -1.0);
      ctx.quadraticCurveTo(-13.5, 6.0, -12.5 + plSw, 13.5);
      ctx.lineTo(-6.5 + plSw * 0.5, 10.5);
      ctx.lineTo(-5.0, 0.5);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
    ctx.restore();

    // 盔檐下凌厉炽亮的一对金白火目
    if (!silhouetteOnly) {
      ctx.fillStyle = isFusing ? '#ffffff' : '#ffea94';
      ctx.beginPath();
      ctx.ellipse(4.4, 1.6, 2.6, 1.25, -0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff6a1c';
      ctx.beginPath();
      ctx.arc(4.8, 1.6, 3.6, 0, Math.PI * 2);
      ctx.globalAlpha *= 0.35;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  if (!armBehind) drawBurningZombieArm(shNear, nearHandT, true);

  // 8) 铸铁火肩甲（扣在近侧肩头，让整体剪影与严拓/守军完全同源！）
  ctx.save();
  ctx.translate(shNear.x, shNear.y);
  ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#380b08';
  ctx.strokeStyle = silhouetteOnly ? INK.CHAR : emberEdge;
  ctx.lineWidth = 1.45;
  ctx.beginPath();
  ctx.ellipse(0, -1, 8.8, 5.6, -0.25, 0, Math.PI * 2);
  ctx.fill();
  if (!silhouetteOnly) ctx.stroke();
  ctx.restore();

  ctx.restore();
}


/** Phase E1-R2 非人形雨林猛兽「泽沼巨蟾」专属工笔水墨绘制器 */
function drawMireToadInk(ctx, enemy, { silhouetteOnly = false, actorScale = 0.62 } = {}) {
  const f = enemy.faceSign || 1;
  const sc = (enemy.scale || 1.44) * actorScale;
  const gx = enemy.x;
  const gy = enemy.y;
  const elevLift = enemy.elevVisual || 0;
  const t = performance.now() * 0.005;
  const move = enemy.combat && enemy.combat.activeMove;
  const p = move ? clamp((enemy.combat.elapsed || 0) / Math.max(0.05, move.duration), 0, 1) : 0;
  const isFlipped = Boolean((enemy.toadFlipTimer || 0) > 0 && enemy.animState !== 'dead');
  const leapLift = (move && move.id === 'mt_leap_crush' && p > 0.22 && p < 0.68)
    ? Math.sin(((p - 0.22) / 0.46) * Math.PI) * 86 * sc
    : Math.abs(Math.sin((enemy.gaitPhase || 0) * Math.PI * 2)) * (enemy.moveBlend || 0) * 16 * sc;
  const throatPulse = 1 + 0.18 * Math.sin(t * (move ? 3.8 : 1.6));
  const dead = enemy.animState === 'dead';

  ctx.save();
  if (Math.abs(elevLift) > 0.1) ctx.translate(0, -elevLift);
  ctx.translate(gx, gy);

  if (!silhouetteOnly) {
    const shScale = clamp(1 - leapLift / (140 * sc), 0.55, 1.0);
    ctx.fillStyle = 'rgba(10, 26, 18, 0.38)';
    ctx.beginPath(); ctx.ellipse(0, 5 * sc, 48 * sc * shScale, 16 * sc * shScale, 0, 0, Math.PI * 2); ctx.fill();
  }

  if (!silhouetteOnly && move && move.id === 'mt_leap_crush' && p < 0.68) {
    ctx.strokeStyle = `rgba(234, 72, 48, ${(0.45 + 0.35 * Math.sin(t * 10)).toFixed(3)})`;
    ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.ellipse(0, 4 * sc, 54 * sc, 20 * sc, 0, 0, Math.PI * 2); ctx.stroke();
  }

  ctx.translate(0, -leapLift);
  if (isFlipped || dead) {
    ctx.translate(0, -18 * sc);
    ctx.scale(f * sc, -sc * 0.88);
  } else {
    ctx.scale(f * sc, sc);
  }

  ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#1c4630';
  ctx.strokeStyle = '#0d1c14';
  ctx.lineWidth = 1.65;
  ctx.beginPath(); ctx.ellipse(-28, -14, 21, 14, -0.32, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-44, 2); ctx.lineTo(-18, 2); ctx.lineTo(-22, -6); ctx.lineTo(-48, -3);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  const bg = ctx.createRadialGradient(-8, -34, 6, 0, -20, 48);
  if (silhouetteOnly) {
    bg.addColorStop(0, INK.CHAR); bg.addColorStop(1, INK.CHAR);
  } else if (enemy.hitFlash > 0) {
    bg.addColorStop(0, '#ecfff4'); bg.addColorStop(1, '#68cc94');
  } else if (isFlipped) {
    bg.addColorStop(0, '#e8e0c2'); bg.addColorStop(0.65, '#c2b896'); bg.addColorStop(1, '#6e765c');
  } else {
    bg.addColorStop(0, '#4c865e');
    bg.addColorStop(0.48, '#28583f');
    bg.addColorStop(0.84, '#183a2a');
    bg.addColorStop(1, '#0f241a');
  }
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.ellipse(0, -22, 42, 25, -0.15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  if (!silhouetteOnly && !isFlipped) {
    for (const [wx, wy, wr] of [[-20, -34, 5.2], [-6, -40, 6.2], [9, -35, 4.8], [-24, -22, 4.6], [-8, -26, 5.4], [6, -24, 4.0]]) {
      ctx.fillStyle = 'rgba(16, 40, 26, 0.72)';
      ctx.beginPath(); ctx.arc(wx, wy, wr, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(116, 184, 126, 0.45)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }
  }

  if (!silhouetteOnly) {
    const sacCol = (move && move.id === 'mt_venom_spit') ? '#c2f658' : '#dfd274';
    ctx.fillStyle = sacCol;
    ctx.strokeStyle = 'rgba(28, 46, 22, 0.68)';
    ctx.lineWidth = 1.25;
    ctx.beginPath(); ctx.ellipse(27, -11, 17 * throatPulse, 12 * throatPulse, 0.16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255, 252, 212, 0.42)';
    ctx.beginPath(); ctx.ellipse(31, -14, 7 * throatPulse, 4.5 * throatPulse, 0.1, 0, Math.PI * 2); ctx.fill();
  }

  ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#24583c';
  ctx.strokeStyle = '#0d1c14';
  ctx.lineWidth = 1.45;
  ctx.beginPath();
  ctx.moveTo(18, -14); ctx.quadraticCurveTo(34, -6, 32, 4); ctx.lineTo(18, 4);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#1e4a32';
  ctx.beginPath(); ctx.arc(21, -38, 9.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  if (!silhouetteOnly) {
    ctx.fillStyle = (move && move.unblockable) ? '#ff5232' : '#f7d246';
    ctx.beginPath(); ctx.arc(24, -39, 5.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#121612';
    ctx.beginPath(); ctx.ellipse(25.6, -39, 1.7, 3.8, 0, 0, Math.PI * 2); ctx.fill();
  }

  if (move && move.id === 'mt_tongue_lash' && p >= 0.22 && p <= 0.54 && !silhouetteOnly) {
    const ext = Math.sin(((p - 0.22) / 0.32) * Math.PI);
    ctx.strokeStyle = '#c83e4c';
    ctx.lineWidth = 6.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(32, -20);
    ctx.quadraticCurveTo(32 + 74 * ext, -30, 32 + 148 * ext, -15);
    ctx.stroke();
    ctx.strokeStyle = '#f8a4ac';
    ctx.lineWidth = 2.0;
    ctx.stroke();
  }
  ctx.restore();

  // 泽沼巨蟾在溪湾浅滩潜伏待机时：水面翡翠半透水幕与扩散细涟漪漫过下腹，破水伏击感拉满！
  if (!silhouetteOnly && !dead && leapLift < 4 && (enemy.alertState === 'routine' || enemy.inWater)) {
    ctx.save();
    if (Math.abs(elevLift) > 0.1) ctx.translate(0, -elevLift);
    const wg = ctx.createLinearGradient(gx, gy - 14 * sc, gx, gy + 12 * sc);
    wg.addColorStop(0, 'rgba(42, 134, 128, 0.16)');
    wg.addColorStop(0.55, 'rgba(24, 102, 104, 0.58)');
    wg.addColorStop(1, 'rgba(24, 102, 104, 0)');
    ctx.fillStyle = wg;
    ctx.beginPath(); ctx.ellipse(gx, gy - 2 * sc, 48 * sc, 16 * sc, 0, 0, Math.PI * 2); ctx.fill();
    for (let k = 0; k < 2; k++) {
      const ph = (t * 0.28 + k * 0.5) % 1;
      ctx.strokeStyle = `rgba(222, 252, 246, ${((1 - ph) * 0.50).toFixed(3)})`;
      ctx.lineWidth = 1.25;
      ctx.beginPath(); ctx.ellipse(gx, gy - 1 * sc, (34 + ph * 26) * sc, (12 + ph * 9) * sc, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }
}

function drawSteppeWolfInk(ctx, enemy, { silhouetteOnly = false, actorScale = 0.62 } = {}) {
  const f = enemy.faceSign || 1;
  const sc = (enemy.scale || 1.18) * actorScale;
  const gx = enemy.x;
  const gy = enemy.y;
  const elevLift = enemy.elevVisual || 0;
  const move = enemy.combat && enemy.combat.activeMove;
  const p = move ? clamp((enemy.combat.elapsed || 0) / Math.max(0.05, move.duration), 0, 1) : 0;
  const dead = enemy.animState === 'dead';
  const leapLift = (move && move.id === 'sw_pounce_bite' && p > 0.22 && p < 0.68)
    ? Math.sin(((p - 0.22) / 0.46) * Math.PI) * 44 * sc
    : Math.abs(Math.sin((enemy.gaitPhase || 0) * Math.PI * 2)) * (enemy.moveBlend || 0) * 10 * sc;
  const runStride = Math.sin((enemy.gaitPhase || 0) * Math.PI * 2) * (enemy.moveBlend || 0) * 16;

  ctx.save();
  if (Math.abs(elevLift) > 0.1) ctx.translate(0, -elevLift);
  ctx.translate(gx, gy);

  // 接地斜影
  if (!silhouetteOnly) {
    const shScale = clamp(1 - leapLift / (110 * sc), 0.55, 1.0);
    ctx.fillStyle = 'rgba(22, 24, 16, 0.34)';
    ctx.beginPath(); ctx.ellipse(0, 4 * sc, 42 * sc * shScale, 12 * sc * shScale, 0, 0, Math.PI * 2); ctx.fill();
  }

  ctx.translate(0, -leapLift);
  if (dead) {
    ctx.translate(0, -6 * sc);
    ctx.scale(f * sc, sc * 0.45);
  } else {
    ctx.scale(f * sc, sc);
  }

  const coatDark = silhouetteOnly ? INK.CHAR : '#383632';
  const coatMid  = silhouetteOnly ? INK.CHAR : (enemy.hitFlash > 0 ? '#f6efe0' : '#6a655c');
  const coatLite = silhouetteOnly ? INK.CHAR : '#9c9382';

  // 1) 远侧两腿（后蹬 + 前探，四足奔袭剪影！）
  ctx.strokeStyle = coatDark;
  ctx.lineWidth = 6.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-22, -20); ctx.lineTo(-28 - runStride * 0.7, -8); ctx.lineTo(-24 - runStride, 2);
  ctx.moveTo( 16, -20); ctx.lineTo( 22 + runStride * 0.7, -9); ctx.lineTo( 26 + runStride, 2);
  ctx.stroke();

  // 2) 蓬松狼尾（随风起伏）
  const tailWag = Math.sin(performance.now() * 0.008 + (enemy.x || 0) * 0.02) * 5;
  ctx.strokeStyle = coatMid;
  ctx.lineWidth = 7.4;
  ctx.beginPath();
  ctx.moveTo(-26, -24);
  ctx.quadraticCurveTo(-44, -28 + tailWag * 0.5, -54, -16 + tailWag);
  ctx.stroke();

  // 3) 修长精悍的四足狼躯（宽胸收腹 + 背脊深墨狼鬃！）
  const bg = ctx.createLinearGradient(-30, -34, 24, -10);
  if (silhouetteOnly) { bg.addColorStop(0, INK.CHAR); bg.addColorStop(1, INK.CHAR); }
  else { bg.addColorStop(0, coatLite); bg.addColorStop(0.55, coatMid); bg.addColorStop(1, coatDark); }
  ctx.fillStyle = bg;
  ctx.strokeStyle = '#181614';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-28, -22);
  ctx.quadraticCurveTo(-8, -36, 18, -32);
  ctx.quadraticCurveTo(28, -26, 22, -16);
  ctx.quadraticCurveTo(2, -12, -24, -16);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  // 4) 近侧两腿
  ctx.strokeStyle = coatMid;
  ctx.lineWidth = 6.6;
  ctx.beginPath();
  ctx.moveTo(-18, -19); ctx.lineTo(-22 + runStride * 0.7, -7); ctx.lineTo(-18 + runStride, 3);
  ctx.moveTo( 18, -19); ctx.lineTo( 20 - runStride * 0.7, -8); ctx.lineTo( 22 - runStride, 3);
  ctx.stroke();

  // 5) 尖吻狼首 + 竖立双耳 + 琥珀凶瞳（扑咬张口露白牙！）
  ctx.fillStyle = coatMid;
  ctx.strokeStyle = '#161412';
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.moveTo(14, -34);
  ctx.lineTo(28, -36);
  ctx.lineTo(42, -27);
  ctx.lineTo(28, -21);
  ctx.lineTo(14, -22);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  // 竖立尖狼耳
  ctx.fillStyle = coatDark;
  ctx.beginPath();
  ctx.moveTo(18, -34); ctx.lineTo(15, -45); ctx.lineTo(23, -36); ctx.closePath();
  ctx.moveTo(23, -35); ctx.lineTo(23, -46); ctx.lineTo(28, -35); ctx.closePath();
  ctx.fill();

  if (!silhouetteOnly) {
    ctx.fillStyle = (move && move.id === 'sw_pounce_bite') ? '#ff6438' : '#f2c84c';
    ctx.beginPath(); ctx.arc(27, -30, 2.3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function drawGeneralInk(ctx, bank, enemy, { showSkeleton = false, silhouetteOnly = false, renderMode = 'normal', timeId = 'dusk', shadowSense = false, scoutVision = false, isLockedTarget = false, suppressMurmur = false, actorScale = 0.62 } = {}) {
  if (enemy.isFlameSkull) {
    if (enemy.animState !== 'dead') {
      drawFlameSkullInk(ctx, enemy, { silhouetteOnly, actorScale, timeId });
    }
    return;
  }
  if (enemy.archetype === 'mire_toad') {
    drawMireToadInk(ctx, enemy, { silhouetteOnly, actorScale });
    return;
  }
  if (enemy.archetype === 'steppe_wolf') {
    drawSteppeWolfInk(ctx, enemy, { silhouetteOnly, actorScale });
    return;
  }
  const isInkDomain = renderMode === 'ink_domain';
  const bodySil = silhouetteOnly || isInkDomain;
  const j = resolvePaintPose(enemy);
  if (!j || !j.head) return;

  const elevLift = enemy.elevVisual || 0;
  if (enemy.animState === 'dead') {
    ctx.save();
    if (Math.abs(elevLift) > 0.1) ctx.translate(0, -elevLift);
    if (actorScale !== 1) {
      ctx.translate(enemy.x, enemy.y);
      ctx.scale(actorScale, actorScale);
      ctx.translate(-enemy.x, -enemy.y);
    }
    if (!silhouetteOnly) {
      drawCastInkShadow(ctx, enemy.x, enemy.y, { height: 22 * enemy.scale, radiusX: 44 * enemy.scale, radiusY: 11 * enemy.scale, timeId, shape: 'low', alphaScale: 0.85 });
    }
    drawEnemyCollapseAndFallen(ctx, bank, enemy, silhouetteOnly);
    ctx.restore();
    return;
  }

  ctx.save();
  if (Math.abs(elevLift) > 0.1) ctx.translate(0, -elevLift);
  if (actorScale !== 1) {
    ctx.translate(enemy.x, enemy.y);
    ctx.scale(actorScale, actorScale);
    ctx.translate(-enemy.x, -enemy.y);
  }
  // 受击顿帧期微幅高频震颤：刀锋入肉/砸甲瞬间的物理反冲震感！
  if (enemy.hitFlash > 0.03) {
    const shAmp = Math.min(4.8, enemy.hitFlash * 24);
    const shT = performance.now() * 0.095 + enemy.x * 0.1;
    ctx.translate(Math.sin(shT) * shAmp, Math.cos(shT * 1.3) * shAmp * 0.35);
  }
  const f = enemy.faceSign;
  const sc = enemy.scale;
  const arch = enemy.archetype;
  if (!silhouetteOnly && typeof enemy.stealthAlpha === 'number' && enemy.stealthAlpha < 0.99) {
    ctx.globalAlpha *= clamp(enemy.stealthAlpha, 0.09, 1.0);
  }
  const armorType = enemy.profile.armorType;
  const isHeavy = armorType === 'heavy';
  const isCloth = armorType === 'cloth';

  // 玄墨剑境保持各人物工笔线描锐利度（不再叠加模糊白边光晕！）

  // 0. 冲刺/扑斩残影
  if (!bodySil) {
    for (const af of enemy.afterimages) {
      const r = af.life / af.maxLife;
      ctx.save();
      ctx.globalAlpha = r * 0.24;
      if (isHeavy) {
        drawInkSilhouetteSheet(ctx, af.capeTop, af.capeBot, {
          fillTop: '#5e1a15', fillBot: INK.LIGHT, rimLight: false, hemNotch: true, silhouetteOnly: false,
        });
      }
      drawCalligraphicRibbon(ctx, [af.joints.pelvis, af.joints.chest, af.joints.head], {
        wStart: 14, wMid: 18, wEnd: 9, fillStyle: INK.LIGHT, dryStreaks: 1,
      });
      ctx.restore();
    }
  }

  // 1. 3/4 俯视角统一斜向长影 + 接地暗晕
  if (!silhouetteOnly) {
    const jumpScale = clamp(1 - (j.jumpOff || 0) / 110, 0.55, 1.0);
    const midX = (j.footNear.x + j.footFar.x) * 0.5;
    const span = Math.abs(j.footNear.x - j.footFar.x);
    drawCastInkShadow(ctx, midX, enemy.y + 1, {
      height: (arch === 'general' ? 108 : 88) * sc,
      radiusX: (22 * sc + span * 0.26) * jumpScale,
      radiusY: 9.0 * sc * jumpScale,
      timeId,
      shape: 'human',
      alphaScale: jumpScale,
    });
  }

  // 1.5 红印「危」或二阶段狂势聚煞丝
  const mv = enemy.combat.activeMove;
  const moveProg = mv ? enemy.combat.elapsed / mv.duration : 0;
  if (mv && (mv.unblockable || mv.gatherEnd) && moveProg < mv.activeStart) {
    drawGatherQiWisps(ctx, j.weapon.gripPos.x, j.weapon.gripPos.y, moveProg / Math.max(0.05, mv.activeStart), true, performance.now() * 0.001, silhouetteOnly);
  }

  // 2. 披风/沙巾后幅（弓手背负羽箭箭囊）
  if (arch === 'archer') {
    drawBackQuiver(ctx, j, f, sc, silhouetteOnly);
  }
  if (arch === 'general' || arch === 'xiewujiu' || arch === 'chile_windlord' || arch === 'thunder_lord') {
    drawInkSilhouetteSheet(ctx, enemy.capeTop.nodes, enemy.capeMid.nodes, {
      fillTop: arch === 'xiewujiu' ? '#1c1522' : (arch === 'thunder_lord' ? (enemy.phase2 ? '#3e2964' : '#261d3a') : (arch === 'chile_windlord' ? (enemy.phase2 ? '#9c3a1c' : '#743b1e') : '#471814')), fillBot: '#191114',
      alpha: silhouetteOnly ? 1 : 0.92, rimLight: false, folds: [{ bias: 0.45, dark: true }], hemNotch: true, silhouetteOnly,
    });
  } else if (arch === 'shen') {
    // 沈孤鸿已自带双摆宽袍大袖，此处不再叠画旧版 Verlet 披风片（彻底消除多余背片与拉丝隐患！）
  } else if (arch === 'chiwei') {
    drawInkSilhouetteSheet(ctx, enemy.capeTop.nodes, enemy.capeMid.nodes, {
      fillTop: enemy.phase2 ? '#3e1818' : '#211c1e',
      fillBot: enemy.phase2 ? '#8f221b' : '#581c1a',
      alpha: silhouetteOnly ? 1 : 0.92, rimLight: false, hemNotch: true, silhouetteOnly,
    });
  } else if (arch === 'raider') {
    drawInkSilhouetteSheet(ctx, enemy.capeTop.nodes, enemy.capeMid.nodes, {
      fillTop: '#4a3b2c', fillBot: '#2c2219',
      alpha: silhouetteOnly ? 1 : 0.88, rimLight: false, hemNotch: true, silhouetteOnly,
    });
  }

  // 2.5 沈孤鸿脚下旋风雪弧（将老者稳健弓步与雪地自然融为一体，告别贴纸悬浮感！）
  if (arch === 'shen' && !silhouetteOnly && enemy.awake) {
    const tSw = performance.now() * 0.0028;
    const midX = (j.footNear.x + j.footFar.x) * 0.5;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = enemy.phase2 ? 'rgba(42, 66, 82, 0.34)' : 'rgba(136, 178, 198, 0.32)';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(midX, enemy.y + 1, 46 * sc, 15 * sc, 0, tSw, tSw + Math.PI * 1.15); ctx.stroke();
    ctx.strokeStyle = 'rgba(240, 248, 252, 0.65)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(midX, enemy.y - 1, 38 * sc, 12 * sc, 0, tSw + 2.4, tSw + 2.4 + Math.PI * 0.95); ctx.stroke();
    ctx.restore();
  }

  // 3. 远侧腿（长袍角色沈孤鸿/赤苇/谢无咎双腿均先于袍摆绘制，由宽袍衣裾自然垂覆于大腿与膝部之上！）
  const isRobedMaster = (arch === 'shen' || arch === 'chiwei' || arch === 'xiewujiu' || arch === 'liuqinglan');
  drawEnemyLeg(ctx, j.hipFar, j.kneeFar, j.footFar, f, sc, {
    fillLeg: silhouetteOnly ? INK.CHAR : (arch === 'shen' ? '#46525c' : arch === 'vine_hunter' ? '#233b2e' : arch === 'dart_stalker' ? '#1e3024' : INK.LIGHT),
    fillGreave: arch === 'shen' ? '#242c32' : arch === 'vine_hunter' ? '#2c4234' : INK.HEAVY,
    bootPitch: j.bootPitchFar || 0,
    armorType, silhouetteOnly,
    inkOutlined: arch === 'shen',
    arch,
  });
  if (isRobedMaster) {
    drawEnemyLeg(ctx, j.hipNear, j.kneeNear, j.footNear, f, sc, {
      fillLeg: silhouetteOnly ? INK.CHAR : (arch === 'shen' ? '#2c363e' : '#261e20'),
      fillGreave: arch === 'shen' ? '#1a2026' : INK.CHAR,
      bootPitch: j.bootPitchNear || 0,
      armorType, silhouetteOnly,
      inkOutlined: arch === 'shen',
    });
  }

  // Both arm passes move with their equipment. Never mirror a solved weapon.
  function drawOffArm() {
    // 4. 远侧臂（沈孤鸿用宽袍大袖 + 剑指；其余沿用兵种手臂）
    if (arch === 'shen') {
      drawElderWideSleeveArm(ctx, j.shFar, j.elbowFar, j.handFar, f, sc, { isNear: false, isPhase2: Boolean(enemy.phase2), silhouetteOnly });
    } else {
      drawEnemyArm(ctx, j.shFar, j.elbowFar, j.handFar, f, sc, {
        fillArm: silhouetteOnly ? INK.CHAR : (isCloth ? '#4a3f34' : INK.HEAVY),
        armorType, silhouetteOnly, arch, isNear: false,
        phase2: Boolean(enemy.phase2), phase3: Boolean(enemy.phase3),
      });
    }
  }
  if (!j.farForward) drawOffArm();
  if (j.nearBehind) drawWeaponArm();
  if (enemy.holdingFlask && !silhouetteOnly) {
    ctx.save();
    ctx.fillStyle = '#784a2a';
    ctx.strokeStyle = INK.CHAR;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(j.handFar.x + f * 3, j.handFar.y - 3, 5.5, 7.2, f * -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  if (arch === 'dart_stalker') {
    const tDs = typeof performance !== 'undefined' ? performance.now() * 0.004 : 0;
    const sw = Math.sin(tDs + (enemy.x || 0) * 0.02) * 2.5 * sc;
    ctx.save();
    const fronds = [
      { ox: -14, oy: -4,  rx: 22, ry: 8.5, ang: -0.42, col: '#1f4e32' },
      { ox: -18, oy:  8,  rx: 24, ry: 9.0, ang: -0.68, col: '#2a6b42' },
      { ox: -11, oy: -12, rx: 19, ry: 7.5, ang: -0.18, col: '#3b8c56' },
      { ox: -15, oy: 19,  rx: 20, ry: 7.5, ang: -0.88, col: '#1c442c' },
    ];
    for (let fi = 0; fi < fronds.length; fi++) {
      const fr = fronds[fi];
      ctx.save();
      ctx.translate(j.chest.x + f * fr.ox * sc + sw * 0.4, j.chest.y + fr.oy * sc);
      ctx.rotate(f * fr.ang);
      ctx.fillStyle = silhouetteOnly ? INK.CHAR : fr.col;
      ctx.strokeStyle = '#102418';
      ctx.lineWidth = 1.05;
      ctx.beginPath(); ctx.ellipse(0, 0, fr.rx * sc, fr.ry * sc, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  if ((arch === 'vine_hunter' || arch === 'vineguard') && !silhouetteOnly) {
    const tVh = typeof performance !== 'undefined' ? performance.now() * 0.006 : 0;
    const wv = Math.sin(tVh + (enemy.x || 0) * 0.02) * 5.0 * sc;
    ctx.save();
    ctx.strokeStyle = '#b83428';
    ctx.lineWidth = 3.8 * sc;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(j.waist.x - f * 6 * sc, j.waist.y);
    ctx.quadraticCurveTo(j.waist.x - f * 24 * sc, j.waist.y + 4 * sc + wv * 0.4, j.waist.x - f * 42 * sc, j.waist.y + 14 * sc + wv);
    ctx.stroke();
    ctx.restore();
  }

  if (arch === 'moss_brute' && enemy.sporeSacIntact) {
    const sx = j.chest.x - f * 20 * sc;
    const sy = j.chest.y - 6 * sc;
    const pulse = 1 + 0.09 * Math.sin(performance.now() * 0.0065);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(pulse, 2 - pulse);
    if (!silhouetteOnly) {
      const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 34 * sc);
      glow.addColorStop(0, 'rgba(116, 255, 184, 0.56)');
      glow.addColorStop(0.55, 'rgba(54, 186, 122, 0.24)');
      glow.addColorStop(1, 'rgba(54, 186, 122, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(0, 0, 34 * sc, 0, Math.PI * 2); ctx.fill();
    }
    const lobes = [
      [-f * 5 * sc,  7 * sc, 13.5 * sc, 13.0 * sc, '#32a066'],
      [ f * 2 * sc, -9 * sc, 12.0 * sc, 11.5 * sc, '#64e6a2'],
      [-f * 1 * sc,  0,      15.5 * sc, 16.5 * sc, '#4ad088'],
    ];
    for (const [lx, ly, rx, ry, col] of lobes) {
      ctx.fillStyle = silhouetteOnly ? INK.CHAR : col;
      ctx.strokeStyle = '#12281c';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(lx, ly, rx, ry, -f * 0.20, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    if (!silhouetteOnly) {
      ctx.fillStyle = '#e4fff0';
      ctx.beginPath(); ctx.arc(-f * 3 * sc, -6 * sc, 3.6 * sc, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc( f * 4 * sc,  4 * sc, 2.8 * sc, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(-f * 7 * sc,  7 * sc, 2.2 * sc, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  if (arch === 'liuqinglan' && !silhouetteOnly && enemy.awake) {
    const tM = performance.now() * 0.0032;
    const midX = (j.footNear.x + j.footFar.x) * 0.5;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = enemy.phase2 ? 'rgba(62, 224, 152, 0.48)' : 'rgba(54, 156, 118, 0.30)';
    ctx.lineWidth = enemy.phase2 ? 2.8 : 1.8;
    ctx.beginPath(); ctx.ellipse(midX, enemy.y + 1, 44 * sc, 14 * sc, 0, tM, tM + Math.PI * 1.25); ctx.stroke();
    if (enemy.phase2) {
      ctx.strokeStyle = 'rgba(182, 255, 222, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(midX, enemy.y - 1, 34 * sc, 11 * sc, 0, tM + 2.2, tM + 3.4); ctx.stroke();
    }
    // M3 「翠扇瘴盾」纯水墨视觉环（环绕躯干的碧墨旋雾与翠叶灵弧，碎盾后消散！）
    if (enemy.miasmaShieldActive) {
      const shFrac = Math.max(0.25, (enemy.miasmaShield || 100) / (enemy.maxMiasmaShield || 100));
      const cy = j.waist.y - 10 * sc;
      const sg = ctx.createRadialGradient(midX, cy, 10 * sc, midX, cy, 52 * sc);
      sg.addColorStop(0, `rgba(110, 242, 186, ${(0.08 * shFrac).toFixed(3)})`);
      sg.addColorStop(0.72, `rgba(52, 198, 142, ${(0.22 * shFrac).toFixed(3)})`);
      sg.addColorStop(1, 'rgba(24, 72, 54, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.ellipse(midX, cy, 46 * sc, 54 * sc, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = `rgba(138, 252, 206, ${(0.68 * shFrac).toFixed(3)})`;
      ctx.lineWidth = 2.4 * sc;
      ctx.beginPath(); ctx.ellipse(midX, cy, 40 * sc, 46 * sc, -0.18, tM * 1.4, tM * 1.4 + Math.PI * 1.15); ctx.stroke();
      ctx.strokeStyle = `rgba(34, 114, 84, ${(0.58 * shFrac).toFixed(3)})`;
      ctx.lineWidth = 1.8 * sc;
      ctx.beginPath(); ctx.ellipse(midX, cy, 44 * sc, 49 * sc, 0.22, -tM * 1.2, -tM * 1.2 + Math.PI * 0.95); ctx.stroke();
    }
    ctx.restore();
  }

  // M3 呼延朔视觉预警（零文字！）：1) 长风破阵突地面双风轨；2) 吹角聚狼金声波纹！
  // N3 玄墨大都督 · 谢无咎纯视觉预警（零文字！）：1) 独断赤沙居合赤金双轨；2) 血月聚墨阵头顶赤墨法环！
  if (arch === 'xiewujiu' && !silhouetteOnly && enemy.combat && enemy.combat.activeMove) {
    const mv = enemy.combat.activeMove;
    const pMv = clamp((enemy.combat.elapsed || 0) / Math.max(0.01, mv.duration || 1), 0, 1);
    if (mv.xieIaidoRail && pMv < 0.66) {
      const ang = typeof enemy.facing === 'number' ? enemy.facing : (f === 1 ? 0 : Math.PI);
      const railLen = 330 * sc;
      const dx = Math.cos(ang);
      const dy = Math.sin(ang) * 0.76;
      const px = -dy;
      const py = dx * 0.65;
      const pulse = 0.62 + 0.34 * Math.sin(performance.now() * 0.028);
      const alpha = (pMv < 0.34 ? 0.90 : 0.58) * pulse;
      ctx.save();
      ctx.lineCap = 'round';
      for (const side of [-1, 1]) {
        const ox = px * 22 * sc * side;
        const oy = py * 22 * sc * side;
        ctx.strokeStyle = `rgba(232, 68, 72, ${(alpha * 0.88).toFixed(3)})`;
        ctx.lineWidth = 2.8 * sc;
        ctx.beginPath();
        ctx.moveTo(enemy.x + ox, enemy.y + oy);
        ctx.lineTo(enemy.x + dx * railLen + ox, enemy.y + dy * railLen + oy);
        ctx.stroke();
      }
      ctx.strokeStyle = `rgba(248, 206, 118, ${(alpha * 0.68).toFixed(3)})`;
      ctx.lineWidth = 1.8 * sc;
      ctx.setLineDash([14, 8]);
      ctx.beginPath();
      ctx.moveTo(enemy.x + dx * 24, enemy.y + dy * 24);
      ctx.lineTo(enemy.x + dx * (railLen + 22), enemy.y + dy * (railLen + 22));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    } else if (mv.isXieRitual && !enemy.combat.xieRitualFired) {
      const tR = performance.now() * 0.010;
      const hx = j.head.x;
      const hy = j.head.y - 28 * sc;
      ctx.save();
      for (let k = 0; k < 2; k++) {
        const u = (pMv * 2.5 + k * 0.5) % 1;
        ctx.strokeStyle = `rgba(228, 62, 74, ${((1 - u) * 0.86).toFixed(3)})`;
        ctx.lineWidth = (3.0 - u * 1.4) * sc;
        ctx.beginPath();
        ctx.ellipse(hx, hy, (20 + u * 72) * sc, (11 + u * 36) * sc, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = `rgba(242, 198, 108, ${(0.56 + 0.34 * Math.sin(tR * 2.4)).toFixed(3)})`;
      ctx.lineWidth = 2.2 * sc;
      ctx.beginPath();
      ctx.ellipse(enemy.x, enemy.y + 2, 54 * sc, 17 * sc, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // N2 陆沧霆纯视觉预警（零文字！）：1) 雷霆贯穹突地面苍紫双电轨；2) 引雷聚穹头顶紫墨雷环！
  if (arch === 'thunder_lord' && !silhouetteOnly && enemy.combat && enemy.combat.activeMove) {
    const mv = enemy.combat.activeMove;
    const pMv = clamp((enemy.combat.elapsed || 0) / Math.max(0.01, mv.duration || 1), 0, 1);
    if (mv.thunderRailTelegraph && pMv < 0.74) {
      const ang = typeof enemy.facing === 'number' ? enemy.facing : (f === 1 ? 0 : Math.PI);
      const railLen = 290 * sc;
      const dx = Math.cos(ang);
      const dy = Math.sin(ang) * 0.76;
      const px = -dy;
      const py = dx * 0.65;
      const pulse = 0.60 + 0.36 * Math.sin(performance.now() * 0.025);
      const alpha = (pMv < 0.34 ? 0.88 : 0.56) * pulse;
      ctx.save();
      ctx.lineCap = 'round';
      for (const side of [-1, 1]) {
        const ox = px * 22 * sc * side;
        const oy = py * 22 * sc * side;
        ctx.strokeStyle = `rgba(182, 148, 255, ${(alpha * 0.86).toFixed(3)})`;
        ctx.lineWidth = 2.6 * sc;
        ctx.beginPath();
        ctx.moveTo(enemy.x + ox, enemy.y + oy);
        ctx.lineTo(enemy.x + dx * railLen + ox, enemy.y + dy * railLen + oy);
        ctx.stroke();
      }
      ctx.strokeStyle = `rgba(232, 224, 255, ${(alpha * 0.60).toFixed(3)})`;
      ctx.lineWidth = 1.6 * sc;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.moveTo(enemy.x + dx * 22, enemy.y + dy * 22);
      ctx.lineTo(enemy.x + dx * (railLen + 20), enemy.y + dy * (railLen + 20));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    } else if (mv.isSkyRitual && !enemy.combat.skyRitualFired) {
      const tR = performance.now() * 0.009;
      const hx = j.head.x;
      const hy = j.head.y - 26 * sc;
      ctx.save();
      for (let k = 0; k < 2; k++) {
        const u = (pMv * 2.4 + k * 0.5) % 1;
        ctx.strokeStyle = `rgba(202, 174, 255, ${((1 - u) * 0.84).toFixed(3)})`;
        ctx.lineWidth = (2.8 - u * 1.4) * sc;
        ctx.beginPath();
        ctx.ellipse(hx, hy, (18 + u * 66) * sc, (10 + u * 34) * sc, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = `rgba(232, 220, 255, ${(0.52 + 0.34 * Math.sin(tR * 2.2)).toFixed(3)})`;
      ctx.lineWidth = 2.0 * sc;
      ctx.beginPath();
      ctx.ellipse(enemy.x, enemy.y + 2, 48 * sc, 15 * sc, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
  if (arch === 'chile_windlord' && !silhouetteOnly && enemy.combat && enemy.combat.activeMove) {
    const mv = enemy.combat.activeMove;
    const pMv = clamp((enemy.combat.elapsed || 0) / Math.max(0.01, mv.duration || 1), 0, 1);
    if (mv.windRailTelegraph && pMv < 0.74) {
      const ang = typeof enemy.facing === 'number' ? enemy.facing : (f === 1 ? 0 : Math.PI);
      const railLen = 285 * sc;
      const dx = Math.cos(ang);
      const dy = Math.sin(ang) * 0.76;
      const px = -dy;
      const py = dx * 0.65;
      const pulse = 0.58 + 0.36 * Math.sin(performance.now() * 0.022);
      const alpha = (pMv < 0.34 ? 0.85 : 0.55) * pulse;
      ctx.save();
      ctx.lineCap = 'round';
      for (const side of [-1, 1]) {
        const ox = px * 22 * sc * side;
        const oy = py * 22 * sc * side;
        ctx.strokeStyle = `rgba(228, 178, 86, ${(alpha * 0.82).toFixed(3)})`;
        ctx.lineWidth = 2.6 * sc;
        ctx.beginPath();
        ctx.moveTo(enemy.x + ox, enemy.y + oy);
        ctx.lineTo(enemy.x + dx * railLen + ox, enemy.y + dy * railLen + oy);
        ctx.stroke();
      }
      ctx.strokeStyle = `rgba(42, 30, 18, ${(alpha * 0.45).toFixed(3)})`;
      ctx.lineWidth = 1.8 * sc;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.moveTo(enemy.x + dx * 24, enemy.y + dy * 24);
      ctx.lineTo(enemy.x + dx * (railLen + 22), enemy.y + dy * (railLen + 22));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    } else if (mv.isHornCall && !enemy.combat.hornSummonFired) {
      const tH = performance.now() * 0.008;
      const hx = j.head.x + f * 8 * sc;
      const hy = j.head.y - 12 * sc;
      ctx.save();
      for (let k = 0; k < 2; k++) {
        const u = (pMv * 2.4 + k * 0.5) % 1;
        ctx.strokeStyle = `rgba(244, 198, 96, ${((1 - u) * 0.78).toFixed(3)})`;
        ctx.lineWidth = (2.8 - u * 1.4) * sc;
        ctx.beginPath();
        ctx.ellipse(hx, hy, (18 + u * 62) * sc, (10 + u * 34) * sc, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      // 蓄力破招金光脉动（示意可重劈/拔刀打断！）
      ctx.strokeStyle = `rgba(255, 224, 132, ${(0.45 + 0.35 * Math.sin(tH * 2.2)).toFixed(3)})`;
      ctx.lineWidth = 2.0 * sc;
      ctx.beginPath();
      ctx.ellipse(enemy.x, enemy.y + 2, 46 * sc, 15 * sc, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  const torsoW = (arch === 'chiwei' || arch === 'liuqinglan') ? 0.68 : (isHeavy ? 1.0 : isCloth ? 0.78 : 0.90);
  if (arch === 'liuqinglan') {
    const shL = { x: j.shFar.x + f * 3.8 * sc, y: j.shFar.y - 2 * sc };
    const shR = { x: j.shNear.x - f * 3.8 * sc, y: j.shNear.y - 2 * sc };
    const wL  = { x: j.waist.x + f * 7.2 * sc, y: j.waist.y };
    const wR  = { x: j.waist.x - f * 7.2 * sc, y: j.waist.y };
    const skL = { x: j.pelvis.x + f * 17.5 * sc, y: j.pelvis.y + 30 * sc };
    const skR = { x: j.pelvis.x - f * 18.5 * sc, y: j.pelvis.y + 28 * sc };
    const lDress = ctx.createLinearGradient(0, shL.y, 0, skL.y);
    if (silhouetteOnly) {
      lDress.addColorStop(0, INK.CHAR); lDress.addColorStop(1, INK.CHAR);
    } else if (enemy.hitFlash > 0) {
      lDress.addColorStop(0, '#e2fff2'); lDress.addColorStop(1, '#58b890');
    } else {
      lDress.addColorStop(0, '#162d26');
      lDress.addColorStop(0.50, '#1f4d3e');
      lDress.addColorStop(0.84, enemy.phase2 ? '#2c9a6e' : '#31765c');
      lDress.addColorStop(1, enemy.phase2 ? '#78f2bc' : '#18362c');
    }
    ctx.save();
    ctx.fillStyle = lDress;
    ctx.beginPath();
    ctx.moveTo(shL.x, shL.y);
    ctx.quadraticCurveTo(wL.x, wL.y, skL.x, skL.y);
    ctx.quadraticCurveTo(j.pelvis.x, j.pelvis.y + 35 * sc, skR.x, skR.y);
    ctx.quadraticCurveTo(wR.x, wR.y, shR.x, shR.y);
    ctx.closePath();
    ctx.fill();
    if (!silhouetteOnly) {
      ctx.strokeStyle = '#0e1e18';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.strokeStyle = enemy.phase2 ? 'rgba(182, 255, 220, 0.78)' : 'rgba(218, 206, 152, 0.65)';
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.moveTo(j.neck.x - 4 * sc, j.neck.y + 1 * sc); ctx.lineTo(j.waist.x + 2 * sc, j.waist.y - 2 * sc);
      ctx.moveTo(j.neck.x + 4 * sc, j.neck.y + 1 * sc); ctx.lineTo(j.waist.x - 1 * sc, j.waist.y - 5 * sc);
      ctx.stroke();
      ctx.fillStyle = enemy.phase2 ? '#6af0b6' : '#c9b468';
      ctx.beginPath(); ctx.roundRect(j.waist.x - 8 * sc, j.waist.y - 3 * sc, 16 * sc, 5.2 * sc, 2); ctx.fill();
    }
    ctx.restore();
  } else if (arch === 'chiwei') {
    const shL = { x: j.shFar.x + f * 3.5 * sc, y: j.shFar.y - 2 * sc };
    const shR = { x: j.shNear.x - f * 3.5 * sc, y: j.shNear.y - 2 * sc };
    const wL  = { x: j.waist.x + f * 6.5 * sc, y: j.waist.y };
    const wR  = { x: j.waist.x - f * 6.5 * sc, y: j.waist.y };
    const skL = { x: j.pelvis.x + f * 15.5 * sc, y: j.pelvis.y + 28 * sc };
    const skR = { x: j.pelvis.x - f * 16.5 * sc, y: j.pelvis.y + 26 * sc };
    const dressG = ctx.createLinearGradient(0, shL.y, 0, skL.y);
    if (silhouetteOnly) {
      dressG.addColorStop(0, INK.CHAR); dressG.addColorStop(1, INK.CHAR);
    } else if (enemy.hitFlash > 0) {
      dressG.addColorStop(0, '#ffe6d4'); dressG.addColorStop(1, '#d87058');
    } else {
      dressG.addColorStop(0, '#221c1e');
      dressG.addColorStop(0.52, '#2d1a1c');
      dressG.addColorStop(0.82, enemy.phase2 ? '#9c221b' : '#6e1d1a');
      dressG.addColorStop(1, enemy.phase2 ? '#d63628' : '#3a1414');
    }
    ctx.save();
    ctx.fillStyle = dressG;
    ctx.beginPath();
    ctx.moveTo(shL.x, shL.y);
    ctx.quadraticCurveTo(wL.x, wL.y, skL.x, skL.y);
    ctx.quadraticCurveTo(j.pelvis.x, j.pelvis.y + 33 * sc, skR.x, skR.y);
    ctx.quadraticCurveTo(wR.x, wR.y, shR.x, shR.y);
    ctx.closePath();
    ctx.fill();
    if (!silhouetteOnly) {
      ctx.strokeStyle = '#141012';
      ctx.lineWidth = 1.5;
      ctx.lineJoin = 'round';
      ctx.stroke();
      // 交领右衽素银衣缘 + 束腰朱砂丝带与垂坠红穗
      ctx.strokeStyle = 'rgba(232, 224, 212, 0.56)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(j.neck.x - 4 * sc, j.neck.y + 1 * sc); ctx.lineTo(j.waist.x + 2 * sc, j.waist.y - 2 * sc);
      ctx.moveTo(j.neck.x + 4 * sc, j.neck.y + 1 * sc); ctx.lineTo(j.waist.x - 1 * sc, j.waist.y - 5 * sc);
      ctx.stroke();
      ctx.fillStyle = enemy.phase2 ? '#d83628' : '#a82820';
      ctx.beginPath();
      ctx.roundRect(j.waist.x - 7.5 * sc, j.waist.y - 3 * sc, 15 * sc, 5.2 * sc, 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (arch === 'shen') {
    // 沈孤鸿「垂发老者剑宗」完整工笔水墨宽袍：交领右衽素白道袍 + 开衩垂膝飘逸前/侧袍摆 + 深青墨结带！
    const tFl = typeof performance !== 'undefined' ? performance.now() * 0.005 : 0;
    const hemWind = clamp(-f * (9 + Math.sin(tFl * 1.4) * 4.5) * sc - enemy.vx * 0.025, -20 * sc, 20 * sc);
    const shL = { x: j.shFar.x + f * 5.2 * sc, y: j.shFar.y - 2 * sc };
    const shR = { x: j.shNear.x - f * 5.2 * sc, y: j.shNear.y - 2 * sc };
    const wL  = { x: j.waist.x + f * 9.5 * sc, y: j.waist.y + 2 * sc };
    const wR  = { x: j.waist.x - f * 9.5 * sc, y: j.waist.y + 2 * sc };

    ctx.save();
    // 1) 开衩后侧飘摆（随步法与崖风扬起，自然垂覆于大腿外侧，与弓步腿型融为一体！）
    const tailTipX = j.pelvis.x - f * 26 * sc + hemWind * 1.25;
    const tailTipY = Math.min(enemy.y - 4 * sc, j.pelvis.y + 42 * sc);
    const frontTipX = lerp(j.kneeFar.x, j.pelvis.x + f * 14 * sc, 0.35);
    const frontTipY = Math.min(enemy.y - 6 * sc, j.kneeFar.y + 16 * sc);

    const makeRobeGrad = (yTop, yBot) => {
      const g = ctx.createLinearGradient(0, yTop, 0, yBot);
      if (silhouetteOnly) { g.addColorStop(0, INK.CHAR); g.addColorStop(1, INK.CHAR); }
      else if (enemy.hitFlash > 0) { g.addColorStop(0, '#fff9ec'); g.addColorStop(1, '#d2e6f0'); }
      else {
        g.addColorStop(0, '#f4f6f4');
        g.addColorStop(0.55, '#dce3e6');
        g.addColorStop(1, '#9aa8b2');
      }
      return g;
    };

    // 前襟垂摆（盖住前腿大腿上部，至膝部优雅斜收开衩）
    ctx.fillStyle = makeRobeGrad(j.waist.y, frontTipY);
    ctx.strokeStyle = '#1b2024';
    ctx.lineWidth = 1.65;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(wR.x, wR.y);
    ctx.lineTo(wL.x, wL.y);
    ctx.quadraticCurveTo(frontTipX + f * 5 * sc, lerp(wL.y, frontTipY, 0.55), frontTipX, frontTipY);
    ctx.quadraticCurveTo(j.pelvis.x + f * 3 * sc, frontTipY - 4 * sc, j.pelvis.x - f * 6 * sc, j.pelvis.y + 28 * sc);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // 后摆扬风长襟（迎风向后大幅舒展，拉出国画剑仙大动态！）
    ctx.fillStyle = makeRobeGrad(j.waist.y, tailTipY);
    ctx.beginPath();
    ctx.moveTo(wR.x, wR.y);
    ctx.lineTo(j.pelvis.x + f * 2 * sc, j.pelvis.y + 6 * sc);
    ctx.quadraticCurveTo(j.pelvis.x - f * 12 * sc + hemWind * 0.5, j.pelvis.y + 28 * sc, tailTipX, tailTipY);
    ctx.quadraticCurveTo(j.pelvis.x - f * 22 * sc + hemWind * 0.3, j.pelvis.y + 22 * sc, wR.x - f * 4 * sc, wR.y + 6 * sc);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // 2) 上身素白交领道袍主躯干
    ctx.fillStyle = makeRobeGrad(shL.y, j.waist.y + 6 * sc);
    ctx.beginPath();
    ctx.moveTo(shL.x, shL.y);
    ctx.lineTo(wL.x, wL.y);
    ctx.lineTo(wR.x, wR.y);
    ctx.lineTo(shR.x, shR.y);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    if (!silhouetteOnly) {
      // 深墨交领右衽滚边 + 胸襟衣纹
      ctx.strokeStyle = '#1b2228';
      ctx.lineWidth = 2.4 * sc;
      ctx.beginPath();
      ctx.moveTo(j.neck.x - 5.5 * sc, j.neck.y); ctx.lineTo(j.waist.x + f * 3.5 * sc, j.waist.y);
      ctx.moveTo(j.neck.x + 5.5 * sc, j.neck.y); ctx.lineTo(j.waist.x - f * 2.5 * sc, j.waist.y - 3 * sc);
      ctx.stroke();

      // 深青墨束腰宽带 + 双股垂坠腰带结
      ctx.fillStyle = '#25333d';
      ctx.strokeStyle = '#141a1e';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(j.waist.x - 10.5 * sc, j.waist.y - 2.5 * sc, 21 * sc, 6.2 * sc, 2.5);
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#25333d';
      ctx.lineWidth = 2.6 * sc;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(j.waist.x + f * 2 * sc, j.waist.y + 3 * sc);
      ctx.quadraticCurveTo(j.waist.x + f * 4 * sc + hemWind * 0.2, j.waist.y + 18 * sc, j.waist.x + f * 1 * sc + hemWind * 0.45, j.waist.y + 31 * sc);
      ctx.moveTo(j.waist.x - f * 2 * sc, j.waist.y + 3 * sc);
      ctx.quadraticCurveTo(j.waist.x - f * 5 * sc + hemWind * 0.25, j.waist.y + 16 * sc, j.waist.x - f * 9 * sc + hemWind * 0.55, j.waist.y + 27 * sc);
      ctx.stroke();
    }
    ctx.restore();
  } else if (arch === 'xiewujiu') {
    // 玄墨大都督 · 谢无咎专属「玄墨紫金飞鱼袍 + 双开衩曳地锦摆 + 紫金玉带」
    const tX = typeof performance !== 'undefined' ? performance.now() * 0.0048 : 0;
    const xWind = clamp(-f * (9 + Math.sin(tX * 1.4) * 4.2) * sc - enemy.vx * 0.02, -18 * sc, 18 * sc);
    const shL = { x: j.shFar.x + f * 5.4 * sc, y: j.shFar.y - 2 * sc };
    const shR = { x: j.shNear.x - f * 5.4 * sc, y: j.shNear.y - 2 * sc };
    const wL  = { x: j.waist.x + f * 10.2 * sc, y: j.waist.y + 2 * sc };
    const wR  = { x: j.waist.x - f * 10.2 * sc, y: j.waist.y + 2 * sc };
    const frontTipX = lerp(j.kneeFar.x, j.pelvis.x + f * 15 * sc, 0.35);
    const frontTipY = Math.min(enemy.y - 5 * sc, j.kneeFar.y + 18 * sc);
    const tailTipX  = j.pelvis.x - f * 26 * sc + xWind * 1.15;
    const tailTipY  = Math.min(enemy.y - 4 * sc, j.pelvis.y + 44 * sc);

    const makeXieGrad = (yTop, yBot) => {
      const g = ctx.createLinearGradient(0, yTop, 0, yBot);
      if (silhouetteOnly) { g.addColorStop(0, INK.CHAR); g.addColorStop(1, INK.CHAR); }
      else if (enemy.hitFlash > 0) { g.addColorStop(0, '#a84a54'); g.addColorStop(1, '#4a1c24'); }
      else {
        g.addColorStop(0, enemy.phase3 ? '#3a121e' : '#201828');
        g.addColorStop(0.62, enemy.phase3 ? '#681a28' : '#2d2038');
        g.addColorStop(1, '#141018');
      }
      return g;
    };
    ctx.save();
    ctx.strokeStyle = '#120e14';
    ctx.lineWidth = 1.6;
    ctx.lineJoin = 'round';
    ctx.fillStyle = makeXieGrad(j.waist.y, frontTipY);
    ctx.beginPath();
    ctx.moveTo(wR.x, wR.y);
    ctx.lineTo(wL.x, wL.y);
    ctx.quadraticCurveTo(frontTipX + f * 4 * sc, lerp(wL.y, frontTipY, 0.55), frontTipX, frontTipY);
    ctx.quadraticCurveTo(j.pelvis.x + f * 3 * sc, frontTipY - 4 * sc, j.pelvis.x - f * 6 * sc, j.pelvis.y + 28 * sc);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = makeXieGrad(j.waist.y, tailTipY);
    ctx.beginPath();
    ctx.moveTo(wR.x, wR.y);
    ctx.lineTo(j.pelvis.x + f * 2 * sc, j.pelvis.y + 6 * sc);
    ctx.quadraticCurveTo(j.pelvis.x - f * 12 * sc + xWind * 0.5, j.pelvis.y + 28 * sc, tailTipX, tailTipY);
    ctx.quadraticCurveTo(j.pelvis.x - f * 22 * sc + xWind * 0.3, j.pelvis.y + 22 * sc, wR.x - f * 4 * sc, wR.y + 6 * sc);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = makeXieGrad(shL.y, j.waist.y + 6 * sc);
    ctx.beginPath();
    ctx.moveTo(shL.x, shL.y); ctx.lineTo(wL.x, wL.y); ctx.lineTo(wR.x, wR.y); ctx.lineTo(shR.x, shR.y);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    if (!silhouetteOnly) {
      const goldTrim = enemy.phase3 ? '#ff7258' : '#d8ad52';
      ctx.strokeStyle = goldTrim;
      ctx.lineWidth = 2.0 * sc;
      ctx.beginPath();
      ctx.moveTo(j.neck.x - 5.5 * sc, j.neck.y); ctx.lineTo(j.waist.x + f * 3.5 * sc, j.waist.y);
      ctx.moveTo(j.neck.x + 5.5 * sc, j.neck.y); ctx.lineTo(j.waist.x - f * 2.5 * sc, j.waist.y - 3 * sc);
      ctx.stroke();
      ctx.fillStyle = goldTrim;
      ctx.beginPath(); ctx.roundRect(j.waist.x - 11 * sc, j.waist.y - 2.6 * sc, 22 * sc, 6.0 * sc, 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = enemy.phase3 ? '#ff3c46' : '#a8262e';
      ctx.beginPath(); ctx.arc(j.chest.x + f * 2 * sc, j.chest.y + 4 * sc, 4.4 * sc, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  } else {
    const shL = { x: j.shFar.x + f * 5 * sc * torsoW, y: j.shFar.y - 3 * sc };
    const shR = { x: j.shNear.x - f * 5.5 * sc * torsoW, y: j.shNear.y - 2 * sc };
    const wL  = { x: j.waist.x + f * 10.5 * sc * torsoW, y: j.waist.y };
    const wR  = { x: j.waist.x - f * 11 * sc * torsoW, y: j.waist.y + 1 };
    const hL  = { x: j.pelvis.x + f * 12 * sc * torsoW, y: j.pelvis.y + 6 * sc };
    const hR  = { x: j.pelvis.x - f * 12.5 * sc * torsoW, y: j.pelvis.y + 6 * sc };
    const torsoFillTop = enemy.hitFlash > 0 && !silhouetteOnly
      ? '#6d5440'
      : isHeavy ? '#1b1613' : isCloth ? '#352b22' : '#26211c';
    drawInkSilhouetteSheet(ctx, [shL, wL, hL], [shR, wR, hR], {
      fillTop: torsoFillTop,
      fillBot: INK.CHAR,
      rimLight: true,
      folds: [{ bias: 0.35, dark: false }, { bias: 0.70, dark: true }],
      silhouetteOnly,
    });
  }

  // 扎实颈柱与围领衔接（沈孤鸿改用温润肤颈+白领，告别突兀黑脖子！）
  ctx.save();
  ctx.fillStyle = (arch === 'shen' && !silhouetteOnly) ? '#dfd2be' : INK.CHAR;
  ctx.beginPath();
  ctx.moveTo(j.head.x - 5.2 * sc, j.head.y + 2 * sc);
  ctx.lineTo(j.head.x + 5.2 * sc, j.head.y + 2 * sc);
  ctx.lineTo(j.chest.x + 10.5 * sc * torsoW, j.chest.y + 4 * sc);
  ctx.lineTo(j.chest.x - 10.5 * sc * torsoW, j.chest.y + 4 * sc);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  if (arch === 'moss_brute' && !silhouetteOnly) {
    ctx.save();
    ctx.strokeStyle = 'rgba(138, 114, 86, 0.52)';
    ctx.lineWidth = 1.8 * sc;
    ctx.beginPath();
    ctx.moveTo(j.chest.x - 12 * sc, j.chest.y + 4 * sc); ctx.lineTo(j.chest.x + 12 * sc, j.chest.y + 6 * sc);
    ctx.moveTo(j.waist.x - 11 * sc, j.waist.y - 2 * sc); ctx.lineTo(j.waist.x + 11 * sc, j.waist.y);
    ctx.stroke();
    for (const [sh, isFrontSh] of [[j.shFar, false], [j.shNear, true]]) {
      ctx.fillStyle = isFrontSh ? '#448c58' : '#326842';
      ctx.strokeStyle = '#142a1c';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(sh.x, sh.y - 2 * sc, 15.5 * sc, 9.2 * sc, isFrontSh ? -f * 0.22 : f * 0.22, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#7cd892';
      ctx.beginPath(); ctx.ellipse(sh.x - f * 2 * sc, sh.y - 4.5 * sc, 9.0 * sc, 3.6 * sc, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  } else if ((arch === 'vine_hunter' || arch === 'vineguard') && !silhouetteOnly) {
    ctx.save();
    ctx.strokeStyle = '#4cb86e';
    ctx.lineWidth = 2.4 * sc;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(j.shFar.x, j.shFar.y + 2 * sc); ctx.lineTo(j.waist.x - f * 6 * sc, j.waist.y);
    ctx.moveTo(j.shNear.x, j.shNear.y + 2 * sc); ctx.lineTo(j.waist.x + f * 6 * sc, j.waist.y);
    ctx.stroke();
    ctx.fillStyle = '#a82c22';
    ctx.beginPath(); ctx.roundRect(j.waist.x - 9 * sc, j.waist.y - 2.5 * sc, 18 * sc, 5.2 * sc, 2); ctx.fill();
    ctx.restore();
  }

  // 5.5 裴骁专属「赤金明光胸甲 + 虎面护心镜 + 铸铜吞兽肩甲」
  if (arch === 'general' && !silhouetteOnly) {
    ctx.save();
    const mx = j.chest.x + f * 2.5 * sc;
    const my = j.chest.y + 4 * sc;
    ctx.fillStyle = enemy.phase2 ? '#e67832' : '#c89b44';
    ctx.strokeStyle = '#1a120d';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(mx, my, 6.8 * sc, 6.2 * sc, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = enemy.phase2 ? '#ffdf92' : '#3a2418';
    ctx.beginPath(); ctx.arc(mx, my, 2.6 * sc, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = enemy.phase2 ? 'rgba(232, 68, 42, 0.85)' : 'rgba(168, 40, 28, 0.78)';
    ctx.lineWidth = 2.0 * sc;
    ctx.beginPath();
    ctx.moveTo(j.shFar.x, j.shFar.y); ctx.lineTo(j.waist.x + f * 6 * sc, j.waist.y);
    ctx.moveTo(j.shNear.x, j.shNear.y); ctx.lineTo(j.waist.x - f * 6 * sc, j.waist.y);
    ctx.stroke();
    if (!hasPaintedShoulder(arch)) {
      for (const sh of [j.shFar, j.shNear]) {
        ctx.fillStyle = '#2a201b';
        ctx.strokeStyle = enemy.phase2 ? '#f08c3c' : '#d6a64c';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(sh.x, sh.y + 1 * sc, 9.2 * sc, 6.2 * sc, 0, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 5.6 严拓专属「镇关玄铁重铠 + 焦土灼纹胸甲」（二境弃盾焚营时甲缝迸发赤橙余烬光！）
  if (arch === 'yantuo' && !silhouetteOnly) {
    ctx.save();
    const cx = j.chest.x + f * 2.0 * sc;
    const cy = j.chest.y + 5 * sc;
    ctx.fillStyle = enemy.phase2 ? '#3e231a' : '#2d2a27';
    ctx.strokeStyle = enemy.phase2 ? '#f47a38' : '#8c867e';
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    ctx.moveTo(j.shFar.x + f * 3 * sc, j.shFar.y + 2 * sc);
    ctx.lineTo(j.shNear.x - f * 3 * sc, j.shNear.y + 2 * sc);
    ctx.lineTo(j.waist.x - f * 9 * sc, j.waist.y + 2 * sc);
    ctx.lineTo(j.waist.x + f * 9 * sc, j.waist.y + 2 * sc);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = enemy.phase2 ? 'rgba(255, 132, 54, 0.85)' : 'rgba(176, 168, 156, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx - 8 * sc, cy - 2 * sc); ctx.lineTo(cx + 8 * sc, cy - 2 * sc);
    ctx.moveTo(cx - 7 * sc, cy + 5 * sc); ctx.lineTo(cx + 7 * sc, cy + 5 * sc);
    ctx.stroke();
    ctx.fillStyle = enemy.phase2 ? '#ff8438' : '#b2a898';
    ctx.beginPath(); ctx.arc(cx, cy + 1 * sc, 3.2 * sc, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // 6. 护胯甲裙（裴骁与严拓重甲；菌甲重卫改穿粗犷苔皮短裙，不穿金属甲片！）
  if ((isHeavy && arch !== 'moss_brute' && arch !== 'steppe_mauler') || arch === 'yantuo') {
    for (const [chain, isFront] of [[enemy.tassetL.nodes, false], [enemy.tassetR.nodes, true]]) {
      const l = chain.map((p, idx) => ({ x: p.x - (5 + idx * 1.1) * sc, y: p.y }));
      const r = chain.map((p, idx) => ({ x: p.x + (5 + idx * 1.1) * sc, y: p.y }));
      drawInkSilhouetteSheet(ctx, l, r, {
        fillTop: isFront ? '#261f1a' : '#382e26', fillBot: INK.CHAR,
        alpha: silhouetteOnly ? 1 : 0.94, rimLight: isFront, hemNotch: false, silhouetteOnly,
      });
    }
  }

  // 7. 近侧腿（长袍角色已在步骤 3 压于衣摆之下，此处仅非长袍兵种绘制！）
  if (!isRobedMaster) {
    drawEnemyLeg(ctx, j.hipNear, j.kneeNear, j.footNear, f, sc, {
      fillLeg: silhouetteOnly ? INK.CHAR : (arch === 'vine_hunter' ? '#1e3528' : arch === 'dart_stalker' ? '#1a2a20' : isCloth ? '#2e251d' : INK.DARK),
      fillGreave: arch === 'vine_hunter' ? '#283d30' : INK.CHAR,
      bootPitch: j.bootPitchNear || 0,
      armorType, silhouetteOnly,
      arch,
    });
  }

  let paintedBelt = false;
  if (!silhouetteOnly && !enemy.isFlameMinion) {
    paintHem(ctx, j, arch, f, sc);
    paintedBelt = paintCoat(ctx, j, arch, f, sc, enemy.hitFlash);
  }

  // 8. 腰带（沈孤鸿、赤苇与雨林兵种均已拥有专属服饰束带，不再叠画沙漠棕/金腰带！）
  if (!paintedBelt && !silhouetteOnly && !isRobedMaster && arch !== 'moss_brute' && arch !== 'vine_hunter' && arch !== 'dart_stalker') {
    const beltColor = isHeavy ? INK.GOLD : arch === 'spearman' ? '#9c2a20' : '#73573b';
    drawCalligraphicRibbon(ctx, [
      { x: j.pelvis.x - f * 12 * sc * torsoW, y: j.pelvis.y - 2 },
      { x: j.pelvis.x,                        y: j.pelvis.y },
      { x: j.pelvis.x + f * 11 * sc * torsoW, y: j.pelvis.y - 3 },
    ], { wStart: 5.0, wMid: 6.0, wEnd: 4.8, fillStyle: beltColor, alpha: 0.88, wobble: 0.1 });
  }

  // 9. 战披风近侧幅（朝上背影时披风/箭囊压于最前，强化俯视纵深）
  if (arch === 'general' || arch === 'xiewujiu' || arch === 'chile_windlord' || arch === 'thunder_lord') {
    drawInkSilhouetteSheet(ctx, enemy.capeMid.nodes, enemy.capeBot.nodes, {
      fillTop: arch === 'xiewujiu' ? (enemy.phase3 ? '#6c1828' : '#2c1e34') : (arch === 'thunder_lord' ? (enemy.phase2 ? '#5a3a94' : '#362654') : (arch === 'chile_windlord' ? (enemy.phase2 ? '#c24822' : '#964824') : (enemy.phase2 ? '#982218' : '#6c1c16'))),
      fillBot: '#181014',
      alpha: silhouetteOnly ? 1 : 0.96, rimLight: true,
      folds: [{ bias: 0.34, dark: false }, { bias: 0.68, dark: true }], hemNotch: true, silhouetteOnly,
    });
    if ((arch === 'general' || arch === 'chile_windlord' || arch === 'thunder_lord') && !silhouetteOnly && enemy.capeBot && enemy.capeBot.nodes.length >= 2) {
      ctx.save();
      ctx.strokeStyle = arch === 'thunder_lord'
        ? (enemy.phase2 ? 'rgba(214, 188, 255, 0.84)' : 'rgba(156, 132, 224, 0.64)')
        : (enemy.phase2 ? 'rgba(255, 198, 92, 0.78)' : 'rgba(218, 170, 74, 0.62)');
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(enemy.capeBot.nodes[0].x, enemy.capeBot.nodes[0].y);
      for (let ci = 1; ci < enemy.capeBot.nodes.length; ci++) {
        ctx.lineTo(enemy.capeBot.nodes[ci].x, enemy.capeBot.nodes[ci].y);
      }
      ctx.stroke();
      ctx.restore();
    }
  } else if (arch === 'raider' && (j.backBlend || 0) > 0.5) {
    drawInkSilhouetteSheet(ctx, enemy.capeTop.nodes, enemy.capeMid.nodes, {
      fillTop: '#4a3b2c', fillBot: '#2c2219',
      alpha: silhouetteOnly ? 1 : 0.94, rimLight: false, hemNotch: true, silhouetteOnly,
    });
  } else if (arch === 'archer' && (j.backBlend || 0) > 0.5) {
    drawBackQuiver(ctx, j, f, sc, silhouetteOnly);
  }

  if (j.farForward) drawOffArm();
  if (!j.nearBehind) drawWeaponArm();
  function drawWeaponArm() {
    // 10. 专属兵器渲染（胜后和平收兵/落座时平放脚边沙地，其余照常持于手中）
    const isUnblockNow = Boolean(mv && mv.unblockable && moveProg < mv.activeEnd);
    if (enemy.weaponGrounded && enemy.alertState === 'routine') {
      drawGroundedWeapon(ctx, enemy, silhouetteOnly);
    } else if (enemy.profile.weaponType === 'saber') {
      drawCurvedSaber(ctx, j.weapon, f, { bladeLen: enemy.bladeLen, hiltLen: enemy.hiltLen, silhouetteOnly });
      if (enemy.isFlameMinion && !silhouetteOnly) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 148, 42, 0.84)';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(j.weapon.gripPos.x, j.weapon.gripPos.y);
        ctx.lineTo(j.weapon.bladeTip.x, j.weapon.bladeTip.y);
        ctx.stroke();
        const mg = ctx.createRadialGradient(j.chest.x, j.chest.y + 4, 2, j.chest.x, j.chest.y + 4, 24 * sc);
        mg.addColorStop(0, 'rgba(255, 182, 72, 0.54)');
        mg.addColorStop(0.55, 'rgba(226, 62, 18, 0.28)');
        mg.addColorStop(1, 'rgba(180, 24, 12, 0)');
        ctx.fillStyle = mg;
        ctx.beginPath(); ctx.arc(j.chest.x, j.chest.y + 4, 24 * sc, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    } else if (enemy.profile.weaponType === 'spear') {
      drawLongSpear(ctx, j.weapon, enemy, { silhouetteOnly, unblockable: isUnblockNow });
    } else if (enemy.profile.weaponType === 'bow') {
      drawWarBow(ctx, j.weapon, f, sc, { silhouetteOnly, fiery: Boolean(mv && mv.fiery && !enemy.combat.arrowFired) });
    } else if (enemy.profile.weaponType === 'hook') {
      drawChainHookWeapon(ctx, j.weapon, f, sc, { silhouetteOnly });
      if (enemy.lanternIntact && !silhouetteOnly) {
        const lx = j.handFar.x + f * 6;
        const ly = j.handFar.y + 10;
        ctx.save();
        const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, 36);
        lg.addColorStop(0, 'rgba(255, 214, 118, 0.72)');
        lg.addColorStop(0.5, 'rgba(232, 128, 44, 0.25)');
        lg.addColorStop(1, 'rgba(232, 128, 44, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.arc(lx, ly, 36, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = INK.CHAR; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(j.handFar.x, j.handFar.y); ctx.lineTo(lx, ly - 8); ctx.stroke();
        ctx.translate(lx, ly);
        if (!paintRelic(ctx, 'lantern', -9, 18, 28)) {
          ctx.translate(-lx, -ly);
          ctx.fillStyle = '#e89638';
          ctx.beginPath(); ctx.roundRect(lx - 6, ly - 8, 12, 15, 3); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#fff5cc';
          ctx.beginPath(); ctx.arc(lx, ly - 1, 2.8, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
    } else if (enemy.profile.weaponType === 'jade_fan') {
      ctx.save();
      ctx.translate(j.weapon.gripPos.x, j.weapon.gripPos.y);
      ctx.rotate(j.weapon.angle);
      const fanR = 32 * sc;
      const spread = enemy.combat && enemy.combat.activeMove ? 1.15 : 0.82;
      ctx.save();
      ctx.rotate(Math.PI / 2);
      const span = 2 * Math.sin(spread) * fanR;
      const painted = !silhouetteOnly && paintRelic(ctx, 'fan', -span / 2, span, fanR * 1.12);
      ctx.restore();
      if (!painted) {
        const fg = ctx.createRadialGradient(4 * sc, 0, 4 * sc, 4 * sc, 0, fanR);
        if (silhouetteOnly) {
          fg.addColorStop(0, INK.CHAR); fg.addColorStop(1, INK.CHAR);
        } else {
          fg.addColorStop(0, '#1a382e');
          fg.addColorStop(0.55, enemy.phase2 ? '#34b882' : '#2e7d60');
          fg.addColorStop(0.90, enemy.phase2 ? '#aefce0' : '#b8e8d2');
          fg.addColorStop(1, '#dceee6');
        }
        ctx.fillStyle = fg;
        ctx.strokeStyle = '#12221c';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, fanR, -spread, spread);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        if (!silhouetteOnly) {
          ctx.strokeStyle = 'rgba(20, 44, 34, 0.72)';
          ctx.lineWidth = 1.05;
          for (let rib = -3; rib <= 3; rib++) {
            const ra = (rib / 3) * spread * 0.92;
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(ra) * fanR, Math.sin(ra) * fanR); ctx.stroke();
          }
        }
      }
      if (!silhouetteOnly) {
        if (enemy.phase2 || isUnblockNow) {
          ctx.strokeStyle = 'rgba(130, 255, 206, 0.88)';
          ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.arc(0, 0, fanR + 1.5, -spread, spread); ctx.stroke();
        }
      }
      ctx.restore();
    } else if (enemy.profile.weaponType === 'blowpipe') {
      ctx.save();
      ctx.translate(j.weapon.gripPos.x, j.weapon.gripPos.y);
      ctx.rotate(j.weapon.angle);
      const bl = enemy.bladeLen || 68 * sc;
      ctx.strokeStyle = silhouetteOnly ? INK.CHAR : '#16301e';
      ctx.lineWidth = 6.2 * sc;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-12 * sc, 0); ctx.lineTo(bl, 0); ctx.stroke();
      ctx.strokeStyle = silhouetteOnly ? INK.CHAR : '#4ea05e';
      ctx.lineWidth = 4.0 * sc;
      ctx.beginPath(); ctx.moveTo(-12 * sc, 0); ctx.lineTo(bl, 0); ctx.stroke();
      if (!silhouetteOnly) {
        ctx.strokeStyle = '#18301e';
        ctx.lineWidth = 1.3;
        for (const frac of [0.15, 0.42, 0.68, 0.90]) {
          ctx.beginPath(); ctx.moveTo(bl * frac, -2.8 * sc); ctx.lineTo(bl * frac, 2.8 * sc); ctx.stroke();
        }
        ctx.strokeStyle = '#d84232';
        ctx.lineWidth = 2.4 * sc;
        ctx.beginPath(); ctx.moveTo(bl - 4 * sc, 1 * sc); ctx.lineTo(bl + 3 * sc, 11 * sc); ctx.stroke();
      }
      ctx.restore();
    } else if (enemy.profile.weaponType === 'chile_modao') {
      ctx.save();
      ctx.translate(j.weapon.gripPos.x, j.weapon.gripPos.y);
      ctx.rotate(j.weapon.angle);
      const bl = enemy.bladeLen || 104 * sc;
      if (!silhouetteOnly && steelReady()) {
        paintSteel(ctx, arch === 'thunder_lord' ? 'night' : 'dragon', bl, 28 * sc, f, sc);
      } else {
        ctx.strokeStyle = silhouetteOnly ? INK.CHAR : '#382a1c';
        ctx.lineWidth = 5.4 * sc;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-28 * sc, 0); ctx.lineTo(14 * sc, 0); ctx.stroke();
        ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#b88e42';
        ctx.beginPath(); ctx.ellipse(12 * sc, 0, 4.2 * sc, 9.5 * sc, 0, 0, Math.PI * 2); ctx.fill();
        const bg = ctx.createLinearGradient(14 * sc, -6 * sc, bl, 8 * sc);
        if (silhouetteOnly) { bg.addColorStop(0, INK.CHAR); bg.addColorStop(1, INK.CHAR); }
        else { bg.addColorStop(0, '#464a4e'); bg.addColorStop(0.55, '#a8b0b4'); bg.addColorStop(1, enemy.phase2 ? '#ffe49c' : '#e6ebe8'); }
        ctx.fillStyle = bg;
        ctx.strokeStyle = '#181818';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(14 * sc, -5.2 * sc);
        ctx.quadraticCurveTo(bl * 0.62, -9.2 * sc, bl * 1.02, -3.5 * sc);
        ctx.lineTo(bl * 0.90, 6.2 * sc);
        ctx.quadraticCurveTo(bl * 0.55, 4.8 * sc, 14 * sc, 4.6 * sc);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
      if (!silhouetteOnly && (enemy.phase2 || isUnblockNow)) {
        ctx.strokeStyle = isUnblockNow ? 'rgba(255, 118, 48, 0.90)' : 'rgba(246, 206, 112, 0.82)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(18 * sc, -5.5 * sc);
        ctx.quadraticCurveTo(bl * 0.62, -10 * sc, bl * 1.02, -3.5 * sc);
        ctx.stroke();
      }
      ctx.restore();
    } else if (enemy.profile.weaponType === 'steppe_maul') {
      // 夯锤重牧专属：双手粗木长柄 + 巨型铜箍凿石牧夯重锤！
      ctx.save();
      ctx.translate(j.weapon.gripPos.x, j.weapon.gripPos.y);
      ctx.rotate(j.weapon.angle);
      const bl = enemy.bladeLen || 92 * sc;
      if (silhouetteOnly || !paintRelic(ctx, 'maul', -26 * sc, bl + 26 * sc, 48 * sc)) {
        ctx.strokeStyle = silhouetteOnly ? INK.CHAR : '#4a3622';
        ctx.lineWidth = 7.0 * sc;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-26 * sc, 0); ctx.lineTo(bl * 0.96, 0); ctx.stroke();
        ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#6b655a';
        ctx.strokeStyle = '#1b1712';
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.roundRect(bl * 0.56, -24 * sc, 30 * sc, 48 * sc, 5 * sc);
        ctx.fill(); ctx.stroke();
        if (!silhouetteOnly) {
          ctx.strokeStyle = '#b48a42';
          ctx.lineWidth = 3.2 * sc;
          ctx.beginPath();
          ctx.moveTo(bl * 0.64, -23 * sc); ctx.lineTo(bl * 0.64, 23 * sc);
          ctx.moveTo(bl * 0.78, -23 * sc); ctx.lineTo(bl * 0.78, 23 * sc);
          ctx.stroke();
          ctx.fillStyle = 'rgba(224, 214, 192, 0.36)';
          ctx.fillRect(bl * 0.67, -20 * sc, 8 * sc, 12 * sc);
        }
      }
      ctx.restore();
    } else if (enemy.profile.weaponType === 'moss_axe') {
      ctx.save();
      ctx.translate(j.weapon.gripPos.x, j.weapon.gripPos.y);
      ctx.rotate(j.weapon.angle);
      const bl = enemy.bladeLen || 92 * sc;
      if (silhouetteOnly || !paintRelic(ctx, 'axe', -24 * sc, bl + 24 * sc, 56 * sc)) {
        ctx.strokeStyle = silhouetteOnly ? INK.CHAR : '#3f3022';
        ctx.lineWidth = 6.6 * sc;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-24 * sc, 0); ctx.lineTo(bl * 0.88, 0); ctx.stroke();
        ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#52625b';
        ctx.strokeStyle = '#141a18';
        ctx.lineWidth = 1.85;
        ctx.beginPath();
        ctx.moveTo(bl * 0.46, -7 * sc); ctx.lineTo(bl * 0.90, -28 * sc);
        ctx.quadraticCurveTo(bl * 1.08, 0, bl * 0.88, 26 * sc);
        ctx.lineTo(bl * 0.46, 8 * sc);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        if (!silhouetteOnly) {
          ctx.fillStyle = 'rgba(72, 168, 98, 0.82)';
          ctx.beginPath(); ctx.ellipse(bl * 0.60, -8 * sc, 11 * sc, 5 * sc, 0.3, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(208, 224, 214, 0.68)';
          ctx.lineWidth = 1.9;
          ctx.beginPath(); ctx.moveTo(bl * 0.90, -24 * sc); ctx.quadraticCurveTo(bl * 1.04, 0, bl * 0.88, 22 * sc); ctx.stroke();
        }
      }
      ctx.restore();
    } else if (enemy.profile.weaponType === 'vine_blade' || enemy.profile.weaponType === 'twin_vine_blades') {
      const drawCrescentSickle = (px, py, ang, len, flipCurve) => {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ang);
        ctx.save();
        ctx.scale(1, flipCurve);
        const painted = !silhouetteOnly && paintRelic(ctx, 'sickle', -12 * sc, len + 12 * sc, 19 * sc);
        ctx.restore();
        if (!painted) {
          ctx.strokeStyle = silhouetteOnly ? INK.CHAR : '#2a3d2d';
          ctx.lineWidth = 3.8 * sc;
          ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(-12 * sc, 0); ctx.lineTo(6 * sc, 0); ctx.stroke();
          ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#d0e4d8';
          ctx.strokeStyle = '#14221a';
          ctx.lineWidth = 1.45;
          ctx.beginPath();
          ctx.moveTo(5 * sc, -2.8 * sc * flipCurve);
          ctx.quadraticCurveTo(len * 0.65, -18 * sc * flipCurve, len * 0.92, 6 * sc * flipCurve);
          ctx.quadraticCurveTo(len * 0.56, -7 * sc * flipCurve, 5 * sc, 3.0 * sc * flipCurve);
          ctx.closePath();
          ctx.fill(); ctx.stroke();
          if (!silhouetteOnly) {
            ctx.strokeStyle = 'rgba(76, 220, 138, 0.82)';
            ctx.lineWidth = 1.3;
            ctx.beginPath(); ctx.moveTo(9 * sc, -3 * sc * flipCurve); ctx.quadraticCurveTo(len * 0.62, -14 * sc * flipCurve, len * 0.86, 4 * sc * flipCurve); ctx.stroke();
          }
        }
        ctx.restore();
      };
      const bl = enemy.bladeLen || 56 * sc;
      drawCrescentSickle(j.weapon.gripPos.x, j.weapon.gripPos.y, j.weapon.angle, bl, 1);
      if (enemy.profile.weaponType === 'twin_vine_blades' && j.handFar) {
        drawCrescentSickle(j.handFar.x, j.handFar.y, j.weapon.angle + f * 2.25, bl * 0.86, -1);
      }
      if (mv && mv.id === 'vh_vine_whip' && moveProg >= 0.24 && moveProg <= 0.62 && !silhouetteOnly) {
        const ext = Math.sin(((moveProg - 0.24) / 0.38) * Math.PI);
        const whipLen = 175 * sc * ext;
        const eA = typeof enemy.facing === 'number' ? enemy.facing : (f === 1 ? 0 : Math.PI);
        const ex = j.weapon.gripPos.x + Math.cos(eA) * whipLen;
        const ey = j.weapon.gripPos.y + Math.sin(eA) * whipLen * 0.78;
        const mx = (j.weapon.gripPos.x + ex) * 0.5 - Math.sin(eA) * 26 * sc * ext;
        const my = (j.weapon.gripPos.y + ey) * 0.5 + Math.cos(eA) * 18 * sc * ext;
        ctx.save();
        ctx.strokeStyle = '#38b868';
        ctx.lineWidth = 3.8 * sc;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(j.weapon.gripPos.x, j.weapon.gripPos.y); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
        ctx.strokeStyle = '#8ef8b2';
        ctx.lineWidth = 1.4 * sc;
        ctx.stroke();
        ctx.restore();
      }
    } else if (enemy.profile.weaponType === 'twin_daggers') {
      if (arch === 'chiwei' && !silhouetteOnly && !enemy.whistleDropped) {
        ctx.save();
        ctx.translate(j.pelvis.x - f * 9 * sc, j.pelvis.y + 2 * sc);
        ctx.rotate(-f * 0.45);
        ctx.fillStyle = '#6ca486';
        ctx.strokeStyle = INK.CHAR;
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.roundRect(-2.4 * sc, -1 * sc, 4.8 * sc, 13 * sc, 1.8); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#c83024';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(0, 12 * sc); ctx.lineTo(-f * 4 * sc, 19 * sc); ctx.stroke();
        ctx.restore();
      }
      drawTwinDaggers(ctx, j, f, sc, { silhouetteOnly, unblockable: isUnblockNow, phase2: Boolean(enemy.phase2) });
    } else if (enemy.profile.weaponType === 'stele_shield') {
      drawSteleShieldWeapon(ctx, j.weapon, enemy, f, sc, { silhouetteOnly });
    } else if (enemy.profile.weaponType === 'broken_sword') {
      if (!enemy.swordPlanted) {
        drawBrokenInkSword(ctx, j.weapon, enemy, f, sc, { silhouetteOnly, unblockable: isUnblockNow });
      }
    } else if (enemy.profile.weaponType === 'tower_shield') {
      drawCurvedSaber(ctx, j.weapon, f, { bladeLen: enemy.bladeLen, hiltLen: enemy.hiltLen, silhouetteOnly });
      drawIronTowerShield(ctx, j.handFar, enemy, f, sc, { silhouetteOnly });
    } else if (enemy.profile.weaponType === 'bomb_satchel') {
      drawBombSatchelWeapon(ctx, j, f, sc, { silhouetteOnly });
    } else if (enemy.profile.weaponType === 'yantuo_bastion') {
      drawMoDao(ctx, j.weapon, f, {
        silhouetteOnly,
        unblockable: isUnblockNow || enemy.phase2,
        flaming: Boolean(enemy.phase2),
        bladeLen: enemy.bladeLen,
        hiltLen: enemy.hiltLen,
      });
      drawIronTowerShield(ctx, j.handFar, enemy, f, sc * 1.18, { silhouetteOnly });
    } else {
      drawMoDao(ctx, j.weapon, f, {
        silhouetteOnly,
        unblockable: isUnblockNow,
        isPeiXiao: arch === 'general',
        darkSteel: arch === 'xiewujiu',
        flaming: arch === 'general' && ((enemy.flameBladeTimer || 0) > 0 || enemy.phase2),
        bladeLen: enemy.bladeLen,
        hiltLen: enemy.hiltLen,
      });
    }
    if (!silhouetteOnly && enemy.iaidoTraces && enemy.iaidoTraces.length > 0) {
      ctx.save();
      ctx.lineCap = 'round';
      for (let ti = 0; ti < enemy.iaidoTraces.length; ti++) {
        const tr = enemy.iaidoTraces[ti];
        const a = clamp(tr.life / tr.maxLife, 0, 1);
        ctx.strokeStyle = tr.fiery ? `rgba(224, 54, 28, ${(a * 0.72).toFixed(3)})` : `rgba(188, 42, 30, ${(a * 0.64).toFixed(3)})`;
        ctx.lineWidth = 12 * a + 2;
        ctx.beginPath(); ctx.moveTo(tr.x1, tr.y1); ctx.lineTo(tr.x2, tr.y2); ctx.stroke();
        ctx.strokeStyle = `rgba(255, 242, 198, ${(a * 0.94).toFixed(3)})`;
        ctx.lineWidth = 3.2 * a + 0.6;
        ctx.beginPath(); ctx.moveTo(tr.x1, tr.y1); ctx.lineTo(tr.x2, tr.y2); ctx.stroke();
      }
      ctx.restore();
    }

    // 10.4 沈孤鸿「听风横剑」见切架势视觉提示：横贯断剑的凛冽飞白寒芒与逆风十字星闪（零圆形！）
    if (arch === 'shen' && mv && mv.isCounterStance && !silhouetteOnly && j.weapon) {
      const tC = performance.now() * 0.012;
      const pulse = 0.76 + 0.24 * Math.sin(tC * 2.2);
      const gx = j.weapon.gripPos.x;
      const gy = j.weapon.gripPos.y;
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(j.weapon.angle);
      // 剑脊飞白寒光刃脉
      ctx.strokeStyle = `rgba(220, 250, 255, ${(0.88 * pulse).toFixed(3)})`;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-8 * sc, 0);
      ctx.lineTo((enemy.phase2 ? 96 : 58) * sc, 0);
      ctx.stroke();
      // 剑柄十字见切寒星（直观警示：此时正面轻砍必被见切反斩！）
      const sr = 18 * sc * pulse;
      ctx.strokeStyle = isInkDomain ? '#c82b20' : '#d8f8ff';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-sr, 0); ctx.lineTo(sr, 0);
      ctx.moveTo(0, -sr * 0.85); ctx.lineTo(0, sr * 0.85);
      ctx.stroke();
      ctx.restore();
    }

    // 10.5 阿七磨刀微小金星
    if (!silhouetteOnly && enemy.sharpenSparks.length > 0) {
      ctx.save();
      for (const sp of enemy.sharpenSparks) {
        ctx.globalAlpha = clamp(sp.life / sp.maxLife, 0, 1);
        ctx.fillStyle = '#fff0b8';
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 11. 近侧臂（沈孤鸿用宽袍大袖执剑！）
    if (arch === 'shen') {
      drawElderWideSleeveArm(ctx, j.shNear, j.elbowNear, j.handNear, f, sc, { isNear: true, isPhase2: Boolean(enemy.phase2), silhouetteOnly });
    } else {
      drawEnemyArm(ctx, j.shNear, j.elbowNear, j.handNear, f, sc, {
        fillArm: silhouetteOnly ? INK.CHAR : (isCloth ? '#2e251d' : INK.DARK),
        armorType, silhouetteOnly, arch, isNear: true,
        phase2: Boolean(enemy.phase2), phase3: Boolean(enemy.phase3),
      });
    }
  }

  // 12. 冠帽与头巾
  drawEnemyHeadgear(ctx, j, enemy, silhouetteOnly);

  // 12.5 沾油 / 灼烧 / 交战态小兵头顶极简血架细条（未开战不显示血条，让世界更像活的！）
  if (!silhouetteOnly) {
    if (enemy.oiledTimer > 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(18, 14, 11, 0.34)';
      ctx.beginPath(); ctx.ellipse(enemy.x, enemy.y - 2, 26, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    if (enemy.burnTimer > 0) {
      const bt = performance.now() * 0.0055;
      ctx.save();
      const bg = ctx.createRadialGradient(j.chest.x, j.chest.y + 4, 3, j.chest.x, j.chest.y + 4, 24 * sc);
      bg.addColorStop(0, 'rgba(255, 198, 92, 0.38)');
      bg.addColorStop(0.55, 'rgba(226, 68, 22, 0.24)');
      bg.addColorStop(1, 'rgba(180, 28, 14, 0)');
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.arc(j.chest.x, j.chest.y + 4, 24 * sc, 0, Math.PI * 2); ctx.fill();
      for (let k = 0; k < 5; k++) {
        const sp = (bt + k * 0.21) % 1;
        const env = Math.sin(sp * Math.PI);
        const fx = j.chest.x + (k - 2) * 7 * sc + Math.sin(bt * 5 + k * 2) * 4;
        const fy = j.pelvis.y - sp * 46 * sc;
        ctx.fillStyle = k % 2 === 0
          ? `rgba(255, 228, 134, ${(env * 0.88).toFixed(3)})`
          : `rgba(244, 102, 28, ${(env * 0.84).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(fx, fy, 1.8 * sc, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    if (!enemy.isBoss && (enemy.hp < enemy.maxHp || enemy.posture > 0 || enemy.alertState === 'combat')) {
      const bx = j.head.x - 26;
      const by = j.head.y - 32;
      ctx.save();
      ctx.fillStyle = 'rgba(20, 15, 11, 0.74)';
      ctx.fillRect(bx - 1, by - 1, 54, 9);
      ctx.fillStyle = '#c43225';
      ctx.fillRect(bx, by, 52 * (enemy.hp / enemy.maxHp), 4.5);
      ctx.fillStyle = '#e8b954';
      ctx.fillRect(bx, by + 5.5, 52 * (enemy.posture / enemy.maxPosture), 2.5);
      ctx.restore();
    }
    if (enemy.glintFlash) {
      drawTelegraphGlint(ctx, enemy.glintFlash);
    }
  }

  // 12.65 战鼓亢奋气场环（敌兵受据点战鼓鼓舞时脚下浮现朱金气环，提示玩家优先劈鼓破阵！）
  if (!silhouetteOnly && (enemy.drumBuffTimer || 0) > 0 && enemy.animState !== 'dead') {
    const dp = 0.55 + 0.35 * Math.sin(performance.now() * 0.012);
    ctx.save();
    ctx.strokeStyle = `rgba(228, 86, 46, ${(0.52 * dp).toFixed(3)})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(enemy.x, enemy.y + 1, 24 * sc / 0.54, 10 * sc / 0.54, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 12.7 提灯钩客失明头顶眩晕印
  if (!silhouetteOnly && arch === 'hookman' && enemy.blindTimer > 0 && enemy.animState !== 'dead') {
    drawInkKanjiStamp(ctx, j.head.x, j.head.y - 40 * sc, '盲', { color: '#e6c278', scale: 0.85, alpha: 0.9 });
  }

  // 12.8 裴骁 / 赤苇 / 沈孤鸿 / 严拓 / 谢无咎二、三阶段气场（谢无咎三阶段升腾血月紫金玄墨焰！）
  if (!silhouetteOnly && (arch === 'general' || arch === 'chiwei' || arch === 'shen' || arch === 'yantuo' || arch === 'xiewujiu') && enemy.phase2 && enemy.animState !== 'dead') {
    const t2 = performance.now() * 0.004;
    const isXieP3 = arch === 'xiewujiu' && enemy.phase3;
    const emberCnt = isXieP3 ? 8 : (arch === 'xiewujiu' ? 6 : 4);
    ctx.save();
    for (let k = 0; k < emberCnt; k++) {
      const ph2 = (t2 + k / emberCnt) % 1;
      const ex = j.chest.x + Math.sin(t2 * (isXieP3 ? 4.2 : 3.0) + k * 2.1) * (isXieP3 ? 34 : 26) - f * ph2 * 18;
      const ey = j.pelvis.y - ph2 * (isXieP3 ? 86 : 68);
      ctx.globalAlpha = Math.sin(ph2 * Math.PI) * (isXieP3 ? 0.84 : 0.72);
      ctx.fillStyle = arch === 'xiewujiu'
        ? (k % 2 === 0 ? (isXieP3 ? '#ff3c4c' : '#c84862') : '#f0c068')
        : (k % 2 === 0 ? '#f0a638' : '#d63424');
      ctx.beginPath();
      ctx.arc(ex, ey, (isXieP3 ? 2.8 : 2.2) * (1 - ph2 * 0.45), 0, Math.PI * 2);
      ctx.fill();
    }
    // N3 谢无咎二/三境凌空玄墨剑阵（3~5 枚环绕肩背的墨金/血月悬浮短剑！）
    if (arch === 'xiewujiu') {
      const swCnt = isXieP3 ? 5 : 3;
      const nowSw = performance.now() * 0.0024;
      for (let sIdx = 0; sIdx < swCnt; sIdx++) {
        const angSw = -Math.PI * 0.82 + (sIdx / Math.max(1, swCnt - 1)) * Math.PI * 0.64 + Math.sin(nowSw + sIdx * 1.1) * 0.06;
        const distSw = (isXieP3 ? 52 : 44) * sc;
        const sx = j.chest.x - f * 8 * sc + Math.cos(angSw) * distSw;
        const sy = j.chest.y - 16 * sc + Math.sin(angSw) * distSw * 0.72 + Math.sin(nowSw * 1.8 + sIdx) * 3.5;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(angSw + Math.PI * 0.5);
        ctx.globalAlpha = isXieP3 ? 0.90 : 0.78;
        ctx.fillStyle = isXieP3 ? '#3a0e18' : '#1f1826';
        ctx.strokeStyle = isXieP3 ? '#ff5c54' : '#e6be6a';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -16 * sc);
        ctx.lineTo(3.4 * sc, 8 * sc);
        ctx.lineTo(0, 13 * sc);
        ctx.lineTo(-3.4 * sc, 8 * sc);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  // 12.8 寒霜冻足水墨冰棱（涉水敌兵被霜风凝冰锁足时双足结出苍青冰刺！）
  if (!silhouetteOnly && (enemy.frozenTimer || 0) > 0 && enemy.animState !== 'dead') {
    const fa = clamp(enemy.frozenTimer / 0.6, 0, 1);
    ctx.save();
    ctx.globalAlpha = fa * 0.90;
    for (const ft of [j.footNear, j.footFar]) {
      if (!ft) continue;
      ctx.fillStyle = 'rgba(202, 240, 252, 0.85)';
      ctx.strokeStyle = '#3c8ea8';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(ft.x - 14, ft.y + 3);
      ctx.lineTo(ft.x - 8, ft.y - 13);
      ctx.lineTo(ft.x - 1, ft.y - 5);
      ctx.lineTo(ft.x + 5, ft.y - 16);
      ctx.lineTo(ft.x + 13, ft.y + 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // 12.9 阶段三雷暴引雷静电弧（金属重盾/负碑敌兵或被玄铁飞镖扎中引雷时，身周跳动苍紫电弧预警！）
  if (!silhouetteOnly && enemy.animState !== 'dead' && ((enemy.lightningWarnTimer || 0) > 0 || (enemy.lightningRodTimer || 0) > 0)) {
    const lt2 = performance.now() * 0.018;
    const intense = (enemy.lightningWarnTimer || 0) > 0;
    ctx.save();
    ctx.strokeStyle = intense ? 'rgba(218, 236, 255, 0.92)' : 'rgba(164, 206, 255, 0.72)';
    ctx.lineWidth = intense ? 1.9 : 1.3;
    const arcCount = intense ? 3 : 2;
    for (let k = 0; k < arcCount; k++) {
      const a = lt2 * 0.4 + k * 2.1;
      const rx = 20 * sc;
      const sx1 = j.chest.x + Math.cos(a) * rx;
      const sy1 = j.chest.y + Math.sin(a) * 14 * sc;
      const mx = j.chest.x + Math.cos(a + 0.9) * (rx * 0.5);
      const my = j.chest.y - 12 * sc + Math.sin(lt2 + k) * 8;
      const sx2 = j.head.x + Math.sin(a * 1.3) * 12 * sc;
      const sy2 = j.head.y - 8 * sc;
      ctx.beginPath();
      ctx.moveTo(sx1, sy1); ctx.lineTo(mx, my); ctx.lineTo(sx2, sy2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 13. 架刀弧线 / 锁定准印 / 「危」 / 心口死印 / 起疑「？」 / 战前日常低语（领域内清除白阴影，令唯一朱红杀招极端锐利！）
  if (isInkDomain) {
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
  }
  if (!silhouetteOnly && isLockedTarget && enemy.animState !== 'dead') {
    const lt = performance.now() * 0.001;
    const pulse = 1 + Math.sin(lt * 6.2) * 0.08;
    const lockCol = isInkDomain ? '#c82b20' : '#e6b85c';
    const lockAccent = '#d8382a';
    ctx.save();
    ctx.strokeStyle = isInkDomain ? 'rgba(200, 43, 32, 0.55)' : 'rgba(234, 186, 86, 0.52)';
    ctx.lineWidth = 2.0;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.ellipse(enemy.x, enemy.y + 2, 32 * sc / 0.54, 12 * sc / 0.54, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.translate(j.chest.x, j.chest.y);
    ctx.rotate(lt * 0.9);
    const rr = 14 * pulse;
    ctx.strokeStyle = lockCol;
    ctx.lineWidth = 2.0;
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      ctx.beginPath();
      ctx.moveTo(ca * (rr - 4), sa * (rr - 4));
      ctx.lineTo(ca * (rr + 3), sa * (rr + 3));
      ctx.stroke();
    }
    ctx.fillStyle = lockAccent;
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  if (!silhouetteOnly) {
    if (enemy.animState === 'guard') {
      const ga = typeof enemy.facing === 'number' ? enemy.facing : (f === 1 ? 0 : Math.PI);
      ctx.save();
      ctx.translate(j.chest.x + Math.cos(ga) * 10, j.chest.y + 4 + Math.sin(ga) * 8);
      ctx.scale(1.0, 1.0 - 0.22 * Math.abs(Math.sin(ga)));
      ctx.strokeStyle = 'rgba(236, 244, 250, 0.72)';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.arc(0, 0, 40 * sc, ga - 0.90, ga + 0.90);
      ctx.stroke();
      ctx.restore();
    }
    if (mv && mv.unblockable && moveProg < mv.activeEnd) {
      const pulse = 0.85 + Math.sin(performance.now() * 0.035) * 0.20;
      drawInkKanjiStamp(ctx, j.head.x, j.head.y - 44 * sc, '危', { color: isInkDomain ? '#c82b20' : '#ff4232', scale: isInkDomain ? pulse * 1.15 : pulse });
    } else if (enemy.animState === 'mercy_kneel') {
      ctx.save();
      ctx.font = 'bold 12.5px "Songti SC", serif';
      ctx.textAlign = 'center';
      const txt = enemy.archetype === 'yantuo'
        ? 'E · 收刀结盟（撤总坛盾阵）  |  J · 斩落铁壁'
        : enemy.archetype === 'chiwei'
          ? 'E · 收刀结盟（启分洪总闸）  |  J · 斩断暗影'
          : enemy.archetype === 'shen'
            ? 'E · 收剑结盟（放北崖长索）  |  J · 斩断旧锋'
            : 'E · 折印留命   |   J · 斩落首级';
      const tw = ctx.measureText(txt).width + 24;
      ctx.fillStyle = 'rgba(20, 15, 11, 0.86)';
      ctx.strokeStyle = 'rgba(226, 174, 82, 0.80)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.roundRect(j.head.x - tw * 0.5, j.head.y - 62 * sc, tw, 24, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fae6b8';
      ctx.fillText(txt, j.head.x, j.head.y - 46 * sc);
      ctx.restore();
    } else if (enemy.plungeVulnerable) {
      drawDeathblowSeal(ctx, j.chest.x + f * 4, j.chest.y + 2, performance.now() * 0.001, silhouetteOnly);
      ctx.save();
      ctx.font = 'bold 12px "Songti SC", serif';
      ctx.textAlign = 'center';
      const pTxt = 'E · 天降暗杀';
      const pTw = ctx.measureText(pTxt).width + 20;
      ctx.fillStyle = 'rgba(26, 12, 10, 0.88)';
      ctx.strokeStyle = 'rgba(232, 74, 52, 0.86)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.roundRect(j.head.x - pTw * 0.5, j.head.y - 62 * sc, pTw, 22, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe2b8';
      ctx.fillText(pTxt, j.head.x, j.head.y - 47 * sc);
      ctx.restore();
    } else if (enemy.animState === 'staggered' || enemy.stealthVulnerable) {
      drawDeathblowSeal(ctx, j.chest.x + f * 4, j.chest.y + 4, performance.now() * 0.001, silhouetteOnly);
      if (enemy.stealthVulnerable && enemy._ambushLabel) {
        ctx.save();
        ctx.font = 'bold 11.5px "Songti SC", serif';
        ctx.textAlign = 'center';
        const sTw = ctx.measureText(enemy._ambushLabel).width + 18;
        ctx.fillStyle = 'rgba(22, 12, 10, 0.84)';
        ctx.strokeStyle = 'rgba(224, 72, 52, 0.78)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(j.head.x - sTw * 0.5, j.head.y - 58 * sc, sTw, 21, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fae4c0';
        ctx.fillText(enemy._ambushLabel, j.head.x, j.head.y - 44 * sc);
        ctx.restore();
      }
    } else if (enemy.alertState === 'suspicious') {
      const sScale = 0.82 + enemy.suspicion * 0.26;
      drawInkKanjiStamp(ctx, j.head.x, j.head.y - 36 * sc, '?', { color: '#f2cc7c', scale: sScale, alpha: 0.9 });
    } else if (enemy.isBoss && (enemy.yielded || enemy.standDown) && enemy.animState !== 'dead') {
      const heroNear = Boolean(enemy._heroTalkPrompt);
      if (heroNear) {
        ctx.save();
        ctx.font = 'bold 12px "Songti SC", serif';
        ctx.textAlign = 'center';
        const txt = `E · 与${enemy.story?.shortName || '故人'}交谈`;
        const tw = ctx.measureText(txt).width + 20;
        ctx.fillStyle = 'rgba(20, 15, 11, 0.82)';
        ctx.strokeStyle = 'rgba(226, 174, 82, 0.72)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(j.head.x - tw * 0.5, j.head.y - 58 * sc, tw, 22, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fae6b8';
        ctx.fillText(txt, j.head.x, j.head.y - 43 * sc);
        ctx.restore();
      }
    }

    if (enemy.murmur && (enemy.alertState !== 'combat' || enemy.murmur.allowInCombat)) {
      const topY = enemy.alertState === 'suspicious' ? j.head.y - 58 * sc : j.head.y - 32 * sc;
      if (!suppressMurmur) drawAmbientMurmur(ctx, j.head.x, topY, enemy.murmur);
    }
  }

  // 13.5 赤苇娘子身周飘散的水墨苇叶与朱砂苇穗
  if (!silhouetteOnly && enemy.reedPetals && enemy.reedPetals.length > 0) {
    ctx.save();
    for (let i = 0; i < enemy.reedPetals.length; i++) {
      const rp = enemy.reedPetals[i];
      const a = clamp(rp.life / Math.min(0.45, rp.maxLife), 0, 1) * 0.88;
      ctx.save();
      ctx.translate(rp.x, rp.y);
      ctx.rotate(rp.rot);
      ctx.fillStyle = rp.crimson ? `rgba(208, 46, 36, ${a.toFixed(3)})` : `rgba(26, 20, 20, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(-rp.size, 0);
      ctx.quadraticCurveTo(0, -rp.size * 0.36, rp.size, 0);
      ctx.quadraticCurveTo(0, rp.size * 0.36, -rp.size, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // 14. 狂草兵刃刀光
  for (const ar of enemy.slashArcs) {
    const a = clamp(ar.life / ar.maxLife, 0, 1);
    drawCalligraphicSlashArc(ctx, {
      cx: ar.cx, cy: ar.cy,
      radius: ar.radius, scaleX: ar.scaleX, scaleY: ar.scaleY,
      startAngle: ar.startAngle, endAngle: ar.endAngle,
      rotation: ar.rotation || 0,
      tiltY: ar.tiltY ?? 1.0,
      headT: ar.headT, tailT: ar.tailT,
      thickness: ar.thickness,
      alpha: a,
      accentColor: ar.accent,
      wash: arch === 'shen' ? 'frost' : arch === 'liuqinglan' ? 'jade' :
        arch === 'thunder_lord' ? 'violet' : null,
      heavy: ar.heavy,
      silhouetteOnly,
      seed: ar.seed,
    });
  }

  if (!silhouetteOnly && !showSkeleton && (shadowSense || scoutVision) && enemy._visionConeDebug && enemy.animState !== 'dead' && enemy.alertState !== 'combat' && !enemy.standDown) {
    const vc = enemy._visionConeDebug;
    const isSusp = enemy.alertState === 'suspicious';
    const visAlpha = vc.blocked ? 0.42 : 1.0;
    ctx.save();
    ctx.globalAlpha = visAlpha;
    ctx.translate(enemy.x, enemy.y);
    ctx.scale(1.0, 0.80);
    if (shadowSense) {
      ctx.fillStyle = isSusp ? 'rgba(218, 96, 62, 0.13)' : 'rgba(136, 198, 206, 0.09)';
      ctx.strokeStyle = isSusp ? 'rgba(228, 108, 72, 0.42)' : 'rgba(148, 212, 220, 0.30)';
    } else {
      // 下蹲侦察专用：极克制的宣墨淡扇面与虚弧，清晰指示敌兵视线朝向而不破水墨画风
      ctx.fillStyle = isSusp ? 'rgba(196, 66, 44, 0.12)' : 'rgba(46, 36, 26, 0.075)';
      ctx.strokeStyle = isSusp ? 'rgba(214, 78, 52, 0.38)' : 'rgba(66, 52, 38, 0.26)';
      ctx.setLineDash([8, 6]);
    }
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, vc.range * 0.92, vc.angle - vc.halfAngle, vc.angle + vc.halfAngle);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  if (showSkeleton) {
    // 骨架模式可视化 2D 视野锥（日常=暖琥珀 / 起疑=朱红 / 交战=淡青）
    if (enemy._visionConeDebug && enemy.animState !== 'dead') {
      const vc = enemy._visionConeDebug;
      const isAlert = enemy.alertState === 'suspicious';
      const isCombat = enemy.alertState === 'combat';
      ctx.save();
      ctx.translate(enemy.x, enemy.y);
      ctx.scale(1.0, 0.80);
      ctx.fillStyle = isCombat ? 'rgba(80, 176, 220, 0.08)' : isAlert ? 'rgba(228, 76, 48, 0.14)' : 'rgba(232, 178, 76, 0.12)';
      ctx.strokeStyle = isCombat ? 'rgba(80, 176, 220, 0.34)' : isAlert ? 'rgba(228, 76, 48, 0.56)' : 'rgba(232, 178, 76, 0.48)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, vc.range, vc.angle - vc.halfAngle, vc.angle + vc.halfAngle);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.strokeStyle = arch === 'archer' ? 'rgba(232, 108, 178, 0.88)' : arch === 'spearman' ? 'rgba(82, 214, 152, 0.88)' : arch === 'raider' ? 'rgba(244, 178, 72, 0.88)' : 'rgba(64, 152, 224, 0.88)';
    ctx.lineWidth = 1.5;
    const bones = [
      [j.pelvis, j.chest], [j.chest, j.head],
      [j.hipFar, j.kneeFar], [j.kneeFar, j.footFar],
      [j.hipNear, j.kneeNear], [j.kneeNear, j.footNear],
      [j.shFar, j.elbowFar], [j.elbowFar, j.handFar],
      [j.shNear, j.elbowNear], [j.elbowNear, j.handNear],
      [j.weapon.hiltEnd, j.weapon.bladeTip],
    ];
    for (const [a, b] of bones) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    ctx.restore();
  }
  ctx.restore();
}

/** 统一在地面层绘制所有前摇中的 2D 招式空间水墨预警（位于角色脚底之下，视觉自然不遮人） */
export function drawEnemyGroundTelegraphs(ctx, enemies, silhouetteOnly = false, viewRect = null) {
  if (!enemies || !enemies.length) return;
  for (const en of enemies) {
    if (!en || en.animState === 'dead' || !en.combat || !en.combat.activeMove) continue;
    const mv = en.combat.activeMove;
    if (!mv.telegraph) continue;
    const enSy = en.y - (en.elevVisual || 0);
    if (viewRect && (en.x < viewRect.x1 - 280 || en.x > viewRect.x2 + 280 || enSy < viewRect.y1 - 280 || enSy > viewRect.y2 + 280)) continue;
    const p = en.combat.elapsed / Math.max(0.01, mv.duration);
    const endP = mv.roarAt || mv.activeStart || 0.45;
    if (p > endP + 0.05) continue;
    const teleProg = clamp(p / Math.max(0.05, endP), 0, 1);
    const eAng = typeof en.facing === 'number' ? en.facing : (en.faceSign === 1 ? 0 : Math.PI);
    drawGroundTelegraph(ctx, {
      ...mv.telegraph,
      x: en.x,
      y: en.y - (en.elevVisual || 0),
      angle: eAng,
      progress: teleProg,
      unblockable: Boolean(mv.unblockable),
      accent: mv.accent || 'cinnabar',
      silhouetteOnly,
    });
  }
}
