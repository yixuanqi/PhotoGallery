// 移动端 AAA 级宋元水墨 ARPG 触控操控系统
// 设计准则：左隐形浮墨摇杆 + 右下黄金扇形 4 核心武学印钮（斩/弹/掠/绝）+ 底部动态可点情境条 + 嵌入式血条饮酒 + 轻触敌身硬锁定 + 顶栏极简双钮（图/歇）
// PC 桌面端零侵入、零视觉占位；触屏设备自动隐藏 PC 键位条与重复非可点提示。

import { clamp } from './math.js';
import { CONTINUOUS_CLIFF_H } from '../physics/elevation.js';

const WEAPON_SHORT_NAMES = { pebble: '飞石', dart: '袖箭', smoke: '墨烟' };
const RING_CIRC = 2 * Math.PI * 34; // r = 34 -> 213.628

export function createTouchControls(app) {
  const rootEl = document.getElementById('touch-controls');
  const joyZoneEl = document.getElementById('touch-joy-zone');
  const joyBaseEl = document.getElementById('touch-joy-base');
  const joyKnobEl = document.getElementById('touch-joy-knob');
  const closeOverlayBtn = document.getElementById('touch-overlay-close');
  const contextBtnEl = document.getElementById('touch-context-btn');
  const contextLabelEl = document.getElementById('touch-context-label');
  const crouchBtnEl = document.getElementById('touch-btn-crouch');
  const attackBtnEl = document.getElementById('touch-btn-attack');
  const attackRingEl = document.getElementById('touch-attack-ring');
  const specialBtnEl = document.getElementById('touch-btn-special');
  const specialRingEl = document.getElementById('touch-special-ring');
  const specialGlyphEl = document.getElementById('touch-special-glyph');
  const specialSubEl = document.getElementById('touch-special-sub');
  const blinkBtnEl = document.getElementById('touch-btn-blink');
  const mapBtnEl = document.getElementById('touch-btn-map');
  const gourdEl = document.getElementById('hero-gourd');
  const throwableEl = document.getElementById('hero-throwable');
  const loreEl = document.getElementById('lore-scroll');
  const stageCanvas = document.getElementById('stage-canvas');

  const state = {
    enabled: false,
    joyPointerId: null,
    joyCenterX: 0,
    joyCenterY: 0,
    joyMaxR: 46,
    moveX: 0,
    moveY: 0,
    wantRun: false,
    crouchToggled: false,
    attackHoldStart: 0,
    specialHoldStart: 0,
    specialHoldingDraw: false,
  };

  function detectTouchCapable() {
    if (typeof window === 'undefined') return false;
    try {
      const qs = window.location ? (window.location.search || '') : '';
      if (qs.includes('touch=1')) return true;
      if (qs.includes('touch=0')) return false;
      const coarse = Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
      const hasTouch = ('ontouchstart' in window) || ((navigator && navigator.maxTouchPoints) || 0) > 0;
      const narrow = Math.min(window.innerWidth || 1280, window.innerHeight || 720) <= 620;
      return coarse || (hasTouch && narrow);
    } catch {
      return false;
    }
  }

  function resetJoystick() {
    state.joyPointerId = null;
    state.moveX = 0;
    state.moveY = 0;
    state.wantRun = false;
    if (joyKnobEl) joyKnobEl.style.transform = 'translate(-50%, -50%)';
    if (joyBaseEl) {
      joyBaseEl.classList.remove('active', 'sprint');
      joyBaseEl.style.left = '';
      joyBaseEl.style.top = '';
      joyBaseEl.style.bottom = '';
      joyBaseEl.style.transform = '';
    }
  }

  function setEnabled(flag) {
    const next = Boolean(flag);
    state.enabled = next;
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.toggle('touch-device', next);
    }
    if (!next) {
      resetJoystick();
      state.crouchToggled = false;
      state.attackHoldStart = 0;
      state.specialHoldStart = 0;
      state.specialHoldingDraw = false;
    }
    syncVisualState();
    return state.enabled;
  }

  function updateJoyFromPoint(clientX, clientY) {
    const dx = clientX - state.joyCenterX;
    const dy = clientY - state.joyCenterY;
    const dist = Math.hypot(dx, dy);
    const maxR = state.joyMaxR || 46;
    const clampedD = Math.min(dist, maxR);
    const ang = dist > 0.001 ? Math.atan2(dy, dx) : 0;
    const kx = Math.cos(ang) * clampedD;
    const ky = Math.sin(ang) * clampedD;
    if (joyKnobEl) {
      joyKnobEl.style.transform = `translate(calc(-50% + ${kx.toFixed(1)}px), calc(-50% + ${ky.toFixed(1)}px))`;
    }
    const norm = clampedD / maxR;
    if (norm < 0.14) {
      state.moveX = 0;
      state.moveY = 0;
      state.wantRun = false;
      joyBaseEl?.classList.remove('sprint');
    } else {
      state.moveX = clamp((dx / Math.max(1, dist)) * norm, -1, 1);
      state.moveY = clamp((dy / Math.max(1, dist)) * norm, -1, 1);
      state.wantRun = norm >= 0.78;
      joyBaseEl?.classList.toggle('sprint', state.wantRun);
      if (state.wantRun) state.crouchToggled = false;
    }
  }

  // 左半屏隐形动态浮墨摇杆：落指即定位为圆心（防越边），外推 >= 78% 自动疾跑
  if (joyZoneEl) {
    joyZoneEl.addEventListener('pointerdown', (e) => {
      if (!state.enabled || state.joyPointerId !== null) return;
      e.preventDefault();
      app.audio?.unlock?.();
      state.joyPointerId = e.pointerId;
      try { joyZoneEl.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      const zRect = joyZoneEl.getBoundingClientRect();
      const padR = 54;
      const localX = clamp(e.clientX - zRect.left, padR, Math.max(padR, zRect.width - padR));
      const localY = clamp(e.clientY - zRect.top, padR, Math.max(padR, zRect.height - padR));
      state.joyCenterX = zRect.left + localX;
      state.joyCenterY = zRect.top + localY;
      state.joyMaxR = 46;
      if (joyBaseEl) {
        joyBaseEl.style.left = `${localX.toFixed(1)}px`;
        joyBaseEl.style.top = `${localY.toFixed(1)}px`;
        joyBaseEl.style.bottom = 'auto';
        joyBaseEl.style.transform = 'translate(-50%, -50%)';
        joyBaseEl.classList.add('active');
      }
      updateJoyFromPoint(e.clientX, e.clientY);
    }, { passive: false });

    joyZoneEl.addEventListener('pointermove', (e) => {
      if (e.pointerId !== state.joyPointerId) return;
      e.preventDefault();
      updateJoyFromPoint(e.clientX, e.clientY);
    }, { passive: false });

    const endJoy = (e) => {
      if (e.pointerId !== state.joyPointerId) return;
      resetJoystick();
    };
    joyZoneEl.addEventListener('pointerup', endJoy);
    joyZoneEl.addEventListener('pointercancel', endJoy);
    joyZoneEl.addEventListener('lostpointercapture', endJoy);
  }

  function bindHoldButton(id, onDown, onUp) {
    const el = document.getElementById(id);
    if (!el) return null;
    let activePid = null;
    el.addEventListener('pointerdown', (e) => {
      if (!state.enabled) return;
      e.preventDefault();
      e.stopPropagation();
      app.audio?.unlock?.();
      activePid = e.pointerId;
      try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      el.classList.add('pressed');
      onDown?.(e);
    }, { passive: false });
    const release = (e) => {
      if (activePid !== null && e.pointerId !== activePid) return;
      if (activePid === null) return;
      activePid = null;
      el.classList.remove('pressed');
      onUp?.(e);
    };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('lostpointercapture', release);
    return el;
  }

  function bindTapButton(id, onTap) {
    const el = document.getElementById(id);
    if (!el) return null;
    el.addEventListener('pointerdown', (e) => {
      if (!state.enabled) return;
      e.preventDefault();
      e.stopPropagation();
      app.audio?.unlock?.();
      el.classList.add('pressed');
      onTap?.(e);
    }, { passive: false });
    const clear = () => el.classList.remove('pressed');
    el.addEventListener('pointerup', clear);
    el.addEventListener('pointercancel', clear);
    el.addEventListener('pointerleave', clear);
    return el;
  }

  // 1. 斩（点按连斩 + 长按蓄力重劈，附实时金墨蓄力环）
  bindHoldButton(
    'touch-btn-attack',
    () => {
      state.crouchToggled = false;
      state.attackHoldStart = performance.now();
      app.held.attack = true;
      app.pendingAttackPressed = true;
    },
    () => {
      state.attackHoldStart = 0;
      attackBtnEl?.classList.remove('charging');
      if (attackRingEl) attackRingEl.style.strokeDashoffset = RING_CIRC.toFixed(1);
      if (app.held.attack) app.pendingAttackReleased = true;
      app.held.attack = false;
    },
  );

  // 2. 弹（点按完美弹反 + 长按稳架格挡）
  bindHoldButton(
    'touch-btn-parry',
    () => {
      app.held.guard = true;
      app.pendingGuardPressed = true;
    },
    () => {
      app.held.guard = false;
    },
  );

  // 3. 掠（垫步见影闪避）
  bindTapButton('touch-btn-dash', () => {
    app.pendingDash = true;
  });

  // 4. 绝 / 暗（双态复合手势印钮：短按掷暗器 + 上滑切换暗器 + 解锁居合后长按拔刀蓄势）
  if (specialBtnEl) {
    let spPid = null;
    let spStartY = 0;
    let spSwiped = false;
    let spHoldTimer = null;

    const clearSpecialTimer = () => {
      if (spHoldTimer) {
        clearTimeout(spHoldTimer);
        spHoldTimer = null;
      }
    };

    specialBtnEl.addEventListener('pointerdown', (e) => {
      if (!state.enabled || spPid !== null) return;
      e.preventDefault();
      e.stopPropagation();
      app.audio?.unlock?.();
      spPid = e.pointerId;
      spStartY = e.clientY;
      spSwiped = false;
      state.specialHoldingDraw = false;
      state.specialHoldStart = performance.now();
      try { specialBtnEl.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      specialBtnEl.classList.add('pressed');

      const hasIaido = Boolean(app.hero && app.hero.abilities && app.hero.abilities.iaido);
      clearSpecialTimer();
      if (hasIaido) {
        spHoldTimer = setTimeout(() => {
          if (spPid === null || spSwiped) return;
          state.crouchToggled = false;
          state.specialHoldingDraw = true;
          app.held.draw = true;
          specialBtnEl.classList.add('charging');
        }, 160);
      }
    }, { passive: false });

    specialBtnEl.addEventListener('pointermove', (e) => {
      if (e.pointerId !== spPid || spSwiped) return;
      if (e.clientY - spStartY <= -24) {
        spSwiped = true;
        clearSpecialTimer();
        if (state.specialHoldingDraw) {
          state.specialHoldingDraw = false;
          app.held.draw = false;
        }
        specialBtnEl.classList.remove('charging');
        if (specialRingEl) specialRingEl.style.strokeDashoffset = RING_CIRC.toFixed(1);
        app.pendingCycleWeapon = true;
        app.audio?.play?.('relic_read');
      }
    }, { passive: true });

    const endSpecial = (e) => {
      if (spPid === null || e.pointerId !== spPid) return;
      spPid = null;
      clearSpecialTimer();
      specialBtnEl.classList.remove('pressed', 'charging');
      if (specialRingEl) specialRingEl.style.strokeDashoffset = RING_CIRC.toFixed(1);
      state.specialHoldStart = 0;
      if (state.specialHoldingDraw) {
        state.specialHoldingDraw = false;
        app.held.draw = false;
      } else if (!spSwiped && e.type === 'pointerup') {
        app.pendingThrow = true;
      }
    };
    specialBtnEl.addEventListener('pointerup', endSpecial);
    specialBtnEl.addEventListener('pointercancel', endSpecial);
    specialBtnEl.addEventListener('lostpointercapture', endSpecial);
  }

  // 5. 影（仅解锁「逐影瞬移」后出现）
  bindTapButton('touch-btn-blink', () => {
    app.pendingShadowBlink = true;
  });

  // 左侧边缘微缩潜行钮
  bindTapButton('touch-btn-crouch', () => {
    state.crouchToggled = !state.crouchToggled;
    syncVisualState();
  });

  // 底部中央动态可点击情境交互条（营火/望烽/处决/暗袭/门户/残笺一键直达）
  bindTapButton('touch-context-btn', () => {
    if (app.activeLore) {
      app.hideLore?.();
      return;
    }
    app.pendingInteract = true;
  });

  // 嵌入式血条饮酒与暗器切换（彻底省去独立酒钮，血线即交互）
  if (gourdEl) {
    bindTapButton('hero-gourd', () => {
      if (!state.enabled || app.ui?.onTitleScreen || app.modalState) return;
      app.pendingDrink = true;
    });
  }
  if (throwableEl) {
    bindTapButton('hero-throwable', () => {
      if (!state.enabled || app.ui?.onTitleScreen || app.modalState) return;
      app.pendingCycleWeapon = true;
    });
  }

  // 顶栏极简双印钮：「图」（轻点开舆图 · 长按 0.42s 唤清风引路）+「歇」（暂歇菜单）
  if (mapBtnEl) {
    let mapPid = null;
    let mapLongFired = false;
    let mapHoldTimer = null;
    const clearMapTimer = () => {
      if (mapHoldTimer) {
        clearTimeout(mapHoldTimer);
        mapHoldTimer = null;
      }
    };
    mapBtnEl.addEventListener('pointerdown', (e) => {
      if (!state.enabled || mapPid !== null) return;
      e.preventDefault();
      e.stopPropagation();
      app.audio?.unlock?.();
      mapPid = e.pointerId;
      mapLongFired = false;
      try { mapBtnEl.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      mapBtnEl.classList.add('pressed');
      clearMapTimer();
      mapHoldTimer = setTimeout(() => {
        if (mapPid === null) return;
        mapLongFired = true;
        app.triggerGuidingWind?.();
      }, 420);
    }, { passive: false });

    const endMap = (e) => {
      if (mapPid === null || e.pointerId !== mapPid) return;
      mapPid = null;
      clearMapTimer();
      mapBtnEl.classList.remove('pressed');
      if (!mapLongFired && e.type === 'pointerup') {
        if (app.worldState.transition) return;
        if (app.compendium) app.compendium.open = false;
        app.worldState.mapOpen = !app.worldState.mapOpen;
        if (app.worldState.mapOpen) app.clearAllHeld?.();
        syncVisualState();
      }
    };
    mapBtnEl.addEventListener('pointerup', endMap);
    mapBtnEl.addEventListener('pointercancel', endMap);
    mapBtnEl.addEventListener('lostpointercapture', endMap);
  }

  bindTapButton('touch-btn-pause', () => {
    if (app.activeLore) app.hideLore?.();
    else if (app.worldState.mapOpen) app.worldState.mapOpen = false;
    else if (app.compendium && app.compendium.open) app.compendium.open = false;
    else app.openPauseMenu?.();
    syncVisualState();
  });

  if (closeOverlayBtn) {
    closeOverlayBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (app.scenicRest?.active && !app.worldState.mapOpen && !app.compendium?.open) {
        app.stopScenicRest();
        syncVisualState();
        return;
      }
      if (app.worldState.mapOpen) app.worldState.mapOpen = false;
      if (app.compendium && app.compendium.open) app.compendium.open = false;
      syncVisualState();
    });
  }

  // 移动端轻触残笺可直接收起阅读栏
  if (loreEl) {
    loreEl.addEventListener('click', () => {
      if (app.activeLore) app.hideLore?.();
    });
  }

  // 轻触敌身硬锁定：直接在画布上点击敌人即可锁定/切换，点空地解除锁定（零独立锁钮！）
  if (stageCanvas) {
    let tapPid = null;
    let tapStartX = 0;
    let tapStartY = 0;
    let tapStartT = 0;

    stageCanvas.addEventListener('pointerdown', (e) => {
      if (!state.enabled || tapPid !== null) return;
      if (app.ui?.onTitleScreen || app.modalState || app.worldState?.mapOpen || app.compendium?.open) return;
      if (app.startupIntro && app.startupIntro.isActive()) return;
      tapPid = e.pointerId;
      tapStartX = e.clientX;
      tapStartY = e.clientY;
      tapStartT = performance.now();
    }, { passive: true });

    const cancelCanvasTap = (e) => {
      if (e.pointerId === tapPid) tapPid = null;
    };
    stageCanvas.addEventListener('pointercancel', cancelCanvasTap);
    stageCanvas.addEventListener('pointerup', (e) => {
      if (e.pointerId !== tapPid) return;
      tapPid = null;
      if (!state.enabled) return;
      if (app.ui?.onTitleScreen || app.modalState || app.worldState?.mapOpen || app.compendium?.open) return;
      if (Math.hypot(e.clientX - tapStartX, e.clientY - tapStartY) > 16) return;
      if (performance.now() - tapStartT > 300) return;
      if (app.cutsceneDir && app.cutsceneDir.active) {
        app.skipInkCutscene?.();
        return;
      }
      if (app.scenicRest && app.scenicRest.active) {
        app.stopScenicRest?.();
        return;
      }
      if (app.ui.duelResult === 'lose') {
        app.respawnAtLastCampfire?.();
        return;
      }

      const rect = stageCanvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const zoom = Math.max(0.25, app._lastEffZoom || (app.ui?.zoom || 0.9) * (app.viewScale || 1));
      const wx = (app._viewX ?? app.camX) + (sx - (app.viewW || rect.width) * 0.5) / zoom;
      const wy = (app._viewY ?? app.camY) + (sy - (app.viewH || rect.height) * 0.5) / zoom;

      const pool = app.worldState.activeCave
        ? (app.worldState.activeCave.enemies || [])
        : (app.enemies || []);
      const candidates = [...pool];
      if (!app.worldState.activeCave && app.continent?.qinDemonBoss?.boss?.awake) {
        candidates.push(app.continent.qinDemonBoss.boss);
      }

      let best = null;
      let bestDist = 66;
      const cliffH = app.worldState.activeCave ? 0 : CONTINUOUS_CLIFF_H;
      for (let i = 0; i < candidates.length; i++) {
        const en = candidates[i];
        if (!en || en.hiddenMigrated || en.animState === 'dead' || en.yielded || en.standDown || en.inShadowStealth) continue;
        const enScreenY = en.y - (en.terrainZ || 0) * cliffH - 26;
        const d = Math.hypot(en.x - wx, enScreenY - wy);
        if (d < bestDist) {
          bestDist = d;
          best = en;
        }
      }
      if (best) {
        app.lockedTarget = (app.lockedTarget === best) ? null : best;
        app.audio?.play?.('relic_read');
      } else if (app.lockedTarget) {
        app.lockedTarget = null;
      }
    }, { passive: true });
  }

  // 混合触屏设备首次触碰自动唤醒触控界面
  if (typeof window !== 'undefined') {
    window.addEventListener('touchstart', () => {
      if (!state.enabled) {
        setEnabled(true);
      }
    }, { passive: true, once: true });
  }

  function syncVisualState() {
    if (!rootEl) return;
    const overlayOpen = Boolean(
      (app.worldState && app.worldState.mapOpen)
      || (app.compendium && app.compendium.open),
    );
    const hidePad = Boolean(
      !state.enabled
      || (app.startupIntro && app.startupIntro.isActive())
      || (app.ui && app.ui.onTitleScreen)
      || Boolean(app.modalState)
      || Boolean(app.cutsceneDir && app.cutsceneDir.active)
      || Boolean(app.scenicRest && app.scenicRest.active)
      || overlayOpen,
    );
    rootEl.classList.toggle('visible', !hidePad);
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.toggle('canvas-overlay-open', overlayOpen);
    }
    if (closeOverlayBtn) {
      // 静坐时摇杆和战斗键全部隐藏，给纯触屏玩家保留起身入口。
      const resting = app.scenicRest?.active && !overlayOpen && !app.modalState && !app.ui?.onTitleScreen;
      const label = resting ? '起身' : '返回';
      if (closeOverlayBtn.textContent !== label) closeOverlayBtn.textContent = label;
      closeOverlayBtn.classList.toggle('visible', state.enabled && Boolean(resting));
    }
    if (hidePad && state.joyPointerId !== null) {
      resetJoystick();
    }

    const now = performance.now();

    // 斩蓄力金环实时进度
    if (attackBtnEl && attackRingEl) {
      const canHeavy = Boolean(app.hero && app.hero.abilities && app.hero.abilities.heavyCleave);
      if (state.attackHoldStart > 0 && app.held.attack && canHeavy) {
        const holdSec = (now - state.attackHoldStart) * 0.001;
        if (holdSec >= 0.16) {
          attackBtnEl.classList.add('charging');
          const ratio = clamp((holdSec - 0.16) / 0.44, 0, 1);
          attackRingEl.style.strokeDashoffset = (RING_CIRC * (1 - ratio)).toFixed(1);
        }
      } else if (attackBtnEl.classList.contains('charging')) {
        attackBtnEl.classList.remove('charging');
        attackRingEl.style.strokeDashoffset = RING_CIRC.toFixed(1);
      }
    }

    // 绝 / 暗 双态印钮动态文案与居合蓄势环
    if (specialBtnEl) {
      const hasIaido = Boolean(app.hero && app.hero.abilities && app.hero.abilities.iaido);
      const activeWepId = app.hero?.throwables?.activeId || 'pebble';
      const wepShort = WEAPON_SHORT_NAMES[activeWepId] || '飞石';
      const glyphTxt = hasIaido ? '绝' : '暗';
      const subTxt = hasIaido ? `拔·${wepShort.slice(0, 1)}` : wepShort;
      if (specialGlyphEl && specialGlyphEl.textContent !== glyphTxt) specialGlyphEl.textContent = glyphTxt;
      if (specialSubEl && specialSubEl.textContent !== subTxt) specialSubEl.textContent = subTxt;
      if (specialRingEl && state.specialHoldingDraw && state.specialHoldStart > 0) {
        const holdSec = (now - state.specialHoldStart) * 0.001;
        const ratio = clamp((holdSec - 0.16) / 0.55, 0, 1);
        specialRingEl.style.strokeDashoffset = (RING_CIRC * (1 - ratio)).toFixed(1);
      }
    }

    // 逐影印钮按解锁状态浮现
    if (blinkBtnEl) {
      const hasBlink = Boolean(app.hero && app.hero.abilities && app.hero.abilities.shadowBlink);
      blinkBtnEl.style.display = hasBlink ? 'flex' : 'none';
    }

    // 左侧微缩潜行钮：Boss 战中自动隐藏，绝不干扰战斗视野
    if (crouchBtnEl) {
      const inBossFight = Boolean(
        app.boss && app.boss.awake && app.boss.animState !== 'dead' && !app.boss.yielded && !app.boss.standDown,
      );
      crouchBtnEl.style.display = inBossFight ? 'none' : 'flex';
      crouchBtnEl.classList.toggle('toggled', Boolean(state.crouchToggled));
    }

    // 血条嵌入式酒葫芦空/满态反馈
    if (gourdEl) {
      gourdEl.classList.toggle('empty', (app.hero?.gourds || 0) <= 0);
    }

    // 底部中央动态可点击情境交互条（无目标时彻底隐去，零常驻占位）
    if (contextBtnEl && contextLabelEl) {
      const ctxText = app.activeLore ? '轻触收起残笺' : (app._nearInteractText || '');
      const showCtx = Boolean(!hidePad && ctxText);
      contextBtnEl.classList.toggle('visible', showCtx);
      contextBtnEl.classList.toggle('urgent', Boolean(!app.activeLore && app._nearInteractUrgent));
      if (showCtx && contextLabelEl.textContent !== ctxText) {
        contextLabelEl.textContent = ctxText;
      }
    }
  }

  function clearInputs() {
    resetJoystick();
    state.crouchToggled = false;
    state.attackHoldStart = 0;
    state.specialHoldStart = 0;
    state.specialHoldingDraw = false;
  }

  setEnabled(detectTouchCapable());

  return {
    setEnabled,
    isEnabled: () => state.enabled,
    clearInputs,
    syncVisualState,
    getState: () => {
      const actionBtns = document.querySelectorAll('#touch-action-pad .touch-btn');
      let visibleActionCount = 0;
      for (const b of actionBtns) {
        if (window.getComputedStyle(b).display !== 'none') visibleActionCount++;
      }
      const topBtns = document.querySelectorAll('#touch-top-bar .touch-top-pill');
      return {
        enabled: state.enabled,
        moveX: state.moveX,
        moveY: state.moveY,
        wantRun: state.wantRun,
        crouchToggled: state.crouchToggled,
        padVisible: Boolean(rootEl && rootEl.classList.contains('visible')),
        visibleActionButtons: visibleActionCount,
        topBarButtons: topBtns.length,
        contextVisible: Boolean(contextBtnEl && contextBtnEl.classList.contains('visible')),
        contextLabel: contextLabelEl ? contextLabelEl.textContent : '',
      };
    },
  };
}
