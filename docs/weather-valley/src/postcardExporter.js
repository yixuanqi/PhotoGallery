// postcardExporter.js — v1.3 博物馆级冷压水彩明信片合成与本地 PNG 一键导出（纯净无 HUD 采样 / 自动盖章最新奇观邮票 / 实时气象季节小徽标）
(function (global) {
  'use strict';

  const Art = global.WeatherValley.ArtKit;

  class PostcardExporter {
    constructor(renderer, sim, journal, wonders, finale) {
      this.renderer = renderer;
      this.sim = sim;
      this.journal = journal;
      this.wonders = wonders;
      this.finale = finale;
      this.lastCanvas = null;
    }

    /** 合成一张 1600×1060 冷压水彩明信片画布（支持自定义题签，零 CORS） */
    composePostcard(customCaption = '') {
      const W = 1600;
      const H = 1060;
      const card = document.createElement('canvas');
      card.width = W;
      card.height = H;
      const ctx = card.getContext('2d');

      // 1) 暖象牙冷压棉纸明信片底色
      const bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#fffdf6');
      bg.addColorStop(0.55, '#f8f1e1');
      bg.addColorStop(1, '#efe4cc');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // 叠入冷压水彩纸肌理
      if (this.renderer && this.renderer.backdrop && this.renderer.backdrop.paperPattern) {
        ctx.save();
        ctx.globalCompositeOperation = 'multiply';
        ctx.globalAlpha = 0.24;
        ctx.fillStyle = this.renderer.backdrop.paperPattern;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }

      // 2) 采集纯净无 HUD 电影宽画幅山谷画面（1488 × 838，居中嵌入明信片上部）
      const frameX = 56;
      const frameY = 48;
      const frameW = 1488;
      const frameH = 838;

      const snapCanvas = document.createElement('canvas');
      snapCanvas.width = frameW;
      snapCanvas.height = frameH;
      const snapCtx = snapCanvas.getContext('2d', { alpha: false });
      this.renderer.renderCleanSnapshot(snapCtx, frameW, frameH);

      // 画面内阴影与暖棕细画框
      ctx.save();
      ctx.shadowColor = 'rgba(64, 48, 32, 0.16)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 4;
      ctx.fillStyle = '#fffdf8';
      ctx.fillRect(frameX - 3, frameY - 3, frameW + 6, frameH + 6);
      ctx.restore();

      ctx.drawImage(snapCanvas, frameX, frameY, frameW, frameH);

      ctx.strokeStyle = 'rgba(116, 94, 70, 0.34)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(frameX, frameY, frameW, frameH);

      // 外缘极淡手工压痕装饰框
      ctx.strokeStyle = 'rgba(136, 114, 88, 0.20)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(20, 20, W - 40, H - 40);

      // 3) 明信片底部典雅留白手账页脚 (y = 886..1060)
      const footY = 966;

      // 左侧：典雅手写衬线落款 + 实时气象/四季象形小徽章
      ctx.save();
      ctx.fillStyle = '#5a4939';
      ctx.font = '600 28px Georgia, "Times New Roman", "Songti SC", serif';
      ctx.letterSpacing = '4px';
      ctx.fillText('WEATHER VALLEY', frameX + 6, footY - 8);

      ctx.fillStyle = 'rgba(112, 92, 72, 0.72)';
      ctx.font = '500 15px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      const now = new Date();
      const dateStr = `${now.getFullYear()} · ${String(now.getMonth() + 1).padStart(2, '0')} · ${String(now.getDate()).padStart(2, '0')}`;
      ctx.fillText(`微气候山谷手绘明信片   ·   ${dateStr}   ·   v1.9.8`, frameX + 8, footY + 22);

      // 手绘气象与四季象形小徽标（纯图标记录此刻天色与季节）
      this.drawPostcardWeatherGlyphs(ctx, frameX + 412, footY - 2);
      // 可选：TRAE Agent 或玩家自定义水彩明信片诗意题签
      if (customCaption && typeof customCaption === 'string') {
        const cap = customCaption.trim().slice(0, 38);
        if (cap) {
          ctx.fillStyle = 'rgba(90, 72, 54, 0.86)';
          ctx.font = 'italic 500 18px "Songti SC", "STSong", "Noto Serif SC", Georgia, serif';
          ctx.fillText(`「${cap}」`, frameX + 545, footY + 6);
        }
      }
      ctx.restore();

      // 中央手绘明信片虚线分割
      ctx.save();
      ctx.strokeStyle = 'rgba(128, 106, 82, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(W * 0.65, 916);
      ctx.lineTo(W * 0.65, 1022);
      ctx.stroke();
      ctx.setLineDash([]);

      // 中右区 3 条优雅空白明信片横线
      ctx.strokeStyle = 'rgba(128, 106, 82, 0.24)';
      ctx.lineWidth = 1.1;
      for (let l = 0; l < 3; l++) {
        const ly = 936 + l * 32;
        ctx.beginPath();
        ctx.moveTo(W * 0.68, ly);
        ctx.lineTo(W - 235, ly);
        ctx.stroke();
      }
      ctx.restore();

      // 右下角：贴上玩家最近解锁的 1 枚彩色齿孔奇观水彩邮票 + 圆形朱红邮戳波纹！
      this.drawPostcardStampAndPostmark(ctx, W - 188, 904, dateStr);

      this.lastCanvas = card;
      return card;
    }

    drawPostcardWeatherGlyphs(ctx, x, y) {
      const sim = this.sim;
      ctx.save();
      ctx.translate(x, y);

      // 徽标 1：昼夜天色（暖阳 / 落日 / 星月 / 极光）
      const drawBadgeCircle = (bx) => {
        ctx.fillStyle = 'rgba(255, 252, 242, 0.85)';
        ctx.strokeStyle = 'rgba(122, 98, 72, 0.30)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(bx, 0, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      };

      drawBadgeCircle(0);
      if (this.wonders && this.wonders.auroraAlpha > 0.35) {
        // 极光星夜徽标
        ctx.fillStyle = '#38588c';
        ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#7ef2c8';
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(-7, 3); ctx.quadraticCurveTo(0, -7, 7, -1); ctx.stroke();
      } else if (sim.nightFactor > 0.5) {
        // 星月徽标
        ctx.fillStyle = '#e8c868';
        ctx.beginPath(); ctx.arc(-1, 0, 7.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fffdf4';
        ctx.beginPath(); ctx.arc(3, -2, 6.2, 0, Math.PI * 2); ctx.fill();
      } else if (sim.duskFactor > 0.45) {
        // 晚霞落日徽标
        ctx.fillStyle = '#eb8454';
        ctx.beginPath(); ctx.arc(0, 2, 7.5, Math.PI, 0); ctx.fill();
        ctx.strokeStyle = '#c46c44';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(-9, 3); ctx.lineTo(9, 3); ctx.stroke();
      } else {
        // 暖阳徽标
        ctx.fillStyle = '#f2b844';
        ctx.beginPath(); ctx.arc(0, 0, 5.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#f2b844';
        ctx.lineWidth = 1.5;
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 8, Math.sin(a) * 8);
          ctx.lineTo(Math.cos(a) * 11, Math.sin(a) * 11);
          ctx.stroke();
        }
      }

      // 徽标 2：降水/晴风状态
      drawBadgeCircle(48);
      if (sim.snowflakes.length > 15) {
        ctx.strokeStyle = '#6da8d4';
        ctx.lineWidth = 1.6;
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI;
          ctx.beginPath();
          ctx.moveTo(48 - Math.cos(a) * 8, -Math.sin(a) * 8);
          ctx.lineTo(48 + Math.cos(a) * 8, Math.sin(a) * 8);
          ctx.stroke();
        }
      } else if (sim.rainAudioLevel > 0.18) {
        ctx.fillStyle = '#5ca8d6';
        ctx.beginPath();
        ctx.moveTo(48, -8); ctx.quadraticCurveTo(55, 1, 48, 8); ctx.quadraticCurveTo(41, 1, 48, -8);
        ctx.fill();
      } else {
        // 微风双弧
        ctx.strokeStyle = '#5ea4b2';
        ctx.lineWidth = 1.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(40, -2.5); ctx.quadraticCurveTo(48, -7, 55, -2.5);
        ctx.moveTo(41, 3.5);  ctx.quadraticCurveTo(49, 0, 56, 3.5);
        ctx.stroke();
      }

      // 徽标 3：当前季节小印记（春花 / 夏叶 / 秋枫 / 冬雪）
      drawBadgeCircle(96);
      const s = this.wonders ? this.wonders.season : 0.6;
      if (s < 1.0) {
        // 春樱粉花
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2;
          ctx.fillStyle = '#f2a4b8';
          ctx.beginPath(); ctx.arc(96 + Math.cos(a) * 4.5, Math.sin(a) * 4.5, 3.0, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = '#fce078';
        ctx.beginPath(); ctx.arc(96, 0, 2.2, 0, Math.PI * 2); ctx.fill();
      } else if (s < 2.0) {
        // 夏绿嫩叶
        ctx.fillStyle = '#72b45e';
        ctx.beginPath();
        ctx.moveTo(88, 5); ctx.quadraticCurveTo(96, -10, 105, -5); ctx.quadraticCurveTo(100, 9, 88, 5);
        ctx.fill();
      } else if (s < 3.0) {
        // 金秋暖红叶
        ctx.fillStyle = '#df7844';
        ctx.beginPath();
        ctx.moveTo(88, 5); ctx.quadraticCurveTo(96, -10, 105, -5); ctx.quadraticCurveTo(100, 9, 88, 5);
        ctx.fill();
      } else {
        // 银冬冰晶
        ctx.fillStyle = '#8cc2e6';
        ctx.beginPath();
        ctx.moveTo(96, -9); ctx.lineTo(102, 0); ctx.lineTo(96, 9); ctx.lineTo(90, 0); ctx.closePath();
        ctx.fill();
      }

      // 徽标 4（v1.7.5）：若当前山谷已演进出避雷铜针或四维气候风貌，额外压印一枚专属气候纪念小印章！
      const cl = this.sim && this.sim.climate;
      if (cl) {
        let bestAxis = null;
        let bestVal = 0.45;
        const axes = ['sunny', 'wet', 'windy', 'cold'];
        for (let i = 0; i < axes.length; i++) {
          const val = cl.getAdaptation(axes[i]);
          if (val > bestVal) { bestVal = val; bestAxis = axes[i]; }
        }
        let bestCombo = null;
        let bestComboVal = 0.45;
        if (cl.getComboAdaptation) {
          const combos = ['sunnyWet', 'coldSunny', 'windyWet', 'coldWindy'];
          for (let i = 0; i < combos.length; i++) {
            const cv = cl.getComboAdaptation(combos[i]);
            if (cv > bestComboVal) { bestComboVal = cv; bestCombo = combos[i]; }
          }
        }
        if (bestCombo) {
          drawBadgeCircle(144);
          if (bestCombo === 'sunnyWet') {
            // 玻璃温室拱顶小徽章
            ctx.fillStyle = 'rgba(164, 228, 224, 0.72)';
            ctx.strokeStyle = '#6c9c8c'; ctx.lineWidth = 1.3;
            ctx.beginPath(); ctx.arc(144, 2, 7.5, Math.PI, 0); ctx.lineTo(151.5, 6); ctx.lineTo(136.5, 6); ctx.closePath();
            ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#f2829b';
            ctx.beginPath(); ctx.arc(144, 0, 2.2, 0, Math.PI * 2); ctx.fill();
          } else if (bestCombo === 'coldSunny') {
            // 温泉热汽小徽章
            ctx.fillStyle = '#62cbd0';
            ctx.beginPath(); ctx.ellipse(144, 5, 8.5, 3.6, 0, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#7ca8c4'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
            for (let s = -1; s <= 1; s++) {
              ctx.beginPath(); ctx.moveTo(144 + s * 4, 1); ctx.quadraticCurveTo(144 + s * 4 - 1.5, -3, 144 + s * 4 + 1, -7); ctx.stroke();
            }
          } else {
            // 祈风木铃小徽章
            ctx.fillStyle = '#d49a56';
            ctx.beginPath(); ctx.arc(144, -2, 4.8, Math.PI, 0); ctx.lineTo(149.5, 3); ctx.lineTo(138.5, 3); ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#dc684e'; ctx.fillRect(142.5, 3, 3, 6);
          }
        } else if (bestAxis || cl.lightningTamed) {
          drawBadgeCircle(144);
          if (bestAxis === 'sunny') {
            // 追日向日葵小徽章
            for (let p = 0; p < 8; p++) {
              const a = (p / 8) * Math.PI * 2;
              ctx.fillStyle = '#f8c83c';
              ctx.beginPath(); ctx.arc(144 + Math.cos(a) * 5.2, Math.sin(a) * 5.2, 2.3, 0, Math.PI * 2); ctx.fill();
            }
            ctx.fillStyle = '#6c4020';
            ctx.beginPath(); ctx.arc(144, 0, 3.6, 0, Math.PI * 2); ctx.fill();
          } else if (bestAxis === 'wet') {
            // 红铜雨链花杯徽章
            ctx.fillStyle = '#d07d46';
            ctx.beginPath();
            ctx.moveTo(138, -5); ctx.lineTo(150, -5); ctx.quadraticCurveTo(147, 5, 144, 7); ctx.quadraticCurveTo(141, 5, 138, -5);
            ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#7ac8d4';
            ctx.beginPath(); ctx.arc(144, 8.5, 2.2, 0, Math.PI * 2); ctx.fill();
          } else if (bestAxis === 'windy') {
            // 四叶小风车徽章
            const cols = ['#ea7a58', '#5ba4be', '#efb94e', '#7bb468'];
            for (let k = 0; k < 4; k++) {
              ctx.save(); ctx.translate(144, 0); ctx.rotate(k * Math.PI * 0.5 + 0.35);
              ctx.fillStyle = cols[k];
              ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(8, -2); ctx.lineTo(4, 4); ctx.closePath(); ctx.fill();
              ctx.restore();
            }
          } else if (bestAxis === 'cold') {
            // 霜窗六角冰花徽章
            ctx.strokeStyle = '#68a6d4'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
            for (let k = 0; k < 3; k++) {
              const a = (k / 3) * Math.PI;
              ctx.beginPath();
              ctx.moveTo(144 - Math.cos(a) * 8, -Math.sin(a) * 8);
              ctx.lineTo(144 + Math.cos(a) * 8, Math.sin(a) * 8);
              ctx.stroke();
            }
          } else {
            // 红铜避雷针徽章
            ctx.strokeStyle = '#c8783e'; ctx.lineWidth = 2.0; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(144, 9); ctx.lineTo(144, -8); ctx.stroke();
            ctx.fillStyle = '#f5ca5c';
            ctx.beginPath(); ctx.arc(144, -4, 3.2, 0, Math.PI * 2); ctx.fill();
          }
        }
      }

      // 徽标 5（v1.9.4）：若已陪伴山谷走过完整四季年轮，轻印一枚极简同心年轮花环微标
      if (this.wonders && this.wonders.completedYears > 0) {
        const ringX = (cl && (cl.lightningTamed || ['sunny', 'wet', 'windy', 'cold'].some((k) => cl.getAdaptation(k) > 0.45) || (cl.getComboAdaptation && ['sunnyWet', 'coldSunny', 'windyWet', 'coldWindy'].some((k) => cl.getComboAdaptation(k) > 0.45)))) ? 192 : 144;
        drawBadgeCircle(ringX);
        ctx.strokeStyle = '#7ea264';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(ringX, 0, 9.5, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(180, 128, 72, 0.65)';
        ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.arc(ringX, 0, 5.2, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#df6c52';
        for (let k = 0; k < Math.min(4, this.wonders.completedYears); k++) {
          const a = (k / 4) * Math.PI * 2 - Math.PI * 0.5;
          ctx.beginPath(); ctx.arc(ringX + Math.cos(a) * 9.5, Math.sin(a) * 9.5, 1.8, 0, Math.PI * 2); ctx.fill();
        }
      }

      ctx.restore();
    }

    drawPostcardStampAndPostmark(ctx, sx, sy, dateStr) {
      let stampCanvas = null;
      if (this.journal) {
        const pickId =
          (this.journal.lastUnlockedId && this.journal.unlocked[this.journal.lastUnlockedId])
            ? this.journal.lastUnlockedId
            : Object.keys(this.journal.unlocked)[0] || 'rainbow';
        stampCanvas = this.journal.unlocked[pickId]
          ? this.journal.stampCanvases[pickId]
          : this.journal.stampCanvases.rainbow;
      }

      ctx.save();
      if (stampCanvas) {
        ctx.save();
        ctx.translate(sx + 68, sy + 55);
        ctx.rotate(0.035);
        ctx.shadowColor = 'rgba(56, 42, 28, 0.22)';
        ctx.shadowBlur = 8;
        ctx.shadowOffsetY = 3;
        ctx.drawImage(stampCanvas, -68, -55, 136, 110);
        ctx.restore();
      }

      // 叠加一枚复古朱红圆形邮戳与波浪戳印
      ctx.save();
      ctx.translate(sx - 4, sy + 58);
      ctx.rotate(-0.18);
      ctx.strokeStyle = 'rgba(182, 84, 62, 0.46)';
      ctx.fillStyle = 'rgba(182, 84, 62, 0.56)';
      ctx.lineWidth = 1.6;

      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, Math.PI * 2);
      ctx.stroke();

      ctx.font = '700 9.5px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('VALLEY POST', 0, -8);
      ctx.font = '600 9px monospace';
      ctx.fillText(dateStr.replace(/\s+/g, ''), 0, 6);
      const countTxt = this.journal ? `${this.journal.getUnlockedCount()} / ${this.journal.defs.length}` : '24 · v1.9.8';
      ctx.fillText(countTxt, 0, 19);

      // 左侧 3 条经典波浪邮戳线
      ctx.lineWidth = 1.25;
      for (let w = -1; w <= 1; w++) {
        const wy = w * 8;
        ctx.beginPath();
        ctx.moveTo(-78, wy);
        ctx.quadraticCurveTo(-66, wy - 4, -56, wy);
        ctx.quadraticCurveTo(-46, wy + 4, -38, wy);
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore();
    }

    /** 触发明信片下载：TRAE MCP App 环境下优先走 Host ui/download-file，否则降级浏览器直接下载 */
    async downloadLastPostcard(customCaption = '') {
      const card = this.lastCanvas || this.composePostcard(customCaption);
      const now = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const fname = `weather-valley-postcard-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.png`;

      const bridge = global.WeatherValley && global.WeatherValley.traeBridge;
      if (bridge && typeof bridge.downloadPostcardCanvas === 'function') {
        try {
          const handled = await bridge.downloadPostcardCanvas(card, fname, customCaption);
          if (handled) return true;
        } catch (e) {}
      }

      const link = document.createElement('a');
      link.download = fname;
      link.href = card.toDataURL('image/png');
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return true;
    }
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.PostcardExporter = PostcardExporter;
})(window);
