// 《赤沙悬墨》主装配入口（模块化瘦身版：仅负责核心上下文创建、子系统挂载与启动）
import { createBrushBank } from './render/brushEngine.js';
import { createGamepadBridge, loadGameSettings, saveGameSettings } from './core/gameSettings.js';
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
import { installCombatResolver } from './runtime/combatResolver.js';
import { installSessionController } from './runtime/sessionController.js';
import { installFrameLoop } from './runtime/frameLoop.js';

function boot() {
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

  const app = {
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

    worldState: {
      currentRegion: 'plateau',
      visitedRegions: new Set(['plateau']),
      litCampfires: new Set([DEFAULT_CAMPFIRE_ID]),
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
    },
    continent: createContinentWorld({ styleId: 'C' }),
    enemiesById: new Map(),

    saveToastTimer: 0,
    modalState: null,
    sessionDetachedFromSave: false,
    regionBannerCd: 0,

    held: { up: false, down: false, left: false, right: false, shift: false, crouch: false, draw: false, attack: false, guard: false },
    gpCrouchToggled: false,
    pendingDash: false,
    pendingJump: false,
    pendingAttackPressed: false,
    pendingAttackReleased: false,
    pendingGuardPressed: false,
    pendingInteract: false,
    pendingDrink: false,
    pendingThrow: false,
    pendingCycleWeapon: false,
    pendingSelectWeaponId: null,
    pebbleCd: 0,
    prevInCover: false,
    ambienceTimer: 0,
    lastNow: performance.now(),
    fpsSmooth: 60,

    ctrlDashEl,
    ctrlAttackEl,
    ctrlIaidoEl,
  };

  app.applyGameSettingsToEngine = () => {
    app.audio.setVolumes({
      master: app.gameSettings.masterVol,
      sfx: app.gameSettings.sfxVol,
      amb: app.gameSettings.ambVol,
      drum: app.gameSettings.bossDrumVol,
    });
    app.gameSettings = saveGameSettings(app.gameSettings);
  };
  app.applyGameSettingsToEngine();

  app.resize = () => {
    app.dpr = Math.min(window.devicePixelRatio || 1, 2);
    app.viewW = Math.max(640, window.innerWidth);
    app.viewH = Math.max(420, window.innerHeight);
    app.canvas.width = Math.round(app.viewW * app.dpr);
    app.canvas.height = Math.round(app.viewH * app.dpr);
    app.charCanvas.width = app.canvas.width;
    app.charCanvas.height = app.canvas.height;
  };
  app.resize();
  window.addEventListener('resize', app.resize);

  app.syncControlsBar = () => {
    if (!app.hero || !app.hero.abilities) return;
    if (app.ctrlDashEl) app.ctrlDashEl.style.display = app.hero.abilities.dash ? '' : 'none';
    if (app.ctrlAttackEl) {
      app.ctrlAttackEl.innerHTML = app.hero.abilities.heavyCharge
        ? '<kbd>J / 长按</kbd> 连斩 · 崩山斩'
        : '<kbd>J</kbd> 连斩';
    }
    if (app.ctrlIaidoEl) app.ctrlIaidoEl.style.display = app.hero.abilities.iaido ? '' : 'none';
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
      app.hero.abilities.iaido = app.worldFacts.has('ability_iaido') || plateauDone;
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
      app.heroBuild.applyStatsToHero(app.hero);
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
  installCombatResolver(app);
  installSessionController(app);
  installFrameLoop(app);

  // 初始化 32,000 × 19,000 丹霞孤台世界并展开商业水墨标题封面（v4 存档自动迁移归档 v3 旧卷）
  const bootMem = loadOrMigrateSaveV4();
  app.resetSlice(false, { silentTitle: true });
  app.openTitleScreen();
  if (bootMem.status === 'archived_v3' && bootMem.notice) {
    app.showSaveToast(bootMem.notice, 4.6);
  } else if (bootMem.status === 'corrupt') {
    app.showSaveToast('旧存记已损坏，可启新程', 3.2);
  } else if (bootMem.status === 'unsupported_version') {
    app.showSaveToast('存记版本不受支持，可启新程', 3.2);
  } else if (bootMem.status === 'unavailable') {
    app.showSaveToast('浏览器未开放本地存记，本局照常游玩', 3.0);
  }

  app.startLoop();
}

boot();
