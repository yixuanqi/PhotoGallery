// Agent 自动化测试桥接层（实现通用 window.__GAME_TEST__ v1.0 契约）
// 仅在 URL 含 ?autotest=1 或 ?debug=1（或手动调用 window.__enableGameTestBridge()）时激活，
// 正式玩家运行期零性能开销、零全局污染。

import { startEnemyMove } from '../combat/enemyRig.js';
import { COMPENDIUM_ENTRIES } from './compendiumCatalog.js';
import { WATCH_BEACON_SPECS } from '../world/mapFogSystem.js';
import { BASIN_DEFS, BIOME_CHANNEL_COUNT, WATERFALL_PASSAGES, WORLD_H, WORLD_W } from '../terrain/continentSpec.js';
import { getActiveCompendiumEntry, selectCompendiumEntryById } from '../render/compendiumOverlay.js';

const WARP_PRESETS = Object.freeze({
  plateau:         { region: 'plateau',     x: 10200, y: 9650,  facing: 0 },
  plateau_teashed: { region: 'plateau',     x: 10720, y: 9610,  facing: 0 },
  plateau_camp:    { region: 'plateau',     x: 11760, y: 9600,  facing: 0 },
  plateau_gate:    { region: 'plateau',     x: 13860, y: 9600,  facing: 0 },
  east_drawbridge: { region: 'plateau',     x: 14140, y: 9600,  facing: 0 },
  west_pass:         { region: 'west_pass',   x: 5250,  y: 9480,  facing: 0 },
  west_arch:         { region: 'west_pass',   x: 5380,  y: 9560,  facing: 0 },
  west_canyon:       { region: 'west_pass',   x: 4450,  y: 8180,  facing: 0 },
  north_snow:        { region: 'north_snow',  x: 17680, y: 3920,  facing: Math.PI * 0.5 },
  north_spires:      { region: 'north_snow',  x: 14550, y: 4650,  facing: 0 },
  north_pavilion:    { region: 'north_snow',  x: 15950, y: 3920,  facing: -Math.PI * 0.5 },
  north_sword_tomb:  { region: 'north_snow',  x: 24020, y: 5460,  facing: 0 },
  east_road:         { region: 'east_road',   x: 17400, y: 9580,  facing: 0 },
  east_dragon_spine: { region: 'east_road',   x: 16480, y: 9560,  facing: 0 },
  east_iron_gate:    { region: 'east_road',   x: 23980, y: 9600,  facing: 0 },
  citadel:           { region: 'citadel',     x: 27850, y: 9600,  facing: 0 },
  citadel_front_gate:{ region: 'citadel',     x: 26760, y: 9600,  facing: 0 },
  citadel_throne:    { region: 'citadel',     x: 29420, y: 9600,  facing: 0 },
  oasis:        { region: 'south_river', x: 6800,  y: 14560, facing: Math.PI * 0.5 },
  oasis_shore:  { region: 'south_river', x: 6800,  y: 15210, facing: Math.PI * 0.5 },
  oasis_wade:   { region: 'south_river', x: 6040,  y: 15640, facing: 0 },
  oasis_islet:  { region: 'south_river', x: 6820,  y: 15725, facing: Math.PI * 0.5 },
  oasis_west_shore:  { region: 'south_river', x: 6040,  y: 15560, facing: 0 },
  bamboo:            { region: 'south_river', x: 21400, y: 13240, facing: -Math.PI * 0.5 },
  bamboo_downstream: { region: 'south_river', x: 21425, y: 13840, facing: Math.PI * 0.5 },
  qinmo:             { region: 'south_river', x: 21580, y: 13030, facing: 0 },
  rainforest_pool:          { region: 'rainforest',  x: 34520, y: 19885, facing:  2.35 },
  rainforest_cypress_bridge:{ region: 'rainforest',  x: 34395, y: 19995, facing:  2.35 },
  rainforest_cypress_shoal: { region: 'rainforest',  x: 34995, y: 20026, facing:  1.15 },
  rainforest_cypress_beacon:{ region: 'rainforest',  x: 34245, y: 20165, facing: -2.45 },
  rainforest_camp:             { region: 'rainforest',  x: 35320, y: 22480, facing:  0.08 },
  rainforest_corridor_tactics: { region: 'rainforest',  x: 35440, y: 22355, facing: -0.45 },
  rainforest_corridor_stones:  { region: 'rainforest',  x: 35224, y: 22680, facing: -1.10 },
  rainforest_corridor_shoal:   { region: 'rainforest',  x: 35760, y: 22515, facing:  1.25 },
  rainforest_shrine: { region: 'rainforest',  x: 38060, y: 25080, facing: 0 },
  rainforest_boss:         { region: 'rainforest',  x: 43560, y: 29420, facing:  0.05 },
  rainforest_abyss_entry:  { region: 'rainforest',  x: 43455, y: 29250, facing:  0.48 },
  rainforest_abyss_stones: { region: 'rainforest',  x: 43435, y: 29560, facing: -0.90 },
  rainforest_abyss_wade:   { region: 'rainforest',  x: 43840, y: 29600, facing:  1.45 },
  rainforest_mother:      { region: 'rainforest',  x: 40595, y: 23635, facing: -Math.PI * 0.65 },
  rainforest_mother_root: { region: 'rainforest',  x: 40255, y: 23455, facing: -Math.PI * 0.60 },
  rainforest_mother_pool: { region: 'rainforest',  x: 40704, y: 23788, facing:  Math.PI * 0.32 },
  rainforest_mother_wade: { region: 'rainforest',  x: 40930, y: 23842, facing: -Math.PI * 0.68 },
  rainforest_mother_east: { region: 'rainforest',  x: 41055, y: 23935, facing:  0.15 },
  rainforest_kapok:        { region: 'rainforest',  x: 47135, y: 23612, facing: -0.25 },
  rainforest_kapok_bridge: { region: 'rainforest',  x: 46840, y: 23545, facing:  0.92 },
  rainforest_kapok_wade:   { region: 'rainforest',  x: 47175, y: 23396, facing: -2.10 },
  rainforest_shrine_view:  { region: 'rainforest',  x: 38215, y: 25120, facing: -1.40 },
});

function isFiniteNum(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function radToDeg(rad) {
  return (rad * 180) / Math.PI;
}

export function isAutotestRequested() {
  if (typeof window === 'undefined') return false;
  if (window.__ENABLE_GAME_TEST__) return true;
  const search = window.location ? (window.location.search || '') : '';
  return search.includes('autotest=1') || search.includes('debug=1');
}

export function installTestBridge(app) {
  const autoEnabled = isAutotestRequested();
  app.autotestMode = Boolean(
    typeof window !== 'undefined'
    && ((window.location && (window.location.search || '').includes('autotest=1')) || window.__ENABLE_GAME_TEST__),
  );

  let active = autoEnabled;
  let frameCount = 0;
  let lastFrameMs = 0;
  let peakGpuCanvasMB = 0;
  let runtimeErrors = [];
  let violations = [];
  let stuckMoveFrames = 0;
  let lastHeroX = null;
  let lastHeroY = null;

  // 游鱼状态追踪表（用于确定性捕捉“卡死不动 / 原地抽搐抖动”）
  const fishTrack = new Map();

  // 性能压测分项采样器（微秒级子系统拆解 + 尖峰定位）
  let perfCapturing = false;
  let perfLabel = '';
  let perfSamples = [];

  function pushViolation(code, detail) {
    if (violations.length >= 64) return;
    violations.push({
      frame: frameCount,
      code,
      detail,
      heroPos: app.hero ? [Math.round(app.hero.x), Math.round(app.hero.y)] : null,
    });
  }

  function resetInvariants() {
    violations = [];
    stuckMoveFrames = 0;
    lastHeroX = app.hero ? app.hero.x : null;
    lastHeroY = app.hero ? app.hero.y : null;
    fishTrack.clear();
  }

  function checkCanvasNonBlank() {
    const cv = app.canvas;
    if (!cv || cv.width < 16 || cv.height < 16) return false;
    try {
      const ctx = cv.getContext('2d');
      if (!ctx) return false;
      const pts = [
        [Math.floor(cv.width * 0.25), Math.floor(cv.height * 0.3)],
        [Math.floor(cv.width * 0.5), Math.floor(cv.height * 0.5)],
        [Math.floor(cv.width * 0.75), Math.floor(cv.height * 0.7)],
      ];
      let first = null;
      let variance = 0;
      for (let i = 0; i < pts.length; i++) {
        const d = ctx.getImageData(pts[i][0], pts[i][1], 1, 1).data;
        if (!first) first = d;
        else variance += Math.abs(d[0] - first[0]) + Math.abs(d[1] - first[1]) + Math.abs(d[2] - first[2]);
      }
      return variance > 6 || (first && (first[0] + first[1] + first[2] > 30));
    } catch {
      return true;
    }
  }

  function inspectHudDom() {
    if (typeof document === 'undefined') {
      return { heroNameWrapped: false, heroNameHeight: 0, zoneTagText: '', hasNaNText: false };
    }
    const nameEl = document.querySelector('#hero-hud .hud-name');
    const zoneEl = document.getElementById('zone-tag');
    const hudEl = document.getElementById('hero-hud');
    const nameRect = nameEl ? nameEl.getBoundingClientRect() : null;
    const heroNameHeight = nameRect ? Number(nameRect.height.toFixed(1)) : 0;
    const heroNameWrapped = heroNameHeight > 26;
    const hudText = hudEl ? (hudEl.textContent || '') : '';
    const hasNaNText = /\bNaN\b|undefined|Infinity/.test(hudText);
    return {
      heroNameWrapped,
      heroNameHeight,
      zoneTagText: zoneEl ? (zoneEl.textContent || '').trim() : '',
      hasNaNText,
    };
  }

  function summarizeFishTrack() {
    const sanc = app.continent && app.continent.inkSanctuaries;
    const fishList = sanc && sanc.oasis && Array.isArray(sanc.oasis.fish) ? sanc.oasis.fish : [];
    let minDist = Infinity;
    let maxAngleStepDeg = 0;
    let stuckCount = 0;
    let jitterCount = 0;
    let sampledCount = 0;

    for (let i = 0; i < fishList.length; i++) {
      const f = fishList[i];
      const rec = fishTrack.get(f.id);
      if (!rec || rec.frames < 15) continue;
      sampledCount += 1;
      if (rec.distMoved < minDist) minDist = rec.distMoved;
      if (rec.maxAngleDeg > maxAngleStepDeg) maxAngleStepDeg = rec.maxAngleDeg;
      if (rec.frames >= 45 && rec.distMoved < 6.0) stuckCount += 1;
      if (rec.jitterFlips >= 8) jitterCount += 1;
    }
    let bambooFishTotal = 0;
    let bambooFishOutOfWater = 0;
    if (sanc && sanc.bamboo && Array.isArray(sanc.bamboo.creekFish) && typeof sanc.sampleBambooWater === 'function') {
      bambooFishTotal = sanc.bamboo.creekFish.length;
      for (let i = 0; i < bambooFishTotal; i++) {
        const bf = sanc.bamboo.creekFish[i];
        if (sanc.sampleBambooWater(bf.x, bf.y) <= 0.15) bambooFishOutOfWater += 1;
      }
    }
    return {
      totalFish: fishList.length,
      sampledCount,
      minDistMoved: Number.isFinite(minDist) ? Number(minDist.toFixed(1)) : 0,
      maxAngleStepDeg: Number(maxAngleStepDeg.toFixed(2)),
      stuckCount,
      jitterCount,
      bambooFishTotal,
      bambooFishOutOfWater,
    };
  }

  function onAfterFrame(dtMs = 16.67, breakdown = null) {
    frameCount += 1;
    lastFrameMs = dtMs;
    if (!active) return;

    if (perfCapturing && perfSamples.length < 600) {
      const b = breakdown || {};
      const totalMs = Number.isFinite(b.totalMs) ? b.totalMs : dtMs;
      const wSt = app.continent && app.continent.weather ? app.continent.weather.getState() : null;
      const mem = app.continent && app.continent.getMemoryStats ? app.continent.getMemoryStats() : null;
      perfSamples.push({
        f: perfSamples.length + 1,
        totalMs: Number(totalMs.toFixed(2)),
        rafMs: Number((Number.isFinite(b.rafMs) ? b.rafMs : 16.67).toFixed(2)),
        updateMs: Number((b.updateMs || 0).toFixed(2)),
        terrainBakeMs: Number((b.terrainBakeMs || 0).toFixed(2)),
        terrainDrawMs: Number((b.terrainDrawMs || 0).toFixed(2)),
        entitiesMs: Number((b.entitiesMs || 0).toFixed(2)),
        overlayMs: Number((b.overlayMs || 0).toFixed(2)),
        zoom: Number((b.zoom || app.ui.zoom || 1).toFixed(3)),
        pendingChunks: b.pendingChunks || 0,
        x: app.hero ? Math.round(app.hero.x) : 0,
        y: app.hero ? Math.round(app.hero.y) : 0,
        weather: wSt ? wSt.currentId : 'clear',
        gpuMB: mem ? mem.totalGpuCanvasMB : 0,
      });
    }

    // 1. 有限值哨兵（主角 / 相机 / 活跃敌兵）
    if (app.hero) {
      if (!isFiniteNum(app.hero.x) || !isFiniteNum(app.hero.y) || !isFiniteNum(app.hero.hp)) {
        pushViolation('HERO_NON_FINITE', { x: app.hero.x, y: app.hero.y, hp: app.hero.hp });
      }
    }
    if (!isFiniteNum(app.camX) || !isFiniteNum(app.camY)) {
      pushViolation('CAMERA_NON_FINITE', { camX: app.camX, camY: app.camY });
    }

    // 2. 移动输入卡死哨兵（持续按方向键却原地纹丝不动）
    if (app.hero && !app.ui.onTitleScreen && !app.ui.paused && !app.modalState && !app.worldState.mapOpen) {
      const movingHeld = Boolean(app.held.up || app.held.down || app.held.left || app.held.right);
      if (movingHeld && lastHeroX !== null && lastHeroY !== null) {
        const moved = Math.hypot(app.hero.x - lastHeroX, app.hero.y - lastHeroY);
        if (moved < 0.15) stuckMoveFrames += 1;
        else stuckMoveFrames = 0;
        if (stuckMoveFrames === 45) {
          pushViolation('HERO_MOVE_STUCK', { x: Math.round(app.hero.x), y: Math.round(app.hero.y), held: { ...app.held } });
        }
      } else {
        stuckMoveFrames = 0;
      }
      lastHeroX = app.hero.x;
      lastHeroY = app.hero.y;
    }

    // 3. 绿洲游鱼巡游质量哨兵（仅主角靠近绿洲时统计）
    const sanc = app.continent && app.continent.inkSanctuaries;
    if (sanc && sanc.oasis && app.hero && Math.hypot(app.hero.x - sanc.oasis.x, app.hero.y - sanc.oasis.y) < 1900) {
      const fishList = sanc.oasis.fish || [];
      for (let i = 0; i < fishList.length; i++) {
        const f = fishList[i];
        if (!isFiniteNum(f.x) || !isFiniteNum(f.y) || !isFiniteNum(f.angle)) {
          pushViolation('FISH_NON_FINITE', { id: f.id });
          continue;
        }
        let rec = fishTrack.get(f.id);
        if (!rec) {
          rec = { lx: f.x, ly: f.y, la: f.angle, lastSign: 0, distMoved: 0, maxAngleDeg: 0, jitterFlips: 0, frames: 0 };
          fishTrack.set(f.id, rec);
        } else {
          rec.frames += 1;
          rec.distMoved += Math.hypot(f.x - rec.lx, f.y - rec.ly);
          let da = f.angle - rec.la;
          while (da > Math.PI) da -= Math.PI * 2;
          while (da < -Math.PI) da += Math.PI * 2;
          const deg = Math.abs(radToDeg(da));
          if (deg > rec.maxAngleDeg) rec.maxAngleDeg = deg;
          const sign = deg > 6 ? Math.sign(da) : 0;
          if (sign !== 0 && rec.lastSign !== 0 && sign !== rec.lastSign) {
            rec.jitterFlips += 1;
          }
          if (sign !== 0) rec.lastSign = sign;
          rec.lx = f.x;
          rec.ly = f.y;
          rec.la = f.angle;
        }
      }
    }

    // 4. 显存峰值统计
    if (frameCount % 15 === 0 && app.continent && app.continent.getMemoryStats) {
      const m = app.continent.getMemoryStats();
      if (m && isFiniteNum(m.totalGpuCanvasMB) && m.totalGpuCanvasMB > peakGpuCanvasMB) {
        peakGpuCanvasMB = m.totalGpuCanvasMB;
      }
    }
  }

  function getState() {
    const wSt = app.continent && app.continent.weather ? app.continent.weather.getState() : null;
    const mem = app.continent && app.continent.getMemoryStats ? app.continent.getMemoryStats() : null;
    const qBoss = app.continent && app.continent.qinDemonBoss ? app.continent.qinDemonBoss.boss : null;
    const caveBoss = app.worldState.activeCave
      ? (app.worldState.activeCave.enemies || []).find((e) => e && e.isBoss)
      : null;
    const activeBoss = caveBoss || ((qBoss && qBoss.awake) ? qBoss : app.boss);
    const crashSum = app.crashLogger && app.crashLogger.getSummary ? app.crashLogger.getSummary() : null;

    return {
      contractVersion: '1.0.0',
      gameId: 'ink-lab',
      frameCount,
      fps: Math.round(app.fpsSmooth || 0),
      lastFrameMs: Number(lastFrameMs.toFixed(2)),
      ui: {
        onTitleScreen: Boolean(app.ui.onTitleScreen),
        paused: Boolean(app.ui.paused),
        duelResult: app.ui.duelResult || null,
        modalOpen: Boolean(app.modalState),
        mapOpen: Boolean(app.worldState && app.worldState.mapOpen),
        scenicResting: Boolean(app.scenicRest && app.scenicRest.active),
        cutsceneActive: Boolean(app.cutsceneDir && app.cutsceneDir.active),
        cutsceneTitle: app.cutsceneDir ? (app.cutsceneDir.title || '') : '',
        cutsceneSub: app.cutsceneDir ? (app.cutsceneDir.sub || '') : '',
        areaTitleActive: Boolean(app.fx && app.fx.titleTimer > 0),
        bridgeAnimProgress: Number((app.worldState?.bridgeAnimProgress ?? 1).toFixed(3)),
        zoom: Number((app.ui.zoom || 1).toFixed(3)),
      },
      hero: app.hero ? {
        x: Number(app.hero.x.toFixed(1)),
        y: Number(app.hero.y.toFixed(1)),
        terrainZ: Number((app.hero.terrainZ || 0).toFixed(3)),
        vx: Number((app.hero.vx || 0).toFixed(1)),
        vy: Number((app.hero.vy || 0).toFixed(1)),
        hp: Math.round(app.hero.hp || 0),
        maxHp: Math.round(app.hero.maxHp || 100),
        posture: Math.round(app.hero.posture || 0),
        stamina: Math.round(app.hero.stamina || 0),
        gourds: app.hero.gourds || 0,
        animState: app.hero.animState || 'idle',
        crouching: Boolean(app.hero.crouching),
        inWater: Boolean(app.hero.inWater),
      onBridge: Boolean(app.lastTerrainPhysics && app.lastTerrainPhysics.onBridge),
      waterSpeedMult: Number((app.lastTerrainPhysics ? (app.lastTerrainPhysics.speedMult ?? 1) : 1).toFixed(2)),
        facing: Number((app.hero.facing || 0).toFixed(3)),
        oasisLightStepTimer: Number((app.hero.oasisLightStepTimer || 0).toFixed(1)),
        iaidoUnlocked: Boolean(app.hero.abilities && app.hero.abilities.iaido),
        drawReady: Boolean(app.hero.combat && app.hero.combat.drawReady),
        shadowSenseUnlocked: Boolean(app.hero.skills && app.hero.skills.shadowSense),
        galeBladeUnlocked: Boolean(app.hero.skills && app.hero.skills.galeBlade),
        shatterGuardUnlocked: Boolean(app.hero.skills && app.hero.skills.shatterGuard),
        attireId: app.hero.attireId || 'attire_wanderer',
        unlockedAttires: app.heroBuild ? app.heroBuild.getUnlockedAttireIds() : ['attire_wanderer'],
        noWaterDrag: Boolean(app.hero.attireSpec && app.hero.attireSpec.noWaterDrag),
        shadowBlinkUnlocked: Boolean(app.hero.abilities && app.hero.abilities.shadowBlink),
        shadowBlinkCd: Number((app.hero.shadowBlinkCd || 0).toFixed(2)),
        shadowBlinkEmpowerTimer: Number((app.hero.shadowBlinkEmpowerTimer || 0).toFixed(2)),
      } : null,
      inheritance: app.getInheritanceState ? app.getInheritanceState() : null,
      continent3x: {
        worldW: WORLD_W,
        worldH: WORLD_H,
        basinCount: BASIN_DEFS.length,
        biomeChannels: BIOME_CHANNEL_COUNT,
        waterfallCount: WATERFALL_PASSAGES.length,
        waterfallRideActive: Boolean(app.hero && app.hero.waterfallRide),
        waterfallPushbacks: (app.hero && app.hero._waterfallPushbacks) || 0,
        waterfallTraversals: (app.hero && app.hero._waterfallTraversals) || 0,
      },
      mapFog: (() => {
        const mf = app.mapFog;
        if (!mf) return null;
        return {
          exploredPct: Number((mf.getExploredRatio() * 100).toFixed(2)),
          litBeacons: mf.getLitBeaconIds(),
          totalBeacons: WATCH_BEACON_SPECS.length,
          revealedBasins: mf.getRevealedBasinIds(),
          heroRevealed: mf.isPointRevealed(app.hero.x, app.hero.y),
        };
      })(),
      compendium: (() => {
        const c = app.compendium;
        if (!c) return null;
        const act = getActiveCompendiumEntry(c);
        return {
          open: Boolean(c.open),
          category: c.category,
          activeId: act ? act.id : null,
          activeName: act ? act.name : null,
          zoomIdx: c.zoomIdx,
          backdropIdx: c.backdropIdx,
          poseIdx: c.poseIdx,
          faceSign: c.faceSign,
          paused: Boolean(c.paused),
          previewAll: Boolean(c.previewAll),
          discoveredCount: app.worldState.discoveredCompendium ? app.worldState.discoveredCompendium.size : 0,
          totalCount: COMPENDIUM_ENTRIES.length,
        };
      })(),
      yantuoFort: (() => {
        if (!app.continent || app.worldState.activeCave) return null;
        const yt = (app.enemies || []).find((e) => e && e.archetype === 'yantuo');
        const igTrenches = (app.stage?.oilTrenches || []).filter((tr) => tr.id && tr.id.startsWith('ot_er_ig_'));
        const flameSkulls = (app.enemies || []).filter((e) => e && e.isFlameSkull && e.animState !== 'dead');
        const fusingSkulls = flameSkulls.filter((e) => e.skullState === 'fusing');
        return {
          shieldIntact: Boolean(yt && yt.shieldIntact),
          shieldHp: yt ? (yt.shieldHp || 0) : 0,
          phase2: Boolean(yt && yt.phase2),
          yantuoHp: yt ? Number((yt.hp || 0).toFixed(1)) : 0,
          scorchedAuraActive: Boolean(yt && (yt.scorchedAuraProgress || 0) > 0.35),
          scorchedAuraProgress: yt ? Number((yt.scorchedAuraProgress || 0).toFixed(2)) : 0,
          scorchHeroTicks: yt ? (yt._scorchHeroTicks || 0) : 0,
          scorchLastDmg: yt ? (yt._scorchLastDmg || 0) : 0,
          scorchChillTimer: yt ? Number((yt.scorchChillTimer || 0).toFixed(2)) : 0,
          scorchFrostSuppressed: Boolean(yt && yt._scorchFrostSuppressed),
          flameMinionCount: flameSkulls.length,
          fusingSkullCount: fusingSkulls.length,
          skullExplosions: yt ? (yt._skullExplosions || 0) : 0,
          scorchMinionKills: yt ? (yt._scorchMinionKills || 0) : 0,
          scorchSacrificeHeal: yt ? Number((yt._scorchSacrificeHeal || 0).toFixed(1)) : 0,
          ignitedOilTrenches: igTrenches.filter((tr) => tr.ignited).length,
          totalOilTrenches: igTrenches.length,
          bombCount: (app.stage?.bombs || []).length,
          battedBombCount: (app.stage?.bombs || []).filter((b) => b.batted).length,
          emberHazardCount: (app.stage?.hazardStrikes || []).filter((h) => h.style === 'ember').length,
          ironGateOpen: Boolean(app.worldFacts && app.worldFacts.has('east_iron_gate_open')),
          ironGateProgress: Number((app.worldState.ironGateAnimProgress ?? 1).toFixed(2)),
        };
      })(),
      shenTomb: (() => {
        if (!app.continent || app.worldState.activeCave) return null;
        const iceW = (app.continent.props || []).find((p) => p && p.id === 'ns_tomb_ice_wall');
        return {
          iceWallIntact: Boolean(iceW && iceW.hp > 0 && !(app.worldFacts && app.worldFacts.has('shen_ice_wall_shattered'))),
          ziplineUnlocked: Boolean(app.worldFacts && app.worldFacts.has('dropped_cliff_zipline')),
          swordPlanted: Boolean(app.worldFacts && app.worldFacts.has('boss_shen_defeated')),
          inkDomainActive: Boolean(app.fx && app.fx.inkDomain && app.fx.inkDomain.active && app.fx.inkDomain.progress > 0.2),
          swordWaveCount: (app.stage?.swordWaves || []).length,
          hazardStrikeCount: (app.stage?.hazardStrikes || []).length,
          maxChainSpanPx: (() => {
            const shen = (app.enemies || []).find((e) => e && e.archetype === 'shen');
            if (!shen) return 0;
            let best = 0;
            for (const ch of [shen.capeTop, shen.capeMid, shen.capeBot, shen.plume]) {
              if (!ch || !ch.nodes || ch.nodes.length < 2) continue;
              const a = ch.nodes[0];
              const b = ch.nodes[ch.nodes.length - 1];
              const d = Math.hypot(b.x - a.x, b.y - a.y);
              if (Number.isFinite(d) && d > best) best = d;
            }
            return Number(best.toFixed(1));
          })(),
        };
      })(),
      canal: app.worldState.activeCave && app.worldState.activeCave.id === 'cave_canal_crypt' ? {
        litBraziers: (app.worldState.activeCave.props || []).filter((p) => p.type === 'canal_brazier' && p.lit).length,
        totalBraziers: (app.worldState.activeCave.props || []).filter((p) => p.type === 'canal_brazier').length,
        rippleCount: (app.worldState.activeCave.ripples || []).length,
        sonarCount: (app.worldState.activeCave.sonarPulses || []).length,
        inkSplashCount: (app.worldState.activeCave.inkSplashes || []).length,
        inkWaveCount: (app.worldState.activeCave.inkWaves || []).length,
        hazardStrikeCount: (app.stage?.hazardStrikes || []).length,
        whistleLanded: Boolean(app.worldState.activeCave.whistleRelic && app.worldState.activeCave.whistleRelic.landed),
        whistleCollected: Boolean(app.worldState.activeCave.whistleRelic && app.worldState.activeCave.whistleRelic.collected),
        whistlePos: app.worldState.activeCave.whistleRelic
          ? { x: Math.round(app.worldState.activeCave.whistleRelic.x), y: Math.round(app.worldState.activeCave.whistleRelic.y) }
          : null,
      } : null,
      camera: {
        x: Number((app.camX || 0).toFixed(1)),
        y: Number((app.camY || 0).toFixed(1)),
        viewW: app.viewW,
        viewH: app.viewH,
        dpr: app.dpr,
      },
      world: {
        region: app.worldState ? app.worldState.currentRegion : 'unknown',
        inCave: Boolean(app.worldState && app.worldState.activeCave),
        timeId: app.stage ? app.stage.timeId : 'dusk',
        weather: wSt ? {
          mode: wSt.mode || 'local_boss_only',
          activeZoneId: wSt.activeZoneId || null,
          activeZoneCount: wSt.activeZoneCount || 0,
          currentId: wSt.currentId,
          targetId: wSt.targetId,
          label: wSt.label,
          rainIntensity: Number((wSt.rainIntensity || 0).toFixed(2)),
          stormIntensity: Number((wSt.stormIntensity || 0).toFixed(2)),
          fogDensity: Number((wSt.fogDensity || 0).toFixed(2)),
          sandIntensity: Number((wSt.sandIntensity || 0).toFixed(2)),
          snowIntensity: Number((wSt.snowIntensity || 0).toFixed(2)),
          visibility: Number((wSt.visibility || 1).toFixed(2)),
        } : null,
        activeEnemiesCount: app.enemies ? app.enemies.length : 0,
      },
      boss: activeBoss ? {
        id: activeBoss.id || activeBoss.archetype,
        name: activeBoss.name || '',
        archetype: activeBoss.archetype || '',
        awake: Boolean(activeBoss.awake),
        hp: Math.round(activeBoss.hp || 0),
        maxHp: Math.round(activeBoss.maxHp || 1),
        posture: Math.round(activeBoss.posture || 0),
        aegis: typeof activeBoss.aegis === 'number' ? Math.round(activeBoss.aegis) : null,
        phase2: Boolean(activeBoss.phase2),
        vanished: Boolean(activeBoss.vanished),
        castKind: activeBoss.castKind || null,
        activeMoveId: activeBoss.combat?.activeMove?.id || null,
        flameBladeTimer: Number((activeBoss.flameBladeTimer || 0).toFixed(1)),
        inShadowStealth: Boolean(activeBoss.inShadowStealth),
        whistleDropped: Boolean(activeBoss.whistleDropped),
        phaseInvulnTimer: Number((activeBoss.phaseInvulnTimer || 0).toFixed(2)),
        animState: activeBoss.animState || 'idle',
        slicedBamboo: app.continent?.inkSanctuaries?.getSlicedBambooCount?.() || 0,
        creekWaveCount: app.continent?.qinDemonBoss?.creekWaves?.length || 0,
        sonicBladeCount: app.continent?.qinDemonBoss?.sonicBlades?.length || 0,
      } : null,
      oasis: summarizeFishTrack(),
      memory: mem ? { ...mem, peakGpuCanvasMB: Number(peakGpuCanvasMB.toFixed(1)) } : null,
      streaming: app.continent && app.continent.visualCache ? {
        visibleChunks: app.continent.visualCache.telemetry?.lastVisibleCount || 0,
        pendingChunks: app.continent.visualCache.telemetry?.lastVisibleMissing || 0,
        cachedChunks: app.continent.visualCache.size || 0,
        totalBakes: app.continent.visualCache.telemetry?.bakes || 0,
      } : null,
      hud: {
        ...inspectHudDom(),
        canvasNonBlank: checkCanvasNonBlank(),
      },
      errors: {
        bridgeErrors: runtimeErrors.slice(-10),
        crashLoggerCount: crashSum ? (crashSum.errorCount || 0) : 0,
      },
    };
  }

  function input(action, pressed = true) {
    active = true;
    const p = Boolean(pressed);
    if (action === 'up' || action === 'down' || action === 'left' || action === 'right' || action === 'shift' || action === 'guard' || action === 'draw') {
      app.held[action] = p;
      return true;
    }
    if (action === 'crouch') {
      app.held.crouch = p;
      return true;
    }
    if (action === 'attack') {
      if (p && !app.held.attack) app.pendingAttackPressed = true;
      if (!p && app.held.attack) app.pendingAttackReleased = true;
      app.held.attack = p;
      return true;
    }
    if (action === 'parry') {
      if (p) app.pendingGuardPressed = true;
      app.held.guard = p;
      return true;
    }
    if (action === 'dash' && p) { app.pendingDash = true; return true; }
    if (action === 'shadow_blink' && p) { app.pendingShadowBlink = true; return true; }
    if (action === 'iaido') { app.held.draw = p; if (p) app.held.crouch = false; return true; }
    if (action === 'interact' && p) { app.pendingInteract = true; return true; }
    if (action === 'throw' && p) { app.pendingThrow = true; return true; }
    if (action === 'drink' && p) { app.pendingDrink = true; return true; }
    if (action === 'lock' && p) { app.pendingLockToggle = true; return true; }
    if (action === 'clear') { app.clearAllHeld?.(); return true; }
    return false;
  }

  function command(name, payload = {}) {
    active = true;
    try {
      if (name === 'start_game' || name === 'dismiss_title') {
        if (app.ui.onTitleScreen && typeof app.closeTitleScreen === 'function') {
          app.closeTitleScreen();
        }
        if (app.modalState && typeof app.closeMemoryModal === 'function') {
          app.closeMemoryModal();
        }
        app.audio?.setMuted?.(true);
        app.clearAllHeld?.();
        return { ok: true, onTitleScreen: app.ui.onTitleScreen };
      }
      if (name === 'warp_preset') {
        const preset = WARP_PRESETS[payload.id];
        if (!preset) return { ok: false, error: `Unknown warp preset: ${payload.id}`, available: Object.keys(WARP_PRESETS) };
        return command('warp', preset);
      }
      if (name === 'warp') {
        if (app.worldState && app.worldState.activeCave) {
          app.worldState.activeCave = null;
        }
        if (app.fx) app.fx.titleTimer = 0;
        const reg = payload.region || 'plateau';
        const x = Number(payload.x);
        const y = Number(payload.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return { ok: false, error: 'Invalid warp coordinates' };
        app.clearAllHeld?.();
        if (app.modalState) app.closeMemoryModal?.();
        if (app.worldState) app.worldState.mapOpen = false;
        if (app.scenicRest && app.scenicRest.active) app.stopScenicRest?.();
        app.enterRegion(reg, {
          arriveX: x,
          arriveY: y,
          arriveFacing: Number.isFinite(payload.facing) ? payload.facing : 0,
          silentTitle: true,
        });
        app.snapCameraToHero?.();
        resetInvariants();
        return { ok: true, x: app.hero.x, y: app.hero.y, z: app.hero.terrainZ };
      }
      if (name === 'set_weather') {
        const w = app.continent && app.continent.weather;
        if (!w) return { ok: false, error: 'Weather system unavailable' };
        const ok = w.setWeather(payload.id || 'clear', {
          instant: payload.instant !== false,
          transitionSec: payload.instant === false ? 1.5 : 0.05,
        });
        app.syncWeatherChips?.();
        return { ok, weather: w.getState().currentId };
      }
      if (name === 'set_local_weather_zone') {
        const w = app.continent && app.continent.weather;
        if (!w || typeof w.registerWeatherZone !== 'function') return { ok: false, error: 'Local weather zones unavailable' };
        const ok = w.registerWeatherZone(payload || {});
        return { ok, zones: w.getWeatherZones().length };
      }
      if (name === 'clear_local_weather_zones') {
        const w = app.continent && app.continent.weather;
        if (!w || typeof w.clearWeatherZones !== 'function') return { ok: false, error: 'Local weather zones unavailable' };
        w.clearWeatherZones();
        return { ok: true, zones: 0 };
      }
      if (name === 'trigger_water_slash') {
        const heavy = Boolean(payload && payload.heavy);
        const ang = Number.isFinite(Number(payload?.angle)) ? Number(payload.angle) : (app.hero.facing || 0);
        const ok = Boolean(app.continent?.rainforestBiome?.triggerWaterSlash?.(app.hero.x, app.hero.y, ang, heavy));
        return { ok };
      }
      if (name === 'set_zoom') {
        const zVal = Number(payload.zoom);
        if (Number.isFinite(zVal)) {
          app.ui.zoom = Math.max(0.72, Math.min(1.18, zVal));
          app.snapCameraToHero?.();
        }
        return { ok: true, zoom: app.ui.zoom };
      }
      if (name === 'set_time') {
        if (!app.stage) return { ok: false, error: 'Stage unavailable' };
        app.stage.timeId = payload.id || 'dusk';
        app.syncTimeChips?.();
        return { ok: true, timeId: app.stage.timeId };
      }
      if (name === 'start_qinmo') {
        if (typeof app.startQinDemonDuel !== 'function') return { ok: false, error: 'Qin Demon system unavailable' };
        app.startQinDemonDuel({ rematch: Boolean(payload.rematch) });
        return { ok: true, awake: Boolean(app.continent?.qinDemonBoss?.boss?.awake) };
      }
      if (name === 'trigger_guide_wind') {
        app.triggerGuidingWind?.();
        return { ok: true };
      }
      if (name === 'heal_full') {
        if (!app.hero) return { ok: false, error: 'Hero unavailable' };
        app.hero.hp = app.hero.maxHp;
        app.hero.posture = 0;
        app.hero.stamina = app.hero.maxStamina || 100;
        app.hero.gourds = Math.max(app.hero.gourds || 0, app.hero.maxGourds || 3);
        app.ui.duelResult = null;
        return { ok: true, hp: app.hero.hp };
      }
      if (name === 'select_weapon') {
        app.pendingSelectWeaponId = payload.id || 'pebble';
        return { ok: true, weapon: app.pendingSelectWeaponId };
      }
      if (name === 'toggle_map') {
        app.worldState.mapOpen = typeof payload.open === 'boolean' ? payload.open : !app.worldState.mapOpen;
        return { ok: true, mapOpen: app.worldState.mapOpen };
      }
      if (name === 'close_modals') {
        if (app.modalState) app.closeMemoryModal?.();
        if (app.activeLore) app.hideLore?.();
        if (app.worldState) app.worldState.mapOpen = false;
        if (app.scenicRest && app.scenicRest.active) app.stopScenicRest?.();
        return { ok: true };
      }
      if (name === 'clear_inputs') {
        app.clearAllHeld?.();
        return { ok: true };
      }
      if (name === 'start_qinmo_duel') {
        if (typeof app.startQinDemonDuel !== 'function') return { ok: false, error: 'startQinDemonDuel unavailable' };
        app.startQinDemonDuel({ rematch: Boolean(payload.rematch) });
        return { ok: true, awake: Boolean(app.continent?.qinDemonBoss?.boss?.awake) };
      }
      if (name === 'trigger_qinmo_defeat') {
        const qSys = app.continent && app.continent.qinDemonBoss;
        if (!qSys || typeof app.applyQinDemonHit !== 'function') return { ok: false, error: 'Qin Demon system unavailable' };
        app.worldFacts?.delete?.('boss_qinmo_defeated');
        app.worldFacts?.delete?.('reward_claimed_boss_qinmo');
        app.worldFacts?.delete?.('cinematic_qinmo_inheritance');
        app.worldFacts?.delete?.('ability_shadow_blink');
        app.worldFacts?.delete?.('shadow_blink_trial_done');
        app.syncHeroSkillsFromFacts?.();
        if (!qSys.boss.awake) app.startQinDemonDuel?.({ rematch: false });
        qSys.boss.vanished = false;
        qSys.boss.hp = 10;
        const res = app.applyQinDemonHit(999, 120, { aegisDmg: 100, isExecution: true });
        return {
          ok: Boolean(res && res.defeated),
          cutsceneActive: Boolean(app.cutsceneDir?.active),
          inheritance: app.getInheritanceState ? app.getInheritanceState() : null,
        };
      }
      if (name === 'qinmo_force_move') {
        const qSys = app.continent && app.continent.qinDemonBoss;
        if (!qSys || typeof qSys.forceMove !== 'function') return { ok: false, error: 'qinDemonBoss.forceMove unavailable' };
        const ok = qSys.forceMove(payload.move || 'sonic_blades', app.hero, {
          onAudio: (k, o = {}) => app.audio?.play?.(k, { pan: Number.isFinite(o.x) ? app.audioPanAt(o.x) : 0 }),
        });
        return { ok, animState: qSys.boss.animState, castKind: qSys.boss.castKind, phase2: qSys.boss.phase2 };
      }
      if (name === 'enter_cave') {
        if (typeof app.performEnterCave !== 'function') return { ok: false, error: 'performEnterCave unavailable' };
        const caveId = payload.caveId || 'cave_canal_crypt';
        const portalId = payload.portalId || 'canal_west_entry';
        if (payload.freshChiwei) {
          app.worldFacts?.delete?.('boss_chiwei_defeated');
          app.worldFacts?.delete?.('chiwei_spared');
          app.worldFacts?.delete?.('skill_shadow_sense');
          app.worldFacts?.delete?.('cinematic_chiwei_whistle_handoff');
          app.syncHeroSkillsFromFacts?.();
        }
        app.performEnterCave(caveId, portalId);
        if (Number.isFinite(payload.x)) app.hero.x = payload.x;
        if (Number.isFinite(payload.y)) app.hero.y = payload.y;
        app.snapCameraToHero?.();
        return { ok: Boolean(app.worldState.activeCave), caveId: app.worldState.activeCave?.id };
      }
      if (name === 'chiwei_force_move') {
        const caveRt = app.worldState.activeCave;
        const chi = caveRt && (caveRt.enemies || []).find((e) => e && e.archetype === 'chiwei');
        if (!chi) return { ok: false, error: 'Chiwei not in active cave' };
        chi.awake = true;
        chi.alertState = 'combat';
        chi.standDown = false;
        chi.inShadowStealth = false;
        chi.stealthAlpha = 1.0;
        if (payload.phase2) chi.phase2 = true;
        app.boss = chi;
        app.bossHpLag = chi.hp;
        app.fx.titleTimer = 0;
        if (Number.isFinite(payload.x)) chi.x = payload.x;
        if (Number.isFinite(payload.y)) chi.y = payload.y;
        if (app.hero) {
          chi.facing = Math.atan2(app.hero.y - chi.y, app.hero.x - chi.x);
          chi.depthFacing = Math.sin(chi.facing);
          chi.faceSign = Math.cos(chi.facing) >= 0 ? 1 : -1;
        }
        const moveId = payload.move || 'chiwei_crimson_arc';
        startEnemyMove(chi, moveId, { onEffect: app.handleEffect });
        return { ok: true, moveId, phase2: chi.phase2 };
      }
      if (name === 'chiwei_force_stealth') {
        const caveRt = app.worldState.activeCave;
        const chi = caveRt && (caveRt.enemies || []).find((e) => e && e.archetype === 'chiwei');
        if (!chi) return { ok: false, error: 'Chiwei not in active cave' };
        chi.awake = true;
        chi.alertState = 'combat';
        chi.standDown = false;
        app.boss = chi;
        app.bossHpLag = chi.hp;
        const braziers = (caveRt.props || []).filter((p) => p.type === 'canal_brazier');
        const snuffCount = Number.isFinite(payload.snuffCount) ? payload.snuffCount : 2;
        let done = 0;
        for (const br of braziers) {
          if (br.lit && done < snuffCount) {
            br.lit = false;
            done += 1;
            app.handleEffect?.({ type: 'brazier_snuff', x: br.x, y: br.y - 24 });
          }
        }
        chi.inShadowStealth = true;
        chi.shadowTimer = 4.0;
        chi.waterRippleCd = 0;
        if (Number.isFinite(payload.x)) chi.x = payload.x;
        if (Number.isFinite(payload.y)) chi.y = payload.y;
        return { ok: true, inShadowStealth: chi.inShadowStealth, litBraziers: braziers.filter((b) => b.lit).length };
      }
      if (name === 'trigger_chiwei_defeat') {
        const caveRt = app.worldState.activeCave;
        const chi = caveRt && (caveRt.enemies || []).find((e) => e && e.archetype === 'chiwei');
        if (!chi || typeof app.onChiweiDefeated !== 'function') return { ok: false, error: 'Chiwei or onChiweiDefeated unavailable' };
        app.worldFacts?.delete?.('boss_chiwei_defeated');
        app.worldFacts?.delete?.('chiwei_spared');
        app.worldFacts?.delete?.('skill_shadow_sense');
        app.worldFacts?.delete?.('cinematic_chiwei_whistle_handoff');
        app.syncHeroSkillsFromFacts?.();
        chi.combat.activeMove = null;
        chi.activeArc = null;
        chi.inShadowStealth = false;
        chi.stealthAlpha = 1.0;
        app.onChiweiDefeated({ spared: payload.spared !== false, bossRig: chi });
        return {
          ok: true,
          cutsceneActive: Boolean(app.cutsceneDir?.active),
          whistleDropped: Boolean(chi.whistleDropped),
        };
      }
      if (name === 'move_hero_to_whistle') {
        const wr = app.worldState.activeCave && app.worldState.activeCave.whistleRelic;
        if (!wr) return { ok: false, error: 'No whistle relic in cave' };
        app.hero.x = wr.x - 24;
        app.hero.y = wr.y + 4;
        app.hero.facing = 0;
        app.snapCameraToHero?.();
        return { ok: true, x: app.hero.x, y: app.hero.y };
      }
      if (name === 'map_fog_control') {
        const mf = app.mapFog;
        if (!mf) return { ok: false, error: 'mapFog missing' };
        if (payload.reset) {
          mf.reset({ startX: app.hero.x, startY: app.hero.y });
          for (const wb of WATCH_BEACON_SPECS) app.worldFacts.set(wb.factKey, false);
        }
        if (payload.revealAll) mf.revealAll();
        if (typeof payload.lightBeacon === 'string') {
          const res = mf.lightBeacon(payload.lightBeacon);
          if (res.ok && res.spec?.factKey) app.worldFacts.set(res.spec.factKey, true);
        }
        if (typeof payload.mapOpen === 'boolean') {
          app.worldState.mapOpen = payload.mapOpen;
          if (payload.mapOpen) app.worldState.mapPage = 'map';
        }
        return {
          ok: true,
          exploredPct: Number((mf.getExploredRatio() * 100).toFixed(2)),
          litBeacons: mf.getLitBeaconIds(),
          revealedBasins: mf.getRevealedBasinIds(),
        };
      }
      if (name === 'set_attire') {
        const aid = payload.id || 'attire_wanderer';
        if (!app.heroBuild) return { ok: false, error: 'heroBuild missing' };
        if (payload.unlock !== false) app.heroBuild.unlockAttire(aid, { autoEquip: true });
        else app.heroBuild.equipAttire(aid);
        app.heroBuild.applyStatsToHero(app.hero);
        return {
          ok: true,
          attireId: app.hero.attireId,
          unlockedAttires: app.heroBuild.getUnlockedAttireIds(),
        };
      }
      if (name === 'compendium_control') {
        const c = app.compendium;
        if (!c) return { ok: false, error: 'compendium missing' };
        if (typeof payload.open === 'boolean') {
          c.open = payload.open;
          if (c.open) app.worldState.mapOpen = false;
        }
        if (typeof payload.previewAll === 'boolean') c.previewAll = payload.previewAll;
        if (typeof payload.category === 'string') {
          c.category = payload.category;
          c.selectedIdx = 0;
          c.scrollOffset = 0;
        }
        if (typeof payload.selectId === 'string') {
          selectCompendiumEntryById(c, payload.selectId);
        }
        if (typeof payload.zoomIdx === 'number') c.zoomIdx = payload.zoomIdx;
        if (typeof payload.backdropIdx === 'number') c.backdropIdx = payload.backdropIdx;
        if (typeof payload.poseIdx === 'number') c.poseIdx = payload.poseIdx;
        if (typeof payload.faceSign === 'number') c.faceSign = payload.faceSign;
        if (typeof payload.paused === 'boolean') c.paused = payload.paused;
        return { ok: true, activeId: getActiveCompendiumEntry(c)?.id || null, open: c.open };
      }
      if (name === 'yantuo_force_move') {
        const yt = (app.enemies || []).find((e) => e && e.archetype === 'yantuo');
        if (!yt) return { ok: false, error: 'Yantuo not found' };
        yt.awake = true;
        yt.alertState = 'combat';
        yt.standDown = false;
        yt.yielded = false;
        yt.weaponGrounded = false;
        app.boss = yt;
        app.bossHpLag = yt.hp;
        app.fx.titleTimer = 0;
        if (payload.resetShield) {
          yt.shieldIntact = true;
          yt.shieldHp = 4;
          yt.phase2 = false;
          yt.hp = yt.maxHp;
        }
        if (payload.phase2) {
          const newlyP2 = !yt.phase2;
          yt.phase2 = true;
          yt.shieldIntact = false;
          yt.shieldHp = 0;
          yt.bladeLen = 110;
          yt.burnTimer = 0;
          yt.scorchTickTimer = 0;
          yt.scorchedAuraProgress = Math.max(yt.scorchedAuraProgress || 0, 0.90);
          if (typeof payload.hpRatio === 'number') {
            yt.hp = Math.max(10, Math.round(yt.maxHp * payload.hpRatio));
          } else if (newlyP2) {
            yt.hp = Math.min(yt.hp, Math.round(yt.maxHp * 0.46));
          }
          if (payload.resetSummonCd) {
            yt.flameSummonCd = 0;
          }
          if (newlyP2) {
            app.handleEffect?.({ type: 'boss_phase2', x: yt.x, y: yt.y - 108, name: yt.name, archetype: 'yantuo', boss: yt });
            app.handleEffect?.({ type: 'boss_phase_roar_pulse', enemy: yt, x: yt.x, y: yt.y, archetype: 'yantuo' });
          }
        }
        if (app.hero) {
          yt.facing = Math.atan2(app.hero.y - yt.y, app.hero.x - yt.x);
          yt.depthFacing = Math.sin(yt.facing);
          yt.faceSign = Math.cos(yt.facing) >= 0 ? 1 : -1;
        }
        const moveId = payload.move || 'yantuo_bastion_brace';
        startEnemyMove(yt, moveId, { onEffect: app.handleEffect });
        return { ok: true, moveId, phase2: yt.phase2, shieldHp: yt.shieldHp };
      }
      if (name === 'yantuo_stage_sacrifice_soldier') {
        const yt = (app.enemies || []).find((e) => e && e.archetype === 'yantuo');
        const sol = (app.enemies || []).find((e) => e && !e.isBoss && !e.isFlameSkull && e.animState !== 'dead' && !e.hiddenMigrated && Math.hypot(e.x - (yt?.x || 23820), e.y - (yt?.y || 9600)) < 700);
        if (!yt || !sol) return { ok: false, error: 'Yantuo or nearby garrison soldier missing' };
        sol.x = yt.x - 105;
        sol.y = yt.y + 38;
        sol.hp = Math.min(sol.hp, payload.hp || 46);
        sol.awake = true;
        sol.alertState = 'combat';
        sol._ytScorchTick = 0.25;
        return { ok: true, soldierId: sol.id, soldierHp: sol.hp };
      }
      if (name === 'yantuo_spawn_bat_bomb') {
        const yt = (app.enemies || []).find((e) => e && e.archetype === 'yantuo');
        if (!yt || !app.hero || !app.stage) return { ok: false, error: 'Yantuo/Hero missing' };
        const bx = app.hero.x + (payload.dx ?? 48);
        const by = app.hero.y + (payload.dy ?? 0);
        app.stage.bombs.push({
          owner: yt,
          team: 'enemy',
          batted: false,
          x: bx,
          y: by,
          z: 24,
          vx: -40,
          vy: 0,
          vz: 40,
          fuse: 1.45,
          maxFuse: 1.45,
        });
        return { ok: true, bombCount: app.stage.bombs.length };
      }
      if (name === 'setup_liuqinglan_duel') {
        command('warp', { region: 'rainforest', x: 43610, y: 29410, facing: 0 });
        const lql = (app.enemies || []).find((e) => e && e.archetype === 'liuqinglan');
        if (!lql) return { ok: false, error: 'Liuqinglan boss rig not found' };
        lql.hiddenMigrated = false;
        lql.dead = false;
        lql.standDown = false;
        lql.yielded = false;
        lql.awake = true;
        lql.alertState = 'combat';
        lql.x = 43800;
        lql.y = 29390;
        lql.faceSign = -1;
        lql.facing = Math.PI;
        if (payload.phase2) {
          lql.phase2 = true;
          lql.hp = Math.round(lql.maxHp * 0.42);
        }
        if (payload.moveId) startEnemyMove(lql, payload.moveId, {});
        app.snapCameraToHero?.();
        return { ok: true, hp: lql.hp, maxHp: lql.maxHp, phase2: Boolean(lql.phase2) };
      }
      if (name === 'defeat_liuqinglan') {
        const lql = (app.enemies || []).find((e) => e && e.archetype === 'liuqinglan');
        if (typeof app.onLiuqinglanDefeated !== 'function') return { ok: false, error: 'onLiuqinglanDefeated unavailable' };
        app.onLiuqinglanDefeated({ spared: Boolean(payload.spared), bossRig: lql || null });
        return { ok: true, defeated: Boolean(app.worldFacts && app.worldFacts.has('boss_liuqinglan_defeated')) };
      }
      if (name === 'trigger_yantuo_defeat') {
        if (typeof app.onYantuoDefeated !== 'function') return { ok: false, error: 'onYantuoDefeated unavailable' };
        const yt = (app.enemies || []).find((e) => e && e.archetype === 'yantuo');
        app.worldFacts?.delete?.('boss_yantuo_defeated');
        app.worldFacts?.delete?.('east_iron_gate_open');
        app.worldFacts?.delete?.('skill_shatter_guard');
        app.worldFacts?.delete?.('cinematic_iron_gate_open');
        app.syncHeroSkillsFromFacts?.();
        if (yt) {
          yt.combat.activeMove = null;
          yt.activeArc = null;
          yt.awake = false;
          yt.alertState = 'routine';
        }
        app.onYantuoDefeated({ spared: payload.spared !== false, bossRig: yt });
        return {
          ok: true,
          cutsceneActive: Boolean(app.cutsceneDir?.active),
          shatterGuardUnlocked: Boolean(app.hero?.skills?.shatterGuard),
        };
      }
      if (name === 'shen_force_move') {
        const shen = (app.enemies || []).find((e) => e && e.archetype === 'shen');
        if (!shen) return { ok: false, error: 'Shen Guhong not found' };
        shen.awake = true;
        shen.alertState = 'combat';
        shen.standDown = false;
        shen.yielded = false;
        shen.weaponGrounded = false;
        shen.swordPlanted = false;
        app.boss = shen;
        app.bossHpLag = shen.hp;
        app.fx.titleTimer = 0;
        // 全程黑白墨化剑境：一境即激活玄墨领域与局部雪风！
        if (app.fx && app.fx.inkDomain) {
          app.fx.inkDomain.active = true;
          app.fx.inkDomain.expanding = false;
          app.fx.inkDomain.dissolving = false;
          app.fx.inkDomain.progress = 1.0;
          app.fx.inkDomain.bossId = 'boss_shen';
          app.fx.inkDomain.label = payload.phase2 ? '断剑白雪' : '霜崖问剑';
          app.fx.inkDomain.originX = shen.x;
          app.fx.inkDomain.originY = shen.y - (shen.terrainZ || 2.5) * 90;
        }
        app.continent?.warmUpDomainStyleAround?.(shen.x, shen.y - (shen.terrainZ || 2.5) * 90, 2);
        app.continent?.registerWeatherZone?.({
          id: 'boss_shen_blizzard',
          x: 24150,
          y: 5450,
          radius: 760,
          fadeRadius: 260,
          weatherId: 'blizzard',
          intensity: payload.phase2 ? 0.56 : 0.28,
          active: true,
        });
        if (payload.phase2 && !shen.phase2) {
          shen.phase2 = true;
          shen.bladeLen = 104;
          shen.hp = Math.min(shen.hp, Math.round(shen.maxHp * 0.48));
          app.handleEffect?.({ type: 'boss_phase2', x: shen.x, y: shen.y - 108, name: shen.name, archetype: 'shen', boss: shen });
        }
        if (payload.galeSurge && app.stage && app.stage.galeState) {
          app.stage.galeState.active = true;
          app.stage.galeState.phase = 'surge';
          app.stage.galeState.strength = 1.0;
          app.stage.galeState.timer = 6.0;
        }
        if (app.hero) {
          shen.facing = Math.atan2(app.hero.y - shen.y, app.hero.x - shen.x);
          shen.depthFacing = Math.sin(shen.facing);
          shen.faceSign = Math.cos(shen.facing) >= 0 ? 1 : -1;
        }
        const moveId = payload.move || 'shen_wind_triad';
        startEnemyMove(shen, moveId, { onEffect: app.handleEffect });
        return { ok: true, moveId, phase2: shen.phase2 };
      }
      if (name === 'trigger_shen_defeat') {
        if (typeof app.onShenDefeated !== 'function') return { ok: false, error: 'onShenDefeated unavailable' };
        const shen = (app.enemies || []).find((e) => e && e.archetype === 'shen');
        app.worldFacts?.delete?.('boss_shen_defeated');
        app.worldFacts?.delete?.('skill_gale_blade');
        app.worldFacts?.delete?.('dropped_cliff_zipline');
        app.worldFacts?.delete?.('shen_ice_wall_shattered');
        app.worldFacts?.delete?.('cinematic_shen_leave_blank');
        const iceW = (app.continent?.props || []).find((p) => p && p.id === 'ns_tomb_ice_wall');
        if (iceW) iceW.hp = 1;
        app.syncHeroSkillsFromFacts?.();
        if (shen) {
          shen.combat.activeMove = null;
          shen.activeArc = null;
          shen.awake = false;
          shen.alertState = 'routine';
        }
        app.onShenDefeated({ spared: payload.spared !== false, bossRig: shen });
        return {
          ok: true,
          cutsceneActive: Boolean(app.cutsceneDir?.active),
          galeBladeUnlocked: Boolean(app.hero?.skills?.galeBlade),
        };
      }
      if (name === 'peixiao_force_move') {
        const pei = (app.enemies || []).find((e) => e && e.archetype === 'general') || (app.boss && app.boss.archetype === 'general' ? app.boss : null);
        if (!pei) return { ok: false, error: 'Pei Xiao not found' };
        pei.awake = true;
        pei.alertState = 'combat';
        pei.standDown = false;
        pei.yielded = false;
        pei.weaponGrounded = false;
        app.boss = pei;
        app.bossHpLag = pei.hp;
        const moveId = payload.move || 'modao_iaido_flash';
        if (payload.phase2) {
          pei.phase2 = true;
          pei.flameBladeTimer = 12.0;
          pei.hp = Math.min(pei.hp, Math.round(pei.maxHp * 0.48));
          app.continent?.registerWeatherZone?.({
            id: 'boss_peixiao_sandstorm',
            x: 13460,
            y: 9600,
            radius: 680,
            fadeRadius: 260,
            weatherId: 'sandstorm',
            intensity: 0.54,
            active: true,
          });
        }
        if (app.hero) {
          pei.facing = Math.atan2(app.hero.y - pei.y, app.hero.x - pei.x);
          pei.depthFacing = Math.sin(pei.facing);
          pei.faceSign = Math.cos(pei.facing) >= 0 ? 1 : -1;
        }
        startEnemyMove(pei, moveId, { onEffect: app.handleEffect });
        return { ok: true, moveId, phase2: pei.phase2, flameBladeTimer: pei.flameBladeTimer };
      }
      if (name === 'trigger_pei_defeat') {
        if (typeof app.onBossDefeated !== 'function') return { ok: false, error: 'onBossDefeated unavailable' };
        app.ui.duelResult = null;
        if (app.stage && app.stage.storyFlags) app.stage.storyFlags.bossDefeated = false;
        app.worldFacts?.delete?.('has_iron_decree');
        app.worldFacts?.delete?.('boss_defeated');
        app.worldFacts?.delete?.('ability_iaido');
        app.worldFacts?.delete?.('iaido_trial_done');
        app.worldFacts?.delete?.('cinematic_great_plateau_open');
        app.syncHeroSkillsFromFacts?.();
        const pei = (app.enemies || []).find((e) => e && e.archetype === 'general');
        if (pei) {
          app.boss = pei;
          pei.combat.activeMove = null;
          pei.activeArc = null;
          pei.glintFlash = null;
          pei.awake = false;
          pei.alertState = 'routine';
          pei.vx = 0;
          pei.vy = 0;
          if (!payload.spared) {
            pei.hp = 0;
            pei.animState = 'dead';
            pei.deathT = 1;
            pei.standDown = true;
            pei.weaponGrounded = true;
          }
        }
        if (app.hero) {
          app.hero.combat.activeMove = null;
          app.hero.activeArc = null;
          app.hero.animState = 'idle';
          app.hero.hp = app.hero.maxHp;
        }
        app.onBossDefeated({ spared: Boolean(payload.spared) });
        return {
          ok: true,
          cutsceneActive: Boolean(app.cutsceneDir?.active),
          bridgeAnimProgress: app.worldState?.bridgeAnimProgress,
          inheritance: app.getInheritanceState ? app.getInheritanceState() : null,
        };
      }
      if (name === 'set_fact') {
        if (!app.worldFacts || !payload.key) return { ok: false, error: 'Missing fact key' };
        app.worldFacts.set(String(payload.key), payload.value !== undefined ? Boolean(payload.value) : true);
        app.syncHeroSkillsFromFacts?.();
        return { ok: true, key: payload.key, value: Boolean(app.worldFacts.has(String(payload.key))) };
      }
      if (name === 'clear_terrain_cache') {
        if (app.continent) {
          app.continent.visualCache?.clear?.(false);
          app.continent.heightCache?.clear?.();
        }
        return { ok: true };
      }
      if (name === 'start_perf_capture') {
        perfLabel = String(payload.label || 'unnamed');
        perfSamples = [];
        perfCapturing = true;
        return { ok: true, label: perfLabel };
      }
      if (name === 'stop_perf_capture') {
        perfCapturing = false;
        const n = perfSamples.length;
        const pct = (sorted, p) => {
          if (!sorted.length) return 0;
          const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
          return sorted[idx];
        };
        const avgOf = (key) => n ? Number((perfSamples.reduce((acc, s) => acc + (s[key] || 0), 0) / n).toFixed(2)) : 0;
        const totalsSorted = perfSamples.map((s) => s.totalMs).sort((a, b) => a - b);
        const rafsSorted = perfSamples.map((s) => s.rafMs).sort((a, b) => a - b);
        const subKeys = ['updateMs', 'terrainBakeMs', 'terrainDrawMs', 'entitiesMs', 'overlayMs'];
        const subsystemsAvg = {};
        const subsystemsP95 = {};
        for (const k of subKeys) {
          subsystemsAvg[k] = avgOf(k);
          const arr = perfSamples.map((s) => s[k] || 0).sort((a, b) => a - b);
          subsystemsP95[k] = Number(pct(arr, 95).toFixed(2));
        }
        const dominantOf = (s) => {
          let bestK = 'terrainDrawMs';
          let bestV = -1;
          for (const k of subKeys) {
            if ((s[k] || 0) > bestV) { bestV = s[k] || 0; bestK = k; }
          }
          return { key: bestK, ms: bestV };
        };
        const topSpikes = perfSamples
          .slice()
          .sort((a, b) => b.totalMs - a.totalMs)
          .slice(0, 5)
          .map((s) => ({ ...s, dominant: dominantOf(s) }));
        const summary = {
          ok: true,
          label: perfLabel,
          frames: n,
          avgMs: avgOf('totalMs'),
          p50Ms: Number(pct(totalsSorted, 50).toFixed(2)),
          p95Ms: Number(pct(totalsSorted, 95).toFixed(2)),
          p99Ms: Number(pct(totalsSorted, 99).toFixed(2)),
          maxMs: Number((totalsSorted[totalsSorted.length - 1] || 0).toFixed(2)),
          rafAvgMs: avgOf('rafMs'),
          rafP95Ms: Number(pct(rafsSorted, 95).toFixed(2)),
          over16Count: perfSamples.filter((s) => s.totalMs > 16.7).length,
          over25Count: perfSamples.filter((s) => s.totalMs > 25.0).length,
          over33Count: perfSamples.filter((s) => s.totalMs > 33.3).length,
          minZoom: n ? Number(Math.min(...perfSamples.map((s) => s.zoom)).toFixed(3)) : 1,
          peakGpuMB: n ? Number(Math.max(...perfSamples.map((s) => s.gpuMB)).toFixed(1)) : 0,
          subsystemsAvg,
          subsystemsP95,
          topSpikes,
          waveform: perfSamples.map((s) => s.totalMs),
          rafWaveform: perfSamples.map((s) => s.rafMs),
        };
        return summary;
      }
      if (name === 'audio_prepare_audit') {
        if (!app.audio || typeof app.audio.unlockForAudit !== 'function') {
          return { ok: false, error: 'Audio audit API unavailable' };
        }
        return app.audio.unlockForAudit();
      }
      if (name === 'audio_clear_log') {
        app.audio?.clearEventLog?.();
        return { ok: true, simTime: app.audio?.getSimTime?.() ?? 0 };
      }
      if (name === 'audio_get_log') {
        return {
          ok: true,
          simTime: app.audio?.getSimTime?.() ?? 0,
          events: app.audio?.getEventLog?.() || [],
        };
      }
      if (name === 'audio_get_diagnostics') {
        if (!app.audio || typeof app.audio.getPoolDiagnostics !== 'function') {
          return { ok: false, error: 'Audio diagnostics unavailable' };
        }
        app.audio.ensureAllBakedForAudit?.();
        return {
          ok: true,
          mix: app.audio.getMixHierarchy(),
          diag: app.audio.getPoolDiagnostics(),
          ambience: app.audio.getAmbienceDiagnostics ? app.audio.getAmbienceDiagnostics() : null,
        };
      }
      if (name === 'audio_probe_effect') {
        if (typeof app.handleEffect !== 'function') return { ok: false, error: 'handleEffect unavailable' };
        const before = (app.audio?.getEventLog?.() || []).length;
        app.handleEffect(payload || {});
        const afterLog = app.audio?.getEventLog?.() || [];
        return {
          ok: true,
          emitted: afterLog.slice(before),
        };
      }
      if (name === 'audio_trigger_play') {
        if (!app.audio || typeof app.audio.play !== 'function') return { ok: false, error: 'audio.play unavailable' };
        const before = (app.audio.getEventLog?.() || []).length;
        app.audio.play(payload.kind, payload.opts || null);
        const afterLog = app.audio.getEventLog?.() || [];
        return {
          ok: true,
          emitted: afterLog.slice(before),
        };
      }
      if (name === 'reset_invariants') {
        resetInvariants();
        return { ok: true };
      }
      return { ok: false, error: `Unknown command: ${name}` };
    } catch (err) {
      runtimeErrors.push({ where: `command:${name}`, message: String(err && err.message ? err.message : err) });
      return { ok: false, error: String(err && err.message ? err.message : err) };
    }
  }

  function step(frames = 1, dtMs = 16.666) {
    active = true;
    const count = Math.max(1, Math.min(600, Math.floor(frames)));
    if (typeof app.stepSingleFrame !== 'function') {
      return { ok: false, error: 'stepSingleFrame not mounted' };
    }
    for (let i = 0; i < count; i++) {
      app.stepSingleFrame(dtMs);
    }
    return { ok: true, frameCount };
  }

  function getInvariants() {
    const hud = inspectHudDom();
    const fish = summarizeFishTrack();
    return {
      ok: violations.length === 0 && runtimeErrors.length === 0 && !hud.hasNaNText,
      violationCount: violations.length,
      violations: violations.slice(),
      runtimeErrors: runtimeErrors.slice(),
      hud,
      fish,
      peakGpuCanvasMB: Number(peakGpuCanvasMB.toFixed(1)),
    };
  }

  const api = {
    contractVersion: '1.0.0',
    gameId: 'ink-lab',
    presets: Object.keys(WARP_PRESETS),
    ready: () => Boolean(app.hero && app.stage && app.continent && frameCount >= 2),
    getState,
    command,
    input,
    step,
    getInvariants,
    resetInvariants,
  };

  if (typeof window !== 'undefined') {
    window.__enableGameTestBridge = () => {
      active = true;
      app.autotestMode = true;
      window.__GAME_TEST__ = api;
      return api;
    };
    if (autoEnabled) {
      window.__GAME_TEST__ = api;
      window.addEventListener('error', (e) => {
        runtimeErrors.push({ where: 'window.error', message: e.message || String(e.error || 'Error') });
      });
      window.addEventListener('unhandledrejection', (e) => {
        runtimeErrors.push({ where: 'unhandledrejection', message: String(e.reason || 'Rejection') });
      });
    }
  }

  app.testBridge = {
    onAfterFrame,
    api,
    isActive: () => active,
  };
  return app.testBridge;
}
