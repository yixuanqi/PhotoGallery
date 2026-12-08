// Phase 2: 绝壁降索 / 双向绞盘 / 北崖长索定点地形脚本（rappelRide）
// 严守红线：仅作世界地形 E 键交互通行，绝不参与战斗键位。

import { clamp, lerp } from '../core/math.js';
import { CLIFF_H, MAX_WALKABLE_SLOPE, PLATEAU_SPEC, RAPPEL_SPECS } from '../terrain/continentSpec.js';
import { evaluateHeightPoint } from '../terrain/heightfieldMath.js';

const _evalTmp = { z: 0, river: 0, road: 0, stone: 0 };
function directSampleZ(x, y) {
  evaluateHeightPoint(x, y, _evalTmp);
  return _evalTmp.z;
}
function directSampleRiver(x, y) {
  evaluateHeightPoint(x, y, _evalTmp);
  return _evalTmp.river;
}
function directSampleSlope(x, y) {
  const step = 4;
  const zx1 = directSampleZ(x + step, y);
  const zx0 = directSampleZ(x - step, y);
  const zy1 = directSampleZ(x, y + step);
  const zy0 = directSampleZ(x, y - step);
  return Math.hypot((zx1 - zx0) / (2 * step), (zy1 - zy0) / (2 * step));
}

function hasFact(facts, key) {
  if (!key) return true;
  if (!facts) return false;
  return typeof facts.has === 'function' ? Boolean(facts.has(key)) : Boolean(facts[key]);
}

/**
 * 根据实时高度场将孤台西/北/南三面铁桩自动严丝合缝贴合在真实崖顶与崖底平地，
 * 并挂载北崖长索固定起落桩。
 */
export function resolveWorldRappelPosts(heightCache) {
  const posts = [];
  for (let i = 0; i < RAPPEL_SPECS.length; i++) {
    const spec = RAPPEL_SPECS[i];
    if (spec.kind === 'fixed_endpoints') {
      const topZ = directSampleZ(spec.top.x, spec.top.y);
      const botZ = directSampleZ(spec.bot.x, spec.bot.y);
      posts.push({
        ...spec,
        top: { x: spec.top.x, y: spec.top.y, z: topZ },
        bot: { x: spec.bot.x, y: spec.bot.y, z: botZ },
      });
      continue;
    }

    // 孤台三面自动射线贴合崖缘（直接求值，启动耗时 < 0.5 ms 且不触发冷 L1 瓦片构建）
    const len = Math.hypot(spec.dx, spec.dy) || 1;
    const ux = spec.dx / len;
    const uy = spec.dy / len;
    let topPt = null;
    let botPt = null;

    for (let dist = 900; dist < 4400; dist += 12) {
      const x = PLATEAU_SPEC.cx + ux * dist;
      const y = PLATEAU_SPEC.cy + uy * dist;
      const z = directSampleZ(x, y);

      if (!topPt && z < 1.85) {
        // 退回 72 px 站在坚实平坦崖顶
        const tx = PLATEAU_SPEC.cx + ux * (dist - 72);
        const ty = PLATEAU_SPEC.cy + uy * (dist - 72);
        topPt = { x: tx, y: ty, z: directSampleZ(tx, ty) };
      }

      if (topPt && !botPt && z <= spec.maxBotZ && directSampleSlope(x, y) < MAX_WALKABLE_SLOPE * 0.55 && directSampleRiver(x, y) < 0.25) {
        // 崖底铁桩与落脚点留足 116–136 px 崖脚净空（北崖留足 136 px 避开 112 px 视觉盲区，西/南崖留足 116 px 防止人物阴影贴上崖壁）
        const clearance = uy < -0.5 ? 136 : 116;
        const bx = PLATEAU_SPEC.cx + ux * (dist + clearance);
        const by = PLATEAU_SPEC.cy + uy * (dist + clearance);
        if (directSampleSlope(bx, by) < MAX_WALKABLE_SLOPE * 0.65 && directSampleRiver(bx, by) < 0.28) {
          botPt = { x: bx, y: by, z: directSampleZ(bx, by) };
          break;
        }
      }
    }

    if (topPt && botPt) {
      posts.push({
        ...spec,
        top: topPt,
        bot: botPt,
      });
    }
  }
  return posts;
}

export function findNearestRappelAction(actor, posts, facts) {
  const az = Number.isFinite(actor.terrainZ) ? actor.terrainZ : 0;
  for (let i = 0; i < posts.length; i++) {
    const p = posts[i];
    const unlocked = hasFact(facts, p.requiresFact);

    const dTop = Math.hypot(actor.x - p.top.x, actor.y - p.top.y);
    if (dTop < 96 && Math.abs(az - p.top.z) < 0.55) {
      if (!unlocked) {
        return { kind: 'locked_rappel', post: p, label: `${p.name}（尚未开启，需先取得对应通行条件）` };
      }
      return { kind: 'rappel_down', post: p, label: `挂索滑降 → ${p.destName}` };
    }

    const dBot = Math.hypot(actor.x - p.bot.x, actor.y - p.bot.y);
    if (dBot < 96 && Math.abs(az - p.bot.z) < 0.55) {
      if (!unlocked) {
        return { kind: 'locked_rappel', post: p, label: `${p.name}（反向通行仍沿用各自开通条件）` };
      }
      return {
        kind: 'winch_up',
        post: p,
        label: `借铁索绞盘返回 → ${p.returnName || '丹霞孤台'}`,
      };
    }
  }
  return null;
}

export function startRappelRide(actor, post, goingDown) {
  const from = goingDown ? { ...post.top } : { ...post.bot };
  const to = goingDown ? { ...post.bot } : { ...post.top };
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  actor.rappelRide = {
    postId: post.id,
    from,
    to,
    goingDown,
    t: 0,
    dur: clamp(dist / 620, 1.05, 3.4),
  };
  return actor.rappelRide;
}

export function stepRappelRide(actor, dt, { heightCache, facts = null }) {
  const r = actor.rappelRide;
  if (!r) return false;
  r.t += dt / r.dur;
  const u = clamp(r.t, 0, 1);
  const ease = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;

  const startSy = r.from.y - r.from.z * CLIFF_H;
  const endSy = r.to.y - r.to.z * CLIFF_H;
  const p0y = startSy - (r.goingDown ? 28 : 22);
  const p2y = endSy - (r.goingDown ? 22 : 28);
  const pmy = (startSy + endSy) * 0.5 - 32;
  const inv = 1 - ease;
  const cableSy = inv * inv * p0y + 2 * ease * inv * pmy + ease * ease * p2y;

  actor.x = lerp(r.from.x, r.to.x, ease);
  actor.y = lerp(r.from.y, r.to.y, ease);
  // 人物肩手精确挂靠钢索贝塞尔曲线（0.54 缩放下肩手距脚底约 40 px），起落两端平滑衔接地表
  const groundSy = lerp(startSy, endSy, ease);
  const hangBlend = clamp(Math.sin(u * Math.PI) * 1.6, 0, 1);
  const targetFeetSy = lerp(groundSy, cableSy + 46, hangBlend);
  actor.terrainZ = (actor.y - targetFeetSy) / CLIFF_H;
  actor.airZ = 0;
  r.cableX = actor.x;
  r.cableSy = cableSy;

  if (r.t >= 1) {
    actor.x = r.to.x;
    actor.y = r.to.y;
    actor.terrainZ = heightCache.sampleWalkableZ(actor.x, actor.y, facts);
    actor.airZ = 0;
    actor.rappelRide = null;
    return true; // landed
  }
  return false;
}
