// main.js — v1.0 全端丝滑手势调度器（桌面鼠标/精密触控板双指缩放平移 + 移动端多指捏合/单指漫游切换 + 无字水彩奇观手账）
(function (global) {
  'use strict';

  const {
    ValleyAudio,
    ValleySim,
    ValleyCamera,
    VillageLife,
    EcologyChain,
    NightAtmosphere,
    AlpineHydrology,
    EasternEcology,
    AtmosphericWonders,
    SeasonalEcosystem,
    WesternOcean,
    ClimateAdaptation,
    ValleyFinaleAndLandmarks,
    WonderJournal,
    IntroSequence,
    ValleyRenderer,
    StageViewport,
    PostcardExporter,
  } = global.WeatherValley;

  const canvas = document.getElementById('valleyCanvas');
  const hudTopRight = document.getElementById('hudTopRight');
  const btnHudMore = document.getElementById('btnHudMore');
  const iconHudMoreOpen = document.getElementById('iconHudMoreOpen');
  const iconHudMoreClose = document.getElementById('iconHudMoreClose');
  const btnHandMode = document.getElementById('btnHandMode');
  const iconWeatherMode = document.getElementById('iconWeatherMode');
  const iconPanMode = document.getElementById('iconPanMode');
  const btnMusic = document.getElementById('btnMusic');
  const iconMusicOn = document.getElementById('iconMusicOn');
  const iconMusicOff = document.getElementById('iconMusicOff');
  const btnAudio = document.getElementById('btnAudio');
  const iconAudioOn = document.getElementById('iconAudioOn');
  const iconAudioOff = document.getElementById('iconAudioOff');
  const btnDayNight = document.getElementById('btnDayNight');
  const iconSunMode = document.getElementById('iconSunMode');
  const iconMoonMode = document.getElementById('iconMoonMode');
  const btnJournal = document.getElementById('btnJournal');
  const journalBadge = document.getElementById('journalBadge');
  const journalOverlay = document.getElementById('journalOverlay');
  const journalDots = document.getElementById('journalDots');
  const stampGrid = document.getElementById('stampGrid');
  const btnJournalPage = document.getElementById('btnJournalPage');
  const journalBonusBadge = document.getElementById('journalBonusBadge');
  const btnLanternFinale = document.getElementById('btnLanternFinale');
  const btnJournalClear = document.getElementById('btnJournalClear');
  const btnJournalClose = document.getElementById('btnJournalClose');
  const btnPostcard = document.getElementById('btnPostcard');
  const postcardOverlay = document.getElementById('postcardOverlay');
  const postcardStage = document.getElementById('postcardStage');
  const btnPostcardDownload = document.getElementById('btnPostcardDownload');
  const btnPostcardClose = document.getElementById('btnPostcardClose');
  const btnReset = document.getElementById('btnReset');
  const btnZoomIn = document.getElementById('btnZoomIn');
  const btnZoomOut = document.getElementById('btnZoomOut');
  const btnCamReset = document.getElementById('btnCamReset');
  const btnAlpineView = document.getElementById('btnAlpineView');
  const btnCinemaTour = document.getElementById('btnCinemaTour');
  const btnSeason = document.getElementById('btnSeason');
  const seasonPill = btnSeason.parentElement;
  const seasonIcons = [
    document.getElementById('iconSeasonSpring'),
    document.getElementById('iconSeasonSummer'),
    document.getElementById('iconSeasonAutumn'),
    document.getElementById('iconSeasonWinter'),
  ];
  const gestureHint = document.getElementById('gestureHint');
  const titleOverlay = document.getElementById('titleOverlay');
  const btnMenuContinue = document.getElementById('btnMenuContinue');
  const menuSaveMeta = document.getElementById('menuSaveMeta');
  const btnMenuStart = document.getElementById('btnMenuStart');
  const menuStartLabel = document.getElementById('menuStartLabel');
  const btnMenuCinema = document.getElementById('btnMenuCinema');
  const btnSkipIntro = document.getElementById('btnSkipIntro');
  const btnMenuDayNight = document.getElementById('btnMenuDayNight');
  const menuIconSun = document.getElementById('menuIconSun');
  const menuIconMoon = document.getElementById('menuIconMoon');
  const btnMenuMusic = document.getElementById('btnMenuMusic');
  const menuIconMusicOn = document.getElementById('menuIconMusicOn');
  const menuIconMusicOff = document.getElementById('menuIconMusicOff');
  const btnMenuAudio = document.getElementById('btnMenuAudio');
  const menuIconAudioOn = document.getElementById('menuIconAudioOn');
  const menuIconAudioOff = document.getElementById('menuIconAudioOff');
  const btnReplayIntro = document.getElementById('btnReplayIntro');
  const menuSeasonButtons = Array.from(document.querySelectorAll('.menu-chip-btn[data-season]'));

  const audio = new ValleyAudio();
  const sim = new ValleySim(audio);
  const initVp = StageViewport ? StageViewport.sync() : { stageW: window.innerWidth, stageH: window.innerHeight, forceLandscape: false };
  const mapPointer = (clientX, clientY) => (
    StageViewport ? StageViewport.mapClientToStage(clientX, clientY, canvas) : { x: clientX, y: clientY }
  );
  const camera = new ValleyCamera(sim.w, sim.h, initVp.stageW, initVp.stageH);
  const villageLife = new VillageLife(sim);
  const alpine = new AlpineHydrology(sim);
  const ecology = new EcologyChain(sim, villageLife);
  ecology.setAlpine(alpine);
  villageLife.setEcology(ecology);
  const eastern = new EasternEcology(sim, villageLife, alpine, ecology);
  const wonders = new AtmosphericWonders(sim, villageLife, alpine, ecology);
  alpine.setWonders(wonders);
  const finale = new ValleyFinaleAndLandmarks(sim, villageLife, ecology, alpine, eastern, wonders);
  const nightAtmos = new NightAtmosphere(sim, villageLife, ecology, eastern, wonders, alpine);
  const journal = new WonderJournal(sim, villageLife, ecology, alpine, nightAtmos, eastern, wonders, finale);
  finale.setJournal(journal);
  const renderer = new ValleyRenderer(canvas, sim, camera, villageLife, ecology, nightAtmos, alpine, journal, eastern, wonders, finale, null);
  const seasonal = new SeasonalEcosystem(sim, villageLife, ecology, alpine, wonders, renderer.backdrop);
  const westernOcean = new WesternOcean(sim, ecology, seasonal, renderer.backdrop);
  westernOcean.setVillage(villageLife);
  const climate = new ClimateAdaptation(sim, villageLife, ecology, alpine, wonders, finale);
  sim.setClimate(climate);
  sim.setSeasonal(seasonal);
  journal.setClimate(climate);
  journal.setBackdrop(renderer.backdrop);
  renderer.seasonal = seasonal;
  renderer.westernOcean = westernOcean;
  renderer.climate = climate;
  villageLife.setSeasonal(seasonal);
  finale.setSeasonal(seasonal);
  const postcardExporter = new PostcardExporter(renderer, sim, journal, wonders, finale);
  const introSequence = new IntroSequence(sim, camera, renderer.backdrop);
  renderer.introSequence = introSequence;
  renderer.hudAlpha = 0;

  // ==================== v1.7.5 轻盈本地持久化（村落演进 / 四维气候记忆 / 避雷铜针 / 季节昼夜 / 音量偏好） ====================
  const WORLD_STATE_KEY = 'weather_valley_v1_state';
  const PREFS_KEY = 'weather_valley_v1_prefs';
  let saveAccum = 0;

  const safeStore = (global.WeatherValley && global.WeatherValley.safeStorage) || {
    getItem(k) { try { return window.localStorage ? window.localStorage.getItem(k) : null; } catch (e) { return null; } },
    setItem(k, v) { try { if (window.localStorage) window.localStorage.setItem(k, v); } catch (e) {} },
    removeItem(k) { try { if (window.localStorage) window.localStorage.removeItem(k); } catch (e) {} },
  };

  function savePrefs() {
    try {
      safeStore.setItem(
        PREFS_KEY,
        JSON.stringify({
          musicEnabled: !!audio.musicEnabled,
          muted: !!audio.muted,
        })
      );
    } catch (e) {}
  }

  function loadPrefs() {
    try {
      const raw = safeStore.getItem(PREFS_KEY);
      if (!raw) return;
      const prefs = JSON.parse(raw);
      if (prefs && typeof prefs.musicEnabled === 'boolean') {
        audio.setMusicEnabled(prefs.musicEnabled);
        btnMusic.classList.toggle('active', prefs.musicEnabled);
        iconMusicOn.style.display = prefs.musicEnabled ? 'block' : 'none';
        iconMusicOff.style.display = prefs.musicEnabled ? 'none' : 'block';
      }
      if (prefs && typeof prefs.muted === 'boolean') {
        audio.setMuted(prefs.muted);
        iconAudioOn.style.display = prefs.muted ? 'none' : 'block';
        iconAudioOff.style.display = prefs.muted ? 'block' : 'none';
      }
    } catch (e) {}
  }

  function saveWorldState() {
    try {
      const payload = {
        v: 1,
        village: villageLife.exportState(),
        climate: climate.exportState(),
        season: Math.round(wonders.season * 1000) / 1000,
        seasonCycle: wonders.exportSeasonCycleState ? wonders.exportSeasonCycleState() : null,
        isNight: !!sim.isNight,
        creekLevel: Math.round(ecology.creekLevel * 1000) / 1000,
        snowpack: Math.round(alpine.snowpack * 1000) / 1000,
        lakeLevel: Math.round(alpine.lakeLevel * 1000) / 1000,
        iceCover: Math.round(alpine.iceCover * 1000) / 1000,
      };
      safeStore.setItem(WORLD_STATE_KEY, JSON.stringify(payload));
    } catch (e) {}
  }

  function clearWorldState() {
    try {
      safeStore.removeItem(WORLD_STATE_KEY);
    } catch (e) {}
  }

  function loadWorldState() {
    try {
      const raw = safeStore.getItem(WORLD_STATE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (!data || data.v !== 1) return;

      if (data.village) villageLife.importState(data.village);
      if (data.climate) climate.importState(data.climate);
      if (typeof data.season === 'number' && isFinite(data.season)) {
        wonders.season = ((data.season % 4) + 4) % 4;
        sim.season = wonders.season;
      }
      if (data.seasonCycle && wonders.importSeasonCycleState) {
        wonders.importSeasonCycleState(data.seasonCycle);
      }
      if (typeof data.creekLevel === 'number') {
        ecology.creekLevel = Math.max(0.14, Math.min(1, data.creekLevel));
      }
      if (typeof data.snowpack === 'number') {
        alpine.snowpack = Math.max(0.18, Math.min(1, data.snowpack));
      }
      if (typeof data.lakeLevel === 'number') {
        alpine.lakeLevel = Math.max(0.22, Math.min(1, data.lakeLevel));
      }
      if (typeof data.iceCover === 'number') {
        alpine.iceCover = Math.max(0, Math.min(1, data.iceCover));
      }
      if (data.isNight) {
        sim.isNight = true;
        sim.nightFactor = 1.0;
        sim.sun.y = 780;
        sim.moon.x = 1120;
        sim.moon.y = 195;
      }
    } catch (e) {}
  }

  loadPrefs();
  loadWorldState();

  const keys = {
    left: false,
    right: false,
    up: false,
    down: false,
    space: false,
  };

  // 单指模式：false = 天气神明手势（默认），true = 单指漫游长卷（移动端/平板单手浏览利器）
  let handPanMode = false;
  let journalOpen = false;
  let journalPage = 0; // 0=16枚主图鉴(4×4), 1=8枚珍藏副页(4×2)
  let postcardOpen = false;
  let bookmarkOpen = false;
  let inspirationOpen = false;
  let hasEnteredValley = false;

  function hasSavedWorldState() {
    try {
      return !!safeStore.getItem(WORLD_STATE_KEY);
    } catch (e) {
      return false;
    }
  }

  function syncMenuControls() {
    const showContinue = hasEnteredValley || hasSavedWorldState();
    if (btnMenuContinue) {
      btnMenuContinue.style.display = showContinue ? 'inline-flex' : 'none';
    }
    if (menuSaveMeta) {
      menuSaveMeta.textContent = `${journal.getUnlockedCount()} / ${journal.defs.length}`;
    }
    if (btnMenuStart && menuStartLabel) {
      menuStartLabel.textContent = showContinue ? '新启一卷' : '踏入山谷';
      btnMenuStart.classList.toggle('primary', !showContinue);
    }
    const curS = seasonal.getSeasonIndex();
    for (let i = 0; i < menuSeasonButtons.length; i++) {
      menuSeasonButtons[i].classList.toggle('active', Number(menuSeasonButtons[i].dataset.season) === curS);
    }
    if (menuIconSun && menuIconMoon) {
      menuIconSun.style.display = sim.isNight ? 'block' : 'none';
      menuIconMoon.style.display = sim.isNight ? 'none' : 'block';
    }
    if (btnMenuMusic && menuIconMusicOn && menuIconMusicOff) {
      btnMenuMusic.classList.toggle('active', !!audio.musicEnabled);
      menuIconMusicOn.style.display = audio.musicEnabled ? 'block' : 'none';
      menuIconMusicOff.style.display = audio.musicEnabled ? 'none' : 'block';
    }
    if (menuIconAudioOn && menuIconAudioOff) {
      menuIconAudioOn.style.display = audio.muted ? 'none' : 'block';
      menuIconAudioOff.style.display = audio.muted ? 'block' : 'none';
    }
    document.body.classList.toggle('menu-night', sim.nightFactor > 0.45);
  }

  function applyMenuSeasonPreview(targetIdx) {
    const idx = ((targetIdx | 0) % 4 + 4) % 4;
    const targets = [0.42, 1.45, 2.40, 3.42];
    if (wonders.setSeasonManual) wonders.setSeasonManual(targets[idx]);
    else wonders.season = targets[idx];
    sim.season = wonders.season;
    if (idx === 0) {
      if (!sim.isNight && sim.sun.y < 210) sim.sun.y = 245;
      if (sim.isNight && sim.moon.y < 190) sim.moon.y = 215;
      if (climate && climate.onSeasonWarmup) climate.onSeasonWarmup(0.55);
    } else if (idx === 1) {
      if (!sim.isNight) sim.sun.y = Math.max(265, Math.min(340, sim.sun.y));
      if (sim.isNight && sim.moon.y < 210) sim.moon.y = 235;
      if (climate && climate.onSeasonWarmup) climate.onSeasonWarmup(0.85);
    } else if (idx === 2) {
      if (!sim.isNight) sim.sun.y = Math.max(215, Math.min(305, sim.sun.y));
      if (sim.isNight && sim.moon.y < 185) sim.moon.y = 205;
      if (climate && climate.onSeasonWarmup) climate.onSeasonWarmup(0.60);
    } else if (idx === 3) {
      if (!sim.isNight) sim.sun.y = Math.min(sim.sun.y, 132);
      else sim.moon.y = Math.min(sim.moon.y, 115);
      seasonal.valleySnow = Math.max(seasonal.valleySnow, 0.36);
      sim.groundSnow = Math.max(sim.groundSnow, 0.32);
    }
    if (audio.playWishChime) audio.playWishChime();
    syncMenuControls();
  }

  introSequence.onStageChange = (stage) => {
    if (!titleOverlay) return;
    titleOverlay.classList.remove('stage-sketch', 'stage-title', 'stage-menu', 'stage-entering', 'stage-done');
    titleOverlay.classList.add(`stage-${stage}`);
    titleOverlay.setAttribute('aria-hidden', stage === 'done' ? 'true' : 'false');
    if (stage === 'done') {
      wakeMobileHud(true);
    } else if (document.body) {
      document.body.classList.remove('hud-idle');
    }
    const inIntroOrMenu = stage === 'sketch' || stage === 'title' || stage === 'menu';
    document.body.classList.toggle('intro-active', inIntroOrMenu);
    if (stage === 'menu') {
      syncMenuControls();
    }
  };

  introSequence.onEnterComplete = (mode) => {
    hasEnteredValley = true;
    document.body.classList.remove('intro-active', 'menu-night');
    if (mode === 'cinema') {
      setCinemaTour(true);
    }
  };

  function enterFromMenu(mode = 'play', freshReset = false) {
    audio.ensureInit();
    if (freshReset) {
      resetWholeValley(true);
      introSequence.openedFromGameplay = false;
    }
    if (audio.playMenuEnterChord) audio.playMenuEnterChord();
    introSequence.beginEnter(mode);
  }

  if (btnMenuContinue) {
    btnMenuContinue.addEventListener('click', () => enterFromMenu('play', false));
  }
  if (btnMenuStart) {
    btnMenuStart.addEventListener('click', () => {
      const isFreshReset = hasEnteredValley || hasSavedWorldState();
      enterFromMenu('play', isFreshReset);
    });
  }
  if (btnMenuCinema) {
    btnMenuCinema.addEventListener('click', () => enterFromMenu('cinema', false));
  }
  if (btnSkipIntro) {
    btnSkipIntro.addEventListener('click', (e) => {
      e.stopPropagation();
      audio.ensureInit();
      introSequence.skipToMenu();
    });
  }
  if (titleOverlay) {
    titleOverlay.addEventListener('click', (e) => {
      if (introSequence.state === 'intro' && e.target === titleOverlay) {
        audio.ensureInit();
        introSequence.skipToMenu();
      }
    });
  }
  for (let i = 0; i < menuSeasonButtons.length; i++) {
    menuSeasonButtons[i].addEventListener('click', () => {
      audio.ensureInit();
      applyMenuSeasonPreview(Number(menuSeasonButtons[i].dataset.season));
    });
  }
  if (btnMenuDayNight) {
    btnMenuDayNight.addEventListener('click', () => {
      audio.ensureInit();
      sim.toggleDayNight(camera.x);
      syncMenuControls();
    });
  }
  if (btnMenuMusic) {
    btnMenuMusic.addEventListener('click', () => {
      btnMusic.click();
      syncMenuControls();
    });
  }
  if (btnMenuAudio) {
    btnMenuAudio.addEventListener('click', () => {
      btnAudio.click();
      syncMenuControls();
    });
  }
  if (btnReplayIntro) {
    btnReplayIntro.addEventListener('click', () => {
      audio.ensureInit();
      introSequence.startIntro(true);
      if (audio.playIntroFlourish) audio.playIntroFlourish();
    });
  }
  syncMenuControls();

  function setCinemaTour(enabled) {
    const next = !!enabled;
    if (next) {
      if (journalOpen) closeJournal();
      if (postcardOpen) closePostcard();
      if (bookmarkOpen && typeof closeBookmarkDrawer === 'function') closeBookmarkDrawer();
      if (inspirationOpen && typeof setInspirationOpen === 'function') setInspirationOpen(false);
      hideHintOnce();
      releaseSinglePointerAction();
    }
    camera.setCinematicMode(next);
    document.body.classList.toggle('cinema-mode', next);
    if (btnCinemaTour) btnCinemaTour.classList.toggle('active', next);
    if (!next) wakeMobileHud(true);
  }

  // 多点触控指针追踪表（支持双指捏合缩放 + 双指平移，无抖动无缝接管）
  const activePointers = new Map(); // pointerId -> { x, y }
  const pinchState = {
    active: false,
    lastMidX: 0,
    lastMidY: 0,
    lastDist: 0,
  };

  const input = {
    down: false,
    pointerId: null,
    isTouch: false,
    mode: null, // 'pan' | 'ground-pan' | 'sun' | 'moon' | 'cloud' | 'wind'
    target: null,
    offsetX: 0,
    offsetY: 0,
    downScreenX: 0,
    downScreenY: 0,
    maxMoveDist: 0,
    lastScreenX: 0,
    lastScreenY: 0,
    lastMoveTime: 0,
    lastWorldX: 0,
    lastWorldY: 0,
    downTime: 0,
    lastClickTime: 0,
    lastClickCloudId: null,
    hintHidden: false,
    // v1.9.8 移动端零切模式手势状态（仅触屏生效，PC 端恒为 0 / false）
    panEngaged: false,
    touchLiftPx: 0,
    hoverAnchorX: 0,
    hoverAnchorY: 0,
    lastSignificantMoveTime: 0,
    explicitDownSqueeze: false,
    edgePanDir: 0,
    edgePanIntensity: 0,
  };

  function hideHintOnce() {
    if (!input.hintHidden) {
      input.hintHidden = true;
      gestureHint.classList.add('faded');
    }
  }

  function setHandPanMode(enabled) {
    handPanMode = !!enabled;
    btnHandMode.classList.toggle('active', handPanMode);
    canvas.classList.toggle('hand-mode', handPanMode);
    iconWeatherMode.style.display = handPanMode ? 'none' : 'block';
    iconPanMode.style.display = handPanMode ? 'block' : 'none';
  }

  /** v1.9.8 移动端地面/海面单指漫游分区界线（雪峰高空保留划风拨云区，其余地形线与屏底 28% 兜底带可单指漫游） */
  function getTouchGroundBoundaryY(wx) {
    let surfaceY = Math.min(sim.getGroundY(wx), sim.getSeaY());
    if (wx >= 3200 && wx <= 3620 && sim.alpineLakeSurfaceY) {
      surfaceY = Math.min(surfaceY, sim.alpineLakeSurfaceY);
    }
    return Math.max(surfaceY - 14, 515);
  }

  /** v1.9.8 移动端抓云/日月防遮挡视觉提拉目标高度（屏幕 px；拉向屏底落日/落月区自动平滑归零） */
  function getTouchTargetLiftPx(mode, sy, worldY) {
    if (!input.isTouch || input.maxMoveDist <= 5) return 0;
    const baseLift = 36;
    if (mode === 'cloud') {
      const topFade = Math.max(0, Math.min(1, (sy - 14) / 36));
      return baseLift * topFade;
    }
    if (mode === 'sun' || mode === 'moon') {
      const vh = Math.max(1, camera.viewH);
      const screenBottomFade = Math.max(0, Math.min(1, (vh * 0.90 - sy) / (vh * 0.16)));
      const horizonWorldFade = Math.max(0, Math.min(1, (555 - worldY) / 95));
      return baseLift * Math.min(screenBottomFade, horizonWorldFade);
    }
    return 0;
  }

  /** v1.9.8 按当前屏幕手指坐标 + 提拉偏移同步被抓取云/日月的位置 */
  function applyDraggedSkyTargetPosition(wPos) {
    if (!input.target) return;
    const liftWorldY = input.isTouch ? (input.touchLiftPx / Math.max(0.35, camera.zoom)) : 0;
    if (input.mode === 'sun' && !sim.isNight) {
      input.target.x = Math.max(54, Math.min(sim.w - 54, wPos.x + input.offsetX));
      input.target.y = Math.max(54, Math.min(665, wPos.y + input.offsetY - liftWorldY));
    } else if (input.mode === 'moon' && sim.isNight) {
      input.target.x = Math.max(54, Math.min(sim.w - 54, wPos.x + input.offsetX));
      input.target.y = Math.max(54, Math.min(665, wPos.y + input.offsetY - liftWorldY));
    } else if (input.mode === 'cloud') {
      input.target.x = Math.max(44, Math.min(sim.w - 44, wPos.x + input.offsetX));
      input.target.y = Math.max(56, Math.min(480, wPos.y + input.offsetY - liftWorldY));
    }
  }

  function releaseSinglePointerAction() {
    canvas.classList.remove('grabbing', 'panning');
    if (input.mode === 'cloud' && input.target) {
      input.target.grabbed = false;
      input.target.squeezing = false;
    } else if ((input.mode === 'sun' || input.mode === 'moon') && input.target) {
      input.target.grabbed = false;
    }
    input.down = false;
    input.pointerId = null;
    input.isTouch = false;
    input.mode = null;
    input.target = null;
    input.panEngaged = false;
    input.touchLiftPx = 0;
    input.explicitDownSqueeze = false;
    input.edgePanDir = 0;
    input.edgePanIntensity = 0;
    if (renderer && renderer.setEdgePanHint) {
      renderer.setEdgePanHint(0, 0);
    }
  }

  function initPinchFromPointers() {
    const pts = Array.from(activePointers.values());
    if (pts.length < 2) {
      pinchState.active = false;
      return;
    }
    const p0 = pts[0];
    const p1 = pts[1];
    pinchState.active = true;
    pinchState.lastMidX = (p0.x + p1.x) * 0.5;
    pinchState.lastMidY = (p0.y + p1.y) * 0.5;
    pinchState.lastDist = Math.max(12, Math.hypot(p1.x - p0.x, p1.y - p0.y));
    camera.stopInertia();
  }

  // ==================== 无字水彩奇观手账 UI 渲染与交互 ====================

  function renderJournalModal() {
    // 若已达成终局资格（Lv.3 钟楼小镇或集齐 12 枚邮票），亮起手账顶部的孔明灯庆典重温图标
    const canCelebrate = finale.isFinaleEligible() || journal.getUnlockedCount() >= 9;
    btnLanternFinale.style.display = canCelebrate ? 'flex' : 'none';
    btnLanternFinale.classList.toggle('finale-glow', finale.isFinaleEligible());

    const mainDefs = journal.defs.filter((d) => !d.bonus);
    const bonusDefs = journal.defs.filter((d) => !!d.bonus);
    const curDefs = journalPage === 1 ? bonusDefs : mainDefs;
    const anyBonusUnlocked = bonusDefs.some((d) => !!journal.unlocked[d.id]);

    btnJournalPage.classList.toggle('active', journalPage === 1);
    btnJournalPage.classList.toggle('finale-glow', journalPage === 1);
    journalBonusBadge.classList.toggle('visible', journalPage === 0 && anyBonusUnlocked);

    // 1) 顶部圆点进度（16 枚主圆点 + 8 枚暖金珍藏副页圆点）
    journalDots.innerHTML = '';
    for (let i = 0; i < journal.defs.length; i++) {
      const def = journal.defs[i];
      const dot = document.createElement('span');
      dot.className =
        'journal-dot' +
        (def.bonus ? ' bonus' : '') +
        (journal.unlocked[def.id] ? ' lit' : '');
      journalDots.appendChild(dot);
    }

    // 2) 主页 4×4（16 枚） / 珍藏副页 4×2（8 枚双轴复合气候、四季仪式与星露微虹云瀑邮票）
    stampGrid.classList.toggle('bonus-page', journalPage === 1);
    stampGrid.innerHTML = '';
    for (let i = 0; i < curDefs.length; i++) {
      const def = curDefs[i];
      const isUnlocked = !!journal.unlocked[def.id];
      const slot = document.createElement('button');
      slot.className = 'stamp-slot' + (isUnlocked ? ' unlocked' : ' locked');
      slot.type = 'button';

      const srcCanvas = isUnlocked ? journal.stampCanvases[def.id] : journal.sketchCanvases[def.id];
      const copy = document.createElement('canvas');
      copy.width = srcCanvas.width;
      copy.height = srcCanvas.height;
      copy.getContext('2d').drawImage(srcCanvas, 0, 0);
      slot.appendChild(copy);

      // 点击任何邮票（已解锁欣赏 / 未解锁寻景）：合上手账并丝滑飞往该奇观所在山谷区域！
      slot.addEventListener('click', () => {
        audio.ensureInit();
        if (isUnlocked && audio.playWishChime) {
          audio.playWishChime();
        }
        closeJournal();
        camera.focusOn(def.focusX, def.focusY);
      });

      stampGrid.appendChild(slot);
    }
  }

  function openJournal() {
    if (bookmarkOpen && typeof closeBookmarkDrawer === 'function') closeBookmarkDrawer();
    if (inspirationOpen && typeof setInspirationOpen === 'function') setInspirationOpen(false);
    audio.ensureInit();
    hideHintOnce();
    journalOpen = true;
    journal.markAllSeen();
    renderJournalModal();
    journalOverlay.classList.add('open');
    journalOverlay.setAttribute('aria-hidden', 'false');
    btnJournal.classList.add('active');
    journalBadge.classList.remove('visible');
  }

  function closeJournal() {
    journalOpen = false;
    journalOverlay.classList.remove('open');
    journalOverlay.setAttribute('aria-hidden', 'true');
    btnJournal.classList.remove('active');
    scheduleMobileHudIdle();
  }

  btnJournal.addEventListener('click', () => {
    if (hudDrawerOpen) setHudDrawerOpen(false);
    if (journalOpen) closeJournal();
    else openJournal();
  });

  btnJournalPage.addEventListener('click', () => {
    audio.ensureInit();
    journalPage = journalPage === 0 ? 1 : 0;
    if (audio.playWishChime) audio.playWishChime();
    renderJournalModal();
  });

  btnJournalClose.addEventListener('click', closeJournal);
  journalOverlay.addEventListener('click', (e) => {
    if (e.target === journalOverlay) closeJournal();
  });

  btnLanternFinale.addEventListener('click', () => {
    audio.ensureInit();
    closeJournal();
    finale.triggerLanternCelebration(camera);
  });

  btnJournalClear.addEventListener('click', () => {
    journal.clearAllStamps();
    renderJournalModal();
    if (global.WeatherValleyAPI && typeof global.WeatherValleyAPI.onJournalCleared === 'function') {
      global.WeatherValleyAPI.onJournalCleared(getWorldSnapshot());
    }
  });

  // ==================== 水彩明信片拍摄预览与导出 ====================
  function openPostcard() {
    if (journalOpen) closeJournal();
    if (bookmarkOpen && typeof closeBookmarkDrawer === 'function') closeBookmarkDrawer();
    if (inspirationOpen && typeof setInspirationOpen === 'function') setInspirationOpen(false);
    audio.ensureInit();
    hideHintOnce();
    if (audio.playPostcardShutter) audio.playPostcardShutter();
    renderer.shutterFlash = 1.0;

    const cardCanvas = postcardExporter.composePostcard();
    postcardStage.innerHTML = '';
    postcardStage.appendChild(cardCanvas);

    postcardOpen = true;
    postcardOverlay.classList.add('open');
    postcardOverlay.setAttribute('aria-hidden', 'false');
    btnPostcard.classList.add('active');
  }

  function closePostcard() {
    postcardOpen = false;
    postcardOverlay.classList.remove('open');
    postcardOverlay.setAttribute('aria-hidden', 'true');
    btnPostcard.classList.remove('active');
    scheduleMobileHudIdle();
  }

  btnPostcard.addEventListener('click', () => {
    if (hudDrawerOpen) setHudDrawerOpen(false);
    if (postcardOpen) closePostcard();
    else openPostcard();
  });

  btnPostcardClose.addEventListener('click', closePostcard);
  postcardOverlay.addEventListener('click', (e) => {
    if (e.target === postcardOverlay) closePostcard();
  });

  btnPostcardDownload.addEventListener('click', () => {
    audio.ensureInit();
    postcardExporter.downloadLastPostcard(lastNarrationCaption || '');
    if (audio.playWishChime) audio.playWishChime();
  });

  // ==================== 多点触控 & 鼠标 Pointer Events ====================

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('pointerdown', (e) => {
    if (introSequence.isBlockingGameplay()) {
      if (introSequence.state === 'intro') {
        audio.ensureInit();
        introSequence.skipToMenu();
      }
      return;
    }
    if (journalOpen || postcardOpen || bookmarkOpen) return;
    if (inspirationOpen && typeof setInspirationOpen === 'function') setInspirationOpen(false);
    audio.ensureInit();
    hideHintOnce();
    if (camera.cinematicMode) {
      setCinemaTour(false);
    }
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (err) {}

    const pt = mapPointer(e.clientX, e.clientY);
    activePointers.set(e.pointerId, { x: pt.x, y: pt.y });

    // 2 根或以上手指同时按住 -> 无缝进入双指捏合缩放 + 双指平移，立刻释放任何单指天气拖拽并清除双击缓存防误劈雷！
    if (activePointers.size >= 2) {
      input.lastClickTime = 0;
      input.lastClickCloudId = null;
      releaseSinglePointerAction();
      initPinchFromPointers();
      return;
    }

    const sx = pt.x;
    const sy = pt.y;
    const wPos = camera.screenToWorld(sx, sy);
    const now = performance.now();

    const isTouch = e.pointerType === 'touch';
    camera.stopInertia();
    input.down = true;
    input.pointerId = e.pointerId;
    input.isTouch = isTouch;
    input.downScreenX = sx;
    input.downScreenY = sy;
    input.maxMoveDist = 0;
    input.lastScreenX = sx;
    input.lastScreenY = sy;
    input.lastMoveTime = now;
    input.lastWorldX = wPos.x;
    input.lastWorldY = wPos.y;
    input.downTime = now;
    input.panEngaged = false;
    input.touchLiftPx = 0;
    input.hoverAnchorX = sx;
    input.hoverAnchorY = sy;
    input.lastSignificantMoveTime = now;
    input.explicitDownSqueeze = false;
    input.edgePanDir = 0;
    input.edgePanIntensity = 0;

    // 右键、中键、按住空格 或 处于全屏单指漫游锁模式 -> 自由拖拽平移长卷
    if (e.button === 2 || e.button === 1 || keys.space || handPanMode) {
      input.mode = 'pan';
      input.target = null;
      canvas.classList.add('panning');
      return;
    }

    const hit = sim.hitTestSky(wPos.x, wPos.y, isTouch ? 1.35 : 1.0);
    if (hit && hit.type === 'cloud') {
      canvas.classList.add('grabbing');
      const c = hit.target;
      // 双击浓云 -> 落雷（PC 保持 360ms，触屏适度放宽至 400ms）
      const dblWindow = isTouch ? 400 : 360;
      if (now - input.lastClickTime < dblWindow && input.lastClickCloudId === c.id) {
        sim.triggerLightning(c);
        input.lastClickTime = 0;
        input.lastClickCloudId = null;
      } else {
        input.lastClickTime = now;
        input.lastClickCloudId = c.id;
      }

      input.mode = 'cloud';
      input.target = c;
      c.grabbed = true;
      input.offsetX = c.x - wPos.x;
      input.offsetY = c.y - wPos.y;
    } else if (hit && hit.type === 'sun') {
      canvas.classList.add('grabbing');
      input.mode = 'sun';
      input.target = sim.sun;
      sim.sun.grabbed = true;
      if (sim.clearDirectorOverride) sim.clearDirectorOverride(['sun', 'dusk', 'temperature']);
      input.offsetX = sim.sun.x - wPos.x;
      input.offsetY = sim.sun.y - wPos.y;
    } else if (hit && hit.type === 'moon') {
      canvas.classList.add('grabbing');
      input.mode = 'moon';
      input.target = sim.moon;
      sim.moon.grabbed = true;
      if (sim.clearDirectorOverride) sim.clearDirectorOverride(['sun', 'dusk', 'temperature']);
      input.offsetX = sim.moon.x - wPos.x;
      input.offsetY = sim.moon.y - wPos.y;
    } else if (isTouch && (wPos.y >= getTouchGroundBoundaryY(wPos.x) || sy >= camera.viewH * 0.72)) {
      // v1.9.8 触屏地面/海面区：短点正常互动（撸猫/地标/水母），滑动直接丝滑单指漫游长卷
      input.mode = 'ground-pan';
      input.target = null;
    } else {
      canvas.classList.add('grabbing');
      input.mode = 'wind';
      input.target = null;
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const pt = mapPointer(e.clientX, e.clientY);
    if (activePointers.has(e.pointerId)) {
      activePointers.set(e.pointerId, { x: pt.x, y: pt.y });
    }

    // 双指实时捏合缩放 + 同步平移
    if (pinchState.active && activePointers.size >= 2) {
      const pts = Array.from(activePointers.values());
      const p0 = pts[0];
      const p1 = pts[1];
      const midX = (p0.x + p1.x) * 0.5;
      const midY = (p0.y + p1.y) * 0.5;
      const dist = Math.max(12, Math.hypot(p1.x - p0.x, p1.y - p0.y));

      const dx = midX - pinchState.lastMidX;
      const dy = midY - pinchState.lastMidY;
      camera.panByScreenDelta(dx, dy);

      const scaleFactor = dist / pinchState.lastDist;
      if (Math.abs(scaleFactor - 1) > 0.002 && scaleFactor > 0.6 && scaleFactor < 1.6) {
        camera.zoomAtScreenPoint(midX, midY, scaleFactor);
      }

      pinchState.lastMidX = midX;
      pinchState.lastMidY = midY;
      pinchState.lastDist = dist;
      return;
    }

    if (!input.down) {
      if (!introSequence.isBlockingGameplay() && !journalOpen && !postcardOpen && !bookmarkOpen && !handPanMode && !keys.space) {
        const hoverW = camera.screenToWorld(pt.x, pt.y);
        const onLm = !sim.hitTestSky(hoverW.x, hoverW.y) && (!!villageLife.hitTestInteractive(hoverW.x, hoverW.y) || !!seasonal.hitTestInteractive(hoverW.x, hoverW.y) || !!alpine.hitTestInteractive(hoverW.x, hoverW.y) || !!climate.hitTestInteractive(hoverW.x, hoverW.y) || !!ecology.hitTestInteractive(hoverW.x, hoverW.y) || !!nightAtmos.hitTestInteractive(hoverW.x, hoverW.y) || !!finale.hitTestLandmark(hoverW.x, hoverW.y) || westernOcean.hitTestOceanActor(hoverW.x, hoverW.y));
        canvas.classList.toggle('landmark-hover', onLm);
      } else {
        canvas.classList.remove('landmark-hover');
      }
      return;
    }
    if (e.pointerId !== input.pointerId) return;
    input.maxMoveDist = Math.max(input.maxMoveDist, Math.hypot(pt.x - input.downScreenX, pt.y - input.downScreenY));
    const now = performance.now();
    const dtMove = (now - input.lastMoveTime) / 1000;
    const sx = pt.x;
    const sy = pt.y;
    const dsx = sx - input.lastScreenX;
    const dsy = sy - input.lastScreenY;

    if (input.mode === 'pan') {
      camera.panByScreenDelta(dsx, dsy, dtMove);
      input.lastScreenX = sx;
      input.lastScreenY = sy;
      input.lastMoveTime = now;
      return;
    }

    if (input.mode === 'ground-pan') {
      if (!input.panEngaged && input.maxMoveDist > 6) {
        input.panEngaged = true;
        canvas.classList.add('panning');
      }
      if (input.panEngaged) {
        camera.panByScreenDelta(dsx, dsy, dtMove);
      }
      input.lastScreenX = sx;
      input.lastScreenY = sy;
      input.lastMoveTime = now;
      return;
    }

    const wPos = camera.screenToWorld(sx, sy);
    const dwx = wPos.x - input.lastWorldX;
    const dwy = wPos.y - input.lastWorldY;

    if (input.mode === 'sun' && input.target && !sim.isNight) {
      applyDraggedSkyTargetPosition(wPos);
    } else if (input.mode === 'moon' && input.target && sim.isNight) {
      applyDraggedSkyTargetPosition(wPos);
    } else if (input.mode === 'cloud' && input.target) {
      const c = input.target;
      applyDraggedSkyTargetPosition(wPos);
      c.vx = dwx * 18;
      c.vy = dwy * 12;
      // PC 鼠标维持原灵敏度；触屏端追踪最近显著位移：快拖横移不漏雨、向下急按即时挤雨、移至任意处悬停 >= 260ms 自动挤雨
      if (input.isTouch) {
        const anchorDist = Math.hypot(sx - input.hoverAnchorX, sy - input.hoverAnchorY);
        if (anchorDist > 8) {
          input.hoverAnchorX = sx;
          input.hoverAnchorY = sy;
          input.lastSignificantMoveTime = now;
        }
        const screenSpd = Math.hypot(dsx, dsy) / Math.max(0.008, dtMove);
        if (dwy > 3.6 && Math.abs(dwy) > Math.abs(dwx) * 1.15) {
          c.squeezing = true;
          input.explicitDownSqueeze = true;
        } else if (screenSpd > 150 && Math.abs(dsx) > Math.abs(dsy) * 0.8) {
          c.squeezing = false;
          input.explicitDownSqueeze = false;
        }
      } else if (dwy > 2.4) {
        c.squeezing = true;
      }
    } else if (input.mode === 'wind') {
      if (Math.hypot(dwx, dwy) > 2.8) {
        const gvx = dwx * 26;
        const gvy = dwy * 18;
        sim.addWindGust(wPos.x, wPos.y, gvx, gvy, input.lastWorldX, input.lastWorldY);
        alpine.onWindGust(wPos.x, wPos.y, gvx, gvy);
        eastern.onWindGust(wPos.x, wPos.y, gvx, gvy);
        wonders.onWindGust(wPos.x, wPos.y, gvx, gvy);
        finale.onWindGust(wPos.x, wPos.y, gvx, gvy);

        // v1.9.8 触屏低空划风向下投影延展：贴地平线/海面上方一划即可吹动蒲公英、落叶、纸船、蓝眼泪、风车与水母
        let seasonalWindY = wPos.y;
        let oceanWindY = wPos.y;
        let climateWindY = wPos.y;
        if (input.isTouch) {
          const seaY = sim.getSeaY();
          const surfaceY = Math.min(sim.getGroundY(wPos.x), seaY);
          const distAboveSurface = surfaceY - wPos.y;
          if (distAboveSurface >= -12 && distAboveSurface <= 220) {
            seasonalWindY = wPos.x < 760
              ? Math.min(seaY + 26, wPos.y + 145)
              : Math.min(surfaceY + 14, wPos.y + 125);
            climateWindY = Math.min(surfaceY - 12, wPos.y + 115);
          }
          if (wPos.x < 640 && seaY - wPos.y >= -20 && seaY - wPos.y <= 220) {
            oceanWindY = Math.max(wPos.y, seaY + 22);
          }
        }
        seasonal.onWindGust(wPos.x, seasonalWindY, gvx, gvy);
        westernOcean.onWindGust(wPos.x, oceanWindY, gvx, gvy);
        climate.onWindGust(wPos.x, climateWindY, gvx, gvy);
      }
    }

    input.lastScreenX = sx;
    input.lastScreenY = sy;
    input.lastMoveTime = now;
    input.lastWorldX = wPos.x;
    input.lastWorldY = wPos.y;
  });

  function handlePointerEnd(e) {
    activePointers.delete(e.pointerId);
    if (pinchState.active) {
      if (activePointers.size < 2) {
        pinchState.active = false;
      } else {
        initPinchFromPointers();
      }
      return;
    }
    if (e.pointerId === input.pointerId) {
      const elapsed = performance.now() - input.downTime;
      const tapMoveLimit = input.isTouch ? 16 : 11;
      const isTapCandidate = (input.mode === 'wind' || (input.mode === 'ground-pan' && !input.panEngaged));
      if (isTapCandidate && input.maxMoveDist < tapMoveLimit && elapsed < 380) {
        const tapPt = mapPointer(e.clientX, e.clientY);
        const tapW = camera.screenToWorld(tapPt.x, tapPt.y);
        const tryDirectActors = (wx, wy) => (
          villageLife.handleTap(wx, wy) ||
          seasonal.handleTap(wx, wy) ||
          alpine.handleTap(wx, wy) ||
          climate.handleTap(wx, wy) ||
          ecology.handleTap(wx, wy) ||
          finale.handleTap(wx, wy) ||
          westernOcean.handleTap(wx, wy) ||
          (nightAtmos.hitTestInteractive && nightAtmos.hitTestInteractive(wx, wy) ? nightAtmos.handleTap(wx, wy) : false)
        );

        let handled = tryDirectActors(tapW.x, tapW.y);
        // 触屏粗指针容错：中心未命中时按指腹半径做 6 向轻量探测（约 1.45x 热区放大），仅针对实体小物件与地标，PC 端不执行
        if (!handled && input.isTouch) {
          const padR = Math.max(14, Math.min(28, 18 / Math.max(0.45, camera.zoom)));
          const offsets = [
            [padR, 0], [-padR, 0],
            [padR * 0.5, padR * 0.86], [-padR * 0.5, padR * 0.86],
            [padR * 0.5, -padR * 0.86], [-padR * 0.5, -padR * 0.86],
          ];
          for (let oi = 0; oi < offsets.length; oi++) {
            if (tryDirectActors(tapW.x + offsets[oi][0], tapW.y + offsets[oi][1])) {
              handled = true;
              break;
            }
          }
        }
        if (!handled && input.mode === 'wind') {
          nightAtmos.handleTap(tapW.x, tapW.y);
        }
      }
      releaseSinglePointerAction();
    }
  }

  canvas.addEventListener('pointerup', handlePointerEnd);
  canvas.addEventListener('pointercancel', handlePointerEnd);

  // ==================== 鼠标滚轮 & 笔记本精密触控板双指缩放/滑动 ====================
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (introSequence.isBlockingGameplay() || journalOpen || postcardOpen || bookmarkOpen) return;
      e.preventDefault();
      hideHintOnce();
      if (camera.cinematicMode) setCinemaTour(false);
      camera.stopInertia();

      const wheelPt = mapPointer(e.clientX, e.clientY);
      if (e.ctrlKey) {
        // 笔记本触控板双指捏合（Chrome/Edge/Safari 均以 ctrlKey wheel 上报） -> 丝滑无级缩放
        const factor = Math.exp(-e.deltaY * 0.0085);
        camera.zoomAtScreenPoint(wheelPt.x, wheelPt.y, factor);
      } else if (Math.abs(e.deltaX) > 1.5) {
        // 触控板双指横向/斜向滑动 -> 原生般丝滑漫游 4200px 长卷！
        camera.panByScreenDelta(-e.deltaX, -e.deltaY);
      } else {
        // 标准鼠标滚轮垂直滚动 -> 光标中心丝滑缩放
        const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
        camera.zoomAtScreenPoint(wheelPt.x, wheelPt.y, factor);
      }
    },
    { passive: false }
  );

  // ==================== 右上角极简工具栏与快捷键 ====================

  // v1.9.7 移动端工具抽屉与顶部轻透 HUD 空闲自动淡隐（仅 mobile-compact-hud 生效，PC 不受影响）
  let hudDrawerOpen = false;
  let hudIdleTimer = null;

  function setHudDrawerOpen(open) {
    hudDrawerOpen = !!open;
    if (hudTopRight) hudTopRight.classList.toggle('drawer-open', hudDrawerOpen);
    if (btnHudMore) {
      btnHudMore.classList.toggle('active', hudDrawerOpen);
      btnHudMore.setAttribute('aria-expanded', hudDrawerOpen ? 'true' : 'false');
    }
    if (iconHudMoreOpen) iconHudMoreOpen.style.display = hudDrawerOpen ? 'none' : 'block';
    if (iconHudMoreClose) iconHudMoreClose.style.display = hudDrawerOpen ? 'block' : 'none';
    if (hudDrawerOpen) {
      wakeMobileHud(false);
    } else {
      scheduleMobileHudIdle();
    }
  }

  function scheduleMobileHudIdle() {
    if (hudIdleTimer) {
      clearTimeout(hudIdleTimer);
      hudIdleTimer = null;
    }
    if (!document.body || !document.body.classList.contains('mobile-compact-hud')) {
      if (document.body) document.body.classList.remove('hud-idle');
      return;
    }
    if (hudDrawerOpen || journalOpen || postcardOpen || bookmarkOpen || introSequence.isBlockingGameplay() || camera.cinematicMode) {
      document.body.classList.remove('hud-idle');
      return;
    }
    hudIdleTimer = setTimeout(() => {
      if (!hudDrawerOpen && !journalOpen && !postcardOpen && !bookmarkOpen && !introSequence.isBlockingGameplay() && !camera.cinematicMode) {
        document.body.classList.add('hud-idle');
      }
    }, 3800);
  }

  function wakeMobileHud(reschedule = true) {
    if (document.body) document.body.classList.remove('hud-idle');
    if (reschedule) scheduleMobileHudIdle();
  }

  if (btnHudMore) {
    btnHudMore.addEventListener('click', (e) => {
      e.stopPropagation();
      hideHintOnce();
      setHudDrawerOpen(!hudDrawerOpen);
    });
  }

  [seasonPill, hudTopRight].forEach((el) => {
    if (!el) return;
    el.addEventListener('pointerdown', () => wakeMobileHud(true), { passive: true });
    el.addEventListener('click', () => wakeMobileHud(true));
  });

  canvas.addEventListener('pointerdown', () => {
    if (hudDrawerOpen) setHudDrawerOpen(false);
  }, { passive: true });

  btnHandMode.addEventListener('click', () => {
    hideHintOnce();
    setHandPanMode(!handPanMode);
  });

  btnZoomIn.addEventListener('click', () => {
    camera.zoomAtScreenPoint(camera.viewW * 0.5, camera.viewH * 0.5, 1.22);
  });

  btnZoomOut.addEventListener('click', () => {
    camera.zoomAtScreenPoint(camera.viewW * 0.5, camera.viewH * 0.5, 1 / 1.22);
  });

  btnCamReset.addEventListener('click', () => {
    if (camera.isCompactMobileViewport && camera.isCompactMobileViewport()) {
      camera.toggleCompactOverview();
    } else {
      camera.resetView(false);
    }
    if (hudDrawerOpen) setHudDrawerOpen(false);
  });

  btnAlpineView.addEventListener('click', () => {
    hideHintOnce();
    if (camera.cinematicMode) setCinemaTour(false);
    const anchor = camera.getDefaultAnchor ? camera.getDefaultAnchor() : { x: 1240, y: sim.h * 0.52 };
    if (camera.targetX > 2650) {
      camera.focusOn(anchor.x, anchor.y);
    } else {
      camera.focusOn(3460, sim.h * 0.48);
    }
    if (hudDrawerOpen) setHudDrawerOpen(false);
  });

  btnCinemaTour.addEventListener('click', () => {
    audio.ensureInit();
    if (hudDrawerOpen) setHudDrawerOpen(false);
    setCinemaTour(!camera.cinematicMode);
  });

  btnMusic.addEventListener('click', () => {
    audio.ensureInit();
    const next = !audio.musicEnabled;
    audio.setMusicEnabled(next);
    btnMusic.classList.toggle('active', next);
    iconMusicOn.style.display = next ? 'block' : 'none';
    iconMusicOff.style.display = next ? 'none' : 'block';
    savePrefs();
  });

  btnAudio.addEventListener('click', () => {
    audio.ensureInit();
    const m = !audio.muted;
    audio.setMuted(m);
    iconAudioOn.style.display = m ? 'none' : 'block';
    iconAudioOff.style.display = m ? 'block' : 'none';
    savePrefs();
  });

  btnDayNight.addEventListener('click', () => {
    audio.ensureInit();
    hideHintOnce();
    sim.toggleDayNight(camera.x);
  });

  btnSeason.addEventListener('click', () => {
    audio.ensureInit();
    hideHintOnce();
    seasonal.cycleSeason();
  });

  function resetWholeValley(silent = false) {
    sim.initWorld();
    villageLife.reset();
    alpine.reset();
    ecology.reset();
    eastern.reset();
    wonders.reset();
    seasonal.reset();
    westernOcean.reset();
    climate.reset();
    finale.reset();
    nightAtmos.reset();
    clearWorldState();
    setCinemaTour(false);
    if (!silent) camera.resetView(false);
  }

  btnReset.addEventListener('click', () => {
    if (hudDrawerOpen) setHudDrawerOpen(false);
    resetWholeValley(false);
  });

  window.addEventListener('keydown', (e) => {
    const activeEl = document.activeElement;
    const isTyping = activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.isContentEditable);
    if (isTyping) {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (bookmarkOpen && typeof closeBookmarkDrawer === 'function') closeBookmarkDrawer();
        if (inspirationOpen && typeof setInspirationOpen === 'function') setInspirationOpen(false);
        if (activeEl && typeof activeEl.blur === 'function') activeEl.blur();
      }
      return;
    }
    if (introSequence.isBlockingGameplay()) {
      if (introSequence.state === 'intro' && (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape')) {
        e.preventDefault();
        audio.ensureInit();
        introSequence.skipToMenu();
      } else if (introSequence.state === 'menu') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          enterFromMenu('play', false);
        } else if (e.key === 'Escape' && hasEnteredValley) {
          e.preventDefault();
          enterFromMenu('play', false);
        }
      }
      return;
    }
    if (e.key === 'Escape') {
      if (hudDrawerOpen) { setHudDrawerOpen(false); return; }
      if (inspirationOpen && typeof setInspirationOpen === 'function') { setInspirationOpen(false); return; }
      if (bookmarkOpen && typeof closeBookmarkDrawer === 'function') { closeBookmarkDrawer(); return; }
      if (camera.cinematicMode) { setCinemaTour(false); return; }
      if (postcardOpen) { closePostcard(); return; }
      if (journalOpen) { closeJournal(); return; }
      releaseSinglePointerAction();
      introSequence.openMenu(true);
      syncMenuControls();
      return;
    }
    if (e.key === 'k' || e.key === 'K') {
      if (typeof toggleBookmarkDrawer === 'function') toggleBookmarkDrawer();
      return;
    }
    if (e.key === '/' && !journalOpen && !postcardOpen && !bookmarkOpen) {
      e.preventDefault();
      if (typeof setInspirationOpen === 'function') {
        setInspirationOpen(true);
        const inp = document.getElementById('inspirationPromptInput');
        if (inp) setTimeout(() => inp.focus(), 40);
      }
      return;
    }
    if (e.key === 't' || e.key === 'T') {
      if (!journalOpen && !postcardOpen && !bookmarkOpen) {
        audio.ensureInit();
        setCinemaTour(!camera.cinematicMode);
      }
      return;
    }
    if (e.key === 'p' || e.key === 'P') {
      btnPostcard.click();
      return;
    }
    if (e.key === 'j' || e.key === 'J') {
      if (postcardOpen) closePostcard();
      btnJournal.click();
      return;
    }
    if (journalOpen || postcardOpen || bookmarkOpen) return;

    if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') keys.left = true;
    else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') keys.right = true;
    else if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') keys.up = true;
    else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') keys.down = true;
    else if (e.code === 'Space') {
      e.preventDefault();
      keys.space = true;
      canvas.classList.add('space-pan');
    } else if (e.key === 'h' || e.key === 'H') {
      btnHandMode.click();
    } else if (e.key === '+' || e.key === '=') {
      camera.zoomAtScreenPoint(camera.viewW * 0.5, camera.viewH * 0.5, 1.18);
    } else if (e.key === '-' || e.key === '_') {
      camera.zoomAtScreenPoint(camera.viewW * 0.5, camera.viewH * 0.5, 1 / 1.18);
    } else if (e.key === '0') {
      camera.resetView(false);
    } else if (e.key === '1') {
      hideHintOnce();
      camera.focusOn(780, sim.h * 0.54);
    } else if (e.key === '2') {
      hideHintOnce();
      camera.focusOn(1440, sim.h * 0.52);
    } else if (e.key === '3') {
      hideHintOnce();
      camera.focusOn(3460, sim.h * 0.48);
    } else if (e.key === 'c' || e.key === 'C') {
      btnSeason.click();
    } else if (e.key === 'n' || e.key === 'N') {
      btnDayNight.click();
    } else if (e.key === 'r' || e.key === 'R') {
      resetWholeValley();
    } else if (e.key === 'b' || e.key === 'B') {
      btnMusic.click();
    } else if (e.key === 'm' || e.key === 'M') {
      btnAudio.click();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') keys.left = false;
    else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') keys.right = false;
    else if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') keys.up = false;
    else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') keys.down = false;
    else if (e.code === 'Space') {
      keys.space = false;
      canvas.classList.remove('space-pan');
    }
  });

  let lastStageAspect = initVp.stageW / Math.max(1, initVp.stageH);
  let lastForceLandscape = !!initVp.forceLandscape;
  let orientTimer = null;
  function handleViewportChange(isOrientationEvent = false) {
    renderer.resize();
    if (
      document.body &&
      !document.body.classList.contains('mobile-compact-hud') &&
      !document.body.classList.contains('narrow-hud') &&
      hudDrawerOpen
    ) {
      setHudDrawerOpen(false);
    }
    scheduleMobileHudIdle();
    const vp = StageViewport ? StageViewport.state : { stageW: window.innerWidth, stageH: window.innerHeight, forceLandscape: false };
    const aspectNow = vp.stageW / Math.max(1, vp.stageH);
    const aspectChanged = Math.abs(aspectNow - lastStageAspect) > 0.18;
    const modeFlipped = !!vp.forceLandscape !== lastForceLandscape;
    lastStageAspect = aspectNow;
    lastForceLandscape = !!vp.forceLandscape;
    if ((aspectChanged || modeFlipped || isOrientationEvent) && !camera.cinematicMode) {
      if (orientTimer) clearTimeout(orientTimer);
      orientTimer = setTimeout(() => {
        renderer.resize();
        if (!introSequence.isBlockingGameplay()) {
          camera.resetView(false);
        }
      }, 160);
    }
  }
  window.addEventListener('resize', () => handleViewportChange(false));
  window.addEventListener('orientationchange', () => handleViewportChange(true));
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', () => handleViewportChange(false));
  }
  window.addEventListener('pagehide', () => {
    saveWorldState();
    savePrefs();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      saveWorldState();
      savePrefs();
    } else {
      lastTime = performance.now();
    }
  });

  // ==================== 主渲染与生态循环 ====================
  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    // 键盘平滑漫游
    if (!introSequence.isBlockingGameplay() && !journalOpen && !postcardOpen && !bookmarkOpen) {
      const panSpeed = 640 / Math.max(0.6, camera.zoom);
      let kx = 0;
      let ky = 0;
      if (keys.left) kx -= 1;
      if (keys.right) kx += 1;
      if (keys.up) ky -= 1;
      if (keys.down) ky += 1;
      if (kx !== 0 || ky !== 0) {
        hideHintOnce();
        if (camera.cinematicMode) setCinemaTour(false);
        camera.stopInertia();
        camera.panByWorldDelta(kx * panSpeed * dt, ky * panSpeed * dt);
      }
    }

    // v1.9.8 触屏抓云/日月：平滑防遮挡上提（Thumb-Lift）+ 屏边自动推镜 + 任意处悬停 >= 260ms 温和挤雨（PC 端维持原逻辑）
    if (input.down && input.isTouch && (input.mode === 'cloud' || input.mode === 'sun' || input.mode === 'moon') && input.target) {
      if (input.mode === 'cloud' && !sim.clouds.includes(input.target)) {
        releaseSinglePointerAction();
      } else {
        // 1) 拖至屏幕左右边缘自动平滑推镜（单指带云横跨 4200px 全谷）
        let edgeDir = 0;
        let edgeIntensity = 0;
        if (input.maxMoveDist > 10 && !camera.cinematicMode) {
          const edgeZone = Math.min(72, camera.viewW * 0.11);
          const halfW = (camera.viewW * 0.5) / Math.max(0.35, camera.targetZoom);
          if (input.lastScreenX < edgeZone && camera.targetX > halfW + 2) {
            const t = Math.max(0, Math.min(1, (edgeZone - input.lastScreenX) / edgeZone));
            edgeDir = -1;
            edgeIntensity = t * t * (3 - 2 * t);
          } else if (input.lastScreenX > camera.viewW - edgeZone && camera.targetX < sim.w - halfW - 2) {
            const t = Math.max(0, Math.min(1, (input.lastScreenX - (camera.viewW - edgeZone)) / edgeZone));
            edgeDir = 1;
            edgeIntensity = t * t * (3 - 2 * t);
          }
        }
        input.edgePanDir = edgeDir;
        input.edgePanIntensity = edgeIntensity;
        if (edgeDir !== 0 && edgeIntensity > 0.01) {
          const worldPanSpeed = (520 / Math.max(0.45, camera.zoom)) * (0.28 + 0.72 * edgeIntensity);
          camera.panByWorldDelta(edgeDir * worldPanSpeed * dt, 0);
        }
        if (renderer && renderer.setEdgePanHint) {
          renderer.setEdgePanHint(edgeDir < 0 ? edgeIntensity : 0, edgeDir > 0 ? edgeIntensity : 0);
        }

        // 2) 平滑应用指腹防遮挡提拉偏移，并同步跟随移动中的镜头世界坐标
        const wNow = camera.screenToWorld(input.lastScreenX, input.lastScreenY);
        const liftTarget = getTouchTargetLiftPx(input.mode, input.lastScreenY, wNow.y);
        input.touchLiftPx += (liftTarget - input.touchLiftPx) * (1 - Math.exp(-14 * dt));
        applyDraggedSkyTargetPosition(wNow);
        input.lastWorldX = wNow.x;
        input.lastWorldY = wNow.y;

        // 3) 触屏云朵悬停挤雨：边缘推镜赶路时不漏雨，停稳 >= 260ms 自动温和下雨
        if (input.mode === 'cloud') {
          if (edgeDir !== 0) {
            input.lastSignificantMoveTime = now;
            if (!input.explicitDownSqueeze) {
              input.target.squeezing = false;
            }
          } else if (now - input.lastSignificantMoveTime >= 260) {
            input.target.squeezing = true;
          }
        }
      }
    } else {
      if (renderer && renderer.setEdgePanHint) {
        renderer.setEdgePanHint(0, 0);
      }
      // PC 端原样保持 220ms 长按云朵自动挤雨
      if (input.down && !input.isTouch && input.mode === 'cloud' && input.target) {
        if (!sim.clouds.includes(input.target)) {
          releaseSinglePointerAction();
        } else if (now - input.downTime > 220) {
          input.target.squeezing = true;
        }
      }
    }

    introSequence.update(dt);
    if (btnSkipIntro) {
      const showSkip = introSequence.state === 'intro' && introSequence.elapsed >= 0.4 && introSequence.elapsed < 5.85 && !introSequence.skipping;
      btnSkipIntro.classList.toggle('visible', showSkip);
    }
    if (introSequence.state === 'menu') {
      document.body.classList.toggle('menu-night', sim.nightFactor > 0.45);
    }
    if (!introSequence.isBlockingGameplay() && camera.cinematicMode) {
      camera.updateCinemaTour(dt, {
        westernOcean,
        finale,
        wonders,
        nightAtmos,
        eastern,
        ecology,
        alpine,
      });
    }
    camera.update(dt);
    sim.season = wonders.season;
    sim.update(dt);
    alpine.update(dt);
    ecology.update(dt);
    villageLife.update(dt);
    eastern.update(dt);
    wonders.update(dt);
    seasonal.update(dt);
    westernOcean.update(dt);
    climate.update(dt);
    finale.update(dt);
    nightAtmos.update(dt, camera.x);
    journal.update(dt);

    // 计算当前燃烧树木的平均 X（用于空间定位山火噼啪声）
    let fireAvgX;
    if (sim.activeFireCount > 0) {
      let sumX = 0, cnt = 0;
      for (let ti = 0; ti < sim.trees.length; ti++) {
        if (sim.trees[ti].fire > 0.05) { sumX += sim.trees[ti].x; cnt++; }
      }
      if (cnt > 0) fireAvgX = sumX / cnt;
    }

    const localRainInfo = sim.sampleLocalRainAudio(camera.x, camera.y, camera.zoom);

    audio.updateScene(dt, {
      camX: camera.x,
      camY: camera.y,
      zoom: camera.zoom,
      wind: sim.wind,
      rain: sim.rainAudioLevel,
      localRain: localRainInfo.level,
      rainPan: localRainInfo.pan,
      rainCloseness: localRainInfo.closeness,
      temp: sim.temperature,
      nightFactor: sim.nightFactor,
      duskFactor: sim.duskFactor,
      dawnFactor: sim.dawnFactor,
      sunsetFactor: sim.sunsetFactor,
      groundSnow: sim.groundSnow,
      flash: sim.flash,
      fireCount: sim.activeFireCount,
      fireAvgX,
      creekLevel: ecology.creekLevel,
      watershedFlow: alpine.watershedFlow,
      windmillAngle: sim.windmillAngle,
      wheelAngle: wonders.wheelAngle,
      auroraAlpha: wonders.auroraAlpha,
      festivalActive: finale.festivalActive,
      season: wonders.season,
    });

    iconSunMode.style.display = sim.isNight ? 'block' : 'none';
    iconMoonMode.style.display = sim.isNight ? 'none' : 'block';
    const curSeasonIdx = seasonal.getSeasonIndex();
    const sClasses = ['s-spring', 's-summer', 's-autumn', 's-winter'];
    for (let si = 0; si < 4; si++) {
      seasonIcons[si].style.display = si === curSeasonIdx ? 'block' : 'none';
      seasonPill.classList.toggle(sClasses[si], si === curSeasonIdx);
    }
    journalBadge.classList.toggle('visible', !journalOpen && journal.unseenCount > 0);

    saveAccum += dt;
    if (saveAccum >= 3.5) {
      saveAccum = 0;
      saveWorldState();
    }

    renderer.render(dt);
    requestAnimationFrame(loop);
  }

  // ==================== TRAE MCP App 统一业务控制门面（GUI 与 Agent 复用同一套引擎逻辑） ====================
  const SEASON_NAME_TO_IDX = {
    spring: 0,
    summer: 1,
    autumn: 2,
    'late-autumn': 2,
    winter: 3,
  };
  const SEASON_IDX_TO_NAME = ['spring', 'summer', 'late-autumn', 'winter'];
  const ZONE_ANCHORS = {
    bay:     { x: 560,  y: 550, zoom: 1.05, label: '西海湾灯塔' },
    harbor:  { x: 640,  y: 550, zoom: 1.05, label: '海港码头' },
    village: { x: 1260, y: 525, zoom: 1.08, label: '红瓦村落' },
    windmill:{ x: 1715, y: 515, zoom: 1.05, label: '大风车花房' },
    forest:  { x: 2440, y: 505, zoom: 1.02, label: '东境密林温泉' },
    lake:    { x: 3410, y: 472, zoom: 1.04, label: '高山天池' },
    alpine:  { x: 3560, y: 470, zoom: 0.98, label: '东境雪峰' },
    overview:{ x: 1520, y: 500, zoom: 0.72, label: '全景俯瞰' },
  };

  let narrationTimer = null;
  let lastNarrationCaption = '';
  let lastTimeOfDay = 'morning';

  function ensurePlayingForAgent() {
    if (introSequence.isBlockingGameplay()) {
      introSequence.skipping = false;
      introSequence.elapsed = introSequence.duration;
      introSequence.state = 'done';
      introSequence.openedFromGameplay = true;
      if (typeof introSequence._notifyStage === 'function') introSequence._notifyStage('done');
      hasEnteredValley = true;
      document.body.classList.remove('intro-active', 'menu-night');
    }
    hideHintOnce();
  }

  function showNarrationBanner(text) {
    const el = document.getElementById('traeNarration');
    if (!el || !text) return;
    lastNarrationCaption = String(text).trim();
    el.textContent = lastNarrationCaption;
    el.classList.add('visible');
    if (narrationTimer) clearTimeout(narrationTimer);
    narrationTimer = setTimeout(() => {
      el.classList.remove('visible');
    }, 6500);
  }

  function getZoneByX(wx) {
    if (wx < 860) return 'bay';
    if (wx < 1940) return 'village';
    if (wx < 3060) return 'forest';
    return 'alpine';
  }

  function inferCurrentTimeOfDay() {
    if (sim.directorOverrides && sim.directorOverrides.duskHold && sim.directorOverrides.sunHoldTimer > 0) {
      return 'dusk';
    }
    if (sim.isNight || sim.nightFactor > 0.65) return 'night';
    if (sim.dawnFactor > 0.42) return 'dawn';
    if (sim.sunsetFactor > 0.42) return 'sunset';
    if (sim.sun.y > 280) return 'morning';
    return 'noon';
  }

  function applyTimeOfDayValue(phaseInput) {
    const phase = String(phaseInput || 'noon').toLowerCase().trim();
    const anchorX = camera.targetX || camera.x || 1260;
    lastTimeOfDay = phase;
    if (sim.clearDirectorOverride) sim.clearDirectorOverride(['sun', 'dusk']);

    if (phase === 'dawn') {
      sim.setNightMode(false, anchorX);
      sim.sun.x = Math.max(2100, Math.min(sim.w - 300, anchorX + 680));
      sim.sun.y = 455;
      sim._dawnPulse = 1.0;
      sim.morningDew = Math.max(sim.morningDew, 0.88);
      if (sim.setDirectorOverride) sim.setDirectorOverride({ sunHoldY: 455, duskHold: false }, 60);
    } else if (phase === 'morning') {
      sim.setNightMode(false, anchorX);
      sim.sun.x = Math.max(400, Math.min(sim.w - 400, anchorX + 260));
      sim.sun.y = 305;
      sim._dawnPulse = 0.25;
      if (sim.setDirectorOverride) sim.setDirectorOverride({ sunHoldY: 305, duskHold: false }, 60);
    } else if (phase === 'noon') {
      sim.setNightMode(false, anchorX);
      sim.sun.x = Math.max(360, Math.min(sim.w - 360, anchorX));
      sim.sun.y = 190;
      sim._dawnPulse = 0;
    } else if (phase === 'sunset') {
      sim.setNightMode(false, anchorX);
      // 太阳偏西落向地平线：激发宫崎骏珊瑚琥珀晚霞，并温和锁住高度避免自动弹回正午
      sim.sun.x = Math.max(240, Math.min(1180, anchorX - 180));
      sim.sun.y = 492;
      sim._dawnPulse = 0;
      if (sim.setDirectorOverride) sim.setDirectorOverride({ sunHoldY: 492, duskHold: false }, 60);
    } else if (phase === 'dusk') {
      // 暮蓝时刻：保留珊瑚晚霞余晖，同时星河、蓝眼泪与许愿流星清晰可见
      sim.setNightMode(true, anchorX);
      sim.moon.x = Math.max(360, Math.min(sim.w - 360, anchorX));
      sim.moon.y = 185;
      sim.nightFactor = Math.max(sim.nightFactor, 0.56);
      if (sim.setDirectorOverride) sim.setDirectorOverride({ duskHold: true }, 60);
    } else {
      // night
      sim.setNightMode(true, anchorX);
      sim.moon.x = Math.max(360, Math.min(sim.w - 360, anchorX));
      sim.moon.y = 175;
    }
    saveWorldState();
    syncMenuControls();
    return phase;
  }

  function applySeasonValue(seasonInput) {
    let idx = 0;
    if (typeof seasonInput === 'number' && isFinite(seasonInput)) {
      idx = ((Math.floor(seasonInput) % 4) + 4) % 4;
    } else if (typeof seasonInput === 'string') {
      const key = seasonInput.toLowerCase().trim();
      idx = SEASON_NAME_TO_IDX[key] !== undefined ? SEASON_NAME_TO_IDX[key] : 0;
    }
    const hadSunHold = !!(sim.directorOverrides && (sim.directorOverrides.sunHoldY !== null || sim.directorOverrides.duskHold));
    const savedSunY = sim.sun.y;
    applyMenuSeasonPreview(idx);
    if (hadSunHold) {
      sim.sun.y = savedSunY;
    }
    saveWorldState();
    return SEASON_IDX_TO_NAME[idx];
  }

  function applyWeatherValues(w) {
    if (!w || typeof w !== 'object') return;
    const holdSec = typeof w.hold_ms === 'number' && isFinite(w.hold_ms) ? w.hold_ms / 1000 : 45;
    const ovPatch = {};

    if (typeof w.wind === 'number' && isFinite(w.wind)) {
      // 支持 [-1..1] 归一化风速或直接世界风速 [-280..280]
      const rawWind = Math.abs(w.wind) <= 1.2 ? w.wind * 220 : w.wind;
      const clampedWind = Math.max(-320, Math.min(320, rawWind));
      sim.playerWindBias = clampedWind;
      sim.wind = clampedWind;
      ovPatch.wind = clampedWind;
    }
    if (typeof w.fog === 'number' && isFinite(w.fog)) {
      const f = Math.max(0, Math.min(1, w.fog));
      wonders.mistDensity = f;
      ovPatch.fog = f;
    }
    if (typeof w.rain === 'number' && isFinite(w.rain)) {
      const r = Math.max(0, Math.min(1, w.rain));
      if (r <= 0.05) {
        for (let i = 0; i < sim.clouds.length; i++) {
          sim.clouds[i].squeezing = false;
          sim.clouds[i].autoPouring = false;
          sim.clouds[i].moisture = Math.min(sim.clouds[i].moisture, 0.52);
        }
      } else {
        const targetX = camera.targetX || camera.x;
        let nearCloud = null;
        let bestDist = Infinity;
        for (let i = 0; i < sim.clouds.length; i++) {
          const d = Math.abs(sim.clouds[i].x - targetX);
          if (d < bestDist) { bestDist = d; nearCloud = sim.clouds[i]; }
        }
        if (!nearCloud || bestDist > 420) {
          nearCloud = sim.spawnCloud(
            Math.max(120, Math.min(sim.w - 120, targetX)),
            165 + Math.random() * 40,
            0.92 + r * 0.48,
            66 + r * 26
          );
        }
        nearCloud.moisture = Math.max(nearCloud.moisture, 1.02 + r * 0.40);
        nearCloud.autoPouring = true;
      }
    }
    if (typeof w.temperature === 'number' && isFinite(w.temperature)) {
      const temp = Math.max(0.12, Math.min(0.95, w.temperature));
      const sunHeld = !!(sim.directorOverrides && sim.directorOverrides.sunHoldY !== null && sim.directorOverrides.sunHoldTimer > 0);
      if (!sim.isNight && !sunHeld) {
        sim.sun.y = Math.max(75, Math.min(410, 75 + (temp - 0.24) * 460));
      }
      sim.temperature = temp;
      ovPatch.temperature = temp;
    }
    if (sim.setDirectorOverride && Object.keys(ovPatch).length > 0) {
      sim.setDirectorOverride(ovPatch, holdSec);
    }
    saveWorldState();
  }

  function applyCameraMove(target) {
    if (!target) return;
    setCinemaTour(false);
    if (typeof target === 'string') {
      const anchor = ZONE_ANCHORS[target.toLowerCase()] || ZONE_ANCHORS.village;
      camera.focusOn(anchor.x, anchor.y, anchor.zoom);
      return;
    }
    const durMs = typeof target.duration_ms === 'number' && isFinite(target.duration_ms) ? target.duration_ms : null;
    if (typeof target.to === 'string' && ZONE_ANCHORS[target.to.toLowerCase()]) {
      const anchor = ZONE_ANCHORS[target.to.toLowerCase()];
      const z = typeof target.zoom === 'number' ? target.zoom : anchor.zoom;
      camera.focusOn(anchor.x, anchor.y, z, durMs);
      return;
    }
    const wx = typeof target.x === 'number' ? target.x : camera.targetX;
    const wy = typeof target.y === 'number' ? target.y : camera.targetY;
    const z = typeof target.zoom === 'number' ? target.zoom : null;
    camera.focusOn(wx, wy, z, durMs);
  }

  /** 地理绑定型事件的物理可见 X 区间与最佳观赏锚点（镜头不在视野内且未显式锁定机位时自动平滑运镜兜底） */
  const EVENT_VISIBILITY_RULES = {
    aurora: { minX: 2150, maxX: 4200, anchor: 'alpine' },
    whale_breach: { minX: 0, maxX: 980, anchor: 'bay' },
    dolphins: { minX: 0, maxX: 980, anchor: 'bay' },
    jellyfish_glow: { minX: 0, maxX: 980, anchor: 'bay' },
    onsen: { minX: 2150, maxX: 3050, anchor: 'forest' },
    glasshouse: { minX: 1250, maxX: 2200, anchor: 'windmill' },
    campfire: { minX: 820, maxX: 1920, anchor: 'village' },
    paper_boats: { minX: 600, maxX: 1650, anchor: 'village' },
    glider: { minX: 1450, maxX: 3850, anchor: 'forest' },
  };

  /** 独立触发存量生态与天象原子事件（全域事件尊重当前镜头；地理绑定事件视野外自动飞镜确保可见） */
  function triggerSceneEvent(eventName, count = 1, opts = {}) {
    ensurePlayingForAgent();
    const ev = String(eventName || '').trim().toLowerCase();
    const keepCamera = !!(opts && opts.keepCamera);

    const visRule = EVENT_VISIBILITY_RULES[ev];
    if (visRule && !keepCamera) {
      const curTargetX = camera.targetX || camera.x || 1260;
      if (curTargetX < visRule.minX || curTargetX > visRule.maxX) {
        applyCameraMove({ to: visRule.anchor, duration_ms: 950 });
      }
    }

    const focusX = camera.targetX || camera.x || 1260;

    switch (ev) {
      case 'meteor':
      case 'meteor_shower': {
        // 若当前为纯白昼，自动温柔转入暮蓝星光时刻以便清晰观赏流星
        if (sim.nightFactor < 0.32 && sim.duskFactor < 0.52) {
          applyTimeOfDayValue('dusk');
        }
        const n = ev === 'meteor_shower' ? Math.max(3, Math.min(6, count || 4)) : Math.max(1, Math.min(3, count || 1));
        for (let i = 0; i < n; i++) {
          const delay = i * 380;
          setTimeout(() => {
            if (!nightAtmos || !nightAtmos.spawnMeteor) return;
            const mx = Math.max(120, Math.min(sim.w - 140, (camera.targetX || camera.x || focusX) + (Math.random() - 0.5) * 460));
            const my = 72 + Math.random() * 140;
            nightAtmos.spawnMeteor(mx, my, true);
          }, delay);
        }
        return true;
      }
      case 'whale_breach': {
        if (westernOcean) {
          if (westernOcean.whale) {
            westernOcean.triggerBlueTearsBreach(westernOcean.whale);
          } else if (westernOcean.spawnWhale) {
            westernOcean.spawnWhale(260 + Math.random() * 90, true);
          }
          if (seasonal && seasonal.onBaySplash) {
            seasonal.onBaySplash(310, sim.getSeaY() + 18);
          }
        }
        return true;
      }
      case 'dolphins': {
        if (westernOcean && westernOcean.spawnDolphinPod) {
          westernOcean.spawnDolphinPod(260 + Math.random() * 120, sim.getSeaY() + 34, Math.random() < 0.5 ? 1 : -1, Math.max(2, Math.min(4, count || 3)));
        }
        return true;
      }
      case 'jellyfish_glow': {
        if (westernOcean && westernOcean.onWindGust) {
          westernOcean.onWindGust(340, sim.getSeaY() + 32, 180, -20);
          westernOcean.onWindGust(480, sim.getSeaY() + 28, -140, -15);
        }
        if (seasonal && seasonal.onBaySplash) {
          seasonal.onBaySplash(420, sim.getSeaY() + 16);
        }
        return true;
      }
      case 'fireflies': {
        if (sim.nightFactor < 0.45) applyTimeOfDayValue('dusk');
        applyWeatherValues({ rain: 0, temperature: Math.max(0.58, sim.temperature) });
        return true;
      }
      case 'lanterns': {
        if (sim.nightFactor < 0.45) applyTimeOfDayValue('night');
        applyWeatherValues({ rain: 0 });
        finale.triggerLanternCelebration(camera);
        return true;
      }
      case 'glider': {
        applyWeatherValues({ wind: Math.max(0.58, sim.wind / 220) });
        if (eastern && eastern.launchGlider) eastern.launchGlider();
        return true;
      }
      case 'rainbow': {
        if (sim.isNight) applyTimeOfDayValue('morning');
        const c = sim.spawnCloud(Math.max(160, Math.min(sim.w - 160, focusX + 90)), 165, 1.12, 76);
        c.autoPouring = true;
        if (ecology) ecology.rainbowAlpha = Math.max(ecology.rainbowAlpha || 0, 0.85);
        return true;
      }
      case 'sunshower': {
        if (sim.isNight) applyTimeOfDayValue('noon');
        applyWeatherValues({ temperature: 0.72 });
        const c = sim.spawnCloud(Math.max(160, Math.min(sim.w - 160, focusX)), 170, 1.06, 62);
        c.autoPouring = true;
        sim.sunshowerFactor = Math.max(sim.sunshowerFactor || 0, 0.65);
        return true;
      }
      case 'aurora': {
        if (sim.nightFactor < 0.5) applyTimeOfDayValue('night');
        sim.moon.x = Math.max(3200, Math.min(3900, camera.targetX || 3560));
        sim.moon.y = 170;
        applyWeatherValues({ rain: 0, temperature: 0.18 });
        if (wonders) wonders.auroraAlpha = Math.max(wonders.auroraAlpha || 0, 0.78);
        return true;
      }
      case 'onsen': {
        if (climate && climate.comboMemory) {
          climate.memory.cold = Math.max(climate.memory.cold || 0, 0.85);
          climate.memory.sunny = Math.max(climate.memory.sunny || 0, 0.85);
          climate.comboMemory.coldSunny = 0.95;
          climate.comboActive.coldSunny = true;
          if (climate.comboAdapt) climate.comboAdapt.coldSunny = Math.max(climate.comboAdapt.coldSunny || 0, 0.82);
        }
        return true;
      }
      case 'glasshouse': {
        if (climate && climate.comboMemory) {
          climate.memory.sunny = Math.max(climate.memory.sunny || 0, 0.85);
          climate.memory.wet = Math.max(climate.memory.wet || 0, 0.85);
          climate.comboMemory.sunnyWet = 0.95;
          climate.comboActive.sunnyWet = true;
          if (climate.comboAdapt) climate.comboAdapt.sunnyWet = Math.max(climate.comboAdapt.sunnyWet || 0, 0.82);
        }
        return true;
      }
      case 'lightning': {
        let bestCloud = null;
        let bestDist = Infinity;
        for (let i = 0; i < sim.clouds.length; i++) {
          const d = Math.abs(sim.clouds[i].x - focusX);
          if (d < bestDist) { bestDist = d; bestCloud = sim.clouds[i]; }
        }
        if (!bestCloud || bestDist > 520) {
          bestCloud = sim.spawnCloud(Math.max(140, Math.min(sim.w - 140, focusX)), 162, 1.12, 82);
        }
        sim.triggerLightning(bestCloud);
        return true;
      }
      case 'campfire': {
        applySeasonValue('late-autumn');
        if (sim.nightFactor < 0.45) applyTimeOfDayValue('night');
        applyWeatherValues({ rain: 0 });
        return true;
      }
      case 'paper_boats': {
        if (seasonal && seasonal.handleTap) {
          seasonal.handleTap(980, sim.getGroundY(980) + 10);
        }
        return true;
      }
      default:
        return false;
    }
  }

  function triggerWonderPreset(presetId) {
    ensurePlayingForAgent();
    const id = String(presetId || '').trim();
    const presetHandlers = {
      rainbow: () => {
        applySeasonValue('spring');
        applyTimeOfDayValue('morning');
        applyCameraMove('village');
        triggerSceneEvent('rainbow');
      },
      sunset: () => {
        applySeasonValue('late-autumn');
        applyCameraMove({ x: 1080, y: 470, zoom: 1.02 });
        applyTimeOfDayValue('sunset');
      },
      fireflies: () => {
        applySeasonValue('summer');
        applyTimeOfDayValue('night');
        applyWeatherValues({ rain: 0, temperature: 0.62 });
        applyCameraMove('village');
      },
      lowTide: () => {
        applySeasonValue('summer');
        applyCameraMove('bay');
        applyTimeOfDayValue('night');
        sim.moon.x = 460; sim.moon.y = 115;
      },
      snowman: () => {
        applySeasonValue('winter');
        applyTimeOfDayValue('morning');
        sim.groundSnow = Math.max(sim.groundSnow, 0.68);
        applyCameraMove('village');
        applyWeatherValues({ rain: 0.85, temperature: 0.22 });
      },
      alpineAurora: () => {
        applySeasonValue('winter');
        applyCameraMove('alpine');
        applyTimeOfDayValue('night');
        applyWeatherValues({ rain: 0, temperature: 0.20 });
        triggerSceneEvent('aurora');
      },
      orographicSnow: () => {
        applySeasonValue('winter');
        applyTimeOfDayValue('morning');
        applyCameraMove('alpine');
        applyWeatherValues({ wind: 0.72, temperature: 0.22 });
        const c = sim.spawnCloud(3360, 175, 1.15, 82);
        c.vx = 110;
        c.autoPouring = true;
      },
      cloudCascade: () => {
        applySeasonValue('spring');
        applyTimeOfDayValue('morning');
        applyCameraMove('lake');
        applyWeatherValues({ wind: 0.68, fog: 0.62 });
        const c = sim.spawnCloud(3520, 170, 0.96, 86);
        c.vx = 95;
      },
      skyLanterns: () => {
        applyCameraMove('village');
        triggerSceneEvent('lanterns');
      },
      sunshowerPrism: () => {
        applySeasonValue('summer');
        applyCameraMove('windmill');
        triggerSceneEvent('sunshower');
      },
      botanicalGlasshouse: () => {
        applySeasonValue('spring');
        applyTimeOfDayValue('morning');
        applyCameraMove('windmill');
        triggerSceneEvent('glasshouse');
      },
      alpineOnsen: () => {
        applySeasonValue('winter');
        applyTimeOfDayValue('morning');
        applyCameraMove('forest');
        triggerSceneEvent('onsen');
      },
      meteorWish: () => {
        if (sim.nightFactor < 0.35 && sim.duskFactor < 0.55) {
          applyTimeOfDayValue('dusk');
        }
        triggerSceneEvent('meteor_shower', 3);
      },
      morningDewFrost: () => {
        applySeasonValue('spring');
        applyCameraMove('village');
        applyTimeOfDayValue('dawn');
      },
      gliderDelivery: () => {
        applySeasonValue('spring');
        applyTimeOfDayValue('morning');
        applyCameraMove('forest');
        triggerSceneEvent('glider');
      },
    };
    if (presetHandlers[id]) {
      presetHandlers[id]();
      saveWorldState();
      return true;
    }
    // 兜底：若为 24 奇观中的任意 id，聚焦至其最佳观景坐标
    const def = journal.defs.find((d) => d.id === id);
    if (def) {
      camera.focusOn(def.focusX, def.focusY, 1.04);
      return true;
    }
    return false;
  }

  function restoreWorldSnapshot(snap) {
    if (!snap || typeof snap !== 'object') return;
    ensurePlayingForAgent();
    if (Array.isArray(snap.unlocked_wonders) && snap.unlocked_wonders.length > 0) {
      journal.importUnlockedIds(snap.unlocked_wonders);
    }
    if (snap.season) applySeasonValue(snap.season);
    if (snap.time_of_day) {
      applyTimeOfDayValue(snap.time_of_day);
    } else if (typeof snap.is_night === 'boolean') {
      sim.setNightMode(!!snap.is_night, camera.targetX || camera.x);
    }
    if (snap.camera) applyCameraMove(snap.camera);
    if (snap.weather) applyWeatherValues(snap.weather);
    if (typeof snap.cinema_tour === 'boolean') setCinemaTour(snap.cinema_tour);
  }

  function isSceneSettled() {
    const camOk = typeof camera.isSettled === 'function' ? camera.isSettled() : true;
    const ov = sim.directorOverrides;
    const duskBlueActive = !!(ov && ov.duskHold && ov.sunHoldTimer > 0);
    const targetNight = duskBlueActive ? 0.62 : (sim.isNight ? 1.0 : 0.0);
    const skyOk = Math.abs(sim.nightFactor - targetNight) < 0.08;
    return camOk && skyOk;
  }

  function getWorldSnapshot() {
    const sIdx = seasonal.getSeasonIndex();
    const unlockedIds = Object.keys(journal.unlocked);
    const ctxRunning = !!(audio.ctx && audio.ctx.state === 'running');
    return {
      season: SEASON_IDX_TO_NAME[sIdx] || 'spring',
      seasonIndex: sIdx,
      timeOfDay: inferCurrentTimeOfDay() || lastTimeOfDay,
      isNight: !!sim.isNight,
      temperature: Math.round(sim.temperature * 100) / 100,
      wind: Math.round(sim.wind),
      windNorm: Math.round(Math.max(-1, Math.min(1, sim.wind / 220)) * 100) / 100,
      rain: Math.round(sim.rainAudioLevel * 100) / 100,
      fog: Math.round((wonders.mistDensity || 0) * 100) / 100,
      groundSnow: Math.round(sim.groundSnow * 100) / 100,
      zone: getZoneByX(camera.x),
      camera: {
        x: Math.round(camera.x),
        y: Math.round(camera.y),
        zoom: Math.round(camera.zoom * 100) / 100,
      },
      cinemaMode: !!camera.cinematicMode,
      prosperity: Math.round(villageLife.prosperity * 10) / 10,
      villageTier: villageLife.tier,
      unlockedCount: unlockedIds.length,
      totalWonders: journal.defs.length,
      unlockedIds,
      audioContextRunning: ctxRunning,
      audioMuted: !!audio.muted,
      audioRunning: ctxRunning && !audio.muted,
    };
  }

  // 同步外部控制 API（供 director.js 与 traeBridge.js 复用）
  global.WeatherValleyAPI = {
    getSnapshot: getWorldSnapshot,
    ensurePlaying: ensurePlayingForAgent,
    setSeason: (s) => { ensurePlayingForAgent(); return applySeasonValue(s); },
    setTimeOfDay: (phase) => { ensurePlayingForAgent(); return applyTimeOfDayValue(phase); },
    setDayNight: (toNight) => {
      ensurePlayingForAgent();
      sim.setNightMode(!!toNight, camera.targetX || camera.x);
      saveWorldState();
      syncMenuControls();
    },
    setWeather: (w) => { ensurePlayingForAgent(); applyWeatherValues(w); },
    releaseWeatherLock: () => { if (sim.clearDirectorOverride) sim.clearDirectorOverride(null); },
    moveCamera: (target) => { ensurePlayingForAgent(); applyCameraMove(target); },
    setCinemaTour: (enabled) => { ensurePlayingForAgent(); setCinemaTour(!!enabled); },
    triggerEvent: (eventName, count, opts) => triggerSceneEvent(eventName, count, opts),
    restoreWorldSnapshot,
    isSceneSettled,
    launchLanterns: () => triggerSceneEvent('lanterns'),
    triggerLightning: () => triggerSceneEvent('lightning'),
    spawnCloud: (opts = {}) => {
      ensurePlayingForAgent();
      const cx = typeof opts.x === 'number' ? opts.x : (camera.targetX || camera.x);
      const cy = typeof opts.y === 'number' ? opts.y : 165;
      const m = typeof opts.moisture === 'number' ? opts.moisture : 0.85;
      const r = typeof opts.radius === 'number' ? opts.radius : 70;
      return sim.spawnCloud(cx, cy, m, r);
    },
    setAudioEnabled: (on) => {
      if (on) {
        audio.setMuted(false);
        audio.ensureInit();
      } else {
        audio.setMuted(true);
      }
      iconAudioOn.style.display = audio.muted ? 'none' : 'block';
      iconAudioOff.style.display = audio.muted ? 'block' : 'none';
      savePrefs();
      syncMenuControls();
    },
    unlockAudioOnGesture: () => {
      audio.ensureInit();
      if (audio.ensureRunning) audio.ensureRunning();
      return !!(audio.ctx && audio.ctx.state === 'running');
    },
    triggerWonderPreset,
    showNarration: showNarrationBanner,
    importUnlockedWonders: (ids) => {
      journal.importUnlockedIds(ids);
      syncMenuControls();
    },
    openPostcardPreview: (caption) => {
      ensurePlayingForAgent();
      if (journalOpen) closeJournal();
      audio.ensureInit();
      if (audio.playPostcardShutter) audio.playPostcardShutter();
      renderer.shutterFlash = 1.0;
      const cardCanvas = postcardExporter.composePostcard(caption || lastNarrationCaption || '');
      postcardStage.innerHTML = '';
      postcardStage.appendChild(cardCanvas);
      postcardOpen = true;
      postcardOverlay.classList.add('open');
      postcardOverlay.setAttribute('aria-hidden', 'false');
      btnPostcard.classList.add('active');
      return cardCanvas;
    },
    exportPostcardData: (caption = '') => {
      const card = postcardExporter.composePostcard(caption || lastNarrationCaption || '');
      const thumb = document.createElement('canvas');
      thumb.width = 480;
      thumb.height = 318;
      thumb.getContext('2d').drawImage(card, 0, 0, thumb.width, thumb.height);
      return {
        fullCanvas: card,
        thumbBase64: thumb.toDataURL('image/jpeg', 0.58).split(',')[1],
        snapshot: getWorldSnapshot(),
      };
    },
    onWonderUnlocked: null,
    onJournalCleared: null,
  };

  journal.onUnlock = (id, allIds) => {
    if (typeof global.WeatherValleyAPI.onWonderUnlocked === 'function') {
      global.WeatherValleyAPI.onWonderUnlocked(id, allIds, getWorldSnapshot());
    }
  };

  // ==================== Phase 3: 气候书签抽屉（双端一致：TRAE 走服务端持久化，浏览器走 safeStorage 降级） ====================
  const LOCAL_BOOKMARKS_KEY = 'weather_valley_v1_local_bookmarks';
  const DEFAULT_LOCAL_BOOKMARKS = [
    {
      id: 'preset-autumn-mist-lake',
      title: '深秋薄雾·天池听瀑',
      season: 'late-autumn',
      time_of_day: 'morning',
      is_night: false,
      weather: { fog: 0.45, rain: 0, wind: 0.18, temperature: 0.48 },
      camera: { to: 'lake' },
      note: '适合写作与深度专注的清冽秋日山泉白噪音',
    },
    {
      id: 'preset-winter-aurora-alpine',
      title: '高寒星夜·雪峰极光',
      season: 'winter',
      time_of_day: 'night',
      is_night: true,
      weather: { fog: 0.18, rain: 0, wind: 0.12, temperature: 0.18 },
      camera: { to: 'alpine' },
      note: '冬夜雪峰上空的绿紫水彩极光帷幕与静谧钢片琴',
    },
    {
      id: 'preset-summer-bay-lanterns',
      title: '仲夏海湾·萤火明月',
      season: 'summer',
      time_of_day: 'night',
      is_night: true,
      weather: { fog: 0.10, rain: 0, wind: 0.22, temperature: 0.62 },
      camera: { to: 'bay' },
      note: '夏夜潮汐退去后的海浪声与萤火虫灯塔画卷',
    },
  ];

  const SEASON_LABEL_CN = { spring: '春', summer: '夏', 'late-autumn': '深秋', winter: '冬' };
  const TOD_LABEL_CN = { dawn: '破晓', morning: '清晨', noon: '正午', sunset: '傍晚', dusk: '暮蓝', night: '星夜' };
  const ZONE_LABEL_CN = { bay: '西海湾', harbor: '海港', village: '村落', windmill: '风车坡', forest: '密林', lake: '天池', alpine: '雪峰', overview: '全景' };

  const btnTraeBookmark = document.getElementById('btnTraeBookmark');
  const btnTraeExpand = document.getElementById('btnTraeExpand');
  const audioUnlockPill = document.getElementById('traeAudioGate');
  const bookmarkOverlay = document.getElementById('bookmarkOverlay');
  const bookmarkLiveMeta = document.getElementById('bookmarkLiveMeta');
  const bookmarkCreateForm = document.getElementById('bookmarkCreateForm');
  const bookmarkTitleInput = document.getElementById('bookmarkTitleInput');
  const bookmarkListEl = document.getElementById('bookmarkList');
  const btnBookmarkClose = document.getElementById('btnBookmarkClose');
  const inspirationDock = document.getElementById('inspirationDock');
  const inspirationPopover = document.getElementById('inspirationPopover');
  const btnInspirationToggle = document.getElementById('btnInspirationToggle');
  const inspirationPromptForm = document.getElementById('inspirationPromptForm');
  const inspirationPromptInput = document.getElementById('inspirationPromptInput');

  function loadLocalBookmarks() {
    try {
      const raw = safeStore.getItem(LOCAL_BOOKMARKS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {}
    return DEFAULT_LOCAL_BOOKMARKS.map((b) => Object.assign({}, b));
  }

  function saveLocalBookmarks(list) {
    try {
      safeStore.setItem(LOCAL_BOOKMARKS_KEY, JSON.stringify(list));
    } catch (e) {}
  }

  async function fetchBookmarkList() {
    const bridge = global.WeatherValley && global.WeatherValley.traeBridge;
    if (bridge && bridge.isConnected && bridge.isConnected() && typeof bridge.listBookmarks === 'function') {
      const remote = await bridge.listBookmarks();
      if (Array.isArray(remote)) return remote;
    }
    return loadLocalBookmarks();
  }

  function applyLocalBookmark(bm) {
    if (!bm) return;
    const cmds = [{ op: 'set_season', value: bm.season || 'spring' }];
    if (bm.time_of_day) cmds.push({ op: 'set_time_of_day', value: { time_of_day: bm.time_of_day } });
    else cmds.push({ op: 'set_day_night', value: { isNight: !!bm.is_night } });
    if (bm.camera) cmds.push({ op: 'camera_move', value: bm.camera });
    if (bm.weather) cmds.push({ op: 'set_weather', value: bm.weather });
    const director = global.WeatherValley && global.WeatherValley.director;
    if (director && typeof director.runLocalSequence === 'function') {
      director.runLocalSequence(cmds, `已载入气候书签「${bm.title}」`);
    }
  }

  function renderBookmarkList(items) {
    if (!bookmarkListEl) return;
    bookmarkListEl.innerHTML = '';
    if (!items || items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'bookmark-empty';
      empty.textContent = '还没有收藏的微气候书签，在上方点「收藏此景」即可留下此刻山谷。';
      bookmarkListEl.appendChild(empty);
      return;
    }
    for (let i = 0; i < items.length; i++) {
      const bm = items[i];
      const card = document.createElement('div');
      card.className = 'bookmark-card';

      const info = document.createElement('div');
      info.className = 'bookmark-card-info';

      const nameEl = document.createElement('div');
      nameEl.className = 'bookmark-card-name';
      nameEl.textContent = bm.title || '未命名气候书签';

      const metaEl = document.createElement('div');
      metaEl.className = 'bookmark-card-meta';
      const sTxt = SEASON_LABEL_CN[bm.season] || bm.season || '春';
      const tTxt = TOD_LABEL_CN[bm.time_of_day] || (bm.is_night ? '星夜' : '白昼');
      const zKey = (bm.camera && bm.camera.to) || 'village';
      const zTxt = ZONE_LABEL_CN[zKey] || zKey;
      metaEl.textContent = `${sTxt} · ${tTxt} · ${zTxt}`;

      info.appendChild(nameEl);
      info.appendChild(metaEl);
      if (bm.note) {
        const noteEl = document.createElement('div');
        noteEl.className = 'bookmark-card-note';
        noteEl.textContent = bm.note;
        info.appendChild(noteEl);
      }

      const actions = document.createElement('div');
      actions.className = 'bookmark-card-actions';

      const goBtn = document.createElement('button');
      goBtn.className = 'bookmark-act-btn';
      goBtn.type = 'button';
      goBtn.textContent = '前往此景';
      goBtn.addEventListener('click', async () => {
        audio.ensureInit();
        closeBookmarkDrawer();
        const bridge = global.WeatherValley && global.WeatherValley.traeBridge;
        if (bridge && bridge.isConnected && bridge.isConnected() && typeof bridge.applyBookmark === 'function') {
          const ok = await bridge.applyBookmark(bm.id);
          if (ok) return;
        }
        applyLocalBookmark(bm);
      });

      const delBtn = document.createElement('button');
      delBtn.className = 'bookmark-del-btn';
      delBtn.type = 'button';
      delBtn.title = '删除此书签';
      delBtn.setAttribute('aria-label', '删除此书签');
      delBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>';
      delBtn.addEventListener('click', async () => {
        const bridge = global.WeatherValley && global.WeatherValley.traeBridge;
        if (bridge && bridge.isConnected && bridge.isConnected() && typeof bridge.deleteBookmark === 'function') {
          await bridge.deleteBookmark(bm.id);
        } else {
          const next = loadLocalBookmarks().filter((x) => x.id !== bm.id);
          saveLocalBookmarks(next);
        }
        const refreshed = await fetchBookmarkList();
        renderBookmarkList(refreshed);
        showNarrationBanner(`已删除书签「${bm.title}」`);
      });

      actions.appendChild(goBtn);
      actions.appendChild(delBtn);
      card.appendChild(info);
      card.appendChild(actions);
      bookmarkListEl.appendChild(card);
    }
  }

  async function openBookmarkDrawer() {
    if (!bookmarkOverlay) return;
    if (journalOpen) closeJournal();
    if (postcardOpen) closePostcard();
    if (inspirationOpen) setInspirationOpen(false);
    if (hudDrawerOpen) setHudDrawerOpen(false);
    audio.ensureInit();
    hideHintOnce();

    const snap = getWorldSnapshot();
    if (bookmarkLiveMeta) {
      const sTxt = SEASON_LABEL_CN[snap.season] || '春';
      const tTxt = TOD_LABEL_CN[snap.timeOfDay] || (snap.isNight ? '星夜' : '白昼');
      const zTxt = ZONE_LABEL_CN[snap.zone] || '山谷';
      bookmarkLiveMeta.textContent = `${sTxt} · ${tTxt} · ${zTxt}`;
    }
    bookmarkOpen = true;
    bookmarkOverlay.classList.add('open');
    bookmarkOverlay.setAttribute('aria-hidden', 'false');
    if (btnTraeBookmark) btnTraeBookmark.classList.add('active');
    if (bookmarkListEl) {
      bookmarkListEl.innerHTML = '<div class="bookmark-empty">正在读取气候书签…</div>';
    }
    const items = await fetchBookmarkList();
    if (bookmarkOpen) renderBookmarkList(items);
  }

  function closeBookmarkDrawer() {
    if (!bookmarkOverlay) return;
    bookmarkOpen = false;
    bookmarkOverlay.classList.remove('open');
    bookmarkOverlay.setAttribute('aria-hidden', 'true');
    if (btnTraeBookmark) btnTraeBookmark.classList.remove('active');
    scheduleMobileHudIdle();
  }

  function toggleBookmarkDrawer() {
    if (bookmarkOpen) closeBookmarkDrawer();
    else openBookmarkDrawer();
  }

  if (btnTraeBookmark) {
    btnTraeBookmark.addEventListener('click', () => {
      toggleBookmarkDrawer();
    });
  }
  if (btnBookmarkClose) {
    btnBookmarkClose.addEventListener('click', closeBookmarkDrawer);
  }
  if (bookmarkOverlay) {
    bookmarkOverlay.addEventListener('click', (e) => {
      if (e.target === bookmarkOverlay) closeBookmarkDrawer();
    });
  }
  if (bookmarkCreateForm) {
    bookmarkCreateForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      audio.ensureInit();
      const snap = getWorldSnapshot();
      const sTxt = SEASON_LABEL_CN[snap.season] || '山谷';
      const tTxt = TOD_LABEL_CN[snap.timeOfDay] || (snap.isNight ? '夜' : '日');
      const zTxt = ZONE_LABEL_CN[snap.zone] || '山谷';
      const rawTitle = bookmarkTitleInput ? bookmarkTitleInput.value.trim() : '';
      const title = rawTitle || `${sTxt}${tTxt}·${zTxt}微气候`;
      const payload = {
        title,
        season: snap.season,
        time_of_day: snap.timeOfDay,
        is_night: snap.isNight,
        weather: {
          fog: snap.fog,
          rain: snap.rain,
          wind: snap.windNorm,
          temperature: snap.temperature,
        },
        camera: {
          to: snap.zone,
          x: snap.camera.x,
          y: snap.camera.y,
          zoom: snap.camera.zoom,
        },
        note: `已解锁 ${snap.unlockedCount}/${snap.totalWonders} 枚奇观`,
      };

      const bridge = global.WeatherValley && global.WeatherValley.traeBridge;
      let saved = null;
      if (bridge && bridge.isConnected && bridge.isConnected() && typeof bridge.saveBookmark === 'function') {
        saved = await bridge.saveBookmark(payload);
      } else {
        const list = loadLocalBookmarks();
        saved = Object.assign({ id: 'local-' + Date.now() }, payload);
        list.unshift(saved);
        saveLocalBookmarks(list);
      }

      if (bookmarkTitleInput) bookmarkTitleInput.value = '';
      const refreshed = await fetchBookmarkList();
      renderBookmarkList(refreshed);
      if (audio.playWishChime) audio.playWishChime();
      showNarrationBanner(saved ? `已收藏气候书签「${title}」` : '书签收藏失败，请重试');
    });
  }

  // ==================== Phase 3: 左下角手绘灵感胶囊（手势导引 + 一键微演出） ====================
  function setInspirationOpen(open) {
    inspirationOpen = !!open;
    if (inspirationDock) inspirationDock.classList.toggle('open', inspirationOpen);
    if (inspirationPopover) inspirationPopover.setAttribute('aria-hidden', inspirationOpen ? 'false' : 'true');
    if (btnInspirationToggle) btnInspirationToggle.setAttribute('aria-expanded', inspirationOpen ? 'true' : 'false');
  }

  function runInspirationAction(key) {
    audio.ensureInit();
    hideHintOnce();
    setInspirationOpen(false);
    const director = global.WeatherValley && global.WeatherValley.director;

    switch (key) {
      case 'hand:sunset':
        ensurePlayingForAgent();
        applySeasonValue('late-autumn');
        applyTimeOfDayValue('morning');
        applyCameraMove({ to: 'village', duration_ms: 850 });
        showNarrationBanner('试试亲手抓住太阳缓缓拉向西海地平线，亲手染出宫崎骏珊瑚晚霞。');
        break;
      case 'hand:thunder':
        ensurePlayingForAgent();
        applySeasonValue('summer');
        applyCameraMove({ to: 'forest', duration_ms: 850 });
        sim.spawnCloud(2220, 175, 1.05, 84);
        showNarrationBanner('试试双击树林上空的浓云劈雷引火，再立刻拖云长按降雨灭火救援！');
        break;
      case 'hand:glider':
        ensurePlayingForAgent();
        applySeasonValue('spring');
        applyTimeOfDayValue('morning');
        applyCameraMove({ to: 'windmill', duration_ms: 850 });
        if (eastern && eastern.launchGlider) eastern.launchGlider();
        showNarrationBanner('滑翔翼已起飞！向右划空掀风，一路托举它飞往东境雪山气象小屋。');
        break;
      case 'hand:whale':
        ensurePlayingForAgent();
        applySeasonValue('summer');
        applyTimeOfDayValue('night');
        applyCameraMove({ to: 'bay', duration_ms: 850 });
        showNarrationBanner('来到夏夜西海湾了：轻点海面唤起蓝眼泪跃鲸，或划风吹亮浅湾荧光水母！');
        break;
      case 'show:bay_sunset_meteor':
        if (director && director.runLocalSequence) {
          director.runLocalSequence(
            [
              { op: 'camera_move', value: { to: 'bay', duration_ms: 950 } },
              { op: 'set_season', value: 'summer' },
              { op: 'set_time_of_day', value: { time_of_day: 'sunset' } },
              { op: 'set_weather', value: { wind: 0.78, rain: 0, fog: 0.12, temperature: 0.72 } },
              { op: 'wait', value: { duration_ms: 2800 } },
              { op: 'set_time_of_day', value: { time_of_day: 'dusk' } },
              { op: 'trigger_event', value: { event: 'meteor_shower', count: 4 } },
              { op: 'trigger_event', value: { event: 'whale_breach' } },
            ],
            '先在夏末海湾吹一阵傍晚大风，晚霞刚沉海便接来海湾流星雨与蓝眼泪跃鲸。'
          );
        }
        break;
      case 'show:winter_aurora_onsen':
        if (director && director.runLocalSequence) {
          director.runLocalSequence(
            [
              { op: 'set_season', value: 'winter' },
              { op: 'camera_move', value: { to: 'alpine', duration_ms: 1000 } },
              { op: 'set_time_of_day', value: { time_of_day: 'night' } },
              { op: 'set_weather', value: { wind: 0.12, rain: 0, fog: 0.18, temperature: 0.18 } },
              { op: 'trigger_event', value: { event: 'aurora' } },
              { op: 'trigger_event', value: { event: 'onsen' } },
            ],
            '冬夜雪峰极光已亮起，你也可以往西漫游去密林边探访暖雾温泉，或点夜空唤流星。'
          );
        }
        break;
      case 'show:autumn_mist_focus':
        if (director && director.runLocalSequence) {
          director.runLocalSequence(
            [
              { op: 'set_season', value: 'late-autumn' },
              { op: 'set_time_of_day', value: { time_of_day: 'morning' } },
              { op: 'camera_move', value: { to: 'lake', duration_ms: 1000 } },
              { op: 'set_weather', value: { fog: 0.48, rain: 0, wind: 0.16, temperature: 0.48 } },
            ],
            '深秋薄雾与天池飞瀑已就绪，划风可随时拨开山岚，或开启电影慢巡游陪伴专注。'
          );
        }
        break;
      case 'show:spring_rainbow_glass':
        if (director && director.runLocalSequence) {
          director.runLocalSequence(
            [
              { op: 'set_season', value: 'spring' },
              { op: 'set_time_of_day', value: { time_of_day: 'morning' } },
              { op: 'camera_move', value: { to: 'windmill', duration_ms: 950 } },
              { op: 'trigger_event', value: { event: 'glasshouse' } },
              { op: 'trigger_event', value: { event: 'rainbow' } },
            ],
            '春雨初霁，风车旁的水彩玻璃花房与双彩虹已为你绽放，轻点微虹还能催开野花。'
          );
        }
        break;
      default:
        break;
    }
  }

  /** 本地轻量中文意图导演解析器（独立浏览器模式或 TRAE Host 不支持 sendMessage 时无缝兜底） */
  function parseNaturalScenePrompt(rawText) {
    const t = String(rawText || '').trim();
    if (!t) return null;

    let season = null;
    if (/冬|严寒|雪季|冰灯/.test(t)) season = 'winter';
    else if (/秋|深秋|红叶|落叶|枫|篝火/.test(t)) season = 'late-autumn';
    else if (/夏|盛夏|仲夏|暑|蓝眼泪/.test(t)) season = 'summer';
    else if (/春|樱|花房|桃花|踏青/.test(t)) season = 'spring';

    let tod = null;
    if (/破晓|黎明|日出|拂晓/.test(t)) tod = 'dawn';
    else if (/清晨|早晨|早上|晨雾/.test(t)) tod = 'morning';
    else if (/正午|中午|烈日|大晴天/.test(t)) tod = 'noon';
    else if (/傍晚|黄昏|落日|夕阳|晚霞|火烧云/.test(t)) tod = 'sunset';
    else if (/暮蓝|薄暮|刚入夜/.test(t)) tod = 'dusk';
    else if (/夜|星空|星夜|月夜|深夜|晚上|月光/.test(t)) tod = 'night';

    let zone = null;
    if (/海边|海湾|大海|沙滩|退潮|鲸|海豚|水母|蓝眼泪/.test(t)) zone = 'bay';
    else if (/港口|海港|码头|灯塔|商船/.test(t)) zone = 'harbor';
    else if (/雪峰|雪山|高山|山顶|极光/.test(t)) zone = 'alpine';
    else if (/天池|山湖|瀑布|听瀑/.test(t)) zone = 'lake';
    else if (/密林|森林|树林|林间|温泉|梅花鹿/.test(t)) zone = 'forest';
    else if (/风车|麦田|花房|玻璃房/.test(t)) zone = 'windmill';
    else if (/村落|农舍|石桥|村庄|村子|面包|钟楼|广场/.test(t)) zone = 'village';
    else if (/全景|俯瞰|全图/.test(t)) zone = 'overview';

    const weather = {};
    let hasWeather = false;
    const isWestWind = /西风/.test(t);
    if (/狂风|大风|强风|风大|风拉大|风要大/.test(t)) {
      weather.wind = isWestWind ? -0.82 : 0.80;
      hasWeather = true;
    } else if (/微风|轻风|和风|清风/.test(t)) {
      weather.wind = isWestWind ? -0.25 : 0.25;
      hasWeather = true;
    } else if (/无风|静风|停风/.test(t)) {
      weather.wind = 0;
      hasWeather = true;
    }

    if (/暴雨|大雨|倾盆/.test(t)) {
      weather.rain = 0.90;
      hasWeather = true;
    } else if (/小雨|微雨|细雨|阵雨|下雨|降雨/.test(t)) {
      weather.rain = 0.55;
      hasWeather = true;
    } else if (/停雨|无雨|放晴|晴空|晴朗/.test(t)) {
      weather.rain = 0;
      hasWeather = true;
    }

    if (/下雪|大雪|飘雪|飞雪/.test(t)) {
      if (!season) season = 'winter';
      weather.rain = 0.80;
      weather.temperature = 0.18;
      hasWeather = true;
    }

    if (/浓雾|大雾|云海/.test(t)) {
      weather.fog = 0.75;
      hasWeather = true;
    } else if (/薄雾|微雾|晨雾|雾/.test(t)) {
      weather.fog = 0.42;
      hasWeather = true;
    } else if (/无雾|散雾/.test(t)) {
      weather.fog = 0;
      hasWeather = true;
    }

    if (/严寒|冰冷|寒冷|很冷/.test(t)) {
      weather.temperature = 0.18;
      hasWeather = true;
    } else if (/炎热|酷暑|很热|暖阳/.test(t)) {
      weather.temperature = 0.76;
      hasWeather = true;
    }

    const events = [];
    if (/流星雨/.test(t)) events.push({ event: 'meteor_shower', count: 4 });
    else if (/流星|许愿星/.test(t)) events.push({ event: 'meteor', count: 2 });
    if (/跃鲸|鲸鱼|蓝眼泪/.test(t)) events.push({ event: 'whale_breach' });
    if (/海豚/.test(t)) events.push({ event: 'dolphins', count: 3 });
    if (/水母/.test(t)) events.push({ event: 'jellyfish_glow' });
    if (/萤火/.test(t)) events.push({ event: 'fireflies' });
    if (/孔明灯|天灯/.test(t)) events.push({ event: 'lanterns' });
    if (/滑翔/.test(t)) events.push({ event: 'glider' });
    if (/太阳雨/.test(t)) events.push({ event: 'sunshower' });
    else if (/彩虹|双虹/.test(t)) events.push({ event: 'rainbow' });
    if (/极光/.test(t)) events.push({ event: 'aurora' });
    if (/温泉/.test(t)) events.push({ event: 'onsen' });
    if (/花房|温室/.test(t)) events.push({ event: 'glasshouse' });
    if (/闪电|打雷|劈雷|雷电/.test(t)) events.push({ event: 'lightning' });
    if (/篝火/.test(t)) events.push({ event: 'campfire' });
    if (/纸船/.test(t)) events.push({ event: 'paper_boats' });

    const wantsPostcard = /明信片|拍照|留念|截屏/.test(t);
    const wantsTour = /巡游|电影模式|慢巡/.test(t);

    const commands = [];
    if (zone) commands.push({ op: 'camera_move', value: { to: zone, duration_ms: 950 } });
    if (season) commands.push({ op: 'set_season', value: season });

    const hasNightEvent = events.some((e) =>
      ['meteor', 'meteor_shower', 'aurora', 'fireflies', 'lanterns', 'whale_breach'].includes(e.event)
    );

    // 跨时段浪漫微演出：傍晚 + 夜间星象彩蛋 -> 先赏晚霞 2.6 秒，再入暮蓝星夜触发彩蛋
    if (tod === 'sunset' && hasNightEvent) {
      commands.push({ op: 'set_time_of_day', value: { time_of_day: 'sunset' } });
      if (hasWeather) commands.push({ op: 'set_weather', value: weather });
      commands.push({ op: 'wait', value: { duration_ms: 2600 } });
      commands.push({ op: 'set_time_of_day', value: { time_of_day: 'dusk' } });
    } else {
      if (tod) commands.push({ op: 'set_time_of_day', value: { time_of_day: tod } });
      if (hasWeather) commands.push({ op: 'set_weather', value: weather });
    }

    for (let i = 0; i < events.length; i++) {
      commands.push({ op: 'trigger_event', value: events[i] });
    }
    if (wantsTour) commands.push({ op: 'cinema_tour', value: { enabled: true } });
    if (wantsPostcard) {
      commands.push({ op: 'settle', value: { timeout_ms: 2200 } });
      commands.push({ op: 'open_postcard', value: { caption: t.slice(0, 32) } });
    }

    if (commands.length > 0) {
      return { commands, narration: `正在为你呈现：「${t.slice(0, 34)}」` };
    }

    // 第 4 层兜底：越界极端天象 / 地貌的意象平替 + 透明说明
    if (/龙卷风|台风|飓风|风暴|暴风雨/.test(t)) {
      return {
        commands: [
          { op: 'set_weather', value: { wind: 0.92, rain: 0.92, fog: 0.22 } },
          { op: 'trigger_event', value: { event: 'lightning' } },
        ],
        narration: '山谷没有龙卷风，已先为你卷起最强雷暴大风——在天空快速交叉划风还可亲手卷出微旋风！',
      };
    }
    if (/火山|岩浆|熔岩|烈焰/.test(t)) {
      return {
        commands: [
          { op: 'camera_move', value: { to: 'village', duration_ms: 950 } },
          { op: 'set_season', value: 'late-autumn' },
          { op: 'set_time_of_day', value: { time_of_day: 'sunset' } },
          { op: 'trigger_event', value: { event: 'campfire' } },
        ],
        narration: '山谷暂没有火山，先以深秋珊瑚火烧云与村落暖焰代景；也可漫游海湾、密林与雪峰。',
      };
    }
    if (/宇宙|星海|银河|太空/.test(t)) {
      return {
        commands: [
          { op: 'camera_move', value: { to: 'alpine', duration_ms: 950 } },
          { op: 'set_season', value: 'winter' },
          { op: 'set_time_of_day', value: { time_of_day: 'night' } },
          { op: 'trigger_event', value: { event: 'aurora' } },
          { op: 'trigger_event', value: { event: 'meteor_shower', count: 4 } },
        ],
        narration: '已带你来到雪峰星河下，极光与流星雨正铺满夜空；点夜空还能继续许愿唤流星。',
      };
    }
    if (/沙漠|金字塔|草原|都市|城市|车站|火车/.test(t)) {
      return {
        commands: [
          { op: 'camera_move', value: { to: 'overview', duration_ms: 1000 } },
        ],
        narration: '当前山谷包含西海湾、村落、东境密林与雪峰天池四重景域，先为你展开全景挑一处去逛逛吧。',
      };
    }

    // 第 3 层兜底：情绪 / 抽象氛围词自动匹配微气候舞台
    if (/专注|写代码|工作|学习|办公|读书|安静/.test(t)) {
      return {
        commands: [
          { op: 'set_season', value: 'late-autumn' },
          { op: 'set_time_of_day', value: { time_of_day: 'morning' } },
          { op: 'camera_move', value: { to: 'lake', duration_ms: 950 } },
          { op: 'set_weather', value: { fog: 0.45, rain: 0, wind: 0.16, temperature: 0.48 } },
        ],
        narration: '为你备好了深秋薄雾与天池清泉白噪音，适合安静专注；按 T 可开启纯画幅慢巡游。',
      };
    }
    if (/累|焦虑|烦|难过|心情不好|解压|放松|治愈|散心|发呆|休息/.test(t)) {
      return {
        commands: [
          { op: 'set_season', value: 'summer' },
          { op: 'camera_move', value: { to: 'bay', duration_ms: 950 } },
          { op: 'set_time_of_day', value: { time_of_day: 'night' } },
          { op: 'set_weather', value: { fog: 0.12, rain: 0, wind: 0.22, temperature: 0.62 } },
          { op: 'trigger_event', value: { event: 'whale_breach' } },
          { op: 'trigger_event', value: { event: 'jellyfish_glow' } },
        ],
        narration: '歇一会儿吧——带你来夏夜西海听浪，蓝眼泪跃鲸与荧光水母正轻轻亮起。',
      };
    }
    if (/睡前|助眠|失眠|晚安/.test(t)) {
      return {
        commands: [
          { op: 'set_season', value: 'late-autumn' },
          { op: 'camera_move', value: { to: 'village', duration_ms: 950 } },
          { op: 'set_time_of_day', value: { time_of_day: 'night' } },
          { op: 'set_weather', value: { fog: 0.35, rain: 0.42, wind: 0.10, temperature: 0.46 } },
        ],
        narration: '夜雨轻轻落过红瓦屋檐，伴着山谷炉火与微雨声，祝你晚安。',
      };
    }
    if (/浪漫|心动|约会|温柔|唯美/.test(t)) {
      return {
        commands: [
          { op: 'camera_move', value: { to: 'bay', duration_ms: 950 } },
          { op: 'set_season', value: 'summer' },
          { op: 'set_time_of_day', value: { time_of_day: 'sunset' } },
          { op: 'set_weather', value: { wind: 0.45, rain: 0, fog: 0.14 } },
          { op: 'wait', value: { duration_ms: 2600 } },
          { op: 'set_time_of_day', value: { time_of_day: 'dusk' } },
          { op: 'trigger_event', value: { event: 'meteor_shower', count: 4 } },
        ],
        narration: '先留一抹海湾珊瑚晚霞，转入暮蓝星夜为你接下四颗许愿流星。',
      };
    }
    if (/热闹|开心|庆祝|节日|派对/.test(t)) {
      return {
        commands: [
          { op: 'camera_move', value: { to: 'village', duration_ms: 950 } },
          { op: 'set_time_of_day', value: { time_of_day: 'night' } },
          { op: 'trigger_event', value: { event: 'lanterns' } },
        ],
        narration: '满天祈愿孔明灯已从村落升起！划空掀风还能亲手引导温暖灯河穿越山谷。',
      };
    }

    return null;
  }

  if (inspirationPromptForm && inspirationPromptInput) {
    inspirationPromptForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      audio.ensureInit();
      hideHintOnce();
      const text = inspirationPromptInput.value.trim();
      if (!text) return;
      inspirationPromptInput.value = '';
      setInspirationOpen(false);
      if (typeof inspirationPromptInput.blur === 'function') inspirationPromptInput.blur();

      const bridge = global.WeatherValley && global.WeatherValley.traeBridge;
      if (bridge && bridge.isConnected && bridge.isConnected() && typeof bridge.sendPromptToTrae === 'function') {
        showNarrationBanner(`已传给 TRAE 导演：「${text.slice(0, 28)}」…`);
        const sentRes = await bridge.sendPromptToTrae(text);
        if (sentRes && sentRes.sent) return;
      }

      // 独立浏览器打开或 Host 未开放 sendMessage 时，无缝降级为内置中文意图+情绪+越界平替导演秒级演出
      const parsed = parseNaturalScenePrompt(text);
      const director = global.WeatherValley && global.WeatherValley.director;
      if (parsed && parsed.commands && director && typeof director.runLocalSequence === 'function') {
        director.runLocalSequence(parsed.commands, parsed.narration || `正在为你呈现：「${text.slice(0, 34)}」`);
      } else {
        showNarrationBanner('山谷支持西海湾/村落/密林/雪峰与四季晨昏，试试说“我想看极光”“写代码好累”或“海边晚霞流星”吧。');
      }
    });
  }

  if (btnInspirationToggle) {
    btnInspirationToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      audio.ensureInit();
      setInspirationOpen(!inspirationOpen);
    });
  }
  if (inspirationPopover) {
    inspirationPopover.addEventListener('click', (e) => {
      const chip = e.target && e.target.closest ? e.target.closest('.insp-chip[data-insp]') : null;
      if (chip) {
        runInspirationAction(chip.getAttribute('data-insp'));
      }
    });
  }

  if (btnTraeExpand) {
    btnTraeExpand.addEventListener('click', () => {
      audio.ensureInit();
      const bridge = global.WeatherValley && global.WeatherValley.traeBridge;
      if (bridge && typeof bridge.toggleExpandMode === 'function') {
        bridge.toggleExpandMode();
      }
    });
  }
  if (audioUnlockPill) {
    audioUnlockPill.addEventListener('click', () => {
      audio.ensureInit();
      if (audio.ensureRunning) audio.ensureRunning();
      audioUnlockPill.classList.remove('visible');
    });
  }

  requestAnimationFrame(loop);
})(window);
