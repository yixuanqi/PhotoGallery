// villageLife.js — v0.6 活体吉卜力村民、牧羊海鸥与 4 阶段肉眼可见村落演进（零文字象形心愿气泡 / 天气实时互动 / 清透手绘扩建建筑）
(function (global) {
  'use strict';

  const Art = global.WeatherValley.ArtKit;
  const { clamp, lerp, smoothstep, hash1 } = Art;

  // 4 阶段村落演进门槛（由收割麦捆 + 满足村民心愿自然推进，无需任何数字面板）
  const TIER_THRESHOLDS = [0, 5, 13, 24];

  class VillageLife {
    constructor(sim) {
      this.sim = sim;
      this.ecology = null;
      this.w = sim.w;
      this.h = sim.h;

      // 村落演进状态
      this.tier = 0;          // 0=初始农舍村, 1=烘焙小村, 2=灯塔集市港, 3=山谷钟楼小镇
      this.prosperity = 0;    // 繁荣点（每次收割+1，完成村民心愿+2.5，扑灭山火+3）
      this.harvestCount = 0;
      this.prevFireCount = 0;

      // 扩建建筑动画进度（0..1 弹性破土生长）
      this.buildProgress = {
        bakery: 0,
        lighthouse: 0,
        stall: 0,
        bellTower: 0,
      };
      this.buntingProgress = 0;
      this.lanternProgress = 0;

      // 活体实体
      this.villagers = [];
      this.sheep = [];
      this.seagulls = [];
      this.floaters = [];     // 漂浮的麦穗、爱心、花瓣与建造尘土
      this.snowman = null;    // 下雪降温时村民自发堆起的小雪人！
      // v1.9.3 村落常驻手绘小橘猫 + 山雨前奏低飞雨燕群
      this.cat = null;
      this.swallows = [];
      this.swallowVis = 0;

      // 村落全局当前最紧迫的心愿冷却
      this._wishCheckTimer = 1.5;
      this._fishTimer = 0;

      // 预烘焙清透吉卜力水彩扩建建筑图章（与 v0.5.2 农舍/谷仓/风车完全同款清透画风）
      this.sprites = {
        bakery: this.bakeBakerySprite(),
        lighthouse: this.bakeLighthouseSprite(),
        stall: this.bakeMarketStallSprite(),
        bellTower: this.bakeBellTowerSprite(),
      };

      this.reset();
    }

    setEcology(eco) {
      this.ecology = eco;
    }

    setSeasonal(seasonal) {
      this.seasonal = seasonal;
    }

    reset() {
      this.tier = 0;
      this.prosperity = 0;
      this.harvestCount = 0;
      this.prevFireCount = 0;
      this.buildProgress = { bakery: 0, lighthouse: 0, stall: 0, bellTower: 0 };
      this.buntingProgress = 0;
      this.lanternProgress = 0;
      this.floaters = [];
      this.snowman = null;
      this._wishCheckTimer = 2.0;

      // 初始 3 位性格与装束鲜明的近景小人
      this.villagers = [
        this.createVillager('farmer', 1355, {
          coat: '#5f8d6b', pants: '#6b5340', hat: 'straw', scarf: '#e59a54', umbrella: '#d8664e',
        }),
        this.createVillager('fisher', 682, {
          coat: '#4f7d99', pants: '#4d5b68', hat: 'cap', scarf: '#f0d88a', umbrella: '#5ca4b8',
        }),
        this.createVillager('shepherd', 1205, {
          coat: '#c97856', pants: '#6a5846', hat: 'straw', scarf: '#f6ecd4', umbrella: '#e8bc58',
        }),
      ];

      // 初始 1 只悠闲吃草的小白羊（后续升级增至 3 只）
      this.sheep = [
        this.createSheep(1545, 58, 1.1),
      ];

      // 初始 2 只在海湾上空自在滑翔的白海鸥（Lv.2 增至 4 只）
      this.seagulls = [
        this.createSeagull(340, 290, 0),
        this.createSeagull(580, 230, 2.3),
      ];

      // v1.9.3 村落常驻手绘小橘猫（常在农舍石阶、干草垛与烘焙窗台间打盹、追蝶、避雨、烤暖）
      const lm = this.sim.config.landmarks;
      this.cat = {
        x: lm.cottageX - 18,
        y: this.sim.getGroundY(lm.cottageX - 18) + 14,
        vx: 0,
        facing: 1,
        state: 'nap', // 'nap' | 'walk' | 'chase' | 'shelter' | 'roll' | 'warm'
        stateTimer: 5.5,
        targetX: lm.cottageX - 18,
        targetY: this.sim.getGroundY(lm.cottageX - 18) + 14,
        walkPhase: 0,
        tailPhase: 0,
        hopY: 0,
        hopVel: 0,
        purrTimer: 0,
      };

      // v1.9.3 山雨前奏低飞雨燕群（5 只叉尾雨燕在暴雨前贴近麦田溪谷敏捷掠飞）
      this.swallows = [];
      this.swallowVis = 0;
      for (let i = 0; i < 5; i++) {
        const sx = 860 + i * 210 + (hash1(i * 7.3) - 0.5) * 60;
        const gy = this.sim.getGroundY(sx);
        this.swallows.push({
          x: sx,
          y: gy - 26 - hash1(i * 11.7) * 28,
          vx: (i % 2 === 0 ? 1 : -1) * (135 + i * 14),
          vy: 0,
          phase: hash1(i * 5.9) * Math.PI * 2,
          swoopFreq: 2.2 + hash1(i * 3.1) * 1.4,
          scale: 0.85 + hash1(i * 9.3) * 0.25,
        });
      }
    }

    /** v1.7.5 导出村落繁荣度与演进等级（供本地断点续游） */
    exportState() {
      return {
        tier: this.tier | 0,
        prosperity: Math.round(this.prosperity * 100) / 100,
        harvestCount: this.harvestCount | 0,
      };
    }

    /** v1.7.5 静默还原已建成的村落演进建筑与对应居民（不重播升级号角） */
    importState(data) {
      if (!data || typeof data !== 'object') return;
      const savedTier = clamp(data.tier | 0, 0, 3);
      const savedProsp = typeof data.prosperity === 'number' ? Math.max(0, data.prosperity) : 0;
      this.reset();
      this.prosperity = Math.max(savedProsp, TIER_THRESHOLDS[savedTier] || 0);
      this.harvestCount = Math.max(0, data.harvestCount | 0);
      this.tier = savedTier;

      const lm = this.sim.config.landmarks;
      if (savedTier >= 1) {
        this.buildProgress.bakery = 1.0;
        this.buntingProgress = 1.0;
        this.villagers.push(
          this.createVillager('baker', lm.bakeryX + 12, {
            coat: '#e6b87a', pants: '#735842', hat: 'beret', scarf: '#d8684e', umbrella: '#e89060',
          })
        );
        this.sheep.push(this.createSheep(1625, 68, 2.8));
      }
      if (savedTier >= 2) {
        this.buildProgress.lighthouse = 1.0;
        this.buildProgress.stall = 1.0;
        this.villagers.push(
          this.createVillager('keeper', lm.lighthouseX + 18, {
            coat: '#d8a642', pants: '#4a5a68', hat: 'cap', scarf: '#48768c', umbrella: '#4e8ca2',
          })
        );
        this.sheep.push(this.createSheep(1470, 74, 4.4));
        this.seagulls.push(this.createSeagull(220, 210, 1.1));
        this.seagulls.push(this.createSeagull(690, 260, 4.2));
      }
      if (savedTier >= 3) {
        this.buildProgress.bellTower = 1.0;
        this.lanternProgress = 1.0;
        this.villagers.push(
          this.createVillager('ringer', lm.bellTowerX - 24, {
            coat: '#766c96', pants: '#524b5c', hat: 'beret', scarf: '#f2d074', umbrella: '#8a7ab0',
          })
        );
        this.villagers.push(
          this.createVillager('farmer', 1640, {
            coat: '#749e58', pants: '#624d3b', hat: 'straw', scarf: '#e67862', umbrella: '#d86852',
          })
        );
      }
    }

    createVillager(role, x, style) {
      return {
        role, // 'farmer' | 'fisher' | 'shepherd' | 'baker' | 'keeper' | 'ringer'
        x,
        y: this.getWalkY(x, role === 'fisher' && x < 720),
        vx: 0,
        facing: 1,
        state: 'idle', // 'idle' | 'walk' | 'harvest' | 'carry' | 'fish' | 'shelter' | 'panic' | 'cheer'
        stateTimer: 1.0 + Math.random() * 2.0,
        targetX: x,
        targetWheat: null,
        carryingWheat: false,
        carryingFlour: false,
        fetchingFlour: false,
        targetSaltPool: null,
        targetLeafPile: null,
        skatePuddle: null,
        skatePhase: 0,
        restingIndoors: false,
        carryingLantern: false,
        umbrellaOpen: 0, // 0..1 平滑撑伞过渡
        walkCycle: Math.random() * Math.PI * 2,
        cheerJump: 0,
        wish: null,      // null | { type: 'rain'|'sun'|'wind'|'fire'|'heart', timer, maxTimer }
        style,
        seed: Math.random() * 100,
      };
    }

    createSheep(x, depthY, seed) {
      return {
        x,
        homeX: x,
        depthY, // 相对 groundY 的下方草坡偏移（+48..+82）
        facing: seed > 1.5 ? -1 : 1,
        state: 'graze', // 'graze' | 'walk' | 'rest'
        timer: 1.5 + Math.random() * 3.5,
        targetX: x,
        walkPhase: seed * 3,
        seed,
      };
    }

    createSeagull(x, y, phase) {
      return {
        x,
        y,
        baseY: y,
        vx: 36 + Math.random() * 24,
        phase,
        scale: 0.8 + Math.random() * 0.35,
      };
    }

    /** 计算小人在世界坐标系中的贴地行走高度（直接绑定 sim.getPathY 单一连续曲线，上下码头与过桥 0px 跳变！） */
    getWalkY(x) {
      return this.sim.getPathY(x);
    }

    /** 推进繁荣度并检测是否触发肉眼可见的村落扩建升级 */
    addProsperity(amount, effectX, effectY, iconType = 'sparkle') {
      this.prosperity += amount;
      if (effectX !== undefined && effectY !== undefined) {
        this.spawnFloater(effectX, effectY, iconType);
      }

      // 检查是否解锁下一阶段村落扩建
      while (this.tier < 3 && this.prosperity >= TIER_THRESHOLDS[this.tier + 1]) {
        this.tier++;
        this.onVillageEvolve(this.tier);
      }
    }

    onVillageEvolve(newTier) {
      if (this.sim.audio) this.sim.audio.playUpgradeFanfare();
      const lm = this.sim.config.landmarks;

      // 让所有村民短暂欢呼跳跃，庆祝村落扩建！
      for (let i = 0; i < this.villagers.length; i++) {
        const v = this.villagers[i];
        v.state = 'cheer';
        v.stateTimer = 2.6;
        v.wish = { type: 'heart', timer: 3.0, maxTimer: 3.0 };
      }

      if (newTier === 1) {
        // Lv.1：破土建起烘培小屋 + 村落彩旗 + 新增面包师小暖 + 1只小绵羊
        this.spawnBuildBurst(lm.bakeryX, this.sim.getGroundY(lm.bakeryX) + 8);
        this.villagers.push(
          this.createVillager('baker', lm.bakeryX + 12, {
            coat: '#e6b87a', pants: '#735842', hat: 'beret', scarf: '#d8684e', umbrella: '#e89060',
          })
        );
        this.sheep.push(this.createSheep(1625, 68, 2.8));
      } else if (newTier === 2) {
        // Lv.2：海岸山岬建起红白小灯塔 + 村口丰收果蔬棚 + 新增守灯人老松 + 1只羊 + 2只海鸥
        this.spawnBuildBurst(lm.lighthouseX, this.sim.getGroundY(lm.lighthouseX) + 6);
        this.spawnBuildBurst(lm.stallX, this.sim.getGroundY(lm.stallX) + 46);
        this.villagers.push(
          this.createVillager('keeper', lm.lighthouseX + 18, {
            coat: '#d8a642', pants: '#4a5a68', hat: 'cap', scarf: '#48768c', umbrella: '#4e8ca2',
          })
        );
        this.sheep.push(this.createSheep(1470, 74, 4.4));
        this.seagulls.push(this.createSeagull(220, 210, 1.1));
        this.seagulls.push(this.createSeagull(690, 260, 4.2));
      } else if (newTier === 3) {
        // Lv.3：山坡建起风向钟楼 + 村路石灯笼 + 新增两位小镇居民
        this.spawnBuildBurst(lm.bellTowerX, this.sim.getGroundY(lm.bellTowerX) + 6);
        this.villagers.push(
          this.createVillager('ringer', lm.bellTowerX - 24, {
            coat: '#766c96', pants: '#524b5c', hat: 'beret', scarf: '#f2d074', umbrella: '#8a7ab0',
          })
        );
        this.villagers.push(
          this.createVillager('farmer', 1640, {
            coat: '#749e58', pants: '#624d3b', hat: 'straw', scarf: '#e67862', umbrella: '#d86852',
          })
        );
      }
    }

    spawnBuildBurst(x, y) {
      for (let i = 0; i < 16; i++) {
        const ang = -Math.PI * 0.1 - Math.random() * Math.PI * 0.8;
        const spd = 28 + Math.random() * 68;
        this.floaters.push({
          type: i % 3 === 0 ? 'petal' : 'dust',
          x: x + (Math.random() - 0.5) * 48,
          y: y - 6 - Math.random() * 20,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 15,
          r: 4 + Math.random() * 5,
          life: 1.2 + Math.random() * 0.8,
          maxLife: 2.0,
          color: i % 2 === 0 ? '#f6b8c8' : '#fce89a',
        });
      }
    }

    spawnFloater(x, y, type) {
      if (this.floaters.length > 60) return;
      this.floaters.push({
        type, // 'wheat' | 'fish' | 'heart' | 'sparkle' | 'petal' | 'dust'
        x,
        y,
        vx: (Math.random() - 0.5) * 18,
        vy: -34 - Math.random() * 14,
        r: 5,
        life: 1.45,
        maxLife: 1.45,
        color: '#ffe27a',
      });
    }

    // ==================== 每帧行为与生态更新 ====================

    update(dt) {
      const sim = this.sim;
      const lm = sim.config.landmarks;

      // 1) 扩建建筑破土弹簧生长进度
      const growSpeed = dt * 1.15;
      if (this.tier >= 1) {
        this.buildProgress.bakery = Math.min(1, this.buildProgress.bakery + growSpeed);
        this.buntingProgress = Math.min(1, this.buntingProgress + growSpeed * 0.9);
      }
      if (this.tier >= 2) {
        this.buildProgress.lighthouse = Math.min(1, this.buildProgress.lighthouse + growSpeed);
        this.buildProgress.stall = Math.min(1, this.buildProgress.stall + growSpeed);
      }
      if (this.tier >= 3) {
        this.buildProgress.bellTower = Math.min(1, this.buildProgress.bellTower + growSpeed);
        this.lanternProgress = Math.min(1, this.lanternProgress + growSpeed * 0.9);
      }

      // 2) 检测“灭火英雄”奖励：山火刚刚被雨水完全扑灭时，全村欢呼并获得繁荣度！
      if (this.prevFireCount > 0 && sim.activeFireCount === 0) {
        this.addProsperity(3.0, lm.cottageX, sim.getGroundY(lm.cottageX) - 60, 'heart');
        if (sim.audio) sim.audio.playWishChime();
        for (let i = 0; i < this.villagers.length; i++) {
          this.villagers[i].state = 'cheer';
          this.villagers[i].stateTimer = 2.0;
          this.villagers[i].wish = { type: 'heart', timer: 2.4, maxTimer: 2.4 };
        }
      }
      this.prevFireCount = sim.activeFireCount;

      // 3) v1.8.0 冬季或低温落雪时在农舍旁堆起可爱红巾小雪人；离开冬季或气温回暖后迅速自然融化消失！
      const sw = sim.getSeasonWeights();
      const winterSnowReady = (sim.temperature < 0.34 && (sim.snowflakes.length > 8 || (sw.winter > 0.45 && sim.groundSnow > 0.30)));
      if (winterSnowReady) {
        if (!this.snowman) {
          this.snowman = { x: lm.cottageX - 66, progress: 0.06 };
        } else {
          this.snowman.progress = Math.min(1, this.snowman.progress + dt * 0.18);
        }
      } else if (this.snowman && (sim.temperature > 0.37 || sw.winter < 0.25)) {
        const meltSpd = 0.20 + sw.summer * 0.22 + sw.spring * 0.10;
        this.snowman.progress -= dt * meltSpd;
        if (this.snowman.progress <= 0) this.snowman = null;
      }

      // 4) 周期性检查是否应有村民冒出“无文字象形心愿气泡”引导玩家玩转天气
      this._wishCheckTimer -= dt;
      if (this._wishCheckTimer <= 0) {
        this._wishCheckTimer = 2.6;
        this.evaluateVillageWishes();
      }

      // 5) 更新所有村民 AI
      const wheatStats = sim.getWheatStats();
      for (let i = 0; i < this.villagers.length; i++) {
        this.updateVillager(this.villagers[i], dt, wheatStats);
      }

      // 6) 更新牧羊、海鸥、常驻小橘猫与山雨前奏低飞雨燕
      this.updateSheep(dt);
      this.updateSeagulls(dt);
      this.updateVillageCat(dt);
      this.updateLowSwallows(dt);
      this.updateFloaters(dt);
    }

    /** v1.9.3 悬停与轻点检测：轻点村落小橘猫 -> 软糯轻喵呼噜 + 开心翻肚打滚 + 爱心繁荣 */
    hitTestInteractive(wx, wy) {
      if (this.cat && Math.hypot(wx - this.cat.x, wy - (this.cat.y - 6)) < 20) {
        return { type: 'villageCat', target: this.cat };
      }
      return null;
    }

    handleTap(wx, wy) {
      const hit = this.hitTestInteractive(wx, wy);
      if (!hit || hit.type !== 'villageCat') return false;
      const c = this.cat;
      c.state = 'roll';
      c.stateTimer = 2.4;
      c.purrTimer = 2.4;
      c.hopVel = -64;
      c.vx = 0;
      this.addProsperity(0.65, c.x, c.y - 22, 'heart');
      if (this.sim.audio && this.sim.audio.playCatPurr) {
        this.sim.audio.playCatPurr(c.x);
      }
      return true;
    }

    /** v1.9.3 村落常驻手绘小橘猫 AI（晴日晒暖打盹 / 春风追蝶 / 山雨前钻屋檐理毛 / 冬夜秋夜烤火暖窗） */
    updateVillageCat(dt) {
      const c = this.cat;
      if (!c) return;
      const sim = this.sim;
      const lm = sim.config.landmarks;
      const localRain = sim.isRainingAt(c.x) || sim.rainAudioLevel > 0.28 || sim.stormPrelude > 0.56;
      const isNight = sim.nightFactor > 0.45;
      const isCold = sim.temperature < 0.36 || sim.groundSnow > 0.25;
      const bonfire = this.seasonal && this.seasonal.getActiveBonfireSpot ? this.seasonal.getActiveBonfireSpot() : null;

      c.tailPhase += dt * (c.state === 'chase' || c.state === 'roll' ? 6.5 : c.state === 'shelter' ? 2.8 : 2.1);
      c.purrTimer = Math.max(0, c.purrTimer - dt);

      // 小跳跃重力
      if (c.hopY < 0 || c.hopVel < 0) {
        c.hopY += c.hopVel * dt;
        c.hopVel += 260 * dt;
        if (c.hopY >= 0) {
          c.hopY = 0;
          c.hopVel = 0;
        }
      }

      if (c.state === 'roll') {
        c.stateTimer -= dt;
        if (c.stateTimer <= 0) {
          c.state = 'nap';
          c.stateTimer = 3.5;
        }
        return;
      }

      // 1) 下雨或山雨将至 -> 立刻小跑钻回农舍门檐下（或风雨廊）避雨理毛！
      if (localRain) {
        const shelterX = lm.cottageX - 24;
        const shelterY = sim.getGroundY(shelterX) + 12;
        const dx = shelterX - c.x;
        const dy = shelterY - c.y;
        if (Math.hypot(dx, dy) > 6) {
          c.state = 'walk';
          c.facing = dx >= 0 ? 1 : -1;
          const spd = 76;
          const dist = Math.hypot(dx, dy);
          c.x += (dx / dist) * spd * dt;
          c.y += (dy / dist) * spd * dt;
          c.walkPhase += dt * 14;
        } else {
          c.state = 'shelter';
          c.vx = 0;
          c.x = shelterX;
          c.y = shelterY;
        }
        return;
      }

      // 2) 星夜或寒冷时 -> 秋夜篝火亮着就窝在篝火旁，否则蜷缩在农舍琥珀暖窗下取暖！
      if (isNight || isCold) {
        const warmX = bonfire ? bonfire.x - 26 : lm.cottageX - 21;
        const warmY = bonfire ? bonfire.y + 4 : sim.getGroundY(warmX) + 13;
        const dx = warmX - c.x;
        const dy = warmY - c.y;
        if (Math.hypot(dx, dy) > 7) {
          c.state = 'walk';
          c.facing = dx >= 0 ? 1 : -1;
          const dist = Math.hypot(dx, dy);
          c.x += (dx / dist) * 52 * dt;
          c.y += (dy / dist) * 52 * dt;
          c.walkPhase += dt * 10;
        } else {
          c.state = 'warm';
          c.x = warmX;
          c.y = warmY;
          c.facing = bonfire ? 1 : 1;
        }
        return;
      }

      // 3) 晴暖白昼行为：在农舍石阶、谷仓干草垛、烘焙门前间闲逛、打盹或春日追蝴蝶！
      c.stateTimer -= dt;
      if (c.state === 'nap' || c.state === 'shelter' || c.state === 'warm') {
        if (c.stateTimer <= 0) {
          // 春季有彩蝶飞近时有 48% 概率开心蹦跳追蝶！
          const nearBf =
            this.seasonal && this.seasonal.butterflies && sim.getSeasonWeights().spring > 0.25
              ? this.seasonal.butterflies.find((bf) => Math.abs(bf.x - c.x) < 165)
              : null;
          if (nearBf && Math.random() < 0.52) {
            c.state = 'chase';
            c.stateTimer = 3.2;
            c.targetX = clamp(nearBf.x, 940, 1680);
            c.targetY = sim.getGroundY(c.targetX) + 18 + Math.random() * 18;
          } else {
            const spots = [
              [lm.cottageX - 18, sim.getGroundY(lm.cottageX - 18) + 14],
              [lm.cottageX + 26, sim.getGroundY(lm.cottageX + 26) + 16],
              [lm.barnX + 36, sim.getGroundY(lm.barnX + 36) + 16],
              [lm.bridgeX + 46, sim.getPathY(lm.bridgeX + 46) + 8],
            ];
            if (this.buildProgress.bakery >= 0.92) {
              spots.push([lm.bakeryX + 18, sim.getGroundY(lm.bakeryX + 18) + 13]);
            }
            const pick = spots[Math.floor(Math.random() * spots.length)];
            c.targetX = pick[0];
            c.targetY = pick[1];
            c.state = 'walk';
            c.stateTimer = 8.0;
          }
        }
      } else if (c.state === 'walk' || c.state === 'chase') {
        const dx = c.targetX - c.x;
        const dy = c.targetY - c.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 6 || c.stateTimer <= 0) {
          c.state = 'nap';
          c.stateTimer = 5.0 + Math.random() * 5.0;
        } else {
          const spd = c.state === 'chase' ? 68 : 42;
          c.facing = dx >= 0 ? 1 : -1;
          c.x += (dx / dist) * spd * dt;
          c.y += (dy / dist) * spd * dt;
          c.walkPhase += dt * (c.state === 'chase' ? 14 : 9.5);
          if (c.state === 'chase' && c.hopY >= 0 && Math.random() < dt * 2.2) {
            c.hopVel = -54;
          }
        }
      }
      c.x = clamp(c.x, 860, 1740);
    }

    /** v1.9.3 山雨前奏低飞雨燕群推进 */
    updateLowSwallows(dt) {
      const sim = this.sim;
      const active = sim.stormPrelude > 0.22 && !sim.isNight && sim.nightFactor < 0.35 && sim.rainAudioLevel < 0.58;
      const targetVis = active ? smoothstep(0.20, 0.56, sim.stormPrelude) * (1 - smoothstep(0.38, 0.62, sim.rainAudioLevel)) : 0;
      this.swallowVis += (targetVis - this.swallowVis) * Math.min(1, dt * 1.8);
      if (this.swallowVis < 0.02) return;

      const t = sim.time;
      for (let i = 0; i < this.swallows.length; i++) {
        const sw = this.swallows[i];
        sw.x += (sw.vx + sim.wind * 0.22) * dt;
        const gy = sim.getGroundY(clamp(sw.x, 650, 2600));
        const desiredY = gy - 22 - Math.abs(Math.sin(t * sw.swoopFreq + sw.phase)) * 42;
        sw.vy = (desiredY - sw.y) * 4.2;
        sw.y += sw.vy * dt;

        if (sw.x > 2460) {
          sw.x = 2460;
          sw.vx = -(128 + Math.random() * 42);
        } else if (sw.x < 710) {
          sw.x = 710;
          sw.vx = 128 + Math.random() * 42;
        }
      }
    }

    evaluateVillageWishes() {
      const sim = this.sim;
      const stats = sim.getWheatStats();

      // 优先级 1：山火告急 -> 靠近森林的村民焦急举起 🔥+💧 气泡！
      if (sim.activeFireCount > 0) {
        for (let i = 0; i < this.villagers.length; i++) {
          const v = this.villagers[i];
          if (v.x > 1350 || i === 0) {
            v.wish = { type: 'fire', timer: 3.5, maxTimer: 3.5 };
          }
        }
        return;
      }

      // 如果已有村民正在表达非心形心愿，则保持画面干净不刷屏
      const activeWishers = this.villagers.filter((v) => v.wish && v.wish.type !== 'heart');
      if (activeWishers.length >= 1) return;

      if (sim.nightFactor > 0.55) return; // 星夜静谧时暂停白天农作心愿气泡

      // 优先级 2：麦田口渴或山溪即将干涸 -> 农夫冒出 💧 求雨气泡
      if (stats.avgHydration < 0.36 || (this.ecology && this.ecology.creekLevel < 0.28)) {
        const farmer = this.villagers.find((v) => v.role === 'farmer') || this.villagers[0];
        if (farmer) farmer.wish = { type: 'rain', timer: 9.0, maxTimer: 9.0 };
        return;
      }

      // 优先级 3：天气偏冷阴郁 -> 村民冒出 ☀️ 盼暖阳气泡
      if (sim.temperature < 0.32) {
        const v = this.villagers[Math.floor(Math.random() * this.villagers.length)];
        if (v) v.wish = { type: 'sun', timer: 9.0, maxTimer: 9.0 };
        return;
      }

      // 优先级 4：风车转得很慢（几乎无风）-> 偶发 🍃 微风小期盼
      if (Math.abs(sim.wind) < 28 && Math.random() < 0.38) {
        const v = this.villagers.find((x) => x.role === 'shepherd' || x.role === 'baker') || this.villagers[0];
        if (v) v.wish = { type: 'wind', timer: 7.5, maxTimer: 7.5 };
      }
    }

    updateVillager(v, dt, wheatStats) {
      const sim = this.sim;
      const lm = sim.config.landmarks;
      const localRain = sim.isRainingAt(v.x);
      const isNightTime = sim.nightFactor > 0.55;
      const isNightWatch = v.role === 'keeper' || v.role === 'ringer' || v.role === 'shepherd';

      // 夜巡守望者天黑自动拎起温暖小提灯！
      v.carryingLantern = isNightWatch && (sim.nightFactor > 0.35 || sim.duskFactor > 0.55);

      // 秋夜广场丰收篝火燃起时，最多 3 位非夜巡村民留下来围火烤暖聊天！
      const bonfire = this.seasonal ? this.seasonal.getActiveBonfireSpot() : null;
      const vIdx = this.villagers.indexOf(v);
      if (bonfire && !isNightWatch && vIdx >= 0 && vIdx < 3 && sim.activeFireCount === 0 && !localRain) {
        v.restingIndoors = false;
        const seatOffsets = [-34, 34, -52];
        const seatX = bonfire.x + seatOffsets[vIdx % seatOffsets.length];
        const seatY = bonfire.y + (vIdx === 2 ? 6 : 2);
        const dxFire = seatX - v.x;
        if (Math.abs(dxFire) > 6) {
          const dir = dxFire > 0 ? 1 : -1;
          v.facing = dir;
          v.vx = dir * 42;
          v.x += v.vx * dt;
          v.walkCycle += dt * 9.5;
          v.y += (seatY - v.y) * Math.min(1, dt * 4.5);
          v.state = 'walk';
        } else {
          v.vx = 0;
          v.facing = v.x < bonfire.x ? 1 : -1;
          v.y += (seatY - v.y) * Math.min(1, dt * 6.0);
          v.state = 'idle';
          if (!v.wish && Math.random() < dt * 0.08) {
            v.wish = { type: 'heart', timer: 2.0, maxTimer: 2.0 };
          }
        }
        return;
      }

      // 非夜巡村民入夜归家休息，破晓后再推门而出劳作
      if (isNightTime && !isNightWatch && sim.activeFireCount === 0) {
        const homeX =
          v.role === 'baker' && this.buildProgress.bakery >= 0.95
            ? lm.bakeryX - 10
            : v.role === 'farmer'
            ? lm.cottageX + 2
            : lm.cottageX - 4;
        if (v.restingIndoors) {
          v.x = homeX;
          v.vx = 0;
          v.wish = null;
          return;
        }
        const dxHome = homeX - v.x;
        if (Math.abs(dxHome) < 12) {
          v.restingIndoors = true;
          v.vx = 0;
          v.wish = null;
          v.carryingWheat = false;
          v.carryingFlour = false;
          v.fetchingFlour = false;
          return;
        } else {
          const dir = dxHome > 0 ? 1 : -1;
          v.facing = dir;
          v.vx = dir * 52;
          v.x += v.vx * dt;
          v.walkCycle += dt * 11;
          v.y = this.getWalkY(v.x, v.role === 'fisher' && v.x < 720);
          return;
        }
      } else if (v.restingIndoors) {
        // 破晓醒来推门而出
        v.restingIndoors = false;
        v.state = 'idle';
        v.stateTimer = 0.6 + Math.random() * 1.2;
      }

      // 1) 检测心愿是否刚刚被玩家的天象操作满足！
      if (v.wish) {
        v.wish.timer -= dt;
        let fulfilled = false;
        if (v.wish.type === 'rain' && (localRain || wheatStats.avgHydration > 0.48)) fulfilled = true;
        else if (v.wish.type === 'sun' && sim.temperature > 0.48) fulfilled = true;
        else if (v.wish.type === 'wind' && Math.abs(sim.wind) > 62) fulfilled = true;

        if (fulfilled) {
          v.wish = { type: 'heart', timer: 2.6, maxTimer: 2.6 };
          v.state = 'cheer';
          v.stateTimer = 1.9;
          this.addProsperity(2.5, v.x, v.y - 34, 'heart');
          if (sim.audio) sim.audio.playWishChime();
        } else if (v.wish.timer <= 0) {
          v.wish = null;
        }
      }

      // 1b) v1.9.0 多风丰水祈风木铃廊：暴雨大风时附近最多 2 位村民停驻桥头风雨廊下收伞观雨！
      const bridgeShelter = sim.climate && sim.climate.getBridgeShelterSpot ? sim.climate.getBridgeShelterSpot() : null;
      const inBridgeShelter = !!(
        bridgeShelter &&
        (localRain || Math.abs(sim.wind) > 95) &&
        !isNightTime &&
        sim.activeFireCount === 0 &&
        (Math.abs(v.x - bridgeShelter.x) < 15 || Math.abs(v.x - bridgeShelter.x2) < 15)
      );

      // 1c) v1.9.0 春 · 花筏流灯：春季樱瓣纸船穿过村口石桥时，桥畔村民驻足挥手送船入海！
      const springBoat = this.seasonal && this.seasonal.getActiveSpringBoatAtBridge ? this.seasonal.getActiveSpringBoatAtBridge() : null;
      if (
        springBoat &&
        !isNightTime &&
        sim.activeFireCount === 0 &&
        Math.abs(v.x - lm.bridgeX) < 125 &&
        v.state !== 'cheer' &&
        v.state !== 'carry' &&
        v.state !== 'harvest' &&
        v.state !== 'fish'
      ) {
        v.facing = springBoat.x >= v.x ? 1 : -1;
        v.state = 'cheer';
        v.stateTimer = 1.65;
        if (!v.wish) v.wish = { type: 'heart', timer: 1.9, maxTimer: 1.9 };
      }

      // 1d) v1.9.2 太阳雨（狐狸嫁女）喜悦微生态：牧童收伞开心踏雨轻跳，闲步村民偶发抬头欢呼！
      const inSunshower = !!(
        sim.sunshowerFactor > 0.38 &&
        localRain &&
        !isNightTime &&
        sim.activeFireCount === 0
      );
      if (
        inSunshower &&
        (v.role === 'shepherd' || v.role === 'baker') &&
        (v.state === 'idle' || v.state === 'walk') &&
        Math.random() < dt * (v.role === 'shepherd' ? 0.32 : 0.14)
      ) {
        v.state = 'cheer';
        v.stateTimer = 1.45;
        if (!v.wish) v.wish = { type: 'heart', timer: 1.9, maxTimer: 1.9 };
      }

      // 2) 下雨自动平滑撑开彩色油纸伞（站在祈风木铃风雨廊下、或牧童沐浴金色太阳雨时惬意收伞！）
      const wantUmbrella = localRain && v.state !== 'panic' && !inBridgeShelter && !(inSunshower && v.role === 'shepherd');
      v.umbrellaOpen += ((wantUmbrella ? 1 : 0) - v.umbrellaOpen) * Math.min(1, dt * 8);

      // 3) 欢呼跳跃状态
      if (v.state === 'cheer') {
        v.stateTimer -= dt;
        v.cheerJump = Math.abs(Math.sin(sim.time * 11 + v.seed)) * 8;
        v.vx *= Math.pow(0.01, dt);
        if (v.stateTimer <= 0) {
          v.state = 'idle';
          v.stateTimer = 1.0;
          v.cheerJump = 0;
        }
        return;
      }
      v.cheerJump = 0;

      // 4) 山火应急挥手求雨状态
      if (sim.activeFireCount > 0 && (v.x > 1350 || v.role === 'farmer')) {
        v.state = 'panic';
        v.facing = 1;
        v.vx *= Math.pow(0.01, dt);
        return;
      } else if (v.state === 'panic') {
        v.state = 'idle';
        v.stateTimer = 0.6;
      }

      // 5) 主日常状态机
      if (v.state === 'idle') {
        v.vx *= Math.pow(0.005, dt);
        v.stateTimer -= dt;
        if (v.stateTimer <= 0) {
          this.pickNextTask(v);
        }
      } else if (v.state === 'walk' || v.state === 'carry') {
        const dx = v.targetX - v.x;
        const speed = v.state === 'carry' ? 36 : localRain ? 54 : 44;
        if (Math.abs(dx) < 6) {
          v.vx = 0;
          if (v.state === 'carry' && v.carryingWheat) {
            // 顺利将金麦捆送回谷仓/风车 -> 触发丰收点数与风车磨面链！
            v.carryingWheat = false;
            this.harvestCount++;
            this.addProsperity(1.2, v.x, v.y - 30, 'wheat');
            if (this.ecology && Math.abs(v.x - lm.windmillX) < 42) {
              this.ecology.deliverWheatToWindmill();
            }
            if (sim.audio && this.harvestCount % 2 === 1) sim.audio.playWishChime();
            v.state = 'idle';
            v.stateTimer = 1.4 + Math.random() * 1.4;
          } else if (v.state === 'carry' && v.carryingFlour) {
            // 面包师将奶油面粉袋背回烘焙小屋 -> 点燃烤炉暖香！
            v.carryingFlour = false;
            if (this.ecology) this.ecology.deliverFlourToBakery();
            v.state = 'cheer';
            v.stateTimer = 1.4;
          } else if (v.fetchingFlour) {
            // 面包师到达风车门口，扛起一袋面粉往烘焙屋回走！
            v.fetchingFlour = false;
            if (this.ecology && this.ecology.takeFlourSack()) {
              v.carryingFlour = true;
              v.state = 'carry';
              v.targetX = lm.bakeryX + 8;
            } else {
              v.state = 'idle';
              v.stateTimer = 1.4;
            }
          } else if (v.targetSaltPool) {
            // 夏日渔夫来到滩涂采收晒好的海盐晶簇！
            if (this.seasonal && this.seasonal.harvestSaltPool(v.targetSaltPool)) {
              v.state = 'cheer';
              v.stateTimer = 1.4;
              v.wish = { type: 'heart', timer: 2.0, maxTimer: 2.0 };
            } else {
              v.state = 'idle';
              v.stateTimer = 1.2;
            }
            v.targetSaltPool = null;
          } else if (v.targetLeafPile) {
            // 秋日牧童/村民扑进红叶堆开心踢叶子欢呼！
            if (this.seasonal && this.seasonal.kickLeafPile(v.targetLeafPile, true)) {
              v.state = 'cheer';
              v.stateTimer = 1.6;
              v.wish = { type: 'heart', timer: 2.2, maxTimer: 2.2 };
            } else {
              v.state = 'idle';
              v.stateTimer = 1.0;
            }
            v.targetLeafPile = null;
          } else if (v.skatePuddle) {
            // 冬日踏上镜面小冰洼愉快滑行转圈！
            if (this.seasonal && !this.seasonal.isPuddleUnsafe(v.skatePuddle)) {
              v.state = 'skate';
              v.stateTimer = 4.2 + Math.random() * 2.5;
              v.skatePhase = Math.random() * Math.PI * 2;
            } else {
              v.skatePuddle = null;
              v.state = 'idle';
              v.stateTimer = 1.0;
            }
          } else if (v.targetWheat) {
            v.state = 'harvest';
            v.stateTimer = 1.5;
          } else if (v.role === 'fisher' && v.x < 640) {
            v.state = 'fish';
            v.facing = -1;
            v.stateTimer = 5.0 + Math.random() * 4.0;
          } else {
            v.state = 'idle';
            v.stateTimer = 1.6 + Math.random() * 2.5;
          }
        } else {
          const dir = dx > 0 ? 1 : -1;
          v.facing = dir;
          v.vx = dir * speed;
          v.x += v.vx * dt;
          const prevStep = Math.floor(v.walkCycle / Math.PI);
          v.walkCycle += dt * (speed * 0.22);
          if (Math.floor(v.walkCycle / Math.PI) !== prevStep && this.seasonal && sim.groundSnow > 0.35) {
            this.seasonal.recordSnowFootprint(v.x, v.y, v.facing, false);
          }
        }
      } else if (v.state === 'harvest') {
        v.vx = 0;
        v.stateTimer -= dt;
        if (v.stateTimer <= 0) {
          if (v.targetWheat && v.targetWheat.growth > 0.60) {
            // 温和收割：麦穗回落至 0.44 留茬，继续享受日光与雨水循环生长
            v.targetWheat.growth = 0.44;
            v.carryingWheat = true;
            v.targetWheat = null;
            v.state = 'carry';
            v.targetX = Math.abs(v.x - lm.barnX) < Math.abs(v.x - lm.windmillX) ? lm.barnX + 4 : lm.windmillX - 6;
          } else {
            v.targetWheat = null;
            v.state = 'idle';
            v.stateTimer = 1.0;
          }
        }
      } else if (v.state === 'fish') {
        v.vx = 0;
        v.facing = -1;
        v.stateTimer -= dt;
        // 钓鱼时偶有活蹦乱跳的小银鱼跃出水面
        if (Math.random() < dt * 0.22) {
          this.spawnFloater(v.x - 24, sim.getSeaY() - 6, 'fish');
          this.addProsperity(0.6);
        }
        if (v.stateTimer <= 0) {
          v.state = 'walk';
          v.targetX = 760 + Math.random() * 260;
        }
      } else if (v.state === 'skate') {
        const pd = v.skatePuddle;
        if (!pd || !this.seasonal || this.seasonal.isPuddleUnsafe(pd)) {
          // 拖低太阳烤裂冰面 -> 溜冰小人吓得一跳慌忙逃回安全小径！
          v.skatePuddle = null;
          v.state = 'walk';
          v.targetX = clamp(v.x + (v.x < 1400 ? -64 : 64), 900, 1860);
          v.cheerJump = 7.5;
          v.wish = { type: 'wind', timer: 1.6, maxTimer: 1.6 };
        } else {
          v.stateTimer -= dt;
          v.skatePhase += dt * 2.6;
          const prevX = v.x;
          const sx = pd.x + Math.cos(v.skatePhase) * (pd.rx * 0.66);
          const sy = pd.y + Math.sin(v.skatePhase * 2) * (pd.ry * 0.56);
          v.facing = sx >= prevX ? 1 : -1;
          v.x = sx;
          v.y += (sy - v.y) * Math.min(1, dt * 8.0);
          v.walkCycle += dt * 4.5;
          if (Math.random() < dt * 4.5) {
            this.seasonal.addSkateMark(pd, sx, sy, v.skatePhase);
          }
          if (v.stateTimer <= 0) {
            v.skatePuddle = null;
            v.state = 'walk';
            v.targetX = clamp(pd.x + (Math.random() < 0.5 ? -58 : 58), 920, 1850);
          }
          return;
        }
      }

      v.x = clamp(v.x, 588, 1925);
      // 走向草坡落叶堆或镜面冰洼时，平滑向目标 Y 贴坡过渡，走完自然回归主小径
      const basePathY = this.getWalkY(v.x, v.role === 'fisher' && v.x < 720);
      const customTargetY = v.targetLeafPile
        ? v.targetLeafPile.y
        : v.skatePuddle
          ? v.skatePuddle.y
          : basePathY;
      v.y += (customTargetY - v.y) * Math.min(1, dt * 5.0);
    }

    pickNextTask(v) {
      const sim = this.sim;
      const lm = sim.config.landmarks;

      // 农夫优先寻找成熟的金麦田收割
      if (v.role === 'farmer') {
        const ripeList = sim.wheat.filter((w) => w.growth > 0.72 && w.snow < 0.35);
        if (ripeList.length > 0) {
          const pick = ripeList[Math.floor(Math.random() * ripeList.length)];
          v.targetWheat = pick;
          v.targetX = pick.x;
          v.state = 'walk';
          return;
        }
      }

      // v1.8.2 秋季草坡红叶堆踢叶玩耍 & 冬季镜面冰洼滑冰（牧童/面包师/农夫优先体验）
      if (this.seasonal && v.role !== 'fisher' && v.role !== 'keeper') {
        const pile = this.seasonal.getPlayableLeafPile(v.x, 220);
        if (pile && Math.random() < 0.65) {
          v.targetWheat = null;
          v.targetLeafPile = pile;
          v.targetX = pile.x;
          v.state = 'walk';
          return;
        }
        const skatersNow = this.villagers.filter((u) => u.state === 'skate' || u.skatePuddle).length;
        if (skatersNow < 2) {
          const puddle = this.seasonal.getSkatablePuddle(v.x, 200);
          if (puddle && Math.random() < 0.55) {
            v.targetWheat = null;
            v.skatePuddle = puddle;
            v.targetX = puddle.x;
            v.state = 'walk';
            return;
          }
        }
      }

      // 渔夫在木栈码头钓鱼、采收夏日晒好的海盐潮池与村口小桥间悠然往返
      if (v.role === 'fisher') {
        v.targetWheat = null;
        const saltPool = this.seasonal && this.seasonal.getHarvestableSaltPool ? this.seasonal.getHarvestableSaltPool() : null;
        if (saltPool) {
          v.targetSaltPool = saltPool;
          v.targetX = 636;
          v.state = 'walk';
          return;
        }
        if (v.x > 660) {
          v.targetX = 596 + Math.random() * 28; // 走上木栈码头垂钓
        } else {
          v.targetX = lm.bridgeX + (Math.random() - 0.5) * 140;
        }
        v.state = 'walk';
        return;
      }

      // 面包师：风车有面粉袋时，立刻跨桥前往风车背面粉回烘焙屋烤面包！
      if (v.role === 'baker') {
        if (this.ecology && this.ecology.flourSacks > 0 && this.buildProgress.bakery >= 0.95) {
          v.fetchingFlour = true;
          v.targetX = lm.windmillX - 18;
          v.state = 'walk';
          return;
        }
        const spots = [lm.bakeryX - 18, lm.bakeryX + 26, lm.bridgeX, lm.cottageX - 10];
        v.targetX = spots[Math.floor(Math.random() * spots.length)];
        v.state = 'walk';
        return;
      }

      // 守灯人：商船靠港时优先赶到码头岸边迎接贸易！
      if (v.role === 'keeper') {
        if (this.ecology && this.ecology.isShipDocked()) {
          v.targetX = 720;
          v.state = 'walk';
          return;
        }
        const spots = [lm.lighthouseX - 12, lm.lighthouseX + 28, 725, lm.bakeryX + 10];
        v.targetX = spots[Math.floor(Math.random() * spots.length)];
        v.state = 'walk';
        return;
      }

      // 钟楼守望者在风车与山坡钟楼间漫步
      if (v.role === 'ringer') {
        const spots = [lm.bellTowerX - 24, lm.bellTowerX + 18, lm.windmillX + 12];
        v.targetX = spots[Math.floor(Math.random() * spots.length)];
        v.state = 'walk';
        return;
      }

      // v1.9.0 暴雨或大风时，若石桥风雨廊已建成，村民乐意前往桥头木铃廊下避雨观雨！
      const shelter = sim.climate && sim.climate.getBridgeShelterSpot ? sim.climate.getBridgeShelterSpot() : null;
      if (shelter && (sim.rainAudioLevel > 0.22 || Math.abs(sim.wind) > 85) && Math.random() < 0.58) {
        v.targetX = Math.random() < 0.5 ? shelter.x : shelter.x2;
        v.state = 'walk';
        return;
      }

      // 牧童/村童在农舍、谷仓、石桥与风车间自由闲逛
      const wanderSpots = [lm.bridgeX, lm.cottageX - 15, lm.cottageX + 40, lm.barnX, lm.windmillX - 16];
      v.targetX = wanderSpots[Math.floor(Math.random() * wanderSpots.length)] + (Math.random() - 0.5) * 45;
      v.state = 'walk';
    }

    updateSheep(dt) {
      const nightRest = this.sim.nightFactor > 0.58;
      for (let i = 0; i < this.sheep.length; i++) {
        const s = this.sheep[i];
        if (nightRest) {
          s.state = 'rest';
          continue;
        }
        s.timer -= dt;
        if (s.state === 'walk') {
          const dx = s.targetX - s.x;
          if (Math.abs(dx) < 4) {
            s.state = 'graze';
            s.timer = 2.5 + Math.random() * 4.0;
          } else {
            const dir = dx > 0 ? 1 : -1;
            s.facing = dir;
            s.x += dir * 16 * dt;
            const prevStepS = Math.floor(s.walkPhase / Math.PI);
            s.walkPhase += dt * 5.5;
            if (Math.floor(s.walkPhase / Math.PI) !== prevStepS && this.seasonal && this.sim.groundSnow > 0.35) {
              this.seasonal.recordSnowFootprint(s.x, this.sim.getGroundY(s.x) + s.depthY, s.facing, true);
            }
          }
        } else if (s.timer <= 0) {
          if (Math.random() < 0.55) {
            s.state = 'walk';
            s.targetX = clamp(s.homeX + (Math.random() - 0.5) * 140, 1340, 1780);
            s.timer = 5.0;
          } else {
            s.state = Math.random() < 0.7 ? 'graze' : 'rest';
            s.timer = 2.5 + Math.random() * 3.5;
          }
        }
      }
    }

    updateSeagulls(dt) {
      const sim = this.sim;
      for (let i = 0; i < this.seagulls.length; i++) {
        const g = this.seagulls[i];
        g.x += (g.vx + sim.wind * 0.18) * dt;
        g.y = g.baseY + Math.sin(sim.time * 1.4 + g.phase) * 24;
        if (g.x > 1450) {
          g.x = -40;
          g.baseY = 180 + Math.random() * 190;
        } else if (g.x < -60) {
          g.x = 1420;
        }
      }
    }

    updateFloaters(dt) {
      for (let i = this.floaters.length - 1; i >= 0; i--) {
        const f = this.floaters[i];
        f.life -= dt;
        if (f.life <= 0) {
          this.floaters.splice(i, 1);
          continue;
        }
        f.x += (f.vx + this.sim.wind * 0.08) * dt;
        f.y += f.vy * dt;
        if (f.type === 'dust' || f.type === 'petal') {
          f.vy += 38 * dt;
        }
      }
    }

    // ==================== 预烘焙清透吉卜力水彩扩建建筑图章 ====================

    /** Lv.1 扩建：清透水彩海畔烘焙小屋（暖黄条纹遮阳篷 + 温暖壁炉砖窗 + 蓝绿木门） */
    bakeBakerySprite() {
      const W = 152;
      const H = 136;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const ctx = c.getContext('2d');
      const cx = 76;
      const by = 112;
      const ink = 'rgba(82, 58, 42, 0.58)';

      // 柔和草地投影
      const sh = ctx.createRadialGradient(cx + 4, by + 2, 8, cx + 4, by + 2, 42);
      sh.addColorStop(0, 'rgba(46, 82, 58, 0.26)');
      sh.addColorStop(1, 'rgba(46, 82, 58, 0)');
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.ellipse(cx + 4, by + 2, 42, 9.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 砖砌小烤炉烟囱
      ctx.fillStyle = '#c8bfb0';
      ctx.fillRect(cx - 24, by - 58, 9, 24);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.0;
      ctx.strokeRect(cx - 24, by - 58, 9, 24);
      ctx.fillStyle = '#8b7f72';
      ctx.fillRect(cx - 26, by - 61, 13, 3.5);

      // 暖杏奶油墙体
      const wGrad = ctx.createLinearGradient(cx - 29, by - 34, cx + 29, by + 2);
      wGrad.addColorStop(0, '#fffcf2');
      wGrad.addColorStop(0.6, '#f8ebd2');
      wGrad.addColorStop(1, '#e4d3b6');
      ctx.fillStyle = wGrad;
      ctx.fillRect(cx - 28, by - 33, 56, 35);

      // 屋檐下通透靛紫斜影
      ctx.fillStyle = 'rgba(98, 108, 144, 0.24)';
      ctx.fillRect(cx - 28, by - 33, 56, 7.5);
      // 暖石墙基
      ctx.fillStyle = '#c2b8a6';
      ctx.fillRect(cx - 28.5, by - 4, 57, 6);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.05;
      ctx.strokeRect(cx - 28, by - 33, 56, 35);

      // 柔和橄榄绿木门
      ctx.fillStyle = '#68927c';
      ctx.beginPath();
      ctx.moveTo(cx - 19, by + 2);
      ctx.lineTo(cx - 19, by - 14);
      ctx.arc(cx - 13, by - 14, 6, Math.PI, 0);
      ctx.lineTo(cx - 7, by + 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.0;
      ctx.stroke();

      // 右侧烘焙大暖光橱窗 + 奶油砖红条纹小遮阳篷！
      ctx.fillStyle = '#ffe998';
      ctx.fillRect(cx + 1, by - 20, 20, 12);
      ctx.strokeStyle = '#744e32';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(cx + 1, by - 20, 20, 12);
      ctx.beginPath();
      ctx.moveTo(cx + 11, by - 20); ctx.lineTo(cx + 11, by - 8);
      ctx.stroke();

      // 5道法式手绘条纹遮阳篷
      for (let s = 0; s < 5; s++) {
        ctx.fillStyle = s % 2 === 0 ? '#d86c50' : '#fff9ea';
        ctx.beginPath();
        ctx.moveTo(cx - 1 + s * 4.8, by - 24);
        ctx.lineTo(cx + 3.8 + s * 4.8, by - 24);
        ctx.lineTo(cx + 4.4 + s * 4.8, by - 17);
        ctx.lineTo(cx - 1.6 + s * 4.8, by - 17);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = ink;
      ctx.lineWidth = 0.85;
      ctx.strokeRect(cx - 1.2, by - 24, 24.4, 7);

      // 温暖蜜糖赭红坡顶（与农舍呼应，略偏柔和橘棕）
      const rGrad = ctx.createLinearGradient(cx - 34, by - 60, cx + 34, by - 30);
      rGrad.addColorStop(0, '#e89660');
      rGrad.addColorStop(0.55, '#cf7248');
      rGrad.addColorStop(1, '#a85238');
      ctx.fillStyle = rGrad;
      ctx.beginPath();
      ctx.moveTo(cx - 36, by - 30);
      ctx.quadraticCurveTo(cx - 17, by - 46, cx, by - 62);
      ctx.quadraticCurveTo(cx + 17, by - 46, cx + 36, by - 30);
      ctx.quadraticCurveTo(cx, by - 33.5, cx - 36, by - 30);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.25;
      ctx.stroke();

      return { canvas: c, anchorX: cx, anchorY: by, chimneyX: -20, chimneyY: -62 };
    }

    /** Lv.2 扩建：宫崎骏风红白海岸小灯塔（俯瞰港湾，阴雨夜幕下自动扫射温暖光柱） */
    bakeLighthouseSprite() {
      const W = 112;
      const H = 176;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const ctx = c.getContext('2d');
      const cx = 56;
      const by = 154;
      const ink = 'rgba(74, 54, 40, 0.58)';

      // 草坡投影
      const sh = ctx.createRadialGradient(cx + 5, by + 2, 6, cx + 5, by + 2, 28);
      sh.addColorStop(0, 'rgba(42, 74, 56, 0.28)');
      sh.addColorStop(1, 'rgba(42, 74, 56, 0)');
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.ellipse(cx + 5, by + 2, 28, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      // 灯塔锥形塔身（象牙白 + 两道经典珊瑚红横带）
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx - 17, by + 2);
      ctx.lineTo(cx - 10, by - 88);
      ctx.lineTo(cx + 10, by - 88);
      ctx.lineTo(cx + 17, by + 2);
      ctx.closePath();

      const tGrad = ctx.createLinearGradient(cx - 17, 0, cx + 17, 0);
      tGrad.addColorStop(0, '#fffdf7');
      tGrad.addColorStop(0.58, '#f5ecd9');
      tGrad.addColorStop(1, '#d2c7b4');
      ctx.fillStyle = tGrad;
      ctx.fill();
      ctx.clip();

      // 两道珊瑚红海港饰带
      ctx.fillStyle = '#cf5e44';
      ctx.fillRect(cx - 20, by - 68, 40, 16);
      ctx.fillRect(cx - 20, by - 36, 40, 16);
      // 右侧柔和圆柱背光冷影
      ctx.fillStyle = 'rgba(76, 88, 118, 0.18)';
      ctx.fillRect(cx + 4, by - 92, 18, 98);
      ctx.restore();

      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(cx - 17, by + 2);
      ctx.lineTo(cx - 10, by - 88);
      ctx.lineTo(cx + 10, by - 88);
      ctx.lineTo(cx + 17, by + 2);
      ctx.closePath();
      ctx.stroke();

      // 观景铁艺露台
      ctx.fillStyle = '#526570';
      ctx.fillRect(cx - 15, by - 91, 30, 4.5);
      ctx.strokeStyle = '#3f505a';
      ctx.lineWidth = 1.0;
      ctx.strokeRect(cx - 14, by - 98, 28, 7);

      // 暖光灯室玻璃
      const lg = ctx.createRadialGradient(cx, by - 103, 2, cx, by - 103, 18);
      lg.addColorStop(0, 'rgba(255, 242, 174, 0.85)');
      lg.addColorStop(1, 'rgba(255, 242, 174, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(cx, by - 103, 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fff0a8';
      ctx.fillRect(cx - 8, by - 110, 16, 13);
      ctx.strokeStyle = '#4e3c30';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(cx - 8, by - 110, 16, 13);

      // 珊瑚红圆顶灯帽 + 铜风标
      ctx.fillStyle = '#c85840';
      ctx.beginPath();
      ctx.moveTo(cx - 11, by - 110);
      ctx.quadraticCurveTo(cx, by - 126, cx + 11, by - 110);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.strokeStyle = '#523c2c';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx, by - 118); ctx.lineTo(cx, by - 128);
      ctx.stroke();

      // 塔底小木门 & 两个小舷窗
      ctx.fillStyle = '#6c492e';
      ctx.beginPath();
      ctx.arc(cx, by - 6, 4.8, Math.PI, 0);
      ctx.lineTo(cx + 4.8, by + 2);
      ctx.lineTo(cx - 4.8, by + 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffe998';
      ctx.beginPath();
      ctx.arc(cx, by - 44, 2.8, 0, Math.PI * 2);
      ctx.arc(cx, by - 76, 2.5, 0, Math.PI * 2);
      ctx.fill();

      return { canvas: c, anchorX: cx, anchorY: by, lampY: -103 };
    }

    /** Lv.2 扩建：路畔丰收果蔬小集棚（青白条纹帆布篷 + 满筐金麦与果蔬） */
    bakeMarketStallSprite() {
      const W = 96;
      const H = 76;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const ctx = c.getContext('2d');
      const cx = 48;
      const by = 60;
      const ink = 'rgba(78, 56, 38, 0.56)';

      ctx.fillStyle = 'rgba(42, 76, 54, 0.24)';
      ctx.beginPath();
      ctx.ellipse(cx + 2, by + 2, 28, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 两根木立柱与木摊桌
      ctx.fillStyle = '#7e5636';
      ctx.fillRect(cx - 21, by - 28, 3.5, 30);
      ctx.fillRect(cx + 17.5, by - 28, 3.5, 30);

      const deskGrad = ctx.createLinearGradient(cx - 24, by - 12, cx + 24, by + 2);
      deskGrad.addColorStop(0, '#c69866');
      deskGrad.addColorStop(1, '#986c42');
      ctx.fillStyle = deskGrad;
      ctx.fillRect(cx - 23, by - 11, 46, 13);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.0;
      ctx.strokeRect(cx - 23, by - 11, 46, 13);

      // 摊面满载的小木筐（金黄面包、红苹果、翠绿生菜）
      const baskets = [
        { x: cx - 13, color: '#e66c54' },
        { x: cx,      color: '#f2c864' },
        { x: cx + 13, color: '#78b460' },
      ];
      for (let i = 0; i < baskets.length; i++) {
        const b = baskets[i];
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(b.x, by - 12.5, 5.2, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = '#a87d4c';
        ctx.fillRect(b.x - 5.5, by - 13, 11, 3.5);
      }

      // 6道晴蓝与奶油白帆布雨篷
      for (let s = 0; s < 6; s++) {
        ctx.fillStyle = s % 2 === 0 ? '#5c9cb0' : '#fffaf0';
        ctx.beginPath();
        ctx.moveTo(cx - 24 + s * 8, by - 36);
        ctx.lineTo(cx - 16 + s * 8, by - 36);
        ctx.lineTo(cx - 15 + s * 8, by - 25);
        ctx.lineTo(cx - 25 + s * 8, by - 25);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.05;
      ctx.strokeRect(cx - 24.5, by - 36, 49, 11);

      return { canvas: c, anchorX: cx, anchorY: by };
    }

    /** Lv.3 扩建：山坡钟楼小塔（石木钟亭 + 摇曳古铜钟 + 随风转动的铜公鸡风向标） */
    bakeBellTowerSprite() {
      const W = 120;
      const H = 180;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const ctx = c.getContext('2d');
      const cx = 60;
      const by = 156;
      const ink = 'rgba(76, 56, 42, 0.58)';

      // 柔和地面投影
      const sh = ctx.createRadialGradient(cx + 5, by + 2, 6, cx + 5, by + 2, 30);
      sh.addColorStop(0, 'rgba(42, 74, 56, 0.28)');
      sh.addColorStop(1, 'rgba(42, 74, 56, 0)');
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.ellipse(cx + 5, by + 2, 30, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 石砌塔座
      const baseGrad = ctx.createLinearGradient(cx - 18, by - 64, cx + 18, by + 2);
      baseGrad.addColorStop(0, '#fdf8ea');
      baseGrad.addColorStop(0.6, '#efe3ca');
      baseGrad.addColorStop(1, '#c8baa2');
      ctx.fillStyle = baseGrad;
      ctx.beginPath();
      ctx.moveTo(cx - 18, by + 2);
      ctx.lineTo(cx - 14, by - 66);
      ctx.lineTo(cx + 14, by - 66);
      ctx.lineTo(cx + 18, by + 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // 精致圆形大钟面（暖白表盘 + 指针）
      ctx.fillStyle = '#fffdf4';
      ctx.beginPath();
      ctx.arc(cx, by - 46, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#6e4e34';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, by - 46); ctx.lineTo(cx, by - 51.5);
      ctx.moveTo(cx, by - 46); ctx.lineTo(cx + 4.5, by - 44.5);
      ctx.stroke();

      // 拱门
      ctx.fillStyle = '#754e32';
      ctx.beginPath();
      ctx.arc(cx, by - 8, 5.5, Math.PI, 0);
      ctx.lineTo(cx + 5.5, by + 2);
      ctx.lineTo(cx - 5.5, by + 2);
      ctx.closePath();
      ctx.fill();

      // 开放式木质钟亭四柱
      ctx.fillStyle = '#8b603e';
      ctx.fillRect(cx - 13, by - 94, 3.2, 28);
      ctx.fillRect(cx + 9.8, by - 94, 3.2, 28);
      ctx.fillRect(cx - 16, by - 68, 32, 4);

      // 黛绿铜瓦尖顶
      const spGrad = ctx.createLinearGradient(cx - 18, by - 126, cx + 18, by - 90);
      spGrad.addColorStop(0, '#6ba698');
      spGrad.addColorStop(0.55, '#4c867c');
      spGrad.addColorStop(1, '#34625e');
      ctx.fillStyle = spGrad;
      ctx.beginPath();
      ctx.moveTo(cx - 20, by - 91);
      ctx.quadraticCurveTo(cx - 8, by - 108, cx, by - 128);
      ctx.quadraticCurveTo(cx + 8, by - 108, cx + 20, by - 91);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.15;
      ctx.stroke();

      return { canvas: c, anchorX: cx, anchorY: by, bellY: -89, spireTopY: -128 };
    }

    // ==================== 分层渲染接口（由 valleyRenderer.js 调度） ====================

    /** 在天空层绘制自在滑翔的海岸白海鸥 */
    renderSeagulls(ctx) {
      const t = this.sim.time;
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < this.seagulls.length; i++) {
        const g = this.seagulls[i];
        const flap = Math.sin(t * 5.2 + g.phase) * 5.5;
        ctx.save();
        ctx.translate(g.x, g.y);
        ctx.scale(g.scale, g.scale);
        ctx.strokeStyle = 'rgba(255, 253, 248, 0.92)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(-10, -flap);
        ctx.quadraticCurveTo(-5, -4 - flap * 0.4, 0, 0);
        ctx.quadraticCurveTo(5, -4 - flap * 0.4, 10, -flap);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    /** 收集所有已解锁的村落扩建建筑（含各自屋顶积雪）至统一 anchorY 深度队列 */
    collectEvolvedBuildingItems(queue, ctx, seasonal) {
      const sim = this.sim;
      const lm = sim.config.landmarks;
      const t = sim.time;

      const easeOutBack = (p) => {
        const c1 = 1.5;
        const c3 = c1 + 1;
        return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
      };

      const drawGrowing = (sprite, x, y, prog) => {
        if (prog <= 0.01) return;
        const s = easeOutBack(clamp(prog, 0, 1));
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(lerp(0.85, 1.0, clamp(prog, 0, 1)), Math.max(0.05, s));
        ctx.drawImage(sprite.canvas, -sprite.anchorX, -sprite.anchorY);
        ctx.restore();
      };

      // 1) Lv.2 海岸红白小灯塔 + 引航光柱 + 灯帽积雪
      if (this.buildProgress.lighthouse > 0.01) {
        const lx = lm.lighthouseX;
        const ly = sim.getGroundY(lx) + 6;
        queue.push({
          anchorY: ly,
          tie: 10,
          draw: () => {
            drawGrowing(this.sprites.lighthouse, lx, ly, this.buildProgress.lighthouse);
            if (seasonal) seasonal.renderBuildingSnow(ctx, 'lighthouse');
            if (this.buildProgress.lighthouse >= 0.95) {
              const lampY = ly + this.sprites.lighthouse.lampY;
              const lockTarget = this.ecology ? this.ecology.getLighthouseLockTarget() : null;
              let beamAngle, beamLen, beamAlpha;
              if (lockTarget) {
                beamAngle = Math.atan2(lockTarget.y - lampY, lockTarget.x - lx);
                beamLen = clamp(Math.hypot(lockTarget.x - lx, lockTarget.y - lampY) + 55, 180, 620);
                beamAlpha = clamp(0.24 + sim.rainAudioLevel * 0.35, 0.24, 0.54);
              } else {
                beamAngle = Math.PI + Math.sin(t * 0.85) * 0.48;
                beamLen = lerp(260, 480, sim.nightFactor);
                beamAlpha = clamp(0.10 + sim.rainAudioLevel * 0.35 + sim.nightFactor * 0.34 + (1 - sim.temperature) * 0.10, 0.10, 0.56);
              }
              ctx.save();
              ctx.globalCompositeOperation = 'screen';
              ctx.translate(lx, lampY);
              ctx.rotate(beamAngle);
              const bGrad = ctx.createLinearGradient(0, 0, beamLen, 0);
              bGrad.addColorStop(0, `rgba(255, 244, 178, ${beamAlpha.toFixed(3)})`);
              bGrad.addColorStop(1, 'rgba(255, 244, 178, 0)');
              ctx.fillStyle = bGrad;
              ctx.beginPath();
              ctx.moveTo(0, 0);
              ctx.lineTo(beamLen, -36);
              ctx.lineTo(beamLen, 36);
              ctx.closePath();
              ctx.fill();
              ctx.restore();
            }
          },
        });
      }

      // 2) Lv.1 海岸烘焙小屋 + 屋顶雪 + 烤炉橱窗暖光
      if (this.buildProgress.bakery > 0.01) {
        const bx = lm.bakeryX;
        const by = sim.getGroundY(bx) + 8;
        queue.push({
          anchorY: by,
          tie: 10,
          draw: () => {
            drawGrowing(this.sprites.bakery, bx, by, this.buildProgress.bakery);
            if (seasonal) seasonal.renderBuildingSnow(ctx, 'bakery');
            if (this.buildProgress.bakery >= 0.95 && this.ecology && this.ecology.bakeryOvenTimer > 0) {
              const gx = lm.bakeryX + 11;
              const gy = sim.getGroundY(lm.bakeryX) - 6;
              const glow = 0.35 + 0.12 * Math.sin(t * 6);
              const g = ctx.createRadialGradient(gx, gy, 2, gx, gy, 28);
              g.addColorStop(0, `rgba(255, 224, 128, ${glow.toFixed(3)})`);
              g.addColorStop(1, 'rgba(255, 224, 128, 0)');
              ctx.fillStyle = g;
              ctx.beginPath();
              ctx.arc(gx, gy, 28, 0, Math.PI * 2);
              ctx.fill();
            }
          },
        });
      }

      // 3) Lv.1 农舍与谷仓上空的庆典水彩彩旗串
      if (this.buntingProgress > 0.05) {
        const byAnchor = Math.min(sim.getGroundY(lm.cottageX) + 10, sim.getGroundY(lm.barnX) + 12) - 1;
        queue.push({
          anchorY: byAnchor,
          tie: 8,
          draw: () => {
            this.drawVillageBunting(ctx, lm.cottageX + 34, sim.getGroundY(lm.cottageX) - 34, lm.barnX - 24, sim.getGroundY(lm.barnX) - 24, this.buntingProgress);
          },
        });
      }

      // 4) Lv.3 山坡风向钟楼 + 摇曳铜钟 + 风向标 + 尖顶雪
      if (this.buildProgress.bellTower > 0.01) {
        const tx = lm.bellTowerX;
        const ty = sim.getGroundY(tx) + 6;
        const p = this.buildProgress.bellTower;
        queue.push({
          anchorY: ty,
          tie: 10,
          draw: () => {
            drawGrowing(this.sprites.bellTower, tx, ty, p);
            if (seasonal) seasonal.renderBuildingSnow(ctx, 'bellTower');
            if (p >= 0.95) {
              const bellSwing = clamp(sim.wind * 0.0014, -0.25, 0.25) + Math.sin(t * 2.4) * 0.06;
              ctx.save();
              ctx.translate(tx, ty + this.sprites.bellTower.bellY);
              ctx.rotate(bellSwing);
              ctx.fillStyle = '#c89b48';
              ctx.beginPath();
              ctx.moveTo(-4, 0);
              ctx.lineTo(4, 0);
              ctx.lineTo(6.5, 11);
              ctx.lineTo(-6.5, 11);
              ctx.closePath();
              ctx.fill();
              ctx.restore();

              const dir = sim.wind >= 0 ? 1 : -1;
              ctx.save();
              ctx.translate(tx, ty + this.sprites.bellTower.spireTopY);
              ctx.strokeStyle = '#5c422c';
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.moveTo(0, 2); ctx.lineTo(0, -14);
              ctx.moveTo(-10, -10); ctx.lineTo(10, -10);
              ctx.stroke();
              ctx.fillStyle = '#e8b648';
              ctx.beginPath();
              ctx.moveTo(dir * 11, -10);
              ctx.lineTo(dir * 5, -13);
              ctx.lineTo(dir * 5, -7);
              ctx.closePath();
              ctx.fill();
              ctx.restore();
            }
          },
        });
      }
    }

    renderEvolvedStructures(ctx, seasonal) {
      const q = [];
      this.collectEvolvedBuildingItems(q, ctx, seasonal);
      q.sort((a, b) => a.anchorY - b.anchorY || a.tie - b.tie);
      for (let i = 0; i < q.length; i++) q[i].draw();
    }

    drawVillageBunting(ctx, x1, y1, x2, y2, alpha) {
      const t = this.sim.time;
      const windSway = clamp(this.sim.wind * 0.025, -8, 8);
      const mx = (x1 + x2) * 0.5 + windSway * 0.4;
      const my = (y1 + y2) * 0.5 + 18 + Math.sin(t * 3.0) * 1.6;
      const flagColors = ['#e06a4e', '#f5cb5c', '#69a8b8', '#82b668', '#f29cb0'];

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = 'rgba(96, 74, 54, 0.52)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(mx, my, x2, y2);
      ctx.stroke();

      const count = 9;
      for (let i = 1; i < count; i++) {
        const f = i / count;
        const u = 1 - f;
        const px = u * u * x1 + 2 * u * f * mx + f * f * x2;
        const py = u * u * y1 + 2 * u * f * my + f * f * y2;
        const flutter = Math.sin(t * 6.0 + i) * 1.8 + windSway * 0.25;
        ctx.fillStyle = flagColors[i % flagColors.length];
        ctx.beginPath();
        ctx.moveTo(px - 4, py);
        ctx.lineTo(px + 4, py);
        ctx.lineTo(px + flutter, py + 8.5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    drawPathLantern(ctx, x, y, scale, glow) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);

      ctx.fillStyle = 'rgba(42, 72, 54, 0.22)';
      ctx.beginPath();
      ctx.ellipse(1, 1.5, 6, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // 轻微灯芯内晕（主夜光晕统一由 Layer 5 renderVillageLights 控制，避免双层叠加过曝）
      const innerA = glow * 0.34 * (1 - this.sim.nightFactor * 0.45);
      const lg = ctx.createRadialGradient(0, -14, 1, 0, -14, 10);
      lg.addColorStop(0, `rgba(255, 206, 108, ${innerA.toFixed(3)})`);
      lg.addColorStop(1, 'rgba(255, 206, 108, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(0, -14, 10, 0, Math.PI * 2);
      ctx.fill();

      // 古朴石灯柱与小帽
      ctx.fillStyle = '#b4ab9c';
      ctx.fillRect(-2, -12, 4, 13);
      ctx.fillStyle = '#ffe896';
      ctx.fillRect(-3, -17, 6, 5.5);
      ctx.fillStyle = '#8b847a';
      ctx.beginPath();
      ctx.moveTo(-5.5, -17);
      ctx.lineTo(0, -21);
      ctx.lineTo(5.5, -17);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    drawSnowman(ctx, x, y, p) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(p, p);
      ctx.fillStyle = 'rgba(72, 98, 118, 0.22)';
      ctx.beginPath();
      ctx.ellipse(1, 2, 10, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fafdff';
      ctx.strokeStyle = 'rgba(116, 138, 158, 0.45)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(0, -5, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, -15, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 小红围巾与胡萝卜鼻
      ctx.fillStyle = '#d85c44';
      ctx.fillRect(-5, -11.5, 10, 2.5);
      ctx.fillRect(2, -11, 2.2, 6);
      ctx.fillStyle = '#eb8a38';
      ctx.beginPath();
      ctx.moveTo(2, -15); ctx.lineTo(7, -14.2); ctx.lineTo(2, -13.4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    /** 收集村民、牧羊、路前果蔬棚、石灯笼路灯、秋夜篝火与小雪人至统一 anchorY 深度队列 */
    collectLivingActorItems(queue, ctx, mistStamp) {
      this._mistStamp = mistStamp || null;
      const sim = this.sim;
      const lm = sim.config.landmarks;

      // 1) 活体村民
      for (let i = 0; i < this.villagers.length; i++) {
        const v = this.villagers[i];
        if (!v.restingIndoors) {
          queue.push({ anchorY: v.y, tie: 20, draw: () => this.drawVillager(ctx, v) });
        }
      }

      // 2) 草坡小白羊
      for (let i = 0; i < this.sheep.length; i++) {
        const s = this.sheep[i];
        const sy = sim.getGroundY(s.x) + s.depthY;
        queue.push({ anchorY: sy, tie: 18, draw: () => this.drawSingleSheep(ctx, s, sy) });
      }

      // 3) Lv.2 路前丰收果蔬小集棚
      if (this.buildProgress.stall > 0.01) {
        const sx = lm.stallX;
        const sy = sim.getGroundY(sx) + 48;
        const prog = clamp(this.buildProgress.stall, 0, 1);
        queue.push({
          anchorY: sy,
          tie: 15,
          draw: () => {
            const c1 = 1.5;
            const c3 = c1 + 1;
            const scY = 1 + c3 * Math.pow(prog - 1, 3) + c1 * Math.pow(prog - 1, 2);
            const sp = this.sprites.stall;
            ctx.save();
            ctx.translate(sx, sy);
            ctx.scale(lerp(0.85, 1.0, prog), Math.max(0.05, scY));
            ctx.drawImage(sp.canvas, -sp.anchorX, -sp.anchorY);
            ctx.restore();
          },
        });
      }

      // 4) Lv.3 乡间小径石灯笼路灯
      if (this.lanternProgress > 0.05) {
        const lanternXs = [928, 1044, 1308, 1595, 1806];
        const glowBoost = clamp(0.28 + sim.rainAudioLevel * 0.65 + (0.5 - sim.temperature) * 0.5, 0.25, 0.95);
        for (let i = 0; i < lanternXs.length; i++) {
          const lx = lanternXs[i];
          const ly = sim.getPathY(lx) + 14;
          queue.push({
            anchorY: ly,
            tie: 16,
            draw: () => this.drawPathLantern(ctx, lx, ly, this.lanternProgress, glowBoost),
          });
        }
      }

      // 5) 金秋村落广场丰收篝火
      if (this.seasonal && this.seasonal.bonfirePresence > 0.04) {
        queue.push({
          anchorY: this.seasonal.bonfireY,
          tie: 17,
          draw: () => this.seasonal.renderAutumnBonfire(ctx, this._mistStamp || null),
        });
      }

      // 5b) v1.9.3 村落常驻手绘小橘猫（参与全图真实 Y-Sort 遮挡排序）
      if (this.cat) {
        queue.push({
          anchorY: this.cat.y,
          tie: 21,
          draw: () => this.drawVillageCat(ctx, this.cat),
        });
      }

      // 6) 飘雪天小雪人
      if (this.snowman && this.snowman.progress > 0.05) {
        const smx = this.snowman.x;
        const smy = sim.getGroundY(smx) + 12;
        const smp = this.snowman.progress;
        queue.push({
          anchorY: smy,
          tie: 16,
          draw: () => this.drawSnowman(ctx, smx, smy, smp),
        });
      }
    }

    /** 兼容入口：独立绘制村落角色与前景设施 */
    renderLivingActors(ctx, mistStamp) {
      const drawQueue = [];
      this.collectLivingActorItems(drawQueue, ctx, mistStamp);
      drawQueue.sort((a, b) => a.anchorY - b.anchorY || a.tie - b.tie);
      for (let i = 0; i < drawQueue.length; i++) {
        drawQueue[i].draw();
      }
      this.renderFloaters(ctx);
    }

    drawSingleSheep(ctx, s, gy) {
      const t = this.sim.time;
      const bob = s.state === 'walk' ? Math.abs(Math.sin(s.walkPhase)) * 2.2 : 0;

        ctx.save();
        ctx.translate(s.x, gy - bob);
        ctx.scale(s.facing, 1);

        // 柔和草影
        ctx.fillStyle = 'rgba(38, 72, 52, 0.24)';
        ctx.beginPath();
        ctx.ellipse(0, 2 + bob, 11, 3.4, 0, 0, Math.PI * 2);
        ctx.fill();

        // 小细腿
        ctx.strokeStyle = '#5a4a3c';
        ctx.lineWidth = 1.6;
        const legOff = s.state === 'walk' ? Math.sin(s.walkPhase) * 2.5 : 0;
        ctx.beginPath();
        ctx.moveTo(-5, -4); ctx.lineTo(-5 - legOff, 1.5);
        ctx.moveTo(4, -4);  ctx.lineTo(4 + legOff, 1.5);
        ctx.stroke();

        // 蓬松奶油白羊毛身（4圆软绒簇）
        ctx.fillStyle = '#fffdf5';
        ctx.strokeStyle = 'rgba(104, 92, 76, 0.35)';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.arc(-4.5, -8, 5.2, 0, Math.PI * 2);
        ctx.arc(1.5, -9, 5.8, 0, Math.PI * 2);
        ctx.arc(5.5, -7.5, 4.4, 0, Math.PI * 2);
        ctx.fill();

        // 低头吃草或抬头张望的小黑脸
        const headY = s.state === 'graze' ? -3.5 + Math.sin(t * 4 + s.seed) * 1.0 : -9.5;
        const headX = s.state === 'graze' ? 10.5 : 9.5;
        ctx.fillStyle = '#5c4d40';
        ctx.beginPath();
        ctx.ellipse(headX, headY, 3.6, 2.8, s.state === 'graze' ? 0.5 : 0, 0, Math.PI * 2);
        ctx.fill();

        // 冬季小绵羊呼出的可爱微小白气
        if (this.sim.temperature < 0.34 && Math.sin(t * 2.0 + s.seed) > 0.5) {
          const bp = (Math.sin(t * 2.0 + s.seed) - 0.5) / 0.5;
          ctx.fillStyle = `rgba(255, 255, 255, ${(0.48 * (1 - bp)).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(headX + 4 + bp * 4, headY - 1 - bp * 3, 1.5 + bp * 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
    }

    /** 清透手绘吉卜力小人（草帽/贝雷帽/渔夫帽 + 随风飘扬围巾 + 撑伞/收割/扛麦/钓鱼/护帽动作 + 象形心愿气泡） */
    drawVillager(ctx, v) {
      const sim = this.sim;
      const t = sim.time;
      const highWind = Math.abs(sim.wind) > 105;
      const windLean = clamp(sim.wind * 0.0014, -0.22, 0.22);
      const isWalking = v.state === 'walk' || v.state === 'carry';
      const stepBob = isWalking ? Math.abs(Math.sin(v.walkCycle)) * 2.4 : 0;
      const bendDown = v.state === 'harvest' ? Math.sin(t * 7 + v.seed) * 0.14 + 0.32 : 0;

      ctx.save();
      ctx.translate(v.x, v.y);

      // 1) 脚底贴地草影
      ctx.fillStyle = 'rgba(42, 72, 52, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 1.5, 7.5, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();

      // 2) 小人主体（包含跳跃、步行起伏与迎风微倾）
      ctx.save();
      ctx.translate(0, -v.cheerJump - stepBob);
      ctx.rotate(windLean * 0.55 + bendDown * v.facing);
      ctx.scale(v.facing, 1);

      const legSwing = isWalking ? Math.sin(v.walkCycle) * 4.2 : 0;

      // 迈步双腿
      ctx.strokeStyle = v.style.pants;
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-2, -8); ctx.lineTo(-2 - legSwing, 0.5);
      ctx.moveTo(2, -8);  ctx.lineTo(2 + legSwing, 0.5);
      ctx.stroke();

      // v1.8.0 村民四季换装：夏轻凉浅衣无围巾 / 春清透外套 / 秋暖棕厚衣配围巾 / 冬厚斗篷+绒毛领+毛线球帽！
      const sw = sim.getSeasonWeights();
      const isWinterWear = sw.winter > 0.48 || sim.temperature < 0.30;
      const isSummerWear = sw.summer > 0.48 && sim.temperature > 0.56;
      const isAutumnWear = sw.autumn > 0.48 && !isWinterWear;

      const summerCoatMap = {
        farmer: '#8cc276', fisher: '#6fb4cc', shepherd: '#f2b878',
        baker: '#fff4da', keeper: '#f0cf72', ringer: '#a89ec8',
      };
      const winterCoatMap = {
        farmer: '#3d634a', fisher: '#2f4e68', shepherd: '#9e4438',
        baker: '#a8643e', keeper: '#9c6c28', ringer: '#4c4268',
      };
      const coatColor = isWinterWear
        ? (winterCoatMap[v.role] || v.style.coat)
        : isSummerWear
          ? (summerCoatMap[v.role] || v.style.coat)
          : v.style.coat;

      // 外套/斗篷剪裁（冬装略宽厚且带奶油绒毛下摆，夏装轻巧收腰露浅白衬衫领）
      const hemW = isWinterWear ? 7.2 : isSummerWear ? 5.2 : 6.2;
      const hemY = isWinterWear ? -6.2 : isSummerWear ? -8.2 : -7.2;
      ctx.fillStyle = coatColor;
      ctx.strokeStyle = 'rgba(68, 50, 36, 0.48)';
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(-4.5, -18.5);
      ctx.lineTo(4.5, -18.5);
      ctx.lineTo(hemW, hemY);
      ctx.lineTo(-hemW, hemY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (isWinterWear) {
        // 冬装奶油白绒毛下摆饰边
        ctx.strokeStyle = '#faf5e8';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(-hemW + 0.5, hemY);
        ctx.lineTo(hemW - 0.5, hemY);
        ctx.stroke();
      } else if (isSummerWear) {
        // 夏装清爽白衬衫小领口
        ctx.fillStyle = '#fffef8';
        ctx.beginPath();
        ctx.moveTo(-2.4, -18.5); ctx.lineTo(2.4, -18.5); ctx.lineTo(0, -15.2);
        ctx.closePath();
        ctx.fill();
      }

      // 飘动围巾（盛夏摘掉围巾清爽轻盈，秋冬系上厚实暖围巾！）
      if (!isSummerWear) {
        const scarfDir = sim.wind * v.facing >= 0 ? 1 : -1;
        const scarfLen = (isWinterWear ? 7 : 5) + clamp(Math.abs(sim.wind) * 0.035, 0, 7);
        const scarfWave = Math.sin(t * 7.5 + v.seed) * 2.0;
        ctx.strokeStyle = isWinterWear ? '#d85442' : isAutumnWear ? '#e69448' : v.style.scarf;
        ctx.lineWidth = isWinterWear ? 3.0 : 2.3;
        ctx.beginPath();
        ctx.moveTo(-3.8, -17.5);
        ctx.lineTo(3.8, -17.5);
        ctx.moveTo(scarfDir * 2.5, -17.5);
        ctx.quadraticCurveTo(scarfDir * (scarfLen * 0.6), -17 + scarfWave, scarfDir * scarfLen, -14.2 + scarfWave);
        ctx.stroke();
      }

      // 手臂动作（大风按帽 / 焦急挥手 / 扛金麦 / 钓鱼 / 撑伞 / 摆臂步行）
      ctx.strokeStyle = v.style.coat;
      ctx.lineWidth = 2.2;
      if (v.state === 'panic' || v.state === 'cheer') {
        const wave = Math.sin(t * 14 + v.seed) * 3.5;
        ctx.beginPath();
        ctx.moveTo(-4, -16); ctx.lineTo(-8, -23 + wave);
        ctx.moveTo(4, -16);  ctx.lineTo(8, -23 - wave);
        ctx.stroke();
      } else if (highWind && v.umbrellaOpen < 0.3) {
        // 大风天一手抬起按住草帽！
        ctx.beginPath();
        ctx.moveTo(3.5, -16); ctx.lineTo(5.5, -24.5);
        ctx.stroke();
      } else if (v.state === 'fish') {
        // 手握小竹钓竿伸向海湾
        ctx.beginPath();
        ctx.moveTo(3.5, -16); ctx.lineTo(9, -15);
        ctx.stroke();
        ctx.strokeStyle = '#7e5a36';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(8, -14); ctx.lineTo(24, -24);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(248, 252, 255, 0.72)';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(24, -24); ctx.lineTo(25 + Math.sin(t * 2) * 1.5, 10);
        ctx.stroke();
      } else if (v.carryingLantern) {
        // 夜巡小人前手提着一盏暖光小提灯！
        ctx.beginPath();
        ctx.moveTo(3.5, -16); ctx.lineTo(8.5, -15);
        ctx.stroke();
        ctx.strokeStyle = '#5a3d24';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(8.5, -15); ctx.lineTo(8.5, -11.5);
        ctx.stroke();
        ctx.fillStyle = '#ffe990';
        ctx.strokeStyle = '#6a4a2e';
        ctx.lineWidth = 0.85;
        ctx.fillRect(6.5, -11.5, 4.0, 5.0);
        ctx.strokeRect(6.5, -11.5, 4.0, 5.0);
      } else {
        const armSwing = isWalking ? -Math.sin(v.walkCycle) * 3.2 : 0;
        ctx.beginPath();
        ctx.moveTo(3.5, -16); ctx.lineTo(5 + armSwing, -10.5);
        ctx.stroke();
      }

      // 肩扛一袋扎口奶油面粉！
      if (v.carryingFlour) {
        ctx.save();
        ctx.translate(-3.5, -20);
        ctx.rotate(-0.22);
        ctx.fillStyle = '#fbf4e2';
        ctx.strokeStyle = 'rgba(116, 92, 66, 0.58)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.ellipse(0, 0, 5.2, 6.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#a86c44';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-3.2, -3.5); ctx.lineTo(3.2, -3.5);
        ctx.stroke();
        ctx.restore();
      }

      // 肩扛一捆金黄麦穗！
      if (v.carryingWheat) {
        ctx.save();
        ctx.translate(-3, -20);
        ctx.rotate(-0.35);
        ctx.fillStyle = '#ebc258';
        ctx.strokeStyle = 'rgba(138, 96, 36, 0.55)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.ellipse(0, 0, 9.5, 4.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // 绑绳
        ctx.strokeStyle = '#8c4c34';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -4.2); ctx.lineTo(0, 4.2);
        ctx.stroke();
        ctx.restore();
      }

      // 圆润暖肤色小脸 + 豆豆眼 + 粉嫩小脸颊
      ctx.fillStyle = '#fde6cd';
      ctx.strokeStyle = 'rgba(84, 60, 44, 0.45)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.arc(0, -22.5, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#4a382c';
      ctx.beginPath();
      ctx.arc(2.0, -22.8, 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(238, 134, 132, 0.55)';
      ctx.beginPath();
      ctx.arc(2.6, -21.2, 1.1, 0, Math.PI * 2);
      ctx.fill();

      // 标志性吉卜力四季帽子（冬季换戴温暖毛线球帽，盛夏偏好透气宽檐草帽）
      if (isWinterWear) {
        ctx.fillStyle = v.role === 'fisher' || v.role === 'keeper' ? '#3d637d' : '#c85242';
        ctx.strokeStyle = 'rgba(68, 38, 30, 0.48)';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.arc(0, -24.8, 5.1, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // 针织帽折边与头顶蓬松奶油毛球
        ctx.fillStyle = '#faf4e6';
        ctx.fillRect(-5.2, -25.8, 10.4, 2.2);
        ctx.beginPath();
        ctx.arc(0, -30.5, 2.0, 0, Math.PI * 2);
        ctx.fill();
      } else if (v.style.hat === 'straw' || (isSummerWear && v.style.hat === 'beret')) {
        ctx.fillStyle = '#f2d074';
        ctx.strokeStyle = 'rgba(124, 90, 42, 0.55)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.ellipse(0, -25.8, 9.2, 2.3, -0.06, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, -26.2, 4.8, Math.PI, 0);
        ctx.fill();
        ctx.stroke();
        // 红缎帽带
        ctx.strokeStyle = '#cf5a42';
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        ctx.moveTo(-4.6, -26.2); ctx.lineTo(4.6, -26.2);
        ctx.stroke();
      } else if (v.style.hat === 'beret') {
        ctx.fillStyle = '#c86248';
        ctx.strokeStyle = 'rgba(78, 42, 32, 0.48)';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.ellipse(-0.5, -26.5, 6.2, 3.2, -0.18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        // 渔夫/守灯人小帽
        ctx.fillStyle = '#466a80';
        ctx.beginPath();
        ctx.arc(0, -25.2, 5.0, Math.PI, 0);
        ctx.fill();
        ctx.fillRect(-5.5, -25.6, 12, 2.0);
      }

      // 下雨天自动撑开的温暖油纸伞（随风微斜）
      if (v.umbrellaOpen > 0.05) {
        const u = v.umbrellaOpen;
        ctx.save();
        ctx.translate(3, -24);
        ctx.rotate(-0.12 + windLean * 0.8);
        ctx.scale(u, u);
        ctx.strokeStyle = '#6c4d32';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(0, 8); ctx.lineTo(0, -9);
        ctx.stroke();

        ctx.fillStyle = v.style.umbrella;
        ctx.strokeStyle = 'rgba(72, 48, 34, 0.52)';
        ctx.lineWidth = 0.95;
        ctx.beginPath();
        ctx.arc(0, -4, 13.5, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 油纸伞骨高光线
        ctx.strokeStyle = 'rgba(255, 250, 236, 0.42)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(0, -17.5); ctx.lineTo(-6, -4);
        ctx.moveTo(0, -17.5); ctx.lineTo(6, -4);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore(); // 结束小人局部变换

      // 3) 低温呼出的小团白哈气
      if (sim.temperature < 0.34 && Math.sin(t * 2.2 + v.seed) > 0.45) {
        const bp = (Math.sin(t * 2.2 + v.seed) - 0.45) / 0.55;
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.55 * (1 - bp)).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(v.facing * (7 + bp * 6), -22 - bp * 4, 2.2 + bp * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4) 零文字纯象形手绘心愿气泡（浮于头顶上方，不随身体翻转）
      if (v.wish) {
        this.drawWishBubble(ctx, 0, -44 - v.cheerJump - (v.umbrellaOpen > 0.5 ? 12 : 0), v.wish.type, t + v.seed);
      }

      ctx.restore();
    }

    /** 纯象形手绘水彩心愿气泡（零文字！一目了然的 💧 / ☀️ / 🍃 / 🔥💧 / ❤️） */
    drawWishBubble(ctx, x, y, type, phase) {
      const bob = Math.sin(phase * 3.8) * 2.5;
      const urgent = type === 'fire';
      const r = urgent ? 12.5 : 10.5;

      ctx.save();
      ctx.translate(x, y + bob);

      // 柔和气泡底色与小尖尾
      ctx.fillStyle = urgent ? 'rgba(255, 244, 234, 0.94)' : 'rgba(255, 252, 242, 0.92)';
      ctx.strokeStyle = urgent ? 'rgba(216, 86, 56, 0.78)' : 'rgba(98, 78, 58, 0.45)';
      ctx.lineWidth = urgent ? 1.4 : 1.1;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-3.2, r - 1);
      ctx.lineTo(0, r + 4.5);
      ctx.lineTo(3.2, r - 1);
      ctx.closePath();
      ctx.fill();

      // 象形图标内容
      if (type === 'rain') {
        ctx.fillStyle = '#4da6d6';
        ctx.beginPath();
        ctx.moveTo(0, -5.5);
        ctx.quadraticCurveTo(4.8, 0.8, 0, 5.5);
        ctx.quadraticCurveTo(-4.8, 0.8, 0, -5.5);
        ctx.fill();
      } else if (type === 'sun') {
        ctx.fillStyle = '#f2b83e';
        ctx.beginPath();
        ctx.arc(0, 0, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#f2b83e';
        ctx.lineWidth = 1.2;
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + phase * 0.4;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 5.2, Math.sin(a) * 5.2);
          ctx.lineTo(Math.cos(a) * 7.2, Math.sin(a) * 7.2);
          ctx.stroke();
        }
      } else if (type === 'wind') {
        ctx.strokeStyle = '#62a8b8';
        ctx.lineWidth = 1.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-5.5, -1.5); ctx.quadraticCurveTo(0, -4.5, 4.5, -1.5);
        ctx.moveTo(-4.5, 2.5);  ctx.quadraticCurveTo(1, 0, 5.5, 2.5);
        ctx.stroke();
      } else if (type === 'fire') {
        // 左侧小火苗 + 右侧急需水滴
        ctx.fillStyle = '#e86834';
        ctx.beginPath();
        ctx.moveTo(-4, -5);
        ctx.quadraticCurveTo(0, 1, -4, 5);
        ctx.quadraticCurveTo(-8, 1, -4, -5);
        ctx.fill();
        ctx.fillStyle = '#48a4d6';
        ctx.beginPath();
        ctx.moveTo(4.2, -4.5);
        ctx.quadraticCurveTo(8, 1, 4.2, 5);
        ctx.quadraticCurveTo(0.4, 1, 4.2, -4.5);
        ctx.fill();
      } else if (type === 'heart') {
        ctx.fillStyle = '#e56e78';
        ctx.beginPath();
        ctx.moveTo(0, 4.5);
        ctx.bezierCurveTo(-6.5, 0.2, -5.5, -5.5, 0, -2.0);
        ctx.bezierCurveTo(5.5, -5.5, 6.5, 0.2, 0, 4.5);
        ctx.fill();
      } else if (type === 'star') {
        // v1.9.2 星夜流星许愿金色五角星图标
        ctx.fillStyle = '#f2be42';
        ctx.strokeStyle = 'rgba(156, 98, 28, 0.45)';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        for (let k = 0; k < 10; k++) {
          const ang = (k / 10) * Math.PI * 2 - Math.PI * 0.5;
          const rad = k % 2 === 0 ? 5.8 : 2.5;
          const px = Math.cos(ang) * rad;
          const py = Math.sin(ang) * rad;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    renderFloaters(ctx) {
      if (this.floaters.length === 0) return;
      ctx.save();
      for (let i = 0; i < this.floaters.length; i++) {
        const f = this.floaters[i];
        const a = clamp(f.life / f.maxLife, 0, 1);
        ctx.globalAlpha = a;
        if (f.type === 'wheat') {
          ctx.fillStyle = '#f2c852';
          ctx.beginPath();
          ctx.ellipse(f.x, f.y, 2.6, 5.8, 0.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (f.type === 'fish') {
          ctx.fillStyle = '#d4eef6';
          ctx.strokeStyle = '#48768c';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.ellipse(f.x, f.y, 5.5, 2.6, -0.35, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (f.type === 'heart') {
          ctx.fillStyle = '#eb727e';
          ctx.beginPath();
          ctx.moveTo(f.x, f.y + 4);
          ctx.bezierCurveTo(f.x - 5.5, f.y, f.x - 4.5, f.y - 5, f.x, f.y - 1.5);
          ctx.bezierCurveTo(f.x + 4.5, f.y - 5, f.x + 5.5, f.y, f.x, f.y + 4);
          ctx.fill();
        } else if (f.type === 'dust') {
          ctx.fillStyle = 'rgba(242, 232, 206, 0.72)';
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = f.color;
          ctx.beginPath();
          ctx.ellipse(f.x, f.y, 3.6, 2.2, f.life * 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1.0;
      ctx.restore();
    }

    /** v1.9.3 宫崎骏手绘村落小橘猫（暖橘虎斑、奶油肚、粉耳廓、表达情绪的尾巴与打盹/打滚/躲雨姿态） */
    drawVillageCat(ctx, c) {
      const t = this.sim.time;
      const isCurled = c.state === 'nap' || c.state === 'warm';
      const isRolling = c.state === 'roll';
      const isWalking = c.state === 'walk' || c.state === 'chase';
      const bob = isWalking ? Math.abs(Math.sin(c.walkPhase)) * 1.6 : 0;

      ctx.save();
      ctx.translate(c.x, c.y);

      // 贴地小柔影
      ctx.fillStyle = 'rgba(42, 68, 48, 0.26)';
      ctx.beginPath();
      ctx.ellipse(0, 1.4, isCurled ? 7.8 : 7.0, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(0, c.hopY - bob);
      ctx.scale(c.facing, 1);

      const coat = '#eb9646';
      const stripe = '#c46828';
      const cream = '#fff5df';
      const ink = 'rgba(84, 52, 28, 0.56)';

      if (isCurled) {
        // 蜷成暖呼呼的小橘面包团
        const breathe = 1 + Math.sin(t * 2.4) * 0.04;
        ctx.scale(breathe, 1 / breathe);
        ctx.fillStyle = coat;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.ellipse(0, -3.4, 6.8, 4.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 背部三条橘猫虎斑纹
        ctx.strokeStyle = stripe;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(-2.5, -7.2); ctx.lineTo(-1.8, -4.4);
        ctx.moveTo(0.2, -7.6);  ctx.lineTo(0.6, -4.4);
        ctx.moveTo(2.8, -7.0);  ctx.lineTo(2.6, -4.4);
        ctx.stroke();

        // 轻搭身侧的小橘尾（尖端偶尔轻点）
        const flick = Math.sin(c.tailPhase) * 1.4;
        ctx.strokeStyle = coat;
        ctx.lineWidth = 2.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-5.5, -1.6);
        ctx.quadraticCurveTo(-8.8, 0.5, -6.2, 1.4 + flick * 0.35);
        ctx.stroke();

        // 缩在身前的小圆头 + 三角猫耳 + 弯弯睡眼
        ctx.fillStyle = coat;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.arc(4.8, -4.6, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 双尖耳
        ctx.beginPath();
        ctx.moveTo(2.6, -7.4); ctx.lineTo(2.8, -10.5); ctx.lineTo(5.0, -8.0);
        ctx.moveTo(5.2, -7.8); ctx.lineTo(7.4, -10.2); ctx.lineTo(7.6, -6.8);
        ctx.fill();
        ctx.stroke();

        // 弯弯幸福闭眼
        ctx.strokeStyle = '#5a3a24';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.arc(5.8, -4.6, 1.1, 0.15, Math.PI - 0.15);
        ctx.stroke();
      } else if (isRolling) {
        // 轻点后翻肚皮开心打滚晃小爪爪！
        const wiggle = Math.sin(t * 14) * 0.22;
        ctx.rotate(wiggle);
        ctx.fillStyle = coat;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.ellipse(0, -4.0, 6.8, 4.0, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // 露出软乎乎奶油白小肚皮
        ctx.fillStyle = cream;
        ctx.beginPath();
        ctx.ellipse(0.4, -5.2, 4.4, 2.3, 0, 0, Math.PI * 2);
        ctx.fill();
        // 朝天挥舞的小白爪
        ctx.strokeStyle = cream;
        ctx.lineWidth = 1.8;
        ctx.lineCap = 'round';
        const pawWag = Math.sin(t * 18) * 1.4;
        ctx.beginPath();
        ctx.moveTo(-2.2, -6.5); ctx.lineTo(-3.2, -9.8 + pawWag);
        ctx.moveTo(2.2, -6.5);  ctx.lineTo(3.2, -9.8 - pawWag);
        ctx.stroke();
        // 歪着头的开心小猫脸
        ctx.fillStyle = coat;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.arc(5.6, -4.8, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(3.8, -7.6); ctx.lineTo(4.0, -10.4); ctx.lineTo(6.0, -8.1);
        ctx.moveTo(6.2, -7.8); ctx.lineTo(8.2, -10.1); ctx.lineTo(8.4, -6.8);
        ctx.fill();
        ctx.stroke();
      } else {
        // 站立迈步 / 屋檐避雨端坐理毛
        const sitting = c.state === 'shelter';
        // 摇摆尾巴（问号般高翘）
        const tailWave = Math.sin(c.tailPhase) * 2.6;
        ctx.strokeStyle = coat;
        ctx.lineWidth = 2.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-4.8, sitting ? -2.4 : -5.6);
        ctx.quadraticCurveTo(-8.6, -9.5, -7.2 + tailWave * 0.45, sitting ? -10.5 : -13.5);
        ctx.stroke();

        // 四肢与小白袜
        const legSwing = isWalking ? Math.sin(c.walkPhase) * 2.4 : 0;
        ctx.strokeStyle = coat;
        ctx.lineWidth = 1.9;
        if (sitting) {
          ctx.beginPath();
          ctx.moveTo(2.5, -4.2); ctx.lineTo(2.8, 0.4);
          ctx.stroke();
          // 偶尔抬前爪洗脸理毛
          const groom = Math.sin(t * 6.5) * 1.5;
          ctx.strokeStyle = cream;
          ctx.beginPath();
          ctx.moveTo(3.8, -5.2); ctx.lineTo(5.6, -7.4 + groom);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.moveTo(-3.6, -4.5); ctx.lineTo(-3.6 - legSwing, 0.4);
          ctx.moveTo(3.2, -4.5);  ctx.lineTo(3.2 + legSwing, 0.4);
          ctx.stroke();
          ctx.fillStyle = cream;
          ctx.beginPath();
          ctx.arc(-3.6 - legSwing, 0.5, 1.1, 0, Math.PI * 2);
          ctx.arc(3.2 + legSwing, 0.5, 1.1, 0, Math.PI * 2);
          ctx.fill();
        }

        // 圆润身躯与虎斑
        ctx.fillStyle = coat;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        if (sitting) {
          ctx.ellipse(0, -4.8, 4.6, 5.2, -0.15, 0, Math.PI * 2);
        } else {
          ctx.ellipse(0, -5.8, 5.8, 3.6, 0, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.stroke();

        // 小圆头 + 粉耳廓 + 亮眼
        const hx = sitting ? 2.4 : 5.4;
        const hy = sitting ? -10.2 : -8.6;
        ctx.fillStyle = coat;
        ctx.beginPath();
        ctx.arc(hx, hy, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 双尖耳
        ctx.beginPath();
        ctx.moveTo(hx - 2.2, hy - 2.6); ctx.lineTo(hx - 2.0, hy - 5.8); ctx.lineTo(hx + 0.2, hy - 3.3);
        ctx.moveTo(hx + 0.4, hy - 3.2); ctx.lineTo(hx + 2.6, hy - 5.5); ctx.lineTo(hx + 2.8, hy - 2.2);
        ctx.fill();
        ctx.stroke();

        // 小白嘴周与亮亮小黑眼
        ctx.fillStyle = cream;
        ctx.beginPath();
        ctx.arc(hx + 1.8, hy + 0.9, 1.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3a2a1c';
        ctx.beginPath();
        ctx.arc(hx + 1.4, hy - 0.5, 0.78, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();

      // 打盹时偶尔冒出极轻盈的软萌小水彩“z”气息
      if (isCurled && Math.sin(t * 1.4) > 0.35) {
        const zp = (Math.sin(t * 1.4) - 0.35) / 0.65;
        ctx.save();
        ctx.globalAlpha = Math.sin(zp * Math.PI) * 0.68;
        ctx.fillStyle = '#fff9ec';
        ctx.font = '600 9px Georgia, serif';
        ctx.fillText('z', c.facing * 6 + zp * 4, -12 - zp * 9);
        ctx.restore();
      }
      ctx.restore();
    }

    /** v1.9.3 山雨前奏低飞叉尾雨燕群（贴近麦浪与小溪敏捷掠飞，预示山雨欲来） */
    renderLowSwallows(ctx) {
      if (this.swallowVis < 0.03 || this.swallows.length === 0) return;
      const t = this.sim.time;
      ctx.save();
      ctx.globalAlpha = this.swallowVis * 0.92;
      ctx.lineCap = 'round';
      for (let i = 0; i < this.swallows.length; i++) {
        const sw = this.swallows[i];
        const dir = sw.vx >= 0 ? 1 : -1;
        const flap = Math.sin(t * 15.5 + sw.phase) * 5.2;
        const bank = clamp(sw.vy * 0.004, -0.35, 0.35) * dir;
        ctx.save();
        ctx.translate(sw.x, sw.y);
        ctx.scale(sw.scale * dir, sw.scale);
        ctx.rotate(bank);

        // 深靛燕身与乳白腹羽
        ctx.fillStyle = '#2d3a4b';
        ctx.beginPath();
        ctx.ellipse(0, 0, 5.2, 2.0, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f6f2e8';
        ctx.beginPath();
        ctx.ellipse(0.8, 0.9, 3.0, 1.0, 0, 0, Math.PI * 2);
        ctx.fill();

        // 标志性剪刀叉尾
        ctx.strokeStyle = '#253142';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-4.5, 0); ctx.lineTo(-9.5, -2.0);
        ctx.moveTo(-4.5, 0); ctx.lineTo(-9.2, 2.2);
        ctx.stroke();

        // 细长镰刀燕翼
        ctx.strokeStyle = '#2c394a';
        ctx.lineWidth = 1.85;
        ctx.beginPath();
        ctx.moveTo(0.8, -0.5);
        ctx.quadraticCurveTo(-2.5, -6.0 - flap, -6.5, -2.8 - flap * 0.85);
        ctx.moveTo(1.2, -0.3);
        ctx.quadraticCurveTo(3.8, -5.2 - flap * 0.7, 7.6, -1.8 - flap * 0.6);
        ctx.stroke();

        ctx.restore();
      }
      ctx.restore();
    }

    /** 左上角极简 3 朵水彩繁荣小花蕾进度（零文字！自动避开 iPhone 横屏灵动岛/刘海安全区，PC 端偏移恒为 0） */
    renderProsperityBlossoms(ctx, safeInsets, viewH) {
      ctx.save();
      const insetX = safeInsets ? safeInsets.left : 0;
      const insetY = safeInsets ? safeInsets.top : 0;
      const compactTop = viewH && viewH <= 480 ? 9 : 12;
      const ox = 24 + insetX;
      const oy = compactTop + 14 + insetY;
      const gap = 22;

      // 极淡暖羊皮纸椭圆胶囊衬底（手机横屏下更轻透，融入水彩天空）
      const isCompact = !!(viewH && viewH <= 520);
      ctx.fillStyle = isCompact ? 'rgba(252, 249, 242, 0.56)' : 'rgba(252, 248, 238, 0.68)';
      ctx.strokeStyle = isCompact ? 'rgba(255, 255, 255, 0.52)' : 'rgba(82, 68, 52, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(10 + insetX, compactTop + insetY, 74, 28, 14);
      ctx.fill();
      ctx.stroke();

      for (let i = 0; i < 3; i++) {
        const bx = ox + i * gap;
        const unlocked = this.tier > i;
        const nextFill =
          i === this.tier
            ? clamp(
                (this.prosperity - TIER_THRESHOLDS[i]) /
                  Math.max(1, TIER_THRESHOLDS[i + 1] - TIER_THRESHOLDS[i]),
                0,
                1
              )
            : 0;

        if (unlocked) {
          // 绽放的五瓣暖金小红花
          for (let p = 0; p < 5; p++) {
            const ang = (p / 5) * Math.PI * 2 - Math.PI * 0.5;
            ctx.fillStyle = i === 0 ? '#f0a65a' : i === 1 ? '#e87868' : '#f2c852';
            ctx.beginPath();
            ctx.arc(bx + Math.cos(ang) * 4.0, oy + Math.sin(ang) * 4.0, 2.8, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = '#fff9d6';
          ctx.beginPath();
          ctx.arc(bx, oy, 2.2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // 含苞待放的小花蕾（随繁荣度逐渐饱满变绿/变暖）
          ctx.strokeStyle = 'rgba(98, 84, 68, 0.34)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(bx, oy, 5.2, 0, Math.PI * 2);
          ctx.stroke();

          if (nextFill > 0.02) {
            ctx.strokeStyle = '#7cb25a';
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.arc(bx, oy, 5.2, -Math.PI * 0.5, -Math.PI * 0.5 + nextFill * Math.PI * 2);
            ctx.stroke();
          }
          ctx.fillStyle = nextFill > 0.02 ? 'rgba(138, 186, 94, 0.72)' : 'rgba(138, 128, 114, 0.25)';
          ctx.beginPath();
          ctx.arc(bx, oy, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.VillageLife = VillageLife;
})(window);
