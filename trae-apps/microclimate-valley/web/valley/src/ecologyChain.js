// ecologyChain.js — v0.7 气象奇观与二级生态链（活态山溪水位 / 雨后双彩虹与稀有野花 / 灯塔引航商船 / 风车-烘焙坊面粉循环）
(function (global) {
  'use strict';

  const Art = global.WeatherValley.ArtKit;
  const { clamp, lerp, smoothstep, hash1 } = Art;

  class EcologyChain {
    constructor(sim, villageLife) {
      this.sim = sim;
      this.village = villageLife;
      this.alpine = null;
      this.w = sim.w;
      this.h = sim.h;

      // 1) 活态山溪水文状态（受降雨、融雪、日照蒸发共同驱动，反哺两岸麦田）
      this.creekLevel = 0.62;      // 0.14(浅溪露石) .. 1.0(丰沛涨水)
      this.creekPhase = 0;         // 积分推进水流动画相位
      this.creekSparks = [];       // 丰水期桥洞与河口的灵动水花微光

      // 2) 雨后双彩虹奇观 + 稀有水彩野花
      this.recentRain = 0;         // 近期山谷降雨湿度记忆 [0..1]
      this.rainbowAlpha = 0;       // 双彩虹可见度 [0..1]
      this.rainbowCenterX = 1480;
      this.rainbowAwarded = false; // 单次彩虹期间只奖励一次，避免刷分
      this.rareFlowers = [];       // 雨后彩虹下绽放的稀有山谷花卉（最多 20 株）
      this._rareBloomTimer = 0;
      // v1.9.2 太阳雨贴地漂移低空微虹与七彩棱光微粒
      this.sunshowerArcs = [];
      this.prismMotes = [];
      this._prismTapCooldown = 0;

      // 3) 灯塔引航 × 来访商船靠港贸易链
      this.ship = null;
      this.shipCooldown = 10.0;    // 开局 10 秒后第一艘商船缓缓驶入海湾
      this.tradeCount = 0;
      this.shipSprite = this.bakeMerchantShipSprite();

      // 4) 风车磨坊 ↔ 烘焙小屋生产链
      this.windmillGrain = 0;      // 刚送入风车待研磨的麦捆数
      this.millProgress = 0;       // 研磨进度（受风速驱动）
      this.flourSacks = 1;         // 风车门口堆放的面粉袋数（0..3，开局自带 1 袋便于体验）
      this.flourPuffs = [];        // 风车高速磨面时从阁楼窗飘出的面粉白雾
      this.bakeryOvenTimer = 0;    // 烘焙屋烤面包持续时间（暖窗高亮 + 暖香炊烟）
      this.bakerySmoke = [];       // 烘焙屋烟囱飘出的暖香白烟
      this._bakerySmokeTimer = 0;

      this.reset();
    }

    setAlpine(alpine) {
      this.alpine = alpine;
    }

    reset() {
      this.creekLevel = 0.62;
      this.creekPhase = 0;
      this.creekSparks = [];

      this.recentRain = 0;
      this.rainbowAlpha = 0;
      this.rainbowAwarded = false;
      this.rareFlowers = [];
      this._rareBloomTimer = 0;
      this.sunshowerArcs = [];
      this.prismMotes = [];
      this._prismTapCooldown = 0;

      this.ship = null;
      this.shipCooldown = 9.0;
      this.tradeCount = 0;

      this.windmillGrain = 1;
      this.millProgress = 0.3;
      this.flourSacks = 1;
      this.flourPuffs = [];
      this.bakeryOvenTimer = 0;
      this.bakerySmoke = [];
      this._bakerySmokeTimer = 0;
    }

    /** 农夫送麦到风车时调用 */
    deliverWheatToWindmill() {
      this.windmillGrain = Math.min(4, this.windmillGrain + 1);
      const wx = this.sim.config.landmarks.windmillX;
      const wy = this.sim.getGroundY(wx) - 24;
      this.spawnFlourPuff(wx, wy, 4);
    }

    /** 面包师从风车取走一袋面粉时调用 */
    takeFlourSack() {
      if (this.flourSacks <= 0) return false;
      this.flourSacks--;
      return true;
    }

    /** 面包师将面粉送回烘焙屋后触发烤炉暖香与繁荣奖励 */
    deliverFlourToBakery() {
      this.bakeryOvenTimer = 14.0;
      const bx = this.sim.config.landmarks.bakeryX;
      const by = this.sim.getGroundY(bx) - 34;
      if (this.village) {
        this.village.addProsperity(2.0, bx, by, 'heart');
      }
      if (this.sim.audio) this.sim.audio.playWishChime();
    }

    /** 供灯塔渲染器查询：若商船正在进港/遇风暴等待，返回锁定目标点 */
    getLighthouseLockTarget() {
      if (!this.ship) return null;
      if (this.ship.state === 'approach' || this.ship.state === 'waiting' || this.ship.state === 'docked') {
        return { x: this.ship.x, y: this.ship.y - 24 };
      }
      return null;
    }

    /** 供村民查询：商船是否正在码头靠岸等待卸货迎接 */
    isShipDocked() {
      return !!(this.ship && this.ship.state === 'docked');
    }

    /** v1.9.2 悬停与轻点检测：轻点太阳雨贴地低空微虹 -> 水晶竖琴微光 + 立刻催开稀有野花！ */
    hitTestInteractive(wx, wy) {
      for (let i = 0; i < this.sunshowerArcs.length; i++) {
        const arc = this.sunshowerArcs[i];
        if (arc.alpha < 0.25) continue;
        const dx = wx - arc.x;
        const dy = wy - arc.y;
        const d = Math.hypot(dx, dy);
        if (dy <= 14 && d >= arc.r * 0.42 && d <= arc.r * 1.24) {
          return { type: 'sunshowerArc', target: arc };
        }
      }
      return null;
    }

    handleTap(wx, wy) {
      const hit = this.hitTestInteractive(wx, wy);
      if (!hit || this._prismTapCooldown > 0) return false;
      this._prismTapCooldown = 0.75;
      const arc = hit.target;
      const cols = ['#f89892', '#facc82', '#fcf096', '#98e6a6', '#8cd4f8', '#c6b0f5'];
      for (let k = 0; k < 14; k++) {
        if (this.prismMotes.length >= 48) this.prismMotes.shift();
        const ang = Math.PI * (1.1 + Math.random() * 0.8);
        const rad = arc.r * (0.72 + Math.random() * 0.30);
        this.prismMotes.push({
          x: arc.x + Math.cos(ang) * rad,
          y: arc.y + Math.sin(ang) * rad,
          vx: (Math.random() - 0.5) * 44 + this.sim.wind * 0.10,
          vy: -24 - Math.random() * 34,
          r: 1.7 + Math.random() * 1.6,
          color: cols[k % cols.length],
          life: 0.9 + Math.random() * 0.5,
          maxLife: 1.4,
        });
      }
      this.spawnRareFlower();
      if (this.village) {
        this.village.addProsperity(1.2, arc.x, arc.y - arc.r * 0.75, 'sparkle');
      }
      if (this.sim.audio && this.sim.audio.playSunshowerPrism) {
        this.sim.audio.playSunshowerPrism(arc.x);
      }
      return true;
    }

    spawnFlourPuff(x, y, count = 1) {
      for (let i = 0; i < count; i++) {
        if (this.flourPuffs.length > 36) break;
        this.flourPuffs.push({
          x: x + (Math.random() - 0.5) * 14,
          y: y + (Math.random() - 0.5) * 8,
          vx: this.sim.wind * 0.22 + (Math.random() - 0.5) * 18,
          vy: -16 - Math.random() * 14,
          r: 3.5 + Math.random() * 4.0,
          life: 1.1 + Math.random() * 0.6,
          maxLife: 1.7,
        });
      }
    }

    spawnRareFlower() {
      if (this.rareFlowers.length >= 22) return;
      // 通过 ValleySim 5 层空间规则约束 + 泊松盘拒绝采样寻找合法草地坐标（严禁压路、压摊位、压房、压石、压溪、扎堆）
      const spot = this.sim.findValidGroundSpot({
        zones: [
          [785, 920, 44, 74],
          [1035, 1380, 38, 92],
          [1410, 1875, 42, 98],
        ],
        topMargin: 28,
        bottomMargin: 24,
        roadPad: 22,
        creekPad: 30,
        itemPad: 10,
        minSpacing: 32,
        existing: this.rareFlowers,
        maxAttempts: 48,
      });
      if (!spot) return;

      const kinds = [
        { petal: '#74b8ec', center: '#fff3a8' }, // 蓝勿忘我
        { petal: '#b996e8', center: '#fff5c0' }, // 紫风铃花
        { petal: '#f7a6ba', center: '#ffe278' }, // 樱粉波斯菊
        { petal: '#ffd966', center: '#e57e3c' }, // 向阳金毛茛
      ];
      const kind = kinds[Math.floor(Math.random() * kinds.length)];
      this.rareFlowers.push({
        x: spot.x,
        y: spot.y,
        grow: 0.05,
        scale: 0.85 + Math.random() * 0.45,
        petal: kind.petal,
        center: kind.center,
        phase: Math.random() * Math.PI * 2,
      });
    }

    // ==================== 每帧生态链物理推进 ====================

    update(dt) {
      this.updateCreekHydrology(dt);
      this.updateRainbowAndBlooms(dt);
      this.updateMerchantShip(dt);
      this.updateMillAndBakery(dt);
    }

    /** 1. 活态山溪水位联动（降雨/融雪涨水 -> 润泽两岸农田；高温久旱 -> 浅溪露卵石） */
    updateCreekHydrology(dt) {
      const sim = this.sim;

      // 统计落到陆地上的雨滴与融雪水量
      let landRainCount = 0;
      for (let i = 0; i < sim.raindrops.length; i++) {
        if (sim.raindrops[i].x > 720) landRainCount++;
      }
      let meltingSnow = 0;
      if (sim.temperature > 0.40) {
        for (let i = 0; i < sim.wheat.length; i++) {
          if (sim.wheat[i].snow > 0.05) meltingSnow++;
        }
        for (let i = 0; i < sim.trees.length; i++) {
          if (sim.trees[i].snow > 0.05) meltingSnow += 2;
        }
      }

      const rainInflow = Math.min(1, landRainCount / 55) * 0.14;
      const snowMeltInflow = Math.min(1, meltingSnow / 28) * 0.09;
      // 宏观地形水循环闭环：东侧雪峰地形雨与融雪蓄满高山天池后，顺飞瀑源源不断注入下游山谷溪流！
      const springSurgeBoost = this.alpine ? this.alpine.springSurge : 0;
      const alpineWatershedInflow = this.alpine
        ? Math.max(0, this.alpine.watershedFlow - 0.35) * 0.085 + springSurgeBoost * 0.14
        : 0;
      const evapOutflow = (0.008 + smoothstep(0.55, 0.92, sim.temperature) * 0.032) * (landRainCount < 4 ? 1 : 0.25);

      this.creekLevel = clamp(this.creekLevel + (rainInflow + snowMeltInflow + alpineWatershedInflow - evapOutflow) * dt, 0.14, 1.0);

      // 积分推进河面银白水丝流动速度（丰水湍急，枯水舒缓）
      const flowSpeed = lerp(12, 46, this.creekLevel);
      this.creekPhase += flowSpeed * dt;

      // 二级生态反哺：丰沛的溪水通过地下水缓缓润泽山谷麦田，缓解旱情！
      if (this.creekLevel > 0.50 || springSurgeBoost > 0.05) {
        const seepRate = (Math.max(0, this.creekLevel - 0.50) * 0.038 + springSurgeBoost * 0.075) * dt;
        for (let i = 0; i < sim.wheat.length; i++) {
          const wh = sim.wheat[i];
          // 越靠近溪谷润泽越明显；春汛融雪大水到来时整片麦田迅速吸饱春水并加速抽穗！
          const distFactor = clamp(1.1 - Math.abs(wh.x - 1100) / 1100, 0.35, 1.0);
          wh.hydration = clamp(wh.hydration + seepRate * distFactor, 0.05, 1.0);
          if (springSurgeBoost > 0.08 && wh.snow < 0.25) {
            wh.growth = clamp(wh.growth + springSurgeBoost * 0.085 * dt, 0.18, 1.0);
          }
        }
      }

      // 丰水期桥洞与入海口跃动水光微粒
      if (this.creekLevel > 0.65 && Math.random() < dt * 7 * this.creekLevel && this.creekSparks.length < 24) {
        const lm = sim.config.landmarks;
        const atMouth = Math.random() < 0.55;
        this.creekSparks.push({
          x: atMouth ? 605 + (Math.random() - 0.5) * 34 : lm.bridgeX - 18 + (Math.random() - 0.5) * 28,
          y: atMouth ? 804 + (Math.random() - 0.5) * 16 : sim.getGroundY(lm.bridgeX) + 32 + (Math.random() - 0.5) * 10,
          vx: -18 - Math.random() * 14,
          vy: -14 - Math.random() * 16,
          r: 1.5 + Math.random() * 1.4,
          life: 0.45 + Math.random() * 0.35,
          maxLife: 0.8,
        });
      }
      for (let i = this.creekSparks.length - 1; i >= 0; i--) {
        const sp = this.creekSparks[i];
        sp.life -= dt;
        if (sp.life <= 0) {
          this.creekSparks.splice(i, 1);
          continue;
        }
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 42 * dt;
      }
    }

    /** 2. 雨后双彩虹奇观 + 稀有野花盛开 + 丰收祝福 */
    updateRainbowAndBlooms(dt) {
      const sim = this.sim;
      // 只要有雨水落下，空气水雾湿度上升
      if (sim.raindrops.length > 10) {
        this.recentRain = Math.min(1, this.recentRain + dt * 0.24);
      } else {
        this.recentRain = Math.max(0, this.recentRain - dt * 0.052);
      }

      // 太阳处于中高空暖阳状态 + 刚下过雨（或细雨太阳雨） -> 浮现柔和水彩双彩虹！
      const sunClear = !sim.isNight && sim.nightFactor < 0.25 && sim.temperature > 0.36 && sim.sun.y < 430;
      const stormHeavy = sim.rainAudioLevel > 0.68;
      const wantRainbow = this.recentRain > 0.32 && sunClear && !stormHeavy;

      const targetAlpha = wantRainbow ? clamp((this.recentRain - 0.28) * 1.5, 0, 1) : 0;
      this.rainbowAlpha += (targetAlpha - this.rainbowAlpha) * Math.min(1, dt * 1.35);

      // 彩虹弧中心自然落在太阳的另一侧山谷上空
      const desiredCenterX = clamp(1520 + (1200 - sim.sun.x) * 0.36, 1080, 2450);
      this.rainbowCenterX += (desiredCenterX - this.rainbowCenterX) * Math.min(1, dt * 1.8);

      if (this.rainbowAlpha > 0.48) {
        if (!this.rainbowAwarded) {
          this.rainbowAwarded = true;
          if (sim.audio) sim.audio.playRainbowChord();
          if (this.village) {
            this.village.addProsperity(2.2, this.rainbowCenterX, 540, 'heart');
            // 村民抬头惊叹欢呼
            for (let i = 0; i < this.village.villagers.length; i++) {
              const v = this.village.villagers[i];
              if (v.state === 'idle' || v.state === 'walk') {
                v.state = 'cheer';
                v.stateTimer = 1.6;
                v.wish = { type: 'heart', timer: 2.2, maxTimer: 2.2 };
              }
            }
          }
        }

        // 彩虹祝福：草坡陆续绽放稀有水彩野花，麦田加速抽穗
        this._rareBloomTimer -= dt;
        if (this._rareBloomTimer <= 0) {
          this._rareBloomTimer = 1.1;
          this.spawnRareFlower();
        }
        for (let i = 0; i < sim.wheat.length; i++) {
          if (sim.wheat[i].snow < 0.2) {
            sim.wheat[i].growth = Math.min(1.0, sim.wheat[i].growth + 0.035 * dt);
          }
        }
      } else if (this.rainbowAlpha < 0.08) {
        this.rainbowAwarded = false;
      }

      for (let i = 0; i < this.rareFlowers.length; i++) {
        this.rareFlowers[i].grow = Math.min(1, this.rareFlowers[i].grow + dt * 1.2);
      }

      // v1.9.2 太阳雨贴地低空微虹追踪（随降雨云实时漂移在阳光折射侧！）
      this._prismTapCooldown = Math.max(0, this._prismTapCooldown - dt);
      const sf = sim.sunshowerFactor || 0;
      const activeIds = new Set();
      if (sf > 0.10) {
        for (let i = 0; i < sim.clouds.length; i++) {
          const c = sim.clouds[i];
          if (!c.rainOutput || c.rainOutput < 0.04 || c.x < 620 || c.x > 3350) continue;
          activeIds.add(c.id);
          const oppDir = c.x >= sim.sun.x ? 1 : -1;
          const targetX = clamp(c.x + oppDir * 44, 710, 3180);
          const targetY = sim.getGroundY(targetX) + 22;
          const targetR = clamp(c.radius * 1.32, 74, 118);

          let arc = this.sunshowerArcs.find((a) => a.cloudId === c.id);
          if (!arc && this.sunshowerArcs.length < 3) {
            arc = { cloudId: c.id, x: targetX, y: targetY, r: targetR, alpha: 0, phase: Math.random() * Math.PI * 2 };
            this.sunshowerArcs.push(arc);
          }
          if (arc) {
            arc.x += (targetX - arc.x) * Math.min(1, dt * 2.4);
            arc.y += (targetY - arc.y) * Math.min(1, dt * 2.4);
            arc.r += (targetR - arc.r) * Math.min(1, dt * 2.0);
            arc.alpha += (clamp(sf * 1.05, 0, 1) - arc.alpha) * Math.min(1, dt * 2.2);
          }
        }
      }
      for (let i = this.sunshowerArcs.length - 1; i >= 0; i--) {
        const arc = this.sunshowerArcs[i];
        if (!activeIds.has(arc.cloudId)) {
          arc.alpha -= dt * 1.25;
          if (arc.alpha <= 0.01) this.sunshowerArcs.splice(i, 1);
        }
      }
      for (let i = this.prismMotes.length - 1; i >= 0; i--) {
        const pm = this.prismMotes[i];
        pm.life -= dt;
        if (pm.life <= 0) { this.prismMotes.splice(i, 1); continue; }
        pm.x += pm.vx * dt;
        pm.y += pm.vy * dt;
        pm.vy += 32 * dt;
      }
    }

    /** 3. 灯塔引航 × 来访商船靠港贸易链 */
    updateMerchantShip(dt) {
      const sim = this.sim;
      const seaY = sim.getSeaY();
      const hasLighthouse = !!(this.village && this.village.buildProgress.lighthouse >= 0.95);
      const stormy = sim.rainAudioLevel > 0.26 || sim.wind < -55;

      if (!this.ship) {
        // 顺西风时加速商船到来，让玩家“划空送风引商船”有直观手感
        const windBoost = sim.wind > 35 ? 1.85 : 1.0;
        this.shipCooldown -= dt * windBoost;
        if (this.shipCooldown <= 0) {
          this.ship = {
            x: -110,
            y: seaY - 4,
            vx: 44,
            state: 'approach', // 'approach' | 'waiting' | 'docked' | 'depart'
            timer: 0,
            bobPhase: Math.random() * Math.PI * 2,
            guided: false,
            cargoDelivered: false,
          };
        }
        return;
      }

      const sh = this.ship;
      sh.y = seaY - 3 + Math.sin(sh.x * 0.032 - sim.time * 2.4 + sh.bobPhase) * (2.2 + clamp(Math.abs(sim.wind) * 0.02, 0, 5));

      if (sh.state === 'approach' || sh.state === 'waiting') {
        const dockX = 508; // 紧邻木栈码头西侧，绝不撞上木桩或小帆船
        const needGuide = stormy && !hasLighthouse && sh.x > 160 && sh.x < 290;

        if (needGuide) {
          sh.state = 'waiting';
          sh.guided = false;
          sh.vx *= Math.pow(0.25, dt);
          sh.x += sh.vx * dt;
        } else {
          sh.state = 'approach';
          sh.guided = hasLighthouse && (stormy || sh.x > 120);
          const windAid = clamp(sim.wind * 0.22, -16, 42);
          const targetSpd = clamp(42 + windAid + (sh.guided ? 16 : 0), 22, 88);
          sh.vx += (targetSpd - sh.vx) * Math.min(1, dt * 2.5);
          sh.x += sh.vx * dt;

          if (sh.x >= dockX) {
            sh.x = dockX;
            sh.vx = 0;
            sh.state = 'docked';
            sh.timer = 7.5;
            sh.cargoDelivered = false;
            if (sim.audio) sim.audio.playShipHorn();
          }
        }
      } else if (sh.state === 'docked') {
        sh.timer -= dt;
        if (!sh.cargoDelivered && sh.timer < 5.0) {
          sh.cargoDelivered = true;
          this.tradeCount++;
          // 靠港贸易卸货：送来繁花种子与繁荣度！
          this.spawnRareFlower();
          this.spawnRareFlower();
          if (this.village) {
            this.village.addProsperity(2.2, sh.x + 28, sh.y - 46, 'heart');
          }
          if (this.sim.seasonal && this.sim.seasonal.exportHoneyToShip) {
            this.sim.seasonal.exportHoneyToShip(sh.x, sh.y);
          }
          // v1.9.0 秋 · 麦穗丰收祭：金秋商船靠港额外鸣笛致意并助燃广场丰收篝火！
          if (sim.getSeasonWeights && sim.getSeasonWeights().autumn > 0.35 && this.sim.seasonal) {
            this.sim.seasonal.bonfireBoost = Math.min(1.0, (this.sim.seasonal.bonfireBoost || 0) + 0.7);
            this.sim.seasonal.ritualWitnessed = true;
            if (sim.audio && sim.audio.playShipHorn) sim.audio.playShipHorn();
          }
          if (sim.audio) sim.audio.playWishChime();
        }
        if (sh.timer <= 0) {
          sh.state = 'depart';
        }
      } else if (sh.state === 'depart') {
        sh.guided = false;
        const departSpd = clamp(46 + Math.max(0, -sim.wind * 0.2), 34, 82);
        sh.vx += (-departSpd - sh.vx) * Math.min(1, dt * 2.0);
        sh.x += sh.vx * dt;
        if (sh.x < -150) {
          this.ship = null;
          this.shipCooldown = 20.0 + Math.random() * 8.0;
        }
      }
    }

    /** 4. 风车磨坊 ↔ 烘焙小屋生产链 */
    updateMillAndBakery(dt) {
      const sim = this.sim;
      const lm = sim.config.landmarks;

      // 大风驱动风车研磨谷物 -> 产出一袋袋奶油面粉！
      const windSpeed = Math.abs(sim.wind);
      const spinPower = 0.22 + clamp(windSpeed / 120, 0, 1.4);

      if (this.flourSacks < 3 && (this.windmillGrain > 0 || windSpeed > 52)) {
        const rate = this.windmillGrain > 0 ? 0.22 * spinPower : 0.06 * spinPower;
        this.millProgress += rate * dt;

        // 研磨中从风车阁楼飘出细软面粉白雾
        if (Math.random() < dt * (1.2 + spinPower * 2.2)) {
          this.spawnFlourPuff(lm.windmillX, sim.getGroundY(lm.windmillX) - 34, 1);
        }

        if (this.millProgress >= 1.0) {
          this.millProgress = 0;
          if (this.windmillGrain > 0) this.windmillGrain--;
          this.flourSacks = Math.min(3, this.flourSacks + 1);
          this.spawnFlourPuff(lm.windmillX, sim.getGroundY(lm.windmillX) - 24, 5);
        }
      }

      // 更新面粉白雾粒子
      for (let i = this.flourPuffs.length - 1; i >= 0; i--) {
        const p = this.flourPuffs[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.flourPuffs.splice(i, 1);
          continue;
        }
        p.vx += (sim.wind * 0.25 - p.vx) * Math.min(1, dt * 2.5);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.r += dt * 3.5;
      }

      // 烘焙屋烤炉运行中 -> 烟囱飘出暖香面包白汽
      if (this.bakeryOvenTimer > 0) {
        this.bakeryOvenTimer = Math.max(0, this.bakeryOvenTimer - dt);
        this._bakerySmokeTimer += dt;
        if (this._bakerySmokeTimer >= 0.26) {
          this._bakerySmokeTimer = 0;
          const bx = lm.bakeryX - 20;
          const by = sim.getGroundY(lm.bakeryX) - 54;
          if (this.bakerySmoke.length < 28) {
            this.bakerySmoke.push({
              x: bx,
              y: by,
              vx: sim.wind * 0.26 + (Math.random() - 0.5) * 6,
              vy: -22 - Math.random() * 8,
              r: 4.2 + Math.random() * 2.4,
              life: 2.2 + Math.random() * 0.6,
              maxLife: 2.8,
            });
          }
        }
      }
      for (let i = this.bakerySmoke.length - 1; i >= 0; i--) {
        const s = this.bakerySmoke[i];
        s.life -= dt;
        if (s.life <= 0) {
          this.bakerySmoke.splice(i, 1);
          continue;
        }
        s.vx += (sim.wind * 0.34 - s.vx) * Math.min(1, dt * 2.5);
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.r += dt * 3.8;
      }
    }

    // ==================== 预烘焙清透吉卜力水彩双桅商船图章 ====================

    bakeMerchantShipSprite() {
      const W = 160;
      const H = 136;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const ctx = c.getContext('2d');
      const cx = 80;
      const by = 110;
      const ink = 'rgba(72, 48, 32, 0.58)';

      // 海面柔和船影
      ctx.fillStyle = 'rgba(22, 58, 82, 0.26)';
      ctx.beginPath();
      ctx.ellipse(cx, by + 11, 50, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 船尾小木舱
      ctx.fillStyle = '#a87448';
      ctx.fillRect(cx - 42, by - 17, 22, 13);
      ctx.fillStyle = '#5e8896';
      ctx.fillRect(cx - 44, by - 20, 26, 4);
      ctx.fillStyle = '#ffe998';
      ctx.fillRect(cx - 35, by - 13, 6, 5);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 0.95;
      ctx.strokeRect(cx - 42, by - 17, 22, 13);

      // 船板上的彩色商货木箱与小酒桶
      ctx.fillStyle = '#d49a56';
      ctx.fillRect(cx - 12, by - 13, 12, 10);
      ctx.fillStyle = '#cf684c';
      ctx.fillRect(cx + 2, by - 11, 10, 8);
      ctx.fillStyle = '#68a28e';
      ctx.fillRect(cx + 14, by - 12, 9, 9);
      ctx.strokeStyle = 'rgba(78, 52, 32, 0.45)';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(cx - 12, by - 13, 12, 10);
      ctx.strokeRect(cx + 2, by - 11, 10, 8);

      // 厚实雪松木船体（暖栗木渐变 + 松石青船舷彩带）
      const hullGrad = ctx.createLinearGradient(cx - 50, by - 6, cx + 54, by + 16);
      hullGrad.addColorStop(0, '#a87148');
      hullGrad.addColorStop(0.62, '#825232');
      hullGrad.addColorStop(1, '#583620');
      ctx.fillStyle = hullGrad;
      ctx.beginPath();
      ctx.moveTo(cx - 48, by - 4);
      ctx.lineTo(cx + 46, by - 4);
      ctx.lineTo(cx + 56, by - 9);
      ctx.quadraticCurveTo(cx + 46, by + 14, cx + 22, by + 14);
      ctx.lineTo(cx - 34, by + 14);
      ctx.quadraticCurveTo(cx - 48, by + 10, cx - 48, by - 4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // 船舷松石青 + 奶油白双色饰线
      ctx.strokeStyle = '#6eb8be';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx - 45, by + 1);
      ctx.quadraticCurveTo(cx + 2, by + 5, cx + 50, by - 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 248, 226, 0.85)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx - 44, by + 4.2);
      ctx.quadraticCurveTo(cx + 2, by + 8.2, cx + 48, by + 1.2);
      ctx.stroke();

      // 双桅杆 + 斜桁船首斜桅
      ctx.strokeStyle = '#5c3d26';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 10, by - 4); ctx.lineTo(cx - 10, by - 82); // 主桅
      ctx.moveTo(cx + 22, by - 4); ctx.lineTo(cx + 22, by - 66); // 前桅
      ctx.moveTo(cx + 44, by - 6); ctx.lineTo(cx + 66, by - 18); // 船首斜桅
      ctx.stroke();

      // 主横帆（暖奶油帆布 + 太阳商徽）
      const drawSail = (x, yTop, yBot, wHalf, hasSunCrest) => {
        const sg = ctx.createLinearGradient(x - wHalf, yTop, x + wHalf, yBot);
        sg.addColorStop(0, '#fffef7');
        sg.addColorStop(0.7, '#f6ebd2');
        sg.addColorStop(1, '#dfd1b6');
        ctx.fillStyle = sg;
        ctx.strokeStyle = 'rgba(88, 66, 46, 0.48)';
        ctx.lineWidth = 1.05;
        ctx.beginPath();
        ctx.moveTo(x - wHalf, yTop);
        ctx.lineTo(x + wHalf, yTop);
        ctx.quadraticCurveTo(x + wHalf + 7, (yTop + yBot) * 0.5, x + wHalf - 2, yBot);
        ctx.lineTo(x - wHalf + 2, yBot);
        ctx.quadraticCurveTo(x - wHalf + 5, (yTop + yBot) * 0.5, x - wHalf, yTop);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        if (hasSunCrest) {
          ctx.fillStyle = 'rgba(224, 148, 56, 0.72)';
          ctx.beginPath();
          ctx.arc(x + 2, (yTop + yBot) * 0.5, 6.2, 0, Math.PI * 2);
          ctx.fill();
        }
      };

      drawSail(cx - 10, by - 74, by - 22, 16, true);
      drawSail(cx + 22, by - 58, by - 20, 12, false);

      // 三角前帆
      ctx.fillStyle = '#fffaf0';
      ctx.strokeStyle = 'rgba(88, 66, 46, 0.42)';
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(cx + 23, by - 56);
      ctx.quadraticCurveTo(cx + 46, by - 36, cx + 62, by - 16);
      ctx.lineTo(cx + 23, by - 16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 桅顶金色贸易小旗
      ctx.fillStyle = '#f0b844';
      ctx.beginPath();
      ctx.moveTo(cx - 10, by - 82);
      ctx.lineTo(cx + 8, by - 78);
      ctx.lineTo(cx - 10, by - 74);
      ctx.closePath();
      ctx.fill();

      return { canvas: c, anchorX: cx, anchorY: by };
    }

    // ==================== 分层渲染接口 ====================

    /** 在天空/远山层渲染柔和水彩双彩虹（屏幕混色 + 两端自然羽化融雾） */
    renderRainbow(ctx) {
      if (this.rainbowAlpha < 0.02) return;
      const a = this.rainbowAlpha;
      const cx = this.rainbowCenterX;
      const cy = this.sim.h * 0.84;
      const R = 520;

      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      // 主彩虹 6 道清透柔和色带
      const bands = [
        [248, 126, 118], // 珊瑚红
        [252, 178, 108], // 暖杏橘
        [252, 232, 128], // 奶油黄
        [146, 224, 152], // 嫩草绿
        [124, 198, 240], // 晴空蓝
        [172, 148, 234], // 淡薰衣草紫
      ];

      // 用径向/弧段柔化画法，两端向地面柔和渐隐
      for (let i = 0; i < bands.length; i++) {
        const [r, g, b] = bands[i];
        const rad = R - i * 8.5;
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${(a * 0.16).toFixed(3)})`;
        ctx.lineWidth = 10.5;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
      }

      // 外侧更轻盈的次级反色霓虹弧（双彩虹浪漫细节！）
      for (let i = 0; i < bands.length; i++) {
        const [r, g, b] = bands[bands.length - 1 - i];
        const rad = R + 62 - i * 7.0;
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${(a * 0.075).toFixed(3)})`;
        ctx.lineWidth = 8.0;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, Math.PI * 1.16, Math.PI * 1.84);
        ctx.stroke();
      }
      ctx.restore();
    }

    /** v1.9.2 渲染太阳雨贴地漂移的低空水彩微虹与棱光微粒（可轻点催开野花！） */
    renderSunshowerArcs(ctx) {
      if (this.sunshowerArcs.length === 0 && this.prismMotes.length === 0) return;
      const t = this.sim.time;
      const bands = [
        [250, 136, 124],
        [255, 192, 114],
        [255, 238, 136],
        [152, 232, 162],
        [136, 208, 248],
      ];

      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.lineCap = 'round';
      for (let aIdx = 0; aIdx < this.sunshowerArcs.length; aIdx++) {
        const arc = this.sunshowerArcs[aIdx];
        if (arc.alpha < 0.03) continue;
        const pulse = 0.88 + 0.12 * Math.sin(t * 2.6 + arc.phase);
        const a = arc.alpha * pulse;
        for (let b = 0; b < bands.length; b++) {
          const [r, g, bl] = bands[b];
          const rad = Math.max(18, arc.r - b * 4.4);
          ctx.strokeStyle = `rgba(${r}, ${g}, ${bl}, ${(a * 0.24).toFixed(3)})`;
          ctx.lineWidth = 5.4;
          ctx.beginPath();
          ctx.arc(arc.x, arc.y, rad, Math.PI * 1.12, Math.PI * 1.88);
          ctx.stroke();
        }
        // 微虹两端落脚处的柔润暖金棱光微晕
        for (let side = -1; side <= 1; side += 2) {
          const fx = arc.x + side * arc.r * 0.88;
          const fy = arc.y - arc.r * 0.30;
          const fg = ctx.createRadialGradient(fx, fy, 1, fx, fy, 18);
          fg.addColorStop(0, `rgba(255, 248, 206, ${(a * 0.42).toFixed(3)})`);
          fg.addColorStop(1, 'rgba(255, 248, 206, 0)');
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(fx, fy, 18, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      for (let i = 0; i < this.prismMotes.length; i++) {
        const pm = this.prismMotes[i];
        const a = clamp(pm.life / pm.maxLife, 0, 1) * 0.92;
        ctx.globalAlpha = a;
        ctx.fillStyle = pm.color;
        ctx.beginPath();
        ctx.arc(pm.x, pm.y, pm.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    /** 渲染来访商船（含靠港缆绳、灯塔引航时的暖光轮廓与等待提示气泡） */
    renderMerchantShip(ctx) {
      if (!this.ship) return;
      const sh = this.ship;
      const sp = this.shipSprite;
      const sim = this.sim;
      const tilt = clamp(sim.wind * 0.0008, -0.10, 0.10) + Math.sin(sim.time * 1.9 + sh.bobPhase) * 0.03;

      ctx.save();
      ctx.translate(sh.x, sh.y);
      // 离港时优雅掉头面向西海
      const dirScale = sh.state === 'depart' ? -1 : 1;
      ctx.rotate(tilt);
      ctx.scale(dirScale, 1);
      ctx.drawImage(sp.canvas, -sp.anchorX, -sp.anchorY);
      ctx.restore();

      // 停靠码头时画一条系在木栈柱上的温暖麻绳
      if (sh.state === 'docked') {
        const pierX = sim.config.landmarks.pierX - 52;
        const pierY = sim.getBaseSeaY() - 16;
        ctx.save();
        ctx.strokeStyle = 'rgba(138, 102, 66, 0.78)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(sh.x + 42, sh.y - 6);
        ctx.quadraticCurveTo((sh.x + 42 + pierX) * 0.5, sh.y + 6, pierX, pierY);
        ctx.stroke();
        ctx.restore();
      }

      // 若商船在暴风雨外海犹豫等待灯塔/顺风，船顶浮出一枚小小的象形引导气泡
      if (sh.state === 'waiting') {
        const bob = Math.sin(sim.time * 3.5) * 2.5;
        ctx.save();
        ctx.translate(sh.x, sh.y - 96 + bob);
        ctx.fillStyle = 'rgba(255, 252, 242, 0.90)';
        ctx.strokeStyle = 'rgba(92, 74, 56, 0.45)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(0, 0, 11.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // 象形顺风波浪图标
        ctx.strokeStyle = '#4e9cb2';
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-5.5, -2); ctx.quadraticCurveTo(0, -5, 5, -2);
        ctx.moveTo(-4.5, 2.5); ctx.quadraticCurveTo(1, 0, 5.5, 2.5);
        ctx.stroke();
        ctx.restore();
      }
    }

    /** 收集彩虹稀有野花与风车门口面粉袋至统一 anchorY 深度队列（与村民、绵羊自然遮挡） */
    collectGroundItems(queue, ctx) {
      const sim = this.sim;
      const lm = sim.config.landmarks;
      const t = sim.time;

      if (this.rareFlowers.length > 0) {
        const windSway = clamp(sim.wind * 0.015, -3.5, 3.5);
        for (let i = 0; i < this.rareFlowers.length; i++) {
          const f = this.rareFlowers[i];
          queue.push({
            anchorY: f.y,
            tie: 12,
            draw: () => {
              const sc = f.grow * f.scale;
              const sway = Math.sin(t * 2.6 + f.phase) * 1.8 + windSway;
              ctx.save();
              ctx.translate(f.x, f.y);
              ctx.scale(sc, sc);
              ctx.strokeStyle = 'rgba(66, 118, 62, 0.72)';
              ctx.lineWidth = 1.3;
              ctx.beginPath();
              ctx.moveTo(0, 4);
              ctx.quadraticCurveTo(sway * 0.4, -2, sway, -8);
              ctx.stroke();
              for (let p = 0; p < 5; p++) {
                const ang = (p / 5) * Math.PI * 2 + f.phase;
                ctx.fillStyle = f.petal;
                ctx.beginPath();
                ctx.arc(sway + Math.cos(ang) * 3.0, -8 + Math.sin(ang) * 3.0, 2.1, 0, Math.PI * 2);
                ctx.fill();
              }
              ctx.fillStyle = f.center;
              ctx.beginPath();
              ctx.arc(sway, -8, 1.8, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            },
          });
        }
      }

      if (this.flourSacks > 0) {
        const wx = lm.windmillX - 24;
        const wy = sim.getGroundY(lm.windmillX) + 12;
        queue.push({
          anchorY: wy + 0.5,
          tie: 13,
          draw: () => {
            const sackPos = [[0, 0], [-10, 1], [-5, -7]];
            ctx.save();
            for (let i = 0; i < Math.min(3, this.flourSacks); i++) {
              const sx = wx + sackPos[i][0];
              const sy = wy + sackPos[i][1];
              ctx.fillStyle = '#fbf4e2';
              ctx.strokeStyle = 'rgba(116, 92, 66, 0.55)';
              ctx.lineWidth = 0.9;
              ctx.beginPath();
              ctx.ellipse(sx, sy - 4, 5.2, 6.2, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
              ctx.strokeStyle = '#a86c44';
              ctx.lineWidth = 1.2;
              ctx.beginPath();
              ctx.moveTo(sx - 3.2, sy - 8.2);
              ctx.lineTo(sx + 3.2, sy - 8.2);
              ctx.stroke();
            }
            ctx.restore();
          },
        });
      }
    }

    /** 渲染飘散在建筑与角色上方的面粉雾、烘焙屋暖烟与溪水飞沫 */
    renderEcologyParticles(ctx, mistStamp) {
      if (this.flourPuffs.length > 0) {
        ctx.save();
        for (let i = 0; i < this.flourPuffs.length; i++) {
          const p = this.flourPuffs[i];
          const a = Math.sin((p.life / p.maxLife) * Math.PI) * 0.48;
          if (mistStamp) {
            ctx.globalAlpha = a;
            const sz = p.r * 3.0;
            ctx.drawImage(mistStamp, p.x - sz * 0.5, p.y - sz * 0.5, sz, sz);
          } else {
            ctx.fillStyle = `rgba(255, 251, 240, ${a.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1.0;
        ctx.restore();
      }

      if (this.village && this.village.buildProgress.bakery >= 0.95 && this.bakerySmoke.length > 0) {
        ctx.save();
        for (let i = 0; i < this.bakerySmoke.length; i++) {
          const sm = this.bakerySmoke[i];
          const a = Math.sin((sm.life / sm.maxLife) * Math.PI) * 0.44;
          if (mistStamp) {
            ctx.globalAlpha = a;
            const sz = sm.r * 3.1;
            ctx.drawImage(mistStamp, sm.x - sz * 0.5, sm.y - sz * 0.5, sz, sz);
          }
        }
        ctx.globalAlpha = 1.0;
        ctx.restore();
      }

      if (this.creekSparks.length > 0) {
        ctx.save();
        for (let i = 0; i < this.creekSparks.length; i++) {
          const sp = this.creekSparks[i];
          const a = clamp(sp.life / sp.maxLife, 0, 1) * 0.85;
          ctx.fillStyle = `rgba(244, 254, 255, ${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    /** 兼容入口 */
    renderEcologyDetails(ctx, mistStamp) {
      const q = [];
      this.collectGroundItems(q, ctx);
      for (let i = 0; i < q.length; i++) q[i].draw();
      this.renderEcologyParticles(ctx, mistStamp);
    }
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.EcologyChain = EcologyChain;
})(window);
