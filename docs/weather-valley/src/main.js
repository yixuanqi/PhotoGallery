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
    ValleyFinaleAndLandmarks,
    WonderJournal,
    ValleyRenderer,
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
  const btnSeason = document.getElementById('btnSeason');
  const seasonPill = btnSeason.parentElement;
  const seasonIcons = [
    document.getElementById('iconSeasonSpring'),
    document.getElementById('iconSeasonSummer'),
    document.getElementById('iconSeasonAutumn'),
    document.getElementById('iconSeasonWinter'),
  ];
  const gestureHint = document.getElementById('gestureHint');

  const audio = new ValleyAudio();
  const sim = new ValleySim(audio);
  const camera = new ValleyCamera(sim.w, sim.h, window.innerWidth, window.innerHeight);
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
  renderer.seasonal = seasonal;
  renderer.westernOcean = westernOcean;
  villageLife.setSeasonal(seasonal);
  finale.setSeasonal(seasonal);
  const postcardExporter = new PostcardExporter(renderer, sim, journal, wonders, finale);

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
  let postcardOpen = false;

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

    // 1) 顶部 12 颗圆点进度
    journalDots.innerHTML = '';
    for (let i = 0; i < journal.defs.length; i++) {
      const def = journal.defs[i];
      const dot = document.createElement('span');
      dot.className = 'journal-dot' + (journal.unlocked[def.id] ? ' lit' : '');
      journalDots.appendChild(dot);
    }

    // 2) 3×3 齿孔水彩邮票网格
    stampGrid.innerHTML = '';
    for (let i = 0; i < journal.defs.length; i++) {
      const def = journal.defs[i];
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
    if (journalOpen || postcardOpen) return;
    audio.ensureInit();
    hideHintOnce();
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (err) {}

    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // 2 根或以上手指同时按住 -> 无缝进入双指捏合缩放 + 双指平移，立刻释放任何单指天气拖拽！
    if (activePointers.size >= 2) {
      releaseSinglePointerAction();
      initPinchFromPointers();
      return;
    }

    const sx = e.clientX;
    const sy = e.clientY;
    const wPos = camera.screenToWorld(sx, sy);
    const now = performance.now();

    camera.stopInertia();
    input.down = true;
    input.pointerId = e.pointerId;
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
    const hit = sim.hitTestSky(wPos.x, wPos.y);
    if (hit && hit.type === 'cloud') {
      const c = hit.target;
      // 双击浓云 -> 落雷（触控与鼠标均适配 360ms 窗口）
      if (now - input.lastClickTime < 360 && input.lastClickCloudId === c.id) {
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
    if (activePointers.has(e.pointerId)) {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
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
      if (!journalOpen && !postcardOpen && !handPanMode && !keys.space) {
        const hoverW = camera.screenToWorld(e.clientX, e.clientY);
        const onLm = !sim.hitTestSky(hoverW.x, hoverW.y) && (!!finale.hitTestLandmark(hoverW.x, hoverW.y) || westernOcean.hitTestOceanActor(hoverW.x, hoverW.y));
        canvas.classList.toggle('landmark-hover', onLm);
      } else {
        canvas.classList.remove('landmark-hover');
      }
      return;
    }
    if (e.pointerId !== input.pointerId) return;
    input.maxMoveDist = Math.max(input.maxMoveDist, Math.hypot(e.clientX - input.downScreenX, e.clientY - input.downScreenY));
    const now = performance.now();
    const dtMove = (now - input.lastMoveTime) / 1000;
    const sx = e.clientX;
    const sy = e.clientY;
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
      if (dwy > 2.4) c.squeezing = true;
    } else if (input.mode === 'wind') {
      if (Math.hypot(dwx, dwy) > 2.8) {
        sim.addWindGust(wPos.x, wPos.y, dwx * 26, dwy * 18);
        eastern.onWindGust(wPos.x, wPos.y, dwx * 26, dwy * 18);
        wonders.onWindGust(wPos.x, wPos.y, dwx * 26, dwy * 18);
        seasonal.onWindGust(wPos.x, wPos.y, dwx * 26, dwy * 18);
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
      if (input.mode === 'wind' && input.maxMoveDist < 11 && elapsed < 360) {
        const tapW = camera.screenToWorld(e.clientX, e.clientY);
        if (!finale.handleTap(tapW.x, tapW.y)) {
          westernOcean.handleTap(tapW.x, tapW.y);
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
      if (journalOpen || postcardOpen) return;
      e.preventDefault();
      hideHintOnce();
      camera.stopInertia();

      if (e.ctrlKey) {
        // 笔记本触控板双指捏合（Chrome/Edge/Safari 均以 ctrlKey wheel 上报） -> 丝滑无级缩放
        const factor = Math.exp(-e.deltaY * 0.0085);
        camera.zoomAtScreenPoint(e.clientX, e.clientY, factor);
      } else if (Math.abs(e.deltaX) > 1.5) {
        // 触控板双指横向/斜向滑动 -> 原生般丝滑漫游 4200px 长卷！
        camera.panByScreenDelta(-e.deltaX, -e.deltaY);
      } else {
        // 标准鼠标滚轮垂直滚动 -> 光标中心丝滑缩放
        const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
        camera.zoomAtScreenPoint(e.clientX, e.clientY, factor);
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
    camera.zoomAtScreenPoint(window.innerWidth * 0.5, window.innerHeight * 0.5, 1.22);
  });

  btnZoomOut.addEventListener('click', () => {
    camera.zoomAtScreenPoint(window.innerWidth * 0.5, window.innerHeight * 0.5, 1 / 1.22);
  });

  btnCamReset.addEventListener('click', () => {
    camera.resetView(false);
  });

  btnAlpineView.addEventListener('click', () => {
    hideHintOnce();
    if (camera.targetX > 2650) {
      camera.focusOn(1240, sim.h * 0.52);
    } else {
      camera.focusOn(3460, sim.h * 0.48);
    }
  });

  btnMusic.addEventListener('click', () => {
    audio.ensureInit();
    const next = !audio.musicEnabled;
    audio.setMusicEnabled(next);
    btnMusic.classList.toggle('active', next);
    iconMusicOn.style.display = next ? 'block' : 'none';
    iconMusicOff.style.display = next ? 'none' : 'block';
  });

  btnAudio.addEventListener('click', () => {
    audio.ensureInit();
    const m = !audio.muted;
    audio.setMuted(m);
    iconAudioOn.style.display = m ? 'none' : 'block';
    iconAudioOff.style.display = m ? 'block' : 'none';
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

  function resetWholeValley() {
    sim.initWorld();
    villageLife.reset();
    alpine.reset();
    ecology.reset();
    eastern.reset();
    wonders.reset();
    seasonal.reset();
    westernOcean.reset();
    finale.reset();
    nightAtmos.reset();
    camera.resetView(false);
  }

  btnReset.addEventListener('click', resetWholeValley);

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (postcardOpen) { closePostcard(); return; }
      if (journalOpen) { closeJournal(); return; }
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
      camera.zoomAtScreenPoint(window.innerWidth * 0.5, window.innerHeight * 0.5, 1.18);
    } else if (e.key === '-' || e.key === '_') {
      camera.zoomAtScreenPoint(window.innerWidth * 0.5, window.innerHeight * 0.5, 1 / 1.18);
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

  window.addEventListener('resize', () => renderer.resize());

  // ==================== 主渲染与生态循环 ====================
  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    // 键盘平滑漫游
    if (!journalOpen && !postcardOpen) {
      const panSpeed = 640 / Math.max(0.6, camera.zoom);
      let kx = 0;
      let ky = 0;
      if (keys.left) kx -= 1;
      if (keys.right) kx += 1;
      if (keys.up) ky -= 1;
      if (keys.down) ky += 1;
      if (kx !== 0 || ky !== 0) {
        hideHintOnce();
        camera.stopInertia();
        camera.panByWorldDelta(kx * panSpeed * dt, ky * panSpeed * dt);
      }
    }

    // 长按云朵 0.22s 自动像拧海绵一样挤雨（若云已完全化雾消散则平滑释放交互状态）
    if (input.down && input.mode === 'cloud' && input.target) {
      if (!sim.clouds.includes(input.target)) {
        releaseSinglePointerAction();
      } else if (now - input.downTime > 220) {
        input.target.squeezing = true;
      }
    }

    camera.update(dt);
    sim.update(dt);
    alpine.update(dt);
    ecology.update(dt);
    villageLife.update(dt);
    eastern.update(dt);
    wonders.update(dt);
    seasonal.update(dt);
    westernOcean.update(dt);
    finale.update(dt);
    nightAtmos.update(dt);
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

    renderer.render();
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})(window);
