// Phase 2: 敌兵有机悬崖沿崖寻路、防卡凹角与受击击退防越崖约束
// 保证所有 210–260 名敌兵在弯曲崖缘与盘山斜坡上既不卡死、不穿入 L3 山脉，也不会被击退卡入不可通行坡面。

import { moveActorOnHeightfield } from './heightMovement.js';

/**
 * 推进敌兵向目标点 (targetX, targetY) 移动，遇弯曲崖壁自动切线绕行并记录防卡脱困方向。
 */
export function steerEnemyOnHeightfield(enemy, targetX, targetY, speed, dt, { heightCache, facts = null }) {
  const dx = targetX - enemy.x;
  const dy = targetY - enemy.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return { moved: false, blocked: false, arrived: true };

  const stepDist = Math.min(dist, speed * dt);
  const ux = dx / dist;
  const uy = dy / dist;

  // 若正处于沿崖绕行恢复计时内，优先沿选定切向偏移方向前进
  let moveX = ux * stepDist;
  let moveY = uy * stepDist;
  if ((enemy._cliffDetourTimer || 0) > 0) {
    enemy._cliffDetourTimer = Math.max(0, enemy._cliffDetourTimer - dt);
    const sign = enemy._cliffDetourSign || 1;
    const rx = ux * 0.45 - uy * sign * 0.89;
    const ry = uy * 0.45 + ux * sign * 0.89;
    const rl = Math.hypot(rx, ry) || 1;
    moveX = (rx / rl) * stepDist;
    moveY = (ry / rl) * stepDist;
  }

  const prevX = enemy.x;
  const prevY = enemy.y;
  const res = moveActorOnHeightfield(enemy, moveX, moveY, { heightCache, facts, isDashing: false });
  const actualMoved = Math.hypot(enemy.x - prevX, enemy.y - prevY);

  if (res.blocked && actualMoved < stepDist * 0.25) {
    // 撞入凹形崖角：探测左右两个 65° 偏转方向，选取能走出更远距离的一侧作为脱困绕行方向
    const testAngles = [1.15, -1.15, 2.05, -2.05];
    let bestDir = null;
    let bestGain = 0;
    for (let i = 0; i < testAngles.length; i++) {
      const a = testAngles[i];
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const probe = { x: enemy.x, y: enemy.y, terrainZ: enemy.terrainZ };
      const tx = (ux * ca - uy * sa) * Math.max(16, stepDist * 2);
      const ty = (ux * sa + uy * ca) * Math.max(16, stepDist * 2);
      moveActorOnHeightfield(probe, tx, ty, { heightCache, facts, isDashing: false });
      const gain = Math.hypot(probe.x - enemy.x, probe.y - enemy.y);
      if (gain > bestGain) {
        bestGain = gain;
        bestDir = { sign: a >= 0 ? 1 : -1, tx: probe.x - enemy.x, ty: probe.y - enemy.y };
      }
    }
    if (bestDir && bestGain > 2) {
      enemy._cliffDetourSign = bestDir.sign;
      enemy._cliffDetourTimer = 0.45;
      const l = Math.hypot(bestDir.tx, bestDir.ty) || 1;
      moveActorOnHeightfield(enemy, (bestDir.tx / l) * stepDist, (bestDir.ty / l) * stepDist, {
        heightCache,
        facts,
        isDashing: false,
      });
    }
  }

  return {
    moved: Math.hypot(enemy.x - prevX, enemy.y - prevY) > 0.05,
    blocked: res.blocked,
    arrived: Math.hypot(targetX - enemy.x, targetY - enemy.y) < 12,
    z: res.z,
  };
}

/** 受击击退位移同样严格受 12 px 高度场子步约束，绝不把敌兵打穿崖壁或塞进 L3 群山 */
export function applyEnemyKnockbackOnHeightfield(enemy, kx, ky, { heightCache, facts = null }) {
  return moveActorOnHeightfield(enemy, kx, ky, { heightCache, facts, isDashing: false });
}
