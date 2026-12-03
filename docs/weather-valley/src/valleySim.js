// valleySim.js — 横版长卷微气候物理内核 v0.4（固定世界坐标系 2800×960 / 区域可扩展 / 聚散林群）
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

  // 独立于浏览器窗口的固定世界画卷尺寸（后续横向扩充新地貌只需增加 worldW 并追加区块配置）
  const WORLD_CONFIG = {
    width: 4200,
    height: 960,
    seaY: 735,
    shoreStartX: 520,   // 海床开始抬升为沙滩的起点
    landStartX: 760,    // 沙滩平缓过渡为草坡的位置
    alpineStartX: 2760, // 森林向高山岩坡与雪峰过渡的起点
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
      cairnX: 3190,      // 高山垭口玛尼石堆与风幡
      waterfallX: 3222,  // 高山湖西侧泄水飞瀑口
      alpineLakeX: 3410, // 高山天池中心
      alpineHutX: 3632,  // 雪山石木气象小屋
      snowPeakX: 3932,   // 东侧主雪峰峰顶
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
        x: 430,
        y: 195,
        r: 40,
        grabbed: false,
      };

      this.moon = {
        x: 1120,
        y: 780,
        r: 34,
        grabbed: false,
      };

      // 昼夜光影与月亮微潮汐状态
      this.isNight = false;
      this.nightFactor = 0;   // 0=白昼, 1=深邃星夜
      this.duskFactor = 0;    // 0..1 黄昏火烧云 / 破晓晨曦强度
      this.tideOffset = 0;    // -15(涨潮漫滩) .. +13(退潮露贝壳与潮池)

      this.clouds = [];
      this.nextCloudId = 1;

      this.steamWisps = [];
      this.cloudWisps = [];
      this.raindrops = [];
      this.snowflakes = [];
      this.splashes = [];
      this.embers = [];
      this.smokePuffs = [];
      this.chimneySmoke = [];
      this.windRibbons = [];
      this.lightningBolts = [];
      // v1.6 水面雨纹、微旋风玩具感与快速交叉划风追踪
      this.waterRipples = [];
      this.whirlwinds = [];
      this._windSwipeHistory = [];
      this._whirlwindCooldown = 0;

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
      // 高寒雪峰地形雨与融雪帧计数器（供 AlpineHydrology 消费）
      this.alpineRainHits = 0;
      this.alpineSnowHits = 0;
      this.orographicIntensity = 0;
      this.alpineLakeSurfaceY = 447;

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
      } else if (cx <= 2800) {
        // 3) 右侧林山渐升坡（1920 ~ 2800，与 v0.8 完全一致）
        const t = (cx - 1920) / 880;
        const undul = Math.sin(t * Math.PI * 2.4) * 14;
        baseY = 640 - Math.pow(t, 1.2) * 155 + undul;
      } else if (cx <= 3220) {
        // 4a) 林线以上碎石山阶（2800 ~ 3220）：平滑衔接 x=2800 攀升至高山天池西岸垭口
        const y2800 = 640 - 155 + Math.sin(2.4 * Math.PI) * 14;
        const u = (cx - 2800) / 420;
        const s = u * u * (3 - 2 * u);
        const stepBump = Math.sin(u * Math.PI * 2.0) * 9;
        baseY = lerp(y2800, 436, s) + stepBump;
      } else if (cx <= 3600) {
        // 4b) 高山冰川天池盆地（3220 ~ 3600）：两岸岩缘 436..424，湖底深凹至 478
        const u = (cx - 3220) / 380;
        const rim = lerp(436, 424, u);
        const bowl = Math.pow(Math.sin(u * Math.PI), 1.35) * 48;
        baseY = rim + bowl;
      } else {
        // 4c) 高寒双尖雪峰（3600 ~ 4200）：主峰 x≈3930 (y≈192)，东卫峰 x≈4115 (y≈216)
        const u = (cx - 3600) / 600;
        const rise = smoothstep(0.0, 0.56, u) * 204;
        const crag1 = Math.exp(-Math.pow((u - 0.55) / 0.14, 2)) * 28;
        const crag2 = Math.exp(-Math.pow((u - 0.86) / 0.13, 2)) * 22;
        const saddle = Math.exp(-Math.pow((u - 0.72) / 0.09, 2)) * 20;
        const eastDrop = smoothstep(0.90, 1.0, u) * 34;
        baseY = 424 - rise - crag1 - crag2 + saddle + eastDrop;
      }

      // 在石桥小溪处柔和下凹河谷（让山溪顺着凹谷自高向低穿桥入海）
      const creekDist = (cx - this.config.landmarks.bridgeX) / 52;
      const creekDip = 18 * Math.exp(-creekDist * creekDist);
      // 天池西岸自然溢流豁口（让高山天池湖水顺着岩坎自然漫出汇入叠瀑山涧）
      const spillDist = (cx - 3246) / 28;
      const spillDip = 11.5 * Math.exp(-spillDist * spillDist);
      return baseY + creekDip + spillDip;
    }

    /** 静态基准海平面（用于固定木栈码头桩基与离屏沙滩烘焙） */
    getBaseSeaY() {
      return this.config.seaY;
    }

    /** 实时潮汐海平面（月亮拉近涨潮上升，抬高远去退潮下降） */
    getSeaY() {
      return this.config.seaY + this.tideOffset;
    }

    /** 求解二次贝塞尔曲线在给定世界 X 处的精确 Y 坐标（用于道路渲染与小人行走单一数据源对齐） */
    _evalQuadYAtX(x, x0, y0, x1, y1, x2, y2) {
      const a = x0 - 2 * x1 + x2;
      const b = 2 * (x1 - x0);
      const c = x0 - x;
      let t;
      if (Math.abs(a) < 1e-6) {
        t = clamp(-c / (b || 1), 0, 1);
      } else {
        const disc = Math.max(0, b * b - 4 * a * c);
        const sq = Math.sqrt(disc);
        const t1 = (-b + sq) / (2 * a);
        const t2 = (-b - sq) / (2 * a);
        t = t1 >= 0 && t1 <= 1 ? t1 : clamp(t2, 0, 1);
      }
      const u = 1 - t;
      return u * u * y0 + 2 * u * t * y1 + t * t * y2;
    }

    /**
     * 统一步行道路中心线（Single Source of Truth）：
     * 渲染层（乡间小径）与逻辑层（村民/渔夫行走）共用同一条 C0 连续曲线，
     * 彻底根除码头入口与桥头高度断层导致的瞬移！
     */
    getPathY(x) {
      const lm = this.config.landmarks;
      const pierY = this.config.seaY - 12;
      const bridgeBaseY = this.getGroundY(lm.bridgeX);
      const bLeftX = lm.bridgeX - 38;
      const bLeftY = bridgeBaseY + 14;
      const bRightX = lm.bridgeX + 38;
      const bRightY = bridgeBaseY + 14;

      // 1) 木栈码头桥面（x <= 720）
      if (x <= 720) {
        return pierY;
      }
      // 2) 码头东端 -> 海岸缓坡 -> 石桥左桥头（720 .. 942，首尾严格零跳变）
      if (x < bLeftX) {
        const u = (x - 720) / (bLeftX - 720);
        const base = lerp(pierY, bLeftY, u * u * (3 - 2 * u));
        const coastArch = -Math.sin(u * Math.PI) * 16.5;
        return base + coastArch;
      }
      // 3) 苔藓石拱桥桥面弧线（942 .. 1018，两端 u=±1 处 archLift 严格归 0）
      if (x <= bRightX) {
        const u = (x - lm.bridgeX) / 38;
        const archLift = (1 - u * u) * 14;
        return bLeftY - archLift;
      }
      // 4) 石桥右桥头 -> 农舍 -> 谷仓 -> 风车 -> 林缘（1018 .. 2040）
      const p2x = lm.cottageX,  p2y = this.getGroundY(p2x) + 16;
      const p3x = lm.barnX,     p3y = this.getGroundY(p3x) + 20;
      const p4x = lm.windmillX, p4y = this.getGroundY(p4x) + 14;
      const p5x = 2040,         p5y = this.getGroundY(p5x) + 24;

      if (x <= p2x) return this._evalQuadYAtX(x, bRightX, bRightY, 1105, p2y + 18, p2x, p2y);
      if (x <= p3x) return this._evalQuadYAtX(x, p2x, p2y, 1345, p2y + 24, p3x, p3y);
      if (x <= p4x) return this._evalQuadYAtX(x, p3x, p3y, 1590, p4y + 22, p4x, p4y);
      if (x <= p5x) return this._evalQuadYAtX(x, p4x, p4y, 1880, p4y + 24, p5x, p5y);
      return this.getGroundY(x) + 24;
    }

    /** 前景草丘近似上缘（用于批量摆放物品防穿入前景草丘） */
    getApproxFrontKnollY(x) {
      const nx = clamp(x / this.w, 0, 1);
      const riseIn = clamp((x - 740) / 360, 0, 1);
      const smoothRise = riseIn * riseIn * (3 - 2 * riseIn);
      const swell1 = Math.exp(-Math.pow((nx - 0.30) / 0.12, 2)) * 76;
      const swell2 = Math.exp(-Math.pow((nx - 0.52) / 0.13, 2)) * 92;
      const swell3 = Math.exp(-Math.pow((nx - 0.72) / 0.12, 2)) * 116;
      const swell4 = Math.exp(-Math.pow((nx - 0.94) / 0.14, 2)) * 142;
      return lerp(this.h + 24, 884, smoothRise) - (swell1 + swell2 + swell3 + swell4) * smoothRise;
    }

    /** 统一空间占位登记表（建筑、摊位、石桥、礁石、路灯等固定与预留禁区包围盒） */
    buildSpatialObstacles() {
      const lm = this.config.landmarks;
      const seaY = this.config.seaY;
      const obs = [];
      const addBox = (id, cx, cy, halfW, topH, botH) => {
        obs.push({ id, minX: cx - halfW, maxX: cx + halfW, minY: cy - topH, maxY: cy + botH });
      };

      // 海岸与村落全部建筑/设施占位（包含立面视觉遮挡区，防止花草长在摊位台面或门口）
      addBox('lighthouse', lm.lighthouseX, this.getGroundY(lm.lighthouseX) + 6, 30, 96, 18);
      addBox('bakery',     lm.bakeryX,     this.getGroundY(lm.bakeryX) + 8,     46, 52, 20);
      addBox('bridge',     lm.bridgeX,     this.getGroundY(lm.bridgeX) + 12,    58, 30, 38);
      addBox('stall',      lm.stallX,      this.getGroundY(lm.stallX) + 48,     40, 48, 18);
      addBox('cottage',    lm.cottageX - 10, this.getGroundY(lm.cottageX) + 10, 94, 62, 22);
      addBox('barn',       lm.barnX + 12,  this.getGroundY(lm.barnX) + 12,      66, 48, 22);
      addBox('windmill',   lm.windmillX,   this.getGroundY(lm.windmillX) + 10,  46, 62, 24);
      addBox('bellTower',  lm.bellTowerX,  this.getGroundY(lm.bellTowerX) + 6,  34, 78, 20);
      addBox('watermill',  2786,           666,                                 46, 62, 26);
      addBox('bonfire',    1352,           736,                                 34, 24, 18);

      // 海岸与溪岸礁石占位（与 backdropRenderer.js drawCoastalSeawall 完全同步）
      const coastalRocks = [
        [772, seaY + 7, 22, 11],
        [828, seaY + 5, 18, 9.5],
        [698, seaY + 25, 18, 9.5],
        [646, seaY + 114, 22, 11],
        [668, seaY + 158, 25, 12.5],
      ];
      for (let i = 0; i < coastalRocks.length; i++) {
        const [rx, ry, rw, rh] = coastalRocks[i];
        addBox('rock_' + i, rx, ry, rw + 12, rh + 12, rh + 10);
      }

      // 乡间小径石灯笼占位
      const lanternXs = [928, 1044, 1308, 1595, 1806];
      for (let i = 0; i < lanternXs.length; i++) {
        const lx = lanternXs[i];
        addBox('lantern_' + i, lx, this.getPathY(lx) + 14, 16, 24, 12);
      }

      // 村口小溪中轴折线（用于水体河床禁区距离检测）
      const bridgeBaseY = this.getGroundY(lm.bridgeX);
      this.creekGuidePts = [
        { x: lm.bridgeX + 26, y: this.getGroundY(lm.bridgeX + 26) + 2 },
        { x: lm.bridgeX,      y: bridgeBaseY + 24 },
        { x: lm.bridgeX - 54, y: bridgeBaseY + 52 },
        { x: 830,             y: 774 },
        { x: 725,             y: 786 },
        { x: 648,             y: 798 },
      ];
      this.spatialObstacles = obs;
    }

    /** 点到线段最短距离（用于水体与道路排斥场计算） */
    _distToSegment(px, py, ax, ay, bx, by) {
      const dx = bx - ax;
      const dy = by - ay;
      const lenSq = dx * dx + dy * dy || 1;
      const t = clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1);
      return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
    }

    /**
     * 通用批量化摆放空间规则约束校验（5 层规则引擎）：
     * 1. 地形高程与前景草丘边界  2. 道路净空走廊  3. 溪流/水体禁区
     * 4. 建筑/摊位/礁石/树根占位包围盒  5. 泊松盘同类最小间距（防重叠、防网格规律）
     */
    isGroundSpotValid(x, y, opts = {}) {
      if (!this.spatialObstacles) this.buildSpatialObstacles();
      const topMargin = opts.topMargin !== undefined ? opts.topMargin : 22;
      const bottomMargin = opts.bottomMargin !== undefined ? opts.bottomMargin : 24;
      const roadPad = opts.roadPad !== undefined ? opts.roadPad : 20;
      const creekPad = opts.creekPad !== undefined ? opts.creekPad : 28;
      const itemPad = opts.itemPad !== undefined ? opts.itemPad : 8;
      const minSpacing = opts.minSpacing !== undefined ? opts.minSpacing : 28;
      const existing = opts.existing || null;

      // 规则 1：陆地与坡面合法范围（不浮空、不压前景草丘、不进沙滩大海）
      if (x < 755 || x > this.w - 40) return false;
      const topY = this.getGroundY(x);
      const botY = Math.min(this.h - 24, this.getApproxFrontKnollY(x) - bottomMargin);
      if (y < topY + topMargin || y > botY) return false;

      // 规则 2：道路净空走廊（绝不长在土路中央或路肩上）
      if (x <= 2050 && Math.abs(y - this.getPathY(x)) < roadPad) return false;

      // 规则 3：村口小溪水体与河床禁区
      if (this.creekGuidePts && x < 1050) {
        for (let i = 0; i < this.creekGuidePts.length - 1; i++) {
          const a = this.creekGuidePts[i];
          const b = this.creekGuidePts[i + 1];
          if (this._distToSegment(x, y, a.x, a.y, b.x, b.y) < creekPad) return false;
        }
      }

      // 规则 4：所有建筑、果蔬棚、石桥、礁石、路灯占位包围盒（含视觉立面余量）
      for (let i = 0; i < this.spatialObstacles.length; i++) {
        const ob = this.spatialObstacles[i];
        if (x >= ob.minX - itemPad && x <= ob.maxX + itemPad && y >= ob.minY - itemPad && y <= ob.maxY + itemPad) {
          return false;
        }
      }

      // 规则 4b：树干根部避让
      for (let i = 0; i < this.trees.length; i++) {
        const tr = this.trees[i];
        const ty = this.getGroundY(tr.x) + tr.yOffset;
        if (Math.abs(x - tr.x) < 22 * tr.scale && Math.abs(y - ty) < 16 * tr.scale) {
          return false;
        }
      }

      // 规则 5：泊松盘同类最小间距（消除成团重叠，也告别机械网格）
      if (existing && minSpacing > 0) {
        for (let i = 0; i < existing.length; i++) {
          if (Math.hypot(x - existing[i].x, y - existing[i].y) < minSpacing) return false;
        }
      }
      return true;
    }

    /** 泊松拒绝采样器：在指定候选草地区域内自动寻找满足全部 5 层约束的合法坐标 */
    findValidGroundSpot(opts) {
      const zones = opts.zones || [
        [775, 920, 44, 78],
        [1035, 1360, 32, 86],
        [1410, 1860, 34, 92],
      ];
      const maxAttempts = opts.maxAttempts || 42;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const z = zones[Math.floor(Math.random() * zones.length)];
        const x = lerp(z[0], z[1], Math.random());
        const y = this.getGroundY(x) + lerp(z[2], z[3], Math.random());
        if (this.isGroundSpotValid(x, y, opts)) {
          return { x, y };
        }
      }
      return null;
    }

    /** 任意世界 X 的局地气温（海拔直减率：东侧高寒雪峰比山谷天然低 0.25~0.35，白昼也能降雪！） */
    getLocalTemperature(x) {
      const groundY = this.getGroundY(x);
      // 基准山谷高度 ~640，每抬升 100px 降温约 0.082
      const elevGain = Math.max(0, 620 - groundY);
      const lapseDrop = clamp(elevGain / 1280, 0, 0.36);
      // 若玩家主动把太阳拖到东侧雪峰上空烘烤，局地增温可加速积雪融化！
      let localSunHeat = 0;
      if (!this.isNight && this.nightFactor < 0.35 && x > 2800) {
        const sunProx = clamp(1 - Math.abs(this.sun.x - x) / 620, 0, 1);
        const sunLow = clamp((this.sun.y - 80) / 340, 0.2, 1);
        localSunHeat = sunProx * sunLow * 0.26;
      }
      return clamp(this.temperature - lapseDrop + localSunHeat, 0.05, 0.98);
    }

    /** 获取雨雪粒子的真实落点表面（海湾海面 / 高山天池湖面 / 陆地坡面） */
    getEffectiveSurfaceY(x) {
      let y = Math.min(this.getGroundY(x), this.getSeaY());
      if (x >= 3220 && x <= 3600) {
        y = Math.min(y, this.alpineLakeSurfaceY);
      }
      return y;
    }

    /** 平滑切换白昼与星夜（拖拽太阳/月亮落入地平线或点击右上角按钮均可触发） */
    setNightMode(toNight, anchorX) {
      if (this.isNight === toNight) return;
      this.isNight = toNight;
      const fx = clamp(anchorX !== undefined ? anchorX : (toNight ? this.sun.x : this.moon.x), 360, this.w - 360);
      if (toNight) {
        this.sun.grabbed = false;
        this.moon.x = fx;
        this.moon.y = 660; // 从地平线下方优雅升起
      } else {
        this.moon.grabbed = false;
        this.sun.x = fx;
        this.sun.y = 650;  // 晨曦太阳从地平线缓缓升起
      }
      if (this.audio) this.audio.playDayNightShift(toNight);
    }

    toggleDayNight(anchorX) {
      this.setNightMode(!this.isNight, anchorX);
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

      this.moon.x = 1120;
      this.moon.y = 780;
      this.moon.grabbed = false;

      this.isNight = false;
      this.nightFactor = 0;
      this.duskFactor = 0;
      this.tideOffset = 0;

      this.clouds = [];
      this.steamWisps = [];
      this.cloudWisps = [];
      this.raindrops = [];
      this.snowflakes = [];
      this.splashes = [];
      this.embers = [];
      this.smokePuffs = [];
      this.chimneySmoke = [];
      this.windRibbons = [];
      this.lightningBolts = [];
      this.waterRipples = [];
      this.whirlwinds = [];
      this._windSwipeHistory = [];
      this._whirlwindCooldown = 0;

      // 沿 4200 宽长卷天空随机铺展 9 朵大小悬殊、轮廓各异的柔润吉卜力水彩云（高低错层 + 东侧雪峰地形云）
      const cloudBlueprints = [
        // [xBase, xJitter, yMin, yMax, mMin, mMax, rMin, rMax, stylePool]
        [290,  115, 115, 168, 0.36, 0.52, 46, 62, ['longRibbon', 'flatCumulus']],
        [710,  125, 228, 288, 0.38, 0.56, 30, 42, ['cozyPuff', 'windDrift']],
        [1160, 150, 148, 204, 0.74, 0.92, 76, 96, ['grandTower', 'twinDome']],
        [1520, 110, 252, 308, 0.34, 0.50, 28, 40, ['cozyPuff']],
        [1880, 155, 120, 176, 0.46, 0.66, 56, 74, ['longRibbon', 'windDrift', 'flatCumulus']],
        [2350, 160, 162, 226, 0.66, 0.86, 70, 90, ['twinDome', 'grandTower', 'flatCumulus']],
        [2790, 125, 222, 280, 0.42, 0.60, 34, 46, ['cozyPuff', 'windDrift']],
        [3310, 140, 144, 200, 0.72, 0.88, 60, 80, ['windDrift', 'flatCumulus', 'longRibbon']],
        [3820, 120, 106, 158, 0.78, 0.94, 68, 88, ['grandTower', 'twinDome']],
      ];
      let prevStyle = '';
      for (let ci = 0; ci < cloudBlueprints.length; ci++) {
        const bp = cloudBlueprints[ci];
        const cx = clamp(bp[0] + (Math.random() - 0.5) * 2 * bp[1], 110, this.w - 130);
        const cy = lerp(bp[2], bp[3], Math.random());
        const cm = lerp(bp[4], bp[5], Math.random());
        const cr = lerp(bp[6], bp[7], Math.random());
        const pool = bp[8];
        let pick = pool[Math.floor(Math.random() * pool.length)];
        if (pick === prevStyle && pool.length > 1) {
          pick = pool[(pool.indexOf(pick) + 1) % pool.length];
        }
        prevStyle = pick;
        this.spawnCloud(cx, cy, cm, cr, pick);
      }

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
        // 高山针叶林带
        { cx: 2680, spread: 90, count: 6, kinds: ['pine', 'cedar'], backBias: 0.45 },
        // 东扩林线边缘耐寒云杉（自然过渡至高寒岩坡与天池，严控在 x<=3145 以免长进天池）
        { cx: 2945, spread: 95, count: 6, kinds: ['pine', 'cedar'], backBias: 0.50 },
        { cx: 3105, spread: 42, count: 3, kinds: ['cedar'], backBias: 0.60 },
      ];
      let tIdx = 1;
      for (let g = 0; g < groves.length; g++) {
        const gv = groves[g];
        for (let i = 0; i < gv.count; i++) {
          const offset = (hash1(tIdx * 6.7 + 1.3) - 0.5) * 2 * gv.spread;
          const tx = clamp(gv.cx + offset, 1942, 3155);
          const isBack = hash1(tIdx * 11.1) < gv.backBias;
          const kind = gv.kinds[Math.floor(hash1(tIdx * 13.7) * gv.kinds.length) % gv.kinds.length];
          this.trees.push({
            x: tx,
            layer: isBack ? 0 : 1,
            // 严格稳固扎根于坡面内（东侧陡坡额外加深 5px，避免树根贴近脊线边缘）
            yOffset: (isBack ? 6 + (tx > 2450 ? 5 : 0) + hash1(tIdx * 4.9) * 10 : 15 + hash1(tIdx * 8.3) * 26),
            kind,
            scale: (isBack ? 0.74 : 0.90) + hash1(tIdx * 2.7) * 0.48,
            baseTilt: (hash1(tIdx * 19.3) - 0.5) * 0.05,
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
      this.trees.sort((a, b) => (this.getGroundY(a.x) + a.yOffset) - (this.getGroundY(b.x) + b.yOffset));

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
      this.buildSpatialObstacles();
    }

    /**
     * 6 种连贯柔润的吉卜力水彩云轮廓生成器（平底积云 / 高耸积云塔 / 悠长层积云带 / 双峰云 / 软绵小云 / 迎风流云）
     * 所有云泡紧密相融无孤立散点，水平无歪斜，仅在大结构云穹标记 sculpt=true 用于柔和立体光影雕刻。
     */
    buildCloudPuffs(seed, style = 'flatCumulus', flip = 1) {
      const puffs = [];
      let salt = 1;
      const rnd = (a = 0, b = 1) => {
        const v = hash1(seed + salt * 13.37 + salt * salt * 0.71);
        salt++;
        return lerp(a, b, v);
      };

      const pushPuff = (ox, oy, r, tier, sx = 1.0, sy = 1.0, sculpt = false) => {
        puffs.push({
          ox: ox * flip,
          oy,
          r,
          sx,
          sy,
          variant: Math.floor(rnd(0, 3)) % 3,
          tier,
          sculpt,
          phase: rnd(0, Math.PI * 2),
          edge: clamp(Math.hypot(ox * 0.72, oy * 0.85) / 1.35, 0, 1),
        });
      };

      if (style === 'flatCumulus') {
        // 1) 经典舒展平底积云：平稳柔和云底 + 偏心大云穹 + 两侧温柔肩坡
        const baseXs = [-0.94, -0.46, 0.02, 0.50, 0.94];
        for (let i = 0; i < baseXs.length; i++) {
          const ox = baseXs[i];
          const taper = 1.0 - Math.abs(ox) * 0.24;
          pushPuff(ox + rnd(-0.06, 0.06), 0.20 + rnd(-0.03, 0.03), rnd(0.30, 0.36) * taper, 0, rnd(1.18, 1.32), rnd(0.72, 0.82));
        }
        pushPuff(-0.62 + rnd(-0.06, 0.06), 0.01 + rnd(-0.04, 0.04), rnd(0.32, 0.38), 1, rnd(1.04, 1.14), rnd(0.88, 0.98));
        pushPuff(0.46 + rnd(-0.06, 0.06), -0.05 + rnd(-0.04, 0.04), rnd(0.36, 0.42), 1, rnd(1.04, 1.14), rnd(0.90, 1.00), true);
        pushPuff(-0.14 + rnd(-0.08, 0.08), -0.22 + rnd(-0.06, 0.04), rnd(0.44, 0.52), 2, rnd(1.02, 1.12), rnd(0.92, 1.04), true);
        pushPuff(0.26 + rnd(-0.06, 0.06), -0.18 + rnd(-0.05, 0.05), rnd(0.34, 0.40), 2, rnd(1.00, 1.10), rnd(0.90, 1.00));
      } else if (style === 'grandTower') {
        // 2) 雄伟高耸积云塔：厚稳云底 + 饱满云腹 + 高耸不对称主峰
        const peakX = rnd(0.04, 0.20);
        const baseXs = [-0.88, -0.44, 0.0, 0.44, 0.86];
        for (let i = 0; i < baseXs.length; i++) {
          const ox = baseXs[i];
          const taper = 1.0 - Math.abs(ox) * 0.18;
          pushPuff(ox + rnd(-0.05, 0.05), 0.26 + rnd(-0.03, 0.03), rnd(0.34, 0.40) * taper, 0, rnd(1.14, 1.28), rnd(0.74, 0.84));
        }
        pushPuff(-0.54 + rnd(-0.06, 0.06), -0.02 + rnd(-0.04, 0.04), rnd(0.36, 0.42), 1, rnd(1.02, 1.12), rnd(0.92, 1.02), true);
        pushPuff(0.02 + rnd(-0.06, 0.06), -0.08 + rnd(-0.04, 0.04), rnd(0.42, 0.48), 1, rnd(1.02, 1.12), rnd(0.94, 1.04));
        pushPuff(0.52 + rnd(-0.06, 0.06), 0.02 + rnd(-0.04, 0.04), rnd(0.34, 0.40), 1, rnd(1.04, 1.14), rnd(0.90, 1.00), true);
        pushPuff(peakX - 0.32 + rnd(-0.05, 0.05), -0.32 + rnd(-0.05, 0.04), rnd(0.34, 0.40), 2, rnd(0.98, 1.08), rnd(0.94, 1.04));
        pushPuff(peakX + rnd(-0.06, 0.06), -0.50 + rnd(-0.07, 0.04), rnd(0.42, 0.50), 2, rnd(0.96, 1.06), rnd(0.98, 1.10), true);
        pushPuff(peakX + 0.34 + rnd(-0.05, 0.05), -0.26 + rnd(-0.05, 0.04), rnd(0.30, 0.36), 2, rnd(1.00, 1.10), rnd(0.92, 1.02));
      } else if (style === 'longRibbon') {
        // 3) 悠长层积云带：修长舒展的横向云带 + 2~3 道低平柔脊，两端轻盈收尖
        const baseXs = [-1.34, -0.90, -0.45, 0.0, 0.45, 0.90, 1.32];
        for (let i = 0; i < baseXs.length; i++) {
          const ox = baseXs[i];
          const taper = 1.0 - Math.pow(Math.abs(ox) / 1.55, 2) * 0.46;
          pushPuff(ox + rnd(-0.06, 0.06), 0.14 + rnd(-0.03, 0.03), rnd(0.28, 0.34) * taper, 0, rnd(1.26, 1.42), rnd(0.64, 0.76));
        }
        pushPuff(-0.76 + rnd(-0.08, 0.08), -0.02 + rnd(-0.04, 0.04), rnd(0.28, 0.34), 1, rnd(1.18, 1.32), rnd(0.74, 0.84), true);
        pushPuff(-0.14 + rnd(-0.08, 0.08), -0.10 + rnd(-0.04, 0.04), rnd(0.34, 0.40), 2, rnd(1.16, 1.30), rnd(0.78, 0.88), true);
        pushPuff(0.48 + rnd(-0.08, 0.08), -0.04 + rnd(-0.04, 0.04), rnd(0.30, 0.36), 1, rnd(1.18, 1.32), rnd(0.74, 0.84), true);
        pushPuff(0.98 + rnd(-0.06, 0.06), 0.04 + rnd(-0.03, 0.03), rnd(0.22, 0.28), 1, rnd(1.22, 1.38), rnd(0.66, 0.76));
      } else if (style === 'twinDome') {
        // 4) 双峰舒展云：左右两座高低错落的柔和云穹，中间顺滑相连
        const baseXs = [-0.98, -0.50, 0.0, 0.50, 0.98];
        for (let i = 0; i < baseXs.length; i++) {
          const ox = baseXs[i];
          const taper = 1.0 - Math.abs(ox) * 0.20;
          pushPuff(ox + rnd(-0.06, 0.06), 0.22 + rnd(-0.03, 0.03), rnd(0.32, 0.38) * taper, 0, rnd(1.16, 1.30), rnd(0.72, 0.82));
        }
        pushPuff(-0.76 + rnd(-0.05, 0.05), 0.02 + rnd(-0.04, 0.04), rnd(0.30, 0.36), 1, rnd(1.04, 1.14), rnd(0.88, 0.98));
        pushPuff(-0.42 + rnd(-0.06, 0.06), -0.24 + rnd(-0.05, 0.04), rnd(0.42, 0.48), 2, rnd(1.00, 1.10), rnd(0.94, 1.04), true);
        pushPuff(0.04 + rnd(-0.06, 0.06), 0.02 + rnd(-0.04, 0.04), rnd(0.32, 0.38), 1, rnd(1.10, 1.22), rnd(0.82, 0.92));
        pushPuff(0.50 + rnd(-0.06, 0.06), -0.15 + rnd(-0.05, 0.04), rnd(0.38, 0.44), 2, rnd(1.02, 1.12), rnd(0.90, 1.00), true);
        pushPuff(0.82 + rnd(-0.05, 0.05), 0.05 + rnd(-0.04, 0.04), rnd(0.28, 0.34), 1, rnd(1.06, 1.16), rnd(0.84, 0.94));
      } else if (style === 'cozyPuff') {
        // 5) 软绵小白云：小巧饱满的晴空单团小云
        const baseXs = [-0.46, 0.0, 0.46];
        for (let i = 0; i < baseXs.length; i++) {
          pushPuff(baseXs[i] + rnd(-0.05, 0.05), 0.16 + rnd(-0.03, 0.03), rnd(0.30, 0.36), 0, rnd(1.12, 1.26), rnd(0.76, 0.86));
        }
        pushPuff(-0.38 + rnd(-0.05, 0.05), -0.02 + rnd(-0.04, 0.04), rnd(0.28, 0.34), 1, rnd(1.02, 1.12), rnd(0.90, 1.00));
        pushPuff(0.38 + rnd(-0.05, 0.05), -0.01 + rnd(-0.04, 0.04), rnd(0.26, 0.32), 1, rnd(1.02, 1.12), rnd(0.88, 0.98));
        pushPuff(rnd(-0.10, 0.10), -0.18 + rnd(-0.05, 0.04), rnd(0.38, 0.45), 2, rnd(1.00, 1.10), rnd(0.92, 1.02), true);
      } else {
        // 6) windDrift 迎风流云：一侧圆润饱满云头，顺风柔缓渐收为舒展长尾
        const baseXs = [-0.92, -0.46, 0.02, 0.52, 0.98];
        for (let i = 0; i < baseXs.length; i++) {
          const f = i / (baseXs.length - 1);
          pushPuff(baseXs[i] + rnd(-0.05, 0.05), lerp(0.22, 0.10, f) + rnd(-0.03, 0.03), lerp(0.38, 0.22, f), 0, lerp(1.12, 1.38, f), lerp(0.80, 0.64, f));
        }
        pushPuff(-0.62 + rnd(-0.06, 0.06), -0.20 + rnd(-0.05, 0.04), rnd(0.42, 0.48), 2, rnd(1.00, 1.10), rnd(0.94, 1.04), true);
        pushPuff(-0.16 + rnd(-0.06, 0.06), -0.12 + rnd(-0.05, 0.04), rnd(0.36, 0.42), 1, rnd(1.08, 1.18), rnd(0.86, 0.96), true);
        pushPuff(0.34 + rnd(-0.06, 0.06), -0.03 + rnd(-0.04, 0.04), rnd(0.30, 0.35), 1, rnd(1.16, 1.28), rnd(0.76, 0.86));
        pushPuff(0.80 + rnd(-0.06, 0.06), 0.03 + rnd(-0.03, 0.03), rnd(0.22, 0.27), 1, rnd(1.22, 1.36), rnd(0.68, 0.78));
      }

      return puffs;
    }

    /** 按云团大小与湿度智能挑选云型与柔和长宽微调 */
    _pickCloudTraits(radius, moisture, forcedStyle) {
      let style = forcedStyle;
      if (!style) {
        let pool;
        if (radius < 45) {
          pool = ['cozyPuff', 'cozyPuff', 'windDrift', 'flatCumulus'];
        } else if (radius > 72 || moisture > 0.78) {
          pool = ['grandTower', 'twinDome', 'flatCumulus', 'longRibbon'];
        } else {
          pool = ['flatCumulus', 'grandTower', 'longRibbon', 'twinDome', 'cozyPuff', 'windDrift'];
        }
        style = pool[Math.floor(Math.random() * pool.length)];
      }
      const flip = Math.random() < 0.5 ? -1 : 1;
      let axMin = 0.94, axMax = 1.12, ayMin = 0.90, ayMax = 1.06;
      if (style === 'grandTower') {
        axMin = 0.92; axMax = 1.06; ayMin = 1.00; ayMax = 1.14;
      } else if (style === 'longRibbon') {
        axMin = 1.04; axMax = 1.22; ayMin = 0.82; ayMax = 0.96;
      } else if (style === 'cozyPuff') {
        axMin = 0.92; axMax = 1.08; ayMin = 0.88; ayMax = 1.02;
      }
      return {
        style,
        flip,
        aspectX: lerp(axMin, axMax, Math.random()),
        aspectY: lerp(ayMin, ayMax, Math.random()),
        tilt: 0,
      };
    }

    spawnCloud(x, y, moisture = 0.5, radius = 56, style = null) {
      const seed = Math.random() * 10000;
      const traits = this._pickCloudTraits(radius, moisture, style);
      const c = {
        id: this.nextCloudId++,
        x,
        y,
        vx: this.wind * 0.35,
        vy: 0,
        radius,
        moisture: clamp(moisture, 0.15, 1.45),
        style: traits.style,
        flip: traits.flip,
        aspectX: traits.aspectX,
        aspectY: traits.aspectY,
        tilt: traits.tilt,
        grabbed: false,
        squeezing: false,
        wasSqueezing: false,
        squeezeAmt: 0,
        grabGlow: 0,
        autoPouring: false,
        squashX: 1,
        squashY: 1,
        squashVx: 0,
        squashVy: 0,
        rainTimer: 0,
        rainOutput: 0,
        wispTimer: 0,
        internalFlash: 0,
        flashPhase: 0,
        flashHue: 'violet',
        seed,
        puffs: this.buildCloudPuffs(seed, traits.style, traits.flip),
      };
      this.clouds.push(c);
      return c;
    }

    /** 云朵被攥挤或消融时从边缘剥离的轻柔水彩碎雾 */
    spawnCloudWisp(c, count = 1, disperseBurst = false) {
      const ax = c.aspectX || 1;
      const ay = c.aspectY || 1;
      for (let k = 0; k < count; k++) {
        if (this.cloudWisps.length >= 64) break;
        const side = Math.random() < 0.5 ? -1 : 1;
        const rx = (disperseBurst
          ? (Math.random() - 0.5) * c.radius * 1.45
          : side * c.radius * (0.58 + Math.random() * 0.45)) * ax;
        const ry = (disperseBurst
          ? (Math.random() - 0.5) * c.radius * 0.55
          : (Math.random() - 0.62) * c.radius * 0.58) * ay;
        this.cloudWisps.push({
          x: c.x + rx,
          y: c.y + ry,
          vx: this.wind * 0.42 + (disperseBurst ? rx * 0.45 : side * (8 + Math.random() * 14)),
          vy: disperseBurst ? -8 - Math.random() * 14 : -5 - Math.random() * 12,
          r: c.radius * (disperseBurst ? 0.34 + Math.random() * 0.22 : 0.24 + Math.random() * 0.18),
          life: disperseBurst ? 1.5 + Math.random() * 0.7 : 1.2 + Math.random() * 0.8,
          maxLife: 2.2,
          alpha: disperseBurst ? 0.36 : 0.28 + Math.random() * 0.14,
          dark: c.moisture > 0.72,
        });
      }
    }

    /** 世界坐标命中检测（自适应每朵云独特的宽扁/高耸比例，小云团也有充足友好热区） */
    hitTestSky(wx, wy) {
      for (let i = this.clouds.length - 1; i >= 0; i--) {
        const c = this.clouds[i];
        const hitRX = Math.max(46, c.radius * 1.38 * (c.aspectX || 1));
        const hitRY = Math.max(34, c.radius * 0.94 * (c.aspectY || 1));
        const dx = (wx - c.x) / hitRX;
        const dy = (wy - c.y) / hitRY;
        if (dx * dx + dy * dy <= 1.0) {
          return { type: 'cloud', target: c };
        }
      }
      if (!this.isNight) {
        const ds = Math.hypot(wx - this.sun.x, wy - this.sun.y);
        if (ds <= this.sun.r * 1.65) {
          return { type: 'sun', target: this.sun };
        }
      } else {
        const dm = Math.hypot(wx - this.moon.x, wy - this.moon.y);
        if (dm <= this.moon.r * 1.75) {
          return { type: 'moon', target: this.moon };
        }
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

      // v1.6 检测快速来回交叉划风 -> 卷起一阵轻柔可爱的小微旋风！
      if (Math.abs(clampedVx) > 105 && this._whirlwindCooldown <= 0) {
        const dirSign = clampedVx >= 0 ? 1 : -1;
        this._windSwipeHistory.push({ t: this.time, dir: dirSign, x: wx, y: wy });
        // 仅保留近 0.85 秒内的划风样本
        while (this._windSwipeHistory.length > 0 && this.time - this._windSwipeHistory[0].t > 0.85) {
          this._windSwipeHistory.shift();
        }
        let reversals = 0;
        let lastDir = 0;
        for (let i = 0; i < this._windSwipeHistory.length; i++) {
          const d = this._windSwipeHistory[i].dir;
          if (lastDir !== 0 && d !== lastDir) reversals++;
          lastDir = d;
        }
        if (reversals >= 2 && this.whirlwinds.length < 2) {
          this.spawnWhirlwind(wx, wy, dirSign);
          this._windSwipeHistory = [];
          this._whirlwindCooldown = 2.4;
        }
      }

      if (this.audio && Math.abs(clampedVx) > 90 && Math.random() < 0.25) {
        this.audio.playWindSwipe(Math.min(1, Math.abs(clampedVx) / 420));
      }
    }

    /** v1.6 在玩家交叉划风处卷起一阵轻柔的水彩小微旋风（自动识别草坡花瓣/麦芒/秋叶/雪花/海湾水花） */
    spawnWhirlwind(wx, wy, spinDir = 1) {
      const groundY = Math.min(this.getGroundY(wx), this.getSeaY());
      const baseY = clamp(Math.max(wy, groundY - 20), 260, this.h - 32);
      const overSea = wx < 640;
      const overAlpine = wx > 3150;
      const inWheat = wx > 1280 && wx < 1900;

      const motes = [];
      const count = 16;
      for (let i = 0; i < count; i++) {
        let color, kind;
        if (overSea) {
          color = this.nightFactor > 0.45 ? '#8ce8ff' : '#f4feff';
          kind = 'spray';
        } else if (overAlpine || this.temperature < 0.34) {
          color = '#f8fdff';
          kind = 'snow';
        } else if (inWheat && i % 2 === 0) {
          color = i % 4 === 0 ? '#f0c858' : '#d8b454';
          kind = 'straw';
        } else {
          const cols = ['#fad2de', '#fff7ea', '#f7cf72', '#a8d278', '#e68e4c'];
          color = cols[i % cols.length];
          kind = 'petal';
        }
        motes.push({
          angle: (i / count) * Math.PI * 2 + Math.random() * 0.6,
          heightFrac: Math.random(),
          radMul: 0.72 + Math.random() * 0.55,
          size: kind === 'straw' ? 4.4 : 2.2 + Math.random() * 1.9,
          color,
          kind,
          rot: Math.random() * Math.PI * 2,
        });
      }

      this.whirlwinds.push({
        x: clamp(wx, 60, this.w - 60),
        y: baseY,
        vx: clamp(this.wind * 0.28 + spinDir * 24, -76, 76),
        spinDir,
        height: 98 + Math.random() * 34,
        baseRadius: 11 + Math.random() * 4,
        topRadius: 36 + Math.random() * 12,
        life: 3.8 + Math.random() * 0.8,
        maxLife: 4.6,
        phase: Math.random() * Math.PI * 2,
        motes,
      });

      if (this.audio && this.audio.playWhirlwind) {
        this.audio.playWhirlwind(wx);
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
      cloud.squashVx += 1.6;
      cloud.squashVy -= 1.3;
      cloud.moisture = Math.max(0.25, cloud.moisture - 0.14);
      // v1.6 云内透光电光（双脉冲暖紫/青白电弧照亮整团积雨云腹）
      cloud.internalFlash = 1.0;
      cloud.flashPhase = 0;
      cloud.flashHue = Math.random() < 0.52 ? 'violet' : 'cyan';
      for (let ni = 0; ni < this.clouds.length; ni++) {
        const nb = this.clouds[ni];
        if (nb === cloud) continue;
        const d = Math.hypot(nb.x - cloud.x, nb.y - cloud.y);
        if (d < 290) {
          nb.internalFlash = Math.max(nb.internalFlash || 0, (1 - d / 290) * 0.62);
          nb.flashPhase = 0.08;
          nb.flashHue = cloud.flashHue;
        }
      }

      if (this.audio) this.audio.playThunder(endX);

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
            keeper.radius = clamp(Math.hypot(keeper.radius, other.radius * 0.72), 44, 116);
            keeper.moisture = clamp(keeper.moisture + other.moisture * 0.75, 0.25, 1.48);
            keeper.aspectX = clamp(lerp(keeper.aspectX || 1, other.aspectX || 1, 0.32), 0.85, 1.85);
            keeper.aspectY = clamp(lerp(keeper.aspectY || 1, other.aspectY || 1, 0.35) * 1.06, 0.62, 1.38);
            // 融合时柔和增厚云冠（保持整体连贯，不产生杂乱小圆点）
            if (keeper.puffs.length < 15 && other.puffs && other.puffs.length > 0) {
              const addN = Math.min(2, 15 - keeper.puffs.length);
              const shiftX = clamp((other.x - keeper.x) / Math.max(40, keeper.radius * (keeper.aspectX || 1)), -0.50, 0.50);
              for (let ap = 0; ap < addN; ap++) {
                keeper.puffs.push({
                  ox: clamp(shiftX * 0.65 + (Math.random() - 0.5) * 0.32, -0.85, 0.85),
                  oy: clamp(-0.24 - ap * 0.14 + (Math.random() - 0.5) * 0.08, -0.58, 0.05),
                  r: clamp(0.36 + Math.random() * 0.10, 0.32, 0.48),
                  sx: 1.04,
                  sy: 0.94,
                  variant: ap % 3,
                  tier: 2,
                  sculpt: ap === 0,
                  phase: Math.random() * Math.PI * 2,
                  edge: 0.42,
                });
              }
            }
            keeper.squashVx += 1.9;
            keeper.squashVy -= 1.5;

            const removeIdx = this.clouds.indexOf(other);
            if (removeIdx >= 0) this.clouds.splice(removeIdx, 1);
            if (this.audio) this.audio.playCloudMerge(keeper.x);
            return;
          }
        }
      }
    }

    update(dt) {
      this.time += dt;
      this.shake = Math.max(0, this.shake - dt * 28);
      this.flash = Math.max(0, this.flash - dt * 2.6);

      // 1) 太阳与月亮的平滑升降与昼夜过渡
      const targetNight = this.isNight ? 1.0 : 0.0;
      this.nightFactor += (targetNight - this.nightFactor) * Math.min(1, dt * 1.75);

      let targetDusk = 0;
      if (!this.isNight) {
        // 白昼：如果太阳刚从晨曦升起（y > 540 且未被抓握），自动温和升回晨光高度
        if (!this.sun.grabbed && this.sun.y > 460) {
          this.sun.y += (230 - this.sun.y) * Math.min(1, dt * 1.8);
        }
        // 拖太阳至地平线下方（y > 565）无缝落山入夜！
        if (this.sun.grabbed && this.sun.y > 565) {
          this.setNightMode(true, this.sun.x);
        } else {
          // 太阳接近地平线（y: 380 -> 535）激发灿烂火烧云黄昏
          targetDusk = clamp((this.sun.y - 380) / 145, 0, 1);
        }
        // 月亮隐入地平线下方
        this.moon.y += (790 - this.moon.y) * Math.min(1, dt * 2.2);
      } else {
        // 星夜：月亮从地平线升起至可拖拽的静谧夜空高度
        if (!this.moon.grabbed && this.moon.y > 470) {
          this.moon.y += (195 - this.moon.y) * Math.min(1, dt * 1.9);
        }
        // 拖月亮沉入地平线下方（y > 565）无缝月落破晓！
        if (this.moon.grabbed && this.moon.y > 565) {
          this.setNightMode(false, this.moon.x);
        } else if (this.moon.grabbed && this.moon.y > 395) {
          // 拖月亮临近海面/地平线时露出柔粉破晓晨曦
          targetDusk = clamp((this.moon.y - 395) / 150, 0, 0.92);
        } else {
          // 刚入夜的几秒保留一丝温柔晚霞余晖
          targetDusk = clamp((1 - this.nightFactor) * 1.6, 0, 0.85);
        }
        // 太阳沉入地平线下方
        this.sun.y += (790 - this.sun.y) * Math.min(1, dt * 2.2);
      }
      this.duskFactor += (targetDusk - this.duskFactor) * Math.min(1, dt * 3.0);

      // 2) 月亮引力微潮汐（负值=涨潮水面抬高漫上木桩，正值=退潮露出湿沙潮池与贝壳）
      let targetTide = Math.sin(this.time * 0.45) * 1.8;
      if (this.nightFactor > 0.08) {
        // 月亮拉近左岸海湾且压低 -> 强烈涨潮（-14px）；拉高或拖向远山 -> 温柔退潮（+12px）
        const moonLow = clamp((this.moon.y - 95) / 360, 0, 1);
        const bayPull = clamp(1 - Math.abs(this.moon.x - 480) / 1500, 0.25, 1.0);
        const moonTide = lerp(12.5, -14.5, moonLow * bayPull);
        targetTide = lerp(targetTide, moonTide, this.nightFactor);
      }
      this.tideOffset += (targetTide - this.tideOffset) * Math.min(1, dt * 2.2);

      // 3) 昼夜自然温度曲线（白天太阳越低越暖热；黄昏转舒爽；夜晚静谧清凉，把月亮拉极高可降月夜初雪）
      let targetTemp;
      if (!this.isNight) {
        const sunHeatCurve = this.sun.y <= 410
          ? clamp((this.sun.y - 75) / 335, 0, 1)
          : lerp(1.0, 0.48, clamp((this.sun.y - 410) / 160, 0, 1));
        targetTemp = clamp(0.18 + sunHeatCurve * 0.74, 0.12, 0.94);
      } else {
        const moonWarmth = clamp((this.moon.y - 70) / 320, 0, 1);
        targetTemp = clamp(0.26 + moonWarmth * 0.22, 0.22, 0.50);
      }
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
      const sunOverSea = !this.isNight && this.nightFactor < 0.35 && this.sun.x < 780 && this.sun.y > 235 && this.sun.y < 525;
      if (sunOverSea && this.clouds.length < 13) {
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
          const cx = clamp(this.sun.x + (Math.random() - 0.5) * 110, 90, 740);
          const cy = clamp(135 + Math.random() * 175, 84, 345);
          const nc = this.spawnCloud(cx, cy, 0.42 + Math.random() * 0.28, 36 + Math.random() * 28);
          nc.squashX = 0.72;
          nc.squashY = 1.24;
        }
      }

      let activeRainRate = 0;
      let oroSignal = 0;
      this.alpineRainHits = 0;
      this.alpineSnowHits = 0;
      this._whirlwindCooldown = Math.max(0, this._whirlwindCooldown - dt);

      for (let i = this.clouds.length - 1; i >= 0; i--) {
        const c = this.clouds[i];
        if (c.internalFlash > 0.005) {
          c.flashPhase = (c.flashPhase || 0) + dt;
          c.internalFlash = Math.max(0, c.internalFlash - dt * 1.95);
        } else {
          c.internalFlash = 0;
        }
        // 1) 轻柔湿海绵攥紧 + 阻尼弹簧微回弹（不再等比压成扁饼！）
        const squeezeTarget = c.squeezing ? 1.0 : 0.0;
        const glowTarget = (c.grabbed || c.squeezing) ? 1.0 : 0.0;
        c.squeezeAmt += (squeezeTarget - c.squeezeAmt) * Math.min(1, dt * (c.squeezing ? 6.8 : 8.5));
        c.grabGlow += (glowTarget - c.grabGlow) * Math.min(1, dt * 9.0);

        // 松手瞬间给一个温柔的蓬松回弹冲量
        if (c.wasSqueezing && !c.squeezing) {
          c.squashVx += 0.95;
          c.squashVy -= 0.72;
        }
        c.wasSqueezing = c.squeezing;

        const tremorX = c.squeezeAmt > 0.05 ? Math.sin(this.time * 7.2 + c.seed) * 0.016 * c.squeezeAmt : 0;
        const tremorY = c.squeezeAmt > 0.05 ? Math.cos(this.time * 6.4 + c.seed * 1.3) * 0.014 * c.squeezeAmt : 0;
        // 攥紧时横向柔和内收、云腹微坠聚水；仅抓握拖动时微幅舒展
        const targetSqX = c.squeezing
          ? 0.90 + tremorX
          : c.grabbed
            ? 1.03
            : 1.0;
        const targetSqY = c.squeezing
          ? 1.07 + tremorY
          : c.grabbed
            ? 0.98
            : 1.0;

        // 欠阻尼弹簧物理（k=52, damp=9.2 -> 柔和松软的云朵回弹质感）
        const kSpring = 52;
        const damp = Math.exp(-9.2 * dt);
        c.squashVx = (c.squashVx + (targetSqX - c.squashX) * kSpring * dt) * damp;
        c.squashVy = (c.squashVy + (targetSqY - c.squashY) * kSpring * dt) * damp;
        c.squashX = clamp(c.squashX + c.squashVx * dt, 0.76, 1.32);
        c.squashY = clamp(c.squashY + c.squashVy * dt, 0.76, 1.28);

        // 真实地形抬升物理（Orographic Lift）：西风将海面湿云推上东侧高寒山坡时，强制爬升、绝热冷却并凝结成地形雨/雪！
        const groundBelow = this.getGroundY(c.x);
        const groundAhead = this.getGroundY(clamp(c.x + 110, 0, this.w));
        const slopeRise = Math.max(0, groundBelow - groundAhead); // >0 表示前方山体陡升
        const onAlpineSlope = c.x > 2580 && c.x < 4080;
        const movingEast = c.vx > 5 || this.wind > 16;

        let isOrographic = false;
        if (onAlpineSlope && (slopeRise > 3 || c.x > 3460) && movingEast) {
          const pushStrength = clamp((Math.max(c.vx, this.wind * 0.5) - 4) / 70, 0.25, 1.4);
          const slopeStrength = clamp(slopeRise / 42 + (c.x > 3500 ? 0.45 : 0), 0.2, 1.25);
          const condense = pushStrength * slopeStrength;
          // 湿云撞山绝热凝结：水汽浓缩、云团膨胀并向山峰上方抬升！
          c.moisture = clamp(c.moisture + condense * 0.24 * dt, 0.15, 1.48);
          c.radius = clamp(c.radius + condense * 3.8 * dt, 34, 108);
          isOrographic = c.moisture > 0.72;
          oroSignal = Math.max(oroSignal, clamp(condense * 0.85, 0, 1));
        }

        if (!c.grabbed) {
          // 撞上高寒雪峰主脊时风速略微受阻，使云团在峰顶盘旋凝结降雪，而非一闪而过
          const peakDrag = c.x > 3520 && c.x < 4020 ? 0.58 : 1.0;
          c.vx += (this.wind * 0.42 * peakDrag - c.vx) * Math.min(1, dt * 2.2);
          // 地形强迫抬升目标高度：保持云底柔和贴着雪峰上方 ~82px 爬升翻越
          const minSafeY = Math.min(460, Math.max(76, groundBelow - 86));
          if (c.y > minSafeY) {
            c.vy += ((minSafeY - c.y) * 2.4 - c.vy) * Math.min(1, dt * 4.0);
          } else {
            c.vy += (0 - c.vy) * Math.min(1, dt * 3.0);
          }
          c.x += c.vx * dt;
          c.y = clamp(c.y + c.vy * dt, 62, 460);

          const wrapMargin = c.radius * 1.85 * (c.aspectX || 1);
          if (c.x > this.w + wrapMargin) c.x = -wrapMargin * 0.9;
          if (c.x < -wrapMargin) c.x = this.w + wrapMargin * 0.9;
        }

        // 滞回降水开关（Hysteresis）：防止云团水汽在 0.84 / 0.94 临界值上下逐帧抖动，彻底消除天空闪烁
        if (!c.autoPouring) {
          if (c.moisture > 0.94 || (isOrographic && c.moisture > 0.84)) {
            c.autoPouring = true;
          }
        } else {
          const stopThreshold = isOrographic ? 0.72 : 0.80;
          if (c.moisture < stopThreshold) {
            c.autoPouring = false;
          }
        }
        const pouring = c.squeezing || c.autoPouring;
        c.rainOutput = 0;
        if (pouring && c.moisture > 0.02) {
          // 水汽将尽时雨量自然稀疏收尾，而非满额大雨突然一刀切停！
          const tailScale = smoothstep(0.02, 0.26, c.moisture);
          const rate = (c.squeezing ? 44 : isOrographic ? 24 : 18) * (0.28 + 0.72 * tailScale);
          // 东侧局部高寒地形降雪权重更轻，避免山谷晴空因一朵远山雪云被整体压暗
          activeRainRate += (c.squeezing ? 0.75 : isOrographic ? 0.28 : 0.35) * tailScale;
          // 仅液态降雨产生雨声（雪花无声飘落）；供镜头紧致局部空间雨声采样使用
          const liquidFactor = smoothstep(0.32, 0.36, this.getLocalTemperature(c.x));
          c.rainOutput = (c.squeezing ? 0.95 : isOrographic ? 0.42 : 0.55) * tailScale * liquidFactor;
          c.moisture -= (c.squeezing ? 0.165 : isOrographic ? 0.052 : 0.042) * dt;
          // 半径仅极缓慢微缩，把主体缩减交给“云冠先下沉淡出 -> 云腹变薄 -> 边缘剥离碎雾”的分层消融！
          c.radius = Math.max(24, c.radius - (c.squeezing ? 2.1 : 0.55) * dt);

          // 边降雨边从云缘飘散出 1~2 缕极轻水彩碎雾
          c.wispTimer += dt * (c.squeezing ? 3.2 : 1.1);
          if (c.wispTimer >= 1.0) {
            c.wispTimer = 0;
            this.spawnCloudWisp(c, 1, false);
          }

          c.rainTimer += dt * rate;
          while (c.rainTimer >= 1) {
            c.rainTimer -= 1;
            const rainSpread = lerp(1.55, 1.05, c.squeezeAmt) * (0.65 + 0.35 * tailScale) * (c.aspectX || 1);
            const px = c.x + (Math.random() - 0.5) * c.radius * rainSpread;
            const py = c.y + c.radius * (0.26 + c.squeezeAmt * 0.09) * (c.aspectY || 1);
            // 按海拔局地气温决定降雨还是降雪：山谷暖雨 × 雪峰大雪可同时发生！
            const localCold = this.getLocalTemperature(px) < 0.34;
            if (localCold) {
              if (this.snowflakes.length < 480) {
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
              if (this.raindrops.length < 560) {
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

        // 水汽耗尽自然化作轻雾消隐（alpha 已渐隐至 0，彻底消除突然消失跳变）
        if (c.moisture <= 0.02) {
          this.spawnCloudWisp(c, 3, true);
          this.clouds.splice(i, 1);
        }
      }
      this.orographicIntensity += (oroSignal - this.orographicIntensity) * Math.min(1, dt * 2.0);

      this.checkCloudMerges();
      // 一阶指数平滑滤波：让天色阴晴、丁达尔光与雨声丝滑过渡，杜绝任何瞬时跳变
      const targetRainAudio = clamp(activeRainRate, 0, 1);
      this.rainAudioLevel += (targetRainAudio - this.rainAudioLevel) * Math.min(1, dt * 2.4);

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

      for (let i = this.cloudWisps.length - 1; i >= 0; i--) {
        const cw = this.cloudWisps[i];
        cw.life -= dt;
        if (cw.life <= 0) {
          this.cloudWisps.splice(i, 1);
          continue;
        }
        cw.vx += (this.wind * 0.45 - cw.vx) * Math.min(1, dt * 1.8);
        cw.x += cw.vx * dt;
        cw.y += cw.vy * dt;
        cw.r += dt * 6.5;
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
        const gy = this.getEffectiveSurfaceY(rd.x);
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
        const gy = this.getEffectiveSurfaceY(sf.x);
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
      const windNorm = clamp(Math.abs(this.wind) / 260, 0, 1);
      for (let i = 0; i < this.trees.length; i++) {
        const tr = this.trees[i];
        // 柔性饱和风弯（tanh 柔和封顶）+ 强风树冠阵风颤动，避免大风把整棵树僵硬推倒
        const stiffness = tr.kind === 'oak' ? 0.78 : tr.kind === 'pine' ? 0.96 : 1.05;
        const windBend = Math.tanh(this.wind / 230) * 0.21 * stiffness;
        const gustFlutter =
          Math.sin(this.time * (1.8 + windNorm * 2.8) + tr.seed) * (0.015 + windNorm * 0.032) * stiffness;
        const targetSway = clamp(tr.baseTilt + windBend + gustFlutter, -0.26, 0.26);
        tr.swayVel += (targetSway - tr.sway) * 18 * dt;
        tr.swayVel *= Math.pow(0.10, dt);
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
        this.audio.update(this.wind, this.rainAudioLevel, this.activeFireCount, this.nightFactor);
      }
    }

    spawnWaterRipple(x, y, maxR = 14, kind = 'sea') {
      if (this.waterRipples.length >= 74) return;
      this.waterRipples.push({
        x,
        y,
        r: 1.5,
        maxR: maxR * (0.78 + Math.random() * 0.48),
        life: 0.56 + Math.random() * 0.24,
        maxLife: 0.80,
        kind,
      });
    }

    onRainHit(x, y) {
      if (x > 2680) this.alpineRainHits++;

      // v1.6 水面雨纹：雨滴落入海湾、未冰封高山天池、叠瀑双翡翠潭或村口小溪时激起细密同心水圈
      const seaY = this.getSeaY();
      if (x < 638 && y >= seaY - 3 && Math.random() < 0.52) {
        // 落点分布在透视海湾水面上，立体感更自然
        const depthShift = Math.random() * Math.max(12, Math.min(135, this.h - seaY - 18));
        const rx = clamp(x - depthShift * 0.16, 18, 610 - depthShift * 0.22);
        this.spawnWaterRipple(rx, seaY + depthShift, 13 + depthShift * 0.04, 'sea');
      } else if (x >= 3228 && x <= 3592 && y <= this.alpineLakeSurfaceY + 6 && Math.random() < 0.60) {
        const depthShift = Math.random() * 18;
        this.spawnWaterRipple(x, this.alpineLakeSurfaceY + 2 + depthShift, 10.5, 'lake');
      } else if (x >= 2905 && x <= 3165 && Math.random() < 0.42) {
        // 东境两座叠瀑翡翠跌水潭
        if (Math.abs(x - 3120) < 36) {
          this.spawnWaterRipple(3120 + (Math.random() - 0.5) * 44, 535 + (Math.random() - 0.5) * 14, 9.5, 'pool');
        } else if (Math.abs(x - 2954) < 44) {
          this.spawnWaterRipple(2954 + (Math.random() - 0.5) * 54, 620 + (Math.random() - 0.5) * 16, 10.5, 'pool');
        }
      }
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
      if (x > 2720) this.alpineSnowHits++;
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

    /**
     * 紧致局部空间雨声采样器（围绕镜头焦点 camX 收紧听觉半径）：
     * - 仅对当前镜头近旁 ~420px 内的液态降雨云与下落雨滴响应，彻底告别全图 4200px 都能听见雨声的串音感
     * - 自动计算加权立体声像 pan 与最近雨幕距离近度 closeness（驱动远雨柔和低通衰减）
     */
    sampleLocalRainAudio(camX, camY, zoom = 1.0) {
      const hearingRadius = 420; // 紧凑听觉半径（超出雨幕边缘 420px 即完全归零）
      let levelSum = 0;
      let panWeighted = 0;
      let maxProximity = 0;

      // 1) 按每朵正在下液态雨的云团与镜头中心的水平距离计算紧致衰减
      for (let i = 0; i < this.clouds.length; i++) {
        const c = this.clouds[i];
        if (!c.rainOutput || c.rainOutput < 0.01) continue;
        const curtainHalfW = c.radius * 0.65 * (c.aspectX || 1);
        const dx = c.x - camX;
        const edgeDist = Math.max(0, Math.abs(dx) - curtainHalfW);
        if (edgeDist >= hearingRadius) continue;

        const norm = 1 - edgeDist / hearingRadius;
        // 陡峭自然衰减曲线（norm^2.3）：正下方清晰饱满，移开半屏即迅速轻柔淡出至静音
        const prox = Math.pow(norm, 2.3);
        const contrib = c.rainOutput * prox;
        levelSum += contrib;
        panWeighted += clamp(dx / (hearingRadius * 0.85), -0.80, 0.80) * contrib;
        if (prox > maxProximity) maxProximity = prox;
      }

      // 2) 补充镜头近旁正在落下的液态雨滴尾音（松手停雨后随最后几滴雨落地自然收尾，范围同样严锁在 ±340px 内）
      if (this.raindrops.length > 0) {
        let nearDropPower = 0;
        let dropPanSum = 0;
        for (let i = 0; i < this.raindrops.length; i++) {
          const rd = this.raindrops[i];
          const dx = rd.x - camX;
          const adx = Math.abs(dx);
          if (adx >= 340) continue;
          const p = Math.pow(1 - adx / 340, 2.0);
          nearDropPower += p;
          dropPanSum += clamp(dx / 290, -0.80, 0.80) * p;
        }
        if (nearDropPower > 0.5) {
          const dropLevel = clamp(nearDropPower / 42, 0, 0.65);
          if (dropLevel > levelSum) {
            const blendPan = dropPanSum / nearDropPower;
            const extra = dropLevel - levelSum;
            levelSum = dropLevel;
            panWeighted += blendPan * extra;
            maxProximity = Math.max(maxProximity, clamp(nearDropPower / 24, 0, 1));
          }
        }
      }

      const zoomGain = lerp(0.82, 1.15, clamp((zoom - 0.65) / 1.15, 0, 1));
      const finalLevel = clamp(levelSum * zoomGain, 0, 1);
      const pan = levelSum > 0.001 ? clamp(panWeighted / levelSum, -0.80, 0.80) : 0;
      return {
        level: finalLevel,
        pan,
        closeness: clamp(maxProximity, 0, 1),
      };
    }

    /** 判断某世界 X 坐标上空是否正在下雨（供村民打伞/欢呼/躲雨精准感知） */
    isRainingAt(x) {
      for (let i = 0; i < this.clouds.length; i++) {
        const c = this.clouds[i];
        if ((c.squeezing || c.moisture > 0.94) && Math.abs(c.x - x) < c.radius * 1.35 * (c.aspectX || 1)) {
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

      // v1.6 推进水面雨纹扩散
      for (let i = this.waterRipples.length - 1; i >= 0; i--) {
        const rp = this.waterRipples[i];
        rp.life -= dt;
        if (rp.life <= 0) {
          this.waterRipples.splice(i, 1);
          continue;
        }
        const prog = 1 - rp.life / rp.maxLife;
        rp.r = lerp(1.5, rp.maxR, 1 - Math.pow(1 - prog, 2.0));
      }

      // v1.6 推进轻柔小微旋风物理（沿坡面优雅滑行 + 旋起麦浪与花瓣微尘）
      for (let i = this.whirlwinds.length - 1; i >= 0; i--) {
        const ww = this.whirlwinds[i];
        ww.life -= dt;
        if (ww.life <= 0) {
          this.whirlwinds.splice(i, 1);
          continue;
        }
        ww.vx += (this.wind * 0.24 - ww.vx) * Math.min(1, dt * 1.4);
        ww.x = clamp(ww.x + ww.vx * dt, 50, this.w - 50);
        const surfY = Math.min(this.getGroundY(ww.x) + 22, this.getSeaY() + 18);
        ww.y += (surfY - ww.y) * Math.min(1, dt * 4.5);
        ww.phase += dt * 8.5 * ww.spinDir;

        const lifeEnv = Math.sin(clamp(1 - ww.life / ww.maxLife, 0, 1) * Math.PI);
        // 轻拂脚下麦穗产生旋转波浪
        for (let wi = 0; wi < this.wheat.length; wi++) {
          const wh = this.wheat[wi];
          const dx = wh.x - ww.x;
          if (Math.abs(dx) < 68) {
            const k = (1 - Math.abs(dx) / 68) * lifeEnv;
            wh.bendVel += Math.sin(ww.phase + dx * 0.12) * 3.8 * k * dt;
          }
        }
        // 更新卷起的旋转花瓣/麦芒/水花
        for (let m = 0; m < ww.motes.length; m++) {
          const mt = ww.motes[m];
          mt.angle += dt * (5.2 + (1 - mt.heightFrac) * 4.5) * ww.spinDir;
          mt.heightFrac += dt * 0.42;
          if (mt.heightFrac > 1.05) {
            mt.heightFrac = 0.02;
          }
          mt.rot += dt * 4.2 * ww.spinDir;
        }
      }
    }
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.ValleySim = ValleySim;
  global.WeatherValley.WORLD_CONFIG = WORLD_CONFIG;
})(window);
