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
    scale: 1.04,
    shoulderScale: 0.94,
    hipScale: 0.92,
    bladeLen: 74,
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
    hurtMove: 'shen_hurt',
    counterMove: 'shen_riposte_flash',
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
  const dtSq = dt * dt;
  const nowSec = performance.now() * 0.001;
  // 传送/跨区唤醒防衣摆拉丝保护：若挂点瞬移 > 160 px，立即重置整条布链至新坐标
  if (Math.hypot(pinX - nodes[0].x, pinY - nodes[0].y) > 160) {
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

  for (let i = 1; i < nodes.length; i++) {
    const p = nodes[i];
    const vx = (p.x - p.ox) * damping;
    const vy = (p.y - p.oy) * damping;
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
    visionHalfAngle: archetype === 'general' ? 1.24 : 1.12,
    scale: sc,
    bladeLen: prof.bladeLen,
    hiltLen: prof.hiltLen,
    isBoss: archetype === 'general' || archetype === 'chiwei' || archetype === 'shen' || archetype === 'yantuo' || archetype === 'xiewujiu',
    lanternIntact: archetype === 'hookman',
    lanternHits: 0,
    blindTimer: 0,
    steleIntact: archetype === 'monolith',
    steleHp: archetype === 'monolith' ? 2 : 0,
    shieldIntact: archetype === 'shieldman' || archetype === 'yantuo',
    shieldHp: archetype === 'yantuo' ? 3 : archetype === 'shieldman' ? 2 : 0,
    berserkMode: false,
    inShadowStealth: false,
    shadowTimer: 0,
    stealthAlpha: 1.0,
    snuffCd: 3.6,
    waterRippleCd: 0,
    hp: archetype === 'xiewujiu' ? 340 : archetype === 'general' ? 240 : archetype === 'yantuo' ? 280 : archetype === 'shen' ? 250 : archetype === 'chiwei' ? 225 : archetype === 'monolith' ? 148 : archetype === 'shieldman' ? 132 : archetype === 'spearman' ? 115 : archetype === 'hookman' ? 108 : archetype === 'bomber' ? 82 : archetype === 'archer' ? 74 : 88,
    maxHp: archetype === 'xiewujiu' ? 340 : archetype === 'general' ? 240 : archetype === 'yantuo' ? 280 : archetype === 'shen' ? 250 : archetype === 'chiwei' ? 225 : archetype === 'monolith' ? 148 : archetype === 'shieldman' ? 132 : archetype === 'spearman' ? 115 : archetype === 'hookman' ? 108 : archetype === 'bomber' ? 82 : archetype === 'archer' ? 74 : 88,
    posture: 0,
    maxPosture: archetype === 'xiewujiu' ? 132 : archetype === 'general' ? 100 : archetype === 'yantuo' ? 120 : archetype === 'shen' ? 108 : archetype === 'chiwei' ? 96 : archetype === 'monolith' ? 84 : archetype === 'shieldman' ? 78 : archetype === 'spearman' ? 72 : archetype === 'hookman' ? 64 : archetype === 'bomber' ? 50 : archetype === 'archer' ? 46 : 56,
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
    },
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
    capeTop: makeEnemyChain(x, y - 104 * sc, (archetype === 'general' || archetype === 'xiewujiu') ? 7 : 5, ((archetype === 'general' || archetype === 'xiewujiu') ? 15.8 : 11.5) * sc),
    capeMid: makeEnemyChain(x, y - 100 * sc, (archetype === 'general' || archetype === 'xiewujiu') ? 7 : 5, ((archetype === 'general' || archetype === 'xiewujiu') ? 17.0 : 12.2) * sc),
    capeBot: makeEnemyChain(x, y - 96 * sc,  (archetype === 'general' || archetype === 'xiewujiu') ? 7 : 5, ((archetype === 'general' || archetype === 'xiewujiu') ? 15.8 : 11.5) * sc),
    plume:   makeEnemyChain(x, y - 132 * sc, archetype === 'general' ? 6 : 5, (archetype === 'general' ? 10.2 : 9.0) * sc),
    tassetL: makeEnemyChain(x, y - 68 * sc,  4, 10.5 * sc),
    tassetR: makeEnemyChain(x, y - 68 * sc,  4, 10.5 * sc),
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

/** 11. 铁闸关 Boss · 镇关铁壁严拓（一阶段铁盾防线+连雷阵；碎盾或半血后弃盾燃火裂地狂战！） */
export function createYantuoRig(x, y, opts = {}) {
  return buildEnemyBase('yantuo', x, y, { name: '镇关铁壁 · 严拓', ...opts });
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
  if ((enemy.archetype === 'general' || enemy.archetype === 'chiwei' || enemy.archetype === 'shen' || enemy.archetype === 'yantuo' || enemy.archetype === 'xiewujiu') && playAwaken && !enemy._awakenPlayed) {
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

function checkBossPhase2(enemy, onEffect) {
  const triggerYantuoP2 = enemy.archetype === 'yantuo' && (!enemy.shieldIntact || enemy.hp <= enemy.maxHp * 0.58);
  const triggerXieP2 = enemy.archetype === 'xiewujiu' && enemy.hp <= enemy.maxHp * 0.66;
  const triggerStdP2 = (enemy.archetype === 'general' || enemy.archetype === 'chiwei' || enemy.archetype === 'shen') && enemy.hp <= enemy.maxHp * 0.55;
  if (!enemy.phase2 && enemy.hp > 0 && (triggerStdP2 || triggerYantuoP2 || triggerXieP2)) {
    enemy.phase2 = true;
    enemy.ai.attackCd = Math.min(enemy.ai.attackCd, 0.32);
    if (enemy.archetype === 'chiwei') enemy.snuffCd = Math.min(enemy.snuffCd || 1, 0.6);
    if (enemy.archetype === 'shen') enemy.bladeLen = 104;
    if (enemy.archetype === 'xiewujiu') enemy.bladeLen = 114;
    if (enemy.archetype === 'yantuo') {
      enemy.shieldIntact = false;
      enemy.shieldHp = 0;
      enemy.bladeLen = 110;
    }
    enemy.posture = Math.min(enemy.posture, Math.round(enemy.maxPosture * 0.45));
    startEnemyMove(enemy, 'boss_phase_roar', { onEffect: null });
    onEffect?.({ type: 'boss_phase2', x: enemy.x, y: enemy.y - 108, name: enemy.name, archetype: enemy.archetype, boss: enemy });
    return;
  }
  if (enemy.archetype === 'xiewujiu' && enemy.phase2 && !enemy.phase3 && enemy.hp > 0 && enemy.hp <= enemy.maxHp * 0.34) {
    enemy.phase3 = true;
    enemy.bladeLen = 122;
    enemy.posture = Math.min(enemy.posture, Math.round(enemy.maxPosture * 0.40));
    startEnemyMove(enemy, 'boss_phase_roar', { onEffect: null });
    onEffect?.({ type: 'boss_phase3', x: enemy.x, y: enemy.y - 108, name: enemy.name, archetype: enemy.archetype, boss: enemy });
  }
}

export function startEnemyMove(enemy, moveId, { onEffect = null } = {}) {
  const move = ENEMY_MOVES[moveId];
  if (!move) return;
  const c = enemy.combat;
  c.activeMove = move;
  c.elapsed = 0;
  c.lungeTriggered = false;
  c.activeTriggered = false;
  c.impactTriggered = false;
  c.glintTriggered = false;
  c.drawSoundPlayed = false;
  c.arrowFired = false;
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
    onEffect?.({ type: 'enemy_unblockable_warn', x: enemy.x, y: enemy.y - 130, faceSign: enemy.faceSign });
  } else if (move.isEvade) {
    onEffect?.({ type: 'dash', x: enemy.x, y: enemy.y });
  }
}

/** 敌将受击或格挡响应 */
export function applyHitToEnemy(enemy, hero, move, { onEffect = null, mercyEligible = false } = {}) {
  if (enemy.animState === 'dead' || enemy.yielded || (enemy.isBoss && enemy.standDown)) return { outcome: 'none' };
  // 单膝待决保护期内免疫连招误杀，确保玩家能看清并从容选择 E 结盟或 J 斩杀
  if (enemy.animState === 'mercy_kneel' && (enemy.mercyLockTimer || 0) > 0) return { outcome: 'none' };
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
      onEffect?.({ type: 'enemy_guard', material: 'heavy', x: midX, y: midY, faceSign: -f, angle: Math.atan2(-toHY, -toHX), hitstop: 0.055, shake: 8 });
      if (hero && hero.vx != null) hero.vx = (toHX / toHD) * 145;
      return { outcome: 'shield_deflected' };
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

  const maxBlocks = enemy.archetype === 'raider' ? 1 : 2;
  if (canGuard && (enemy.animState === 'guard' || enemy.ai.blockedStreak < maxBlocks)) {
    enemy.animState = 'guard';
    enemy.ai.guardTimer = enemy.archetype === 'raider' ? 0.36 : 0.55;
    enemy.ai.blockedStreak += 1;
    enemy.posture = Math.min(enemy.maxPosture, enemy.posture + Math.round((move.postureDmg || 14) * 0.55));
    enemy.postureRegenDelay = 2.6;
    const kb = enemy.archetype === 'raider' ? 175 : 140;
    enemy.vx = -(toHX / toHD) * kb;
    enemy.vy = -(toHY / toHD) * kb * 0.72;
    enemy.hitFlash = 0.08;

    const midX = (hero.x + enemy.x) * 0.5;
    const midY = (hero.y + enemy.y) * 0.5 - 70;
    onEffect?.({ type: 'enemy_guard', material: enemy.profile.armorType || 'garrison', x: midX, y: midY, faceSign: -f, angle: Math.atan2(-toHY, -toHX), hitstop: 0.045, shake: 6 });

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
    dmg = enemy.isBoss ? (move.bossDmg || 82) : Math.max(enemy.hp, move.dmg || 96);
    pDmg = enemy.isBoss ? (move.postureDmg || 68) : enemy.maxPosture;
  } else {
    dmg = isExec ? move.dmg : Math.round((enemy.animState === 'staggered' ? (move.dmg || 16) * 1.45 : (move.dmg || 16)) * weaponDmgMul * ambushMult * (hasEmberStrike ? 1.18 : 1.0) * iaidoClaspMul);
    pDmg = isExec ? 0 : Math.round((move.postureDmg || 16) * weaponPosMul * ambushMult * whetstoneMul * ironBreakMul * bastionMul * iaidoClaspMul);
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

  enemy.hp = Math.max(0, enemy.hp - dmg);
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

  // 反贪刀动态博弈：连吃多刀轻斩不再当木桩，精英会侧闪反刺，Boss 会以见切弹反/霸体快慢刀打断玩家无脑连按！
  enemy.ai.hitStreak = (enemy.ai.hitStreak || 0) + 1;
  enemy.ai.hitStreakTimer = 1.85;
  const activeHasHyperArmor = Boolean(enemy.combat.activeMove && enemy.combat.activeMove.hyperArmor);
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
    const thresh = (archH === 'shen' || archH === 'chiwei') ? 2 : 3;
    if (enemy.ai.hitStreak >= thresh && !move.guardBreak) {
      enemy.ai.hitStreak = 0;
      enemy.ai.counterCd = enemy.isBoss ? 2.6 : 3.4;
      enemy.facing = Math.atan2(toHY, toHX);
      enemy.depthFacing = Math.sin(enemy.facing);
      enemy.faceSign = hero.x >= enemy.x ? 1 : -1;
      if (archH === 'shen') {
        didRetaliate = true;
        onEffect?.({ type: 'enemy_deflect_counter', x: (hero.x + enemy.x) * 0.5, y: enemy.y - 72, faceSign: enemy.faceSign });
        startEnemyMove(enemy, Math.random() < 0.55 ? 'shen_riposte_flash' : 'shen_wind_triad', { onEffect });
      } else if (archH === 'xiewujiu') {
        didRetaliate = true;
        onEffect?.({ type: 'enemy_deflect_counter', x: (hero.x + enemy.x) * 0.5, y: enemy.y - 76, faceSign: enemy.faceSign });
        startEnemyMove(enemy, Math.random() < 0.55 ? 'shen_riposte_flash' : 'modao_delay_feint', { onEffect });
      } else if (archH === 'general') {
        didRetaliate = true;
        onEffect?.({ type: 'enemy_deflect_counter', x: (hero.x + enemy.x) * 0.5, y: enemy.y - 76, faceSign: enemy.faceSign });
        startEnemyMove(enemy, Math.random() < 0.62 ? 'modao_delay_feint' : 'modao_pommel_bash', { onEffect });
      } else if (archH === 'chiwei') {
        didRetaliate = true;
        onEffect?.({ type: 'enemy_deflect_counter', x: (hero.x + enemy.x) * 0.5, y: enemy.y - 68, faceSign: enemy.faceSign });
        startEnemyMove(enemy, 'chiwei_phantom_cross', { onEffect });
      } else if (archH === 'yantuo') {
        didRetaliate = true;
        onEffect?.({ type: 'enemy_deflect_counter', x: (hero.x + enemy.x) * 0.5, y: enemy.y - 78, faceSign: enemy.faceSign });
        startEnemyMove(enemy, enemy.phase2 ? 'yantuo_quake_ring' : 'yantuo_shield_charge', { onEffect });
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

  const interruptible = !didRetaliate && !activeHasHyperArmor && (!enemy.combat.activeMove || move.guardBreak || move.heavy || wasUnaware);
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
  enemy.staggerTimer = 3.0;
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
  enemy.combat.parriedByHero = true;
  enemy.combat.didHitHero = true;
  enemy.posture = Math.min(enemy.maxPosture, enemy.posture + (enemy.archetype === 'general' ? 36 : 42));
  enemy.postureRegenDelay = 3.2;
  enemy.vx = -enemy.faceSign * 220;
  enemy.hitFlash = 0.16;

  if (enemy.posture >= enemy.maxPosture) {
    triggerEnemyStagger(enemy, onEffect);
    return { brokePosture: true };
  }
  startEnemyMove(enemy, enemy.profile.hurtMove, { onEffect: null });
  return { brokePosture: false };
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

  if (rt.timer <= 0) {
    if (arch === 'raider') {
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
    } else if (arch === 'archer' || arch === 'bomber') {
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
        onEffect?.({ type: 'sharpen_tick', x: enemy.x, y: enemy.y });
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
    // 沈孤鸿实战架势：冷冽中段斜剑，霜气凝锋、步态轻灵
    const sway = Math.sin(ph * 1.1) * 1.4;
    return {
      lean: 0.10 + moveBlend * 0.08,
      crouch: 8 + moveBlend * 2.2 - bounce,
      twist: -0.26 - strideBias * 0.18,
      jumpY: 0, strideNear, strideFar, liftNear, liftFar, bootPitchNear, bootPitchFar,
      handNear: { x: 20 - strideBias * 4, y: 20 + sway },
      handFar:  { x: -12 + strideBias * 6, y: 24 - sway * 0.5 },
      bladeAngle: -0.42 + Math.sin(ph) * 0.03, twoHanded: false, gripSpread: 0,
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
  enemy.drumBuffTimer = Math.max(0, (enemy.drumBuffTimer || 0) - dt);
  if (enemy.drumBuffTimer > 0 && ai.attackCd > 0) {
    ai.attackCd = Math.max(0, ai.attackCd - dt * 0.28);
  }
  if ((enemy.mercyLockTimer || 0) > 0) enemy.mercyLockTimer = Math.max(0, enemy.mercyLockTimer - dt);
  if (enemy.burnTimer > 0 && enemy.frozenTimer > 0) {
    enemy.frozenTimer = 0;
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
  const oilSpeedScale = (enemy.stunTimer || 0) > 0
    ? 0.0
    : (enemy.frozenTimer || 0) > 0
      ? (enemy.isBoss ? 0.12 : 0.0)
      : (enemy.oiledTimer > 0 ? 0.62 : drumSpeedBoost);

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

    if (enemy._leashRetreatCd > 0) {
      enemy._leashRetreatCd = Math.max(0, enemy._leashRetreatCd - dt);
    }
    if (enemy._leashRetreatCd <= 0 && (dist < instantDist || (heroNoisy && dist < noisyRange) || bossCrossTrigger)) {
      alertEnemyToCombat(enemy, hero, { onEffect, playAwaken: true });
    } else if (enemy._leashRetreatCd <= 0 && (dist < suspectDist || bossWarnTrigger)) {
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
      onEffect?.({ type: 'enemy_whoosh_heavy', x: enemy.x, y: enemy.y - 72, faceSign: enemy.faceSign });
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
      } else if (hs.mode === 'hero_spot') {
        onEffect?.({
          type: 'spawn_hazard_strike',
          x: hero.x, y: hero.y,
          radius: hs.radius, delay: hs.delay, dmg: hs.dmg, postureDmg: hs.postureDmg, style: hs.style, angle: eAng,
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

    if (move.fireAt && !c.arrowFired && p >= move.fireAt && enemy.joints.weapon) {
      c.arrowFired = true;
      const wp = enemy.joints.weapon;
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

    if (move.waveAt && !c.waveFired && p >= move.waveAt) {
      c.waveFired = true;
      const galeBoost = Boolean(stage && stage.galeState && stage.galeState.active && stage.galeState.phase === 'surge');
      const eAng = typeof enemy.facing === 'number' ? enemy.facing : (enemy.faceSign === 1 ? 0 : Math.PI);
      const angles = move.waveSpread ? [eAng - 0.24, eAng + 0.24] : [eAng];
      for (const a of angles) {
        onEffect?.({
          type: 'sword_wave_fire',
          owner: enemy,
          team: 'enemy',
          x: enemy.x + Math.cos(a) * 44,
          y: enemy.y - 54 + Math.sin(a) * 20,
          groundY: enemy.y,
          angle: a,
          speed: galeBoost ? 740 : 560,
          dmg: galeBoost ? 20 : 15,
          postureDmg: galeBoost ? 26 : 18,
          heavy: Boolean(galeBoost || enemy.phase2),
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
      });
    }

    const chainOk = move.chainTo && !c.parriedByHero && p >= (move.chainAt || 0.72)
      && (move.chainChance == null || Math.random() < move.chainChance || ai.mode === 'parry_drill');
    if (chainOk) {
      enemy.facing = wantAngle;
      enemy.depthFacing = Math.sin(wantAngle);
      enemy.faceSign = wantFace;
      startEnemyMove(enemy, move.chainTo, { onEffect });
    } else if (p >= 1.0) {
      c.activeMove = null;
      enemy.activeArc = null;
      enemy.animState = 'stalk';
      const p2Scale = enemy.phase2 ? 0.76 : 1.0;
      ai.attackCd = arch === 'archer'
        ? (ai.mode === 'parry_drill' ? 0.72 : (1.15 + Math.random() * 0.55))
        : ai.mode === 'parry_drill'
          ? 0.62
          : (0.38 + Math.random() * 0.34) * p2Scale;
      ai.intent = arch === 'spearman' ? (dist < 130 ? 'retreat' : 'circle')
        : (Math.random() < 0.48 ? 'circle' : 'retreat');
      ai.intentTimer = 0.46 + Math.random() * 0.42;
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
    if (arch === 'chiwei') {
      enemy.snuffCd = Math.max(0, (enemy.snuffCd ?? 4) - dt);
      enemy.waterRippleCd = Math.max(0, (enemy.waterRippleCd || 0) - dt);
      if (enemy.inShadowStealth) {
        enemy.shadowTimer = Math.max(0, enemy.shadowTimer - dt);
        const inBrightLight = Boolean(stage && stage.props && stage.props.some((pr) =>
          pr.type === 'canal_brazier' && pr.lit && Math.hypot(enemy.x - pr.x, (enemy.y - pr.y) * 1.2) < 135,
        ));
        if (inBrightLight) {
          enemy.inShadowStealth = false;
          enemy.shadowTimer = 0;
          enemy.hitFlash = 0.20;
          onEffect?.({ type: 'chiwei_revealed', x: enemy.x, y: enemy.y - 64 });
        } else if (enemy.waterRippleCd <= 0) {
          enemy.waterRippleCd = 0.34;
          onEffect?.({ type: 'water_ripple', x: enemy.x, y: enemy.y, subtle: true });
        }
      }
      const targetStealthA = enemy.inShadowStealth ? 0.11 : 1.0;
      enemy.stealthAlpha = lerp(enemy.stealthAlpha ?? 1.0, targetStealthA, Math.min(1, dt * 8));
    } else {
      enemy.stealthAlpha = 1.0;
    }

    if (ai.guardTimer > 0) {
      ai.guardTimer = Math.max(0, ai.guardTimer - dt);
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
        if (arch === 'raider' && ai.backstepCd <= 0 && Math.random() < 0.08) {
          ai.backstepCd = 2.6;
          startEnemyMove(enemy, 'raider_backstep', { onEffect });
        } else if (!hero.combat.activeMove.heavy && Math.random() < prof.guardChance) {
          enemy.animState = 'guard';
          ai.guardTimer = arch === 'raider' ? 0.30 : 0.44;
        }
      }

      if (!c.activeMove && (enemy.stunTimer || 0) <= 0 && ai.guardTimer <= 0 && ai.attackCd <= 0 && allowAttack) {
        if (ai.mode === 'parry_drill') {
          const drillMap = {
            general: ['modao_sweep', 'modao_combo_1', 'modao_pommel_bash', 'modao_unblockable'],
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
            xiewujiu: ['xiewujiu_blood_eclipse', 'shen_gale_draw', 'modao_delay_feint', 'xiewujiu_xuanmo_cross'],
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
          const powderFlooded = Boolean(stage && stage.powderFlooded);
          if (enemy.phase3 && Math.random() < 0.34) {
            onEffect?.({
              type: 'spawn_hazard_strike',
              x: hero.x, y: hero.y,
              radius: 78, delay: 0.78, dmg: 20, postureDmg: 28, style: 'cleft',
            });
          }
          if (dist > 220 && dist <= 480) {
            if (enemy.phase3 && Math.random() < 0.44) {
              startEnemyMove(enemy, 'xiewujiu_xuanmo_cross', { onEffect });
            } else if (!powderFlooded && Math.random() < 0.42) {
              startEnemyMove(enemy, 'yantuo_bomb_barrage', { onEffect });
            } else {
              startEnemyMove(enemy, enemy.phase2 && Math.random() < 0.50 ? 'xiewujiu_blood_eclipse' : 'shen_wind_triad', { onEffect });
            }
          } else if (dist <= 220) {
            const r = Math.random();
            const pick = (enemy.phase3 && r < 0.34)
              ? 'xiewujiu_xuanmo_cross'
              : (enemy.phase2 && r < 0.58)
                ? 'xiewujiu_blood_eclipse'
                : (enemy.phase2 && r < 0.74)
                  ? 'yantuo_quake_ring'
                  : r < 0.88
                    ? 'modao_delay_feint'
                    : 'shen_riposte_flash';
            startEnemyMove(enemy, pick, { onEffect });
          }
        } else if (arch === 'shieldman') {
          if (dist > 135 && dist < 275 && enemy.shieldIntact) {
            startEnemyMove(enemy, 'shield_bash', { onEffect });
          } else if (dist <= 140) {
            startEnemyMove(enemy, (enemy.shieldIntact && Math.random() < 0.48) ? 'shield_bash' : 'shield_thrust', { onEffect });
          }
        } else if (arch === 'bomber') {
          const fireSuppressed = Boolean(enemy.fireMunitionsSuppressed || (stage && stage.powderFlooded && enemy.faction === 'citadel'));
          if (dist < 138 && ai.backstepCd <= 0) {
            ai.backstepCd = 2.6;
            startEnemyMove(enemy, 'bomber_retreat', { onEffect });
          } else if (fireSuppressed) {
            if (dist < 120) startEnemyMove(enemy, 'archer_close_sweep', { onEffect });
          } else if (dist >= 125 && dist <= 490) {
            startEnemyMove(enemy, 'bomber_lob', { onEffect });
          }
        } else if (arch === 'yantuo') {
          if (!enemy.phase2 && enemy.shieldIntact) {
            if (dist > 220 && dist <= 460 && Math.random() < 0.62) {
              startEnemyMove(enemy, 'yantuo_bomb_barrage', { onEffect });
            } else if (dist > 155 && dist <= 310) {
              startEnemyMove(enemy, 'yantuo_shield_charge', { onEffect });
            } else if (dist <= 165) {
              const r = Math.random();
              startEnemyMove(enemy, r < 0.48 ? 'yantuo_heavy_chop' : r < 0.80 ? 'yantuo_shield_charge' : 'yantuo_bomb_barrage', { onEffect });
            }
          } else {
            if (dist > 225 && dist <= 440) {
              startEnemyMove(enemy, Math.random() < 0.52 ? 'yantuo_bomb_barrage' : 'yantuo_inferno_whirl', { onEffect });
            } else if (dist <= 225) {
              const r = Math.random();
              startEnemyMove(enemy, r < 0.34 ? 'yantuo_quake_ring' : r < 0.62 ? 'yantuo_inferno_whirl' : r < 0.88 ? 'yantuo_flame_cleave' : 'yantuo_heavy_chop', { onEffect });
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
          if (galeSurge && dist >= 160 && dist <= 460) {
            startEnemyMove(enemy, Math.random() < 0.55 ? 'shen_wind_triad' : 'shen_gale_draw', { onEffect });
          } else if (dist > 180 && dist < 360) {
            startEnemyMove(enemy, Math.random() < 0.46 ? 'shen_wind_triad' : Math.random() < 0.65 ? 'shen_gale_draw' : 'shen_riposte_flash', { onEffect });
          } else if (dist <= 180) {
            const r = Math.random();
            const pick = (enemy.phase2 && r < 0.30)
              ? 'shen_wind_triad'
              : r < 0.42 ? 'shen_swift_1' : r < 0.66 ? 'shen_gale_draw' : r < 0.84 ? 'shen_riposte_flash' : 'shen_sky_cleave';
            startEnemyMove(enemy, pick, { onEffect });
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
              ? stage.props.find((pr) => pr.type === 'canal_brazier' && pr.lit && Math.hypot(pr.x - enemy.x, pr.y - enemy.y) < 380)
              : null;
            if (enemy.snuffCd <= 0 && litBrazier) {
              litBrazier.lit = false;
              enemy.snuffCd = enemy.phase2 ? 6.5 : 9.2;
              enemy.inShadowStealth = true;
              enemy.shadowTimer = enemy.phase2 ? 2.1 : 2.7;
              enemy.facing = Math.atan2(litBrazier.y - enemy.y, litBrazier.x - enemy.x);
              onEffect?.({ type: 'brazier_snuff', x: litBrazier.x, y: litBrazier.y - 24 });
              startEnemyMove(enemy, 'chiwei_snuff_dash', { onEffect });
            } else if (dist > 168 && dist < 330) {
              startEnemyMove(enemy, 'chiwei_ambush_lunge', { onEffect });
            } else if (dist <= 168) {
              const r = Math.random();
              const pick = (enemy.phase2 && r < 0.32)
                ? 'chiwei_phantom_cross'
                : r < 0.50 ? 'chiwei_twin_flurry' : r < 0.76 ? 'chiwei_ambush_lunge' : 'chiwei_crimson_arc';
              startEnemyMove(enemy, pick, { onEffect });
            }
          }
        } else if (arch === 'archer') {
          if (dist < 142 && ai.backstepCd <= 0) {
            ai.backstepCd = 2.6;
            startEnemyMove(enemy, 'archer_backstep', { onEffect });
          } else if (dist < 108) {
            startEnemyMove(enemy, 'archer_close_sweep', { onEffect });
          } else if (dist >= 135 && dist <= 560) {
            const fireSuppressed = Boolean(enemy.fireMunitionsSuppressed || (stage && stage.powderFlooded && enemy.faction === 'citadel'));
            const shot = (!fireSuppressed && Math.random() < 0.34) ? 'archer_fire_shot' : 'archer_aim_shot';
            startEnemyMove(enemy, shot, { onEffect });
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
          if (hero.combat.charging && dist < 290 && dist > 110) {
            startEnemyMove(enemy, 'modao_rush', { onEffect });
          } else if (dist > 220 && dist < 370 && Math.random() < 0.68) {
            startEnemyMove(enemy, 'modao_rush', { onEffect });
          } else if (dist <= 108 && Math.random() < 0.55) {
            startEnemyMove(enemy, 'modao_pommel_bash', { onEffect });
          } else if (dist <= 195) {
            const roll = Math.random();
            let pick;
            if (enemy.phase2 && roll < 0.30) pick = 'modao_triple_1';
            else if (roll < 0.48) pick = 'modao_delay_feint';
            else if (enemy.phase2 && roll < 0.64) pick = 'modao_whirl_cleave';
            else if (roll < 0.78) pick = 'modao_combo_1';
            else if (roll < 0.92) pick = 'modao_unblockable';
            else pick = 'modao_sweep';
            startEnemyMove(enemy, pick, { onEffect });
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
        // 2) 盾卫/负碑力士主动护卫后排远程（卡在主角与弓手/火雷手连线之间挡刀！）
        let escortTarget = null;
        if ((arch === 'shieldman' || arch === 'monolith') && (enemy.shieldIntact || enemy.steleIntact) && Array.isArray(allies)) {
          for (const al of allies) {
            if (!al || al === enemy || al.animState === 'dead') continue;
            if (al.archetype !== 'archer' && al.archetype !== 'bomber') continue;
            if (Math.hypot(al.x - enemy.x, al.y - enemy.y) < 380 && Math.hypot(hero.x - al.x, hero.y - al.y) < 420) {
              const ahx = hero.x - al.x, ahy = hero.y - al.y;
              const ahd = Math.hypot(ahx, ahy) || 1;
              escortTarget = { x: al.x + (ahx / ahd) * Math.min(110, ahd * 0.45), y: al.y + (ahy / ahd) * Math.min(92, ahd * 0.45) };
              break;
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
          if (ed > 22) {
            const spd = prof.maxSpeed * 0.92;
            targetVx = (ex / ed) * spd;
            targetVy = (ey / ed) * spd * 0.82;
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

  const pelvisX = gx + f * (ps.lean * 11 * sc) * eSideScale;
  const pelvisY = gy - 66 * sc + ps.crouch * sc - jumpOff;
  const lean = ps.lean * f * eSideScale;

  const waistX = pelvisX + Math.sin(lean * 0.85) * 16 * sc;
  const waistY = pelvisY - Math.cos(lean * 0.85) * 16 * sc;
  const chestX = pelvisX + Math.sin(lean) * 39 * sc;
  const chestY = pelvisY - Math.cos(lean) * 39 * sc;
  const neckX  = chestX + Math.sin(lean * 0.65) * 9.0 * sc;
  const neckY  = chestY - Math.cos(lean * 0.65) * 9.0 * sc;
  const headX  = neckX + f * (2.6 * sc) * (1 - eVertBlend);
  const headY  = neckY - 10.8 * sc + eBackBlend * 1.6 * sc;

  const shW = 13.5 * sc * prof.shoulderScale * lerp(1.0, 1.18, eVertBlend);
  const hipW = 7.4 * sc * prof.hipScale * lerp(1.0, 1.12, eVertBlend);
  const twistOff = ps.twist * 11.5 * sc * eSideScale;

  const hipNear = { x: pelvisX - f * hipW, y: pelvisY + 2.0 * sc * (1 - eVertBlend) };
  const hipFar  = { x: pelvisX + f * hipW, y: pelvisY - 1.5 * sc * (1 - eVertBlend) };
  const shNear  = { x: chestX - f * (shW - twistOff), y: chestY + 2.2 * sc * (1 - eVertBlend) };
  const shFar   = { x: chestX + f * (shW - twistOff), y: chestY - 2.0 * sc * (1 - eVertBlend) };

  const eVDir = eBackBlend >= eFrontBlend ? -1 : 1;
  const egNear = sampleGaitFoot(prof.gaitKeys, enemy.gaitPhase);
  const egFar  = sampleGaitFoot(prof.gaitKeys, enemy.gaitPhase + 0.5);
  const footNearX = lerp(gx + f * ps.strideNear * sc, gx - f * 7.2 * sc, eVertBlend);
  const footNearY = lerp(gy + 2.6 - ps.liftNear * sc - jumpOff, gy + (eVDir * egNear.x * 0.46 - egNear.lift * 0.72) * enemy.moveBlend * sc - jumpOff, eVertBlend);
  const footFarX  = lerp(gx + f * ps.strideFar * sc,  gx + f * 7.2 * sc, eVertBlend);
  const footFarY  = lerp(gy - 2.6 - ps.liftFar * sc - jumpOff,  gy + (eVDir * egFar.x  * 0.46 - egFar.lift  * 0.72) * enemy.moveBlend * sc - jumpOff, eVertBlend);

  const legNearRaw = solve2BoneIK(hipNear.x, hipNear.y, footNearX, footNearY, 33.5 * sc, 33.5 * sc, -f);
  const legFarRaw  = solve2BoneIK(hipFar.x,  hipFar.y,  footFarX,  footFarY,  33.5 * sc, 33.5 * sc, -f);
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
  const armNear = solve2BoneIK(shNear.x, shNear.y, handNearT.x, handNearT.y, 24.5 * sc, 24.5 * sc, f);

  let armFarTarget;
  if (ps.twoHanded && prof.gripMode !== 'one_handed' && prof.gripMode !== 'bow') {
    const spreadLen = clamp(ps.gripSpread, 12, 40) * sc;
    armFarTarget = projectRayE(armNear.ex, armNear.ey, bladeAng + Math.PI, spreadLen);
  } else {
    armFarTarget = { x: chestX + f * ps.handFarX * sc, y: chestY + ps.handFarY * sc };
  }
  const armFar = solve2BoneIK(shFar.x, shFar.y, armFarTarget.x, armFarTarget.y, 24.5 * sc, 24.5 * sc, f);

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

function drawEnemyLeg(ctx, hip, knee, foot, f, sc, { fillLeg, fillGreave, bootPitch = 0, armorType, silhouetteOnly }) {
  const isHeavy = armorType === 'heavy';
  const isCloth = armorType === 'cloth';
  drawCalligraphicRibbon(ctx, [hip, knee], {
    widthFn: (u) => ((isHeavy ? 18.0 : isCloth ? 14.0 : 15.8) + Math.sin(u * Math.PI) * (isHeavy ? 4.4 : 2.8) - u * 3.6) * sc,
    fillStyle: fillLeg, wobble: 0.28, dryStreaks: silhouetteOnly ? 0 : 1,
  });
  ctx.save();
  ctx.fillStyle = fillLeg;
  ctx.beginPath();
  ctx.arc(knee.x, knee.y, (isHeavy ? 6.2 : 5.0) * sc, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawCalligraphicRibbon(ctx, [knee, foot], {
    widthFn: (u) => ((isHeavy ? 12.6 : 10.2) - u * 4.0 + Math.sin(u * Math.PI) * 1.4) * sc,
    fillStyle: silhouetteOnly ? INK.CHAR : fillGreave, wobble: 0.16,
  });
  if (!silhouetteOnly && isHeavy) {
    ctx.save();
    ctx.strokeStyle = 'rgba(200, 155, 68, 0.48)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(knee.x + f * 2, knee.y, 6.2 * sc, -0.7, 0.9);
    ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(foot.x, foot.y);
  ctx.rotate(f * bootPitch);
  ctx.fillStyle = INK.CHAR;
  ctx.beginPath();
  ctx.moveTo(-f * 5.8 * sc, -3.5 * sc);
  ctx.lineTo(f * 4.5 * sc,  -4.0 * sc);
  ctx.quadraticCurveTo(f * 13.5 * sc, -1.4 * sc, f * 15.8 * sc, -1.5 * sc);
  ctx.quadraticCurveTo(f * 13.8 * sc,  3.2 * sc, f * 4.5 * sc,   3.2 * sc);
  ctx.lineTo(-f * 5.8 * sc,  2.8 * sc);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawEnemyArm(ctx, shoulder, elbow, hand, f, sc, { fillArm, armorType, silhouetteOnly }) {
  const isHeavy = armorType === 'heavy';
  const isCloth = armorType === 'cloth';
  drawCalligraphicRibbon(ctx, [shoulder, elbow], {
    widthFn: (u) => ((isHeavy ? 14.8 : isCloth ? 11.2 : 12.6) + Math.sin(u * Math.PI) * 3.0) * sc,
    fillStyle: fillArm, wobble: 0.24,
  });
  ctx.save();
  ctx.fillStyle = fillArm;
  ctx.beginPath();
  ctx.arc(elbow.x, elbow.y, (isHeavy ? 5.6 : 4.4) * sc, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawCalligraphicRibbon(ctx, [elbow, hand], {
    widthFn: (u) => ((isHeavy ? 11.2 : 8.8) - u * 3.0) * sc,
    fillStyle: INK.CHAR, wobble: 0.14,
  });

  if (isHeavy) {
    ctx.save();
    ctx.translate(shoulder.x, shoulder.y);
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#241e1a';
    ctx.beginPath();
    ctx.ellipse(0, -1 * sc, 13.5 * sc, 8.8 * sc, -f * 0.25, 0, Math.PI * 2);
    ctx.fill();
    if (!silhouetteOnly) {
      ctx.strokeStyle = 'rgba(200, 155, 68, 0.56)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, -1 * sc, 11 * sc, Math.PI * 0.95, Math.PI * 1.95);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.save();
  ctx.fillStyle = INK.CHAR;
  ctx.beginPath();
  ctx.ellipse(hand.x + f * 1.4, hand.y + 0.5, (isHeavy ? 5.0 : 4.2) * sc, (isHeavy ? 4.0 : 3.4) * sc, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCurvedSaber(ctx, w, f, { bladeLen = 66, hiltLen = 15, silhouetteOnly } = {}) {
  ctx.save();
  ctx.translate(w.gripPos.x, w.gripPos.y);
  ctx.rotate(w.angle);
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
  ctx.restore();

  if (enemy.weaponTassel) {
    drawCalligraphicRibbon(ctx, enemy.weaponTassel.nodes, {
      wStart: 6.2, wMid: 8.5, wEnd: 1.0,
      fillStyle: silhouetteOnly ? INK.CHAR : '#b0241b',
      wobble: 0.35, dryStreaks: silhouetteOnly ? 0 : 1,
    });
  }
}

function drawMoDao(ctx, w, f, { silhouetteOnly, unblockable = false, bladeLen = MODAO_BLADE_LEN, hiltLen = MODAO_HILT_LEN } = {}) {
  ctx.save();
  ctx.translate(w.gripPos.x, w.gripPos.y);
  ctx.rotate(w.angle);

  ctx.fillStyle = INK.CHAR;
  ctx.beginPath();
  ctx.roundRect(-hiltLen, -3.0, hiltLen + 4, 6.0, 2);
  ctx.fill();

  ctx.fillStyle = silhouetteOnly ? INK.CHAR : (unblockable ? '#e03e2d' : INK.GOLD);
  ctx.fillRect(2, -9.5, 4.5, 19.0);

  const curve = f * -3.0;
  ctx.fillStyle = silhouetteOnly ? INK.CHAR : (unblockable ? '#ffd6cc' : '#dcd3c2');
  ctx.beginPath();
  ctx.moveTo(6, -3.8);
  ctx.quadraticCurveTo(bladeLen * 0.58, -5.2 + curve, bladeLen, -1.5 + curve * 0.7);
  ctx.lineTo(bladeLen - 13, 3.8 + curve * 0.7);
  ctx.quadraticCurveTo(bladeLen * 0.52, 3.4 + curve, 6, 3.2);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = unblockable && !silhouetteOnly ? '#b8251a' : INK.CHAR;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(6, -3.8);
  ctx.quadraticCurveTo(bladeLen * 0.58, -5.2 + curve, bladeLen, -1.5 + curve * 0.7);
  ctx.stroke();

  if (!silhouetteOnly) {
    ctx.strokeStyle = unblockable ? '#ff5540' : 'rgba(200, 155, 68, 0.62)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(14, -0.8);
    ctx.quadraticCurveTo(bladeLen * 0.52, -1.4 + curve, bladeLen - 18, 0.2 + curve * 0.7);
    ctx.stroke();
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

  ctx.strokeStyle = INK.CHAR;
  ctx.lineWidth = 1.6 * sc;
  ctx.stroke();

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
  ctx.restore();
}

function drawTwinDaggers(ctx, j, f, sc, { silhouetteOnly, unblockable = false } = {}) {
  const drawSingle = (pos, ang) => {
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(ang);
    ctx.fillStyle = INK.CHAR;
    ctx.fillRect(-10 * sc, -2 * sc, 12 * sc, 4 * sc);
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : (unblockable ? '#ff7c5c' : '#e6edf2');
    ctx.beginPath();
    ctx.moveTo(2 * sc, -2.4 * sc);
    ctx.quadraticCurveTo(26 * sc, -4 * sc, 46 * sc, 0);
    ctx.quadraticCurveTo(24 * sc, 3.2 * sc, 2 * sc, 2.4 * sc);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK.CHAR;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  };
  drawSingle(j.weapon.gripPos, j.weapon.angle);
  drawSingle(j.handFar, j.weapon.angle + f * 0.42 + Math.PI * 0.85);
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

  if (enemy.phase2 && !silhouetteOnly) {
    const extGrad = ctx.createLinearGradient(44 * sc, 0, 108 * sc, 0);
    extGrad.addColorStop(0, 'rgba(30, 38, 48, 0.92)');
    extGrad.addColorStop(0.65, unblockable ? 'rgba(218, 62, 46, 0.85)' : 'rgba(196, 224, 240, 0.88)');
    extGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = extGrad;
    ctx.beginPath();
    ctx.moveTo(42 * sc, -3.8 * sc);
    ctx.quadraticCurveTo(78 * sc, -5.0 * sc, 108 * sc, 0);
    ctx.quadraticCurveTo(78 * sc, 5.0 * sc, 42 * sc, 3.8 * sc);
    ctx.closePath();
    ctx.fill();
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
    ctx.strokeStyle = enemy.shieldHp <= 1 ? 'rgba(255, 198, 86, 0.88)' : 'rgba(218, 178, 102, 0.42)';
    ctx.lineWidth = enemy.shieldHp <= 1 ? 2.2 : 1.3;
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.36); ctx.lineTo(0, h * 0.36);
    ctx.moveTo(-w * 0.45, 0); ctx.lineTo(w * 0.45, 0);
    ctx.stroke();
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

function drawEnemyHeadgear(ctx, j, enemy, silhouetteOnly) {
  const f = enemy.faceSign;
  const sc = enemy.scale;
  const arch = enemy.archetype;
  const backBlend = j.backBlend || 0;
  const vBlend = j.verticalBlend || 0;

  // 飘带/战缨
  drawCalligraphicRibbon(ctx, enemy.plume.nodes, {
    wStart: (arch === 'general' ? 7.5 : 4.8) * sc,
    wMid:   (arch === 'general' ? 9.2 : 5.4) * sc,
    wEnd: 0.9,
    fillStyle: silhouetteOnly ? INK.CHAR : (arch === 'general' ? '#9c231b' : arch === 'spearman' ? '#7a251d' : '#6e5236'),
    wobble: 0.35, dryStreaks: silhouetteOnly ? 0 : 1,
  });

  ctx.save();
  ctx.translate(j.head.x, j.head.y);
  ctx.rotate(f * (0.07 + enemy.leanAngle * 0.35 + (enemy.headNod || 0)) * (1 - vBlend * 0.85));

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
    ctx.fillStyle = INK.CHAR;
    ctx.beginPath(); ctx.ellipse(0, 1.5 * sc, 8.6 * sc, 9.2 * sc, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#dfe4e8';
    ctx.beginPath();
    ctx.ellipse(0, -6.5 * sc, 9.8 * sc, 5.8 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
    if (!silhouetteOnly) {
      ctx.fillStyle = '#383028';
      ctx.fillRect(-4.5 * sc, -14 * sc, 9 * sc, 6.5 * sc);
      ctx.strokeStyle = '#c8b48a';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-9 * sc, -11 * sc); ctx.lineTo(9 * sc, -11 * sc); ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (arch === 'chiwei') {
    ctx.fillStyle = INK.CHAR;
    ctx.beginPath(); ctx.ellipse(0, 1.5 * sc, 8.2 * sc, 8.8 * sc, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#2b1b18';
    ctx.strokeStyle = INK.CHAR;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, -4 * sc, 26 * sc, (backBlend > 0.45 ? 14 : 8.5) * sc, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (!silhouetteOnly) {
      ctx.fillStyle = 'rgba(186, 44, 34, 0.72)';
      ctx.beginPath();
      ctx.moveTo(-22 * sc, -2 * sc);
      ctx.quadraticCurveTo(0, 12 * sc, 22 * sc, -2 * sc);
      ctx.lineTo(18 * sc, 11 * sc);
      ctx.quadraticCurveTo(0, 18 * sc, -18 * sc, 11 * sc);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#c83428';
      ctx.beginPath(); ctx.arc(0, -10 * sc, 3.2 * sc, 0, Math.PI * 2); ctx.fill();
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
    ctx.strokeStyle = 'rgba(232, 224, 210, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-13 * sc, -2.5 * sc); ctx.quadraticCurveTo(-10 * sc, -15 * sc, -1, -24 * sc); ctx.stroke();
    ctx.fillStyle = INK.GOLD;
    ctx.beginPath(); ctx.arc(0, backBlend > 0.45 ? -14.5 * sc : -24.5 * sc, 3.2 * sc, 0, Math.PI * 2); ctx.fill();
    if (backBlend <= 0.45) {
      ctx.strokeStyle = enemy.phase2 ? 'rgba(255, 108, 64, 0.90)' : 'rgba(232, 184, 82, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(f * 3 * sc, -1 * sc); ctx.lineTo(f * 8 * sc, 3 * sc); ctx.stroke();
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
    const stainR = (16 + ease * 26) * sc;
    const stX = gx + f * 6 * sc;
    const stY = gy + 2;
    const sg = ctx.createRadialGradient(stX, stY, 3, stX, stY, stainR);
    sg.addColorStop(0, `rgba(68, 18, 14, ${(0.44 * ease).toFixed(3)})`);
    sg.addColorStop(0.55, `rgba(38, 16, 12, ${(0.24 * ease).toFixed(3)})`);
    sg.addColorStop(1, 'rgba(38, 16, 12, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.ellipse(stX, stY, stainR * 1.25, stainR * 0.48, f * 0.08, 0, Math.PI * 2);
    ctx.fill();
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

export function drawGeneralInk(ctx, bank, enemy, { showSkeleton = false, silhouetteOnly = false, renderMode = 'normal', timeId = 'dusk', shadowSense = false, scoutVision = false, actorScale = 0.62 } = {}) {
  const isInkDomain = renderMode === 'ink_domain';
  const bodySil = silhouetteOnly || isInkDomain;
  const j = enemy.joints;
  if (!j || !j.head) return;

  const elevLift = enemy.elevVisual || 0;
  if (enemy.animState === 'dead') {
    ctx.save();
    if (elevLift > 0.1) ctx.translate(0, -elevLift);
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
  if (elevLift > 0.1) ctx.translate(0, -elevLift);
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

  if (isInkDomain && !silhouetteOnly) {
    // Style E 领域：敌将纯黑剪影 + 素白外轮廓描边（保留朱红「危」杀招、死印与重刀红芒！）
    ctx.shadowColor = '#f5f1e6';
    ctx.shadowBlur = 4.5;
  }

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
  if (arch === 'general' || arch === 'xiewujiu') {
    drawInkSilhouetteSheet(ctx, enemy.capeTop.nodes, enemy.capeMid.nodes, {
      fillTop: arch === 'xiewujiu' ? '#1c1522' : '#471814', fillBot: '#191114',
      alpha: silhouetteOnly ? 1 : 0.92, rimLight: false, folds: [{ bias: 0.45, dark: true }], hemNotch: true, silhouetteOnly,
    });
  } else if (arch === 'raider') {
    drawInkSilhouetteSheet(ctx, enemy.capeTop.nodes, enemy.capeMid.nodes, {
      fillTop: '#4a3b2c', fillBot: '#2c2219',
      alpha: silhouetteOnly ? 1 : 0.88, rimLight: false, hemNotch: true, silhouetteOnly,
    });
  }

  // 3. 远侧腿
  drawEnemyLeg(ctx, j.hipFar, j.kneeFar, j.footFar, f, sc, {
    fillLeg: silhouetteOnly ? INK.CHAR : INK.LIGHT,
    fillGreave: INK.HEAVY,
    bootPitch: j.bootPitchFar || 0,
    armorType, silhouetteOnly,
  });

  // 4. 远侧臂（裴骁饮酒日常态手里托一只黑漆酒囊！）
  drawEnemyArm(ctx, j.shFar, j.elbowFar, j.handFar, f, sc, {
    fillArm: silhouetteOnly ? INK.CHAR : (isCloth ? '#4a3f34' : INK.HEAVY),
    armorType, silhouetteOnly,
  });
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

  // 5. 躯干 + 补全颈部与衣领衔接（彻底修复图2里头身分离的白缝！）
  const torsoW = isHeavy ? 1.0 : isCloth ? 0.78 : 0.90;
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

  // 扎实颈柱与围领衔接（连接 head -> neck -> chest）
  ctx.save();
  ctx.fillStyle = INK.CHAR;
  ctx.beginPath();
  ctx.moveTo(j.head.x - 5.2 * sc, j.head.y + 2 * sc);
  ctx.lineTo(j.head.x + 5.2 * sc, j.head.y + 2 * sc);
  ctx.lineTo(j.chest.x + 10.5 * sc * torsoW, j.chest.y + 4 * sc);
  ctx.lineTo(j.chest.x - 10.5 * sc * torsoW, j.chest.y + 4 * sc);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 6. 护胯甲裙（仅裴骁重甲）
  if (isHeavy) {
    for (const [chain, isFront] of [[enemy.tassetL.nodes, false], [enemy.tassetR.nodes, true]]) {
      const l = chain.map((p, idx) => ({ x: p.x - (5 + idx * 1.1) * sc, y: p.y }));
      const r = chain.map((p, idx) => ({ x: p.x + (5 + idx * 1.1) * sc, y: p.y }));
      drawInkSilhouetteSheet(ctx, l, r, {
        fillTop: isFront ? '#261f1a' : '#382e26', fillBot: INK.CHAR,
        alpha: silhouetteOnly ? 1 : 0.94, rimLight: isFront, hemNotch: false, silhouetteOnly,
      });
    }
  }

  // 7. 近侧腿
  drawEnemyLeg(ctx, j.hipNear, j.kneeNear, j.footNear, f, sc, {
    fillLeg: silhouetteOnly ? INK.CHAR : (isCloth ? '#2e251d' : INK.DARK),
    fillGreave: INK.CHAR,
    bootPitch: j.bootPitchNear || 0,
    armorType, silhouetteOnly,
  });

  // 8. 腰带
  if (!silhouetteOnly) {
    const beltColor = isHeavy ? INK.GOLD : arch === 'spearman' ? '#9c2a20' : '#73573b';
    drawCalligraphicRibbon(ctx, [
      { x: j.pelvis.x - f * 12 * sc * torsoW, y: j.pelvis.y - 2 },
      { x: j.pelvis.x,                        y: j.pelvis.y },
      { x: j.pelvis.x + f * 11 * sc * torsoW, y: j.pelvis.y - 3 },
    ], { wStart: 5.0, wMid: 6.0, wEnd: 4.8, fillStyle: beltColor, alpha: 0.88, wobble: 0.1 });
  }

  // 9. 战披风近侧幅（朝上背影时披风/箭囊压于最前，强化俯视纵深）
  if (arch === 'general' || arch === 'xiewujiu') {
    drawInkSilhouetteSheet(ctx, enemy.capeMid.nodes, enemy.capeBot.nodes, {
      fillTop: arch === 'xiewujiu' ? (enemy.phase3 ? '#6c1828' : '#2c1e34') : (enemy.phase2 ? '#781d16' : '#5e1a15'),
      fillBot: '#181014',
      alpha: silhouetteOnly ? 1 : 0.96, rimLight: true,
      folds: [{ bias: 0.34, dark: false }, { bias: 0.68, dark: true }], hemNotch: true, silhouetteOnly,
    });
  } else if (arch === 'raider' && (j.backBlend || 0) > 0.5) {
    drawInkSilhouetteSheet(ctx, enemy.capeTop.nodes, enemy.capeMid.nodes, {
      fillTop: '#4a3b2c', fillBot: '#2c2219',
      alpha: silhouetteOnly ? 1 : 0.94, rimLight: false, hemNotch: true, silhouetteOnly,
    });
  } else if (arch === 'archer' && (j.backBlend || 0) > 0.5) {
    drawBackQuiver(ctx, j, f, sc, silhouetteOnly);
  }

  // 10. 专属兵器渲染（胜后和平收兵/落座时平放脚边沙地，其余照常持于手中）
  const isUnblockNow = Boolean(mv && mv.unblockable && moveProg < mv.activeEnd);
  if (enemy.weaponGrounded && enemy.alertState === 'routine') {
    drawGroundedWeapon(ctx, enemy, silhouetteOnly);
  } else if (enemy.profile.weaponType === 'saber') {
    drawCurvedSaber(ctx, j.weapon, f, { bladeLen: enemy.bladeLen, hiltLen: enemy.hiltLen, silhouetteOnly });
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
      ctx.fillStyle = '#e89638';
      ctx.beginPath(); ctx.roundRect(lx - 6, ly - 8, 12, 15, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff5cc';
      ctx.beginPath(); ctx.arc(lx, ly - 1, 2.8, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  } else if (enemy.profile.weaponType === 'twin_daggers') {
    drawTwinDaggers(ctx, j, f, sc, { silhouetteOnly, unblockable: isUnblockNow });
  } else if (enemy.profile.weaponType === 'stele_shield') {
    drawSteleShieldWeapon(ctx, j.weapon, enemy, f, sc, { silhouetteOnly });
  } else if (enemy.profile.weaponType === 'broken_sword') {
    drawBrokenInkSword(ctx, j.weapon, enemy, f, sc, { silhouetteOnly, unblockable: isUnblockNow });
  } else if (enemy.profile.weaponType === 'tower_shield') {
    drawCurvedSaber(ctx, j.weapon, f, { bladeLen: enemy.bladeLen, hiltLen: enemy.hiltLen, silhouetteOnly });
    drawIronTowerShield(ctx, j.handFar, enemy, f, sc, { silhouetteOnly });
  } else if (enemy.profile.weaponType === 'bomb_satchel') {
    drawBombSatchelWeapon(ctx, j, f, sc, { silhouetteOnly });
  } else if (enemy.profile.weaponType === 'yantuo_bastion') {
    drawMoDao(ctx, j.weapon, f, { silhouetteOnly, unblockable: isUnblockNow || enemy.phase2, bladeLen: enemy.bladeLen, hiltLen: enemy.hiltLen });
    drawIronTowerShield(ctx, j.handFar, enemy, f, sc * 1.18, { silhouetteOnly });
  } else {
    drawMoDao(ctx, j.weapon, f, { silhouetteOnly, unblockable: isUnblockNow, bladeLen: enemy.bladeLen, hiltLen: enemy.hiltLen });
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

  // 11. 近侧臂
  drawEnemyArm(ctx, j.shNear, j.elbowNear, j.handNear, f, sc, {
    fillArm: silhouetteOnly ? INK.CHAR : (isCloth ? '#2e251d' : INK.DARK),
    armorType, silhouetteOnly,
  });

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
      const bt = performance.now() * 0.012;
      for (let k = -1; k <= 1; k++) {
        const fx = j.chest.x + k * 12 + Math.sin(bt + k * 2) * 4;
        const fy = j.chest.y + 8;
        drawCalligraphicRibbon(ctx, [
          { x: fx, y: fy + 16 },
          { x: fx + Math.sin(bt * 1.3 + k) * 6, y: fy - 6 },
          { x: fx + Math.cos(bt + k) * 4, y: fy - 26 - (k === 0 ? 10 : 0) },
        ], { wStart: 7, wMid: 5, wEnd: 0.5, fillStyle: k === 0 ? '#f08a24' : '#c83222', alpha: 0.85, wobble: 0.3 });
      }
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

  // 13. 架刀弧线 / 「危」 / 心口死印 / 起疑「？」 / 战前日常低语（领域内清除白阴影，令唯一朱红杀招极端锐利！）
  if (isInkDomain) {
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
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
      drawAmbientMurmur(ctx, j.head.x, topY, enemy.murmur);
    }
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
