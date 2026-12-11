import { drawInkReedWave, drawInkSplashStain } from '../render/brushEngine.js';
// 隐藏山洞 / 室内子空间（Pocket Sub-Zone）引擎（阶段 B 完整 5 处隐窟与破山神庙）
// 设计理念：旷野之息式“视觉好奇心驱动（无任务清单、无主线箭头）”，支持：
// - 地表立体建筑与视觉好奇心引子（崖缝炭烟、破山神庙飞檐风铃、枯井红布、冰瀑暖光、焦木地窖铁环、惊飞墨鸦）
// - 独立局部坐标系、洞窟照明遮罩、洞窟混响声场、可劈开暗道岩壁/木闸
// - 3 条跨区域双向隐秘近道 + 1 座随剧情与时辰变幻行客的破山神庙 + 5 缕「古剑魄」成长闭环

const CAVE_PALETTES = {
  sand_cave: {
    bgOuter: '#14100d',
    bgInner: '#241c16',
    floorA: '#3b2f24',
    floorB: '#2d231a',
    wallTop: '#1a1410',
    wallEdge: '#5b4736',
    rockShade: '#261e17',
    accent: '#d99a4a',
  },
  ice_cave: {
    bgOuter: '#0e141a',
    bgInner: '#1a2733',
    floorA: '#2c3d4b',
    floorB: '#202e3a',
    wallTop: '#121b23',
    wallEdge: '#688ea8',
    rockShade: '#1d2b36',
    accent: '#9bd8f2',
  },
  crypt: {
    bgOuter: '#110f10',
    bgInner: '#1d191b',
    floorA: '#2d2829',
    floorB: '#221e1f',
    wallTop: '#131012',
    wallEdge: '#584c4a',
    rockShade: '#1d181a',
    accent: '#c84b3c',
  },
  granary: {
    bgOuter: '#14110c',
    bgInner: '#241d14',
    floorA: '#3d3123',
    floorB: '#2e2418',
    wallTop: '#19140e',
    wallEdge: '#6a543c',
    rockShade: '#272017',
    accent: '#e2b65d',
  },
  temple: {
    bgOuter: '#15120f',
    bgInner: '#28211a',
    floorA: '#463b2f',
    floorB: '#352c22',
    wallTop: '#1c1712',
    wallEdge: '#78644f',
    rockShade: '#2c241c',
    accent: '#e6b868',
  },
};

export const CAVE_DEFS = {
  // === 1. 西崖避风炭窟（-1,0 西风沙口北崖 <-> 0,-1 北荒残碑林西崖后） ===
  cave_west_charcoal: {
    id: 'cave_west_charcoal',
    name: '西崖避风炭窟',
    subTitle: '流民炭画 · 穿山暗道',
    palette: 'sand_cave',
    space: 'cave',
    darkness: 0.62,
    bounds: { x1: 110, y1: 130, x2: 910, y2: 490 },
    obstacles: [
      { id: 'obs_west_pillar_n', x1: 685, y1: 120, x2: 745, y2: 196, kind: 'rock' },
      { id: 'obs_west_pillar_s', x1: 685, y1: 325, x2: 755, y2: 495, kind: 'rock' },
      { id: 'obs_west_rubble', x1: 105, y1: 395, x2: 245, y2: 495, kind: 'rock' },
    ],
    portals: [
      {
        id: 'west_entry',
        x: 165,
        y: 305,
        r: 68,
        label: '钻出西崖裂隙（回西风沙口）',
        surfaceRegion: 'west_pass',
        surfaceX: 4150,
        surfaceY: 9365,
        surfaceFacing: Math.PI * 0.5,
        spawnX: 222,
        spawnY: 305,
        spawnFacing: 0,
      },
      {
        id: 'north_shortcut',
        x: 862,
        y: 258,
        r: 68,
        label: '穿出北崖暗口（直抵北荒残碑林）',
        surfaceRegion: 'north_snow',
        surfaceX: 8200,
        surfaceY: 6000,
        surfaceFacing: 0,
        spawnX: 805,
        spawnY: 258,
        spawnFacing: Math.PI,
        requiresFact: 'cave_wall_west_north_broken',
      },
    ],
    surfaceEntrances: [
      {
        id: 'surf_west_charcoal_in',
        caveId: 'cave_west_charcoal',
        portalId: 'west_entry',
        regionId: '-1,0',
        x: -480,
        y: 146,
        r: 64,
        label: '钻入崖缝炭窟',
        cueType: 'smoke_fissure',
        cueColor: '#e8d7b8',
      },
      {
        id: 'surf_west_charcoal_north',
        caveId: 'cave_west_charcoal',
        portalId: 'north_shortcut',
        regionId: '0,-1',
        x: 118,
        y: -340,
        r: 64,
        label: '钻入西崖暗道（通西风沙口）',
        cueType: 'glow_crack',
        cueColor: '#f2c478',
        requiresFact: 'cave_wall_west_north_broken',
      },
    ],
    lights: [
      { x: 165, y: 295, r: 155, color: 'rgba(232, 206, 158, 0.34)', flicker: 0.04 },
      { x: 430, y: 255, r: 225, color: 'rgba(255, 168, 76, 0.42)', flicker: 0.14 },
      { x: 858, y: 258, r: 145, color: 'rgba(205, 224, 240, 0.28)', flicker: 0.03, requiresFact: 'cave_wall_west_north_broken' },
    ],
    breakables: [
      {
        id: 'wall_west_to_north',
        factKey: 'cave_wall_west_north_broken',
        x1: 690,
        y1: 196,
        x2: 748,
        y2: 325,
        maxHp: 36,
        toastText: '裂岩崩开！山腹暗道已直通「北荒残碑林」',
      },
    ],
    props: [
      { id: 'diorama_brazier_w', type: 'brazier', x: 430, y: 266 },
      { id: 'diorama_mat_w1', type: 'sleeping_mat', x: 356, y: 318 },
      { id: 'diorama_mat_w2', type: 'sleeping_mat', x: 496, y: 324 },
      {
        id: 'mural_west_charcoal',
        type: 'mural',
        x: 432,
        y: 152,
        r: 78,
        label: '细观炭画岩壁',
        factKey: 'read_cave_west_mural',
        toastText: '已记炭壁遗痕（记入舆图流言）',
        title: '避风炭窟 · 流民炭画',
        lines: [
          '粗糙石壁上以焦木炭画着十二辆粮车与半轮血月，车袋剖开处落满赤沙。',
          '壁角歪斜刻着几行小字：“景元九年冬，裴百户私开官仓放米，救我父子三口。”',
          '“后来官军换了红沙袋，替我们殿后的那群玄墨死士，尸骨多半填进了南边枯河的干井……”',
          '（你凝视着炭画下那道熟悉的横刀纹——暗道东北角的碎岩缝间，似乎透着北荒的风声。）',
        ],
      },
      {
        id: 'soul_west_charcoal',
        type: 'sword_soul',
        x: 575,
        y: 412,
        r: 62,
        factKey: 'soul_west_charcoal',
        label: '凝收残刃剑魄',
        title: '古剑魄 · 避风断刃',
        lines: [
          '石隙间插着半截磨得发亮的逃民护身短刀，刀柄仍缠着褪色红布。',
          '指尖触及冰凉刀脊的一瞬，一缕沉韧剑魄汇入丹田——歇脚营火时可借剑魄淬炼筋骨。',
        ],
      },
    ],
  },

  // === 2. 荒野破山神庙 · 踏影试锋殿（初始台地首座试炼神庙：含守殿刀卒 + 石柱掩体实战 + 解锁 Space 轻功见影！） ===
  cave_ruined_shrine: {
    id: 'cave_ruined_shrine',
    name: '破山古庙 · 踏影试锋殿',
    subTitle: '残檐听风 · 初始试炼',
    palette: 'temple',
    space: 'cave',
    darkness: 0.36,
    bounds: { x1: 140, y1: 135, x2: 840, y2: 505 },
    obstacles: [
      { id: 'obs_shrine_col_l', x1: 350, y1: 270, x2: 392, y2: 312, kind: 'pillar' },
      { id: 'obs_shrine_col_r', x1: 588, y1: 270, x2: 630, y2: 312, kind: 'pillar' },
    ],
    guardians: [
      {
        id: 'shrine_trial_guard',
        factKey: 'trial_shrine_guard_defeated',
        archetype: 'raider',
        name: '古庙试锋刀客 · 断影',
        x: 490,
        y: 232,
        hp: 74,
        maxPosture: 68,
      },
    ],
    portals: [
      {
        id: 'shrine_door',
        x: 490,
        y: 468,
        r: 72,
        label: '推门步出破山古庙',
        surfaceRegion: '0,0',
        surfaceX: 10620,
        surfaceY: 10350,
        surfaceFacing: Math.PI * 0.5,
        spawnX: 490,
        spawnY: 416,
        spawnFacing: -Math.PI * 0.5,
      },
    ],
    surfaceEntrances: [
      {
        id: 'surf_ruined_shrine',
        caveId: 'cave_ruined_shrine',
        portalId: 'shrine_door',
        regionId: '0,0',
        x: 10620,
        y: 10280,
        r: 82,
        label: '步入破山古庙（踏影试炼）',
        cueType: 'temple_door',
        cueColor: '#f2c878',
      },
    ],
    lights: [
      { x: 490, y: 465, r: 195, color: 'rgba(244, 218, 168, 0.36)', flicker: 0.03 },
      { x: 490, y: 185, r: 220, color: 'rgba(255, 206, 118, 0.40)', flicker: 0.08 },
      { x: 265, y: 382, r: 205, color: 'rgba(255, 158, 72, 0.38)', flicker: 0.14 },
    ],
    breakables: [],
    props: [
      { id: 'diorama_shrine_statue', type: 'shrine_statue', x: 736, y: 204 },
      { id: 'diorama_shrine_brazier', type: 'brazier', x: 380, y: 188 },
      { id: 'diorama_shrine_brazier2', type: 'brazier', x: 600, y: 188 },
      { id: 'diorama_shrine_mat', type: 'sleeping_mat', x: 245, y: 418 },
      {
        id: 'campfire_shrine',
        type: 'campfire',
        x: 265,
        y: 382,
        r: 72,
        label: '庙中避风篝火（整备 / 锻刀 / 凝魄）',
        restPointId: 'campfire',
      },
      {
        id: 'npc_shrine_guest',
        type: 'shrine_guest',
        x: 332,
        y: 412,
        r: 72,
        label: '与避风行客攀谈',
      },
      {
        id: 'temple_watchlog',
        type: 'mural',
        x: 696,
        y: 342,
        r: 72,
        factKey: 'read_temple_watchlog',
        label: '翻阅案头「断驿值夜簿」',
        title: '断驿值夜簿 · 密页',
        lines: [
          '「十月十七夜，镇抚司急令封驿。裴百户亲笔批注：捉钱悬赏乃上峰谢大人硬压所发，此人曾于北疆救过弟兄性命，若交锋切记留一线余地。」',
          '（已获孤台内情：结合西口悬赏榜，击败裴骁后可按 E 折印留命，化敌为盟！）',
        ],
      },
      {
        id: 'trial_dash_stele',
        type: 'trial_stele',
        x: 490,
        y: 162,
        r: 78,
        abilityKey: 'ability_dash',
        requiresDefeatedFact: 'trial_shrine_guard_defeated',
        blockedToast: '殿中试锋刀客尚在，先借石柱周旋破其架势！',
        label: '参悟「踏影试锋碑」（领悟踏影垫步）',
        title: '古庙试炼 · 踏影试锋碑',
        lines: [
          '青石古碑深镌一道蹬地疾转之势，与你方才闪转石柱间的步法隐隐相合。',
          '【绝学初悟 · 踏影垫步】：现已解锁 Space 键「踏影垫步」疾步侧闪！擦身躲过敌锋瞬间可触发时空骤缓与反击窗。',
          '（碑座暗格震开，获 1 块「玄铁碎锋」与 1 缕古剑魄，可回篝火重锻横刀、凝炼气血！）',
        ],
        soulFactKey: 'soul_ruined_shrine',
      },
    ],
  },

  // === 6. 枯河暗渠（Phase 3 室内 Style B：西闸 18840,15160 <-> 东谷 25450,14850）===
  cave_canal_crypt: {
    id: 'cave_canal_crypt',
    name: '枯河暗渠 · 水闸密道',
    subTitle: '埋骨井窟 · 检修闸与分洪总闸',
    palette: 'crypt',
    space: 'canal',
    darkness: 0.64,
    waterChannel: { y1: 248, y2: 388 },
    bounds: { x1: 95, y1: 120, x2: 1120, y2: 520 },
    obstacles: [
      { id: 'obs_cc_p1', x1: 380, y1: 165, x2: 432, y2: 235, kind: 'pillar' },
      { id: 'obs_cc_p2', x1: 380, y1: 365, x2: 432, y2: 435, kind: 'pillar' },
      { id: 'obs_cc_wall_mid', x1: 690, y1: 255, x2: 745, y2: 375, kind: 'rock' },
    ],
    guardians: [
      {
        id: 'chiwei_canal_boss',
        factKey: 'boss_chiwei_defeated',
        archetype: 'chiwei',
        isBoss: true,
        name: '暗渠影主 · 赤苇娘子',
        x: 610,
        y: 235,
        hp: 480,
        maxPosture: 145,
      },
    ],
    portals: [
      {
        id: 'canal_west_entry',
        x: 155,
        y: 315,
        r: 72,
        label: '推开西铁栅 · 返回「干涸古河床」',
        surfaceRegion: '0,1',
        surfaceX: 18840,
        surfaceY: 15160,
        surfaceFacing: Math.PI,
        spawnX: 218,
        spawnY: 315,
        spawnFacing: 0,
      },
      {
        id: 'canal_east_exit',
        x: 1055,
        y: 315,
        r: 72,
        label: '穿过东检修闸 · 步出「东南水门外谷」',
        surfaceRegion: '3,1',
        surfaceX: 25450,
        surfaceY: 14850,
        surfaceFacing: 0,
        spawnX: 985,
        spawnY: 315,
        spawnFacing: Math.PI,
        requiresFact: 'opened_canal_maintenance_gate',
      },
    ],
    surfaceEntrances: [],
    lights: [
      { x: 165, y: 315, r: 175, color: 'rgba(176, 212, 220, 0.28)', flicker: 0.04 },
      { x: 975, y: 315, r: 185, color: 'rgba(148, 206, 218, 0.28)', flicker: 0.05 },
    ],
    breakables: [],
    props: [
      // 4 座可交互「暗渠铁灯盆」：赤苇战中会割焰灭灯遁影，玩家可挥刀打火或按 E 重燃照破其隐身！
      { id: 'cc_brazier_nw', type: 'canal_brazier', x: 315, y: 198, r: 74, lit: true, lightR: 228, label: '重燃「西北铁灯盆」' },
      { id: 'cc_brazier_sw', type: 'canal_brazier', x: 315, y: 432, r: 74, lit: true, lightR: 228, label: '重燃「西南铁灯盆」' },
      { id: 'cc_brazier_ne', type: 'canal_brazier', x: 635, y: 192, r: 74, lit: true, lightR: 228, label: '重燃「东北铁灯盆」' },
      { id: 'cc_brazier_se', type: 'canal_brazier', x: 635, y: 434, r: 74, lit: true, lightR: 228, label: '重燃「东南铁灯盆」' },
      {
        id: 'cc_xuanmo_well',
        type: 'mural',
        x: 310,
        y: 455,
        r: 72,
        factKey: 'found_xuanmo_tag',
        extraFactKeys: ['read_cave_well_names'],
        label: '探查埋骨枯井「玄墨丙七」腰牌',
        title: '埋骨井窟 · 玄墨丙七死士牌',
        lines: [
          '暗渠南侧枯井底散落着半块玄铁腰牌，阴刻「玄墨丙七」四字——与你颈后旧疤的形制如出一辙。',
          '（此为身世密证，不影响官粮案铁证计数，但将改写终局直面谢无咎时的对白。）',
        ],
      },
      {
        id: 'cc_canal_ledger',
        type: 'mural',
        x: 520,
        y: 465,
        r: 72,
        factKey: 'proof_south_canal',
        extraFactKeys: ['read_canal_ledger'],
        label: '查验水闸暗格「押运底册」',
        title: '南河暗渠 · 官粮押运底册（铁证）',
        lines: [
          '油纸封裹的押运底册详细记着三千石官粮改道入总坛私库的日期与经手印押。',
          '【官案铁证 +1】：现已掌握南河暗渠账证，可作终局「昭雪天下」凭据。',
        ],
      },
      {
        id: 'cc_maintenance_wheel',
        type: 'mural',
        x: 925,
        y: 230,
        r: 76,
        factKey: 'opened_canal_maintenance_gate',
        extraFactKeys: ['canal_maintenance_gate_open'],
        label: '扳动「东侧检修闸轮」（开启通往东南水门外谷通道）',
        title: '东侧检修闸已启',
        lines: [
          '生锈铁链轰然抬起，通往东南水门外谷的检修暗道现已双向贯通。',
          '（提示：开启检修闸仅开通道路，不会淹毁总坛火药库；若要分洪奇袭，须与赤苇娘子结盟后操作南侧分洪总闸。）',
        ],
      },
      {
        id: 'cc_flood_sluice',
        type: 'mural',
        x: 925,
        y: 415,
        r: 76,
        factKey: 'flooded_citadel_armory',
        extraFactKeys: ['canal_flood_executed', 'drained_canal_gate'],
        requiresFact: 'chiwei_spared',
        blockedToast: '分洪总闸需暗渠影主赤苇娘子结盟指引水势方能启轮！',
        label: '转动「分洪总闸」（倒灌凉州总坛火药库）',
        title: '暗渠分洪 · 火药库倾覆',
        lines: [
          '在赤苇娘子指引下，你合闸引暗流直灌凉州总坛地下火药库！',
          '【战场奇策生效】：总坛内火雷与火箭已彻底受潮哑火，东关与总坛水位亦随之改观。',
        ],
      },
    ],
  },

  // === 7. 焚粮地下官仓（Phase 4 室内：东关 20900,9200 往返，含官仓朱印原账、古剑魄与三才刀装 clasp_iaido）===
  cave_burnt_granary: {
    id: 'cave_burnt_granary',
    name: '焚粮地下官仓',
    subTitle: '朱印真米库 · 京师私账',
    palette: 'granary',
    space: 'cave',
    darkness: 0.62,
    bounds: { x1: 95, y1: 120, x2: 1060, y2: 515 },
    obstacles: [
      { id: 'obs_bg_p1', x1: 350, y1: 175, x2: 405, y2: 245, kind: 'pillar' },
      { id: 'obs_bg_p2', x1: 350, y1: 365, x2: 405, y2: 435, kind: 'pillar' },
      { id: 'obs_bg_wall_n', x1: 710, y1: 120, x2: 765, y2: 215, kind: 'rock' },
      { id: 'obs_bg_wall_s', x1: 710, y1: 345, x2: 765, y2: 515, kind: 'rock' },
    ],
    guardians: [
      {
        id: 'granary_vault_warden',
        factKey: 'granary_warden_defeated',
        archetype: 'shieldman',
        isBoss: false,
        name: '私仓重甲监库',
        x: 560,
        y: 315,
        hp: 150,
        maxPosture: 110,
      },
    ],
    portals: [
      {
        id: 'granary_entry',
        x: 155,
        y: 315,
        r: 72,
        label: '攀梯返回「焚粮荒营」',
        surfaceRegion: '2,0',
        surfaceX: 20900,
        surfaceY: 9245,
        surfaceFacing: Math.PI * 0.5,
        spawnX: 225,
        spawnY: 315,
        spawnFacing: 0,
      },
      {
        id: 'iron_gate_cellar_exit',
        x: 995,
        y: 280,
        r: 72,
        label: '掀开暗窖铁盖 · 直抵「铁闸关西坡」',
        surfaceRegion: '3,0',
        surfaceX: 22560,
        surfaceY: 9580,
        surfaceFacing: 0,
        spawnX: 930,
        spawnY: 280,
        spawnFacing: Math.PI,
        requiresFact: 'cave_wall_granary_iron_broken',
      },
    ],
    surfaceEntrances: [],
    lights: [
      { x: 185, y: 315, r: 195, color: 'rgba(242, 186, 112, 0.36)', flicker: 0.06 },
      { x: 560, y: 315, r: 235, color: 'rgba(255, 198, 92, 0.42)', flicker: 0.10 },
      { x: 920, y: 315, r: 220, color: 'rgba(248, 212, 134, 0.42)', flicker: 0.08 },
    ],
    breakables: [
      {
        id: 'wall_granary_to_iron',
        factKey: 'cave_wall_granary_iron_broken',
        x1: 712,
        y1: 215,
        x2: 764,
        y2: 345,
        maxHp: 42,
        toastText: '木闸斩裂！地下运粮暗道已直通「铁闸关西坡」',
      },
    ],
    props: [
      { id: 'diorama_granary_brazier', type: 'brazier', x: 495, y: 264 },
      { id: 'diorama_rice_1', type: 'rice_sack', x: 440, y: 185 },
      { id: 'diorama_rice_2', type: 'rice_sack', x: 495, y: 190 },
      { id: 'diorama_rice_3', type: 'rice_sack', x: 560, y: 188 },
      { id: 'diorama_rice_4', type: 'rice_sack', x: 615, y: 196 },
      { id: 'diorama_rice_5', type: 'rice_sack', x: 540, y: 405 },
      {
        id: 'bg_true_ledger',
        type: 'mural',
        x: 845,
        y: 235,
        r: 78,
        factKey: 'found_real_granary_vault',
        extraFactKeys: ['east_granary_ledger'],
        requiresFact: 'granary_warden_defeated',
        blockedToast: '先击败守库重甲监库，方可查封私仓原账！',
        toastText: '已获官案铁证「东仓朱印粮账」（可作终局昭雪天下凭据！）',
        label: '开启铁匣 · 查封「东仓朱印粮账」（官案铁证）',
        title: '焚粮地下官仓 · 东仓朱印粮账（铁证）',
        lines: [
          '地窖深处堆满贴着京师私印的陈年好米——地面焚烧的不过是充数的赤沙假袋！',
          '铁匣原账逐笔载明谢无咎签发调粮文书、将三十万石赈粮倒卖入私库的铁证。',
          '【官案铁证 +1】：已掌握「东仓朱印粮账」，可于总坛终局当众揭案，亦可用于质问铁闸关严拓！',
        ],
      },
      {
        id: 'bg_clasp_iaido',
        type: 'mural',
        x: 845,
        y: 415,
        r: 72,
        factKey: 'unlock_clasp_iaido',
        toastText: '已得三才刀装「绝尘鞘扣」（营火可易铭装配）',
        label: '拾取供案「绝尘鞘扣」（三才刀装）',
        title: '私仓暗格 · 绝尘鞘扣',
        lines: [
          '沉沙谷押粮旧部遗落于私仓的银纹鞘扣，可令居合一闪蓄势更疾、余劲更烈。',
          '（已解锁三才刀装「绝尘鞘扣」，于任意营火整备即可装配。）',
        ],
      },
      {
        id: 'bg_sword_soul',
        type: 'sword_soul',
        x: 935,
        y: 385,
        r: 72,
        factKey: 'soul_burnt_granary',
        label: '凝取地窖残锋「古剑魄」',
        title: '地下官仓 · 沉沙古剑魄',
        lines: [
          '一缕未散的断浪剑意凝于私仓铁梁之上，触之微暖，可于营火淬炼筋骨、提升气血上限。',
        ],
      },
    ],
  },

  // === 3. 枯河埋骨井窟（0,1 干涸古河床红布枯井 <-> 1,0 东关古烽道南崖根） ===
  cave_dry_well_crypt: {
    id: 'cave_dry_well_crypt',
    name: '枯河埋骨井窟',
    subTitle: '玄墨旧塚 · 断浪真名',
    palette: 'crypt',
    space: 'cave',
    darkness: 0.72,
    bounds: { x1: 100, y1: 120, x2: 920, y2: 495 },
    obstacles: [
      { id: 'obs_well_wall_n', x1: 695, y1: 120, x2: 755, y2: 205, kind: 'rock' },
      { id: 'obs_well_wall_s', x1: 695, y1: 335, x2: 755, y2: 495, kind: 'rock' },
      { id: 'obs_well_crypt_mid', x1: 350, y1: 345, x2: 430, y2: 405, kind: 'rock' },
    ],
    portals: [
      {
        id: 'well_shaft',
        x: 168,
        y: 295,
        r: 68,
        label: '攀绳出井（回干涸古河床）',
        surfaceRegion: 'south_river',
        surfaceX: 15850,
        surfaceY: 15400,
        surfaceFacing: -Math.PI * 0.5,
        spawnX: 228,
        spawnY: 295,
        spawnFacing: 0,
      },
      {
        id: 'east_tunnel_exit',
        x: 865,
        y: 268,
        r: 68,
        label: '穿出暗道砖缝（直抵东关古烽道）',
        surfaceRegion: 'east_road',
        surfaceX: 17600,
        surfaceY: 10895,
        surfaceFacing: -Math.PI * 0.5,
        spawnX: 805,
        spawnY: 268,
        spawnFacing: Math.PI,
        requiresFact: 'cave_wall_well_east_broken',
      },
    ],
    surfaceEntrances: [
      {
        id: 'surf_dry_well_in',
        caveId: 'cave_dry_well_crypt',
        portalId: 'well_shaft',
        regionId: '0,1',
        x: 760,
        y: 1595,
        r: 66,
        label: '攀绳下探红布枯井',
        cueType: 'red_well',
        cueColor: '#d93a2b',
      },
      {
        id: 'surf_dry_well_east',
        caveId: 'cave_dry_well_crypt',
        portalId: 'east_tunnel_exit',
        regionId: '1,0',
        x: 2740,
        y: 885,
        r: 64,
        label: '钻入南崖枯井暗道（通古河床）',
        cueType: 'glow_crack',
        cueColor: '#d96a52',
        requiresFact: 'cave_wall_well_east_broken',
      },
    ],
    lights: [
      { x: 168, y: 295, r: 150, color: 'rgba(218, 206, 182, 0.30)', flicker: 0.03 },
      { x: 475, y: 215, r: 210, color: 'rgba(224, 118, 72, 0.36)', flicker: 0.14 },
      { x: 862, y: 268, r: 145, color: 'rgba(232, 194, 132, 0.28)', flicker: 0.04, requiresFact: 'cave_wall_well_east_broken' },
    ],
    breakables: [
      {
        id: 'wall_well_to_east',
        factKey: 'cave_wall_well_east_broken',
        x1: 700,
        y1: 205,
        x2: 754,
        y2: 335,
        maxHp: 42,
        toastText: '腐砖崩塌！枯井暗渠已直通「东关古烽道」南麓',
      },
    ],
    props: [
      { id: 'diorama_well_brazier', type: 'brazier', x: 475, y: 226 },
      { id: 'diorama_well_bones_1', type: 'bones', x: 345, y: 248 },
      { id: 'diorama_well_bones_2', type: 'bones', x: 585, y: 318 },
      { id: 'diorama_well_tablets', type: 'name_tablets', x: 475, y: 155 },
      {
        id: 'mural_dry_well_names',
        type: 'mural',
        x: 475,
        y: 164,
        r: 82,
        label: '拭尘阅玄墨死士木牌',
        factKey: 'read_cave_well_names',
        toastText: '已忆沉沙真名「玄墨丙七」（记入舆图流言）',
        title: '枯河井窟 · 玄墨死士遗牌',
        lines: [
          '潮湿石龛里整整齐齐排着十七块漆黑木牌，皆被刀尖划去了官衔，只留生卒年份：景元九年冬。',
          '最末一块断牌旁挂着一枚残缺红穗，刻字犹深——「玄墨丙七 · 断浪孤卒」。牌背另有一行血书：',
          '“丙七尚幼，吾等推其坠入北崖雪溪以留活口。若有一日醒来，莫忘谁换了三十万石红沙。”',
          '（掌心旧疤隐隐发烫——你终于找回自己失落的来处。东侧砖壁潮软中空，似通向东关山脚。）',
        ],
      },
      {
        id: 'soul_dry_well',
        type: 'sword_soul',
        x: 588,
        y: 416,
        r: 62,
        factKey: 'soul_dry_well',
        label: '凝收同袍古剑魄',
        title: '古剑魄 · 丙七遗锋',
        lines: [
          '枯骨环抱之中立着半截玄墨制式长横刀，刃口崩缺七处，却仍锋利如新。',
          '你躬身收拢这缕不散战意，古剑魄归入丹田，寒气化作暖流。',
        ],
      },
    ],
  },

  // === 4. 霜崖养伤冰窟（0,-2 霜骨绝壁冰瀑后 · 沈孤鸿百日疗伤旧居） ===
  cave_frost_healing: {
    id: 'cave_frost_healing',
    name: '霜崖养伤冰窟',
    subTitle: '百日药烟 · 故人旧笠',
    palette: 'ice_cave',
    space: 'cave',
    darkness: 0.50,
    bounds: { x1: 140, y1: 130, x2: 840, y2: 485 },
    obstacles: [
      { id: 'obs_ice_spire_l', x1: 230, y1: 140, x2: 300, y2: 215, kind: 'rock' },
      { id: 'obs_ice_spire_r', x1: 685, y1: 345, x2: 785, y2: 455, kind: 'rock' },
    ],
    portals: [
      {
        id: 'ice_waterfall_exit',
        x: 490,
        y: 446,
        r: 72,
        label: '穿出冰瀑帘幕（回霜骨绝壁）',
        surfaceRegion: 'north_snow',
        surfaceX: 16800,
        surfaceY: 3000,
        surfaceFacing: Math.PI * 0.5,
        spawnX: 490,
        spawnY: 392,
        spawnFacing: -Math.PI * 0.5,
      },
    ],
    surfaceEntrances: [
      {
        id: 'surf_frost_healing_in',
        caveId: 'cave_frost_healing',
        portalId: 'ice_waterfall_exit',
        regionId: '0,-2',
        x: 680,
        y: -1610,
        r: 68,
        label: '穿入冰瀑后暖光冰窟',
        cueType: 'ice_waterfall',
        cueColor: '#ffd282',
      },
    ],
    lights: [
      { x: 490, y: 446, r: 165, color: 'rgba(176, 224, 248, 0.36)', flicker: 0.03 },
      { x: 485, y: 265, r: 240, color: 'rgba(255, 174, 88, 0.44)', flicker: 0.14 },
      { x: 660, y: 205, r: 150, color: 'rgba(165, 224, 255, 0.28)', flicker: 0.05 },
    ],
    breakables: [],
    props: [
      { id: 'diorama_herb_pot', type: 'herb_pot', x: 485, y: 274 },
      { id: 'diorama_bamboo_hat', type: 'bamboo_hat', x: 392, y: 312 },
      { id: 'diorama_ice_mat', type: 'sleeping_mat', x: 382, y: 282 },
      {
        id: 'mural_frost_healing',
        type: 'mural',
        x: 495,
        y: 158,
        r: 84,
        label: '抚观冰壁百日练刀痕',
        factKey: 'read_cave_frost_healing',
        toastText: '已忆霜崖百日疗伤旧事（沈孤鸿将有异语）',
        title: '霜崖冰窟 · 百日药锅与冰壁刀痕',
        lines: [
          '石灶上那口粗陶药锅余灰未冷，草席旁静放着一顶被寒霜浸透的旧竹笠——与你头顶所戴一模一样。',
          '整面玄冰北壁刻满三百余道由浅入深的横刀试锋痕，最末一刀旁刻着沈孤鸿手书：',
          '“景元十年春，雪溪拾得重伤黑衣刀客。昏迷七日、试刀百日，终不记前尘，唯刀势尚存断浪旧风。”',
          '“若他日重逢于剑冢，须以真锋试之，看其心志是否仍配握此刀。”',
        ],
      },
      {
        id: 'soul_frost_healing',
        type: 'sword_soul',
        x: 695,
        y: 204,
        r: 62,
        factKey: 'soul_frost_healing',
        label: '凝收霜壁古剑魄',
        title: '古剑魄 · 霜雪试锋',
        lines: [
          '冰棱深处封着当年练刀折断的半截剑尖，寒而不伤手，隐隐与你呼吸同频。',
          '一缕清冽古剑魄融入手心，令你身法更觉沉稳。',
        ],
      },
    ],
  },

  // （旧 v3 cave_burnt_granary 已并入上方 Phase 4 32k×19k 版本，杜绝重复键覆盖！）
};

/** 破山神庙动态行客对话（随主线进展与天色时辰演化，用自然传闻引导好奇心，绝不发任务清单！） */
export function resolveShrineGuestDialogue(worldFacts, timeId = 'dusk') {
  const f = worldFacts;
  if (f && f.has('boss_xiewujiu_defeated')) {
    return {
      title: '破山神庙 · 归乡老妪',
      lines: [
        '“听过路商队说，凉州总坛的血月散了……老身今夜特意在山神庙添了三炷新香。”',
        '“这荒野上死了太多好人，幸而还有阁下肯把真相扛回人间。”',
      ],
    };
  }
  if (f && f.has('found_real_granary_vault')) {
    return {
      title: '破山神庙 · 断指旧账房',
      lines: [
        '“你……你竟掀开了焚粮荒营底下的真米官仓？！那朱红私印一露出来，谢无咎在凉州总坛便再也遮不住天了。”',
        '“庙里这堆炭火替你留着，歇够了便往东走吧。”',
      ],
    };
  }
  if (f && (f.has('boss_defeated') || f.has('boss_spared') || timeId === 'night')) {
    if (f.has('read_cave_well_names')) {
      return {
        title: '破山神庙 · 避夜旧哨卒',
        lines: [
          '“你下过南边枯河那口红布枯井了？……难怪看你握刀的手势这般眼熟，玄墨丙七，竟真还活着。”',
          '“北边霜骨绝壁的冰瀑后头，前些年常飘出熬药的淡烟，沈剑师好像在那儿照看过一位重伤故人。”',
        ],
      };
    }
    return {
      title: '破山神庙 · 避夜旧哨卒',
      lines: [
        f.has('boss_spared')
          ? '“赤沙驿的烽燧亮了，听说阁下折印饶了裴百户一命……这荒野上难得见一回不嗜杀的横刀客。”'
          : '“血月挂起时，荒野里的旧魂都醒得早。阁下既过了断驿，往四方走时多留神地貌异象。”',
        '“南面干河床荒草里有一口系着红布条的干井，夜里总听见风从井底往东关吹；西沙口北崖缝里也偶尔冒出一缕白炭烟。”',
      ],
    };
  }
  return {
    title: '破山神庙 · 避沙货郎孙老头',
    lines: [
      '“哎哟，这风沙刮得人睁不开眼！少侠也进来烤烤火？这破山神庙虽塌了半边檐，倒是西口外头最稳当的避风窝。”',
      '“老汉跑了二十年西域道，给你透几个不值钱的稀罕事：西风沙口北崖岩缝里常飘出极淡的炭烟，怕是流民藏身窟；南边枯河床荒滩里有口绑红布的枯井，听说井底下埋着沉沙谷的旧物。”',
      '“往北上霜骨绝壁时，若瞧见冰瀑后头透出暖黄火光，不妨钻进去避避寒风——这荒野里，越不起眼的角落越藏着真东西。”',
    ],
  };
}

export function getAllCaveDefs() {
  return Object.values(CAVE_DEFS);
}

export function getTotalSwordSoulDefs() {
  let n = 0;
  for (const def of Object.values(CAVE_DEFS)) {
    for (const p of def.props || []) {
      if ((p.type === 'sword_soul' && p.factKey) || (p.type === 'trial_stele' && p.soulFactKey)) n += 1;
    }
  }
  return n;
}

export function getSwordSoulCount(worldFacts) {
  if (!worldFacts || typeof worldFacts.has !== 'function') return 0;
  let n = 0;
  for (const def of Object.values(CAVE_DEFS)) {
    for (const p of def.props || []) {
      if (p.type === 'sword_soul' && p.factKey && worldFacts.has(p.factKey)) n += 1;
      else if (p.type === 'trial_stele' && p.soulFactKey && worldFacts.has(p.soulFactKey)) n += 1;
    }
  }
  return n;
}

export function getSurfaceCaveEntrances(worldFacts = null) {
  const out = [];
  for (const def of Object.values(CAVE_DEFS)) {
    for (const ent of def.surfaceEntrances || []) {
      if (ent.requiresFact && (!worldFacts || !worldFacts.has(ent.requiresFact))) continue;
      out.push(ent);
    }
  }
  return out;
}

export function getNearestSurfaceCaveEntrance(hero, worldFacts = null) {
  if (!hero) return null;
  let best = null;
  let bestD = Infinity;
  for (const ent of getSurfaceCaveEntrances(worldFacts)) {
    const d = Math.hypot(hero.x - ent.x, (hero.y - ent.y) * 1.25);
    const lim = ent.r || 64;
    if (d <= lim && d < bestD) {
      bestD = d;
      best = ent;
    }
  }
  return best;
}

export function createActiveCaveRuntime(caveId, worldFacts = null) {
  const def = CAVE_DEFS[caveId];
  if (!def) return null;
  const breakables = (def.breakables || []).map((b) => ({
    ...b,
    hp: (worldFacts && worldFacts.has(b.factKey)) ? 0 : b.maxHp,
    broken: Boolean(worldFacts && worldFacts.has(b.factKey)),
    hitFlash: 0,
  }));
  const props = (def.props || []).map((pr) => ({ ...pr }));
  return {
    id: def.id,
    def,
    bounds: { ...def.bounds },
    props,
    breakables,
    ripples: [],
    sonarPulses: [],
    inkSplashes: [],
    inkWaves: [],
    whistleRelic: null,
    palette: CAVE_PALETTES[def.palette] || CAVE_PALETTES.sand_cave,
    time: 0,
  };
}

export function getCavePortal(caveId, portalId) {
  const def = CAVE_DEFS[caveId];
  if (!def) return null;
  return (def.portals || []).find((p) => p.id === portalId) || (def.portals && def.portals[0]) || null;
}

function getCaveBlockingRects(caveRt, worldFacts) {
  const rects = [];
  if (!caveRt || !caveRt.def) return rects;
  for (const ob of caveRt.def.obstacles || []) {
    if (ob.requiresNotFact && worldFacts && worldFacts.has(ob.requiresNotFact)) continue;
    rects.push(ob);
  }
  for (const br of caveRt.breakables || []) {
    if (!br.broken && !(worldFacts && worldFacts.has(br.factKey))) {
      rects.push(br);
    }
  }
  return rects;
}

export function isPointWalkableInCave(caveRt, x, y, worldFacts = null, pad = 16) {
  if (!caveRt) return true;
  const b = caveRt.bounds;
  if (x < b.x1 + pad || x > b.x2 - pad || y < b.y1 + pad || y > b.y2 - pad) return false;
  for (const r of getCaveBlockingRects(caveRt, worldFacts)) {
    if (x >= r.x1 - pad && x <= r.x2 + pad && y >= r.y1 - pad && y <= r.y2 + pad) return false;
  }
  return true;
}

export function clampActorToCave(caveRt, actor, worldFacts = null) {
  if (!caveRt || !actor) return;
  const pad = 18;
  const b = caveRt.bounds;
  actor.x = Math.max(b.x1 + pad, Math.min(b.x2 - pad, actor.x));
  actor.y = Math.max(b.y1 + pad, Math.min(b.y2 - pad, actor.y));
  for (const r of getCaveBlockingRects(caveRt, worldFacts)) {
    const rx1 = r.x1 - pad;
    const rx2 = r.x2 + pad;
    const ry1 = r.y1 - pad;
    const ry2 = r.y2 + pad;
    if (actor.x > rx1 && actor.x < rx2 && actor.y > ry1 && actor.y < ry2) {
      const dLeft = Math.abs(actor.x - rx1);
      const dRight = Math.abs(rx2 - actor.x);
      const dTop = Math.abs(actor.y - ry1);
      const dBottom = Math.abs(ry2 - actor.y);
      const m = Math.min(dLeft, dRight, dTop, dBottom);
      if (m === dLeft) actor.x = rx1;
      else if (m === dRight) actor.x = rx2;
      else if (m === dTop) actor.y = ry1;
      else actor.y = ry2;
    }
  }
}

function caveSegmentIntersectsRect(ax, ay, bx, by, r) {
  const dx = bx - ax;
  const dy = by - ay;
  let t0 = 0;
  let t1 = 1;
  if (Math.abs(dx) < 1e-6) {
    if (ax < r.x1 || ax > r.x2) return false;
  } else {
    const inv = 1 / dx;
    let tx0 = (r.x1 - ax) * inv;
    let tx1 = (r.x2 - ax) * inv;
    if (tx0 > tx1) { const tmp = tx0; tx0 = tx1; tx1 = tmp; }
    t0 = Math.max(t0, tx0);
    t1 = Math.min(t1, tx1);
    if (t0 > t1) return false;
  }
  if (Math.abs(dy) < 1e-6) {
    if (ay < r.y1 || ay > r.y2) return false;
  } else {
    const inv = 1 / dy;
    let ty0 = (r.y1 - ay) * inv;
    let ty1 = (r.y2 - ay) * inv;
    if (ty0 > ty1) { const tmp = ty0; ty0 = ty1; ty1 = tmp; }
    t0 = Math.max(t0, ty0);
    t1 = Math.min(t1, ty1);
    if (t0 > t1) return false;
  }
  return t1 >= 0 && t0 <= 1;
}

/** 室内石柱/岩壁真实视线遮挡判定 */
export function isCaveLineOfSightBlocked(caveRt, ax, ay, bx, by, worldFacts = null) {
  if (!caveRt) return false;
  const rects = getCaveBlockingRects(caveRt, worldFacts);
  for (let i = 0; i < rects.length; i++) {
    if (caveSegmentIntersectsRect(ax, ay, bx, by, rects[i])) return true;
  }
  return false;
}

/** 室内主角贴近石柱/岩壁掩体判定 */
export function isActorInCaveCoverShadow(caveRt, x, y, worldFacts = null, margin = 36) {
  if (!caveRt) return false;
  const rects = getCaveBlockingRects(caveRt, worldFacts);
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    if (x >= r.x1 - margin && x <= r.x2 + margin && y >= r.y1 - margin && y <= r.y2 + margin) {
      return true;
    }
  }
  return false;
}

export function hitCaveBreakables(caveRt, hx, hy, radius, dmg, worldFacts = null) {
  const hits = [];
  if (!caveRt) return hits;
  for (const br of caveRt.breakables || []) {
    if (br.broken) continue;
    const qx = Math.max(br.x1, Math.min(br.x2, hx));
    const qy = Math.max(br.y1, Math.min(br.y2, hy));
    if (Math.hypot(hx - qx, hy - qy) <= radius) {
      br.hp = Math.max(0, br.hp - dmg);
      br.hitFlash = 0.18;
      const cx = (br.x1 + br.x2) * 0.5;
      const cy = (br.y1 + br.y2) * 0.5;
      if (br.hp <= 0) {
        br.broken = true;
        if (worldFacts && br.factKey) worldFacts.set(br.factKey, true);
        hits.push({ kind: 'broken', breakable: br, x: cx, y: cy });
      } else {
        hits.push({ kind: 'cracked', breakable: br, x: cx, y: cy });
      }
    }
  }
  return hits;
}

export function getNearestCaveInteractable(caveRt, hero, worldFacts = null) {
  if (!caveRt || !hero) return null;
  let best = null;
  let bestD = Infinity;

  for (const pt of caveRt.def.portals || []) {
    if (pt.requiresFact && (!worldFacts || !worldFacts.has(pt.requiresFact))) continue;
    const d = Math.hypot(hero.x - pt.x, (hero.y - pt.y) * 1.2);
    if (d <= (pt.r || 68) && d < bestD) {
      bestD = d;
      best = { kind: 'portal', ref: pt, x: pt.x, y: pt.y, label: pt.label };
    }
  }

  if (caveRt.whistleRelic && caveRt.whistleRelic.landed && !caveRt.whistleRelic.collected) {
    const wr = caveRt.whistleRelic;
    const dW = Math.hypot(hero.x - wr.x, (hero.y - wr.y) * 1.2);
    if (dW <= 82) {
      return { kind: 'whistle_relic', ref: wr, x: wr.x, y: wr.y, label: '拾取「无灯竹哨」' };
    }
  }

  for (const pr of (caveRt.props || caveRt.def.props || [])) {
    if (pr.type === 'canal_brazier') {
      if (pr.lit) continue;
      const dB = Math.hypot(hero.x - pr.x, (hero.y - pr.y) * 1.2);
      if (dB <= (pr.r || 74) && dB < bestD) {
        bestD = dB;
        best = { kind: 'canal_brazier', ref: pr, x: pr.x, y: pr.y, label: pr.label || '重燃铁灯盆' };
      }
      continue;
    }
    if (pr.type !== 'mural' && pr.type !== 'sword_soul' && pr.type !== 'campfire' && pr.type !== 'shrine_guest' && pr.type !== 'trial_stele') continue;
    if (pr.type === 'sword_soul' && pr.factKey && worldFacts && worldFacts.has(pr.factKey)) continue;
    const d = Math.hypot(hero.x - pr.x, (hero.y - pr.y) * 1.2);
    if (d <= (pr.r || 72) && d < bestD) {
      bestD = d;
      best = { kind: pr.type, ref: pr, x: pr.x, y: pr.y, label: pr.label || '查看' };
    }
  }

  return best;
}

// === 旷野之息式无字惊飞墨鸦（守候在隐窟与山神庙周边，主角靠近约 220px 时振翅飞散！） ===
const surfaceCrowFlocks = new Map();

function ensureCrowFlock(ent) {
  let flock = surfaceCrowFlocks.get(ent.id);
  if (!flock) {
    flock = {
      startled: false,
      cooldown: 0,
      birds: [
        { ox: -28, oy: -28, x: ent.x - 28, y: ent.y - 28, vx: 0, vy: 0, life: 0, phase: 0.2 },
        { ox: 26,  oy: -34, x: ent.x + 26, y: ent.y - 34, vx: 0, vy: 0, life: 0, phase: 1.7 },
      ],
    };
    surfaceCrowFlocks.set(ent.id, flock);
  }
  return flock;
}

function updateAndDrawCrowFlock(ctx, ent, hero, timeSec, silhouetteOnly) {
  const flock = ensureCrowFlock(ent);
  const dHero = hero ? Math.hypot(hero.x - ent.x, hero.y - ent.y) : 9999;
  if (!flock.startled && dHero < 215 && flock.cooldown <= 0) {
    flock.startled = true;
    flock.cooldown = 18.0;
    for (let i = 0; i < flock.birds.length; i++) {
      const b = flock.birds[i];
      b.x = ent.x + b.ox;
      b.y = ent.y + b.oy;
      const dir = i % 2 === 0 ? -1 : 1;
      b.vx = dir * (68 + i * 24);
      b.vy = -(92 + i * 18);
      b.life = 2.4;
    }
  } else if (flock.startled && dHero > 520) {
    flock.cooldown = Math.max(0, flock.cooldown - 0.05);
    if (flock.cooldown <= 0) {
      flock.startled = false;
      for (const b of flock.birds) {
        b.x = ent.x + b.ox;
        b.y = ent.y + b.oy;
        b.life = 0;
      }
    }
  }

  for (const b of flock.birds) {
    if (flock.startled) {
      if (b.life <= 0) continue;
      b.x += b.vx * 0.016;
      b.y += b.vy * 0.016;
      b.vy -= 14 * 0.016;
      b.life -= 0.016;
      const a = Math.max(0, Math.min(1, b.life / 1.4));
      const heading = Math.atan2(b.vy, b.vx);
      const rawFlap = Math.sin(timeSec * 13.5 + b.phase);
      const flap = rawFlap >= 0 ? Math.pow(rawFlap, 0.85) : -Math.pow(-rawFlap, 1.1) * 0.78;
      const reach = 10.5 * (0.92 - Math.abs(flap) * 0.18);
      const sweep = -4.5 - flap * 4.2;

      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(heading);
      ctx.globalAlpha = a * 0.88;
      ctx.fillStyle = '#191410';
      // 墨鸦躯干与扇尾
      ctx.beginPath();
      ctx.ellipse(0.6, 0, 4.4, 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-3.2, -1.0); ctx.lineTo(-6.4, -2.1); ctx.lineTo(-5.8, 0); ctx.lineTo(-6.4, 2.1); ctx.lineTo(-3.2, 1.0);
      ctx.closePath();
      ctx.fill();
      // 两侧泼墨振翅双翼（沿飞行方向垂直展开并向后掠弧）
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(1.8, side * 0.9);
        ctx.quadraticCurveTo(-0.4 - flap * 1.6, side * reach * 0.54, sweep, side * reach);
        ctx.quadraticCurveTo(-2.4 - flap * 1.1, side * reach * 0.44, -2.2, side * 1.1);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    } else if (!silhouetteOnly) {
      // 栖息待飞的水墨孤鸦剪影
      const hop = Math.sin(timeSec * 2.4 + b.phase) > 0.92 ? -2 : 0;
      ctx.save();
      ctx.fillStyle = '#191410';
      ctx.beginPath();
      ctx.ellipse(ent.x + b.ox, ent.y + b.oy + hop, 5.2, 3.4, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ent.x + b.ox + 4, ent.y + b.oy - 2.5 + hop, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

/** 绘制单个地表隐窟 / 破山神庙 3/4 立体地标（支持接入 Y 轴深度队列，彻底消除草丛穿模与平面贴纸感！） */
function drawSingleSurfaceEntrance(ctx, ent, hero, timeSec, silhouetteOnly) {
  ctx.save();
  ctx.translate(ent.x, ent.y);

  // 统一柔和落地环境阴影（把建筑/巨岩牢牢“种”进土地里！）
  if (!silhouetteOnly) {
    const shW = ent.cueType === 'temple_door' ? 118 : ent.cueType === 'smoke_fissure' || ent.cueType === 'ice_waterfall' ? 112 : 76;
    const shH = ent.cueType === 'temple_door' ? 32 : 24;
    const sg = ctx.createRadialGradient(8, 12, 8, 8, 12, shW);
    sg.addColorStop(0, 'rgba(26, 20, 14, 0.42)');
    sg.addColorStop(0.65, 'rgba(26, 20, 14, 0.16)');
    sg.addColorStop(1, 'rgba(26, 20, 14, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.ellipse(8, 12, shW, shH, 0.05, 0, Math.PI * 2);
    ctx.fill();
  }

  if (ent.cueType === 'temple_door') {
    // === 实尺 3/4 立体破山神庙（夯土石基 + 三级石阶 + 残垣短墙 + 双层歇山飞檐 + 铜风铃 + 供香炉） ===
    // 1. 两侧风化夯土残垣与青石台基
    ctx.fillStyle = silhouetteOnly ? '#241e19' : '#685947';
    ctx.strokeStyle = silhouetteOnly ? '#181410' : '#32281e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-86, -12, 172, 28, 4);
    ctx.fill();
    ctx.stroke();

    // 台基砖石接缝 + 前方三级石阶
    if (!silhouetteOnly) {
      ctx.fillStyle = '#7b6b56';
      ctx.fillRect(-32, 10, 64, 7);
      ctx.fillStyle = '#8b7a62';
      ctx.fillRect(-36, 17, 72, 7);
      ctx.strokeStyle = 'rgba(32, 24, 18, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-32, 10, 64, 7);
      ctx.strokeRect(-36, 17, 72, 7);
    }

    // 2. 斑驳黄土庙墙、深邃门洞与褪色朱漆廊柱
    ctx.fillStyle = silhouetteOnly ? '#201a15' : '#4a3d30';
    ctx.strokeStyle = silhouetteOnly ? '#181410' : '#261e17';
    ctx.lineWidth = 2;
    ctx.fillRect(-74, -82, 148, 72);
    ctx.strokeRect(-74, -82, 148, 72);

    // 墙面水墨剥落肌理与门洞
    if (!silhouetteOnly) {
      ctx.fillStyle = 'rgba(30, 22, 16, 0.24)';
      ctx.fillRect(-74, -82, 148, 16);
      ctx.fillStyle = '#32281f';
      ctx.fillRect(-58, -56, 22, 20);
      ctx.fillRect(36, -56, 22, 20);
    }
    ctx.fillStyle = silhouetteOnly ? '#14100d' : '#130e0b';
    ctx.beginPath();
    ctx.roundRect(-24, -64, 48, 54, [12, 12, 0, 0]);
    ctx.fill();

    // 四根褪色朱漆木柱
    ctx.fillStyle = silhouetteOnly ? '#1a1511' : '#6e2d22';
    for (const px of [-68, -32, 24, 60]) {
      ctx.fillRect(px, -84, 8, 74);
    }

    // 3. 宏阔双层水墨歇山飞檐屋顶（带瓦垄线条、翘角脊吻与残破豁口）
    ctx.fillStyle = silhouetteOnly ? '#181410' : '#28221c';
    ctx.strokeStyle = silhouetteOnly ? '#181410' : '#7b6852';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-104, -76);
    ctx.quadraticCurveTo(-52, -108, 0, -126);
    ctx.quadraticCurveTo(52, -108, 104, -76);
    ctx.lineTo(94, -66);
    ctx.lineTo(-94, -66);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!silhouetteOnly) {
      // 屋瓦垄纹与主脊横梁
      ctx.strokeStyle = 'rgba(148, 130, 104, 0.26)';
      ctx.lineWidth = 1.2;
      for (let rx = -76; rx <= 76; rx += 16) {
        ctx.beginPath();
        ctx.moveTo(rx * 0.45, -112 + Math.abs(rx) * 0.2);
        ctx.lineTo(rx, -68);
        ctx.stroke();
      }
      ctx.strokeStyle = '#9a8466';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-36, -112); ctx.lineTo(36, -112);
      ctx.stroke();

      // 门内暖炭火光 + 阶前石香炉
      const fl = 0.78 + Math.sin(timeSec * 5.2) * 0.20;
      const tg = ctx.createRadialGradient(0, -32, 4, 0, -32, 54);
      tg.addColorStop(0, `rgba(255, 184, 88, ${(0.46 * fl).toFixed(3)})`);
      tg.addColorStop(1, 'rgba(255, 184, 88, 0)');
      ctx.fillStyle = tg;
      ctx.beginPath(); ctx.arc(0, -32, 54, 0, Math.PI * 2); ctx.fill();

      // 阶侧青石香炉与袅袅青烟
      ctx.fillStyle = '#4c4237';
      ctx.strokeStyle = '#26201a';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.roundRect(-56, 2, 18, 13, 3); ctx.fill(); ctx.stroke();
      for (let i = 0; i < 3; i++) {
        const ph = (timeSec * 0.34 + i * 0.33) % 1;
        ctx.fillStyle = `rgba(232, 220, 198, ${(Math.sin(ph * Math.PI) * 0.24).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(-47 + Math.sin(timeSec * 1.5 + i) * 6, -4 - ph * 52, 3.5 + ph * 9, 2.5 + ph * 5, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 东檐铜风铃
      const swing = Math.sin(timeSec * 3.1) * 5.5;
      ctx.strokeStyle = '#caa25a';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(88, -70); ctx.lineTo(88 + swing, -50); ctx.stroke();
      ctx.fillStyle = '#e6bd6c';
      ctx.beginPath(); ctx.arc(88 + swing, -48, 3.6, 0, Math.PI * 2); ctx.fill();
    }
  } else if (ent.cueType === 'red_well') {
    // === 枯河埋骨古井遗迹（青石残坪 + 叠石井栏 + 歪斜木辘轳架 + 垂井麻绳 + 猎猎红布） ===
    // 裂纹青石井坪
    ctx.fillStyle = silhouetteOnly ? '#26201a' : '#7a6c58';
    ctx.strokeStyle = silhouetteOnly ? '#181410' : '#4a3e30';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(0, 4, 58, 28, -0.08, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // 叠石井壁与深幽井口
    ctx.fillStyle = silhouetteOnly ? '#221c17' : '#56493b';
    ctx.strokeStyle = silhouetteOnly ? '#181410' : '#2a221a';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(0, 0, 32, 18, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#0f0b09';
    ctx.beginPath(); ctx.ellipse(0, -2, 22, 11.5, 0, 0, Math.PI * 2); ctx.fill();

    // 双柱木辘轳架 + 垂入井底麻绳
    ctx.strokeStyle = silhouetteOnly ? '#1b1612' : '#4e3a28';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(-26, 0); ctx.lineTo(-28, -54);
    ctx.moveTo(26, 0); ctx.lineTo(30, -60);
    ctx.moveTo(-32, -46); ctx.lineTo(34, -50);
    ctx.stroke();
    if (!silhouetteOnly) {
      ctx.strokeStyle = '#cbb286';
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(0, -48); ctx.lineTo(0, 2); ctx.stroke();
      const w1 = Math.sin(timeSec * 6.2) * 6;
      const w2 = Math.cos(timeSec * 5.4) * 7;
      ctx.strokeStyle = '#c82b20';
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(29, -54);
      ctx.quadraticCurveTo(46, -50 + w1, 64, -42 + w2);
      ctx.stroke();
    }
  } else if (ent.cueType === 'ice_waterfall') {
    // === 霜崖冰瀑暖光石窟（层叠冰岩峭壁 + 凝固飞瀑帘幕 + 内部药锅琥珀微光） ===
    ctx.fillStyle = silhouetteOnly ? '#1d1814' : '#4f6274';
    ctx.strokeStyle = silhouetteOnly ? '#181410' : '#2a3846';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-98, 12);
    ctx.lineTo(-84, -52);
    ctx.lineTo(-42, -88);
    ctx.lineTo(14, -96);
    ctx.lineTo(68, -74);
    ctx.lineTo(96, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 岩壁积雪顶盖与深邃窟口
    if (!silhouetteOnly) {
      ctx.fillStyle = '#dceaf4';
      ctx.beginPath();
      ctx.moveTo(-84, -52); ctx.lineTo(-42, -88); ctx.lineTo(14, -96); ctx.lineTo(68, -74);
      ctx.lineTo(54, -58); ctx.lineTo(8, -74); ctx.lineTo(-36, -68); ctx.lineTo(-70, -38);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#0e161d';
    ctx.beginPath();
    ctx.moveTo(-36, 12);
    ctx.quadraticCurveTo(-32, -48, 0, -56);
    ctx.quadraticCurveTo(32, -48, 36, 12);
    ctx.closePath();
    ctx.fill();

    if (!silhouetteOnly) {
      const pulse = 0.76 + Math.sin(timeSec * 3.8) * 0.22;
      const ig = ctx.createRadialGradient(0, -18, 4, 0, -18, 48);
      ig.addColorStop(0, `rgba(255, 194, 102, ${(0.50 * pulse).toFixed(3)})`);
      ig.addColorStop(1, 'rgba(255, 194, 102, 0)');
      ctx.fillStyle = ig;
      ctx.beginPath(); ctx.arc(0, -18, 48, 0, Math.PI * 2); ctx.fill();

      // 晶莹垂冰帘幕
      ctx.fillStyle = 'rgba(196, 236, 254, 0.78)';
      for (let k = -26; k <= 26; k += 10) {
        const h = 20 + ((Math.abs(k) * 7) % 18);
        ctx.beginPath();
        ctx.moveTo(k - 4, -50); ctx.lineTo(k + 4, -50); ctx.lineTo(k, -50 + h);
        ctx.closePath(); ctx.fill();
      }
    }
  } else if (ent.cueType === 'trapdoor') {
    // === 焚粮荒营焦木地窖遗迹（残砖地基 + 焦黑横梁 + 下沉石梯铁环窖盖） ===
    ctx.fillStyle = silhouetteOnly ? '#241e19' : '#4a3a2a';
    ctx.strokeStyle = silhouetteOnly ? '#181410' : '#261c14';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(-64, -28, 128, 56, 6); ctx.fill(); ctx.stroke();

    // 焦黑倒塌横梁
    ctx.strokeStyle = silhouetteOnly ? '#16120e' : '#221812';
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(-68, -22); ctx.lineTo(14, -34);
    ctx.moveTo(22, -32); ctx.lineTo(68, -14);
    ctx.stroke();

    // 厚木铁环地窖盖板
    ctx.fillStyle = silhouetteOnly ? '#1d1814' : '#3a2b1c';
    ctx.strokeStyle = silhouetteOnly ? '#14100d' : '#9c7c50';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.roundRect(-28, -14, 56, 32, 3); ctx.fill(); ctx.stroke();
    if (!silhouetteOnly) {
      ctx.strokeStyle = '#e6be6c';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(12, 2, 6, 0, Math.PI * 2); ctx.stroke();
      const gp = 0.62 + Math.sin(timeSec * 4.2) * 0.28;
      ctx.strokeStyle = `rgba(255, 212, 118, ${(0.45 * gp).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-26, -12, 52, 28);
    }
  } else {
    // === 崖壁天然巨岩山洞（西崖炭窟 / 跨区山腹暗道：层叠巨岩山嘴 + 深邃洞口 + 滚石 + 袅袅炭烟） ===
    ctx.fillStyle = silhouetteOnly ? '#1d1814' : '#6d5842';
    ctx.strokeStyle = silhouetteOnly ? '#181410' : '#2c2218';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-96, 12);
    ctx.lineTo(-78, -44);
    ctx.lineTo(-32, -76);
    ctx.lineTo(24, -82);
    ctx.lineTo(74, -52);
    ctx.lineTo(94, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!silhouetteOnly) {
      // 巨岩受光斜面与水墨斧劈阴面
      ctx.fillStyle = 'rgba(242, 226, 196, 0.20)';
      ctx.beginPath();
      ctx.moveTo(-78, -44); ctx.lineTo(-32, -76); ctx.lineTo(24, -82); ctx.lineTo(-8, -46);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(28, 20, 14, 0.30)';
      ctx.beginPath();
      ctx.moveTo(24, -82); ctx.lineTo(74, -52); ctx.lineTo(94, 12); ctx.lineTo(32, 12);
      ctx.closePath(); ctx.fill();
    }

    // 深邃天然石洞拱口
    ctx.fillStyle = silhouetteOnly ? '#120f0c' : '#110d0a';
    ctx.beginPath();
    ctx.moveTo(-32, 12);
    ctx.quadraticCurveTo(-28, -40, 0, -46);
    ctx.quadraticCurveTo(28, -40, 32, 12);
    ctx.closePath();
    ctx.fill();

    if (!silhouetteOnly) {
      const pulse = 0.72 + Math.sin(timeSec * 3.2 + ent.x * 0.02) * 0.22;
      const g = ctx.createRadialGradient(0, -14, 3, 0, -14, 40);
      g.addColorStop(0, ent.cueType === 'glow_crack'
        ? `rgba(246, 206, 128, ${(0.42 * pulse).toFixed(3)})`
        : `rgba(232, 148, 72, ${(0.34 * pulse).toFixed(3)})`);
      g.addColorStop(1, 'rgba(232, 148, 72, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, -14, 40, 0, Math.PI * 2); ctx.fill();

      // 洞口两侧天然散石
      ctx.fillStyle = '#524232';
      ctx.beginPath(); ctx.ellipse(-54, 12, 16, 8, -0.15, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(58, 10, 14, 7, 0.2, 0, Math.PI * 2); ctx.fill();

      if (ent.cueType === 'smoke_fissure') {
        for (let i = 0; i < 4; i++) {
          const phase = ((timeSec * 0.42 + i * 0.25) % 1);
          const sx = Math.sin(timeSec * 1.4 + i * 1.8) * (5 + phase * 16);
          const sy = -42 - phase * 76;
          const sr = 6 + phase * 15;
          const sa = Math.sin(phase * Math.PI) * 0.24;
          ctx.fillStyle = `rgba(226, 214, 192, ${sa.toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(sx, sy, sr, sr * 0.65, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  // 主角靠近时浮现极简水墨 E 提示
  if (hero && !silhouetteOnly) {
    const d = Math.hypot(hero.x - ent.x, (hero.y - ent.y) * 1.25);
    if (d <= (ent.r || 68) + 22) {
      const tipY = ent.cueType === 'temple_door' ? -138 : ent.cueType === 'ice_waterfall' ? -108 : -92;
      ctx.font = 'bold 12px "Songti SC", "STSong", serif';
      ctx.textAlign = 'center';
      const txt = `E · ${ent.label}`;
      const tw = ctx.measureText(txt).width + 18;
      ctx.fillStyle = 'rgba(20, 15, 11, 0.86)';
      ctx.strokeStyle = 'rgba(216, 162, 74, 0.78)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(-tw * 0.5, tipY, tw, 22, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f6e1b2';
      ctx.fillText(txt, 0, tipY + 15);
    }
  }
  ctx.restore();

  if (!ent.requiresFact) {
    updateAndDrawCrowFlock(ctx, ent, hero, timeSec, silhouetteOnly);
  }
}

/** 收集所有地表隐窟/破山神庙入口进入 Y 轴统一深度排序队列（彻底解决草丛/角色遮挡错位！） */
export function collectSurfaceCaveDrawables(hero, worldFacts, viewRect, timeSec, silhouetteOnly = false) {
  const out = [];
  const entrances = getSurfaceCaveEntrances(worldFacts);
  for (const ent of entrances) {
    if (viewRect && (ent.x < viewRect.x1 - 220 || ent.x > viewRect.x2 + 220 || ent.y < viewRect.y1 - 220 || ent.y > viewRect.y2 + 220)) {
      continue;
    }
    const sortY = ent.cueType === 'trapdoor' ? ent.y - 18 : ent.y + 8;
    out.push({
      y: sortY,
      draw: (ctx) => drawSingleSurfaceEntrance(ctx, ent, hero, timeSec, silhouetteOnly),
    });
  }
  return out;
}

/** 兼容直接绘制入口（若外部未走深度队列时兜底） */
export function drawSurfaceCaveEntrances(ctx, hero, worldFacts, viewRect, timeSec, silhouetteOnly = false) {
  for (const item of collectSurfaceCaveDrawables(hero, worldFacts, viewRect, timeSec, silhouetteOnly)) {
    item.draw(ctx);
  }
}

export function drawCaveBackdrop(ctx, caveRt, viewW, viewH, silhouetteOnly = false) {
  const pal = caveRt.palette;
  if (silhouetteOnly) {
    ctx.fillStyle = '#ede3cf';
    ctx.fillRect(0, 0, viewW, viewH);
    return;
  }
  const grad = ctx.createRadialGradient(viewW * 0.5, viewH * 0.48, viewW * 0.08, viewW * 0.5, viewH * 0.5, viewW * 0.72);
  grad.addColorStop(0, pal.bgInner);
  grad.addColorStop(1, pal.bgOuter);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, viewW, viewH);
}

/** 生成确定性有机岩窟外框顶点（彻底取代圆角矩形线框！） */
function buildOrganicCaveOutline(b, seed = 1) {
  const pts = [];
  const w = b.x2 - b.x1;
  const h = b.y2 - b.y1;
  const stepsX = 14, stepsY = 8;
  const jitter = (k, amp) => (Math.sin(k * 12.9898 + seed * 78.233) * 0.5 + Math.cos(k * 5.17 + seed * 3.1) * 0.5) * amp;
  for (let i = 0; i <= stepsX; i++) {
    const u = i / stepsX;
    pts.push({ x: b.x1 - 16 + u * (w + 32), y: b.y1 - 14 + jitter(i * 1.3, 12) });
  }
  for (let j = 1; j <= stepsY; j++) {
    const v = j / stepsY;
    pts.push({ x: b.x2 + 16 + jitter(20 + j * 1.7, 13), y: b.y1 - 14 + v * (h + 28) });
  }
  for (let i = stepsX - 1; i >= 0; i--) {
    const u = i / stepsX;
    pts.push({ x: b.x1 - 16 + u * (w + 32), y: b.y2 + 14 + jitter(40 + i * 1.9, 12) });
  }
  for (let j = stepsY - 1; j >= 1; j--) {
    const v = j / stepsY;
    pts.push({ x: b.x1 - 16 + jitter(60 + j * 1.5, 13), y: b.y1 - 14 + v * (h + 28) });
  }
  return pts;
}

function traceSmoothPoly(ctx, pts) {
  if (!pts.length) return;
  const n = pts.length;
  ctx.beginPath();
  ctx.moveTo((pts[n - 1].x + pts[0].x) * 0.5, (pts[n - 1].y + pts[0].y) * 0.5);
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    ctx.quadraticCurveTo(a.x, a.y, (a.x + b.x) * 0.5, (a.y + b.y) * 0.5);
  }
  ctx.closePath();
}

export function drawCaveGroundAndProps(ctx, caveRt, hero, worldFacts, timeSec, silhouetteOnly = false, cutsceneActive = false) {
  const b = caveRt.bounds;
  const pal = caveRt.palette;
  const isArchHall = caveRt.def.palette === 'temple' || caveRt.def.palette === 'granary';
  const seed = caveRt.id.length * 13.7;
  if (!caveRt._outline) caveRt._outline = buildOrganicCaveOutline(b, seed);

  // 1. 宣纸水墨石窟/古殿有机岩床地面 + 3/4 北墙峭壁立面（彻底告别圆角矩形线框！）
  ctx.save();
  if (isArchHall) {
    ctx.fillStyle = silhouetteOnly ? '#e8dec9' : pal.floorA;
    ctx.fillRect(b.x1 - 16, b.y1 - 10, (b.x2 - b.x1) + 32, (b.y2 - b.y1) + 26);
  } else {
    traceSmoothPoly(ctx, caveRt._outline);
    ctx.fillStyle = silhouetteOnly ? '#e8dec9' : pal.floorA;
    ctx.fill();
  }

  if (!silhouetteOnly) {
    ctx.save();
    if (isArchHall) {
      ctx.beginPath(); ctx.rect(b.x1 - 16, b.y1 - 10, (b.x2 - b.x1) + 32, (b.y2 - b.y1) + 26); ctx.clip();
    } else {
      traceSmoothPoly(ctx, caveRt._outline);
      ctx.clip();
    }

    // 多层起伏地面石质明暗晕染
    const cx = (b.x1 + b.x2) * 0.5;
    const cy = (b.y1 + b.y2) * 0.52;
    const fg = ctx.createRadialGradient(cx, cy, 40, cx, cy, (b.x2 - b.x1) * 0.55);
    fg.addColorStop(0, pal.floorA);
    fg.addColorStop(0.7, pal.floorB);
    fg.addColorStop(1, pal.rockShade);
    ctx.fillStyle = fg;
    ctx.fillRect(b.x1 - 30, b.y1 - 30, (b.x2 - b.x1) + 60, (b.y2 - b.y1) + 60);

    // 错缝青石铺地砖（每块带独立微明暗与风化裂纹，告别平涂底板！）
    const tw = isArchHall ? 64 : 78;
    const th = isArchHall ? 44 : 52;
    for (let gy = b.y1; gy < b.y2 + th; gy += th) {
      const rowIdx = Math.floor(gy / th);
      const offX = (rowIdx & 1) ? tw * 0.5 : 0;
      for (let gx = b.x1 - tw; gx < b.x2 + tw; gx += tw) {
        const h = Math.abs(Math.sin(gx * 0.037 + gy * 0.061 + seed));
        if (!isArchHall && h < 0.36) continue;
        ctx.fillStyle = h > 0.65 ? 'rgba(240, 224, 194, 0.055)' : 'rgba(18, 14, 10, 0.10)';
        ctx.strokeStyle = 'rgba(20, 15, 11, 0.24)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(gx + offX + 2, gy + 2);
        ctx.lineTo(gx + offX + tw - 3, gy + 1);
        ctx.lineTo(gx + offX + tw - 2, gy + th - 2);
        ctx.lineTo(gx + offX + 3, gy + th - 3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    if (caveRt.def.waterChannel) {
      const wc = caveRt.def.waterChannel;
      const chH = wc.y2 - wc.y1;
      const cg = ctx.createLinearGradient(0, wc.y1 - 14, 0, wc.y2 + 14);
      cg.addColorStop(0, 'rgba(20, 42, 46, 0)');
      cg.addColorStop(0.14, 'rgba(20, 48, 52, 0.58)');
      cg.addColorStop(0.50, 'rgba(14, 38, 44, 0.78)');
      cg.addColorStop(0.86, 'rgba(20, 48, 52, 0.58)');
      cg.addColorStop(1, 'rgba(20, 42, 46, 0)');
      ctx.fillStyle = cg;
      ctx.fillRect(b.x1 - 16, wc.y1 - 14, (b.x2 - b.x1) + 32, chH + 28);
      ctx.strokeStyle = 'rgba(136, 194, 198, 0.14)';
      ctx.lineWidth = 1.1;
      ctx.lineCap = 'round';
      for (let s = 0; s < 14; s++) {
        const ph = (timeSec * 0.16 + s * 0.19) % 1;
        const sx = b.x1 + ph * (b.x2 - b.x1);
        const sy = wc.y1 + 16 + ((s * 37) % Math.max(20, chH - 32));
        const len = 28 + (s % 4) * 14;
        ctx.beginPath();
        ctx.moveTo(sx - len * 0.5, sy);
        ctx.quadraticCurveTo(sx, sy + Math.sin(timeSec * 1.8 + s) * 2.5, sx + len * 0.5, sy);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(64, 108, 92, 0.34)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(b.x1, wc.y1); ctx.lineTo(b.x2, wc.y1);
      ctx.moveTo(b.x1, wc.y2); ctx.lineTo(b.x2, wc.y2);
      ctx.stroke();
    }

    // 3/4 北侧高耸石壁 / 殿墙立面 + 垂直水墨斧劈皴纹
    const wallH = 62;
    const wg = ctx.createLinearGradient(0, b.y1 - wallH, 0, b.y1 + 14);
    wg.addColorStop(0, pal.wallTop);
    wg.addColorStop(0.55, pal.rockShade);
    wg.addColorStop(1, 'rgba(20, 15, 11, 0.45)');
    ctx.fillStyle = wg;
    ctx.fillRect(b.x1 - 30, b.y1 - wallH, (b.x2 - b.x1) + 60, wallH + 14);
    ctx.strokeStyle = 'rgba(218, 184, 128, 0.20)';
    ctx.lineWidth = 1.4;
    for (let wx = b.x1; wx <= b.x2; wx += 48) {
      const wob = Math.sin(wx * 0.07 + seed) * 8;
      ctx.beginPath();
      ctx.moveTo(wx, b.y1 - wallH);
      ctx.lineTo(wx + wob, b.y1 + 8);
      ctx.stroke();
    }
    // 墙脚落地暗影带
    const aoG = ctx.createLinearGradient(0, b.y1 - 4, 0, b.y1 + 32);
    aoG.addColorStop(0, 'rgba(12, 9, 7, 0.56)');
    aoG.addColorStop(1, 'rgba(12, 9, 7, 0)');
    ctx.fillStyle = aoG;
    ctx.fillRect(b.x1 - 24, b.y1 - 4, (b.x2 - b.x1) + 48, 36);
    ctx.restore();

    // 外缘厚重水墨岩壁剪影描边
    ctx.strokeStyle = pal.wallEdge;
    ctx.lineWidth = 4.2;
    if (isArchHall) {
      ctx.strokeRect(b.x1 - 16, b.y1 - 10, (b.x2 - b.x1) + 32, (b.y2 - b.y1) + 26);
    } else {
      traceSmoothPoly(ctx, caveRt._outline);
      ctx.stroke();
    }
  }

  // 2. 洞内 3/4 立体石柱 / 巨岩 / 粮箱（完全取代圆角黑方框！）
  for (const ob of caveRt.def.obstacles || []) {
    const ox = (ob.x1 + ob.x2) * 0.5;
    const oy = (ob.y1 + ob.y2) * 0.5;
    const ow = ob.x2 - ob.x1;
    const oh = ob.y2 - ob.y1;
    // 落地阴影
    if (!silhouetteOnly) {
      ctx.fillStyle = 'rgba(12, 9, 7, 0.42)';
      ctx.beginPath();
      ctx.ellipse(ox + 10, ob.y2 + 4, ow * 0.62, oh * 0.32, 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    if (ob.kind === 'pillar') {
      // 3/4 雕刻青石/朱漆立柱（可当掩体挡攻击与引撞！）
      const colH = 74;
      ctx.fillStyle = silhouetteOnly ? '#241e19' : '#564738';
      ctx.strokeStyle = silhouetteOnly ? '#181410' : '#241c15';
      ctx.lineWidth = 2;
      // 柱础方座
      ctx.beginPath(); ctx.roundRect(ob.x1 - 4, ob.y2 - 14, ow + 8, 18, 3); ctx.fill(); ctx.stroke();
      // 柱身立体渐变
      const pg = ctx.createLinearGradient(ob.x1, 0, ob.x2, 0);
      pg.addColorStop(0, '#7c382a');
      pg.addColorStop(0.35, '#924432');
      pg.addColorStop(1, '#3d1c15');
      ctx.fillStyle = silhouetteOnly ? '#201a15' : pg;
      ctx.fillRect(ob.x1 + 3, ob.y2 - colH, ow - 6, colH - 6);
      ctx.strokeRect(ob.x1 + 3, ob.y2 - colH, ow - 6, colH - 6);
      // 柱头斗拱顶盖
      ctx.fillStyle = silhouetteOnly ? '#181410' : '#4a3d30';
      ctx.fillRect(ob.x1 - 5, ob.y2 - colH - 8, ow + 10, 10);
      ctx.strokeRect(ob.x1 - 5, ob.y2 - colH - 8, ow + 10, 10);
    } else if (ob.kind === 'crates') {
      // 堆叠木粮箱与封条
      ctx.fillStyle = silhouetteOnly ? '#241e19' : '#6c5234';
      ctx.strokeStyle = silhouetteOnly ? '#181410' : '#2c2014';
      ctx.lineWidth = 2;
      ctx.fillRect(ob.x1, ob.y1 - 18, ow, oh + 18);
      ctx.strokeRect(ob.x1, ob.y1 - 18, ow, oh + 18);
      if (!silhouetteOnly) {
        ctx.fillStyle = '#866944';
        ctx.fillRect(ob.x1, ob.y1 - 18, ow, 16);
        ctx.strokeStyle = 'rgba(204, 162, 92, 0.35)';
        ctx.beginPath(); ctx.moveTo(ob.x1, ob.y1 - 2); ctx.lineTo(ob.x2, ob.y1 - 2); ctx.stroke();
      }
    } else {
      // 有机多面体 3/4 洞窟岩块（绝不画圆角黑框！）
      ctx.fillStyle = silhouetteOnly ? '#241e19' : pal.rockShade;
      ctx.strokeStyle = silhouetteOnly ? '#181410' : pal.wallEdge;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(ob.x1 + 4, ob.y2);
      ctx.lineTo(ob.x1 - 4, ob.y1 + oh * 0.25);
      ctx.lineTo(ob.x1 + ow * 0.28, ob.y1 - 26);
      ctx.lineTo(ob.x2 - ow * 0.18, ob.y1 - 20);
      ctx.lineTo(ob.x2 + 5, ob.y1 + oh * 0.32);
      ctx.lineTo(ob.x2 - 4, ob.y2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (!silhouetteOnly) {
        ctx.fillStyle = 'rgba(235, 218, 188, 0.12)';
        ctx.beginPath();
        ctx.moveTo(ob.x1 - 4, ob.y1 + oh * 0.25);
        ctx.lineTo(ob.x1 + ow * 0.28, ob.y1 - 26);
        ctx.lineTo(ob.x2 - ow * 0.18, ob.y1 - 20);
        ctx.lineTo(ox, oy - 8);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  // 3. 可劈开暗道裂岩 / 腐砖 / 木闸
  for (const br of caveRt.breakables || []) {
    if (br.broken) {
      if (!silhouetteOnly) {
        ctx.fillStyle = 'rgba(72, 58, 44, 0.62)';
        for (let k = 0; k < 7; k++) {
          ctx.beginPath();
          ctx.ellipse(br.x1 + 10 + (k * 17) % Math.max(20, br.x2 - br.x1 - 10), br.y1 + 18 + (k * 23) % Math.max(20, br.y2 - br.y1 - 24), 8, 4.5, k * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      continue;
    }
    const flash = br.hitFlash > 0;
    ctx.fillStyle = silhouetteOnly ? '#241e19' : (flash ? '#8a6c4c' : '#463729');
    ctx.strokeStyle = silhouetteOnly ? '#241e19' : '#c69a5c';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(br.x1, br.y2);
    ctx.lineTo(br.x1 - 4, br.y1 - 16);
    ctx.lineTo(br.x2 + 2, br.y1 - 22);
    ctx.lineTo(br.x2 + 4, br.y2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (!silhouetteOnly) {
      const mx = (br.x1 + br.x2) * 0.5;
      const my = (br.y1 + br.y2) * 0.5;
      ctx.strokeStyle = `rgba(248, 222, 158, ${(0.55 + Math.sin(timeSec * 4) * 0.25).toFixed(2)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(mx - 10, my - 34);
      ctx.lineTo(mx + 6, my - 6);
      ctx.lineTo(mx - 8, my + 16);
      ctx.lineTo(mx + 10, my + 36);
      ctx.stroke();
    }
  }

  // 4. 洞口青石台阶与斜射天光光柱（彻底告别扁平椭圆光环！）
  for (const pt of caveRt.def.portals || []) {
    if (pt.requiresFact && (!worldFacts || !worldFacts.has(pt.requiresFact))) continue;
    ctx.save();
    ctx.translate(pt.x, pt.y);
    // 门阶/洞口踏石
    ctx.fillStyle = silhouetteOnly ? '#26201a' : '#6e5e4b';
    ctx.strokeStyle = silhouetteOnly ? '#181410' : '#2c2218';
    ctx.lineWidth = 1.6;
    for (let st = 0; st < 3; st++) {
      ctx.fillRect(-26 + st * 2, -10 + st * 8, 52 - st * 4, 7);
      ctx.strokeRect(-26 + st * 2, -10 + st * 8, 52 - st * 4, 7);
    }
    if (!silhouetteOnly) {
      // 斜射洞口天光柱（空气尘埃透视感！）
      const beamG = ctx.createLinearGradient(-16, -96, 12, 24);
      beamG.addColorStop(0, 'rgba(248, 232, 194, 0.34)');
      beamG.addColorStop(0.65, 'rgba(248, 232, 194, 0.14)');
      beamG.addColorStop(1, 'rgba(248, 232, 194, 0)');
      ctx.fillStyle = beamG;
      ctx.beginPath();
      ctx.moveTo(-20, -96); ctx.lineTo(22, -96); ctx.lineTo(42, 24); ctx.lineTo(-34, 24);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 4.5 地面「泼墨血苇」水墨泼洒痕迹（随时间缓缓渗纸化开，零圆形！）
  if (caveRt.inkSplashes && caveRt.inkSplashes.length > 0) {
    for (let i = 0; i < caveRt.inkSplashes.length; i++) {
      drawInkSplashStain(ctx, caveRt.inkSplashes[i], silhouetteOnly);
    }
  }

  // 4.6 暗渠浅水断笔水墨波纹（柔美断弧而非机械正椭圆）
  if (!silhouetteOnly && caveRt.ripples && caveRt.ripples.length > 0) {
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < caveRt.ripples.length; i++) {
      const rp = caveRt.ripples[i];
      const u = Math.max(0, Math.min(1, 1 - rp.life / rp.maxLife));
      const a = (1 - u) * (rp.bright ? 0.78 : 0.56);
      const rx = 10 + u * (rp.maxR || 54);
      const col = rp.color || '182, 238, 232';
      ctx.strokeStyle = `rgba(${col}, ${a.toFixed(3)})`;
      ctx.lineWidth = rp.bright ? 2.1 : 1.4;
      ctx.beginPath(); ctx.ellipse(rp.x, rp.y, rx, rx * 0.42, 0, 0.18, Math.PI * 0.86); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(rp.x, rp.y, rx * 0.94, rx * 0.39, 0, Math.PI * 1.15, Math.PI * 1.88); ctx.stroke();
    }
    ctx.restore();
  }

  for (const pr of (caveRt.props || caveRt.def.props || [])) {
    if (pr.type === 'canal_brazier') {
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.fillStyle = silhouetteOnly ? '#1d1814' : '#2a2420';
      ctx.strokeStyle = silhouetteOnly ? '#14100d' : (pr.lit ? '#9e7444' : '#58524c');
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.ellipse(0, 4, 21, 11, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = silhouetteOnly ? '#181410' : '#1c1816';
      ctx.beginPath(); ctx.ellipse(0, -1, 16, 8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (!silhouetteOnly) {
        if (pr.lit) {
          const fl = 0.84 + Math.sin(timeSec * 10.2 + pr.x * 0.13) * 0.18;
          const wg = ctx.createRadialGradient(0, -8, 2, 0, -8, 44);
          wg.addColorStop(0, 'rgba(255, 198, 92, 0.46)');
          wg.addColorStop(1, 'rgba(232, 98, 38, 0)');
          ctx.fillStyle = wg;
          ctx.beginPath(); ctx.arc(0, -8, 44, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#e86624';
          ctx.beginPath();
          ctx.moveTo(-11, -2); ctx.quadraticCurveTo(0, -32 * fl, 11, -2); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#ffe496';
          ctx.beginPath();
          ctx.moveTo(-5.5, -2); ctx.quadraticCurveTo(0, -19 * fl, 5.5, -2); ctx.closePath(); ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(92, 86, 82, 0.55)';
          ctx.beginPath(); ctx.ellipse(0, -1, 10, 4.5, 0, 0, Math.PI * 2); ctx.fill();
          const sm = (timeSec * 0.7 + pr.x * 0.01) % 1;
          ctx.strokeStyle = `rgba(176, 186, 192, ${((1 - sm) * 0.42).toFixed(3)})`;
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(0, -4);
          ctx.quadraticCurveTo(Math.sin(timeSec * 2.4 + pr.x) * 7, -16 - sm * 14, Math.cos(timeSec * 1.9 + pr.y) * 9, -28 - sm * 20);
          ctx.stroke();
        }
      }
      ctx.restore();
      continue;
    }
    if (pr.type === 'sleeping_mat') {
      ctx.fillStyle = silhouetteOnly ? '#2d261e' : '#65513a';
      ctx.strokeStyle = silhouetteOnly ? '#2d261e' : '#8a7052';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.roundRect(pr.x - 28, pr.y - 12, 56, 24, 3); ctx.fill(); ctx.stroke();
      if (!silhouetteOnly) {
        ctx.strokeStyle = 'rgba(38, 28, 18, 0.35)';
        ctx.beginPath(); ctx.moveTo(pr.x - 12, pr.y - 11); ctx.lineTo(pr.x - 12, pr.y + 11); ctx.moveTo(pr.x + 12, pr.y - 11); ctx.lineTo(pr.x + 12, pr.y + 11); ctx.stroke();
      }
    } else if (pr.type === 'brazier' || pr.type === 'campfire') {
      ctx.fillStyle = silhouetteOnly ? '#1d1814' : '#322820';
      ctx.strokeStyle = silhouetteOnly ? '#14100d' : '#5e4c3a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(pr.x, pr.y, pr.type === 'campfire' ? 24 : 18, pr.type === 'campfire' ? 13 : 10, 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      if (!silhouetteOnly) {
        const fl = 0.82 + Math.sin(timeSec * 9.5 + pr.x) * 0.2;
        ctx.fillStyle = '#e86826';
        ctx.beginPath();
        ctx.moveTo(pr.x - 11, pr.y - 2);
        ctx.quadraticCurveTo(pr.x, pr.y - 28 * fl, pr.x + 11, pr.y - 2);
        ctx.fill();
        ctx.fillStyle = '#ffe294';
        ctx.beginPath();
        ctx.moveTo(pr.x - 5, pr.y - 2);
        ctx.quadraticCurveTo(pr.x, pr.y - 16 * fl, pr.x + 5, pr.y - 2);
        ctx.fill();
      }
    } else if (pr.type === 'trial_stele') {
      // === 试锋古碑（高耸立碑 + 刀光金铭，完成试炼解锁核心身法！） ===
      const unlocked = Boolean(pr.abilityKey && worldFacts && worldFacts.has(pr.abilityKey));
      ctx.save();
      ctx.translate(pr.x, pr.y);
      // 石龟/石阶底座
      ctx.fillStyle = silhouetteOnly ? '#221c17' : '#584c3e';
      ctx.strokeStyle = silhouetteOnly ? '#16120e' : '#261f18';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(0, 6, 36, 15, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // 高耸青黑石碑本体
      ctx.fillStyle = silhouetteOnly ? '#1d1814' : '#2c2724';
      ctx.strokeStyle = silhouetteOnly ? '#16120e' : (unlocked ? '#8a7a62' : '#e6be6c');
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-22, 4); ctx.lineTo(-19, -74); ctx.quadraticCurveTo(0, -88, 19, -74); ctx.lineTo(22, 4);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      if (!silhouetteOnly) {
        const glow = 0.65 + Math.sin(timeSec * 3.8) * 0.30;
        ctx.strokeStyle = unlocked ? 'rgba(186, 168, 134, 0.45)' : `rgba(255, 224, 134, ${(0.88 * glow).toFixed(3)})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-6, -64); ctx.quadraticCurveTo(10, -40, -4, -12);
        ctx.stroke();
        if (!unlocked) {
          const sg = ctx.createRadialGradient(0, -40, 4, 0, -40, 58);
          sg.addColorStop(0, `rgba(255, 214, 118, ${(0.42 * glow).toFixed(3)})`);
          sg.addColorStop(1, 'rgba(255, 214, 118, 0)');
          ctx.fillStyle = sg;
          ctx.beginPath(); ctx.arc(0, -40, 58, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
    } else if (pr.type === 'shrine_statue') {
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.fillStyle = silhouetteOnly ? '#221c17' : '#5e5347';
      ctx.strokeStyle = silhouetteOnly ? '#1a1511' : '#8a7a68';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-26, 12); ctx.lineTo(-20, -36); ctx.quadraticCurveTo(0, -54, 20, -36); ctx.lineTo(26, 12);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -48, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    } else if (pr.type === 'shrine_guest') {
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath(); ctx.ellipse(0, 4, 18, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = silhouetteOnly ? '#1c1814' : '#3a3028';
      ctx.beginPath();
      ctx.moveTo(-14, 2); ctx.quadraticCurveTo(-12, -26, 0, -30); ctx.quadraticCurveTo(12, -26, 14, 2);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = silhouetteOnly ? '#1c1814' : '#d2b48c';
      ctx.beginPath(); ctx.arc(0, -35, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = silhouetteOnly ? '#1c1814' : '#5a4632';
      ctx.beginPath(); ctx.ellipse(0, -40, 14, 4.5, -0.1, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (pr.type === 'bones') {
      // 写实水墨断甲、残刃与荒草石堆（彻底淘汰简笔画火柴人骨头！）
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.fillStyle = silhouetteOnly ? '#241e19' : '#3b332c';
      ctx.beginPath(); ctx.ellipse(0, 4, 24, 10, -0.1, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = silhouetteOnly ? '#1c1814' : '#b8a890';
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(-12, 2); ctx.lineTo(14, -22); ctx.stroke();
      ctx.fillStyle = silhouetteOnly ? '#1c1814' : '#524438';
      ctx.beginPath(); ctx.ellipse(-10, 0, 10, 6, 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (pr.type === 'name_tablets') {
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.fillStyle = silhouetteOnly ? '#221c17' : '#3a2e26';
      ctx.fillRect(-46, -6, 92, 10);
      for (let i = -3; i <= 3; i++) {
        ctx.fillStyle = silhouetteOnly ? '#201a16' : '#241c1a';
        ctx.strokeStyle = silhouetteOnly ? '#201a16' : (i === 3 ? '#c8382a' : '#8a7662');
        ctx.lineWidth = 1.2;
        ctx.fillRect(i * 12 - 3.5, -24, 7, 20);
        ctx.strokeRect(i * 12 - 3.5, -24, 7, 20);
      }
      ctx.restore();
    } else if (pr.type === 'herb_pot') {
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.fillStyle = silhouetteOnly ? '#1d1814' : '#4e3528';
      ctx.beginPath(); ctx.ellipse(0, -4, 15, 11, 0, 0, Math.PI * 2); ctx.fill();
      if (!silhouetteOnly) {
        const fl = 0.8 + Math.sin(timeSec * 8) * 0.2;
        ctx.fillStyle = '#e86826';
        ctx.beginPath(); ctx.ellipse(0, 6, 12 * fl, 5, 0, 0, Math.PI * 2); ctx.fill();
        for (let i = 0; i < 3; i++) {
          const ph = (timeSec * 0.55 + i * 0.33) % 1;
          ctx.fillStyle = `rgba(220, 238, 246, ${(Math.sin(ph * Math.PI) * 0.28).toFixed(3)})`;
          ctx.beginPath(); ctx.arc(Math.sin(timeSec * 2 + i) * 5, -16 - ph * 34, 4 + ph * 6, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
    } else if (pr.type === 'bamboo_hat') {
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.fillStyle = silhouetteOnly ? '#251e18' : '#7b684c';
      ctx.strokeStyle = silhouetteOnly ? '#1a1511' : '#cbb286';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(0, 0, 20, 9, -0.12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-12, -2); ctx.lineTo(0, -13); ctx.lineTo(12, -2); ctx.fill();
      ctx.restore();
    } else if (pr.type === 'rice_sack') {
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.fillStyle = silhouetteOnly ? '#26201a' : '#c4ae82';
      ctx.strokeStyle = silhouetteOnly ? '#1a1511' : '#6e5a3e';
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.ellipse(0, 0, 20, 13, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (!silhouetteOnly) {
        ctx.fillStyle = '#c42b20';
        ctx.fillRect(-5, -8, 10, 14);
        ctx.fillStyle = '#f6e8c8';
        ctx.beginPath(); ctx.arc(0, -9, 4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    } else if (pr.type === 'mural') {
      // 立面嵌壁残碑浮雕（带不规则石壁轮廓与朱砂拓印，告别卡片贴纸！）
      ctx.save();
      ctx.translate(pr.x, pr.y - 26);
      ctx.fillStyle = silhouetteOnly ? '#28211b' : '#4a3d30';
      ctx.strokeStyle = silhouetteOnly ? '#28211b' : 'rgba(226, 188, 128, 0.45)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-54, 16); ctx.lineTo(-48, -26); ctx.lineTo(-14, -32); ctx.lineTo(28, -28); ctx.lineTo(54, -18); ctx.lineTo(50, 16);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      if (!silhouetteOnly) {
        ctx.strokeStyle = '#1b1410';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(-22, -6, 9, 0.2, Math.PI * 1.6); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-4, 4); ctx.lineTo(38, 4); ctx.moveTo(4, -8); ctx.lineTo(30, -8); ctx.stroke();
        ctx.fillStyle = '#c83b2b';
        ctx.beginPath(); ctx.arc(-22, -6, 3.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    } else if (pr.type === 'sword_soul') {
      const taken = Boolean(pr.factKey && worldFacts && worldFacts.has(pr.factKey));
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.fillStyle = silhouetteOnly ? '#231d18' : '#322923';
      ctx.beginPath(); ctx.ellipse(0, 4, 22, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = silhouetteOnly ? '#1c1814' : (taken ? '#7b746a' : '#f2dfb8');
      ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(-2, 2); ctx.lineTo(7, -34); ctx.stroke();
      ctx.strokeStyle = silhouetteOnly ? '#1c1814' : '#b83c2c';
      ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(-1, -24); ctx.lineTo(14, -22); ctx.stroke();
      if (!taken && !silhouetteOnly) {
        const glow = 0.65 + Math.sin(timeSec * 4.2) * 0.3;
        const sg = ctx.createRadialGradient(4, -18, 2, 4, -18, 34);
        sg.addColorStop(0, `rgba(255, 228, 146, ${(0.52 * glow).toFixed(3)})`);
        sg.addColorStop(1, 'rgba(255, 228, 146, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath(); ctx.arc(4, -18, 34, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  if (caveRt.whistleRelic && !caveRt.whistleRelic.collected) {
    const wr = caveRt.whistleRelic;
    const wy = wr.y - (wr.z || 0);
    ctx.save();
    ctx.fillStyle = 'rgba(10, 12, 12, 0.48)';
    ctx.beginPath(); ctx.ellipse(wr.x, wr.y + 3, 14, 5.5, 0, 0, Math.PI * 2); ctx.fill();
    if (!silhouetteOnly && wr.landed) {
      const pulse = 0.72 + 0.28 * Math.sin(timeSec * 4.2);
      const wg = ctx.createRadialGradient(wr.x, wy, 2, wr.x, wy, 30);
      wg.addColorStop(0, `rgba(196, 246, 232, ${(0.34 * pulse).toFixed(3)})`);
      wg.addColorStop(0.6, `rgba(196, 56, 44, ${(0.16 * pulse).toFixed(3)})`);
      wg.addColorStop(1, 'rgba(196, 56, 44, 0)');
      ctx.fillStyle = wg;
      ctx.beginPath(); ctx.arc(wr.x, wy, 30, 0, Math.PI * 2); ctx.fill();
    }
    ctx.translate(wr.x, wy);
    ctx.rotate(wr.rot || -0.32);
    ctx.fillStyle = silhouetteOnly ? '#1b140f' : '#6ca486';
    ctx.strokeStyle = '#1b140f';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.roundRect(-12, -3.2, 24, 6.4, 2.5); ctx.fill(); ctx.stroke();
    if (!silhouetteOnly) {
      ctx.fillStyle = '#cbe8d4';
      ctx.fillRect(-2, -3.0, 2.5, 6.0);
      ctx.fillStyle = '#1b140f';
      ctx.beginPath(); ctx.arc(5, 0, 1.5, 0, Math.PI * 2); ctx.fill();
      const sw = Math.sin(timeSec * 4.5) * 3.2;
      ctx.strokeStyle = '#c83024';
      ctx.lineWidth = 2.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.quadraticCurveTo(-19, 3 + sw, -25, 6 + sw * 1.2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 6. 最近可交互点浮现极简 E 提示（过场动画期间自动隐去！）
  if (hero && !silhouetteOnly && !cutsceneActive) {
    const near = getNearestCaveInteractable(caveRt, hero, worldFacts);
    if (near) {
      ctx.save();
      ctx.font = 'bold 12px "Songti SC", "STSong", serif';
      ctx.textAlign = 'center';
      const txt = `E · ${near.label}`;
      const tw = ctx.measureText(txt).width + 18;
      ctx.fillStyle = 'rgba(20, 15, 11, 0.86)';
      ctx.strokeStyle = 'rgba(216, 162, 74, 0.78)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(near.x - tw * 0.5, near.y - 76, tw, 22, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f6e1b2';
      ctx.fillText(txt, near.x, near.y - 61);
      ctx.restore();
    }
  }
  ctx.restore();
}

let caveLightCanvas = null;
let caveLightCtx = null;

export function drawCaveLightingOverlay(ctx, caveRt, hero, worldFacts, camX, camY, effZoom, viewW, viewH, timeSec, silhouetteOnly = false) {
  if (silhouetteOnly || !caveRt) return;
  const braziers = (caveRt.props || []).filter((pr) => pr.type === 'canal_brazier');
  const snuffedCount = braziers.filter((pr) => !pr.lit).length;
  const baseDark = caveRt.def.darkness ?? 0.60;
  const dark = Math.min(0.88, baseDark + snuffedCount * 0.055);
  if (dark <= 0.02) return;

  if (!caveLightCanvas) {
    caveLightCanvas = document.createElement('canvas');
    caveLightCtx = caveLightCanvas.getContext('2d');
  }
  const lw = Math.max(320, Math.round(viewW * 0.5));
  const lh = Math.max(180, Math.round(viewH * 0.5));
  if (caveLightCanvas.width !== lw || caveLightCanvas.height !== lh) {
    caveLightCanvas.width = lw;
    caveLightCanvas.height = lh;
  }

  const lctx = caveLightCtx;
  lctx.save();
  lctx.globalCompositeOperation = 'source-over';
  lctx.clearRect(0, 0, lw, lh);
  lctx.fillStyle = `rgba(12, 9, 7, ${dark.toFixed(3)})`;
  lctx.fillRect(0, 0, lw, lh);

  const toLightPt = (wx, wy) => ({
    x: ((wx - camX) * effZoom + viewW * 0.5) * (lw / viewW),
    y: ((wy - camY) * effZoom + viewH * 0.5) * (lh / viewH),
  });
  const scaleR = effZoom * (lw / viewW);

  lctx.globalCompositeOperation = 'destination-out';
  const hasShadowSense = Boolean(hero && hero.skills && hero.skills.shadowSense);
  if (hero && Number.isFinite(hero.x) && Number.isFinite(hero.y) && Number.isFinite(scaleR) && scaleR > 0.01) {
    const hp = toLightPt(hero.x, hero.y - 32);
    const hr = (hasShadowSense ? 295 : 148) * scaleR;
    if (Number.isFinite(hp.x) && Number.isFinite(hp.y) && hr > 1) {
    const hg = lctx.createRadialGradient(hp.x, hp.y, hr * 0.14, hp.x, hp.y, hr);
    hg.addColorStop(0, 'rgba(0,0,0,0.92)');
    hg.addColorStop(0.65, 'rgba(0,0,0,0.48)');
    hg.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = hg;
    lctx.beginPath();
    lctx.arc(hp.x, hp.y, hr, 0, Math.PI * 2);
    lctx.fill();
    }
  }

  for (const lt of caveRt.def.lights || []) {
    if (lt.requiresFact && (!worldFacts || !worldFacts.has(lt.requiresFact))) continue;
    const fl = 1 + Math.sin(timeSec * 7.4 + lt.x * 0.05) * (lt.flicker || 0.06);
    const lp = toLightPt(lt.x, lt.y);
    const lr = (lt.r || 180) * fl * scaleR;
    if (!Number.isFinite(lp.x) || !Number.isFinite(lp.y) || !Number.isFinite(lr) || lr <= 1) continue;
    const lg = lctx.createRadialGradient(lp.x, lp.y, lr * 0.12, lp.x, lp.y, lr);
    lg.addColorStop(0, 'rgba(0,0,0,0.98)');
    lg.addColorStop(0.62, 'rgba(0,0,0,0.52)');
    lg.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = lg;
    lctx.beginPath();
    lctx.arc(lp.x, lp.y, lr, 0, Math.PI * 2);
    lctx.fill();
  }
  for (let i = 0; i < braziers.length; i++) {
    const br = braziers[i];
    if (!br.lit) continue;
    const fl = 1 + Math.sin(timeSec * 8.4 + br.x * 0.07) * 0.08;
    const bp = toLightPt(br.x, br.y - 12);
    const brR = (br.lightR || 228) * fl * scaleR;
    if (!Number.isFinite(bp.x) || !Number.isFinite(bp.y) || !Number.isFinite(brR) || brR <= 1) continue;
    const bg = lctx.createRadialGradient(bp.x, bp.y, brR * 0.14, bp.x, bp.y, brR);
    bg.addColorStop(0, 'rgba(0,0,0,0.99)');
    bg.addColorStop(0.64, 'rgba(0,0,0,0.58)');
    bg.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = bg;
    lctx.beginPath();
    lctx.arc(bp.x, bp.y, brR, 0, Math.PI * 2);
    lctx.fill();
  }
  if (caveRt.whistleRelic && !caveRt.whistleRelic.collected) {
    const wp = toLightPt(caveRt.whistleRelic.x, caveRt.whistleRelic.y);
    const wrR = 86 * scaleR;
    const wg = lctx.createRadialGradient(wp.x, wp.y, 4, wp.x, wp.y, wrR);
    wg.addColorStop(0, 'rgba(0,0,0,0.88)');
    wg.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = wg;
    lctx.beginPath(); lctx.arc(wp.x, wp.y, wrR, 0, Math.PI * 2); lctx.fill();
  }
  lctx.restore();

  ctx.save();
  ctx.drawImage(caveLightCanvas, 0, 0, viewW, viewH);

  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < braziers.length; i++) {
    const br = braziers[i];
    if (!br.lit) continue;
    const fl = 1 + Math.sin(timeSec * 8.4 + br.x * 0.07) * 0.08;
    const sx = (br.x - camX) * effZoom + viewW * 0.5;
    const sy = (br.y - 12 - camY) * effZoom + viewH * 0.5;
    const sr = (br.lightR || 228) * 0.68 * fl * effZoom;
    if (!Number.isFinite(sx) || !Number.isFinite(sy) || !Number.isFinite(sr) || sr <= 2.5) continue;
    const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, sr);
    g.addColorStop(0, 'rgba(255, 168, 72, 0.28)');
    g.addColorStop(1, 'rgba(232, 92, 36, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';

  // 穿透黑暗层的写意水墨断笔水纹（赤苇遁影时的听声线索，告别机械圆圈！）
  if (caveRt.ripples && caveRt.ripples.length > 0) {
    ctx.lineCap = 'round';
    for (let i = 0; i < caveRt.ripples.length; i++) {
      const rp = caveRt.ripples[i];
      if (!rp.bright) continue;
      const u = Math.max(0, Math.min(1, 1 - rp.life / rp.maxLife));
      const a = (1 - u) * 0.74;
      const sx = (rp.x - camX) * effZoom + viewW * 0.5;
      const sy = (rp.y - camY) * effZoom + viewH * 0.5;
      const rx = (12 + u * (rp.maxR || 56)) * effZoom;
      ctx.strokeStyle = `rgba(182, 246, 236, ${a.toFixed(3)})`;
      ctx.lineWidth = 2.0 * (1 - u * 0.4);
      ctx.beginPath(); ctx.ellipse(sx, sy, rx, rx * 0.42, 0, 0.16, Math.PI * 0.88); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(sx, sy, rx * 0.92, rx * 0.38, 0, Math.PI * 1.14, Math.PI * 1.86); ctx.stroke();
      ctx.strokeStyle = `rgba(218, 62, 50, ${(a * 0.45).toFixed(3)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.ellipse(sx, sy, rx * 0.56, rx * 0.24, 0, 0.4, Math.PI * 1.35); ctx.stroke();
    }
  }
  // 无灯竹哨水墨声韵扩散（多段断续飞白弧 + 柔雾光晕 + 随风飘散灵尘 + 四隅书法角印，彻底告别雷达大圆圈！）
  if (caveRt.sonarPulses && caveRt.sonarPulses.length > 0) {
    ctx.lineCap = 'round';
    for (let i = 0; i < caveRt.sonarPulses.length; i++) {
      const sp = caveRt.sonarPulses[i];
      const u = Math.max(0, Math.min(1, 1 - sp.life / sp.maxLife));
      const curR = (26 + u * (sp.maxR || 680)) * effZoom;
      const sx = (sp.x - camX) * effZoom + viewW * 0.5;
      const sy = (sp.y - camY) * effZoom + viewH * 0.5;
      const a = Math.sin(u * Math.PI) * 0.76;

      for (let seg = 0; seg < 6; seg++) {
        const baseA = seg * (Math.PI / 3) + u * 0.55 + i * 0.4;
        const arcSpan = 0.42 + (seg % 2) * 0.22;
        const rMul = 0.95 + (seg % 3) * 0.04;
        ctx.strokeStyle = `rgba(116, 224, 206, ${(a * 0.32).toFixed(3)})`;
        ctx.lineWidth = 9.5 - u * 5.0;
        ctx.beginPath();
        ctx.ellipse(sx, sy, curR * rMul, curR * 0.60 * rMul, 0, baseA, baseA + arcSpan);
        ctx.stroke();
        ctx.strokeStyle = `rgba(218, 254, 246, ${(a * 0.82).toFixed(3)})`;
        ctx.lineWidth = 2.2 - u * 1.0;
        ctx.beginPath();
        ctx.ellipse(sx, sy, curR * rMul, curR * 0.60 * rMul, 0, baseA + 0.05, baseA + arcSpan - 0.04);
        ctx.stroke();
        const tx = sx + Math.cos(baseA + arcSpan) * curR * rMul;
        const ty = sy + Math.sin(baseA + arcSpan) * curR * 0.60 * rMul;
        ctx.fillStyle = `rgba(226, 255, 248, ${(a * 0.72).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(tx, ty, 2.0, 0, Math.PI * 2); ctx.fill();
      }

      const worldR = 26 + u * (sp.maxR || 680);
      for (const pr of (caveRt.props || [])) {
        if (pr.type !== 'mural' && pr.type !== 'canal_brazier') continue;
        const dp = Math.hypot(pr.x - sp.x, pr.y - sp.y);
        if (Math.abs(dp - worldR) < 145) {
          const pa = (1 - Math.abs(dp - worldR) / 145) * 0.88 * (1 - u * 0.42);
          const px = (pr.x - camX) * effZoom + viewW * 0.5;
          const py = (pr.y - camY) * effZoom + viewH * 0.5;
          const hw = 26 * effZoom;
          const hh = 15 * effZoom;
          const cg = ctx.createRadialGradient(px, py, 2, px, py, hw * 1.35);
          cg.addColorStop(0, `rgba(176, 250, 232, ${(pa * 0.36).toFixed(3)})`);
          cg.addColorStop(1, 'rgba(116, 224, 206, 0)');
          ctx.fillStyle = cg;
          ctx.beginPath(); ctx.arc(px, py, hw * 1.35, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = `rgba(216, 254, 244, ${pa.toFixed(3)})`;
          ctx.lineWidth = 1.6;
          for (const [sx1, sy1] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
            ctx.beginPath();
            ctx.moveTo(px + sx1 * hw, py + sy1 * (hh - 6 * effZoom));
            ctx.lineTo(px + sx1 * hw, py + sy1 * hh);
            ctx.lineTo(px + sx1 * (hw - 8 * effZoom), py + sy1 * hh);
            ctx.stroke();
          }
        }
      }
      for (const en of (caveRt.enemies || [])) {
        if (!en || en.animState === 'dead') continue;
        const de = Math.hypot(en.x - sp.x, en.y - sp.y);
        if (Math.abs(de - worldR) < 145) {
          const ea = (1 - Math.abs(de - worldR) / 145) * 0.92;
          const ex = (en.x - camX) * effZoom + viewW * 0.5;
          const ey = (en.y - 26 - camY) * effZoom + viewH * 0.5;
          const eg = ctx.createRadialGradient(ex, ey, 2, ex, ey, 36 * effZoom);
          eg.addColorStop(0, `rgba(255, 118, 86, ${(ea * 0.42).toFixed(3)})`);
          eg.addColorStop(1, 'rgba(218, 48, 36, 0)');
          ctx.fillStyle = eg;
          ctx.beginPath(); ctx.arc(ex, ey, 36 * effZoom, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  }
  ctx.globalCompositeOperation = 'lighter';
  for (const lt of caveRt.def.lights || []) {
    if (lt.requiresFact && (!worldFacts || !worldFacts.has(lt.requiresFact))) continue;
    const fl = 1 + Math.sin(timeSec * 7.4 + lt.x * 0.05) * (lt.flicker || 0.06);
    const sx = (lt.x - camX) * effZoom + viewW * 0.5;
    const sy = (lt.y - camY) * effZoom + viewH * 0.5;
    const sr = (lt.r || 180) * 0.72 * fl * effZoom;
    if (!Number.isFinite(sx) || !Number.isFinite(sy) || !Number.isFinite(sr) || sr <= 2.5) continue;
    const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, sr);
    g.addColorStop(0, lt.color || 'rgba(255, 178, 86, 0.25)');
    g.addColorStop(1, 'rgba(255, 178, 86, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** 绘制暗渠内翻涌的「踏水墨浪」水墨弧波 */
export function drawCaveInkWaves(ctx, caveRt, silhouetteOnly = false) {
  if (!caveRt || !caveRt.inkWaves || !caveRt.inkWaves.length) return;
  for (let i = 0; i < caveRt.inkWaves.length; i++) {
    drawInkReedWave(ctx, caveRt.inkWaves[i], silhouetteOnly);
  }
}
