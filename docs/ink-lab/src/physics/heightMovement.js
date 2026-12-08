// Phase 2: 零空气墙连续高度场物理移动引擎（12 px 连续子步 + 切线滑行 + 显式 dashGap 飞跃 + 崖边俯瞰感知）
// 严格对齐 WORLD_MAP_DESIGN.md §1.2–§1.3：
// - 最大可通行坡度 fieldSlope <= 0.028；
// - 每 <= 12 px 物理子步允许 |Δz| <= 0.16（桥梁 <= 0.24）；可通行海拔上限 z <= 2.72；
// - 轻功见影、连续冲刺、斜切、受击击退与分页边界全部走同一 12 px 子步校验，绝不越崖穿山。

import { clamp, lerp } from '../core/math.js';
import {
  CLIFF_H,
  CONTINENT_DASH_GAPS,
  CONTINENT_GATES,
  MAX_BRIDGE_SUBSTEP_DZ,
  MAX_CLIFF_BURIAL_PX,
  MAX_NORTH_BACKFACE_NY,
  MAX_SUBSTEP_DZ,
  MAX_WALKABLE_SLOPE,
  MAX_WALKABLE_Z,
  MIN_WATER_Z,
  WORLD_H,
  WORLD_W,
} from '../terrain/continentSpec.js';
import { sampleBridgeAt } from '../terrain/heightfieldMath.js';

export const MAX_PHYSICS_SUBSTEP_PX = 12;

const BURIAL_PROBE_DISTS = [20, 40, 64, 92, 128, 172, 224];

/**
 * 规则 R2b：计算点 (x, y, z0) 位于南侧更高悬崖视觉盲区内的像素埋没深度：
 * burialPx = max_{d > 0} ( (z(x, y + d) - z0) * CLIFF_H - d )
 */
export function sampleCliffBurialPx(x, y, z0, heightCache) {
  let maxBurial = 0;
  for (let i = 0; i < BURIAL_PROBE_DISTS.length; i++) {
    const d = BURIAL_PROBE_DISTS[i];
    const b = (heightCache.sampleZ(x, y + d) - z0) * CLIFF_H - d;
    if (b > maxBurial) maxBurial = b;
  }
  return maxBurial;
}

/** 检查点是否撞上尚未开启的双向物理关口（如铁闸关玄铁巨闸） */
export function sampleClosedGateAt(x, y, facts = null) {
  const hasFact = (k) => {
    if (!k) return true;
    if (!facts) return false;
    return typeof facts.has === 'function' ? Boolean(facts.has(k)) : Boolean(facts[k]);
  };
  for (let i = 0; i < CONTINENT_GATES.length; i++) {
    const g = CONTINENT_GATES[i];
    if (hasFact(g.requiresFact)) continue;
    if (x >= g.x1 && x <= g.x2 && y >= g.y1 && y <= g.y2) return g;
  }
  return null;
}

/** 检查点是否位于显式允许 Space 凌空飞跃的同层窄裂隙（dashGap）内 */
export function findDashGapAt(x, y) {
  for (let i = 0; i < CONTINENT_DASH_GAPS.length; i++) {
    const g = CONTINENT_DASH_GAPS[i];
    if (x >= g.x1 && x <= g.x2 && y >= g.y1 && y <= g.y2) return g;
  }
  return null;
}

/**
 * 单子步合法性判定（供步行、疾跑、轻功冲刺、切线滑行、受击击退共享）
 */
export function canStepToPoint(curZ, nx, ny, { heightCache, facts = null, isDashing = false, curBurial = 0 }) {
  if (nx < 80 || nx > WORLD_W - 80 || ny < 80 || ny > WORLD_H - 80) {
    return { ok: false, z: curZ, onBridge: false, inDashGap: false, blockedByGate: null };
  }

  // 0. 未开启的双向物理关口拦截（步行、轻功冲刺与受击击退均不可双向穿透！）
  const closedGate = sampleClosedGateAt(nx, ny, facts);
  if (closedGate) {
    return { ok: false, z: curZ, onBridge: false, inDashGap: false, blockedByGate: closedGate };
  }

  // 1. 激活桥梁优先覆盖下方峡谷高度
  const br = sampleBridgeAt(nx, ny, facts);
  if (br) {
    const dz = Math.abs(br.z - curZ);
    if (dz <= MAX_BRIDGE_SUBSTEP_DZ && br.z <= MAX_WALKABLE_Z) {
      return { ok: true, z: br.z, onBridge: true, inDashGap: false };
    }
  }

  // 2. 显式同层窄裂隙 dashGap（仅轻功见影期间可凌空飞越，两岸 |z_A - z_B| <= 0.35）
  if (isDashing) {
    const gap = findDashGapAt(nx, ny);
    if (gap && Math.abs(gap.zA - gap.zB) <= 0.35 && Math.abs(curZ - gap.zA) <= 0.35) {
      return { ok: true, z: lerp(gap.zA, gap.zB, 0.5), onBridge: false, inDashGap: true };
    }
  }

  // 3. 标准高度场连续约束（规则 R2a + R2b）：
  //    - 坡度 <= 0.028、北向背坡 ∂z/∂y <= 0.0068（严格小于 1/CLIFF_H 防折返钻山）
  //    - 北崖视觉遮挡埋没深度 <= 18 px（若已在盲区内，允许向埋没深度减小的方向脱困）
  //    - 单步高差 <= 0.16、海拔 <= 2.72
  const nz = heightCache.sampleZ(nx, ny);
  const grad = heightCache.sampleGrad(nx, ny);
  const slope = Math.hypot(grad.dx, grad.dy);
  if (
    nz >= MIN_WATER_Z
    && nz <= MAX_WALKABLE_Z
    && slope <= MAX_WALKABLE_SLOPE
    && grad.dy <= MAX_NORTH_BACKFACE_NY
    && Math.abs(nz - curZ) <= MAX_SUBSTEP_DZ
  ) {
    const nextBurial = sampleCliffBurialPx(nx, ny, nz, heightCache);
    if (nextBurial <= MAX_CLIFF_BURIAL_PX || nextBurial < curBurial - 0.5) {
      return { ok: true, z: nz, onBridge: false, inDashGap: false };
    }
  }

  return { ok: false, z: nz, onBridge: false, inDashGap: false };
}

/**
 * 按 step <= 12 px 连续子步推进实体位移；撞上悬崖或不可通行坡面时沿等高线切线滑行并重新校验每个子步。
 * @returns {{ moved: boolean, blocked: boolean, onBridge: boolean, inWater: boolean, waterSpeedMult: number, z: number }}
 */
export function moveActorOnHeightfield(actor, dx, dy, {
  heightCache,
  facts = null,
  isDashing = false,
}) {
  const totalDist = Math.hypot(dx, dy);
  if (totalDist < 1e-6) {
    const curZ = heightCache.sampleWalkableZ(actor.x, actor.y, facts);
    const rv = heightCache.sampleRiver(actor.x, actor.y);
    const inWater = curZ < 0.04 && rv > 0.16;
    actor.terrainZ = curZ;
    return { moved: false, blocked: false, onBridge: false, inWater, waterSpeedMult: inWater ? 0.78 : 1.0, z: curZ };
  }

  const steps = Math.max(1, Math.ceil(totalDist / MAX_PHYSICS_SUBSTEP_PX));
  const sx = dx / steps;
  const sy = dy / steps;

  let movedAny = false;
  let blockedAny = false;
  let blockedByGate = null;
  let onBridgeLast = false;

  for (let s = 0; s < steps; s++) {
    const curZ = Number.isFinite(actor.terrainZ)
      ? actor.terrainZ
      : heightCache.sampleWalkableZ(actor.x, actor.y, facts);
    const curBurial = sampleCliffBurialPx(actor.x, actor.y, curZ, heightCache);

    const direct = canStepToPoint(curZ, actor.x + sx, actor.y + sy, { heightCache, facts, isDashing, curBurial });
    if (direct.ok) {
      actor.x += sx;
      actor.y += sy;
      actor.terrainZ = direct.z;
      movedAny = true;
      onBridgeLast = direct.onBridge;
      continue;
    }

    blockedAny = true;
    if (direct.blockedByGate && !blockedByGate) blockedByGate = direct.blockedByGate;

    // 沿悬崖等高线切线滑行（必须重新通过 canStepToPoint 校验，严禁借滑行越崖！）
    const g = heightCache.sampleGrad(actor.x + sx, actor.y + sy);
    const gl = Math.hypot(g.dx, g.dy);
    let slid = false;
    if (gl > 1e-5) {
      const tx = -g.dy / gl;
      const ty = g.dx / gl;
      const dot = sx * tx + sy * ty;
      if (Math.abs(dot) > 0.1) {
        const slideRes = canStepToPoint(curZ, actor.x + tx * dot, actor.y + ty * dot, { heightCache, facts, isDashing, curBurial });
        if (slideRes.ok) {
          actor.x += tx * dot;
          actor.y += ty * dot;
          actor.terrainZ = slideRes.z;
          movedAny = true;
          onBridgeLast = slideRes.onBridge;
          slid = true;
        }
      }
    }
    if (slid) continue;

    // 单轴回退试探（同样强制校验 canStepToPoint）
    const tryX = canStepToPoint(curZ, actor.x + sx, actor.y, { heightCache, facts, isDashing, curBurial });
    if (tryX.ok) {
      actor.x += sx;
      actor.terrainZ = tryX.z;
      movedAny = true;
      onBridgeLast = tryX.onBridge;
      continue;
    }
    const tryY = canStepToPoint(curZ, actor.x, actor.y + sy, { heightCache, facts, isDashing, curBurial });
    if (tryY.ok) {
      actor.y += sy;
      actor.terrainZ = tryY.z;
      movedAny = true;
      onBridgeLast = tryY.onBridge;
      continue;
    }

    // 彻底止步于崖缘（杜绝任何越崖或穿山）
    break;
  }

  const finalZ = Number.isFinite(actor.terrainZ) ? actor.terrainZ : heightCache.sampleWalkableZ(actor.x, actor.y, facts);
  const rv = heightCache.sampleRiver(actor.x, actor.y);
  const inWater = !onBridgeLast && finalZ < 0.04 && rv > 0.16;

  return {
    moved: movedAny,
    blocked: blockedAny,
    blockedByGate,
    onBridge: onBridgeLast,
    inWater,
    waterSpeedMult: inWater ? 0.78 : 1.0,
    z: finalZ,
  };
}

/**
 * 崖边俯瞰感应（严格对齐 WORLD_MAP_DESIGN.md §1.2）：
 * z_player >= 1.72 且 8 方向 140 px 外最大落差 >= 0.82 -> 触发推镜拉远（1.0 -> 0.68）+ 法线外推（+280 px）
 */
export function sampleCliffOverlookState(actor, { heightCache, hasIronDecree = false, dt = 0.016, state = null }) {
  const st = state || {
    onCliffRim: false,
    overlookStrength: 0,
    overlookDirX: 0,
    overlookDirY: 0,
    overlookLabel: '',
    targetZoom: 1.0,
    camPushX: 0,
    camPushY: 0,
  };

  const zHere = Number.isFinite(actor.terrainZ) ? actor.terrainZ : heightCache.sampleZ(actor.x, actor.y);
  let bestDrop = 0;
  let bestDx = 0;
  let bestDy = 0;

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const zNear = heightCache.sampleZ(actor.x + dx * 140, actor.y + dy * 140);
    const zFar = heightCache.sampleZ(actor.x + dx * 260, actor.y + dy * 260);
    const drop = Math.max(zHere - zNear, zHere - zFar);
    if (drop > bestDrop) {
      bestDrop = drop;
      bestDx = dx;
      bestDy = dy;
    }
  }

  const inOverlook = zHere >= 1.72 && bestDrop >= 0.82;
  st.onCliffRim = inOverlook && bestDrop >= 0.90;
  const targetStrength = inOverlook ? clamp(0.55 + ((bestDrop - 0.82) / 0.78) * 0.45, 0.55, 1.0) : 0;
  st.overlookStrength = lerp(st.overlookStrength || 0, targetStrength, Math.min(1, dt * 3.8));

  if (inOverlook) {
    st.overlookDirX = lerp(st.overlookDirX || 0, bestDx, Math.min(1, dt * 4.5));
    st.overlookDirY = lerp(st.overlookDirY || 0, bestDy, Math.min(1, dt * 4.5));
    if (bestDy > 0.55) {
      st.overlookLabel = '南望干涸古河床 · 百丈丹霞绝壁下白烟袅袅';
    } else if (bestDy < -0.55) {
      st.overlookLabel = '北眺霜骨雪岭 · 残碑古道隐于寒雾之间';
    } else if (bestDx > 0.55) {
      st.overlookLabel = hasIronDecree
        ? '东眺古道苍茫 · 铁索吊桥已通焚粮荒营与凉州总坛'
        : '东望断崖吊桥 · 远方焚粮黑烟与凉州城阙历历在目';
    } else {
      st.overlookLabel = '西瞰赤沙风口 · 层叠丹霞岩林连绵无际';
    }
  }

  st.targetZoom = lerp(1.0, 0.68, st.overlookStrength);
  st.camPushX = st.overlookDirX * (280 * st.overlookStrength);
  st.camPushY = st.overlookDirY * (240 * st.overlookStrength);
  return st;
}
