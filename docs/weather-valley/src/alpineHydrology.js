// alpineHydrology.js — v0.9 东侧高寒雪峰、高山天池、飞瀑融雪与宏观地形雨水循环系统
(function (global) {
  'use strict';

  const Art = global.WeatherValley.ArtKit;
  const { clamp, lerp, smoothstep, hash1 } = Art;

  class AlpineHydrology {
    constructor(sim) {
      this.sim = sim;
      this.w = sim.w;
      this.h = sim.h;

      // 1) 高寒雪峰积雪量 & 天池水位（宏观水循环核心蓄水库）
      this.snowpack = 0.60;        // 0.20(初春薄雪) .. 1.0(厚重冰川积雪)
      this.lakeLevel = 0.62;       // 0.22(浅池露岩) .. 1.0(盈满泄瀑)
      this.snowMeltRate = 0;       // 当前融雪产水速率 [0..1]
      this.watershedFlow = 0.45;   // 下泄进入下游山谷溪流的汇水流量 [0..1]
      this.cascadePhase = 0;       // 飞瀑白练积分动画相位

      // 2) 地形抬升爬坡雾气（直观可视化“湿云撞山抬升凝结”）
      this.oroMist = [];
      this.waterfallMist = [];
      this.meltRivulets = [];

      // 3) 盘旋在雪峰上空的 2 只高山金雕
      this.hawks = [
        { x: 3480, y: 165, baseY: 165, vx: 26, phase: 0.4, scale: 1.0 },
        { x: 3860, y: 128, baseY: 128, vx: -22, phase: 2.7, scale: 0.85 },
      ];

      // 4) 预烘焙清透吉卜力手绘雪山石木气象小屋 & 垭口玛尼石堆
      this.hutSprite = this.bakeAlpineHutSprite();
      this.cairnSprite = this.bakeCairnSprite();

      // 5) 飞瀑泄水路径点（自然蜿蜒三级叠瀑，从天池西岸 3228 曲折跌落至林缘 2826 汇入林间暗溪）
      this.cascadePts = [
        { x: 3228, y: 446 },
        { x: 3194, y: 452 },
        { x: 3166, y: 484 },
        { x: 3118, y: 496 },
        { x: 3082, y: 534 },
        { x: 3022, y: 548 },
        { x: 2978, y: 582 },
        { x: 2906, y: 598 },
        { x: 2826, y: 632 },
      ];

      this.reset();
    }

    reset() {
      this.snowpack = 0.60;
      this.lakeLevel = 0.62;
      this.snowMeltRate = 0.12;
      this.watershedFlow = 0.45;
      this.cascadePhase = 0;
      this.oroMist = [];
      this.waterfallMist = [];
      this.sim.alpineLakeSurfaceY = this.getLakeSurfaceY();
    }

    /** 根据当前天池水位计算湖面 Y 坐标（水满 y=439，浅水 y=459） */
    getLakeSurfaceY() {
      return lerp(459, 439, this.lakeLevel);
    }

    /** 每帧更新高寒积雪、融雪、天池水位、地形雾与下泄水循环 */
    update(dt) {
      const sim = this.sim;

      // 1) 积雪增减：地形雪/高空降雪增厚雪线；晴暖天气或太阳移至雪峰烘烤则融雪产水！
      const snowAccum = Math.min(1, sim.alpineSnowHits / 8) * 0.085;
      const peakLocalTemp = sim.getLocalTemperature(3860);
      const meltDrive = smoothstep(0.30, 0.72, peakLocalTemp);
      const actualMelt = meltDrive * smoothstep(0.18, 0.45, this.snowpack) * 0.048;

      this.snowpack = clamp(this.snowpack + (snowAccum - actualMelt) * dt, 0.18, 1.0);
      this.snowMeltRate = clamp(actualMelt / 0.042, 0, 1);

      // 2) 高山天池蓄水：接收地形雨 + 雪峰融水，并向西侧泄瀑汇入下游山谷溪流
      const rainInflow = Math.min(1, sim.alpineRainHits / 10) * 0.10;
      const meltInflow = this.snowMeltRate * 0.068;
      const overflowOut = (0.014 + Math.max(0, this.lakeLevel - 0.36) * 0.042) * dt;

      this.lakeLevel = clamp(this.lakeLevel + (rainInflow + meltInflow) * dt - overflowOut, 0.22, 1.0);
      sim.alpineLakeSurfaceY = this.getLakeSurfaceY();

      // 下游汇水强度（供 EcologyChain 实时注入山谷小溪！）
      const targetFlow = clamp(smoothstep(0.28, 0.92, this.lakeLevel) * 0.85 + this.snowMeltRate * 0.35, 0.05, 1.0);
      this.watershedFlow += (targetFlow - this.watershedFlow) * Math.min(1, dt * 1.8);

      // 飞瀑流水推进
      this.cascadePhase += lerp(18, 62, this.watershedFlow) * dt;

      // 3) 地形抬升云雾粒子（当湿云在西风下攀爬高寒迎风坡时，沿坡升腾轻柔云岚）
      if (sim.orographicIntensity > 0.12 && Math.random() < dt * 10 * sim.orographicIntensity && this.oroMist.length < 34) {
        const mx = 2780 + Math.random() * 1080;
        const my = sim.getGroundY(mx) - 6;
        this.oroMist.push({
          x: mx,
          y: my,
          vx: 28 + Math.max(0, sim.wind * 0.25),
          vy: -28 - Math.random() * 24,
          r: 14 + Math.random() * 18,
          life: 1.8 + Math.random() * 0.9,
          maxLife: 2.7,
        });
      }
      for (let i = this.oroMist.length - 1; i >= 0; i--) {
        const m = this.oroMist[i];
        m.life -= dt;
        if (m.life <= 0) {
          this.oroMist.splice(i, 1);
          continue;
        }
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        m.r += dt * 7;
      }

      // 4) 飞瀑跌水腾起的细碎水雾
      if (this.watershedFlow > 0.20 && Math.random() < dt * 9 * this.watershedFlow && this.waterfallMist.length < 28) {
        const dropSpots = [
          [3184, 464],
          [3122, 504],
          [2990, 566],
          [2855, 622],
        ];
        const sp = dropSpots[Math.floor(Math.random() * dropSpots.length)];
        this.waterfallMist.push({
          x: sp[0] + (Math.random() - 0.5) * 14,
          y: sp[1] + (Math.random() - 0.5) * 8,
          vx: sim.wind * 0.12 - 6 + (Math.random() - 0.5) * 14,
          vy: -14 - Math.random() * 14,
          r: 6 + Math.random() * 7,
          life: 1.0 + Math.random() * 0.6,
          maxLife: 1.6,
        });
      }
      for (let i = this.waterfallMist.length - 1; i >= 0; i--) {
        const wm = this.waterfallMist[i];
        wm.life -= dt;
        if (wm.life <= 0) {
          this.waterfallMist.splice(i, 1);
          continue;
        }
        wm.x += wm.vx * dt;
        wm.y += wm.vy * dt;
        wm.r += dt * 4.5;
      }

      // 5) 更新高山金雕优雅盘旋
      for (let i = 0; i < this.hawks.length; i++) {
        const hk = this.hawks[i];
        hk.x += (hk.vx + sim.wind * 0.08) * dt;
        hk.y = hk.baseY + Math.sin(sim.time * 1.1 + hk.phase) * 18;
        if (hk.x > 4160) hk.vx = -Math.abs(hk.vx);
        if (hk.x < 3050) hk.vx = Math.abs(hk.vx);
      }
    }

    // ==================== 预烘焙清透手绘雪山气象石屋与垭口石堆 ====================

    /** 俯瞰天池的石木气象观测小屋（石基木壁 + 黛蓝陡坡防雪顶 + 暖光小窗） */
    bakeAlpineHutSprite() {
      const W = 120;
      const H = 114;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const ctx = c.getContext('2d');
      const cx = 60;
      const by = 92;
      const ink = 'rgba(72, 56, 46, 0.60)';

      // 贴地岩影
      ctx.fillStyle = 'rgba(44, 62, 78, 0.26)';
      ctx.beginPath();
      ctx.ellipse(cx + 4, by + 2, 32, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 暖石垒砌底座 + 原木山屋墙
      const stoneGrad = ctx.createLinearGradient(cx - 22, by - 14, cx + 22, by + 2);
      stoneGrad.addColorStop(0, '#cfc7ba');
      stoneGrad.addColorStop(1, '#9b9694');
      ctx.fillStyle = stoneGrad;
      ctx.fillRect(cx - 22, by - 12, 44, 14);

      const woodGrad = ctx.createLinearGradient(cx - 21, by - 32, cx + 21, by - 10);
      woodGrad.addColorStop(0, '#c69362');
      woodGrad.addColorStop(0.65, '#a8764b');
      woodGrad.addColorStop(1, '#7e5536');
      ctx.fillStyle = woodGrad;
      ctx.fillRect(cx - 21, by - 30, 42, 19);

      // 屋檐冷紫投影
      ctx.fillStyle = 'rgba(72, 82, 114, 0.25)';
      ctx.fillRect(cx - 21, by - 30, 42, 6);

      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.05;
      ctx.strokeRect(cx - 22, by - 30, 44, 32);

      // 温暖高山暖光窗 & 拱木门
      ctx.fillStyle = '#6c492e';
      ctx.fillRect(cx - 14, by - 18, 9, 19);
      ctx.fillStyle = '#ffe998';
      ctx.fillRect(cx + 2, by - 22, 13, 10);
      ctx.strokeStyle = '#5c4028';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(cx + 2, by - 22, 13, 10);
      ctx.beginPath();
      ctx.moveTo(cx + 8.5, by - 22); ctx.lineTo(cx + 8.5, by - 12);
      ctx.stroke();

      // 陡峭防雪黛青屋顶 + 柔和白雪檐边
      const roofGrad = ctx.createLinearGradient(cx - 28, by - 56, cx + 28, by - 28);
      roofGrad.addColorStop(0, '#6c8ea2');
      roofGrad.addColorStop(0.55, '#4d6d82');
      roofGrad.addColorStop(1, '#364f62');
      ctx.fillStyle = roofGrad;
      ctx.beginPath();
      ctx.moveTo(cx - 29, by - 27);
      ctx.lineTo(cx, by - 56);
      ctx.lineTo(cx + 29, by - 27);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.15;
      ctx.stroke();

      // 屋脊薄雪带
      ctx.fillStyle = 'rgba(248, 252, 255, 0.88)';
      ctx.beginPath();
      ctx.moveTo(cx - 23, by - 33);
      ctx.lineTo(cx, by - 56);
      ctx.lineTo(cx + 16, by - 40);
      ctx.quadraticCurveTo(cx, by - 43, cx - 23, by - 33);
      ctx.closePath();
      ctx.fill();

      // 屋顶风速仪小立柱
      ctx.strokeStyle = '#584438';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx + 12, by - 43);
      ctx.lineTo(cx + 12, by - 64);
      ctx.stroke();

      return { canvas: c, anchorX: cx, anchorY: by, vaneX: 12, vaneY: -64 };
    }

    /** 垭口玛尼石堆图章 */
    bakeCairnSprite() {
      const W = 56;
      const H = 56;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const ctx = c.getContext('2d');
      const cx = 28;
      const by = 44;
      const ink = 'rgba(72, 62, 54, 0.55)';

      ctx.fillStyle = 'rgba(42, 60, 72, 0.24)';
      ctx.beginPath();
      ctx.ellipse(cx + 1, by + 1, 14, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      const stones = [
        [0, -3, 11, 5.2, '#b8b2a6'],
        [-1, -9.5, 8.2, 4.2, '#cfc8bc'],
        [1, -15, 6.0, 3.4, '#a6a29c'],
        [0, -19.5, 4.2, 2.8, '#dfd8cc'],
      ];
      for (let i = 0; i < stones.length; i++) {
        const [ox, oy, rx, ry, col] = stones[i];
        ctx.fillStyle = col;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.ellipse(cx + ox, by + oy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      return { canvas: c, anchorX: cx, anchorY: by };
    }

    // ==================== 实时分层渲染 ====================

    /** 1. 渲染高寒雪峰动态积雪层、高山冰川天池湖面、三级飞瀑、气象石屋与随风彩幡 */
    renderAlpineWorld(ctx, mistStamp) {
      const sim = this.sim;
      const lm = sim.config.landmarks;

      // Pass A: 覆盖在东侧高寒山峰上的动态吉卜力水彩冰川积雪（随 snowpack 厚薄实时伸缩！）
      this.renderDynamicSnowcaps(ctx);

      // Pass B: 澄澈松石绿高山天池（随 lakeLevel 涨落，含倒影、水波与月光微光）
      this.renderAlpineLake(ctx);

      // Pass C: 天池西岸泄水三级青岩飞瀑与融雪细溪
      this.renderMountainCascade(ctx, mistStamp);

      // Pass D: 垭口玛尼石堆 + 随西风猎猎飘扬的雪山风幡
      this.renderCairnAndFlags(ctx, lm.cairnX, sim.getGroundY(lm.cairnX) + 6);

      // Pass E: 雪山石木气象小屋 + 随风旋转的屋顶三杯风速仪
      this.renderAlpineHut(ctx, lm.alpineHutX, sim.getGroundY(lm.alpineHutX) + 10);

      // Pass F: 地形抬升爬坡雾气（可视化湿云撞山绝热凝结过程）
      if (this.oroMist.length > 0 && mistStamp) {
        ctx.save();
        for (let i = 0; i < this.oroMist.length; i++) {
          const m = this.oroMist[i];
          const a = Math.sin((m.life / m.maxLife) * Math.PI) * 0.42;
          ctx.globalAlpha = a;
          const sz = m.r * 3.0;
          ctx.drawImage(mistStamp, m.x - sz * 0.5, m.y - sz * 0.5, sz, sz);
        }
        ctx.globalAlpha = 1.0;
        ctx.restore();
      }
    }

    renderDynamicSnowcaps(ctx) {
      const sim = this.sim;
      const sp = this.snowpack;
      // 积雪越厚，雪线越向低海拔延伸（薄雪仅覆峰顶 y<275，厚雪直覆至 y<405！）
      const snowLineY = lerp(285, 412, sp);

      ctx.save();
      // 严锁山脊外轮廓剪裁：积雪严丝合缝贴合山峰轮廓，绝不浮空穿模
      ctx.beginPath();
      ctx.moveTo(3540, this.h);
      for (let x = 3540; x <= this.w + 10; x += 12) {
        ctx.lineTo(Math.min(this.w, x), sim.getGroundY(Math.min(this.w, x)));
      }
      ctx.lineTo(this.w + 10, this.h);
      ctx.closePath();
      ctx.clip();

      // 构造锯齿有机雪舌底线（向阳西坡雪线略高，背阴沟壑积雪更深）
      ctx.beginPath();
      ctx.moveTo(3540, 120);
      ctx.lineTo(this.w + 10, 120);
      for (let x = this.w + 10; x >= 3540; x -= 18) {
        const cx = clamp(x, 3540, this.w);
        const tongue = Math.sin(cx * 0.032) * 20 + Math.cos(cx * 0.075) * 11;
        const yEdge = snowLineY + tongue;
        ctx.lineTo(cx, yEdge);
      }
      ctx.closePath();

      const snowGrad = ctx.createLinearGradient(3720, 180, 4120, snowLineY + 25);
      snowGrad.addColorStop(0, '#ffffff');
      snowGrad.addColorStop(0.55, '#eef6fc');
      snowGrad.addColorStop(1, '#cfe0f0');
      ctx.fillStyle = snowGrad;
      ctx.fill();

      // 东坡背光面清透靛蓝雪影切面（吉卜力雪峰立体感的灵魂！）
      ctx.fillStyle = 'rgba(128, 158, 198, 0.34)';
      ctx.beginPath();
      ctx.moveTo(3932, 190);
      ctx.lineTo(4045, 295);
      ctx.lineTo(4015, snowLineY + 28);
      ctx.lineTo(3955, snowLineY + 18);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(4115, 212);
      ctx.lineTo(4200, 290);
      ctx.lineTo(4200, snowLineY + 28);
      ctx.lineTo(4120, snowLineY + 20);
      ctx.closePath();
      ctx.fill();

      // 若正在温暖融雪，沿雪峰岩石沟壑画出 3 条晶亮细小的融雪水丝汇入天池！
      if (this.snowMeltRate > 0.12) {
        const meltAlpha = clamp(this.snowMeltRate * 0.72, 0.15, 0.72);
        ctx.strokeStyle = `rgba(184, 236, 248, ${meltAlpha.toFixed(2)})`;
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.setLineDash([7, 11]);
        ctx.lineDashOffset = -this.cascadePhase * 0.7;
        const rivulets = [
          [[3860, 255], [3770, 325], [3680, 388], [3585, 434]],
          [[3920, 240], [3840, 315], [3740, 385], [3595, 438]],
        ];
        for (let r = 0; r < rivulets.length; r++) {
          const pts = rivulets[r];
          ctx.beginPath();
          ctx.moveTo(pts[0][0], pts[0][1]);
          for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }

      ctx.restore();
    }

    /** 澄澈高山冰川天池（嵌套在 x=3220..3600 岩盆内，随水位动态涨落） */
    renderAlpineLake(ctx) {
      const sim = this.sim;
      const t = sim.time;
      const surfaceY = this.getLakeSurfaceY();
      const nf = sim.nightFactor;
      const df = sim.duskFactor;

      // 精准求解左右岸线交点（湖面与岩盆交界）
      let leftX = 3224;
      let rightX = 3596;
      for (let x = 3220; x <= 3410; x += 2) {
        if (sim.getGroundY(x) >= surfaceY) { leftX = x; break; }
      }
      for (let x = 3600; x >= 3410; x -= 2) {
        if (sim.getGroundY(x) >= surfaceY) { rightX = x; break; }
      }

      ctx.save();
      // 严锁湖盆轮廓：湖水只存在于岩盆凹槽之下！
      ctx.beginPath();
      ctx.moveTo(leftX - 2, surfaceY);
      ctx.lineTo(rightX + 2, surfaceY);
      for (let x = rightX; x >= leftX; x -= 6) {
        ctx.lineTo(x, sim.getGroundY(x) + 3);
      }
      ctx.closePath();

      const l0r = lerp(lerp(136, 212, df * 0.5), 54, nf) | 0;
      const l0g = lerp(lerp(222, 166, df * 0.5), 96, nf) | 0;
      const l0b = lerp(lerp(224, 162, df * 0.5), 146, nf) | 0;
      const l1r = lerp(56, 24, nf) | 0;
      const l1g = lerp(158, 52, nf) | 0;
      const l1b = lerp(176, 98, nf) | 0;

      const lakeGrad = ctx.createLinearGradient(0, surfaceY, 0, 482);
      lakeGrad.addColorStop(0, `rgb(${l0r}, ${l0g}, ${l0b})`);
      lakeGrad.addColorStop(0.55, `rgb(${l1r}, ${l1g}, ${l1b})`);
      lakeGrad.addColorStop(1, `rgb(${(l1r * 0.65) | 0}, ${(l1g * 0.65) | 0}, ${(l1b * 0.78) | 0})`);
      ctx.fillStyle = lakeGrad;
      ctx.fill();

      // 天池镜面水平轻波纹与雪峰倒影微光
      ctx.clip();
      ctx.fillStyle = nf > 0.45 ? 'rgba(202, 224, 255, 0.14)' : 'rgba(255, 255, 250, 0.22)';
      ctx.beginPath();
      ctx.moveTo(3480, surfaceY);
      ctx.lineTo(3580, surfaceY);
      ctx.lineTo(3535, surfaceY + 26);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = nf > 0.45 ? 'rgba(208, 228, 255, 0.34)' : 'rgba(246, 255, 254, 0.48)';
      ctx.lineWidth = 1.3;
      ctx.lineCap = 'round';
      for (let k = 0; k < 7; k++) {
        const ry = surfaceY + 4 + k * 4.8;
        const rx = leftX + 26 + ((k * 57 + t * (8 + k * 1.5)) % Math.max(40, rightX - leftX - 70));
        const rlen = 16 + (k % 3) * 10;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx + rlen, ry);
        ctx.stroke();
      }
      ctx.restore();

      // 清透水岸高光细线
      ctx.save();
      ctx.strokeStyle = nf > 0.45 ? 'rgba(192, 218, 248, 0.50)' : 'rgba(248, 255, 254, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(leftX + 1, surfaceY + 0.5);
      ctx.lineTo(rightX - 1, surfaceY + 0.5);
      ctx.stroke();
      ctx.restore();
    }

    /** 天池西岸三级青岩飞瀑与融雪溪涧（动态随 watershedFlow 变化粗细与白浪！） */
    renderMountainCascade(ctx, mistStamp) {
      const flow = this.watershedFlow;
      const pts = this.cascadePts;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // 1) 柔和晕染的润湿青苔岩沟底影（两层柔边叠化，告别生硬蓝条感）
      ctx.strokeStyle = 'rgba(54, 92, 82, 0.18)';
      ctx.lineWidth = lerp(22, 34, flow);
      ctx.beginPath();
      Art.traceOrganicRidge(ctx, pts, true);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(46, 82, 88, 0.30)';
      ctx.lineWidth = lerp(11, 21, flow);
      ctx.beginPath();
      Art.traceOrganicRidge(ctx, pts, true);
      ctx.stroke();

      // 2) 清冽松石蓝山涧主水流（从天池口 3228 顺岩壁跃下至 2838 隐入林谷暗溪）
      const cGrad = ctx.createLinearGradient(pts[0].x, pts[0].y, pts[pts.length - 1].x, pts[pts.length - 1].y);
      cGrad.addColorStop(0, '#9ee6ea');
      cGrad.addColorStop(0.55, '#64c2d0');
      cGrad.addColorStop(0.86, 'rgba(84, 178, 194, 0.72)');
      cGrad.addColorStop(1, 'rgba(84, 178, 194, 0)');
      ctx.strokeStyle = cGrad;
      ctx.lineWidth = lerp(5.5, 14.5, flow);
      ctx.beginPath();
      Art.traceOrganicRidge(ctx, pts, true);
      ctx.stroke();

      // 3) 湍急银白飞瀑浪丝（自高向低倾泻！）
      const foamGrad = ctx.createLinearGradient(pts[0].x, pts[0].y, pts[pts.length - 1].x, pts[pts.length - 1].y);
      foamGrad.addColorStop(0, `rgba(255, 255, 255, ${lerp(0.45, 0.92, flow).toFixed(2)})`);
      foamGrad.addColorStop(0.82, `rgba(242, 254, 255, ${lerp(0.35, 0.78, flow).toFixed(2)})`);
      foamGrad.addColorStop(1, 'rgba(242, 254, 255, 0)');
      ctx.strokeStyle = foamGrad;
      ctx.lineWidth = lerp(1.8, 3.6, flow);
      ctx.setLineDash([12, 11]);
      ctx.lineDashOffset = -this.cascadePhase;
      ctx.beginPath();
      Art.traceOrganicRidge(ctx, pts, true);
      ctx.stroke();
      ctx.setLineDash([]);

      // 4) 飞瀑跌水池腾起的白色水雾
      if (this.waterfallMist.length > 0 && mistStamp) {
        for (let i = 0; i < this.waterfallMist.length; i++) {
          const wm = this.waterfallMist[i];
          const a = Math.sin((wm.life / wm.maxLife) * Math.PI) * 0.44 * flow;
          ctx.globalAlpha = a;
          const sz = wm.r * 2.8;
          ctx.drawImage(mistStamp, wm.x - sz * 0.5, wm.y - sz * 0.5, sz, sz);
        }
        ctx.globalAlpha = 1.0;
      }
      ctx.restore();
    }

    renderCairnAndFlags(ctx, x, y) {
      const sp = this.cairnSprite;
      ctx.drawImage(sp.canvas, x - sp.anchorX, y - sp.anchorY);

      // 玛尼石堆旁立起一杆随山风猎猎飞舞的五彩小风幡（直观显示高空风向风速！）
      const t = this.sim.time;
      const dir = this.sim.wind >= 0 ? 1 : -1;
      const windPull = clamp(Math.abs(this.sim.wind) / 140, 0.25, 1.35);
      const colors = ['#e26c52', '#f2cb5c', '#5fa6c2', '#f6f2e4', '#72b06a'];

      ctx.save();
      ctx.strokeStyle = '#624834';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x + 9, y + 1);
      ctx.lineTo(x + 11, y - 34);
      ctx.stroke();

      for (let i = 0; i < 5; i++) {
        const fy = y - 32 + i * 4.8;
        const len = (11 + i * 0.8) * windPull;
        const wave = Math.sin(t * (7 + windPull * 4) + i * 1.1) * 2.6;
        ctx.fillStyle = colors[i];
        ctx.beginPath();
        ctx.moveTo(x + 11, fy);
        ctx.quadraticCurveTo(x + 11 + dir * len * 0.5, fy + wave, x + 11 + dir * len, fy + 1.5 + wave);
        ctx.lineTo(x + 11 + dir * len * 0.92, fy + 4.2 + wave);
        ctx.quadraticCurveTo(x + 11 + dir * len * 0.5, fy + 3.6 + wave, x + 11, fy + 3.6);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    renderAlpineHut(ctx, x, y) {
      const sp = this.hutSprite;
      ctx.drawImage(sp.canvas, x - sp.anchorX, y - sp.anchorY);

      // 屋顶实时旋转的三杯气象风速仪！
      const vx = x + sp.vaneX;
      const vy = y + sp.vaneY;
      const spin = this.sim.windmillAngle * 1.6;
      ctx.save();
      ctx.translate(vx, vy);
      ctx.strokeStyle = '#544034';
      ctx.lineWidth = 1.1;
      const arm = Math.cos(spin) * 8;
      ctx.beginPath();
      ctx.moveTo(-arm, 0);
      ctx.lineTo(arm, 0);
      ctx.stroke();
      ctx.fillStyle = '#e5a448';
      ctx.beginPath();
      ctx.arc(-arm, 0, 2.2, 0, Math.PI * 2);
      ctx.arc(arm, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    /** 2. 天空层渲染高寒雪峰盘旋金雕 */
    renderAlpineHawks(ctx) {
      const t = this.sim.time;
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < this.hawks.length; i++) {
        const hk = this.hawks[i];
        const flap = Math.sin(t * 3.4 + hk.phase) * 4.2;
        ctx.save();
        ctx.translate(hk.x, hk.y);
        ctx.scale(hk.scale * (hk.vx >= 0 ? 1 : -1), hk.scale);
        ctx.strokeStyle = this.sim.nightFactor > 0.5 ? 'rgba(182, 202, 232, 0.72)' : 'rgba(64, 54, 46, 0.74)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(-12, -flap);
        ctx.quadraticCurveTo(-5, -4 - flap * 0.3, 0, 0);
        ctx.quadraticCurveTo(5, -4 - flap * 0.3, 12, -flap);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.AlpineHydrology = AlpineHydrology;
})(window);
