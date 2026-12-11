// Phase E1-R2 · 苍翠雨林全原生密林世界（三阶跌水 + 四层密林 + 原生交互物 + 4 类原生兵种 + 古榕天坑柳青岚）
// 严格执行零沙漠模板复用律（Gate E3-c）：
// - 0 war_drum / 0 oil_jar / 0 ruined_wall / 0 reed_patch / 0 desert_shrub；
// - 0 raider / 0 spearman / 0 archer / 0 hookman / 0 shieldman / 0 bomber；
// - 全原生交互物：spore_pod（剧毒孢囊）、vine_rock（藤缚悬石）、bamboo_chime（鸣竹风铃）；
// - 全原生敌兵：dart_stalker（潜蕨吹箭手）、vine_hunter（苍藤猎手）、moss_brute（菌甲重卫）、mire_toad（泽沼巨蟾）+ Boss 柳青岚。

export const RAINFOREST_REGION_SPEC = Object.freeze({
  id: 'rainforest',
  name: '苍翠雨林 · 碧渊秘林',
  subTitle: '三阶瀑谷 · 遮天古榕',
  campfireIds: ['camp_rainforest_pool', 'camp_rainforest_lagoon'],

  landmarks: [
    {
      id: 'rf_pool_landing_grove',
      name: '落日碧潭古榕坪',
      anchor: { x: 34560, y: 19860 }, // Tier 2 (z = -1.00) · Phase E1-R4.2 瀑源水杉谷根泉营火半岛（Gate E3-c/E3-d 全绿！）
      beacons: [{ type: 'warm_brazier', dx: -48, dy: -26 }],
      props: [
        // 营火北西干岸背靠林丛（留出东北 ~36% 宣纸留白，绝不插水！）
        { id: 'rf_lm_banyan_nw',  type: 'rainforest_banyan', dx: -205, dy: -195, scale: 1.24 },
        { id: 'rf_lm_giant_n',    type: 'canopy_giant',      dx:    5, dy: -225, scale: 1.28 },
        { id: 'rf_lm_log_n',      type: 'mossy_fallen_log',  dx: -125, dy: -135, scale: 1.16 },
        { id: 'rf_lm_rock_ne',    type: 'mossy_boulder',     dx:  115, dy: -125, scale: 1.14 },
        { id: 'rf_lm_mon_nw',     type: 'monstera_clump',    dx: -175, dy: -245, scale: 1.16 },
        { id: 'rf_lm_mon_n2',     type: 'monstera_clump',    dx:   88, dy: -245, scale: 1.14 },
        { id: 'rf_lm_palm_n',     type: 'rainforest_palm',   dx:  -35, dy: -195, scale: 1.12 },
        { id: 'rf_lm_palm_nw2',   type: 'rainforest_palm',   dx: -270, dy: -240, scale: 1.15 },
        { id: 'rf_lm_taro_n',     type: 'giant_taro',        dx:   45, dy: -150, scale: 1.12 },
        { id: 'rf_lm_fern_nw',    type: 'fern_cluster',      dx: -135, dy:  -78, scale: 1.14 },
        { id: 'rf_lm_fern_n2',    type: 'fern_cluster',      dx:   82, dy: -185, scale: 1.16 },
        { id: 'rf_lm_fern_nw3',   type: 'fern_cluster',      dx: -255, dy: -155, scale: 1.18 },
        { id: 'rf_lm_mush_n1',    type: 'glow_mushroom',     dx: -162, dy: -158, scale: 0.98 },
        { id: 'rf_lm_mush_n2',    type: 'glow_mushroom',     dx:  148, dy: -112, scale: 0.94 },
        { id: 'rf_lm_spore_1',    type: 'spore_pod',         dx: -265, dy: -285, scale: 1.05 },
        { id: 'rf_lm_lantern',    type: 'stone_lantern',     dx:   86, dy:  -36 },
        {
          id: 'rf_lm_stone_note',
          type: 'story_spot',
          dx: -78,
          dy: -66,
          title: '碧潭苔石旧刻',
          lines: [
            '湿润青苔覆去半壁碑文，仅存数行劲瘦墨刻：',
            '「瀑下碧渊，三阶跌水，古榕遮天。药宗柳氏昔年避祸至此，隐于东南古榕天坑。」',
          ],
        },
      ],
      enemies: [],
    },
  ],

  // === 3 处全原生雨林四问据点（零沙漠物件、零沙漠兵种！） ===
  strongholds: [
    {
      id: 'rf_waterfall_camp',
      name: '落日潭畔苔溪哨',
      anchor: { x: 35450, y: 22450 }, // Tier 2 (z = -1.00) · Phase E1-R4.3c 纵深雨林生态伏击廊（零空地广场、零站桩小兵！）
      radius: 660,
      beacons: [
        // 退至北壁残垣墙根与东岩暗角（彻底废除草坪中央的沙漠营地火盆圆心！）
        { type: 'warm_brazier', dx: -48, dy: -182 },
        { type: 'patrol_lantern', dx: 245, dy: -112 },
      ],
      scene: {
        routine: 'rainforest_patrol',
        overhearLines: [
          ['rf_wc_1', '今早落日瀑底水势又急了，伏进巨蕨丛里，别让生面孔摸进古榕蔓祠。'],
          ['rf_wc_2', '离那几枚紫绿孢囊远点，前日有弟兄刀背蹭破一颗，呛得半盏茶喘不上气！'],
        ],
      },
      approaches: ['fern_stealth_ambush', 'bamboo_chime_silence', 'spore_pod_detonate', 'vine_rock_drop'],
      props: [
        // ① 北壁残垣密林（压迫林墙，彻底打破对称圆环，东北留出 ~30% 通透立回视野！）
        { id: 'rf_wc_giant_nw',  type: 'canopy_giant',      dx: -570, dy: -265, scale: 1.38 },
        { id: 'rf_wc_banyan_nw', type: 'rainforest_banyan', dx: -385, dy: -325, scale: 1.28 },
        { id: 'rf_wc_banyan_n',  type: 'rainforest_banyan', dx: -190, dy: -305, scale: 1.20 },
        { id: 'rf_wc_banyan_ne', type: 'rainforest_banyan', dx:  135, dy: -295, scale: 1.24 },
        { id: 'rf_wc_giant_w',   type: 'canopy_giant',      dx: -680, dy:  -90, scale: 1.34 },
        { id: 'rf_wc_banyan_e',  type: 'rainforest_banyan', dx:  335, dy:  -75, scale: 1.18 },
        // 斜置北壁青苔残垣 + 中段对角伏击掩体岛（物理切碎中间大空草坪，制造视线盲区！）
        { id: 'rf_wc_wall_n',    type: 'jungle_ruin_wall',  dx:  -10, dy: -215, w: 158, h: 42 },
        { id: 'rf_wc_log_w',     type: 'mossy_fallen_log',  dx: -245, dy:  -30, scale: 1.16 },
        { id: 'rf_wc_log_e',     type: 'mossy_fallen_log',  dx:  175, dy:   12, scale: 1.12 },
        { id: 'rf_wc_rock_w',    type: 'mossy_boulder',     dx: -185, dy: -115, scale: 1.16 },
        { id: 'rf_wc_rock_mid',  type: 'mossy_boulder',     dx:  -28, dy:   48, scale: 1.18 },
        { id: 'rf_wc_rock_e',    type: 'mossy_boulder',     dx:  185, dy:  -75, scale: 1.14 },
        { id: 'rf_wc_rock_sw',   type: 'mossy_boulder',     dx: -395, dy:   80, scale: 1.08 },
        { id: 'rf_wc_rock_s',    type: 'mossy_boulder',     dx:  140, dy:  335, scale: 1.12 },
        // 中层没骨阔叶（龟背竹 / 芭蕉 / 滴水巨芋）
        { id: 'rf_wc_mon_nw',    type: 'monstera_clump',    dx: -485, dy:  -70, scale: 1.18 },
        { id: 'rf_wc_mon_mid',   type: 'monstera_clump',    dx:   45, dy:   30, scale: 1.12 },
        { id: 'rf_wc_mon_ne',    type: 'monstera_clump',    dx:  265, dy: -110, scale: 1.14 },
        { id: 'rf_wc_palm_n',    type: 'rainforest_palm',   dx:  115, dy: -172, scale: 1.12 },
        { id: 'rf_wc_palm_w',    type: 'rainforest_palm',   dx: -455, dy:   55, scale: 1.16 },
        { id: 'rf_wc_taro_s',    type: 'giant_taro',        dx:  -85, dy:  405, scale: 1.14 },
        { id: 'rf_wc_taro_se',   type: 'giant_taro',        dx:  470, dy:  235, scale: 1.16 },
        // ⑤ 迷蕨潜行海与吹箭手藏身巨蕨丛（中段掩体岛巨蕨 + 东北吹箭藏身蕨 + 南岸吹箭藏身蕨！）
        { id: 'rf_wc_fern_1',    type: 'fern_cluster',      dx: -630, dy:  110, scale: 1.28 },
        { id: 'rf_wc_fern_2',    type: 'fern_cluster',      dx: -530, dy:   55, scale: 1.18 },
        { id: 'rf_wc_fern_3',    type: 'fern_cluster',      dx: -430, dy:   10, scale: 1.14 },
        { id: 'rf_wc_fern_4',    type: 'fern_cluster',      dx: -305, dy: -135, scale: 1.16 },
        { id: 'rf_wc_fern_5',    type: 'fern_cluster',      dx:  135, dy: -155, scale: 1.26 },
        { id: 'rf_wc_fern_mid',  type: 'fern_cluster',      dx:  -92, dy:   26, scale: 1.28 },
        { id: 'rf_wc_fern_mid2', type: 'fern_cluster',      dx:  -18, dy:   82, scale: 1.16 },
        { id: 'rf_wc_fern_6',    type: 'fern_cluster',      dx: -455, dy:  395, scale: 1.26 },
        { id: 'rf_wc_fern_7',    type: 'fern_cluster',      dx: -365, dy:  380, scale: 1.20 },
        { id: 'rf_wc_fern_8',    type: 'fern_cluster',      dx:  -45, dy:  355, scale: 1.28 },
        { id: 'rf_wc_fern_9',    type: 'fern_cluster',      dx:   65, dy:  375, scale: 1.18 },
        // 3 处依附倒木/残垣/苔岩的离线青碧微光菌
        { id: 'rf_wc_mush_1',    type: 'glow_mushroom',     dx: -220, dy:  -72, scale: 1.06 },
        { id: 'rf_wc_mush_2',    type: 'glow_mushroom',     dx:  220, dy:  -55, scale: 0.98 },
        { id: 'rf_wc_mush_3',    type: 'glow_mushroom',     dx:  -55, dy: -180, scale: 1.02 },
        // ③–④ 全原生雨林四问战术机关（精准咬合生态伏击点！）
        { id: 'rf_wc_chime',     type: 'bamboo_chime',      dx:   52, dy: -148, scale: 1.08 },
        { id: 'rf_wc_vrock',     type: 'vine_rock',         dx:  -48, dy: -110, scale: 1.08 },
        { id: 'rf_wc_spore_1',   type: 'spore_pod',         dx:  125, dy:  -42, scale: 1.12 },
        { id: 'rf_wc_spore_2',   type: 'spore_pod',         dx: -165, dy:   65, scale: 1.05 },
      ],
      enemies: [
        // 全生态剧本站位（零空地均布站桩！）：
        // 西口倒木暗影伏击猎手 + 东翼倒木掩体猎手 + 北壁残垣悬石下沉眠菌甲重卫 + 东北/南岸双巨蕨深藏吹箭手 + 东湾半潜巨蟾！
        { id: 'rf_wc_1', archetype: 'vine_hunter',  faction: 'rainforest', name: '潭畔苍藤猎手', dx: -245, dy:   12, patrolOffsets: [[-245, 12], [-210, 35]] },
        { id: 'rf_wc_2', archetype: 'vine_hunter',  faction: 'rainforest', name: '苔溪双刃猎手', dx:  210, dy:   20, patrolOffsets: [[210, 20], [185, 42]] },
        { id: 'rf_wc_3', archetype: 'moss_brute',   faction: 'rainforest', name: '苔溪菌甲重卫', dx:  -48, dy: -148, patrolOffsets: [[-48, -148], [-48, -118]] },
        { id: 'rf_wc_4', archetype: 'dart_stalker', faction: 'rainforest', name: '潜蕨吹箭手',   dx:  138, dy: -158, patrolOffsets: [[138, -158], [138, -158]] },
        { id: 'rf_wc_5', archetype: 'dart_stalker', faction: 'rainforest', name: '林荫毒箭手',   dx:  -48, dy:  352, patrolOffsets: [[-48, 352], [-48, 352]] },
        { id: 'rf_wc_6', archetype: 'mire_toad',    faction: 'rainforest', name: '碧潭泽沼巨蟾', dx:  312, dy:  112, patrolOffsets: [[312, 112], [285, 125]] },
      ],
      aftermath: { clearFact: 'poi_rf_waterfall_camp_cleared' },
    },
    {
      id: 'rf_banyan_shrine',
      name: '翡翠古榕蔓祠',
      anchor: { x: 38200, y: 25050 }, // Tier 2 (z = -1.00) · Phase E1-R4.4 绯花古药台伴生下祠（全生态伏击 + 新月泉潭 + Gate E3-c/E3-d 全绿！）
      radius: 680,
      beacons: [
        { type: 'warm_brazier', dx: -135, dy: -165 },
        { type: 'patrol_lantern', dx: 215, dy: -115 },
      ],
      scene: {
        routine: 'rainforest_patrol',
        overhearLines: [
          ['rf_bs_1', '柳堂主正在东南深渊古榕天坑静修，外围蔓祠切记把鸣竹风铃挂稳！'],
          ['rf_bs_2', '菌甲大哥背上的活孢囊可千万别让人绕到身后劈裂，否则整片祠坪都得起瘴雾！'],
        ],
      },
      approaches: ['vine_rock_drop', 'spore_pod_detonate', 'fern_stealth_ambush', 'bamboo_chime_silence'],
      props: [
        // 围合苍榕与望天树（呼应 3 株岭南朱红老木棉，东北 ~30% 留白立回！）
        { id: 'rf_bs_giant_n',   type: 'canopy_giant',      dx:  -85, dy: -295, scale: 1.42 },
        { id: 'rf_bs_banyan_w',  type: 'rainforest_banyan', dx: -435, dy:   -5, scale: 1.32 },
        { id: 'rf_bs_banyan_sw', type: 'rainforest_banyan', dx: -305, dy:  335, scale: 1.20 },
        { id: 'rf_bs_giant_nw',  type: 'canopy_giant',      dx: -520, dy: -215, scale: 1.28 },
        // 非对称双斜置残垣 + 中庭切分空地的掩体岩与东翼倒木
        { id: 'rf_bs_wall_nw',   type: 'jungle_ruin_wall',  dx: -135, dy: -195, w: 148, h: 42 },
        { id: 'rf_bs_wall_ne',   type: 'jungle_ruin_wall',  dx:  165, dy: -165, w: 136, h: 40 },
        { id: 'rf_bs_log_e',     type: 'mossy_fallen_log',  dx:  215, dy:   -5, scale: 1.16 },
        { id: 'rf_bs_rock_mid',  type: 'mossy_boulder',     dx:  -45, dy:    5, scale: 1.18 },
        { id: 'rf_bs_rock_ne',   type: 'mossy_boulder',     dx:  115, dy:  -75, scale: 1.12 },
        // 中层没骨阔叶（龟背竹 / 芭蕉 / 滴水巨芋）
        { id: 'rf_bs_mon_1',     type: 'monstera_clump',    dx: -325, dy:  -85, scale: 1.22 },
        { id: 'rf_bs_mon_2',     type: 'monstera_clump',    dx:  245, dy:  -95, scale: 1.16 },
        { id: 'rf_bs_palm_1',    type: 'rainforest_palm',   dx: -415, dy:  155, scale: 1.20 },
        { id: 'rf_bs_palm_2',    type: 'rainforest_palm',   dx:  325, dy:   35, scale: 1.16 },
        { id: 'rf_bs_taro_1',    type: 'giant_taro',        dx:  335, dy:  225, scale: 1.18 },
        // 伏击巨蕨丛（深埋西/东北 2 名吹箭手 + 中庭掩体岛 + 东南斥候丛！）
        { id: 'rf_bs_fern_1',    type: 'fern_cluster',      dx: -285, dy:  -75, scale: 1.28 },
        { id: 'rf_bs_fern_2',    type: 'fern_cluster',      dx:  285, dy:   95, scale: 1.24 },
        { id: 'rf_bs_fern_3',    type: 'fern_cluster',      dx: -105, dy:   35, scale: 1.20 },
        { id: 'rf_bs_fern_4',    type: 'fern_cluster',      dx:  185, dy: -185, scale: 1.24 },
        { id: 'rf_bs_fern_5',    type: 'fern_cluster',      dx: -435, dy:  195, scale: 1.26 },
        // 3 处依附残垣/倒木/苔岩的离线青碧微光菌（100% 有宿主）
        { id: 'rf_bs_mush_1',    type: 'glow_mushroom',     dx: -175, dy: -165, scale: 1.06 },
        { id: 'rf_bs_mush_2',    type: 'glow_mushroom',     dx:  250, dy:   25, scale: 1.02 },
        { id: 'rf_bs_mush_3',    type: 'glow_mushroom',     dx:  -15, dy:   32, scale: 0.98 },
        // 2 朵真水王莲（稳落西南新月古药泉潭 rf_shrine_pond 内，inTrueWater=true！）
        { id: 'rf_bs_lotus_w',   type: 'rainforest_lotus',  dx: -175, dy:  182, scale: 1.14, inTrueWater: true },
        { id: 'rf_bs_lotus_se',  type: 'rainforest_lotus',  dx:  135, dy:  198, scale: 1.06, inTrueWater: true },
        // 全原生雨林 5 处战术机关（2×藤缚悬石 + 1×鸣竹风铃 + 2×剧毒孢囊）
        { id: 'rf_bs_vrock_w',   type: 'vine_rock',         dx: -120, dy: -105, scale: 1.12 },
        { id: 'rf_bs_vrock_e',   type: 'vine_rock',         dx:  105, dy: -110, scale: 1.06 },
        { id: 'rf_bs_chime',     type: 'bamboo_chime',      dx:    5, dy: -160, scale: 1.10 },
        { id: 'rf_bs_spore_1',   type: 'spore_pod',         dx: -155, dy:  -15, scale: 1.12 },
        { id: 'rf_bs_spore_2',   type: 'spore_pod',         dx:  155, dy:   35, scale: 1.08 },
      ],
      enemies: [
        // 7 名原生敌兵全生态伏击站位（零空地广场站桩！）：
        { id: 'rf_bs_1', archetype: 'vine_hunter',  faction: 'rainforest', name: '古榕精锐猎手', dx:  -45, dy:  -25, patrolOffsets: [[-45, -25], [-15, -5]] },
        { id: 'rf_bs_2', archetype: 'vine_hunter',  faction: 'rainforest', name: '蔓祠双刃卫',   dx:  195, dy:  -30, patrolOffsets: [[195, -30], [165, 10]] },
        { id: 'rf_bs_3', archetype: 'moss_brute',   faction: 'rainforest', name: '蔓祠菌甲重卫', dx: -115, dy:  -85, patrolOffsets: [[-115, -85], [-115, -60]] },
        { id: 'rf_bs_4', archetype: 'dart_stalker', faction: 'rainforest', name: '祠西潜蕨吹箭', dx: -280, dy:  -75, patrolOffsets: [[-280, -75], [-280, -75]] },
        { id: 'rf_bs_5', archetype: 'dart_stalker', faction: 'rainforest', name: '祠北叶蓑吹箭', dx:  185, dy: -185, patrolOffsets: [[185, -185], [185, -185]] },
        { id: 'rf_bs_6', archetype: 'mire_toad',    faction: 'rainforest', name: '祠畔泽沼巨蟾', dx:   -5, dy:  215, patrolOffsets: [[-5, 215], [35, 210]] },
        { id: 'rf_bs_7', archetype: 'vine_hunter',  faction: 'rainforest', name: '幽湖斥候',     dx:  305, dy:  100, patrolOffsets: [[305, 100], [275, 120]] },
      ],
      aftermath: { clearFact: 'poi_rf_banyan_shrine_cleared' },
    },
    {
      id: 'rf_miasma_sanctum',
      name: '深渊古榕天坑 · 柳青岚',
      anchor: { x: 43800, y: 29400 }, // Tier 3 Deep Banyan Sinkhole (z = -1.40) · Phase E1-R4.5 收官战区（Gate E3-c/E3-d 全绿！）
      radius: 740,
      beacons: [
        { type: 'warm_brazier', dx: -265, dy: -205 },
        { type: 'warm_brazier', dx:  205, dy: -185 },
      ],
      scene: {
        routine: 'miasma_ritual',
        overhearLines: [['boss_liuqinglan', '“外客能穿三阶瀑林直入古榕天坑，身手倒也不俗……且接我三招碧扇。”']],
      },
      approaches: ['duel_parry_break', 'spore_pod_detonate', 'vine_rock_drop'],
      props: [
        // 外崖非对称遮天古榕与望天树（留出中心 ~42% 柳青岚高可读性决战舞台！）
        { id: 'rf_ms_giant_n',   type: 'canopy_giant',      dx: -215, dy: -345, scale: 1.50 },
        { id: 'rf_ms_banyan_nw', type: 'rainforest_banyan', dx: -615, dy: -215, scale: 1.36 },
        { id: 'rf_ms_banyan_ne', type: 'rainforest_banyan', dx:  565, dy: -275, scale: 1.32 },
        { id: 'rf_ms_giant_sw',  type: 'canopy_giant',      dx: -585, dy:  295, scale: 1.30 },
        { id: 'rf_ms_banyan_se', type: 'rainforest_banyan', dx:  665, dy:  165, scale: 1.28 },
        { id: 'rf_ms_banyan_s',  type: 'rainforest_banyan', dx:  165, dy:  420, scale: 1.22 },
        // 两道斜置古石残垣 + 两根青苔朽木倒木 + 4 座斧劈苔岩（全部严守马蹄水壕干地红线！）
        { id: 'rf_ms_wall_nw',   type: 'jungle_ruin_wall',  dx: -235, dy: -235, w: 146, h: 42 },
        { id: 'rf_ms_wall_se',   type: 'jungle_ruin_wall',  dx:  205, dy:  102, w: 138, h: 38 },
        { id: 'rf_ms_log_ne',    type: 'mossy_fallen_log',  dx:  215, dy: -125, scale: 1.18 },
        { id: 'rf_ms_log_sw',    type: 'mossy_fallen_log',  dx: -195, dy:   82, scale: 1.12 },
        { id: 'rf_ms_rock_w',    type: 'mossy_boulder',     dx: -295, dy:  -30, scale: 1.24 },
        { id: 'rf_ms_rock_e',    type: 'mossy_boulder',     dx:  265, dy:  -45, scale: 1.22 },
        { id: 'rf_ms_rock_s',    type: 'mossy_boulder',     dx:  -55, dy:  145, scale: 1.12 },
        { id: 'rf_ms_rock_nw',   type: 'mossy_boulder',     dx: -490, dy:  -85, scale: 1.18 },
        // 中层没骨阔叶（龟背竹 / 芭蕉，分布在西北入场通道与外崖边缘）
        { id: 'rf_ms_mon_1',     type: 'monstera_clump',    dx: -375, dy: -165, scale: 1.22 },
        { id: 'rf_ms_mon_2',     type: 'monstera_clump',    dx:  520, dy: -185, scale: 1.18 },
        { id: 'rf_ms_mon_3',     type: 'monstera_clump',    dx: -540, dy:  340, scale: 1.18 },
        { id: 'rf_ms_palm_1',    type: 'rainforest_palm',   dx: -555, dy: -115, scale: 1.24 },
        { id: 'rf_ms_palm_2',    type: 'rainforest_palm',   dx:  585, dy:  265, scale: 1.18 },
        { id: 'rf_ms_palm_3',    type: 'rainforest_palm',   dx:  315, dy:  395, scale: 1.16 },
        // 巨蕨地被框景（远离中心决战区与西南 4 石渡口净空）
        { id: 'rf_ms_fern_1',    type: 'fern_cluster',      dx: -335, dy: -110, scale: 1.24 },
        { id: 'rf_ms_fern_2',    type: 'fern_cluster',      dx: -105, dy: -275, scale: 1.20 },
        { id: 'rf_ms_fern_3',    type: 'fern_cluster',      dx:  575, dy:  155, scale: 1.24 },
        { id: 'rf_ms_fern_4',    type: 'fern_cluster',      dx:  -85, dy:  425, scale: 1.22 },
        { id: 'rf_ms_fern_5',    type: 'fern_cluster',      dx: -565, dy:  235, scale: 1.24 },
        // 6 处严格依附苔岩/倒木/残垣的幽蓝荧光菌（<=55px 有宿主零漂浮！）
        { id: 'rf_ms_mush_1',    type: 'glow_mushroom',     dx: -260, dy:   -2, scale: 1.12 },
        { id: 'rf_ms_mush_2',    type: 'glow_mushroom',     dx:  232, dy:  -22, scale: 1.10 },
        { id: 'rf_ms_mush_3',    type: 'glow_mushroom',     dx:  180, dy:  -98, scale: 1.06 },
        { id: 'rf_ms_mush_4',    type: 'glow_mushroom',     dx: -168, dy:  118, scale: 1.08 },
        { id: 'rf_ms_mush_5',    type: 'glow_mushroom',     dx:  -18, dy:  158, scale: 1.04 },
        { id: 'rf_ms_mush_6',    type: 'glow_mushroom',     dx: -210, dy: -195, scale: 1.10 },
        // 3 朵真水深渊王莲（稳落东/南马蹄水壕深水区，inTrueWater=true 彻底根治陆地假睡莲！）
        { id: 'rf_ms_lotus_1',   type: 'rainforest_lotus',  dx:  452, dy:  -35, scale: 1.20, inTrueWater: true },
        { id: 'rf_ms_lotus_2',   type: 'rainforest_lotus',  dx:  185, dy:  255, scale: 1.16, inTrueWater: true },
        { id: 'rf_ms_lotus_3',   type: 'rainforest_lotus',  dx:  -75, dy:  268, scale: 1.02, inTrueWater: true },
        // Boss 战区 4 枚非对称可再生剧毒孢囊 (regrows: true) + 2 处藤缚悬石 + 西北引路石灯
        { id: 'rf_ms_spore_nw',  type: 'spore_pod',         dx: -175, dy: -115, scale: 1.16, regrows: true },
        { id: 'rf_ms_spore_ne',  type: 'spore_pod',         dx:  185, dy:  -55, scale: 1.12, regrows: true },
        { id: 'rf_ms_spore_sw',  type: 'spore_pod',         dx: -155, dy:   75, scale: 1.14, regrows: true },
        { id: 'rf_ms_spore_se',  type: 'spore_pod',         dx:  135, dy:   55, scale: 1.18, regrows: true },
        { id: 'rf_ms_vrock_nw',  type: 'vine_rock',         dx: -145, dy: -175, scale: 1.12 },
        { id: 'rf_ms_vrock_e',   type: 'vine_rock',         dx:  148, dy: -145, scale: 1.08 },
        { id: 'rf_ms_lantern_w', type: 'stone_lantern',     dx: -275, dy: -145 },
      ],
      enemies: [
        {
          id: 'boss_liuqinglan',
          archetype: 'liuqinglan',
          isBoss: true,
          faction: 'rainforest',
          name: '碧渊瘴主 · 柳青岚',
          shortName: '柳青岚',
          dx: 0,
          dy: -24,
          aggroX: 43320,
          patrolOffsets: [[0, -24], [75, -10]],
        },
        // 打破旧版 ±165 镜像对称：西北倒木苔岩暗影伏击 + 东南残垣侧翼伏击！
        { id: 'rf_ms_guard_1', archetype: 'vine_hunter', faction: 'rainforest', name: '天坑左藤卫', dx: -275, dy:  10, patrolOffsets: [[-275, 10], [-235, 45]] },
        { id: 'rf_ms_guard_2', archetype: 'vine_hunter', faction: 'rainforest', name: '天坑右藤卫', dx:  195, dy:  45, patrolOffsets: [[195, 45], [155, 80]] },
      ],
      aftermath: { clearFact: 'poi_rf_miasma_sanctum_cleared' },
    },
  ],

  // === 4 处横跨三阶海拔的轻量探索秘坪（全原生雨林兵种！） ===
  microbeats: [
    {
      id: 'mb_rf_banyan_relic',
      name: '古榕气根遗匣',
      anchor: { x: 34020, y: 22520 }, // Tier 2 (z = -1.00) · Phase E1-R4.3 移至西支苔溪与古道东侧安全干地！
      props: [
        { id: 'rf_mb1_giant',  type: 'canopy_giant',      dx: -135, dy: -75, scale: 1.32 },
        { id: 'rf_mb1_banyan', type: 'rainforest_banyan', dx:  125, dy: -45, scale: 1.18 },
        { id: 'rf_mb1_mon',    type: 'monstera_clump',    dx:  -85, dy:  65, scale: 1.20 },
        { id: 'rf_mb1_palm',   type: 'rainforest_palm',   dx:   95, dy:  55, scale: 1.15 },
        { id: 'rf_mb1_fern1',  type: 'fern_cluster',      dx: -125, dy:  25, scale: 1.24 },
        { id: 'rf_mb1_fern2',  type: 'fern_cluster',      dx:   55, dy:  95, scale: 1.18 },
        { id: 'rf_mb1_mush',   type: 'glow_mushroom',     dx:  -75, dy: -45, scale: 1.08 },
        { id: 'rf_mb1_spore',  type: 'spore_pod',         dx:   42, dy:  55, scale: 1.06 },
        { id: 'rf_mb1_rock',   type: 'mossy_boulder',     dx:   80, dy: -55, scale: 1.10 },
        {
          id: 'rf_mb1_story',
          type: 'story_spot',
          dx: 0,
          dy: 0,
          title: '药农藤篓残笺',
          lines: [
            '湿润的气根缝里塞着半卷油纸，墨迹晕成青碧：',
            '「东溪上林高台可俯瞰翡翠幽湖，沿湖东南顺苔阶下切，便入古榕天坑。」',
          ],
        },
      ],
      enemies: [{ id: 'rf_mb1_e1', archetype: 'vine_hunter', faction: 'rainforest', name: '采药藤猎', dx: 65, dy: 35, patrolOffsets: [[65, 35], [-45, 55]] }],
    },
    {
      id: 'mb_rf_bamboo_raft',
      name: '碧溪古渡朽木滩',
      anchor: { x: 36200, y: 24100 }, // Tier 2 (z = -1.00)
      props: [
        { id: 'rf_mb2_banyan', type: 'rainforest_banyan', dx: -145, dy: -85, scale: 1.26 },
        { id: 'rf_mb2_log',    type: 'mossy_fallen_log',  dx:  -42, dy:  38, scale: 1.20 },
        { id: 'rf_mb2_palm1',  type: 'rainforest_palm',   dx: -105, dy: -32, scale: 1.18 },
        { id: 'rf_mb2_mon1',   type: 'monstera_clump',    dx:  115, dy: -55, scale: 1.22 },
        { id: 'rf_mb2_fern1',  type: 'fern_cluster',      dx:  105, dy: -15, scale: 1.26 },
        { id: 'rf_mb2_fern2',  type: 'fern_cluster',      dx:  -85, dy:  95, scale: 1.20 },
        { id: 'rf_mb2_taro1',  type: 'giant_taro',        dx:   88, dy:  55, scale: 1.18 },
        { id: 'rf_mb2_mush',   type: 'glow_mushroom',     dx:  -95, dy:  18, scale: 1.04 },
      ],
      enemies: [
        { id: 'rf_mb2_e1', archetype: 'mire_toad',    faction: 'rainforest', name: '朽木泽沼巨蟾', dx:  45, dy: -25, patrolOffsets: [[45, -25], [-55, -15]] },
        { id: 'rf_mb2_e2', archetype: 'dart_stalker', faction: 'rainforest', name: '溪畔潜蕨吹箭', dx: -85, dy:  90, patrolOffsets: [[-85, 90], [15, 75]] },
      ],
    },
    {
      id: 'mb_rf_east_stream_stele',
      name: '东翼上林苔台碑',
      anchor: { x: 47200, y: 23600 }, // Tier 1 Upper Canopy Terrace (z = -0.58) · Phase E1-R4.4 绯花古药台主景（Gate E3-d 0 违规！）
      props: [
        { id: 'rf_mb3_wall',   type: 'jungle_ruin_wall', dx:   60, dy: -152, w: 148, h: 42 },
        { id: 'rf_mb3_shrine', type: 'weathered_shrine', dx:  135, dy:  -75, scale: 1.12 },
        { id: 'rf_mb3_rock',   type: 'mossy_boulder',    dx: -102, dy:  -46, scale: 1.16 },
        { id: 'rf_mb3_rock2',  type: 'mossy_boulder',    dx:  220, dy:  -60, scale: 1.08 },
        { id: 'rf_mb3_mon',    type: 'monstera_clump',   dx: -175, dy:  150, scale: 1.18 },
        { id: 'rf_mb3_fern1',  type: 'fern_cluster',     dx:  105, dy: -125, scale: 1.18 },
        { id: 'rf_mb3_fern2',  type: 'fern_cluster',     dx: -105, dy:  215, scale: 1.22 },
        { id: 'rf_mb3_mush',   type: 'glow_mushroom',    dx:  -70, dy:  -72, scale: 1.04 },
        { id: 'rf_mb3_vrock',  type: 'vine_rock',        dx:  -55, dy:  -95, scale: 1.08 },
        {
          id: 'rf_mb3_story',
          type: 'story_spot',
          dx: 0,
          dy: 0,
          title: '上林苔台界石',
          lines: [
            '高台苔石俯瞰整片翡翠幽湖，石面刻着古老的水位线与蛟龙纹样：',
            '「雨季水涨三丈，唯身覆蛟鳞者可逆流登瀑、重归北陆。」',
          ],
        },
      ],
      enemies: [{ id: 'rf_mb3_e1', archetype: 'moss_brute', faction: 'rainforest', name: '上林菌甲重卫', dx: -35, dy: -85, patrolOffsets: [[-35, -85], [-35, -62]] }],
    },
    {
      id: 'mb_rf_south_grove',
      name: '西南上林古榕坪',
      anchor: { x: 35400, y: 29400 }, // Tier 1 SW Mossy Terrace (z = -0.58!)
      props: [
        { id: 'rf_mb4_giant',   type: 'canopy_giant',      dx: -155, dy: -85, scale: 1.36 },
        { id: 'rf_mb4_banyan2', type: 'rainforest_banyan', dx:  145, dy: -45, scale: 1.24 },
        { id: 'rf_mb4_log',     type: 'mossy_fallen_log',  dx:  -25, dy: -95, scale: 1.16 },
        { id: 'rf_mb4_mon',     type: 'monstera_clump',    dx:  115, dy:  65, scale: 1.22 },
        { id: 'rf_mb4_palm1',   type: 'rainforest_palm',   dx:  -95, dy:  85, scale: 1.18 },
        { id: 'rf_mb4_fern1',   type: 'fern_cluster',      dx: -135, dy:  35, scale: 1.26 },
        { id: 'rf_mb4_fern2',   type: 'fern_cluster',      dx:   45, dy:  95, scale: 1.22 },
        { id: 'rf_mb4_mush',    type: 'glow_mushroom',     dx:   85, dy: -35, scale: 1.10 },
        { id: 'rf_mb4_spore',   type: 'spore_pod',         dx:  -38, dy:  45, scale: 1.05 },
        { id: 'rf_mb4_lantern', type: 'stone_lantern',     dx:   45, dy: -20 },
      ],
      enemies: [{ id: 'rf_mb4_e1', archetype: 'vine_hunter', faction: 'rainforest', name: '南林苍藤猎手', dx: 65, dy: 45, patrolOffsets: [[65, 45], [-45, 55]] }],
    },
  ],
});
