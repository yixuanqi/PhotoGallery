// Phase 0: 四区域首领 + 终局首领状态机、成长保底/结盟专属奖励分发、三路进出可达性规则
// 纯逻辑无 DOM 依赖，Node 单测与浏览器正式工程共用同一真源。

export const REGIONAL_BOSS_IDS = Object.freeze(['pei', 'chiwei', 'shen', 'yantuo']);
export const ALL_BOSS_IDS = Object.freeze(['pei', 'chiwei', 'shen', 'yantuo', 'xiewujiu']);

export const BOSS_STATES = Object.freeze({
  UNDEFEATED: 'undefeated',
  SLAIN: 'slain',
  SPARED_ALLIED: 'spared_allied',
});

export const VALID_REGIONAL_STATES = new Set([
  BOSS_STATES.UNDEFEATED,
  BOSS_STATES.SLAIN,
  BOSS_STATES.SPARED_ALLIED,
]);

export const VALID_XIEWUJIU_STATES = new Set([
  BOSS_STATES.UNDEFEATED,
  BOSS_STATES.SLAIN,
  'exposed',
]);

/** 四位区域首领元数据：区分“通用保底成长”与“结盟专属世界收益” */
export const REGIONAL_BOSS_SPECS = Object.freeze({
  pei: Object.freeze({
    id: 'pei',
    name: '裴骁',
    title: '赤沙断驿守将',
    faction: 'hub',
    rewardClaimFact: 'reward_claimed_boss_pei',
    mercyRequiredFacts: Object.freeze(['read_bounty', 'read_temple_watchlog']),
    guaranteedRewards: Object.freeze({
      ironShards: 2,
      inscriptionId: 'guard_thunder',
      abilities: Object.freeze(['iaido']),
      bladeScarId: null,
      gourdCapDelta: 0,
      facts: Object.freeze(['has_iron_decree', 'plateau_unlocked']),
    }),
    slainFallbackPickup: null, // 裴骁战后直接获得铁令与保底奖励
    allyWorldEffects: Object.freeze({
      eastPassRecognition: true,
      factionStandDown: true,
      testimonySummary: '裴骁在东关当众验明军印，作证景元九年冬曾奉闭关令、亦曾冒死私开偏门放粮',
      epilogueLine: '裴骁卸印归关，护送西口流民重开官道，当众证实景元九年冬闭关封口始末',
    }),
  }),

  chiwei: Object.freeze({
    id: 'chiwei',
    name: '赤苇娘子',
    title: '暗渠影主',
    faction: 'canal',
    rewardClaimFact: 'reward_claimed_boss_chiwei',
    mercyRequiredFacts: Object.freeze([]),
    guaranteedRewards: Object.freeze({
      ironShards: 1,
      inscriptionId: 'clasp_mist',
      abilities: Object.freeze([]),
      bladeScarId: 'skill_shadow_sense',
      gourdCapDelta: 0,
      facts: Object.freeze(['skill_shadow_sense']),
    }),
    slainFallbackPickup: Object.freeze({
      id: 'pickup_chiwei_whistle',
      label: '遗落的无灯竹哨',
      grantsGuaranteedRewards: true,
    }),
    allyWorldEffects: Object.freeze({
      canOperateFloodGate: true,
      factionStandDown: true,
      testimonySummary: '赤苇娘子亲述押运队当年经无灯水门暗中转运名册流民与军粮的经过',
      epilogueLine: '无灯暗渠三百流民随赤苇娘子重见天日，亲口指证水门押运队去向',
    }),
  }),

  shen: Object.freeze({
    id: 'shen',
    name: '沈孤鸿',
    title: '断碑旧剑师',
    faction: 'cliff',
    rewardClaimFact: 'reward_claimed_boss_shen',
    mercyRequiredFacts: Object.freeze([]),
    guaranteedRewards: Object.freeze({
      ironShards: 1,
      inscriptionId: 'guard_frost',
      abilities: Object.freeze([]),
      bladeScarId: 'skill_gale_blade',
      gourdCapDelta: 0,
      facts: Object.freeze(['skill_gale_blade']),
    }),
    slainFallbackPickup: Object.freeze({
      id: 'pickup_shen_sword_stele',
      label: '霜崖断剑碑',
      grantsGuaranteedRewards: true,
    }),
    allyWorldEffects: Object.freeze({
      northZiplineActive: true,
      citadelArchersHalved: true,
      factionStandDown: true,
      testimonySummary: '沈孤鸿作证当年北道确被镇抚司军令死封，阻断流民求生之路',
      epilogueLine: '沈孤鸿于霜骨绝壁收剑封崖，作证当年北道被军令封锁之实',
    }),
  }),

  yantuo: Object.freeze({
    id: 'yantuo',
    name: '严拓',
    title: '镇关铁壁',
    faction: 'east',
    rewardClaimFact: 'reward_claimed_boss_yantuo',
    mercyRequiredFacts: Object.freeze([]),
    guaranteedRewards: Object.freeze({
      ironShards: 1,
      inscriptionId: 'tassel_ember',
      abilities: Object.freeze([]),
      bladeScarId: 'skill_shatter_guard',
      gourdCapDelta: 1,
      facts: Object.freeze(['skill_shatter_guard']),
    }),
    slainFallbackPickup: Object.freeze({
      id: 'pickup_yantuo_iron_box',
      label: '关防铁匣',
      grantsGuaranteedRewards: true,
    }),
    allyWorldEffects: Object.freeze({
      citadelShieldWallRemoved: true,
      factionStandDown: true,
      testimonySummary: '严拓呈上铁闸关防运单，作证赈粮入关后的异常拨运去向',
      epilogueLine: '严拓撤去门楼盾阵并呈交关防运单，铁闸关不再为权奸所闭',
    }),
  }),
});

export function createInitialBossStates() {
  return {
    pei: BOSS_STATES.UNDEFEATED,
    chiwei: BOSS_STATES.UNDEFEATED,
    shen: BOSS_STATES.UNDEFEATED,
    yantuo: BOSS_STATES.UNDEFEATED,
    xiewujiu: BOSS_STATES.UNDEFEATED,
    liuqinglan: BOSS_STATES.UNDEFEATED,
    chile_windlord: BOSS_STATES.UNDEFEATED,
    thunder_lord: BOSS_STATES.UNDEFEATED,
  };
}

export function normalizeBossStates(raw) {
  const base = createInitialBossStates();
  if (!raw || typeof raw !== 'object') return base;
  for (const id of REGIONAL_BOSS_IDS) {
    if (VALID_REGIONAL_STATES.has(raw[id])) {
      base[id] = raw[id];
    }
  }
  if (VALID_XIEWUJIU_STATES.has(raw.xiewujiu)) {
    base.xiewujiu = raw.xiewujiu;
  }
  return base;
}

/** 统一读取事实（兼容 worldFacts 实例或普通对象） */
function hasFact(facts, key) {
  if (!facts) return false;
  if (typeof facts.has === 'function') return Boolean(facts.has(key));
  return Boolean(facts[key]);
}

function setFact(facts, key, value = true) {
  if (!facts) return;
  if (typeof facts.set === 'function') facts.set(key, value);
  else facts[key] = value;
}

/**
 * 判定首领败阵时是否具备“留命/质问结盟”选项：
 * - 裴骁：必须同时读过孤台本地悬赏榜（read_bounty）与破山古庙值夜簿（read_temple_watchlog），不限顺序，绝不依赖外域线索；
 * - 赤苇/沈孤鸿/严拓：击败后均可选择收刀结盟或直接斩杀。
 */
export function canSpareRegionalBoss(bossId, facts, bossStates = null) {
  const spec = REGIONAL_BOSS_SPECS[bossId];
  if (!spec) return false;
  if (bossStates && bossStates[bossId] && bossStates[bossId] !== BOSS_STATES.UNDEFEATED) {
    return false;
  }
  return spec.mercyRequiredFacts.every((k) => hasFact(facts, k));
}

/**
 * 结算区域首领战果（幂等：已结算过的首领不能被覆盖改写，保底成长绝不重复发放）。
 * @returns {{ changed: boolean, bossId: string, state: string, grantedRewards: object|null, factionStandDown: boolean, worldEffects: object }}
 */
export function resolveRegionalBossOutcome({
  bossId,
  outcome, // 'slain' | 'spared_allied'
  bossStates,
  facts,
}) {
  const spec = REGIONAL_BOSS_SPECS[bossId];
  if (!spec) {
    throw new Error(`Unknown regional bossId: ${bossId}`);
  }
  if (outcome !== BOSS_STATES.SLAIN && outcome !== BOSS_STATES.SPARED_ALLIED) {
    throw new Error(`Invalid regional boss outcome: ${outcome}`);
  }

  const current = bossStates[bossId] || BOSS_STATES.UNDEFEATED;
  if (current !== BOSS_STATES.UNDEFEATED) {
    return {
      changed: false,
      bossId,
      state: current,
      grantedRewards: null,
      factionStandDown: false,
      worldEffects: {},
    };
  }

  if (outcome === BOSS_STATES.SPARED_ALLIED && !canSpareRegionalBoss(bossId, facts, bossStates)) {
    throw new Error(`Boss ${bossId} is not eligible for spared_allied under current facts`);
  }

  bossStates[bossId] = outcome;

  // 兼容旧版或关联事实标记
  if (bossId === 'pei') {
    setFact(facts, 'boss_defeated', true);
    setFact(facts, 'boss_spared', outcome === BOSS_STATES.SPARED_ALLIED);
    setFact(facts, 'has_iron_decree', true);
    setFact(facts, 'plateau_unlocked', true);
  } else if (bossId === 'chiwei') {
    setFact(facts, 'boss_chiwei_defeated', true);
  } else if (bossId === 'shen') {
    setFact(facts, 'boss_shen_defeated', true);
    if (outcome === BOSS_STATES.SPARED_ALLIED) {
      setFact(facts, 'dropped_cliff_zipline', true);
    }
  } else if (bossId === 'yantuo') {
    setFact(facts, 'boss_yantuo_defeated', true);
    setFact(facts, 'east_iron_gate_open', true);
  }

  // 保底成长按首次解决发放一次（绝不因读档或重进重复发奖）
  let grantedRewards = null;
  if (!hasFact(facts, spec.rewardClaimFact)) {
    setFact(facts, spec.rewardClaimFact, true);
    for (const fk of spec.guaranteedRewards.facts) {
      setFact(facts, fk, true);
    }
    grantedRewards = {
      ...spec.guaranteedRewards,
      source: outcome === BOSS_STATES.SLAIN && spec.slainFallbackPickup
        ? spec.slainFallbackPickup.id
        : `boss_${bossId}`,
    };
  }

  const isAlly = outcome === BOSS_STATES.SPARED_ALLIED;
  const factionStandDown = bossId === 'pei' ? true : isAlly;

  return {
    changed: true,
    bossId,
    state: outcome,
    grantedRewards,
    factionStandDown,
    worldEffects: isAlly ? { ...spec.allyWorldEffects } : {},
  };
}

/** 仅统计不同的、存活且已结盟的区域首领（老陈支线不计入此计数） */
export function getAlliedRegionalBosses(bossStates) {
  const norm = normalizeBossStates(bossStates);
  return REGIONAL_BOSS_IDS.filter((id) => norm[id] === BOSS_STATES.SPARED_ALLIED);
}

/** 操作分洪闸前置校验：必须赤苇娘子存活结盟 */
export function canExecuteCanalFlood(bossStates, facts) {
  const norm = normalizeBossStates(bossStates);
  return norm.chiwei === BOSS_STATES.SPARED_ALLIED && !hasFact(facts, 'canal_flood_executed');
}

export function executeCanalFlood(bossStates, facts) {
  const norm = normalizeBossStates(bossStates);
  if (norm.chiwei !== BOSS_STATES.SPARED_ALLIED) {
    return { ok: false, reason: 'chiwei_not_allied' };
  }
  if (hasFact(facts, 'canal_flood_executed')) {
    return { ok: false, reason: 'already_flooded' };
  }
  setFact(facts, 'canal_flood_executed', true);
  return { ok: true, reason: null };
}

/** 操作南暗渠检修闸：不依赖赤苇结盟，可潜行绕过或击败后开启双向通路 */
export function openCanalMaintenanceGate(facts) {
  if (hasFact(facts, 'canal_maintenance_gate_open')) {
    return { changed: false };
  }
  setFact(facts, 'canal_maintenance_gate_open', true);
  return { changed: true };
}

/**
 * 统一判定全域关键关口、三路入城与反向接近权限（单一真源）：
 * - 任意入口进城均可在终战前撤回外域；
 * - 反向接近未开放的城门、水门或北崖长索时，严格沿用各自开通条件。
 */
export function evaluateRouteAccess(bossStates, facts) {
  const norm = normalizeBossStates(bossStates);
  const hasIronDecree = hasFact(facts, 'has_iron_decree') || norm.pei !== BOSS_STATES.UNDEFEATED;

  const eastGateOpen = norm.yantuo === BOSS_STATES.SLAIN || norm.yantuo === BOSS_STATES.SPARED_ALLIED;
  const southMaintenanceGateOpen = hasFact(facts, 'canal_maintenance_gate_open');
  const northZiplineOpen = norm.shen === BOSS_STATES.SPARED_ALLIED;
  const northZiplinePermanentlyLost = norm.shen === BOSS_STATES.SLAIN;

  // 东北雪麓公共坡道始终可连通北域雪岭 <-> 东线铁闸关西侧，与总坛北翼以 L3 绝壁物理隔绝
  const neFoothillToEastOpen = hasIronDecree;

  const citadelEntrancesOpen = [];
  if (eastGateOpen) citadelEntrancesOpen.push('east_gate');
  if (southMaintenanceGateOpen) citadelEntrancesOpen.push('south_watergate');
  if (northZiplineOpen) citadelEntrancesOpen.push('north_zipline');

  return {
    plateauExits: {
      eastDrawbridge: hasIronDecree,
      westRappel: hasIronDecree,
      northRappel: hasIronDecree,
      southRappel: hasIronDecree,
    },
    routes: {
      eastGate: {
        open: eastGateOpen,
        bidirectional: eastGateOpen,
        reverseCheckFollowsSameRule: true,
        requiredCondition: 'resolve_yantuo_slain_or_allied',
      },
      southWatergate: {
        open: southMaintenanceGateOpen,
        bidirectional: southMaintenanceGateOpen,
        reverseCheckFollowsSameRule: true,
        requiredCondition: 'open_canal_maintenance_gate',
      },
      northZipline: {
        open: northZiplineOpen,
        bidirectional: northZiplineOpen,
        permanentlyLost: northZiplinePermanentlyLost,
        reverseCheckFollowsSameRule: true,
        requiredCondition: 'ally_shen_guhong',
      },
      neFoothillToEast: {
        open: neFoothillToEastOpen,
        bidirectional: neFoothillToEastOpen,
        connectsToCitadelNorthWing: false, // L3 绝壁物理隔离总坛北翼
      },
    },
    citadelEntrancesOpen,
    canEnterCitadel: citadelEntrancesOpen.length > 0,
    canWithdrawBeforeFinale: (norm.xiewujiu === BOSS_STATES.UNDEFEATED) && citadelEntrancesOpen.length > 0,
    canFastTravel: hasIronDecree,
  };
}
