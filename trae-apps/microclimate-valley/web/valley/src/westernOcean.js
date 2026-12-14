// westernOcean.js — v1.6 西海生态补完（水彩座头鲸换气造云 + 商船伴游海豚群 + 开阔海面轻点互动）
(function (global) {
  'use strict';

  const Art = global.WeatherValley.ArtKit;
  const { clamp, lerp, smoothstep, hash1 } = Art;

  class WesternOcean {
    constructor(sim, ecology, seasonal, backdrop) {
      this.sim = sim;
      this.ecology = ecology;
      this.seasonal = seasonal;
      this.backdrop = backdrop;
      this.village = null;
      this.w = sim.w;
      this.h = sim.h;

      // 1) 西海座头鲸（单只优雅主角：白昼换气喷水造云 + v1.8.3 仲夏蓝眼泪星夜破水跃鲸！）
      this.whale = null;
      this.whaleCooldown = 8.5; // 开局 8.5s 后首次在西海优雅露面
      this.whaleSpouts = 0;
      this.whaleBreaches = 0;
      this.spoutDroplets = [];
      this.breachGlowDrops = []; // 跃鲸空中甩落的青蓝荧光水幕颗粒
      this.shorePearls = [];     // 跃鲸巨浪冲上沙滩的可拾取蓝眼泪荧光贝珠

      // 2) 西海跃水海豚群（2~3 只顺风晴日或伴随商船跃水嬉戏）
      this.dolphins = [];
      this.dolphinCooldown = 6.0;

      // 3) 鲸豚专属海面大波纹（支持发光蓝眼泪浪环）
      this.oceanRings = [];

      // 4) v1.9.3 星夜涨潮月亮水母群（半透明冰蓝/淡紫荧光伞体，划风可轻推，轻点奏响空灵玻璃铃）
      this.jellyfish = [];
      this.jellyVis = 0;
      this.jellySpecks = [];

      this.reset();
    }

    setVillage(village) {
      this.village = village;
    }

    reset() {
      this.whale = null;
      this.whaleCooldown = 8.5;
      this.whaleSpouts = 0;
      this.whaleBreaches = 0;
      this.spoutDroplets = [];
      this.breachGlowDrops = [];
      this.shorePearls = [];

      this.dolphins = [];
      this.dolphinCooldown = 5.5;
      this.oceanRings = [];
      this.jellyVis = 0;
      this.jellySpecks = [];
      this._initMoonJellyfish();
    }

    _initMoonJellyfish() {
      this.jellyfish = [];
      for (let i = 0; i < 8; i++) {
        const bx = 115 + hash1(i * 19.3 + 1.1) * 415;
        const by = this.sim.getBaseSeaY() + 34 + hash1(i * 13.7 + 2.4) * 145;
        this.jellyfish.push({
          x: bx,
          y: by,
          homeX: bx,
          homeY: by,
          vx: 0,
          vy: 0,
          r: 7.5 + hash1(i * 7.1) * 4.5,
          pulsePhase: hash1(i * 11.3) * Math.PI * 2,
          pulseSpeed: 1.7 + hash1(i * 5.3) * 0.9,
          hueTint: i % 3 === 0 ? 'lavender' : 'cyan',
          flash: 0,
          highTideOnly: i >= 5, // 涨潮越深，浮现的月亮水母群越丰盛！
        });
      }
    }

    /** v1.9.3 划风轻拂西海浅湾 -> 柔顺推散月亮水母并逸出荧光水母微尘 */
    onWindGust(wx, wy, vx, vy) {
      if (this.jellyVis < 0.08 || wx > 640 || wy < this.sim.getSeaY() - 20) return;
      const spd = Math.hypot(vx, vy);
      if (spd < 40) return;
      for (let i = 0; i < this.jellyfish.length; i++) {
        const jf = this.jellyfish[i];
        const d = Math.hypot(jf.x - wx, jf.y - wy);
        if (d < 175) {
          const k = 1 - d / 175;
          jf.vx += clamp(vx * 0.16 * k, -68, 68);
          jf.vy += clamp(vy * 0.12 * k, -42, 42);
          jf.flash = Math.max(jf.flash, 0.55 * k);
          for (let s = 0; s < 2; s++) {
            if (this.jellySpecks.length >= 42) this.jellySpecks.shift();
            this.jellySpecks.push({
              x: jf.x + (Math.random() - 0.5) * 10,
              y: jf.y + (Math.random() - 0.5) * 10,
              vx: jf.vx * 0.35 + (Math.random() - 0.5) * 14,
              vy: jf.vy * 0.35 - 6,
              r: 1.2 + Math.random() * 1.2,
              lavender: jf.hueTint === 'lavender',
              life: 1.1 + Math.random() * 0.6,
              maxLife: 1.7,
            });
          }
        }
      }
    }

    isBlueTearsActive() {
      return !!(this.seasonal && this.seasonal.blueTearsAlpha > 0.24);
    }

    /** 检查点击是否命中岸边蓝眼泪荧光贝珠、座头鲸或西海开阔海域 */
    handleTap(wx, wy) {
      const sim = this.sim;
      const seaY = sim.getSeaY();

      // 0) v1.8.3 轻点跃鲸巨浪冲上岸边的蓝眼泪荧光贝珠 -> 拾取星辉繁荣！
      for (let i = this.shorePearls.length - 1; i >= 0; i--) {
        const pr = this.shorePearls[i];
        if (Math.hypot(wx - pr.x, wy - pr.y) < 22) {
          this.shorePearls.splice(i, 1);
          this._spawnBreachGlowDrops(pr.x, pr.y - 4, 10, 44);
          if (this.seasonal && this.seasonal.onBaySplash) {
            this.seasonal.onBaySplash(pr.x - 10, pr.y);
          }
          if (this.village) {
            this.village.addProsperity(1.2, pr.x, pr.y - 18, 'sparkle');
          }
          if (sim.audio && sim.audio.playSaltChime) {
            sim.audio.playSaltChime(pr.x);
          }
          return true;
        }
      }

      // 0b) v1.9.3 星夜轻点浅湾月亮水母 -> 空灵水下玻璃铃音 + 荧光脉冲推进 + 激发蓝眼泪！
      if (this.jellyVis > 0.16) {
        const highTideBoost = smoothstep(2.5, -6.5, sim.tideOffset);
        for (let i = this.jellyfish.length - 1; i >= 0; i--) {
          const jf = this.jellyfish[i];
          if (jf.highTideOnly && highTideBoost < 0.25) continue;
          if (Math.hypot(wx - jf.x, wy - jf.y) < jf.r + 14) {
            jf.flash = 1.0;
            jf.vy -= 28;
            jf.vx += (Math.random() - 0.5) * 26;
            this.spawnOceanRing(jf.x, jf.y, 32, 1.05, true);
            for (let s = 0; s < 7; s++) {
              if (this.jellySpecks.length >= 42) this.jellySpecks.shift();
              const ang = Math.random() * Math.PI * 2;
              this.jellySpecks.push({
                x: jf.x,
                y: jf.y,
                vx: Math.cos(ang) * (16 + Math.random() * 20),
                vy: Math.sin(ang) * (12 + Math.random() * 16) - 8,
                r: 1.4 + Math.random() * 1.4,
                lavender: jf.hueTint === 'lavender',
                life: 1.0 + Math.random() * 0.6,
                maxLife: 1.6,
              });
            }
            if (this.seasonal && this.seasonal.onBaySplash) {
              this.seasonal.onBaySplash(jf.x, jf.y);
            }
            if (this.village) {
              this.village.addProsperity(0.55, jf.x, jf.y - 16, 'sparkle');
            }
            if (sim.audio && sim.audio.playJellyfishBell) {
              sim.audio.playJellyfishBell(jf.x);
            }
            return true;
          }
        }
      }

      if (wx > 535 || wy < seaY - 95) return false;
      const nightBlueTears = this.isBlueTearsActive() || sim.nightFactor > 0.45;

      // 1) 直接轻点正在海面的座头鲸 -> 星夜/蓝眼泪时立刻激发腾空跃鲸，白昼则开心喷水造云！
      if (this.whale && this.whale.phase !== 'submerge') {
        const w = this.whale;
        const wyHit = w.phase === 'breach' ? w.y - Math.sin(w.breachProg * Math.PI) * 112 : w.y;
        if (Math.hypot(wx - w.x, wy - wyHit) < 82) {
          if (nightBlueTears && w.phase !== 'breach' && w.phase !== 'breach_prep') {
            this.triggerBlueTearsBreach(w);
          } else {
            this._triggerWhaleSpout(w);
            this.spawnOceanRing(w.x, w.y + 8, 56, 1.3, nightBlueTears);
          }
          return true;
        }
      }

      // 2) 轻点西海开阔水面 -> 漾开柔和蓝波；星夜呼唤座头鲸立刻破水腾跃，白昼呼唤鲸豚！
      if (wy >= seaY + 12 && wx >= 50 && wx <= 480) {
        this.spawnOceanRing(wx, wy, 48, 1.15, nightBlueTears);
        if (this.seasonal && this.seasonal.onBaySplash) {
          this.seasonal.onBaySplash(wx, wy);
        }
        if (!this.whale) {
          this.whaleCooldown = Math.min(this.whaleCooldown, 1.0);
          this.spawnWhale(clamp(wx, 145, 385), nightBlueTears);
        } else if (nightBlueTears && this.whale.phase !== 'breach' && this.whale.phase !== 'breach_prep') {
          this.triggerBlueTearsBreach(this.whale);
        } else if (this.dolphins.length === 0) {
          this.spawnDolphinPod(clamp(wx - 45, 70, 320), Math.min(this.h - 56, wy + 10), 1);
        }
        if (sim.audio && sim.audio.playSplashJump) {
          sim.audio.playSplashJump();
        }
        return true;
      }
      return false;
    }

    /** 用于鼠标悬停指针反馈 */
    hitTestOceanActor(wx, wy) {
      for (let i = 0; i < this.shorePearls.length; i++) {
        if (Math.hypot(wx - this.shorePearls[i].x, wy - this.shorePearls[i].y) < 22) return true;
      }
      if (this.jellyVis > 0.16) {
        const highTideBoost = smoothstep(2.5, -6.5, this.sim.tideOffset);
        for (let i = 0; i < this.jellyfish.length; i++) {
          const jf = this.jellyfish[i];
          if (jf.highTideOnly && highTideBoost < 0.25) continue;
          if (Math.hypot(wx - jf.x, wy - jf.y) < jf.r + 12) return true;
        }
      }
      if (this.whale && this.whale.phase !== 'submerge') {
        const w = this.whale;
        const wyHit = w.phase === 'breach' ? w.y - Math.sin((w.breachProg || 0) * Math.PI) * 112 : w.y;
        if (Math.hypot(wx - w.x, wy - wyHit) < 76) {
          return true;
        }
      }
      return false;
    }

    spawnOceanRing(x, y, maxR = 46, dur = 1.2, glow = false) {
      if (this.oceanRings.length > 32) this.oceanRings.shift();
      this.oceanRings.push({
        x,
        y,
        r: 6,
        maxR,
        life: dur,
        maxLife: dur,
        glow: !!glow,
      });
    }

    _spawnBreachGlowDrops(x, y, count = 8, spreadV = 64) {
      for (let k = 0; k < count; k++) {
        if (this.breachGlowDrops.length >= 110) this.breachGlowDrops.shift();
        const ang = -Math.PI * (0.12 + Math.random() * 0.76);
        const spd = spreadV * (0.45 + Math.random() * 0.85);
        this.breachGlowDrops.push({
          x: x + (Math.random() - 0.5) * 26,
          y: y + (Math.random() - 0.5) * 14,
          vx: Math.cos(ang) * spd + this.sim.wind * 0.12,
          vy: Math.sin(ang) * spd - 24,
          r: 1.6 + Math.random() * 2.4,
          life: 0.9 + Math.random() * 0.8,
          maxLife: 1.7,
          hue: 186 + Math.random() * 24,
        });
      }
    }

    /** 触发仲夏蓝眼泪星夜跃鲸（水下莹蓝蓄势滑行 -> 破水腾空 -> 荧光巨浪落水） */
    triggerBlueTearsBreach(w) {
      if (!w) return;
      const seaY = this.sim.getSeaY();
      w.phase = 'breach_prep';
      w.timer = 0;
      w.breachProg = 0;
      w.rise = 0;
      w.flukeLift = 0;
      w.dir = w.x < 275 ? 1 : -1;
      w.breachStartX = clamp(w.x, 125, 390);
      w.breachStartY = clamp(w.y, seaY + 38, this.h - 68);
      w.breachEndX = clamp(w.breachStartX + w.dir * 138, 105, 445);
      w.breachEndY = clamp(w.breachStartY + (Math.random() - 0.5) * 18, seaY + 38, this.h - 64);
      this.spawnOceanRing(w.x, w.y + 4, 58, 1.3, true);
      if (this.sim.audio && this.sim.audio.playWhaleBreachCall) {
        this.sim.audio.playWhaleBreachCall(w.x);
      }
    }

    spawnWhale(preferredX, immediateBreach = false) {
      const seaY = this.sim.getSeaY();
      const dir = preferredX !== undefined
        ? (preferredX < 280 ? 1 : -1)
        : (Math.random() < 0.55 ? 1 : -1);
      const startX = preferredX !== undefined
        ? clamp(preferredX, 135, 390)
        : (dir > 0 ? 155 + Math.random() * 85 : 330 + Math.random() * 80);
      const laneY = clamp(seaY + 42 + Math.random() * 58, seaY + 34, this.h - 72);

      this.whale = {
        x: startX,
        y: laneY,
        dir,
        vx: dir * 16,
        phase: 'approach', // 'approach' | 'surface' | 'spout' | 'dive' | 'breach_prep' | 'breach' | 'submerge'
        timer: 0,
        rise: 0,           // 0(水下深影) .. 1(完整浮出拱背)
        flukeLift: 0,      // 0..1 下潜时高高翘起的标志性尾鳍
        breachProg: 0,
        breachStartX: startX,
        breachStartY: laneY,
        breachEndX: startX + dir * 130,
        breachEndY: laneY,
        spoutTriggered: false,
        seed: Math.random() * 100,
      };
      if (immediateBreach) {
        this.triggerBlueTearsBreach(this.whale);
      }
    }

    /** 触发座头鲸换气水柱 -> 真实升腾水汽并滋养西海低空云团！ */
    _triggerWhaleSpout(w) {
      const sim = this.sim;
      const blowX = w.x + w.dir * 32;
      const blowY = w.y - 16 * w.rise;
      this.whaleSpouts++;

      // 1) 喷出 18 颗晶亮弧形喷射水珠（先冲高再如烟散落）
      for (let k = 0; k < 18; k++) {
        if (this.spoutDroplets.length >= 64) break;
        const spread = (Math.random() - 0.5) * 42;
        this.spoutDroplets.push({
          x: blowX + (Math.random() - 0.5) * 6,
          y: blowY,
          vx: spread + sim.wind * 0.16,
          vy: -(118 + Math.random() * 76),
          r: 1.8 + Math.random() * 2.2,
          life: 0.95 + Math.random() * 0.55,
          maxLife: 1.5,
        });
      }

      // 2) 喷出的水雾真实化作 sim.steamWisps 上升水汽柱！
      for (let s = 0; s < 10; s++) {
        if (sim.steamWisps.length >= 46) break;
        sim.steamWisps.push({
          x: blowX + (Math.random() - 0.5) * 18,
          y: blowY - 12 - s * 7,
          vx: sim.wind * 0.14 + (Math.random() - 0.5) * 18,
          vy: -(54 + Math.random() * 34),
          r: 9 + Math.random() * 9,
          life: 2.3 + Math.random() * 0.9,
          maxLife: 3.2,
        });
      }

      // 3) 真实生态耦合：给西海上方的云团直接补充水汽与云量！
      let fedCloud = null;
      let bestDist = 420;
      for (let i = 0; i < sim.clouds.length; i++) {
        const c = sim.clouds[i];
        const d = Math.abs(c.x - blowX);
        if (d < bestDist) {
          bestDist = d;
          fedCloud = c;
        }
      }
      if (fedCloud) {
        fedCloud.moisture = clamp(fedCloud.moisture + 0.18, 0.2, 1.48);
        fedCloud.radius = clamp(fedCloud.radius + 5.5, 42, 114);
        fedCloud.squashVy += 0.95;
        fedCloud.squashVx -= 0.65;
      } else if (sim.clouds.length < 13) {
        // 若西海上空晴空无云，座头鲸喷出的水汽直接凝成一朵蓬松小白云！
        const nc = sim.spawnCloud(clamp(blowX + 20, 120, 560), 175 + Math.random() * 115, 0.44 + Math.random() * 0.24, 36 + Math.random() * 26);
        nc.squashX = 0.78;
        nc.squashY = 1.22;
      }

      // 4) 星夜同时激起蓝眼泪微光 + 远海座头鲸低吟与喷气水声
      if (this.seasonal && this.seasonal.onBaySplash) {
        this.seasonal.onBaySplash(blowX, w.y + 6);
      }
      if (sim.audio && sim.audio.playWhaleSpout) {
        sim.audio.playWhaleSpout(w.x);
      }
    }

    spawnDolphinPod(startX, laneY, dir = 1, count = 2) {
      const seaY = this.sim.getSeaY();
      const baseLaneY = clamp(laneY, seaY + 18, this.h - 42);
      for (let i = 0; i < count; i++) {
        if (this.dolphins.length >= 4) break;
        this.dolphins.push({
          x: startX - dir * i * 38,
          y: baseLaneY + (i % 2 === 0 ? -6 : 9),
          baseY: baseLaneY + (i % 2 === 0 ? -6 : 9),
          dir,
          vx: dir * (74 + Math.random() * 18),
          jumpTimer: i * 0.52, // 错峰优雅跃出水面
          jumpDur: 1.08 + Math.random() * 0.16,
          jumpHeight: 36 + Math.random() * 14,
          inAir: false,
          pitch: 0,
          leapsLeft: 2 + (Math.random() < 0.5 ? 1 : 0),
          scale: i === 0 ? 1.0 : 0.84 + Math.random() * 0.14,
          phase: Math.random() * Math.PI * 2,
        });
      }
    }

    // ==================== 每帧更新 ====================

    update(dt) {
      this.updateWhale(dt);
      this.updateDolphins(dt);
      this.updateMoonJellyfish(dt);
      this.updateEffects(dt);
    }

    updateMoonJellyfish(dt) {
      const sim = this.sim;
      const seaY = sim.getSeaY();
      const nightOk = smoothstep(0.32, 0.72, sim.nightFactor);
      const tideFavor = lerp(0.58, 1.0, smoothstep(5.5, -6.5, sim.tideOffset));
      const calmOk = 1 - smoothstep(0.45, 0.80, sim.rainAudioLevel);
      const targetVis = clamp(nightOk * tideFavor * calmOk, 0, 1);
      this.jellyVis += (targetVis - this.jellyVis) * Math.min(1, dt * 1.4);

      if (this.jellyVis > 0.02) {
        const tideShiftX = clamp(-sim.tideOffset * 3.8, -32, 42);
        for (let i = 0; i < this.jellyfish.length; i++) {
          const jf = this.jellyfish[i];
          jf.pulsePhase += dt * jf.pulseSpeed;
          jf.flash = Math.max(0, jf.flash - dt * 1.35);
          const thrust = Math.max(0, Math.sin(jf.pulsePhase));
          const goalX = clamp(jf.homeX + tideShiftX + Math.sin(sim.time * 0.35 + i * 2.1) * 28, 70, 540);
          const goalY = clamp(Math.max(seaY + 26, jf.homeY + Math.cos(sim.time * 0.42 + i) * 18), seaY + 24, this.h - 32);

          jf.vx += ((goalX - jf.x) * 0.42 + sim.wind * 0.04 - jf.vx * 1.9) * dt;
          jf.vy += ((goalY - jf.y) * 0.48 - thrust * 10 - jf.vy * 2.1) * dt;
          jf.x = clamp(jf.x + jf.vx * dt, 58, 555);
          jf.y = clamp(jf.y + jf.vy * dt, seaY + 22, this.h - 26);

          if (this.backdrop) {
            const shoreX = this.backdrop.getShorelineX(jf.y) - sim.tideOffset * 1.95 - 18;
            if (jf.x > shoreX) jf.x = shoreX;
          }
        }
      }

      for (let i = this.jellySpecks.length - 1; i >= 0; i--) {
        const sp = this.jellySpecks[i];
        sp.life -= dt;
        if (sp.life <= 0) { this.jellySpecks.splice(i, 1); continue; }
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vx *= Math.pow(0.25, dt);
        sp.vy *= Math.pow(0.25, dt);
      }
    }

    updateWhale(dt) {
      const sim = this.sim;
      const seaY = sim.getSeaY();

      if (!this.whale) {
        // 微风晴日或月夜涨潮时，座头鲸优雅来访频率更高
        const calmBreeze = Math.abs(sim.wind) < 120 && sim.rainAudioLevel < 0.45;
        const highTideMoon = sim.nightFactor > 0.45 && sim.tideOffset < -3;
        const rate = highTideMoon ? 1.65 : calmBreeze ? 1.0 : 0.35;
        this.whaleCooldown -= dt * rate;
        if (this.whaleCooldown <= 0) {
          this.spawnWhale();
        }
        return;
      }

      const w = this.whale;
      w.timer += dt;
      // 柔和贴合海平面潮汐与微风滑行
      w.x = clamp(w.x + w.vx * dt, 95, 455);
      w.y = clamp(w.y + Math.sin(sim.time * 1.1 + w.seed) * 2.5 * dt, seaY + 26, this.h - 58);

      if (w.phase === 'breach_prep') {
        // 仲夏蓝眼泪星夜：水下荧光巨影蓄势加速冲刺
        const p = clamp(w.timer / 1.9, 0, 1);
        w.x = lerp(w.breachStartX, w.breachStartX + w.dir * 32, p);
        w.y = w.breachStartY + Math.sin(p * Math.PI * 2) * 5;
        if (Math.random() < dt * 16) {
          this._spawnBreachGlowDrops(w.x, w.y + 2, 1, 24);
        }
        if (Math.random() < dt * 2.4) {
          this.spawnOceanRing(w.x, w.y + 4, 52, 1.1, true);
        }
        if (p >= 1.0) {
          w.phase = 'breach';
          w.timer = 0;
          w.breachProg = 0;
          w.breachStartX = w.x;
          w.breachStartY = w.y;
          this.spawnOceanRing(w.x, w.y + 2, 82, 1.4, true);
          this._spawnBreachGlowDrops(w.x, w.y - 6, 18, 92);
          if (this.seasonal && this.seasonal.onBaySplash) {
            this.seasonal.onBaySplash(w.x, w.y + 4);
          }
        }
        return;
      } else if (w.phase === 'breach') {
        // 仲夏蓝眼泪跃鲸破水腾空弧线！
        const dur = 2.45;
        w.breachProg = clamp(w.timer / dur, 0, 1);
        const p = w.breachProg;
        w.x = lerp(w.breachStartX, w.breachEndX, p);
        w.y = lerp(w.breachStartY, w.breachEndY, p);
        const arcH = Math.sin(p * Math.PI) * 116;

        // 空中鲸身不断甩落发光蓝眼泪水珠幕
        if (Math.random() < dt * 36) {
          this._spawnBreachGlowDrops(w.x + (Math.random() - 0.5) * 28, w.y - arcH * 0.78, 2, 34);
        }

        if (p >= 1.0) {
          // 重击落水：双层荧光巨浪 + 点亮全西岸蓝眼泪 + 颠起海上纸船 + 岸边冲上蓝眼泪贝珠！
          this.whaleBreaches++;
          if (sim.audio && sim.audio.playWhaleBreachSplash) {
            sim.audio.playWhaleBreachSplash(w.x);
          }
          this.spawnOceanRing(w.x, w.y + 4, 142, 1.85, true);
          this.spawnOceanRing(w.x, w.y + 4, 92, 1.45, true);
          this._spawnBreachGlowDrops(w.x, w.y - 4, 34, 118);

          for (let k = 0; k < 14; k++) {
            sim.splashes.push({
              x: w.x + (Math.random() - 0.5) * 34,
              y: w.y + 2,
              vx: (Math.random() - 0.5) * 98,
              vy: -(48 + Math.random() * 64),
              life: 0.62,
              maxLife: 0.62,
              hot: false,
            });
          }

          if (this.seasonal) {
            this.seasonal.blueTearsExcite = 1.4;
            if (this.seasonal.onBaySplash) {
              this.seasonal.onBaySplash(w.x, w.y + 4);
              this.seasonal.onBaySplash(clamp(w.x + 120, 160, 560), w.y + 10);
            }
            if (this.seasonal.onWhaleWave) {
              this.seasonal.onWhaleWave(w.x, w.y);
            }
          }

          // 巨浪将 2 颗莹蓝微光的蓝眼泪荧光贝珠冲上西岸湿沙滩！
          if (this.backdrop) {
            const tideShift = -sim.tideOffset * 1.95;
            for (let k = 0; k < 2; k++) {
              if (this.shorePearls.length >= 5) break;
              const py = lerp(seaY + 34, this.h - 38, Math.random());
              const px = this.backdrop.getShorelineX(py) + tideShift + 4 + Math.random() * 12;
              this.shorePearls.push({
                x: px,
                y: py,
                life: 38.0,
                maxLife: 38.0,
                phase: Math.random() * Math.PI * 2,
              });
            }
          }

          if (this.village) {
            this.village.addProsperity(1.0, w.x, w.y - 36, 'sparkle');
          }

          w.phase = 'submerge';
          w.timer = 0;
          w.rise = 0;
          w.flukeLift = 0;
        }
        return;
      }

      if (w.phase === 'approach') {
        w.rise = clamp(w.timer / 2.4, 0, 0.25);
        if (w.timer >= 2.4) {
          // 仲夏蓝眼泪星夜高概率直接转入「破水跃鲸」奇观！
          if (this.isBlueTearsActive() && Math.random() < 0.78) {
            this.triggerBlueTearsBreach(w);
          } else {
            w.phase = 'surface';
            w.timer = 0;
            this.spawnOceanRing(w.x, w.y + 4, 48, 1.3);
          }
        }
      } else if (w.phase === 'surface') {
        const p = clamp(w.timer / 2.2, 0, 1);
        w.rise = lerp(0.25, 1.0, smoothstep(0, 1, p));
        if (w.timer >= 2.2) {
          w.phase = 'spout';
          w.timer = 0;
          w.spoutTriggered = false;
        }
      } else if (w.phase === 'spout') {
        w.rise = 1.0 - Math.sin(clamp(w.timer / 3.4, 0, 1) * Math.PI) * 0.08;
        if (!w.spoutTriggered && w.timer >= 0.35) {
          w.spoutTriggered = true;
          this._triggerWhaleSpout(w);
          this.spawnOceanRing(w.x + w.dir * 18, w.y + 6, 56, 1.4);
        }
        if (w.timer >= 3.4) {
          w.phase = 'dive';
          w.timer = 0;
        }
      } else if (w.phase === 'dive') {
        const p = clamp(w.timer / 3.2, 0, 1);
        // 前半段躯干弧形扎入深海，后半段标志性双叉尾鳍高高翘起再轻柔滑入水面！
        w.rise = clamp(1.0 - smoothstep(0.0, 0.65, p), 0, 1);
        w.flukeLift = Math.sin(smoothstep(0.22, 1.0, p) * Math.PI);
        if (p > 0.72 && p - dt / 3.2 <= 0.72) {
          // 尾鳍落水激起弧形水花与大波纹
          const tailX = w.x - w.dir * 34;
          this.spawnOceanRing(tailX, w.y + 4, 62, 1.5);
          for (let k = 0; k < 8; k++) {
            sim.splashes.push({
              x: tailX + (Math.random() - 0.5) * 18,
              y: w.y + 2,
              vx: (Math.random() - 0.5) * 58,
              vy: -(32 + Math.random() * 44),
              life: 0.48,
              maxLife: 0.48,
              hot: false,
            });
          }
          if (this.seasonal && this.seasonal.onBaySplash) {
            this.seasonal.onBaySplash(tailX, w.y + 4);
          }
        }
        if (w.timer >= 3.2) {
          w.phase = 'submerge';
          w.timer = 0;
          w.rise = 0;
          w.flukeLift = 0;
        }
      } else {
        // 'submerge' 深海滑行淡出
        if (w.timer >= 1.8) {
          this.whale = null;
          this.whaleCooldown = 22 + Math.random() * 14;
        }
      }
    }

    updateDolphins(dt) {
      const sim = this.sim;
      const seaY = sim.getSeaY();

      // 调度：顺风时商船旁伴游海豚群，或晴好天气自然跃出西海湾
      if (this.dolphins.length === 0) {
        const ship = this.ecology && this.ecology.ship;
        const shipSailing = ship && (ship.state === 'approach' || ship.state === 'depart') && ship.x > 40 && ship.x < 420;
        const rate = shipSailing && sim.wind > 10 ? 2.4 : (sim.rainAudioLevel < 0.35 ? 1.0 : 0.25);
        this.dolphinCooldown -= dt * rate;

        if (this.dolphinCooldown <= 0) {
          this.dolphinCooldown = 16 + Math.random() * 12;
          if (shipSailing) {
            const dir = ship.state === 'depart' ? -1 : 1;
            this.spawnDolphinPod(clamp(ship.x + dir * 22, 60, 380), seaY + 34 + Math.random() * 34, dir, 2 + (Math.random() < 0.45 ? 1 : 0));
          } else {
            const dir = sim.wind >= -20 ? 1 : -1;
            const startX = dir > 0 ? 75 + Math.random() * 110 : 380 + Math.random() * 75;
            this.spawnDolphinPod(startX, seaY + 28 + Math.random() * 68, dir, 2);
          }
        }
      }

      for (let i = this.dolphins.length - 1; i >= 0; i--) {
        const d = this.dolphins[i];
        d.baseY = clamp(d.baseY, seaY + 18, this.h - 36);
        d.x += d.vx * dt;

        // 判断与海岸线的安全距离，避免海豚跳上沙滩！
        const shoreX = this.backdrop ? this.backdrop.getShorelineX(d.baseY) - sim.tideOffset * 1.95 - 52 : 510;
        if ((d.dir > 0 && d.x > shoreX) || (d.dir < 0 && d.x < 18)) {
          this.dolphins.splice(i, 1);
          continue;
        }

        d.jumpTimer -= dt;
        if (d.jumpTimer <= 0) {
          const elapsed = -d.jumpTimer;
          const prog = elapsed / d.jumpDur;

          if (!d.inAir && prog >= 0 && prog < 1) {
            d.inAir = true;
            this.spawnOceanRing(d.x, d.baseY, 26, 0.85);
            for (let k = 0; k < 4; k++) {
              sim.splashes.push({
                x: d.x + (Math.random() - 0.5) * 8,
                y: d.baseY,
                vx: (Math.random() - 0.5) * 38,
                vy: -(28 + Math.random() * 32),
                life: 0.34,
                maxLife: 0.34,
                hot: false,
              });
            }
            if (this.seasonal && this.seasonal.onBaySplash) {
              this.seasonal.onBaySplash(d.x, d.baseY);
            }
          }

          if (prog < 1.0) {
            const arc = Math.sin(prog * Math.PI);
            const deriv = Math.cos(prog * Math.PI) * Math.PI * d.jumpHeight / d.jumpDur;
            d.y = d.baseY - arc * d.jumpHeight;
            d.pitch = clamp(Math.atan2(-deriv, Math.abs(d.vx)), -0.68, 0.68);
          } else {
            // 优雅入水！
            d.inAir = false;
            d.y = d.baseY + 6;
            this.spawnOceanRing(d.x, d.baseY, 30, 0.95);
            for (let k = 0; k < 5; k++) {
              sim.splashes.push({
                x: d.x + (Math.random() - 0.5) * 10,
                y: d.baseY,
                vx: (Math.random() - 0.5) * 44,
                vy: -(24 + Math.random() * 28),
                life: 0.36,
                maxLife: 0.36,
                hot: false,
              });
            }
            if (this.seasonal && this.seasonal.onBaySplash) {
              this.seasonal.onBaySplash(d.x, d.baseY);
            }
            d.leapsLeft--;
            if (d.leapsLeft <= 0) {
              this.dolphins.splice(i, 1);
            } else {
              d.jumpTimer = 0.72 + Math.random() * 0.45;
            }
          }
        } else {
          d.y = d.baseY + 8;
        }
      }
    }

    updateEffects(dt) {
      const sim = this.sim;
      for (let i = this.spoutDroplets.length - 1; i >= 0; i--) {
        const sp = this.spoutDroplets[i];
        sp.life -= dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 175 * dt;
        if (sp.life <= 0) this.spoutDroplets.splice(i, 1);
      }
      for (let i = this.oceanRings.length - 1; i >= 0; i--) {
        const rg = this.oceanRings[i];
        rg.life -= dt;
        if (rg.life <= 0) {
          this.oceanRings.splice(i, 1);
          continue;
        }
        const prog = 1 - rg.life / rg.maxLife;
        rg.r = lerp(6, rg.maxR, 1 - Math.pow(1 - prog, 2.2));
      }
      for (let i = this.breachGlowDrops.length - 1; i >= 0; i--) {
        const gd = this.breachGlowDrops[i];
        gd.life -= dt;
        if (gd.life <= 0) {
          this.breachGlowDrops.splice(i, 1);
          continue;
        }
        gd.x += gd.vx * dt;
        gd.y += gd.vy * dt;
        gd.vy += 155 * dt;
      }
      for (let i = this.shorePearls.length - 1; i >= 0; i--) {
        this.shorePearls[i].life -= dt * (sim.nightFactor < 0.25 ? 4.0 : 1.0);
        if (this.shorePearls[i].life <= 0) {
          this.shorePearls.splice(i, 1);
        }
      }
    }

    // ==================== 清透吉卜力水彩绘制 ====================

    render(ctx) {
      const nf = this.sim.nightFactor;

      // 0) v1.9.3 山雨前奏海面碎白浪花（厚湿云逼近或大风起势时，海面提前涌起躁动碎浪尖）
      const preludeSea = clamp(
        Math.max(this.sim.stormPrelude || 0, smoothstep(85, 175, Math.abs(this.sim.wind))),
        0,
        1
      );
      if (preludeSea > 0.18) {
        const seaY = this.sim.getSeaY();
        const tNow = this.sim.time;
        const wDir = this.sim.wind >= 0 ? 1 : -1;
        const capAlpha = smoothstep(0.18, 0.72, preludeSea) * (nf > 0.45 ? 0.34 : 0.48);
        ctx.save();
        ctx.lineCap = 'round';
        for (let k = 0; k < 14; k++) {
          const frac = (k + 0.5) / 14;
          const cy = lerp(seaY + 12, this.h - 20, frac);
          const speed = (22 + (k % 3) * 11) * wDir;
          const cx = (((hash1(k * 17.3) * 480 + tNow * speed) % 480) + 480) % 480 + 35;
          const lifeWave = Math.sin(tNow * (2.6 + (k % 4) * 0.5) + k * 2.1) * 0.5 + 0.5;
          const a = capAlpha * lifeWave;
          if (a < 0.05) continue;
          const len = (10 + frac * 16) * (0.65 + 0.55 * lifeWave);
          ctx.strokeStyle = nf > 0.45
            ? `rgba(202, 232, 255, ${a.toFixed(3)})`
            : `rgba(250, 255, 254, ${a.toFixed(3)})`;
          ctx.lineWidth = 1.2 + frac * 1.4;
          ctx.beginPath();
          ctx.moveTo(cx - len * 0.5, cy + 1.2);
          ctx.quadraticCurveTo(cx, cy - 2.4 * lifeWave, cx + len * 0.5, cy + 1.2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 1) 鲸豚激起的海面扩散大波纹
      if (this.oceanRings.length > 0) {
        ctx.save();
        for (let i = 0; i < this.oceanRings.length; i++) {
          const rg = this.oceanRings[i];
          const a = clamp(rg.life / rg.maxLife, 0, 1) * 0.62;
          ctx.strokeStyle = nf > 0.45
            ? `rgba(186, 228, 255, ${a.toFixed(3)})`
            : `rgba(248, 255, 254, ${a.toFixed(3)})`;
          ctx.lineWidth = 1.4 + a * 0.9;
          ctx.beginPath();
          ctx.ellipse(rg.x, rg.y, rg.r, rg.r * 0.28, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 2) 水彩座头鲸
      if (this.whale) {
        this.drawWhale(ctx, this.whale);
      }

      // 3) 跃水小海豚群
      for (let i = 0; i < this.dolphins.length; i++) {
        this.drawDolphin(ctx, this.dolphins[i]);
      }

      // 4) 座头鲸喷出的弧形水雾水珠
      if (this.spoutDroplets.length > 0) {
        ctx.save();
        for (let i = 0; i < this.spoutDroplets.length; i++) {
          const sp = this.spoutDroplets[i];
          const a = clamp(sp.life / sp.maxLife, 0, 1) * 0.88;
          ctx.fillStyle = nf > 0.45
            ? `rgba(210, 238, 255, ${a.toFixed(3)})`
            : `rgba(252, 255, 255, ${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    /** 绘制仲夏蓝眼泪跃鲸破水腾空体态（多段弯弓水墨鲸躯 + 莹蓝发光腹纹 + 月牙双叉尾鳍） */
    drawBreachingWhale(ctx, w) {
      const p = w.breachProg || 0;
      const segs = 10;
      const pts = [];
      for (let i = 0; i < segs; i++) {
        const sp = clamp(p - i * 0.034, 0, 1);
        const px = lerp(w.breachStartX, w.breachEndX, sp);
        const py = lerp(w.breachStartY, w.breachEndY, sp) - Math.sin(sp * Math.PI) * 116;
        const above = Math.sin(sp * Math.PI) > 0.025;
        const rad = i === 0 ? 10.5 : i < 4 ? 19.5 - i * 1.5 : Math.max(3.2, 16.5 - i * 1.65);
        pts.push({ x: px, y: py, r: rad, above });
      }

      ctx.save();
      // 水面柔和投影
      ctx.fillStyle = 'rgba(18, 52, 86, 0.30)';
      ctx.beginPath();
      ctx.ellipse(w.x, w.y + 4, 48, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      // 从尾至头叠绘柔和流畅的弯弓鲸身
      for (let i = segs - 1; i >= 0; i--) {
        const pt = pts[i];
        if (!pt.above) continue;
        // 靛蓝水墨背部
        ctx.fillStyle = i < 3 ? 'rgba(34, 62, 98, 0.96)' : 'rgba(42, 78, 118, 0.92)';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();

        // 迎月清蓝脊背高光
        ctx.fillStyle = 'rgba(164, 224, 255, 0.36)';
        ctx.beginPath();
        ctx.arc(pt.x - w.dir * pt.r * 0.14, pt.y - pt.r * 0.34, pt.r * 0.48, 0, Math.PI * 2);
        ctx.fill();

        // 腹部发光青蓝斑纹
        ctx.fillStyle = 'rgba(128, 246, 255, 0.62)';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y + pt.r * 0.32, pt.r * 0.44, 0, Math.PI * 2);
        ctx.fill();
      }

      // 优雅展开的长胸鳍（座头鲸标志特征）
      const finBase = pts[3];
      if (finBase && finBase.above) {
        const finAng = Math.atan2(pts[2].y - pts[4].y, pts[2].x - pts[4].x);
        ctx.save();
        ctx.translate(finBase.x, finBase.y + 4);
        ctx.rotate(finAng + w.dir * 0.65);
        ctx.fillStyle = '#3b6896';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(-w.dir * 10, 16, -w.dir * 26, 22);
        ctx.quadraticCurveTo(-w.dir * 12, 8, -w.dir * 4, -2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(182, 244, 255, 0.68)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
      }

      // 月牙形双叉尾鳍
      const tail = pts[segs - 1];
      const prev = pts[segs - 2];
      if (tail && tail.above && prev) {
        const ang = Math.atan2(tail.y - prev.y, tail.x - prev.x);
        ctx.save();
        ctx.translate(tail.x, tail.y);
        ctx.rotate(ang);
        ctx.fillStyle = '#315984';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(10, -17, 20, -20);
        ctx.quadraticCurveTo(9, 0, 20, 20);
        ctx.quadraticCurveTo(10, 17, 0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(188, 246, 255, 0.72)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    }

    /** v1.8.3 Layer 5 夜幕滤镜之后：渲染蓝眼泪跃鲸莹蓝光晕、空中荧光水幕、发光巨浪环与岸边荧光贝珠！ */
    renderNightGlow(ctx) {
      const t = this.sim.time;
      const w = this.whale;
      const hasBreach = w && (w.phase === 'breach_prep' || w.phase === 'breach');
      const hasGlowRings = this.oceanRings.some((r) => r.glow);
      const hasJellies = this.jellyVis > 0.04 || this.jellySpecks.length > 0;
      if (!hasBreach && !hasGlowRings && this.breachGlowDrops.length === 0 && this.shorePearls.length === 0 && !hasJellies) {
        return;
      }

      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      // 1) 跃鲸水下荧光潜影 & 腾空莹蓝轮廓柔光
      if (hasBreach) {
        if (w.phase === 'breach_prep') {
          const pulse = 0.65 + 0.35 * Math.sin(t * 5.2);
          ctx.save();
          ctx.translate(w.x, w.y + 4);
          ctx.scale(68, 20);
          const g = ctx.createRadialGradient(0, 0, 0.08, 0, 0, 1);
          g.addColorStop(0, `rgba(128, 248, 255, ${(0.48 * pulse).toFixed(3)})`);
          g.addColorStop(0.55, `rgba(56, 198, 255, ${(0.24 * pulse).toFixed(3)})`);
          g.addColorStop(1, 'rgba(32, 130, 240, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(0, 0, 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (w.phase === 'breach') {
          const p = w.breachProg || 0;
          const arcH = Math.sin(p * Math.PI) * 116;
          const gx = w.x;
          const gy = w.y - arcH * 0.85;
          const rad = 64 + Math.sin(p * Math.PI) * 24;
          const g = ctx.createRadialGradient(gx, gy, 4, gx, gy, rad);
          g.addColorStop(0, 'rgba(182, 252, 255, 0.42)');
          g.addColorStop(0.48, 'rgba(72, 224, 255, 0.22)');
          g.addColorStop(1, 'rgba(40, 156, 255, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(gx, gy, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 2) 发光青蓝落水巨浪环
      for (let i = 0; i < this.oceanRings.length; i++) {
        const rg = this.oceanRings[i];
        if (!rg.glow) continue;
        const a = clamp(rg.life / rg.maxLife, 0, 1) * 0.85;
        ctx.strokeStyle = `rgba(116, 244, 255, ${a.toFixed(3)})`;
        ctx.lineWidth = 2.4 + a * 2.2;
        ctx.beginPath();
        ctx.ellipse(rg.x, rg.y, rg.r, rg.r * 0.29, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 3) 空中甩落的发光蓝眼泪水珠星幕
      for (let i = 0; i < this.breachGlowDrops.length; i++) {
        const gd = this.breachGlowDrops[i];
        const a = clamp(gd.life / gd.maxLife, 0, 1) * 0.92;
        const rg = ctx.createRadialGradient(gd.x, gd.y, 0.3, gd.x, gd.y, gd.r * 3.0);
        rg.addColorStop(0, `rgba(232, 255, 255, ${a.toFixed(3)})`);
        rg.addColorStop(0.45, `hsla(${gd.hue}, 96%, 68%, ${(a * 0.58).toFixed(3)})`);
        rg.addColorStop(1, 'rgba(42, 168, 255, 0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(gd.x, gd.y, gd.r * 3.0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4) 跃鲸巨浪冲上岸边的可拾取蓝眼泪荧光贝珠
      for (let i = 0; i < this.shorePearls.length; i++) {
        const pr = this.shorePearls[i];
        const env = clamp(pr.life / 4.0, 0, 1);
        const pulse = 0.72 + 0.28 * Math.sin(t * 4.2 + pr.phase);
        const gr = 13 * pulse;
        const g = ctx.createRadialGradient(pr.x, pr.y, 0.8, pr.x, pr.y, gr);
        g.addColorStop(0, `rgba(236, 255, 255, ${(0.95 * env).toFixed(3)})`);
        g.addColorStop(0.42, `rgba(82, 234, 255, ${(0.65 * env).toFixed(3)})`);
        g.addColorStop(1, 'rgba(42, 156, 255, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, gr, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(245, 255, 255, ${(0.95 * env).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5) v1.9.3 星夜涨潮月亮水母群（半透明冰青/淡薰衣草伞体 + 摇曳飘带触手 + 呼吸微光晕）
      if (this.jellyVis > 0.04) {
        const highTideBoost = smoothstep(2.5, -6.5, this.sim.tideOffset);
        for (let i = 0; i < this.jellyfish.length; i++) {
          const jf = this.jellyfish[i];
          const groupA = jf.highTideOnly ? highTideBoost : 1.0;
          const vis = this.jellyVis * groupA;
          if (vis < 0.04) continue;

          const contract = Math.sin(jf.pulsePhase);
          const rx = jf.r * (1.0 - contract * 0.14);
          const ry = jf.r * (0.64 + contract * 0.14);
          const boost = 1 + jf.flash * 0.85;
          const isLav = jf.hueTint === 'lavender';
          const coreRgb = isLav ? '234, 212, 255' : '198, 252, 255';
          const rimRgb = isLav ? '176, 146, 252' : '86, 224, 255';

          ctx.save();
          ctx.translate(jf.x, jf.y);

          // 柔润外发光微晕（单位圆等比缩放渐变，四面归零）
          ctx.save();
          ctx.scale(rx * 2.5 * boost, ry * 2.8 * boost);
          const g = ctx.createRadialGradient(0, -0.1, 0.08, 0, 0, 1);
          g.addColorStop(0.0, `rgba(${coreRgb}, ${(vis * 0.44 * boost).toFixed(3)})`);
          g.addColorStop(0.55, `rgba(${rimRgb}, ${(vis * 0.22 * boost).toFixed(3)})`);
          g.addColorStop(1.0, `rgba(${rimRgb}, 0)`);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(0, 0, 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // 4 根如水中丝带般摇曳的透明口腕触须
          ctx.strokeStyle = `rgba(${coreRgb}, ${(vis * 0.56).toFixed(3)})`;
          ctx.lineWidth = 0.95;
          ctx.lineCap = 'round';
          for (let k = -1.5; k <= 1.5; k += 1) {
            const ox = k * (rx * 0.34);
            const sway1 = Math.sin(t * 2.8 + jf.pulsePhase + k) * 3.4;
            const sway2 = Math.cos(t * 2.4 + jf.pulsePhase + k * 1.4) * 4.5;
            ctx.beginPath();
            ctx.moveTo(ox, 0.5);
            ctx.quadraticCurveTo(ox + sway1, ry * 1.4, ox + sway2, ry * 2.6);
            ctx.stroke();
          }

          // 半透明月亮水母伞冠（弧顶 + 柔光裙边 + 四叶马蹄内纹）
          ctx.fillStyle = `rgba(${rimRgb}, ${(vis * 0.46 * boost).toFixed(3)})`;
          ctx.strokeStyle = `rgba(${coreRgb}, ${(vis * 0.85).toFixed(3)})`;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.ellipse(0, 0, rx, ry, 0, Math.PI, 0);
          ctx.quadraticCurveTo(0, ry * 0.28, -rx, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = `rgba(255, 252, 255, ${(vis * 0.72).toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(0, -ry * 0.38, rx * 0.40, ry * 0.22, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.restore();
        }
      }

      // 6) 水母游动与划风推散逸出的微光星屑
      for (let i = 0; i < this.jellySpecks.length; i++) {
        const sp = this.jellySpecks[i];
        const a = clamp(sp.life / sp.maxLife, 0, 1) * 0.86;
        ctx.fillStyle = sp.lavender
          ? `rgba(222, 198, 255, ${a.toFixed(3)})`
          : `rgba(164, 246, 255, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    /** 绘制优雅手绘水彩座头鲸（水下蓝影 + 拱背脊线 + 胸鳍 + 标志性双叉尾鳍下潜 / 仲夏蓝眼泪跃水） */
    drawWhale(ctx, w) {
      if (w.phase === 'breach') {
        this.drawBreachingWhale(ctx, w);
        return;
      }
      const t = this.sim.time;
      const nf = this.sim.nightFactor;

      ctx.save();
      ctx.translate(w.x, w.y);
      ctx.scale(w.dir, 1);

      // A) 水下柔和深蓝鲸影（无论刚浮现还是即将潜回深海都透出水彩通透感）
      const shadowA = w.phase === 'submerge'
        ? clamp(1 - w.timer / 1.8, 0, 1) * 0.34
        : w.phase === 'approach'
        ? clamp(w.timer / 2.4, 0, 1) * 0.34
        : 0.34;
      ctx.save();
      ctx.translate(0, 6);
      ctx.scale(64, 17);
      const sg = ctx.createRadialGradient(0, 0, 0.08, 0, 0, 1);
      sg.addColorStop(0, `rgba(18, 48, 76, ${shadowA.toFixed(3)})`);
      sg.addColorStop(0.62, `rgba(22, 62, 92, ${(shadowA * 0.45).toFixed(3)})`);
      sg.addColorStop(1, 'rgba(22, 62, 92, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // B) 严格以水线 y=4 为界裁剪上半身，呈现真实“半身破水而出”的立体感！
      ctx.save();
      ctx.beginPath();
      ctx.rect(-85, -80, 170, 84);
      ctx.clip();

      // 1) 座头鲸拱起的浑厚鲸背与头部
      if (w.rise > 0.04) {
        const yOff = lerp(26, 0, w.rise);
        const bodyGrad = ctx.createLinearGradient(-44, -22 + yOff, 46, 12 + yOff);
        bodyGrad.addColorStop(0, nf > 0.45 ? '#365578' : '#4a7294');
        bodyGrad.addColorStop(0.55, nf > 0.45 ? '#2b4768' : '#3a5d7c');
        bodyGrad.addColorStop(1, nf > 0.45 ? '#203752' : '#2d4964');

        ctx.save();
        ctx.translate(0, yOff);
        ctx.fillStyle = bodyGrad;
        ctx.beginPath();
        ctx.moveTo(-48, 8);
        ctx.bezierCurveTo(-36, -18, 12, -26, 46, -6);
        ctx.quadraticCurveTo(56, 0, 50, 9);
        ctx.lineTo(-48, 9);
        ctx.closePath();
        ctx.fill();

        // 迎光脊背淡天青水彩高光
        ctx.fillStyle = nf > 0.45 ? 'rgba(176, 210, 245, 0.24)' : 'rgba(218, 242, 250, 0.34)';
        ctx.beginPath();
        ctx.ellipse(4, -12, 28, 5.2, -0.08, 0, Math.PI * 2);
        ctx.fill();

        // 小背鳍瘤
        ctx.fillStyle = nf > 0.45 ? '#2d4a6a' : '#3d6180';
        ctx.beginPath();
        ctx.moveTo(-22, -11);
        ctx.quadraticCurveTo(-28, -19, -33, -12);
        ctx.closePath();
        ctx.fill();

        // 温暖奶油白下颌褶皱与笑弧小眼
        ctx.fillStyle = nf > 0.45 ? 'rgba(206, 222, 238, 0.72)' : 'rgba(246, 242, 228, 0.82)';
        ctx.beginPath();
        ctx.moveTo(16, 6);
        ctx.quadraticCurveTo(36, 1, 51, 5);
        ctx.lineTo(48, 10);
        ctx.lineTo(14, 10);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#1b2c3e';
        ctx.beginPath();
        ctx.arc(38, -2.5, 1.4, 0, Math.PI * 2);
        ctx.fill();

        // 纤细暖灰墨线脊轮廓
        ctx.strokeStyle = 'rgba(34, 52, 72, 0.48)';
        ctx.lineWidth = 1.05;
        ctx.beginPath();
        ctx.moveTo(-46, 7);
        ctx.bezierCurveTo(-36, -18, 12, -26, 46, -6);
        ctx.stroke();
        ctx.restore();
      }

      // 2) 下潜时优雅高举的座头鲸双叉大尾鳍（白边水彩质感！）
      if (w.flukeLift > 0.03) {
        const lift = w.flukeLift;
        const tailX = -32;
        const tailY = lerp(24, -26, lift);
        const tilt = lerp(-0.35, 0.28, lift) + Math.sin(t * 3.0) * 0.04;

        ctx.save();
        ctx.translate(tailX, tailY);
        ctx.rotate(tilt);

        // 尾柄
        ctx.fillStyle = nf > 0.45 ? '#2c4868' : '#3a5d7c';
        ctx.beginPath();
        ctx.moveTo(-4, 24);
        ctx.quadraticCurveTo(-2, 10, 0, 0);
        ctx.quadraticCurveTo(5, 10, 8, 24);
        ctx.closePath();
        ctx.fill();

        // 左右优美双叉尾叶
        const flukeGrad = ctx.createLinearGradient(-22, -14, 22, 6);
        flukeGrad.addColorStop(0, nf > 0.45 ? '#3b5d82' : '#4a7396');
        flukeGrad.addColorStop(1, nf > 0.45 ? '#243c58' : '#2e4c68');
        ctx.fillStyle = flukeGrad;
        ctx.beginPath();
        ctx.moveTo(0, 2);
        ctx.bezierCurveTo(-12, -4, -20, -14, -26, -12);
        ctx.quadraticCurveTo(-16, 4, -3, 6);
        ctx.lineTo(0, 2);
        ctx.lineTo(3, 6);
        ctx.quadraticCurveTo(16, 4, 26, -12);
        ctx.bezierCurveTo(20, -14, 12, -4, 0, 2);
        ctx.closePath();
        ctx.fill();

        // 标志性座头鲸尾翼奶油白腹缘斑纹
        ctx.strokeStyle = nf > 0.45 ? 'rgba(210, 230, 250, 0.72)' : 'rgba(248, 252, 254, 0.85)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-21, -8);
        ctx.quadraticCurveTo(-10, 2, -2, 3);
        ctx.moveTo(21, -8);
        ctx.quadraticCurveTo(10, 2, 2, 3);
        ctx.stroke();

        ctx.restore();
      }
      ctx.restore(); // 结束水线裁剪

      // C) 破水处柔和细白浪花项圈
      const foamVis = Math.max(w.rise, w.flukeLift * 0.85);
      if (foamVis > 0.08) {
        ctx.strokeStyle = nf > 0.45
          ? `rgba(210, 236, 255, ${(foamVis * 0.65).toFixed(3)})`
          : `rgba(252, 255, 254, ${(foamVis * 0.78).toFixed(3)})`;
        ctx.lineWidth = 2.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-48 * foamVis, 4);
        ctx.quadraticCurveTo(0, 7.5 + Math.sin(t * 4.2) * 1.0, 50 * foamVis, 4);
        ctx.stroke();
      }

      ctx.restore();
    }

    /** 绘制清透水彩跃水小海豚 */
    drawDolphin(ctx, d) {
      if (!d.inAir) {
        // 水下微弱蓝灰游影
        ctx.save();
        ctx.fillStyle = 'rgba(22, 62, 88, 0.22)';
        ctx.beginPath();
        ctx.ellipse(d.x, d.baseY + 2, 14 * d.scale, 4 * d.scale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
      }

      const nf = this.sim.nightFactor;
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.scale(d.dir * d.scale, d.scale);
      ctx.rotate(d.pitch);

      // 流线弯弓海豚身躯（天青蓝灰背 + 象牙白肚皮）
      const bg = ctx.createLinearGradient(-15, -6, 16, 6);
      bg.addColorStop(0, nf > 0.45 ? '#4c7ba0' : '#5e96b8');
      bg.addColorStop(1, nf > 0.45 ? '#355c7c' : '#427294');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(-16, 2);
      ctx.quadraticCurveTo(-4, -9, 13, -2);
      ctx.quadraticCurveTo(18, 0, 15, 3); // 优雅吻部
      ctx.quadraticCurveTo(2, 4.5, -16, 2);
      ctx.closePath();
      ctx.fill();

      // 奶油白小腹弧
      ctx.fillStyle = nf > 0.45 ? 'rgba(218, 234, 250, 0.85)' : 'rgba(252, 252, 246, 0.90)';
      ctx.beginPath();
      ctx.moveTo(-6, 2.2);
      ctx.quadraticCurveTo(4, 1.0, 12, 1.5);
      ctx.quadraticCurveTo(3, 4.4, -6, 2.2);
      ctx.closePath();
      ctx.fill();

      // 小镰刀背鳍 + 尾叉
      ctx.fillStyle = nf > 0.45 ? '#3f688a' : '#4e83a6';
      ctx.beginPath();
      ctx.moveTo(-2, -5.5);
      ctx.quadraticCurveTo(-6, -11.5, -9, -4.5);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(-15, 2);
      ctx.lineTo(-21, -2.8);
      ctx.lineTo(-18.5, 2.2);
      ctx.lineTo(-21.5, 6.2);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.WesternOcean = WesternOcean;
})(window);
