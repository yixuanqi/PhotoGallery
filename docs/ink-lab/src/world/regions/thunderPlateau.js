// Phase E3-R1 / N1 · 紫电雷台（thunder_plateau · 首亚区「引雷古庙」）独立生态区域规范
// - 严禁复用沙漠/雨林/草原物件与兵种，全部采用紫电雷台原生水墨图元与「导电 × 避雷」机关；
// - 严格贯彻马远/夏圭“一角半边”反对称构图（主体聚于西北/西/西南，东/东南保留 ~35% 云渊留白，Gate Q1 镜像率 <= 15%，Gate E3-d 0 违规）；
// - 承接「断雷铁索桥 → 登台古道 (37600,6200)」向东南自然步入引雷古庙 (39200,6800)，内藏「辟雷玄羽衣 (attire_thunder_robe)」神龛 (39465,6720)。

export const THUNDER_PLATEAU_REGION_SPEC = Object.freeze({
  id: 'thunder_plateau',
  name: '紫电雷台',
  campfireIds: ['camp_thunder_temple'],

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
  ],

  microbeats: [],
});
