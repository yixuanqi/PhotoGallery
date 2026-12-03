// valleySim.js — 横版长卷微气候物理内核 v0.4（固定世界坐标系 2800×960 / 区域可扩展 / 聚散林群）
(function (global) {
  'use strict';

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function hash1(n) {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  // 独立于浏览器窗口的固定世界画卷尺寸（后续横向扩充新地貌只需增加 worldW 并追加区块配置）
  const WORLD_CONFIG = {
    width: 2800,
    height: 960,
    seaY: 735,
    shoreStartX: 520,   // 海床开始抬升为沙滩的起点
    landStartX: 760,    // 沙滩平缓过渡为草坡的位置
    // 可扩展地标锚点（世界像素坐标）
    landmarks: {
      pierX: 625,
      creekMouthX: 735,
      lighthouseX: 785,
      bakeryX: 885,
      bridgeX: 980,
      stallX: 1148,
      cottageX: 1220,
      barnX: 1465,
      windmillX: 1715,
      bellTowerX: 1895,
      forestStartX: 1942,
    },
  };

  class ValleySim {
    constructor(audio) {
      this.config = WORLD_CONFIG;
      this.w = WORLD_CONFIG.width;
      this.h = WORLD_CONFIG.height;
      this.audio = audio;
      this.time = 0;

      this.shake = 0;
      this.flash = 0;

      this.wind = 20;
      this.targetWind = 20;

      this.sun = {
        x: 420,
        y: 190,
        r: 40,
        grabbed: false,
      };

      this.clouds = [];
      this.nextCloudId = 1;

      this.steamWisps = [];
      this.raindrops = [];
      this.snowflakes = [];
      this.splashes = [];
      this.embers = [];
      this.smokePuffs = [];
      this.chimneySmoke = [];
      this.windRibbons = [];
      this.lightningBolts = [];

      this.wheat = [];
      this.trees = [];
      this.boat = { x: 350, vx: 0, tilt: 0 };
      this.windmillAngle = 0;

      this.temperature = 0.56;
      this.rainAudioLevel = 0;
      this.activeFireCount = 0;
      this.wheatWavePhase = 0;
      this._chimneyTimer = 0;
      this._evapCloudAccum = 0;

      this.initWorld();
    }

    /** 固定世界坐标下的连续海床—沙滩—山谷—林坡轮廓（含溪谷微凹，零垂直切墙） */
    getGroundY(x) {
      const cx = clamp(x, 0, this.w);
      const seaY = this.config.seaY;

      // 1) 深海海底 -> 浅滩缓坡（0 ~ 820）
      if (cx < 820) {
        if (cx <= 440) return seaY + 54;
        const t = (cx - 440) / 380;
        const s = t * t * (3 - 2 * t);
        return lerp(seaY + 54, 672, s);
      }

      // 2) 中央山谷起伏田野与村落（820 ~ 1920）
      let baseY;
      if (cx < 1920) {
        const t = (cx - 820) / 1100;
        const roll = Math.sin(t * Math.PI * 2.1 + 0.25) * 22;
        baseY = 672 - t * 32 + roll;
      } else {
        // 3) 右侧林山渐升坡（1920 ~ 2800）
        const t = (cx - 1920) / 880;
        const undul = Math.sin(t * Math.PI * 2.4) * 14;
        baseY = 640 - Math.pow(t, 1.2) * 155 + undul;
      }

      // 在石桥小溪处柔和下凹河谷（让山溪顺着凹谷自高向低穿桥入海）
      const creekDist = (cx - this.config.landmarks.bridgeX) / 52;
      const creekDip = 18 * Math.exp(-creekDist * creekDist);
      return baseY + creekDip;
    }

    getSeaY() {
      return this.config.seaY;
    }

    /** 保留空 resize 兼容，世界尺寸不再被浏览器窗口拉伸变形 */
    resize() {}

    initWorld() {
      this.time = 0;
      this.shake = 0;
      this.flash = 0;
      this.wind = 20;
      this.targetWind = 20;

      this.sun.x = 430;
      this.sun.y = 195;
      this.sun.grabbed = false;

      this.clouds = [];
      this.steamWisps = [];
      this.raindrops = [];
      this.snowflakes = [];
      this.splashes = [];
      this.embers = [];
      this.smokePuffs = [];
      this.chimneySmoke = [];
      this.windRibbons = [];
      this.lightningBolts = [];

      // 沿 2800 宽天空自然分布 5 朵性格各异的立体积云
      this.spawnCloud(560, 225, 0.45, 56);
      this.spawnCloud(1140, 185, 0.86, 78);
      this.spawnCloud(1680, 235, 0.48, 60);
      this.spawnCloud(2240, 195, 0.72, 70);
      this.spawnCloud(2580, 245, 0.38, 52);

      // 先生成有机聚散林群（所有树干 yOffset >= +3，确保牢牢扎根在草坡内、绝不浮空或压路）
      this.trees = [];
      // 农舍左后方院外一棵守护大樟树（稳稳立在篱笆外侧草坡上，周围留出开阔草地，不与麦田重叠）
      this.trees.push({
        x: 1114,
        layer: 0,
        yOffset: 6,
        kind: 'oak',
        scale: 0.96,
        baseTilt: -0.02,
        sway: 0,
        swayVel: 0,
        fire: 0,
        charred: 0,
        snow: 0,
        seed: 2.7,
      });

      const groves = [
        // 风车右侧林缘（避开风车右侧麦田 1775..1875）
        { cx: 2005, spread: 64, count: 6, kinds: ['oak', 'pine', 'cedar'], backBias: 0.52 },
        // 中坡松柏林簇
        { cx: 2195, spread: 100, count: 7, kinds: ['pine', 'cedar', 'oak'], backBias: 0.48 },
        // 远坡密林
        { cx: 2440, spread: 110, count: 8, kinds: ['pine', 'oak', 'cedar'], backBias: 0.52 },
        // 最右高山松林
        { cx: 2680, spread: 90, count: 6, kinds: ['pine', 'cedar'], backBias: 0.45 },
      ];
      let tIdx = 1;
      for (let g = 0; g < groves.length; g++) {
        const gv = groves[g];
        for (let i = 0; i < gv.count; i++) {
          const offset = (hash1(tIdx * 6.7 + 1.3) - 0.5) * 2 * gv.spread;
          const tx = clamp(gv.cx + offset, 1942, this.w - 40);
          const isBack = hash1(tIdx * 11.1) < gv.backBias;
          const kind = gv.kinds[Math.floor(hash1(tIdx * 13.7) * gv.kinds.length) % gv.kinds.length];
          this.trees.push({
            x: tx,
            layer: isBack ? 0 : 1,
            // 严格 >= +3，保证所有树干底部扎实种在草坡地形里
            yOffset: isBack ? 3 + hash1(tIdx * 4.9) * 10 : 14 + hash1(tIdx * 8.3) * 26,
            kind,
            scale: (isBack ? 0.74 : 0.90) + hash1(tIdx * 2.7) * 0.48,
            baseTilt: (hash1(tIdx * 19.3) - 0.5) * 0.08,
            sway: 0,
            swayVel: 0,
            fire: 0,
            charred: 0,
            snow: 0,
            seed: hash1(tIdx * 17.9) * 20,
          });
          tIdx++;
        }
      }
      this.trees.sort((a, b) => a.layer - b.layer || a.yOffset - b.yOffset);

      // 丰茂麦田（仅布置在建筑之间开阔向阳田块，深度严格在 +5 ~ +14 确保根部 100% 扎进绿草坡、绝不悬空；且自动避让所有树木）
      this.wheat = [];
      const wheatBands = [
        { start: 1325, end: 1406, count: 22 }, // 农舍晾衣绳右侧 -> 谷仓左侧
        { start: 1538, end: 1656, count: 28 }, // 谷仓干草垛右侧 -> 风车左侧
        { start: 1768, end: 1846, count: 20 }, // 风车右侧 -> 山坡钟楼广场前
      ];
      let wIdx = 0;
      for (let b = 0; b < wheatBands.length; b++) {
        const band = wheatBands[b];
        for (let i = 0; i < band.count; i++) {
          const f = i / Math.max(1, band.count - 1);
          const wx = lerp(band.start, band.end, f) + (hash1(wIdx * 3.7) - 0.5) * 7;
          // 空间防重叠硬约束：与任何树木水平距离必须 > 56px
          let overlapsTree = false;
          for (let ti = 0; ti < this.trees.length; ti++) {
            if (Math.abs(wx - this.trees[ti].x) < 56) {
              overlapsTree = true;
              break;
            }
          }
          if (overlapsTree) {
            wIdx++;
            continue;
          }
          this.wheat.push({
            x: wx,
            // 严格正偏移（+5 ~ +14）：彻底消灭麦子浮在半空中的问题，且保持在小径后方的田地上
            depthOffset: 5 + hash1(wIdx * 9.1) * 9,
            growth: 0.52 + hash1(wIdx * 5.3) * 0.36,
            hydration: 0.58 + hash1(wIdx * 7.1) * 0.20,
            bend: 0,
            bendVel: 0,
            snow: 0,
            seed: hash1(wIdx * 11.3) * 10,
          });
          wIdx++;
        }
      }
      this.wheat.sort((a, b) => a.depthOffset - b.depthOffset);

      this.boat = {
        x: 375,
        vx: 0,
        tilt: 0,
      };
    }

    buildCloudPuffs(seed) {
      const puffs = [];
      const basePositions = [-0.88, -0.46, 0.0, 0.48, 0.86];
      for (let i = 0; i < basePositions.length; i++) {
        const bx = basePositions[i] + (hash1(seed + i * 3.1) - 0.5) * 0.14;
        const by = 0.18 + (hash1(seed + i * 5.7) - 0.5) * 0.10;
        const br = 0.36 + hash1(seed + i * 7.3) * 0.16;
        puffs.push({ ox: bx, oy: by, r: br, tier: 0 });
      }
      const midPositions = [-0.70, -0.34, -0.05, 0.24, 0.54, 0.78];
      for (let i = 0; i < midPositions.length; i++) {
        const mx = midPositions[i] + (hash1(seed + 20 + i * 4.3) - 0.5) * 0.14;
        const my = -0.06 - Math.cos(mx * 1.4) * 0.14 + (hash1(seed + 20 + i * 6.1) - 0.5) * 0.10;
        const mr = 0.38 + (1 - Math.abs(mx) * 0.45) * 0.18 + hash1(seed + 20 + i * 8.9) * 0.08;
        puffs.push({ ox: mx, oy: my, r: mr, tier: 1 });
      }
      const topPositions = [-0.36, -0.06, 0.22, 0.46];
      for (let i = 0; i < topPositions.length; i++) {
        const tx = topPositions[i] + (hash1(seed + 50 + i * 2.9) - 0.5) * 0.12;
        const ty = -0.32 - (i === 1 ? 0.14 : 0.04) + (hash1(seed + 50 + i * 5.3) - 0.5) * 0.08;
        const tr = 0.32 + (i === 1 ? 0.14 : 0.04) + hash1(seed + 50 + i * 7.7) * 0.08;
        puffs.push({ ox: tx, oy: ty, r: tr, tier: 2 });
      }
      return puffs;
    }

    spawnCloud(x, y, moisture = 0.5, radius = 56) {
      const seed = Math.random() * 1000;
      const c = {
        id: this.nextCloudId++,
        x,
        y,
        vx: this.wind * 0.35,
        vy: 0,
        radius,
        moisture: clamp(moisture, 0.15, 1.45),
        grabbed: false,
        squeezing: false,
        squashX: 1,
        squashY: 1,
        rainTimer: 0,
        seed,
        puffs: this.buildCloudPuffs(seed),
      };
      this.clouds.push(c);
      return c;
    }

    /** 世界坐标命中检测（由 main.js 经 camera.screenToWorld 转换后传入） */
    hitTestSky(wx, wy) {
      for (let i = this.clouds.length - 1; i >= 0; i--) {
        const c = this.clouds[i];
        const dx = (wx - c.x) / (c.radius * 1.48);
        const dy = (wy - c.y) / (c.radius * 0.94);
        if (dx * dx + dy * dy <= 1.0) {
          return { type: 'cloud', target: c };
        }
      }
      const ds = Math.hypot(wx - this.sun.x, wy - this.sun.y);
      if (ds <= this.sun.r * 1.65) {
        return { type: 'sun', target: this.sun };
      }
      return null;
    }

    addWindGust(wx, wy, vx, vy) {
      const clampedVx = clamp(vx, -540, 540);
      this.wind = clamp(this.wind + clampedVx * 0.42, -340, 340);

      for (let i = 0; i < this.clouds.length; i++) {
        const c = this.clouds[i];
        if (c.grabbed) continue;
        const d = Math.hypot(c.x - wx, c.y - wy);
        if (d < 340) {
          const w = 1 - d / 340;
          c.vx += clampedVx * 0.48 * w;
          c.vy += clamp(vy, -180, 180) * 0.18 * w;
        }
      }

      if (this.windRibbons.length < 44) {
        this.windRibbons.push({
          x: wx,
          y: wy,
          vx: clampedVx * 0.72,
          vy: clamp(vy, -120, 120) * 0.35,
          life: 0.80,
          maxLife: 0.80,
          pts: [{ x: wx, y: wy }],
        });
      }

      if (this.audio && Math.abs(clampedVx) > 90 && Math.random() < 0.25) {
        this.audio.playWindSwipe(Math.min(1, Math.abs(clampedVx) / 420));
      }
    }

    triggerLightning(cloud) {
      if (!cloud) return;
      const startX = cloud.x + (Math.random() - 0.5) * cloud.radius * 0.6;
      const startY = cloud.y + cloud.radius * 0.32;
      const endX = clamp(startX + (Math.random() - 0.5) * 52, 30, this.w - 30);
      const endY = Math.min(this.getGroundY(endX), this.getSeaY());

      const segs = 10;
      const pts = [{ x: startX, y: startY }];
      for (let s = 1; s < segs; s++) {
        const f = s / segs;
        pts.push({
          x: lerp(startX, endX, f) + (Math.random() - 0.5) * 34,
          y: lerp(startY, endY, f),
        });
      }
      pts.push({ x: endX, y: endY });

      const bStart = pts[4];
      const branch = [
        { x: bStart.x, y: bStart.y },
        { x: bStart.x + (Math.random() > 0.5 ? 30 : -30), y: bStart.y + 42 },
        { x: bStart.x + (Math.random() > 0.5 ? 52 : -52), y: bStart.y + 80 },
      ];

      this.lightningBolts.push({ pts, branch, life: 0.36, maxLife: 0.36 });
      this.shake = 10;
      this.flash = 0.62;
      cloud.squashX = 1.24;
      cloud.squashY = 0.80;
      cloud.moisture = Math.max(0.25, cloud.moisture - 0.14);

      if (this.audio) this.audio.playThunder();

      let hitTree = false;
      for (let i = 0; i < this.trees.length; i++) {
        const tr = this.trees[i];
        if (Math.abs(tr.x - endX) < 56) {
          tr.fire = Math.min(1, tr.fire + 0.85);
          tr.snow = Math.max(0, tr.snow - 0.6);
          hitTree = true;
        }
      }
      if (!hitTree) {
        for (let i = 0; i < 12; i++) {
          this.splashes.push({
            x: endX + (Math.random() - 0.5) * 20,
            y: endY,
            vx: (Math.random() - 0.5) * 95,
            vy: -42 - Math.random() * 84,
            life: 0.45,
            maxLife: 0.45,
            hot: endX > this.config.landStartX,
          });
        }
      }
    }

    checkCloudMerges() {
      for (let i = 0; i < this.clouds.length; i++) {
        const a = this.clouds[i];
        for (let j = i + 1; j < this.clouds.length; j++) {
          const b = this.clouds[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < (a.radius + b.radius) * 0.60) {
            const keeper = a.grabbed ? a : b.grabbed ? b : a.radius >= b.radius ? a : b;
            const other = keeper === a ? b : a;
            keeper.x = lerp(keeper.x, other.x, 0.28);
            keeper.y = lerp(keeper.y, other.y, 0.28);
            keeper.radius = clamp(Math.hypot(keeper.radius, other.radius * 0.72), 48, 114);
            keeper.moisture = clamp(keeper.moisture + other.moisture * 0.75, 0.25, 1.48);
            keeper.squashX = 1.28;
            keeper.squashY = 0.76;

            const removeIdx = this.clouds.indexOf(other);
            if (removeIdx >= 0) this.clouds.splice(removeIdx, 1);
            if (this.audio) this.audio.playCloudMerge();
            return;
          }
        }
      }
    }

    update(dt) {
      this.time += dt;
      this.shake = Math.max(0, this.shake - dt * 28);
      this.flash = Math.max(0, this.flash - dt * 2.6);

      const sunLow = clamp((this.sun.y - 75) / 420, 0, 1);
      const targetTemp = clamp(0.18 + sunLow * 0.76, 0.12, 0.96);
      this.temperature += (targetTemp - this.temperature) * Math.min(1, dt * 2.2);

      this.wind += (this.targetWind - this.wind) * Math.min(1, dt * 1.15);

      // 农舍烟囱柔和炊烟（锚定世界坐标 cottageX）
      this._chimneyTimer += dt;
      if (this._chimneyTimer >= 0.24) {
        this._chimneyTimer = 0;
        const hx = this.config.landmarks.cottageX;
        const hy = this.getGroundY(hx) + 7;
        if (this.chimneySmoke.length < 40) {
          this.chimneySmoke.push({
            x: hx + 20,
            y: hy - 74,
            vx: this.wind * 0.28 + (Math.random() - 0.5) * 6,
            vy: -24 - Math.random() * 9,
            r: 5 + Math.random() * 2.8,
            life: 2.8 + Math.random() * 0.8,
            maxLife: 3.6,
          });
        }
      }

      // 太阳烤海面（x < 780, y > 240）-> 蒸腾白雾并凝结新云
      const sunOverSea = this.sun.x < 780 && this.sun.y > 240;
      if (sunOverSea && this.clouds.length < 10) {
        const heatPower = clamp((this.sun.y - 230) / 280, 0.15, 1);
        if (Math.random() < heatPower * dt * 14) {
          this.steamWisps.push({
            x: clamp(this.sun.x + (Math.random() - 0.5) * 150, 50, 720),
            y: this.getSeaY() - 2,
            vx: this.wind * 0.12 + (Math.random() - 0.5) * 14,
            vy: -44 - Math.random() * 36,
            r: 8 + Math.random() * 10,
            life: 2.0 + Math.random() * 0.8,
            maxLife: 2.8,
          });
        }
        this._evapCloudAccum += heatPower * dt;
        if (this._evapCloudAccum >= 2.2) {
          this._evapCloudAccum = 0;
          const cx = clamp(this.sun.x + (Math.random() - 0.5) * 90, 90, 740);
          const cy = clamp(185 + Math.random() * 120, 80, 360);
          const nc = this.spawnCloud(cx, cy, 0.54, 52);
          nc.squashX = 0.72;
          nc.squashY = 1.24;
        }
      }

      let activeRainRate = 0;
      const isCold = this.temperature < 0.34;

      for (let i = this.clouds.length - 1; i >= 0; i--) {
        const c = this.clouds[i];
        const targetSqX = c.squeezing ? 1.22 : 1.0;
        const targetSqY = c.squeezing ? 0.78 : 1.0;
        c.squashX += (targetSqX - c.squashX) * Math.min(1, dt * 10);
        c.squashY += (targetSqY - c.squashY) * Math.min(1, dt * 10);

        if (!c.grabbed) {
          c.vx += (this.wind * 0.42 - c.vx) * Math.min(1, dt * 2.2);
          c.vy += (0 - c.vy) * Math.min(1, dt * 3.0);
          c.x += c.vx * dt;
          c.y = clamp(c.y + c.vy * dt, 64, 460);

          if (c.x > this.w + c.radius * 1.8) c.x = -c.radius * 1.6;
          if (c.x < -c.radius * 1.8) c.x = this.w + c.radius * 1.6;
        }

        const pouring = c.squeezing || c.moisture > 0.94;
        if (pouring && c.moisture > 0.08) {
          const rate = c.squeezing ? 44 : 18;
          activeRainRate += c.squeezing ? 0.75 : 0.35;
          c.moisture -= (c.squeezing ? 0.18 : 0.042) * dt;
          c.radius = Math.max(28, c.radius - (c.squeezing ? 5.0 : 1.0) * dt);

          c.rainTimer += dt * rate;
          while (c.rainTimer >= 1) {
            c.rainTimer -= 1;
            const px = c.x + (Math.random() - 0.5) * c.radius * 1.6;
            const py = c.y + c.radius * 0.28;
            if (isCold) {
              if (this.snowflakes.length < 420) {
                this.snowflakes.push({
                  x: px,
                  y: py,
                  vx: this.wind * 0.35 + (Math.random() - 0.5) * 24,
                  vy: 62 + Math.random() * 38,
                  r: 2.3 + Math.random() * 2.2,
                  phase: Math.random() * Math.PI * 2,
                });
              }
            } else {
              if (this.raindrops.length < 520) {
                this.raindrops.push({
                  x: px,
                  y: py,
                  vx: this.wind * 0.55,
                  vy: 440 + Math.random() * 140,
                  len: 15 + Math.random() * 9,
                });
              }
            }
          }
        }

        if (c.moisture <= 0.08) {
          this.clouds.splice(i, 1);
        }
      }

      this.checkCloudMerges();
      this.rainAudioLevel = clamp(activeRainRate, 0, 1);

      for (let i = this.steamWisps.length - 1; i >= 0; i--) {
        const s = this.steamWisps[i];
        s.life -= dt;
        if (s.life <= 0) {
          this.steamWisps.splice(i, 1);
          continue;
        }
        s.x += (s.vx + this.wind * 0.15) * dt;
        s.y += s.vy * dt;
        s.r += dt * 7;
      }

      for (let i = this.chimneySmoke.length - 1; i >= 0; i--) {
        const cs = this.chimneySmoke[i];
        cs.life -= dt;
        if (cs.life <= 0) {
          this.chimneySmoke.splice(i, 1);
          continue;
        }
        cs.vx += (this.wind * 0.38 - cs.vx) * Math.min(1, dt * 2.5);
        cs.x += cs.vx * dt;
        cs.y += cs.vy * dt;
        cs.r += dt * 4.5;
      }

      for (let i = this.raindrops.length - 1; i >= 0; i--) {
        const rd = this.raindrops[i];
        rd.x += rd.vx * dt;
        rd.y += rd.vy * dt;
        const gy = Math.min(this.getGroundY(rd.x), this.getSeaY());
        if (rd.y >= gy) {
          this.onRainHit(rd.x, gy);
          this.raindrops.splice(i, 1);
        } else if (rd.x < -40 || rd.x > this.w + 40) {
          this.raindrops.splice(i, 1);
        }
      }

      for (let i = this.snowflakes.length - 1; i >= 0; i--) {
        const sf = this.snowflakes[i];
        sf.x += (sf.vx + Math.sin(this.time * 3 + sf.phase) * 22) * dt;
        sf.y += sf.vy * dt;
        const gy = Math.min(this.getGroundY(sf.x), this.getSeaY());
        if (sf.y >= gy) {
          this.onSnowHit(sf.x);
          this.snowflakes.splice(i, 1);
        } else if (sf.x < -40 || sf.x > this.w + 40) {
          this.snowflakes.splice(i, 1);
        }
      }

      // 积分推进麦浪行波相位，彻底杜绝风速变化时 sin(t * speed) 导致的剧烈闪烁
      const waveRate = 1.6 + clamp(Math.abs(this.wind) * 0.014, 0, 2.8);
      this.wheatWavePhase += waveRate * dt * (this.wind >= 0 ? 1 : -1);

      const hotBake = this.temperature > 0.72 ? (this.temperature - 0.72) * 0.45 : 0;
      for (let i = 0; i < this.wheat.length; i++) {
        const wh = this.wheat[i];
        const gust = this.wind * 0.0023 + Math.sin(this.time * 2.5 + wh.x * 0.022 + wh.seed) * 0.07;
        const targetBend = clamp(gust, -0.78, 0.78);
        wh.bendVel += (targetBend - wh.bend) * 26 * dt;
        wh.bendVel *= Math.pow(0.08, dt);
        wh.bend += wh.bendVel * dt;

        wh.hydration = clamp(wh.hydration - (0.014 + hotBake * 0.35) * dt, 0.05, 1);
        if (wh.hydration > 0.42 && wh.snow < 0.3) {
          wh.growth = clamp(wh.growth + 0.14 * dt, 0.18, 1.0);
        } else if (wh.hydration < 0.18) {
          wh.growth = clamp(wh.growth - 0.08 * dt, 0.18, 1.0);
        }
        if (this.temperature > 0.40 && wh.snow > 0) {
          wh.snow = Math.max(0, wh.snow - 0.22 * dt);
          wh.hydration = Math.min(1, wh.hydration + 0.15 * dt);
        }
      }

      let fires = 0;
      for (let i = 0; i < this.trees.length; i++) {
        const tr = this.trees[i];
        const targetSway = clamp(
          tr.baseTilt + this.wind * 0.0013 + Math.sin(this.time * 1.8 + tr.seed) * 0.026,
          -0.40,
          0.40
        );
        tr.swayVel += (targetSway - tr.sway) * 16 * dt;
        tr.swayVel *= Math.pow(0.12, dt);
        tr.sway += tr.swayVel * dt;

        if (tr.fire > 0.05) {
          fires++;
          tr.charred = Math.min(1, tr.charred + 0.15 * dt);
          if (Math.random() < tr.fire * dt * 16 && this.embers.length < 150) {
            const gy = this.getGroundY(tr.x) + tr.yOffset;
            this.embers.push({
              x: tr.x + (Math.random() - 0.5) * 24,
              y: gy - 26 - Math.random() * 34 * tr.scale,
              vx: this.wind * 0.45 + (Math.random() - 0.5) * 28,
              vy: -58 - Math.random() * 48,
              life: 0.7 + Math.random() * 0.6,
              maxLife: 1.3,
            });
          }
          if (tr.fire > 0.45 && Math.random() < dt * 0.65) {
            const dir = this.wind >= 0 ? 1 : -1;
            const neighbor = this.trees[i + dir] || this.trees[i - dir];
            if (neighbor && Math.abs(neighbor.x - tr.x) < 180 && neighbor.fire < 0.2 && neighbor.snow < 0.25) {
              neighbor.fire = Math.min(1, neighbor.fire + 0.35);
            }
          }
          if (tr.charred > 0.92) {
            tr.fire = Math.max(0, tr.fire - 0.18 * dt);
          }
        } else if (tr.charred > 0 && this.temperature > 0.35) {
          tr.charred = Math.max(0, tr.charred - 0.015 * dt);
        }

        if (this.temperature > 0.40 && tr.snow > 0) {
          tr.snow = Math.max(0, tr.snow - 0.20 * dt);
        }
      }
      this.activeFireCount = fires;

      this.windmillAngle += (0.55 + Math.abs(this.wind) * 0.032) * dt * (this.wind >= 0 ? 1 : -1);

      const boatHome = 375;
      this.boat.vx += (this.wind * 0.16 + (boatHome - this.boat.x) * 0.55 - this.boat.vx * 1.8) * dt;
      this.boat.x = clamp(this.boat.x + this.boat.vx * dt, 90, 560);
      this.boat.tilt += (clamp(this.wind * 0.0016, -0.26, 0.26) - this.boat.tilt) * Math.min(1, dt * 4);

      this.updateTransientParticles(dt);

      if (this.audio) {
        this.audio.update(this.wind, this.rainAudioLevel, this.activeFireCount);
      }
    }

    onRainHit(x, y) {
      if (this.splashes.length < 85 && Math.random() < 0.32) {
        this.splashes.push({
          x,
          y,
          vx: (Math.random() - 0.5) * 35,
          vy: -20 - Math.random() * 25,
          life: 0.28,
          maxLife: 0.28,
          hot: false,
        });
      }
      for (let i = 0; i < this.wheat.length; i++) {
        const wh = this.wheat[i];
        if (Math.abs(wh.x - x) < 26) {
          wh.hydration = Math.min(1, wh.hydration + 0.14);
          wh.growth = Math.min(1, wh.growth + 0.045);
        }
      }
      for (let i = 0; i < this.trees.length; i++) {
        const tr = this.trees[i];
        if (Math.abs(tr.x - x) < 42) {
          if (tr.fire > 0) {
            tr.fire = Math.max(0, tr.fire - 0.18);
            if (this.smokePuffs.length < 95) {
              this.smokePuffs.push({
                x: tr.x + (Math.random() - 0.5) * 16,
                y: y - 26,
                vx: this.wind * 0.2,
                vy: -38,
                r: 7,
                life: 0.9,
                maxLife: 0.9,
                white: true,
              });
            }
          } else if (tr.charred > 0) {
            tr.charred = Math.max(0, tr.charred - 0.08);
          }
        }
      }
    }

    onSnowHit(x) {
      for (let i = 0; i < this.wheat.length; i++) {
        if (Math.abs(this.wheat[i].x - x) < 26) {
          this.wheat[i].snow = Math.min(1, this.wheat[i].snow + 0.09);
        }
      }
      for (let i = 0; i < this.trees.length; i++) {
        if (Math.abs(this.trees[i].x - x) < 42) {
          this.trees[i].snow = Math.min(1, this.trees[i].snow + 0.10);
          this.trees[i].fire = Math.max(0, this.trees[i].fire - 0.12);
        }
      }
    }

    /** 判断某世界 X 坐标上空是否正在下雨（供村民打伞/欢呼/躲雨精准感知） */
    isRainingAt(x) {
      for (let i = 0; i < this.clouds.length; i++) {
        const c = this.clouds[i];
        if ((c.squeezing || c.moisture > 0.94) && Math.abs(c.x - x) < c.radius * 1.35) {
          return this.temperature >= 0.34;
        }
      }
      return false;
    }

    /** 获取当前麦田平均含水量与成熟丛列表 */
    getWheatStats() {
      let hydSum = 0;
      let ripeCount = 0;
      let thirstyCount = 0;
      for (let i = 0; i < this.wheat.length; i++) {
        const wh = this.wheat[i];
        hydSum += wh.hydration;
        if (wh.growth > 0.72 && wh.snow < 0.35) ripeCount++;
        if (wh.hydration < 0.34) thirstyCount++;
      }
      const n = Math.max(1, this.wheat.length);
      return {
        avgHydration: hydSum / n,
        ripeCount,
        thirstyCount,
      };
    }

    updateTransientParticles(dt) {
      for (let i = this.windRibbons.length - 1; i >= 0; i--) {
        const rb = this.windRibbons[i];
        rb.life -= dt;
        if (rb.life <= 0) {
          this.windRibbons.splice(i, 1);
          continue;
        }
        rb.x += rb.vx * dt;
        rb.y += (rb.vy + Math.sin(this.time * 9 + i) * 18) * dt;
        rb.pts.push({ x: rb.x, y: rb.y });
        if (rb.pts.length > 14) rb.pts.shift();
      }

      for (let i = this.lightningBolts.length - 1; i >= 0; i--) {
        this.lightningBolts[i].life -= dt;
        if (this.lightningBolts[i].life <= 0) this.lightningBolts.splice(i, 1);
      }

      for (let i = this.splashes.length - 1; i >= 0; i--) {
        const sp = this.splashes[i];
        sp.life -= dt;
        if (sp.life <= 0) {
          this.splashes.splice(i, 1);
          continue;
        }
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 180 * dt;
      }

      for (let i = this.embers.length - 1; i >= 0; i--) {
        const em = this.embers[i];
        em.life -= dt;
        if (em.life <= 0) {
          this.embers.splice(i, 1);
          continue;
        }
        em.x += em.vx * dt;
        em.y += em.vy * dt;
      }

      for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
        const sm = this.smokePuffs[i];
        sm.life -= dt;
        if (sm.life <= 0) {
          this.smokePuffs.splice(i, 1);
          continue;
        }
        sm.x += sm.vx * dt;
        sm.y += sm.vy * dt;
        sm.r += dt * 9;
      }
    }
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.ValleySim = ValleySim;
  global.WeatherValley.WORLD_CONFIG = WORLD_CONFIG;
})(window);
