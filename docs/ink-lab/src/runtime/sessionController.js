// 世界初始化、洞窟进出、存读档、键鼠/调试台绑定与空间音频同步（从 main.js 拆分）
import { clamp } from '../core/math.js';
import { CONTINUOUS_CLIFF_H, initActorHeight } from '../physics/elevation.js';
import {
  CAMPFIRE_DEFS,
  CAMPFIRE_IDS,
  clearWorldMemoryV4,
  createSaveSnapshotV4,
  DEFAULT_CAMPFIRE_ID,
  formatSaveSummaryV4,
  loadOrMigrateSaveV4,
  resolveSafeSpawnForSave,
  saveWorldMemoryV4,
} from '../core/saveMemory.js';
import { BOSS_STATES, createInitialBossStates } from '../narrative/bossStateMachine.js';
import { INDEPENDENT_EVIDENCE_SPECS, sanitizeEvidenceSources } from '../narrative/endingResolver.js';
import { CLIFF_H, resolveBasinAtPoint } from '../terrain/continentSpec.js';
import { buildFactsProxy, CONTINENT_BOUNDS } from '../world/continentWorld.js';
import {
  createArcherRig,
  createBomberRig,
  createChiweiRig,
  createGeneralRig,
  createHookmanRig,
  createMonolithRig,
  createRaiderRig,
  createShenRig,
  createShieldmanRig,
  createSpearmanRig,
  createXiewujiuRig,
  createDartStalkerRig,
  createLiuqinglanRig,
  createMireToadRig,
  createMossBruteRig,
  createVineHunterRig,
  createVineguardRig,
  createYantuoRig,
  updateGeneralRig,
} from '../combat/enemyRig.js';
import { createSwordsmanRig, updateSwordsmanRig } from '../combat/skeletonRig.js';
import {
  createHeroThrowablesState,
  createWorldStage,
  cycleTimeOfDay,
  fellTreeProp,
  getTimePreset,
  isHeroInFireHazard,
  spawnStageRelic,
  WORLD_BOUNDS,
} from '../world/worldStage.js';
import { createWorldFacts } from '../narrative/worldFacts.js';
import { createHeroBuildState, MAP_STAMP_TYPES } from '../combat/heroBuild.js';
import {
  DEFAULT_REGION_ID,
  getRegionDef,
  REGION_WARP_SPOTS,
  resolveRegionAtPoint,
  SEAMLESS_OUTER_ENEMIES,
} from '../world/worldRegions.js';
import { screenPointToWorldOnMap } from '../render/worldMapOverlay.js';
import { sanitizeDiscoveredCompendium } from '../core/compendiumCatalog.js';
import { handleCompendiumClick, handleCompendiumKeydown } from '../render/compendiumOverlay.js';
import { createActiveCaveRuntime, getCavePortal } from '../world/worldCaves.js';
import {
  clearWorldMemory,
  createWorldMemorySnapshot,
  formatMemorySummary,
  loadWorldMemory,
  REST_POINTS,
  saveWorldMemory,
} from '../core/worldMemory.js';

export function installSessionController(app) {
  function performEnterCave(caveId, portalId) {
    const caveRt = createActiveCaveRuntime(caveId, app.worldFacts);
    if (!caveRt) return;
    // 生成洞窟/试炼殿内的守护敌兵（如破山古庙踏影试炼守殿刀客、枯河暗渠赤苇娘子）
    caveRt.enemies = [];
    for (const gSpec of caveRt.def.guardians || []) {
      if (gSpec.factKey && app.worldFacts.has(gSpec.factKey)) continue;
      let gRig;
      if (gSpec.archetype === 'chiwei') {
        gRig = createChiweiRig(gSpec.x, gSpec.y, { aggroX: gSpec.x - 160, name: gSpec.name });
      } else if (gSpec.archetype === 'shieldman') {
        gRig = createShieldmanRig(gSpec.x, gSpec.y, { name: gSpec.name });
      } else if (gSpec.archetype === 'spearman') {
        gRig = createSpearmanRig(gSpec.x, gSpec.y, { name: gSpec.name });
      } else if (gSpec.archetype === 'hookman') {
        gRig = createHookmanRig(gSpec.x, gSpec.y, { name: gSpec.name });
      } else if (gSpec.archetype === 'monolith') {
        gRig = createMonolithRig(gSpec.x, gSpec.y, { name: gSpec.name });
      } else {
        gRig = createRaiderRig(gSpec.x, gSpec.y, { name: gSpec.name });
      }
      if (gSpec.hp) { gRig.hp = gSpec.hp; gRig.maxHp = gSpec.hp; }
      if (gSpec.maxPosture) gRig.maxPosture = gSpec.maxPosture;
      gRig.isBoss = Boolean(gSpec.isBoss);
      gRig.caveGuardianFactKey = gSpec.factKey || null;
      gRig.ai.mode = app.ui.aiMode;
      initActorHeight(gRig, 0, 0, CONTINUOUS_CLIFF_H);
      caveRt.enemies.push(gRig);
    }
    // 若已击败/折服赤苇但尚未拾取「无灯竹哨」，进渠时直接将实体竹哨静置于湿石地面等待拾取
    if (caveId === 'cave_canal_crypt' && app.worldFacts.has('boss_chiwei_defeated') && !app.worldFacts.has('skill_shadow_sense')) {
      caveRt.whistleRelic = {
        fromX: 540, fromY: 280, toX: 540, toY: 280,
        x: 540, y: 280, z: 0, rot: -0.32,
        elapsed: 1, flightDur: 0.72, landed: true, bouncePlayed: true, collected: false,
      };
    }
    const portal = getCavePortal(caveId, portalId);
    app.worldState.activeCave = caveRt;
    app.hero.x = portal ? portal.spawnX : (caveRt.bounds.x1 + caveRt.bounds.x2) * 0.5;
    app.hero.y = portal ? portal.spawnY : (caveRt.bounds.y1 + caveRt.bounds.y2) * 0.5;
    app.hero.facing = portal && typeof portal.spawnFacing === 'number' ? portal.spawnFacing : 0;
    app.hero.depthFacing = Math.sin(app.hero.facing);
    if (Math.abs(Math.cos(app.hero.facing)) > 0.14) app.hero.faceSign = Math.cos(app.hero.facing) >= 0 ? 1 : -1;
    app.hero.vx = 0; app.hero.vy = 0; app.hero.dashTimer = 0;
    app.hero.crouching = false; app.hero.isStealthSlide = false; app.gpCrouchToggled = false;
    app.hero.plungeLeap = null;
    app.lockedTarget = null;
    initActorHeight(app.hero, 0, 0, CONTINUOUS_CLIFF_H);
    app.hero.combat.activeMove = null; app.hero.activeArc = null; app.hero.animState = 'idle';
    app.hideLore();
    clearTransientVfx();
    app.audio.setSpace(caveRt.def.space || 'cave');
    snapCameraToHero();
    app.showAreaTitle(caveRt.def.name.split('').join(' '), caveRt.def.subTitle || '隐窟', 2.4);
  }

  function performExitCave(portal) {
    app.worldState.activeCave = null;
    if (portal) {
      enterRegion(portal.surfaceRegion || DEFAULT_REGION_ID, {
        arriveX: portal.surfaceX,
        arriveY: portal.surfaceY,
        arriveFacing: portal.surfaceFacing,
        silentTitle: false,
      });
    }
  }

  function requestEnterCave(caveId, portalId) {
    if (app.worldState.transition) return;
    clearAllHeld();
    app.hideLore();
    app.audio.play('dash');
    app.worldState.transition = {
      kind: 'enter_cave',
      caveId,
      portalId,
      timer: 0,
      duration: 0.36,
      swapped: false,
    };
  }

  function requestExitCave(portal) {
    if (app.worldState.transition) return;
    clearAllHeld();
    app.hideLore();
    app.audio.play('dash');
    app.worldState.transition = {
      kind: 'exit_cave',
      portal,
      timer: 0,
      duration: 0.36,
      swapped: false,
    };
  }

  function warmUpRigPoses() {
    const b = app.curBounds();
    updateSwordsmanRig(app.hero, 0.001, {
      moveX: 0, moveY: 0, wantRun: false, windStrength: app.stage.windGust, bounds: b, onEffect: null,
    });
    for (const en of app.enemies) {
      updateGeneralRig(en, app.hero, 0.001, {
        windStrength: app.stage.windGust, bounds: b, allowAttack: false, sightBlocked: true, onEffect: null,
      });
    }
  }

  function clearTransientVfx() {
    app.fx.cracks.length = 0; app.fx.plumes.length = 0; app.fx.clashes.length = 0;
    app.fx.cutFlashes.length = 0; app.fx.shockwaves.length = 0; app.fx.healWisps.length = 0;
    app.fx.inkFlicks.length = 0; app.fx.shards.length = 0; app.fx.dustPuffs.length = 0;
  }

  function snapCameraToHero() {
    if (app.worldState.activeCave) {
      const b = app.curBounds();
      app.camX = clamp(app.hero.x, b.x1 + 120, b.x2 - 120);
      app.camY = clamp(app.hero.y - 16, b.y1 + 80, b.y2 - 80);
      return;
    }
    app.camX = app.hero.x;
    app.camY = app.hero.y - (app.hero.terrainZ || 0) * CLIFF_H;
    if (app.continent && app.continent.visualCache) {
      if (typeof app.continent.visualCache.warmUpViewport === 'function') {
        app.continent.visualCache.warmUpViewport(app.camX, app.camY, app.viewW || 1920, app.viewH || 1080, app.ui?.zoom || 0.95, 0);
      } else {
        app.continent.visualCache.warmUpAround(app.camX, app.camY, 2);
      }
    }
  }

  function markEnemyAlreadyDeadOnStage(targetStage, en) {
    en.hp = 0;
    en.animState = 'dead';
    en.deathT = 1;
    en.posture = en.maxPosture;
    en.alertState = 'routine';
    en.awake = false;
    en.suspicion = 0;
    en.burnTimer = 0;
    en.burnTick = 0;
    en.oiledTimer = 0;
    en.murmur = null;
    en.holdingFlask = false;
    en.combat.activeMove = null;
    en.activeArc = null;
    if (en.story && en.story.relicTitle) {
      spawnStageRelic(targetStage, en.x, en.y, {
        id: `relic_${en.regionKey || en.archetype}`,
        title: en.story.relicTitle,
        lines: en.story.relicLines,
      });
    }
  }


  function buildSeamlessWorld(timeId) {
    const st = createWorldStage(timeId, DEFAULT_REGION_ID);
    if (app.globalStoryFlags) st.storyFlags = app.globalStoryFlags;
    else app.globalStoryFlags = st.storyFlags;
    // 将 32,000 × 19,000 连续大陆边界、物件与芦苇挂入舞台，供箭矢/投掷/破坏/油坛引爆复用
    if (app.continent) {
      st.continentMode = true;
      st.bounds = CONTINENT_BOUNDS;
      st.props = app.continent.props;
      st.reeds = app.continent.reeds;
      st.oilTrenches = app.continent.oilTrenches || [];
      st.relics = [];
    }

    const list = [];
    app.enemiesById.clear();
    let rSold = null;
    let sSold = null;
    let aSold = null;
    let bSold = null;

    const specs = app.continent ? app.continent.enemySpecs : [];
    for (const spec of specs) {
      const customStory = {
        ...(spec.story || {}),
        ...(spec.shortName ? { shortName: spec.shortName } : {}),
        ...(!spec.isBoss && !['raider', 'spearman', 'archer'].includes(spec.id) ? { relicTitle: null, relicLines: null } : {}),
      };
      let en;
      if (spec.archetype === 'spearman') en = createSpearmanRig(spec.x, spec.y, { aggroX: spec.aggroX, name: spec.name, story: customStory });
      else if (spec.archetype === 'archer') en = createArcherRig(spec.x, spec.y, { aggroX: spec.aggroX, name: spec.name, story: customStory });
      else if (spec.archetype === 'hookman') en = createHookmanRig(spec.x, spec.y, { name: spec.name, story: customStory });
      else if (spec.archetype === 'monolith') en = createMonolithRig(spec.x, spec.y, { name: spec.name, story: customStory });
      else if (spec.archetype === 'shieldman') en = createShieldmanRig(spec.x, spec.y, { name: spec.name, story: customStory });
      else if (spec.archetype === 'bomber') en = createBomberRig(spec.x, spec.y, { name: spec.name, story: customStory });
      else if (spec.archetype === 'chiwei') en = createChiweiRig(spec.x, spec.y, { aggroX: spec.aggroX, name: spec.name, story: customStory });
      else if (spec.archetype === 'shen') en = createShenRig(spec.x, spec.y, { aggroX: spec.aggroX, name: spec.name, story: customStory });
      else if (spec.archetype === 'yantuo') en = createYantuoRig(spec.x, spec.y, { aggroX: spec.aggroX, name: spec.name, story: customStory });
      else if (spec.archetype === 'dart_stalker') en = createDartStalkerRig(spec.x, spec.y, { aggroX: spec.aggroX, name: spec.name, story: customStory });
      else if (spec.archetype === 'vine_hunter') en = createVineHunterRig(spec.x, spec.y, { aggroX: spec.aggroX, name: spec.name, story: customStory });
      else if (spec.archetype === 'moss_brute') en = createMossBruteRig(spec.x, spec.y, { aggroX: spec.aggroX, name: spec.name, story: customStory });
      else if (spec.archetype === 'mire_toad') en = createMireToadRig(spec.x, spec.y, { aggroX: spec.aggroX, name: spec.name, story: customStory });
      else if (spec.archetype === 'vineguard') en = createVineguardRig(spec.x, spec.y, { aggroX: spec.aggroX, name: spec.name, story: customStory });
      else if (spec.archetype === 'liuqinglan') en = createLiuqinglanRig(spec.x, spec.y, { aggroX: spec.aggroX, name: spec.name, story: customStory });
      else if (spec.archetype === 'xiewujiu') en = createXiewujiuRig(spec.x, spec.y, { aggroX: spec.aggroX, name: spec.name, story: customStory });
      else if (spec.archetype === 'general') en = createGeneralRig(spec.x, spec.y, { aggroX: spec.aggroX || (spec.x - 450), name: spec.name, story: customStory });
      else en = createRaiderRig(spec.x, spec.y, { aggroX: spec.aggroX, name: spec.name, story: customStory });

      en.id = spec.id;
      en.regionKey = spec.key || spec.id;
      en.regionId = spec.regionId || 'plateau';
      en.isBoss = Boolean(spec.isBoss || en.isBoss);
      en.faction = spec.faction || null;
      en.patrolPts = spec.patrolPts || [];
      initActorHeight(en, spec.terrainZ || 0, 0, CONTINUOUS_CLIFF_H);
      en.ai.mode = app.ui.aiMode;
      list.push(en);
      app.enemiesById.set(en.id, en);

      if (en.id === 'raider') rSold = en;
      else if (en.id === 'spearman') sSold = en;
      else if (en.id === 'archer') aSold = en;
      else if (en.id === 'boss') bSold = en;
    }

    // 注册至 1024×1024 实体流式器（实现 1950/2550 px 迟滞休眠唤醒 + <= 8 参战锁）
    if (app.continent && app.continent.entityStreamer) {
      app.continent.entityStreamer.resetAll();
      app.continent.entityStreamer.registerMany(
        list.map((en) => ({
          id: en.id,
          kind: 'enemy',
          x: en.x,
          y: en.y,
          rig: en,
        })),
      );
    }

    return { stage: st, enemies: list, raiderSoldier: rSold, spearSoldier: sSold, archerSoldier: aSold, boss: bSold };
  }

  /** 动态查找当前正与主角交战或身处身旁区域的活跃 Boss（无缝支持裴骁 / 赤苇 / 沈孤鸿 / 严拓） */
  function getActiveNearbyBoss() {
    const qBoss = app.continent && app.continent.qinDemonBoss ? app.continent.qinDemonBoss.boss : null;
    if (qBoss && qBoss.awake && qBoss.animState !== 'defeated' && Math.hypot(qBoss.x - app.hero.x, qBoss.y - app.hero.y) < 980) {
      return qBoss;
    }
    let best = null;
    let bestD = 980;
    for (const en of app.enemies) {
      if (!en.isBoss || en.animState === 'dead' || en.yielded || en.standDown) continue;
      const d = Math.hypot(en.x - app.hero.x, en.y - app.hero.y);
      if (en.awake && d < bestD) { bestD = d; best = en; }
    }
    if (best) return best;
    return app.hubBossRef;
  }

  function enterRegion(regionId, { arriveX = null, arriveY = null, arriveFacing = null, silentTitle = false } = {}) {
    // 32,000 × 19,000 连续大陆精准落脚（读档、离窟、营火传送）
    app.worldState.activeCave = null;
    const defCamp = CAMPFIRE_DEFS[regionId] || CAMPFIRE_DEFS[DEFAULT_CAMPFIRE_ID];
    const tx = arriveX != null ? arriveX : defCamp.spawnX;
    const ty = arriveY != null ? arriveY : defCamp.spawnY;
    const factsProxy = buildFactsProxy(app.worldFacts);
    const tz = app.continent ? app.continent.heightCache.sampleWalkableZ(tx, ty, factsProxy) : 2.0;
    app.hero.x = tx;
    app.hero.y = ty;
    initActorHeight(app.hero, tz, 0, CONTINUOUS_CLIFF_H);
    app.hero.lastSafeX = tx;
    app.hero.lastSafeY = ty;
    app.hero.lastSafeElev = tz;
    if (arriveFacing != null) {
      app.hero.facing = arriveFacing;
      app.hero.depthFacing = Math.sin(arriveFacing);
      if (Math.abs(Math.cos(arriveFacing)) > 0.14) app.hero.faceSign = Math.cos(arriveFacing) >= 0 ? 1 : -1;
    }
    app.hero.vx = 0; app.hero.vy = 0; app.hero.dashTimer = 0;
    app.hero.crouching = false; app.hero.isStealthSlide = false; app.gpCrouchToggled = false;
    app.hero.ziplineRide = null; app.hero.rappelRide = null; app.hero.plungeLeap = null;
    app.lockedTarget = null;
    if (app.scenicRest) { app.scenicRest.active = false; app.scenicRest.vista = null; app.scenicRest.blend = 0; }
    if (app.hero) app.hero.scenicResting = false;
    if (app.continent && app.continent.citadelAllies) app.continent.citadelAllies.reset();
    if (app.continent && app.continent.qinDemonBoss) {
      app.continent.qinDemonBoss.reset({ defeated: Boolean(app.worldFacts && app.worldFacts.has('boss_qinmo_defeated')) });
    }
    if (app.continent && app.continent.weather) { app.continent.weather.unregisterWeatherZone?.('boss_peixiao_sandstorm'); app.continent.weather.unregisterWeatherZone?.('boss_shen_blizzard'); app.continent.weather.reset(); syncWeatherChips(); }
    app.hero.combat.activeMove = null; app.hero.activeArc = null; app.hero.animState = 'idle';
    const basin = resolveBasinAtPoint(tx, ty);
    app.worldState.currentRegion = basin.id;
    app.worldState.visitedRegions.add(basin.id);
    app.hideLore();
    clearTransientVfx();
    app.resetInheritanceVisuals?.();
    app.audio.setSpace(basin.id === 'north_snow' ? 'frost_cliff' : basin.id === 'south_river' ? 'south_riverbed' : 'post_main');
    syncCitadelGarrison();
    snapCameraToHero();
    warmUpRigPoses();
    if (!silentTitle) app.showAreaTitle(basin.name.split('').join(' '), basin.subTitle, 2.3);
  }

  function collectAllRegionStates() {
    const out = {};
    if (!app.stage) return out;
    // 在无缝世界中统一按 '0,2' / 各外延键收集已击倒敌兵、碎坛、塌柱与碎路障，兼容既有存档校验结构
    const byRegion = {};
    for (const en of app.enemies) {
      if (en.animState !== 'dead' || !en.regionKey || ['raider', 'spearman', 'archer', 'boss'].includes(en.regionKey)) continue;
      const rid = resolveRegionAtPoint(en.homeX, en.homeY).id;
      if (rid === DEFAULT_REGION_ID) continue;
      if (!byRegion[rid]) byRegion[rid] = { deadEnemies: [], brokenJars: [], collapsedPillars: [], readRelics: [] };
      byRegion[rid].deadEnemies.push(en.regionKey);
    }
    for (const pr of app.stage.props) {
      const px = pr.x != null ? pr.x : ((pr.x1 + pr.x2) * 0.5);
      const rid = resolveRegionAtPoint(px, pr.y).id;
      if (rid === DEFAULT_REGION_ID && pr.type !== 'wood_barricade' && pr.type !== 'cracked_rock' && pr.type !== 'dead_tree') continue;
      const storeRid = rid === DEFAULT_REGION_ID ? '-1,0' : rid;
      if ((pr.type === 'wine_jar' || pr.type === 'oil_jar') && !pr.intact) {
        if (!byRegion[storeRid]) byRegion[storeRid] = { deadEnemies: [], brokenJars: [], collapsedPillars: [], readRelics: [] };
        byRegion[storeRid].brokenJars.push(pr.id);
      }
      if ((pr.type === 'pillar' || pr.type === 'wood_barricade' || pr.type === 'cracked_rock' || pr.type === 'dead_tree') && pr.hp <= 0) {
        if (!byRegion[storeRid]) byRegion[storeRid] = { deadEnemies: [], brokenJars: [], collapsedPillars: [], readRelics: [] };
        byRegion[storeRid].collapsedPillars.push(pr.id);
      }
    }
    return byRegion;
  }

  function resetSlice(keepTime = false, { silentTitle = false, timeIdOverride = null } = {}) {
    const prevTime = app.stage ? app.stage.timeId : 'dusk';
    const nextTime = timeIdOverride || (keepTime ? prevTime : 'dusk');
    app.globalStoryFlags = {
      talkedTeaNpc: false,
      teaGifted: false,
      readBounty: false,
      usedSidePath: false,
      reachedMainNode: false,
      bossDefeated: false,
      afterlightLit: false,
    };
    app.worldFacts = createWorldFacts();
    app.heroBuild = createHeroBuildState();
    app.worldState.currentRegion = 'plateau';
    app.worldState.visitedRegions = new Set(['plateau']);
    app.worldState.litCampfires = new Set([DEFAULT_CAMPFIRE_ID]);
    app.worldState.bossStates = createInitialBossStates();
    app.worldState.overlookState = null;
    app.worldState.regionCache = {};
    app.worldState.savedRegionStates = {};
    app.worldState.mapOpen = false;
    app.worldState.mapPage = 'map';
    app.worldState.transition = null;
    app.worldState.exitCooldown = 0;
    app.worldState.lastRestPointId = DEFAULT_CAMPFIRE_ID;
    app.worldState.deathModalTimer = 0;
    app.worldState.endingModalTimer = 0;
    app.worldState.pendingEnding = null;
    app.storyDir.lastBossSpokenRef = null;

    const worldInst = buildSeamlessWorld(nextTime);
    app.worldState.regionCache[DEFAULT_REGION_ID] = worldInst;
    app.stage = worldInst.stage;
    app.enemies = worldInst.enemies;
    app.raiderSoldier = worldInst.raiderSoldier;
    app.spearSoldier = worldInst.spearSoldier;
    app.archerSoldier = worldInst.archerSoldier;
    app.hubBossRef = worldInst.boss;
    app.boss = app.hubBossRef;

    const startCamp = CAMPFIRE_DEFS[DEFAULT_CAMPFIRE_ID];
    const startZ = app.continent ? app.continent.heightCache.sampleZ(startCamp.spawnX, startCamp.spawnY) : 2.0;
    app.hero = createSwordsmanRig(startCamp.spawnX, startCamp.spawnY);
    initActorHeight(app.hero, startZ, 0, CONTINUOUS_CLIFF_H);
    app.hero.rappelRide = null;
    app.hero.gourds = 2;
    app.hero.throwables = createHeroThrowablesState();
    app.hero.stamina = app.hero.maxStamina || 100;

    app.storyDir.banterCd = 1.6;
    app.storyDir.pendingReply = null;
    app.storyDir.archerSoloCd = 5.0;
    app.storyDir.bossSoloCd = 3.2;
    app.storyDir.bossLineIdx = 0;
    app.hideLore();

    app.heroHpLag = app.hero.maxHp;
    app.bossHpLag = app.boss ? app.boss.maxHp : 0;
    app.camX = app.hero.x;
    app.camY = app.hero.y - startZ * CLIFF_H;
    if (app.continent && app.continent.visualCache) {
      if (typeof app.continent.visualCache.warmUpViewport === 'function') {
        app.continent.visualCache.warmUpViewport(app.camX, app.camY, app.viewW || 1920, app.viewH || 1080, app.ui?.zoom || 0.95, 0);
      } else {
        app.continent.visualCache.warmUpAround(app.camX, app.camY, 2);
      }
    }
    app.worldState.activeCave = null;
    app.cutsceneDir.active = false;
    app.cutsceneDir.onDone = null;
    app.ui.duelResult = null;
    app.fx.hitstop = 0; app.fx.shadowSlow = 0; app.fx.shake = 0; app.fx.impactFrame = 0;
    app.fx.hurtVignette = 0; app.fx.healVignette = 0; app.fx.titleTimer = 0;
    clearTransientVfx();
    app.resetInheritanceVisuals?.();
    app.hero.gourds = 1;
    app.mapFog?.reset({ startX: app.hero.x, startY: app.hero.y });
    app.syncHeroSkillsFromFacts();
    syncCitadelGarrison();
    app.audio.setSpace('post_main');
    app.syncBanner('');
    syncTimeChips();
    warmUpRigPoses();
    if (!silentTitle) {
      app.showAreaTitle('丹 霞 孤 台', '云崖断驿 · 初始高台', 3.0);
      app.showLore({
        kind: 'opening',
        ref: null,
        x: app.hero.x,
        y: app.hero.y,
        freeWalk: true,
        duration: 12.5,
        title: '序 · 丹霞孤台苏醒',
        lines: [
          '你在丹霞孤台西口篝火旁醒来，脚下是百丈绝壁，怀中只剩一纸三百两悬赏与一柄生锈横刀。',
          '孤台四面皆临断崖，唯有东崖铁索吊桥与三面降索受控于裴百户铁令——不妨先东访废茶棚老马、南探破山古庙试锋殿，再破东崖裴骁，四方江湖自此敞开。',
        ],
      });
    }
  }

  function collectEntityDiffs() {
    const diffs = {};
    for (const en of app.enemies) {
      if (en.animState === 'dead') {
        diffs[en.id || en.regionKey] = { dead: true };
      } else if (en.standDown || en.yielded) {
        diffs[en.id || en.regionKey] = { standDown: true };
      }
    }
    for (const pr of (app.stage && app.stage.props) || []) {
      if ((pr.type === 'wine_jar' || pr.type === 'oil_jar') && !pr.intact) {
        diffs[pr.id] = { broken: true };
      } else if ((pr.type === 'pillar' || pr.type === 'wood_barricade') && pr.hp <= 0) {
        diffs[pr.id] = { collapsed: true };
      }
    }
    return diffs;
  }

  function applyWorldMemoryToSession(saved) {
    const spawn = resolveSafeSpawnForSave(saved);
    const campDef = CAMPFIRE_DEFS[spawn.campfireId] || CAMPFIRE_DEFS[DEFAULT_CAMPFIRE_ID];
    resetSlice(false, { silentTitle: true, timeIdOverride: saved.timeId || 'dusk' });
    app.worldState.lastRestPointId = campDef.id;
    app.worldState.litCampfires = new Set(Array.isArray(saved.litCampfires) && saved.litCampfires.length ? saved.litCampfires : [DEFAULT_CAMPFIRE_ID]);
    app.worldState.litCampfires.add(campDef.id);
    if (saved.bossStates) app.worldState.bossStates = { ...saved.bossStates };
    app.worldState.discoveredCompendium = new Set(sanitizeDiscoveredCompendium(saved.discoveredCompendium));

    // 永远回到已验证的安全营火坐标（贴合连续高度场），绝不恢复到战斗或悬崖中
    const zSpawn = app.continent ? app.continent.heightCache.sampleZ(campDef.spawnX, campDef.spawnY) : 2.0;
    app.hero.x = campDef.spawnX;
    app.hero.y = campDef.spawnY;
    app.hero.vx = 0;
    app.hero.vy = 0;
    app.hero.faceSign = campDef.faceSign || 1;
    initActorHeight(app.hero, zSpawn, 0, CONTINUOUS_CLIFF_H);

    // 恢复世界事实、独立官案铁证与三才刀装构建（兼容旧档补齐 east_iron_gate_open）
    app.worldFacts.hydrate(saved.worldFacts || {});
    const restoredProofs = sanitizeEvidenceSources(saved.evidenceSources || [], app.worldFacts);
    for (const pid of restoredProofs) {
      const pSpec = INDEPENDENT_EVIDENCE_SPECS[pid];
      if (pSpec && pSpec.factKey) app.worldFacts.set(pSpec.factKey, true);
    }
    if (
      app.worldFacts.has('boss_yantuo_defeated')
      || (app.worldState.bossStates && app.worldState.bossStates.yantuo !== BOSS_STATES.UNDEFEATED)
    ) {
      app.worldFacts.set('east_iron_gate_open', true);
    }
    app.heroBuild.hydrate(saved.heroBuild || null);
    app.mapFog?.hydrate(saved.mapFog || null, {
      fallbackX: app.hero.x,
      fallbackY: app.hero.y,
      litCampfires: app.worldState.litCampfires,
      campfireDefs: CAMPFIRE_DEFS,
    });
    if (app.mapFog) {
      for (const bid of app.mapFog.getLitBeaconIds()) {
        app.worldFacts.set(`watch_${bid}_lit`, true);
      }
    }
    app.heroBuild.applyStatsToHero(app.hero);

    app.hero.hp = clamp(saved.hero?.hp ?? app.hero.maxHp, 1, app.hero.maxHp);
    app.hero.gourds = clamp(saved.hero?.gourds ?? 1, 0, 4);
    app.hero.posture = 0;
    app.heroHpLag = app.hero.hp;

    const sf = app.stage.storyFlags;
    sf.talkedTeaNpc = app.worldFacts.has('talked_tea_npc');
    sf.teaGifted = app.worldFacts.has('tea_gifted');
    sf.readBounty = app.worldFacts.has('read_bounty');
    sf.bossDefeated = app.worldFacts.has('boss_defeated') || app.worldFacts.has('boss_spared') || app.worldFacts.has('has_iron_decree');
    sf.afterlightLit = app.worldFacts.has('afterlight_lit');
    if (sf.bossDefeated) {
      app.ui.duelResult = 'win';
      app.stage.bossTriggered = true;
    }

    // 按稀疏 entityDiffs 恢复所有已击杀敌兵、已投诚守军与碎坛/塌柱
    const diffs = saved.entityDiffs || {};
    for (const en of app.enemies) {
      const d = diffs[en.id] || diffs[en.regionKey];
      if (d && d.dead) {
        markEnemyAlreadyDeadOnStage(app.stage, en);
      } else if (d && d.standDown) {
        en.standDown = true;
        en.yielded = Boolean(en.isBoss);
        en.weaponGrounded = true;
        en.awake = false;
        en.alertState = 'routine';
        if (en.isBoss) en.animState = 'stalk';
      }
    }
    if (app.boss) {
      if (app.worldFacts.has('boss_spared')) {
        app.boss.hp = 1;
        app.boss.animState = 'stalk';
        app.boss.standDown = true;
        app.boss.yielded = true;
        app.boss.weaponGrounded = true;
        app.boss.awake = false;
        app.boss.alertState = 'routine';
        app.bossHpLag = 0;
      } else if (sf.bossDefeated) {
        markEnemyAlreadyDeadOnStage(app.stage, app.boss);
        app.bossHpLag = 0;
      }
    }
    for (const pr of (app.stage && app.stage.props) || []) {
      const d = diffs[pr.id];
      if (!d) continue;
      if ((pr.type === 'wine_jar' || pr.type === 'oil_jar') && d.broken) pr.intact = false;
      if ((pr.type === 'pillar' || pr.type === 'wood_barricade') && d.collapsed) pr.hp = 0;
    }

    app.syncHeroSkillsFromFacts();
    syncCitadelGarrison();
    app.sessionDetachedFromSave = false;
    app.hero.lastSafeX = app.hero.x;
    app.hero.lastSafeY = app.hero.y;
    app.worldState.currentRegion = resolveBasinAtPoint(app.hero.x, app.hero.y).id;
    app.worldState.visitedRegions.add(app.worldState.currentRegion);
    snapCameraToHero();
    warmUpRigPoses();
    app.showSaveToast(`已续江湖：${campDef.label}`, 2.6);
  }

  function commitSaveSnapshot(snapshot, restPointId) {
    const res = saveWorldMemoryV4(snapshot);
    const camp = CAMPFIRE_DEFS[restPointId] || CAMPFIRE_DEFS[DEFAULT_CAMPFIRE_ID];
    if (res.ok) {
      app.sessionDetachedFromSave = false;
      app.showSaveToast(`已在「${camp.label}」落笔存记`, 2.6);
    } else {
      app.showSaveToast('浏览器未开放本地存记，本局照常游玩', 3.0);
    }
  }

  function requestSaveAtRestPoint(restPointId) {
    const campId = CAMPFIRE_DEFS[restPointId] ? restPointId : app.worldState.lastRestPointId || DEFAULT_CAMPFIRE_ID;
    app.worldState.lastRestPointId = campId;
    app.worldState.litCampfires.add(campId);
    const inCombatNow = app.enemies.some((e) => e.animState !== 'dead' && e.alertState === 'combat');
    if (inCombatNow || app.hero.hp <= 0 || app.ui.duelResult === 'lose') {
      app.showSaveToast('战事或险情未歇，暂未存记', 2.2);
      return;
    }
    app.syncFactsFromWorld();
    const evidenceSources = sanitizeEvidenceSources([], app.worldFacts);
    const snapshot = createSaveSnapshotV4({
      lastCampfireId: campId,
      litCampfires: Array.from(app.worldState.litCampfires),
      bossStates: app.worldState.bossStates,
      evidenceSources,
      worldFacts: app.worldFacts.serialize(),
      entityDiffs: collectEntityDiffs(),
      hero: { hp: app.hero.hp, maxHp: app.hero.maxHp, gourds: app.hero.gourds || 0 },
      heroBuild: app.heroBuild ? app.heroBuild.serialize() : null,
      discoveredCompendium: app.worldState.discoveredCompendium ? Array.from(app.worldState.discoveredCompendium) : ['foe_hero'],
      mapFog: app.mapFog ? app.mapFog.serialize() : null,
      timeId: app.stage ? app.stage.timeId : 'dusk',
    });
    commitSaveSnapshot(snapshot, campId);
  }

  function retryCurrentRun() {
    if (app.modalState) app.closeMemoryModal();
    clearAllHeld();
    const existing = loadOrMigrateSaveV4();
    resetSlice(true);
    if (existing.status === 'ok' && existing.data) {
      app.sessionDetachedFromSave = true;
      app.showSaveToast('已重试本局（已有存记未改动）', 2.6);
    } else {
      app.sessionDetachedFromSave = false;
    }
  }

  // 键鼠输入（带失焦/切屏/输入法自动清键，彻底杜绝卡键自动奔跑！）

  function clearAllHeld() {
    app.held.up = false; app.held.down = false; app.held.left = false; app.held.right = false;
    app.held.shift = false; app.held.crouch = false; app.held.draw = false; app.held.attack = false; app.held.guard = false;
    app.gpCrouchToggled = false;
  }

  window.addEventListener('blur', clearAllHeld);
  window.addEventListener('pointercancel', clearAllHeld);
  window.addEventListener('compositionstart', clearAllHeld);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearAllHeld();
  });

  // 下蹲潜行已改绑至 Z 键一键切换，彻底规避 Windows 浏览器 Ctrl+W 误关标签页冲突
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.altKey) {
      clearAllHeld();
      return;
    }
    if (e.ctrlKey) {
      return;
    }
    app.audio.unlock();
    if (e.code === 'F9') {
      e.preventDefault();
      if (!e.repeat && panelEl) {
        panelEl.classList.toggle('debug-visible');
        if (panelEl.classList.contains('debug-visible')) {
          panelEl.classList.remove('collapsed');
          if (toggleBtn) toggleBtn.textContent = '收起';
        }
      }
      return;
    }
    if (app.cutsceneDir.active) {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape' || e.code === 'KeyE') {
        e.preventDefault();
        if (!e.repeat) app.skipInkCutscene();
      }
      return;
    }
    if (app.modalState) {
      const n = app.modalState.options.length;
      const curOpt = app.modalState.options[app.modalState.selectedIdx];
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        if (!e.repeat && n > 0) {
          app.modalState.selectedIdx = (app.modalState.selectedIdx - 1 + n) % n;
          app.renderMemoryModal();
        }
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        if (!e.repeat && n > 0) {
          app.modalState.selectedIdx = (app.modalState.selectedIdx + 1) % n;
          app.renderMemoryModal();
        }
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        if (!e.repeat) {
          if (curOpt && typeof curOpt.onAdjust === 'function') curOpt.onAdjust(-1);
          else if (n > 0) {
            app.modalState.selectedIdx = (app.modalState.selectedIdx - 1 + n) % n;
            app.renderMemoryModal();
          }
        }
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        if (!e.repeat) {
          if (curOpt && typeof curOpt.onAdjust === 'function') curOpt.onAdjust(1);
          else if (n > 0) {
            app.modalState.selectedIdx = (app.modalState.selectedIdx + 1) % n;
            app.renderMemoryModal();
          }
        }
      } else if (e.code === 'Enter' || e.code === 'KeyE' || e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat && curOpt) curOpt.action();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        if (!e.repeat && app.modalState.onCancel) app.modalState.onCancel();
      }
      return;
    }
    if (app.ui.onTitleScreen && app.titleState.visible) {
      const n = app.titleState.options.length;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        if (!e.repeat && n > 0) {
          app.titleState.selectedIdx = (app.titleState.selectedIdx - 1 + n) % n;
          app.renderTitleScreen();
        }
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        if (!e.repeat && n > 0) {
          app.titleState.selectedIdx = (app.titleState.selectedIdx + 1) % n;
          app.renderTitleScreen();
        }
      } else if (e.code === 'Enter' || e.code === 'KeyE' || e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat && app.titleState.options[app.titleState.selectedIdx]) {
          app.titleState.options[app.titleState.selectedIdx].action();
        }
      }
      return;
    }
    if (app.compendium && app.compendium.open) {
      handleCompendiumKeydown(e, app.compendium, { audio: app.audio });
      return;
    }
    if (e.code === 'KeyB' && !e.repeat && !app.worldState.transition) {
      e.preventDefault();
      app.worldState.mapOpen = false;
      if (app.compendium) {
        app.compendium.open = true;
        clearAllHeld();
        app.audio.play('relic_read');
      }
      return;
    }
    if (e.code === 'Tab') {
      e.preventDefault();
      if (!e.repeat && !app.worldState.transition) {
        if (app.compendium) app.compendium.open = false;
        app.worldState.mapOpen = !app.worldState.mapOpen;
        if (app.worldState.mapOpen) clearAllHeld();
      }
      return;
    }
    if (app.worldState.mapOpen) {
      if (e.code === 'Escape' || e.code === 'KeyE') {
        e.preventDefault();
        if (!e.repeat) app.worldState.mapOpen = false;
      } else if (e.code === 'KeyQ' && !e.repeat) {
        e.preventDefault();
        app.worldState.mapPage = app.worldState.mapPage === 'map' ? 'rumors' : 'map';
        app.audio.play('relic_read');
      } else if (['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code) && !e.repeat) {
        e.preventDefault();
        const idx = Number(e.code.slice(-1)) - 1;
        if (MAP_STAMP_TYPES[idx]) {
          app.worldState.activeStampType = MAP_STAMP_TYPES[idx].id;
          app.audio.play('stamp_mark');
        }
      }
      return;
    }
    if (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      e.preventDefault();
    }
    if (e.code === 'Escape') {
      e.preventDefault();
      if (!e.repeat) {
        if (app.activeLore) app.hideLore();
        else if (!app.worldState.transition) app.openPauseMenu();
      }
      return;
    }
    if (e.code === 'KeyW' || e.code === 'ArrowUp') app.held.up = true;
    if (e.code === 'KeyS' || e.code === 'ArrowDown') app.held.down = true;
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') app.held.left = true;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') app.held.right = true;
    if (e.code === 'KeyZ' && !e.repeat) {
      app.held.crouch = !app.held.crouch;
    }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      app.held.shift = true;
      app.held.crouch = false;
    }
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) app.pendingDash = true; }
    // 收拢冗余操作：暂停跳跃与战斗飞爪，聚焦纯地面高精度五键武侠立回
    if (e.code === 'KeyJ') {
      if (!e.repeat) app.pendingAttackPressed = true;
      app.held.attack = true;
      app.held.crouch = false;
    }
    if (e.code === 'KeyI' && !e.repeat) {
      app.pendingShadowBlink = true;
      app.held.crouch = false;
    }
    if (e.code === 'KeyK') {
      app.held.draw = true;
      app.held.crouch = false;
    }
    if (e.code === 'KeyF' || e.code === 'KeyL') {
      if (!e.repeat) app.pendingGuardPressed = true;
      app.held.guard = true;
    }
    if (e.code === 'KeyE' && !e.repeat) app.pendingInteract = true;
    if (e.code === 'KeyQ' && !e.repeat) app.pendingDrink = true;
    if (e.code === 'KeyC' && !e.repeat) app.pendingThrow = true;
    if (e.code === 'KeyG' && !e.repeat) app.pendingCycleWeapon = true;
    if (e.code === 'KeyV' && !e.repeat) app.pendingLockToggle = true;
    if (e.code === 'KeyX' && !e.repeat) app.pendingLockCycle = true;
    if (e.code === 'Digit1' && !e.repeat) app.pendingSelectWeaponId = 'pebble';
    if (e.code === 'Digit2' && !e.repeat) app.pendingSelectWeaponId = 'dart';
    if (e.code === 'Digit3' && !e.repeat) app.pendingSelectWeaponId = 'smoke';
    if (e.code === 'KeyR' && !e.repeat && !e.ctrlKey) {
      if (app.ui.duelResult === 'lose') app.respawnAtLastCampfire();
      else retryCurrentRun();
    }
    if (e.code === 'KeyN' && !e.repeat) {
      app.triggerGuidingWind?.();
    }
    if (e.code === 'KeyM' && !e.repeat) {
      app.audio.setMuted(!app.audio.isMuted());
      updateMuteBtn();
    }
    if (e.code === 'KeyH' && !e.repeat) {
      const bar = document.getElementById('controls-bar');
      if (bar) {
        const hidden = bar.classList.toggle('user-hidden');
        app.showSaveToast(hidden ? '已隐藏底部键位栏（按 H 随时恢复）' : '已恢复底部键位栏', 1.8);
      }
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'KeyW' || e.code === 'ArrowUp') app.held.up = false;
    if (e.code === 'KeyS' || e.code === 'ArrowDown') app.held.down = false;
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') app.held.left = false;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') app.held.right = false;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') app.held.shift = false;
    if (e.code === 'KeyJ') {
      if (app.held.attack) app.pendingAttackReleased = true;
      app.held.attack = false;
    }
    if (e.code === 'KeyK') app.held.draw = false;
    if (e.code === 'KeyF' || e.code === 'KeyL') app.held.guard = false;
  });

  // 右键绑定「逐影瞬移」（禁止画布弹出浏览器右键菜单）；中键锁定；舆图模式支持落印与驿行
  app.canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });
  app.canvas.addEventListener('pointerdown', (e) => {
    app.audio.unlock();
    if (e.button === 1 && !app.ui.onTitleScreen && !app.modalState && !app.worldState.mapOpen) {
      e.preventDefault();
      app.pendingLockToggle = true;
      return;
    }
    if (e.button === 2 && !app.ui.onTitleScreen && !app.modalState && !app.worldState.mapOpen && !app.cutsceneDir?.active) {
      e.preventDefault();
      app.pendingShadowBlink = true;
      return;
    }
    if (document.activeElement && document.activeElement.tagName === 'BUTTON') {
      document.activeElement.blur();
    }
    if (app.compendium && app.compendium.open) {
      const rect = app.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      handleCompendiumClick(mx, my, app.compendium, { audio: app.audio });
      return;
    }
    if (app.worldState.mapOpen) {
      const rect = app.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const hit = screenPointToWorldOnMap(mx, my, app.viewW, app.viewH, {
        litCampfires: app.worldState.litCampfires,
      });
      if (hit && hit.hitOpenCompendium) {
        app.worldState.mapOpen = false;
        if (app.compendium) {
          app.compendium.open = true;
          clearAllHeld();
          app.audio.play('relic_read');
        }
      } else if (hit && hit.hitTabToggle) {
        app.worldState.mapPage = app.worldState.mapPage === 'map' ? 'rumors' : 'map';
        app.audio.play('relic_read');
      } else if (hit && hit.hitCampfireId && app.worldState.mapPage === 'map') {
        const inCombatNow = app.enemies.some((en) => en && !en.hiddenMigrated && en.animState !== 'dead' && en.alertState === 'combat' && Math.hypot(en.x - app.hero.x, en.y - app.hero.y) < 580);
        if (inCombatNow) {
          app.audio.play('guard_block');
          app.showSaveToast('近身战事未歇，暂无法缩地驿行', 2.2);
        } else {
          const targetCamp = CAMPFIRE_DEFS[hit.hitCampfireId];
          if (targetCamp) {
            app.worldState.mapOpen = false;
            app.worldState.lastRestPointId = targetCamp.id;
            enterRegion(targetCamp.id, { arriveX: targetCamp.spawnX, arriveY: targetCamp.spawnY, arriveFacing: 0 });
            app.audio.play('campfire_rest');
            app.showSaveToast(`缩地驿行 · 已抵「${targetCamp.label}」`, 2.6);
          }
        }
      } else if (hit && app.worldState.mapPage === 'map' && app.heroBuild) {
        app.heroBuild.toggleMapStampAt(hit.wx, hit.wy, app.worldState.activeStampType);
        app.audio.play('stamp_mark');
      }
    }
  });

  // 评审调试台绑定
  const bindGroup = (attr, setter) => {
    document.querySelectorAll(`[data-${attr}]`).forEach((btn) => {
      btn.addEventListener('click', () => {
        btn.blur();
        app.audio.unlock();
        document.querySelectorAll(`[data-${attr}]`).forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        setter(btn.dataset[attr]);
      });
    });
  };
  function syncTimeChips() {
    document.querySelectorAll('[data-tod]').forEach((b) => {
      b.classList.toggle('active', b.dataset.tod === app.stage.timeId);
    });
  }
  function syncWeatherChips() {
    const curW = app.continent && app.continent.weather ? app.continent.weather.getState().targetId : 'clear';
    document.querySelectorAll('[data-weather]').forEach((b) => {
      b.classList.toggle('active', b.dataset.weather === curW);
    });
  }
  bindGroup('tod', (v) => {
    app.stage.timeId = v;
    app.audio.play('campfire_rest');
    app.fx.flashPulse = 0.16;
  });
  // 全局动态天象已退役，改为由局部 Boss 战区按需挂载天气区域（此处不再绑定全局手动天象按钮）
  bindGroup('aimode', (v) => {
    app.ui.aiMode = v;
    for (const en of app.enemies) { en.ai.mode = v; en.ai.attackCd = 0.5; }
  });
  bindGroup('style', (v) => { app.ui.renderStyle = v; });
  bindGroup('speed', (v) => {
    if (v === 'pause') app.ui.paused = true;
    else { app.ui.paused = false; app.ui.timeScale = Number(v); }
  });
  bindGroup('zoom', (v) => {
    app.ui.zoom = clamp(Number(v) || 0.90, 0.72, 1.18);
  });
  app.canvas.addEventListener('wheel', (e) => {
    if (app.modalState || app.worldState.mapOpen || (app.compendium && app.compendium.open)) return;
    e.preventDefault();
    const step = e.deltaY > 0 ? -0.05 : 0.05;
    app.ui.zoom = clamp(Math.round((app.ui.zoom + step) * 100) / 100, 0.72, 1.16);
    document.querySelectorAll('[data-zoom]').forEach((b) => {
      b.classList.toggle('active', Math.abs(Number(b.dataset.zoom) - app.ui.zoom) < 0.04);
    });
  }, { passive: false });

  document.querySelectorAll('[data-warp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      btn.blur();
      clearAllHeld();
      app.audio.unlock();
      app.worldState.mapOpen = false;
      const targetX = Number(btn.dataset.warp);
      if (app.worldState.currentRegion !== DEFAULT_REGION_ID) {
        enterRegion(DEFAULT_REGION_ID, { arriveX: targetX, arriveY: 518, arriveFacing: 0, silentTitle: true });
      } else {
        app.hero.x = targetX;
        app.hero.y = 518;
        initActorHeight(app.hero, 0, 0, LEGACY_ELEV_UNIT_PX);
        app.hero.vx = 0; app.hero.vy = 0;
        snapCameraToHero();
      }
    });
  });
  document.querySelectorAll('[data-region-warp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      btn.blur();
      clearAllHeld();
      app.audio.unlock();
      app.worldState.mapOpen = false;
      const rid = btn.dataset.regionWarp;
      if (rid === 'oasis') {
        // 落位于十倍月牙绿洲北侧沙丘高坡，顺坡缓步而下即可一览整个下凹碧泉绿洲！
        enterRegion('south_river', { arriveX: 6800, arriveY: 14560, arriveFacing: Math.PI * 0.5 });
      } else if (rid === 'bamboo') {
        enterRegion('south_river', { arriveX: 21400, arriveY: 13240, arriveFacing: -Math.PI * 0.5 });
      } else if (rid === 'qinmo') {
        enterRegion('south_river', { arriveX: 21580, arriveY: 13030, arriveFacing: 0 });
      } else {
        const spot = REGION_WARP_SPOTS[rid] || { x: 318, y: 506 };
        enterRegion(rid, { arriveX: spot.x, arriveY: spot.y, arriveFacing: 0 });
      }
    });
  });

  document.getElementById('btn-reset-duel')?.addEventListener('click', (e) => { e.currentTarget.blur(); app.audio.unlock(); retryCurrentRun(); });
  document.getElementById('btn-load-memory')?.addEventListener('click', (e) => {
    e.currentTarget.blur();
    app.audio.unlock();
    const res = loadOrMigrateSaveV4();
    if (res.status === 'ok' && res.data) {
      app.closeMemoryModal();
      applyWorldMemoryToSession(res.data);
    } else if (res.status === 'archived_v3' && res.notice) {
      app.showSaveToast(res.notice, 3.6);
    } else if (res.status === 'unavailable') {
      app.showSaveToast('浏览器未开放本地存记', 2.4);
    } else if (res.status === 'corrupt' || res.status === 'unsupported_version') {
      app.showSaveToast('本地存记损坏或版本不兼容', 2.6);
    } else {
      app.showSaveToast('当前尚无本地存记', 2.2);
    }
  });
  document.getElementById('btn-clear-memory')?.addEventListener('click', (e) => {
    e.currentTarget.blur();
    app.audio.unlock();
    const res = loadOrMigrateSaveV4();
    if (res.status === 'empty') {
      app.showSaveToast('当前尚无本地存记', 2.2);
      return;
    }
    if (res.status === 'unavailable') {
      app.showSaveToast('浏览器未开放本地存记', 2.4);
      return;
    }
    app.openMemoryModal({
      title: '确认清空本地存记？',
      desc: res.status === 'ok' && res.data
        ? `即将清空：${formatSaveSummaryV4(res.data)}`
        : '即将清除不可读的旧存记数据。',
      selectedIdx: 0,
      options: [
        { label: '取消', action: () => app.closeMemoryModal() },
        {
          label: '确认清空存记',
          action: () => {
            clearWorldMemoryV4();
            app.sessionDetachedFromSave = false;
            app.closeMemoryModal();
            app.showSaveToast('已清空本地存记', 2.4);
          },
        },
      ],
      onCancel: () => app.closeMemoryModal(),
    });
  });
  const muteBtn = document.getElementById('btn-mute');
  function updateMuteBtn() {
    if (muteBtn) muteBtn.textContent = app.audio.isMuted() ? '音效：关' : '音效：开';
  }
  muteBtn?.addEventListener('click', () => {
    muteBtn.blur();
    app.audio.unlock();
    app.audio.setMuted(!app.audio.isMuted());
    updateMuteBtn();
  });

  const toggleBtn = document.getElementById('btn-panel-toggle');
  const panelEl = document.getElementById('review-panel');
  if (panelEl && typeof window !== 'undefined' && window.location && window.location.search.includes('debug=1')) {
    panelEl.classList.add('debug-visible');
  }
  toggleBtn?.addEventListener('click', () => {
    toggleBtn.blur();
    panelEl?.classList.toggle('collapsed');
    if (toggleBtn) toggleBtn.textContent = panelEl?.classList.contains('collapsed') ? '切片调试台' : '收起';
  });

  function startHeroZipline(zSpot) {
    if (!zSpot || !app.hero || app.hero.hp <= 0 || app.hero.ziplineRide || app.hero.rappelRide) return false;
    app.hero.combat.activeMove = null;
    app.hero.combat.charging = false;
    app.hero.combat.guardHeld = false;
    app.hero.activeArc = null;
    app.hero.dashTimer = 0;
    app.hero.ziplineRide = {
      zip: zSpot.zip,
      u: zSpot.u,
      dir: zSpot.dir,
      speed: 680,
      slideSoundCd: 0.05,
    };
    app.audio.play('grapple_latch');
    app.fx.shake = Math.max(app.fx.shake, 5);
    app.spawnInkFlicks(zSpot.x, zSpot.y - 52, zSpot.dir >= 0 ? 1 : -1, 10, '#ffe49e', 0.85, 42);
    return true;
  }


  function sampleAmbienceLevels() {
    if (!app.stage || !app.hero) return { nearWater: 0, nearFire: 0, biome: 'post_main' };
    if (app.worldState.activeCave) {
      let nearFire = 0;
      for (const pr of app.worldState.activeCave.def.props || []) {
        if (pr.type === 'brazier' || pr.type === 'campfire') {
          const d = Math.hypot(app.hero.x - pr.x, app.hero.y - pr.y);
          if (d < 280) nearFire = Math.max(nearFire, (1 - d / 280) * 0.85);
        }
      }
      return { nearWater: 0.14, nearFire: clamp(nearFire, 0, 1), biome: app.worldState.activeCave.def.space || 'cave' };
    }
    const hx = app.hero.x;
    const hy = app.hero.y;
    let biome = app.stage.activeBiome || (app.stage.regionDef && app.stage.regionDef.terrain) || 'post_main';
    if (app.continent && app.worldState && app.worldState.currentRegion) {
      const regId = app.worldState.currentRegion;
      biome = (regId === 'north_snow' || regId === 'ne_transition')
        ? 'frost_cliff'
        : regId === 'citadel'
          ? 'citadel'
          : (regId === 'south_river' || regId === 'sw_transition')
            ? 'south_riverbed'
            : 'post_main';
    }

    // 1) 水流近度：涉水为 1.0；临近浅水渠或蓄水深渊按 380px 平滑衰减；地下暗渠保有极淡潮湿水声底噪
    let nearWater = app.hero.inWater ? 1.0 : ((biome === 'canal_tunnels' || biome === 'canal_sanctum') ? 0.22 : 0);
    if (nearWater < 1.0) {
      for (const wz of app.stage.waterZones || []) {
        const qx = clamp(hx, wz.x1, wz.x2);
        const qy = clamp(hy, wz.y1, wz.y2);
        const d = Math.hypot(hx - qx, hy - qy);
        if (d < 380) nearWater = Math.max(nearWater, (1 - d / 380) * 0.88);
      }
      for (const ch of app.stage.chasms || []) {
        if (ch.style !== 'water') continue;
        const qx = clamp(hx, ch.x1, ch.x2);
        const qy = clamp(hy, ch.y1, ch.y2);
        const d = Math.hypot(hx - qx, hy - qy);
        if (d < 360) nearWater = Math.max(nearWater, (1 - d / 360) * 0.78);
      }
    }

    // 2) 火焰/篝火近度：靠近篝火、点亮油灯盆、烽燧狼烟或燃烧火海按 340px 平滑衰减
    let nearFire = 0;
    for (const fz of app.stage.fireZones || []) {
      const d = Math.max(0, Math.hypot(hx - fz.x, hy - fz.y) - (fz.r || 60));
      if (d < 340) nearFire = Math.max(nearFire, 1 - d / 340);
    }
    for (const pr of app.stage.props || []) {
      if ((pr.type === 'campfire' || pr.type === 'canal_brazier' || pr.type === 'beacon') && pr.lit) {
        const d = Math.hypot(hx - pr.x, hy - pr.y);
        if (d < 320) nearFire = Math.max(nearFire, (1 - d / 320) * (pr.type === 'campfire' ? 0.92 : 0.72));
      }
    }
    if (app.continent && app.continent.campfires) {
      const litSet = app.worldState && app.worldState.litCampfires;
      for (const cf of app.continent.campfires) {
        if (litSet && !litSet.has(cf.id)) continue;
        const d = Math.hypot(hx - cf.x, hy - cf.y);
        if (d < 300) nearFire = Math.max(nearFire, (1 - d / 300) * 0.90);
      }
    }
    if (app.continent && app.continent.inkSanctuaries) {
      const sAmb = app.continent.inkSanctuaries.sampleSanctuaryAmbience(hx, hy);
      if (sAmb.nearWater > nearWater) nearWater = sAmb.nearWater;
    }
    return { nearWater: clamp(nearWater, 0, 1), nearFire: clamp(nearFire, 0, 1), biome };
  }

  function syncSpatialAudio(force = false) {
    if (!app.stage || !app.hero) return;
    const { nearWater, nearFire, biome } = sampleAmbienceLevels();
    const isPausedAudio = Boolean(app.ui.paused || app.modalState || app.worldState.mapOpen || (app.compendium && app.compendium.open) || document.hidden);
    if (force) app.audio.setSpace(biome);
    const wSt = app.continent && app.continent.weather ? app.continent.weather.getState() : null;
    app.audio.updateAmbience({
      windGust: app.stage.windGust || 1.0,
      nearWater,
      nearFire,
      rainIntensity: wSt ? wSt.rainIntensity : 0,
      stormIntensity: wSt ? wSt.stormIntensity : 0,
      fogDensity: wSt ? wSt.fogDensity : 0,
      sandIntensity: wSt ? wSt.sandIntensity : 0,
      blizzardIntensity: wSt ? wSt.snowIntensity : 0,
      biome,
      paused: isPausedAudio,
    });
  }

  document.addEventListener('visibilitychange', () => {
    syncSpatialAudio(false);
  });


  function syncCitadelGarrison() {
    if (!app.continent || typeof app.continent.syncCitadelGarrison !== 'function') return null;
    const state = app.continent.syncCitadelGarrison(app.enemiesById, {
      bossStates: app.worldState.bossStates,
      worldFacts: app.worldFacts,
    });
    if (app.stage && state) {
      app.stage.powderFlooded = Boolean(state.powderVaultFlooded);
    }
    return state;
  }

  app.muteBtn = muteBtn;
  app.toggleBtn = toggleBtn;
  app.panelEl = panelEl;
  app.performEnterCave = performEnterCave;
  app.performExitCave = performExitCave;
  app.requestEnterCave = requestEnterCave;
  app.requestExitCave = requestExitCave;
  app.warmUpRigPoses = warmUpRigPoses;
  app.clearTransientVfx = clearTransientVfx;
  app.snapCameraToHero = snapCameraToHero;
  app.markEnemyAlreadyDeadOnStage = markEnemyAlreadyDeadOnStage;
  app.buildSeamlessWorld = buildSeamlessWorld;
  app.getActiveNearbyBoss = getActiveNearbyBoss;
  app.enterRegion = enterRegion;
  app.collectAllRegionStates = collectAllRegionStates;
  app.resetSlice = resetSlice;
  app.applyWorldMemoryToSession = applyWorldMemoryToSession;
  app.commitSaveSnapshot = commitSaveSnapshot;
  app.requestSaveAtRestPoint = requestSaveAtRestPoint;
  app.retryCurrentRun = retryCurrentRun;
  app.clearAllHeld = clearAllHeld;
  app.syncTimeChips = syncTimeChips;
  app.syncWeatherChips = syncWeatherChips;
  app.updateMuteBtn = updateMuteBtn;
  app.startHeroZipline = startHeroZipline;
  app.sampleAmbienceLevels = sampleAmbienceLevels;
  app.syncSpatialAudio = syncSpatialAudio;
  app.syncCitadelGarrison = syncCitadelGarrison;
}
