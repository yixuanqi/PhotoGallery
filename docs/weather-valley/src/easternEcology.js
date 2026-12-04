// easternEcology.js — v1.1 东境活态生态与风行滑翔信使（雪山气象观测员 / 探空气球 / 热气流与传信滑翔翼 / 林间梅花鹿群 / 叠瀑碧潭白鹭）
(function (global) {
  'use strict';

  const Art = global.WeatherValley.ArtKit;
  const { clamp, lerp, smoothstep, hash1 } = Art;

  class EasternEcology {
    constructor(sim, villageLife, alpine, ecology) {
      this.sim = sim;
      this.village = villageLife;
      this.alpine = alpine;
      this.ecology = ecology;
      this.w = sim.w;
      this.h = sim.h;

      // 统计字段（供后续 v1.3 扩展奇观手账直接对接）
      this.gliderDeliveries = 0;
      this.balloonsLaunched = 0;

      // 1) 东境雪山石木小屋气象观测员 & 探空气球
      this.observer = null;
      this.balloons = [];
      this._balloonAutoTimer = 14.0;

      // 2) 风行滑翔信使 & 热上升气流 & 赠礼雪莲花
      this.glider = null;
      this.gliderCooldown = 11.0;
      this.thermals = [];
      this.thermalWisps = [];
      this.alpineBlooms = [];
      this.airParticles = [];

      // 3) 林间梅花鹿群（1 雄鹿 + 1 母鹿 + 1 小鹿）
      this.deer = [];

      // 4) 叠瀑双翡翠潭白鹭（水文晴雨表：丰水捕鱼 / 枯水暴风振翅盘旋）
      this.egrets = [];
      this.egretRipples = [];

      this._prevBoltCount = 0;
      this.reset();
    }

    reset() {
      const lm = this.sim.config.landmarks;
      this.gliderDeliveries = 0;
      this.balloonsLaunched = 0;

      // 初始化雪山气象观测员（稳稳立于雪山气象石屋前的缓坡露台 x=3582..3664）
      const ox = lm.alpineHutX - 14;
      this.observer = {
        x: ox,
        y: this.sim.getGroundY(ox) + 12,
        vx: 0,
        facing: -1,
        state: 'observe', // 'patrol' | 'observe' | 'launch' | 'cheer'
        stateTimer: 3.0,
        targetX: ox,
        walkCycle: 0,
        cheerJump: 0,
        carryingLantern: false,
        wish: null,
        seed: 7.3,
      };
      this.balloons = [];
      this._balloonAutoTimer = 10.0;

      this.glider = null;
      this.gliderCooldown = 11.0;
      this.thermals = [];
      this.thermalWisps = [];
      this.alpineBlooms = [];
      this.airParticles = [];

      // 初始化 3 只林间梅花鹿（分布于 x=2040..2660 的林坡草地，避开东侧叠瀑与前景草丘）
      this.deer = [
        this.createDeer('stag', 2260, 42, 1.06, 1.3),
        this.createDeer('doe',  2335, 50, 0.94, 4.7),
        this.createDeer('fawn', 2378, 56, 0.72, 8.9),
      ];

      // 初始化 2 只叠瀑碧潭白鹭（精准立于两级翡翠跌水潭浅滩岸边）
      this.egrets = [
        this.createEgret(0, 3104, 539, 3132, 535, 1.2),
        this.createEgret(1, 2926, 627, 2958, 622, 3.9),
      ];
      this.egretRipples = [];
      this._prevBoltCount = 0;
    }

    createDeer(kind, x, depthOffset, scale, seed) {
      return {
        kind, // 'stag' | 'doe' | 'fawn'
        x,
        homeX: x,
        depthOffset,
        scale,
        facing: kind === 'stag' ? -1 : 1,
        state: 'graze', // 'graze' | 'walk' | 'alert' | 'flee' | 'huddle'
        timer: 2.0 + hash1(seed) * 3.5,
        targetX: x,
        walkPhase: seed * 2.1,
        jumpPhase: 0,
        neckTilt: 0, // 0=抬头, 1=低头吃草
        seed,
      };
    }

    createEgret(poolIndex, homeX, homeY, waterX, waterY, seed) {
      return {
        poolIndex,
        x: homeX,
        y: homeY,
        homeX,
        homeY,
        waterX,
        waterY,
        vx: 0,
        vy: 0,
        facing: 1,
        state: 'wade', // 'wade' | 'stalk' | 'strike' | 'fly' | 'return'
        timer: 2.5 + hash1(seed) * 3.0,
        strikeProg: 0,
        wingPhase: seed * 2.4,
        flyCenterX: homeX - 70,
        flyCenterY: homeY - 195,
        flyAngle: seed,
        seed,
      };
    }

    /** 供 main.js 在玩家划空掀风时实时传入局部风场脉冲（直接助推滑翔翼、气球并惊动近处鹿群） */
    onWindGust(wx, wy, vx, vy) {
      // 1) 助推风行滑翔信使
      if (this.glider && this.glider.state === 'flying') {
        const g = this.glider;
        const d = Math.hypot(g.x - wx, g.y - wy);
        if (d < 290) {
          const w = 1 - d / 290;
          g.vx = clamp(g.vx + vx * 0.24 * w, 16, 210);
          // 顺风划空或微向上托风，都会给机翼提供柔和的空气动力升力！
          const liftBoost = Math.max(0, vx * 0.16) - vy * 0.22;
          g.vy = clamp(g.vy - liftBoost * w, -120, 75);
          g.boostGlow = Math.min(1, g.boostGlow + 0.65 * w);
          this.spawnAirSparkle(g.x - 10, g.y + 2, 2, '#fffef4');
        }
      }

      // 2) 推动高空探空气球
      for (let i = 0; i < this.balloons.length; i++) {
        const b = this.balloons[i];
        const d = Math.hypot(b.x - wx, b.y - wy);
        if (d < 260) {
          const w = 1 - d / 260;
          b.vx += vx * 0.20 * w;
          b.vy += clamp(vy * 0.08 * w, -24, 24);
          b.swayVel += clamp(vx * 0.002 * w, -1.8, 1.8);
        }
      }

      // 3) 若玩家在林坡近处猛烈划风，小鹿会机警抬头或轻跃避风
      if (Math.hypot(vx, vy) > 260) {
        for (let i = 0; i < this.deer.length; i++) {
          const dr = this.deer[i];
          const dy = this.sim.getGroundY(dr.x) + dr.depthOffset;
          if (Math.hypot(dr.x - wx, dy - wy) < 150 && dr.state !== 'flee') {
            dr.state = 'alert';
            dr.timer = 1.6;
          }
        }
      }
    }

    /** 供 nightAtmosphere.js 查询观测员是否提着暖光风灯 */
    getObserverLanternPos() {
      if (!this.observer || !this.observer.carryingLantern) return null;
      return {
        x: this.observer.x + this.observer.facing * 9,
        y: this.observer.y - 13,
      };
    }

    /** 供 nightAtmosphere.js 查询滑翔翼微光（黄昏/夜晚飞行时尾灯微亮） */
    getGliderLightPos() {
      if (!this.glider || this.glider.state !== 'flying') return null;
      return { x: this.glider.x, y: this.glider.y };
    }

    spawnAirSparkle(x, y, count = 1, color = '#fff5be') {
      for (let i = 0; i < count; i++) {
        if (this.airParticles.length > 54) break;
        this.airParticles.push({
          x: x + (Math.random() - 0.5) * 10,
          y: y + (Math.random() - 0.5) * 8,
          vx: (Math.random() - 0.5) * 20,
          vy: -12 - Math.random() * 18,
          r: 1.8 + Math.random() * 1.8,
          life: 0.75 + Math.random() * 0.45,
          maxLife: 1.2,
          color,
        });
      }
    }

    spawnWeatherBalloon(x, y, celebratory = false) {
      if (this.balloons.length >= 4) return;
      const palettes = [
        { main: '#e67458', stripe: '#fff8ea', shade: '#b84e38' }, // 珊瑚红白条纹
        { main: '#5da6c4', stripe: '#fffbf0', shade: '#3c7a96' }, // 晴空蓝白条纹
        { main: '#eab852', stripe: '#fffaf0', shade: '#bf8c34' }, // 暖金白条纹
      ];
      const pal = palettes[this.balloonsLaunched % palettes.length];
      this.balloonsLaunched++;
      this.balloons.push({
        x,
        y,
        vx: this.sim.wind * 0.25 + (Math.random() - 0.5) * 10,
        vy: celebratory ? -34 : -26 - Math.random() * 8,
        r: celebratory ? 13.5 : 11.5 + Math.random() * 2.0,
        sway: 0,
        swayVel: (Math.random() - 0.5) * 0.8,
        life: 26.0,
        maxLife: 26.0,
        pal,
        phase: Math.random() * Math.PI * 2,
      });
      if (this.sim.audio && this.sim.audio.playBalloonRelease) {
        this.sim.audio.playBalloonRelease();
      }
    }

    spawnAlpineBloom() {
      if (this.alpineBlooms.length >= 16) return;
      // 分布在雪山气象小屋前缘与亚高山林缘，呈现罕见的雪莲/高山火绒草与龙胆花
      const zones = [
        [3568, 3690, 14, 42],
        [2740, 3080, 26, 62],
      ];
      for (let att = 0; att < 18; att++) {
        const z = zones[Math.floor(Math.random() * zones.length)];
        const fx = lerp(z[0], z[1], Math.random());
        const fy = this.sim.getGroundY(fx) + lerp(z[2], z[3], Math.random());
        let tooClose = false;
        for (let i = 0; i < this.alpineBlooms.length; i++) {
          if (Math.hypot(fx - this.alpineBlooms[i].x, fy - this.alpineBlooms[i].y) < 22) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;
        const isLotus = fx > 3400 || Math.random() < 0.55;
        this.alpineBlooms.push({
          x: fx,
          y: fy,
          grow: 0.06,
          scale: 0.85 + Math.random() * 0.35,
          kind: isLotus ? 'lotus' : 'gentian', // 冰白雪莲 / 宝蓝龙胆花
          phase: Math.random() * Math.PI * 2,
        });
        return;
      }
    }

    launchGlider() {
      const sim = this.sim;
      const lm = sim.config.landmarks;
      const hasTower = !!(this.village && this.village.buildProgress.bellTower >= 0.92);
      const startX = hasTower ? lm.bellTowerX + 12 : lm.windmillX + 16;
      const startY = sim.getGroundY(startX) - (hasTower ? 78 : 54);

      this.glider = {
        x: startX,
        y: startY,
        vx: clamp(78 + Math.max(0, sim.wind * 0.36), 62, 130),
        vy: -24,
        pitch: -0.18,
        state: 'flying', // 'flying' | 'delivered' | 'landed'
        stateTimer: 0,
        boostGlow: 0.5,
        inThermal: false,
        lowWarn: 0,
        trail: [{ x: startX, y: startY }],
        phase: Math.random() * Math.PI * 2,
      };
      this.spawnAirSparkle(startX, startY, 6, '#fff8d4');
      if (sim.audio && sim.audio.playGliderLaunch) {
        sim.audio.playGliderLaunch();
      }
    }

    // ==================== 每帧主更新 ====================

    update(dt) {
      this.updateThermals(dt);
      this.updateGlider(dt);
      this.updateObserverAndBalloons(dt);
      this.updateDeer(dt);
      this.updateEgrets(dt);
      this.updateAirParticles(dt);

      for (let i = 0; i < this.alpineBlooms.length; i++) {
        this.alpineBlooms[i].grow = Math.min(1, this.alpineBlooms[i].grow + dt * 1.1);
      }
      this._prevBoltCount = this.sim.lightningBolts.length;
    }

    /** 1. 计算实时热上升气流（低空暖阳正下方产生强热气流；晴暖天气林间空地也有温和自然上升流） */
    updateThermals(dt) {
      const sim = this.sim;
      this.thermals = [];

      const sunClear = !sim.isNight && sim.nightFactor < 0.35 && sim.rainAudioLevel < 0.45;
      // 太阳拖到陆地上空且压低烤地 -> 形成一道强力暖金热上升气流柱！
      if (sunClear && sim.sun.x > 1050 && sim.sun.x < 3580 && sim.sun.y > 175 && sim.sun.y < 520) {
        const strength = clamp((sim.sun.y - 165) / 260, 0.25, 1.0) * (1 - sim.rainAudioLevel);
        this.thermals.push({
          x: sim.sun.x,
          radius: 155,
          lift: 68 + strength * 64,
          strength,
          isSunBaked: true,
        });
      }

      // 晴暖天气下，林坡向阳草坪自然存在两处温和热气流，帮助玩家直观理解“顺风+热气流托举滑翔翼”
      if (sunClear && sim.temperature > 0.48 && sim.rainAudioLevel < 0.25) {
        const naturalStr = clamp((sim.temperature - 0.46) / 0.32, 0.2, 0.72);
        this.thermals.push({ x: 2290, radius: 118, lift: 44 * naturalStr, strength: naturalStr * 0.62, isSunBaked: false });
        this.thermals.push({ x: 2940, radius: 118, lift: 48 * naturalStr, strength: naturalStr * 0.65, isSunBaked: false });
      }

      // 生成轻柔螺旋上升的暖金热气流丝带粒子
      for (let i = 0; i < this.thermals.length; i++) {
        const th = this.thermals[i];
        const rate = th.isSunBaked ? 5.5 * th.strength : 2.2 * th.strength;
        if (Math.random() < dt * rate && this.thermalWisps.length < 30) {
          const wx = th.x + (Math.random() - 0.5) * th.radius * 1.15;
          const gy = sim.getGroundY(wx);
          this.thermalWisps.push({
            x: wx,
            baseX: wx,
            y: gy - 8,
            vy: -(48 + th.strength * 44),
            amp: 10 + Math.random() * 12,
            freq: 3.4 + Math.random() * 1.6,
            life: 2.3 + Math.random() * 0.9,
            maxLife: 3.2,
            phase: Math.random() * Math.PI * 2,
            gold: th.isSunBaked,
          });
        }
      }

      for (let i = this.thermalWisps.length - 1; i >= 0; i--) {
        const w = this.thermalWisps[i];
        w.life -= dt;
        if (w.life <= 0 || w.y < 140) {
          this.thermalWisps.splice(i, 1);
          continue;
        }
        w.baseX += sim.wind * 0.08 * dt;
        w.y += w.vy * dt;
        w.x = w.baseX + Math.sin(sim.time * w.freq + w.phase) * w.amp;
      }
    }

    /** 2. 风行滑翔信使空气动力模拟 */
    updateGlider(dt) {
      const sim = this.sim;
      const lm = sim.config.landmarks;

      if (!this.glider) {
        const weatherOk = sim.nightFactor < 0.68 && sim.rainAudioLevel < 0.58;
        if (weatherOk) {
          // 顺风加快发信频率，让玩家划风时立刻能看到滑翔翼起飞
          const tierFactor = this.village && this.village.tier >= 1 ? 1.25 : 1.0;
          const windFactor = sim.wind > 38 ? 2.1 : 1.0;
          this.gliderCooldown -= dt * tierFactor * windFactor;
          if (this.gliderCooldown <= 0) {
            this.launchGlider();
          }
        }
        return;
      }

      const g = this.glider;
      g.boostGlow = Math.max(0, g.boostGlow - dt * 1.4);

      if (g.state === 'flying') {
        // 1) 水平速度：基础巡航 + 全局风场顺逆风调制
        const targetVx = clamp(66 + sim.wind * 0.54, 24, 175);
        g.vx += (targetVx - g.vx) * Math.min(1, dt * 1.6);

        // 2) 垂直速度：自然轻滑翔下沉 + 顺风翼面微升力 - 雨雪负重 + 热上升气流强托举！
        const localRain = sim.isRainingAt(g.x);
        const speedLift = clamp((g.vx - 62) * 0.16, -6, 18);
        let thermalLift = 0;
        g.inThermal = false;
        for (let i = 0; i < this.thermals.length; i++) {
          const th = this.thermals[i];
          const dx = Math.abs(g.x - th.x);
          if (dx < th.radius) {
            const k = 1 - dx / th.radius;
            thermalLift += th.lift * k;
            if (k > 0.25) g.inThermal = true;
          }
        }

        // 接近高山迎风坡时，顺西风还能借地形上升气流爬坡！
        const slopeLift = g.x > 2580 && g.x < 3580 && sim.wind > 24 ? clamp(sim.wind * 0.18, 0, 26) : 0;
        const rainWeight = localRain ? 18 : 0;
        const gravitySink = 11.5;

        const targetVy = clamp(gravitySink + rainWeight - speedLift - thermalLift - slopeLift, -92, 58);
        g.vy += (targetVy - g.vy) * Math.min(1, dt * 2.4);

        // 柔和上限保护（避免飞出画布顶边）
        if (g.y < 105 && g.vy < 0) {
          g.vy *= Math.pow(0.06, dt);
        }

        g.x += g.vx * dt;
        g.y = clamp(g.y + g.vy * dt, 86, this.h - 40);

        // 优雅俯仰角
        const targetPitch = clamp(Math.atan2(g.vy, Math.max(30, g.vx)), -0.42, 0.36);
        g.pitch += (targetPitch - g.pitch) * Math.min(1, dt * 6);

        // 记录尾迹
        g.trail.push({ x: g.x, y: g.y });
        if (g.trail.length > 26) g.trail.shift();

        if (g.inThermal && Math.random() < dt * 10) {
          this.spawnAirSparkle(g.x - 8, g.y + 4, 1, '#ffe894');
        }

        // 低空提示脉冲（仅当离地过近时浮现一枚极淡的上升风小象形提醒）
        const groundY = sim.getGroundY(g.x);
        const altitude = groundY - g.y;
        g.lowWarn = altitude < 64 && g.x < lm.alpineHutX - 90 ? clamp(1 - altitude / 64, 0, 1) : 0;

        // 检测是否顺利抵达雪山气象石木小屋！
        if (g.x >= lm.alpineHutX - 58 && g.x <= lm.alpineHutX + 55) {
          g.state = 'delivered';
          g.stateTimer = 2.8;
          g.x = lm.alpineHutX - 20;
          g.y = sim.getGroundY(g.x) + 4;
          g.pitch = -0.06;
          this.onGliderDelivered();
          return;
        }

        // 飞过头出界或轻轻迫降草坡
        if (g.x > this.w - 30) {
          this.glider = null;
          this.gliderCooldown = 16.0;
          return;
        }
        if (g.y >= groundY - 8) {
          g.y = groundY - 8;
          g.state = 'landed';
          g.stateTimer = 2.8;
          g.pitch = 0.08;
          this.spawnAirSparkle(g.x, g.y + 4, 5, '#efe4cc');
        }
      } else {
        g.stateTimer -= dt;
        if (g.stateTimer <= 0) {
          this.glider = null;
          this.gliderCooldown = g.state === 'delivered' ? 22.0 : 14.0;
        }
      }
    }

    onGliderDelivered() {
      const sim = this.sim;
      const obs = this.observer;
      this.gliderDeliveries++;

      if (sim.audio && sim.audio.playGliderDeliver) {
        sim.audio.playGliderDeliver();
      }
      // 观测员欢呼并立刻放飞一枚庆典探空气球！
      if (obs) {
        obs.state = 'cheer';
        obs.stateTimer = 2.8;
        obs.wish = { type: 'heart', timer: 3.2, maxTimer: 3.2 };
        this.spawnWeatherBalloon(obs.x, obs.y - 28, true);
      }
      // 回馈村落繁荣与 2 株稀有雪莲/高山龙胆花
      if (this.village) {
        this.village.addProsperity(2.8, obs ? obs.x : 3620, obs ? obs.y - 38 : 390, 'heart');
      }
      this.spawnAlpineBloom();
      this.spawnAlpineBloom();
      if (this.ecology) {
        this.ecology.spawnRareFlower();
      }
      this.spawnAirSparkle(obs ? obs.x : 3620, obs ? obs.y - 24 : 400, 10, '#fff0a4');
    }

    /** 3. 雪山气象观测员行为与探空气球物理 */
    updateObserverAndBalloons(dt) {
      const sim = this.sim;
      const obs = this.observer;
      const lm = sim.config.landmarks;

      if (obs) {
        obs.carryingLantern = sim.nightFactor > 0.35 || sim.duskFactor > 0.55;
        if (obs.wish) {
          obs.wish.timer -= dt;
          if (obs.wish.timer <= 0) obs.wish = null;
        }

        // 定期或在地形云翻山/融雪旺盛时触发放飞探空气球！
        this._balloonAutoTimer -= dt;
        const activeMeteoEvent =
          sim.orographicIntensity > 0.28 ||
          (this.alpine && this.alpine.snowMeltRate > 0.34);
        const wantLaunch =
          this.balloons.length < 2 &&
          obs.state !== 'cheer' &&
          obs.state !== 'launch' &&
          ((activeMeteoEvent && this._balloonAutoTimer < 14.0) || this._balloonAutoTimer <= 0);

        if (wantLaunch) {
          this._balloonAutoTimer = 26.0 + Math.random() * 8.0;
          obs.state = 'launch';
          obs.stateTimer = 1.6;
          obs.facing = -1;
          this.spawnWeatherBalloon(obs.x - 4, obs.y - 28, false);
        }

        if (obs.state === 'cheer') {
          obs.stateTimer -= dt;
          obs.cheerJump = Math.abs(Math.sin(sim.time * 11 + obs.seed)) * 7.5;
          if (obs.stateTimer <= 0) {
            obs.state = 'observe';
            obs.stateTimer = 3.0;
            obs.cheerJump = 0;
          }
        } else if (obs.state === 'launch') {
          obs.stateTimer -= dt;
          obs.cheerJump = 0;
          if (obs.stateTimer <= 0) {
            obs.state = 'observe';
            obs.stateTimer = 3.2;
          }
        } else if (obs.state === 'observe') {
          obs.vx = 0;
          obs.cheerJump = 0;
          // 滑翔翼接近时主动转头朝向西边眺望！
          if (this.glider && this.glider.state === 'flying' && this.glider.x > 2500) {
            obs.facing = -1;
          }
          obs.stateTimer -= dt;
          if (obs.stateTimer <= 0) {
            obs.state = 'patrol';
            obs.targetX = lerp(3586, 3662, Math.random());
          }
        } else if (obs.state === 'patrol') {
          const dx = obs.targetX - obs.x;
          if (Math.abs(dx) < 4) {
            obs.vx = 0;
            obs.state = 'observe';
            obs.facing = obs.x > lm.alpineHutX ? -1 : (Math.random() < 0.7 ? -1 : 1);
            obs.stateTimer = 3.0 + Math.random() * 3.5;
          } else {
            const dir = dx > 0 ? 1 : -1;
            obs.facing = dir;
            obs.vx = dir * 28;
            obs.x = clamp(obs.x + obs.vx * dt, 3582, 3666);
            obs.walkCycle += dt * 7.5;
          }
        }
        obs.y = sim.getGroundY(obs.x) + 12;
      }

      // 更新全部高空探空气球
      for (let i = this.balloons.length - 1; i >= 0; i--) {
        const b = this.balloons[i];
        b.life -= dt;
        if (b.life <= 0 || b.y < 18) {
          this.balloons.splice(i, 1);
          continue;
        }
        const targetVx = sim.wind * 0.44 + Math.sin(sim.time * 0.9 + b.phase) * 10;
        b.vx += (targetVx - b.vx) * Math.min(1, dt * 1.8);
        const targetVy = -22 + Math.sin(sim.time * 1.5 + b.phase) * 5;
        b.vy += (targetVy - b.vy) * Math.min(1, dt * 1.5);

        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.x > this.w + 40) b.x = -30;
        if (b.x < -40) b.x = this.w + 30;

        // 柔和钟摆晃动
        const targetSway = clamp(-sim.wind * 0.0012, -0.25, 0.25);
        b.swayVel += (targetSway - b.sway) * 10 * dt;
        b.swayVel *= Math.pow(0.20, dt);
        b.sway += b.swayVel * dt;
      }
    }

    /** 4. 林间梅花鹿群生态 AI（悠闲觅食 / 雷火受惊奔跃 / 雪夜聚群偎依） */
    updateDeer(dt) {
      const sim = this.sim;
      const coldOrNight = sim.temperature < 0.34 || sim.nightFactor > 0.62;
      const fireDanger = sim.activeFireCount > 0;

      // 检测刚刚劈下的新闪电是否惊动鹿群
      let boltX = null;
      if (sim.lightningBolts.length > this._prevBoltCount && sim.lightningBolts.length > 0) {
        const latest = sim.lightningBolts[sim.lightningBolts.length - 1];
        boltX = latest.pts[latest.pts.length - 1].x;
      }

      for (let i = 0; i < this.deer.length; i++) {
        const d = this.deer[i];

        // 受惊判定：附近落雷或森林起火
        if ((boltX !== null && Math.abs(d.x - boltX) < 520) || (fireDanger && d.state !== 'flee' && Math.random() < dt * 0.9)) {
          d.state = 'flee';
          const awayDir = boltX !== null ? (d.x >= boltX ? 1 : -1) : (d.x > 2350 ? -1 : 1);
          d.targetX = clamp(d.x + awayDir * (170 + Math.random() * 140), 2035, 2665);
          d.timer = 2.6;
        }

        if (d.state === 'flee') {
          const dx = d.targetX - d.x;
          d.neckTilt += (0 - d.neckTilt) * Math.min(1, dt * 8);
          if (Math.abs(dx) < 8 || d.timer <= 0) {
            d.state = 'alert';
            d.timer = 2.2;
          } else {
            const dir = dx > 0 ? 1 : -1;
            d.facing = dir;
            d.x = clamp(d.x + dir * 108 * dt, 2030, 2675);
            d.jumpPhase += dt * 11.5;
            d.walkPhase += dt * 12;
            d.timer -= dt;
          }
          continue;
        }

        // v1.9.0 若东境雪山露天温泉正在氤氲开放：寒冬或晴雪时鹿群漫步至汤池畔饮水取暖！
        const activeOnsen = sim.climate && sim.climate.getActiveOnsenSpot ? sim.climate.getActiveOnsenSpot() : null;
        if (activeOnsen && !fireDanger && (coldOrNight || i === 0 || i === 2)) {
          const onsenSlots = [activeOnsen.x - 42, activeOnsen.x + 36, activeOnsen.x - 24];
          const spotX = clamp(onsenSlots[i % onsenSlots.length], 2035, 2665);
          const dxO = spotX - d.x;
          if (Math.abs(dxO) > 10) {
            d.state = 'walk';
            const dir = dxO > 0 ? 1 : -1;
            d.facing = dir;
            d.x = clamp(d.x + dir * 26 * dt, 2030, 2675);
            d.walkPhase += dt * 6.0;
            d.neckTilt += (0.2 - d.neckTilt) * Math.min(1, dt * 4);
          } else {
            d.facing = d.x < activeOnsen.x ? 1 : -1;
            d.state = i === 0 ? 'graze' : 'huddle';
            d.neckTilt += ((i === 0 ? 0.85 : 0.12) - d.neckTilt) * Math.min(1, dt * 4);
          }
          continue;
        }

        // 寒冬降雪或深夜：三只鹿自然聚拢到避风松林空地（x ≈ 2320）卧下取暖
        if (coldOrNight && !fireDanger) {
          const huddleX = 2295 + i * 24;
          const dx = huddleX - d.x;
          if (Math.abs(dx) > 10) {
            d.state = 'walk';
            const dir = dx > 0 ? 1 : -1;
            d.facing = dir;
            d.x = clamp(d.x + dir * 24 * dt, 2030, 2675);
            d.walkPhase += dt * 5.8;
            d.neckTilt += (0.2 - d.neckTilt) * Math.min(1, dt * 4);
          } else {
            d.state = 'huddle';
            d.neckTilt += (0.15 - d.neckTilt) * Math.min(1, dt * 4);
          }
          continue;
        } else if (d.state === 'huddle') {
          d.state = 'graze';
          d.timer = 2.0 + Math.random() * 2.0;
        }

        // 正常白昼悠闲生态循环
        d.timer -= dt;
        if (d.state === 'walk') {
          const dx = d.targetX - d.x;
          d.neckTilt += (0.15 - d.neckTilt) * Math.min(1, dt * 5);
          if (Math.abs(dx) < 6 || d.timer <= 0) {
            d.state = Math.random() < 0.72 ? 'graze' : 'alert';
            d.timer = 2.8 + Math.random() * 4.2;
          } else {
            const dir = dx > 0 ? 1 : -1;
            d.facing = dir;
            d.x = clamp(d.x + dir * 24 * dt, 2030, 2675);
            d.walkPhase += dt * 6.0;
          }
        } else if (d.state === 'graze') {
          d.neckTilt += (1.0 - d.neckTilt) * Math.min(1, dt * 4.0);
          if (d.timer <= 0) {
            d.state = Math.random() < 0.65 ? 'walk' : 'alert';
            if (d.state === 'walk') {
              // v1.8.2 若林坡长出雷雨荧光蘑菇环，好奇的小鹿会主动走过去闻嗅！
              const nearRing =
                sim.seasonal && sim.seasonal.getNearestFairyRing
                  ? sim.seasonal.getNearestFairyRing(d.x, 340)
                  : null;
              if (nearRing && nearRing.x >= 2000 && nearRing.x <= 2670 && Math.random() < 0.72) {
                d.targetX = clamp(nearRing.x + (d.x < nearRing.x ? -18 : 18), 2035, 2665);
              } else {
                const anchor = d.kind === 'fawn' ? this.deer[1].x : d.homeX;
                d.targetX = clamp(anchor + (Math.random() - 0.5) * 190, 2035, 2665);
              }
              d.timer = 6.0;
            } else {
              d.timer = 1.8 + Math.random() * 2.2;
            }
          }
        } else {
          // 'alert' 机警抬头观望
          d.neckTilt += (0 - d.neckTilt) * Math.min(1, dt * 6);
          if (d.timer <= 0) {
            d.state = Math.random() < 0.6 ? 'graze' : 'walk';
            if (d.state === 'walk') {
              d.targetX = clamp(d.homeX + (Math.random() - 0.5) * 200, 2035, 2665);
              d.timer = 5.5;
            } else {
              d.timer = 3.0 + Math.random() * 3.5;
            }
          }
        }
      }
    }

    /** 5. 叠瀑双潭白鹭生态 AI（丰水驻足涉水捕鱼 / 枯水暴风展翅盘旋） */
    updateEgrets(dt) {
      const sim = this.sim;
      const flow = this.alpine ? this.alpine.watershedFlow : 0.45;
      const badWeather = flow < 0.24 || Math.abs(sim.wind) > 205 || sim.lightningBolts.length > 0 || sim.activeFireCount > 0;

      for (let i = 0; i < this.egrets.length; i++) {
        const eg = this.egrets[i];

        if (badWeather && eg.state !== 'fly') {
          eg.state = 'fly';
          eg.flyAngle = eg.seed + sim.time * 0.4;
          eg.timer = 5.0 + Math.random() * 3.0;
        }

        if (eg.state === 'fly') {
          eg.wingPhase += dt * 7.2;
          eg.flyAngle += dt * (0.55 + i * 0.12);
          const tx = eg.flyCenterX + Math.cos(eg.flyAngle) * 145 + clamp(sim.wind * 0.18, -35, 35);
          const ty = eg.flyCenterY + Math.sin(eg.flyAngle * 1.3) * 38;
          eg.facing = tx >= eg.x ? 1 : -1;
          eg.x += (tx - eg.x) * Math.min(1, dt * 2.4);
          eg.y += (ty - eg.y) * Math.min(1, dt * 2.4);
          eg.timer -= dt;
          if (!badWeather && flow >= 0.30 && eg.timer <= 0) {
            eg.state = 'return';
          }
        } else if (eg.state === 'return') {
          eg.wingPhase += dt * 6.5;
          const dx = eg.homeX - eg.x;
          const dy = eg.homeY - eg.y;
          eg.facing = dx >= 0 ? 1 : -1;
          eg.x += dx * Math.min(1, dt * 2.2);
          eg.y += dy * Math.min(1, dt * 2.2);
          if (Math.hypot(dx, dy) < 6) {
            eg.x = eg.homeX;
            eg.y = eg.homeY;
            eg.facing = 1;
            eg.state = 'wade';
            eg.timer = 2.5 + Math.random() * 3.0;
          }
        } else if (eg.state === 'wade') {
          eg.x += (eg.homeX + Math.sin(sim.time * 0.6 + eg.seed) * 7 - eg.x) * Math.min(1, dt * 2);
          eg.y = eg.homeY;
          eg.facing = 1;
          eg.timer -= dt;
          if (eg.timer <= 0) {
            if (flow >= 0.32 && Math.random() < 0.72) {
              eg.state = 'stalk';
              eg.timer = 1.4;
            } else {
              eg.timer = 2.6 + Math.random() * 2.5;
            }
          }
        } else if (eg.state === 'stalk') {
          eg.timer -= dt;
          if (eg.timer <= 0) {
            eg.state = 'strike';
            eg.strikeProg = 0;
          }
        } else if (eg.state === 'strike') {
          eg.strikeProg += dt * 2.6;
          if (eg.strikeProg >= 0.45 && eg.strikeProg - dt * 2.6 < 0.45) {
            // 啄水泛起清亮水圈与小银鱼水光！
            this.egretRipples.push({
              x: eg.x + eg.facing * 14,
              y: eg.y + 1,
              r: 3,
              life: 1.0,
              maxLife: 1.0,
            });
            this.spawnAirSparkle(eg.x + eg.facing * 14, eg.y - 3, 2, '#d8f6ff');
          }
          if (eg.strikeProg >= 1.0) {
            eg.state = 'wade';
            eg.strikeProg = 0;
            eg.timer = 3.5 + Math.random() * 4.5;
          }
        }
      }

      for (let i = this.egretRipples.length - 1; i >= 0; i--) {
        const rp = this.egretRipples[i];
        rp.life -= dt;
        if (rp.life <= 0) {
          this.egretRipples.splice(i, 1);
          continue;
        }
        rp.r += dt * 16;
      }
    }

    updateAirParticles(dt) {
      for (let i = this.airParticles.length - 1; i >= 0; i--) {
        const p = this.airParticles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.airParticles.splice(i, 1);
          continue;
        }
        p.x += (p.vx + this.sim.wind * 0.08) * dt;
        p.y += p.vy * dt;
      }
    }

    // ==================== 分层渲染接口 ====================

    /** Pass 1a（贴地东境雪莲与叠瀑浅滩白鹭） */
    renderAlpineGroundExtras(ctx) {
      this.renderAlpineBlooms(ctx);
      this.renderWadingEgrets(ctx);
    }

    /** 收集林间梅花鹿群与雪山观测员至统一 anchorY 深度队列（与全部树木、小屋同层严密排序，彻底杜绝穿模！） */
    collectSlopeActorItems(queue, ctx) {
      for (let i = 0; i < this.deer.length; i++) {
        const d = this.deer[i];
        const anchorY = this.sim.getGroundY(d.x) + d.depthOffset;
        queue.push({
          anchorY,
          tie: 19,
          draw: () => this.drawDeer(ctx, d),
        });
      }
      if (this.observer) {
        const obs = this.observer;
        queue.push({
          anchorY: obs.y,
          tie: 20,
          draw: () => this.drawAlpineObserver(ctx, obs),
        });
      }
    }

    /** 兼容入口 */
    renderAlpineActors(ctx) {
      this.renderAlpineGroundExtras(ctx);
      if (this.observer) {
        this.drawAlpineObserver(ctx, this.observer);
      }
    }

    renderForestWildlife(ctx) {
      const sorted = this.deer.slice().sort((a, b) => {
        const ya = this.sim.getGroundY(a.x) + a.depthOffset;
        const yb = this.sim.getGroundY(b.x) + b.depthOffset;
        return ya - yb;
      });
      for (let i = 0; i < sorted.length; i++) {
        this.drawDeer(ctx, sorted[i]);
      }
    }

    /** Pass 3（天空/高空动态生态：热气流丝带、探空气球、振翅白鹭与风行滑翔信使） */
    renderSkyWildlifeAndAir(ctx, mistStamp) {
      this.renderThermalWisps(ctx);
      this.renderWeatherBalloons(ctx);
      this.renderFlyingEgrets(ctx);
      this.renderGlider(ctx, mistStamp);
      this.renderAirParticles(ctx);
    }

    // ==================== 手绘水彩绘制细节 ====================

    renderAlpineBlooms(ctx) {
      if (this.alpineBlooms.length === 0) return;
      const t = this.sim.time;
      const windSway = clamp(this.sim.wind * 0.012, -2.8, 2.8);

      ctx.save();
      for (let i = 0; i < this.alpineBlooms.length; i++) {
        const f = this.alpineBlooms[i];
        const sc = f.grow * f.scale;
        const sway = Math.sin(t * 2.5 + f.phase) * 1.4 + windSway;
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.scale(sc, sc);

        ctx.strokeStyle = 'rgba(78, 126, 98, 0.72)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(0, 3);
        ctx.quadraticCurveTo(sway * 0.4, -2, sway, -7);
        ctx.stroke();

        if (f.kind === 'lotus') {
          // 冰白晶透高山雪莲（星状雪白瓣 + 淡青金花蕊）
          for (let p = 0; p < 6; p++) {
            const ang = (p / 6) * Math.PI * 2 + f.phase * 0.3;
            ctx.fillStyle = p % 2 === 0 ? '#ffffff' : '#dceef8';
            ctx.beginPath();
            ctx.ellipse(sway + Math.cos(ang) * 3.1, -7 + Math.sin(ang) * 2.4, 2.3, 1.3, ang, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = '#f5de88';
          ctx.beginPath();
          ctx.arc(sway, -7, 1.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // 高山宝蓝龙胆花
          for (let p = 0; p < 5; p++) {
            const ang = (p / 5) * Math.PI * 2;
            ctx.fillStyle = '#5c9be0';
            ctx.beginPath();
            ctx.arc(sway + Math.cos(ang) * 2.6, -7 + Math.sin(ang) * 2.4, 1.9, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = '#fff5c4';
          ctx.beginPath();
          ctx.arc(sway, -7, 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
    }

    drawAlpineObserver(ctx, o) {
      const sim = this.sim;
      const t = sim.time;
      const isWalking = o.state === 'patrol';
      const stepBob = isWalking ? Math.abs(Math.sin(o.walkCycle)) * 2.0 : 0;
      const windLean = clamp(sim.wind * 0.0012, -0.18, 0.18);

      ctx.save();
      ctx.translate(o.x, o.y);

      // 贴地岩影
      ctx.fillStyle = 'rgba(42, 62, 80, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 1.5, 7.2, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(0, -o.cheerJump - stepBob);
      ctx.rotate(windLean * 0.45);
      ctx.scale(o.facing, 1);

      const legSwing = isWalking ? Math.sin(o.walkCycle) * 3.8 : 0;
      // 深灰登山靴腿
      ctx.strokeStyle = '#484f5c';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-2, -8); ctx.lineTo(-2 - legSwing, 0.5);
      ctx.moveTo(2, -8);  ctx.lineTo(2 + legSwing, 0.5);
      ctx.stroke();

      // 温暖芥末黄高山冲锋风衣
      ctx.fillStyle = '#d89a42';
      ctx.strokeStyle = 'rgba(72, 52, 36, 0.52)';
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(-4.8, -18.5);
      ctx.lineTo(4.8, -18.5);
      ctx.lineTo(6.4, -7.2);
      ctx.lineTo(-6.4, -7.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 迎风翻飞的青蓝羊绒长围巾
      const scarfDir = sim.wind * o.facing >= 0 ? 1 : -1;
      const scarfLen = 6 + clamp(Math.abs(sim.wind) * 0.04, 0, 8);
      const scarfWave = Math.sin(t * 8.0 + o.seed) * 2.2;
      ctx.strokeStyle = '#4c8896';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-3.8, -17.5);
      ctx.lineTo(3.8, -17.5);
      ctx.moveTo(scarfDir * 2.5, -17.5);
      ctx.quadraticCurveTo(scarfDir * (scarfLen * 0.6), -17 + scarfWave, scarfDir * scarfLen, -14.5 + scarfWave);
      ctx.stroke();

      // 手臂动作：放飞气球 / 举望远镜 / 欢呼 / 夜提暖灯
      ctx.strokeStyle = '#c88b36';
      ctx.lineWidth = 2.2;
      if (o.state === 'cheer' || o.state === 'launch') {
        const wave = Math.sin(t * 13) * 2.8;
        ctx.beginPath();
        ctx.moveTo(-4, -16); ctx.lineTo(-7.5, -24 + wave);
        ctx.moveTo(4, -16);  ctx.lineTo(7.5, -24 - wave);
        ctx.stroke();
      } else if (o.carryingLantern) {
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
      } else if (o.state === 'observe') {
        // 举起黄铜小望远镜观云
        ctx.beginPath();
        ctx.moveTo(3.2, -16); ctx.lineTo(6.2, -22.2);
        ctx.stroke();
        ctx.fillStyle = '#5a4a3c';
        ctx.fillRect(4.5, -23.5, 5.2, 2.4);
      } else {
        const armSwing = isWalking ? -Math.sin(o.walkCycle) * 3.0 : 0;
        ctx.beginPath();
        ctx.moveTo(3.5, -16); ctx.lineTo(5 + armSwing, -10.5);
        ctx.stroke();
      }

      // 暖润小脸
      ctx.fillStyle = '#fde6cd';
      ctx.strokeStyle = 'rgba(84, 60, 44, 0.45)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.arc(0, -22.5, 4.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#4a382c';
      ctx.beginPath();
      ctx.arc(2.0, -22.8, 0.85, 0, Math.PI * 2);
      ctx.fill();

      // 砖红色毛线帽 + 奶油毛球
      ctx.fillStyle = '#b85446';
      ctx.strokeStyle = 'rgba(72, 36, 30, 0.48)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.arc(0, -24.8, 4.9, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff8ea';
      ctx.beginPath();
      ctx.arc(0, -30.2, 1.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // 高寒空气中的细白哈气
      if (Math.sin(t * 2.1 + o.seed) > 0.35) {
        const bp = (Math.sin(t * 2.1 + o.seed) - 0.35) / 0.65;
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.52 * (1 - bp)).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(o.facing * (7 + bp * 6), -22 - bp * 4, 2.0 + bp * 2.0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 欢呼爱心气泡
      if (o.wish && o.wish.type === 'heart' && this.village && this.village.drawWishBubble) {
        this.village.drawWishBubble(ctx, 0, -44 - o.cheerJump, 'heart', t + o.seed);
      }

      ctx.restore();
    }

    renderWeatherBalloons(ctx) {
      if (this.balloons.length === 0) return;
      const t = this.sim.time;
      const ink = 'rgba(74, 54, 40, 0.50)';

      ctx.save();
      for (let i = 0; i < this.balloons.length; i++) {
        const b = this.balloons[i];
        const fade = Math.min(1, b.life / 3.0) * smoothstep(20, 75, b.y);
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.translate(b.x, b.y);
        ctx.rotate(b.sway);

        const r = b.r;
        // 细垂线与微型木质气象仪小吊篮
        ctx.strokeStyle = 'rgba(84, 68, 54, 0.55)';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(-r * 0.25, r * 0.9); ctx.lineTo(-2.2, r * 1.85);
        ctx.moveTo(r * 0.25, r * 0.9);  ctx.lineTo(2.2, r * 1.85);
        ctx.stroke();

        ctx.fillStyle = '#c49662';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 0.8;
        ctx.fillRect(-3.4, r * 1.85, 6.8, 4.8);
        ctx.strokeRect(-3.4, r * 1.85, 6.8, 4.8);

        // 随风飘舞的彩色尾带
        const tailDir = this.sim.wind >= 0 ? 1 : -1;
        const tailWave = Math.sin(t * 7.5 + b.phase) * 2.5;
        ctx.strokeStyle = b.pal.main;
        ctx.lineWidth = 1.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, r * 2.33);
        ctx.quadraticCurveTo(tailDir * 6, r * 2.6 + tailWave, tailDir * 12, r * 2.85 - tailWave * 0.6);
        ctx.stroke();

        // 柔和梨形气球主体（水彩条纹 + 高光）
        ctx.beginPath();
        ctx.moveTo(0, r * 1.05);
        ctx.bezierCurveTo(-r * 0.95, r * 0.55, -r * 1.05, -r * 0.95, 0, -r * 1.05);
        ctx.bezierCurveTo(r * 1.05, -r * 0.95, r * 0.95, r * 0.55, 0, r * 1.05);
        ctx.closePath();

        const bg = ctx.createRadialGradient(-r * 0.28, -r * 0.35, 1, 0, 0, r * 1.15);
        bg.addColorStop(0, '#fffef8');
        bg.addColorStop(0.35, b.pal.main);
        bg.addColorStop(1, b.pal.shade);
        ctx.fillStyle = bg;
        ctx.fill();

        // 中央奶油白竖条纹
        ctx.save();
        ctx.clip();
        ctx.fillStyle = b.pal.stripe;
        ctx.globalAlpha = fade * 0.82;
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.05, r * 0.34, r * 1.12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.strokeStyle = ink;
        ctx.lineWidth = 0.95;
        ctx.stroke();

        ctx.restore();
      }
      ctx.restore();
    }

    renderThermalWisps(ctx) {
      if (this.thermalWisps.length === 0) return;
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < this.thermalWisps.length; i++) {
        const w = this.thermalWisps[i];
        const a = Math.sin((w.life / w.maxLife) * Math.PI) * (w.gold ? 0.34 : 0.19);
        ctx.strokeStyle = w.gold
          ? `rgba(255, 242, 184, ${a.toFixed(3)})`
          : `rgba(255, 253, 242, ${a.toFixed(3)})`;
        ctx.lineWidth = w.gold ? 2.1 : 1.5;
        ctx.beginPath();
        ctx.moveTo(w.x, w.y);
        ctx.quadraticCurveTo(w.x - 6, w.y + 12, w.x + 2, w.y + 24);
        ctx.stroke();
      }
      ctx.restore();
    }

    /** 绘制清透吉卜力手绘风行滑翔信使（双翼木框帆布滑翔翼 + 小邮包 + 珊瑚红飘带尾迹） */
    renderGlider(ctx, mistStamp) {
      if (!this.glider) return;
      const g = this.glider;
      const t = this.sim.time;
      const fade = g.state === 'flying' ? 1 : clamp(g.stateTimer / 1.2, 0, 1);

      // 1) 柔和飘逸的白云尾迹滑流线
      if (g.trail.length > 2 && g.state === 'flying') {
        ctx.save();
        ctx.lineCap = 'round';
        for (let i = 1; i < g.trail.length; i++) {
          const frac = i / g.trail.length;
          const a = frac * (0.24 + g.boostGlow * 0.28 + (g.inThermal ? 0.18 : 0));
          ctx.strokeStyle = g.inThermal
            ? `rgba(255, 240, 178, ${a.toFixed(3)})`
            : `rgba(255, 253, 246, ${a.toFixed(3)})`;
          ctx.lineWidth = 1.2 + frac * 1.8;
          ctx.beginPath();
          ctx.moveTo(g.trail[i - 1].x, g.trail[i - 1].y);
          ctx.lineTo(g.trail[i].x, g.trail[i].y);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 2) 滑翔翼本体
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(g.x, g.y);
      ctx.rotate(g.pitch);

      // 热气流/顺风助推时的柔和暖金翼晕
      if ((g.inThermal || g.boostGlow > 0.1) && g.state === 'flying') {
        const haloA = Math.max(g.inThermal ? 0.36 : 0, g.boostGlow * 0.42);
        const hg = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
        hg.addColorStop(0, `rgba(255, 244, 186, ${haloA.toFixed(3)})`);
        hg.addColorStop(1, 'rgba(255, 244, 186, 0)');
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, Math.PI * 2);
        ctx.fill();
      }

      // 尾部珊瑚红信使小丝带（迎风轻颤）
      const ribWave = Math.sin(t * 14 + g.phase) * 2.8;
      ctx.strokeStyle = '#df684c';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.quadraticCurveTo(-22, ribWave * 0.6, -29, -ribWave);
      ctx.stroke();

      // 后侧副翼（柔和暗暖白）
      ctx.fillStyle = '#eae0c8';
      ctx.strokeStyle = 'rgba(84, 62, 42, 0.52)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-5, -2);
      ctx.lineTo(5, -10.5);
      ctx.lineTo(13, -7.5);
      ctx.lineTo(6, -1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 流线轻木机身 + 机腹小牛皮邮袋
      ctx.fillStyle = '#9c6e44';
      ctx.beginPath();
      ctx.moveTo(-15, 0.5);
      ctx.quadraticCurveTo(0, -2.5, 16, 0.5);
      ctx.quadraticCurveTo(2, 3.2, -15, 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#d48652';
      ctx.fillRect(-3, 1.5, 6, 4.2);
      ctx.strokeRect(-3, 1.5, 6, 4.2);

      // 主翼（奶油帆布滑翔大翼 + 暖红翼尖饰带）
      const wingGrad = ctx.createLinearGradient(-8, -3, 14, 7);
      wingGrad.addColorStop(0, '#fffef7');
      wingGrad.addColorStop(0.7, '#f5e8cc');
      wingGrad.addColorStop(1, '#dfd0b0');
      ctx.fillStyle = wingGrad;
      ctx.beginPath();
      ctx.moveTo(-7, 0);
      ctx.lineTo(12, -1.5);
      ctx.lineTo(4, 9.5);
      ctx.lineTo(-10, 6.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 翼面珊瑚红条纹徽记
      ctx.strokeStyle = '#d8664a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-1, 1.2);
      ctx.lineTo(-3, 6.8);
      ctx.stroke();

      // 尾舵
      ctx.fillStyle = '#f6ebd2';
      ctx.strokeStyle = 'rgba(84, 62, 42, 0.50)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(-17, -6.2);
      ctx.lineTo(-10.5, -1.0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.restore();

      // 3) 飞行过低时的极淡无字托风提醒（帮助玩家直观上手划风护航）
      if (g.state === 'flying' && g.lowWarn > 0.15) {
        const bob = Math.sin(t * 6.0) * 2.5;
        ctx.save();
        ctx.globalAlpha = g.lowWarn * 0.85;
        ctx.translate(g.x, g.y - 24 + bob);
        ctx.fillStyle = 'rgba(255, 252, 242, 0.88)';
        ctx.strokeStyle = 'rgba(92, 134, 152, 0.52)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.arc(0, 0, 9.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // 向上轻扬的微风双弧图标
        ctx.strokeStyle = '#4e9cb2';
        ctx.lineWidth = 1.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-4, 2.5); ctx.quadraticCurveTo(0, -1, 4, -3.5);
        ctx.moveTo(1.2, -3.5); ctx.lineTo(4.2, -3.6); ctx.lineTo(3.4, -0.6);
        ctx.stroke();
        ctx.restore();
      }
    }

    /** 绘制清透吉卜力手绘林间梅花鹿（含鹿角雄鹿、优雅斑点与奔跃姿态） */
    drawDeer(ctx, d) {
      const sim = this.sim;
      const t = sim.time;
      const gy = sim.getGroundY(d.x) + d.depthOffset;
      const sc = d.scale;
      const isFlee = d.state === 'flee';
      const isWalk = d.state === 'walk';
      const isHuddle = d.state === 'huddle';
      const leapY = isFlee ? Math.abs(Math.sin(d.jumpPhase)) * 11 : isWalk ? Math.abs(Math.sin(d.walkPhase)) * 1.8 : 0;

      ctx.save();
      ctx.translate(d.x, gy);
      ctx.scale(d.facing * sc, sc);

      // 贴地林荫柔影
      ctx.fillStyle = 'rgba(34, 62, 48, 0.25)';
      ctx.beginPath();
      ctx.ellipse(0, 2, isHuddle ? 13 : 12.5, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(0, -leapY);

      if (isHuddle) {
        // 雪夜卧伏取暖姿态（缩腿卷身）
        ctx.fillStyle = '#b97e4a';
        ctx.strokeStyle = 'rgba(72, 48, 30, 0.45)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.ellipse(0, -4.5, 11.5, 5.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // 背部白斑点
        ctx.fillStyle = 'rgba(255, 246, 224, 0.78)';
        ctx.beginPath();
        ctx.arc(-4, -6.5, 1.1, 0, Math.PI * 2);
        ctx.arc(0, -7.2, 1.2, 0, Math.PI * 2);
        ctx.arc(3.5, -5.8, 1.0, 0, Math.PI * 2);
        ctx.fill();
        // 昂起的脖颈与小头
        ctx.strokeStyle = '#b97e4a';
        ctx.lineWidth = 3.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(8, -6); ctx.lineTo(11, -13);
        ctx.stroke();
        this._drawDeerHead(ctx, 11.5, -14, d.kind === 'stag', 0);
        ctx.restore();
        return;
      }

      // 四条纤细修长鹿腿
      const swing = isFlee ? Math.sin(d.jumpPhase) * 6.5 : isWalk ? Math.sin(d.walkPhase) * 3.6 : 0;
      ctx.strokeStyle = '#7c5334';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-6.5, -10); ctx.lineTo(-7.5 - swing, 1.2);
      ctx.moveTo(-4.0, -10); ctx.lineTo(-4.2 + swing * 0.7, 1.2);
      ctx.moveTo(5.0, -10);  ctx.lineTo(5.6 + swing, 1.2);
      ctx.moveTo(7.2, -10);  ctx.lineTo(7.4 - swing * 0.7, 1.2);
      ctx.stroke();

      // 暖栗色修长躯干 + 奶油腹色与翘起小白尾
      const bodyGrad = ctx.createLinearGradient(-10, -18, 10, -7);
      bodyGrad.addColorStop(0, '#c88c54');
      bodyGrad.addColorStop(0.68, '#b27542');
      bodyGrad.addColorStop(1, '#8c5a32');
      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = 'rgba(72, 48, 30, 0.46)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.ellipse(0, -12.5, 11.2, 5.4, isFlee ? -0.14 : 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 奶油白小臀尾
      ctx.fillStyle = '#fff9ea';
      ctx.beginPath();
      ctx.ellipse(-10.8, -13.5, 2.4, 2.0, -0.4, 0, Math.PI * 2);
      ctx.fill();

      // 标志性梅花白点
      ctx.fillStyle = 'rgba(255, 248, 228, 0.80)';
      const spots = [[-5, -14.2, 1.0], [-1.5, -15.0, 1.1], [2.2, -14.0, 1.0], [-3, -12.2, 0.9], [1, -12.4, 0.9]];
      for (let s = 0; s < spots.length; s++) {
        ctx.beginPath();
        ctx.arc(spots[s][0], spots[s][1], spots[s][2], 0, Math.PI * 2);
        ctx.fill();
      }

      // 优雅脖颈（随 neckTilt 平滑低头吃草 / 警觉昂首）
      const grazeAngle = d.neckTilt * 1.05 + (d.state === 'graze' ? Math.sin(t * 3.8 + d.seed) * 0.08 : 0);
      const neckLen = 10.5;
      const nx0 = 7.8;
      const ny0 = -13.8;
      const headX = nx0 + Math.sin(0.32 + grazeAngle) * neckLen;
      const headY = ny0 - Math.cos(0.32 + grazeAngle) * neckLen;

      ctx.strokeStyle = '#bc814b';
      ctx.lineWidth = 3.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(nx0, ny0);
      ctx.lineTo(headX, headY);
      ctx.stroke();

      this._drawDeerHead(ctx, headX, headY, d.kind === 'stag', grazeAngle * 0.6);
      ctx.restore();
    }

    _drawDeerHead(ctx, hx, hy, hasAntlers, tilt) {
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(tilt);

      // 灵动双耳
      ctx.fillStyle = '#b47743';
      ctx.beginPath();
      ctx.ellipse(-2.0, -3.2, 1.4, 3.0, -0.45, 0, Math.PI * 2);
      ctx.fill();

      // 雄鹿精致分叉珊瑚鹿角
      if (hasAntlers) {
        ctx.strokeStyle = '#6c523b';
        ctx.lineWidth = 1.25;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-0.5, -2.5); ctx.lineTo(-2.5, -9.5); ctx.lineTo(-0.5, -13.5);
        ctx.moveTo(-1.8, -7.2); ctx.lineTo(2.0, -10.5);
        ctx.moveTo(-2.2, -9.0); ctx.lineTo(-5.2, -11.8);
        ctx.stroke();
      }

      // 纤秀鹿头与黑鼻尖
      ctx.fillStyle = '#c48952';
      ctx.strokeStyle = 'rgba(72, 48, 30, 0.42)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(2.2, -0.5, 4.2, 2.5, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#3a2c24';
      ctx.beginPath();
      ctx.arc(5.8, -0.2, 0.9, 0, Math.PI * 2); // 鼻尖
      ctx.arc(1.8, -1.2, 0.75, 0, Math.PI * 2); // 亮眼
      ctx.fill();

      ctx.restore();
    }

    /** 绘制驻足叠瀑翡翠潭浅滩的白鹭（含倒影与啄水涟漪） */
    renderWadingEgrets(ctx) {
      // 水面涟漪
      if (this.egretRipples.length > 0) {
        ctx.save();
        for (let i = 0; i < this.egretRipples.length; i++) {
          const rp = this.egretRipples[i];
          const a = clamp(rp.life / rp.maxLife, 0, 1) * 0.75;
          ctx.strokeStyle = `rgba(248, 255, 254, ${a.toFixed(3)})`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.ellipse(rp.x, rp.y, rp.r, rp.r * 0.36, -0.1, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      for (let i = 0; i < this.egrets.length; i++) {
        const eg = this.egrets[i];
        if (eg.state === 'fly' || eg.state === 'return') continue;

        const dip = eg.state === 'strike' ? Math.sin(eg.strikeProg * Math.PI) : eg.state === 'stalk' ? 0.25 : 0;

        ctx.save();
        ctx.translate(eg.x, eg.y);
        ctx.scale(eg.facing, 1);

        // 浅水清淡倒影
        ctx.fillStyle = 'rgba(230, 248, 252, 0.28)';
        ctx.beginPath();
        ctx.ellipse(0, 3.5, 6.5, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();

        // 纤细涉水长腿
        ctx.strokeStyle = '#5a5e66';
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        ctx.moveTo(-1.2, -9.5); ctx.lineTo(-1.8, 1.5);
        ctx.moveTo(1.4, -9.5);  ctx.lineTo(1.8, 1.5);
        ctx.stroke();

        // 优雅流线白羽身躯
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = 'rgba(116, 138, 158, 0.42)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.ellipse(-1.2, -11.5, 7.6, 4.2, -0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 优雅 S 形修长白颈（啄鱼时闪电前伸！）
        const hx = lerp(6.5, 13.5, dip);
        const hy = lerp(-20.5, -1.5, dip);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(4.2, -13.2);
        ctx.quadraticCurveTo(lerp(2.0, 10.5, dip), lerp(-18.5, -12.0, dip), hx, hy);
        ctx.stroke();

        // 小白头与金黄细长喙
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(hx, hy, 2.3, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#e5a438';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(hx + 1.5, hy);
        ctx.lineTo(hx + lerp(6.8, 4.5, dip), hy + lerp(0.8, 5.2, dip));
        ctx.stroke();

        ctx.restore();
      }
    }

    /** 展翅盘旋于高空的白鹭 */
    renderFlyingEgrets(ctx) {
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < this.egrets.length; i++) {
        const eg = this.egrets[i];
        if (eg.state !== 'fly' && eg.state !== 'return') continue;

        const flap = Math.sin(eg.wingPhase) * 8.5;
        ctx.save();
        ctx.translate(eg.x, eg.y);
        ctx.scale(eg.facing, 1);

        // 舒展双翼
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(-15, -flap);
        ctx.quadraticCurveTo(-6, -4 - flap * 0.4, 0, 0);
        ctx.quadraticCurveTo(7, -4 - flap * 0.4, 15, -flap);
        ctx.stroke();

        // 纤长尾脚与前伸白颈
        ctx.strokeStyle = 'rgba(244, 250, 255, 0.92)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-8, 1); ctx.lineTo(10, -1.5);
        ctx.stroke();
        ctx.strokeStyle = '#e5a438';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(10, -1.5); ctx.lineTo(15, -1.0);
        ctx.stroke();

        ctx.restore();
      }
      ctx.restore();
    }

    renderAirParticles(ctx) {
      if (this.airParticles.length === 0) return;
      ctx.save();
      for (let i = 0; i < this.airParticles.length; i++) {
        const p = this.airParticles[i];
        const a = clamp(p.life / p.maxLife, 0, 1) * 0.88;
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1.0;
      ctx.restore();
    }
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.EasternEcology = EasternEcology;
})(window);
