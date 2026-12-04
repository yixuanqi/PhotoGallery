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

  function savePrefs() {
    try {
      if (!window.localStorage) return;
      window.localStorage.setItem(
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
      if (!window.localStorage) return;
      const raw = window.localStorage.getItem(PREFS_KEY);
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
      if (!window.localStorage) return;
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
      window.localStorage.setItem(WORLD_STATE_KEY, JSON.stringify(payload));
    } catch (e) {}
  }

  function clearWorldState() {
    try {
      if (window.localStorage) window.localStorage.removeItem(WORLD_STATE_KEY);
    } catch (e) {}
  }

  function loadWorldState() {
    try {
      if (!window.localStorage) return;
      const raw = window.localStorage.getItem(WORLD_STATE_KEY);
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
      return !!(window.localStorage && window.localStorage.getItem(WORLD_STATE_KEY));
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
    mode: null, // 'pan' | 'sun' | 'moon' | 'cloud' | 'wind'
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
  }

  btnJournal.addEventListener('click', () => {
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
  }

  btnPostcard.addEventListener('click', () => {
    if (postcardOpen) closePostcard();
    else openPostcard();
  });

  btnPostcardClose.addEventListener('click', closePostcard);
  postcardOverlay.addEventListener('click', (e) => {
    if (e.target === postcardOverlay) closePostcard();
  });

  btnPostcardDownload.addEventListener('click', () => {
    audio.ensureInit();
    postcardExporter.downloadLastPostcard();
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

    // 右键、中键、按住空格 或 处于单指漫游模式 -> 自由拖拽平移长卷
    if (e.button === 2 || e.button === 1 || keys.space || handPanMode) {
      input.mode = 'pan';
      input.target = null;
      canvas.classList.add('panning');
      return;
    }

    canvas.classList.add('grabbing');
    const hit = sim.hitTestSky(wPos.x, wPos.y, isTouch ? 1.32 : 1.0);
    if (hit && hit.type === 'cloud') {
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
      input.mode = 'sun';
      input.target = sim.sun;
      sim.sun.grabbed = true;
      input.offsetX = sim.sun.x - wPos.x;
      input.offsetY = sim.sun.y - wPos.y;
    } else if (hit && hit.type === 'moon') {
      input.mode = 'moon';
      input.target = sim.moon;
      sim.moon.grabbed = true;
      input.offsetX = sim.moon.x - wPos.x;
      input.offsetY = sim.moon.y - wPos.y;
    } else {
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

    const wPos = camera.screenToWorld(sx, sy);
    const dwx = wPos.x - input.lastWorldX;
    const dwy = wPos.y - input.lastWorldY;

    if (input.mode === 'sun' && input.target && !sim.isNight) {
      input.target.x = Math.max(54, Math.min(sim.w - 54, wPos.x + input.offsetX));
      input.target.y = Math.max(54, Math.min(665, wPos.y + input.offsetY));
    } else if (input.mode === 'moon' && input.target && sim.isNight) {
      input.target.x = Math.max(54, Math.min(sim.w - 54, wPos.x + input.offsetX));
      input.target.y = Math.max(54, Math.min(665, wPos.y + input.offsetY));
    } else if (input.mode === 'cloud' && input.target) {
      const c = input.target;
      c.x = Math.max(44, Math.min(sim.w - 44, wPos.x + input.offsetX));
      c.y = Math.max(56, Math.min(480, wPos.y + input.offsetY));
      c.vx = dwx * 18;
      c.vy = dwy * 12;
      // PC 鼠标维持原灵敏度；触屏拖动合并云时需明确向下按压才触发挤雨，避免水平拖云误漏雨
      if (input.isTouch) {
        if (dwy > 3.6 && Math.abs(dwy) > Math.abs(dwx) * 1.15) c.squeezing = true;
      } else if (dwy > 2.4) {
        c.squeezing = true;
      }
    } else if (input.mode === 'wind') {
      if (Math.hypot(dwx, dwy) > 2.8) {
        sim.addWindGust(wPos.x, wPos.y, dwx * 26, dwy * 18, input.lastWorldX, input.lastWorldY);
        alpine.onWindGust(wPos.x, wPos.y, dwx * 26, dwy * 18);
        eastern.onWindGust(wPos.x, wPos.y, dwx * 26, dwy * 18);
        wonders.onWindGust(wPos.x, wPos.y, dwx * 26, dwy * 18);
        seasonal.onWindGust(wPos.x, wPos.y, dwx * 26, dwy * 18);
        westernOcean.onWindGust(wPos.x, wPos.y, dwx * 26, dwy * 18);
        climate.onWindGust(wPos.x, wPos.y, dwx * 26, dwy * 18);
        finale.onWindGust(wPos.x, wPos.y, dwx * 26, dwy * 18);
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
      if (input.mode === 'wind' && input.maxMoveDist < tapMoveLimit && elapsed < 380) {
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
        if (!handled) {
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
    camera.resetView(false);
  });

  btnAlpineView.addEventListener('click', () => {
    hideHintOnce();
    if (camera.cinematicMode) setCinemaTour(false);
    if (camera.targetX > 2650) {
      camera.focusOn(1240, sim.h * 0.52);
    } else {
      camera.focusOn(3460, sim.h * 0.48);
    }
  });

  btnCinemaTour.addEventListener('click', () => {
    audio.ensureInit();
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

  btnReset.addEventListener('click', () => resetWholeValley(false));

  window.addEventListener('keydown', (e) => {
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

    // 长按云朵自动挤雨：PC 保持 220ms；触屏端要求原地长按（位移 < 16px 且 >= 260ms）才挤雨，慢拖合并云不漏雨
    if (input.down && input.mode === 'cloud' && input.target) {
      if (!sim.clouds.includes(input.target)) {
        releaseSinglePointerAction();
      } else if (input.isTouch) {
        if (now - input.downTime > 260 && input.maxMoveDist < 16) {
          input.target.squeezing = true;
        }
      } else if (now - input.downTime > 220) {
        input.target.squeezing = true;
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

  requestAnimationFrame(loop);
})(window);
