// nightAtmosphere.js — v0.8 昼夜光影与星夜生态（繁星银河流星 / 可拖拽珍珠明月 / 村落暖光灯火 / 仲夏萤火虫 / 退潮贝壳潮池）
(function (global) {
  'use strict';

  const Art = global.WeatherValley.ArtKit;
  const { clamp, lerp, smoothstep, hash1 } = Art;

  class NightAtmosphere {
    constructor(sim, villageLife, ecology, eastern, wonders) {
      this.sim = sim;
      this.village = villageLife;
      this.ecology = ecology;
      this.eastern = eastern || null;
      this.wonders = wonders || null;
      this.w = sim.w;
      this.h = sim.h;

      // 1) 屏幕空间繁星（145 颗冷暖微烁星辰）
      this.stars = [];
      for (let i = 0; i < 145; i++) {
        const warm = i % 5 === 0;
        const blue = i % 7 === 0;
        this.stars.push({
          nx: hash1(i * 11.7 + 0.3),
          ny: hash1(i * 23.1 + 1.9) * 0.64,
          r: 0.75 + hash1(i * 5.9) * 1.55,
          phase: hash1(i * 17.3) * Math.PI * 2,
          speed: 1.4 + hash1(i * 7.1) * 2.6,
          color: warm ? [255, 236, 198] : blue ? [204, 228, 255] : [252, 253, 255],
        });
      }

      // 偶尔划过夜空的温柔流星
      this.shootingStar = null;
      this._shootTimer = 5.0;

      // 2) 48 只仲夏草坡萤火虫（在草丘、溪岸、麦田与林缘自在飞舞）
      this.fireflies = [];
      for (let i = 0; i < 48; i++) {
        const homeX = 760 + hash1(i * 13.7) * 2320;
        const baseY = sim.getGroundY(homeX) + 8 + hash1(i * 19.3) * 110;
        this.fireflies.push({
          x: homeX,
          y: baseY,
          homeX,
          homeY: baseY,
          phase: hash1(i * 7.9) * Math.PI * 2,
          pulseSpeed: 1.8 + hash1(i * 3.1) * 2.2,
          driftR: 26 + hash1(i * 11.1) * 44,
          r: 1.8 + hash1(i * 5.3) * 1.4,
        });
      }

      // 3) 退潮时显露在湿沙滩上的贝壳、海星与潮间带水洼
      this.tideTreasures = [
        { x: 598, y: 760, kind: 'pool', rx: 20, ry: 6.5 },
        { x: 586, y: 848, kind: 'pool', rx: 24, ry: 7.5 },
        { x: 616, y: 774, kind: 'shell', color: '#f7dce2', rot: 0.3 },
        { x: 604, y: 834, kind: 'starfish', color: '#e67c5c', rot: -0.2 },
        { x: 622, y: 886, kind: 'shell', color: '#f6ebd2', rot: -0.4 },
        { x: 592, y: 904, kind: 'starfish', color: '#eb9462', rot: 0.6 },
        { x: 612, y: 748, kind: 'shell', color: '#dcecf4', rot: 0.5 },
      ];
    }

    reset() {
      this.shootingStar = null;
      this._shootTimer = 5.0;
    }

    update(dt) {
      const sim = this.sim;
      const t = sim.time;

      // 1) 更新萤火虫柔美飞舞轨迹
      if (sim.nightFactor > 0.10 || sim.duskFactor > 0.35) {
        const windDrift = clamp(sim.wind * 0.045, -14, 14);
        for (let i = 0; i < this.fireflies.length; i++) {
          const f = this.fireflies[i];
          f.x = f.homeX + Math.sin(t * 0.65 + f.phase) * f.driftR + windDrift;
          f.y = f.homeY + Math.cos(t * 0.95 + f.phase * 1.3) * 18 - 10;
        }
      }

      // 2) 星夜偶发流星
      if (sim.nightFactor > 0.65 && sim.rainAudioLevel < 0.35) {
        if (!this.shootingStar) {
          this._shootTimer -= dt;
          if (this._shootTimer <= 0) {
            this._shootTimer = 7.0 + Math.random() * 9.0;
            this.shootingStar = {
              x: 0.20 + Math.random() * 0.65,
              y: 0.06 + Math.random() * 0.24,
              vx: (Math.random() < 0.5 ? 1 : -1) * (0.28 + Math.random() * 0.16),
              vy: 0.14 + Math.random() * 0.08,
              life: 0.72,
              maxLife: 0.72,
            };
          }
        } else {
          const ss = this.shootingStar;
          ss.life -= dt;
          ss.x += ss.vx * dt;
          ss.y += ss.vy * dt;
          if (ss.life <= 0) this.shootingStar = null;
        }
      } else {
        this.shootingStar = null;
      }
    }

    // ==================== 屏幕空间夜空繁星与黄昏地平线辉光 ====================

    renderStarfieldScreen(ctx, viewW, viewH) {
      const nf = this.sim.nightFactor;
      const stormDim = 1 - clamp(this.sim.rainAudioLevel * 0.75, 0, 0.72);
      const starVis = smoothstep(0.22, 0.85, nf) * stormDim;
      if (starVis < 0.02) return;

      const t = this.sim.time;
      ctx.save();

      // 极淡的斜向银河水彩光带
      ctx.save();
      ctx.translate(viewW * 0.56, viewH * 0.24);
      ctx.rotate(-0.34);
      const mwGrad = ctx.createRadialGradient(0, 0, 12, 0, 0, viewW * 0.42);
      mwGrad.addColorStop(0, `rgba(182, 206, 246, ${(starVis * 0.14).toFixed(3)})`);
      mwGrad.addColorStop(0.5, `rgba(154, 180, 232, ${(starVis * 0.06).toFixed(3)})`);
      mwGrad.addColorStop(1, 'rgba(154, 180, 232, 0)');
      ctx.fillStyle = mwGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, viewW * 0.46, viewH * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 繁星闪烁
      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        const tw = 0.45 + 0.55 * Math.sin(t * s.speed + s.phase);
        const a = starVis * tw * 0.92;
        ctx.fillStyle = `rgba(${s.color[0]}, ${s.color[1]}, ${s.color[2]}, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.nx * viewW, s.ny * viewH, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 温柔流星划痕
      if (this.shootingStar) {
        const ss = this.shootingStar;
        const a = Math.sin((ss.life / ss.maxLife) * Math.PI) * starVis;
        const hx = ss.x * viewW;
        const hy = ss.y * viewH;
        const tx = hx - ss.vx * viewW * 0.18;
        const ty = hy - ss.vy * viewH * 0.18;
        const sg = ctx.createLinearGradient(hx, hy, tx, ty);
        sg.addColorStop(0, `rgba(255, 253, 240, ${(a * 0.95).toFixed(3)})`);
        sg.addColorStop(1, 'rgba(200, 224, 255, 0)');
        ctx.strokeStyle = sg;
        ctx.lineWidth = 2.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.lineTo(tx, ty);
        ctx.stroke();
      }

      ctx.restore();
    }

    /** 黄昏/破晓地平线火烧云柔光带 */
    renderDuskHorizonGlow(ctx, viewW, viewH) {
      const df = this.sim.duskFactor;
      if (df < 0.03) return;

      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const grad = ctx.createLinearGradient(0, viewH * 0.25, 0, viewH * 0.88);
      grad.addColorStop(0, 'rgba(255, 138, 92, 0)');
      grad.addColorStop(0.55, `rgba(255, 152, 96, ${(df * 0.22).toFixed(3)})`);
      grad.addColorStop(1, `rgba(255, 206, 126, ${(df * 0.30).toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, viewH * 0.25, viewW, viewH * 0.65);
      ctx.restore();
    }

    // ==================== 1.0x 世界空间明月、退潮贝壳、夜幕色调、灯火与萤火虫 ====================

    /** 可拖拽的珍珠银明月（含细腻月海斑纹、光晕与抓握虚圈） */
    renderMoon(ctx) {
      const m = this.sim.moon;
      const vis = smoothstep(0.12, 0.55, this.sim.nightFactor);
      if (vis < 0.02 || m.y > 760) return;

      ctx.save();
      ctx.globalAlpha = vis;

      // 银蓝月晕大气散射
      const glowR = m.r * (m.grabbed ? 5.6 : 4.5);
      const glow = ctx.createRadialGradient(m.x, m.y, m.r * 0.25, m.x, m.y, glowR);
      glow.addColorStop(0, 'rgba(246, 248, 255, 0.85)');
      glow.addColorStop(0.26, 'rgba(202, 222, 252, 0.36)');
      glow.addColorStop(0.60, 'rgba(156, 186, 236, 0.10)');
      glow.addColorStop(1, 'rgba(156, 186, 236, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(m.x, m.y, glowR, 0, Math.PI * 2);
      ctx.fill();

      // 温润珍珠满月本体
      ctx.translate(m.x, m.y);
      const r = m.r * (m.grabbed ? 1.08 : 1.0);
      const disc = ctx.createRadialGradient(-r * 0.22, -r * 0.22, 2, 0, 0, r);
      disc.addColorStop(0, '#fffff8');
      disc.addColorStop(0.72, '#f4f2df');
      disc.addColorStop(1, '#d8dddc');
      ctx.fillStyle = disc;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      // 几处柔和淡蓝灰水彩月海（轻雅不显脏）
      ctx.fillStyle = 'rgba(158, 170, 188, 0.22)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.24, -r * 0.14, r * 0.26, r * 0.20, 0.3, 0, Math.PI * 2);
      ctx.ellipse(r * 0.22, r * 0.18, r * 0.22, r * 0.16, -0.4, 0, Math.PI * 2);
      ctx.ellipse(r * 0.12, -r * 0.32, r * 0.14, r * 0.11, 0.1, 0, Math.PI * 2);
      ctx.fill();

      // 抓握拖拽月亮时的柔和银白虚圈
      if (m.grabbed) {
        ctx.strokeStyle = 'rgba(232, 242, 255, 0.65)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.38, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }

    /** 退潮时露出的潮间带小水洼、贝壳与小红海星 */
    renderIntertidalTreasures(ctx) {
      // 当 tideOffset > 1.5（退潮）时平滑显现
      const reveal = smoothstep(1.5, 9.5, this.sim.tideOffset);
      if (reveal < 0.03) return;

      ctx.save();
      ctx.globalAlpha = reveal;
      for (let i = 0; i < this.tideTreasures.length; i++) {
        const tr = this.tideTreasures[i];
        if (tr.kind === 'pool') {
          const g = ctx.createRadialGradient(tr.x, tr.y, 2, tr.x, tr.y, tr.rx);
          g.addColorStop(0, this.sim.nightFactor > 0.4 ? 'rgba(146, 186, 224, 0.52)' : 'rgba(126, 206, 214, 0.50)');
          g.addColorStop(1, 'rgba(126, 206, 214, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(tr.x, tr.y, tr.rx, tr.ry, -0.1, 0, Math.PI * 2);
          ctx.fill();
        } else if (tr.kind === 'shell') {
          ctx.save();
          ctx.translate(tr.x, tr.y);
          ctx.rotate(tr.rot);
          ctx.fillStyle = tr.color;
          ctx.strokeStyle = 'rgba(112, 92, 74, 0.48)';
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.arc(0, 0, 4.4, Math.PI, 0);
          ctx.lineTo(0, 3.2);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        } else if (tr.kind === 'starfish') {
          ctx.save();
          ctx.translate(tr.x, tr.y);
          ctx.rotate(tr.rot);
          ctx.fillStyle = tr.color;
          ctx.beginPath();
          for (let k = 0; k < 10; k++) {
            const ang = (k / 10) * Math.PI * 2;
            const rad = k % 2 === 0 ? 5.6 : 2.3;
            const px = Math.cos(ang) * rad;
            const py = Math.sin(ang) * rad * 0.72;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }
      ctx.restore();
    }

    /** 覆盖整座山谷的黄昏暖橘 / 星夜靛蓝柔光水彩滤镜（在灯火之前绘制，保证灯火耀眼通透！） */
    renderWorldMoodWash(ctx, viewW, viewH) {
      const df = this.sim.duskFactor;
      const nf = this.sim.nightFactor;

      if (df > 0.02) {
        ctx.save();
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = `rgba(255, 198, 152, ${(df * 0.34).toFixed(3)})`;
        ctx.fillRect(0, 0, viewW, viewH);
        ctx.restore();
      }

      if (nf > 0.02) {
        ctx.save();
        ctx.globalCompositeOperation = 'multiply';
        // 宫崎骏靛青月夜色调（绝不使用死黑，保留青蓝水彩层次感）
        ctx.fillStyle = `rgba(62, 82, 134, ${(nf * 0.64).toFixed(3)})`;
        ctx.fillRect(0, 0, viewW, viewH);
        ctx.restore();
      }
    }

    /** 村落所有窗户、码头灯笼、商船舱灯、钟楼与路灯在黄昏/星夜自动亮起的温暖光晕 */
    renderVillageLights(ctx) {
      const sim = this.sim;
      const lm = sim.config.landmarks;
      const lightLevel = clamp(sim.duskFactor * 0.52 + sim.nightFactor * 1.0, 0, 1);
      if (lightLevel < 0.04) return;

      const t = sim.time;
      const flicker = 0.94 + 0.06 * Math.sin(t * 7.2);
      const glow = lightLevel * flicker;

      const drawWarmPool = (x, y, r, strength = 0.65) => {
        const g = ctx.createRadialGradient(x, y, 2, x, y, r);
        g.addColorStop(0, `rgba(255, 240, 168, ${(glow * strength).toFixed(3)})`);
        g.addColorStop(0.45, `rgba(255, 206, 108, ${(glow * strength * 0.42).toFixed(3)})`);
        g.addColorStop(1, 'rgba(255, 192, 92, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      };

      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      // 1) 主红瓦农舍双窗 + 门前暖灯溢出
      const hy = sim.getGroundY(lm.cottageX) + 10;
      drawWarmPool(lm.cottageX - 21.5, hy - 22, 34, 0.72);
      drawWarmPool(lm.cottageX + 21.5, hy - 22, 34, 0.72);
      drawWarmPool(lm.cottageX, hy - 6, 48, 0.34);

      // 2) 木谷仓阁楼暖窗
      const by = sim.getGroundY(lm.barnX) + 12;
      drawWarmPool(lm.barnX, by - 35, 26, 0.50);

      // 3) 大风车圆阁窗
      const wy = sim.getGroundY(lm.windmillX) + 10;
      drawWarmPool(lm.windmillX, wy - 41, 32, 0.65);

      // 4) 木栈码头挂灯（夜里把海面照出一片温柔碎金）
      const pierBaseY = sim.getBaseSeaY() - 12;
      drawWarmPool(lm.pierX - 60, pierBaseY - 12, 42, 0.78);
      drawWarmPool(lm.pierX - 60, sim.getSeaY() + 12, 34, 0.32);

      // 5) Lv.1 烘焙小屋大橱窗（夜里格外诱人！）
      if (this.village && this.village.buildProgress.bakery >= 0.92) {
        const bky = sim.getGroundY(lm.bakeryX) + 8;
        drawWarmPool(lm.bakeryX + 11, bky - 14, 42, 0.78);
      }

      // 6) Lv.2 红白海岸灯塔灯室强光晕
      if (this.village && this.village.buildProgress.lighthouse >= 0.92) {
        const lhy = sim.getGroundY(lm.lighthouseX) + 6;
        drawWarmPool(lm.lighthouseX, lhy - 103, 52, 0.88);
      }

      // 7) Lv.2 丰收集棚挂灯
      if (this.village && this.village.buildProgress.stall >= 0.92) {
        const sy = sim.getGroundY(lm.stallX) + 48;
        drawWarmPool(lm.stallX, sy - 20, 32, 0.58);
      }

      // 8) Lv.3 山坡钟楼表盘暖光 + 乡间小径石灯笼路灯
      if (this.village && this.village.buildProgress.bellTower >= 0.92) {
        const bty = sim.getGroundY(lm.bellTowerX) + 6;
        drawWarmPool(lm.bellTowerX, bty - 46, 36, 0.68);
        const lanternXs = [928, 1044, 1308, 1595, 1806];
        for (let i = 0; i < lanternXs.length; i++) {
          const lx = lanternXs[i];
          const ly = sim.getPathY(lx) + 14;
          drawWarmPool(lx, ly - 14, 34, 0.72);
        }
      }

      // 9) 来访双桅商船船尾暖舱灯
      if (this.ecology && this.ecology.ship) {
        const sh = this.ecology.ship;
        const dir = sh.state === 'depart' ? -1 : 1;
        drawWarmPool(sh.x - 32 * dir, sh.y - 12, 30, 0.68);
      }

      // 10) 东侧高山气象石木小屋暖光窗口 + 高山天池月夜微光倒影
      const ahy = sim.getGroundY(lm.alpineHutX) + 10;
      drawWarmPool(lm.alpineHutX + 8.5, ahy - 17, 36, 0.78);
      if (sim.nightFactor > 0.35) {
        const lakeProximity = 1 - smoothstep(140, 420, Math.abs(sim.moon.x - lm.alpineLakeX));
        const lakeGlow = sim.nightFactor * (0.10 + 0.34 * lakeProximity);
        const lakeY = sim.alpineLakeSurfaceY;
        const reflectX = clamp(sim.moon.x, 3275, 3545);
        const cx = lerp(lm.alpineLakeX, reflectX, lakeProximity);
        const mg = ctx.createRadialGradient(cx, lakeY + 8, 4, cx, lakeY + 8, 75);
        mg.addColorStop(0, `rgba(216, 234, 255, ${lakeGlow.toFixed(3)})`);
        mg.addColorStop(1, 'rgba(216, 234, 255, 0)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.ellipse(cx, lakeY + 8, 86, 16, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 11) 夜巡提灯村民手中的柔和提灯光晕
      if (this.village) {
        for (let i = 0; i < this.village.villagers.length; i++) {
          const v = this.village.villagers[i];
          if (v.carryingLantern && !v.restingIndoors) {
            drawWarmPool(v.x + v.facing * 9, v.y - 13, 38, 0.78);
          }
        }
      }

      // 12) 东境雪山观测员风灯、黄昏/夜航滑翔翼与叠瀑水车木坊暖光窗口
      if (this.eastern) {
        const ol = this.eastern.getObserverLanternPos();
        if (ol) drawWarmPool(ol.x, ol.y, 40, 0.82);
        const gl = this.eastern.getGliderLightPos();
        if (gl) drawWarmPool(gl.x, gl.y, 26, 0.56);
      }
      if (this.wonders) {
        const ml = this.wonders.getWatermillLightPos();
        if (ml) drawWarmPool(ml.x, ml.y, 38, 0.78);
      }

      ctx.restore();
    }

    /** 仲夏黄昏与星夜草坡上闪烁起舞的黄绿萤火虫 */
    renderFireflies(ctx) {
      const sim = this.sim;
      const nightOrDusk = clamp(sim.nightFactor * 1.15 + sim.duskFactor * 0.45 - 0.15, 0, 1);
      const weatherOk = clamp((1 - sim.rainAudioLevel * 1.6) * smoothstep(0.28, 0.36, sim.temperature), 0, 1);
      const vis = nightOrDusk * weatherOk;
      if (vis < 0.04) return;

      const t = sim.time;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      for (let i = 0; i < this.fireflies.length; i++) {
        const f = this.fireflies[i];
        const pulse = Math.pow(Math.sin(t * f.pulseSpeed + f.phase) * 0.5 + 0.5, 1.8);
        const a = vis * (0.18 + 0.82 * pulse);
        if (a < 0.05) continue;

        const glowR = f.r * (4.2 + pulse * 3.8);
        const g = ctx.createRadialGradient(f.x, f.y, 0.5, f.x, f.y, glowR);
        g.addColorStop(0, `rgba(246, 255, 174, ${(a * 0.95).toFixed(3)})`);
        g.addColorStop(0.42, `rgba(196, 245, 118, ${(a * 0.45).toFixed(3)})`);
        g.addColorStop(1, 'rgba(180, 238, 102, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(f.x, f.y, glowR, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(255, 255, 224, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * 0.72, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.NightAtmosphere = NightAtmosphere;
})(window);
