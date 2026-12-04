window.Changbai2D = window.Changbai2D || {};

(function (NS) {
  'use strict';

  const { seededRng, fbm } = NS.Noise;
  const SNOW_HI = '#fffdf8';
  const SNOW_EDGE = '#bfd6ee';
  const SNOW_LINE = '#7f9dc0';

  // 预生成冷压水彩纸纤维肌理瓦片（零外部图片，赋予山体、湖水与雪面绘本厚涂质感）
  let cachedPaperPatternCanvas = null;
  function getWatercolorPaperCanvas() {
    if (cachedPaperPatternCanvas) return cachedPaperPatternCanvas;
    const pc = document.createElement('canvas');
    pc.width = 256; pc.height = 256;
    const pctx = pc.getContext('2d');
    const img = pctx.createImageData(256, 256);
    const d = img.data;
    const rng = seededRng(90421);
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        const idx = (y * 256 + x) * 4;
        const n1 = fbm(x * 0.06, y * 0.06, 2);
        const grain = (rng() - 0.5) * 14 + (n1 - 0.5) * 18;
        const base = Math.max(218, Math.min(255, Math.round(244 + grain)));
        d[idx]     = Math.min(255, base + 2);
        d[idx + 1] = base;
        d[idx + 2] = Math.max(210, base - 4);
        d[idx + 3] = 255;
      }
    }
    pctx.putImageData(img, 0, 0);
    cachedPaperPatternCanvas = pc;
    return pc;
  }

  // 真正无硬边的椭圆径向渐变（先将坐标系压扁为椭圆比例，确保边缘处 100% 衰减至透明）
  function fillSoftEllipseGradient(ctx2, cx, cy, rx, ry, rot, stops) {
    if (rx <= 0 || ry <= 0) return;
    ctx2.save();
    ctx2.translate(cx, cy);
    if (rot) ctx2.rotate(rot);
    ctx2.scale(1, ry / rx);
    const g = ctx2.createRadialGradient(0, 0, 0, 0, 0, rx);
    for (let i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    ctx2.fillStyle = g;
    ctx2.beginPath();
    ctx2.arc(0, 0, rx, 0, Math.PI * 2);
    ctx2.fill();
    ctx2.restore();
  }

  // 无描边多层水彩雪山远景天幕（统一 ②冰瀑谷 / ③熔岩峡谷 / ④天池 的宫崎骏绘本水彩美学）
  function paintWatercolorMountainBackdrop(w, h, opts) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    const skyStops = opts.skyStops || [
      [0.00, '#5a8fd0'], [0.30, '#8dbce8'], [0.60, '#cbe1f6'], [0.82, '#efe7dc'], [1.00, '#c6d8ea']
    ];
    const sky = g.createLinearGradient(0, 0, 0, h);
    skyStops.forEach(([u, col]) => sky.addColorStop(u, col));
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);

    // 柔和西照暖金天光
    const sunX = opts.sunX || 340, sunY = opts.sunY || 115;
    const sunG = g.createRadialGradient(sunX, sunY, 18, sunX, sunY, 560);
    sunG.addColorStop(0.0, 'rgba(255, 249, 228, 0.54)');
    sunG.addColorStop(0.45, 'rgba(255, 239, 206, 0.20)');
    sunG.addColorStop(1.0, 'rgba(255, 239, 206, 0)');
    g.fillStyle = sunG;
    g.fillRect(0, 0, w, h);

    // 柔和晕染高原流云（无硬白椭圆）
    [[290, 88, 1.05], [880, 66, 1.18], [1440, 84, 1.02]].forEach(([cx, cy, s]) => {
      [[-68, 8, 92, 22], [0, -6, 118, 30], [72, 6, 86, 20]].forEach(([ox, oy, rx, ry]) => {
        fillSoftEllipseGradient(g, cx + ox * s, cy + oy * s, rx * s, ry * s, 0, [
          [0.00, 'rgba(255, 252, 246, 0.34)'],
          [0.55, 'rgba(255, 250, 242, 0.14)'],
          [1.00, 'rgba(255, 250, 242, 0)']
        ]);
      });
    });

    const seed = opts.seed || 701;
    const baseLineY = opts.baseLineY || 310;
    const peaks = opts.peaks || [
      [180, 185, 280], [540, 132, 320], [920, 148, 290], [1280, 118, 310], [1620, 165, 280]
    ];

    // 远层紫蓝空气透视雪山（无描边）
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x += 18) {
      const y = (baseLineY - 68) + Math.sin(x * 0.0042 + seed) * 44 + (fbm(x * 0.006, seed * 0.13, 3) - 0.5) * 56;
      g.lineTo(x, Math.max(62, y));
    }
    g.lineTo(w, h);
    g.closePath();
    const farG = g.createLinearGradient(0, 80, 0, baseLineY + 120);
    farG.addColorStop(0.0, 'rgba(220, 234, 249, 0.80)');
    farG.addColorStop(0.55, 'rgba(176, 202, 234, 0.88)');
    farG.addColorStop(1.0, 'rgba(140, 170, 210, 0.94)');
    g.fillStyle = farG;
    g.fill();

    // 主峰层：长白水彩圆拱雪峰（暖奶油受光坡 + 冰蓝背阴面，零黑描边！）
    function sampleRidge(x) {
      let y = baseLineY;
      for (let i = 0; i < peaks.length; i++) {
        const [px, py, pw] = peaks[i];
        const d = Math.abs(x - px) / pw;
        if (d < 1.32) {
          const u = 1 - d / 1.32;
          const lift = (u * u * (3 - 2 * u)) * (baseLineY - py);
          y = Math.min(y, baseLineY - lift);
        }
      }
      const n = (fbm(x * 0.007, seed * 0.29, 3) - 0.5) * 34 + (fbm(x * 0.021, seed * 0.51, 2) - 0.5) * 12;
      return Math.max(66, y + n);
    }

    g.save();
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x += 12) g.lineTo(x, sampleRidge(x));
    g.lineTo(w, h);
    g.closePath();
    const mainG = g.createLinearGradient(0, 82, 0, baseLineY + 150);
    mainG.addColorStop(0.00, '#fffdf8');
    mainG.addColorStop(0.38, '#edf4fc');
    mainG.addColorStop(0.75, '#bad3ec');
    mainG.addColorStop(1.00, '#84a3c8');
    g.fillStyle = mainG;
    g.fill();
    g.clip();

    peaks.forEach(([px, py, pw], idx) => {
      const topY = sampleRidge(px);
      // 东侧背阴冰川冷蓝水彩面
      const shG = g.createLinearGradient(px, topY, px + pw * 0.85, topY + 240);
      shG.addColorStop(0.0, 'rgba(104, 138, 184, 0.46)');
      shG.addColorStop(0.55, 'rgba(82, 114, 162, 0.34)');
      shG.addColorStop(1.0, 'rgba(66, 94, 140, 0.12)');
      g.fillStyle = shG;
      g.beginPath();
      g.moveTo(px, topY);
      g.quadraticCurveTo(px + pw * 0.36, topY + 95, px + pw * 0.96, topY + 260);
      g.lineTo(px - pw * 0.10, topY + 270);
      g.quadraticCurveTo(px + pw * 0.06, topY + 120, px, topY);
      g.closePath();
      g.fill();

      // 西侧暖杏奶油受光雪脊
      const litG = g.createLinearGradient(px - pw * 0.52, topY + 100, px, topY);
      litG.addColorStop(0.0, 'rgba(255, 250, 238, 0)');
      litG.addColorStop(1.0, 'rgba(255, 252, 245, 0.62)');
      g.fillStyle = litG;
      g.beginPath();
      g.moveTo(px, topY);
      g.quadraticCurveTo(px - pw * 0.24, topY + 86, px - pw * 0.56, topY + 195);
      g.lineTo(px - pw * 0.10, topY + 205);
      g.closePath();
      g.fill();
    });
    g.restore();

    return c;
  }

  // 无硬黑格线「水彩火山玄武岩峭壁」（用于 ②冰瀑温泉谷、③熔岩大峡谷南北崖壁及裂谷绝壁）
  function paintWatercolorCliffWall(ctx2, x0, x1, topYFn, wallH, seed, isAbyssDrop, opts) {
    const rng = seededRng(seed);
    const step = 14;
    const warmTint = !!(opts && opts.warmVolcanic);

    // 1) 非悬崖深渊时，先铺柔和的崖底冷蓝落地影（无硬边）
    if (!isAbyssDrop) {
      ctx2.save();
      ctx2.beginPath();
      for (let x = x0; x <= x1; x += step) {
        const y = topYFn(x) + wallH - 4;
        if (x === x0) ctx2.moveTo(x, y); else ctx2.lineTo(x, y);
      }
      for (let x = x1; x >= x0; x -= step) ctx2.lineTo(x, topYFn(x) + wallH + 46);
      ctx2.closePath();
      const midY = topYFn((x0 + x1) * 0.5) + wallH;
      const sg = ctx2.createLinearGradient(0, midY - 4, 0, midY + 46);
      sg.addColorStop(0.0, 'rgba(84, 114, 154, 0.36)');
      sg.addColorStop(0.55, 'rgba(116, 146, 184, 0.14)');
      sg.addColorStop(1.0, 'rgba(116, 146, 184, 0)');
      ctx2.fillStyle = sg;
      ctx2.fill();
      ctx2.restore();
    }

    function traceFace() {
      ctx2.beginPath();
      for (let x = x0; x <= x1; x += step) {
        const y = topYFn(x);
        if (x === x0) ctx2.moveTo(x, y); else ctx2.lineTo(x, y);
      }
      for (let x = x1; x >= x0; x -= step) {
        const jag = (fbm(x * 0.018, seed * 0.17, 2) - 0.5) * 14;
        ctx2.lineTo(x, topYFn(x) + wallH + jag);
      }
      ctx2.closePath();
    }

    // 2) 崖壁底色水彩纵向渐变（去硬黑框！）
    ctx2.save();
    traceFace();
    const midTop = topYFn((x0 + x1) * 0.5);
    const fg = ctx2.createLinearGradient(0, midTop, 0, midTop + wallH);
    if (warmTint) {
      fg.addColorStop(0.00, '#6e7386');
      fg.addColorStop(0.38, '#5a5866');
      fg.addColorStop(0.76, '#41475a');
      fg.addColorStop(1.00, isAbyssDrop ? '#2d374c' : '#353e52');
    } else {
      fg.addColorStop(0.00, '#72829a');
      fg.addColorStop(0.42, '#576780');
      fg.addColorStop(0.80, '#404e66');
      fg.addColorStop(1.00, isAbyssDrop ? '#2e3c54' : '#38465e');
    }
    ctx2.fillStyle = fg;
    ctx2.fill();
    ctx2.clip();

    // 3) 宽笔触水彩斜向玄武岩块面与岩阶薄雪（无僵硬黑线网格！）
    let rx = x0 - 20;
    while (rx < x1 + 20) {
      const bw = 42 + rng() * 54;
      const bx = rx + bw * 0.5;
      const ty = topYFn(Math.max(x0, Math.min(x1, bx)));
      const by = ty + wallH + 14;
      const splitY = ty + wallH * (0.36 + rng() * 0.28);
      const tilt = (rng() - 0.5) * 20;

      // 上受光水彩岩面
      ctx2.fillStyle = rng() > 0.5
        ? (warmTint ? 'rgba(154, 142, 134, 0.30)' : 'rgba(164, 184, 210, 0.28)')
        : 'rgba(130, 148, 174, 0.22)';
      ctx2.beginPath();
      ctx2.moveTo(rx, ty - 8);
      ctx2.lineTo(rx + bw, ty - 8);
      ctx2.lineTo(rx + bw + tilt, splitY);
      ctx2.lineTo(rx + tilt, splitY + (rng() - 0.5) * 10);
      ctx2.closePath();
      ctx2.fill();

      // 下背阴冷靛水彩面
      ctx2.fillStyle = rng() > 0.45 ? 'rgba(32, 42, 62, 0.34)' : 'rgba(42, 54, 76, 0.24)';
      ctx2.beginPath();
      ctx2.moveTo(rx + tilt, splitY);
      ctx2.lineTo(rx + bw + tilt, splitY + (rng() - 0.5) * 6);
      ctx2.lineTo(rx + bw + tilt * 0.4, by);
      ctx2.lineTo(rx - tilt * 0.3, by);
      ctx2.closePath();
      ctx2.fill();

      // 柔和岩裂暗笔（半透明软线，非黑框）
      ctx2.strokeStyle = 'rgba(28, 36, 52, 0.26)';
      ctx2.lineWidth = 1.6;
      ctx2.beginPath();
      ctx2.moveTo(rx, ty);
      ctx2.lineTo(rx + tilt, splitY);
      ctx2.lineTo(rx + tilt * 0.5, by);
      ctx2.stroke();

      // 岩阶积雪微光条
      if (rng() > 0.44) {
        ctx2.fillStyle = 'rgba(244, 250, 255, 0.52)';
        ctx2.beginPath();
        ctx2.ellipse(bx + tilt * 0.45, splitY, bw * 0.32, 3.0, (rng() - 0.5) * 0.14, 0, Math.PI * 2);
        ctx2.fill();
      }
      rx += bw * 0.86;
    }

    // 悬崖底部柔化云海雾气（isAbyssDrop）
    if (isAbyssDrop) {
      const mist = ctx2.createLinearGradient(0, midTop + wallH * 0.44, 0, midTop + wallH + 16);
      mist.addColorStop(0.0, 'rgba(196, 220, 244, 0)');
      mist.addColorStop(0.65, 'rgba(202, 224, 246, 0.58)');
      mist.addColorStop(1.0, 'rgba(214, 232, 249, 0.92)');
      ctx2.fillStyle = mist;
      ctx2.fillRect(x0, midTop + wallH * 0.35, x1 - x0, wallH * 0.85);
    }
    ctx2.restore();

    // 4) 崖顶自然垂挂的「奶油水彩厚雪檐 + 冰青微光冰凌」（彻底去除硬描边）
    ctx2.save();
    // 雪檐底侧淡冰蓝阴影边
    ctx2.beginPath();
    for (let x = x0; x <= x1; x += step) {
      const y = topYFn(x) - 5;
      if (x === x0) ctx2.moveTo(x, y); else ctx2.lineTo(x, y);
    }
    for (let x = x1; x >= x0; x -= step) {
      const overhang = 10 + fbm(x * 0.025, seed * 0.31, 2) * 16;
      ctx2.lineTo(x, topYFn(x) + overhang);
    }
    ctx2.closePath();
    ctx2.fillStyle = 'rgba(182, 210, 238, 0.86)';
    ctx2.fill();

    // 奶油雪檐主体
    ctx2.beginPath();
    for (let x = x0; x <= x1; x += step) {
      const y = topYFn(x) - 6;
      if (x === x0) ctx2.moveTo(x, y); else ctx2.lineTo(x, y);
    }
    for (let x = x1; x >= x0; x -= step) {
      const overhang = 5 + fbm(x * 0.025, seed * 0.31, 2) * 13;
      ctx2.lineTo(x, topYFn(x) + overhang);
    }
    ctx2.closePath();
    ctx2.fillStyle = '#fcfaf4';
    ctx2.fill();

    // 稀疏晶莹水彩小冰凌（无黑描边）
    const icRng = seededRng(seed + 19);
    for (let x = x0 + 28; x < x1 - 28; x += 48 + icRng() * 58) {
      const ty = topYFn(x) + 8 + fbm(x * 0.025, seed * 0.31, 2) * 10;
      const ih = 10 + icRng() * 16;
      const iw = 2.8 + icRng() * 2.2;
      const ig = ctx2.createLinearGradient(x, ty, x, ty + ih);
      ig.addColorStop(0.0, 'rgba(240, 250, 255, 0.90)');
      ig.addColorStop(1.0, 'rgba(154, 210, 242, 0.55)');
      ctx2.fillStyle = ig;
      ctx2.beginPath();
      ctx2.moveTo(x - iw, ty);
      ctx2.lineTo(x + iw, ty);
      ctx2.lineTo(x, ty + ih);
      ctx2.closePath();
      ctx2.fill();
    }
    ctx2.restore();
  }

  // ==================================================================
  // 参数化路径约束与防错位规则引擎（阶梯严格 90° 正交 + 门桩净空对称派生）
  // ==================================================================
  function sampleQuadPath(pts) {
    const out = [];
    let cur = pts[0];
    for (let i = 1; i < pts.length - 1; i++) {
      const p1 = pts[i];
      const p2 = [(pts[i][0] + pts[i + 1][0]) * 0.5, (pts[i][1] + pts[i + 1][1]) * 0.5];
      for (let s = 0; s < 12; s++) {
        const u = s / 12, mu = 1 - u;
        out.push({
          x: mu * mu * cur[0] + 2 * mu * u * p1[0] + u * u * p2[0],
          y: mu * mu * cur[1] + 2 * mu * u * p1[1] + u * u * p2[1]
        });
      }
      cur = p2;
    }
    const last = pts[pts.length - 1];
    for (let s = 0; s <= 12; s++) {
      const u = s / 12;
      out.push({ x: cur[0] + (last[0] - cur[0]) * u, y: cur[1] + (last[1] - cur[1]) * u });
    }
    return out;
  }

  function buildArcChute(id, name, ctrlPts) {
    const pts = sampleQuadPath(ctrlPts);
    const cumLen = [0];
    let totalLen = 0;
    for (let i = 1; i < pts.length; i++) {
      totalLen += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      cumLen.push(totalLen);
    }
    return { id, name, pts, cumLen, totalLen, start: pts[0], end: pts[pts.length - 1] };
  }

  function sampleChuteAtDist(chute, dist) {
    const d = Math.max(0, Math.min(chute.totalLen, dist));
    const cum = chute.cumLen;
    let hi = 1;
    while (hi < cum.length - 1 && cum[hi] < d) hi++;
    const lo = hi - 1;
    const seg = Math.max(0.0001, cum[hi] - cum[lo]);
    const t = (d - cum[lo]) / seg;
    const p0 = chute.pts[lo], p1 = chute.pts[hi];
    const tx = p1.x - p0.x, ty = p1.y - p0.y;
    const len = Math.hypot(tx, ty) || 1;
    const utx = tx / len, uty = ty / len;
    return { x: p0.x + tx * t, y: p0.y + ty * t, tx: utx, ty: uty, nx: -uty, ny: utx };
  }

  function buildStairFlight(spline, startDist, endDist, spacing, treadW, treadH, style) {
    const d0 = Math.max(0, Math.min(spline.totalLen, startDist));
    const d1 = Math.max(d0 + spacing, Math.min(spline.totalLen, endDist));
    const steps = [];
    for (let d = d0; d <= d1 + 0.1; d += spacing) {
      const s = sampleChuteAtDist(spline, d);
      const angle = Math.atan2(s.ny, s.nx);
      steps.push({ x: s.x, y: s.y, tx: s.tx, ty: s.ty, nx: s.nx, ny: s.ny, angle });
    }
    return { style, treadW, treadH, spacing, corridorHalfW: treadW * 0.5 + 22, steps };
  }

  function computeFlankingPosts(spline, dist, halfSpan) {
    const s = sampleChuteAtDist(spline, dist);
    return [
      { x: s.x - s.nx * halfSpan, y: s.y - s.ny * halfSpan, flip: 1 },
      { x: s.x + s.nx * halfSpan, y: s.y + s.ny * halfSpan, flip: -1 }
    ];
  }

  function isInStairCorridor(x, y, flights, extraPad = 24) {
    for (let f = 0; f < flights.length; f++) {
      const fl = flights[f];
      const r = fl.corridorHalfW + extraPad;
      for (let i = 0; i < fl.steps.length; i++) {
        const st = fl.steps[i];
        if (Math.hypot(x - st.x, y - st.y) < r) return true;
      }
    }
    return false;
  }

  function paintStairFlight(tctx, flight) {
    const hw = flight.treadW * 0.5;
    const hh = flight.treadH * 0.5;
    const isLog = flight.style === 'log';
    const isBridge = flight.style === 'bridge';

    if (isBridge && flight.steps.length >= 2) {
      const sA = flight.steps[0], sB = flight.steps[flight.steps.length - 1];
      [-hw * 0.72, hw * 0.72].forEach(off => {
        tctx.strokeStyle = '#3b261d'; tctx.lineWidth = 10; tctx.lineCap = 'round';
        tctx.beginPath();
        tctx.moveTo(sA.x + sA.nx * off, sA.y + sA.ny * off);
        tctx.lineTo(sB.x + sB.nx * off, sB.y + sB.ny * off);
        tctx.stroke();
        tctx.strokeStyle = '#7e5235'; tctx.lineWidth = 5; tctx.stroke();
      });
    }

    for (let i = 0; i < flight.steps.length; i++) {
      const st = flight.steps[i];
      tctx.save();
      tctx.translate(st.x, st.y);
      tctx.rotate(st.angle);

      tctx.fillStyle = 'rgba(72, 102, 142, 0.34)';
      tctx.beginPath();
      tctx.roundRect(-hw + 1, -hh + 3.5, flight.treadW, flight.treadH + 1, isLog || isBridge ? 5 : 4.5);
      tctx.fill();

      if (isLog || isBridge) {
        tctx.fillStyle = i % 2 === 0 ? '#a87049' : '#945f3c';
        tctx.beginPath();
        tctx.roundRect(-hw, -hh, flight.treadW, flight.treadH, 5);
        tctx.fill();
        tctx.strokeStyle = '#3b2f37'; tctx.lineWidth = 2.4; tctx.stroke();
        tctx.fillStyle = '#d8b082';
        tctx.beginPath(); tctx.arc(-hw + 4.5, 0, hh * 0.62, 0, Math.PI * 2); tctx.arc(hw - 4.5, 0, hh * 0.62, 0, Math.PI * 2); tctx.fill();
        tctx.fillStyle = 'rgba(255, 253, 248, 0.68)';
        tctx.beginPath(); tctx.roundRect(-hw + 10, -hh + 1, flight.treadW - 20, 3.2, 1.6); tctx.fill();
      } else {
        tctx.fillStyle = i % 2 === 0 ? '#6e7b8f' : '#5d6a7e';
        tctx.beginPath();
        tctx.roundRect(-hw, -hh, flight.treadW, flight.treadH, 5);
        tctx.fill();
        tctx.strokeStyle = '#342c36'; tctx.lineWidth = 2.4; tctx.stroke();
        tctx.fillStyle = 'rgba(255, 253, 248, 0.78)';
        tctx.beginPath(); tctx.roundRect(-hw + 6, -hh + 1, flight.treadW - 12, 4.5, 2); tctx.fill();
      }
      tctx.restore();
    }
  }

  function createScaledCanvas(W, H) {
    const maxDim = (typeof window !== 'undefined' && window.innerWidth <= 900) ? 2560 : 3840;
    const scale = Math.min(1.0, maxDim / Math.max(W, H));
    const c = document.createElement('canvas');
    c.width = Math.ceil(W * scale);
    c.height = Math.ceil(H * scale);
    c._worldScale = scale;
    const g = c.getContext('2d');
    if (scale !== 1.0) g.setTransform(scale, 0, 0, scale, 0, 0);
    return { canvas: c, ctx: g, scale };
  }

  function paintCliffWall(ctx2, x0, x1, topYFn, wallH, seed, isAbyssDrop) {
    const rng = seededRng(seed);
    const step = 14;

    if (!isAbyssDrop) {
      ctx2.beginPath();
      for (let x = x0; x <= x1; x += step) {
        const y = topYFn(x) + wallH;
        if (x === x0) ctx2.moveTo(x, y); else ctx2.lineTo(x, y);
      }
      for (let x = x1; x >= x0; x -= step) ctx2.lineTo(x, topYFn(x) + wallH + 44);
      ctx2.closePath();
      const midY = topYFn((x0 + x1) * 0.5) + wallH;
      const sg = ctx2.createLinearGradient(0, midY, 0, midY + 46);
      sg.addColorStop(0, 'rgba(66, 96, 138, 0.44)');
      sg.addColorStop(1, 'rgba(66, 96, 138, 0)');
      ctx2.fillStyle = sg;
      ctx2.fill();
    }

    function traceFace() {
      ctx2.beginPath();
      for (let x = x0; x <= x1; x += step) {
        const y = topYFn(x);
        if (x === x0) ctx2.moveTo(x, y); else ctx2.lineTo(x, y);
      }
      for (let x = x1; x >= x0; x -= step) {
        const jag = Math.sin(x * 0.065 + seed) * 4.0;
        ctx2.lineTo(x, topYFn(x) + wallH + jag);
      }
      ctx2.closePath();
    }

    traceFace();
    const midTop = topYFn((x0 + x1) * 0.5);
    const fg = ctx2.createLinearGradient(0, midTop, 0, midTop + wallH);
    fg.addColorStop(0.0, '#627086');
    fg.addColorStop(0.45, '#475368');
    fg.addColorStop(0.85, '#333d4f');
    fg.addColorStop(1.0, isAbyssDrop ? '#222b3a' : '#2c3444');
    ctx2.fillStyle = fg;
    ctx2.fill();

    ctx2.save();
    traceFace();
    ctx2.clip();
    let rx = x0;
    while (rx < x1) {
      const bw = 30 + rng() * 34;
      const bx = rx + bw * 0.5;
      const ty = topYFn(bx);
      const by = ty + wallH + 8;
      const splitY = ty + wallH * (0.42 + rng() * 0.22);
      const tilt = (rng() - 0.5) * 7;

      ctx2.fillStyle = rng() > 0.45 ? '#69778e' : '#556278';
      ctx2.beginPath();
      ctx2.moveTo(rx, ty - 6); ctx2.lineTo(rx + bw, ty - 6);
      ctx2.lineTo(rx + bw + tilt, splitY); ctx2.lineTo(rx + tilt, splitY + (rng() - 0.5) * 6);
      ctx2.closePath(); ctx2.fill();

      ctx2.fillStyle = rng() > 0.5 ? '#434d60' : '#353e4f';
      ctx2.beginPath();
      ctx2.moveTo(rx + tilt, splitY); ctx2.lineTo(rx + bw + tilt, splitY);
      ctx2.lineTo(rx + bw, by); ctx2.lineTo(rx, by);
      ctx2.closePath(); ctx2.fill();

      ctx2.strokeStyle = '#26202a'; ctx2.lineWidth = 2.4;
      ctx2.beginPath();
      ctx2.moveTo(rx, ty); ctx2.lineTo(rx + tilt, splitY); ctx2.lineTo(rx, by);
      ctx2.moveTo(rx + tilt, splitY); ctx2.lineTo(rx + bw + tilt, splitY + (rng() - 0.5) * 5);
      ctx2.stroke();

      if (rng() > 0.46) {
        ctx2.fillStyle = 'rgba(244, 249, 255, 0.70)';
        ctx2.beginPath(); ctx2.ellipse(bx + tilt * 0.5, splitY, bw * 0.34, 3.2, 0, 0, Math.PI * 2); ctx2.fill();
      }
      rx += bw;
    }

    if (isAbyssDrop) {
      const mist = ctx2.createLinearGradient(0, midTop + wallH * 0.52, 0, midTop + wallH + 14);
      mist.addColorStop(0, 'rgba(182, 208, 236, 0)');
      mist.addColorStop(1, 'rgba(196, 220, 244, 0.85)');
      ctx2.fillStyle = mist;
      ctx2.fillRect(x0, midTop + wallH * 0.4, x1 - x0, wallH * 0.8);
    }
    ctx2.restore();

    if (!isAbyssDrop && (x1 - x0) < 3200) {
      [x0, x1].forEach((ex, idx) => {
        const dir = idx === 0 ? -1 : 1;
        const ey = topYFn(ex);
        ctx2.save();
        ctx2.fillStyle = '#4e5c72';
        ctx2.strokeStyle = '#26202a';
        ctx2.lineWidth = 2.4;
        ctx2.beginPath();
        ctx2.moveTo(ex, ey);
        ctx2.quadraticCurveTo(ex + dir * 28, ey + wallH * 0.42, ex + dir * 42, ey + wallH);
        ctx2.lineTo(ex, ey + wallH + 2);
        ctx2.closePath();
        ctx2.fill(); ctx2.stroke();

        ctx2.fillStyle = '#fffdf8';
        ctx2.beginPath();
        ctx2.ellipse(ex + dir * 18, ey + wallH * 0.86, 26, 12, dir * 0.25, 0, Math.PI * 2);
        ctx2.fill();
        ctx2.restore();
      });
    }

    for (let ix = x0 + 26; ix < x1 - 26; ix += 56 + rng() * 44) {
      const n = 2 + Math.floor(rng() * 3);
      for (let k = 0; k < n; k++) {
        const cx = ix + k * 9.5;
        if (cx > x1 - 18) break;
        const cy = topYFn(cx) + 7;
        const ih = (k === 1 ? 20 : 12) + rng() * 14;
        ctx2.fillStyle = '#dff2ff';
        ctx2.beginPath(); ctx2.moveTo(cx - 3.6, cy); ctx2.lineTo(cx + 3.6, cy); ctx2.lineTo(cx, cy + ih); ctx2.closePath(); ctx2.fill();
        ctx2.strokeStyle = '#5c84b0'; ctx2.lineWidth = 1.5; ctx2.stroke();
      }
    }

    function traceLip(yOff) {
      ctx2.beginPath();
      for (let x = x0; x <= x1; x += step) {
        const y = topYFn(x) - 6 + yOff;
        if (x === x0) ctx2.moveTo(x, y); else ctx2.lineTo(x, y);
      }
      for (let x = x1; x >= x0; x -= step) {
        const droop = 7 + Math.sin(x * 0.055 + seed) * 4.5 + Math.cos(x * 0.13) * 2.5;
        ctx2.lineTo(x, topYFn(x) + droop + yOff);
      }
      ctx2.closePath();
    }
    traceLip(4.5); ctx2.fillStyle = '#b4cee8'; ctx2.fill(); ctx2.strokeStyle = '#5a789e'; ctx2.lineWidth = 2.4; ctx2.stroke();
    traceLip(0);   ctx2.fillStyle = '#fffdf8'; ctx2.fill(); ctx2.strokeStyle = '#7e9ec4'; ctx2.lineWidth = 2.0; ctx2.stroke();
  }

  // 绘出自然不规则风蚀火山碎石滩（取代生硬的纯灰渐变圆饼）
  function paintOrganicScouredPatch(tctx, x, y, rx, ry, seed, isVolcanic) {
    const rng = seededRng(seed);
    function traceBlob(scale) {
      const steps = 36;
      tctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const n = fbm(Math.cos(a) * 1.8 + seed * 0.13, Math.sin(a) * 1.8 + seed * 0.27, 3);
        const rMul = scale * (0.76 + n * 0.46);
        const px = x + Math.cos(a) * rx * rMul;
        const py = y + Math.sin(a) * ry * rMul;
        if (i === 0) tctx.moveTo(px, py); else tctx.lineTo(px, py);
      }
      tctx.closePath();
    }

    tctx.save();
    // 外缘柔化冻土/火山灰过渡带
    traceBlob(1.08);
    tctx.fillStyle = isVolcanic ? 'rgba(84, 92, 108, 0.22)' : 'rgba(118, 114, 106, 0.20)';
    tctx.fill();

    // 主体裸露碎砾基床
    traceBlob(0.92);
    tctx.fillStyle = isVolcanic ? 'rgba(58, 66, 82, 0.42)' : 'rgba(86, 88, 98, 0.34)';
    tctx.fill();
    tctx.clip();

    // 内部水彩明暗斑块
    for (let m = 0; m < 7; m++) {
      const mx = x + (rng() - 0.5) * rx * 1.3;
      const my = y + (rng() - 0.5) * ry * 1.3;
      tctx.fillStyle = m % 2 === 0 ? 'rgba(38, 44, 56, 0.28)' : 'rgba(132, 122, 106, 0.22)';
      tctx.beginPath();
      tctx.ellipse(mx, my, rx * (0.18 + rng() * 0.16), ry * (0.18 + rng() * 0.16), rng() * 2, 0, Math.PI * 2);
      tctx.fill();
    }

    // 散落数十块大小不一的多边形黑玄武岩碎石片与残雪斑
    for (let k = 0; k < 28; k++) {
      const ang = rng() * Math.PI * 2;
      const dist = Math.sqrt(rng()) * 0.86;
      const px = x + Math.cos(ang) * rx * dist;
      const py = y + Math.sin(ang) * ry * dist;
      const rw = 4 + rng() * 9;
      const rh = 2.5 + rng() * 5;
      tctx.fillStyle = k % 3 === 0 ? '#2f3646' : (k % 3 === 1 ? '#4b5568' : 'rgba(238, 246, 254, 0.65)');
      tctx.beginPath();
      tctx.moveTo(px - rw, py + rh * 0.4);
      tctx.lineTo(px - rw * 0.3, py - rh);
      tctx.lineTo(px + rw * 0.8, py - rh * 0.5);
      tctx.lineTo(px + rw, py + rh * 0.6);
      tctx.closePath();
      tctx.fill();
    }
    tctx.restore();
  }

  // fbm 扰动有机水池/钙华池轮廓（告别规则几何正椭圆）
  function traceOrganicPool(ctx2, cx, cy, rx, ry, seed, amp = 0.12) {
    const steps = 44;
    ctx2.beginPath();
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const n = fbm(Math.cos(a) * 1.7 + seed * 0.31, Math.sin(a) * 1.7 + seed * 0.19, 3);
      const rMul = 1.0 - amp * 0.5 + n * amp;
      const px = cx + Math.cos(a) * rx * rMul;
      const py = cy + Math.sin(a) * ry * rMul;
      if (i === 0) ctx2.moveTo(px, py); else ctx2.lineTo(px, py);
    }
    ctx2.closePath();
  }

  // ==================================================================
  // 第一幕：山脚红松木屋谷 ('valley', 5200×4200, 海拔 1,280m – 1,530m)
  // ==================================================================
  function buildValleyScene() {
    const W = 5200, H = 4200;

    function northWallY(x) {
      return 410 + Math.sin(x * 0.0015 + 0.4) * 46 + Math.cos(x * 0.0036) * 20 - (x > 3750 ? (x - 3750) * 0.048 : 0);
    }

    const MID_CLIFF_X0 = 1660;
    const MID_CLIFF_X1 = 3540;
    const MID_CLIFF_WALL_H = 128;
    function midCliffY(x) {
      return 1690 - Math.sin((x - 1660) * 0.0018) * 56 + Math.cos(x * 0.0046) * 20;
    }

    function southCliffY(x) {
      return 3740 - Math.sin(x * 0.0014 + 0.5) * 78 + Math.cos(x * 0.0034) * 28;
    }

    function isInMidCliffBand(x, y, padX = 0, padY = 0) {
      if (x < MID_CLIFF_X0 - padX || x > MID_CLIFF_X1 + padX) return false;
      if (NS.Ecology && NS.Ecology.isUnlocked('valleyLadder') && x >= 1926 && x <= 1994) return false;
      const topY = midCliffY(x) - 8 - padY;
      const botY = midCliffY(x) + MID_CLIFF_WALL_H + 10 + padY;
      return y > topY && y < botY;
    }

    function isWalkableGround(x, y) {
      if (x < 210 || x > W - 210) return false;
      if (y < northWallY(x) + 16 || y > southCliffY(x) - 14) return false;
      if (isInMidCliffBand(x, y, 0, 0)) return false;
      return true;
    }

    function resolveMidCliffCollision(nx, ny, radius = 14) {
      if (!isInMidCliffBand(nx, ny, radius, radius)) return [nx, ny];
      const topEdge = midCliffY(nx) - 8 - radius;
      const botEdge = midCliffY(nx) + MID_CLIFF_WALL_H + 10 + radius;
      const leftEdge = MID_CLIFF_X0 - radius;
      const rightEdge = MID_CLIFF_X1 + radius;
      const dTop = Math.abs(ny - topEdge), dBot = Math.abs(botEdge - ny);
      const dL = Math.abs(nx - leftEdge), dR = Math.abs(rightEdge - nx);
      const m = Math.min(dTop, dBot, dL, dR);
      if (m === dTop) ny = topEdge;
      else if (m === dBot) ny = botEdge;
      else if (m === dL) nx = leftEdge;
      else nx = rightEdge;
      return [nx, ny];
    }

    const upperTrailSpline = buildArcChute('vUpper', '上阶古道', [
      [1620, 835], [2180, 920], [2820, 970], [3580, 845], [4140, 725], [4480, 610]
    ]);
    const eastStairSpline = buildArcChute('vEast', '东坡石阶道', [
      [3240, 955], [3740, 1280], [3960, 1740], [3820, 2240], [3260, 2610], [2580, 2810], [1860, 2890], [1220, 2940]
    ]);
    const westSlopeSpline = buildArcChute('vWest', '西坡雪道', [
      [1620, 855], [1260, 1180], [1080, 1740], [1160, 2280], [1340, 2760]
    ]);
    const overlookSpurPts = sampleQuadPath([
      [2580, 1080], [2595, 1340], [2600, 1595]
    ]);

    const passLogStairs = buildStairFlight(upperTrailSpline, upperTrailSpline.totalLen - 185, upperTrailSpline.totalLen - 28, 26, 86, 11, 'log');
    const eastStoneStairs = buildStairFlight(eastStairSpline, 620, 1460, 34, 88, 14, 'stone');
    const stairFlights = [passLogStairs, eastStoneStairs];

    const passGatePosts = computeFlankingPosts(upperTrailSpline, upperTrailSpline.totalLen - 18, 66);
    const eastTopPosts  = computeFlankingPosts(eastStairSpline, 595, 64);
    const eastBotPosts  = computeFlankingPosts(eastStairSpline, 1495, 64);

    const landingChute = buildArcChute('valleyLanding', '木屋落雪坪', [
      [3860, 560], [3180, 675], [2440, 775], [1820, 845]
    ]);
    const westSlideChute = buildArcChute('valleyWestSlide', '西坡雪道', [
      [1190, 1265], [1085, 1620], [1055, 2020], [1190, 2410], [1410, 2670]
    ]);
    const westChutePosts = computeFlankingPosts(westSlideChute, 0, 56);

    const allTrailPts = upperTrailSpline.pts.concat(eastStairSpline.pts, westSlopeSpline.pts, overlookSpurPts);
    function distTrail(x, y) {
      let best = 99999;
      for (let i = 0; i < allTrailPts.length; i++) {
        const d = Math.hypot(x - allTrailPts[i].x, y - allTrailPts[i].y);
        if (d < best) best = d;
      }
      return best;
    }

    const DEEP_SNOW_BASINS = [
      { x: 1860, y: 2480, rx: 430, ry: 245 },
      { x: 3480, y: 2960, rx: 480, ry: 270 },
      { x: 920,  y: 3180, rx: 410, ry: 240 },
      { x: 4380, y: 2050, rx: 360, ry: 240 },
      { x: 2660, y: 3320, rx: 440, ry: 220 }
    ];

    const iceCove = { x: 1940, y: 3260, rx: 245, ry: 132 };
    function isOnIce(x, y) {
      const dx = (x - iceCove.x) / iceCove.rx;
      const dy = (y - iceCove.y) / iceCove.ry;
      return (dx * dx + dy * dy) < 0.92;
    }

    function getElevation(x, y) {
      const span = Math.max(600, southCliffY(x) - northWallY(x));
      const northP = Math.max(0, Math.min(1, (southCliffY(x) - y) / span));
      const cx = Math.max(MID_CLIFF_X0, Math.min(MID_CLIFF_X1, x));
      const tierLift = y < midCliffY(cx) ? 14 : 0;
      const eastLift = Math.max(0, (x - 3000) / 2200) * 14;
      return Math.max(0, Math.min(58, 4 + northP * 32 + tierLift + eastLift));
    }

    function getDisplayAltitudeMeters(x, y) {
      return Math.round(1280 + getElevation(x, y) * 4.3);
    }

    function getWindExposure(x, y) {
      const dSouth = Math.max(0, southCliffY(x) - y);
      const dNorth = Math.max(0, y - northWallY(x));
      let exp = y > 2050 ? 0.16 : 0.28;
      if (dSouth < 260) exp += (1 - dSouth / 260) * 0.48;
      if (dNorth < 190) exp -= (1 - dNorth / 190) * 0.18;
      if (x > MID_CLIFF_X0 && x < MID_CLIFF_X1 && y < midCliffY(x) && midCliffY(x) - y < 170) exp += 0.24;
      for (let i = 0; i < DEEP_SNOW_BASINS.length; i++) {
        const b = DEEP_SNOW_BASINS[i];
        const d = Math.hypot((x - b.x) / b.rx, (y - b.y) / b.ry);
        if (d < 1.0) exp = Math.min(exp, 0.05 + d * 0.10);
      }
      return Math.max(0.04, Math.min(0.84, exp));
    }

    function createBackdropCanvas() {
      const c = document.createElement('canvas');
      c.width = 1800; c.height = 900;
      const g = c.getContext('2d');
      const sky = g.createLinearGradient(0, 0, 0, 900);
      sky.addColorStop(0.0, '#a6c6ea');
      sky.addColorStop(0.45, '#cde1f6');
      sky.addColorStop(0.78, '#dceaf8');
      sky.addColorStop(1.0, '#b5cfe8');
      g.fillStyle = sky; g.fillRect(0, 0, 1800, 900);

      const peaks = [
        [0, 320], [180, 205], [380, 248], [620, 142], [860, 210],
        [1100, 114], [1340, 194], [1560, 148], [1800, 238]
      ];
      g.beginPath(); g.moveTo(0, 900);
      peaks.forEach(([x, y]) => g.lineTo(x, y));
      g.lineTo(1800, 900); g.closePath();
      const mg = g.createLinearGradient(0, 114, 0, 380);
      mg.addColorStop(0, '#f8fbff'); mg.addColorStop(0.55, '#bdd4ed'); mg.addColorStop(1, '#8fb0d6');
      g.fillStyle = mg; g.fill();
      // 远山高崖隐约可见的长白冰瀑银线（视线锚点引导玩家上山！）
      g.strokeStyle = 'rgba(242, 250, 255, 0.78)'; g.lineWidth = 4;
      g.beginPath(); g.moveTo(1110, 195); g.lineTo(1106, 268); g.stroke();
      return c;
    }

    function createTerrainCanvas(forestPatches) {
      const { canvas: c, ctx: tctx } = createScaledCanvas(W, H);
      const rng = seededRng(11011);

      const valleyFog = tctx.createLinearGradient(0, 3560, 0, H);
      valleyFog.addColorStop(0.0, 'rgba(176, 206, 236, 0.28)');
      valleyFog.addColorStop(0.5, 'rgba(196, 220, 245, 0.72)');
      valleyFog.addColorStop(1.0, 'rgba(218, 234, 250, 0.94)');
      tctx.fillStyle = valleyFog;
      tctx.fillRect(0, 3540, W, H - 3540);

      for (let row = 0; row < 3; row++) {
        const alpha = 0.42 - row * 0.10;
        const scale = 0.46 - row * 0.08;
        for (let tx = 40; tx < W - 40; tx += 58 - row * 6) {
          const jx = tx + (rng() - 0.5) * 32;
          const baseY = southCliffY(jx) + 132 + row * 72 + (rng() - 0.5) * 22;
          const tw = 26 * scale, th = 42 * scale;
          tctx.fillStyle = `rgba(74, 112, 134, ${alpha})`;
          tctx.beginPath(); tctx.moveTo(jx, baseY - th); tctx.lineTo(jx + tw, baseY); tctx.lineTo(jx - tw, baseY); tctx.closePath(); tctx.fill();
          tctx.fillStyle = `rgba(244, 250, 255, ${alpha * 1.1})`;
          tctx.beginPath(); tctx.moveTo(jx, baseY - th); tctx.lineTo(jx + tw * 0.52, baseY - th * 0.46); tctx.lineTo(jx - tw * 0.52, baseY - th * 0.46); tctx.closePath(); tctx.fill();
        }
      }

      tctx.save();
      tctx.beginPath();
      for (let x = 0; x <= W; x += 28) {
        const y = northWallY(x) - 64;
        if (x === 0) tctx.moveTo(x, y); else tctx.lineTo(x, y);
      }
      for (let x = W; x >= 0; x -= 28) tctx.lineTo(x, southCliffY(x));
      tctx.closePath();
      const surfG = tctx.createLinearGradient(0, 380, 0, 3780);
      surfG.addColorStop(0.0, '#fcfaf3');
      surfG.addColorStop(0.42, '#f8f8f5');
      surfG.addColorStop(0.74, '#edf4fc');
      surfG.addColorStop(1.0, '#e5effa');
      tctx.fillStyle = surfG;
      tctx.fill();
      tctx.clip();

      for (let i = 0; i < 210; i++) {
        const rx = rng() * W, ry = 420 + rng() * 3280;
        const rw = 200 + rng() * 290;
        const g = tctx.createRadialGradient(rx, ry, 24, rx, ry, rw);
        g.addColorStop(0, i % 2 === 0 ? 'rgba(204, 224, 246, 0.34)' : 'rgba(255, 250, 236, 0.40)');
        g.addColorStop(1, 'rgba(204, 224, 246, 0)');
        tctx.fillStyle = g;
        tctx.beginPath(); tctx.ellipse(rx, ry, rw, rw * 0.60, 0, 0, Math.PI * 2); tctx.fill();
      }

      DEEP_SNOW_BASINS.forEach(b => {
        const g = tctx.createRadialGradient(b.x, b.y, 28, b.x, b.y, b.rx);
        g.addColorStop(0, 'rgba(184, 212, 242, 0.38)');
        g.addColorStop(1, 'rgba(184, 212, 242, 0)');
        tctx.fillStyle = g;
        tctx.beginPath(); tctx.ellipse(b.x, b.y, b.rx, b.ry, 0, 0, Math.PI * 2); tctx.fill();
      });

      forestPatches.forEach(fp => {
        const g = tctx.createRadialGradient(fp.x, fp.y, fp.rx * 0.14, fp.x, fp.y, fp.rx);
        if (fp.type === 'pine') {
          g.addColorStop(0.0, 'rgba(108, 76, 54, 0.34)');
          g.addColorStop(0.6, 'rgba(136, 100, 72, 0.14)');
          g.addColorStop(1.0, 'rgba(136, 100, 72, 0)');
        } else {
          g.addColorStop(0.0, 'rgba(162, 132, 96, 0.22)');
          g.addColorStop(1.0, 'rgba(162, 132, 96, 0)');
        }
        tctx.fillStyle = g;
        tctx.beginPath(); tctx.ellipse(fp.x, fp.y, fp.rx, fp.ry, 0, 0, Math.PI * 2); tctx.fill();
      });

      [[1620, 820, 185, 94], [2580, 2800, 150, 76]].forEach(([yx, yy, rx, ry]) => {
        const yg = tctx.createRadialGradient(yx, yy, 20, yx, yy, rx);
        yg.addColorStop(0, 'rgba(222, 206, 190, 0.48)'); yg.addColorStop(1, 'rgba(222, 206, 190, 0)');
        tctx.fillStyle = yg;
        tctx.beginPath(); tctx.ellipse(yx, yy, rx, ry, 0, 0, Math.PI * 2); tctx.fill();
      });

      tctx.lineCap = 'round'; tctx.lineJoin = 'round';
      [upperTrailSpline.pts, eastStairSpline.pts, westSlopeSpline.pts, overlookSpurPts].forEach(pts => {
        tctx.beginPath();
        pts.forEach((p, i) => { if (i === 0) tctx.moveTo(p.x, p.y); else tctx.lineTo(p.x, p.y); });
        tctx.strokeStyle = 'rgba(200, 216, 235, 0.46)'; tctx.lineWidth = 64; tctx.stroke();
        tctx.strokeStyle = 'rgba(242, 236, 226, 0.52)'; tctx.lineWidth = 36; tctx.stroke();
      });

      tctx.beginPath();
      westSlideChute.pts.forEach((p, i) => { if (i === 0) tctx.moveTo(p.x, p.y); else tctx.lineTo(p.x, p.y); });
      tctx.strokeStyle = 'rgba(255, 253, 248, 0.92)'; tctx.lineWidth = 76; tctx.stroke();
      tctx.strokeStyle = 'rgba(182, 216, 246, 0.62)'; tctx.lineWidth = 50; tctx.stroke();
      tctx.strokeStyle = 'rgba(238, 248, 255, 0.84)'; tctx.lineWidth = 26; tctx.stroke();

      tctx.fillStyle = 'rgba(255, 246, 226, 0.72)';
      tctx.beginPath(); tctx.arc(westSlideChute.start.x, westSlideChute.start.y, 28, 0, Math.PI * 2); tctx.fill();
      tctx.strokeStyle = 'rgba(226, 98, 72, 0.58)'; tctx.lineWidth = 2.5;
      tctx.setLineDash([6, 6]); tctx.stroke(); tctx.setLineDash([]);

      stairFlights.forEach(fl => paintStairFlight(tctx, fl));

      tctx.save();
      tctx.fillStyle = '#e8f4fc';
      tctx.beginPath(); tctx.ellipse(iceCove.x, iceCove.y + 5, iceCove.rx + 22, iceCove.ry + 16, -0.06, 0, Math.PI * 2); tctx.fill();
      const iceG = tctx.createRadialGradient(iceCove.x - 42, iceCove.y - 18, 22, iceCove.x, iceCove.y, iceCove.rx);
      iceG.addColorStop(0.0, '#e8f9ff');
      iceG.addColorStop(0.45, '#b6e2f8');
      iceG.addColorStop(0.84, '#79bce2');
      iceG.addColorStop(1.0, '#5a99c2');
      tctx.beginPath(); tctx.ellipse(iceCove.x, iceCove.y, iceCove.rx, iceCove.ry, -0.06, 0, Math.PI * 2);
      tctx.fillStyle = iceG; tctx.fill();
      tctx.strokeStyle = '#6c9ec4'; tctx.lineWidth = 4.2; tctx.stroke();
      tctx.clip();
      tctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
      tctx.beginPath();
      tctx.moveTo(iceCove.x - 160, iceCove.y + 150); tctx.lineTo(iceCove.x - 10, iceCove.y - 150);
      tctx.lineTo(iceCove.x + 70, iceCove.y - 150); tctx.lineTo(iceCove.x - 80, iceCove.y + 150);
      tctx.closePath(); tctx.fill();
      tctx.strokeStyle = 'rgba(255, 255, 255, 0.72)'; tctx.lineWidth = 2.0;
      tctx.beginPath();
      tctx.moveTo(iceCove.x - 148, iceCove.y + 16); tctx.lineTo(iceCove.x - 20, iceCove.y - 10); tctx.lineTo(iceCove.x + 128, iceCove.y + 22);
      tctx.moveTo(iceCove.x - 20, iceCove.y - 10); tctx.lineTo(iceCove.x + 48, iceCove.y - 54);
      tctx.stroke();
      tctx.fillStyle = 'rgba(22, 74, 102, 0.24)';
      tctx.beginPath(); tctx.ellipse(iceCove.x + 18, iceCove.y + 6, 26, 16, 0, 0, Math.PI * 2); tctx.fill();
      tctx.restore();

      const deerTrails = [
        sampleQuadPath([[1460, 2710], [1340, 2810], [1255, 2885], [1185, 2935]]),
        sampleQuadPath([[3340, 2720], [3540, 2890], [3720, 3035], [3850, 3150]]),
        sampleQuadPath([[3860, 2260], [3985, 2360], [4095, 2445], [4175, 2515]]),
        sampleQuadPath([[1180, 3160], [1095, 3290], [1025, 3395], [965, 3475]])
      ];
      deerTrails.forEach(deerPts => {
        for (let i = 1; i < deerPts.length; i += 2) {
          const p0 = deerPts[i - 1], p1 = deerPts[i];
          const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x) + Math.PI * 0.5;
          tctx.save(); tctx.translate(p1.x, p1.y); tctx.rotate(ang);
          tctx.fillStyle = 'rgba(118, 154, 198, 0.64)';
          tctx.beginPath();
          tctx.ellipse(-3.5, 0, 2.5, 5, -0.15, 0, Math.PI * 2);
          tctx.ellipse(3.5, 0, 2.5, 5, 0.15, 0, Math.PI * 2);
          tctx.fill();
          tctx.restore();
        }
      });
      tctx.restore();

      paintCliffWall(tctx, 0, W, (x) => northWallY(x) - 64, 72, 401, false);
      paintCliffWall(tctx, MID_CLIFF_X0, MID_CLIFF_X1, midCliffY, MID_CLIFF_WALL_H, 455, false);
      paintCliffWall(tctx, 0, W, southCliffY, 140, 409, true);

      return c;
    }

    function buildLayout() {
      const rng = seededRng(11019);
      const trees = [];
      const floorPatches = [];
      const groundProps = [];

      const reserved = [
        { x: 1620, y: 760,  r: 205 },
        { x: 2580, y: 1080, r: 120 },
        { x: 4480, y: 610,  r: 170 },
        { x: 1190, y: 1265, r: 145 },
        { x: 1410, y: 2670, r: 140 },
        { x: 2600, y: 1595, r: 155 },
        { x: 2160, y: 1980, r: 120 },
        { x: 3120, y: 1965, r: 120 },
        { x: 2580, y: 2760, r: 185 },
        { x: 1140, y: 2890, r: 170 },
        { x: 3860, y: 3160, r: 145 },
        { x: 760,  y: 2140, r: 130 },
        { x: 1940, y: 3260, r: 285 },
        { x: 3280, y: 2620, r: 135 },
        { x: 1420, y: 3440, r: 135 },
        { x: 4180, y: 2520, r: 125 },
        { x: 960,  y: 3480, r: 125 },
        { x: 2360, y: 2880, r: 115 },
        { x: 1960, y: 1620, r: 110 },
        { x: 1960, y: 1795, r: 110 },
        { x: 3360, y: 1810, r: 120 },
        { x: 2145, y: 1215, r: 82  },
        { x: 1525, y: 2685, r: 82  },
        { x: 915,  y: 1265, r: 88  },
        { x: 2630, y: 2812, r: 105 }
      ];
      const nearRes = (x, y) => reserved.some(s => Math.hypot(x - s.x, y - s.y) < s.r);

      // 沿北崖脚下平缓雪带排布林缘红松（树根牢牢扎在雪地上，绝不插进竖直岩壁！）
      for (let x = 220; x <= W - 220; x += 188) {
        const jx = x + (rng() - 0.5) * 48;
        const jy = northWallY(jx) + 36 + rng() * 14;
        if (Math.abs(jx - 4480) < 190 || nearRes(jx, jy) || distTrail(jx, jy) < 92) continue;
        trees.push({
          kind: rng() > 0.72 ? 'beautyPine' : (rng() > 0.36 ? 'tallPine' : 'pine'),
          variant: Math.floor(rng() * 3),
          x: jx, y: jy,
          scale: 0.98 + rng() * 0.22, flip: rng() > 0.5 ? 1 : -1,
          castOblique: true, collideR: 15, foregroundFade: true
        });
      }

      const interior = [];
      for (let gy = 480; gy <= 3640; gy += 154) {
        for (let gx = 260; gx <= W - 260; gx += 168) {
          const x = gx + (rng() - 0.5) * 86;
          const y = gy + (rng() - 0.5) * 74;
          if (!isWalkableGround(x, y) || y < northWallY(x) + 46 || y > southCliffY(x) - 52) continue;
          if (isInMidCliffBand(x, y, 54, 54)) continue;
          if (isInStairCorridor(x, y, stairFlights, 32)) continue;
          if (nearRes(x, y) || distTrail(x, y) < 88) continue;
          if (rng() > (y > 1950 ? 0.72 : 0.65)) continue;
          if (interior.some(t => Math.hypot(x - t.x, y - t.y) < 134)) continue;

          const roll = rng();
          const inLower = y > 1950;
          const kind = (!inLower && roll < 0.18) ? 'beautyPine'
                     : (!inLower && x > 2100 && x < 3650 && roll < 0.46) ? 'birch'
                     : (roll < (inLower ? 0.40 : 0.26) ? 'tallPine' : (roll > 0.85 ? 'seedling' : 'pine'));
          const tObj = {
            kind, variant: Math.floor(rng() * 3),
            x, y,
            scale: kind === 'seedling' ? (0.78 + rng() * 0.2) : (0.90 + rng() * 0.28),
            flip: rng() > 0.5 ? 1 : -1,
            castOblique: true,
            collideR: kind === 'birch' ? 14 : (kind === 'seedling' ? 12 : 16),
            foregroundFade: kind !== 'seedling'
          };
          interior.push(tObj);
          trees.push(tObj);
          floorPatches.push({ type: kind === 'birch' ? 'birch' : 'pine', x, y: y + 8, rx: 112 + rng() * 44, ry: 66 + rng() * 26 });

          if (rng() < 0.42) {
            const ox = x - 44 + (rng() - 0.5) * 32;
            const oy = y + 18 + rng() * 24;
            if (isWalkableGround(ox, oy) && !isInMidCliffBand(ox, oy, 28, 28) && !isInStairCorridor(ox, oy, stairFlights, 22) && distTrail(ox, oy) > 70 && !nearRes(ox, oy)) {
              groundProps.push({
                kind: rng() < 0.58 ? 'bush' : 'stoneGrass',
                x: ox, y: oy, scale: 0.82 + rng() * 0.22, flip: rng() > 0.5 ? 1 : -1
              });
            }
          }
        }
      }
      return { trees, floorPatches, groundProps };
    }

    return {
      id: 'valley',
      name: '山脚红松木屋谷',
      width: W,
      height: H,
      defaultSpawn: { x: 1745, y: 870 },
      fromLakeSpawn: { x: 4320, y: 690 },
      fromSummitSpawn: { x: 4320, y: 690 },
      northWallY,
      southCliffY,
      midCliffY,
      midCliffSpan: [MID_CLIFF_X0, MID_CLIFF_X1],
      isWalkableGround,
      resolveMidCliffCollision,
      getElevation,
      getDisplayAltitudeMeters,
      getWindExposure,
      distTrail,
      landingChute,
      localChutes: [westSlideChute],
      stairFlights,
      gatePosts: passGatePosts.concat(eastTopPosts, eastBotPosts, westChutePosts),
      iceCove,
      isOnIce,
      cabinPos: { x: 1620, y: 760 },
      dugoutPos: { x: 2580, y: 2760 },
      honeyTreePositions: [{ x: 3280, y: 2620 }, { x: 1420, y: 3440 }],
      honeyTreePos: { x: 3280, y: 2620 },
      heroBirchPos: { x: 2580, y: 1080 },
      giantPinePos: { x: 1140, y: 2890 },
      extraFallenLogs: [{ x: 3860, y: 3100, flip: -1 }, { x: 740, y: 2085, flip: 1 }],
      overlookPos: { x: 2600, y: midCliffY(2600) - 44 },
      passPortals: [
        { x: 4480, y: 610, r: 102, direction: 'up', targetScene: 'lake', spawnKey: 'fromValleySpawn', crossingText: '攀悬崖木栈 · 赴长白冰瀑温泉谷' }
      ],
      passPortal: { x: 4480, y: 610, r: 102, direction: 'up', targetScene: 'lake', spawnKey: 'fromValleySpawn', crossingText: '攀悬崖木栈 · 赴长白冰瀑温泉谷' },
      treasures: [
        { id: 'valleyGinseng',        x: 1180, y: 2940, kind: 'ginseng', discovered: false, harvested: false, glintPhase: 0.5 },
        { id: 'valleyDeepGinseng',    x: 3860, y: 3160, kind: 'ginseng', discovered: false, harvested: false, glintPhase: 2.3 },
        { id: 'valleyFarWestGinseng', x: 760,  y: 2140, kind: 'ginseng', discovered: false, harvested: false, glintPhase: 3.7 },
        { id: 'valleyChaga',          x: 2580, y: 1080, kind: 'chaga',   discovered: false, harvested: false, glintPhase: 1.9 },
        { id: 'valleyCliffJade',      x: 2160, y: 1980, kind: 'relic',   discovered: true,  harvested: false, glintPhase: 3.1 },
        { id: 'valleyEastCliffJade',  x: 3120, y: 1965, kind: 'relic',   discovered: false, harvested: false, glintPhase: 1.2 },
        { id: 'valleyIceFish',        x: 1958, y: 3266, kind: 'icefish', discovered: true,  harvested: false, glintPhase: 0.9 },
        { id: 'valleyHoney',          x: 3280, y: 2620, kind: 'honey',   discovered: true,  harvested: false, glintPhase: 1.5 },
        { id: 'valleyWestHoney',      x: 1420, y: 3440, kind: 'honey',   discovered: true,  harvested: false, glintPhase: 4.4 },
        { id: 'valleyAntler',         x: 4180, y: 2520, kind: 'antler',  discovered: false, harvested: false, glintPhase: 2.8 },
        { id: 'valleyWestAntler',     x: 960,  y: 3480, kind: 'antler',  discovered: false, harvested: false, glintPhase: 5.1 },
        { id: 'valleyAntique',        x: 2360, y: 2880, kind: 'antique', discovered: false, harvested: false, glintPhase: 4.0 }
      ],
      createBackdropCanvas,
      createTerrainCanvas,
      buildLayout
    };
  }

  // ==================================================================
  // 第二幕重塑：长白冰瀑温泉谷 ('lake', 4200×3200, 海拔 1,560m – 1,880m)
  // ==================================================================
  function buildLakeScene() {
    const W = 4200, H = 3200;

    function northWallY(x) {
      // 瀑布正下方自然向南凹出深邃岩湾（x=2100 时 y≈614，与跌水潭北缘严丝合缝，彻底杜绝从潭后穿进瀑布！）
      const wfDip = Math.exp(-Math.pow((x - 2100) / 360, 2)) * 192;
      return 470 + wfDip + Math.sin(x * 0.0018 + 0.6) * 42 + Math.cos(x * 0.0040) * 18 - (x > 3150 ? (x - 3150) * 0.05 : 0);
    }
    function southCliffY(x) {
      return 2780 - Math.sin(x * 0.0017 + 0.4) * 64 + Math.cos(x * 0.0038) * 22;
    }

    const waterfall = { x: 2100, topY: 368, baseY: 668, width: 320 };
    const plungePool = { x: 2100, y: 678, rx: 178, ry: 82 };

    // 自然不规则山谷跌水潭轮廓（西西南阔湾 + 东北崖湾 + 东南/西北/西南三处天然岩岬内收，彻底告别正圆浴盆感！）
    function samplePlungeBasinFactor(a) {
      const wrap = (d) => Math.atan2(Math.sin(d), Math.cos(d));
      let f = 1.0;
      f += 0.24 * Math.exp(-Math.pow(wrap(a - 2.75) / 0.52, 2)); // 西西南阔水湾
      f -= 0.22 * Math.exp(-Math.pow(wrap(a - 0.38) / 0.44, 2)); // 东南岩岬内收（托住东岸虹光黑岩）
      f += 0.16 * Math.exp(-Math.pow(wrap(a + 0.35) / 0.48, 2)); // 东北贴崖幽湾
      f -= 0.18 * Math.exp(-Math.pow(wrap(a + 2.35) / 0.46, 2)); // 西北崖肩内收
      f -= 0.14 * Math.exp(-Math.pow(wrap(a - 2.02) / 0.38, 2)); // 西南微收折角
      f += 0.055 * Math.sin(a * 3.0 + 0.7) + 0.035 * Math.cos(a * 5.0 - 0.4);
      return Math.max(0.62, Math.min(1.32, f));
    }

    function tracePlungeBasin(ctx2, cx, cy, rx, ry, innerBias = 0) {
      const segs = 72;
      ctx2.beginPath();
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const baseF = samplePlungeBasinFactor(a);
        // 内层水色略微柔和收敛，保留自然地形走向而非机械等距套环
        const f = 1.0 + (baseF - 1.0) * (1.0 - innerBias * 0.32);
        const px = cx + Math.cos(a) * rx * f;
        const py = cy + Math.sin(a) * ry * f;
        if (i === 0) ctx2.moveTo(px, py); else ctx2.lineTo(px, py);
      }
      ctx2.closePath();
    }

    const hotSpringTerraces = [
      { id: 'julong1', x: 1090, y: 890,  rx: 112, ry: 60, rimCol: '#d9b84a', mineralCol: '#f2e58e', waterDeep: '#1a7a7c', waterBot: '#32b8b5', waterTop: '#8ef4e8', phase: 0.4 },
      { id: 'julong2', x: 1295, y: 1030, rx: 128, ry: 66, rimCol: '#c6723c', mineralCol: '#eaa466', waterDeep: '#196e76', waterBot: '#29a6a8', waterTop: '#7cece0', phase: 1.7 },
      { id: 'julong3', x: 1475, y: 1195, rx: 136, ry: 70, rimCol: '#5d9e6a', mineralCol: '#a2d994', waterDeep: '#17666e', waterBot: '#219498', waterTop: '#72ead4', phase: 2.9 },
      { id: 'julong4', x: 1630, y: 1365, rx: 116, ry: 60, rimCol: '#7ca7cc', mineralCol: '#cce6f7', waterDeep: '#1d6b8a', waterBot: '#3ea4be', waterTop: '#9cf4f8', phase: 4.1 }
    ];

    // 聚龙四级钙华温泉自然多湾彩池轮廓（每级彩池形态各异、带钙华台坎折湾，告别四个同模圆煎饼！）
    function sampleHotSpringFactor(idx, a) {
      const wrap = (d) => Math.atan2(Math.sin(d), Math.cos(d));
      const p = (idx + 1) * 1.37;
      let f = 1.0;
      f += 0.16 * Math.exp(-Math.pow(wrap(a - (2.45 + idx * 0.35)) / 0.54, 2)); // 西南侧阔水湾
      f -= 0.15 * Math.exp(-Math.pow(wrap(a - (0.42 + idx * 0.28)) / 0.46, 2)); // 钙华石坎内收折角
      f += 0.13 * Math.exp(-Math.pow(wrap(a + (0.65 - idx * 0.22)) / 0.50, 2)); // 东北泉眼耳湾
      f -= 0.12 * Math.exp(-Math.pow(wrap(a + (2.15 + idx * 0.18)) / 0.44, 2));
      f += 0.048 * Math.sin(a * 3.0 + p) + 0.028 * Math.cos(a * 4.0 - p * 0.7);
      return Math.max(0.74, Math.min(1.24, f));
    }

    function traceHotSpringPool(ctx2, tp, idx, rxScale, ryScale, offX = 0, offY = 0, innerBias = 0) {
      const segs = 64;
      ctx2.beginPath();
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const baseF = sampleHotSpringFactor(idx, a);
        const f = 1.0 + (baseF - 1.0) * (1.0 - innerBias * 0.35);
        const px = tp.x + offX + Math.cos(a) * tp.rx * rxScale * f;
        const py = tp.y + offY + Math.sin(a) * tp.ry * ryScale * f;
        if (i === 0) ctx2.moveTo(px, py); else ctx2.lineTo(px, py);
      }
      ctx2.closePath();
    }
    const hotSpring = { x: 1360, y: 1120, rx: 360, ry: 270 };

    const frozenLake = { x: 2140, y: 1950, rx: 1060, ry: 520 };
    function isOnIce(x, y) {
      const dx = (x - frozenLake.x) / frozenLake.rx;
      const dy = (y - frozenLake.y) / frozenLake.ry;
      return (dx * dx + dy * dy) < 0.96;
    }

    // 自然微曲的冰瀑泄流山溪 + 温泉融水溪（精准穿过观瀑原木桥正下方，并顺畅汇入冻湖冲击扇形！）
    const waterfallOutflowPts = sampleQuadPath([[2100, 730], [2112, 898], [2076, 1110], [2148, 1295], [2145, 1422]]);
    const springOutflowPts = sampleQuadPath([[1652, 1388], [1686, 1416], [1712, 1448], [1746, 1492]]);
    const lakeInflowFans = [
      { id: 'springFan',    x: 1720, y: 1462, dir: 0.94, len: 108, spread: 1.55, col: '232, 255, 252' },
      { id: 'waterfallFan', x: 2145, y: 1430, dir: Math.PI * 0.5, len: 124, spread: 1.68, col: '236, 252, 255' }
    ];

    const thinIceZones = [
      { id: 'hotInletThin',  x: 1835, y: 1620, rx: 175, ry: 98,  safeX: 1585, safeY: 1685, stress: 0, crackCd: 0, breakFlash: 0 },
      { id: 'wfInletThin',   x: 2150, y: 1588, rx: 185, ry: 96,  safeX: 2420, safeY: 1495, stress: 0, crackCd: 0, breakFlash: 0 },
      { id: 'boatThin',      x: 1945, y: 2050, rx: 170, ry: 102, safeX: 1605, safeY: 2175, stress: 0, crackCd: 0, breakFlash: 0 },
      { id: 'jadeThin',      x: 2560, y: 1900, rx: 195, ry: 115, safeX: 2910, safeY: 1985, stress: 0, crackCd: 0, breakFlash: 0 }
    ];

    // 采样冰瀑泄流山溪任意 y 处的溪芯 x（供观瀑桥外河道防踏水碰撞使用）
    function sampleWfCreekX(y) {
      const pts = waterfallOutflowPts;
      for (let i = 1; i < pts.length; i++) {
        const p0 = pts[i - 1], p1 = pts[i];
        if ((y >= p0.y && y <= p1.y) || (y >= p1.y && y <= p0.y)) {
          const seg = Math.max(0.001, p1.y - p0.y);
          return p0.x + (p1.x - p0.x) * ((y - p0.y) / seg);
        }
      }
      return y < pts[0].y ? pts[0].x : pts[pts.length - 1].x;
    }

    const WF_BRIDGE_Y0 = 852;
    const WF_BRIDGE_Y1 = 944;

    function isInWfCreek(x, y, pad = 0) {
      if (y < plungePool.y + plungePool.ry - 14 || y > 1440) return false;
      if (y >= WF_BRIDGE_Y0 && y <= WF_BRIDGE_Y1) return false;
      return Math.abs(x - sampleWfCreekX(y)) < (22 + pad);
    }

    function isInBlockedPool(x, y) {
      const bAng = Math.atan2((y - plungePool.y) / plungePool.ry, (x - plungePool.x) / plungePool.rx);
      const bFac = samplePlungeBasinFactor(bAng);
      if (Math.pow((x - plungePool.x) / (plungePool.rx * bFac + 4), 2) + Math.pow((y - plungePool.y) / (plungePool.ry * bFac + 4), 2) < 1.0) return true;
      for (let i = 0; i < hotSpringTerraces.length; i++) {
        const tp = hotSpringTerraces[i];
        const hAng = Math.atan2((y - tp.y) / tp.ry, (x - tp.x) / tp.rx);
        const hFac = sampleHotSpringFactor(i, hAng);
        if (Math.pow((x - tp.x) / (tp.rx * hFac - 4), 2) + Math.pow((y - tp.y) / (tp.ry * hFac - 4), 2) < 1.0) return true;
      }
      if (isInWfCreek(x, y, 0)) return true;
      return false;
    }

    // 真实椭圆水潭/温泉/瀑布岩湾碰撞（彻底杜绝主角或爬犁走进跌水潭、爬上瀑布壁或踩进滚烫温泉！）
    function resolveMidCliffCollision(nx, ny, radius = 14) {
      for (let pass = 0; pass < 2; pass++) {
        // 1) 冰瀑自然多湾跌水潭精确轮廓阻挡（随真实潭岸凹凸精准贴合！）
        const pAng = Math.atan2((ny - plungePool.y) / plungePool.ry, (nx - plungePool.x) / plungePool.rx);
        const pFac = samplePlungeBasinFactor(pAng);
        const prx = plungePool.rx * pFac + radius - 2;
        const pry = plungePool.ry * pFac + radius - 2;
        const pdx = (nx - plungePool.x) / prx;
        const pdy = (ny - plungePool.y) / pry;
        const pd2 = pdx * pdx + pdy * pdy;
        if (pd2 < 1.0) {
          const pd = Math.sqrt(pd2);
          if (pd > 0.001) {
            const pushY = pdy < 0.12 ? Math.max(0.28, pdy + 0.45) : pdy;
            const norm = Math.hypot(pdx, pushY) || 1;
            nx = plungePool.x + (pdx / norm) * prx;
            ny = plungePool.y + (pushY / norm) * pry;
          } else {
            ny = plungePool.y + pry;
          }
        }

        // 2) 聚龙四级五彩温泉不规则钙华池岸阻挡（硫磺晶宝点在池岸外缘，完全不受影响！）
        for (let i = 0; i < hotSpringTerraces.length; i++) {
          const tp = hotSpringTerraces[i];
          const hAng = Math.atan2((ny - tp.y) / tp.ry, (nx - tp.x) / tp.rx);
          const hFac = sampleHotSpringFactor(i, hAng);
          const rx = tp.rx * hFac + radius - 5;
          const ry = tp.ry * hFac + radius - 5;
          const dx = (nx - tp.x) / rx;
          const dy = (ny - tp.y) / ry;
          const d2 = dx * dx + dy * dy;
          if (d2 < 1.0) {
            const d = Math.sqrt(d2);
            if (d > 0.001) {
              nx = tp.x + (dx / d) * rx;
              ny = tp.y + (dy / d) * ry;
            } else {
              ny = tp.y + ry;
            }
          }
        }

        // 3) 冰瀑泄流溪（观瀑原木桥外平滑阻挡落水）
        if (isInWfCreek(nx, ny, radius)) {
          const cx = sampleWfCreekX(ny);
          const half = 22 + radius;
          nx = nx < cx ? (cx - half) : (cx + half);
        }

        // 4) 严守北崖底线，绝不越过瀑布岩脚！
        const minY = northWallY(nx) + 22;
        if (ny < minY) ny = minY;
      }
      return [nx, ny];
    }

    function isWalkableGround(x, y) {
      if (x < 200 || x > W - 200) return false;
      if (y < northWallY(x) + 16 || y > southCliffY(x) - 14) return false;
      if (isInBlockedPool(x, y)) return false;
      return true;
    }

    const southShoreSpline = buildArcChute('lSouth', '南岸环湖路', [
      [560, 2420], [1120, 2530], [1880, 2600], [2680, 2570], [3300, 2320], [3560, 1620], [3640, 770]
    ]);
    const northSpringSpline = buildArcChute('lNorth', '温泉冰瀑道', [
      [560, 2420], [670, 1780], [820, 1180], [1050, 720], [1560, 760], [1860, 882], [2112, 898], [2440, 862], [3080, 840], [3640, 770]
    ]);
    // 专用跨溪短样条：严格居中架在冰瀑泄流溪 (2112, 898) 正上方，彻底杜绝桥偏离河道！
    const wfBridgeSpline = buildArcChute('lWfBridge', '观瀑原木桥', [
      [2018, 896], [2112, 898], [2206, 894]
    ]);

    const nePassStairs = buildStairFlight(northSpringSpline, northSpringSpline.totalLen - 185, northSpringSpline.totalLen - 28, 26, 84, 11, 'log');
    const swPassStairs = buildStairFlight(southShoreSpline, 28, 172, 26, 84, 11, 'log');
    const wfBridgeFlight = buildStairFlight(wfBridgeSpline, 10, wfBridgeSpline.totalLen - 10, 22, 84, 11, 'bridge');
    const stairFlights = [nePassStairs, swPassStairs, wfBridgeFlight];

    const gatePosts = computeFlankingPosts(northSpringSpline, northSpringSpline.totalLen - 18, 64)
      .concat(computeFlankingPosts(southShoreSpline, 18, 64))
      .concat(computeFlankingPosts(wfBridgeSpline, 8, 56))
      .concat(computeFlankingPosts(wfBridgeSpline, wfBridgeSpline.totalLen - 8, 56));

    const allTrailPts = southShoreSpline.pts.concat(northSpringSpline.pts);
    function distTrail(x, y) {
      let best = 99999;
      for (let i = 0; i < allTrailPts.length; i++) {
        const d = Math.hypot(x - allTrailPts[i].x, y - allTrailPts[i].y);
        if (d < best) best = d;
      }
      return best;
    }

    function getElevation(x, y) {
      const span = Math.max(400, southCliffY(x) - northWallY(x));
      const northP = Math.max(0, Math.min(1, (southCliffY(x) - y) / span));
      const eastLift = Math.max(0, (x - 2400) / 1800) * 16;
      return Math.max(40, Math.min(82, 46 + northP * 20 + eastLift));
    }

    function getDisplayAltitudeMeters(x, y) {
      return Math.round(1350 + getElevation(x, y) * 5.8);
    }

    function getWindExposure(x, y) {
      if (isOnIce(x, y)) return 0.72;
      for (let i = 0; i < hotSpringTerraces.length; i++) {
        const tp = hotSpringTerraces[i];
        if (Math.hypot(x - tp.x, y - tp.y) < 220) return 0.08;
      }
      const dSouth = Math.max(0, southCliffY(x) - y);
      return Math.max(0.08, Math.min(0.86, 0.32 + (dSouth < 220 ? (1 - dSouth / 220) * 0.38 : 0)));
    }

    function createBackdropCanvas() {
      return paintWatercolorMountainBackdrop(1800, 900, {
        seed: 612,
        baseLineY: 315,
        sunX: 360,
        sunY: 112,
        skyStops: [
          [0.00, '#6298d6'],
          [0.32, '#99c4ec'],
          [0.64, '#d2e6f8'],
          [0.85, '#f0e8dd'],
          [1.00, '#c8dbee']
        ],
        peaks: [
          [160, 195, 310], [520, 136, 350], [880, 178, 300],
          [1210, 118, 340], [1560, 152, 320]
        ]
      });
    }

    function createTerrainCanvas(forestPatches) {
      const { canvas: c, ctx: tctx } = createScaledCanvas(W, H);
      const rng = seededRng(14044);

      // (a) 南崖云海雾气与远山红松剪影
      const fogG = tctx.createLinearGradient(0, 2580, 0, H);
      fogG.addColorStop(0.0, 'rgba(182, 210, 238, 0.16)');
      fogG.addColorStop(0.5, 'rgba(202, 224, 246, 0.72)');
      fogG.addColorStop(1.0, 'rgba(220, 236, 251, 0.94)');
      tctx.fillStyle = fogG;
      tctx.fillRect(0, 2560, W, H - 2560);

      for (let row = 0; row < 2; row++) {
        const alpha = 0.28 - row * 0.10;
        const scTree = 0.42 - row * 0.08;
        for (let tx = 50; tx < W - 50; tx += 68) {
          const jx = tx + (rng() - 0.5) * 32;
          const by = southCliffY(jx) + 132 + row * 72 + (rng() - 0.5) * 20;
          const tw = 24 * scTree, th = 40 * scTree;
          tctx.fillStyle = `rgba(82, 118, 144, ${alpha})`;
          tctx.beginPath(); tctx.moveTo(jx, by - th); tctx.lineTo(jx + tw, by); tctx.lineTo(jx - tw, by); tctx.closePath(); tctx.fill();
        }
      }

      // (b) 谷底主雪地台地（水彩暖白雪面 + 真椭圆柔边风塑雪丘）
      tctx.save();
      tctx.beginPath();
      for (let x = 0; x <= W; x += 26) {
        const y = northWallY(x) - 64;
        if (x === 0) tctx.moveTo(x, y); else tctx.lineTo(x, y);
      }
      for (let x = W; x >= 0; x -= 26) tctx.lineTo(x, southCliffY(x));
      tctx.closePath();

      const surfG = tctx.createLinearGradient(0, 440, 0, 2820);
      surfG.addColorStop(0.0, '#f7f8f4');
      surfG.addColorStop(0.45, '#f5f8fd');
      surfG.addColorStop(1.0, '#e6effa');
      tctx.fillStyle = surfG;
      tctx.fill();
      tctx.clip();

      // 柔和无硬边风塑雪坡明暗
      for (let i = 0; i < 110; i++) {
        const rx = rng() * W, ry = 480 + rng() * 2280;
        const rw = 190 + rng() * 260;
        fillSoftEllipseGradient(tctx, rx, ry, rw, rw * 0.48, -0.10, i % 2 === 0
          ? [[0, 'rgba(192, 216, 244, 0.30)'], [1, 'rgba(192, 216, 244, 0)']]
          : [[0, 'rgba(255, 250, 238, 0.48)'], [1, 'rgba(255, 250, 238, 0)']]
        );
      }

      // 树底柔和冷暖雪影（告别脏褐圆晕！）
      forestPatches.forEach(fp => {
        fillSoftEllipseGradient(tctx, fp.x, fp.y, fp.rx, fp.ry, 0, [
          [0.0, 'rgba(148, 168, 194, 0.22)'],
          [0.6, 'rgba(166, 184, 206, 0.09)'],
          [1.0, 'rgba(166, 184, 206, 0)']
        ]);
      });

      // 柔和踩实环湖与温泉雪道
      tctx.lineCap = 'round'; tctx.lineJoin = 'round';
      [southShoreSpline.pts, northSpringSpline.pts].forEach(pts => {
        tctx.beginPath();
        pts.forEach((p, i) => { if (i === 0) tctx.moveTo(p.x, p.y); else tctx.lineTo(p.x, p.y); });
        tctx.strokeStyle = 'rgba(186, 208, 234, 0.40)'; tctx.lineWidth = 58; tctx.stroke();
        tctx.strokeStyle = 'rgba(246, 242, 234, 0.54)'; tctx.lineWidth = 32; tctx.stroke();
      });

      // =========================================================================
      // (b1) 水彩一体化水系：冻潭 + 冰瀑跌水潭 + 冰瀑泄流山溪 + 温泉融水溪（零硬黑环截断！）
      // =========================================================================
      // 1) 冻湖主体（fbm 有机湖岸 + 柔化雪冰过渡缘 + 宝石蓝到冰青水彩渐变，无粗描边！）
      tctx.save();
      fillSoftEllipseGradient(tctx, frozenLake.x, frozenLake.y + 8, frozenLake.rx + 85, frozenLake.ry + 62, -0.03, [
        [0.0, 'rgba(194, 224, 246, 0.42)'],
        [0.7, 'rgba(216, 236, 250, 0.24)'],
        [1.0, 'rgba(216, 236, 250, 0)']
      ]);

      // 外圈柔化冰岸雪裙
      traceOrganicPool(tctx, frozenLake.x, frozenLake.y + 4, frozenLake.rx + 28, frozenLake.ry + 22, 622, 0.06);
      tctx.fillStyle = '#dff0fb';
      tctx.fill();

      // 冰湖主体
      traceOrganicPool(tctx, frozenLake.x, frozenLake.y, frozenLake.rx, frozenLake.ry, 622, 0.06);
      const lakeBaseG = tctx.createLinearGradient(0, frozenLake.y - frozenLake.ry, 0, frozenLake.y + frozenLake.ry);
      lakeBaseG.addColorStop(0.00, '#5ea9d8');
      lakeBaseG.addColorStop(0.45, '#8accee');
      lakeBaseG.addColorStop(0.82, '#bce5fa');
      lakeBaseG.addColorStop(1.00, '#d8f1fd');
      tctx.fillStyle = lakeBaseG;
      tctx.fill();
      tctx.clip();

      // 湖心柔和深蓝水彩光影（真椭圆渐变，零硬弧边）
      fillSoftEllipseGradient(tctx, frozenLake.x - 120, frozenLake.y - 30, frozenLake.rx * 0.82, frozenLake.ry * 0.78, -0.03, [
        [0.0, 'rgba(42, 114, 174, 0.34)'],
        [0.6, 'rgba(66, 142, 198, 0.16)'],
        [1.0, 'rgba(66, 142, 198, 0)']
      ]);
      // 柔和湖面天光晕染（替代生硬斜直白条）
      fillSoftEllipseGradient(tctx, frozenLake.x - 280, frozenLake.y - 90, 420, 180, -0.22, [
        [0.0, 'rgba(255, 253, 246, 0.32)'],
        [0.6, 'rgba(232, 248, 255, 0.14)'],
        [1.0, 'rgba(232, 248, 255, 0)']
      ]);
      fillSoftEllipseGradient(tctx, frozenLake.x + 320, frozenLake.y + 70, 380, 155, -0.18, [
        [0.0, 'rgba(255, 253, 246, 0.26)'],
        [1.0, 'rgba(232, 248, 255, 0)']
      ]);

      // 细腻自然冰裂脉络
      tctx.strokeStyle = 'rgba(244, 252, 255, 0.52)'; tctx.lineWidth = 1.6; tctx.lineCap = 'round';
      [
        [[-760, 62], [-300, -34], [120, 58], [670, -24]],
        [[-300, -34], [-90, -240], [210, -305]],
        [[120, 58], [355, 255], [710, 215]]
      ].forEach(seg => {
        tctx.beginPath();
        seg.forEach(([ox, oy], i) => {
          const px = frozenLake.x + ox, py = frozenLake.y + oy;
          if (i === 0) tctx.moveTo(px, py); else tctx.lineTo(px, py);
        });
        tctx.stroke();
      });

      // 薄冰危险区（用真椭圆柔边深水蓝晕染，零硬椭圆边界！）
      thinIceZones.forEach(z => {
        fillSoftEllipseGradient(tctx, z.x, z.y, z.rx * 1.05, z.ry * 1.05, 0, [
          [0.00, 'rgba(20, 74, 112, 0.54)'],
          [0.52, 'rgba(34, 102, 142, 0.28)'],
          [0.85, 'rgba(46, 120, 158, 0.08)'],
          [1.00, 'rgba(46, 120, 158, 0)']
        ]);
        tctx.strokeStyle = 'rgba(230, 248, 255, 0.56)'; tctx.lineWidth = 1.3;
        for (let k = 0; k < 5; k++) {
          const a = k * 1.25 + 0.3;
          tctx.beginPath();
          tctx.moveTo(z.x, z.y);
          tctx.lineTo(z.x + Math.cos(a) * z.rx * 0.58, z.y + Math.sin(a) * z.ry * 0.58);
          tctx.stroke();
        }
      });

      [[1890, 2005], [2900, 1785]].forEach(([hx, hy]) => {
        fillSoftEllipseGradient(tctx, hx, hy, 30, 18, 0, [
          [0.0, 'rgba(18, 66, 98, 0.32)'],
          [1.0, 'rgba(18, 66, 98, 0)']
        ]);
      });
      tctx.restore();

      // =========================================================================
      // 通用水系入湖「无截断连续河口 → 柔和冲击扇（Continuous Flared Mouth & Soft Outwash Fan）」
      // 核心突破：
      // 1) 取消沿冻湖边界的硬 clip（杜绝河口横切/斜切断裂线！）；
      // 2) 从岸上游 46px 处与溪道 1:1 同宽同色起笔，完整跨越雪岸线并平滑展宽成自然冲击扇；
      // 3) 水色沿流向自然从溪色过渡为湖冰色，再以离屏柔光羽化蒙版在湖心平滑消融，既有流畅冲击扇，
      //    又彻底消除“被截断”和“硬边贴纸”两种违和感！
      // =========================================================================
      function paintContinuousLakeMouth(ctx2, cfg) {
        const {
          x, y, dir, upstreamLen, fanLen,
          neckDeep, neckMid, neckCore,
          fanHalfDeep, fanHalfMid, fanHalfCore,
          colDeep0, colDeep1,
          colMid0,  colMid1,
          colCore0, colCore1,
          rgbPlume, seed
        } = cfg;

        const ux = Math.cos(dir), uy = Math.sin(dir);
        const nx = -uy, ny = ux;
        const aspectY = 0.84;

        // 0) 极柔和的冰下深水扩散底晕（裁切在冻湖内，仅作为湖面底色微调，绝不压盖河口！）
        ctx2.save();
        traceOrganicPool(ctx2, frozenLake.x, frozenLake.y, frozenLake.rx, frozenLake.ry, 622, 0.06);
        ctx2.clip();
        const pxPlume = x + ux * (fanLen * 0.62);
        const pyPlume = y + uy * (fanLen * 0.62) * aspectY;
        fillSoftEllipseGradient(ctx2, pxPlume, pyPlume, fanHalfDeep * 1.45, fanLen * 0.72, dir - Math.PI * 0.5, [
          [0.00, `rgba(${rgbPlume}, 0.34)`],
          [0.52, `rgba(${rgbPlume}, 0.16)`],
          [1.00, `rgba(${rgbPlume}, 0)`]
        ]);
        ctx2.restore();

        // 1) 离屏画布：将「上游段 + 跨岸河口 + 自然展宽冲击扇」绘为完全连贯的一体水体
        const pad = Math.ceil(Math.max(fanLen + upstreamLen, fanHalfDeep * 1.5)) + 52;
        const fw = pad * 2, fh = pad * 2;
        const mouthCvs = document.createElement('canvas');
        mouthCvs.width = fw; mouthCvs.height = fh;
        const mctx = mouthCvs.getContext('2d');
        const ox = pad, oy = pad;

        const toLoc = (fwd, lat) => [
          ox + ux * fwd + nx * lat,
          oy + (uy * fwd + ny * lat) * aspectY
        ];

        // 构造连续无折角的「等宽溪道 -> 平滑外张河口 -> 圆润冲击扇」闭合多边形
        const traceSeamlessMouth = (neckHW, fanHW, totalLen, seedOff) => {
          const steps = 28;
          const leftPts = [];
          const rightPts = [];
          const startFwd = -upstreamLen;
          // 从岸线前 10px 就开始极其顺滑地微微外张，让水流自然顺岸口铺开！
          const flareStart = -12;
          const flareSpan = Math.max(20, totalLen - flareStart);

          for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const fwd = startFwd + (totalLen - startFwd) * t;
            let hw = neckHW;
            if (fwd > flareStart) {
              const u = Math.max(0, Math.min(1, (fwd - flareStart) / flareSpan));
              // S-curve 单调柔滑展宽（前半平稳舒展，后半自然张开成扇面）
              const sCurve = u * u * (3 - 2 * u);
              const widen = Math.pow(sCurve, 0.92);
              const wobL = (fbm(u * 2.6 + seedOff * 0.19, 1.4, 2) - 0.5) * 7 * u;
              const wobR = (fbm(u * 2.6 + seedOff * 0.31, 4.1, 2) - 0.5) * 7 * u;
              const hwL = neckHW + (fanHW - neckHW) * widen + wobL;
              const hwR = neckHW + (fanHW - neckHW) * widen + wobR;
              leftPts.push(toLoc(fwd, -hwL));
              rightPts.push(toLoc(fwd,  hwR));
              continue;
            }
            leftPts.push(toLoc(fwd, -hw));
            rightPts.push(toLoc(fwd,  hw));
          }

          // 扇形前缘圆润弧封口（避免平头截断）
          const frontPts = [];
          const endL = leftPts[leftPts.length - 1];
          const endR = rightPts[rightPts.length - 1];
          const midEndX = (endL[0] + endR[0]) * 0.5;
          const midEndY = (endL[1] + endR[1]) * 0.5;
          const arcSteps = 12;
          for (let i = 1; i < arcSteps; i++) {
            const u = i / arcSteps; // 0..1 L->R
            const bulge = Math.sin(u * Math.PI) * (fanHW * 0.28);
            const bx = endL[0] + (endR[0] - endL[0]) * u + ux * bulge;
            const by = endL[1] + (endR[1] - endL[1]) * u + uy * bulge * aspectY;
            frontPts.push([bx, by]);
          }

          mctx.beginPath();
          mctx.moveTo(leftPts[0][0], leftPts[0][1]);
          for (let i = 1; i < leftPts.length; i++) mctx.lineTo(leftPts[i][0], leftPts[i][1]);
          for (let i = 0; i < frontPts.length; i++) mctx.lineTo(frontPts[i][0], frontPts[i][1]);
          for (let i = rightPts.length - 1; i >= 0; i--) mctx.lineTo(rightPts[i][0], rightPts[i][1]);
          mctx.closePath();
        };

        const makeFlowColorGrad = (c0, c1, totalLen) => {
          const p0 = toLoc(-upstreamLen * 0.6, 0);
          const p1 = toLoc(totalLen * 0.95, 0);
          const g = mctx.createLinearGradient(p0[0], p0[1], p1[0], p1[1]);
          g.addColorStop(0.00, c0);
          g.addColorStop(0.46, c0);
          g.addColorStop(1.00, c1);
          return g;
        };

        // Tier 1: 外层深水连续河口冲击扇
        traceSeamlessMouth(neckDeep, fanHalfDeep, fanLen, seed + 1);
        mctx.fillStyle = makeFlowColorGrad(colDeep0, colDeep1, fanLen);
        mctx.fill();

        // Tier 2: 中层清亮主水连续河口冲击扇
        traceSeamlessMouth(neckMid, fanHalfMid, fanLen * 0.94, seed + 5);
        mctx.fillStyle = makeFlowColorGrad(colMid0, colMid1, fanLen * 0.94);
        mctx.fill();

        // Tier 3: 内层亮青急流连续核心扇
        traceSeamlessMouth(neckCore, fanHalfCore, fanLen * 0.84, seed + 9);
        mctx.fillStyle = makeFlowColorGrad(colCore0, colCore1, fanLen * 0.84);
        mctx.fill();

        // Tier 4: 3 条从上游溪心一路跨越岸线并柔和分叉散开的「连贯水光流丝」（视觉彻底贯通！）
        mctx.save();
        mctx.lineCap = 'round';
        [
          { lat0: -neckCore * 0.42, c1: -neckCore * 0.55, c2: -fanHalfMid * 0.45, lat1: -fanHalfMid * 0.72, f0: -upstreamLen * 0.55, f1: fanLen * 0.68, lw: 2.0, a: 0.42 },
          { lat0:  0,               c1: -neckCore * 0.08, c2:  fanHalfMid * 0.06, lat1: -fanHalfMid * 0.06, f0: -upstreamLen * 0.80, f1: fanLen * 0.82, lw: 3.4, a: 0.62 },
          { lat0:  neckCore * 0.42, c1:  neckCore * 0.58, c2:  fanHalfMid * 0.48, lat1:  fanHalfMid * 0.70, f0: -upstreamLen * 0.50, f1: fanLen * 0.64, lw: 1.9, a: 0.38 }
        ].forEach(st => {
          const p0 = toLoc(st.f0, st.lat0);
          const p1 = toLoc(st.f1, st.lat1);
          const pc1 = toLoc(st.f0 + (st.f1 - st.f0) * 0.38, st.c1);
          const pc2 = toLoc(st.f0 + (st.f1 - st.f0) * 0.72, st.c2);
          const sg = mctx.createLinearGradient(p0[0], p0[1], p1[0], p1[1]);
          sg.addColorStop(0.00, 'rgba(238, 253, 255, 0)');
          sg.addColorStop(0.22, `rgba(238, 253, 255, ${st.a})`);
          sg.addColorStop(0.72, `rgba(232, 250, 255, ${(st.a * 0.48).toFixed(3)})`);
          sg.addColorStop(1.00, 'rgba(232, 250, 255, 0)');
          mctx.strokeStyle = sg;
          mctx.lineWidth = st.lw;
          mctx.beginPath();
          mctx.moveTo(p0[0], p0[1]);
          mctx.bezierCurveTo(pc1[0], pc1[1], pc2[0], pc2[1], p1[0], p1[1]);
          mctx.stroke();
        });

        // 2 笔错落轻盈的顺扇弧散浪（仅在活水冲入冰湖的展宽区轻描）
        [
          { fwd: 0.46, latSpan: 0.54, u0: -0.78, u1: 0.10, lw: 1.7, a: 0.42 },
          { fwd: 0.66, latSpan: 0.70, u0: -0.14, u1: 0.74, lw: 1.4, a: 0.30 }
        ].forEach(arc => {
          mctx.strokeStyle = `rgba(242, 253, 255, ${arc.a})`;
          mctx.lineWidth = arc.lw;
          mctx.beginPath();
          for (let s = 0; s <= 12; s++) {
            const frac = arc.u0 + (arc.u1 - arc.u0) * (s / 12);
            const lat = frac * fanHalfDeep * arc.latSpan;
            const fwd = fanLen * arc.fwd + Math.cos(frac * Math.PI * 0.5) * (fanLen * 0.11);
            const pt = toLoc(fwd, lat);
            if (s === 0) mctx.moveTo(pt[0], pt[1]); else mctx.lineTo(pt[0], pt[1]);
          }
          mctx.stroke();
        });
        mctx.restore();

        // 2) 关键柔化蒙版（独立 maskCvs 并集构造）：
        //    - 上游段至河口后 16px：100% 实心不透明（溪流跨越雪岸 0 截断、0 接缝！）
        //    - 湖内展宽扇区：沿流向 + 两侧同时柔和羽化消融（绝无生硬多边形边缘！）
        const maskCvs = document.createElement('canvas');
        maskCvs.width = fw; maskCvs.height = fh;
        const kctx = maskCvs.getContext('2d');

        // 2A) 上游+过岸实心区（沿流向从 -upstreamLen-10 到 +26px 保持 1.0，随后平滑衰减至 0）
        kctx.save();
        kctx.translate(ox, oy);
        // 在画布坐标系中按旋转后的局部系绘制纵向实心带（避免被 aspectY 误伤宽度）
        const rotAng = Math.atan2(uy * aspectY, ux);
        kctx.rotate(rotAng);
        const effUp = upstreamLen * Math.hypot(ux, uy * aspectY) + 12;
        const effFan = fanLen * Math.hypot(ux, uy * aspectY);
        // 纵向平滑主渐变：上游端 14px 柔和融入原溪道，岸口 100% 实色，入湖后柔化至 0！
        const gAxis = kctx.createLinearGradient(-effUp, 0, effFan * 1.05, 0);
        gAxis.addColorStop(0.00, 'rgba(0, 0, 0, 0)');
        gAxis.addColorStop(0.24, 'rgba(0, 0, 0, 1.0)');
        gAxis.addColorStop(0.46, 'rgba(0, 0, 0, 1.0)');
        gAxis.addColorStop(0.78, 'rgba(0, 0, 0, 0.44)');
        gAxis.addColorStop(1.00, 'rgba(0, 0, 0, 0)');
        kctx.fillStyle = gAxis;
        kctx.fillRect(-effUp, -fanHalfDeep * 1.4, effUp + effFan * 1.1, fanHalfDeep * 2.8);

        // 2B) 仅对入湖后的左右外侧翼做轻柔横向羽化（destination-in），让扇形两侧柔滑融入湖冰，
        //     同时保持上游段 (-effUp..+10) 100% 完整锐利不变糊！
        const latMask = document.createElement('canvas');
        latMask.width = fw; latMask.height = fh;
        const lctx = latMask.getContext('2d');
        lctx.translate(ox, oy);
        lctx.rotate(rotAng);
        // 上游及过岸区完全放行（100% 不透明）
        lctx.fillStyle = 'rgba(0, 0, 0, 1.0)';
        lctx.fillRect(-effUp - 10, -fanHalfDeep * 1.5, effUp + 16, fanHalfDeep * 3.0);
        // 入湖扇区使用宽柔径向椭圆，柔和消解扇体左右与前缘硬边界！
        const gSoftFan = lctx.createRadialGradient(8, 0, neckDeep * 0.9, effFan * 0.34, 0, Math.max(effFan * 0.88, fanHalfDeep * 1.12));
        gSoftFan.addColorStop(0.00, 'rgba(0, 0, 0, 1.0)');
        gSoftFan.addColorStop(0.44, 'rgba(0, 0, 0, 0.92)');
        gSoftFan.addColorStop(0.78, 'rgba(0, 0, 0, 0.42)');
        gSoftFan.addColorStop(1.00, 'rgba(0, 0, 0, 0)');
        lctx.fillStyle = gSoftFan;
        lctx.beginPath();
        lctx.ellipse(effFan * 0.38, 0, effFan * 0.82, fanHalfDeep * 1.04, 0, 0, Math.PI * 2);
        lctx.fill();
        kctx.restore();

        kctx.save();
        kctx.globalCompositeOperation = 'destination-in';
        kctx.drawImage(latMask, 0, 0);
        kctx.restore();

        // 将最终连续柔化蒙版应用到一体水体画布上
        mctx.save();
        mctx.globalCompositeOperation = 'destination-in';
        mctx.drawImage(maskCvs, 0, 0);
        mctx.restore();

        // 3) 直接绘制到主地形画布（不做 frozenLake 裁切 -> 彻底消灭河口横切/斜切断裂！）
        ctx2.save();
        ctx2.drawImage(mouthCvs, x - ox, y - oy);

        // 4) 扇外薄冰带错落 3 枚轻盈半透薄冰碴
        const rng = seededRng(seed * 31 + 17);
        [
          { fwd: 0.72, lat: -0.46, rx: 6.4, ry: 2.5, rot: -0.28 },
          { fwd: 0.84, lat:  0.14, rx: 7.4, ry: 2.8, rot:  0.10 },
          { fwd: 0.66, lat:  0.52, rx: 5.2, ry: 2.1, rot:  0.30 }
        ].forEach(fl => {
          const fx = x + ux * (fanLen * fl.fwd) + nx * (fanHalfDeep * fl.lat) + (rng() - 0.5) * 5;
          const fy = y + (uy * (fanLen * fl.fwd) + ny * (fanHalfDeep * fl.lat)) * aspectY;
          ctx2.save();
          ctx2.translate(fx, fy);
          ctx2.rotate(dir - Math.PI * 0.5 + fl.rot);
          ctx2.fillStyle = 'rgba(232, 248, 255, 0.44)';
          ctx2.beginPath(); ctx2.ellipse(0, 0, fl.rx, fl.ry, 0, 0, Math.PI * 2); ctx2.fill();
          ctx2.restore();
        });
        ctx2.restore();
      }

      // =========================================================================
      // (b2) 聚龙四级五彩阶梯温泉群（Outline-First 一体融合钙华阶梯 + 零拼接自然入湖融水）
      //      彻底消除所有池间穿插黑线与入湖“棒棒糖/贴纸”硬块：
      //      1) 外轮廓先统一填底再逐层叠色，池间零交错描边；
      //      2) 温泉溪在冻湖雪岸做柔和内凹岸线圆角，入湖后柔和消融进半透明冰下暖流，绝不贴硬边水坑！
      // =========================================================================
      (function paintUnifiedJulongTerraces() {
        const hexToRgb = (hex) => {
          const h = hex.replace('#', '');
          return `${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4, 6), 16)}`;
        };

        // 沿弯曲路径生成平滑变宽有机水带（两端自然张开融入池身）
        const traceFlaredRill = (pts, waistHalfW, startFlare, endFlare, seedOff, taperEnds = false) => {
          const leftPts = [];
          const rightPts = [];
          const n = pts.length;
          for (let i = 0; i < n; i++) {
            const u = i / Math.max(1, n - 1);
            const p = pts[i];
            const prev = pts[Math.max(0, i - 1)];
            const next = pts[Math.min(n - 1, i + 1)];
            let tx = next.x - prev.x, ty = next.y - prev.y;
            const len = Math.hypot(tx, ty) || 1;
            tx /= len; ty /= len;
            const nx = -ty, ny = tx;
            let hw;
            if (taperEnds) {
              hw = Math.max(0.4, waistHalfW * Math.sin(u * Math.PI) * (0.90 + 0.12 * Math.sin(u * Math.PI * 3 + seedOff)));
            } else {
              const flare0 = Math.pow(1 - u, 2.0) * startFlare;
              const flare1 = Math.pow(u, 2.0) * endFlare;
              const organic = Math.sin(u * Math.PI * 2.0 + seedOff) * (waistHalfW * 0.10);
              hw = Math.max(2, waistHalfW + flare0 + flare1 + organic);
            }
            leftPts.push([p.x + nx * hw, p.y + ny * hw]);
            rightPts.push([p.x - nx * hw, p.y - ny * hw]);
          }
          tctx.beginPath();
          for (let i = 0; i < leftPts.length; i++) {
            if (i === 0) tctx.moveTo(leftPts[i][0], leftPts[i][1]);
            else tctx.lineTo(leftPts[i][0], leftPts[i][1]);
          }
          for (let i = rightPts.length - 1; i >= 0; i--) {
            tctx.lineTo(rightPts[i][0], rightPts[i][1]);
          }
          tctx.closePath();
        };

        // 预生成 3 条宽润舒展的池间钙华阶梯溢流鞍槽（起止深入两池内，绝不细长如管！）
        const interRills = [];
        for (let idx = 0; idx < hotSpringTerraces.length - 1; idx++) {
          const tp = hotSpringTerraces[idx];
          const nxt = hotSpringTerraces[idx + 1];
          const a0 = Math.atan2((nxt.y - tp.y) / tp.ry, (nxt.x - tp.x) / tp.rx);
          const a1 = Math.atan2((tp.y - nxt.y) / nxt.ry, (tp.x - nxt.x) / nxt.rx);
          const f0 = sampleHotSpringFactor(idx, a0);
          const f1 = sampleHotSpringFactor(idx + 1, a1);
          const sx0 = tp.x + Math.cos(a0) * (tp.rx * f0 * 0.66);
          const sy0 = tp.y + Math.sin(a0) * (tp.ry * f0 * 0.66);
          const sx1 = nxt.x + Math.cos(a1) * (nxt.rx * f1 * 0.66);
          const sy1 = nxt.y + Math.sin(a1) * (nxt.ry * f1 * 0.66);
          const dx = sx1 - sx0, dy = sy1 - sy0;
          const dLen = Math.hypot(dx, dy) || 1;
          const pnx = -dy / dLen, pny = dx / dLen;
          const dir = idx % 2 === 0 ? 1 : -1;
          const pts = sampleQuadPath([
            [sx0, sy0],
            [sx0 + dx * 0.35 + pnx * (8 * dir), sy0 + dy * 0.35 + pny * (8 * dir)],
            [sx0 + dx * 0.68 - pnx * (6 * dir), sy0 + dy * 0.68 - pny * (6 * dir)],
            [sx1, sy1]
          ]);
          const cascadeMid = pts[Math.floor(pts.length * 0.62)];
          const nxtEdge = {
            x: nxt.x + Math.cos(a1) * (nxt.rx * f1 * 0.88),
            y: nxt.y + Math.sin(a1) * (nxt.ry * f1 * 0.88)
          };
          interRills.push({ idx, tp, nxt, pts, sx0, sy0, sx1, sy1, cascadeMid, nxtEdge });
        }

        // 第 4 池弯曲融水溪（精准跨过 45px 岸雪带，进入冻湖后平滑沉入冰下暖流，零棒棒糖水坑！）
        const lakeBrookPts = springOutflowPts;
        const brookP0 = lakeBrookPts[0];
        const brookP1 = lakeBrookPts[lakeBrookPts.length - 1];
        // 仅在雪岸段（严格止步于冻湖冰沿以北的 `#dff0fb` 雪裙内，绝不探入冰面留下任何尖角！）
        const brookShorePts = lakeBrookPts.slice(0, Math.max(3, Math.floor(lakeBrookPts.length * 0.42)));

        // -------------------------------------------------------------------
        // LAYER 0: 柔和地热矿化融雪雪晕 + 冰下暖流翡翠柔光（严格裁切在冻湖冰面内！）
        // -------------------------------------------------------------------
        hotSpringTerraces.forEach((tp, idx) => {
          const haloRgb = idx === 0 ? '216, 184, 96'
            : (idx === 1 ? '202, 126, 78'
            : (idx === 2 ? '106, 162, 114' : '124, 174, 212'));
          fillSoftEllipseGradient(tctx, tp.x, tp.y + 4, tp.rx + 84, tp.ry + 62, 0, [
            [0.00, `rgba(${haloRgb}, 0.32)`],
            [0.52, `rgba(${haloRgb}, 0.13)`],
            [1.00, `rgba(${haloRgb}, 0)`]
          ]);
        });



        // -------------------------------------------------------------------
        // LAYER 1: 统一钙华落影 + 岸边雪槽圆角融接
        // -------------------------------------------------------------------
        hotSpringTerraces.forEach((tp, idx) => {
          traceHotSpringPool(tctx, tp, idx, 1.15, 1.22, 3, 10, 0);
          tctx.fillStyle = 'rgba(56, 46, 48, 0.20)';
          tctx.fill();
        });
        interRills.forEach(rl => {
          tctx.save(); tctx.translate(3, 8);
          traceFlaredRill(rl.pts, 22, 20, 20, rl.idx * 1.7, false);
          tctx.fillStyle = 'rgba(56, 46, 48, 0.16)';
          tctx.fill();
          tctx.restore();
        });
        // 第 4 池出流雪岸圆角槽（同色 `#dff0fb` 柔和融入冻湖雪岸裙，零凸角探入蓝冰！）
        traceFlaredRill(brookShorePts, 16, 10, 14, 5.2, false);
        tctx.fillStyle = '#dff0fb';
        tctx.fill();

        // -------------------------------------------------------------------
        // LAYER 2: Outline-First 统一外轮廓剪影（整座四级温泉共享一条外线，内部零交错黑线！）
        // -------------------------------------------------------------------
        tctx.fillStyle = '#5c463d';
        hotSpringTerraces.forEach((tp, idx) => {
          traceHotSpringPool(tctx, tp, idx, 1.155, 1.225, 0, 6, 0);
          tctx.fill();
        });
        interRills.forEach(rl => {
          traceFlaredRill(rl.pts, 20.5, 19, 19, rl.idx * 1.7, false);
          tctx.fill();
        });

        // -------------------------------------------------------------------
        // LAYER 3: 统一钙华外坝主色（先填四池外坝，再以两端柔渐隐色带无痕融合相邻钙华鞍！）
        // -------------------------------------------------------------------
        hotSpringTerraces.forEach((tp, idx) => {
          traceHotSpringPool(tctx, tp, idx, 1.13, 1.19, 0, 6, 0);
          tctx.fillStyle = tp.rimCol;
          tctx.fill();
        });
        interRills.forEach(rl => {
          const rgb0 = hexToRgb(rl.tp.rimCol);
          const rgb1 = hexToRgb(rl.nxt.rimCol);
          const gRim = tctx.createLinearGradient(rl.sx0, rl.sy0, rl.sx1, rl.sy1);
          gRim.addColorStop(0.00, `rgba(${rgb0}, 0)`);
          gRim.addColorStop(0.24, `rgba(${rgb0}, 1)`);
          gRim.addColorStop(0.76, `rgba(${rgb1}, 1)`);
          gRim.addColorStop(1.00, `rgba(${rgb1}, 0)`);
          traceFlaredRill(rl.pts, 18, 17, 17, rl.idx * 1.7, false);
          tctx.fillStyle = gRim;
          tctx.fill();
        });

        // -------------------------------------------------------------------
        // LAYER 4: 统一湿润亮色钙华内唇（同样无内描边、两端柔化融合！）
        // -------------------------------------------------------------------
        hotSpringTerraces.forEach((tp, idx) => {
          traceHotSpringPool(tctx, tp, idx, 1.06, 1.09, 0, 1.5, 0);
          tctx.fillStyle = tp.mineralCol;
          tctx.fill();
        });
        interRills.forEach(rl => {
          const rgb0 = hexToRgb(rl.tp.mineralCol);
          const rgb1 = hexToRgb(rl.nxt.mineralCol);
          const gMin = tctx.createLinearGradient(rl.sx0, rl.sy0, rl.sx1, rl.sy1);
          gMin.addColorStop(0.00, `rgba(${rgb0}, 0)`);
          gMin.addColorStop(0.24, `rgba(${rgb0}, 1)`);
          gMin.addColorStop(0.76, `rgba(${rgb1}, 1)`);
          gMin.addColorStop(1.00, `rgba(${rgb1}, 0)`);
          traceFlaredRill(rl.pts, 14.5, 15, 15, rl.idx * 1.7, false);
          tctx.fillStyle = gMin;
          tctx.fill();
        });

        // -------------------------------------------------------------------
        // LAYER 5: 统一深水体（无任何内部水框描边！4 池与 3 条宽润溢流渠连成一整片阶梯水域！）
        // -------------------------------------------------------------------
        hotSpringTerraces.forEach((tp, idx) => {
          traceHotSpringPool(tctx, tp, idx, 1.0, 1.0, 0, 0, 0);
          tctx.fillStyle = tp.waterDeep;
          tctx.fill();
        });
        interRills.forEach(rl => {
          const gDeep = tctx.createLinearGradient(rl.sx0, rl.sy0, rl.sx1, rl.sy1);
          gDeep.addColorStop(0.0, rl.tp.waterDeep);
          gDeep.addColorStop(1.0, rl.nxt.waterDeep);
          traceFlaredRill(rl.pts, 11.2, 16, 17, rl.idx * 1.7, false);
          tctx.fillStyle = gDeep;
          tctx.fill();
        });
        // 第 4 池弯曲融水溪深水层（上游段实色流至湖岸，由下方无截断连续河口无缝接力展宽入湖！）
        const brookLandPts = lakeBrookPts.slice(0, Math.max(4, Math.floor(lakeBrookPts.length * 0.72)));
        traceFlaredRill(brookLandPts, 10.5, 13, 2, 5.2, false);
        tctx.fillStyle = '#1d6b8a';
        tctx.fill();

        // -------------------------------------------------------------------
        // LAYER 6: 统一中层翡翠/松石水体（宽润一体合流，无平切线！）
        // -------------------------------------------------------------------
        interRills.forEach(rl => {
          const gMid = tctx.createLinearGradient(rl.sx0, rl.sy0, rl.sx1, rl.sy1);
          gMid.addColorStop(0.0, rl.tp.waterBot);
          gMid.addColorStop(1.0, rl.nxt.waterBot);
          traceFlaredRill(rl.pts, 7.6, 12, 13, rl.idx * 1.7, false);
          tctx.fillStyle = gMid;
          tctx.fill();
        });
        traceFlaredRill(brookLandPts, 7.2, 10, 1.5, 5.2, false);
        tctx.fillStyle = '#3ea4be';
        tctx.fill();
        hotSpringTerraces.forEach((tp, idx) => {
          traceHotSpringPool(tctx, tp, idx, 0.84, 0.82, -6, -3, 0.35);
          tctx.fillStyle = tp.waterBot;
          tctx.fill();
        });

        // -------------------------------------------------------------------
        // LAYER 7: 内层晶亮泉眼 + 柔和跌水波纹弧（去掉突兀白点贴块！）
        // -------------------------------------------------------------------
        hotSpringTerraces.forEach((tp, idx) => {
          tctx.save();
          traceHotSpringPool(tctx, tp, idx, 1.0, 1.0, 0, 0, 0);
          tctx.clip();
          traceHotSpringPool(tctx, tp, idx, 0.54, 0.52, -12, -5, 0.65);
          tctx.fillStyle = tp.waterTop;
          tctx.fill();
          tctx.fillStyle = 'rgba(20, 62, 72, 0.18)';
          tctx.beginPath();
          tctx.ellipse(tp.x + 6, tp.y - tp.ry + 11, tp.rx * 0.88, 16, -0.05, 0, Math.PI * 2);
          tctx.fill();
          tctx.restore();
        });

        interRills.forEach(rl => {
          const gTop = tctx.createLinearGradient(rl.sx0, rl.sy0, rl.sx1, rl.sy1);
          gTop.addColorStop(0.00, 'rgba(180, 248, 242, 0)');
          gTop.addColorStop(0.30, 'rgba(180, 248, 242, 0.72)');
          gTop.addColorStop(0.70, 'rgba(180, 248, 242, 0.72)');
          gTop.addColorStop(1.00, 'rgba(180, 248, 242, 0)');
          traceFlaredRill(rl.pts, 3.6, 0, 0, rl.idx * 1.7, true);
          tctx.fillStyle = gTop;
          tctx.fill();

          // 入下池处两道轻柔半透涟漪弧（自然轻盈，不显拼接感）
          const ne = rl.nxtEdge;
          tctx.save();
          tctx.strokeStyle = 'rgba(240, 255, 252, 0.64)';
          tctx.lineWidth = 1.8; tctx.lineCap = 'round';
          tctx.beginPath(); tctx.ellipse(ne.x, ne.y + 3, 12, 5.5, 0.25, 0.12 * Math.PI, 0.88 * Math.PI); tctx.stroke();
          tctx.strokeStyle = 'rgba(240, 255, 252, 0.36)';
          tctx.lineWidth = 1.4;
          tctx.beginPath(); tctx.ellipse(ne.x + 2, ne.y + 6, 20, 9.0, 0.25, 0.18 * Math.PI, 0.82 * Math.PI); tctx.stroke();
          tctx.restore();
        });

        // 精确取第 4 池溪道末端坐标与切线方向，实现 0 折角、0 缩腰的连续自然展宽入湖！
        const bLast = brookLandPts[brookLandPts.length - 1];
        const bPrev = brookLandPts[Math.max(0, brookLandPts.length - 4)];
        const bDir = Math.atan2(bLast.y - bPrev.y, bLast.x - bPrev.x);
        paintContinuousLakeMouth(tctx, {
          x: bLast.x + Math.cos(bDir) * 6, y: bLast.y + Math.sin(bDir) * 6, dir: bDir,
          upstreamLen: 44, fanLen: 114,
          neckDeep: 11.4, neckMid: 7.8, neckCore: 3.8,
          fanHalfDeep: 66, fanHalfMid: 50, fanHalfCore: 26,
          colDeep0: '#1d6b8a', colDeep1: '#449ac4',
          colMid0:  '#3ea4be', colMid1:  '#5caed6',
          colCore0: '#6edcd8', colCore1: '#80cee8',
          rgbPlume: '42, 152, 178', seed: 812
        });

        // 第 4 池弯曲融水溪中央柔和亮青水丝（顺势流进柔和冲击扇！）
        (function paintBrookCoreSeamless() {
          const gC = tctx.createLinearGradient(brookP0.x, brookP0.y, brookP1.x, brookP1.y);
          gC.addColorStop(0.00, 'rgba(164, 246, 248, 0)');
          gC.addColorStop(0.24, 'rgba(164, 246, 248, 0.78)');
          gC.addColorStop(0.72, 'rgba(196, 250, 252, 0.56)');
          gC.addColorStop(1.00, 'rgba(218, 252, 255, 0)');
          traceFlaredRill(lakeBrookPts, 3.8, 0, 0, 5.2, true);
          tctx.fillStyle = gC;
          tctx.fill();
        })();
      })();

      const lakeDeerPts = sampleQuadPath([[3180, 2280], [3280, 2210], [3370, 2150], [3445, 2095]]);
      for (let i = 1; i < lakeDeerPts.length; i += 2) {
        const p0 = lakeDeerPts[i - 1], p1 = lakeDeerPts[i];
        const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x) + Math.PI * 0.5;
        tctx.save(); tctx.translate(p1.x, p1.y); tctx.rotate(ang);
        tctx.fillStyle = 'rgba(118, 154, 198, 0.64)';
        tctx.beginPath(); tctx.ellipse(-3.5, 0, 2.5, 5, -0.15, 0, Math.PI * 2); tctx.ellipse(3.5, 0, 2.5, 5, 0.15, 0, Math.PI * 2); tctx.fill();
        tctx.restore();
      }

      tctx.restore();

      // =========================================================================
      // (c) 方案 A 精修：自然起伏的「天池一角」+ 柔和雪坡溢流口 + 无缝衔接 68 米长白冰瀑
      //     消除对称“酒杯柄”竖管感、硬剪刀边与浪唇两角暗缝，让天池湖水如真实火山口缺口般顺势溢流而下！
      // =========================================================================
      const wx = waterfall.x;
      const WF_LIP_Y = waterfall.topY; // 368

      // 1) 北崖顶沿曲线（两侧平稳承接高台雪岭，中央瀑布豁口精确锁在 WF_LIP_Y = 368）
      function cliffLipY(x) {
        const baseLip = northWallY(x) - 102;
        const gorgeLift = Math.exp(-Math.pow((x - wx) / 540, 2)) * 138;
        const gentleRim = Math.sin(x * 0.0042 + 1.1) * 12 + (fbm(x * 0.012, 4.1, 2) - 0.5) * 14;
        const mouthBlend = Math.exp(-Math.pow((x - wx) / 96, 2));
        const rawY = baseLip - gorgeLift + gentleRim;
        return rawY * (1 - mouthBlend) + WF_LIP_Y * mouthBlend;
      }

      // 2) 连续北崖底脚线（自然环抱跌水潭北岸）
      function cliffFootY(x) {
        const jag = (fbm(x * 0.016, 6.2, 2) - 0.5) * 10;
        return northWallY(x) + 18 + jag;
      }

      // 3) 自然低缓的「天池南岸环崖雪脊」（靠近出水口柔和前倾至 y ≈ 336，彻底缩短生硬细长竖管！）
      function upperRimBackY(x) {
        const lakeWindow = Math.exp(-Math.pow((x - wx) / 335, 2));
        const flankRise = Math.exp(-Math.pow((Math.abs(x - wx) - 435) / 285, 2)) * 54;
        const outerBase = 286 - flankRise + Math.sin(x * 0.0026 + 0.6) * 18 + (fbm(x * 0.009, 2.7, 2) - 0.5) * 16;
        // 越靠近中央出水口南岸自然微微向南低伏，且左右略带自然不对称（西岸略高微探、东岸略缓微阔）
        const asym = (x < wx ? -4.5 : 3.5) * Math.exp(-Math.pow((Math.abs(x - wx) - 140) / 120, 2));
        const spillSlope = Math.exp(-Math.pow((x - wx) / 165, 2)) * 22;
        const lakeSouthShore = 312 + spillSlope + asym + Math.pow((x - wx) / 340, 2) * 12 + (fbm(x * 0.016, 5.2, 2) - 0.5) * 8;
        return outerBase * (1 - lakeWindow) + lakeSouthShore * lakeWindow;
      }

      // --- Layer C0: 远景十六峰火山口环抱 + 宝石蓝「天池一角」圣湖 ---
      (function paintDistantTianchiGlimpse() {
        const xL = 0, xR = W;

        const craterPeaks = [
          [wx - 920, 212, 300],
          [wx - 580, 194, 270],
          [wx - 335, 152, 265],
          [wx - 120, 188, 225],
          [wx + 24,  196, 215],
          [wx + 175, 184, 225],
          [wx + 355, 148, 270],
          [wx + 610, 192, 275],
          [wx + 940, 210, 300]
        ];
        function sampleCraterPeakY(x) {
          let y = 300;
          for (let i = 0; i < craterPeaks.length; i++) {
            const [px, py, pw] = craterPeaks[i];
            const d = Math.abs(x - px) / pw;
            if (d < 1.32) {
              const u = 1 - d / 1.32;
              const h = (u * u * (3 - 2 * u)) * (300 - py);
              y = Math.min(y, 300 - h);
            }
          }
          const jag = (fbm(x * 0.011 + 1.4, 3.1, 3) - 0.5) * 20;
          return Math.max(132, y + jag);
        }

        function distantLakeNorthY(x) {
          const u = (x - wx) / 415;
          const bowl = 250 + Math.min(1.45, u * u) * 58;
          const bay = (fbm(x * 0.009 + 2.2, 4.7, 2) - 0.5) * 12;
          return bowl + bay;
        }

        function sampleInnerRockY(x) {
          // 东西两翼岩壁顺湖湾柔和收薄，自然隐入远山雪坡，消除硬露灰角
          const wingFade = Math.exp(-Math.pow((x - wx) / 360, 2));
          const hRock = 8 + wingFade * 16 + (fbm(x * 0.014 + 3.5, 6.2, 3) - 0.5) * 14 * wingFade;
          return distantLakeNorthY(x) - hRock;
        }

        // 0A) 远景十六峰雪山主体
        tctx.save();
        tctx.beginPath();
        tctx.moveTo(xL, 375);
        for (let x = xL; x <= xR; x += 18) tctx.lineTo(x, sampleCraterPeakY(x));
        tctx.lineTo(xR, 375);
        tctx.closePath();
        const pkG = tctx.createLinearGradient(0, 140, 0, 315);
        pkG.addColorStop(0.00, '#fffdf8');
        pkG.addColorStop(0.42, '#eef5fd');
        pkG.addColorStop(0.82, '#bad3ee');
        pkG.addColorStop(1.00, '#8ba9ce');
        tctx.fillStyle = pkG;
        tctx.fill();
        tctx.clip();

        craterPeaks.forEach(([px, py, pw]) => {
          const topY = sampleCraterPeakY(px);
          const shG = tctx.createLinearGradient(px, topY, px + pw * 0.85, topY + 150);
          shG.addColorStop(0.0, 'rgba(98, 132, 178, 0.44)');
          shG.addColorStop(0.6, 'rgba(76, 106, 152, 0.28)');
          shG.addColorStop(1.0, 'rgba(64, 90, 132, 0.08)');
          tctx.fillStyle = shG;
          tctx.beginPath();
          tctx.moveTo(px, topY);
          tctx.quadraticCurveTo(px + pw * 0.35, topY + 55, px + pw * 0.95, topY + 155);
          tctx.lineTo(px - pw * 0.10, topY + 160);
          tctx.quadraticCurveTo(px + pw * 0.06, topY + 65, px, topY);
          tctx.closePath();
          tctx.fill();
        });

        // 贴合湖湾的内圈火山凝灰岩山脚（柔和收尖隐入雪山）
        tctx.save();
        tctx.beginPath();
        tctx.moveTo(wx - 470, 375);
        for (let x = wx - 470; x <= wx + 470; x += 14) {
          tctx.lineTo(x, sampleInnerRockY(x));
        }
        tctx.lineTo(wx + 470, 375);
        tctx.closePath();
        const caldG = tctx.createLinearGradient(0, 224, 0, 302);
        caldG.addColorStop(0.00, '#96a2b8');
        caldG.addColorStop(0.45, '#6e768a');
        caldG.addColorStop(1.00, '#465570');
        tctx.fillStyle = caldG;
        tctx.fill();
        tctx.clip();

        tctx.beginPath();
        for (let x = wx - 470; x <= wx + 470; x += 14) {
          const y = sampleInnerRockY(x) - 4;
          if (x === wx - 470) tctx.moveTo(x, y); else tctx.lineTo(x, y);
        }
        for (let x = wx + 470; x >= wx - 470; x -= 14) {
          const snowDrop = 6 + fbm(x * 0.024, 3.2, 2) * 13;
          tctx.lineTo(x, sampleInnerRockY(x) + snowDrop);
        }
        tctx.closePath();
        tctx.fillStyle = 'rgba(234, 244, 254, 0.78)';
        tctx.fill();
        tctx.restore();

        tctx.restore(); // 退出远景十六峰裁切

        // 0B) 宝石蓝「天池一角」圣湖 + 自然加速溢流水色（顺势亮青过渡至瀑布 `#3da6d2`，零色阶断层！）
        tctx.save();
        tctx.beginPath();
        for (let x = wx - 460; x <= wx + 460; x += 12) {
          const y = distantLakeNorthY(x);
          if (x === wx - 460) tctx.moveTo(x, y); else tctx.lineTo(x, y);
        }
        tctx.lineTo(wx + 460, WF_LIP_Y + 20);
        tctx.lineTo(wx - 460, WF_LIP_Y + 20);
        tctx.closePath();

        const tcWaterG = tctx.createLinearGradient(0, 248, 0, WF_LIP_Y + 10);
        tcWaterG.addColorStop(0.00, '#18457e');
        tcWaterG.addColorStop(0.28, '#215da4');
        tcWaterG.addColorStop(0.56, '#2d7ec2');
        tcWaterG.addColorStop(0.80, '#3697ce');
        tcWaterG.addColorStop(1.00, '#3da6d2');
        tctx.fillStyle = tcWaterG;
        tctx.fill();
        tctx.clip();

        // 湖心柔和幽深宝石蓝暗涡
        fillSoftEllipseGradient(tctx, wx, 278, 255, 42, 0, [
          [0.00, 'rgba(12, 42, 92, 0.44)'],
          [0.60, 'rgba(20, 62, 122, 0.18)'],
          [1.00, 'rgba(20, 62, 122, 0)']
        ]);

        // 出水口前柔和扇形浅水加速亮青光晕（与主瀑布 `#80dbf7` 温柔衔接，取代生硬梯形水舌！）
        fillSoftEllipseGradient(tctx, wx, WF_LIP_Y - 10, 96, 42, 0, [
          [0.00, 'rgba(128, 219, 247, 0.88)'],
          [0.48, 'rgba(92, 196, 234, 0.44)'],
          [0.82, 'rgba(64, 168, 216, 0.14)'],
          [1.00, 'rgba(64, 168, 216, 0)']
        ]);

        // 北岸水脚柔和薄冰岚边
        tctx.beginPath();
        for (let x = wx - 440; x <= wx + 440; x += 14) {
          const y = distantLakeNorthY(x) - 2;
          if (x === wx - 440) tctx.moveTo(x, y); else tctx.lineTo(x, y);
        }
        for (let x = wx + 440; x >= wx - 440; x -= 14) {
          tctx.lineTo(x, distantLakeNorthY(x) + 6);
        }
        tctx.closePath();
        tctx.fillStyle = 'rgba(220, 242, 255, 0.40)';
        tctx.fill();

        // 天池湖面细腻水平水波纹
        tctx.strokeStyle = 'rgba(218, 245, 255, 0.28)';
        tctx.lineWidth = 1.3; tctx.lineCap = 'round';
        const lRng = seededRng(6099);
        for (let row = 0; row < 5; row++) {
          const ry = 258 + row * 11;
          const cnt = 5 - Math.floor(row / 3);
          for (let k = 0; k < cnt; k++) {
            const rx2 = wx - 195 + ((k + 0.35 + lRng() * 0.4) / cnt) * 390;
            const rLen = 18 + lRng() * 26;
            tctx.beginPath();
            tctx.moveTo(rx2 - rLen * 0.5, ry);
            tctx.quadraticCurveTo(rx2, ry - 1.2, rx2 + rLen * 0.5, ry);
            tctx.stroke();
          }
        }
        tctx.restore();
      })();

      // --- Layer C1: 完整连续的柱状玄武岩悬崖立面（从 cliffLipY - 4 垂落至 cliffFootY + 10） ---
      tctx.save();
      tctx.beginPath();
      for (let x = 0; x <= W; x += 14) {
        const y = cliffLipY(x) - 4;
        if (x === 0) tctx.moveTo(x, y); else tctx.lineTo(x, y);
      }
      for (let x = W; x >= 0; x -= 14) {
        tctx.lineTo(x, cliffFootY(x) + 10);
      }
      tctx.closePath();

      tctx.fillStyle = '#4c5b73';
      tctx.fill();
      tctx.clip();

      const cRng = seededRng(6019);
      let rx = -20;
      while (rx < W + 20) {
        const bw = 40 + cRng() * 44;
        const bx = Math.max(0, Math.min(W, rx + bw * 0.5));
        const ty = cliffLipY(bx) - 4;
        const by = cliffFootY(bx) + 22;
        const hSpan = Math.max(40, by - ty);
        const stepY = ty + hSpan * (0.38 + cRng() * 0.24);
        const tilt = (cRng() - 0.5) * 10;

        tctx.fillStyle = cRng() > 0.46 ? '#647590' : '#586882';
        tctx.beginPath();
        tctx.moveTo(rx, ty - 10);
        tctx.lineTo(rx + bw, ty - 10);
        tctx.lineTo(rx + bw + tilt, stepY);
        tctx.lineTo(rx + tilt, stepY + (cRng() - 0.5) * 8);
        tctx.closePath();
        tctx.fill();

        tctx.fillStyle = cRng() > 0.45 ? '#3b4860' : '#44526b';
        tctx.beginPath();
        tctx.moveTo(rx + tilt, stepY);
        tctx.lineTo(rx + bw + tilt, stepY + (cRng() - 0.5) * 6);
        tctx.lineTo(rx + bw + tilt * 0.3, by);
        tctx.lineTo(rx - tilt * 0.2, by);
        tctx.closePath();
        tctx.fill();

        tctx.strokeStyle = 'rgba(32, 40, 56, 0.40)';
        tctx.lineWidth = 1.8;
        tctx.beginPath();
        tctx.moveTo(rx, ty);
        tctx.lineTo(rx + tilt, stepY);
        tctx.lineTo(rx + tilt * 0.35, by);
        tctx.stroke();

        if (Math.abs(bx - wx) > 105 && cRng() > 0.52) {
          tctx.fillStyle = '#edf5fd';
          tctx.beginPath();
          tctx.moveTo(rx + 6 + tilt, stepY);
          tctx.quadraticCurveTo(bx + tilt, stepY - 4.5, rx + bw - 6 + tilt, stepY);
          tctx.quadraticCurveTo(bx + tilt, stepY + 3.5, rx + 6 + tilt, stepY);
          tctx.closePath();
          tctx.fill();
        }
        rx += bw * 0.88;
      }

      // 瀑布背后自然润湿的柔和暗岩水影
      fillSoftEllipseGradient(tctx, wx, 515, 118, 175, 0, [
        [0.00, 'rgba(22, 34, 54, 0.52)'],
        [0.62, 'rgba(28, 42, 66, 0.24)'],
        [1.00, 'rgba(28, 42, 66, 0)']
      ]);
      tctx.restore(); // 退出北崖裁切

      // --- Layer C1.2: 溢流口连续水体桥接层（叠在北崖顶沿之上、东西雪翼之下，彻底杜绝浪唇两角透出灰黑岩缝！） ---
      tctx.save();
      tctx.beginPath();
      tctx.moveTo(wx - 155, 310);
      tctx.lineTo(wx + 155, 310);
      tctx.lineTo(wx + 45.5, WF_LIP_Y + 10);
      tctx.lineTo(wx - 45.5, WF_LIP_Y + 10);
      tctx.closePath();
      const throatG = tctx.createLinearGradient(0, 248, 0, WF_LIP_Y + 10);
      throatG.addColorStop(0.00, '#18457e');
      throatG.addColorStop(0.28, '#215da4');
      throatG.addColorStop(0.56, '#2d7ec2');
      throatG.addColorStop(0.80, '#3697ce');
      throatG.addColorStop(1.00, '#3da6d2');
      tctx.fillStyle = throatG;
      tctx.fill();
      tctx.clip();
      // 溢流口浅水加速亮青光晕（与主瀑布 `#80dbf7` 无缝衔接）
      fillSoftEllipseGradient(tctx, wx, WF_LIP_Y - 6, 86, 40, 0, [
        [0.00, 'rgba(128, 219, 247, 0.90)'],
        [0.50, 'rgba(92, 196, 234, 0.44)'],
        [0.85, 'rgba(64, 168, 216, 0.14)'],
        [1.00, 'rgba(64, 168, 216, 0)']
      ]);
      tctx.restore();

      // --- Layer C1.5: 非对称柔和雪坡环崖 + 2.5D 立体冰蓝湿雪岸缘（彻底消除对称“酒杯柄”与剪纸硬边！） ---
      const mouthHalf = 46;
      function snowLipBottomY(x, isShadow) {
        const dFromMouth = Math.max(0, Math.abs(x - wx) - mouthHalf);
        const taper = Math.min(1, dFromMouth / 38);
        const baseDip = isShadow ? 20 : 12;
        const wave = fbm(x * 0.022, 3.8, 2) * (isShadow ? 14 : 11);
        return cliffLipY(x) + 4 + (baseDip + wave) * (0.28 + 0.72 * taper);
      }

      // 用非对称长舒展曲线描绘东西环崖雪岸（西岸宽缓长坡、东岸微收折湾，并带立体湿冰岸坡偏移！）
      function traceRimWing(isLeft, isShadow, shorePad = 0) {
        tctx.beginPath();
        if (isLeft) {
          const xCurveStart = wx - 178;
          for (let x = 0; x <= xCurveStart; x += 14) {
            const y = upperRimBackY(x) - shorePad * 0.45;
            if (x === 0) tctx.moveTo(x, y); else tctx.lineTo(x, y);
          }
          const yC0 = upperRimBackY(xCurveStart) - shorePad * 0.45;
          const xMouth = wx - mouthHalf + shorePad * 0.55;
          // 舒展非对称 S 缓坡入瀑口（西岸带微凸小雪岬再轻折入水，完全打破镜像对称！）
          tctx.bezierCurveTo(
            wx - 102 + shorePad * 0.4, yC0 + 10,
            xMouth - 18, WF_LIP_Y - 14,
            xMouth, WF_LIP_Y + 5
          );
          for (let x = xMouth; x >= 0; x -= 8) {
            tctx.lineTo(x, snowLipBottomY(x, isShadow));
          }
        } else {
          const xCurveStart = wx + 158;
          const xMouth = wx + mouthHalf - shorePad * 0.55;
          const yC0 = upperRimBackY(xCurveStart) - shorePad * 0.45;
          tctx.moveTo(xMouth, WF_LIP_Y + 5);
          // 东岸弧度略阔略缓，与西岸形成自然错落的山谷隘口！
          tctx.bezierCurveTo(
            xMouth + 14, WF_LIP_Y - 18,
            wx + 92 - shorePad * 0.4, yC0 + 14,
            xCurveStart, yC0
          );
          for (let x = xCurveStart; x <= W; x += 14) {
            tctx.lineTo(x, upperRimBackY(x) - shorePad * 0.45);
          }
          for (let x = W; x >= xMouth; x -= 8) {
            tctx.lineTo(x, snowLipBottomY(x, isShadow));
          }
        }
        tctx.closePath();
      }

      [true, false].forEach(isLeft => {
        // 1) 紧贴水边的淡冰蓝湿雪岸裙（2.5D 岸坡厚度，柔和过渡天池水色与白雪，零硬剪纸边！）
        tctx.save();
        traceRimWing(isLeft, true, 9);
        tctx.fillStyle = 'rgba(182, 222, 246, 0.78)';
        tctx.fill();
        tctx.restore();

        // 2) 下层冰蓝雪檐背阴厚唇
        tctx.save();
        traceRimWing(isLeft, true, 0);
        tctx.fillStyle = '#c8dff4';
        tctx.fill();
        tctx.restore();

        // 3) 主体暖白环崖雪台 + 奶油厚雪檐
        tctx.save();
        traceRimWing(isLeft, false, 0);
        const rimG = tctx.createLinearGradient(0, 265, 0, 395);
        rimG.addColorStop(0.00, '#eaf3fc');
        rimG.addColorStop(0.45, '#f6f9fd');
        rimG.addColorStop(1.00, '#fcfaf4');
        tctx.fillStyle = rimG;
        tctx.fill();
        tctx.clip();

        // 环崖雪坡微光起伏
        const pRng = seededRng(isLeft ? 6111 : 6123);
        for (let i = 0; i < 12; i++) {
          const px = isLeft ? (wx - 125 - i * 165) : (wx + 125 + i * 165);
          const py = 320 + (pRng() - 0.5) * 42;
          fillSoftEllipseGradient(tctx, px, py, 145, 24, -0.05, [
            [0.0, i % 2 === 0 ? 'rgba(182, 208, 236, 0.30)' : 'rgba(255, 253, 248, 0.55)'],
            [1.0, 'rgba(182, 208, 236, 0)']
          ]);
        }

        // 外翼雪坡远景小雪松
        const wingPines = isLeft
          ? [[wx - 365, 316, 0.52], [wx - 430, 304, 0.46], [wx - 510, 318, 0.54]]
          : [[wx + 375, 314, 0.52], [wx + 445, 306, 0.48], [wx + 525, 320, 0.56]];
        wingPines.forEach(([tx, ty, sc]) => {
          tctx.save();
          tctx.fillStyle = 'rgba(154, 182, 212, 0.34)';
          tctx.beginPath(); tctx.ellipse(tx + 10 * sc, ty + 2, 16 * sc, 4.5 * sc, 0, 0, Math.PI * 2); tctx.fill();
          const h = 40 * sc, w2 = 15 * sc;
          tctx.fillStyle = '#5c847c';
          tctx.beginPath(); tctx.moveTo(tx, ty - h); tctx.lineTo(tx + w2, ty); tctx.lineTo(tx - w2, ty); tctx.closePath(); tctx.fill();
          tctx.fillStyle = '#f2f8fe';
          tctx.beginPath();
          tctx.moveTo(tx, ty - h);
          tctx.lineTo(tx + w2 * 0.58, ty - h * 0.44);
          tctx.quadraticCurveTo(tx, ty - h * 0.36, tx - w2 * 0.58, ty - h * 0.44);
          tctx.closePath(); tctx.fill();
          tctx.restore();
        });
        tctx.restore();
      });



      // 崖脚干净手绘波浪雪坡衔接（紧贴 cliffFootY(x)，无缝托住岩脚！）
      [[0, W]].forEach(([sx0, sx1]) => {
        tctx.save();
        tctx.beginPath();
        for (let x = sx0; x <= sx1; x += 16) {
          const y = cliffFootY(x) - 2;
          if (x === sx0) tctx.moveTo(x, y); else tctx.lineTo(x, y);
        }
        for (let x = sx1; x >= sx0; x -= 16) {
          const wave = 14 + Math.sin(x * 0.032) * 4;
          tctx.lineTo(x, cliffFootY(x) + wave);
        }
        tctx.closePath();
        tctx.fillStyle = '#dceaf7';
        tctx.fill();

        tctx.beginPath();
        for (let x = sx0; x <= sx1; x += 16) {
          const wave = 8 + Math.sin(x * 0.032) * 3.5;
          if (x === sx0) tctx.moveTo(x, cliffFootY(x) + wave); else tctx.lineTo(x, cliffFootY(x) + wave);
        }
        for (let x = sx1; x >= sx0; x -= 16) {
          tctx.lineTo(x, cliffFootY(x) + 34);
        }
        tctx.closePath();
        tctx.fillStyle = '#f5f8fc';
        tctx.fill();
        tctx.restore();
      });

      // --- Layer C2: 同色阶一体化「冰瀑跌水潭 + 泄流山溪 -> 冻湖无痕入冰口」 ---
      tctx.save();
      const pp = plungePool;
      const wfStart = waterfallOutflowPts[0], wfEnd = waterfallOutflowPts[waterfallOutflowPts.length - 1];
      // 上游溪道直达河口 (y = 1422) 保持 100% 实色，随即由下方无截断连续河口冲击扇 1:1 接力跨岸展宽！
      const makeWfLakeFade = (cMid) => `rgb(${cMid})`;
      const makeWfShoreFade = (cMid) => {
        const lg = tctx.createLinearGradient(wfStart.x, 1370, wfEnd.x, 1434);
        lg.addColorStop(0.00, `rgba(${cMid}, 1.0)`);
        lg.addColorStop(0.68, `rgba(${cMid}, 1.0)`);
        lg.addColorStop(1.00, `rgba(${cMid}, 0)`);
        return lg;
      };
      const traceWfCreek = () => {
        tctx.beginPath();
        waterfallOutflowPts.forEach((p, i) => { if (i === 0) tctx.moveTo(p.x, p.y); else tctx.lineTo(p.x, p.y); });
      };
      const fillFilletMouth = (halfTop, halfBot, yTop, yBot, col) => {
        const yCtrl = yTop + (yBot - yTop) * 0.24;
        tctx.fillStyle = col;
        tctx.beginPath();
        tctx.moveTo(pp.x - halfTop, yTop - 10);
        tctx.lineTo(pp.x + halfTop, yTop - 10);
        tctx.lineTo(pp.x + halfTop, yTop);
        tctx.quadraticCurveTo(pp.x + halfBot + 2, yCtrl, pp.x + halfBot + 2, yBot);
        tctx.lineTo(pp.x - halfBot + 2, yBot);
        tctx.quadraticCurveTo(pp.x - halfBot + 2, yCtrl, pp.x - halfTop, yTop);
        tctx.closePath();
        tctx.fill();
      };
      // 入湖口内凹雪岸圆角喇叭（把竖直溪岸平滑弯折融入冻湖水平雪岸 `#dff0fb`，零直角硬切！）
      const fillLakeMouthFillet = (cx, yShore, halfNeck, halfFlare, hSpan, col) => {
        tctx.fillStyle = col;
        tctx.beginPath();
        tctx.moveTo(cx - halfNeck, yShore - hSpan);
        tctx.lineTo(cx + halfNeck, yShore - hSpan);
        tctx.quadraticCurveTo(cx + halfNeck, yShore - 4, cx + halfFlare, yShore + 6);
        tctx.lineTo(cx - halfFlare, yShore + 6);
        tctx.quadraticCurveTo(cx - halfNeck, yShore - 4, cx - halfNeck, yShore - hSpan);
        tctx.closePath();
        tctx.fill();
      };



      // Tier 0: 外缘淡冰蓝雪岸（精确止步于冻湖雪岸裙 `#dff0fb` 并用内凹圆角丝滑融接！）
      tracePlungeBasin(tctx, pp.x, pp.y + 3, pp.rx + 18, pp.ry + 12, 0.0);
      tctx.fillStyle = '#dff0fb';
      tctx.fill();
      fillFilletMouth(68, 27, 760, 818, '#dff0fb');
      fillLakeMouthFillet(2145, 1422, 27, 62, 42, '#dff0fb');
      tctx.save();
      tctx.lineCap = 'round'; tctx.lineJoin = 'round';
      traceWfCreek();
      tctx.strokeStyle = makeWfShoreFade('223, 240, 251');
      tctx.lineWidth = 54; tctx.stroke();
      tctx.restore();

      // Tier 1: 外圈深靛蓝水体（入湖口平滑喇叭微张并柔和透明融进冻湖！）
      tracePlungeBasin(tctx, pp.x, pp.y, pp.rx, pp.ry, 0.0);
      tctx.fillStyle = '#1e6492';
      tctx.fill();
      tctx.strokeStyle = 'rgba(42, 92, 128, 0.44)';
      tctx.lineWidth = 2.2;
      tctx.stroke();
      fillFilletMouth(54, 21, 746, 814, '#1e6492');
      tctx.save();
      tctx.lineCap = 'round'; tctx.lineJoin = 'round';
      traceWfCreek();
      tctx.strokeStyle = makeWfLakeFade('30, 100, 146');
      tctx.lineWidth = 42; tctx.stroke();
      tctx.restore();

      // Tier 2: 中层宝石蔚蓝水色（越过湖沿自然渐淡，和 `#5ea9d8` 湖冰天衣无缝！）
      tracePlungeBasin(tctx, pp.x - 6, pp.y - 3, pp.rx * 0.84, pp.ry * 0.81, 0.30);
      tctx.fillStyle = '#2f88b8';
      tctx.fill();
      fillFilletMouth(42, 17, 732, 810, '#2f88b8');
      tctx.save();
      tctx.lineCap = 'round'; tctx.lineJoin = 'round';
      traceWfCreek();
      tctx.strokeStyle = makeWfLakeFade('47, 136, 184');
      tctx.lineWidth = 34; tctx.stroke();
      tctx.restore();

      // Tier 3: 内层清亮松石青核心
      tracePlungeBasin(tctx, pp.x - 4, pp.y - 9, pp.rx * 0.58, pp.ry * 0.54, 0.55);
      tctx.fillStyle = '#52b8dc';
      tctx.fill();
      fillFilletMouth(26, 10, 710, 808, '#52b8dc');
      tctx.save();
      tctx.lineCap = 'round'; tctx.lineJoin = 'round';
      traceWfCreek();
      tctx.strokeStyle = makeWfLakeFade('82, 184, 220');
      tctx.lineWidth = 20; tctx.stroke();
      tctx.restore();

      // 北岸山崖投射在潭北水面的柔和暗青影
      tctx.save();
      tracePlungeBasin(tctx, pp.x, pp.y, pp.rx, pp.ry, 0.0);
      tctx.clip();
      tctx.fillStyle = 'rgba(20, 52, 84, 0.34)';
      tctx.beginPath();
      tctx.ellipse(pp.x + 8, pp.y - pp.ry + 12, pp.rx * 0.96, 26, -0.04, 0, Math.PI * 2);
      tctx.fill();
      tctx.restore();

      // Tier 4: 溪心柔细雪白水流丝 + 入湖口极轻薄冰雾光带（表现水流滑入透明湖冰之下！）
      tctx.save();
      tctx.lineCap = 'round'; tctx.lineJoin = 'round';
      traceWfCreek();
      const whiteFlowG = tctx.createLinearGradient(wfStart.x, wfStart.y, wfEnd.x, 1420);
      whiteFlowG.addColorStop(0.00, 'rgba(236, 252, 255, 0)');
      whiteFlowG.addColorStop(0.14, 'rgba(236, 252, 255, 0.64)');
      whiteFlowG.addColorStop(0.84, 'rgba(236, 252, 255, 0.54)');
      whiteFlowG.addColorStop(1.00, 'rgba(236, 252, 255, 0)');
      tctx.strokeStyle = whiteFlowG;
      tctx.lineWidth = 5.5;
      tctx.stroke();

      tctx.restore();

      // 瀑布溪入冻湖「无截断连续河口 → 柔和冲击扇」（精准对齐溪道末端切线与三色阶宽度，零接缝跨岸展宽！）
      const wfP1 = waterfallOutflowPts[waterfallOutflowPts.length - 1];
      const wfP0 = waterfallOutflowPts[Math.max(0, waterfallOutflowPts.length - 4)];
      const wfDir = Math.atan2(wfP1.y - wfP0.y, wfP1.x - wfP0.x);
      paintContinuousLakeMouth(tctx, {
        x: wfP1.x, y: wfP1.y + 6, dir: wfDir,
        upstreamLen: 56, fanLen: 128,
        neckDeep: 21, neckMid: 17, neckCore: 10,
        fanHalfDeep: 88, fanHalfMid: 70, fanHalfCore: 38,
        colDeep0: '#1e6492', colDeep1: '#4295c8',
        colMid0:  '#2f88b8', colMid1:  '#5ea9d8',
        colCore0: '#52b8dc', colCore1: '#84cceb',
        rgbPlume: '34, 114, 168', seed: 731
      });

      tctx.restore();

      // --- Layer C4: 山口木阶与观瀑原木桥（叠在溪流之上！） ---
      stairFlights.forEach(fl => paintStairFlight(tctx, fl));

      // 南侧云海绝壁（水彩无描边版）
      paintWatercolorCliffWall(tctx, 0, W, southCliffY, 138, 619, true, { warmVolcanic: false });

      // 全图柔和冷压水彩宣纸纤维肌理叠加（与 ④ 幕天池完全统一！）
      tctx.save();
      tctx.globalCompositeOperation = 'multiply';
      tctx.globalAlpha = 0.08;
      const paperPat = tctx.createPattern(getWatercolorPaperCanvas(), 'repeat');
      if (paperPat) {
        tctx.fillStyle = paperPat;
        tctx.fillRect(0, 0, W, H);
      }
      tctx.restore();

      return c;
    }

    function buildLayout() {
      const rng = seededRng(14049);
      const trees = [];
      const floorPatches = [];
      const groundProps = [];

      const reserved = [
        { x: 560,  y: 2420, r: 165 },
        { x: 3640, y: 770,  r: 165 },
        { x: 2100, y: 690,  r: 310 },
        { x: 2112, y: 898,  r: 175 },
        { x: 2115, y: 1150, r: 155 },
        { x: 1090, y: 890,  r: 175 },
        { x: 1295, y: 1030, r: 185 },
        { x: 1475, y: 1195, r: 195 },
        { x: 1630, y: 1365, r: 185 },
        { x: 3450, y: 2090, r: 135 },
        { x: 2740, y: 920,  r: 135 },
        { x: 1830, y: 600,  r: 115 },
        { x: 1755, y: 1095, r: 84  },
        { x: 2860, y: 1275, r: 84  },
        { x: 3145, y: 935,  r: 84  },
        { x: 2340, y: 1020, r: 96  }  // 观瀑东坡野外篝火石灶
      ];
      const nearRes = (x, y) => reserved.some(s => Math.hypot(x - s.x, y - s.y) < s.r);

      // 彻底移除插在北侧竖直岩壁上的悬空后排树：所有雾凇、红松与白桦仅生长在雪地台面上！

      const rimeAnchors = [
        [1730, 680], [2475, 695], [1615, 965], [910, 995],
        [1110, 1235], [1295, 1385], [2380, 1085], [2540, 1280]
      ];
      rimeAnchors.forEach(([rx, ry], idx) => {
        if (isWalkableGround(rx, ry) && distTrail(rx, ry) > 74) {
          trees.push({
            kind: 'rimeTree', variant: idx % 2, x: rx, y: ry,
            scale: 0.90 + (idx % 3) * 0.08, flip: idx % 2 === 0 ? 1 : -1,
            castOblique: true, collideR: 15, foregroundFade: true
          });
        }
      });

      const interior = [];
      for (let gy = 560; gy <= 2660; gy += 150) {
        for (let gx = 250; gx <= W - 250; gx += 162) {
          const x = gx + (rng() - 0.5) * 80;
          const y = gy + (rng() - 0.5) * 68;
          if (!isWalkableGround(x, y) || y < northWallY(x) + 64 || y > southCliffY(x) - 48) continue;
          const ldx = (x - frozenLake.x) / (frozenLake.rx + 66);
          const ldy = (y - frozenLake.y) / (frozenLake.ry + 52);
          if (ldx * ldx + ldy * ldy < 1.0) continue;
          if (isInStairCorridor(x, y, stairFlights, 32)) continue;
          if (nearRes(x, y) || distTrail(x, y) < 88) continue;
          if (rng() > 0.66) continue;
          if (interior.some(t => Math.hypot(x - t.x, y - t.y) < 132)) continue;

          const nearMist = Math.hypot(x - 1500, y - 1100) < 560 || Math.hypot(x - 2100, y - 750) < 520;
          const roll = rng();
          const kind = nearMist && roll < 0.54 ? 'rimeTree'
                     : (roll < 0.22 ? 'beautyPine'
                     : (roll < 0.44 ? 'birch'
                     : (roll < 0.68 ? 'pine'
                     : (roll < 0.86 ? 'basaltScree' : 'seedling'))));
          const tObj = {
            kind, variant: Math.floor(rng() * 3),
            x, y,
            scale: kind === 'seedling' ? (0.78 + rng() * 0.2) : (0.86 + rng() * 0.25),
            flip: rng() > 0.5 ? 1 : -1,
            castOblique: true,
            collideR: kind === 'basaltScree' ? 24 : 15,
            foregroundFade: kind !== 'seedling' && kind !== 'basaltScree'
          };
          interior.push(tObj);
          trees.push(tObj);
          floorPatches.push({ type: 'pine', x, y: y + 8, rx: 102 + rng() * 38, ry: 58 + rng() * 22 });

          if (rng() < 0.40) {
            const ox = x - 40 + (rng() - 0.5) * 28;
            const oy = y + 18 + rng() * 20;
            const odx = (ox - frozenLake.x) / (frozenLake.rx + 42);
            const ody = (oy - frozenLake.y) / (frozenLake.ry + 32);
            if (isWalkableGround(ox, oy) && (odx * odx + ody * ody >= 1.0) && !isInStairCorridor(ox, oy, stairFlights, 22) && distTrail(ox, oy) > 66 && !nearRes(ox, oy)) {
              groundProps.push({
                kind: rng() < 0.55 ? 'stoneGrass' : 'bush',
                x: ox, y: oy, scale: 0.80 + rng() * 0.20, flip: rng() > 0.5 ? 1 : -1
              });
            }
          }
        }
      }
      return { trees, floorPatches, groundProps };
    }

    return {
      id: 'lake',
      name: '长白冰瀑温泉谷',
      width: W,
      height: H,
      defaultSpawn: { x: 720, y: 2390 },
      fromValleySpawn: { x: 720, y: 2390 },
      fromCanyonSpawn: { x: 3465, y: 860 },
      fromSummitSpawn: { x: 3465, y: 860 },
      northWallY,
      southCliffY,
      isWalkableGround,
      resolveMidCliffCollision,
      getElevation,
      getDisplayAltitudeMeters,
      getWindExposure,
      distTrail,
      stairFlights,
      gatePosts,
      waterfall,
      plungePool,
      samplePlungeBasinFactor,
      waterfallOutflowPts,
      springOutflowPts,
      lakeInflowFans,
      rainbowSpot: { x: 2324, y: 696 },
      hotSpringTerraces,
      sampleHotSpringFactor,
      hotSpring,
      frozenLake,
      isOnIce,
      thinIceZones,
      frozenBoatPos: { x: 1745, y: 1920 },
      passPortals: [
        { x: 560,  y: 2420, r: 102, direction: 'down', targetScene: 'valley', spawnKey: 'fromLakeSpawn', crossingText: '顺悬崖木栈 · 回山脚红松木屋谷' },
        { x: 3640, y: 770,  r: 102, direction: 'up',   targetScene: 'canyon', spawnKey: 'fromLakeSpawn', crossingText: '攀熔岩栈道 · 进岳桦熔岩大峡谷' }
      ],
      passPortal: { x: 3640, y: 770, r: 102, direction: 'up', targetScene: 'canyon', spawnKey: 'fromLakeSpawn', crossingText: '攀熔岩栈道 · 进岳桦熔岩大峡谷' },
      treasures: [
        { id: 'lakeBoatFish',        x: 1890, y: 2005, kind: 'icefish', deepLake: true, discovered: true,  harvested: false, glintPhase: 0.7 },
        { id: 'lakeEastFish',        x: 2900, y: 1785, kind: 'icefish', deepLake: true, discovered: true,  harvested: false, glintPhase: 2.2 },
        { id: 'lakeThinIceJade',     x: 2560, y: 1900, kind: 'relic',   discovered: true,  harvested: false, glintPhase: 1.8 },
        { id: 'lakeHotSpringSulfur', x: 1210, y: 920,  kind: 'sulfur',  discovered: true,  harvested: false, glintPhase: 2.6 },
        { id: 'lakeSpringSulfurW',   x: 1410, y: 1320, kind: 'sulfur',  discovered: true,  harvested: false, glintPhase: 4.1 },
        { id: 'lakeBoatAntique',     x: 1610, y: 1875, kind: 'antique', discovered: false, harvested: false, glintPhase: 3.5 },
        { id: 'lakeShoreAntler',     x: 3450, y: 2090, kind: 'antler',  discovered: false, harvested: false, glintPhase: 4.3 },
        { id: 'lakeNorthGinseng',    x: 2740, y: 920,  kind: 'ginseng', discovered: false, harvested: false, glintPhase: 1.1 },
        { id: 'lakeRainbowJade',     x: 2324, y: 696,  kind: 'relic',   rainbowOnly: true, discovered: false, harvested: false, glintPhase: 1.4 }
      ],
      createBackdropCanvas,
      createTerrainCanvas,
      buildLayout
    };
  }


  // ==================================================================
  // 第三幕全新：岳桦林与锦江熔岩大峡谷 ('canyon', 4200×3000, 海拔 1,850m – 2,180m)
  // 原型灵感：锦江大峡谷火山浮石柱林 + 岳桦林带 + 高山苔原牛皮杜鹃 + 跨裂谷悬空木栈桥 + 狭管强横风！
  // ==================================================================
  function buildCanyonScene() {
    const W = 4200, H = 3000;

    function northWallY(x) {
      return 415 + Math.sin(x * 0.0020 + 0.5) * 52 + Math.cos(x * 0.0044) * 20 - (x > 3150 ? (x - 3150) * 0.055 : 0);
    }
    function southCliffY(x) {
      return 2580 - Math.sin(x * 0.0018 + 0.3) * 66 + Math.cos(x * 0.0040) * 24;
    }

    // 中段火山熔岩裂谷带（x ∈ [1320, 2880]，正中 x ∈ [2020, 2180] 架设 90° 正交悬空木栈桥通行！）
    const RIFT_X0 = 1320;
    const RIFT_X1 = 2880;
    const RIFT_H = 152;
    const BRIDGE_X0 = 2020;
    const BRIDGE_X1 = 2180;

    function riftY(x) {
      return 1495 + Math.sin((x - 1320) * 0.0028) * 78 + Math.cos(x * 0.0062) * 16;
    }

    function isInLavaRiftBand(x, y, padX = 0, padY = 0) {
      if (x < RIFT_X0 - padX || x > RIFT_X1 + padX) return false;
      if (x >= BRIDGE_X0 + 14 && x <= BRIDGE_X1 - 14) return false;
      if (NS.Ecology && NS.Ecology.isUnlocked('canyonEastBridge') && x >= 2604 && x <= 2676) return false;
      const topY = riftY(x) - 8 - padY;
      const botY = riftY(x) + RIFT_H + 10 + padY;
      return y > topY && y < botY;
    }

    function isWalkableGround(x, y) {
      if (x < 205 || x > W - 205) return false;
      if (y < northWallY(x) + 16 || y > southCliffY(x) - 14) return false;
      if (isInLavaRiftBand(x, y, 0, 0)) return false;
      return true;
    }

    function resolveMidCliffCollision(nx, ny, radius = 14) {
      if (!isInLavaRiftBand(nx, ny, radius, radius)) return [nx, ny];
      const topEdge = riftY(nx) - 8 - radius;
      const botEdge = riftY(nx) + RIFT_H + 10 + radius;
      const dTop = Math.abs(ny - topEdge);
      const dBot = Math.abs(botEdge - ny);
      // 距离外侧端头或桥口更近时自然顺滑引导
      const candidates = [
        { d: dTop, x: nx, y: topEdge },
        { d: dBot, x: nx, y: botEdge }
      ];
      if (nx < BRIDGE_X0 + 40) {
        candidates.push({ d: Math.abs(nx - (RIFT_X0 - radius)), x: RIFT_X0 - radius, y: ny });
        candidates.push({ d: Math.abs((BRIDGE_X0 + 18) - nx), x: BRIDGE_X0 + 18, y: ny });
      } else {
        candidates.push({ d: Math.abs(nx - (BRIDGE_X1 - 18)), x: BRIDGE_X1 - 18, y: ny });
        candidates.push({ d: Math.abs((RIFT_X1 + radius) - nx), x: RIFT_X1 + radius, y: ny });
      }
      candidates.sort((a, b) => a.d - b.d);
      return [candidates[0].x, candidates[0].y];
    }

    // S 形盘山熔岩峡谷主道（经由中央跨裂谷木栈桥）+ 西/东双绕行浮石走廊
    const mainCanyonSpline = buildArcChute('cMain', '峡谷栈桥主道', [
      [560, 2240], [1080, 2110], [1640, 1980], [2085, 1810], [2100, 1595],
      [2115, 1345], [2560, 1170], [3160, 935], [3640, 690]
    ]);
    const westBypassSpline = buildArcChute('cWest', '西岳桦绕行道', [
      [1080, 2110], [990, 1560], [1180, 1140], [1560, 1080], [2115, 1345]
    ]);
    const eastBypassSpline = buildArcChute('cEast', '东浮石绕行道', [
      [2085, 1810], [2980, 1860], [3260, 1460], [3160, 935]
    ]);
    // 专门用于跨裂谷木栈桥的垂直正交短样条（确保桥板严格水平跨过裂谷！）
    const bridgeCenterY = riftY(2100);
    const bridgeSpline = buildArcChute('cBridge', '锦江裂谷悬桥', [
      [2100, bridgeCenterY + RIFT_H + 42],
      [2100, bridgeCenterY + RIFT_H * 0.5],
      [2100, bridgeCenterY - 42]
    ]);

    // 规则约束阶梯与悬空木栈桥（全部严格 90.00° 正交！）
    const swPassStairs = buildStairFlight(mainCanyonSpline, 26, 174, 26, 84, 11, 'log');
    const nePassStairs = buildStairFlight(mainCanyonSpline, mainCanyonSpline.totalLen - 185, mainCanyonSpline.totalLen - 28, 26, 84, 11, 'log');
    const canyonBridgeFlight = buildStairFlight(bridgeSpline, 14, bridgeSpline.totalLen - 14, 22, 112, 12, 'bridge');
    const expressChute = buildArcChute('canyonToLake', '峡谷速降雪槽', [
      [965, 2245], [820, 2325], [685, 2395], [565, 2450]
    ]);
    const stairFlights = [swPassStairs, nePassStairs, canyonBridgeFlight];

    const gatePosts = computeFlankingPosts(mainCanyonSpline, 18, 64)
      .concat(computeFlankingPosts(mainCanyonSpline, mainCanyonSpline.totalLen - 18, 64))
      .concat(computeFlankingPosts(bridgeSpline, 16, 70))
      .concat(computeFlankingPosts(bridgeSpline, bridgeSpline.totalLen - 16, 70));

    const allTrailPts = mainCanyonSpline.pts.concat(westBypassSpline.pts, eastBypassSpline.pts, bridgeSpline.pts);
    function distTrail(x, y) {
      let best = 99999;
      for (let i = 0; i < allTrailPts.length; i++) {
        const d = Math.hypot(x - allTrailPts[i].x, y - allTrailPts[i].y);
        if (d < best) best = d;
      }
      return best;
    }

    // 峡谷狭管强横风带（风速增益，促使玩家利用巨型火山浮石柱背风面推进！）
    const venturiZones = [
      { x: 2560, y: 1170, rx: 340, ry: 185, boost: 1.52 },
      { x: 1640, y: 1980, rx: 300, ry: 175, boost: 1.44 }
    ];

    // 峡谷风蚀露岩黑曜岩矿带
    const WIND_SCOURED_ZONES = [
      { x: 2595, y: 1120, rx: 195, ry: 108 },
      { x: 3290, y: 1040, rx: 175, ry: 98  },
      { x: 1710, y: 1935, rx: 165, ry: 94  }
    ];

    // 峡谷背风暖石岩穴（天然避风回暖歇脚点）
    const alcovePos = { x: 1460, y: 1095 };

    function getElevation(x, y) {
      const span = Math.max(400, southCliffY(x) - northWallY(x));
      const northP = Math.max(0, Math.min(1, (southCliffY(x) - y) / span));
      const eastLift = Math.max(0, (x - 1600) / 2600) * 16;
      return Math.max(58, Math.min(92, 60 + northP * 18 + eastLift));
    }

    function getDisplayAltitudeMeters(x, y) {
      return Math.round(1450 + getElevation(x, y) * 7.6);
    }

    function getWindExposure(x, y) {
      let exp = 0.48;
      if (Math.hypot(x - alcovePos.x, y - alcovePos.y) < 190) return 0.08;
      for (let i = 0; i < WIND_SCOURED_ZONES.length; i++) {
        const z = WIND_SCOURED_ZONES[i];
        const d = Math.hypot((x - z.x) / z.rx, (y - z.y) / z.ry);
        if (d < 1.0) exp = Math.max(exp, 0.72 + (1 - d) * 0.28);
      }
      for (let i = 0; i < venturiZones.length; i++) {
        const vz = venturiZones[i];
        const d = Math.hypot((x - vz.x) / vz.rx, (y - vz.y) / vz.ry);
        if (d < 1.0) exp = Math.max(exp, 0.64 + (1 - d) * 0.30);
      }
      return Math.max(0.08, Math.min(1.0, exp));
    }

    function createBackdropCanvas() {
      return paintWatercolorMountainBackdrop(1800, 900, {
        seed: 733,
        baseLineY: 325,
        sunX: 310,
        sunY: 108,
        skyStops: [
          [0.00, '#5386c8'],
          [0.30, '#86b6e4'],
          [0.62, '#c8dff4'],
          [0.84, '#eee6db'],
          [1.00, '#bccfe4']
        ],
        peaks: [
          [150, 175, 290], [490, 114, 330], [870, 92, 340],
          [1250, 108, 330], [1610, 152, 300]
        ]
      });
    }

    function createTerrainCanvas(forestPatches) {
      const { canvas: c, ctx: tctx } = createScaledCanvas(W, H);
      const rng = seededRng(15033);

      // (a) 南崖外翻涌水彩云海
      const abyssG = tctx.createLinearGradient(0, 2380, 0, H);
      abyssG.addColorStop(0.0, 'rgba(180, 208, 236, 0.16)');
      abyssG.addColorStop(0.5, 'rgba(200, 222, 245, 0.72)');
      abyssG.addColorStop(1.0, 'rgba(220, 236, 250, 0.94)');
      tctx.fillStyle = abyssG;
      tctx.fillRect(0, 2360, W, H - 2360);

      for (let i = 0; i < 24; i++) {
        const cx = 80 + i * 175 + (rng() - 0.5) * 48;
        const cy = southCliffY(cx) + 150 + (rng() - 0.5) * 52;
        fillSoftEllipseGradient(tctx, cx, cy, 138, 34, 0, [
          [0.0, 'rgba(255, 253, 249, 0.44)'],
          [1.0, 'rgba(255, 253, 249, 0)']
        ]);
      }

      // (b) 实体高山苔原水彩雪面（冷暖通透、零脏污圆斑！）
      tctx.save();
      tctx.beginPath();
      for (let x = 0; x <= W; x += 26) {
        const y = northWallY(x) - 64;
        if (x === 0) tctx.moveTo(x, y); else tctx.lineTo(x, y);
      }
      for (let x = W; x >= 0; x -= 26) tctx.lineTo(x, southCliffY(x));
      tctx.closePath();

      const surfG = tctx.createLinearGradient(0, 380, 0, 2620);
      surfG.addColorStop(0.0, '#f4f6f8');
      surfG.addColorStop(0.48, '#f3f7fc');
      surfG.addColorStop(1.0, '#e5eef8');
      tctx.fillStyle = surfG;
      tctx.fill();
      tctx.clip();

      // 高海拔风塑水彩雪波纹（真椭圆柔边渐变）
      for (let i = 0; i < 110; i++) {
        const rx = rng() * W, ry = 420 + rng() * 2120;
        const rw = 180 + rng() * 250;
        fillSoftEllipseGradient(tctx, rx, ry, rw, rw * 0.44, -0.12, i % 2 === 0
          ? [[0, 'rgba(182, 206, 236, 0.32)'], [1, 'rgba(182, 206, 236, 0)']]
          : [[0, 'rgba(255, 251, 240, 0.50)'], [1, 'rgba(255, 251, 240, 0)']]
        );
      }

      // 狭管风口矿脉：保持雪面洁净，改用冰蓝风塑浅凹雪影 + 3 笔干净露头火山晶棱（与天池一致，彻底去脏泥块！）
      WIND_SCOURED_ZONES.forEach((z, idx) => {
        fillSoftEllipseGradient(tctx, z.x, z.y + 2, 86, 32, -0.12, [
          [0.00, 'rgba(164, 192, 224, 0.30)'],
          [0.58, 'rgba(188, 212, 238, 0.14)'],
          [1.00, 'rgba(188, 212, 238, 0)']
        ]);
        [[-16, 4, 11, 6.5], [12, -4, 9, 5.5], [2, 9, 8, 4.5]].forEach(([ox, oy, rw, rh], ki) => {
          const px = z.x + ox, py = z.y + oy;
          tctx.fillStyle = ki === 0 ? '#48566e' : (ki === 1 ? '#5d6d88' : '#3d4a60');
          tctx.beginPath();
          tctx.moveTo(px - rw, py + rh * 0.5);
          tctx.lineTo(px - rw * 0.22, py - rh);
          tctx.lineTo(px + rw, py + rh * 0.32);
          tctx.closePath();
          tctx.fill();
        });
      });

      // 浮石柱与岳桦底部极克制的冷蓝雪地氛围影（替代原先暗灰泥圆！）
      forestPatches.forEach(fp => {
        fillSoftEllipseGradient(tctx, fp.x, fp.y, fp.rx, fp.ry, 0, [
          [0.0, 'rgba(136, 158, 186, 0.22)'],
          [0.6, 'rgba(156, 178, 204, 0.08)'],
          [1.0, 'rgba(156, 178, 204, 0)']
        ]);
      });

      // 背风暖石岩穴地面柔暖水彩砾石晕
      fillSoftEllipseGradient(tctx, alcovePos.x, alcovePos.y + 18, 138, 76, 0, [
        [0.00, 'rgba(196, 162, 128, 0.38)'],
        [0.55, 'rgba(210, 184, 154, 0.16)'],
        [1.00, 'rgba(210, 184, 154, 0)']
      ]);

      // S 形盘山主道 + 东西双绕行道
      tctx.lineCap = 'round'; tctx.lineJoin = 'round';
      [mainCanyonSpline.pts, westBypassSpline.pts, eastBypassSpline.pts].forEach(pts => {
        tctx.beginPath();
        pts.forEach((p, i) => { if (i === 0) tctx.moveTo(p.x, p.y); else tctx.lineTo(p.x, p.y); });
        tctx.strokeStyle = 'rgba(180, 204, 232, 0.42)'; tctx.lineWidth = 58; tctx.stroke();
        tctx.strokeStyle = 'rgba(244, 240, 232, 0.52)'; tctx.lineWidth = 30; tctx.stroke();
      });
      tctx.save();
      tctx.lineCap = 'round'; tctx.lineJoin = 'round';
      tctx.beginPath();
      expressChute.pts.forEach((p, i) => { if (i === 0) tctx.moveTo(p.x, p.y); else tctx.lineTo(p.x, p.y); });
      tctx.strokeStyle = 'rgba(130, 184, 234, 0.52)'; tctx.lineWidth = 68; tctx.stroke();
      tctx.strokeStyle = 'rgba(246, 251, 255, 0.88)'; tctx.lineWidth = 42; tctx.stroke();
      tctx.strokeStyle = 'rgba(188, 224, 252, 0.72)'; tctx.lineWidth = 14; tctx.stroke();
      tctx.restore();

      // =========================================================================
      // (b1) 中段核心奇观：水彩无描边「锦江火山熔岩大裂谷」（深邃靛蓝暗流 + 柔雾 + 雕塑感崖壁！）
      // =========================================================================
      tctx.save();
      tctx.beginPath();
      for (let x = RIFT_X0; x <= RIFT_X1; x += 18) {
        const y = riftY(x);
        if (x === RIFT_X0) tctx.moveTo(x, y); else tctx.lineTo(x, y);
      }
      tctx.quadraticCurveTo(RIFT_X1 + 52, riftY(RIFT_X1) + RIFT_H * 0.5, RIFT_X1, riftY(RIFT_X1) + RIFT_H);
      for (let x = RIFT_X1; x >= RIFT_X0; x -= 18) {
        tctx.lineTo(x, riftY(x) + RIFT_H);
      }
      tctx.quadraticCurveTo(RIFT_X0 - 52, riftY(RIFT_X0) + RIFT_H * 0.5, RIFT_X0, riftY(RIFT_X0));
      tctx.closePath();

      // 深幽靛黑熔岩峡谷底色
      const riftG = tctx.createLinearGradient(0, 1410, 0, 1740);
      riftG.addColorStop(0.00, '#182132');
      riftG.addColorStop(0.48, '#23334c');
      riftG.addColorStop(1.00, '#334868');
      tctx.fillStyle = riftG;
      tctx.fill();
      tctx.clip();

      // 谷底奔涌的「赛璐璐三色阶乘槎河地下暗流」（深靛水缘 -> 宝石蔚蓝 -> 亮天青激流核心，与冰瀑水体完全统一！）
      tctx.save();
      tctx.lineCap = 'round'; tctx.lineJoin = 'round';
      const traceUndercurrent = (yOff) => {
        tctx.beginPath();
        for (let x = RIFT_X0 - 24; x <= RIFT_X1 + 24; x += 18) {
          const y = riftY(x) + RIFT_H * 0.74 + yOff + Math.sin(x * 0.015) * 6;
          if (x === RIFT_X0 - 24) tctx.moveTo(x, y); else tctx.lineTo(x, y);
        }
      };

      // Tier 1: 外缘深靛蓝河床水体 + 清晰手绘水边
      traceUndercurrent(0);
      tctx.strokeStyle = '#184e78';
      tctx.lineWidth = 54;
      tctx.stroke();

      // Tier 2: 中层宝石蔚蓝河道主体
      traceUndercurrent(-1);
      tctx.strokeStyle = '#2f88b8';
      tctx.lineWidth = 38;
      tctx.stroke();

      // Tier 3: 内层亮天青暗流主脉
      traceUndercurrent(-2);
      tctx.strokeStyle = '#58bee2';
      tctx.lineWidth = 20;
      tctx.stroke();

      // 沿暗流几块露出水面的湿润小玄武岩暗礁 + 绕石白沫弧（增加峡谷急流真实感！）
      [1540, 1860, 2340, 2660].forEach((rx, ri) => {
        const ry = riftY(rx) + RIFT_H * 0.73 + (ri % 2 === 0 ? -4 : 5);
        tctx.fillStyle = '#253248';
        tctx.beginPath(); tctx.ellipse(rx, ry, 14, 7, 0.08, 0, Math.PI * 2); tctx.fill();
        tctx.fillStyle = '#e8f5fd';
        tctx.beginPath(); tctx.ellipse(rx - 1, ry - 3, 9, 3.2, 0.05, 0, Math.PI * 2); tctx.fill();
        tctx.strokeStyle = 'rgba(242, 252, 255, 0.78)'; tctx.lineWidth = 2.0;
        tctx.beginPath(); tctx.ellipse(rx + 2, ry + 1, 18, 9, 0, 0.1 * Math.PI, 0.95 * Math.PI); tctx.stroke();
      });
      tctx.restore();

      // 裂谷深处克制的赛璐璐层叠云雾带（贴合北壁脚下，不遮挡下方清晰暗流！）
      tctx.save();
      tctx.fillStyle = 'rgba(220, 238, 254, 0.24)';
      for (let x = RIFT_X0 + 70; x <= RIFT_X1 - 70; x += 185) {
        const my = riftY(x) + RIFT_H * 0.50 + Math.sin(x * 0.02) * 6;
        tctx.beginPath(); tctx.ellipse(x, my, 76, 15, 0, 0, Math.PI * 2); tctx.fill();
        tctx.beginPath(); tctx.ellipse(x + 42, my + 4, 52, 11, 0, 0, Math.PI * 2); tctx.fill();
      }
      tctx.restore();
      tctx.restore();

      // 裂谷北壁：水彩无描边玄武岩峭壁与奶油雪檐
      paintWatercolorCliffWall(tctx, RIFT_X0, RIFT_X1, riftY, 72, 741, false, { warmVolcanic: true });

      // 裂谷南沿：柔和立体雪崖边坡（与天池南岸同款水彩柔边，彻底告别生硬双线描边！）
      tctx.save();
      tctx.beginPath();
      for (let x = RIFT_X0; x <= RIFT_X1; x += 16) {
        const y = riftY(x) + RIFT_H - 9;
        if (x === RIFT_X0) tctx.moveTo(x, y); else tctx.lineTo(x, y);
      }
      for (let x = RIFT_X1; x >= RIFT_X0; x -= 16) {
        tctx.lineTo(x, riftY(x) + RIFT_H + 14);
      }
      tctx.closePath();
      const sLipG = tctx.createLinearGradient(0, 1560, 0, 1760);
      sLipG.addColorStop(0.0, 'rgba(92, 114, 146, 0.65)');
      sLipG.addColorStop(0.45, '#f6fafe');
      sLipG.addColorStop(1.0, 'rgba(244, 250, 255, 0)');
      tctx.fillStyle = sLipG;
      tctx.fill();

      // 裂谷南沿奶油高光雪唇
      tctx.beginPath();
      for (let x = RIFT_X0; x <= RIFT_X1; x += 16) {
        const y = riftY(x) + RIFT_H - 1;
        if (x === RIFT_X0) tctx.moveTo(x, y); else tctx.lineTo(x, y);
      }
      tctx.strokeStyle = 'rgba(255, 253, 248, 0.92)';
      tctx.lineWidth = 4.5; tctx.lineCap = 'round';
      tctx.stroke();
      tctx.restore();

      // 西岳桦林梅花鹿偶蹄链指向冬落鹿角雪窝
      const deerPts = sampleQuadPath([[1045, 1980], [950, 1890], [870, 1810], [815, 1755]]);
      for (let i = 1; i < deerPts.length; i += 2) {
        const p0 = deerPts[i - 1], p1 = deerPts[i];
        const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x) + Math.PI * 0.5;
        tctx.save(); tctx.translate(p1.x, p1.y); tctx.rotate(ang);
        tctx.fillStyle = 'rgba(118, 154, 198, 0.64)';
        tctx.beginPath(); tctx.ellipse(-3.5, 0, 2.5, 5, -0.15, 0, Math.PI * 2); tctx.ellipse(3.5, 0, 2.5, 5, 0.15, 0, Math.PI * 2); tctx.fill();
        tctx.restore();
      }

      // 规则约束阶梯与跨裂谷悬空原木桥（画在裂谷之上！）
      stairFlights.forEach(fl => paintStairFlight(tctx, fl));
      tctx.restore();

      // (c) 北侧水彩火山峡谷壁 + 南侧云海绝壁
      paintWatercolorCliffWall(tctx, 0, W, (x) => northWallY(x) - 64, 78, 701, false, { warmVolcanic: true });
      paintWatercolorCliffWall(tctx, 0, W, southCliffY, 142, 719, true, { warmVolcanic: true });

      // (d) 全图柔和冷压水彩宣纸纤维肌理叠加（统一四幕绘本长卷质感！）
      tctx.save();
      tctx.globalCompositeOperation = 'multiply';
      tctx.globalAlpha = 0.08;
      const paperPat = tctx.createPattern(getWatercolorPaperCanvas(), 'repeat');
      if (paperPat) {
        tctx.fillStyle = paperPat;
        tctx.fillRect(0, 0, W, H);
      }
      tctx.restore();

      return c;
    }

    function buildLayout() {
      const rng = seededRng(15039);
      const trees = [];
      const floorPatches = [];
      const groundProps = [];

      const reserved = [
        { x: 560,  y: 2240, r: 170 }, // 西南下山口
        { x: 3640, y: 690,  r: 170 }, // 东北上山口
        { x: 2100, y: 1595, r: 220 }, // 中央跨裂谷悬空木桥全段
        { x: 1460, y: 1095, r: 160 }, // 背风暖石岩穴
        { x: 2595, y: 1120, r: 125 }, // 浮石林黑曜岩脉
        { x: 3290, y: 1040, r: 125 }, // 东坡黑曜岩脉
        { x: 1710, y: 1935, r: 125 }, // 裂谷南畔松花玉脉
        { x: 810,  y: 1750, r: 125 }, // 西林岳桦鹿角雪窝
        { x: 1560, y: 1185, r: 110 },
        { x: 2640, y: 1415, r: 115 },
        { x: 2640, y: 1625, r: 115 },
        { x: 1355, y: 1085, r: 105 },
        { x: 965,  y: 2245, r: 120 },
        { x: 2265, y: 1135, r: 82  },
        { x: 2825, y: 1845, r: 82  }
      ];
      const nearRes = (x, y) => reserved.some(s => Math.hypot(x - s.x, y - s.y) < s.r);

      // 彻底移除插在北崖峭壁里的后排树与石柱，仅在峡谷平地上自然分布浮石柱、直立寒桦与雾凇！

      // 狭管风口沿线精心排布的挡风「火山浮石柱群」（天然走位掩体！）
      const tacticalPillars = [
        [2360, 1215, 1.06], [2760, 1185, 1.12], [2980, 1085, 1.02],
        [1460, 1945, 1.08], [1845, 1985, 1.04], [2420, 1940, 1.06],
        [3140, 1580, 1.10], [1160, 1460, 1.04]
      ];
      const interior = [];
      tacticalPillars.forEach(([px, py, sc], idx) => {
        if (isWalkableGround(px, py) && !isInLavaRiftBand(px, py, 46, 46) && distTrail(px, py) > 76) {
          const obj = {
            kind: 'pumicePillar', variant: idx % 2, x: px, y: py,
            scale: sc, flip: idx % 2 === 0 ? 1 : -1,
            castOblique: true, collideR: 28, foregroundFade: true
          };
          interior.push(obj);
          trees.push(obj);
          floorPatches.push({ type: 'basalt', x: px, y: py + 8, rx: 112, ry: 64 });
        }
      });

      // 全峡谷生态带分布：零红松！清一色火山浮石柱 + 扭曲岳桦 + 玄武岩碎石 + 高山牛皮杜鹃苔原！
      for (let gy = 500; gy <= 2460; gy += 152) {
        for (let gx = 240; gx <= W - 240; gx += 164) {
          const x = gx + (rng() - 0.5) * 82;
          const y = gy + (rng() - 0.5) * 70;
          if (!isWalkableGround(x, y) || y < northWallY(x) + 60 || y > southCliffY(x) - 52) continue;
          if (isInLavaRiftBand(x, y, 56, 56)) continue;
          if (isInStairCorridor(x, y, stairFlights, 32)) continue;
          if (nearRes(x, y) || distTrail(x, y) < 88) continue;
          if (rng() > 0.64) continue;
          if (interior.some(t => Math.hypot(x - t.x, y - t.y) < 138)) continue;

          const roll = rng();
          const kind = roll < 0.38 ? 'pumicePillar' : (roll < 0.60 ? 'birch' : (roll < 0.78 ? 'rimeTree' : 'basaltScree'));
          const tObj = {
            kind, variant: Math.floor(rng() * 2),
            x, y,
            scale: kind === 'pumicePillar' ? (0.86 + rng() * 0.28) : (kind === 'birch' ? (0.78 + rng() * 0.16) : (0.84 + rng() * 0.22)),
            flip: rng() > 0.5 ? 1 : -1,
            castOblique: true,
            collideR: kind === 'pumicePillar' ? 28 : (kind === 'basaltScree' ? 24 : 15),
            foregroundFade: kind !== 'basaltScree'
          };
          interior.push(tObj);
          trees.push(tObj);
          floorPatches.push({ type: 'basalt', x, y: y + 8, rx: 102 + rng() * 38, ry: 58 + rng() * 22 });

          if (rng() < 0.48) {
            const ox = x - 44 + (rng() - 0.5) * 32;
            const oy = y + 20 + rng() * 22;
            if (isWalkableGround(ox, oy) && !isInLavaRiftBand(ox, oy, 28, 28) && !isInStairCorridor(ox, oy, stairFlights, 22) && distTrail(ox, oy) > 68 && !nearRes(ox, oy)) {
              groundProps.push({
                kind: rng() < 0.68 ? 'alpineRhodo' : 'stoneGrass',
                x: ox, y: oy, scale: 0.84 + rng() * 0.22, flip: rng() > 0.5 ? 1 : -1
              });
            }
          }
        }
      }
      return { trees, floorPatches, groundProps };
    }

    return {
      id: 'canyon',
      name: '岳桦熔岩大峡谷',
      width: W,
      height: H,
      defaultSpawn: { x: 720, y: 2210 },
      fromLakeSpawn: { x: 720, y: 2210 },
      fromSummitSpawn: { x: 3465, y: 785 },
      northWallY,
      southCliffY,
      midCliffY: riftY,
      midCliffSpan: [RIFT_X0, RIFT_X1],
      lavaRift: { x0: RIFT_X0, x1: RIFT_X1, h: RIFT_H, riftY },
      riftBridgeSpan: [BRIDGE_X0, BRIDGE_X1],
      isWalkableGround,
      resolveMidCliffCollision,
      getElevation,
      getDisplayAltitudeMeters,
      getWindExposure,
      distTrail,
      stairFlights,
      gatePosts,
      venturiZones,
      alcovePos,
      expressChute,
      passPortals: [
        { x: 560,  y: 2240, r: 102, direction: 'down', targetScene: 'lake',   spawnKey: 'fromCanyonSpawn', crossingText: '顺峡谷古道 · 下长白冰瀑温泉谷' },
        { x: 3640, y: 690,  r: 102, direction: 'up',   targetScene: 'summit', spawnKey: 'fromCanyonSpawn', crossingText: '穿风雪垭口 · 登天池环崖乘槎河' }
      ],
      passPortal: { x: 3640, y: 690, r: 102, direction: 'up', targetScene: 'summit', spawnKey: 'fromCanyonSpawn', crossingText: '穿风雪垭口 · 登天池环崖乘槎河' },
      treasures: [
        { id: 'canyonPillarObsidian', x: 2595, y: 1120, kind: 'obsidian', windReveal: true,  discovered: false, harvested: false, glintPhase: 0.9 },
        { id: 'canyonRiftJade',       x: 1710, y: 1935, kind: 'relic',    windReveal: false, discovered: true,  harvested: false, glintPhase: 2.1 },
        { id: 'canyonAshAntique',     x: 1560, y: 1185, kind: 'antique',  windReveal: false, discovered: false, harvested: false, glintPhase: 3.4 },
        { id: 'canyonBirchAntler',    x: 810,  y: 1750, kind: 'antler',   windReveal: false, discovered: false, harvested: false, glintPhase: 4.5 },
        { id: 'canyonEastObsidian',   x: 3290, y: 1040, kind: 'obsidian', windReveal: true,  discovered: false, harvested: false, glintPhase: 1.7 }
      ],
      createBackdropCanvas,
      createTerrainCanvas,
      buildLayout
    };
  }

  // ==================================================================
  // 第四幕彻底重构（路线一）：高崖框景 + 水彩无描边分层「长白山天池 · 乘槎河口」
  // 设计思路：高架观景木栈台 + 东西火山高崖框景俯瞰 + 天池/乘槎河一体化连续水体 + 零歪树纯高岭苔原
  // ==================================================================
  function buildSummitScene() {
    const W = 3800, H = 2500;

    // 供小地图与动态湖面微光引用的天池中心包络
    const tianchiLake = { x: 1850, y: 745, rx: 1120, ry: 270 };

    // 南岸可走台地北沿：左右高崖向北大幅伸出形成“高崖框景”，中央设观景平台，西南设隐秘火山黑砂浅滩
    function northRimY(x) {
      const u = (x - 1850) / 1600;
      const crescent = 1138 - Math.min(1.05, u * u) * 320;
      // 西侧隐秘黑砂浅滩缓坡微探入水边 (x ≈ 1340)
      const coveDip = Math.exp(-Math.pow((x - 1340) / 245, 2)) * 88;
      // 中央观景栈台略微北探俯瞰天池 (x ≈ 1910)
      const deckJut = Math.exp(-Math.pow((x - 1910) / 235, 2)) * 34;
      const ripple = (fbm(x * 0.0045 + 2.1, 1.3, 2) - 0.5) * 32;
      return crescent - coveDip - deckJut + ripple;
    }

    function southCliffY(x) {
      const u = (x - 1850) / 1650;
      return 2065 - Math.min(1, u * u) * 235 - Math.sin(x * 0.0020 + 0.3) * 44;
    }

    // 隐秘火山黑砂浅滩冰水区（贴靠西崖内湾）
    const tianchiShore = { x: 1340, y: 1098, rx: 215, ry: 68 };
    // 天池极光冰径与湖心秘礁几何参数（雪夜三石灯齐明后凝实通行！）
    const auroraBridge = { x: 1910, halfW: 36, ySouth: 1142, yNorth: 842 };
    const auroraIslet  = { x: 1910, y: 812, rx: 78, ry: 44 };

    function isOnAuroraIce(x, y) {
      if (!NS.Ecology || !NS.Ecology.isAuroraBridgeOpen || !NS.Ecology.isAuroraBridgeOpen()) return false;
      const inBridge = Math.abs(x - auroraBridge.x) <= auroraBridge.halfW && y >= auroraBridge.yNorth && y <= auroraBridge.ySouth;
      const ix = (x - auroraIslet.x) / auroraIslet.rx;
      const iy = (y - auroraIslet.y) / auroraIslet.ry;
      const inIslet = (ix * ix + iy * iy) <= 1.0;
      return inBridge || inIslet;
    }

    function isOnIce(x, y) {
      if (isOnAuroraIce(x, y)) return true;
      const dx = (x - tianchiShore.x) / tianchiShore.rx;
      const dy = (y - tianchiShore.y) / tianchiShore.ry;
      return (dx * dx + dy * dy) < 1.0;
    }

    // 乘槎河中心线（自天池东南出水豁口一路南泻至南崖绝壁，与天池属同一连续水体！）
    const chengchaRiver = buildArcChute('chengchaRiver', '乘槎河源头', [
      [2515, 920], [2565, 1110], [2615, 1316], [2675, 1620], [2745, 1920], [2805, 2140]
    ]);

    // 采样任意 y 处乘槎河河芯 x 与半宽（用于把南岸雪崖从中间自然劈开成东西两崖，绝不截断河水！）
    function sampleRiverAtY(y) {
      const pts = chengchaRiver.pts;
      let bestX = 2615;
      for (let i = 1; i < pts.length; i++) {
        const p0 = pts[i - 1], p1 = pts[i];
        if ((y >= p0.y && y <= p1.y) || (y >= p1.y && y <= p0.y)) {
          const seg = Math.max(0.001, p1.y - p0.y);
          const u = (y - p0.y) / seg;
          bestX = p0.x + (p1.x - p0.x) * u;
          break;
        }
      }
      if (y < pts[0].y) bestX = pts[0].x;
      if (y > pts[pts.length - 1].y) bestX = pts[pts.length - 1].x;
      // 越接近天池出水口 (y≈960..1120) 豁口自然敞开成优雅 V 形喇叭口！
      const funnel = Math.exp(-Math.pow(Math.max(0, y - 950) / 145, 2)) * 108;
      const organic = (fbm(y * 0.012, 6.4, 2) - 0.5) * 18;
      const halfW = 46 + funnel + organic;
      return { cx: bestX, halfW };
    }

    // 悬空跨河木栈桥通行区间（允许玩家平稳跨过乘槎河峡谷，桥外河水区域平滑阻挡落水）
    const BRIDGE_Y_MIN = 1264;
    const BRIDGE_Y_MAX = 1368;

    function isInRiverGorge(x, y, pad = 0) {
      if (y < northRimY(x) - 10 || y > southCliffY(x) + 10) return false;
      if (y >= BRIDGE_Y_MIN && y <= BRIDGE_Y_MAX) return false;
      const rv = sampleRiverAtY(y);
      return Math.abs(x - rv.cx) < (rv.halfW - 4 + pad);
    }

    function isWalkableGround(x, y) {
      if (isOnAuroraIce(x, y)) return true;
      if (x < 210 || x > W - 210) return false;
      if (y < northRimY(x) + 18 || y > southCliffY(x) - 14) return false;
      if (isInRiverGorge(x, y, 0)) return false;
      return true;
    }

    // 复用 midCliff 碰撞钩子，平滑阻止玩家在非木桥段踩进奔涌乘槎河激流
    function resolveMidCliffCollision(nx, ny, radius = 14) {
      if (!isInRiverGorge(nx, ny, radius)) return [nx, ny];
      const rv = sampleRiverAtY(ny);
      const leftBank = rv.cx - (rv.halfW - 4 + radius);
      const rightBank = rv.cx + (rv.halfW - 4 + radius);
      if (Math.abs(nx - leftBank) <= Math.abs(nx - rightBank)) {
        return [leftBank, ny];
      }
      return [rightBank, ny];
    }

    // 精心编排的登顶动线：西南垭口石阶 → 盘山雪道 → 西湾黑砂秘滩支线 → 中央「天池观景木栈台」 → 乘槎河源悬桥 → 东崖速降雪槽
    const mainTrailSpline = buildArcChute('sMain', '天池环崖观景道', [
      [560, 1695], [960, 1510], [1420, 1345], [1910, 1218], [2340, 1295], [2615, 1316], [3060, 1420]
    ]);
    const coveBranchSpline = buildArcChute('sCove', '黑砂秘滩石阶', [
      [1420, 1345], [1378, 1235], [1345, 1135]
    ]);
    const outletBridgeSpline = buildArcChute('sOutletBridge', '乘槎河源木桥', [
      [2512, 1314], [2615, 1316], [2718, 1320]
    ]);

    const swDownStairs = buildStairFlight(mainTrailSpline, 28, 176, 26, 84, 11, 'log');
    const coveStoneSteps = buildStairFlight(coveBranchSpline, 28, 168, 26, 62, 10, 'stone');
    const outletBridge = buildStairFlight(outletBridgeSpline, 10, outletBridgeSpline.totalLen - 10, 22, 90, 11, 'bridge');
    const stairFlights = [swDownStairs, coveStoneSteps, outletBridge];

    const expressChute = buildArcChute('summitExpress', '天池崖速降雪槽', [
      [3060, 1420], [3210, 1610], [3340, 1840], [3420, 2060]
    ]);

    const gatePosts = computeFlankingPosts(mainTrailSpline, 18, 64)
      .concat(computeFlankingPosts(expressChute, 0, 56))
      .concat(computeFlankingPosts(outletBridgeSpline, 8, 58))
      .concat(computeFlankingPosts(outletBridgeSpline, outletBridgeSpline.totalLen - 8, 58));

    // 中央高崖「天池观景木栈台」坐标（视觉与动线双重核心！）
    const overlookDeck = { x: 1910, y: 1178, w: 300, h: 108 };

    // 随山风飘扬的祈福红布/经幡绳索锚点（观景台两侧 + 乘槎河桥北侧）
    const prayerFlagSpans = [
      { x0: 1742, y0: 1138, x1: 1838, y1: 1124 },
      { x0: 1982, y0: 1124, x1: 2078, y1: 1138 },
      { x0: 2498, y0: 1244, x1: 2732, y1: 1250 }
    ];

    const allTrailPts = mainTrailSpline.pts.concat(coveBranchSpline.pts);
    function distTrail(x, y) {
      if (Math.abs(x - overlookDeck.x) < overlookDeck.w * 0.55 && Math.abs(y - overlookDeck.y) < overlookDeck.h * 0.65) {
        return 0;
      }
      let best = 99999;
      for (let i = 0; i < allTrailPts.length; i++) {
        const d = Math.hypot(x - allTrailPts[i].x, y - allTrailPts[i].y);
        if (d < best) best = d;
      }
      return best;
    }

    function getElevation(x, y) {
      const northP = Math.max(0, Math.min(1, (southCliffY(x) - y) / Math.max(300, southCliffY(x) - northRimY(x))));
      const wingLift = Math.min(1, Math.pow((x - 1850) / 1400, 2)) * 16;
      return 76 + northP * 20 + wingLift;
    }

    function getDisplayAltitudeMeters(x, y) {
      return Math.round(1680 + getElevation(x, y) * 6.5);
    }

    const WIND_SCOURED_ZONES = [
      { x: 2295, y: 1295, rx: 165, ry: 90 },
      { x: 1340, y: 1102, rx: 195, ry: 78 },
      { x: 1180, y: 1575, rx: 165, ry: 88 },
      { x: 2915, y: 1225, rx: 160, ry: 86 }
    ];

    function getWindExposure(x, y) {
      let exp = 0.46;
      const dNorth = Math.max(0, y - northRimY(x));
      if (dNorth < 240) exp += (1 - dNorth / 240) * 0.34;
      for (let i = 0; i < WIND_SCOURED_ZONES.length; i++) {
        const z = WIND_SCOURED_ZONES[i];
        const d = Math.hypot((x - z.x) / z.rx, (y - z.y) / z.ry);
        if (d < 1.0) exp = Math.max(exp, 0.72 + (1 - d) * 0.28);
      }
      return Math.max(0.10, Math.min(1.0, exp));
    }

    // 绘本水彩天幕：深湛蓝天顶 → 澄澈冰蓝 → 暖金杏色高原地平光晕（零生硬椭圆云！）
    function createBackdropCanvas() {
      const c = document.createElement('canvas');
      c.width = 1800; c.height = 900;
      const vctx = c.getContext('2d');

      const sky = vctx.createLinearGradient(0, 0, 0, 900);
      sky.addColorStop(0.00, '#4f82c4');
      sky.addColorStop(0.28, '#81b2e2');
      sky.addColorStop(0.56, '#c4ddf4');
      sky.addColorStop(0.78, '#efe7dc');
      sky.addColorStop(1.00, '#c8d9eb');
      vctx.fillStyle = sky;
      vctx.fillRect(0, 0, 1800, 900);

      // 柔和的冬季西照暖金天光（从左上斜洒下来）
      const sunGlow = vctx.createRadialGradient(340, 110, 20, 340, 110, 620);
      sunGlow.addColorStop(0.0, 'rgba(255, 248, 226, 0.58)');
      sunGlow.addColorStop(0.45, 'rgba(255, 238, 204, 0.22)');
      sunGlow.addColorStop(1.0, 'rgba(255, 238, 204, 0)');
      vctx.fillStyle = sunGlow;
      vctx.fillRect(0, 0, 1800, 900);

      // 极其柔和的晕染高原高积云带（径向柔边叠加，彻底告别硬白椭圆）
      [[290, 96, 1.1], [860, 72, 1.25], [1420, 88, 1.05]].forEach(([cx, cy, sc]) => {
        [[-70, 8, 95, 24], [0, -8, 120, 32], [75, 6, 88, 22]].forEach(([ox, oy, rx, ry]) => {
          const cg = vctx.createRadialGradient(cx + ox * sc, cy + oy * sc, 6, cx + ox * sc, cy + oy * sc, rx * sc);
          cg.addColorStop(0.0, 'rgba(255, 252, 245, 0.36)');
          cg.addColorStop(0.55, 'rgba(255, 250, 240, 0.14)');
          cg.addColorStop(1.0, 'rgba(255, 250, 240, 0)');
          vctx.fillStyle = cg;
          vctx.beginPath();
          vctx.ellipse(cx + ox * sc, cy + oy * sc, rx * sc, ry * sc, 0, 0, Math.PI * 2);
          vctx.fill();
        });
      });

      return c;
    }

    function createTerrainCanvas(forestPatches) {
      const { canvas: c, ctx: tctx } = createScaledCanvas(W, H);
      const rng = seededRng(21044);

      // =========================================================================
      // LAYER A: 远景无描边水彩「十六峰环形火山口剧场」（U形环抱 + 大气纵深，零黑线！）
      // =========================================================================
      // 天池北岸实际水岸线：中央沉深（y≈570），左右两翼向南收拢环抱成碗状（y≈860）！
      function lakeNorthY(x) {
        const u = (x - 1850) / 1420;
        const bowl = 572 + Math.min(1.55, u * u) * 295;
        const bay = (fbm(x * 0.0026 + 1.2, 2.5, 3) - 0.5) * 74
                  + (fbm(x * 0.009 + 4.3, 6.1, 2) - 0.5) * 22;
        return bowl + bay;
      }

      // 1) 极远大气紫蓝雪山脉（最远层，营造深远高原空气透视）
      function sampleMistPeakY(x) {
        const arch = 340 - Math.sin((x / W) * Math.PI) * 145;
        const wave = Math.sin(x * 0.0038 + 0.6) * 58 + Math.cos(x * 0.0079) * 32;
        const n = (fbm(x * 0.0045, 0.9, 3) - 0.5) * 68;
        return Math.max(92, arch + wave + n);
      }

      // 2) 中远十六主峰群（左右偏高环抱、正中留出高阔天池垭口天际线，无尖齿锯条！）
      const amphitheaterPeaks = [
        [220, 210, 420], [720, 175, 450], [1230, 220, 390],
        [1690, 248, 360], [2110, 226, 370], [2590, 185, 430],
        [3120, 165, 460], [3580, 215, 420]
      ];
      function sampleMainPeakY(x) {
        let y = 520;
        for (let i = 0; i < amphitheaterPeaks.length; i++) {
          const [px, py, pw] = amphitheaterPeaks[i];
          const d = Math.abs(x - px) / pw;
          if (d < 1.35) {
            const u = 1 - d / 1.35;
            // 柔和的火山圆锥拱肩（不是生硬尖三角！）
            const h = (u * u * (3 - 2 * u)) * (520 - py);
            y = Math.min(y, 520 - h);
          }
        }
        const ridgeN = (fbm(x * 0.0052, 3.1, 4) - 0.5) * 58 + (fbm(x * 0.017, 7.2, 2) - 0.5) * 18;
        return Math.max(115, y + ridgeN);
      }

      // 3) 内圈火山凝灰岩峭壁麓坡（直插天池湖水，东西两翼高耸收拢，中央略低托出远方白雪主峰！）
      function sampleInnerCalderaY(x) {
        const u = (x - 1850) / 1450;
        const flankRise = Math.min(1.2, u * u) * 125;
        const base = lakeNorthY(x) - 108 - flankRise;
        const rocky = (fbm(x * 0.0065 + 4.2, 8.1, 4) - 0.5) * 86 + (fbm(x * 0.022, 1.9, 2) - 0.5) * 24;
        return Math.min(lakeNorthY(x) - 16, base + rocky);
      }

      // 在离屏画布 mtnCanvas 绘出无描边水彩群峰（供正画 + 水面柔和倒影复用！）
      const mtnW = W, mtnH = 1080;
      const mtnCanvas = document.createElement('canvas');
      mtnCanvas.width = Math.ceil(mtnW * 0.5);
      mtnCanvas.height = Math.ceil(mtnH * 0.5);
      const mctx = mtnCanvas.getContext('2d');
      mctx.scale(0.5, 0.5);

      // (A1) 极远层：淡紫蓝空气透视远峰（无描边）
      mctx.beginPath();
      mctx.moveTo(0, mtnH);
      for (let x = 0; x <= W; x += 20) mctx.lineTo(x, sampleMistPeakY(x));
      mctx.lineTo(W, mtnH);
      mctx.closePath();
      const mistG = mctx.createLinearGradient(0, 110, 0, 520);
      mistG.addColorStop(0.0, 'rgba(218, 232, 248, 0.78)');
      mistG.addColorStop(0.55, 'rgba(176, 201, 232, 0.85)');
      mistG.addColorStop(1.0, 'rgba(142, 172, 210, 0.92)');
      mctx.fillStyle = mistG;
      mctx.fill();

      // (A2) 主峰层：长白十六峰水彩雪山（暖奶油受光坡 + 淡靛青冰川背阴坡，零黑线！）
      const mainPts = [];
      for (let x = 0; x <= W; x += 14) mainPts.push([x, sampleMainPeakY(x)]);

      mctx.save();
      mctx.beginPath();
      mctx.moveTo(0, mtnH);
      mainPts.forEach(([x, y]) => mctx.lineTo(x, y));
      mctx.lineTo(W, mtnH);
      mctx.closePath();
      const mainG = mctx.createLinearGradient(0, 150, 0, 620);
      mainG.addColorStop(0.00, '#fffdf8');
      mainG.addColorStop(0.32, '#f3f7fc');
      mainG.addColorStop(0.68, '#c5d9ef');
      mainG.addColorStop(1.00, '#8ba8cd');
      mctx.fillStyle = mainG;
      mctx.fill();
      mctx.clip();

      // 逐峰水彩晕染背阴冷蓝面（阳光自左上西侧斜射）
      amphitheaterPeaks.forEach(([px, py, pw], idx) => {
        const peakY = sampleMainPeakY(px);
        // 东侧柔和水彩阴影面
        const shG = mctx.createLinearGradient(px - 10, peakY, px + pw * 0.9, peakY + 320);
        shG.addColorStop(0.0, 'rgba(112, 144, 188, 0.48)');
        shG.addColorStop(0.5, 'rgba(88, 120, 168, 0.36)');
        shG.addColorStop(1.0, 'rgba(72, 102, 148, 0.14)');
        mctx.fillStyle = shG;
        mctx.beginPath();
        mctx.moveTo(px, peakY);
        for (let s = 1; s <= 10; s++) {
          const u = s / 10;
          const rx = px + u * pw * 0.96;
          const ry = peakY + u * 310 + (fbm(u * 4 + idx, 2.2, 2) - 0.5) * 30;
          mctx.lineTo(rx, ry);
        }
        mctx.lineTo(px - pw * 0.08, peakY + 360);
        for (let s = 9; s >= 1; s--) {
          const u = s / 10;
          const rx = px - u * 18 + Math.sin(u * 5 + idx) * 22;
          const ry = peakY + u * 320;
          mctx.lineTo(rx, ry);
        }
        mctx.closePath();
        mctx.fill();

        // 西侧暖杏奶油受光雪脊晕染
        const litG = mctx.createLinearGradient(px - pw * 0.55, peakY + 120, px, peakY);
        litG.addColorStop(0.0, 'rgba(255, 250, 238, 0)');
        litG.addColorStop(1.0, 'rgba(255, 252, 244, 0.65)');
        mctx.fillStyle = litG;
        mctx.beginPath();
        mctx.moveTo(px, peakY);
        mctx.quadraticCurveTo(px - pw * 0.25, peakY + 100, px - pw * 0.62, peakY + 240);
        mctx.lineTo(px - pw * 0.12, peakY + 250);
        mctx.closePath();
        mctx.fill();
      });
      mctx.restore();

      // (A3) 内圈直插湖水的「长白火山凝灰岩内壁」（温暖赭灰 + 沉稳板岩靛灰 + 水彩雪坡渗透，零生硬黑线！）
      const innerPts = [];
      for (let x = 0; x <= W; x += 12) innerPts.push([x, sampleInnerCalderaY(x)]);

      mctx.save();
      mctx.beginPath();
      mctx.moveTo(0, mtnH);
      innerPts.forEach(([x, y]) => mctx.lineTo(x, y));
      mctx.lineTo(W, mtnH);
      mctx.closePath();
      const caldG = mctx.createLinearGradient(0, 340, 0, 720);
      caldG.addColorStop(0.00, '#7c818f');
      caldG.addColorStop(0.30, '#6a656d');
      caldG.addColorStop(0.65, '#4e5264');
      caldG.addColorStop(1.00, '#364156');
      mctx.fillStyle = caldG;
      mctx.fill();
      mctx.clip();

      // 水彩宽笔触：在火山内壁上绘出大块自然起伏的暖赭火山灰与深靛玄武岩坡面
      for (let b = 0; b < 24; b++) {
        const bx = (b / 23) * W + (rng() - 0.5) * 110;
        const by = sampleInnerCalderaY(bx);
        const bw = 110 + rng() * 170;
        const isWarm = b % 3 === 0;
        const pg = mctx.createLinearGradient(bx, by, bx + (b % 2 === 0 ? 75 : -65), by + 260);
        if (isWarm) {
          pg.addColorStop(0, 'rgba(156, 134, 118, 0.42)');
          pg.addColorStop(1, 'rgba(104, 88, 84, 0.08)');
        } else if (b % 3 === 1) {
          pg.addColorStop(0, 'rgba(38, 46, 66, 0.46)');
          pg.addColorStop(1, 'rgba(28, 36, 54, 0.14)');
        } else {
          pg.addColorStop(0, 'rgba(136, 152, 178, 0.34)');
          pg.addColorStop(1, 'rgba(92, 110, 142, 0.06)');
        }
        mctx.fillStyle = pg;
        mctx.beginPath();
        mctx.moveTo(bx, by - 14);
        mctx.quadraticCurveTo(bx + bw * 0.45, by + 95, bx + bw * 0.85, by + 290);
        mctx.lineTo(bx - bw * 0.55, by + 290);
        mctx.quadraticCurveTo(bx - bw * 0.25, by + 110, bx, by - 14);
        mctx.closePath();
        mctx.fill();
      }

      // 顶沿自然渗透而下的水彩冰川雪被（由上而下温柔晕染进岩壁，完全消除硬边界！）
      mctx.beginPath();
      for (let x = 0; x <= W; x += 14) {
        const y = sampleInnerCalderaY(x) - 8;
        if (x === 0) mctx.moveTo(x, y); else mctx.lineTo(x, y);
      }
      for (let x = W; x >= 0; x -= 14) {
        const topY = sampleInnerCalderaY(x);
        const botY = lakeNorthY(x);
        const span = Math.max(24, botY - topY);
        const frac = 0.14 + fbm(x * 0.0075, 4.4, 3) * 0.52 + fbm(x * 0.026, 1.7, 2) * 0.24;
        mctx.lineTo(x, topY + span * Math.min(0.82, frac));
      }
      mctx.closePath();
      const rimSnowG = mctx.createLinearGradient(0, 330, 0, 670);
      rimSnowG.addColorStop(0.00, 'rgba(255, 253, 248, 0.92)');
      rimSnowG.addColorStop(0.45, 'rgba(232, 243, 254, 0.72)');
      rimSnowG.addColorStop(0.85, 'rgba(202, 222, 244, 0.32)');
      rimSnowG.addColorStop(1.00, 'rgba(182, 206, 234, 0.0)');
      mctx.fillStyle = rimSnowG;
      mctx.fill();

      // 山脚贴水处的高原水汽淡岚（自然揉开山与水的交界）
      const lakeMistG = mctx.createLinearGradient(0, 500, 0, 740);
      lakeMistG.addColorStop(0.0, 'rgba(216, 234, 250, 0)');
      lakeMistG.addColorStop(0.75, 'rgba(216, 234, 250, 0.30)');
      lakeMistG.addColorStop(1.0, 'rgba(226, 242, 255, 0.52)');
      mctx.fillStyle = lakeMistG;
      mctx.fillRect(0, 500, W, 280);
      mctx.restore();

      tctx.drawImage(mtnCanvas, 0, 0, mtnCanvas.width, mtnCanvas.height, 0, 0, mtnW, mtnH);

      // =========================================================================
      // LAYER B: 「天池圣湖 + V形出水豁口 + 乘槎河」一体化连续水体层！（绝无截断！）
      // =========================================================================
      tctx.save();
      tctx.beginPath();
      // 北起真实湖湾曲线 lakeNorthY(x)，向南覆盖整片湖盆 + 乘槎河全段峡谷！
      for (let x = 0; x <= W; x += 14) {
        const y = lakeNorthY(x);
        if (x === 0) tctx.moveTo(x, y); else tctx.lineTo(x, y);
      }
      tctx.lineTo(W, 2200);
      tctx.lineTo(0, 2200);
      tctx.closePath();

      // 1) 宝石级天池水色梯度（深海蓝黑湖心 → 藏蓝钴蓝 → 澄澈冰青 → 乘槎河冰碧急流）
      const waterGrad = tctx.createLinearGradient(0, 550, 0, 1750);
      waterGrad.addColorStop(0.00, '#173e74');
      waterGrad.addColorStop(0.18, '#1e5294');
      waterGrad.addColorStop(0.40, '#2c72b8');
      waterGrad.addColorStop(0.58, '#4ba0d4');
      waterGrad.addColorStop(0.76, '#65bddc');
      waterGrad.addColorStop(1.00, '#49a5ca');
      tctx.fillStyle = waterGrad;
      tctx.fill();
      tctx.clip();

      // 2) 天池湖心深邃宝石蓝径向暗涡（真椭圆柔边衰减，彻底消除弧形硬切边！）
      fillSoftEllipseGradient(tctx, 1850, 755, 1020, 275, 0, [
        [0.00, 'rgba(12, 42, 92, 0.52)'],
        [0.52, 'rgba(20, 62, 122, 0.22)'],
        [0.82, 'rgba(20, 62, 122, 0.06)'],
        [1.00, 'rgba(20, 62, 122, 0)']
      ]);

      // 3) 极其柔和的水彩群峰倒影（以宽步长柔和切片 + 低透明度，丝滑如水彩而非锯齿条纹！）
      tctx.save();
      const refSteps = 44;
      for (let s = 0; s < refSteps; s++) {
        const v = s / refSteps;
        const yDst = 585 + v * 280;
        const hDst = 280 / refSteps + 1.2;
        const srcY = Math.max(0, (635 - v * 365) * 0.5);
        const srcH = Math.max(1, (365 / refSteps) * 0.5);
        const sway = Math.sin(s * 0.52) * (3 + v * 12) + Math.cos(s * 0.27) * (2 + v * 5);
        tctx.globalAlpha = 0.24 * Math.pow(1 - v, 1.35);
        tctx.drawImage(mtnCanvas, 0, srcY, mtnCanvas.width, srcH, sway, yDst, mtnW, hDst);
      }
      tctx.restore();

      // 4) 阳光斜射在天池西中部的温柔暖金碎光带（真椭圆柔边羽化，零弧形亮边！）
      fillSoftEllipseGradient(tctx, 1420, 775, 680, 210, -0.05, [
        [0.00, 'rgba(255, 250, 232, 0.20)'],
        [0.48, 'rgba(182, 234, 255, 0.11)'],
        [0.80, 'rgba(182, 234, 255, 0.03)'],
        [1.00, 'rgba(182, 234, 255, 0)']
      ]);

      // 5) 柔和细腻的透视水波纹（无锐利直线，全用轻盈水彩波光笔触）
      tctx.save();
      tctx.lineCap = 'round';
      for (let row = 0; row < 26; row++) {
        const v = row / 25;
        const wyBase = 610 + Math.pow(v, 1.12) * 440;
        const cnt = Math.round(16 - v * 6);
        for (let k = 0; k < cnt; k++) {
          const wx = 180 + ((k + rng() * 0.85) / cnt) * (W - 360);
          const wy = wyBase + (rng() - 0.5) * 14;
          const wLen = (24 + v * 66) * (0.55 + rng() * 0.7);
          const lit = rng() > 0.36;
          tctx.strokeStyle = lit
            ? `rgba(226, 248, 255, ${(0.07 + v * 0.16).toFixed(3)})`
            : `rgba(14, 48, 98, ${(0.10 + (1 - v) * 0.12).toFixed(3)})`;
          tctx.lineWidth = 1.0 + v * 1.6;
          tctx.beginPath();
          tctx.moveTo(wx - wLen * 0.5, wy);
          tctx.quadraticCurveTo(wx, wy + (lit ? -1.4 : 1.4), wx + wLen * 0.5, wy);
          tctx.stroke();
        }
      }
      tctx.restore();

      // 6) 北岸山脚极轻盈的冰缘水雾过渡带（柔和融进山脚）
      tctx.save();
      tctx.beginPath();
      for (let x = 0; x <= W; x += 16) {
        const y = lakeNorthY(x) - 4;
        if (x === 0) tctx.moveTo(x, y); else tctx.lineTo(x, y);
      }
      for (let x = W; x >= 0; x -= 16) {
        const shelf = 6 + fbm(x * 0.011, 3.2, 3) * 22;
        tctx.lineTo(x, lakeNorthY(x) + shelf);
      }
      tctx.closePath();
      tctx.fillStyle = 'rgba(235, 248, 255, 0.52)';
      tctx.fill();
      tctx.restore();

      // 7) 乘槎河出水豁口处的「四向柔和羽化浅碧水流 + 自然加速白浪」（彻底消除左右斜线硬切边与纽扣小石子！）
      tctx.save();
      fillSoftEllipseGradient(tctx, 2555, 1130, 215, 255, 0.12, [
        [0.00, 'rgba(128, 220, 244, 0.44)'],
        [0.45, 'rgba(104, 202, 236, 0.22)'],
        [0.78, 'rgba(84, 184, 224, 0.06)'],
        [1.00, 'rgba(84, 184, 224, 0)']
      ]);
      fillSoftEllipseGradient(tctx, 2605, 1265, 130, 195, 0.14, [
        [0.00, 'rgba(156, 234, 250, 0.38)'],
        [0.55, 'rgba(120, 214, 242, 0.14)'],
        [1.00, 'rgba(120, 214, 242, 0)']
      ]);

      // 沿乘槎河顺流而下的柔和水流丝线（从湖内平滑渐显，顺势收束入河道）
      tctx.lineCap = 'round';
      for (let s = -2; s <= 2; s++) {
        const lineG = tctx.createLinearGradient(0, 920, 0, 1210);
        lineG.addColorStop(0.00, 'rgba(244, 253, 255, 0)');
        lineG.addColorStop(0.42, s === 0 ? 'rgba(232, 250, 255, 0.24)' : 'rgba(210, 245, 255, 0.12)');
        lineG.addColorStop(1.00, s === 0 ? 'rgba(246, 253, 255, 0.68)' : 'rgba(218, 248, 255, 0.38)');
        tctx.beginPath();
        for (let y = 920; y <= 2100; y += 20) {
          const rv = sampleRiverAtY(y);
          const ox = s * (rv.halfW * 0.22) + Math.sin(y * 0.032 + s * 1.4) * 5.5;
          if (y === 920) tctx.moveTo(rv.cx + ox, y); else tctx.lineTo(rv.cx + ox, y);
        }
        tctx.strokeStyle = lineG;
        tctx.lineWidth = s === 0 ? 6.2 : 3.2;
        tctx.stroke();
      }
      tctx.restore();

      tctx.restore(); // 退出一体化连续水体层！

      // (LAYER C 已融入自然环形火山口山麓，彻底移除左右两侧生硬暗灰尖刺)

      // =========================================================================
      // LAYER D: 南侧悬空云海深渊
      // =========================================================================
      const abyssG = tctx.createLinearGradient(0, 1840, 0, H);
      abyssG.addColorStop(0, 'rgba(180, 208, 236, 0)');
      abyssG.addColorStop(0.45, 'rgba(196, 220, 245, 0.58)');
      abyssG.addColorStop(1, 'rgba(218, 234, 250, 0.90)');
      tctx.fillStyle = abyssG;
      tctx.fillRect(0, 1840, W, H - 1840);

      for (let i = 0; i < 24; i++) {
        const cx = 80 + i * 165 + (rng() - 0.5) * 44;
        const cy = southCliffY(cx) + 155 + (rng() - 0.5) * 52;
        const cg = tctx.createRadialGradient(cx, cy, 8, cx, cy, 140);
        cg.addColorStop(0, 'rgba(255, 253, 249, 0.44)');
        cg.addColorStop(1, 'rgba(255, 253, 249, 0)');
        tctx.fillStyle = cg;
        tctx.beginPath(); tctx.ellipse(cx, cy, 140, 34, 0, 0, Math.PI * 2); tctx.fill();
      }

      // =========================================================================
      // LAYER E: 东西分离的「双高崖可走雪台」（中间乘槎河峡口彻底敞开，湖水直泻入河！）
      // =========================================================================
      function traceSplitLandmass(isWest) {
        tctx.beginPath();
        if (isWest) {
          // 北沿：从 x=0 沿 northRimY(x) 直到乘槎河西岸豁口
          const mouthRv = sampleRiverAtY(northRimY(2515));
          const xJoin = Math.floor(mouthRv.cx - mouthRv.halfW);
          for (let x = 0; x <= xJoin; x += 18) {
            const y = northRimY(x);
            if (x === 0) tctx.moveTo(x, y); else tctx.lineTo(x, y);
          }
          // 顺着乘槎河西岸线一路向下至南崖绝壁！
          const yStart = northRimY(xJoin);
          const yEnd = southCliffY(2700);
          for (let y = yStart; y <= yEnd; y += 20) {
            const rv = sampleRiverAtY(y);
            tctx.lineTo(rv.cx - rv.halfW, y);
          }
          // 南沿：回到 x=0
          const xSouthEnd = Math.floor(sampleRiverAtY(yEnd).cx - sampleRiverAtY(yEnd).halfW);
          for (let x = xSouthEnd; x >= 0; x -= 22) {
            tctx.lineTo(x, southCliffY(x));
          }
        } else {
          // 东崖：从乘槎河东岸豁口起沿 northRimY(x) 到 x=W
          const mouthRv = sampleRiverAtY(northRimY(2615));
          const xJoin = Math.ceil(mouthRv.cx + mouthRv.halfW);
          for (let x = xJoin; x <= W; x += 18) {
            const y = northRimY(x);
            if (x === xJoin) tctx.moveTo(x, y); else tctx.lineTo(x, y);
          }
          const yEnd = southCliffY(2820);
          const xSouthStart = Math.ceil(sampleRiverAtY(yEnd).cx + sampleRiverAtY(yEnd).halfW);
          for (let x = W; x >= xSouthStart; x -= 22) {
            tctx.lineTo(x, southCliffY(x));
          }
          // 沿乘槎河东岸线向北回到豁口！
          const yStart = northRimY(xJoin);
          for (let y = yEnd; y >= yStart; y -= 20) {
            const rv = sampleRiverAtY(y);
            tctx.lineTo(rv.cx + rv.halfW, y);
          }
        }
        tctx.closePath();
      }

      // 先绘东西两崖投射在水面上的冷蓝柔和崖坡立面（无黑线，强立体俯瞰感！）
      [true, false].forEach(isWest => {
        tctx.save();
        // 层次感水彩悬崖边坡（冷灰崖岩面 + 柔和阴影溶入水面，彻底消除等宽黑条带！）
        tctx.save();
        tctx.translate(0, -16);
        traceSplitLandmass(isWest);
        const dropG = tctx.createLinearGradient(0, 920, 0, 1280);
        dropG.addColorStop(0.0, 'rgba(116, 138, 168, 0.72)');
        dropG.addColorStop(0.55, 'rgba(84, 104, 136, 0.80)');
        dropG.addColorStop(1.0, 'rgba(66, 86, 118, 0.76)');
        tctx.fillStyle = dropG;
        tctx.fill();
        tctx.restore();

        // 紧贴悬崖边缘的柔和冷蓝水影
        tctx.save();
        tctx.translate(0, -24);
        traceSplitLandmass(isWest);
        tctx.fillStyle = 'rgba(22, 54, 102, 0.22)';
        tctx.fill();
        tctx.restore();

        // 实体暖白雪面台地
        traceSplitLandmass(isWest);
        const surfG = tctx.createLinearGradient(0, 820, 0, 2060);
        surfG.addColorStop(0.00, '#fbfaf5');
        surfG.addColorStop(0.45, '#f2f6fc');
        surfG.addColorStop(1.00, '#e3eef9');
        tctx.fillStyle = surfG;
        tctx.fill();
        tctx.clip();

        // 水彩感风塑雪丘明暗（暖奶油受光面 + 柔淡天蓝背阴坡，告别平坦白纸）
        for (let i = 0; i < 62; i++) {
          const rx = isWest ? (rng() * 2580) : (2580 + rng() * (W - 2580));
          const ry = 820 + rng() * 1240;
          const rw = 180 + rng() * 260;
          fillSoftEllipseGradient(tctx, rx, ry, rw, rw * 0.42, -0.14, i % 2 === 0
            ? [[0, 'rgba(186, 210, 238, 0.30)'], [1, 'rgba(186, 210, 238, 0)']]
            : [[0, 'rgba(255, 250, 238, 0.52)'], [1, 'rgba(255, 250, 238, 0)']]
          );
        }

        // 西湾秘滩柔和雪坡底影（用真椭圆柔边，告别生硬灰团）
        if (isWest) {
          const shX = tianchiShore.x, shY = tianchiShore.y;
          fillSoftEllipseGradient(tctx, shX, shY + 12, 245, 78, -0.04, [
            [0.00, 'rgba(138, 166, 198, 0.34)'],
            [0.55, 'rgba(168, 194, 222, 0.16)'],
            [1.00, 'rgba(168, 194, 222, 0)']
          ]);
        }

        // 风蚀矿脉处保持雪面洁净：仅留一抹极轻的冰蓝浅凹雪影 + 2 笔干净露头晶棱（彻底去脏污！）
        WIND_SCOURED_ZONES.forEach((z, idx) => {
          if (isWest && z.x > 2560) return;
          if (!isWest && z.x < 2560) return;
          if (idx === 1) return;
          fillSoftEllipseGradient(tctx, z.x, z.y + 2, 72, 26, -0.10, [
            [0.00, 'rgba(176, 202, 232, 0.28)'],
            [0.60, 'rgba(196, 218, 242, 0.12)'],
            [1.00, 'rgba(196, 218, 242, 0)']
          ]);
          // 2 笔克制干净的斜露头玄武岩晶尖（不散落碎渣，与周边手绘风格统一）
          [[-12, 2, 10, 6], [10, -2, 8, 5]].forEach(([ox, oy, rw, rh], ki) => {
            const px = z.x + ox, py = z.y + oy;
            tctx.fillStyle = ki === 0 ? '#4c5b74' : '#61728e';
            tctx.beginPath();
            tctx.moveTo(px - rw, py + rh * 0.5);
            tctx.lineTo(px - rw * 0.2, py - rh);
            tctx.lineTo(px + rw, py + rh * 0.3);
            tctx.closePath();
            tctx.fill();
          });
        });

        // 柔和踩实登顶雪路
        tctx.lineCap = 'round'; tctx.lineJoin = 'round';
        [mainTrailSpline.pts, coveBranchSpline.pts].forEach(pts => {
          tctx.beginPath();
          pts.forEach((p, i) => { if (i === 0) tctx.moveTo(p.x, p.y); else tctx.lineTo(p.x, p.y); });
          tctx.strokeStyle = 'rgba(182, 206, 232, 0.42)'; tctx.lineWidth = 58; tctx.stroke();
          tctx.strokeStyle = 'rgba(244, 240, 232, 0.52)'; tctx.lineWidth = 30; tctx.stroke();
        });

        // 东崖火山灰速降雪槽
        if (!isWest) {
          tctx.beginPath();
          expressChute.pts.forEach((p, i) => { if (i === 0) tctx.moveTo(p.x, p.y); else tctx.lineTo(p.x, p.y); });
          tctx.strokeStyle = 'rgba(255, 253, 248, 0.92)'; tctx.lineWidth = 70; tctx.stroke();
          tctx.strokeStyle = 'rgba(184, 218, 246, 0.62)'; tctx.lineWidth = 46; tctx.stroke();
          tctx.strokeStyle = 'rgba(235, 247, 255, 0.82)'; tctx.lineWidth = 22; tctx.stroke();
          tctx.fillStyle = 'rgba(255, 246, 226, 0.72)';
          tctx.beginPath(); tctx.arc(expressChute.start.x, expressChute.start.y, 28, 0, Math.PI * 2); tctx.fill();
          tctx.strokeStyle = 'rgba(226, 98, 72, 0.62)'; tctx.lineWidth = 2.5;
          tctx.setLineDash([6, 6]); tctx.stroke(); tctx.setLineDash([]);
        }

        // 沿岸边柔和的高光奶油厚雪檐（突出南岸高出水面！）
        tctx.beginPath();
        const x0 = isWest ? 0 : Math.ceil(sampleRiverAtY(northRimY(2615)).cx + sampleRiverAtY(northRimY(2615)).halfW);
        const x1 = isWest ? Math.floor(sampleRiverAtY(northRimY(2515)).cx - sampleRiverAtY(northRimY(2515)).halfW) : W;
        for (let x = x0; x <= x1; x += 18) {
          if (isWest && x > 1130 && x < 1550) continue; // 秘滩处平缓入水
          tctx.fillStyle = '#fffdf9';
          tctx.beginPath(); tctx.ellipse(x, northRimY(x) + 6, 22, 8, 0, 0, Math.PI * 2); tctx.fill();
        }
        tctx.restore();

        // 沿乘槎河岸缘绘一条极柔和的雪坡水雾过渡边（取消成对纽扣式椭圆小石子，保持豁口利落干净！）
        tctx.save();
        tctx.lineCap = 'round';
        tctx.beginPath();
        const yRvStart = northRimY(2540) + 6;
        const yRvEnd = southCliffY(2750) - 18;
        for (let y = yRvStart; y <= yRvEnd; y += 20) {
          const rv = sampleRiverAtY(y);
          const bx = isWest ? (rv.cx - rv.halfW + 2) : (rv.cx + rv.halfW - 2);
          if (y === yRvStart) tctx.moveTo(bx, y); else tctx.lineTo(bx, y);
        }
        tctx.strokeStyle = 'rgba(246, 251, 255, 0.72)';
        tctx.lineWidth = 8;
        tctx.stroke();
        tctx.restore();
      });

      // 西湾浅水冰湾无缝衔接层（直接跨越岸缘柔和晕入天池湖水，彻底消除湖面与浅湾之间的暗蓝硬截线！）
      (function paintSeamlessWestCove() {
        const shX = tianchiShore.x, shY = tianchiShore.y;
        tctx.save();
        // 1) 柔和覆盖岸缘暗线的过渡浅水色带（从湖水蓝自然渐变到浅青再羽化融入岸雪）
        fillSoftEllipseGradient(tctx, shX, shY - 38, 272, 78, -0.03, [
          [0.00, 'rgba(72, 156, 208, 1.00)'],
          [0.45, 'rgba(108, 190, 232, 0.92)'],
          [0.76, 'rgba(176, 228, 248, 0.45)'],
          [1.00, 'rgba(218, 244, 255, 0)']
        ]);
        // 2) 内湾清澈冰青浅水高光
        fillSoftEllipseGradient(tctx, shX, shY - 10, 210, 56, -0.03, [
          [0.00, 'rgba(168, 228, 248, 0.72)'],
          [0.58, 'rgba(206, 240, 252, 0.36)'],
          [1.00, 'rgba(232, 248, 255, 0)']
        ]);
        // 3) 几道极轻柔的浅水波纹与 3 块干净覆雪岸石
        tctx.strokeStyle = 'rgba(242, 252, 255, 0.56)';
        tctx.lineWidth = 1.6; tctx.lineCap = 'round';
        [[-88, -28, 62], [24, -18, 74], [-22, -46, 56]].forEach(([ox, oy, w]) => {
          tctx.beginPath();
          tctx.moveTo(shX + ox - w * 0.5, shY + oy);
          tctx.quadraticCurveTo(shX + ox, shY + oy - 2.5, shX + ox + w * 0.5, shY + oy);
          tctx.stroke();
        });
        [[shX - 122, shY + 14, 18, 9], [shX - 28, shY + 26, 20, 10], [shX + 94, shY + 18, 17, 9]].forEach(([rx, ry, rw, rh]) => {
          tctx.fillStyle = '#4a576e';
          tctx.beginPath();
          tctx.moveTo(rx - rw, ry + rh * 0.45);
          tctx.lineTo(rx - rw * 0.42, ry - rh);
          tctx.lineTo(rx + rw * 0.38, ry - rh * 0.72);
          tctx.lineTo(rx + rw, ry + rh * 0.45);
          tctx.closePath();
          tctx.fill();
          tctx.fillStyle = 'rgba(248, 252, 255, 0.88)';
          tctx.beginPath(); tctx.ellipse(rx - rw * 0.14, ry - rh * 0.45, rw * 0.48, rh * 0.34, -0.1, 0, Math.PI * 2); tctx.fill();
        });
        tctx.restore();
      })();

      // =========================================================================
      // LAYER F: 视觉焦点中心 —— 中央高崖悬挑「天池观景木栈台」+ 阶梯 + 乘槎河源悬桥！
      // =========================================================================
      (function paintOverlookBoardwalk() {
        const dk = overlookDeck;
        const x0 = dk.x - dk.w * 0.5, y0 = dk.y - dk.h * 0.5;
        tctx.save();

        // 1) 栈台悬挑投射到下方崖坡的柔和冷蓝阴影
        tctx.fillStyle = 'rgba(48, 72, 108, 0.34)';
        tctx.beginPath();
        tctx.roundRect(x0 + 6, y0 + 10, dk.w, dk.h, 12);
        tctx.fill();

        // 2) 悬挑在北侧崖壁上的斜撑原木支架（赋予强建筑纵深与设计感！）
        tctx.strokeStyle = '#5c3c28'; tctx.lineWidth = 7; tctx.lineCap = 'round';
        [x0 + 36, dk.x - 48, dk.x + 48, x0 + dk.w - 36].forEach(sx => {
          tctx.beginPath(); tctx.moveTo(sx, y0 + 6); tctx.lineTo(sx, y0 - 14); tctx.stroke();
        });

        // 3) 温润风化红松原木栈板台面（一条条竖拼木板 + 柔和木纹色差）
        tctx.save();
        tctx.beginPath();
        tctx.roundRect(x0, y0, dk.w, dk.h, 10);
        tctx.fillStyle = '#9c6a47';
        tctx.fill();
        tctx.clip();

        const plankW = 18;
        for (let px = x0; px < x0 + dk.w; px += plankW) {
          const idx = Math.round((px - x0) / plankW);
          tctx.fillStyle = idx % 3 === 0 ? '#a8744e' : (idx % 3 === 1 ? '#936240' : '#9e6c48');
          tctx.fillRect(px, y0, plankW - 1.5, dk.h);
          tctx.fillStyle = 'rgba(54, 34, 24, 0.34)';
          tctx.fillRect(px + plankW - 1.5, y0, 1.5, dk.h);
        }
        // 台面角落被山风吹积的柔和薄粉雪
        const cornerSnow = tctx.createRadialGradient(x0 + 28, y0 + dk.h - 14, 10, x0 + 28, y0 + dk.h - 14, 92);
        cornerSnow.addColorStop(0, 'rgba(255, 253, 248, 0.72)');
        cornerSnow.addColorStop(1, 'rgba(255, 253, 248, 0)');
        tctx.fillStyle = cornerSnow;
        tctx.fillRect(x0, y0, dk.w, dk.h);
        tctx.restore();

        // 栈台外框粗木边梁
        tctx.strokeStyle = '#4e3324'; tctx.lineWidth = 3.2;
        tctx.beginPath(); tctx.roundRect(x0, y0, dk.w, dk.h, 10); tctx.stroke();

        // 4) 北侧临崖木护栏与顶面积雪条（视觉上形成绝佳的“临渊凭栏俯瞰天池”前景框！）
        const railY = y0 + 5;
        tctx.strokeStyle = '#5c3b28'; tctx.lineWidth = 6.5; tctx.lineCap = 'round';
        tctx.beginPath(); tctx.moveTo(x0 + 8, railY); tctx.lineTo(x0 + dk.w - 8, railY); tctx.stroke();
        tctx.strokeStyle = '#c48d5e'; tctx.lineWidth = 3.2;
        tctx.beginPath(); tctx.moveTo(x0 + 8, railY); tctx.lineTo(x0 + dk.w - 8, railY); tctx.stroke();
        // 护栏顶部厚实奶油积雪边
        tctx.strokeStyle = '#fffdf8'; tctx.lineWidth = 3.6;
        tctx.beginPath(); tctx.moveTo(x0 + 14, railY - 3); tctx.lineTo(x0 + dk.w - 14, railY - 3); tctx.stroke();

        // 护栏立柱 + 东端立柱暖光铜风灯
        [x0 + 10, x0 + 96, x0 + dk.w - 96, x0 + dk.w - 10].forEach(px => {
          tctx.fillStyle = '#7c4f33'; tctx.strokeStyle = '#3d261a'; tctx.lineWidth = 2.0;
          tctx.beginPath(); tctx.roundRect(px - 5, railY - 9, 10, 16, 3); tctx.fill(); tctx.stroke();
          tctx.fillStyle = '#fffdf8';
          tctx.beginPath(); tctx.ellipse(px, railY - 9, 6.5, 3.2, 0, 0, Math.PI * 2); tctx.fill();
        });

        tctx.restore();
      })();

      // 绘制下山原木阶、黑砂秘滩石阶、以及跨越乘槎河源头峡谷的 90° 正交悬空木栈桥！
      stairFlights.forEach(fl => paintStairFlight(tctx, fl));

      // 南侧悬空云海绝壁
      paintCliffWall(tctx, 0, W, southCliffY, 146, 512, true);

      // =========================================================================
      // LAYER G: 全图柔和「冷压水彩宣纸肌理」叠加（将所有层次融为一幅统一的水彩绘本长卷！）
      // =========================================================================
      tctx.save();
      tctx.globalCompositeOperation = 'multiply';
      tctx.globalAlpha = 0.085;
      const paperPat = tctx.createPattern(getWatercolorPaperCanvas(), 'repeat');
      if (paperPat) {
        tctx.fillStyle = paperPat;
        tctx.fillRect(0, 0, W, H);
      }
      tctx.restore();

      return c;
    }

    function buildLayout() {
      const rng = seededRng(21028);
      const trees = [];
      const floorPatches = [];
      const groundProps = [];

      const reserved = [
        { x: 1340, y: 1102, r: 245 }, // 西湾黑砂秘滩
        { x: 1910, y: 1178, r: 240 }, // 中央天池观景木栈台
        { x: 2615, y: 1316, r: 210 }, // 乘槎河源悬桥
        { x: 2295, y: 1295, r: 120 },
        { x: 1715, y: 1228, r: 90  }, // 天池观景台西畔篝火石灶
        { x: 1472, y: 1205, r: 85  }, // 西崖火山石灯笼
        { x: 2365, y: 1265, r: 85  }, // 东崖火山石灯笼
        { x: 1180, y: 1575, r: 125 },
        { x: 2915, y: 1225, r: 125 },
        { x: 560,  y: 1695, r: 165 },
        { x: 3060, y: 1420, r: 170 }
      ];
      const nearRes = (x, y) => reserved.some(s => Math.hypot(x - s.x, y - s.y) < s.r);

      // 彻底移除违和歪树（2600m 绝顶在高山林线之上）：仅自然散布多面体火山玄武岩与极稀疏雪覆冬草石！
      const interior = [];
      for (let gy = 980; gy <= 1980; gy += 168) {
        for (let gx = 260; gx <= W - 260; gx += 188) {
          const x = gx + (rng() - 0.5) * 90;
          const y = gy + (rng() - 0.5) * 76;
          if (!isWalkableGround(x, y) || y < northRimY(x) + 64 || y > southCliffY(x) - 56) continue;
          if (isInRiverGorge(x, y, 68)) continue;
          if (isInStairCorridor(x, y, stairFlights, 36)) continue;
          if (nearRes(x, y) || distTrail(x, y) < 92) continue;
          if (rng() > 0.38) continue;
          if (interior.some(t => Math.hypot(x - t.x, y - t.y) < 175)) continue;

          const tObj = {
            kind: 'basaltScree',
            variant: Math.floor(rng() * 2),
            x, y,
            scale: 0.78 + rng() * 0.28,
            flip: rng() > 0.5 ? 1 : -1,
            castOblique: true,
            collideR: 22,
            foregroundFade: false
          };
          interior.push(tObj);
          trees.push(tObj);

          if (rng() < 0.28) {
            const ox = x - 44 + (rng() - 0.5) * 28;
            const oy = y + 18 + rng() * 18;
            if (isWalkableGround(ox, oy) && !isInRiverGorge(ox, oy, 48) && !isInStairCorridor(ox, oy, stairFlights, 24) && distTrail(ox, oy) > 74 && !nearRes(ox, oy)) {
              groundProps.push({
                kind: 'stoneGrass',
                x: ox, y: oy, scale: 0.74 + rng() * 0.18, flip: rng() > 0.5 ? 1 : -1
              });
            }
          }
        }
      }
      return { trees, floorPatches, groundProps };
    }

    return {
      id: 'summit',
      name: '天池环崖 · 乘槎河口',
      width: W,
      height: H,
      defaultSpawn: { x: 720, y: 1625 },
      fromCanyonSpawn: { x: 720, y: 1625 },
      fromLakeSpawn: { x: 720, y: 1625 },
      northWallY: northRimY,
      southCliffY,
      isWalkableGround,
      resolveMidCliffCollision,
      getElevation,
      getDisplayAltitudeMeters,
      getWindExposure,
      distTrail,
      stairFlights,
      gatePosts,
      tianchiLake,
      tianchiShore,
      overlookDeck,
      prayerFlagSpans,
      overlookDeck,
      auroraBridge,
      auroraIslet,
      deckLanternPos: { x: 2050, y: 1126 },
      isOnIce,
      chengchaRiver,
      expressChute,
      cairnPos: { x: 1756, y: 1152 },
      outletCairnPos: { x: 2452, y: 1245 },
      passPortals: [
        { x: 560, y: 1695, r: 102, direction: 'down', targetScene: 'canyon', spawnKey: 'fromSummitSpawn', crossingText: '沿火山岩脊 · 下岳桦熔岩大峡谷' }
      ],
      passPortal: { x: 560, y: 1695, r: 102, direction: 'down', targetScene: 'canyon', spawnKey: 'fromSummitSpawn', crossingText: '沿火山岩脊 · 下岳桦熔岩大峡谷' },
      treasures: [
        { id: 'summitShoreJade',     x: 1340, y: 1102, kind: 'relic',    windReveal: false, discovered: true,  harvested: false, glintPhase: 0.8 },
        { id: 'summitObsidian',      x: 2295, y: 1295, kind: 'obsidian', windReveal: true,  discovered: false, harvested: false, glintPhase: 1.6 },
        { id: 'summitOutletJade',    x: 2915, y: 1225, kind: 'relic',    windReveal: true,  discovered: false, harvested: false, glintPhase: 3.1 },
        { id: 'summitSouthObsidian', x: 1180, y: 1575, kind: 'obsidian', windReveal: true,  discovered: false, harvested: false, glintPhase: 4.8 }
      ],
      createBackdropCanvas,
      createTerrainCanvas,
      buildLayout
    };
  }

  NS.Scenes = {
    buildValleyScene,
    buildLakeScene,
    buildCanyonScene,
    buildSummitScene,
    sampleChuteAtDist
  };
})(window.Changbai2D);
