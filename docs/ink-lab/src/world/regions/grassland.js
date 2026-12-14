// Phase E2-R1: 苍茫大草原（grassland · 牧野长风驿首关）独立生态区域规范
// - 严禁复用沙漠物件/常规兵种，全部采用草原原生离线水墨图元与零斗笠原生兵种（苍原猎狼 / 牧野风斥候）；
// - 布局严格对齐 16:9 白盒草图：北望烽台(15800,24600) × 中央长风废弃驿馆(15860,24830) × 西南夯土残垒与高草潜行区 × 南营火(15580,25120) × 东南古牧试炼碑(16045,25095) × 东侧强劲西风带顺风走廊(~35%留白)。

export const GRASSLAND_REGION_SPEC = Object.freeze({
  id: 'grassland',
  name: '苍茫大草原',
  campfireIds: ['camp_grassland_relay', 'camp_grassland_ford', 'camp_grassland_fort', 'camp_grassland_megalith'],

  strongholds: [
    {
      id: 'gr_changfeng_relay',
      name: '牧野长风驿',
      anchor: { x: 15860, y: 24830 },
      radius: 740,
      beacons: [
        { type: 'patrol_lantern', dx: -48, dy: 42 },
      ],
      scene: {
        routine: 'steppe_watch',
        overhearLines: [
          ['gr_cf_1', '西风越刮越烈，老榆树东边那道古牧道顺风跑起来快得很。'],
          ['gr_cf_2', '西南夯土墙外的高草里刚才有动静，莫让孤狼和外客摸进驿院！'],
        ],
      },
      approaches: ['tall_grass_stealth', 'westerly_gale_flank', 'relay_courtyard_breach'],
      props: [
        // ① 中央「长风驿 · 废弃驿馆」L 形非对称残构 + 错落体量景组（打破夯土墙与拴马桩左右镜像！）
        { id: 'gr_cf_ruin_main', type: 'steppe_relay_ruin',    dx:  -52, dy:  -52, scale: 1.14 }, // (15808, 24778)
        { id: 'gr_cf_ruin_east', type: 'steppe_relay_ruin',    dx:  112, dy:  -12, scale: 0.88 }, // (15972, 24818)
        { id: 'gr_cf_wall_yard', type: 'steppe_earth_wall',    dx: -145, dy:   48, scale: 1.06 }, // (15715, 24878)
        { id: 'gr_cf_wall_se',   type: 'steppe_earth_wall',    dx:  125, dy:  118, scale: 0.86 }, // (15985, 24948)
        { id: 'gr_cf_post_w',    type: 'steppe_hitching_post', dx:  -76, dy:   76, scale: 1.08 }, // (15784, 24906)
        { id: 'gr_cf_post_e',    type: 'steppe_hitching_post', dx:   36, dy:   26, scale: 0.90 }, // (15896, 24856)
        { id: 'gr_cf_elm_e',     type: 'steppe_elm',           dx:  262, dy:  -44, scale: 1.32 }, // (16122, 24786)
        { id: 'gr_cf_wagon_e',   type: 'steppe_wagon',         dx:  218, dy:   82, scale: 1.06 }, // (16078, 24912)

        // ② 西南「风蚀夯土残垒」与大片高草潜行区（拉大老榆与草丛体量错落，强化景组聚生！）
        { id: 'gr_cf_wall_sw1',  type: 'steppe_earth_wall',    dx: -528, dy:  112, scale: 1.14 }, // (15332, 24942)
        { id: 'gr_cf_wall_sw2',  type: 'steppe_earth_wall',    dx: -418, dy:  224, scale: 0.90 }, // (15442, 25054)
        { id: 'gr_cf_elm_sw',    type: 'steppe_elm',           dx: -595, dy:   38, scale: 1.28 }, // (15265, 24868)
        { id: 'gr_cf_grass_1',   type: 'steppe_tall_grass',    dx: -415, dy:   55, scale: 1.32 }, // (15445, 24885)
        { id: 'gr_cf_grass_2',   type: 'steppe_tall_grass',    dx: -335, dy:  135, scale: 1.12 }, // (15525, 24965)
        { id: 'gr_cf_grass_3',   type: 'steppe_tall_grass',    dx: -495, dy:  245, scale: 1.26 }, // (15365, 25075)
        { id: 'gr_cf_grass_4',   type: 'steppe_tall_grass',    dx: -205, dy:  155, scale: 0.98 }, // (15655, 24985)
        { id: 'gr_cf_grass_5',   type: 'steppe_tall_grass',    dx: -115, dy:  235, scale: 1.18 }, // (15745, 25065)
        { id: 'gr_cf_grass_6',   type: 'steppe_tall_grass',    dx:  295, dy:  185, scale: 1.06 }, // (16155, 25015)

        // ③ 东南古牧试炼碑周边野花与风丘点缀（严守营火 15580,25120 115px 与试炼碑 16045,25095 净空！）
        { id: 'gr_cf_flower_1',  type: 'steppe_wildflower',    dx:  105, dy:  235, scale: 1.20 }, // (15965, 25065)
        { id: 'gr_cf_flower_2',  type: 'steppe_wildflower',    dx:  245, dy:  285, scale: 0.96 }, // (16105, 25115)
        { id: 'gr_cf_flower_3',  type: 'steppe_wildflower',    dx:  -25, dy:  295, scale: 1.14 }, // (15835, 25125)
        { id: 'gr_cf_flower_4',  type: 'steppe_wildflower',    dx: -275, dy:   35, scale: 0.92 }, // (15585, 24865)
      ],
      enemies: [
        // 5 名草原原生零斗笠兵种（2×苍原猎狼 + 3×牧野风斥候），按白盒草图巡逻路径生态布防！
        { id: 'gr_cf_e1', archetype: 'steppe_wolf',  faction: 'grassland', name: '高草苍原猎狼', dx: -365, dy:  105, patrolOffsets: [[-365, 105], [-210, 175]] },
        { id: 'gr_cf_e2', archetype: 'steppe_wolf',  faction: 'grassland', name: '古道游弋猎狼', dx:  290, dy:  125, patrolOffsets: [[290, 125], [155, 195]] },
        { id: 'gr_cf_e3', archetype: 'steppe_scout', faction: 'grassland', name: '长风驿风斥候', dx:   12, dy:   82, patrolOffsets: [[12, 82], [-88, 128]] },
        { id: 'gr_cf_e4', archetype: 'steppe_scout', faction: 'grassland', name: '古牧道巡哨',   dx:  155, dy:   32, patrolOffsets: [[155, 32], [245, 125]] },
        { id: 'gr_cf_e5', archetype: 'steppe_scout', faction: 'grassland', name: '残垒伏草斥候', dx: -445, dy:  175, patrolOffsets: [[-445, 175], [-345, 195]] },
      ],
      aftermath: { clearFact: 'poi_gr_changfeng_relay_cleared' },
    },
    {
      id: 'gr_reed_bend_ford',
      name: '弯河芦苇渡',
      anchor: { x: 18200, y: 26560 }, // Phase E2-R2 苍茫大草原方案 A 水陆古渡（Gate E3-d 永久 0 违规！）
      radius: 760,
      beacons: [
        { type: 'patrol_lantern', dx: -365, dy: 215 },
      ],
      scene: {
        routine: 'steppe_watch',
        overhearLines: [
          ['gr_rb_1', '木桩桥头盯紧些，别让生人趁西风放火烧了渡口干草捆！'],
          ['gr_rb_2', '东边河心沙洲有老石头能趟过去，叫猎狼守住芦苇洲头。'],
        ],
      },
      approaches: ['wooden_bridge_charge', 'sandbar_stones_flank', 'hay_bale_downwind_fire', 'reed_stealth_ambush'],
      props: [
        // ① 南岸渡口残屋、斜置风蚀夯土墙、破损篷车与北岸拴马桩
        { id: 'gr_rb_ruin_s',    type: 'steppe_relay_ruin',     dx: -365, dy:  270, scale: 1.04 },
        { id: 'gr_rb_wall_sw',   type: 'steppe_earth_wall',     dx: -555, dy:  215, scale: 1.00 },
        { id: 'gr_rb_wall_se',   type: 'steppe_earth_wall',     dx:  -85, dy:  245, scale: 1.02 },
        { id: 'gr_rb_wagon_s',   type: 'steppe_wagon',          dx: -220, dy:  315, scale: 1.06 },
        { id: 'gr_rb_post_n',    type: 'steppe_hitching_post',  dx: -520, dy: -145, scale: 1.02 },
        // ② 北岸废旧木渡口与半搁浅木舟（riparian 亲水岸带！）
        { id: 'gr_rb_pier_n',    type: 'steppe_ferry_pier',     dx: -135, dy: -115, scale: 1.04 },
        // ③ 临水古垂柳（riparian）+ 框景风摧老榆（保留东北 ~35% 开阔惊鹿留白！）
        { id: 'gr_rb_willow_n',  type: 'steppe_weeping_willow', dx: -285, dy:  -65, scale: 1.18 },
        { id: 'gr_rb_willow_s',  type: 'steppe_weeping_willow', dx:   25, dy:  175, scale: 1.16 },
        { id: 'gr_rb_willow_e',  type: 'steppe_weeping_willow', dx:  495, dy:  108, scale: 1.14 },
        { id: 'gr_rb_elm_nw',    type: 'steppe_elm',            dx: -760, dy: -130, scale: 1.20 },
        { id: 'gr_rb_elm_sw',    type: 'steppe_elm',            dx: -635, dy:  335, scale: 1.24 },
        { id: 'gr_rb_elm_se',    type: 'steppe_elm',            dx:  640, dy:  255, scale: 1.22 },
        // ④ 沿岸秋金芦苇荡（riparian 真潜行隐匿！）
        { id: 'gr_rb_reed_nw',   type: 'steppe_reed_bed',       dx: -585, dy:  -55, scale: 1.16 },
        { id: 'gr_rb_reed_n',    type: 'steppe_reed_bed',       dx:   15, dy: -132, scale: 1.20 },
        { id: 'gr_rb_reed_ne',   type: 'steppe_reed_bed',       dx:  430, dy: -168, scale: 1.18 },
        { id: 'gr_rb_reed_s1',   type: 'steppe_reed_bed',       dx: -160, dy:  155, scale: 1.16 },
        { id: 'gr_rb_reed_s2',   type: 'steppe_reed_bed',       dx:  125, dy:  140, scale: 1.18 },
        // ⑤ 高草潜行海与野花点染
        { id: 'gr_rb_grass_nw',  type: 'steppe_tall_grass',     dx: -515, dy: -205, scale: 1.16 },
        { id: 'gr_rb_grass_n',   type: 'steppe_tall_grass',     dx: -175, dy: -225, scale: 1.20 },
        { id: 'gr_rb_grass_sw',  type: 'steppe_tall_grass',     dx: -495, dy:  315, scale: 1.20 },
        { id: 'gr_rb_grass_se',  type: 'steppe_tall_grass',     dx:  415, dy:  245, scale: 1.18 },
        { id: 'gr_rb_flower_n',  type: 'steppe_wildflower',     dx:  -55, dy: -245, scale: 1.12 },
        { id: 'gr_rb_flower_se', type: 'steppe_wildflower',     dx:  315, dy:  315, scale: 1.14 },
        // ⑥ 3 处草原原生干燥枯草捆（火锋/火星劈燃即借西风向东铺开狭长火道！）
        { id: 'gr_rb_hay_1',     type: 'steppe_hay_bale',       dx: -330, dy:  195, scale: 1.06 },
        { id: 'gr_rb_hay_2',     type: 'steppe_hay_bale',       dx: -165, dy:  215, scale: 1.04 },
        { id: 'gr_rb_hay_3',     type: 'steppe_hay_bale',       dx:  -15, dy: -195, scale: 1.04 },
      ],
      enemies: [
        // 5 名草原原生零斗笠兵种全生态伏击（零空地广场站桩！）：
        // 南桥头残屋套索牧猎 + 南岸残墙/北岸芦苇双风斥候 + 西南高草/河心沙洲双猎狼！
        { id: 'gr_rb_e1', archetype: 'lasso_hunter', faction: 'grassland', name: '古渡套索牧猎', dx: -385, dy:  188, patrolOffsets: [[-385, 188], [-320, 212]] },
        { id: 'gr_rb_e2', archetype: 'steppe_scout', faction: 'grassland', name: '南岸伏墙斥候', dx: -105, dy:  235, patrolOffsets: [[-105, 235], [-175, 255]] },
        { id: 'gr_rb_e3', archetype: 'steppe_scout', faction: 'grassland', name: '芦苇荡风斥候', dx:   30, dy: -130, patrolOffsets: [[30, -130], [-45, -155]] },
        { id: 'gr_rb_e4', archetype: 'steppe_wolf',  faction: 'grassland', name: '南渡苍原猎狼', dx: -535, dy:  270, patrolOffsets: [[-535, 270], [-425, 315]] },
        { id: 'gr_rb_e5', archetype: 'steppe_wolf',  faction: 'grassland', name: '沙洲孤狼',     dx:  215, dy:   -8, patrolOffsets: [[215, -8], [185, -14]] },
      ],
      aftermath: { clearFact: 'poi_gr_reed_bend_ford_cleared' },
    },
    {
      id: 'gr_banner_fort',
      name: '残旗古牧垒',
      anchor: { x: 22200, y: 23900 }, // Phase E2-R3 全草原 4 兵种纵深潜行与火攻战术据点（Gate E3-d 永久 0 违规！）
      radius: 780,
      beacons: [
        { type: 'warm_brazier', dx: -155, dy: -165 },
        { type: 'patrol_lantern', dx: -255, dy: 85 },
      ],
      scene: {
        routine: 'steppe_watch',
        overhearLines: [
          ['gr_bf_1', '夯锤老大就守在北风车羊圈底下，可千万别让人摸进西北高草把残旗绳斩断！'],
          ['gr_bf_2', '风口那三捆干草堆得太顺风了，要是沾了火星整座中庭都得烧穿！'],
        ],
      },
      approaches: ['nw_tall_grass_banner_drop', 'westerly_hay_fire_chain', 'east_downwind_skirmish'],
      props: [
        { id: 'gr_bf_windmill', type: 'steppe_windmill_ruin', dx: -140, dy: -250, scale: 1.06 },
        { id: 'gr_bf_ruin_nw', type: 'steppe_relay_ruin', dx: -335, dy: -215, scale: 1.02 },
        { id: 'gr_bf_ruin_ne', type: 'steppe_relay_ruin', dx: 75, dy: -175, scale: 0.96 },
        { id: 'gr_bf_wall_nw', type: 'steppe_earth_wall', dx: -520, dy: -140, scale: 1.0 },
        { id: 'gr_bf_wall_n', type: 'steppe_earth_wall', dx: -275, dy: -335, scale: 0.98 },
        { id: 'gr_bf_wall_e', type: 'steppe_earth_wall', dx: 185, dy: -55, scale: 1.0 },
        { id: 'gr_bf_wall_sw', type: 'steppe_earth_wall', dx: -380, dy: 135, scale: 1.02 },
        { id: 'gr_bf_wall_s', type: 'steppe_earth_wall', dx: -85, dy: 195, scale: 0.98 },
        { id: 'gr_bf_wall_mid', type: 'steppe_earth_wall', dx: -185, dy: -10, scale: 0.96 },
        { id: 'gr_bf_fence_n', type: 'steppe_sheepfold_fence', dx: -35, dy: -290, scale: 1.02 },
        { id: 'gr_bf_fence_ne', type: 'steppe_sheepfold_fence', dx: 175, dy: -210, scale: 0.98 },
        { id: 'gr_bf_fence_s', type: 'steppe_sheepfold_fence', dx: -225, dy: 250, scale: 1.02 },
        { id: 'gr_bf_fence_se', type: 'steppe_sheepfold_fence', dx: 95, dy: 170, scale: 1.0 },
        { id: 'gr_bf_wagon_w', type: 'steppe_wagon', dx: -355, dy: -5, scale: 1.06 },
        { id: 'gr_bf_wagon_e', type: 'steppe_wagon', dx: 35, dy: 55, scale: 1.04 },
        { id: 'gr_bf_post_w', type: 'steppe_hitching_post', dx: -465, dy: 25, scale: 1.0 },
        { id: 'gr_bf_elm_nw', type: 'steppe_elm', dx: -655, dy: -235, scale: 1.22 },
        { id: 'gr_bf_elm_ne', type: 'steppe_elm', dx: 185, dy: -355, scale: 1.18 },
        { id: 'gr_bf_elm_sw', type: 'steppe_elm', dx: -415, dy: 335, scale: 1.24 },
        { id: 'gr_bf_elm_se', type: 'steppe_elm', dx: 285, dy: 345, scale: 1.16 },
        { id: 'gr_bf_grass_nw1', type: 'steppe_tall_grass', dx: -555, dy: -25, scale: 1.22 },
        { id: 'gr_bf_grass_nw2', type: 'steppe_tall_grass', dx: -465, dy: -105, scale: 1.18 },
        { id: 'gr_bf_grass_sw', type: 'steppe_tall_grass', dx: -495, dy: 195, scale: 1.2 },
        { id: 'gr_bf_grass_s1', type: 'steppe_tall_grass', dx: -305, dy: 265, scale: 1.18 },
        { id: 'gr_bf_grass_s2', type: 'steppe_tall_grass', dx: -125, dy: 295, scale: 1.22 },
        { id: 'gr_bf_grass_mid', type: 'steppe_tall_grass', dx: -260, dy: 55, scale: 1.14 },
        { id: 'gr_bf_grass_se', type: 'steppe_tall_grass', dx: 145, dy: 255, scale: 1.18 },
        { id: 'gr_bf_flower_n', type: 'steppe_wildflower', dx: -5, dy: -365, scale: 1.12 },
        { id: 'gr_bf_flower_e', type: 'steppe_wildflower', dx: 265, dy: -155, scale: 1.12 },
        { id: 'gr_bf_flower_se', type: 'steppe_wildflower', dx: 395, dy: 235, scale: 1.14 },
        { id: 'gr_bf_banner_n', type: 'steppe_banner_pole', dx: -75, dy: -155, scale: 1.06 },
        { id: 'gr_bf_banner_s', type: 'steppe_banner_pole', dx: -235, dy: 95, scale: 1.04 },
        { id: 'gr_bf_hay_1', type: 'steppe_hay_bale', dx: -435, dy: -35, scale: 1.04 },
        { id: 'gr_bf_hay_2', type: 'steppe_hay_bale', dx: -245, dy: -35, scale: 1.04 },
        { id: 'gr_bf_hay_3', type: 'steppe_hay_bale', dx: -55, dy: -15, scale: 1.04 },
      ],
      enemies: [
        // 全草原 4 兵种 7 人生态混编（零斗笠、零空地站桩！）：
        // 1×夯锤重牧(风车羊圈北旗正下方!) + 2×套索牧猎(东西倾覆篷车暗影) + 2×牧野风斥候(西北残屋/南草海) + 2×苍原猎狼(西南/东南缺口)
        { id: 'gr_bf_e1', archetype: 'steppe_mauler', faction: 'grassland', name: '古牧垒夯锤重牧', dx:  -55, dy: -135, patrolOffsets: [[-55, -135], [-15, -115]] },
        { id: 'gr_bf_e2', archetype: 'lasso_hunter',  faction: 'grassland', name: '西篷车套索猎',   dx: -345, dy:  -35, patrolOffsets: [[-345, -35], [-290, 5]] },
        { id: 'gr_bf_e3', archetype: 'lasso_hunter',  faction: 'grassland', name: '东篷车套索猎',   dx:    5, dy:   15, patrolOffsets: [[5, 15], [75, 45]] },
        { id: 'gr_bf_e4', archetype: 'steppe_scout',  faction: 'grassland', name: '风车角风斥候',   dx: -275, dy: -215, patrolOffsets: [[-275, -215], [-210, -185]] },
        { id: 'gr_bf_e5', archetype: 'steppe_scout',  faction: 'grassland', name: '南草海伏弓手',   dx: -125, dy:  285, patrolOffsets: [[-125, 285], [-195, 255]] },
        { id: 'gr_bf_e6', archetype: 'steppe_wolf',   faction: 'grassland', name: '垒西苍原猎狼',   dx: -515, dy:  135, patrolOffsets: [[-515, 135], [-435, 195]] },
        { id: 'gr_bf_e7', archetype: 'steppe_wolf',   faction: 'grassland', name: '垒东苍原猎狼',   dx:  125, dy:  125, patrolOffsets: [[125, 125], [175, 185]] },
      ],
      aftermath: { clearFact: 'poi_gr_banner_fort_cleared' },
    },
    {
      id: 'gr_megalith_arena',
      name: '古牧巨石阵',
      anchor: { x: 17800, y: 29200 }, // Phase E2-R4 苍茫大草原收官站 · 领主「敕勒长风主」决战坛（Gate E3-d 永久 0 违规！）
      radius: 820,
      beacons: [
        { type: 'warm_brazier', dx: -165, dy: -215 },
        { type: 'warm_brazier', dx:  205, dy:  195 },
      ],
      scene: {
        routine: 'steppe_boss',
        overhearLines: [
          ['boss_chile_windlord', '“能从长风驿一路破渡过垒踏进古牧巨石阵，刀法倒不虚此行……借西风一战！”'],
        ],
      },
      approaches: ['megalith_charge_crash_stun', 'wind_shadow_shelter', 'steppe_wind_high_mobility_duel'],
      props: [
        // 巨石阵「一角半边」主从错落景组：西北巨石门主景 + 西/西南聚生风蚀立石群 + 东北疏落经幡敖包 + 东侧 ~36% 游斗留白
        { id: 'gr_ma_trilithon', type: 'steppe_trilithon',    dx: -255, dy: -268, scale: 1.24 },
        { id: 'gr_ma_mega_n',    type: 'steppe_megalith',     dx:  132, dy: -312, scale: 1.28 },
        { id: 'gr_ma_mega_w',    type: 'steppe_megalith',     dx: -378, dy:  -28, scale: 1.32 },
        { id: 'gr_ma_mega_sw',   type: 'steppe_megalith',     dx: -248, dy:  238, scale: 0.94 },
        { id: 'gr_ma_mega_se',   type: 'steppe_megalith',     dx:  195, dy:  285, scale: 1.12 },
        { id: 'gr_ma_cairn_nw',  type: 'steppe_prayer_cairn', dx: -482, dy: -222, scale: 1.18 },
        { id: 'gr_ma_cairn_ne',  type: 'steppe_prayer_cairn', dx:  332, dy: -165, scale: 0.92 },
        { id: 'gr_ma_cairn_s',   type: 'steppe_prayer_cairn', dx:  -52, dy:  352, scale: 1.06 },
        { id: 'gr_ma_wall_w1',   type: 'steppe_earth_wall',   dx: -568, dy:   78, scale: 1.08 },
        { id: 'gr_ma_wall_sw',   type: 'steppe_earth_wall',   dx: -488, dy:  292, scale: 0.88 },
        { id: 'gr_ma_elm_nw',    type: 'steppe_elm',          dx: -688, dy:  -92, scale: 1.32 },
        { id: 'gr_ma_elm_sw',    type: 'steppe_elm',          dx: -575, dy:  372, scale: 1.06 },
        { id: 'gr_ma_elm_ne',    type: 'steppe_elm',          dx:  465, dy: -348, scale: 0.96 },
        { id: 'gr_ma_grass_nw',  type: 'steppe_tall_grass',   dx: -502, dy: -332, scale: 1.28 },
        { id: 'gr_ma_grass_w',   type: 'steppe_tall_grass',   dx: -458, dy:  162, scale: 1.16 },
        { id: 'gr_ma_grass_sw',  type: 'steppe_tall_grass',   dx: -348, dy:  368, scale: 1.04 },
        { id: 'gr_ma_grass_se',  type: 'steppe_tall_grass',   dx:  295, dy:  355, scale: 1.22 },
        { id: 'gr_ma_grass_ne',  type: 'steppe_tall_grass',   dx:  492, dy: -175, scale: 0.98 },
        { id: 'gr_ma_flower_nw', type: 'steppe_wildflower',   dx: -535, dy: -145, scale: 1.18 },
        { id: 'gr_ma_flower_s',  type: 'steppe_wildflower',   dx:   85, dy:  365, scale: 0.94 },
        { id: 'gr_ma_flower_se', type: 'steppe_wildflower',   dx:  415, dy:  265, scale: 1.14 },
        { id: 'gr_ma_flower_ne', type: 'steppe_wildflower',   dx:  375, dy: -255, scale: 0.92 },
        { id: 'gr_ma_banner_ne', type: 'steppe_banner_pole',  dx:  255, dy:  -85, scale: 1.12 },
        { id: 'gr_ma_banner_s',  type: 'steppe_banner_pole',  dx:  -45, dy:  225, scale: 0.98 },
        { id: 'gr_ma_hay_n',     type: 'steppe_hay_bale',     dx: -292, dy: -112, scale: 1.08 },
        { id: 'gr_ma_hay_s',     type: 'steppe_hay_bale',     dx: -268, dy:  124, scale: 0.96 },
      ],
      enemies: [
        {
          id: 'boss_chile_windlord',
          archetype: 'chile_windlord',
          isBoss: true,
          faction: 'grassland',
          name: '敕勒长风主 · 呼延朔',
          shortName: '呼延朔',
          dx: 45,
          dy: 10,
          aggroX: 17520,
          patrolOffsets: [[45, 10]],
        },
      ],
      aftermath: { clearFact: 'boss_chile_defeated' },
    },
  ],

  microbeats: [
    {
      id: 'mb_gr_wind_corridor',
      name: '长风古牧道',
      anchor: { x: 16480, y: 24720 },
      props: [
        { id: 'gr_mb1_elm',    type: 'steppe_elm',        dx:  195, dy: -165, scale: 1.18 },
        { id: 'gr_mb1_grass',  type: 'steppe_tall_grass', dx:  115, dy:  155, scale: 1.20 },
        { id: 'gr_mb1_flower', type: 'steppe_wildflower', dx: -105, dy:  145, scale: 1.14 },
        {
          id: 'gr_mb1_story',
          type: 'story_spot',
          dx: 0,
          dy: 0,
          title: '牧野古道界桩',
          lines: [
            '旧木界桩被常年西风磨得发白，背风一面留着几道潦草刻字：',
            '「顺西风向东疾行，三十里即至弯河芦苇渡；身轻逐风者，一息可掠百步。」',
          ],
        },
      ],
      enemies: [],
    },
  ],

  landmarks: [],
});
