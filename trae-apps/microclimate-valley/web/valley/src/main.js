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

  const safeStore = global.WeatherValley.safeStorage;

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
    btnHandMode.setAttribute('aria-pressed', String(handPanMode));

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
  });

  // ==================== 水彩明信片拍摄预览与导出 ====================
  function openPostcard() {
    if (journalOpen) closeJournal();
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
    if (journalOpen || postcardOpen) return;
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
      input.offsetX = sim.sun.x - wPos.x;
      input.offsetY = sim.sun.y - wPos.y;
    } else if (hit && hit.type === 'moon') {
      canvas.classList.add('grabbing');
      input.mode = 'moon';
      input.target = sim.moon;
      sim.moon.grabbed = true;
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
      if (!introSequence.isBlockingGameplay() && !journalOpen && !postcardOpen && !handPanMode && !keys.space) {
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
      if (introSequence.isBlockingGameplay() || journalOpen || postcardOpen) return;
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
    if (hudDrawerOpen || journalOpen || postcardOpen || introSequence.isBlockingGameplay() || camera.cinematicMode) {
      document.body.classList.remove('hud-idle');
      return;
    }
    hudIdleTimer = setTimeout(() => {
      if (!hudDrawerOpen && !journalOpen && !postcardOpen && !introSequence.isBlockingGameplay() && !camera.cinematicMode) {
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
    if (e.target?.tagName === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return;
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
      if (camera.cinematicMode) { setCinemaTour(false); return; }
      if (postcardOpen) { closePostcard(); return; }
      if (journalOpen) { closeJournal(); return; }
      releaseSinglePointerAction();
      introSequence.openMenu(true);
      syncMenuControls();
      return;
    }
    if (e.key === 't' || e.key === 'T') {
      if (!journalOpen && !postcardOpen) {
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
    if (journalOpen || postcardOpen) return;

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
    if (document.body && !document.body.classList.contains('mobile-compact-hud') && hudDrawerOpen) {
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
        // Keep the user's focus across panel / fullscreen resizing. Camera.resize clamps bounds.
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
  let disposed = false;
  function loop(now) {
    if (disposed) return;
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    // 键盘平滑漫游
    if (!introSequence.isBlockingGameplay() && !journalOpen && !postcardOpen) {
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

  function ensurePlayingForAgent() {
    if (introSequence.isBlockingGameplay()) {
      introSequence.skipToMenu();
      introSequence.beginEnter('play');
      introSequence.stage = 'done';
      introSequence.state = 'done';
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

  function applySeasonValue(seasonInput) {
    let idx = 0;
    if (typeof seasonInput === 'number' && isFinite(seasonInput)) {
      idx = ((Math.floor(seasonInput) % 4) + 4) % 4;
    } else if (typeof seasonInput === 'string') {
      const key = seasonInput.toLowerCase().trim();
      idx = SEASON_NAME_TO_IDX[key] !== undefined ? SEASON_NAME_TO_IDX[key] : 0;
    }
    applyMenuSeasonPreview(idx);
    saveWorldState();
    return SEASON_IDX_TO_NAME[idx];
  }

  function applyWeatherValues(w) {
    if (!w || typeof w !== 'object') return;
    if (typeof w.wind === 'number' && isFinite(w.wind)) {
      // 书签记录总风速，回放时只将与自然风的差额作为手势偏置。
      const rawWind = Math.abs(w.wind) <= 1 ? w.wind * 220 : w.wind;
      const breeze = Number.isFinite(sim.breezeWind) ? sim.breezeWind : 0;
      sim.playerWindBias = Math.max(-320, Math.min(320, rawWind - breeze));
      sim.wind = Math.max(-340, Math.min(340, breeze + sim.playerWindBias));
      sim.targetWind = sim.wind;
    }
    if (typeof w.fog === 'number' && isFinite(w.fog)) {
      const f = Math.max(0, Math.min(1, w.fog));
      wonders.mistDensity = f;
    }
    if (typeof w.rain === 'number' && isFinite(w.rain)) {
      const r = Math.max(0, Math.min(1, w.rain));
      sim.rainAudioLevel = r;
      if (r <= 0.05) {
        for (let i = 0; i < sim.clouds.length; i++) {
          sim.clouds[i].squeezing = false;
          sim.clouds[i].autoPouring = false;
          sim.clouds[i].moisture = Math.min(sim.clouds[i].moisture, 0.52);
        }
      } else {
        const targetX = camera.targetX;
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
            0.85 + r * 0.45,
            66 + r * 26
          );
        }
        nearCloud.moisture = Math.max(nearCloud.moisture, 0.96 + r * 0.35);
        nearCloud.autoPouring = true;
      }
    }
    if (typeof w.temperature === 'number' && isFinite(w.temperature)) {
      const temp = Math.max(0.12, Math.min(0.95, w.temperature));
      if (!sim.isNight) {
        sim.sun.y = Math.max(75, Math.min(410, 75 + (temp - 0.24) * 460));
      }
      sim.temperature = temp;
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
    // 书签附带的区域只用于补足缺失的字段，不能覆盖玩家的实际机位。
    const anchor = typeof target.to === 'string' ? ZONE_ANCHORS[target.to.toLowerCase()] : null;
    const wx = Number.isFinite(target.x) ? target.x : (anchor ? anchor.x : camera.targetX);
    const wy = Number.isFinite(target.y) ? target.y : (anchor ? anchor.y : camera.targetY);
    const z = Number.isFinite(target.zoom) ? target.zoom : (anchor ? anchor.zoom : null);
    camera.focusOn(wx, wy, z);
  }

  function triggerWonderPreset(presetId) {
    ensurePlayingForAgent();
    const id = String(presetId || '').trim();
    const presetHandlers = {
      rainbow: () => {
        sim.setNightMode(false, 1280);
        applySeasonValue('spring');
        sim.sun.x = 1120; sim.sun.y = 225;
        applyCameraMove('village');
        const c = sim.spawnCloud(1460, 165, 1.18, 78);
        c.autoPouring = true;
        if (ecology) ecology.rainbowAlpha = Math.max(ecology.rainbowAlpha || 0, 0.72);
      },
      sunset: () => {
        sim.setNightMode(false, 880);
        applySeasonValue('late-autumn');
        sim.sun.x = 760; sim.sun.y = 485;
        applyCameraMove({ x: 1080, y: 470, zoom: 1.02 });
      },
      fireflies: () => {
        applySeasonValue('summer');
        sim.setNightMode(true, 1380);
        sim.moon.x = 1380; sim.moon.y = 185;
        applyWeatherValues({ rain: 0, temperature: 0.62 });
        applyCameraMove('village');
      },
      lowTide: () => {
        applySeasonValue('summer');
        sim.setNightMode(true, 460);
        sim.moon.x = 460; sim.moon.y = 115;
        applyCameraMove('bay');
      },
      snowman: () => {
        applySeasonValue('winter');
        sim.setNightMode(false, 1220);
        sim.sun.y = 115;
        sim.temperature = 0.22;
        sim.groundSnow = Math.max(sim.groundSnow, 0.68);
        applyWeatherValues({ rain: 0.85 });
        applyCameraMove('village');
      },
      alpineAurora: () => {
        applySeasonValue('winter');
        sim.setNightMode(true, 3560);
        sim.moon.x = 3560; sim.moon.y = 170;
        sim.temperature = 0.20;
        applyCameraMove('alpine');
      },
      orographicSnow: () => {
        applySeasonValue('winter');
        sim.setNightMode(false, 3560);
        sim.sun.y = 120;
        sim.temperature = 0.22;
        applyWeatherValues({ wind: 0.72 });
        const c = sim.spawnCloud(3360, 175, 1.12, 82);
        c.vx = 110;
        c.autoPouring = true;
        applyCameraMove('alpine');
      },
      cloudCascade: () => {
        applySeasonValue('spring');
        sim.setNightMode(false, 3540);
        applyWeatherValues({ wind: 0.68, fog: 0.62 });
        const c = sim.spawnCloud(3520, 170, 0.96, 86);
        c.vx = 95;
        applyCameraMove('lake');
      },
      skyLanterns: () => {
        sim.setNightMode(true, 1360);
        sim.moon.x = 1360; sim.moon.y = 190;
        applyWeatherValues({ rain: 0 });
        applyCameraMove('village');
        finale.triggerLanternCelebration(camera);
      },
      sunshowerPrism: () => {
        applySeasonValue('summer');
        sim.setNightMode(false, 1480);
        sim.sun.x = 1220; sim.sun.y = 210;
        sim.temperature = 0.68;
        const c = sim.spawnCloud(1580, 175, 1.04, 62);
        c.autoPouring = true;
        applyCameraMove('windmill');
      },
      botanicalGlasshouse: () => {
        applySeasonValue('spring');
        sim.setNightMode(false, 1746);
        if (climate && climate.comboMemory) {
          climate.comboMemory.sunnyWet = 0.92;
          climate.comboActive.sunnyWet = true;
        }
        applyCameraMove('windmill');
      },
      alpineOnsen: () => {
        applySeasonValue('winter');
        sim.setNightMode(false, 2615);
        if (climate && climate.comboMemory) {
          climate.comboMemory.coldSunny = 0.92;
          climate.comboActive.coldSunny = true;
        }
        applyCameraMove('forest');
      },
      meteorWish: () => {
        sim.setNightMode(true, 1380);
        sim.moon.x = 1380; sim.moon.y = 185;
        applyCameraMove({ x: 1380, y: 430, zoom: 1.0 });
        if (nightAtmos && nightAtmos.handleTap) {
          nightAtmos.handleTap(1380, 180);
        }
      },
      gliderDelivery: () => {
        applySeasonValue('spring');
        sim.setNightMode(false, 2200);
        applyWeatherValues({ wind: 0.65 });
        if (eastern && eastern.launchGlider) eastern.launchGlider();
        applyCameraMove('forest');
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

  function getWorldSnapshot() {
    const sIdx = seasonal.getSeasonIndex();
    const unlockedIds = Object.keys(journal.unlocked);
    return {
      season: SEASON_IDX_TO_NAME[sIdx] || 'spring',
      seasonIndex: sIdx,
      isNight: !!sim.isNight,
      temperature: Math.round(sim.temperature * 100) / 100,
      wind: Math.round(sim.wind),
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
      audioRunning: !!(audio.ctx && audio.ctx.state === 'running' && !audio.muted),
    };
  }

  // 同步外部控制 API（供 director.js 与 traeBridge.js 复用）
  global.WeatherValleyAPI = {
    getSnapshot: getWorldSnapshot,
    dispose() {
      disposed = true;
      clearTimeout(orientTimer);
      clearTimeout(narrationTimer);
      safeStore.clear();
      if (audio.ctx && audio.ctx.state !== 'closed') void audio.ctx.close().catch(() => {});
    },
    restoreBookmark(bookmark) {
      ensurePlayingForAgent();
      applySeasonValue(bookmark.season);
      sim.setNightMode(bookmark.is_night, bookmark.camera.x);
      applyCameraMove(bookmark.camera);
      // Restore instantly, including the captured zoom, before starting precipitation.
      camera.x = camera.targetX;
      camera.y = camera.targetY;
      camera.zoom = camera.targetZoom;
      camera.clampCurrent();
      applyWeatherValues(bookmark.weather);
      sim.rainAudioLevel = bookmark.weather.rain;
      syncMenuControls();
    },
    ensurePlaying: ensurePlayingForAgent,
    setSeason: (s) => { ensurePlayingForAgent(); return applySeasonValue(s); },
    setDayNight: (toNight) => {
      ensurePlayingForAgent();
      sim.setNightMode(!!toNight, camera.x);
      saveWorldState();
      syncMenuControls();
    },
    setWeather: (w) => { ensurePlayingForAgent(); applyWeatherValues(w); },
    moveCamera: (target) => { ensurePlayingForAgent(); applyCameraMove(target); },
    setCinemaTour: (enabled) => { ensurePlayingForAgent(); setCinemaTour(!!enabled); },
    launchLanterns: () => {
      ensurePlayingForAgent();
      sim.setNightMode(true, 1360);
      finale.triggerLanternCelebration(camera);
    },
    triggerLightning: () => {
      ensurePlayingForAgent();
      const target = sim.clouds[0] || sim.spawnCloud(camera.x, 165, 1.05, 76);
      sim.triggerLightning(target);
    },
    spawnCloud: (opts = {}) => {
      ensurePlayingForAgent();
      const cx = typeof opts.x === 'number' ? opts.x : camera.x;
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
  };

  journal.onUnlock = (id, allIds) => {
    if (typeof global.WeatherValleyAPI.onWonderUnlocked === 'function') {
      global.WeatherValleyAPI.onWonderUnlocked(id, allIds, getWorldSnapshot());
    }
  };

  // 绑定 TRAE 专属轻量快捷按钮（仅在 TRAE Host 握手成功后显示）
  const btnTraeBookmark = document.getElementById('btnTraeBookmark');
  const btnTraeExpand = document.getElementById('btnTraeExpand');
  const audioUnlockPill = document.getElementById('traeAudioGate');

  if (btnTraeBookmark) {
    btnTraeBookmark.addEventListener('click', () => {
      audio.ensureInit();
      const bridge = global.WeatherValley && global.WeatherValley.traeBridge;
      if (bridge && typeof bridge.quickSaveCurrentBookmark === 'function') {
        bridge.quickSaveCurrentBookmark();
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
