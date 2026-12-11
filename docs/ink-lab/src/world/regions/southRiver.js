// Phase 3 · 流域 4：干涸古河床 & 南河谷完整垂直切片（真实 32,000 × 19,000 连续大陆坐标）
// 配额严格对齐执行方案 §5.2：
// - 2 处独立营火：camp_sandbar (11400, 13600)、camp_canal_outer (18520, 15260，距西暗渠门户 335 px)
// - 6 处四问精雕据点（每处均有 beacons>=1、scene.routine+overhearLines、approaches>=2、aftermath.clearFact）
// - 11 处轻量探索目标
// - 52 名常驻敌兵（由 1024×1024 entityStreamer 流式纳管，同屏参战 <= 8）
// - 枯河暗渠室内门户 portal_canal_west (18840, 15160) <-> portal_canal_east (25450, 14850) 连通东南水门户外谷

export const SOUTH_RIVER_REGION_SPEC = Object.freeze({
  id: 'south_river',
  name: '干涸古河床 · 枯河暗渠',
  subTitle: '赤苇潜影 · 暗水通渠',
  campfireIds: ['camp_river_shoal', 'camp_canal_outer'],

  landmarks: [
    {
      id: 'sr_canal_west_portal_node',
      name: '枯河暗渠西闸口',
      anchor: { x: 18840, y: 15160 },
      beacons: [
        { type: 'patrol_lantern', dx: -65, dy: -45 },
      ],
      props: [
        {
          id: 'portal_canal_west_gate',
          type: 'portal',
          caveId: 'cave_canal_crypt',
          portalId: 'canal_west_entry',
          dx: 0,
          dy: 0,
          label: '推开暗渠铁栅 · 步入「枯河暗渠」（室内 Style B）',
        },
        {
          id: 'sr_canal_west_sign',
          type: 'story_spot',
          dx: -115,
          dy: 50,
          title: '暗渠水政残牌',
          lines: [
            '「枯河暗渠直通东南水门外谷，内设检修闸与凉州分洪总闸。检修闸可通东岸，分洪闸则需暗渠影主赤苇娘子首肯方能导水。」',
          ],
        },
      ],
      enemies: [],
    },
    {
      id: 'sr_canal_east_portal_node',
      name: '东南水门暗道出口',
      anchor: { x: 25450, y: 14850 },
      beacons: [
        { type: 'patrol_lantern', dx: 60, dy: -40 },
      ],
      props: [
        {
          id: 'portal_canal_east_gate',
          type: 'portal',
          caveId: 'cave_canal_crypt',
          portalId: 'canal_east_exit',
          dx: 0,
          dy: 0,
          label: '返回「枯河暗渠」检修闸口',
        },
      ],
      enemies: [],
    },
    {
      id: 'sr_dry_well_landmark',
      name: '红布枯井遗迹',
      anchor: { x: 15850, y: 15350 },
      beacons: [
        { type: 'red_banner', dx: -55, dy: -45 },
        { type: 'warm_brazier', dx: 55, dy: 25 },
      ],
      props: [
        {
          id: 'portal_dry_well_gate',
          type: 'portal',
          caveId: 'cave_dry_well_crypt',
          portalId: 'well_shaft',
          dx: 0,
          dy: 0,
          label: '攀绳下探「枯河埋骨井窟」（揭秘玄墨旧牌与古剑魄）',
        },
        { id: 'sr_well_rock', type: 'rock', dx: -95, dy: 35, scale: 1.15 },
        { id: 'sr_well_reeds', type: 'reed_patch', dx: 115, dy: -45, rx: 115, ry: 52 },
      ],
      enemies: [],
    },
  ],

  // === 6 处四问精雕据点 ===
  strongholds: [
    {
      id: 'sr_broken_bridge',
      name: '残桥流民渡口',
      anchor: { x: 12350, y: 13850 },
      radius: 660,
      beacons: [
        { type: 'white_smoke', dx: -140, dy: 50, height: 320 },
        { type: 'patrol_lantern', dx: 180, dy: -40 },
      ],
      scene: {
        routine: 'searching_refugees',
        overhearLines: [
          ['sr_bb_guard_1', '火堆还是温的，流民老汉肯定躲进南边枯苇丛里了！'],
          ['sr_bb_guard_2', '提灯照桥墩下，东边暗渠水闸那边赤苇的人也在查！'],
        ],
      },
      approaches: ['high_ground_plunge', 'reed_stealth_tail', 'oil_jar_detonate', 'drum_shatter_break'],
      props: [
        // 北岸断石俯瞰台（L0.62，经西侧石阶潜行登台，居高窥视河滩搜捕队并触发「天降暗杀」！）
        { id: 'sr_bb_bluff_wall', type: 'ruined_wall', dx: -135, dy: -395, w: 120, h: 34 },
        { id: 'sr_bb_bluff_reeds', type: 'reed_patch', dx: -30, dy: -335, rx: 118, ry: 48 },
        { id: 'sr_bb_bluff_lantern', type: 'stone_lantern', dx: 95, dy: -350 },
        // 河滩主战场：残墙掩体、战鼓枢纽、兵架暗器补给、黑油坛与双片伏击苇丛
        { id: 'sr_bb_wall_w', type: 'ruined_wall', dx: -165, dy: -35, w: 135, h: 36 },
        { id: 'sr_bb_drum', type: 'war_drum', dx: 65, dy: -95 },
        { id: 'sr_bb_rack', type: 'weapon_rack', dx: -215, dy: -165 },
        { id: 'sr_bb_reeds_w', type: 'reed_patch', dx: -240, dy: 120, rx: 185, ry: 82 },
        { id: 'sr_bb_reeds_s', type: 'reed_patch', dx: 110, dy: 190, rx: 175, ry: 76 },
        { id: 'sr_bb_oil', type: 'oil_jar', dx: 40, dy: -20 },
        { id: 'sr_bb_pillar', type: 'pillar', dx: -90, dy: -90 },
        { id: 'sr_bb_laochen', type: 'traveler', travelerId: 'traveler_laochen', dx: -270, dy: 140, label: '与藏匿苇丛的老陈低声交谈' },
      ],
      enemies: [
        { id: 'sr_bb_guard_1', archetype: 'raider', name: '河床搜捕刀手', dx: -20, dy: -30, patrolOffsets: [[-20, -30], [120, 40]] },
        { id: 'sr_bb_guard_2', archetype: 'spearman', name: '残桥长矛卒', dx: 170, dy: -50, patrolOffsets: [[170, -50], [90, 60]] },
        { id: 'sr_bb_guard_3', archetype: 'archer', name: '桥墩哨弓', dx: 260, dy: -140, patrolOffsets: [[260, -140], [230, -80]] },
        { id: 'sr_bb_guard_4', archetype: 'raider', name: '河滩押队卒', dx: -140, dy: -110, patrolOffsets: [[-140, -110], [-20, -115]] },
        { id: 'sr_bb_guard_5', archetype: 'hookman', name: '铁钩巡捕', dx: 120, dy: 110, patrolOffsets: [[120, 110], [20, 90]] },
      ],
      aftermath: {
        clearFact: 'poi_sr_broken_bridge_resolved',
        onStealthFollowFact: 'discovered_canal_side_entry',
        onCombatAlertFact: 'canal_gate_heightened_alert',
      },
    },
    {
      id: 'sr_ferry_camp',
      name: '古渡浅滩盐营',
      anchor: { x: 13850, y: 14420 },
      radius: 640,
      beacons: [
        { type: 'white_smoke', dx: 40, dy: -60, height: 260 },
        { type: 'red_banner', dx: -150, dy: -110 },
      ],
      scene: {
        routine: 'camp_patrol',
        overhearLines: [
          ['sr_fc_guard_1', '浅水里脚步声藏不住，听到水花响就往苇子里放箭！'],
          ['sr_fc_guard_2', '押运底册已经送进东边枯河暗渠了，咱们守好盐车别出岔子。'],
        ],
      },
      approaches: ['dry_bank_flank', 'oil_jar_ambush', 'frontal_assault'],
      props: [
        { id: 'sr_fc_reeds_n', type: 'reed_patch', dx: -180, dy: -160, rx: 165, ry: 72 },
        { id: 'sr_fc_oil_1', type: 'oil_jar', dx: 30, dy: 20 },
        { id: 'sr_fc_oil_2', type: 'oil_jar', dx: 180, dy: -70 },
        { id: 'sr_fc_wine', type: 'wine_jar', dx: -120, dy: 110 },
        { id: 'sr_fc_barricade', type: 'wood_barricade', dx: -70, dy: 0 },
      ],
      enemies: [
        { id: 'sr_fc_guard_1', archetype: 'raider', name: '盐营哨刀', dx: -10, dy: 40, patrolOffsets: [[-10, 40], [140, 60]] },
        { id: 'sr_fc_guard_2', archetype: 'spearman', name: '盐营执矛卒', dx: 160, dy: -40, patrolOffsets: [[160, -40], [80, 30]] },
        { id: 'sr_fc_guard_3', archetype: 'archer', name: '渡口望哨弓手', dx: 250, dy: -130, patrolOffsets: [[250, -130]] },
        { id: 'sr_fc_guard_4', archetype: 'shieldman', name: '玄铁盾卫', dx: 70, dy: -90, patrolOffsets: [[70, -90], [-40, -60]] },
        { id: 'sr_fc_guard_5', archetype: 'bomber', name: '火油投掷手', dx: -130, dy: -70, patrolOffsets: [[-130, -70]] },
        { id: 'sr_fc_guard_6', archetype: 'raider', name: '押车散兵', dx: 210, dy: 110, patrolOffsets: [[210, 110], [110, 130]] },
      ],
      aftermath: {
        clearFact: 'poi_sr_ferry_camp_resolved',
        onStealthFollowFact: 'clue_ferry_ledger_route',
      },
    },
    {
      id: 'sr_dry_mill',
      name: '枯河废石磨坊',
      anchor: { x: 15250, y: 13880 },
      radius: 620,
      beacons: [
        { type: 'patrol_lantern', dx: 0, dy: -120 },
        { type: 'white_smoke', dx: 110, dy: 40, height: 220 },
      ],
      scene: {
        routine: 'drunk_brawl',
        overhearLines: [
          ['sr_dm_guard_1', '磨坊石柱早酥了，刚才老三一撞差点把顶梁震下来！'],
          ['sr_dm_guard_2', '少喝两口吧，东边暗渠要是出事，严百户拿咱俩祭旗。'],
        ],
      },
      approaches: ['high_ground_plunge', 'pillar_collapse_stun', 'pebble_lure_stealth', 'frontal_duel'],
      props: [
        // P3 北岸断石俯瞰台（L0.62，顺西侧石阶登台，居高俯瞰石磨双柱与醉卒！）
        { id: 'sr_dm_terrace_wall', type: 'ruined_wall', dx: -115, dy: -365, w: 114, h: 32 },
        { id: 'sr_dm_terrace_reeds', type: 'reed_patch', dx: 0, dy: -325, rx: 110, ry: 44 },
        { id: 'sr_dm_terrace_lan', type: 'stone_lantern', dx: 88, dy: -340 },
        { id: 'sr_dm_pillar_1', type: 'pillar', dx: -95, dy: -55 },
        { id: 'sr_dm_pillar_2', type: 'pillar', dx: 95, dy: -55 },
        { id: 'sr_dm_reeds', type: 'reed_patch', dx: -240, dy: 110, rx: 165, ry: 74 },
        { id: 'sr_dm_wine', type: 'wine_jar', dx: 15, dy: 55 },
        { id: 'sr_dm_oil', type: 'oil_jar', dx: -40, dy: -10 },
      ],
      enemies: [
        { id: 'sr_dm_guard_1', archetype: 'monolith', name: '磨坊悍卒 · 铁柱', dx: 0, dy: -10, patrolOffsets: [[0, -10], [80, 40]] },
        { id: 'sr_dm_guard_2', archetype: 'raider', name: '醉酒刀客', dx: -130, dy: 40, patrolOffsets: [[-130, 40], [-40, 85]] },
        { id: 'sr_dm_guard_3', archetype: 'raider', name: '磨坪哨兵', dx: 150, dy: 50, patrolOffsets: [[150, 50], [180, -40]] },
        { id: 'sr_dm_guard_4', archetype: 'archer', name: '磨坊高棚弓手', dx: 190, dy: -140, patrolOffsets: [[190, -140]] },
        { id: 'sr_dm_guard_5', archetype: 'spearman', name: '巡坊矛兵', dx: -170, dy: -120, patrolOffsets: [[-170, -120], [-60, -135]] },
      ],
      aftermath: {
        clearFact: 'poi_sr_dry_mill_resolved',
      },
    },
    {
      id: 'sr_reed_ambush',
      name: '百亩枯苇迷荡',
      anchor: { x: 16480, y: 14820 },
      radius: 700,
      beacons: [
        { type: 'patrol_lantern', dx: -110, dy: -50 },
        { type: 'patrol_lantern', dx: 170, dy: 80 },
      ],
      scene: {
        routine: 'searching_refugees',
        overhearLines: [
          ['sr_ra_guard_1', '这片枯苇高过人头，提紧油灯，别叫赤苇那帮影卒摸了后背！'],
          ['sr_ra_guard_2', '南边沙洲暗藏一柄残锋断刃，听说是当年断驿旧主留下的。'],
        ],
      },
      approaches: ['reed_assassination_chain', 'oil_fire_spread', 'frontal_breakthrough'],
      props: [
        { id: 'sr_ra_reeds_1', type: 'reed_patch', dx: -210, dy: -90, rx: 190, ry: 85 },
        { id: 'sr_ra_reeds_2', type: 'reed_patch', dx: 40, dy: 120, rx: 210, ry: 88 },
        { id: 'sr_ra_reeds_3', type: 'reed_patch', dx: 230, dy: -80, rx: 175, ry: 80 },
        { id: 'sr_ra_oil_1', type: 'oil_jar', dx: -30, dy: -20 },
        { id: 'sr_ra_oil_2', type: 'oil_jar', dx: 150, dy: 40 },
        { id: 'scar_echo_iaido', type: 'blade_scar', dx: 280, dy: 160, label: '参悟「枯苇回响残锋」' },
      ],
      enemies: [
        { id: 'sr_ra_guard_1', archetype: 'hookman', name: '苇荡暗钩手', dx: -120, dy: 20, patrolOffsets: [[-120, 20], [40, -40]] },
        { id: 'sr_ra_guard_2', archetype: 'raider', name: '苇间潜刃', dx: 80, dy: -90, patrolOffsets: [[80, -90], [160, 10]] },
        { id: 'sr_ra_guard_3', archetype: 'spearman', name: '苇道巡矛', dx: -10, dy: 110, patrolOffsets: [[-10, 110], [130, 110]] },
        { id: 'sr_ra_guard_4', archetype: 'archer', name: '高苇伏弓', dx: 240, dy: -130, patrolOffsets: [[240, -130]] },
        { id: 'sr_ra_guard_5', archetype: 'bomber', name: '烧苇火手', dx: -220, dy: 120, patrolOffsets: [[-220, 120], [-140, 150]] },
        { id: 'sr_ra_guard_6', archetype: 'raider', name: '巡苇刀卒', dx: 190, dy: 130, patrolOffsets: [[190, 130], [70, 60]] },
      ],
      aftermath: {
        clearFact: 'poi_sr_reed_ambush_resolved',
      },
    },
    {
      id: 'sr_canal_outpost',
      name: '暗渠外闸哨卡',
      anchor: { x: 17750, y: 15150 },
      radius: 640,
      beacons: [
        { type: 'red_banner', dx: 140, dy: -90 },
        { type: 'warm_brazier', dx: -60, dy: -40 },
      ],
      scene: {
        routine: 'sentry_watch',
        overhearLines: [
          ['sr_co_guard_1', '前头就是水闸外营火和枯河暗渠入口，没有铁令闲人免近！'],
          ['sr_co_guard_2', '听说暗渠里的埋骨井藏着「玄墨丙七」死士牌，可别乱碰。'],
        ],
      },
      approaches: ['south_reed_bypass', 'oil_jar_breach', 'frontal_duel'],
      props: [
        { id: 'sr_co_reeds_s', type: 'reed_patch', dx: -120, dy: 170, rx: 190, ry: 78 },
        { id: 'sr_co_pillar', type: 'pillar', dx: 70, dy: -60 },
        { id: 'sr_co_oil', type: 'oil_jar', dx: -40, dy: 20 },
        { id: 'sr_co_barricade', type: 'wood_barricade', dx: 130, dy: 20 },
      ],
      enemies: [
        { id: 'sr_co_guard_1', archetype: 'shieldman', name: '闸口铁盾卫', dx: 80, dy: 10, patrolOffsets: [[80, 10], [160, 40]] },
        { id: 'sr_co_guard_2', archetype: 'spearman', name: '闸口守矛', dx: -40, dy: -60, patrolOffsets: [[-40, -60], [60, -90]] },
        { id: 'sr_co_guard_3', archetype: 'archer', name: '闸亭劲弩', dx: 210, dy: -110, patrolOffsets: [[210, -110]] },
        { id: 'sr_co_guard_4', archetype: 'hookman', name: '暗渠钩兵', dx: -140, dy: 40, patrolOffsets: [[-140, 40], [-50, 90]] },
        { id: 'sr_co_guard_5', archetype: 'raider', name: '闸外游哨', dx: 140, dy: 130, patrolOffsets: [[140, 130], [20, 120]] },
      ],
      aftermath: {
        clearFact: 'poi_sr_canal_outpost_resolved',
      },
    },
    {
      id: 'sr_se_valley_gate',
      name: '东南水门外谷哨所',
      anchor: { x: 25920, y: 14350 },
      radius: 650,
      beacons: [
        { type: 'red_banner', dx: 90, dy: -110 },
        { type: 'black_smoke', dx: -120, dy: -60, height: 280 },
      ],
      scene: {
        routine: 'escort_convoy',
        overhearLines: [
          ['sr_sv_guard_1', '从枯河暗渠钻出来的贼人绝不能放进总坛南翼！'],
          ['sr_sv_guard_2', '若是暗渠分洪淹了火药库，咱们这帮火雷手全得断粮……'],
        ],
      },
      approaches: ['cliff_shadow_stealth', 'oil_chain_blast', 'frontal_push'],
      props: [
        { id: 'sr_sv_reeds', type: 'reed_patch', dx: -210, dy: 110, rx: 170, ry: 72 },
        { id: 'sr_sv_oil_1', type: 'oil_jar', dx: 20, dy: -30 },
        { id: 'sr_sv_oil_2', type: 'oil_jar', dx: 130, dy: 40 },
        { id: 'sr_sv_pillar', type: 'pillar', dx: -80, dy: -90 },
      ],
      enemies: [
        { id: 'sr_sv_guard_1', archetype: 'shieldman', name: '南翼盾阵长', dx: 50, dy: -10, patrolOffsets: [[50, -10], [140, -50]] },
        { id: 'sr_sv_guard_2', archetype: 'bomber', name: '南翼火雷卒', dx: 170, dy: 50, patrolOffsets: [[170, 50]] },
        { id: 'sr_sv_guard_3', archetype: 'spearman', name: '谷口长矛卫', dx: -90, dy: 20, patrolOffsets: [[-90, 20], [10, 70]] },
        { id: 'sr_sv_guard_4', archetype: 'archer', name: '南翼高坡弓手', dx: 210, dy: -120, patrolOffsets: [[210, -120]] },
        { id: 'sr_sv_guard_5', archetype: 'raider', name: '水门巡刀', dx: -140, dy: -110, patrolOffsets: [[-140, -110], [-30, -110]] },
      ],
      aftermath: {
        clearFact: 'poi_sr_se_valley_resolved',
      },
    },
  ],

  // === 11 处轻量目标（覆盖整个南河谷，保证每 500–800 px 必有视觉吸引物与遭遇/补给）===
  microbeats: [
    {
      id: 'mb_sr_rope_landing',
      name: '南崖降索落脚坪',
      anchor: { x: 11680, y: 12580 },
      beacons: [{ type: 'white_smoke', dx: 90, dy: 30, height: 180 }],
      props: [
        { id: 'mb_sr_land_rock', type: 'rock', dx: -90, dy: 40, scale: 1.1 },
        { id: 'mb_sr_land_wine', type: 'wine_jar', dx: 80, dy: -20 },
      ],
      enemies: [
        { id: 'mb_sr_en_01', archetype: 'raider', name: '崖底拾荒刀客', dx: 140, dy: 50, patrolOffsets: [[140, 50], [40, 90]] },
      ],
    },
    {
      id: 'mb_sr_west_sandbar',
      name: '西沙洲枯舟',
      anchor: { x: 9650, y: 13950 },
      beacons: [{ type: 'patrol_lantern', dx: -30, dy: -20 }],
      props: [
        { id: 'mb_sr_boat_reeds', type: 'reed_patch', dx: -90, dy: 60, rx: 140, ry: 65 },
        { id: 'mb_sr_boat_note', type: 'story_spot', dx: 20, dy: -10, title: '搁浅渡船残日志',
          lines: ['「古河自十年前断流，唯东南暗渠尚有潜流直通凉州总坛地下。」'] },
      ],
      enemies: [
        { id: 'mb_sr_en_02', archetype: 'raider', name: '沙洲劫客', dx: 110, dy: 30, patrolOffsets: [[110, 30], [20, 95]] },
        { id: 'mb_sr_en_03', archetype: 'archer', name: '枯舟伏弓', dx: -140, dy: -70, patrolOffsets: [[-140, -70]] },
      ],
    },
    {
      id: 'mb_sr_south_well',
      name: '干井残碑',
      anchor: { x: 10550, y: 15220 },
      beacons: [{ type: 'white_smoke', dx: 40, dy: -40, height: 190 }],
      props: [
        { id: 'mb_sr_well_rock', type: 'rock', dx: -70, dy: -30, scale: 1.05 },
        { id: 'mb_sr_well_wine', type: 'wine_jar', dx: 60, dy: 30 },
      ],
      enemies: [
        { id: 'mb_sr_en_04', archetype: 'spearman', name: '枯井巡矛', dx: 90, dy: -35, patrolOffsets: [[90, -35], [10, 75]] },
        { id: 'mb_sr_en_05', archetype: 'raider', name: '枯井护哨', dx: -110, dy: 55, patrolOffsets: [[-110, 55]] },
      ],
    },
    {
      id: 'mb_sr_bridge_south',
      name: '南岸芦苇猎棚',
      anchor: { x: 12950, y: 15150 },
      beacons: [{ type: 'warm_brazier', dx: -40, dy: 20 }],
      props: [
        { id: 'mb_sr_hut_reeds', type: 'reed_patch', dx: 90, dy: -50, rx: 150, ry: 68 },
        { id: 'mb_sr_hut_oil', type: 'oil_jar', dx: -20, dy: -10 },
      ],
      enemies: [
        { id: 'mb_sr_en_06', archetype: 'hookman', name: '苇棚铁钩手', dx: 70, dy: 45, patrolOffsets: [[70, 45], [-60, 65]] },
        { id: 'mb_sr_en_07', archetype: 'raider', name: '猎棚刀手', dx: -110, dy: -40, patrolOffsets: [[-110, -40]] },
      ],
    },
    {
      id: 'mb_sr_north_terrace',
      name: '河谷北坡哨石',
      anchor: { x: 14120, y: 12880 },
      beacons: [{ type: 'red_banner', dx: 30, dy: -40 }],
      props: [
        { id: 'mb_sr_nt_tree', type: 'dead_tree', dx: -85, dy: 15 },
        { id: 'mb_sr_nt_rock', type: 'rock', dx: 75, dy: 35, scale: 1.0 },
      ],
      enemies: [
        { id: 'mb_sr_en_08', archetype: 'archer', name: '北坡哨弓', dx: 40, dy: -30, patrolOffsets: [[40, -30]] },
        { id: 'mb_sr_en_09', archetype: 'spearman', name: '坡下长矛卒', dx: -70, dy: 70, patrolOffsets: [[-70, 70], [80, 75]] },
      ],
    },
    {
      id: 'mb_sr_salt_cart',
      name: '倾覆运盐车',
      anchor: { x: 14950, y: 15620 },
      beacons: [{ type: 'patrol_lantern', dx: 45, dy: -30 }],
      props: [
        { id: 'mb_sr_cart_bar', type: 'wood_barricade', dx: 0, dy: 0 },
        { id: 'mb_sr_cart_wine', type: 'wine_jar', dx: -65, dy: 35 },
      ],
      enemies: [
        { id: 'mb_sr_en_10', archetype: 'raider', name: '盐车劫匪', dx: 95, dy: 20, patrolOffsets: [[95, 20], [10, 90]] },
        { id: 'mb_sr_en_11', archetype: 'bomber', name: '掷油匪徒', dx: -95, dy: -55, patrolOffsets: [[-95, -55]] },
      ],
    },
    {
      id: 'mb_sr_driftwood',
      name: '枯木滩营地',
      anchor: { x: 16150, y: 13350 },
      beacons: [{ type: 'white_smoke', dx: -50, dy: 20, height: 210 }],
      props: [
        { id: 'mb_sr_dw_tree', type: 'dead_tree', dx: 60, dy: -45 },
        { id: 'mb_sr_dw_oil', type: 'oil_jar', dx: -25, dy: 30 },
      ],
      enemies: [
        { id: 'mb_sr_en_12', archetype: 'raider', name: '枯木滩刀卒', dx: 70, dy: 55, patrolOffsets: [[70, 55], [-50, 75]] },
        { id: 'mb_sr_en_13', archetype: 'spearman', name: '滩口矛兵', dx: -95, dy: -35, patrolOffsets: [[-95, -35]] },
      ],
    },
    {
      id: 'mb_sr_south_reed_pool',
      name: '南岸深水苇潭',
      anchor: { x: 17120, y: 16050 },
      beacons: [{ type: 'patrol_lantern', dx: 20, dy: -20 }],
      props: [
        { id: 'mb_sr_pool_reeds', type: 'reed_patch', dx: -60, dy: 30, rx: 165, ry: 72 },
        { id: 'mb_sr_pool_wine', type: 'wine_jar', dx: 90, dy: -45 },
      ],
      enemies: [
        { id: 'mb_sr_en_14', archetype: 'hookman', name: '水潭钩卒', dx: 85, dy: 45, patrolOffsets: [[85, 45], [-40, 80]] },
        { id: 'mb_sr_en_15', archetype: 'archer', name: '潭边暗弓', dx: -120, dy: -65, patrolOffsets: [[-120, -65]] },
      ],
    },
    {
      id: 'mb_sr_canal_bank_n',
      name: '暗渠北堤碑亭',
      anchor: { x: 18450, y: 13880 },
      beacons: [{ type: 'warm_brazier', dx: -30, dy: -15 }],
      props: [
        { id: 'mb_sr_cb_pillar', type: 'pillar', dx: 55, dy: -40 },
        { id: 'mb_sr_cb_rock', type: 'rock', dx: -90, dy: 55, scale: 1.0 },
      ],
      enemies: [
        { id: 'mb_sr_en_16', archetype: 'shieldman', name: '北堤铁盾卒', dx: 10, dy: 40, patrolOffsets: [[10, 40], [110, 20]] },
        { id: 'mb_sr_en_17', archetype: 'raider', name: '北堤游哨', dx: -90, dy: -50, patrolOffsets: [[-90, -50]] },
      ],
    },
    {
      id: 'mb_sr_se_rock_pass',
      name: '东南谷口乱石岗',
      anchor: { x: 24820, y: 15620 },
      beacons: [{ type: 'white_smoke', dx: 50, dy: -30, height: 220 }],
      props: [
        { id: 'mb_sr_rp_rock1', type: 'rock', dx: -80, dy: -40, scale: 1.15 },
        { id: 'mb_sr_rp_rock2', type: 'rock', dx: 95, dy: 30, scale: 1.0 },
      ],
      enemies: [
        { id: 'mb_sr_en_18', archetype: 'raider', name: '乱石岗探卒', dx: 45, dy: 65, patrolOffsets: [[45, 65], [-60, 75]] },
        { id: 'mb_sr_en_19', archetype: 'archer', name: '石岗哨弓', dx: 120, dy: -50, patrolOffsets: [[120, -50]] },
      ],
    },
    {
      id: 'mb_sr_se_north_trail',
      name: '水门北上阶前岗',
      anchor: { x: 26420, y: 13150 },
      beacons: [{ type: 'red_banner', dx: -40, dy: -60 }],
      props: [
        { id: 'mb_sr_nt2_oil', type: 'oil_jar', dx: 30, dy: 15 },
        { id: 'mb_sr_nt2_reeds', type: 'reed_patch', dx: -115, dy: 65, rx: 145, ry: 66 },
      ],
      enemies: [
        { id: 'mb_sr_en_20', archetype: 'spearman', name: '南翼阶前矛卫', dx: -15, dy: -30, patrolOffsets: [[-15, -30], [95, 25]] },
      ],
    },
  ],
});
