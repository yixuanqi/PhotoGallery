// Phase 0: 凉州镇抚总坛战场幂等恢复器
// 严格遵循 WORLD_MAP_DESIGN.md §5.1：
// - 开检修闸仅开放南翼双向通路；须赤苇结盟 + 手动完成分洪，才永久抑制各入口共用的火雷与火箭齐射；
// - 沈孤鸿结盟使城头弓手减半；严拓结盟清除正门盾阵；
// - 首次入城、重进、营火远传、读档或城内改变事实时，按当前事实幂等重算，不重复减半、不复活已击杀敌兵。

import { BOSS_STATES, normalizeBossStates } from './bossStateMachine.js';

/** 总坛标准初始编制蓝图（含固定稳定 ID，供幂等裁剪与 diff 恢复） */
export const CITADEL_GARRISON_BLUEPRINT = Object.freeze([
  // 正门门楼玄铁盾阵（严拓结盟全部撤除）
  Object.freeze({ id: 'cit_shield_gate_1', role: 'front_shield', archetype: 'shieldman', halfGroup: null }),
  Object.freeze({ id: 'cit_shield_gate_2', role: 'front_shield', archetype: 'shieldman', halfGroup: null }),
  Object.freeze({ id: 'cit_shield_gate_3', role: 'front_shield', archetype: 'shieldman', halfGroup: null }),
  Object.freeze({ id: 'cit_shield_gate_4', role: 'front_shield', archetype: 'shieldman', halfGroup: null }),

  // 城头弓手（沈孤鸿结盟减半：保留 halfGroup === 'A'，撤除 'B'）
  Object.freeze({ id: 'cit_archer_wall_1', role: 'wall_archer', archetype: 'archer', halfGroup: 'A' }),
  Object.freeze({ id: 'cit_archer_wall_2', role: 'wall_archer', archetype: 'archer', halfGroup: 'B' }),
  Object.freeze({ id: 'cit_archer_wall_3', role: 'wall_archer', archetype: 'archer', halfGroup: 'A' }),
  Object.freeze({ id: 'cit_archer_wall_4', role: 'wall_archer', archetype: 'archer', halfGroup: 'B' }),
  Object.freeze({ id: 'cit_archer_wall_5', role: 'wall_archer', archetype: 'archer', halfGroup: 'A' }),
  Object.freeze({ id: 'cit_archer_wall_6', role: 'wall_archer', archetype: 'archer', halfGroup: 'B' }),

  // 火箭/火雷阵地兵（分洪后火雷与火箭齐射被抑制，改为普通近战/停用弹药）
  Object.freeze({ id: 'cit_bomber_1', role: 'powder_unit', archetype: 'bomber', halfGroup: null }),
  Object.freeze({ id: 'cit_bomber_2', role: 'powder_unit', archetype: 'bomber', halfGroup: null }),

  // 内殿玄墨亲卫（不随外域结盟自动撤除，仅随击杀或谢无咎战败止戈）
  Object.freeze({ id: 'cit_guard_inner_1', role: 'inner_guard', archetype: 'spearman', halfGroup: null }),
  Object.freeze({ id: 'cit_guard_inner_2', role: 'inner_guard', archetype: 'raider', halfGroup: null }),
]);

function hasFact(facts, key) {
  if (!facts) return false;
  if (typeof facts.has === 'function') return Boolean(facts.has(key));
  return Boolean(facts[key]);
}

function isEntityDead(entityDiffs, id) {
  if (!entityDiffs || typeof entityDiffs !== 'object') return false;
  const d = entityDiffs[id];
  return Boolean(d && d.dead);
}

/**
 * 纯函数幂等计算总坛当前战况与编制（无论调用 1 次还是 100 次，相同输入必产出完全一致的编制）。
 */
export function computeCitadelBattleState({
  bossStates,
  facts = null,
  entityDiffs = {},
  garrisonBlueprint = CITADEL_GARRISON_BLUEPRINT,
}) {
  const norm = normalizeBossStates(bossStates);

  // 分洪严格要求：赤苇结盟 AND 玩家亲手执行分洪；仅开检修闸绝不触发分洪
  const canalMaintenanceGateOpen = hasFact(facts, 'canal_maintenance_gate_open');
  const powderVaultFlooded = norm.chiwei === BOSS_STATES.SPARED_ALLIED && hasFact(facts, 'canal_flood_executed');
  const wallArchersHalved = norm.shen === BOSS_STATES.SPARED_ALLIED;
  const frontGateShieldWallRemoved = norm.yantuo === BOSS_STATES.SPARED_ALLIED;
  const peiRecognizedSeals = norm.pei === BOSS_STATES.SPARED_ALLIED;
  const laoChenSupportActive = hasFact(facts, 'laochen_pass_given');
  const xiewujiuDefeated = norm.xiewujiu !== BOSS_STATES.UNDEFEATED || hasFact(facts, 'boss_xiewujiu_defeated');

  const activeUnits = [];
  const withdrawnByAllies = [];
  const alreadyDead = [];

  for (const unit of garrisonBlueprint) {
    // 1. 已击杀状态最高优先级保留（绝不因重算复活）
    if (isEntityDead(entityDiffs, unit.id)) {
      alreadyDead.push(unit.id);
      continue;
    }

    // 2. 严拓结盟：撤除正门玄铁盾阵
    if (frontGateShieldWallRemoved && unit.role === 'front_shield') {
      withdrawnByAllies.push({ id: unit.id, reason: 'yantuo_allied' });
      continue;
    }

    // 3. 沈孤鸿结盟：城头弓手精确减半（按稳定 halfGroup === 'B' 撤除，多次调用结果完全一致）
    if (wallArchersHalved && unit.role === 'wall_archer' && unit.halfGroup === 'B') {
      withdrawnByAllies.push({ id: unit.id, reason: 'shen_allied' });
      continue;
    }

    // 4. 老陈支线独立增益：若其尚存且未被沈孤鸿撤除，压制 1 名城头弓手使其卸弩（不替代四首领结盟计数）
    const suppressedByLaoChen = Boolean(
      laoChenSupportActive && unit.id === 'cit_archer_wall_1' && !xiewujiuDefeated,
    );

    activeUnits.push({
      id: unit.id,
      role: unit.role,
      archetype: unit.archetype,
      standDown: xiewujiuDefeated || suppressedByLaoChen,
      fireMunitionsEnabled: unit.role === 'powder_unit' || unit.role === 'wall_archer'
        ? !powderVaultFlooded
        : false,
    });
  }

  const activeWallArcherCount = activeUnits.filter((u) => u.role === 'wall_archer').length;
  const activeFrontShieldCount = activeUnits.filter((u) => u.role === 'front_shield').length;

  return {
    canalMaintenanceGateOpen,
    powderVaultFlooded,
    fireBombsSuppressed: powderVaultFlooded,
    fireArrowsSuppressed: powderVaultFlooded,
    xiewujiuFireSalvoSuppressed: powderVaultFlooded,
    wallArchersHalved,
    frontGateShieldWallRemoved,
    peiRecognizedSeals,
    laoChenSupportActive,
    xiewujiuDefeated,
    activeUnits,
    activeWallArcherCount,
    activeFrontShieldCount,
    withdrawnByAllies,
    alreadyDead,
  };
}
