// atmosphericWonders.js — v1.2 高阶大气奇观与水能四季（高寒极光 / 晨曦云海与可拨散平流雾 / 叠瀑水车木坊 / 天气驱动四季微循环）
(function (global) {
  'use strict';

  const Art = global.WeatherValley.ArtKit;
  const { clamp, lerp, smoothstep, hash1 } = Art;

  class AtmosphericWonders {
    constructor(sim, villageLife, alpine, ecology) {
      this.sim = sim;
      this.village = villageLife;
      this.alpine = alpine;
      this.ecology = ecology;
      this.w = sim.w;
      this.h = sim.h;

      // 1) 高寒极光状态（供 v1.3 奇观手账扩展对接）
      this.auroraAlpha = 0;
      this.auroraChordPlayed = false;

      // 2) 晨曦云海 & 平流雾带（可被玩家划风亲手拨散！）
      this.mistDensity = 0.36;
      this.mistPuffs = [];
      this.mistClearedCount = 0;
      this._mistClearAccum = 0;
      this._mistChimeCooldown = 0;
      this._prevNightMode = false;

      // 3) 东侧叠瀑水车木坊（靠天池下泄水流驱动的纯水能地标）
      this.millX = 2772;
      this.millY = 665;
      this.wheelX = 2813;
      this.wheelY = 668;
      this.wheelAngle = 0;
      this.wheelSplashes = [];
      this.millSmoke = [];
      this.watermillCycles = 0;
      this._millCycleProg = 0;
      this._millSmokeTimer = 0;
      this.millSprite = this.bakeWatermillSprite();

      // 4) 天气联动四季微循环（0=春, 1=夏, 2=秋, 3=冬，初始 0.55 保持清新春夏交界底色）
      this.season = 0.55;
      this.seasonalDrift = [];
      this._driftSpawnTimer = 0;

      this.initMistPuffs();
      this.reset();
    }

    reset() {
      this.auroraAlpha = 0;
      this.auroraChordPlayed = false;

      this.mistDensity = 0.36;
      this.mistClearedCount = 0;
      this._mistClearAccum = 0;
      this._mistChimeCooldown = 0;
      this._prevNightMode = this.sim.isNight;
      this.initMistPuffs();

      this.wheelAngle = 0;
      this.wheelSplashes = [];
      this.millSmoke = [];
      this.watermillCycles = 0;
      this._millCycleProg = 0;
      this._millSmokeTimer = 0;

      this.season = 0.55;
      this.seasonalDrift = [];
      this._driftSpawnTimer = 0;
    }

    /** 预铺 34 团清透雾海锚点（海湾平流雾 / 溪谷低洼晨雾 / 林坡与天池云海） */
    initMistPuffs() {
      this.mistPuffs = [];
      const sim = this.sim;
      const bands = [
        // 海湾低空平流海雾
        { startX: 110,  endX: 740,  count: 8,  yMode: 'sea',    baseR: 92 },
        // 山谷村落与溪谷晨雾带
        { startX: 840,  endX: 1960, count: 14, yMode: 'valley', baseR: 88 },
        // 东境林谷与高山天池云海
        { startX: 2140, endX: 3620, count: 12, yMode: 'alpine', baseR: 96 },
      ];

      let idx = 1;
      for (let b = 0; b < bands.length; b++) {
        const bd = bands[b];
        for (let i = 0; i < bd.count; i++) {
          const f = i / Math.max(1, bd.count - 1);
          const bx = lerp(bd.startX, bd.endX, f) + (hash1(idx * 7.1) - 0.5) * 62;
          let by;
          if (bd.yMode === 'sea') {
            by = sim.getBaseSeaY() - 8 + (hash1(idx * 11.3) - 0.5) * 34;
          } else if (bd.yMode === 'valley') {
            by = sim.getGroundY(bx) + 18 + hash1(idx * 13.7) * 58;
          } else {
            by = sim.getGroundY(bx) + 6 + hash1(idx * 17.9) * 62;
          }
          this.mistPuffs.push({
            x: bx,
            y: by,
            baseX: bx,
            baseY: by,
            vx: 0,
            vy: 0,
            rx: bd.baseR * (0.85 + hash1(idx * 5.3) * 0.55),
            ry: bd.baseR * (0.36 + hash1(idx * 9.7) * 0.20),
            disperse: 0, // 0=浓密雾团, 1=已被玩家划风吹散
            phase: hash1(idx * 19.1) * Math.PI * 2,
            alphaScale: 0.52 + hash1(idx * 3.7) * 0.34,
          });
          idx++;
        }
      }
    }

    /** 玩家划空掀风时实时拨散路径上的云海晨雾（“拨云见村”直觉手感！） */
    onWindGust(wx, wy, vx, vy) {
      const speed = Math.hypot(vx, vy);
      if (speed < 35) return;

      let sweptNow = 0;
      for (let i = 0; i < this.mistPuffs.length; i++) {
        const p = this.mistPuffs[i];
        const d = Math.hypot(p.x - wx, p.y - wy);
        if (d < 340) {
          const w = 1 - d / 340;
          p.vx += clamp(vx * 0.34 * w, -180, 180);
          p.vy += clamp(vy * 0.16 * w - 18 * w, -90, 60);
          const before = p.disperse;
          p.disperse = clamp(p.disperse + (0.42 + speed / 720) * w, 0, 1);
          if (this.mistDensity > 0.22 && before < 0.55 && p.disperse >= 0.55) {
            sweptNow++;
          }
        }
      }

      if (sweptNow > 0) {
        this._mistClearAccum += sweptNow;
        if (this._mistClearAccum >= 4 && this._mistChimeCooldown <= 0) {
          this._mistClearAccum = 0;
          this._mistChimeCooldown = 10.0;
          this.mistClearedCount++;
          if (this.sim.audio && this.sim.audio.playWishChime) {
            this.sim.audio.playWishChime();
          }
          if (this.village) {
            this.village.addProsperity(1.0, wx, wy, 'sparkle');
          }
        }
      }
    }

    /** 获取秋季叶色融合权重 [0..1]（供 sceneryRenderer 柔和染红橡树树冠） */
    getAutumnFactor() {
      // season 1.55 -> 2.35 渐入深秋金红，2.80 -> 3.45 渐淡入冬
      const rise = smoothstep(1.55, 2.25, this.season);
      const fall = 1 - smoothstep(2.85, 3.45, this.season);
      return clamp(rise * fall, 0, 1);
    }

    /** 获取春季落花权重 [0..1] */
    getSpringFactor() {
      const s = this.season;
      if (s < 1.2) return 1 - smoothstep(0.65, 1.2, s);
      if (s > 3.6) return smoothstep(3.6, 4.0, s);
      return 0;
    }

    /** 供 nightAtmosphere.js 查询叠瀑水车木坊的暖光窗口坐标 */
    getWatermillLightPos() {
      return { x: this.millX - 6, y: this.millY - 19 };
    }

    // ==================== 每帧物理推进 ====================

    update(dt) {
      this.updateAurora(dt);
      this.updateSeaOfClouds(dt);
      this.updateWatermill(dt);
      this.updateSeasonAndDrift(dt);
    }

    /** 1. 高寒极光：星夜晴空 + 高寒低温（月亮高挂）或月亮临近东侧雪峰时优雅浮现 */
    updateAurora(dt) {
      const sim = this.sim;
      const nightOk = smoothstep(0.48, 0.84, sim.nightFactor);
      const skyClear = clamp(1 - sim.rainAudioLevel * 2.4, 0, 1);

      // 两种自然触发路径：把月亮拉高降温（极寒晴夜） OR 把月亮拖近东侧雪峰上空
      const coldDrive = smoothstep(0.41, 0.27, sim.temperature);
      const peakMoonDrive =
        smoothstep(2300, 3200, sim.moon.x) * smoothstep(400, 165, sim.moon.y);

      const target = clamp(Math.max(coldDrive, peakMoonDrive * 0.94) * nightOk * skyClear, 0, 1);
      this.auroraAlpha += (target - this.auroraAlpha) * Math.min(1, dt * 0.95);

      if (this.auroraAlpha > 0.45 && !this.auroraChordPlayed) {
        this.auroraChordPlayed = true;
        if (sim.audio && sim.audio.playAuroraChord) {
          sim.audio.playAuroraChord();
        }
      } else if (this.auroraAlpha < 0.08) {
        this.auroraChordPlayed = false;
      }
    }

    /** 2. 晨曦云海与平流海雾：破晓/雨后/微风清凉时自然凝结，大风或玩家划空时如烟消散 */
    updateSeaOfClouds(dt) {
      const sim = this.sim;
      const t = sim.time;
      this._mistChimeCooldown = Math.max(0, this._mistChimeCooldown - dt);

      // 刚刚破晓（从星夜切换到白昼的瞬间）自动涌起一阵温柔的晨曦云海！
      if (this._prevNightMode && !sim.isNight) {
        this.mistDensity = Math.max(this.mistDensity, 0.78);
        for (let i = 0; i < this.mistPuffs.length; i++) {
          this.mistPuffs[i].disperse *= 0.25;
        }
      }
      this._prevNightMode = sim.isNight;

      const windAbs = Math.abs(sim.wind);
      const calmFactor = 1 - smoothstep(32, 115, windAbs);
      const recentRain = this.ecology ? this.ecology.recentRain : 0;
      const coolAir = smoothstep(0.62, 0.34, sim.temperature);
      const dawnDusk = sim.duskFactor;

      const condenseTarget = clamp(
        (dawnDusk * 0.72 + recentRain * 0.65 + coolAir * 0.42) * calmFactor,
        0,
        0.92
      );
      // 烈风或烈日烘烤加速雾散
      const clearRate = windAbs > 95 || sim.temperature > 0.74 ? 0.42 : 0.14;
      const rate = condenseTarget > this.mistDensity ? 0.12 : clearRate;
      this.mistDensity += (condenseTarget - this.mistDensity) * Math.min(1, dt * rate);

      for (let i = 0; i < this.mistPuffs.length; i++) {
        const p = this.mistPuffs[i];
        // 全局微风轻拂雾团，风太大则整体加快消散
        if (windAbs > 105) {
          p.disperse = clamp(p.disperse + dt * 0.28, 0, 1);
        } else if (this.mistDensity > 0.25) {
          // 静风湿润时，先前被划开的雾洞会在 ~8 秒内温柔回流合拢
          p.disperse = Math.max(0, p.disperse - dt * 0.10);
        }

        const driftX = Math.sin(t * 0.28 + p.phase) * 24 + clamp(sim.wind * 0.18, -32, 32);
        const driftY = Math.cos(t * 0.36 + p.phase) * 5;
        p.vx += ((p.baseX + driftX - p.x) * 0.45 - p.vx * 1.8) * dt;
        p.vy += ((p.baseY + driftY - p.y) * 0.55 - p.vy * 1.8) * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
    }

    /** 3. 叠瀑水车木坊：天池汇水量直接驱动水轮顺水正转、入水飞沫、桨叶滴水与原木清烟 */
    updateWatermill(dt) {
      const sim = this.sim;
      const flow = this.alpine ? this.alpine.watershedFlow : 0.45;

      // 溪水自右上流向左下，推动水轮底叶向左下运动 -> Canvas 2D 中正角度顺时针转动！
      const angVel = lerp(0.45, 2.95, flow);
      this.wheelAngle += angVel * dt;

      // 水轮底叶拨水飞溅（下游左下侧翻涌飞沫 + 左侧出水抬升桨叶晶亮滴水）
      if (flow > 0.16 && Math.random() < dt * lerp(6, 24, flow) && this.wheelSplashes.length < 34) {
        const isDrip = Math.random() < 0.38;
        if (isDrip) {
          // 左侧刚抬出水面的湿桨叶抖落细碎水珠
          this.wheelSplashes.push({
            x: this.wheelX - 11 - Math.random() * 6,
            y: this.wheelY - 3 + Math.random() * 11,
            vx: -10 - flow * 12 + (Math.random() - 0.5) * 10,
            vy: -12 - flow * 12 - Math.random() * 8,
            r: 1.1 + Math.random() * 1.1,
            life: 0.36 + Math.random() * 0.28,
            maxLife: 0.64,
          });
        } else {
          // 水线处顺水冲刷甩起的细白水花
          this.wheelSplashes.push({
            x: this.wheelX - 4 + (Math.random() - 0.5) * 16,
            y: this.wheelY + 9 + Math.random() * 4,
            vx: -20 - flow * 28 + (Math.random() - 0.5) * 14,
            vy: -14 - flow * 22 - Math.random() * 12,
            r: 1.3 + Math.random() * 1.4,
            life: 0.38 + Math.random() * 0.32,
            maxLife: 0.70,
          });
        }
      }
      for (let i = this.wheelSplashes.length - 1; i >= 0; i--) {
        const sp = this.wheelSplashes[i];
        sp.life -= dt;
        if (sp.life <= 0) {
          this.wheelSplashes.splice(i, 1);
          continue;
        }
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 88 * dt;
      }

      // 水能充足时（flow > 0.36），木坊烟囱飘起温暖清烟，并周期性产出丰水木工繁荣反馈
      if (flow > 0.36) {
        this._millSmokeTimer += dt;
        const interval = lerp(0.55, 0.24, flow);
        if (this._millSmokeTimer >= interval && this.millSmoke.length < 22) {
          this._millSmokeTimer = 0;
          this.millSmoke.push({
            x: this.millX - 18,
            y: this.millY - 56,
            vx: sim.wind * 0.24 + (Math.random() - 0.5) * 6,
            vy: -20 - Math.random() * 8,
            r: 4.0 + Math.random() * 2.2,
            life: 2.2 + Math.random() * 0.6,
            maxLife: 2.8,
          });
        }
      }
      for (let i = this.millSmoke.length - 1; i >= 0; i--) {
        const sm = this.millSmoke[i];
        sm.life -= dt;
        if (sm.life <= 0) {
          this.millSmoke.splice(i, 1);
          continue;
        }
        sm.vx += (sim.wind * 0.32 - sm.vx) * Math.min(1, dt * 2.4);
        sm.x += sm.vx * dt;
        sm.y += sm.vy * dt;
        sm.r += dt * 3.4;
      }

      // 丰水期高效水力运转：与风车形成“风能+水能”双驱动生态回馈
      if (flow > 0.60) {
        this._millCycleProg += (flow - 0.45) * 0.10 * dt;
        if (this._millCycleProg >= 1.0) {
          this._millCycleProg = 0;
          this.watermillCycles++;
          if (this.village) {
            this.village.addProsperity(0.8, this.millX, this.millY - 46, 'sparkle');
          }
        }
      }
    }

    /** 4. 天气联动四季微循环 & 春瓣/秋叶/冬霜飘落 */
    updateSeasonAndDrift(dt) {
      const sim = this.sim;

      // 极缓的自然四季流转（~6.5 分钟完整一年）+ 天气直觉加速：
      // 连续下雪/极寒会温和推向冬，暖阳干燥温和推向夏秋，暖雨滋润推向春
      let rate = 0.010;
      if (sim.snowflakes.length > 25 && sim.temperature < 0.34) {
        // 靠近年冬 (3.2)
        const distWin = ((3.2 - this.season) + 4) % 4;
        if (distWin < 2.0) rate += 0.045;
      } else if (sim.temperature > 0.68 && sim.rainAudioLevel < 0.2) {
        // 暖阳加速步入盛夏/金秋 (2.2)
        const distAut = ((2.25 - this.season) + 4) % 4;
        if (distAut < 1.8) rate += 0.032;
      } else if (sim.raindrops.length > 20 && sim.temperature > 0.44 && this.season > 2.8) {
        // 春雨催暖解冻步入春季
        rate += 0.055;
      }
      this.season = (this.season + rate * dt) % 4.0;

      const springK = this.getSpringFactor();
      const autumnK = this.getAutumnFactor();

      // 生成随风飘洒的春樱花瓣或金秋枫叶
      if ((springK > 0.18 || autumnK > 0.18) && sim.rainAudioLevel < 0.55) {
        this._driftSpawnTimer -= dt * (0.7 + Math.min(1.6, Math.abs(sim.wind) / 90));
        if (this._driftSpawnTimer <= 0 && this.seasonalDrift.length < 44) {
          this._driftSpawnTimer = 0.26 + Math.random() * 0.25;
          const isAutumn = autumnK > springK;
          const sx = 920 + Math.random() * 1950;
          const sy = sim.getGroundY(sx) - 55 - Math.random() * 95;
          const cols = isAutumn
            ? ['#e8923c', '#d85c3c', '#f2bd48', '#c66838']
            : ['#fad0dc', '#fff6f8', '#f6b8ca', '#ffe8ef'];
          this.seasonalDrift.push({
            x: sx,
            y: sy,
            vx: sim.wind * 0.32 + 12 + (Math.random() - 0.5) * 16,
            vy: 14 + Math.random() * 14,
            rot: Math.random() * Math.PI * 2,
            rotSpd: (Math.random() - 0.5) * 3.5,
            size: isAutumn ? 3.8 + Math.random() * 2.2 : 2.8 + Math.random() * 1.6,
            color: cols[Math.floor(Math.random() * cols.length)],
            isLeaf: isAutumn,
            life: 4.5 + Math.random() * 2.5,
            maxLife: 7.0,
            phase: Math.random() * Math.PI * 2,
          });
        }
      }

      for (let i = this.seasonalDrift.length - 1; i >= 0; i--) {
        const d = this.seasonalDrift[i];
        d.life -= dt;
        const gy = sim.getGroundY(d.x) + 65;
        if (d.life <= 0 || d.y > gy || d.x < 700 || d.x > this.w - 40) {
          this.seasonalDrift.splice(i, 1);
          continue;
        }
        d.vx += (sim.wind * 0.36 - d.vx) * Math.min(1, dt * 2.2);
        d.x += (d.vx + Math.sin(sim.time * 2.6 + d.phase) * 14) * dt;
        d.y += (d.vy + Math.cos(sim.time * 2.2 + d.phase) * 6) * dt;
        d.rot += d.rotSpd * dt;
      }
    }

    // ==================== 预烘焙清透吉卜力叠瀑水车木坊图章 ====================

    bakeWatermillSprite() {
      const W = 148;
      const H = 132;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const ctx = c.getContext('2d');
      const cx = 74;
      const by = 104;
      const ink = 'rgba(72, 52, 38, 0.58)';

      // 贴地柔影
      const sh = ctx.createRadialGradient(cx + 2, by + 3, 8, cx + 2, by + 3, 44);
      sh.addColorStop(0, 'rgba(34, 66, 52, 0.28)');
      sh.addColorStop(1, 'rgba(34, 66, 52, 0)');
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.ellipse(cx + 2, by + 3, 44, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      // 左侧石砌小烟囱
      ctx.fillStyle = '#c2bab0';
      ctx.fillRect(cx - 22, by - 55, 8.5, 24);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 0.95;
      ctx.strokeRect(cx - 22, by - 55, 8.5, 24);
      ctx.fillStyle = '#8b837a';
      ctx.fillRect(cx - 23.5, by - 58, 11.5, 3.2);

      // 湿润青灰石砌防潮基座（紧贴溪岸）
      const stGrad = ctx.createLinearGradient(cx - 27, by - 12, cx + 27, by + 4);
      stGrad.addColorStop(0, '#c8c4b8');
      stGrad.addColorStop(1, '#8c9498');
      ctx.fillStyle = stGrad;
      ctx.fillRect(cx - 26, by - 11, 52, 14);
      ctx.strokeStyle = 'rgba(74, 64, 56, 0.34)';
      ctx.lineWidth = 0.8;
      for (let sx = cx - 16; sx <= cx + 18; sx += 11) {
        ctx.beginPath();
        ctx.moveTo(sx, by - 11); ctx.lineTo(sx, by + 3);
        ctx.stroke();
      }

      // 暖栗原木坊壁（上木下石，贴合森林溪谷水工坊氛围）
      const woodGrad = ctx.createLinearGradient(cx - 26, by - 34, cx + 26, by - 9);
      woodGrad.addColorStop(0, '#d2a26e');
      woodGrad.addColorStop(0.58, '#b48150');
      woodGrad.addColorStop(1, '#8a5d38');
      ctx.fillStyle = woodGrad;
      ctx.fillRect(cx - 25, by - 32, 50, 22);

      // 屋檐清透靛紫冷影
      ctx.fillStyle = 'rgba(72, 78, 108, 0.26)';
      ctx.fillRect(cx - 25, by - 32, 50, 6.5);

      // 原木竖拼缝
      ctx.strokeStyle = 'rgba(76, 48, 28, 0.28)';
      ctx.lineWidth = 0.8;
      for (let x = cx - 19; x <= cx + 19; x += 6.2) {
        ctx.beginPath();
        ctx.moveTo(x, by - 32); ctx.lineTo(x, by - 11);
        ctx.stroke();
      }
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.05;
      ctx.strokeRect(cx - 26, by - 32, 52, 35);

      // 温暖松香木窗 & 拱木门
      ctx.fillStyle = '#ffe998';
      ctx.fillRect(cx - 12, by - 24, 12, 10);
      ctx.strokeStyle = '#624228';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(cx - 12, by - 24, 12, 10);
      ctx.beginPath();
      ctx.moveTo(cx - 6, by - 24); ctx.lineTo(cx - 6, by - 14);
      ctx.moveTo(cx - 12, by - 19); ctx.lineTo(cx, by - 19);
      ctx.stroke();

      ctx.fillStyle = '#6e492e';
      ctx.beginPath();
      ctx.moveTo(cx + 6, by + 3);
      ctx.lineTo(cx + 6, by - 14);
      ctx.arc(cx + 11.5, by - 14, 5.5, Math.PI, 0);
      ctx.lineTo(cx + 17, by + 3);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 0.95;
      ctx.stroke();

      // 黛青松林石板坡顶（带两抹清新微苔）
      const roofGrad = ctx.createLinearGradient(cx - 33, by - 58, cx + 33, by - 28);
      roofGrad.addColorStop(0, '#6a9696');
      roofGrad.addColorStop(0.55, '#4b767c');
      roofGrad.addColorStop(1, '#34555e');
      ctx.fillStyle = roofGrad;
      ctx.beginPath();
      ctx.moveTo(cx - 34, by - 28);
      ctx.quadraticCurveTo(cx - 16, by - 44, cx, by - 59);
      ctx.quadraticCurveTo(cx + 16, by - 44, cx + 34, by - 28);
      ctx.quadraticCurveTo(cx, by - 31.5, cx - 34, by - 28);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // 屋瓦微苔点缀
      ctx.fillStyle = 'rgba(134, 178, 92, 0.56)';
      ctx.beginPath();
      ctx.ellipse(cx - 12, by - 41, 6, 2.2, -0.45, 0, Math.PI * 2);
      ctx.ellipse(cx + 10, by - 36, 5, 1.8, 0.4, 0, Math.PI * 2);
      ctx.fill();

      // 门前左角整齐堆放的 5 根圆润松木原木垛（锯木水坊生活感！）
      const logs = [
        [-36, 0], [-30, 0], [-24, 0],
        [-33, -5], [-27, -5],
      ];
      for (let i = 0; i < logs.length; i++) {
        const [lx, ly] = logs[i];
        ctx.fillStyle = '#8b5e3c';
        ctx.beginPath();
        ctx.arc(cx + lx, by + ly, 3.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e5c694';
        ctx.beginPath();
        ctx.arc(cx + lx, by + ly, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // 右侧贴岸石墩与木质承轴座（精准衔接伸向溪面的水轮主轴）
      ctx.fillStyle = '#9aa0a2';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 0.85;
      ctx.fillRect(cx + 24, by - 5, 11, 8.5);
      ctx.strokeRect(cx + 24, by - 5, 11, 8.5);
      ctx.fillStyle = '#68442a';
      ctx.fillRect(cx + 24, by - 1, 16, 4.4);
      ctx.strokeStyle = 'rgba(54, 34, 20, 0.55)';
      ctx.strokeRect(cx + 24, by - 1, 16, 4.4);

      return { canvas: c, anchorX: cx, anchorY: by };
    }

    // ==================== 分层渲染接口 ====================

    /** 绘制带 2.5D 侧视厚度的手绘木水轮几何（供水面上/水下分层遮挡复用） */
    _drawWheelAssembly(ctx, wheelAngle, rOuter, rInner) {
      const depthX = -4.2;
      const depthY = -1.6;
      const perspX = 0.86; // 略微侧视透视，顺应斜向河道告别正面贴纸感

      ctx.save();
      ctx.scale(perspX, 1.0);

      // A) 后侧暗面木轮箍与辐条（呈现真实木轮厚度！）
      ctx.save();
      ctx.translate(depthX, depthY);
      ctx.rotate(wheelAngle);
      ctx.strokeStyle = '#4e331e';
      ctx.lineWidth = 1.7;
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(ang) * (rOuter - 1.5), Math.sin(ang) * (rOuter - 1.5));
        ctx.stroke();
      }
      ctx.strokeStyle = '#5c3c24';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, rOuter - 2.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // B) 8 块横跨前后双轮的立木舀水桨板（构成 3D 水斗体积）
      for (let k = 0; k < 8; k++) {
        const ang = wheelAngle + (k / 8) * Math.PI * 2;
        const c = Math.cos(ang);
        const s = Math.sin(ang);
        const rMid = rOuter - 1.4;
        const fx = c * rMid;
        const fy = s * rMid;
        const bx = fx + depthX;
        const by = fy + depthY;
        const tx = -s * 2.7;
        const ty = c * 2.7;

        // 桨板受光随角度变化：上方偏暖亮、下方浸水偏深润
        ctx.fillStyle = s < 0 ? '#b68050' : '#8d5d38';
        ctx.strokeStyle = 'rgba(58, 38, 22, 0.62)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(fx - tx, fy - ty);
        ctx.lineTo(fx + tx, fy + ty);
        ctx.lineTo(bx + tx, by + ty);
        ctx.lineTo(bx - tx, by - ty);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // C) 前侧清晰橡木双环轮箍 + 径向辐条 + 铁箍轮毂
      ctx.save();
      ctx.rotate(wheelAngle);
      ctx.strokeStyle = '#684429';
      ctx.lineWidth = 1.9;
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(ang) * (rOuter - 1.2), Math.sin(ang) * (rOuter - 1.2));
        ctx.stroke();
      }

      ctx.strokeStyle = '#7c5334';
      ctx.lineWidth = 2.7;
      ctx.beginPath();
      ctx.arc(0, 0, rOuter - 2.0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#a4744a';
      ctx.lineWidth = 1.45;
      ctx.beginPath();
      ctx.arc(0, 0, rInner, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#523824';
      ctx.beginPath();
      ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#dec08e';
      ctx.beginPath();
      ctx.arc(0, 0, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.restore();
    }

    /** 1. 叠瀑水车木坊 + 真实入水遮挡 2.5D 旋转木水轮 + 水花飞沫 + 原木清烟 */
    renderWatermill(ctx, mistStamp) {
      const flow = this.alpine ? this.alpine.watershedFlow : 0.45;
      const t = this.sim.time;
      const nf = this.sim.nightFactor;
      const mx = this.millX;
      const my = this.millY;
      const wx = this.wheelX;
      const wy = this.wheelY;
      const rOuter = 20.5;
      const rInner = 13.8;
      // 入水裁剪面：沿斜向河面微倾，随水流轻柔起伏，让水轮底部 1/3 真正浸没在清澈溪水中！
      const waterCutY = 9.2 + Math.sin(t * 4.2) * 0.7;
      const cutSlope = -0.26; // 上游右上略高，下游左下略低

      // 1) 烟囱原木清烟
      if (this.millSmoke.length > 0 && mistStamp) {
        ctx.save();
        for (let i = 0; i < this.millSmoke.length; i++) {
          const sm = this.millSmoke[i];
          const a = Math.sin((sm.life / sm.maxLife) * Math.PI) * 0.42;
          ctx.globalAlpha = a;
          const sz = sm.r * 3.0;
          ctx.drawImage(mistStamp, sm.x - sz * 0.5, sm.y - sz * 0.5, sz, sz);
        }
        ctx.globalAlpha = 1.0;
        ctx.restore();
      }

      // 2) 木坊本体
      const sp = this.millSprite;
      ctx.drawImage(sp.canvas, mx - sp.anchorX, my - sp.anchorY);

      // 3) 浸入叠瀑溪流中的 2.5D 木水轮（水下透影 + 水面裁切遮挡 + 水线浪沫尾流）
      ctx.save();
      ctx.translate(wx, wy);

      // 3a) 水轮投射在水面与水底的深碧青柔影
      const sh = ctx.createRadialGradient(-2, waterCutY + 6, 2, -3, waterCutY + 7, 25);
      sh.addColorStop(0, 'rgba(20, 62, 76, 0.34)');
      sh.addColorStop(0.65, 'rgba(24, 72, 86, 0.14)');
      sh.addColorStop(1, 'rgba(24, 72, 86, 0)');
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.ellipse(-3, waterCutY + 7, 24, 8.5, -0.24, 0, Math.PI * 2);
      ctx.fill();

      // 辅助：构造水线上下两个柔和波浪裁剪多边形
      const traceWaterline = (c, isAbove) => {
        const yL = waterCutY - cutSlope * 34;
        const yM = waterCutY + Math.sin(t * 5.0) * 1.1;
        const yR = waterCutY + cutSlope * 34;
        c.beginPath();
        if (isAbove) {
          c.moveTo(-36, -36);
          c.lineTo(36, -36);
          c.lineTo(36, yR);
          c.quadraticCurveTo(0, yM, -36, yL);
          c.closePath();
        } else {
          c.moveTo(-36, yL);
          c.quadraticCurveTo(0, yM, 36, yR);
          c.lineTo(36, 36);
          c.lineTo(-36, 36);
          c.closePath();
        }
      };

      // 3b) 水下浸没段（仅显示被碧水柔化遮挡的半透水下桨叶，告别浮空贴纸感！）
      ctx.save();
      traceWaterline(ctx, false);
      ctx.clip();
      ctx.globalAlpha = 0.36;
      this._drawWheelAssembly(ctx, this.wheelAngle, rOuter, rInner);
      // 叠一层轻透溪水色罩，模拟浅水折射遮挡
      ctx.globalAlpha = 1.0;
      ctx.fillStyle = nf > 0.45 ? 'rgba(42, 82, 132, 0.46)' : 'rgba(84, 188, 206, 0.44)';
      ctx.fillRect(-30, waterCutY - 8, 60, 32);
      ctx.restore();

      // 3c) 水面以上清透完整的 2.5D 木水轮
      ctx.save();
      traceWaterline(ctx, true);
      ctx.clip();
      this._drawWheelAssembly(ctx, this.wheelAngle, rOuter, rInner);
      ctx.restore();

      // 3d) 前侧外伸木支撑架（把轮轴稳稳托在溪岸与水轮之间）
      ctx.fillStyle = '#6c472c';
      ctx.strokeStyle = 'rgba(54, 34, 20, 0.56)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(-14, -1.8);
      ctx.lineTo(0, -1.5);
      ctx.lineTo(0, 2.2);
      ctx.lineTo(-14, 2.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 3e) 入水口翻涌白沫项圈 + 顺水流向左下方舒展的细柔尾流涟漪
      const foamW = lerp(15, 23, flow);
      const fg = ctx.createRadialGradient(-2, waterCutY + 1.5, 2, -3, waterCutY + 2.0, foamW);
      fg.addColorStop(0, `rgba(255, 255, 255, ${lerp(0.55, 0.90, flow).toFixed(2)})`);
      fg.addColorStop(0.55, `rgba(228, 252, 255, ${lerp(0.24, 0.48, flow).toFixed(2)})`);
      fg.addColorStop(1, 'rgba(228, 252, 255, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.ellipse(-3, waterCutY + 2.0, foamW, foamW * 0.32, cutSlope, 0, Math.PI * 2);
      ctx.fill();

      // 入水线亮白水膜细弧
      ctx.strokeStyle = nf > 0.45
        ? `rgba(218, 238, 255, ${lerp(0.45, 0.78, flow).toFixed(2)})`
        : `rgba(255, 255, 254, ${lerp(0.58, 0.92, flow).toFixed(2)})`;
      ctx.lineWidth = 1.65;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-15, waterCutY - cutSlope * 14 + Math.sin(t * 6.5) * 0.8);
      ctx.quadraticCurveTo(-1, waterCutY + 1.2 + Math.cos(t * 5.8) * 0.9, 13, waterCutY + cutSlope * 13);
      ctx.stroke();

      // 两条被水轮搅动、顺溪流左下飘散的细波纹尾迹
      for (let r = 0; r < 2; r++) {
        const ph = (t * lerp(0.55, 1.15, flow) + r * 0.5) % 1;
        const rx = -10 - ph * 22;
        const ry = waterCutY + 5 + ph * 14;
        const ra = Math.sin(ph * Math.PI) * lerp(0.28, 0.56, flow);
        ctx.strokeStyle = nf > 0.45
          ? `rgba(210, 232, 255, ${ra.toFixed(3)})`
          : `rgba(248, 255, 254, ${ra.toFixed(3)})`;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(rx - 7, ry + 3);
        ctx.quadraticCurveTo(rx, ry, rx + 7, ry - 4);
        ctx.stroke();
      }
      ctx.restore();

      // 4) 轮叶飞溅水花与抬升桨叶滴落水珠
      if (this.wheelSplashes.length > 0) {
        ctx.save();
        for (let i = 0; i < this.wheelSplashes.length; i++) {
          const d = this.wheelSplashes[i];
          const a = clamp(d.life / d.maxLife, 0, 1) * 0.88;
          ctx.fillStyle = `rgba(246, 254, 255, ${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    /** 2. 晨曦云海与平流海雾（柔和叠画于山谷与海湾低洼处，可被划风局部拨开） */
    renderValleyMist(ctx, mistStamp) {
      if (this.mistDensity < 0.02 || !mistStamp) return;
      const df = this.sim.duskFactor;
      const nf = this.sim.nightFactor;

      ctx.save();
      // 根据晨昏/星夜自动切换极轻柔的雾色图章（默认清透乳白；晨昏带一丝珊瑚金；星夜静谧微蓝）
      const tintStamp =
        df > 0.35 && nf < 0.55 && this.sim.clouds
          ? mistStamp
          : mistStamp;

      for (let i = 0; i < this.mistPuffs.length; i++) {
        const p = this.mistPuffs[i];
        const vis = this.mistDensity * (1 - p.disperse) * p.alphaScale;
        if (vis < 0.015) continue;

        ctx.globalAlpha = clamp(vis * 0.72, 0, 0.58);
        const w = p.rx * (2.2 + p.disperse * 0.65);
        const h = p.ry * (2.1 + p.disperse * 0.45);
        ctx.drawImage(tintStamp, p.x - w * 0.5, p.y - h * 0.5, w, h);
      }

      // 晨曦/破晓时为低洼云海加一层极柔和的暖杏屏色光泽
      if (df > 0.18 && this.mistDensity > 0.18) {
        ctx.globalCompositeOperation = 'screen';
        const warmA = clamp(df * this.mistDensity * 0.16, 0, 0.16);
        const g = ctx.createLinearGradient(0, 520, 0, 820);
        g.addColorStop(0, 'rgba(255, 212, 168, 0)');
        g.addColorStop(0.55, `rgba(255, 218, 174, ${warmA.toFixed(3)})`);
        g.addColorStop(1, 'rgba(255, 218, 174, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 520, this.w, 300);
      }

      ctx.globalAlpha = 1.0;
      ctx.restore();
    }

    /** 3. 高寒雪峰星夜极光幕（在夜幕滤镜之后以 screen 混色并严锁于山脊线上方，晶莹剔透不被压暗！） */
    renderAuroraSky(ctx) {
      if (this.auroraAlpha < 0.02) return;
      const sim = this.sim;
      const t = sim.time;
      const a = this.auroraAlpha;
      const windDrift = clamp(sim.wind * 0.008, -1.2, 1.2);

      ctx.save();
      // 严锁于整条山脊线上方的天空区域，让东侧双尖雪峰完美剪影于极光之前！
      ctx.beginPath();
      ctx.moveTo(1900, 0);
      ctx.lineTo(this.w + 40, 0);
      ctx.lineTo(this.w + 40, sim.getGroundY(this.w));
      for (let x = this.w; x >= 1900; x -= 18) {
        ctx.lineTo(x, sim.getGroundY(x) + 2);
      }
      ctx.closePath();
      ctx.clip();

      ctx.globalCompositeOperation = 'screen';

      // 3 条层次错落、如水彩薄纱般飘舞的极光帷幕
      const ribbons = [
        { x0: 2560, x1: 4200, baseY: 225, ampY: 36, height: 195, freq: 0.0044, speed: 0.42, alpha: 0.62, c0: [106, 246, 198], c1: [76, 206, 224], c2: [148, 118, 242] },
        { x0: 2880, x1: 4200, baseY: 185, ampY: 28, height: 175, freq: 0.0056, speed: -0.34, alpha: 0.48, c0: [128, 250, 214], c1: [96, 188, 238], c2: [176, 128, 246] },
        { x0: 2280, x1: 3780, baseY: 255, ampY: 22, height: 145, freq: 0.0038, speed: 0.28, alpha: 0.30, c0: [94, 232, 196], c1: [84, 196, 218], c2: [138, 122, 232] },
      ];

      for (let r = 0; r < ribbons.length; r++) {
        const rb = ribbons[r];
        const step = 28;
        for (let x = rb.x0; x <= rb.x1; x += step) {
          const edgeFade = smoothstep(rb.x0, rb.x0 + 280, x) * (1 - smoothstep(rb.x1 - 120, rb.x1 + 80, x));
          if (edgeFade < 0.02) continue;

          const phase = x * rb.freq + t * (rb.speed + windDrift * 0.25) + r * 2.1;
          const wave = Math.sin(phase) * rb.ampY + Math.cos(phase * 1.7 + r) * (rb.ampY * 0.42);
          const shimmer = 0.55 + 0.45 * Math.sin(x * 0.017 - t * 1.2 + r * 1.7);
          const colA = a * rb.alpha * edgeFade * shimmer;
          if (colA < 0.015) continue;

          const yBot = rb.baseY + wave;
          const hStrip = rb.height * (0.78 + 0.28 * Math.sin(phase * 0.8 + 1.1));
          const yTop = yBot - hStrip;

          const grad = ctx.createLinearGradient(x, yBot, x + 12, yTop);
          grad.addColorStop(0.00, `rgba(${rb.c0[0]}, ${rb.c0[1]}, ${rb.c0[2]}, 0)`);
          grad.addColorStop(0.16, `rgba(${rb.c0[0]}, ${rb.c0[1]}, ${rb.c0[2]}, ${(colA * 0.72).toFixed(3)})`);
          grad.addColorStop(0.50, `rgba(${rb.c1[0]}, ${rb.c1[1]}, ${rb.c1[2]}, ${(colA * 0.46).toFixed(3)})`);
          grad.addColorStop(0.80, `rgba(${rb.c2[0]}, ${rb.c2[1]}, ${rb.c2[2]}, ${(colA * 0.24).toFixed(3)})`);
          grad.addColorStop(1.00, `rgba(${rb.c2[0]}, ${rb.c2[1]}, ${rb.c2[2]}, 0)`);

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(x - step * 0.65, yBot);
          ctx.lineTo(x + step * 0.65, yBot + Math.cos(phase) * 7);
          ctx.lineTo(x + step * 0.85 + 14, yTop);
          ctx.lineTo(x - step * 0.45 + 14, yTop);
          ctx.closePath();
          ctx.fill();
        }
      }

      ctx.restore();
    }

    /** 4. 高山天池镜面极光倒影（在夜幕灯火层以 screen 柔光映射碧绿淡紫极光波纹） */
    renderLakeAuroraReflection(ctx) {
      if (this.auroraAlpha < 0.08 || !this.alpine) return;
      const sim = this.sim;
      const t = sim.time;
      const surfaceY = this.alpine.getLakeSurfaceY();
      const a = this.auroraAlpha;

      let leftX = 3226;
      let rightX = 3590;
      for (let x = 3205; x <= 3410; x += 2) {
        if (sim.getGroundY(x) >= surfaceY) { leftX = x; break; }
      }
      for (let x = 3600; x >= 3410; x -= 2) {
        if (sim.getGroundY(x) >= surfaceY) { rightX = x; break; }
      }

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(leftX, surfaceY);
      ctx.lineTo(rightX, surfaceY);
      for (let x = rightX; x >= leftX; x -= 6) {
        ctx.lineTo(x, sim.getGroundY(x) + 2);
      }
      ctx.closePath();
      ctx.clip();

      ctx.globalCompositeOperation = 'screen';
      const g = ctx.createLinearGradient(leftX, surfaceY, rightX, surfaceY + 34);
      g.addColorStop(0, `rgba(92, 236, 198, ${(a * 0.24).toFixed(3)})`);
      g.addColorStop(0.5, `rgba(98, 208, 236, ${(a * 0.30).toFixed(3)})`);
      g.addColorStop(1, `rgba(162, 134, 244, ${(a * 0.24).toFixed(3)})`);
      ctx.fillStyle = g;
      ctx.fillRect(leftX, surfaceY, rightX - leftX, 46);

      // 镜面流光极光水纹
      ctx.lineCap = 'round';
      for (let k = 0; k < 5; k++) {
        const ry = surfaceY + 5 + k * 5.2;
        const rx = leftX + 24 + ((k * 63 + t * 9) % Math.max(40, rightX - leftX - 60));
        ctx.strokeStyle = k % 2 === 0
          ? `rgba(136, 250, 214, ${(a * 0.42).toFixed(3)})`
          : `rgba(176, 148, 250, ${(a * 0.36).toFixed(3)})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx + 26 + (k % 3) * 10, ry);
        ctx.stroke();
      }
      ctx.restore();
    }

    /** 5. 四季飘落花瓣与金秋红叶 */
    renderSeasonalDrift(ctx) {
      if (this.seasonalDrift.length === 0) return;
      ctx.save();
      for (let i = 0; i < this.seasonalDrift.length; i++) {
        const d = this.seasonalDrift[i];
        const a = clamp(Math.min(d.life, d.maxLife - d.life) * 1.4, 0, 1) * 0.88;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(d.x, d.y);
        ctx.rotate(d.rot);
        ctx.fillStyle = d.color;
        if (d.isLeaf) {
          // 轻巧水彩秋叶轮廓
          ctx.beginPath();
          ctx.moveTo(-d.size, 0);
          ctx.quadraticCurveTo(0, -d.size * 0.72, d.size, 0);
          ctx.quadraticCurveTo(0, d.size * 0.72, -d.size, 0);
          ctx.fill();
        } else {
          // 柔和春樱花瓣
          ctx.beginPath();
          ctx.ellipse(0, 0, d.size, d.size * 0.62, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
    }
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.AtmosphericWonders = AtmosphericWonders;
})(window);
