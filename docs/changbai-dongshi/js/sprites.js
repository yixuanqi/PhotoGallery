window.Changbai2D = window.Changbai2D || {};

(function (NS) {
  'use strict';

  const { seededRng } = NS.Noise;

  const INK = '#3b2f37';
  const INK_PINE = '#233b40';
  const SNOW_HI = '#fffdf8';
  const SNOW_EDGE = '#bfd6ee';
  const SNOW_LINE = '#7f9dc0';

  const galleryList = [];
  const shadowSources = []; // 支持随清晨/正午/暮色实时刷新阴影色相

  function stroke(ctx, color = INK, width = 5.0) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  function line(ctx, x1, y1, x2, y2, color = INK, width = 5.0) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    stroke(ctx, color, width);
  }

  function curve(ctx, pts, color = INK, width = 5.0) {
    if (pts.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i][0] + pts[i + 1][0]) * 0.5;
      const my = (pts[i][1] + pts[i + 1][1]) * 0.5;
      ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last[0], last[1]);
    stroke(ctx, color, width);
  }

  // 生成“根部清晰、影梢柔淡”的水彩剪影缓存（彻底消除长影僵硬拉丝感）
  function renderShadowCanvas(targetCanvas, srcCanvas, anchorY, rgbStr) {
    const sctx = targetCanvas.getContext('2d');
    sctx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
    sctx.globalCompositeOperation = 'source-over';
    sctx.drawImage(srcCanvas, 0, 0);

    // 仅在实体像素内填入由根部到顶梢柔和淡出的纯色渐变
    sctx.globalCompositeOperation = 'source-in';
    const g = sctx.createLinearGradient(0, anchorY, 0, 0);
    g.addColorStop(0.0, `rgba(${rgbStr}, 0.96)`);
    g.addColorStop(0.55, `rgba(${rgbStr}, 0.72)`);
    g.addColorStop(1.0, `rgba(${rgbStr}, 0.30)`);
    sctx.fillStyle = g;
    sctx.fillRect(0, 0, targetCanvas.width, targetCanvas.height);
    sctx.globalCompositeOperation = 'source-over';
  }

  function createShadowHandle(srcCanvas, anchorY) {
    const sc = document.createElement('canvas');
    sc.width = srcCanvas.width;
    sc.height = srcCanvas.height;
    renderShadowCanvas(sc, srcCanvas, anchorY, '122, 156, 199');
    shadowSources.push({ target: sc, src: srcCanvas, anchorY });
    return sc;
  }

  function recolorAllShadows(rgbStr) {
    for (let i = 0; i < shadowSources.length; i++) {
      const s = shadowSources[i];
      renderShadowCanvas(s.target, s.src, s.anchorY, rgbStr);
    }
  }

  function packSprite(name, canvas, anchorX, anchorY, scale = 0.5, registerGallery = true) {
    const shadow = createShadowHandle(canvas, anchorY);
    if (registerGallery) {
      galleryList.push({ name, canvas });
    }
    return { canvas, shadow, w: canvas.width, h: canvas.height, anchorX, anchorY, scale };
  }

  // 预缓存接触软影 & 暖光晕（主循环零 createRadialGradient 分配！）
  function buildSoftDisk(r, g, b, innerA, midA) {
    const c = document.createElement('canvas');
    c.width = c.height = 160;
    const ctx = c.getContext('2d');
    const grad = ctx.createRadialGradient(80, 80, 4, 80, 80, 78);
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${innerA})`);
    grad.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, ${midA})`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 160, 160);
    return c;
  }

  function tracePineTier(ctx, cx, cy, hw, h, scallops, lean, rng) {
    const topY = cy - h;
    ctx.beginPath();
    ctx.moveTo(cx + lean, topY);
    ctx.bezierCurveTo(cx + hw * 0.45 + lean, topY + h * 0.34, cx + hw * 0.96, cy - h * 0.25, cx + hw, cy - 8);
    const segW = (hw * 2) / scallops;
    for (let i = 0; i < scallops; i++) {
      const rx = cx + hw - i * segW;
      const lx = rx - segW;
      const mx = (rx + lx) * 0.5;
      const dip = 16 + (i === Math.floor(scallops / 2) ? 8 : 0) + (rng() - 0.5) * 6;
      ctx.quadraticCurveTo(mx, cy + dip, lx, cy - (i === scallops - 1 ? 8 : 2));
    }
    ctx.bezierCurveTo(cx - hw * 0.96, cy - h * 0.25, cx - hw * 0.45 + lean, topY + h * 0.34, cx + lean, topY);
    ctx.closePath();
  }

  // 有机柔和树根雪领（彻底消除死板水平截断底边，底部柔和融入雪地）
  function drawSoftBaseSnowCollar(ctx, cx, baseY, rx, ry) {
    ctx.save();
    const g = ctx.createLinearGradient(cx, baseY - ry, cx, baseY + ry * 0.85);
    g.addColorStop(0.0, SNOW_HI);
    g.addColorStop(0.62, '#eef5fc');
    g.addColorStop(1.0, 'rgba(232, 243, 253, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx - rx, baseY + 1);
    ctx.bezierCurveTo(cx - rx * 0.86, baseY - ry * 1.12, cx - rx * 0.26, baseY - ry * 1.05, cx + rx * 0.04, baseY - ry * 0.82);
    ctx.bezierCurveTo(cx + rx * 0.36, baseY - ry * 1.02, cx + rx * 0.86, baseY - ry * 0.88, cx + rx, baseY + 1);
    ctx.quadraticCurveTo(cx, baseY + ry * 0.72, cx - rx, baseY + 1);
    ctx.closePath();
    ctx.fill();

    // 仅轻勾顶部受光雪脊线，绝不画底部横切线
    ctx.strokeStyle = 'rgba(127, 157, 192, 0.72)';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - rx * 0.84, baseY - ry * 0.22);
    ctx.bezierCurveTo(cx - rx * 0.65, baseY - ry * 1.05, cx - rx * 0.20, baseY - ry * 1.00, cx + rx * 0.04, baseY - ry * 0.80);
    ctx.bezierCurveTo(cx + rx * 0.34, baseY - ry * 0.96, cx + rx * 0.72, baseY - ry * 0.76, cx + rx * 0.86, baseY - ry * 0.16);
    ctx.stroke();
    ctx.restore();
  }

  // 贴合红松每一层真实波浪轮廓的手绘积雪披肩（strictly clipped to tracePineTier，彻底杜绝浮空椭圆！）
  function paintPineTierSnowMantle(ctx, tx, t, lean, tierRngSeed, coverage, heavyMode, outlineW = 5.4) {
    const rShape = seededRng(tierRngSeed);
    const rWave = seededRng(tierRngSeed + 713);
    const snowBot = t.y - t.h * (1 - coverage);

    ctx.save();
    tracePineTier(ctx, tx, t.y, t.hw, t.h, t.sc, lean, rShape);
    ctx.clip();

    ctx.beginPath();
    ctx.moveTo(tx - t.hw - 14, t.y - t.h - 12);
    ctx.lineTo(tx + t.hw + 14, t.y - t.h - 12);
    ctx.lineTo(tx + t.hw + 14, snowBot + 10);
    const waves = t.sc + 1;
    const segW = (t.hw * 2) / waves;
    for (let i = 0; i < waves; i++) {
      const rx = tx + t.hw - i * segW;
      const lx = rx - segW;
      const mx = (rx + lx) * 0.5;
      const baseDrop = heavyMode ? (i % 2 === 0 ? 28 : 15) : (i % 2 === 0 ? 21 : 9);
      const drop = baseDrop + (rWave() - 0.5) * 6;
      ctx.quadraticCurveTo(mx, snowBot + drop, lx, snowBot + (heavyMode ? 5 : 2));
    }
    ctx.closePath();

    // 背阴蓝灰厚雪底沿
    ctx.fillStyle = SNOW_EDGE;
    ctx.fill();
    // 受光奶油白雪主体
    ctx.save();
    ctx.translate(-3, heavyMode ? -12 : -9);
    ctx.fillStyle = SNOW_HI;
    ctx.fill();
    ctx.restore();
    // 手绘波浪雪缘线
    stroke(ctx, SNOW_LINE, heavyMode ? 3.2 : 2.8);
    ctx.restore();

    // 重雪态额外在枝檐下沿挂上几颗精致晶莹小冰凌（贴合松枝轮廓！）
    if (heavyMode) {
      const rIce = seededRng(tierRngSeed + 999);
      const icicleCount = Math.max(2, t.sc - 1);
      for (let k = 0; k < icicleCount; k++) {
        const u = (k + 0.5) / icicleCount;
        const ix = tx - t.hw * 0.62 + u * (t.hw * 1.24) + (rIce() - 0.5) * 14;
        const iy = snowBot + 8 + (k % 2 === 0 ? 9 : 4);
        const ih = 11 + rIce() * 10;
        ctx.fillStyle = '#dff2ff';
        ctx.beginPath();
        ctx.moveTo(ix - 3.6, iy);
        ctx.lineTo(ix + 3.6, iy);
        ctx.lineTo(ix, iy + ih);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#628ab5';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }

    // 重描松层墨绿粗轮廓，确保任何雪量下卡通描边都干净利落！
    const rEdge = seededRng(tierRngSeed);
    tracePineTier(ctx, tx, t.y, t.hw, t.h, t.sc, lean, rEdge);
    stroke(ctx, INK_PINE, outlineW);
  }

  // 1. 手绘卡通红松（3 种不对称造型 + 原生贴合轮廓的三阶动态积雪层）
  function buildPine(variant) {
    const W = 380, H = 480;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');

    const cMid = document.createElement('canvas');
    cMid.width = W; cMid.height = H;
    const mCtx = cMid.getContext('2d');

    const cHeavy = document.createElement('canvas');
    cHeavy.width = W; cHeavy.height = H;
    const hCtx = cHeavy.getContext('2d');

    const cx = W * 0.5;
    const baseY = H - 22;
    const lean = variant === 1 ? 14 : (variant === 2 ? -13 : 2);

    ctx.beginPath();
    ctx.moveTo(cx - 24, baseY);
    ctx.quadraticCurveTo(cx - 19, baseY - 58, cx - 16 + lean * 0.3, baseY - 122);
    ctx.lineTo(cx + 16 + lean * 0.3, baseY - 122);
    ctx.quadraticCurveTo(cx + 20, baseY - 58, cx + 26, baseY);
    ctx.closePath();
    ctx.fillStyle = '#7e533c';
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#5c3b2c';
    ctx.fillRect(cx + 4, baseY - 130, 40, 140);
    ctx.restore();
    stroke(ctx, INK, 5.2);

    const tiers = variant === 0
      ? [
          { y: baseY - 82,  hw: 134, h: 142, sc: 5, ox: 0 },
          { y: baseY - 190, hw: 108, h: 138, sc: 4, ox: 3 },
          { y: baseY - 294, hw: 76,  h: 128, sc: 3, ox: 2 }
        ]
      : variant === 1
      ? [
          { y: baseY - 78,  hw: 126, h: 140, sc: 4, ox: -4 },
          { y: baseY - 186, hw: 102, h: 140, sc: 4, ox: 7 },
          { y: baseY - 292, hw: 70,  h: 132, sc: 3, ox: 13 }
        ]
      : [
          { y: baseY - 86,  hw: 140, h: 148, sc: 5, ox: 5 },
          { y: baseY - 200, hw: 106, h: 138, sc: 4, ox: -5 },
          { y: baseY - 304, hw: 72,  h: 124, sc: 3, ox: -11 }
        ];

    tiers.forEach((t, ti) => {
      const tx = cx + t.ox;
      const tierSeed = 800 + variant * 91 + ti * 37;

      // Stage 0 基底：青翠厚实红松针叶 + 树梢薄雪边（晴雪消融或敲落积雪后生动露出青松！）
      ctx.save();
      tracePineTier(ctx, tx, t.y, t.hw, t.h, t.sc, lean * 0.45, seededRng(tierSeed));
      ctx.fillStyle = '#367565';
      ctx.fill();
      ctx.clip();

      ctx.fillStyle = '#24524f';
      ctx.beginPath();
      ctx.ellipse(tx + t.hw * 0.5, t.y - t.h * 0.25, t.hw * 0.78, t.h * 0.85, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1b3f42';
      ctx.fillRect(tx - t.hw - 20, t.y - 14, t.hw * 2 + 40, 44);
      ctx.fillStyle = '#4e9179';
      ctx.beginPath();
      ctx.ellipse(tx - t.hw * 0.35, t.y - t.h * 0.44, t.hw * 0.48, t.h * 0.46, 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Stage 0 轻霜薄雪顶（仅覆树梢 ~26%）
      paintPineTierSnowMantle(ctx, tx, t, lean * 0.45, tierSeed, 0.28, false, 5.4);

      if (ti < 2) {
        const px = tx + (ti === 0 ? -t.hw * 0.36 : t.hw * 0.32);
        const py = t.y - 9;
        ctx.fillStyle = '#a45d39';
        ctx.beginPath();
        ctx.ellipse(px, py, 8.5, 11.5, 0.2, 0, Math.PI * 2);
        ctx.fill();
        stroke(ctx, INK, 3.0);
      }

      // Stage 1 中雪披肩（覆每层 ~60%）与 Stage 2 暴雪厚雪衣（覆每层 ~80% + 枝檐冰凌）
      paintPineTierSnowMantle(mCtx, tx, t, lean * 0.45, tierSeed, 0.60, false, 5.4);
      paintPineTierSnowMantle(hCtx, tx, t, lean * 0.45, tierSeed, 0.80, true, 5.4);
    });

    drawSoftBaseSnowCollar(ctx, cx, baseY, 44, 12);

    const preview = document.createElement('canvas');
    preview.width = W; preview.height = H;
    const pctx = preview.getContext('2d');
    pctx.drawImage(c, 0, 0);
    pctx.drawImage(cMid, 0, 0);
    galleryList.push({ name: '手绘红松 #' + (variant + 1), canvas: preview });

    const packed = packSprite('手绘红松 #' + (variant + 1), c, cx, baseY, 0.52, false);
    packed.snowMid = cMid;
    packed.snowHeavy = cHeavy;
    return packed;
  }

  // 2. 手绘卡通白桦（树干+桦树茸+木梯 / 棉花糖雾凇云团）
  function buildBirch(seed, isHero) {
    const rng = seededRng(seed);
    const W = 400, H = 520;
    const cx = W * 0.45;
    const baseY = H - 22;
    const bend = isHero ? 18 : (rng() - 0.5) * 32;

    function trunkX(t) {
      return cx + Math.sin(t * Math.PI * 0.85) * bend;
    }

    const tc = document.createElement('canvas');
    tc.width = W; tc.height = H;
    const ctx = tc.getContext('2d');

    const segs = 20;
    const lPts = [], rPts = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const y = baseY - t * (H - 140);
      const hw = 24 * (1 - t * 0.46) + (t < 0.1 ? (0.1 - t) * 72 : 0);
      lPts.push([trunkX(t) - hw, y]);
      rPts.push([trunkX(t) + hw, y]);
    }

    [
      { t: 0.54, dx: -78, dy: -62, s: -1 },
      { t: 0.64, dx: 74,  dy: -68, s: 1 },
      { t: 0.80, dx: -64, dy: -56, s: -1 },
      { t: 0.88, dx: 58,  dy: -50, s: 1 }
    ].forEach(b => {
      const sx = trunkX(b.t), sy = baseY - b.t * (H - 140);
      const mx = sx + b.dx * 0.54, my = sy + b.dy * 0.38;
      const ex = sx + b.dx, ey = sy + b.dy;
      curve(ctx, [[sx, sy], [mx, my], [ex, ey]], INK, 12.5);
      curve(ctx, [[sx, sy], [mx, my], [ex, ey]], '#faf4e9', 6.2);
      curve(ctx, [[mx - 3, my - 5], [ex - b.s * 5, ey - 5]], SNOW_HI, 5.0);
    });

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(lPts[0][0], lPts[0][1]);
    lPts.forEach(p => ctx.lineTo(p[0], p[1]));
    for (let i = rPts.length - 1; i >= 0; i--) ctx.lineTo(rPts[i][0], rPts[i][1]);
    ctx.closePath();
    ctx.fillStyle = '#fdf8ef';
    ctx.fill();
    ctx.clip();

    ctx.fillStyle = '#d4dce9';
    ctx.beginPath();
    ctx.moveTo(trunkX(0) + 4, baseY + 6);
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      ctx.lineTo(trunkX(t) + 4, baseY - t * (H - 140));
    }
    for (let i = rPts.length - 1; i >= 0; i--) ctx.lineTo(rPts[i][0] + 10, rPts[i][1]);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#63514f';
    ctx.beginPath();
    ctx.ellipse(trunkX(0), baseY + 4, 34, 42, 0, 0, Math.PI * 2);
    ctx.fill();

    [0.16, 0.25, 0.35, 0.46, 0.58, 0.69, 0.79, 0.89].forEach((mt, idx) => {
      const y = baseY - mt * (H - 140);
      const hw = 24 * (1 - mt * 0.46);
      const side = idx % 2 === 0 ? -1 : 1;
      const mx = trunkX(mt) + side * hw * 0.44;
      ctx.fillStyle = '#4e4044';
      ctx.beginPath();
      ctx.ellipse(mx, y, hw * 0.62, 4.0 + (idx % 2) * 2.0, side * 0.08, 0, Math.PI * 2);
      ctx.fill();
      if (idx === 2 || idx === 5) {
        ctx.fillStyle = '#db9c66';
        ctx.beginPath();
        ctx.ellipse(mx - side * 8, y + 6, hw * 0.42, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    ctx.restore();

    curve(ctx, lPts, INK, 5.2);
    curve(ctx, rPts, INK, 5.2);

    if (isHero) {
      const ct = 0.64;
      const chX = trunkX(ct) + 18;
      const chY = baseY - ct * (H - 140);

      ctx.fillStyle = '#332422';
      ctx.beginPath();
      ctx.arc(chX + 8, chY, 21, 0, Math.PI * 2);
      ctx.arc(chX - 2, chY + 11, 14, 0, Math.PI * 2);
      ctx.fill();
      stroke(ctx, INK, 4.6);

      curve(ctx, [[chX - 4, chY - 2], [chX + 8, chY + 3], [chX + 19, chY - 3]], '#f29538', 4.8);
      curve(ctx, [[chX + 6, chY - 9], [chX + 8, chY + 8]], '#ffd26e', 2.8);
      ctx.fillStyle = SNOW_HI;
      ctx.beginPath();
      ctx.ellipse(chX + 8, chY - 17, 16, 6.5, 0.08, 0, Math.PI * 2);
      ctx.fill();
      stroke(ctx, SNOW_LINE, 2.8);

      const ry = chY + 44;
      const rx = trunkX(ct - 0.1);
      curve(ctx, [[rx - 19, ry], [rx, ry + 5], [rx + 19, ry - 2]], '#dc3d30', 6.0);
      curve(ctx, [[rx + 15, ry], [rx + 25, ry + 18], [rx + 19, ry + 34]], '#dc3d30', 4.8);
      curve(ctx, [[rx + 14, ry + 2], [rx + 31, ry + 14], [rx + 35, ry + 28]], '#f25b49', 3.8);

      const topX = chX + 18, topY = chY + 20;
      const botX = cx + 92, botY = baseY - 2;
      const gap = 26;
      line(ctx, topX, topY, botX, botY, INK, 12.5);
      line(ctx, topX, topY, botX, botY, '#b67c4b', 7.0);
      line(ctx, topX + gap, topY + 4, botX + gap, botY + 3, INK, 12.5);
      line(ctx, topX + gap, topY + 4, botX + gap, botY + 3, '#9a6337', 7.0);
      for (let r = 1; r <= 7; r++) {
        const u = r / 7.8;
        const x1 = topX + (botX - topX) * u;
        const y1 = topY + (botY - topY) * u;
        const x2 = x1 + gap;
        const y2 = y1 + 3.5;
        line(ctx, x1 - 3, y1, x2 + 3, y2, INK, 11.0);
        line(ctx, x1 - 3, y1, x2 + 3, y2, '#cd925c', 5.8);
        line(ctx, x1 + 2, y1 - 2.8, x2 - 2, y2 - 2.8, SNOW_HI, 2.8);
      }
    }

    drawSoftBaseSnowCollar(ctx, trunkX(0), baseY, 40, 11);

    const cc = document.createElement('canvas');
    cc.width = W; cc.height = H;
    const cctx = cc.getContext('2d');
    const crX = trunkX(0.95);
    const crY = 122;

    const puffs = [
      { x: crX - 74, y: crY + 24, r: 44 },
      { x: crX + 74, y: crY + 18, r: 46 },
      { x: crX - 40, y: crY - 24, r: 52 },
      { x: crX + 40, y: crY - 20, r: 50 },
      { x: crX,      y: crY - 44, r: 56 },
      { x: crX,      y: crY + 16, r: 54 }
    ];

    cctx.fillStyle = '#7591b2';
    puffs.forEach(p => { cctx.beginPath(); cctx.arc(p.x, p.y, p.r + 5.2, 0, Math.PI * 2); cctx.fill(); });
    cctx.fillStyle = '#d0e2f6';
    puffs.forEach(p => { cctx.beginPath(); cctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); cctx.fill(); });
    cctx.fillStyle = '#fdfaf4';
    puffs.forEach(p => { cctx.beginPath(); cctx.arc(p.x - 6, p.y - 8, p.r * 0.88, 0, Math.PI * 2); cctx.fill(); });

    [
      [crX - 54, crY + 12], [crX - 22, crY - 36], [crX + 30, crY - 12],
      [crX + 60, crY + 22], [crX - 6, crY + 16], [crX + 16, crY - 48],
      [crX - 76, crY + 32], [crX + 48, crY - 32]
    ].forEach(([lx, ly], idx) => {
      cctx.save();
      cctx.translate(lx, ly);
      cctx.rotate(idx % 2 === 0 ? 0.5 : -0.6);
      cctx.fillStyle = idx % 2 === 0 ? '#f2a743' : '#e27b3c';
      cctx.beginPath();
      cctx.ellipse(0, 0, 9.5, 5.8, 0, 0, Math.PI * 2);
      cctx.fill();
      stroke(cctx, INK, 2.6);
      cctx.restore();
    });

    const merged = document.createElement('canvas');
    merged.width = W; merged.height = H;
    const mctx = merged.getContext('2d');
    mctx.drawImage(tc, 0, 0);
    mctx.drawImage(cc, 0, 0);
    galleryList.push({ name: isHero ? '地标白桦（桦树茸+木梯）' : '手绘卡通白桦', canvas: merged });

    // 贴合白桦 6 团云冠轮廓的暴雪厚雾凇雪帽层
    const cHeavy = document.createElement('canvas');
    cHeavy.width = W; cHeavy.height = H;
    const hctx = cHeavy.getContext('2d');
    const topPuffs = [
      { x: crX - 40, y: crY - 30, rx: 46, ry: 28 },
      { x: crX + 40, y: crY - 26, rx: 45, ry: 27 },
      { x: crX,      y: crY - 52, rx: 52, ry: 32 },
      { x: crX - 72, y: crY + 12, rx: 36, ry: 22 },
      { x: crX + 72, y: crY + 8,  rx: 38, ry: 23 }
    ];
    hctx.fillStyle = '#7591b2';
    topPuffs.forEach(p => { hctx.beginPath(); hctx.ellipse(p.x, p.y, p.rx + 4.4, p.ry + 4.4, 0, 0, Math.PI * 2); hctx.fill(); });
    hctx.fillStyle = SNOW_EDGE;
    topPuffs.forEach(p => { hctx.beginPath(); hctx.ellipse(p.x, p.y + 2, p.rx, p.ry, 0, 0, Math.PI * 2); hctx.fill(); });
    hctx.fillStyle = SNOW_HI;
    topPuffs.forEach(p => { hctx.beginPath(); hctx.ellipse(p.x - 3, p.y - 4, p.rx * 0.92, p.ry * 0.84, 0, 0, Math.PI * 2); hctx.fill(); });

    const canopyPacked = packSprite('birchCanopy', cc, trunkX(0), baseY, 0.52, false);
    canopyPacked.snowHeavy = cHeavy;

    return {
      trunk: packSprite('birchTrunk', tc, trunkX(0), baseY, 0.52, false),
      canopy: canopyPacked,
      fullShadow: createShadowHandle(merged, baseY)
    };
  }

  // 3. 爷爷的童话圆木雪屋
  function buildCabin() {
    const W = 500, H = 410;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const baseY = H - 36;

    ctx.fillStyle = '#8d7d7e';
    ctx.beginPath(); ctx.roundRect(334, 48, 44, 98, 8); ctx.fill();
    stroke(ctx, INK, 5.5);
    ctx.fillStyle = SNOW_HI;
    ctx.beginPath(); ctx.ellipse(356, 48, 29, 11, 0, 0, Math.PI * 2); ctx.fill();
    stroke(ctx, SNOW_LINE, 4.0);

    ctx.fillStyle = '#aa7149';
    ctx.beginPath(); ctx.roundRect(92, 184, 316, 188, 10); ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#875435';
    ctx.fillRect(292, 184, 120, 190);
    for (let y = 208; y < 366; y += 26) {
      line(ctx, 92, y, 408, y, '#593622', 3.4);
    }
    ctx.restore();
    stroke(ctx, INK, 6.0);

    const wx = 138, wy = 218, ww = 90, wh = 78;
    ctx.fillStyle = '#ffd97d';
    ctx.beginPath(); ctx.roundRect(wx, wy, ww, wh, 8); ctx.fill();
    ctx.fillStyle = '#fff2c4';
    ctx.fillRect(wx + 9, wy + 9, ww * 0.42, wh * 0.42);
    stroke(ctx, '#4f3022', 6.2);
    line(ctx, wx + ww * 0.5, wy, wx + ww * 0.5, wy + wh, '#4f3022', 5.4);
    line(ctx, wx, wy + wh * 0.5, wx + ww, wy + wh * 0.5, '#4f3022', 5.4);
    ctx.fillStyle = SNOW_HI;
    ctx.beginPath(); ctx.roundRect(wx - 8, wy + wh - 6, ww + 16, 16, 8); ctx.fill();
    stroke(ctx, SNOW_LINE, 3.6);

    ctx.fillStyle = '#6f422a';
    ctx.beginPath(); ctx.roundRect(272, 222, 78, 150, 12); ctx.fill();
    stroke(ctx, INK, 5.4);
    ctx.fillStyle = '#f5c35e';
    ctx.beginPath(); ctx.arc(334, 298, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e84738';
    ctx.beginPath(); ctx.ellipse(311, 202, 14, 17, 0, 0, Math.PI * 2); ctx.fill();
    stroke(ctx, INK, 4.0);

    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 3; col++) {
        const lx = 56 + col * 16 + row * 8;
        const ly = 356 - row * 15;
        ctx.fillStyle = '#d7a06a';
        ctx.beginPath(); ctx.arc(lx, ly, 9, 0, Math.PI * 2); ctx.fill();
        stroke(ctx, INK, 3.6);
      }
    }

    ctx.beginPath();
    ctx.moveTo(46, 194);
    ctx.quadraticCurveTo(144, 102, 250, 56);
    ctx.quadraticCurveTo(356, 102, 454, 194);
    ctx.quadraticCurveTo(438, 218, 406, 204);
    ctx.quadraticCurveTo(330, 226, 250, 202);
    ctx.quadraticCurveTo(170, 226, 94, 204);
    ctx.quadraticCurveTo(60, 218, 46, 194);
    ctx.closePath();
    ctx.fillStyle = SNOW_EDGE;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.translate(-4, -12);
    ctx.fillStyle = SNOW_HI;
    ctx.fill();
    ctx.restore();
    stroke(ctx, INK, 5.8);

    [82, 104, 134, 376, 404, 424].forEach((ix, idx) => {
      const ih = 14 + (idx % 3) * 8;
      ctx.fillStyle = '#ddf0ff';
      ctx.beginPath();
      ctx.moveTo(ix - 4, 206); ctx.lineTo(ix + 4, 206); ctx.lineTo(ix, 206 + ih);
      ctx.closePath(); ctx.fill();
      stroke(ctx, SNOW_LINE, 2.2);
    });

    ctx.fillStyle = SNOW_HI;
    ctx.beginPath(); ctx.ellipse(250, baseY + 4, 186, 20, 0, Math.PI, Math.PI * 2); ctx.fill();
    stroke(ctx, SNOW_LINE, 3.8);

    return packSprite('爷爷的童话木屋', c, 250, baseY, 0.56);
  }

  // 4. Q 版采参主角
  function buildPlayer() {
    const W = 260, H = 290;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const cx = W * 0.5;
    const baseY = H - 22;

    line(ctx, cx + 48, 38, cx + 32, baseY - 2, INK, 11.5);
    line(ctx, cx + 48, 38, cx + 32, baseY - 2, '#aa7348', 6.2);
    curve(ctx, [[cx + 46, 66], [cx + 68, 74], [cx + 78, 96]], INK, 8.0);
    curve(ctx, [[cx + 46, 66], [cx + 68, 74], [cx + 78, 96]], '#e44436', 4.4);
    curve(ctx, [[cx + 45, 68], [cx + 59, 90], [cx + 65, 108]], '#f2604b', 3.8);
    [[cx + 68, 80], [cx + 61, 94]].forEach(([gx, gy]) => {
      ctx.fillStyle = '#f6c050';
      ctx.beginPath(); ctx.arc(gx, gy, 7.2, 0, Math.PI * 2); ctx.fill();
      stroke(ctx, INK, 2.8);
      ctx.fillStyle = '#6b471a';
      ctx.fillRect(gx - 2, gy - 2, 4, 4);
    });

    [cx - 19, cx + 17].forEach(bx => {
      ctx.fillStyle = '#5e3e33';
      ctx.beginPath(); ctx.ellipse(bx, baseY - 8, 16, 12, 0, 0, Math.PI * 2); ctx.fill();
      stroke(ctx, INK, 4.8);
      ctx.fillStyle = '#faf3e6';
      ctx.beginPath(); ctx.ellipse(bx, baseY - 17, 14, 5.5, 0, 0, Math.PI * 2); ctx.fill();
      stroke(ctx, INK, 3.4);
    });

    ctx.fillStyle = '#3f6d91';
    ctx.beginPath();
    ctx.moveTo(cx - 36, 150);
    ctx.quadraticCurveTo(cx - 53, 206, cx - 44, 242);
    ctx.quadraticCurveTo(cx, 255, cx + 44, 242);
    ctx.quadraticCurveTo(cx + 53, 206, cx + 36, 150);
    ctx.closePath();
    ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = '#2d5272';
    ctx.fillRect(cx + 8, 146, 56, 120);
    ctx.restore();
    stroke(ctx, INK, 5.2);

    ctx.fillStyle = '#fcf5e7';
    ctx.beginPath(); ctx.roundRect(cx - 46, 230, 92, 16, 8); ctx.fill();
    stroke(ctx, INK, 4.2);
    ctx.beginPath(); ctx.roundRect(cx - 6.5, 156, 13, 76, 5); ctx.fill();
    stroke(ctx, INK, 3.4);
    [176, 196, 216].forEach(y => {
      ctx.fillStyle = '#e04c3d';
      ctx.beginPath(); ctx.arc(cx, y, 4.0, 0, Math.PI * 2); ctx.fill();
    });

    [[-46, 186, 0.36, -54, 205], [46, 182, -0.36, 54, 200]].forEach(([ax, ay, rot, hx, hy]) => {
      ctx.fillStyle = '#3f6d91';
      ctx.beginPath(); ctx.ellipse(cx + ax, ay, 15, 22, rot, 0, Math.PI * 2); ctx.fill();
      stroke(ctx, INK, 4.8);
      ctx.fillStyle = '#e24f3e';
      ctx.beginPath(); ctx.arc(cx + hx, hy, 11.5, 0, Math.PI * 2); ctx.fill();
      stroke(ctx, INK, 4.2);
    });

    const lx = cx - 61, ly = 224;
    ctx.fillStyle = '#ffce6e';
    ctx.beginPath(); ctx.roundRect(lx - 9.5, ly - 11.5, 19, 23, 7); ctx.fill();
    stroke(ctx, INK, 4.0);
    ctx.fillStyle = '#fff9de';
    ctx.beginPath(); ctx.arc(lx - 2, ly - 2, 4.8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#63412d';
    ctx.fillRect(lx - 10.5, ly - 14.5, 21, 5.5);
    ctx.fillRect(lx - 9.5, ly + 9.5, 19, 5.5);

    ctx.fillStyle = '#e24938';
    ctx.beginPath(); ctx.ellipse(cx, 148, 40, 15, 0, 0, Math.PI * 2); ctx.fill();
    stroke(ctx, INK, 4.8);
    ctx.fillStyle = '#f1604c';
    ctx.beginPath(); ctx.roundRect(cx - 26, 150, 19, 40, 8); ctx.fill();
    stroke(ctx, INK, 4.2);

    ctx.fillStyle = '#ffe4c9';
    ctx.beginPath(); ctx.arc(cx, 105, 38, 0, Math.PI * 2); ctx.fill();
    stroke(ctx, INK, 5.2);
    ctx.fillStyle = 'rgba(244, 118, 106, 0.56)';
    ctx.beginPath(); ctx.ellipse(cx - 20, 113, 9.5, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + 20, 113, 9.5, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(cx - 13, 103, 4.3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 13, 103, 4.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(cx - 14.5, 101.2, 1.7, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 11.5, 101.2, 1.7, 0, Math.PI * 2); ctx.fill();
    curve(ctx, [[cx - 6.5, 117], [cx, 121], [cx + 6.5, 117]], '#75463c', 3.0);

    ctx.fillStyle = '#9c613d';
    ctx.beginPath(); ctx.arc(cx, 90, 44, Math.PI, Math.PI * 2); ctx.fill();
    stroke(ctx, INK, 5.2);
    [[-40, 109, 0.14], [40, 109, -0.14]].forEach(([ex, ey, rot]) => {
      ctx.fillStyle = '#f9f1e3';
      ctx.beginPath(); ctx.ellipse(cx + ex, ey, 14, 25, rot, 0, Math.PI * 2); ctx.fill();
      stroke(ctx, INK, 4.8);
    });
    ctx.fillStyle = '#fdf7ec';
    ctx.beginPath(); ctx.roundRect(cx - 42, 66, 84, 27, 13); ctx.fill();
    stroke(ctx, INK, 5.0);
    ctx.fillStyle = '#f6efe3';
    ctx.beginPath(); ctx.arc(cx, 44, 11.5, 0, Math.PI * 2); ctx.fill();
    stroke(ctx, INK, 4.4);

    return packSprite('Q版主角旅人', c, cx, baseY, 0.34);
  }

  // 5. 小土狗「大黄」
  function buildDog() {
    const W = 210, H = 190;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const baseY = H - 20;

    ctx.fillStyle = '#ef9c47';
    ctx.beginPath(); ctx.arc(44, 94, 21, 0, Math.PI * 2); ctx.fill();
    stroke(ctx, INK, 4.8);
    ctx.fillStyle = '#fff1d8';
    ctx.beginPath(); ctx.arc(39, 89, 10.5, 0, Math.PI * 2); ctx.fill();

    [68, 89, 118, 139].forEach(x => {
      ctx.fillStyle = '#dc8638';
      ctx.beginPath(); ctx.roundRect(x - 8.5, 126, 17, 38, 8.5); ctx.fill();
      stroke(ctx, INK, 4.5);
      ctx.fillStyle = '#fff1d8';
      ctx.beginPath(); ctx.ellipse(x, baseY - 8, 9.5, 6, 0, 0, Math.PI * 2); ctx.fill();
    });

    ctx.fillStyle = '#f29f4a';
    ctx.beginPath(); ctx.ellipse(100, 116, 50, 31, -0.05, 0, Math.PI * 2); ctx.fill();
    stroke(ctx, INK, 5.2);
    ctx.fillStyle = '#fff1d8';
    ctx.beginPath(); ctx.ellipse(112, 130, 32, 16, -0.08, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#e24538';
    ctx.beginPath(); ctx.ellipse(137, 104, 16, 24, 0.35, 0, Math.PI * 2); ctx.fill();
    stroke(ctx, INK, 4.6);

    ctx.fillStyle = '#f6a550';
    ctx.beginPath(); ctx.arc(149, 83, 33, 0, Math.PI * 2); ctx.fill();
    stroke(ctx, INK, 5.2);

    ctx.fillStyle = '#e58e3c';
    ctx.beginPath(); ctx.moveTo(122, 60); ctx.lineTo(132, 33); ctx.lineTo(149, 52); ctx.closePath(); ctx.fill();
    stroke(ctx, INK, 4.8);
    ctx.beginPath(); ctx.moveTo(151, 54); ctx.lineTo(169, 35); ctx.lineTo(175, 64); ctx.closePath(); ctx.fill();
    stroke(ctx, INK, 4.8);

    ctx.fillStyle = '#fff3dc';
    ctx.beginPath(); ctx.ellipse(159, 94, 23, 16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(244, 124, 114, 0.5)';
    ctx.beginPath(); ctx.arc(141, 94, 6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(173, 94, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(145, 79, 4.0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(165, 80, 4.0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(167, 92, 5.5, 4.0, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(143.5, 77.5, 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(163.5, 78.5, 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3dc';
    ctx.beginPath(); ctx.arc(143, 70, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(163, 71, 3.6, 0, Math.PI * 2); ctx.fill();

    return packSprite('小土狗「大黄」', c, 108, baseY, 0.30);
  }

  // 6. 桦木爬犁（轻装 / 满载折叠木梯）
  function buildSled(heavy) {
    const W = 260, H = 195;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const baseY = H - 22;

    ctx.fillStyle = '#dba569';
    ctx.beginPath(); ctx.roundRect(44, 64, 72, 62, 13); ctx.fill();
    stroke(ctx, INK, 5.0);
    for (let y = 80; y <= 112; y += 14) line(ctx, 50, y, 110, y, '#9d6c3e', 3.2);
    ctx.fillStyle = '#4e9485';
    ctx.beginPath(); ctx.ellipse(84, 59, 21, 13, -0.18, 0, Math.PI * 2); ctx.fill();
    stroke(ctx, INK, 4.4);
    line(ctx, 73, 57, 94, 53, '#a9e6d2', 3.2);

    ctx.fillStyle = '#e24b3d';
    ctx.beginPath(); ctx.ellipse(142, 99, 28, 24, -0.08, 0, Math.PI * 2); ctx.fill();
    stroke(ctx, INK, 5.0);
    curve(ctx, [[130, 78], [142, 99], [156, 118]], '#f8d26c', 4.2);

    if (heavy) {
      line(ctx, 22, 46, 206, 62, INK, 11.5);
      line(ctx, 22, 46, 206, 62, '#b97e4c', 6.5);
      line(ctx, 20, 62, 204, 78, INK, 11.5);
      line(ctx, 20, 62, 204, 78, '#9d6639', 6.5);
      for (let i = 0; i < 6; i++) {
        const u = 0.1 + i * 0.16;
        const rx = 22 + (206 - 22) * u;
        const ry = 46 + (62 - 46) * u;
        line(ctx, rx, ry, rx - 2, ry + 16, INK, 9.5);
        line(ctx, rx, ry, rx - 2, ry + 16, '#d0945d', 4.8);
      }
    }

    ctx.fillStyle = '#a76b40';
    ctx.beginPath(); ctx.roundRect(30, 120, 158, 17, 7); ctx.fill();
    stroke(ctx, INK, 5.0);
    [56, 110, 162].forEach(x => {
      line(ctx, x, 137, x, 158, INK, 11.5);
      line(ctx, x, 137, x, 158, '#875331', 5.8);
    });
    curve(ctx, [[24, 162], [172, 162], [212, 150], [228, 122]], INK, 13.5);
    curve(ctx, [[24, 162], [172, 162], [212, 150], [228, 122]], '#bc7d4d', 7.2);

    return packSprite(heavy ? '满载木梯爬犁' : '轻装桦木爬犁', c, 122, baseY, 0.34, true);
  }

  // 7. 雪岩 / 天然盐碱石（附落角示范）
  function buildRock(isSaltLick) {
    const W = 240, H = 170;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const baseY = H - 24;

    function traceRockBody() {
      ctx.beginPath();
      ctx.moveTo(28, baseY);
      ctx.quadraticCurveTo(24, 58, 92, 42);
      ctx.quadraticCurveTo(164, 30, 198, 76);
      ctx.quadraticCurveTo(214, 112, 202, baseY);
      ctx.closePath();
    }

    ctx.save();
    traceRockBody();
    ctx.fillStyle = isSaltLick ? '#8d96a6' : '#738296';
    ctx.fill();
    ctx.clip();

    ctx.fillStyle = isSaltLick ? '#6b7588' : '#556378';
    ctx.fillRect(122, 24, 100, 140);

    if (isSaltLick) {
      ctx.fillStyle = 'rgba(248, 251, 255, 0.72)';
      ctx.beginPath(); ctx.ellipse(84, 104, 34, 18, -0.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(132, 116, 26, 14, 0.25, 0, Math.PI * 2); ctx.fill();
    }

    ctx.fillStyle = SNOW_EDGE;
    ctx.beginPath(); ctx.ellipse(108, 54, 72, 26, -0.05, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = SNOW_HI;
    ctx.beginPath(); ctx.ellipse(104, 46, 68, 22, -0.05, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    traceRockBody();
    stroke(ctx, INK, 5.5);

    if (isSaltLick) {
      curve(ctx, [[156, baseY + 6], [186, baseY + 4], [216, baseY - 12]], INK, 9.0);
      curve(ctx, [[156, baseY + 6], [186, baseY + 4], [216, baseY - 12]], '#d8b484', 4.6);
      curve(ctx, [[184, baseY + 3], [194, baseY - 16]], INK, 7.5);
      curve(ctx, [[184, baseY + 3], [194, baseY - 16]], '#e4c498', 3.8);
    }

    return packSprite(isSaltLick ? '天然盐碱石（附落角示范）' : '手绘雪岩', c, 116, baseY, 0.44);
  }

  // 8. 红果雪灌木、老树桩、放山红布路标桩、倒伏雪木
  function buildBerryBush(seed) {
    const rng = seededRng(seed);
    const W = 180, H = 150;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const baseY = H - 22;

    const blobs = [[56, 94, 34], [124, 94, 34], [90, 68, 40]];
    ctx.fillStyle = INK_PINE;
    blobs.forEach(([x, y, r]) => { ctx.beginPath(); ctx.arc(x, y, r + 5.2, 0, Math.PI * 2); ctx.fill(); });
    ctx.fillStyle = '#316d60';
    blobs.forEach(([x, y, r]) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); });
    ctx.fillStyle = '#4a907a';
    blobs.forEach(([x, y, r]) => { ctx.beginPath(); ctx.arc(x - 5, y - 6, r * 0.78, 0, Math.PI * 2); ctx.fill(); });

    // 鲜亮小红果（晴雪时全部清晰可见！）
    for (let i = 0; i < 6; i++) {
      const bx = 52 + rng() * 76;
      const by = 72 + rng() * 34;
      ctx.fillStyle = '#eb4b3d';
      ctx.beginPath(); ctx.arc(bx, by, 6.2, 0, Math.PI * 2); ctx.fill();
      stroke(ctx, INK, 2.6);
      ctx.fillStyle = '#ffd8ce';
      ctx.beginPath(); ctx.arc(bx - 2, by - 2, 1.8, 0, Math.PI * 2); ctx.fill();
    }

    // 构建贴合灌木三圆簇轮廓的雪披层（snowMid 轻雪帽 / snowHeavy 厚雪被）
    function makeBushSnowLayer(dropY, extraTop) {
      const sc = document.createElement('canvas');
      sc.width = W; sc.height = H;
      const sctx = sc.getContext('2d');

      // 先裁切到三团灌木实体内，绘出自然垂挂的波浪奶油雪被
      sctx.save();
      sctx.beginPath();
      blobs.forEach(([x, y, r]) => {
        sctx.moveTo(x + r + extraTop, y);
        sctx.arc(x, y, r + extraTop, 0, Math.PI * 2);
      });
      sctx.clip();

      sctx.beginPath();
      sctx.moveTo(10, 8);
      sctx.lineTo(170, 8);
      sctx.lineTo(170, dropY);
      sctx.quadraticCurveTo(138, dropY + 14, 114, dropY + 2);
      sctx.quadraticCurveTo(90, dropY + 18, 66, dropY + 3);
      sctx.quadraticCurveTo(42, dropY + 14, 10, dropY);
      sctx.closePath();
      sctx.fillStyle = SNOW_EDGE;
      sctx.fill();
      sctx.save();
      sctx.translate(-2, -7);
      sctx.fillStyle = SNOW_HI;
      sctx.fill();
      sctx.restore();
      stroke(sctx, SNOW_LINE, 3.0);
      sctx.restore();

      // 顶部圆弧轮廓补描，保持与灌木一致的卡通手绘描边质感
      sctx.strokeStyle = INK_PINE;
      sctx.lineWidth = 4.2;
      sctx.lineCap = 'round';
      sctx.beginPath();
      sctx.arc(90, 68, 40 + extraTop, Math.PI * 1.12, Math.PI * 1.88);
      sctx.stroke();
      return sc;
    }

    const cMid = makeBushSnowLayer(62, 1.5);
    const cHeavy = makeBushSnowLayer(84, 3.0);

    const preview = document.createElement('canvas');
    preview.width = W; preview.height = H;
    const pctx = preview.getContext('2d');
    pctx.drawImage(c, 0, 0);
    pctx.drawImage(cMid, 0, 0);
    galleryList.push({ name: '红果雪灌木', canvas: preview });

    const packed = packSprite('红果雪灌木', c, 90, baseY, 0.42, false);
    packed.snowMid = cMid;
    packed.snowHeavy = cHeavy;
    return packed;
  }

  function buildStump() {
    const W = 160, H = 135;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const baseY = H - 22;

    ctx.fillStyle = '#8e5e3f';
    ctx.beginPath();
    ctx.moveTo(42, baseY); ctx.lineTo(50, 56); ctx.lineTo(110, 56); ctx.lineTo(118, baseY);
    ctx.closePath(); ctx.fill();
    stroke(ctx, INK, 5.0);

    ctx.fillStyle = '#e7c190';
    ctx.beginPath(); ctx.ellipse(80, 56, 30, 12, 0, 0, Math.PI * 2); ctx.fill();
    stroke(ctx, INK, 4.4);
    ctx.fillStyle = SNOW_HI;
    ctx.beginPath(); ctx.ellipse(72, 52, 21, 8.5, -0.08, 0, Math.PI * 2); ctx.fill();
    stroke(ctx, SNOW_LINE, 2.8);

    return packSprite('雪覆老树桩', c, 80, baseY, 0.44);
  }

  // 放山红布条木桩（无字引导台阶坡道入口！）
  function buildRibbonPost() {
    const W = 120, H = 165;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const cx = 54, baseY = H - 20;

    // 原木桩
    ctx.fillStyle = '#996441';
    ctx.beginPath();
    ctx.roundRect(cx - 11, 46, 22, baseY - 46, 6);
    ctx.fill();
    stroke(ctx, INK, 4.6);

    // 桩顶雪帽
    ctx.fillStyle = SNOW_HI;
    ctx.beginPath(); ctx.ellipse(cx, 46, 15, 7, 0, 0, Math.PI * 2); ctx.fill();
    stroke(ctx, SNOW_LINE, 2.8);

    // 迎风飘扬的朱砂红布条
    curve(ctx, [[cx - 11, 72], [cx + 12, 74]], '#dc3d30', 7.0);
    curve(ctx, [[cx + 10, 74], [cx + 34, 80], [cx + 46, 98]], INK, 9.0);
    curve(ctx, [[cx + 10, 74], [cx + 34, 80], [cx + 46, 98]], '#e64638', 5.0);
    curve(ctx, [[cx + 10, 76], [cx + 26, 92], [cx + 32, 110]], '#f4614d', 4.2);

    return packSprite('红布条坡道标桩', c, cx, baseY, 0.40);
  }

  // 雪覆风倒枯木（林间中层构图丰富度）
  function buildFallenLog() {
    const W = 250, H = 120;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const baseY = H - 24;

    ctx.fillStyle = '#8b5c3d';
    ctx.beginPath();
    ctx.roundRect(28, 52, 184, 40, 18);
    ctx.fill();
    stroke(ctx, INK, 5.2);

    // 右端圆断面
    ctx.fillStyle = '#e5be8d';
    ctx.beginPath(); ctx.ellipse(204, 72, 12, 19, 0, 0, Math.PI * 2); ctx.fill();
    stroke(ctx, INK, 4.2);

    // 树干顶部厚雪条
    ctx.fillStyle = SNOW_HI;
    ctx.beginPath();
    ctx.moveTo(40, 56);
    ctx.quadraticCurveTo(116, 38, 194, 54);
    ctx.quadraticCurveTo(160, 68, 118, 62);
    ctx.quadraticCurveTo(78, 70, 40, 56);
    ctx.closePath();
    ctx.fill();
    stroke(ctx, SNOW_LINE, 3.0);

    return packSprite('雪覆风倒木', c, 122, baseY, 0.46);
  }

  // 9. 破旧半地下地窨子（长白山放山人避风窝棚：厚雪拱顶 + 石烟囱 + 矮木门 + 留柴垛）
  function buildDugoutShelter() {
    const W = 420, H = 310;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const baseY = H - 30;

    // 歪斜矮石烟囱
    ctx.fillStyle = '#7c757a';
    ctx.beginPath(); ctx.roundRect(272, 46, 38, 78, 7); ctx.fill();
    stroke(ctx, INK, 5.2);
    ctx.fillStyle = SNOW_HI;
    ctx.beginPath(); ctx.ellipse(291, 46, 25, 9, 0, 0, Math.PI * 2); ctx.fill();
    stroke(ctx, SNOW_LINE, 3.6);

    // 半埋入雪丘的厚土雪拱坡
    ctx.beginPath();
    ctx.moveTo(28, baseY);
    ctx.bezierCurveTo(38, 128, 124, 86, 212, 86);
    ctx.bezierCurveTo(304, 86, 382, 134, 392, baseY);
    ctx.closePath();
    ctx.fillStyle = SNOW_EDGE;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.translate(-4, -10);
    ctx.fillStyle = SNOW_HI;
    ctx.fill();
    ctx.restore();
    stroke(ctx, INK, 5.6);

    // 嵌在雪坡正面的粗原木门框与矮木门
    ctx.fillStyle = '#6f4830';
    ctx.beginPath();
    ctx.moveTo(118, baseY);
    ctx.lineTo(132, 152);
    ctx.lineTo(288, 152);
    ctx.lineTo(302, baseY);
    ctx.closePath();
    ctx.fill();
    stroke(ctx, INK, 5.4);

    // 门楣横木与破旧木板门
    ctx.fillStyle = '#996441';
    ctx.beginPath(); ctx.roundRect(124, 146, 172, 22, 6); ctx.fill();
    stroke(ctx, INK, 4.8);
    ctx.fillStyle = '#573624';
    ctx.beginPath(); ctx.roundRect(162, 174, 92, baseY - 174, 8); ctx.fill();
    stroke(ctx, INK, 4.8);
    // 门板木纹缝与铁环
    line(ctx, 192, 178, 192, baseY - 4, '#3a2217', 2.8);
    line(ctx, 224, 178, 224, baseY - 4, '#3a2217', 2.8);
    ctx.fillStyle = '#d9a452';
    ctx.beginPath(); ctx.arc(236, 228, 5, 0, Math.PI * 2); ctx.fill();

    // 门檐垂挂的厚雪沿与小冰溜子
    ctx.fillStyle = SNOW_HI;
    ctx.beginPath();
    ctx.ellipse(210, 146, 86, 14, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    stroke(ctx, SNOW_LINE, 3.4);

    // 门口整齐码着一小垛干桦柴（暗示“留柴互助”民俗）
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 3; col++) {
        const lx = 78 + col * 17 + row * 8;
        const ly = baseY - 10 - row * 15;
        ctx.fillStyle = '#e5c192';
        ctx.beginPath(); ctx.arc(lx, ly, 9.2, 0, Math.PI * 2); ctx.fill();
        stroke(ctx, INK, 3.8);
      }
    }

    // 屋脚积雪围边
    ctx.fillStyle = SNOW_HI;
    ctx.beginPath(); ctx.ellipse(210, baseY + 3, 172, 16, 0, Math.PI, Math.PI * 2); ctx.fill();
    stroke(ctx, SNOW_LINE, 3.4);

    return packSprite('半地下地窨子', c, 210, baseY, 0.52);
  }

  // 10. 巨型斜卧风倒红松（西林老参窝地标：粗壮老根 + “兆头”斧痕 + 橙黄冬菌 + 厚雪背）
  function buildGiantFallenPine() {
    const W = 420, H = 200;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const baseY = H - 30;

    // 粗大斜卧树干（左高右低插入雪堆）
    ctx.beginPath();
    ctx.moveTo(46, 92);
    ctx.quadraticCurveTo(188, 72, 356, 118);
    ctx.lineTo(346, 166);
    ctx.quadraticCurveTo(184, 134, 42, 152);
    ctx.closePath();
    ctx.fillStyle = '#7e523a';
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#5a3929';
    ctx.fillRect(30, 128, 340, 56);
    // 树皮裂纹
    curve(ctx, [[95, 116], [160, 112], [220, 124]], '#472c20', 3.4);
    curve(ctx, [[210, 138], [280, 146]], '#472c20', 3.0);
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(46, 92);
    ctx.quadraticCurveTo(188, 72, 356, 118);
    ctx.lineTo(346, 166);
    ctx.quadraticCurveTo(184, 134, 42, 152);
    ctx.closePath();
    stroke(ctx, INK, 5.4);

    // 左侧翘起的老树盘根
    ctx.fillStyle = '#6d4530';
    ctx.beginPath(); ctx.ellipse(46, 122, 22, 34, -0.18, 0, Math.PI * 2); ctx.fill();
    stroke(ctx, INK, 5.0);
    ctx.fillStyle = '#dfb786';
    ctx.beginPath(); ctx.ellipse(44, 122, 12, 21, -0.18, 0, Math.PI * 2); ctx.fill();
    stroke(ctx, INK, 3.4);

    // 放山人老“兆头”刻痕 + 绑着半截朱砂红布条（无字寻宝锚点）
    ctx.fillStyle = '#f0cc9c';
    ctx.beginPath();
    ctx.moveTo(154, 112); ctx.lineTo(176, 108); ctx.lineTo(170, 132); ctx.lineTo(150, 128);
    ctx.closePath(); ctx.fill();
    stroke(ctx, INK, 3.0);
    curve(ctx, [[132, 92], [136, 146]], '#dc3d30', 6.5);
    curve(ctx, [[134, 138], [122, 156], [116, 168]], '#eb5242', 4.6);

    // 几簇暖橙金黄冬生树菌（元蘑/冻蘑）
    [[236, 126, 16, 9], [254, 134, 13, 7.5], [224, 138, 12, 7]].forEach(([mx, my, rx, ry]) => {
      ctx.fillStyle = '#eba13b';
      ctx.beginPath(); ctx.ellipse(mx, my, rx, ry, -0.15, 0, Math.PI * 2); ctx.fill();
      stroke(ctx, INK, 3.0);
      ctx.fillStyle = '#ffe09c';
      ctx.beginPath(); ctx.ellipse(mx - 2, my - 2, rx * 0.55, ry * 0.45, -0.15, 0, Math.PI * 2); ctx.fill();
    });

    // 树干顶部蓬松波浪厚雪条
    ctx.fillStyle = SNOW_HI;
    ctx.beginPath();
    ctx.moveTo(56, 88);
    ctx.quadraticCurveTo(188, 60, 344, 110);
    ctx.quadraticCurveTo(302, 128, 252, 110);
    ctx.quadraticCurveTo(186, 108, 136, 102);
    ctx.quadraticCurveTo(92, 112, 56, 88);
    ctx.closePath();
    ctx.fill();
    stroke(ctx, SNOW_LINE, 3.2);

    // 右端埋进雪堆的雪包
    ctx.fillStyle = SNOW_HI;
    ctx.beginPath(); ctx.ellipse(344, baseY - 2, 46, 18, 0.08, Math.PI, Math.PI * 2); ctx.fill();
    stroke(ctx, SNOW_LINE, 3.4);

    return packSprite('巨型风倒红松（含兆头）', c, 200, baseY, 0.52);
  }

  // 11. 冰封旧木船（南滩冰封湖面专属叙事地标）
  function buildFrozenBoat() {
    const W = 310, H = 185;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const baseY = H - 34;

    // 冰面环绕船体的冻结白霜冰圈
    ctx.fillStyle = 'rgba(235, 248, 255, 0.72)';
    ctx.beginPath(); ctx.ellipse(156, baseY - 6, 126, 26, -0.08, 0, Math.PI * 2); ctx.fill();

    // 微斜冻住的旧木渔船船身
    ctx.save();
    ctx.translate(155, 116);
    ctx.rotate(-0.10);

    // 船舱内部深褐木板
    ctx.fillStyle = '#5a3b2a';
    ctx.beginPath();
    ctx.ellipse(0, -14, 98, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    stroke(ctx, INK, 5.0);

    // 横木坐板 + 斜靠船桨
    ctx.fillStyle = '#9c6742';
    ctx.beginPath(); ctx.roundRect(-52, -32, 18, 36, 4); ctx.fill(); stroke(ctx, INK, 3.6);
    ctx.beginPath(); ctx.roundRect(14, -34, 18, 38, 4); ctx.fill(); stroke(ctx, INK, 3.6);
    line(ctx, -18, -48, 86, 12, INK, 10);
    line(ctx, -18, -48, 86, 12, '#c78c57', 5.2);
    ctx.fillStyle = '#c78c57';
    ctx.beginPath(); ctx.ellipse(90, 14, 18, 8, 0.52, 0, Math.PI * 2); ctx.fill();
    stroke(ctx, INK, 3.6);

    // 船舷外侧木板
    ctx.fillStyle = '#8b583a';
    ctx.beginPath();
    ctx.moveTo(-102, -14);
    ctx.quadraticCurveTo(-84, 34, 0, 36);
    ctx.quadraticCurveTo(84, 34, 102, -14);
    ctx.quadraticCurveTo(0, 12, -102, -14);
    ctx.closePath();
    ctx.fill();
    stroke(ctx, INK, 5.2);

    // 船头积雪窝
    ctx.fillStyle = SNOW_HI;
    ctx.beginPath(); ctx.ellipse(-66, -18, 34, 13, 0.14, 0, Math.PI * 2); ctx.fill();
    stroke(ctx, SNOW_LINE, 3.0);

    ctx.restore();
    return packSprite('冰封旧木船', c, 155, baseY, 0.48);
  }

  // 12. 雪岩碎石枯草丛（中低层自然地被组合，消除孤立灰石感）
  function buildStoneGrassCluster(seed) {
    const rng = seededRng(seed);
    const W = 250, H = 170;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const baseY = H - 24;

    // 后排枯黄冬草/干苇丝
    for (let i = 0; i < 11; i++) {
      const gx = 48 + i * 14 + (rng() - 0.5) * 10;
      const gh = 42 + rng() * 34;
      const sway = (rng() - 0.5) * 32;
      curve(ctx, [[gx, baseY - 6], [gx + sway * 0.4, baseY - gh * 0.55], [gx + sway, baseY - gh]], INK, 6.2);
      curve(ctx, [[gx, baseY - 6], [gx + sway * 0.4, baseY - gh * 0.55], [gx + sway, baseY - gh]], i % 2 === 0 ? '#cfa163' : '#b28249', 3.0);
    }

    // 主雪覆玄武岩
    function drawMiniRock(rx, ry, rw, rh, colL, colR) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(rx - rw, ry);
      ctx.quadraticCurveTo(rx - rw * 0.9, ry - rh * 0.95, rx - rw * 0.1, ry - rh);
      ctx.quadraticCurveTo(rx + rw * 0.85, ry - rh * 0.9, rx + rw, ry);
      ctx.closePath();
      ctx.fillStyle = colL;
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = colR;
      ctx.fillRect(rx + rw * 0.1, ry - rh - 10, rw + 10, rh + 20);
      ctx.fillStyle = SNOW_EDGE;
      ctx.beginPath(); ctx.ellipse(rx, ry - rh * 0.82, rw * 0.78, rh * 0.30, -0.05, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = SNOW_HI;
      ctx.beginPath(); ctx.ellipse(rx - 2, ry - rh * 0.89, rw * 0.74, rh * 0.25, -0.05, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.beginPath();
      ctx.moveTo(rx - rw, ry);
      ctx.quadraticCurveTo(rx - rw * 0.9, ry - rh * 0.95, rx - rw * 0.1, ry - rh);
      ctx.quadraticCurveTo(rx + rw * 0.85, ry - rh * 0.9, rx + rw, ry);
      ctx.closePath();
      stroke(ctx, INK, 4.8);
      ctx.restore();
    }

    drawMiniRock(112, baseY, 64, 78, '#707f94', '#515f74');
    drawMiniRock(176, baseY + 2, 34, 42, '#68768b', '#4b576b');
    drawMiniRock(56, baseY + 3, 28, 34, '#7a899e', '#59677c');

    // 贴合三块玄武岩轮廓与枯草梢的厚积雪层
    const cHeavy = document.createElement('canvas');
    cHeavy.width = W; cHeavy.height = H;
    const hctx = cHeavy.getContext('2d');
    const rockDefs = [
      [112, baseY, 64, 78],
      [176, baseY + 2, 34, 42],
      [56,  baseY + 3, 28, 34]
    ];
    rockDefs.forEach(([rx, ry, rw, rh]) => {
      hctx.save();
      hctx.beginPath();
      hctx.moveTo(rx - rw, ry);
      hctx.quadraticCurveTo(rx - rw * 0.9, ry - rh * 0.95, rx - rw * 0.1, ry - rh);
      hctx.quadraticCurveTo(rx + rw * 0.85, ry - rh * 0.9, rx + rw, ry);
      hctx.closePath();
      hctx.clip();
      hctx.fillStyle = SNOW_EDGE;
      hctx.beginPath(); hctx.ellipse(rx, ry - rh * 0.62, rw * 0.98, rh * 0.46, -0.05, 0, Math.PI * 2); hctx.fill();
      hctx.fillStyle = SNOW_HI;
      hctx.beginPath(); hctx.ellipse(rx - 2, ry - rh * 0.72, rw * 0.94, rh * 0.40, -0.05, 0, Math.PI * 2); hctx.fill();
      stroke(hctx, SNOW_LINE, 2.8);
      hctx.restore();
      hctx.beginPath();
      hctx.moveTo(rx - rw, ry);
      hctx.quadraticCurveTo(rx - rw * 0.9, ry - rh * 0.95, rx - rw * 0.1, ry - rh);
      hctx.quadraticCurveTo(rx + rw * 0.85, ry - rh * 0.9, rx + rw, ry);
      stroke(hctx, INK, 4.4);
    });

    const packed = packSprite('雪岩碎石枯草丛', c, 122, baseY, 0.46);
    packed.snowHeavy = cHeavy;
    return packed;
  }

  // 13. 矮小挂雪红松苗（丰富密林高低错落层次 + 贴合轮廓动态雪层）
  function buildPineSeedling() {
    const W = 230, H = 260;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const cMid = document.createElement('canvas');
    cMid.width = W; cMid.height = H;
    const mCtx = cMid.getContext('2d');
    const cHeavy = document.createElement('canvas');
    cHeavy.width = W; cHeavy.height = H;
    const hCtx = cHeavy.getContext('2d');
    const cx = W * 0.5, baseY = H - 22;

    ctx.fillStyle = '#7b513a';
    ctx.beginPath(); ctx.roundRect(cx - 12, baseY - 46, 24, 46, 5); ctx.fill();
    stroke(ctx, INK, 4.8);

    [
      { y: baseY - 34, hw: 76, h: 86, sc: 4 },
      { y: baseY - 96, hw: 52, h: 78, sc: 3 }
    ].forEach((t, ti) => {
      const tierSeed = 331 + ti * 41;
      ctx.save();
      tracePineTier(ctx, cx, t.y, t.hw, t.h, t.sc, 2, seededRng(tierSeed));
      ctx.fillStyle = '#3d806d';
      ctx.fill();
      ctx.clip();
      ctx.fillStyle = '#275954';
      ctx.beginPath(); ctx.ellipse(cx + t.hw * 0.48, t.y - t.h * 0.25, t.hw * 0.75, t.h * 0.85, -0.2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      paintPineTierSnowMantle(ctx, cx, t, 2, tierSeed, 0.28, false, 5.0);
      paintPineTierSnowMantle(mCtx, cx, t, 2, tierSeed, 0.58, false, 5.0);
      paintPineTierSnowMantle(hCtx, cx, t, 2, tierSeed, 0.80, true, 5.0);
    });

    drawSoftBaseSnowCollar(ctx, cx, baseY, 32, 9);

    const preview = document.createElement('canvas');
    preview.width = W; preview.height = H;
    const pctx = preview.getContext('2d');
    pctx.drawImage(c, 0, 0); pctx.drawImage(cMid, 0, 0);
    galleryList.push({ name: '矮小挂雪红松苗', canvas: preview });

    const packed = packSprite('矮小挂雪红松苗', c, cx, baseY, 0.44, false);
    packed.snowMid = cMid;
    packed.snowHeavy = cHeavy;
    return packed;
  }

  // 14. 参天老红松（4 层修长巍峨轮廓 + 贴合轮廓三阶积雪层）
  function buildTallOldPine() {
    const W = 400, H = 610;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const cMid = document.createElement('canvas');
    cMid.width = W; cMid.height = H;
    const mCtx = cMid.getContext('2d');
    const cHeavy = document.createElement('canvas');
    cHeavy.width = W; cHeavy.height = H;
    const hCtx = cHeavy.getContext('2d');
    const cx = W * 0.5, baseY = H - 24;

    ctx.beginPath();
    ctx.moveTo(cx - 28, baseY);
    ctx.quadraticCurveTo(cx - 20, baseY - 90, cx - 16, baseY - 190);
    ctx.lineTo(cx + 16, baseY - 190);
    ctx.quadraticCurveTo(cx + 22, baseY - 90, cx + 30, baseY);
    ctx.closePath();
    ctx.fillStyle = '#734a35';
    ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = '#523426';
    ctx.fillRect(cx + 5, baseY - 195, 42, 200);
    ctx.restore();
    stroke(ctx, INK, 5.4);

    [
      { y: baseY - 110, hw: 148, h: 146, sc: 5, ox: -2 },
      { y: baseY - 224, hw: 122, h: 142, sc: 4, ox: 4 },
      { y: baseY - 336, hw: 94,  h: 136, sc: 4, ox: -3 },
      { y: baseY - 440, hw: 64,  h: 126, sc: 3, ox: 2 }
    ].forEach((t, ti) => {
      const tx = cx + t.ox;
      const tierSeed = 992 + ti * 53;

      ctx.save();
      tracePineTier(ctx, tx, t.y, t.hw, t.h, t.sc, -4, seededRng(tierSeed));
      ctx.fillStyle = '#2d665a';
      ctx.fill();
      ctx.clip();
      ctx.fillStyle = '#1e4847';
      ctx.beginPath(); ctx.ellipse(tx + t.hw * 0.5, t.y - t.h * 0.25, t.hw * 0.78, t.h * 0.85, -0.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#41806c';
      ctx.beginPath(); ctx.ellipse(tx - t.hw * 0.36, t.y - t.h * 0.44, t.hw * 0.46, t.h * 0.45, 0.18, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      paintPineTierSnowMantle(ctx, tx, t, -4, tierSeed, 0.27, false, 5.4);
      if (ti < 2) {
        ctx.fillStyle = '#a45d39';
        ctx.beginPath(); ctx.ellipse(tx + (ti === 0 ? -42 : 34), t.y - 10, 8.5, 11.5, 0.2, 0, Math.PI * 2); ctx.fill();
        stroke(ctx, INK, 3.0);
      }
      paintPineTierSnowMantle(mCtx, tx, t, -4, tierSeed, 0.58, false, 5.4);
      paintPineTierSnowMantle(hCtx, tx, t, -4, tierSeed, 0.79, true, 5.4);
    });

    drawSoftBaseSnowCollar(ctx, cx, baseY, 50, 13);

    const preview = document.createElement('canvas');
    preview.width = W; preview.height = H;
    const pctx = preview.getContext('2d');
    pctx.drawImage(c, 0, 0); pctx.drawImage(cMid, 0, 0);
    galleryList.push({ name: '参天老红松', canvas: preview });

    const packed = packSprite('参天老红松', c, cx, baseY, 0.56, false);
    packed.snowMid = cMid;
    packed.snowHeavy = cHeavy;
    return packed;
  }

  // 15. 高海拔长白山扭曲岳桦（迎风弯斜虬枝 + 暖黄剥皮 + 迎风厚雪枕 + 稀疏雾凇金叶）
  function buildAlpineBirch(variant) {
    const rng = seededRng(1840 + variant * 77);
    const W = 380, H = 360;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');

    const baseX = variant === 0 ? 142 : 238;
    const baseY = H - 24;
    const windDir = variant === 0 ? 1 : -1; // 树干顺高岭强风歪斜

    // 虬曲主干控制点（低矮粗实、贴地盘根后猛然斜向迎风伸展）
    const p0 = [baseX, baseY];
    const p1 = [baseX - windDir * 14, baseY - 62];
    const p2 = [baseX + windDir * 36, baseY - 122];
    const p3 = [baseX + windDir * 94, baseY - 178];

    function sampleTrunk(t) {
      const mt = 1 - t;
      const x = mt*mt*mt*p0[0] + 3*mt*mt*t*p1[0] + 3*mt*t*t*p2[0] + t*t*t*p3[0];
      const y = mt*mt*mt*p0[1] + 3*mt*mt*t*p1[1] + 3*mt*t*t*p2[1] + t*t*t*p3[1];
      return [x, y];
    }

    // 1) 后层苍劲枯枝（向风吹方向水平拉丝）
    const branches = [
      { t: 0.48, dx: windDir * 88, dy: -26, w: 12 },
      { t: 0.66, dx: -windDir * 52, dy: -44, w: 11 },
      { t: 0.78, dx: windDir * 98, dy: -46, w: 10 },
      { t: 0.92, dx: windDir * 68, dy: -52, w: 9 }
    ];
    branches.forEach((b) => {
      const [sx, sy] = sampleTrunk(b.t);
      const mx = sx + b.dx * 0.55, my = sy + b.dy * 0.35 - 10;
      const ex = sx + b.dx, ey = sy + b.dy;
      curve(ctx, [[sx, sy], [mx, my], [ex, ey]], INK, b.w + 4.5);
      curve(ctx, [[sx, sy], [mx, my], [ex, ey]], '#efe2cc', b.w - 1.2);
      // 枝背薄雪线
      curve(ctx, [[sx + windDir * 6, sy - 4], [mx, my - 5], [ex - windDir * 6, ey - 4]], SNOW_HI, 4.4);
    });

    // 2) 扭曲岳桦主干体（淡杏奶油皮 + 暗褐皴裂与剥落琥珀皮）
    const segs = 18;
    const lPts = [], rPts = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const [x, y] = sampleTrunk(t);
      const [nxPt, nyPt] = sampleTrunk(Math.min(1, t + 0.02));
      const tx = nxPt - x, ty = nyPt - y;
      const len = Math.hypot(tx, ty) || 1;
      const nx = -ty / len, ny = tx / len;
      const hw = 22 * (1 - t * 0.52) + (t < 0.14 ? (0.14 - t) * 58 : 0);
      lPts.push([x - nx * hw, y - ny * hw]);
      rPts.push([x + nx * hw, y + ny * hw]);
    }

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(lPts[0][0], lPts[0][1]);
    lPts.forEach(p => ctx.lineTo(p[0], p[1]));
    for (let i = rPts.length - 1; i >= 0; i--) ctx.lineTo(rPts[i][0], rPts[i][1]);
    ctx.closePath();
    ctx.fillStyle = '#f3e7d5';
    ctx.fill();
    ctx.clip();

    // 背风暗面与老根褐皮
    ctx.fillStyle = '#c8bdba';
    ctx.beginPath();
    for (let i = 0; i <= segs; i++) {
      const [x, y] = sampleTrunk(i / segs);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    for (let i = rPts.length - 1; i >= 0; i--) ctx.lineTo(rPts[i][0] + 8, rPts[i][1]);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#5a4846';
    ctx.beginPath(); ctx.ellipse(baseX, baseY + 2, 34, 38, 0, 0, Math.PI * 2); ctx.fill();

    // 岳桦标志性横裂斑与暖铜卷皮
    [0.20, 0.34, 0.48, 0.62, 0.76, 0.88].forEach((mt, idx) => {
      const [mx, my] = sampleTrunk(mt);
      ctx.fillStyle = idx % 2 === 0 ? '#503f42' : '#c9884c';
      ctx.beginPath();
      ctx.ellipse(mx + (idx % 2 === 0 ? -4 : 4), my, 12, 3.6, windDir * 0.25, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();

    curve(ctx, lPts, INK, 5.0);
    curve(ctx, rPts, INK, 5.0);

    // 3) 稀疏被风拉长的小团雾凇雪冠（与山下圆滚滚大白桦形成鲜明海拔反差！）
    const tufts = [
      { x: p3[0] + windDir * 32, y: p3[1] - 32, rx: 48, ry: 26 },
      { x: p3[0] - windDir * 24, y: p3[1] - 46, rx: 42, ry: 24 },
      { x: p2[0] + windDir * 82, y: p2[1] - 38, rx: 44, ry: 22 },
      { x: p2[0] - windDir * 28, y: p2[1] - 48, rx: 36, ry: 20 }
    ];
    ctx.fillStyle = '#6f8cae';
    tufts.forEach(tf => { ctx.beginPath(); ctx.ellipse(tf.x, tf.y, tf.rx + 4.5, tf.ry + 4.5, windDir * -0.14, 0, Math.PI * 2); ctx.fill(); });
    ctx.fillStyle = '#c8ddf4';
    tufts.forEach(tf => { ctx.beginPath(); ctx.ellipse(tf.x, tf.y, tf.rx, tf.ry, windDir * -0.14, 0, Math.PI * 2); ctx.fill(); });
    ctx.fillStyle = '#fdfaf5';
    tufts.forEach(tf => { ctx.beginPath(); ctx.ellipse(tf.x - 4, tf.y - 5, tf.rx * 0.88, tf.ry * 0.82, windDir * -0.14, 0, Math.PI * 2); ctx.fill(); });

    // 几片倔强挂在寒风里的霜冻暖琥珀残叶
    tufts.forEach((tf, idx) => {
      for (let k = 0; k < 2; k++) {
        const lx = tf.x + (k === 0 ? -16 : 14) + (rng() - 0.5) * 12;
        const ly = tf.y + (k === 0 ? 5 : -6);
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(windDir * 0.4 + idx);
        ctx.fillStyle = k === 0 ? '#df8a3d' : '#f2b14e';
        ctx.beginPath(); ctx.ellipse(0, 0, 8.5, 4.6, 0, 0, Math.PI * 2); ctx.fill();
        stroke(ctx, INK, 2.4);
        ctx.restore();
      }
    });

    // 树根风积厚雪墩与小火山碎石
    ctx.fillStyle = '#4e586a';
    ctx.beginPath(); ctx.ellipse(baseX - windDir * 28, baseY - 4, 20, 12, 0.1, 0, Math.PI * 2); ctx.fill();
    stroke(ctx, INK, 4.0);
    drawSoftBaseSnowCollar(ctx, baseX + windDir * 6, baseY, 44, 12);

    // 贴合高岭扭曲岳桦枝干与雾凇团轮廓的暴雪厚雪层
    const cHeavy = document.createElement('canvas');
    cHeavy.width = W; cHeavy.height = H;
    const hctx = cHeavy.getContext('2d');
    branches.forEach((b) => {
      const [sx, sy] = sampleTrunk(b.t);
      const mx = sx + b.dx * 0.55, my = sy + b.dy * 0.35 - 10;
      const ex = sx + b.dx, ey = sy + b.dy;
      curve(hctx, [[sx + windDir * 4, sy - 6], [mx, my - 8], [ex - windDir * 4, ey - 6]], '#6f8cae', 9.5);
      curve(hctx, [[sx + windDir * 4, sy - 6], [mx, my - 8], [ex - windDir * 4, ey - 6]], SNOW_HI, 6.2);
    });
    hctx.fillStyle = '#6f8cae';
    tufts.forEach(tf => { hctx.beginPath(); hctx.ellipse(tf.x, tf.y - 5, tf.rx + 6, tf.ry + 4, windDir * -0.14, 0, Math.PI * 2); hctx.fill(); });
    hctx.fillStyle = SNOW_EDGE;
    tufts.forEach(tf => { hctx.beginPath(); hctx.ellipse(tf.x, tf.y - 4, tf.rx + 2, tf.ry + 1, windDir * -0.14, 0, Math.PI * 2); hctx.fill(); });
    hctx.fillStyle = SNOW_HI;
    tufts.forEach(tf => { hctx.beginPath(); hctx.ellipse(tf.x - 3, tf.y - 9, tf.rx * 0.94, tf.ry * 0.84, windDir * -0.14, 0, Math.PI * 2); hctx.fill(); });

    const packed = packSprite('高海拔扭曲岳桦 #' + (variant + 1), c, baseX, baseY, 0.52);
    packed.snowHeavy = cHeavy;
    return packed;
  }

  // 16. 高海拔黑玄武岩乱石堆（多面体熔岩块面 + 岩理皴擦 + 高山地衣 + 嵌缝锯齿霜雪 + 伴生碎石）
  function buildBasaltScree(variant) {
    const rng = seededRng(2140 + variant * 59);
    const W = 300, H = 200;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const baseY = H - 24;

    function drawFacetedRock(poly, topRidge, litCol, midCol, darkCol, snowDepth) {
      ctx.save();
      ctx.beginPath();
      poly.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
      ctx.closePath();
      ctx.fillStyle = midCol;
      ctx.fill();

      ctx.save();
      ctx.clip();

      // 1) 左侧/顶坡受光冷灰岩面
      ctx.fillStyle = litCol;
      ctx.beginPath();
      ctx.moveTo(poly[0][0] - 10, poly[0][1]);
      poly.forEach(([x, y]) => { if (y <= topRidge[1] + 28) ctx.lineTo(x, y); });
      ctx.lineTo(topRidge[0], topRidge[1] + 24);
      ctx.lineTo(poly[0][0] + 18, poly[0][1]);
      ctx.closePath();
      ctx.fill();

      // 2) 右侧背阴深玄武岩切面（沿脊线自然转折，非一刀切垂直矩形）
      ctx.fillStyle = darkCol;
      ctx.beginPath();
      ctx.moveTo(topRidge[0], topRidge[1] - 6);
      ctx.lineTo(W, topRidge[1] - 6);
      ctx.lineTo(W, H);
      ctx.lineTo(topRidge[0] - 10, H);
      ctx.quadraticCurveTo(topRidge[0] + 6, (topRidge[1] + baseY) * 0.5, topRidge[0], topRidge[1] - 6);
      ctx.closePath();
      ctx.fill();

      // 3) 火山玄武岩气孔与层理暗纹
      ctx.strokeStyle = 'rgba(22, 26, 36, 0.48)';
      ctx.lineWidth = 2.0;
      ctx.lineCap = 'round';
      for (let k = 0; k < 4; k++) {
        const lx = topRidge[0] - 26 + k * 15;
        const ly = topRidge[1] + 18 + k * 9;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx + 14 + (k % 2) * 8, ly + 5);
        ctx.stroke();
      }

      // 4) 嵌进岩石顶棱凹槽的锯齿状手绘积雪（自然不规则，绝非光滑椭圆帽！）
      if (snowDepth > 0) {
        const minY = Math.min(...poly.map(p => p[1]));
        const xs = poly.map(p => p[0]);
        const x0 = Math.min(...xs) - 8, x1 = Math.max(...xs) + 8;
        const bot = minY + snowDepth;
        ctx.beginPath();
        ctx.moveTo(x0, minY - 12);
        ctx.lineTo(x1, minY - 12);
        ctx.lineTo(x1, bot - 4);
        const steps = 6;
        for (let s = steps; s >= 0; s--) {
          const sx = x0 + ((x1 - x0) * s) / steps;
          const jag = (s % 2 === 0 ? 7 : -5) + (rng() - 0.5) * 5;
          ctx.lineTo(sx, bot + jag);
        }
        ctx.closePath();
        ctx.fillStyle = SNOW_EDGE;
        ctx.fill();
        ctx.save();
        ctx.translate(-2, -6);
        ctx.fillStyle = SNOW_HI;
        ctx.fill();
        ctx.restore();
        stroke(ctx, SNOW_LINE, 2.2);
      }

      ctx.restore();

      // 重描岩石外轮廓 + 内部主岩脊线
      ctx.beginPath();
      poly.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
      ctx.closePath();
      stroke(ctx, INK, 4.4);

      ctx.strokeStyle = 'rgba(26, 30, 40, 0.65)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(topRidge[0], topRidge[1] + 3);
      ctx.lineTo(topRidge[0] - 8, baseY - 6);
      ctx.stroke();

      ctx.restore();
    }

    if (variant === 0) {
      drawFacetedRock([[46, baseY], [38, 102], [74, 64], [134, 48], [176, 74], [192, 114], [182, baseY]], [126, 52], '#6c7a92', '#4f5b70', '#323b4d', 22);
      drawFacetedRock([[154, baseY + 2], [164, 108], [206, 86], [244, 102], [254, 134], [240, baseY + 2]], [208, 88], '#616f86', '#455064', '#2b3343', 16);
      drawFacetedRock([[20, baseY + 3], [28, 130], [64, 118], [92, 132], [96, baseY + 3]], [62, 120], '#73829a', '#556278', '#384152', 0);
    } else {
      drawFacetedRock([[78, baseY], [70, 86], [122, 42], [178, 52], [218, 94], [208, baseY]], [136, 44], '#68768e', '#4b576c', '#2f3748', 24);
      drawFacetedRock([[28, baseY + 2], [38, 110], [82, 92], [114, 112], [116, baseY + 2]], [80, 94], '#707f96', '#525f74', '#353e50', 15);
      drawFacetedRock([[190, baseY + 3], [202, 128], [242, 116], [268, 134], [260, baseY + 3]], [238, 118], '#5e6b82', '#434d60', '#29303f', 0);
    }

    // 高山苔原黄绿/暖赭地衣丛（紧贴岩面）
    [
      [96, baseY - 34, 9, 5, '#8ca87a'],
      [114, baseY - 22, 7, 4, '#a69862'],
      [172, baseY - 28, 8, 4.5, '#7e9c72']
    ].forEach(([lx, ly, rx, ry, col]) => {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.ellipse(lx, ly, rx, ry, 0.2, 0, Math.PI * 2); ctx.fill();
    });

    // 脚下散落的 4 颗伴生碎石子（增强岩石群落自然感）
    [
      [26, baseY + 4, 10, 6],
      [134, baseY + 5, 13, 7],
      [258, baseY + 4, 11, 6],
      [176, baseY + 6, 8, 5]
    ].forEach(([px, py, rx, ry]) => {
      ctx.fillStyle = '#4c576b'; ctx.strokeStyle = INK; ctx.lineWidth = 3.0;
      ctx.beginPath(); ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = SNOW_HI;
      ctx.beginPath(); ctx.ellipse(px - 1, py - 2.5, rx * 0.65, ry * 0.45, 0, 0, Math.PI * 2); ctx.fill();
    });

    drawSoftBaseSnowCollar(ctx, 146, baseY + 3, 108, 13);
    return packSprite('黑玄武岩乱石堆 #' + (variant + 1), c, 146, baseY, 0.48);
  }

  // 17. 北岭望雪石堆敖包（山巅远眺天池地标：叠放火山石 + 顶雪 + 迎风红布条）
  function buildOverlookCairn() {
    const W = 180, H = 200;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const cx = 86, baseY = H - 24;

    // 4 层渐收叠放的扁平火山岩
    [
      [cx, baseY - 12, 46, 18, '#4e586c'],
      [cx - 2, baseY - 36, 36, 15, '#5b667b'],
      [cx + 1, baseY - 58, 27, 13, '#485266'],
      [cx, baseY - 78, 19, 11, '#5e6a80']
    ].forEach(([x, y, rx, ry, col]) => {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      stroke(ctx, INK, 4.6);
      ctx.fillStyle = SNOW_HI;
      ctx.beginPath(); ctx.ellipse(x - 2, y - ry * 0.65, rx * 0.72, ry * 0.42, 0, 0, Math.PI * 2); ctx.fill();
    });

    // 插在石堆中的木杆与迎风招展的朱砂红布条
    line(ctx, cx, baseY - 86, cx + 4, 34, INK, 9.5);
    line(ctx, cx, baseY - 86, cx + 4, 34, '#9b6742', 4.8);
    curve(ctx, [[cx + 4, 46], [cx + 38, 50], [cx + 62, 66]], INK, 9.5);
    curve(ctx, [[cx + 4, 46], [cx + 38, 50], [cx + 62, 66]], '#e64638', 5.2);
    curve(ctx, [[cx + 4, 52], [cx + 30, 62], [cx + 48, 80]], '#f2604c', 4.2);

    return packSprite('北岭望雪石堆', c, cx, baseY, 0.46);
  }

  // 18. 树梢震落的可拾取红松塔（敲树落雪的即时互动小奖励）
  function buildPineConeDrop() {
    const W = 72, H = 72;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const cx = 36, baseY = 58;
    ctx.fillStyle = '#9c5936';
    ctx.beginPath(); ctx.ellipse(cx, 38, 14, 18, 0.18, 0, Math.PI * 2); ctx.fill();
    stroke(ctx, INK, 3.8);
    ctx.strokeStyle = '#6b3920'; ctx.lineWidth = 2.4;
    [30, 38, 46].forEach(yy => {
      ctx.beginPath(); ctx.moveTo(cx - 9, yy); ctx.quadraticCurveTo(cx, yy + 4, cx + 9, yy - 1); ctx.stroke();
    });
    ctx.fillStyle = SNOW_HI;
    ctx.beginPath(); ctx.ellipse(cx - 2, 24, 10, 5, 0.1, 0, Math.PI * 2); ctx.fill();
    return packSprite('震落红松塔', c, cx, baseY, 0.44, false);
  }


  // 19. 枯松蜜树洞（手绘中空老枯松 + 琥珀色悬垂冬蜜蜂脾 + 厚雪帽）
  function buildHoneyTree() {
    const W = 260, H = 310;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const cx = 130, baseY = H - 28;

    // 粗壮微弯的老枯松树干
    const tg = ctx.createLinearGradient(cx - 46, 0, cx + 48, 0);
    tg.addColorStop(0.0, '#624538');
    tg.addColorStop(0.45, '#86604c');
    tg.addColorStop(1.0, '#4f372d');
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.moveTo(cx - 46, baseY);
    ctx.quadraticCurveTo(cx - 38, baseY - 100, cx - 34, baseY - 210);
    ctx.lineTo(cx - 12, baseY - 234);
    ctx.lineTo(cx + 18, baseY - 224);
    ctx.lineTo(cx + 38, baseY - 196);
    ctx.quadraticCurveTo(cx + 36, baseY - 96, cx + 52, baseY);
    ctx.closePath();
    ctx.fill();
    stroke(ctx, INK, 5.2);

    // 左侧横伸枯枝 + 积雪条
    ctx.fillStyle = '#755342';
    ctx.beginPath();
    ctx.moveTo(cx - 32, baseY - 165);
    ctx.quadraticCurveTo(cx - 72, baseY - 184, cx - 94, baseY - 172);
    ctx.quadraticCurveTo(cx - 72, baseY - 156, cx - 34, baseY - 144);
    ctx.closePath();
    ctx.fill(); stroke(ctx, INK, 4.6);

    ctx.fillStyle = SNOW_HI;
    ctx.beginPath();
    ctx.ellipse(cx - 66, baseY - 177, 28, 8, -0.14, 0, Math.PI * 2);
    ctx.fill(); stroke(ctx, '#7a9cc2', 2.8);

    // 树皮纵向裂纹
    ctx.strokeStyle = 'rgba(42, 26, 22, 0.55)'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    [[-22, 36, 155], [22, 28, 140], [-6, 155, 208]].forEach(([ox, y0, y1]) => {
      ctx.beginPath(); ctx.moveTo(cx + ox, baseY - y0); ctx.lineTo(cx + ox + 3, baseY - y1); ctx.stroke();
    });

    // 深邃中空树洞口
    ctx.fillStyle = '#251814';
    ctx.beginPath();
    ctx.ellipse(cx + 2, baseY - 112, 25, 34, 0.06, 0, Math.PI * 2);
    ctx.fill();
    stroke(ctx, INK, 5.0);

    // 洞内垂挂的金黄琥珀冬蜜蜂巢
    ctx.fillStyle = '#e89d34';
    ctx.beginPath();
    ctx.ellipse(cx + 4, baseY - 118, 17, 19, 0.08, 0, Math.PI * 2);
    ctx.fill();
    stroke(ctx, '#5c3416', 3.4);
    ctx.fillStyle = '#ffd566';
    [[-3, -124], [6, -121], [1, -112], [8, -110]].forEach(([ox, oy]) => {
      ctx.beginPath(); ctx.arc(cx + ox, baseY + oy, 3.6, 0, Math.PI * 2); ctx.fill();
    });
    // 晶莹滴落的蜂蜜珠
    ctx.fillStyle = '#f5b13d';
    ctx.beginPath(); ctx.arc(cx + 5, baseY - 94, 4.2, 0, Math.PI * 2); ctx.fill();

    // 断树顶厚奶油雪帽
    ctx.fillStyle = SNOW_EDGE;
    ctx.beginPath();
    ctx.ellipse(cx + 2, baseY - 216, 48, 22, 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = SNOW_HI;
    ctx.beginPath();
    ctx.ellipse(cx, baseY - 222, 46, 20, 0.04, 0, Math.PI * 2);
    ctx.fill();
    stroke(ctx, '#7294bc', 3.6);

    return packSprite('老枯松蜜树洞', c, cx, baseY, 0.50);
  }


  // 20. 长白美人松（标志性珍稀树种：修长红褐鳞皮主干 + 平展伞盖松冠 + 贴合轮廓三阶积雪）
  function buildBeautyPine() {
    const W = 400, H = 560;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const cMid = document.createElement('canvas'); cMid.width = W; cMid.height = H;
    const mCtx = cMid.getContext('2d');
    const cHeavy = document.createElement('canvas'); cHeavy.width = W; cHeavy.height = H;
    const hCtx = cHeavy.getContext('2d');

    const cx = W * 0.5, baseY = H - 24;

    ctx.beginPath();
    ctx.moveTo(cx - 22, baseY);
    ctx.bezierCurveTo(cx - 18, baseY - 110, cx - 22, baseY - 220, cx - 10, baseY - 335);
    ctx.lineTo(cx + 12, baseY - 335);
    ctx.bezierCurveTo(cx + 4, baseY - 220, cx + 18, baseY - 110, cx + 24, baseY);
    ctx.closePath();
    const tg = ctx.createLinearGradient(cx - 22, baseY, cx + 22, baseY - 320);
    tg.addColorStop(0.0, '#6e422e');
    tg.addColorStop(0.45, '#b66942');
    tg.addColorStop(1.0, '#c87c4f');
    ctx.fillStyle = tg;
    ctx.fill();
    stroke(ctx, INK, 5.2);

    curve(ctx, [[cx - 4, baseY - 275], [cx - 56, baseY - 315], [cx - 98, baseY - 338]], INK, 13);
    curve(ctx, [[cx - 4, baseY - 275], [cx - 56, baseY - 315], [cx - 98, baseY - 338]], '#ba6f46', 7);
    curve(ctx, [[cx + 6, baseY - 295], [cx + 58, baseY - 332], [cx + 96, baseY - 352]], INK, 12);
    curve(ctx, [[cx + 6, baseY - 295], [cx + 58, baseY - 332], [cx + 96, baseY - 352]], '#ba6f46', 6.5);

    const pads = [
      { x: cx - 86, y: baseY - 354, rx: 78, ry: 34 },
      { x: cx + 82, y: baseY - 368, rx: 76, ry: 33 },
      { x: cx + 2,  y: baseY - 404, rx: 112, ry: 44 }
    ];

    function paintUmbrellaSnow(targetCtx, pad, frac, heavy) {
      targetCtx.save();
      targetCtx.beginPath();
      targetCtx.ellipse(pad.x, pad.y, pad.rx, pad.ry, 0, 0, Math.PI * 2);
      targetCtx.clip();

      const botY = pad.y - pad.ry + pad.ry * 2 * frac;
      targetCtx.beginPath();
      targetCtx.moveTo(pad.x - pad.rx - 10, pad.y - pad.ry - 10);
      targetCtx.lineTo(pad.x + pad.rx + 10, pad.y - pad.ry - 10);
      targetCtx.lineTo(pad.x + pad.rx + 10, botY);
      const segs = 4;
      for (let i = 0; i < segs; i++) {
        const rx = pad.x + pad.rx - (i * pad.rx * 2) / segs;
        const lx = rx - (pad.rx * 2) / segs;
        const mx = (rx + lx) * 0.5;
        targetCtx.quadraticCurveTo(mx, botY + (i % 2 === 0 ? (heavy ? 18 : 11) : 5), lx, botY);
      }
      targetCtx.closePath();
      targetCtx.fillStyle = SNOW_EDGE; targetCtx.fill();
      targetCtx.save(); targetCtx.translate(-2, -7); targetCtx.fillStyle = SNOW_HI; targetCtx.fill(); targetCtx.restore();
      stroke(targetCtx, SNOW_LINE, 2.8);
      targetCtx.restore();

      targetCtx.beginPath();
      targetCtx.ellipse(pad.x, pad.y, pad.rx, pad.ry, 0, 0, Math.PI * 2);
      stroke(targetCtx, INK_PINE, 5.2);
    }

    pads.forEach(pad => {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(pad.x, pad.y, pad.rx, pad.ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#337563';
      ctx.fill();
      ctx.clip();
      ctx.fillStyle = '#21504a';
      ctx.beginPath(); ctx.ellipse(pad.x + 14, pad.y + 16, pad.rx * 0.9, pad.ry * 0.72, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4e967d';
      ctx.beginPath(); ctx.ellipse(pad.x - 18, pad.y - 10, pad.rx * 0.58, pad.ry * 0.52, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      paintUmbrellaSnow(ctx, pad, 0.30, false);
      paintUmbrellaSnow(mCtx, pad, 0.58, false);
      paintUmbrellaSnow(hCtx, pad, 0.78, true);
    });

    drawSoftBaseSnowCollar(ctx, cx, baseY, 44, 11);

    const preview = document.createElement('canvas');
    preview.width = W; preview.height = H;
    const pctx = preview.getContext('2d');
    pctx.drawImage(c, 0, 0); pctx.drawImage(cMid, 0, 0);
    galleryList.push({ name: '长白美人松', canvas: preview });

    const packed = packSprite('长白美人松', c, cx, baseY, 0.54, false);
    packed.snowMid = cMid;
    packed.snowHeavy = cHeavy;
    return packed;
  }

  // 21. 冰瀑温泉雾凇树挂（水雾滋养出的蓬松冰晶银白雾凇枝，专属于 ② 幕长白冰瀑与聚龙温泉带！）
  function buildRimeTree(variant) {
    const rng = seededRng(2520 + variant * 67);
    const W = 380, H = 430;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const cx = W * 0.5, baseY = H - 24;
    const lean = variant === 0 ? 18 : -16;

    ctx.beginPath();
    ctx.moveTo(cx - 20, baseY);
    ctx.quadraticCurveTo(cx - 14 + lean * 0.3, baseY - 105, cx - 10 + lean, baseY - 215);
    ctx.lineTo(cx + 12 + lean, baseY - 215);
    ctx.quadraticCurveTo(cx + 18 + lean * 0.3, baseY - 105, cx + 22, baseY);
    ctx.closePath();
    ctx.fillStyle = '#5c463d'; ctx.fill();
    stroke(ctx, INK, 4.8);

    const limbs = [
      [cx + lean * 0.5, baseY - 140, cx - 88 + lean, baseY - 220],
      [cx + lean * 0.6, baseY - 155, cx + 92 + lean, baseY - 235],
      [cx + lean * 0.85, baseY - 195, cx - 54 + lean, baseY - 295],
      [cx + lean * 0.9, baseY - 200, cx + 62 + lean, baseY - 308],
      [cx + lean, baseY - 210, cx + 6 + lean, baseY - 332]
    ];
    limbs.forEach(([x0, y0, x1, y1]) => {
      curve(ctx, [[x0, y0], [(x0 + x1) * 0.5, (y0 + y1) * 0.5 - 12], [x1, y1]], INK, 10.5);
      curve(ctx, [[x0, y0], [(x0 + x1) * 0.5, (y0 + y1) * 0.5 - 12], [x1, y1]], '#6d544a', 5.2);
    });

    const rimeClusters = [
      { x: cx - 82 + lean, y: baseY - 224, rx: 52, ry: 32 },
      { x: cx + 86 + lean, y: baseY - 236, rx: 54, ry: 33 },
      { x: cx - 44 + lean, y: baseY - 292, rx: 56, ry: 36 },
      { x: cx + 52 + lean, y: baseY - 302, rx: 56, ry: 36 },
      { x: cx + 4 + lean,  y: baseY - 334, rx: 62, ry: 38 },
      { x: cx + lean,      y: baseY - 252, rx: 58, ry: 34 }
    ];
    ctx.fillStyle = '#5c84ad';
    rimeClusters.forEach(rc => { ctx.beginPath(); ctx.ellipse(rc.x, rc.y, rc.rx + 4.8, rc.ry + 4.8, (rng() - 0.5) * 0.16, 0, Math.PI * 2); ctx.fill(); });
    ctx.fillStyle = '#c2e4fa';
    rimeClusters.forEach(rc => { ctx.beginPath(); ctx.ellipse(rc.x, rc.y + 2, rc.rx, rc.ry, 0, 0, Math.PI * 2); ctx.fill(); });
    ctx.fillStyle = '#f6fcff';
    rimeClusters.forEach(rc => { ctx.beginPath(); ctx.ellipse(rc.x - 4, rc.y - 5, rc.rx * 0.88, rc.ry * 0.82, 0, 0, Math.PI * 2); ctx.fill(); });

    ctx.strokeStyle = '#9ad0f2'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    rimeClusters.forEach(rc => {
      for (let k = -2; k <= 2; k++) {
        const ix = rc.x + k * 14;
        const iy = rc.y + rc.ry * 0.7;
        ctx.beginPath(); ctx.moveTo(ix, iy); ctx.lineTo(ix, iy + 9 + rng() * 10); ctx.stroke();
      }
    });

    drawSoftBaseSnowCollar(ctx, cx, baseY, 40, 11);
    return packSprite('冰瀑雾凇树 #' + (variant + 1), c, cx, baseY, 0.50);
  }


  // 22. 锦江大峡谷六棱火山浮石柱（灰黑柱状玄武岩浮石尖峰 + 风蚀阶台 + 暖褐地衣 + 贴合轮廓双阶积雪）
  function buildPumicePillar(variant) {
    const rng = seededRng(3120 + variant * 83);
    const W = 320, H = 520;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const cMid = document.createElement('canvas'); cMid.width = W; cMid.height = H;
    const mCtx = cMid.getContext('2d');
    const cHeavy = document.createElement('canvas'); cHeavy.width = W; cHeavy.height = H;
    const hCtx = cHeavy.getContext('2d');

    const cx = W * 0.5, baseY = H - 26;
    const cols = variant === 0
      ? [
          { ox: -54, w: 58, h: 245, lean: -8 },
          { ox: 48,  w: 62, h: 290, lean: 10 },
          { ox: -2,  w: 76, h: 420, lean: -4 }
        ]
      : [
          { ox: -56, w: 66, h: 315, lean: -12 },
          { ox: 52,  w: 56, h: 235, lean: 9 },
          { ox: 6,   w: 72, h: 395, lean: 6 }
        ];

    function traceSpire(g, col) {
      const bx = cx + col.ox;
      const hw = col.w * 0.5;
      const topX = bx + col.lean;
      const topY = baseY - col.h;
      const midY = baseY - col.h * 0.54;
      g.beginPath();
      g.moveTo(bx - hw * 1.12, baseY);
      g.lineTo(bx - hw * 0.92 + col.lean * 0.35, midY);
      g.lineTo(topX - hw * 0.56, topY + 26);
      g.lineTo(topX, topY);
      g.lineTo(topX + hw * 0.58, topY + 22);
      g.lineTo(bx + hw * 0.96 + col.lean * 0.35, midY + 12);
      g.lineTo(bx + hw * 1.14, baseY);
      g.closePath();
    }

    function traceSpireOutline(g, col) {
      const bx = cx + col.ox;
      const hw = col.w * 0.5;
      const topX = bx + col.lean;
      const topY = baseY - col.h;
      const midY = baseY - col.h * 0.54;
      g.beginPath();
      g.moveTo(bx - hw * 1.10, baseY - 2);
      g.lineTo(bx - hw * 0.92 + col.lean * 0.35, midY);
      g.lineTo(topX - hw * 0.56, topY + 26);
      g.lineTo(topX, topY);
      g.lineTo(topX + hw * 0.58, topY + 22);
      g.lineTo(bx + hw * 0.96 + col.lean * 0.35, midY + 12);
      g.lineTo(bx + hw * 1.12, baseY - 2);
    }

    function paintSpireSnow(g, col, thickness, heavy) {
      const bx = cx + col.ox;
      const hw = col.w * 0.5;
      const topX = bx + col.lean;
      const topY = baseY - col.h;
      const midY = baseY - col.h * 0.54;

      g.save();
      traceSpire(g, col);
      g.clip();

      // 峰顶积雪帽（顺着尖顶斜棱铺挂）
      const capBot = topY + 34 + thickness * 44;
      g.beginPath();
      g.moveTo(topX - hw - 12, topY - 10);
      g.lineTo(topX + hw + 12, topY - 10);
      g.lineTo(topX + hw + 12, capBot);
      g.quadraticCurveTo(topX + hw * 0.25, capBot + 14, topX - hw * 0.15, capBot - 2);
      g.quadraticCurveTo(topX - hw * 0.65, capBot + 12, topX - hw - 12, capBot);
      g.closePath();
      g.fillStyle = SNOW_EDGE; g.fill();
      g.save(); g.translate(-2, -7); g.fillStyle = SNOW_HI; g.fill(); g.restore();
      stroke(g, SNOW_LINE, 2.6);

      // 中段风蚀岩阶上的积雪条
      if (heavy) {
        const ledgeY = midY + 4;
        g.fillStyle = SNOW_EDGE;
        g.beginPath(); g.ellipse(bx + col.lean * 0.35 - 4, ledgeY + 4, hw * 0.86, 11, -0.08, 0, Math.PI * 2); g.fill();
        g.fillStyle = SNOW_HI;
        g.beginPath(); g.ellipse(bx + col.lean * 0.35 - 5, ledgeY, hw * 0.82, 9, -0.08, 0, Math.PI * 2); g.fill();
      }
      g.restore();

      traceSpireOutline(g, col);
      stroke(g, INK, 4.8);
    }

    cols.forEach((col, ci) => {
      const bx = cx + col.ox;
      const hw = col.w * 0.5;
      const topX = bx + col.lean;
      const topY = baseY - col.h;
      const midY = baseY - col.h * 0.54;

      ctx.save();
      traceSpire(ctx, col);
      const rg = ctx.createLinearGradient(bx - hw, topY, bx + hw, baseY);
      rg.addColorStop(0.0, ci === 2 ? '#647086' : '#566278');
      rg.addColorStop(0.55, '#465164');
      rg.addColorStop(1.0, '#2e3545');
      ctx.fillStyle = rg;
      ctx.fill();
      ctx.clip();

      // 六棱柱状节理受光/背阴分面
      ctx.fillStyle = 'rgba(25, 30, 42, 0.45)';
      ctx.beginPath();
      ctx.moveTo(topX + 2, topY - 4);
      ctx.lineTo(topX + hw + 20, topY - 4);
      ctx.lineTo(bx + hw + 22, baseY + 8);
      ctx.lineTo(bx + 6, baseY + 8);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(136, 152, 178, 0.24)';
      ctx.beginPath();
      ctx.moveTo(topX - hw - 10, topY);
      ctx.lineTo(topX - 4, topY);
      ctx.lineTo(bx - 12, baseY);
      ctx.lineTo(bx - hw - 12, baseY);
      ctx.closePath();
      ctx.fill();

      // 柱面垂直棱线与横向风化节理
      ctx.strokeStyle = '#25212b'; ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(topX + 1, topY + 12); ctx.lineTo(bx + col.lean * 0.3, midY); ctx.lineTo(bx + 4, baseY);
      ctx.moveTo(bx - hw * 0.9, midY); ctx.lineTo(bx + hw * 0.9, midY + 12);
      ctx.moveTo(bx - hw * 0.72, midY - 68); ctx.lineTo(bx + hw * 0.72, midY - 60);
      ctx.stroke();

      // 火山岩上的耐寒高山灰绿/暖赭地衣斑
      ctx.fillStyle = ci % 2 === 0 ? 'rgba(148, 128, 78, 0.48)' : 'rgba(98, 134, 108, 0.44)';
      ctx.beginPath(); ctx.ellipse(bx - hw * 0.28, midY + 46, 14, 22, 0.14, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      // Stage 0 峰尖薄雪 / Stage 1 中雪 / Stage 2 暴雪厚雪冠与岩阶雪枕
      paintSpireSnow(ctx, col, 0.12, false);
      paintSpireSnow(mCtx, col, 0.55, false);
      paintSpireSnow(hCtx, col, 0.92, true);
    });

    // 浮石柱脚伴生玄武岩碎石墩（打破岩柱与雪地垂直相交的生硬感）
    [
      [cx - 66, baseY - 4, 24, 16, '#485366'],
      [cx + 68, baseY - 3, 26, 17, '#3c4658'],
      [cx - 28, baseY - 2, 20, 13, '#546075'],
      [cx + 32, baseY - 2, 18, 12, '#434e62']
    ].forEach(([bx, by, rx, ry, col]) => {
      ctx.fillStyle = col; ctx.strokeStyle = INK; ctx.lineWidth = 3.6;
      ctx.beginPath(); ctx.ellipse(bx, by, rx, ry, 0, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = SNOW_HI;
      ctx.beginPath(); ctx.ellipse(bx - 2, by - ry * 0.65, rx * 0.62, ry * 0.34, 0, 0, Math.PI * 2); ctx.fill();
    });

    drawSoftBaseSnowCollar(ctx, cx, baseY + 2, 86, 16);
    drawSoftBaseSnowCollar(mCtx, cx, baseY + 2, 88, 16);
    drawSoftBaseSnowCollar(hCtx, cx, baseY + 2, 92, 18);

    const preview = document.createElement('canvas');
    preview.width = W; preview.height = H;
    const pctx = preview.getContext('2d');
    pctx.drawImage(c, 0, 0); pctx.drawImage(cMid, 0, 0);
    galleryList.push({ name: '锦江火山浮石柱 #' + (variant + 1), canvas: preview });

    const packed = packSprite('锦江火山浮石柱 #' + (variant + 1), c, cx, baseY, 0.52, false);
    packed.snowMid = cMid;
    packed.snowHeavy = cHeavy;
    return packed;
  }

  // 23. 高山苔原雪覆牛皮杜鹃（长白山 1800m+ 独有低矮革质叶高山杜鹃，带淡奶黄冬蕾与贴合雪披）
  function buildAlpineRhododendron() {
    const rng = seededRng(3340);
    const W = 190, H = 135;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const baseY = H - 22;

    const tufts = [
      [52, 86, 30, 20],
      [138, 86, 30, 20],
      [95, 72, 38, 24],
      [74, 92, 28, 18],
      [118, 92, 28, 18]
    ];

    ctx.fillStyle = '#253934';
    tufts.forEach(([x, y, rx, ry]) => { ctx.beginPath(); ctx.ellipse(x, y, rx + 4.8, ry + 4.8, 0, 0, Math.PI * 2); ctx.fill(); });
    ctx.fillStyle = '#385c4e';
    tufts.forEach(([x, y, rx, ry]) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); });
    ctx.fillStyle = '#547d67';
    tufts.forEach(([x, y, rx, ry]) => { ctx.beginPath(); ctx.ellipse(x - 4, y - 4, rx * 0.74, ry * 0.68, 0, 0, Math.PI * 2); ctx.fill(); });

    // 淡鹅黄牛皮杜鹃冬蕾（与红松谷红果灌木清晰区分！）
    for (let i = 0; i < 6; i++) {
      const bx = 54 + rng() * 82;
      const by = 64 + rng() * 30;
      ctx.fillStyle = '#f6e39c';
      ctx.beginPath(); ctx.ellipse(bx, by, 5.2, 4.2, (rng() - 0.5) * 0.6, 0, Math.PI * 2); ctx.fill();
      stroke(ctx, '#47362b', 2.2);
    }

    function makeRhodoSnow(dropY, pad) {
      const sc = document.createElement('canvas'); sc.width = W; sc.height = H;
      const sctx = sc.getContext('2d');
      sctx.save();
      sctx.beginPath();
      tufts.forEach(([x, y, rx, ry]) => {
        sctx.moveTo(x + rx + pad, y);
        sctx.ellipse(x, y, rx + pad, ry + pad, 0, 0, Math.PI * 2);
      });
      sctx.clip();

      sctx.beginPath();
      sctx.moveTo(10, 10); sctx.lineTo(180, 10); sctx.lineTo(180, dropY);
      sctx.quadraticCurveTo(138, dropY + 11, 114, dropY + 1);
      sctx.quadraticCurveTo(95, dropY + 14, 72, dropY + 2);
      sctx.quadraticCurveTo(46, dropY + 11, 10, dropY);
      sctx.closePath();
      sctx.fillStyle = SNOW_EDGE; sctx.fill();
      sctx.save(); sctx.translate(-2, -6); sctx.fillStyle = SNOW_HI; sctx.fill(); sctx.restore();
      stroke(sctx, SNOW_LINE, 2.8);
      sctx.restore();

      sctx.strokeStyle = '#253934'; sctx.lineWidth = 3.8; sctx.lineCap = 'round';
      sctx.beginPath(); sctx.ellipse(95, 72, 38 + pad, 24 + pad, 0, Math.PI * 1.12, Math.PI * 1.88); sctx.stroke();
      return sc;
    }

    const cMid = makeRhodoSnow(66, 1.5);
    const cHeavy = makeRhodoSnow(82, 2.8);

    const preview = document.createElement('canvas');
    preview.width = W; preview.height = H;
    const pctx = preview.getContext('2d');
    pctx.drawImage(c, 0, 0); pctx.drawImage(cMid, 0, 0);
    galleryList.push({ name: '高山牛皮杜鹃', canvas: preview });

    const packed = packSprite('高山牛皮杜鹃', c, 95, baseY, 0.44, false);
    packed.snowMid = cMid;
    packed.snowHeavy = cHeavy;
    return packed;
  }

  function buildAll() {
    return {
      pines: [buildPine(0), buildPine(1), buildPine(2)],
      tallOldPine: buildTallOldPine(),
      pineSeedling: buildPineSeedling(),
      heroBirch: buildBirch(777, true),
      birches: [buildBirch(101, false), buildBirch(202, false)],
      cabin: buildCabin(),
      dugoutShelter: buildDugoutShelter(),
      giantFallenPine: buildGiantFallenPine(),
      frozenBoat: buildFrozenBoat(),
      alpineBirches: [buildAlpineBirch(0), buildAlpineBirch(1)],
      basaltScrees: [buildBasaltScree(0), buildBasaltScree(1)],
      overlookCairn: buildOverlookCairn(),
      pineConeDrop: buildPineConeDrop(),
      honeyTree: buildHoneyTree(),
      beautyPine: buildBeautyPine(),
      rimeTrees: [buildRimeTree(0), buildRimeTree(1)],
      pumicePillars: [buildPumicePillar(0), buildPumicePillar(1)],
      alpineRhodo: buildAlpineRhododendron(),
      stoneGrassCluster: buildStoneGrassCluster(612),
      player: buildPlayer(),
      dog: buildDog(),
      sledLight: buildSled(false),
      sledHeavy: buildSled(true),
      rock: buildRock(false),
      saltRock: buildRock(true),
      bush: buildBerryBush(55),
      stump: buildStump(),
      post: buildRibbonPost(),
      fallenLog: buildFallenLog(),
      contactShadowDisk: buildSoftDisk(96, 124, 168, 0.34, 0.14),
      warmGlowDisk: buildSoftDisk(255, 186, 94, 0.72, 0.28),
      galleryList,
      recolorAllShadows
    };
  }

  NS.Sprites = { buildAll };
})(window.Changbai2D);
