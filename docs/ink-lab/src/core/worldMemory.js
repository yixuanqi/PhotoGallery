// Step 8 多区域世界持久化模块：兼容 v1 存记无缝迁移，支持多区域歇脚点、已探疆域与分域状态落盘

export const WORLD_MEMORY_KEY = 'ink_lab.world_memory.v1';
export const WORLD_MEMORY_VERSION = 3;

export const REST_POINTS = {
  campfire: {
    id: 'campfire',
    regionId: '0,0',
    label: '西口篝火',
    spawnX: 318,
    spawnY: 506,
    faceSign: 1,
  },
  tea_shed: {
    id: 'tea_shed',
    regionId: '0,0',
    label: '废茶棚',
    spawnX: 696,
    spawnY: 590,
    faceSign: 1,
  },
  north_camp: {
    id: 'north_camp',
    regionId: '0,-1',
    label: '残碑篝火',
    spawnX: 642,
    spawnY: -285,
    faceSign: 1,
  },
  east_camp: {
    id: 'east_camp',
    regionId: '1,0',
    label: '东关营火',
    spawnX: 2805,
    spawnY: 505,
    faceSign: 1,
  },
  canal_camp: {
    id: 'canal_camp',
    regionId: '0,2',
    label: '暗渠营火',
    spawnX: 355,
    spawnY: 2158,
    faceSign: 1,
  },
  cliff_camp: {
    id: 'cliff_camp',
    regionId: '0,-2',
    label: '霜崖篝火',
    spawnX: 365,
    spawnY: -1245,
    faceSign: 1,
  },
  burnt_camp: {
    id: 'burnt_camp',
    regionId: '2,0',
    label: '荒营营火',
    spawnX: 4118,
    spawnY: 512,
    faceSign: 1,
  },
  citadel_camp: {
    id: 'citadel_camp',
    regionId: '4,0',
    label: '总坛外阶营火',
    spawnX: 6455,
    spawnY: 510,
    faceSign: 1,
  },
};

const VALID_TIME_IDS = new Set(['dusk', 'wind', 'night']);
const VALID_GUARD_KEYS = ['raider', 'spearman', 'archer'];
const VALID_WINE_IDS = ['wine_1', 'wine_2', 'wine_3'];
const KNOWN_REGIONS = new Set(['0,0', '0,-1', '0,1', '-1,0', '1,0', '0,2', '1,2', '0,-2', '1,-2', '2,0', '3,0', '4,0']);

function getSafeStorage() {
  try {
    if (typeof window === 'undefined' || !('localStorage' in window)) {
      return { ok: false, storage: null, reason: 'unavailable' };
    }
    const st = window.localStorage;
    if (!st || typeof st.getItem !== 'function' || typeof st.setItem !== 'function' || typeof st.removeItem !== 'function') {
      return { ok: false, storage: null, reason: 'unavailable' };
    }
    st.getItem(WORLD_MEMORY_KEY);
    return { ok: true, storage: st, reason: null };
  } catch {
    return { ok: false, storage: null, reason: 'blocked' };
  }
}

export function isStorageAvailable() {
  return getSafeStorage().ok;
}

function sanitizeRegionStates(rawMap) {
  const out = {};
  if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) return out;
  for (const [rid, st] of Object.entries(rawMap)) {
    if (!KNOWN_REGIONS.has(rid) || !st || typeof st !== 'object') continue;
    const cleanArr = (arr, limit = 16) => (Array.isArray(arr)
      ? arr.filter((x) => typeof x === 'string' && x.length <= 48).slice(0, limit)
      : []);
    out[rid] = {
      deadEnemies: cleanArr(st.deadEnemies, 16),
      brokenJars: cleanArr(st.brokenJars, 16),
      collapsedPillars: cleanArr(st.collapsedPillars, 28),
      readRelics: cleanArr(st.readRelics, 16),
    };
  }
  return out;
}

/** 构造规范化多区域存档快照 */
function sanitizeWorldFacts(rawFacts) {
  const out = {};
  if (!rawFacts || typeof rawFacts !== 'object' || Array.isArray(rawFacts)) return out;
  let count = 0;
  for (const [k, v] of Object.entries(rawFacts)) {
    if (count >= 160) break;
    if (typeof k !== 'string' || k.length > 48) continue;
    if (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && v.length <= 64)) {
      out[k] = v;
      count += 1;
    }
  }
  return out;
}

export function createWorldMemorySnapshot({
  restPointId,
  currentRegion = '0,0',
  visitedRegions = ['0,0'],
  regionStates = {},
  worldFacts = {},
  heroBuild = null,
  stage,
  hero,
  guards,
  boss,
  storyFlags = null,
  hubWineJarsIntact = null,
}) {
  const rp = REST_POINTS[restPointId];
  if (!rp) return null;
  const sf = storyFlags || stage.storyFlags || {};
  const bossDead = Boolean(sf.bossDefeated || (boss && boss.animState === 'dead'));
  const beaconProp = stage && stage.props ? stage.props.find((p) => p.type === 'beacon') : null;
  const beaconLit = Boolean(bossDead || (beaconProp && beaconProp.lit));

  const guardMap = {};
  for (const key of VALID_GUARD_KEYS) {
    const g = guards ? guards[key] : null;
    if (g && typeof g.alive === 'boolean') {
      guardMap[key] = {
        alive: g.alive,
        standDown: Boolean(g.alive && (bossDead || g.standDown)),
        standDownRemarked: Boolean(g.alive && g.standDownRemarked),
      };
    } else {
      const alive = g ? g.animState !== 'dead' : true;
      guardMap[key] = {
        alive,
        standDown: Boolean(alive && (bossDead || (g && g.standDown))),
        standDownRemarked: Boolean(alive && g && g.standDownRemarked),
      };
    }
  }

  const wineJarsIntact = {};
  for (const wid of VALID_WINE_IDS) {
    if (hubWineJarsIntact && typeof hubWineJarsIntact[wid] === 'boolean') {
      wineJarsIntact[wid] = hubWineJarsIntact[wid];
    } else {
      const pr = stage && stage.props ? stage.props.find((p) => p.type === 'wine_jar' && p.id === wid) : null;
      wineJarsIntact[wid] = pr ? Boolean(pr.intact) : true;
    }
  }

  const readRelics = Array.isArray(stage && stage.relics)
    ? stage.relics.filter((r) => r && r.read && typeof r.id === 'string').map((r) => r.id)
    : [];

  const maxHp = Math.max(1, Math.round(Number(hero.maxHp) || 100));
  const hp = Math.max(1, Math.min(maxHp, Math.round(Number(hero.hp) || maxHp)));
  const gourds = Math.max(0, Math.min(4, Math.round(Number(hero.gourds) || 0)));
  const talkedTeaNpc = Boolean(sf.talkedTeaNpc || sf.teaGifted);

  const visitedArr = Array.from(new Set([
    '0,0',
    rp.regionId || '0,0',
    ...(Array.isArray(visitedRegions) ? visitedRegions : Array.from(visitedRegions || [])),
  ])).filter((id) => KNOWN_REGIONS.has(id));

  return {
    version: WORLD_MEMORY_VERSION,
    savedAt: Date.now(),
    restPoint: restPointId,
    currentRegion: KNOWN_REGIONS.has(rp.regionId) ? rp.regionId : (KNOWN_REGIONS.has(currentRegion) ? currentRegion : '0,0'),
    visitedRegions: visitedArr,
    regionStates: sanitizeRegionStates(regionStates),
    worldFacts: sanitizeWorldFacts(worldFacts),
    heroBuild: heroBuild && typeof heroBuild === 'object' ? heroBuild : null,
    timeId: VALID_TIME_IDS.has(stage.timeId) ? stage.timeId : 'dusk',
    hero: { hp, maxHp, gourds },
    world: {
      reachedMainNode: Boolean(sf.reachedMainNode || bossDead),
      usedSidePath: Boolean(sf.usedSidePath),
      readBounty: Boolean(sf.readBounty),
      bossDefeated: bossDead,
      beaconLit,
      talkedTeaNpc,
      teaGifted: Boolean(sf.teaGifted),
      afterlightLit: Boolean(bossDead && sf.afterlightLit),
    },
    guards: guardMap,
    boss: { alive: !bossDead },
    wineJarsIntact,
    readRelics,
  };
}

/** 严格校验与一致性规整：同时支持 v1 自动无缝迁移与 v2 多区域格式 */
export function validateWorldMemory(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { status: 'corrupt', data: null };
  }
  if (typeof raw.version !== 'number' || !Number.isInteger(raw.version)) {
    return { status: 'corrupt', data: null };
  }
  if (raw.version !== 1 && raw.version !== 2 && raw.version !== WORLD_MEMORY_VERSION) {
    return { status: 'unsupported_version', data: null };
  }
  if (typeof raw.restPoint !== 'string' || !REST_POINTS[raw.restPoint]) {
    return { status: 'corrupt', data: null };
  }
  if (typeof raw.timeId !== 'string' || !VALID_TIME_IDS.has(raw.timeId)) {
    return { status: 'corrupt', data: null };
  }
  if (!raw.hero || typeof raw.hero !== 'object' || !raw.world || typeof raw.world !== 'object' || !raw.guards || typeof raw.guards !== 'object' || !raw.boss || typeof raw.boss !== 'object') {
    return { status: 'corrupt', data: null };
  }

  const maxHp = Number(raw.hero.maxHp);
  const hp = Number(raw.hero.hp);
  const gourds = Number(raw.hero.gourds);
  if (!Number.isFinite(maxHp) || maxHp < 1 || maxHp > 999 || !Number.isFinite(hp) || hp < 1 || hp > maxHp || !Number.isFinite(gourds) || gourds < 0 || gourds > 4) {
    return { status: 'corrupt', data: null };
  }

  for (const field of ['reachedMainNode', 'usedSidePath', 'readBounty', 'bossDefeated', 'beaconLit', 'talkedTeaNpc', 'teaGifted']) {
    if (typeof raw.world[field] !== 'boolean') {
      return { status: 'corrupt', data: null };
    }
  }
  if (raw.world.afterlightLit !== undefined && typeof raw.world.afterlightLit !== 'boolean') {
    return { status: 'corrupt', data: null };
  }
  if (typeof raw.boss.alive !== 'boolean') {
    return { status: 'corrupt', data: null };
  }

  const bossDefeated = Boolean(raw.world.bossDefeated || !raw.boss.alive);
  const guards = {};
  for (const key of VALID_GUARD_KEYS) {
    const g = raw.guards[key];
    if (!g || typeof g !== 'object' || typeof g.alive !== 'boolean') {
      return { status: 'corrupt', data: null };
    }
    const alive = g.alive;
    guards[key] = {
      alive,
      standDown: Boolean(alive && (bossDefeated || g.standDown)),
      standDownRemarked: Boolean(alive && g.standDownRemarked),
    };
  }

  const wineJarsIntact = {};
  for (const wid of VALID_WINE_IDS) {
    if (raw.wineJarsIntact && typeof raw.wineJarsIntact === 'object' && typeof raw.wineJarsIntact[wid] === 'boolean') {
      wineJarsIntact[wid] = raw.wineJarsIntact[wid];
    } else {
      wineJarsIntact[wid] = true;
    }
  }

  const readRelics = Array.isArray(raw.readRelics)
    ? raw.readRelics.filter((x) => typeof x === 'string' && x.length <= 48).slice(0, 12)
    : [];

  const rp = REST_POINTS[raw.restPoint];
  const currentRegion = (typeof raw.currentRegion === 'string' && KNOWN_REGIONS.has(raw.currentRegion))
    ? raw.currentRegion
    : (rp.regionId || '0,0');

  const rawVisited = Array.isArray(raw.visitedRegions) ? raw.visitedRegions : ['0,0'];
  const visitedRegions = Array.from(new Set(['0,0', currentRegion, ...rawVisited])).filter((id) => KNOWN_REGIONS.has(id));
  const regionStates = sanitizeRegionStates(raw.regionStates);

  return {
    status: 'ok',
    data: {
      version: WORLD_MEMORY_VERSION,
      savedAt: typeof raw.savedAt === 'number' && Number.isFinite(raw.savedAt) ? raw.savedAt : 0,
      restPoint: raw.restPoint,
      currentRegion,
      visitedRegions,
      regionStates,
      worldFacts: sanitizeWorldFacts(raw.worldFacts),
      heroBuild: raw.heroBuild && typeof raw.heroBuild === 'object' ? raw.heroBuild : null,
      timeId: raw.timeId,
      hero: {
        hp: Math.round(hp),
        maxHp: Math.round(maxHp),
        gourds: Math.round(gourds),
      },
      world: {
        reachedMainNode: Boolean(raw.world.reachedMainNode || bossDefeated),
        usedSidePath: Boolean(raw.world.usedSidePath),
        readBounty: Boolean(raw.world.readBounty),
        bossDefeated,
        beaconLit: Boolean(bossDefeated),
        talkedTeaNpc: Boolean(raw.world.talkedTeaNpc || raw.world.teaGifted),
        teaGifted: Boolean(raw.world.teaGifted),
        afterlightLit: Boolean(bossDefeated && raw.world.afterlightLit),
      },
      guards,
      boss: { alive: !bossDeadValue(bossDefeated) },
      wineJarsIntact,
      readRelics,
    },
  };
}

function bossDeadValue(b) { return Boolean(b); }

export function loadWorldMemory() {
  const probe = getSafeStorage();
  if (!probe.ok) return { status: 'unavailable', data: null };
  let rawStr = null;
  try {
    rawStr = probe.storage.getItem(WORLD_MEMORY_KEY);
  } catch {
    return { status: 'unavailable', data: null };
  }
  if (rawStr == null || rawStr === '') {
    return { status: 'empty', data: null };
  }
  let parsed;
  try {
    parsed = JSON.parse(rawStr);
  } catch {
    return { status: 'corrupt', data: null };
  }
  return validateWorldMemory(parsed);
}

export function saveWorldMemory(snapshot) {
  const check = validateWorldMemory(snapshot);
  if (check.status !== 'ok' || !check.data) {
    return { ok: false, reason: 'invalid_snapshot', data: null };
  }
  const probe = getSafeStorage();
  if (!probe.ok) {
    return { ok: false, reason: probe.reason || 'blocked', data: null };
  }
  try {
    const encoded = JSON.stringify(check.data);
    probe.storage.setItem(WORLD_MEMORY_KEY, encoded);
    const readback = probe.storage.getItem(WORLD_MEMORY_KEY);
    if (readback !== encoded) {
      return { ok: false, reason: 'verify_failed', data: null };
    }
    return { ok: true, reason: null, data: check.data };
  } catch {
    return { ok: false, reason: 'blocked', data: null };
  }
}

export function clearWorldMemory() {
  const probe = getSafeStorage();
  if (!probe.ok) return { ok: false, reason: probe.reason || 'blocked' };
  try {
    probe.storage.removeItem(WORLD_MEMORY_KEY);
    return { ok: true, reason: null };
  } catch {
    return { ok: false, reason: 'blocked' };
  }
}

const TIME_LABELS = { dusk: '暮沙残阳', wind: '苍昼朔风', night: '血月孤夜' };

export function formatMemorySummary(data) {
  if (!data) return '';
  const rp = REST_POINTS[data.restPoint];
  const aliveGuards = VALID_GUARD_KEYS.filter((k) => data.guards[k] && data.guards[k].alive).length;
  const wf = data.worldFacts || {};
  let bossTxt;
  if (wf.true_ending_unlocked) bossTxt = '悬墨归心·沉沙雪冤';
  else if (wf.boss_xiewujiu_defeated) bossTxt = '总坛烽灭·孤刀断仇';
  else if (wf.boss_yantuo_defeated) bossTxt = '铁闸既破·直指总坛';
  else if (wf.boss_shen_defeated || wf.boss_chiwei_defeated) bossTxt = '四方已动·旧案渐明';
  else if (data.world.bossDefeated) bossTxt = wf.boss_spared ? '折印留锋·狼烟已起' : '裴骁已败·狼烟已起';
  else if (data.world.reachedMainNode) bossTxt = '已抵东门';
  else bossTxt = '古道初行';
  const timeTxt = TIME_LABELS[data.timeId] || '暮沙残阳';
  const lampTxt = data.world.afterlightLit ? ' · 棚灯已明' : '';
  const visCount = Array.isArray(data.visitedRegions) ? data.visitedRegions.length : 1;
  return `${rp ? rp.label : '歇脚点'} · ${timeTxt} · 已探 ${visCount}/12 域 · ${bossTxt}${lampTxt} · 院卫存 ${aliveGuards}/3 · 气血 ${data.hero.hp} · 葫芦 ×${data.hero.gourds}`;
}
