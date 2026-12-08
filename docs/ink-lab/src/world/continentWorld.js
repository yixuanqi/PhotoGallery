// Phase 3: 32,000 × 19,000 连续大陆主世界运行时桥接器
// 统筹 Layer 0/1/2 三级流式地形、崖后遮挡、天际线、四时辰零重烘调色、12 处独立营火、
// 东崖吊桥与三面绝壁降索、四问据点文法、1024×1024 实体流式器与水墨物件渲染。

import { clamp, lerp } from '../core/math.js';
import { createSpatialHash } from '../core/spatialHash.js';
import { CAMPFIRE_DEFS, CAMPFIRE_IDS, DEFAULT_CAMPFIRE_ID } from '../core/saveMemory.js';
import {
  CLIFF_H,
  CONTINENT_BRIDGES,
  CONTINENT_GATES,
  resolveBasinAtPoint,
  WORLD_H,
  WORLD_W,
} from '../terrain/continentSpec.js';
import { createMacroLut } from '../terrain/macroLut.js';
import { createHeightTileCache } from '../terrain/heightTileCache.js';
import { TERRAIN_STYLES } from '../terrain/chunkBaker.js';
import { createVisualChunkCache } from '../terrain/visualChunkCache.js';
import { createCliffOcclusionCompositor } from '../terrain/cliffOcclusion.js';
import { drawOverlookSkylineLayer, drawValleyMistLayer } from '../terrain/skylineLayer.js';
import { drawTimeGradingOverlay } from '../render/timeGrading.js';
import {
  drawContinentBridges,
  drawContinentGatesInk,
  drawContinentPropInk,
} from '../render/continentPropsRenderer.js';
import { resolveWorldRappelPosts } from '../physics/rappelSystem.js';
import { createEntityStreamer } from './entityStreamer.js';
import {
  drawEncounterBeacons,
  expandRegionSpec,
  updateEncounterEcology,
} from './encounterGrammar.js';
import { ALL_REGION_SPECS } from './regions/index.js';
import { computeCitadelBattleState } from '../narrative/citadelBattleState.js';

export const CONTINENT_BOUNDS = Object.freeze({
  x1: 1420,
  y1: 1420,
  x2: WORLD_W - 1420,
  y2: WORLD_H - 1420,
});

export function buildFactsProxy(worldFacts) {
  const has = (k) => (worldFacts ? worldFacts.has(k) : false);
  const devDecree = typeof window !== 'undefined' && window.location
    && (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost')
    && window.location.search.includes('decree=1');
  const ironDecree = devDecree || has('has_iron_decree') || has('boss_defeated') || has('boss_spared');
  return {
    has_iron_decree: ironDecree,
    dropped_cliff_zipline: has('dropped_cliff_zipline'),
    opened_canal_maintenance_gate: has('opened_canal_maintenance_gate'),
    flooded_citadel_armory: has('flooded_citadel_armory'),
    has(k) {
      if (k === 'has_iron_decree') return ironDecree;
      return has(k);
    },
  };
}

export function createContinentWorld({ styleId = 'C' } = {}) {
  const macroLut = createMacroLut({ buildOverviewCanvas: true });
  const heightCache = createHeightTileCache({ minCapacity: 32 });
  const visualCache = createVisualChunkCache({ macroLut, heightCache, minCapacity: 64, styleId });
  // Phase 5 Style E 专属预烘池（仅驻留当前 Boss 竞技场分块，绝不清主缓存，战中重烘 0 次！）
  const domainVisualCache = createVisualChunkCache({ macroLut, heightCache, minCapacity: 24, styleId: 'E' });
  const cliffOcclusion = createCliffOcclusionCompositor();
  const rappelPosts = resolveWorldRappelPosts(heightCache);
  const entityStreamer = createEntityStreamer({ activeRadius: 1950, sleepRadius: 2550, maxActiveCombat: 8 });

  const sampleZFast = (x, y) => macroLut.sampleMacroZ(x, y);

  // 展开 Phase 5 全大陆 7 大流域模块（6 大主流域 + 4 条过渡带，合计 26 据点 / 48 轻量 / 234 敌兵 + 5 首领）
  const regionSpecs = ALL_REGION_SPECS;
  const allProps = [];
  const allBeacons = [];
  const allEnemySpecs = [];
  const allStrongholds = [];
  const allReeds = [];
  const allStorySpots = [];
  const allBladeScars = [];
  const allTravelers = [];
  const allPortals = [];

  for (const spec of regionSpecs) {
    const exp = expandRegionSpec(spec, sampleZFast);
    allProps.push(...exp.props);
    allBeacons.push(...exp.beacons);
    allEnemySpecs.push(...exp.enemySpecs);
    allStrongholds.push(...exp.strongholds);
    allReeds.push(...exp.reeds);
    allStorySpots.push(...exp.storySpots);
    allBladeScars.push(...exp.bladeScars);
    allTravelers.push(...exp.travelers);
    allPortals.push(...exp.portals);
  }

  // === 残墙/巨岩/石柱/箭楼/断车 512×512 空间掩体与视线遮挡索引（Step 2） ===
  const coverHash = createSpatialHash(512);
  const coverObstacles = [];

  function buildPropCoverFootprint(p) {
    if (!p || !p.type) return null;
    const sc = p.scale || 1;
    if (p.type === 'ruined_wall') {
      const hw = Math.max(24, (p.w || 140) * 0.46);
      return { x1: p.x - hw, y1: p.y - 12, x2: p.x + hw, y2: p.y + 10, coverKind: 'half', prop: p };
    }
    if (p.type === 'cart_wreck') {
      return { x1: p.x - 34, y1: p.y - 14, x2: p.x + 34, y2: p.y + 12, coverKind: 'half', prop: p };
    }
    if (p.type === 'wood_barricade') {
      return { x1: p.x - 32, y1: p.y - 12, x2: p.x + 32, y2: p.y + 10, coverKind: 'half', prop: p };
    }
    if (p.type === 'rock') {
      const rx = 25 * sc;
      const ry = 12 * sc;
      return { x1: p.x - rx, y1: p.y - ry, x2: p.x + rx, y2: p.y + ry * 0.85, coverKind: sc >= 1.15 ? 'full' : 'half', prop: p };
    }
    if (p.type === 'pillar') {
      return { x1: p.x - 16, y1: p.y - 10, x2: p.x + 16, y2: p.y + 10, coverKind: 'full', prop: p };
    }
    if (p.type === 'watchtower') {
      return { x1: p.x - 32, y1: p.y - 15, x2: p.x + 32, y2: p.y + 12, coverKind: 'full', prop: p };
    }
    if (p.type === 'gate_tower') {
      return { x1: p.x - 42, y1: p.y - 18, x2: p.x + 42, y2: p.y + 14, coverKind: 'full', prop: p };
    }
    return null;
  }

  for (let i = 0; i < allProps.length; i++) {
    const ob = buildPropCoverFootprint(allProps[i]);
    if (ob) {
      coverObstacles.push(ob);
      coverHash.insertBounds(ob, ob.x1, ob.y1, ob.x2, ob.y2);
    }
  }

  function isCoverObstacleActive(ob) {
    const p = ob && ob.prop;
    if (!p) return false;
    if ((p.type === 'pillar' || p.type === 'wood_barricade') && p.hp != null && p.hp <= 0) return false;
    return true;
  }

  function segmentIntersectsBox(ax, ay, bx, by, x1, y1, x2, y2) {
    const dx = bx - ax;
    const dy = by - ay;
    let t0 = 0;
    let t1 = 1;
    if (Math.abs(dx) < 1e-6) {
      if (ax < x1 || ax > x2) return false;
    } else {
      const inv = 1 / dx;
      let tx0 = (x1 - ax) * inv;
      let tx1 = (x2 - ax) * inv;
      if (tx0 > tx1) { const tmp = tx0; tx0 = tx1; tx1 = tmp; }
      t0 = Math.max(t0, tx0);
      t1 = Math.min(t1, tx1);
      if (t0 > t1) return false;
    }
    if (Math.abs(dy) < 1e-6) {
      if (ay < y1 || ay > y2) return false;
    } else {
      const inv = 1 / dy;
      let ty0 = (y1 - ay) * inv;
      let ty1 = (y2 - ay) * inv;
      if (ty0 > ty1) { const tmp = ty0; ty0 = ty1; ty1 = tmp; }
      t0 = Math.max(t0, ty0);
      t1 = Math.min(t1, ty1);
      if (t0 > t1) return false;
    }
    return t1 >= 0 && t0 <= 1;
  }

  /** 判断角色是否紧贴任意残墙/巨岩/石柱/断车掩体边缘（下蹲时自动进入隐匿态） */
  function isActorInCoverShadow(x, y, margin = 38) {
    const cands = coverHash.queryRect(x - margin - 20, y - margin - 20, x + margin + 20, y + margin + 20);
    for (let i = 0; i < cands.length; i++) {
      const ob = cands[i];
      if (!isCoverObstacleActive(ob)) continue;
      if (x >= ob.x1 - margin && x <= ob.x2 + margin && y >= ob.y1 - margin && y <= ob.y2 + margin) {
        return true;
      }
    }
    return false;
  }

  /**
   * 综合射线视线遮挡判定（残墙/巨岩/石柱/关楼 + 连续高度场山脊）：
   * - 全高掩体（关楼/箭楼/石柱/大岩）：直立与下蹲皆完全阻断视线；
   * - 半高掩体（夯土残墙/断车/拒马/矮岩）：主角下蹲时完全阻断视线，直立时标记 halfBlocked 降低警觉速度；
   * - 连续高度场山脊：连线中段地形高出双方视线连线 >= 0.55 层时真实遮挡。
   */
  function checkLineOfSight(ax, ay, az, bx, by, bz, { targetCrouching = false } = {}) {
    const minX = Math.min(ax, bx) - 24;
    const maxX = Math.max(ax, bx) + 24;
    const minY = Math.min(ay, by) - 24;
    const maxY = Math.max(ay, by) + 24;
    const cands = coverHash.queryRect(minX, minY, maxX, maxY);
    let halfBlocked = false;
    for (let i = 0; i < cands.length; i++) {
      const ob = cands[i];
      if (!isCoverObstacleActive(ob)) continue;
      // 忽略明显处于不同大海拔层上的远处掩体（高差 > 0.75 层）
      const obZ = ob.prop.terrainZ ?? az;
      if (obZ < Math.min(az, bz) - 0.55) continue;
      if (!segmentIntersectsBox(ax, ay, bx, by, ob.x1, ob.y1, ob.x2, ob.y2)) continue;
      if (ob.coverKind === 'full') {
        return { blocked: true, halfBlocked: true, reason: 'prop_full', prop: ob.prop };
      }
      halfBlocked = true;
      if (targetCrouching) {
        return { blocked: true, halfBlocked: true, reason: 'prop_half', prop: ob.prop };
      }
    }

    // 高度场山脊遮挡：沿射线采样 4 个中间点，若隆起山脊挡住视线则真实阻断
    const dist = Math.hypot(bx - ax, by - ay);
    if (dist > 90) {
      const eyeOffset = targetCrouching ? 0.14 : 0.24;
      for (let k = 1; k <= 4; k++) {
        const t = k / 5;
        const sx = ax + (bx - ax) * t;
        const sy = ay + (by - ay) * t;
        const lineZ = lerp(az + 0.24, bz + eyeOffset, t);
        const terrZ = heightCache.sampleZ(sx, sy);
        if (terrZ >= lineZ + 0.55) {
          return { blocked: true, halfBlocked: true, reason: 'terrain_ridge', prop: null };
        }
      }
    }
    return { blocked: false, halfBlocked, reason: 'none', prop: null };
  }

  /**
   * 实体与残墙/巨岩/石柱轻度防穿模推离（返回建议推离向量，由调用方经高度场安全校验后应用，绝不把人推出悬崖！）
   */
  function resolvePropCollisions(actor, { pad = 12 } = {}) {
    const cands = coverHash.queryRect(actor.x - 120, actor.y - 120, actor.x + 120, actor.y + 120);
    let totalDx = 0;
    let totalDy = 0;
    let hitProp = null;
    const ax = actor.x;
    const ay = actor.y;
    const az = actor.terrainZ ?? 0;

    for (let i = 0; i < cands.length; i++) {
      const ob = cands[i];
      if (!isCoverObstacleActive(ob)) continue;
      const obZ = ob.prop.terrainZ ?? az;
      if (Math.abs(obZ - az) > 0.65) continue;
      const rx1 = ob.x1 - pad;
      const rx2 = ob.x2 + pad;
      const ry1 = ob.y1 - pad;
      const ry2 = ob.y2 + pad;
      const px = ax + totalDx;
      const py = ay + totalDy;
      if (px > rx1 && px < rx2 && py > ry1 && py < ry2) {
        const dL = px - rx1;
        const dR = rx2 - px;
        const dT = py - ry1;
        const dB = ry2 - py;
        const m = Math.min(dL, dR, dT, dB);
        if (m === dL) totalDx -= dL;
        else if (m === dR) totalDx += dR;
        else if (m === dT) totalDy -= dT;
        else totalDy += dB;
        hitProp = ob.prop;
      }
    }
    const pushed = Math.abs(totalDx) > 0.01 || Math.abs(totalDy) > 0.01;
    return { pushed, dx: totalDx, dy: totalDy, hitProp };
  }

  // 12 处独立营火运行态对象（z 贴合真实高度场）
  const campfires = CAMPFIRE_IDS.map((id) => {
    const def = CAMPFIRE_DEFS[id];
    return {
      ...def,
      terrainZ: sampleZFast(def.x, def.y),
    };
  });

  // 低谷限高云海（严格限定 z <= 1.25，衬托孤台百丈悬崖高度差）
  const mistClouds = [];
  for (let i = 0; i < 48; i++) {
    mistClouds.push({
      x: 2200 + (i * 733) % 27400,
      y: 12200 + (i * 419) % 4800,
      z: 0.42 + (i % 5) * 0.14,
      rx: 250 + (i % 4) * 95,
      ry: 68 + (i % 3) * 28,
      alpha: 0.18 + (i % 3) * 0.05,
      speed: 14 + (i % 5) * 6,
    });
  }

  // 精确回填近处物件与营火的高清 Layer 1 海拔（仅在靠近时惰性精修，避免启动构冷片）
  function refineZ(obj) {
    if (!obj || obj._refinedZ) return obj?.terrainZ || 0;
    obj.terrainZ = heightCache.sampleZ(obj.x, obj.y);
    obj._refinedZ = true;
    return obj.terrainZ;
  }

  function getNearestCampfire(hero, maxDist = 115) {
    let best = null;
    let bestD = maxDist;
    for (let i = 0; i < campfires.length; i++) {
      const c = campfires[i];
      const d = Math.hypot(hero.x - c.x, hero.y - c.y);
      if (d < bestD) { bestD = d; best = c; }
    }
    return best;
  }

  function getNearestPortal(hero, maxDist = 115) {
    let best = null;
    let bestD = maxDist;
    for (let i = 0; i < allPortals.length; i++) {
      const p = allPortals[i];
      const d = Math.hypot(hero.x - p.x, hero.y - p.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  function getNearestTeaShed(hero, maxDist = 130) {
    for (let i = 0; i < allProps.length; i++) {
      const p = allProps[i];
      if (p.type === 'tea_shed' && Math.hypot(hero.x - p.x, hero.y - p.y) < maxDist) return p;
    }
    return null;
  }

  function getNearestWeaponRack(hero, maxDist = 112) {
    let best = null;
    let bestD = maxDist;
    for (let i = 0; i < allProps.length; i++) {
      const p = allProps[i];
      if (p.type !== 'weapon_rack') continue;
      const d = Math.hypot(hero.x - p.x, hero.y - p.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  /** 判断飞行暗器是否撞击实心掩体（残墙/巨岩/石柱/关楼/箭楼/断车） */
  function isPointInsideCoverObstacle(x, y, z = null) {
    const cands = coverHash.queryRect(x - 16, y - 16, x + 16, y + 16);
    for (let i = 0; i < cands.length; i++) {
      const ob = cands[i];
      if (!isCoverObstacleActive(ob)) continue;
      if (z != null && Math.abs((ob.prop.terrainZ ?? z) - z) > 0.75) continue;
      if (x >= ob.x1 && x <= ob.x2 && y >= ob.y1 && y <= ob.y2) return true;
    }
    return false;
  }

  function getNearestStorySpot(hero, maxDist = 115) {
    let best = null;
    let bestD = maxDist;
    for (let i = 0; i < allStorySpots.length; i++) {
      const s = allStorySpots[i];
      const d = Math.hypot(hero.x - s.x, hero.y - s.y);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }

  function getNearestBladeScar(hero, maxDist = 115) {
    let best = null;
    let bestD = maxDist;
    for (let i = 0; i < allBladeScars.length; i++) {
      const s = allBladeScars[i];
      const d = Math.hypot(hero.x - s.x, hero.y - s.y);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }

  function getNearestTraveler(hero, maxDist = 120) {
    let best = null;
    let bestD = maxDist;
    for (let i = 0; i < allTravelers.length; i++) {
      const tr = allTravelers[i];
      const d = Math.hypot(hero.x - tr.x, hero.y - tr.y);
      if (d < bestD) { bestD = d; best = tr; }
    }
    return best;
  }

  function isActorInReedCover(x, y) {
    for (let i = 0; i < allReeds.length; i++) {
      const rd = allReeds[i];
      const dx = (x - rd.x) / (rd.rx || 140);
      const dy = (y - rd.y) / (rd.ry || 70);
      if (dx * dx + dy * dy <= 1.0) return true;
    }
    return false;
  }

  function getTerrainPhysicsAt(x, y) {
    const rv = heightCache.sampleRiver(x, y);
    const z = heightCache.sampleZ(x, y);
    const inWater = rv > 0.35 && z < 0.25;
    const basin = resolveBasinAtPoint(x, y);
    const isSnow = basin.id === 'north_snow' || basin.id === 'tr_ne_foothill';
    return {
      inWater,
      onIce: false,
      inDarkZone: false,
      speedMult: inWater ? 0.78 : 1.0,
      accel: 14,
      decel: 14,
      galeStrength: isSnow ? 0.25 : 0,
      galeDirX: -1,
    };
  }

  function updateMist(dt) {
    for (let i = 0; i < mistClouds.length; i++) {
      const m = mistClouds[i];
      m.x += m.speed * dt;
      if (m.x > WORLD_W + 300) m.x = -300;
    }
  }

  function updateEcology(hero, enemiesById, worldFacts, dt, onStrongholdCleared) {
    updateEncounterEcology(allStrongholds, {
      hero,
      enemiesById,
      worldFacts,
      dt,
      onStrongholdCleared,
    });
  }

  /** 绘制东崖吊桥与古河石拱桥（已升级为 2D 手绘水墨断桥/铁索吊桥精绘） */
  function drawBridges(ctx, factsProxy, viewRect, time = 0, renderMode = 'normal') {
    drawContinentBridges(ctx, CONTINENT_BRIDGES, factsProxy, viewRect, time, renderMode);
  }

  function drawContinentGates(ctx, factsProxy, viewRect, renderMode = 'normal') {
    drawContinentGatesInk(ctx, CONTINENT_GATES, factsProxy, viewRect, renderMode);
  }


  /** 绘制 4 条绝壁降索与北崖长索铁桩 + 凌空钢索（位于崖后遮挡之后，确保钢索完整跨越绝壁永不断裂！） */
  function drawRappelCablesAndPosts(ctx, factsProxy, viewRect) {
    for (let i = 0; i < rappelPosts.length; i++) {
      const p = rappelPosts[i];
      const tx = p.top.x;
      const ty = p.top.y - p.top.z * CLIFF_H;
      const bx = p.bot.x;
      const by = p.bot.y - p.bot.z * CLIFF_H;
      if (
        Math.max(tx, bx) < viewRect.x1 - 260 || Math.min(tx, bx) > viewRect.x2 + 260
        || Math.max(ty, by) < viewRect.y1 - 260 || Math.min(ty, by) > viewRect.y2 + 260
      ) continue;

      const unlocked = !p.requiresFact || Boolean(factsProxy[p.requiresFact]);
      ctx.save();
      for (const [px, py] of [[tx, ty], [bx, by]]) {
        ctx.fillStyle = 'rgba(20, 16, 12, 0.30)';
        ctx.beginPath();
        ctx.ellipse(px, py + 2, 12, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2c241f';
        ctx.fillRect(px - 5, py - 32, 10, 34);
        ctx.fillStyle = '#52473d';
        ctx.fillRect(px - 7, py - 34, 14, 5);
        ctx.fillStyle = unlocked ? '#c43427' : '#7b7064';
        ctx.fillRect(px + 4, py - 30, 18, 5);
      }
      if (unlocked) {
        // 凌空钢索（与 stepRappelRide 严格共享同一二次贝塞尔控制点 midY = (ty+by)*0.5 - 32，确保人物严丝合缝贴索滑降！）
        const midX = (tx + bx) * 0.5;
        const midY = (ty + by) * 0.5 - 32;
        ctx.strokeStyle = 'rgba(20, 14, 10, 0.22)';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(tx, ty - 22);
        ctx.quadraticCurveTo(midX, midY + 12, bx, by - 14);
        ctx.stroke();

        ctx.strokeStyle = '#1e1712';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(tx, ty - 28);
        ctx.quadraticCurveTo(midX, midY, bx, by - 22);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(220, 198, 164, 0.38)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(tx, ty - 29);
        ctx.quadraticCurveTo(midX, midY - 1, bx, by - 23);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /** 收集视口内所有大世界水墨物件与营火到统一 Y 深度排序队列 */
  function collectContinentDepthDrawables(drawQueue, {
    viewRect,
    time,
    litCampfires,
    worldFacts,
    silhouetteOnly = false,
    renderMode = 'normal',
  }) {
    const isInkDomain = renderMode === 'ink_domain';
    const propSil = silhouetteOnly || isInkDomain;
    const inView = (x, sy, pad = 260) => (
      x >= viewRect.x1 - pad && x <= viewRect.x2 + pad
      && sy >= viewRect.y1 - pad && sy <= viewRect.y2 + pad
    );

    // A. 12 处独立营火
    for (let i = 0; i < campfires.length; i++) {
      const c = campfires[i];
      const approxSy = c.y - c.terrainZ * CLIFF_H;
      if (!inView(c.x, approxSy, 220)) continue;
      const z = refineZ(c);
      const sy = c.y - z * CLIFF_H;
      const isLit = litCampfires ? litCampfires.has(c.id) : (c.id === DEFAULT_CAMPFIRE_ID);
      drawQueue.push({
        y: c.y,
        draw: (ctx) => {
          ctx.save();
          ctx.translate(c.x, sy);
          // 篝火石圈与焦木
          ctx.fillStyle = 'rgba(24, 18, 14, 0.32)';
          ctx.beginPath(); ctx.ellipse(0, 4, 24, 10, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#3a3029';
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2;
            ctx.beginPath();
            ctx.ellipse(Math.cos(a) * 14, Math.sin(a) * 6, 5.5, 3.6, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.strokeStyle = '#2d2118'; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(-12, 2); ctx.lineTo(10, -8); ctx.moveTo(12, 2); ctx.lineTo(-10, -8); ctx.stroke();
          if (isLit && !silhouetteOnly) {
            const flick = 0.88 + Math.sin(time * 9.2 + c.x) * 0.12;
            const g = ctx.createRadialGradient(0, -10, 4, 0, -10, 62 * flick);
            g.addColorStop(0, 'rgba(255, 178, 72, 0.45)');
            g.addColorStop(1, 'rgba(255, 118, 32, 0)');
            ctx.fillStyle = g;
            ctx.beginPath(); ctx.arc(0, -10, 62 * flick, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#e86826';
            ctx.beginPath();
            ctx.moveTo(-9, -2);
            ctx.quadraticCurveTo(-2, -32 * flick, 0, -34 * flick);
            ctx.quadraticCurveTo(4, -26 * flick, 9, -2);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#ffe284';
            ctx.beginPath();
            ctx.moveTo(-4, -3);
            ctx.quadraticCurveTo(0, -20 * flick, 4, -3);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.fillStyle = '#5c524a';
            ctx.beginPath(); ctx.arc(0, -2, 6, 0, Math.PI * 2); ctx.fill();
          }
          ctx.restore();
        },
      });
    }

    // B. 芦苇潜行掩体
    for (let i = 0; i < allReeds.length; i++) {
      const rd = allReeds[i];
      const approxSy = rd.y - rd.terrainZ * CLIFF_H;
      if (!inView(rd.x, approxSy, 280)) continue;
      const z = refineZ(rd);
      const sy = rd.y - z * CLIFF_H;
      drawQueue.push({
        y: rd.y,
        draw: (ctx) => {
          ctx.save();
          ctx.translate(rd.x, sy);
          const rx = rd.rx || 140;
          const ry = rd.ry || 70;
          ctx.fillStyle = silhouetteOnly ? 'rgba(26,24,22,0.35)' : 'rgba(98, 92, 62, 0.24)';
          ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
          const count = 24;
          for (let k = 0; k < count; k++) {
            const ang = k * 2.399;
            const rr = Math.sqrt((k + 0.5) / count);
            const px = Math.cos(ang) * rx * 0.86 * rr;
            const py = Math.sin(ang) * ry * 0.86 * rr;
            const sway = Math.sin(time * 2.4 + k * 0.8 + rd.x * 0.01) * 7;
            const h = 34 + (k % 4) * 9;
            ctx.strokeStyle = silhouetteOnly ? '#181512' : (k % 2 ? '#595035' : '#706542');
            ctx.lineWidth = 2.1;
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.quadraticCurveTo(px + sway * 0.5, py - h * 0.6, px + sway, py - h);
            ctx.stroke();
            if (!silhouetteOnly) {
              ctx.fillStyle = '#c8ba94';
              ctx.beginPath();
              ctx.ellipse(px + sway, py - h - 3, 2.5, 5.5, sway * 0.04, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.restore();
        },
      });
    }

    // C. 室内门户（破山古庙飞檐与阶石 / 枯河暗渠拱门）
    for (let i = 0; i < allPortals.length; i++) {
      const p = allPortals[i];
      const approxSy = p.y - p.terrainZ * CLIFF_H;
      if (!inView(p.x, approxSy, 300)) continue;
      const z = refineZ(p);
      const sy = p.y - z * CLIFF_H;
      const isTemple = p.caveId === 'cave_ruined_shrine';
      drawQueue.push({
        y: p.y,
        draw: (ctx) => {
          ctx.save();
          ctx.translate(p.x, sy);
          ctx.fillStyle = 'rgba(22, 16, 12, 0.34)';
          ctx.beginPath(); ctx.ellipse(12, 8, 92, 26, 0, 0, Math.PI * 2); ctx.fill();
          if (isTemple) {
            // 石阶基座
            ctx.fillStyle = '#6c6052';
            ctx.fillRect(-74, -8, 148, 16);
            ctx.fillStyle = '#52473c';
            ctx.fillRect(-62, -16, 124, 10);
            // 古庙殿墙与朱漆大门
            ctx.fillStyle = '#3b2e24';
            ctx.fillRect(-66, -92, 132, 78);
            ctx.fillStyle = '#271e17';
            ctx.fillRect(14, -92, 52, 78);
            ctx.fillStyle = '#62261e';
            ctx.fillRect(-26, -62, 52, 52);
            ctx.fillStyle = '#140f0c';
            ctx.fillRect(-18, -56, 36, 46);
            // 殿内微暖烛光
            if (!silhouetteOnly) {
              const g = ctx.createRadialGradient(0, -32, 4, 0, -32, 48);
              g.addColorStop(0, 'rgba(255, 200, 104, 0.45)');
              g.addColorStop(1, 'rgba(255, 160, 64, 0)');
              ctx.fillStyle = g;
              ctx.fillRect(-24, -60, 48, 50);
            }
            // 双重翘角飞檐黑瓦顶
            ctx.fillStyle = '#211a15';
            ctx.beginPath();
            ctx.moveTo(-102, -88);
            ctx.quadraticCurveTo(0, -138, 102, -88);
            ctx.lineTo(80, -78);
            ctx.lineTo(-80, -78);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#181310';
            ctx.beginPath();
            ctx.moveTo(-64, -112);
            ctx.quadraticCurveTo(0, -146, 64, -112);
            ctx.lineTo(48, -104);
            ctx.lineTo(-48, -104);
            ctx.closePath();
            ctx.fill();
            // 檐下摇曳风铃与暖灯
            const sw = Math.sin(time * 2.8 + p.x) * 4;
            ctx.strokeStyle = '#1c1510'; ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.moveTo(-72, -82); ctx.lineTo(-72 + sw, -62); ctx.stroke();
            if (!silhouetteOnly) {
              ctx.fillStyle = '#e8983e';
              ctx.beginPath(); ctx.ellipse(-72 + sw, -58, 5, 7, 0, 0, Math.PI * 2); ctx.fill();
            }
          } else {
            ctx.fillStyle = '#423b34';
            ctx.beginPath();
            ctx.arc(0, -34, 52, Math.PI, 0);
            ctx.lineTo(52, 6);
            ctx.lineTo(-52, 6);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#141110';
            ctx.beginPath();
            ctx.arc(0, -30, 34, Math.PI, 0);
            ctx.lineTo(34, 6);
            ctx.lineTo(-34, 6);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#60564e'; ctx.lineWidth = 2.6;
            for (let gx = -24; gx <= 24; gx += 12) {
              ctx.beginPath(); ctx.moveTo(gx, -58); ctx.lineTo(gx, 6); ctx.stroke();
            }
          }
          ctx.restore();
        },
      });
    }

    // D. 丰富水墨建筑与环境物件（牌坊、废茶棚、箭楼、断墙、关楼、兵架、战鼓、断车、古松、枯树、荒草、石灯、香炉、拒马、岩块、石柱、油酒坛）
    for (let i = 0; i < allProps.length; i++) {
      const p = allProps[i];
      if ((p.type === 'wine_jar' || p.type === 'oil_jar') && !p.intact) continue;
      if ((p.type === 'pillar' || p.type === 'wood_barricade') && p.hp <= 0) continue;
      const approxSy = p.y - p.terrainZ * CLIFF_H;
      if (!inView(p.x, approxSy, 320)) continue;
      const z = refineZ(p);
      const sy = p.y - z * CLIFF_H;

      drawQueue.push({
        y: p.type === 'grass_tuft' || p.type === 'altar_ring' ? p.y - 40 : p.y,
        draw: (ctx) => {
          ctx.save();
          if (isInkDomain && p.type !== 'grass_tuft' && p.type !== 'altar_ring') {
            ctx.shadowColor = '#f5f1e6';
            ctx.shadowBlur = 3.5;
          }
          ctx.translate(p.x, sy);
          drawContinentPropInk(ctx, p, { time, propSil, silhouetteOnly, isInkDomain });
          ctx.restore();
        },
      });
    }

    // E. 悬赏榜 / 雕檐石碑 / 残锋试锋石 / 故人行客
    for (let i = 0; i < allStorySpots.length; i++) {
      const s = allStorySpots[i];
      const approxSy = s.y - s.terrainZ * CLIFF_H;
      if (!inView(s.x, approxSy, 220)) continue;
      const z = refineZ(s);
      const sy = s.y - z * CLIFF_H;
      drawQueue.push({
        y: s.y,
        draw: (ctx) => {
          ctx.save();
          ctx.translate(s.x, sy);
          ctx.fillStyle = 'rgba(20, 16, 12, 0.28)';
          ctx.beginPath(); ctx.ellipse(6, 4, 22, 7, 0, 0, Math.PI * 2); ctx.fill();
          if (s.storyKind === 'bounty') {
            ctx.fillStyle = '#3b2b1e';
            ctx.fillRect(-20, -62, 5, 64);
            ctx.fillRect(15, -62, 5, 64);
            ctx.fillStyle = '#281d15';
            ctx.beginPath(); ctx.moveTo(-28, -60); ctx.lineTo(0, -72); ctx.lineTo(28, -60); ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#5a4330'; ctx.fillRect(-22, -58, 44, 30);
            ctx.fillStyle = '#efe2c0'; ctx.fillRect(-16, -54, 32, 22);
            ctx.fillStyle = '#b42b22'; ctx.fillRect(-7, -48, 14, 4);
            ctx.fillStyle = '#362a20'; ctx.fillRect(-12, -41, 24, 2); ctx.fillRect(-10, -37, 20, 2);
          } else {
            // 雕檐古石碑（底座 + 碑身 + 碑帽 + 浅刻铭纹）
            ctx.fillStyle = '#4e463e'; ctx.fillRect(-16, -6, 32, 9);
            ctx.fillStyle = '#5a5248'; ctx.fillRect(-12, -52, 24, 48);
            ctx.fillStyle = '#3d3630'; ctx.fillRect(2, -52, 10, 48);
            ctx.fillStyle = '#3a332d';
            ctx.beginPath(); ctx.moveTo(-17, -50); ctx.lineTo(0, -61); ctx.lineTo(17, -50); ctx.closePath(); ctx.fill();
            if (!silhouetteOnly) {
              ctx.fillStyle = 'rgba(220, 198, 158, 0.42)';
              ctx.fillRect(-7, -44, 2, 28);
              ctx.fillRect(-2, -42, 2, 24);
            }
          }
          ctx.restore();
        },
      });
    }

    for (let i = 0; i < allBladeScars.length; i++) {
      const s = allBladeScars[i];
      const approxSy = s.y - s.terrainZ * CLIFF_H;
      if (!inView(s.x, approxSy, 220)) continue;
      const z = refineZ(s);
      const sy = s.y - z * CLIFF_H;
      const learned = worldFacts ? worldFacts.has(s.id) : false;
      drawQueue.push({
        y: s.y,
        draw: (ctx) => {
          ctx.save();
          ctx.translate(s.x, sy);
          ctx.fillStyle = 'rgba(20, 16, 12, 0.30)';
          ctx.beginPath(); ctx.ellipse(0, 4, 24, 9, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#383430';
          ctx.beginPath(); ctx.moveTo(-16, 2); ctx.lineTo(-10, -58); ctx.lineTo(12, -64); ctx.lineTo(18, 2); ctx.closePath(); ctx.fill();
          if (!learned && !silhouetteOnly) {
            const pulse = 0.65 + Math.sin(time * 4.5 + i) * 0.35;
            ctx.strokeStyle = `rgba(244, 204, 114, ${pulse.toFixed(3)})`;
            ctx.lineWidth = 3;
            ctx.beginPath(); ctx.moveTo(-6, -48); ctx.lineTo(8, -14); ctx.stroke();
          }
          ctx.restore();
        },
      });
    }

    for (let i = 0; i < allTravelers.length; i++) {
      const tr = allTravelers[i];
      const approxSy = tr.y - tr.terrainZ * CLIFF_H;
      if (!inView(tr.x, approxSy, 220)) continue;
      const z = refineZ(tr);
      const sy = tr.y - z * CLIFF_H;
      drawQueue.push({
        y: tr.y,
        draw: (ctx) => {
          ctx.save();
          ctx.translate(tr.x, sy);
          ctx.fillStyle = 'rgba(18, 14, 10, 0.28)';
          ctx.beginPath(); ctx.ellipse(0, 2, 14, 6, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#2d2a26';
          ctx.fillRect(-8, -34, 16, 26);
          ctx.beginPath(); ctx.arc(0, -40, 7, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#a48c68';
          ctx.beginPath(); ctx.ellipse(0, -44, 15, 4, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        },
      });
    }
  }

  /** 进入沈孤鸿/谢无咎竞技场时提前预烘 Style E 分块，确保领域展开当帧重烘 0 次！ */
  function warmUpDomainStyleAround(worldX, screenY, radiusChunks = 2) {
    domainVisualCache.warmUpAround(worldX, screenY, radiusChunks);
  }

  function renderTerrainLayer(ctx, { camX, camY, zoom, viewW, viewH, time, factsProxy, renderMode = 'normal' }) {
    const isInkDomain = renderMode === 'ink_domain';
    const activeCache = isInkDomain ? domainVisualCache : visualCache;
    activeCache.renderVisibleChunks(ctx, {
      camX,
      camY,
      zoom,
      viewW,
      viewH,
      frameBudgetMs: isInkDomain ? 3.5 : 4.5,
    });
    const S = TERRAIN_STYLES[activeCache.styleId] || TERRAIN_STYLES.C;
    if (!isInkDomain) {
      drawValleyMistLayer(ctx, mistClouds, {
        time,
        mistScale: S.mist,
        camX,
        camY,
        viewW,
        viewH,
        zoom,
      });
    }
    const halfW = (viewW * 0.5) / zoom + 200;
    const halfH = (viewH * 0.5) / zoom + 200;
    const viewRect = { x1: camX - halfW, x2: camX + halfW, y1: camY - halfH, y2: camY + halfH };
    drawBridges(ctx, factsProxy, viewRect, time, renderMode);
    drawContinentGates(ctx, factsProxy, viewRect, renderMode);
    if (!isInkDomain) {
      drawEncounterBeacons(ctx, allBeacons, { camX, camY, viewW, viewH, zoom, time });
    }
  }

  function renderPostOverlays(ctx, { overlookState, hero, viewW, viewH, time, timeId, renderMode = 'normal' }) {
    if (renderMode === 'ink_domain') {
      // 玄墨领域：素白宣纸极简淡墨四角收边，不叠彩光调色，凸显唯一朱红杀招！
      const vg = ctx.createRadialGradient(viewW * 0.5, viewH * 0.5, Math.min(viewW, viewH) * 0.34, viewW * 0.5, viewH * 0.5, Math.max(viewW, viewH) * 0.72);
      vg.addColorStop(0, 'rgba(17, 15, 13, 0)');
      vg.addColorStop(1, 'rgba(17, 15, 13, 0.22)');
      ctx.save();
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.restore();
      return;
    }
    if (overlookState) {
      drawOverlookSkylineLayer(ctx, {
        overlookStrength: overlookState.overlookStrength,
        overlookDirX: overlookState.overlookDirX,
        overlookDirY: overlookState.overlookDirY,
        playerX: hero.x,
        playerY: hero.y,
        viewW,
        viewH,
        time,
      });
    }
    drawTimeGradingOverlay(ctx, viewW, viewH, timeId);
  }

  /** 幂等按当前世界事实同步凉州总坛编制（撤盾/减弓/分洪哑火/保留已击杀） */
  function syncCitadelGarrison(enemiesById, { bossStates = null, worldFacts = null } = {}) {
    if (!enemiesById) return null;
    const entityDiffs = {};
    for (const [id, en] of enemiesById.entries()) {
      if (en && en.animState === 'dead') entityDiffs[id] = { dead: true };
    }
    const state = computeCitadelBattleState({
      bossStates,
      facts: worldFacts,
      entityDiffs,
    });
    for (const wd of state.withdrawnByAllies) {
      const en = enemiesById.get(wd.id);
      if (en && en.animState !== 'dead') {
        en.hiddenMigrated = true;
        en.standDown = true;
        en.awake = false;
        en.alertState = 'routine';
      }
    }
    for (const u of state.activeUnits) {
      const en = enemiesById.get(u.id);
      if (!en || en.animState === 'dead') continue;
      en.hiddenMigrated = false;
      if (u.standDown) {
        en.standDown = true;
        en.weaponGrounded = true;
        en.alertState = 'routine';
      }
      if (u.role === 'powder_unit' || u.role === 'wall_archer') {
        en.fireMunitionsSuppressed = !u.fireMunitionsEnabled;
        if (u.role === 'powder_unit' && !u.fireMunitionsEnabled) {
          en.holdingFlask = false;
        }
      }
    }
    return state;
  }

  return {
    macroLut,
    heightCache,
    visualCache,
    domainVisualCache,
    warmUpDomainStyleAround,
    cliffOcclusion,
    rappelPosts,
    entityStreamer,
    campfires,
    props: allProps,
    beacons: allBeacons,
    enemySpecs: allEnemySpecs,
    strongholds: allStrongholds,
    reeds: allReeds,
    storySpots: allStorySpots,
    bladeScars: allBladeScars,
    travelers: allTravelers,
    portals: allPortals,
    getNearestCampfire,
    getNearestPortal,
    getNearestTeaShed,
    getNearestWeaponRack,
    isPointInsideCoverObstacle,
    getNearestStorySpot,
    getNearestBladeScar,
    getNearestTraveler,
    isActorInReedCover,
    isActorInCoverShadow,
    checkLineOfSight,
    resolvePropCollisions,
    getTerrainPhysicsAt,
    updateMist,
    updateEcology,
    syncCitadelGarrison,
    collectContinentDepthDrawables,
    drawRappelCablesAndPosts,
    renderTerrainLayer,
    renderPostOverlays,
  };
}
