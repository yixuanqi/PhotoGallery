// 纯程序宋元水墨 10 秒开篇过场动画（宣纸滴墨 → 丹霞一角半边 → 孤刀一闪落印 → 墨散入画）
// 零外部图片/视频依赖，完全 Canvas 2D 程序绘制；支持任意键/点击顺滑跳过与测试桥确定性帧控。

import { clamp, lerp } from '../core/math.js';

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

/** 预生成宣纸纤维纹理与沙尘/墨滴粒子数据（纯内存轻量数组，零每帧分配） */
function createIntroAssets() {
  const rng = makeSeededRng(20261214);
  const fibers = [];
  for (let i = 0; i < 160; i++) {
    fibers.push({
      x: rng(),
      y: rng(),
      len: 0.018 + rng() * 0.055,
      ang: (rng() - 0.5) * 0.65,
      alpha: 0.025 + rng() * 0.055,
      dark: rng() < 0.55,
    });
  }
  const embers = [];
  for (let i = 0; i < 72; i++) {
    embers.push({
      x0: rng(),
      y0: 0.14 + rng() * 0.78,
      vx: 0.032 + rng() * 0.078,
      vy: -0.018 + (rng() - 0.5) * 0.028,
      size: 1.2 + rng() * 2.6,
      phase: rng() * Math.PI * 2,
      crimson: rng() < 0.42,
    });
  }
  const slashFlicks = [];
  for (let i = 0; i < 44; i++) {
    const u = rng();
    const spread = (rng() - 0.5) * 0.24;
    slashFlicks.push({
      u,
      ox: (rng() - 0.5) * 0.04,
      oy: (rng() - 0.5) * 0.04,
      vx: Math.cos(-0.22 + spread) * (0.08 + rng() * 0.18),
      vy: Math.sin(-0.22 + spread) * (0.08 + rng() * 0.18) - 0.02,
      r: 1.6 + rng() * 5.2,
      crimson: rng() < 0.36,
    });
  }
  const inkDrops = [
    { t0: 0.35, x: 0.34, y: 0.48, maxR: 0.24, lobes: 7, seed: 1.3 },
    { t0: 1.05, x: 0.64, y: 0.56, maxR: 0.30, lobes: 9, seed: 2.7 },
    { t0: 1.75, x: 0.49, y: 0.42, maxR: 0.20, lobes: 6, seed: 4.1 },
  ];
  return { fibers, embers, slashFlicks, inkDrops };
}

/** 绘制有机水墨晕染圆斑（无硬黑描边，多瓣纤维渗墨） */
function drawInkBloom(ctx, cx, cy, radius, alpha, seed, lobes, colorRgb = '28, 22, 18') {
  if (radius <= 1 || alpha <= 0.002) return;
  ctx.save();
  ctx.translate(cx, cy);
  for (let layer = 0; layer < 3; layer++) {
    const rLayer = radius * (1.0 - layer * 0.24);
    const aLayer = alpha * (layer === 0 ? 0.26 : layer === 1 ? 0.34 : 0.42);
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

/** 绘制宋元“一角半边”远山与丹霞崖影 */
function drawMountainLayer(ctx, w, h, {
  baseY,
  peakHeight,
  xShift,
  seed,
  alpha,
  topColor,
  botColor,
  rightBias = 0.0,
}) {
  if (alpha <= 0.004) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(0, h + 10);
  const segs = 44;
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const x = u * w;
    // 马远/夏圭一角半边：右侧与左下峭拔，左上留白
    const cornerWeight = rightBias > 0
      ? smoothstep(0.18, 0.82, u) * 0.85 + 0.15
      : (1 - smoothstep(0.32, 0.78, u)) * 0.65 + 0.35;
    const ridge = (
      Math.sin((u + xShift) * 7.2 + seed) * 0.45
      + Math.sin((u + xShift) * 16.5 + seed * 1.9) * 0.24
      + Math.cos((u + xShift) * 29.0 - seed * 0.7) * 0.10
      + 0.52
    );
    const y = baseY - ridge * peakHeight * cornerWeight;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h + 10);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, baseY - peakHeight, 0, h);
  g.addColorStop(0, topColor);
  g.addColorStop(0.65, botColor);
  g.addColorStop(1, 'rgba(18, 13, 10, 0.96)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
}

/** 绘制孤崖黑衣横刀侠客剪影（斗笠 + 随风猎猎红金披风 + 横刀） */
function drawSwordsmanSilhouette(ctx, cx, cy, scale, t, alpha) {
  if (alpha <= 0.004) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;

  const sway = Math.sin(t * 3.6) * 2.2;
  const scarfWave1 = Math.sin(t * 6.8) * 9;
  const scarfWave2 = Math.cos(t * 5.4) * 14;

  // 飘扬朱墨披风与残巾（随大漠罡风向左猎猎飞展）
  ctx.beginPath();
  ctx.moveTo(-4, -56);
  ctx.bezierCurveTo(-48, -62 + scarfWave1 * 0.4, -96, -42 + scarfWave2 * 0.6, -142, -34 + scarfWave1);
  ctx.bezierCurveTo(-104, -18 + scarfWave2 * 0.4, -54, -22, -8, -14);
  ctx.closePath();
  const cloakGrad = ctx.createLinearGradient(0, -58, -142, -26);
  cloakGrad.addColorStop(0, 'rgba(24, 18, 16, 0.96)');
  cloakGrad.addColorStop(0.55, 'rgba(56, 20, 18, 0.88)');
  cloakGrad.addColorStop(1, 'rgba(148, 42, 30, 0.08)');
  ctx.fillStyle = cloakGrad;
  ctx.fill();

  // 下摆长袍剪影
  ctx.beginPath();
  ctx.moveTo(-14, -54);
  ctx.lineTo(13, -52);
  ctx.quadraticCurveTo(22, -22, 26, 2);
  ctx.lineTo(-24, 2);
  ctx.quadraticCurveTo(-22, -24, -14, -54);
  ctx.closePath();
  ctx.fillStyle = '#181310';
  ctx.fill();

  // 斗笠（竹编广檐剪影 + 细微夕阳金边）
  ctx.beginPath();
  ctx.moveTo(-34 + sway * 0.2, -62);
  ctx.quadraticCurveTo(0, -84, 34 + sway * 0.2, -61);
  ctx.quadraticCurveTo(0, -55, -34 + sway * 0.2, -62);
  ctx.closePath();
  ctx.fillStyle = '#16110e';
  ctx.fill();
  ctx.strokeStyle = 'rgba(232, 184, 102, 0.42)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-26 + sway * 0.2, -63);
  ctx.quadraticCurveTo(0, -80, 28 + sway * 0.2, -62);
  ctx.stroke();

  // 手中横刀（斜指崖下，拔刀前蓄势寒芒）
  const drawShift = smoothstep(5.9, 6.45, t);
  const bladeAng = lerp(0.42, -0.34, easeOutCubic(drawShift));
  ctx.save();
  ctx.translate(10, -34);
  ctx.rotate(bladeAng);
  ctx.fillStyle = '#14100e';
  ctx.fillRect(-16, -2.2, 18, 4.4);
  const bladeGrad = ctx.createLinearGradient(2, 0, 88, 0);
  bladeGrad.addColorStop(0, '#c8bca6');
  bladeGrad.addColorStop(0.55, '#f6ebd2');
  bladeGrad.addColorStop(1, '#fff8e2');
  ctx.fillStyle = bladeGrad;
  ctx.beginPath();
  ctx.moveTo(2, -2.0);
  ctx.lineTo(84, -1.2);
  ctx.lineTo(94, 0);
  ctx.lineTo(84, 1.8);
  ctx.lineTo(2, 2.2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

export function createStartupIntro({
  overlayEl,
  canvasEl,
  skipBtnEl = null,
  audio = null,
  onComplete = null,
} = {}) {
  const assets = createIntroAssets();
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
    const w = Math.max(320, window.innerWidth || 1280);
    const h = Math.max(240, window.innerHeight || 720);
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

  function triggerCue(key, soundKind) {
    if (state.cuesFired[key]) return;
    state.cuesFired[key] = true;
    try {
      audio?.play?.(soundKind);
    } catch {
      // 忽略浏览器自动播放未解锁前的静默状态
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
    }
    state.active = true;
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

    // 关键节拍声效节点（音频已解锁时奏响，未解锁则静默无报错）
    if (state.elapsed >= 0.45) triggerCue('guqin', 'guqin_chord');
    if (state.elapsed >= 2.85) triggerCue('drum', 'blood_moon');
    if (state.elapsed >= 6.40) triggerCue('slash', 'iaido_burst');
    if (state.elapsed >= 7.12) triggerCue('stamp', 'stamp_mark');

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

    // 整体离场透明度（第 4 幕墨散入画，平滑透出后方实时丹霞世界）
    const masterAlpha = 1 - smoothstep(0.0, 1.0, state.fadeOut);
    ctx.clearRect(0, 0, w, h);
    if (masterAlpha <= 0.002) return;

    ctx.save();
    ctx.globalAlpha = masterAlpha;

    // 1. 宣纸底色：由漆黑墨夜缓缓苏醒为古宣暖黄，三幕刀闪后转为沉郁暮沙夜卷
    const paperAwake = smoothstep(0.0, 1.35, t);
    const duskShift = smoothstep(2.6, 5.4, t);
    const inkNightShift = smoothstep(6.35, 7.6, t);

    const bgTopR = Math.round(lerp(lerp(20, 232, paperAwake), lerp(44, 24, inkNightShift), duskShift));
    const bgTopG = Math.round(lerp(lerp(16, 219, paperAwake), lerp(32, 18, inkNightShift), duskShift));
    const bgTopB = Math.round(lerp(lerp(13, 191, paperAwake), lerp(24, 15, inkNightShift), duskShift));

    const bgBotR = Math.round(lerp(lerp(16, 212, paperAwake), lerp(28, 16, inkNightShift), duskShift));
    const bgBotG = Math.round(lerp(lerp(12, 192, paperAwake), lerp(20, 12, inkNightShift), duskShift));
    const bgBotB = Math.round(lerp(lerp(10, 156, paperAwake), lerp(16, 10, inkNightShift), duskShift));

    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, `rgb(${bgTopR}, ${bgTopG}, ${bgTopB})`);
    bgGrad.addColorStop(1, `rgb(${bgBotR}, ${bgBotG}, ${bgBotB})`);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 宣纸纤维微纹（克制柔和）
    const fiberVis = paperAwake * (1 - duskShift * 0.65);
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

    // 2. 第一幕（0.35s – 3.6s）：三滴浓墨落宣，有机渗墨晕散
    const dropFade = 1 - smoothstep(3.2, 5.2, t);
    if (dropFade > 0.01) {
      for (let i = 0; i < assets.inkDrops.length; i++) {
        const d = assets.inkDrops[i];
        if (t < d.t0) continue;
        const p = easeOutExpo((t - d.t0) / 1.9);
        const rad = Math.min(w, h) * d.maxR * p;
        drawInkBloom(ctx, d.x * w, d.y * h, rad, dropFade * (0.85 - p * 0.12), d.seed, d.lobes, '26, 20, 17');
      }
    }

    // 3. 第二幕（2.4s – 8.8s）：赤沙残阳 + 宋元「一角半边」层叠远山与浮云
    const vistaIn = smoothstep(2.4, 4.1, t);
    if (vistaIn > 0.01) {
      // 残阳赤轮（偏向右上留白区，营造马远构图平衡）
      const sunX = w * 0.72;
      const sunY = h * lerp(0.46, 0.34, smoothstep(2.4, 6.2, t));
      const sunR = Math.min(w, h) * 0.115;
      const sunHalo = ctx.createRadialGradient(sunX, sunY, sunR * 0.15, sunX, sunY, sunR * 2.8);
      sunHalo.addColorStop(0, `rgba(218, 76, 46, ${(0.56 * vistaIn).toFixed(3)})`);
      sunHalo.addColorStop(0.45, `rgba(176, 58, 34, ${(0.24 * vistaIn).toFixed(3)})`);
      sunHalo.addColorStop(1, 'rgba(120, 32, 22, 0)');
      ctx.fillStyle = sunHalo;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 2.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(196, 56, 38, ${(0.74 * vistaIn).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 0.64, 0, Math.PI * 2);
      ctx.fill();

      // 三层远近水墨群山（微慢推镜漂移）
      const pan = (t - 2.4) * 0.008;
      drawMountainLayer(ctx, w, h, {
        baseY: h * 0.72,
        peakHeight: h * 0.22,
        xShift: pan * 0.4,
        seed: 1.4,
        alpha: vistaIn * 0.56,
        topColor: 'rgba(84, 66, 54, 0.65)',
        botColor: 'rgba(42, 30, 24, 0.78)',
        rightBias: 1,
      });
      drawMountainLayer(ctx, w, h, {
        baseY: h * 0.79,
        peakHeight: h * 0.28,
        xShift: pan * 0.9,
        seed: 3.1,
        alpha: vistaIn * 0.78,
        topColor: 'rgba(54, 38, 30, 0.82)',
        botColor: 'rgba(26, 18, 15, 0.92)',
        rightBias: 1,
      });

      // 右侧孤崖悬台（承托黑衣侠客）
      const cliffX = w * 0.60;
      const cliffY = h * 0.79;

      // 孤崖背后一缕淡金暮雾衬托，令悬崖脊线与黑衣侠客剪影层次分明
      const ridgeGlow = ctx.createRadialGradient(w * 0.77, cliffY - 46, 10, w * 0.77, cliffY - 36, Math.min(w, h) * 0.24);
      ridgeGlow.addColorStop(0, `rgba(244, 198, 134, ${(0.24 * vistaIn).toFixed(3)})`);
      ridgeGlow.addColorStop(0.55, `rgba(186, 98, 64, ${(0.10 * vistaIn).toFixed(3)})`);
      ridgeGlow.addColorStop(1, 'rgba(120, 48, 32, 0)');
      ctx.fillStyle = ridgeGlow;
      ctx.beginPath();
      ctx.arc(w * 0.77, cliffY - 36, Math.min(w, h) * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.globalAlpha = vistaIn * 0.94;
      ctx.beginPath();
      ctx.moveTo(cliffX - w * 0.04, h + 10);
      ctx.lineTo(cliffX + w * 0.03, cliffY + 26);
      ctx.lineTo(cliffX + w * 0.14, cliffY - 6);
      ctx.lineTo(w + 10, cliffY + 12);
      ctx.lineTo(w + 10, h + 10);
      ctx.closePath();
      const cliffGrad = ctx.createLinearGradient(cliffX, cliffY - 10, cliffX, h);
      cliffGrad.addColorStop(0, '#2a1d17');
      cliffGrad.addColorStop(0.5, '#1b130f');
      cliffGrad.addColorStop(1, '#120d0a');
      ctx.fillStyle = cliffGrad;
      ctx.fill();
      ctx.restore();

      // 飘动淡墨云雾带
      for (let m = 0; m < 3; m++) {
        const mx = ((w * (0.18 + m * 0.34) + (t - 2.4) * (16 + m * 8)) % (w + 360)) - 180;
        const my = h * (0.62 + m * 0.09);
        const mg = ctx.createRadialGradient(mx, my, 12, mx, my, 210);
        mg.addColorStop(0, `rgba(232, 212, 178, ${(0.14 * vistaIn).toFixed(3)})`);
        mg.addColorStop(1, 'rgba(232, 212, 178, 0)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.ellipse(mx, my, 240, 44, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 飘拂赤沙与火星微粒
      ctx.save();
      for (let i = 0; i < assets.embers.length; i++) {
        const em = assets.embers[i];
        const ex = ((em.x0 + t * em.vx) % 1.12 - 0.06) * w;
        const ey = (em.y0 + Math.sin(t * 1.6 + em.phase) * 0.025 + t * em.vy * 0.4) * h;
        const ea = (0.28 + 0.38 * Math.sin(t * 2.8 + em.phase)) * vistaIn;
        ctx.fillStyle = em.crimson
          ? `rgba(232, 108, 62, ${ea.toFixed(3)})`
          : `rgba(244, 218, 158, ${(ea * 0.85).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(ex, ey, em.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 4. 第二幕竖排卷首题句（2.9s – 5.6s，居左上留白处，克制雅致）
    const poemAlpha = smoothstep(2.9, 3.6, t) * (1 - smoothstep(4.9, 5.7, t));
    if (poemAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = poemAlpha * 0.92;
      ctx.font = `600 ${Math.round(clamp(w * 0.017, 17, 25))}px "Songti SC", "STSong", "Noto Serif SC", "SimSun", Georgia, serif`;
      ctx.fillStyle = '#f3dfc0';
      ctx.textAlign = 'center';
      const cols = ['景元九年冬 · 赤沙闭关', '沉沙十七骨 · 孤刀问冤'];
      for (let c = 0; c < cols.length; c++) {
        // 传统古籍竖排由右向左行文：首句居右、次句居左
        const cx = w * 0.19 - c * 42;
        const chars = Array.from(cols[c]);
        for (let k = 0; k < chars.length; k++) {
          ctx.fillText(chars[k], cx, h * 0.22 + k * 28);
        }
      }
      ctx.restore();
    }

    // 5. 第三幕（5.0s – 10.2s）：孤崖黑衣侠客现身 + 6.4s 横刀赤金一闪
    const heroIn = smoothstep(4.8, 5.75, t);
    if (heroIn > 0.01) {
      const heroX = w * 0.77;
      const heroY = h * 0.785;
      const heroSc = clamp(Math.min(w, h) / 620, 0.92, 1.52);
      drawSwordsmanSilhouette(ctx, heroX, heroY, heroSc, t, heroIn);
    }

    // 6.40s 刀光一闪（横贯画卷的墨金绯红斩痕 + 墨点飞溅）
    if (t >= 6.36 && t <= 7.85) {
      const sp = clamp((t - 6.36) / 0.36, 0, 1);
      const fade = 1 - smoothstep(6.62, 7.65, t);
      const sx0 = w * 0.84;
      const sy0 = h * 0.64;
      const sx1 = lerp(sx0, w * 0.08, easeOutExpo(sp));
      const sy1 = lerp(sy0, h * 0.36, easeOutExpo(sp));

      ctx.save();
      ctx.globalAlpha = fade;
      // 刀气外辉
      const sg = ctx.createLinearGradient(sx0, sy0, sx1, sy1);
      sg.addColorStop(0, 'rgba(208, 52, 36, 0.0)');
      sg.addColorStop(0.32, 'rgba(224, 72, 46, 0.85)');
      sg.addColorStop(0.84, 'rgba(255, 232, 166, 0.96)');
      sg.addColorStop(1, 'rgba(255, 250, 236, 1.0)');
      ctx.strokeStyle = sg;
      ctx.lineWidth = lerp(26, 4, smoothstep(6.48, 7.35, t));
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx0, sy0);
      ctx.lineTo(sx1, sy1);
      ctx.stroke();

      // 炽白锋心
      ctx.strokeStyle = `rgba(255, 248, 224, ${(fade * 0.95).toFixed(3)})`;
      ctx.lineWidth = lerp(6.5, 1.2, smoothstep(6.48, 7.35, t));
      ctx.beginPath();
      ctx.moveTo(lerp(sx0, sx1, 0.2), lerp(sy0, sy1, 0.2));
      ctx.lineTo(sx1, sy1);
      ctx.stroke();

      // 飞溅墨点与赤星
      const dtF = Math.max(0, t - 6.40);
      for (let i = 0; i < assets.slashFlicks.length; i++) {
        const fl = assets.slashFlicks[i];
        const px = lerp(sx0, w * 0.12, fl.u) + fl.ox * w + fl.vx * w * dtF * 1.1;
        const py = lerp(sy0, h * 0.38, fl.u) + fl.oy * h + fl.vy * h * dtF * 1.1;
        ctx.fillStyle = fl.crimson
          ? `rgba(224, 62, 44, ${(fade * 0.9).toFixed(3)})`
          : `rgba(24, 18, 15, ${(fade * 0.85).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, fl.r * (1 - dtF * 0.45), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 瞬间极短白宣反差闪光
      const flashA = Math.max(0, 1 - Math.abs(t - 6.44) / 0.10) * 0.28;
      if (flashA > 0.005) {
        ctx.fillStyle = `rgba(255, 244, 218, ${flashA.toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
      }
    }

    // 6. 片名落墨「赤 沙 悬 墨」+ 朱印「赤沙」（6.75s – 10.2s）
    const titleIn = smoothstep(6.75, 7.45, t);
    if (titleIn > 0.01) {
      const stampP = easeOutCubic(clamp((t - 7.10) / 0.24, 0, 1));
      const tremor = t >= 7.10 && t <= 7.36 ? Math.sin((t - 7.10) * 95) * (1 - (t - 7.10) / 0.26) * 4.5 : 0;
      const baseTx = w * 0.36 + tremor;
      const baseTy = h * 0.48 + tremor * 0.5;

      // 背后淡墨铺底，确保片名在任何分辨率下高对比度清晰可读
      drawInkBloom(ctx, baseTx, baseTy - 6, Math.min(w, h) * 0.26, titleIn * 0.56, 7.2, 8, '14, 10, 8');

      ctx.save();
      ctx.globalAlpha = titleIn;
      const fontSize = Math.round(clamp(w * 0.056, 44, 78));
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

      // 朱砂石印「赤沙」（7.10s 啪然落印）
      if (t >= 7.08) {
        const sealSc = lerp(1.55, 1.0, stampP);
        const sealX = baseTx + gap * 2.18;
        const sealY = baseTy - fontSize * 0.22;
        ctx.save();
        ctx.translate(sealX, sealY);
        ctx.scale(sealSc, sealSc);
        ctx.globalAlpha = titleIn * clamp(stampP * 1.4, 0, 1);
        ctx.fillStyle = 'rgba(162, 34, 26, 0.92)';
        ctx.strokeStyle = '#f5d9a8';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(-18, -22, 36, 44, 4);
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#fdf0d5';
        ctx.font = '700 14px "Songti SC", "STSong", "Noto Serif SC", "SimSun", serif';
        ctx.fillText('赤', 0, -8);
        ctx.fillText('沙', 0, 10);
        ctx.restore();

        // 落印微震扩散墨圈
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

      // 金细线与副标题
      const subIn = smoothstep(7.30, 7.95, t);
      if (subIn > 0.01) {
        const lineW = gap * 3.4 * easeOutCubic(subIn);
        ctx.shadowBlur = 0;
        const lg = ctx.createLinearGradient(baseTx - lineW * 0.5, 0, baseTx + lineW * 0.5, 0);
        lg.addColorStop(0, 'rgba(216, 162, 74, 0)');
        lg.addColorStop(0.5, `rgba(232, 184, 96, ${(0.82 * subIn).toFixed(3)})`);
        lg.addColorStop(1, 'rgba(216, 162, 74, 0)');
        ctx.strokeStyle = lg;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(baseTx - lineW * 0.5, baseTy + fontSize * 0.66);
        ctx.lineTo(baseTx + lineW * 0.5, baseTy + fontSize * 0.66);
        ctx.stroke();

        ctx.globalAlpha = titleIn * subIn * 0.90;
        ctx.font = `500 ${Math.round(clamp(w * 0.013, 13, 18))}px "Songti SC", "STSong", "Noto Serif SC", "SimSun", Georgia, serif`;
        ctx.fillStyle = '#dfc69c';
        ctx.fillText('孤 刀 入 关 · 十 六 流 域 无 名 残 卷', baseTx, baseTy + fontSize * 1.02);
      }
      ctx.restore();
    }

    // 7. 电影级宽银幕上下墨幅黑边 + 极淡进度金线
    const barH = Math.round(clamp(h * 0.068, 36, 62));
    ctx.fillStyle = 'rgba(12, 9, 7, 0.92)';
    ctx.fillRect(0, 0, w, barH);
    ctx.fillRect(0, h - barH, w, barH);

    // 底部细金进度丝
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

  if (skipBtnEl) {
    skipBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      audio?.unlock?.();
      skip();
    });
  }
  if (overlayEl) {
    overlayEl.addEventListener('click', () => {
      if (!state.active) return;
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
