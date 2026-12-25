// Phase 3: 四问据点文法引擎（Encounter Grammar）+ 营地生态作息 + 多解法地形交互 + 战后演化
// 每个据点与轻量点位严禁手写孤立绝对坐标：统一以 anchor + 相对偏移 (dx, dy) 声明，由本模块贴合真实高度场实例化。

import { clamp } from '../core/math.js';
import { CLIFF_H, MAX_NORTH_BACKFACE_NY, MAX_WALKABLE_SLOPE } from '../terrain/continentSpec.js';

export const ECOLOGY_ROUTINES = Object.freeze({
  searching_refugees: { label: '搜捕流民', patrolSpeed: 68, pauseSec: 2.2, banterInterval: 6.5 },
  camp_patrol: { label: '营寨巡逻', patrolSpeed: 74, pauseSec: 1.8, banterInterval: 7.5 },
  sentry_watch: { label: '高台警戒', patrolSpeed: 42, pauseSec: 3.4, banterInterval: 8.5 },
  drunk_brawl: { label: '饮酒喧哗', patrolSpeed: 48, pauseSec: 2.8, banterInterval: 5.5 },
  escort_convoy: { label: '押运巡视', patrolSpeed: 78, pauseSec: 1.5, banterInterval: 7.0 },
  pillaging_caravan: { label: '劫掠商队', patrolSpeed: 72, pauseSec: 2.0, banterInterval: 6.2 },
  foraging: { label: '拾柴汲水', patrolSpeed: 62, pauseSec: 2.5, banterInterval: 9.0 },
  shrine_guard: { label: '守祠戒备', patrolSpeed: 54, pauseSec: 3.0, banterInterval: 8.0 },
  guarding_grain: { label: '看守官粮', patrolSpeed: 60, pauseSec: 2.4, banterInterval: 7.2 },
  patrolling_oil_trench: { label: '巡守火油沟', patrolSpeed: 66, pauseSec: 2.0, banterInterval: 7.0 },
  burning_granary: { label: '焚营戒严', patrolSpeed: 64, pauseSec: 2.0, banterInterval: 6.8 },
  boss_iron_gate: { label: '铁闸重甲守关', patrolSpeed: 50, pauseSec: 3.0, banterInterval: 8.2 },
  citadel_front_shield_wall: { label: '总坛玄铁盾阵', patrolSpeed: 46, pauseSec: 3.2, banterInterval: 8.4 },
  citadel_rampart_alert: { label: '总坛箭楼戒备', patrolSpeed: 56, pauseSec: 2.6, banterInterval: 7.6 },
  rainforest_patrol: { label: '雨林藤寨巡防', patrolSpeed: 72, pauseSec: 2.1, banterInterval: 7.4 },
  miasma_ritual: { label: '碧渊瘴坛静修', patrolSpeed: 52, pauseSec: 3.2, banterInterval: 8.6 },
  steppe_watch: { label: '牧野长风巡哨', patrolSpeed: 76, pauseSec: 2.0, banterInterval: 7.2 },
  steppe_boss: { label: '古牧巨石阵候战', patrolSpeed: 54, pauseSec: 3.0, banterInterval: 8.8 },
  temple_silent: { label: '引雷古庙静守', patrolSpeed: 0, pauseSec: 6.0, banterInterval: 14.0 },
  thunder_patrol: { label: '磁矿裂谷巡雷', patrolSpeed: 64, pauseSec: 2.8, banterInterval: 8.4 },
  thunder_boss: { label: '天穹雷坛候战', patrolSpeed: 56, pauseSec: 3.0, banterInterval: 9.2 },
});

/**
 * 校验单个流域规格对象是否满足四问文法硬红线：
 * - 所有精雕据点 (strongholds) 必须具备 beacons >= 1、scene.routine & overhearLines、approaches >= 2、aftermath.clearFact；
 * - 所有实体与物件 ID 全域唯一；
 */
export function validateRegionSpec(regionSpec, seenIds = new Set()) {
  const errors = [];
  if (!regionSpec || !regionSpec.id) {
    errors.push('Region spec missing id');
    return errors;
  }

  for (const sh of regionSpec.strongholds || []) {
    if (!sh.id || seenIds.has(sh.id)) {
      errors.push(`[${regionSpec.id}] Duplicate or missing stronghold id: ${sh.id}`);
    } else {
      seenIds.add(sh.id);
    }
    if (!sh.anchor || !Number.isFinite(sh.anchor.x) || !Number.isFinite(sh.anchor.y)) {
      errors.push(`[${sh.id}] Missing valid anchor {x, y}`);
    }
    if (!Array.isArray(sh.beacons) || sh.beacons.length < 1) {
      errors.push(`[${sh.id}] Stronghold must declare >= 1 beacon (远处为何值得去)`);
    }
    if (!sh.scene || !ECOLOGY_ROUTINES[sh.scene.routine]) {
      errors.push(`[${sh.id}] Invalid or missing scene.routine: ${sh.scene?.routine}`);
    }
    if (!Array.isArray(sh.scene?.overhearLines) || sh.scene.overhearLines.length < 1) {
      errors.push(`[${sh.id}] Stronghold must declare >= 1 overhearLines entry`);
    }
    if (!Array.isArray(sh.approaches) || sh.approaches.length < 2) {
      errors.push(`[${sh.id}] Stronghold must declare >= 2 distinct approaches`);
    }
    if (!sh.aftermath || !sh.aftermath.clearFact) {
      errors.push(`[${sh.id}] Stronghold missing aftermath.clearFact`);
    }
  }

  for (const mb of regionSpec.microbeats || []) {
    if (!mb.id || seenIds.has(mb.id)) {
      errors.push(`[${regionSpec.id}] Duplicate or missing microbeat id: ${mb.id}`);
    } else {
      seenIds.add(mb.id);
    }
    if (!mb.anchor || !Number.isFinite(mb.anchor.x) || !Number.isFinite(mb.anchor.y)) {
      errors.push(`[${mb.id}] Missing valid anchor {x, y}`);
    }
  }

  return errors;
}

/**
 * 将相对坐标 (anchor + dx, dy) 展开为带真实海拔 (terrainZ) 的运行时物件、信标与敌兵清单
 */
export function expandRegionSpec(regionSpec, sampleZ) {
  const props = [];
  const beacons = [];
  const enemySpecs = [];
  const strongholds = [];
  const reeds = [];
  const storySpots = [];
  const bladeScars = [];
  const travelers = [];
  const portals = [];

  const pushProp = (p, ax, ay, ownerId) => {
    const x = ax + (p.dx || 0);
    const y = ay + (p.dy || 0);
    const terrainZ = sampleZ(x, y);
    const normType = p.type === 'barricade' ? 'wood_barricade' : p.type;
    const item = {
      ...p,
      type: normType,
      id: p.id || `${ownerId}_prop_${props.length}`,
      ownerId,
      x,
      y,
      terrainZ,
      intact: p.intact !== undefined ? p.intact : true,
      hp: p.hp !== undefined ? p.hp : (normType === 'pillar' ? 36 : (normType === 'wood_barricade' || normType === 'war_drum') ? 24 : 100),
      maxHp: p.hp !== undefined ? p.hp : (normType === 'pillar' ? 36 : (normType === 'wood_barricade' || normType === 'war_drum') ? 24 : 100),
    };
    if (item.type === 'reed_patch') {
      reeds.push(item);
    } else if (item.type === 'story_spot') {
      storySpots.push(item);
    } else if (item.type === 'blade_scar') {
      bladeScars.push(item);
    } else if (item.type === 'traveler') {
      travelers.push(item);
    } else if (item.type === 'portal') {
      portals.push(item);
    } else {
      props.push(item);
    }
  };

  const expandUnit = (unit, isStronghold) => {
    const ax = unit.anchor.x;
    const ay = unit.anchor.y;
    const enemyIds = [];

    for (const bc of unit.beacons || []) {
      const bx = ax + (bc.dx || 0);
      const by = ay + (bc.dy || 0);
      beacons.push({
        ...bc,
        ownerId: unit.id,
        x: bx,
        y: by,
        terrainZ: sampleZ(bx, by),
      });
    }

    for (const p of unit.props || []) {
      pushProp(p, ax, ay, unit.id);
    }

    for (const e of unit.enemies || []) {
      const ex = ax + (e.dx || 0);
      const ey = ay + (e.dy || 0);
      const eid = e.id || `${unit.id}_en_${enemySpecs.length}`;
      enemyIds.push(eid);
      const patrolPts = (e.patrolOffsets || []).map(([pdx, pdy]) => ({
        x: ax + pdx,
        y: ay + pdy,
      }));
      enemySpecs.push({
        ...e,
        id: eid,
        key: eid,
        ownerId: unit.id,
        regionId: regionSpec.id,
        x: ex,
        y: ey,
        terrainZ: sampleZ(ex, ey),
        patrolPts,
      });
    }

    if (isStronghold) {
      strongholds.push({
        id: unit.id,
        name: unit.name,
        regionId: regionSpec.id,
        anchor: { x: ax, y: ay, terrainZ: sampleZ(ax, ay) },
        radius: unit.radius || 640,
        scene: unit.scene,
        approaches: unit.approaches,
        aftermath: unit.aftermath,
        enemyIds,
        banterTimer: 2.5 + (strongholds.length % 4) * 1.4,
        banterIdx: 0,
        cleared: false,
      });
    }
  };

  for (const sh of regionSpec.strongholds || []) expandUnit(sh, true);
  for (const mb of regionSpec.microbeats || []) expandUnit(mb, false);
  for (const landmark of regionSpec.landmarks || []) expandUnit(landmark, false);

  return {
    regionId: regionSpec.id,
    props,
    beacons,
    enemySpecs,
    strongholds,
    reeds,
    storySpots,
    bladeScars,
    travelers,
    portals,
  };
}

/**
 * 实时驱动附近据点的生态对白与战后状态演化（零轮询全图，仅处理距离玩家 <= 1350 px 的据点）
 */
export function updateEncounterEcology(strongholds, {
  hero,
  enemiesById,
  worldFacts,
  dt,
  onStrongholdCleared = null,
}) {
  if (!hero || !strongholds) return;

  for (let i = 0; i < strongholds.length; i++) {
    const sh = strongholds[i];
    if (!sh.cleared && sh.aftermath?.clearFact && worldFacts && worldFacts.has(sh.aftermath.clearFact)) {
      sh.cleared = true;
    }
    const dist = Math.hypot(hero.x - sh.anchor.x, hero.y - sh.anchor.y);
    if (dist > 1450) continue;

    // 1. 核查据点敌兵存活与告警状态
    let aliveCount = 0;
    let inCombatCount = 0;
    const calmSpeakers = [];
    for (let j = 0; j < sh.enemyIds.length; j++) {
      const en = enemiesById.get(sh.enemyIds[j]);
      if (!en || en.animState === 'dead') continue;
      aliveCount += 1;
      if (en.alertState === 'combat') inCombatCount += 1;
      else calmSpeakers.push(en);
    }

    // 2. 据点清空永久演化
    if (!sh.cleared && sh.enemyIds.length > 0 && aliveCount === 0) {
      sh.cleared = true;
      if (sh.aftermath?.clearFact && worldFacts) {
        const newlyCleared = worldFacts.set(sh.aftermath.clearFact, true);
        if (newlyCleared && onStrongholdCleared) {
          onStrongholdCleared(sh);
        }
      }
      continue;
    }

    // 3. 若玩家处于潜行/隐匿偷听距离内，轮播营地生态偷听台词
    if (inCombatCount > 0) {
      if (sh.aftermath?.onCombatAlertFact && worldFacts) {
        worldFacts.set(sh.aftermath.onCombatAlertFact, true);
      }
      continue;
    }

    if (dist <= sh.radius + 260 && calmSpeakers.length > 0 && sh.scene?.overhearLines?.length > 0) {
      const routine = ECOLOGY_ROUTINES[sh.scene.routine] || ECOLOGY_ROUTINES.camp_patrol;
      sh.banterTimer -= dt;
      if (sh.banterTimer <= 0) {
        sh.banterTimer = routine.banterInterval;
        const lineEntry = sh.scene.overhearLines[sh.banterIdx % sh.scene.overhearLines.length];
        sh.banterIdx += 1;
        const speaker = calmSpeakers[sh.banterIdx % calmSpeakers.length];
        if (speaker && (!speaker.murmur || speaker.murmur.life <= 0.1)) {
          speaker.murmur = {
            text: Array.isArray(lineEntry) ? lineEntry[1] : String(lineEntry),
            life: 3.4,
            maxLife: 3.4,
          };
        }
        // 若主角在芦苇掩体中偷听完整一轮，解锁潜行探明线索
        if (hero.inStealthCover && sh.banterIdx >= sh.scene.overhearLines.length && sh.aftermath?.onStealthFollowFact && worldFacts) {
          worldFacts.set(sh.aftermath.onStealthFollowFact, true);
        }
      }
    }
  }
}

/**
 * 渲染远处可见的视觉信标（白炊烟 / 黑焚烟 / 巡逻灯火 / 丹霞经幡）
 */
export function drawEncounterBeacons(ctx, beacons, { camX, camY, viewW, viewH, zoom, time, clearedOwnerIds = null, sprites = null }) {
  const halfW = (viewW * 0.5) / zoom + 560;
  const halfH = (viewH * 0.5) / zoom + 720;

  for (let i = 0; i < beacons.length; i++) {
    const bc = beacons[i];
    const ownerCleared = Boolean(clearedOwnerIds && bc.ownerId && clearedOwnerIds.has(bc.ownerId));
    // 据点肃清后，敌军红旗与警戒巡灯自动撤除，浓黑焚烟化作安宁淡白炊烟！
    if (ownerCleared && (bc.type === 'red_banner' || bc.type === 'patrol_lantern')) continue;
    const sx = bc.x;
    const sy = bc.y - (bc.terrainZ || 0) * CLIFF_H;
    if (!Number.isFinite(sx) || !Number.isFinite(sy)) continue;
    if (sx < camX - halfW || sx > camX + halfW || sy < camY - halfH || sy > camY + halfH) continue;

    ctx.save();
    if (bc.type === 'white_smoke' || bc.type === 'black_smoke') {
      const isDark = bc.type === 'black_smoke' && !ownerCleared;
      const plumeH = Math.max(bc.height || 340, 340);
      for (let k = 0; k < 6; k++) {
        const phase = (time * 0.21 + k / 6 + i * 0.13) % 1;
        const rise = phase * plumeH;
        const drift = Math.sin(time * 0.85 + k * 1.35 + i) * (16 + phase * 44) + phase * 34;
        const r = 18 + phase * 48;
        const alpha = Math.sin(phase * Math.PI) * (isDark ? 0.34 : 0.29);
        const grad = ctx.createRadialGradient(sx + drift, sy - rise, 2, sx + drift, sy - rise, r);
        grad.addColorStop(0, isDark ? `rgba(34, 26, 22, ${alpha.toFixed(3)})` : `rgba(246, 240, 226, ${alpha.toFixed(3)})`);
        grad.addColorStop(1, isDark ? 'rgba(34, 26, 22, 0)' : 'rgba(246, 240, 226, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(sx + drift, sy - rise, r * 1.28, r * 0.88, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (bc.type === 'patrol_lantern' || bc.type === 'warm_brazier') {
      const flick = 0.88 + Math.sin(time * 7.5 + i * 2.1) * 0.12;
      const g = ctx.createRadialGradient(sx, sy - 28, 3, sx, sy - 28, 56 * flick);
      g.addColorStop(0, 'rgba(255, 186, 88, 0.44)');
      g.addColorStop(1, 'rgba(255, 130, 44, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy - 28, 56 * flick, 0, Math.PI * 2);
      ctx.fill();
    } else if (bc.type === 'red_banner') {
      const wave = Math.sin(time * 4.0 + i * 1.3) * 7.5;
      const wave2 = Math.cos(time * 5.6 + i) * 3.0;
      const poleSp = sprites && sprites.getBannerPole ? sprites.getBannerPole() : null;
      if (poleSp && poleSp.canvas) {
        ctx.drawImage(poleSp.canvas, sx - poleSp.ax, sy - poleSp.ay);
      } else {
        ctx.strokeStyle = '#2d231b';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - 82); ctx.stroke();
      }
      // 玄墨王城内 (sx > 25000) 自动升格为「玄墨龙纹残旗」（墨黑底 + 朱砂金龙纹 + 更大旗幅！）
      const isImperial = sx > 25000;
      const fLen = isImperial ? 52 : 40;
      const fBot = isImperial ? 40 : 49;
      const fg = ctx.createLinearGradient(sx, sy - 82, sx + fLen, sy - fBot + wave);
      if (isImperial) {
        fg.addColorStop(0, 'rgba(28, 26, 32, 0.97)');
        fg.addColorStop(0.55, 'rgba(46, 22, 24, 0.94)');
        fg.addColorStop(1, 'rgba(128, 28, 24, 0.88)');
      } else {
        fg.addColorStop(0, 'rgba(166, 38, 28, 0.95)');
        fg.addColorStop(0.55, 'rgba(134, 28, 22, 0.92)');
        fg.addColorStop(1, 'rgba(84, 20, 16, 0.84)');
      }
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(sx + 1, sy - 82);
      ctx.quadraticCurveTo(sx + fLen * 0.5, sy - 78 + wave * 0.55, sx + fLen, sy - 68 + wave);
      ctx.lineTo(sx + fLen * 0.82, sy - 57 + wave * 0.85 + wave2 * 0.4);
      ctx.lineTo(sx + fLen * 0.94, sy - fBot + wave * 0.92);
      ctx.quadraticCurveTo(sx + fLen * 0.46, sy - fBot - 4 + wave * 0.45, sx + 1, sy - fBot - 2);
      ctx.closePath();
      ctx.fill();
      // 鎏金旗边（王城旗面额外绘游龙金纹）
      ctx.strokeStyle = isImperial ? 'rgba(232, 186, 94, 0.72)' : 'rgba(226, 178, 102, 0.42)';
      ctx.lineWidth = isImperial ? 1.35 : 1.0;
      ctx.beginPath();
      ctx.moveTo(sx + 2, sy - 81);
      ctx.quadraticCurveTo(sx + fLen * 0.48, sy - 77 + wave * 0.52, sx + fLen * 0.94, sy - 68 + wave * 0.95);
      ctx.stroke();
      if (isImperial) {
        ctx.strokeStyle = 'rgba(236, 192, 98, 0.65)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(sx + 9, sy - 64 + wave * 0.2);
        ctx.bezierCurveTo(sx + 19, sy - 74 + wave * 0.4, sx + 26, sy - 50 + wave * 0.6, sx + 38, sy - 60 + wave * 0.8);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

/** 校验某批点位坐标在真实连续高度场上的坡度、北向背坡折返(规则 R2)与海拔合法性（供 tools/validate_world.mjs 复用） */
export function auditExpandedRegion(expanded, sampleZ, sampleSlope, sampleGrad = null) {
  const issues = [];
  for (const e of expanded.enemySpecs) {
    const z = sampleZ(e.x, e.y);
    const sl = sampleSlope(e.x, e.y);
    const gr = sampleGrad ? sampleGrad(e.x, e.y) : null;
    if (z > 2.72) {
      issues.push(`Enemy ${e.id} inside L3 peak (x=${e.x}, y=${e.y}, z=${z.toFixed(2)})`);
    }
    if (sl > MAX_WALKABLE_SLOPE) {
      issues.push(`Enemy ${e.id} on unwalkable cliff slope (x=${e.x}, y=${e.y}, slope=${sl.toFixed(4)})`);
    }
    if (gr && gr.dy > MAX_NORTH_BACKFACE_NY) {
      issues.push(`Enemy ${e.id} on R2 north backface (x=${e.x}, y=${e.y}, ny=${gr.dy.toFixed(4)})`);
    }
    for (let k = 0; k < e.patrolPts.length; k++) {
      const pt = e.patrolPts[k];
      const pz = sampleZ(pt.x, pt.y);
      const psl = sampleSlope(pt.x, pt.y);
      const pgr = sampleGrad ? sampleGrad(pt.x, pt.y) : null;
      if (pz > 2.72 || psl > MAX_WALKABLE_SLOPE || (pgr && pgr.dy > MAX_NORTH_BACKFACE_NY)) {
        issues.push(`Enemy ${e.id} patrol[${k}] unwalkable (x=${pt.x}, y=${pt.y}, z=${pz.toFixed(2)}, slope=${psl.toFixed(4)})`);
      }
    }
  }
  for (const p of [...expanded.props, ...expanded.storySpots, ...expanded.bladeScars, ...expanded.travelers, ...expanded.portals]) {
    const z = sampleZ(p.x, p.y);
    const sl = sampleSlope(p.x, p.y);
    if (z > 2.72) {
      issues.push(`Prop ${p.id} inside L3 peak (x=${p.x}, y=${p.y}, z=${z.toFixed(2)})`);
    }
    if ((p.type === 'portal' || p.type === 'traveler' || p.type === 'blade_scar' || p.type === 'tea_shed') && sl > MAX_WALKABLE_SLOPE) {
      issues.push(`Interactive prop ${p.id} on steep slope (x=${p.x}, y=${p.y}, slope=${sl.toFixed(4)})`);
    }
  }
  return issues;
}
