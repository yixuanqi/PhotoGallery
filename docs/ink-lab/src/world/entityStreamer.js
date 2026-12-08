// Phase 2: 1024×1024 实体空间哈希流式加载器（支持 260+ 敌兵与 900+ 物件 O(1) 同屏活跃开销）
// - 激活半径 1800 px / 休眠迟滞半径 2400 px；
// - 卸载与唤醒严格按稳定实体 ID 读写稀疏 entityDiffs，保证已击杀、已收刀、已拾取、已倒塌状态 100% 持久一致；
// - 同屏活跃战斗敌兵硬限 <= 8。

import { createSpatialHash } from '../core/spatialHash.js';

export const DEFAULT_ACTIVATE_RADIUS = 1800;
export const DEFAULT_DEACTIVATE_RADIUS = 2400;
export const MAX_ACTIVE_COMBAT_ENEMIES = 8;

export function createEntityStreamer({
  cellSize = 1024,
  activateRadius = DEFAULT_ACTIVATE_RADIUS,
  deactivateRadius = DEFAULT_DEACTIVATE_RADIUS,
  instantiateEntity = null,
  dehydrateEntity = null,
} = {}) {
  const hash = createSpatialHash(cellSize);
  const blueprints = new Map();
  const activeEntities = new Map();
  let entityDiffs = {};

  const telemetry = {
    registeredCount: 0,
    activations: 0,
    deactivations: 0,
    peakActive: 0,
    lastUpdateMs: 0,
  };

  function registerBlueprint(bp) {
    if (!bp || typeof bp.id !== 'string' || !bp.id) {
      throw new Error('Entity blueprint must have a stable string id');
    }
    if (blueprints.has(bp.id)) {
      throw new Error(`Duplicate entity blueprint id: ${bp.id}`);
    }
    blueprints.set(bp.id, bp);
    hash.insertPoint(bp, bp.x, bp.y);
    telemetry.registeredCount = blueprints.size;
  }

  function registerMany(list) {
    for (let i = 0; i < list.length; i++) {
      registerBlueprint(list[i]);
    }
  }

  function setEntityDiffs(diffsMap) {
    entityDiffs = diffsMap && typeof diffsMap === 'object' ? diffsMap : {};
    // 同步已激活实体的最新 diff
    for (const [id, ent] of activeEntities.entries()) {
      const diff = entityDiffs[id];
      if (diff && ent) {
        if (diff.dead) ent.dead = true;
        if (diff.standDown) ent.standDown = true;
        if (diff.looted) ent.looted = true;
        if (diff.collapsed) ent.collapsed = true;
        if (diff.broken) ent.broken = true;
        if (diff.opened) ent.opened = true;
      }
    }
  }

  function getEntityDiffs() {
    // 先把当前活跃实体的变更刷回稀疏 diff 表
    for (const [id, ent] of activeEntities.entries()) {
      writeBackDiff(id, ent);
    }
    return entityDiffs;
  }

  function writeBackDiff(id, ent) {
    if (!ent) return;
    let diff = null;
    if (typeof dehydrateEntity === 'function') {
      diff = dehydrateEntity(ent);
    } else {
      const clean = {};
      if (ent.dead || ent.animState === 'dead') clean.dead = true;
      if (ent.standDown) clean.standDown = true;
      if (ent.looted) clean.looted = true;
      if (ent.collapsed) clean.collapsed = true;
      if (ent.broken) clean.broken = true;
      if (ent.opened) clean.opened = true;
      if (ent.lit) clean.lit = true;
      if (ent.read) clean.read = true;
      if (Object.keys(clean).length > 0) diff = clean;
    }
    if (diff && Object.keys(diff).length > 0) {
      entityDiffs[id] = { ...(entityDiffs[id] || {}), ...diff };
    }
  }

  function defaultInstantiate(bp, diff) {
    return {
      ...bp,
      dead: Boolean(diff && diff.dead),
      standDown: Boolean(diff && diff.standDown),
      looted: Boolean(diff && diff.looted),
      collapsed: Boolean(diff && diff.collapsed),
      broken: Boolean(diff && diff.broken),
      opened: Boolean(diff && diff.opened),
      lit: Boolean((diff && diff.lit) || bp.lit),
      read: Boolean(diff && diff.read),
      alertState: (diff && diff.dead) ? 'dead' : 'routine',
    };
  }

  /**
   * 按相机/主角中心 (cx, cy) 更新流式实体激活集：
   * - <= activateRadius 唤醒并应用稀疏 diff；
   * - > deactivateRadius 脱水回写 diff 并从活跃集卸载。
   */
  function update(cx, cy) {
    const t0 = performance.now();
    const actR2 = activateRadius * activateRadius;
    const deactR2 = deactivateRadius * deactivateRadius;

    // 1. 脱水卸载超出迟滞半径的活跃实体
    for (const [id, ent] of activeEntities.entries()) {
      const dx = (ent.x ?? 0) - cx;
      const dy = (ent.y ?? 0) - cy;
      if (dx * dx + dy * dy > deactR2) {
        writeBackDiff(id, ent);
        activeEntities.delete(id);
        telemetry.deactivations += 1;
      }
    }

    // 2. 空间哈希查询激活半径内蓝图并实例化
    const nearby = hash.queryRect(cx - activateRadius, cy - activateRadius, cx + activateRadius, cy + activateRadius);
    for (let i = 0; i < nearby.length; i++) {
      const bp = nearby[i];
      if (activeEntities.has(bp.id)) continue;
      const dx = bp.x - cx;
      const dy = bp.y - cy;
      if (dx * dx + dy * dy <= actR2) {
        const diff = entityDiffs[bp.id] || null;
        const inst = typeof instantiateEntity === 'function'
          ? instantiateEntity(bp, diff)
          : defaultInstantiate(bp, diff);
        activeEntities.set(bp.id, inst);
        telemetry.activations += 1;
      }
    }

    if (activeEntities.size > telemetry.peakActive) {
      telemetry.peakActive = activeEntities.size;
    }
    telemetry.lastUpdateMs = performance.now() - t0;
    return activeEntities;
  }

  /** 获取当前距主角最近的至多 MAX_ACTIVE_COMBAT_ENEMIES 名可参战敌兵 */
  function getCombatEligibleEnemies(hx, hy, cap = MAX_ACTIVE_COMBAT_ENEMIES) {
    const list = [];
    for (const ent of activeEntities.values()) {
      if (ent.kind !== 'enemy' || ent.dead || ent.animState === 'dead' || ent.standDown) continue;
      const d = Math.hypot(ent.x - hx, ent.y - hy);
      list.push({ ent, d });
    }
    list.sort((a, b) => a.d - b.d);
    return list.slice(0, cap).map((x) => x.ent);
  }

  function clearActive() {
    for (const [id, ent] of activeEntities.entries()) {
      writeBackDiff(id, ent);
    }
    activeEntities.clear();
  }

  function resetAll() {
    activeEntities.clear();
    blueprints.clear();
    hash.clear();
    entityDiffs = {};
    telemetry.registeredCount = 0;
  }

  return {
    registerBlueprint,
    registerMany,
    setEntityDiffs,
    getEntityDiffs,
    update,
    getCombatEligibleEnemies,
    clearActive,
    resetAll,
    telemetry,
    get activeCount() { return activeEntities.size; },
    get registeredCount() { return blueprints.size; },
    getActiveEntities() { return activeEntities; },
  };
}
