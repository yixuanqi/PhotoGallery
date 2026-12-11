// Phase 5 · 流域 3：北域雪岭（北荒残碑林 · 霜骨绝壁 · 绝壁剑冢）
// 配额严格对齐执行方案 §5.2 与 Phase 4.5 立体纵深标杆：
// - 3 处独立营火：camp_north_steles (11800, 5900)、camp_frost_cliff (15900, 3550)、camp_sword_tomb (21400, 3850)
// - 1 处无缝隐窟：霜崖养伤冰窟 portal_frost_healing_entry (16800, 2950) -> cave_frost_healing（内藏霜壁古剑魄）
// - 1 处通西暗口：portal_west_charcoal_north (8200, 6000) -> cave_west_charcoal（双向联通西风沙口）
// - 6 处四问精雕据点（残碑林校场与霜崖前哨营配 +0.56 层微高台与石阶，全据点配战鼓/兵架/残墙/油坛/苇丛）
// - 12 处轻量探索目标（含官案铁证「北碑流民名录」read_north_stele、故人小林 traveler_xiaolin、残锋 scar_parry_ember）
// - 58 名常驻敌兵（预算 52–64）+ 1 名区域首领「断碑剑宗 · 沈孤鸿」（结盟放北崖长索直抵总坛北翼）

export const NORTH_SNOW_REGION_SPEC = Object.freeze({
  id: 'north_snow',
  name: '北域雪岭',
  subTitle: '残碑 · 霜崖 · 剑冢',
  campfireIds: ['camp_north_steles', 'camp_frost_cliff', 'camp_sword_tomb'],

  landmarks: [
    {
      id: 'ns_charcoal_north_exit',
      name: '西崖暗道北出口',
      anchor: { x: 8200, y: 6000 },
      beacons: [{ type: 'warm_brazier', dx: 0, dy: -20 }],
      props: [
        {
          id: 'portal_west_charcoal_north_gate',
          type: 'portal',
          caveId: 'cave_west_charcoal',
          portalId: 'north_shortcut',
          requiresFact: 'cave_wall_west_north_broken',
          dx: 0,
          dy: 0,
          label: '钻入西崖暗道（直返西风沙口炭窟）',
        },
        { id: 'ns_char_rock', type: 'rock', dx: -95, dy: -45, scale: 1.2 },
        { id: 'ns_char_pine', type: 'pine_tree', dx: 105, dy: -65, scale: 1.1 },
      ],
      enemies: [],
    },
    {
      id: 'ns_frost_cave_node',
      name: '霜崖冰瀑养伤石窟',
      anchor: { x: 16800, y: 2950 },
      beacons: [
        { type: 'warm_brazier', dx: 0, dy: -22 },
        { type: 'white_smoke', dx: 40, dy: -65, height: 220 },
      ],
      props: [
        {
          id: 'portal_frost_healing_gate',
          type: 'portal',
          caveId: 'cave_frost_healing',
          portalId: 'ice_waterfall_exit',
          dx: 0,
          dy: 0,
          label: '穿入「霜崖养伤冰窟」（内藏百日练刀痕与霜壁古剑魄）',
        },
        { id: 'ns_fc_rock_l', type: 'rock', dx: -110, dy: -35, scale: 1.25 },
        { id: 'ns_fc_rock_r', type: 'rock', dx: 115, dy: -25, scale: 1.15 },
        { id: 'ns_fc_braz', type: 'brazier_stand', dx: 68, dy: 24 },
        {
          id: 'ns_fc_sign',
          type: 'story_spot',
          dx: -76,
          dy: 46,
          title: '冰瀑寒潭刻痕',
          lines: [
            '冰瀑帘幕之后隐约透出暖黄药火，岩壁上刻着半截枯松剑印：',
            '「三年前大雪夜，孤鸿于此温药救人，百日后那人执横刀出窟南行。」',
          ],
        },
      ],
      enemies: [],
    },
    {
      id: 'ns_shen_sword_tomb',
      name: '绝壁剑冢 · 沈孤鸿演剑台',
      anchor: { x: 24150, y: 5450 },
      beacons: [
        { type: 'red_banner', dx: -165, dy: -120 },
        { type: 'red_banner', dx: 155, dy: -120 },
        { type: 'warm_brazier', dx: -95, dy: 85 },
      ],
      props: [
        // 彻底废除生硬几何大圆环：改为自然百年古剑劈痕 + 外沿六座「万剑残冢」雪丘残剑丛！
        { id: 'ns_tomb_scars', type: 'sword_tomb_scars', dx: 0, dy: 0 },
        { id: 'ns_tomb_cluster_nw', type: 'sword_tomb_cluster', dx: -215, dy: -115, scale: 1.08 },
        { id: 'ns_tomb_cluster_n',  type: 'sword_tomb_cluster', dx: -45,  dy: -165, scale: 0.96 },
        { id: 'ns_tomb_cluster_ne', type: 'sword_tomb_cluster', dx: 185,  dy: -135, scale: 1.12 },
        { id: 'ns_tomb_cluster_sw', type: 'sword_tomb_cluster', dx: -210, dy: 125,  scale: 1.04 },
        { id: 'ns_tomb_cluster_s',  type: 'sword_tomb_cluster', dx: 15,   dy: 165,  scale: 0.95 },
        { id: 'ns_tomb_cluster_se', type: 'sword_tomb_cluster', dx: 245,  dy: 20,   scale: 1.02 },
        { id: 'ns_tomb_pillar_nw', type: 'pillar', dx: -155, dy: -105 },
        { id: 'ns_tomb_pillar_ne', type: 'pillar', dx: 155, dy: -105 },
        { id: 'ns_tomb_incense', type: 'incense_burner', dx: 10, dy: -135 },
        { id: 'ns_tomb_braz_w', type: 'brazier_stand', dx: -195, dy: 10 },
        { id: 'ns_tomb_braz_e', type: 'brazier_stand', dx: 185, dy: 10 },
        { id: 'ns_tomb_pine', type: 'pine_tree', dx: -210, dy: -155, scale: 1.15 },
        // 封住剑冢东崖长索口的玄冰封崖壁（习得「驭风断刃」后一记霜风剑气破冰开崖！）
        { id: 'ns_tomb_ice_wall', type: 'frost_ice_wall', dx: 185, dy: 95, hp: 1, maxHp: 1, factKey: 'shen_ice_wall_shattered' },
        // 沈孤鸿战罢断剑入雪的实景留白遗迹（击败/折服沈孤鸿后现身祭坛雪畔！）
        { id: 'ns_shen_planted_sword', type: 'planted_broken_sword', dx: 54, dy: -20, requiresFact: 'boss_shen_defeated' },
        {
          id: 'ns_tomb_zipline_sign',
          type: 'story_spot',
          dx: 135,
          dy: 115,
          title: '北崖长索铁桩碑',
          lines: [
            '崖畔玄铁索桩直指东南方凉州镇抚总坛北翼垛口。',
            '「与剑宗沈孤鸿以武结盟，长索即放，可掠雪直入总坛北翼且弓手减半；若拔剑相绝，唯沿南麓雪坡归返东线铁闸。」',
          ],
        },
      ],
      enemies: [
        {
          id: 'boss_shen',
          archetype: 'shen',
          isBoss: true,
          faction: 'cliff',
          name: '断碑剑宗 · 沈孤鸿',
          shortName: '沈孤鸿',
          dx: 25,
          dy: -10,
          aggroX: 23780,
          patrolOffsets: [[25, -10]],
        },
      ],
    },
  ],

  // === 6 处四问精雕据点（累计 50 名常驻敌兵）===
  strongholds: [
    {
      id: 'ns_stele_west',
      name: '西残碑风雪哨',
      anchor: { x: 6600, y: 5350 },
      radius: 660,
      beacons: [
        { type: 'patrol_lantern', dx: -110, dy: -75 },
        { type: 'red_banner', dx: 165, dy: -135 },
      ],
      scene: {
        routine: 'camp_patrol',
        overhearLines: [
          ['ns_sw_1', '北碑林深处那座无名大碑，上头刚派石匠去刮名字，怎的还没刮干净？'],
          ['ns_sw_2', '冻得手都僵了！烤烤火盆，别让西风沙口溜上来的探子钻了空子。'],
        ],
      },
      approaches: ['reed_stealth_tail', 'oil_jar_detonate', 'corner_ambush'],
      props: [
        { id: 'ns_sw_wall_n', type: 'ruined_wall', dx: -135, dy: -165, w: 165, h: 42 },
        { id: 'ns_sw_wall_s', type: 'ruined_wall', dx: 145, dy: 175, w: 160, h: 40 },
        { id: 'ns_sw_drum', type: 'war_drum', dx: 15, dy: -105 },
        { id: 'ns_sw_rack', type: 'weapon_rack', dx: -215, dy: 95 },
        { id: 'ns_sw_pillar', type: 'pillar', dx: -55, dy: 25 },
        { id: 'ns_sw_braz', type: 'brazier_stand', dx: 85, dy: -20 },
        { id: 'ns_sw_oil1', type: 'oil_jar', dx: -15, dy: 65 },
        { id: 'ns_sw_oil2', type: 'oil_jar', dx: 145, dy: 20 },
        { id: 'ns_sw_reeds1', type: 'reed_patch', dx: -235, dy: -40, rx: 145, ry: 66 },
        { id: 'ns_sw_reeds2', type: 'reed_patch', dx: -35, dy: 195, rx: 145, ry: 66 },
      ],
      enemies: [
        { id: 'ns_sw_1', archetype: 'shieldman', faction: 'cliff', name: '碑林铁盾卫', dx: 75, dy: -45, patrolOffsets: [[75, -45], [155, -10]] },
        { id: 'ns_sw_2', archetype: 'spearman', faction: 'cliff', name: '残碑长矛卒', dx: -35, dy: -55, patrolOffsets: [[-35, -55], [-130, -25]] },
        { id: 'ns_sw_3', archetype: 'raider', faction: 'cliff', name: '雪哨刀手', dx: -115, dy: 75, patrolOffsets: [[-115, 75], [15, 105]] },
        { id: 'ns_sw_4', archetype: 'raider', faction: 'cliff', name: '北荒巡兵', dx: 165, dy: 95, patrolOffsets: [[165, 95], [65, 125]] },
        { id: 'ns_sw_5', archetype: 'archer', faction: 'cliff', name: '雪垣哨弓', dx: 205, dy: -115, patrolOffsets: [[205, -115], [155, -75]] },
        { id: 'ns_sw_6', archetype: 'archer', faction: 'cliff', name: '碑阴伏弓', dx: -165, dy: 145, patrolOffsets: [[-165, 145], [-75, 150]] },
        { id: 'ns_sw_7', archetype: 'hookman', faction: 'cliff', name: '寒雾提灯钩客', dx: 25, dy: 35, patrolOffsets: [[25, 35], [-75, 55]] },
        { id: 'ns_sw_8', archetype: 'bomber', faction: 'cliff', name: '雪营火雷手', dx: 120, dy: -110, patrolOffsets: [[120, -110], [45, -115]] },
      ],
      aftermath: {
        clearFact: 'poi_ns_stele_west_cleared',
      },
    },
    {
      id: 'ns_stele_center',
      name: '残碑林校场',
      anchor: { x: 9600, y: 5650 },
      radius: 680,
      beacons: [
        { type: 'red_banner', dx: -185, dy: -155 },
        { type: 'black_smoke', dx: 115, dy: -195, height: 320 },
      ],
      scene: {
        routine: 'camp_patrol',
        overhearLines: [
          ['ns_sc_1', '听说小林那小子逃到东北石林避风去了，真当咱们看不见炊烟？'],
          ['ns_sc_2', '省省吧，断碑宗的人只认沈剑师，谁有空替镇抚司追杀自家弓手！'],
        ],
      },
      approaches: ['high_ground_plunge', 'drum_shatter_break', 'pillar_collapse_stun', 'oil_jar_detonate'],
      props: [
        // 北侧微高台俯瞰哨（L1.56，顺西侧石阶潜行登台，居高触发天降暗杀！）
        { id: 'ns_sc_terrace_wall', type: 'ruined_wall', dx: -130, dy: -355, w: 120, h: 34 },
        { id: 'ns_sc_terrace_reeds', type: 'reed_patch', dx: -5, dy: -305, rx: 114, ry: 46 },
        { id: 'ns_sc_terrace_lan', type: 'stone_lantern', dx: 90, dy: -325 },
        // 校场主阵：残墙、箭楼、战鼓、双柱、兵架与黑油坛
        { id: 'ns_sc_tower', type: 'watchtower', dx: 235, dy: -145 },
        { id: 'ns_sc_wall_w', type: 'ruined_wall', dx: -215, dy: -85, w: 165, h: 42 },
        { id: 'ns_sc_wall_s', type: 'ruined_wall', dx: 95, dy: 195, w: 170, h: 40 },
        { id: 'ns_sc_drum', type: 'war_drum', dx: -15, dy: -90 },
        { id: 'ns_sc_rack', type: 'weapon_rack', dx: -245, dy: 115 },
        { id: 'ns_sc_pillar1', type: 'pillar', dx: -95, dy: 25 },
        { id: 'ns_sc_pillar2', type: 'pillar', dx: 115, dy: 55 },
        { id: 'ns_sc_oil1', type: 'oil_jar', dx: 20, dy: 15 },
        { id: 'ns_sc_oil2', type: 'oil_jar', dx: -145, dy: 95 },
        { id: 'ns_sc_reeds1', type: 'reed_patch', dx: -265, dy: 15, rx: 145, ry: 68 },
        { id: 'ns_sc_reeds2', type: 'reed_patch', dx: -95, dy: 215, rx: 155, ry: 68 },
      ],
      enemies: [
        { id: 'ns_sc_1', archetype: 'monolith', faction: 'cliff', name: '残碑负碑力士', dx: 10, dy: 45, patrolOffsets: [[10, 45], [-75, 70]] },
        { id: 'ns_sc_2', archetype: 'shieldman', faction: 'cliff', name: '校场重盾卫', dx: 115, dy: -15, patrolOffsets: [[115, -15], [185, 25]] },
        { id: 'ns_sc_3', archetype: 'spearman', faction: 'cliff', name: '擂鼓护枪卒', dx: -25, dy: -60, patrolOffsets: [[-25, -60], [-135, -35]] },
        { id: 'ns_sc_4', archetype: 'spearman', faction: 'cliff', name: '东坪枪卒', dx: 185, dy: 95, patrolOffsets: [[185, 95], [85, 130]] },
        { id: 'ns_sc_5', archetype: 'raider', faction: 'cliff', name: '校场悍刀', dx: -125, dy: 95, patrolOffsets: [[-125, 95], [-15, 125]] },
        { id: 'ns_sc_6', archetype: 'raider', faction: 'cliff', name: '北垣哨刀', dx: 65, dy: -105, patrolOffsets: [[65, -105], [-35, -110]] },
        { id: 'ns_sc_7', archetype: 'archer', faction: 'cliff', name: '箭楼雪弓', dx: 205, dy: -105, patrolOffsets: [[205, -105], [160, -60]] },
        { id: 'ns_sc_8', archetype: 'archer', faction: 'cliff', name: '南墙暗弓', dx: 15, dy: 155, patrolOffsets: [[15, 155], [-85, 155]] },
        { id: 'ns_sc_9', archetype: 'bomber', faction: 'cliff', name: '校场火雷兵', dx: 145, dy: -75, patrolOffsets: [[145, -75], [80, -85]] },
      ],
      aftermath: {
        clearFact: 'poi_ns_stele_center_cleared',
      },
    },
    {
      id: 'ns_stele_pass',
      name: '风雪登坡关',
      anchor: { x: 12350, y: 4450 },
      radius: 660,
      beacons: [
        { type: 'red_banner', dx: 175, dy: -135 },
        { type: 'warm_brazier', dx: -115, dy: -45 },
      ],
      scene: {
        routine: 'camp_patrol',
        overhearLines: [
          ['ns_sp_1', '东边石阶直上霜骨绝壁，上面六息朔风吹得人睁不开眼！'],
          ['ns_sp_2', '守好石阶口，沈剑师不许外人轻易打扰剑冢清净。'],
        ],
      },
      approaches: ['smoke_stealth_bypass', 'oil_jar_detonate', 'drum_shatter_break'],
      props: [
        { id: 'ns_sp_wall_n', type: 'ruined_wall', dx: -105, dy: -175, w: 175, h: 42 },
        { id: 'ns_sp_wall_s', type: 'ruined_wall', dx: 125, dy: 175, w: 165, h: 40 },
        { id: 'ns_sp_drum', type: 'war_drum', dx: 65, dy: -95 },
        { id: 'ns_sp_rack', type: 'weapon_rack', dx: -195, dy: 125 },
        { id: 'ns_sp_pillar', type: 'pillar', dx: -15, dy: -15 },
        { id: 'ns_sp_bar1', type: 'wood_barricade', dx: 215, dy: -20 },
        { id: 'ns_sp_oil1', type: 'oil_jar', dx: -85, dy: 45 },
        { id: 'ns_sp_oil2', type: 'oil_jar', dx: 135, dy: 65 },
        { id: 'ns_sp_reeds', type: 'reed_patch', dx: -225, dy: -35, rx: 145, ry: 66 },
      ],
      enemies: [
        { id: 'ns_sp_1', archetype: 'shieldman', faction: 'cliff', name: '登坡玄盾卒', dx: 125, dy: -15, patrolOffsets: [[125, -15], [185, 25]] },
        { id: 'ns_sp_2', archetype: 'spearman', faction: 'cliff', name: '雪坡枪兵', dx: 15, dy: -75, patrolOffsets: [[15, -75], [-85, -45]] },
        { id: 'ns_sp_3', archetype: 'spearman', faction: 'cliff', name: '南坡守枪', dx: 75, dy: 115, patrolOffsets: [[75, 115], [-35, 125]] },
        { id: 'ns_sp_4', archetype: 'raider', faction: 'cliff', name: '关口雪刀', dx: -125, dy: 65, patrolOffsets: [[-125, 65], [-25, 95]] },
        { id: 'ns_sp_5', archetype: 'monolith', faction: 'cliff', name: '登坡负碑力士', dx: 165, dy: 95, patrolOffsets: [[165, 95], [85, 120]] },
        { id: 'ns_sp_6', archetype: 'archer', faction: 'cliff', name: '坡口劲弓', dx: 195, dy: -115, patrolOffsets: [[195, -115], [140, -80]] },
        { id: 'ns_sp_7', archetype: 'hookman', faction: 'cliff', name: '雪雾钩客', dx: -55, dy: 145, patrolOffsets: [[-55, 145], [35, 145]] },
        { id: 'ns_sp_8', archetype: 'bomber', faction: 'cliff', name: '坡口火雷兵', dx: 95, dy: -125, patrolOffsets: [[95, -125], [20, -120]] },
      ],
      aftermath: {
        clearFact: 'poi_ns_stele_pass_cleared',
      },
    },
    {
      id: 'ns_frost_bastion',
      name: '霜崖前哨营',
      anchor: { x: 17700, y: 3650 },
      radius: 680,
      beacons: [
        { type: 'red_banner', dx: -175, dy: -145 },
        { type: 'patrol_lantern', dx: 155, dy: -65 },
      ],
      scene: {
        routine: 'camp_patrol',
        overhearLines: [
          ['ns_fb_1', '西边冰瀑后面暖和得很，听说当年沈剑师在里头救过一个断浪刀客。'],
          ['ns_fb_2', '朔风又起了！贴紧避风残墙，别把火雷点潮了！'],
        ],
      },
      approaches: ['high_ground_plunge', 'drum_shatter_break', 'dart_break_lantern_drum', 'oil_jar_detonate'],
      props: [
        // 北侧微高台俯瞰哨（L2.56，经西侧石阶潜行登台，居高俯瞰霜崖前哨营！）
        { id: 'ns_fb_terrace_wall', type: 'ruined_wall', dx: -130, dy: -355, w: 120, h: 34 },
        { id: 'ns_fb_terrace_reeds', type: 'reed_patch', dx: -5, dy: -305, rx: 112, ry: 46 },
        { id: 'ns_fb_terrace_lan', type: 'stone_lantern', dx: 90, dy: -325 },
        // 主营地：残墙、箭楼、战鼓、兵架、双石柱与黑油坛
        { id: 'ns_fb_tower', type: 'watchtower', dx: 230, dy: -135 },
        { id: 'ns_fb_wall_w', type: 'ruined_wall', dx: -205, dy: -75, w: 160, h: 42 },
        { id: 'ns_fb_wall_s', type: 'ruined_wall', dx: 95, dy: 185, w: 165, h: 40 },
        { id: 'ns_fb_drum', type: 'war_drum', dx: -15, dy: -90 },
        { id: 'ns_fb_rack', type: 'weapon_rack', dx: -235, dy: 115 },
        { id: 'ns_fb_pillar1', type: 'pillar', dx: -85, dy: 25 },
        { id: 'ns_fb_pillar2', type: 'pillar', dx: 120, dy: 55 },
        { id: 'ns_fb_oil1', type: 'oil_jar', dx: 25, dy: 15 },
        { id: 'ns_fb_oil2', type: 'oil_jar', dx: -135, dy: 95 },
        { id: 'ns_fb_reeds', type: 'reed_patch', dx: -245, dy: 15, rx: 145, ry: 66 },
      ],
      enemies: [
        { id: 'ns_fb_1', archetype: 'monolith', faction: 'cliff', name: '霜崖负碑力士', dx: 20, dy: 45, patrolOffsets: [[20, 45], [-65, 75]] },
        { id: 'ns_fb_2', archetype: 'shieldman', faction: 'cliff', name: '霜崖重盾卫', dx: 125, dy: -20, patrolOffsets: [[125, -20], [185, 25]] },
        { id: 'ns_fb_3', archetype: 'spearman', faction: 'cliff', name: '冰哨执枪卒', dx: -25, dy: -60, patrolOffsets: [[-25, -60], [-125, -35]] },
        { id: 'ns_fb_4', archetype: 'spearman', faction: 'cliff', name: '东垣枪卒', dx: 175, dy: 100, patrolOffsets: [[175, 100], [85, 130]] },
        { id: 'ns_fb_5', archetype: 'raider', faction: 'cliff', name: '霜雪快刀', dx: -120, dy: 95, patrolOffsets: [[-120, 95], [-15, 125]] },
        { id: 'ns_fb_6', archetype: 'hookman', faction: 'cliff', name: '冰雾钩客', dx: 65, dy: -105, patrolOffsets: [[65, -105], [-25, -110]] },
        { id: 'ns_fb_7', archetype: 'archer', faction: 'cliff', name: '霜崖劲弓', dx: 205, dy: -95, patrolOffsets: [[205, -95], [155, -55]] },
        { id: 'ns_fb_8', archetype: 'archer', faction: 'cliff', name: '寒墙伏弓', dx: 10, dy: 145, patrolOffsets: [[10, 145], [-85, 145]] },
        { id: 'ns_fb_9', archetype: 'bomber', faction: 'cliff', name: '雪营火雷卒', dx: 145, dy: -70, patrolOffsets: [[145, -70], [80, -80]] },
      ],
      aftermath: {
        clearFact: 'poi_ns_frost_bastion_cleared',
      },
    },
    {
      id: 'ns_gale_bridge_camp',
      name: '断风冰原营',
      anchor: { x: 19750, y: 3450 },
      radius: 660,
      beacons: [
        { type: 'black_smoke', dx: -125, dy: -120, height: 280 },
        { type: 'warm_brazier', dx: 110, dy: 30 },
      ],
      scene: {
        routine: 'camp_patrol',
        overhearLines: [
          ['ns_gb_1', '再往东过剑冢外阵就是沈剑师的演剑台，连总坛弓手都要听剑宗号令。'],
          ['ns_gb_2', '若是沈剑师肯放北崖长索，凉州总坛北墙的弓手起码得撤走一半！'],
        ],
      },
      approaches: ['drum_shatter_break', 'smoke_stealth_bypass', 'pillar_collapse_stun'],
      props: [
        { id: 'ns_gb_wall_n', type: 'ruined_wall', dx: -110, dy: -165, w: 170, h: 42 },
        { id: 'ns_gb_wall_s', type: 'ruined_wall', dx: 115, dy: 175, w: 165, h: 40 },
        { id: 'ns_gb_drum', type: 'war_drum', dx: 35, dy: -95 },
        { id: 'ns_gb_rack', type: 'weapon_rack', dx: 205, dy: 105 },
        { id: 'ns_gb_pillar', type: 'pillar', dx: -45, dy: 15 },
        { id: 'ns_gb_cart', type: 'cart_wreck', dx: -185, dy: 95 },
        { id: 'ns_gb_oil1', type: 'oil_jar', dx: 65, dy: 35 },
        { id: 'ns_gb_oil2', type: 'oil_jar', dx: -95, dy: -45 },
        { id: 'ns_gb_reeds', type: 'reed_patch', dx: -235, dy: -45, rx: 145, ry: 66 },
      ],
      enemies: [
        { id: 'ns_gb_1', archetype: 'shieldman', faction: 'cliff', name: '冰原重盾卫', dx: 95, dy: -20, patrolOffsets: [[95, -20], [175, 25]] },
        { id: 'ns_gb_2', archetype: 'monolith', faction: 'cliff', name: '断风负碑力士', dx: -35, dy: 65, patrolOffsets: [[-35, 65], [55, 95]] },
        { id: 'ns_gb_3', archetype: 'spearman', faction: 'cliff', name: '冰原长矛卒', dx: -15, dy: -75, patrolOffsets: [[-15, -75], [-115, -45]] },
        { id: 'ns_gb_4', archetype: 'raider', faction: 'cliff', name: '雪岭快刀', dx: -135, dy: 45, patrolOffsets: [[-135, 45], [-45, 95]] },
        { id: 'ns_gb_5', archetype: 'raider', faction: 'cliff', name: '东哨巡刀', dx: 155, dy: 85, patrolOffsets: [[155, 85], [65, 115]] },
        { id: 'ns_gb_6', archetype: 'archer', faction: 'cliff', name: '朔风劲弓', dx: 200, dy: -105, patrolOffsets: [[200, -105], [145, -65]] },
        { id: 'ns_gb_7', archetype: 'archer', faction: 'cliff', name: '南墙霜弓', dx: -25, dy: 145, patrolOffsets: [[-25, 145], [65, 145]] },
        { id: 'ns_gb_8', archetype: 'hookman', faction: 'cliff', name: '冰原钩捕', dx: 120, dy: -95, patrolOffsets: [[120, -95], [35, -105]] },
      ],
      aftermath: {
        clearFact: 'poi_ns_gale_bridge_cleared',
      },
    },
    {
      id: 'ns_sword_tomb_gate',
      name: '剑冢外阵',
      anchor: { x: 22250, y: 3450 },
      radius: 660,
      beacons: [
        { type: 'red_banner', dx: -165, dy: -135 },
        { type: 'red_banner', dx: 175, dy: -135 },
        { type: 'warm_brazier', dx: 0, dy: -15 },
      ],
      scene: {
        routine: 'camp_patrol',
        overhearLines: [
          ['ns_st_1', '断碑宗弟子听令：无沈剑师手谕者，不得踏上东崖剑冢高台半步！'],
          ['ns_st_2', '前面石阶通往东崖演剑台，若能与剑师言和，咱们自当收刃退散。'],
        ],
      },
      approaches: ['high_ground_plunge', 'drum_shatter_break', 'oil_jar_detonate', 'corner_ambush'],
      props: [
        // P3 北雪崖瞭望台（L2.56，顺西侧石阶潜行登台，居高俯瞰剑冢外阵！）
        { id: 'ns_st_terrace_wall', type: 'ruined_wall', dx: -112, dy: -355, w: 114, h: 32 },
        { id: 'ns_st_terrace_reeds', type: 'reed_patch', dx: 0, dy: -315, rx: 108, ry: 44 },
        { id: 'ns_st_terrace_lan', type: 'stone_lantern', dx: 84, dy: -330 },
        { id: 'ns_st_wall_n', type: 'ruined_wall', dx: -125, dy: -165, w: 175, h: 44 },
        { id: 'ns_st_wall_s', type: 'ruined_wall', dx: 125, dy: 175, w: 170, h: 42 },
        { id: 'ns_st_drum', type: 'war_drum', dx: -10, dy: -105 },
        { id: 'ns_st_rack', type: 'weapon_rack', dx: -215, dy: 115 },
        { id: 'ns_st_pillar1', type: 'pillar', dx: -85, dy: -15 },
        { id: 'ns_st_pillar2', type: 'pillar', dx: 95, dy: 35 },
        { id: 'ns_st_oil1', type: 'oil_jar', dx: 15, dy: 45 },
        { id: 'ns_st_oil2', type: 'oil_jar', dx: 155, dy: -45 },
        { id: 'ns_st_reeds', type: 'reed_patch', dx: -235, dy: -35, rx: 140, ry: 64 },
      ],
      enemies: [
        { id: 'ns_st_1', archetype: 'shieldman', faction: 'cliff', name: '剑冢玄铁盾卫', dx: 95, dy: -35, patrolOffsets: [[95, -35], [175, 10]] },
        { id: 'ns_st_2', archetype: 'spearman', faction: 'cliff', name: '断碑宗枪卫', dx: -25, dy: -65, patrolOffsets: [[-25, -65], [-125, -35]] },
        { id: 'ns_st_3', archetype: 'spearman', faction: 'cliff', name: '剑阶执枪手', dx: 145, dy: 95, patrolOffsets: [[145, 95], [45, 120]] },
        { id: 'ns_st_4', archetype: 'raider', faction: 'cliff', name: '剑冢护剑刀客', dx: -115, dy: 85, patrolOffsets: [[-115, 85], [-15, 110]] },
        { id: 'ns_st_5', archetype: 'monolith', faction: 'cliff', name: '剑冢负碑巨汉', dx: 35, dy: -105, patrolOffsets: [[35, -105], [115, -95]] },
        { id: 'ns_st_6', archetype: 'archer', faction: 'cliff', name: '剑冢高台弓手', dx: 205, dy: -115, patrolOffsets: [[205, -115], [160, -70]] },
        { id: 'ns_st_7', archetype: 'archer', faction: 'cliff', name: '断碑暗弓', dx: -65, dy: 145, patrolOffsets: [[-65, 145], [25, 145]] },
        { id: 'ns_st_8', archetype: 'bomber', faction: 'cliff', name: '外阵火雷卒', dx: 125, dy: 15, patrolOffsets: [[125, 15], [55, 55]] },
      ],
      aftermath: {
        clearFact: 'poi_ns_sword_tomb_gate_cleared',
      },
    },
  ],

  // === 12 处轻量探索目标（累计 8 名守卫 + 官案铁证 #1 + 故人小林 + 残锋「弹反燃锋」）===
  microbeats: [
    {
      id: 'mb_ns_west_stele_ruin',
      name: '西雪残碑阵',
      anchor: { x: 5300, y: 4050 },
      beacons: [{ type: 'red_banner', dx: -25, dy: -45 }],
      props: [
        { id: 'ns_mb1_pillar', type: 'pillar', dx: -45, dy: -30 },
        { id: 'ns_mb1_rock', type: 'rock', dx: 85, dy: 40, scale: 1.15 },
        { id: 'ns_mb1_pine', type: 'pine_tree', dx: -115, dy: 55, scale: 1.05 },
      ],
      enemies: [
        { id: 'ns_mb1_guard', archetype: 'raider', faction: 'cliff', name: '西雪巡卒', dx: 55, dy: -15, patrolOffsets: [[55, -15], [-20, 45]] },
      ],
    },
    {
      id: 'mb_ns_refugee_stele_proof',
      name: '北荒无名流民碑',
      anchor: { x: 8100, y: 3850 },
      beacons: [
        { type: 'red_banner', dx: -75, dy: -55 },
        { type: 'warm_brazier', dx: 65, dy: 25 },
      ],
      props: [
        { id: 'ns_mb2_incense', type: 'incense_burner', dx: 0, dy: 55 },
        { id: 'ns_mb2_pillar1', type: 'pillar', dx: -95, dy: -35 },
        { id: 'ns_mb2_pillar2', type: 'pillar', dx: 95, dy: -35 },
        { id: 'ns_mb2_pine', type: 'pine_tree', dx: -145, dy: -85, scale: 1.15 },
        {
          id: 'ns_north_stele_proof',
          type: 'story_spot',
          dx: 0,
          dy: -10,
          factKey: 'read_north_stele',
          title: '官案铁证 · 北碑流民名录',
          lines: [
            '厚雪覆住的青石大碑上满是新凿的斧痕，但背阴处仍保留着密密麻麻一百三十七个被刻意刮去的流民姓名：',
            '「景元九年冬，闭关清野令下，押运流民百余口于北荒失踪，名录原册经镇抚司批销。」',
            '（已拓下独立官案铁证【北碑流民名录】——终局于凉州总坛可凭铁证公审谢无咎！）',
          ],
        },
      ],
      enemies: [
        { id: 'ns_mb2_guard', archetype: 'spearman', faction: 'cliff', name: '毁碑监哨', dx: 75, dy: 45, patrolOffsets: [[75, 45], [-65, 65]] },
      ],
    },
    {
      id: 'mb_ns_xiaolin_camp',
      name: '残碑避风林 · 故人小林',
      anchor: { x: 10650, y: 4550 },
      beacons: [{ type: 'warm_brazier', dx: 0, dy: -15 }],
      props: [
        { id: 'ns_mb3_braz', type: 'brazier_stand', dx: 0, dy: -15 },
        { id: 'ns_mb3_wall', type: 'ruined_wall', dx: -85, dy: -65, w: 125, h: 34 },
        { id: 'ns_mb3_pine', type: 'pine_tree', dx: 115, dy: -65, scale: 1.1 },
        { id: 'ns_mb3_reeds', type: 'reed_patch', dx: -115, dy: 65, rx: 110, ry: 50 },
        {
          id: 'ns_xiaolin_npc',
          type: 'traveler',
          travelerId: 'traveler_xiaolin',
          dx: 34,
          dy: 10,
          label: '与解甲弓手小林交谈',
        },
      ],
      enemies: [],
    },
    {
      id: 'mb_ns_frozen_cart',
      name: '覆雪押运残车',
      anchor: { x: 6200, y: 6350 },
      beacons: [{ type: 'white_smoke', dx: 15, dy: -20, height: 190 }],
      props: [
        { id: 'ns_mb4_cart', type: 'cart_wreck', dx: -15, dy: 0 },
        { id: 'ns_mb4_oil', type: 'oil_jar', dx: 65, dy: 25 },
        { id: 'ns_mb4_tree', type: 'dead_tree', dx: -105, dy: -55, scale: 1.05 },
      ],
      enemies: [
        { id: 'ns_mb4_guard', archetype: 'raider', faction: 'cliff', name: '雪道劫卒', dx: 85, dy: -15, patrolOffsets: [[85, -15], [15, 65]] },
      ],
    },
    {
      id: 'mb_ns_stele_watch',
      name: '南碑林补给暗哨',
      anchor: { x: 10850, y: 6250 },
      beacons: [{ type: 'patrol_lantern', dx: 15, dy: -25 }],
      props: [
        { id: 'ns_mb5_wall', type: 'ruined_wall', dx: -25, dy: -45, w: 130, h: 34 },
        { id: 'ns_mb5_rack', type: 'weapon_rack', dx: 75, dy: -15 },
        { id: 'ns_mb5_reeds', type: 'reed_patch', dx: -105, dy: 55, rx: 110, ry: 50 },
      ],
      enemies: [
        { id: 'ns_mb5_guard', archetype: 'archer', faction: 'cliff', name: '碑林暗弓', dx: 35, dy: 25, patrolOffsets: [[35, 25], [-45, 45]] },
      ],
    },
    {
      id: 'mb_ns_pass_shrine',
      name: '登坡雪神残龛',
      anchor: { x: 13450, y: 6250 },
      beacons: [{ type: 'warm_brazier', dx: 0, dy: -15 }],
      props: [
        { id: 'ns_mb6_lan', type: 'stone_lantern', dx: -45, dy: -20 },
        { id: 'ns_mb6_inc', type: 'incense_burner', dx: 25, dy: 15 },
        { id: 'ns_mb6_pine', type: 'pine_tree', dx: 105, dy: -65, scale: 1.15 },
        {
          id: 'ns_mb6_note',
          type: 'story_spot',
          dx: -15,
          dy: -5,
          title: '雪龛避风诀',
          lines: [
            '「东北石阶直上霜骨绝壁。登崖后朔风刺骨，可借营火烹苦荞清心茶抵御风寒，或以残墙避风伺机进取。」',
          ],
        },
      ],
      enemies: [],
    },
    {
      id: 'mb_ns_parry_ember_scar',
      name: '霜崖燃锋断刃碑',
      anchor: { x: 15650, y: 2750 },
      beacons: [{ type: 'red_banner', dx: 0, dy: -55 }],
      props: [
        { id: 'ns_mb7_rock1', type: 'rock', dx: -95, dy: -35, scale: 1.2 },
        { id: 'ns_mb7_rock2', type: 'rock', dx: 105, dy: 45, scale: 1.1 },
        { id: 'ns_mb7_braz', type: 'brazier_stand', dx: -65, dy: 55 },
        {
          id: 'scar_parry_ember',
          type: 'blade_scar',
          dx: 0,
          dy: 0,
          label: '参悟「弹反燃锋」残锋刀痕',
        },
      ],
      enemies: [
        { id: 'ns_mb7_guard', archetype: 'shieldman', faction: 'cliff', name: '守痕雪盾卫', dx: 80, dy: -10, patrolOffsets: [[80, -10], [15, 65]] },
      ],
    },
    {
      id: 'mb_ns_cliff_inscription',
      name: '霜骨绝壁风刻',
      anchor: { x: 17150, y: 4150 },
      beacons: [{ type: 'red_banner', dx: -40, dy: -45 }],
      props: [
        { id: 'ns_mb8_pillar', type: 'pillar', dx: -55, dy: -25 },
        { id: 'ns_mb8_rock', type: 'rock', dx: 95, dy: 35, scale: 1.15 },
        {
          id: 'ns_mb8_inscrip',
          type: 'story_spot',
          dx: 0,
          dy: 0,
          factKey: 'read_cliff_inscription',
          title: '霜崖剑意摩崖刻',
          lines: [
            '「六息狂风骤起时，顺风出刃如惊鸿，逆风守势当借石碑。若得剑宗认可，北崖长索可直渡凉州北翼。」',
          ],
        },
      ],
      enemies: [],
    },
    {
      id: 'mb_ns_ice_ridge_watch',
      name: '冰脊巡灯暗岗',
      anchor: { x: 18750, y: 2950 },
      beacons: [{ type: 'patrol_lantern', dx: 20, dy: -25 }],
      props: [
        { id: 'ns_mb9_wall', type: 'ruined_wall', dx: -35, dy: -45, w: 125, h: 34 },
        { id: 'ns_mb9_oil', type: 'oil_jar', dx: 55, dy: 25 },
        { id: 'ns_mb9_reeds', type: 'reed_patch', dx: 105, dy: -45, rx: 105, ry: 48 },
      ],
      enemies: [
        { id: 'ns_mb9_guard', archetype: 'hookman', faction: 'cliff', name: '冰脊钩哨', dx: 35, dy: 15, patrolOffsets: [[35, 15], [-45, 45]] },
      ],
    },
    {
      id: 'mb_ns_tomb_memorial',
      name: '剑冢孤松衣冠冢',
      anchor: { x: 20650, y: 4150 },
      beacons: [{ type: 'warm_brazier', dx: -15, dy: -10 }],
      props: [
        { id: 'ns_mb10_pine', type: 'pine_tree', dx: -75, dy: -65, scale: 1.2 },
        { id: 'ns_mb10_inc', type: 'incense_burner', dx: 15, dy: 20 },
        { id: 'ns_mb10_lan', type: 'stone_lantern', dx: 75, dy: -25 },
        {
          id: 'ns_mb10_note',
          type: 'story_spot',
          dx: -10,
          dy: -5,
          title: '断剑衣冠铭',
          lines: [
            '松下插着一柄齐根折断的寒铁长剑，剑穗已褪作霜白：',
            '「沈孤鸿当年自断官印辞归雪岭，只为替沉沙谷冤死的旧徒守一盏不灭长明灯。」',
          ],
        },
      ],
      enemies: [],
    },
    {
      id: 'mb_ns_broken_swords',
      name: '断剑雪坡试锋处',
      anchor: { x: 21150, y: 2850 },
      beacons: [{ type: 'red_banner', dx: 25, dy: -45 }],
      props: [
        { id: 'ns_mb11_pillar', type: 'pillar', dx: -55, dy: -20 },
        { id: 'ns_mb11_rack', type: 'weapon_rack', dx: 85, dy: -25 },
        { id: 'ns_mb11_rock', type: 'rock', dx: -105, dy: 55, scale: 1.15 },
      ],
      enemies: [
        { id: 'ns_mb11_guard', archetype: 'monolith', faction: 'cliff', name: '雪坡负碑卫', dx: 45, dy: 25, patrolOffsets: [[45, 25], [-45, 45]] },
      ],
    },
    {
      id: 'mb_ns_south_ice_basin',
      name: '雪岭南麓残营',
      anchor: { x: 16200, y: 6200 },
      beacons: [{ type: 'white_smoke', dx: -15, dy: -25, height: 200 }],
      props: [
        { id: 'ns_mb12_cart', type: 'cart_wreck', dx: -35, dy: -15 },
        { id: 'ns_mb12_oil', type: 'oil_jar', dx: 55, dy: 25 },
        { id: 'ns_mb12_reeds', type: 'reed_patch', dx: 115, dy: -45, rx: 115, ry: 52 },
      ],
      enemies: [
        { id: 'ns_mb12_guard', archetype: 'bomber', faction: 'cliff', name: '南麓火雷卒', dx: 75, dy: -15, patrolOffsets: [[75, -15], [15, 55]] },
      ],
    },
  ],
});
