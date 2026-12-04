window.Changbai2D = window.Changbai2D || {};

(function (NS) {
  'use strict';

  const INK = '#3b2f37';
  const FUR = '#fcf5e7';
  const FUR_SHADE = '#e6dccb';
  const COAT = '#3f6d91';
  const COAT_DARK = '#2c5070';
  const COAT_LIGHT = '#5587ab';
  const SCARF = '#e24938';
  const SCARF_LIGHT = '#f2624e';
  const SCARF_DARK = '#b83226';
  const SKIN = '#ffe4c9';
  const HAT_TOP = '#9c613d';
  const HAT_DARK = '#7b492c';
  const BOOT = '#5e3e33';
  const BOOT_DARK = '#442b23';
  const STICK_WOOD = '#aa7348';

  function stroke(ctx, color = INK, width = 2.6) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  // ------------------------------------------------------------------
  // 轻量级多节绳索/围巾飘带物理链（世界坐标 Verlet + 距离约束 + 风场）
  // ------------------------------------------------------------------
  function createChain(count, segLen, startX, startY) {
    const nodes = [];
    for (let i = 0; i < count; i++) {
      nodes.push({
        x: startX - i * segLen,
        y: startY + i * 2,
        px: startX - i * segLen,
        py: startY + i * 2
      });
    }
    return { nodes, segLen };
  }

  function resetChain(chain, ax, ay, dx, dy) {
    for (let i = 0; i < chain.nodes.length; i++) {
      const n = chain.nodes[i];
      n.x = ax + dx * i * chain.segLen;
      n.y = ay + dy * i * chain.segLen;
      n.px = n.x;
      n.py = n.y;
    }
  }

  function stepChain(chain, anchorX, anchorY, dt, windX, windY, gravity, drag) {
    const nodes = chain.nodes;
    const len = chain.segLen;
    const dt2 = dt * dt;

    // 锚点锁定
    nodes[0].x = anchorX;
    nodes[0].y = anchorY;
    nodes[0].px = anchorX;
    nodes[0].py = anchorY;

    // 防瞬移拉爆：若锚点距离节点1过远则直接重置
    if (Math.hypot(nodes[1].x - anchorX, nodes[1].y - anchorY) > len * 8) {
      resetChain(chain, anchorX, anchorY, -0.6, 0.8);
      return;
    }

    // 质点积分
    for (let i = 1; i < nodes.length; i++) {
      const n = nodes[i];
      const vx = (n.x - n.px) * drag;
      const vy = (n.y - n.py) * drag;
      n.px = n.x;
      n.py = n.y;
      n.x += vx + windX * dt2;
      n.y += vy + (gravity + windY) * dt2;
    }

    // 3 次距离约束松弛，既稳又柔顺
    for (let iter = 0; iter < 3; iter++) {
      nodes[0].x = anchorX;
      nodes[0].y = anchorY;
      for (let i = 1; i < nodes.length; i++) {
        const prev = nodes[i - 1];
        const curr = nodes[i];
        const dx = curr.x - prev.x;
        const dy = curr.y - prev.y;
        const d = Math.hypot(dx, dy) || 0.0001;
        const diff = (d - len) / d;
        if (i === 1) {
          curr.x -= dx * diff;
          curr.y -= dy * diff;
        } else {
          prev.x += dx * diff * 0.22;
          prev.y += dy * diff * 0.22;
          curr.x -= dx * diff * 0.78;
          curr.y -= dy * diff * 0.78;
        }
      }
    }
  }

  function impulseChain(chain, ix, iy) {
    for (let i = 1; i < chain.nodes.length; i++) {
      chain.nodes[i].px -= ix * (i / chain.nodes.length);
      chain.nodes[i].py -= iy * (i / chain.nodes.length);
    }
  }

  // ------------------------------------------------------------------
  // 动态剪影离屏着色（保留与静态树林一致的“根清晰、梢柔淡”水彩阴影）
  // ------------------------------------------------------------------
  function createShadowBuffer(w, h, anchorX, anchorY) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return { canvas: c, ctx: c.getContext('2d'), w, h, anchorX, anchorY };
  }

  function tintShadowBuffer(buf, rgbStr) {
    const sctx = buf.ctx;
    sctx.save();
    sctx.globalCompositeOperation = 'source-in';
    const g = sctx.createLinearGradient(0, buf.anchorY, 0, 8);
    g.addColorStop(0.0, `rgba(${rgbStr}, 0.96)`);
    g.addColorStop(0.58, `rgba(${rgbStr}, 0.72)`);
    g.addColorStop(1.0, `rgba(${rgbStr}, 0.30)`);
    sctx.fillStyle = g;
    sctx.fillRect(0, 0, buf.w, buf.h);
    sctx.restore();
  }

  // ==================================================================
  // 1. 主角三向分层动态骨骼（正 / 背 / 侧 + 迈步抬脚 + 围巾红绳 + 提灯摆动）
  // ==================================================================
  function createPlayerRig(player) {
    const shadowBuf = createShadowBuffer(136, 136, 68, 120);

    const rig = {
      dir: 'front',          // 'front' | 'back' | 'side'
      sideSign: 1,           // +1 面朝右, -1 面朝左
      stridePhase: 0,
      moveBlend: 0,          // 0=待机, 1=满速行走
      sprintBlend: 0,        // 0=常速, 1=冲刺加速
      leanAngle: 0,          // 满载前倾角
      bodyBob: 0,
      headLagY: 0,
      headLagVel: 0,
      headTilt: 0,
      idleTime: 0,
      blinkTimer: 2.2,
      blinkProg: 0,
      tapTimer: 0,           // 敲击索拨棍动画计时
      chill: 0,              // 0..1 严寒结霜程度（驱动帽檐/围巾冰霜与微颤）
      prevVx: 0,
      prevVy: 0,

      // 提灯二阶弹簧单摆
      lanternAngle: 0,
      lanternAngVel: 0,
      lanternWorldX: player.x - 16,
      lanternWorldY: player.y - 24,

      // 世界坐标多节物理飘带
      scarfChain: createChain(5, 6.2, player.x, player.y - 44),
      ropeChainA: createChain(4, 5.4, player.x + 14, player.y - 68),
      ropeChainB: createChain(3, 5.0, player.x + 14, player.y - 68),

      // 对外实时锚点
      ropeAnchorX: player.x,
      ropeAnchorY: player.y - 24,
      mouthWorldX: player.x,
      mouthWorldY: player.y - 54,

      shadowBuf
    };

    function computeLocalAnchors() {
      const s = rig.sideSign;
      const bodyY = -rig.bodyBob;
      let collarX = 0, collarY = bodyY - 44;
      let stickTopX = 18, stickTopY = bodyY - 72;
      let lanternHandX = -20, lanternHandY = bodyY - 26;
      let mouthX = 0, mouthY = bodyY - 56;
      let pullX = 0, pullY = bodyY - 24;

      const tapDip = rig.tapTimer > 0
        ? Math.sin((1 - rig.tapTimer / 0.34) * Math.PI) * 11
        : 0;
      const armSwing = Math.sin(rig.stridePhase) * 5.2 * rig.moveBlend;

      if (rig.dir === 'front') {
        collarX = -8; collarY = bodyY - 43;
        stickTopX = 20; stickTopY = bodyY - 73 + tapDip * 0.7;
        lanternHandX = -21; lanternHandY = bodyY - 25 + armSwing * 0.35;
        mouthX = 0; mouthY = bodyY - 54;
        pullX = 0; pullY = bodyY - 24;
      } else if (rig.dir === 'back') {
        collarX = 4; collarY = bodyY - 44;
        stickTopX = -19; stickTopY = bodyY - 73 + tapDip * 0.7;
        lanternHandX = 21; lanternHandY = bodyY - 25 - armSwing * 0.35;
        mouthX = 12 * s; mouthY = bodyY - 56;
        pullX = 0; pullY = bodyY - 23;
      } else {
        // 3/4 侧面：提灯略前伸不遮挡，索拨棍穿过近侧手套自然微倾，红绳锚点严格锁在棍梢
        const nearHandX = -s * 4.5 - s * armSwing * 0.52;
        const nearHandY = bodyY - 21.5 + tapDip * 0.42;
        const stickTilt = -s * (0.20 + armSwing * 0.016 - tapDip * 0.012);
        const topDist = 48;
        collarX = -s * 3.2; collarY = bodyY - 40.5;
        stickTopX = nearHandX + Math.sin(stickTilt) * topDist;
        stickTopY = nearHandY - Math.cos(stickTilt) * topDist;
        lanternHandX = s * 18.5 + s * armSwing * 0.58;
        lanternHandY = bodyY - 24.5 - Math.abs(armSwing) * 0.16;
        mouthX = s * 13.5; mouthY = bodyY - 53.5;
        pullX = -s * 9.5; pullY = bodyY - 23;
      }
      return { collarX, collarY, stickTopX, stickTopY, lanternHandX, lanternHandY, mouthX, mouthY, pullX, pullY };
    }

    rig.triggerTap = function () {
      rig.tapTimer = 0.34;
      // 敲棍瞬间给双红绳铜钱一个清脆的甩动脉冲
      impulseChain(rig.ropeChainA, 14 * rig.sideSign, -22);
      impulseChain(rig.ropeChainB, -10 * rig.sideSign, -18);
    };

    // 切幕/读档/重开瞬间同步拉绳锚点与围巾/红绳物理链，杜绝首帧断绳或甩飞穿帮
    rig.snapToPlayer = function (p) {
      if (!p) return;
      rig.leanAngle = 0;
      rig.bodyBob = 0;
      rig.moveBlend = 0;
      rig.prevVx = 0;
      rig.prevVy = 0;
      const anc = computeLocalAnchors();
      resetChain(rig.scarfChain, p.x + anc.collarX, p.y + anc.collarY, -0.35 * rig.sideSign, 0.92);
      resetChain(rig.ropeChainA, p.x + anc.stickTopX, p.y + anc.stickTopY, -0.25 * rig.sideSign, 0.96);
      resetChain(rig.ropeChainB, p.x + anc.stickTopX, p.y + anc.stickTopY + 2, 0.25 * rig.sideSign, 0.96);
      rig.lanternWorldX = p.x + anc.lanternHandX;
      rig.lanternWorldY = p.y + anc.lanternHandY + 14;
      rig.mouthWorldX = p.x + anc.mouthX;
      rig.mouthWorldY = p.y + anc.mouthY;
      rig.ropeAnchorX = p.x + anc.pullX;
      rig.ropeAnchorY = p.y + anc.pullY;
    };

    rig.update = function (dt, t, p, env) {
      const spd = Math.hypot(p.vx, p.vy);
      const maxSpd = env.sledHeavy ? 150 : 200;
      const targetBlend = clamp(spd / (maxSpd * 0.72), 0, 1);
      rig.moveBlend = lerp(rig.moveBlend, targetBlend, Math.min(1, dt * 11));
      const targetSprint = clamp(env.sprint || 0, 0, 1) * rig.moveBlend;
      rig.sprintBlend = lerp(rig.sprintBlend, targetSprint, Math.min(1, dt * 10));

      // 1) 三向朝向判定（宽迟滞区间，斜向下/斜向上行走绝不抖动切换朝向）
      if (spd > 14) {
        const ax = Math.abs(p.vx);
        const ay = Math.abs(p.vy);
        if (ax > 12) rig.sideSign = p.vx > 0 ? 1 : -1;
        const bias = rig.dir === 'side' ? 0.72 : 1.35;
        if (ax > ay * bias) {
          rig.dir = 'side';
        } else {
          rig.dir = p.vy < 0 ? 'back' : 'front';
        }
        rig.idleTime = 0;
      } else {
        rig.idleTime += dt;
      }

      // 2) 迈步相位（满载略稳重，冰面步频稍缓，冲刺时步频轻快但不高频抽动）
      const freqScale = (env.sledHeavy ? 0.88 : 1.0) * (env.onIce ? 0.80 : 1.0);
      if (spd > 8) {
        const effSpd = Math.min(spd, maxSpd) + Math.max(0, spd - maxSpd) * 0.56;
        rig.stridePhase += (effSpd * 0.052 * freqScale) * dt;
      } else {
        const restTarget = Math.round(rig.stridePhase / Math.PI) * Math.PI;
        rig.stridePhase = lerp(rig.stridePhase, restTarget, Math.min(1, dt * 6));
      }

      // 3) 平滑无尖点上下起伏（用 C1 连续余弦波取代带尖角的 |sin|，彻底消除向下走高频抖动感）
      const smoothStepWave = (1 - Math.cos(rig.stridePhase * 2)) * 0.5;
      const walkBob = smoothStepWave * (env.sledHeavy ? 1.6 : 2.0) * rig.moveBlend;
      const idleBreath = Math.sin(t * 1.9) * 0.55 * (1 - rig.moveBlend);
      rig.bodyBob = walkBob + idleBreath;

      const headForce = (rig.bodyBob - rig.headLagY) * 76 - rig.headLagVel * 15;
      rig.headLagVel += headForce * dt;
      rig.headLagY += rig.headLagVel * dt;

      // 4) 挺拔自然体态（上坡/逆风/冲刺/负重全部汇入稳态 targetLean 并严格限幅，60Hz/144Hz 绝不累加失控前扑！）
      let targetLean = 0;
      if (rig.dir === 'side') {
        const slopeAdd = Math.max(0, (env.slopeClimb || 0) - 0.12) * (env.sledHeavy ? 0.045 : 0.028);
        const windAdd = Math.max(0, (env.headwind || 0) - 0.35) * 0.032;
        const baseLean = (env.sledHeavy ? 0.048 : 0.016) + rig.sprintBlend * 0.028 + slopeAdd + windAdd;
        targetLean = clamp(rig.sideSign * baseLean * rig.moveBlend, -0.11, 0.11);
      } else {
        targetLean = 0;
      }
      rig.leanAngle = clamp(lerp(rig.leanAngle, targetLean, Math.min(1, dt * 10)), -0.11, 0.11);
      rig.headTilt = lerp(rig.headTilt, -rig.leanAngle * 0.65, Math.min(1, dt * 8));

      // 5) 眨眼与敲棍计时
      if (rig.tapTimer > 0) rig.tapTimer = Math.max(0, rig.tapTimer - dt);
      rig.blinkTimer -= dt;
      if (rig.blinkTimer <= 0) {
        rig.blinkProg += dt * 7.5;
        if (rig.blinkProg >= 1) {
          rig.blinkProg = 0;
          rig.blinkTimer = 2.6 + Math.sin(t * 7.3) * 0.9 + 0.9;
        }
      }

      // 6) 提灯二阶弹簧单摆（受水平加速度、迈步与微风驱动）
      const accelX = clamp((p.vx - rig.prevVx) / Math.max(dt, 0.008), -900, 900);
      rig.prevVx = p.vx;
      rig.prevVy = p.vy;

      rig.chill = clamp(env.chill || 0, 0, 1);
      const windSwing = Math.sin(t * 2.8 + 0.4) * 0.06 + (env.windX || -24) * 0.0022;
      const walkSwing = Math.cos(rig.stridePhase) * 0.14 * rig.moveBlend;
      const targetAngle = clamp(-accelX * 0.00055 + walkSwing + windSwing, -0.76, 0.76);
      const springAcc = (targetAngle - rig.lanternAngle) * 42 - rig.lanternAngVel * 5.8;
      rig.lanternAngVel += springAcc * dt;
      rig.lanternAngle = clamp(rig.lanternAngle + rig.lanternAngVel * dt, -0.78, 0.78);

      // 7) 更新世界坐标多节飘带（围巾 + 索拨棍双红绳铜钱）
      const anc = computeLocalAnchors();
      const sinL = Math.sin(rig.leanAngle), cosL = Math.cos(rig.leanAngle);
      function toWorld(lx, ly) {
        // 围绕角色躯干重心 (0, -24) 做前倾旋转
        const rx = lx;
        const ry = ly + 24;
        return {
          x: p.x + rx * cosL - ry * sinL,
          y: p.y - 24 + rx * sinL + ry * cosL
        };
      }

      const collarW = toWorld(anc.collarX, anc.collarY);
      const stickW = toWorld(anc.stickTopX, anc.stickTopY);
      const handW = toWorld(anc.lanternHandX, anc.lanternHandY);
      const mouthW = toWorld(anc.mouthX, anc.mouthY);
      const pullW = toWorld(anc.pullX, anc.pullY);

      const breezeX = (env.windX || -32) + Math.sin(t * 3.1) * 26;
      const breezeY = Math.cos(t * 2.4) * 12;

      // 围巾链：重力主导自然垂弧，移动时顺势向后微扬 35°~45°，告别僵硬横棍感
      const scarfPushX = clamp(breezeX * 1.18 - p.vx * 0.56, -245, 245);
      const scarfPushY = clamp(breezeY * 0.75 - p.vy * 0.25, -58, 58);
      stepChain(rig.scarfChain, collarW.x, collarW.y, dt, scarfPushX, scarfPushY, 260, 0.85);

      // 索拨棍双红绳铜钱链：铜钱有坠感，阵风与暴雪下迎风斜飘
      const ropePushA = clamp(breezeX * 1.55 - p.vx * 0.62, -265, 265);
      const ropePushB = clamp(breezeX * 1.25 - p.vx * 0.50, -235, 235);
      stepChain(rig.ropeChainA, stickW.x, stickW.y, dt, ropePushA, breezeY * 0.6 - 6, 255, 0.83);
      stepChain(rig.ropeChainB, stickW.x, stickW.y + 2, dt, ropePushB, breezeY * 0.6 + 8, 285, 0.84);

      // 计算提灯灯芯实时世界位置（让暖橙光晕跟着提灯一起晃动！）
      const lanternLen = 14;
      rig.lanternWorldX = handW.x + Math.sin(rig.lanternAngle) * lanternLen;
      rig.lanternWorldY = handW.y + Math.cos(rig.lanternAngle) * lanternLen;
      rig.mouthWorldX = mouthW.x;
      rig.mouthWorldY = mouthW.y;
      rig.ropeAnchorX = pullW.x;
      rig.ropeAnchorY = pullW.y;
    };

    // ----- 内部子部件绘制 -----
    function drawBoot(ctx, bx, by, rot, flipX, isDark, scaleY = 1) {
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(rot);
      ctx.scale(flipX, scaleY);
      // 圆润雪地棉靴
      ctx.fillStyle = isDark ? BOOT_DARK : BOOT;
      ctx.beginPath();
      ctx.ellipse(1.2, -3.5, 6.4, 4.8, 0, 0, Math.PI * 2);
      ctx.fill();
      stroke(ctx, INK, 2.1);
      // 羔羊毛靴口
      ctx.fillStyle = isDark ? FUR_SHADE : FUR;
      ctx.beginPath();
      ctx.ellipse(0.5, -7.2, 5.4, 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
      stroke(ctx, INK, 1.6);
      ctx.restore();
    }

    function drawLantern(ctx, hx, hy, angle, isShadow) {
      ctx.save();
      ctx.translate(hx, hy);
      // 手提提环 + 单摆旋转
      ctx.rotate(angle);
      if (!isShadow) {
        // 提手细弧
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 2.5, 3.2, Math.PI, Math.PI * 2);
        ctx.stroke();
      }
      // 顶盖
      ctx.fillStyle = '#5c3c28';
      ctx.fillRect(-5, 3.5, 10, 2.6);
      // 琥珀玻璃灯身
      ctx.fillStyle = '#ffcf6e';
      ctx.beginPath();
      ctx.roundRect(-4.6, 5.5, 9.2, 10.5, 3.2);
      ctx.fill();
      stroke(ctx, INK, 1.9);
      if (!isShadow) {
        ctx.fillStyle = '#fff9df';
        ctx.beginPath();
        ctx.arc(-1, 10, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      // 底座
      ctx.fillStyle = '#5c3c28';
      ctx.fillRect(-4.5, 15.2, 9, 2.4);
      ctx.restore();
    }

    function drawStick(ctx, topX, topY, botX, botY) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(topX, topY);
      ctx.lineTo(botX, botY);
      stroke(ctx, INK, 5.6);
      ctx.beginPath();
      ctx.moveTo(topX, topY);
      ctx.lineTo(botX, botY);
      stroke(ctx, STICK_WOOD, 2.8);
      ctx.restore();
    }

    function drawChainRibbon(ctx, chain, worldOriginX, worldOriginY, width, fillColor, withCoin) {
      const nodes = chain.nodes;
      ctx.save();

      if (!withCoin && nodes.length >= 3) {
        // 围巾布带：由颈部到尾端微微展开的手绘布面 + 尾端两根可爱短流苏，彻底告别圆管香肠感
        const pts = nodes.map(n => ({ x: n.x - worldOriginX, y: n.y - worldOriginY }));
        const leftPts = [], rightPts = [];
        for (let i = 0; i < pts.length; i++) {
          const prev = pts[Math.max(0, i - 1)];
          const next = pts[Math.min(pts.length - 1, i + 1)];
          const tx = next.x - prev.x;
          const ty = next.y - prev.y;
          const len = Math.hypot(tx, ty) || 1;
          const nx = -ty / len, ny = tx / len;
          const u = i / (pts.length - 1);
          const halfW = width * (0.46 + 0.22 * u);
          leftPts.push({ x: pts[i].x + nx * halfW, y: pts[i].y + ny * halfW });
          rightPts.push({ x: pts[i].x - nx * halfW, y: pts[i].y - ny * halfW });
        }

        ctx.beginPath();
        ctx.moveTo(leftPts[0].x, leftPts[0].y);
        for (let i = 1; i < leftPts.length; i++) ctx.lineTo(leftPts[i].x, leftPts[i].y);
        for (let i = rightPts.length - 1; i >= 0; i--) ctx.lineTo(rightPts[i].x, rightPts[i].y);
        ctx.closePath();
        ctx.fillStyle = fillColor;
        ctx.fill();
        stroke(ctx, INK, 2.0);

        // 围巾末端小折纹与短流苏
        const pPrev = pts[pts.length - 2];
        const pLast = pts[pts.length - 1];
        const ddx = pLast.x - pPrev.x, ddy = pLast.y - pPrev.y;
        const dlen = Math.hypot(ddx, ddy) || 1;
        const ux = ddx / dlen, uy = ddy / dlen;
        const px = -uy, py = ux;
        ctx.strokeStyle = '#ffd59e';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(pLast.x - ux * 2.5 + px * 2.2, pLast.y - uy * 2.5 + py * 2.2);
        ctx.lineTo(pLast.x - ux * 2.5 - px * 2.2, pLast.y - uy * 2.5 - py * 2.2);
        ctx.stroke();

        ctx.strokeStyle = SCARF_DARK;
        ctx.lineWidth = 1.4;
        [-1.8, 0, 1.8].forEach(off => {
          ctx.beginPath();
          ctx.moveTo(pLast.x + px * off, pLast.y + py * off);
          ctx.lineTo(pLast.x + px * off + ux * 2.6, pLast.y + py * off + uy * 2.6);
          ctx.stroke();
        });
        ctx.restore();
        return;
      }

      ctx.beginPath();
      ctx.moveTo(nodes[0].x - worldOriginX, nodes[0].y - worldOriginY);
      for (let i = 1; i < nodes.length - 1; i++) {
        const mx = (nodes[i].x + nodes[i + 1].x) * 0.5 - worldOriginX;
        const my = (nodes[i].y + nodes[i + 1].y) * 0.5 - worldOriginY;
        ctx.quadraticCurveTo(nodes[i].x - worldOriginX, nodes[i].y - worldOriginY, mx, my);
      }
      const last = nodes[nodes.length - 1];
      ctx.lineTo(last.x - worldOriginX, last.y - worldOriginY);
      stroke(ctx, INK, width + 2.4);
      stroke(ctx, fillColor, width);

      if (withCoin) {
        const cx = last.x - worldOriginX;
        const cy = last.y - worldOriginY;
        ctx.fillStyle = '#f6c252';
        ctx.beginPath();
        ctx.arc(cx, cy, 3.1, 0, Math.PI * 2);
        ctx.fill();
        stroke(ctx, INK, 1.35);
        ctx.fillStyle = '#6b471a';
        ctx.fillRect(cx - 0.9, cy - 0.9, 1.8, 1.8);
      }
      ctx.restore();
    }

    function drawHeadAndHat(ctx, hx, hy, dir, sideSign, blinkProg, headTilt, isShadow) {
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(headTilt);

      if (dir === 'front') {
        // 脸蛋
        ctx.fillStyle = SKIN;
        ctx.beginPath(); ctx.arc(0, 0, 14.2, 0, Math.PI * 2); ctx.fill();
        stroke(ctx, INK, 2.3);
        if (!isShadow) {
          // 冻红腮红
          ctx.fillStyle = 'rgba(244, 118, 106, 0.56)';
          ctx.beginPath(); ctx.ellipse(-7.8, 3.0, 3.6, 2.3, 0, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.ellipse(7.8, 3.0, 3.6, 2.3, 0, 0, Math.PI * 2); ctx.fill();
          // 豆豆眼（含自然眨眼）
          if (blinkProg > 0.25 && blinkProg < 0.78) {
            ctx.beginPath();
            ctx.moveTo(-6.8, -0.4); ctx.lineTo(-3.2, -0.4);
            ctx.moveTo(3.2, -0.4); ctx.lineTo(6.8, -0.4);
            stroke(ctx, INK, 1.8);
          } else {
            ctx.fillStyle = INK;
            ctx.beginPath(); ctx.arc(-5.0, -0.6, 1.8, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.arc(5.0, -0.6, 1.8, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#fff';
            ctx.beginPath(); ctx.arc(-5.6, -1.2, 0.7, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.arc(4.4, -1.2, 0.7, 0, Math.PI * 2); ctx.fill();
          }
          ctx.beginPath();
          ctx.moveTo(-2.4, 4.6); ctx.quadraticCurveTo(0, 6.2, 2.4, 4.6);
          stroke(ctx, '#75463c', 1.4);
        }
        // 焦糖雷锋帽顶
        ctx.fillStyle = HAT_TOP;
        ctx.beginPath(); ctx.arc(0, -5.5, 16.4, Math.PI, Math.PI * 2); ctx.fill();
        stroke(ctx, INK, 2.3);
        // 左右蓬松毛耳罩
        [-15.2, 15.2].forEach((ex, i) => {
          ctx.fillStyle = FUR;
          ctx.beginPath(); ctx.ellipse(ex, 1.6, 5.2, 9.2, i === 0 ? 0.14 : -0.14, 0, Math.PI * 2); ctx.fill();
          stroke(ctx, INK, 2.1);
        });
        // 厚毛帽檐
        ctx.fillStyle = FUR;
        ctx.beginPath(); ctx.roundRect(-15.6, -14.2, 31.2, 10.2, 5.1); ctx.fill();
        stroke(ctx, INK, 2.2);
        // 小毛球
        ctx.fillStyle = FUR;
        ctx.beginPath(); ctx.arc(0, -23.0, 4.4, 0, Math.PI * 2); ctx.fill();
        stroke(ctx, INK, 2.0);
      } else if (dir === 'back') {
        // 背面：完整圆滚滚的焦糖雷锋帽后脑 + 两侧毛耳罩 + 顶部白毛球
        ctx.fillStyle = HAT_TOP;
        ctx.beginPath(); ctx.arc(0, -2.5, 16.2, 0, Math.PI * 2); ctx.fill();
        ctx.save(); ctx.clip();
        ctx.fillStyle = HAT_DARK;
        ctx.fillRect(3, -20, 18, 38);
        ctx.restore();
        stroke(ctx, INK, 2.3);
        // 脑后白色毛领边 + 两侧垂耳
        [-14.8, 14.8].forEach((ex, i) => {
          ctx.fillStyle = FUR;
          ctx.beginPath(); ctx.ellipse(ex, 2.4, 5.2, 8.8, i === 0 ? 0.16 : -0.16, 0, Math.PI * 2); ctx.fill();
          stroke(ctx, INK, 2.1);
        });
        ctx.fillStyle = FUR;
        ctx.beginPath(); ctx.roundRect(-13.5, 7.0, 27, 7.2, 3.6); ctx.fill();
        stroke(ctx, INK, 2.0);
        // 俏皮毛球
        ctx.fillStyle = FUR;
        ctx.beginPath(); ctx.arc(0, -21.5, 4.6, 0, Math.PI * 2); ctx.fill();
        stroke(ctx, INK, 2.0);
      } else {
        // 3/4 侧面（按 sideSign 水平镜像）：彻底修复帽顶裁切遮眼，脸蛋圆萌清晰
        ctx.scale(sideSign, 1);

        // 1) 圆滚滚侧脸（微微前凸可爱圆腮，轮廓干净无多余凸块）
        ctx.fillStyle = SKIN;
        ctx.beginPath();
        ctx.arc(1.2, 0.4, 13.6, 0, Math.PI * 2);
        ctx.fill();
        stroke(ctx, INK, 2.3);

        if (!isShadow) {
          // 帽檐下露出一小撮暖棕柔软刘海（瞬间提升卡通Q萌精致度）
          ctx.fillStyle = '#5c3c2e';
          ctx.beginPath();
          ctx.moveTo(-2.5, -8.8);
          ctx.quadraticCurveTo(4.0, -4.6, 11.5, -7.8);
          ctx.quadraticCurveTo(13.2, -10.2, 9.2, -11.5);
          ctx.lineTo(-2.5, -11.5);
          ctx.closePath();
          ctx.fill();

          // 暖粉冻红腮红（靠颊侧，甜美自然）
          ctx.fillStyle = 'rgba(244, 118, 106, 0.56)';
          ctx.beginPath();
          ctx.ellipse(6.2, 3.8, 3.5, 2.2, 0, 0, Math.PI * 2);
          ctx.fill();

          // 明亮大豆豆眼 + 柔和微笑（完全露出绝不被帽顶遮挡！）
          if (blinkProg > 0.25 && blinkProg < 0.78) {
            ctx.beginPath();
            ctx.moveTo(5.8, -0.4); ctx.quadraticCurveTo(8.0, 1.0, 10.2, -0.4);
            stroke(ctx, INK, 1.8);
          } else {
            ctx.fillStyle = INK;
            ctx.beginPath(); ctx.arc(8.2, -0.6, 2.0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#fff';
            ctx.beginPath(); ctx.arc(7.6, -1.3, 0.78, 0, Math.PI * 2); ctx.fill();
          }
          // 可爱小鼻尖微影与小笑嘴
          ctx.beginPath();
          ctx.moveTo(9.4, 4.6);
          ctx.quadraticCurveTo(11.4, 5.9, 12.8, 4.2);
          stroke(ctx, '#75463c', 1.45);
        }

        // 2) 焦糖皮帽后脑与帽穹（严格包裹后脑与头顶，绝不斜切过眉眼！）
        ctx.fillStyle = HAT_TOP;
        ctx.beginPath();
        ctx.moveTo(-13.8, 4.2);
        ctx.bezierCurveTo(-16.8, -4.5, -14.8, -19.2, -1.2, -20.2);
        ctx.bezierCurveTo(9.2, -20.6, 14.2, -14.4, 13.8, -9.2);
        ctx.quadraticCurveTo(4.0, -7.8, -4.2, -7.6);
        ctx.quadraticCurveTo(-8.5, -1.0, -13.8, 4.2);
        ctx.closePath();
        ctx.fill();
        if (!isShadow) {
          // 后脑柔和深焦糖明暗块面
          ctx.save(); ctx.clip();
          ctx.fillStyle = HAT_DARK;
          ctx.beginPath();
          ctx.ellipse(-11.5, -4.0, 9.0, 14.5, 0.22, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        stroke(ctx, INK, 2.3);

        // 3) 蓬松奶油前毛檐（微向上翘贴合额头，层次立体）
        ctx.save();
        ctx.translate(4.8, -10.8);
        ctx.rotate(-0.08);
        ctx.fillStyle = FUR;
        ctx.beginPath();
        ctx.roundRect(-8.2, -4.5, 19.6, 8.8, 4.4);
        ctx.fill();
        if (!isShadow) {
          ctx.fillStyle = FUR_SHADE;
          ctx.beginPath();
          ctx.roundRect(-7.2, 1.4, 17.6, 2.6, 1.3);
          ctx.fill();
        }
        stroke(ctx, INK, 2.2);
        ctx.restore();

        // 4) 近侧毛茸茸大耳罩（稍微靠后包裹耳鬓，突出圆脸颊）
        ctx.fillStyle = FUR;
        ctx.beginPath();
        ctx.ellipse(-6.8, 2.6, 5.8, 9.6, 0.16, 0, Math.PI * 2);
        ctx.fill();
        if (!isShadow) {
          ctx.fillStyle = FUR_SHADE;
          ctx.beginPath();
          ctx.ellipse(-8.4, 3.6, 2.6, 6.4, 0.16, 0, Math.PI * 2);
          ctx.fill();
        }
        stroke(ctx, INK, 2.1);

        // 5) 帽顶软萌小毛球
        ctx.fillStyle = FUR;
        ctx.beginPath(); ctx.arc(-2.0, -22.2, 4.5, 0, Math.PI * 2); ctx.fill();
        stroke(ctx, INK, 2.0);
      }

      // 无字结霜视觉反馈：严寒时帽檐与毛球边缘渐次凝结细腻冷蓝霜雪点
      if (!isShadow && rig.chill > 0.22) {
        const fa = clamp((rig.chill - 0.22) / 0.78, 0, 1);
        ctx.save();
        ctx.globalAlpha = fa * 0.85;
        ctx.fillStyle = '#e8f6ff';
        ctx.beginPath();
        ctx.ellipse(0, -14.8, 12.8 * (0.65 + 0.35 * fa), 3.0, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#bfe0fb';
        [[-10, -13.2, 2.2], [-3, -15.4, 2.5], [5, -15.0, 2.3], [11, -12.8, 2.0], [0, -23.4, 2.4]].forEach(([fx, fy, fr]) => {
          ctx.beginPath(); ctx.arc(fx, fy, fr * (0.7 + 0.4 * fa), 0, Math.PI * 2); ctx.fill();
        });
        ctx.restore();
      }

      ctx.restore();
    }

    function drawPlayerCore(ctx, originX, originY, t, isShadow) {
      const dir = rig.dir;
      const s = rig.sideSign;
      const phase = rig.stridePhase;
      const mb = rig.moveBlend;
      const bodyY = -rig.bodyBob;
      const headOffset = -(rig.headLagY - rig.bodyBob) * 0.65;
      const tapSin = rig.tapTimer > 0 ? Math.sin((1 - rig.tapTimer / 0.34) * Math.PI) : 0;
      const tapDip = tapSin * 11;

      // 待机绝对沉稳无左右抖动（严寒已通过帽檐/肩头结霜、呼出白气与屏幕霜花反馈，取消高频左右震颤！）
      const idleRub = 0;
      const shiverX = 0;

      // ---- Layer A: 后置物理飘带（正面朝向时围巾/红绳在身后） ----
      if (dir === 'front') {
        drawChainRibbon(ctx, rig.ropeChainA, originX, originY, 2.0, SCARF, true);
        drawChainRibbon(ctx, rig.ropeChainB, originX, originY, 1.6, SCARF_LIGHT, true);
      }

      // ---- Layer B: 真实踏地交替步态（58% 稳踏地面撑地 + 42% 低弧前跨，彻底消除两脚绕中心转圈感！） ----
      const sampleFootGait = (ph) => {
        const u = (((ph / (Math.PI * 2)) % 1) + 1) % 1;
        if (u < 0.58) {
          // 支撑相：脚底平贴雪面匀速后移撑地，零抬起、零翻转
          const p = u / 0.58;
          return { stride: 1 - 2 * p, lift: 0, swing: 0 };
        }
        // 摆动相：轻快低弧前跨一步，脚尖微扬
        const su = (u - 0.58) / 0.42;
        const ease = su * su * (3 - 2 * su);
        const arc = Math.sin(su * Math.PI);
        return { stride: -1 + 2 * ease, lift: arc, swing: arc };
      };

      const strideGain = 1 + rig.sprintBlend * 0.22;
      if (dir === 'side') {
        const farG = sampleFootGait(phase + Math.PI);
        const nearG = sampleFootGait(phase);
        const strideSpan = 6.0 * strideGain * mb;
        const liftSpan = 2.8 * strideGain * mb;
        const farX = s * (farG.stride * strideSpan - 1.2);
        const nearX = s * (nearG.stride * strideSpan + 1.6);
        const farY = -1.5 - farG.lift * liftSpan;
        const nearY = 0.7 - nearG.lift * liftSpan;
        drawBoot(ctx, farX, farY, -s * farG.swing * 0.13 * mb, s, true, 1.0);
        drawBoot(ctx, nearX, nearY, -s * nearG.swing * 0.13 * mb, s, false, 1.0);
      } else {
        // 正面/背面：左右靴稳稳交替垂直轻抬迈步（无圆周 cos/sin 绕圈！）
        const leftG = sampleFootGait(phase);
        const rightG = sampleFootGait(phase + Math.PI);
        const liftSpan = 3.2 * strideGain * mb;
        const leftY = -leftG.lift * liftSpan;
        const rightY = -rightG.lift * liftSpan;
        const leftSy = 1 - leftG.lift * 0.14 * mb;
        const rightSy = 1 - rightG.lift * 0.14 * mb;
        drawBoot(ctx, -6.8, leftY, -leftG.swing * 0.06 * mb, 1, dir === 'back', leftSy);
        drawBoot(ctx, 6.8, rightY, rightG.swing * 0.06 * mb, -1, dir === 'back', rightSy);
      }

      // ---- Layer C: 躯干、手臂、索拨棍、提灯与大头（围绕腰部前倾） ----
      ctx.save();
      ctx.translate(shiverX, -24);
      ctx.rotate(rig.leanAngle);
      ctx.translate(0, 24);

      const armSwing = Math.sin(phase) * 5.6 * strideGain * mb;

      if (dir === 'front') {
        // 右后方索拨棍
        drawStick(ctx, 20, bodyY - 73 + tapDip * 0.7, 13, bodyY - 2 + tapDip * 0.9);

        // 左臂（提灯） & 右臂（扶索拨棍）
        ctx.fillStyle = COAT;
        ctx.beginPath(); ctx.ellipse(-16.5 + idleRub * 0.6, bodyY - 28 + armSwing * 0.3, 5.4, 8.2, 0.34, 0, Math.PI * 2); ctx.fill();
        stroke(ctx, INK, 2.2);
        ctx.beginPath(); ctx.ellipse(16.5 - idleRub * 0.6, bodyY - 29 - armSwing * 0.3 + tapDip * 0.35, 5.4, 8.2, -0.34, 0, Math.PI * 2); ctx.fill();
        stroke(ctx, INK, 2.2);

        // 胖鼓鼓棉袄主体
        ctx.fillStyle = COAT;
        ctx.beginPath();
        ctx.moveTo(-13.5, bodyY - 40);
        ctx.quadraticCurveTo(-19.5, bodyY - 21, -16.2, bodyY - 9);
        ctx.quadraticCurveTo(0, bodyY - 4, 16.2, bodyY - 9);
        ctx.quadraticCurveTo(19.5, bodyY - 21, 13.5, bodyY - 40);
        ctx.closePath();
        ctx.fill();
        if (!isShadow) {
          ctx.save(); ctx.clip();
          ctx.fillStyle = COAT_DARK;
          ctx.fillRect(3, bodyY - 42, 20, 44);
          ctx.restore();
        }
        stroke(ctx, INK, 2.3);

        // 羔羊毛厚滚边与中襟盘扣
        ctx.fillStyle = FUR;
        ctx.beginPath(); ctx.roundRect(-16.8, bodyY - 12.5, 33.6, 5.8, 3); ctx.fill();
        stroke(ctx, INK, 2.0);
        if (!isShadow) {
          ctx.beginPath(); ctx.roundRect(-2.4, bodyY - 38, 4.8, 26, 2); ctx.fill();
          stroke(ctx, INK, 1.5);
          [bodyY - 31, bodyY - 24, bodyY - 17].forEach(by => {
            ctx.fillStyle = SCARF;
            ctx.beginPath(); ctx.arc(0, by, 1.6, 0, Math.PI * 2); ctx.fill();
          });
        }

        // 红毛线手套 + 物理摆动提灯
        const lhX = -20.5 + idleRub;
        const lhY = bodyY - 22 + armSwing * 0.35;
        drawLantern(ctx, lhX, lhY + 2, rig.lanternAngle, isShadow);
        ctx.fillStyle = SCARF;
        ctx.beginPath(); ctx.arc(lhX, lhY, 4.2, 0, Math.PI * 2); ctx.fill(); stroke(ctx, INK, 1.9);
        ctx.beginPath(); ctx.arc(19.5 - idleRub, bodyY - 23 - armSwing * 0.35 + tapDip * 0.45, 4.2, 0, Math.PI * 2); ctx.fill(); stroke(ctx, INK, 1.9);

        // 围巾领圈 + 胸前飘带
        ctx.fillStyle = SCARF;
        ctx.beginPath(); ctx.ellipse(0, bodyY - 41, 14.8, 5.8, 0, 0, Math.PI * 2); ctx.fill();
        stroke(ctx, INK, 2.1);
        drawChainRibbon(ctx, rig.scarfChain, originX, originY, 5.2, SCARF_LIGHT, false);

        // 大 Q 头
        drawHeadAndHat(ctx, 0, bodyY - 56 + headOffset, 'front', s, rig.blinkProg, rig.headTilt, isShadow);

      } else if (dir === 'back') {
        // 背面：左侧握索拨棍，右侧提灯
        drawStick(ctx, -19, bodyY - 73 + tapDip * 0.7, -13, bodyY - 2 + tapDip * 0.9);
        drawChainRibbon(ctx, rig.ropeChainA, originX, originY, 2.0, SCARF, true);
        drawChainRibbon(ctx, rig.ropeChainB, originX, originY, 1.6, SCARF_LIGHT, true);

        const rhX = 20.5, rhY = bodyY - 22 - armSwing * 0.35;
        drawLantern(ctx, rhX, rhY + 2, rig.lanternAngle, isShadow);

        // 双臂
        ctx.fillStyle = COAT;
        ctx.beginPath(); ctx.ellipse(-16.5, bodyY - 29 + armSwing * 0.3 + tapDip * 0.35, 5.4, 8.2, 0.34, 0, Math.PI * 2); ctx.fill(); stroke(ctx, INK, 2.2);
        ctx.beginPath(); ctx.ellipse(16.5, bodyY - 28 - armSwing * 0.3, 5.4, 8.2, -0.34, 0, Math.PI * 2); ctx.fill(); stroke(ctx, INK, 2.2);

        // 棉袄背面（背心暖拼接 + 厚毛下摆）
        ctx.fillStyle = COAT;
        ctx.beginPath();
        ctx.moveTo(-13.5, bodyY - 40);
        ctx.quadraticCurveTo(-19.5, bodyY - 21, -16.2, bodyY - 9);
        ctx.quadraticCurveTo(0, bodyY - 4, 16.2, bodyY - 9);
        ctx.quadraticCurveTo(19.5, bodyY - 21, 13.5, bodyY - 40);
        ctx.closePath();
        ctx.fill();
        if (!isShadow) {
          ctx.save(); ctx.clip();
          ctx.fillStyle = COAT_DARK;
          ctx.fillRect(4, bodyY - 42, 20, 44);
          // 背面小斜背布包增加可爱辨识度
          ctx.strokeStyle = '#c98e54';
          ctx.lineWidth = 3.2;
          ctx.beginPath(); ctx.moveTo(-12, bodyY - 40); ctx.lineTo(13, bodyY - 14); ctx.stroke();
          ctx.restore();
        }
        stroke(ctx, INK, 2.3);

        ctx.fillStyle = FUR;
        ctx.beginPath(); ctx.roundRect(-16.8, bodyY - 12.5, 33.6, 5.8, 3); ctx.fill();
        stroke(ctx, INK, 2.0);

        // 手套
        ctx.fillStyle = SCARF;
        ctx.beginPath(); ctx.arc(-19.5, bodyY - 23 + armSwing * 0.35 + tapDip * 0.45, 4.2, 0, Math.PI * 2); ctx.fill(); stroke(ctx, INK, 1.9);
        ctx.beginPath(); ctx.arc(rhX, rhY, 4.2, 0, Math.PI * 2); ctx.fill(); stroke(ctx, INK, 1.9);

        // 后领围巾 + 背后飘扬的长围巾尾！
        ctx.fillStyle = SCARF;
        ctx.beginPath(); ctx.ellipse(0, bodyY - 41, 14.5, 5.6, 0, 0, Math.PI * 2); ctx.fill();
        stroke(ctx, INK, 2.1);

        drawHeadAndHat(ctx, 0, bodyY - 56 + headOffset, 'back', s, rig.blinkProg, rig.headTilt, isShadow);
        // 背面时围巾尾画在最前，迎风摇曳清晰可见
        drawChainRibbon(ctx, rig.scarfChain, originX, originY, 5.4, SCARF_LIGHT, false);

      } else {
        // 3/4 侧面：前伸提灯 -> 自然垂弧围巾 -> 带门襟盘扣棉袄 -> 手套实握索拨棍与垂晃铜钱
        const fwdHandX = s * 18.5 + s * armSwing * 0.58;
        const fwdHandY = bodyY - 24.5 - Math.abs(armSwing) * 0.16;

        // 1) 远侧手臂 + 前伸摇曳的琥珀提灯（完整露出在身前）
        ctx.fillStyle = COAT_DARK;
        ctx.beginPath();
        ctx.ellipse(s * 12.5 + s * armSwing * 0.35, bodyY - 28.5, 5.0, 8.2, -s * (0.58 + armSwing * 0.04), 0, Math.PI * 2);
        ctx.fill();
        stroke(ctx, INK, 2.1);
        drawLantern(ctx, fwdHandX, fwdHandY + 1, rig.lanternAngle, isShadow);
        ctx.fillStyle = SCARF_DARK;
        ctx.beginPath(); ctx.arc(fwdHandX, fwdHandY, 3.9, 0, Math.PI * 2); ctx.fill(); stroke(ctx, INK, 1.8);

        // 2) 背后自然垂荡的围巾布带
        drawChainRibbon(ctx, rig.scarfChain, originX, originY, 6.2, SCARF_LIGHT, false);

        // 3) 3/4 侧面挺拔棉袄躯干（背部舒展挺直，消除驼背佝偻感）
        ctx.fillStyle = COAT;
        ctx.beginPath();
        ctx.moveTo(-s * 9.8, bodyY - 40);
        ctx.quadraticCurveTo(-s * 12.6, bodyY - 23, -s * 12.8, bodyY - 9);
        ctx.quadraticCurveTo(0, bodyY - 4.5, s * 14.4, bodyY - 9);
        ctx.quadraticCurveTo(s * 15.6, bodyY - 22, s * 10.8, bodyY - 40);
        ctx.closePath();
        ctx.fill();
        if (!isShadow) {
          ctx.save(); ctx.clip();
          // 背侧冷暗面 + 前襟柔亮面
          ctx.fillStyle = COAT_DARK;
          ctx.fillRect(s > 0 ? -18 : 3, bodyY - 42, 15, 44);
          ctx.fillStyle = COAT_LIGHT;
          ctx.fillRect(s > 0 ? 5 : -18, bodyY - 42, 13, 44);
          // 3/4 前襟羊羔绒竖边 + 3 粒红盘扣
          ctx.fillStyle = FUR;
          ctx.beginPath();
          ctx.roundRect(s > 0 ? 7.2 : -11.4, bodyY - 38, 4.2, 27, 2);
          ctx.fill();
          stroke(ctx, INK, 1.4);
          [bodyY - 31, bodyY - 24, bodyY - 17].forEach(by => {
            ctx.fillStyle = SCARF;
            ctx.beginPath(); ctx.arc(s * 9.3, by, 1.5, 0, Math.PI * 2); ctx.fill();
          });
          ctx.restore();
        }
        stroke(ctx, INK, 2.3);

        // 厚羊羔绒下摆
        ctx.fillStyle = FUR;
        ctx.beginPath(); ctx.roundRect(-14.2, bodyY - 12.5, 28.4, 5.8, 3); ctx.fill();
        stroke(ctx, INK, 2.0);

        // 4) 围巾圆领
        ctx.fillStyle = SCARF;
        ctx.beginPath(); ctx.ellipse(s * 1.2, bodyY - 40.5, 13.4, 5.5, 0, 0, Math.PI * 2); ctx.fill();
        stroke(ctx, INK, 2.1);

        // 5) 3/4 侧脸与毛耳雷锋帽
        drawHeadAndHat(ctx, s * 1.4, bodyY - 55.5 + headOffset, 'side', s, rig.blinkProg, rig.headTilt, isShadow);

        // 6) 近侧手臂与手套牢牢握住索拨棍（棍身穿过手心，敲棍与迈步同步联动！）
        const nearHandX = -s * 4.5 - s * armSwing * 0.52;
        const nearHandY = bodyY - 21.5 + tapDip * 0.42;
        const shoulderX = -s * 4.2;
        const shoulderY = bodyY - 34.5;
        const armAngle = Math.atan2(nearHandY - shoulderY, nearHandX - shoulderX) - Math.PI * 0.5;

        // 先画袖臂 -> 再画穿过手心的索拨棍与双红绳铜钱 -> 最后画红毛手套扣在棍上！
        ctx.save();
        ctx.translate((shoulderX + nearHandX) * 0.5, (shoulderY + nearHandY) * 0.5);
        ctx.rotate(armAngle);
        ctx.fillStyle = COAT;
        ctx.beginPath(); ctx.ellipse(0, 0, 5.2, 8.4, 0, 0, Math.PI * 2); ctx.fill();
        stroke(ctx, INK, 2.2);
        ctx.restore();

        const stickTilt = -s * (0.20 + armSwing * 0.016 - tapDip * 0.012);
        const topDist = 48;
        const botDist = 20;
        const stickTopX = nearHandX + Math.sin(stickTilt) * topDist;
        const stickTopY = nearHandY - Math.cos(stickTilt) * topDist;
        const stickBotX = nearHandX - Math.sin(stickTilt) * botDist;
        const stickBotY = nearHandY + Math.cos(stickTilt) * botDist;
        drawStick(ctx, stickTopX, stickTopY, stickBotX, stickBotY);
        drawChainRibbon(ctx, rig.ropeChainA, originX, originY, 1.9, SCARF, true);
        drawChainRibbon(ctx, rig.ropeChainB, originX, originY, 1.5, SCARF_LIGHT, true);

        // 握紧棍身的红毛手套（盖在棍身最前层，真实握持！）
        ctx.fillStyle = SCARF;
        ctx.beginPath(); ctx.arc(nearHandX, nearHandY, 4.3, 0, Math.PI * 2); ctx.fill();
        stroke(ctx, INK, 1.9);
      }

      // 严寒肩头与围巾微霜落雪
      if (!isShadow && rig.chill > 0.32) {
        const sf = clamp((rig.chill - 0.32) / 0.68, 0, 1);
        ctx.save();
        ctx.globalAlpha = sf * 0.78;
        ctx.fillStyle = '#eff8ff';
        ctx.beginPath(); ctx.ellipse(-9, bodyY - 37.5, 5.2, 2.2, -0.22, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(9, bodyY - 37.5, 5.2, 2.2, 0.22, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      ctx.restore();
    }

    // 支持真实深雪没靴/没膝裁剪（snowSubmergePx: 0=硬雪/冰面, 6~15=深雪没过靴筒小腿！）
    rig.draw = function (ctx, p, t, snowSubmergePx = 0) {
      ctx.save();
      ctx.translate(p.x, p.y);
      if (snowSubmergePx > 1.2) {
        const sub = Math.min(15, snowSubmergePx);
        // 向下微沉模拟踩进松软深雪，并精准裁切掉被积雪掩埋的脚底与靴筒下半截
        ctx.save();
        ctx.beginPath();
        ctx.rect(-72, -125, 144, 125 - sub * 0.72);
        ctx.clip();
        ctx.translate(0, sub * 0.45);
        drawPlayerCore(ctx, p.x, p.y, t, false);
        ctx.restore();

        // 脚踝/膝周被挤起的一圈柔和积雪围领，与地面雪层无缝衔接！
        const w = 13 + sub * 0.55;
        ctx.fillStyle = '#ddebf8';
        ctx.beginPath();
        ctx.ellipse(0, -sub * 0.55 + 2.5, w + 2.5, 5.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fffdf8';
        ctx.beginPath();
        ctx.ellipse(0, -sub * 0.55, w, 4.4, 0, Math.PI * 0.92, Math.PI * 2.08);
        ctx.fill();
        ctx.strokeStyle = 'rgba(134, 168, 206, 0.72)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(0, -sub * 0.55 + 1.2, w, 4.0, 0, 0.12, Math.PI - 0.12);
        ctx.stroke();
      } else {
        drawPlayerCore(ctx, p.x, p.y, t, false);
      }
      ctx.restore();
    };

    rig.renderShadow = function (p, t, rgbStr) {
      const sb = rig.shadowBuf;
      sb.ctx.clearRect(0, 0, sb.w, sb.h);
      sb.ctx.save();
      sb.ctx.translate(sb.anchorX, sb.anchorY);
      drawPlayerCore(sb.ctx, p.x, p.y, t, true);
      sb.ctx.restore();
      tintShadowBuffer(sb, rgbStr);
      return sb;
    };

    return rig;
  }

  // ==================================================================
  // 2. 小土狗「大黄」三向分层动态骨骼（正/背/侧 + 四腿雪跃 + 卷尾狂摇 + 嗅探刨雪）
  // ==================================================================
  function createDogRig(dog) {
    const shadowBuf = createShadowBuffer(116, 102, 58, 86);

    const rig = {
      dir: 'side',           // 'front' | 'back' | 'side'
      sideSign: 1,           // +1 面朝右, -1 面朝左
      gaitPhase: 0,
      moveBlend: 0,
      sniffBlend: 0,         // 0=抬头, 1=压低嗅探刨雪
      digPhase: 0,
      tailPhase: 0,
      earLag: 0,
      earLagVel: 0,
      blinkTimer: 3.1,
      blinkProg: 0,
      barkPulse: 0,
      shadowBuf
    };

    rig.triggerBark = function () {
      rig.barkPulse = 0.28;
    };

    rig.update = function (dt, t, d, env) {
      const spd = Math.hypot(d.vx, d.vy);
      const targetMove = clamp(spd / 130, 0, 1);
      rig.moveBlend = lerp(rig.moveBlend, targetMove, Math.min(1, dt * 10));

      const isDigging = !!env.isDigging;
      rig.sniffBlend = lerp(rig.sniffBlend, isDigging ? 1 : 0, Math.min(1, dt * 8));

      // 三向朝向（嗅探刨雪时强制转向宝点呈现可爱侧姿）
      if (isDigging && env.targetX !== undefined) {
        rig.dir = 'side';
        rig.sideSign = env.targetX >= d.x ? 1 : -1;
      } else if (spd > 14) {
        const ax = Math.abs(d.vx);
        const ay = Math.abs(d.vy);
        if (ax > 8) rig.sideSign = d.vx > 0 ? 1 : -1;
        const bias = rig.dir === 'side' ? 0.72 : 1.15;
        if (ax > ay * bias) {
          rig.dir = 'side';
        } else {
          rig.dir = d.vy < 0 ? 'back' : 'front';
        }
      }

      // 跑动步伐相位 + 刨雪相位 + 卷尾高频摇摆
      if (spd > 8) {
        rig.gaitPhase += (spd * 0.082) * dt;
      } else {
        const rest = Math.round(rig.gaitPhase / Math.PI) * Math.PI;
        rig.gaitPhase = lerp(rig.gaitPhase, rest, Math.min(1, dt * 7));
      }

      if (rig.sniffBlend > 0.15) {
        rig.digPhase += dt * 17.5;
      }
      const tailFreq = isDigging ? 15.5 : (spd > 16 ? 10.5 : 5.8);
      rig.tailPhase += dt * tailFreq;

      // 耳朵弹性跟随弹跳
      const hopVal = Math.abs(Math.sin(rig.gaitPhase)) * 5.2 * rig.moveBlend;
      const earForce = (hopVal - rig.earLag) * 120 - rig.earLagVel * 14;
      rig.earLagVel += earForce * dt;
      rig.earLag += rig.earLagVel * dt;

      if (rig.barkPulse > 0) rig.barkPulse = Math.max(0, rig.barkPulse - dt);

      rig.blinkTimer -= dt;
      if (rig.blinkTimer <= 0) {
        rig.blinkProg += dt * 8.0;
        if (rig.blinkProg >= 1) {
          rig.blinkProg = 0;
          rig.blinkTimer = 2.8 + Math.cos(t * 5.1) * 1.1 + 1.0;
        }
      }
    };

    function drawDogLeg(ctx, x, y, angle, isFar) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = isFar ? '#c4722c' : '#e0893a';
      ctx.beginPath();
      ctx.roundRect(-2.8, 0, 5.6, 11.5, 2.8);
      ctx.fill();
      stroke(ctx, INK, 1.8);
      // 奶油小爪尖
      ctx.fillStyle = isFar ? '#ebd8b8' : '#fff2db';
      ctx.beginPath();
      ctx.ellipse(0.4, 10.6, 3.2, 2.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawDogTail(ctx, tx, ty, wagAngle) {
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(wagAngle);
      ctx.fillStyle = '#ef9c47';
      ctx.beginPath(); ctx.arc(0, -4.5, 6.4, 0, Math.PI * 2); ctx.fill();
      stroke(ctx, INK, 2.0);
      ctx.fillStyle = '#fff2db';
      ctx.beginPath(); ctx.arc(-1.4, -5.8, 3.1, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    function drawDogCore(ctx, t, isShadow) {
      const dir = rig.dir;
      const s = rig.sideSign;
      const gp = rig.gaitPhase;
      const mb = rig.moveBlend;
      const sb = rig.sniffBlend;
      const wagAmp = sb > 0.3 ? 0.44 : (mb > 0.2 ? 0.28 : 0.18);
      const wag = Math.sin(rig.tailPhase) * wagAmp;
      const hopY = -Math.abs(Math.sin(gp)) * 5.2 * mb - (rig.barkPulse > 0 ? Math.sin(rig.barkPulse / 0.28 * Math.PI) * 3.5 : 0);
      const earBob = -(rig.earLag - Math.abs(Math.sin(gp)) * 5.2 * mb) * 0.45;
      const breath = Math.sin(t * 3.2) * 0.7 * (1 - mb);

      if (dir === 'side') {
        ctx.save();
        ctx.scale(s, 1);

        // 奔跑时的前倾后仰弹性姿态 + 嗅探低头前倾
        const pitch = Math.cos(gp) * 0.10 * mb + sb * 0.22;
        ctx.translate(0, hopY + breath);
        ctx.rotate(pitch);

        // 1) 远侧前后腿
        const backSwing = Math.sin(gp + Math.PI) * 0.58 * mb;
        const frontSwingFar = sb > 0.25
          ? (-0.55 + Math.sin(rig.digPhase) * 0.55) * sb
          : Math.sin(gp + 0.35) * 0.58 * mb;
        drawDogLeg(ctx, -9.5, -10.5, backSwing, true);
        drawDogLeg(ctx, 8.2, -10.5, frontSwingFar, true);

        // 2) 蓬松卷尾
        drawDogTail(ctx, -16.5, -18.5, wag - 0.15);

        // 3) 圆滚滚柴犬身体 + 奶油肚皮
        ctx.fillStyle = '#f29f4a';
        ctx.beginPath(); ctx.ellipse(-1, -15.5, 15.5, 9.6, -0.05, 0, Math.PI * 2); ctx.fill();
        stroke(ctx, INK, 2.2);
        if (!isShadow) {
          ctx.fillStyle = '#fff2db';
          ctx.beginPath(); ctx.ellipse(2.5, -11.4, 9.8, 4.8, -0.08, 0, Math.PI * 2); ctx.fill();
        }

        // 4) 近侧前后腿（刨雪时近侧前爪与远侧交替高频拨雪！）
        const nearBackSwing = Math.sin(gp + Math.PI + 0.4) * 0.58 * mb;
        const nearFrontSwing = sb > 0.25
          ? (-0.55 + Math.sin(rig.digPhase + Math.PI) * 0.55) * sb
          : Math.sin(gp) * 0.58 * mb;
        drawDogLeg(ctx, -6.5, -10.0, nearBackSwing, false);
        drawDogLeg(ctx, 10.6, -10.0, nearFrontSwing, false);

        // 5) 红布小围脖
        ctx.fillStyle = SCARF;
        ctx.beginPath(); ctx.ellipse(10.8, -18.5, 5.2, 7.6, 0.35, 0, Math.PI * 2); ctx.fill();
        stroke(ctx, INK, 2.0);

        // 6) 软萌大圆头（嗅探时压低低头，轻汪时微仰张嘴）
        ctx.save();
        ctx.translate(14.2 + sb * 3.0, -24.5 + sb * 8.5 - (rig.barkPulse > 0 ? 1.8 : 0));
        ctx.rotate(sb * 0.42 - (rig.barkPulse > 0 ? 0.16 : 0));

        // 远侧尖耳
        ctx.fillStyle = '#d98434';
        ctx.beginPath(); ctx.moveTo(1.5, -8.5); ctx.lineTo(6.2, -16.2 + earBob); ctx.lineTo(8.5, -6.5); ctx.closePath(); ctx.fill();
        stroke(ctx, INK, 2.0);

        // 圆脑袋
        ctx.fillStyle = '#f6a550';
        ctx.beginPath(); ctx.arc(0, 0, 10.4, 0, Math.PI * 2); ctx.fill();
        stroke(ctx, INK, 2.2);

        // 近侧尖耳
        ctx.fillStyle = '#e58e3c';
        ctx.beginPath(); ctx.moveTo(-7.8, -6.2); ctx.lineTo(-4.8, -16.8 + earBob); ctx.lineTo(1.0, -9.2); ctx.closePath(); ctx.fill();
        stroke(ctx, INK, 2.0);

        if (!isShadow) {
          // 奶油脸腮与小鼻头
          ctx.fillStyle = '#fff3dc';
          ctx.beginPath(); ctx.ellipse(3.4, 3.2, 7.2, 5.0, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(244, 124, 114, 0.48)';
          ctx.beginPath(); ctx.arc(0.5, 3.2, 2.0, 0, Math.PI * 2); ctx.fill();
          // 眼睛与眉心豆点
          if (rig.blinkProg > 0.25 && rig.blinkProg < 0.78) {
            ctx.beginPath(); ctx.moveTo(1.5, -1.2); ctx.lineTo(5.0, -1.2); stroke(ctx, INK, 1.5);
          } else {
            ctx.fillStyle = INK;
            ctx.beginPath(); ctx.arc(3.2, -1.3, 1.5, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#fff';
            ctx.beginPath(); ctx.arc(2.7, -1.8, 0.55, 0, Math.PI * 2); ctx.fill();
          }
          ctx.fillStyle = '#fff3dc';
          ctx.beginPath(); ctx.arc(2.4, -4.4, 1.2, 0, Math.PI * 2); ctx.fill();
          // 黑鼻头 + 轻汪小嘴
          ctx.fillStyle = INK;
          ctx.beginPath(); ctx.ellipse(8.8, 2.0, 2.0, 1.5, 0, 0, Math.PI * 2); ctx.fill();
          if (dog.carryingColor) {
            // 大黄涉险叼回的发光稀世珍宝（稳稳叼在嘴里伴随柔光！）
            const cg = ctx.createRadialGradient(10.5, 4.6, 1, 10.5, 4.6, 12);
            cg.addColorStop(0, dog.carryingHi || 'rgba(210, 255, 240, 0.85)');
            cg.addColorStop(1, 'rgba(180, 248, 232, 0)');
            ctx.fillStyle = cg;
            ctx.beginPath(); ctx.arc(10.5, 4.6, 12, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = dog.carryingColor;
            ctx.beginPath();
            ctx.moveTo(10.5, 0.2); ctx.lineTo(14.5, 3.8); ctx.lineTo(12.2, 8.2); ctx.lineTo(8.0, 7.6); ctx.lineTo(6.8, 3.4);
            ctx.closePath(); ctx.fill(); stroke(ctx, INK, 1.5);
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.arc(9.8, 3.2, 1.3, 0, Math.PI * 2); ctx.fill();
          } else if (rig.barkPulse > 0) {
            ctx.fillStyle = '#e06c6c';
            ctx.beginPath(); ctx.ellipse(6.5, 5.2, 2.2, 1.8, 0, 0, Math.PI * 2); ctx.fill();
            stroke(ctx, INK, 1.2);
          }
        }
        ctx.restore();
        ctx.restore();

      } else if (dir === 'front') {
        ctx.save();
        ctx.translate(0, hopY + breath);

        // 背后微露的摇摆卷尾
        drawDogTail(ctx, 5.5, -24.5, wag * 1.15);

        // 交替迈步的 4 条萌短腿
        const lLift = Math.max(0, Math.sin(gp)) * 5.0 * mb;
        const rLift = Math.max(0, Math.sin(gp + Math.PI)) * 5.0 * mb;
        drawDogLeg(ctx, -7.2, -10.5 - rLift * 0.5, -0.08 * mb, true);
        drawDogLeg(ctx, 7.2, -10.5 - lLift * 0.5, 0.08 * mb, true);

        // 胖墩身体 + 奶油胸毛
        ctx.fillStyle = '#f29f4a';
        ctx.beginPath(); ctx.ellipse(0, -15.5, 11.4, 9.8, 0, 0, Math.PI * 2); ctx.fill();
        stroke(ctx, INK, 2.2);
        if (!isShadow) {
          ctx.fillStyle = '#fff2db';
          ctx.beginPath(); ctx.ellipse(0, -13.2, 7.2, 6.4, 0, 0, Math.PI * 2); ctx.fill();
        }

        drawDogLeg(ctx, -5.2, -9.8 - lLift, -0.1 * mb, false);
        drawDogLeg(ctx, 5.2, -9.8 - rLift, 0.1 * mb, false);

        // 正面红布围脖
        ctx.fillStyle = SCARF;
        ctx.beginPath(); ctx.ellipse(0, -19.5, 9.8, 4.2, 0, 0, Math.PI * 2); ctx.fill();
        stroke(ctx, INK, 1.9);

        // 正面柴犬大圆脸
        ctx.save();
        ctx.translate(0, -27.2);
        // 双立耳
        ctx.fillStyle = '#e58e3c';
        ctx.beginPath(); ctx.moveTo(-9.5, -4.5); ctx.lineTo(-8.2, -15.2 + earBob); ctx.lineTo(-2.5, -8.5); ctx.closePath(); ctx.fill(); stroke(ctx, INK, 2.0);
        ctx.beginPath(); ctx.moveTo(9.5, -4.5); ctx.lineTo(8.2, -15.2 + earBob); ctx.lineTo(2.5, -8.5); ctx.closePath(); ctx.fill(); stroke(ctx, INK, 2.0);
        // 圆头
        ctx.fillStyle = '#f6a550';
        ctx.beginPath(); ctx.arc(0, 0, 10.6, 0, Math.PI * 2); ctx.fill();
        stroke(ctx, INK, 2.2);

        if (!isShadow) {
          ctx.fillStyle = '#fff3dc';
          ctx.beginPath(); ctx.ellipse(0, 3.6, 7.4, 5.2, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(244, 124, 114, 0.46)';
          ctx.beginPath(); ctx.arc(-6.0, 3.2, 2.0, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(6.0, 3.2, 2.0, 0, Math.PI * 2); ctx.fill();
          if (rig.blinkProg > 0.25 && rig.blinkProg < 0.78) {
            ctx.beginPath();
            ctx.moveTo(-5.2, -1.0); ctx.lineTo(-2.2, -1.0);
            ctx.moveTo(2.2, -1.0); ctx.lineTo(5.2, -1.0);
            stroke(ctx, INK, 1.5);
          } else {
            ctx.fillStyle = INK;
            ctx.beginPath(); ctx.arc(-3.8, -1.2, 1.5, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.arc(3.8, -1.2, 1.5, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#fff';
            ctx.beginPath(); ctx.arc(-4.3, -1.7, 0.55, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.arc(3.3, -1.7, 0.55, 0, Math.PI * 2); ctx.fill();
          }
          ctx.fillStyle = '#fff3dc';
          ctx.beginPath(); ctx.arc(-3.8, -4.4, 1.2, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(3.8, -4.4, 1.2, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = INK;
          ctx.beginPath(); ctx.ellipse(0, 2.4, 2.2, 1.6, 0, 0, Math.PI * 2); ctx.fill();
          if (dog.carryingColor) {
            const cg = ctx.createRadialGradient(0, 6.2, 1, 0, 6.2, 11);
            cg.addColorStop(0, dog.carryingHi || 'rgba(210, 255, 240, 0.85)');
            cg.addColorStop(1, 'rgba(180, 248, 232, 0)');
            ctx.fillStyle = cg;
            ctx.beginPath(); ctx.arc(0, 6.2, 11, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = dog.carryingColor;
            ctx.beginPath(); ctx.ellipse(0, 6.0, 4.4, 3.4, 0, 0, Math.PI * 2); ctx.fill(); stroke(ctx, INK, 1.5);
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.arc(-1.2, 5.0, 1.1, 0, Math.PI * 2); ctx.fill();
          }
        }
        ctx.restore();
        ctx.restore();

      } else {
        // 背面朝上跑：圆屁股 + 正中央高频摇摆的大卷尾巴！
        ctx.save();
        ctx.translate(0, hopY + breath);

        const lLift = Math.max(0, Math.sin(gp)) * 5.0 * mb;
        const rLift = Math.max(0, Math.sin(gp + Math.PI)) * 5.0 * mb;
        drawDogLeg(ctx, -6.5, -10.5 - rLift, -0.06 * mb, true);
        drawDogLeg(ctx, 6.5, -10.5 - lLift, 0.06 * mb, true);

        // 背面大头与双耳先画在躯干后方
        ctx.save();
        ctx.translate(0, -26.5);
        ctx.fillStyle = '#e58e3c';
        ctx.beginPath(); ctx.moveTo(-9.2, -4.0); ctx.lineTo(-8.0, -14.8 + earBob); ctx.lineTo(-2.4, -8.2); ctx.closePath(); ctx.fill(); stroke(ctx, INK, 2.0);
        ctx.beginPath(); ctx.moveTo(9.2, -4.0); ctx.lineTo(8.0, -14.8 + earBob); ctx.lineTo(2.4, -8.2); ctx.closePath(); ctx.fill(); stroke(ctx, INK, 2.0);
        ctx.fillStyle = '#f29f4a';
        ctx.beginPath(); ctx.arc(0, 0, 10.2, 0, Math.PI * 2); ctx.fill();
        stroke(ctx, INK, 2.2);
        ctx.restore();

        // 红围脖背沿
        ctx.fillStyle = SCARF;
        ctx.beginPath(); ctx.ellipse(0, -20.2, 9.6, 3.8, 0, 0, Math.PI * 2); ctx.fill();
        stroke(ctx, INK, 1.9);

        // 圆滚滚毛屁股 + 后腿
        ctx.fillStyle = '#f29f4a';
        ctx.beginPath(); ctx.ellipse(0, -14.8, 11.8, 9.8, 0, 0, Math.PI * 2); ctx.fill();
        stroke(ctx, INK, 2.2);
        drawDogLeg(ctx, -5.0, -9.6 - lLift, -0.08 * mb, false);
        drawDogLeg(ctx, 5.0, -9.6 - rLift, 0.08 * mb, false);

        // 最显眼的摇摆大卷尾
        drawDogTail(ctx, 0, -14.8, wag * 1.35);
        ctx.restore();
      }
    }

    rig.draw = function (ctx, d, t) {
      ctx.save();
      ctx.translate(d.x, d.y);
      drawDogCore(ctx, t, false);
      ctx.restore();
    };

    rig.renderShadow = function (d, t, rgbStr) {
      const sb = rig.shadowBuf;
      sb.ctx.clearRect(0, 0, sb.w, sb.h);
      sb.ctx.save();
      sb.ctx.translate(sb.anchorX, sb.anchorY);
      drawDogCore(sb.ctx, t, true);
      sb.ctx.restore();
      tintShadowBuffer(sb, rgbStr);
      return sb;
    };

    return rig;
  }

  // 生成三向图鉴预览（供检视台直接展示正/侧/背三向画风）
  function buildActorGalleryPreviews() {
    const previews = [];
    const mockP = { x: 80, y: 122, vx: 0, vy: 0 };
    const pRig = createPlayerRig(mockP);
    const pViews = [
      { name: '主角 · 正面', dir: 'front', sideSign: 1, phase: 0.7 },
      { name: '主角 · 3/4侧面', dir: 'side', sideSign: 1, phase: 1.0 },
      { name: '主角 · 背面', dir: 'back', sideSign: 1, phase: 0.5 }
    ];
    pViews.forEach(v => {
      const c = document.createElement('canvas');
      c.width = 160; c.height = 160;
      const g = c.getContext('2d');
      pRig.dir = v.dir;
      pRig.sideSign = v.sideSign;
      pRig.stridePhase = v.phase;
      pRig.moveBlend = 0.85;
      pRig.lanternAngle = -0.18;
      pRig.leanAngle = v.dir === 'side' ? 0.08 : 0;
      pRig.update(0.016, 1.0, { x: 80, y: 128, vx: v.dir === 'side' ? 90 : 0, vy: v.dir === 'back' ? -90 : (v.dir === 'front' ? 90 : 0) }, { sledHeavy: false, windX: -40 });
      for (let k = 0; k < 14; k++) {
        pRig.update(0.02, 1.0 + k * 0.02, { x: 80, y: 128, vx: v.dir === 'side' ? 90 : 0, vy: v.dir === 'back' ? -90 : (v.dir === 'front' ? 90 : 0) }, { sledHeavy: false, windX: -48 });
      }
      g.save();
      g.translate(80, 128);
      g.scale(1.38, 1.38);
      g.translate(-80, -128);
      pRig.draw(g, { x: 80, y: 128 }, 1.2);
      g.restore();
      previews.push({ name: v.name, canvas: c });
    });

    const dRig = createDogRig({ x: 80, y: 112 });
    const dViews = [
      { name: '大黄 · 正面', dir: 'front', sideSign: 1, dig: false },
      { name: '大黄 · 侧身刨雪', dir: 'side', sideSign: 1, dig: true },
      { name: '大黄 · 背面摇尾', dir: 'back', sideSign: 1, dig: false }
    ];
    dViews.forEach(v => {
      const c = document.createElement('canvas');
      c.width = 160; c.height = 160;
      const g = c.getContext('2d');
      dRig.dir = v.dir;
      dRig.sideSign = v.sideSign;
      dRig.gaitPhase = 0.8;
      dRig.moveBlend = v.dig ? 0 : 0.85;
      dRig.sniffBlend = v.dig ? 1.0 : 0;
      dRig.digPhase = 0.9;
      dRig.tailPhase = 0.7;
      g.save();
      g.translate(80, 118);
      g.scale(2.1, 2.1);
      g.translate(-80, -118);
      dRig.draw(g, { x: 80, y: 118 }, 1.2);
      g.restore();
      previews.push({ name: v.name, canvas: c });
    });

    return previews;
  }

  NS.Actors = {
    createPlayerRig,
    createDogRig,
    buildActorGalleryPreviews
  };
})(window.Changbai2D);
