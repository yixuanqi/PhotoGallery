// artKit.js — 宫崎骏水彩手绘通用画材库（冷压水彩纸纹 / 湿边晕染 / 不规则水彩笔触图章 / 吉卜力色板）
(function (global) {
  'use strict';

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(e0, e1, x) {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function hash1(n) {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  function hash2(x, y) {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  /** 连续平滑二维值噪声（用于有机山脊、水彩边缘与纸浆斑驳） */
  function valueNoise2D(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);

    const a = hash2(ix, iy);
    const b = hash2(ix + 1, iy);
    const c = hash2(ix, iy + 1);
    const d = hash2(ix + 1, iy + 1);

    return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
  }

  /** 3 层分形布朗运动噪声 [0, 1] */
  function fbm2D(x, y, octaves = 3) {
    let val = 0;
    let amp = 0.55;
    let freq = 1;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      val += valueNoise2D(x * freq, y * freq) * amp;
      norm += amp;
      freq *= 2.07;
      amp *= 0.48;
    }
    return val / norm;
  }

  /** 吉卜力/男鹿和雄式水彩基础色板：暖黄高光 × 靛紫冷影（拒绝加黑变脏） */
  const PALETTE = {
    inkWarm: 'rgba(72, 54, 42, 0.58)',
    inkSoft: 'rgba(84, 66, 52, 0.34)',
    shadowIndigo: 'rgba(56, 76, 108, 0.24)',
    sunCream: '#fff8dc',
    sunGold: '#f7d586',
    sunPeach: '#f6c894',
    meadowHighlight: '#cbe07e',
    meadowSun: '#98c468',
    meadowMid: '#68a35c',
    meadowShadow: '#3f765a',
    meadowDeep: '#2b554c',
    pathWarm: '#e6cfa2',
    pathLight: '#f6e7c5',
    stoneLight: '#d8cfc0',
    stoneMid: '#a79e90',
    stoneShadow: '#6d6b72',
  };

  /**
   * 烘焙 256×256 冷压水彩纸纹理（含纸浆凹凸颗粒、棉纤维与微弱矿物暖点）
   * 通过 multiply 混色叠加在画布上，赋予整幅画面真实水彩纸底感
   */
  function createPaperPattern(targetCtx) {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const d = img.data;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        // 周期平滑采样，确保平铺无接缝
        const nx = (x / size) * Math.PI * 2;
        const ny = (y / size) * Math.PI * 2;
        const softTooth =
          Math.sin(nx * 6 + Math.cos(ny * 5) * 1.4) * 4.5 +
          Math.cos(ny * 7 - Math.sin(nx * 4) * 1.3) * 4.5;
        const fineGrain = (hash2(x * 1.37, y * 1.37) - 0.5) * 18;
        const microPit = hash2(x * 0.5, y * 0.5) > 0.92 ? -7 : 0;

        const base = clamp(245 + softTooth + fineGrain + microPit, 212, 255);
        d[i] = base;
        d[i + 1] = clamp(base - 3, 206, 255);
        d[i + 2] = clamp(base - 9, 196, 255);
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    // 柔和棉纸细纤维丝
    ctx.strokeStyle = 'rgba(134, 114, 92, 0.05)';
    ctx.lineWidth = 0.75;
    ctx.lineCap = 'round';
    for (let k = 0; k < 72; k++) {
      const x = hash1(k * 9.3) * size;
      const y = hash1(k * 17.7) * size;
      const len = 6 + hash1(k * 4.7) * 18;
      const ang = (hash1(k * 23.1) - 0.5) * 0.5 + (k % 2 === 0 ? 0 : Math.PI * 0.5);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctx.stroke();
    }

    return targetCtx.createPattern(c, 'repeat');
  }

  /**
   * 烘焙不规则水彩笔触图章（用于积云蓬松体积、树冠水彩晕染、高空薄雾）
   * 边缘带微弱有机凹凸与纸纹渗透，彻底取代生硬的 ctx.arc() 矢量圆
   */
  function createWatercolorDabStamp(colorRgb, seed = 1, edgePool = 0.16) {
    const size = 96;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const d = img.data;
    const half = size * 0.5;
    const rBase = size * 0.36;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - half;
        const dy = y - half;
        const dist = Math.hypot(dx, dy);
        const ang = Math.atan2(dy, dx);

        // 有机轮廓微扰（6频柔和摆动 + 局部颜料浸润）
        const edgeJitter =
          Math.sin(ang * 3 + seed) * 0.11 +
          Math.cos(ang * 5 - seed * 1.7) * 0.07 +
          Math.sin(ang * 8 + seed * 2.3) * 0.035;
        const localR = rBase * (1 + edgeJitter);
        const norm = dist / localR;
        if (norm >= 1.18) continue;

        // 中心饱满、边缘带轻微水彩“湿边沉淀（wet-edge pigment pooling）”
        const core = 1 - smoothstep(0.68, 1.06, norm);
        const rimRing = Math.exp(-Math.pow((norm - 0.88) / 0.11, 2)) * edgePool;
        const paperMod = 0.88 + 0.18 * fbm2D(x * 0.11 + seed, y * 0.11 + seed, 2);
        const alpha = clamp((core * 0.92 + rimRing) * paperMod, 0, 1);

        const idx = (y * size + x) * 4;
        // 湿边处颜色略深一丝丝，模拟水分蒸发后的颜料微聚
        const shade = 1 - rimRing * 0.35;
        d[idx] = clamp(colorRgb[0] * shade, 0, 255);
        d[idx + 1] = clamp(colorRgb[1] * shade, 0, 255);
        d[idx + 2] = clamp(colorRgb[2] * shade, 0, 255);
        d[idx + 3] = (alpha * 255) | 0;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  /**
   * 湿边水彩多边形渲染：填充柔和底色 + 沿边缘描一层极淡的颜料汇集水痕
   */
  function drawWetWashPath(ctx, traceFn, fillStyle, wetEdgeColor, edgeWidth = 2.0) {
    ctx.save();
    ctx.beginPath();
    traceFn(ctx);
    ctx.fillStyle = fillStyle;
    ctx.fill();

    if (wetEdgeColor) {
      ctx.strokeStyle = wetEdgeColor;
      ctx.lineWidth = edgeWidth;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * 手绘沾水钢笔微抖线段（暖棕墨线，带轻微笔压呼吸感）
   */
  function drawInkLine(ctx, x1, y1, x2, y2, wobble = 1.1, seed = 1) {
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.max(2, Math.min(14, Math.round(dist / 10)));
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    for (let i = 1; i < steps; i++) {
      const f = i / steps;
      const jx = (hash1(seed + i * 7.3) - 0.5) * wobble * 2;
      const jy = (hash1(seed + i * 13.7) - 0.5) * wobble * 2;
      ctx.lineTo(lerp(x1, x2, f) + jx, lerp(y1, y2, f) + jy);
    }
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  /**
   * 沿任意点列绘制自然手绘波浪轮廓线
   */
  /**
   * 沿点列绘制自然平滑轮廓；startSubpath=false 时使用 lineTo 接续已有闭合路径，避免截断多边形底边
   */
  function traceOrganicRidge(ctx, pts, startSubpath = false) {
    if (pts.length < 2) return;
    if (startSubpath) {
      ctx.moveTo(pts[0].x, pts[0].y);
    } else {
      ctx.lineTo(pts[0].x, pts[0].y);
    }
    for (let i = 1; i < pts.length - 1; i++) {
      const xc = (pts[i].x + pts[i + 1].x) * 0.5;
      const yc = (pts[i].y + pts[i + 1].y) * 0.5;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
  }


  /**
   * 烘焙柔润水彩云朵轮廓遮罩图章（128×128，纯白柔边，供 source-atop 整体光影雕刻使用）
   * 中心 0..0.60r 饱满实心，0.60r..1.00r 带有机低频凹凸与冷压纸肌理羽化，融合后浑然一体、零爆米花圆球感。
   */
  function createSoftCloudPuffStamp(seed = 1.7) {
    const size = 128;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const d = img.data;
    const half = size * 0.5;
    const rBase = size * 0.40;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - half;
        const dy = y - half;
        const dist = Math.hypot(dx, dy);
        const ang = Math.atan2(dy, dx);

        // 柔和低频水彩云缘起伏（无生硬锯齿、无圆规圈感）
        const edgeJitter =
          Math.sin(ang * 3.0 + seed) * 0.068 +
          Math.cos(ang * 5.0 - seed * 1.6) * 0.042 +
          Math.sin(ang * 7.0 + seed * 2.1) * 0.018;
        const localR = rBase * (1.0 + edgeJitter);
        const norm = dist / localR;
        if (norm >= 1.04) continue;

        const core = 1.0 - smoothstep(0.58, 1.02, norm);
        const paperMod = 0.92 + 0.08 * fbm2D(x * 0.10 + seed, y * 0.10 + seed, 2);
        const alpha = clamp(core * paperMod, 0, 1);

        const idx = (y * size + x) * 4;
        d[idx] = 255;
        d[idx + 1] = 255;
        d[idx + 2] = 255;
        d[idx + 3] = (alpha * 255) | 0;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  let _canvasFilterSupported = null;
  /** 可靠检测当前 Canvas 2D 上下文是否真实生效 ctx.filter（规避旧版 iOS WKWebView 静默失效） */
  function supportsCanvasFilter() {
    if (_canvasFilterSupported !== null) return _canvasFilterSupported;
    try {
      const c = document.createElement('canvas');
      c.width = 8;
      c.height = 8;
      const ctx = c.getContext('2d');
      if (!ctx || !('filter' in ctx)) {
        _canvasFilterSupported = false;
        return false;
      }
      ctx.filter = 'blur(2px)';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(3, 3, 2, 2);
      const data = ctx.getImageData(0, 0, 8, 8).data;
      _canvasFilterSupported = data[(3 * 8 + 1) * 4 + 3] > 0;
    } catch (e) {
      _canvasFilterSupported = false;
    }
    return _canvasFilterSupported;
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.ArtKit = {
    clamp,
    lerp,
    smoothstep,
    hash1,
    hash2,
    valueNoise2D,
    fbm2D,
    PALETTE,
    createPaperPattern,
    createWatercolorDabStamp,
    createSoftCloudPuffStamp,
    drawWetWashPath,
    drawInkLine,
    traceOrganicRidge,
    supportsCanvasFilter,
  };
})(window);
