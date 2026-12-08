// Phase 5 · 四条过渡带（西北河源 / 东北雪麓与北翼 / 西南沙洲 / 东南水门暗道与南翼谷）
// 配额严格对齐执行方案 §5.2 与 Phase 4.5 立体纵深标杆：
// - 1 处独立营火：camp_nw_headwater (3650, 6150)
// - 4 处四问精雕据点（每条过渡带各 1 处，东南水门配 +0.56 层微高台与缓阶，全据点配战鼓/兵架/残墙/油坛/苇丛）
// - 7 处轻量探索目标（串联南北/东西四翼动线与世界观补完）
// - 18 名常驻敌兵（严格落在 16–20 预算区间）

export const TRANSITIONS_REGION_SPEC = Object.freeze({
  id: 'transitions',
  name: '四境过渡带',
  subTitle: '河源 · 雪麓 · 沙洲 · 南翼',
  campfireIds: ['camp_nw_headwater'],

  landmarks: [],

  // === 4 处四问精雕据点（累计 16 名常驻敌兵）===
  strongholds: [
    {
      id: 'tr_nw_headwater_camp',
      name: '西北河源渡口哨',
      anchor: { x: 3550, y: 4850 },
      radius: 620,
      beacons: [
        { type: 'white_smoke', dx: -95, dy: -65, height: 260 },
        { type: 'patrol_lantern', dx: 115, dy: 30 },
      ],
      scene: {
        routine: 'camp_patrol',
        overhearLines: [
          ['tr_nw_1', '顺着西边河源坡往北就是残碑林了，渡口那堆残火还温着。'],
          ['tr_nw_2', '盯紧上游水草丛，西风沙口那边方才好像有马蹄声！'],
        ],
      },
      approaches: ['reed_stealth_tail', 'oil_jar_detonate', 'drum_shatter_break'],
      props: [
        { id: 'tr_nw_wall_n', type: 'ruined_wall', dx: -95, dy: -145, w: 145, h: 38 },
        { id: 'tr_nw_wall_s', type: 'ruined_wall', dx: 105, dy: 155, w: 145, h: 36 },
        { id: 'tr_nw_drum', type: 'war_drum', dx: 20, dy: -85 },
        { id: 'tr_nw_rack', type: 'weapon_rack', dx: -175, dy: 85 },
        { id: 'tr_nw_oil', type: 'oil_jar', dx: -35, dy: 25 },
        { id: 'tr_nw_reeds', type: 'reed_patch', dx: -195, dy: -30, rx: 135, ry: 62 },
      ],
      enemies: [
        { id: 'tr_nw_1', archetype: 'raider', faction: 'west', name: '河源哨刀手', dx: -65, dy: 45, patrolOffsets: [[-65, 45], [35, 75]] },
        { id: 'tr_nw_2', archetype: 'spearman', faction: 'west', name: '渡口执矛卒', dx: 55, dy: -45, patrolOffsets: [[55, -45], [-45, -25]] },
        { id: 'tr_nw_3', archetype: 'archer', faction: 'west', name: '河岸哨弓', dx: 155, dy: -75, patrolOffsets: [[155, -75], [115, -25]] },
        { id: 'tr_nw_4', archetype: 'hookman', faction: 'west', name: '河湾钩客', dx: 95, dy: 95, patrolOffsets: [[95, 95], [5, 110]] },
      ],
      aftermath: {
        clearFact: 'poi_tr_nw_headwater_cleared',
      },
    },
    {
      id: 'tr_ne_snow_outpost',
      name: '东北雪麓断隘营',
      anchor: { x: 27600, y: 4850 },
      radius: 620,
      beacons: [
        { type: 'red_banner', dx: -135, dy: -115 },
        { type: 'warm_brazier', dx: 95, dy: -20 },
      ],
      scene: {
        routine: 'camp_patrol',
        overhearLines: [
          ['tr_ne_1', '西边那条刀锋雪岭把东北雪麓隔得死死的，总坛北翼唯有长索能过。'],
          ['tr_ne_2', '守好这处雪麓营，提防沈孤鸿那边有变！'],
        ],
      },
      approaches: ['drum_shatter_break', 'corner_ambush', 'oil_jar_detonate'],
      props: [
        { id: 'tr_ne_wall_w', type: 'ruined_wall', dx: -155, dy: -65, w: 145, h: 40 },
        { id: 'tr_ne_wall_s', type: 'ruined_wall', dx: 85, dy: 155, w: 150, h: 38 },
        { id: 'tr_ne_drum', type: 'war_drum', dx: -15, dy: -85 },
        { id: 'tr_ne_rack', type: 'weapon_rack', dx: 165, dy: 85 },
        { id: 'tr_ne_pillar', type: 'pillar', dx: 65, dy: 15 },
        { id: 'tr_ne_oil', type: 'oil_jar', dx: -45, dy: 35 },
        { id: 'tr_ne_reeds', type: 'reed_patch', dx: -185, dy: 95, rx: 130, ry: 60 },
      ],
      enemies: [
        { id: 'tr_ne_1', archetype: 'shieldman', faction: 'cliff', name: '雪麓铁盾卫', dx: 75, dy: -30, patrolOffsets: [[75, -30], [140, 15]] },
        { id: 'tr_ne_2', archetype: 'spearman', faction: 'cliff', name: '北麓执枪卒', dx: -35, dy: -55, patrolOffsets: [[-35, -55], [-110, -20]] },
        { id: 'tr_ne_3', archetype: 'archer', faction: 'cliff', name: '雪麓劲弓', dx: 165, dy: -95, patrolOffsets: [[165, -95], [120, -55]] },
        { id: 'tr_ne_4', archetype: 'raider', faction: 'cliff', name: '雪崖巡刀', dx: -85, dy: 85, patrolOffsets: [[-85, 85], [15, 105]] },
      ],
      aftermath: {
        clearFact: 'poi_tr_ne_snow_outpost_cleared',
      },
    },
    {
      id: 'tr_sw_shoal_watch',
      name: '西南沙洲河湾哨',
      anchor: { x: 3650, y: 14650 },
      radius: 620,
      beacons: [
        { type: 'white_smoke', dx: 95, dy: -85, height: 240 },
        { type: 'patrol_lantern', dx: -95, dy: 45 },
      ],
      scene: {
        routine: 'searching_refugees',
        overhearLines: [
          ['tr_sw_1', '西风沙口顺着西南沙洲缓坡下来，正好撞进咱们河湾哨口。'],
          ['tr_sw_2', '河床那边刚派了人搜捕流民，咱俩守好这口沙洲别放走漏网的。'],
        ],
      },
      approaches: ['reed_stealth_tail', 'oil_jar_detonate', 'smoke_stealth_bypass'],
      props: [
        { id: 'tr_sw_cart', type: 'cart_wreck', dx: -115, dy: -45 },
        { id: 'tr_sw_wall_s', type: 'ruined_wall', dx: 85, dy: 145, w: 145, h: 36 },
        { id: 'tr_sw_drum', type: 'war_drum', dx: 45, dy: -95 },
        { id: 'tr_sw_rack', type: 'weapon_rack', dx: -165, dy: 95 },
        { id: 'tr_sw_oil', type: 'oil_jar', dx: 15, dy: 20 },
        { id: 'tr_sw_reeds1', type: 'reed_patch', dx: -195, dy: 15, rx: 140, ry: 64 },
        { id: 'tr_sw_reeds2', type: 'reed_patch', dx: 165, dy: 55, rx: 130, ry: 60 },
      ],
      enemies: [
        { id: 'tr_sw_1', archetype: 'raider', faction: 'river', name: '沙洲刀手', dx: -45, dy: 55, patrolOffsets: [[-45, 55], [55, 85]] },
        { id: 'tr_sw_2', archetype: 'spearman', faction: 'river', name: '河湾长矛卒', dx: 75, dy: -45, patrolOffsets: [[75, -45], [-25, -35]] },
        { id: 'tr_sw_3', archetype: 'archer', faction: 'river', name: '沙堤伏弓', dx: 155, dy: -85, patrolOffsets: [[155, -85], [115, -30]] },
        { id: 'tr_sw_4', archetype: 'bomber', faction: 'river', name: '河湾火雷手', dx: -105, dy: -85, patrolOffsets: [[-105, -85], [-35, -105]] },
      ],
      aftermath: {
        clearFact: 'poi_tr_sw_shoal_watch_cleared',
      },
    },
    {
      id: 'tr_se_watergate_post',
      name: '东南水门南翼守哨',
      anchor: { x: 28150, y: 13650 },
      radius: 660,
      beacons: [
        { type: 'red_banner', dx: -155, dy: -125 },
        { type: 'patrol_lantern', dx: 135, dy: -45 },
      ],
      scene: {
        routine: 'camp_patrol',
        overhearLines: [
          ['tr_se_1', '下面就是枯河暗渠检修东口，再往北爬上南翼阶就能摸进凉州总坛偏院！'],
          ['tr_se_2', '若是赤苇放水淹了火药库，总坛南墙的火箭可就全哑火了……'],
        ],
      },
      approaches: ['high_ground_plunge', 'drum_shatter_break', 'dart_break_lantern_drum', 'oil_jar_detonate'],
      props: [
        // 北侧微高台俯瞰哨（L1.56，顺西侧石阶潜行登台，居高触发天降暗杀！）
        { id: 'tr_se_terrace_wall', type: 'ruined_wall', dx: -125, dy: -355, w: 118, h: 34 },
        { id: 'tr_se_terrace_reeds', type: 'reed_patch', dx: -5, dy: -305, rx: 112, ry: 46 },
        { id: 'tr_se_terrace_lan', type: 'stone_lantern', dx: 85, dy: -325 },
        // 南翼关口：战鼓、残墙、兵架、石柱、黑油坛与苇丛
        { id: 'tr_se_wall_w', type: 'ruined_wall', dx: -175, dy: -65, w: 150, h: 40 },
        { id: 'tr_se_wall_s', type: 'ruined_wall', dx: 95, dy: 165, w: 155, h: 38 },
        { id: 'tr_se_drum', type: 'war_drum', dx: -15, dy: -85 },
        { id: 'tr_se_rack', type: 'weapon_rack', dx: 185, dy: 105 },
        { id: 'tr_se_pillar', type: 'pillar', dx: 75, dy: 25 },
        { id: 'tr_se_oil', type: 'oil_jar', dx: -45, dy: 35 },
        { id: 'tr_se_reeds', type: 'reed_patch', dx: -205, dy: 105, rx: 140, ry: 64 },
      ],
      enemies: [
        { id: 'tr_se_1', archetype: 'shieldman', faction: 'citadel', name: '南翼玄盾卫', dx: 85, dy: -25, patrolOffsets: [[85, -25], [155, 20]] },
        { id: 'tr_se_2', archetype: 'hookman', faction: 'citadel', name: '水门提灯钩客', dx: -35, dy: -55, patrolOffsets: [[-35, -55], [-125, -20]] },
        { id: 'tr_se_3', archetype: 'spearman', faction: 'citadel', name: '南翼执枪卒', dx: -85, dy: 85, patrolOffsets: [[-85, 85], [20, 105]] },
        { id: 'tr_se_4', archetype: 'archer', faction: 'citadel', name: '水门哨弓', dx: 175, dy: -95, patrolOffsets: [[175, -95], [125, -50]] },
      ],
      aftermath: {
        clearFact: 'poi_tr_se_watergate_cleared',
      },
    },
  ],

  // === 7 处轻量探索目标（累计 2 名外围守卫）===
  microbeats: [
    {
      id: 'mb_tr_nw_ford',
      name: '西北河源浅滩古渡',
      anchor: { x: 3550, y: 3550 },
      beacons: [{ type: 'patrol_lantern', dx: 15, dy: -25 }],
      props: [
        { id: 'tr_mb1_wall', type: 'ruined_wall', dx: -35, dy: -45, w: 120, h: 34 },
        { id: 'tr_mb1_reeds', type: 'reed_patch', dx: 95, dy: 45, rx: 110, ry: 50 },
        { id: 'tr_mb1_wine', type: 'wine_jar', dx: -75, dy: 30 },
      ],
      enemies: [
        { id: 'tr_mb1_guard', archetype: 'raider', faction: 'west', name: '河源游哨', dx: 45, dy: 10, patrolOffsets: [[45, 10], [-25, 45]] },
      ],
    },
    {
      id: 'mb_tr_nw_shrine',
      name: '河源界石旧龛',
      anchor: { x: 3600, y: 6850 },
      beacons: [{ type: 'warm_brazier', dx: 0, dy: -15 }],
      props: [
        { id: 'tr_mb2_lan', type: 'stone_lantern', dx: -45, dy: -20 },
        { id: 'tr_mb2_pine', type: 'pine_tree', dx: 95, dy: -55, scale: 1.1 },
        {
          id: 'tr_mb2_note',
          type: 'story_spot',
          dx: 0,
          dy: 0,
          title: '西北河源界碑',
          lines: [
            '「南连西风沙口，北通北荒残碑林。昔年商队避东关重税，常由此缓坡绕入雪岭。」',
          ],
        },
      ],
      enemies: [],
    },
    {
      id: 'mb_tr_ne_watch',
      name: '东北雪麓望台',
      anchor: { x: 28200, y: 3650 },
      beacons: [{ type: 'red_banner', dx: -25, dy: -45 }],
      props: [
        { id: 'tr_mb3_rock', type: 'rock', dx: -75, dy: -25, scale: 1.15 },
        { id: 'tr_mb3_rack', type: 'weapon_rack', dx: 65, dy: -15 },
        { id: 'tr_mb3_braz', type: 'brazier_stand', dx: -15, dy: 35 },
      ],
      enemies: [
        { id: 'tr_mb3_guard', archetype: 'archer', faction: 'cliff', name: '雪麓瞭望弓手', dx: 40, dy: 25, patrolOffsets: [[40, 25], [-35, 50]] },
      ],
    },
    {
      id: 'mb_tr_ne_wing_stele',
      name: '北翼绝壁断碑',
      anchor: { x: 27100, y: 6850 },
      beacons: [{ type: 'warm_brazier', dx: 20, dy: -20 }],
      props: [
        { id: 'tr_mb4_pillar', type: 'pillar', dx: -45, dy: -25 },
        { id: 'tr_mb4_pine', type: 'pine_tree', dx: 95, dy: -45, scale: 1.05 },
        {
          id: 'tr_mb4_note',
          type: 'story_spot',
          dx: 0,
          dy: 0,
          title: '北翼索桥旧记',
          lines: [
            '「西崖千丈刀锋岭隔断雪麓与总坛北翼。唯有绝壁剑冢放索，方可凌空直落北翼垛口。」',
          ],
        },
      ],
      enemies: [],
    },
    {
      id: 'mb_tr_sw_driftwood',
      name: '西南冲积沉木滩',
      anchor: { x: 2950, y: 13850 },
      beacons: [{ type: 'white_smoke', dx: -15, dy: -20, height: 180 }],
      props: [
        { id: 'tr_mb5_tree', type: 'dead_tree', dx: -65, dy: -25, scale: 1.05 },
        { id: 'tr_mb5_wine', type: 'wine_jar', dx: 45, dy: 20 },
        { id: 'tr_mb5_reeds', type: 'reed_patch', dx: 85, dy: -35, rx: 115, ry: 52 },
      ],
      enemies: [],
    },
    {
      id: 'mb_tr_sw_sandbar',
      name: '西南沙洲残车补给点',
      anchor: { x: 3450, y: 16050 },
      beacons: [{ type: 'patrol_lantern', dx: 25, dy: -25 }],
      props: [
        { id: 'tr_mb6_cart', type: 'cart_wreck', dx: -25, dy: 0 },
        { id: 'tr_mb6_rack', type: 'weapon_rack', dx: 75, dy: -15 },
        {
          id: 'tr_mb6_note',
          type: 'story_spot',
          dx: 20,
          dy: 35,
          title: '沙洲弃车字条',
          lines: [
            '「古河床东行可至无灯水闸；若见红布枯井，井下埋着昔年沉沙谷失踪同袍的旧牌。」',
          ],
        },
      ],
      enemies: [],
    },
    {
      id: 'mb_tr_se_east_bank',
      name: '东南水门苇岸',
      anchor: { x: 28450, y: 14750 },
      beacons: [{ type: 'warm_brazier', dx: 0, dy: -15 }],
      props: [
        { id: 'tr_mb7_braz', type: 'brazier_stand', dx: 0, dy: -15 },
        { id: 'tr_mb7_reeds', type: 'reed_patch', dx: -95, dy: 45, rx: 120, ry: 54 },
        { id: 'tr_mb7_rock', type: 'rock', dx: 95, dy: -35, scale: 1.15 },
        {
          id: 'tr_mb7_note',
          type: 'story_spot',
          dx: 35,
          dy: 20,
          title: '南翼水门暗记',
          lines: [
            '「沿东南石阶北行可绕过东线铁闸，直入凉州总坛偏院残火；但未启检修东口前，暗渠仍闭。」',
          ],
        },
      ],
      enemies: [],
    },
  ],
});
