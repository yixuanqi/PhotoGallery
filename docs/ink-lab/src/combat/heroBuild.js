// 阶段二 & 三 & 四核心 ARPG 模块：三才刀装（刀铭构筑）、内息与剑魄成长、篝火煎茶淬刃、舆图目印与江湖风闻录

export const HERO_INSCRIPTIONS = {
  // === 刀镡槽 (guard) ===
  guard_thunder: {
    id: 'guard_thunder',
    slot: 'guard',
    name: '惊雷镡',
    shortDesc: '完美弹反或弹箭时，引落苍紫惊雷劈击敌身并短暂麻痹',
    bladeTint: '#e6ecff',
    edgeTint: '#9dc4ff',
  },
  guard_bastion: {
    id: 'guard_bastion',
    slot: 'guard',
    name: '玄铁重镡',
    shortDesc: '架刀格挡架势损耗 -45%，且崩山/坠星劈破势威能 +25%',
    bladeTint: '#f5e8c8',
    edgeTint: '#ffd97d',
  },
  guard_frost: {
    id: 'guard_frost',
    slot: 'guard',
    name: '流霜镡',
    shortDesc: '寒霜附刃时长翻倍，且叁式断山重劈自动激发凝冰霜风剑气',
    bladeTint: '#d8f6ff',
    edgeTint: '#ffffff',
  },

  // === 刀穗槽 (tassel) ===
  tassel_crimson: {
    id: 'tassel_crimson',
    slot: 'tassel',
    name: '饮血朱穗',
    shortDesc: '处决、暗袭或坠崖绝杀敌兵时，立即恢复 28 气血与 40 内息',
    tasselColor: '#c91f18',
  },
  tassel_gale: {
    id: 'tassel_gale',
    slot: 'tassel',
    name: '孤鸿白穗',
    shortDesc: '气血高于 75% 时，轻斩首段可激发一道轻灵破风剑气',
    tasselColor: '#e8f0f4',
  },
  tassel_ember: {
    id: 'tassel_ember',
    slot: 'tassel',
    name: '焚风赤穗',
    shortDesc: '天降「坠星劈」触地瞬间在落点引爆赤墨火环灼烧群敌',
    tasselColor: '#e86a1c',
  },

  // === 鞘扣槽 (clasp) ===
  clasp_blink: {
    id: 'clasp_blink',
    slot: 'clasp',
    name: '缩地墨扣',
    shortDesc: '轻功见影内息消耗 -45%，内息回复速度 +25%',
    scabbardTrim: '#78b8c8',
  },
  clasp_iaido: {
    id: 'clasp_iaido',
    slot: 'clasp',
    name: '藏锋金扣',
    shortDesc: '居合一闪伤害与破盾威能 +35%，且拔刀出鞘附带短暂无敌',
    scabbardTrim: '#f0be52',
  },
  clasp_mist: {
    id: 'clasp_mist',
    slot: 'clasp',
    name: '影雾青扣',
    shortDesc: '身处芦苇、水雾或暗渠中移速 +26%，且涉水行走免除减速',
    scabbardTrim: '#7cc49e',
  },
};

export const HERO_INSCRIPTION_IDS = Object.keys(HERO_INSCRIPTIONS);

export const WEAPON_TIERS = [
  {
    tier: 0,
    name: '锈铁横刀',
    cost: 0,
    dmgMult: 0.90,
    postureMult: 0.92,
    bladeTint: '#9a9082',
    edgeTint: '#cfc3b0',
    desc: '久浸风沙的残刃，尚未重锻开锋',
  },
  {
    tier: 1,
    name: '百炼横刀',
    cost: 1,
    dmgMult: 1.08,
    postureMult: 1.08,
    bladeTint: '#e2dcd0',
    edgeTint: '#faf0d2',
    desc: '炉火去锈百炼，锋刃清亮，斩伤与破势 +18%',
  },
  {
    tier: 2,
    name: '寒铁断浪',
    cost: 2,
    dmgMult: 1.28,
    postureMult: 1.24,
    bladeTint: '#e2f2fa',
    edgeTint: '#fff4c4',
    desc: '嵌以玄铁碎锋重淬，寒气逼人，斩伤与破势再进一层',
  },
  {
    tier: 3,
    name: '玄墨真锋',
    cost: 3,
    dmgMult: 1.48,
    postureMult: 1.42,
    bladeTint: '#f8e8c0',
    edgeTint: '#ffd864',
    desc: '沉沙孤刀完全觉醒，赤金吞吐，挥刃断甲如纸',
  },
];

export const CAMPFIRE_RECIPES = [
  {
    id: 'brew_fire_salve',
    name: '赤硝淬火膏',
    cost: { iron_nitre: 1, reed_herb: 1 },
    costText: '赤硝铁×1 · 枯苇绒×1',
    desc: '90秒内长刀燃起赤硝烈焰：挥刀灼烧敌身、点燃顺风枯苇并融冰化雾',
  },
  {
    id: 'brew_frost_salve',
    name: '寒髓凝霜膏',
    cost: { frost_grass: 1, reed_herb: 1 },
    costText: '霜髓晶×1 · 枯苇绒×1',
    desc: '90秒内长刀常驻寒霜锋芒：挥刀水面凝冰成桥、冻结涉水敌兵双足',
  },
  {
    id: 'brew_calm_tea',
    name: '苦荞清心茶',
    cost: { reed_herb: 2 },
    costText: '枯苇绒×2',
    desc: '120秒内内息恢复速度 +45%，且完全抵御霜骨绝壁风寒侵体',
  },
];

export const MAP_STAMP_TYPES = [
  { id: 'battle', label: '战', color: '#b8281e' },
  { id: 'stele',  label: '碑', color: '#385c78' },
  { id: 'puzzle', label: '疑', color: '#8a5a1e' },
  { id: 'loot',   label: '宝', color: '#b88418' },
];

export const RUMOR_ENTRIES = [
  {
    id: 'rumor_bounty',
    check: (facts) => facts.has('read_bounty') || facts.has('talked_tea_npc'),
    title: '三百两悬赏疑云',
    text: '官府悬赏三百两取赤沙驿裴百户首级，然西口残榜暗批“官府先逃”，北碑林与东关或藏旧案实情。',
  },
  {
    id: 'rumor_stele_truth',
    check: (facts) => facts.has('read_north_stele') || facts.has('read_east_order'),
    title: '景元九年冬夜放粮',
    text: '三年前北境大旱，裴骁与一名黑斗笠横刀死士抗命开偏门放粮救民，镇抚司自此断饷封关意在灭口。',
  },
  {
    id: 'rumor_laochen_pass',
    check: (facts) => facts.has('met_laochen_in_river') || facts.has('obtained_liangzhou_pass'),
    title: '扣押的凉州归乡路引',
    text: '枪卒老陈困于干涸古河床不得东归；东关古烽道脆岩后似扣有一批镇抚司封存路引匣。',
  },
  {
    id: 'rumor_canal_dark',
    check: (facts, visited) => visited.has('0,2') || facts.has('read_canal_ledger'),
    title: '无灯暗渠与水闸秘道',
    text: '幸存流民匿于枯河暗渠。击败或折服水闸赤苇娘子启轮放水，不仅直通东关，暗水更将倒灌凉州总坛地下火药库。',
  },
  {
    id: 'rumor_cliff_gale',
    check: (facts, visited) => visited.has('0,-2') || facts.has('read_cliff_inscription'),
    title: '霜崖六息狂风与断剑师',
    text: '北境霜骨绝壁朔风六息一狂，沈孤鸿守于绝壁剑冢；传闻沉沙谷幸存的黑衣刀客曾在此崖练刀百日。',
  },
  {
    id: 'rumor_red_sand',
    check: (facts) => facts.has('found_red_sand_sacks'),
    title: '三十万石赤沙假粮铁证',
    text: '焚粮荒营麻袋中倾出的皆是赤沙！真粮早被玄墨大都督谢无咎倒卖入私库，焚营与悬赏皆为杀人灭口。',
  },
  {
    id: 'rumor_cave_west',
    check: (facts) => facts.has('read_cave_west_mural'),
    title: '西崖炭壁 · 避风暗窟',
    text: '西风沙口北崖炭窟中藏有逃民炭画，记下裴百户冬夜私开官仓救民之恩；劈开洞内裂岩更可直穿北荒残碑林。',
  },
  {
    id: 'rumor_cave_well',
    check: (facts) => facts.has('read_cave_well_names'),
    title: '枯河死士牌 · 玄墨丙七',
    text: '干涸古河床红布枯井下埋着十七名沉沙谷死士遗牌——你昔日代号正是「玄墨丙七」，由同袍拼死推入雪溪方留一命。',
  },
  {
    id: 'rumor_cave_frost',
    check: (facts) => facts.has('read_cave_frost_healing'),
    title: '霜崖冰窟 · 百日药锅',
    text: '霜骨绝壁冰瀑后原是沈孤鸿救你疗伤百日的旧居，壁上三百道刀痕皆是你失忆前亲手所斩。',
  },
  {
    id: 'rumor_cave_granary',
    check: (facts) => facts.has('found_real_granary_vault'),
    title: '焚粮地下仓 · 京师私印真米',
    text: '焚粮荒营焦木地窖下满仓雪白赈米尽盖「京师内库 · 玄墨私印」，谢无咎换沙贪粮、灭口旧部铁证如山。',
  },
  {
    id: 'rumor_citadel_finale',
    check: (facts, visited) => facts.has('boss_defeated') || facts.has('boss_yantuo_defeated') || visited.has('4,0'),
    title: '铁闸门外 · 凉州镇抚总坛',
    text: '铁闸关东门直通凉州总坛谢无咎。若四方故人尚存、暗渠水闸已开，决战之时或有旧部破阵助拳。',
  },
];

export function createHeroBuildState(initial = null) {
  const state = {
    hpUpgrades: 0,         // 每次 +20 气血上限
    staminaUpgrades: 0,    // 每次 +22 内息上限
    swordSouls: 0,         // 未消耗的「古剑魄」数量（探索残局刀冢获得）
    weaponTier: 0,         // 0=锈铁横刀 | 1=百炼横刀 | 2=寒铁断浪 | 3=玄墨真锋
    ironShards: 0,         // 「玄铁碎锋」（试炼、精英与首领掉落，用于营火锻刀升阶）
    unlockedInscriptions: new Set(['guard_bastion', 'tassel_crimson', 'clasp_blink']),
    equipped: {
      guard: 'guard_bastion',
      tassel: 'tassel_crimson',
      clasp: 'clasp_blink',
    },
    materials: {
      reed_herb: 2,
      frost_grass: 1,
      iron_nitre: 1,
    },
    buffs: {
      fireBladeTimer: 0,
      calmTeaTimer: 0,
    },
    mapStamps: [],         // [{ x, y, typeId }]
    solvedShrines: new Set(),
    seenVistaBeacons: new Set(),
  };

  function hydrate(raw) {
    if (!raw || typeof raw !== 'object') return;
    state.hpUpgrades = Math.max(0, Math.min(8, Math.round(Number(raw.hpUpgrades) || 0)));
    state.staminaUpgrades = Math.max(0, Math.min(8, Math.round(Number(raw.staminaUpgrades) || 0)));
    state.swordSouls = Math.max(0, Math.min(16, Math.round(Number(raw.swordSouls) || 0)));
    state.weaponTier = Math.max(0, Math.min(WEAPON_TIERS.length - 1, Math.round(Number(raw.weaponTier) || 0)));
    state.ironShards = Math.max(0, Math.min(99, Math.round(Number(raw.ironShards) || 0)));
    state.unlockedInscriptions = new Set(['guard_bastion', 'tassel_crimson', 'clasp_blink']);
    if (Array.isArray(raw.unlockedInscriptions)) {
      for (const id of raw.unlockedInscriptions) {
        if (HERO_INSCRIPTIONS[id]) state.unlockedInscriptions.add(id);
      }
    }
    if (raw.equipped && typeof raw.equipped === 'object') {
      for (const slot of ['guard', 'tassel', 'clasp']) {
        const val = raw.equipped[slot];
        if (val === null || (typeof val === 'string' && HERO_INSCRIPTIONS[val] && HERO_INSCRIPTIONS[val].slot === slot && state.unlockedInscriptions.has(val))) {
          state.equipped[slot] = val;
        }
      }
    }
    if (raw.materials && typeof raw.materials === 'object') {
      for (const k of ['reed_herb', 'frost_grass', 'iron_nitre']) {
        if (Number.isFinite(Number(raw.materials[k]))) {
          state.materials[k] = Math.max(0, Math.min(99, Math.round(Number(raw.materials[k]))));
        }
      }
    }
    state.mapStamps = [];
    if (Array.isArray(raw.mapStamps)) {
      for (const st of raw.mapStamps.slice(0, 8)) {
        if (st && Number.isFinite(st.x) && Number.isFinite(st.y) && MAP_STAMP_TYPES.some((t) => t.id === st.typeId)) {
          state.mapStamps.push({ x: Math.round(st.x), y: Math.round(st.y), typeId: st.typeId });
        }
      }
    }
    state.solvedShrines = new Set(Array.isArray(raw.solvedShrines) ? raw.solvedShrines.filter((x) => typeof x === 'string').slice(0, 16) : []);
    state.seenVistaBeacons = new Set(Array.isArray(raw.seenVistaBeacons) ? raw.seenVistaBeacons.filter((x) => typeof x === 'string').slice(0, 16) : []);
  }

  if (initial) hydrate(initial);

  function serialize() {
    return {
      hpUpgrades: state.hpUpgrades,
      staminaUpgrades: state.staminaUpgrades,
      swordSouls: state.swordSouls,
      weaponTier: state.weaponTier,
      ironShards: state.ironShards,
      unlockedInscriptions: Array.from(state.unlockedInscriptions),
      equipped: { ...state.equipped },
      materials: { ...state.materials },
      mapStamps: state.mapStamps.map((s) => ({ ...s })),
      solvedShrines: Array.from(state.solvedShrines),
      seenVistaBeacons: Array.from(state.seenVistaBeacons),
    };
  }

  function hasInscription(id) {
    const info = HERO_INSCRIPTIONS[id];
    if (!info) return false;
    return state.equipped[info.slot] === id;
  }

  function unlockInscription(id) {
    if (!HERO_INSCRIPTIONS[id]) return false;
    const isNew = !state.unlockedInscriptions.has(id);
    state.unlockedInscriptions.add(id);
    const slot = HERO_INSCRIPTIONS[id].slot;
    if (!state.equipped[slot]) state.equipped[slot] = id;
    return isNew;
  }

  function cycleSlot(slot) {
    const unlockedForSlot = HERO_INSCRIPTION_IDS.filter(
      (id) => HERO_INSCRIPTIONS[id].slot === slot && state.unlockedInscriptions.has(id),
    );
    if (!unlockedForSlot.length) return null;
    const cur = state.equipped[slot];
    const idx = unlockedForSlot.indexOf(cur);
    const next = unlockedForSlot[(idx + 1) % unlockedForSlot.length];
    state.equipped[slot] = next;
    return HERO_INSCRIPTIONS[next];
  }

  function addMaterial(key, count = 1) {
    if (!(key in state.materials)) return;
    state.materials[key] = Math.min(99, (state.materials[key] || 0) + count);
  }

  function canCraft(recipeId) {
    const r = CAMPFIRE_RECIPES.find((x) => x.id === recipeId);
    if (!r) return false;
    for (const [k, need] of Object.entries(r.cost)) {
      if ((state.materials[k] || 0) < need) return false;
    }
    return true;
  }

  function craftRecipe(recipeId, hero) {
    if (!canCraft(recipeId)) return false;
    const r = CAMPFIRE_RECIPES.find((x) => x.id === recipeId);
    for (const [k, need] of Object.entries(r.cost)) {
      state.materials[k] -= need;
    }
    if (recipeId === 'brew_fire_salve') {
      state.buffs.fireBladeTimer = 90.0;
      if (hero) hero.frostBladeTimer = 0;
    } else if (recipeId === 'brew_frost_salve') {
      state.buffs.fireBladeTimer = 0;
      if (hero) hero.frostBladeTimer = hasInscription('guard_frost') ? 150.0 : 90.0;
    } else if (recipeId === 'brew_calm_tea') {
      state.buffs.calmTeaTimer = 120.0;
    }
    return true;
  }

  function applyStatsToHero(hero) {
    if (!hero) return;
    const prevMaxHp = hero.maxHp || 100;
    const nextMaxHp = 100 + state.hpUpgrades * 20;
    hero.maxHp = nextMaxHp;
    if (nextMaxHp > prevMaxHp) hero.hp = Math.min(nextMaxHp, hero.hp + (nextMaxHp - prevMaxHp));
    else hero.hp = Math.min(nextMaxHp, hero.hp);

    const nextMaxStam = 100 + state.staminaUpgrades * 22;
    hero.maxStamina = nextMaxStam;
    if (hero.stamina == null) hero.stamina = nextMaxStam;
    else hero.stamina = Math.min(nextMaxStam, hero.stamina);

    const nextMaxPosture = 100 + state.hpUpgrades * 10 + state.staminaUpgrades * 16;
    hero.maxPosture = nextMaxPosture;
    if (hero.posture != null) hero.posture = Math.min(nextMaxPosture, hero.posture);

    // 同步刀装外观、武器锻造阶位与被动标记到角色 rig
    const wInfo = WEAPON_TIERS[state.weaponTier] || WEAPON_TIERS[0];
    hero.weaponTier = wInfo.tier;
    hero.weaponName = wInfo.name;
    hero.weaponDmgMult = wInfo.dmgMult;
    hero.weaponPostureMult = wInfo.postureMult;
    const gInfo = HERO_INSCRIPTIONS[state.equipped.guard];
    const tInfo = HERO_INSCRIPTIONS[state.equipped.tassel];
    const cInfo = HERO_INSCRIPTIONS[state.equipped.clasp];
    hero.buildVisuals = {
      bladeTint: state.weaponTier >= 2 ? wInfo.bladeTint : ((gInfo && gInfo.bladeTint) || wInfo.bladeTint),
      edgeTint: state.weaponTier >= 1 ? wInfo.edgeTint : ((gInfo && gInfo.edgeTint) || wInfo.edgeTint),
      tasselColor: tInfo ? tInfo.tasselColor : null,
      scabbardTrim: cInfo ? cInfo.scabbardTrim : null,
      fireBlade: state.buffs.fireBladeTimer > 0,
    };
    hero.inscriptions = {
      thunderGuard: hasInscription('guard_thunder'),
      bastionGuard: hasInscription('guard_bastion'),
      frostGuard: hasInscription('guard_frost'),
      crimsonTassel: hasInscription('tassel_crimson'),
      galeTassel: hasInscription('tassel_gale'),
      emberTassel: hasInscription('tassel_ember'),
      blinkClasp: hasInscription('clasp_blink'),
      iaidoClasp: hasInscription('clasp_iaido'),
      mistClasp: hasInscription('clasp_mist'),
      calmTea: state.buffs.calmTeaTimer > 0,
      fireBlade: state.buffs.fireBladeTimer > 0,
    };
  }

  function tickBuffs(dt, hero) {
    let changed = false;
    if (state.buffs.fireBladeTimer > 0) {
      state.buffs.fireBladeTimer = Math.max(0, state.buffs.fireBladeTimer - dt);
      if (state.buffs.fireBladeTimer === 0) changed = true;
    }
    if (state.buffs.calmTeaTimer > 0) {
      state.buffs.calmTeaTimer = Math.max(0, state.buffs.calmTeaTimer - dt);
      if (state.buffs.calmTeaTimer === 0) changed = true;
    }
    if (changed && hero) applyStatsToHero(hero);
    else if (hero && hero.inscriptions) {
      hero.inscriptions.fireBlade = state.buffs.fireBladeTimer > 0;
      hero.inscriptions.calmTea = state.buffs.calmTeaTimer > 0;
      if (hero.buildVisuals) hero.buildVisuals.fireBlade = state.buffs.fireBladeTimer > 0;
    }
  }

  function toggleMapStampAt(wx, wy, typeId = 'puzzle') {
    const existingIdx = state.mapStamps.findIndex((s) => Math.hypot(s.x - wx, s.y - wy) < 165);
    if (existingIdx >= 0) {
      state.mapStamps.splice(existingIdx, 1);
      return { action: 'removed' };
    }
    if (state.mapStamps.length >= 8) state.mapStamps.shift();
    state.mapStamps.push({ x: Math.round(wx), y: Math.round(wy), typeId });
    return { action: 'added' };
  }

  function getRefinedSoulsCount() {
    return (state.hpUpgrades || 0) + (state.staminaUpgrades || 0);
  }

  function getAvailableSwordSouls(collectedCount = 0) {
    return Math.max(0, Math.round(Number(collectedCount) || 0) - getRefinedSoulsCount());
  }

  function refineSwordSoul(kind, collectedCount, hero) {
    if (getAvailableSwordSouls(collectedCount) <= 0) return false;
    if (kind === 'posture') {
      state.staminaUpgrades = Math.min(8, (state.staminaUpgrades || 0) + 1);
    } else {
      state.hpUpgrades = Math.min(8, (state.hpUpgrades || 0) + 1);
    }
    if (hero) applyStatsToHero(hero);
    return true;
  }

  function addIronShards(count = 1) {
    state.ironShards = Math.max(0, Math.min(99, (state.ironShards || 0) + count));
  }

  function getWeaponTierInfo() {
    return WEAPON_TIERS[state.weaponTier] || WEAPON_TIERS[0];
  }

  function getNextWeaponTierInfo() {
    return WEAPON_TIERS[state.weaponTier + 1] || null;
  }

  function canForgeWeapon() {
    const nxt = getNextWeaponTierInfo();
    return Boolean(nxt && (state.ironShards || 0) >= nxt.cost);
  }

  function forgeWeapon(hero) {
    const nxt = getNextWeaponTierInfo();
    if (!nxt || (state.ironShards || 0) < nxt.cost) return null;
    state.ironShards -= nxt.cost;
    state.weaponTier = nxt.tier;
    if (hero) applyStatsToHero(hero);
    return nxt;
  }

  return {
    state,
    hydrate,
    serialize,
    hasInscription,
    unlockInscription,
    cycleSlot,
    addMaterial,
    canCraft,
    craftRecipe,
    applyStatsToHero,
    tickBuffs,
    toggleMapStampAt,
    getRefinedSoulsCount,
    getAvailableSwordSouls,
    refineSwordSoul,
    addIronShards,
    getWeaponTierInfo,
    getNextWeaponTierInfo,
    canForgeWeapon,
    forgeWeapon,
  };
}
