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

      // v1.5 高山天池结冰、叠瀑冰凌与春季融雪大水相变系统
      this.iceCover = 0;           // 0(澄澈碧池) .. 1(冰封水彩冰面)
      this.springSurge = 0;        // 0..1 解冻瞬间激发的春季融雪洪峰（强力驱动水车与下游抽穗）
      this.iceFloes = [];          // 冰面裂开后随水流漂向溢流口的手绘浮冰块
      this.cascadeIce = [];        // v1.8.3 跨区流动叙事：顺两级叠瀑跌落碎裂并冲向水车木坊的流冰
      this._iceFlowSpawnTimer = 4.5;
      this._lakeTapCooldown = 0;
      this.icicleDrips = [];       // 叠瀑冰凌融化滴水
      this._wasDeepFrozen = false;
      this.wonders = null;

      // 2) 地形抬升爬坡雾气（直观可视化“湿云撞山抬升凝结”）+ v1.9.3 雪峰翻山云瀑
      this.oroMist = [];
      this.waterfallMist = [];
      this.meltRivulets = [];
      this.cascadeCloudAlpha = 0;  // 0..1 东境雪峰翻山云瀑强度
      this.cascadePart = 0;        // 0..1 被玩家划风拨开露出雪峰天池的散雾度
      this.cascadeCloudPuffs = [];
      for (let i = 0; i < 18; i++) {
        this.cascadeCloudPuffs.push({
          u: i / 18, // 0(主峰垭口) -> 1(天池上方林缘化雾)
          speed: 0.085 + hash1(i * 11.3) * 0.055,
          r: 26 + hash1(i * 7.7) * 24,
          yOff: (hash1(i * 17.9) - 0.5) * 18,
          phase: hash1(i * 13.1) * Math.PI * 2,
        });
      }

      // 3) 盘旋在雪峰上空的 2 只高山金雕
      this.hawks = [
        { x: 3480, y: 165, baseY: 165, vx: 26, phase: 0.4, scale: 1.0 },
        { x: 3860, y: 128, baseY: 128, vx: -22, phase: 2.7, scale: 0.85 },
      ];

      // 4) 预烘焙清透吉卜力手绘雪山石木气象小屋 & 垭口玛尼石堆
      this.hutSprite = this.bakeAlpineHutSprite();
      this.cairnSprite = this.bakeCairnSprite();

      // 5) 清透自然蜿蜒地表叠瀑山涧路径（两级明显陡落台阶叠瀑 + 自然拓宽的翡翠深潭 + 优雅 S 形下游溪弯！）
      this.cascadePts = [
        { x: 3254, y: 449 }, // 0: 天池西岸溢流衔接处
        { x: 3222, y: 458 }, // 1: 垭口溢流岩坎
        { x: 3188, y: 480 }, // 2: 上级叠瀑岩坎唇口
        { x: 3164, y: 520 }, // 3: 上级叠瀑陡落入潭脚（60°真落差！）
        { x: 3114, y: 536 }, // 4: 上层高山翡翠潭宽阔池心
        { x: 3036, y: 556 }, // 5: 下级叠瀑岩坎唇口
        { x: 3008, y: 598 }, // 6: 下级叠瀑陡落入潭脚（56°真落差！）
        { x: 2948, y: 622 }, // 7: 下层草甸碧潭宽阔池心
        { x: 2878, y: 646 }, // 8: 缓弯向西舒展
        { x: 2818, y: 682 }, // 9: 水车木坊溪弯（与 v1.3.1 严格锁齐）
        { x: 2772, y: 728 }, // 10: 贴近岸边青草弯道
        { x: 2706, y: 774 }, // 11: 穿过前景绿丘草脊
        { x: 2632, y: 832 }, // 12: 深埋于前景草丘背后
        { x: 2565, y: 910 }, // 13: 彻底超出前景丘底，绝不外露端面！
      ];
      // 跌水潭直接融进主河道宽窄曲线（瀑布口收束 -> 翡翠潭自然拓宽至 48/56 -> 告别生硬贴片椭圆与鼓包石盆！）
      this.cascadeWidths = [16, 20, 22, 34, 48, 29, 38, 56, 46, 52, 56, 62, 68, 74];

      // 两级阶梯叠瀑 & 翡翠深潭定义（绑定河道节点索引，确保岩坎与水帘 100% 严锁河道宽度内！）
      this.plungePools = [
        {
          lipIdx: 2, footIdx: 3, poolIdx: 4,
          x: 3120, y: 535, rx: 36, ry: 13.5,
          dropFrom: { x: 3188, y: 480 }, dropTo: { x: 3162, y: 522 },
          sMin: 68, sMax: 124,
        },
        {
          lipIdx: 5, footIdx: 6, poolIdx: 7,
          x: 2954, y: 620, rx: 44, ry: 16.0,
          dropFrom: { x: 3036, y: 556 }, dropTo: { x: 3004, y: 602 },
          sMin: 242, sMax: 308,
        },
      ];

      // 河床水下圆润湿石（严格约束在河床槽内，枯水时隐约可见，绝不掉到干草坡上！）
      this.streamPebbles = [
        [3148, 522, 5.0, 2.8], [3098, 545, 5.5, 3.0], [3042, 566, 4.6, 2.5],
        [2976, 610, 5.8, 3.1], [2916, 636, 6.2, 3.4], [2852, 668, 5.4, 2.9],
        [2880, 640, 4.8, 2.5], [2798, 692, 5.8, 3.0], [2760, 734, 5.4, 2.9],
        [2726, 758, 5.0, 2.6], [2688, 782, 5.6, 3.0],
      ];

      // 预生成 28 条错落有机水彩流丝（取代生硬三车道虚线：长短不一、横向柔摆、中快岸慢、两端渐隐！）
      this.currentRibbons = [];
      for (let i = 0; i < 28; i++) {
        const lat = (hash1(i * 11.3 + 0.7) - 0.5) * 0.68; // -0.34 .. +0.34 河宽内自然散布
        const centerFactor = 1 - Math.abs(lat) / 0.42;    // 河心流速快、近岸流速慢
        this.currentRibbons.push({
          sOffset: hash1(i * 19.7 + 1.3),
          length: 22 + hash1(i * 7.1 + 2.1) * 34,
          lat,
          wobbleAmp: 0.035 + hash1(i * 5.9) * 0.055,
          wobbleFreq: 0.014 + hash1(i * 13.1) * 0.014,
          phase: hash1(i * 23.3) * Math.PI * 2,
          speedMul: lerp(0.68, 1.18, clamp(centerFactor, 0, 1)),
          width: (i % 4 === 0 ? 2.6 : 1.05) + hash1(i * 3.7) * 0.85,
          alpha: i % 4 === 0 ? 0.24 + hash1(i * 17.3) * 0.14 : 0.34 + hash1(i * 17.3) * 0.32,
          isGlaze: i % 4 === 0, // 25% 宽柔水光晕带 + 75% 纤细日光水纹丝
        });
      }

      // 沿新 S 形河道精确贴岸排布的切面湿石与水畔芦草簇（100% 紧贴左/右岸缘，绝不掉进河心或挡住水坊门！）
      this.shoreDetails = [
        { x: 2846, y: 626, side: -1, rw: 12.5, rh: 6.2, tilt: -0.22, stone: true,  pebble: true,  reeds: 5, seed: 13 }, // 水坊上游北岸湿石草簇
        { x: 2854, y: 704, side:  1, rw: 13.5, rh: 6.6, tilt:  0.14, stone: true,  pebble: true,  reeds: 4, seed: 29 }, // 水车对岸南岸湿石草簇
        { x: 2748, y: 694, side: -1, rw:  0.0, rh: 0.0, tilt:  0.00, stone: false, pebble: false, reeds: 6, seed: 47 }, // 水坊下游北岸轻盈芦草
        { x: 2782, y: 766, side:  1, rw: 11.5, rh: 5.8, tilt: -0.14, stone: true,  pebble: true,  reeds: 5, seed: 61 }, // 下游南岸河弯湿石草簇
        { x: 2708, y: 728, side: -1, rw: 13.0, rh: 6.2, tilt:  0.18, stone: true,  pebble: false, reeds: 5, seed: 79 }, // 下游北岸湿石草簇
        { x: 2728, y: 808, side:  1, rw:  0.0, rh: 0.0, tilt:  0.00, stone: false, pebble: false, reeds: 6, seed: 93 }, // 前景草丘畔水草簇
      ];

      this.reset();
    }

    reset() {
      this.snowpack = 0.60;
      this.lakeLevel = 0.62;
      this.snowMeltRate = 0.12;
      this.watershedFlow = 0.45;
      this.cascadePhase = 0;
      this.iceCover = 0;
      this.springSurge = 0;
      this.iceFloes = [];
      this.cascadeIce = [];
      this._iceFlowSpawnTimer = 4.5;
      this._lakeTapCooldown = 0;
      this.icicleDrips = [];
      this._wasDeepFrozen = false;
      this.oroMist = [];
      this.waterfallMist = [];
      this.sim.alpineLakeSurfaceY = this.getLakeSurfaceY();
    }

    setWonders(wonders) {
      this.wonders = wonders;
    }

    _makeIcePoly(rx, ry) {
      const pts = [];
      const n = 6 + (Math.random() < 0.5 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.30;
        const k = 0.76 + Math.random() * 0.34;
        pts.push({ x: Math.cos(a) * rx * k, y: Math.sin(a) * ry * k });
      }
      return pts;
    }

    _spawnLakeIceChunk(preferredX) {
      if (this.iceFloes.length >= 16) return null;
      const surfaceY = this.getLakeSurfaceY();
      const rx = 7.5 + Math.random() * 7.5;
      const ry = 2.6 + Math.random() * 2.2;
      const floe = {
        x: preferredX !== undefined ? clamp(preferredX, 3255, 3560) : lerp(3265, 3545, Math.random()),
        y: surfaceY + 2.5 + Math.random() * 13,
        vx: -12 - Math.random() * 14,
        rx,
        ry,
        angle: (Math.random() - 0.5) * 0.35,
        spin: (Math.random() - 0.5) * 0.4,
        poly: this._makeIcePoly(rx, ry),
        life: 16.0 + Math.random() * 6.0,
        maxLife: 22.0,
        phase: Math.random() * Math.PI * 2,
      };
      this.iceFloes.push(floe);
      return floe;
    }

    _spawnThawIceFloes() {
      for (let i = 0; i < 8; i++) {
        this._spawnLakeIceChunk(lerp(3258, 3530, i / 7.5 + (Math.random() - 0.5) * 0.08));
      }
    }

    _spawnCascadeIce(sStart, radius, latOffset = 0, canSplit = true) {
      if (this.cascadeIce.length >= 18) return;
      const r = clamp(radius, 4.2, 11.5);
      this.cascadeIce.push({
        s: sStart,
        lat: clamp(latOffset, -0.32, 0.32),
        r,
        mass: clamp(r / 8.0, 0.45, 1.35),
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 2.6,
        poly: this._makeIcePoly(r, r * 0.56),
        canSplit,
        splitUpper: false,
        splitLower: false,
        hitWheel: false,
        alpha: 1.0,
        x: 3254,
        y: 449,
      });
    }

    /** 沿天池叠瀑 14 节点精确弧长采样位置、法向与河宽 */
    _sampleCascadeAtArc(sQuery) {
      const pts = this.cascadePts;
      const widths = this.cascadeWidths;
      const surfaceY = this.getLakeSurfaceY();
      let acc = 0;
      let prevX = pts[0].x;
      let prevY = Math.max(448, surfaceY + 4);
      for (let i = 1; i < pts.length; i++) {
        const curX = pts[i].x;
        const curY = i === 1 ? Math.max(456, surfaceY + 9) : pts[i].y;
        const dx = curX - prevX;
        const dy = curY - prevY;
        const seg = Math.hypot(dx, dy) || 1;
        if (acc + seg >= sQuery || i === pts.length - 1) {
          const u = clamp((sQuery - acc) / seg, 0, 1);
          return {
            x: lerp(prevX, curX, u),
            y: lerp(prevY, curY, u),
            tx: dx / seg,
            ty: dy / seg,
            nx: -dy / seg,
            ny: dx / seg,
            w: lerp(widths[i - 1], widths[i], u),
            total: 854.8,
          };
        }
        acc += seg;
        prevX = curX;
        prevY = curY;
      }
      return { x: pts[0].x, y: pts[0].y, tx: -1, ty: 0, nx: 0, ny: -1, w: 20, total: 854.8 };
    }

    /** v1.8.3 轻点天池水面/冰面：震裂浮冰顺溢流口滑下叠瀑冲撞水车 */
    hitTestInteractive(wx, wy) {
      const surfaceY = this.getLakeSurfaceY();
      if (wx >= 3222 && wx <= 3592 && wy >= surfaceY - 22 && wy <= surfaceY + 38) {
        return { type: 'tianchiLake', x: wx, y: surfaceY };
      }
      return null;
    }

    handleTap(wx, wy) {
      const hit = this.hitTestInteractive(wx, wy);
      if (!hit || this._lakeTapCooldown > 0) return false;
      this._lakeTapCooldown = 0.65;
      const sim = this.sim;
      const surfaceY = this.getLakeSurfaceY();

      // 轻点天池：在点击处震裂 2 块浮冰滑向溢流口，并立刻顺溢流口放流 1 块开始沿叠瀑下冲！
      for (let k = 0; k < 2; k++) {
        const fl = this._spawnLakeIceChunk(clamp(wx + (k === 0 ? -14 : 18), 3254, 3550));
        if (fl) fl.vx = -26 - Math.random() * 14;
      }
      this._spawnCascadeIce(12, 8.6 + Math.random() * 2.2, (Math.random() - 0.5) * 0.25, true);
      if (sim.spawnWaterRipple) {
        sim.spawnWaterRipple(clamp(wx, 3240, 3575), surfaceY + 6, 20, 'lake');
      }
      if (sim.audio && sim.audio.playIceCrack) {
        sim.audio.playIceCrack(wx);
      }
      return true;
    }

    /** v1.8.3 划风掠过天池推浮冰 + v1.9.3 划风拨开东境雪峰翻山云瀑！ */
    onWindGust(wx, wy, vx, vy) {
      const spd = Math.hypot(vx, vy);
      // v1.9.3 划风掠过雪峰西坡与垭口 -> 拨散翻山云瀑露出晴朗天池与冰峰！
      if (wx >= 3320 && wx <= 4060 && wy >= 140 && wy <= 485 && spd > 55 && this.cascadeCloudAlpha > 0.14) {
        const wasClosed = this.cascadePart < 0.35;
        this.cascadePart = clamp(this.cascadePart + spd / 420, 0, 1.0);
        for (let k = 0; k < 4; k++) {
          if (this.oroMist.length >= 34) break;
          this.oroMist.push({
            x: wx + (Math.random() - 0.5) * 65,
            y: wy + (Math.random() - 0.5) * 35,
            vx: clamp(vx * 0.32, -160, 160),
            vy: -18 - Math.random() * 24,
            r: 20 + Math.random() * 14,
            life: 1.5,
            maxLife: 1.5,
          });
        }
        if (wasClosed && this.sim.audio && this.sim.audio.playCloudCascadeWhoosh) {
          this.sim.audio.playCloudCascadeWhoosh(wx);
        }
      }

      if (wx < 3120 || wx > 3680 || wy < 340 || wy > 555) return;
      if (spd < 45) return;
      for (let i = 0; i < this.iceFloes.length; i++) {
        const fl = this.iceFloes[i];
        fl.vx = clamp(fl.vx + vx * 0.16, -68, 12);
      }
      // 顺西风向溢流口吹拂且天池含冰/偏冷时，顺势吹落浮冰入瀑
      if (vx < -75 && (this.iceCover > 0.10 || this.snowpack > 0.50) && this.iceFloes.length < 10 && Math.random() < 0.45) {
        const fl = this._spawnLakeIceChunk(clamp(wx, 3260, 3540));
        if (fl) fl.vx = -32 - Math.random() * 16;
      }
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

      // 1b) v1.9.3 东境雪峰翻山云瀑：湿云或西风撞击雪峰垭口时，白柔云瀑顺主峰西坡倾泻至天池上空！
      let eastHumid = 0;
      for (let i = 0; i < sim.clouds.length; i++) {
        const c = sim.clouds[i];
        if (c.x > 3080 && c.moisture > 0.48) {
          eastHumid = Math.max(eastHumid, smoothstep(0.48, 0.88, c.moisture));
        }
      }
      const ridgeWind = smoothstep(8, 52, Math.abs(sim.wind)) * 0.42;
      const cascadeDrive = clamp(
        sim.orographicIntensity * 0.95 + eastHumid * 0.72 + (sim.wind > 16 ? ridgeWind : ridgeWind * 0.65),
        0,
        1
      );
      const targetCascade = cascadeDrive > 0.24 ? smoothstep(0.22, 0.72, cascadeDrive) : 0;
      this.cascadeCloudAlpha += (targetCascade - this.cascadeCloudAlpha) * Math.min(1, dt * 1.15);
      this.cascadePart = Math.max(0, this.cascadePart - dt * 0.16);

      if (this.cascadeCloudAlpha > 0.03) {
        const flowMul = 0.75 + clamp(Math.abs(sim.wind) / 140, 0, 1.2);
        for (let i = 0; i < this.cascadeCloudPuffs.length; i++) {
          const cp = this.cascadeCloudPuffs[i];
          cp.u = (cp.u + cp.speed * flowMul * dt) % 1.0;
        }
      }

      // 2) 高山天池蓄水：接收地形雨 + 雪峰融水，并向西侧泄瀑汇入下游山谷溪流
      const rainInflow = Math.min(1, sim.alpineRainHits / 10) * 0.10;
      const meltInflow = this.snowMeltRate * 0.068;
      const overflowOut = (0.014 + Math.max(0, this.lakeLevel - 0.36) * 0.042) * dt;

      this.lakeLevel = clamp(this.lakeLevel + (rainInflow + meltInflow) * dt - overflowOut, 0.22, 1.0);
      sim.alpineLakeSurfaceY = this.getLakeSurfaceY();

      // 下游汇水强度（供 EcologyChain 实时注入山谷小溪！）
      // 2b) v1.5 天池水文相变：高寒冬季或雪云盘踞时渐冻成冰盖；拖太阳烤山/春雨升温触发冰裂解冻与春季融雪大水！
      const lakeTemp = sim.getLocalTemperature(3410);
      const sw = sim.getSeasonWeights();
      const isWinter = sw.winter > 0.45;
      const freezeDrive =
        (lakeTemp < 0.28 ? smoothstep(0.28, 0.14, lakeTemp) * 0.12 : 0) +
        (isWinter && lakeTemp < 0.34 ? 0.075 * sw.winter : 0) +
        (sim.alpineSnowHits > 0 && lakeTemp < 0.33 ? 0.065 : 0);
      const thawDrive =
        (lakeTemp > 0.30 ? smoothstep(0.30, 0.62, lakeTemp) * 0.22 : 0) +
        (sim.alpineRainHits > 0 && lakeTemp > 0.28 ? 0.095 : 0) +
        (!isWinter ? (0.045 + sw.summer * 0.12 + sw.spring * 0.07) : 0);

      const prevIce = this.iceCover;
      this.iceCover = clamp(this.iceCover + (freezeDrive - thawDrive) * dt, 0, 1);
      if (this.iceCover > 0.58) this._wasDeepFrozen = true;

      // 检测冰面清脆开裂瞬间 -> 释放春季融雪大水！
      if (this._wasDeepFrozen && prevIce >= 0.42 && this.iceCover < 0.42) {
        this._wasDeepFrozen = false;
        this.springSurge = 1.0;
        this.lakeLevel = clamp(this.lakeLevel + 0.18, 0.22, 1.0);
        this._spawnThawIceFloes();
        if (sim.audio && sim.audio.playIceCrack) {
          sim.audio.playIceCrack(3410);
        }
      }
      if (this.springSurge > 0) {
        this.springSurge = Math.max(0, this.springSurge - dt * 0.072);
      }

      // v1.8.3 跨区水陆流动叙事：天池浮冰自然生成 -> 顺风/汇流漂至溢流口 -> 经两级叠瀑碎裂 -> 冲撞水车木坊！
      this._lakeTapCooldown = Math.max(0, this._lakeTapCooldown - dt);
      const canAutoIce = this.iceCover > 0.12 || this.springSurge > 0.08 || (sw.winter > 0.35 && this.lakeLevel > 0.42) || (this.snowMeltRate > 0.25 && this.snowpack > 0.48);
      if (canAutoIce && this.iceFloes.length < 6) {
        this._iceFlowSpawnTimer -= dt * (this.springSurge > 0.1 ? 2.6 : 1.0);
        if (this._iceFlowSpawnTimer <= 0) {
          this._iceFlowSpawnTimer = 6.0 + Math.random() * 5.0;
          this._spawnLakeIceChunk(lerp(3280, 3535, Math.random()));
        }
      }

      const surfaceYNow = this.getLakeSurfaceY();
      const spillDrift = -12 - this.watershedFlow * 16 + clamp(sim.wind * 0.06, -18, 6);
      for (let i = this.iceFloes.length - 1; i >= 0; i--) {
        const fl = this.iceFloes[i];
        fl.life -= dt;
        fl.vx += (spillDrift - fl.vx) * Math.min(1, dt * 1.4);
        fl.x += fl.vx * dt;
        fl.y = surfaceYNow + 3.5 + Math.sin(sim.time * 2.2 + fl.phase) * 1.6;
        fl.angle += (fl.spin || 0) * dt;
        if (fl.x <= 3246) {
          // 无缝越过溢流岩坎进入叠瀑河道！
          this._spawnCascadeIce(8, clamp(fl.rx * 0.72, 5.5, 10.5), (Math.random() - 0.5) * 0.26, true);
          this.iceFloes.splice(i, 1);
          continue;
        }
        if (fl.life <= 0) {
          this.iceFloes.splice(i, 1);
        }
      }

      // 推进叠瀑流冰：瀑布段加速翻滚并在潭脚碎裂，抵达 s≈512.5 处撞击水车木轮！
      const flowSpeedMul = lerp(0.62, 1.38, this.watershedFlow);
      for (let i = this.cascadeIce.length - 1; i >= 0; i--) {
        const ci = this.cascadeIce[i];
        const inUpperDrop = ci.s >= 70 && ci.s <= 122;
        const inLowerDrop = ci.s >= 250 && ci.s <= 306;
        const dropBoost = (inUpperDrop || inLowerDrop) ? 2.35 : 1.0;
        ci.s += 62 * flowSpeedMul * dropBoost * dt;
        ci.angle += ci.spin * (dropBoost > 1 ? 2.8 : 1.0) * dt;

        const sm = this._sampleCascadeAtArc(ci.s);
        const latShift = ci.lat + Math.sin(sim.time * 2.6 + ci.s * 0.025) * 0.08;
        ci.x = sm.x + sm.nx * (sm.w * latShift);
        ci.y = sm.y + sm.ny * (sm.w * latShift);

        // 上级叠瀑跌落入翡翠潭：激起水花并裂开一块小碎冰
        if (ci.canSplit && !ci.splitUpper && ci.s >= 120) {
          ci.splitUpper = true;
          if (sim.spawnWaterRipple) sim.spawnWaterRipple(ci.x, ci.y, 14, 'pool');
          if (this.waterfallMist.length < 34) {
            this.waterfallMist.push({
              x: ci.x, y: ci.y - 2,
              vx: (Math.random() - 0.5) * 20, vy: -16 - Math.random() * 14,
              r: 6 + Math.random() * 4, life: 0.75, maxLife: 0.75,
            });
          }
          if (ci.r > 6.8 && this.cascadeIce.length < 16) {
            const subR = ci.r * 0.68;
            ci.r *= 0.80;
            ci.poly = this._makeIcePoly(ci.r, ci.r * 0.56);
            this._spawnCascadeIce(ci.s - 6, subR, clamp(ci.lat + (ci.lat >= 0 ? -0.22 : 0.22), -0.32, 0.32), false);
          }
        }

        // 下级叠瀑跌落入草甸碧潭：激起涟漪水花
        if (!ci.splitLower && ci.s >= 303) {
          ci.splitLower = true;
          if (sim.spawnWaterRipple) sim.spawnWaterRipple(ci.x, ci.y, 16, 'pool');
        }

        // 抵达水车木坊溪弯（s ≈ 512.5）：真实撞击 2.5D 木质水轮，传递动能并碎裂继续顺流！
        if (!ci.hitWheel && ci.s >= 498 && ci.s <= 534) {
          ci.hitWheel = true;
          if (this.wonders && this.wonders.onIceHitWatermill) {
            this.wonders.onIceHitWatermill(ci.x, ci.y, ci.mass, ci.r);
          }
          ci.r *= 0.62;
          ci.poly = this._makeIcePoly(ci.r, ci.r * 0.56);
          ci.spin = (Math.random() < 0.5 ? -1 : 1) * 5.2;
        }

        // 穿入前景草丘后柔和消隐
        if (ci.s > 720) {
          ci.alpha -= dt * 1.4;
        }
        if (ci.s >= 840 || ci.alpha <= 0) {
          this.cascadeIce.splice(i, 1);
        }
      }
      if (this.iceCover > 0.18 && thawDrive > 0.04 && Math.random() < dt * 8 * this.iceCover && this.icicleDrips.length < 22) {
        const pickPool = this.plungePools[Math.random() < 0.5 ? 0 : 1];
        const lip = this.cascadePts[pickPool.lipIdx];
        this.icicleDrips.push({
          x: lip.x + (Math.random() - 0.5) * 20,
          y: lip.y + 8,
          vy: 34,
          life: 0.55,
          maxLife: 0.55,
        });
      }
      for (let i = this.icicleDrips.length - 1; i >= 0; i--) {
        const d = this.icicleDrips[i];
        d.life -= dt;
        d.y += d.vy * dt;
        d.vy += 190 * dt;
        if (d.life <= 0) this.icicleDrips.splice(i, 1);
      }

      // 下游汇水强度：冰封时收细，解冻触发春汛大水则满额奔涌强力驱动水车与麦田！
      const iceThrottle = lerp(1.0, 0.24, smoothstep(0.18, 0.92, this.iceCover));
      const baseFlow = (smoothstep(0.28, 0.92, this.lakeLevel) * 0.85 + this.snowMeltRate * 0.35) * iceThrottle;
      const targetFlow = clamp(Math.max(baseFlow, this.springSurge * 1.0), 0.05, 1.0);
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
          [3162, 520],
          [3140, 530],
          [3004, 600],
          [2976, 614],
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

    /** 1a. 高寒地形与水体基底（动态雪冠、天池叠瀑与高山冰川天池） */
    renderAlpineTerrainAndWater(ctx, mistStamp, backdrop) {
      this.renderDynamicSnowcaps(ctx);
      this.renderAlpineLake(ctx);
      this.renderMountainCascade(ctx, mistStamp, backdrop);
    }

    /** 1b. 收集高山地标（玛尼石堆与雪山石木气象小屋）至统一 anchorY 深度队列 */
    collectLandmarkItems(queue, ctx) {
      const sim = this.sim;
      const lm = sim.config.landmarks;
      const cairnY = sim.getGroundY(lm.cairnX) + 6;
      queue.push({
        anchorY: cairnY,
        tie: 10,
        draw: () => this.renderCairnAndFlags(ctx, lm.cairnX, cairnY),
      });
      const hutY = sim.getGroundY(lm.alpineHutX) + 10;
      queue.push({
        anchorY: hutY,
        tie: 10,
        draw: () => this.renderAlpineHut(ctx, lm.alpineHutX, hutY),
      });
    }

    /** 1c. 地形抬升爬坡雾气 + v1.9.3 东境雪峰翻山云瀑（浮于山坡与气象小屋上方，划风可拨开！） */
    renderOroMist(ctx, mistStamp) {
      // A) 翻山云瀑：从主雪峰西鞍 (x≈3920) 顺真实山脊坡度流泻至天池东岸 (x≈3440)，两端平滑归零无硬边
      const casVis = clamp(this.cascadeCloudAlpha * (1 - this.cascadePart * 0.88), 0, 1);
      if (casVis > 0.03 && mistStamp) {
        const sim = this.sim;
        const t = sim.time;
        const nf = sim.nightFactor;
        const df = sim.duskFactor;
        ctx.save();

        // 2 道顺坡流淌的极轻半透明丝绸水彩云带（随黄昏粉金 / 星夜银蓝自适应色温）
        const rgb = nf > 0.45
          ? '196, 218, 246'
          : df > 0.30
            ? '255, 224, 198'
            : '252, 254, 255';
        ctx.lineCap = 'round';
        for (let strand = 0; strand < 2; strand++) {
          const xStart = 3925 - strand * 35;
          const xEnd = 3455 - strand * 45;
          const steps = 12;
          const pts = [];
          for (let s = 0; s <= steps; s++) {
            const u = s / steps;
            const px = lerp(xStart, xEnd, u);
            const gy = sim.getGroundY(px);
            const lift = lerp(-6, -24, Math.sin(u * Math.PI)) + Math.sin(u * 5.2 - t * 1.4 + strand * 2.0) * 6;
            pts.push({ x: px, y: gy + lift - strand * 8 });
          }
          const g = ctx.createLinearGradient(pts[0].x, pts[0].y, pts[steps].x, pts[steps].y);
          const aPeak = casVis * (strand === 0 ? 0.28 : 0.20);
          g.addColorStop(0.0, `rgba(${rgb}, 0)`);
          g.addColorStop(0.24, `rgba(${rgb}, ${aPeak.toFixed(3)})`);
          g.addColorStop(0.68, `rgba(${rgb}, ${(aPeak * 0.78).toFixed(3)})`);
          g.addColorStop(1.0, `rgba(${rgb}, 0)`);
          ctx.strokeStyle = g;
          ctx.lineWidth = strand === 0 ? 34 : 24;
          ctx.beginPath();
          for (let s = 0; s <= steps; s++) {
            if (s === 0) ctx.moveTo(pts[s].x, pts[s].y);
            else ctx.lineTo(pts[s].x, pts[s].y);
          }
          ctx.stroke();
        }

        // 18 团沿山坡柔缓倾泻的蓬松水彩云瀑雾团
        for (let i = 0; i < this.cascadeCloudPuffs.length; i++) {
          const cp = this.cascadeCloudPuffs[i];
          const env = Math.sin(cp.u * Math.PI);
          const a = env * casVis * (nf > 0.45 ? 0.24 : 0.34);
          if (a < 0.015) continue;
          const px = lerp(3935, 3410, cp.u);
          const py = sim.getGroundY(px) - 8 + cp.yOff + Math.sin(t * 1.3 + cp.phase) * 5;
          const sz = cp.r * (2.6 + cp.u * 1.4);
          ctx.globalAlpha = a;
          ctx.drawImage(mistStamp, px - sz * 0.5, py - sz * 0.5, sz, sz * 0.68);
        }
        ctx.globalAlpha = 1.0;
        ctx.restore();
      }

      if (this.oroMist.length === 0 || !mistStamp) return;
      ctx.save();
      for (let i = 0; i < this.oroMist.length; i++) {
        const m = this.oroMist[i];
        const a = Math.sin((m.life / m.maxLife) * Math.PI) * 0.14;
        ctx.globalAlpha = a;
        const sz = m.r * 3.0;
        ctx.drawImage(mistStamp, m.x - sz * 0.5, m.y - sz * 0.5, sz, sz);
      }
      ctx.globalAlpha = 1.0;
      ctx.restore();
    }

    /** 兼容入口 */
    renderAlpineWorld(ctx, mistStamp, backdrop) {
      this.renderAlpineTerrainAndWater(ctx, mistStamp, backdrop);
      const q = [];
      this.collectLandmarkItems(q, ctx);
      for (let i = 0; i < q.length; i++) q[i].draw();
      this.renderOroMist(ctx, mistStamp);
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
      for (let x = 3205; x <= 3410; x += 2) {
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
      // v1.5 天池半透明水彩冰层（由两岸向湖心凝结 + 结晶冰裂纹 + 月光/日光冰面斜向折射）
      if (this.iceCover > 0.04) {
        const ic = this.iceCover;
        const spanW = rightX - leftX;
        const iceGrad = ctx.createLinearGradient(leftX, surfaceY, rightX, surfaceY + 34);
        if (nf > 0.45) {
          iceGrad.addColorStop(0, `rgba(198, 224, 252, ${(ic * 0.78).toFixed(3)})`);
          iceGrad.addColorStop(0.5, `rgba(164, 202, 242, ${(ic * 0.64).toFixed(3)})`);
          iceGrad.addColorStop(1, `rgba(196, 224, 252, ${(ic * 0.80).toFixed(3)})`);
        } else {
          iceGrad.addColorStop(0, `rgba(238, 250, 255, ${(ic * 0.84).toFixed(3)})`);
          iceGrad.addColorStop(0.5, `rgba(202, 234, 248, ${(ic * 0.68).toFixed(3)})`);
          iceGrad.addColorStop(1, `rgba(242, 252, 255, ${(ic * 0.86).toFixed(3)})`);
        }
        ctx.fillStyle = iceGrad;
        if (ic < 0.82) {
          const edgeW = spanW * (0.12 + ic * 0.46);
          ctx.fillRect(leftX - 2, surfaceY, edgeW, 44);
          ctx.fillRect(rightX - edgeW + 2, surfaceY, edgeW, 44);
        } else {
          ctx.fillRect(leftX - 2, surfaceY, spanW + 4, 48);
        }

        // 斜向晶透冰面折光条纹
        ctx.fillStyle = nf > 0.45
          ? `rgba(226, 242, 255, ${(ic * 0.28).toFixed(3)})`
          : `rgba(255, 255, 255, ${(ic * 0.36).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(leftX + spanW * 0.24, surfaceY);
        ctx.lineTo(leftX + spanW * 0.36, surfaceY);
        ctx.lineTo(leftX + spanW * 0.26, surfaceY + 34);
        ctx.lineTo(leftX + spanW * 0.14, surfaceY + 34);
        ctx.closePath();
        ctx.fill();

        // 手绘清透冰裂纹
        if (ic > 0.32) {
          ctx.strokeStyle = nf > 0.45
            ? `rgba(228, 244, 255, ${(ic * 0.56).toFixed(3)})`
            : `rgba(255, 255, 255, ${(ic * 0.68).toFixed(3)})`;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          const cxMid = (leftX + rightX) * 0.5;
          ctx.moveTo(cxMid - 46, surfaceY + 3);
          ctx.lineTo(cxMid - 14, surfaceY + 12);
          ctx.lineTo(cxMid + 22, surfaceY + 7);
          ctx.lineTo(cxMid + 58, surfaceY + 18);
          ctx.moveTo(cxMid - 14, surfaceY + 12);
          ctx.lineTo(cxMid - 28, surfaceY + 25);
          ctx.moveTo(cxMid + 22, surfaceY + 7);
          ctx.lineTo(cxMid + 12, surfaceY + 22);
          ctx.stroke();
        }
      }

      // 解冻后或轻点震裂后漂浮在天池上的手绘水彩浮冰块
      if (this.iceFloes.length > 0) {
        for (let i = 0; i < this.iceFloes.length; i++) {
          const fl = this.iceFloes[i];
          const fa = clamp(fl.life / 2.2, 0, 1) * 0.90;
          ctx.save();
          ctx.globalAlpha = fa;
          ctx.translate(fl.x, fl.y);
          ctx.rotate(fl.angle || 0);
          // 水下冷影
          ctx.fillStyle = nf > 0.45 ? 'rgba(28, 56, 94, 0.34)' : 'rgba(42, 108, 128, 0.24)';
          ctx.beginPath();
          if (fl.poly) {
            fl.poly.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x + 1, pt.y + 2.2) : ctx.lineTo(pt.x + 1, pt.y + 2.2)));
            ctx.closePath();
          } else {
            ctx.ellipse(1, 2.2, fl.rx, fl.ry, 0, 0, Math.PI * 2);
          }
          ctx.fill();
          // 冰体水彩蓝白
          ctx.fillStyle = nf > 0.45 ? 'rgba(196, 226, 254, 0.90)' : 'rgba(238, 251, 255, 0.92)';
          ctx.strokeStyle = nf > 0.45 ? 'rgba(122, 168, 212, 0.65)' : 'rgba(116, 164, 188, 0.56)';
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          if (fl.poly) {
            fl.poly.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
            ctx.closePath();
          } else {
            ctx.ellipse(0, 0, fl.rx, fl.ry, 0, 0, Math.PI * 2);
          }
          ctx.fill();
          ctx.stroke();
          // 顶面亮白高光笔触
          ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
          ctx.beginPath();
          ctx.ellipse(-fl.rx * 0.18, -fl.ry * 0.22, fl.rx * 0.36, fl.ry * 0.28, -0.15, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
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

    /** 沿中心点列构建自然有机非对称渐宽路径（供填色与严密水体裁剪共用，确保水潭与叠瀑岩坎零越界！） */
    traceTaperedRibbonPath(ctx, pts, widths, wobbleSeed = 0) {
      const leftSide = [];
      const rightSide = [];
      for (let i = 0; i < pts.length; i++) {
        const prev = pts[Math.max(0, i - 1)];
        const next = pts[Math.min(pts.length - 1, i + 1)];
        const dx = next.x - prev.x;
        const dy = next.y - prev.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const hw = widths[i] * 0.5;
        // 轻微非对称自然河岸起伏（上游溢流口稳固，中下游自然蜿蜒起伏）
        const fade = i < 2 ? 0 : 1;
        const lMod = 1 + fade * Math.sin(i * 1.9 + wobbleSeed) * 0.11;
        const rMod = 1 + fade * Math.cos(i * 1.7 + wobbleSeed * 1.3 + 0.8) * 0.11;
        leftSide.push({ x: pts[i].x + nx * hw * lMod, y: pts[i].y + ny * hw * lMod });
        rightSide.push({ x: pts[i].x - nx * hw * rMod, y: pts[i].y - ny * hw * rMod });
      }
      ctx.beginPath();
      Art.traceOrganicRidge(ctx, leftSide, true);
      const revRight = rightSide.slice().reverse();
      Art.traceOrganicRidge(ctx, revRight, false);
      ctx.closePath();
    }

    fillTaperedRibbon(ctx, pts, widths, fillStyle, wobbleSeed = 0) {
      ctx.fillStyle = fillStyle;
      this.traceTaperedRibbonPath(ctx, pts, widths, wobbleSeed);
      ctx.fill();
    }

    /** 绘制贴合叠瀑唇口两侧的湿润花岗岩肩石（自然托住阶梯落差，告别悬空黑棍！） */
    drawCascadeShoulderRock(ctx, x, y, rw, rh, tilt, isUpper) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(tilt);

      ctx.fillStyle = 'rgba(38, 60, 74, 0.24)';
      ctx.beginPath();
      ctx.ellipse(1.5, rh * 0.45, rw * 1.04, rh * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();

      const sp = [
        [-rw * 0.94, rh * 0.28],
        [-rw * 0.72, -rh * 0.62],
        [-rw * 0.08, -rh * 0.96],
        [rw * 0.54, -rh * 0.64],
        [rw * 0.94, rh * 0.22],
        [rw * 0.44, rh * 0.56],
        [-rw * 0.52, rh * 0.52],
      ];
      const rg = ctx.createLinearGradient(-rw, -rh, rw, rh);
      rg.addColorStop(0, isUpper ? '#d5dde4' : '#d6ddd8');
      rg.addColorStop(0.55, isUpper ? '#9eb0c2' : '#9fb2b4');
      rg.addColorStop(1, '#6c8098');
      ctx.fillStyle = rg;
      ctx.beginPath();
      sp.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(54, 74, 104, 0.26)';
      ctx.beginPath();
      ctx.moveTo(sp[2][0], sp[2][1]);
      ctx.lineTo(sp[3][0], sp[3][1]);
      ctx.lineTo(sp[4][0], sp[4][1]);
      ctx.lineTo(sp[5][0], sp[5][1]);
      ctx.lineTo(0, rh * 0.08);
      ctx.closePath();
      ctx.fill();

      if (!isUpper) {
        ctx.fillStyle = 'rgba(104, 150, 88, 0.54)';
        ctx.beginPath();
        ctx.moveTo(sp[1][0] * 0.8, sp[1][1] * 0.85);
        ctx.quadraticCurveTo(sp[2][0], sp[2][1], sp[2][0] + rw * 0.34, sp[2][1] + rh * 0.34);
        ctx.quadraticCurveTo(-rw * 0.16, -rh * 0.1, sp[1][0] * 0.8, sp[1][1] * 0.85);
        ctx.closePath();
        ctx.fill();
      }

      ctx.strokeStyle = 'rgba(58, 70, 86, 0.36)';
      ctx.lineWidth = 0.82;
      ctx.beginPath();
      sp.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    /** 天池西岸自然蜿蜒叠瀑、双翡翠跌水潭与草甸山涧（严锁山脊下方，下游自然流进独立前景绿丘之后） */
    renderMountainCascade(ctx, mistStamp) {
      const sim = this.sim;
      const flow = this.watershedFlow;
      const t = sim.time;
      const nf = sim.nightFactor;
      const df = sim.duskFactor;
      const surfaceY = this.getLakeSurfaceY();

      // v1.8.4 精准贴合天池西岸水面溢流口：河槽边缘在湖口自然收尖羽化归零，零竖直截断硬边！
      let lakeLeftX = 3228;
      for (let x = 3205; x <= 3410; x += 2) {
        if (sim.getGroundY(x) >= surfaceY) { lakeLeftX = x; break; }
      }
      const spillX = clamp(lakeLeftX + 12, 3234, 3288);
      const spillY = Math.max(442.5, surfaceY + 2.2);
      const pts = this.cascadePts.slice();
      pts[0] = { x: spillX, y: spillY };
      pts[1] = { x: clamp(spillX - 28, 3212, 3254), y: Math.max(451, surfaceY + 8.5) };

      // 水量控制河道宽窄：最上游湖口处河岸/河床宽度平滑归零，彻底消除与湖面相交处的直切端面！
      const widthScale = lerp(0.68, 1.15, flow);
      const headTaper = (i) => (i === 0 ? 0.0 : i === 1 ? 0.62 : 1.0);
      const outerBankWidths = this.cascadeWidths.map((w, i) => w * 1.56 * headTaper(i));
      const bankWidths = this.cascadeWidths.map((w, i) => w * 1.44 * headTaper(i));
      const bedWidths = this.cascadeWidths.map((w, i) => w * 1.07 * headTaper(i));
      const waterWidths = this.cascadeWidths.map((w, i) => (i === 0 ? w * widthScale * 0.42 : w * widthScale));

      ctx.save();
      // 严锁上方主山脊线，并在天池西岸溢流豁口处柔和下凹至湖面水线，让湖水无缝漫入山涧！
      ctx.beginPath();
      ctx.moveTo(2460, sim.getGroundY(2460) - 1);
      for (let x = 2460; x <= 3340; x += 8) {
        let clipY = sim.getGroundY(x) + 1.5;
        if (x >= lakeLeftX - 18 && x <= lakeLeftX + 46) {
          const notch = Math.exp(-Math.pow((x - (lakeLeftX + 8)) / 18, 2));
          clipY = lerp(clipY, Math.min(clipY, surfaceY + 0.5), notch * 0.92);
        }
        ctx.lineTo(x, clipY);
      }
      ctx.lineTo(3340, this.h + 40);
      ctx.lineTo(2460, this.h + 40);
      ctx.closePath();
      ctx.clip();

      const pStart = pts[0];
      const pEnd = pts[pts.length - 1];

      // 1) 双层清透水彩湿苔溪槽晕影（湖口端 stop 0 透明渐入，零直切灰块！）
      const bankOuterGrad = ctx.createLinearGradient(pStart.x, pStart.y, pEnd.x, pEnd.y);
      bankOuterGrad.addColorStop(0.0, 'rgba(66, 88, 110, 0)');
      bankOuterGrad.addColorStop(0.06, 'rgba(66, 88, 110, 0.13)');
      bankOuterGrad.addColorStop(0.45, 'rgba(54, 96, 86, 0.16)');
      bankOuterGrad.addColorStop(1.0, 'rgba(34, 72, 54, 0.20)');
      this.fillTaperedRibbon(ctx, pts, outerBankWidths, bankOuterGrad, 0.8);

      const bankGrad = ctx.createLinearGradient(pStart.x, pStart.y, pEnd.x, pEnd.y);
      bankGrad.addColorStop(0.0, 'rgba(66, 88, 110, 0)');
      bankGrad.addColorStop(0.07, 'rgba(66, 88, 110, 0.20)');
      bankGrad.addColorStop(0.45, 'rgba(54, 96, 86, 0.25)');
      bankGrad.addColorStop(1.0, 'rgba(34, 72, 54, 0.30)');
      this.fillTaperedRibbon(ctx, pts, bankWidths, bankGrad, 1.2);

      // 2) 清透克制的湿润卵石浅滩边缘（湖口端透明渐入）
      const bedGrad = ctx.createLinearGradient(pStart.x, pStart.y, pEnd.x, pEnd.y);
      bedGrad.addColorStop(0.0, 'rgba(136, 152, 166, 0)');
      bedGrad.addColorStop(0.07, 'rgba(136, 152, 166, 0.46)');
      bedGrad.addColorStop(0.48, 'rgba(128, 146, 134, 0.56)');
      bedGrad.addColorStop(1.0, 'rgba(122, 140, 112, 0.52)');
      this.fillTaperedRibbon(ctx, pts, bedWidths, bedGrad, 2.7);

      // 3) 溪滩圆润鹅卵石（部分露在岸缘、部分半浸水下）
      for (let i = 0; i < this.streamPebbles.length; i++) {
        const [px, py, rx, ry] = this.streamPebbles[i];
        ctx.fillStyle = i % 2 === 0 ? 'rgba(164, 172, 178, 0.76)' : 'rgba(202, 198, 186, 0.72)';
        ctx.beginPath();
        ctx.ellipse(px, py, rx, ry, -0.18, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4) 清透松石蓝—翡翠绿主水体（湖口色温实时对齐天池湖水与冬日冰色，无缝溶合零色阶断层！）
      const iceTint = clamp(this.iceCover * 0.72, 0, 0.72);
      const lakeTopR = lerp(lerp(136, 212, df * 0.5), 54, nf);
      const lakeTopG = lerp(lerp(222, 166, df * 0.5), 96, nf);
      const lakeTopB = lerp(lerp(224, 162, df * 0.5), 146, nf);
      const iceR = nf > 0.45 ? 182 : 220;
      const iceG = nf > 0.45 ? 214 : 244;
      const iceB = nf > 0.45 ? 248 : 252;

      const w0r = lerp(lakeTopR, iceR, iceTint) | 0;
      const w0g = lerp(lakeTopG, iceG, iceTint) | 0;
      const w0b = lerp(lakeTopB, iceB, iceTint) | 0;

      const w1r = lerp(lerp(94, 158, df * 0.40), 42, nf) | 0;
      const w1g = lerp(lerp(196, 152, df * 0.40), 82, nf) | 0;
      const w1b = lerp(lerp(210, 158, df * 0.40), 132, nf) | 0;

      const w2r = lerp(56, 26, nf) | 0;
      const w2g = lerp(158, 58, nf) | 0;
      const w2b = lerp(180, 104, nf) | 0;

      const waterGrad = ctx.createLinearGradient(pStart.x, pStart.y, pEnd.x, pEnd.y);
      waterGrad.addColorStop(0.0, `rgba(${w0r}, ${w0g}, ${w0b}, 0)`);
      waterGrad.addColorStop(0.04, `rgba(${w0r}, ${w0g}, ${w0b}, 0.94)`);
      waterGrad.addColorStop(0.42, `rgb(${w1r}, ${w1g}, ${w1b})`);
      waterGrad.addColorStop(1.0, `rgb(${w2r}, ${w2g}, ${w2b})`);
      this.fillTaperedRibbon(ctx, pts, waterWidths, waterGrad, 4.1);

      // 4b) 天池溢流口柔边衔接水舌 + 顺湖岸漫出的细碎亮白水纹（彻底柔化湖—河过渡！）
      ctx.save();
      ctx.translate(spillX - 4, spillY + 3.5);
      ctx.rotate(-0.18);
      ctx.scale(26, 9.5);
      const jg = ctx.createRadialGradient(0, 0, 0.08, 0, 0, 1);
      jg.addColorStop(0.0, `rgba(${w0r}, ${w0g}, ${w0b}, 0.88)`);
      jg.addColorStop(0.62, `rgba(${w0r}, ${w0g}, ${w0b}, 0.42)`);
      jg.addColorStop(1.0, `rgba(${w0r}, ${w0g}, ${w0b}, 0)`);
      ctx.fillStyle = jg;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 溢流口 3 缕轻盈漫出湖岸的弯弧水纹丝
      ctx.save();
      ctx.lineCap = 'round';
      for (let k = 0; k < 3; k++) {
        const ph = (t * 0.85 + k * 0.34) % 1;
        const env = Math.sin(ph * Math.PI);
        const sx = spillX + 10 - ph * 34;
        const sy = spillY + 1.5 + k * 2.3 + ph * 6.5;
        const ex = sx - 12 - k * 2;
        const ey = sy + 2.8;
        const sg = ctx.createLinearGradient(sx, sy, ex, ey);
        const sa = env * lerp(0.32, 0.72, flow) * (nf > 0.45 ? 0.75 : 1.0);
        sg.addColorStop(0, 'rgba(250, 255, 255, 0)');
        sg.addColorStop(0.45, `rgba(250, 255, 255, ${sa.toFixed(3)})`);
        sg.addColorStop(1, 'rgba(250, 255, 255, 0)');
        ctx.strokeStyle = sg;
        ctx.lineWidth = 1.25 - k * 0.15;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo((sx + ex) * 0.5, (sy + ey) * 0.5 - 1.2, ex, ey);
        ctx.stroke();
      }
      ctx.restore();

      // 4c) 溢流口南北两侧自然夹岸的湿润花岗岩小坎石（优雅收束天池出水口，与雪峰岩石浑然一体！）
      this.drawCascadeShoulderRock(ctx, spillX - 18, spillY + 13.5, 9.2, 4.4, 0.14, true);
      this.drawCascadeShoulderRock(ctx, spillX - 30, spillY + 3.2, 7.6, 3.8, -0.22, true);

      // 5) 严格裁剪于主水体内部的翡翠深潭晕染、柔断涟漪与阶梯叠瀑岩坎（100% 浑然一体，绝不越界出岸！）
      ctx.save();
      this.traceTaperedRibbonPath(ctx, pts, waterWidths, 4.1);
      ctx.clip();

      // 5a) 两座深潭中心的柔边翡翠水深渐变（边缘 alpha 渐隐至 0，彻底告别封闭椭圆轮廓感！）
      for (let i = 0; i < this.plungePools.length; i++) {
        const pl = this.plungePools[i];
        const rx = pl.rx * lerp(0.86, 1.08, flow);
        const ry = pl.ry * lerp(0.86, 1.08, flow);

        // 池底深翠微暗核心
        const dg = ctx.createRadialGradient(pl.x - 4, pl.y + 3, 2, pl.x, pl.y + 2, rx * 0.96);
        dg.addColorStop(0, nf > 0.45 ? 'rgba(20, 56, 98, 0.36)' : 'rgba(34, 134, 154, 0.30)');
        dg.addColorStop(0.58, nf > 0.45 ? 'rgba(28, 70, 114, 0.14)' : 'rgba(54, 164, 180, 0.12)');
        dg.addColorStop(1, 'rgba(54, 164, 180, 0)');
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.ellipse(pl.x, pl.y + 2, rx, ry * 1.08, -0.18, 0, Math.PI * 2);
        ctx.fill();

        // 瀑布跌落处下方漾开的清亮水光
        const lg = ctx.createRadialGradient(pl.dropTo.x - 8, pl.dropTo.y + 4, 2, pl.x + 8, pl.y - 2, rx * 0.72);
        lg.addColorStop(0, nf > 0.45 ? 'rgba(176, 218, 250, 0.24)' : 'rgba(222, 254, 255, 0.34)');
        lg.addColorStop(0.65, 'rgba(206, 250, 252, 0.08)');
        lg.addColorStop(1, 'rgba(206, 250, 252, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.ellipse(pl.x + 8, pl.y - 1, rx * 0.72, ry * 0.68, -0.18, 0, Math.PI * 2);
        ctx.fill();

        // 潭面轻柔断续扩散弧纹（改用柔和断弧而非整圈细白硬椭圆）
        ctx.lineCap = 'round';
        for (let r = 0; r < 2; r++) {
          const ph = (t * 0.48 + i * 0.37 + r * 0.5) % 1;
          const a = Math.sin(ph * Math.PI) * lerp(0.24, 0.50, flow);
          const rrX = rx * (0.24 + ph * 0.54);
          const rrY = ry * (0.24 + ph * 0.50);
          ctx.strokeStyle = nf > 0.45
            ? `rgba(214, 236, 255, ${a.toFixed(3)})`
            : `rgba(250, 255, 254, ${a.toFixed(3)})`;
          ctx.lineWidth = lerp(1.5, 0.9, ph);
          ctx.beginPath();
          ctx.ellipse(pl.x + 6, pl.y, rrX, rrY, -0.18, 0.35, 2.55);
          ctx.stroke();
          ctx.beginPath();
          ctx.ellipse(pl.x + 6, pl.y, rrX, rrY, -0.18, 3.55, 5.65);
          ctx.stroke();
        }
      }

      // 5b) 两级叠瀑岩壁暗影层（严锁水体裁剪内，呈现清透陡坎阴影，绝不伸出岸外变成黑棍！）
      for (let i = 0; i < this.plungePools.length; i++) {
        const pl = this.plungePools[i];
        const lip = pts[pl.lipIdx];
        const foot = pts[pl.footIdx];
        const lipW = waterWidths[pl.lipIdx];
        const footW = waterWidths[pl.footIdx];

        const ddx = foot.x - lip.x;
        const ddy = foot.y - lip.y;
        const dLen = Math.hypot(ddx, ddy) || 1;
        const nx = -ddy / dLen;
        const ny = ddx / dLen;
        const hwTop = lipW * 0.52;
        const hwBot = footW * 0.52;

        // 湿润青灰陡坎岩壁基底（自岩坎唇口向下渐隐入深潭）
        const cliffGrad = ctx.createLinearGradient(lip.x, lip.y, foot.x, foot.y);
        cliffGrad.addColorStop(0.0, nf > 0.45 ? 'rgba(22, 42, 74, 0.58)' : 'rgba(42, 78, 98, 0.46)');
        cliffGrad.addColorStop(0.55, nf > 0.45 ? 'rgba(28, 56, 92, 0.34)' : 'rgba(52, 114, 134, 0.24)');
        cliffGrad.addColorStop(1.0, 'rgba(52, 114, 134, 0)');
        ctx.fillStyle = cliffGrad;
        ctx.beginPath();
        ctx.moveTo(lip.x + nx * hwTop, lip.y + ny * hwTop);
        ctx.lineTo(lip.x - nx * hwTop, lip.y - ny * hwTop);
        ctx.lineTo(foot.x - nx * hwBot, foot.y - ny * hwBot);
        ctx.lineTo(foot.x + nx * hwBot, foot.y + ny * hwBot);
        ctx.closePath();
        ctx.fill();

        // 岩坎上缘柔和石阶折影（仅限河宽内 90%，零外露！）
        ctx.strokeStyle = nf > 0.45 ? 'rgba(18, 36, 66, 0.52)' : 'rgba(38, 72, 92, 0.38)';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(lip.x + nx * hwTop * 0.90, lip.y + ny * hwTop * 0.90);
        ctx.quadraticCurveTo(lip.x + ddx * 0.08, lip.y + ddy * 0.08, lip.x - nx * hwTop * 0.90, lip.y - ny * hwTop * 0.90);
        ctx.stroke();
      }
      ctx.restore(); // 结束水体裁剪

      // 6) 两级叠瀑真实弧形垂落水帘、唇口两侧湿岩肩石与蓬松跌水浪沫云枕！
      ctx.lineCap = 'round';
      for (let i = 0; i < this.plungePools.length; i++) {
        const pl = this.plungePools[i];
        const lip = pts[pl.lipIdx];
        const foot = pts[pl.footIdx];
        const lipW = waterWidths[pl.lipIdx];
        const footW = waterWidths[pl.footIdx];
        const ddx = foot.x - lip.x;
        const ddy = foot.y - lip.y;
        const dLen = Math.hypot(ddx, ddy) || 1;
        const nx = -ddy / dLen;
        const ny = ddx / dLen;

        // 6a) 叠瀑唇口两侧的贴岸切面湿岩肩石（自然托住阶梯落差！）
        const shoulderOff = Math.max(lipW, this.cascadeWidths[pl.lipIdx]) * 0.56 + 4;
        this.drawCascadeShoulderRock(
          ctx,
          lip.x + nx * shoulderOff,
          lip.y + ny * shoulderOff - 1,
          i === 0 ? 9.5 : 11.0,
          i === 0 ? 5.2 : 5.8,
          -0.25,
          i === 0
        );
        this.drawCascadeShoulderRock(
          ctx,
          lip.x - nx * shoulderOff,
          lip.y - ny * shoulderOff + 2,
          i === 0 ? 10.5 : 12.0,
          i === 0 ? 5.6 : 6.2,
          0.18,
          i === 0
        );

        // 6b) 叠瀑半透明轻纱白练主水幕（先平出唇口再陡直垂落，呈现清晰 3D 台阶跌落感！）
        const veilTopHalf = lipW * 0.44;
        const veilBotHalf = footW * 0.40;
        const sheetGrad = ctx.createLinearGradient(lip.x, lip.y, foot.x, foot.y);
        const sheetPeak = lerp(0.34, 0.62, flow);
        sheetGrad.addColorStop(0.0, nf > 0.45 ? `rgba(218, 238, 255, ${(sheetPeak * 0.85).toFixed(3)})` : `rgba(255, 255, 255, ${sheetPeak.toFixed(3)})`);
        sheetGrad.addColorStop(0.55, nf > 0.45 ? `rgba(196, 228, 252, ${(sheetPeak * 0.60).toFixed(3)})` : `rgba(232, 252, 255, ${(sheetPeak * 0.72).toFixed(3)})`);
        sheetGrad.addColorStop(1.0, 'rgba(232, 252, 255, 0)');

        // 控制点朝外上方略微挑出再陡直下坠，制造“跃出岩坎垂直跌落”的抛物弧度！
        const archCtrlX = (lip.x + foot.x) * 0.5 - 6;
        const archCtrlY = lip.y + (foot.y - lip.y) * 0.28;

        ctx.fillStyle = sheetGrad;
        ctx.beginPath();
        ctx.moveTo(lip.x + nx * veilTopHalf, lip.y + ny * veilTopHalf);
        ctx.lineTo(lip.x - nx * veilTopHalf, lip.y - ny * veilTopHalf);
        ctx.quadraticCurveTo(
          archCtrlX - nx * veilBotHalf,
          archCtrlY - ny * veilBotHalf,
          foot.x - nx * veilBotHalf,
          foot.y - ny * veilBotHalf
        );
        ctx.lineTo(foot.x + nx * veilBotHalf, foot.y + ny * veilBotHalf);
        ctx.quadraticCurveTo(
          archCtrlX + nx * veilBotHalf,
          archCtrlY + ny * veilBotHalf,
          lip.x + nx * veilTopHalf,
          lip.y + ny * veilTopHalf
        );
        ctx.closePath();
        ctx.fill();

        // 6c) 7 缕粗细错落、抛物垂落的丝滑水帘丝（连续丝带 + 动态流动亮段，告别平铺斜虚线！）
        const strandCount = 7;
        for (let k = 0; k < strandCount; k++) {
          const u = (k / (strandCount - 1)) - 0.5; // -0.5 .. +0.5
          const jitter = (hash1(i * 31 + k * 7.3) - 0.5) * 0.08;
          const uTop = u * 0.84 + jitter;
          const uBot = u * 0.90 + jitter * 0.6;

          const sx = lip.x + nx * (lipW * uTop);
          const sy = lip.y + ny * (lipW * uTop);
          const ex = foot.x + nx * (footW * uBot);
          const ey = foot.y + ny * (footW * uBot);
          // 抛物线控制点：水平先行挑出，随后陡直下坠！
          const cx = lerp(sx, ex, 0.58) - 4.5;
          const cy = lerp(sy, ey, 0.28);

          const isCore = Math.abs(u) < 0.22;
          const shimmer = 0.68 + 0.32 * Math.sin(this.cascadePhase * 0.22 + k * 1.9 + i * 2.7);
          const baseA = lerp(0.40, 0.88, flow) * (isCore ? 1.0 : 0.72) * shimmer;

          const vg = ctx.createLinearGradient(sx, sy, ex, ey);
          vg.addColorStop(0.0, nf > 0.45 ? `rgba(226, 242, 255, ${(baseA * 0.82).toFixed(3)})` : `rgba(255, 255, 255, ${baseA.toFixed(3)})`);
          vg.addColorStop(0.62, nf > 0.45 ? `rgba(202, 232, 255, ${(baseA * 0.64).toFixed(3)})` : `rgba(236, 253, 255, ${(baseA * 0.78).toFixed(3)})`);
          vg.addColorStop(1.0, 'rgba(236, 253, 255, 0)');

          // 柔白连续瀑布丝带
          ctx.strokeStyle = vg;
          ctx.lineWidth = (isCore ? 2.5 : 1.55) * lerp(0.75, 1.18, flow);
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.quadraticCurveTo(cx, cy, ex, ey);
          ctx.stroke();

          // 叠加一小段快速下坠的亮白水花流光（动态质感！）
          const dropT = ((this.cascadePhase * (0.022 + (k % 3) * 0.004) + k * 0.29 + i * 0.41) % 1);
          const t0 = clamp(dropT - 0.24, 0, 1);
          const t1 = clamp(dropT, 0, 1);
          if (t1 - t0 > 0.05) {
            const evalQ = (q) => {
              const mq = 1 - q;
              return {
                x: mq * mq * sx + 2 * mq * q * cx + q * q * ex,
                y: mq * mq * sy + 2 * mq * q * cy + q * q * ey,
              };
            };
            const q0 = evalQ(t0);
            const qM = evalQ((t0 + t1) * 0.5);
            const q1 = evalQ(t1);
            ctx.strokeStyle = nf > 0.45
              ? `rgba(236, 246, 255, ${(baseA * 0.78).toFixed(3)})`
              : `rgba(255, 255, 255, ${(baseA * 0.92).toFixed(3)})`;
            ctx.lineWidth = (isCore ? 2.2 : 1.45) * lerp(0.78, 1.15, flow);
            ctx.beginPath();
            ctx.moveTo(q0.x, q0.y);
            ctx.quadraticCurveTo(qM.x, qM.y, q1.x, q1.y);
            ctx.stroke();
          }
        }

        // 6d) 唇口跃水处的柔和亮白卷沫眉弧（严锁唇口宽度内）
        ctx.strokeStyle = nf > 0.45
          ? `rgba(228, 244, 255, ${lerp(0.45, 0.78, flow).toFixed(2)})`
          : `rgba(255, 255, 255, ${lerp(0.58, 0.92, flow).toFixed(2)})`;
        ctx.lineWidth = 2.0 * lerp(0.8, 1.15, flow);
        ctx.beginPath();
        ctx.moveTo(lip.x + nx * veilTopHalf * 0.88, lip.y + ny * veilTopHalf * 0.88);
        ctx.quadraticCurveTo(lip.x - 1.5, lip.y + 1.5 + Math.sin(t * 5.2 + i) * 0.8, lip.x - nx * veilTopHalf * 0.88, lip.y - ny * veilTopHalf * 0.88);
        ctx.stroke();

        // 6d-2) v1.5 冰封低温时在两级叠瀑岩坎唇口垂挂晶莹半透明冰凌
        if (this.iceCover > 0.14) {
          const icA = clamp(smoothstep(0.14, 0.55, this.iceCover), 0, 1);
          const icCount = 6;
          for (let icIdx = 0; icIdx < icCount; icIdx++) {
            const u = (icIdx / (icCount - 1)) - 0.5;
            const ix = lip.x + nx * (lipW * u * 0.86);
            const iy = lip.y + ny * (lipW * u * 0.86) + 1;
            const ilen = (5.5 + hash1(i * 41 + icIdx * 11.7) * 9.5) * icA;
            const iw = 1.6 + hash1(i * 19 + icIdx * 5.3) * 1.4;
            ctx.fillStyle = nf > 0.45
              ? `rgba(206, 232, 255, ${(icA * 0.80).toFixed(3)})`
              : `rgba(238, 251, 255, ${(icA * 0.88).toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(ix - iw, iy);
            ctx.lineTo(ix + iw, iy);
            ctx.lineTo(ix + 0.4, iy + ilen);
            ctx.closePath();
            ctx.fill();
          }
        }

        // 6e) 跌落入潭处的三簇蓬松白沫云枕 + 细碎跳跃水珠（水瀑撞潭的立体收尾！）
        const foamScale = lerp(0.74, 1.16, flow);
        const pillows = [
          { ox:  0, oy:  0, rx: (15 + i * 3) * foamScale, ry: (6.2 + i * 1.0) * foamScale, a: 0.86 },
          { ox: -10, oy: 4, rx: (11 + i * 2) * foamScale, ry: (4.8 + i * 0.8) * foamScale, a: 0.66 },
          { ox:  9, oy: -3, rx: (10 + i * 2) * foamScale, ry: (4.4 + i * 0.7) * foamScale, a: 0.62 },
        ];
        for (let p = 0; p < pillows.length; p++) {
          const pw = pillows[p];
          const px = foot.x + pw.ox + Math.sin(t * 4.5 + p + i) * 1.0;
          const py = foot.y + pw.oy + Math.cos(t * 4.0 + p) * 0.7;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(-0.18);
          ctx.scale(pw.rx, pw.ry);
          const fg = ctx.createRadialGradient(0, 0, 0.05, 0, 0, 1);
          fg.addColorStop(0, nf > 0.45
            ? `rgba(228, 244, 255, ${(pw.a * 0.82).toFixed(2)})`
            : `rgba(255, 255, 255, ${pw.a.toFixed(2)})`);
          fg.addColorStop(0.58, `rgba(232, 252, 255, ${(pw.a * 0.42).toFixed(2)})`);
          fg.addColorStop(1, 'rgba(232, 252, 255, 0)');
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(0, 0, 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // 7) 错落手绘水彩流丝（按真实弧长连续采样，中快岸慢、长短不一、横向柔摆、两端羽化渐隐，彻底告别三车道公路虚线！）
      const arcSamples = [];
      let totalArc = 0;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const prev = pts[Math.max(0, i - 1)];
        const next = pts[Math.min(pts.length - 1, i + 1)];
        if (i > 0) totalArc += Math.hypot(p.x - prev.x, p.y - prev.y);
        const dx = next.x - prev.x;
        const dy = next.y - prev.y;
        const len = Math.hypot(dx, dy) || 1;
        arcSamples.push({
          s: totalArc,
          x: p.x,
          y: p.y,
          nx: -dy / len,
          ny: dx / len,
          w: waterWidths[i],
        });
      }

      const evalArc = (sQuery) => {
        const sq = clamp(sQuery, 0, totalArc);
        let lo = 0;
        for (let i = 0; i < arcSamples.length - 1; i++) {
          if (arcSamples[i + 1].s >= sq) { lo = i; break; }
        }
        const a = arcSamples[lo];
        const b = arcSamples[Math.min(arcSamples.length - 1, lo + 1)];
        const span = Math.max(0.001, b.s - a.s);
        const u = clamp((sq - a.s) / span, 0, 1);
        return {
          x: lerp(a.x, b.x, u),
          y: lerp(a.y, b.y, u),
          nx: lerp(a.nx, b.nx, u),
          ny: lerp(a.ny, b.ny, u),
          w: lerp(a.w, b.w, u),
        };
      };

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let r = 0; r < this.currentRibbons.length; r++) {
        const rb = this.currentRibbons[r];
        const headS = (rb.sOffset * totalArc + this.cascadePhase * rb.speedMul) % totalArc;
        const tailS = headS - rb.length;
        if (tailS < 18 || headS > totalArc - 8) continue;
        // 避开两级垂直跌落水帘段，让瀑布垂落丝与平流河面水丝各司其职
        const midS = (headS + tailS) * 0.5;
        if ((midS > 66 && midS < 126) || (midS > 240 && midS < 312)) continue;

        const segs = 5;
        const rPts = [];
        for (let k = 0; k <= segs; k++) {
          const sCur = lerp(tailS, headS, k / segs);
          const sm = evalArc(sCur);
          const latShift = rb.lat + Math.sin(sCur * rb.wobbleFreq + rb.phase + t * 1.1) * rb.wobbleAmp;
          const off = sm.w * latShift;
          rPts.push({ x: sm.x + sm.nx * off, y: sm.y + sm.ny * off });
        }

        const p0 = rPts[0];
        const pN = rPts[rPts.length - 1];
        const peakA = rb.alpha * lerp(0.55, 1.0, flow);
        const sg = ctx.createLinearGradient(p0.x, p0.y, pN.x, pN.y);
        if (nf > 0.45) {
          sg.addColorStop(0, 'rgba(208, 234, 255, 0)');
          sg.addColorStop(0.35, `rgba(214, 238, 255, ${(peakA * 0.72).toFixed(3)})`);
          sg.addColorStop(0.75, `rgba(226, 244, 255, ${(peakA * 0.56).toFixed(3)})`);
          sg.addColorStop(1, 'rgba(208, 234, 255, 0)');
        } else if (rb.isGlaze) {
          sg.addColorStop(0, 'rgba(220, 252, 254, 0)');
          sg.addColorStop(0.42, `rgba(226, 254, 255, ${peakA.toFixed(3)})`);
          sg.addColorStop(1, 'rgba(220, 252, 254, 0)');
        } else {
          sg.addColorStop(0, 'rgba(252, 255, 254, 0)');
          sg.addColorStop(0.32, `rgba(252, 255, 254, ${peakA.toFixed(3)})`);
          sg.addColorStop(0.76, `rgba(242, 254, 255, ${(peakA * 0.72).toFixed(3)})`);
          sg.addColorStop(1, 'rgba(252, 255, 254, 0)');
        }

        ctx.strokeStyle = sg;
        ctx.lineWidth = rb.width * lerp(0.80, 1.16, flow);
        ctx.beginPath();
        Art.traceOrganicRidge(ctx, rPts, true);
        ctx.stroke();
      }

      // 8) 岸缘轻柔断续的水光拍岸细丝（分段羽化，替代生硬长铁丝边线）
      for (let e = 0; e < 7; e++) {
        const sStart = lerp(190, totalArc - 90, e / 6.5) + ((this.cascadePhase * 0.42 + e * 31) % 68);
        const sEnd = sStart + 30 + (e % 3) * 14;
        if (sEnd > totalArc - 10) continue;
        const sideSign = e % 2 === 0 ? -0.45 : 0.45;
        const a0 = evalArc(sStart);
        const a1 = evalArc((sStart + sEnd) * 0.5);
        const a2 = evalArc(sEnd);
        const x0 = a0.x + a0.nx * a0.w * sideSign, y0 = a0.y + a0.ny * a0.w * sideSign;
        const x1 = a1.x + a1.nx * a1.w * sideSign, y1 = a1.y + a1.ny * a1.w * sideSign;
        const x2 = a2.x + a2.nx * a2.w * sideSign, y2 = a2.y + a2.ny * a2.w * sideSign;
        const eg = ctx.createLinearGradient(x0, y0, x2, y2);
        const ea = (nf > 0.45 ? 0.22 : 0.34) * lerp(0.65, 1.0, flow);
        eg.addColorStop(0, 'rgba(244, 254, 252, 0)');
        eg.addColorStop(0.5, `rgba(244, 254, 252, ${ea.toFixed(3)})`);
        eg.addColorStop(1, 'rgba(244, 254, 252, 0)');
        ctx.strokeStyle = eg;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(x1, y1, x2, y2);
        ctx.stroke();
      }

      // 8b) 精准贴合左/右河岸的切面水彩湿石与舒展水畔芦草簇（零河心穿帮、手绘质感与主场景岩石统一！）
      const windLean = clamp(sim.wind * 0.008, -2.8, 2.8);
      for (let i = 0; i < this.shoreDetails.length; i++) {
        const sd = this.shoreDetails[i];
        if (sd.stone) {
          const { x, y, rw, rh, tilt, seed } = sd;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(tilt);

          // 湿润岸泥贴地阴影
          ctx.fillStyle = 'rgba(34, 64, 54, 0.26)';
          ctx.beginPath();
          ctx.ellipse(1.8, rh * 0.42, rw * 1.06, rh * 0.50, 0, 0, Math.PI * 2);
          ctx.fill();

          // 不规则切面水彩河岸石多边形
          const sp = [
            [-rw * 0.96, rh * 0.30],
            [-rw * 0.74, -rh * 0.56],
            [-rw * 0.12, -rh * 0.92],
            [rw * 0.52, -rh * 0.64],
            [rw * 0.96, rh * 0.20],
            [rw * 0.46, rh * 0.56],
            [-rw * 0.54, rh * 0.54],
          ];
          const rg = ctx.createLinearGradient(-rw, -rh, rw, rh);
          rg.addColorStop(0, '#dde1de');
          rg.addColorStop(0.52, '#b2bec6');
          rg.addColorStop(1, '#7c8e9c');
          ctx.fillStyle = rg;
          ctx.beginPath();
          sp.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
          ctx.closePath();
          ctx.fill();

          // 右下清透冷青背光切面
          ctx.fillStyle = 'rgba(58, 78, 104, 0.24)';
          ctx.beginPath();
          ctx.moveTo(sp[2][0], sp[2][1]);
          ctx.lineTo(sp[3][0], sp[3][1]);
          ctx.lineTo(sp[4][0], sp[4][1]);
          ctx.lineTo(sp[5][0], sp[5][1]);
          ctx.lineTo(0, rh * 0.08);
          ctx.closePath();
          ctx.fill();

          // 极克制的石肩微苔
          ctx.fillStyle = 'rgba(112, 156, 88, 0.64)';
          ctx.beginPath();
          ctx.moveTo(sp[1][0] * 0.85, sp[1][1] * 0.85);
          ctx.quadraticCurveTo(sp[2][0], sp[2][1] * 1.02, sp[2][0] + rw * 0.35, sp[2][1] + rh * 0.36);
          ctx.quadraticCurveTo(-rw * 0.2, -rh * 0.1, sp[1][0] * 0.85, sp[1][1] * 0.85);
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = 'rgba(62, 72, 86, 0.36)';
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          sp.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
          ctx.closePath();
          ctx.stroke();

          // 伴生圆润小碎石（聚散呼应）
          if (sd.pebble) {
            const px = (seed % 2 === 0 ? 1 : -1) * (rw + 5.5);
            const py = rh * 0.34;
            ctx.fillStyle = '#bcc4c8';
            ctx.beginPath();
            ctx.ellipse(px, py, 4.4, 2.5, 0.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = 'rgba(62, 72, 86, 0.30)';
            ctx.lineWidth = 0.7;
            ctx.stroke();
          }
          ctx.restore();
        }

        // 舒展自然的岸边多色弯曲芦草簇（贴在石后/岸边，而非插在石头正中央！）
        const reedBaseX = sd.x + (sd.stone ? sd.side * 5.5 : 0);
        const reedBaseY = sd.y + (sd.stone ? 2.5 : 1.0);
        ctx.lineCap = 'round';
        for (let b = 0; b < sd.reeds; b++) {
          const frac = (b / Math.max(1, sd.reeds - 1)) - 0.5;
          const bx = reedBaseX + frac * 11 + (hash1(sd.seed + b * 3.7) - 0.5) * 2.5;
          const by = reedBaseY + (hash1(sd.seed + b * 5.3) - 0.5) * 2.2;
          const hBlade = 7.5 + hash1(sd.seed + b * 9.1) * 7.5;
          const fan = frac * 11 + windLean + Math.sin(t * 2.4 + sd.seed + b) * 1.1;
          ctx.strokeStyle = b % 2 === 0 ? 'rgba(68, 122, 70, 0.78)' : 'rgba(104, 152, 78, 0.72)';
          ctx.lineWidth = b % 3 === 0 ? 1.45 : 1.15;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.quadraticCurveTo(bx + fan * 0.42, by - hBlade * 0.62, bx + fan, by - hBlade);
          ctx.stroke();
        }
      }

      // 8c) v1.8.3 沿天池叠瀑奔涌冲向水车木坊的手绘水彩流冰块
      if (this.cascadeIce.length > 0) {
        for (let i = 0; i < this.cascadeIce.length; i++) {
          const ci = this.cascadeIce[i];
          ctx.save();
          ctx.globalAlpha = clamp(ci.alpha, 0, 1) * 0.92;
          ctx.translate(ci.x, ci.y);
          // 轻微顺水白沫尾波
          ctx.strokeStyle = nf > 0.45 ? 'rgba(208, 234, 255, 0.45)' : 'rgba(255, 255, 255, 0.65)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(0, 0, ci.r * 1.18, -0.6, 1.4);
          ctx.stroke();

          ctx.rotate(ci.angle);
          ctx.fillStyle = nf > 0.45 ? 'rgba(26, 56, 92, 0.34)' : 'rgba(38, 96, 118, 0.24)';
          ctx.beginPath();
          ci.poly.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x + 1.2, pt.y + 2.4) : ctx.lineTo(pt.x + 1.2, pt.y + 2.4)));
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = nf > 0.45 ? 'rgba(202, 230, 255, 0.92)' : 'rgba(240, 252, 255, 0.94)';
          ctx.strokeStyle = nf > 0.45 ? 'rgba(114, 162, 206, 0.62)' : 'rgba(104, 156, 180, 0.56)';
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ci.poly.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
          ctx.beginPath();
          ctx.ellipse(-ci.r * 0.2, -ci.r * 0.14, ci.r * 0.34, ci.r * 0.18, -0.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      ctx.restore(); // 结束地形剪裁，让水雾轻盈飘浮于叠瀑上方

      // 9) 两级跌水潭腾起的柔白水雾（不受前景裁剪，轻盈飘散在叠瀑上空）
      if (this.waterfallMist.length > 0 && mistStamp) {
        ctx.save();
        for (let i = 0; i < this.waterfallMist.length; i++) {
          const wm = this.waterfallMist[i];
          const a = Math.sin((wm.life / wm.maxLife) * Math.PI) * 0.48 * flow;
          ctx.globalAlpha = a;
          const sz = wm.r * 3.1;
          ctx.drawImage(mistStamp, wm.x - sz * 0.5, wm.y - sz * 0.5, sz, sz);
        }
        ctx.globalAlpha = 1.0;
        ctx.restore();
      }

      if (this.icicleDrips.length > 0) {
        ctx.save();
        for (let i = 0; i < this.icicleDrips.length; i++) {
          const d = this.icicleDrips[i];
          const a = clamp(d.life / d.maxLife, 0, 1) * 0.85;
          ctx.fillStyle = `rgba(226, 248, 255, ${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(d.x, d.y, 1.3, 2.6, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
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
