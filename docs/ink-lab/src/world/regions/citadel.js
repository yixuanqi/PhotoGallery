// Phase 4 · 流域 6：百级玄石登阶带 & 凉州镇抚总坛（真实 32,000 × 19,000 连续大陆坐标）
// 配额严格对齐执行方案 §5.2 与 citadelBattleState.js 初始编制：
// - 2 处独立营火：camp_citadel_stairs (25400, 9600)、camp_citadel_inner (27450, 9650，东/南/北三路汇合共享营火)
// - 2 处四问精雕据点：正门玄铁盾阵（含 cit_shield_gate_1..4）+ 外城箭楼火药阵（含 cit_archer_wall_1..6 & cit_bomber_1..2 & cit_guard_inner_1..2）
// - 3 处轻量探索目标
// - 20 名常驻敌兵（严格包含 CITADEL_GARRISON_BLUEPRINT 全部稳定 ID，按事实幂等裁剪/止戈）+ 最终首领「玄墨大都督 · 谢无咎」

export const CITADEL_REGION_SPEC = Object.freeze({
  id: 'citadel',
  name: '凉州镇抚总坛 · 百级玄石阶',
  subTitle: '玄墨终局 · 血月破晓',
  campfireIds: ['camp_citadel_stairs', 'camp_citadel_inner'],

  landmarks: [
    {
      id: 'cit_sanctum_throne',
      name: '玄墨内殿 · 血月总坛',
      anchor: { x: 29550, y: 9600 },
      beacons: [
        { type: 'red_banner', dx: -260, dy: -185 },
        { type: 'red_banner', dx: -260, dy: 185 },
        { type: 'red_banner', dx: 245, dy: -185 },
        { type: 'red_banner', dx: 245, dy: 185 },
        { type: 'black_smoke', dx: 40, dy: -290, height: 420 },
      ],
      props: [
        // 终局内殿巨型背景重檐大殿 + 玄玉龙纹祭坛地面法阵
        { id: 'cit_th_palace', type: 'citadel_palace', dx: 20, dy: -162, scale: 1.00 },
        { id: 'cit_th_dais', type: 'citadel_dais', dx: 10, dy: 10, scale: 1.08 },
        { id: 'cit_th_p1', type: 'pillar', dx: -195, dy: -135 },
        { id: 'cit_th_p2', type: 'pillar', dx: -195, dy: 135 },
        { id: 'cit_th_p3', type: 'pillar', dx: 195, dy: -135 },
        { id: 'cit_th_p4', type: 'pillar', dx: 195, dy: 135 },
        { id: 'cit_th_b1', type: 'brazier_stand', dx: -265, dy: -95 },
        { id: 'cit_th_b2', type: 'brazier_stand', dx: -265, dy: 95 },
        { id: 'cit_th_b3', type: 'brazier_stand', dx: 255, dy: -95 },
        { id: 'cit_th_b4', type: 'brazier_stand', dx: 255, dy: 95 },
        { id: 'cit_th_drum', type: 'war_drum', dx: 225, dy: 0 },
        { id: 'cit_th_wall_s', type: 'ruined_wall', dx: 0, dy: 255, w: 220, h: 40 },
      ],
      enemies: [
        {
          id: 'boss_xiewujiu',
          archetype: 'xiewujiu',
          faction: 'citadel',
          isBoss: true,
          name: '玄墨大都督 · 谢无咎',
          shortName: '谢无咎',
          dx: 65,
          dy: 0,
          aggroX: 29060,
          patrolOffsets: [[65, 0]],
        },
      ],
    },
  ],

  // === 2 处四问精雕据点（与 citadelBattleState.js 稳定 ID 100% 一致）===
  strongholds: [
    {
      id: 'cit_front_gate_bastion',
      name: '凉州总坛 · 正门玄铁盾阵',
      anchor: { x: 26800, y: 9600 },
      radius: 680,
      beacons: [
        { type: 'red_banner', dx: -145, dy: -145 },
        { type: 'red_banner', dx: -145, dy: 145 },
      ],
      scene: {
        routine: 'citadel_front_shield_wall',
        overhearLines: [
          ['cit_shield_gate_1', '玄铁重盾排满正门！只要严将军的铁闸军还在，谁也冲不破这道墙！'],
          ['cit_shield_gate_2', '听闻南边暗渠水声不对劲……城内火药库怕不是出事了？'],
        ],
      },
      approaches: ['ally_yantuo_remove_shields', 'south_or_north_flank_bypass', 'frontal_guard_break'],
      props: [
        { id: 'cit_fg_tower_n', type: 'gate_tower', dx: 135, dy: -195 },
        { id: 'cit_fg_tower_s', type: 'gate_tower', dx: 135, dy: 195 },
        { id: 'cit_fg_wall_n', type: 'ruined_wall', dx: -95, dy: -185, w: 165, h: 38 },
        { id: 'cit_fg_wall_s', type: 'ruined_wall', dx: -95, dy: 185, w: 165, h: 38 },
        { id: 'cit_fg_p1', type: 'pillar', dx: -35, dy: -95 },
        { id: 'cit_fg_p2', type: 'pillar', dx: -35, dy: 95 },
        { id: 'cit_fg_oil1', type: 'oil_jar', dx: 45, dy: -55 },
        { id: 'cit_fg_oil2', type: 'oil_jar', dx: 45, dy: 55 },
        { id: 'cit_fg_braz1', type: 'brazier_stand', dx: -165, dy: -85 },
        { id: 'cit_fg_braz2', type: 'brazier_stand', dx: -165, dy: 85 },
      ],
      enemies: [
        // 4 名正门玄铁盾阵（严拓结盟时由 citadelBattleState.js 幂等撤除）
        { id: 'cit_shield_gate_1', role: 'front_shield', archetype: 'shieldman', faction: 'citadel', name: '总坛玄铁盾卫', dx: -85, dy: -80, patrolOffsets: [[-85, -80], [-25, -60]] },
        { id: 'cit_shield_gate_2', role: 'front_shield', archetype: 'shieldman', faction: 'citadel', name: '总坛玄铁盾卫', dx: -85, dy: -22, patrolOffsets: [[-85, -22], [-25, -15]] },
        { id: 'cit_shield_gate_3', role: 'front_shield', archetype: 'shieldman', faction: 'citadel', name: '总坛玄铁盾卫', dx: -85, dy: 28, patrolOffsets: [[-85, 28], [-25, 20]] },
        { id: 'cit_shield_gate_4', role: 'front_shield', archetype: 'shieldman', faction: 'citadel', name: '总坛玄铁盾卫', dx: -85, dy: 84, patrolOffsets: [[-85, 84], [-25, 65]] },
        // 门楼常驻亲卒
        { id: 'cit_gate_vanguard_1', archetype: 'spearman', faction: 'citadel', name: '正门玄墨枪卫', dx: 75, dy: -65, patrolOffsets: [[75, -65], [140, -35]] },
        { id: 'cit_gate_vanguard_2', archetype: 'raider', faction: 'citadel', name: '正门玄墨刀卫', dx: 75, dy: 65, patrolOffsets: [[75, 65], [140, 35]] },
      ],
      aftermath: {
        clearFact: 'poi_cit_front_gate_cleared',
      },
    },
    {
      id: 'cit_outer_rampart_court',
      name: '总坛外城 · 箭楼火药阵',
      anchor: { x: 28120, y: 9600 },
      radius: 740,
      beacons: [
        { type: 'black_smoke', dx: 120, dy: -165, height: 340 },
        { type: 'patrol_lantern', dx: -140, dy: -120 },
      ],
      scene: {
        routine: 'citadel_rampart_alert',
        overhearLines: [
          ['cit_archer_wall_1', '箭楼火箭上弦！大都督正在内殿玄墨坛候着那个黑斗笠！'],
          ['cit_bomber_1', '火药库刚运来的赤硝雷——若南渠真泄了水，这些雷可就全废了！'],
        ],
      },
      approaches: ['high_ground_plunge', 'ally_shen_halve_archers', 'flood_suppress_powder', 'pillar_deflect_advance'],
      props: [
        // P3 总坛外城北翼高台（L2.56，顺西侧石阶登台，居高克制箭楼与火药阵！）
        { id: 'cit_oc_terrace_wall', type: 'ruined_wall', dx: -115, dy: -425, w: 114, h: 32 },
        { id: 'cit_oc_terrace_reeds', type: 'reed_patch', dx: 0, dy: -385, rx: 106, ry: 42 },
        { id: 'cit_oc_terrace_lan', type: 'stone_lantern', dx: 82, dy: -400 },
        { id: 'cit_oc_tower_n', type: 'watchtower', dx: 45, dy: -225 },
        { id: 'cit_oc_tower_s', type: 'watchtower', dx: 45, dy: 225 },
        { id: 'cit_oc_p1', type: 'pillar', dx: -135, dy: -105 },
        { id: 'cit_oc_p2', type: 'pillar', dx: -135, dy: 105 },
        { id: 'cit_oc_p3', type: 'pillar', dx: 115, dy: -105 },
        { id: 'cit_oc_p4', type: 'pillar', dx: 115, dy: 105 },
        { id: 'cit_oc_oil1', type: 'oil_jar', dx: -35, dy: -45 },
        { id: 'cit_oc_oil2', type: 'oil_jar', dx: -35, dy: 45 },
        { id: 'cit_oc_bar1', type: 'barricade', dx: -185, dy: -45 },
        { id: 'cit_oc_bar2', type: 'barricade', dx: -185, dy: 45 },
        { id: 'cit_oc_drum', type: 'war_drum', dx: 165, dy: -165 },
        { id: 'cit_oc_rack', type: 'weapon_rack', dx: 165, dy: 165 },
      ],
      enemies: [
        // 6 名城头弓手（沈孤鸿结盟精确撤除 halfGroup==='B'；老陈支线压制 cit_archer_wall_1）
        { id: 'cit_archer_wall_1', role: 'wall_archer', halfGroup: 'A', archetype: 'archer', faction: 'citadel', name: '北箭楼玄墨弓手', dx: -65, dy: -175, patrolOffsets: [[-65, -175], [15, -165]] },
        { id: 'cit_archer_wall_2', role: 'wall_archer', halfGroup: 'B', archetype: 'archer', faction: 'citadel', name: '北箭楼玄墨弓手', dx: 95, dy: -175, patrolOffsets: [[95, -175], [35, -155]] },
        { id: 'cit_archer_wall_3', role: 'wall_archer', halfGroup: 'A', archetype: 'archer', faction: 'citadel', name: '南箭楼玄墨弓手', dx: -65, dy: 175, patrolOffsets: [[-65, 175], [15, 165]] },
        { id: 'cit_archer_wall_4', role: 'wall_archer', halfGroup: 'B', archetype: 'archer', faction: 'citadel', name: '南箭楼玄墨弓手', dx: 95, dy: 175, patrolOffsets: [[95, 175], [35, 155]] },
        { id: 'cit_archer_wall_5', role: 'wall_archer', halfGroup: 'A', archetype: 'archer', faction: 'citadel', name: '内门北哨弓', dx: 195, dy: -95, patrolOffsets: [[195, -95], [155, -65]] },
        { id: 'cit_archer_wall_6', role: 'wall_archer', halfGroup: 'B', archetype: 'archer', faction: 'citadel', name: '内门南哨弓', dx: 195, dy: 95, patrolOffsets: [[195, 95], [155, 65]] },
        // 2 名火药阵地兵（赤苇结盟分洪后火雷受潮哑火）
        { id: 'cit_bomber_1', role: 'powder_unit', archetype: 'bomber', faction: 'citadel', name: '总坛火雷校尉', dx: -15, dy: -70, patrolOffsets: [[-15, -70], [65, -45]] },
        { id: 'cit_bomber_2', role: 'powder_unit', archetype: 'bomber', faction: 'citadel', name: '总坛火雷校尉', dx: -15, dy: 70, patrolOffsets: [[-15, 70], [65, 45]] },
        // 2 名内殿玄墨亲卫
        { id: 'cit_guard_inner_1', role: 'inner_guard', archetype: 'spearman', faction: 'citadel', name: '玄墨内殿枪卫', dx: 155, dy: -28, patrolOffsets: [[155, -28], [85, -18]] },
        { id: 'cit_guard_inner_2', role: 'inner_guard', archetype: 'raider', faction: 'citadel', name: '玄墨内殿死士', dx: 155, dy: 28, patrolOffsets: [[155, 28], [85, 18]] },
      ],
      aftermath: {
        clearFact: 'poi_cit_outer_court_cleared',
      },
    },
  ],

  // === 3 处轻量探索目标 ===
  microbeats: [
    {
      id: 'mb_cit_hundred_stairs',
      name: '百级玄石登阶碑',
      anchor: { x: 25360, y: 9600 },
      beacons: [{ type: 'patrol_lantern', dx: -65, dy: -85 }],
      props: [
        { id: 'cit_mb1_b1', type: 'brazier_stand', dx: -110, dy: -95 },
        { id: 'cit_mb1_b2', type: 'brazier_stand', dx: -110, dy: 95 },
        { id: 'cit_mb1_b3', type: 'brazier_stand', dx: 120, dy: -95 },
        { id: 'cit_mb1_b4', type: 'brazier_stand', dx: 120, dy: 95 },
        {
          id: 'cit_mb1_stele',
          type: 'story_spot',
          dx: -20,
          dy: -105,
          title: '百级玄石阶御敕碑',
          lines: [
            '「凉州镇抚总坛重地，闲人止步。越百级玄石阶者，玄墨亲卫格杀勿论。」',
            '（阶旁残火尚未熄灭，可于营火处重锻横刀、易铭整备后再赴终战。）',
          ],
        },
      ],
      enemies: [
        { id: 'cit_stair_guard_1', archetype: 'spearman', faction: 'citadel', name: '玄石阶守卫', dx: 140, dy: -35, patrolOffsets: [[140, -35], [60, -25]] },
        { id: 'cit_stair_guard_2', archetype: 'raider', faction: 'citadel', name: '玄石阶刀卒', dx: 140, dy: 35, patrolOffsets: [[140, 35], [60, 25]] },
      ],
    },
    {
      id: 'mb_cit_inner_courtyard_rest',
      name: '总坛偏院 · 三路汇合庭',
      anchor: { x: 27450, y: 9650 },
      beacons: [{ type: 'white_smoke', dx: 0, dy: -35, height: 220 }],
      props: [
        { id: 'cit_mb2_wall_n', type: 'ruined_wall', dx: -35, dy: -125, w: 140, h: 34 },
        { id: 'cit_mb2_rack', type: 'weapon_rack', dx: 85, dy: -95 },
        {
          id: 'cit_mb2_note',
          type: 'story_spot',
          dx: -95,
          dy: -45,
          title: '总坛三路汇合残札',
          lines: [
            '「东走百级玄石阶、南穿水门暗道、北落绝壁长索，三路皆汇于此偏院。点亮偏院残火，便可直面内殿谢无咎。」',
          ],
        },
      ],
      enemies: [],
    },
    {
      id: 'mb_cit_flank_watch',
      name: '总坛北翼回廊哨',
      anchor: { x: 27620, y: 8860 },
      beacons: [{ type: 'patrol_lantern', dx: 45, dy: -40 }],
      props: [
        { id: 'cit_mb3_p1', type: 'pillar', dx: -65, dy: -35 },
        { id: 'cit_mb3_oil', type: 'oil_jar', dx: 35, dy: 25 },
        { id: 'cit_mb3_bar', type: 'barricade', dx: -45, dy: 55 },
      ],
      enemies: [
        { id: 'cit_flank_guard_1', archetype: 'hookman', faction: 'citadel', name: '北廊暗钩手', dx: 55, dy: -20, patrolOffsets: [[55, -20], [-25, 20]] },
        { id: 'cit_flank_guard_2', archetype: 'raider', faction: 'citadel', name: '北廊游哨', dx: -65, dy: 30, patrolOffsets: [[-65, 30], [20, 45]] },
      ],
    },
  ],
});
