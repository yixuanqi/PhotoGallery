// Phase 5 · 流域 2：西风沙口 · 丹霞岩林（真实 32,000 × 19,000 连续大陆坐标）
// 配额严格对齐执行方案 §5.2 与 Phase 4.5 立体纵深标杆：
// - 1 处独立营火：camp_west_charcoal (4550, 9550)
// - 1 处无缝室内门户：西崖避风炭窟 portal_west_charcoal_entry (4150, 9320) -> cave_west_charcoal（可劈墙直通北荒残碑林）
// - 3 处四问精雕据点（均配微高台/残墙拐角/战鼓枢纽/兵架补给/黑油坛/伏击苇丛）
// - 5 处轻量探索目标（含故人阿七避风坪与「踏墨二段掠」残锋石碑 scar_double_blink）
// - 25 名常驻敌兵（严格落在 22–28 预算区间）

export const WEST_PASS_REGION_SPEC = Object.freeze({
  id: 'west_pass',
  name: '西风沙口 · 丹霞岩林',
  subTitle: '赤峡风哨 · 避风炭窟',
  campfireIds: ['camp_west_charcoal'],

  landmarks: [
    {
      id: 'wp_charcoal_cave_node',
      name: '西崖避风炭窟入口',
      anchor: { x: 4150, y: 9320 },
      beacons: [
        { type: 'warm_brazier', dx: 0, dy: -22 },
        { type: 'red_banner', dx: -85, dy: -45 },
      ],
      props: [
        {
          id: 'portal_west_charcoal_gate',
          type: 'portal',
          caveId: 'cave_west_charcoal',
          portalId: 'west_entry',
          dx: 0,
          dy: 0,
          label: '钻入「西崖避风炭窟」（内藏残刃剑魄与通北暗道）',
        },
        { id: 'wp_cave_wall_w', type: 'ruined_wall', dx: -115, dy: -48, w: 120, h: 36 },
        { id: 'wp_cave_brazier', type: 'brazier_stand', dx: 72, dy: -24 },
        { id: 'wp_cave_rock', type: 'rock', dx: 118, dy: 42, scale: 1.15 },
        {
          id: 'wp_cave_sign',
          type: 'story_spot',
          dx: -78,
          dy: 46,
          title: '炭窟岩缝旧刻',
          lines: [
            '崖缝风口处以焦炭涂着半枚断浪刀记，下面留着一行仓促小字：',
            '「东崖封关，唯炭窟深处裂壁可通北荒残碑林。避风勿燃明火。」',
          ],
        },
      ],
      enemies: [],
    },
  ],

  // === 3 处四问精雕据点（全面套用 Phase 4.5 立体高台 + 战鼓 + 兵架 + 残墙 + 油坛标杆）===
  strongholds: [
    {
      id: 'wp_mesa_pass_fort',
      name: '丹霞岩门防哨',
      anchor: { x: 6700, y: 9750 },
      radius: 680,
      beacons: [
        { type: 'red_banner', dx: -195, dy: -160 },
        { type: 'patrol_lantern', dx: 165, dy: -65 },
        { type: 'black_smoke', dx: 110, dy: -210, height: 320 },
      ],
      scene: {
        routine: 'camp_patrol',
        overhearLines: [
          ['wp_mp_1', '孤台西崖刚降下绳索？睁大眼盯着东口，别让黑斗笠溜进沙口！'],
          ['wp_mp_2', '阿七那小子自打撤出断驿就躲在西边石坪，谁见了也不用多管……'],
        ],
      },
      approaches: ['high_ground_plunge', 'drum_shatter_break', 'oil_jar_detonate', 'corner_ambush'],
      props: [
        // 北侧微高台俯瞰哨（L1.56，经西侧石阶潜行登台，居高触发天降暗杀）
        { id: 'wp_mp_terrace_wall', type: 'ruined_wall', dx: -130, dy: -355, w: 118, h: 34 },
        { id: 'wp_mp_terrace_reeds', type: 'reed_patch', dx: -10, dy: -305, rx: 112, ry: 46 },
        { id: 'wp_mp_terrace_lan', type: 'stone_lantern', dx: 85, dy: -325 },
        // 主关口：残墙拐角、战鼓枢纽、兵架暗器补给、黑油坛与苇丛
        { id: 'wp_mp_wall_w', type: 'ruined_wall', dx: -210, dy: -95, w: 155, h: 40 },
        { id: 'wp_mp_wall_s', type: 'ruined_wall', dx: 135, dy: 185, w: 160, h: 38 },
        { id: 'wp_mp_drum', type: 'war_drum', dx: -15, dy: -95 },
        { id: 'wp_mp_rack', type: 'weapon_rack', dx: -245, dy: 115 },
        { id: 'wp_mp_pillar', type: 'pillar', dx: 85, dy: -35 },
        { id: 'wp_mp_oil1', type: 'oil_jar', dx: -65, dy: 30 },
        { id: 'wp_mp_oil2', type: 'oil_jar', dx: 150, dy: 55 },
        { id: 'wp_mp_bar1', type: 'wood_barricade', dx: 245, dy: -15 },
        { id: 'wp_mp_reeds_w', type: 'reed_patch', dx: -265, dy: 25, rx: 145, ry: 66 },
        { id: 'wp_mp_reeds_s', type: 'reed_patch', dx: -60, dy: 205, rx: 150, ry: 68 },
      ],
      enemies: [
        { id: 'wp_mp_1', archetype: 'shieldman', faction: 'west', name: '岩门重盾卒', dx: 105, dy: -10, patrolOffsets: [[105, -10], [185, 25]] },
        { id: 'wp_mp_2', archetype: 'spearman', faction: 'west', name: '沙口长矛卒', dx: -25, dy: -55, patrolOffsets: [[-25, -55], [-135, -35]] },
        { id: 'wp_mp_3', archetype: 'raider', faction: 'west', name: '丹霞哨刀手', dx: -120, dy: 65, patrolOffsets: [[-120, 65], [15, 95]] },
        { id: 'wp_mp_4', archetype: 'hookman', faction: 'west', name: '风口提灯钩捕', dx: 210, dy: 105, patrolOffsets: [[210, 105], [95, 130]] },
        { id: 'wp_mp_5', archetype: 'archer', faction: 'west', name: '岩门哨弓', dx: 235, dy: -125, patrolOffsets: [[235, -125], [185, -80]] },
        { id: 'wp_mp_6', archetype: 'archer', faction: 'west', name: '南墙暗弓', dx: 65, dy: 140, patrolOffsets: [[65, 140], [-35, 145]] },
        { id: 'wp_mp_7', archetype: 'bomber', faction: 'west', name: '赤沙火雷卒', dx: 140, dy: -85, patrolOffsets: [[140, -85], [65, -95]] },
        { id: 'wp_mp_8', archetype: 'hookman', faction: 'west', name: '沙口钩捕', dx: -185, dy: 145, patrolOffsets: [[-185, 145], [-85, 155]] },
      ],
      aftermath: {
        clearFact: 'poi_wp_mesa_pass_cleared',
      },
    },
    {
      id: 'wp_quicksand_caravan',
      name: '流沙残队劫营',
      anchor: { x: 4600, y: 10200 },
      radius: 660,
      beacons: [
        { type: 'white_smoke', dx: -120, dy: -80, height: 280 },
        { type: 'warm_brazier', dx: 110, dy: 30 },
      ],
      scene: {
        routine: 'pillaging_caravan',
        overhearLines: [
          ['wp_qc_1', '这批运往凉州的军盐袋里竟混着半数红沙，难怪总坛严令封口！'],
          ['wp_qc_2', '小声点！那负碑大汉脾气暴得很，别引来他的石碑砸人！'],
        ],
      },
      approaches: ['pillar_collapse_stun', 'oil_jar_detonate', 'smoke_stealth_bypass'],
      props: [
        { id: 'wp_qc_cart1', type: 'cart_wreck', dx: -125, dy: -35 },
        { id: 'wp_qc_cart2', type: 'cart_wreck', dx: 155, dy: 45 },
        { id: 'wp_qc_wall_n', type: 'ruined_wall', dx: 20, dy: -175, w: 165, h: 38 },
        { id: 'wp_qc_wall_s', type: 'ruined_wall', dx: -95, dy: 185, w: 155, h: 38 },
        { id: 'wp_qc_drum', type: 'war_drum', dx: 120, dy: -115 },
        { id: 'wp_qc_rack', type: 'weapon_rack', dx: -210, dy: 120 },
        { id: 'wp_qc_pillar', type: 'pillar', dx: -10, dy: 55 },
        { id: 'wp_qc_oil1', type: 'oil_jar', dx: -45, dy: -45 },
        { id: 'wp_qc_oil2', type: 'oil_jar', dx: 115, dy: 95 },
        { id: 'wp_qc_wine', type: 'wine_jar', dx: -185, dy: -95 },
        { id: 'wp_qc_reeds1', type: 'reed_patch', dx: -255, dy: 25, rx: 145, ry: 66 },
        { id: 'wp_qc_reeds2', type: 'reed_patch', dx: 225, dy: -135, rx: 140, ry: 64 },
      ],
      enemies: [
        { id: 'wp_qc_1', archetype: 'monolith', faction: 'west', name: '流沙负碑力士', dx: 35, dy: -15, patrolOffsets: [[35, -15], [-65, 20]] },
        { id: 'wp_qc_2', archetype: 'shieldman', faction: 'west', name: '押盐铁盾卒', dx: -140, dy: 40, patrolOffsets: [[-140, 40], [-55, 85]] },
        { id: 'wp_qc_3', archetype: 'raider', faction: 'west', name: '劫车悍刀', dx: 135, dy: -45, patrolOffsets: [[135, -45], [55, -85]] },
        { id: 'wp_qc_4', archetype: 'hookman', faction: 'west', name: '沙湾铁钩手', dx: -75, dy: -115, patrolOffsets: [[-75, -115], [35, -125]] },
        { id: 'wp_qc_5', archetype: 'spearman', faction: 'west', name: '断车枪卒', dx: 90, dy: 125, patrolOffsets: [[90, 125], [-20, 135]] },
        { id: 'wp_qc_6', archetype: 'archer', faction: 'west', name: '残墙伏弓', dx: 215, dy: 15, patrolOffsets: [[215, 15], [185, 80]] },
        { id: 'wp_qc_7', archetype: 'bomber', faction: 'west', name: '流沙火雷兵', dx: -185, dy: -45, patrolOffsets: [[-185, -45], [-135, -105]] },
      ],
      aftermath: {
        clearFact: 'poi_wp_quicksand_caravan_cleared',
      },
    },
    {
      id: 'wp_red_canyon_watch',
      name: '赤峡风哨重寨',
      anchor: { x: 4450, y: 8150 },
      radius: 680,
      beacons: [
        { type: 'red_banner', dx: 165, dy: -155 },
        { type: 'patrol_lantern', dx: -120, dy: -85 },
      ],
      scene: {
        routine: 'camp_patrol',
        overhearLines: [
          ['wp_rc_1', '往北过了西北河源坡就是北荒残碑林，大雪已经封了半条驿道。'],
          ['wp_rc_2', '高台箭楼盯紧了，别让人摸上北岩台抄了咱们后路！'],
        ],
      },
      approaches: ['high_ground_plunge', 'dart_break_lantern_drum', 'reed_stealth_tail'],
      props: [
        // 北侧微高台俯瞰哨（L1.56，顺西侧石阶潜行登台，居高俯瞰战鼓与巡卒）
        { id: 'wp_rc_terrace_wall', type: 'ruined_wall', dx: -125, dy: -355, w: 120, h: 34 },
        { id: 'wp_rc_terrace_reeds', type: 'reed_patch', dx: -5, dy: -305, rx: 112, ry: 46 },
        { id: 'wp_rc_terrace_lan', type: 'stone_lantern', dx: 90, dy: -325 },
        // 主寨：箭楼、战鼓、残墙、兵架、油坛与苇丛
        { id: 'wp_rc_tower', type: 'watchtower', dx: 225, dy: -135 },
        { id: 'wp_rc_wall_w', type: 'ruined_wall', dx: -195, dy: -55, w: 155, h: 40 },
        { id: 'wp_rc_wall_s', type: 'ruined_wall', dx: 65, dy: 185, w: 165, h: 38 },
        { id: 'wp_rc_drum', type: 'war_drum', dx: -25, dy: -90 },
        { id: 'wp_rc_rack', type: 'weapon_rack', dx: 205, dy: 125 },
        { id: 'wp_rc_pillar', type: 'pillar', dx: 95, dy: 45 },
        { id: 'wp_rc_oil1', type: 'oil_jar', dx: -65, dy: 35 },
        { id: 'wp_rc_oil2', type: 'oil_jar', dx: 135, dy: -35 },
        { id: 'wp_rc_reeds', type: 'reed_patch', dx: -235, dy: 145, rx: 155, ry: 70 },
      ],
      enemies: [
        { id: 'wp_rc_1', archetype: 'shieldman', faction: 'west', name: '赤峡铁盾卫', dx: 35, dy: -35, patrolOffsets: [[35, -35], [125, 10]] },
        { id: 'wp_rc_2', archetype: 'hookman', faction: 'west', name: '风峡提灯钩客', dx: -95, dy: 55, patrolOffsets: [[-95, 55], [15, 85]] },
        { id: 'wp_rc_3', archetype: 'spearman', faction: 'west', name: '北道守枪卒', dx: -45, dy: -65, patrolOffsets: [[-45, -65], [-145, -20]] },
        { id: 'wp_rc_4', archetype: 'spearman', faction: 'west', name: '南垣矛兵', dx: 140, dy: 115, patrolOffsets: [[140, 115], [30, 130]] },
        { id: 'wp_rc_5', archetype: 'archer', faction: 'west', name: '箭楼风弓', dx: 190, dy: -95, patrolOffsets: [[190, -95], [155, -45]] },
        { id: 'wp_rc_6', archetype: 'archer', faction: 'west', name: '西垣暗弓', dx: -175, dy: 110, patrolOffsets: [[-175, 110], [-125, 150]] },
        { id: 'wp_rc_7', archetype: 'raider', faction: 'west', name: '擂鼓哨刀', dx: -5, dy: -115, patrolOffsets: [[-5, -115], [75, -105]] },
      ],
      aftermath: {
        clearFact: 'poi_wp_red_canyon_cleared',
      },
    },
  ],

  // === 5 处轻量探索目标（含故人阿七与「踏墨二段掠」残锋）===
  microbeats: [
    {
      id: 'mb_wp_aqi_camp',
      name: '避风石坪 · 故人阿七',
      anchor: { x: 5350, y: 9350 },
      beacons: [{ type: 'warm_brazier', dx: 0, dy: -15 }],
      props: [
        { id: 'wp_mb1_braz', type: 'brazier_stand', dx: 0, dy: -15 },
        { id: 'wp_mb1_wall', type: 'ruined_wall', dx: -85, dy: -65, w: 120, h: 34 },
        { id: 'wp_mb1_wine', type: 'wine_jar', dx: 65, dy: 25 },
        { id: 'wp_mb1_pine', type: 'pine_tree', dx: 125, dy: -75, scale: 1.05 },
        { id: 'wp_mb1_reeds', type: 'reed_patch', dx: -125, dy: 65, rx: 115, ry: 52 },
        {
          id: 'wp_aqi_npc',
          type: 'traveler',
          travelerId: 'traveler_aqi',
          dx: 32,
          dy: 8,
          label: '与解甲哨刀手阿七叙旧',
        },
      ],
      enemies: [],
    },
    {
      id: 'mb_wp_double_blink_scar',
      name: '踏墨断崖刀痕',
      anchor: { x: 7450, y: 10450 },
      beacons: [{ type: 'red_banner', dx: 0, dy: -60 }],
      props: [
        { id: 'wp_mb2_rock1', type: 'rock', dx: -95, dy: -45, scale: 1.2 },
        { id: 'wp_mb2_rock2', type: 'rock', dx: 110, dy: 55, scale: 1.1 },
        { id: 'wp_mb2_tree', type: 'dead_tree', dx: -135, dy: 75, scale: 1.05 },
        {
          id: 'scar_double_blink',
          type: 'blade_scar',
          dx: 0,
          dy: 0,
          label: '参悟「踏墨二段掠」残锋刀痕',
        },
      ],
      enemies: [
        { id: 'wp_mb2_guard', archetype: 'spearman', faction: 'west', name: '守痕长矛卒', dx: 85, dy: -15, patrolOffsets: [[85, -15], [15, 65]] },
      ],
    },
    {
      id: 'mb_wp_quicksand_wreck',
      name: '沉沙官车残骸',
      anchor: { x: 5400, y: 10250 },
      beacons: [{ type: 'white_smoke', dx: 20, dy: -20, height: 210 }],
      props: [
        { id: 'wp_mb3_cart', type: 'cart_wreck', dx: -20, dy: 0 },
        { id: 'wp_mb3_oil', type: 'oil_jar', dx: 65, dy: 25 },
        { id: 'wp_mb3_tree', type: 'dead_tree', dx: -115, dy: -65, scale: 1.0 },
        {
          id: 'wp_mb3_note',
          type: 'story_spot',
          dx: 35,
          dy: -25,
          factKey: 'read_west_caravan_manifest',
          title: '风蚀押运残票',
          lines: [
            '倾覆官车的暗格里夹着半张浸沙运票：',
            '「景元九年冬，西风沙口改道押粮六百石，经无灯暗渠暗入凉州私库，押官严拓签押。」',
          ],
        },
      ],
      enemies: [
        { id: 'wp_mb3_raider', archetype: 'raider', faction: 'west', name: '翻车散兵', dx: 95, dy: 30, patrolOffsets: [[95, 30], [20, 70]] },
      ],
    },
    {
      id: 'mb_wp_mesa_lookout',
      name: '风蚀岩林暗哨',
      anchor: { x: 4550, y: 7650 },
      beacons: [{ type: 'patrol_lantern', dx: 20, dy: -30 }],
      props: [
        { id: 'wp_mb4_wall', type: 'ruined_wall', dx: -25, dy: -45, w: 130, h: 34 },
        { id: 'wp_mb4_rack', type: 'weapon_rack', dx: 75, dy: -20 },
        { id: 'wp_mb4_braz', type: 'brazier_stand', dx: -95, dy: 25 },
        { id: 'wp_mb4_reeds', type: 'reed_patch', dx: 115, dy: 65, rx: 110, ry: 52 },
      ],
      enemies: [
        { id: 'wp_mb4_arc', archetype: 'archer', faction: 'west', name: '岩林哨弓', dx: 35, dy: 15, patrolOffsets: [[35, 15], [-35, 45]] },
      ],
    },
    {
      id: 'mb_wp_southwest_trail',
      name: '西南断旗古道',
      anchor: { x: 3850, y: 10850 },
      beacons: [{ type: 'red_banner', dx: -30, dy: -35 }],
      props: [
        { id: 'wp_mb5_bar', type: 'wood_barricade', dx: 55, dy: 20 },
        { id: 'wp_mb5_rock', type: 'rock', dx: -95, dy: 35, scale: 1.15 },
        { id: 'wp_mb5_reeds', type: 'reed_patch', dx: 115, dy: -55, rx: 120, ry: 56 },
        {
          id: 'wp_mb5_stele',
          type: 'story_spot',
          dx: -35,
          dy: -20,
          title: '西南河湾界桩',
          lines: [
            '「南下西南沙洲缓坡即入干涸古河床，北行西风沙口通西北河源与残碑雪岭。」',
          ],
        },
      ],
      enemies: [],
    },
  ],
});
