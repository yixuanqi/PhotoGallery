// 标题封面、水墨弹窗、营火整备界面、设置与提示横幅（从 main.js 拆分）
import { INK } from './brushEngine.js';
import { clamp } from '../core/math.js';
import { getInkPortraitSvg } from './inkPortraits.js';
import { cycleTimeOfDay, getTimePreset } from '../world/worldStage.js';
import { WEATHER_IDS, WEATHER_SPECS } from '../world/weatherSystem.js';
import {
  CAMPFIRE_RECIPES,
  HERO_ATTIRE_IDS,
  HERO_ATTIRES,
  HERO_INSCRIPTIONS,
  WEAPON_TIERS,
} from '../combat/heroBuild.js';
import { getRegionDef } from '../world/worldRegions.js';
import { getSwordSoulCount, getTotalSwordSoulDefs } from '../world/worldCaves.js';
import {
  CAMPFIRE_DEFS,
  clearWorldMemoryV4,
  DEFAULT_CAMPFIRE_ID,
  formatSaveSummaryV4,
  getFastTravelTargets,
  loadOrMigrateSaveV4,
} from '../core/saveMemory.js';
import { REST_POINTS } from '../core/worldMemory.js';

export function installHudAndModals(app) {
  const bannerEl = document.getElementById('duel-banner');
  function syncBanner(text) {
    if (!bannerEl) return;
    bannerEl.textContent = text;
    bannerEl.classList.toggle('visible', Boolean(text));
  }

  // 一行短存记提示（自动淡出，不抢焦不挡战斗）
  const saveToastEl = document.getElementById('save-toast');
  function showSaveToast(text, dur = 2.6) {
    if (!saveToastEl) return;
    saveToastEl.textContent = text;
    saveToastEl.classList.toggle('visible', Boolean(text));
    app.saveToastTimer = text ? dur : 0;
  }

  // 键盘可操作的极简水墨续档/覆盖确认浮层
  const modalEl = document.getElementById('memory-modal');
  const modalHeaderEl = document.getElementById('memory-header');
  const modalPortraitEl = document.getElementById('memory-portrait');
  const modalTitleEl = document.getElementById('memory-title');
  const modalDescEl = document.getElementById('memory-desc');
  const modalOptsEl = document.getElementById('memory-options');
  const modalHintEl = document.getElementById('memory-hint');
  const audioBadge = document.getElementById('audio-badge');
  const soundHint = document.getElementById('settings-sound-hint');
  const audioLabels = {
    muted: '已静音', zero: '主音量为零', interrupted: '声音中断', blocked: '声音未启动',
  };

  function syncAudioStatus(status = app.audio.getStatus()) {
    if (audioBadge) {
      audioBadge.textContent = audioLabels[status] || '';
      audioBadge.hidden = !audioBadge.textContent;
    }
    if (!app.modalState?.audioSettings) return;
    const muteOption = app.modalState.options.find(opt => opt.id === 'sound-toggle');
    muteOption.label = app.audio.isMuted() ? '静音：开 · 取消静音' : '静音：关';
    const btn = modalOptsEl?.querySelector('#sound-toggle');
    if (btn) btn.textContent = muteOption.label;
    if (!soundHint) return;
    const hints = {
      muted: '已静音，取消静音后可试听',
      zero: '请先调高主音量',
      interrupted: '音频中断，点击试听可重试',
      blocked: '声音未启动，请重试或检查站点声音权限',
    };
    soundHint.textContent = hints[status] || (!app.gameSettings.sfxVol
      ? '请先调高战斗音效' : '试听会依次播放木扣声与挥刀声');
  }

  app.audio.onStatusChange(syncAudioStatus);
  app.toggleGameMute = () => {
    const next = !app.audio.isMuted();
    app.audio.setMuted(next);
    app.updateMuteBtn?.();
    if (!next) app.audio.unlock();
    if (app.modalState?.audioSettings) return;
    const status = app.audio.getStatus();
    showSaveToast(next ? '已静音 · 按 M 恢复' : (audioLabels[status] || '已取消静音'), 1.8);
  };

  function previewAudio() {
    app.audio.unlock();
    syncAudioStatus();
    if (app.audio.isMuted() || !app.gameSettings.masterVol || !app.gameSettings.sfxVol) return;
    app.audio.play('audio_preview');
  }

  function renderMemoryModal() {
    if (!modalEl || !app.modalState) return;
    if (modalTitleEl) {
      const { title, portrait } = app.modalState;
      const sep = portrait ? title.indexOf(' · ') : -1;
      if (sep > 0) {
        const place = document.createElement('span');
        place.className = 'memory-kicker';
        place.textContent = title.slice(0, sep);
        modalTitleEl.replaceChildren(place, title.slice(sep + 3));
      } else {
        modalTitleEl.textContent = title;
      }
    }
    if (modalDescEl) modalDescEl.textContent = app.modalState.desc || '';
    if (modalPortraitEl && modalPortraitEl.dataset.portrait !== (app.modalState.portrait || '')) {
      modalPortraitEl.dataset.portrait = app.modalState.portrait || '';
      const svg = getInkPortraitSvg(app.modalState.portrait);
      modalPortraitEl.innerHTML = svg;
      modalPortraitEl.classList.toggle('has-portrait', Boolean(svg));
      modalHeaderEl?.classList.toggle('with-portrait', Boolean(svg));
    }
    const isTouch = Boolean(app.touchControls && app.touchControls.isEnabled());
    if (modalHintEl) {
      const hasAdjust = app.modalState.options.some((o) => typeof o.onAdjust === 'function');
      if (isTouch) {
        modalHintEl.textContent = hasAdjust
          ? '轻触选项调节 · 点空白处或返回收起'
          : app.modalState.onCancel
            ? '轻触选项确认 · 点空白处收起'
            : '轻触选项确认';
      } else {
        modalHintEl.textContent = hasAdjust
          ? 'W/S 选栏 · A/D 调节 · Enter 切换 · Esc 返回'
          : app.modalState.onCancel
            ? 'W/S 或 ↑/↓ 选择 · Enter / E 确认 · Esc 取消'
            : 'W/S 或 ↑/↓ 选择 · Enter / E 确认';
      }
    }
    if (modalOptsEl) {
      modalOptsEl.innerHTML = '';
      modalOptsEl.classList.toggle('sound-settings', app.modalState.audioSettings);
      modalOptsEl.classList.toggle('grid-2col', app.modalState.options.length >= 5);
      app.modalState.options.forEach((opt, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        if (opt.id) btn.id = opt.id;
        btn.className = `memory-opt${idx === app.modalState.selectedIdx ? ' selected' : ''}`;
        btn.textContent = opt.label;
        // 重绘产生的 mouseenter 会把键盘刚选中的音量项抢回鼠标所在行。
        btn.addEventListener('mousemove', () => {
          if (!app.modalState || opt.destructive || app.modalState.selectedIdx === idx) return;
          modalOptsEl.querySelector('.selected')?.classList.remove('selected');
          app.modalState.selectedIdx = idx;
          btn.classList.add('selected');
        });
        btn.addEventListener('click', () => {
          btn.blur();
          app.audio.unlock();
          opt.action();
        });
        modalOptsEl.appendChild(btn);
      });
    }
    if (soundHint) soundHint.hidden = !app.modalState.audioSettings;
    if (app.modalState.audioSettings) syncAudioStatus();
    if (modalEl.classList.contains('visible')) {
      modalOptsEl?.querySelector('.selected')?.scrollIntoView({ block: 'nearest' });
    }
    modalEl.classList.add('visible');
  }

  if (modalEl && !modalEl._backdropBound) {
    modalEl._backdropBound = true;
    // Touch actions can open a modal on pointerdown. Its synthetic click
    // must not dismiss a dialog that was not there when the tap began.
    let backdropPress = null;
    modalEl.addEventListener('pointerdown', (e) => {
      backdropPress = e.target === modalEl ? app.modalState : null;
    }, true);
    modalEl.addEventListener('pointercancel', () => { backdropPress = null; });
    modalEl.addEventListener('click', (e) => {
      const startedHere = backdropPress && backdropPress === app.modalState;
      backdropPress = null;
      if (!startedHere) return;
      if (e.target === modalEl && app.modalState && typeof app.modalState.onCancel === 'function') {
        app.modalState.onCancel();
      }
    });
  }

  function openMemoryModal(cfg) {
    app.clearAllHeld();
    app.pendingDash = false;
    app.pendingJump = false;
    app.pendingAttackPressed = false;
    app.pendingAttackReleased = false;
    app.pendingGuardPressed = false;
    app.pendingInteract = false;
    app.pendingDrink = false;
    app.pendingThrow = false;
    app.modalState = {
      title: cfg.title || '江湖留记',
      audioSettings: Boolean(cfg.audioSettings),
      portrait: cfg.portrait || null,
      desc: cfg.desc || '',
      options: cfg.options || [],
      selectedIdx: cfg.selectedIdx || 0,
      onCancel: cfg.onCancel || null,
    };
    renderMemoryModal();
    if (modalEl && !(cfg.audioSettings && cfg.selectedIdx)) modalEl.querySelector('.memory-card').scrollTop = 0;
    if (modalDescEl) modalDescEl.scrollTop = 0;
  }

  function closeMemoryModal() {
    app.modalState = null;
    modalEl?.classList.remove('visible');
    app.clearAllHeld();
  }

  // === 商业级水墨初始化主菜单、暂停菜单、系统设置与隐藏山洞切换 ===
  const titleOverlayEl = document.getElementById('title-overlay');
  const titleMenuEl = document.getElementById('title-menu');
  const titleSaveNoteEl = document.getElementById('title-save-note');
  const titleInitStripEl = document.getElementById('title-init-strip');
  const titleFootEl = document.getElementById('title-foot');
  const titleState = { visible: false, selectedIdx: 0, options: [] };
  const INIT_TOD_OPTIONS = Object.freeze([
    { id: 'dusk', label: '暮沙残阳' },
    { id: 'wind', label: '苍昼朔风' },
    { id: 'night', label: '血月孤夜' },
  ]);
  const INIT_ZOOM_OPTIONS = Object.freeze([
    { val: 0.80, label: '远景广卷' },
    { val: 0.90, label: '标准画幅' },
    { val: 1.04, label: '近景临锋' },
  ]);
  const initPrefs = {
    timeId: 'dusk',
    zoomIdx: 1,
    attireId: 'attire_wanderer',
  };

  function applyInitPrefsLive() {
    if (app.stage) app.stage.timeId = initPrefs.timeId;
    const zSpec = INIT_ZOOM_OPTIONS[initPrefs.zoomIdx] || INIT_ZOOM_OPTIONS[1];
    app.ui.zoom = zSpec.val;
    if (app.heroBuild && app.hero && initPrefs.attireId) {
      app.heroBuild.equipAttire?.(initPrefs.attireId, app.hero);
    }
  }

  function renderInitStrip() {
    if (!titleInitStripEl) return;
    titleInitStripEl.innerHTML = '';
    const todObj = INIT_TOD_OPTIONS.find((x) => x.id === initPrefs.timeId) || INIT_TOD_OPTIONS[0];
    const zoomObj = INIT_ZOOM_OPTIONS[initPrefs.zoomIdx] || INIT_ZOOM_OPTIONS[1];
    const ctrlHidden = Boolean(document.getElementById('controls-bar')?.classList.contains('user-hidden'));
    const pills = [
      {
        text: `时辰 · ${todObj.label}`,
        onClick: () => {
          const idx = INIT_TOD_OPTIONS.findIndex((x) => x.id === initPrefs.timeId);
          initPrefs.timeId = INIT_TOD_OPTIONS[(idx + 1) % INIT_TOD_OPTIONS.length].id;
          applyInitPrefsLive();
          app.audio.play('stamp_mark');
          renderInitStrip();
        },
      },
      {
        text: `画幅 · ${zoomObj.label}`,
        onClick: () => {
          initPrefs.zoomIdx = (initPrefs.zoomIdx + 1) % INIT_ZOOM_OPTIONS.length;
          applyInitPrefsLive();
          app.audio.play('stamp_mark');
          renderInitStrip();
        },
      },
    ];
    if (!(app.touchControls && app.touchControls.isEnabled())) {
      pills.push({
        text: `键位 · ${ctrlHidden ? '隐藏' : '静默淡隐'}`,
        onClick: () => {
          document.getElementById('controls-bar')?.classList.toggle('user-hidden');
          app.audio.play('stamp_mark');
          renderInitStrip();
        },
      });
    }
    for (const p of pills) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'title-init-pill';
      btn.textContent = p.text;
      btn.addEventListener('click', () => {
        btn.blur();
        app.audio.unlock();
        p.onClick();
      });
      titleInitStripEl.appendChild(btn);
    }
  }

  function renderTitleScreen() {
    if (!titleOverlayEl || !titleMenuEl) return;
    renderInitStrip();
    titleMenuEl.innerHTML = '';
    titleState.options.forEach((opt, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `title-btn${idx === titleState.selectedIdx ? ' selected' : ''}`;
      const labelSpan = document.createElement('span');
      labelSpan.textContent = opt.label;
      btn.appendChild(labelSpan);
      if (opt.tag) {
        const tagSpan = document.createElement('span');
        tagSpan.className = 'title-btn-tag';
        tagSpan.textContent = opt.tag;
        btn.appendChild(tagSpan);
      }
      btn.addEventListener('mouseenter', () => {
        if (!titleState.visible || titleState.selectedIdx === idx) return;
        titleState.selectedIdx = idx;
        if (app.audio && app.audio.isUnlocked && app.audio.isUnlocked()) {
          app.audio.play('ui_move');
        }
        renderTitleScreen();
      });
      btn.addEventListener('click', () => {
        btn.blur();
        app.audio.unlock();
        opt.action();
      });
      titleMenuEl.appendChild(btn);
    });
    titleOverlayEl.classList.toggle('visible', titleState.visible);
    document.body.classList.toggle('title-active', titleState.visible);
  }

  function closeTitleScreen() {
    app.ui.onTitleScreen = false;
    titleState.visible = false;
    titleOverlayEl?.classList.remove('visible');
    document.body.classList.remove('title-active');
    app.clearAllHeld();
  }

  function openInitPrepModal(returnFn, focusIdx = 0) {
    const todObj = INIT_TOD_OPTIONS.find((x) => x.id === initPrefs.timeId) || INIT_TOD_OPTIONS[0];
    const zoomObj = INIT_ZOOM_OPTIONS[initPrefs.zoomIdx] || INIT_ZOOM_OPTIONS[1];
    const unlockedAttires = (app.heroBuild && app.heroBuild.getUnlockedAttires)
      ? app.heroBuild.getUnlockedAttires()
      : ['attire_wanderer'];
    const curAttireId = unlockedAttires.includes(initPrefs.attireId) ? initPrefs.attireId : unlockedAttires[0];
    initPrefs.attireId = curAttireId;
    const attireSpec = HERO_ATTIRES[curAttireId] || HERO_ATTIRES.attire_wanderer;
    const vols = app.audio.getVolumes();
    const ctrlHidden = Boolean(document.getElementById('controls-bar')?.classList.contains('user-hidden'));

    const stepTod = (dir = 1) => {
      const idx = INIT_TOD_OPTIONS.findIndex((x) => x.id === initPrefs.timeId);
      initPrefs.timeId = INIT_TOD_OPTIONS[(idx + dir + INIT_TOD_OPTIONS.length) % INIT_TOD_OPTIONS.length].id;
      applyInitPrefsLive();
      app.audio.play('stamp_mark');
      renderInitStrip();
      openInitPrepModal(returnFn, 0);
    };
    const stepZoom = (dir = 1) => {
      initPrefs.zoomIdx = (initPrefs.zoomIdx + dir + INIT_ZOOM_OPTIONS.length) % INIT_ZOOM_OPTIONS.length;
      applyInitPrefsLive();
      app.audio.play('stamp_mark');
      renderInitStrip();
      openInitPrepModal(returnFn, 1);
    };
    const stepAttire = (dir = 1) => {
      if (unlockedAttires.length <= 1) return;
      const idx = unlockedAttires.indexOf(initPrefs.attireId);
      initPrefs.attireId = unlockedAttires[(idx + dir + unlockedAttires.length) % unlockedAttires.length];
      applyInitPrefsLive();
      app.audio.play('stamp_mark');
      openInitPrepModal(returnFn, 2);
    };
    const stepMasterVol = (dir = 1) => {
      const nv = clamp(Math.round((vols.master + dir * 0.1) * 10) / 10, 0, 1);
      app.gameSettings.masterVol = nv;
      app.applyGameSettingsToEngine();
      app.audio.unlock();
      app.audio.play('stamp_mark');
      openInitPrepModal(returnFn, 3);
    };

    openMemoryModal({
      title: '启程整备 · 初始设策',
      portrait: 'hero',
      desc: '所有时辰与画幅调整均在后方实景水墨长卷实时生效；地域宝衣仅提供物理化学红利，初装即可纯五键通全图。',
      selectedIdx: focusIdx,
      options: [
        {
          label: `启程时辰：${todObj.label}`,
          action: () => stepTod(1),
          onAdjust: (d) => stepTod(d),
        },
        {
          label: `画幅视野：${zoomObj.label}（${zoomObj.val.toFixed(2)}×）`,
          action: () => stepZoom(1),
          onAdjust: (d) => stepZoom(d),
        },
        {
          label: `初始行装：${attireSpec ? attireSpec.name : '玄青游侠装'}${unlockedAttires.length > 1 ? `（${unlockedAttires.indexOf(curAttireId) + 1}/${unlockedAttires.length}）` : '（初装）'}`,
          action: () => stepAttire(1),
          onAdjust: (d) => stepAttire(d),
        },
        {
          label: `主音量：${Math.round(vols.master * 100)}%`,
          action: () => stepMasterVol(1),
          onAdjust: (d) => stepMasterVol(d),
        },
        {
          label: `底部键位栏：${ctrlHidden ? '始终隐藏（纯净画卷）' : '静默淡隐（推荐）'}`,
          action: () => {
            document.getElementById('controls-bar')?.classList.toggle('user-hidden');
            app.audio.play('stamp_mark');
            renderInitStrip();
            openInitPrepModal(returnFn, 4);
          },
        },
        {
          label: '返回初始化菜单',
          action: () => returnFn(),
        },
      ],
      onCancel: () => returnFn(),
    });
  }

  function openControlsRefModal(returnFn) {
    const isTouch = Boolean(app.touchControls && app.touchControls.isEnabled());
    const lines = isTouch
      ? [
          '【触屏】左半屏滑行移动（外推自动疾跑）· 左缘「隐」静步潜行',
          '右下「斩」连击 / 长按蓄力重劈 · 「弹」完美弹反 / 长按格挡 · 「掠」垫步闪避',
          '「暗/绝」短按掷暗器 / 上滑切暗器 / 解锁居合后长按蓄势拔刀',
          '轻触敌身硬锁定（点空地解锁）· 点左上血条「酒葫芦」饮酒 · 底部情境条一键交互/处决',
          '右上「图」轻点开舆图 / 长按清风引路 · 「歇」打开暂歇菜单与墨录',
        ]
      : [
          '【键盘】WASD 游历 · Shift 疾跑 · Z 潜行(一键切换) · Space 轻功见影 · M 静音或恢复',
          'J 轻斩 / 长按崩山 · K 蓄居合 · L / F 架刀弹反',
          'V/中键 锁定(X 切目标) · E 交互/暗袭 · Q 饮酒 · C/G 暗器 · N 清风引路 · Tab 舆图 · Esc 暂停',
          '【手柄】左摇杆/十字键 移动 · LT 疾跑 · L3 锁定 · R3 下蹲 · B/LB 见影',
          'X 轻重斩 · Y 居合 · RB/RT 架刀弹反 · A 交互 · Select 舆图 · Start 暂停',
        ];
    openMemoryModal({
      title: isTouch ? '触屏操控指南' : '键位与手柄一览',
      desc: lines.join('\n'),
      selectedIdx: 0,
      options: [{ label: '返回设置', action: () => returnFn() }],
      onCancel: () => returnFn(),
    });
  }

  function openSettingsModal(returnFn, keepIdx = 0) {
    const isTouch = Boolean(app.touchControls && app.touchControls.isEnabled());
    const pct = (v) => `${Math.round(v * 100)}%`;
    const stepVol = (key, delta, idx) => {
      app.gameSettings[key] = clamp(Math.round((app.gameSettings[key] + delta) * 10) / 10, 0, 1);
      app.applyGameSettingsToEngine();
      app.audio.unlock();
      app.audio.play('stamp_mark');
      openSettingsModal(returnFn, idx);
    };
    const cycleVol = (key, idx) => {
      const next = app.gameSettings[key] >= 0.99 ? 0 : Math.min(1, Math.round((app.gameSettings[key] + 0.2) * 10) / 10);
      app.gameSettings[key] = next;
      app.applyGameSettingsToEngine();
      app.audio.unlock();
      app.audio.play('stamp_mark');
      openSettingsModal(returnFn, idx);
    };
    openMemoryModal({
      title: '系统设置',
      audioSettings: true,
      desc: isTouch
        ? '轻触音量可循环调节，音量自动保存。'
        : 'A / D 微调音量，M 静音或恢复。音量自动保存。',
      selectedIdx: keepIdx,
      options: [
        {
          label: `主音量：${pct(app.gameSettings.masterVol)}`,
          action: () => cycleVol('masterVol', 0),
          onAdjust: (d) => stepVol('masterVol', d * 0.1, 0),
        },
        {
          label: `战斗音效：${pct(app.gameSettings.sfxVol)}`,
          action: () => cycleVol('sfxVol', 1),
          onAdjust: (d) => stepVol('sfxVol', d * 0.1, 1),
        },
        {
          label: `风沙环境：${pct(app.gameSettings.ambVol)}`,
          action: () => cycleVol('ambVol', 2),
          onAdjust: (d) => stepVol('ambVol', d * 0.1, 2),
        },
        {
          label: `首领战鼓：${pct(app.gameSettings.bossDrumVol)}`,
          action: () => cycleVol('bossDrumVol', 3),
          onAdjust: (d) => stepVol('bossDrumVol', d * 0.1, 3),
        },
        {
          id: 'sound-toggle',
          label: '',
          action: app.toggleGameMute,
        },
        {
          id: 'sound-preview',
          label: '试听音效',
          action: previewAudio,
        },
        {
          label: `镜头震动：${app.gameSettings.screenShake ? '开' : '关'}`,
          action: () => {
            app.gameSettings.screenShake = !app.gameSettings.screenShake;
            app.applyGameSettingsToEngine();
            app.audio.play('stamp_mark');
            openSettingsModal(returnFn, 6);
          },
          onAdjust: () => {
            app.gameSettings.screenShake = !app.gameSettings.screenShake;
            app.applyGameSettingsToEngine();
            app.audio.play('stamp_mark');
            openSettingsModal(returnFn, 6);
          },
        },
        {
          label: `受击闪白：${app.gameSettings.hitFlash ? '开' : '关'}`,
          action: () => {
            app.gameSettings.hitFlash = !app.gameSettings.hitFlash;
            app.applyGameSettingsToEngine();
            app.audio.play('stamp_mark');
            openSettingsModal(returnFn, 7);
          },
          onAdjust: () => {
            app.gameSettings.hitFlash = !app.gameSettings.hitFlash;
            app.applyGameSettingsToEngine();
            app.audio.play('stamp_mark');
            openSettingsModal(returnFn, 7);
          },
        },
        {
          label: `性能画质：${(app.getPerfProfile ? app.getPerfProfile().label : '自动推荐')}`,
          action: () => {
            const order = ['auto', 'eco', 'high'];
            const idx = order.indexOf(app.gameSettings.perfMode || 'auto');
            app.gameSettings.perfMode = order[(idx + 1) % order.length];
            app.applyGameSettingsToEngine();
            app.audio.play('stamp_mark');
            openSettingsModal(returnFn, 8);
          },
          onAdjust: (d) => {
            const order = ['auto', 'eco', 'high'];
            const idx = order.indexOf(app.gameSettings.perfMode || 'auto');
            app.gameSettings.perfMode = order[(idx + (d < 0 ? order.length - 1 : 1)) % order.length];
            app.applyGameSettingsToEngine();
            app.audio.play('stamp_mark');
            openSettingsModal(returnFn, 8);
          },
        },
        {
          label: isTouch ? '触屏操控指南' : '操作键位与手柄一览',
          action: () => openControlsRefModal(() => openSettingsModal(returnFn, 9)),
        },
        {
          label: '运行日志与崩溃诊断',
          action: () => openDiagnosticsModal(() => openSettingsModal(returnFn, 10)),
        },
        {
          label: '返回',
          action: () => returnFn(),
        },
      ],
      onCancel: () => returnFn(),
    });
  }

  function openDiagnosticsModal(returnFn) {
    const logger = app.crashLogger;
    const sum = logger ? logger.getSummary() : null;
    const mem = sum && sum.liveTelemetry && sum.liveTelemetry.mem;
    const heapTxt = sum && sum.liveHeap ? `JS 堆 ${sum.liveHeap.usedMB}/${sum.liveHeap.limitMB} MB` : 'JS 堆：浏览器未开放';
    const gpuTxt = mem
      ? `地形缓存 ${mem.visual.chunks}/${mem.visual.capacity} 块（GPU 约 ${mem.totalGpuCanvasMB} MB，已回收 ${mem.visual.releasedSurfaces} 次） · 高度片 ${mem.heightTiles}/${mem.heightCap}`
      : '地形缓存：待初始化';
    const errTxt = sum
      ? `已存日志 ${sum.totalEntries} 条（异常 ${sum.errorCount} / 告警 ${sum.warnCount}）${sum.detectedPreviousHardCrash ? ' · 检测到上次异常闪退！' : ''}`
      : '日志系统未挂载';
    openMemoryModal({
      title: '运行日志与崩溃诊断',
      desc: `${errTxt}\n${gpuTxt}\n${heapTxt}`,
      selectedIdx: 0,
      options: [
        {
          label: '一键导出诊断日志（.log 文件）',
          action: () => {
            if (!logger) return;
            const res = logger.exportLogs();
            if (res.ok) {
              app.showSaveToast(`已导出日志：${res.filename}`, 3.2);
            } else {
              app.showSaveToast('导出失败，可尝试“复制到剪贴板”或在控制台查看 window.__inkCrashLog', 3.4);
            }
          },
        },
        {
          label: '复制日志到剪贴板',
          action: () => {
            if (!logger) return;
            logger.copyLogsToClipboard().then((r) => {
              app.showSaveToast(r.ok ? `已复制 ${r.chars} 字符诊断日志到剪贴板` : '当前环境不支持直接写入剪贴板，请使用一键导出', 2.8);
            });
          },
        },
        {
          label: '手动释放地形显存缓存',
          action: () => {
            if (app.continent && app.continent.visualCache) {
              app.continent.visualCache.clear(true);
              app.continent.domainVisualCache?.clear(true);
              app.continent.heightCache?.clear();
              logger?.logInfo('MANUAL_GC', '用户手动清理了地形与高度缓存');
              app.showSaveToast('已显式归零释放地形 Canvas 显存与高度片', 2.6);
              openDiagnosticsModal(returnFn);
            }
          },
        },
        {
          label: '清空历史日志',
          action: () => {
            logger?.clearLogs();
            app.showSaveToast('历史诊断日志已清空', 2.2);
            openDiagnosticsModal(returnFn);
          },
        },
        {
          label: '返回',
          action: () => returnFn(),
        },
      ],
      onCancel: () => returnFn(),
    });
  }

  function openCrashDiagnosticModal(err) {
    const msg = err && err.message ? err.message : String(err || '未知运行异常');
    openMemoryModal({
      title: '运行异常已拦截',
      desc: `主循环发生连续异常，已安全暂停防止页面卡死：\n${msg.slice(0, 180)}\n请点击下方按钮一键导出日志以便精准排查。`,
      selectedIdx: 0,
      options: [
        {
          label: '一键导出崩溃日志（.log）',
          action: () => {
            const res = app.crashLogger?.exportLogs();
            app.showSaveToast(res && res.ok ? `已导出崩溃日志：${res.filename}` : '导出失败，请按 F12 查看 window.__inkCrashLog', 3.4);
          },
        },
        {
          label: '释放显存并尝试恢复运行',
          action: () => {
            app.continent?.visualCache?.clear(true);
            closeMemoryModal();
            app.startLoop?.();
          },
        },
        {
          label: '刷新重载页面',
          action: () => {
            if (typeof window !== 'undefined' && window.location) window.location.reload();
          },
        },
      ],
      onCancel: () => {},
    });
  }

  function openPauseMenu() {
    if (app.ui.onTitleScreen || app.modalState) return;
    app.worldState.mapOpen = false;
    if (app.compendium) app.compendium.open = false;
    const sum = app.crashLogger ? app.crashLogger.getSummary() : null;
    const logBadge = sum && (sum.errorCount > 0 || sum.detectedPreviousHardCrash)
      ? `（异常 ${sum.errorCount}${sum.detectedPreviousHardCrash ? '+闪退' : ''}）`
      : '';
    const backToPause = () => {
      closeMemoryModal();
      openPauseMenu();
    };
    const pauseOpts = [
      { label: '继续游历', action: () => closeMemoryModal() },
    ];
    if (app.bossRematch && app.bossRematch.active) {
      pauseOpts.push({
        label: `退出试剑 · 归返营火（${app.bossRematch.shortName || '当前首领'}）`,
        action: () => {
          closeMemoryModal();
          app.finishBossRematch?.({ won: false, aborted: true });
        },
      });
    }
    if (!app.worldState.activeCave && !(app.bossRematch && app.bossRematch.active)) {
      pauseOpts.push({
        label: '清风引路（寻觅近处地标）',
        action: () => {
          closeMemoryModal();
          app.triggerGuidingWind?.();
        },
      });
    }
    pauseOpts.push(
      {
        label: '万物墨录（草木 · 生灵 · 群雄）',
        action: () => {
          closeMemoryModal();
          if (app.compendium) {
            app.compendium.open = true;
            app.clearAllHeld?.();
            app.audio?.play?.('relic_read');
          }
        },
      },
      { label: '系统设置', action: () => openSettingsModal(backToPause) },
      { label: `运行日志与崩溃诊断${logBadge}`, action: () => openDiagnosticsModal(backToPause) },
      {
        label: '返回标题封面',
        action: () => {
          if (app.bossRematch && app.bossRematch.active) {
            app.finishBossRematch?.({ won: false, aborted: true });
          }
          closeMemoryModal();
          openTitleScreen();
        },
      },
    );
    openMemoryModal({
      title: app.bossRematch && app.bossRematch.active ? `试剑暂歇 · ${app.bossRematch.shortName}` : '游历暂歇',
      desc: app.bossRematch && app.bossRematch.active
        ? `当前正于独立试剑快照中对阵「${app.bossRematch.label}」，退场将原位归还营火，不改写大世界进度。`
        : app.worldState.activeCave
          ? `当前所处：${app.worldState.activeCave.def.name}（隐窟）`
          : `当前所处：${getRegionDef(app.worldState.currentRegion).name} · ${getTimePreset(app.stage).label}`,
      selectedIdx: 0,
      options: pauseOpts,
      onCancel: () => closeMemoryModal(),
    });
  }

  function openTitleScreen(mem = loadOrMigrateSaveV4()) {
    closeMemoryModal();
    app.hideLore();
    app.worldState.mapOpen = false;
    if (app.compendium) app.compendium.open = false;
    app.worldState.activeCave = null;
    app.ui.onTitleScreen = true;
    titleState.visible = true;
    titleState.selectedIdx = 0;

    if (app.stage && INIT_TOD_OPTIONS.some((x) => x.id === app.stage.timeId)) {
      initPrefs.timeId = app.stage.timeId;
    }

    const problem = mem.status === 'corrupt' ? '本地存记已损坏'
      : mem.status === 'unsupported_version' ? '当前版本无法读取这份存记' : '';
    const hasSave = mem.status === 'ok' && Boolean(mem.data);
    if (titleSaveNoteEl) {
      if (hasSave) {
        const cDef = CAMPFIRE_DEFS[mem.data.lastCampfireId] || CAMPFIRE_DEFS[DEFAULT_CAMPFIRE_ID];
        titleSaveNoteEl.textContent = `江湖留记 · ${cDef.label}`;
      } else if (problem) {
        titleSaveNoteEl.textContent = `${problem}，原档已保留。选择「新启古道」可备份后清空重开。`;
      } else if (mem.status === 'unavailable') {
        titleSaveNoteEl.textContent = '无法读取本地存记。可继续游玩，请检查浏览器的存储权限。';
      } else if (mem.status === 'archived_v3' && mem.notice) {
        titleSaveNoteEl.textContent = mem.notice;
      } else {
        titleSaveNoteEl.textContent = '风沙漫关，残碑无字 · 循烟火与山势自问前路';
      }
    }
    if (titleFootEl) {
      titleFootEl.textContent = app.touchControls && app.touchControls.isEnabled()
        ? '轻触启程 · 随时可于上方切换时辰与画幅'
        : 'W/S 或 ↑/↓ 选择 · Enter / E 启程 · 支持手柄与触屏';
    }
    const skipBtnEl = document.getElementById('startup-intro-skip');
    if (skipBtnEl) {
      skipBtnEl.textContent = app.touchControls && app.touchControls.isEnabled()
        ? '轻触跳过序幕'
        : '跳过序幕 · Space';
    }
    const opts = [];
    if (hasSave) {
      opts.push({
        label: '继续江湖',
        tag: '续读留记',
        action: () => {
          triggerEntryAudio();
          closeTitleScreen();
          app.applyWorldMemoryToSession(mem.data);
        },
      });
    }
    if (hasSave || problem) {
      opts.push({
        label: '新启古道',
        tag: '重头游历',
        action: () => openConfirmNewGameModal(mem.data, problem, closeMemoryModal),
      });
    } else {
      opts.push({
        label: '孤刀入关',
        tag: '踏入西口',
        action: () => {
          triggerEntryAudio();
          closeTitleScreen();
          app.resetSlice(false);
          applyInitPrefsLive();
        },
      });
    }
    opts.push({
      label: '启程整备',
      tag: '时辰·画幅·行装',
      action: () => openInitPrepModal(() => closeMemoryModal()),
    });
    opts.push({
      label: '万物墨录',
      tag: '草木·生灵·群雄',
      action: () => {
        if (app.compendium) {
          app.compendium.open = true;
          app.audio.play('relic_read');
        }
      },
    });
    opts.push({
      label: '重观序幕',
      tag: '10秒水墨开篇',
      action: () => {
        app.audio?.unlock?.();
        if (app.startupIntro) {
          app.startupIntro.start({ reset: true });
        }
      },
    });
    opts.push({
      label: '系统设置',
      tag: '声效·键位·诊断',
      action: () => openSettingsModal(() => closeMemoryModal()),
    });
    titleState.options = opts;
    renderTitleScreen();
  }

  function clearSaveForNewRun() {
    const cleared = clearWorldMemoryV4();
    if (cleared.ok) {
      app.sessionDetachedFromSave = false;
      return true;
    }
    const back = () => openTitleScreen();
    openMemoryModal({
      title: '未能清空存记',
      desc: cleared.reason === 'backup_failed'
        ? '备份失败，原档已保留。请检查本地存储空间和权限后重试。'
        : '无法确认存记已清空，已停止重开。请检查本地存储权限后重试。',
      options: [{ label: '返回封面', action: back }],
      onCancel: back,
    });
    return false;
  }

  const triggerEntryAudio = () => {
    if (!app.audio) return;
    app.audio.unlock();
    app.audio.play('game_start');
    app.audio.primeExplorationMusic?.(2.0);
  };

  function openConfirmNewGameModal(savedData, problem = '', cancel = () => openEntryChoiceModal(savedData)) {
    openMemoryModal({
      title: '确认清空旧记并重开？',
      desc: problem
        ? `${problem}。确认后会先在本机备份原档，再清空当前进度并从西口启程。若要保留当前进度，请取消。`
        : `重开将清空已有留记（${formatSaveSummaryV4(savedData)}）。确认重新启程？`,
      selectedIdx: 0,
      options: [
        { label: '取消，保留原档', action: cancel },
        {
          label: problem ? '确认备份、清空并重开' : '确认清空并重开',
          destructive: true,
          action: () => {
            if (!clearSaveForNewRun()) return;
            triggerEntryAudio();
            closeMemoryModal();
            closeTitleScreen();
            app.resetSlice(false);
            applyInitPrefsLive();
            showSaveToast(problem ? '原档已备份，重行古道' : '旧记已清，重行古道', 2.6);
          },
        },
      ],
      onCancel: cancel,
    });
  }

  function openEntryChoiceModal(savedData) {
    openMemoryModal({
      title: '江湖留记',
      desc: formatSaveSummaryV4(savedData),
      selectedIdx: 0,
      options: [
        {
          label: '继续江湖',
          action: () => {
            closeMemoryModal();
            app.applyWorldMemoryToSession(savedData);
          },
        },
        {
          label: '重开新程（覆盖旧记）',
          action: () => openConfirmNewGameModal(savedData),
        },
      ],
      onCancel: null,
    });
  }

  /** 营火菜单：整备三才刀装、营火煎茶淬刃、缩地驿行（已探营火快速旅行）、流转时辰 */
  function openInscriptionModal(restId) {
    const bSt = app.heroBuild.state;
    const slotDefs = [
      ['guard', '刀镡'],
      ['tassel', '刀穗'],
      ['clasp', '鞘扣'],
    ];
    const descLines = slotDefs.map(([k, lbl]) => {
      const info = HERO_INSCRIPTIONS[bSt.equipped[k]];
      return `【${lbl}】${info ? `${info.name}：${info.shortDesc}` : '未佩'}`;
    });
    const opts = slotDefs.map(([k, lbl]) => {
      const info = HERO_INSCRIPTIONS[bSt.equipped[k]];
      return {
        label: `切换${lbl}（当前：${info ? info.name : '无'}）`,
        action: () => {
          const next = app.heroBuild.cycleSlot(k);
          app.heroBuild.applyStatsToHero(app.hero);
          app.audio.play('stamp_mark');
          if (next) showSaveToast(`已换装「${next.name}」`, 2.2);
          openInscriptionModal(restId);
        },
      };
    });
    opts.push({ label: '返回营火', action: () => openCampfireModal(restId) });
    openMemoryModal({
      title: '三才刀装 · 易铭整备',
      desc: descLines.join('\n'),
      selectedIdx: 0,
      options: opts,
      onCancel: () => openCampfireModal(restId),
    });
  }

  function openCampfireCraftModal(restId) {
    const m = app.heroBuild.state.materials;
    const matTxt = `行囊备料：枯苇绒 ×${m.reed_herb}  ·  霜髓晶 ×${m.frost_grass}  ·  赤硝铁 ×${m.iron_nitre}`;
    const opts = CAMPFIRE_RECIPES.map((r) => {
      const ok = app.heroBuild.canCraft(r.id);
      return {
        label: `${r.name}（${r.costText}）${ok ? '' : ' [料缺]'}`,
        action: () => {
          if (!app.heroBuild.craftRecipe(r.id, app.hero)) {
            showSaveToast('备料不足', 2.0);
            return;
          }
          app.heroBuild.applyStatsToHero(app.hero);
          app.audio.play('craft_brew');
          app.fx.healVignette = 0.42;
          app.spawnHealWisps(app.hero.x, app.hero.y - 36, 14);
          showSaveToast(`已制成「${r.name}」`, 2.8);
          openCampfireCraftModal(restId);
        },
      };
    });
    opts.push({ label: '返回营火', action: () => openCampfireModal(restId) });
    openMemoryModal({
      title: '营火煎茶 · 淬刃备药',
      desc: `${matTxt}\n${CAMPFIRE_RECIPES.map((r) => `◆ ${r.name}：${r.desc}`).join('\n')}`,
      selectedIdx: 0,
      options: opts,
      onCancel: () => openCampfireModal(restId),
    });
  }

  function openFastTravelModal(restId) {
    const discovered = getFastTravelTargets({
      litCampfires: Array.from(app.worldState.litCampfires || []),
      currentCampId: restId,
      bossStates: app.worldState.bossStates,
      facts: app.worldFacts,
    });
    const hasDecree = app.isGreatPlateauUnlocked();
    const opts = discovered.map((rp) => ({
      label: `驿行至「${rp.label}」`,
      action: () => {
        closeMemoryModal();
        app.worldState.lastRestPointId = rp.id;
        app.enterRegion(rp.id, { arriveX: rp.spawnX, arriveY: rp.spawnY, arriveFacing: 0 });
        app.audio.play('campfire_rest');
        app.fx.flashPulse = 0.24;
        app.spawnHealWisps(app.hero.x, app.hero.y - 34, 16);
        showSaveToast(`缩地驿行 · 已抵「${rp.label}」`, 2.6);
      },
    }));
    opts.push({ label: '返回营火', action: () => openCampfireModal(restId) });
    openMemoryModal({
      title: '缩地驿行 · 已点亮营火',
      desc: !hasDecree
        ? '尚未取得断驿铁令（破裴骁后开放营火快速传送）。'
        : discovered.length
          ? '择一处已亲手点亮之营火，即刻策马奔赴：'
          : '尚未在其它地点亲手点亮营火，往四方游历点燃营火后即可快速往返。',
      selectedIdx: 0,
      options: opts,
      onCancel: () => openCampfireModal(restId),
    });
  }

  function openSwordSoulRefineModal(restId) {
    const total = getTotalSwordSoulDefs();
    const collected = getSwordSoulCount(app.worldFacts);
    const avail = app.heroBuild.getAvailableSwordSouls(collected);
    const refined = app.heroBuild.getRefinedSoulsCount();
    const opts = [];
    if (avail > 0) {
      opts.push({
        label: '凝魄锻体（消耗 1 缕 · 气血上限 +20 · 架势上限 +10）',
        action: () => {
          if (app.heroBuild.refineSwordSoul('hp', collected, app.hero)) {
            app.audio.play('shrine_solve');
            app.fx.flashPulse = Math.max(app.fx.flashPulse, 0.28);
            app.fx.healVignette = Math.max(app.fx.healVignette, 0.55);
            app.spawnShockwave(app.hero.x, app.hero.y - 42, { maxR: 112, color: INK.GOLD, heavy: true, duration: 0.40 });
            app.spawnHealWisps(app.hero.x, app.hero.y - 36, 18);
            showSaveToast(`气血上限升至 ${app.hero.maxHp} · 架势上限升至 ${app.hero.maxPosture}`, 3.2);
            app.requestSaveAtRestPoint(restId);
            openSwordSoulRefineModal(restId);
          }
        },
      });
      opts.push({
        label: '凝魄稳架（消耗 1 缕 · 架势上限 +16 · 内息上限 +22）',
        action: () => {
          if (app.heroBuild.refineSwordSoul('posture', collected, app.hero)) {
            app.audio.play('shrine_solve');
            app.fx.flashPulse = Math.max(app.fx.flashPulse, 0.28);
            app.fx.healVignette = Math.max(app.fx.healVignette, 0.55);
            app.spawnShockwave(app.hero.x, app.hero.y - 42, { maxR: 112, color: '#bfe6ff', heavy: true, duration: 0.40 });
            app.spawnHealWisps(app.hero.x, app.hero.y - 36, 18);
            showSaveToast(`架势上限升至 ${app.hero.maxPosture} · 内息上限升至 ${app.hero.maxStamina}`, 3.2);
            app.requestSaveAtRestPoint(restId);
            openSwordSoulRefineModal(restId);
          }
        },
      });
    }
    opts.push({ label: '返回营火', action: () => openCampfireModal(restId) });
    openMemoryModal({
      title: '营火凝魄 · 淬炼筋骨',
      desc: [
        `荒野古剑魄：已寻 ${collected} / ${total}  ·  已凝炼 ${refined} 缕  ·  当前待炼 ${avail} 缕`,
        `当前体魄：气血上限 ${app.hero.maxHp}  |  架势上限 ${app.hero.maxPosture}`,
        avail > 0
          ? '择一法门引剑魄入体，可永久强健体魄与招架稳度：'
          : '暂缺待炼古剑魄——多留意荒野崖缝炭烟、红布枯井、破山神庙与冰瀑微光。',
      ].join('\n'),
      selectedIdx: 0,
      options: opts,
      onCancel: () => openCampfireModal(restId),
    });
  }

  function openWeaponForgeModal(restId) {
    const curW = app.heroBuild.getWeaponTierInfo();
    const nxtW = app.heroBuild.getNextWeaponTierInfo();
    const shards = app.heroBuild.state.ironShards || 0;
    const opts = [];
    if (nxtW) {
      const ok = app.heroBuild.canForgeWeapon();
      opts.push({
        label: `炉火重锻 →「${nxtW.name}」（需玄铁碎锋 ×${nxtW.cost}${ok ? '' : ' · 碎锋不足'}）`,
        action: () => {
          const forged = app.heroBuild.forgeWeapon(app.hero);
          if (!forged) {
            showSaveToast('玄铁碎锋不足', 2.2);
            return;
          }
          app.audio.play('parry_perfect');
          app.audio.play('shrine_solve');
          app.fx.flashPulse = Math.max(app.fx.flashPulse, 0.34);
          app.fx.shake = Math.max(app.fx.shake, 10);
          app.spawnShockwave(app.hero.x, app.hero.y - 42, { maxR: 122, color: INK.GOLD, heavy: true, duration: 0.42 });
          app.spawnInkFlicks(app.hero.x, app.hero.y - 42, app.hero.faceSign, 20, '#ffe290', 1.1, 68);
          showSaveToast(`锻刀既成！「${forged.name}」开锋出炉`, 3.4);
          app.requestSaveAtRestPoint(restId);
          openWeaponForgeModal(restId);
        },
      });
    }
    opts.push({ label: '返回营火', action: () => openCampfireModal(restId) });
    openMemoryModal({
      title: '炉火锻刀 · 淬锋升阶',
      portrait: 'hero',
      desc: [
        `当前佩刀：【${curW.name}】（斩伤 ×${curW.dmgMult.toFixed(2)} · 破势 ×${curW.postureMult.toFixed(2)}）`,
        curW.desc,
        `行囊「玄铁碎锋」：×${shards}`,
        nxtW ? `下阶可锻：【${nxtW.name}】—— ${nxtW.desc}` : '此刀已达终极「玄墨真锋」，寒芒吞吐无坚不摧。',
      ].join('\n'),
      selectedIdx: 0,
      options: opts,
      onCancel: () => openCampfireModal(restId),
    });
  }

  function openWeatherWaitModal(restId) {
    const wCtrl = app.continent && app.continent.weather;
    const wSt = wCtrl ? wCtrl.getState() : null;
    const curWName = wSt ? wSt.label : '晴岚';
    const curTName = getTimePreset(app.stage).label;
    const opts = WEATHER_IDS.map((wid) => {
      const sp = WEATHER_SPECS[wid];
      const activeTag = wSt && wSt.targetId === wid ? '（当前）' : '';
      return {
        label: `静候「${sp.name}」${activeTag} — ${sp.desc.slice(0, 14)}`,
        action: () => {
          if (wCtrl) wCtrl.setWeather(wid, { instant: false, transitionSec: 2.2, holdSec: 120 });
          app.syncWeatherChips?.();
          app.audio.play('campfire_rest');
          app.fx.flashPulse = Math.max(app.fx.flashPulse, 0.14);
          closeMemoryModal();
          app.showSaveToast(`围火候时 · 天象渐转「${sp.name}」`, 2.8);
        },
      };
    });
    opts.push({
      label: `流转天色时辰（当前：${curTName} → 下一时辰）`,
      action: () => {
        cycleTimeOfDay(app.stage);
        app.syncTimeChips?.();
        app.audio.play('campfire_rest');
        openWeatherWaitModal(restId);
      },
    });
    opts.push({ label: '返回营火', action: () => openCampfireModal(restId) });
    openMemoryModal({
      title: '观天待时 · 围火候象',
      desc: `当前天象：${curWName}  |  当前时辰：${curTName}\n闭目拨炭待天时流转，可择晴岚观景，亦可候风雨入阵。`,
      selectedIdx: 0,
      options: opts,
      onCancel: () => openCampfireModal(restId),
    });
  }

  function openAttireModal(restId) {
    const unlockedIds = app.heroBuild.getUnlockedAttireIds();
    const curSpec = app.heroBuild.getEquippedAttireSpec();
    const descLines = unlockedIds.map((id) => {
      const sp = HERO_ATTIRES[id];
      const mark = id === curSpec.id ? '◆ ' : '◇ ';
      return `${mark}${sp.name}（${sp.region}）：${sp.shortDesc}`;
    });
    const opts = unlockedIds.map((id) => {
      const sp = HERO_ATTIRES[id];
      const isCur = id === curSpec.id;
      return {
        label: isCur ? `【已着】${sp.name}` : `换着「${sp.name}」`,
        action: () => {
          app.heroBuild.equipAttire(id);
          app.heroBuild.applyStatsToHero(app.hero);
          app.audio.play('stamp_mark');
          app.persistWorldMemory?.();
          openAttireModal(restId);
        },
      };
    });
    opts.push({ label: '返回营火', action: () => openCampfireModal(restId) });
    openMemoryModal({
      title: '营火更衣 · 地域宝衣',
      desc: descLines.join('\n'),
      selectedIdx: Math.max(0, unlockedIds.indexOf(curSpec.id)),
      options: opts,
      onCancel: () => openCampfireModal(restId),
    });
  }

  function openBossRematchModal(restId) {
    const list = app.getUnlockedRematchBosses ? app.getUnlockedRematchBosses() : [];
    const opts = list.map((sp) => ({
      label: `试剑 · ${sp.name}`,
      action: () => {
        closeMemoryModal();
        app.startBossRematch?.(sp.key, restId);
      },
    }));
    opts.push({ label: '返回营火', action: () => openCampfireModal(restId) });
    openMemoryModal({
      title: '营火试剑台 · 重试诸雄',
      portrait: 'hero',
      desc: list.length
        ? `已可重战 ${list.length} 位败于刀下的江湖诸雄。入场自动留存独立快照，胜负或暂退均原位归还营火，不污染主世界进度。`
        : '尚无已击败之首领可入试剑台。',
      selectedIdx: 0,
      options: opts,
      onCancel: () => openCampfireModal(restId),
    });
  }

  function openCampfireModal(restId) {
    const rp = CAMPFIRE_DEFS[restId] || REST_POINTS[restId] || CAMPFIRE_DEFS[DEFAULT_CAMPFIRE_ID];
    const bSt = app.heroBuild.state;
    const curW = app.heroBuild.getWeaponTierInfo();
    const nxtW = app.heroBuild.getNextWeaponTierInfo();
    const curAttire = app.heroBuild.getEquippedAttireSpec();
    const unlockedAttireCnt = app.heroBuild.getUnlockedAttireIds().length;
    const eqSummary = `${HERO_INSCRIPTIONS[bSt.equipped.guard]?.name || '无'} · ${HERO_INSCRIPTIONS[bSt.equipped.tassel]?.name || '无'} · ${HERO_INSCRIPTIONS[bSt.equipped.clasp]?.name || '无'}`;
    const collectedSouls = getSwordSoulCount(app.worldFacts);
    const availSouls = app.heroBuild.getAvailableSwordSouls(collectedSouls);
    const opts = [
      {
        label: '起身继续游历',
        action: () => closeMemoryModal(),
      },
      {
        label: nxtW
          ? `炉火锻刀 · ${curW.name} → ${nxtW.name}（碎锋 ${bSt.ironShards || 0}/${nxtW.cost}${app.heroBuild.canForgeWeapon() ? ' · 可锻!' : ''}）`
          : `炉火锻刀（已满阶 · ${curW.name}）`,
        action: () => openWeaponForgeModal(restId),
      },
      {
        label: availSouls > 0
          ? `凝炼古剑魄（待炼 ${availSouls} 缕 · 永久升气血/架势上限！）`
          : `凝炼古剑魄（已寻 ${collectedSouls}/${getTotalSwordSoulDefs()} 缕）`,
        action: () => openSwordSoulRefineModal(restId),
      },
      {
        label: `更衣 · 地域宝衣（当前：${curAttire.name} · 已藏 ${unlockedAttireCnt} 件）`,
        action: () => openAttireModal(restId),
      },
      {
        label: '整备三才刀装（切换 镡 / 穗 / 扣）',
        action: () => openInscriptionModal(restId),
      },
      {
        label: '营火煎茶淬刃（赤硝 / 寒髓 / 苦荞）',
        action: () => openCampfireCraftModal(restId),
      },
    ];
    if (!app.worldState.activeCave && app.isGreatPlateauUnlocked()) {
      opts.push({
        label: '缩地驿行（传送至已探营火）',
        action: () => openFastTravelModal(restId),
      });
    }
    if (!app.worldState.activeCave) {
      const unlockedRematch = app.getUnlockedRematchBosses ? app.getUnlockedRematchBosses() : [];
      if (unlockedRematch.length > 0) {
        opts.push({
          label: `试剑台 · 重试诸雄（已解锁 ${unlockedRematch.length} 位）`,
          action: () => openBossRematchModal(restId),
        });
      }
      opts.push({
        label: '营火小憩观景（入画静坐）',
        action: () => {
          closeMemoryModal();
          app.startScenicRest?.({
            id: `camp_view_${restId}`,
            name: `${rp.label} · 围火小憩`,
            x: app.hero.x,
            y: app.hero.y,
            lookDirX: Math.cos(app.hero.facing || 0),
            lookDirY: Math.sin(app.hero.facing || 0),
            verse: ['孤烟入暮色，暂歇听长风。', '山川皆在眼，明日再行舟。'],
          });
        },
      });
    }
    opts.push({
      label: `流转天色时辰（当前：${getTimePreset(app.stage).label} · 暮沙 / 朔风 / 血月）`,
      action: () => {
        cycleTimeOfDay(app.stage);
        app.syncTimeChips?.();
        app.audio.play('campfire_rest');
        openCampfireModal(restId);
      },
    });
    openMemoryModal({
      title: app.worldState.activeCave ? `避风篝火 · ${app.worldState.activeCave.def.name}` : `营火歇脚 · ${rp.label}`,
      desc: `气血与酒葫芦已复满。${app.lastSaveNotice || ''}\n当前着装：${curAttire.name}  |  佩刀：${curW.name}  |  气血上限：${app.hero.maxHp}  |  刀装：${eqSummary}`,
      selectedIdx: 0,
      options: opts,
      onCancel: () => closeMemoryModal(),
    });
  }

  app.bannerEl = bannerEl;
  app.saveToastEl = saveToastEl;
  app.modalEl = modalEl;
  app.titleState = titleState;
  app.syncBanner = syncBanner;
  app.showSaveToast = showSaveToast;
  app.renderMemoryModal = renderMemoryModal;
  app.openMemoryModal = openMemoryModal;
  app.closeMemoryModal = closeMemoryModal;
  app.renderTitleScreen = renderTitleScreen;
  app.closeTitleScreen = closeTitleScreen;
  app.openControlsRefModal = openControlsRefModal;
  app.openSettingsModal = openSettingsModal;
  app.openPauseMenu = openPauseMenu;
  app.openDiagnosticsModal = openDiagnosticsModal;
  app.openCrashDiagnosticModal = openCrashDiagnosticModal;
  app.openTitleScreen = openTitleScreen;
  app.openInitPrepModal = openInitPrepModal;
  app.clearSaveForNewRun = clearSaveForNewRun;
  app.openConfirmNewGameModal = openConfirmNewGameModal;
  app.openEntryChoiceModal = openEntryChoiceModal;
  app.openInscriptionModal = openInscriptionModal;
  app.openCampfireCraftModal = openCampfireCraftModal;
  app.openFastTravelModal = openFastTravelModal;
  app.openSwordSoulRefineModal = openSwordSoulRefineModal;
  app.openWeaponForgeModal = openWeaponForgeModal;
  app.openBossRematchModal = openBossRematchModal;
  app.openCampfireModal = openCampfireModal;
}
