// v4 存档、独立营火传送规则与 v3 旧档归档迁移
// 纯逻辑、支持浏览器 localStorage 与 Node.js 注入式存储测试；绝不触碰 ink_lab.settings.v1。

import {
  BOSS_STATES,
  VALID_REGIONAL_STATES,
  createInitialBossStates,
  normalizeBossStates,
} from '../narrative/bossStateMachine.js';
import { sanitizeEvidenceSources } from '../narrative/endingResolver.js';
import { sanitizeDiscoveredCompendium } from './compendiumCatalog.js';
import { sanitizeMapFogData } from '../world/mapFogSystem.js';

export const SAVE_VERSION_V4 = 4;
export const SAVE_KEY_V4 = 'ink_lab.world_memory.v4';
export const SAVE_BACKUP_KEY_V4 = 'ink_lab.world_memory.v4_backup';
export const LEGACY_SAVE_KEY_V3 = 'ink_lab.world_memory.v1';
export const LEGACY_ARCHIVE_KEY_V3 = 'ink_lab.world_memory.v3_archive';
export const PRESERVED_SETTINGS_KEY = 'ink_lab.settings.v1';
export const V3_ARCHIVE_NOTICE = '山河重绘 · 旧版残卷已归档，请开启新章';

export const DEFAULT_CAMPFIRE_ID = 'camp_plateau_west';

/** 营火 ID 跨版本稳定，扩展地图时只新增独立条目。 */
export const CAMPFIRE_DEFS = Object.freeze({
  camp_plateau_west: Object.freeze({
    id: 'camp_plateau_west',
    regionId: 'plateau',
    label: '丹霞孤台 · 西口篝火',
    x: 9850,
    y: 9650,
    spawnX: 9810,
    spawnY: 9675,
    faceSign: 1,
  }),
  camp_plateau_east: Object.freeze({
    id: 'camp_plateau_east',
    regionId: 'plateau',
    label: '丹霞孤台 · 演武外营火',
    x: 13050,
    y: 9450,
    spawnX: 13010,
    spawnY: 9475,
    faceSign: 1,
  }),
  camp_west_charcoal: Object.freeze({
    id: 'camp_west_charcoal',
    regionId: 'west_pass',
    label: '西风沙口 · 炭窟外篝火',
    x: 4550,
    y: 9550,
    spawnX: 4510,
    spawnY: 9575,
    faceSign: 1,
  }),
  camp_nw_headwater: Object.freeze({
    id: 'camp_nw_headwater',
    regionId: 'nw_transition',
    label: '西北河源 · 渡口残火',
    x: 3650,
    y: 6150,
    spawnX: 3610,
    spawnY: 6175,
    faceSign: 1,
  }),
  camp_north_steles: Object.freeze({
    id: 'camp_north_steles',
    regionId: 'north_snow',
    label: '北荒残碑林 · 残碑营火',
    x: 11800,
    y: 5900,
    spawnX: 11760,
    spawnY: 5925,
    faceSign: 1,
  }),
  camp_frost_cliff: Object.freeze({
    id: 'camp_frost_cliff',
    regionId: 'north_snow',
    label: '霜骨绝壁 · 避风雪火',
    x: 15900,
    y: 3550,
    spawnX: 15860,
    spawnY: 3575,
    faceSign: 1,
  }),
  camp_sword_tomb: Object.freeze({
    id: 'camp_sword_tomb',
    regionId: 'north_snow',
    label: '绝壁剑冢 · 断碑雪火',
    x: 21400,
    y: 3850,
    spawnX: 21360,
    spawnY: 3875,
    faceSign: 1,
  }),
  camp_river_shoal: Object.freeze({
    id: 'camp_river_shoal',
    regionId: 'south_river',
    label: '干涸古河床 · 沙洲炊烟',
    x: 11400,
    y: 13600,
    spawnX: 11360,
    spawnY: 13625,
    faceSign: 1,
  }),
  camp_canal_outer: Object.freeze({
    id: 'camp_canal_outer',
    regionId: 'south_river',
    label: '枯河暗渠 · 水闸外营火',
    x: 18520,
    y: 15260,
    spawnX: 18480,
    spawnY: 15285,
    faceSign: 1,
  }),
  camp_burnt_camp: Object.freeze({
    id: 'camp_burnt_camp',
    regionId: 'east_road',
    label: '焚粮荒营 · 焦土营火',
    x: 20200,
    y: 9500,
    spawnX: 20160,
    spawnY: 9525,
    faceSign: 1,
  }),
  camp_citadel_stairs: Object.freeze({
    id: 'camp_citadel_stairs',
    regionId: 'citadel',
    label: '凉州总坛 · 玄阶外营火',
    x: 25400,
    y: 9600,
    spawnX: 25360,
    spawnY: 9625,
    faceSign: 1,
  }),
  camp_citadel_inner: Object.freeze({
    id: 'camp_citadel_inner',
    regionId: 'citadel',
    label: '凉州总坛 · 偏院残火',
    x: 27450,
    y: 9650,
    spawnX: 27410,
    spawnY: 9675,
    faceSign: 1,
  }),
  camp_rainforest_pool: Object.freeze({
    id: 'camp_rainforest_pool',
    regionId: 'rainforest',
    label: '瀑源水杉谷 · 根泉营火',
    x: 34560,
    y: 19860,
    spawnX: 34520,
    spawnY: 19885,
    faceSign: 1,
  }),
  camp_rainforest_lagoon: Object.freeze({
    id: 'camp_rainforest_lagoon',
    regionId: 'rainforest',
    label: '擎天母木心 · 建木根火',
    x: 40600,
    y: 23600,
    spawnX: 40560,
    spawnY: 23625,
    faceSign: 1,
  }),
  camp_grassland_relay: Object.freeze({
    id: 'camp_grassland_relay',
    regionId: 'grassland',
    label: '牧野长风驿 · 驿南营火',
    x: 15580,
    y: 25120,
    spawnX: 15540,
    spawnY: 25145,
    faceSign: 1,
  }),
  camp_grassland_ford: Object.freeze({
    id: 'camp_grassland_ford',
    regionId: 'grassland',
    label: '弯河芦苇渡 · 渡北营火',
    x: 17545,
    y: 26285,
    spawnX: 17505,
    spawnY: 26310,
    faceSign: 1,
  }),
  camp_grassland_fort: Object.freeze({
    id: 'camp_grassland_fort',
    regionId: 'grassland',
    label: '残旗古牧垒 · 垒西营火',
    x: 21560,
    y: 24180,
    spawnX: 21520,
    spawnY: 24205,
    faceSign: 1,
  }),
  camp_grassland_megalith: Object.freeze({
    id: 'camp_grassland_megalith',
    regionId: 'grassland',
    label: '古牧巨石阵 · 坛北营火',
    x: 17150,
    y: 28880,
    spawnX: 17115,
    spawnY: 28905,
    faceSign: 1,
  }),
  camp_thunder_temple: Object.freeze({
    id: 'camp_thunder_temple',
    regionId: 'thunder_plateau',
    label: '引雷古庙 · 庙南营火',
    x: 38895,
    y: 7035,
    spawnX: 38855,
    spawnY: 7060,
    faceSign: 1,
  }),
  camp_thunder_rift: Object.freeze({
    id: 'camp_thunder_rift',
    regionId: 'thunder_plateau',
    label: '磁矿裂谷 · 谷西营火',
    x: 43340,
    y: 8420,
    spawnX: 43305,
    spawnY: 8445,
    faceSign: 1,
  }),
  camp_thunder_sanctum: Object.freeze({
    id: 'camp_thunder_sanctum',
    regionId: 'thunder_plateau',
    label: '天穹雷坛 · 坛西营火',
    x: 45640,
    y: 11660,
    spawnX: 45605,
    spawnY: 11685,
    faceSign: 1,
  }),
});

export const CAMPFIRE_IDS = Object.freeze(Object.keys(CAMPFIRE_DEFS));
const VALID_CAMPFIRE_SET = new Set(CAMPFIRE_IDS);
const VALID_TIME_IDS = new Set(['dusk', 'wind', 'night', 'dawn']);
const VALID_ENDING_CHOICES = new Set([null, 'slay', 'expose']);

function resolveStorage(storage = null) {
  if (storage && typeof storage.getItem === 'function' && typeof storage.setItem === 'function') {
    return { ok: true, storage };
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.getItem(SAVE_KEY_V4);
      return { ok: true, storage: window.localStorage };
    }
  } catch {
    return { ok: false, storage: null };
  }
  return { ok: false, storage: null };
}

function sanitizeFacts(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  let count = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (count >= 256) break;
    if (typeof k !== 'string' || !k || k.length > 64) continue;
    if (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && v.length <= 96)) {
      out[k] = v;
      count += 1;
    }
  }
  return out;
}

function sanitizeEntityDiffs(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  let count = 0;
  for (const [id, entry] of Object.entries(raw)) {
    if (count >= 1024) break;
    if (typeof id !== 'string' || !id || id.length > 64) continue;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const clean = {};
    for (const flag of ['dead', 'standDown', 'looted', 'collapsed', 'broken', 'opened', 'lit', 'read']) {
      if (typeof entry[flag] === 'boolean') clean[flag] = entry[flag];
    }
    if (typeof entry.state === 'string' && entry.state.length <= 32) {
      clean.state = entry.state;
    }
    if (Object.keys(clean).length > 0) {
      out[id] = clean;
      count += 1;
    }
  }
  return out;
}

function sanitizeLitCampfires(rawList, lastCampfireId) {
  const set = new Set();
  if (Array.isArray(rawList)) {
    for (const id of rawList) {
      if (typeof id === 'string' && VALID_CAMPFIRE_SET.has(id)) {
        set.add(id);
      }
    }
  }
  // 玩家最后歇脚的营火一定已亲手点亮；绝不自动补亮同区域其它营火
  if (VALID_CAMPFIRE_SET.has(lastCampfireId)) {
    set.add(lastCampfireId);
  }
  return CAMPFIRE_IDS.filter((id) => set.has(id));
}

/** 仅点亮指定营火 ID，绝不代为点亮同区域其它营火 */
export function lightCampfire(litCampfires, campId) {
  if (!VALID_CAMPFIRE_SET.has(campId)) {
    throw new Error(`Unknown campfire ID: ${campId}`);
  }
  const set = new Set(Array.isArray(litCampfires) ? litCampfires : []);
  const isNew = !set.has(campId);
  set.add(campId);
  return {
    isNew,
    litCampfires: CAMPFIRE_IDS.filter((id) => set.has(id)),
  };
}

/** 计算当前营火可快速传送的目标列表：须持断驿铁令，且仅限已亲手点亮的其它营火 */
export function getFastTravelTargets({ litCampfires = [], currentCampId = null, bossStates = null, facts = null }) {
  const norm = normalizeBossStates(bossStates);
  const hasFact = (k) => (facts ? (typeof facts.has === 'function' ? Boolean(facts.has(k)) : Boolean(facts[k])) : false);
  const hasDecree = hasFact('has_iron_decree') || norm.pei !== BOSS_STATES.UNDEFEATED;
  if (!hasDecree) return [];
  const litSet = new Set(Array.isArray(litCampfires) ? litCampfires : []);
  return CAMPFIRE_IDS
    .filter((id) => litSet.has(id) && id !== currentCampId)
    .map((id) => CAMPFIRE_DEFS[id]);
}

// 主线只统计四位区域首领。额外首领单独存读，旧档若只记下战果事实也能恢复。
function savedBossStates(raw, facts) {
  const states = normalizeBossStates(raw);
  for (const [id, defeated] of [
    ['liuqinglan', 'boss_liuqinglan_defeated'],
    ['chile_windlord', 'boss_chile_defeated'],
    ['thunder_lord', 'boss_thunder_defeated'],
  ]) {
    const state = raw?.[id];
    if (VALID_REGIONAL_STATES.has(state) && state !== BOSS_STATES.UNDEFEATED) {
      states[id] = state;
    } else if (facts[defeated] === true) {
      states[id] = facts[id + '_spared'] === true ? BOSS_STATES.SPARED_ALLIED : BOSS_STATES.SLAIN;
    }
  }
  return states;
}

/** 构造规范化 v4 存档快照 */
export function createSaveSnapshotV4({
  lastCampfireId = DEFAULT_CAMPFIRE_ID,
  litCampfires = [DEFAULT_CAMPFIRE_ID],
  bossStates = createInitialBossStates(),
  evidenceSources = [],
  worldFacts = {},
  entityDiffs = {},
  hero = { hp: 100, maxHp: 100, gourds: 1 },
  heroBuild = null,
  discoveredCompendium = [],
  mapFog = null,
  timeId = 'dusk',
  endingChoice = null,
  savedAt = Date.now(),
} = {}) {
  const safeCamp = VALID_CAMPFIRE_SET.has(lastCampfireId) ? lastCampfireId : DEFAULT_CAMPFIRE_ID;
  const cleanFacts = sanitizeFacts(typeof worldFacts?.serialize === 'function' ? worldFacts.serialize() : worldFacts);
  const normBoss = savedBossStates(bossStates, cleanFacts);
  const cleanEvidence = sanitizeEvidenceSources(evidenceSources, cleanFacts);
  const cleanLit = sanitizeLitCampfires(litCampfires, safeCamp);
  const cleanDiffs = sanitizeEntityDiffs(entityDiffs);

  // 旧尾声把「昭雪」写成普通首领的 spared_allied，规范化时会退回未击败。
  // 只认已完成的明确选择，首领退场与玩家作出终局选择之间可能还有存档。
  if (cleanFacts.boss_xiewujiu_defeated === true && cleanFacts.ending_completed === true
    && (cleanFacts.ending_path === 'slay' || cleanFacts.ending_path === 'expose')) {
    endingChoice = cleanFacts.ending_path;
    normBoss.xiewujiu = endingChoice === 'expose' ? 'exposed' : BOSS_STATES.SLAIN;
  }
  const xiewujiuDone = normBoss.xiewujiu !== BOSS_STATES.UNDEFEATED || Boolean(cleanFacts.boss_xiewujiu_defeated);
  let safeTime = VALID_TIME_IDS.has(timeId) ? timeId : 'dusk';
  if (safeTime === 'dawn' && !xiewujiuDone) {
    safeTime = 'dusk';
  }

  const maxHp = Math.max(1, Math.min(999, Math.round(Number(hero?.maxHp) || 100)));
  const hp = Math.max(1, Math.min(maxHp, Math.round(Number(hero?.hp) || maxHp)));
  const gourds = Math.max(0, Math.min(4, Math.round(Number(hero?.gourds) || 0)));

  const safeEnding = VALID_ENDING_CHOICES.has(endingChoice) && xiewujiuDone ? endingChoice : null;

  return {
    version: SAVE_VERSION_V4,
    savedAt: Number.isFinite(Number(savedAt)) ? Number(savedAt) : Date.now(),
    lastCampfireId: safeCamp,
    litCampfires: cleanLit,
    bossStates: normBoss,
    evidenceSources: cleanEvidence,
    worldFacts: cleanFacts,
    entityDiffs: cleanDiffs,
    hero: { hp, maxHp, gourds },
    heroBuild: heroBuild && typeof heroBuild === 'object' ? JSON.parse(JSON.stringify(heroBuild)) : null,
    discoveredCompendium: sanitizeDiscoveredCompendium(discoveredCompendium),
    mapFog: sanitizeMapFogData(mapFog),
    timeId: safeTime,
    endingChoice: safeEnding,
  };
}

/** 严格校验 v4 存档结构，拒绝损坏、越界或非法版本号 */
export function validateSaveV4(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { status: 'corrupt', data: null };
  }
  if (typeof raw.version !== 'number' || !Number.isInteger(raw.version)) {
    return { status: 'corrupt', data: null };
  }
  if (raw.version !== SAVE_VERSION_V4) {
    return { status: 'unsupported_version', data: null };
  }
  if (typeof raw.lastCampfireId !== 'string' || !VALID_CAMPFIRE_SET.has(raw.lastCampfireId)) {
    return { status: 'corrupt', data: null };
  }
  if (!Array.isArray(raw.litCampfires) || raw.litCampfires.some(id => !VALID_CAMPFIRE_SET.has(id))) {
    return { status: 'corrupt', data: null };
  }
  if (!raw.bossStates || typeof raw.bossStates !== 'object' || Array.isArray(raw.bossStates)) {
    return { status: 'corrupt', data: null };
  }
  if (!Array.isArray(raw.evidenceSources)
    || (raw.discoveredCompendium !== undefined && !Array.isArray(raw.discoveredCompendium))) {
    return { status: 'corrupt', data: null };
  }
  for (const field of ['worldFacts', 'entityDiffs', 'heroBuild', 'mapFog']) {
    const value = raw[field];
    if (value != null && (typeof value !== 'object' || Array.isArray(value))) {
      return { status: 'corrupt', data: null };
    }
  }
  if (typeof raw.timeId !== 'string' || !VALID_TIME_IDS.has(raw.timeId)) {
    return { status: 'corrupt', data: null };
  }
  if (!raw.hero || typeof raw.hero !== 'object' || Array.isArray(raw.hero)) {
    return { status: 'corrupt', data: null };
  }
  const maxHp = Number(raw.hero.maxHp);
  const hp = Number(raw.hero.hp);
  const gourds = Number(raw.hero.gourds);
  if (!Number.isFinite(maxHp) || maxHp < 1 || maxHp > 999
    || !Number.isFinite(hp) || hp < 1 || hp > maxHp
    || !Number.isFinite(gourds) || gourds < 0 || gourds > 4) {
    return { status: 'corrupt', data: null };
  }

  return {
    status: 'ok',
    data: createSaveSnapshotV4(raw),
  };
}

/** 根据已校验的 v4 存档按地点 ID 定位安全出生点 */
export function resolveSafeSpawnForSave(saveData) {
  const id = saveData && VALID_CAMPFIRE_SET.has(saveData.lastCampfireId)
    ? saveData.lastCampfireId
    : DEFAULT_CAMPFIRE_ID;
  const def = CAMPFIRE_DEFS[id];
  return {
    campfireId: def.id,
    regionId: def.regionId,
    x: def.spawnX,
    y: def.spawnY,
    faceSign: def.faceSign,
  };
}

function parseStoredV4(raw) {
  try {
    return validateSaveV4(JSON.parse(raw));
  } catch {
    return { status: 'corrupt', data: null };
  }
}

// 普通存档保留首次备份。主动清除前另存不同的当前档，包含不可解析的原始字节。
// 新开一局不能自动从备份恢复，否则有意清除的存记会重新出现。
function backupBeforeChange(storage, raw, { clearing = false } = {}) {
  if (raw == null) return true;
  try {
    let key = SAVE_BACKUP_KEY_V4;
    let backup = storage.getItem(key);
    for (let i = 2; clearing && backup != null && backup !== raw; i++) {
      key = SAVE_BACKUP_KEY_V4 + '.' + i;
      backup = storage.getItem(key);
    }
    if (backup == null) {
      storage.setItem(key, raw);
      if (storage.getItem(key) !== raw) {
        storage.removeItem(key);
        return false;
      }
    }
    return storage.getItem(SAVE_KEY_V4) === raw;
  } catch {
    return false;
  }
}

export function clearWorldMemoryV4(storage = null) {
  const st = resolveStorage(storage);
  if (!st.ok) return { ok: false, reason: 'unavailable' };
  try {
    if (!backupBeforeChange(st.storage, st.storage.getItem(SAVE_KEY_V4), { clearing: true })) {
      return { ok: false, reason: 'backup_failed' };
    }
    st.storage.removeItem(SAVE_KEY_V4);
    st.storage.removeItem(LEGACY_SAVE_KEY_V3);
    if (st.storage.getItem(SAVE_KEY_V4) != null || st.storage.getItem(LEGACY_SAVE_KEY_V3) != null) {
      return { ok: false, reason: 'verify_failed' };
    }
    return { ok: true, reason: null };
  } catch {
    return { ok: false, reason: 'blocked' };
  }
}

export function formatSaveSummaryV4(data) {
  if (!data) return '';
  const camp = CAMPFIRE_DEFS[data.lastCampfireId] || CAMPFIRE_DEFS[DEFAULT_CAMPFIRE_ID];
  const litCnt = Array.isArray(data.litCampfires) ? data.litCampfires.length : 1;
  const timeLabels = { dusk: '暮沙残阳', wind: '朔风大漠', night: '血月孤影', dawn: '破晓天光' };
  const tLbl = timeLabels[data.timeId] || '暮沙残阳';
  const hp = data.hero ? `${data.hero.hp}/${data.hero.maxHp}` : '100/100';
  const g = data.hero && typeof data.hero.gourds === 'number' ? data.hero.gourds : 1;
  return `${camp.label} · ${tLbl} · 已亮营火 ${litCnt}/${CAMPFIRE_IDS.length} · 气血 ${hp} · 葫芦 ×${g}`;
}

export function saveWorldMemoryV4(snapshot, storage = null) {
  const checked = validateSaveV4(snapshot);
  if (checked.status !== 'ok' || !checked.data) {
    return { ok: false, reason: 'invalid_snapshot', data: null };
  }
  const st = resolveStorage(storage);
  if (!st.ok) return { ok: false, reason: 'unavailable', data: null };
  try {
    const previous = st.storage.getItem(SAVE_KEY_V4);
    if (previous != null) {
      const { status } = parseStoredV4(previous);
      if (status !== 'ok') return { ok: false, reason: status, data: null };
      if (!backupBeforeChange(st.storage, previous)) {
        return { ok: false, reason: 'backup_failed', data: null };
      }
    }
    const encoded = JSON.stringify(checked.data);
    st.storage.setItem(SAVE_KEY_V4, encoded);
    if (st.storage.getItem(SAVE_KEY_V4) !== encoded) {
      return { ok: false, reason: 'verify_failed', data: null };
    }
    return { ok: true, reason: null, data: checked.data };
  } catch {
    return { ok: false, reason: 'blocked', data: null };
  }
}

/**
 * 读取 v4 存档；若无 v4 存档但检测到旧版 v1–v3 存档（ink_lab.world_memory.v1），
 * 自动将其归档至 ink_lab.world_memory.v3_archive 并保留 ink_lab.settings.v1，
 * 返回固定中文提示「山河重绘 · 旧版残卷已归档，请开启新章」。
 */
export function loadOrMigrateSaveV4(storage = null) {
  const st = resolveStorage(storage);
  if (!st.ok) return { status: 'unavailable', notice: null, data: null };

  let rawV4 = null;
  try {
    rawV4 = st.storage.getItem(SAVE_KEY_V4);
  } catch {
    return { status: 'unavailable', notice: null, data: null };
  }

  if (rawV4 != null) {
    return { ...parseStoredV4(rawV4), notice: null };
  }

  // 检测并归档旧版 v3 存档（绝不改动 ink_lab.settings.v1）
  let rawLegacy = null;
  try {
    rawLegacy = st.storage.getItem(LEGACY_SAVE_KEY_V3);
  } catch {
    return { status: 'empty', notice: null, data: null };
  }

  if (rawLegacy != null && rawLegacy !== '') {
    const archivedAt = Date.now();
    try {
      const archivePayload = JSON.stringify({
        archivedAt,
        sourceKey: LEGACY_SAVE_KEY_V3,
        raw: rawLegacy,
      });
      st.storage.setItem(LEGACY_ARCHIVE_KEY_V3, archivePayload);
      if (typeof st.storage.removeItem === 'function') {
        st.storage.removeItem(LEGACY_SAVE_KEY_V3);
      }
    } catch {
      // 即使归档写失败，也不可将旧坐标当成 v4 读入
    }
    return {
      status: 'archived_v3',
      notice: V3_ARCHIVE_NOTICE,
      archivedAt,
      data: null,
    };
  }

  return { status: 'empty', notice: null, data: null };
}
