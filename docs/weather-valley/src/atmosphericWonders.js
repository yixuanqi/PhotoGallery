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

      // 1) 高寒极光状态（严格积分相位消除风吹闪动 + 预烘焙柔羽水彩极光帷幕笔刷，零硬边零截断！）
      this.auroraAlpha = 0;
      this.auroraChordPlayed = false;
      this.auroraPhase = 0;
      this.auroraShimmerPhase = 0;
      this.auroraRayDrift = 0;
      this.auroraCanvas = document.createElement('canvas');
      this.auroraCanvas.width = 640;
      this.auroraCanvas.height = 200;
      this.auroraCtx = this.auroraCanvas.getContext('2d');
      this.auroraDabs = this.bakeAuroraCurtainDabs();
      this.auroraRays = this.buildAuroraRaySeeds();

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
      this.wheelBoostVel = 0;      // v1.8.3 天池浮冰撞击带来的瞬时角速度冲量
      this.wheelShake = 0;         // 撞冰瞬间木轮轻震
      this.wheelIceCharge = 0;     // 撞冰动能蓄能，满 1.0 触发繁荣脉冲与暖光
      this.wheelGlow = 0;          // 蓄能暖金光晕
      this.wheelIceShards = [];    // 撞裂飞溅的晶莹碎冰粒
      this.wheelSplashes = [];
      this.millSmoke = [];
      this.watermillCycles = 0;
      this._millCycleProg = 0;
      this._millSmokeTimer = 0;
      this.millSprite = this.bakeWatermillSprite();

      // 4) 天气联动四季微循环（0=春, 1=夏, 2=秋, 3=冬，初始 0.55 保持清新春夏交界底色）
      this.season = 0.55;
      this.completedYears = 0;
      this.seasonVisitedMask = 1; // 4-bit 掩码：bit0=春, bit1=夏, bit2=秋, bit3=冬
      this._lastSeasonIdx = 0;
      this.seasonalDrift = [];
      this._driftSpawnTimer = 0;

      this.initMistPuffs();
      this.reset();
    }

    reset() {
      this.auroraAlpha = 0;
      this.auroraChordPlayed = false;
      this.auroraPhase = 0;
      this.auroraShimmerPhase = 0;
      this.auroraRayDrift = 0;

      this.mistDensity = 0.36;
      this.mistClearedCount = 0;
      this._mistClearAccum = 0;
      this._mistChimeCooldown = 0;
      this._prevNightMode = this.sim.isNight;
      this.initMistPuffs();

      this.wheelAngle = 0;
      this.wheelBoostVel = 0;
      this.wheelShake = 0;
      this.wheelIceCharge = 0;
      this.wheelGlow = 0;
      this.wheelIceShards = [];
      this.wheelSplashes = [];
      this.millSmoke = [];
      this.watermillCycles = 0;
      this._millCycleProg = 0;
      this._millSmokeTimer = 0;

      this.season = 0.55;
      this.completedYears = 0;
      this.seasonVisitedMask = 1;
      this._lastSeasonIdx = 0;
      this.seasonalDrift = [];
      this._driftSpawnTimer = 0;
    }

    /** v1.9.4 记录四季遍历掩码，走完完整春夏秋冬四境并步入新年时累加无字年轮 */
    trackSeasonCycle(seasonVal = this.season) {
      const idx = Math.floor(((seasonVal % 4) + 4) % 4);
      const bit = 1 << idx;
      if (idx !== this._lastSeasonIdx) {
        if ((this.seasonVisitedMask & 0b1111) === 0b1111) {
          this.completedYears = Math.min(99, this.completedYears + 1);
          this.seasonVisitedMask = bit;
          if (this.village && this.sim && this.sim.config && this.sim.config.landmarks) {
            const hx = this.sim.config.landmarks.cottageX;
            const hy = this.sim.getGroundY(hx) - 18;
            this.village.addProsperity(1.2, hx, hy, 'sparkle');
          }
        } else {
          this.seasonVisitedMask |= bit;
        }
        this._lastSeasonIdx = idx;
      } else {
        this.seasonVisitedMask |= bit;
      }
    }

    /** 手动切季（点击季节图标或按 C）时同步更新四季年轮掩码 */
    setSeasonManual(newSeason) {
      this.season = ((newSeason % 4) + 4) % 4;
      this.trackSeasonCycle(this.season);
    }

    exportSeasonCycleState() {
      return {
        completedYears: this.completedYears | 0,
        seasonVisitedMask: (this.seasonVisitedMask & 0b1111) || (1 << this._lastSeasonIdx),
        lastSeasonIdx: this._lastSeasonIdx | 0,
      };
    }

    importSeasonCycleState(data) {
      if (!data || typeof data !== 'object') return;
      if (typeof data.completedYears === 'number' && isFinite(data.completedYears)) {
        this.completedYears = Math.max(0, Math.min(99, Math.floor(data.completedYears)));
      }
      const curIdx = Math.floor(((this.season % 4) + 4) % 4);
      this._lastSeasonIdx = typeof data.lastSeasonIdx === 'number' ? (data.lastSeasonIdx & 3) : curIdx;
      if (typeof data.seasonVisitedMask === 'number') {
        this.seasonVisitedMask = (data.seasonVisitedMask & 0b1111) | (1 << curIdx);
      } else {
        this.seasonVisitedMask = 1 << curIdx;
      }
    }

    /**
     * 预烘焙 3 枚吉卜力水彩极光帷幕柔羽笔刷（64×160）：
     * - 水平方向采用 raised-cosine 柔钟形曲线（左右边界严格归 0，密集叠画零条纹、零硬切边）
     * - 垂直方向底部柔和起亮（丝绒感翡翠下缘，绝无塑料硬线），向上优雅羽化消融进青碧与丁香紫星空
     */
    bakeAuroraCurtainDabs() {
      const makeCurtainBrush = (cHem, cMid, cTop, isNarrowRay = false) => {
        const W = isNarrowRay ? 40 : 64;
        const H = 160;
        const c = document.createElement('canvas');
        c.width = W;
        c.height = H;
        const ctx = c.getContext('2d');
        const img = ctx.createImageData(W, H);
        const d = img.data;

        for (let y = 0; y < H; y++) {
          const ny = (y + 0.5) / H; // 0(天顶消融) .. 1(帷幕柔亮下缘)
          // 底部 0.78..1.00：极其柔和的丝绒下缘渐入（绝不出现硬切边界）
          const botRise = smoothstep(1.0, 0.77, ny);
          // 上部 0.00..0.80：如薄纱轻烟般向上优雅淡出
          const topFade = Math.pow(clamp(ny / 0.80, 0, 1), isNarrowRay ? 1.55 : 1.95);
          const vert = ny > 0.79 ? botRise : topFade;
          if (vert <= 0.001) continue;

          // 垂直三段柔润极光光谱（天顶丁香紫 -> 中段极光青碧 -> 下缘莹润翡翠绿）
          let cr, cg, cb;
          if (ny > 0.46) {
            const k = smoothstep(0.46, 0.84, ny);
            cr = lerp(cMid[0], cHem[0], k);
            cg = lerp(cMid[1], cHem[1], k);
            cb = lerp(cMid[2], cHem[2], k);
          } else {
            const k = smoothstep(0.06, 0.46, ny);
            cr = lerp(cTop[0], cMid[0], k);
            cg = lerp(cTop[1], cMid[1], k);
            cb = lerp(cTop[2], cMid[2], k);
          }

          // 下缘褶皱处微微提亮一抹清透冰荷光感
          const rimLift = Math.exp(-Math.pow((ny - 0.78) / 0.11, 2)) * (isNarrowRay ? 0.42 : 0.28);
          const fr = clamp(cr + rimLift * 84, 0, 255) | 0;
          const fg = clamp(cg + rimLift * 54, 0, 255) | 0;
          const fb = clamp(cb + rimLift * 46, 0, 255) | 0;

          for (let x = 0; x < W; x++) {
            const nx = ((x + 0.5) / W) * 2 - 1; // -1..+1
            const edge = clamp(1 - Math.abs(nx), 0, 1);
            const horiz = Math.pow(Math.sin(edge * Math.PI * 0.5), isNarrowRay ? 2.6 : 2.2);
            const a = clamp(horiz * vert, 0, 1);
            if (a <= 0.001) continue;
            const idx = (y * W + x) * 4;
            d[idx] = fr;
            d[idx + 1] = fg;
            d[idx + 2] = fb;
            d[idx + 3] = (a * 255) | 0;
          }
        }
        ctx.putImageData(img, 0, 0);
        return c;
      };

      return {
        veilBack: makeCurtainBrush([86, 232, 198], [62, 190, 228], [148, 108, 242], false),
        veilMain: makeCurtainBrush([116, 255, 202], [58, 220, 230], [166, 120, 246], false),
        veilFront: makeCurtainBrush([134, 255, 214], [76, 234, 220], [142, 134, 238], false),
        rayWisp: makeCurtainBrush([168, 255, 224], [88, 228, 238], [174, 132, 248], true),
      };
    }

    /** 预生成 3 层丝绸极光帷幕的有机柔光丝种子（非等距分布 + 宽窄错落，彻底告别百叶窗条形码竖条！） */
    buildAuroraRaySeeds() {
      const counts = [20, 26, 18];
      const layers = [];
      const phi = 0.61803398875;
      for (let r = 0; r < counts.length; r++) {
        const n = counts[r];
        const arr = [];
        for (let i = 0; i < n; i++) {
          // 黄金分割低差异序列 + 轻微有机扰动：自然聚散，绝不出现机械等距条纹
          const baseU = ((i * phi + r * 0.31 + hash1(r * 71 + i * 13.7) * 0.08) % 1 + 1) % 1;
          arr.push({
            u0: baseU,
            driftMul: 0.72 + hash1(r * 53 + i * 7.3) * 0.56,
            widthScale: 0.68 + hash1(r * 37 + i * 11.9) * 1.12,
            heightScale: 0.66 + hash1(r * 29 + i * 17.1) * 0.50,
            bright: 0.52 + hash1(r * 61 + i * 5.9) * 0.58,
            breathFreq: 0.55 + hash1(r * 43 + i * 19.3) * 0.75,
            breathPhase: hash1(r * 83 + i * 23.1) * Math.PI * 2,
          });
        }
        layers.push(arr);
      }
      return layers;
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
        if (this.sim && this.sim.clearDirectorOverride) {
          this.sim.clearDirectorOverride(['fog']);
        }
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

      // 极光位于高空电离层，不受地表阵风剧烈扰动：
      // 采用严格时间积分相位（绝不用 t * wind），有风时仅极轻柔地顺势微调丝绸流速，彻底杜绝闪烁与跳相！
      const windNorm = clamp(sim.wind / 320, -1, 1);
      this.auroraPhase += dt * (0.14 + windNorm * 0.032);
      this.auroraShimmerPhase += dt * (0.28 + Math.abs(windNorm) * 0.06);
      this.auroraRayDrift += dt * (0.0075 + windNorm * 0.0025);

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

      let condenseTarget = clamp(
        (dawnDusk * 0.72 + recentRain * 0.65 + coolAir * 0.42) * calmFactor,
        0,
        0.92
      );
      const ov = sim.directorOverrides;
      const fogLocked = !!(ov && ov.fog !== null && ov.fogTimer > 0);
      if (fogLocked) {
        condenseTarget = ov.fog;
      }
      // 烈风或烈日烘烤加速雾散
      const clearRate = fogLocked ? 0.85 : (windAbs > 95 || sim.temperature > 0.74 ? 0.42 : 0.14);
      const rate = condenseTarget > this.mistDensity ? (fogLocked ? 0.95 : 0.12) : clearRate;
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

    /** v1.8.3 跨区叙事回调：天池浮冰顺叠瀑撞击水车木轮，激起冰屑飞沫并加速水车产能！ */
    onIceHitWatermill(wx, wy, mass = 0.85, size = 8.0) {
      const m = clamp(mass, 0.45, 1.4);
      this.wheelBoostVel = Math.min(5.2, this.wheelBoostVel + 1.85 * m);
      this.wheelShake = Math.min(1.0, this.wheelShake + 0.72 * m);
      this.wheelIceCharge += 0.36 * m;
      this.wheelGlow = 1.0;

      // 撞击水花 + 晶莹碎冰屑飞溅
      for (let k = 0; k < 9; k++) {
        if (this.wheelSplashes.length >= 44) break;
        this.wheelSplashes.push({
          x: this.wheelX - 2 + (Math.random() - 0.5) * 16,
          y: this.wheelY + 6 + (Math.random() - 0.5) * 8,
          vx: -24 - Math.random() * 44,
          vy: -26 - Math.random() * 38,
          r: 1.5 + Math.random() * 1.6,
          life: 0.45 + Math.random() * 0.30,
          maxLife: 0.75,
        });
      }
      for (let k = 0; k < 6; k++) {
        if (this.wheelIceShards.length >= 28) break;
        this.wheelIceShards.push({
          x: this.wheelX + (Math.random() - 0.5) * 14,
          y: this.wheelY + 4 + (Math.random() - 0.5) * 8,
          vx: (Math.random() - 0.65) * 72,
          vy: -32 - Math.random() * 46,
          r: 1.8 + Math.random() * 2.0,
          rot: Math.random() * Math.PI * 2,
          rotSpd: (Math.random() - 0.5) * 11,
          life: 0.55 + Math.random() * 0.35,
          maxLife: 0.90,
        });
      }

      if (this.sim.audio && this.sim.audio.playIceWheelHit) {
        this.sim.audio.playIceWheelHit(this.wheelX, m);
      }

      // 动能蓄满触发一次“冰水冲磨”高光反馈：温暖烟囱多冒几缕烟 + 繁荣星芒奖励！
      if (this.wheelIceCharge >= 1.0) {
        this.wheelIceCharge -= 1.0;
        this.watermillCycles++;
        if (this.village) {
          this.village.addProsperity(1.3, this.millX, this.millY - 52, 'sparkle');
        }
        for (let s = 0; s < 3; s++) {
          if (this.millSmoke.length < 26) {
            this.millSmoke.push({
              x: this.millX - 18 + (Math.random() - 0.5) * 6,
              y: this.millY - 56 - s * 5,
              vx: this.sim.wind * 0.24 + (Math.random() - 0.5) * 10,
              vy: -24 - Math.random() * 10,
              r: 4.5 + Math.random() * 2.5,
              life: 2.3,
              maxLife: 2.6,
            });
          }
        }
      }
    }

    /** 3. 叠瀑水车木坊：天池汇水量与浮冰动能直接驱动水轮顺水正转、入水飞沫、桨叶滴水与原木清烟 */
    updateWatermill(dt) {
      const sim = this.sim;
      const flow = this.alpine ? this.alpine.watershedFlow : 0.45;

      this.wheelBoostVel = Math.max(0, this.wheelBoostVel - dt * 1.45);
      this.wheelShake = Math.max(0, this.wheelShake - dt * 3.4);
      this.wheelGlow = Math.max(0, this.wheelGlow - dt * 0.55);

      for (let i = this.wheelIceShards.length - 1; i >= 0; i--) {
        const sh = this.wheelIceShards[i];
        sh.life -= dt;
        if (sh.life <= 0) {
          this.wheelIceShards.splice(i, 1);
          continue;
        }
        sh.x += sh.vx * dt;
        sh.y += sh.vy * dt;
        sh.vy += 175 * dt;
        sh.rot += sh.rotSpd * dt;
      }

      // 溪水自右上流向左下，推动水轮底叶向左下运动 -> Canvas 2D 中正角度顺时针转动！
      const angVel = lerp(0.45, 2.95, flow) + this.wheelBoostVel;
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
      this.trackSeasonCycle(this.season);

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

      // 门前左外侧整齐堆放的 5 根圆润松木原木垛（为左檐红铜雨链素陶缸留出干净呼吸空间！）
      const logs = [
        [-52, 0], [-46, 0], [-40, 0],
        [-49, -5], [-43, -5],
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

    /** 收集叠瀑水车木坊（含屋顶雪檐）至统一 anchorY 深度队列 */
    collectWatermillItem(queue, ctx, mistStamp, seasonal) {
      queue.push({
        anchorY: this.millY,
        tie: 10,
        draw: () => {
          this.renderWatermill(ctx, mistStamp);
          if (seasonal) seasonal.renderBuildingSnow(ctx, 'watermill');
        },
      });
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

      // 2b) 浮冰撞击蓄能时木坊泛起克制暖金动能微光
      if (this.wheelGlow > 0.03 || this.wheelIceCharge > 0.35) {
        const ga = clamp(this.wheelGlow * 0.26 + this.wheelIceCharge * 0.14, 0, 0.36);
        const lg = ctx.createRadialGradient(wx - 10, wy - 8, 4, wx - 10, wy - 8, 46);
        lg.addColorStop(0, `rgba(255, 228, 146, ${ga.toFixed(3)})`);
        lg.addColorStop(1, 'rgba(255, 212, 118, 0)');
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(wx - 10, wy - 8, 46, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 3) 浸入叠瀑溪流中的 2.5D 木水轮（水下透影 + 水面裁切遮挡 + 水线浪沫尾流）
      const shakeX = this.wheelShake > 0.02 ? (Math.random() - 0.5) * this.wheelShake * 2.6 : 0;
      const shakeY = this.wheelShake > 0.02 ? (Math.random() - 0.5) * this.wheelShake * 2.0 : 0;
      ctx.save();
      ctx.translate(wx + shakeX, wy + shakeY);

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

      // 3e) 入水口翻涌白沫项圈 + 顺水流向左下方舒展的细柔尾流涟漪（单位圆等比椭圆渐变，无硬边）
      const foamW = lerp(15, 23, flow);
      ctx.save();
      ctx.translate(-3, waterCutY + 2.0);
      ctx.rotate(cutSlope);
      ctx.scale(foamW, foamW * 0.34);
      const fg = ctx.createRadialGradient(0, 0, 0.08, 0, 0, 1);
      fg.addColorStop(0, `rgba(255, 255, 255, ${lerp(0.55, 0.90, flow).toFixed(2)})`);
      fg.addColorStop(0.55, `rgba(228, 252, 255, ${lerp(0.24, 0.48, flow).toFixed(2)})`);
      fg.addColorStop(1, 'rgba(228, 252, 255, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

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

      // 3f) 浮冰撞击轮叶迸出的晶莹碎冰屑
      if (this.wheelIceShards.length > 0) {
        ctx.save();
        for (let i = 0; i < this.wheelIceShards.length; i++) {
          const sh = this.wheelIceShards[i];
          const a = clamp(sh.life / sh.maxLife, 0, 1) * 0.92;
          ctx.save();
          ctx.globalAlpha = a;
          ctx.translate(sh.x, sh.y);
          ctx.rotate(sh.rot);
          ctx.fillStyle = '#eaf8ff';
          ctx.strokeStyle = 'rgba(108, 164, 194, 0.58)';
          ctx.lineWidth = 0.65;
          ctx.beginPath();
          ctx.moveTo(-sh.r, 0);
          ctx.lineTo(0, -sh.r * 0.72);
          ctx.lineTo(sh.r, 0.2);
          ctx.lineTo(0.2, sh.r * 0.68);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      }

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

    /** 2. 晨曦微光（已移除地坪白色团状雾斑，保持草坡与林间画面清澈通透） */
    renderValleyMist(ctx, mistStamp) {
      const df = this.sim.duskFactor;
      const nf = this.sim.nightFactor;
      if (df <= 0.25 || nf > 0.65) return;

      // 仅在黄昏/破晓保留极淡的暖杏地平线空气光泽，草地零白块污渍
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const warmA = clamp(df * (1 - nf) * 0.08, 0, 0.08);
      const g = ctx.createLinearGradient(0, 560, 0, 820);
      g.addColorStop(0, 'rgba(255, 214, 170, 0)');
      g.addColorStop(0.55, `rgba(255, 220, 178, ${warmA.toFixed(3)})`);
      g.addColorStop(1, 'rgba(255, 220, 178, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 560, this.w, 260);
      ctx.restore();
    }

    /** 3. 高寒雪峰星夜极光幕（高重叠柔羽水彩帷幕笔刷合成：两端自然溶入星空、下缘如丝绒柔亮起伏，彻底告别硬截断塑料带与百叶窗竖条！） */
    renderAuroraSky(ctx) {
      if (this.auroraAlpha < 0.02) return;
      const sim = this.sim;
      const a = this.auroraAlpha;
      const p = this.auroraPhase;
      const sp = this.auroraShimmerPhase;
      const rd = this.auroraRayDrift;

      // 离屏极光画布映射到东境至中景的广袤星夜高空（x: 1620..4240, y: 0..460）
      const worldX0 = 1620;
      const worldSpanW = 2620;
      const worldSpanH = 460;
      const aCanvas = this.auroraCanvas;
      const aCtx = this.auroraCtx;
      const AW = aCanvas.width;
      const AH = aCanvas.height;
      const sx = AW / worldSpanW;
      const sy = AH / worldSpanH;
      const dabs = this.auroraDabs;

      aCtx.save();
      aCtx.globalCompositeOperation = 'source-over';
      aCtx.clearRect(0, 0, AW, AH);

      // 3 层有机舒展的极光星纱帷幕（每一条自身两端都在 u=0 和 u=1 处彻底淡出至 0，绝无平直截断！）
      const ribbons = [
        {
          // 后层高空紫青薄纱大幕（轻柔铺垫极地星空氛围）
          x0: 1740, x1: 4220, baseY: 252, height: 245, tilt: 0.13, alpha: 0.17, dabW: 54, samples: 86,
          f1: 3.8, s1: 0.65, amp1: 30, off1: 0.5,
          f2: 7.1, s2: 0.42, amp2: 14, off2: 1.8,
          foldFreq: 5.2, foldSpeed: 0.48,
          brush: dabs.veilBack,
        },
        {
          // 主角 S 曲线翡翠丝绸极光帷幕（自然弯曲、折光聚散、向上轻柔羽化）
          x0: 2080, x1: 4220, baseY: 294, height: 230, tilt: 0.16, alpha: 0.25, dabW: 46, samples: 92,
          f1: 5.0, s1: 0.92, amp1: 36, off1: 1.5,
          f2: 9.2, s2: 0.58, amp2: 15, off2: 0.4,
          foldFreq: 6.8, foldSpeed: 0.64,
          brush: dabs.veilMain,
        },
        {
          // 近峰雪夜盈绿轻纱带（在双雪峰与天池上空轻盈摇曳）
          x0: 2560, x1: 4210, baseY: 322, height: 178, tilt: 0.11, alpha: 0.21, dabW: 42, samples: 78,
          f1: 5.8, s1: -0.74, amp1: 24, off1: 2.9,
          f2: 10.6, s2: 0.48, amp2: 11, off2: 1.2,
          foldFreq: 7.8, foldSpeed: -0.54,
          brush: dabs.veilFront,
        },
      ];

      aCtx.globalCompositeOperation = 'screen';

      for (let r = 0; r < ribbons.length; r++) {
        const rb = ribbons[r];
        const lean = -rb.tilt; // 顶部微微顺磁力线向右上轻倾

        // 采样单条帷幕的平滑脊线与两端柔和渐隐包络
        const evalSpine = (u) => {
          // 两端柔和渐隐：u=0 和 u=1 处严格为 0，在首尾 22% 区间如水彩薄雾般自然溶进夜空
          const leftIn = smoothstep(0.0, 0.24, u);
          const rightOut = 1 - smoothstep(0.84, 1.0, u);
          const endEnv = Math.pow(leftIn * rightOut, 1.35);

          const wx = lerp(rb.x0, rb.x1, u);
          const w1 = Math.sin(u * rb.f1 + p * rb.s1 + rb.off1) * rb.amp1;
          const w2 = Math.sin(u * rb.f2 - p * rb.s2 + rb.off2) * rb.amp2;
          // 褶皱聚光因子：模拟真实 3D 极光帷幕弯折时明暗起伏的丝绸质感
          const fold = 0.5 + 0.5 * Math.sin(u * rb.foldFreq - sp * rb.foldSpeed + rb.off2);
          const shimmer = 0.72 + 0.28 * Math.sin(u * 11.4 + sp * 0.52 + rb.off1);

          const wyBot = rb.baseY + (w1 + w2) * (0.45 + 0.55 * endEnv);
          const localH = rb.height * (0.68 + 0.40 * fold) * (0.45 + 0.55 * Math.sqrt(endEnv));
          return {
            ox: (wx - worldX0) * sx,
            oyBot: wyBot * sy,
            hPx: localH * sy,
            endEnv,
            fold,
            shimmer,
          };
        };

        // ---- Pass A：高重叠预烘焙水彩帷幕柔羽笔刷连画（重叠率 > 80%，数学上零竖条纹、零硬边！） ----
        const n = rb.samples;
        for (let i = 1; i < n; i++) {
          const u = i / n;
          const s = evalSpine(u);
          if (s.endEnv < 0.015) continue;

          const dabAlpha = rb.alpha * s.endEnv * (0.58 + 0.54 * s.fold) * s.shimmer;
          if (dabAlpha < 0.006) continue;

          const dw = rb.dabW * (0.90 + 0.24 * s.fold);
          const dh = Math.max(24, s.hPx);

          aCtx.save();
          aCtx.globalAlpha = clamp(dabAlpha, 0, 0.55);
          // 以极光底部点 (ox, oyBot) 为支点微倾拉伸，保证底部丝绒光带丝滑连续、向上柔顺羽化！
          aCtx.transform(1, 0, lean, 1, s.ox, s.oyBot + dh * 0.08);
          aCtx.drawImage(rb.brush, -dw * 0.5, -dh, dw, dh);
          aCtx.restore();
        }

        // ---- Pass B：若隐若现的垂落极光丝绒柔光羽（稀疏有机呼吸，赋予竖向流光灵动感而不显条纹） ----
        const rays = this.auroraRays[r];
        for (let i = 0; i < rays.length; i++) {
          const rySeed = rays[i];
          const uRay = ((rySeed.u0 + rd * rySeed.driftMul * (r === 2 ? -0.75 : 1.0)) % 1 + 1) % 1;
          const s = evalSpine(uRay);
          if (s.endEnv < 0.05) continue;

          const breath = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(sp * rySeed.breathFreq + rySeed.breathPhase));
          const rayA = rb.alpha * s.endEnv * breath * rySeed.bright * (0.52 + 0.48 * s.fold) * 0.95;
          if (rayA < 0.012) continue;

          const rw = (14 + rySeed.widthScale * 14) * (0.88 + 0.22 * s.fold);
          const rh = Math.max(28, s.hPx * (0.72 + rySeed.heightScale * 0.42));

          aCtx.save();
          aCtx.globalAlpha = clamp(rayA, 0, 0.48);
          aCtx.transform(1, 0, lean, 1, s.ox, s.oyBot + rh * 0.06);
          aCtx.drawImage(dabs.rayWisp, -rw * 0.5, -rh, rw, rh);
          aCtx.restore();
        }
      }

      aCtx.restore();

      // ---- 落笔主画布：严锁于山脊线上方天空，让东侧双尖雪峰与松林剪影于柔润极光之前！ ----
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(worldX0, 0);
      ctx.lineTo(this.w + 40, 0);
      ctx.lineTo(this.w + 40, sim.getGroundY(this.w));
      for (let x = this.w; x >= worldX0; x -= 16) {
        ctx.lineTo(x, sim.getGroundY(x) + 2);
      }
      ctx.closePath();
      ctx.clip();

      ctx.globalCompositeOperation = 'screen';

      // 雪峰背后一层极淡的极地夜空大气晕染
      const skyAura = ctx.createRadialGradient(3540, 210, 40, 3540, 210, 960);
      skyAura.addColorStop(0.0, `rgba(72, 224, 198, ${(a * 0.14).toFixed(3)})`);
      skyAura.addColorStop(0.55, `rgba(98, 146, 228, ${(a * 0.07).toFixed(3)})`);
      skyAura.addColorStop(1.0, 'rgba(98, 146, 228, 0)');
      ctx.fillStyle = skyAura;
      ctx.fillRect(worldX0, 0, worldSpanW, worldSpanH + 80);

      // 将离屏水彩极光以高柔润双线性插值铺入星夜天空
      ctx.imageSmoothingEnabled = true;
      ctx.globalAlpha = a * 0.96;
      ctx.drawImage(aCanvas, worldX0, 0, worldSpanW, worldSpanH);
      ctx.restore();
    }

    /** 4. 高山天池镜面极光倒影（与极光慢速相位同频呼吸，柔边水彩波光映照碧池） */
    renderLakeAuroraReflection(ctx) {
      if (this.auroraAlpha < 0.08 || !this.alpine) return;
      const sim = this.sim;
      const surfaceY = this.alpine.getLakeSurfaceY();
      const iceSoft = lerp(1.0, 0.58, this.alpine.iceCover || 0);
      const a = this.auroraAlpha * iceSoft;
      const sp = this.auroraShimmerPhase;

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
      const g = ctx.createLinearGradient(leftX, surfaceY, rightX, surfaceY + 38);
      g.addColorStop(0.0, `rgba(92, 244, 198, ${(a * 0.22).toFixed(3)})`);
      g.addColorStop(0.45, `rgba(74, 218, 232, ${(a * 0.28).toFixed(3)})`);
      g.addColorStop(1.0, `rgba(164, 128, 246, ${(a * 0.22).toFixed(3)})`);
      ctx.fillStyle = g;
      ctx.fillRect(leftX, surfaceY, rightX - leftX, 46);

      // 缓慢呼吸的柔边镜面极光倒影（同步极光积分相位，告别生硬短直线）
      const span = Math.max(60, rightX - leftX - 40);
      for (let k = 0; k < 6; k++) {
        const f = (k + 0.5) / 6;
        const cx = leftX + 20 + f * span + Math.sin(sp * 0.45 + k * 1.3) * 14;
        const ry = surfaceY + 5 + (k % 3) * 6.5;
        const rx = 26 + (k % 2) * 14;
        const pulse = 0.55 + 0.45 * Math.sin(sp * 0.7 + k * 1.9);
        const ra = a * pulse * 0.34;
        ctx.save();
        ctx.translate(cx, ry);
        ctx.scale(rx, 3.6);
        const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        if (k % 3 === 0) {
          rg.addColorStop(0, `rgba(146, 255, 218, ${ra.toFixed(3)})`);
          rg.addColorStop(1, 'rgba(146, 255, 218, 0)');
        } else if (k % 3 === 1) {
          rg.addColorStop(0, `rgba(96, 224, 240, ${ra.toFixed(3)})`);
          rg.addColorStop(1, 'rgba(96, 224, 240, 0)');
        } else {
          rg.addColorStop(0, `rgba(176, 138, 250, ${(ra * 0.85).toFixed(3)})`);
          rg.addColorStop(1, 'rgba(176, 138, 250, 0)');
        }
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(0, 0, 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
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
