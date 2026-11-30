window.MT = window.MT || {};

window.MT.Config = (function () {
  var SURF = {
    GRAVITY: 540,
    WATER_BUOYANCY: 34,
    WATER_DAMPING: 5.4,
    MIN_CRUISE_SPEED: 155,
    MAX_SPEED: 600,
    CARVE_DOWN_ACCEL: 285,
    SLOPE_GRAVITY_FLOW: 275,
    LAUNCH_CREST_BOOST: 155,
    AIR_PITCH_SPEED: 5.60,
    FLIP_THRESHOLD: 4.98,
    PERFECT_LAND_ANGLE: 0.50,
    CRASH_ANGLE: 1.15,
    MAX_FUEL: 1.0,
    BOOST_THRUST_X: 350,
    BOOST_LIFT_Y: 300,
    FUEL_BURN_RATE: 0.54,
    WATER_PASSIVE_REFILL: 0.25,
    FLIP_FUEL_REWARD: 0.52,
    SMOOTH_LAND_FUEL: 0.28,
    BUOY_FUEL_REWARD: 0.45,
    TRICK_SPEED_SURGE: 125,
    MAX_HULL: 100,
    CRASH_DAMAGE: 22,
    SOFT_CEILING: -435,
    HARD_CEILING: -525,
    MAGNET_RADIUS: 82
  };

  // 拉长单纪元体量（约 2 倍）+ 1500px 超宽自然演进过渡带，彻底告别“幻灯片式切场景”
  // v11 开放海域自由探索模式：取消跑酷强制右移与分幕字幕，由缓慢流动的实时世界时钟驱动同一片海域的沧海桑田
  var SINGLE_SCENE_MODE = 'moon_sea';
  var EXPLORE_MODE = true;

  // v13 Step 2：第 2 海域《霜穹冰海》三段极地天象色板（极昼冰雾 -> 翡翠粉紫极光 -> 冰潮碎裂）
  var FROST_VOYAGE = {
    DURATION: 360,       // v14 非均匀极地天象周期（6 分钟）：120s 冰雾 -> 140s 极光 -> 100s 冰潮
    T_AURORA: 120,
    T_THAW: 260,
    ACTS: [
      {
        id: 'polar_mist',
        name: '极昼冰雾',
        palette: {
          skyTop: [72, 108, 142],
          skyMid: [122, 162, 190],
          skyHorizon: [212, 228, 236],
          farSea: [82, 118, 148],
          midSeaTop: [54, 118, 148],
          midSeaMid: [26, 72, 106],
          midSeaDeep: [12, 34, 58],
          frontSea: [24, 58, 86],
          foam: [236, 250, 255],
          haze: [216, 238, 246]
        }
      },
      {
        id: 'aurora_night',
        name: '翡翠粉紫极光',
        palette: {
          skyTop: [14, 24, 52],
          skyMid: [24, 52, 86],
          skyHorizon: [62, 116, 138],
          farSea: [24, 48, 76],
          midSeaTop: [34, 98, 128],
          midSeaMid: [16, 52, 84],
          midSeaDeep: [8, 22, 44],
          frontSea: [16, 44, 70],
          foam: [188, 252, 244],
          haze: [116, 214, 206]
        }
      },
      {
        id: 'ice_thaw',
        name: '冰潮碎裂',
        palette: {
          skyTop: [64, 96, 138],
          skyMid: [134, 154, 186],
          skyHorizon: [244, 212, 194],
          farSea: [74, 108, 140],
          midSeaTop: [46, 122, 148],
          midSeaMid: [22, 68, 98],
          midSeaDeep: [10, 32, 54],
          frontSea: [22, 56, 82],
          foam: [255, 244, 232],
          haze: [242, 214, 198]
        }
      }
    ]
  };

  var WORLD_CYCLE = {
    DURATION: 370,       // v14 非均匀叙事天象周期（约 6.1 分钟，探索舒适期长、灾变短促高能、破晓余韵充足！）
    MIN_X: 160,          // 西端海角边界
    MAX_X: 9840,         // 东端海角边界
    HOME_X: 520,         // 西端「暮光灯塔港」启航锚点
    T_BIOLUM: 65,        // 0..65s   (65s) 暮光浅海
    T_OMEN: 135,         // 65..135s (70s) 蓝眼泪深潮
    T_IMPACT: 170,       // 135..170s(35s) 血月低垂前兆 -> 170s 落月撞击
    T_ASH: 215,          // 170..215s(45s) 撞击沸海
    T_KELP: 275,         // 215..275s(60s) 尘幕灰海
    T_DAWN: 320          // 275..320s(45s) 沉降回清 -> 320..370s(50s) 破晓晨海
  };

  var SEA_VOYAGE = {
    TOTAL_X: 26400,
    ACT2_X: 4200,        // 蓝眼泪荧光深潮
    ACT3_X: 9200,        // 落月血潮风暴
    IMPACT_X: 14800,     // 落月撞击点 · 紧急深潜避难
    ASH_START_X: 18000,  // 尘幕灰海（浮尘遮日浑浊求生）
    KELP_START_X: 20800, // 月核热泉与巨型发光海藻峡谷
    ASCENT_X: 23600,     // 浮尘渐散 · 破晓重返海面
    ACT4_X: 14800,       // 兼容第三幕风暴终点
    DAWN_BEACON_X: 26100,
    ENDLESS_CYCLE_X: 24000,
    ACTS: [
      {
        id: 'twilight',
        actNum: 1,
        name: '暮光浅海',
        kicker: '第一幕 · 暮光启航',
        subtitle: '满月悬于晚霞天际，长按 D 潜海蓄浮力，松开破水冲天',
        palette: {
          skyTop: [25, 31, 68],
          skyMid: [76, 62, 102],
          skyHorizon: [232, 162, 134],
          farSea: [50, 58, 94],
          midSeaTop: [42, 76, 114],
          midSeaMid: [22, 48, 84],
          midSeaDeep: [10, 22, 46],
          frontSea: [18, 34, 62],
          haze: [228, 178, 158]
        }
      },
      {
        id: 'biolum',
        actNum: 2,
        name: '蓝眼泪深潮',
        kicker: '第二幕 · 幽蓝夜海',
        subtitle: '潮水泛起星海磷光，穿越半沉旧镇与荧光水母深沟',
        palette: {
          skyTop: [10, 17, 46],
          skyMid: [22, 42, 86],
          skyHorizon: [68, 134, 162],
          farSea: [22, 52, 84],
          midSeaTop: [34, 122, 152],
          midSeaMid: [13, 52, 90],
          midSeaDeep: [5, 18, 40],
          frontSea: [12, 48, 78],
          haze: [118, 212, 228]
        }
      },
      {
        id: 'storm',
        actNum: 3,
        name: '落月血潮风暴',
        kicker: '第三幕 · 落月巨潮',
        subtitle: '巨月低垂掀起真实百米巨浪、天降陨星——乘浪冲顶或潜穿浪腹漩涡！',
        palette: {
          skyTop: [26, 16, 46],
          skyMid: [92, 36, 64],
          skyHorizon: [234, 118, 88],
          farSea: [64, 34, 62],
          midSeaTop: [58, 76, 108],
          midSeaMid: [24, 36, 66],
          midSeaDeep: [9, 14, 36],
          frontSea: [20, 26, 54],
          haze: [240, 148, 118]
        }
      },
      {
        id: 'boil_abyss',
        actNum: 4,
        name: '撞击沸海 · 沉渊避难',
        kicker: '第四幕 · 落月撞击',
        subtitle: '海面化作赤红沸海，潜入深海借倒扣沉船气室喘息求生！',
        palette: {
          skyTop: [34, 18, 28],
          skyMid: [108, 44, 42],
          skyHorizon: [212, 98, 66],
          farSea: [68, 34, 40],
          midSeaTop: [96, 52, 54],
          midSeaMid: [30, 32, 46],
          midSeaDeep: [12, 16, 28],
          frontSea: [24, 24, 38],
          haze: [188, 102, 82]
        }
      },
      {
        id: 'ash_sea',
        actNum: 5,
        name: '尘幕灰海 · 浑浊求生',
        kicker: '第五幕 · 浮尘遮日',
        subtitle: '撞击扬尘遮蔽阳光，整片水域灰蒙浑浊——借探照光锥穿越沉没废墟！',
        palette: {
          skyTop: [48, 52, 56],
          skyMid: [82, 86, 86],
          skyHorizon: [134, 134, 128],
          farSea: [62, 68, 70],
          midSeaTop: [68, 76, 78],
          midSeaMid: [38, 46, 50],
          midSeaDeep: [18, 24, 28],
          frontSea: [32, 38, 42],
          haze: [132, 134, 128]
        }
      },
      {
        id: 'kelp_abyss',
        actNum: 6,
        name: '荧光海藻峡谷',
        kicker: '深海新生 · 月核热泉',
        subtitle: '月核矿脉点亮深渊热泉与巨型发光海藻林，随蝠鲼与巨鲸奔向破晓！',
        palette: {
          skyTop: [22, 46, 62],
          skyMid: [44, 86, 98],
          skyHorizon: [112, 174, 172],
          farSea: [24, 62, 74],
          midSeaTop: [36, 108, 118],
          midSeaMid: [16, 56, 72],
          midSeaDeep: [8, 24, 38],
          frontSea: [14, 48, 62],
          haze: [118, 204, 198]
        }
      },
      {
        id: 'dawn',
        actNum: 7,
        name: '破晓彼岸',
        kicker: '终幕 · 晨光破晓',
        subtitle: '浮尘散去，重返玫瑰金晨光洒满的平静翡翠海面，前方即是破晓灯塔',
        palette: {
          skyTop: [40, 74, 118],
          skyMid: [116, 152, 180],
          skyHorizon: [252, 212, 174],
          farSea: [66, 106, 134],
          midSeaTop: [62, 142, 162],
          midSeaMid: [28, 84, 114],
          midSeaDeep: [13, 40, 68],
          frontSea: [24, 70, 98],
          haze: [246, 222, 194]
        }
      }
    ]
  };

  var IMPACT = {
    APPROACH_X: 9200,
    HIT_X: 14800,
    BLEND_BAND: 1500,
    FINALE_X: 67600,
    REBIRTH_MILESTONE_X: 67600
  };

  var ERAS = [
    {
      id: 'moon_sea',
      index: 0,
      isLiquid: true,
      shortName: '月潮之海',
      name: '月潮之海',
      kicker: '启航 · 暮光大洋',
      subtitle: '巨月缓缓坠向海面，乘着长涌驶向未知的彼端',
      omenKey: 'fireApproach',
      omenWhisper: '潮涌骤急，灼热白雾与碎星自天际坠落…',
      startX: 0,
      endX: 13600,
      spawnX: 120,
      waveAmp: 1.0,
      roughness: 0,
      friction: 0.87,
      heatDps: 0,
      coldDps: 0,
      bumpRisk: 0,
      vineRisk: 0,
      starValue: 1,
      palette: {
        skyTop: [25, 31, 68],
        skyMid: [76, 62, 102],
        skyHorizon: [232, 162, 134],
        farSea: [50, 58, 94],
        midSeaTop: [42, 76, 114],
        midSeaMid: [22, 48, 84],
        midSeaDeep: [10, 22, 46],
        frontSea: [18, 34, 62],
        haze: [228, 178, 158]
      }
    },
    {
      id: 'fire_sea',
      index: 1,
      isLiquid: true,
      shortName: '陨落火海',
      name: '陨落火海',
      kicker: '天穹剧变 · 炽海',
      subtitle: '巨月擦撞海平线，大洋在低沉轰鸣中沸腾为赤金火海',
      omenKey: 'ashFall',
      omenWhisper: '焰光渐暗，遮天火山灰与冷雪自苍穹飘落…',
      startX: 13600,
      endX: 24200,
      spawnX: 13900,
      waveAmp: 1.15,
      roughness: 0,
      friction: 0.85,
      heatDps: 11.5,
      coldDps: 0,
      bumpRisk: 0,
      vineRisk: 0,
      starValue: 2,
      palette: {
        skyTop: [28, 15, 36],
        skyMid: [96, 36, 48],
        skyHorizon: [242, 134, 82],
        farSea: [82, 34, 42],
        midSeaTop: [226, 102, 54],
        midSeaMid: [116, 36, 34],
        midSeaDeep: [38, 14, 22],
        frontSea: [54, 22, 28],
        haze: [246, 154, 102]
      }
    },
    {
      id: 'ice_winter',
      index: 2,
      isLiquid: false,
      shortName: '尘冬冰原',
      name: '尘冬冰原',
      kicker: '漫长尘冬 · 封冻',
      subtitle: '大火熄灭、尘云蔽日，沸海凝结为寂静滑冽的无垠坚冰',
      omenKey: 'thawCrack',
      omenWhisper: '尘幕渐散，暖色曙光穿透冰雾，冻原开始消融…',
      startX: 24200,
      endX: 35000,
      spawnX: 24550,
      waveAmp: 1.0,
      roughness: 0,
      friction: 0.95,
      heatDps: 0,
      coldDps: 12.2,
      bumpRisk: 0,
      vineRisk: 0,
      starValue: 3,
      palette: {
        skyTop: [26, 34, 54],
        skyMid: [66, 80, 104],
        skyHorizon: [176, 192, 206],
        farSea: [74, 96, 118],
        midSeaTop: [154, 202, 222],
        midSeaMid: [76, 124, 154],
        midSeaDeep: [26, 48, 76],
        frontSea: [46, 78, 106],
        haze: [192, 206, 218]
      }
    },
    {
      id: 'thawed_wasteland',
      index: 3,
      isLiquid: false,
      shortName: '融冰荒土',
      name: '融冰荒土',
      kicker: '冰雪退去 · 荒原',
      subtitle: '寒冰化尽，露出布满陨石浅坑与碎石的苍茫大地',
      omenKey: 'firstRain',
      omenWhisper: '第一阵温柔细雨落下，干裂岩缝间冒出点点新绿…',
      startX: 35000,
      endX: 45800,
      spawnX: 35350,
      waveAmp: 1.0,
      roughness: 1.0,
      friction: 0.72,
      heatDps: 0,
      coldDps: 0,
      bumpRisk: 1.0,
      vineRisk: 0,
      starValue: 4,
      palette: {
        skyTop: [36, 32, 54],
        skyMid: [98, 74, 78],
        skyHorizon: [222, 174, 134],
        farSea: [94, 72, 64],
        midSeaTop: [164, 118, 86],
        midSeaMid: [112, 74, 56],
        midSeaDeep: [52, 34, 28],
        frontSea: [78, 52, 42],
        haze: [226, 184, 146]
      }
    },
    {
      id: 'sprout_meadow',
      index: 4,
      isLiquid: false,
      shortName: '萌芽青野',
      name: '萌芽青野',
      kicker: '万物苏醒 · 初春',
      subtitle: '春雨润泽大地，缓丘铺满摇曳嫩草与蒲公英暖风',
      omenKey: 'canopyRise',
      omenWhisper: '林雾弥漫，幼树拔节成荫，微光孢子在风中起舞…',
      startX: 45800,
      endX: 56600,
      spawnX: 46150,
      waveAmp: 1.0,
      roughness: 0.08,
      friction: 0.90,
      heatDps: 0,
      coldDps: 0,
      bumpRisk: 0,
      vineRisk: 0,
      starValue: 5,
      palette: {
        skyTop: [48, 92, 136],
        skyMid: [116, 168, 188],
        skyHorizon: [236, 226, 186],
        farSea: [96, 142, 112],
        midSeaTop: [134, 186, 110],
        midSeaMid: [86, 128, 78],
        midSeaDeep: [46, 70, 52],
        frontSea: [68, 108, 70],
        haze: [226, 232, 202]
      }
    },
    {
      id: 'giant_forest',
      index: 5,
      isLiquid: false,
      shortName: '巨木林海',
      name: '巨木林海',
      kicker: '沧海桑田 · 新生',
      subtitle: '参天古木在坠月山麓拔地而起，翡翠云林连绵至天边',
      omenKey: null,
      omenWhisper: '',
      startX: 56600,
      endX: 999999,
      spawnX: 56950,
      waveAmp: 1.0,
      roughness: 0.04,
      friction: 0.93,
      heatDps: 0,
      coldDps: 0,
      bumpRisk: 0,
      vineRisk: 1.0,
      starValue: 7,
      palette: {
        skyTop: [24, 66, 78],
        skyMid: [64, 132, 114],
        skyHorizon: [216, 236, 184],
        farSea: [46, 98, 78],
        midSeaTop: [88, 162, 104],
        midSeaMid: [44, 102, 74],
        midSeaDeep: [18, 46, 40],
        frontSea: [32, 76, 58],
        haze: [204, 232, 188]
      }
    }
  ];

  // 3 项核心强化（初始可见）+ 5 件未知图纸模块（仅在亲历对应天象后由小船夫灵光一现解锁！）
  var SHOP_ITEMS = [
    {
      id: 'rocket',
      category: 'core',
      name: '推进动力',
      tag: '速度·续航',
      maxLevel: 3,
      costs: [20, 50, 105],
      lore: '以旧港黄铜蒸汽喷口改装而成，水面加速与水下推进同步提升。',
      descs: ['推力 +18% · 更省燃料', '航速 +36% · 续航大增', '蓝焰尾喷 · 极速续航'],
      fullDescs: [
        '强化船尾铜喷口，海面与水下基础推力 +18%，燃料消耗更节制。',
        '加挂双联铜罐，航速显著跃升，跨海长途巡游更加轻盈从容。',
        '解锁蓝焰高能尾喷，航速、跃浪手感与长距离续航全面蜕变。'
      ]
    },
    {
      id: 'hull',
      category: 'core',
      name: '船体结构',
      tag: '耐久·减伤',
      maxLevel: 3,
      costs: [18, 45, 95],
      lore: '胡桃木龙骨外覆铆接黄铜护舷，兼顾轻盈浮力与深海抗压。',
      descs: ['耐久 140 · 减伤 18%', '耐久 185 · 减伤 36%', '耐久 240 · 减伤 54%'],
      fullDescs: [
        '加固木舟龙骨，船体耐久上限提至 140，海面磕碰与深海受击减伤 18%。',
        '加厚胡桃木船肋，耐久上限提至 185，减伤 36%，从容穿越沸海碎岩。',
        '鎏金船舷精工成型，耐久上限达 240，全伤害减免 54%，稳渡未知风浪。'
      ]
    },
    {
      id: 'magnet',
      category: 'core',
      name: '拾光星环',
      tag: '吸附·星火',
      maxLevel: 3,
      costs: [18, 45, 95],
      lore: '嵌于船首灯下的微磁星环，能轻柔牵引四散的月尘与深海星珠。',
      descs: ['大范围吸附星火与星珠', '广域吸附 · 星火 +25%', '全屏牵引 · 星火 +50%'],
      fullDescs: [
        '大幅扩大星火与水下星珠吸附半径，掠过洋流与星环不再漏拾。',
        '牵引范围进一步拓宽，且每颗星火带来的船坞收益额外提升 25%。',
        '广域拾光共鸣：超大牵引半径，所有星火与事件总收益额外提升 50%。'
      ]
    },
    {
      id: 'deep_fins',
      category: 'ocean',
      name: '深潜推进器',
      tag: '深潜·破矿',
      maxLevel: 3,
      costs: [24, 60, 125],
      lore: '专为深海探渊调校的静音叶轮推进组，冲刺时可震裂月核矿柱。',
      descs: ['耗气 -30% · 冲刺碎矿柱', '无视深渊水压 · 范围震矿', '耗气减半 · 破水回满燃料'],
      fullDescs: [
        '水下气息消耗降低 30%，空格冲刺冷却缩短，并可直接震碎月核矿柱。',
        '完全适应深海压差区不再减速，冲刺范围震碎炽金月陨并震退提灯鱼。',
        '深渊推进完全体：水下耗气减半，冲刺高速爆发，破水瞬间回满燃料。'
      ]
    },
    {
      id: 'sky_sail',
      category: 'ocean',
      name: '月纹滑翔帆',
      tag: '滑翔·省气',
      maxLevel: 3,
      costs: [24, 60, 125],
      lore: '手绘月纹麻布轻帆，跃浪时柔和缓降，入海后收束成省气流线。',
      descs: ['空中展帆 · 水下滑行省气', '尾流滑翔加速 · 自动回气', '空中二段跳 · 滑行缓回燃料'],
      fullDescs: [
        '跃离浪峰下落时展开月纹布帆柔和缓降；潜入深渊后水下滑行惯性更省气。',
        '乘蓝眼泪暗流、热泉或蝠鲼尾流时大幅提速，并持续缓回水下气息。',
        '云端踏浪帆：高空免费踏云二段跳，滑行期间自动缓缓回复燃料与气息。'
      ]
    },
    {
      id: 'tide_sonar',
      category: 'ocean',
      name: '潮汐声呐仪',
      tag: '寻宝·破雾',
      maxLevel: 3,
      costs: [22, 55, 115],
      lore: '清脆铜制水下听音器，按 Q 发出同心声波，在灰海与冰渊中明辨方位。',
      descs: ['标注遗物与气室 · 识破提灯鱼', '声呐扩距 · 星珠大范围吸附', '声呐极速冷却 · 遗物星火翻倍'],
      fullDescs: [
        '主动声呐自动标注周边未收集遗物与换气沉船气室，并提前照出暗影提灯鱼。',
        '声呐穿透灰雾勾勒海床地形轮廓，大范围牵引深海星珠，收益 +25%。',
        '星潮共鸣仪：声呐冷却大幅缩短，敲钟、矿柱与全章遗物星火奖励翻倍。'
      ]
    },
    {
      id: 'warm_breaker',
      category: 'ocean',
      name: '暖铜破冰舱',
      tag: '破冰·恒温',
      maxLevel: 3,
      costs: [28, 68, 140],
      lore: '面向《霜穹冰海》打造的加厚暖铜艇首，可自下而上撞开冰层呼吸洞。',
      descs: ['耐寒 +45% · 冲刺撞碎薄冰', '耐寒 +75% · 破冰回满气息', '完全免疫极寒 · 可撞裂厚冰'],
      fullDescs: [
        '加装前鼻圆铜破冰环：抵御 45% 冰海极寒减速，冲刺可撞碎薄冰层。',
        '升级双循环地热暖阀：抵御 75% 极寒，撞碎薄冰瞬间回满气息与燃料。',
        '满级恒温破冰艇：完全免疫冰海极寒，可直接撞裂厚冰盖，暖泉缓回耐久。'
      ]
    },
    {
      id: 'heat_shield',
      category: 'era',
      name: '黑曜石隔热壳',
      tag: '火海自动展开',
      eraReq: 'fire_sea',
      maxLevel: 3,
      costs: [25, 60, 120],
      descs: [
        '驶入火海时船底自动包覆黑曜石护板：减免 65% 高温，借熔岩热柱升空。',
        '展开紫铜散热翼片：隔热 90%，火海滑行自动为火箭蓄热回气。',
        '满级抗熔护盾：完全免疫火海高温，顺熔岩滑行缓回耐久。'
      ]
    },
    {
      id: 'quilt',
      category: 'era',
      name: '补丁厚棉被 & 暖炉',
      tag: '冰原自动披上',
      eraReq: 'ice_winter',
      maxLevel: 3,
      costs: [35, 85, 160],
      descs: [
        '驶入冰原时自动给船披上彩色补丁厚棉被：抵御 65% 严寒并稳住冰面。',
        '船头点亮迷你暖炉：抵御 90% 严寒，冰原滑行速度与回气提升。',
        '满级羽绒暖被：完全免疫极寒，冰川飞驰时暖意持续回复耐久。'
      ]
    },
    {
      id: 'springs',
      category: 'era',
      name: '黄铜弹簧滑橇',
      tag: '陆地自动放下',
      eraReq: 'thawed_wasteland',
      maxLevel: 3,
      costs: [60, 130, 220],
      descs: [
        '上陆时船底机械放下黄铜大弹簧与滑橇（水中自动收起）：减免 65% 荒土颠簸。',
        '双联避震滑橇：减免 90% 颠簸，碾过陨石坑自动转化为高弹回跃。',
        '全地形鎏金滑橇：完全免疫颠簸，每次落地触发强力弹跳并奖星火。'
      ]
    },
    {
      id: 'glider',
      category: 'era',
      name: '风铃滑翔翼',
      tag: '腾空自动展开',
      eraReq: 'sprout_meadow',
      maxLevel: 3,
      costs: [85, 180, 300],
      descs: [
        '腾空时自动展开手绘麻布双翼（着地收纳）：减缓下坠、放大风口升力。',
        '双层翠叶翼面：空中滑翔更远，并自动缓慢回复火箭燃料。',
        '满级云林风铃大翼：近乎无重滑翔，穿行青野与林海孢子流轻松连翻。'
      ]
    },
    {
      id: 'prow',
      category: 'era',
      name: '破藤鎏金船首',
      tag: '林海自动展开',
      eraReq: 'giant_forest',
      maxLevel: 3,
      costs: [120, 240, 390],
      descs: [
        '进入巨木林海时船首展开弯月鎏金刃：劈开荆棘巨藤减伤 70% 并爆星火。',
        '翡翠叶纹刃口：无伤切碎巨藤障碍，破藤瞬间爆发冲刺与回气。',
        '新生圣金船首：破藤叠连技、奖高额星火并回复船体耐久。'
      ]
    }
  ];

  // v11 探索轻图鉴目录（5 枚沉海遗物 + 6 类深海生态生物）
  var CODEX_ENTRIES = {
    relics: [
      {
        id: 'relic_watch',
        name: '潮汐铜怀表',
        icon: 'watch',
        hint: '悬于沉海古钟楼顶拱高空',
        lore: '指针停在巨月坠落前的那一刻，表盖内侧刻着旧港潮汐时刻。'
      },
      {
        id: 'relic_flute',
        name: '海月珊瑚笛',
        icon: 'flute',
        hint: '藏于深海荧光水母秘沟最深处',
        lore: '由空心蓝珊瑚雕成的古笛，随暗流轻轻吹过时会传出似鲸鸣的余音。'
      },
      {
        id: 'relic_lantern',
        name: '旧镇琉璃灯',
        icon: 'lantern',
        hint: '悬于半沉旧镇高架断桥端头',
        lore: '旧镇守桥人留下的暖琥珀风灯，即便海雾弥漫也未曾熄灭。'
      },
      {
        id: 'relic_moon_core',
        name: '月核晶簇',
        icon: 'crystal',
        hint: '藏于中部黑烟囱热泉上方水域',
        lore: '自坠海巨月剥落的青金矿晶，在深海微压下仍散发温润星辉。'
      },
      {
        id: 'relic_abyss_bell',
        name: '深渊航海钟',
        icon: 'bell',
        hint: '沉睡于东部荧光巨藻峡谷最深处',
        lore: '远航古船失落的青铜船钟，被发光巨藻温柔缠绕于幽蓝海床。'
      },
      {
        id: 'relic_ice_compass',
        realm: 'frost_sea',
        name: '极光星盘',
        icon: 'ice_compass',
        hint: '【霜穹冰海】悬于北风探险号冰船船首冰间湖上空',
        lore: '旧极地船队留下的黄铜星盘，指针总在极光盛放时指向最近的暖泉绿洲。'
      },
      {
        id: 'relic_narwhal_tusk',
        realm: 'frost_sea',
        name: '螺旋冰牙笛',
        icon: 'ice_tusk',
        hint: '【霜穹冰海】藏于西部蓝冰拱廊深谷侧壁',
        lore: '由自然脱落的独角鲸螺旋长牙雕成，水波穿孔而过会发出清越极地长吟。'
      },
      {
        id: 'relic_aurora_prism',
        realm: 'frost_sea',
        name: '折光寒晶核',
        icon: 'ice_prism',
        hint: '【霜穹冰海】沉睡于东部极光冰殿拱顶高处',
        lore: '天然六棱冰晶，能将极夜天穹洒下的微弱极光折射为温暖金绿光束。'
      },
      {
        id: 'relic_frost_lantern',
        realm: 'frost_sea',
        name: '雪夜守望灯',
        icon: 'ice_lantern',
        hint: '【霜穹冰海】安放于东部地热暖泉旁的冰晶崖畔',
        lore: '装有地热余烬的暖铜提灯，在冰封百年的海床下依旧燃烧着不灭暖焰。'
      }
    ],
    fauna: [
      {
        id: 'fauna_sardine',
        name: '银光沙丁鱼群',
        icon: 'sardine',
        hint: '游弋于浅海与沉船气室之间',
        lore: '遇舟自动分流又于船尾合拢；沸海与灰海降临时，它们总会成群引向最近的沉船气室。'
      },
      {
        id: 'fauna_manta',
        name: '月影蝠鲼',
        icon: 'manta',
        hint: '在中层水域优雅振翼巡游',
        lore: '宽大柔美的菱形巨翼划出柔和青白尾流，贴近尾流滑行可大幅节省气息。'
      },
      {
        id: 'fauna_jelly',
        name: '荧光水母群',
        icon: 'jelly',
        hint: '栖息于浅海与深海荧光水母沟',
        lore: '透明伞盖随潮汐呼吸伸缩，轻触柔伞即可借力上浮并拾取逸散氧气泡。'
      },
      {
        id: 'fauna_angler',
        name: '深渊提灯鱼',
        icon: 'angler',
        hint: '仅在撞击沸海与尘幕灰海期现身',
        lore: '隐身于灰蒙浑水暗影中摇曳暖黄诱饵；声呐可提前识破真身，鱼鳍冲刺即可震退。'
      },
      {
        id: 'fauna_kelp',
        name: '发光海藻林',
        icon: 'kelp',
        hint: '扎根于海床峡谷，沉降新生期璀璨盛放',
        lore: '吸收坠海月核矿质而生的巨型丝带海藻，穿行其间会扬起蓝眼泪磷光并拓宽视野。'
      },
      {
        id: 'fauna_whale',
        name: '深渊与月下蓝鲸',
        icon: 'whale',
        hint: '巡游于东部海域水面与深海远景',
        lore: '温柔的深海巨灵；在浑浊灰海里传出低沉远鸣，于清澈与破晓时重返海面伴游。'
      },
      {
        id: 'fauna_sea_angel',
        name: '冰海天使群',
        icon: 'sea_angel',
        hint: '【霜穹冰海】翩跹于冰下暖泉与薄冰裂隙之间',
        lore: '晶莹剔透的极地裸海蝶，胸口泛着樱粉暖光，轻拂潜艇即可驱散极寒。'
      },
      {
        id: 'fauna_aurora_jelly',
        name: '极光水母伞',
        icon: 'aurora_jelly',
        hint: '【霜穹冰海】成群飘浮在孔雀蓝冰下空腔中',
        lore: '半透明伞盖流转着翡翠与粉紫极光色晕，是冰海深处最温柔的呼吸浮标。'
      },
      {
        id: 'fauna_narwhal',
        name: '极地独角鲸',
        icon: 'narwhal',
        hint: '【霜穹冰海】巡游于冰下中层，按 Q 声呐可唤其撞裂冰层',
        lore: '头生象牙螺旋长角的冰海骑士；听见潜艇声呐呼唤时，会欣然助你撞开厚冰封锁。'
      },
      {
        id: 'fauna_ice_turtle',
        name: '沉眠冰渊巨龟',
        icon: 'ice_turtle',
        hint: '【霜穹冰海】静静悬浮于中部深水区，龟背自成暖岩绿洲',
        lore: '背负地热暖岩与发光苔藓穹顶的远古海龟，为迷途旅人提供一处移动的温暖港湾。'
      }
    ],
    wonders: [
      {
        id: 'wonder_boil',
        name: '沸海沉陨',
        icon: 'wonder_boil',
        hint: '落月撞击后潜于炽红沸海下方见证沉陨或裂窟',
        lore: '巨月坠落刹那，海面化作翻涌炽红的沸腾穹顶，灼热碎岩拖着银色泡柱缓缓沉入海底。'
      },
      {
        id: 'wonder_ash',
        name: '尘幕灰海',
        icon: 'wonder_ash',
        hint: '浮尘遮蔽阳光时驾小潜艇穿越灰蒙浑水与黑烟囱',
        lore: '火山灰与淤泥遮蔽天光，唯有一束暖金柔光与声呐回响，在寂静海雪中照亮沉没废墟。'
      },
      {
        id: 'wonder_dawn',
        name: '破晓晨海',
        icon: 'wonder_dawn',
        hint: '浮尘散尽迎来玫瑰金晨光，重返平静海面',
        lore: '漫长尘幕终会沉降，第一缕玫瑰金朝阳洒满翡翠海面，蓝鲸与旧镇钟楼再度沐浴晨曦。'
      },
      {
        id: 'wonder_harbor',
        name: '焕新灯塔港',
        icon: 'wonder_harbor',
        hint: '唤醒全部 3 座沉海月潮共鸣碑后归返暮光灯塔港',
        lore: '三座古碑共鸣贯通归港洋流，旧港重燃万家暖灯，翡翠极光与蓝鲸群从此常伴这座海湾。'
      },
      {
        id: 'wonder_polar_mist',
        name: '极昼冰雾',
        icon: 'wonder_polar_mist',
        hint: '【霜穹冰海】初入冰海，在珍珠白极昼薄雾中守望浮冰与旧船',
        lore: '冷月悬于苍蓝天幕，雪峰与半封冰古帆船在静谧冰雾中缓缓吐露远古航海往事。'
      },
      {
        id: 'wonder_aurora_night',
        name: '翡翠粉紫极光',
        icon: 'wonder_aurora_night',
        hint: '【霜穹冰海】于极光夜幕下浮出冰间湖或折射极光棱镜',
        lore: '翡翠薄荷与星海粉紫交织成漫天轻纱，极光透入厚冰之下，把整座深谷染作琉璃宫殿。'
      },
      {
        id: 'wonder_frost_sanctuary',
        name: '极光冰穹圣殿',
        icon: 'wonder_frost_sanctuary',
        hint: '【霜穹冰海】唤醒全部 3 座冰海共鸣碑见证极光圣殿永恒盛放',
        lore: '三座冰封古碑在独角鲸长鸣与极光折射中苏醒，整片霜穹冰海从此绽放永恒极光与温暖星灯。'
      }
    ]
  };

  // v13 Step 1：4 套纯净 Q 版机械小潜艇涂装（零鱼鳍，仅变换绘本水彩机身与腰带配色）
  var SUB_SKINS = [
    {
      id: 'cream',
      name: '鹅黄经典',
      tag: '初始涂装',
      unlockHint: '初始自带',
      swatch: ['#f6ca6e', '#e5725a'],
      hull: ['#fff3be', '#f6ca6e', '#db8f52', '#8e4e34'],
      tower: ['#fff5c8', '#f4c86e', '#dc9052'],
      accent: '#e5725a',
      vane: '#c86a54',
      belly: 'rgba(255, 248, 232, 0.68)',
      rim: '#e6b466'
    },
    {
      id: 'mint',
      name: '薄荷海盐',
      tag: '委托解锁',
      unlockHint: '完成守望者委托「银鱼流光」',
      swatch: ['#86d8cc', '#e8b974'],
      hull: ['#dcfaf4', '#8cd8cc', '#4ea8a4', '#28646e'],
      tower: ['#e6fcf7', '#94dcd0', '#54aca8'],
      accent: '#e8b86c',
      vane: '#c69454',
      belly: 'rgba(242, 254, 250, 0.72)',
      rim: '#e8be74'
    },
    {
      id: 'coral',
      name: '珊瑚奶橘',
      tag: '委托解锁',
      unlockHint: '完成守望者委托「赤穹沸海」',
      swatch: ['#f29b7e', '#fff0d6'],
      hull: ['#ffe5d8', '#f49c7e', '#d66e5c', '#7e3836'],
      tower: ['#ffece2', '#f6a488', '#d47260'],
      accent: '#f2e0be',
      vane: '#c8725a',
      belly: 'rgba(255, 245, 238, 0.72)',
      rim: '#e6b87a'
    },
    {
      id: 'brass',
      name: '黄铜典藏',
      tag: '委托解锁',
      unlockHint: '完成守望者委托「灰海守望」',
      swatch: ['#d8aa62', '#82dce6'],
      hull: ['#f7e3b2', '#d6a45c', '#9c6a38', '#54351e'],
      tower: ['#fae9be', '#dab068', '#9e6c3a'],
      accent: '#7cd4e0',
      vane: '#9c6d42',
      belly: 'rgba(250, 236, 206, 0.56)',
      rim: '#f4d284'
    },
    {
      id: 'aurora',
      name: '极光琉璃',
      tag: '全遗物典藏',
      unlockHint: '集齐霜穹冰海全部 4 枚沉海遗物',
      swatch: ['#98f0e2', '#c8a8f4'],
      hull: ['#e6fff9', '#92ece0', '#64b8d8', '#3c4e82'],
      tower: ['#eefffb', '#a4f0e4', '#72bedc'],
      accent: '#c8a6f6',
      vane: '#8e84d2',
      belly: 'rgba(244, 255, 252, 0.76)',
      rim: '#ffe8a4'
    }
  ];

  // v14.5 图示化古碑解谜卡（一级只看大图与短标，点开二级查看详尽步骤！）
  var SHRINE_GUIDES = {
    moon_sea: [
      {
        id: 'shrine_shallow', name: '潮汐浅海碑', diagram: 'fish_rings',
        loc: '西浅海 · 罗盘第 1 颗星菱', how: '带银鱼群穿过双环',
        detailSteps: [
          '向西潜至罗盘第 1 颗星菱下方，寻找碑前两道竖立发光古石门环。',
          '靠近门环或按 Q 声呐即可唤来银光沙丁鱼群跟随在潜艇尾后。',
          '匀速带领鱼群依次横向穿过两道发光圆环，两环皆亮金丝即唤醒古碑。'
        ],
        payoff: '唤醒后点亮西浅海归港荧光暗流，并记录 1/3 跨海航门进度。'
      },
      {
        id: 'shrine_vault', name: '裂窟月核碑', diagram: 'vault_motes',
        loc: '中部秘窟 · 罗盘第 2 颗星菱', how: '落月后运3光球归碑',
        detailSteps: [
          '静待天象自然演进至「撞击沸海」（170s）震裂中部海底秘窟（一裂永开）。',
          '秘窟开启后，顺着碑座延伸出的金色虚线星轨，逐一靠近 3 颗游离月核光尘。',
          '光尘会自动轻柔牵引在潜艇周围，将其依次带回石碑凹槽镶嵌即唤醒。'
        ],
        payoff: '唤醒后解锁秘窟永久星火宝藏，并记录 1/3 跨海航门进度。'
      },
      {
        id: 'shrine_geode', name: '晶洞深渊碑', diagram: 'echo_duet',
        loc: '东深谷晶洞 · 罗盘第 3 颗星菱', how: '金圈亮Q时合拍×3',
        detailSteps: [
          '潜入东部深谷晶洞石拱下方，游近古碑会自动开启 3 拍回声二重唱。',
          '注视古碑外圈向内收缩的引导光环，等光环贴合内圈变金并亮出「Q」字样时按 Q 回应。',
          '连续合拍 3 次（任意等级声呐均可顺畅回应，错过仅重拍当前节拍）即唤醒。'
        ],
        payoff: '三碑全醒后，东端跨海星潮石门苏醒，返抵西港还将触发灯塔港焕新演出。'
      }
    ],
    frost_sea: [
      {
        id: 'frost_shrine_tusk', name: '暖泉霜碑', diagram: 'narwhal_strike',
        loc: '西暖泉畔 · 罗盘第 1 颗星菱', how: '碑前按Q唤独角鲸撞冰',
        detailSteps: [
          '潜入西侧地热暖泉附近的冰封古碑前，先借暖泉驱散极寒并补足气息。',
          '靠近被厚冰封锁的古碑按 Q 发出主动声呐脉冲。',
          '附近的极地独角鲸将循声挥动发光螺旋长角冲撞碎冰壳，冰碎即唤醒。'
        ],
        payoff: '唤醒后碑周散发恒温暖光，可随时按 Q 回气除寒。'
      },
      {
        id: 'frost_shrine_prism2', name: '棱镜极光碑', diagram: 'prism_2',
        loc: '西深冰谷 · 罗盘第 2 颗星菱', how: '按Q转2棱镜折射融冰',
        detailSteps: [
          '潜入西部孔雀蓝深冰谷，在极光天柱沿线找到 2 枚悬空六棱冰棱镜。',
          '游近每枚棱镜按 Q 旋转倾角；当棱镜上方出现「✓」且奏响高音叮咚声即对齐。',
          '两枚棱镜连成完整极光折光束直射冰封古碑后，保持约 1.2 秒融冰即唤醒。'
        ],
        payoff: '唤醒后蓝冰拱廊常驻翡翠极光柔光，照亮深谷遗物路径。'
      },
      {
        id: 'frost_shrine_prism3', name: '冰渊圣殿碑', diagram: 'prism_3',
        loc: '东深冰殿 · 罗盘第 3 颗星菱', how: '按Q转3棱镜折射融冰',
        detailSteps: [
          '深入东部极光冰殿，途中可善用冰拱穹顶气室与「珊瑚气泡囊」补足气息。',
          '依次游近谷中 3 枚冰棱镜按 Q 旋转至「✓」对齐状态，逐级折射极光束。',
          '极光直射最深处圣殿古碑并融解冰封，完成冰海全部 3 座古碑唤醒。'
        ],
        payoff: '三碑齐醒触发「极光冰穹圣殿」终章演出，并收录第 26 枚典藏邮票！'
      }
    ]
  };

  // v13 Step 1：暮光灯塔港守望者「博物委托板」（将实景邮票拍照与潜艇涂装、潮汐怀表奖励打通！）
  var COMMISSIONS = [
    {
      id: 'comm_sardine',
      title: '银鱼流光',
      icon: 'sardine',
      reqKind: 'fauna',
      reqId: 'fauna_sardine',
      desc: '水下靠近或按 Q 留影',
      detailDesc: '潜入《月潮之海》浅海或蓝眼泪区域，靠近银光沙丁鱼群或按 Q 声呐唤起鱼群伴游，即可自动拍录实景邮票。',
      rewardStars: 45,
      rewardSkin: 'mint',
      rewardLabel: '+45✦ · 薄荷海盐涂装'
    },
    {
      id: 'comm_boil',
      title: '赤穹沸海',
      icon: 'wonder_boil',
      reqKind: 'wonder',
      reqId: 'wonder_boil',
      desc: '落月沸海下潜留影',
      detailDesc: '静待天象演进至「撞击沸海」（170s~215s）或使用时沙瓶切入该幕，在沸腾赤海下潜即可自动留影「沸海沉陨」。',
      rewardStars: 65,
      rewardSkin: 'coral',
      rewardLabel: '+65✦ · 珊瑚奶橘涂装'
    },
    {
      id: 'comm_ash',
      title: '灰海守望',
      icon: 'wonder_ash',
      reqKind: 'wonder',
      reqId: 'wonder_ash',
      desc: '灰海浑水下潜留影',
      detailDesc: '在浮尘遮蔽阳光的「尘幕灰海」（215s~275s）期间潜入浑浊深海，开启探照灯即可自动留影「尘幕灰海」。',
      rewardStars: 75,
      rewardSkin: 'brass',
      rewardLabel: '+75✦ · 黄铜典藏涂装'
    },
    {
      id: 'comm_dawn',
      title: '破晓归帆',
      icon: 'wonder_dawn',
      reqKind: 'wonder',
      reqId: 'wonder_dawn',
      desc: '破晓浅水或海面留影',
      detailDesc: '熬过灰海与回清，迎来玫瑰金「破晓晨海」（320s~370s）时浮出水面或处于浅水区，即可自动拍下「破晓晨海」。',
      rewardStars: 90,
      rewardItem: { id: 'time_bottle', qty: 2 },
      rewardLabel: '+90✦ · 2×时沙漂流瓶'
    }
  ];

  // v14.5 3 格「极简航海行囊」消耗型道具配置（含二级详情说明与获取途径！）
  var SATCHEL_ITEMS = [
    {
      id: 'time_bottle',
      key: '1',
      name: '时沙漂流瓶',
      shortName: '时沙瓶',
      desc: '流转天象至下一幕',
      detailDesc: '放出一缕流动星沙，触发 1.85 秒水彩天幕延时流转演出，平稳将当前海域切入下一幕天象。适合后期精准补拍各幕奇观邮票或触发专属事件。',
      obtainHint: '自然亲历一次落月撞击后解锁：船坞补给（45✦）、海底漂流物、暮光风灯、沸海炽金月陨、灰海盲探点与破晓鲸跃共振均会产出。',
      cost: 45,
      maxCount: 3,
      requiresImpact: true
    },
    {
      id: 'coral_bubble',
      key: '2',
      name: '珊瑚气泡囊',
      shortName: '气泡囊',
      desc: '满气去寒 · 微修船体',
      detailDesc: '深潜遇险时按 2 键捏碎，瞬间将水下气息回满至 100%、清零《霜穹冰海》极寒值、恢复 55% 燃料并修补 18 点船体耐久。',
      obtainHint: '开局自带 1 个；可在船坞随时补给（25✦），或从海底漂流物、血月退潮秘匣、回清珊瑚三绽与冰雾古船箱拾得。',
      cost: 25,
      maxCount: 3,
      requiresImpact: false
    },
    {
      id: 'star_lure',
      key: '3',
      name: '星辉萤饵',
      shortName: '星辉饵',
      desc: '照明灰海 · 吸引生灵',
      detailDesc: '在艇首投出一枚持续 12 秒的暖金水彩光球：大幅照亮灰海浑水与埋藏点，自动召唤附近银鱼群/冰海天使靠拢，并提前照出暗影中的深渊提灯鱼。',
      obtainHint: '开局自带 1 个；可在船坞随时补给（30✦），或从海底漂流物、蓝眼泪水母烟花环与冰雾补给箱获得。',
      cost: 30,
      maxCount: 3,
      requiresImpact: false
    }
  ];

  var ECONOMY = {
    STAR_VALUE: 1,
    BUOY_STAR_BONUS: 5,
    FLIP_STAR_BONUS: 6,
    SMOOTH_LAND_STAR: 2,
    PLUME_STAR_BONUS: 4,
    SPRING_BOUNCE_STAR: 3,
    VINE_SLICE_STAR: 8,
    STAGE_CLEAR_BONUS: 60,
    REBIRTH_BONUS_STARS: 80,
    DIST_DIVISOR: 14
  };

  return {
    SINGLE_SCENE_MODE: SINGLE_SCENE_MODE,
    EXPLORE_MODE: EXPLORE_MODE,
    WORLD_CYCLE: WORLD_CYCLE,
    SEA_VOYAGE: SEA_VOYAGE,
    FROST_VOYAGE: FROST_VOYAGE,
    SURF: SURF,
    IMPACT: IMPACT,
    ERAS: ERAS,
    SHOP_ITEMS: SHOP_ITEMS,
    CODEX_ENTRIES: CODEX_ENTRIES,
    SUB_SKINS: SUB_SKINS,
    SHRINE_GUIDES: SHRINE_GUIDES,
    COMMISSIONS: COMMISSIONS,
    SATCHEL_ITEMS: SATCHEL_ITEMS,
    ECONOMY: ECONOMY
  };
})();
