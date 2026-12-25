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
  EXPANSION_SCENERY_PROPS,
  EXPANSION_SCENERY_REEDS,
  resolveBasinAtPoint,
  WATERFALL_PASSAGES,
  WORLD_H,
  WORLD_W,
} from '../terrain/continentSpec.js';
import { createMacroLut } from '../terrain/macroLut.js';
import { createHeightTileCache } from '../terrain/heightTileCache.js';
import { TERRAIN_STYLES } from '../terrain/chunkBaker.js';
import { createVisualChunkCache } from '../terrain/visualChunkCache.js';
import { createCliffOcclusionCompositor } from '../terrain/cliffOcclusion.js';
import { drawOverlookSkylineLayer, drawValleyMistLayer } from '../terrain/skylineLayer.js';
import { combatInView } from '../render/inkSky.js';
import { drawTimeGradingOverlay } from '../render/timeGrading.js';
import { ATTIRE_SHRINE_SPECS } from '../combat/heroBuild.js';
import { WATCH_BEACON_SPECS } from './mapFogSystem.js';
import {
  drawAttireShrineInk,
  drawWatchBeaconInk,
  drawContinentBladeScarInk,
  drawContinentBridges,
  drawContinentCampfireInk,
  drawContinentGatesInk,
  drawContinentPortalInk,
  drawContinentPropInk,
  drawContinentReedPatchInk,
  drawContinentStorySpotInk,
  drawContinentTravelerInk,
} from '../render/continentPropsRenderer.js';
import { resolveWorldRappelPosts } from '../physics/rappelSystem.js';
import { createEntityStreamer } from './entityStreamer.js';
import {
  drawEncounterBeacons,
  expandRegionSpec,
  updateEncounterEcology,
} from './encounterGrammar.js';
import { ALL_REGION_SPECS } from './regions/index.js';
import { createContinentHazards } from './continentHazards.js';
import { createCitadelAlliesSystem } from './citadelAllies.js';
import { createRefugeeEventsSystem } from './refugeeEvents.js';
import { createContinentDecals } from '../render/continentDecals.js';
import { createScenicVistasSystem } from './scenicVistas.js';
import { createLivingNatureSystem } from './livingNature.js';
import { createWeatherSystem } from './weatherSystem.js';
import { createCliffCascadesSystem } from './cliffCascades.js';
import { createGeologicalWondersSystem } from './geologicalWonders.js';
import { createWayfinderAndLandmarks } from './wayfinderAndLandmarks.js';
import { createPassGuidanceSystem } from './passGuidance.js';
import { createInkWashSpriteBank } from '../render/inkWashSprites.js';
import { createInkSanctuariesSystem } from './inkSanctuaries.js';
import { createQinDemonBossSystem } from './qinDemonBoss.js';
import { createRainforestAtmosphereSystem } from './rainforestAtmosphere.js';
import { createRainforestBiomeEngine } from './rainforestBiomeEngine.js';
import { createGrasslandBiomeEngine } from './grasslandBiomeEngine.js';
import { createThunderBiomeEngine } from './thunderBiomeEngine.js';
import { computeCitadelBattleState } from '../narrative/citadelBattleState.js';

export const CONTINENT_BOUNDS = Object.freeze({
  x1: 1420,
  y1: 1420,
  x2: WORLD_W - 1420,
  y2: WORLD_H - 1420,
});

export function buildFactsProxy(worldFacts) {
  const has = (k) => (worldFacts ? worldFacts.has(k) : false);
  const ironDecree = has('has_iron_decree') || has('boss_defeated') || has('boss_spared');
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


  // === Phase D-Polish: 3 倍新大陆全部跨区入口与望烽碑工笔造景（单一真源来自 continentSpec.js） ===
  for (let i = 0; i < EXPANSION_SCENERY_PROPS.length; i++) {
    const sp = EXPANSION_SCENERY_PROPS[i];
    allProps.push({
      ...sp,
      terrainZ: sampleZFast(sp.x, sp.y),
    });
  }
  for (let i = 0; i < EXPANSION_SCENERY_REEDS.length; i++) {
    const rd = EXPANSION_SCENERY_REEDS[i];
    allReeds.push({
      ...rd,
      terrainZ: sampleZFast(rd.x, rd.y),
    });
  }

  // === 残墙/巨岩/石柱/箭楼/断车 512×512 空间掩体与视线遮挡索引（Step 2） ===
  const coverHash = createSpatialHash(512);
  const coverObstacles = [];

  function buildPropCoverFootprint(p) {
    if (!p || !p.type) return null;
    const sc = p.scale || 1;
    if (p.type === 'ruined_wall' || p.type === 'jungle_ruin_wall' || p.type === 'steppe_earth_wall') {
      const hw = Math.max(24, (p.w || 136) * 0.46);
      return { x1: p.x - hw, y1: p.y - 12, x2: p.x + hw, y2: p.y + 10, coverKind: 'half', prop: p };
    }
    if (p.type === 'steppe_relay_ruin' || p.type === 'steppe_windmill_ruin' || p.type === 'thunder_temple_ruin') {
      const hw = (p.type === 'steppe_windmill_ruin' ? 42 : p.type === 'thunder_temple_ruin' ? 54 : 64) * sc;
      return { x1: p.x - hw, y1: p.y - 20, x2: p.x + hw, y2: p.y + 14, coverKind: 'full', prop: p };
    }
    if (p.type === 'steppe_sheepfold_fence') {
      const hw = 48 * sc;
      return { x1: p.x - hw, y1: p.y - 10, x2: p.x + hw, y2: p.y + 10, coverKind: 'half', prop: p };
    }
    if (p.type === 'cart_wreck' || p.type === 'mossy_fallen_log' || p.type === 'steppe_wagon') {
      return { x1: p.x - 38, y1: p.y - 14, x2: p.x + 38, y2: p.y + 12, coverKind: 'half', prop: p };
    }
    if (p.type === 'wood_barricade') {
      return { x1: p.x - 32, y1: p.y - 12, x2: p.x + 32, y2: p.y + 10, coverKind: 'half', prop: p };
    }
    if (p.type === 'frost_ice_wall') {
      return { x1: p.x - 42, y1: p.y - 16, x2: p.x + 42, y2: p.y + 14, coverKind: 'full', prop: p };
    }
    if (p.type === 'rock' || p.type === 'mossy_boulder' || p.type === 'basalt_spire') {
      const rx = 24 * sc;
      const ry = 12 * sc;
      return { x1: p.x - rx, y1: p.y - ry, x2: p.x + rx, y2: p.y + ry * 0.85, coverKind: sc >= 1.15 ? 'full' : 'half', prop: p };
    }
    if (p.type === 'pillar' || p.type === 'thunder_pillar' || p.type === 'steppe_megalith' || p.type === 'copper_conductor' || p.type === 'thunder_bell') {
      const rx = p.type === 'steppe_megalith' ? 24 * sc : 16;
      return { x1: p.x - rx, y1: p.y - 12, x2: p.x + rx, y2: p.y + 12, coverKind: 'full', prop: p };
    }
    if (p.type === 'steppe_trilithon') {
      return { x1: p.x - 54 * sc, y1: p.y - 18, x2: p.x + 54 * sc, y2: p.y + 14, coverKind: 'full', prop: p };
    }
    if (p.type === 'steppe_prayer_cairn') {
      return { x1: p.x - 22 * sc, y1: p.y - 10, x2: p.x + 22 * sc, y2: p.y + 10, coverKind: 'half', prop: p };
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
    if ((p.type === 'pillar' || p.type === 'steppe_megalith' || p.type === 'wood_barricade' || p.type === 'frost_ice_wall') && ((p.hp != null && p.hp <= 0) || p.collapsed)) return false;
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
  const hazards = createContinentHazards({ heightCache, props: allProps, campfires });
  const citadelAllies = createCitadelAlliesSystem({ heightCache });
  const refugeeEvents = createRefugeeEventsSystem({ heightCache });
  const decals = createContinentDecals({
    heightCache,
    props: allProps,
    campfires,
    portals: allPortals,
    strongholds: allStrongholds,
  });
  const inkWashSprites = createInkWashSpriteBank();
  const scenicVistas = createScenicVistasSystem({ heightCache, spriteBank: inkWashSprites });
  const livingNature = createLivingNatureSystem({ heightCache });
  const weather = createWeatherSystem({ heightCache, campfires, props: allProps });
  const cliffCascades = createCliffCascadesSystem({ heightCache });
  const geologicalWonders = createGeologicalWondersSystem({ heightCache });
  const wayfinder = createWayfinderAndLandmarks({ heightCache, macroLut, spriteBank: inkWashSprites });
  const passGuidance = createPassGuidanceSystem({ heightCache, rappelPosts });
  const inkSanctuaries = createInkSanctuariesSystem({ heightCache, spriteBank: inkWashSprites });
  const qinDemonBoss = createQinDemonBossSystem({ heightCache, inkSanctuaries });
  const rainforestAtmosphere = createRainforestAtmosphereSystem();
  const rainforestBiome = createRainforestBiomeEngine({ heightCache, spriteBank: inkWashSprites });
  const grasslandBiome = createGrasslandBiomeEngine({ heightCache, spriteBank: inkWashSprites });
  const thunderBiome = createThunderBiomeEngine({ heightCache, spriteBank: inkWashSprites });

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

  // 精确回填近处物件与营火的高清 Layer 1 海拔（严格非阻塞：仅在对应高度片就绪后自动精修，绝不卡顿主线程！）
  function refineZ(obj) {
    if (!obj || obj._refinedZ) return obj?.terrainZ || 0;
    const z = heightCache.sampleZIfReady ? heightCache.sampleZIfReady(obj.x, obj.y) : heightCache.sampleZ(obj.x, obj.y);
    if (z === null) return obj.terrainZ || 0;
    obj.terrainZ = z;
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

  const allAttireShrines = ATTIRE_SHRINE_SPECS.map((sp) => ({
    ...sp,
    terrainZ: heightCache.sampleZ(sp.x, sp.y),
  }));

  const allWatchBeacons = WATCH_BEACON_SPECS.map((sp) => ({
    ...sp,
    terrainZ: heightCache.sampleZ(sp.x, sp.y),
  }));

  function getNearestWaterfallAction(hero, attireSpec = null) {
    if (!hero) return null;
    const canDive = Boolean(attireSpec && attireSpec.waterfallDive);
    const hz = Number.isFinite(hero.terrainZ) ? hero.terrainZ : 0;
    for (let i = 0; i < WATERFALL_PASSAGES.length; i++) {
      const wf = WATERFALL_PASSAGES[i];
      const dLip = Math.hypot(hero.x - wf.lipX, hero.y - wf.lipY);
      if (dLip <= wf.lipRadius && hz > -0.45) {
        if (canDive) {
          return { kind: 'waterfall_dive', passage: wf, dist: dLip, label: `顺瀑而下 → ${wf.destRegionName.replace(/\s+/g, '')}` };
        }
        return { kind: 'waterfall_lip_pushback', passage: wf, dist: dLip };
      }
      const dPool = Math.hypot(hero.x - wf.poolX, hero.y - wf.poolY);
      if (dPool <= wf.poolRadius && hz <= -0.45) {
        if (canDive) {
          return { kind: 'waterfall_ascend', passage: wf, dist: dPool, label: `逆瀑跃升 → ${wf.returnRegionName.replace(/\s+/g, '')}` };
        }
        return { kind: 'waterfall_pool_pushback', passage: wf, dist: dPool };
      }
    }
    return null;
  }

  function getNearestWatchBeacon(hero, mapFog = null, maxDist = 128) {
    let best = null;
    let bestD = maxDist;
    for (let i = 0; i < allWatchBeacons.length; i++) {
      const wb = allWatchBeacons[i];
      if (mapFog && typeof mapFog.isBeaconLit === 'function' && mapFog.isBeaconLit(wb.id)) continue;
      const d = Math.hypot(hero.x - wb.x, hero.y - wb.y);
      if (d < bestD) { bestD = d; best = wb; }
    }
    return best;
  }

  function getNearestAttireShrine(hero, worldFacts = null, maxDist = 115) {
    let best = null;
    let bestD = maxDist;
    for (let i = 0; i < allAttireShrines.length; i++) {
      const sh = allAttireShrines[i];
      if (worldFacts && sh.factKey && worldFacts.has(sh.factKey)) continue;
      const d = Math.hypot(hero.x - sh.x, hero.y - sh.y);
      if (d < bestD) { bestD = d; best = sh; }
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

  const isStealthFoliage = (p) => Boolean(p && (p.type === 'fern_cluster' || p.type === 'steppe_tall_grass' || p.type === 'steppe_reed_bed'));
  const fernCovers = [
    ...allProps.filter(isStealthFoliage),
    ...((rainforestBiome && rainforestBiome.scenicFlora) ? rainforestBiome.scenicFlora.filter(isStealthFoliage) : []),
    ...((grasslandBiome && grasslandBiome.scenicFlora) ? grasslandBiome.scenicFlora.filter(isStealthFoliage) : []),
  ];

  function isActorInReedCover(x, y) {
    for (let i = 0; i < allReeds.length; i++) {
      const rd = allReeds[i];
      const dx = (x - rd.x) / (rd.rx || 140);
      const dy = (y - rd.y) / (rd.ry || 70);
      if (dx * dx + dy * dy <= 1.0) return true;
    }
    for (let i = 0; i < fernCovers.length; i++) {
      const fn = fernCovers[i];
      const sc = fn.scale || 1.0;
      const dx = (x - fn.x) / (76 * sc);
      const dy = (y - fn.y) / (42 * sc);
      if (dx * dx + dy * dy <= 1.0) return true;
    }
    return false;
  }

  function getTerrainPhysicsAt(x, y, { inCoverShadow = false, litCampfires = null } = {}) {
    return hazards.sampleTerrainPhysicsAt(x, y, {
      inCoverShadow,
      weatherState: weather.getState(),
      litCampfires,
    });
  }

  function updateHazards(dt, opts) {
    hazards.update(dt, { ...(opts || {}), weatherState: weather.getState() });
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

  /** 绘制东崖吊桥与古河石拱桥（支持物理落桥动画与 2D 手绘水墨精绘） */
  function drawBridges(ctx, factsProxy, viewRect, time = 0, renderMode = 'normal', animState = null) {
    drawContinentBridges(ctx, CONTINENT_BRIDGES, factsProxy, viewRect, time, renderMode, animState);
  }

  function drawContinentGates(ctx, factsProxy, viewRect, renderMode = 'normal', animState = null) {
    drawContinentGatesInk(ctx, CONTINENT_GATES, factsProxy, viewRect, renderMode, animState);
  }


  /** 绘制 4 条绝壁降索与北崖长索绞盘木架 + 迎风朱金长幡 + 凌空钢索（远距高辨识度，告别隐蔽小黑柱！） */
  function drawRappelCablesAndPosts(ctx, factsProxy, viewRect, time = 0) {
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
      const sway = Math.sin(time * 3.6 + i * 2.1) * 4.5;
      ctx.save();
      for (const [px, py, isTop] of [[tx, ty, true], [bx, by, false]]) {
        // 接地投影 + 崖缘引导石堆
        ctx.fillStyle = 'rgba(20, 15, 10, 0.34)';
        ctx.beginPath();
        ctx.ellipse(px + 3, py + 3, 20, 7.5, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#7b6e5e';
        ctx.strokeStyle = '#1b140f';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.ellipse(px - 10, py + 2, 7, 4, -0.1, 0, Math.PI * 2);
        ctx.ellipse(px + 10, py + 3, 6.5, 3.8, 0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 厚重铁木双柱绞盘架
        ctx.fillStyle = '#3d2d20';
        ctx.strokeStyle = '#18120d';
        ctx.lineWidth = 1.6;
        ctx.fillRect(px - 8, py - 46, 6.5, 48);
        ctx.strokeRect(px - 8, py - 46, 6.5, 48);
        ctx.fillRect(px + 2, py - 40, 5.5, 42);
        ctx.strokeRect(px + 2, py - 40, 5.5, 42);
        // 铁箍横梁与绞索轮
        ctx.fillStyle = '#5c4e41';
        ctx.fillRect(px - 11, py - 48, 22, 6);
        ctx.strokeRect(px - 11, py - 48, 22, 6);
        ctx.fillStyle = unlocked ? '#c79a52' : '#6c6258';
        ctx.beginPath();
        ctx.arc(px, py - 29, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 迎风高辨识度长朱幡（未解锁为灰麻幡，解锁后为朱金醒目引路幡！）
        ctx.fillStyle = unlocked ? '#c43427' : '#7b7064';
        ctx.strokeStyle = '#1b140f';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(px + 8, py - 47);
        ctx.quadraticCurveTo(px + 22, py - 44 + sway * 0.45, px + 34, py - 37 + sway);
        ctx.lineTo(px + 28, py - 29 + sway * 0.8);
        ctx.quadraticCurveTo(px + 17, py - 36 + sway * 0.35, px + 8, py - 38);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        if (unlocked && isTop) {
          ctx.strokeStyle = 'rgba(250, 222, 148, 0.80)';
          ctx.lineWidth = 1.05;
          ctx.beginPath();
          ctx.moveTo(px + 10, py - 45);
          ctx.quadraticCurveTo(px + 22, py - 42 + sway * 0.45, px + 32, py - 36 + sway);
          ctx.stroke();
        }
      }
      if (unlocked) {
        // 凌空钢索（与 stepRappelRide 严格共享同一二次贝塞尔控制点 midY = (ty+by)*0.5 - 32，确保人物严丝合缝贴索滑降！）
        const midX = (tx + bx) * 0.5;
        const midY = (ty + by) * 0.5 - 32;
        ctx.strokeStyle = 'rgba(20, 14, 10, 0.24)';
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.moveTo(tx, ty - 26);
        ctx.quadraticCurveTo(midX, midY + 12, bx, by - 18);
        ctx.stroke();

        ctx.strokeStyle = '#1e1712';
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.moveTo(tx, ty - 30);
        ctx.quadraticCurveTo(midX, midY, bx, by - 26);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(244, 214, 152, 0.55)';
        ctx.lineWidth = 1.05;
        ctx.beginPath();
        ctx.moveTo(tx, ty - 31);
        ctx.quadraticCurveTo(midX, midY - 1, bx, by - 27);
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
    hero = null,
    stage = null,
    windGust = 1.0,
    silhouetteOnly = false,
    renderMode = 'normal',
  }) {
    const isInkDomain = renderMode === 'ink_domain';
    // 仅纯剪影顿帧启用全黑 propSil；玄墨剑境保留手绘雪松/石碑/铜盆水墨层次（告别死黑贴纸与白边光晕！）
    const propSil = silhouetteOnly;
    const inView = (x, sy, pad = 260) => (
      x >= viewRect.x1 - pad && x <= viewRect.x2 + pad
      && sy >= viewRect.y1 - pad && sy <= viewRect.y2 + pad
    );

    // A. 12 处独立营火（手绘围石、焦木柴堆与暖金火星）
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
          if (isInkDomain) { ctx.shadowColor = '#f5f1e6'; ctx.shadowBlur = 3.5; }
          ctx.translate(c.x, sy);
          drawContinentCampfireInk(ctx, c, { time, isLit, propSil, silhouetteOnly, isInkDomain });
          ctx.restore();
        },
      });
    }

    // B. 芦苇潜行掩体（柔羽湿地影 + 弯垂苇叶与蓬松芦花穗，零生硬棕色大椭圆）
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
          drawContinentReedPatchInk(ctx, rd, {
            time,
            windGust,
            heroX: hero ? hero.x : null,
            heroY: hero ? hero.y : null,
            propSil,
            silhouetteOnly,
            sprites: inkWashSprites,
          });
          ctx.restore();
        },
      });
    }

    // C. 室内洞窟门户（按古庙/古井/炭窟/冰窟/暗渠差异化 2D 手绘水墨精绘）
    for (let i = 0; i < allPortals.length; i++) {
      const p = allPortals[i];
      const approxSy = p.y - p.terrainZ * CLIFF_H;
      if (!inView(p.x, approxSy, 300)) continue;
      const z = refineZ(p);
      const sy = p.y - z * CLIFF_H;
      drawQueue.push({
        y: p.y,
        draw: (ctx) => {
          ctx.save();
          if (isInkDomain) { ctx.shadowColor = '#f5f1e6'; ctx.shadowBlur = 3.5; }
          ctx.translate(p.x, sy);
          drawContinentPortalInk(ctx, p, { time, propSil, silhouetteOnly, isInkDomain });
          ctx.restore();
        },
      });
    }
    // D. 丰富水墨建筑与环境物件（牌坊、废茶棚、箭楼、断墙、关楼、兵架、战鼓、断车、古松、枯树、荒草、石灯、香炉、拒马、岩块、石柱、油酒坛）
    for (let i = 0; i < allProps.length; i++) {
      const p = allProps[i];
      if ((p.type === 'wine_jar' || p.type === 'oil_jar') && !p.intact) continue;
      if ((p.type === 'pillar' || p.type === 'wood_barricade' || p.type === 'frost_ice_wall') && p.hp <= 0) continue;
      if (p.type === 'frost_ice_wall' && p.factKey && worldFacts && worldFacts.has(p.factKey)) { p.hp = 0; continue; }
      if (p.requiresFact && (!worldFacts || !worldFacts.has(p.requiresFact))) continue;
      const approxSy = p.y - p.terrainZ * CLIFF_H;
      if (!inView(p.x, approxSy, 320)) continue;
      const z = refineZ(p);
      const sy = p.y - z * CLIFF_H;

      drawQueue.push({
        y: p.type === 'grass_tuft' || p.type === 'altar_ring' || p.type === 'sword_tomb_scars' || p.type === 'citadel_dais' ? p.y - 260 : p.y,
        draw: (ctx) => {
          ctx.save();
          // 玄墨剑境取消生硬白边光晕，让雪松/石碑/残剑丛以真实水墨工笔融入雪崖！
          ctx.translate(p.x, sy);
          drawContinentPropInk(ctx, p, {
            time,
            windGust,
            heroX: hero ? hero.x : null,
            heroY: hero ? hero.y : null,
            propSil,
            silhouetteOnly,
            isInkDomain,
            sprites: inkWashSprites,
          });
          ctx.restore();
        },
      });
    }

    // E. 悬赏榜 / 雕檐石碑 / 残锋试锋石 / 故人行客（统一水墨精绘）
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
          if (isInkDomain) { ctx.shadowColor = '#f5f1e6'; ctx.shadowBlur = 3.5; }
          ctx.translate(s.x, sy);
          drawContinentStorySpotInk(ctx, s, { propSil, silhouetteOnly, sprites: inkWashSprites });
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
      const learned = worldFacts ? worldFacts.has(s.scarId || s.id) : false;
      drawQueue.push({
        y: s.y,
        draw: (ctx) => {
          ctx.save();
          if (isInkDomain) { ctx.shadowColor = '#f5f1e6'; ctx.shadowBlur = 3.5; }
          ctx.translate(s.x, sy);
          drawContinentBladeScarInk(ctx, s, { time, idx: i, learned, propSil, silhouetteOnly });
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
          if (isInkDomain) { ctx.shadowColor = '#f5f1e6'; ctx.shadowBlur = 3.5; }
          ctx.translate(tr.x, sy);
          drawContinentTravelerInk(ctx, tr, { time, propSil, silhouetteOnly });
          ctx.restore();
        },
      });
    }

    // E-2. 地域宝衣秘龛（冰晶霜甲寒玉龛 / 蛟龙鳞甲龙渊龛）
    for (let i = 0; i < allAttireShrines.length; i++) {
      const sh = allAttireShrines[i];
      const approxSy = sh.y - sh.terrainZ * CLIFF_H;
      if (!inView(sh.x, approxSy, 220)) continue;
      const z = refineZ(sh);
      const sy = sh.y - z * CLIFF_H;
      const claimed = Boolean(worldFacts && sh.factKey && worldFacts.has(sh.factKey));
      drawQueue.push({
        y: sh.y,
        draw: (ctx) => {
          ctx.save();
          if (isInkDomain) { ctx.shadowColor = '#f5f1e6'; ctx.shadowBlur = 3.5; }
          ctx.translate(sh.x, sy);
          drawAttireShrineInk(ctx, sh, { time, claimed, propSil, silhouetteOnly });
          ctx.restore();
        },
      });
    }

    // E-3. 区域主「望烽碑」（高耸石烽地标，点亮散开整片流域舆图云海！）
    for (let i = 0; i < allWatchBeacons.length; i++) {
      const wb = allWatchBeacons[i];
      const approxSy = wb.y - wb.terrainZ * CLIFF_H;
      if (!inView(wb.x, approxSy, 260)) continue;
      const z = refineZ(wb);
      const sy = wb.y - z * CLIFF_H;
      const lit = Boolean(worldFacts && wb.factKey && worldFacts.has(wb.factKey));
      drawQueue.push({
        y: wb.y,
        draw: (ctx) => {
          ctx.save();
          if (isInkDomain) { ctx.shadowColor = '#f5f1e6'; ctx.shadowBlur = 3.5; }
          ctx.translate(wb.x, sy);
          drawWatchBeaconInk(ctx, wb, { time, lit, propSil, silhouetteOnly, sprites: inkWashSprites });
          ctx.restore();
        },
      });
    }

    // F. 2.5D 狂草泼墨火墙与爆燃烟焰柱（与全大陆角色/建筑按 Y 轴深度穿插！）
    if (!silhouetteOnly && hazards && typeof hazards.collectFireWallDrawables === 'function') {
      hazards.collectFireWallDrawables(drawQueue, { stage, viewRect, time, windGust, renderMode });
    }
  }

  /** 进入沈孤鸿/谢无咎竞技场时提前预烘 Style E 分块，确保领域展开当帧重烘 0 次！ */
  function warmUpDomainStyleAround(worldX, screenY, radiusChunks = 2) {
    domainVisualCache.warmUpAround(worldX, screenY, radiusChunks);
  }

  /** 长视距营火炊烟：让 12 处大世界营火在 1.5~2 屏外即可见袅袅烟柱，自然牵引玩家走向休整点 */
  function drawCampfireSmokePlumes(ctx, { camX, camY, viewW, viewH, zoom, time, litCampfires = null }) {
    const halfW = (viewW * 0.5) / zoom + 560;
    const halfH = (viewH * 0.5) / zoom + 720;
    for (let i = 0; i < campfires.length; i++) {
      const c = campfires[i];
      const sx = c.x;
      const sy = c.y - (c.terrainZ || 0) * CLIFF_H;
      if (!Number.isFinite(sx) || !Number.isFinite(sy)) continue;
      if (sx < camX - halfW || sx > camX + halfW || sy < camY - halfH || sy > camY + halfH) continue;
      const isLit = Boolean(litCampfires && typeof litCampfires.has === 'function' ? litCampfires.has(c.id) : false);
      const plumeH = isLit ? 340 : 210;
      const puffCount = isLit ? 5 : 3;
      ctx.save();
      for (let k = 0; k < puffCount; k++) {
        const phase = (time * (isLit ? 0.22 : 0.16) + k / puffCount + i * 0.17) % 1;
        const rise = 24 + phase * plumeH;
        const drift = Math.sin(time * 0.8 + k * 1.5 + i) * (10 + phase * 32) + phase * 24;
        const r = (isLit ? 14 : 10) + phase * (isLit ? 36 : 24);
        const alpha = Math.sin(phase * Math.PI) * (isLit ? 0.28 : 0.16);
        if (alpha <= 0.015) continue;
        const grad = ctx.createRadialGradient(sx + drift, sy - rise, 2, sx + drift, sy - rise, r);
        if (isLit) {
          grad.addColorStop(0, `rgba(248, 236, 212, ${alpha.toFixed(3)})`);
          grad.addColorStop(1, 'rgba(248, 236, 212, 0)');
        } else {
          grad.addColorStop(0, `rgba(232, 206, 174, ${alpha.toFixed(3)})`);
          grad.addColorStop(1, 'rgba(232, 206, 174, 0)');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(sx + drift, sy - rise, r * 1.18, r * 0.84, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function renderTerrainLayer(ctx, { camX, camY, zoom, viewW, viewH, time, factsProxy, litCampfires = null, renderMode = 'normal', stage = null, hero = null, animState = null }) {
    const isInkDomain = renderMode === 'ink_domain';
    if (inkWashSprites.evictIdle) inkWashSprites.evictIdle();
    const activeCache = isInkDomain ? domainVisualCache : visualCache;
    const chunkStats = activeCache.renderVisibleChunks(ctx, {
      camX,
      camY,
      zoom,
      viewW,
      viewH,
      velX: hero ? (hero.vx || 0) : 0,
      velY: hero ? (hero.vy || 0) : 0,
      frameBudgetMs: isInkDomain ? 2.4 : 2.8,
      maxBakesPerFrame: 4,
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
        heroZ: hero && Number.isFinite(hero.terrainZ) ? hero.terrainZ : 1.0,
      });
    }
    const halfW = (viewW * 0.5) / zoom + 200;
    const halfH = (viewH * 0.5) / zoom + 200;
    const viewRect = { x1: camX - halfW, x2: camX + halfW, y1: camY - halfH, y2: camY + halfH };
    const clearedOwnerIds = new Set();
    for (let i = 0; i < allStrongholds.length; i++) {
      const sh = allStrongholds[i];
      if (sh.cleared || (factsProxy && sh.aftermath?.clearFact && factsProxy[sh.aftermath.clearFact])) {
        clearedOwnerIds.add(sh.id);
      }
    }
    const wState = weather.getState();
    decals.render(ctx, { viewRect, factsProxy, clearedOwnerIds, renderMode });
    livingNature.drawAmbientGrassWaves(ctx, {
      hero,
      viewRect,
      time,
      windGust: stage ? (stage.windGust || 1.0) : 1.0,
      weatherState: wState,
      renderMode,
    });
    inkSanctuaries.drawGroundLayer(ctx, { viewRect, time, renderMode });
    rainforestBiome.drawGroundLayer(ctx, { viewRect, time, renderMode });
    grasslandBiome.drawGroundLayer(ctx, { viewRect, time, renderMode });
    thunderBiome.drawGroundLayer(ctx, { viewRect, time, renderMode });
    qinDemonBoss.drawGroundAttacks(ctx, { viewRect, time, renderMode });
    geologicalWonders.drawGroundLayer(ctx, { viewRect, time, renderMode });
    hazards.drawGroundHazards(ctx, { stage, viewRect, time, renderMode });
    cliffCascades.render(ctx, {
      viewRect,
      time,
      windGust: stage ? (stage.windGust || 1.0) : 1.0,
      weatherState: wState,
      renderMode,
    });
    weather.drawGroundWeatherLayer(ctx, { hero, viewRect, time, renderMode });
    drawBridges(ctx, factsProxy, viewRect, time, renderMode, animState);
    drawContinentGates(ctx, factsProxy, viewRect, renderMode, animState);
    if (!isInkDomain) {
      livingNature.drawCloudShadowsLayer(ctx, {
        camX,
        camY,
        viewW,
        viewH,
        zoom,
        time,
        timeId: stage ? stage.timeId : 'dusk',
        windGust: stage ? (stage.windGust || 1.0) : 1.0,
        weatherState: wState,
        renderMode,
      });
      drawEncounterBeacons(ctx, allBeacons, { camX, camY, viewW, viewH, zoom, time, clearedOwnerIds, sprites: inkWashSprites });
      drawCampfireSmokePlumes(ctx, { camX, camY, viewW, viewH, zoom, time, litCampfires });
    }
    return chunkStats;
  }

  let combatFocus = 0;
  let lastLightTime = 0;
  function renderPostOverlays(ctx, {
    overlookState,
    hero,
    enemies = [],
    stage = null,
    litCampfires = null,
    camX = 0,
    camY = 0,
    zoom = 1,
    viewW,
    viewH,
    time,
    timeId,
    renderMode = 'normal',
    scenicPanorama = false,
  }) {
    if (renderMode === 'ink_domain') {
      // 玄墨领域：素白宣纸极简淡墨四角收边，不叠彩光调色，凸显唯一朱红杀招！
      if (Number.isFinite(viewW) && Number.isFinite(viewH) && viewW > 4 && viewH > 4) {
        const vg = ctx.createRadialGradient(viewW * 0.5, viewH * 0.5, Math.min(viewW, viewH) * 0.34, viewW * 0.5, viewH * 0.5, Math.max(viewW, viewH) * 0.72);
        vg.addColorStop(0, 'rgba(17, 15, 13, 0)');
        vg.addColorStop(1, 'rgba(17, 15, 13, 0.22)');
        ctx.save();
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, viewW, viewH);
        ctx.restore();
      }
      return;
    }
    const wState = weather.getState();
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
        scenicPanorama,
        visibility: wState.visibility,
      });
    }
    const battle = combatInView(hero, enemies);
    const dt = clamp(time - lastLightTime, 0, .1);
    lastLightTime = time;
    combatFocus = clamp(combatFocus + dt * (battle ? 8 : -1.7), 0, 1);
    hazards.renderAtmosphereOverlay(ctx, {
      focus: combatFocus,
      hero,
      enemies,
      stage,
      litCampfires,
      camX,
      camY,
      zoom,
      viewW,
      viewH,
      time,
      renderMode,
      weatherState: wState,
    });
    drawTimeGradingOverlay(ctx, viewW, viewH, timeId, combatFocus);
    weather.drawScreenWeatherOverlay(ctx, {
      focus: combatFocus,
      enemies,
      hero,
      litCampfires,
      camX,
      camY,
      zoom,
      viewW,
      viewH,
      time,
      timeId,
      renderMode,
    });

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

  function getMemoryStats() {
    const vStats = visualCache.getMemoryStats ? visualCache.getMemoryStats() : { chunks: visualCache.size, capacity: visualCache.capacity, gpuEstMB: 0, releasedSurfaces: 0 };
    const dStats = domainVisualCache.getMemoryStats ? domainVisualCache.getMemoryStats() : { chunks: domainVisualCache.size, capacity: domainVisualCache.capacity, gpuEstMB: 0, releasedSurfaces: 0 };
    const sStats = inkWashSprites.getMemoryStats ? inkWashSprites.getMemoryStats() : { count: 0, gpuEstMB: 0, biomes: {}, lastBakeEvent: null, bakeEvents: [] };
    const terrainGpuMB = Number((vStats.gpuEstMB + dStats.gpuEstMB).toFixed(1));
    return {
      visual: vStats,
      domain: dStats,
      sprites: sStats,
      heightTiles: heightCache.size,
      heightCap: heightCache.capacity,
      heightEstMB: Number(((heightCache.size * heightCache.bytesPerTile) / (1024 * 1024)).toFixed(1)),
      totalGpuCanvasMB: terrainGpuMB,
      totalAllCanvasMB: Number((terrainGpuMB + (sStats.gpuEstMB || 0)).toFixed(1)),
    };
  }

  function disposeResources() {
    if (visualCache.dispose) visualCache.dispose();
    else visualCache.clear();
    if (domainVisualCache.dispose) domainVisualCache.dispose();
    else domainVisualCache.clear();
    if (cliffOcclusion.dispose) cliffOcclusion.dispose();
    if (hazards.dispose) hazards.dispose();
    if (inkWashSprites.dispose) inkWashSprites.dispose();
    heightCache.clear();
  }

  return {
    macroLut,
    heightCache,
    visualCache,
    domainVisualCache,
    warmUpDomainStyleAround,
    getMemoryStats,
    disposeResources,
    cliffOcclusion,
    rappelPosts,
    entityStreamer,
    campfires,
    props: allProps,
    oilTrenches: hazards.oilTrenches,
    hazards,
    citadelAllies,
    refugeeEvents,
    decals,
    scenicVistas,
    livingNature,
    weather,
    registerWeatherZone: weather.registerWeatherZone,
    setWeatherZoneActive: weather.setWeatherZoneActive,
    unregisterWeatherZone: weather.unregisterWeatherZone,
    cliffCascades,
    geologicalWonders,
    wayfinder,
    passGuidance,
    inkSanctuaries,
    qinDemonBoss,
    rainforestAtmosphere,
    rainforestBiome,
    grasslandBiome,
    thunderBiome,
    beacons: allBeacons,
    enemySpecs: allEnemySpecs,
    strongholds: allStrongholds,
    reeds: allReeds,
    storySpots: allStorySpots,
    bladeScars: allBladeScars,
    travelers: allTravelers,
    attireShrines: allAttireShrines,
    watchBeacons: allWatchBeacons,
    waterfallPassages: WATERFALL_PASSAGES,
    portals: allPortals,
    getNearestCampfire,
    getNearestPortal,
    getNearestTeaShed,
    getNearestWeaponRack,
    isPointInsideCoverObstacle,
    getNearestStorySpot,
    getNearestBladeScar,
    getNearestAttireShrine,
    getNearestWatchBeacon,
    getNearestWaterfallAction,
    getNearestTraveler,
    isActorInReedCover,
    isActorInCoverShadow,
    checkLineOfSight,
    resolvePropCollisions,
    getTerrainPhysicsAt,
    updateMist,
    updateHazards,
    updateEcology,
    syncCitadelGarrison,
    collectContinentDepthDrawables,
    drawRappelCablesAndPosts,
    renderTerrainLayer,
    renderPostOverlays,
  };
}
