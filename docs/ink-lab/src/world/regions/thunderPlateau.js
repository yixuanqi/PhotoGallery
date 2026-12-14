// Phase E3-R1 / N1 · 紫电雷台（thunder_plateau · 首亚区「引雷古庙」）独立生态区域规范
// - 严禁复用沙漠/雨林/草原物件与兵种，全部采用紫电雷台原生水墨图元与「导电 × 避雷」机关；
// - 严格贯彻马远/夏圭“一角半边”反对称构图（主体聚于西北/西/西南，东/东南保留 ~35% 云渊留白，Gate Q1 镜像率 <= 15%，Gate E3-d 0 违规）；
// - 承接「断雷铁索桥 → 登台古道 (37600,6200)」向东南自然步入引雷古庙 (39200,6800)，内藏「辟雷玄羽衣 (attire_thunder_robe)」神龛 (39465,6720)。

export const THUNDER_PLATEAU_REGION_SPEC = Object.freeze({
  id: 'thunder_plateau',
  name: '紫电雷台',
  campfireIds: ['camp_thunder_temple', 'camp_thunder_rift', 'camp_thunder_sanctum'],

  strongholds: [
    {
      id: 'th_thunder_temple',
      name: '引雷古庙',
      anchor: { x: 39200, y: 6800 },
      radius: 760,
      beacons: [
        { type: 'patrol_lantern', dx: -165, dy: -115 },
      ],
      scene: {
        routine: 'temple_silent',
        overhearLines: [
          ['th_tt_1', '雷台风急，古庙三根引雷铜柱下埋着赤铜磁脉，一动便牵连成环。'],
        ],
      },
      approaches: ['copper_conductor_chain', 'thunder_bell_ward', 'east_cliff_bypass'],
      props: [
        // ① 西北-正北主景组：焦石引雷古庙残殿（非对称一主一辅错落体量）+ 焦电古松框景
        { id: 'th_tt_ruin_main',   type: 'thunder_temple_ruin',  dx: -185, dy: -165, scale: 1.22 }, // (39015, 6635)
        { id: 'th_tt_ruin_side',   type: 'thunder_temple_ruin',  dx:   42, dy: -225, scale: 0.88 }, // (39242, 6575)
        { id: 'th_tt_tree_nw',     type: 'thunder_charred_tree', dx: -445, dy: -210, scale: 1.28 }, // (38755, 6590)
        { id: 'th_tt_tree_sw',     type: 'thunder_charred_tree', dx: -485, dy:  185, scale: 1.06 }, // (38715, 6985)

        // ② 错落玄武岩峰与残断古铜柱（西密东疏，完全打破左右镜像对称！）
        { id: 'th_tt_spire_w1',    type: 'basalt_spire',         dx: -365, dy:  -45, scale: 1.34 }, // (38835, 6755)
        { id: 'th_tt_spire_n1',    type: 'basalt_spire',         dx:  215, dy: -275, scale: 1.04 }, // (39415, 6525)
        { id: 'th_tt_spire_s1',    type: 'basalt_spire',         dx: -160, dy:  315, scale: 1.18 }, // (39040, 7115)
        { id: 'th_tt_pillar_nw',   type: 'thunder_pillar',       dx: -295, dy: -285, scale: 1.16 }, // (38905, 6515)
        { id: 'th_tt_pillar_se',   type: 'thunder_pillar',       dx:  165, dy:  230, scale: 0.94 }, // (39365, 7030)

        // ③ 原生交互机关链：3 座古铜引雷柱 + 2 道赤铜磁矿脉 + 2 座避雷古铜铃（错落三角与斜脉，零对称！）
        { id: 'th_tt_cond_w',      type: 'copper_conductor',     dx: -135, dy:   38, scale: 1.12 }, // (39065, 6838)
        { id: 'th_tt_cond_mid',    type: 'copper_conductor',     dx:   62, dy:  -42, scale: 1.04 }, // (39262, 6758)
        { id: 'th_tt_cond_ne',     type: 'copper_conductor',     dx:  228, dy: -115, scale: 0.96 }, // (39428, 6685)
        { id: 'th_tt_vein_1',      type: 'magnet_vein',          dx:  -42, dy:   -4, scale: 1.16 }, // (39158, 6796)
        { id: 'th_tt_vein_2',      type: 'magnet_vein',          dx:  142, dy:  -82, scale: 1.06 }, // (39342, 6718)
        { id: 'th_tt_bell_sw',     type: 'thunder_bell',         dx: -200, dy:   95, scale: 1.08 }, // (39000, 6895)
        { id: 'th_tt_bell_e',      type: 'thunder_bell',         dx:  118, dy:  112, scale: 0.96 }, // (39318, 6912)

        // ④ 接地焦岩碎石（强化景组咬合，东/东南保留开阔云海留白，营火 38895,7035 与神龛 39465,6720 净空 >= 115px！）
        { id: 'th_tt_scree_1',     type: 'thunder_scree_rock',   dx: -295, dy:   62, scale: 1.14 }, // (38905, 6862)
        { id: 'th_tt_scree_2',     type: 'thunder_scree_rock',   dx:  -38, dy: -145, scale: 0.96 }, // (39162, 6655)
        { id: 'th_tt_scree_3',     type: 'thunder_scree_rock',   dx:   24, dy:  195, scale: 1.08 }, // (39224, 6995)
      ],
      enemies: [],
      aftermath: { clearFact: 'poi_th_thunder_temple_visited' },
    },
    {
      id: 'th_magnet_rift',
      name: '磁矿裂谷',
      anchor: { x: 43800, y: 8200 },
      radius: 780,
      beacons: [
        { type: 'patrol_lantern', dx: -175, dy: -90 },
      ],
      scene: {
        routine: 'thunder_patrol',
        overhearLines: [
          ['th_mr_1', '赤铜矿脉下的余电越来越燥，莫让生人拿重器劈响引雷柱！'],
          ['th_mr_2', '西南口那口避雷铜铃一响便会泄电，叫磁锤力士盯住那条石道。'],
        ],
      },
      approaches: ['copper_conductor_chain', 'thunder_bell_stun', 'east_cliff_flank'],
      props: [
        // ① 西北-正北焦岩裂谷残殿与焦松框景（严格非对称错落，东侧 ~35% 留白！）
        { id: 'th_mr_ruin_nw',     type: 'thunder_temple_ruin',  dx: -245, dy: -195, scale: 1.16 }, // (43555, 8005)
        { id: 'th_mr_tree_nw',     type: 'thunder_charred_tree', dx: -475, dy: -145, scale: 1.24 }, // (43325, 8055)
        { id: 'th_mr_tree_sw',     type: 'thunder_charred_tree', dx: -305, dy:  345, scale: 1.08 }, // (43495, 8545)
        { id: 'th_mr_spire_n',     type: 'basalt_spire',         dx:   75, dy: -285, scale: 1.32 }, // (43875, 7915)
        { id: 'th_mr_spire_w',     type: 'basalt_spire',         dx: -335, dy:   15, scale: 1.12 }, // (43465, 8215)
        { id: 'th_mr_spire_s',     type: 'basalt_spire',         dx: -135, dy:  295, scale: 1.20 }, // (43665, 8495)
        { id: 'th_mr_pillar_ne',   type: 'thunder_pillar',       dx:  245, dy: -195, scale: 1.10 }, // (44045, 8005)

        // ② 磁矿导电阵：3 古铜引雷柱 + 3 赤铜磁矿脉 + 2 避雷古铜铃（斜向错落，零对称！）
        { id: 'th_mr_cond_w',      type: 'copper_conductor',     dx: -165, dy:   55, scale: 1.12 }, // (43635, 8255)
        { id: 'th_mr_cond_mid',    type: 'copper_conductor',     dx:   25, dy:  -45, scale: 1.04 }, // (43825, 8155)
        { id: 'th_mr_cond_se',     type: 'copper_conductor',     dx:  245, dy:  148, scale: 0.96 }, // (44045, 8348)
        { id: 'th_mr_vein_1',      type: 'magnet_vein',          dx:  -72, dy:   12, scale: 1.18 }, // (43728, 8212)
        { id: 'th_mr_vein_2',      type: 'magnet_vein',          dx:  145, dy:   82, scale: 1.10 }, // (43945, 8282)
        { id: 'th_mr_vein_3',      type: 'magnet_vein',          dx:  -48, dy:  155, scale: 1.02 }, // (43752, 8355)
        { id: 'th_mr_bell_sw',     type: 'thunder_bell',         dx: -245, dy:  165, scale: 1.06 }, // (43555, 8365)
        { id: 'th_mr_bell_ne',     type: 'thunder_bell',         dx:  155, dy: -155, scale: 0.96 }, // (43955, 8045)

        // ③ 焦岩碎石接地咬合
        { id: 'th_mr_scree_1',     type: 'thunder_scree_rock',   dx: -285, dy:  -72, scale: 1.12 },
        { id: 'th_mr_scree_2',     type: 'thunder_scree_rock',   dx:   95, dy:  195, scale: 1.06 },
      ],
      enemies: [
        // 5 名紫电雷台原生零斗笠兵种（3×引雷铜卒 + 2×磁锤力士）
        { id: 'th_mr_e1', archetype: 'thunder_halberdier', faction: 'thunder', name: '裂谷引雷铜卒', dx: -115, dy:   85, patrolOffsets: [[-115, 85], [-210, 115]] },
        { id: 'th_mr_e2', archetype: 'thunder_halberdier', faction: 'thunder', name: '赤脉巡雷铜卒', dx:   85, dy:  -85, patrolOffsets: [[85, -85], [165, -25]] },
        { id: 'th_mr_e3', archetype: 'thunder_halberdier', faction: 'thunder', name: '古殿守雷铜卒', dx: -195, dy: -115, patrolOffsets: [[-195, -115], [-95, -135]] },
        { id: 'th_mr_e4', archetype: 'magnet_bruiser',     faction: 'thunder', name: '磁脉重锤力士', dx:   15, dy:   38, patrolOffsets: [[15, 38], [110, 62]] },
        { id: 'th_mr_e5', archetype: 'magnet_bruiser',     faction: 'thunder', name: '焦岩磁锤力士', dx:  215, dy:  135, patrolOffsets: [[215, 135], [145, 165]] },
      ],
      aftermath: { clearFact: 'poi_th_magnet_rift_cleared' },
    },
    {
      id: 'th_thunder_sanctum',
      name: '天穹雷坛',
      anchor: { x: 46200, y: 11800 },
      radius: 820,
      beacons: [
        { type: 'patrol_lantern', dx: -260, dy: -160 },
      ],
      scene: {
        routine: 'thunder_boss',
        overhearLines: [
          ['th_ts_1', '九霄伏雷君就在雷坛正中，四根古铜引雷柱便是破他贯穹雷突的借力所在。'],
        ],
      },
      approaches: ['copper_pillar_overload', 'arc_blade_reflect', 'ritual_heavy_interrupt'],
      props: [
        // ① 西/西北框景古雷坛残阙与焦松（东/东南 ~36% 决战游斗留白！）
        { id: 'th_ts_ruin_nw',     type: 'thunder_temple_ruin',  dx: -335, dy: -245, scale: 1.24 }, // (45865, 11555)
        { id: 'th_ts_tree_w',      type: 'thunder_charred_tree', dx: -485, dy:   45, scale: 1.22 }, // (45715, 11845)
        { id: 'th_ts_spire_nw',    type: 'basalt_spire',         dx: -145, dy: -335, scale: 1.36 }, // (46055, 11465)
        { id: 'th_ts_spire_sw',    type: 'basalt_spire',         dx: -355, dy:  275, scale: 1.18 }, // (45845, 12075)
        { id: 'th_ts_spire_n',     type: 'basalt_spire',         dx:  255, dy: -305, scale: 1.06 }, // (46455, 11495)

        // ② 决战坛 4 座错落古铜引雷柱（诱撞「雷霆贯穹突」天雷反噬大破势！）+ 2 道赤铜磁脉 + 1 避雷铜铃
        { id: 'th_ts_cond_nw',     type: 'copper_conductor',     dx: -165, dy: -135, scale: 1.14 }, // (46035, 11665)
        { id: 'th_ts_cond_sw',     type: 'copper_conductor',     dx: -195, dy:  155, scale: 1.08 }, // (46005, 11955)
        { id: 'th_ts_cond_ne',     type: 'copper_conductor',     dx:  195, dy: -115, scale: 1.02 }, // (46395, 11685)
        { id: 'th_ts_cond_se',     type: 'copper_conductor',     dx:  145, dy:  205, scale: 0.98 }, // (46345, 12005)
        { id: 'th_ts_vein_w',      type: 'magnet_vein',          dx: -182, dy:   15, scale: 1.16 }, // (46018, 11815)
        { id: 'th_ts_vein_n',      type: 'magnet_vein',          dx:   24, dy: -145, scale: 1.08 }, // (46224, 11655)
        { id: 'th_ts_bell_w',      type: 'thunder_bell',         dx: -330, dy:  -38, scale: 1.06 }, // (45870, 11762)

        // ③ 焦岩碎石接地咬合
        { id: 'th_ts_scree_1',     type: 'thunder_scree_rock',   dx: -275, dy:  195, scale: 1.12 },
        { id: 'th_ts_scree_2',     type: 'thunder_scree_rock',   dx:   55, dy:  285, scale: 1.04 },
      ],
      enemies: [
        { id: 'boss_thunder_lord', archetype: 'thunder_lord', faction: 'thunder', isBoss: true, name: '九霄伏雷君 · 陆沧霆', dx: 80, dy: -10, aggroX: 45880 },
      ],
      aftermath: { clearFact: 'boss_thunder_defeated' },
    },
  ],

  microbeats: [],
});
