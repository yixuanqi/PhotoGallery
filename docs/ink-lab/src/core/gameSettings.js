// 商业化设置持久化与标准手柄（Gamepad API）适配模块
// 严格锁定地面五键武侠操控：移动/疾跑/闪避/轻重斩/居合/架刀弹反/交互/饮酒/抛石/舆图/暂停

export const GAME_SETTINGS_KEY = 'ink_lab.settings.v1';

export const DEFAULT_GAME_SETTINGS = Object.freeze({
  masterVol: 0.9,
  sfxVol: 1.0,
  ambVol: 0.85,
  bossDrumVol: 0.85,
  screenShake: true,
  hitFlash: true,
  perfMode: 'auto', // 'auto' | 'eco' | 'high'
});

const VALID_PERF_MODES = new Set(['auto', 'eco', 'high']);

export function resolvePerfProfile(perfMode = 'auto', {
  isTouch = false,
  vw = 1280,
  vh = 720,
} = {}) {
  const mode = VALID_PERF_MODES.has(perfMode) ? perfMode : 'auto';
  const isMobileLike = Boolean(isTouch || Math.max(vw || 0, vh || 0) <= 960);
  if (mode === 'eco') {
    return {
      mode: 'eco',
      label: '省电低温 (30帧 · 低热)',
      maxDpr: 1.15,
      targetFps: 30,
      isMobileLike,
    };
  }
  if (mode === 'high') {
    return {
      mode: 'high',
      label: '高清高帧 (60帧)',
      maxDpr: 2.0,
      targetFps: 60,
      isMobileLike,
    };
  }
  if (isMobileLike) {
    return {
      mode: 'auto',
      label: '自动推荐 (45帧 · 降热)',
      maxDpr: 1.35,
      targetFps: 45,
      isMobileLike: true,
    };
  }
  return {
    mode: 'auto',
    label: '自动推荐 (60帧)',
    maxDpr: 2.0,
    targetFps: 60,
    isMobileLike: false,
  };
}

function clampSettingUnit(v, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, Math.round(n * 100) / 100));
}

export function sanitizeGameSettings(raw) {
  const src = (raw && typeof raw === 'object') ? raw : {};
  return {
    masterVol: clampSettingUnit(src.masterVol, DEFAULT_GAME_SETTINGS.masterVol),
    sfxVol: clampSettingUnit(src.sfxVol, DEFAULT_GAME_SETTINGS.sfxVol),
    ambVol: clampSettingUnit(src.ambVol, DEFAULT_GAME_SETTINGS.ambVol),
    bossDrumVol: clampSettingUnit(src.bossDrumVol, DEFAULT_GAME_SETTINGS.bossDrumVol),
    screenShake: typeof src.screenShake === 'boolean' ? src.screenShake : DEFAULT_GAME_SETTINGS.screenShake,
    hitFlash: typeof src.hitFlash === 'boolean' ? src.hitFlash : DEFAULT_GAME_SETTINGS.hitFlash,
    perfMode: VALID_PERF_MODES.has(src.perfMode) ? src.perfMode : DEFAULT_GAME_SETTINGS.perfMode,
  };
}

export function loadGameSettings() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return sanitizeGameSettings(DEFAULT_GAME_SETTINGS);
    }
    const raw = window.localStorage.getItem(GAME_SETTINGS_KEY);
    if (!raw) return sanitizeGameSettings(DEFAULT_GAME_SETTINGS);
    return sanitizeGameSettings(JSON.parse(raw));
  } catch {
    return sanitizeGameSettings(DEFAULT_GAME_SETTINGS);
  }
}

export function saveGameSettings(settings) {
  const clean = sanitizeGameSettings(settings);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(GAME_SETTINGS_KEY, JSON.stringify(clean));
    }
  } catch {
    // 忽略隐私模式下 localStorage 写入受限
  }
  return clean;
}

/**
 * 标准手柄（Xbox / DualSense / Switch Pro 通用映射）轮询器
 * 仅在每帧调用 poll()，零事件泄漏、自动处理死区与边沿触发
 */
export function createGamepadBridge() {
  const prev = {
    a: false,
    b: false,
    x: false,
    y: false,
    lb: false,
    rb: false,
    lt: false,
    rt: false,
    select: false,
    start: false,
    l3: false,
    r3: false,
    up: false,
    down: false,
    left: false,
    right: false,
    stickUp: false,
    stickDown: false,
    stickLeft: false,
    stickRight: false,
  };

  function btnDown(gp, idx) {
    const b = gp && gp.buttons && gp.buttons[idx];
    return Boolean(b && (b.pressed || b.value > 0.45));
  }

  function poll() {
    const out = {
      connected: false,
      moveX: 0,
      moveY: 0,
      wantRun: false,
      drawHeld: false,
      attackHeld: false,
      guardHeld: false,
      justAttackPressed: false,
      justAttackReleased: false,
      justGuardPressed: false,
      justDash: false,
      justCrouchToggle: false,
      justInteract: false,
      justDrink: false,
      justThrow: false,
      justCycleWeapon: false,
      justLockToggle: false,
      justMap: false,
      justPause: false,
      navUp: false,
      navDown: false,
      navLeft: false,
      navRight: false,
      navConfirm: false,
      navCancel: false,
    };
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return out;
    let pads;
    try {
      pads = navigator.getGamepads();
    } catch {
      return out;
    }
    if (!pads) return out;
    let gp = null;
    for (let i = 0; i < pads.length; i++) {
      if (pads[i] && pads[i].connected) {
        gp = pads[i];
        break;
      }
    }
    if (!gp) {
      for (const k of Object.keys(prev)) prev[k] = false;
      return out;
    }

    out.connected = true;
    const ax0 = (gp.axes && gp.axes[0]) || 0;
    const ax1 = (gp.axes && gp.axes[1]) || 0;
    const deadzone = 0.24;
    const sx = Math.abs(ax0) > deadzone ? ax0 : 0;
    const sy = Math.abs(ax1) > deadzone ? ax1 : 0;

    const cur = {
      a: btnDown(gp, 0),
      b: btnDown(gp, 1),
      x: btnDown(gp, 2),
      y: btnDown(gp, 3),
      lb: btnDown(gp, 4),
      rb: btnDown(gp, 5),
      lt: btnDown(gp, 6),
      rt: btnDown(gp, 7),
      select: btnDown(gp, 8),
      start: btnDown(gp, 9),
      l3: btnDown(gp, 10),
      r3: btnDown(gp, 11),
      up: btnDown(gp, 12),
      down: btnDown(gp, 13),
      left: btnDown(gp, 14),
      right: btnDown(gp, 15),
      stickUp: sy < -0.58,
      stickDown: sy > 0.58,
      stickLeft: sx < -0.58,
      stickRight: sx > 0.58,
    };

    out.moveX = sx;
    out.moveY = sy;
    if (out.moveX === 0 && (cur.left || cur.right)) out.moveX = (cur.right ? 1 : 0) - (cur.left ? 1 : 0);
    if (out.moveY === 0 && (cur.up || cur.down)) out.moveY = (cur.down ? 1 : 0) - (cur.up ? 1 : 0);

    out.wantRun = cur.lt;
    out.attackHeld = cur.x;
    out.drawHeld = cur.y;
    out.guardHeld = cur.rb || cur.rt;

    out.justAttackPressed = cur.x && !prev.x;
    out.justAttackReleased = !cur.x && prev.x;
    out.justGuardPressed = (cur.rb && !prev.rb) || (cur.rt && !prev.rt);
    out.justDash = (cur.b && !prev.b) || (cur.lb && !prev.lb);
    out.justCrouchToggle = cur.r3 && !prev.r3;
    out.justInteract = cur.a && !prev.a;
    out.justDrink = cur.up && !prev.up;
    out.justThrow = cur.down && !prev.down;
    out.justCycleWeapon = (cur.left && !prev.left) || (cur.right && !prev.right);
    out.justLockToggle = cur.l3 && !prev.l3;
    out.justMap = cur.select && !prev.select;
    out.justPause = cur.start && !prev.start;

    out.navUp = (cur.up && !prev.up) || (cur.stickUp && !prev.stickUp);
    out.navDown = (cur.down && !prev.down) || (cur.stickDown && !prev.stickDown);
    out.navLeft = (cur.left && !prev.left) || (cur.stickLeft && !prev.stickLeft);
    out.navRight = (cur.right && !prev.right) || (cur.stickRight && !prev.stickRight);
    out.navConfirm = cur.a && !prev.a;
    out.navCancel = cur.b && !prev.b;

    prev.a = cur.a; prev.b = cur.b; prev.x = cur.x; prev.y = cur.y;
    prev.lb = cur.lb; prev.rb = cur.rb; prev.lt = cur.lt; prev.rt = cur.rt;
    prev.select = cur.select; prev.start = cur.start; prev.l3 = cur.l3; prev.r3 = cur.r3;
    prev.up = cur.up; prev.down = cur.down; prev.left = cur.left; prev.right = cur.right;
    prev.stickUp = cur.stickUp; prev.stickDown = cur.stickDown;
    prev.stickLeft = cur.stickLeft; prev.stickRight = cur.stickRight;
    return out;
  }

  return { poll };
}
