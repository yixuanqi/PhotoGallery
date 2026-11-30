window.Changbai2D = window.Changbai2D || {};

(function (NS) {
  'use strict';

  const { seededRng } = NS.Noise;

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
        { x: 2360, y: 2880, r: 115 }
      ];
      const nearRes = (x, y) => reserved.some(s => Math.hypot(x - s.x, y - s.y) < s.r);

      for (let x = 90; x <= W - 90; x += 116) {
        const jx = x + (rng() - 0.5) * 42;
        if (Math.abs(jx - 4480) < 160) continue;
        trees.push({
          kind: rng() > 0.72 ? 'beautyPine' : (rng() > 0.36 ? 'tallPine' : 'pine'),
          variant: Math.floor(rng() * 3),
          x: jx, y: northWallY(jx) - 52,
          scale: 1.04 + rng() * 0.24, flip: rng() > 0.5 ? 1 : -1,
          castOblique: false, collideR: 0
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
      const wfDip = Math.exp(-Math.pow((x - 2100) / 420, 2)) * 90;
      return 470 + wfDip + Math.sin(x * 0.0018 + 0.6) * 44 + Math.cos(x * 0.0040) * 18 - (x > 3150 ? (x - 3150) * 0.05 : 0);
    }
    function southCliffY(x) {
      return 2780 - Math.sin(x * 0.0017 + 0.4) * 64 + Math.cos(x * 0.0038) * 22;
    }

    const waterfall = { x: 2100, topY: 165, baseY: 562, width: 320 };
    const plungePool = { x: 2100, y: 655, rx: 166, ry: 82 };

    const hotSpringTerraces = [
      { id: 'julong1', x: 1090, y: 890,  rx: 108, ry: 60, rimCol: '#d9b84a', mineralCol: '#efe086', waterTop: '#88f0e4', waterBot: '#32b8b5' },
      { id: 'julong2', x: 1295, y: 1030, rx: 124, ry: 66, rimCol: '#c6723c', mineralCol: '#e49a5c', waterTop: '#76e8dc', waterBot: '#29a6a8' },
      { id: 'julong3', x: 1475, y: 1195, rx: 132, ry: 70, rimCol: '#5d9e6a', mineralCol: '#9ad28c', waterTop: '#6ce6cf', waterBot: '#219498' },
      { id: 'julong4', x: 1630, y: 1365, rx: 112, ry: 60, rimCol: '#7ca7cc', mineralCol: '#c8e4f5', waterTop: '#96f2f6', waterBot: '#3ea4be' }
    ];
    const hotSpring = { x: 1360, y: 1120, rx: 360, ry: 270 };

    const frozenLake = { x: 2140, y: 1950, rx: 1060, ry: 520 };
    function isOnIce(x, y) {
      const dx = (x - frozenLake.x) / frozenLake.rx;
      const dy = (y - frozenLake.y) / frozenLake.ry;
      return (dx * dx + dy * dy) < 0.96;
    }

    const waterfallOutflowPts = sampleQuadPath([[2100, 725], [2120, 960], [2130, 1210], [2145, 1465]]);
    const springOutflowPts = sampleQuadPath([[1680, 1410], [1745, 1490], [1815, 1580]]);

    const thinIceZones = [
      { id: 'hotInletThin',  x: 1835, y: 1620, rx: 175, ry: 98,  safeX: 1585, safeY: 1685, stress: 0, crackCd: 0, breakFlash: 0 },
      { id: 'wfInletThin',   x: 2150, y: 1515, rx: 185, ry: 96,  safeX: 2420, safeY: 1480, stress: 0, crackCd: 0, breakFlash: 0 },
      { id: 'boatThin',      x: 1945, y: 2050, rx: 170, ry: 102, safeX: 1605, safeY: 2175, stress: 0, crackCd: 0, breakFlash: 0 },
      { id: 'jadeThin',      x: 2560, y: 1900, rx: 195, ry: 115, safeX: 2910, safeY: 1985, stress: 0, crackCd: 0, breakFlash: 0 }
    ];

    function isInBlockedPool(x, y) {
      if (((x - plungePool.x) / (plungePool.rx - 14)) ** 2 + ((y - plungePool.y) / (plungePool.ry - 12)) ** 2 < 1.0) return true;
      for (let i = 0; i < hotSpringTerraces.length; i++) {
        const tp = hotSpringTerraces[i];
        if (((x - tp.x) / (tp.rx - 18)) ** 2 + ((y - tp.y) / (tp.ry - 14)) ** 2 < 1.0) return true;
      }
      return false;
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
      [560, 2420], [670, 1780], [820, 1180], [1050, 720], [1560, 760], [1860, 880], [2120, 910], [2440, 860], [3080, 840], [3640, 770]
    ]);

    const nePassStairs = buildStairFlight(northSpringSpline, northSpringSpline.totalLen - 185, northSpringSpline.totalLen - 28, 26, 84, 11, 'log');
    const swPassStairs = buildStairFlight(southShoreSpline, 28, 172, 26, 84, 11, 'log');
    const wfBridgeFlight = buildStairFlight(northSpringSpline, 2410, 2595, 22, 82, 11, 'bridge');
    const stairFlights = [nePassStairs, swPassStairs, wfBridgeFlight];

    const gatePosts = computeFlankingPosts(northSpringSpline, northSpringSpline.totalLen - 18, 64)
      .concat(computeFlankingPosts(southShoreSpline, 18, 64));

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
      const c = document.createElement('canvas');
      c.width = 1800; c.height = 900;
      const g = c.getContext('2d');
      const sky = g.createLinearGradient(0, 0, 0, 900);
      sky.addColorStop(0.0, '#84b3e3');
      sky.addColorStop(0.42, '#b9d8f4');
      sky.addColorStop(0.76, '#d8eaf9');
      sky.addColorStop(1.0, '#b5cfe8');
      g.fillStyle = sky; g.fillRect(0, 0, 1800, 900);

      const peaks = [
        [0, 290], [160, 185], [340, 224], [560, 122], [770, 180],
        [895, 198], [945, 198], [1065, 108], [1240, 168], [1460, 114], [1650, 178], [1800, 224]
      ];
      g.beginPath(); g.moveTo(0, 900);
      peaks.forEach(([x, y]) => g.lineTo(x, y));
      g.lineTo(1800, 900); g.closePath();
      const mg = g.createLinearGradient(0, 108, 0, 360);
      mg.addColorStop(0.0, '#ffffff');
      mg.addColorStop(0.50, '#cce2f6');
      mg.addColorStop(1.0, '#88abd4');
      g.fillStyle = mg; g.fill();
      g.strokeStyle = '#688cb8'; g.lineWidth = 2.4; g.stroke();
      return c;
    }

    function createTerrainCanvas(forestPatches) {
      const { canvas: c, ctx: tctx } = createScaledCanvas(W, H);
      const rng = seededRng(14044);

      const fogG = tctx.createLinearGradient(0, 2580, 0, H);
      fogG.addColorStop(0.0, 'rgba(176, 206, 236, 0.24)');
      fogG.addColorStop(0.5, 'rgba(196, 220, 245, 0.72)');
      fogG.addColorStop(1.0, 'rgba(218, 234, 250, 0.94)');
      tctx.fillStyle = fogG;
      tctx.fillRect(0, 2560, W, H - 2560);

      for (let row = 0; row < 2; row++) {
        const alpha = 0.36 - row * 0.12;
        const sc = 0.42 - row * 0.08;
        for (let tx = 50; tx < W - 50; tx += 64) {
          const jx = tx + (rng() - 0.5) * 30;
          const by = southCliffY(jx) + 132 + row * 72 + (rng() - 0.5) * 20;
          const tw = 24 * sc, th = 40 * sc;
          tctx.fillStyle = `rgba(74, 112, 134, ${alpha})`;
          tctx.beginPath(); tctx.moveTo(jx, by - th); tctx.lineTo(jx + tw, by); tctx.lineTo(jx - tw, by); tctx.closePath(); tctx.fill();
        }
      }

      tctx.save();
      tctx.beginPath();
      for (let x = 0; x <= W; x += 26) {
        const y = northWallY(x) - 64;
        if (x === 0) tctx.moveTo(x, y); else tctx.lineTo(x, y);
      }
      for (let x = W; x >= 0; x -= 26) tctx.lineTo(x, southCliffY(x));
      tctx.closePath();

      const surfG = tctx.createLinearGradient(0, 440, 0, 2820);
      surfG.addColorStop(0.0, '#f3f8fd');
      surfG.addColorStop(0.5, '#f8fafd');
      surfG.addColorStop(1.0, '#eaf2fc');
      tctx.fillStyle = surfG;
      tctx.fill();
      tctx.clip();

      for (let i = 0; i < 125; i++) {
        const rx = rng() * W, ry = 480 + rng() * 2280;
        const rw = 190 + rng() * 260;
        const g = tctx.createRadialGradient(rx, ry, 20, rx, ry, rw);
        g.addColorStop(0, i % 2 === 0 ? 'rgba(202, 224, 248, 0.34)' : 'rgba(255, 251, 240, 0.42)');
        g.addColorStop(1, 'rgba(202, 224, 248, 0)');
        tctx.fillStyle = g;
        tctx.beginPath(); tctx.ellipse(rx, ry, rw, rw * 0.56, 0, 0, Math.PI * 2); tctx.fill();
      }

      forestPatches.forEach(fp => {
        const g = tctx.createRadialGradient(fp.x, fp.y, 16, fp.x, fp.y, fp.rx);
        g.addColorStop(0, 'rgba(98, 86, 74, 0.28)');
        g.addColorStop(1, 'rgba(98, 86, 74, 0)');
        tctx.fillStyle = g;
        tctx.beginPath(); tctx.ellipse(fp.x, fp.y, fp.rx, fp.ry, 0, 0, Math.PI * 2); tctx.fill();
      });

      tctx.lineCap = 'round'; tctx.lineJoin = 'round';
      [southShoreSpline.pts, northSpringSpline.pts].forEach(pts => {
        tctx.beginPath();
        pts.forEach((p, i) => { if (i === 0) tctx.moveTo(p.x, p.y); else tctx.lineTo(p.x, p.y); });
        tctx.strokeStyle = 'rgba(196, 214, 236, 0.46)'; tctx.lineWidth = 60; tctx.stroke();
        tctx.strokeStyle = 'rgba(242, 238, 230, 0.52)'; tctx.lineWidth = 34; tctx.stroke();
      });

      [waterfallOutflowPts, springOutflowPts].forEach((pts, idx) => {
        tctx.save();
        tctx.lineCap = 'round'; tctx.lineJoin = 'round';
        tctx.beginPath();
        pts.forEach((p, i) => { if (i === 0) tctx.moveTo(p.x, p.y); else tctx.lineTo(p.x, p.y); });
        tctx.strokeStyle = idx === 0 ? 'rgba(92, 138, 174, 0.52)' : 'rgba(116, 98, 72, 0.52)';
        tctx.lineWidth = idx === 0 ? 74 : 52; tctx.stroke();
        tctx.strokeStyle = idx === 0 ? '#4ca8c4' : '#40bdb9';
        tctx.lineWidth = idx === 0 ? 48 : 30; tctx.stroke();
        tctx.strokeStyle = 'rgba(220, 250, 255, 0.72)';
        tctx.lineWidth = idx === 0 ? 18 : 10; tctx.stroke();
        tctx.restore();
      });

      tctx.save();
      tctx.fillStyle = '#e7f2fc';
      tctx.beginPath();
      tctx.ellipse(frozenLake.x, frozenLake.y + 10, frozenLake.rx + 46, frozenLake.ry + 34, -0.03, 0, Math.PI * 2);
      tctx.fill();
      tctx.strokeStyle = '#9dbcd9'; tctx.lineWidth = 4.4; tctx.stroke();

      const lakeG = tctx.createRadialGradient(frozenLake.x - 160, frozenLake.y - 68, 55, frozenLake.x, frozenLake.y, frozenLake.rx);
      lakeG.addColorStop(0.0, '#eefaff');
      lakeG.addColorStop(0.36, '#c2e8fc');
      lakeG.addColorStop(0.74, '#7ec2ea');
      lakeG.addColorStop(1.0, '#5a99c4');
      tctx.beginPath();
      tctx.ellipse(frozenLake.x, frozenLake.y, frozenLake.rx, frozenLake.ry, -0.03, 0, Math.PI * 2);
      tctx.fillStyle = lakeG; tctx.fill();
      tctx.strokeStyle = '#5c8cb6'; tctx.lineWidth = 5.4; tctx.stroke();
      tctx.clip();

      tctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
      [[-520, 165], [240, 215]].forEach(([ox, w]) => {
        tctx.beginPath();
        tctx.moveTo(frozenLake.x + ox - 260, frozenLake.y + 560);
        tctx.lineTo(frozenLake.x + ox + 220, frozenLake.y - 560);
        tctx.lineTo(frozenLake.x + ox + 220 + w, frozenLake.y - 560);
        tctx.lineTo(frozenLake.x + ox - 260 + w, frozenLake.y + 560);
        tctx.closePath(); tctx.fill();
      });

      tctx.strokeStyle = 'rgba(255, 255, 255, 0.68)'; tctx.lineWidth = 2.4;
      [
        [[-780, 68], [-310, -36], [125, 62], [680, -28]],
        [[-310, -36], [-90, -245], [210, -310]],
        [[125, 62], [360, 260], [720, 220]]
      ].forEach(seg => {
        tctx.beginPath();
        seg.forEach(([ox, oy], i) => {
          const px = frozenLake.x + ox, py = frozenLake.y + oy;
          if (i === 0) tctx.moveTo(px, py); else tctx.lineTo(px, py);
        });
        tctx.stroke();
      });

      thinIceZones.forEach(z => {
        const tg = tctx.createRadialGradient(z.x, z.y, 16, z.x, z.y, z.rx);
        tg.addColorStop(0.0, 'rgba(22, 74, 104, 0.56)');
        tg.addColorStop(0.65, 'rgba(38, 102, 134, 0.32)');
        tg.addColorStop(1.0, 'rgba(38, 102, 134, 0)');
        tctx.fillStyle = tg;
        tctx.beginPath(); tctx.ellipse(z.x, z.y, z.rx, z.ry, 0, 0, Math.PI * 2); tctx.fill();

        tctx.strokeStyle = 'rgba(224, 246, 255, 0.65)'; tctx.lineWidth = 1.6;
        for (let k = 0; k < 5; k++) {
          const a = k * 1.25 + 0.3;
          tctx.beginPath();
          tctx.moveTo(z.x, z.y);
          tctx.lineTo(z.x + Math.cos(a) * z.rx * 0.62, z.y + Math.sin(a) * z.ry * 0.62);
          tctx.stroke();
        }
      });

      [[1890, 2005], [2900, 1785]].forEach(([hx, hy]) => {
        tctx.fillStyle = 'rgba(18, 66, 94, 0.28)';
        tctx.beginPath(); tctx.ellipse(hx, hy, 28, 17, 0, 0, Math.PI * 2); tctx.fill();
      });
      tctx.restore();

      // 聚龙四级五彩阶梯温泉群
      hotSpringTerraces.forEach((tp, idx) => {
        tctx.save();
        const thawG = tctx.createRadialGradient(tp.x, tp.y, tp.ry * 0.5, tp.x, tp.y, tp.rx + 84);
        thawG.addColorStop(0.0, idx === 1 ? 'rgba(156, 86, 48, 0.68)' : (idx === 2 ? 'rgba(72, 118, 76, 0.60)' : 'rgba(134, 112, 66, 0.66)'));
        thawG.addColorStop(0.6, 'rgba(138, 106, 78, 0.28)');
        thawG.addColorStop(1.0, 'rgba(138, 106, 78, 0)');
        tctx.fillStyle = thawG;
        tctx.beginPath(); tctx.ellipse(tp.x, tp.y, tp.rx + 84, tp.ry + 62, 0, 0, Math.PI * 2); tctx.fill();

        tctx.fillStyle = tp.rimCol;
        tctx.strokeStyle = '#3b2f37'; tctx.lineWidth = 4.0;
        tctx.beginPath(); tctx.ellipse(tp.x, tp.y + 7, tp.rx + 14, tp.ry + 11, 0, 0, Math.PI * 2); tctx.fill(); tctx.stroke();

        tctx.fillStyle = tp.mineralCol;
        tctx.beginPath(); tctx.ellipse(tp.x, tp.y + 1, tp.rx + 6, tp.ry + 5, 0, 0, Math.PI * 2); tctx.fill();

        const wg = tctx.createRadialGradient(tp.x - 16, tp.y - 10, 12, tp.x, tp.y, tp.rx);
        wg.addColorStop(0.0, tp.waterTop);
        wg.addColorStop(0.65, tp.waterBot);
        wg.addColorStop(1.0, '#1e6e7d');
        tctx.fillStyle = wg;
        tctx.strokeStyle = '#3b2f37'; tctx.lineWidth = 3.2;
        tctx.beginPath(); tctx.ellipse(tp.x, tp.y, tp.rx, tp.ry, 0, 0, Math.PI * 2); tctx.fill(); tctx.stroke();

        if (idx < hotSpringTerraces.length - 1) {
          const nxt = hotSpringTerraces[idx + 1];
          tctx.strokeStyle = 'rgba(218, 255, 252, 0.78)'; tctx.lineWidth = 14; tctx.lineCap = 'round';
          tctx.beginPath(); tctx.moveTo(tp.x + tp.rx * 0.48, tp.y + tp.ry * 0.65); tctx.lineTo(nxt.x - nxt.rx * 0.35, nxt.y - nxt.ry * 0.45); tctx.stroke();
        }
        tctx.restore();
      });

      // 瀑下冰瀑跌水潭
      tctx.save();
      const pp = plungePool;
      const pThaw = tctx.createRadialGradient(pp.x, pp.y, 40, pp.x, pp.y, pp.rx + 78);
      pThaw.addColorStop(0, 'rgba(130, 178, 212, 0.52)'); pThaw.addColorStop(1, 'rgba(130, 178, 212, 0)');
      tctx.fillStyle = pThaw;
      tctx.beginPath(); tctx.ellipse(pp.x, pp.y, pp.rx + 78, pp.ry + 55, 0, 0, Math.PI * 2); tctx.fill();

      const pg = tctx.createRadialGradient(pp.x, pp.y - 12, 18, pp.x, pp.y, pp.rx);
      pg.addColorStop(0.0, '#d8f9ff');
      pg.addColorStop(0.45, '#5cc2dc');
      pg.addColorStop(0.85, '#25769c');
      pg.addColorStop(1.0, '#3a5d7c');
      tctx.fillStyle = pg;
      tctx.strokeStyle = '#384e68'; tctx.lineWidth = 4.2;
      tctx.beginPath(); tctx.ellipse(pp.x, pp.y, pp.rx, pp.ry, 0, 0, Math.PI * 2); tctx.fill(); tctx.stroke();
      tctx.restore();

      const lakeDeerPts = sampleQuadPath([[3180, 2280], [3280, 2210], [3370, 2150], [3445, 2095]]);
      for (let i = 1; i < lakeDeerPts.length; i += 2) {
        const p0 = lakeDeerPts[i - 1], p1 = lakeDeerPts[i];
        const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x) + Math.PI * 0.5;
        tctx.save(); tctx.translate(p1.x, p1.y); tctx.rotate(ang);
        tctx.fillStyle = 'rgba(118, 154, 198, 0.64)';
        tctx.beginPath(); tctx.ellipse(-3.5, 0, 2.5, 5, -0.15, 0, Math.PI * 2); tctx.ellipse(3.5, 0, 2.5, 5, 0.15, 0, Math.PI * 2); tctx.fill();
        tctx.restore();
      }

      stairFlights.forEach(fl => paintStairFlight(tctx, fl));
      tctx.restore();

      // 北侧高耸火山玄武岩壁 + 68米半冻长白冰瀑立面
      paintCliffWall(tctx, 0, 1835, (x) => northWallY(x) - 72, 82, 601, false);
      paintCliffWall(tctx, 2365, W, (x) => northWallY(x) - 72, 82, 607, false);

      tctx.save();
      const wx = waterfall.x, wTop = waterfall.topY, wBot = waterfall.baseY, wHalf = waterfall.width * 0.5;
      const drawGorgeWing = (xStart, xEnd) => {
        const g = tctx.createLinearGradient(0, wTop - 30, 0, wBot + 40);
        g.addColorStop(0, '#5a687f'); g.addColorStop(0.55, '#3b465c'); g.addColorStop(1, '#262f40');
        tctx.fillStyle = g;
        tctx.strokeStyle = '#241e28'; tctx.lineWidth = 3.2;
        tctx.beginPath();
        tctx.moveTo(xStart, wTop - 16);
        tctx.lineTo(xEnd, wTop + 14);
        tctx.lineTo(xEnd, wBot + 36);
        tctx.lineTo(xStart, wBot + 24);
        tctx.closePath();
        tctx.fill(); tctx.stroke();
        tctx.fillStyle = '#fffdf8';
        tctx.beginPath(); tctx.ellipse((xStart + xEnd) * 0.5, wTop, Math.abs(xEnd - xStart) * 0.54, 16, 0, 0, Math.PI * 2); tctx.fill();
      };
      drawGorgeWing(wx - wHalf - 115, wx - wHalf + 18);
      drawGorgeWing(wx + wHalf - 18, wx + wHalf + 115);

      const iceCurtainG = tctx.createLinearGradient(0, wTop, 0, wBot + 30);
      iceCurtainG.addColorStop(0.0, '#eaf7ff');
      iceCurtainG.addColorStop(0.35, '#a8dbf8');
      iceCurtainG.addColorStop(0.78, '#66b2df');
      iceCurtainG.addColorStop(1.0, '#4489bc');
      tctx.fillStyle = iceCurtainG;
      tctx.beginPath();
      tctx.moveTo(wx - wHalf, wTop + 10);
      tctx.lineTo(wx + wHalf, wTop + 10);
      tctx.lineTo(wx + wHalf + 16, wBot + 32);
      tctx.lineTo(wx - wHalf - 16, wBot + 32);
      tctx.closePath();
      tctx.fill();

      for (let k = -6; k <= 6; k++) {
        if (Math.abs(k) <= 1) continue;
        const ix = wx + k * 23;
        const iw = 16 + (Math.abs(k) % 2) * 7;
        const ih = (wBot - wTop) * (0.72 + ((Math.abs(k) * 19) % 10) * 0.032);
        const colG = tctx.createLinearGradient(ix - iw, wTop, ix + iw, wTop + ih);
        colG.addColorStop(0, '#f4fcff'); colG.addColorStop(0.55, '#bce6fc'); colG.addColorStop(1, '#72b9e4');
        tctx.fillStyle = colG;
        tctx.strokeStyle = '#4e7ea8'; tctx.lineWidth = 2.2;
        tctx.beginPath();
        tctx.moveTo(ix - iw * 0.55, wTop + 6);
        tctx.lineTo(ix + iw * 0.55, wTop + 6);
        tctx.lineTo(ix + iw * 0.36, wTop + ih * 0.72);
        tctx.lineTo(ix, wTop + ih);
        tctx.lineTo(ix - iw * 0.36, wTop + ih * 0.72);
        tctx.closePath();
        tctx.fill(); tctx.stroke();
      }

      const flowG = tctx.createLinearGradient(wx - 44, 0, wx + 44, 0);
      flowG.addColorStop(0.0, 'rgba(130, 212, 240, 0.72)');
      flowG.addColorStop(0.3, 'rgba(232, 252, 255, 0.94)');
      flowG.addColorStop(0.5, '#ffffff');
      flowG.addColorStop(0.7, 'rgba(232, 252, 255, 0.94)');
      flowG.addColorStop(1.0, 'rgba(130, 212, 240, 0.72)');
      tctx.fillStyle = flowG;
      tctx.fillRect(wx - 42, wTop + 12, 84, wBot - wTop + 26);

      tctx.fillStyle = '#fffdf8';
      tctx.beginPath(); tctx.ellipse(wx - 92, wTop + 6, 78, 18, 0.05, 0, Math.PI * 2); tctx.fill();
      tctx.beginPath(); tctx.ellipse(wx + 92, wTop + 6, 78, 18, -0.05, 0, Math.PI * 2); tctx.fill();
      tctx.restore();

      paintCliffWall(tctx, 0, W, southCliffY, 138, 619, true);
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
        { x: 2120, y: 1120, r: 150 },
        { x: 1090, y: 890,  r: 175 },
        { x: 1295, y: 1030, r: 185 },
        { x: 1475, y: 1195, r: 195 },
        { x: 1630, y: 1365, r: 185 },
        { x: 3450, y: 2090, r: 135 },
        { x: 2740, y: 920,  r: 135 }
      ];
      const nearRes = (x, y) => reserved.some(s => Math.hypot(x - s.x, y - s.y) < s.r);

      for (let x = 90; x <= W - 90; x += 116) {
        const jx = x + (rng() - 0.5) * 38;
        if (Math.abs(jx - 2100) < 310 || Math.abs(jx - 3640) < 155) continue;
        const nearWf = Math.abs(jx - 2100) < 580;
        trees.push({
          kind: nearWf ? 'rimeTree' : (rng() > 0.65 ? 'beautyPine' : (rng() > 0.4 ? 'tallPine' : 'alpineBirch')),
          variant: Math.floor(rng() * 3),
          x: jx, y: northWallY(jx) - 52,
          scale: 1.02 + rng() * 0.24, flip: rng() > 0.5 ? 1 : -1,
          castOblique: false, collideR: 0
        });
      }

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
          if (!isWalkableGround(x, y) || y < northWallY(x) + 52 || y > southCliffY(x) - 48) continue;
          const ldx = (x - frozenLake.x) / (frozenLake.rx + 66);
          const ldy = (y - frozenLake.y) / (frozenLake.ry + 52);
          if (ldx * ldx + ldy * ldy < 1.0) continue;
          if (isInStairCorridor(x, y, stairFlights, 32)) continue;
          if (nearRes(x, y) || distTrail(x, y) < 88) continue;
          if (rng() > 0.66) continue;
          if (interior.some(t => Math.hypot(x - t.x, y - t.y) < 132)) continue;

          const nearMist = Math.hypot(x - 1500, y - 1100) < 560 || Math.hypot(x - 2100, y - 750) < 520;
          const roll = rng();
          const kind = nearMist && roll < 0.52 ? 'rimeTree'
                     : (roll < 0.20 ? 'beautyPine'
                     : (roll < 0.44 ? 'alpineBirch'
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
      getElevation,
      getDisplayAltitudeMeters,
      getWindExposure,
      distTrail,
      stairFlights,
      gatePosts,
      waterfall,
      plungePool,
      hotSpringTerraces,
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
        { id: 'lakeNorthGinseng',    x: 2740, y: 920,  kind: 'ginseng', discovered: false, harvested: false, glintPhase: 1.1 }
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
      // 悬空原木栈桥净宽内完全畅通！
      if (x >= BRIDGE_X0 + 14 && x <= BRIDGE_X1 - 14) return false;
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
      const c = document.createElement('canvas');
      c.width = 1800; c.height = 900;
      const g = c.getContext('2d');
      const sky = g.createLinearGradient(0, 0, 0, 900);
      sky.addColorStop(0.0, '#6d9dd8');
      sky.addColorStop(0.36, '#a4c8ec');
      sky.addColorStop(0.72, '#cfe3f6');
      sky.addColorStop(1.0, '#aebfd4');
      g.fillStyle = sky; g.fillRect(0, 0, 1800, 900);

      // 迫近眼前的锯齿火山口十六峰峭壁（海拔已逼近天池！）
      const peaks = [
        [0, 310], [140, 185], [310, 232], [510, 118], [720, 178],
        [930, 88], [1140, 162], [1360, 102], [1580, 174], [1800, 220]
      ];
      g.beginPath(); g.moveTo(0, 900);
      peaks.forEach(([x, y]) => g.lineTo(x, y));
      g.lineTo(1800, 900); g.closePath();
      const mg = g.createLinearGradient(0, 88, 0, 380);
      mg.addColorStop(0.0, '#ffffff');
      mg.addColorStop(0.45, '#c6ddf2');
      mg.addColorStop(1.0, '#7896bc');
      g.fillStyle = mg; g.fill();
      g.strokeStyle = '#5878a0'; g.lineWidth = 2.6; g.stroke();
      return c;
    }

    function createTerrainCanvas(forestPatches) {
      const { canvas: c, ctx: tctx } = createScaledCanvas(W, H);
      const rng = seededRng(15033);

      // (a) 南崖外翻涌云海与隐约可见的冰瀑谷白雾
      const abyssG = tctx.createLinearGradient(0, 2380, 0, H);
      abyssG.addColorStop(0.0, 'rgba(176, 206, 236, 0.18)');
      abyssG.addColorStop(0.5, 'rgba(196, 220, 245, 0.72)');
      abyssG.addColorStop(1.0, 'rgba(218, 234, 250, 0.94)');
      tctx.fillStyle = abyssG;
      tctx.fillRect(0, 2360, W, H - 2360);

      for (let i = 0; i < 24; i++) {
        const cx = 80 + i * 175 + (rng() - 0.5) * 48;
        const cy = southCliffY(cx) + 150 + (rng() - 0.5) * 52;
        tctx.fillStyle = 'rgba(248, 252, 255, 0.44)';
        tctx.beginPath(); tctx.ellipse(cx, cy, 108 + rng() * 76, 26 + rng() * 14, 0, 0, Math.PI * 2); tctx.fill();
      }

      // (b) 实体高山苔原火山灰雪面（比山下冷峻深邃，带火山浮石碎砾肌理！）
      tctx.save();
      tctx.beginPath();
      for (let x = 0; x <= W; x += 26) {
        const y = northWallY(x) - 64;
        if (x === 0) tctx.moveTo(x, y); else tctx.lineTo(x, y);
      }
      for (let x = W; x >= 0; x -= 26) tctx.lineTo(x, southCliffY(x));
      tctx.closePath();

      const surfG = tctx.createLinearGradient(0, 380, 0, 2620);
      surfG.addColorStop(0.0, '#edf3fa');
      surfG.addColorStop(0.5, '#f2f6fb');
      surfG.addColorStop(1.0, '#e5eef8');
      tctx.fillStyle = surfG;
      tctx.fill();
      tctx.clip();

      // 高海拔风塑雪波纹
      for (let i = 0; i < 115; i++) {
        const rx = rng() * W, ry = 420 + rng() * 2120;
        const rw = 170 + rng() * 250;
        const g = tctx.createRadialGradient(rx, ry, 18, rx, ry, rw);
        g.addColorStop(0, i % 2 === 0 ? 'rgba(186, 208, 236, 0.36)' : 'rgba(255, 253, 248, 0.44)');
        g.addColorStop(1, 'rgba(186, 208, 236, 0)');
        tctx.fillStyle = g;
        tctx.beginPath(); tctx.ellipse(rx, ry, rw, rw * 0.46, -0.12, 0, Math.PI * 2); tctx.fill();
      }

      // 狭管风口暗灰火山渣砾底床
      WIND_SCOURED_ZONES.forEach(z => {
        const g = tctx.createRadialGradient(z.x, z.y, 24, z.x, z.y, z.rx);
        g.addColorStop(0.0, 'rgba(58, 66, 82, 0.46)');
        g.addColorStop(0.65, 'rgba(84, 94, 114, 0.20)');
        g.addColorStop(1.0, 'rgba(84, 94, 114, 0)');
        tctx.fillStyle = g;
        tctx.beginPath(); tctx.ellipse(z.x, z.y, z.rx, z.ry, -0.08, 0, Math.PI * 2); tctx.fill();
      });

      // 浮石柱与岳桦底部火山岩碎石晕
      forestPatches.forEach(fp => {
        const g = tctx.createRadialGradient(fp.x, fp.y, 16, fp.x, fp.y, fp.rx);
        g.addColorStop(0, 'rgba(66, 74, 92, 0.36)');
        g.addColorStop(1, 'rgba(66, 74, 92, 0)');
        tctx.fillStyle = g;
        tctx.beginPath(); tctx.ellipse(fp.x, fp.y, fp.rx, fp.ry, 0, 0, Math.PI * 2); tctx.fill();
      });

      // 背风暖石岩穴地面暖棕砾石晕
      const ag = tctx.createRadialGradient(alcovePos.x, alcovePos.y + 18, 16, alcovePos.x, alcovePos.y + 18, 128);
      ag.addColorStop(0, 'rgba(164, 134, 108, 0.48)'); ag.addColorStop(1, 'rgba(164, 134, 108, 0)');
      tctx.fillStyle = ag;
      tctx.beginPath(); tctx.ellipse(alcovePos.x, alcovePos.y + 18, 128, 72, 0, 0, Math.PI * 2); tctx.fill();

      // S 形盘山主道 + 东西双绕行道
      tctx.lineCap = 'round'; tctx.lineJoin = 'round';
      [mainCanyonSpline.pts, westBypassSpline.pts, eastBypassSpline.pts].forEach(pts => {
        tctx.beginPath();
        pts.forEach((p, i) => { if (i === 0) tctx.moveTo(p.x, p.y); else tctx.lineTo(p.x, p.y); });
        tctx.strokeStyle = 'rgba(180, 200, 226, 0.48)'; tctx.lineWidth = 58; tctx.stroke();
        tctx.strokeStyle = 'rgba(234, 232, 228, 0.48)'; tctx.lineWidth = 32; tctx.stroke();
      });

      // --- 中段核心奇观：深邃「锦江火山熔岩大裂谷」（两侧柱状绝壁 + 谷底冰蓝暗流寒雾！） ---
      tctx.save();
      tctx.beginPath();
      for (let x = RIFT_X0; x <= RIFT_X1; x += 18) {
        const y = riftY(x);
        if (x === RIFT_X0) tctx.moveTo(x, y); else tctx.lineTo(x, y);
      }
      tctx.quadraticCurveTo(RIFT_X1 + 48, riftY(RIFT_X1) + RIFT_H * 0.5, RIFT_X1, riftY(RIFT_X1) + RIFT_H);
      for (let x = RIFT_X1; x >= RIFT_X0; x -= 18) {
        tctx.lineTo(x, riftY(x) + RIFT_H);
      }
      tctx.quadraticCurveTo(RIFT_X0 - 48, riftY(RIFT_X0) + RIFT_H * 0.5, RIFT_X0, riftY(RIFT_X0));
      tctx.closePath();

      const riftG = tctx.createLinearGradient(0, 1420, 0, 1740);
      riftG.addColorStop(0.0, '#1c2332');
      riftG.addColorStop(0.5, '#2b3952');
      riftG.addColorStop(1.0, '#3a4b68');
      tctx.fillStyle = riftG;
      tctx.fill();
      tctx.clip();

      // 裂谷深处若隐若现的乘槎河冰蓝地下暗流与寒岚
      tctx.strokeStyle = 'rgba(116, 198, 236, 0.42)'; tctx.lineWidth = 24;
      tctx.beginPath();
      for (let x = RIFT_X0; x <= RIFT_X1; x += 36) {
        const y = riftY(x) + RIFT_H * 0.72 + Math.sin(x * 0.015) * 10;
        if (x === RIFT_X0) tctx.moveTo(x, y); else tctx.lineTo(x, y);
      }
      tctx.stroke();

      // 裂谷深处漂浮的冷白峡谷寒雾
      for (let x = RIFT_X0 + 60; x < RIFT_X1 - 60; x += 140) {
        tctx.fillStyle = 'rgba(210, 232, 250, 0.28)';
        tctx.beginPath(); tctx.ellipse(x, riftY(x) + RIFT_H * 0.65, 92, 28, 0, 0, Math.PI * 2); tctx.fill();
      }
      tctx.restore();

      // 裂谷北壁陡峭玄武岩立面与垂挂雪檐
      paintCliffWall(tctx, RIFT_X0, RIFT_X1, riftY, 72, 741, false);
      // 裂谷南沿粗岩棱与雪边
      tctx.beginPath();
      for (let x = RIFT_X0; x <= RIFT_X1; x += 18) {
        const y = riftY(x) + RIFT_H;
        if (x === RIFT_X0) tctx.moveTo(x, y); else tctx.lineTo(x, y);
      }
      tctx.strokeStyle = '#384459'; tctx.lineWidth = 9; tctx.stroke();
      tctx.strokeStyle = '#fffdf8'; tctx.lineWidth = 5.5; tctx.stroke();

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

      // (c) 北侧火山峡谷壁 + 南侧云海绝壁
      paintCliffWall(tctx, 0, W, (x) => northWallY(x) - 64, 76, 701, false);
      paintCliffWall(tctx, 0, W, southCliffY, 142, 719, true);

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
        { x: 1560, y: 1185, r: 110 }  // 岩穴旁旧山客古物堆
      ];
      const nearRes = (x, y) => reserved.some(s => Math.hypot(x - s.x, y - s.y) < s.r);

      // 北崖后排高耸火山浮石尖峰与风吹岳桦
      for (let x = 90; x <= W - 90; x += 126) {
        const jx = x + (rng() - 0.5) * 40;
        if (Math.abs(jx - 3640) < 165) continue;
        trees.push({
          kind: rng() < 0.62 ? 'pumicePillar' : 'alpineBirch',
          variant: Math.floor(rng() * 2),
          x: jx, y: northWallY(jx) - 46,
          scale: 0.96 + rng() * 0.26, flip: rng() > 0.5 ? 1 : -1,
          castOblique: false, collideR: 0
        });
      }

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
          if (!isWalkableGround(x, y) || y < northWallY(x) + 48 || y > southCliffY(x) - 52) continue;
          if (isInLavaRiftBand(x, y, 56, 56)) continue;
          if (isInStairCorridor(x, y, stairFlights, 32)) continue;
          if (nearRes(x, y) || distTrail(x, y) < 88) continue;
          if (rng() > 0.64) continue;
          if (interior.some(t => Math.hypot(x - t.x, y - t.y) < 138)) continue;

          const roll = rng();
          const kind = roll < 0.34 ? 'pumicePillar' : (roll < 0.74 ? 'alpineBirch' : 'basaltScree');
          const tObj = {
            kind, variant: Math.floor(rng() * 2),
            x, y,
            scale: kind === 'pumicePillar' ? (0.86 + rng() * 0.28) : (0.86 + rng() * 0.24),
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
  // 第四幕重塑：天池环崖 · 乘槎河口 ('summit', 3800×2500, 海拔 2,189m – 2,580m)
  // ==================================================================
  function buildSummitScene() {
    const W = 3800, H = 2500;

    const tianchiLake = { x: 1850, y: 695, rx: 1280, ry: 410 };

    function northRimY(x) {
      const u = (x - 1850) / 1650;
      const crescent = 1135 - Math.min(1, u * u) * 355;
      const shoreDip = Math.exp(-Math.pow((x - 1560) / 360, 2)) * 105;
      return crescent - shoreDip + Math.sin(x * 0.0028 + 0.5) * 26;
    }
    function southCliffY(x) {
      const u = (x - 1850) / 1650;
      return 2070 - Math.min(1, u * u) * 240 - Math.sin(x * 0.0020 + 0.3) * 48;
    }

    const tianchiShore = { x: 1560, y: 1095, rx: 320, ry: 95 };
    function isOnIce(x, y) {
      const dx = (x - tianchiShore.x) / tianchiShore.rx;
      const dy = (y - tianchiShore.y) / tianchiShore.ry;
      return (dx * dx + dy * dy) < 1.0;
    }

    const chengchaRiver = buildArcChute('chengchaRiver', '乘槎河源头', [
      [2525, 920], [2605, 1180], [2690, 1490], [2760, 1820], [2820, 2120]
    ]);

    function isWalkableGround(x, y) {
      if (x < 210 || x > W - 210) return false;
      return y >= northRimY(x) + 18 && y <= southCliffY(x) - 14;
    }

    const mainTrailSpline = buildArcChute('sMain', '天池环崖道', [
      [560, 1695], [1010, 1480], [1560, 1215], [2120, 1340], [2635, 1315], [3060, 1420]
    ]);
    const swDownStairs = buildStairFlight(mainTrailSpline, 28, 176, 26, 84, 11, 'log');
    const outletBridge = buildStairFlight(mainTrailSpline, 2245, 2450, 22, 86, 11, 'bridge');
    const stairFlights = [swDownStairs, outletBridge];

    const expressChute = buildArcChute('summitExpress', '天池崖速降雪槽', [
      [3060, 1420], [3210, 1610], [3340, 1840], [3420, 2060]
    ]);
    const gatePosts = computeFlankingPosts(mainTrailSpline, 18, 64)
      .concat(computeFlankingPosts(expressChute, 0, 56));

    function distTrail(x, y) {
      let best = 99999;
      for (let i = 0; i < mainTrailSpline.pts.length; i++) {
        const d = Math.hypot(x - mainTrailSpline.pts[i].x, y - mainTrailSpline.pts[i].y);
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
      { x: 2295, y: 1275, rx: 190, ry: 105 },
      { x: 1560, y: 1110, rx: 220, ry: 92  },
      { x: 1190, y: 1560, rx: 185, ry: 102 },
      { x: 2880, y: 1210, rx: 175, ry: 95  }
    ];

    function getWindExposure(x, y) {
      let exp = 0.48;
      const dNorth = Math.max(0, y - northRimY(x));
      if (dNorth < 240) exp += (1 - dNorth / 240) * 0.34;
      for (let i = 0; i < WIND_SCOURED_ZONES.length; i++) {
        const z = WIND_SCOURED_ZONES[i];
        const d = Math.hypot((x - z.x) / z.rx, (y - z.y) / z.ry);
        if (d < 1.0) exp = Math.max(exp, 0.72 + (1 - d) * 0.28);
      }
      return Math.max(0.10, Math.min(1.0, exp));
    }

    function createBackdropCanvas() {
      const c = document.createElement('canvas');
      c.width = 1800; c.height = 900;
      const vctx = c.getContext('2d');

      const sky = vctx.createLinearGradient(0, 0, 0, 900);
      sky.addColorStop(0.0, '#6298db');
      sky.addColorStop(0.32, '#9bc3eb');
      sky.addColorStop(0.68, '#cfe4f8');
      sky.addColorStop(1.0, '#b5cfe8');
      vctx.fillStyle = sky;
      vctx.fillRect(0, 0, 1800, 900);

      vctx.fillStyle = 'rgba(255, 253, 248, 0.48)';
      [[260, 62, 160, 18], [760, 46, 190, 20], [1300, 58, 175, 18], [1640, 76, 130, 16]].forEach(([cx, cy, rx, ry]) => {
        vctx.beginPath(); vctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); vctx.fill();
      });
      return c;
    }

    function createTerrainCanvas(forestPatches) {
      const { canvas: c, ctx: tctx } = createScaledCanvas(W, H);
      const rng = seededRng(14022);

      const backPeaks = [
        [0, 580], [210, 310], [420, 390], [680, 210], [940, 315],
        [1240, 155], [1510, 250], [1810, 118], [2080, 235], [2380, 138],
        [2680, 260], [2980, 175], [3260, 295], [3540, 235], [3800, 440]
      ];
      tctx.beginPath();
      tctx.moveTo(0, 1280);
      backPeaks.forEach(([x, y]) => tctx.lineTo(x, y));
      tctx.lineTo(W, 1280);
      tctx.closePath();
      const pkG = tctx.createLinearGradient(0, 118, 0, 720);
      pkG.addColorStop(0.0, '#ffffff');
      pkG.addColorStop(0.42, '#dcecf9');
      pkG.addColorStop(0.82, '#8faed6');
      pkG.addColorStop(1.0, '#6785ac');
      tctx.fillStyle = pkG; tctx.fill();
      tctx.strokeStyle = '#5c7da8'; tctx.lineWidth = 3.8; tctx.lineJoin = 'round'; tctx.stroke();

      for (let i = 1; i < backPeaks.length - 1; i += 2) {
        const [px, py] = backPeaks[i], [nx, ny] = backPeaks[i + 1];
        tctx.fillStyle = 'rgba(72, 102, 144, 0.38)';
        tctx.beginPath();
        tctx.moveTo(px, py); tctx.lineTo(nx, ny);
        tctx.lineTo(px + (nx - px) * 0.58, ny + 210);
        tctx.closePath(); tctx.fill();
      }

      const tc = tianchiLake;
      tctx.save();
      tctx.fillStyle = '#eaf5fd';
      tctx.beginPath(); tctx.ellipse(tc.x, tc.y + 12, tc.rx + 56, tc.ry + 32, 0, 0, Math.PI * 2); tctx.fill();

      const tcG = tctx.createRadialGradient(tc.x - 180, tc.y - 60, 60, tc.x, tc.y, tc.rx);
      tcG.addColorStop(0.0, '#f4fcff');
      tcG.addColorStop(0.35, '#bee6fc');
      tcG.addColorStop(0.72, '#6eb8e6');
      tcG.addColorStop(1.0, '#4682b4');
      tctx.beginPath(); tctx.ellipse(tc.x, tc.y, tc.rx, tc.ry, 0, 0, Math.PI * 2);
      tctx.fillStyle = tcG; tctx.fill();
      tctx.strokeStyle = '#4c7ba6'; tctx.lineWidth = 5.0; tctx.stroke();
      tctx.clip();

      tctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
      [[-580, 210], [220, 260]].forEach(([ox, w]) => {
        tctx.beginPath();
        tctx.moveTo(tc.x + ox - 280, tc.y + 460);
        tctx.lineTo(tc.x + ox + 190, tc.y - 460);
        tctx.lineTo(tc.x + ox + 190 + w, tc.y - 460);
        tctx.lineTo(tc.x + ox - 280 + w, tc.y + 460);
        tctx.closePath(); tctx.fill();
      });
      tctx.strokeStyle = 'rgba(255, 255, 255, 0.78)'; tctx.lineWidth = 2.6;
      [
        [[-880, 40], [-320, -42], [180, 58], [780, -24]],
        [[-320, -42], [40, -180], [420, -140]],
        [[180, 58], [460, 210], [720, 175]]
      ].forEach(seg => {
        tctx.beginPath();
        seg.forEach(([ox, oy], i) => {
          if (i === 0) tctx.moveTo(tc.x + ox, tc.y + oy); else tctx.lineTo(tc.x + ox, tc.y + oy);
        });
        tctx.stroke();
      });
      tctx.restore();

      const abyssG = tctx.createLinearGradient(0, 1850, 0, H);
      abyssG.addColorStop(0, 'rgba(180, 208, 236, 0)');
      abyssG.addColorStop(0.45, 'rgba(196, 220, 245, 0.58)');
      abyssG.addColorStop(1, 'rgba(218, 234, 250, 0.90)');
      tctx.fillStyle = abyssG;
      tctx.fillRect(0, 1840, W, H - 1840);

      for (let i = 0; i < 28; i++) {
        const cx = 80 + i * 145 + (rng() - 0.5) * 44;
        const cy = southCliffY(cx) + 155 + (rng() - 0.5) * 52;
        tctx.fillStyle = 'rgba(248, 252, 255, 0.44)';
        tctx.beginPath(); tctx.ellipse(cx, cy, 102 + rng() * 72, 24 + rng() * 14, 0, 0, Math.PI * 2); tctx.fill();
      }

      tctx.save();
      tctx.beginPath();
      for (let x = 0; x <= W; x += 22) {
        const y = northRimY(x);
        if (x === 0) tctx.moveTo(x, y); else tctx.lineTo(x, y);
      }
      for (let x = W; x >= 0; x -= 22) tctx.lineTo(x, southCliffY(x));
      tctx.closePath();

      const surfG = tctx.createLinearGradient(0, 760, 0, 2120);
      surfG.addColorStop(0.0, '#ecf4fc');
      surfG.addColorStop(0.5, '#f5f9fd');
      surfG.addColorStop(1.0, '#e5effa');
      tctx.fillStyle = surfG;
      tctx.fill();
      tctx.clip();

      for (let i = 0; i < 95; i++) {
        const rx = rng() * W, ry = 760 + rng() * 1300;
        const rw = 160 + rng() * 230;
        const g = tctx.createRadialGradient(rx, ry, 16, rx, ry, rw);
        g.addColorStop(0, i % 2 === 0 ? 'rgba(194, 216, 242, 0.36)' : 'rgba(255, 253, 250, 0.48)');
        g.addColorStop(1, 'rgba(194, 216, 242, 0)');
        tctx.fillStyle = g;
        tctx.beginPath(); tctx.ellipse(rx, ry, rw, rw * 0.45, -0.1, 0, Math.PI * 2); tctx.fill();
      }

      tctx.save();
      const shG = tctx.createRadialGradient(tianchiShore.x, tianchiShore.y + 30, 35, tianchiShore.x, tianchiShore.y + 30, tianchiShore.rx + 95);
      shG.addColorStop(0.0, 'rgba(54, 62, 78, 0.72)');
      shG.addColorStop(0.55, 'rgba(72, 82, 102, 0.44)');
      shG.addColorStop(1.0, 'rgba(72, 82, 102, 0)');
      tctx.fillStyle = shG;
      tctx.beginPath(); tctx.ellipse(tianchiShore.x, tianchiShore.y + 30, tianchiShore.rx + 95, tianchiShore.ry + 65, 0, 0, Math.PI * 2); tctx.fill();

      const shoreIceG = tctx.createRadialGradient(tianchiShore.x, tianchiShore.y - 25, 24, tianchiShore.x, tianchiShore.y, tianchiShore.rx);
      shoreIceG.addColorStop(0.0, '#c8ecfe');
      shoreIceG.addColorStop(0.65, '#8acae9');
      shoreIceG.addColorStop(1.0, 'rgba(122, 184, 224, 0.18)');
      tctx.fillStyle = shoreIceG;
      tctx.beginPath(); tctx.ellipse(tianchiShore.x, tianchiShore.y, tianchiShore.rx, tianchiShore.ry, 0, 0, Math.PI * 2); tctx.fill();
      tctx.restore();

      WIND_SCOURED_ZONES.forEach(z => {
        const g = tctx.createRadialGradient(z.x, z.y, 22, z.x, z.y, z.rx);
        g.addColorStop(0, 'rgba(62, 72, 90, 0.44)');
        g.addColorStop(0.65, 'rgba(88, 100, 122, 0.18)');
        g.addColorStop(1, 'rgba(88, 100, 122, 0)');
        tctx.fillStyle = g;
        tctx.beginPath(); tctx.ellipse(z.x, z.y, z.rx, z.ry, -0.08, 0, Math.PI * 2); tctx.fill();
      });

      forestPatches.forEach(fp => {
        const g = tctx.createRadialGradient(fp.x, fp.y, 16, fp.x, fp.y, fp.rx);
        g.addColorStop(0, 'rgba(68, 78, 98, 0.34)');
        g.addColorStop(1, 'rgba(68, 78, 98, 0)');
        tctx.fillStyle = g;
        tctx.beginPath(); tctx.ellipse(fp.x, fp.y, fp.rx, fp.ry, 0, 0, Math.PI * 2); tctx.fill();
      });

      tctx.save();
      tctx.lineCap = 'round'; tctx.lineJoin = 'round';
      tctx.beginPath();
      chengchaRiver.pts.forEach((p, i) => { if (i === 0) tctx.moveTo(p.x, p.y); else tctx.lineTo(p.x, p.y); });
      tctx.strokeStyle = '#3d4c63'; tctx.lineWidth = 112; tctx.stroke();
      tctx.strokeStyle = '#5bb9d8'; tctx.lineWidth = 76; tctx.stroke();
      tctx.strokeStyle = '#c8f2ff'; tctx.lineWidth = 34; tctx.stroke();
      tctx.restore();

      tctx.lineCap = 'round'; tctx.lineJoin = 'round';
      tctx.beginPath();
      mainTrailSpline.pts.forEach((p, i) => { if (i === 0) tctx.moveTo(p.x, p.y); else tctx.lineTo(p.x, p.y); });
      tctx.strokeStyle = 'rgba(184, 206, 232, 0.45)'; tctx.lineWidth = 62; tctx.stroke();
      tctx.strokeStyle = 'rgba(236, 234, 230, 0.46)'; tctx.lineWidth = 34; tctx.stroke();

      stairFlights.forEach(fl => paintStairFlight(tctx, fl));

      tctx.beginPath();
      expressChute.pts.forEach((p, i) => { if (i === 0) tctx.moveTo(p.x, p.y); else tctx.lineTo(p.x, p.y); });
      tctx.strokeStyle = 'rgba(255, 253, 248, 0.90)'; tctx.lineWidth = 70; tctx.stroke();
      tctx.strokeStyle = 'rgba(184, 218, 246, 0.62)'; tctx.lineWidth = 48; tctx.stroke();
      tctx.strokeStyle = 'rgba(235, 247, 255, 0.80)'; tctx.lineWidth = 24; tctx.stroke();

      tctx.fillStyle = 'rgba(255, 246, 226, 0.70)';
      tctx.beginPath(); tctx.arc(expressChute.start.x, expressChute.start.y, 28, 0, Math.PI * 2); tctx.fill();
      tctx.strokeStyle = 'rgba(226, 98, 72, 0.62)'; tctx.lineWidth = 2.6;
      tctx.setLineDash([6, 6]); tctx.stroke(); tctx.setLineDash([]);
      tctx.restore();

      for (let seg = 0; seg < 2; seg++) {
        tctx.beginPath();
        let penDown = false;
        for (let x = 0; x <= W; x += 18) {
          const inShore = x > 1250 && x < 1870;
          const inOutlet = x > 2460 && x < 2610;
          if (inShore || inOutlet) { penDown = false; continue; }
          const y = northRimY(x);
          if (!penDown) { tctx.moveTo(x, y); penDown = true; } else tctx.lineTo(x, y);
        }
        tctx.strokeStyle = seg === 0 ? '#425066' : '#fffdf8';
        tctx.lineWidth = seg === 0 ? 11 : 7;
        tctx.stroke();
      }

      paintCliffWall(tctx, 0, W, southCliffY, 146, 512, true);
      return c;
    }

    function buildLayout() {
      const rng = seededRng(14028);
      const trees = [];
      const floorPatches = [];
      const groundProps = [];

      const reserved = [
        { x: 1560, y: 1110, r: 280 },
        { x: 2040, y: 1215, r: 165 },
        { x: 2635, y: 1315, r: 215 },
        { x: 2295, y: 1275, r: 125 },
        { x: 1190, y: 1560, r: 135 },
        { x: 2880, y: 1210, r: 130 },
        { x: 560,  y: 1695, r: 165 },
        { x: 3060, y: 1420, r: 170 }
      ];
      const nearRes = (x, y) => reserved.some(s => Math.hypot(x - s.x, y - s.y) < s.r);

      const interior = [];
      for (let gy = 840; gy <= 1980; gy += 150) {
        for (let gx = 250; gx <= W - 250; gx += 166) {
          const x = gx + (rng() - 0.5) * 80;
          const y = gy + (rng() - 0.5) * 66;
          if (!isWalkableGround(x, y) || y < northRimY(x) + 52 || y > southCliffY(x) - 50) continue;
          if (Math.abs(x - 2650) < 120) continue;
          if (isInStairCorridor(x, y, stairFlights, 32)) continue;
          if (nearRes(x, y) || distTrail(x, y) < 84) continue;
          if (rng() > 0.58) continue;
          if (interior.some(t => Math.hypot(x - t.x, y - t.y) < 138)) continue;

          const nearNorthRim = (y - northRimY(x)) < 260;
          const roll = rng();
          const kind = nearNorthRim
            ? 'basaltScree'
            : (roll < 0.42 ? 'alpineBirch' : 'basaltScree');
          const tObj = {
            kind, variant: Math.floor(rng() * 2),
            x, y,
            scale: 0.86 + rng() * 0.24,
            flip: rng() > 0.5 ? 1 : -1,
            castOblique: true,
            collideR: kind === 'basaltScree' ? 24 : 15,
            foregroundFade: kind === 'alpineBirch'
          };
          interior.push(tObj);
          trees.push(tObj);
          floorPatches.push({ type: 'basalt', x, y: y + 6, rx: 98 + rng() * 38, ry: 56 + rng() * 20 });

          if (rng() < 0.30) {
            const ox = x - 44 + (rng() - 0.5) * 28;
            const oy = y + 18 + rng() * 18;
            if (isWalkableGround(ox, oy) && Math.abs(ox - 2650) > 110 && !isInStairCorridor(ox, oy, stairFlights, 22) && distTrail(ox, oy) > 68 && !nearRes(ox, oy)) {
              groundProps.push({
                kind: 'stoneGrass',
                x: ox, y: oy, scale: 0.78 + rng() * 0.2, flip: rng() > 0.5 ? 1 : -1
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
      getElevation,
      getDisplayAltitudeMeters,
      getWindExposure,
      distTrail,
      stairFlights,
      gatePosts,
      tianchiLake,
      tianchiShore,
      isOnIce,
      chengchaRiver,
      expressChute,
      cairnPos: { x: 2040, y: 1215 },
      outletCairnPos: { x: 2490, y: 1225 },
      passPortals: [
        { x: 560, y: 1695, r: 102, direction: 'down', targetScene: 'canyon', spawnKey: 'fromSummitSpawn', crossingText: '沿火山岩脊 · 下岳桦熔岩大峡谷' }
      ],
      passPortal: { x: 560, y: 1695, r: 102, direction: 'down', targetScene: 'canyon', spawnKey: 'fromSummitSpawn', crossingText: '沿火山岩脊 · 下岳桦熔岩大峡谷' },
      treasures: [
        { id: 'summitShoreJade',     x: 1560, y: 1110, kind: 'relic',    windReveal: false, discovered: true,  harvested: false, glintPhase: 0.8 },
        { id: 'summitObsidian',      x: 2295, y: 1275, kind: 'obsidian', windReveal: true,  discovered: false, harvested: false, glintPhase: 1.6 },
        { id: 'summitOutletJade',    x: 2880, y: 1210, kind: 'relic',    windReveal: true,  discovered: false, harvested: false, glintPhase: 3.1 },
        { id: 'summitSouthObsidian', x: 1190, y: 1560, kind: 'obsidian', windReveal: true,  discovered: false, harvested: false, glintPhase: 4.8 }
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
