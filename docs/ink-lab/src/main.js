import { worldScale, layoutCombatHud } from './core/combatView.js';
// 《赤沙悬墨》主装配入口（模块化瘦身版：仅负责核心上下文创建、子系统挂载与启动）
import { createBrushBank } from './render/brushEngine.js';
import { createGamepadBridge, loadGameSettings, resolvePerfProfile, saveGameSettings } from './core/gameSettings.js';
import { createTouchControls } from './core/touchControls.js';
import { createCrashLogger } from './core/crashLogger.js';
import { createPerfMonitor } from './core/perfMonitor.js';
import { createDuelAudio } from './audio/duelAudio.js';
import { createWorldFacts } from './narrative/worldFacts.js';
import { createHeroBuildState } from './combat/heroBuild.js';
import { DEFAULT_REGION_ID } from './world/worldRegions.js';
import {
  DEFAULT_CAMPFIRE_ID,
  loadOrMigrateSaveV4,
} from './core/saveMemory.js';
import { createInitialBossStates } from './narrative/bossStateMachine.js';
import { CONTINENT_BOUNDS, createContinentWorld } from './world/continentWorld.js';

import { installStoryDirector } from './narrative/storyDirector.js';
import { installVfxSystem } from './render/vfxSystem.js';
import { installProgressionFlow } from './runtime/progressionFlow.js';
import { installHudAndModals } from './render/hudAndModals.js';
import { createStartupIntro } from './render/startupIntro.js';
import { createCompendiumController } from './render/compendiumOverlay.js';
import { createMapFogState } from './world/mapFogSystem.js';
import { installCombatResolver } from './runtime/combatResolver.js';
import { installSessionController } from './runtime/sessionController.js';
import { installAbilityInheritance } from './runtime/abilityInheritance.js';
import { installFrameLoop } from './runtime/frameLoop.js';

function boot() {
  const crashLogger = createCrashLogger();
  const canvas = document.getElementById('stage-canvas');
  const ctx = canvas.getContext('2d');
  const bank = createBrushBank();
  const audio = createDuelAudio();
  const gamepad = createGamepadBridge();
  const paperPattern = ctx.createPattern(bank.paper, 'repeat');
  const toothPattern = ctx.createPattern(bank.inkTooth, 'repeat');
  const charCanvas = document.createElement('canvas');
  const charCtx = charCanvas.getContext('2d');

  const ctrlDashEl = document.getElementById('ctrl-dash');
  const ctrlAttackEl = document.getElementById('ctrl-attack');
  const ctrlIaidoEl = document.getElementById('ctrl-iaido');
  const ctrlBlinkEl = document.getElementById('ctrl-blink');

  const app = {
    crashLogger,
    canvas,
    ctx,
    bank,
    audio,
    gameSettings: loadGameSettings(),
    gamepad,
    paperPattern,
    toothPattern,
    charCanvas,
    charCtx,
    viewW: 1280,
    viewH: 720,
    dpr: 1,

    ui: {
      zoom: 1.05,
      timeScale: 1.0,
      paused: false,
      onTitleScreen: true,
      aiMode: 'duel',
      renderStyle: 'ink',
      duelResult: null,
    },

    stage: null,
    hero: null,
    enemies: [],
    boss: null,
    lockedTarget: null,
    scenicRest: { active: false, vista: null, blend: 0, elapsed: 0 },
    raiderSoldier: null,
    spearSoldier: null,
    archerSoldier: null,
    hubBossRef: null,

    camX: 420,
    camY: 472,
    heroHpLag: 100,
    bossHpLag: 240,
    activeLore: null,
    globalStoryFlags: null,
    worldFacts: createWorldFacts(),
    heroBuild: createHeroBuildState(),
    mapFog: createMapFogState(),

    worldState: {
      currentRegion: 'plateau',
      visitedRegions: new Set(['plateau']),
      litCampfires: new Set([DEFAULT_CAMPFIRE_ID]),
      discoveredCompendium: new Set(['foe_hero']),
      bossStates: createInitialBossStates(),
      overlookState: null,
      regionCache: {},
      savedRegionStates: {},
      activeCave: null,
      mapOpen: false,
      mapPage: 'map',
      activeStampType: 'puzzle',
      transition: null,
      exitCooldown: 0,
      lastRestPointId: DEFAULT_CAMPFIRE_ID,
      deathModalTimer: 0,
      endingModalTimer: 0,
      pendingEnding: null,
      bridgeAnimProgress: 1,
      ironGateAnimProgress: 1,
    },
    continent: createContinentWorld({ styleId: 'C' }),
    enemiesById: new Map(),

    saveToastTimer: 0,
    modalState: null,
    compendium: createCompendiumController(),
    sessionDetachedFromSave: false,
    regionBannerCd: 0,

    held: { up: false, down: false, left: false, right: false, shift: false, crouch: false, draw: false, attack: false, guard: false },
    gpCrouchToggled: false,
    pendingDash: false,
    pendingShadowBlink: false,
    pendingJump: false,
    pendingAttackPressed: false,
    pendingAttackReleased: false,
    pendingGuardPressed: false,
    pendingInteract: false,
    pendingDrink: false,
    pendingThrow: false,
    pendingCycleWeapon: false,
    pendingSelectWeaponId: null,
    pendingLockToggle: false,
    pendingLockCycle: false,
    pebbleCd: 0,
    prevInCover: false,
    ambienceTimer: 0,
    lastNow: performance.now(),
    fpsSmooth: 60,

    ctrlDashEl,
    ctrlAttackEl,
    ctrlIaidoEl,
    ctrlBlinkEl,
  };

  app.getPerfProfile = () => {
    const isTouch = app.touchControls?.isEnabled?.() ?? Boolean(window.matchMedia?.('(pointer: coarse)').matches);
    const vw = app.viewW || (typeof window !== 'undefined' ? window.innerWidth : 1280) || 1280;
    const vh = app.viewH || (typeof window !== 'undefined' ? window.innerHeight : 720) || 720;
    return resolvePerfProfile(app.gameSettings?.perfMode || 'auto', {
      isTouch,
      vw,
      vh,
    });
  };

  app.applyGameSettingsToEngine = () => {
    app.audio.setVolumes({
      master: app.gameSettings.masterVol,
      sfx: app.gameSettings.sfxVol,
      amb: app.gameSettings.ambVol,
      drum: app.gameSettings.bossDrumVol,
    });
    app.gameSettings = saveGameSettings(app.gameSettings);
    app.perfProfile = app.getPerfProfile();
    if (typeof app.resize === 'function') app.resize();
  };
  app.applyGameSettingsToEngine();

  app.resize = () => {
    const rect = app.canvas.getBoundingClientRect ? app.canvas.getBoundingClientRect() : null;
    const cssW = (rect && rect.width > 1) ? rect.width : (window.innerWidth || 1280);
    const cssH = (rect && rect.height > 1) ? rect.height : (window.innerHeight || 720);
    // 严格 1:1 匹配真实视口像素，彻底消除手机横屏（360~390px）强制 420px 压扁导致的文字/舆图拉伸与热区偏移！
    app.viewW = Math.max(1, Math.round(cssW));
    app.viewH = Math.max(1, Math.round(cssH));
    const prof = app.getPerfProfile();
    app.perfProfile = prof;
    const style = getComputedStyle(document.documentElement);
    const inset = side => parseFloat(style.getPropertyValue('--safe-' + side)) || 0;
    const slot = layoutCombatHud(app.viewW, app.viewH, app.touchControls?.isEnabled?.(), {
      left: inset('left'), right: inset('right'), top: inset('top'),
    });
    app._hudSlot = slot;
    const css = document.documentElement.style;
    css.setProperty('--hero-width', slot.heroWidth + 'px');
    css.setProperty('--boss-x', slot.center + 'px');
    css.setProperty('--boss-y', slot.y + 'px');
    css.setProperty('--boss-width', slot.barWidth + 'px');
    app.viewScale = worldScale(app.viewW, app.viewH);
    const budget = Math.sqrt(3200000 / (app.viewW * app.viewH));
    app.dpr = Number(Math.min(window.devicePixelRatio || 1, prof.maxDpr || 2, Math.max(1, budget)).toFixed(2));
    const width = Math.round(app.viewW * app.dpr), height = Math.round(app.viewH * app.dpr);
    if (app.canvas.width !== width || app.canvas.height !== height) {
      app.canvas.width = app.charCanvas.width = width;
      app.canvas.height = app.charCanvas.height = height;
      app._fitZoom = app._lastEffZoom = 0;
      app._viewX = app._viewY = null;
    }
  };
  app.resize();
  window.addEventListener('resize', app.resize);
  window.addEventListener('orientationchange', () => {
    app.resize();
    setTimeout(app.resize, 160);
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', app.resize);
  }

  app.syncControlsBar = () => {
    if (!app.hero || !app.hero.abilities) return;
    if (app.ctrlDashEl) app.ctrlDashEl.style.display = app.hero.abilities.dash ? '' : 'none';
    if (app.ctrlAttackEl) {
      app.ctrlAttackEl.innerHTML = app.hero.abilities.heavyCharge
        ? '<kbd>J / 长按</kbd> 连斩 · 崩山斩'
        : '<kbd>J</kbd> 连斩';
    }
    if (app.ctrlIaidoEl) app.ctrlIaidoEl.style.display = app.hero.abilities.iaido ? '' : 'none';
    if (app.ctrlBlinkEl) app.ctrlBlinkEl.style.display = app.hero.abilities.shadowBlink ? '' : 'none';
  };

  app.isGreatPlateauUnlocked = () => (
    app.worldFacts.has('has_iron_decree')
    || app.worldFacts.has('boss_defeated')
    || app.worldFacts.has('boss_spared')
  );

  app.syncHeroSkillsFromFacts = () => {
    if (!app.hero || !app.hero.skills) return;
    if (app.hero.abilities) {
      const plateauDone = app.isGreatPlateauUnlocked();
      app.hero.abilities.dash = app.worldFacts.has('ability_dash') || plateauDone;
      app.hero.abilities.heavyCharge = app.worldFacts.has('trial_heavy_cleave') || plateauDone;
      app.hero.abilities.iaido = app.worldFacts.has('ability_iaido') || (plateauDone && !app.cutsceneDir?.active);
      app.hero.abilities.shadowBlink = app.worldFacts.has('ability_shadow_blink') || app.worldFacts.has('boss_qinmo_defeated');
    }
    app.hero.skills.echoIaido = app.worldFacts.has('scar_echo_iaido');
    app.hero.skills.doubleBlink = app.worldFacts.has('scar_double_blink');
    app.hero.skills.parryEmber = app.worldFacts.has('scar_parry_ember');
    app.hero.skills.ironBreaker = app.worldFacts.has('scar_iron_breaker');
    app.hero.skills.whetstone = app.worldFacts.has('laochen_pass_given');
    app.hero.skills.shadowSense = app.worldFacts.has('skill_shadow_sense');
    app.hero.skills.galeBlade = app.worldFacts.has('skill_gale_blade');
    app.hero.skills.shatterGuard = app.worldFacts.has('skill_shatter_guard');
    if (app.heroBuild) {
      if (app.worldFacts.has('boss_defeated') || app.worldFacts.has('scar_parry_ember')) app.heroBuild.unlockInscription('guard_thunder');
      if (app.worldFacts.has('boss_shen_defeated')) {
        app.heroBuild.unlockInscription('guard_frost');
        app.heroBuild.unlockInscription('tassel_gale');
      }
      if (app.worldFacts.has('boss_yantuo_defeated')) app.heroBuild.unlockInscription('tassel_ember');
      if (app.worldFacts.has('boss_chiwei_defeated')) app.heroBuild.unlockInscription('clasp_mist');
      if (app.worldFacts.has('scar_echo_iaido') || app.worldFacts.has('unlock_clasp_iaido')) app.heroBuild.unlockInscription('clasp_iaido');
      if (app.continent && Array.isArray(app.continent.strongholds) && typeof app.heroBuild.syncLiberationMilestones === 'function') {
        const clearedCnt = app.continent.strongholds.filter(
          (s) => s.aftermath?.clearFact && app.worldFacts.has(s.aftermath.clearFact),
        ).length;
        app.heroBuild.syncLiberationMilestones(clearedCnt, app.hero);
      } else {
        app.heroBuild.applyStatsToHero(app.hero);
      }
    }
    app.syncControlsBar();
  };

  app.syncFactsFromWorld = () => {
    const sf = app.globalStoryFlags;
    if (sf) {
      app.worldFacts.set('talked_tea_npc', Boolean(sf.talkedTeaNpc));
      app.worldFacts.set('tea_gifted', Boolean(sf.teaGifted));
      app.worldFacts.set('read_bounty', Boolean(sf.readBounty));
      app.worldFacts.set('used_side_path', Boolean(sf.usedSidePath));
      app.worldFacts.set('reached_main_node', Boolean(sf.reachedMainNode));
      app.worldFacts.set('boss_defeated', Boolean(sf.bossDefeated));
      app.worldFacts.set('afterlight_lit', Boolean(sf.afterlightLit));
    }
    const hub = app.worldState.regionCache[DEFAULT_REGION_ID];
    if (hub) {
      if (hub.raiderSoldier) app.worldFacts.set('guard_raider_alive', hub.raiderSoldier.animState !== 'dead');
      if (hub.spearSoldier) app.worldFacts.set('guard_spearman_alive', hub.spearSoldier.animState !== 'dead');
      if (hub.archerSoldier) app.worldFacts.set('guard_archer_alive', hub.archerSoldier.animState !== 'dead');
    }
    app.syncHeroSkillsFromFacts();
  };

  app.curBounds = () => {
    if (app.worldState.activeCave) return app.worldState.activeCave.bounds;
    return CONTINENT_BOUNDS;
  };

  // 严格按单向依赖挂载各业务子系统
  installStoryDirector(app);
  installVfxSystem(app);
  installProgressionFlow(app);
  installHudAndModals(app);
  installAbilityInheritance(app);
  installCombatResolver(app);
  installSessionController(app);
  installFrameLoop(app);
  app.perfMonitor = createPerfMonitor(app);

  // 移动端宋元水墨多点触控系统（自动识别触屏设备；PC 零侵入）
  app.touchControls = createTouchControls(app);
  app.perfProfile = app.getPerfProfile();
  app.resize();

  // 宋元水墨序幕，按 Enter、Space、Esc、E 或点击跳过。
  app.startupIntro = createStartupIntro({
    overlayEl: document.getElementById('startup-intro-overlay'),
    canvasEl: document.getElementById('startup-intro-canvas'),
    skipBtnEl: document.getElementById('startup-intro-skip'),
    soundBtnEl: document.getElementById('startup-intro-sound'),
    audio: app.audio,
    bank: app.bank,
    onComplete: () => {
      if (app.ui.onTitleScreen) app.openTitleScreen();
    },
  });

  // 初始化 56,000 × 35,000 连续水墨大陆并展开 10s 开篇过场 + 初始化主菜单（v4 存档自动迁移归档 v3 旧卷）
  const bootMem = loadOrMigrateSaveV4();
  app.resetSlice(false, { silentTitle: true });
  app.openTitleScreen(bootMem);
  if (!app.skipStartupIntro && app.startupIntro) {
    app.startupIntro.start({ reset: true });
  }
  if (bootMem.status === 'archived_v3' && bootMem.notice) {
    app.showSaveToast(bootMem.notice, 4.6);
  } else if (bootMem.status === 'unavailable') {
    app.showSaveToast('浏览器未开放本地存记，本局照常游玩', 3.0);
  }

  crashLogger.setTelemetryProvider(() => ({
    region: app.worldState ? app.worldState.currentRegion : 'unknown',
    inCave: Boolean(app.worldState && app.worldState.activeCave),
    heroPos: app.hero ? [Math.round(app.hero.x), Math.round(app.hero.y), Number((app.hero.terrainZ || 0).toFixed(2))] : null,
    fps: Math.round(app.fpsSmooth || 0),
    activeEnemies: app.enemies ? app.enemies.length : 0,
    mem: app.continent && app.continent.getMemoryStats ? app.continent.getMemoryStats() : null,
  }));
  crashLogger.installGlobalHandlers(() => {
    if (app.continent && app.continent.disposeResources) {
      app.continent.disposeResources();
    }
  }, {
    shouldConfirmClose: () => Boolean(app.ui && !app.ui.onTitleScreen && !app.skipClosePrompt),
  });
  crashLogger.recordHeartbeat();
  if (crashLogger.getSummary().detectedPreviousHardCrash) {
    setTimeout(() => {
      app.showSaveToast?.('检测到上次游玩异常闪退 · 可在暂歇菜单一键导出诊断日志', 4.8);
    }, 900);
  }

  app.startLoop();
}

boot();
