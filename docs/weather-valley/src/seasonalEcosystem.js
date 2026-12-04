// seasonalEcosystem.js — v1.5 深度四季微生态、屋顶动态积雪滴水、夏夜蓝眼泪、春樱候鸟编队与金秋丰收篝火
(function (global) {
  'use strict';

  const Art = global.WeatherValley.ArtKit;
  const { clamp, lerp, smoothstep, hash1 } = Art;

  class SeasonalEcosystem {
    constructor(sim, village, ecology, alpine, wonders, backdrop) {
      this.sim = sim;
      this.village = village;
      this.ecology = ecology;
      this.alpine = alpine;
      this.wonders = wonders;
      this.backdrop = backdrop;
      this.w = sim.w;
      this.h = sim.h;

      // 1) 山谷建筑屋顶、石桥与风车帽动态积雪 [0..1]
      this.valleySnow = 0;
      this.alpineRoofSnow = 0.25;
      this.roofDrips = [];

      // 2) 春季：候鸟 V 字编队 & 樱瓣微风加量
      this.migratoryFlock = null;
      this._flockCooldown = 8.0;

      // 3) 夏季：温暖星夜左岸海湾「蓝眼泪」（荧光海浪）
      this.blueTearsAlpha = 0;
      this.blueTearsExcite = 0; // 划风惊浪或飞鱼跃水时激起的额外荧光浪涌
      this.blueTearsSparks = [];

      // 4) 秋季：村落广场金秋丰收小篝火（x=1352, y=736，位于农舍与谷仓前开阔草坪，零遮挡零穿模）
      this.bonfireX = 1352;
      this.bonfireY = 736;
      this.bonfirePresence = 0; // 秋季显现度 [0..1]
      this.bonfireLit = 0;      // 火焰燃烧强度 [0..1]
      this.bonfireRainOut = 0;  // 被大雨浇灭后的潮湿冷却计时
      this.bonfireSparks = [];
      this.bonfireSmoke = [];

      // 5) v1.8.1 深度四季实体生态（春花蒲公英+彩蝶 / 夏野莓高草+蜻蜓 / 秋可吹飞落叶毯+蘑菇芒草南瓜 / 冬起伏雪堆+冰洼+雪地脚印+轻雪）
      this.springClumps = [];
      this.butterflies = [];
      this.dandelionSeeds = [];

      this.summerClumps = [];
      this.dragonflies = [];

      this.fallenLeaves = [];
      this.autumnProps = [];

      this.winterDrifts = [];
      this.winterPuddles = [];
      this.snowFootprints = [];
      this.winterFlurries = [];

      // 6) v1.8.2 四季草坡深化交互状态
      // 春：蒲公英湿土抽芽花丛 + 农舍篱笆木质蜂箱 & 采蜜小蜜蜂
      this.sproutedFlowers = [];
      this.beehive = {
        x: 1134,
        y: sim.getGroundY(1134) + 14,
        progress: 0,
        honeyFill: 0.25,
        honeyJars: 0,
        shake: 0,
        shakeVel: 0,
      };
      this.bees = [];

      // 夏：滩涂晒海盐潮池 + 雷雨荧光蘑菇环
      this.saltPools = [
        { x: 618, y: 762, rx: 20, ry: 6.5, water: 1.0, salt: 0.0, vaporTimer: 0, shimmerPhase: 0.4 },
        { x: 608, y: 846, rx: 23, ry: 7.5, water: 1.0, salt: 0.0, vaporTimer: 0, shimmerPhase: 2.6 },
      ];
      this.saltVapors = [];
      this.lightningSeeds = [];
      this.fairyRings = [];
      this.fairySpores = [];

      // 秋：划风聚落叶堆 + 篝火添叶助燃 + 秋高气爽手绘风筝
      this.leafPiles = [];
      this.bonfireBoost = 0;
      this.kite = null;
      this._kiteCooldown = 2.0;

      // 冬：冰洼冰裂与滑冰痕 + 雪堆旁村民打雪仗
      this.snowballs = [];
      this.snowballPoofs = [];
      this._snowballTimer = 4.5;
      this._iceCrackSoundCooldown = 0;

      // 7) v1.8.3 跨区水陆流动叙事：小溪漂流宣纸小船（石桥溪源 -> 入海口 -> 西海湾，夏夜点亮蓝眼泪尾波）
      this.paperBoats = [];
      this._paperBoatTimer = 6.5;
      this._boatLaunchCooldown = 0;

      // 8) v1.9.0 四季社区微仪式状态（春花筏 / 夏港湾夜集串灯 / 秋麦穗丰收拱门 / 冬暖窗冰灯）
      this.winterLanternPulse = {};
      this.ritualWitnessed = false;

      // 9) v1.9.2 破晓草叶晨露 / 冬晨六角霜晶 & 划风抖露微光粒子
      this.morningDewdrops = [];
      this.dewSparks = [];
      this.dewVapors = [];
      this._dewAudioCooldown = 0;

      // 通用轻盈互动微光粒子（芽光/蜜光/盐晶/荧光孢子）
      this.meadowMotes = [];

      this._initSeasonalMeadowProps();
      this.reset();
    }

    reset() {
      this.valleySnow = 0;
      this.alpineRoofSnow = 0.25;
      this.roofDrips = [];

      this.migratoryFlock = null;
      this._flockCooldown = 8.0;

      this.blueTearsAlpha = 0;
      this.blueTearsExcite = 0;
      this.blueTearsSparks = [];

      this.bonfirePresence = 0;
      this.bonfireLit = 0;
      this.bonfireRainOut = 0;
      this.bonfireSparks = [];
      this.bonfireSmoke = [];

      this.dandelionSeeds = [];
      this.snowFootprints = [];
      this.winterFlurries = [];
      for (let i = 0; i < this.fallenLeaves.length; i++) {
        const lf = this.fallenLeaves[i];
        lf.x = lf.homeX;
        lf.y = lf.homeY;
        lf.vx = 0;
        lf.vy = 0;
        lf.airborne = false;
      }

      // v1.8.2 重置四季草坡深化交互
      this.sproutedFlowers = [];
      this.beehive.progress = 0;
      this.beehive.honeyFill = 0.25;
      this.beehive.honeyJars = 0;
      this.beehive.shake = 0;
      this.beehive.shakeVel = 0;
      this._initBees();

      for (let i = 0; i < this.saltPools.length; i++) {
        this.saltPools[i].water = 1.0;
        this.saltPools[i].salt = 0.0;
      }
      this.saltVapors = [];
      this.lightningSeeds = [];
      this.fairyRings = [];
      this.fairySpores = [];

      this.leafPiles = [];
      this.bonfireBoost = 0;
      this.kite = null;
      this._kiteCooldown = 2.0;

      for (let i = 0; i < this.winterPuddles.length; i++) {
        this.winterPuddles[i].iceCrack = 0;
        this.winterPuddles[i].skateMarks = [];
      }
      this.snowballs = [];
      this.snowballPoofs = [];
      this._snowballTimer = 4.5;
      this._iceCrackSoundCooldown = 0;
      this.paperBoats = [];
      this._paperBoatTimer = 6.5;
      this._boatLaunchCooldown = 0;
      this.winterLanternPulse = {};
      this.ritualWitnessed = false;
      this.dewSparks = [];
      this.dewVapors = [];
      this._dewAudioCooldown = 0;
      for (let i = 0; i < this.morningDewdrops.length; i++) {
        this.morningDewdrops[i].shaken = 0;
      }
      this.meadowMotes = [];
    }

    _initBees() {
      this.bees = [];
      const bx = this.beehive.x;
      const by = this.beehive.y - 12;
      for (let i = 0; i < 5; i++) {
        this.bees.push({
          x: bx + (hash1(i * 7.1) - 0.5) * 18,
          y: by + (hash1(i * 11.3) - 0.5) * 12,
          vx: 0,
          vy: 0,
          state: 'toFlower', // 'toFlower' | 'pollinate' | 'toHive'
          targetX: bx + 60 + i * 35,
          targetY: by - 6,
          timer: 0.4 + i * 0.35,
          wingPhase: hash1(i * 5.9) * Math.PI * 2,
          carryingPollen: false,
        });
      }
    }

    _spawnMeadowMotes(x, y, count, color, upSpeed = 24) {
      for (let i = 0; i < count; i++) {
        if (this.meadowMotes.length >= 64) break;
        const ang = Math.random() * Math.PI * 2;
        const spd = 12 + Math.random() * 26;
        this.meadowMotes.push({
          x: x + (Math.random() - 0.5) * 10,
          y: y + (Math.random() - 0.5) * 8,
          vx: Math.cos(ang) * spd + this.sim.wind * 0.08,
          vy: Math.sin(ang) * spd * 0.6 - upSpeed * (0.6 + Math.random() * 0.6),
          r: 1.4 + Math.random() * 1.4,
          color,
          life: 0.75 + Math.random() * 0.55,
          maxLife: 1.3,
        });
      }
    }

    // ==================== v1.8.2 跨模块接口（雷电/商船/鹿群/村民/轻点） ====================

    /** 供 valleySim.js 与 climateAdaptation.js 调用：记录落雷/避雷接地位置，雨后长出雷雨荧光蘑菇环 */
    onLightningStrike(wx, wy) {
      const sim = this.sim;
      if (wx < 790 || wx > 2660) return;
      const topY = sim.getGroundY(wx);
      const botY = Math.min(this.h - 28, sim.getApproxFrontKnollY(wx) - 24);
      if (botY <= topY + 26) return;

      // 寻找落雷点附近合法的草地坐标
      let spot = null;
      for (let att = 0; att < 18; att++) {
        const tx = clamp(wx + (Math.random() - 0.5) * 90, 800, 2640);
        const ty = lerp(sim.getGroundY(tx) + 26, Math.min(this.h - 28, sim.getApproxFrontKnollY(tx) - 22), 0.25 + Math.random() * 0.55);
        if (sim.isGroundSpotValid(tx, ty, { roadPad: 24, creekPad: 30, minSpacing: 65, existing: this.fairyRings })) {
          spot = { x: tx, y: ty };
          break;
        }
      }
      if (!spot) {
        spot = { x: clamp(wx, 810, 2620), y: clamp(topY + 46, topY + 26, botY) };
      }

      if (this.lightningSeeds.length >= 5) this.lightningSeeds.shift();
      this.lightningSeeds.push({
        x: spot.x,
        y: spot.y,
        life: 48.0,
      });
    }

    /** 供 ecologyChain.js 商船靠港时调用：收购村落酿好的蜂蜜罐，兑换额外繁荣与光尘！ */
    exportHoneyToShip(shipX, shipY) {
      if (!this.beehive || this.beehive.honeyJars <= 0) return 0;
      const jars = this.beehive.honeyJars;
      this.beehive.honeyJars = 0;
      this.beehive.honeyFill = 0.15;
      this._spawnMeadowMotes(this.beehive.x, this.beehive.y - 16, 8, '#ffd85c', 30);
      if (this.village) {
        this.village.addProsperity(jars * 1.5, shipX + 20, shipY - 56, 'sparkle');
      }
      if (this.sim.audio && this.sim.audio.playBeeBuzz) {
        this.sim.audio.playBeeBuzz(this.beehive.x);
      }
      return jars;
    }

    /** 供 villageLife.js 渔夫查询：是否有晒好待采收的夏日海盐潮池 */
    getHarvestableSaltPool() {
      for (let i = 0; i < this.saltPools.length; i++) {
        if (this.saltPools[i].salt >= 0.82) return this.saltPools[i];
      }
      return null;
    }

    harvestSaltPool(pool) {
      if (!pool || pool.salt < 0.65) return false;
      pool.salt = 0.06;
      pool.water = Math.max(pool.water, 0.72);
      this._spawnMeadowMotes(pool.x, pool.y - 4, 10, '#ffffff', 32);
      if (this.village) {
        this.village.addProsperity(1.5, pool.x, pool.y - 18, 'sparkle');
      }
      if (this.sim.audio && this.sim.audio.playSaltChime) {
        this.sim.audio.playSaltChime(pool.x);
      }
      return true;
    }

    /** 供 easternEcology.js 梅花鹿查询：是否有发光的荧光蘑菇环可好奇闻嗅 */
    getNearestFairyRing(x, maxDist = 280) {
      if (this.fairyRings.length === 0) return null;
      let best = null;
      let bestD = maxDist;
      for (let i = 0; i < this.fairyRings.length; i++) {
        const fr = this.fairyRings[i];
        if (fr.grow < 0.55) continue;
        const d = Math.abs(fr.x - x);
        if (d < bestD) {
          bestD = d;
          best = fr;
        }
      }
      return best;
    }

    /** 供 villageLife.js 查询：秋日附近是否有可踢可扑的厚实红叶堆 */
    getPlayableLeafPile(vx, maxDist = 175) {
      const sw = this.sim.getSeasonWeights();
      if (sw.autumn < 0.25) return null;
      let best = null;
      let bestD = maxDist;
      for (let i = 0; i < this.leafPiles.length; i++) {
        const lp = this.leafPiles[i];
        if (lp.size < 0.52 || lp.cooldown > 0) continue;
        const d = Math.abs(lp.x - vx);
        if (d < bestD) {
          bestD = d;
          best = lp;
        }
      }
      return best;
    }

    kickLeafPile(pile, awardProsperity = true) {
      if (!pile) return false;
      pile.cooldown = 3.5;
      pile.size = Math.max(0.18, pile.size - 0.52);

      // 将周围散落红叶与额外 12 片落叶高高踢向空中旋舞！
      const leafCols = ['#d85c3c', '#e68c3a', '#f0bc48', '#b84e34', '#c9723c'];
      let kicked = 0;
      for (let i = 0; i < this.fallenLeaves.length && kicked < 14; i++) {
        const lf = this.fallenLeaves[i];
        if (!lf.airborne && Math.hypot(lf.x - pile.x, lf.y - pile.y) < 160) {
          lf.airborne = true;
          lf.x = pile.x + (Math.random() - 0.5) * 20;
          lf.y = pile.y - 4;
          lf.vx = (Math.random() - 0.5) * 145 + this.sim.wind * 0.35;
          lf.vy = -(72 + Math.random() * 68);
          lf.rotSpd = (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 6);
          kicked++;
        }
      }
      this._spawnMeadowMotes(pile.x, pile.y - 8, 8, leafCols[Math.floor(Math.random() * leafCols.length)], 40);
      if (this.sim.audio && this.sim.audio.playLeafRustle) {
        this.sim.audio.playLeafRustle(pile.x);
      }
      if (awardProsperity && this.village) {
        this.village.addProsperity(0.9, pile.x, pile.y - 22, 'heart');
      }
      if (pile.size <= 0.22) {
        const idx = this.leafPiles.indexOf(pile);
        if (idx >= 0) this.leafPiles.splice(idx, 1);
      }
      return true;
    }

    /** 供 villageLife.js 查询：冬季某位置附近是否有结实可滑行的镜面冰洼 */
    getSkatablePuddle(vx, maxDist = 145) {
      const sim = this.sim;
      const sw = sim.getSeasonWeights();
      if (sw.winter < 0.28 || sim.groundSnow < 0.30 || sim.temperature > 0.355) return null;
      let best = null;
      let bestD = maxDist;
      for (let i = 0; i < this.winterPuddles.length; i++) {
        const pd = this.winterPuddles[i];
        if ((pd.iceCrack || 0) > 0.25) continue;
        const d = Math.abs(pd.x - vx);
        if (d < bestD) {
          bestD = d;
          best = pd;
        }
      }
      return best;
    }

    isPuddleUnsafe(pd) {
      if (!pd) return true;
      return (pd.iceCrack || 0) > 0.30 || this.sim.groundSnow < 0.24 || this.sim.temperature > 0.365;
    }

    addSkateMark(pd, x, y, angle) {
      if (!pd) return;
      if (!pd.skateMarks) pd.skateMarks = [];
      if (pd.skateMarks.length >= 18) pd.skateMarks.shift();
      pd.skateMarks.push({
        ox: clamp(x - pd.x, -pd.rx * 0.72, pd.rx * 0.72),
        oy: clamp(y - pd.y, -pd.ry * 0.65, pd.ry * 0.65),
        angle,
        life: 5.5,
        maxLife: 5.5,
      });
    }

    /** 供 villageLife.js 或内部调度：在冬日草坡上抛出可爱雪球打雪仗 */
    spawnSnowball(fromX, fromY, toX, toY, targetVillager = null) {
      if (this.snowballs.length >= 8) return;
      const dur = clamp(Math.hypot(toX - fromX, toY - fromY) / 145, 0.45, 1.15);
      this.snowballs.push({
        startX: fromX,
        startY: fromY - 14,
        targetX: toX,
        targetY: toY - 14,
        x: fromX,
        y: fromY - 14,
        t: 0,
        dur,
        arcH: 26 + Math.min(34, Math.abs(toX - fromX) * 0.18),
        targetVillager,
      });
    }

    // ==================== v1.8.3 跨区水陆流动叙事：小溪漂流纸船 ====================

    _sampleCreekPoint(uNorm) {
      const pts = this.backdrop && this.backdrop.creekPts;
      if (!pts || pts.length < 2) {
        return { x: 820, y: 774, tx: -1, ty: 0.15, total: 460 };
      }
      const segs = [];
      let total = 0;
      for (let i = 1; i < pts.length; i++) {
        const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
        total += d;
        segs.push(total);
      }
      const target = clamp(uNorm, 0, 1) * Math.max(1, total);
      let idx = 0;
      while (idx < segs.length - 1 && segs[idx] < target) idx++;
      const prevD = idx === 0 ? 0 : segs[idx - 1];
      const p0 = pts[idx];
      const p1 = pts[idx + 1];
      const span = Math.max(0.001, segs[idx] - prevD);
      const t = clamp((target - prevD) / span, 0, 1);
      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      const len = Math.hypot(dx, dy) || 1;
      return {
        x: lerp(p0.x, p1.x, t),
        y: lerp(p0.y, p1.y, t),
        tx: dx / len,
        ty: dy / len,
        total,
      };
    }

    _nearestCreekU(wx, wy) {
      const pts = this.backdrop && this.backdrop.creekPts;
      if (!pts || pts.length < 2) return null;
      let bestDist = Infinity;
      let bestU = 0.12;
      const samples = 24;
      for (let i = 0; i <= samples; i++) {
        const u = i / samples;
        const p = this._sampleCreekPoint(u);
        const d = Math.hypot(wx - p.x, wy - p.y);
        if (d < bestDist) {
          bestDist = d;
          bestU = u;
        }
      }
      return { dist: bestDist, u: bestU };
    }

    launchPaperBoat(startU = 0.08, playSound = true) {
      if (this.paperBoats.length >= 5) {
        // 移除最老的一艘海湾远船，保持流畅与画面整洁
        this.paperBoats.shift();
      }
      const sIdx = this.getSeasonIndex();
      const cargos = [
        { id: 'sakura_petal', color: '#f9b4c8', glow: '#ffd6e4' }, // 春樱折笺
        { id: 'summer_dew',   color: '#88f2ff', glow: '#b8fbff' }, // 夏夜萤灯
        { id: 'maple_leaf',   color: '#f2a44c', glow: '#ffd888' }, // 秋枫暖叶
        { id: 'pine_ember',   color: '#ffd67a', glow: '#ffea9c' }, // 冬夜松火
      ];
      const cargo = cargos[sIdx % cargos.length];
      const paperTones = ['#fbf6ea', '#f7f0df', '#f4f7f5', '#fdf4e6'];
      const startSample = this._sampleCreekPoint(startU);
      const boat = {
        phase: 'creek', // 'creek' | 'bay'
        u: clamp(startU, 0.04, 0.96),
        x: startSample.x,
        y: startSample.y,
        vx: -28,
        vy: 0,
        angle: Math.atan2(startSample.ty, startSample.tx),
        lateralPhase: Math.random() * Math.PI * 2,
        bobOffset: 0,
        bobVel: 0,
        boost: 0,
        wakeTimer: 0.15,
        cargo,
        paperColor: paperTones[Math.floor(Math.random() * paperTones.length)],
        wishCollected: false,
        age: 0,
        alpha: 1.0,
        scale: 0.92 + Math.random() * 0.18,
      };
      this.paperBoats.push(boat);
      if (this.sim.spawnWaterRipple) {
        this.sim.spawnWaterRipple(boat.x, boat.y + 2, 13, 'pool');
      }
      if (playSound && this.sim.audio && this.sim.audio.playPaperBoatLaunch) {
        this.sim.audio.playPaperBoatLaunch(boat.x);
      }
      return boat;
    }

    /** 供 westernOcean.js 仲夏跃鲸落水时调用：海湾巨浪温柔颠起海上漂流的纸船并激起荧光尾波！ */
    onWhaleWave(wx, wy) {
      for (let i = 0; i < this.paperBoats.length; i++) {
        const b = this.paperBoats[i];
        if (b.phase !== 'bay') continue;
        const dist = Math.hypot(b.x - wx, b.y - wy);
        if (dist < 420) {
          const k = 1 - dist / 420;
          b.bobVel -= (26 + 22 * k);
          b.vx += (b.x >= wx ? 1 : -1) * (18 + 26 * k);
          if (this.blueTearsAlpha > 0.12) {
            this.spawnBlueTearSparks(b.x, b.y + 3, 4);
          }
        }
      }
    }

    /** v1.9.0 获取冬季暖窗冰灯夜门前手绘冰壳小灯坐标清单 */
    getActiveWinterIceLanterns() {
      const sim = this.sim;
      const sw = sim.getSeasonWeights();
      const evening = clamp(sim.nightFactor * 1.15 + sim.duskFactor * 0.55, 0, 1);
      const vis = clamp(smoothstep(0.28, 0.58, sw.winter) * smoothstep(0.22, 0.52, evening), 0, 1);
      if (vis <= 0.02) return [];
      const lm = sim.config.landmarks;
      const list = [
        { id: 'cottage',  x: lm.cottageX + 16, y: sim.getGroundY(lm.cottageX) + 12, vis },
        { id: 'barn',     x: lm.barnX - 18,    y: sim.getGroundY(lm.barnX) + 14,    vis },
        { id: 'windmill', x: lm.windmillX + 18, y: sim.getGroundY(lm.windmillX) + 12, vis },
      ];
      if (this.village && this.village.buildProgress.bakery >= 0.92) {
        list.push({ id: 'bakery', x: lm.bakeryX - 24, y: sim.getGroundY(lm.bakeryX) + 10, vis });
      }
      if (this.wonders) {
        list.push({ id: 'watermill', x: this.wonders.millX + 20, y: this.wonders.millY + 3, vis });
      }
      return list;
    }

    /** v1.9.0 供 villageLife 查询：春季是否有樱瓣花筏正穿过村口石拱桥 */
    getActiveSpringBoatAtBridge() {
      const sw = this.sim.getSeasonWeights();
      if (sw.spring < 0.30 || this.paperBoats.length === 0) return null;
      for (let i = 0; i < this.paperBoats.length; i++) {
        const b = this.paperBoats[i];
        if (b.phase === 'creek' && b.u >= 0.04 && b.u <= 0.48) {
          return b;
        }
      }
      return null;
    }

    /** v1.9.0 获取盛夏港湾夜集串灯能见度 [0..1] */
    getSummerHarborLightsAlpha() {
      const sim = this.sim;
      const sw = sim.getSeasonWeights();
      const nightOrDusk = clamp(sim.nightFactor * 1.15 + sim.duskFactor * 0.55, 0, 1);
      const clearOk = clamp(1 - sim.rainAudioLevel * 2.2, 0, 1);
      return clamp(smoothstep(0.28, 0.55, sw.summer) * smoothstep(0.26, 0.58, nightOrDusk) * clearOk, 0, 1);
    }

    /** v1.8.2 + v1.8.3 + v1.9.0 悬停与轻点检测 */
    hitTestInteractive(wx, wy) {
      const sw = this.sim.getSeasonWeights();

      // 0a) 轻点漂流中的宣纸纸船 -> 拾取小船携带的季节微光心愿并助推小船前行！
      for (let i = this.paperBoats.length - 1; i >= 0; i--) {
        const b = this.paperBoats[i];
        if (Math.hypot(wx - b.x, wy - (b.y - 4)) < 24) {
          return { type: 'paperBoat', target: b };
        }
      }

      // 0b) v1.9.0 轻点冬夜门前冰壳小灯 -> 烛芯摇曳增亮并溅起冰晶星芒！
      const iceLts = this.getActiveWinterIceLanterns();
      for (let i = 0; i < iceLts.length; i++) {
        const il = iceLts[i];
        if (il.vis > 0.25 && Math.hypot(wx - il.x, wy - (il.y - 5)) < 16) {
          return { type: 'winterIceLantern', target: il };
        }
      }

      if (this.beehive.progress > 0.35 && Math.hypot(wx - this.beehive.x, wy - (this.beehive.y - 12)) < 24) {
        return { type: 'beehive', target: this.beehive };
      }
      if (this.kite && !this.kite.reeling && Math.hypot(wx - this.kite.x, wy - this.kite.y) < 28) {
        return { type: 'kite', target: this.kite };
      }
      for (let i = 0; i < this.saltPools.length; i++) {
        const sp = this.saltPools[i];
        if (sp.salt > 0.65 && Math.hypot((wx - sp.x) / (sp.rx + 8), (wy - sp.y) / (sp.ry + 10)) <= 1.0) {
          return { type: 'saltPool', target: sp };
        }
      }
      for (let i = 0; i < this.fairyRings.length; i++) {
        const fr = this.fairyRings[i];
        if (fr.grow > 0.4 && Math.hypot(wx - fr.x, wy - fr.y) < 28) {
          return { type: 'fairyRing', target: fr };
        }
      }
      if (sw.autumn > 0.18) {
        for (let i = 0; i < this.leafPiles.length; i++) {
          const lp = this.leafPiles[i];
          if (Math.hypot(wx - lp.x, wy - (lp.y - 6)) < 26) {
            return { type: 'leafPile', target: lp };
          }
        }
      }
      if (this.sim.groundSnow > 0.35) {
        for (let i = 0; i < this.winterDrifts.length; i++) {
          const dr = this.winterDrifts[i];
          if (Math.hypot((wx - dr.x) / dr.rx, (wy - dr.y) / (dr.ry + 6)) <= 1.0) {
            return { type: 'snowdrift', target: dr };
          }
        }
      }
      // 0b) 轻点村口石拱桥或山谷小溪水面 -> 随手折一艘手绘宣纸小船顺溪入海！
      if (wx >= 585 && wx <= 1030 && wy >= 660 && wy <= 835) {
        const near = this._nearestCreekU(wx, wy);
        if (near && near.dist < 26) {
          return { type: 'creekLaunch', u: clamp(near.u, 0.06, 0.88) };
        }
      }
      return null;
    }

    handleTap(wx, wy) {
      const hit = this.hitTestInteractive(wx, wy);
      if (!hit) return false;
      const audio = this.sim.audio;

      if (hit.type === 'paperBoat') {
        const b = hit.target;
        b.bobVel -= 22;
        b.boost = Math.min(1.6, b.boost + 1.1);
        if (!b.wishCollected) {
          b.wishCollected = true;
          this._spawnMeadowMotes(b.x, b.y - 8, 8, b.cargo.glow, 28);
          if (this.village) {
            this.village.addProsperity(0.95, b.x, b.y - 20, 'heart');
          }
          if (audio && audio.playWishChime) audio.playWishChime();
        } else {
          this._spawnMeadowMotes(b.x, b.y - 6, 4, b.cargo.color, 20);
          if (audio && audio.playPaperBoatLaunch) audio.playPaperBoatLaunch(b.x);
        }
        if (b.phase === 'bay' && this.blueTearsAlpha > 0.12) {
          this.onBaySplash(b.x, b.y + 2);
        }
        return true;
      }

      if (hit.type === 'creekLaunch') {
        if (this._boatLaunchCooldown <= 0) {
          this._boatLaunchCooldown = 0.55;
          this.launchPaperBoat(hit.u, true);
        }
        return true;
      }

      if (hit.type === 'winterIceLantern') {
        const il = hit.target;
        this.winterLanternPulse[il.id] = 1.0;
        this.ritualWitnessed = true;
        this._spawnMeadowMotes(il.x, il.y - 8, 7, '#ffe89c', 26);
        this._spawnMeadowMotes(il.x, il.y - 6, 4, '#ccf4ff', 22);
        if (audio && audio.playIcicleChime) audio.playIcicleChime(il.x);
        return true;
      }

      if (hit.type === 'beehive') {
        this.beehive.shakeVel += (Math.random() < 0.5 ? -1 : 1) * 5.2;
        for (let i = 0; i < this.bees.length; i++) {
          this.bees[i].vx += (Math.random() - 0.5) * 65;
          this.bees[i].vy -= 24 + Math.random() * 20;
        }
        if (this.beehive.honeyJars > 0) {
          const jars = this.beehive.honeyJars;
          this.beehive.honeyJars = 0;
          this._spawnMeadowMotes(this.beehive.x, this.beehive.y - 16, 9, '#ffd85c', 32);
          if (this.village) {
            this.village.addProsperity(jars * 1.2, this.beehive.x, this.beehive.y - 28, 'heart');
          }
        } else {
          this._spawnMeadowMotes(this.beehive.x, this.beehive.y - 14, 5, '#ffe88a', 24);
        }
        if (audio && audio.playBeeBuzz) audio.playBeeBuzz(this.beehive.x);
        return true;
      }

      if (hit.type === 'saltPool') {
        return this.harvestSaltPool(hit.target);
      }

      if (hit.type === 'fairyRing') {
        const fr = hit.target;
        this._spawnMeadowMotes(fr.x, fr.y - 6, 10, '#8cf5c8', 26);
        if (audio && audio.playWishChime) audio.playWishChime();
        return true;
      }

      if (hit.type === 'leafPile') {
        return this.kickLeafPile(hit.target, true);
      }

      if (hit.type === 'kite' && this.kite) {
        this.kite.vy -= 58;
        this.kite.vx += (this.sim.wind >= 0 ? 1 : -1) * 32;
        this._spawnMeadowMotes(this.kite.x, this.kite.y, 5, '#ffe89c', 18);
        if (audio && audio.playWindSwipe) audio.playWindSwipe(0.35);
        return true;
      }

      if (hit.type === 'snowdrift') {
        const dr = hit.target;
        this._spawnMeadowMotes(dr.x, dr.y - 4, 10, '#ffffff', 36);
        if (audio && audio.playSnowPoof) audio.playSnowPoof(dr.x);
        return true;
      }
      return false;
    }

    /** v1.8.1 按全谷 5 层空间规则预布局四季大草坡实体景物（避让小路、溪流、建筑、礁石与树根！） */
    _initSeasonalMeadowProps() {
      const sim = this.sim;
      const meadowZones = [
        [790, 925, 42, 76],
        [1035, 1380, 34, 108],
        [1415, 1900, 36, 118],
        [1960, 2620, 48, 128],
      ];

      // 1) 春季：26 簇手绘野花丛与蒲公英绒球 + 9 只灵动彩蝶
      this.springClumps = [];
      const flowerPalettes = [
        ['#f8b0c4', '#ffe8f0', '#fce278'], // 樱粉春花
        ['#fff8e6', '#fce072', '#e8a244'], // 奶白黄蕊雏菊
        ['#8ec6ee', '#d4ecfc', '#fff3a8'], // 勿忘我天蓝
        ['#d2b4ee', '#f2e6ff', '#ffe88a'], // 紫罗兰花簇
      ];
      for (let i = 0; i < 26; i++) {
        const spot = sim.findValidGroundSpot({
          zones: meadowZones,
          topMargin: 24,
          bottomMargin: 18,
          roadPad: 20,
          creekPad: 26,
          itemPad: 8,
          minSpacing: 46,
          existing: this.springClumps,
          maxAttempts: 40,
        });
        if (!spot) continue;
        this.springClumps.push({
          x: spot.x,
          y: spot.y,
          kind: i % 3 === 0 ? 'dandelion' : 'blossom',
          pal: flowerPalettes[i % flowerPalettes.length],
          scale: 0.85 + hash1(i * 11.7 + 2.3) * 0.42,
          phase: hash1(i * 17.3) * Math.PI * 2,
          puffReload: 0, // 蒲公英被吹散后的绒球再生计时
        });
      }

      this.butterflies = [];
      const bCols = ['#ffe678', '#a8dcf6', '#fab8cc', '#fff6dc'];
      for (let i = 0; i < 9; i++) {
        const bx = 860 + hash1(i * 23.1 + 1.4) * 1680;
        const by = sim.getGroundY(bx) + 18 + hash1(i * 13.9) * 84;
        this.butterflies.push({
          x: bx,
          y: by,
          homeX: bx,
          homeY: by,
          vx: 0,
          vy: 0,
          targetX: bx,
          targetY: by,
          color: bCols[i % bCols.length],
          wingPhase: hash1(i * 7.7) * Math.PI * 2,
          scale: 0.82 + hash1(i * 5.3) * 0.34,
          restTimer: 0,
          retargetTimer: 0.5 + hash1(i * 9.1) * 2.5,
        });
      }

      // 2) 夏季：22 簇盛夏野莓矮灌木与高草雏菊 + 6 只溪谷草坡蜻蜓
      this.summerClumps = [];
      for (let i = 0; i < 22; i++) {
        const spot = sim.findValidGroundSpot({
          zones: meadowZones,
          topMargin: 26,
          bottomMargin: 18,
          roadPad: 22,
          creekPad: 24,
          itemPad: 10,
          minSpacing: 52,
          existing: this.summerClumps,
          maxAttempts: 40,
        });
        if (!spot) continue;
        this.summerClumps.push({
          x: spot.x,
          y: spot.y,
          kind: i % 2 === 0 ? 'berryBush' : 'tallMeadow',
          berryColor: i % 4 === 0 ? '#5c78c8' : '#e05858',
          scale: 0.86 + hash1(i * 13.3 + 4.1) * 0.38,
          phase: hash1(i * 19.1) * Math.PI * 2,
        });
      }

      this.dragonflies = [];
      for (let i = 0; i < 6; i++) {
        const nearCreek = i < 2;
        const dx = nearCreek ? 850 + i * 110 : 1120 + hash1(i * 29.3) * 1260;
        const dy = sim.getGroundY(dx) + 8 + hash1(i * 17.7) * 65;
        this.dragonflies.push({
          x: dx,
          y: dy,
          vx: 0,
          vy: 0,
          targetX: dx,
          targetY: dy,
          nearCreek,
          bodyColor: i % 2 === 0 ? '#4ec6d4' : '#e59c44',
          hoverTimer: 0.6 + hash1(i * 11.1) * 1.4,
          wingPhase: hash1(i * 5.9) * Math.PI * 2,
          facing: 1,
        });
      }

      // 3) 秋季：85 片可被划风卷起飞舞的地面落叶毯 + 18 簇秋日蘑菇/金黄芒草/田野南瓜
      this.fallenLeaves = [];
      const leafCols = ['#d85c3c', '#e68c3a', '#f0bc48', '#b84e34', '#c9723c'];
      for (let i = 0; i < 85; i++) {
        const fx = 810 + hash1(i * 17.9 + 0.7) * 1860;
        const topY = sim.getGroundY(fx);
        const botY = Math.min(this.h - 24, sim.getApproxFrontKnollY(fx) - 8);
        if (botY <= topY + 24) continue;
        const fy = lerp(topY + 18, botY, hash1(i * 29.1 + 3.2));
        if (fx <= 2040 && Math.abs(fy - sim.getPathY(fx)) < 14) continue;
        this.fallenLeaves.push({
          x: fx,
          y: fy,
          homeX: fx,
          homeY: fy,
          vx: 0,
          vy: 0,
          airborne: false,
          rot: hash1(i * 7.3) * Math.PI * 2,
          rotSpd: 0,
          size: 3.0 + hash1(i * 5.1) * 2.4,
          color: leafCols[i % leafCols.length],
          phase: hash1(i * 13.7) * Math.PI * 2,
        });
      }

      this.autumnProps = [];
      for (let i = 0; i < 18; i++) {
        const spot = sim.findValidGroundSpot({
          zones: meadowZones,
          topMargin: 24,
          bottomMargin: 18,
          roadPad: 20,
          creekPad: 26,
          itemPad: 8,
          minSpacing: 58,
          existing: this.autumnProps,
          maxAttempts: 42,
        });
        if (!spot) continue;
        const kind = i % 3 === 0 ? 'pampas' : i % 3 === 1 ? 'mushrooms' : 'pumpkinPatch';
        this.autumnProps.push({
          x: spot.x,
          y: spot.y,
          kind,
          scale: 0.86 + hash1(i * 15.1 + 1.9) * 0.36,
          phase: hash1(i * 21.7) * Math.PI * 2,
        });
      }

      // 4) 冬季：16 座起伏手绘雪堆（Snowdrifts）+ 5 处镜面小冰洼
      this.winterDrifts = [];
      for (let i = 0; i < 16; i++) {
        const spot = sim.findValidGroundSpot({
          zones: [
            [820, 930, 44, 72],
            [1060, 1400, 40, 102],
            [1440, 1920, 44, 114],
            [2000, 2640, 50, 122],
          ],
          topMargin: 26,
          bottomMargin: 22,
          roadPad: 24,
          creekPad: 32,
          itemPad: 12,
          minSpacing: 84,
          existing: this.winterDrifts,
          maxAttempts: 42,
        });
        if (!spot) continue;
        this.winterDrifts.push({
          x: spot.x,
          y: spot.y,
          rx: 28 + hash1(i * 11.3) * 26,
          ry: 8 + hash1(i * 7.9) * 6,
          tilt: (hash1(i * 19.7) - 0.5) * 0.16,
        });
      }

      this.winterPuddles = [];
      for (let i = 0; i < 5; i++) {
        const spot = sim.findValidGroundSpot({
          zones: [
            [1060, 1340, 56, 98],
            [1460, 1860, 58, 108],
            [2060, 2540, 62, 114],
          ],
          topMargin: 34,
          bottomMargin: 26,
          roadPad: 28,
          creekPad: 36,
          itemPad: 14,
          minSpacing: 140,
          existing: this.winterPuddles,
          maxAttempts: 45,
        });
        if (!spot) continue;
        this.winterPuddles.push({
          x: spot.x,
          y: spot.y,
          rx: 18 + hash1(i * 13.7) * 13,
          ry: 5.5 + hash1(i * 9.3) * 3.5,
          seed: hash1(i * 23.1) * 10,
        });
      }

      // 5) v1.9.2 44 颗草坡破晓晨露 / 冬晨六角霜晶锚点（避让道路、溪流、建筑与礁石）
      this.morningDewdrops = [];
      for (let i = 0; i < 44; i++) {
        const spot = sim.findValidGroundSpot({
          zones: meadowZones,
          topMargin: 22,
          bottomMargin: 18,
          roadPad: 18,
          creekPad: 24,
          itemPad: 6,
          minSpacing: 34,
          existing: this.morningDewdrops,
          maxAttempts: 36,
        });
        if (!spot) continue;
        this.morningDewdrops.push({
          x: spot.x,
          y: spot.y,
          r: 1.7 + hash1(i * 7.7 + 1.1) * 1.35,
          phase: hash1(i * 13.3 + 2.7) * Math.PI * 2,
          speed: 1.9 + hash1(i * 9.1) * 1.8,
          shaken: 0,
        });
      }
    }

    /** 供 villageLife.js 调用：冬季在雪毯上留下一对浅浅的雪地脚印 */
    recordSnowFootprint(x, y, facing = 1, isSmall = false) {
      if (this.sim.groundSnow < 0.32) return;
      if (this.snowFootprints.length >= 64) this.snowFootprints.shift();
      this.snowFootprints.push({
        x,
        y: y + 1.5,
        facing,
        r: isSmall ? 1.5 : 2.1,
        life: 13.0,
        maxLife: 13.0,
      });
    }

    /** 获取当前主季节索引：0=春, 1=夏, 2=秋, 3=冬 */
    getSeasonIndex() {
      const s = this.wonders ? this.wonders.season : 0.55;
      return Math.floor(s) % 4;
    }

    /** 玩家点击季节图标或按 C 键时，平滑切换至下一个季节并附带柔和气候暗示 */
    cycleSeason() {
      if (!this.wonders) return 0;
      const nextIdx = (this.getSeasonIndex() + 1) % 4;
      // 跳至新季节的典型中段（春=0.42, 夏=1.45, 秋=2.40, 冬=3.42）
      const targets = [0.42, 1.45, 2.40, 3.42];
      if (this.wonders.setSeasonManual) this.wonders.setSeasonManual(targets[nextIdx]);
      else this.wonders.season = targets[nextIdx];

      const sim = this.sim;
      sim.season = this.wonders.season;
      if (nextIdx === 0) {
        // 春：温和回暖（无论昼夜均解除冬日极寒锁定）+ 召出候鸟编队 + 加速冰雪消融
        if (!sim.isNight && sim.sun.y < 210) sim.sun.y = 245;
        if (sim.isNight && sim.moon.y < 190) sim.moon.y = 215;
        if (sim.climate && sim.climate.onSeasonWarmup) sim.climate.onSeasonWarmup(0.55);
        this._flockCooldown = Math.min(this._flockCooldown, 1.2);
      } else if (nextIdx === 1) {
        // 夏：晴暖盛夏，彻底融雪化冰，夏夜海湾浮现蓝眼泪与萤火
        if (!sim.isNight) sim.sun.y = clamp(sim.sun.y, 265, 340);
        if (sim.isNight && sim.moon.y < 210) sim.moon.y = 235;
        if (sim.climate && sim.climate.onSeasonWarmup) sim.climate.onSeasonWarmup(0.85);
      } else if (nextIdx === 2) {
        // 秋：金秋清爽，草坡转金黄，广场支起丰收篝火与南瓜
        if (!sim.isNight) sim.sun.y = clamp(sim.sun.y, 215, 305);
        if (sim.isNight && sim.moon.y < 185) sim.moon.y = 205;
        if (sim.climate && sim.climate.onSeasonWarmup) sim.climate.onSeasonWarmup(0.60);
      } else if (nextIdx === 3) {
        // 冬：高寒降温，大地渐覆柔白雪毯，加速天池结冰、屋顶积雪与冰柱凝结
        if (!sim.isNight) sim.sun.y = Math.min(sim.sun.y, 132);
        else sim.moon.y = Math.min(sim.moon.y, 115);
        this.valleySnow = Math.max(this.valleySnow, 0.36);
        sim.groundSnow = Math.max(sim.groundSnow, 0.32);
      }
      if (sim.audio && sim.audio.playWishChime) sim.audio.playWishChime();
      return nextIdx;
    }

    /** 玩家划空掀风时与蓝眼泪、春樱、篝火火星的即时联动 */
    onWindGust(wx, wy, vx, vy) {
      const spd = Math.hypot(vx, vy);
      if (spd < 35) return;

      // 0) 划风拂过小溪或海湾 -> 顺势吹推漂流宣纸纸船扬帆加速！
      if (wx < 1080 && wy > 640 && this.paperBoats.length > 0) {
        for (let i = 0; i < this.paperBoats.length; i++) {
          const b = this.paperBoats[i];
          const d = Math.hypot(b.x - wx, b.y - wy);
          if (d < 220) {
            const k = 1 - d / 220;
            if (b.phase === 'creek') {
              b.boost = clamp(b.boost + clamp((-vx * 0.004 + spd * 0.002) * k, 0.15, 1.4), 0, 2.0);
            } else {
              b.vx = clamp(b.vx + vx * 0.18 * k, -110, 48);
              b.vy = clamp(b.vy + vy * 0.08 * k, -26, 26);
              if (this.blueTearsAlpha > 0.12) {
                this.spawnBlueTearSparks(b.x, b.y + 3, 2);
              }
            }
          }
        }
      }

      // 1) 在西岸海湾划风惊浪 -> 蓝眼泪瞬间大盛！
      if (wx < 760 && this.blueTearsAlpha > 0.08) {
        this.blueTearsExcite = clamp(this.blueTearsExcite + spd / 420, 0, 1.4);
        this.spawnBlueTearSparks(clamp(wx, 180, 620), clamp(wy, this.sim.getSeaY() + 8, this.h - 24), 5);
      }

      const sw = this.sim.getSeasonWeights();

      // 1b) 春季划风掠过蒲公英 -> 吹散满空飘舞的白绒蒲公英伞种 + 惊起彩蝶翻飞！
      if (sw.spring > 0.20) {
        for (let i = 0; i < this.springClumps.length; i++) {
          const cl = this.springClumps[i];
          if (cl.kind !== 'dandelion' || cl.puffReload > 0) continue;
          if (Math.hypot(cl.x - wx, cl.y - 12 - wy) < 175) {
            cl.puffReload = 9.0;
            for (let k = 0; k < 6; k++) {
              if (this.dandelionSeeds.length >= 44) break;
              this.dandelionSeeds.push({
                x: cl.x + (Math.random() - 0.5) * 10,
                y: cl.y - 14 + (Math.random() - 0.5) * 8,
                vx: clamp(vx * 0.34, -150, 150) + (Math.random() - 0.5) * 32,
                vy: -24 - Math.random() * 34 + clamp(vy * 0.14, -30, 15),
                age: 0,
                life: 4.4 + Math.random() * 2.0,
                maxLife: 6.4,
                phase: Math.random() * Math.PI * 2,
              });
            }
          }
        }
        for (let i = 0; i < this.butterflies.length; i++) {
          const bf = this.butterflies[i];
          if (Math.hypot(bf.x - wx, bf.y - wy) < 200) {
            bf.restTimer = 0;
            bf.vx += clamp(vx * 0.24, -110, 110);
            bf.vy -= 28 + Math.random() * 22;
          }
        }
      }

      // 1c) 秋季划风掠过地面落叶毯 -> 真实将静止落叶卷上天空、顺风聚成红叶堆，吹向篝火还能助燃添柴！
      if (sw.autumn > 0.22 && spd > 65) {
        let sweptCount = 0;
        for (let i = 0; i < this.fallenLeaves.length; i++) {
          const lf = this.fallenLeaves[i];
          const d = Math.hypot(lf.x - wx, lf.y - wy);
          if (d < 215) {
            const k = 1 - d / 215;
            lf.airborne = true;
            lf.vx += clamp(vx * 0.42 * k, -180, 180) + (Math.random() - 0.5) * 28;
            lf.vy = Math.min(lf.vy, -(36 + Math.random() * 56) * (0.45 + 0.55 * k));
            lf.rotSpd = (vx >= 0 ? 1 : -1) * (4.5 + Math.random() * 6.5);
            sweptCount++;
          }
        }
        // 划风把多片落叶推向下风口草坡 -> 自动聚拢堆积出蓬松手绘红叶堆！
        if (sweptCount >= 3 && wx > 840 && wx < 2520) {
          const pushDir = vx >= 0 ? 1 : -1;
          const pileX = clamp(wx + pushDir * (48 + Math.random() * 44), 880, 2480);
          const pileY = clamp(
            Math.max(this.sim.getGroundY(pileX) + 34, wy + 10),
            this.sim.getGroundY(pileX) + 28,
            Math.min(this.h - 28, this.sim.getApproxFrontKnollY(pileX) - 18)
          );
          // 若吹向点着的广场篝火 -> 火苗蹿高爆出暖金火星！
          if (this.bonfireLit > 0.22 && Math.hypot(pileX - this.bonfireX, pileY - this.bonfireY) < 160) {
            this.bonfireBoost = Math.min(1.0, this.bonfireBoost + 0.65);
            for (let k = 0; k < 8; k++) {
              if (this.bonfireSparks.length >= 44) break;
              this.bonfireSparks.push({
                x: this.bonfireX + (Math.random() - 0.5) * 16,
                y: this.bonfireY - 12,
                vx: clamp(vx * 0.22, -90, 90) + (Math.random() - 0.5) * 34,
                vy: -48 - Math.random() * 52,
                r: 1.5 + Math.random() * 1.6,
                life: 0.9 + Math.random() * 0.6,
                maxLife: 1.5,
              });
            }
          } else {
            // 优先叠厚附近已有的落叶堆；否则在合法草地新聚一堆（最多 4 堆）
            let nearPile = null;
            for (let p = 0; p < this.leafPiles.length; p++) {
              if (Math.hypot(this.leafPiles[p].x - pileX, this.leafPiles[p].y - pileY) < 130) {
                nearPile = this.leafPiles[p];
                break;
              }
            }
            if (nearPile) {
              nearPile.size = clamp(nearPile.size + 0.16, 0.3, 1.0);
              nearPile.life = 42.0;
            } else if (
              this.leafPiles.length < 4 &&
              this.sim.isGroundSpotValid(pileX, pileY, { roadPad: 22, creekPad: 28, minSpacing: 110, existing: this.leafPiles })
            ) {
              this.leafPiles.push({
                x: pileX,
                y: pileY,
                size: 0.38,
                seed: Math.random() * 100,
                life: 42.0,
                cooldown: 0,
              });
            }
          }
        }
      }

      // 1d) 秋季划风实时托举手绘风筝飞向高空（甚至可调皮推向厚积雨云触发静电彩蛋！）
      if (this.kite && !this.kite.reeling) {
        const dk = Math.hypot(this.kite.x - wx, this.kite.y - wy);
        if (dk < 280) {
          const w = 1 - dk / 280;
          this.kite.vx += clamp(vx * 0.34 * w, -160, 160);
          this.kite.vy += clamp(vy * 0.28 * w - Math.abs(vx) * 0.12 * w, -120, 60);
        }
      }

      // 1e) v1.9.2 划风掠过破晓晨露/冬晨霜晶草坡 -> 抖落晶亮露珠星芒并伴随清脆露珠声！
      if (this.sim.morningDew > 0.12 && this.sim.nightFactor < 0.55 && wy > 520 && spd > 55) {
        let shakenNow = 0;
        const frostMode = this.sim.temperature < 0.34 || sw.winter >= 0.45;
        for (let i = 0; i < this.morningDewdrops.length; i++) {
          const dd = this.morningDewdrops[i];
          if (dd.shaken > 0) continue;
          const dist = Math.hypot(dd.x - wx, dd.y - wy);
          if (dist < 195) {
            dd.shaken = 9.5;
            shakenNow++;
            for (let k = 0; k < 2; k++) {
              if (this.dewSparks.length >= 64) this.dewSparks.shift();
              this.dewSparks.push({
                x: dd.x + (Math.random() - 0.5) * 6,
                y: dd.y - 3,
                vx: clamp(vx * 0.28, -140, 140) + (Math.random() - 0.5) * 34,
                vy: -(28 + Math.random() * 44),
                r: 1.3 + Math.random() * 1.3,
                frost: frostMode,
                life: 0.65 + Math.random() * 0.45,
                maxLife: 1.1,
              });
            }
          }
        }
        if (shakenNow > 0 && this._dewAudioCooldown <= 0) {
          this._dewAudioCooldown = 0.58;
          if (this.sim.audio && this.sim.audio.playDewShake) {
            this.sim.audio.playDewShake(wx);
          }
        }
      }

      // 2) 划风掠过秋夜篝火 -> 火星随风跃起旋转！
      if (this.bonfireLit > 0.2 && Math.hypot(wx - this.bonfireX, wy - this.bonfireY) < 260) {
        for (let k = 0; k < 5; k++) {
          if (this.bonfireSparks.length > 40) break;
          this.bonfireSparks.push({
            x: this.bonfireX + (Math.random() - 0.5) * 14,
            y: this.bonfireY - 8,
            vx: clamp(vx * 0.28, -110, 110) + (Math.random() - 0.5) * 26,
            vy: -36 - Math.random() * 44,
            r: 1.4 + Math.random() * 1.4,
            life: 0.75 + Math.random() * 0.6,
            maxLife: 1.35,
          });
        }
      }
    }

    /** 码头飞鱼跃水时顺便激起几朵荧光蓝眼泪浪花 */
    onBaySplash(wx, wy) {
      if (this.blueTearsAlpha > 0.10) {
        this.blueTearsExcite = clamp(this.blueTearsExcite + 0.55, 0, 1.4);
        this.spawnBlueTearSparks(wx, wy, 7);
      }
    }

    /** 供 villageLife.js 查询：秋夜篝火是否点燃，让村民围坐取暖 */
    getActiveBonfireSpot() {
      if (this.bonfireLit > 0.35) {
        return { x: this.bonfireX, y: this.bonfireY, lit: this.bonfireLit };
      }
      return null;
    }

    spawnBlueTearSparks(x, y, count = 3) {
      for (let i = 0; i < count; i++) {
        if (this.blueTearsSparks.length >= 64) break;
        this.blueTearsSparks.push({
          x: x + (Math.random() - 0.5) * 44,
          y: clamp(y + (Math.random() - 0.5) * 32, this.sim.getSeaY() + 4, this.h - 10),
          vx: (Math.random() - 0.5) * 14 + this.sim.wind * 0.06,
          vy: (Math.random() - 0.5) * 8,
          r: 1.6 + Math.random() * 2.4,
          life: 1.1 + Math.random() * 1.1,
          maxLife: 2.2,
          phase: Math.random() * Math.PI * 2,
        });
      }
    }

    spawnMigratoryFlock() {
      const goingEast = this.sim.wind >= -45;
      const startX = goingEast ? -90 : this.w + 90;
      const baseY = 175 + Math.random() * 125;
      const count = 7;
      const birds = [];
      for (let i = 0; i < count; i++) {
        const rank = Math.ceil(i / 2);
        const side = i === 0 ? 0 : (i % 2 === 1 ? -1 : 1);
        birds.push({
          ox: -rank * 22 * (goingEast ? 1 : -1) + (Math.random() - 0.5) * 6,
          oy: side * rank * 13 + (Math.random() - 0.5) * 5,
          phase: i * 0.65,
          scale: i === 0 ? 1.05 : 0.85 + Math.random() * 0.16,
        });
      }
      this.migratoryFlock = {
        x: startX,
        y: baseY,
        baseY,
        dir: goingEast ? 1 : -1,
        vx: (goingEast ? 1 : -1) * (92 + clamp(Math.abs(this.sim.wind) * 0.16, 0, 35)),
        birds,
        phase: Math.random() * Math.PI * 2,
      };
    }

    // ==================== 每帧更新 ====================

    update(dt) {
      this.updateRoofSnowAndDrips(dt);
      this.updateSpringFlock(dt);
      this.updateSummerBlueTears(dt);
      this.updateAutumnBonfire(dt);
      this.updateSeasonalLivingMeadow(dt);
      this.updatePaperBoats(dt);
    }

    /** v1.8.3 跨区叙事推进：小溪漂流宣纸小船（石桥溪源 -> 入海口 -> 西海湾慢漂与夏夜蓝眼泪尾迹） */
    updatePaperBoats(dt) {
      const sim = this.sim;
      const t = sim.time;
      this._boatLaunchCooldown = Math.max(0, this._boatLaunchCooldown - dt);

      const creekLevel = this.ecology ? this.ecology.creekLevel : 0.62;
      // 水位充沛且非严寒冰封时，村落溪源自然放出一艘小纸船漂向海湾
      if (creekLevel > 0.24 && this.paperBoats.length < 3) {
        this._paperBoatTimer -= dt * (0.7 + creekLevel * 0.85);
        if (this._paperBoatTimer <= 0) {
          this._paperBoatTimer = 15.0 + Math.random() * 9.0;
          this.launchPaperBoat(0.06, false);
        }
      }

      const seaY = sim.getSeaY();
      for (let i = this.paperBoats.length - 1; i >= 0; i--) {
        const b = this.paperBoats[i];
        b.age += dt;
        b.boost = Math.max(0, b.boost - dt * 0.72);
        b.bobVel += (0 - b.bobOffset) * 28 * dt;
        b.bobVel *= Math.pow(0.08, dt);
        b.bobOffset = clamp(b.bobOffset + b.bobVel * dt, -14, 8);
        b.wakeTimer -= dt;

        if (b.phase === 'creek') {
          const speedPx = lerp(18, 56, creekLevel) + b.boost * 42 + clamp(-sim.wind * 0.08, -8, 18);
          const smNow = this._sampleCreekPoint(b.u);
          b.u += (Math.max(10, speedPx) / Math.max(120, smNow.total)) * dt;

          const sm = this._sampleCreekPoint(b.u);
          const nx = -sm.ty;
          const ny = sm.tx;
          const sway = Math.sin(t * 2.1 + b.lateralPhase) * (3.2 * lerp(0.4, 1.0, creekLevel));
          b.x = sm.x + nx * sway;
          b.y = sm.y + ny * sway + b.bobOffset * 0.35;
          const targetAng = Math.atan2(sm.ty, sm.tx) + Math.cos(t * 2.1 + b.lateralPhase) * 0.10;
          b.angle += (targetAng - b.angle) * Math.min(1, dt * 6.0);

          if (b.wakeTimer <= 0) {
            b.wakeTimer = 0.52;
            if (sim.spawnWaterRipple && b.u > 0.22) {
              sim.spawnWaterRipple(b.x + 4, b.y + 2, 9.5, 'pool');
            }
            if (b.cargo && b.cargo.id === 'sakura_petal' && this.sim.getSeasonWeights().spring > 0.35) {
              this._spawnMeadowMotes(b.x + 5, b.y + 1, 1, '#f9b8cc', 8);
              this.ritualWitnessed = true;
            }
          }

          // 到达河口（u >= 1.0）：无缝驶入西海湾！
          if (b.u >= 1.0) {
            b.phase = 'bay';
            b.vx = -22 - creekLevel * 18;
            b.vy = (Math.random() - 0.5) * 6;
            if (this.blueTearsAlpha > 0.12) {
              this.spawnBlueTearSparks(b.x, b.y + 3, 5);
            }
          }
        } else {
          // 'bay'：在西海湾随海浪、潮汐与山风悠然漂航，星夜点亮青蓝荧光尾迹！
          const targetVx = clamp(-16 + sim.wind * 0.14 - b.boost * 24, -68, 22);
          b.vx += (targetVx - b.vx) * Math.min(1, dt * 1.4);
          b.vy += (Math.sin(t * 0.8 + b.lateralPhase) * 5.0 - b.vy) * Math.min(1, dt * 1.8);
          b.x += b.vx * dt;
          const waveY = Math.sin(b.x * 0.036 - t * 2.5 + b.lateralPhase) * 2.2;
          b.y = clamp(b.y + b.vy * dt + waveY * dt * 2.5, seaY + 20, this.h - 28);
          // 柔和避免漂回沙滩上
          if (this.backdrop) {
            const shoreLimit = this.backdrop.getShorelineX(b.y) - sim.tideOffset * 1.95 - 12;
            if (b.x > shoreLimit) b.x = shoreLimit;
          }
          const targetAng = Math.atan2(b.vy + waveY * 1.5, b.vx);
          b.angle += Math.sin(targetAng - b.angle) * Math.min(1, dt * 4.5);

          if (b.wakeTimer <= 0) {
            b.wakeTimer = 0.45;
            if (sim.spawnWaterRipple) {
              sim.spawnWaterRipple(b.x + 5, b.y + 3, 12, 'sea');
            }
            if (this.blueTearsAlpha > 0.10) {
              this.spawnBlueTearSparks(b.x + 4, b.y + 3, 2);
            }
          }

          if (b.x < 28 || b.age > 52) {
            b.alpha -= dt * 0.55;
            if (b.alpha <= 0) {
              this.paperBoats.splice(i, 1);
            }
          }
        }
      }
    }

    /** v1.8.3 Stage 3A：绘制沿村口小溪穿桥入海的手绘水彩折纸小船 */
    renderPaperBoats(ctx) {
      if (this.paperBoats.length === 0) return;
      const sim = this.sim;
      const t = sim.time;
      const nf = sim.nightFactor;

      ctx.save();
      for (let i = 0; i < this.paperBoats.length; i++) {
        const b = this.paperBoats[i];
        // 穿过石拱桥桥洞正下方 (u ∈ [0.10, 0.24]) 时柔和隐入桥洞阴影，实现自然穿桥遮挡！
        let bridgeFade = 1.0;
        if (b.phase === 'creek' && b.u > 0.09 && b.u < 0.25) {
          const mid = Math.abs(b.u - 0.17) / 0.08;
          bridgeFade = lerp(0.14, 1.0, clamp(mid, 0, 1));
        }
        const vis = clamp(b.alpha * bridgeFade, 0, 1);
        if (vis < 0.04) continue;

        const facing = Math.cos(b.angle) >= 0 ? 1 : -1;
        const bobY = b.bobOffset + Math.sin(t * 3.4 + b.lateralPhase) * 1.3;
        const rock = Math.sin(t * 2.8 + b.lateralPhase) * 0.08 + clamp(b.bobVel * 0.006, -0.22, 0.22);

        ctx.save();
        ctx.globalAlpha = vis;
        ctx.translate(b.x, b.y + bobY);
        ctx.scale(b.scale * facing, b.scale);
        ctx.rotate(rock);

        // 水面清透冷影 + V 形细柔小尾波
        ctx.fillStyle = nf > 0.45 ? 'rgba(18, 42, 72, 0.34)' : 'rgba(34, 86, 102, 0.24)';
        ctx.beginPath();
        ctx.ellipse(0, 3.8, 10.5, 3.4, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = nf > 0.45 && this.blueTearsAlpha > 0.15
          ? 'rgba(128, 242, 255, 0.65)'
          : 'rgba(248, 255, 254, 0.56)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(-10, 2.2); ctx.quadraticCurveTo(-15, 0.5, -19, -1.5);
        ctx.moveTo(-10, 3.2); ctx.quadraticCurveTo(-15, 4.4, -19, 6.0);
        ctx.stroke();

        // 宣纸折纸船身（左亮暖宣纸 + 右淡赭折痕暗面）
        ctx.fillStyle = b.paperColor;
        ctx.strokeStyle = 'rgba(92, 76, 58, 0.56)';
        ctx.lineWidth = 0.95;
        ctx.beginPath();
        ctx.moveTo(11.5, -0.5);
        ctx.lineTo(7.2, 3.8);
        ctx.lineTo(-7.8, 3.8);
        ctx.lineTo(-11.2, -0.8);
        ctx.lineTo(0, 0.4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 船身中央折纸三角小帆（前亮面 + 后淡影面）
        ctx.fillStyle = '#fffdf7';
        ctx.beginPath();
        ctx.moveTo(0.8, -11.5);
        ctx.lineTo(6.2, 0.4);
        ctx.lineTo(-0.5, 0.6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#e8dec8';
        ctx.beginPath();
        ctx.moveTo(0.8, -11.5);
        ctx.lineTo(-0.5, 0.6);
        ctx.lineTo(-6.2, 0.2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // v1.9.0 春 · 花筏流灯：春季纸船船舷饰以粉樱花瓣花环！
        if (b.cargo && b.cargo.id === 'sakura_petal') {
          ctx.fillStyle = '#f9b8cc';
          ctx.beginPath();
          ctx.ellipse(-5.2, -0.4, 2.2, 1.3, -0.35, 0, Math.PI * 2);
          ctx.ellipse(5.0, -0.3, 2.2, 1.3, 0.35, 0, Math.PI * 2);
          ctx.ellipse(0.6, 1.4, 2.0, 1.1, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fff3b8';
          ctx.beginPath();
          ctx.arc(5.0, -0.3, 0.7, 0, Math.PI * 2);
          ctx.fill();
        }

        // 船内承载的季节信物/微光心愿（未拾取时轻轻闪烁，星夜宛如一盏漂流小烛船）
        if (!b.wishCollected || nf > 0.40) {
          const pulse = 0.78 + 0.22 * Math.sin(t * 5.0 + b.lateralPhase);
          ctx.fillStyle = nf > 0.40 ? '#ffe89c' : b.cargo.color;
          ctx.beginPath();
          ctx.arc(0.4, -2.2, 2.1 * pulse, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }
      ctx.restore();
    }

    /** v1.8.1 每帧推进四季大草坡生物与物理微互动（彩蝶/蒲公英种子/蜻蜓/吹飞落叶/雪地脚印/冬日轻雪） */
    updateSeasonalLivingMeadow(dt) {
      const sim = this.sim;
      const t = sim.time;
      const sw = sim.getSeasonWeights();

      // 1) 春季蒲公英再生与飘浮种子 + 彩蝶飞舞
      for (let i = 0; i < this.springClumps.length; i++) {
        if (this.springClumps[i].puffReload > 0) {
          this.springClumps[i].puffReload = Math.max(0, this.springClumps[i].puffReload - dt);
        }
      }
      if (sw.spring > 0.35 && Math.abs(sim.wind) > 55 && Math.random() < dt * 1.4 && this.dandelionSeeds.length < 36) {
        const dands = this.springClumps.filter((c) => c.kind === 'dandelion' && c.puffReload <= 0);
        if (dands.length > 0) {
          const pick = dands[Math.floor(Math.random() * dands.length)];
          this.dandelionSeeds.push({
            x: pick.x,
            y: pick.y - 14,
            vx: sim.wind * 0.36 + (Math.random() - 0.5) * 14,
            vy: -12 - Math.random() * 14,
            life: 3.8 + Math.random() * 1.8,
            maxLife: 5.6,
            phase: Math.random() * Math.PI * 2,
          });
        }
      }
      const meadowMoist =
        (this.ecology && this.ecology.recentRain > 0.14) ||
        sim.raindrops.length > 4 ||
        (this.ecology && this.ecology.creekLevel > 0.68);
      const sproutPalettes = [
        ['#f8b0c4', '#ffe8f0', '#fce278'],
        ['#fff8e6', '#fce072', '#e8a244'],
        ['#8ec6ee', '#d4ecfc', '#fff3a8'],
        ['#d2b4ee', '#f2e6ff', '#ffe88a'],
      ];
      for (let i = this.dandelionSeeds.length - 1; i >= 0; i--) {
        const ds = this.dandelionSeeds[i];
        ds.age = (ds.age || 0) + dt;
        ds.life -= dt;
        if (ds.life <= 0 || ds.x < 620 || ds.x > this.w - 40) {
          this.dandelionSeeds.splice(i, 1);
          continue;
        }
        ds.vx += (sim.wind * 0.42 - ds.vx) * Math.min(1, dt * 1.8);
        // 前 1.4 秒轻盈随风飘升，之后缓缓飘落草坡尝试生根发芽！
        const driftVy = ds.age < 1.35 ? -8 : 20;
        ds.vy += (driftVy + Math.sin(t * 2.4 + ds.phase) * 10 - ds.vy) * Math.min(1, dt * 1.8);
        ds.x += ds.vx * dt;
        ds.y += ds.vy * dt;

        if (ds.age > 1.2 && sw.spring > 0.12 && ds.x > 785 && ds.x < 2620) {
          const gy = sim.getGroundY(ds.x) + 26 + hash1(ds.phase * 13.7) * 76;
          if (ds.y >= gy && ds.vy > 0) {
            if (
              meadowMoist &&
              this.sproutedFlowers.length < 14 &&
              sim.isGroundSpotValid(ds.x, gy, { roadPad: 20, creekPad: 26, minSpacing: 34, existing: this.sproutedFlowers })
            ) {
              this.sproutedFlowers.push({
                x: ds.x,
                y: gy,
                grow: 0.05,
                scale: 0.88 + Math.random() * 0.34,
                pal: sproutPalettes[Math.floor(Math.random() * sproutPalettes.length)],
                phase: Math.random() * Math.PI * 2,
              });
              this._spawnMeadowMotes(ds.x, gy - 6, 5, '#d4f288', 22);
              if (sim.audio && sim.audio.playSproutPop) sim.audio.playSproutPop(ds.x);
              if (this.village) this.village.addProsperity(0.45, ds.x, gy - 16, 'sparkle');
            }
            this.dandelionSeeds.splice(i, 1);
          }
        }
      }

      for (let i = this.sproutedFlowers.length - 1; i >= 0; i--) {
        const sf = this.sproutedFlowers[i];
        if (sw.winter > 0.48 || sim.groundSnow > 0.45) {
          sf.grow -= dt * 0.55;
          if (sf.grow <= 0) this.sproutedFlowers.splice(i, 1);
        } else {
          sf.grow = Math.min(1, sf.grow + dt * 0.95);
        }
      }

      if (sw.spring > 0.15 && sim.nightFactor < 0.55 && sim.rainAudioLevel < 0.35) {
        for (let i = 0; i < this.butterflies.length; i++) {
          const bf = this.butterflies[i];
          if (bf.restTimer > 0) {
            bf.restTimer -= dt;
            bf.wingPhase += dt * 2.2;
            continue;
          }
          bf.wingPhase += dt * 16.5;
          bf.retargetTimer -= dt;
          if (bf.retargetTimer <= 0 || Math.hypot(bf.targetX - bf.x, bf.targetY - bf.y) < 12) {
            bf.retargetTimer = 2.0 + Math.random() * 2.8;
            if (this.springClumps.length > 0 && Math.random() < 0.65) {
              const targetCl = this.springClumps[Math.floor(Math.random() * this.springClumps.length)];
              bf.targetX = targetCl.x + (Math.random() - 0.5) * 18;
              bf.targetY = targetCl.y - 10 - Math.random() * 14;
              if (Math.hypot(bf.targetX - bf.x, bf.targetY - bf.y) < 30 && Math.random() < 0.45) {
                bf.restTimer = 1.4 + Math.random() * 1.8;
              }
            } else {
              bf.targetX = clamp(bf.homeX + (Math.random() - 0.5) * 240, 780, 2600);
              bf.targetY = sim.getGroundY(bf.targetX) + 12 + Math.random() * 75;
            }
          }
          const dx = bf.targetX - bf.x;
          const dy = bf.targetY - bf.y;
          const d = Math.hypot(dx, dy) || 1;
          const spd = 34;
          bf.vx += ((dx / d) * spd + sim.wind * 0.08 - bf.vx) * Math.min(1, dt * 3.5);
          bf.vy += ((dy / d) * spd + Math.sin(t * 5.2 + i) * 18 - bf.vy) * Math.min(1, dt * 3.5);
          bf.x += bf.vx * dt;
          bf.y += bf.vy * dt;
        }
      }

      // 2) 夏季灵动蜻蜓（折线滑翔 + 悬停 + 偶尔轻点溪面激起涟漪！）
      if (sw.summer > 0.15 && sim.nightFactor < 0.52 && sim.rainAudioLevel < 0.40) {
        for (let i = 0; i < this.dragonflies.length; i++) {
          const df = this.dragonflies[i];
          df.wingPhase += dt * 36.0;
          df.hoverTimer -= dt;
          if (df.hoverTimer <= 0) {
            df.hoverTimer = 1.0 + Math.random() * 1.8;
            if (df.nearCreek) {
              df.targetX = 810 + Math.random() * 240;
              df.targetY = 740 + Math.random() * 44;
            } else {
              df.targetX = 1040 + Math.random() * 1480;
              df.targetY = sim.getGroundY(df.targetX) + 6 + Math.random() * 72;
            }
          }
          const dx = df.targetX - df.x;
          const dy = df.targetY - df.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 8) {
            df.facing = dx >= 0 ? 1 : -1;
            const dartSpd = dist > 45 ? 115 : 32;
            df.vx += ((dx / dist) * dartSpd - df.vx) * Math.min(1, dt * 5.2);
            df.vy += ((dy / dist) * dartSpd - df.vy) * Math.min(1, dt * 5.2);
            df.x += df.vx * dt;
            df.y += df.vy * dt;
          } else {
            df.vx *= Math.pow(0.05, dt);
            df.vy = Math.sin(t * 7.0 + i) * 4;
            df.y += df.vy * dt;
            if (df.nearCreek && Math.random() < dt * 0.45 && sim.spawnWaterRipple) {
              sim.spawnWaterRipple(df.x, df.y + 4, 8.5, 'pool');
            }
          }
        }
      }

      // 3) 秋季可吹飞的地面落叶物理（被风吹起旋转滑翔，落地后轻轻停回草坡！）
      if (sw.autumn > 0.08) {
        for (let i = 0; i < this.fallenLeaves.length; i++) {
          const lf = this.fallenLeaves[i];
          // 强自然秋风也会偶发卷起几片地面落叶
          if (!lf.airborne && Math.abs(sim.wind) > 95 && Math.random() < dt * 0.25) {
            lf.airborne = true;
            lf.vx = sim.wind * 0.45;
            lf.vy = -28 - Math.random() * 28;
            lf.rotSpd = (sim.wind >= 0 ? 1 : -1) * 5.5;
          }
          if (!lf.airborne) continue;
          lf.vx += (sim.wind * 0.36 - lf.vx) * Math.min(1, dt * 2.0);
          lf.vy += (52 - lf.vy) * Math.min(1, dt * 1.4);
          lf.x += (lf.vx + Math.sin(t * 4.5 + lf.phase) * 18) * dt;
          lf.y += lf.vy * dt;
          lf.rot += lf.rotSpd * dt;

          const gy = Math.min(this.h - 18, Math.max(sim.getGroundY(lf.x) + 18, lf.homeY));
          if (lf.y >= gy && lf.vy > 0) {
            lf.y = gy;
            lf.airborne = false;
            lf.vx = 0;
            lf.vy = 0;
            lf.rotSpd = 0;
            lf.homeX = clamp(lf.x, 790, 2680);
            lf.homeY = gy;
          }
          if (lf.x < 740 || lf.x > 2740) {
            lf.x = clamp(lf.homeX, 820, 2620);
            lf.y = sim.getGroundY(lf.x) + 28 + hash1(i * 19.3) * 80;
            lf.airborne = false;
            lf.vx = 0;
            lf.vy = 0;
          }
        }
      }

      // 4) 冬季雪地脚印缓慢淡出 + 温柔自然冬日轻雪氛围
      for (let i = this.snowFootprints.length - 1; i >= 0; i--) {
        this.snowFootprints[i].life -= dt * (sim.groundSnow < 0.25 ? 4.5 : 1.0);
        if (this.snowFootprints[i].life <= 0) this.snowFootprints.splice(i, 1);
      }

      if (sw.winter > 0.42 && sim.temperature < 0.37 && this.winterFlurries.length < 48) {
        if (Math.random() < dt * 12 * sw.winter) {
          this.winterFlurries.push({
            x: 680 + Math.random() * 2400,
            y: 120 + Math.random() * 260,
            vx: sim.wind * 0.28 + (Math.random() - 0.5) * 16,
            vy: 36 + Math.random() * 26,
            r: 1.4 + Math.random() * 1.5,
            phase: Math.random() * Math.PI * 2,
            life: 6.0 + Math.random() * 3.0,
            maxLife: 9.0,
          });
        }
      }
      for (let i = this.winterFlurries.length - 1; i >= 0; i--) {
        const fl = this.winterFlurries[i];
        fl.life -= dt * (sw.winter < 0.25 ? 3.5 : 1.0);
        fl.x += (fl.vx + Math.sin(t * 2.5 + fl.phase) * 14) * dt;
        fl.y += fl.vy * dt;
        if (fl.life <= 0 || fl.y > this.h - 10) {
          this.winterFlurries.splice(i, 1);
        }
      }

      this._updateDeepSeasonalLoops(dt);
    }

    /** v1.8.2 四季深度因果机制推进（蜂箱采蜜 / 潮池晒海盐 / 雷雨荧光菇环 / 红叶堆与秋日风筝 / 冰洼冰裂与雪仗） */
    _updateDeepSeasonalLoops(dt) {
      const sim = this.sim;
      const t = sim.time;
      const sw = sim.getSeasonWeights();

      // ---- 1) 春季木质蜂箱生长与小蜜蜂采蜜酿蜜 ----
      const hiveGoal = (sw.spring > 0.22 || this.sproutedFlowers.length >= 1) && sim.groundSnow < 0.35 ? 1.0 : 0.0;
      const hv = this.beehive;
      hv.progress += (hiveGoal - hv.progress) * Math.min(1, dt * (hiveGoal > hv.progress ? 1.2 : 0.65));
      hv.shakeVel += (0 - hv.shake) * 42 * dt;
      hv.shakeVel *= Math.pow(0.05, dt);
      hv.shake = clamp(hv.shake + hv.shakeVel * dt, -0.35, 0.35);

      const beesActive = hv.progress > 0.55 && sim.nightFactor < 0.48 && sim.rainAudioLevel < 0.30 && sim.temperature > 0.36;
      if (beesActive) {
        const allFlowers = this.sproutedFlowers.length > 0 ? this.sproutedFlowers.concat(this.springClumps) : this.springClumps;
        for (let i = 0; i < this.bees.length; i++) {
          const b = this.bees[i];
          b.wingPhase += dt * 48.0;
          if (b.state === 'pollinate') {
            b.timer -= dt;
            b.x += Math.sin(t * 9 + i) * 6 * dt;
            b.y += Math.cos(t * 11 + i) * 5 * dt;
            if (b.timer <= 0) {
              b.state = 'toHive';
              b.carryingPollen = true;
              b.targetX = hv.x + (Math.random() - 0.5) * 6;
              b.targetY = hv.y - 12;
            }
          } else {
            const dx = b.targetX - b.x;
            const dy = b.targetY - b.y;
            const d = Math.hypot(dx, dy) || 1;
            const spd = 56;
            b.vx += ((dx / d) * spd - b.vx) * Math.min(1, dt * 4.5);
            b.vy += ((dy / d) * spd + Math.sin(t * 8.5 + i * 1.7) * 14 - b.vy) * Math.min(1, dt * 4.5);
            b.x += b.vx * dt;
            b.y += b.vy * dt;

            if (d < 10) {
              if (b.state === 'toFlower') {
                b.state = 'pollinate';
                b.timer = 1.2 + Math.random() * 1.2;
              } else {
                // 携粉归巢 -> 酿蜜！
                b.carryingPollen = false;
                if (hv.honeyJars < 3) {
                  const ghMul = sim.climate && sim.climate.getGreenhouseBoost ? sim.climate.getGreenhouseBoost() : 1.0;
                  hv.honeyFill += (0.24 + this.sproutedFlowers.length * 0.025) * ghMul;
                  if (hv.honeyFill >= 1.0) {
                    hv.honeyFill = 0;
                    hv.honeyJars = Math.min(3, hv.honeyJars + 1);
                    this._spawnMeadowMotes(hv.x, hv.y - 14, 6, '#ffd85c', 22);
                    if (this.village) {
                      this.village.addProsperity(0.9, hv.x, hv.y - 26, 'sparkle');
                    }
                  }
                }
                b.state = 'toFlower';
                if (allFlowers.length > 0) {
                  // 优先选蜂箱周边 650px 内的春花丛
                  const near = allFlowers.filter((fl) => Math.abs(fl.x - hv.x) < 620);
                  const pickArr = near.length > 0 ? near : allFlowers;
                  const fl = pickArr[Math.floor(Math.random() * pickArr.length)];
                  b.targetX = fl.x + (Math.random() - 0.5) * 10;
                  b.targetY = fl.y - 12;
                }
              }
            }
          }
        }
      }

      // ---- 2) 夏季潮池晒海盐（烈日蒸发结晶，下雨或涨潮重新融化！） ----
      const sunCoastBake =
        !sim.isNight && sim.nightFactor < 0.35 && sim.sun.x < 1060 && sim.sun.y > 195
          ? clamp((sim.sun.y - 185) / 240, 0.35, 1.0) * clamp(1 - Math.abs(sim.sun.x - 610) / 560, 0.35, 1.0)
          : 0;
      const highTideWash = sim.tideOffset < -6.0;

      for (let i = 0; i < this.saltPools.length; i++) {
        const sp = this.saltPools[i];
        const localRain = sim.isRainingAt(sp.x) || sim.rainAudioLevel > 0.22;
        if (localRain || highTideWash || sim.temperature < 0.42) {
          sp.water = Math.min(1.0, sp.water + dt * (localRain ? 0.34 : 0.16));
          sp.salt = Math.max(0.0, sp.salt - dt * (localRain ? 0.42 : 0.14));
        } else if (sw.summer > 0.14 || sim.tideOffset > 2.5) {
          const heatRate =
            (smoothstep(0.52, 0.80, sim.temperature) * 0.055 + sunCoastBake * 0.18) *
            (sw.summer > 0.14 ? 1.0 : 0.72);
          if (heatRate > 0.005) {
            sp.water = Math.max(0.14, sp.water - heatRate * dt);
            sp.salt = Math.min(1.0, sp.salt + heatRate * 1.08 * dt);
            // 烈日炙烤潮池时升腾细柔白汽
            sp.vaporTimer -= dt * (1.2 + sunCoastBake * 5.0);
            if (sp.vaporTimer <= 0 && sp.salt < 0.96 && this.saltVapors.length < 18) {
              sp.vaporTimer = 0.65;
              this.saltVapors.push({
                x: sp.x + (Math.random() - 0.5) * sp.rx * 1.1,
                y: sp.y - 2,
                vx: sim.wind * 0.08 + (Math.random() - 0.5) * 6,
                vy: -16 - Math.random() * 12,
                r: 3.5 + Math.random() * 3.0,
                life: 1.4,
                maxLife: 1.4,
              });
            }
          }
        }
      }
      for (let i = this.saltVapors.length - 1; i >= 0; i--) {
        const sv = this.saltVapors[i];
        sv.life -= dt;
        if (sv.life <= 0) { this.saltVapors.splice(i, 1); continue; }
        sv.x += sv.vx * dt;
        sv.y += sv.vy * dt;
        sv.r += dt * 3.5;
      }

      // ---- 3) 雷雨荧光蘑菇环（落雷点遇雨抽芽，黄昏星夜泛柔和青绿微光！） ----
      for (let i = this.lightningSeeds.length - 1; i >= 0; i--) {
        const ls = this.lightningSeeds[i];
        ls.life -= dt;
        if (ls.life <= 0) { this.lightningSeeds.splice(i, 1); continue; }
        const wetEnough =
          (this.ecology && this.ecology.recentRain > 0.16) ||
          sim.raindrops.length > 6 ||
          sim.isRainingAt(ls.x);
        if (wetEnough && sim.groundSnow < 0.35) {
          if (this.fairyRings.length >= 4) this.fairyRings.shift();
          const capCount = 7 + Math.floor(Math.random() * 3);
          const caps = [];
          for (let c = 0; c < capCount; c++) {
            const ang = (c / capCount) * Math.PI * 2 + Math.random() * 0.35;
            caps.push({
              ox: Math.cos(ang) * (18 + Math.random() * 5),
              oy: Math.sin(ang) * (6.2 + Math.random() * 2.0),
              h: 4.5 + Math.random() * 3.6,
              r: 2.6 + Math.random() * 1.6,
              phase: Math.random() * Math.PI * 2,
            });
          }
          this.fairyRings.push({
            x: ls.x,
            y: ls.y,
            grow: 0.04,
            caps,
            life: 110.0,
            seed: Math.random() * 100,
          });
          this._spawnMeadowMotes(ls.x, ls.y - 6, 8, '#8cf5c8', 22);
          if (sim.audio && sim.audio.playSproutPop) sim.audio.playSproutPop(ls.x);
          this.lightningSeeds.splice(i, 1);
        }
      }

      for (let i = this.fairyRings.length - 1; i >= 0; i--) {
        const fr = this.fairyRings[i];
        fr.life -= dt * (sim.groundSnow > 0.45 ? 4.0 : 1.0);
        if (fr.life <= 0) {
          this.fairyRings.splice(i, 1);
          continue;
        }
        fr.grow = Math.min(1, fr.grow + dt * 0.65);
        // 黄昏星夜缓慢升起细微荧光孢子
        const glowVis = clamp(sim.nightFactor * 1.1 + sim.duskFactor * 0.5, 0, 1);
        if (glowVis > 0.25 && Math.random() < dt * 2.2 * fr.grow && this.fairySpores.length < 36) {
          this.fairySpores.push({
            x: fr.x + (Math.random() - 0.5) * 34,
            y: fr.y - 4 + (Math.random() - 0.5) * 10,
            vx: sim.wind * 0.08 + (Math.random() - 0.5) * 6,
            vy: -10 - Math.random() * 10,
            r: 1.2 + Math.random() * 1.1,
            life: 1.6 + Math.random() * 1.0,
            maxLife: 2.6,
            phase: Math.random() * Math.PI * 2,
          });
        }
      }
      for (let i = this.fairySpores.length - 1; i >= 0; i--) {
        const fs = this.fairySpores[i];
        fs.life -= dt;
        if (fs.life <= 0) { this.fairySpores.splice(i, 1); continue; }
        fs.x += (fs.vx + Math.sin(t * 3.2 + fs.phase) * 5) * dt;
        fs.y += fs.vy * dt;
      }

      // ---- 4) 秋季落叶堆老化 + 篝火添叶助燃回落 + 秋高气爽放风筝（含雷云静电彩蛋！） ----
      this.bonfireBoost = Math.max(0, this.bonfireBoost - dt * 0.28);
      for (let i = this.leafPiles.length - 1; i >= 0; i--) {
        const lp = this.leafPiles[i];
        lp.cooldown = Math.max(0, lp.cooldown - dt);
        lp.life -= dt * (sw.autumn < 0.15 ? 6.0 : 1.0);
        if (lp.life <= 0 || sim.groundSnow > 0.35) {
          this.leafPiles.splice(i, 1);
        }
      }

      this._kiteCooldown = Math.max(0, this._kiteCooldown - dt);
      const kiteWeatherOk =
        sw.autumn > 0.24 &&
        sim.nightFactor < 0.38 &&
        sim.rainAudioLevel < 0.28 &&
        Math.abs(sim.wind) > 15 &&
        sim.activeFireCount === 0;

      if (!this.kite) {
        if (kiteWeatherOk && this._kiteCooldown <= 0 && this.village && this.village.villagers.length > 0) {
          // 挑选一位在开阔草坡散步的村民（优先牧童或农夫）放起秋日手绘纸风筝！
          const holder =
            this.village.villagers.find((v) => !v.restingIndoors && v.role === 'shepherd' && v.x > 1060 && v.x < 1860) ||
            this.village.villagers.find((v) => !v.restingIndoors && v.x > 1060 && v.x < 1860 && v.state !== 'fish');
          if (holder) {
            this.kite = {
              holder,
              x: holder.x + (sim.wind >= 0 ? 42 : -42),
              y: holder.y - 78,
              vx: 0,
              vy: 0,
              stringLen: 155,
              tilt: 0,
              reeling: false,
              zapTimer: 0,
              tailPts: [],
              seed: Math.random() * 100,
            };
          }
        }
      } else {
        const kt = this.kite;
        const h = kt.holder;
        const handX = h ? h.x + h.facing * 5 : 1320;
        const handY = h ? h.y - 20 : 650;

        if (!h || h.restingIndoors || !kiteWeatherOk) {
          kt.reeling = true;
        }
        if (kt.zapTimer > 0) {
          kt.zapTimer = Math.max(0, kt.zapTimer - dt);
        }

        if (kt.reeling) {
          kt.x += (handX - kt.x) * Math.min(1, dt * 4.5);
          kt.y += (handY - kt.y) * Math.min(1, dt * 4.5);
          if (Math.hypot(kt.x - handX, kt.y - handY) < 16) {
            this.kite = null;
            this._kiteCooldown = kt.zapTimer > 0 ? 14.0 : 5.5;
          }
        } else {
          const wDir = sim.wind >= 0 ? 1 : -1;
          const wMag = clamp(Math.abs(sim.wind), 18, 220);
          const targetX = handX + wDir * lerp(72, 165, clamp(wMag / 160, 0, 1)) + Math.sin(t * 1.8 + kt.seed) * 18;
          const targetY = clamp(handY - lerp(95, 225, clamp(wMag / 150, 0, 1)) + Math.cos(t * 2.3 + kt.seed) * 14, 105, handY - 58);

          kt.vx += ((targetX - kt.x) * 2.0 - kt.vx * 2.4) * dt;
          kt.vy += ((targetY - kt.y) * 2.2 - kt.vy * 2.4) * dt;
          kt.x += kt.vx * dt;
          kt.y += kt.vy * dt;

          // 绳长硬约束（最大 260px，允许玩家划风托到高空接近雷云！）
          const maxLen = 265;
          const dx = kt.x - handX;
          const dy = kt.y - handY;
          const dist = Math.hypot(dx, dy);
          if (dist > maxLen) {
            kt.x = handX + (dx / dist) * maxLen;
            kt.y = handY + (dy / dist) * maxLen;
          }
          kt.tilt = clamp(wDir * 0.22 + kt.vx * 0.0025 + Math.sin(t * 3.4 + kt.seed) * 0.08, -0.58, 0.58);

          // 调皮把风筝吹进厚湿云/雷云 -> 闪出青白静电弧，吓得村民赶紧收线！
          if (kt.zapTimer <= 0) {
            for (let ci = 0; ci < sim.clouds.length; ci++) {
              const cl = sim.clouds[ci];
              if (cl.moisture < 0.72) continue;
              const dCloud = Math.hypot(kt.x - cl.x, kt.y - cl.y);
              if (dCloud < cl.radius * 1.15) {
                kt.zapTimer = 0.95;
                kt.reeling = true;
                this._spawnMeadowMotes(kt.x, kt.y, 10, '#c8f4ff', 28);
                h.state = 'cheer';
                h.stateTimer = 1.2;
                if (sim.audio && sim.audio.playKiteZap) sim.audio.playKiteZap(kt.x);
                break;
              }
            }
          }
        }
      }

      // ---- 5) 冬季镜面冰洼冰裂检测 + 村民雪堆打雪仗 ----
      this._iceCrackSoundCooldown = Math.max(0, this._iceCrackSoundCooldown - dt);
      const sunOverMeadow =
        !sim.isNight && sim.sun.x > 840 && sim.sun.x < 2680 && sim.sun.y > 220;
      for (let i = 0; i < this.winterPuddles.length; i++) {
        const pd = this.winterPuddles[i];
        if (!pd.skateMarks) pd.skateMarks = [];
        for (let m = pd.skateMarks.length - 1; m >= 0; m--) {
          pd.skateMarks[m].life -= dt;
          if (pd.skateMarks[m].life <= 0) pd.skateMarks.splice(m, 1);
        }
        const localWarm =
          sim.temperature > 0.365 ||
          (sunOverMeadow && Math.abs(sim.sun.x - pd.x) < 280);
        const prevCrack = pd.iceCrack || 0;
        if (sim.groundSnow > 0.20 && localWarm) {
          pd.iceCrack = Math.min(1, prevCrack + dt * 0.95);
          if (prevCrack < 0.30 && pd.iceCrack >= 0.30 && this._iceCrackSoundCooldown <= 0) {
            this._iceCrackSoundCooldown = 1.8;
            if (sim.audio && sim.audio.playIceCrack) sim.audio.playIceCrack(pd.x);
          }
        } else {
          pd.iceCrack = Math.max(0, prevCrack - dt * 0.35);
        }
      }

      // 冬季厚雪期，两位靠近的村民偶尔互相抛小雪球打雪仗！
      if (sw.winter > 0.38 && sim.groundSnow > 0.32 && sim.nightFactor < 0.50 && sim.rainAudioLevel < 0.25 && this.village) {
        this._snowballTimer -= dt;
        if (this._snowballTimer <= 0) {
          this._snowballTimer = 7.5 + Math.random() * 5.0;
          const activeV = this.village.villagers.filter((v) => !v.restingIndoors && v.state !== 'fish' && v.state !== 'skate' && v.x > 900);
          if (activeV.length >= 2) {
            for (let a = 0; a < activeV.length; a++) {
              for (let b = a + 1; b < activeV.length; b++) {
                const va = activeV[a];
                const vb = activeV[b];
                const dist = Math.abs(va.x - vb.x);
                if (dist >= 58 && dist <= 230) {
                  va.facing = vb.x >= va.x ? 1 : -1;
                  this.spawnSnowball(va.x, va.y, vb.x, vb.y, vb);
                  a = activeV.length;
                  break;
                }
              }
            }
          }
        }
      }

      for (let i = this.snowballs.length - 1; i >= 0; i--) {
        const sb = this.snowballs[i];
        sb.t += dt / sb.dur;
        if (sb.t >= 1.0) {
          // 砸中炸开一团蓬松雪花粒子！
          for (let k = 0; k < 8; k++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 20 + Math.random() * 34;
            this.snowballPoofs.push({
              x: sb.targetX,
              y: sb.targetY,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd - 16,
              r: 1.8 + Math.random() * 1.8,
              life: 0.55 + Math.random() * 0.25,
              maxLife: 0.80,
            });
          }
          if (sb.targetVillager && !sb.targetVillager.restingIndoors) {
            sb.targetVillager.state = 'cheer';
            sb.targetVillager.stateTimer = 1.1;
            if (!sb.targetVillager.wish) {
              sb.targetVillager.wish = { type: 'heart', timer: 1.8, maxTimer: 1.8 };
            }
          }
          if (sim.audio && sim.audio.playSnowPoof) sim.audio.playSnowPoof(sb.targetX);
          this.snowballs.splice(i, 1);
          continue;
        }
        sb.x = lerp(sb.startX, sb.targetX, sb.t);
        sb.y = lerp(sb.startY, sb.targetY, sb.t) - Math.sin(sb.t * Math.PI) * sb.arcH;
      }

      for (let i = this.snowballPoofs.length - 1; i >= 0; i--) {
        const pf = this.snowballPoofs[i];
        pf.life -= dt;
        if (pf.life <= 0) { this.snowballPoofs.splice(i, 1); continue; }
        pf.x += pf.vx * dt;
        pf.y += pf.vy * dt;
        pf.vy += 90 * dt;
      }

      // v1.9.0 冰灯微互动脉冲衰减 + 四季社区微仪式见证检测
      const ilKeys = Object.keys(this.winterLanternPulse);
      for (let i = 0; i < ilKeys.length; i++) {
        const k = ilKeys[i];
        if (this.winterLanternPulse[k] > 0) {
          this.winterLanternPulse[k] = Math.max(0, this.winterLanternPulse[k] - dt * 1.4);
        }
      }
      if (!this.ritualWitnessed) {
        if (
          this.getSummerHarborLightsAlpha() > 0.55 ||
          (this.bonfireLit > 0.55 && sw.autumn > 0.35) ||
          this.getActiveWinterIceLanterns().length > 0
        ) {
          this.ritualWitnessed = true;
        }
      }

      // v1.9.2 破晓晨露 / 冬晨霜晶再生与日照蒸发微汽推进
      this._dewAudioCooldown = Math.max(0, this._dewAudioCooldown - dt);
      for (let i = 0; i < this.morningDewdrops.length; i++) {
        if (this.morningDewdrops[i].shaken > 0) {
          this.morningDewdrops[i].shaken = Math.max(0, this.morningDewdrops[i].shaken - dt);
        }
      }
      if (sim.morningDew > 0.14 && !sim.isNight && sim.nightFactor < 0.25 && sim.temperature > 0.50 && Math.random() < dt * 3.8 * sim.morningDew && this.dewVapors.length < 18) {
        const pick = this.morningDewdrops[Math.floor(Math.random() * this.morningDewdrops.length)];
        if (pick && pick.shaken <= 0) {
          this.dewVapors.push({
            x: pick.x,
            y: pick.y - 3,
            vx: sim.wind * 0.10 + (Math.random() - 0.5) * 6,
            vy: -14 - Math.random() * 10,
            r: 3.5 + Math.random() * 3.0,
            life: 1.6,
            maxLife: 1.6,
          });
        }
      }
      for (let i = this.dewSparks.length - 1; i >= 0; i--) {
        const sp = this.dewSparks[i];
        sp.life -= dt;
        if (sp.life <= 0) { this.dewSparks.splice(i, 1); continue; }
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 125 * dt;
      }
      for (let i = this.dewVapors.length - 1; i >= 0; i--) {
        const dv = this.dewVapors[i];
        dv.life -= dt;
        if (dv.life <= 0) { this.dewVapors.splice(i, 1); continue; }
        dv.x += dv.vx * dt;
        dv.y += dv.vy * dt;
        dv.r += dt * 3.0;
      }

      // 通用草坡互动微光粒子推进
      for (let i = this.meadowMotes.length - 1; i >= 0; i--) {
        const m = this.meadowMotes[i];
        m.life -= dt;
        if (m.life <= 0) { this.meadowMotes.splice(i, 1); continue; }
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        m.vy += 32 * dt;
      }
    }

    /** 1. 屋顶、石桥与风车帽动态积雪 + 回暖檐口滴水 */
    updateRoofSnowAndDrips(dt) {
      const sim = this.sim;
      const s = this.wonders ? this.wonders.season : 0.55;
      const isWinter = s >= 2.88 || s < 0.14;

      // 统计落在村落空域的雪花密度
      let valleyFlakes = 0;
      for (let i = 0; i < sim.snowflakes.length; i++) {
        const fx = sim.snowflakes[i].x;
        if (fx > 650 && fx < 2250) valleyFlakes++;
      }

      const sw = sim.getSeasonWeights();
      const snowAdd =
        Math.min(1, valleyFlakes / 24) * 0.13 +
        (sw.winter > 0.45 && sim.temperature < 0.35 && this.valleySnow < 0.84 ? 0.065 * sw.winter : 0);
      const nonWinterThaw = sw.winter < 0.25 ? (0.12 + sw.summer * 0.16 + sw.spring * 0.08) : 0;
      const meltDrive =
        smoothstep(0.36, 0.68, sim.temperature) * 0.14 +
        nonWinterThaw +
        (sim.raindrops.length > 12 && sim.temperature > 0.36 ? 0.08 : 0);
      this.valleySnow = clamp(this.valleySnow + (snowAdd - meltDrive) * dt, 0, 1);

      // 东侧高山水车与气象小屋海拔更冷，冬季雪檐厚实，春夏仍会随回暖清融至清爽薄雪或无雪
      const alpSnowAdd = Math.min(1, sim.alpineSnowHits / 6) * 0.14 + (isWinter ? 0.05 : 0);
      const alpMelt =
        smoothstep(0.38, 0.70, sim.getLocalTemperature(2850)) * 0.11 +
        (sw.summer * 0.10 + sw.autumn * 0.04);
      this.alpineRoofSnow = clamp(Math.max(this.valleySnow * 0.85, this.alpineRoofSnow + (alpSnowAdd - alpMelt) * dt), 0, 1);

      // 回暖融雪期间，从各大屋檐边滴落细小晶亮水珠！
      if (this.valleySnow > 0.12 && meltDrive > 0.02 && Math.random() < dt * 11 * this.valleySnow && this.roofDrips.length < 36) {
        const lm = sim.config.landmarks;
        const eaves = [
          [lm.cottageX + (Math.random() < 0.5 ? -44 : 44), sim.getGroundY(lm.cottageX) - 25],
          [lm.barnX + (Math.random() < 0.5 ? -26 : 26), sim.getGroundY(lm.barnX) - 13],
          [lm.windmillX + (Math.random() < 0.5 ? -14 : 14), sim.getGroundY(lm.windmillX) - 58],
        ];
        if (this.village && this.village.buildProgress.bakery >= 0.92) {
          eaves.push([lm.bakeryX + (Math.random() < 0.5 ? -30 : 30), sim.getGroundY(lm.bakeryX) - 22]);
        }
        const pick = eaves[Math.floor(Math.random() * eaves.length)];
        this.roofDrips.push({
          x: pick[0] + (Math.random() - 0.5) * 14,
          y: pick[1],
          vy: 28,
          life: 0.72,
          maxLife: 0.72,
        });
      }

      for (let i = this.roofDrips.length - 1; i >= 0; i--) {
        const d = this.roofDrips[i];
        d.life -= dt;
        d.y += d.vy * dt;
        d.vy += 240 * dt;
        if (d.life <= 0 || d.y > sim.getGroundY(d.x) + 12) {
          this.roofDrips.splice(i, 1);
        }
      }
    }

    /** 2. 春季候鸟编队与樱风推进 */
    updateSpringFlock(dt) {
      const s = this.wonders ? this.wonders.season : 0.55;
      const isSpring = s < 1.05 || s >= 3.72;

      if (!this.migratoryFlock) {
        if (isSpring && this.sim.nightFactor < 0.45 && this.sim.rainAudioLevel < 0.42) {
          this._flockCooldown -= dt;
          if (this._flockCooldown <= 0) {
            this._flockCooldown = 20 + Math.random() * 12;
            this.spawnMigratoryFlock();
          }
        }
      } else {
        const fl = this.migratoryFlock;
        fl.x += fl.vx * dt;
        fl.y = fl.baseY + Math.sin(this.sim.time * 1.15 + fl.phase) * 18;
        if ((fl.dir > 0 && fl.x > this.w + 180) || (fl.dir < 0 && fl.x < -180)) {
          this.migratoryFlock = null;
        }
      }
    }

    /** 3. 温暖星夜海湾「蓝眼泪」（荧光浮游海浪） */
    updateSummerBlueTears(dt) {
      const sim = this.sim;
      const s = this.wonders ? this.wonders.season : 0.55;
      // 夏季权重最强（1.0），春夏/夏秋交界也允许温暖星夜自然浮现，只要星夜温暖无暴雨即可欣赏！
      const summerBias =
        s >= 0.80 && s <= 2.30
          ? 1.0
          : s >= 0.45 && s < 0.80
          ? smoothstep(0.45, 0.80, s) * 0.72
          : 0.25;
      const nightOk = smoothstep(0.40, 0.78, sim.nightFactor);
      const warmOk = smoothstep(0.28, 0.36, sim.temperature);
      const clearOk = clamp(1 - sim.rainAudioLevel * 1.8, 0, 1);

      const target = clamp(summerBias * nightOk * warmOk * clearOk, 0, 1);
      this.blueTearsAlpha += (target - this.blueTearsAlpha) * Math.min(1, dt * 1.2);
      this.blueTearsExcite = Math.max(0, this.blueTearsExcite - dt * 0.48);

      // 沿拍岸水线随机浮起幽蓝荧光碎点
      if (this.blueTearsAlpha > 0.12 && this.backdrop) {
        const spawnRate = (4.5 + this.blueTearsExcite * 14) * this.blueTearsAlpha;
        if (Math.random() < dt * spawnRate && this.blueTearsSparks.length < 56) {
          const seaY = sim.getSeaY();
          const ry = lerp(seaY + 8, this.h - 14, Math.random());
          const shoreX = this.backdrop.getShorelineX(ry) - sim.tideOffset * 1.95;
          this.spawnBlueTearSparks(shoreX - 10 - Math.random() * 34, ry, 1);
        }
      }

      for (let i = this.blueTearsSparks.length - 1; i >= 0; i--) {
        const sp = this.blueTearsSparks[i];
        sp.life -= dt;
        if (sp.life <= 0) {
          this.blueTearsSparks.splice(i, 1);
          continue;
        }
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
      }
    }

    /** 4. 金秋村落广场丰收小篝火（黄昏/星夜自动点燃，大雨可浇灭冒白烟） */
    updateAutumnBonfire(dt) {
      const sim = this.sim;
      const s = this.wonders ? this.wonders.season : 0.55;
      // 秋季区间（1.62 .. 3.05）平滑显现篝火柴堆与丰收南瓜
      const inAutumn = smoothstep(1.55, 1.85, s) * (1 - smoothstep(2.85, 3.12, s));
      this.bonfirePresence += (inAutumn - this.bonfirePresence) * Math.min(1, dt * 1.4);

      this.bonfireRainOut = Math.max(0, this.bonfireRainOut - dt);
      const localRain = sim.isRainingAt(this.bonfireX) && sim.rainAudioLevel > 0.25;
      if (localRain && this.bonfireLit > 0.12) {
        this.bonfireRainOut = 5.5;
        // 浇灭冒出几缕白汽
        if (Math.random() < dt * 8 && this.bonfireSmoke.length < 18) {
          this.bonfireSmoke.push({
            x: this.bonfireX + (Math.random() - 0.5) * 10,
            y: this.bonfireY - 8,
            vx: sim.wind * 0.25 + (Math.random() - 0.5) * 10,
            vy: -24 - Math.random() * 14,
            r: 4.5 + Math.random() * 3.0,
            life: 1.5,
            maxLife: 1.5,
          });
        }
      }

      const evening = clamp(sim.duskFactor * 0.85 + sim.nightFactor * 1.15, 0, 1);
      const shouldBurn = this.bonfirePresence > 0.35 && evening > 0.28 && this.bonfireRainOut <= 0 && !localRain;
      const targetLit = shouldBurn ? clamp(evening * this.bonfirePresence, 0, 1) : 0;
      this.bonfireLit += (targetLit - this.bonfireLit) * Math.min(1, dt * (shouldBurn ? 1.8 : 3.2));

      // 升腾暖金篝火火星与微烟
      if (this.bonfireLit > 0.25) {
        if (Math.random() < dt * 9 * this.bonfireLit && this.bonfireSparks.length < 36) {
          this.bonfireSparks.push({
            x: this.bonfireX + (Math.random() - 0.5) * 12,
            y: this.bonfireY - 10,
            vx: sim.wind * 0.22 + (Math.random() - 0.5) * 14,
            vy: -26 - Math.random() * 26,
            r: 1.3 + Math.random() * 1.4,
            life: 0.9 + Math.random() * 0.7,
            maxLife: 1.6,
          });
        }
        if (Math.random() < dt * 2.5 * this.bonfireLit && this.bonfireSmoke.length < 16) {
          this.bonfireSmoke.push({
            x: this.bonfireX + (Math.random() - 0.5) * 6,
            y: this.bonfireY - 18,
            vx: sim.wind * 0.28 + (Math.random() - 0.5) * 6,
            vy: -20 - Math.random() * 8,
            r: 4.2 + Math.random() * 2.2,
            life: 2.0,
            maxLife: 2.0,
          });
        }
      }

      for (let i = this.bonfireSparks.length - 1; i >= 0; i--) {
        const sp = this.bonfireSparks[i];
        sp.life -= dt;
        if (sp.life <= 0) {
          this.bonfireSparks.splice(i, 1);
          continue;
        }
        sp.vx += (sim.wind * 0.28 - sp.vx) * Math.min(1, dt * 2.4);
        sp.x += (sp.vx + Math.sin(sim.time * 6 + i) * 8) * dt;
        sp.y += sp.vy * dt;
      }
      for (let i = this.bonfireSmoke.length - 1; i >= 0; i--) {
        const sm = this.bonfireSmoke[i];
        sm.life -= dt;
        if (sm.life <= 0) {
          this.bonfireSmoke.splice(i, 1);
          continue;
        }
        sm.vx += (sim.wind * 0.30 - sm.vx) * Math.min(1, dt * 2.2);
        sm.x += sm.vx * dt;
        sm.y += sm.vy * dt;
        sm.r += dt * 3.5;
      }
    }

    // ==================== 分层水彩手绘渲染 ====================

    /** 1. 天空层：春季 V 字候鸟编队 */
    renderMigratoryFlock(ctx) {
      if (!this.migratoryFlock) return;
      const fl = this.migratoryFlock;
      const t = this.sim.time;
      const nf = this.sim.nightFactor;

      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < fl.birds.length; i++) {
        const b = fl.birds[i];
        const bx = fl.x + b.ox;
        const by = fl.y + b.oy + Math.sin(t * 2.4 + b.phase) * 3.5;
        const flap = Math.sin(t * 7.2 + b.phase) * 4.8;

        ctx.save();
        ctx.translate(bx, by);
        ctx.scale(b.scale * fl.dir, b.scale);
        ctx.strokeStyle = nf > 0.45 ? 'rgba(202, 222, 248, 0.72)' : 'rgba(66, 62, 58, 0.76)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-8.5, -flap);
        ctx.quadraticCurveTo(-3.5, -3.2 - flap * 0.35, 0, 0);
        ctx.quadraticCurveTo(3.5, -3.2 - flap * 0.35, 8.5, -flap);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    /** 辅助：画一道带浅靛雪影的蓬松吉卜力手绘人字坡顶积雪檐 */
    _drawPitchedRoofSnow(ctx, cx, peakY, halfW, eaveY, snow, thickness = 7.5) {
      if (snow < 0.04) return;
      const a = clamp(smoothstep(0.04, 0.35, snow), 0, 1);
      const thick = lerp(2.2, thickness, snow);
      const reach = lerp(0.55, 1.02, snow);
      const hw = halfW * reach;
      const ey = lerp(peakY, eaveY, reach);

      ctx.save();
      ctx.globalAlpha = a * 0.94;

      // 雪檐下缘柔和冷青阴影
      ctx.fillStyle = 'rgba(134, 168, 204, 0.45)';
      ctx.beginPath();
      ctx.moveTo(cx - hw, ey + 1.5);
      ctx.quadraticCurveTo(cx - hw * 0.45, lerp(ey, peakY, 0.5) - 1, cx, peakY - 1.5);
      ctx.quadraticCurveTo(cx + hw * 0.45, lerp(ey, peakY, 0.5) - 1, cx + hw, ey + 1.5);
      ctx.quadraticCurveTo(cx + hw * 0.55, lerp(ey, peakY, 0.5) + thick + 2, cx, peakY + thick + 1.8);
      ctx.quadraticCurveTo(cx - hw * 0.55, lerp(ey, peakY, 0.5) + thick + 2, cx - hw, ey + 1.5);
      ctx.closePath();
      ctx.fill();

      // 蓬松柔白水彩雪盖（带温柔波浪下垂雪檐）
      const sg = ctx.createLinearGradient(cx, peakY - 2, cx, ey + thick);
      sg.addColorStop(0, '#ffffff');
      sg.addColorStop(0.68, '#f1f8fe');
      sg.addColorStop(1, '#dcebf8');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(cx - hw - 1.5, ey + 0.5);
      ctx.quadraticCurveTo(cx - hw * 0.48, lerp(ey, peakY, 0.5) - 2.2, cx, peakY - 2.2);
      ctx.quadraticCurveTo(cx + hw * 0.48, lerp(ey, peakY, 0.5) - 2.2, cx + hw + 1.5, ey + 0.5);
      // 波浪蓬松雪檐下沿
      ctx.quadraticCurveTo(cx + hw * 0.72, lerp(ey, peakY, 0.30) + thick, cx + hw * 0.40, lerp(ey, peakY, 0.58) + thick * 0.85);
      ctx.quadraticCurveTo(cx, peakY + thick * 1.15, cx - hw * 0.40, lerp(ey, peakY, 0.58) + thick * 0.85);
      ctx.quadraticCurveTo(cx - hw * 0.72, lerp(ey, peakY, 0.30) + thick, cx - hw - 1.5, ey + 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    /** 2a. 石拱桥栏杆积雪（跟随石拱桥地面层绘制，确保过桥村民走在桥面积雪上方） */
    renderBridgeSnow(ctx) {
      const vs = this.valleySnow;
      if (vs <= 0.04) return;
      const lm = this.sim.config.landmarks;
      const brX = lm.bridgeX;
      const brY = this.sim.getGroundY(brX) + 12;
      ctx.save();
      ctx.globalAlpha = clamp(vs * 0.88, 0, 0.88);
      ctx.strokeStyle = '#f6fbff';
      ctx.lineWidth = lerp(2.0, 4.4, vs);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(brX - 42, brY + 4.5);
      ctx.quadraticCurveTo(brX, brY - 16.5, brX + 42, brY + 4.5);
      ctx.stroke();
      ctx.restore();
    }

    /** 2b. 单栋建筑专属动态积雪（随对应建筑在统一 Y-Sort 队列中同层渲染，杜绝前景角色/树木被屋顶雪误遮挡） */
    renderBuildingSnow(ctx, kind) {
      const sim = this.sim;
      const lm = sim.config.landmarks;
      const vs = this.valleySnow;
      const as = this.alpineRoofSnow;

      if (kind === 'watermill') {
        if (as > 0.06 && this.wonders) {
          this._drawPitchedRoofSnow(ctx, this.wonders.millX, this.wonders.millY - 59, 33, this.wonders.millY - 28, as, 8.2);
        }
        return;
      }
      if (vs <= 0.04) return;

      if (kind === 'cottage') {
        const hx = lm.cottageX;
        const hy = sim.getGroundY(hx) + 10;
        this._drawPitchedRoofSnow(ctx, hx, hy - 77, 48, hy - 35, vs, 9.5);
        ctx.save();
        ctx.globalAlpha = clamp(vs * 1.1, 0, 0.92);
        ctx.fillStyle = '#f8fcff';
        ctx.beginPath();
        ctx.ellipse(hx + 19.5, hy - 81.5, 9.5, 2.8 * vs + 1, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (kind === 'barn') {
        const bx = lm.barnX;
        const by = sim.getGroundY(bx) + 12;
        this._drawPitchedRoofSnow(ctx, bx, by - 51, 30, by - 25, vs, 7.2);
        ctx.save();
        ctx.globalAlpha = clamp(vs * 0.9, 0, 0.88);
        ctx.fillStyle = '#f5fafe';
        ctx.beginPath();
        ctx.arc(bx + 35, by + 1, 11.5, Math.PI * 1.12, Math.PI * 1.88);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(bx + 50, by + 2, 8.2, Math.PI * 1.15, Math.PI * 1.85);
        ctx.fill();
        ctx.restore();
      } else if (kind === 'windmill') {
        const wx = lm.windmillX;
        const wy = sim.getGroundY(wx) + 10;
        ctx.save();
        ctx.globalAlpha = clamp(smoothstep(0.05, 0.4, vs) * 0.92, 0, 0.92);
        ctx.fillStyle = '#f4fafe';
        ctx.beginPath();
        ctx.moveTo(wx - 17, wy - 70);
        ctx.quadraticCurveTo(wx, wy - 94.5, wx + 17, wy - 70);
        ctx.quadraticCurveTo(wx, wy - 80 + vs * 5, wx - 17, wy - 70);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (kind === 'bakery') {
        if (this.village && this.village.buildProgress.bakery >= 0.92) {
          const ovenMelt = this.ecology && this.ecology.bakeryOvenTimer > 0.5 ? 0.55 : 1.0;
          const bkx = lm.bakeryX;
          const bky = sim.getGroundY(bkx) + 8;
          this._drawPitchedRoofSnow(ctx, bkx, bky - 62, 35, bky - 30, vs * ovenMelt, 8.0);
        }
      } else if (kind === 'lighthouse') {
        if (this.village && this.village.buildProgress.lighthouse >= 0.92) {
          const lx = lm.lighthouseX;
          const ly = sim.getGroundY(lx) + 6;
          ctx.save();
          ctx.globalAlpha = clamp(vs * 0.9, 0, 0.9);
          ctx.fillStyle = '#f8fcff';
          ctx.beginPath();
          ctx.moveTo(lx - 10, ly - 111);
          ctx.quadraticCurveTo(lx, ly - 127, lx + 10, ly - 111);
          ctx.quadraticCurveTo(lx, ly - 118 + vs * 3, lx - 10, ly - 111);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      } else if (kind === 'bellTower') {
        if (this.village && this.village.buildProgress.bellTower >= 0.92) {
          const tx = lm.bellTowerX;
          const ty = sim.getGroundY(tx) + 6;
          this._drawPitchedRoofSnow(ctx, tx, ty - 128, 19, ty - 91, vs, 6.8);
        }
      }
    }

    /** 2c. 回暖融雪屋檐滴水珠（位于统一 Y-Sort 队列之后） */
    renderRoofDrips(ctx) {
      if (this.roofDrips.length === 0) return;
      ctx.save();
      for (let i = 0; i < this.roofDrips.length; i++) {
        const d = this.roofDrips[i];
        const a = clamp(d.life / d.maxLife, 0, 1) * 0.85;
        ctx.fillStyle = `rgba(220, 246, 255, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, 1.35, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    /** 兼容入口：一次性渲染全部建筑积雪与滴水 */
    renderRoofSnowAndDrips(ctx) {
      this.renderBridgeSnow(ctx);
      this.renderBuildingSnow(ctx, 'cottage');
      this.renderBuildingSnow(ctx, 'barn');
      this.renderBuildingSnow(ctx, 'windmill');
      this.renderBuildingSnow(ctx, 'bakery');
      this.renderBuildingSnow(ctx, 'lighthouse');
      this.renderBuildingSnow(ctx, 'bellTower');
      this.renderBuildingSnow(ctx, 'watermill');
      this.renderRoofDrips(ctx);
    }

    /** 3. 金秋丰收广场篝火本体（与村民同一 2.5D 地坪层，含石圈、原木柴堆、丰收小南瓜与跃动水彩火苗） */
    renderAutumnBonfire(ctx, mistStamp) {
      if (this.bonfirePresence < 0.04) return;
      const x = this.bonfireX;
      const y = this.bonfireY;
      const p = this.bonfirePresence;
      const lit = this.bonfireLit;
      const t = this.sim.time;
      const windLean = clamp(this.sim.wind * 0.04, -7, 7);

      ctx.save();
      ctx.globalAlpha = p;

      // 1) 柔和烤火草坪底座影
      ctx.fillStyle = 'rgba(42, 66, 48, 0.26)';
      ctx.beginPath();
      ctx.ellipse(x, y + 3, 24, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 2) 广场旁点缀两枚圆滚滚的金秋丰收小南瓜（白昼也充满季节仪式感！）
      const drawPumpkin = (px, py, r, col) => {
        ctx.fillStyle = col;
        ctx.strokeStyle = 'rgba(116, 62, 28, 0.52)';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.ellipse(px, py, r * 1.15, r * 0.88, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#5c7c42';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(px, py - r * 0.8);
        ctx.quadraticCurveTo(px + 2, py - r * 1.35, px + 3.5, py - r * 1.2);
        ctx.stroke();
      };
      drawPumpkin(x - 24, y + 1, 5.2, '#e68436');
      drawPumpkin(x + 25, y + 2.5, 4.2, '#f0a642');

      // 2b) v1.9.0 秋 · 麦穗丰收祭：广场篝火两侧双木柱 + 垂挂金黄麦穗彩带花环与双暖灯！
      ctx.save();
      ctx.strokeStyle = '#6c492c';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - 42, y + 2); ctx.lineTo(x - 42, y - 34);
      ctx.moveTo(x + 42, y + 2); ctx.lineTo(x + 42, y - 34);
      ctx.stroke();

      const archSway = clamp(this.sim.wind * 0.015, -4, 4) + Math.sin(t * 2.4) * 1.2;
      ctx.strokeStyle = '#d9a43e';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(x - 42, y - 31);
      ctx.quadraticCurveTo(x + archSway * 0.5, y - 20, x + 42, y - 31);
      ctx.stroke();

      for (let g = 1; g <= 5; g++) {
        const u = g / 6;
        const mu = 1 - u;
        const gx = mu * mu * (x - 42) + 2 * mu * u * (x + archSway * 0.5) + u * u * (x + 42);
        const gy = mu * mu * (y - 31) + 2 * mu * u * (y - 20) + u * u * (y - 31);
        ctx.fillStyle = g % 2 === 0 ? '#d85c42' : '#f4cb58';
        ctx.beginPath();
        ctx.ellipse(gx, gy + 1.5, 3.2, 1.9, (u - 0.5) * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let side = -1; side <= 1; side += 2) {
        const lx = x + side * 42;
        const ly = y - 26;
        ctx.fillStyle = lit > 0.15 ? '#ffe384' : '#f2c872';
        ctx.strokeStyle = 'rgba(104, 62, 34, 0.52)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.ellipse(lx, ly + 4, 3.6, 4.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();

      // 3) 围火原石圆圈 + 交叉原木柴堆
      const stones = [-14, -8, -1, 6, 13];
      for (let i = 0; i < stones.length; i++) {
        const sx = x + stones[i];
        const sy = y + 3.2 - Math.abs(stones[i]) * 0.14;
        ctx.fillStyle = i % 2 === 0 ? '#a8a298' : '#8e8a84';
        ctx.beginPath();
        ctx.ellipse(sx, sy, 4.2, 2.4, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.strokeStyle = '#6b452a';
      ctx.lineWidth = 3.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - 11, y + 2); ctx.lineTo(x + 9, y - 5);
      ctx.moveTo(x + 11, y + 2); ctx.lineTo(x - 9, y - 5);
      ctx.stroke();

      // 4) 轻柔篝火白烟（冒烟或被雨浇灭时均可见）
      if (this.bonfireSmoke.length > 0 && mistStamp) {
        for (let i = 0; i < this.bonfireSmoke.length; i++) {
          const sm = this.bonfireSmoke[i];
          const a = Math.sin((sm.life / sm.maxLife) * Math.PI) * 0.36 * p;
          ctx.globalAlpha = a;
          const sz = sm.r * 2.8;
          ctx.drawImage(mistStamp, sm.x - sz * 0.5, sm.y - sz * 0.5, sz, sz);
        }
        ctx.globalAlpha = p;
      }

      // 5) 跃动水彩三层暖火苗
      if (lit > 0.05) {
        const flick = 0.88 + 0.16 * Math.sin(t * 14.5) + 0.08 * Math.cos(t * 23);
        const fh = (19 + lit * 9 + this.bonfireBoost * 15) * flick;
        ctx.save();
        ctx.translate(x, y - 2);
        // 外焰暖橘红
        ctx.fillStyle = `rgba(240, 108, 44, ${(0.88 * lit).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(-9.5 * lit, 2);
        ctx.quadraticCurveTo(-8 * lit, -fh * 0.55, windLean * 0.8, -fh);
        ctx.quadraticCurveTo(8 * lit, -fh * 0.55, 9.5 * lit, 2);
        ctx.closePath();
        ctx.fill();

        // 中焰蜜糖金
        ctx.fillStyle = `rgba(255, 196, 76, ${(0.92 * lit).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(-6 * lit, 2);
        ctx.quadraticCurveTo(-4.5 * lit, -fh * 0.42, windLean * 0.5, -fh * 0.74);
        ctx.quadraticCurveTo(4.5 * lit, -fh * 0.42, 6 * lit, 2);
        ctx.closePath();
        ctx.fill();

        // 焰心乳白亮芯
        ctx.fillStyle = `rgba(255, 250, 212, ${(0.95 * lit).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(0, -3.5 * lit, 3.2 * lit, 4.8 * lit, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
    }

    /** 4. Layer 5 夜幕滤镜之后：夏夜海湾「蓝眼泪」荧光海浪 + 秋夜篝火暖光晕与升腾火星（screen 混色通透发光！） */
    renderNightSeasonalGlows(ctx) {
      const sim = this.sim;
      const t = sim.time;

      // ---- A) 夏夜左岸海湾「蓝眼泪」（水彩有机波浪荧光带 + 浪尖莹蓝蕾丝 + 碎钻浮游星点，彻底告别霓虹粗管与虚线！） ----
      if (this.blueTearsAlpha > 0.03 && this.backdrop) {
        const seaY = sim.getSeaY();
        const tideShift = -sim.tideOffset * 1.95;
        const power = clamp(this.blueTearsAlpha * (0.72 + this.blueTearsExcite * 0.58), 0, 1.32);

        const yStart = seaY + 6;
        const yEnd = this.h + 10;
        const stepY = 8;

        const crestPts = [];
        const laceInnerPts = [];
        const bloomSeaPts = [];
        const deepSeaPts = [];

        for (let y = yStart; y <= yEnd; y += stepY) {
          const w = this.backdrop.sampleShoreSwash(y, t, tideShift, 0);
          crestPts.push({ x: w.frontX, y });
          const laceW = Math.max(0.2, w.foamWidth * (0.88 + this.blueTearsExcite * 0.25));
          laceInnerPts.push({ x: w.frontX - laceW, y });
          const bloomW = (14 + 14 * w.surge + this.blueTearsExcite * 8) * w.persp;
          bloomSeaPts.push({ x: w.frontX - bloomW, y });
          const deepW = (28 + 18 * w.surge + this.blueTearsExcite * 14) * w.persp;
          deepSeaPts.push({ x: w.frontX - deepW, y });
        }

        ctx.save();
        ctx.globalCompositeOperation = 'screen';

        // 1) 柔和弥散的水下幽蓝荧光浅滩（向深海自然羽化消融，绝无硬边霓虹管！）
        const deepGrad = ctx.createLinearGradient(528 + tideShift, seaY, 646 + tideShift, seaY);
        deepGrad.addColorStop(0.0, 'rgba(26, 138, 255, 0)');
        deepGrad.addColorStop(0.45, `rgba(38, 168, 255, ${(clamp(power * 0.14, 0, 0.24)).toFixed(3)})`);
        deepGrad.addColorStop(0.84, `rgba(74, 212, 255, ${(clamp(power * 0.28, 0, 0.42)).toFixed(3)})`);
        deepGrad.addColorStop(1.0, `rgba(116, 232, 255, ${(clamp(power * 0.20, 0, 0.34)).toFixed(3)})`);
        this.backdrop.traceTaperedFoamRibbon(ctx, crestPts, deepSeaPts);
        ctx.fillStyle = deepGrad;
        ctx.fill();

        // 2) 拍岸浪涌中层清透电光青晕（紧贴浪舌起伏）
        const midGrad = ctx.createLinearGradient(556 + tideShift, seaY, 646 + tideShift, seaY);
        midGrad.addColorStop(0.0, 'rgba(48, 190, 255, 0)');
        midGrad.addColorStop(0.55, `rgba(82, 220, 255, ${(clamp(power * 0.28, 0, 0.44)).toFixed(3)})`);
        midGrad.addColorStop(1.0, `rgba(164, 244, 255, ${(clamp(power * 0.46, 0, 0.66)).toFixed(3)})`);
        this.backdrop.traceTaperedFoamRibbon(ctx, crestPts, bloomSeaPts);
        ctx.fillStyle = midGrad;
        ctx.fill();

        // 3) 浪尖变宽有机发光蕾丝带（与白昼浪沫同构，波峰璀璨、波谷轻柔、近码头自然归 0）
        this.backdrop.traceTaperedFoamRibbon(ctx, crestPts, laceInnerPts);
        ctx.fillStyle = `rgba(168, 246, 255, ${(clamp(power * 0.56, 0, 0.74)).toFixed(3)})`;
        ctx.fill();

        // 4) 沿冲滩浪缘闪烁的碎钻般荧光浮游微光点（星屑质感，告别虚线公路！）
        for (let k = 0; k < 36; k++) {
          const gy = lerp(seaY + 22, this.h - 8, hash1(k * 15.1 + 1.2));
          const w = this.backdrop.sampleShoreSwash(gy, t, tideShift, (k % 3) * -0.45);
          const tw = 0.25 + 0.75 * Math.pow(Math.sin(t * (2.6 + (k % 4) * 0.7) + k * 1.9) * 0.5 + 0.5, 1.8);
          const a = clamp(power * w.persp * (0.28 + 0.72 * w.surge) * tw * 0.88, 0, 0.92);
          if (a < 0.05) continue;
          const ox = -hash1(k * 9.3) * (w.foamWidth * 2.1 + 10) + 1.5;
          const gx = w.frontX + ox;
          const gr = 0.9 + hash1(k * 6.7) * 1.4;
          const rg = ctx.createRadialGradient(gx, gy, 0.2, gx, gy, gr * 3.2);
          rg.addColorStop(0, `rgba(226, 254, 255, ${a.toFixed(3)})`);
          rg.addColorStop(0.45, `rgba(88, 224, 255, ${(a * 0.52).toFixed(3)})`);
          rg.addColorStop(1, 'rgba(42, 178, 255, 0)');
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(gx, gy, gr * 3.2, 0, Math.PI * 2);
          ctx.fill();
        }

        // 5) 离岸 3 道柔尖轻涌的幽蓝荧光细波（两端收尖 0px）
        for (let k = 0; k < 3; k++) {
          const life = (t * 0.24 + k * 0.34) % 1.0;
          const env = Math.sin(life * Math.PI);
          if (env < 0.05) continue;
          const cy = lerp(seaY + 46, this.h - 26, hash1(k * 21.7 + 3.4));
          const halfLen = (18 + hash1(k * 7.3) * 18) * (0.78 + 0.32 * life);
          const distSea = lerp(34, 11, life);
          const outP = [];
          const inP = [];
          for (let s = 0; s <= 10; s++) {
            const u = s / 10;
            const py = cy + (u - 0.5) * 2 * halfLen;
            if (py < seaY + 14) continue;
            const taper = Math.sin(u * Math.PI);
            const bx = this.backdrop.getShorelineX(py) + tideShift - distSea + Math.sin(py * 0.05 + t * 1.8) * 1.8;
            const thick = taper * (1.6 + 1.6 * env);
            outP.push({ x: bx, y: py });
            inP.push({ x: bx - thick, y: py });
          }
          if (outP.length >= 3) {
            this.backdrop.traceTaperedFoamRibbon(ctx, outP, inP);
            ctx.fillStyle = `rgba(92, 224, 255, ${(clamp(env * power * 0.36, 0, 0.48)).toFixed(3)})`;
            ctx.fill();
          }
        }

        // 6) 划风惊浪或飞鱼跃水激起的漂浮荧光蓝点
        for (let i = 0; i < this.blueTearsSparks.length; i++) {
          const sp = this.blueTearsSparks[i];
          const env = Math.sin((sp.life / sp.maxLife) * Math.PI);
          const tw = 0.55 + 0.45 * Math.sin(t * 6.5 + sp.phase);
          const a = clamp(env * tw * this.blueTearsAlpha * 0.90, 0, 0.92);
          const rg = ctx.createRadialGradient(sp.x, sp.y, 0.3, sp.x, sp.y, sp.r * 3.0);
          rg.addColorStop(0, `rgba(220, 253, 255, ${a.toFixed(3)})`);
          rg.addColorStop(0.45, `rgba(74, 212, 255, ${(a * 0.50).toFixed(3)})`);
          rg.addColorStop(1, 'rgba(42, 168, 255, 0)');
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.r * 3.0, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }

      // ---- B) 秋夜村落广场篝火暖琥珀贴地火光晕与升腾火星（克制不泛白，衬托三层跃动火焰） ----
      if (this.bonfireLit > 0.04) {
        const lit = this.bonfireLit;
        const flick = 0.93 + 0.09 * Math.sin(t * 11.5);
        const fx = this.bonfireX;
        const fy = this.bonfireY - 6;

        ctx.save();
        // 1) 贴地椭圆暖橙余晖（source-over 染色草坡与围火村民脚下，绝不过曝发白）
        ctx.globalCompositeOperation = 'source-over';
        const rx = (54 + lit * 26) * flick;
        const ry = (25 + lit * 12) * flick;
        ctx.save();
        ctx.translate(fx, fy + 6);
        ctx.scale(1, ry / rx);
        const groundGlow = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
        groundGlow.addColorStop(0, `rgba(255, 158, 56, ${(0.34 * lit).toFixed(3)})`);
        groundGlow.addColorStop(0.52, `rgba(232, 112, 42, ${(0.15 * lit).toFixed(3)})`);
        groundGlow.addColorStop(1, 'rgba(216, 92, 34, 0)');
        ctx.fillStyle = groundGlow;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 2) 紧凑焰心微光（screen，紧贴火苗边缘保持高对比暖金质感）
        ctx.globalCompositeOperation = 'screen';
        const coreRad = (24 + lit * 14) * flick;
        const coreGlow = ctx.createRadialGradient(fx, fy - 2, 2, fx, fy - 2, coreRad);
        coreGlow.addColorStop(0, `rgba(255, 212, 112, ${(0.42 * lit).toFixed(3)})`);
        coreGlow.addColorStop(0.50, `rgba(255, 138, 50, ${(0.16 * lit).toFixed(3)})`);
        coreGlow.addColorStop(1, 'rgba(240, 108, 38, 0)');
        ctx.fillStyle = coreGlow;
        ctx.beginPath();
        ctx.arc(fx, fy - 2, coreRad, 0, Math.PI * 2);
        ctx.fill();

        // 3) 升腾闪烁火星
        for (let i = 0; i < this.bonfireSparks.length; i++) {
          const sp = this.bonfireSparks[i];
          const a = clamp(sp.life / sp.maxLife, 0, 1) * 0.92;
          ctx.fillStyle = `rgba(255, 204, 96, ${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // ---- C) v1.8.2 雷雨荧光蘑菇环（黄昏/星夜泛起极淡柔和的青绿生物微光与升腾孢子，克制梦幻！） ----
      const glowVis = clamp(sim.nightFactor * 1.1 + sim.duskFactor * 0.45, 0, 1);
      if (glowVis > 0.08 && (this.fairyRings.length > 0 || this.fairySpores.length > 0)) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (let i = 0; i < this.fairyRings.length; i++) {
          const fr = this.fairyRings[i];
          if (fr.grow < 0.2) continue;
          const pulse = 0.80 + 0.20 * Math.sin(t * 2.2 + fr.seed);
          const a = glowVis * fr.grow * pulse * 0.40;

          // 贴地柔和青绿荧光圈（单位圆等比椭圆渐变，四面无硬边）
          ctx.save();
          ctx.translate(fr.x, fr.y - 2);
          ctx.scale(34 * fr.grow, 14 * fr.grow);
          const rg = ctx.createRadialGradient(0, 0, 0.08, 0, 0, 1);
          rg.addColorStop(0.0, `rgba(148, 255, 214, ${a.toFixed(3)})`);
          rg.addColorStop(0.55, `rgba(92, 232, 188, ${(a * 0.45).toFixed(3)})`);
          rg.addColorStop(1.0, 'rgba(92, 232, 188, 0)');
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(0, 0, 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // 每朵小蘑菇伞顶一点清透荧光微点
          for (let c = 0; c < fr.caps.length; c++) {
            const cp = fr.caps[c];
            const tw = 0.6 + 0.4 * Math.sin(t * 3.1 + cp.phase);
            ctx.fillStyle = `rgba(182, 255, 224, ${(glowVis * fr.grow * tw * 0.65).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(fr.x + cp.ox * fr.grow, fr.y + (cp.oy - cp.h) * fr.grow, cp.r * fr.grow * 1.1, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        for (let i = 0; i < this.fairySpores.length; i++) {
          const fs = this.fairySpores[i];
          const env = Math.sin((fs.life / fs.maxLife) * Math.PI);
          ctx.fillStyle = `rgba(176, 255, 222, ${(env * glowVis * 0.85).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(fs.x, fs.y, fs.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // ---- D) v1.8.3 星夜漂流宣纸小船暖烛光晕与蓝眼泪尾波（screen 混色，不被夜幕滤镜压暗！） ----
      if (glowVis > 0.12 && this.paperBoats.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (let i = 0; i < this.paperBoats.length; i++) {
          const b = this.paperBoats[i];
          if (b.phase === 'creek' && b.u > 0.11 && b.u < 0.23) continue;
          const flick = 0.86 + 0.14 * Math.sin(t * 7.5 + b.lateralPhase);
          const a = clamp(glowVis * b.alpha * flick, 0, 1);
          const bx = b.x;
          const by = b.y + b.bobOffset - 2;
          const rGlow = 18 * b.scale;
          const g = ctx.createRadialGradient(bx, by, 1, bx, by, rGlow);
          g.addColorStop(0, `rgba(255, 244, 186, ${(a * 0.62).toFixed(3)})`);
          g.addColorStop(0.5, `rgba(255, 194, 98, ${(a * 0.24).toFixed(3)})`);
          g.addColorStop(1, 'rgba(255, 178, 82, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(bx, by, rGlow, 0, Math.PI * 2);
          ctx.fill();

          if (b.phase === 'bay' && this.blueTearsAlpha > 0.14) {
            const bg = ctx.createRadialGradient(bx + 6, by + 5, 1, bx + 6, by + 5, 16);
            bg.addColorStop(0, `rgba(116, 244, 255, ${(this.blueTearsAlpha * b.alpha * 0.45).toFixed(3)})`);
            bg.addColorStop(1, 'rgba(48, 182, 255, 0)');
            ctx.fillStyle = bg;
            ctx.beginPath();
            ctx.arc(bx + 6, by + 5, 16, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      }

      // ---- E) v1.9.0 夏 · 港湾夜集串灯暖光球与海面碎金倒影 ----
      const harborA = this.getSummerHarborLightsAlpha();
      if (harborA > 0.04) {
        const lm = sim.config.landmarks;
        const seaY = sim.getSeaY();
        const pierX = lm.pierX - 50;
        const pierTopY = sim.getBaseSeaY() - 35;
        const postX = 728;
        const postTopY = sim.getPathY(postX) - 32;
        const endX = this.village && this.village.buildProgress.bakery >= 0.92 ? lm.bakeryX - 30 : 855;
        const endY = this.village && this.village.buildProgress.bakery >= 0.92 ? sim.getGroundY(lm.bakeryX) - 24 : sim.getGroundY(855) - 24;
        const bulbPalette = ['255, 224, 134', '255, 164, 118', '255, 242, 178', '164, 236, 238'];

        const drawBulbSpan = (x0, y0, x1, y1, sag, count, seedOff) => {
          const mx = (x0 + x1) * 0.5;
          const my = (y0 + y1) * 0.5 + sag;
          for (let b = 1; b < count; b++) {
            const f = b / count;
            const u = 1 - f;
            const bx = u * u * x0 + 2 * u * f * mx + f * f * x1;
            const by = u * u * y0 + 2 * u * f * my + f * f * y1;
            const tw = 0.82 + 0.18 * Math.sin(t * 4.2 + b * 1.4 + seedOff);
            const rgb = bulbPalette[(b + seedOff) % bulbPalette.length];
            const ba = harborA * tw;
            const gr = 12 * tw;
            const g = ctx.createRadialGradient(bx, by, 0.8, bx, by, gr);
            g.addColorStop(0.0, `rgba(255, 252, 230, ${(ba * 0.86).toFixed(3)})`);
            g.addColorStop(0.42, `rgba(${rgb}, ${(ba * 0.44).toFixed(3)})`);
            g.addColorStop(1.0, `rgba(${rgb}, 0)`);
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(bx, by, gr, 0, Math.PI * 2);
            ctx.fill();

            if (bx < 632) {
              const reflY = seaY + 12 + (b % 3) * 10;
              ctx.fillStyle = `rgba(${rgb}, ${(ba * 0.24).toFixed(3)})`;
              ctx.beginPath();
              ctx.ellipse(bx + Math.sin(t * 2.5 + b) * 3, reflY, 6.5, 1.7, 0, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        };

        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        drawBulbSpan(pierX, pierTopY, postX, postTopY, 16, 6, 0);
        drawBulbSpan(postX, postTopY, endX, endY, 15, 5, 2);
        if (this.village && this.village.buildProgress.stall >= 0.92) {
          const sx = lm.stallX;
          const sy = sim.getGroundY(sx) + 48 - 25;
          drawBulbSpan(sx - 22, sy, sx + 22, sy, 5, 4, 1);
        }
        ctx.restore();
      }

      // ---- F) v1.9.0 秋 · 麦穗丰收拱门双纸灯暖晕 ----
      if (this.bonfireLit > 0.08) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (let side = -1; side <= 1; side += 2) {
          const lx = this.bonfireX + side * 42;
          const ly = this.bonfireY - 22;
          const la = this.bonfireLit * 0.46;
          const g = ctx.createRadialGradient(lx, ly, 1, lx, ly, 20);
          g.addColorStop(0.0, `rgba(255, 236, 156, ${la.toFixed(3)})`);
          g.addColorStop(0.5, `rgba(255, 174, 82, ${(la * 0.42).toFixed(3)})`);
          g.addColorStop(1.0, 'rgba(255, 154, 62, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(lx, ly, 20, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // ---- G) v1.9.0 冬 · 暖窗冰灯夜双色宝石光晕（琥珀暖芯 + 淡冰蓝外缘） ----
      const iceLts = this.getActiveWinterIceLanterns();
      if (iceLts.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (let i = 0; i < iceLts.length; i++) {
          const il = iceLts[i];
          const pulse = this.winterLanternPulse[il.id] || 0;
          const flick = 0.88 + 0.12 * Math.sin(t * 8.2 + i * 1.9);
          const a = clamp(il.vis * (0.58 + pulse * 0.35) * flick, 0, 0.92);
          const rad = 22 + pulse * 10;
          const g = ctx.createRadialGradient(il.x, il.y - 4, 1, il.x, il.y - 4, rad);
          g.addColorStop(0.0, `rgba(255, 244, 186, ${a.toFixed(3)})`);
          g.addColorStop(0.38, `rgba(255, 198, 108, ${(a * 0.56).toFixed(3)})`);
          g.addColorStop(0.72, `rgba(148, 224, 255, ${(a * 0.32).toFixed(3)})`);
          g.addColorStop(1.0, 'rgba(130, 208, 255, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(il.x, il.y - 4, rad, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }
    /** v1.8.1 Stage 3A 地坪层：冬季起伏雪堆/冰洼/雪地脚印 + 秋季地面落叶毯（位于建筑与人物脚下！） */
    renderSeasonalMeadowFloor(ctx) {
      const sim = this.sim;
      const sw = sim.getSeasonWeights();
      const snowCov = clamp(sim.groundSnow, 0, 1);
      const nf = sim.nightFactor;

      // 0) v1.8.2 夏季退潮滩涂晒海盐潮池（水体蒸发收缩 -> 边缘析出晶莹亮白手绘海盐结晶！）
      const saltVis = clamp(Math.max(sw.summer * 0.95, smoothstep(2.0, 7.5, sim.tideOffset)) * (1 - smoothstep(-7.5, -5.5, -sim.tideOffset)), 0, 1);
      if (saltVis > 0.05 && sim.tideOffset > -7.2) {
        const tideVis = smoothstep(-7.2, -3.0, sim.tideOffset) * clamp(Math.max(sw.summer, smoothstep(2.0, 6.5, sim.tideOffset)), 0, 1);
        if (tideVis > 0.04) {
          ctx.save();
          for (let i = 0; i < this.saltPools.length; i++) {
            const sp = this.saltPools[i];
            ctx.save();
            ctx.globalAlpha = tideVis;
            ctx.translate(sp.x, sp.y);
            ctx.rotate(-0.08);

            // 湿沙凹坑底座
            ctx.fillStyle = 'rgba(154, 130, 96, 0.36)';
            ctx.beginPath();
            ctx.ellipse(0, 0, sp.rx * 1.08, sp.ry * 1.08, 0, 0, Math.PI * 2);
            ctx.fill();

            // 随蒸发缩小的清透碧蓝浅池水
            const wScale = lerp(0.32, 0.98, sp.water);
            const wg = ctx.createRadialGradient(-2, -1, 1, 0, 0, sp.rx * wScale);
            wg.addColorStop(0, nf > 0.45 ? 'rgba(112, 168, 214, 0.72)' : 'rgba(136, 224, 228, 0.78)');
            wg.addColorStop(0.72, nf > 0.45 ? 'rgba(72, 122, 174, 0.56)' : 'rgba(92, 188, 200, 0.58)');
            wg.addColorStop(1, 'rgba(92, 188, 200, 0)');
            ctx.fillStyle = wg;
            ctx.beginPath();
            ctx.ellipse(0, 0, sp.rx * wScale, sp.ry * wScale, 0, 0, Math.PI * 2);
            ctx.fill();

            // 析出的晶莹亮白手绘海盐结晶环与盐晶簇！
            if (sp.salt > 0.08) {
              const sa = smoothstep(0.08, 0.35, sp.salt);
              ctx.strokeStyle = `rgba(255, 254, 248, ${(sa * 0.88).toFixed(3)})`;
              ctx.lineWidth = lerp(1.2, 3.6, sp.salt);
              ctx.beginPath();
              ctx.ellipse(0, 0, sp.rx * lerp(0.95, 0.78, sp.salt), sp.ry * lerp(0.95, 0.78, sp.salt), 0, 0, Math.PI * 2);
              ctx.stroke();

              // 成熟期池内析出多棱小盐晶簇 + 闪烁日光晶芒
              if (sp.salt > 0.42) {
                const cGrow = smoothstep(0.42, 0.92, sp.salt);
                const crystals = [[-9, -1], [-3, 2], [4, -2], [10, 1], [0, -3], [-6, 3]];
                for (let c = 0; c < crystals.length; c++) {
                  const [cx, cy] = crystals[c];
                  const sz = (1.6 + (c % 3) * 0.7) * cGrow;
                  ctx.fillStyle = c % 2 === 0 ? '#ffffff' : '#eef8fc';
                  ctx.strokeStyle = 'rgba(148, 176, 194, 0.42)';
                  ctx.lineWidth = 0.6;
                  ctx.beginPath();
                  ctx.moveTo(cx, cy - sz);
                  ctx.lineTo(cx + sz * 0.9, cy);
                  ctx.lineTo(cx, cy + sz * 0.7);
                  ctx.lineTo(cx - sz * 0.9, cy);
                  ctx.closePath();
                  ctx.fill();
                  ctx.stroke();
                }
                if (sp.salt > 0.80) {
                  const tw = 0.45 + 0.55 * Math.sin(sim.time * 5.2 + sp.shimmerPhase);
                  ctx.fillStyle = `rgba(255, 255, 255, ${(tw * 0.95).toFixed(3)})`;
                  ctx.beginPath();
                  ctx.arc(3, -1.5, 2.0 * tw, 0, Math.PI * 2);
                  ctx.fill();
                }
              }
            }
            ctx.restore();
          }
          ctx.restore();
        }
      }

      // A) 秋季地面落叶毯（仅绘制静止在地表的落叶；被吹飞到空中的落叶在 Stage 3C 空中绘制！）
      if (sw.autumn > 0.05 && snowCov < 0.65) {
        const aBase = sw.autumn * (1 - snowCov * 1.2);
        if (aBase > 0.03) {
          ctx.save();
          for (let i = 0; i < this.fallenLeaves.length; i++) {
            const lf = this.fallenLeaves[i];
            if (lf.airborne) continue;
            ctx.save();
            ctx.globalAlpha = clamp(aBase * 0.86, 0, 0.90);
            ctx.translate(lf.x, lf.y);
            ctx.rotate(lf.rot);
            ctx.fillStyle = lf.color;
            ctx.beginPath();
            ctx.ellipse(0, 0, lf.size, lf.size * 0.56, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
          ctx.restore();
        }
      }

      // B) 冬季立体起伏雪堆（Snowdrifts）、镜面小冰洼与雪地浅脚印
      if (snowCov > 0.08) {
        const wa = clamp(smoothstep(0.08, 0.45, snowCov), 0, 1);
        ctx.save();

        // 1) 起伏手绘水彩雪堆（亮白雪脊 + 清透淡靛蓝底影，赋予大草坡冬日雕塑感！）
        for (let i = 0; i < this.winterDrifts.length; i++) {
          const dr = this.winterDrifts[i];
          ctx.save();
          ctx.globalAlpha = wa * 0.88;
          ctx.translate(dr.x, dr.y);
          ctx.rotate(dr.tilt);
          // 柔和淡靛青背光底影
          ctx.fillStyle = nf > 0.45 ? 'rgba(92, 128, 174, 0.30)' : 'rgba(138, 172, 208, 0.34)';
          ctx.beginPath();
          ctx.ellipse(2, dr.ry * 0.35, dr.rx * 1.02, dr.ry * 0.72, 0, 0, Math.PI * 2);
          ctx.fill();
          // 蓬松柔白雪坡面
          const dg = ctx.createLinearGradient(0, -dr.ry, 0, dr.ry * 0.6);
          dg.addColorStop(0, nf > 0.45 ? '#dcebfa' : '#ffffff');
          dg.addColorStop(0.65, nf > 0.45 ? '#bcd4ec' : '#edf6fd');
          dg.addColorStop(1, 'rgba(220, 236, 250, 0)');
          ctx.fillStyle = dg;
          ctx.beginPath();
          ctx.ellipse(0, -dr.ry * 0.12, dr.rx, dr.ry * 0.86, 0, Math.PI, 0);
          ctx.quadraticCurveTo(0, dr.ry * 0.55, -dr.rx, -dr.ry * 0.12);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        // 2) 镜面小冰洼（映照天光 + 细微斜向高光与冰纹）
        for (let i = 0; i < this.winterPuddles.length; i++) {
          const pd = this.winterPuddles[i];
          ctx.save();
          ctx.globalAlpha = wa * 0.85;
          ctx.translate(pd.x, pd.y);
          const pg = ctx.createLinearGradient(-pd.rx, -pd.ry, pd.rx, pd.ry);
          pg.addColorStop(0, nf > 0.45 ? '#7ea8d4' : '#d2ecfa');
          pg.addColorStop(0.5, nf > 0.45 ? '#9bc2e8' : '#eef8ff');
          pg.addColorStop(1, nf > 0.45 ? '#6690be' : '#b2daf0');
          ctx.fillStyle = pg;
          ctx.strokeStyle = 'rgba(136, 172, 204, 0.55)';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.ellipse(0, 0, pd.rx, pd.ry, -0.06, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // 镜面斜向折光高光丝
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(-pd.rx * 0.42, -pd.ry * 0.25);
          ctx.lineTo(pd.rx * 0.22, pd.ry * 0.25);
          ctx.stroke();

          // v1.8.2 村民滑冰留下的纤细优美弧形冰刀痕
          if (pd.skateMarks && pd.skateMarks.length > 0) {
            for (let m = 0; m < pd.skateMarks.length; m++) {
              const mk = pd.skateMarks[m];
              const ma = clamp(mk.life / mk.maxLife, 0, 1) * 0.55;
              ctx.strokeStyle = `rgba(255, 255, 255, ${ma.toFixed(3)})`;
              ctx.lineWidth = 0.8;
              ctx.beginPath();
              ctx.arc(mk.ox, mk.oy, 4.2, mk.angle - 0.6, mk.angle + 0.6);
              ctx.stroke();
            }
          }

          // v1.8.2 拖太阳烤暖冰洼时泛起的清脆蛛网冰裂纹！
          if ((pd.iceCrack || 0) > 0.08) {
            const cr = pd.iceCrack;
            ctx.strokeStyle = `rgba(255, 255, 255, ${(cr * 0.92).toFixed(3)})`;
            ctx.lineWidth = 1.05;
            ctx.beginPath();
            ctx.moveTo(-pd.rx * 0.55 * cr, -pd.ry * 0.12);
            ctx.lineTo(-pd.rx * 0.08, pd.ry * 0.14);
            ctx.lineTo(pd.rx * 0.48 * cr, -pd.ry * 0.22);
            ctx.moveTo(-pd.rx * 0.08, pd.ry * 0.14);
            ctx.lineTo(pd.rx * 0.16 * cr, pd.ry * 0.55 * cr);
            ctx.stroke();
          }
          ctx.restore();
        }

        // 3) 村民与小白羊在雪坡上踩出的淡淡雪脚印
        for (let i = 0; i < this.snowFootprints.length; i++) {
          const fp = this.snowFootprints[i];
          const fa = clamp(fp.life / fp.maxLife, 0, 1) * wa * 0.44;
          if (fa < 0.02) continue;
          ctx.fillStyle = `rgba(116, 146, 178, ${fa.toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(fp.x - 1.4, fp.y, fp.r, fp.r * 0.62, 0, 0, Math.PI * 2);
          ctx.ellipse(fp.x + 1.8, fp.y + 1.4, fp.r, fp.r * 0.62, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }

      // C) v1.9.2 破晓草叶晨露 / 冬晨六角霜晶（迎光呼吸闪烁，冬日自动转为淡冰青六角星霜！）
      const dewVis = clamp(sim.morningDew * (1 - smoothstep(0.32, 0.72, nf)), 0, 1);
      if (dewVis > 0.04 && this.morningDewdrops.length > 0) {
        const t = sim.time;
        const frostMode = sim.temperature < 0.34 || sw.winter >= 0.45;
        const dawnGold = clamp(sim.dawnFactor * 0.9 + sim.duskFactor * 0.4, 0, 1);
        const sunSide = sim.sun.x >= 1600 ? 1 : -1;

        ctx.save();
        for (let i = 0; i < this.morningDewdrops.length; i++) {
          const dd = this.morningDewdrops[i];
          if (dd.shaken > 0.2) continue;
          const recover = dd.shaken > 0 ? (1 - dd.shaken / 0.2) : 1;
          const tw = 0.45 + 0.55 * Math.sin(t * dd.speed + dd.phase);
          const a = dewVis * recover * (0.42 + 0.52 * tw);
          if (a < 0.05) continue;

          if (frostMode) {
            // 冬晨清透六角霜晶星
            const arm = dd.r * (1.25 + tw * 0.55);
            ctx.strokeStyle = `rgba(222, 246, 255, ${(a * 0.90).toFixed(3)})`;
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            for (let k = 0; k < 3; k++) {
              const ang = (k / 3) * Math.PI + dd.phase * 0.2;
              const dx = Math.cos(ang) * arm;
              const dy = Math.sin(ang) * arm * 0.72;
              ctx.moveTo(dd.x - dx, dd.y - dy);
              ctx.lineTo(dd.x + dx, dd.y + dy);
            }
            ctx.stroke();
            ctx.fillStyle = `rgba(255, 255, 255, ${(a * 0.92).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(dd.x, dd.y, dd.r * 0.48, 0, Math.PI * 2);
            ctx.fill();
          } else {
            // 晶莹珍珠晨露水珠（底透淡青 + 朝向朝阳的暖粉金高光点 + 呼吸微十字芒）
            ctx.fillStyle = `rgba(210, 244, 246, ${(a * 0.72).toFixed(3)})`;
            ctx.beginPath();
            ctx.ellipse(dd.x, dd.y, dd.r, dd.r * 0.82, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = dawnGold > 0.25
              ? `rgba(255, 240, 206, ${(a * 0.96).toFixed(3)})`
              : `rgba(255, 255, 252, ${(a * 0.95).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(dd.x + sunSide * dd.r * 0.28, dd.y - dd.r * 0.26, dd.r * 0.42, 0, Math.PI * 2);
            ctx.fill();

            if (tw > 0.78) {
              const arm = dd.r * 1.95;
              ctx.strokeStyle = dawnGold > 0.25
                ? `rgba(255, 236, 190, ${(a * 0.65).toFixed(3)})`
                : `rgba(255, 255, 255, ${(a * 0.62).toFixed(3)})`;
              ctx.lineWidth = 0.7;
              ctx.beginPath();
              ctx.moveTo(dd.x - arm, dd.y - 0.5); ctx.lineTo(dd.x + arm, dd.y - 0.5);
              ctx.moveTo(dd.x, dd.y - 0.5 - arm * 0.85); ctx.lineTo(dd.x, dd.y - 0.5 + arm * 0.85);
              ctx.stroke();
            }
          }
        }
        ctx.restore();
      }
    }

    /** v1.8.1 Stage 3B 深度排序队列：大草坡站立式四季生态景物（春花蒲公英 / 夏野莓灌木 / 秋蘑菇芒草南瓜） */
    collectSeasonalMeadowItems(queue, ctx) {
      const sim = this.sim;
      const sw = sim.getSeasonWeights();
      const snowCov = clamp(sim.groundSnow, 0, 1);
      const t = sim.time;
      const windSway = clamp(sim.wind * 0.015, -4.5, 4.5);

      // 1) 春季：野花簇与可吹散蒲公英绒球
      if (sw.spring > 0.06 && snowCov < 0.65) {
        const spGrow = smoothstep(0.06, 0.65, sw.spring) * (1 - snowCov * 0.85);
        for (let i = 0; i < this.springClumps.length; i++) {
          const cl = this.springClumps[i];
          queue.push({
            anchorY: cl.y,
            tie: 13,
            draw: () => {
              const sc = cl.scale * spGrow;
              if (sc < 0.08) return;
              const sway = Math.sin(t * 2.4 + cl.phase) * 1.8 + windSway * 0.65;
              ctx.save();
              ctx.translate(cl.x, cl.y);
              ctx.scale(sc, sc);

              // 嫩绿基叶丛
              ctx.fillStyle = 'rgba(92, 152, 68, 0.72)';
              ctx.beginPath();
              ctx.ellipse(-3, 0, 5.5, 2.4, -0.25, 0, Math.PI * 2);
              ctx.ellipse(3.5, 0.5, 5.2, 2.2, 0.25, 0, Math.PI * 2);
              ctx.fill();

              if (cl.kind === 'dandelion') {
                // 3 支高低错落的蒲公英茎（带白绒球或被吹散后的小花托）
                const stems = [[-4, -12, 0.9], [0.5, -16, 1.05], [4.5, -11, 0.82]];
                for (let k = 0; k < stems.length; k++) {
                  const [ox, hy, sMul] = stems[k];
                  const tx = ox + sway * (0.7 + k * 0.15);
                  ctx.strokeStyle = '#6da652';
                  ctx.lineWidth = 1.25;
                  ctx.beginPath();
                  ctx.moveTo(ox * 0.5, 1);
                  ctx.quadraticCurveTo(ox + sway * 0.3, hy * 0.55, tx, hy);
                  ctx.stroke();

                  if (cl.puffReload <= 0.1) {
                    // 蓬松半透明白绒球
                    ctx.fillStyle = 'rgba(255, 253, 246, 0.62)';
                    ctx.beginPath();
                    ctx.arc(tx, hy, 4.4 * sMul, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
                    ctx.beginPath();
                    ctx.arc(tx, hy, 2.4 * sMul, 0, Math.PI * 2);
                    ctx.fill();
                  } else {
                    // 被吹散后留下的小小绿花托
                    ctx.fillStyle = '#86b864';
                    ctx.beginPath();
                    ctx.arc(tx, hy, 1.3, 0, Math.PI * 2);
                    ctx.fill();
                  }
                }
              } else {
                // 饱满多瓣春日野花簇
                const buds = [[-5, -9], [0, -13], [5.5, -8.5], [-2, -6.5]];
                for (let k = 0; k < buds.length; k++) {
                  const [ox, hy] = buds[k];
                  const tx = ox + sway * 0.65;
                  ctx.strokeStyle = '#5c9c52';
                  ctx.lineWidth = 1.2;
                  ctx.beginPath();
                  ctx.moveTo(ox * 0.45, 1);
                  ctx.quadraticCurveTo(ox * 0.7, hy * 0.55, tx, hy);
                  ctx.stroke();

                  ctx.fillStyle = k % 2 === 0 ? cl.pal[0] : cl.pal[1];
                  for (let p = 0; p < 5; p++) {
                    const ang = (p / 5) * Math.PI * 2 + cl.phase;
                    ctx.beginPath();
                    ctx.arc(tx + Math.cos(ang) * 2.2, hy + Math.sin(ang) * 1.9, 1.65, 0, Math.PI * 2);
                    ctx.fill();
                  }
                  ctx.fillStyle = cl.pal[2];
                  ctx.beginPath();
                  ctx.arc(tx, hy, 1.4, 0, Math.PI * 2);
                  ctx.fill();
                }
              }
              ctx.restore();
            },
          });
        }
      }

      // 2) 夏季：野莓灌木丛与高挑盛夏草穗雏菊
      if (sw.summer > 0.06 && snowCov < 0.55) {
        const suGrow = smoothstep(0.06, 0.65, sw.summer) * (1 - snowCov);
        for (let i = 0; i < this.summerClumps.length; i++) {
          const cl = this.summerClumps[i];
          queue.push({
            anchorY: cl.y,
            tie: 13,
            draw: () => {
              const sc = cl.scale * suGrow;
              if (sc < 0.08) return;
              const sway = Math.sin(t * 2.1 + cl.phase) * 1.4 + windSway * 0.5;
              ctx.save();
              ctx.translate(cl.x, cl.y);
              ctx.scale(sc, sc);

              if (cl.kind === 'berryBush') {
                // 柔和贴地绿荫影
                ctx.fillStyle = 'rgba(28, 62, 44, 0.24)';
                ctx.beginPath();
                ctx.ellipse(1, 2, 12, 3.6, 0, 0, Math.PI * 2);
                ctx.fill();
                // 深翠饱满矮灌木叶团
                ctx.fillStyle = '#3b7c4e';
                ctx.beginPath();
                ctx.arc(-6, -4, 6.2, 0, Math.PI * 2);
                ctx.arc(5.5, -4, 5.8, 0, Math.PI * 2);
                ctx.arc(0, -8, 7.2, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#5ca25a';
                ctx.beginPath();
                ctx.arc(-2.5, -9, 5.2, 0, Math.PI * 2);
                ctx.arc(3.5, -6.5, 4.4, 0, Math.PI * 2);
                ctx.fill();
                // 饱满鲜亮夏莓果点
                ctx.fillStyle = cl.berryColor;
                const berries = [[-5, -5], [-1, -10], [4, -7], [1.5, -3.5], [-3, -7.5]];
                for (let b = 0; b < berries.length; b++) {
                  ctx.beginPath();
                  ctx.arc(berries[b][0], berries[b][1], 1.55, 0, Math.PI * 2);
                  ctx.fill();
                }
              } else {
                // 高挑翠绿夏草穗 + 两朵洁白向阳雏菊
                ctx.strokeStyle = '#488c4e';
                ctx.lineWidth = 1.5;
                ctx.lineCap = 'round';
                for (let b = -2; b <= 2; b++) {
                  const hB = 13 + (b === 0 ? 5 : Math.abs(b) * 1.5);
                  ctx.beginPath();
                  ctx.moveTo(b * 2.6, 1);
                  ctx.quadraticCurveTo(b * 3.5 + sway * 0.4, -hB * 0.55, b * 4.2 + sway, -hB);
                  ctx.stroke();
                }
                const daisies = [[-3.5, -13], [4.5, -11]];
                for (let d = 0; d < daisies.length; d++) {
                  const dx = daisies[d][0] + sway * 0.85;
                  const dy = daisies[d][1];
                  ctx.fillStyle = '#fffef6';
                  ctx.beginPath();
                  ctx.arc(dx, dy, 3.1, 0, Math.PI * 2);
                  ctx.fill();
                  ctx.fillStyle = '#f2be42';
                  ctx.beginPath();
                  ctx.arc(dx, dy, 1.45, 0, Math.PI * 2);
                  ctx.fill();
                }
              }
              ctx.restore();
            },
          });
        }
      }

      // 3) 秋季：金黄芦苇芒草穗、红伞白点秋日蘑菇簇、草坡丰收小南瓜
      if (sw.autumn > 0.06 && snowCov < 0.65) {
        const auGrow = smoothstep(0.06, 0.65, sw.autumn) * (1 - snowCov * 0.85);
        for (let i = 0; i < this.autumnProps.length; i++) {
          const ap = this.autumnProps[i];
          queue.push({
            anchorY: ap.y,
            tie: 13,
            draw: () => {
              const sc = ap.scale * auGrow;
              if (sc < 0.08) return;
              const sway = Math.sin(t * 2.2 + ap.phase) * 2.2 + windSway * 0.85;
              ctx.save();
              ctx.translate(ap.x, ap.y);
              ctx.scale(sc, sc);

              if (ap.kind === 'pampas') {
                // 随秋风轻曳的金白芒草穗
                ctx.lineCap = 'round';
                const stalks = [[-5, -19], [0, -24], [5, -17]];
                for (let k = 0; k < stalks.length; k++) {
                  const [ox, hy] = stalks[k];
                  const tx = ox + sway * (0.9 + k * 0.12);
                  ctx.strokeStyle = '#9e7c44';
                  ctx.lineWidth = 1.3;
                  ctx.beginPath();
                  ctx.moveTo(ox * 0.5, 2);
                  ctx.quadraticCurveTo(ox * 0.8 + sway * 0.35, hy * 0.55, tx, hy);
                  ctx.stroke();

                  // 蓬松奶油金芒草羽穗
                  ctx.fillStyle = k === 1 ? '#f8eed4' : '#f2dfba';
                  ctx.beginPath();
                  ctx.ellipse(tx, hy + 1.5, 2.4, 6.2, sway * 0.06, 0, Math.PI * 2);
                  ctx.fill();
                }
              } else if (ap.kind === 'mushrooms') {
                // 3 朵可爱秋日手绘小蘑菇（暖棕与红伞白点）
                ctx.fillStyle = 'rgba(58, 48, 36, 0.22)';
                ctx.beginPath();
                ctx.ellipse(0, 1.5, 9, 2.8, 0, 0, Math.PI * 2);
                ctx.fill();
                const ms = [[-4.5, 0, 0.85, '#c86a42'], [0.5, -1, 1.15, '#d65844'], [5.0, 0.5, 0.75, '#d89248']];
                for (let m = 0; m < ms.length; m++) {
                  const [mx, my, msSc, capCol] = ms[m];
                  ctx.fillStyle = '#f8f0dc';
                  ctx.fillRect(mx - 1.3 * msSc, my - 5.5 * msSc, 2.6 * msSc, 6.2 * msSc);
                  ctx.fillStyle = capCol;
                  ctx.beginPath();
                  ctx.arc(mx, my - 5.2 * msSc, 4.4 * msSc, Math.PI, 0);
                  ctx.closePath();
                  ctx.fill();
                  if (m === 1) {
                    ctx.fillStyle = '#fff9ea';
                    ctx.beginPath();
                    ctx.arc(mx - 1.8, my - 7.4, 0.9, 0, Math.PI * 2);
                    ctx.arc(mx + 1.4, my - 7.0, 0.85, 0, Math.PI * 2);
                    ctx.fill();
                  }
                }
              } else {
                // 田野散落小南瓜与卷曲瓜藤
                ctx.fillStyle = 'rgba(58, 48, 34, 0.24)';
                ctx.beginPath();
                ctx.ellipse(0, 2, 10, 3.2, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = '#688446';
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.moveTo(-8, 1); ctx.quadraticCurveTo(-2, -4, 8, 1);
                ctx.stroke();
                ctx.fillStyle = '#e48236';
                ctx.strokeStyle = 'rgba(116, 58, 24, 0.50)';
                ctx.lineWidth = 0.85;
                ctx.beginPath();
                ctx.ellipse(-2.5, -2.5, 5.4, 4.2, 0, 0, Math.PI * 2);
                ctx.fill(); ctx.stroke();
                ctx.fillStyle = '#f0a844';
                ctx.beginPath();
                ctx.ellipse(4.5, -1.5, 3.8, 3.0, 0, 0, Math.PI * 2);
                ctx.fill(); ctx.stroke();
              }
              ctx.restore();
            },
          });
        }
      }

      // 4) v1.8.2 春季蒲公英湿土播出的新野花丛
      for (let i = 0; i < this.sproutedFlowers.length; i++) {
        const sf = this.sproutedFlowers[i];
        if (sf.grow <= 0.04) continue;
        queue.push({
          anchorY: sf.y,
          tie: 13,
          draw: () => {
            const sc = sf.scale * sf.grow;
            const sway = Math.sin(t * 2.5 + sf.phase) * 1.9 + windSway * 0.65;
            ctx.save();
            ctx.translate(sf.x, sf.y);
            ctx.scale(sc, sc);
            ctx.fillStyle = 'rgba(84, 152, 68, 0.76)';
            ctx.beginPath();
            ctx.ellipse(-3, 0, 6.2, 2.6, -0.22, 0, Math.PI * 2);
            ctx.ellipse(3.6, 0.5, 5.8, 2.4, 0.22, 0, Math.PI * 2);
            ctx.fill();
            const buds = [[-5.5, -10], [0, -15], [5.8, -9.5], [-2.2, -7.2], [2.4, -8.0]];
            for (let k = 0; k < buds.length; k++) {
              const [ox, hy] = buds[k];
              const tx = ox + sway * 0.72;
              ctx.strokeStyle = '#569c4e';
              ctx.lineWidth = 1.25;
              ctx.beginPath();
              ctx.moveTo(ox * 0.4, 1);
              ctx.quadraticCurveTo(ox * 0.65, hy * 0.55, tx, hy);
              ctx.stroke();
              ctx.fillStyle = k % 2 === 0 ? sf.pal[0] : sf.pal[1];
              for (let p = 0; p < 5; p++) {
                const ang = (p / 5) * Math.PI * 2 + sf.phase;
                ctx.beginPath();
                ctx.arc(tx + Math.cos(ang) * 2.4, hy + Math.sin(ang) * 2.1, 1.8, 0, Math.PI * 2);
                ctx.fill();
              }
              ctx.fillStyle = sf.pal[2];
              ctx.beginPath();
              ctx.arc(tx, hy, 1.5, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          },
        });
      }

      // 5) v1.8.2 农舍木篱笆旁的手绘木质小蜂箱与金色蜂蜜罐
      if (this.beehive.progress > 0.04) {
        const hv = this.beehive;
        queue.push({
          anchorY: hv.y,
          tie: 14,
          draw: () => {
            const p = hv.progress;
            const c1 = 1.45, c3 = c1 + 1;
            const popY = 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
            ctx.save();
            ctx.translate(hv.x, hv.y);
            ctx.scale(lerp(0.72, 1.0, p), clamp(popY, 0.08, 1.1));
            ctx.rotate(hv.shake);

            // 贴地柔影
            ctx.fillStyle = 'rgba(42, 74, 50, 0.26)';
            ctx.beginPath();
            ctx.ellipse(1, 2, 13, 3.8, 0, 0, Math.PI * 2);
            ctx.fill();

            // 四条矮木支架腿
            ctx.strokeStyle = '#6c492c';
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.moveTo(-7, -5); ctx.lineTo(-8, 1.5);
            ctx.moveTo(7, -5);  ctx.lineTo(8, 1.5);
            ctx.stroke();

            // 暖奶油木质双层蜂箱体
            const bg = ctx.createLinearGradient(-10, -21, 10, -4);
            bg.addColorStop(0, '#f7e5b6');
            bg.addColorStop(0.6, '#e4c47e');
            bg.addColorStop(1, '#c49b56');
            ctx.fillStyle = bg;
            ctx.strokeStyle = 'rgba(84, 58, 36, 0.56)';
            ctx.lineWidth = 0.95;
            ctx.fillRect(-9.5, -20, 19, 15.5);
            ctx.strokeRect(-9.5, -20, 19, 15.5);
            ctx.beginPath();
            ctx.moveTo(-9.5, -12.5); ctx.lineTo(9.5, -12.5);
            ctx.stroke();

            // 小拱门蜂口
            ctx.fillStyle = '#4e3522';
            ctx.beginPath();
            ctx.arc(0, -6.5, 2.4, Math.PI, 0);
            ctx.lineTo(2.4, -4.5);
            ctx.lineTo(-2.4, -4.5);
            ctx.closePath();
            ctx.fill();

            // 温润瓦青人字小斜顶
            ctx.fillStyle = '#6e948c';
            ctx.beginPath();
            ctx.moveTo(-12.5, -19.5);
            ctx.lineTo(0, -27.5);
            ctx.lineTo(12.5, -19.5);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // 蜂箱右侧排开已酿好的金色蜂蜜小罐（1~3 罐）
            for (let j = 0; j < hv.honeyJars; j++) {
              const jx = 13.5 + j * 5.8;
              const jy = -1.5;
              ctx.fillStyle = '#f6b83c';
              ctx.strokeStyle = 'rgba(114, 70, 26, 0.52)';
              ctx.lineWidth = 0.75;
              ctx.beginPath();
              ctx.ellipse(jx, jy, 2.7, 3.3, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
              ctx.fillStyle = '#fff5dc';
              ctx.fillRect(jx - 2.0, jy - 4.0, 4.0, 1.6);
            }
            ctx.restore();
          },
        });
      }

      // 6) v1.8.2 雷雨荧光蘑菇环（Fairy Ring）
      for (let i = 0; i < this.fairyRings.length; i++) {
        const fr = this.fairyRings[i];
        if (fr.grow <= 0.04) continue;
        queue.push({
          anchorY: fr.y,
          tie: 13,
          draw: () => {
            const sc = fr.grow;
            const glowK = clamp(sim.nightFactor * 1.1 + sim.duskFactor * 0.45, 0, 1);
            ctx.save();
            ctx.translate(fr.x, fr.y);
            // 极淡深翠草环底纹
            ctx.strokeStyle = 'rgba(46, 98, 68, 0.24)';
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            ctx.ellipse(0, 0, 20 * sc, 6.8 * sc, 0, 0, Math.PI * 2);
            ctx.stroke();

            for (let c = 0; c < fr.caps.length; c++) {
              const cp = fr.caps[c];
              const cx = cp.ox * sc;
              const cy = cp.oy * sc;
              const ch = cp.h * sc;
              const cr = cp.r * sc;
              ctx.fillStyle = glowK > 0.3 ? '#d8fff0' : '#f2f7ec';
              ctx.fillRect(cx - 0.9, cy - ch, 1.8, ch + 0.5);
              ctx.fillStyle = glowK > 0.3 ? '#7cf2c8' : '#b2dfd0';
              ctx.strokeStyle = 'rgba(52, 102, 86, 0.42)';
              ctx.lineWidth = 0.65;
              ctx.beginPath();
              ctx.arc(cx, cy - ch, cr, Math.PI, 0);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
            }
            ctx.restore();
          },
        });
      }

      // 7) v1.8.2 秋季划风聚拢的蓬松红金落叶堆
      if (sw.autumn > 0.08) {
        const aVis = smoothstep(0.08, 0.35, sw.autumn);
        const pileCols = ['#c85436', '#e27f38', '#f0b646', '#a8442c', '#d86c3a'];
        for (let i = 0; i < this.leafPiles.length; i++) {
          const lp = this.leafPiles[i];
          queue.push({
            anchorY: lp.y,
            tie: 14,
            draw: () => {
              const sc = lerp(0.55, 1.15, lp.size);
              ctx.save();
              ctx.globalAlpha = aVis;
              ctx.translate(lp.x, lp.y);
              ctx.scale(sc, sc);
              ctx.fillStyle = 'rgba(56, 42, 26, 0.24)';
              ctx.beginPath();
              ctx.ellipse(1, 2.2, 22, 6.2, 0, 0, Math.PI * 2);
              ctx.fill();

              // 3 层交错蓬松手绘红金落叶簇
              const dabs = [
                [-12, -2, 8, 4.5, 0], [11, -1.5, 8.5, 4.5, 1], [0, -3.5, 11, 5.8, 2],
                [-6, -7, 8, 4.8, 3],  [6, -6.5, 7.8, 4.6, 4],   [0, -10, 7.2, 4.5, 1],
              ];
              for (let d = 0; d < dabs.length; d++) {
                const [ox, oy, rx, ry, ci] = dabs[d];
                ctx.fillStyle = pileCols[ci];
                ctx.strokeStyle = 'rgba(92, 42, 24, 0.34)';
                ctx.lineWidth = 0.7;
                ctx.beginPath();
                ctx.ellipse(ox, oy, rx, ry, (d % 2 === 0 ? -0.15 : 0.15), 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
              }
              ctx.restore();
            },
          });
        }
      }

      // 8) v1.9.0 冬 · 暖窗冰灯夜：各大建筑门前的手绘透明冰壳小蜡烛灯！
      const iceLts = this.getActiveWinterIceLanterns();
      for (let i = 0; i < iceLts.length; i++) {
        const il = iceLts[i];
        queue.push({
          anchorY: il.y,
          tie: 17,
          draw: () => {
            const pulse = this.winterLanternPulse[il.id] || 0;
            const flick = 0.90 + 0.10 * Math.sin(t * 9.5 + i * 2.1);
            ctx.save();
            ctx.globalAlpha = il.vis;
            ctx.translate(il.x, il.y);

            ctx.fillStyle = 'rgba(92, 132, 174, 0.28)';
            ctx.beginPath();
            ctx.ellipse(0, 1.5, 6.2, 2.2, 0, 0, Math.PI * 2);
            ctx.fill();

            const ig = ctx.createLinearGradient(-4.5, -10, 4.5, 1);
            ig.addColorStop(0.0, 'rgba(232, 248, 255, 0.88)');
            ig.addColorStop(0.55, 'rgba(182, 224, 248, 0.78)');
            ig.addColorStop(1.0, 'rgba(136, 188, 226, 0.82)');
            ctx.fillStyle = ig;
            ctx.strokeStyle = 'rgba(116, 162, 198, 0.56)';
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.moveTo(-4.6, 1);
            ctx.lineTo(-4.2, -6.5);
            ctx.quadraticCurveTo(0, -11.5, 4.2, -6.5);
            ctx.lineTo(4.6, 1);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#fff2b0';
            ctx.beginPath();
            ctx.ellipse(0, -3.5, (1.8 + pulse * 0.8) * flick, (2.7 + pulse * 1.1) * flick, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffae48';
            ctx.beginPath();
            ctx.arc(0, -2.5, 1.2 * flick, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          },
        });
      }

      // 9) v1.9.0 夏 · 港湾夜集串灯立柱与垂索（白昼退隐，盛夏黄昏星夜优雅浮现！）
      const harborA = this.getSummerHarborLightsAlpha();
      if (harborA > 0.04) {
        const lm = sim.config.landmarks;
        const pierX = lm.pierX - 50;
        const pierTopY = sim.getBaseSeaY() - 35;
        const postX = 728;
        const postGndY = sim.getPathY(postX) + 4;
        const postTopY = postGndY - 36;
        queue.push({
          anchorY: postGndY,
          tie: 15,
          draw: () => {
            ctx.save();
            ctx.globalAlpha = harborA;
            ctx.strokeStyle = '#6c492e';
            ctx.lineWidth = 2.6;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(postX, postGndY);
            ctx.lineTo(postX, postTopY);
            ctx.stroke();

            const endX = this.village && this.village.buildProgress.bakery >= 0.92 ? lm.bakeryX - 30 : 855;
            const endY = this.village && this.village.buildProgress.bakery >= 0.92 ? sim.getGroundY(lm.bakeryX) - 24 : sim.getGroundY(855) - 24;
            ctx.strokeStyle = 'rgba(72, 56, 46, 0.58)';
            ctx.lineWidth = 1.0;
            ctx.beginPath();
            ctx.moveTo(pierX, pierTopY);
            ctx.quadraticCurveTo((pierX + postX) * 0.5, (pierTopY + postTopY) * 0.5 + 16, postX, postTopY);
            ctx.quadraticCurveTo((postX + endX) * 0.5, (postTopY + endY) * 0.5 + 15, endX, endY);
            ctx.stroke();
            ctx.restore();
          },
        });
      }
    }

    /** v1.8.1 Stage 3C 空中微生态：春蝶与飞舞蒲公英伞种 / 夏蜻蜓 / 秋风卷起的旋舞落叶 / 冬日自然轻雪 */
    renderSeasonalAirWildlife(ctx) {
      const sim = this.sim;
      const sw = sim.getSeasonWeights();

      // 1) 春季飘浮蒲公英绒伞 + 彩蝶群
      if (this.dandelionSeeds.length > 0) {
        ctx.save();
        for (let i = 0; i < this.dandelionSeeds.length; i++) {
          const ds = this.dandelionSeeds[i];
          const a = clamp(Math.min(ds.life, ds.maxLife - ds.life) * 1.4, 0, 1) * 0.90;
          ctx.globalAlpha = a;
          ctx.strokeStyle = '#fffdf6';
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.moveTo(ds.x, ds.y); ctx.lineTo(ds.x - 1, ds.y + 4.8);
          ctx.moveTo(ds.x - 2.6, ds.y - 1.2); ctx.lineTo(ds.x, ds.y); ctx.lineTo(ds.x + 2.6, ds.y - 1.2);
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(ds.x, ds.y - 0.8, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (sw.spring > 0.15 && sim.nightFactor < 0.55 && sim.rainAudioLevel < 0.35) {
        const bfVis = clamp(sw.spring * (1 - sim.nightFactor * 1.6), 0, 1);
        if (bfVis > 0.05) {
          ctx.save();
          for (let i = 0; i < this.butterflies.length; i++) {
            const bf = this.butterflies[i];
            const flap = Math.abs(Math.sin(bf.wingPhase));
            const dir = bf.vx >= 0 ? 1 : -1;
            ctx.save();
            ctx.globalAlpha = bfVis * 0.92;
            ctx.translate(bf.x, bf.y);
            ctx.scale(bf.scale * dir, bf.scale);
            ctx.fillStyle = bf.color;
            ctx.strokeStyle = 'rgba(78, 62, 52, 0.32)';
            ctx.lineWidth = 0.6;
            const wingW = 2.0 + flap * 4.4;
            ctx.beginPath();
            ctx.ellipse(-wingW * 0.45, -1.6, wingW * 0.55, 2.8, -0.35, 0, Math.PI * 2);
            ctx.ellipse(wingW * 0.45, -1.6, wingW * 0.55, 2.8, 0.35, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#5a4638';
            ctx.fillRect(-0.5, -2.2, 1.0, 4.4);
            ctx.restore();
          }
          ctx.restore();
        }
      }

      // 2) 夏季低空振翅蜻蜓
      if (sw.summer > 0.15 && sim.nightFactor < 0.52 && sim.rainAudioLevel < 0.40) {
        const dfVis = clamp(sw.summer * (1 - sim.nightFactor * 1.7), 0, 1);
        if (dfVis > 0.05) {
          ctx.save();
          for (let i = 0; i < this.dragonflies.length; i++) {
            const df = this.dragonflies[i];
            const buzz = Math.sin(df.wingPhase) * 2.2;
            ctx.save();
            ctx.globalAlpha = dfVis * 0.88;
            ctx.translate(df.x, df.y);
            ctx.scale(df.facing, 1);
            // 纤细透明双薄翼
            ctx.fillStyle = 'rgba(240, 252, 255, 0.65)';
            ctx.beginPath();
            ctx.ellipse(0.5, -2.5 - buzz * 0.4, 5.2, 1.4, -0.25, 0, Math.PI * 2);
            ctx.ellipse(-1.2, -2.0 + buzz * 0.4, 4.6, 1.2, -0.45, 0, Math.PI * 2);
            ctx.fill();
            // 细长彩尾身躯
            ctx.strokeStyle = df.bodyColor;
            ctx.lineWidth = 1.6;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(-6.5, 0.5);
            ctx.lineTo(3.8, -0.4);
            ctx.stroke();
            ctx.restore();
          }
          ctx.restore();
        }
      }

      // 3) 秋季被风卷入空中旋舞的地面落叶
      if (sw.autumn > 0.08) {
        ctx.save();
        for (let i = 0; i < this.fallenLeaves.length; i++) {
          const lf = this.fallenLeaves[i];
          if (!lf.airborne) continue;
          ctx.save();
          ctx.globalAlpha = clamp(sw.autumn * 0.94, 0, 0.95);
          ctx.translate(lf.x, lf.y);
          ctx.rotate(lf.rot);
          ctx.fillStyle = lf.color;
          ctx.beginPath();
          ctx.moveTo(-lf.size, 0);
          ctx.quadraticCurveTo(0, -lf.size * 0.72, lf.size, 0);
          ctx.quadraticCurveTo(0, lf.size * 0.72, -lf.size, 0);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }

      // 4) 冬季温柔飘洒的自然轻雪花
      if (this.winterFlurries.length > 0) {
        ctx.save();
        for (let i = 0; i < this.winterFlurries.length; i++) {
          const fl = this.winterFlurries[i];
          const a = clamp(Math.sin((fl.life / fl.maxLife) * Math.PI) * 0.82, 0, 0.85);
          ctx.fillStyle = `rgba(255, 255, 255, ${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(fl.x, fl.y, fl.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 5) v1.8.2 春日采蜜小蜜蜂
      if (this.beehive.progress > 0.55 && sim.nightFactor < 0.48 && sim.rainAudioLevel < 0.30 && sim.temperature > 0.36) {
        ctx.save();
        for (let i = 0; i < this.bees.length; i++) {
          const b = this.bees[i];
          const buzz = Math.sin(b.wingPhase) * 1.4;
          const dir = b.vx >= 0 ? 1 : -1;
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.scale(dir, 1);
          // 轻透小翅
          ctx.fillStyle = 'rgba(250, 254, 255, 0.80)';
          ctx.beginPath();
          ctx.ellipse(-0.4, -2.4 - buzz * 0.3, 2.2, 1.3, -0.35, 0, Math.PI * 2);
          ctx.fill();
          // 鹅黄黑纹圆滚滚小身子
          ctx.fillStyle = '#f5c23c';
          ctx.beginPath();
          ctx.ellipse(0, 0, 2.6, 1.8, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#3c2c20';
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.moveTo(-0.5, -1.6); ctx.lineTo(-0.5, 1.6);
          ctx.moveTo(0.8, -1.5);  ctx.lineTo(0.8, 1.5);
          ctx.stroke();
          if (b.carryingPollen) {
            ctx.fillStyle = '#ffe878';
            ctx.beginPath();
            ctx.arc(-0.5, 1.9, 1.0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
        ctx.restore();
      }

      // 6) v1.8.2 夏日潮池烈日蒸发细雾
      if (this.saltVapors.length > 0) {
        ctx.save();
        for (let i = 0; i < this.saltVapors.length; i++) {
          const sv = this.saltVapors[i];
          const a = Math.sin((sv.life / sv.maxLife) * Math.PI) * 0.34;
          ctx.fillStyle = `rgba(255, 253, 246, ${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sv.x, sv.y, sv.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 7) v1.8.2 秋高气爽手绘水彩风筝（含优雅弧线风筝线、蝴蝶结飘尾与触云静电微弧！）
      if (this.kite && this.kite.holder) {
        const kt = this.kite;
        const h = kt.holder;
        const handX = h.x + h.facing * 5;
        const handY = h.y - 20;
        const midX = (handX + kt.x) * 0.5 - (kt.x >= handX ? 12 : -12);
        const midY = (handY + kt.y) * 0.5 + 22;

        ctx.save();
        // 纤细手绘棉风筝线
        ctx.strokeStyle = kt.zapTimer > 0 ? 'rgba(186, 244, 255, 0.92)' : 'rgba(248, 244, 232, 0.72)';
        ctx.lineWidth = kt.zapTimer > 0 ? 1.8 : 1.0;
        ctx.beginPath();
        ctx.moveTo(handX, handY);
        ctx.quadraticCurveTo(midX, midY, kt.x, kt.y + 4);
        ctx.stroke();

        // 若风筝调皮飞进雷云 -> 沿风筝线闪出一缕晶亮青白静电弧！
        if (kt.zapTimer > 0) {
          ctx.strokeStyle = `rgba(220, 252, 255, ${(kt.zapTimer * 0.95).toFixed(3)})`;
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          for (let s = 0; s <= 7; s++) {
            const u = s / 7;
            const mu = 1 - u;
            const px = mu * mu * handX + 2 * mu * u * midX + u * u * kt.x + (s > 0 && s < 7 ? (Math.random() - 0.5) * 9 : 0);
            const py = mu * mu * handY + 2 * mu * u * midY + u * u * (kt.y + 4) + (s > 0 && s < 7 ? (Math.random() - 0.5) * 9 : 0);
            if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }

        // 随风翻飞的彩纸蝴蝶结风筝长尾
        ctx.save();
        ctx.translate(kt.x, kt.y);
        ctx.rotate(kt.tilt);

        const tailDir = sim.wind >= 0 ? 1 : -1;
        ctx.strokeStyle = 'rgba(246, 236, 214, 0.85)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(0, 12);
        const t1x = tailDir * 10 + Math.sin(sim.time * 7 + kt.seed) * 4;
        const t2x = tailDir * 22 + Math.cos(sim.time * 6.5 + kt.seed) * 5;
        ctx.quadraticCurveTo(t1x, 26, t2x, 42);
        ctx.stroke();

        const bowCols = ['#e66c50', '#f6ca54', '#6eb4c4'];
        for (let b = 0; b < 3; b++) {
          const bf = (b + 1) / 3.4;
          const bx = lerp(0, t2x, bf);
          const by = lerp(12, 42, bf);
          ctx.fillStyle = bowCols[b];
          ctx.beginPath();
          ctx.moveTo(bx - 3.5, by - 1.8); ctx.lineTo(bx + 3.5, by + 1.8);
          ctx.lineTo(bx + 3.5, by - 1.8); ctx.lineTo(bx - 3.5, by + 1.8);
          ctx.closePath();
          ctx.fill();
        }

        // 四色手绘菱形水彩风筝主体
        const panels = [
          [[0, -14], [10, -2], [0, -2], '#e46c4e'],
          [[0, -14], [-10, -2], [0, -2], '#f8d062'],
          [[0, 12],  [10, -2], [0, -2], '#fff7e2'],
          [[0, 12],  [-10, -2], [0, -2], '#e46c4e'],
        ];
        for (let p = 0; p < panels.length; p++) {
          const [p0, p1, p2, col] = panels[p];
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]);
          ctx.closePath();
          ctx.fill();
        }
        ctx.strokeStyle = 'rgba(92, 62, 42, 0.56)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(0, -14); ctx.lineTo(10, -2); ctx.lineTo(0, 12); ctx.lineTo(-10, -2); ctx.closePath();
        ctx.moveTo(0, -14); ctx.lineTo(0, 12);
        ctx.moveTo(-10, -2); ctx.lineTo(10, -2);
        ctx.stroke();

        ctx.restore();
        ctx.restore();
      }

      // 8) v1.8.2 冬日雪仗抛飞雪球与蓬松炸雪粒子
      if (this.snowballs.length > 0 || this.snowballPoofs.length > 0) {
        ctx.save();
        for (let i = 0; i < this.snowballs.length; i++) {
          const sb = this.snowballs[i];
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = 'rgba(132, 166, 198, 0.55)';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.arc(sb.x, sb.y, 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        for (let i = 0; i < this.snowballPoofs.length; i++) {
          const pf = this.snowballPoofs[i];
          const a = clamp(pf.life / pf.maxLife, 0, 1) * 0.92;
          ctx.fillStyle = `rgba(250, 253, 255, ${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(pf.x, pf.y, pf.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 8b) v1.9.2 划风抖落的晶莹晨露水珠星芒 + 朝阳蒸发细白晨汽
      if (this.dewVapors.length > 0) {
        ctx.save();
        for (let i = 0; i < this.dewVapors.length; i++) {
          const dv = this.dewVapors[i];
          const a = Math.sin((dv.life / dv.maxLife) * Math.PI) * 0.26;
          ctx.fillStyle = `rgba(255, 252, 244, ${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(dv.x, dv.y, dv.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      if (this.dewSparks.length > 0) {
        ctx.save();
        for (let i = 0; i < this.dewSparks.length; i++) {
          const sp = this.dewSparks[i];
          const a = clamp(sp.life / sp.maxLife, 0, 1) * 0.94;
          ctx.fillStyle = sp.frost
            ? `rgba(218, 246, 255, ${a.toFixed(3)})`
            : `rgba(255, 252, 232, ${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 9) 通用四季草坡轻盈互动微光粒子
      if (this.meadowMotes.length > 0) {
        ctx.save();
        for (let i = 0; i < this.meadowMotes.length; i++) {
          const m = this.meadowMotes[i];
          const a = clamp(m.life / m.maxLife, 0, 1) * 0.90;
          ctx.globalAlpha = a;
          ctx.fillStyle = m.color;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.SeasonalEcosystem = SeasonalEcosystem;
})(window);
