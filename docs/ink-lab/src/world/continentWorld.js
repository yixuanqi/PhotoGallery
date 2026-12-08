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
import { resolveWorldRappelPosts } from '../physics/rappelSystem.js';
import { createEntityStreamer } from './entityStreamer.js';
import {
  drawEncounterBeacons,
  expandRegionSpec,
  updateEncounterEcology,
} from './encounterGrammar.js';
import { PLATEAU_REGION_SPEC } from './regions/plateau.js';
import { SOUTH_RIVER_REGION_SPEC } from './regions/southRiver.js';
import { EAST_ROAD_REGION_SPEC } from './regions/eastRoad.js';
import { CITADEL_REGION_SPEC } from './regions/citadel.js';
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
  const cliffOcclusion = createCliffOcclusionCompositor();
  const rappelPosts = resolveWorldRappelPosts(heightCache);
  const entityStreamer = createEntityStreamer({ activeRadius: 1950, sleepRadius: 2550, maxActiveCombat: 8 });

  const sampleZFast = (x, y) => macroLut.sampleMacroZ(x, y);

  // 展开 Phase 4 已装配流域（丹霞孤台 + 南河谷 + 东关/焚粮营/铁闸关 + 凉州镇抚总坛）
  const regionSpecs = [
    PLATEAU_REGION_SPEC,
    SOUTH_RIVER_REGION_SPEC,
    EAST_ROAD_REGION_SPEC,
    CITADEL_REGION_SPEC,
  ];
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

  /** 绘制东崖吊桥与古河石拱桥（含两端青石桥墩，与崖面自然衔接） */
  function drawBridges(ctx, factsProxy, viewRect) {
    for (let i = 0; i < CONTINENT_BRIDGES.length; i++) {
      const b = CONTINENT_BRIDGES[i];
      if (Math.max(b.x1, b.x2) < viewRect.x1 - 240 || Math.min(b.x1, b.x2) > viewRect.x2 + 240) continue;
      const active = !b.requiresFact || Boolean(factsProxy[b.requiresFact]);
      const y1 = b.y1 - b.z1 * CLIFF_H;
      const y2 = b.y2 - b.z2 * CLIFF_H;
      const ang = Math.atan2(y2 - y1, b.x2 - b.x1);
      const nx = -Math.sin(ang);
      const ny = Math.cos(ang);
      ctx.save();
      // 两端方形青石桥墩（严格贴合桥面轴线，彻底替代怪异椭圆石块）
      const pierW = 20;
      const pierHalfH = b.halfW * 0.78;
      for (const [px, py] of [[b.x1, y1], [b.x2, y2]]) {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ang);
        ctx.fillStyle = 'rgba(20, 14, 10, 0.28)';
        ctx.fillRect(-pierW * 0.5 + 3, -pierHalfH + 6, pierW, pierHalfH * 2);
        ctx.fillStyle = '#5c5348';
        ctx.strokeStyle = '#2a221c';
        ctx.lineWidth = 1.8;
        ctx.fillRect(-pierW * 0.5, -pierHalfH, pierW, pierHalfH * 2);
        ctx.strokeRect(-pierW * 0.5, -pierHalfH, pierW, pierHalfH * 2);
        // 桥柱铁墩
        ctx.fillStyle = '#261e18';
        ctx.fillRect(-5, -pierHalfH - 4, 10, 10);
        ctx.fillRect(-5, pierHalfH - 6, 10, 10);
        ctx.restore();
      }
      if (active) {
        // 桥面下方投影 + 实木桥板 + 两侧铁索护栏
        ctx.strokeStyle = 'rgba(20, 14, 10, 0.34)';
        ctx.lineWidth = b.halfW * 1.55;
        ctx.beginPath();
        ctx.moveTo(b.x1, y1 + 14);
        ctx.lineTo(b.x2, y2 + 14);
        ctx.stroke();

        ctx.strokeStyle = '#6c5038';
        ctx.lineWidth = b.halfW * 1.35;
        ctx.beginPath();
        ctx.moveTo(b.x1, y1);
        ctx.lineTo(b.x2, y2);
        ctx.stroke();

        // 横木纹理
        const steps = 14;
        ctx.strokeStyle = '#3f2c1c';
        ctx.lineWidth = 2.4;
        for (let s = 1; s < steps; s++) {
          const t = s / steps;
          const px = lerp(b.x1, b.x2, t);
          const py = lerp(y1, y2, t);
          ctx.beginPath();
          ctx.moveTo(px - nx * b.halfW * 0.65, py - ny * b.halfW * 0.65);
          ctx.lineTo(px + nx * b.halfW * 0.65, py + ny * b.halfW * 0.65);
          ctx.stroke();
        }
        // 铁链扶手与桥柱
        ctx.strokeStyle = '#241d18';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(b.x1 - nx * b.halfW * 0.72, y1 - ny * b.halfW * 0.72);
        ctx.lineTo(b.x2 - nx * b.halfW * 0.72, y2 - ny * b.halfW * 0.72);
        ctx.moveTo(b.x1 + nx * b.halfW * 0.72, y1 + ny * b.halfW * 0.72);
        ctx.lineTo(b.x2 + nx * b.halfW * 0.72, y2 + ny * b.halfW * 0.72);
        ctx.stroke();
      } else {
        // 未放桥：拉起的木桥板斜悬在孤台东崖口，凸显断谷天堑！
        ctx.strokeStyle = '#4a3626';
        ctx.lineWidth = b.halfW * 1.2;
        ctx.beginPath();
        ctx.moveTo(b.x1, y1);
        ctx.lineTo(lerp(b.x1, b.x2, 0.14), y1 - 46);
        ctx.stroke();
        ctx.strokeStyle = '#221b17';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(b.x1 - 12, y1 - 54);
        ctx.lineTo(lerp(b.x1, b.x2, 0.14), y1 - 46);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /** 绘制双向物理关口（如铁闸关玄铁巨闸：未解决严拓前铁闸降下封路，解决后铁闸升起放通） */
  function drawContinentGates(ctx, factsProxy, viewRect) {
    for (let i = 0; i < CONTINENT_GATES.length; i++) {
      const g = CONTINENT_GATES[i];
      const gx = g.visualX;
      const y1 = g.visualY1 - g.z * CLIFF_H;
      const y2 = g.visualY2 - g.z * CLIFF_H;
      if (gx < viewRect.x1 - 220 || gx > viewRect.x2 + 220 || y2 < viewRect.y1 - 240 || y1 > viewRect.y2 + 240) continue;
      const open = !g.requiresFact || Boolean(factsProxy[g.requiresFact]);
      ctx.save();
      for (const py of [y1, y2]) {
        ctx.fillStyle = 'rgba(18, 13, 10, 0.34)';
        ctx.fillRect(gx - 24, py - 22 + 8, 48, 44);
        ctx.fillStyle = '#4c433a';
        ctx.strokeStyle = '#1f1914';
        ctx.lineWidth = 2.0;
        ctx.fillRect(gx - 22, py - 24, 44, 48);
        ctx.strokeRect(gx - 22, py - 24, 44, 48);
        ctx.fillStyle = '#2d2620';
        ctx.fillRect(gx - 14, py - 16, 28, 32);
      }
      ctx.strokeStyle = 'rgba(28, 22, 18, 0.65)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(gx, y1 + 18);
      ctx.lineTo(gx, y2 - 18);
      ctx.stroke();

      if (!open) {
        ctx.fillStyle = 'rgba(20, 16, 14, 0.35)';
        ctx.fillRect(gx - 12, y1 + 18, 28, y2 - y1 - 36);
        ctx.fillStyle = '#2c2927';
        ctx.strokeStyle = '#12100e';
        ctx.lineWidth = 2.0;
        ctx.fillRect(gx - 10, y1 + 18, 20, y2 - y1 - 36);
        ctx.strokeRect(gx - 10, y1 + 18, 20, y2 - y1 - 36);
        ctx.strokeStyle = '#5c534a';
        ctx.lineWidth = 2.2;
        for (let py = y1 + 38; py < y2 - 24; py += 28) {
          ctx.beginPath();
          ctx.moveTo(gx - 12, py);
          ctx.lineTo(gx + 12, py);
          ctx.stroke();
        }
        const midY = (y1 + y2) * 0.5;
        ctx.fillStyle = '#9c261c';
        ctx.strokeStyle = '#24140e';
        ctx.lineWidth = 1.6;
        ctx.fillRect(gx - 13, midY - 22, 26, 44);
        ctx.strokeRect(gx - 13, midY - 22, 26, 44);
        ctx.font = 'bold 13px "Songti SC", serif';
        ctx.fillStyle = '#f8e2b2';
        ctx.textAlign = 'center';
        ctx.fillText('铁', gx, midY - 4);
        ctx.fillText('闸', gx, midY + 14);
      } else {
        ctx.strokeStyle = 'rgba(136, 114, 86, 0.55)';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(gx, y1 + 20);
        ctx.lineTo(gx, y2 - 20);
        ctx.stroke();
      }
      ctx.restore();
    }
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
  }) {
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
          ctx.translate(p.x, sy);
          if (p.type === 'archway') {
            // 西口「赤沙断驿」木石牌坊
            ctx.fillStyle = 'rgba(20, 14, 10, 0.30)';
            ctx.beginPath(); ctx.ellipse(18, 6, 98, 20, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#3b2b1e';
            ctx.fillRect(-72, -118, 12, 120);
            ctx.fillRect(60, -118, 12, 120);
            ctx.fillStyle = '#5c4e40';
            ctx.fillRect(-78, -14, 24, 16);
            ctx.fillRect(54, -14, 24, 16);
            ctx.fillStyle = '#2d2118';
            ctx.fillRect(-86, -112, 172, 12);
            ctx.fillRect(-78, -94, 156, 8);
            // 牌坊飞檐顶
            ctx.fillStyle = '#201914';
            ctx.beginPath();
            ctx.moveTo(-104, -116); ctx.quadraticCurveTo(0, -144, 104, -116);
            ctx.lineTo(86, -108); ctx.lineTo(-86, -108); ctx.closePath(); ctx.fill();
            // 牌匾
            ctx.fillStyle = '#261b13'; ctx.fillRect(-36, -104, 72, 22);
            ctx.strokeStyle = '#b48a4a'; ctx.lineWidth = 1.2; ctx.strokeRect(-34, -102, 68, 18);
            if (!silhouetteOnly) {
              ctx.fillStyle = '#f2dcb0';
              ctx.font = 'bold 12px "Songti SC", "STSong", serif';
              ctx.textAlign = 'center';
              ctx.fillText(p.plaque || '赤沙断驿', 0, -89);
              // 飘动红绸布幡
              const wv = Math.sin(time * 3.8 + p.x) * 8;
              ctx.fillStyle = '#a82c22';
              ctx.beginPath();
              ctx.moveTo(-64, -90); ctx.quadraticCurveTo(-68 + wv * 0.5, -62, -62 + wv, -38);
              ctx.lineTo(-54 + wv, -42); ctx.lineTo(-56, -90); ctx.closePath(); ctx.fill();
            }
          } else if (p.type === 'tea_shed') {
            // 精雕废茶棚（瓦檐、暖灯、沸茶铜壶与袅袅茶烟、老马剪影、竹凳茶桌）
            ctx.fillStyle = 'rgba(20, 14, 10, 0.30)';
            ctx.beginPath(); ctx.ellipse(16, 8, 92, 24, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#3a2b1e';
            ctx.fillRect(-64, -84, 8, 86);
            ctx.fillRect(56, -84, 8, 86);
            ctx.fillRect(-62, -46, 124, 5);
            // 背后挡风竹帘
            ctx.fillStyle = 'rgba(72, 54, 36, 0.55)';
            ctx.fillRect(-56, -78, 112, 34);
            // 木茶桌、茶碗与竹凳
            ctx.fillStyle = '#5a412a'; ctx.fillRect(-42, -24, 52, 8);
            ctx.fillStyle = '#3e2c1c'; ctx.fillRect(-38, -16, 5, 18); ctx.fillRect(2, -16, 5, 18);
            ctx.fillStyle = '#3e2c1c'; ctx.fillRect(-60, -14, 14, 5);
            // 老马斗笠剪影
            ctx.fillStyle = '#1f1916';
            ctx.fillRect(18, -36, 20, 32);
            ctx.beginPath(); ctx.arc(28, -44, 7, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#5a4a34';
            ctx.beginPath(); ctx.moveTo(12, -46); ctx.quadraticCurveTo(28, -58, 44, -46); ctx.closePath(); ctx.fill();
            // 茅草瓦檐屋顶
            ctx.fillStyle = '#291f17';
            ctx.beginPath();
            ctx.moveTo(-88, -78); ctx.quadraticCurveTo(0, -114, 88, -78);
            ctx.lineTo(72, -68); ctx.lineTo(-72, -68); ctx.closePath(); ctx.fill();
            if (!silhouetteOnly) {
              // 悬吊暖黄纸灯笼 + 茶壶蒸汽
              const sw = Math.sin(time * 2.5) * 4;
              ctx.strokeStyle = '#1e1610'; ctx.lineWidth = 1.5;
              ctx.beginPath(); ctx.moveTo(-50, -72); ctx.lineTo(-50 + sw, -54); ctx.stroke();
              const lg = ctx.createRadialGradient(-50 + sw, -48, 2, -50 + sw, -48, 36);
              lg.addColorStop(0, 'rgba(255, 188, 92, 0.50)');
              lg.addColorStop(1, 'rgba(255, 140, 48, 0)');
              ctx.fillStyle = lg;
              ctx.beginPath(); ctx.arc(-50 + sw, -48, 36, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = '#f2aa4c';
              ctx.beginPath(); ctx.ellipse(-50 + sw, -48, 6, 8, 0, 0, Math.PI * 2); ctx.fill();
              // 袅袅茶烟
              const st = (time * 0.5) % 1;
              ctx.fillStyle = `rgba(244, 238, 224, ${(Math.sin(st * Math.PI) * 0.34).toFixed(3)})`;
              ctx.beginPath(); ctx.arc(-14 + Math.sin(time * 2) * 5, -30 - st * 28, 4 + st * 5, 0, Math.PI * 2); ctx.fill();
            }
          } else if (p.type === 'watchtower' || p.type === 'gate_tower') {
            const isGate = p.type === 'gate_tower';
            ctx.fillStyle = 'rgba(20, 14, 10, 0.34)';
            ctx.beginPath(); ctx.ellipse(22, 8, isGate ? 72 : 56, 20, 0, 0, Math.PI * 2); ctx.fill();
            if (isGate) {
              // 东崖断桥石砌关楼碉台
              ctx.fillStyle = '#5c4e41';
              ctx.beginPath(); ctx.moveTo(-48, 4); ctx.lineTo(-40, -98); ctx.lineTo(40, -98); ctx.lineTo(48, 4); ctx.closePath(); ctx.fill();
              ctx.fillStyle = '#3d332a';
              ctx.beginPath(); ctx.moveTo(8, -98); ctx.lineTo(40, -98); ctx.lineTo(48, 4); ctx.lineTo(10, 4); ctx.closePath(); ctx.fill();
              // 垛口与黑瓦顶
              ctx.fillStyle = '#251d18';
              ctx.fillRect(-46, -106, 92, 10);
              ctx.beginPath(); ctx.moveTo(-58, -104); ctx.quadraticCurveTo(0, -138, 58, -104); ctx.closePath(); ctx.fill();
            } else {
              // 木质演武箭楼
              ctx.strokeStyle = '#3b2b1d'; ctx.lineWidth = 6;
              ctx.beginPath();
              ctx.moveTo(-32, 4); ctx.lineTo(-26, -88);
              ctx.moveTo(32, 4); ctx.lineTo(26, -88);
              ctx.moveTo(-30, -34); ctx.lineTo(30, -68);
              ctx.moveTo(30, -34); ctx.lineTo(-30, -68);
              ctx.stroke();
              ctx.fillStyle = '#4c3826'; ctx.fillRect(-40, -94, 80, 10);
              ctx.fillStyle = '#261d16';
              ctx.beginPath(); ctx.moveTo(-52, -124); ctx.quadraticCurveTo(0, -148, 52, -124); ctx.closePath(); ctx.fill();
              ctx.fillStyle = '#3b2b1d'; ctx.fillRect(-32, -124, 5, 32); ctx.fillRect(27, -124, 5, 32);
            }
          } else if (p.type === 'ruined_wall') {
            const w = p.w || 140;
            const h = p.h || 42;
            ctx.fillStyle = 'rgba(20, 14, 10, 0.26)';
            ctx.beginPath(); ctx.ellipse(10, 5, w * 0.56, 12, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#7c654d';
            ctx.beginPath();
            ctx.moveTo(-w * 0.5, 4);
            ctx.lineTo(-w * 0.48, -h);
            ctx.lineTo(-w * 0.14, -h + 6);
            ctx.lineTo(0, -h * 0.55);
            ctx.lineTo(w * 0.22, -h + 2);
            ctx.lineTo(w * 0.48, -h * 0.78);
            ctx.lineTo(w * 0.5, 4);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#544232';
            ctx.fillRect(-w * 0.48, -6, w * 0.96, 10);
            ctx.strokeStyle = 'rgba(34, 24, 16, 0.42)'; ctx.lineWidth = 1.4;
            ctx.beginPath(); ctx.moveTo(-w * 0.35, -h * 0.45); ctx.lineTo(w * 0.35, -h * 0.45); ctx.stroke();
          } else if (p.type === 'weapon_rack') {
            ctx.fillStyle = 'rgba(20, 14, 10, 0.26)';
            ctx.beginPath(); ctx.ellipse(4, 4, 34, 9, 0, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#3a2a1d'; ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(-26, 2); ctx.lineTo(-26, -42);
            ctx.moveTo(26, 2); ctx.lineTo(26, -42);
            ctx.moveTo(-30, -34); ctx.lineTo(30, -34);
            ctx.moveTo(-30, -14); ctx.lineTo(30, -14);
            ctx.stroke();
            ctx.strokeStyle = '#6c5a46'; ctx.lineWidth = 2.2;
            for (const wx of [-16, -4, 8, 18]) {
              ctx.beginPath(); ctx.moveTo(wx, 2); ctx.lineTo(wx + 2, -56); ctx.stroke();
              ctx.fillStyle = '#c8cfd4';
              ctx.beginPath(); ctx.moveTo(wx + 2, -65); ctx.lineTo(wx - 1, -54); ctx.lineTo(wx + 5, -54); ctx.closePath(); ctx.fill();
            }
          } else if (p.type === 'war_drum') {
            if ((p.hp ?? 24) <= 0) {
              // 劈碎后的战鼓残架与裂皮（明确视觉反馈：敌阵擂鼓枢纽已毁）
              ctx.fillStyle = 'rgba(20, 14, 10, 0.22)';
              ctx.beginPath(); ctx.ellipse(4, 5, 30, 10, 0, 0, Math.PI * 2); ctx.fill();
              ctx.strokeStyle = '#3b281a'; ctx.lineWidth = 4;
              ctx.beginPath(); ctx.moveTo(-22, 4); ctx.lineTo(-10, -10); ctx.moveTo(20, 5); ctx.lineTo(8, -12); ctx.stroke();
              ctx.fillStyle = '#5a1e18';
              ctx.beginPath(); ctx.ellipse(2, -4, 18, 8, 0.2, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = '#bfb08c';
              ctx.beginPath(); ctx.moveTo(-10, -6); ctx.lineTo(4, -10); ctx.lineTo(14, -2); ctx.lineTo(-6, 2); ctx.closePath(); ctx.fill();
            } else {
              const pulse = p._pulseFlash || 0;
              if (!silhouetteOnly && pulse > 0) {
                const pr = 26 + (1 - pulse / 0.72) * 115;
                ctx.strokeStyle = `rgba(224, 78, 42, ${(pulse * 0.85).toFixed(3)})`;
                ctx.lineWidth = 2.4;
                ctx.beginPath(); ctx.ellipse(0, -24, pr, pr * 0.45, 0, 0, Math.PI * 2); ctx.stroke();
              }
              const jiggle = pulse > 0 ? Math.sin(time * 42) * 2.5 : 0;
              ctx.fillStyle = 'rgba(20, 14, 10, 0.30)';
              ctx.beginPath(); ctx.ellipse(6, 5, 32, 11, 0, 0, Math.PI * 2); ctx.fill();
              ctx.strokeStyle = '#3b281a'; ctx.lineWidth = 5;
              ctx.beginPath(); ctx.moveTo(-22, 4); ctx.lineTo(-14, -42); ctx.moveTo(22, 4); ctx.lineTo(14, -42); ctx.stroke();
              ctx.fillStyle = pulse > 0 ? '#a82c20' : '#7e241b';
              ctx.beginPath(); ctx.ellipse(jiggle, -32, 24, 18, 0, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = '#e0cca2';
              ctx.beginPath(); ctx.ellipse(-10 + jiggle, -32, 10, 15, 0, 0, Math.PI * 2); ctx.fill();
              ctx.strokeStyle = '#2a1d14'; ctx.lineWidth = 1.6; ctx.stroke();
            }
          } else if (p.type === 'cart_wreck') {
            // 商队倾覆断车（带辐条木轮与散落货箱）
            ctx.fillStyle = 'rgba(20, 14, 10, 0.28)';
            ctx.beginPath(); ctx.ellipse(6, 6, 52, 16, 0, 0, Math.PI * 2); ctx.fill();
            ctx.save(); ctx.rotate(-0.14);
            ctx.fillStyle = '#5c422a'; ctx.fillRect(-38, -28, 66, 22);
            ctx.fillStyle = '#3e2c1b'; ctx.fillRect(-38, -14, 66, 8);
            ctx.strokeStyle = '#3a291a'; ctx.lineWidth = 4;
            ctx.beginPath(); ctx.moveTo(28, -12); ctx.lineTo(54, -4); ctx.stroke();
            ctx.restore();
            // 木辐轮
            ctx.strokeStyle = '#3b291a'; ctx.lineWidth = 3.5;
            ctx.beginPath(); ctx.arc(-18, -8, 15, 0, Math.PI * 2); ctx.stroke();
            for (let a = 0; a < 4; a++) {
              const ang = (a / 4) * Math.PI;
              ctx.beginPath(); ctx.moveTo(-18 - Math.cos(ang) * 14, -8 - Math.sin(ang) * 14);
              ctx.lineTo(-18 + Math.cos(ang) * 14, -8 + Math.sin(ang) * 14); ctx.stroke();
            }
          } else if (p.type === 'incense_burner' || p.type === 'brazier_stand') {
            ctx.fillStyle = 'rgba(20, 14, 10, 0.28)';
            ctx.beginPath(); ctx.ellipse(4, 4, 22, 8, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#474038';
            ctx.fillRect(-14, -22, 28, 20);
            ctx.fillStyle = '#332d27';
            ctx.fillRect(-18, -28, 36, 8);
            ctx.fillRect(-8, -4, 16, 6);
            if (!silhouetteOnly) {
              if (p.type === 'brazier_stand') {
                const fl = 0.88 + Math.sin(time * 8 + p.x) * 0.12;
                ctx.fillStyle = '#e86e28';
                ctx.beginPath(); ctx.moveTo(-9, -28); ctx.quadraticCurveTo(0, -52 * fl, 9, -28); ctx.closePath(); ctx.fill();
              } else {
                const st = (time * 0.35 + p.x * 0.01) % 1;
                ctx.fillStyle = `rgba(238, 232, 218, ${(Math.sin(st * Math.PI) * 0.36).toFixed(3)})`;
                ctx.beginPath(); ctx.arc(Math.sin(time * 1.8) * 6, -34 - st * 44, 5 + st * 9, 0, Math.PI * 2); ctx.fill();
              }
            }
          } else if (p.type === 'stone_lantern') {
            ctx.fillStyle = 'rgba(20, 14, 10, 0.26)';
            ctx.beginPath(); ctx.ellipse(6, 4, 16, 6, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#5c5349';
            ctx.fillRect(-6, -34, 12, 36);
            ctx.fillRect(-12, -46, 24, 14);
            ctx.fillStyle = '#3c352e';
            ctx.beginPath(); ctx.moveTo(-18, -45); ctx.lineTo(0, -58); ctx.lineTo(18, -45); ctx.closePath(); ctx.fill();
            if (!silhouetteOnly) {
              ctx.fillStyle = '#f2b85c';
              ctx.fillRect(-5, -42, 10, 7);
            }
          } else if (p.type === 'pine_tree') {
            const sc = p.scale || 1;
            ctx.scale(sc, sc);
            ctx.fillStyle = 'rgba(20, 15, 11, 0.28)';
            ctx.beginPath(); ctx.ellipse(12, 4, 42, 13, 0, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#2d2219'; ctx.lineCap = 'round'; ctx.lineWidth = 9;
            ctx.beginPath(); ctx.moveTo(0, 2); ctx.quadraticCurveTo(-10, -44, 6, -92); ctx.stroke();
            ctx.lineWidth = 4.5;
            ctx.beginPath();
            ctx.moveTo(-2, -48); ctx.lineTo(-36, -64);
            ctx.moveTo(2, -66); ctx.lineTo(38, -78);
            ctx.stroke();
            // 水墨苍松分层松冠
            const sway = Math.sin(time * 1.6 + p.x * 0.01) * 3;
            ctx.fillStyle = silhouetteOnly ? '#181512' : '#2c382b';
            ctx.beginPath(); ctx.ellipse(-28 + sway, -68, 30, 12, -0.1, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.ellipse(30 + sway, -82, 32, 13, 0.1, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = silhouetteOnly ? '#181512' : '#3a4a37';
            ctx.beginPath(); ctx.ellipse(4 + sway, -100, 38, 15, 0, 0, Math.PI * 2); ctx.fill();
          } else if (p.type === 'grass_tuft') {
            const sway = Math.sin(time * 2.6 + p.x * 0.02) * 5;
            ctx.strokeStyle = silhouetteOnly ? '#1c1814' : '#7b6c46';
            ctx.lineWidth = 1.9;
            for (let g = -2; g <= 2; g++) {
              const h = 14 + ((g + 3) % 3) * 6;
              ctx.beginPath();
              ctx.moveTo(g * 4, 0);
              ctx.quadraticCurveTo(g * 5 + sway * 0.4, -h * 0.6, g * 8 + sway, -h);
              ctx.stroke();
            }
          } else if (p.type === 'altar_ring') {
            ctx.strokeStyle = 'rgba(92, 74, 54, 0.48)';
            ctx.lineWidth = 4;
            ctx.beginPath(); ctx.ellipse(0, 0, 145, 74, 0, 0, Math.PI * 2); ctx.stroke();
            ctx.strokeStyle = 'rgba(186, 146, 86, 0.34)';
            ctx.lineWidth = 1.8;
            ctx.beginPath(); ctx.ellipse(0, 0, 118, 60, 0, 0, Math.PI * 2); ctx.stroke();
          } else if (p.type === 'pillar') {
            ctx.fillStyle = 'rgba(20, 16, 12, 0.30)';
            ctx.beginPath(); ctx.ellipse(8, 4, 24, 9, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#625447';
            ctx.fillRect(-14, -78, 28, 80);
            ctx.fillStyle = '#3f352d';
            ctx.fillRect(2, -78, 12, 80);
            ctx.fillStyle = '#756657';
            ctx.fillRect(-19, -85, 38, 9);
            ctx.fillRect(-17, -4, 34, 7);
          } else if (p.type === 'rock') {
            const sc = p.scale || 1;
            ctx.scale(sc, sc);
            ctx.fillStyle = 'rgba(22, 16, 12, 0.28)';
            ctx.beginPath(); ctx.ellipse(8, 5, 38, 14, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#735a46';
            ctx.beginPath();
            ctx.moveTo(-34, 3); ctx.lineTo(-22, -26); ctx.lineTo(8, -36); ctx.lineTo(32, -12); ctx.lineTo(28, 4);
            ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#4c3a2d';
            ctx.beginPath();
            ctx.moveTo(4, -34); ctx.lineTo(32, -12); ctx.lineTo(28, 4); ctx.lineTo(-2, 4);
            ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#927459';
            ctx.beginPath();
            ctx.moveTo(-22, -26); ctx.lineTo(8, -36); ctx.lineTo(4, -22); ctx.lineTo(-14, -14);
            ctx.closePath(); ctx.fill();
          } else if (p.type === 'dead_tree') {
            const sc = p.scale || 1;
            ctx.scale(sc, sc);
            ctx.fillStyle = 'rgba(20, 16, 12, 0.26)';
            ctx.beginPath(); ctx.ellipse(10, 3, 32, 10, 0, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#2d2119'; ctx.lineCap = 'round';
            ctx.lineWidth = 8;
            ctx.beginPath(); ctx.moveTo(0, 2); ctx.quadraticCurveTo(-7, -38, 3, -74); ctx.stroke();
            ctx.lineWidth = 4.2;
            ctx.beginPath();
            ctx.moveTo(-2, -42); ctx.lineTo(-30, -68);
            ctx.moveTo(1, -54); ctx.lineTo(32, -76);
            ctx.moveTo(3, -68); ctx.lineTo(-16, -96);
            ctx.stroke();
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(-20, -58); ctx.lineTo(-38, -56);
            ctx.moveTo(20, -68); ctx.lineTo(38, -88);
            ctx.stroke();
          } else if (p.type === 'oil_jar' || p.type === 'wine_jar') {
            const isOil = p.type === 'oil_jar';
            ctx.fillStyle = 'rgba(18, 14, 10, 0.28)';
            ctx.beginPath(); ctx.ellipse(3, 3, 14, 5.5, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = isOil ? '#3a231c' : '#76492d';
            ctx.beginPath(); ctx.ellipse(0, -12, 12, 14, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = isOil ? '#b83226' : '#d2a24e';
            ctx.fillRect(-6, -26, 12, 5);
          } else if (p.type === 'wood_barricade') {
            // 写实木尖刺拒马（三组斜交削尖木桩 + 横梁 + 麻绳绑扎，彻底替换简陋 X 符号！）
            ctx.fillStyle = 'rgba(20, 14, 10, 0.30)';
            ctx.beginPath(); ctx.ellipse(8, 5, 44, 11, 0, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#3b291a'; ctx.lineWidth = 5; ctx.lineCap = 'round';
            for (const bx of [-26, 0, 26]) {
              ctx.beginPath();
              ctx.moveTo(bx - 12, 4); ctx.lineTo(bx + 12, -32);
              ctx.moveTo(bx + 12, 4); ctx.lineTo(bx - 12, -28);
              ctx.stroke();
            }
            ctx.strokeStyle = '#5a402a'; ctx.lineWidth = 7;
            ctx.beginPath(); ctx.moveTo(-36, -13); ctx.lineTo(36, -13); ctx.stroke();
            ctx.strokeStyle = '#b69c72'; ctx.lineWidth = 2;
            for (const bx of [-26, 0, 26]) {
              ctx.beginPath(); ctx.moveTo(bx - 4, -18); ctx.lineTo(bx + 4, -8); ctx.stroke();
            }
          }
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

  function renderTerrainLayer(ctx, { camX, camY, zoom, viewW, viewH, time, factsProxy }) {
    visualCache.renderVisibleChunks(ctx, {
      camX,
      camY,
      zoom,
      viewW,
      viewH,
      frameBudgetMs: 4.5,
    });
    const S = TERRAIN_STYLES[visualCache.styleId] || TERRAIN_STYLES.C;
    drawValleyMistLayer(ctx, mistClouds, {
      time,
      mistScale: S.mist,
      camX,
      camY,
      viewW,
      viewH,
      zoom,
    });
    const halfW = (viewW * 0.5) / zoom + 200;
    const halfH = (viewH * 0.5) / zoom + 200;
    const viewRect = { x1: camX - halfW, x2: camX + halfW, y1: camY - halfH, y2: camY + halfH };
    drawBridges(ctx, factsProxy, viewRect);
    drawContinentGates(ctx, factsProxy, viewRect);
    drawEncounterBeacons(ctx, allBeacons, { camX, camY, viewW, viewH, zoom, time });
  }

  function renderPostOverlays(ctx, { overlookState, hero, viewW, viewH, time, timeId }) {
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
