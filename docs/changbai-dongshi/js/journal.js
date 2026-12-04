window.Changbai2D = window.Changbai2D || {};

(function (NS) {
  'use strict';

  // =========================================================================
  // 1. 全工程统一纯手绘卡通 SVG 图标库（粗暖棕墨线，零 Emoji 乱码）
  // =========================================================================
  const SVG_ICONS = {
    stick: `<svg class="dock-svg" viewBox="0 0 36 36">
      <path d="M8 29 L26 8" stroke="#3b261d" stroke-width="5.2" stroke-linecap="round"/>
      <path d="M8 29 L26 8" stroke="#cf8a50" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M23 11 Q30 12 31 18" fill="none" stroke="#e54b3c" stroke-width="2.8" stroke-linecap="round"/>
      <circle cx="26.5" cy="7.5" r="2.8" fill="#ffe4a3" stroke="#3b261d" stroke-width="1.8"/>
    </svg>`,
    bonePin: `<svg class="dock-svg" viewBox="0 0 36 36">
      <path d="M9 28 L25 10" stroke="#3b261d" stroke-width="5.6" stroke-linecap="round"/>
      <path d="M9 28 L25 10" stroke="#f7eedd" stroke-width="3.0" stroke-linecap="round"/>
      <circle cx="25.5" cy="9.5" r="3.4" fill="#f7eedd" stroke="#3b261d" stroke-width="2.0"/>
      <path d="M18.5 16.5 Q25 18 27 25.5" fill="none" stroke="#e4483a" stroke-width="2.5" stroke-linecap="round"/>
    </svg>`,
    axe: `<svg class="dock-svg" viewBox="0 0 36 36">
      <path d="M10 29 L24 11" stroke="#3b261d" stroke-width="5.0" stroke-linecap="round"/>
      <path d="M10 29 L24 11" stroke="#b97542" stroke-width="2.5" stroke-linecap="round"/>
      <path d="M18 9 C24 7 29.5 10 29.5 16 C25.5 17 21 16 17 13 Z" fill="#cfdbe8" stroke="#3b261d" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M26.5 10.5 C28 12 28.2 14 27.6 15.2" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>
    </svg>`,
    ladder: `<svg class="dock-svg" viewBox="0 0 36 36">
      <path d="M12 6 L12 30 M24 6 L24 30" stroke="#3b261d" stroke-width="4.6" stroke-linecap="round"/>
      <path d="M12 6 L12 30 M24 6 L24 30" stroke="#c9854a" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M12 11 H24 M12 18 H24 M12 25 H24" stroke="#3b261d" stroke-width="3.8" stroke-linecap="round"/>
      <path d="M12 11 H24 M12 18 H24 M12 25 H24" stroke="#df9e60" stroke-width="1.8" stroke-linecap="round"/>
    </svg>`,
    tea: `<svg class="dock-svg" viewBox="0 0 36 36">
      <path d="M9.5 16 H25 L23.5 27 C23.2 29 21 30 17.3 30 C13.5 30 11.4 29 11 27 Z" fill="#d97538" stroke="#3b261d" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M24.5 18 C29 18 29.5 24 24 24.5" fill="none" stroke="#3b261d" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M14 12 Q13 8.5 15.5 7 M20 12 Q19 8.5 21.5 7" fill="none" stroke="#fff6e2" stroke-width="2.0" stroke-linecap="round"/>
    </svg>`,
    bag: `<svg class="dock-svg" viewBox="0 0 36 36">
      <path d="M10 14 H26 L24.5 28 C24.2 30 22 31 18 31 C14 31 11.8 30 11.5 28 Z" fill="#c78a4e" stroke="#3b261d" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M13 14 C13 8.5 23 8.5 23 14" fill="none" stroke="#3b261d" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M11 20 H25 M12 25 H24" stroke="#7d4f28" stroke-width="1.8"/>
    </svg>`,
    journal: `<svg class="dock-svg" viewBox="0 0 36 36">
      <rect x="7" y="6" width="22" height="24" rx="3" fill="#e8cfa0" stroke="#3b261d" stroke-width="2.4"/>
      <path d="M11.5 6 V30" stroke="#7c472c" stroke-width="2.4"/>
      <path d="M7 11 H11.5 M7 18 H11.5 M7 25 H11.5" stroke="#3b261d" stroke-width="1.8"/>
      <rect x="16" y="10.5" width="9" height="11" rx="1.5" fill="#fff7e6" stroke="#b84a36" stroke-width="1.6"/>
      <circle cx="20.5" cy="16" r="2.5" fill="#d94938"/>
    </svg>`,
    coin: `<svg class="dock-svg" viewBox="0 0 36 36">
      <circle cx="18" cy="18" r="11" fill="#f2b844" stroke="#3b261d" stroke-width="2.4"/>
      <circle cx="18" cy="18" r="8" fill="none" stroke="#ffe499" stroke-width="1.4"/>
      <rect x="14.5" y="14.5" width="7" height="7" rx="1" fill="#463226" stroke="#3b261d" stroke-width="1.4"/>
    </svg>`,
    ginseng: `<svg viewBox="0 0 32 32">
      <path d="M16 12 C13 15 13 21 15 26 M16 12 C19 15 19 20 18 25 M15 19 L11 24 M18 19 L22 24" fill="none" stroke="#d9b47a" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M16 12 C16 8 12 6 9 7 M16 12 C16 8 20 6 23 7" fill="none" stroke="#4f8c55" stroke-width="2.6" stroke-linecap="round"/>
      <circle cx="16" cy="7" r="2.6" fill="#e04638" stroke="#3b261d" stroke-width="1.4"/>
    </svg>`,
    chaga: `<svg viewBox="0 0 32 32">
      <path d="M7 22 C6 13 11 8 17 9 C24 10 26 15 25 22 Z" fill="#47342e" stroke="#2c1e1a" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M12 18 C14 14 19 14 21 18 C19 21 14 21 12 18 Z" fill="#cf7f38"/>
    </svg>`,
    pinecone: `<svg viewBox="0 0 32 32">
      <ellipse cx="16" cy="17" rx="8.5" ry="10.5" fill="#9c5936" stroke="#3b261d" stroke-width="2.2"/>
      <path d="M10 13 Q16 16 22 13 M9 18 Q16 21 23 18 M11 23 Q16 25 21 23" fill="none" stroke="#63341b" stroke-width="1.8" stroke-linecap="round"/>
      <ellipse cx="15" cy="9" rx="6" ry="3" fill="#fffdf8" stroke="#7d9dc2" stroke-width="1.4"/>
    </svg>`,
    jade: `<svg viewBox="0 0 32 32">
      <polygon points="16,4 26,12 22,27 10,27 6,12" fill="#5da88c" stroke="#2f4a3f" stroke-width="2.2" stroke-linejoin="round"/>
      <polygon points="16,7 22,13 16,17 10,13" fill="#9de0c5"/>
    </svg>`,
    obsidian: `<svg viewBox="0 0 32 32">
      <polygon points="15,4 25,11 23,26 9,27 6,14" fill="#3b4254" stroke="#1e222e" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M12 11 L18 9 L16 19" fill="none" stroke="#9ec4ea" stroke-width="2.0" stroke-linecap="round"/>
    </svg>`,
    wood: `<svg viewBox="0 0 32 32">
      <rect x="6" y="12" width="20" height="10" rx="4" fill="#a86d42" stroke="#3b261d" stroke-width="2.2"/>
      <ellipse cx="23" cy="17" rx="3" ry="4.5" fill="#e8c79b" stroke="#3b261d" stroke-width="1.8"/>
    </svg>`,
    dog: `<svg viewBox="0 0 32 32">
      <circle cx="16" cy="17" r="9" fill="#e5a657" stroke="#3b261d" stroke-width="2.2"/>
      <path d="M8 14 L5 8 L12 11 Z M24 14 L27 8 L20 11 Z" fill="#c9843b" stroke="#3b261d" stroke-width="2.0" stroke-linejoin="round"/>
      <circle cx="13" cy="16" r="1.5" fill="#2e211c"/><circle cx="19" cy="16" r="1.5" fill="#2e211c"/>
      <ellipse cx="16" cy="19.5" rx="2.4" ry="1.6" fill="#3b261d"/>
    </svg>`,
    crampons: `<svg viewBox="0 0 32 32">
      <path d="M7 20 C9 13 15 11 24 16 L25 22 H7 Z" fill="#704a36" stroke="#3b261d" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M9 22 L10 27 M15 22 L16 27 M21 22 L22 27" stroke="#dce6f2" stroke-width="2.4" stroke-linecap="round"/>
    </svg>`,
    pouch: `<svg viewBox="0 0 32 32">
      <path d="M10 12 H22 L25 25 C25 27 22 28 16 28 C10 28 7 27 7 25 Z" fill="#b86b43" stroke="#3b261d" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M11 12 L9 7 H23 L21 12" fill="#d98c5f" stroke="#3b261d" stroke-width="2.0" stroke-linejoin="round"/>
      <path d="M10 14 H22" stroke="#e4483a" stroke-width="2.4"/>
    </svg>`,
    fish: `<svg viewBox="0 0 32 32">
      <ellipse cx="17" cy="16" rx="10" ry="5.5" fill="#7fc2e0" stroke="#2c3e4d" stroke-width="2.2"/>
      <polygon points="8,16 3,11 4.5,16 3,21" fill="#5da0c2" stroke="#2c3e4d" stroke-width="2.0" stroke-linejoin="round"/>
      <circle cx="22.5" cy="15" r="1.4" fill="#2c3e4d"/>
    </svg>`,
    honey: `<svg viewBox="0 0 32 32">
      <path d="M9 12 H23 L25 24 C25 27 22 28 16 28 C10 28 7 27 7 24 Z" fill="#eda134" stroke="#3b261d" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M8 12 H24 V8 H8 Z" fill="#f7e8cc" stroke="#3b261d" stroke-width="2.0" stroke-linejoin="round"/>
      <path d="M10 12 Q13 18 16 14 Q19 19 22 12" fill="#ffd966"/>
    </svg>`,
    antler: `<svg viewBox="0 0 32 32">
      <path d="M7 24 Q14 18 25 14 M13 19 Q10 11 7 7 M19 16 Q21 9 25 6" fill="none" stroke="#3b261d" stroke-width="5.2" stroke-linecap="round"/>
      <path d="M7 24 Q14 18 25 14 M13 19 Q10 11 7 7 M19 16 Q21 9 25 6" fill="none" stroke="#efe2ca" stroke-width="2.6" stroke-linecap="round"/>
    </svg>`,
    antique: `<svg viewBox="0 0 32 32">
      <path d="M6 23 L21 11" stroke="#3b261d" stroke-width="4.8" stroke-linecap="round"/>
      <path d="M6 23 L21 11" stroke="#7d4f32" stroke-width="2.2" stroke-linecap="round"/>
      <ellipse cx="23" cy="10" rx="5.5" ry="4.2" fill="#e0a442" stroke="#3b261d" stroke-width="2.2"/>
    </svg>`,
    sulfur: `<svg viewBox="0 0 32 32">
      <polygon points="10,26 8,14 13,6 18,12 16,26" fill="#f3d249" stroke="#3b261d" stroke-width="2.0" stroke-linejoin="round"/>
      <polygon points="16,26 17,11 22,5 25,13 22,26" fill="#ffe878" stroke="#3b261d" stroke-width="2.0" stroke-linejoin="round"/>
      <polygon points="12,26 14,16 19,15 20,26" fill="#d9a82c" stroke="#3b261d" stroke-width="1.8" stroke-linejoin="round"/>
    </svg>`,
    starOn: `<svg viewBox="0 0 18 18" width="12" height="12"><polygon points="9,1.5 11.4,6.2 16.6,6.9 12.8,10.5 13.7,15.6 9,13.1 4.3,15.6 5.2,10.5 1.4,6.9 6.6,6.2" fill="#f2ae38" stroke="#5a351c" stroke-width="1.3" stroke-linejoin="round"/></svg>`,
    starOff: `<svg viewBox="0 0 18 18" width="12" height="12"><polygon points="9,1.5 11.4,6.2 16.6,6.9 12.8,10.5 13.7,15.6 9,13.1 4.3,15.6 5.2,10.5 1.4,6.9 6.6,6.2" fill="#e2d5be" stroke="#a6947c" stroke-width="1.2" stroke-linejoin="round"/></svg>`
  };

  NS.Icons = SVG_ICONS;

  // 极简拾冬方式小图示（一目了然表示采集手段，彻底告别大段文字！）
  const CUE_SVGS = {
    dig: `<svg viewBox="0 0 24 24" width="14" height="14"><path d="M5 19 L17 6" stroke="#5a3a26" stroke-width="3" stroke-linecap="round"/><path d="M13 11 Q18 13 19 18" fill="none" stroke="#d94234" stroke-width="2.2" stroke-linecap="round"/></svg>`,
    climb: `<svg viewBox="0 0 24 24" width="14" height="14"><path d="M8 4 V20 M16 4 V20 M8 8 H16 M8 13 H16 M8 18 H16" stroke="#784b2c" stroke-width="2.2" stroke-linecap="round"/></svg>`,
    tap: `<svg viewBox="0 0 24 24" width="14" height="14"><path d="M5 19 L17 6" stroke="#784b2c" stroke-width="2.8" stroke-linecap="round"/><path d="M15 15 A5 5 0 0 1 20 19" fill="none" stroke="#d98934" stroke-width="2" stroke-linecap="round"/></svg>`,
    chip: `<svg viewBox="0 0 24 24" width="14" height="14"><polygon points="12,3 20,9 17,20 7,20 4,9" fill="#9ed8f5" stroke="#3b5f80" stroke-width="1.8"/><path d="M9 9 L12 12 L16 8" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/></svg>`,
    wind: `<svg viewBox="0 0 24 24" width="14" height="14"><path d="M3 9 H16 A2.5 2.5 0 1 0 14 5 M3 14 H19 A2.5 2.5 0 1 1 17 18" fill="none" stroke="#4f7ba6" stroke-width="2.2" stroke-linecap="round"/></svg>`,
    fish: `<svg viewBox="0 0 24 24" width="14" height="14"><path d="M5 8 Q12 4 17 8 L13 18" fill="none" stroke="#4a7496" stroke-width="2.2" stroke-linecap="round"/><circle cx="13" cy="18" r="2.6" fill="#e24a3b"/></svg>`,
    smoke: `<svg viewBox="0 0 24 24" width="14" height="14"><path d="M6 19 L12 13" stroke="#784b2c" stroke-width="3" stroke-linecap="round"/><circle cx="14" cy="9" r="3.2" fill="#cbd8e4"/><circle cx="17" cy="6" r="2.2" fill="#dde7f0"/></svg>`,
    track: `<svg viewBox="0 0 24 24" width="14" height="14"><ellipse cx="9" cy="13" rx="2.4" ry="4.5" fill="#6b8eb5"/><ellipse cx="15" cy="13" rx="2.4" ry="4.5" fill="#6b8eb5"/></svg>`,
    steam: `<svg viewBox="0 0 24 24" width="14" height="14"><path d="M8 18 Q6 13 9 9 M15 18 Q13 13 16 9" fill="none" stroke="#4da6a4" stroke-width="2.4" stroke-linecap="round"/></svg>`,
    axe: `<svg viewBox="0 0 24 24" width="14" height="14"><path d="M6 19 L16 7" stroke="#784b2c" stroke-width="2.6" stroke-linecap="round"/><path d="M12 6 C17 5 20 7 20 11 C17 12 14 11 11 9 Z" fill="#b8cbe0" stroke="#3b261d" stroke-width="1.6"/></svg>`
  };

  // =========================================================================
  // 2. 《拾冬手账》12 大类绘本图章词条（图主文辅，极简短标签，零长段落！）
  // =========================================================================
  const ENTRIES = [
    { key: 'ginseng',     title: '老山参',   iconType: 'ginseng',  zones: ['①'],                cue: 'dig',   shortTip: '① 红松深谷 · 拨冻土拉红绳',     matchIds: ['tianchi_snow_lotus', 'ginseng_perfect', 'night_cinnabar_berry', 'night_crystal_moss', 'ice_cordyceps', 'ginseng_good', 'hare_ginseng_sprout', 'ginseng_broken'] },
    { key: 'chaga',       title: '桦树茸',   iconType: 'chaga',    zones: ['①'],                cue: 'climb', shortTip: '① 上阶白桦 · 架梯杠杆撬茸',     matchIds: ['chaga_perfect', 'chaga_cracked'] },
    { key: 'pinecone',    title: '红松塔',   iconType: 'pinecone', zones: ['①'],                cue: 'tap',   shortTip: '① 红松林梢 · 敲树干震落',       matchIds: ['pine_cone'] },
    { key: 'jade',        title: '松花玉',   iconType: 'jade',     zones: ['①', '②', '③', '④'], cue: 'chip',  shortTip: '四幕岩冰 · 瀑雾虹光/顺水捞玉',   matchIds: ['tianchi_star_crystal', 'abyss_star_jade', 'ice_heart_jade', 'night_moon_jade', 'rainbow_songhua_jade', 'cave_cold_jade', 'tianchi_drift_jade', 'cliff_ice_jade', 'songhua_jade_top', 'songhua_jade', 'songhua_jade_cracked'] },
    { key: 'obsidian',    title: '黑曜岩',   iconType: 'obsidian', zones: ['③', '④'],           cue: 'wind',  shortTip: '③④ 风口 · 暴雪吹薄显露',        matchIds: ['rift_ember_obsidian', 'night_volcanic_fluorite', 'rift_dragon_obsidian', 'obsidian_top', 'volcanic_obsidian', 'obsidian_cracked'] },
    { key: 'fish',        title: '冷水冰鱼', iconType: 'fish',     zones: ['①', '②'],           cue: 'fish',  shortTip: '①② 冻冰湾 · 凿窟观黑漂提竿',    matchIds: ['night_starlight_fish', 'river_jade_fish', 'lenok_fish', 'ice_dace'] },
    { key: 'sunken_jade', title: '湖底沉玉', iconType: 'jade',     zones: ['②'],                cue: 'fish',  shortTip: '② 冰封木船 · 船尾深湖偶获',     matchIds: ['sunken_lake_jade'] },
    { key: 'honey',       title: '椴树雪蜜', iconType: 'honey',    zones: ['①'],                cue: 'smoke', shortTip: '① 枯松树洞 · 扇烟熏蜂取脾',     matchIds: ['linden_snow_honey', 'wild_winter_honey', 'amber_pine_resin'] },
    { key: 'antler',      title: '梅花鹿角', iconType: 'antler',   zones: ['①', '②', '③'],      cue: 'track', shortTip: '①②③ 循鹿蹄 · 拨雪抽角',         matchIds: ['winter_antler'] },
    { key: 'antique',     title: '老铜古物', iconType: 'antique',  zones: ['①', '②', '③'],      cue: 'tap',   shortTip: '①②③ 敲雪听铜 · 拨土拂霜',       matchIds: ['brass_pipe', 'ancient_coins'] },
    { key: 'sulfur',      title: '硫磺晶',   iconType: 'sulfur',   zones: ['②'],                cue: 'steam', shortTip: '② 聚龙温泉 · 扇热雾拔晶柱',     matchIds: ['hot_spring_sulfur_top', 'hot_spring_sulfur'] },
    { key: 'wood',        title: '白桦干柴', iconType: 'wood',     zones: ['①'],                cue: 'axe',   shortTip: '① 上阶白桦 · 双侧交替挥斧',     matchIds: ['birch_wood'] }
  ];

  const QUALITY_RANK = {
    tianchi_snow_lotus: 3, abyss_star_jade: 3, ice_heart_jade: 3, rift_ember_obsidian: 3, tianchi_star_crystal: 3, night_volcanic_fluorite: 3, night_starlight_fish: 3, night_moon_jade: 3, night_cinnabar_berry: 3, night_crystal_moss: 3, ginseng_perfect: 3, chaga_perfect: 3, rainbow_songhua_jade: 3, cave_cold_jade: 3, rift_dragon_obsidian: 3, ice_cordyceps: 3, tianchi_drift_jade: 3, songhua_jade_top: 3, obsidian_top: 3,
    sunken_lake_jade: 3, river_jade_fish: 3, linden_snow_honey: 3, winter_antler: 3,
    brass_pipe: 3, hot_spring_sulfur_top: 3,
    ginseng_good: 2, hare_ginseng_sprout: 2, cliff_ice_jade: 2, amber_pine_resin: 2, lenok_fish: 2, ancient_coins: 2, wild_winter_honey: 2,
    songhua_jade: 2, volcanic_obsidian: 2, hot_spring_sulfur: 2, pine_cone: 2, birch_wood: 2,
    ginseng_broken: 1, chaga_cracked: 1, songhua_jade_cracked: 1, obsidian_cracked: 1, ice_dace: 1
  };

  const MILESTONES = [
    { need: 3,  key: 'm3',  title: '雪林轻步', shortPerk: '精力回复 +15%' },
    { need: 6,  key: 'm6',  title: '暖炉传薪', shortPerk: '提灯 +22% · 铜炉' },
    { need: 9,  key: 'm9',  title: '放山把头', shortPerk: '售价 +12% · 耐心 +1' },
    { need: 12, key: 'm12', title: '冬拾传奇', shortPerk: '移速 +10% · 抗寒 +25%' }
  ];

  const records = {};
  const rareIds = {};
  let isOpenFlag = false;
  let unseenCount = 0;
  let selectedKey = 'ginseng';
  let getExploreStatsFn = null;
  let onToggleHook = null;

  function getMilestoneBonuses() {
    const unlocked = Object.keys(records).length;
    let star3 = 0;
    Object.keys(records).forEach(k => {
      if (records[k] && records[k].bestStars >= 3) star3++;
    });
    return {
      unlocked,
      total: ENTRIES.length,
      star3,
      hasM3: unlocked >= 3,
      hasM6: unlocked >= 6,
      hasM9: unlocked >= 9,
      hasM12: unlocked >= 12,
      staminaRegenMul: unlocked >= 3 ? 1.15 : 1.0,
      lanternRangeMul: unlocked >= 6 ? 1.22 : 1.0,
      meltSpeedMul: unlocked >= 6 ? 1.25 : 1.0,
      copperStove: unlocked >= 6,
      priceMul: unlocked >= 9 ? 1.12 : 1.0,
      extraPatience: unlocked >= 9 ? 1 : 0,
      speedMul: unlocked >= 12 ? 1.10 : 1.0,
      coldResistMul: unlocked >= 12 ? 0.75 : 1.0,
      isLegend: unlocked >= 12
    };
  }

  function hasRecord(key) {
    return !!records[key];
  }

  function hasRareItem(id) {
    return !!rareIds[id];
  }

  function setWorldCallbacks(opts) {
    if (opts && opts.getExploreStats) getExploreStatsFn = opts.getExploreStats;
    if (opts && opts.onToggle) onToggleHook = opts.onToggle;
  }

  function findEntryByItem(item) {
    if (!item) return null;
    for (let i = 0; i < ENTRIES.length; i++) {
      if (ENTRIES[i].matchIds.indexOf(item.id) >= 0) return ENTRIES[i];
    }
    return ENTRIES.find(e => e.iconType === item.iconType) || null;
  }

  function recordDiscovery(item) {
    const entry = findEntryByItem(item);
    if (!entry) return { isNew: false, newMilestone: null };
    const prevUnlocked = Object.keys(records).length;
    const stars = QUALITY_RANK[item.id] || 2;
    if (item.id && stars >= 3) rareIds[item.id] = 1;
    let rec = records[entry.key];
    let isNew = false;
    if (!rec) {
      rec = {
        count: 0,
        bestStars: 0,
        bestQualityLabel: '',
        bestPrice: 0,
        bestName: item.name
      };
      records[entry.key] = rec;
      isNew = true;
      unseenCount++;
    }
    rec.count++;
    if (stars >= rec.bestStars) {
      rec.bestStars = stars;
      rec.bestQualityLabel = item.qualityLabel || '';
      rec.bestName = item.name;
    }
    if ((item.basePrice || 0) > rec.bestPrice) {
      rec.bestPrice = item.basePrice || 0;
    }
    const nowUnlocked = Object.keys(records).length;
    let newMilestone = null;
    if (nowUnlocked > prevUnlocked) {
      for (let i = 0; i < MILESTONES.length; i++) {
        if (prevUnlocked < MILESTONES[i].need && nowUnlocked >= MILESTONES[i].need) {
          newMilestone = MILESTONES[i];
        }
      }
    }
    selectedKey = entry.key;
    if (isOpenFlag) render();
    return { isNew, entry, newMilestone };
  }

  function getProgress() {
    const unlocked = Object.keys(records).length;
    return { unlocked, total: ENTRIES.length, unseen: unseenCount };
  }

  // =========================================================================
  // 四幕联动 · 手绘水墨绘本风「长白山垂直海拔纵览山图」(860×248)
  // =========================================================================
  function drawMountainOverviewMap(stats) {
    const canvas = document.getElementById('mountainOverviewCanvas');
    if (!canvas) return;
    const W = 860, H = 248;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const bgG = ctx.createLinearGradient(0, 0, W, H);
    bgG.addColorStop(0.0, '#f8efd9');
    bgG.addColorStop(0.55, '#f2e8d4');
    bgG.addColorStop(1.0, '#e3eef8');
    ctx.fillStyle = bgG;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(148, 128, 102, 0.22)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([5, 6]);
    [76, 134, 190].forEach(yy => {
      ctx.beginPath(); ctx.moveTo(16, yy); ctx.lineTo(W - 16, yy); ctx.stroke();
    });
    ctx.setLineDash([]);

    const ridgePts = [
      [0, 206], [85, 198], [185, 192], [248, 162], [320, 152],
      [420, 146], [492, 114], [585, 102], [658, 72], [728, 46],
      [785, 62], [832, 42], [860, 58]
    ];
    ctx.beginPath();
    ctx.moveTo(0, H);
    ridgePts.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.lineTo(W, H);
    ctx.closePath();
    const mtnG = ctx.createLinearGradient(0, 42, 0, H);
    mtnG.addColorStop(0.0, '#ffffff');
    mtnG.addColorStop(0.35, '#e8f2fc');
    mtnG.addColorStop(0.72, '#d8e6f2');
    mtnG.addColorStop(1.0, '#c8d6df');
    ctx.fillStyle = mtnG;
    ctx.fill();
    ctx.strokeStyle = '#5c4638';
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 贯穿全山「一水贯四带」蓝色水脉
    ctx.save();
    ctx.fillStyle = '#5eb4e4';
    ctx.strokeStyle = '#38688f';
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.ellipse(762, 66, 62, 15, -0.05, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(232, 250, 255, 0.72)';
    ctx.beginPath(); ctx.ellipse(750, 63, 30, 6, -0.05, 0, Math.PI * 2); ctx.fill();

    ctx.strokeStyle = 'rgba(72, 166, 218, 0.85)';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(706, 72);
    ctx.quadraticCurveTo(640, 108, 565, 128);
    ctx.quadraticCurveTo(475, 146, 405, 148);
    ctx.lineTo(395, 182);
    ctx.quadraticCurveTo(330, 198, 255, 206);
    ctx.quadraticCurveTo(175, 214, 125, 222);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(401, 148); ctx.lineTo(395, 182); ctx.stroke();

    ctx.fillStyle = '#40c2ba';
    ctx.beginPath(); ctx.ellipse(342, 188, 20, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#82c8ec';
    ctx.beginPath(); ctx.ellipse(298, 202, 34, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // 四幕微型手绘地标
    ctx.save();
    ctx.fillStyle = '#9c5f3a'; ctx.strokeStyle = '#3b261d'; ctx.lineWidth = 1.8;
    ctx.fillRect(72, 184, 24, 14); ctx.strokeRect(72, 184, 24, 14);
    ctx.fillStyle = '#fffdf8';
    ctx.beginPath(); ctx.moveTo(68, 185); ctx.lineTo(84, 173); ctx.lineTo(100, 185); ctx.closePath(); ctx.fill(); ctx.stroke();
    [[42, 198], [118, 196], [156, 192]].forEach(([tx, ty]) => {
      ctx.fillStyle = '#326d5e';
      ctx.beginPath(); ctx.moveTo(tx, ty - 24); ctx.lineTo(tx + 9, ty); ctx.lineTo(tx - 9, ty); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fffdf8';
      ctx.beginPath(); ctx.moveTo(tx, ty - 24); ctx.lineTo(tx + 4.5, ty - 12); ctx.lineTo(tx - 4.5, ty - 12); ctx.closePath(); ctx.fill();
    });
    [[376, 168], [424, 166]].forEach(([rx, ry]) => {
      ctx.strokeStyle = '#6c4d3a'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx, ry - 9); ctx.stroke();
      ctx.fillStyle = '#dff2ff'; ctx.strokeStyle = '#5f84ab'; ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(rx - 4, ry - 11, 5.2, 0, Math.PI * 2);
      ctx.arc(rx + 4, ry - 11, 5.2, 0, Math.PI * 2);
      ctx.arc(rx, ry - 15, 6.0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    });
    [[518, 126, 26], [546, 118, 32], [588, 114, 28], [616, 112, 24]].forEach(([px, py, ph]) => {
      ctx.fillStyle = '#4f5a6e'; ctx.strokeStyle = '#2d2630'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(px - 6, py); ctx.lineTo(px, py - ph); ctx.lineTo(px + 6, py); ctx.closePath(); ctx.fill(); ctx.stroke();
    });
    ctx.strokeStyle = '#8b5634'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(558, 130); ctx.lineTo(582, 126); ctx.stroke();

    ctx.fillStyle = '#4e586c';
    ctx.beginPath(); ctx.ellipse(690, 88, 8, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#e4483a'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(690, 86); ctx.lineTo(690, 74); ctx.lineTo(698, 77); ctx.stroke();
    ctx.restore();

    const actAnchors = [
      { id: 'valley', x: 102, y: 144, pinX: 102, pinY: 196, title: '① 红松谷' },
      { id: 'lake',   x: 334, y: 112, pinX: 356, pinY: 178, title: '② 冰瀑温泉' },
      { id: 'canyon', x: 558, y: 68,  pinX: 566, pinY: 122, title: '③ 熔岩峡谷' },
      { id: 'summit', x: 752, y: 26,  pinX: 742, pinY: 74,  title: '④ 天池环崖' }
    ];

    const statMap = {};
    (stats || []).forEach(s => { statMap[s.id] = s; });

    actAnchors.forEach(a => {
      const st = statMap[a.id] || { pct: 0, isCurrent: false, altMeters: 0 };
      const isCur = !!st.isCurrent;

      if (isCur) {
        const glow = ctx.createRadialGradient(a.pinX, a.pinY, 2, a.pinX, a.pinY, 24);
        glow.addColorStop(0, 'rgba(229, 68, 54, 0.58)');
        glow.addColorStop(1, 'rgba(229, 68, 54, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(a.pinX, a.pinY, 24, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = isCur ? '#e54236' : (st.pct > 0 ? '#3f8a6e' : '#8f7d6a');
      ctx.strokeStyle = '#fffdf8';
      ctx.lineWidth = isCur ? 2.8 : 2.0;
      ctx.beginPath(); ctx.arc(a.pinX, a.pinY, isCur ? 7.5 : 4.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      const pillW = 122, pillH = 30;
      const px = Math.max(10, Math.min(W - pillW - 10, a.x - pillW * 0.5));
      const py = Math.max(8, a.y - pillH * 0.5);
      ctx.fillStyle = isCur ? 'rgba(62, 36, 26, 0.92)' : 'rgba(255, 250, 238, 0.88)';
      ctx.strokeStyle = isCur ? '#f3b856' : '#8c7258';
      ctx.lineWidth = isCur ? 2.4 : 1.6;
      ctx.beginPath(); ctx.roundRect(px, py, pillW, pillH, 10); ctx.fill(); ctx.stroke();

      ctx.fillStyle = isCur ? '#fff4dc' : '#432c20';
      ctx.font = '800 13px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(a.title, px + pillW * 0.5, py + 19.5);
    });
  }

  function renderTipBar() {
    const tipEl = document.getElementById('journalTipBar');
    if (!tipEl) return;
    const entry = ENTRIES.find(e => e.key === selectedKey) || ENTRIES[0];
    const rec = records[entry.key];
    const unlocked = !!rec;
    const artSvg = SVG_ICONS[entry.iconType] || SVG_ICONS.ginseng;
    const cueSvg = CUE_SVGS[entry.cue] || CUE_SVGS.tap;
    const nameTxt = unlocked ? entry.title : '未拾得';
    const badgeTxt = unlocked ? `${rec.bestQualityLabel || '已收录'} · ×${rec.count}` : '待探索';
    tipEl.innerHTML = `<span class="j-tip-ico ${unlocked ? '' : 'locked'}">${artSvg}</span>
      <span class="j-tip-main">
        <span class="j-tip-title">${nameTxt}</span>
        <span class="j-tip-cue">${cueSvg}<span>${entry.shortTip}</span></span>
      </span>
      <span class="j-tip-badge ${unlocked ? 'on' : ''}">${badgeTxt}</span>`;
  }

  function render() {
    const modal = document.getElementById('journalModal');
    if (!modal) return;
    const progEl = document.getElementById('journalProgress');
    const actsEl = document.getElementById('journalActsRow');
    const gridEl = document.getElementById('journalGrid');

    const prog = getProgress();
    if (progEl) progEl.textContent = `${prog.unlocked} / ${prog.total}`;

    if (getExploreStatsFn) {
      const stats = getExploreStatsFn();
      drawMountainOverviewMap(stats);
      if (actsEl) {
        actsEl.innerHTML = stats.map(s => (
          `<div class="j-act-pill ${s.isCurrent ? 'current' : ''}">
            <div class="j-act-top">
              <span class="j-act-name">${s.shortName}</span>
              <span class="j-act-pct">${s.pct}%</span>
            </div>
            <span class="j-act-bar"><i style="width:${s.pct}%"></i></span>
          </div>`
        )).join('');
      }
    }

    const msEl = document.getElementById('journalMilestones');
    if (msEl) {
      const unlockedN = prog.unlocked;
      msEl.innerHTML = MILESTONES.map(m => {
        const done = unlockedN >= m.need;
        return `<div class="j-ms-pill ${done ? 'done' : ''}">
          <span class="j-ms-top">
            <span class="j-ms-num">${m.need}印</span>
            <span class="j-ms-title">${m.title}</span>
          </span>
          <span class="j-ms-perk">${m.shortPerk}</span>
        </div>`;
      }).join('');
    }

    renderTipBar();

    if (gridEl) {
      gridEl.innerHTML = ENTRIES.map(e => {
        const rec = records[e.key];
        const unlocked = !!rec;
        const selected = e.key === selectedKey;
        const iconSvg = SVG_ICONS[e.iconType] || SVG_ICONS.ginseng;
        const cueSvg = CUE_SVGS[e.cue] || CUE_SVGS.tap;
        const zoneStr = e.zones.join('');
        let bottomHtml = '';
        if (unlocked) {
          let stars = '';
          for (let s = 1; s <= 3; s++) stars += s <= rec.bestStars ? SVG_ICONS.starOn : SVG_ICONS.starOff;
          bottomHtml = `<div class="j-stars">${stars}</div>`;
        } else {
          bottomHtml = `<div class="j-cue-row"><span class="j-zone-tag">${zoneStr}</span><span class="j-cue-ico">${cueSvg}</span></div>`;
        }
        return `<button class="j-stamp ${unlocked ? 'unlocked' : 'locked'} ${selected ? 'selected' : ''}" data-key="${e.key}" type="button">
          ${unlocked ? `<span class="j-seal">×${rec.count}</span>` : ''}
          <span class="j-art">${iconSvg}</span>
          <span class="j-title">${unlocked ? e.title : '？？？'}</span>
          ${bottomHtml}
        </button>`;
      }).join('');

      gridEl.querySelectorAll('.j-stamp').forEach(btn => {
        btn.addEventListener('click', () => {
          selectedKey = btn.dataset.key;
          gridEl.querySelectorAll('.j-stamp').forEach(b => b.classList.toggle('selected', b.dataset.key === selectedKey));
          renderTipBar();
        });
      });
    }
  }

  function open() {
    if (isOpenFlag) return;
    isOpenFlag = true;
    unseenCount = 0;
    const modal = document.getElementById('journalModal');
    if (modal) modal.classList.add('open');
    render();
    if (onToggleHook) onToggleHook(true);
  }

  function close() {
    if (!isOpenFlag) return;
    isOpenFlag = false;
    const modal = document.getElementById('journalModal');
    if (modal) modal.classList.remove('open');
    if (onToggleHook) onToggleHook(false);
  }

  function toggle() {
    if (isOpenFlag) close();
    else open();
  }

  function isOpen() {
    return isOpenFlag;
  }

  function init() {
    const closeBtn = document.getElementById('journalCloseBtn');
    const modal = document.getElementById('journalModal');
    if (closeBtn) closeBtn.addEventListener('click', close);
    if (modal) modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
  }

  function exportData() {
    const out = {};
    Object.keys(records).forEach(k => {
      out[k] = Object.assign({}, records[k]);
    });
    out._rareIds = Object.keys(rareIds);
    return out;
  }

  function importData(savedRecords) {
    Object.keys(records).forEach(k => delete records[k]);
    Object.keys(rareIds).forEach(k => delete rareIds[k]);
    unseenCount = 0;
    if (savedRecords && typeof savedRecords === 'object') {
      if (Array.isArray(savedRecords._rareIds)) {
        savedRecords._rareIds.forEach(id => { if (typeof id === 'string') rareIds[id] = 1; });
      }
      Object.keys(savedRecords).forEach(k => {
        if (k === '_rareIds') return;
        const r = savedRecords[k];
        if (r && typeof r === 'object') {
          records[k] = {
            count: Math.max(1, parseInt(r.count, 10) || 1),
            bestStars: Math.max(1, Math.min(3, parseInt(r.bestStars, 10) || 2)),
            bestQualityLabel: String(r.bestQualityLabel || ''),
            bestPrice: parseInt(r.bestPrice, 10) || 0,
            bestName: String(r.bestName || '')
          };
        }
      });
    }
    if (isOpenFlag) render();
  }

  function resetData() {
    Object.keys(records).forEach(k => delete records[k]);
    Object.keys(rareIds).forEach(k => delete rareIds[k]);
    unseenCount = 0;
    if (isOpenFlag) render();
  }

  NS.Journal = {
    init,
    setWorldCallbacks,
    recordDiscovery,
    getProgress,
    getMilestoneBonuses,
    hasRecord,
    hasRareItem,
    exportData,
    importData,
    resetData,
    open,
    close,
    toggle,
    isOpen,
    render
  };
})(window.Changbai2D);
