// Phase 4 · 流域 5：东关古道 · 焚粮荒营 · 铁闸关（真实 32,000 × 19,000 连续大陆坐标）
// 配额严格对齐执行方案 §5.2：
// - 1 处独立营火：camp_burnt_camp (20200, 9500)
// - 5 处四问精雕据点（含铁闸关严拓主防线，每处具备信标、生态对白、>=2 种解法、战后变化）
// - 7 处轻量探索目标（含残锋碑 scar_iron_breaker 与假粮袋调查引子 found_red_sand_sacks）
// - 1 处室内门户：焚粮地下官仓 portal_granary_entry (20900, 9200) -> cave_burnt_granary（含官仓朱印原账、古剑魄与 clasp_iaido）
// - 50 名常驻敌兵 + 1 名首领（镇关铁壁 · 严拓）

export const EAST_ROAD_REGION_SPEC = Object.freeze({
  id: 'east_road',
  name: '东关古道 · 焚粮营 · 铁闸关',
  subTitle: '焦土火沟 · 重甲镇关',
  campfireIds: ['camp_burnt_camp'],

  landmarks: [
    {
      id: 'er_granary_portal_node',
      name: '焚粮地下官仓入口',
      anchor: { x: 20900, y: 9200 },
      beacons: [
        { type: 'black_smoke', dx: -95, dy: -55, height: 340 },
        { type: 'patrol_lantern', dx: 65, dy: -35 },
      ],
      props: [
        {
          id: 'portal_burnt_granary_gate',
          type: 'portal',
          caveId: 'cave_burnt_granary',
          portalId: 'granary_entry',
          dx: 0,
          dy: 0,
          label: '撬开焦木地窖铁门 · 潜入「焚粮地下官仓」（室内）',
        },
        {
          id: 'er_granary_wall_l',
          type: 'ruined_wall',
          dx: -120,
          dy: -55,
          w: 110,
          h: 34,
        },
        {
          id: 'er_granary_brazier',
          type: 'brazier_stand',
          dx: 85,
          dy: 20,
        },
        {
          id: 'er_granary_sign',
          type: 'story_spot',
          dx: -110,
          dy: 55,
          factKey: 'found_red_sand_sacks',
          title: '半焚赈粮袋（赤沙伪米）',
          lines: [
            '焦黑麻袋被刀划开一角，漏出的根本不是官仓陈米，而是掺了碎砾的凉州红沙。',
            '袋口火漆尚留半枚「度支官仓」残印——真正的赈灾官米与原始账册，极可能藏在北侧焦木地窖下的地下官仓之中！',
          ],
        },
      ],
      enemies: [],
    },
    {
      id: 'er_dry_well_east_landmark',
      name: '南崖枯井暗道砖缝',
      anchor: { x: 17600, y: 10850 },
      beacons: [{ type: 'warm_brazier', dx: 0, dy: -18 }],
      props: [
        {
          id: 'portal_dry_well_east_gate',
          type: 'portal',
          caveId: 'cave_dry_well_crypt',
          portalId: 'east_tunnel_exit',
          requiresFact: 'cave_wall_well_east_broken',
          dx: 0,
          dy: 0,
          label: '钻入南崖枯井暗道（直返干涸古河床）',
        },
        { id: 'er_well_rock', type: 'rock', dx: -85, dy: -30, scale: 1.1 },
      ],
      enemies: [],
    },
  ],

  // === 5 处四问精雕据点 ===
  strongholds: [
    {
      id: 'er_post_checkpoint',
      name: '东关税卡哨所',
      anchor: { x: 17600, y: 9550 },
      radius: 640,
      beacons: [
        { type: 'red_banner', dx: -145, dy: -115 },
        { type: 'patrol_lantern', dx: 135, dy: -80 },
      ],
      scene: {
        routine: 'camp_patrol',
        overhearLines: [
          ['er_chk_1', '东桥那边居然放下来了？听说裴百户败在一个黑斗笠手里！'],
          ['er_chk_2', '严将军下了死令，谁放无路引的人进焚粮营，立斩不赦！'],
        ],
      },
      approaches: ['reed_stealth_flank', 'oil_jar_chain', 'frontal_clash'],
      props: [
        { id: 'er_chk_tower', type: 'watchtower', dx: 210, dy: -175 },
        { id: 'er_chk_wall_n', type: 'ruined_wall', dx: -40, dy: -160, w: 155, h: 36 },
        { id: 'er_chk_wall_s', type: 'ruined_wall', dx: 45, dy: 165, w: 155, h: 36 },
        { id: 'er_chk_bar1', type: 'barricade', dx: -110, dy: -45 },
        { id: 'er_chk_bar2', type: 'barricade', dx: -110, dy: 70 },
        { id: 'er_chk_oil1', type: 'oil_jar', dx: 15, dy: -25 },
        { id: 'er_chk_oil2', type: 'oil_jar', dx: 135, dy: 45 },
        { id: 'er_chk_pillar', type: 'pillar', dx: -20, dy: 95 },
        { id: 'er_chk_reeds', type: 'reed_patch', dx: -230, dy: 155, rx: 145, ry: 68 },
        { id: 'er_chk_rack', type: 'weapon_rack', dx: 110, dy: -120 },
      ],
      enemies: [
        { id: 'er_chk_1', archetype: 'spearman', faction: 'east', name: '东关税卡矛兵', dx: -55, dy: -25, patrolOffsets: [[-55, -25], [65, 25]] },
        { id: 'er_chk_2', archetype: 'raider', faction: 'east', name: '东关刀卒', dx: 75, dy: 65, patrolOffsets: [[75, 65], [-35, 95]] },
        { id: 'er_chk_3', archetype: 'archer', faction: 'east', name: '哨楼弓手', dx: 185, dy: -120, patrolOffsets: [[185, -120], [150, -70]] },
        { id: 'er_chk_4', archetype: 'shieldman', faction: 'east', name: '关道盾卫', dx: 25, dy: -90, patrolOffsets: [[25, -90], [115, -45]] },
        { id: 'er_chk_5', archetype: 'hookman', faction: 'east', name: '税卡提灯钩客', dx: -165, dy: -120, patrolOffsets: [[-165, -120], [-75, -110]] },
        { id: 'er_chk_6', archetype: 'spearman', faction: 'east', name: '南墙枪卒', dx: 155, dy: 135, patrolOffsets: [[155, 135], [60, 145]] },
        { id: 'er_chk_7', archetype: 'archer', faction: 'east', name: '东侧伏弓', dx: 270, dy: 30, patrolOffsets: [[270, 30], [240, 90]] },
        { id: 'er_chk_8', archetype: 'bomber', faction: 'east', name: '火雷哨兵', dx: 130, dy: -10, patrolOffsets: [[130, -10], [80, 30]] },
      ],
      aftermath: {
        clearFact: 'poi_er_post_checkpoint_cleared',
      },
    },
    {
      id: 'er_north_supply_depot',
      name: '焦土北转运栈',
      anchor: { x: 18850, y: 8820 },
      radius: 640,
      beacons: [
        { type: 'black_smoke', dx: 35, dy: -95, height: 300 },
        { type: 'red_banner', dx: -155, dy: -85 },
      ],
      scene: {
        routine: 'guarding_grain',
        overhearLines: [
          ['er_nsd_1', '把这几车红沙袋赶紧点着！大都督说天亮前不许留半粒痕迹。'],
          ['er_nsd_2', '可真米账册听说还锁在东南边地下官仓里，严将军自己都不敢碰……'],
        ],
      },
      approaches: ['oil_trench_detonate', 'north_stealth_bypass', 'frontal_assault'],
      props: [
        { id: 'er_nsd_cart1', type: 'cart_wreck', dx: -65, dy: 35 },
        { id: 'er_nsd_cart2', type: 'cart_wreck', dx: 130, dy: -45 },
        { id: 'er_nsd_wall', type: 'ruined_wall', dx: 20, dy: -155, w: 170, h: 36 },
        { id: 'er_nsd_oil1', type: 'oil_jar', dx: -15, dy: -20 },
        { id: 'er_nsd_oil2', type: 'oil_jar', dx: 95, dy: 35 },
        { id: 'er_nsd_oil3', type: 'oil_jar', dx: -120, dy: 80 },
        { id: 'er_nsd_braz', type: 'brazier_stand', dx: 55, dy: -85 },
        { id: 'er_nsd_pillar', type: 'pillar', dx: -145, dy: -30 },
        { id: 'er_nsd_reeds', type: 'reed_patch', dx: -245, dy: -120, rx: 140, ry: 64 },
        {
          id: 'er_nsd_grain_clue',
          type: 'story_spot',
          dx: -55,
          dy: 85,
          factKey: 'found_red_sand_sacks',
          title: '转运栈焚毁粮车',
          lines: [
            '焦土车辙间散落着数袋被仓促劈开的赈灾麻袋，里面灌满赤红细沙。',
            '押运兵临走留下的火漆木牌写着：「真米已入东营地下官仓，严禁外卒近前」。',
          ],
        },
      ],
      enemies: [
        { id: 'er_nsd_1', archetype: 'bomber', faction: 'east', name: '焚粮火雷手', dx: 25, dy: -35, patrolOffsets: [[25, -35], [110, 20]] },
        { id: 'er_nsd_2', archetype: 'shieldman', faction: 'east', name: '转运铁盾兵', dx: -85, dy: -15, patrolOffsets: [[-85, -15], [-20, 40]] },
        { id: 'er_nsd_3', archetype: 'shieldman', faction: 'east', name: '转运重盾卫', dx: 140, dy: 65, patrolOffsets: [[140, 65], [40, 95]] },
        { id: 'er_nsd_4', archetype: 'archer', faction: 'east', name: '栈墙弓兵', dx: 185, dy: -105, patrolOffsets: [[185, -105], [115, -110]] },
        { id: 'er_nsd_5', archetype: 'spearman', faction: 'east', name: '北栈长枪卒', dx: -165, dy: 95, patrolOffsets: [[-165, 95], [-90, 125]] },
        { id: 'er_nsd_6', archetype: 'raider', faction: 'east', name: '焦土巡卒', dx: 245, dy: 15, patrolOffsets: [[245, 15], [180, 55]] },
        { id: 'er_nsd_7', archetype: 'bomber', faction: 'east', name: '赤硝掷雷卒', dx: -25, dy: -110, patrolOffsets: [[-25, -110], [65, -95]] },
        { id: 'er_nsd_8', archetype: 'shieldman', faction: 'east', name: '护仓重盾卒', dx: 115, dy: -15, patrolOffsets: [[115, -15], [55, 25]] },
      ],
      aftermath: {
        clearFact: 'poi_er_north_supply_cleared',
      },
    },
    {
      id: 'er_south_oil_trench',
      name: '东关南火油沟防线',
      anchor: { x: 18950, y: 10420 },
      radius: 660,
      beacons: [
        { type: 'black_smoke', dx: 110, dy: -45, height: 320 },
        { type: 'patrol_lantern', dx: -140, dy: -60 },
      ],
      scene: {
        routine: 'patrolling_oil_trench',
        overhearLines: [
          ['er_oil_1', '小心脚下黑油坛！风口朝东，点着一坛能烧穿半道营盘。'],
          ['er_oil_2', '南边古河床那伙流民万一摸上来，正好用黑火雷把坡口封死！'],
        ],
      },
      approaches: ['high_ground_plunge', 'chain_oil_explosion', 'pillar_charge_stun', 'frontal_duel'],
      props: [
        // P3 北侧瞭望焦台（L1.56，顺西侧石阶潜行登台，居高俯瞰双火油沟与战鼓！）
        { id: 'er_oil_terrace_wall', type: 'ruined_wall', dx: -110, dy: -345, w: 112, h: 32 },
        { id: 'er_oil_terrace_reeds', type: 'reed_patch', dx: 0, dy: -305, rx: 108, ry: 44 },
        { id: 'er_oil_terrace_lan', type: 'stone_lantern', dx: 82, dy: -320 },
        { id: 'er_oil_bar1', type: 'barricade', dx: -135, dy: -60 },
        { id: 'er_oil_bar2', type: 'barricade', dx: 120, dy: 80 },
        { id: 'er_oil_jar1', type: 'oil_jar', dx: -55, dy: -10 },
        { id: 'er_oil_jar2', type: 'oil_jar', dx: 30, dy: 15 },
        { id: 'er_oil_jar3', type: 'oil_jar', dx: 115, dy: -15 },
        { id: 'er_oil_jar4', type: 'oil_jar', dx: -10, dy: 110 },
        { id: 'er_oil_p1', type: 'pillar', dx: -95, dy: 85 },
        { id: 'er_oil_p2', type: 'pillar', dx: 165, dy: -85 },
        { id: 'er_oil_drum', type: 'war_drum', dx: 45, dy: -125 },
        { id: 'er_oil_reeds', type: 'reed_patch', dx: -245, dy: 135, rx: 145, ry: 68 },
      ],
      enemies: [
        { id: 'er_oil_1', archetype: 'bomber', faction: 'east', name: '油沟火雷手', dx: -25, dy: -20, patrolOffsets: [[-25, -20], [65, 25]] },
        { id: 'er_oil_2', archetype: 'shieldman', faction: 'east', name: '焦壕盾卫', dx: 85, dy: -40, patrolOffsets: [[85, -40], [15, -70]] },
        { id: 'er_oil_3', archetype: 'spearman', faction: 'east', name: '壕沿枪卒', dx: -115, dy: 45, patrolOffsets: [[-115, 45], [-20, 95]] },
        { id: 'er_oil_4', archetype: 'archer', faction: 'east', name: '火壕哨弓', dx: 205, dy: -55, patrolOffsets: [[205, -55], [170, 20]] },
        { id: 'er_oil_5', archetype: 'raider', faction: 'east', name: '焚营悍卒', dx: 55, dy: 115, patrolOffsets: [[55, 115], [155, 105]] },
        { id: 'er_oil_6', archetype: 'bomber', faction: 'east', name: '赤硝炮手', dx: 145, dy: 45, patrolOffsets: [[145, 45], [85, 85]] },
        { id: 'er_oil_7', archetype: 'spearman', faction: 'east', name: '南坡长矛卒', dx: -185, dy: -115, patrolOffsets: [[-185, -115], [-95, -95]] },
        { id: 'er_oil_8', archetype: 'raider', faction: 'east', name: '油槽刀客', dx: 10, dy: -125, patrolOffsets: [[10, -125], [105, -105]] },
        { id: 'er_oil_9', archetype: 'archer', faction: 'east', name: '南侧暗弓', dx: -155, dy: 155, patrolOffsets: [[-155, 155], [-65, 165]] },
      ],
      aftermath: {
        clearFact: 'poi_er_south_oil_trench_cleared',
      },
    },
    {
      id: 'er_burnt_granary_yard',
      name: '焚粮荒营主场',
      anchor: { x: 21250, y: 9880 },
      radius: 680,
      beacons: [
        { type: 'black_smoke', dx: -80, dy: -90, height: 380 },
        { type: 'red_banner', dx: 170, dy: -120 },
      ],
      scene: {
        routine: 'burning_granary',
        overhearLines: [
          ['er_bgy_1', '把最后两车假粮也推去烧了，北边地下官仓的铁锁千万看紧！'],
          ['er_bgy_2', '严将军虽不痛快，可东边铁闸关一日未破，谁也别想活着见到谢大都督！'],
        ],
      },
      approaches: ['high_ground_plunge', 'bat_bomb_shatter_shield', 'stealth_north_to_vault', 'frontal_brawl'],
      props: [
        // P3 北眺焦台（L1.56，顺西侧石阶潜行登台，居高俯瞰焚粮荒营主场！）
        { id: 'er_bgy_terrace_wall', type: 'ruined_wall', dx: -115, dy: -355, w: 114, h: 32 },
        { id: 'er_bgy_terrace_reeds', type: 'reed_patch', dx: 0, dy: -315, rx: 108, ry: 44 },
        { id: 'er_bgy_terrace_lan', type: 'stone_lantern', dx: 85, dy: -330 },
        { id: 'er_bgy_tower', type: 'watchtower', dx: 235, dy: -155 },
        { id: 'er_bgy_wall1', type: 'ruined_wall', dx: -135, dy: -150, w: 165, h: 36 },
        { id: 'er_bgy_wall2', type: 'ruined_wall', dx: 70, dy: 175, w: 170, h: 36 },
        { id: 'er_bgy_cart', type: 'cart_wreck', dx: -95, dy: 45 },
        { id: 'er_bgy_oil1', type: 'oil_jar', dx: -20, dy: -20 },
        { id: 'er_bgy_oil2', type: 'oil_jar', dx: 120, dy: 25 },
        { id: 'er_bgy_oil3', type: 'oil_jar', dx: -140, dy: 115 },
        { id: 'er_bgy_p1', type: 'pillar', dx: 45, dy: -95 },
        { id: 'er_bgy_p2', type: 'pillar', dx: -45, dy: 115 },
        { id: 'er_bgy_rack', type: 'weapon_rack', dx: 185, dy: 110 },
        { id: 'er_bgy_braz', type: 'brazier_stand', dx: -165, dy: -45 },
      ],
      enemies: [
        { id: 'er_bgy_1', archetype: 'shieldman', faction: 'east', name: '焚营玄铁盾卫', dx: -35, dy: -20, patrolOffsets: [[-35, -20], [55, 25]] },
        { id: 'er_bgy_2', archetype: 'bomber', faction: 'east', name: '焚粮裂雷手', dx: 95, dy: -45, patrolOffsets: [[95, -45], [145, 25]] },
        { id: 'er_bgy_3', archetype: 'spearman', faction: 'east', name: '官仓枪队长', dx: -115, dy: 70, patrolOffsets: [[-115, 70], [-20, 95]] },
        { id: 'er_bgy_4', archetype: 'archer', faction: 'east', name: '荒营哨弓', dx: 205, dy: -95, patrolOffsets: [[205, -95], [160, -30]] },
        { id: 'er_bgy_5', archetype: 'monolith', faction: 'east', name: '焚粮负碑力士', dx: 35, dy: 95, patrolOffsets: [[35, 95], [135, 110]] },
        { id: 'er_bgy_6', archetype: 'hookman', faction: 'east', name: '黑钩缉捕', dx: -175, dy: -30, patrolOffsets: [[-175, -30], [-95, -75]] },
        { id: 'er_bgy_7', archetype: 'shieldman', faction: 'east', name: '东栅盾卒', dx: 165, dy: 65, patrolOffsets: [[165, 65], [95, 95]] },
        { id: 'er_bgy_8', archetype: 'bomber', faction: 'east', name: '南墙火雷兵', dx: -65, dy: 155, patrolOffsets: [[-65, 155], [25, 145]] },
        { id: 'er_bgy_9', archetype: 'archer', faction: 'east', name: '焦棚弓卒', dx: -215, dy: 95, patrolOffsets: [[-215, 95], [-165, 145]] },
        { id: 'er_bgy_10', archetype: 'raider', faction: 'east', name: '焚营亲卒', dx: 95, dy: -125, patrolOffsets: [[95, -125], [10, -110]] },
      ],
      aftermath: {
        clearFact: 'poi_er_burnt_granary_cleared',
      },
    },
    {
      id: 'er_iron_gate_fort',
      name: '铁闸关 · 镇关铁壁',
      anchor: { x: 23700, y: 9600 },
      radius: 760,
      beacons: [
        { type: 'red_banner', dx: -220, dy: -180 },
        { type: 'red_banner', dx: 220, dy: -180 },
        { type: 'black_smoke', dx: 0, dy: -220, height: 400 },
      ],
      scene: {
        routine: 'boss_iron_gate',
        overhearLines: [
          ['er_ig_1', '玄铁盾阵封死铁闸！没有大都督手令，插翅难飞百级玄石阶！'],
          ['er_ig_2', '嘘……严将军昨夜独自看过那本残账，脸色难看得很……'],
        ],
      },
      approaches: ['bat_bomb_break_yantuo_shield', 'pillar_clash_counter', 'oil_ignition_break'],
      props: [
        { id: 'er_ig_tower_n', type: 'watchtower', dx: 255, dy: -205 },
        { id: 'er_ig_tower_s', type: 'watchtower', dx: 255, dy: 205 },
        { id: 'er_ig_wall_n', type: 'ruined_wall', dx: -80, dy: -215, w: 190, h: 40 },
        { id: 'er_ig_wall_s', type: 'ruined_wall', dx: -80, dy: 215, w: 190, h: 40 },
        { id: 'er_ig_drum', type: 'war_drum', dx: 95, dy: -165 },
        { id: 'er_ig_p1', type: 'pillar', dx: -125, dy: -95 },
        { id: 'er_ig_p2', type: 'pillar', dx: -125, dy: 95 },
        { id: 'er_ig_p3', type: 'pillar', dx: 115, dy: 115 },
        { id: 'er_ig_oil1', type: 'oil_jar', dx: -45, dy: -135 },
        { id: 'er_ig_oil2', type: 'oil_jar', dx: -45, dy: 135 },
        { id: 'er_ig_braz1', type: 'brazier_stand', dx: -235, dy: -115 },
        { id: 'er_ig_braz2', type: 'brazier_stand', dx: -235, dy: 115 },
        { id: 'er_ig_rack', type: 'weapon_rack', dx: 185, dy: -110 },
      ],
      enemies: [
        { id: 'er_ig_1', archetype: 'shieldman', faction: 'east', name: '铁闸重盾卫', dx: -230, dy: -65, patrolOffsets: [[-230, -65], [-170, -35]] },
        { id: 'er_ig_2', archetype: 'shieldman', faction: 'east', name: '铁闸重盾卫', dx: -230, dy: 65, patrolOffsets: [[-230, 65], [-170, 35]] },
        { id: 'er_ig_3', archetype: 'bomber', faction: 'east', name: '关门裂雷手', dx: -165, dy: -145, patrolOffsets: [[-165, -145], [-95, -130]] },
        { id: 'er_ig_4', archetype: 'bomber', faction: 'east', name: '关门火雷卒', dx: -165, dy: 145, patrolOffsets: [[-165, 145], [-95, 130]] },
        { id: 'er_ig_5', archetype: 'archer', faction: 'east', name: '北箭楼弓手', dx: 215, dy: -145, patrolOffsets: [[215, -145], [165, -110]] },
        { id: 'er_ig_6', archetype: 'archer', faction: 'east', name: '南箭楼弓手', dx: 215, dy: 145, patrolOffsets: [[215, 145], [165, 110]] },
        { id: 'er_ig_7', archetype: 'spearman', faction: 'east', name: '铁闸亲卫枪兵', dx: -75, dy: -115, patrolOffsets: [[-75, -115], [15, -105]] },
        { id: 'er_ig_8', archetype: 'spearman', faction: 'east', name: '铁闸亲卫枪兵', dx: -75, dy: 115, patrolOffsets: [[-75, 115], [15, 105]] },
        {
          id: 'boss_yantuo',
          archetype: 'yantuo',
          faction: 'east',
          isBoss: true,
          name: '镇关铁壁 · 严拓',
          shortName: '严拓',
          dx: 120,
          dy: 0,
          aggroX: 23320,
          patrolOffsets: [[120, 0]],
        },
      ],
      aftermath: {
        clearFact: 'poi_er_iron_gate_resolved',
      },
    },
  ],

  // === 7 处轻量探索目标 ===
  microbeats: [
    {
      id: 'mb_er_east_bridge_descent',
      name: '东桥盘山石驿',
      anchor: { x: 16720, y: 9580 },
      beacons: [{ type: 'patrol_lantern', dx: 45, dy: -55 }],
      props: [
        { id: 'er_mb1_pine', type: 'pine_tree', dx: -85, dy: -115, scale: 1.15 },
        { id: 'er_mb1_rock', type: 'rock', dx: 95, dy: 85, scale: 1.15 },
        {
          id: 'er_mb1_stele',
          type: 'story_spot',
          dx: 35,
          dy: -75,
          title: '东关驿道界碑',
          lines: [
            '「自此东行八里，历焚粮荒营、铁闸关、百级玄石阶，直抵凉州镇抚总坛。」',
            '「碑身被人以焦炭涂改：假粮充沙，官仓在北。」',
          ],
        },
      ],
      enemies: [
        { id: 'er_mb1_scout', archetype: 'raider', faction: 'east', name: '驿道斥候', dx: 110, dy: 20, patrolOffsets: [[110, 20], [20, 55]] },
      ],
    },
    {
      id: 'mb_er_iron_breaker_scar',
      name: '断关残锋石碑',
      anchor: { x: 18050, y: 8680 },
      beacons: [{ type: 'red_banner', dx: -75, dy: -45 }],
      props: [
        { id: 'er_mb2_pine', type: 'pine_tree', dx: -115, dy: -85, scale: 1.2 },
        { id: 'er_mb2_rock', type: 'rock', dx: 105, dy: 65, scale: 1.1 },
        {
          id: 'er_mb2_scar',
          type: 'blade_scar',
          scarId: 'scar_iron_breaker',
          dx: 0,
          dy: 0,
          label: '参悟「断铁残锋碑」（蓄力重劈破盾与震荡增幅）',
        },
      ],
      enemies: [
        { id: 'er_mb2_guard', archetype: 'spearman', faction: 'east', name: '残碑巡枪', dx: 95, dy: -20, patrolOffsets: [[95, -20], [15, 75]] },
      ],
    },
    {
      id: 'mb_er_burnt_camp_refuge',
      name: '焚粮营西焦车残迹',
      anchor: { x: 19820, y: 9520 },
      beacons: [{ type: 'white_smoke', dx: -45, dy: -50, height: 220 }],
      props: [
        { id: 'er_mb3_cart', type: 'cart_wreck', dx: -40, dy: 25 },
        { id: 'er_mb3_braz', type: 'brazier_stand', dx: 65, dy: -35 },
        { id: 'er_mb3_tree', type: 'dead_tree', dx: -135, dy: -75, scale: 1.05 },
        {
          id: 'er_mb3_note',
          type: 'story_spot',
          dx: 15,
          dy: 35,
          factKey: 'found_red_sand_sacks',
          title: '焚粮车赤沙残袋',
          lines: [
            '焦黑粮袋裂口中混满暗红沙砾。东侧不远处便是焦土营火，北坡焦木地窖下传出沉闷的铁锁声。',
          ],
        },
      ],
      enemies: [],
    },
    {
      id: 'mb_er_granary_watch',
      name: '官仓东北暗哨',
      anchor: { x: 21580, y: 8740 },
      beacons: [{ type: 'patrol_lantern', dx: -30, dy: -45 }],
      props: [
        { id: 'er_mb4_wall', type: 'ruined_wall', dx: 0, dy: -55, w: 135, h: 34 },
        { id: 'er_mb4_oil', type: 'oil_jar', dx: 70, dy: 15 },
        { id: 'er_mb4_reeds', type: 'reed_patch', dx: -135, dy: 65, rx: 120, ry: 56 },
      ],
      enemies: [
        { id: 'er_mb4_arc', archetype: 'archer', faction: 'east', name: '暗哨弓手', dx: 65, dy: -25, patrolOffsets: [[65, -25], [20, 35]] },
        { id: 'er_mb4_rai', archetype: 'raider', faction: 'east', name: '官仓外哨刀卒', dx: -55, dy: 25, patrolOffsets: [[-55, 25], [35, 55]] },
      ],
    },
    {
      id: 'mb_er_ash_road_shrine',
      name: '铁闸西麓焦道碑',
      anchor: { x: 22480, y: 9580 },
      beacons: [{ type: 'red_banner', dx: 75, dy: -75 }],
      props: [
        { id: 'er_mb5_tree1', type: 'dead_tree', dx: -95, dy: -90, scale: 1.1 },
        { id: 'er_mb5_bar', type: 'barricade', dx: 60, dy: 55 },
        {
          id: 'er_mb5_stele',
          type: 'story_spot',
          dx: -20,
          dy: -65,
          title: '铁闸关军令残碑',
          lines: [
            '「严拓镇守铁闸关：玄铁巨盾刀枪难入，惟借敌阵黑火雷反抽震裂其盾，或以崩山重劈破其架势！」',
          ],
        },
      ],
      enemies: [
        { id: 'er_mb5_bomb', archetype: 'bomber', faction: 'east', name: '关坡掷雷兵', dx: 95, dy: -15, patrolOffsets: [[95, -15], [30, 35]] },
      ],
    },
    {
      id: 'mb_er_iron_north_flank',
      name: '铁闸北翼高岗',
      anchor: { x: 23700, y: 8740 },
      beacons: [{ type: 'red_banner', dx: -55, dy: -45 }],
      props: [
        { id: 'er_mb6_rock', type: 'rock', dx: -85, dy: 40, scale: 1.15 },
        { id: 'er_mb6_oil', type: 'oil_jar', dx: 50, dy: 10 },
        { id: 'er_mb6_pine', type: 'pine_tree', dx: 115, dy: -60, scale: 1.1 },
      ],
      enemies: [
        { id: 'er_mb6_arc', archetype: 'archer', faction: 'east', name: '北岗瞭望弓手', dx: 25, dy: 25, patrolOffsets: [[25, 25], [-45, 55]] },
      ],
    },
    {
      id: 'mb_er_iron_south_flank',
      name: '铁闸南翼军械坪',
      anchor: { x: 23700, y: 10440 },
      beacons: [{ type: 'patrol_lantern', dx: 55, dy: -35 }],
      props: [
        { id: 'er_mb7_rack', type: 'weapon_rack', dx: -45, dy: -20 },
        { id: 'er_mb7_bar', type: 'barricade', dx: 75, dy: 30 },
        {
          id: 'er_mb7_note',
          type: 'story_spot',
          dx: -5,
          dy: 55,
          title: '严拓亲兵私札',
          lines: [
            '「将军虽奉命死守铁闸，却私下扣留了一匣验粮实录。若有人能破其重盾、拿出官仓真账对质，将军未必愿替谢无咎陪葬……」',
          ],
        },
      ],
      enemies: [
        { id: 'er_mb7_shd', archetype: 'shieldman', faction: 'east', name: '南坪守械盾兵', dx: 45, dy: -15, patrolOffsets: [[45, -15], [-35, 35]] },
      ],
    },
  ],
});
