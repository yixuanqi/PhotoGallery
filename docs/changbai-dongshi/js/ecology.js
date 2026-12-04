window.Changbai2D = window.Changbai2D || {};

(function (NS) {
  'use strict';

  const Audio = NS.Audio;
  const INK = '#3b261d';

  // 全局永久解锁状态（跨幕保存并写入 localStorage）
  const unlocks = {
    valleyLadder: false,      // ① 红松谷中段悬崖红绳木梯捷径
    valleySanctuary: false,   // ① 红松谷冰封老山客密室
    lakeIceCave: false,       // ② 冰瀑西翼水帘隐秘冰窟 + 通往③幕暗道
    canyonEastBridge: false   // ③ 熔岩裂谷东翼原木便桥捷径
  };
  // 四幕野外篝火点燃状态（0=未燃, 1=松枝小火, 2=白桦旺炭大火）
  const litCampfires = {};

  function getCampfireTier(id) { return litCampfires[id] || 0; }
  function setCampfireTier(id, tier) { litCampfires[id] = tier ? Math.max(1, Math.min(2, tier)) : 0; }
  function extinguishAllCampfires() {
    Object.keys(litCampfires).forEach(k => { delete litCampfires[k]; });
  }

  // ④ 幕天池三座火山石灯笼永久点燃记录（跨存档保留，雪夜三灯齐明自动展开极光冰径！）
  const litStoneLanterns = {};
  let auroraBlend = 0;        // 0..1 极光与冰径展开进度
  let auroraPlayedChord = false;

  function isStoneLanternLit(id) { return !!litStoneLanterns[id]; }
  function getLitStoneLanternCount() {
    let c = 0;
    ['summitLanternWest', 'summitLanternMid', 'summitLanternEast'].forEach(k => { if (litStoneLanterns[k]) c++; });
    return c;
  }
  function setStoneLanternLit(id, val) {
    if (val) litStoneLanterns[id] = 1;
    else delete litStoneLanterns[id];
  }
  function getAuroraBlend() { return auroraBlend; }
  function isAuroraBridgeOpen() { return auroraBlend >= 0.45; }

  function getUnlocks() { return unlocks; }
  function isUnlocked(key) { return !!unlocks[key]; }
  function setUnlocked(key, val) {
    if (Object.prototype.hasOwnProperty.call(unlocks, key)) {
      unlocks[key] = !!val;
    }
  }
  function exportState() {
    return {
      valleyLadder: unlocks.valleyLadder ? 1 : 0,
      valleySanctuary: unlocks.valleySanctuary ? 1 : 0,
      lakeIceCave: unlocks.lakeIceCave ? 1 : 0,
      canyonEastBridge: unlocks.canyonEastBridge ? 1 : 0,
      litCampfires: Object.assign({}, litCampfires),
      litStoneLanterns: Object.assign({}, litStoneLanterns)
    };
  }
  function importState(data) {
    if (!data || typeof data !== 'object') return;
    unlocks.valleyLadder = !!data.valleyLadder;
    unlocks.valleySanctuary = !!data.valleySanctuary;
    unlocks.lakeIceCave = !!data.lakeIceCave;
    unlocks.canyonEastBridge = !!data.canyonEastBridge;
    extinguishAllCampfires();
    if (data.litCampfires && typeof data.litCampfires === 'object') {
      Object.keys(data.litCampfires).forEach(k => {
        if (data.litCampfires[k]) litCampfires[k] = data.litCampfires[k] >= 2 ? 2 : 1;
      });
    }
    Object.keys(litStoneLanterns).forEach(k => { delete litStoneLanterns[k]; });
    if (data.litStoneLanterns && typeof data.litStoneLanterns === 'object') {
      Object.keys(data.litStoneLanterns).forEach(k => {
        if (data.litStoneLanterns[k]) litStoneLanterns[k] = 1;
      });
    }
    auroraBlend = 0;
    auroraPlayedChord = false;
  }
  function resetAll() {
    unlocks.valleyLadder = false;
    unlocks.valleySanctuary = false;
    unlocks.lakeIceCave = false;
    unlocks.canyonEastBridge = false;
    extinguishAllCampfires();
    Object.keys(litStoneLanterns).forEach(k => { delete litStoneLanterns[k]; });
    auroraBlend = 0;
    auroraPlayedChord = false;
  }

  // =========================================================================
  // 1. 按幕构建活生态与大地图实景探索元素
  // =========================================================================
  function createSceneEcology(def) {
    const id = def.id;
    const wildlife = [];
    const icicles = [];
    const iceCaches = [];
    const sanctuaries = [];
    const shortcuts = [];
    const campfires = [];
    const stoneLanterns = [];
    const dogFetchSpots = [];
    let auroraLotus = null;
    const nightTreasures = [];
    const fxParticles = [];
    const flyRewards = [];

    if (id === 'valley') {
      const mY1960 = def.midCliffY ? def.midCliffY(1960) : 1643;
      const mY2380 = def.midCliffY ? def.midCliffY(2380) : 1635;
      const mY2940 = def.midCliffY ? def.midCliffY(2940) : 1660;
      const mY3360 = def.midCliffY ? def.midCliffY(3360) : 1666;

      // 活体动物：① 幕上阶西林雪兔 + 下阶东谷雪兔 + 崖畔雪雀（指引冰封老山客密室）
      wildlife.push(
        {
          id: 'vHareWest', kind: 'hare',
          x: 1365, y: 1055, startX: 1365, startY: 1055,
          facing: -1, hopPhase: 0, state: 'idle', spookTimer: 0,
          waitAnim: 0, stepAccum: 0,
          waypoints: [[1210, 1110], [1055, 1185], [915, 1265]],
          wpIdx: 0,
          reward: { id: 'hare_ginseng_sprout', name: '雪兔冬藏野参苗', category: 'herb', basePrice: 86, qualityLabel: '循迹奇遇', iconType: 'ginseng' },
          rewardHint: '雪兔带路刨出了一株野参苗'
        },
        {
          id: 'vHareEast', kind: 'hare',
          x: 3340, y: 2790, startX: 3340, startY: 2790,
          facing: 1, hopPhase: 0, state: 'idle', spookTimer: 0,
          waitAnim: 0, stepAccum: 0,
          waypoints: [[3520, 2880], [3685, 2975], [3790, 3055]],
          wpIdx: 0,
          reward: { id: 'pine_cone', name: '雪兔藏冬饱满松塔簇', category: 'herb', basePrice: 54, qualityLabel: '雪兔冬粮', iconType: 'pinecone' },
          rewardHint: '循雪兔梅花印寻得一簇饱满松塔'
        },
        {
          id: 'vFinchMid', kind: 'finch', goalUnlockKey: 'valleySanctuary',
          x: 3180, y: mY2940 + 165, perchX: 3180, perchY: mY2940 + 165,
          targetX: 3360, targetY: mY3360 + 112,
          settleX: 3304, settleY: mY3360 + 144,
          facing: 1, state: isUnlocked('valleySanctuary') ? 'done' : 'perched', flyT: 0, circleT: 0, wingPhase: 0,
          chirpCd: 0
        }
      );

      // 崖壁嵌玉冰柱（挥棍敲落即爆山货）
      icicles.push(
        {
          id: 'vIcicle1', x: 2380, y: mY2380 + 128, hits: 0, maxHits: 2, broken: false, shakeT: 0,
          coreColor: '#58c49a', coreHi: '#b6f7dc',
          reward: { id: 'cliff_ice_jade', name: '崖冰松花玉芯', category: 'stone', basePrice: 96, qualityLabel: '震冰获玉', iconType: 'jade' }
        },
        {
          id: 'vIcicle2', x: 2940, y: mY2940 + 128, hits: 0, maxHits: 2, broken: false, shakeT: 0,
          coreColor: '#e89b3c', coreHi: '#ffe09e',
          reward: { id: 'amber_pine_resin', name: '冰封琥珀红松脂', category: 'herb', basePrice: 68, qualityLabel: '透亮松珀', iconType: 'honey' }
        }
      );

      // 提灯原地融冰晶穴（提着灯笼走近停留 1.6s 自然融化取宝，零按键！）
      iceCaches.push(
        {
          id: 'vCache1', x: 2145, y: 1215, melt: 0, melted: false,
          coreColor: '#e8a242', glowRgb: '255, 206, 112',
          reward: { id: 'amber_pine_resin', name: '冻晶琥珀松脂', category: 'herb', basePrice: 72, qualityLabel: '提灯融冰', iconType: 'honey' }
        },
        {
          id: 'vCache2', x: 1525, y: 2685, melt: 0, melted: false,
          coreColor: '#66d2a4', glowRgb: '140, 242, 198',
          reward: { id: 'ice_cordyceps', name: '雪底寒冰冬虫草', category: 'herb', basePrice: 118, qualityLabel: '暖灯融获', iconType: 'ginseng' }
        }
      );

      // 隐藏秘境：冰封老山客密室岩缝（3 棍破冰开启）
      sanctuaries.push({
        id: 'valleySanctuary',
        unlockKey: 'valleySanctuary',
        name: '冰封老山客密室',
        x: 3360, y: mY3360 + 128,
        hits: 0, maxHits: 3, shakeT: 0,
        portalTarget: null,
        reward: { id: 'brass_pipe', name: '老山客百年铜烟锅', category: 'stone', basePrice: 165, qualityLabel: '秘室遗珍', iconType: 'antique' },
        unlockToast: '破开冰封岩缝！寻得老山客密室遗珍'
      });

      // 雪夜荧光秘宝（入夜后提灯照射显形：荧光冰晶苔 + 夜露朱砂参籽）
      nightTreasures.push(
        {
          id: 'vNightMoss', x: 2040, y: 2410, style: 'moss',
          glowRgb: '112, 246, 224', coreCol: '#6cf2d8', hiCol: '#d6fff6',
          bloom: 0, chimed: false, harvested: false,
          reward: { id: 'night_crystal_moss', name: '雪夜荧光冰晶苔', category: 'herb', basePrice: 146, qualityLabel: '雪夜萤光', iconType: 'ginseng' }
        },
        {
          id: 'vNightBerry', x: 1085, y: 1490, style: 'berry',
          glowRgb: '255, 132, 118', coreCol: '#f25c4e', hiCol: '#ffd0c4',
          bloom: 0, chimed: false, harvested: false,
          reward: { id: 'night_cinnabar_berry', name: '夜露朱砂参籽', category: 'herb', basePrice: 152, qualityLabel: '夜露灵珍', iconType: 'ginseng' }
        }
      );

      // 野外篝火石灶（下阶地窨子暖坪：可燃白桦干柴取暖并烤火推演昼夜！）
      campfires.push({
        id: 'valleyCampfire', name: '地窨子前篝火灶',
        x: 2630, y: 2812, emberTimer: 0
      });

      // 可打通回环捷径：中段悬崖红绳木梯（从上阶踢落，打通上下两阶直线通行！）
      shortcuts.push({
        id: 'valleyLadder',
        unlockKey: 'valleyLadder',
        kind: 'ladder',
        name: '悬崖红绳木梯',
        x: 1960,
        topY: mY1960 - 12,
        botY: mY1960 + 134,
        triggerX: 1960,
        triggerY: mY1960 - 24,
        unlockToast: '踢落悬崖红绳木梯！上下双阶已贯通'
      });
    } else if (id === 'lake') {
      const nY1560 = def.northWallY(1560);
      const nY1830 = def.northWallY(1830);
      const nY2640 = def.northWallY(2640);

      // 活体动物：冰瀑谷东林雪兔 + 聚龙温泉西林紫貂 + 瀑布西岸雪雀（指引水帘隐秘冰窟）
      wildlife.push(
        {
          id: 'lHareEast', kind: 'hare',
          x: 2740, y: 1110, startX: 2740, startY: 1110,
          facing: 1, hopPhase: 0, state: 'idle', spookTimer: 0,
          waitAnim: 0, stepAccum: 0,
          waypoints: [[2890, 1055], [3030, 990], [3145, 935]],
          wpIdx: 0,
          reward: { id: 'hare_ginseng_sprout', name: '林缘雪兔野参苗', category: 'herb', basePrice: 92, qualityLabel: '雪兔引路', iconType: 'ginseng' },
          rewardHint: '跟着雪兔在冷杉根下寻得野参苗'
        },
        {
          id: 'lSableSpring', kind: 'sable',
          x: 985, y: 1175, startX: 985, startY: 1175,
          facing: -1, hopPhase: 0, state: 'idle', spookTimer: 0,
          waitAnim: 0, stepAccum: 0,
          waypoints: [[905, 1310], [860, 1465], [915, 1605]],
          wpIdx: 0,
          reward: { id: 'ancient_coins', name: '紫貂刨出古铜钱串', category: 'stone', basePrice: 122, qualityLabel: '紫貂奇遇', iconType: 'antique' },
          rewardHint: '紫貂在泉畔雪窝刨出一串古铜钱'
        },
        {
          id: 'lFinchFalls', kind: 'finch', goalUnlockKey: 'lakeIceCave',
          x: 1965, y: 785, perchX: 1965, perchY: 785,
          targetX: 1830, targetY: nY1830 + 12,
          settleX: 1888, settleY: nY1830 + 38,
          facing: -1, state: isUnlocked('lakeIceCave') ? 'done' : 'perched', flyT: 0, circleT: 0, wingPhase: 0,
          chirpCd: 0
        }
      );

      // 崖壁嵌玉冰柱
      icicles.push(
        {
          id: 'lIcicleWest', x: 1560, y: nY1560 + 22, hits: 0, maxHits: 2, broken: false, shakeT: 0,
          coreColor: '#58c49a', coreHi: '#b6f7dc',
          reward: { id: 'cliff_ice_jade', name: '崖冰松花玉芯', category: 'stone', basePrice: 98, qualityLabel: '瀑崖震玉', iconType: 'jade' }
        },
        {
          id: 'lIcicleEast', x: 2640, y: nY2640 + 22, hits: 0, maxHits: 2, broken: false, shakeT: 0,
          coreColor: '#f2c14e', coreHi: '#fff3b8',
          reward: { id: 'ancient_coins', name: '冰嵌关东古铜钱', category: 'stone', basePrice: 88, qualityLabel: '震冰奇获', iconType: 'antique' }
        }
      );

      // 提灯融冰晶穴
      iceCaches.push(
        {
          id: 'lCache1', x: 1755, y: 1095, melt: 0, melted: false,
          coreColor: '#5ad2c6', glowRgb: '132, 244, 232',
          reward: { id: 'cave_cold_jade', name: '冰髓青松花玉', category: 'stone', basePrice: 118, qualityLabel: '提灯融冰', iconType: 'jade' }
        },
        {
          id: 'lCache2', x: 2860, y: 1275, melt: 0, melted: false,
          coreColor: '#e8a242', glowRgb: '255, 210, 122',
          reward: { id: 'ice_cordyceps', name: '冻湖寒冰冬虫草', category: 'herb', basePrice: 120, qualityLabel: '暖灯融获', iconType: 'ginseng' }
        }
      );

      // 雪夜荧光秘宝（冻湖深湾星辉夜游鱼群 + 瀑布东湾月华蓝萤玉髓）
      nightTreasures.push(
        {
          id: 'lNightFish', x: 2245, y: 1790, style: 'fishVortex',
          glowRgb: '126, 234, 255', coreCol: '#5ed2fa', hiCol: '#dff8ff',
          bloom: 0, chimed: false, harvested: false,
          reward: { id: 'night_starlight_fish', name: '星辉夜游冰鱼王', category: 'fish', basePrice: 172, qualityLabel: '雪夜星辉', iconType: 'fish' }
        },
        {
          id: 'lNightJade', x: 2485, y: 815, style: 'crystal',
          glowRgb: '132, 242, 212', coreCol: '#64dfb8', hiCol: '#d6fff0',
          bloom: 0, chimed: false, harvested: false,
          reward: { id: 'night_moon_jade', name: '月华蓝萤玉髓', category: 'stone', basePrice: 166, qualityLabel: '月华夜凝', iconType: 'jade' }
        }
      );

      // v3.4 大黄涉险叼宝点（② 幕冻湖极薄危险冰区中央，主角难踏、轻巧大黄可飞奔叼回！）
      dogFetchSpots.push(
        {
          id: 'lakeDogFetchWest', kind: 'thinIce',
          x: 1835, y: 1620, triggerDist: 260,
          gemColor: '#66e6c4', gemHi: 'rgba(182, 255, 236, 0.92)',
          pickedUp: false, harvested: false, fetching: false,
          reward: { id: 'ice_heart_jade', name: '冰心古玉佩', category: 'stone', basePrice: 210, qualityLabel: '大黄涉险奇珍', iconType: 'jade' }
        },
        {
          id: 'lakeDogFetchEast', kind: 'thinIce',
          x: 2625, y: 1945, triggerDist: 260,
          gemColor: '#76d8ff', gemHi: 'rgba(202, 246, 255, 0.92)',
          pickedUp: false, harvested: false, fetching: false,
          reward: { id: 'abyss_star_jade', name: '冰渊星纹松花玉', category: 'stone', basePrice: 215, qualityLabel: '大黄涉险奇珍', iconType: 'jade' }
        }
      );

      // 野外篝火石灶（观瀑东坡雪坪：俯瞰冻湖与冰瀑，随时烤火等晴雪或雪夜！）
      campfires.push({
        id: 'lakeCampfire', name: '观瀑东坡篝火灶',
        x: 2340, y: 1020, emberTimer: 0
      });

      // 隐藏秘境 + 跨幕暗道：冰瀑西翼水帘隐秘冰窟（破冰后爆极品玉 + 永久直通 ③ 幕背风岩穴！）
      sanctuaries.push({
        id: 'lakeIceCave',
        unlockKey: 'lakeIceCave',
        name: '水帘隐秘冰窟',
        x: 1830, y: nY1830 + 22,
        hits: 0, maxHits: 3, shakeT: 0,
        portalTarget: {
          targetScene: 'canyon',
          spawnPos: { x: 1395, y: 1132 },
          crossingText: '穿水帘冰窟暗道 · 直抵熔岩峡谷岩穴'
        },
        reward: { id: 'cave_cold_jade', name: '冰窟寒髓松花玉', category: 'stone', basePrice: 168, qualityLabel: '秘窟孤品', iconType: 'jade' },
        unlockToast: '破开水帘隐秘冰窟！获寒髓玉并打通通峡暗道'
      });
    } else if (id === 'canyon') {
      const nY1840 = def.northWallY(1840);
      const nY2980 = def.northWallY(2980);
      const rY2640 = def.midCliffY ? def.midCliffY(2640) : 1441;

      // 活体动物：峡谷西林紫貂 + 东岸雪雀（指引东裂谷便桥捷径）
      wildlife.push(
        {
          id: 'cSableWest', kind: 'sable',
          x: 1215, y: 1815, startX: 1215, startY: 1815,
          facing: -1, hopPhase: 0, state: 'idle', spookTimer: 0,
          waitAnim: 0, stepAccum: 0,
          waypoints: [[1095, 1715], [1005, 1615], [945, 1525]],
          wpIdx: 0,
          reward: { id: 'rift_dragon_obsidian', name: '紫貂刨出玄晶黑曜玉', category: 'stone', basePrice: 126, qualityLabel: '紫貂奇遇', iconType: 'obsidian' },
          rewardHint: '跟着紫貂在风岩缝中寻得玄晶黑曜玉'
        },
        {
          id: 'cFinchEast', kind: 'finch', goalUnlockKey: 'canyonEastBridge',
          x: 2445, y: rY2640 - 46, perchX: 2445, perchY: rY2640 - 46,
          targetX: 2640, targetY: rY2640 - 16,
          settleX: 2684, settleY: rY2640 - 26,
          facing: 1, state: isUnlocked('canyonEastBridge') ? 'done' : 'perched', flyT: 0, circleT: 0, wingPhase: 0,
          chirpCd: 0
        }
      );

      // 崖壁嵌玉冰柱
      icicles.push(
        {
          id: 'cIcicleWest', x: 1840, y: nY1840 + 22, hits: 0, maxHits: 2, broken: false, shakeT: 0,
          coreColor: '#7eb8ff', coreHi: '#d2ecff',
          reward: { id: 'volcanic_obsidian', name: '崖冰玄晶黑曜岩', category: 'stone', basePrice: 108, qualityLabel: '震冰获晶', iconType: 'obsidian' }
        },
        {
          id: 'cIcicleEast', x: 2980, y: nY2980 + 22, hits: 0, maxHits: 2, broken: false, shakeT: 0,
          coreColor: '#58c49a', coreHi: '#b6f7dc',
          reward: { id: 'cliff_ice_jade', name: '峡壁青纹松花玉', category: 'stone', basePrice: 106, qualityLabel: '震冰获玉', iconType: 'jade' }
        }
      );

      // 提灯融冰晶穴
      iceCaches.push(
        {
          id: 'cCache1', x: 2265, y: 1135, melt: 0, melted: false,
          coreColor: '#86c2ff', glowRgb: '150, 212, 255',
          reward: { id: 'obsidian_top', name: '冻岩镜面黑曜晶', category: 'stone', basePrice: 136, qualityLabel: '提灯融冰', iconType: 'obsidian' }
        },
        {
          id: 'cCache2', x: 2825, y: 1845, melt: 0, melted: false,
          coreColor: '#66d2a4', glowRgb: '140, 242, 198',
          reward: { id: 'ice_cordyceps', name: '高岭冰隙冬虫草', category: 'herb', basePrice: 124, qualityLabel: '暖灯融获', iconType: 'ginseng' }
        }
      );

      // 雪夜荧光秘宝（裂谷南岸幽蓝火山萤石簇）
      nightTreasures.push(
        {
          id: 'cNightFluorite', x: 1945, y: 1895, style: 'crystal',
          glowRgb: '148, 176, 255', coreCol: '#7b9ef8', hiCol: '#dce6ff',
          bloom: 0, chimed: false, harvested: false,
          reward: { id: 'night_volcanic_fluorite', name: '幽蓝火山萤石簇', category: 'stone', basePrice: 178, qualityLabel: '峡谷夜萤', iconType: 'obsidian' }
        }
      );

      // v3.4 大黄涉险叼宝点（③ 幕熔岩裂谷激流危岩，大黄可灵巧跃岩叼回！）
      dogFetchSpots.push(
        {
          id: 'canyonDogFetchRift', kind: 'riftRock',
          x: 1620, y: 1622, triggerDist: 235,
          gemColor: '#8cb2ff', gemHi: 'rgba(208, 228, 255, 0.92)',
          pickedUp: false, harvested: false, fetching: false,
          reward: { id: 'rift_ember_obsidian', name: '裂谷炽纹黑曜珠', category: 'stone', basePrice: 205, qualityLabel: '大黄涉险奇珍', iconType: 'obsidian' }
        }
      );

      // 野外篝火石灶（背风暖石岩穴内：白毛风绝佳避寒处，烤火守夜推演天色！）
      campfires.push({
        id: 'canyonCampfire', name: '岩穴避风篝火灶',
        x: 1485, y: 1138, emberTimer: 0
      });

      // 隐藏暗道返程入口（与 ② 幕水帘冰窟双向贯通：一旦 ② 幕破冰开启即在此显露温暖幽蓝暗道！）
      sanctuaries.push({
        id: 'canyonCaveReturn',
        unlockKey: 'lakeIceCave',
        name: '冰窟暗道返口',
        x: 1352, y: 1076,
        hits: 0, maxHits: 3, shakeT: 0,
        returnOnly: true,
        standaloneGrotto: true,
        portalTarget: {
          targetScene: 'lake',
          spawnPos: { x: 1830, y: 635 },
          crossingText: '沿冰窟暗道 · 返长白冰瀑水帘西岸'
        },
        reward: null,
        unlockToast: ''
      });

      // 可打通回环捷径：裂谷东翼原木便桥（交互放桥跨越东裂谷 + 震落孤品黑曜晶！）
      shortcuts.push({
        id: 'canyonEastBridge',
        unlockKey: 'canyonEastBridge',
        kind: 'bridge',
        name: '东裂谷原木便桥',
        x: 2640,
        topY: rY2640 - 12,
        botY: rY2640 + 164,
        triggerX: 2640,
        triggerY: rY2640 - 26,
        reward: { id: 'rift_dragon_obsidian', name: '裂谷龙鳞黑曜晶', category: 'stone', basePrice: 162, qualityLabel: '峡谷孤品', iconType: 'obsidian' },
        unlockToast: '放下东裂谷原木便桥！获裂谷龙鳞黑曜晶'
      });
    } else if (id === 'summit') {
      wildlife.push(
        {
          id: 'sSableSouth', kind: 'sable',
          x: 1510, y: 1475, startX: 1510, startY: 1475,
          facing: -1, hopPhase: 0, state: 'idle', spookTimer: 0,
          waitAnim: 0, stepAccum: 0,
          waypoints: [[1380, 1510], [1265, 1545], [1190, 1568]],
          wpIdx: 0,
          reward: { id: 'rift_dragon_obsidian', name: '天池雪貂黑曜原晶', category: 'stone', basePrice: 138, qualityLabel: '天池奇遇', iconType: 'obsidian' },
          rewardHint: '雪貂在天池南坡刨出了一枚黑曜原晶'
        },
        {
          id: 'sFinchDeck', kind: 'finch', goalTreasureId: 'summitObsidian',
          x: 2045, y: 1210, perchX: 2045, perchY: 1210,
          targetX: 2295, targetY: 1295,
          settleX: 2324, settleY: 1288,
          facing: 1, state: (def.treasures && def.treasures.some(tr => tr.id === 'summitObsidian' && tr.harvested)) ? 'done' : 'perched',
          flyT: 0, circleT: 0, wingPhase: 0,
          chirpCd: 0
        }
      );

      // 野外篝火石灶（天池观景台西畔石坪：围炉赏天池星河昼夜流转！）
      campfires.push({
        id: 'summitCampfire', name: '天池雪坪篝火灶',
        x: 1715, y: 1228, emberTimer: 0
      });

      // v3.4 ④ 幕天池「三座火山石灯笼」（雪夜全数点亮即召唤长白冬夜极光与湖心冰径！）
      stoneLanterns.push(
        { id: 'summitLanternWest', name: '西崖火山石灯', x: 1472, y: 1205 },
        { id: 'summitLanternMid',  name: '观景台石灯',   x: 1836, y: 1138 },
        { id: 'summitLanternEast', name: '东崖火山石灯', x: 2365, y: 1265 }
      );
      // 天池湖心秘礁终极镇山孤品「天池冰魄雪莲」
      auroraLotus = {
        id: 'summitSnowLotus',
        x: 1910, y: 808,
        harvested: false,
        reward: { id: 'tianchi_snow_lotus', name: '天池冰魄雪莲', category: 'herb', basePrice: 320, qualityLabel: '天池镇山孤品', iconType: 'ginseng' }
      };

      // 雪夜镇山荧光秘宝（天池星泪寒晶）
      nightTreasures.push(
        {
          id: 'sNightCrystal', x: 1535, y: 1138, style: 'crystal',
          glowRgb: '164, 248, 255', coreCol: '#7eeeff', hiCol: '#ffffff',
          bloom: 0, chimed: false, harvested: false,
          reward: { id: 'tianchi_star_crystal', name: '天池星泪寒晶', category: 'stone', basePrice: 220, qualityLabel: '雪夜镇山孤品', iconType: 'jade' }
        }
      );

      iceCaches.push(
        {
          id: 'sCacheWest', x: 1645, y: 1315, melt: 0, melted: false,
          coreColor: '#76e6c8', glowRgb: '140, 248, 224',
          reward: { id: 'cave_cold_jade', name: '天池冰髓松花玉', category: 'stone', basePrice: 142, qualityLabel: '天池融冰', iconType: 'jade' }
        }
      );
    }

    return {
      sceneId: id,
      wildlife,
      icicles,
      iceCaches,
      sanctuaries,
      shortcuts,
      campfires,
      stoneLanterns,
      dogFetchSpots,
      auroraLotus,
      nightTreasures,
      fxParticles,
      flyRewards
    };
  }

  // =========================================================================
  // 2. 粒子与实物飞入背囊动画辅助
  // =========================================================================
  function spawnBurst(eco, x, y, color, count, isIce) {
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 48 + Math.random() * 98;
      eco.fxParticles.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 8,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.5 - (isIce ? 75 : 48),
        r: isIce ? (3.2 + Math.random() * 3.0) : (2.6 + Math.random() * 2.2),
        color: k % 3 === 0 ? '#ffffff' : color,
        isIce: !!isIce,
        age: 0,
        life: 0.45 + Math.random() * 0.25
      });
    }
  }

  function awardDirectItem(eco, x, y, item, toastMsg, hooks) {
    if (!item) return;
    eco.flyRewards.push({
      x0: x, y0: y - 10,
      iconType: item.iconType || 'jade',
      age: 0, life: 0.56
    });
    if (Audio && Audio.playHarvestSuccess) Audio.playHarvestSuccess();
    if (NS.Gameplay) {
      NS.Gameplay.addItemsToBag([Object.assign({}, item)]);
      if (toastMsg) NS.Gameplay.showToast(toastMsg);
    }
    if (hooks && hooks.requestSave) hooks.requestSave();
  }

  // =========================================================================
  // 3. 逐帧更新（活体野生动物 AI + 提灯物理融冰 + 碎片/飞物特效）
  // =========================================================================
  function triggerFinchGuide(eco, finch) {
    if (!finch || finch.state === 'flying' || finch.state === 'circling' || finch.state === 'landing' || finch.state === 'flyAway' || finch.state === 'done') return false;
    finch.state = 'flying';
    finch.flyT = 0;
    finch.perchX = finch.x;
    finch.perchY = finch.y;
    spawnBurst(eco, finch.x, finch.y - 4, '#fffdf9', 6, false);
    if (Audio && Audio.playBirdChirp) Audio.playBirdChirp();
    return true;
  }

  function update(eco, dt, t, player, hooks, env) {
    if (!eco) return;
    const nightFactor = (env && typeof env.nightFactor === 'number') ? env.nightFactor : 0;
    const hasWindLantern = !!(env && env.hasWindLantern);
    const meltSpeedMul = (env && typeof env.meltSpeedMul === 'number') ? env.meltSpeedMul : 1.0;

    for (let i = eco.fxParticles.length - 1; i >= 0; i--) {
      const p = eco.fxParticles[i];
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.isIce ? 260 : 90) * dt;
      if (p.age >= p.life) eco.fxParticles.splice(i, 1);
    }
    for (let i = eco.flyRewards.length - 1; i >= 0; i--) {
      eco.flyRewards[i].age += dt;
      if (eco.flyRewards[i].age >= eco.flyRewards[i].life) eco.flyRewards.splice(i, 1);
    }

    for (let i = 0; i < eco.icicles.length; i++) {
      if (eco.icicles[i].shakeT > 0) eco.icicles[i].shakeT = Math.max(0, eco.icicles[i].shakeT - dt * 4.5);
    }
    for (let i = 0; i < eco.sanctuaries.length; i++) {
      if (eco.sanctuaries[i].shakeT > 0) eco.sanctuaries[i].shakeT = Math.max(0, eco.sanctuaries[i].shakeT - dt * 4.5);
    }

    // 3.22 ④ 幕天池雪夜三石灯极光奇观演化（雪夜且三灯齐明 -> 丝滑展开极光与极光冰径！）
    if (eco.sceneId === 'summit') {
      const allLit = getLitStoneLanternCount() >= 3;
      const targetAurora = (allLit && nightFactor >= 0.35) ? 1.0 : 0.0;
      const rate = targetAurora > auroraBlend ? 0.55 : 0.85;
      auroraBlend += (targetAurora - auroraBlend) * Math.min(1, dt * rate * 2.2);
      if (Math.abs(targetAurora - auroraBlend) < 0.005) auroraBlend = targetAurora;
      if (auroraBlend > 0.35 && Math.random() < dt * 9) {
        eco.fxParticles.push({
          x: 1910 + (Math.random() - 0.5) * 120,
          y: 800 + Math.random() * 310,
          vx: (Math.random() - 0.5) * 18,
          vy: -20 - Math.random() * 24,
          r: 2.0 + Math.random() * 1.8,
          color: Math.random() < 0.5 ? '#88fce0' : '#bceeff',
          isIce: false, age: 0, life: 0.78
        });
      }
      if (!allLit || nightFactor < 0.25) auroraPlayedChord = false;
    } else {
      auroraBlend = Math.max(0, auroraBlend - dt * 1.5);
    }

    // 3.25 野外点燃篝火：持续飘升暖橙火星与袅袅轻烟
    if (eco.stoneLanterns) {
      const lanR = (env && env.hasWindLantern) ? 132 : 102;
      for (let i = 0; i < eco.stoneLanterns.length; i++) {
        const sl = eco.stoneLanterns[i];
        if (!isStoneLanternLit(sl.id) && Math.hypot(player.x - sl.x, player.y - sl.y) < lanR) {
          return igniteStoneLantern(eco, sl, hooks, env);
        }
      }
    }
    if (eco.dogFetchSpots) {
      for (let i = 0; i < eco.dogFetchSpots.length; i++) {
        const df = eco.dogFetchSpots[i];
        if (!df.harvested && !df.fetching && Math.hypot(player.x - df.x, player.y - df.y) < df.triggerDist) {
          return commandDogFetch(eco, df, hooks);
        }
      }
    }

    if (eco.campfires) {
      for (let i = 0; i < eco.campfires.length; i++) {
        const cf = eco.campfires[i];
        const tier = getCampfireTier(cf.id);
        if (tier <= 0) continue;
        cf.emberTimer = (cf.emberTimer || 0) - dt;
        if (cf.emberTimer <= 0) {
          cf.emberTimer = tier >= 2 ? 0.085 : 0.14;
          eco.fxParticles.push({
            x: cf.x + (Math.random() - 0.5) * 18,
            y: cf.y - 16 - Math.random() * 10,
            vx: (Math.random() - 0.5) * 22,
            vy: -38 - Math.random() * (tier >= 2 ? 42 : 26),
            r: tier >= 2 ? (2.2 + Math.random() * 1.6) : (1.8 + Math.random() * 1.2),
            color: Math.random() < 0.45 ? '#fff2a6' : '#ff9838',
            isIce: false,
            age: 0,
            life: 0.65 + Math.random() * 0.45
          });
        }
      }
    }

    // 3.3 大地图物理「提灯融冰晶穴」
    for (let i = 0; i < eco.iceCaches.length; i++) {
      const ic = eco.iceCaches[i];
      if (ic.melted) continue;
      const d = Math.hypot(player.x - ic.x, player.y - ic.y);
      if (d < (hasWindLantern ? 118 : 84)) {
        const prevStep = Math.floor(ic.melt * 4);
        ic.melt = Math.min(1.0, ic.melt + dt * (hasWindLantern ? 1.18 : 0.62) * meltSpeedMul);
        const curStep = Math.floor(ic.melt * 4);
        if (curStep > prevStep && Audio && Audio.playIceMelt) {
          Audio.playIceMelt(0.5 + ic.melt * 0.5);
        }
        if (Math.random() < dt * 11) {
          eco.fxParticles.push({
            x: ic.x + (Math.random() - 0.5) * 28,
            y: ic.y - 4 + (Math.random() - 0.5) * 12,
            vx: (Math.random() - 0.5) * 18,
            vy: -26 - Math.random() * 20,
            r: 2.5 + Math.random() * 2.0,
            color: '#ffe49e',
            isIce: false,
            age: 0, life: 0.55
          });
        }
        if (ic.melt >= 1.0) {
          ic.melted = true;
          spawnBurst(eco, ic.x, ic.y - 4, '#c4f2ff', 14, true);
          if (Audio && Audio.playWaterSplash) Audio.playWaterSplash(0.65);
          awardDirectItem(eco, ic.x, ic.y, ic.reward, `提灯融冰：获 ${ic.reward.name}`, hooks);
        }
      } else if (ic.melt > 0) {
        ic.melt = Math.max(0, ic.melt - dt * 0.16);
      }
    }

    // 3.35 雪夜荧光秘宝演化（入夜后提灯照射绽放显形；防风铜马灯照射半径翻倍！）
    if (eco.nightTreasures && eco.nightTreasures.length > 0) {
      const revealR = hasWindLantern ? 245 : 122;
      for (let i = 0; i < eco.nightTreasures.length; i++) {
        const nt = eco.nightTreasures[i];
        if (nt.harvested) continue;
        if (nightFactor < 0.35) {
          nt.bloom = Math.max(0, nt.bloom - dt * 1.4);
          continue;
        }
        const d = Math.hypot(player.x - nt.x, player.y - nt.y);
        const lit = d < revealR;
        const target = lit ? 1.0 : 0.22;
        nt.bloom += (target - nt.bloom) * Math.min(1, dt * (lit ? 4.2 : 1.6));
        if (lit && !nt.chimed && nt.bloom > 0.55) {
          nt.chimed = true;
          if (Audio && Audio.playNightChime) Audio.playNightChime();
          if (hooks && hooks.revealFog) hooks.revealFog(nt.x, nt.y, 185);
          if (NS.Gameplay) NS.Gameplay.showToast(`提灯照亮雪夜秘宝：${nt.reward.name}`);
        }
        if (nt.bloom > 0.35 && Math.random() < dt * (lit ? 8 : 2.5)) {
          eco.fxParticles.push({
            x: nt.x + (Math.random() - 0.5) * 32,
            y: nt.y - 4 + (Math.random() - 0.5) * 14,
            vx: (Math.random() - 0.5) * 16,
            vy: -20 - Math.random() * 18,
            r: 2.2 + Math.random() * 1.8,
            color: nt.hiCol,
            isIce: false,
            age: 0, life: 0.72
          });
        }
      }
    }

    // 3.4 活体野生动物追踪 AI
    const isSprinting = (player.sprintBlend || 0) > 0.45;
    for (let i = 0; i < eco.wildlife.length; i++) {
      const a = eco.wildlife[i];
      if (a.kind === 'finch') {
        if (a.state === 'done') continue;
        if (typeof a.alpha !== 'number') {
          a.alpha = 1; a.idleHopT = 0; a.idleHopPause = 1.2; a.settledTime = 0;
          a.flyVx = 0; a.flyVy = 0; a.flyAwayT = 0; a.baseX = a.x; a.baseY = a.y;
        }
        const isAir = (a.state === 'flying' || a.state === 'circling' || a.state === 'landing' || a.state === 'flyAway');
        a.wingPhase += dt * (isAir ? 24 : 5.5);
        if (a.chirpCd > 0) a.chirpCd = Math.max(0, a.chirpCd - dt);

        // 判断该雪雀指引的秘境/捷径/宝点是否已完成
        let goalDone = false;
        if (a.goalUnlockKey && isUnlocked(a.goalUnlockKey)) {
          goalDone = true;
        } else if (a.goalTreasureId && env && Array.isArray(env.treasures)) {
          for (let ti = 0; ti < env.treasures.length; ti++) {
            if (env.treasures[ti].id === a.goalTreasureId && env.treasures[ti].harvested) {
              goalDone = true;
              break;
            }
          }
        }

        const startFlyAway = () => {
          if (a.state === 'flyAway') return;
          a.state = 'flyAway';
          a.flyAwayT = 0;
          const dirX = (player.x > a.x) ? -1 : 1;
          a.facing = dirX;
          a.flyVx = dirX * (155 + Math.random() * 45);
          a.flyVy = -128 - Math.random() * 34;
          spawnBurst(eco, a.x, a.y - 4, '#fffdf9', 6, false);
          if (Audio && Audio.playBirdChirp && a.chirpCd <= 0) {
            a.chirpCd = 1.2;
            Audio.playBirdChirp();
          }
        };

        const dP = Math.hypot(player.x - a.x, player.y - a.y);

        if (a.state === 'flyAway') {
          a.flyAwayT += dt;
          a.x += a.flyVx * dt;
          a.y += a.flyVy * dt + Math.sin(a.flyAwayT * 9.0) * 18 * dt;
          a.flyVy -= 24 * dt;
          if (Math.random() < dt * 9 && a.alpha > 0.25) {
            eco.fxParticles.push({
              x: a.x, y: a.y + 3, vx: (Math.random() - 0.5) * 16, vy: 14,
              r: 2.0, color: '#fff8e2', isIce: false, age: 0, life: 0.42
            });
          }
          a.alpha = a.flyAwayT > 0.95 ? Math.max(0, 1 - (a.flyAwayT - 0.95) / 0.55) : 1;
          if (a.flyAwayT >= 1.5) {
            a.alpha = 0;
            a.state = 'done';
          }
          continue;
        }

        // 目标一经完成，无论处于哪个活跃状态均立刻欢快振翅飞离（包含 flying / landing！）
        if (goalDone) {
          startFlyAway();
          continue;
        }

        const circleEntryX = a.targetX + 34;
        const circleEntryY = a.targetY - 26;
        const landX = typeof a.settleX === 'number' ? a.settleX : (a.targetX + 26);
        const landY = typeof a.settleY === 'number' ? a.settleY : (a.targetY + 12);

        if (a.state === 'perched') {
          a.idleHopPause -= dt;
          if (a.idleHopPause <= 0) {
            a.idleHopT += dt * 4.8;
            if (a.idleHopT >= 1) {
              a.idleHopT = 0;
              a.idleHopPause = 1.4 + Math.random() * 1.6;
              a.facing = Math.random() < 0.5 ? 1 : -1;
            }
          }
          if (dP < 155) {
            triggerFinchGuide(eco, a);
          }
        } else if (a.state === 'flying') {
          // 精确飞向盘旋入口点 (circleEntryX, circleEntryY)，实现 0px 零跳变平滑入圈！
          a.flyT = Math.min(1, a.flyT + dt * 0.58);
          const u = a.flyT;
          const ease = u * u * (3 - 2 * u);
          a.x = a.perchX + (circleEntryX - a.perchX) * ease;
          a.y = a.perchY + (circleEntryY - a.perchY) * ease - Math.sin(u * Math.PI) * 52;
          a.facing = (circleEntryX >= a.perchX) ? 1 : -1;
          if (Math.random() < dt * 10) {
            eco.fxParticles.push({
              x: a.x, y: a.y + 4, vx: (Math.random() - 0.5) * 20, vy: 12,
              r: 2.2, color: '#fff4c8', isIce: false, age: 0, life: 0.45
            });
          }
          if (a.flyT >= 1) {
            a.x = circleEntryX;
            a.y = circleEntryY;
            a.state = 'circling';
            a.circleT = 0;
            if (Audio && Audio.playBirdChirp) Audio.playBirdChirp();
          }
        } else if (a.state === 'circling') {
          a.circleT += dt;
          const ang = a.circleT * 3.4;
          a.x = a.targetX + Math.cos(ang) * 34;
          a.y = a.targetY - 26 + Math.sin(ang) * 16;
          a.facing = Math.sin(ang) > 0 ? -1 : 1;
          if (a.circleT >= 3.6) {
            // 过渡至柔和降落滑翔段 ('landing')，零瞬移稳稳落上洞口旁平整雪地！
            a.state = 'landing';
            a.landT = 0;
            a.landStartX = a.x;
            a.landStartY = a.y;
          }
        } else if (a.state === 'landing') {
          a.landT = Math.min(1, (a.landT || 0) + dt * 2.1);
          const u = a.landT;
          const ease = u * u * (3 - 2 * u);
          a.x = a.landStartX + (landX - a.landStartX) * ease;
          a.y = a.landStartY + (landY - a.landStartY) * ease - Math.sin(u * Math.PI) * 10;
          a.facing = (landX >= a.landStartX) ? 1 : -1;
          if (a.landT >= 1) {
            a.x = landX; a.y = landY;
            a.state = 'settled';
            a.settledTime = 0;
            a.baseX = landX; a.baseY = landY;
            a.idleHopT = 0; a.idleHopPause = 0.7;
          }
        } else if (a.state === 'settled') {
          a.settledTime += dt;
          a.idleHopPause -= dt;
          if (a.idleHopPause <= 0) {
            a.idleHopT += dt * 5.2;
            if (a.idleHopT >= 1) {
              a.idleHopT = 0;
              a.idleHopPause = 1.1 + Math.random() * 1.4;
              a.facing = (player.x > a.x) ? 1 : -1;
            }
          }
          // 玩家贴近跟前时：刚落脚不久则轻盈起飞再盘旋，停留较久则欢快飞离天际
          if (dP < 86) {
            if (a.settledTime > 2.2) startFlyAway();
            else {
              triggerFinchGuide(eco, a);
            }
          }
        }
        continue;
      }

      // 惰性补齐平滑运动状态字段（彻底消除 148px 边界 60/144Hz 翻转闪烁与原地秒消失！）
      if (typeof a.vx !== 'number') {
        a.vx = 0; a.vy = 0; a.moveBlend = 0; a.waiting = false;
        a.waitLookT = 0; a.fleeTimer = 0; a.fleeDx = 0; a.fleeDy = 0; a.alpha = 1;
      }

      if (a.state === 'done') continue;
      if (a.state === 'spooked') {
        a.spookTimer -= dt;
        if (a.spookTimer <= 0) {
          a.state = 'idle';
          a.x = a.startX; a.y = a.startY;
          a.vx = 0; a.vy = 0; a.moveBlend = 0; a.waiting = false;
          a.wpIdx = 0; a.alpha = 0.05;
        }
        continue;
      }

      // 受惊逃窜 ('fleeing') 或 寻宝完毕欢快跑进林中 ('leaving')：高速奔逃 + 扬雪留痕 + 远去渐隐！
      if (a.state === 'fleeing' || a.state === 'leaving') {
        a.fleeTimer -= dt;
        const fleeSpd = a.state === 'fleeing'
          ? (a.kind === 'hare' ? 285 : 315)
          : (a.kind === 'hare' ? 215 : 235);
        a.vx += (a.fleeDx * fleeSpd - a.vx) * Math.min(1, dt * 11);
        a.vy += (a.fleeDy * fleeSpd - a.vy) * Math.min(1, dt * 11);
        const stepX = a.vx * dt, stepY = a.vy * dt;
        a.x += stepX; a.y += stepY;
        const stepLen = Math.hypot(stepX, stepY);
        if (Math.abs(a.vx) > 16) a.facing = a.vx > 0 ? 1 : -1;
        a.moveBlend = Math.min(1, a.moveBlend + dt * 8);
        a.hopPhase += dt * (a.kind === 'hare' ? 16.5 : 18.0);
        a.stepAccum += stepLen;
        if (a.stepAccum >= 26) {
          a.stepAccum = 0;
          if (hooks && hooks.stampAnimalTrack && a.alpha > 0.35) {
            hooks.stampAnimalTrack(a.x, a.y, Math.atan2(a.vy, a.vx), a.kind);
          }
        }
        if (Math.random() < dt * 14 && a.alpha > 0.25) {
          eco.fxParticles.push({
            x: a.x - a.facing * 8 + (Math.random() - 0.5) * 8, y: a.y - 1,
            vx: -a.vx * 0.18 + (Math.random() - 0.5) * 24, vy: -18 - Math.random() * 18,
            r: 2.6, color: '#fffdf9', isIce: false, age: 0, life: 0.38
          });
        }
        const fadeWin = 0.42;
        a.alpha = a.fleeTimer < fadeWin ? Math.max(0, a.fleeTimer / fadeWin) : 1.0;
        if (a.fleeTimer <= 0) {
          a.vx = 0; a.vy = 0; a.moveBlend = 0; a.alpha = 0;
          if (a.state === 'fleeing') {
            a.state = 'spooked';
            a.spookTimer = 4.6;
          } else {
            a.state = 'done';
          }
        }
        continue;
      }

      // 回归后柔和淡入
      if (a.alpha < 1) a.alpha = Math.min(1, a.alpha + dt * 2.2);

      const dP = Math.hypot(player.x - a.x, player.y - a.y);

      // 主角冲刺莽撞靠近 -> 触发真实奔逃动画，先撒腿跑开再远去淡出！
      if (dP < 172 && isSprinting && (a.state === 'idle' || a.state === 'leading')) {
        let ex = a.x - player.x, ey = a.y - player.y;
        const eLen = Math.hypot(ex, ey);
        if (eLen > 1) { ex /= eLen; ey /= eLen; }
        else { ex = a.facing || 1; ey = -0.35; }
        // 带一点斜向侧切更像野外林间窜逃
        const swerve = a.kind === 'sable' ? 0.22 : -0.18;
        const rdx = ex * Math.cos(swerve) - ey * Math.sin(swerve);
        const rdy = ex * Math.sin(swerve) + ey * Math.cos(swerve);
        const rLen = Math.hypot(rdx, rdy) || 1;
        a.fleeDx = rdx / rLen;
        a.fleeDy = rdy / rLen;
        a.facing = a.fleeDx >= 0 ? 1 : -1;
        a.state = 'fleeing';
        a.fleeTimer = 1.18;
        a.waiting = false;
        a.vx = a.fleeDx * 140;
        a.vy = a.fleeDy * 140;
        spawnBurst(eco, a.x, a.y - 3, '#fffdf9', 8, false);
        if (Audio && Audio.playSnowThump) Audio.playSnowThump(0.35);
        if (NS.Gameplay) NS.Gameplay.showToast(a.kind === 'hare' ? '跑太急惊跑了雪兔，稍候缓步再寻' : '脚步太急惊跑了紫貂，放缓脚步靠近');
        continue;
      }

      if (a.state === 'idle') {
        a.waitAnim += dt;
        a.vx *= Math.pow(0.002, dt);
        a.vy *= Math.pow(0.002, dt);
        a.moveBlend = Math.max(0, a.moveBlend - dt * 5.0);
        if (dP < 225) {
          a.state = 'leading';
          a.waiting = false;
          a.waitLookT = 0;
          if (Audio && Audio.playSnowThump) Audio.playSnowThump(0.28);
          if (NS.Gameplay) NS.Gameplay.showToast(a.kind === 'hare' ? '雪兔竖耳蹦起，缓步顺迹跟去' : '紫貂摇尾蹿林，轻步随它探秘');
        }
      } else if (a.state === 'leading') {
        const wp = a.waypoints[a.wpIdx];
        if (!wp) {
          a.state = 'digging';
          a.waitAnim = 0;
          a.waiting = false;
          continue;
        }
        const dx = wp[0] - a.x, dy = wp[1] - a.y;
        const distWp = Math.hypot(dx, dy);

        // 宽迟滞等待判定：拉开超过 195px 才停步等待，主角追近到 132px 以内才继续前跑（彻底根治边界抽搐翻转！）
        if (!a.waiting && dP > 195 && distWp > 18) {
          a.waiting = true;
          a.waitLookT = 0;
        } else if (a.waiting && dP < 132) {
          a.waiting = false;
          a.waitLookT = 0;
        }

        if (a.waiting) {
          a.waitAnim += dt;
          a.waitLookT += dt;
          a.vx *= Math.pow(0.001, dt);
          a.vy *= Math.pow(0.001, dt);
          a.moveBlend = Math.max(0, a.moveBlend - dt * 5.5);
          // 停稳 0.35s 后才轻轻回头望向主角，绝不瞬间乱翻！
          if (a.waitLookT > 0.35 && Math.abs(player.x - a.x) > 18) {
            a.facing = (player.x > a.x) ? 1 : -1;
          }
        } else if (distWp > 12) {
          const spd = a.kind === 'hare' ? 148 : 162;
          const tvx = (dx / distWp) * spd;
          const tvy = (dy / distWp) * spd;
          a.vx += (tvx - a.vx) * Math.min(1, dt * 9.5);
          a.vy += (tvy - a.vy) * Math.min(1, dt * 9.5);
          const stepX = a.vx * dt, stepY = a.vy * dt;
          const stepLen = Math.hypot(stepX, stepY);
          if (stepLen >= distWp) {
            a.x = wp[0]; a.y = wp[1];
          } else {
            a.x += stepX; a.y += stepY;
          }
          if (Math.abs(a.vx) > 16) a.facing = a.vx > 0 ? 1 : -1;
          a.moveBlend = Math.min(1, a.moveBlend + dt * 6.5);
          a.hopPhase += dt * (a.kind === 'hare' ? 10.5 : 12.2);
          a.stepAccum += Math.min(stepLen, distWp);
          if (a.stepAccum >= 24) {
            a.stepAccum = 0;
            if (hooks && hooks.stampAnimalTrack) {
              hooks.stampAnimalTrack(a.x, a.y, Math.atan2(a.vy, a.vx), a.kind);
            }
          }
        } else {
          a.wpIdx++;
          if (a.wpIdx >= a.waypoints.length) {
            a.state = 'digging';
            a.waitAnim = 0;
            a.waiting = false;
          }
        }
      } else if (a.state === 'digging') {
        a.waitAnim += dt;
        a.vx *= Math.pow(0.001, dt);
        a.vy *= Math.pow(0.001, dt);
        a.moveBlend = Math.max(0, a.moveBlend - dt * 6.0);
        if (Math.random() < dt * 9) {
          eco.fxParticles.push({
            x: a.x + (Math.random() - 0.5) * 16, y: a.y - 2,
            vx: (Math.random() - 0.5) * 45, vy: -32 - Math.random() * 24,
            r: 2.8, color: '#fffdf9', isIce: false, age: 0, life: 0.42
          });
        }
        if (a.waitAnim >= 1.15 && dP < 165) {
          // 刨出秘宝后欢快窜入林中淡出，绝不原地瞬间凭空消失！
          let ex = a.x - player.x, ey = a.y - player.y;
          const eLen = Math.hypot(ex, ey) || 1;
          a.fleeDx = ex / eLen;
          a.fleeDy = ey / eLen;
          a.state = 'leaving';
          a.fleeTimer = 0.92;
          if (hooks && hooks.revealFog) hooks.revealFog(a.x, a.y, 210);
          spawnBurst(eco, a.x, a.y - 6, '#ffe596', 14, false);
          awardDirectItem(eco, a.x, a.y, a.reward, a.rewardHint, hooks);
        }
      }
    }
  }

  // =========================================================================
  // 4. 敲棍 / 情境交互钩子
  // =========================================================================
  function strikeSanctuary(eco, s, hooks) {
    s.hits++;
    s.shakeT = 1.0;
    spawnBurst(eco, s.x, s.y - 26, '#bceeff', 12, true);
    if (Audio && Audio.playIceCrack) Audio.playIceCrack(0.65 + s.hits * 0.15);
    if (s.hits >= s.maxHits) {
      setUnlocked(s.unlockKey, true);
      spawnBurst(eco, s.x, s.y - 22, '#ffe89c', 22, true);
      if (hooks && hooks.revealFog) hooks.revealFog(s.x, s.y, 260);
      if (s.reward) {
        awardDirectItem(eco, s.x, s.y - 10, s.reward, s.unlockToast, hooks);
      } else if (NS.Gameplay && s.unlockToast) {
        NS.Gameplay.showToast(s.unlockToast);
      }
      if (hooks && hooks.requestSave) hooks.requestSave();
    } else if (NS.Gameplay) {
      NS.Gameplay.showToast(`封洞坚冰开裂 (${s.hits}/${s.maxHits})，继续敲击！`);
    }
    return true;
  }

  function unlockShortcut(eco, sc, hooks) {
    setUnlocked(sc.unlockKey, true);
    spawnBurst(eco, sc.triggerX, sc.triggerY + 24, '#f2d0a4', 16, false);
    if (Audio && Audio.playLeverCreak) Audio.playLeverCreak();
    if (Audio && Audio.playSnowThump) Audio.playSnowThump(0.8);
    if (sc.reward) {
      awardDirectItem(eco, sc.triggerX, sc.triggerY + 12, sc.reward, sc.unlockToast, hooks);
    } else {
      if (Audio && Audio.playHarvestSuccess) Audio.playHarvestSuccess();
      if (NS.Gameplay && sc.unlockToast) NS.Gameplay.showToast(sc.unlockToast);
    }
    if (hooks && hooks.requestSave) hooks.requestSave();
    return true;
  }

  function handleStickTap(eco, player, hooks, env) {
    if (!eco) return false;
    const nightFactor = (env && typeof env.nightFactor === 'number') ? env.nightFactor : 0;
    if (nightFactor >= 0.35 && eco.nightTreasures) {
      for (let i = 0; i < eco.nightTreasures.length; i++) {
        const nt = eco.nightTreasures[i];
        if (nt.harvested || nt.bloom < 0.45) continue;
        if (Math.hypot(player.x - nt.x, player.y - nt.y) < 112) {
          return collectNightTreasure(eco, nt, hooks);
        }
      }
    }

    for (let i = 0; i < eco.wildlife.length; i++) {
      const a = eco.wildlife[i];
      if (a.kind === 'finch' && a.state === 'perched' && Math.hypot(player.x - a.x, player.y - a.y) < 230) {
        triggerFinchGuide(eco, a);
      }
    }

    for (let i = 0; i < eco.icicles.length; i++) {
      const ic = eco.icicles[i];
      if (ic.broken) continue;
      if (Math.hypot(player.x - ic.x, player.y - ic.y) < 118) {
        ic.hits++;
        ic.shakeT = 1.0;
        spawnBurst(eco, ic.x, ic.y - 24, '#b8e8ff', 9, true);
        if (Audio && Audio.playIceCrack) Audio.playIceCrack(0.55 + ic.hits * 0.25);
        if (ic.hits >= ic.maxHits) {
          ic.broken = true;
          spawnBurst(eco, ic.x, ic.y - 16, ic.coreHi, 16, true);
          awardDirectItem(eco, ic.x, ic.y - 8, ic.reward, `震落冰柱：获 ${ic.reward.name}`, hooks);
        } else if (NS.Gameplay) {
          NS.Gameplay.showToast('冰柱震出裂纹，再敲一棍！');
        }
        return true;
      }
    }

    for (let i = 0; i < eco.sanctuaries.length; i++) {
      const s = eco.sanctuaries[i];
      if (s.returnOnly || isUnlocked(s.unlockKey)) continue;
      if (Math.hypot(player.x - s.x, player.y - s.y) < 126) {
        return strikeSanctuary(eco, s, hooks);
      }
    }

    if (eco.campfires) {
      for (let i = 0; i < eco.campfires.length; i++) {
        const cf = eco.campfires[i];
        if (getCampfireTier(cf.id) === 0 && Math.hypot(player.x - cf.x, player.y - cf.y) < 106) {
          return igniteCampfire(eco, cf, hooks);
        }
      }
    }

    for (let i = 0; i < eco.shortcuts.length; i++) {
      const sc = eco.shortcuts[i];
      if (isUnlocked(sc.unlockKey)) continue;
      if (Math.hypot(player.x - sc.triggerX, player.y - sc.triggerY) < 112) {
        return unlockShortcut(eco, sc, hooks);
      }
    }

    return false;
  }

  function igniteStoneLantern(eco, sl, hooks, env) {
    if (!sl) return false;
    if (isStoneLanternLit(sl.id)) return false;
    const nightFactor = (env && typeof env.nightFactor === 'number') ? env.nightFactor : 0;
    if (nightFactor < 0.35) {
      if (NS.Gameplay) NS.Gameplay.showToast('须待雪夜提灯方能引燃天池石灯（可借观景台西畔篝火烤火入夜）');
      return true;
    }
    setStoneLanternLit(sl.id, true);
    const litN = getLitStoneLanternCount();
    spawnBurst(eco, sl.x, sl.y - 34, '#8cf8e4', 18, false);
    if (Audio && Audio.playLanternChime) Audio.playLanternChime(litN);
    if (hooks && hooks.revealFog) hooks.revealFog(sl.x, sl.y, 260);
    if (litN >= 3) {
      auroraPlayedChord = true;
      if (Audio && Audio.playAuroraChord) Audio.playAuroraChord();
      if (hooks && hooks.revealFog) hooks.revealFog(1910, 820, 420);
      if (NS.Gameplay) NS.Gameplay.showToast('三座石灯齐明！长白极光映亮天池，湖心秘礁冰径已开！');
    } else if (NS.Gameplay) {
      NS.Gameplay.showToast(`点亮「${sl.name}」(${litN}/3) · 三灯齐明将唤极光冰径`);
    }
    if (hooks && hooks.requestSave) hooks.requestSave();
    return true;
  }

  function collectSnowLotus(eco, lotus, hooks) {
    if (!lotus || lotus.harvested) return false;
    lotus.harvested = true;
    spawnBurst(eco, lotus.x, lotus.y - 12, '#a8fff2', 26, true);
    if (Audio && Audio.playAuroraChord) Audio.playAuroraChord();
    awardDirectItem(eco, lotus.x, lotus.y, lotus.reward, '摘得天池终极孤品：天池冰魄雪莲！', hooks);
    return true;
  }

  function commandDogFetch(eco, spot, hooks) {
    if (!spot || spot.harvested || spot.fetching) return false;
    const activePet = (NS.PetSlot && NS.PetSlot.getActivePet) ? NS.PetSlot.getActivePet() : null;
    if (!activePet || typeof activePet.startFetch !== 'function') {
      if (NS.Gameplay) {
        NS.Gameplay.showToast(spot.kind === 'thinIce'
          ? '前方冰面极薄承不住人重，去木屋收养轻巧的「大黄」即可涉险叼回！'
          : '裂谷暗流险峻难以下脚，收养「大黄」即可轻身跃岩叼回！');
      }
      return true;
    }
    if (activePet.isFetching && activePet.isFetching()) {
      if (NS.Gameplay) NS.Gameplay.showToast('大黄正在涉险叼宝，稍候片刻！');
      return true;
    }
    spot.fetching = true;
    if (NS.Gameplay) NS.Gameplay.showToast('「大黄」纵身跃上险境，前去叼回秘宝！');
    activePet.startFetch(spot, () => {
      spot.fetching = false;
      spot.harvested = true;
      if (hooks && hooks.revealFog) hooks.revealFog(spot.x, spot.y, 210);
      const pPos = (hooks && hooks.getPlayerPos) ? hooks.getPlayerPos() : { x: spot.x, y: spot.y };
      spawnBurst(eco, pPos.x, pPos.y - 14, '#ffe896', 18, false);
      awardDirectItem(eco, pPos.x, pPos.y, spot.reward, `大黄涉险叼回：${spot.reward.name}！`, hooks);
    });
    return true;
  }

  function igniteCampfire(eco, cf, hooks) {
    if (!cf) return false;
    const prevTier = getCampfireTier(cf.id);
    if (prevTier > 0) return false;
    let usedWood = null;
    if (NS.Gameplay && NS.Gameplay.consumeBagItemById) {
      usedWood = NS.Gameplay.consumeBagItemById('birch_wood');
    }
    const tier = usedWood ? 2 : 1;
    setCampfireTier(cf.id, tier);
    spawnBurst(eco, cf.x, cf.y - 14, tier >= 2 ? '#ffe58a' : '#ffb454', tier >= 2 ? 18 : 12, false);
    if (Audio && Audio.playCampfireIgnite) Audio.playCampfireIgnite(tier >= 2);
    if (hooks && hooks.revealFog) hooks.revealFog(cf.x, cf.y, 260);
    if (NS.Gameplay) {
      NS.Gameplay.showToast(usedWood
        ? '添入白桦干柴 · 燃起旺炭篝火！（再按 E 可烤火切昼夜）'
        : '拾松枝引燃野外篝火！（再按 E 可烤火切昼夜）');
    }
    if (hooks && hooks.requestSave) hooks.requestSave();
    return true;
  }

  function collectNightTreasure(eco, nt, hooks) {
    if (!nt || nt.harvested) return false;
    nt.harvested = true;
    spawnBurst(eco, nt.x, nt.y - 8, nt.hiCol, 18, true);
    if (Audio && Audio.playNightChime) Audio.playNightChime();
    awardDirectItem(eco, nt.x, nt.y, nt.reward, `雪夜拾珍：获 ${nt.reward.name}`, hooks);
    return true;
  }

  function findContextInteraction(eco, player, env) {
    if (!eco) return null;
    const nightFactor = (env && typeof env.nightFactor === 'number') ? env.nightFactor : 0;

    // 0) 雪夜荧光秘宝（入夜且被提灯照亮绽放后直接采收！）
    if (nightFactor >= 0.35 && eco.nightTreasures) {
      for (let i = 0; i < eco.nightTreasures.length; i++) {
        const nt = eco.nightTreasures[i];
        if (nt.harvested || nt.bloom < 0.48) continue;
        if (Math.hypot(player.x - nt.x, player.y - nt.y) < 102) {
          return { kind: 'ecoNightTreasure', ecoObj: nt, x: nt.x, y: nt.y - 44, groundX: nt.x, groundY: nt.y };
        }
      }
    }

    // 0.2) ④ 幕天池极光秘礁「天池冰魄雪莲」
    if (eco.auroraLotus && !eco.auroraLotus.harvested && isAuroraBridgeOpen()) {
      const lt = eco.auroraLotus;
      if (Math.hypot(player.x - lt.x, player.y - lt.y) < 92) {
        return { kind: 'ecoSnowLotus', ecoObj: lt, x: lt.x, y: lt.y - 46, groundX: lt.x, groundY: lt.y };
      }
    }

    // 0.3) ④ 幕天池三座火山石灯笼（雪夜提灯引燃；防风马灯照射范围更宽！）
    if (eco.stoneLanterns && eco.stoneLanterns.length > 0) {
      const lanR = (env && env.hasWindLantern) ? 128 : 98;
      for (let i = 0; i < eco.stoneLanterns.length; i++) {
        const sl = eco.stoneLanterns[i];
        if (isStoneLanternLit(sl.id)) continue;
        if (Math.hypot(player.x - sl.x, player.y - sl.y) < lanR) {
          return { kind: 'ecoStoneLantern', ecoObj: sl, x: sl.x, y: sl.y - 62, groundX: sl.x, groundY: sl.y };
        }
      }
    }

    // 0.4) ②③ 幕危冰/险岩「大黄涉险叼宝」（玩家站在安全冰缘即可呼唤大黄出击！）
    if (eco.dogFetchSpots && eco.dogFetchSpots.length > 0) {
      for (let i = 0; i < eco.dogFetchSpots.length; i++) {
        const df = eco.dogFetchSpots[i];
        if (df.harvested || df.fetching) continue;
        if (Math.hypot(player.x - df.x, player.y - df.y) < df.triggerDist) {
          return { kind: 'ecoDogFetch', ecoObj: df, x: df.x, y: df.y - 36, groundX: df.x, groundY: df.y };
        }
      }
    }

    // 0.5) 野外篝火石灶（未燃 -> 生火；已燃 -> 烤火推演昼夜！）
    if (eco.campfires) {
      for (let i = 0; i < eco.campfires.length; i++) {
        const cf = eco.campfires[i];
        if (Math.hypot(player.x - cf.x, player.y - cf.y) < 104) {
          const lit = getCampfireTier(cf.id) > 0;
          return {
            kind: lit ? 'ecoCampfireRest' : 'ecoCampfireIgnite',
            ecoObj: cf,
            x: cf.x, y: cf.y - 52,
            groundX: cf.x, groundY: cf.y
          };
        }
      }
    }

    for (let i = 0; i < eco.sanctuaries.length; i++) {
      const s = eco.sanctuaries[i];
      const unlocked = isUnlocked(s.unlockKey);
      if (s.returnOnly && !unlocked) continue;
      if (Math.hypot(player.x - s.x, player.y - s.y) < 112) {
        if (!unlocked) {
          return { kind: 'ecoSanctuaryBreak', ecoObj: s, x: s.x, y: s.y - 68, groundX: s.x, groundY: s.y };
        } else if (s.portalTarget) {
          return { kind: 'ecoSanctuaryPortal', ecoObj: s, x: s.x, y: s.y - 68, groundX: s.x, groundY: s.y };
        }
      }
    }

    for (let i = 0; i < eco.shortcuts.length; i++) {
      const sc = eco.shortcuts[i];
      if (isUnlocked(sc.unlockKey)) continue;
      if (Math.hypot(player.x - sc.triggerX, player.y - sc.triggerY) < 98) {
        return { kind: 'ecoShortcut', ecoObj: sc, x: sc.triggerX, y: sc.triggerY - 46, groundX: sc.triggerX, groundY: sc.triggerY };
      }
    }

    for (let i = 0; i < eco.icicles.length; i++) {
      const ic = eco.icicles[i];
      if (ic.broken) continue;
      if (Math.hypot(player.x - ic.x, player.y - ic.y) < 102) {
        return { kind: 'ecoIcicle', ecoObj: ic, x: ic.x, y: ic.y - 54, groundX: ic.x, groundY: ic.y };
      }
    }
    return null;
  }

  function triggerContextInteraction(eco, cp, player, hooks, env) {
    if (!eco || !cp) return false;
    if (cp.kind === 'ecoSnowLotus') {
      return collectSnowLotus(eco, cp.ecoObj, hooks);
    }
    if (cp.kind === 'ecoStoneLantern') {
      return igniteStoneLantern(eco, cp.ecoObj, hooks, env);
    }
    if (cp.kind === 'ecoDogFetch') {
      return commandDogFetch(eco, cp.ecoObj, hooks);
    }
    if (cp.kind === 'ecoNightTreasure') {
      return collectNightTreasure(eco, cp.ecoObj, hooks);
    }
    if (cp.kind === 'ecoCampfireIgnite') {
      return igniteCampfire(eco, cp.ecoObj, hooks);
    }
    if (cp.kind === 'ecoCampfireRest') {
      if (hooks && hooks.startCampfireTimeAdvance) {
        return hooks.startCampfireTimeAdvance(cp.ecoObj, getCampfireTier(cp.ecoObj.id));
      }
      return false;
    }
    if (cp.kind === 'ecoSanctuaryBreak') {
      return strikeSanctuary(eco, cp.ecoObj, hooks);
    }
    if (cp.kind === 'ecoSanctuaryPortal') {
      const pt = cp.ecoObj && cp.ecoObj.portalTarget;
      if (pt && hooks && hooks.switchScene) {
        hooks.switchScene(pt.targetScene, pt.spawnPos, false, pt.crossingText);
        return true;
      }
    }
    if (cp.kind === 'ecoShortcut') {
      return unlockShortcut(eco, cp.ecoObj, hooks);
    }
    if (cp.kind === 'ecoIcicle') {
      return handleStickTap(eco, player, hooks);
    }
    return false;
  }

  // =========================================================================
  // 5. 纯 Canvas 2D 手绘赛璐璐渲染
  // =========================================================================
  function getNightGlowPoints(eco, nightFactor) {
    const out = [];
    if (!eco || nightFactor < 0.32 || !eco.nightTreasures) return out;
    for (let i = 0; i < eco.nightTreasures.length; i++) {
      const nt = eco.nightTreasures[i];
      if (nt.harvested || nt.bloom < 0.08) continue;
      out.push({ x: nt.x, y: nt.y - 4, r: 46 + nt.bloom * 62, alpha: 0.45 + nt.bloom * 0.50 });
    }
    return out;
  }

  function findNearestTarget(eco, px, py, maxR, nightFactor) {
    if (!eco) return null;
    let best = null, bestD = maxR;
    // 入夜优先指引雪夜荧光秘宝
    if (nightFactor >= 0.35 && eco.nightTreasures) {
      for (let i = 0; i < eco.nightTreasures.length; i++) {
        const nt = eco.nightTreasures[i];
        if (nt.harvested) continue;
        const d = Math.hypot(px - nt.x, py - nt.y);
        if (d < bestD) { bestD = d; best = { x: nt.x, y: nt.y, kind: 'night', discovered: nt.bloom > 0.5 }; }
      }
    }
    for (let i = 0; i < eco.sanctuaries.length; i++) {
      const s = eco.sanctuaries[i];
      if (s.returnOnly || isUnlocked(s.unlockKey)) continue;
      const d = Math.hypot(px - s.x, py - s.y);
      if (d < bestD) { bestD = d; best = { x: s.x, y: s.y, kind: 'sanctuary', discovered: false }; }
    }
    for (let i = 0; i < eco.iceCaches.length; i++) {
      const ic = eco.iceCaches[i];
      if (ic.melted) continue;
      const d = Math.hypot(px - ic.x, py - ic.y);
      if (d < bestD) { bestD = d; best = { x: ic.x, y: ic.y, kind: 'cache', discovered: false }; }
    }
    for (let i = 0; i < eco.icicles.length; i++) {
      const ic = eco.icicles[i];
      if (ic.broken) continue;
      const d = Math.hypot(px - ic.x, py - ic.y);
      if (d < bestD) { bestD = d; best = { x: ic.x, y: ic.y, kind: 'icicle', discovered: false }; }
    }
    return best;
  }

  function drawGroundFeatures(ctx, eco, t, visLeft, visTop, visRight, visBottom, nightFactor) {
    if (!eco) return;
    const nf = typeof nightFactor === 'number' ? nightFactor : 0;

    // 4.8 ④ 幕天池「极光冰径 + 湖心秘礁」（雪夜三石灯齐明后从观景台向天池湖心逐段凝结！）
    if (eco.sceneId === 'summit' && auroraBlend > 0.02) {
      const ab = auroraBlend;
      const bx = 1910, ySouth = 1142, yNorth = 842;
      const curNorth = ySouth - (ySouth - yNorth) * Math.min(1, ab * 1.15);
      ctx.save();
      ctx.globalAlpha = Math.min(1, ab * 1.15);

      // 冰径外围翡翠-冰蓝水波光晕
      const bgG = ctx.createLinearGradient(bx - 52, ySouth, bx + 52, yNorth);
      bgG.addColorStop(0.0, 'rgba(92, 244, 212, 0.24)');
      bgG.addColorStop(0.5, 'rgba(116, 224, 255, 0.34)');
      bgG.addColorStop(1.0, 'rgba(164, 152, 255, 0.26)');
      ctx.fillStyle = bgG;
      ctx.beginPath();
      ctx.roundRect(bx - 48, curNorth - 12, 96, (ySouth - curNorth) + 20, 26);
      ctx.fill();

      // 天然错落的 8 块手绘浮冰晶盘依次凝成有机极光冰径（告别机械叠砖块！）
      const floeSpecs = [
        { u: 0.04, ox: -2, rx: 38, ry: 17, rot: -0.05 },
        { u: 0.17, ox:  6, rx: 34, ry: 16, rot:  0.08 },
        { u: 0.31, ox: -5, rx: 36, ry: 18, rot: -0.07 },
        { u: 0.45, ox:  4, rx: 33, ry: 16, rot:  0.06 },
        { u: 0.59, ox: -4, rx: 37, ry: 17, rot: -0.08 },
        { u: 0.72, ox:  5, rx: 34, ry: 16, rot:  0.05 },
        { u: 0.85, ox: -3, rx: 36, ry: 18, rot: -0.04 },
        { u: 0.96, ox:  2, rx: 40, ry: 18, rot:  0.03 }
      ];
      floeSpecs.forEach((fl, fi) => {
        const sy = ySouth - 14 - fl.u * (ySouth - yNorth - 12);
        if (sy < curNorth - 10) return;
        const slAlpha = Math.max(0, Math.min(1, (ab * 1.28 - fl.u * 0.62) * 2.2));
        if (slAlpha <= 0.02) return;
        const shim = 0.5 + 0.5 * Math.sin(t * 2.6 - fl.u * 5.4);
        const fx = bx + fl.ox;
        ctx.save();
        ctx.globalAlpha = slAlpha;
        ctx.translate(fx, sy);
        ctx.rotate(fl.rot);
        // 冰盘水下厚底影
        ctx.fillStyle = 'rgba(46, 134, 186, 0.72)';
        ctx.beginPath(); ctx.ellipse(0, 4.5, fl.rx + 2, fl.ry, 0, 0, Math.PI * 2); ctx.fill();
        // 冰盘晶蓝主体（不规则手绘微折多边形）
        ctx.fillStyle = 'rgba(148, 232, 255, 0.82)';
        ctx.strokeStyle = 'rgba(232, 255, 252, 0.85)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2;
          const bump = 0.90 + 0.16 * Math.sin(a * 3 + fi * 1.7);
          const px = Math.cos(a) * fl.rx * bump;
          const py = Math.sin(a) * fl.ry * bump;
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath(); ctx.fill(); ctx.stroke();
        // 冰盘内极光翡翠流光高光 + 细霜纹
        ctx.fillStyle = `rgba(186, 255, 240, ${(0.30 + shim * 0.32).toFixed(3)})`;
        ctx.beginPath(); ctx.ellipse(-5, -2, fl.rx * 0.48, fl.ry * 0.36, -0.08, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      });

      // 湖心「天池极光火山秘礁」（多棱有机玄武岩暗礁 + 波浪雪坪 + 环礁冰晶簇！）
      if (ab > 0.28) {
        const isA = Math.min(1, (ab - 0.28) / 0.45);
        const ix = 1910, iy = 812;
        ctx.save();
        ctx.globalAlpha = isA;
        // 礁石周遭柔光环
        const ig = ctx.createRadialGradient(ix, iy, 14, ix, iy, 120);
        ig.addColorStop(0.0, 'rgba(128, 252, 228, 0.52)');
        ig.addColorStop(0.55, 'rgba(116, 214, 255, 0.22)');
        ig.addColorStop(1.0, 'rgba(116, 214, 255, 0)');
        ctx.fillStyle = ig;
        ctx.beginPath(); ctx.ellipse(ix, iy, 120, 68, 0, 0, Math.PI * 2); ctx.fill();

        const traceOrganicReef = (rx, ry, oy, phase) => {
          ctx.beginPath();
          for (let k = 0; k <= 24; k++) {
            const a = (k / 24) * Math.PI * 2;
            const rM = 0.90 + 0.12 * Math.sin(a * 3 + phase) + 0.06 * Math.cos(a * 5 - phase);
            const px = ix + Math.cos(a) * rx * rM;
            const py = iy + oy + Math.sin(a) * ry * rM;
            if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.closePath();
        };

        // 湖水白浪轻拍礁脚
        ctx.strokeStyle = 'rgba(210, 250, 255, 0.52)'; ctx.lineWidth = 2.0;
        traceOrganicReef(90, 50, 6, 0.4); ctx.stroke();
        // 玄武岩不规则暗礁底座 + 冰青雪坪
        traceOrganicReef(84, 46, 5, 0.4);
        ctx.fillStyle = '#36455d'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.fill(); ctx.stroke();
        traceOrganicReef(75, 39, -1, 0.5);
        ctx.fillStyle = '#d8f4ff'; ctx.strokeStyle = '#6db8df'; ctx.lineWidth = 1.8; ctx.fill(); ctx.stroke();
        traceOrganicReef(56, 28, -4, 0.7);
        ctx.fillStyle = '#f8fdff'; ctx.fill();

        // 秘礁东西两侧不对称冰晶护簇
        [[-58, -10, 18], [-46, -15, 12], [58, -8, 17], [47, -14, 11], [-42, 18, 13], [46, 16, 14]].forEach(([ox, oy, h], ci) => {
          ctx.fillStyle = ci % 2 === 0 ? '#8ef2ff' : '#a6fce8';
          ctx.strokeStyle = '#36688a'; ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(ix + ox - 5.5, iy + oy + 2);
          ctx.lineTo(ix + ox, iy + oy - h);
          ctx.lineTo(ix + ox + 5.5, iy + oy + 2);
          ctx.closePath(); ctx.fill(); ctx.stroke();
        });
        ctx.restore();
      }
      ctx.restore();
    }

    // 4.9 ②③ 幕「大黄涉险叼宝」危冰浮片 / 裂谷激流危岩孤品
    if (eco.dogFetchSpots && eco.dogFetchSpots.length > 0) {
      for (let i = 0; i < eco.dogFetchSpots.length; i++) {
        const df = eco.dogFetchSpots[i];
        if (df.x + 80 < visLeft || df.x - 80 > visRight || df.y + 70 < visTop || df.y - 70 > visBottom) continue;
        const pulse = 0.5 + 0.5 * Math.sin(t * 3.6 + i * 2.0);
        ctx.save();
        ctx.translate(df.x, df.y);

        if (df.kind === 'thinIce') {
          // 危冰中心小浮冰块 + 深蓝危险冰裂圈（直观传达“人不可踩、轻巧大黄可叼！”）
          ctx.strokeStyle = 'rgba(226, 248, 255, 0.68)'; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.ellipse(0, 0, 32, 18, 0, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = '#c8edfc'; ctx.strokeStyle = '#4884ad'; ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.ellipse(0, 1, 20, 11, -0.08, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#f4fbff';
          ctx.beginPath(); ctx.ellipse(-2, -1, 14, 7, -0.08, 0, Math.PI * 2); ctx.fill();
        } else {
          // 熔岩裂谷激流中的暗黑玄武岩孤礁 + 环礁白沫
          ctx.strokeStyle = 'rgba(232, 250, 255, 0.72)'; ctx.lineWidth = 2.4;
          ctx.beginPath(); ctx.ellipse(0, 4, 28 + pulse * 3, 14 + pulse * 1.5, 0, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = '#3e4a5e'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(-22, 4); ctx.lineTo(-16, -12); ctx.lineTo(4, -16); ctx.lineTo(22, -6); ctx.lineTo(20, 6);
          ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#eef6ff';
          ctx.beginPath(); ctx.ellipse(-2, -11, 10, 4, -0.1, 0, Math.PI * 2); ctx.fill();
        }

        // 未被大黄叼起时：闪烁稀世孤品宝石 + 柔和星辉
        if (!df.harvested && !df.pickedUp) {
          const g = ctx.createRadialGradient(0, -8, 2, 0, -8, 24 + pulse * 6);
          g.addColorStop(0.0, df.gemHi);
          g.addColorStop(1.0, 'rgba(180, 248, 236, 0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(0, -8, 24 + pulse * 6, 0, Math.PI * 2); ctx.fill();

          const bob = Math.sin(t * 4.0 + i) * 2.0;
          ctx.fillStyle = df.gemColor; ctx.strokeStyle = INK; ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(0, -18 + bob); ctx.lineTo(8, -10 + bob); ctx.lineTo(5, -2 + bob); ctx.lineTo(-5, -2 + bob); ctx.lineTo(-8, -10 + bob);
          ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(-2, -11 + bob, 2.2, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
    }

    // 5.0 雪夜荧光秘宝渲染（仅入夜后显现；提灯靠近时璀璨绽放！）
    if (nf >= 0.30 && eco.nightTreasures) {
      for (let i = 0; i < eco.nightTreasures.length; i++) {
        const nt = eco.nightTreasures[i];
        if (nt.harvested) continue;
        if (nt.x + 80 < visLeft || nt.x - 80 > visRight || nt.y + 70 < visTop || nt.y - 70 > visBottom) continue;
        const visA = Math.min(1, (nf - 0.30) / 0.25);
        const pulse = 0.5 + 0.5 * Math.sin(t * 3.8 + i * 2.1);
        const bl = Math.max(0.15, nt.bloom);
        ctx.save();
        ctx.globalAlpha = visA;

        // 萤火光晕基底
        const rad = 26 + bl * 34 + pulse * 6;
        const g = ctx.createRadialGradient(nt.x, nt.y - 4, 2, nt.x, nt.y - 4, rad);
        g.addColorStop(0.00, `rgba(${nt.glowRgb}, ${(0.24 + bl * 0.52).toFixed(3)})`);
        g.addColorStop(0.55, `rgba(${nt.glowRgb}, ${(0.10 + bl * 0.22).toFixed(3)})`);
        g.addColorStop(1.00, `rgba(${nt.glowRgb}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(nt.x, nt.y - 2, rad, rad * 0.62, 0, 0, Math.PI * 2); ctx.fill();

        // 提灯照亮后清晰绽放的手绘荧光实体
        if (bl > 0.28) {
          const sc = 0.65 + bl * 0.45;
          ctx.save();
          ctx.translate(nt.x, nt.y);
          ctx.scale(sc, sc);
          if (nt.style === 'fishVortex') {
            // 冻湖冰下发光星辉冰鱼旋转漩涡！
            ctx.strokeStyle = `rgba(${nt.glowRgb}, ${(0.45 + pulse * 0.35).toFixed(3)})`;
            ctx.lineWidth = 2.2;
            ctx.beginPath(); ctx.ellipse(0, 0, 24 + pulse * 4, 13 + pulse * 2, 0, 0, Math.PI * 2); ctx.stroke();
            for (let f = 0; f < 3; f++) {
              const ang = t * 2.1 + (f * Math.PI * 2) / 3;
              const fx = Math.cos(ang) * 14, fy = Math.sin(ang) * 7.5;
              ctx.save();
              ctx.translate(fx, fy);
              ctx.rotate(ang + Math.PI * 0.5);
              ctx.fillStyle = nt.coreCol;
              ctx.beginPath(); ctx.ellipse(0, 0, 8, 3.4, 0, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = nt.hiCol;
              ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(-12, -3.5); ctx.lineTo(-12, 3.5); ctx.closePath(); ctx.fill();
              ctx.restore();
            }
          } else if (nt.style === 'moss') {
            // 荧光冰晶苔小簇
            [[-10, 2, 7, 5], [0, -1, 10, 6.5], [10, 3, 7.5, 5], [-4, 5, 8, 4.5]].forEach(([ox, oy, rx, ry], mi) => {
              ctx.fillStyle = mi === 1 ? nt.hiCol : nt.coreCol;
              ctx.strokeStyle = '#1f5e5a'; ctx.lineWidth = 1.6;
              ctx.beginPath(); ctx.ellipse(ox, oy, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            });
          } else if (nt.style === 'berry') {
            // 夜露朱砂参籽（绿茎 + 5 颗如红宝石般发光的朱砂籽）
            ctx.strokeStyle = '#387654'; ctx.lineWidth = 2.4;
            ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(0, -14); ctx.stroke();
            [[-6, -15], [6, -15], [0, -20], [-4, -10], [4, -10]].forEach(([bx, by]) => {
              ctx.fillStyle = nt.coreCol; ctx.strokeStyle = '#5c1e1a'; ctx.lineWidth = 1.4;
              ctx.beginPath(); ctx.arc(bx, by, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
              ctx.fillStyle = nt.hiCol;
              ctx.beginPath(); ctx.arc(bx - 1.2, by - 1.2, 1.4, 0, Math.PI * 2); ctx.fill();
            });
          } else {
            // 发光荧光晶簇（月华蓝萤玉髓 / 火山萤石 / 天池星泪寒晶）
            [[-10, 3, -14, -14, -3, -4], [10, 3, 13, -12, 3, -3], [-6, 4, 0, -24, 7, 4]].forEach(([x0, y0, tx, ty, x1, y1], ci) => {
              ctx.fillStyle = ci === 2 ? nt.hiCol : nt.coreCol;
              ctx.strokeStyle = '#264468'; ctx.lineWidth = 1.8; ctx.lineJoin = 'round';
              ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(tx, ty); ctx.lineTo(x1, y1); ctx.closePath();
              ctx.fill(); ctx.stroke();
            });
          }
          ctx.restore();
        }

        // 飘舞的 3 粒萤火微光星点
        for (let k = 0; k < 3; k++) {
          const ang = t * (1.8 + k * 0.4) + k * 2.1 + i;
          const fx = nt.x + Math.cos(ang) * (12 + k * 7);
          const fy = nt.y - 10 + Math.sin(ang * 1.3) * 8 - pulse * 4;
          ctx.fillStyle = nt.hiCol;
          ctx.beginPath(); ctx.arc(fx, fy, 1.8 + bl * 1.1, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
    }

    // 5.1 提灯融冰晶穴
    for (let i = 0; i < eco.iceCaches.length; i++) {
      const ic = eco.iceCaches[i];
      if (ic.x + 60 < visLeft || ic.x - 60 > visRight || ic.y + 50 < visTop || ic.y - 50 > visBottom) continue;
      ctx.save();
      if (ic.melted) {
        ctx.fillStyle = '#c8e8fa';
        ctx.beginPath(); ctx.ellipse(ic.x, ic.y + 1, 28, 15, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#5bb8dc';
        ctx.beginPath(); ctx.ellipse(ic.x, ic.y, 21, 11, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(240, 252, 255, 0.72)';
        ctx.beginPath(); ctx.ellipse(ic.x - 5, ic.y - 2, 8, 3.5, -0.1, 0, Math.PI * 2); ctx.fill();
      } else {
        const pulse = 0.5 + 0.5 * Math.sin(t * 3.4 + i * 1.7);
        const g = ctx.createRadialGradient(ic.x, ic.y, 3, ic.x, ic.y, 34);
        g.addColorStop(0.0, `rgba(${ic.glowRgb}, ${(0.34 + pulse * 0.22 + ic.melt * 0.35).toFixed(3)})`);
        g.addColorStop(1.0, `rgba(${ic.glowRgb}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(ic.x, ic.y, 34, 20, 0, 0, Math.PI * 2); ctx.fill();

        ctx.fillStyle = '#d4e8f8';
        ctx.beginPath(); ctx.ellipse(ic.x, ic.y + 2, 27, 15, 0, 0, Math.PI * 2); ctx.fill();

        ctx.fillStyle = ic.coreColor;
        ctx.beginPath(); ctx.ellipse(ic.x, ic.y, 9, 6, -0.18, 0, Math.PI * 2); ctx.fill();

        const iceScale = 1 - ic.melt * 0.42;
        ctx.globalAlpha = 0.82 - ic.melt * 0.42;
        ctx.fillStyle = '#92d8f8';
        ctx.strokeStyle = '#3b6a94';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.ellipse(ic.x, ic.y, 23 * iceScale, 13 * iceScale, 0, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(ic.x - 6 * iceScale, ic.y - 3 * iceScale, 7 * iceScale, 2.8 * iceScale, -0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1.0;

        if (ic.melt > 0.02) {
          ctx.strokeStyle = 'rgba(255, 214, 114, 0.92)';
          ctx.lineWidth = 3.4; ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.ellipse(ic.x, ic.y, 31, 18, 0, -Math.PI * 0.5, -Math.PI * 0.5 + ic.melt * Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 5.2 回环捷径
    for (let i = 0; i < eco.shortcuts.length; i++) {
      const sc = eco.shortcuts[i];
      if (sc.x + 80 < visLeft || sc.x - 80 > visRight || sc.botY + 60 < visTop || sc.topY - 60 > visBottom) continue;
      const unlocked = isUnlocked(sc.unlockKey);
      ctx.save();
      if (sc.kind === 'ladder') {
        if (unlocked) {
          const xL = sc.x - 24, xR = sc.x + 24;
          ctx.strokeStyle = 'rgba(32, 42, 58, 0.32)'; ctx.lineWidth = 5;
          ctx.beginPath(); ctx.moveTo(xL + 4, sc.topY + 4); ctx.lineTo(xL + 4, sc.botY + 4); ctx.moveTo(xR + 4, sc.topY + 4); ctx.lineTo(xR + 4, sc.botY + 4); ctx.stroke();
          ctx.strokeStyle = INK; ctx.lineWidth = 5.4; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(xL, sc.topY); ctx.lineTo(xL, sc.botY); ctx.moveTo(xR, sc.topY); ctx.lineTo(xR, sc.botY); ctx.stroke();
          ctx.strokeStyle = '#c84b3c'; ctx.lineWidth = 2.6;
          ctx.stroke();
          for (let r = 0; r < 7; r++) {
            const ry = sc.topY + 12 + (r / 6) * (sc.botY - sc.topY - 24);
            ctx.fillStyle = '#b4784a'; ctx.strokeStyle = INK; ctx.lineWidth = 2.0;
            ctx.beginPath(); ctx.roundRect(xL - 5, ry - 4, 58, 8, 4); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#d9a474';
            ctx.fillRect(xL - 1, ry - 2.4, 50, 2.2);
          }
        } else {
          ctx.fillStyle = '#9c633b'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
          ctx.beginPath(); ctx.roundRect(sc.triggerX - 24, sc.triggerY - 6, 48, 16, 7); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = '#d94538'; ctx.lineWidth = 3.0;
          ctx.beginPath(); ctx.moveTo(sc.triggerX - 10, sc.triggerY - 7); ctx.lineTo(sc.triggerX - 10, sc.triggerY + 11); ctx.moveTo(sc.triggerX + 10, sc.triggerY - 7); ctx.lineTo(sc.triggerX + 10, sc.triggerY + 11); ctx.stroke();
          const fl = Math.sin(t * 4.8) * 5;
          ctx.strokeStyle = '#e0483a'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(sc.triggerX + 10, sc.triggerY - 6); ctx.quadraticCurveTo(sc.triggerX + 20, sc.triggerY - 12 + fl * 0.4, sc.triggerX + 28, sc.triggerY - 4 + fl); ctx.stroke();
        }
      } else if (sc.kind === 'bridge') {
        if (unlocked) {
          const xL = sc.x - 36, xR = sc.x + 36;
          ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(xL + 6, sc.topY); ctx.lineTo(xL + 6, sc.botY); ctx.moveTo(xR - 6, sc.topY); ctx.lineTo(xR - 6, sc.botY); ctx.stroke();
          ctx.strokeStyle = '#8b5734'; ctx.lineWidth = 3.2; ctx.stroke();
          const planks = 10;
          for (let p = 0; p < planks; p++) {
            const py = sc.topY + 8 + (p / (planks - 1)) * (sc.botY - sc.topY - 16);
            ctx.fillStyle = p % 2 === 0 ? '#b67b4d' : '#a66d42';
            ctx.strokeStyle = INK; ctx.lineWidth = 2.0;
            ctx.beginPath(); ctx.roundRect(xL, py - 5, 72, 10, 4); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#e0b082'; ctx.fillRect(xL + 4, py - 3.2, 64, 2.2);
          }
        } else {
          ctx.fillStyle = '#8b5734'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
          ctx.beginPath(); ctx.roundRect(sc.triggerX - 28, sc.triggerY - 10, 56, 18, 8); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#c48a58'; ctx.fillRect(sc.triggerX - 22, sc.triggerY - 6, 44, 4);
          const fl = Math.sin(t * 5.2) * 6;
          ctx.strokeStyle = '#e0483a'; ctx.lineWidth = 3.0; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(sc.triggerX, sc.triggerY - 10); ctx.quadraticCurveTo(sc.triggerX - 12, sc.triggerY - 18 + fl * 0.4, sc.triggerX - 22, sc.triggerY - 12 + fl); ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 5.3 嵌在崖壁里的隐藏秘境入口（独立火山石窟 standaloneGrotto 交由 world.js Y 轴排序渲染！）
    for (let i = 0; i < eco.sanctuaries.length; i++) {
      const s = eco.sanctuaries[i];
      if (s.standaloneGrotto) continue;
      const unlocked = isUnlocked(s.unlockKey);
      if (s.returnOnly && !unlocked) continue;
      if (s.x + 90 < visLeft || s.x - 90 > visRight || s.y + 80 < visTop || s.y - 110 > visBottom) continue;
      drawSanctuary(ctx, s, t);
    }

    // 5.4 崖壁悬垂「嵌玉冰柱」
    for (let i = 0; i < eco.icicles.length; i++) {
      const ic = eco.icicles[i];
      if (ic.broken) continue;
      if (ic.x + 50 < visLeft || ic.x - 50 > visRight || ic.y + 40 < visTop || ic.y - 90 > visBottom) continue;
      const shk = ic.shakeT > 0 ? Math.sin(t * 54) * ic.shakeT * 4.5 : 0;
      ctx.save();
      ctx.translate(ic.x + shk, ic.y);

      ctx.fillStyle = 'rgba(64, 96, 134, 0.28)';
      ctx.beginPath(); ctx.ellipse(0, 2, 22, 7, 0, 0, Math.PI * 2); ctx.fill();

      [[-14, -56, 10, 44], [14, -52, 9, 40], [0, -66, 15, 58]].forEach(([ox, topY, hw, h], k) => {
        ctx.fillStyle = k === 2 ? '#8edcfb' : '#6ec6ee';
        ctx.strokeStyle = '#36668c'; ctx.lineWidth = 2.0; ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(ox - hw, topY);
        ctx.lineTo(ox + hw, topY);
        ctx.lineTo(ox + hw * 0.45, topY + h * 0.72);
        ctx.lineTo(ox, topY + h);
        ctx.lineTo(ox - hw * 0.45, topY + h * 0.72);
        ctx.closePath();
        ctx.fill(); ctx.stroke();

        if (k === 2) {
          ctx.fillStyle = ic.coreColor;
          ctx.beginPath();
          ctx.moveTo(-6, topY + 26); ctx.lineTo(-2, topY + 17); ctx.lineTo(6, topY + 21); ctx.lineTo(5, topY + 32); ctx.lineTo(-3, topY + 34);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = ic.coreHi;
          ctx.beginPath(); ctx.arc(-1, topY + 23, 2.8, 0, Math.PI * 2); ctx.fill();
        }
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)'; ctx.lineWidth = 2.0;
        ctx.beginPath(); ctx.moveTo(ox - hw * 0.32, topY + 5); ctx.lineTo(ox - hw * 0.14, topY + h * 0.65); ctx.stroke();
      });

      if (ic.hits > 0) {
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(-10, -48); ctx.lineTo(3, -34); ctx.lineTo(-6, -22); ctx.stroke();
      }
      ctx.restore();
    }
  }

  function isNearLitCampfire(eco, px, py, radius = 175) {
    if (!eco || !eco.campfires) return null;
    for (let i = 0; i < eco.campfires.length; i++) {
      const cf = eco.campfires[i];
      const tier = getCampfireTier(cf.id);
      if (tier <= 0) continue;
      if (Math.hypot(px - cf.x, py - cf.y) < radius + (tier >= 2 ? 32 : 0)) {
        return { campfire: cf, tier };
      }
    }
    return null;
  }

  function getCampfireGlowPoints(eco) {
    const out = [];
    if (!eco || !eco.campfires) return out;
    for (let i = 0; i < eco.campfires.length; i++) {
      const cf = eco.campfires[i];
      const tier = getCampfireTier(cf.id);
      if (tier <= 0) continue;
      out.push({ x: cf.x, y: cf.y - 10, r: tier >= 2 ? 235 : 175, alpha: tier >= 2 ? 0.94 : 0.84, tier });
    }
    return out;
  }

  function getStoneLanternGlowPoints(eco) {
    const out = [];
    if (!eco || !eco.stoneLanterns) return out;
    for (let i = 0; i < eco.stoneLanterns.length; i++) {
      const sl = eco.stoneLanterns[i];
      if (!isStoneLanternLit(sl.id)) continue;
      out.push({ x: sl.x, y: sl.y - 38, r: 195, alpha: 0.92 });
    }
    if (eco.auroraLotus && !eco.auroraLotus.harvested && auroraBlend > 0.35) {
      out.push({ x: eco.auroraLotus.x, y: eco.auroraLotus.y - 10, r: 165, alpha: 0.90 });
    }
    return out;
  }

  // ④ 幕纯手绘「长白火山玄武岩石灯笼」（覆雪石笠 + 镂空灯室 + 点燃后冰青暖金灵火！）
  function drawStoneLantern(ctx, sl, t) {
    if (!sl) return;
    const lit = isStoneLanternLit(sl.id);
    const pulse = 0.5 + 0.5 * Math.sin(t * 4.2 + sl.x * 0.02);
    ctx.save();
    ctx.translate(sl.x, sl.y);

    // 地面柔影
    ctx.fillStyle = 'rgba(46, 68, 102, 0.28)';
    ctx.beginPath(); ctx.ellipse(0, 3, 22, 8, 0, 0, Math.PI * 2); ctx.fill();

    // 六角玄武岩石座与石柱
    ctx.fillStyle = '#475266'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.roundRect(-16, -9, 32, 12, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#536076';
    ctx.beginPath(); ctx.roundRect(-7, -30, 14, 22, 3); ctx.fill(); ctx.stroke();

    // 镂空灯室
    ctx.fillStyle = '#434f64';
    ctx.beginPath(); ctx.roundRect(-13, -48, 26, 20, 4); ctx.fill(); ctx.stroke();
    if (lit) {
      const lg = ctx.createRadialGradient(0, -38, 2, 0, -38, 36 + pulse * 8);
      lg.addColorStop(0.0, 'rgba(148, 252, 232, 0.78)');
      lg.addColorStop(0.5, 'rgba(255, 222, 134, 0.32)');
      lg.addColorStop(1.0, 'rgba(130, 238, 255, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.arc(0, -38, 36 + pulse * 8, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = '#b4fff0';
      ctx.beginPath(); ctx.roundRect(-8, -44, 16, 13, 3); ctx.fill();
      ctx.fillStyle = '#fff9d4';
      ctx.beginPath(); ctx.ellipse(0, -37, 4.2, 5.4 + pulse * 0.8, 0, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#242e40';
      ctx.beginPath(); ctx.roundRect(-8, -44, 16, 13, 3); ctx.fill();
    }

    // 檐角飞翘的石灯顶笠 + 奶油雪顶
    ctx.fillStyle = '#4c586e'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-22, -47); ctx.quadraticCurveTo(0, -64, 22, -47); ctx.lineTo(18, -44); ctx.lineTo(-18, -44);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fafdff';
    ctx.beginPath();
    ctx.moveTo(-18, -49); ctx.quadraticCurveTo(0, -63, 18, -49); ctx.quadraticCurveTo(0, -52, -18, -49);
    ctx.closePath(); ctx.fill();
    // 顶宝珠
    ctx.fillStyle = lit ? '#8efae4' : '#647288'; ctx.strokeStyle = INK; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(0, -60, 4.0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    ctx.restore();
  }

  // ④ 幕湖心秘礁终极孤品「天池冰魄雪莲」实景绘制
  function drawSnowLotus(ctx, lt, t) {
    if (!lt || lt.harvested || auroraBlend < 0.35) return;
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.4);
    const visA = Math.min(1, (auroraBlend - 0.35) / 0.45);
    ctx.save();
    ctx.globalAlpha = visA;
    ctx.translate(lt.x, lt.y);

    // 极光星辉光环
    const lg = ctx.createRadialGradient(0, -10, 4, 0, -10, 46 + pulse * 10);
    lg.addColorStop(0.0, 'rgba(170, 255, 240, 0.86)');
    lg.addColorStop(0.45, 'rgba(116, 224, 255, 0.36)');
    lg.addColorStop(1.0, 'rgba(164, 148, 255, 0)');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.arc(0, -10, 46 + pulse * 10, 0, Math.PI * 2); ctx.fill();

    // 莲座翡翠冰叶
    [[-14, 0, -0.35], [14, 0, 0.35], [0, 4, 0]].forEach(([ox, oy, rot]) => {
      ctx.save(); ctx.translate(ox, oy); ctx.rotate(rot);
      ctx.fillStyle = '#3ea89c'; ctx.strokeStyle = '#1e5258'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.ellipse(0, 0, 12, 5.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    });

    // 7 瓣晶莹琉璃冰魄莲花
    const lift = Math.sin(t * 2.6) * 2.2;
    ctx.translate(0, -4 + lift);
    [-0.78, 0.78, -0.46, 0.46, -0.20, 0.20, 0].forEach((rot, pi) => {
      ctx.save();
      ctx.rotate(rot);
      ctx.fillStyle = pi === 6 ? '#ffffff' : (pi >= 4 ? '#d2ffff' : (pi >= 2 ? '#9af6ff' : '#6ed6f8'));
      ctx.strokeStyle = '#2d6282'; ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.ellipse(0, -11, pi === 6 ? 5.6 : 5.0, pi === 6 ? 13.5 : 12.2, 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.restore();
    });
    // 暖金星辉莲芯
    ctx.fillStyle = '#ffe982'; ctx.strokeStyle = '#b47824'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(0, -10, 4.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // 纯 Canvas 2D 手绘赛璐璐「野外火山石灶篝火」（支持未燃覆霜 / 松枝暖火 / 白桦旺炭大火）
  function drawCampfire(ctx, cf, t) {
    if (!cf) return;
    const tier = getCampfireTier(cf.id);
    ctx.save();
    ctx.translate(cf.x, cf.y);

    if (tier > 0) {
      const meltR = tier >= 2 ? 48 : 38;
      const mg = ctx.createRadialGradient(0, 2, 6, 0, 2, meltR);
      mg.addColorStop(0.0, 'rgba(196, 134, 72, 0.34)');
      mg.addColorStop(0.58, 'rgba(168, 128, 92, 0.16)');
      mg.addColorStop(1.0, 'rgba(168, 128, 92, 0)');
      ctx.fillStyle = mg;
      ctx.beginPath(); ctx.ellipse(0, 2, meltR, meltR * 0.56, 0, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(78, 108, 146, 0.24)';
      ctx.beginPath(); ctx.ellipse(0, 3, 30, 14, 0, 0, Math.PI * 2); ctx.fill();
    }

    ctx.fillStyle = tier > 0 ? '#4e2f24' : '#586274';
    ctx.beginPath(); ctx.ellipse(0, 0, 22, 11, 0, 0, Math.PI * 2); ctx.fill();

    const backStones = [[-19, -4, 7.2, 5.0], [-8, -8, 7.8, 5.2], [7, -8, 7.6, 5.2], [19, -4, 7.0, 4.8]];
    backStones.forEach(([sx, sy, rx, ry], idx) => {
      ctx.fillStyle = idx % 2 === 0 ? '#5b677c' : '#4a5568';
      ctx.strokeStyle = INK; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (tier === 0) {
        ctx.fillStyle = '#f8fbff';
        ctx.beginPath(); ctx.ellipse(sx, sy - 2.2, rx * 0.62, ry * 0.44, 0, 0, Math.PI * 2); ctx.fill();
      }
    });

    [[-14, 3, 14, -7], [14, 3, -14, -7], [-11, -2, 12, 2]].forEach(([x0, y0, x1, y1], li) => {
      ctx.strokeStyle = INK; ctx.lineWidth = 7.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.strokeStyle = tier > 0 ? (li === 2 ? '#593320' : '#8c5332') : (li === 1 ? '#d8cfc0' : '#9c6640');
      ctx.lineWidth = 3.8; ctx.stroke();
    });

    if (tier > 0) {
      const fScale = tier >= 2 ? 1.24 : 0.92;
      const sway1 = Math.sin(t * 11.2 + cf.x) * 3.2;
      const sway2 = Math.cos(t * 14.5 + cf.y) * 2.4;
      const hPulse = 1 + Math.sin(t * 16.0) * 0.08;

      const fg = ctx.createRadialGradient(0, -10, 3, 0, -8, 42 * fScale);
      fg.addColorStop(0.0, 'rgba(255, 206, 98, 0.56)');
      fg.addColorStop(0.55, 'rgba(255, 132, 46, 0.22)');
      fg.addColorStop(1.0, 'rgba(255, 132, 46, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.arc(0, -10, 42 * fScale, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = '#ef6a2e'; ctx.strokeStyle = '#6c2614'; ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-14 * fScale, 0);
      ctx.quadraticCurveTo(-18 * fScale, -16 * fScale, sway1, -34 * fScale * hPulse);
      ctx.quadraticCurveTo(18 * fScale, -16 * fScale, 14 * fScale, 0);
      ctx.quadraticCurveTo(0, 5 * fScale, -14 * fScale, 0);
      ctx.closePath();
      ctx.fill(); ctx.stroke();

      ctx.fillStyle = '#ffbe3d';
      ctx.beginPath();
      ctx.moveTo(-9 * fScale, 0);
      ctx.quadraticCurveTo(-11 * fScale, -12 * fScale, sway2 * 0.8, -24 * fScale * hPulse);
      ctx.quadraticCurveTo(11 * fScale, -12 * fScale, 9 * fScale, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fff9d4';
      ctx.beginPath(); ctx.ellipse(sway2 * 0.3, -6 * fScale, 4.8 * fScale, 7.2 * fScale, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const p = 0.5 + 0.5 * Math.sin(t * 2.8);
      ctx.fillStyle = `rgba(255, 214, 138, ${(0.22 + p * 0.24).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(0, -10, 4 + p * 2, 0, Math.PI * 2); ctx.fill();
    }

    [[-15, 5, 7.2, 4.8], [0, 8, 8.2, 5.0], [15, 5, 7.2, 4.8]].forEach(([sx, sy, rx, ry], idx) => {
      ctx.fillStyle = idx === 1 ? '#647288' : '#525e72';
      ctx.strokeStyle = INK; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (tier === 0) {
        ctx.fillStyle = '#f8fbff';
        ctx.beginPath(); ctx.ellipse(sx, sy - 2.0, rx * 0.58, ry * 0.40, 0, 0, Math.PI * 2); ctx.fill();
      }
    });

    ctx.restore();
  }

  // 独立火山雪岩冰窟（standaloneGrotto）与 崖壁秘境洞口统一手绘渲染（自然扎根雪地，彻底告别平底贴图感！）
  function drawSanctuary(ctx, s, t) {
    if (!s) return;
    const unlocked = isUnlocked(s.unlockKey);
    if (s.returnOnly && !unlocked) return;
    const shk = s.shakeT > 0 ? Math.sin(t * 58) * s.shakeT * 5 : 0;
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.0);

    ctx.save();
    ctx.translate(s.x + shk, s.y);

    if (s.standaloneGrotto) {
      // --- 独立火山岩拱冰窟丘（③ 幕熔岩大峡谷暗道返口，与玄武岩/浮石画风 100% 统一！） ---
      // 1) 柔和落地冷蓝雪影 + 洞口外暖灰火山踏脚石阶
      ctx.fillStyle = 'rgba(54, 80, 114, 0.28)';
      ctx.beginPath(); ctx.ellipse(4, 5, 68, 20, 0, 0, Math.PI * 2); ctx.fill();

      // 2) 左右层叠交错的火山玄武岩丘体（三块多面体棱岩拱起天然山包）
      // 左侧护岩
      ctx.fillStyle = '#475368'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-64, 4); ctx.lineTo(-56, -34); ctx.lineTo(-28, -56); ctx.lineTo(-14, -22); ctx.lineTo(-22, 6);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#5e6d84';
      ctx.beginPath(); ctx.moveTo(-56, -34); ctx.lineTo(-28, -56); ctx.lineTo(-22, -32); ctx.lineTo(-48, -16); ctx.closePath(); ctx.fill();

      // 右侧护岩
      ctx.fillStyle = '#3b465a'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(64, 4); ctx.lineTo(54, -38); ctx.lineTo(26, -58); ctx.lineTo(14, -20); ctx.lineTo(22, 6);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#526078';
      ctx.beginPath(); ctx.moveTo(26, -58); ctx.lineTo(54, -38); ctx.lineTo(42, -16); ctx.lineTo(20, -34); ctx.closePath(); ctx.fill();

      // 中央主拱火山巨岩
      ctx.fillStyle = '#434f64'; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-46, 5); ctx.lineTo(-42, -48); ctx.lineTo(-14, -74); ctx.lineTo(18, -72); ctx.lineTo(44, -46); ctx.lineTo(46, 5);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // 主岩受光棱面
      ctx.fillStyle = '#5c6b82';
      ctx.beginPath(); ctx.moveTo(-42, -48); ctx.lineTo(-14, -74); ctx.lineTo(4, -56); ctx.lineTo(-28, -32); ctx.closePath(); ctx.fill();

      // 3) 深邃幽蓝自然内凹洞穴（无僵硬发光椭圆圈，改用深邃景深渐变 + 洞顶小冰凌 + 柔和冰蓝冷雾！）
      const innerG = ctx.createRadialGradient(0, -18, 4, 0, -22, 36);
      innerG.addColorStop(0.00, `rgba(148, 238, 255, ${(0.88 + pulse * 0.10).toFixed(3)})`);
      innerG.addColorStop(0.45, '#2b7ba8');
      innerG.addColorStop(0.82, '#183654');
      innerG.addColorStop(1.00, '#101d30');
      ctx.fillStyle = innerG;
      ctx.strokeStyle = '#1c2838'; ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-25, 4);
      ctx.quadraticCurveTo(-26, -38, -4, -46);
      ctx.quadraticCurveTo(22, -44, 25, 4);
      ctx.closePath();
      ctx.fill(); ctx.stroke();

      // 洞口内缘 4 根晶莹小冰凌
      ctx.fillStyle = '#cceeff';
      [[-14, -40, 3.2, 11], [-4, -44, 3.6, 14], [7, -42, 3.2, 12], [15, -36, 2.6, 9]].forEach(([ix, iy, iw, ih]) => {
        ctx.beginPath(); ctx.moveTo(ix - iw, iy); ctx.lineTo(ix + iw, iy); ctx.lineTo(ix, iy + ih); ctx.closePath(); ctx.fill();
      });

      // 洞内飘出的 2 缕柔和幽蓝冷气微光
      for (let m = 0; m < 2; m++) {
        const u = (t * 0.55 + m * 0.5) % 1;
        const mx = (m === 0 ? -7 : 8) + Math.sin(t * 2 + m * 2) * 4;
        const my = -4 - u * 24;
        const ma = Math.sin(u * Math.PI) * 0.42;
        ctx.fillStyle = `rgba(186, 246, 255, ${ma.toFixed(3)})`;
        ctx.beginPath(); ctx.ellipse(mx, my, 9 + u * 5, 4.5 + u * 2.5, 0, 0, Math.PI * 2); ctx.fill();
      }

      // 4) 岩丘顶部厚实奶油波浪雪帽（自然披覆三块岩石）
      ctx.fillStyle = '#d4e6f7';
      ctx.beginPath();
      ctx.moveTo(-54, -34); ctx.quadraticCurveTo(-30, -64, -14, -74);
      ctx.quadraticCurveTo(4, -77, 18, -72); ctx.quadraticCurveTo(38, -62, 54, -36);
      ctx.quadraticCurveTo(36, -42, 22, -52); ctx.quadraticCurveTo(0, -54, -22, -50);
      ctx.quadraticCurveTo(-38, -40, -54, -34);
      ctx.closePath(); ctx.fill();

      ctx.fillStyle = '#fcfaf4'; ctx.strokeStyle = '#58789a'; ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-52, -36); ctx.quadraticCurveTo(-30, -66, -14, -76);
      ctx.quadraticCurveTo(4, -79, 18, -74); ctx.quadraticCurveTo(38, -64, 52, -38);
      ctx.quadraticCurveTo(34, -47, 20, -56); ctx.quadraticCurveTo(0, -60, -20, -55);
      ctx.quadraticCurveTo(-36, -45, -52, -36);
      ctx.closePath(); ctx.fill(); ctx.stroke();

      // 5) 岩脚两侧无缝蓬松雪堆裙边（牢牢嵌进雪地，彻底消除直底切线！）
      ctx.fillStyle = '#eef5fc'; ctx.strokeStyle = '#6c8cad'; ctx.lineWidth = 1.6;
      [[-46, 4, 24, 9], [46, 4, 24, 9]].forEach(([sx, sy, srx, sry]) => {
        ctx.beginPath(); ctx.ellipse(sx, sy, srx, sry, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      });
      // 洞口前方两块平铺雪面小石板，自然引导玩家走入暗道
      ctx.fillStyle = '#627086'; ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(-4, 11, 14, 5, -0.05, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(12, 18, 10, 4, 0.08, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      ctx.restore();
      return;
    }

    // --- 崖壁嵌入式秘境洞口（① 老山客密室 / ② 水帘隐秘冰窟） ---
    ctx.fillStyle = '#2d374a'; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-42, 4);
    ctx.quadraticCurveTo(-40, -64, 0, -70);
    ctx.quadraticCurveTo(40, -64, 42, 4);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    if (unlocked) {
      const isPortal = !!s.portalTarget;
      const innerG = ctx.createRadialGradient(0, -22, 5, 0, -24, 40);
      innerG.addColorStop(0.0, isPortal ? `rgba(148, 240, 255, ${(0.88 + pulse * 0.10).toFixed(3)})` : '#ffd98a');
      innerG.addColorStop(0.52, isPortal ? '#2b7ba6' : '#6c4932');
      innerG.addColorStop(1.0, '#142032');
      ctx.fillStyle = innerG;
      ctx.beginPath();
      ctx.moveTo(-31, 4);
      ctx.quadraticCurveTo(-29, -50, 0, -56);
      ctx.quadraticCurveTo(29, -50, 31, 4);
      ctx.closePath();
      ctx.fill();

      // 洞顶小冰凌 + 柔和洞口冷雾（替代生硬发光圆环）
      ctx.fillStyle = '#d4f2ff';
      [[-15, -48, 3.2, 11], [-3, -53, 3.6, 14], [10, -50, 3.2, 12]].forEach(([ix, iy, iw, ih]) => {
        ctx.beginPath(); ctx.moveTo(ix - iw, iy); ctx.lineTo(ix + iw, iy); ctx.lineTo(ix, iy + ih); ctx.closePath(); ctx.fill();
      });
    } else {
      ctx.fillStyle = `rgba(255, 224, 138, ${(0.22 + pulse * 0.16).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(0, -28, 22, 0, Math.PI * 2); ctx.fill();

      [[-18, -56, 18, 58], [0, -62, 22, 64], [18, -54, 18, 56]].forEach(([ox, oy, w, h], bi) => {
        ctx.fillStyle = bi === 1 ? '#8cd8fa' : '#6cc2ee';
        ctx.strokeStyle = '#36648a'; ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.roundRect(ox - w * 0.5, oy, w, h, 7);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.fillRect(ox - w * 0.24, oy + 6, 3.5, h - 18);
      });
      if (s.hits > 0) {
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-14, -42); ctx.lineTo(2, -28); ctx.lineTo(-8, -14);
        if (s.hits >= 2) { ctx.moveTo(14, -44); ctx.lineTo(0, -26); ctx.lineTo(12, -10); }
        ctx.stroke();
      }
    }
    // 洞顶覆雪眉 + 两侧底脚柔雪衔接
    ctx.fillStyle = '#fcfaf4'; ctx.strokeStyle = '#5a7898'; ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, -66, 34, 8, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#eef5fc';
    ctx.beginPath();
    ctx.ellipse(-36, 4, 14, 6, 0, 0, Math.PI * 2);
    ctx.ellipse(36, 4, 14, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawAnimal(ctx, a, t) {
    if (!a || a.state === 'done' || a.state === 'spooked') return;
    const alpha = typeof a.alpha === 'number' ? a.alpha : 1;
    if (alpha < 0.02) return;
    const mb = typeof a.moveBlend === 'number' ? a.moveBlend : 0;
    const hopSin = Math.max(0, Math.sin(a.hopPhase || 0));

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(a.x, a.y);

    if (a.kind === 'hare') {
      const hopLift = hopSin * 11 * mb;
      const sx = 1 + hopSin * 0.12 * mb;
      const sy = 1 - hopSin * 0.07 * mb;
      const earTwitch = Math.sin(t * 5.2 + a.startX) * 0.10;
      ctx.fillStyle = 'rgba(54, 78, 108, 0.26)';
      ctx.beginPath(); ctx.ellipse(0, 2, 14 - hopLift * 0.22, 5.2, 0, 0, Math.PI * 2); ctx.fill();

      ctx.translate(0, -hopLift);
      ctx.scale(a.facing * sx, sy);

      // 灵动前后小脚爪
      ctx.fillStyle = '#efe9df'; ctx.strokeStyle = INK; ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.ellipse(-7 - hopSin * 4 * mb, -2 + hopSin * 1.5 * mb, 4.4, 2.4, -0.25 * hopSin * mb, 0, Math.PI * 2);
      ctx.ellipse(6 + hopSin * 4 * mb, -2 + hopSin * 1.5 * mb, 3.6, 2.2, 0.25 * hopSin * mb, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();

      ctx.fillStyle = '#fffdf9'; ctx.strokeStyle = INK; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.arc(-12, -9, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f8f5ef';
      ctx.beginPath(); ctx.ellipse(-1, -11, 12.5, 9.2, -0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fffdf9';
      ctx.beginPath(); ctx.arc(9, -18, 7.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      [-1, 1].forEach(ei => {
        ctx.save();
        ctx.translate(7 + ei * 2.5, -24);
        ctx.rotate((ei === -1 ? -0.22 : 0.08) - hopSin * 0.16 * mb + earTwitch * ei);
        ctx.fillStyle = '#fffdf9'; ctx.strokeStyle = INK; ctx.lineWidth = 1.9;
        ctx.beginPath(); ctx.ellipse(0, -7, 3.2, 8.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#f2b8b6';
        ctx.beginPath(); ctx.ellipse(0, -6.5, 1.5, 5.2, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      });
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.arc(12.2, -19, 1.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e88b86';
      ctx.beginPath(); ctx.arc(16.0, -17, 1.5, 0, Math.PI * 2); ctx.fill();
    } else if (a.kind === 'sable') {
      const hopLift = hopSin * 8.5 * mb;
      const sx = 1 + hopSin * 0.16 * mb;
      const sy = 1 - hopSin * 0.08 * mb;
      ctx.fillStyle = 'rgba(54, 78, 108, 0.26)';
      ctx.beginPath(); ctx.ellipse(0, 2, 16 - hopLift * 0.18, 5.2, 0, 0, Math.PI * 2); ctx.fill();

      ctx.translate(0, -hopLift);
      ctx.scale(a.facing * sx, sy);

      // 敏捷前后小褐爪（奔跑时前后舒展，待机时稳稳立在雪面上）
      ctx.fillStyle = '#563322'; ctx.strokeStyle = INK; ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.ellipse(-8 - hopSin * 4.5 * mb, -2 + hopSin * 1.6 * mb, 3.8, 2.3, -0.3 * hopSin * mb, 0, Math.PI * 2);
      ctx.ellipse(7 + hopSin * 4.5 * mb, -2 + hopSin * 1.6 * mb, 3.6, 2.2, 0.3 * hopSin * mb, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();

      const tailWag = Math.sin(t * 6.5 + a.startX) * (2.6 + mb * 2.2);
      ctx.fillStyle = '#6c422c'; ctx.strokeStyle = INK; ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(-15, -11 + tailWag * 0.35, 11.5, 5.0, -0.30 + hopSin * 0.18 * mb, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#855136';
      ctx.beginPath(); ctx.ellipse(0, -10, 14, 7.2, -hopSin * 0.08 * mb, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f6e4c4';
      ctx.beginPath(); ctx.ellipse(9, -9, 5, 3.8, 0.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#855136';
      ctx.beginPath(); ctx.ellipse(12, -16, 7.2, 5.8, 0.08, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(8, -20); ctx.lineTo(10, -26); ctx.lineTo(14, -21); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.arc(15, -17, 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(19, -15.5, 1.5, 0, Math.PI * 2); ctx.fill();
    } else if (a.kind === 'finch') {
      const flying = (a.state === 'flying' || a.state === 'circling' || a.state === 'landing' || a.state === 'flyAway');
      const hopY = (!flying && a.idleHopT > 0) ? Math.sin(a.idleHopT * Math.PI) * 7.5 : 0;
      const flap = Math.sin(a.wingPhase) * (flying ? 9.5 : (hopY > 0.5 ? 4.5 : 1.4));
      if (!flying) {
        ctx.fillStyle = 'rgba(54, 78, 108, 0.25)';
        ctx.beginPath(); ctx.ellipse(0, 2, Math.max(4, 8 - hopY * 0.28), 3.3, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.translate(0, -hopY);
      ctx.scale(a.facing, 1);
      ctx.fillStyle = '#485d78'; ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-7, -7); ctx.lineTo(-15, -11); ctx.lineTo(-13, -5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff9ee';
      ctx.beginPath(); ctx.ellipse(0, -8, 8.5, 6.8, -0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#5a7392';
      ctx.beginPath(); ctx.ellipse(-1, -10.5, 7.2, 4.2, -0.15, Math.PI, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4f6888';
      ctx.beginPath();
      ctx.moveTo(-2, -9);
      ctx.quadraticCurveTo(-5, -16 - flap, 4, -12 - flap * 0.7);
      ctx.lineTo(3, -7);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#eb9b38';
      ctx.beginPath(); ctx.moveTo(8, -10); ctx.lineTo(13, -8.5); ctx.lineTo(8, -7); ctx.closePath(); ctx.fill();
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.arc(5.2, -10, 1.3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawForegroundFX(ctx, eco, player) {
    if (!eco) return;
    for (let i = 0; i < eco.fxParticles.length; i++) {
      const p = eco.fxParticles[i];
      const u = p.age / p.life;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - u);
      ctx.fillStyle = p.color;
      if (p.isIce) {
        ctx.strokeStyle = '#3a688e'; ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - p.r); ctx.lineTo(p.x + p.r, p.y); ctx.lineTo(p.x, p.y + p.r); ctx.lineTo(p.x - p.r, p.y);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    for (let i = 0; i < eco.flyRewards.length; i++) {
      const fr = eco.flyRewards[i];
      const u = fr.age / fr.life;
      const ex = fr.x0 + (player.x - fr.x0) * u;
      const ey = fr.y0 + (player.y - 34 - fr.y0) * u - Math.sin(u * Math.PI) * 64;
      const colMap = { jade: '#6ce2ba', obsidian: '#84b8ff', antique: '#f2c14e', honey: '#f2a840', ginseng: '#f07864', pinecone: '#b67446' };
      ctx.save();
      ctx.globalAlpha = 1 - u * 0.3;
      ctx.fillStyle = colMap[fr.iconType] || '#ffe28a';
      ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(ex, ey, 9.5 * (1 - u * 0.25), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }

  NS.Ecology = {
    getUnlocks,
    isUnlocked,
    setUnlocked,
    exportState,
    importState,
    resetAll,
    createSceneEcology,
    update,
    handleStickTap,
    findContextInteraction,
    triggerContextInteraction,
    drawGroundFeatures,
    drawSanctuary,
    drawCampfire,
    drawStoneLantern,
    drawSnowLotus,
    drawAnimal,
    isStoneLanternLit,
    getLitStoneLanternCount,
    getAuroraBlend,
    isAuroraBridgeOpen,
    getStoneLanternGlowPoints,
    getCampfireTier,
    isNearLitCampfire,
    getCampfireGlowPoints,
    extinguishAllCampfires,
    drawForegroundFX,
    getNightGlowPoints,
    findNearestTarget
  };
})(window.Changbai2D);
