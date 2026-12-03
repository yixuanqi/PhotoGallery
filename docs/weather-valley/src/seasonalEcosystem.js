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
      this.wonders.season = targets[nextIdx];

      const sim = this.sim;
      if (nextIdx === 0) {
        // 春：温和回暖 + 立刻召出一队候鸟掠过山谷 + 若天池结冰则触发解冻趋势
        if (!sim.isNight && sim.sun.y < 190) sim.sun.y = 240;
        this._flockCooldown = Math.min(this._flockCooldown, 1.2);
      } else if (nextIdx === 1) {
        // 夏：晴暖盛夏，夏夜靠近海湾即可欣赏蓝眼泪
        if (!sim.isNight) sim.sun.y = clamp(sim.sun.y, 260, 340);
      } else if (nextIdx === 2) {
        // 秋：金秋清爽，广场支起丰收篝火柴堆与小南瓜
        if (!sim.isNight) sim.sun.y = clamp(sim.sun.y, 215, 310);
      } else if (nextIdx === 3) {
        // 冬：高寒降温，加速高山天池结冰与屋顶落雪
        if (!sim.isNight) sim.sun.y = Math.min(sim.sun.y, 128);
        else sim.moon.y = Math.min(sim.moon.y, 115);
        this.valleySnow = Math.max(this.valleySnow, 0.24);
      }
      if (sim.audio && sim.audio.playWishChime) sim.audio.playWishChime();
      return nextIdx;
    }

    /** 玩家划空掀风时与蓝眼泪、春樱、篝火火星的即时联动 */
    onWindGust(wx, wy, vx, vy) {
      const spd = Math.hypot(vx, vy);
      if (spd < 35) return;

      // 1) 在西岸海湾划风惊浪 -> 蓝眼泪瞬间大盛！
      if (wx < 760 && this.blueTearsAlpha > 0.08) {
        this.blueTearsExcite = clamp(this.blueTearsExcite + spd / 420, 0, 1.4);
        this.spawnBlueTearSparks(clamp(wx, 180, 620), clamp(wy, this.sim.getSeaY() + 8, this.h - 24), 5);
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

      const snowAdd = Math.min(1, valleyFlakes / 28) * 0.11 + (isWinter && sim.temperature < 0.36 ? 0.022 : 0);
      const meltDrive = smoothstep(0.36, 0.72, sim.temperature) * 0.085 + (sim.raindrops.length > 15 && sim.temperature > 0.36 ? 0.06 : 0);
      this.valleySnow = clamp(this.valleySnow + (snowAdd - meltDrive) * dt, 0, 1);

      // 东侧高山水车与气象小屋海拔更冷，雪檐更容易积存也更耐融
      const alpSnowAdd = Math.min(1, sim.alpineSnowHits / 6) * 0.14 + (isWinter ? 0.03 : 0);
      const alpMelt = smoothstep(0.46, 0.78, sim.getLocalTemperature(2850)) * 0.06;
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
        const fh = (19 + lit * 9) * flick;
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
    }
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.SeasonalEcosystem = SeasonalEcosystem;
})(window);
