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

    load() {
      try {
        const raw = window.localStorage && window.localStorage.getItem(STORAGE_KEY);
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
        // file:// 或隐私模式安全静默忽略
      }
    }

    save() {
      try {
        if (window.localStorage) {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.keys(this.unlocked)));
        }
      } catch (e) {
        // 静默忽略
      }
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
    renderToastScreen(ctx, viewW) {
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

      const cx = viewW * 0.5;
      const cy = 54 + (1 - enter) * -18;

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
        ctx.filter = 'grayscale(92%) opacity(0.38) contrast(0.85)';
      }
      this.paintStampArtwork(ctx, id, ix, iy, iw, ih);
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
      } else {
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
      }
    }
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.WonderJournal = WonderJournal;
})(window);
