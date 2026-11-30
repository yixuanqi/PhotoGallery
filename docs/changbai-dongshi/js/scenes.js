window.Changbai2D = window.Changbai2D || {};

(function (NS) {
  'use strict';

  const { seededRng } = NS.Noise;

  // ==================================================================
  // 参数化路径约束与防错位规则引擎（彻底杜绝楼梯摆歪、门桩压阶、树挡阶道）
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
    // 单位切向量 (tx, ty) + 严格正交单位法向量 (nx, ny)
    return { x: p0.x + tx * t, y: p0.y + ty * t, tx: utx, ty: uty, nx: -uty, ny: utx };
  }

  // 规则约束①：从父路径弧长直接派生阶梯——每级踏板中心严格落在路芯，角度严格锁定为路径法向（与走道 90° 垂直）！
  function buildStairFlight(spline, startDist, endDist, spacing, treadW, treadH, style) {
    const d0 = Math.max(0, Math.min(spline.totalLen, startDist));
    const d1 = Math.max(d0 + spacing, Math.min(spline.totalLen, endDist));
    const steps = [];
    for (let d = d0; d <= d1 + 0.1; d += spacing) {
      const s = sampleChuteAtDist(spline, d);
      // 踏板宽边沿法向量 (nx, ny) 铺设，彻底杜绝踏板顺着路斜歪的几何错误！
      const angle = Math.atan2(s.ny, s.nx);
      steps.push({ x: s.x, y: s.y, tx: s.tx, ty: s.ty, nx: s.nx, ny: s.ny, angle });
    }
    return { style, treadW, treadH, spacing, corridorHalfW: treadW * 0.5 + 22, steps };
  }

  // 规则约束②：山口/滑道红布门桩严格按路径法向对称立于阶道外侧（corridorHalfW >= treadW/2 + 22，数学保证绝不压踏板！）
  function computeFlankingPosts(spline, dist, halfSpan) {
    const s = sampleChuteAtDist(spline, dist);
    return [
      { x: s.x - s.nx * halfSpan, y: s.y - s.ny * halfSpan, flip: 1 },
      { x: s.x + s.nx * halfSpan, y: s.y + s.ny * halfSpan, flip: -1 }
    ];
  }

  // 规则约束③：判断点是否侵入任意阶梯净空走廊（禁止树/灌木/乱石压入阶道）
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

  // 统一绘制规则约束阶梯（原木登山阶 / 嵌雪玄武岩石阶，含落地影与顶面雪边）
  function paintStairFlight(tctx, flight) {
    const hw = flight.treadW * 0.5;
    const hh = flight.treadH * 0.5;
    const isLog = flight.style === 'log';

    for (let i = 0; i < flight.steps.length; i++) {
      const st = flight.steps[i];
      tctx.save();
      tctx.translate(st.x, st.y);
      tctx.rotate(st.angle);

      // 踏板下缘压雪柔和阴影
      tctx.fillStyle = 'rgba(72, 102, 142, 0.34)';
      tctx.beginPath();
      tctx.roundRect(-hw + 1, -hh + 3.5, flight.treadW, flight.treadH + 1, isLog ? 5 : 4.5);
      tctx.fill();

      // 踏板主体
      if (isLog) {
        tctx.fillStyle = i % 2 === 0 ? '#a87049' : '#945f3c';
        tctx.beginPath();
        tctx.roundRect(-hw, -hh, flight.treadW, flight.treadH, 5);
        tctx.fill();
        tctx.strokeStyle = '#3b2f37'; tctx.lineWidth = 2.4; tctx.stroke();
        // 原木两端年轮木节 + 顶沿轻雪高光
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

  // 自适应离屏地形画布缩放（确保 5200×4200 超大世界在 PC 与手机 GPU 均严格 <= 3840px 安全纹理上限！）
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

  // 共用：绘出带柱状玄武岩、冰溜子与厚雪檐的立体悬崖立面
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
  // 第一幕：山脚红松木屋谷 ('valley', 5200×4200 超大三阶纵深沉浸林海！)
  // ==================================================================
  function buildValleyScene() {
    const W = 5200, H = 4200;

    function northWallY(x) {
      return 410 + Math.sin(x * 0.0015 + 0.4) * 46 + Math.cos(x * 0.0036) * 20 - (x > 3750 ? (x - 3750) * 0.048 : 0);
    }

    // 中阶保留玄武岩观景崖（中央段 x ∈ [1660, 3540]，左右敞开广阔雪坡与林间石阶）
    const MID_CLIFF_X0 = 1660;
    const MID_CLIFF_X1 = 3540;
    const MID_CLIFF_WALL_H = 128;
    function midCliffY(x) {
      return 1690 - Math.sin((x - 1660) * 0.0018) * 56 + Math.cos(x * 0.0046) * 20;
    }

    // 仅最南端设悬空云海绝壁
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

    // 四大主干雪路网（均构建为弧长样条，确保所有阶梯与门桩严格绑定路径正交系！）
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

    // 规则约束阶梯：
    // 1) 东北登山山口原木阶（从 upperTrailSpline 末端反推 165px，踏板严格与路径 90° 垂直！）
    const passLogStairs = buildStairFlight(
      upperTrailSpline,
      upperTrailSpline.totalLen - 185,
      upperTrailSpline.totalLen - 28,
      26, 86, 11, 'log'
    );
    // 2) 东侧林间嵌雪石阶（严格从 eastStairSpline 坡段派生！）
    const eastStoneStairs = buildStairFlight(
      eastStairSpline,
      620, 1460,
      34, 88, 14, 'stone'
    );
    const stairFlights = [passLogStairs, eastStoneStairs];

    // 规则约束门桩：严格按路径法向对称立于阶道/滑道两侧，绝不压踏板！
    const passGatePosts = computeFlankingPosts(upperTrailSpline, upperTrailSpline.totalLen - 18, 66);
    const eastTopPosts  = computeFlankingPosts(eastStairSpline, 595, 64);
    const eastBotPosts  = computeFlankingPosts(eastStairSpline, 1495, 64);

    // 速降雪槽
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

    // 下阶五大背风没膝深雪洼地
    const DEEP_SNOW_BASINS = [
      { x: 1860, y: 2480, rx: 430, ry: 245 },
      { x: 3480, y: 2960, rx: 480, ry: 270 },
      { x: 920,  y: 3180, rx: 410, ry: 240 },
      { x: 4380, y: 2050, rx: 360, ry: 240 },
      { x: 2660, y: 3320, rx: 440, ry: 220 }
    ];

    // 扩大后的下阶冰封溪湾（透蓝冰面 + 冰钓点）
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
      if (x > MID_CLIFF_X0 && x < MID_CLIFF_X1 && y < midCliffY(x) && midCliffY(x) - y < 170) {
        exp += 0.24;
      }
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
      return c;
    }

    function createTerrainCanvas(forestPatches) {
      const { canvas: c, ctx: tctx } = createScaledCanvas(W, H);
      const rng = seededRng(11011);

      // (a) 仅最南端云海绝壁外的谷底微缩松林树梢与云海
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

      // (b) 实体三阶雪面主体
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
          g.addColorStop(0.0, 'rgba(108, 76, 54, 0.40)');
          g.addColorStop(0.6, 'rgba(136, 100, 72, 0.18)');
          g.addColorStop(1.0, 'rgba(136, 100, 72, 0)');
        } else {
          g.addColorStop(0.0, 'rgba(162, 132, 96, 0.26)');
          g.addColorStop(1.0, 'rgba(162, 132, 96, 0)');
        }
        tctx.fillStyle = g;
        tctx.beginPath(); tctx.ellipse(fp.x, fp.y, fp.rx, fp.ry, 0, 0, Math.PI * 2); tctx.fill();
      });

      // 木屋踩实暖院 + 谷底地窨子暖地坪
      [[1620, 820, 185, 94], [2580, 2800, 150, 76]].forEach(([yx, yy, rx, ry]) => {
        const yg = tctx.createRadialGradient(yx, yy, 20, yx, yy, rx);
        yg.addColorStop(0, 'rgba(222, 206, 190, 0.48)'); yg.addColorStop(1, 'rgba(222, 206, 190, 0)');
        tctx.fillStyle = yg;
        tctx.beginPath(); tctx.ellipse(yx, yy, rx, ry, 0, 0, Math.PI * 2); tctx.fill();
      });

      // 三阶踩实雪路网
      tctx.lineCap = 'round'; tctx.lineJoin = 'round';
      [upperTrailSpline.pts, eastStairSpline.pts, westSlopeSpline.pts, overlookSpurPts].forEach(pts => {
        tctx.beginPath();
        pts.forEach((p, i) => { if (i === 0) tctx.moveTo(p.x, p.y); else tctx.lineTo(p.x, p.y); });
        tctx.strokeStyle = 'rgba(200, 216, 235, 0.46)'; tctx.lineWidth = 64; tctx.stroke();
        tctx.strokeStyle = 'rgba(242, 236, 226, 0.52)'; tctx.lineWidth = 36; tctx.stroke();
      });

      // 西侧「自然雪坡滑道」高光粉雪槽
      tctx.beginPath();
      westSlideChute.pts.forEach((p, i) => { if (i === 0) tctx.moveTo(p.x, p.y); else tctx.lineTo(p.x, p.y); });
      tctx.strokeStyle = 'rgba(255, 253, 248, 0.92)'; tctx.lineWidth = 76; tctx.stroke();
      tctx.strokeStyle = 'rgba(182, 216, 246, 0.62)'; tctx.lineWidth = 50; tctx.stroke();
      tctx.strokeStyle = 'rgba(238, 248, 255, 0.84)'; tctx.lineWidth = 26; tctx.stroke();

      tctx.fillStyle = 'rgba(255, 246, 226, 0.72)';
      tctx.beginPath(); tctx.arc(westSlideChute.start.x, westSlideChute.start.y, 28, 0, Math.PI * 2); tctx.fill();
      tctx.strokeStyle = 'rgba(226, 98, 72, 0.58)'; tctx.lineWidth = 2.5;
      tctx.setLineDash([6, 6]); tctx.stroke(); tctx.setLineDash([]);

      // 统一绘制全部规则约束正交阶梯（东坡嵌雪石阶 + 东北山口原木阶，100% 垂直路径不摆歪！）
      stairFlights.forEach(fl => paintStairFlight(tctx, fl));

      // 下阶透蓝「冻溪冰湾」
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

      // 四条梅花鹿偶蹄链（无字循踪环境引导，覆盖大地图四角！）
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

      // (c) 北侧靠山岩壁 + 中阶中央玄武岩观景崖 + 最南端云海绝壁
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
        { x: 1620, y: 760,  r: 205 }, // 上阶爷爷木屋
        { x: 2580, y: 1080, r: 120 }, // 上阶高茸老白桦
        { x: 4480, y: 610,  r: 170 }, // 东北上山山口
        { x: 1190, y: 1265, r: 145 }, // 西侧雪坡滑道入口
        { x: 1410, y: 2670, r: 140 }, // 西侧雪坡落雪坪
        { x: 2600, y: 1595, r: 155 }, // 中阶玄武岩观景崖台
        { x: 2160, y: 1980, r: 120 }, // 中阶崖脚西松花玉
        { x: 3120, y: 1965, r: 120 }, // 中阶崖脚东玉脉
        { x: 2580, y: 2760, r: 185 }, // 下阶谷底地窨子
        { x: 1140, y: 2890, r: 170 }, // 下阶西南风倒红松老参窝
        { x: 3860, y: 3160, r: 145 }, // 下阶东南深雪参窝
        { x: 760,  y: 2140, r: 130 }, // 西坡深林参窝
        { x: 1940, y: 3260, r: 285 }, // 下阶冻溪冰湾
        { x: 3280, y: 2620, r: 135 }, // 东南老枯松蜜树洞
        { x: 1420, y: 3440, r: 135 }, // 深南老枯松蜜树洞
        { x: 4180, y: 2520, r: 125 }, // 东林鹿角雪窝
        { x: 960,  y: 3480, r: 125 }, // 西南云海崖边鹿角雪窝
        { x: 2360, y: 2880, r: 115 }  // 地窨子旧营地古物堆
      ];
      const nearRes = (x, y) => reserved.some(s => Math.hypot(x - s.x, y - s.y) < s.r);

      // 北崖后排参天红松（自动避让东北上山口！）
      for (let x = 90; x <= W - 90; x += 116) {
        const jx = x + (rng() - 0.5) * 42;
        if (Math.abs(jx - 4480) < 160) continue;
        trees.push({
          kind: rng() > 0.38 ? 'tallPine' : 'pine',
          variant: Math.floor(rng() * 3),
          x: jx, y: northWallY(jx) - 52,
          scale: 1.08 + rng() * 0.25, flip: rng() > 0.5 ? 1 : -1,
          castOblique: false, collideR: 0
        });
      }

      // 全三阶开放式林海（严格遵守阶梯净空、路径净空、悬崖净空、保留区净空四大约束！）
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
          const kind = (!inLower && x > 2100 && x < 3650 && roll < 0.44) ? 'birch'
                     : (roll < (inLower ? 0.40 : 0.25) ? 'tallPine' : (roll > 0.85 ? 'seedling' : 'pine'));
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
        { x: 4480, y: 610, r: 102, direction: 'up', targetScene: 'lake', spawnKey: 'fromValleySpawn' }
      ],
      passPortal: { x: 4480, y: 610, r: 102, direction: 'up', targetScene: 'lake', spawnKey: 'fromValleySpawn' },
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
  // 中段第二幕：冰封松花冻湖湾 ('lake', 4200×3000, 海拔 1,580m – 1,880m)
  // ==================================================================
  function buildLakeScene() {
    const W = 4200, H = 3000;

    function northWallY(x) {
      return 410 + Math.sin(x * 0.0018 + 0.6) * 52 + Math.cos(x * 0.0040) * 20 - (x > 3150 ? (x - 3150) * 0.055 : 0);
    }
    function southCliffY(x) {
      return 2580 - Math.sin(x * 0.0017 + 0.4) * 68 + Math.cos(x * 0.0038) * 24;
    }

    const frozenLake = { x: 2100, y: 1680, rx: 1080, ry: 520 };
    function isOnIce(x, y) {
      const dx = (x - frozenLake.x) / frozenLake.rx;
      const dy = (y - frozenLake.y) / frozenLake.ry;
      return (dx * dx + dy * dy) < 0.96;
    }

    const hotSpring = { x: 1060, y: 1015, rx: 155, ry: 92 };
    function isInHotSpringPool(x, y) {
      const dx = (x - hotSpring.x) / (hotSpring.rx - 20);
      const dy = (y - hotSpring.y) / (hotSpring.ry - 16);
      return (dx * dx + dy * dy) < 1.0;
    }

    const thinIceZones = [
      { id: 'boatThin',   x: 1920, y: 1790, rx: 175, ry: 106, safeX: 1560, safeY: 1910, stress: 0, crackCd: 0, breakFlash: 0 },
      { id: 'jadeThin',   x: 2480, y: 1620, rx: 205, ry: 120, safeX: 2840, safeY: 1720, stress: 0, crackCd: 0, breakFlash: 0 },
      { id: 'streamThin', x: 1580, y: 1380, rx: 165, ry: 92,  safeX: 1380, safeY: 1210, stress: 0, crackCd: 0, breakFlash: 0 },
      { id: 'eastThin',   x: 2820, y: 1850, rx: 160, ry: 94,  safeX: 3120, safeY: 1940, stress: 0, crackCd: 0, breakFlash: 0 }
    ];

    function isWalkableGround(x, y) {
      if (x < 200 || x > W - 200) return false;
      if (y < northWallY(x) + 16 || y > southCliffY(x) - 14) return false;
      if (isInHotSpringPool(x, y)) return false;
      return true;
    }

    const southShoreSpline = buildArcChute('lSouth', '南岸环湖路', [
      [560, 2240], [1080, 2320], [1820, 2380], [2620, 2350], [3260, 2120], [3520, 1460], [3620, 710]
    ]);
    const northSpringSpline = buildArcChute('lNorth', '北岸暖泉路', [
      [560, 2240], [690, 1680], [920, 1240], [1420, 1080], [2080, 990], [2860, 940], [3360, 810], [3620, 710]
    ]);

    // 规则约束双山口原木登山阶 + 对称门桩！
    const nePassStairs = buildStairFlight(
      northSpringSpline,
      northSpringSpline.totalLen - 185,
      northSpringSpline.totalLen - 28,
      26, 84, 11, 'log'
    );
    const swPassStairs = buildStairFlight(
      southShoreSpline,
      28, 172,
      26, 84, 11, 'log'
    );
    const stairFlights = [nePassStairs, swPassStairs];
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
      if (Math.hypot(x - hotSpring.x, y - hotSpring.y) < 300) return 0.08;
      const dSouth = Math.max(0, southCliffY(x) - y);
      let exp = 0.34 + (dSouth < 220 ? (1 - dSouth / 220) * 0.38 : 0);
      return Math.max(0.08, Math.min(0.86, exp));
    }

    function createBackdropCanvas() {
      const c = document.createElement('canvas');
      c.width = 1800; c.height = 900;
      const g = c.getContext('2d');
      const sky = g.createLinearGradient(0, 0, 0, 900);
      sky.addColorStop(0.0, '#8db9e6');
      sky.addColorStop(0.42, '#bddaf4');
      sky.addColorStop(0.76, '#d8eaf9');
      sky.addColorStop(1.0, '#b5cfe8');
      g.fillStyle = sky; g.fillRect(0, 0, 1800, 900);

      const peaks = [
        [0, 290], [170, 185], [340, 228], [550, 126], [760, 186],
        [980, 92], [1190, 174], [1420, 118], [1640, 184], [1800, 224]
      ];
      g.beginPath(); g.moveTo(0, 900);
      peaks.forEach(([x, y]) => g.lineTo(x, y));
      g.lineTo(1800, 900); g.closePath();
      const mg = g.createLinearGradient(0, 92, 0, 360);
      mg.addColorStop(0.0, '#ffffff');
      mg.addColorStop(0.50, '#cce2f6');
      mg.addColorStop(1.0, '#8db0d8');
      g.fillStyle = mg; g.fill();
      g.strokeStyle = '#6c8fba'; g.lineWidth = 2.4; g.stroke();
      return c;
    }

    function createTerrainCanvas(forestPatches) {
      const { canvas: c, ctx: tctx } = createScaledCanvas(W, H);
      const rng = seededRng(11044);

      const fogG = tctx.createLinearGradient(0, 2400, 0, H);
      fogG.addColorStop(0.0, 'rgba(176, 206, 236, 0.24)');
      fogG.addColorStop(0.5, 'rgba(196, 220, 245, 0.72)');
      fogG.addColorStop(1.0, 'rgba(218, 234, 250, 0.94)');
      tctx.fillStyle = fogG;
      tctx.fillRect(0, 2380, W, H - 2380);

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

      const surfG = tctx.createLinearGradient(0, 380, 0, 2620);
      surfG.addColorStop(0.0, '#f4f8fd');
      surfG.addColorStop(0.5, '#f8fafd');
      surfG.addColorStop(1.0, '#ebf3fc');
      tctx.fillStyle = surfG;
      tctx.fill();
      tctx.clip();

      for (let i = 0; i < 120; i++) {
        const rx = rng() * W, ry = 410 + rng() * 2140;
        const rw = 190 + rng() * 260;
        const g = tctx.createRadialGradient(rx, ry, 20, rx, ry, rw);
        g.addColorStop(0, i % 2 === 0 ? 'rgba(202, 224, 248, 0.34)' : 'rgba(255, 251, 240, 0.42)');
        g.addColorStop(1, 'rgba(202, 224, 248, 0)');
        tctx.fillStyle = g;
        tctx.beginPath(); tctx.ellipse(rx, ry, rw, rw * 0.56, 0, 0, Math.PI * 2); tctx.fill();
      }

      forestPatches.forEach(fp => {
        const g = tctx.createRadialGradient(fp.x, fp.y, 16, fp.x, fp.y, fp.rx);
        g.addColorStop(0, 'rgba(98, 86, 74, 0.32)');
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

      // 广阔晶蓝「冰封松花湖」
      tctx.save();
      tctx.fillStyle = '#e7f2fc';
      tctx.beginPath();
      tctx.ellipse(frozenLake.x, frozenLake.y + 10, frozenLake.rx + 46, frozenLake.ry + 34, -0.04, 0, Math.PI * 2);
      tctx.fill();
      tctx.strokeStyle = '#9dbcd9'; tctx.lineWidth = 4.4; tctx.stroke();

      const lakeG = tctx.createRadialGradient(frozenLake.x - 160, frozenLake.y - 68, 55, frozenLake.x, frozenLake.y, frozenLake.rx);
      lakeG.addColorStop(0.0, '#eefaff');
      lakeG.addColorStop(0.36, '#c2e8fc');
      lakeG.addColorStop(0.74, '#7ec2ea');
      lakeG.addColorStop(1.0, '#5a99c4');
      tctx.beginPath();
      tctx.ellipse(frozenLake.x, frozenLake.y, frozenLake.rx, frozenLake.ry, -0.04, 0, Math.PI * 2);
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
        tg.addColorStop(0.0, 'rgba(26, 78, 108, 0.52)');
        tg.addColorStop(0.65, 'rgba(42, 106, 138, 0.30)');
        tg.addColorStop(1.0, 'rgba(42, 106, 138, 0)');
        tctx.fillStyle = tg;
        tctx.beginPath(); tctx.ellipse(z.x, z.y, z.rx, z.ry, 0, 0, Math.PI * 2); tctx.fill();

        tctx.strokeStyle = 'rgba(224, 246, 255, 0.62)'; tctx.lineWidth = 1.6;
        for (let k = 0; k < 5; k++) {
          const a = k * 1.25 + 0.3;
          tctx.beginPath();
          tctx.moveTo(z.x, z.y);
          tctx.lineTo(z.x + Math.cos(a) * z.rx * 0.62, z.y + Math.sin(a) * z.ry * 0.62);
          tctx.stroke();
        }
      });

      // 两处深湖冰钓冰眼提示圈
      [[1865, 1745], [2860, 1520]].forEach(([hx, hy]) => {
        tctx.fillStyle = 'rgba(18, 66, 94, 0.28)';
        tctx.beginPath(); tctx.ellipse(hx, hy, 28, 17, 0, 0, Math.PI * 2); tctx.fill();
      });
      tctx.restore();

      // 西北「火山地热暖泉」
      tctx.save();
      const thawG = tctx.createRadialGradient(hotSpring.x, hotSpring.y, 75, hotSpring.x, hotSpring.y, hotSpring.rx + 125);
      thawG.addColorStop(0.0, 'rgba(110, 86, 68, 0.72)');
      thawG.addColorStop(0.55, 'rgba(146, 118, 92, 0.34)');
      thawG.addColorStop(1.0, 'rgba(146, 118, 92, 0)');
      tctx.fillStyle = thawG;
      tctx.beginPath(); tctx.ellipse(hotSpring.x, hotSpring.y, hotSpring.rx + 125, hotSpring.ry + 85, 0, 0, Math.PI * 2); tctx.fill();

      const spG = tctx.createRadialGradient(hotSpring.x - 20, hotSpring.y - 12, 14, hotSpring.x, hotSpring.y, hotSpring.rx);
      spG.addColorStop(0.0, '#78e6d8');
      spG.addColorStop(0.55, '#34b5b0');
      spG.addColorStop(0.88, '#1e808a');
      spG.addColorStop(1.0, '#3a5c68');
      tctx.fillStyle = spG;
      tctx.strokeStyle = '#3b2f37'; tctx.lineWidth = 4.4;
      tctx.beginPath(); tctx.ellipse(hotSpring.x, hotSpring.y, hotSpring.rx, hotSpring.ry, 0, 0, Math.PI * 2); tctx.fill(); tctx.stroke();

      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const sx = hotSpring.x + Math.cos(a) * (hotSpring.rx + 5);
        const sy = hotSpring.y + Math.sin(a) * (hotSpring.ry + 5);
        tctx.fillStyle = (k >= 1 && k <= 4) ? '#b59a4a' : (k % 2 === 0 ? '#5b5254' : '#6f6260');
        tctx.strokeStyle = '#34282c'; tctx.lineWidth = 2.6;
        tctx.beginPath(); tctx.ellipse(sx, sy, 20 + (k % 3) * 5, 12 + (k % 2) * 3, a * 0.4, 0, Math.PI * 2); tctx.fill(); tctx.stroke();
      }
      tctx.restore();

      // 东岸与北岸梅花鹿偶蹄链
      const lakeDeerPts = sampleQuadPath([[3140, 2080], [3240, 2010], [3335, 1955], [3410, 1905]]);
      for (let i = 1; i < lakeDeerPts.length; i += 2) {
        const p0 = lakeDeerPts[i - 1], p1 = lakeDeerPts[i];
        const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x) + Math.PI * 0.5;
        tctx.save(); tctx.translate(p1.x, p1.y); tctx.rotate(ang);
        tctx.fillStyle = 'rgba(118, 154, 198, 0.64)';
        tctx.beginPath();
        tctx.ellipse(-3.5, 0, 2.5, 5, -0.15, 0, Math.PI * 2);
        tctx.ellipse(3.5, 0, 2.5, 5, 0.15, 0, Math.PI * 2);
        tctx.fill(); tctx.restore();
      }

      // 规则约束双山口正交原木登山阶！
      stairFlights.forEach(fl => paintStairFlight(tctx, fl));
      tctx.restore();

      paintCliffWall(tctx, 0, W, (x) => northWallY(x) - 64, 72, 601, false);
      paintCliffWall(tctx, 0, W, southCliffY, 138, 619, true);

      return c;
    }

    function buildLayout() {
      const rng = seededRng(11049);
      const trees = [];
      const floorPatches = [];
      const groundProps = [];

      const reserved = [
        { x: 560,  y: 2240, r: 165 }, // 西南下山口
        { x: 3620, y: 710,  r: 165 }, // 东北上山口
        { x: 1060, y: 1015, r: 280 }, // 火山地热暖泉全区
        { x: 3420, y: 1900, r: 135 }, // 东岸鹿角雪窝
        { x: 2560, y: 810,  r: 130 }  // 北岸老参窝
      ];
      const nearRes = (x, y) => reserved.some(s => Math.hypot(x - s.x, y - s.y) < s.r);

      for (let x = 90; x <= W - 90; x += 114) {
        const jx = x + (rng() - 0.5) * 40;
        if (Math.abs(jx - 3620) < 155) continue;
        trees.push({
          kind: rng() > 0.52 ? 'tallPine' : (rng() > 0.45 ? 'pine' : 'alpineBirch'),
          variant: Math.floor(rng() * 3),
          x: jx, y: northWallY(jx) - 50,
          scale: 1.02 + rng() * 0.24, flip: rng() > 0.5 ? 1 : -1,
          castOblique: false, collideR: 0
        });
      }

      const interior = [];
      for (let gy = 480; gy <= 2460; gy += 148) {
        for (let gx = 250; gx <= W - 250; gx += 162) {
          const x = gx + (rng() - 0.5) * 80;
          const y = gy + (rng() - 0.5) * 68;
          if (!isWalkableGround(x, y) || y < northWallY(x) + 46 || y > southCliffY(x) - 48) continue;
          const ldx = (x - frozenLake.x) / (frozenLake.rx + 64);
          const ldy = (y - frozenLake.y) / (frozenLake.ry + 50);
          if (ldx * ldx + ldy * ldy < 1.0) continue;
          if (isInStairCorridor(x, y, stairFlights, 30)) continue;
          if (nearRes(x, y) || distTrail(x, y) < 86) continue;
          if (rng() > 0.68) continue;
          if (interior.some(t => Math.hypot(x - t.x, y - t.y) < 130)) continue;

          const roll = rng();
          const kind = roll < 0.28 ? 'alpineBirch' : (roll < 0.56 ? 'pine' : (roll < 0.74 ? 'birch' : (roll < 0.88 ? 'basaltScree' : 'seedling')));
          const tObj = {
            kind, variant: Math.floor(rng() * 3),
            x, y,
            scale: kind === 'seedling' ? (0.78 + rng() * 0.2) : (0.86 + rng() * 0.25),
            flip: rng() > 0.5 ? 1 : -1,
            castOblique: true,
            collideR: kind === 'basaltScree' ? 24 : (kind === 'birch' ? 14 : 16),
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
      name: '冰封松花冻湖湾',
      width: W,
      height: H,
      defaultSpawn: { x: 720, y: 2210 },
      fromValleySpawn: { x: 720, y: 2210 },
      fromSummitSpawn: { x: 3445, y: 805 },
      northWallY,
      southCliffY,
      isWalkableGround,
      getElevation,
      getDisplayAltitudeMeters,
      getWindExposure,
      distTrail,
      stairFlights,
      gatePosts,
      frozenLake,
      isOnIce,
      hotSpring,
      isInHotSpringPool,
      thinIceZones,
      frozenBoatPos: { x: 1720, y: 1660 },
      passPortals: [
        { x: 560,  y: 2240, r: 102, direction: 'down', targetScene: 'valley', spawnKey: 'fromLakeSpawn' },
        { x: 3620, y: 710,  r: 102, direction: 'up',   targetScene: 'summit', spawnKey: 'fromLakeSpawn' }
      ],
      passPortal: { x: 3620, y: 710, r: 102, direction: 'up', targetScene: 'summit', spawnKey: 'fromLakeSpawn' },
      treasures: [
        { id: 'lakeBoatFish',        x: 1865, y: 1745, kind: 'icefish', deepLake: true, discovered: true,  harvested: false, glintPhase: 0.7 },
        { id: 'lakeEastFish',        x: 2860, y: 1520, kind: 'icefish', deepLake: true, discovered: true,  harvested: false, glintPhase: 2.2 },
        { id: 'lakeThinIceJade',     x: 2480, y: 1620, kind: 'relic',   discovered: true,  harvested: false, glintPhase: 1.8 },
        { id: 'lakeHotSpringSulfur', x: 1245, y: 1055, kind: 'sulfur',  discovered: true,  harvested: false, glintPhase: 2.6 },
        { id: 'lakeSpringSulfurW',   x: 925,  y: 1125, kind: 'sulfur',  discovered: true,  harvested: false, glintPhase: 4.1 },
        { id: 'lakeBoatAntique',     x: 1585, y: 1615, kind: 'antique', discovered: false, harvested: false, glintPhase: 3.5 },
        { id: 'lakeShoreAntler',     x: 3420, y: 1900, kind: 'antler',  discovered: false, harvested: false, glintPhase: 4.3 },
        { id: 'lakeNorthGinseng',    x: 2560, y: 810,  kind: 'ginseng', discovered: false, harvested: false, glintPhase: 1.1 }
      ],
      createBackdropCanvas,
      createTerrainCanvas,
      buildLayout
    };
  }

  // ==================================================================
  // 顶幕：北岭岳桦天池崖 ('summit', 3400×2200, 海拔 2,080m – 2,280m)
  // ==================================================================
  function buildSummitScene() {
    const W = 3400, H = 2200;

    function northRimY(x) {
      return 620 + Math.sin(x * 0.0020 + 0.8) * 58 + Math.cos(x * 0.0044) * 22;
    }
    function southCliffY(x) {
      return 1780 - Math.sin(x * 0.0018 + 0.3) * 64 + Math.cos(x * 0.0042) * 24;
    }
    function isWalkableGround(x, y) {
      if (x < 195 || x > W - 195) return false;
      return y >= northRimY(x) + 20 && y <= southCliffY(x) - 14;
    }

    const mainTrailSpline = buildArcChute('sMain', '天池山脊道', [
      [580, 1585], [1080, 1340], [1690, 960], [2280, 1080], [2680, 1360]
    ]);
    const swDownStairs = buildStairFlight(mainTrailSpline, 26, 174, 26, 84, 11, 'log');
    const stairFlights = [swDownStairs];

    const expressChute = buildArcChute('summitExpress', '天池崖速降雪槽', [
      [2680, 1360], [2820, 1520], [2940, 1720], [3020, 1920]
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
      return 74 + northP * 26 + Math.sin(x * 0.0022) * 2.5;
    }

    function getDisplayAltitudeMeters(x, y) {
      return Math.round(1660 + getElevation(x, y) * 6.0);
    }

    const WIND_SCOURED_ZONES = [
      { x: 2290, y: 1020, rx: 195, ry: 110 },
      { x: 1410, y: 940,  rx: 175, ry: 98  },
      { x: 1920, y: 1380, rx: 170, ry: 96  }
    ];

    function getWindExposure(x, y) {
      let exp = 0.44;
      const dNorth = Math.max(0, y - northRimY(x));
      if (dNorth < 220) exp += (1 - dNorth / 220) * 0.34;
      for (let i = 0; i < WIND_SCOURED_ZONES.length; i++) {
        const z = WIND_SCOURED_ZONES[i];
        const d = Math.hypot((x - z.x) / z.rx, (y - z.y) / z.ry);
        if (d < 1.0) exp = Math.max(exp, 0.72 + (1 - d) * 0.28);
      }
      return Math.max(0.08, Math.min(1.0, exp));
    }

    function createBackdropCanvas() {
      const c = document.createElement('canvas');
      c.width = 1800; c.height = 900;
      const vctx = c.getContext('2d');

      const sky = vctx.createLinearGradient(0, 0, 0, 900);
      sky.addColorStop(0.0, '#74a5df');
      sky.addColorStop(0.28, '#a9ccef');
      sky.addColorStop(0.58, '#d4e6f8');
      sky.addColorStop(1.0, '#b5cfe8');
      vctx.fillStyle = sky;
      vctx.fillRect(0, 0, 1800, 900);

      vctx.fillStyle = 'rgba(255, 253, 248, 0.50)';
      [[260, 62, 150, 18], [720, 44, 180, 20], [1260, 56, 165, 18], [1610, 74, 130, 16]].forEach(([cx, cy, rx, ry]) => {
        vctx.beginPath(); vctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); vctx.fill();
      });

      const backPeaks = [
        [0, 275], [120, 180], [250, 214], [395, 138], [520, 174],
        [655, 106], [775, 152], [895, 86], [1005, 136], [1135, 92],
        [1260, 148], [1395, 114], [1535, 170], [1675, 138], [1800, 218]
      ];
      vctx.beginPath();
      vctx.moveTo(0, 560);
      backPeaks.forEach(([x, y]) => vctx.lineTo(x, y));
      vctx.lineTo(1800, 560);
      vctx.closePath();
      const pkG = vctx.createLinearGradient(0, 86, 0, 320);
      pkG.addColorStop(0.0, '#ffffff');
      pkG.addColorStop(0.45, '#dfeefb');
      pkG.addColorStop(1.0, '#99b9df');
      vctx.fillStyle = pkG; vctx.fill();
      vctx.strokeStyle = '#6c8fba'; vctx.lineWidth = 2.8; vctx.lineJoin = 'round'; vctx.stroke();

      for (let i = 1; i < backPeaks.length - 1; i += 2) {
        const [px, py] = backPeaks[i], [nx, ny] = backPeaks[i + 1];
        vctx.fillStyle = 'rgba(104, 138, 182, 0.34)';
        vctx.beginPath();
        vctx.moveTo(px, py); vctx.lineTo(nx, ny);
        vctx.lineTo(px + (nx - px) * 0.56, ny + 96);
        vctx.closePath(); vctx.fill();
      }

      const tcX = 910, tcY = 266, tcRx = 420, tcRy = 68;
      vctx.fillStyle = '#edf6fd';
      vctx.beginPath(); vctx.ellipse(tcX, tcY + 6, tcRx + 34, tcRy + 16, 0, 0, Math.PI * 2); vctx.fill();

      const lakeG = vctx.createRadialGradient(tcX - 75, tcY - 14, 24, tcX, tcY, tcRx);
      lakeG.addColorStop(0.0, '#f4fcff');
      lakeG.addColorStop(0.42, '#c5e8fc');
      lakeG.addColorStop(0.82, '#80c0ea');
      lakeG.addColorStop(1.0, '#5a97c5');
      vctx.save();
      vctx.beginPath(); vctx.ellipse(tcX, tcY, tcRx, tcRy, 0, 0, Math.PI * 2);
      vctx.fillStyle = lakeG; vctx.fill();
      vctx.strokeStyle = '#5889b4'; vctx.lineWidth = 3.2; vctx.stroke();
      vctx.clip();

      vctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      vctx.beginPath();
      vctx.moveTo(tcX - 240, tcY + 80); vctx.lineTo(tcX - 30, tcY - 80);
      vctx.lineTo(tcX + 65, tcY - 80); vctx.lineTo(tcX - 145, tcY + 80);
      vctx.closePath(); vctx.fill();

      vctx.strokeStyle = 'rgba(255, 255, 255, 0.80)'; vctx.lineWidth = 2.0;
      vctx.beginPath();
      vctx.moveTo(tcX - 190, tcY + 10); vctx.lineTo(tcX - 30, tcY - 6); vctx.lineTo(tcX + 145, tcY + 16);
      vctx.moveTo(tcX - 30, tcY - 6); vctx.lineTo(tcX + 55, tcY - 34);
      vctx.stroke();
      vctx.restore();

      const drawRidge = (pts) => {
        vctx.beginPath();
        vctx.moveTo(pts[0][0], 560);
        pts.forEach(([x, y]) => vctx.lineTo(x, y));
        vctx.lineTo(pts[pts.length - 1][0], 560);
        vctx.closePath();
        const rg = vctx.createLinearGradient(0, 180, 0, 420);
        rg.addColorStop(0, '#f4fafe'); rg.addColorStop(0.55, '#bdd5ed'); rg.addColorStop(1, '#84a5cc');
        vctx.fillStyle = rg; vctx.fill();
        vctx.strokeStyle = '#6082aa'; vctx.lineWidth = 2.6; vctx.stroke();
      };
      drawRidge([[0, 265], [160, 208], [340, 232], [500, 198], [625, 272], [685, 345]]);
      drawRidge([[1145, 340], [1245, 262], [1395, 198], [1565, 230], [1705, 206], [1800, 255]]);

      return c;
    }

    function createTerrainCanvas(forestPatches) {
      const { canvas: c, ctx: tctx } = createScaledCanvas(W, H);
      const rng = seededRng(11022);

      const abyssG = tctx.createLinearGradient(0, 1620, 0, H);
      abyssG.addColorStop(0, 'rgba(180, 208, 236, 0)');
      abyssG.addColorStop(0.45, 'rgba(196, 220, 245, 0.55)');
      abyssG.addColorStop(1, 'rgba(218, 234, 250, 0.88)');
      tctx.fillStyle = abyssG;
      tctx.fillRect(0, 1600, W, H - 1600);

      for (let i = 0; i < 24; i++) {
        const cx = 80 + i * 145 + (rng() - 0.5) * 44;
        const cy = southCliffY(cx) + 150 + (rng() - 0.5) * 52;
        tctx.fillStyle = 'rgba(248, 252, 255, 0.42)';
        tctx.beginPath(); tctx.ellipse(cx, cy, 98 + rng() * 72, 24 + rng() * 14, 0, 0, Math.PI * 2); tctx.fill();
      }

      tctx.save();
      tctx.beginPath();
      for (let x = 0; x <= W; x += 22) {
        const y = northRimY(x);
        if (x === 0) tctx.moveTo(x, y); else tctx.lineTo(x, y);
      }
      for (let x = W; x >= 0; x -= 22) tctx.lineTo(x, southCliffY(x));
      tctx.closePath();

      const surfG = tctx.createLinearGradient(0, 580, 0, 1820);
      surfG.addColorStop(0.0, '#eef5fd');
      surfG.addColorStop(0.5, '#f6f9fd');
      surfG.addColorStop(1.0, '#e8f1fb');
      tctx.fillStyle = surfG;
      tctx.fill();
      tctx.clip();

      for (let i = 0; i < 82; i++) {
        const rx = rng() * W, ry = 600 + rng() * 1160;
        const rw = 160 + rng() * 220;
        const g = tctx.createRadialGradient(rx, ry, 16, rx, ry, rw);
        g.addColorStop(0, i % 2 === 0 ? 'rgba(196, 218, 242, 0.36)' : 'rgba(255, 253, 250, 0.48)');
        g.addColorStop(1, 'rgba(196, 218, 242, 0)');
        tctx.fillStyle = g;
        tctx.beginPath(); tctx.ellipse(rx, ry, rw, rw * 0.45, -0.1, 0, Math.PI * 2); tctx.fill();
      }

      WIND_SCOURED_ZONES.forEach(z => {
        const g = tctx.createRadialGradient(z.x, z.y, 22, z.x, z.y, z.rx);
        g.addColorStop(0, 'rgba(66, 76, 94, 0.38)');
        g.addColorStop(0.65, 'rgba(92, 104, 126, 0.16)');
        g.addColorStop(1, 'rgba(92, 104, 126, 0)');
        tctx.fillStyle = g;
        tctx.beginPath(); tctx.ellipse(z.x, z.y, z.rx, z.ry, -0.08, 0, Math.PI * 2); tctx.fill();
      });

      forestPatches.forEach(fp => {
        const g = tctx.createRadialGradient(fp.x, fp.y, 16, fp.x, fp.y, fp.rx);
        g.addColorStop(0, 'rgba(72, 82, 102, 0.34)');
        g.addColorStop(1, 'rgba(72, 82, 102, 0)');
        tctx.fillStyle = g;
        tctx.beginPath(); tctx.ellipse(fp.x, fp.y, fp.rx, fp.ry, 0, 0, Math.PI * 2); tctx.fill();
      });

      tctx.lineCap = 'round'; tctx.lineJoin = 'round';
      tctx.beginPath();
      mainTrailSpline.pts.forEach((p, i) => { if (i === 0) tctx.moveTo(p.x, p.y); else tctx.lineTo(p.x, p.y); });
      tctx.strokeStyle = 'rgba(184, 206, 232, 0.45)'; tctx.lineWidth = 62; tctx.stroke();
      tctx.strokeStyle = 'rgba(236, 234, 230, 0.46)'; tctx.lineWidth = 34; tctx.stroke();

      // 规则约束下山原木阶！
      stairFlights.forEach(fl => paintStairFlight(tctx, fl));

      const chPts = expressChute.pts;
      tctx.beginPath();
      chPts.forEach((p, i) => { if (i === 0) tctx.moveTo(p.x, p.y); else tctx.lineTo(p.x, p.y); });
      tctx.strokeStyle = 'rgba(255, 253, 248, 0.90)'; tctx.lineWidth = 68; tctx.stroke();
      tctx.strokeStyle = 'rgba(184, 218, 246, 0.62)'; tctx.lineWidth = 46; tctx.stroke();
      tctx.strokeStyle = 'rgba(235, 247, 255, 0.80)'; tctx.lineWidth = 24; tctx.stroke();

      tctx.fillStyle = 'rgba(255, 246, 226, 0.70)';
      tctx.beginPath(); tctx.arc(expressChute.start.x, expressChute.start.y, 28, 0, Math.PI * 2); tctx.fill();
      tctx.strokeStyle = 'rgba(226, 98, 72, 0.62)'; tctx.lineWidth = 2.6;
      tctx.setLineDash([6, 6]); tctx.stroke(); tctx.setLineDash([]);
      tctx.restore();

      tctx.beginPath();
      for (let x = 0; x <= W; x += 18) {
        const y = northRimY(x);
        if (x === 0) tctx.moveTo(x, y); else tctx.lineTo(x, y);
      }
      tctx.strokeStyle = '#47556b'; tctx.lineWidth = 10; tctx.stroke();
      tctx.strokeStyle = '#fffdf8'; tctx.lineWidth = 7; tctx.stroke();

      paintCliffWall(tctx, 0, W, southCliffY, 144, 512, true);
      return c;
    }

    function buildLayout() {
      const rng = seededRng(11028);
      const trees = [];
      const floorPatches = [];
      const groundProps = [];

      const reserved = [
        { x: 1690, y: 745,  r: 175 }, // 天池观景敖包台
        { x: 2290, y: 1020, r: 135 }, // 东风口黑曜岩脉
        { x: 1410, y: 940,  r: 135 }, // 西风口松花玉脉
        { x: 1920, y: 1380, r: 130 }, // 南脊黑曜岩脉
        { x: 580,  y: 1585, r: 160 }, // 西南下山口
        { x: 2680, y: 1360, r: 165 }  // 速降雪槽入口
      ];
      const nearRes = (x, y) => reserved.some(s => Math.hypot(x - s.x, y - s.y) < s.r);

      const interior = [];
      for (let gy = 680; gy <= 1700; gy += 146) {
        for (let gx = 250; gx <= W - 250; gx += 160) {
          const x = gx + (rng() - 0.5) * 80;
          const y = gy + (rng() - 0.5) * 66;
          if (!isWalkableGround(x, y) || y < northRimY(x) + 48 || y > southCliffY(x) - 48) continue;
          if (isInStairCorridor(x, y, stairFlights, 30)) continue;
          if (nearRes(x, y) || distTrail(x, y) < 82) continue;
          if (rng() > 0.64) continue;
          if (interior.some(t => Math.hypot(x - t.x, y - t.y) < 132)) continue;

          const roll = rng();
          const kind = roll < 0.56 ? 'alpineBirch' : (roll < 0.88 ? 'basaltScree' : 'seedling');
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

          if (rng() < 0.34) {
            const ox = x - 44 + (rng() - 0.5) * 28;
            const oy = y + 18 + rng() * 18;
            if (isWalkableGround(ox, oy) && !isInStairCorridor(ox, oy, stairFlights, 22) && distTrail(ox, oy) > 66 && !nearRes(ox, oy)) {
              groundProps.push({
                kind: rng() < 0.6 ? 'stoneGrass' : 'bush',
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
      name: '北岭岳桦天池崖',
      width: W,
      height: H,
      defaultSpawn: { x: 735, y: 1510 },
      fromLakeSpawn: { x: 735, y: 1510 },
      northWallY: northRimY,
      southCliffY,
      isWalkableGround,
      getElevation,
      getDisplayAltitudeMeters,
      getWindExposure,
      distTrail,
      stairFlights,
      gatePosts,
      expressChute,
      cairnPos: { x: 1690, y: 745 },
      passPortals: [
        { x: 580, y: 1585, r: 102, direction: 'down', targetScene: 'lake', spawnKey: 'fromSummitSpawn' }
      ],
      passPortal: { x: 580, y: 1585, r: 102, direction: 'down', targetScene: 'lake', spawnKey: 'fromSummitSpawn' },
      treasures: [
        { id: 'summitObsidian',      x: 2290, y: 1020, kind: 'obsidian', windReveal: true, discovered: false, harvested: false, glintPhase: 1.2 },
        { id: 'summitJade',          x: 1410, y: 940,  kind: 'relic',    windReveal: true, discovered: false, harvested: false, glintPhase: 3.4 },
        { id: 'summitSouthObsidian', x: 1920, y: 1380, kind: 'obsidian', windReveal: true, discovered: false, harvested: false, glintPhase: 5.0 }
      ],
      createBackdropCanvas,
      createTerrainCanvas,
      buildLayout
    };
  }

  NS.Scenes = {
    buildValleyScene,
    buildLakeScene,
    buildSummitScene,
    sampleChuteAtDist
  };
})(window.Changbai2D);
