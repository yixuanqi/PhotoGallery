// Phase 6 · P1: 敌兵「连续高度场悬崖 + 残墙/石柱/断车实心掩体」统一智能绕障寻路器
// - 非攻击冲锋态自动探测前方掩体与悬崖阻挡，以 6 扇角（±46°/±82°/±116°）选取最朝向目标的畅通绕行侧；
// - 粘性绕行计时（0.62s）彻底杜绝贴墙原地踏步与左右抽搐，并在前方通道恢复通畅后丝滑切回直追；
// - 攻击高速冲锋态保留直线冲撞，确保“诱敌撞碎完整石柱破势眩晕”的战术玩法 100% 完好！

import { moveActorOnHeightfield } from './heightMovement.js';

const DETOUR_ANGLES = [0.80, -0.80, 1.44, -1.44, 2.02, -2.02];

/**
 * 推进敌兵执行本帧期望位移 (reqDx, reqDy)，综合处理高度场悬崖与残墙/石柱/断车绕行。
 * @returns {{ moved: number, blockedByWall: boolean, hitProp: object|null }}
 */
export function moveEnemySmartOnContinent(enemy, reqDx, reqDy, dt, {
  heightCache,
  facts = null,
  resolvePropCollisions = null,
  isPointInsideCoverObstacle = null,
  allowDetour = true,
  pad = 14,
}) {
  const reqLen = Math.hypot(reqDx, reqDy);
  if (reqLen < 0.01) {
    return { moved: 0, blockedByWall: false, hitProp: null };
  }
  const ux = reqDx / reqLen;
  const uy = reqDy / reqLen;
  const ez = enemy.terrainZ || 0;
  // 苍藤猎手（踏水轻身）与泽沼巨蟾（两栖巨兽）免受方案 A 深水阻挡与涉水滞行，可在溪湾与浅滩高速追击！
  const enemyWaterWalk = enemy.archetype === 'vine_hunter' || enemy.archetype === 'mire_toad';

  // 若未允许绕障（如敌兵正在发动高速直线冲锋），直接执行物理移动并返回撞柱结果
  if (!allowDetour || !isPointInsideCoverObstacle) {
    const startX = enemy.x;
    const startY = enemy.y;
    moveActorOnHeightfield(enemy, reqDx, reqDy, { heightCache, facts, isDashing: false, canWaterWalk: enemyWaterWalk });
    let hitProp = null;
    if (resolvePropCollisions) {
      const ep = resolvePropCollisions(enemy, { pad });
      if (ep.pushed) {
        hitProp = ep.hitProp;
        moveActorOnHeightfield(enemy, ep.dx, ep.dy, { heightCache, facts, isDashing: false, canWaterWalk: enemyWaterWalk });
      }
    }
    return { moved: Math.hypot(enemy.x - startX, enemy.y - startY), blockedByWall: Boolean(hitProp), hitProp };
  }

  // 1. 若正处于绕墙粘性计时内：先检测前方直路是否已绕出拐角，若已通畅则提前结束绕行！
  let moveX = reqDx;
  let moveY = reqDy;
  if ((enemy._wallDetourTimer || 0) > 0) {
    enemy._wallDetourTimer = Math.max(0, enemy._wallDetourTimer - dt);
    const lookX = enemy.x + ux * 34;
    const lookY = enemy.y + uy * 34;
    const directClear = !isPointInsideCoverObstacle(lookX, lookY, ez)
      && !isPointInsideCoverObstacle(enemy.x + ux * 18, enemy.y + uy * 18, ez);
    if (directClear && enemy._wallDetourTimer < 0.42) {
      enemy._wallDetourTimer = 0;
    } else {
      const sign = enemy._wallDetourSign || 1;
      // 沿绕墙切线方向推进（与目标方向成 ~64° 夹角，顺滑贴墙角绕出）
      const rx = ux * 0.44 - uy * sign * 0.90;
      const ry = uy * 0.44 + ux * sign * 0.90;
      const rl = Math.hypot(rx, ry) || 1;
      moveX = (rx / rl) * reqLen;
      moveY = (ry / rl) * reqLen;
    }
  }

  // 2. 尝试执行当前步进 + 掩体碰撞推离
  const startX = enemy.x;
  const startY = enemy.y;
  const hfRes = moveActorOnHeightfield(enemy, moveX, moveY, { heightCache, facts, isDashing: false, canWaterWalk: enemyWaterWalk });
  let hitProp = null;
  if (resolvePropCollisions) {
    const ep = resolvePropCollisions(enemy, { pad });
    if (ep.pushed) {
      hitProp = ep.hitProp;
      moveActorOnHeightfield(enemy, ep.dx, ep.dy, { heightCache, facts, isDashing: false, canWaterWalk: enemyWaterWalk });
    }
  }
  const actualDx = enemy.x - startX;
  const actualDy = enemy.y - startY;
  const actualMoved = Math.hypot(actualDx, actualDy);
  const forwardGain = actualDx * (moveX / reqLen) + actualDy * (moveY / reqLen);

  // 3. 若被残墙/石柱/断车或陡崖明显卡住（净前进不足期望步长的 38%），启动 6 扇角绕障探测！
  if ((hitProp || hfRes.blocked) && forwardGain < reqLen * 0.38) {
    let bestAngle = 0;
    let bestScore = -1e9;
    let bestSign = enemy._wallDetourSign || 1;
    const probeDist = Math.max(24, reqLen * 3.0);

    for (let i = 0; i < DETOUR_ANGLES.length; i++) {
      const ang = DETOUR_ANGLES[i];
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const dirX = ux * ca - uy * sa;
      const dirY = uy * ca + ux * sa;

      // 探测中点与远点均不落入掩体内部
      if (isPointInsideCoverObstacle(startX + dirX * 16, startY + dirY * 16, ez)) continue;
      if (isPointInsideCoverObstacle(startX + dirX * probeDist, startY + dirY * probeDist, ez)) continue;

      const probe = { x: startX, y: startY, terrainZ: ez };
      moveActorOnHeightfield(probe, dirX * probeDist, dirY * probeDist, { heightCache, facts, isDashing: false, canWaterWalk: enemyWaterWalk });
      const pGain = Math.hypot(probe.x - startX, probe.y - startY);
      if (pGain < probeDist * 0.45) continue;

      const candSign = ang >= 0 ? 1 : -1;
      // 偏好更贴近原目标角度、且保持当前绕行侧（防止在墙中心来回震荡）
      const alignScore = Math.cos(ang) * 40;
      const stickBonus = (enemy._wallDetourSign === candSign) ? 16 : 0;
      const score = pGain + alignScore + stickBonus;
      if (score > bestScore) {
        bestScore = score;
        bestAngle = ang;
        bestSign = candSign;
      }
    }

    if (bestScore > -1e8) {
      enemy._wallDetourSign = bestSign;
      enemy._wallDetourTimer = 0.62;
      const ca = Math.cos(bestAngle);
      const sa = Math.sin(bestAngle);
      const ddx = (ux * ca - uy * sa) * reqLen;
      const ddy = (uy * ca + ux * sa) * reqLen;
      enemy.x = startX;
      enemy.y = startY;
      moveActorOnHeightfield(enemy, ddx, ddy, { heightCache, facts, isDashing: false, canWaterWalk: enemyWaterWalk });
      if (resolvePropCollisions) {
        const ep2 = resolvePropCollisions(enemy, { pad });
        if (ep2.pushed) {
          moveActorOnHeightfield(enemy, ep2.dx, ep2.dy, { heightCache, facts, isDashing: false, canWaterWalk: enemyWaterWalk });
        }
      }
    }
  }

  return {
    moved: Math.hypot(enemy.x - startX, enemy.y - startY),
    blockedByWall: Boolean(hitProp || hfRes.blocked),
    hitProp,
  };
}

/**
 * 兼容旧入口：推进敌兵向目标点 (targetX, targetY) 移动，遇弯曲崖壁自动切线绕行并记录防卡脱困方向。
 */
export function steerEnemyOnHeightfield(enemy, targetX, targetY, speed, dt, {
  heightCache,
  facts = null,
  resolvePropCollisions = null,
  isPointInsideCoverObstacle = null,
}) {
  const dx = targetX - enemy.x;
  const dy = targetY - enemy.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return { moved: false, blocked: false, arrived: true };
  const stepDist = Math.min(dist, speed * dt);
  const res = moveEnemySmartOnContinent(enemy, (dx / dist) * stepDist, (dy / dist) * stepDist, dt, {
    heightCache,
    facts,
    resolvePropCollisions,
    isPointInsideCoverObstacle,
    allowDetour: true,
  });
  return {
    moved: res.moved > 0.05,
    blocked: res.blockedByWall,
    arrived: Math.hypot(targetX - enemy.x, targetY - enemy.y) < 12,
    z: enemy.terrainZ || 0,
  };
}

/** 受击击退位移同样严格受 12 px 高度场子步约束，绝不把敌兵打穿崖壁或塞进 L3 群山 */
export function applyEnemyKnockbackOnHeightfield(enemy, kx, ky, { heightCache, facts = null }) {
  const canWaterWalk = enemy.archetype === 'vine_hunter' || enemy.archetype === 'mire_toad';
  return moveActorOnHeightfield(enemy, kx, ky, { heightCache, facts, isDashing: false, canWaterWalk });
}
