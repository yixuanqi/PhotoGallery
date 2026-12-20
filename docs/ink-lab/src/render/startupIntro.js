// 纯程序宋元水墨 10 秒开篇过场动画（宣纸滴墨 → 斧劈皴丹霞苍松归雁 → 真骨架水墨侠客居合一闪落印 → 墨散入画）
// 直接复用主引擎骨架与笔墨渲染器（drawSwordsmanInk + createBrushBank），彻底告别简笔几何占位！

import { clamp, lerp } from '../core/math.js';
import {
  createSwordsmanRig,
  drawSwordsmanInk,
  startCombatAction,
  updateSwordsmanRig,
} from '../combat/skeletonRig.js';

export const INTRO_TOTAL_DURATION = 10.2;

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function easeOutCubic(t) {
  const u = clamp(t, 0, 1);
  return 1 - Math.pow(1 - u, 3);
}

function easeOutExpo(t) {
  const u = clamp(t, 0, 1);
  return u >= 1 ? 1 : 1 - Math.pow(2, -9 * u);
}

function makeSeededRng(seed = 20260912) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 预生成宣纸纤维、飞沙火星、斧劈山脊折点与水墨归雁 */
function createIntroAssets() {
  const rng = makeSeededRng(20261214);
  const fibers = [];
  for (let i = 0; i < 160; i++) {
    fibers.push({
      x: rng(),
      y: rng(),
      len: 0.018 + rng() * 0.052,
      ang: (rng() - 0.5) * 0.65,
      alpha: 0.025 + rng() * 0.050,
      dark: rng() < 0.55,
    });
  }
  const embers = [];
  for (let i = 0; i < 64; i++) {
    embers.push({
      x0: rng(),
      y0: 0.14 + rng() * 0.74,
      vx: 0.032 + rng() * 0.072,
      vy: -0.015 + (rng() - 0.5) * 0.022,
      size: 1.1 + rng() * 2.2,
      phase: rng() * Math.PI * 2,
      crimson: rng() < 0.44,
    });
  }
  const slashFlicks = [];
  for (let i = 0; i < 46; i++) {
    const u = rng();
    const spread = (rng() - 0.5) * 0.22;
    slashFlicks.push({
      u,
      ox: (rng() - 0.5) * 0.035,
      oy: (rng() - 0.5) * 0.035,
      vx: Math.cos(-0.20 + spread) * (0.09 + rng() * 0.18),
      vy: Math.sin(-0.20 + spread) * (0.09 + rng() * 0.18) - 0.02,
      r: 1.5 + rng() * 4.8,
      crimson: rng() < 0.38,
    });
  }
  const inkDrops = [
    { t0: 0.32, x: 0.35, y: 0.48, maxR: 0.24, lobes: 7, seed: 1.3 },
    { t0: 1.00, x: 0.65, y: 0.55, maxR: 0.29, lobes: 9, seed: 2.7 },
    { t0: 1.70, x: 0.50, y: 0.41, maxR: 0.20, lobes: 6, seed: 4.1 },
  ];
  const geese = [
    { x0: 0.44, y0: 0.25, sc: 1.05, ph: 0.0 },
    { x0: 0.49, y0: 0.22, sc: 0.88, ph: 1.1 },
    { x0: 0.54, y0: 0.27, sc: 0.78, ph: 2.3 },
    { x0: 0.39, y0: 0.29, sc: 0.72, ph: 3.4 },
    { x0: 0.58, y0: 0.24, sc: 0.66, ph: 4.6 },
  ];
  return { fibers, embers, slashFlicks, inkDrops, geese };
}

/** 有机水墨渗墨晕染（多瓣纤维边缘，零硬黑卡通描边） */
function drawInkBloom(ctx, cx, cy, radius, alpha, seed, lobes, colorRgb = '28, 22, 18') {
  if (radius <= 1 || alpha <= 0.002) return;
  ctx.save();
  ctx.translate(cx, cy);
  for (let layer = 0; layer < 3; layer++) {
    const rLayer = radius * (1.0 - layer * 0.24);
    const aLayer = alpha * (layer === 0 ? 0.25 : layer === 1 ? 0.34 : 0.42);
    ctx.beginPath();
    const steps = 40;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const wobble = 1
        + Math.sin(a * lobes + seed + layer * 1.4) * 0.085
        + Math.cos(a * (lobes + 3) - seed * 1.7) * 0.045;
      const px = Math.cos(a) * rLayer * wobble;
      const py = Math.sin(a) * rLayer * wobble * 0.88;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const g = ctx.createRadialGradient(0, 0, rLayer * 0.12, 0, 0, rLayer * 1.12);
    g.addColorStop(0, `rgba(${colorRgb}, ${aLayer.toFixed(3)})`);
    g.addColorStop(0.68, `rgba(${colorRgb}, ${(aLayer * 0.72).toFixed(3)})`);
    g.addColorStop(1, `rgba(${colorRgb}, 0)`);
    ctx.fillStyle = g;
    ctx.fill();
  }
  ctx.restore();
}

/** 宋元「斧劈皴」峻峭山脊（尖锐棱角岩块 + 斜向斧劈阴面皴笔，彻底替代正弦波假山！） */
function drawCraggyMountainRange(ctx, w, h, {
  peaks, // Array of [u, yFrac]
  alpha,
  litColor,
  shadowColor,
  baseColor,
  cunAlpha = 0.28,
}) {
  if (alpha <= 0.004 || !peaks.length) return;
  ctx.save();
  ctx.globalAlpha = alpha;

  const pts = peaks.map(([u, yf]) => ({ x: u * w, y: yf * h }));

  // 1) 主体岩影剪影
  ctx.beginPath();
  ctx.moveTo(-10, h + 10);
  ctx.lineTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.lineTo(w + 10, h + 10);
  ctx.closePath();
  const minY = Math.min(...pts.map((p) => p.y));
  const mg = ctx.createLinearGradient(0, minY, 0, h);
  mg.addColorStop(0, litColor);
  mg.addColorStop(0.55, shadowColor);
  mg.addColorStop(1, baseColor);
  ctx.fillStyle = mg;
  ctx.fill();

  // 2) 斧劈皴受光/背光折面（每座峰顶向右下劈出冷暗岩面与飞白纹理）
  for (let i = 1; i < pts.length - 1; i++) {
    const pPrev = pts[i - 1];
    const pCur = pts[i];
    const pNext = pts[i + 1];
    if (pCur.y < pPrev.y && pCur.y < pNext.y) {
      // 山峰右侧背光面：锐利三角形斧劈暗面
      ctx.beginPath();
      ctx.moveTo(pCur.x, pCur.y);
      ctx.lineTo(pNext.x, pNext.y);
      ctx.lineTo(pCur.x + (pNext.x - pCur.x) * 0.42, Math.min(h, pCur.y + h * 0.24));
      ctx.closePath();
      ctx.fillStyle = `rgba(12, 9, 8, ${cunAlpha.toFixed(3)})`;
      ctx.fill();

      // 左侧迎暮阳赭金高光脊线
      ctx.strokeStyle = `rgba(224, 152, 92, ${(cunAlpha * 0.72).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(pPrev.x, pPrev.y);
      ctx.lineTo(pCur.x, pCur.y);
      ctx.stroke();

      // 3 道斜向干笔斧劈短皴
      ctx.strokeStyle = `rgba(16, 12, 10, ${(cunAlpha * 0.95).toFixed(3)})`;
      ctx.lineWidth = 2.0;
      for (let c = 0; c < 3; c++) {
        const fx = lerp(pCur.x, pNext.x, 0.18 + c * 0.20);
        const fy = lerp(pCur.y, pNext.y, 0.18 + c * 0.20) + 6;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx - 18 - c * 6, fy + 26 + c * 8);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

/** 宋元马远式「崖畔苍松」（虬曲苍劲枝干 + 叠墨横展针叶团，置于右崖构图） */
function drawSongYuanCliffPine(ctx, rootX, rootY, scale, t, alpha) {
  if (alpha <= 0.004) return;
  ctx.save();
  ctx.translate(rootX, rootY);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;

  const sway = Math.sin(t * 1.4) * 3.2;

  // 主干（三折虬曲如铁钩，渐细笔触）
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#17110e';
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(0, 12);
  ctx.quadraticCurveTo(18, -32, -8, -74);
  ctx.stroke();

  ctx.lineWidth = 9.5;
  ctx.beginPath();
  ctx.moveTo(-8, -74);
  ctx.quadraticCurveTo(-36, -112, -82 + sway * 0.4, -124);
  ctx.stroke();

  // 左伸苍枝（迎风斜探崖外，如马远《踏歌图》苍松）
  ctx.lineWidth = 6.2;
  ctx.beginPath();
  ctx.moveTo(-26, -94);
  ctx.quadraticCurveTo(-76, -104, -134 + sway * 0.8, -96);
  ctx.stroke();

  // 右上挑枝
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.moveTo(-6, -78);
  ctx.quadraticCurveTo(28, -116, 62 + sway * 0.5, -138);
  ctx.stroke();

  // 干笔赭金树皮受光高光
  ctx.strokeStyle = 'rgba(182, 124, 78, 0.24)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-3, 4);
  ctx.quadraticCurveTo(11, -34, -12, -74);
  ctx.stroke();

  // 5 组宋元水墨针叶云团（多瓣细短松针扇面，绝非圆球！）
  const pads = [
    { x: -136 + sway * 0.9, y: -98,  rx: 46, ry: 15, needles: 16 },
    { x: -84  + sway * 0.5, y: -128, rx: 56, ry: 18, needles: 20 },
    { x: -34  + sway * 0.3, y: -116, rx: 42, ry: 14, needles: 14 },
    { x: 18   + sway * 0.3, y: -132, rx: 48, ry: 15, needles: 16 },
    { x: 64   + sway * 0.6, y: -142, rx: 44, ry: 14, needles: 15 },
  ];
  for (let p = 0; p < pads.length; p++) {
    const pd = pads[p];
    // 底层淡墨晕托
    const pg = ctx.createRadialGradient(pd.x, pd.y, 4, pd.x, pd.y, pd.rx);
    pg.addColorStop(0, 'rgba(18, 22, 18, 0.88)');
    pg.addColorStop(0.7, 'rgba(22, 26, 20, 0.64)');
    pg.addColorStop(1, 'rgba(22, 26, 20, 0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.ellipse(pd.x, pd.y, pd.rx, pd.ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // 细密放射松针短簇
    ctx.strokeStyle = 'rgba(14, 17, 14, 0.86)';
    ctx.lineWidth = 1.6;
    for (let k = 0; k < pd.needles; k++) {
      const u = (k / (pd.needles - 1)) * 2 - 1;
      const bx = pd.x + u * pd.rx * 0.82;
      const by = pd.y + 4;
      const a = -Math.PI * 0.5 + u * 0.85;
      const len = pd.ry * (0.95 + (k % 3) * 0.24);
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(a) * len, by + Math.sin(a) * len);
      ctx.stroke();
    }
    // 顶部残阳极细暖缘
    ctx.strokeStyle = 'rgba(214, 152, 92, 0.20)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(pd.x, pd.y - pd.ry * 0.35, pd.rx * 0.72, pd.ry * 0.38, 0, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  }

  ctx.restore();
}

/** 崖畔残破断碑与随风猎猎赤帛残旌 */
function drawBrokenSteleAndPennant(ctx, sx, sy, scale, t, alpha) {
  if (alpha <= 0.004) return;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;

  // 倾斜断碑
  ctx.fillStyle = '#201815';
  ctx.beginPath();
  ctx.moveTo(-11, 6);
  ctx.lineTo(-9, -46);
  ctx.lineTo(-1, -54);
  ctx.lineTo(7, -42);
  ctx.lineTo(12, 6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(218, 162, 98, 0.26)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-9, -46);
  ctx.lineTo(-1, -54);
  ctx.stroke();

  // 碑旁细木杆与残破朱帛（随风向左翻飞）
  ctx.strokeStyle = '#181210';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(15, 6);
  ctx.lineTo(18, -68);
  ctx.stroke();

  const w1 = Math.sin(t * 5.2) * 7;
  const w2 = Math.cos(t * 4.4) * 10;
  ctx.fillStyle = 'rgba(154, 38, 28, 0.82)';
  ctx.beginPath();
  ctx.moveTo(17, -64);
  ctx.quadraticCurveTo(-10, -68 + w1 * 0.5, -42, -56 + w2 * 0.6);
  ctx.lineTo(-32, -48 + w1 * 0.5);
  ctx.quadraticCurveTo(-8, -54 + w2 * 0.4, 17, -50);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/** 夕阳水墨归雁 */
function drawInkGeese(ctx, w, h, geese, t, alpha) {
  if (alpha <= 0.004) return;
  ctx.save();
  ctx.strokeStyle = `rgba(28, 20, 18, ${(alpha * 0.72).toFixed(3)})`;
  ctx.lineCap = 'round';
  for (let i = 0; i < geese.length; i++) {
    const g = geese[i];
    const gx = ((g.x0 - (t - 2.4) * 0.014) % 1.2 + 1.2) % 1.2 * w;
    const gy = g.y0 * h + Math.sin(t * 2.1 + g.ph) * 6;
    const flap = Math.sin(t * 6.5 + g.ph) * 4.5 * g.sc;
    const span = 11 * g.sc;
    ctx.lineWidth = 1.6 * g.sc;
    ctx.beginPath();
    ctx.moveTo(gx - span, gy - flap);
    ctx.quadraticCurveTo(gx - span * 0.45, gy - 4 * g.sc - flap * 0.4, gx, gy);
    ctx.quadraticCurveTo(gx + span * 0.45, gy - 4 * g.sc - flap * 0.4, gx + span, gy - flap);
    ctx.stroke();
  }
  ctx.restore();
}

export function createStartupIntro({
  overlayEl,
  canvasEl,
  skipBtnEl = null,
  soundBtnEl = null,
  audio = null,
  bank = null,
  onComplete = null,
} = {}) {
  const resolvedSoundBtnEl = soundBtnEl || (typeof document !== 'undefined' && document.getElementById ? document.getElementById('startup-intro-sound') : null);
  const assets = createIntroAssets();

  // 实例化真实主角骨架（复用全套宋元水墨关节、竹编斗笠、多段物理披风与横刀拔刀斩！）
  let introRig = createSwordsmanRig(0, 0);
  let rigSimTime = 0;
  let rigSlashTriggered = false;

  function resetIntroRig() {
    introRig = createSwordsmanRig(0, 0);
    introRig.facing = Math.PI;
    introRig.faceSign = -1;
    introRig.depthFacing = 0;
    introRig.abilities.iaido = true;
    introRig.abilities.heavyCleave = true;
    rigSimTime = 0;
    rigSlashTriggered = false;
    // 预热 16 帧令披风与朱巾在朔风中自然舒展
    for (let i = 0; i < 16; i++) {
      stepIntroRig(1 / 60, 0);
    }
  }

  function stepIntroRig(dt, targetElapsed) {
    const safeDt = clamp(dt, 0.004, 0.04);
    introRig.x = 0;
    introRig.y = 0;
    introRig.vx = 0;
    introRig.vy = 0;
    introRig.facing = Math.PI;
    introRig.faceSign = -1;
    introRig.depthFacing = 0;

    // 5.55s–6.35s 纳刀居合蓄势；6.36s 真实拔刀一闪！
    const wantDraw = targetElapsed >= 5.55 && targetElapsed < 6.36;
    if (targetElapsed >= 6.36 && !rigSlashTriggered) {
      rigSlashTriggered = true;
      startCombatAction(introRig, 'iaido_flash', { onEffect: null });
    }
    updateSwordsmanRig(introRig, safeDt, {
      moveX: 0,
      moveY: 0,
      wantRun: false,
      wantCrouch: false,
      wantDraw,
      guardPressed: false,
      guardHeld: false,
      attackPressed: false,
      attackHeld: false,
      attackReleased: false,
      triggerDash: false,
      triggerJump: false,
      bounds: { minX: -2000, maxX: 2000, minY: -2000, maxY: 2000 },
    });
    // 锁定站位在崖巅原点，并施加持续向左的大漠朔风吹拂朱巾与披风！
    introRig.x = 0;
    introRig.y = 0;
    if (introRig.scarf) {
      for (let k = 1; k < introRig.scarf.length; k++) {
        introRig.scarf[k].x -= (2.4 + k * 0.55) + Math.sin(targetElapsed * 7.2 + k) * 0.9;
        introRig.scarf[k].y -= 0.45 + Math.cos(targetElapsed * 5.8 + k) * 0.6;
      }
    }
    if (introRig.cloakTop) {
      for (let k = 1; k < introRig.cloakTop.length; k++) {
        introRig.cloakTop[k].x -= 1.2 + k * 0.25;
      }
    }
    if (introRig.cloakBot) {
      for (let k = 1; k < introRig.cloakBot.length; k++) {
        introRig.cloakBot[k].x -= 1.6 + k * 0.35;
      }
    }
    rigSimTime = targetElapsed;
  }

  function syncRigToTime(targetT) {
    if (targetT < rigSimTime - 0.05 || (targetT < 6.36 && rigSlashTriggered)) {
      resetIntroRig();
    }
    const delta = targetT - rigSimTime;
    if (delta <= 0) return;
    const steps = Math.min(90, Math.max(1, Math.ceil(delta / (1 / 60))));
    const subDt = delta / steps;
    for (let i = 0; i < steps; i++) {
      stepIntroRig(subDt, rigSimTime + subDt);
    }
  }

  resetIntroRig();

  const state = {
    active: false,
    completed: false,
    skipped: false,
    elapsed: 0,
    duration: INTRO_TOTAL_DURATION,
    fadeOut: 0,
    skipping: false,
    cuesFired: {
      guqin: false,
      drum: false,
      slash: false,
      stamp: false,
    },
  };

  function resizeCanvas() {
    if (!canvasEl) return { w: 1280, h: 720 };
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvasEl.getBoundingClientRect ? canvasEl.getBoundingClientRect() : null;
    const w = Math.max(1, Math.round((rect && rect.width > 1) ? rect.width : (window.innerWidth || 1280)));
    const h = Math.max(1, Math.round((rect && rect.height > 1) ? rect.height : (window.innerHeight || 720)));
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (canvasEl.width !== pw || canvasEl.height !== ph) {
      canvasEl.width = pw;
      canvasEl.height = ph;
    }
    const ctx = canvasEl.getContext('2d');
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h, ctx };
  }

  function isAudioReady() {
    return Boolean(audio && typeof audio.isUnlocked === 'function' && audio.isUnlocked());
  }

  function syncSoundPrompt() {
    if (!resolvedSoundBtnEl || !resolvedSoundBtnEl.classList) return;
    resolvedSoundBtnEl.classList.toggle('hidden', isAudioReady());
  }

  function unlockAndCatchUpSound() {
    audio?.unlock?.();
    syncSoundPrompt();
    try {
      const t = state.elapsed;
      if (t < 2.85) {
        state.cuesFired.guqin = true;
        audio?.play?.('guqin_chord');
      } else if (t < 6.38) {
        state.cuesFired.drum = true;
        audio?.play?.('blood_moon');
      } else {
        audio?.play?.('stamp_mark');
      }
    } catch {
      // ignore
    }
  }

  function triggerCue(key, soundKind) {
    if (state.cuesFired[key]) return;
    state.cuesFired[key] = true;
    try {
      audio?.play?.(soundKind);
    } catch {
      // 忽略浏览器未交互前自动播放静音限制
    }
  }

  function finishIntro({ silent = false } = {}) {
    if (!state.active && state.completed) return;
    state.active = false;
    state.completed = true;
    state.skipping = false;
    state.fadeOut = 1;
    overlayEl?.classList.remove('visible');
    document.body.classList.remove('intro-active');
    if (!silent) onComplete?.({ skipped: state.skipped, elapsed: state.elapsed });
  }

  function start({ reset = true } = {}) {
    if (reset) {
      state.elapsed = 0;
      state.fadeOut = 0;
      state.skipping = false;
      state.skipped = false;
      state.completed = false;
      state.cuesFired.guqin = false;
      state.cuesFired.drum = false;
      state.cuesFired.slash = false;
      state.cuesFired.stamp = false;
      resetIntroRig();
    }
    state.active = true;
    try {
      audio?.unlock?.();
    } catch {
      // ignore autoplay restriction until user gesture
    }
    syncSoundPrompt();
    overlayEl?.classList.add('visible');
    document.body.classList.add('intro-active');
    renderFrame();
  }

  function skip({ instant = false } = {}) {
    if (!state.active) return;
    state.skipped = true;
    if (instant) {
      finishIntro();
      return;
    }
    state.skipping = true;
  }

  function setTime(sec) {
    if (!state.active) start({ reset: true });
    state.elapsed = clamp(Number(sec) || 0, 0, state.duration);
    state.skipping = false;
    state.fadeOut = state.elapsed >= 8.35 ? smoothstep(8.35, state.duration, state.elapsed) : 0;
    syncRigToTime(state.elapsed);
    renderFrame();
    return getState();
  }

  function update(dt) {
    if (!state.active) return false;
    const safeDt = clamp(Number(dt) || 0, 0, 0.08);
    if (state.skipping) {
      state.fadeOut = Math.min(1, state.fadeOut + safeDt * 3.4);
      renderFrame();
      if (state.fadeOut >= 1) finishIntro();
      return true;
    }

    state.elapsed += safeDt;
    if (state.elapsed >= 4.4) {
      stepIntroRig(safeDt, state.elapsed);
    }

    if (state.elapsed >= 0.45) triggerCue('guqin', 'guqin_chord');
    if (state.elapsed >= 2.85) triggerCue('drum', 'blood_moon');
    if (state.elapsed >= 6.38) triggerCue('slash', 'iaido_burst');
    if (state.elapsed >= 7.12) triggerCue('stamp', 'stamp_mark');
    syncSoundPrompt();

    if (state.elapsed >= 8.35) {
      state.fadeOut = smoothstep(8.35, state.duration, state.elapsed);
    }

    renderFrame();
    if (state.elapsed >= state.duration) {
      finishIntro();
    }
    return true;
  }

  function renderFrame() {
    const info = resizeCanvas();
    const ctx = info.ctx;
    if (!ctx) return;
    const w = info.w;
    const h = info.h;
    const t = state.elapsed;

    const masterAlpha = 1 - smoothstep(0.0, 1.0, state.fadeOut);
    ctx.clearRect(0, 0, w, h);
    if (masterAlpha <= 0.002) return;

    ctx.save();
    ctx.globalAlpha = masterAlpha;

    // 1. 古宣底色：由墨夜苏醒为宣纸暮色，刀光后凝为沉郁暮沙丹霞长卷
    const paperAwake = smoothstep(0.0, 1.35, t);
    const duskShift = smoothstep(2.5, 5.2, t);
    const inkNightShift = smoothstep(6.35, 7.55, t);

    const bgTopR = Math.round(lerp(lerp(20, 232, paperAwake), lerp(52, 26, inkNightShift), duskShift));
    const bgTopG = Math.round(lerp(lerp(16, 219, paperAwake), lerp(38, 19, inkNightShift), duskShift));
    const bgTopB = Math.round(lerp(lerp(13, 191, paperAwake), lerp(28, 16, inkNightShift), duskShift));

    const bgBotR = Math.round(lerp(lerp(16, 212, paperAwake), lerp(34, 18, inkNightShift), duskShift));
    const bgBotG = Math.round(lerp(lerp(12, 192, paperAwake), lerp(24, 13, inkNightShift), duskShift));
    const bgBotB = Math.round(lerp(lerp(10, 156, paperAwake), lerp(18, 11, inkNightShift), duskShift));

    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, `rgb(${bgTopR}, ${bgTopG}, ${bgTopB})`);
    bgGrad.addColorStop(1, `rgb(${bgBotR}, ${bgBotG}, ${bgBotB})`);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 宣纸细纤维
    const fiberVis = paperAwake * (1 - duskShift * 0.60);
    if (fiberVis > 0.02) {
      ctx.save();
      ctx.lineWidth = 1;
      for (let i = 0; i < assets.fibers.length; i++) {
        const f = assets.fibers[i];
        const fx = f.x * w;
        const fy = f.y * h;
        const fl = f.len * w;
        ctx.strokeStyle = f.dark
          ? `rgba(74, 56, 38, ${(f.alpha * fiberVis).toFixed(3)})`
          : `rgba(255, 246, 224, ${(f.alpha * 1.1 * fiberVis).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx + Math.cos(f.ang) * fl, fy + Math.sin(f.ang) * fl);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. 第一幕（0.32s – 3.8s）：三滴浓墨落宣
    const dropFade = 1 - smoothstep(3.1, 5.1, t);
    if (dropFade > 0.01) {
      for (let i = 0; i < assets.inkDrops.length; i++) {
        const d = assets.inkDrops[i];
        if (t < d.t0) continue;
        const p = easeOutExpo((t - d.t0) / 1.9);
        const rad = Math.min(w, h) * d.maxR * p;
        drawInkBloom(ctx, d.x * w, d.y * h, rad, dropFade * (0.85 - p * 0.12), d.seed, d.lobes, '26, 20, 17');
      }
    }

    // 3. 第二幕（2.4s – 10.2s）：赤沙残阳 + 水墨归雁 + 宋元斧劈皴丹霞峭壁 + 崖畔苍松断碑
    const vistaIn = smoothstep(2.4, 4.0, t);
    if (vistaIn > 0.01) {
      const sunX = w * 0.64;
      const sunY = h * lerp(0.45, 0.31, smoothstep(2.4, 6.2, t));
      const sunR = Math.min(w, h) * 0.115;

      // 暮沙天际暖辉（衬托右侧苍松与真水墨侠客轮廓！）
      const skyGlow = ctx.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, Math.max(w, h) * 0.56);
      skyGlow.addColorStop(0, `rgba(226, 98, 56, ${(0.42 * vistaIn).toFixed(3)})`);
      skyGlow.addColorStop(0.42, `rgba(176, 84, 48, ${(0.20 * vistaIn).toFixed(3)})`);
      skyGlow.addColorStop(1, 'rgba(38, 22, 18, 0)');
      ctx.fillStyle = skyGlow;
      ctx.fillRect(0, 0, w, h);

      // 赤阳日轮
      ctx.fillStyle = `rgba(198, 56, 38, ${(0.78 * vistaIn).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 0.62, 0, Math.PI * 2);
      ctx.fill();

      // 水墨归雁掠过残阳
      drawInkGeese(ctx, w, h, assets.geese, t, vistaIn * 0.85);

      // 远景斧劈皴苍山（微慢推镜）
      const pan = (t - 2.4) * 0.004;
      drawCraggyMountainRange(ctx, w, h, {
        peaks: [
          [-0.02, 0.72], [0.10 - pan, 0.64], [0.22 - pan, 0.70], [0.38 - pan, 0.54],
          [0.50 - pan, 0.65], [0.66 - pan, 0.50], [0.80 - pan, 0.58], [0.94 - pan, 0.44], [1.04, 0.54],
        ],
        alpha: vistaIn * 0.52,
        litColor: 'rgba(104, 78, 62, 0.72)',
        shadowColor: 'rgba(54, 38, 30, 0.82)',
        baseColor: 'rgba(24, 17, 14, 0.94)',
        cunAlpha: 0.22,
      });

      // 山谷淡墨云海
      for (let m = 0; m < 3; m++) {
        const mx = ((w * (0.16 + m * 0.34) + (t - 2.4) * (14 + m * 6)) % (w + 360)) - 180;
        const my = h * (0.64 + m * 0.07);
        const mg = ctx.createRadialGradient(mx, my, 12, mx, my, 230);
        mg.addColorStop(0, `rgba(238, 214, 178, ${(0.18 * vistaIn).toFixed(3)})`);
        mg.addColorStop(1, 'rgba(238, 214, 178, 0)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.ellipse(mx, my, 260, 44, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 中景丹霞断壁（马远一角半边：左下低伏、右侧高峻）
      drawCraggyMountainRange(ctx, w, h, {
        peaks: [
          [-0.02, 0.82], [0.14, 0.74], [0.26, 0.79], [0.42, 0.72],
          [0.56, 0.80], [0.70, 0.67], [0.84, 0.62], [1.04, 0.68],
        ],
        alpha: vistaIn * 0.82,
        litColor: 'rgba(72, 48, 36, 0.88)',
        shadowColor: 'rgba(34, 24, 19, 0.94)',
        baseColor: 'rgba(16, 11, 9, 0.98)',
        cunAlpha: 0.36,
      });

      // 右侧前景「丹霞悬台」与宋元苍松、断碑（承托真实关节水墨侠客！）
      const cliffTopY = h * 0.79;
      const heroX = w * 0.75;
      const heroY = cliffTopY - 2;

      // 崖后一层暖金暮雾托底，让真实水墨侠客与苍松层次极其清透
      const heroBackGlow = ctx.createRadialGradient(heroX, heroY - 58, 12, heroX, heroY - 48, Math.min(w, h) * 0.32);
      heroBackGlow.addColorStop(0, `rgba(246, 206, 148, ${(0.34 * vistaIn).toFixed(3)})`);
      heroBackGlow.addColorStop(0.55, `rgba(196, 116, 70, ${(0.14 * vistaIn).toFixed(3)})`);
      heroBackGlow.addColorStop(1, 'rgba(40, 24, 18, 0)');
      ctx.fillStyle = heroBackGlow;
      ctx.beginPath();
      ctx.arc(heroX, heroY - 48, Math.min(w, h) * 0.32, 0, Math.PI * 2);
      ctx.fill();

      // 崖畔苍松（居侠客右后方，枝干斜探左上方形成宋元抱景！）
      const pineSc = clamp(Math.min(w, h) / 620, 0.62, 1.25);
      drawSongYuanCliffPine(ctx, w * 0.91, cliffTopY + 12, pineSc, t, vistaIn * 0.94);

      // 左侧远崖断碑残旌
      drawBrokenSteleAndPennant(ctx, w * 0.16, h * 0.75, pineSc * 0.72, t, vistaIn * 0.86);

      // 前景丹霞斧劈悬崖台面（带暖赭受光崖唇与层岩裂纹）
      ctx.save();
      ctx.globalAlpha = vistaIn * 0.98;
      ctx.beginPath();
      ctx.moveTo(w * 0.54, h + 10);
      ctx.lineTo(w * 0.60, cliffTopY + 26);
      ctx.lineTo(w * 0.65, cliffTopY + 4);
      ctx.lineTo(w * 0.72, cliffTopY - 4);
      ctx.lineTo(w * 0.86, cliffTopY - 2);
      ctx.lineTo(w + 10, cliffTopY + 10);
      ctx.lineTo(w + 10, h + 10);
      ctx.closePath();
      const cfGrad = ctx.createLinearGradient(0, cliffTopY - 6, 0, h);
      cfGrad.addColorStop(0, '#463125');
      cfGrad.addColorStop(0.22, '#2a1d17');
      cfGrad.addColorStop(0.65, '#19120f');
      cfGrad.addColorStop(1, '#100b09');
      ctx.fillStyle = cfGrad;
      ctx.fill();

      // 丹霞崖唇受光暖金干笔勾边 + 斧劈暗裂
      ctx.strokeStyle = 'rgba(224, 166, 108, 0.42)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(w * 0.65, cliffTopY + 4);
      ctx.lineTo(w * 0.72, cliffTopY - 4);
      ctx.lineTo(w * 0.86, cliffTopY - 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(12, 8, 7, 0.56)';
      ctx.lineWidth = 2.2;
      for (let k = 0; k < 4; k++) {
        const rx = w * (0.66 + k * 0.065);
        ctx.beginPath();
        ctx.moveTo(rx, cliffTopY + 4 + (k % 2) * 8);
        ctx.lineTo(rx - 14, cliffTopY + 46 + k * 6);
        ctx.stroke();
      }
      ctx.restore();

      // 飘拂赤沙与火星微粒
      ctx.save();
      for (let i = 0; i < assets.embers.length; i++) {
        const em = assets.embers[i];
        const ex = ((em.x0 + t * em.vx) % 1.12 - 0.06) * w;
        const ey = (em.y0 + Math.sin(t * 1.6 + em.phase) * 0.022 + t * em.vy * 0.35) * h;
        const ea = (0.28 + 0.38 * Math.sin(t * 2.8 + em.phase)) * vistaIn;
        ctx.fillStyle = em.crimson
          ? `rgba(232, 108, 62, ${ea.toFixed(3)})`
          : `rgba(244, 218, 158, ${(ea * 0.85).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(ex, ey, em.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 5. 第三幕（4.7s – 10.2s）：真实关节水墨侠客现身崖巅并拔刀一闪！
      const heroIn = smoothstep(4.65, 5.55, t);
      if (heroIn > 0.01 && bank) {
        const actorSc = clamp(Math.min(w, h) / 600, 0.64, 1.16);
        ctx.save();
        ctx.globalAlpha = masterAlpha * heroIn;
        ctx.translate(heroX, heroY);
        drawSwordsmanInk(ctx, bank, introRig, {
          timeId: 'dusk',
          actorScale: actorSc,
          renderMode: 'normal',
        });
        ctx.restore();
      }
    }

    // 4. 第二幕竖排卷首题句（2.9s – 5.6s，居左上留白处，传统由右向左）
    const poemAlpha = smoothstep(2.9, 3.6, t) * (1 - smoothstep(4.9, 5.7, t));
    if (poemAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = poemAlpha * 0.92;
      const pSize = Math.round(clamp(Math.min(w * 0.017, h * 0.044), 14, 24));
      const stepY = Math.round(pSize * 1.24);
      ctx.font = `600 ${pSize}px "Songti SC", "STSong", "Noto Serif SC", "SimSun", Georgia, serif`;
      ctx.fillStyle = '#f3dfc0';
      ctx.textAlign = 'center';
      const cols = ['景元九年冬 · 赤沙闭关', '沉沙十七骨 · 孤刀问冤'];
      for (let c = 0; c < cols.length; c++) {
        const cx = w * 0.20 - c * Math.round(pSize * 1.85);
        const chars = Array.from(cols[c]);
        for (let k = 0; k < chars.length; k++) {
          ctx.fillText(chars[k], cx, h * 0.19 + k * stepY);
        }
      }
      ctx.restore();
    }

    // 6. 6.38s 居合刀光一闪（横贯画卷的墨金绯红弧斩 + 墨点飞溅）
    if (t >= 6.36 && t <= 7.85) {
      const sp = clamp((t - 6.36) / 0.34, 0, 1);
      const fade = 1 - smoothstep(6.62, 7.65, t);
      const sx0 = w * 0.78;
      const sy0 = h * 0.66;
      const sx1 = lerp(sx0, w * 0.08, easeOutExpo(sp));
      const sy1 = lerp(sy0, h * 0.36, easeOutExpo(sp));

      ctx.save();
      ctx.globalAlpha = fade;
      const sg = ctx.createLinearGradient(sx0, sy0, sx1, sy1);
      sg.addColorStop(0, 'rgba(208, 52, 36, 0.0)');
      sg.addColorStop(0.32, 'rgba(224, 72, 46, 0.86)');
      sg.addColorStop(0.84, 'rgba(255, 232, 166, 0.96)');
      sg.addColorStop(1, 'rgba(255, 250, 236, 1.0)');
      ctx.strokeStyle = sg;
      ctx.lineWidth = lerp(24, 3.5, smoothstep(6.48, 7.35, t));
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx0, sy0);
      ctx.quadraticCurveTo((sx0 + sx1) * 0.5, (sy0 + sy1) * 0.5 - h * 0.05, sx1, sy1);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 248, 224, ${(fade * 0.95).toFixed(3)})`;
      ctx.lineWidth = lerp(6.0, 1.2, smoothstep(6.48, 7.35, t));
      ctx.beginPath();
      ctx.moveTo(lerp(sx0, sx1, 0.2), lerp(sy0, sy1, 0.2));
      ctx.quadraticCurveTo((sx0 + sx1) * 0.5, (sy0 + sy1) * 0.5 - h * 0.05, sx1, sy1);
      ctx.stroke();

      const dtF = Math.max(0, t - 6.40);
      for (let i = 0; i < assets.slashFlicks.length; i++) {
        const fl = assets.slashFlicks[i];
        const px = lerp(sx0, w * 0.12, fl.u) + fl.ox * w + fl.vx * w * dtF * 1.1;
        const py = lerp(sy0, h * 0.38, fl.u) + fl.oy * h + fl.vy * h * dtF * 1.1;
        ctx.fillStyle = fl.crimson
          ? `rgba(224, 62, 44, ${(fade * 0.9).toFixed(3)})`
          : `rgba(24, 18, 15, ${(fade * 0.85).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, Math.max(0.6, fl.r * (1 - dtF * 0.45)), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      const flashA = Math.max(0, 1 - Math.abs(t - 6.44) / 0.10) * 0.26;
      if (flashA > 0.005) {
        ctx.fillStyle = `rgba(255, 244, 218, ${flashA.toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
      }
    }

    // 7. 片名落墨「赤 沙 悬 墨」+ 朱印「赤沙」（6.75s – 10.2s）
    const titleIn = smoothstep(6.75, 7.45, t);
    if (titleIn > 0.01) {
      const stampP = easeOutCubic(clamp((t - 7.10) / 0.24, 0, 1));
      const tremor = t >= 7.10 && t <= 7.36 ? Math.sin((t - 7.10) * 95) * (1 - (t - 7.10) / 0.26) * 4.5 : 0;
      const baseTx = w * 0.34 + tremor;
      const baseTy = h * 0.47 + tremor * 0.5;

      drawInkBloom(ctx, baseTx, baseTy - 6, Math.min(w, h) * 0.26, titleIn * 0.56, 7.2, 8, '14, 10, 8');

      ctx.save();
      ctx.globalAlpha = titleIn;
      const fontSize = Math.round(clamp(w * 0.056, 38, 76));
      ctx.font = `700 ${fontSize}px "Songti SC", "STSong", "Noto Serif SC", "SimSun", Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
      ctx.shadowBlur = 24;
      ctx.fillStyle = '#f8e6be';

      const chars = ['赤', '沙', '悬', '墨'];
      const gap = fontSize * 1.24;
      for (let i = 0; i < chars.length; i++) {
        const charIn = easeOutCubic(clamp((t - (6.74 + i * 0.10)) / 0.38, 0, 1));
        if (charIn <= 0.01) continue;
        const cx = baseTx + (i - 1.5) * gap;
        const cy = baseTy - (1 - charIn) * 14;
        ctx.save();
        ctx.globalAlpha = titleIn * charIn;
        ctx.fillText(chars[i], cx, cy);
        ctx.restore();
      }

      // 朱砂石印「赤沙」
      if (t >= 7.08) {
        const sealSc = lerp(1.55, 1.0, stampP);
        const sealX = baseTx + gap * 2.18;
        const sealY = baseTy - fontSize * 0.20;
        ctx.save();
        ctx.translate(sealX, sealY);
        ctx.scale(sealSc, sealSc);
        ctx.globalAlpha = titleIn * clamp(stampP * 1.4, 0, 1);
        ctx.fillStyle = 'rgba(162, 34, 26, 0.92)';
        ctx.strokeStyle = '#f5d9a8';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(-17, -21, 34, 42, 4);
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#fdf0d5';
        ctx.font = '700 13.5px "Songti SC", "STSong", "Noto Serif SC", "SimSun", serif';
        ctx.fillText('赤', 0, -8);
        ctx.fillText('沙', 0, 10);
        ctx.restore();

        const ringP = clamp((t - 7.12) / 0.55, 0, 1);
        if (ringP > 0 && ringP < 1) {
          ctx.save();
          ctx.strokeStyle = `rgba(216, 68, 48, ${((1 - ringP) * 0.65).toFixed(3)})`;
          ctx.lineWidth = 2.2 * (1 - ringP);
          ctx.beginPath();
          ctx.arc(sealX, sealY, 22 + ringP * 56, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 金细线与副标题（零地图剧透）
      const subIn = smoothstep(7.05, 7.55, t);
      if (subIn > 0.01) {
        const lineW = gap * 3.4 * easeOutCubic(subIn);
        ctx.shadowBlur = 0;
        const lg = ctx.createLinearGradient(baseTx - lineW * 0.5, 0, baseTx + lineW * 0.5, 0);
        lg.addColorStop(0, 'rgba(216, 162, 74, 0)');
        lg.addColorStop(0.5, `rgba(232, 184, 96, ${(0.86 * subIn).toFixed(3)})`);
        lg.addColorStop(1, 'rgba(216, 162, 74, 0)');
        ctx.strokeStyle = lg;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(baseTx - lineW * 0.5, baseTy + fontSize * 0.66);
        ctx.lineTo(baseTx + lineW * 0.5, baseTy + fontSize * 0.66);
        ctx.stroke();

        ctx.globalAlpha = titleIn * subIn * 0.94;
        ctx.font = `600 ${Math.round(clamp(w * 0.0135, 12.5, 18))}px "Songti SC", "STSong", "Noto Serif SC", "SimSun", Georgia, serif`;
        ctx.strokeStyle = 'rgba(14, 10, 8, 0.84)';
        ctx.lineWidth = 3.0;
        ctx.strokeText('孤 刀 入 关 · 无 名 残 卷', baseTx, baseTy + fontSize * 1.02);
        ctx.fillStyle = '#ecd6a8';
        ctx.fillText('孤 刀 入 关 · 无 名 残 卷', baseTx, baseTy + fontSize * 1.02);
      }
      ctx.restore();
    }

    // 8. 电影宽银幕黑边 + 极细进度金丝
    const barH = Math.round(clamp(h * 0.068, 22, 62));
    ctx.fillStyle = 'rgba(12, 9, 7, 0.92)';
    ctx.fillRect(0, 0, w, barH);
    ctx.fillRect(0, h - barH, w, barH);

    const prog = clamp(t / state.duration, 0, 1);
    ctx.fillStyle = 'rgba(226, 178, 92, 0.55)';
    ctx.fillRect(0, h - barH, w * prog, 1.5);

    ctx.restore();
  }

  function getState() {
    const t = state.elapsed;
    const act = t < 2.6 ? 1 : t < 5.6 ? 2 : t < 8.2 ? 3 : 4;
    return {
      active: state.active,
      completed: state.completed,
      skipped: state.skipped,
      elapsed: Number(t.toFixed(3)),
      duration: state.duration,
      act,
      fadeOut: Number(state.fadeOut.toFixed(3)),
    };
  }

  if (resolvedSoundBtnEl) {
    resolvedSoundBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!state.active) return;
      unlockAndCatchUpSound();
    });
  }
  if (skipBtnEl) {
    skipBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      audio?.unlock?.();
      syncSoundPrompt();
      skip();
    });
  }
  if (overlayEl) {
    overlayEl.addEventListener('click', () => {
      if (!state.active) return;
      if (!isAudioReady()) {
        unlockAndCatchUpSound();
        return;
      }
      audio?.unlock?.();
      skip();
    });
  }

  return {
    start,
    skip,
    finishIntro,
    update,
    setTime,
    renderFrame,
    getState,
    isActive: () => state.active,
  };
}
