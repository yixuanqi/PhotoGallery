// Phase E3-R0 / N1 · 紫电雷台（thunder_plateau）专属生态造景与「导电 × 避雷 × 辟雷反引」化学引擎
// - 覆盖首座精雕亚区「引雷古庙 (thunder_temple)」，全部地物经 PlacementSolver 严格校验（Gate E3-d 零违规）；
// - 原生三类交互机制（零攻略文字提示，全靠物理视觉听觉直觉反馈）：
//   1) 古铜引雷柱 (copper_conductor) + 赤铜磁矿脉 (magnet_vein)：重劈/居合/雷刃击中即沿矿脉连锁传导苍紫电弧；
//   2) 避雷古铜铃 (thunder_bell)：斩响展开 6 秒清鸣卸电环，化解落雷并震慑周边敌兵架势；
//   3) 辟雷玄羽衣 (attire_thunder_robe)：落雷伤害 -60%，完美弹反天雷当场反引并赋予 8 秒苍紫雷刃附魔！

import { clamp } from '../core/math.js';
import { CLIFF_H, resolveBasinAtPoint } from '../terrain/continentSpec.js';
import { createPlacementSolver } from '../terrain/placementSolver.js';
import { drawContinentPropInk } from '../render/continentPropsRenderer.js';

export function resolveThunderSubRegion(wx, wy) {
  if (Math.hypot(wx - 39200, wy - 6800) <= 1350) {
    return { id: 'thunder_temple', name: '引雷古庙' };
  }
  if (Math.hypot(wx - 43800, wy - 8200) <= 1350) {
    return { id: 'magnet_rift', name: '磁矿裂谷' };
  }
  if (Math.hypot(wx - 46200, wy - 11800) <= 1350) {
    return { id: 'thunder_sanctum', name: '天穹雷坛' };
  }
  return { id: 'thunder_wild', name: '紫电雷台' };
}

/**
 * 构建紫电雷台已精修亚区的引擎级静态自然造景（全部走 PlacementSolver 零违规校验，东/东南保留 ~35% 云渊留白！）
 */
export function buildThunderScenicFlora(heightCache) {
  const sampleZ = (x, y) => (heightCache && typeof heightCache.sampleZ === 'function' ? heightCache.sampleZ(x, y) : 2.0);
  const solver = createPlacementSolver({ heightCache, includeMacroRivers: true });
  const items = [];
  const push = (p) => {
    if (!p) return null;
    items.push({
      ...p,
      terrainZ: p.terrainZ != null ? p.terrainZ : sampleZ(p.x, p.y),
    });
    return p;
  };

  // Phase E3-R1 「引雷古庙」西/西北框景焦电古松、风蚀玄武岩峰与焦岩碎石（东/东南刻意留白 ~35% 云海望景！）
  [
    ['th_e_tt_tree_nw',  'thunder_charred_tree', 38440, 6290, 1.30],
    ['th_e_tt_tree_w',   'thunder_charred_tree', 38360, 6790, 1.12],
    ['th_e_tt_tree_sw',  'thunder_charred_tree', 38530, 7380, 1.22],
    ['th_e_tt_spire_nw', 'basalt_spire',         38640, 6180, 1.38],
    ['th_e_tt_spire_n',  'basalt_spire',         39340, 6120, 1.18],
    ['th_e_tt_spire_sw', 'basalt_spire',         38420, 7180, 1.26],
    ['th_e_tt_scree_nw', 'thunder_scree_rock',   38720, 6460, 1.16],
    ['th_e_tt_scree_s',  'thunder_scree_rock',   39190, 7340, 1.08],
    ['th_e_tt_scree_ne', 'thunder_scree_rock',   39760, 6360, 0.96],
  ].forEach(([id, type, x, y, scale]) => {
    push(solver.tryPlace({ id, type, x, y, scale }, { maxRadius: 72 }));
  });

  // Phase E3-R2 「磁矿裂谷」外缘框景焦松与玄武岩峰（东侧 ~35% 留白！）
  [
    ['th_e_mr_tree_nw',  'thunder_charred_tree', 43060, 7790, 1.24],
    ['th_e_mr_tree_s',   'thunder_charred_tree', 43690, 8820, 1.14],
    ['th_e_mr_spire_w',  'basalt_spire',         43020, 8290, 1.32],
    ['th_e_mr_spire_n',  'basalt_spire',         43680, 7640, 1.20],
    ['th_e_mr_scree_s',  'thunder_scree_rock',   44180, 8740, 1.08],
  ].forEach(([id, type, x, y, scale]) => {
    push(solver.tryPlace({ id, type, x, y, scale }, { maxRadius: 72 }));
  });

  // Phase E3-R3 「天穹雷坛」外缘框景焦松、岩峰与碎石（东/东南 ~36% 游斗留白！）
  [
    ['th_e_ts_tree_nw',  'thunder_charred_tree', 45420, 11260, 1.28],
    ['th_e_ts_tree_sw',  'thunder_charred_tree', 45490, 12340, 1.16],
    ['th_e_ts_spire_w',  'basalt_spire',         45360, 11840, 1.36],
    ['th_e_ts_spire_n',  'basalt_spire',         46160, 11180, 1.22],
    ['th_e_ts_scree_s',  'thunder_scree_rock',   46020, 12420, 1.10],
  ].forEach(([id, type, x, y, scale]) => {
    push(solver.tryPlace({ id, type, x, y, scale }, { maxRadius: 72 }));
  });

  return items;
}

export function createThunderBiomeEngine({ heightCache, spriteBank = null }) {
  const scenicFlora = buildThunderScenicFlora(heightCache);
  const staticMotes = [];
  for (let i = 0; i < 38; i++) {
    staticMotes.push({
      u: (i * 0.419) % 1,
      v: (i * 0.618 + 0.17) % 1,
      spd: 0.16 + (i % 5) * 0.045,
      size: 1.5 + (i % 3) * 0.75,
      phase: i * 1.73,
    });
  }

  // 活跃导电链弧光 / 避雷铜铃清鸣卸电环 / 紫电落雷实体
  const chainArcs = [];       // { x1, y1, z1, x2, y2, z2, life, maxLife, seed }
  const bellWards = [];       // { x, y, r, life, maxLife }
  const activeBolts = [];     // { x, y, z, phase: 'warn'|'strike', timer, maxWarn, targetHero, resolved, seed }
  let ambientStrikeCd = 5.2;
  let stats = {
    conductorChains: 0,
    bellRings: 0,
    lightningStrikes: 0,
    robeMitigated: 0,
    lightningParries: 0,
  };

  function isInThunderRegion(wx, wy) {
    const b = resolveBasinAtPoint(wx, wy);
    return b && (b.id === 'thunder_plateau' || b.id === 'thunder_gorge');
  }

  function isPointProtectedByBell(wx, wy) {
    for (let i = 0; i < bellWards.length; i++) {
      const w = bellWards[i];
      if (w.life > 0 && Math.hypot(wx - w.x, (wy - w.y) * 1.2) <= w.r) return true;
    }
    return false;
  }

  function resolveBoltImpact(bolt, { hero, enemies, props, onEffect, onHeroHit }) {
    if (bolt.resolved) return;
    bolt.resolved = true;
    stats.lightningStrikes += 1;

    // 1) 若落点处于避雷古铜铃清鸣卸电环内，天雷被铜铃导出地脉，零伤化散！
    if (isPointProtectedByBell(bolt.x, bolt.y)) {
      onEffect?.({ type: 'thunder_bell_ring', x: bolt.x, y: bolt.y });
      return;
    }

    onEffect?.({ type: 'thunder_strike', x: bolt.x, y: bolt.y, heavy: true });

    // 2) 若劈中或紧邻古铜引雷柱 -> 顺带激发导电链！
    if (Array.isArray(props)) {
      triggerConductorNear(props, enemies, bolt.x, bolt.y, 118, { onEffect, fromLightning: true });
    }

    // 3) 敌兵范围雷击麻痹与破势
    if (Array.isArray(enemies)) {
      for (const en of enemies) {
        if (!en || en.hiddenMigrated || en.animState === 'dead' || en.standDown || en.yielded) continue;
        if (Math.hypot(en.x - bolt.x, (en.y - bolt.y) * 1.25) <= 112) {
          en.posture = Math.min(en.maxPosture || 90, (en.posture || 0) + (en.isBoss ? 28 : 54));
          en.stunTimer = Math.max(en.stunTimer || 0, en.isBoss ? 0.9 : 1.9);
          en.hp = Math.max(1, (en.hp || 1) - (en.isBoss ? 22 : 34));
          en.hitFlash = 0.22;
        }
      }
    }

    // 4) 主角受雷判定与「辟雷玄羽衣」物理化学联动（零文字提示！）
    if (hero && hero.hp > 0 && Math.hypot(hero.x - bolt.x, (hero.y - bolt.y) * 1.25) <= 84) {
      const attire = hero.attireSpec || null;
      const hasRobe = Boolean(attire && (attire.id === 'attire_thunder_robe' || attire.parryLightningEnchant));
      const dmgMult = (attire && typeof attire.lightningDmgMult === 'number') ? attire.lightningDmgMult : 1.0;

      // 辟雷玄羽衣 + 完美弹反窗：当场弹反天雷并导入刀锋获得 8 秒苍紫雷刃附魔！
      if (hasRobe && hero.combat && hero.combat.parryWindow > 0) {
        hero.combat.parryWindow = 0;
        hero.combat.riposteWindow = 1.10;
        hero.iframes = Math.max(hero.iframes || 0, 0.42);
        hero.thunderBladeTimer = Math.max(hero.thunderBladeTimer || 0, 8.0);
        stats.lightningParries += 1;
        onEffect?.({ type: 'thunder_parry_enchant', x: hero.x, y: hero.y - 46, faceSign: hero.faceSign || 1 });
        // 反引一道电弧回击周围最近敌兵或导电柱
        if (Array.isArray(props)) {
          triggerConductorNear(props, enemies, hero.x, hero.y, 260, { onEffect, fromLightning: true });
        }
        return;
      }

      if ((hero.iframes || 0) > 0) return;

      const baseDmg = 25;
      const finalDmg = Math.max(4, Math.round(baseDmg * dmgMult));
      if (hasRobe && dmgMult < 0.99) {
        stats.robeMitigated += 1;
        onEffect?.({ type: 'thunder_robe_mitigate', x: hero.x, y: hero.y - 38 });
      }
      if (typeof onHeroHit === 'function') {
        onHeroHit({ dmg: finalDmg, postureDmg: Math.round(22 * dmgMult), x: bolt.x, y: bolt.y, mitigated: hasRobe });
      } else {
        hero.hp = Math.max(1, hero.hp - finalDmg);
        hero.hitFlash = 0.22;
        hero.iframes = 0.36;
      }
    }
  }

  function triggerConductorNear(props, enemies, x, y, radius = 98, { onEffect = null, fromLightning = false } = {}) {
    if (!Array.isArray(props) || !props.length) return 0;
    let first = null;
    let bestD = radius;
    for (let i = 0; i < props.length; i++) {
      const pr = props[i];
      if (!pr || pr.type !== 'copper_conductor') continue;
      if ((pr.chargeCd || 0) > 0) continue;
      const d = Math.hypot(pr.x - x, (pr.y - y) * 1.2);
      if (d <= bestD) { bestD = d; first = pr; }
    }
    if (!first) return 0;

    // 沿邻近古铜引雷柱与赤铜磁矿脉最多传导 3 跳！
    const visited = new Set([first]);
    const chain = [first];
    first.chargeCd = 2.6;
    first.arcGlow = 1.6;
    let cur = first;
    for (let hop = 0; hop < 3; hop++) {
      let next = null;
      let nextD = 340;
      for (let i = 0; i < props.length; i++) {
        const pr = props[i];
        if (!pr || visited.has(pr)) continue;
        if (pr.type !== 'copper_conductor' && pr.type !== 'magnet_vein' && pr.type !== 'thunder_pillar') continue;
        const d = Math.hypot(pr.x - cur.x, (pr.y - cur.y) * 1.15);
        if (d < nextD) { nextD = d; next = pr; }
      }
      if (!next) break;
      visited.add(next);
      next.arcGlow = 1.6;
      if (next.type === 'copper_conductor') next.chargeCd = 2.6;
      chain.push(next);
      const z1 = heightCache ? heightCache.sampleZ(cur.x, cur.y) : 2.0;
      const z2 = heightCache ? heightCache.sampleZ(next.x, next.y) : 2.0;
      chainArcs.push({
        x1: cur.x, y1: cur.y - 54, z1,
        x2: next.x, y2: next.y - (next.type === 'magnet_vein' ? 6 : 54), z2,
        life: 0.62, maxLife: 0.62, seed: Math.random() * 999,
      });
      cur = next;
    }

    stats.conductorChains += 1;
    if (!fromLightning) {
      onEffect?.({ type: 'thunder_chain_arc', x: first.x, y: first.y - 42, hops: chain.length });
    }

    // 导电链沿线震伤与麻痹敌兵
    if (Array.isArray(enemies)) {
      for (const node of chain) {
        for (const en of enemies) {
          if (!en || en.hiddenMigrated || en.animState === 'dead' || en.standDown || en.yielded) continue;
          if (Math.hypot(en.x - node.x, (en.y - node.y) * 1.2) <= 135) {
            en.posture = Math.min(en.maxPosture || 90, (en.posture || 0) + (en.isBoss ? 26 : 46));
            en.stunTimer = Math.max(en.stunTimer || 0, en.isBoss ? 0.85 : 1.65);
            en.hp = Math.max(1, (en.hp || 1) - (en.isBoss ? 18 : 28));
            en.hitFlash = 0.20;
          }
        }
      }
    }
    return chain.length;
  }

  function ringThunderBellNear(props, enemies, x, y, radius = 96, { onEffect = null } = {}) {
    if (!Array.isArray(props) || !props.length) return 0;
    let bell = null;
    let bestD = radius;
    for (let i = 0; i < props.length; i++) {
      const pr = props[i];
      if (!pr || pr.type !== 'thunder_bell') continue;
      if ((pr.ringCd || 0) > 0) continue;
      const d = Math.hypot(pr.x - x, (pr.y - y) * 1.2);
      if (d <= bestD) { bestD = d; bell = pr; }
    }
    if (!bell) return 0;

    bell.ringCd = 2.4;
    bell.ringAnim = 1.0;
    bellWards.push({ x: bell.x, y: bell.y, r: 290, life: 6.0, maxLife: 6.0 });
    if (bellWards.length > 4) bellWards.shift();
    stats.bellRings += 1;
    onEffect?.({ type: 'thunder_bell_ring', x: bell.x, y: bell.y - 36 });

    if (Array.isArray(enemies)) {
      for (const en of enemies) {
        if (!en || en.hiddenMigrated || en.animState === 'dead' || en.standDown || en.yielded) continue;
        if (Math.hypot(en.x - bell.x, (en.y - bell.y) * 1.2) <= 320) {
          en.posture = Math.min(en.maxPosture || 90, (en.posture || 0) + (en.isBoss ? 14 : 26));
          en.stunTimer = Math.max(en.stunTimer || 0, en.isBoss ? 0.35 : 0.95);
        }
      }
    }
    return 1;
  }

  function triggerLightningAt(x, y, { warnSec = 0.52, targetHero = false } = {}) {
    const z = heightCache ? heightCache.sampleZ(x, y) : 2.0;
    activeBolts.push({
      x, y, z,
      phase: 'warn',
      timer: warnSec,
      maxWarn: Math.max(0.12, warnSec),
      targetHero: Boolean(targetHero),
      resolved: false,
      seed: Math.random() * 999,
    });
    if (activeBolts.length > 6) activeBolts.shift();
    return true;
  }

  function update(dt, { hero, enemies, props, onEffect, onHeroHit } = {}) {
    if (!Number.isFinite(dt) || dt <= 0) return;

    // 衰减机关冷却与发光（仅在断雷峡谷/雷台附近或存在活跃雷弧/雷钟时扫描 props，零全图空转）
    const nearThunder = !hero || (hero.x >= 32500 && hero.y <= 17500);
    if (Array.isArray(props) && (nearThunder || chainArcs.length > 0 || bellWards.length > 0)) {
      for (let i = 0; i < props.length; i++) {
        const pr = props[i];
        if (!pr) continue;
        if ((pr.chargeCd || 0) > 0) pr.chargeCd = Math.max(0, pr.chargeCd - dt);
        if ((pr.overloadCd || 0) > 0) pr.overloadCd = Math.max(0, pr.overloadCd - dt);
        if ((pr.arcGlow || 0) > 0) pr.arcGlow = Math.max(0, pr.arcGlow - dt);
        if ((pr.ringCd || 0) > 0) pr.ringCd = Math.max(0, pr.ringCd - dt);
        if ((pr.ringAnim || 0) > 0) pr.ringAnim = Math.max(0, pr.ringAnim - dt);
      }
    }
    if (hero && (hero.thunderBladeTimer || 0) > 0) {
      hero.thunderBladeTimer = Math.max(0, hero.thunderBladeTimer - dt);
    }

    for (let i = chainArcs.length - 1; i >= 0; i--) {
      chainArcs[i].life -= dt;
      if (chainArcs[i].life <= 0) chainArcs.splice(i, 1);
    }
    for (let i = bellWards.length - 1; i >= 0; i--) {
      bellWards[i].life -= dt;
      if (bellWards[i].life <= 0) bellWards.splice(i, 1);
    }

    // 更新活跃落雷（预警 -> 落雷劈击 -> 消散）
    for (let i = activeBolts.length - 1; i >= 0; i--) {
      const b = activeBolts[i];
      b.timer -= dt;
      if (b.phase === 'warn' && b.targetHero && hero && b.timer > 0.24) {
        b.x = hero.x;
        b.y = hero.y;
        b.z = heightCache ? heightCache.sampleZ(b.x, b.y) : b.z;
      }
      if (b.phase === 'warn' && b.timer <= 0) {
        b.phase = 'strike';
        b.timer = 0.34;
        resolveBoltImpact(b, { hero, enemies, props, onEffect, onHeroHit });
      } else if (b.phase === 'strike' && b.timer <= 0) {
        activeBolts.splice(i, 1);
      }
    }

    // 紫电雷台环境自然引雷（优先劈向近旁古铜引雷柱，营造沉浸压迫感但不乱劈休整营火！）
    if (hero && isInThunderRegion(hero.x, hero.y)) {
      ambientStrikeCd -= dt;
      if (ambientStrikeCd <= 0) {
        ambientStrikeCd = 5.4 + Math.random() * 4.2;
        if (Array.isArray(props) && activeBolts.length < 2) {
          let bestCond = null;
          let bestD = 560;
          for (let i = 0; i < props.length; i++) {
            const pr = props[i];
            if (!pr || pr.type !== 'copper_conductor') continue;
            const d = Math.hypot(pr.x - hero.x, pr.y - hero.y);
            if (d > 110 && d < bestD) { bestD = d; bestCond = pr; }
          }
          if (bestCond) {
            triggerLightningAt(bestCond.x, bestCond.y, { warnSec: 0.95, targetHero: false });
          }
        }
      }
    }
  }

  function drawGroundLayer(ctx, { viewRect, time = 0, renderMode = 'color' } = {}) {
    if (renderMode === 'ink_domain') return;
    const inView = (x, y, pad = 320) => (
      !viewRect || (x >= viewRect.x1 - pad && x <= viewRect.x2 + pad && y >= viewRect.y1 - pad && y <= viewRect.y2 + pad)
    );

    // 1) 避雷古铜铃 6s 清鸣卸电保护环
    for (let i = 0; i < bellWards.length; i++) {
      const w = bellWards[i];
      if (!inView(w.x, w.y, w.r + 40)) continue;
      const elev = (heightCache ? heightCache.sampleZ(w.x, w.y) : 2.0) * CLIFF_H;
      const a = clamp(w.life / 1.2, 0, 1) * 0.58;
      const pulse = 0.96 + 0.04 * Math.sin(time * 5.2);
      ctx.save();
      ctx.strokeStyle = `rgba(176, 214, 186, ${a.toFixed(3)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(w.x, w.y - elev, w.r * pulse, w.r * 0.44 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(226, 206, 146, ${(a * 0.55).toFixed(3)})`;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.ellipse(w.x, w.y - elev, w.r * 0.84, w.r * 0.37, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 2) 落雷地面紫墨预警圈（非硬边正圆：双层断续焦墨紫电纹！）
    for (let i = 0; i < activeBolts.length; i++) {
      const b = activeBolts[i];
      if (b.phase !== 'warn' || !inView(b.x, b.y, 160)) continue;
      const elev = (b.z ?? 2.0) * CLIFF_H;
      const prog = clamp(1 - b.timer / Math.max(0.05, b.maxWarn), 0, 1);
      const r = 74 * (1.18 - prog * 0.36);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(182, 148, 255, ${(0.35 + prog * 0.55).toFixed(3)})`;
      ctx.lineWidth = 2.0 + prog * 1.4;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y - elev, r, r * 0.44, 0, time * 3.0, time * 3.0 + Math.PI * 1.55);
      ctx.stroke();
      ctx.strokeStyle = `rgba(232, 220, 255, ${(0.45 + prog * 0.45).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y - elev, r * 0.52, r * 0.23, 0, -time * 4.2, -time * 4.2 + Math.PI * 1.25);
      ctx.stroke();
      ctx.restore();
    }
  }

  function collectDepthDrawables(drawQueue, { viewRect, time = 0, renderMode = 'color' } = {}) {
    for (let i = 0; i < scenicFlora.length; i++) {
      const p = scenicFlora[i];
      if (viewRect && (p.x < viewRect.x1 - 240 || p.x > viewRect.x2 + 240 || p.y < viewRect.y1 - 240 || p.y > viewRect.y2 + 240)) continue;
      drawQueue.push({
        sortY: p.y + (p.type === 'thunder_scree_rock' || p.type === 'magnet_vein' ? -14 : 0),
        draw(ctx) {
          drawContinentPropInk(ctx, p, {
            time,
            windGust: 1.0,
            renderMode,
            elevPx: (p.terrainZ ?? 2.0) * CLIFF_H,
            spriteBank,
          });
        },
      });
    }
  }

  function renderForeground(ctx, { camX, camY, viewW, viewH, zoom = 1, time = 0, renderMode = 'color' } = {}) {
    if (renderMode === 'ink_domain') return;

    // 1) 链式导电苍紫电弧（水墨折线 + 柔和外光）
    for (let i = 0; i < chainArcs.length; i++) {
      const arc = chainArcs[i];
      const a = clamp(arc.life / arc.maxLife, 0, 1);
      const sx1 = arc.x1;
      const sy1 = arc.y1 - (arc.z1 ?? 2.0) * CLIFF_H;
      const sx2 = arc.x2;
      const sy2 = arc.y2 - (arc.z2 ?? 2.0) * CLIFF_H;
      const segs = 7;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const drawZig = (color, width) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(sx1, sy1);
        for (let k = 1; k < segs; k++) {
          const u = k / segs;
          const jit = Math.sin(arc.seed + k * 9.3 + time * 42) * 16 * Math.sin(u * Math.PI);
          const mx = sx1 + (sx2 - sx1) * u;
          const my = sy1 + (sy2 - sy1) * u + jit;
          ctx.lineTo(mx, my);
        }
        ctx.lineTo(sx2, sy2);
        ctx.stroke();
      };
      drawZig(`rgba(138, 96, 232, ${(a * 0.55).toFixed(3)})`, 6.5);
      drawZig(`rgba(232, 222, 255, ${(a * 0.96).toFixed(3)})`, 2.2);
      ctx.restore();
    }

    // 2) 天降紫电雷柱
    for (let i = 0; i < activeBolts.length; i++) {
      const b = activeBolts[i];
      if (b.phase !== 'strike') continue;
      const a = clamp(b.timer / 0.34, 0, 1);
      const gy = b.y - (b.z ?? 2.0) * CLIFF_H;
      const topY = gy - 440;
      ctx.save();
      ctx.lineCap = 'round';
      const drawBolt = (color, width) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(b.x + Math.sin(b.seed) * 28, topY);
        for (let k = 1; k < 9; k++) {
          const u = k / 9;
          const ox = Math.sin(b.seed + k * 7.1 + time * 30) * 24 * Math.sin(u * Math.PI);
          ctx.lineTo(b.x + ox, topY + (gy - topY) * u);
        }
        ctx.lineTo(b.x, gy);
        ctx.stroke();
      };
      drawBolt(`rgba(146, 108, 248, ${(a * 0.52).toFixed(3)})`, 11);
      drawBolt(`rgba(244, 238, 255, ${(a * 0.96).toFixed(3)})`, 3.2);
      ctx.restore();
    }

    // 3) 紫电雷台微弱静电微粒（仅在雷台域内绘制）
    if (!isInThunderRegion(camX, camY)) return;
    const hw = (viewW / Math.max(0.5, zoom)) * 0.56;
    const hh = (viewH / Math.max(0.5, zoom)) * 0.56;
    ctx.save();
    for (let i = 0; i < staticMotes.length; i++) {
      const m = staticMotes[i];
      const px = camX - hw + ((m.u + time * m.spd * 0.08) % 1) * hw * 2;
      const py = camY - hh + ((m.v - time * m.spd * 0.05 + 10) % 1) * hh * 2;
      const flick = 0.25 + 0.55 * Math.max(0, Math.sin(time * 6.5 + m.phase));
      ctx.fillStyle = `rgba(196, 172, 255, ${(flick * 0.42).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, py, m.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  return {
    scenicFlora,
    update,
    drawGroundLayer,
    collectDepthDrawables,
    renderForeground,
    triggerConductorNear,
    ringThunderBellNear,
    triggerLightningAt,
    isPointProtectedByBell,
    getStats: () => ({ ...stats, activeBoltCount: activeBolts.length, bellWardCount: bellWards.length, chainArcCount: chainArcs.length }),
    resetStats: () => {
      stats = { conductorChains: 0, bellRings: 0, lightningStrikes: 0, robeMitigated: 0, lightningParries: 0 };
      activeBolts.length = 0;
      chainArcs.length = 0;
      bellWards.length = 0;
    },
  };
}
