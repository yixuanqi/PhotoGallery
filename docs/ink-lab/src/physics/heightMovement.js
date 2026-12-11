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
import {
  checkBridgeRailBlocked,
  DEEP_WATER_THRESHOLD,
  isInHighResSdfWaterOverride,
  sampleSurfaceAt,
} from '../terrain/surfaceTruth.js';

export const MAX_PHYSICS_SUBSTEP_PX = 12;

// 适配 CLIFF_H = 152（2 层绝壁投影达 304 px），并横向覆盖人物肩宽 (±18 px) 防止斜向崖壁穿模！
const BURIAL_PROBE_DISTS = [16, 32, 52, 76, 104, 136, 172, 212, 256, 304, 348];
const BURIAL_PROBE_DX = [-18, 0, 18];
// 角色身躯与斗笠足迹净空环（宽 40 px × 纵 28 px），杜绝贴崖时肩膀/斗笠/刀鞘戳进东西侧崖或南崖壁！
const FOOTPRINT_PROBES = [
  [20, 0],
  [-20, 0],
  [0, -14],
  [0, 14],
];
const FOOTPRINT_MAX_SLOPE = 0.019;
const FOOTPRINT_MAX_DZ = 0.22;

/**
 * 规则 R2b：计算点 (x, y, z0) 及其肩宽包络位于南侧更高悬崖视觉盲区内的像素埋没深度：
 * burialPx = max_{dx, d > 0} ( (z(x + dx, y + d) - z0) * CLIFF_H - d )
 */
export function sampleCliffBurialPx(x, y, z0, heightCache) {
  let maxBurial = 0;
  for (let di = 0; di < BURIAL_PROBE_DX.length; di++) {
    const px = x + BURIAL_PROBE_DX[di];
    for (let i = 0; i < BURIAL_PROBE_DISTS.length; i++) {
      const d = BURIAL_PROBE_DISTS[i];
      const b = (heightCache.sampleZ(px, y + d) - z0) * CLIFF_H - d;
      if (b > maxBurial) maxBurial = b;
    }
  }
  return maxBurial;
}

/** 计算角色 40×28 px 足迹净空环在 (x, y, z0) 处的贴崖侵占惩罚（0 表示完全远离崖壁） */
function sampleFootprintCliffPenalty(x, y, z0, heightCache, facts = null) {
  let penalty = 0;
  for (let i = 0; i < FOOTPRINT_PROBES.length; i++) {
    const px = x + FOOTPRINT_PROBES[i][0];
    const py = y + FOOTPRINT_PROBES[i][1];
    // 桥梁端头平滑衔接：若探测点落在已激活桥面上，视为安全通行
    if (sampleBridgeAt(px, py, facts)) continue;
    const pz = heightCache.sampleZ(px, py);
    const dz = Math.abs(pz - z0);
    if (dz > FOOTPRINT_MAX_DZ) {
      penalty = Math.max(penalty, (dz - FOOTPRINT_MAX_DZ) * 4.0);
    }
    const psl = heightCache.sampleSlope(px, py);
    if (psl > FOOTPRINT_MAX_SLOPE) {
      penalty = Math.max(penalty, (psl - FOOTPRINT_MAX_SLOPE) * 40.0);
    }
  }
  return penalty;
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
export function canStepToPoint(curZ, nx, ny, {
  heightCache,
  facts = null,
  isDashing = false,
  canWaterWalk = false,
  curX = null,
  curY = null,
  curBurial = 0,
  curFootPenalty = 0,
}) {
  if (nx < 80 || nx > WORLD_W - 80 || ny < 80 || ny > WORLD_H - 80) {
    return { ok: false, z: curZ, onBridge: false, inDashGap: false, blockedByGate: null };
  }

  // 0. 未开启的双向物理关口拦截（步行、轻功冲刺与受击击退均不可双向穿透！）
  const closedGate = sampleClosedGateAt(nx, ny, facts);
  if (closedGate) {
    return { ok: false, z: curZ, onBridge: false, inDashGap: false, blockedByGate: closedGate };
  }

  // 0.5 桥梁侧栏物理护栏拦截（含琴魔竹海朱栏拱桥、雨林竹木栈桥与大陆主桥：仅允许桥头进出，禁止穿栏横走下水！）
  if (Number.isFinite(curX) && Number.isFinite(curY)) {
    const railHit = checkBridgeRailBlocked(curX, curY, nx, ny, facts);
    if (railHit && railHit.blocked) {
      return {
        ok: false,
        z: curZ,
        onBridge: false,
        inDashGap: false,
        blockedByGate: null,
        blockedByRail: railHit,
      };
    }
  }

  // 1. 激活桥梁优先覆盖下方峡谷高度
  const br = sampleBridgeAt(nx, ny, facts);
  if (br) {
    const dz = Math.abs(br.z - curZ);
    if (dz <= MAX_BRIDGE_SUBSTEP_DZ && br.z <= MAX_WALKABLE_Z) {
      return { ok: true, z: br.z, onBridge: true, inDashGap: false };
    }
  }

  // 1.5 方案 A 深水禁行博弈（浅滩可涉水 0.68×；深水区 waterSD <= -28 禁止步行硬淌，须走汀步石/栈桥、Space垫步踏水或穿蛟龙鳞甲！）
  if (!isDashing && !canWaterWalk) {
    const nxtSurf = sampleSurfaceAt(nx, ny, { facts, includeMacroRivers: false });
    if (!nxtSurf.onBridge && nxtSurf.waterSignedDist <= DEEP_WATER_THRESHOLD) {
      const curSurf = (Number.isFinite(curX) && Number.isFinite(curY))
        ? sampleSurfaceAt(curX, curY, { facts, includeMacroRivers: false })
        : null;
      const escapingDeep = Boolean(
        curSurf
        && !curSurf.onBridge
        && curSurf.waterSignedDist <= DEEP_WATER_THRESHOLD
        && nxtSurf.waterSignedDist > curSurf.waterSignedDist + 0.08
      );
      if (!escapingDeep) {
        return {
          ok: false,
          z: curZ,
          onBridge: false,
          inDashGap: false,
          blockedByGate: null,
          blockedByDeepWater: true,
        };
      }
    }
  }

  // 2. 显式同层窄裂隙 dashGap（仅轻功见影期间可凌空飞越，两岸 |z_A - z_B| <= 0.35）
  if (isDashing) {
    const gap = findDashGapAt(nx, ny);
    if (gap && Math.abs(gap.zA - gap.zB) <= 0.35 && Math.abs(curZ - gap.zA) <= 0.35) {
      return { ok: true, z: lerp(gap.zA, gap.zB, 0.5), onBridge: false, inDashGap: true };
    }
  }

  // 3. 标准高度场连续约束（规则 R2a + R2b + 角色 40×28 px 足迹净空防穿模）：
  //    - 坡度 <= 0.015（严格止步于岩壁外侧平地）、北向背坡 ∂z/∂y <= 0.0052
  //    - 4 点足迹净空环拒绝贴崖穿模与钻入狭窄双崖裂隙（若已在侵占区内，允许向更开阔侧脱困）
  //    - 北崖视觉遮挡埋没深度 <= 6 px（覆盖 348 px 纵深与 ±18 px 肩宽）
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
    const burialOk = nextBurial <= MAX_CLIFF_BURIAL_PX || nextBurial < curBurial - 0.5;
    if (burialOk) {
      const nextFootPenalty = sampleFootprintCliffPenalty(nx, ny, nz, heightCache, facts);
      if (nextFootPenalty <= 0 || nextFootPenalty < curFootPenalty - 0.02) {
        return { ok: true, z: nz, onBridge: false, inDashGap: false };
      }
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
  canWaterWalk = false,
}) {
  const computeWaterState = (wx, wy, zVal, bridgeHit) => {
    const sf = sampleSurfaceAt(wx, wy, { facts, includeMacroRivers: false });
    const onBr = Boolean(bridgeHit || sf.onBridge);
    const rv = heightCache.sampleRiver(wx, wy);
    // 在高精 Smooth-Min SDF 水体接管区内（水杉谷清溪 / 绯花古药台东溪），粗底图宏观河道已淡出，统一由高精 SDF 判定干湿，彻底消除桥头干岸“隐形涉水”！
    const inMacroWater = !onBr && !isInHighResSdfWaterOverride(wx, wy) && zVal < 0.04 && rv > 0.16;
    const inEcoWater = !onBr && sf.waterSignedDist <= 0;
    const inDeepWater = !onBr && sf.waterSignedDist <= DEEP_WATER_THRESHOLD;
    const inWater = inMacroWater || inEcoWater;
    const waterSpeedMult = onBr
      ? 1.0
      : (inEcoWater ? (inDeepWater ? 0.58 : 0.68) : (inMacroWater ? 0.78 : 1.0));
    const waterDepth01 = inEcoWater ? sf.waterDepth01 : (inMacroWater ? 0.55 : 0);
    return {
      onBridge: onBr,
      deckSurface: onBr ? (sf.deckSurface || 'stone') : null,
      inWater,
      inDeepWater,
      waterDepth01,
      waterSpeedMult,
    };
  };

  const totalDist = Math.hypot(dx, dy);
  if (totalDist < 1e-6) {
    const curZ = heightCache.sampleWalkableZ(actor.x, actor.y, facts);
    actor.terrainZ = curZ;
    const ws = computeWaterState(actor.x, actor.y, curZ, false);
    return { moved: false, blocked: false, blockedByGate: null, blockedByRail: null, blockedByDeepWater: false, ...ws, z: curZ };
  }

  const steps = Math.max(1, Math.ceil(totalDist / MAX_PHYSICS_SUBSTEP_PX));
  const sx = dx / steps;
  const sy = dy / steps;

  let movedAny = false;
  let blockedAny = false;
  let blockedByGate = null;
  let blockedByRail = null;
  let blockedByDeepWater = false;
  let onBridgeLast = false;

  for (let s = 0; s < steps; s++) {
    const curZ = Number.isFinite(actor.terrainZ)
      ? actor.terrainZ
      : heightCache.sampleWalkableZ(actor.x, actor.y, facts);
    const curBurial = sampleCliffBurialPx(actor.x, actor.y, curZ, heightCache);
    const curFootPenalty = sampleFootprintCliffPenalty(actor.x, actor.y, curZ, heightCache, facts);
    const stepOpts = {
      heightCache,
      facts,
      isDashing,
      canWaterWalk,
      curX: actor.x,
      curY: actor.y,
      curBurial,
      curFootPenalty,
    };

    const direct = canStepToPoint(curZ, actor.x + sx, actor.y + sy, stepOpts);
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
    if (direct.blockedByRail && !blockedByRail) blockedByRail = direct.blockedByRail;
    if (direct.blockedByDeepWater) blockedByDeepWater = true;

    let slid = false;
    if (direct.blockedByRail) {
      const tx = direct.blockedByRail.tangentX;
      const ty = direct.blockedByRail.tangentY;
      const dot = sx * tx + sy * ty;
      if (Math.abs(dot) > 0.1) {
        const slideRes = canStepToPoint(curZ, actor.x + tx * dot, actor.y + ty * dot, stepOpts);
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

    if (!slid && direct.blockedByDeepWater) {
      const e = 6;
      const wx = actor.x + sx;
      const wy = actor.y + sy;
      const gx = sampleSurfaceAt(wx + e, wy, { facts, includeMacroRivers: false }).waterSignedDist
        - sampleSurfaceAt(wx - e, wy, { facts, includeMacroRivers: false }).waterSignedDist;
      const gy = sampleSurfaceAt(wx, wy + e, { facts, includeMacroRivers: false }).waterSignedDist
        - sampleSurfaceAt(wx, wy - e, { facts, includeMacroRivers: false }).waterSignedDist;
      const gl = Math.hypot(gx, gy);
      if (gl > 1e-4) {
        const tx = -gy / gl;
        const ty = gx / gl;
        const dot = sx * tx + sy * ty;
        if (Math.abs(dot) > 0.1) {
          const slideRes = canStepToPoint(curZ, actor.x + tx * dot, actor.y + ty * dot, stepOpts);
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
    }

    if (!slid) {
      const g = heightCache.sampleGrad(actor.x + sx, actor.y + sy);
      const gl = Math.hypot(g.dx, g.dy);
      if (gl > 1e-5) {
        const tx = -g.dy / gl;
        const ty = g.dx / gl;
        const dot = sx * tx + sy * ty;
        if (Math.abs(dot) > 0.1) {
          const slideRes = canStepToPoint(curZ, actor.x + tx * dot, actor.y + ty * dot, stepOpts);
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
    }
    if (slid) continue;

    const tryX = canStepToPoint(curZ, actor.x + sx, actor.y, stepOpts);
    if (tryX.ok) {
      actor.x += sx;
      actor.terrainZ = tryX.z;
      movedAny = true;
      onBridgeLast = tryX.onBridge;
      continue;
    }
    const tryY = canStepToPoint(curZ, actor.x, actor.y + sy, stepOpts);
    if (tryY.ok) {
      actor.y += sy;
      actor.terrainZ = tryY.z;
      movedAny = true;
      onBridgeLast = tryY.onBridge;
      continue;
    }

    break;
  }

  const finalZ = Number.isFinite(actor.terrainZ) ? actor.terrainZ : heightCache.sampleWalkableZ(actor.x, actor.y, facts);
  const ws = computeWaterState(actor.x, actor.y, finalZ, onBridgeLast);

  return {
    moved: movedAny,
    blocked: blockedAny,
    blockedByGate,
    blockedByRail,
    blockedByDeepWater,
    ...ws,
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
    const zNear = heightCache.sampleZIfReady ? heightCache.sampleZIfReady(actor.x + dx * 140, actor.y + dy * 140) : heightCache.sampleZ(actor.x + dx * 140, actor.y + dy * 140);
    const zFar = heightCache.sampleZIfReady ? heightCache.sampleZIfReady(actor.x + dx * 260, actor.y + dy * 260) : heightCache.sampleZ(actor.x + dx * 260, actor.y + dy * 260);
    const drop = Math.max(zNear !== null ? (zHere - zNear) : 0, zFar !== null ? (zHere - zFar) : 0);
    if (drop > bestDrop) {
      bestDrop = drop;
      bestDx = dx;
      bestDy = dy;
    }
  }

  const majorOverlook = zHere >= 1.72 && bestDrop >= 0.82;
  const minorOverlook = !majorOverlook && zHere >= 0.82 && bestDrop >= 0.72;
  const inOverlook = majorOverlook || minorOverlook;
  st.onCliffRim = majorOverlook && bestDrop >= 0.90;
  const targetStrength = majorOverlook
    ? clamp(0.58 + ((bestDrop - 0.82) / 0.78) * 0.42, 0.58, 1.0)
    : minorOverlook
      ? clamp(0.24 + ((bestDrop - 0.72) / 0.60) * 0.20, 0.24, 0.44)
      : 0;
  st.overlookStrength = lerp(st.overlookStrength || 0, targetStrength, Math.min(1, dt * 3.8));

  if (majorOverlook) {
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
  } else if (minorOverlook) {
    st.overlookDirX = lerp(st.overlookDirX || 0, bestDx, Math.min(1, dt * 4.2));
    st.overlookDirY = lerp(st.overlookDirY || 0, bestDy, Math.min(1, dt * 4.2));
    st.overlookLabel = '';
  }

  st.targetZoom = lerp(1.0, 0.68, st.overlookStrength);
  st.camPushX = st.overlookDirX * (280 * st.overlookStrength);
  st.camPushY = st.overlookDirY * (240 * st.overlookStrength);
  return st;
}
