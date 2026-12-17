// wonderJournal.js — v1.0 无字水彩奇观手账集邮系统（9 枚离屏手绘齿孔水彩邮票 / 实时奇观感知 / 无文字优雅盖章通知 / 点击邮票定位山谷）
(function (global) {
  'use strict';

  const STORAGE_KEY = 'weather_valley_v1_stamps';

  // 12 枚自然与人文奇观邮票（零文字纯画面叙事 + 对应推荐观景世界坐标）
  const STAMP_DEFS = [
    { id: 'rainbow',        focusX: 1450, focusY: 470, accent: '#e88b76' }, // 1. 雨后双虹
    { id: 'sunset',         focusX: 1080, focusY: 460, accent: '#ec9258' }, // 2. 珊瑚火烧云
    { id: 'fireflies',      focusX: 1380, focusY: 540, accent: '#b8e072' }, // 3. 仲夏星夜萤火
    { id: 'lowTide',        focusX: 640,  focusY: 620, accent: '#68b4c8' }, // 4. 月夜退潮拾贝
    { id: 'snowman',        focusX: 1180, focusY: 560, accent: '#8cbce0' }, // 5. 冬日红巾雪人
    { id: 'fireRescue',     focusX: 2150, focusY: 520, accent: '#e47c48' }, // 6. 雷火甘霖救援
    { id: 'harborTrade',    focusX: 680,  focusY: 560, accent: '#d87252' }, // 7. 灯塔商船靠港
    { id: 'bakeryWarmth',   focusX: 1220, focusY: 540, accent: '#e4b25c' }, // 8. 风磨麦香烤炉
    { id: 'orographicSnow', focusX: 3560, focusY: 440, accent: '#7ca8cc' }, // 9. 雪峰地形飞雪
    { id: 'gliderDelivery', focusX: 3520, focusY: 420, accent: '#e07a58' }, // 10. 风行滑翔传信
    { id: 'alpineAurora',   focusX: 3580, focusY: 380, accent: '#6ce6be' }, // 11. 高寒星夜极光
    { id: 'skyLanterns',    focusX: 1380, focusY: 460, accent: '#f5b254' }, // 12. 星夜孔明灯祭
    { id: 'solarHalo',      focusX: 1120, focusY: 420, accent: '#f4c878' }, // 13. 冰晶日晕幻日
    { id: 'lightningTamed', focusX: 1715, focusY: 500, accent: '#f5cb62' }, // 14. 红铜避雷金辉
    { id: 'climateHarmony', focusX: 1280, focusY: 540, accent: '#ebad4e' }, // 15. 晴风丰水聚落
    { id: 'winterRime',     focusX: 2980, focusY: 460, accent: '#8ecae8' }, // 16. 霜窗冰柱雾凇
    // v1.9.0–v1.9.4 珍藏副页（8 枚 4×2 隐藏水彩邮票，不破坏 4×4 主网格与旧存档兼容）
    { id: 'botanicalGlasshouse', focusX: 1746, focusY: 560, accent: '#7bc8b8', bonus: true }, // 17. 暖阳丰水玻璃花房
    { id: 'alpineOnsen',         focusX: 2615, focusY: 540, accent: '#6cd0d8', bonus: true }, // 18. 高寒暖阳雪山温泉
    { id: 'windRainBells',       focusX: 980,  focusY: 560, accent: '#e08e5a', bonus: true }, // 19. 祈风木铃廊与经幡冰铃
    { id: 'seasonalRituals',     focusX: 1352, focusY: 560, accent: '#f2b852', bonus: true }, // 20. 四季社区微仪式
    { id: 'meteorWish',          focusX: 1380, focusY: 420, accent: '#f6da78', bonus: true }, // 21. 星落许愿
    { id: 'morningDewFrost',     focusX: 1420, focusY: 560, accent: '#9cdcf0', bonus: true }, // 22. 破晓晨露霜晶
    { id: 'sunshowerPrism',      focusX: 1580, focusY: 515, accent: '#f0b868', bonus: true }, // 23. 太阳雨微虹
    { id: 'cloudCascade',        focusX: 3540, focusY: 455, accent: '#a8cbe0', bonus: true }, // 24. 雪峰翻山云瀑
  ];

  class WonderJournal {
    constructor(sim, village, ecology, alpine, nightAtmos, eastern, wonders, finale) {
      this.sim = sim;
      this.village = village;
      this.ecology = ecology;
      this.alpine = alpine;
      this.nightAtmos = nightAtmos;
      this.eastern = eastern || null;
      this.wonders = wonders || null;
      this.finale = finale || null;
      this.climate = null;
      this.backdrop = null;

      this.defs = STAMP_DEFS;
      this.unlocked = {};
      this.lastUnlockedId = null;
      this.unseenCount = 0;
      this.prevFireCount = 0;

      // 屏幕上方极轻盈的无字水彩邮票盖章通知队列
      this.toastQueue = [];
      this.activeToast = null;

      // 预烘焙 9 枚彩色与铅笔剪影齿孔水彩邮票离屏图章
      this.stampCanvases = {};
      this.sketchCanvases = {};
      this.bakeAllStamps();

      // 载入本地持久化集邮记录
      this.load();
    }

    setClimate(climate) {
      this.climate = climate;
    }

    setBackdrop(backdrop) {
      this.backdrop = backdrop;
    }

    load() {
      try {
        const store = global.WeatherValley && global.WeatherValley.safeStorage;
        const raw = store ? store.getItem(STORAGE_KEY) : (window.localStorage && window.localStorage.getItem(STORAGE_KEY));
        if (raw) {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) {
            for (let i = 0; i < arr.length; i++) {
              this.unlocked[arr[i]] = true;
              this.lastUnlockedId = arr[i];
            }
          }
        }
      } catch (e) {
        // 沙箱或隐私模式安全静默忽略
      }
    }

    save() {
      try {
        const ids = Object.keys(this.unlocked);
        const store = global.WeatherValley && global.WeatherValley.safeStorage;
        if (store) {
          store.setItem(STORAGE_KEY, JSON.stringify(ids));
        } else if (window.localStorage) {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
        }
      } catch (e) {
        // 静默忽略
      }
    }

    importUnlockedIds(ids) {
      if (!Array.isArray(ids)) return;
      let changed = false;
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        if (typeof id === 'string' && !this.unlocked[id]) {
          this.unlocked[id] = true;
          this.lastUnlockedId = id;
          changed = true;
        }
      }
      if (changed) this.save();
    }

    clearAllStamps() {
      this.unlocked = {};
      this.lastUnlockedId = null;
      this.unseenCount = 0;
      this.toastQueue = [];
      this.activeToast = null;
      this.save();
    }

    getUnlockedCount() {
      let c = 0;
      for (let i = 0; i < this.defs.length; i++) {
        if (this.unlocked[this.defs[i].id]) c++;
      }
      return c;
    }

    markAllSeen() {
      this.unseenCount = 0;
    }

    unlock(id) {
      if (this.unlocked[id]) return false;
      this.unlocked[id] = true;
      this.lastUnlockedId = id;
      this.unseenCount++;
      this.save();
      if (typeof this.onUnlock === 'function') {
        try { this.onUnlock(id, Object.keys(this.unlocked)); } catch (e) {}
      }

      this.toastQueue.push({
        id,
        timer: 0,
        duration: 3.4,
      });
      if (this.sim.audio && this.sim.audio.playStampUnlock) {
        this.sim.audio.playStampUnlock();
      }
      return true;
    }

    /** 每帧静默观察整个山谷生态与气象事件，达成条件即优雅落章 */
    update(dt) {
      const sim = this.sim;
      const eco = this.ecology;
      const vil = this.village;
      const alp = this.alpine;

      // 1. 雨后双虹
      if (!this.unlocked.rainbow && eco && eco.rainbowAlpha > 0.45) {
        this.unlock('rainbow');
      }

      // 2. 珊瑚火烧云
      if (!this.unlocked.sunset && !sim.isNight && sim.duskFactor > 0.64) {
        this.unlock('sunset');
      }

      // 3. 仲夏星夜萤火
      if (!this.unlocked.fireflies && sim.nightFactor > 0.66 && sim.rainAudioLevel < 0.25 && sim.temperature >= 0.30) {
        this.unlock('fireflies');
      }

      // 4. 月夜退潮拾贝
      if (!this.unlocked.lowTide && sim.nightFactor > 0.45 && sim.tideOffset > 6.5) {
        this.unlock('lowTide');
      }

      // 5. 冬日红巾雪人
      if (!this.unlocked.snowman && vil && vil.snowman && vil.snowman.progress > 0.45) {
        this.unlock('snowman');
      }

      // 6. 雷火甘霖救援
      if (this.prevFireCount > 0 && sim.activeFireCount === 0 && !this.unlocked.fireRescue) {
        this.unlock('fireRescue');
      }
      this.prevFireCount = sim.activeFireCount;

      // 7. 灯塔商船靠港
      if (!this.unlocked.harborTrade && eco && eco.tradeCount > 0) {
        this.unlock('harborTrade');
      }

      // 8. 风磨麦香烤炉
      if (!this.unlocked.bakeryWarmth && eco && eco.bakeryOvenTimer > 0.5) {
        this.unlock('bakeryWarmth');
      }

      // 9. 雪峰地形飞雪
      if (!this.unlocked.orographicSnow && alp && sim.orographicIntensity > 0.28 && (sim.alpineSnowHits > 0 || alp.snowpack > 0.72)) {
        this.unlock('orographicSnow');
      }

      // 10. 风行滑翔传信
      if (!this.unlocked.gliderDelivery && this.eastern && this.eastern.gliderDeliveries > 0) {
        this.unlock('gliderDelivery');
      }

      // 11. 高寒星夜极光
      if (!this.unlocked.alpineAurora && this.wonders && this.wonders.auroraAlpha > 0.45) {
        this.unlock('alpineAurora');
      }

      // 12. 星夜孔明灯祭
      if (!this.unlocked.skyLanterns && this.finale && this.finale.launchedCount > 0) {
        this.unlock('skyLanterns');
      }

      // 13. 冰晶日晕幻日（v1.7.1）
      if (!this.unlocked.solarHalo && this.backdrop && this.backdrop.solarHaloAlpha > 0.42) {
        this.unlock('solarHalo');
      }

      // 14. 红铜避雷金辉（v1.7.2）
      if (!this.unlocked.lightningTamed && this.climate && this.climate.tamedStrikes > 0) {
        this.unlock('lightningTamed');
      }

      // 15. 晴风丰水聚落（v1.7.3：向日葵花圃 / 铜雨链 / 风铃彩绘小风车任意风貌盛放）
      if (
        !this.unlocked.climateHarmony &&
        this.climate &&
        (this.climate.adapt.sunny > 0.78 || this.climate.adapt.wet > 0.78 || this.climate.adapt.windy > 0.78)
      ) {
        this.unlock('climateHarmony');
      }

      // 16. 霜窗冰柱雾凇（v1.7.4：高寒气候风貌凝结）
      if (!this.unlocked.winterRime && this.climate && this.climate.adapt.cold > 0.72) {
        this.unlock('winterRime');
      }

      // 17. 暖阳丰水玻璃花房（v1.9.0 珍藏副页）
      if (!this.unlocked.botanicalGlasshouse && this.climate && this.climate.getComboAdaptation('sunnyWet') > 0.72) {
        this.unlock('botanicalGlasshouse');
      }

      // 18. 高寒暖阳雪山温泉（v1.9.0 珍藏副页）
      if (!this.unlocked.alpineOnsen && this.climate && this.climate.getComboAdaptation('coldSunny') > 0.72) {
        this.unlock('alpineOnsen');
      }

      // 19. 祈风木铃廊与垭口经幡冰铃阵（v1.9.0 珍藏副页）
      if (
        !this.unlocked.windRainBells &&
        this.climate &&
        (this.climate.getComboAdaptation('windyWet') > 0.72 || this.climate.getComboAdaptation('coldWindy') > 0.72)
      ) {
        this.unlock('windRainBells');
      }

      // 20. 四季社区微仪式（v1.9.0 珍藏副页：见证春花筏 / 夏夜集 / 秋麦穗丰收祭 / 冬冰灯夜）
      if (!this.unlocked.seasonalRituals && sim.seasonal && sim.seasonal.ritualWitnessed) {
        this.unlock('seasonalRituals');
      }

      // 21. 星落许愿（v1.9.4 珍藏副页：见证星夜流星、高空拨星或拾取落星星尘涟漪）
      if (
        !this.unlocked.meteorWish &&
        this.nightAtmos &&
        (this.nightAtmos.meteorWishCount > 0 ||
          (this.nightAtmos.shootingStars && this.nightAtmos.shootingStars.length > 0 && sim.nightFactor > 0.55))
      ) {
        this.unlock('meteorWish');
      }

      // 22. 破晓晨露霜晶（v1.9.4 珍藏副页：清晨凝露挂霜或划风抖落露珠霜晶）
      if (
        !this.unlocked.morningDewFrost &&
        ((sim.morningDew > 0.36 && sim.nightFactor < 0.45) ||
          (sim.seasonal && sim.seasonal.dewSparks && sim.seasonal.dewSparks.length > 0))
      ) {
        this.unlock('morningDewFrost');
      }

      // 23. 太阳雨微虹（v1.9.4 珍藏副页：暖阳阵雨同屏出现贴地低空微虹）
      if (
        !this.unlocked.sunshowerPrism &&
        eco &&
        (sim.sunshowerFactor > 0.28 ||
          (eco.sunshowerArcs && eco.sunshowerArcs.length > 0 && eco.sunshowerArcs[0].alpha > 0.25))
      ) {
        this.unlock('sunshowerPrism');
      }

      // 24. 雪峰翻山云瀑（v1.9.4 珍藏副页：湿云西风越过东境雪峰垭口倾泻云瀑）
      if (!this.unlocked.cloudCascade && alp && alp.cascadeCloudAlpha > 0.42) {
        this.unlock('cloudCascade');
      }

      // 推进顶部轻盈盖章通知动画
      if (!this.activeToast && this.toastQueue.length > 0) {
        this.activeToast = this.toastQueue.shift();
      }
      if (this.activeToast) {
        this.activeToast.timer += dt;
        if (this.activeToast.timer >= this.activeToast.duration) {
          this.activeToast = null;
        }
      }
    }

    /** 在屏幕顶部中央渲染无字水彩邮票盖章徽章 Toast（不挡景、零文字） */
    renderToastScreen(ctx, viewW, safeInsets) {
      if (!this.activeToast) return;
      const ts = this.activeToast;
      const p = ts.timer / ts.duration;
      // 弹性滑入 -> 静静停留 -> 柔和淡出
      const enter = Math.min(1, ts.timer / 0.36);
      const exit = p > 0.78 ? 1 - (p - 0.78) / 0.22 : 1;
      const alpha = Math.max(0, Math.min(1, enter * exit));
      const c1 = 1.6;
      const c3 = c1 + 1;
      const scale = enter < 1 ? 1 + c3 * Math.pow(enter - 1, 3) + c1 * Math.pow(enter - 1, 2) : 1;
      const stamp = this.stampCanvases[ts.id];
      if (!stamp) return;

      const safeTop = safeInsets ? safeInsets.top : 0;
      const cx = viewW * 0.5;
      const cy = 54 + safeTop + (1 - enter) * -18;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);

      // 暖金光晕与邮戳圆环
      const halo = ctx.createRadialGradient(0, 0, 14, 0, 0, 56);
      halo.addColorStop(0, 'rgba(255, 240, 180, 0.70)');
      halo.addColorStop(1, 'rgba(255, 240, 180, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowColor = 'rgba(42, 34, 26, 0.24)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 5;
      ctx.drawImage(stamp, -42, -34, 84, 68);
      ctx.restore();
    }

    // ==================== 离屏预烘焙 9 枚清透吉卜力水彩齿孔邮票 ====================

    bakeAllStamps() {
      for (let i = 0; i < this.defs.length; i++) {
        const def = this.defs[i];
        this.stampCanvases[def.id] = this.createStampCanvas(def.id, false);
        this.sketchCanvases[def.id] = this.createStampCanvas(def.id, true);
      }
    }

    createStampCanvas(id, isLockedSketch) {
      const W = 136;
      const H = 110;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const ctx = c.getContext('2d');

      // 1) 经典齿孔水彩邮票外纸底（暖奶油棉纸 + 四周半圆齿孔）
      ctx.save();
      ctx.fillStyle = isLockedSketch ? '#f0eadb' : '#fffdf4';
      ctx.fillRect(4, 4, W - 8, H - 8);

      // 镂空四周小圆齿孔
      ctx.globalCompositeOperation = 'destination-out';
      const notchR = 3.2;
      for (let x = 10; x <= W - 10; x += 11.6) {
        ctx.beginPath(); ctx.arc(x, 4, notchR, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(x, H - 4, notchR, 0, Math.PI * 2); ctx.fill();
      }
      for (let y = 12; y <= H - 12; y += 11.6) {
        ctx.beginPath(); ctx.arc(4, y, notchR, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(W - 4, y, notchR, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();

      // 2) 内画框区域剪裁 (x=13..123, y=13..97 => 110×84)
      const ix = 13, iy = 13, iw = W - 26, ih = H - 26;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(ix, iy, iw, ih, 4);
      ctx.clip();

      if (isLockedSketch) {
        // 纯像素级灰度+低对比淡化（零依赖 ctx.filter，PC 与新旧 iOS/Android 显示 100% 一致）
        const tmp = document.createElement('canvas');
        tmp.width = iw;
        tmp.height = ih;
        const tCtx = tmp.getContext('2d');
        this.paintStampArtwork(tCtx, id, 0, 0, iw, ih);
        try {
          const img = tCtx.getImageData(0, 0, iw, ih);
          const d = img.data;
          for (let p = 0; p < d.length; p += 4) {
            const lum = d[p] * 0.299 + d[p + 1] * 0.587 + d[p + 2] * 0.114;
            const r = d[p] * 0.08 + lum * 0.92;
            const g = d[p + 1] * 0.08 + lum * 0.92;
            const b = d[p + 2] * 0.08 + lum * 0.92;
            d[p] = Math.max(0, Math.min(255, (r - 128) * 0.85 + 128));
            d[p + 1] = Math.max(0, Math.min(255, (g - 128) * 0.85 + 128));
            d[p + 2] = Math.max(0, Math.min(255, (b - 128) * 0.85 + 128));
            d[p + 3] = Math.round(d[p + 3] * 0.38);
          }
          tCtx.putImageData(img, 0, 0);
          ctx.drawImage(tmp, ix, iy);
        } catch (e) {
          ctx.globalAlpha = 0.35;
          ctx.drawImage(tmp, ix, iy);
        }
      } else {
        this.paintStampArtwork(ctx, id, ix, iy, iw, ih);
      }
      ctx.restore();

      // 细暖棕内框线
      ctx.strokeStyle = isLockedSketch ? 'rgba(116, 102, 86, 0.28)' : 'rgba(104, 82, 58, 0.42)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.roundRect(ix, iy, iw, ih, 4);
      ctx.stroke();

      // 若已解锁，右下角盖一枚极优雅的淡红暖棕圆形小邮戳波纹
      if (!isLockedSketch) {
        ctx.save();
        ctx.translate(W - 22, H - 20);
        ctx.rotate(-0.28);
        ctx.strokeStyle = 'rgba(182, 86, 66, 0.34)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-16, -2); ctx.quadraticCurveTo(-8, -5, 0, -2);
        ctx.moveTo(-16, 2);  ctx.quadraticCurveTo(-8, -1, 0, 2);
        ctx.stroke();
        ctx.restore();
      }
      return c;
    }

    /** 为 9 枚奇观绘制独一无二的迷你水彩插画 */
    paintStampArtwork(ctx, id, x, y, w, h) {
      const gradBg = (c0, c1) => {
        const g = ctx.createLinearGradient(x, y, x, y + h);
        g.addColorStop(0, c0);
        g.addColorStop(1, c1);
        ctx.fillStyle = g;
        ctx.fillRect(x, y, w, h);
      };

      if (id === 'rainbow') {
        gradBg('#87c8e0', '#eef5e4');
        // 双彩虹弧
        const cols = ['#f2847a', '#f7b96b', '#f8e27c', '#8ed494', '#7cc0e8', '#b29be6'];
        for (let i = 0; i < cols.length; i++) {
          ctx.strokeStyle = cols[i];
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.arc(x + w * 0.52, y + h * 0.94, 48 - i * 3.1, Math.PI * 1.12, Math.PI * 1.88);
          ctx.stroke();
        }
        // 绿坡与野花
        ctx.fillStyle = '#8cc066';
        ctx.beginPath();
        ctx.moveTo(x, y + h);
        ctx.quadraticCurveTo(x + w * 0.45, y + h * 0.66, x + w, y + h * 0.78);
        ctx.lineTo(x + w, y + h);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fff3b8';
        ctx.beginPath(); ctx.arc(x + 22, y + 22, 10, 0, Math.PI * 2); ctx.fill();
      } else if (id === 'sunset') {
        gradBg('#645c96', '#ffbe7c');
        // 绯红晚霞云层
        ctx.fillStyle = '#eb7c60';
        ctx.beginPath();
        ctx.ellipse(x + 32, y + 32, 26, 9, 0, 0, Math.PI * 2);
        ctx.ellipse(x + 76, y + 24, 24, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        // 落日海平线
        ctx.fillStyle = '#ffe59c';
        ctx.beginPath(); ctx.arc(x + w * 0.5, y + h * 0.68, 17, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#487694';
        ctx.fillRect(x, y + h * 0.68, w, h * 0.32);
        ctx.fillStyle = 'rgba(255, 212, 134, 0.75)';
        ctx.fillRect(x + w * 0.34, y + h * 0.74, w * 0.32, 3.5);
        ctx.fillRect(x + w * 0.40, y + h * 0.83, w * 0.20, 2.8);
      } else if (id === 'fireflies') {
        gradBg('#1a2854', '#385284');
        // 繁星与弯月
        ctx.fillStyle = '#fff9d8';
        ctx.beginPath(); ctx.arc(x + 84, y + 22, 9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1f305e';
        ctx.beginPath(); ctx.arc(x + 88, y + 20, 7.5, 0, Math.PI * 2); ctx.fill();
        // 夜色草坡
        ctx.fillStyle = '#254a4a';
        ctx.beginPath();
        ctx.moveTo(x, y + h);
        ctx.quadraticCurveTo(x + w * 0.5, y + h * 0.58, x + w, y + h * 0.74);
        ctx.lineTo(x + w, y + h);
        ctx.closePath();
        ctx.fill();
        // 闪烁黄绿萤火虫
        const pts = [[24, 52], [44, 42], [62, 58], [84, 48], [34, 68], [72, 66]];
        for (let i = 0; i < pts.length; i++) {
          const [px, py] = pts[i];
          const g = ctx.createRadialGradient(x + px, y + py, 1, x + px, y + py, 10);
          g.addColorStop(0, 'rgba(244, 255, 168, 0.95)');
          g.addColorStop(1, 'rgba(180, 240, 108, 0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(x + px, y + py, 10, 0, Math.PI * 2); ctx.fill();
        }
      } else if (id === 'lowTide') {
        gradBg('#2d4978', '#5c84a8');
        // 明月
        ctx.fillStyle = '#f8f6e4';
        ctx.beginPath(); ctx.arc(x + 28, y + 22, 11, 0, Math.PI * 2); ctx.fill();
        // 退潮沙滩与碧海
        ctx.fillStyle = '#3a7898';
        ctx.fillRect(x, y + 42, w * 0.45, h - 42);
        ctx.fillStyle = '#dfc89b';
        ctx.beginPath();
        ctx.moveTo(x + w * 0.36, y + h);
        ctx.quadraticCurveTo(x + w * 0.48, y + 54, x + w * 0.60, y + 42);
        ctx.lineTo(x + w, y + 42);
        ctx.lineTo(x + w, y + h);
        ctx.closePath();
        ctx.fill();
        // 贝壳与小红海星
        ctx.fillStyle = '#f7d8e0';
        ctx.beginPath(); ctx.arc(x + 70, y + 66, 7.5, Math.PI, 0); ctx.lineTo(x + 70, y + 71); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#e57654';
        ctx.beginPath();
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2;
          const r = k % 2 === 0 ? 8.5 : 3.6;
          const px = x + 90 + Math.cos(a) * r;
          const py = y + 58 + Math.sin(a) * r;
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath(); ctx.fill();
      } else if (id === 'snowman') {
        gradBg('#7caac8', '#dcebf6');
        // 积雪山坡
        ctx.fillStyle = '#f6fbff';
        ctx.beginPath();
        ctx.moveTo(x, y + h);
        ctx.quadraticCurveTo(x + w * 0.5, y + h * 0.64, x + w, y + h * 0.74);
        ctx.lineTo(x + w, y + h);
        ctx.closePath();
        ctx.fill();
        // 红围巾小雪人
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#8aa8c2';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(x + w * 0.5, y + 61, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(x + w * 0.5, y + 42, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#d85c44';
        ctx.fillRect(x + w * 0.5 - 10, y + 49, 20, 4.5);
        ctx.fillRect(x + w * 0.5 + 4, y + 50, 4, 11);
        ctx.fillStyle = '#eb8c38';
        ctx.beginPath(); ctx.moveTo(x + w * 0.5 + 3, y + 41); ctx.lineTo(x + w * 0.5 + 13, y + 43); ctx.lineTo(x + w * 0.5 + 3, y + 45); ctx.closePath(); ctx.fill();
        // 漫天雪花
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        [[20,18],[36,30],[82,16],[94,34],[26,44]].forEach(([sx,sy]) => {
          ctx.beginPath(); ctx.arc(x + sx, y + sy, 2.2, 0, Math.PI * 2); ctx.fill();
        });
      } else if (id === 'fireRescue') {
        gradBg('#6e8ea8', '#d0dee4');
        // 积雨云与降雨
        ctx.fillStyle = '#7e94ad';
        ctx.beginPath();
        ctx.arc(x + 42, y + 22, 14, 0, Math.PI * 2);
        ctx.arc(x + 58, y + 18, 16, 0, Math.PI * 2);
        ctx.arc(x + 74, y + 23, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#bce6fa';
        ctx.lineWidth = 1.6;
        for (let k = 0; k < 5; k++) {
          ctx.beginPath(); ctx.moveTo(x + 36 + k * 9, y + 36); ctx.lineTo(x + 33 + k * 9, y + 50); ctx.stroke();
        }
        // 松树 + 刚被扑灭的小火苗与白烟
        ctx.fillStyle = '#4e8a62';
        ctx.beginPath(); ctx.moveTo(x + 30, y + 76); ctx.lineTo(x + 44, y + 46); ctx.lineTo(x + 58, y + 76); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(x + 58, y + 76); ctx.lineTo(x + 74, y + 42); ctx.lineTo(x + 90, y + 76); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#f59c42';
        ctx.beginPath(); ctx.moveTo(x + 58, y + 56); ctx.quadraticCurveTo(x + 65, y + 66, x + 58, y + 74); ctx.quadraticCurveTo(x + 51, y + 66, x + 58, y + 56); ctx.fill();
      } else if (id === 'harborTrade') {
        gradBg('#84c8dc', '#dff0e8');
        ctx.fillStyle = '#48a4bc';
        ctx.fillRect(x, y + 56, w, h - 56);
        // 红白小灯塔
        ctx.fillStyle = '#fffdf4';
        ctx.beginPath(); ctx.moveTo(x + 78, y + 64); ctx.lineTo(x + 82, y + 22); ctx.lineTo(x + 92, y + 22); ctx.lineTo(x + 96, y + 64); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#cf5e44';
        ctx.fillRect(x + 80, y + 32, 14, 8);
        ctx.fillRect(x + 79, y + 48, 16, 8);
        // 暖光柱
        ctx.fillStyle = 'rgba(255, 240, 160, 0.45)';
        ctx.beginPath(); ctx.moveTo(x + 84, y + 20); ctx.lineTo(x + 14, y + 32); ctx.lineTo(x + 14, y + 54); ctx.closePath(); ctx.fill();
        // 商船风帆
        ctx.fillStyle = '#7e5232';
        ctx.beginPath(); ctx.moveTo(x + 22, y + 58); ctx.lineTo(x + 58, y + 58); ctx.lineTo(x + 52, y + 67); ctx.lineTo(x + 28, y + 67); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fff9ea';
        ctx.fillRect(x + 32, y + 34, 16, 20);
        ctx.fillStyle = '#e59a42';
        ctx.beginPath(); ctx.arc(x + 40, y + 44, 4.2, 0, Math.PI * 2); ctx.fill();
      } else if (id === 'bakeryWarmth') {
        gradBg('#a4d4dc', '#f2edd8');
        ctx.fillStyle = '#92c468';
        ctx.fillRect(x, y + 62, w, h - 62);
        // 烘焙小屋 + 红白条纹篷 + 暖烟
        ctx.fillStyle = '#fff8ea';
        ctx.fillRect(x + 30, y + 38, 50, 28);
        ctx.fillStyle = '#d46c48';
        ctx.beginPath(); ctx.moveTo(x + 24, y + 39); ctx.lineTo(x + 55, y + 18); ctx.lineTo(x + 86, y + 39); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffe994';
        ctx.fillRect(x + 56, y + 48, 18, 11);
        for (let s = 0; s < 4; s++) {
          ctx.fillStyle = s % 2 === 0 ? '#d8684c' : '#fffaf0';
          ctx.fillRect(x + 54 + s * 5.5, y + 43, 5.5, 6);
        }
        ctx.fillStyle = 'rgba(255, 252, 245, 0.85)';
        ctx.beginPath(); ctx.arc(x + 37, y + 16, 5, 0, Math.PI * 2); ctx.arc(x + 44, y + 10, 6.5, 0, Math.PI * 2); ctx.fill();
      } else if (id === 'orographicSnow') {
        // orographicSnow: 高寒雪峰 + 松石天池 + 飞雪云
        gradBg('#76b2d4', '#d8ebf2');
        ctx.fillStyle = '#7e8ea2';
        ctx.beginPath(); ctx.moveTo(x + 12, y + h); ctx.lineTo(x + 54, y + 20); ctx.lineTo(x + 82, y + 42); ctx.lineTo(x + 96, y + 26); ctx.lineTo(x + w, y + h); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.moveTo(x + 54, y + 20); ctx.lineTo(x + 36, y + 48); ctx.lineTo(x + 52, y + 42); ctx.lineTo(x + 68, y + 50); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(x + 96, y + 26); ctx.lineTo(x + 82, y + 48); ctx.lineTo(x + 106, y + 48); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#5ec4cc';
        ctx.beginPath(); ctx.ellipse(x + 42, y + 72, 32, 9, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255, 253, 248, 0.90)';
        ctx.beginPath(); ctx.arc(x + 28, y + 24, 10, 0, Math.PI * 2); ctx.arc(x + 40, y + 20, 12, 0, Math.PI * 2); ctx.fill();
      } else if (id === 'gliderDelivery') {
        // 10. 风行滑翔传信：暖金气流 + 双翼滑翔翼 + 珊瑚探空气球
        gradBg('#7ac4dc', '#f6f2dc');
        // 远山与林线
        ctx.fillStyle = '#6da688';
        ctx.beginPath(); ctx.moveTo(x, y + h); ctx.quadraticCurveTo(x + 42, y + 56, x + w, y + 66); ctx.lineTo(x + w, y + h); ctx.closePath(); ctx.fill();
        // 暖金尾迹
        ctx.strokeStyle = 'rgba(255, 248, 210, 0.85)';
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(x + 12, y + 50); ctx.quadraticCurveTo(x + 36, y + 40, x + 56, y + 34); ctx.stroke();
        // 珊瑚红白条纹探空气球
        ctx.fillStyle = '#e67458';
        ctx.beginPath(); ctx.arc(x + 88, y + 26, 10, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff8ea';
        ctx.beginPath(); ctx.ellipse(x + 88, y + 26, 3.6, 10, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#a8784c';
        ctx.fillRect(x + 85, y + 39, 6, 4.5);
        // 双翼滑翔信使
        ctx.save();
        ctx.translate(x + 54, y + 34);
        ctx.rotate(-0.22);
        ctx.strokeStyle = '#df684c';
        ctx.lineWidth = 2.0;
        ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-26, 3); ctx.stroke();
        ctx.fillStyle = '#fffdf4';
        ctx.strokeStyle = '#6e4e34';
        ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.moveTo(-10, -2); ctx.lineTo(16, -4); ctx.lineTo(4, 10); ctx.lineTo(-14, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      } else if (id === 'alpineAurora') {
        // 11. 高寒星夜极光：深蓝星夜双雪峰 + 碧绿淡紫极光带 + 天池倒影
        gradBg('#142048', '#2c467a');
        // 流动极光帷幕
        const ag = ctx.createLinearGradient(x + 18, y + 42, x + 92, y + 10);
        ag.addColorStop(0, 'rgba(98, 246, 198, 0.85)');
        ag.addColorStop(0.5, 'rgba(84, 206, 232, 0.78)');
        ag.addColorStop(1, 'rgba(168, 128, 246, 0.78)');
        ctx.strokeStyle = ag;
        ctx.lineWidth = 13;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x + 14, y + 36);
        ctx.bezierCurveTo(x + 42, y + 14, x + 68, y + 44, x + 98, y + 18);
        ctx.stroke();
        // 雪峰剪影与雪冠
        ctx.fillStyle = '#32486c';
        ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x + 48, y + 34); ctx.lineTo(x + 76, y + 52); ctx.lineTo(x + 96, y + 36); ctx.lineTo(x + w, y + h); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#d8ecfc';
        ctx.beginPath(); ctx.moveTo(x + 48, y + 34); ctx.lineTo(x + 36, y + 52); ctx.lineTo(x + 56, y + 50); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(x + 96, y + 36); ctx.lineTo(x + 86, y + 52); ctx.lineTo(x + 104, y + 52); ctx.closePath(); ctx.fill();
        // 极光倒映天池
        ctx.fillStyle = '#48a4b8';
        ctx.beginPath(); ctx.ellipse(x + 44, y + 73, 30, 7.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(130, 248, 212, 0.75)';
        ctx.lineWidth = 2.0;
        ctx.beginPath(); ctx.moveTo(x + 28, y + 73); ctx.lineTo(x + 58, y + 73); ctx.stroke();
      } else if (id === 'skyLanterns') {
        // 12. skyLanterns: 星夜孔明灯祭（靛蓝星夜 + 暖金孔明灯河 + 农舍灯火）
        gradBg('#16244e', '#324a80');
        // 夜色山谷剪影与暖光小窗
        ctx.fillStyle = '#243c4a';
        ctx.beginPath(); ctx.moveTo(x, y + h); ctx.quadraticCurveTo(x + w * 0.5, y + 60, x + w, y + 70); ctx.lineTo(x + w, y + h); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffe694';
        ctx.fillRect(x + 24, y + 68, 7, 6);
        ctx.fillRect(x + 74, y + 64, 6, 8);
        // 5 盏错落升空的暖橙宣纸孔明灯
        const lts = [[26, 36, 1.0], [50, 22, 1.18], [72, 34, 0.92], [88, 20, 0.76], [42, 48, 0.80]];
        for (let k = 0; k < lts.length; k++) {
          const [lx, ly, sc] = lts[k];
          const lg = ctx.createRadialGradient(x + lx, y + ly, 1, x + lx, y + ly, 13 * sc);
          lg.addColorStop(0, 'rgba(255, 240, 174, 0.95)');
          lg.addColorStop(0.5, 'rgba(255, 168, 76, 0.45)');
          lg.addColorStop(1, 'rgba(255, 140, 62, 0)');
          ctx.fillStyle = lg;
          ctx.beginPath(); ctx.arc(x + lx, y + ly, 13 * sc, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffa84c';
          ctx.beginPath(); ctx.ellipse(x + lx, y + ly, 4.4 * sc, 5.6 * sc, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#fff9d6';
          ctx.beginPath(); ctx.arc(x + lx, y + ly + 2.2 * sc, 1.6 * sc, 0, Math.PI * 2); ctx.fill();
        }
      } else if (id === 'solarHalo') {
        // 13. 冰晶日晕幻日：清透蔚蓝天幕 + 22° 柔彩日晕 + 左右幻日微光 + 远山轮廓
        gradBg('#64a8d4', '#e4f0e8');
        const sx = x + w * 0.5, sy = y + 36;
        // 22° 柔彩光谱日晕环
        ctx.strokeStyle = 'rgba(255, 198, 152, 0.65)'; ctx.lineWidth = 4.2;
        ctx.beginPath(); ctx.arc(sx, sy, 23, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 246, 200, 0.72)'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(sx, sy, 25.5, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(170, 230, 252, 0.65)'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(sx, sy, 28, 0, Math.PI * 2); ctx.stroke();
        // 左右两侧幻日微光
        for (let side = -1; side <= 1; side += 2) {
          const dg = ctx.createRadialGradient(sx + side * 25, sy, 0.5, sx + side * 25, sy, 8);
          dg.addColorStop(0, 'rgba(255, 252, 224, 0.95)');
          dg.addColorStop(1, 'rgba(255, 212, 160, 0)');
          ctx.fillStyle = dg;
          ctx.beginPath(); ctx.arc(sx + side * 25, sy, 8, 0, Math.PI * 2); ctx.fill();
        }
        // 中央暖阳
        ctx.fillStyle = '#fff6c6';
        ctx.beginPath(); ctx.arc(sx, sy, 8.5, 0, Math.PI * 2); ctx.fill();
        // 远青岚山影
        ctx.fillStyle = '#6c9c9a';
        ctx.beginPath();
        ctx.moveTo(x, y + h); ctx.lineTo(x + 28, y + 60); ctx.lineTo(x + 62, y + 70); ctx.lineTo(x + 92, y + 58); ctx.lineTo(x + w, y + 68); ctx.lineTo(x + w, y + h);
        ctx.closePath(); ctx.fill();
      } else if (id === 'lightningTamed') {
        // 14. 红铜避雷金辉：雷云星夜 + 金色驯服闪电汇入风车铜避雷针 + 暖光村窗
        gradBg('#26365c', '#4c648c');
        // 顶部积雨云
        ctx.fillStyle = '#5c7094';
        ctx.beginPath();
        ctx.arc(x + 36, y + 14, 14, 0, Math.PI * 2);
        ctx.arc(x + 56, y + 12, 17, 0, Math.PI * 2);
        ctx.arc(x + 76, y + 15, 13, 0, Math.PI * 2);
        ctx.fill();
        // 暖金驯雷闪电直落风车针尖
        ctx.strokeStyle = '#ffdf78'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x + 56, y + 20); ctx.lineTo(x + 48, y + 32); ctx.lineTo(x + 59, y + 38); ctx.lineTo(x + 55, y + 48); ctx.stroke();
        ctx.strokeStyle = '#fffef0'; ctx.lineWidth = 1.4; ctx.stroke();
        // 避雷针尖金色共鸣光环
        ctx.strokeStyle = 'rgba(255, 232, 142, 0.85)'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(x + 55, y + 48, 8.5, 0, Math.PI * 2); ctx.stroke();
        // 风车剪影与暖金窗口
        ctx.fillStyle = '#485868';
        ctx.beginPath(); ctx.moveTo(x + 45, y + h); ctx.lineTo(x + 49, y + 54); ctx.lineTo(x + 61, y + 54); ctx.lineTo(x + 65, y + h); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#e8a258'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(x + 55, y + 54); ctx.lineTo(x + 55, y + 46); ctx.stroke();
        ctx.fillStyle = '#ffe892';
        ctx.beginPath(); ctx.arc(x + 55, y + 66, 3.6, 0, Math.PI * 2); ctx.fill();
      } else if (id === 'climateHarmony') {
        // 15. 晴风丰水聚落：明朗青空 + 盛开向日葵 + 四叶彩绘小风车 + 檐下红铜雨链
        gradBg('#84cce0', '#f4f0dc');
        ctx.fillStyle = '#8cc264';
        ctx.beginPath();
        ctx.moveTo(x, y + h); ctx.quadraticCurveTo(x + w * 0.5, y + 56, x + w, y + 64); ctx.lineTo(x + w, y + h); ctx.closePath(); ctx.fill();
        // 左侧向阳向日葵
        ctx.strokeStyle = '#4f8842'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(x + 30, y + 74); ctx.lineTo(x + 30, y + 44); ctx.stroke();
        for (let p = 0; p < 10; p++) {
          const a = (p / 10) * Math.PI * 2;
          ctx.fillStyle = p % 2 === 0 ? '#f8c83c' : '#ffe268';
          ctx.beginPath(); ctx.ellipse(x + 30 + Math.cos(a) * 8.5, y + 42 + Math.sin(a) * 8.5, 4.2, 2.0, a, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = '#6c4020'; ctx.beginPath(); ctx.arc(x + 30, y + 42, 5.2, 0, Math.PI * 2); ctx.fill();
        // 右侧彩绘小风车
        ctx.strokeStyle = '#7c5636'; ctx.lineWidth = 2.0;
        ctx.beginPath(); ctx.moveTo(x + 78, y + 74); ctx.lineTo(x + 78, y + 38); ctx.stroke();
        const pwCols = ['#ea7a58', '#5ba4be', '#efb94e', '#7bb468'];
        for (let k = 0; k < 4; k++) {
          ctx.save(); ctx.translate(x + 78, y + 38); ctx.rotate(k * Math.PI * 0.5 + 0.35);
          ctx.fillStyle = pwCols[k];
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(7, -5, 13, -1); ctx.lineTo(6, 6); ctx.closePath(); ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = '#fff8de'; ctx.beginPath(); ctx.arc(x + 78, y + 38, 2.4, 0, Math.PI * 2); ctx.fill();
        // 顶部清透玻璃风铃小饰
        ctx.fillStyle = '#8ed0d2'; ctx.beginPath(); ctx.arc(x + 56, y + 18, 5, Math.PI, 0); ctx.fill();
        ctx.fillStyle = '#e46c56'; ctx.fillRect(x + 54, y + 20, 4, 9);
      } else if (id === 'botanicalGlasshouse') {
        // 17. 暖阳丰水玻璃花房：雨后晴空 + 拱顶玻璃花房 + 爬藤山茶 + 翩翩彩蝶
        gradBg('#86cee0', '#eef6e2');
        ctx.fillStyle = '#84bc64';
        ctx.beginPath();
        ctx.moveTo(x, y + h); ctx.quadraticCurveTo(x + w * 0.5, y + 60, x + w, y + 68); ctx.lineTo(x + w, y + h);
        ctx.closePath(); ctx.fill();
        // 室内绿植
        ctx.fillStyle = '#4e9658';
        ctx.beginPath();
        ctx.arc(x + 44, y + 58, 12, 0, Math.PI * 2);
        ctx.arc(x + 64, y + 56, 13, 0, Math.PI * 2);
        ctx.arc(x + 54, y + 48, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f4869e';
        [[44,52],[55,42],[65,50],[50,58]].forEach(([fx,fy]) => {
          ctx.beginPath(); ctx.arc(x + fx, y + fy, 2.8, 0, Math.PI * 2); ctx.fill();
        });
        // 清透玻璃拱顶与白色拱肋
        ctx.fillStyle = 'rgba(218, 250, 248, 0.48)';
        ctx.strokeStyle = '#fffdf6'; ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(x + 26, y + 64); ctx.lineTo(x + 26, y + 48);
        ctx.bezierCurveTo(x + 26, y + 26, x + 44, y + 20, x + 55, y + 20);
        ctx.bezierCurveTo(x + 66, y + 20, x + 84, y + 26, x + 84, y + 48);
        ctx.lineTo(x + 84, y + 64); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(x + 55, y + 20); ctx.lineTo(x + 55, y + 64);
        ctx.moveTo(x + 26, y + 46); ctx.lineTo(x + 84, y + 46);
        ctx.stroke();
        // 红砖矮墙底座
        ctx.fillStyle = '#c47652';
        ctx.fillRect(x + 25, y + 62, 60, 11);
        // 阳光与雨滴小彩芒
        ctx.fillStyle = '#ffe582';
        ctx.beginPath(); ctx.arc(x + 20, y + 18, 8, 0, Math.PI * 2); ctx.fill();
      } else if (id === 'alpineOnsen') {
        // 18. 高寒暖阳雪山温泉：冬日晴雪山景 + 翡翠热泉 + 袅袅白汽 + 石灯笼
        gradBg('#7ab8dc', '#e8f4fc');
        ctx.fillStyle = '#dceaf6';
        ctx.beginPath();
        ctx.moveTo(x, y + h); ctx.lineTo(x + 28, y + 36); ctx.lineTo(x + 58, y + 52); ctx.lineTo(x + 88, y + 28); ctx.lineTo(x + w, y + h);
        ctx.closePath(); ctx.fill();
        // 环池岩石
        ctx.fillStyle = '#8b9ba8';
        [[30,62,12,6],[50,57,14,6],[70,58,13,6],[84,64,10,5]].forEach(([rx,ry,rw,rh]) => {
          ctx.beginPath(); ctx.ellipse(x + rx, y + ry, rw, rh, 0, 0, Math.PI * 2); ctx.fill();
        });
        // 翡翠温泉池面
        ctx.fillStyle = '#62ccd0';
        ctx.beginPath(); ctx.ellipse(x + 56, y + 66, 30, 10, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.ellipse(x + 56, y + 66, 16, 4.5, 0, 0, Math.PI * 2); ctx.stroke();
        // 竹筒泉口与温泉热汽
        ctx.strokeStyle = '#7c9652'; ctx.lineWidth = 3.0;
        ctx.beginPath(); ctx.moveTo(x + 86, y + 48); ctx.lineTo(x + 72, y + 56); ctx.stroke();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        [[46,48,8],[58,40,10],[66,50,7],[52,29,7]].forEach(([sx,sy,sr]) => {
          ctx.beginPath(); ctx.arc(x + sx, y + sy, sr, 0, Math.PI * 2); ctx.fill();
        });
        // 池畔暖光小灯笼
        ctx.fillStyle = '#ffe284';
        ctx.fillRect(x + 17, y + 52, 6, 6);
        ctx.fillStyle = '#7c848a';
        ctx.fillRect(x + 15, y + 49, 10, 3);
      } else if (id === 'windRainBells') {
        // 19. 祈风木铃廊与经幡冰铃阵：飞扬五彩风马经幡 + 黛青木铃雨廊 + 细斜风丝
        gradBg('#689cb8', '#d8e8e6');
        ctx.strokeStyle = 'rgba(255,255,255,0.68)'; ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.moveTo(x + 12, y + 22); ctx.quadraticCurveTo(x + 55, y + 32, x + 98, y + 18); ctx.stroke();
        const fCols = ['#df664c', '#f2ca58', '#5fa6c8', '#fbf6ea', '#6eaa68'];
        for (let i = 0; i < 5; i++) {
          ctx.fillStyle = fCols[i];
          ctx.fillRect(x + 20 + i * 15, y + 24 + (i % 2) * 2, 9, 11);
        }
        // 风雨木铃小廊
        ctx.fillStyle = '#48767e';
        ctx.beginPath(); ctx.moveTo(x + 28, y + 52); ctx.lineTo(x + 55, y + 36); ctx.lineTo(x + 82, y + 52); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#6c482c'; ctx.lineWidth = 3.0;
        ctx.beginPath(); ctx.moveTo(x + 36, y + 52); ctx.lineTo(x + 36, y + 78); ctx.moveTo(x + 74, y + 52); ctx.lineTo(x + 74, y + 78); ctx.stroke();
        // 双枚暖木铃
        for (let b = 0; b < 2; b++) {
          const bx = x + 46 + b * 18;
          ctx.fillStyle = '#d89c54';
          ctx.beginPath(); ctx.arc(bx, y + 58, 4.2, Math.PI, 0); ctx.lineTo(bx + 5, y + 63); ctx.lineTo(bx - 5, y + 63); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#dc684e'; ctx.fillRect(bx - 1.5, y + 63, 3, 7);
        }
      } else if (id === 'seasonalRituals') {
        // 20. 四季社区微仪式：星夜港湾彩灯 + 樱瓣小纸船 + 麦穗篝火 + 冰壳暖灯四象合绘
        gradBg('#1c2e58', '#3c5488');
        // 顶部温暖港湾夜集串灯弧线
        ctx.strokeStyle = 'rgba(255, 240, 200, 0.55)'; ctx.lineWidth = 1.0;
        ctx.beginPath(); ctx.moveTo(x + 8, y + 14); ctx.quadraticCurveTo(x + 55, y + 32, x + 102, y + 14); ctx.stroke();
        const bCols = ['#ffe282', '#ff9e74', '#fff5b8', '#8cf0f2', '#ffe282'];
        for (let i = 0; i < 5; i++) {
          const bx = x + 20 + i * 17;
          const by = y + 18 + Math.sin(((i + 1) / 6) * Math.PI) * 9;
          ctx.fillStyle = bCols[i];
          ctx.beginPath(); ctx.arc(bx, by, 3.2, 0, Math.PI * 2); ctx.fill();
        }
        // 草地与溪岸剪影
        ctx.fillStyle = '#2b4a4e';
        ctx.fillRect(x, y + 54, w, h - 54);
        // 左侧樱瓣小纸船
        ctx.fillStyle = '#fbf4e4';
        ctx.beginPath(); ctx.moveTo(x + 14, y + 66); ctx.lineTo(x + 34, y + 66); ctx.lineTo(x + 29, y + 72); ctx.lineTo(x + 19, y + 72); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#f9b4c8';
        ctx.beginPath(); ctx.arc(x + 24, y + 63, 3.2, 0, Math.PI * 2); ctx.fill();
        // 中央麦穗篝火
        ctx.fillStyle = '#ffae46';
        ctx.beginPath(); ctx.moveTo(x + 48, y + 72); ctx.quadraticCurveTo(x + 55, y + 48, x + 62, y + 72); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fff3b0';
        ctx.beginPath(); ctx.arc(x + 55, y + 67, 3.6, 0, Math.PI * 2); ctx.fill();
        // 右侧双色发光冰壳小灯
        ctx.fillStyle = 'rgba(182, 232, 255, 0.85)';
        ctx.beginPath(); ctx.arc(x + 86, y + 64, 7.5, Math.PI, 0); ctx.lineTo(x + 93.5, y + 72); ctx.lineTo(x + 78.5, y + 72); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffe896';
        ctx.beginPath(); ctx.arc(x + 86, y + 66, 3.2, 0, Math.PI * 2); ctx.fill();
      } else if (id === 'meteorWish') {
        // 21. 星落许愿：靛蓝银河星夜 + 双道金银流星划空 + 草坡暖金落星星尘涟漪
        gradBg('#16264d', '#314c7e');
        // 微光繁星点缀
        ctx.fillStyle = 'rgba(255, 248, 220, 0.78)';
        [[18,16,1.2],[34,11,1.0],[62,15,1.3],[88,12,1.1],[96,28,1.0],[24,34,1.0]].forEach(([sx,sy,sr]) => {
          ctx.beginPath(); ctx.arc(x + sx, y + sy, sr, 0, Math.PI * 2); ctx.fill();
        });
        // 远山剪影与幽蓝草坡
        ctx.fillStyle = '#243c58';
        ctx.beginPath();
        ctx.moveTo(x, y + 58); ctx.quadraticCurveTo(x + 36, y + 46, x + 70, y + 56);
        ctx.quadraticCurveTo(x + 92, y + 50, x + w, y + 58);
        ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
        // 主金流星拖尾
        const mg1 = ctx.createLinearGradient(x + 86, y + 14, x + 36, y + 42);
        mg1.addColorStop(0, 'rgba(255, 244, 196, 0.0)');
        mg1.addColorStop(0.65, 'rgba(255, 232, 146, 0.75)');
        mg1.addColorStop(1, '#fffdf0');
        ctx.strokeStyle = mg1; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x + 86, y + 14); ctx.lineTo(x + 36, y + 42); ctx.stroke();
        // 伴生银蓝细流星
        const mg2 = ctx.createLinearGradient(x + 98, y + 26, x + 64, y + 44);
        mg2.addColorStop(0, 'rgba(210, 236, 255, 0.0)');
        mg2.addColorStop(1, '#eef8ff');
        ctx.strokeStyle = mg2; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(x + 98, y + 26); ctx.lineTo(x + 64, y + 44); ctx.stroke();
        // 流星头星芒
        ctx.fillStyle = '#fff9d6';
        ctx.beginPath(); ctx.arc(x + 36, y + 42, 3.2, 0, Math.PI * 2); ctx.fill();
        // 草坡落星星尘涟漪 + 五角星愿微光
        ctx.strokeStyle = 'rgba(255, 224, 128, 0.75)'; ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.ellipse(x + 56, y + 68, 17, 5.2, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 242, 186, 0.48)'; ctx.lineWidth = 1.0;
        ctx.beginPath(); ctx.ellipse(x + 56, y + 68, 25, 7.6, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#ffe27a';
        ctx.beginPath(); ctx.arc(x + 56, y + 66, 3.0, 0, Math.PI * 2); ctx.fill();
      } else if (id === 'morningDewFrost') {
        // 22. 破晓晨露霜晶：粉金破晓天色 + 弧弯青草叶上滚落珍珠晨露与晶透六角霜晶星
        gradBg('#f5c9b8', '#b8dcf0');
        // 破晓淡金地平辉光
        const dg = ctx.createRadialGradient(x + 84, y + 22, 4, x + 84, y + 22, 38);
        dg.addColorStop(0, 'rgba(255, 244, 198, 0.92)');
        dg.addColorStop(1, 'rgba(255, 244, 198, 0)');
        ctx.fillStyle = dg;
        ctx.beginPath(); ctx.arc(x + 84, y + 22, 38, 0, Math.PI * 2); ctx.fill();
        // 柔绿晨光草丘与两片舒展弧弯草叶
        ctx.fillStyle = '#7bb476';
        ctx.beginPath();
        ctx.moveTo(x, y + 64); ctx.quadraticCurveTo(x + 55, y + 54, x + w, y + 66);
        ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#4e8a52'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x + 14, y + 78); ctx.quadraticCurveTo(x + 36, y + 34, x + 66, y + 48); ctx.stroke();
        ctx.strokeStyle = '#62a064'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(x + 48, y + 80); ctx.quadraticCurveTo(x + 70, y + 44, x + 98, y + 56); ctx.stroke();
        // 晶莹珍珠露珠（高光 + 折光底边）
        const drawDew = (dx, dy, r) => {
          const rg = ctx.createRadialGradient(dx - r * 0.3, dy - r * 0.3, 0.6, dx, dy, r);
          rg.addColorStop(0, '#ffffff');
          rg.addColorStop(0.55, '#c4f0ff');
          rg.addColorStop(1, '#72b8d8');
          ctx.fillStyle = rg;
          ctx.beginPath(); ctx.arc(dx, dy, r, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(dx - r * 0.28, dy - r * 0.28, r * 0.28, 0, Math.PI * 2); ctx.fill();
        };
        drawDew(x + 40, y + 46, 7.2);
        drawDew(x + 62, y + 49, 4.6);
        // 右上晶透六角霜晶星
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI;
          ctx.beginPath();
          ctx.moveTo(x + 82 - Math.cos(a) * 9, y + 28 - Math.sin(a) * 9);
          ctx.lineTo(x + 82 + Math.cos(a) * 9, y + 28 + Math.sin(a) * 9);
          ctx.stroke();
        }
      } else if (id === 'sunshowerPrism') {
        // 23. 太阳雨微虹：晴朗暖阳 + 小团白绒雨云洒下金色雨丝 + 贴地水彩七彩微虹与绽放野花
        gradBg('#76b8de', '#f7e0b6');
        // 左上明亮暖阳
        ctx.fillStyle = '#ffe072';
        ctx.beginPath(); ctx.arc(x + 22, y + 20, 10, 0, Math.PI * 2); ctx.fill();
        // 右上软绒小雨云
        ctx.fillStyle = '#f8f6ef';
        [[64,22,12],[78,19,14],[90,24,10]].forEach(([cx,cy,cr]) => {
          ctx.beginPath(); ctx.arc(x + cx, y + cy, cr, 0, Math.PI * 2); ctx.fill();
        });
        // 金色斜织太阳雨丝
        ctx.strokeStyle = 'rgba(255, 232, 134, 0.85)'; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
        for (let r = 0; r < 6; r++) {
          const rx = x + 56 + r * 7.5;
          const ry = y + 32 + (r % 2) * 5;
          ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 4, ry + 16); ctx.stroke();
        }
        // 草坡底景
        ctx.fillStyle = '#7bb868';
        ctx.beginPath();
        ctx.moveTo(x, y + 66); ctx.quadraticCurveTo(x + 55, y + 58, x + w, y + 68);
        ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
        // 贴地半圆七彩微虹
        const pCols = ['#f4847a', '#f7c268', '#8ad68a', '#78c4e8', '#b894e4'];
        for (let k = 0; k < pCols.length; k++) {
          ctx.strokeStyle = pCols[k]; ctx.lineWidth = 2.4;
          ctx.beginPath(); ctx.arc(x + 56, y + 68, 28 - k * 2.6, Math.PI, 0); ctx.stroke();
        }
        // 微虹脚下绽放的水彩小花
        ctx.fillStyle = '#f892b4';
        ctx.beginPath(); ctx.arc(x + 30, y + 67, 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffe478';
        ctx.beginPath(); ctx.arc(x + 82, y + 68, 3.0, 0, Math.PI * 2); ctx.fill();
      } else if (id === 'cloudCascade') {
        // 24. 雪峰翻山云瀑：高寒青空双雪峰 + 越过山鞍倾泻而下的丝绸云瀑 + 翠蓝高山天池
        gradBg('#5e92c2', '#d2e6f2');
        // 东境双尖雪峰轮廓
        ctx.fillStyle = '#6f8ba6';
        ctx.beginPath();
        ctx.moveTo(x + 10, y + 72); ctx.lineTo(x + 42, y + 26); ctx.lineTo(x + 62, y + 40);
        ctx.lineTo(x + 86, y + 14); ctx.lineTo(x + 110, y + 72); ctx.closePath(); ctx.fill();
        // 亮白峰顶积雪
        ctx.fillStyle = '#f6fbff';
        ctx.beginPath();
        ctx.moveTo(x + 74, y + 27); ctx.lineTo(x + 86, y + 14); ctx.lineTo(x + 98, y + 32);
        ctx.lineTo(x + 86, y + 28); ctx.closePath(); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x + 34, y + 37); ctx.lineTo(x + 42, y + 26); ctx.lineTo(x + 50, y + 36);
        ctx.closePath(); ctx.fill();
        // 翻越垭口顺坡倾泻的丝绸白柔云瀑
        ctx.strokeStyle = 'rgba(255, 253, 248, 0.90)'; ctx.lineWidth = 7.5; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x + 80, y + 26); ctx.quadraticCurveTo(x + 60, y + 36, x + 46, y + 58);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 253, 250, 0.88)';
        [[72,32,9],[60,40,10],[48,50,11],[38,58,10],[56,56,9]].forEach(([cx,cy,cr]) => {
          ctx.beginPath(); ctx.arc(x + cx, y + cy, cr, 0, Math.PI * 2); ctx.fill();
        });
        // 池底翠蓝高山天池
        ctx.fillStyle = '#5ab8cc';
        ctx.beginPath(); ctx.ellipse(x + 48, y + 71, 34, 8.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(x + 28, y + 70); ctx.lineTo(x + 64, y + 70); ctx.stroke();
      } else {
        // 16. winterRime: 霜窗冰柱雾凇（深冬蓝暮 + 银白雾凇松枝 + 挂满冰柱与霜花的暖光小屋窗）
        gradBg('#263f6a', '#648cb4');
        // 左侧银霜雾凇松树剪影
        ctx.fillStyle = '#365868';
        ctx.beginPath(); ctx.moveTo(x + 12, y + 76); ctx.lineTo(x + 30, y + 22); ctx.lineTo(x + 48, y + 76); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#e8f8ff'; ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x + 30, y + 22); ctx.lineTo(x + 19, y + 48);
        ctx.moveTo(x + 30, y + 22); ctx.lineTo(x + 41, y + 48);
        ctx.moveTo(x + 21, y + 54); ctx.lineTo(x + 14, y + 66);
        ctx.moveTo(x + 39, y + 54); ctx.lineTo(x + 46, y + 66);
        ctx.stroke();
        // 右侧农舍暖光霜窗与晶莹檐冰
        ctx.fillStyle = '#4a424c'; ctx.fillRect(x + 56, y + 36, 42, 42);
        ctx.fillStyle = '#ffe284'; ctx.fillRect(x + 66, y + 48, 22, 18);
        // 窗棂四角冰霜
        ctx.strokeStyle = '#eefaff'; ctx.lineWidth = 1.6;
        ctx.strokeRect(x + 66, y + 48, 22, 18);
        ctx.beginPath(); ctx.moveTo(x + 77, y + 48); ctx.lineTo(x + 77, y + 66); ctx.moveTo(x + 66, y + 57); ctx.lineTo(x + 88, y + 57); ctx.stroke();
        // 屋檐积雪与垂挂发光冰柱
        ctx.fillStyle = '#f4fbff'; ctx.fillRect(x + 52, y + 31, 50, 7);
        for (let k = 0; k < 5; k++) {
          const ix = x + 58 + k * 9.5;
          const il = 8 + (k % 2) * 5;
          ctx.fillStyle = '#d4f2ff';
          ctx.beginPath(); ctx.moveTo(ix - 2, y + 38); ctx.lineTo(ix + 2, y + 38); ctx.lineTo(ix, y + 38 + il); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#fff2b0';
          ctx.beginPath(); ctx.arc(ix, y + 38 + il - 1, 1.4, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.WonderJournal = WonderJournal;
})(window);
