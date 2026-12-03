// finaleAndLandmarks.js — v1.3 地标微互动系统 & 星夜孔明灯终局庆典（纯手绘水彩微特效 / 声波涟漪 / 飞鸽跃鱼 / 可划风引导的星夜灯河）
(function (global) {
  'use strict';

  const Art = global.WeatherValley.ArtKit;
  const { clamp, lerp, smoothstep } = Art;

  class ValleyFinaleAndLandmarks {
    constructor(sim, village, ecology, alpine, eastern, wonders) {
      this.sim = sim;
      this.village = village;
      this.ecology = ecology;
      this.alpine = alpine;
      this.eastern = eastern;
      this.wonders = wonders;
      this.journal = null;
      this.w = sim.w;
      this.h = sim.h;

      // 1) 地标微互动状态与特效容器
      this.cooldowns = {};
      this.pulses = [];       // 金色声波 / 灯塔光环 / 玛尼风铃光尘圈
      this.doves = [];        // 农舍与钟楼惊起盘旋的纯白鸽群
      this.leapingFish = [];  // 轻点码头跃出水面的亮银海湾飞鱼
      this.bellExcite = 0;    // 钟楼被敲响时的额外摆幅
      this.pierLanternKick = 0;
      this.landmarkTapCount = 0;

      // 2) 星夜孔明灯终局庆典
      this.lanterns = [];
      this.festivalActive = false;
      this.festivalChimePlayed = false;
      this.launchedCount = 0;
      this._launchTimer = 0.8;
      this._manualWaveRemaining = 0;

      this.reset();
    }

    setJournal(journal) {
      this.journal = journal;
    }

    setSeasonal(seasonal) {
      this.seasonal = seasonal;
    }

    reset() {
      this.cooldowns = {};
      this.pulses = [];
      this.doves = [];
      this.leapingFish = [];
      this.bellExcite = 0;
      this.pierLanternKick = 0;
      this.landmarkTapCount = 0;

      this.lanterns = [];
      this.festivalActive = false;
      this.festivalChimePlayed = false;
      this.launchedCount = 0;
      this._launchTimer = 1.0;
      this._manualWaveRemaining = 0;
    }

    /** 列出当前所有可轻点互动的世界地标及其热区（用于点击与悬停指针反馈） */
    getInteractiveLandmarks() {
      const sim = this.sim;
      const lm = sim.config.landmarks;
      const list = [];

      // 1) 木栈码头与挂灯
      list.push({
        id: 'pier',
        x: lm.pierX - 18,
        y: sim.getBaseSeaY() - 18,
        rx: 68,
        ry: 38,
      });

      // 2) 红瓦农舍
      list.push({
        id: 'cottage',
        x: lm.cottageX,
        y: sim.getGroundY(lm.cottageX) - 24,
        rx: 56,
        ry: 48,
      });

      // 3) 大风车
      list.push({
        id: 'windmill',
        x: lm.windmillX,
        y: sim.getGroundY(lm.windmillX) - 42,
        rx: 46,
        ry: 62,
      });

      // 4) Lv.1 海畔烘焙小屋
      if (this.village && this.village.buildProgress.bakery >= 0.92) {
        list.push({
          id: 'bakery',
          x: lm.bakeryX,
          y: sim.getGroundY(lm.bakeryX) - 22,
          rx: 44,
          ry: 40,
        });
      }

      // 5) Lv.2 红白海岸灯塔
      if (this.village && this.village.buildProgress.lighthouse >= 0.92) {
        list.push({
          id: 'lighthouse',
          x: lm.lighthouseX,
          y: sim.getGroundY(lm.lighthouseX) - 56,
          rx: 34,
          ry: 68,
        });
      }

      // 6) Lv.3 山坡钟楼
      if (this.village && this.village.buildProgress.bellTower >= 0.92) {
        list.push({
          id: 'bellTower',
          x: lm.bellTowerX,
          y: sim.getGroundY(lm.bellTowerX) - 58,
          rx: 36,
          ry: 70,
        });
      }

      // 7) 东侧叠瀑水车木坊
      if (this.wonders) {
        list.push({
          id: 'watermill',
          x: this.wonders.millX + 12,
          y: this.wonders.millY - 14,
          rx: 54,
          ry: 44,
        });
      }

      // 8) 高山垭口玛尼石堆风幡
      list.push({
        id: 'cairn',
        x: lm.cairnX + 8,
        y: sim.getGroundY(lm.cairnX) - 14,
        rx: 32,
        ry: 32,
      });

      // 9) 雪山石木气象观测小屋
      list.push({
        id: 'alpineHut',
        x: lm.alpineHutX,
        y: sim.getGroundY(lm.alpineHutX) - 20,
        rx: 44,
        ry: 44,
      });

      return list;
    }

    /** 检测世界坐标 (wx, wy) 是否命中可互动地标或林间小动物 */
    hitTestLandmark(wx, wy) {
      const list = this.getInteractiveLandmarks();
      for (let i = 0; i < list.length; i++) {
        const it = list[i];
        const dx = (wx - it.x) / it.rx;
        const dy = (wy - it.y) / it.ry;
        if (dx * dx + dy * dy <= 1.0) {
          return it;
        }
      }

      // 顺手支持轻点林间梅花鹿与草坡小白羊！
      if (this.eastern && this.eastern.deer) {
        for (let i = 0; i < this.eastern.deer.length; i++) {
          const d = this.eastern.deer[i];
          const dy = this.sim.getGroundY(d.x) + d.depthOffset - 12;
          if (Math.hypot(wx - d.x, wy - dy) < 28) {
            return { id: 'deer', target: d, x: d.x, y: dy };
          }
        }
      }
      if (this.village && this.village.sheep) {
        for (let i = 0; i < this.village.sheep.length; i++) {
          const s = this.village.sheep[i];
          const sy = this.sim.getGroundY(s.x) + s.depthY - 8;
          if (Math.hypot(wx - s.x, wy - sy) < 24) {
            return { id: 'sheep', target: s, x: s.x, y: sy };
          }
        }
      }
      return null;
    }

    /** 处理玩家的轻点地标微互动，返回 true 表示成功触发互动 */
    handleTap(wx, wy) {
      const hit = this.hitTestLandmark(wx, wy);
      if (!hit) return false;

      const now = this.sim.time;
      const cdKey = hit.id;
      if (this.cooldowns[cdKey] && now < this.cooldowns[cdKey]) {
        return true; // 命中地标但不重复刷音效
      }
      this.cooldowns[cdKey] = now + 0.85;
      this.landmarkTapCount++;

      const sim = this.sim;
      const audio = sim.audio;
      const lm = sim.config.landmarks;
      const clearNight = sim.nightFactor > 0.52 && sim.rainAudioLevel < 0.30;

      if (hit.id === 'cottage') {
        const hy = sim.getGroundY(lm.cottageX) + 10;
        this.spawnPulse(lm.cottageX, hy - 26, '#ffe594', 56, 0.9);
        this.spawnDoves(lm.cottageX - 6, hy - 58, 4);
        if (audio && audio.playDoveFlutter) audio.playDoveFlutter();
        if (this.village) {
          this.village.spawnFloater(lm.cottageX, hy - 48, 'heart');
          // 附近村民开心招手
          for (let i = 0; i < this.village.villagers.length; i++) {
            const v = this.village.villagers[i];
            if (!v.restingIndoors && Math.abs(v.x - lm.cottageX) < 180) {
              v.state = 'cheer';
              v.stateTimer = 1.4;
            }
          }
        }
        // 星夜轻点农舍，升起 2 盏暖橙祈愿孔明灯！
        if (clearNight) {
          this.launchSkyLantern(lm.cottageX - 10, hy - 44);
          this.launchSkyLantern(lm.cottageX + 18, hy - 38);
        }
      } else if (hit.id === 'pier') {
        const py = sim.getSeaY();
        this.pierLanternKick = 1.0;
        this.spawnPulse(lm.pierX - 58, sim.getBaseSeaY() - 26, '#ffe696', 44, 0.85);
        this.spawnLeapingFish(lm.pierX - 115, py);
        this.spawnLeapingFish(lm.pierX - 155, py + 4);
        if (this.seasonal && this.seasonal.onBaySplash) {
          this.seasonal.onBaySplash(lm.pierX - 125, py + 8);
        }
        if (audio && audio.playSplashJump) audio.playSplashJump();
      } else if (hit.id === 'bakery') {
        const by = sim.getGroundY(lm.bakeryX) + 8;
        this.spawnPulse(lm.bakeryX + 8, by - 16, '#ffcf86', 50, 0.9);
        if (this.ecology) {
          this.ecology.bakeryOvenTimer = Math.max(this.ecology.bakeryOvenTimer, 10.0);
        }
        if (this.village) this.village.spawnFloater(lm.bakeryX, by - 46, 'heart');
        if (audio && audio.playWishChime) audio.playWishChime();
      } else if (hit.id === 'windmill') {
        const wy = sim.getGroundY(lm.windmillX) + 10;
        this.spawnPulse(lm.windmillX, wy - 64, '#fff4cf', 62, 0.95);
        // 给风车一阵温柔顺风助力 + 飘出面粉雾
        sim.wind = clamp(sim.wind + 42, -320, 320);
        if (this.ecology) {
          this.ecology.spawnFlourPuff(lm.windmillX, wy - 40, 6);
          this.ecology.millProgress = Math.min(0.98, this.ecology.millProgress + 0.35);
        }
        // 若滑翔翼当前未在空中且天气允许，直接放飞一架传信滑翔翼！
        if (this.eastern && !this.eastern.glider && sim.nightFactor < 0.65 && sim.rainAudioLevel < 0.55) {
          this.eastern.launchGlider();
        } else if (audio && audio.playWindSwipe) {
          audio.playWindSwipe(0.45);
        }
      } else if (hit.id === 'lighthouse') {
        const ly = sim.getGroundY(lm.lighthouseX) + 6;
        this.spawnPulse(lm.lighthouseX, ly - 103, '#fff0a4', 82, 1.15);
        this.spawnPulse(lm.lighthouseX, ly - 103, '#ffd978', 48, 0.8);
        if (audio && audio.playShipHorn) audio.playShipHorn();
        // 若外海暂无商船，缩短冷却招呼商船前来靠港！
        if (this.ecology && !this.ecology.ship) {
          this.ecology.shipCooldown = Math.min(this.ecology.shipCooldown, 1.2);
        }
      } else if (hit.id === 'bellTower') {
        const ty = sim.getGroundY(lm.bellTowerX) + 6;
        this.bellExcite = 1.0;
        this.spawnPulse(lm.bellTowerX, ty - 84, '#ffe892', 94, 1.25);
        this.spawnPulse(lm.bellTowerX, ty - 84, '#fff8d4', 58, 0.95);
        this.spawnDoves(lm.bellTowerX, ty - 102, 5);
        if (audio && audio.playBellToll) audio.playBellToll();
        if (this.village) {
          this.village.spawnFloater(lm.bellTowerX, ty - 110, 'sparkle');
          for (let i = 0; i < this.village.villagers.length; i++) {
            const v = this.village.villagers[i];
            if (!v.restingIndoors) {
              v.state = 'cheer';
              v.stateTimer = 1.8;
              v.wish = { type: 'heart', timer: 2.2, maxTimer: 2.2 };
            }
          }
        }
        // 星夜敲响钟楼：直接放飞一波 6 盏祈愿孔明灯！
        if (clearNight) {
          this._manualWaveRemaining = Math.max(this._manualWaveRemaining, 6);
          this.launchSkyLantern(lm.bellTowerX - 8, ty - 62);
          if (audio && audio.playLanternFestivalChord) audio.playLanternFestivalChord();
        }
      } else if (hit.id === 'watermill' && this.wonders) {
        const wm = this.wonders;
        wm.wheelAngle += 0.75;
        this.spawnPulse(wm.wheelX, wm.wheelY, '#c8f2ff', 52, 0.95);
        for (let k = 0; k < 10; k++) {
          wm.wheelSplashes.push({
            x: wm.wheelX + (Math.random() - 0.5) * 18,
            y: wm.wheelY + 8 + (Math.random() - 0.5) * 8,
            vx: -26 + (Math.random() - 0.5) * 34,
            vy: -32 - Math.random() * 28,
            r: 1.8 + Math.random() * 1.6,
            life: 0.65,
            maxLife: 0.65,
          });
        }
        if (audio && audio.playWatermillChime) audio.playWatermillChime();
      } else if (hit.id === 'cairn') {
        const cy = sim.getGroundY(lm.cairnX) + 6;
        this.spawnPulse(lm.cairnX + 10, cy - 22, '#f5d276', 54, 1.1);
        this.spawnPulse(lm.cairnX + 10, cy - 22, '#92d8e8', 36, 0.85);
        if (this.eastern) {
          this.eastern.spawnAirSparkle(lm.cairnX + 12, cy - 24, 8, '#ffe998');
        }
        if (audio && audio.playCairnChime) audio.playCairnChime();
      } else if (hit.id === 'alpineHut') {
        const hy = sim.getGroundY(lm.alpineHutX) + 10;
        this.spawnPulse(lm.alpineHutX, hy - 26, '#ffe89c', 54, 0.95);
        if (this.eastern) {
          const obs = this.eastern.observer;
          if (obs) {
            obs.state = 'cheer';
            obs.stateTimer = 1.9;
            obs.wish = { type: 'heart', timer: 2.2, maxTimer: 2.2 };
          }
          // 若气球未满 4 个，观测员立刻热情放飞一枚水彩探空气球！
          this.eastern.spawnWeatherBalloon(lm.alpineHutX - 12, hy - 34, false);
          if (clearNight) {
            this.launchSkyLantern(lm.alpineHutX - 18, hy - 30);
          }
        }
      } else if (hit.id === 'deer' && hit.target) {
        const d = hit.target;
        d.state = 'alert';
        d.timer = 1.6;
        if (this.village) this.village.spawnFloater(d.x, sim.getGroundY(d.x) + d.depthOffset - 28, 'heart');
        if (audio && audio.playWishChime) audio.playWishChime();
      } else if (hit.id === 'sheep' && hit.target) {
        const s = hit.target;
        s.state = 'walk';
        s.targetX = clamp(s.x + (Math.random() < 0.5 ? -36 : 36), 1340, 1780);
        s.timer = 2.2;
        if (this.village) this.village.spawnFloater(s.x, sim.getGroundY(s.x) + s.depthY - 22, 'heart');
        if (audio && audio.playWishChime) audio.playWishChime();
      }

      return true;
    }

    /** 供手账庆典按钮调用：立即切入晴朗星夜并盛大放飞满天孔明灯！ */
    triggerLanternCelebration(camera) {
      const sim = this.sim;
      if (!sim.isNight) {
        sim.setNightMode(true, camera ? camera.x : 1380);
      }
      // 轻柔驱散暴雨，让星夜晴朗通透
      for (let i = 0; i < sim.clouds.length; i++) {
        sim.clouds[i].squeezing = false;
        sim.clouds[i].autoPouring = false;
        sim.clouds[i].moisture = Math.min(sim.clouds[i].moisture, 0.58);
      }
      this._manualWaveRemaining = Math.max(this._manualWaveRemaining, 18);
      this.festivalActive = true;
      if (sim.audio && sim.audio.playLanternFestivalChord) {
        sim.audio.playLanternFestivalChord();
      }
      // 立即先升起 4 盏首波孔明灯，给玩家零延迟反馈
      const lm = sim.config.landmarks;
      this.launchSkyLantern(lm.cottageX - 14, sim.getGroundY(lm.cottageX) - 24);
      this.launchSkyLantern(lm.bridgeX + 12, sim.getGroundY(lm.bridgeX) - 18);
      this.launchSkyLantern(lm.windmillX - 18, sim.getGroundY(lm.windmillX) - 26);
      this.launchSkyLantern(lm.alpineHutX - 16, sim.getGroundY(lm.alpineHutX) - 24);
    }

    /** 玩家划空掀风时实时温柔引导空中孔明灯河的飘向！ */
    onWindGust(wx, wy, vx, vy) {
      for (let i = 0; i < this.lanterns.length; i++) {
        const lt = this.lanterns[i];
        const d = Math.hypot(lt.x - wx, lt.y - wy);
        if (d < 320) {
          const w = 1 - d / 320;
          lt.vx += clamp(vx * 0.24 * w, -140, 140);
          lt.vy += clamp(vy * 0.08 * w, -28, 22);
          lt.swayVel += clamp(vx * 0.0022 * w, -2.0, 2.0);
        }
      }
    }

    spawnPulse(x, y, color, maxR = 60, duration = 1.0) {
      if (this.pulses.length > 24) return;
      this.pulses.push({
        x,
        y,
        r: 8,
        maxR,
        color,
        life: duration,
        maxLife: duration,
      });
    }

    spawnDoves(x, y, count = 4) {
      for (let i = 0; i < count; i++) {
        if (this.doves.length > 18) break;
        const dir = i % 2 === 0 ? 1 : -1;
        this.doves.push({
          x: x + (Math.random() - 0.5) * 18,
          y: y + (Math.random() - 0.5) * 10,
          vx: dir * (44 + Math.random() * 48) + this.sim.wind * 0.14,
          vy: -(38 + Math.random() * 32),
          wingPhase: Math.random() * Math.PI * 2,
          scale: 0.78 + Math.random() * 0.28,
          life: 3.4 + Math.random() * 1.4,
          maxLife: 4.8,
        });
      }
    }

    spawnLeapingFish(x, seaY) {
      if (this.leapingFish.length > 10) return;
      this.leapingFish.push({
        x,
        y: seaY + 2,
        seaY,
        vx: -28 - Math.random() * 26,
        vy: -132 - Math.random() * 34,
        life: 1.4,
      });
      // 跃出水面激起 4 颗亮白小水花
      for (let k = 0; k < 4; k++) {
        this.sim.splashes.push({
          x: x + (Math.random() - 0.5) * 12,
          y: seaY,
          vx: (Math.random() - 0.5) * 48,
          vy: -36 - Math.random() * 38,
          life: 0.42,
          maxLife: 0.42,
          hot: false,
        });
      }
    }

    launchSkyLantern(x, y) {
      if (this.lanterns.length >= 30) return;
      const tones = [
        { top: '#ff8a48', mid: '#ffc668', core: '#fff6c6' }, // 暖琥珀橙
        { top: '#e8684c', mid: '#ffb464', core: '#fff3c0' }, // 朱红灯笼暖橘
        { top: '#f2a84b', mid: '#ffe082', core: '#fffbe0' }, // 柔蜜暖金
      ];
      const tone = tones[this.launchedCount % tones.length];
      this.launchedCount++;
      this.lanterns.push({
        x: x + (Math.random() - 0.5) * 18,
        y,
        vx: this.sim.wind * 0.22 + (Math.random() - 0.5) * 12,
        vy: -(22 + Math.random() * 14),
        scale: 0.78 + Math.random() * 0.42,
        sway: 0,
        swayVel: (Math.random() - 0.5) * 0.7,
        phase: Math.random() * Math.PI * 2,
        tone,
        life: 24 + Math.random() * 8,
        maxLife: 32,
      });
    }

    /** 检查是否满足「星夜孔明灯终局庆典」条件（Lv.3 建成钟楼小镇 OR 集齐 12 枚奇观邮票） */
    isFinaleEligible() {
      const tierReady = !!(this.village && this.village.tier >= 3);
      const stampsReady = !!(this.journal && this.journal.getUnlockedCount() >= 12);
      return tierReady || stampsReady;
    }

    // ==================== 每帧更新 ====================

    update(dt) {
      const sim = this.sim;
      const lm = sim.config.landmarks;

      this.bellExcite = Math.max(0, this.bellExcite - dt * 0.75);
      this.pierLanternKick = Math.max(0, this.pierLanternKick - dt * 1.4);

      // 1) 更新地标光环脉冲
      for (let i = this.pulses.length - 1; i >= 0; i--) {
        const p = this.pulses[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.pulses.splice(i, 1);
          continue;
        }
        const prog = 1 - p.life / p.maxLife;
        p.r = lerp(8, p.maxR, 1 - Math.pow(1 - prog, 2.4));
      }

      // 2) 更新惊起的白鸽群
      for (let i = this.doves.length - 1; i >= 0; i--) {
        const d = this.doves[i];
        d.life -= dt;
        if (d.life <= 0 || d.y < 16) {
          this.doves.splice(i, 1);
          continue;
        }
        d.wingPhase += dt * 13.5;
        d.vx += (sim.wind * 0.18 + Math.sin(sim.time * 2.2 + i) * 14 - d.vx * 0.15) * dt;
        d.vy += (-12 - d.vy * 0.35) * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
      }

      // 3) 更新码头跃水飞鱼
      for (let i = this.leapingFish.length - 1; i >= 0; i--) {
        const f = this.leapingFish[i];
        f.life -= dt;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.vy += 310 * dt;
        if (f.y > f.seaY + 6 && f.vy > 0) {
          // 落水溅起一朵小白水花
          for (let k = 0; k < 4; k++) {
            sim.splashes.push({
              x: f.x + (Math.random() - 0.5) * 8,
              y: f.seaY,
              vx: (Math.random() - 0.5) * 44,
              vy: -26 - Math.random() * 28,
              life: 0.35,
              maxLife: 0.35,
              hot: false,
            });
          }
          this.leapingFish.splice(i, 1);
        } else if (f.life <= 0) {
          this.leapingFish.splice(i, 1);
        }
      }

      // 4) 星夜孔明灯终局庆典自动调度
      const clearNight = sim.nightFactor > 0.62 && sim.rainAudioLevel < 0.28;
      const autoFestival = clearNight && this.isFinaleEligible();
      const activeNow = autoFestival || (clearNight && this._manualWaveRemaining > 0);

      if (activeNow) {
        if (!this.festivalActive) {
          this.festivalActive = true;
          if (!this.festivalChimePlayed) {
            this.festivalChimePlayed = true;
            if (sim.audio && sim.audio.playLanternFestivalChord) {
              sim.audio.playLanternFestivalChord();
            }
          }
        }
        this._launchTimer -= dt;
        if (this._launchTimer <= 0 && this.lanterns.length < 26) {
          this._launchTimer = this._manualWaveRemaining > 0 ? 0.42 : 0.95 + Math.random() * 0.65;
          if (this._manualWaveRemaining > 0) this._manualWaveRemaining--;

          // 从全谷多个温暖地标轮流放飞，形成跨越海湾、村落与雪峰的壮丽星河灯带！
          const launchSpots = [
            { x: lm.cottageX + (Math.random() - 0.5) * 40, y: sim.getGroundY(lm.cottageX) - 18 },
            { x: lm.bridgeX + (Math.random() - 0.5) * 32,  y: sim.getGroundY(lm.bridgeX) - 10 },
            { x: lm.barnX + (Math.random() - 0.5) * 36,    y: sim.getGroundY(lm.barnX) - 16 },
            { x: lm.windmillX + (Math.random() - 0.5) * 30, y: sim.getGroundY(lm.windmillX) - 22 },
            { x: lm.alpineHutX - 16,                       y: sim.getGroundY(lm.alpineHutX) - 20 },
          ];
          if (this.village && this.village.buildProgress.bellTower >= 0.92) {
            launchSpots.push({ x: lm.bellTowerX, y: sim.getGroundY(lm.bellTowerX) - 46 });
          }
          if (this.village && this.village.buildProgress.bakery >= 0.92) {
            launchSpots.push({ x: lm.bakeryX, y: sim.getGroundY(lm.bakeryX) - 16 });
          }
          const sp = launchSpots[Math.floor(Math.random() * launchSpots.length)];
          this.launchSkyLantern(sp.x, sp.y);
        }
      } else {
        this.festivalActive = false;
        if (sim.nightFactor < 0.25) {
          this.festivalChimePlayed = false;
          this._manualWaveRemaining = 0;
        }
      }

      // 5) 更新空中孔明灯群物理（暖空气浮力 + 风场漂移 + 钟摆微摇；破晓或大雨时渐熄）
      const rainDamp = sim.rainAudioLevel > 0.35 ? 3.5 : 1.0;
      const dawnFade = sim.nightFactor < 0.25 ? 4.5 : 1.0;
      for (let i = this.lanterns.length - 1; i >= 0; i--) {
        const lt = this.lanterns[i];
        lt.life -= dt * Math.max(rainDamp, dawnFade);
        if (lt.life <= 0 || lt.y < -36) {
          this.lanterns.splice(i, 1);
          continue;
        }
        const targetVx = sim.wind * 0.38 + Math.sin(sim.time * 0.75 + lt.phase) * 14;
        lt.vx += (targetVx - lt.vx) * Math.min(1, dt * 1.6);
        const targetVy = -(19 + Math.sin(sim.time * 1.2 + lt.phase) * 5);
        lt.vy += (targetVy - lt.vy) * Math.min(1, dt * 1.4);

        lt.x += lt.vx * dt;
        lt.y += lt.vy * dt;
        if (lt.x > this.w + 48) lt.x = -36;
        if (lt.x < -48) lt.x = this.w + 36;

        const targetSway = clamp(-lt.vx * 0.0022, -0.26, 0.26);
        lt.swayVel += (targetSway - lt.sway) * 8 * dt;
        lt.swayVel *= Math.pow(0.18, dt);
        lt.sway += lt.swayVel * dt;
      }
    }

    // ==================== 分层渲染接口 ====================

    /** Layer 3：渲染地标光环脉冲、飞鸽、海湾跃鱼（白昼与黑夜均清晰灵动） */
    renderWorldEffects(ctx) {
      const t = this.sim.time;

      // 1) 地标声波 / 暖光扩散脉冲环
      if (this.pulses.length > 0) {
        ctx.save();
        for (let i = 0; i < this.pulses.length; i++) {
          const p = this.pulses[i];
          const a = clamp(p.life / p.maxLife, 0, 1);
          ctx.globalAlpha = a * 0.72;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1.5 + a * 2.2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1.0;
        ctx.restore();
      }

      // 2) 农舍/钟楼振翅白鸽
      if (this.doves.length > 0) {
        ctx.save();
        ctx.lineCap = 'round';
        for (let i = 0; i < this.doves.length; i++) {
          const d = this.doves[i];
          const a = clamp(d.life / 1.0, 0, 1);
          const flap = Math.sin(d.wingPhase) * 6.5;
          ctx.save();
          ctx.globalAlpha = a;
          ctx.translate(d.x, d.y);
          ctx.scale(d.scale * (d.vx >= 0 ? 1 : -1), d.scale);
          ctx.strokeStyle = '#fffef8';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(-9, -flap);
          ctx.quadraticCurveTo(-4, -3 - flap * 0.35, 0, 0);
          ctx.quadraticCurveTo(4, -3 - flap * 0.35, 9, -flap);
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      }

      // 3) 码头跃水亮银飞鱼
      if (this.leapingFish.length > 0) {
        ctx.save();
        for (let i = 0; i < this.leapingFish.length; i++) {
          const f = this.leapingFish[i];
          const ang = Math.atan2(f.vy, f.vx);
          ctx.save();
          ctx.translate(f.x, f.y);
          ctx.rotate(ang);
          ctx.fillStyle = '#e2f6ff';
          ctx.strokeStyle = '#4a809c';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.ellipse(0, 0, 7.2, 2.8, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // 小鱼尾
          ctx.beginPath();
          ctx.moveTo(-6.5, 0);
          ctx.lineTo(-10.5, -3.2);
          ctx.lineTo(-10.5, 3.2);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }

      // 4) 钟楼敲响瞬间的额外晃动光韵
      if (this.bellExcite > 0.05 && this.village && this.village.buildProgress.bellTower >= 0.92) {
        const bx = this.sim.config.landmarks.bellTowerX;
        const by = this.sim.getGroundY(bx) - 82;
        const g = ctx.createRadialGradient(bx, by, 2, bx, by, 34 * this.bellExcite);
        g.addColorStop(0, `rgba(255, 240, 170, ${(this.bellExcite * 0.65).toFixed(3)})`);
        g.addColorStop(1, 'rgba(255, 240, 170, 0)');
        ctx.save();
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(bx, by, 34 * this.bellExcite, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    /** Layer 5（夜幕滤镜之后）：渲染晶莹通透的星夜孔明灯河 + 暖金灯晕 + 海面与天池水光倒影！ */
    renderNightLanterns(ctx) {
      if (this.lanterns.length === 0) return;
      const t = this.sim.time;
      const seaY = this.sim.getSeaY();

      for (let i = 0; i < this.lanterns.length; i++) {
        const lt = this.lanterns[i];
        const fadeIn = smoothstep(0, 1.4, lt.maxLife - lt.life);
        const fadeOut = clamp(lt.life / 2.6, 0, 1) * smoothstep(-20, 48, lt.y);
        const alpha = clamp(fadeIn * fadeOut, 0, 1);
        if (alpha < 0.02) continue;

        const flicker = 0.92 + 0.08 * Math.sin(t * 9.5 + lt.phase);
        const sc = lt.scale;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(lt.x, lt.y);
        ctx.rotate(lt.sway);
        ctx.scale(sc, sc);

        // 1) 外层暖金大气灯晕（screen 叠亮，宛如千与千寻灯火）
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const haloR = 32 * flicker;
        const halo = ctx.createRadialGradient(0, 2, 2, 0, 2, haloR);
        halo.addColorStop(0, `rgba(255, 232, 150, ${(0.76 * flicker).toFixed(3)})`);
        halo.addColorStop(0.45, `rgba(255, 166, 78, ${(0.32 * flicker).toFixed(3)})`);
        halo.addColorStop(1, 'rgba(255, 140, 62, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 2, haloR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 2) 手绘温润宣纸灯罩（上圆下收，内透暖芯渐变）
        const bodyGrad = ctx.createRadialGradient(0, 4, 1.5, 0, -2, 13);
        bodyGrad.addColorStop(0, lt.tone.core);
        bodyGrad.addColorStop(0.52, lt.tone.mid);
        bodyGrad.addColorStop(1, lt.tone.top);
        ctx.fillStyle = bodyGrad;
        ctx.beginPath();
        ctx.moveTo(-5.2, 8.5);
        ctx.bezierCurveTo(-9.5, 2, -9.2, -9.5, 0, -10.5);
        ctx.bezierCurveTo(9.2, -9.5, 9.5, 2, 5.2, 8.5);
        ctx.closePath();
        ctx.fill();

        // 细竹骨轮廓线
        ctx.strokeStyle = 'rgba(128, 62, 32, 0.42)';
        ctx.lineWidth = 0.75;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-4.8, 8.5); ctx.lineTo(4.8, 8.5);
        ctx.stroke();

        // 3) 底部跳动的微暖烛芯火点
        ctx.fillStyle = '#ffffe8';
        ctx.beginPath();
        ctx.arc(0, 6.2, 1.9 * flicker, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();

        // 4) 若孔明灯飘过左岸海湾上空，在海面投出一缕温柔摇曳的碎金倒影！
        if (lt.x < 610 && lt.y < seaY - 12) {
          const reflY = seaY + clamp((seaY - lt.y) * 0.24, 8, 120);
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          ctx.fillStyle = `rgba(255, 206, 118, ${(alpha * 0.28 * flicker).toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(lt.x + Math.sin(t * 3 + lt.phase) * 4, reflY, 10 * sc, 2.2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.ValleyFinaleAndLandmarks = ValleyFinaleAndLandmarks;
})(window);
