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

  // 1. 手绘卡通红松（3 种不对称造型 + 1 种背景远松剪影）
  function buildPine(variant) {
    const rng = seededRng(800 + variant * 91);
    const W = 380, H = 480;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');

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
      ctx.save();
      tracePineTier(ctx, tx, t.y, t.hw, t.h, t.sc, lean * 0.45, rng);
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

      const snowBot = t.y - t.h * 0.26;
      ctx.beginPath();
      ctx.moveTo(tx - t.hw - 12, t.y - t.h - 10);
      ctx.lineTo(tx + t.hw + 12, t.y - t.h - 10);
      ctx.lineTo(tx + t.hw + 12, snowBot + 8);
      const waves = t.sc + 1;
      for (let i = 0; i < waves; i++) {
        const rx = tx + t.hw - (i * (t.hw * 2)) / waves;
        const lx = rx - (t.hw * 2) / waves;
        const mx = (rx + lx) * 0.5;
        const drop = (i % 2 === 0 ? 22 : 9) + (rng() - 0.5) * 6;
        ctx.quadraticCurveTo(mx, snowBot + drop, lx, snowBot + 2);
      }
      ctx.closePath();
      ctx.fillStyle = SNOW_EDGE;
      ctx.fill();
      ctx.save();
      ctx.translate(-3, -10);
      ctx.fillStyle = SNOW_HI;
      ctx.fill();
      ctx.restore();
      stroke(ctx, SNOW_LINE, 3.0);
      ctx.restore();

      tracePineTier(ctx, tx, t.y, t.hw, t.h, t.sc, lean * 0.45, rng);
      stroke(ctx, INK_PINE, 5.4);

      if (ti < 2) {
        const px = tx + (ti === 0 ? -t.hw * 0.36 : t.hw * 0.32);
        const py = t.y - 9;
        ctx.fillStyle = '#a45d39';
        ctx.beginPath();
        ctx.ellipse(px, py, 8.5, 11.5, 0.2, 0, Math.PI * 2);
        ctx.fill();
        stroke(ctx, INK, 3.0);
      }
    });

    ctx.fillStyle = SNOW_HI;
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 2, 48, 13, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    stroke(ctx, SNOW_LINE, 3.2);

    return packSprite('手绘红松 #' + (variant + 1), c, cx, baseY, 0.52);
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

    ctx.fillStyle = SNOW_HI;
    ctx.beginPath();
    ctx.ellipse(trunkX(0), baseY + 2, 42, 12, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    stroke(ctx, SNOW_LINE, 3.0);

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

    return {
      trunk: packSprite('birchTrunk', tc, trunkX(0), baseY, 0.52, false),
      canopy: packSprite('birchCanopy', cc, trunkX(0), baseY, 0.52, false),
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

    ctx.fillStyle = SNOW_HI;
    ctx.beginPath(); ctx.ellipse(90, 42, 33, 13, 0, 0, Math.PI * 2); ctx.fill();
    stroke(ctx, SNOW_LINE, 3.2);

    for (let i = 0; i < 6; i++) {
      const bx = 54 + rng() * 72;
      const by = 72 + rng() * 34;
      ctx.fillStyle = '#eb4b3d';
      ctx.beginPath(); ctx.arc(bx, by, 6.2, 0, Math.PI * 2); ctx.fill();
      stroke(ctx, INK, 2.6);
      ctx.fillStyle = '#ffd8ce';
      ctx.beginPath(); ctx.arc(bx - 2, by - 2, 1.8, 0, Math.PI * 2); ctx.fill();
    }

    return packSprite('红果雪灌木', c, 90, baseY, 0.42);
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
      stroke(ctx, INK, 4.8);
      ctx.restore();
    }

    drawMiniRock(112, baseY, 64, 78, '#707f94', '#515f74');
    drawMiniRock(176, baseY + 2, 34, 42, '#68768b', '#4b576b');
    drawMiniRock(56, baseY + 3, 28, 34, '#7a899e', '#59677c');

    return packSprite('雪岩碎石枯草丛', c, 122, baseY, 0.46);
  }

  // 13. 矮小挂雪红松苗（丰富密林高低错落层次）
  function buildPineSeedling() {
    const rng = seededRng(331);
    const W = 230, H = 260;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const cx = W * 0.5, baseY = H - 22;

    ctx.fillStyle = '#7b513a';
    ctx.beginPath(); ctx.roundRect(cx - 12, baseY - 46, 24, 46, 5); ctx.fill();
    stroke(ctx, INK, 4.8);

    [
      { y: baseY - 34, hw: 76, h: 86, sc: 4 },
      { y: baseY - 96, hw: 52, h: 78, sc: 3 }
    ].forEach((t) => {
      ctx.save();
      tracePineTier(ctx, cx, t.y, t.hw, t.h, t.sc, 2, rng);
      ctx.fillStyle = '#3d806d';
      ctx.fill();
      ctx.clip();
      ctx.fillStyle = '#275954';
      ctx.beginPath(); ctx.ellipse(cx + t.hw * 0.48, t.y - t.h * 0.25, t.hw * 0.75, t.h * 0.85, -0.2, 0, Math.PI * 2); ctx.fill();
      const snowBot = t.y - t.h * 0.30;
      ctx.beginPath();
      ctx.moveTo(cx - t.hw - 10, t.y - t.h - 10);
      ctx.lineTo(cx + t.hw + 10, t.y - t.h - 10);
      ctx.lineTo(cx + t.hw + 10, snowBot + 6);
      ctx.quadraticCurveTo(cx, snowBot + 20, cx - t.hw - 10, snowBot + 4);
      ctx.closePath();
      ctx.fillStyle = SNOW_EDGE; ctx.fill();
      ctx.save(); ctx.translate(-2, -8); ctx.fillStyle = SNOW_HI; ctx.fill(); ctx.restore();
      ctx.restore();
      tracePineTier(ctx, cx, t.y, t.hw, t.h, t.sc, 2, rng);
      stroke(ctx, INK_PINE, 5.0);
    });

    ctx.fillStyle = SNOW_HI;
    ctx.beginPath(); ctx.ellipse(cx, baseY + 2, 34, 10, 0, Math.PI, Math.PI * 2); ctx.fill();
    stroke(ctx, SNOW_LINE, 2.8);

    return packSprite('矮小挂雪红松苗', c, cx, baseY, 0.44);
  }

  // 14. 参天老红松（4 层修长巍峨轮廓，用于深林林墙与山道前景遮挡）
  function buildTallOldPine() {
    const rng = seededRng(992);
    const W = 400, H = 610;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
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
      ctx.save();
      tracePineTier(ctx, tx, t.y, t.hw, t.h, t.sc, -4, rng);
      ctx.fillStyle = '#2d665a';
      ctx.fill();
      ctx.clip();
      ctx.fillStyle = '#1e4847';
      ctx.beginPath(); ctx.ellipse(tx + t.hw * 0.5, t.y - t.h * 0.25, t.hw * 0.78, t.h * 0.85, -0.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#41806c';
      ctx.beginPath(); ctx.ellipse(tx - t.hw * 0.36, t.y - t.h * 0.44, t.hw * 0.46, t.h * 0.45, 0.18, 0, Math.PI * 2); ctx.fill();

      const snowBot = t.y - t.h * 0.26;
      ctx.beginPath();
      ctx.moveTo(tx - t.hw - 12, t.y - t.h - 10);
      ctx.lineTo(tx + t.hw + 12, t.y - t.h - 10);
      ctx.lineTo(tx + t.hw + 12, snowBot + 8);
      const waves = t.sc + 1;
      for (let i = 0; i < waves; i++) {
        const rx = tx + t.hw - (i * (t.hw * 2)) / waves;
        const lx = rx - (t.hw * 2) / waves;
        const mx = (rx + lx) * 0.5;
        ctx.quadraticCurveTo(mx, snowBot + (i % 2 === 0 ? 22 : 9), lx, snowBot + 2);
      }
      ctx.closePath();
      ctx.fillStyle = SNOW_EDGE; ctx.fill();
      ctx.save(); ctx.translate(-3, -10); ctx.fillStyle = SNOW_HI; ctx.fill(); ctx.restore();
      stroke(ctx, SNOW_LINE, 3.0);
      ctx.restore();

      tracePineTier(ctx, tx, t.y, t.hw, t.h, t.sc, -4, rng);
      stroke(ctx, INK_PINE, 5.4);
      if (ti < 2) {
        ctx.fillStyle = '#a45d39';
        ctx.beginPath(); ctx.ellipse(tx + (ti === 0 ? -42 : 34), t.y - 10, 8.5, 11.5, 0.2, 0, Math.PI * 2); ctx.fill();
        stroke(ctx, INK, 3.0);
      }
    });

    ctx.fillStyle = SNOW_HI;
    ctx.beginPath(); ctx.ellipse(cx, baseY + 2, 54, 14, 0, Math.PI, Math.PI * 2); ctx.fill();
    stroke(ctx, SNOW_LINE, 3.4);

    return packSprite('参天老红松', c, cx, baseY, 0.56);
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
    ctx.fillStyle = SNOW_HI;
    ctx.beginPath(); ctx.ellipse(baseX + windDir * 6, baseY + 2, 46, 13, 0, Math.PI, Math.PI * 2); ctx.fill();
    stroke(ctx, SNOW_LINE, 3.0);

    return packSprite('高海拔扭曲岳桦 #' + (variant + 1), c, baseX, baseY, 0.52);
  }

  // 16. 高海拔黑玄武岩乱石堆（尖锐棱角火山熔岩块 + 缝隙风积雪 + 灰绿高山地衣）
  function buildBasaltScree(variant) {
    const rng = seededRng(2140 + variant * 59);
    const W = 280, H = 190;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const baseY = H - 24;

    function drawAngularSlab(pts, fillMain, fillDark, withSnow) {
      ctx.save();
      ctx.beginPath();
      pts.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
      ctx.closePath();
      ctx.fillStyle = fillMain;
      ctx.fill();
      ctx.save();
      ctx.clip();
      // 硬朗冷暗切面
      const cx = pts.reduce((a, b) => a + b[0], 0) / pts.length;
      ctx.fillStyle = fillDark;
      ctx.fillRect(cx + 2, 0, W, H);
      // 顶棱霜雪自然贴合岩石轮廓（彻底修复悬空椭圆白边）
      if (withSnow) {
        const minY = Math.min(...pts.map(p => p[1]));
        const xs = pts.map(p => p[0]);
        const spanW = (Math.max(...xs) - Math.min(...xs)) * 0.56;
        ctx.fillStyle = SNOW_EDGE;
        ctx.beginPath();
        ctx.moveTo(cx - spanW - 14, minY - 10);
        ctx.lineTo(cx + spanW + 14, minY - 10);
        ctx.lineTo(cx + spanW + 14, minY + 28);
        ctx.quadraticCurveTo(cx + spanW * 0.3, minY + 38, cx, minY + 26);
        ctx.quadraticCurveTo(cx - spanW * 0.35, minY + 36, cx - spanW - 14, minY + 26);
        ctx.closePath();
        ctx.fill();
        ctx.save();
        ctx.translate(-2, -7);
        ctx.fillStyle = SNOW_HI;
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
      stroke(ctx, INK, 5.0);
      ctx.restore();
    }

    if (variant === 0) {
      drawAngularSlab([[42, baseY], [34, 92], [84, 52], [154, 44], [192, 88], [182, baseY]], '#525d72', '#374052', true);
      drawAngularSlab([[150, baseY + 2], [164, 102], [218, 86], [248, 122], [236, baseY + 2]], '#465064', '#2f3747', true);
      drawAngularSlab([[18, baseY + 3], [28, 126], [76, 118], [94, baseY + 3]], '#5d697f', '#3f495c', false);
    } else {
      drawAngularSlab([[74, baseY], [68, 78], [134, 38], [202, 62], [222, 114], [208, baseY]], '#4d586c', '#333b4c', true);
      drawAngularSlab([[26, baseY + 2], [38, 106], [88, 92], [116, baseY + 2]], '#5a667c', '#3d4759', true);
      drawAngularSlab([[188, baseY + 3], [204, 126], [250, 120], [260, baseY + 3]], '#444e60', '#2c3444', false);
    }

    // 几块散落高山地衣斑点（橄榄淡绿，长白山苔原岩石特征）
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = 'rgba(136, 168, 122, 0.52)';
      ctx.beginPath();
      ctx.ellipse(88 + i * 28 + (rng() - 0.5) * 14, baseY - 26 - (i % 2) * 20, 7.5, 4.5, rng(), 0, Math.PI * 2);
      ctx.fill();
    }

    // 石脚迎风雪堆
    ctx.fillStyle = SNOW_HI;
    ctx.beginPath(); ctx.ellipse(140, baseY + 4, 104, 12, 0, Math.PI, Math.PI * 2); ctx.fill();
    stroke(ctx, SNOW_LINE, 3.0);

    return packSprite('黑玄武岩乱石堆 #' + (variant + 1), c, 140, baseY, 0.48);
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
