// nightAtmosphere.js — v0.8 昼夜光影与星夜生态（繁星银河流星 / 可拖拽珍珠明月 / 村落暖光灯火 / 仲夏萤火虫 / 退潮贝壳潮池）
(function (global) {
  'use strict';

  const Art = global.WeatherValley.ArtKit;
  const { clamp, lerp, smoothstep, hash1 } = Art;

  class NightAtmosphere {
    constructor(sim, villageLife, ecology, eastern, wonders, alpine) {
      this.sim = sim;
      this.village = villageLife;
      this.ecology = ecology;
      this.eastern = eastern || null;
      this.wonders = wonders || null;
      this.alpine = alpine || (wonders && wonders.alpine) || (ecology && ecology.alpine) || null;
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

      // v1.9.2 多流星队列、偶发迷你流星雨、高空拨星 & 落星星尘涟漪
      this.shootingStar = null; // 向下兼容字段
      this.shootingStars = [];
      this.meteorWishCount = 0;
      this.starRipples = [];
      this.meteorMotes = [];
      this._shootTimer = 4.2;
      this._showerRemaining = 0;
      this._showerGap = 0;
      this._skyTapCooldown = 0;
      this._lastCamX = 1240;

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
      this.shootingStars = [];
      this.meteorWishCount = 0;
      this.starRipples = [];
      this.meteorMotes = [];
      this._shootTimer = 4.2;
      this._showerRemaining = 0;
      this._showerGap = 0;
      this._skyTapCooldown = 0;
    }

    /** v1.9.2 生成一颗世界空间手绘流星（自动落出星尘涟漪 + 触发户外村民停步仰望许愿！） */
    spawnMeteor(startX, startY, fromTap = false) {
      if (this.shootingStars.length >= 6) return null;
      const sim = this.sim;
      const dir = startX !== undefined
        ? (startX > this._lastCamX ? -1 : 1)
        : (Math.random() < 0.52 ? 1 : -1);
      const sx = startX !== undefined
        ? clamp(startX, 120, this.w - 120)
        : clamp(this._lastCamX + (Math.random() - 0.5) * 960, 180, this.w - 180);
      const sy = startY !== undefined
        ? clamp(startY, 48, 360)
        : (65 + Math.random() * 145);
      const speed = fromTap ? (460 + Math.random() * 130) : (420 + Math.random() * 160);
      const angle = dir > 0
        ? (0.34 + Math.random() * 0.24)
        : (Math.PI - (0.34 + Math.random() * 0.24));
      const life = fromTap ? 0.84 : (0.68 + Math.random() * 0.28);
      const warmTint = Math.random() < 0.45;
      const meteor = {
        x: sx,
        y: sy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life,
        maxLife: life,
        warmTint,
        trailLen: fromTap ? 0.22 : 0.19,
        fromTap,
        rippleDropped: false,
      };
      this.shootingStars.push(meteor);
      this.shootingStar = meteor;
      if (fromTap) this.meteorWishCount++;

      if (sim.audio && sim.audio.playShootingStar) {
        sim.audio.playShootingStar(sx);
      }

      // 唤醒流星落向附近正在户外漫步/守夜/围火的村民：停步抬头冒出金色五角星愿气泡！
      if (this.village && this.village.villagers) {
        const focusX = clamp(sx + meteor.vx * life * 0.55, 580, 1950);
        let awed = 0;
        for (let i = 0; i < this.village.villagers.length && awed < 2; i++) {
          const v = this.village.villagers[i];
          if (v.restingIndoors || Math.abs(v.x - focusX) > 640) continue;
          if (v.state === 'idle' || v.state === 'walk') {
            v.facing = sx >= v.x ? 1 : -1;
            v.wish = { type: 'star', timer: 2.8, maxTimer: 2.8 };
            awed++;
          }
        }
      }
      return meteor;
    }

    /** 流星余晖在海湾水面或山谷草坡轻落一枚可拾取的「落星星尘涟漪」 */
    _dropStarRipple(wx) {
      if (this.starRipples.length >= 5) this.starRipples.shift();
      const sim = this.sim;
      const rx = clamp(wx, 120, this.w - 140);
      const overSea = rx < 610;
      let ry;
      if (overSea) {
        const seaY = sim.getSeaY();
        ry = clamp(seaY + 26 + Math.random() * 96, seaY + 18, this.h - 36);
      } else {
        const topY = sim.getGroundY(rx);
        const botY = Math.min(this.h - 34, sim.getApproxFrontKnollY(rx) - 24);
        ry = botY > topY + 26 ? lerp(topY + 24, botY, 0.35 + Math.random() * 0.45) : topY + 28;
      }
      this.starRipples.push({
        x: rx,
        y: ry,
        overSea,
        life: 24.0,
        maxLife: 24.0,
        phase: Math.random() * Math.PI * 2,
      });
    }

    _spawnMeteorMotes(x, y, count = 10) {
      for (let i = 0; i < count; i++) {
        if (this.meteorMotes.length >= 48) this.meteorMotes.shift();
        const ang = Math.random() * Math.PI * 2;
        const spd = 24 + Math.random() * 52;
        this.meteorMotes.push({
          x,
          y,
          vx: Math.cos(ang) * spd + this.sim.wind * 0.08,
          vy: Math.sin(ang) * spd - 26,
          r: 1.5 + Math.random() * 1.6,
          gold: i % 3 !== 0,
          life: 0.75 + Math.random() * 0.55,
          maxLife: 1.3,
        });
      }
    }

    /** 悬停检测（仅在落星星尘涟漪上显示手型指针） */
    hitTestInteractive(wx, wy) {
      for (let i = this.starRipples.length - 1; i >= 0; i--) {
        const sr = this.starRipples[i];
        if (Math.hypot(wx - sr.x, wy - sr.y) < 28) {
          return { type: 'starRipple', target: sr, index: i };
        }
      }
      return null;
    }

    /** 轻点互动：优先拾取落星星尘涟漪；晴朗星夜轻点高空开阔处则温柔拨落一颗流星！ */
    handleTap(wx, wy) {
      const sim = this.sim;
      // 1) 拾取落星星尘涟漪 -> 绽放星芒 + 钢片琴星愿和弦 + 村落繁荣
      const hit = this.hitTestInteractive(wx, wy);
      if (hit && hit.type === 'starRipple') {
        const sr = hit.target;
        this.starRipples.splice(hit.index, 1);
        this._spawnMeteorMotes(sr.x, sr.y, 12);
        if (sr.overSea && sim.spawnWaterRipple) {
          sim.spawnWaterRipple(sr.x, sr.y, 26, 'sea');
        }
        this.meteorWishCount++;
        if (this.village) {
          this.village.addProsperity(1.15, sr.x, sr.y - 18, 'sparkle');
        }
        if (sim.audio && sim.audio.playMeteorWish) {
          sim.audio.playMeteorWish(sr.x);
        }
        return true;
      }

      // 2) 晴朗星夜或暮蓝时刻轻点开阔高空 -> 亲手拨落一颗温柔流星！
      if (
        this._skyTapCooldown <= 0 &&
        (sim.nightFactor > 0.38 || sim.duskFactor > 0.56) &&
        sim.rainAudioLevel < 0.35 &&
        wy >= 42 &&
        wy < Math.min(sim.getGroundY(wx) - 52, 465)
      ) {
        this._skyTapCooldown = 0.45;
        this.spawnMeteor(wx, wy, true);
        return true;
      }
      return false;
    }

    update(dt, camX) {
      const sim = this.sim;
      const t = sim.time;
      if (camX !== undefined) this._lastCamX = camX;
      this._skyTapCooldown = Math.max(0, this._skyTapCooldown - dt);

      // 1) 更新萤火虫柔美飞舞轨迹
      if (sim.nightFactor > 0.10 || sim.duskFactor > 0.35) {
        const windDrift = clamp(sim.wind * 0.045, -14, 14);
        for (let i = 0; i < this.fireflies.length; i++) {
          const f = this.fireflies[i];
          f.x = f.homeX + Math.sin(t * 0.65 + f.phase) * f.driftR + windDrift;
          f.y = f.homeY + Math.cos(t * 0.95 + f.phase * 1.3) * 18 - 10;
        }
      }

      // 2) 星夜多流星调度 & 偶发 3~5 颗温柔迷你流星雨（支持暮蓝星光时刻）
      const clearNight = (sim.nightFactor > 0.52 || (sim.duskFactor > 0.62 && sim.nightFactor > 0.32)) && sim.rainAudioLevel < 0.35;
      if (clearNight) {
        if (this._showerRemaining > 0) {
          this._showerGap -= dt;
          if (this._showerGap <= 0) {
            this._showerRemaining--;
            this._showerGap = 0.36 + Math.random() * 0.46;
            this.spawnMeteor(undefined, undefined, false);
          }
        } else {
          this._shootTimer -= dt;
          if (this._shootTimer <= 0) {
            this._shootTimer = 7.2 + Math.random() * 8.5;
            this.spawnMeteor(undefined, undefined, false);
            // 26% 概率伴随一场 3~5 颗连续划过的迷你流星雨！
            if (Math.random() < 0.26) {
              this._showerRemaining = 2 + Math.floor(Math.random() * 3);
              this._showerGap = 0.42 + Math.random() * 0.35;
            }
          }
        }
      } else {
        this._showerRemaining = 0;
      }

      for (let i = this.shootingStars.length - 1; i >= 0; i--) {
        const ss = this.shootingStars[i];
        ss.life -= dt;
        ss.x += ss.vx * dt;
        ss.y += ss.vy * dt;
        if (ss.life <= 0) {
          if (!ss.rippleDropped && clearNight && (ss.fromTap || Math.random() < 0.62)) {
            ss.rippleDropped = true;
            this._dropStarRipple(ss.x);
          }
          this.shootingStars.splice(i, 1);
        }
      }
      this.shootingStar = this.shootingStars.length > 0 ? this.shootingStars[0] : null;

      // 3) 落星星尘涟漪与拾取星芒推进
      for (let i = this.starRipples.length - 1; i >= 0; i--) {
        const sr = this.starRipples[i];
        sr.life -= dt * (sim.nightFactor < 0.25 ? 4.5 : 1.0);
        if (sr.life <= 0) this.starRipples.splice(i, 1);
      }
      for (let i = this.meteorMotes.length - 1; i >= 0; i--) {
        const m = this.meteorMotes[i];
        m.life -= dt;
        if (m.life <= 0) { this.meteorMotes.splice(i, 1); continue; }
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        m.vy += 36 * dt;
      }
    }

    // ==================== 屏幕空间夜空繁星与黄昏地平线辉光 ====================

    renderStarfieldScreen(ctx, viewW, viewH, camX = 1240, camY = 480) {
      const nf = this.sim.nightFactor;
      const stormDim = 1 - clamp(this.sim.rainAudioLevel * 0.75, 0, 0.72);
      const starVis = smoothstep(0.22, 0.85, nf) * stormDim;
      if (starVis < 0.02) return;

      const t = this.sim.time;
      // 极缓的深空 0.07x 视差：漫游山谷时繁星与银河轻柔滑移，告别死贴屏幕玻璃的违和感
      const skyShiftX = -(camX - 1240) * 0.07;
      const skyShiftY = -(camY - 480) * 0.04;
      ctx.save();

      // 极淡的斜向银河水彩光带（单位圆等比椭圆渐变，四面边缘严格归 0，彻底消除硬切白边！）
      const mwLayers = [
        { ox: 0.00, oy: 0.00, rx: viewW * 0.44, ry: viewH * 0.16, rot: -0.32, a: 0.095, rgb: '176, 202, 244' },
        { ox: -0.14, oy: 0.05, rx: viewW * 0.28, ry: viewH * 0.11, rot: -0.30, a: 0.055, rgb: '192, 212, 248' },
        { ox: 0.16, oy: -0.05, rx: viewW * 0.26, ry: viewH * 0.10, rot: -0.35, a: 0.050, rgb: '164, 186, 236' },
      ];
      for (let m = 0; m < mwLayers.length; m++) {
        const ml = mwLayers[m];
        ctx.save();
        ctx.translate(viewW * (0.56 + ml.ox) + skyShiftX * 0.85, viewH * (0.24 + ml.oy) + skyShiftY);
        ctx.rotate(ml.rot);
        ctx.scale(Math.max(1, ml.rx), Math.max(1, ml.ry));
        const mwGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        mwGrad.addColorStop(0.00, `rgba(${ml.rgb}, ${(starVis * ml.a).toFixed(3)})`);
        mwGrad.addColorStop(0.38, `rgba(${ml.rgb}, ${(starVis * ml.a * 0.48).toFixed(3)})`);
        mwGrad.addColorStop(0.72, `rgba(${ml.rgb}, ${(starVis * ml.a * 0.14).toFixed(3)})`);
        mwGrad.addColorStop(1.00, `rgba(${ml.rgb}, 0)`);
        ctx.fillStyle = mwGrad;
        ctx.beginPath();
        ctx.arc(0, 0, 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 繁星闪烁（无缝横向循环视差）
      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        const tw = 0.45 + 0.55 * Math.sin(t * s.speed + s.phase);
        const a = starVis * tw * 0.92;
        const sx = (((s.nx * viewW + skyShiftX) % viewW) + viewW) % viewW;
        const sy = s.ny * viewH + skyShiftY * 0.6;
        if (sy < -4 || sy > viewH * 0.72) continue;
        ctx.fillStyle = `rgba(${s.color[0]}, ${s.color[1]}, ${s.color[2]}, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 流星群与落星星尘涟漪在 Layer 5 世界空间 renderWorldMeteors() 中精细渲染

      ctx.restore();
    }

    /** v1.9.1 宫崎骏破晓粉金 / 落日珊瑚双态地平线柔光带（随太阳水平方位定向偏移，四边柔化零硬边） */
    renderDuskHorizonGlow(ctx, viewW, viewH, cam) {
      const df = this.sim.duskFactor;
      if (df < 0.03) return;
      const dawn = this.sim.dawnFactor || 0;
      const sunset = this.sim.sunsetFactor !== undefined ? this.sim.sunsetFactor : df;
      const dawnRatio = clamp(dawn / Math.max(0.01, dawn + sunset), 0, 1);

      // 计算低阳在屏幕空间的水平投影，让霞光自然聚拢于太阳方位
      const sunWorldX = this.sim.isNight ? this.sim.moon.x : this.sim.sun.x;
      let sunScreenX = viewW * (dawnRatio > 0.5 ? 0.72 : 0.28);
      if (cam && typeof cam.worldToScreen === 'function') {
        sunScreenX = clamp(cam.worldToScreen(sunWorldX, 360).x, -viewW * 0.2, viewW * 1.2);
      }

      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      // 1) 纵向柔和霞光底带（落日偏珊瑚蜜桃金，破晓偏玫瑰柔粉金）
      const r1 = Math.round(lerp(255, 255, dawnRatio));
      const g1 = Math.round(lerp(144, 168, dawnRatio));
      const b1 = Math.round(lerp(92,  156, dawnRatio));
      const r2 = Math.round(lerp(255, 255, dawnRatio));
      const g2 = Math.round(lerp(202, 214, dawnRatio));
      const b2 = Math.round(lerp(122, 166, dawnRatio));

      const grad = ctx.createLinearGradient(0, viewH * 0.20, 0, viewH * 0.90);
      grad.addColorStop(0.0, `rgba(${r1}, ${g1}, ${b1}, 0)`);
      grad.addColorStop(0.52, `rgba(${r1}, ${g1}, ${b1}, ${(df * 0.22).toFixed(3)})`);
      grad.addColorStop(0.84, `rgba(${r2}, ${g2}, ${b2}, ${(df * 0.30).toFixed(3)})`);
      grad.addColorStop(1.0, `rgba(${r2}, ${g2}, ${b2}, 0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, viewH * 0.20, viewW, viewH * 0.72);

      // 2) 以光源屏幕 X 为心的定向地平线侧光柔扇（单位圆等比缩放渐变，绝无椭圆硬边）
      const cx = sunScreenX;
      const cy = viewH * 0.62;
      const rx = viewW * 0.64;
      const ry = viewH * 0.38;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(rx, ry);
      const rg = ctx.createRadialGradient(0, 0, 0.04, 0, 0, 1);
      rg.addColorStop(0.0, `rgba(${r2}, ${g2}, ${b2}, ${(df * 0.28).toFixed(3)})`);
      rg.addColorStop(0.50, `rgba(${r1}, ${g1}, ${b1}, ${(df * 0.14).toFixed(3)})`);
      rg.addColorStop(1.0, `rgba(${r1}, ${g1}, ${b1}, 0)`);
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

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
          ctx.save();
          ctx.translate(tr.x, tr.y);
          ctx.rotate(-0.1);
          ctx.scale(tr.rx, tr.ry);
          const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
          g.addColorStop(0, this.sim.nightFactor > 0.4 ? 'rgba(146, 186, 224, 0.52)' : 'rgba(126, 206, 214, 0.50)');
          g.addColorStop(0.6, this.sim.nightFactor > 0.4 ? 'rgba(146, 186, 224, 0.22)' : 'rgba(126, 206, 214, 0.22)');
          g.addColorStop(1, 'rgba(126, 206, 214, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(0, 0, 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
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

    /** v1.9.1 宫崎骏晨昏侧光水彩叠染 + 星夜靛蓝柔光滤镜（迎光暖蜜桃/玫瑰金 → 背光淡薰衣草/青蓝冷影，灯火前绘制确保灯火通透！） */
    renderWorldMoodWash(ctx, viewW, viewH, cam) {
      const df = this.sim.duskFactor;
      const nf = this.sim.nightFactor;
      const dawn = this.sim.dawnFactor || 0;
      const sunset = this.sim.sunsetFactor !== undefined ? this.sim.sunsetFactor : df;
      const dawnRatio = clamp(dawn / Math.max(0.01, dawn + sunset), 0, 1);

      if (df > 0.02) {
        // 根据太阳/晨曦水平方向建立对角侧光水彩叠染
        const sunWorldX = this.sim.isNight ? this.sim.moon.x : this.sim.sun.x;
        let sunSideNorm = dawnRatio > 0.5 ? 0.85 : 0.15;
        if (cam && typeof cam.worldToScreen === 'function') {
          sunSideNorm = clamp(cam.worldToScreen(sunWorldX, 340).x / Math.max(1, viewW), 0.0, 1.0);
        }
        const fromLeft = sunSideNorm <= 0.5;
        const x0 = fromLeft ? 0 : viewW;
        const x1 = fromLeft ? viewW : 0;

        // 1) 正片叠底：迎光侧暖杏蜜桃 / 玫瑰粉金 -> 背光侧宫崎骏经典淡薰衣草/青岚冷影
        ctx.save();
        ctx.globalCompositeOperation = 'multiply';
        const warmR = 255;
        const warmG = Math.round(lerp(194, 206, dawnRatio));
        const warmB = Math.round(lerp(144, 192, dawnRatio));
        const coolR = Math.round(lerp(186, 168, dawnRatio));
        const coolG = Math.round(lerp(168, 192, dawnRatio));
        const coolB = Math.round(lerp(218, 228, dawnRatio));

        const mulGrad = ctx.createLinearGradient(x0, viewH * 0.25, x1, viewH * 0.82);
        mulGrad.addColorStop(0.0, `rgba(${warmR}, ${warmG}, ${warmB}, ${(df * 0.36).toFixed(3)})`);
        mulGrad.addColorStop(0.55, `rgba(${Math.round(lerp(warmR, coolR, 0.35))}, ${Math.round(lerp(warmG, coolG, 0.35))}, ${Math.round(lerp(warmB, coolB, 0.35))}, ${(df * 0.30).toFixed(3)})`);
        mulGrad.addColorStop(1.0, `rgba(${coolR}, ${coolG}, ${coolB}, ${(df * 0.32).toFixed(3)})`);
        ctx.fillStyle = mulGrad;
        ctx.fillRect(0, 0, viewW, viewH);
        ctx.restore();

        // 2) 迎光侧极淡丝绒侧光漫射（screen 柔光，克制在 0.13 以内绝不泛白！）
        if (nf < 0.72) {
          const glaze = df * (1 - nf * 0.75);
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          const rimGrad = ctx.createLinearGradient(x0, viewH * 0.35, x1, viewH * 0.65);
          rimGrad.addColorStop(0.0, `rgba(255, ${Math.round(lerp(208, 222, dawnRatio))}, ${Math.round(lerp(148, 186, dawnRatio))}, ${(glaze * 0.13).toFixed(3)})`);
          rimGrad.addColorStop(0.46, `rgba(255, ${Math.round(lerp(188, 206, dawnRatio))}, ${Math.round(lerp(132, 174, dawnRatio))}, ${(glaze * 0.045).toFixed(3)})`);
          rimGrad.addColorStop(1.0, 'rgba(255, 196, 146, 0)');
          ctx.fillStyle = rimGrad;
          ctx.fillRect(0, 0, viewW, viewH);
          ctx.restore();
        }
      }

      if (nf > 0.02) {
        ctx.save();
        ctx.globalCompositeOperation = 'multiply';
        // 宫崎骏靛青月夜色调（柔润丝绒感，为暖琥珀灯火留出清澈明暗对比）
        ctx.fillStyle = `rgba(54, 74, 126, ${(nf * 0.66).toFixed(3)})`;
        ctx.fillRect(0, 0, viewW, viewH);
        ctx.restore();
      }
    }

    /** v1.9.1 世界空间宫崎骏晨昏侧光：山脊向阳金边晕染 + 西海岸落日/朝霞波光金道 */
    renderGoldenHourSidelight(ctx) {
      const sim = this.sim;
      const df = sim.duskFactor;
      const clearSky = clamp(1 - sim.rainAudioLevel * 1.4, 0, 1);
      const vis = df * (1 - sim.nightFactor * 0.82) * clearSky;
      if (vis < 0.04) return;

      const dawn = sim.dawnFactor || 0;
      const sunset = sim.sunsetFactor !== undefined ? sim.sunsetFactor : df;
      const dawnRatio = clamp(dawn / Math.max(0.01, dawn + sunset), 0, 1);
      const sunX = sim.sun.x;
      const t = sim.time;

      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      // 1) 西海湾落日 / 晨曦波光碎金小道（仅当光源偏向海湾或中西部时柔美铺展）
      const seaPathStrength = vis * clamp(1.25 - Math.abs(sunX - 420) / 1450, 0.12, 1.0);
      if (seaPathStrength > 0.05) {
        const seaY = sim.getSeaY();
        const pathX = clamp(sunX, 110, 490);
        const r = 255;
        const g = Math.round(lerp(204, 218, dawnRatio));
        const b = Math.round(lerp(126, 168, dawnRatio));

        // 柔和垂直暖金水辉底晕（单位圆等比椭圆渐变，无硬边）
        ctx.save();
        ctx.translate(pathX, seaY + 72);
        ctx.scale(135, 86);
        const sg = ctx.createRadialGradient(0, -0.35, 0.05, 0, 0, 1);
        sg.addColorStop(0.0, `rgba(${r}, ${g}, ${b}, ${(seaPathStrength * 0.24).toFixed(3)})`);
        sg.addColorStop(0.55, `rgba(${r}, ${Math.round(g * 0.88)}, ${Math.round(b * 0.82)}, ${(seaPathStrength * 0.10).toFixed(3)})`);
        sg.addColorStop(1.0, `rgba(${r}, ${g}, ${b}, 0)`);
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(0, 0, 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 14 道随海浪呼吸起伏的暖金碎波丝
        for (let k = 0; k < 14; k++) {
          const frac = (k + 0.5) / 14;
          const wy = lerp(seaY + 8, sim.h - 16, frac);
          const halfW = lerp(18, 66, frac) * (0.78 + 0.22 * Math.sin(t * 2.1 + k * 1.4));
          const shift = Math.sin(t * 1.8 + k * 2.3) * (6 + frac * 10);
          const bx = clamp(pathX + shift, 38 + halfW, 560 - halfW);
          const a = seaPathStrength * (1 - frac * 0.55) * (0.16 + 0.10 * Math.sin(t * 3.6 + k));
          ctx.fillStyle = `rgba(255, ${Math.round(lerp(222, 232, dawnRatio))}, ${Math.round(lerp(154, 188, dawnRatio))}, ${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(bx, wy, halfW, 1.4 + frac * 1.6, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 2) 全谷山脊与草坡迎光侧金边水彩晕染（沿真实 getGroundY 脊线按法线与太阳方向点积自适应点亮向阳坡！）
      const rimRgb = dawnRatio > 0.5 ? '255, 212, 186' : '255, 206, 134';
      ctx.lineCap = 'round';
      for (let x = 680; x < sim.w - 60; x += 68) {
        const y0 = sim.getGroundY(x);
        const y1 = sim.getGroundY(x + 68);
        const dx = 68;
        const dy = y1 - y0;
        const len = Math.hypot(dx, dy) || 1;
        // 地形向外法线 (dy/len, -dx/len) 与指向太阳单位向量的点积
        const nx = dy / len;
        const ny = -dx / len;
        const mx = x + 34;
        const my = (y0 + y1) * 0.5;
        const toSunX = sunX - mx;
        const toSunY = sim.sun.y - my;
        const sLen = Math.hypot(toSunX, toSunY) || 1;
        const facing = clamp((nx * toSunX + ny * toSunY) / sLen, 0, 1);
        const distFalloff = clamp(1.15 - Math.abs(mx - sunX) / 2800, 0.25, 1.0);
        const segA = vis * facing * distFalloff * 0.16;
        if (segA < 0.012) continue;

        ctx.strokeStyle = `rgba(${rimRgb}, ${segA.toFixed(3)})`;
        ctx.lineWidth = 18;
        ctx.beginPath();
        ctx.moveTo(x, y0 + 4);
        ctx.lineTo(x + 68, y1 + 4);
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 242, 204, ${(segA * 0.65).toFixed(3)})`;
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(x, y0 + 1);
        ctx.lineTo(x + 68, y1 + 1);
        ctx.stroke();
      }

      ctx.restore();
    }

    /** 村落所有窗户、码头灯笼、商船舱灯、钟楼与路灯在黄昏/星夜自动亮起的温暖光晕（防过曝双层琥珀柔光） */
    renderVillageLights(ctx) {
      const sim = this.sim;
      const lm = sim.config.landmarks;
      const surge = sim.climate ? sim.climate.villageLightSurge : 0;
      const lightLevel = clamp(Math.max(sim.duskFactor * 0.48 + sim.nightFactor * 1.0, surge * 0.96), 0, 1.25);
      if (lightLevel < 0.04) return;

      const t = sim.time;
      const flicker = 0.95 + 0.05 * Math.sin(t * 7.2);
      const glow = lightLevel * flicker * (1 + surge * 0.24);

      // 双层克制琥珀烛光：外层 source-over 暖橙琥珀晕（在白墙与晨雾上绝不发白过曝）+ 内芯紧凑 screen 暖金微光
      const drawWarmPool = (x, y, r, strength = 0.52) => {
        const outerA = clamp(glow * strength * 0.42, 0, 0.38);
        const outerG = ctx.createRadialGradient(x, y, 1, x, y, r);
        outerG.addColorStop(0, `rgba(255, 178, 72, ${outerA.toFixed(3)})`);
        outerG.addColorStop(0.48, `rgba(236, 132, 48, ${(outerA * 0.42).toFixed(3)})`);
        outerG.addColorStop(1, 'rgba(220, 112, 38, 0)');
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = outerG;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();

        const coreR = Math.max(6, r * 0.42);
        const coreA = clamp(glow * strength * 0.44, 0, 0.34);
        const coreG = ctx.createRadialGradient(x, y, 0.5, x, y, coreR);
        coreG.addColorStop(0, `rgba(255, 224, 134, ${coreA.toFixed(3)})`);
        coreG.addColorStop(0.55, `rgba(255, 182, 82, ${(coreA * 0.35).toFixed(3)})`);
        coreG.addColorStop(1, 'rgba(255, 168, 68, 0)');
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = coreG;
        ctx.beginPath();
        ctx.arc(x, y, coreR, 0, Math.PI * 2);
        ctx.fill();
      };

      ctx.save();

      // 1) 主红瓦农舍双窗 + 门前柔和溢出（保留窗格与象牙白墙肌理）
      const hy = sim.getGroundY(lm.cottageX) + 10;
      drawWarmPool(lm.cottageX - 21.5, hy - 22, 22, 0.56);
      drawWarmPool(lm.cottageX + 21.5, hy - 22, 22, 0.56);
      drawWarmPool(lm.cottageX, hy - 8, 28, 0.22);

      // 2) 木谷仓阁楼暖窗
      const by = sim.getGroundY(lm.barnX) + 12;
      drawWarmPool(lm.barnX, by - 35, 18, 0.42);

      // 3) 大风车圆阁窗
      const wy = sim.getGroundY(lm.windmillX) + 10;
      drawWarmPool(lm.windmillX, wy - 41, 22, 0.50);

      // 4) 木栈码头挂灯（夜里把海面照出一片温柔碎金）
      const pierBaseY = sim.getBaseSeaY() - 12;
      drawWarmPool(lm.pierX - 60, pierBaseY - 12, 28, 0.56);
      drawWarmPool(lm.pierX - 60, sim.getSeaY() + 12, 24, 0.24);

      // 5) Lv.1 烘焙小屋大橱窗
      if (this.village && this.village.buildProgress.bakery >= 0.92) {
        const bky = sim.getGroundY(lm.bakeryX) + 8;
        drawWarmPool(lm.bakeryX + 11, bky - 14, 27, 0.58);
      }

      // 6) Lv.2 红白海岸灯塔灯室光晕
      if (this.village && this.village.buildProgress.lighthouse >= 0.92) {
        const lhy = sim.getGroundY(lm.lighthouseX) + 6;
        drawWarmPool(lm.lighthouseX, lhy - 103, 38, 0.66);
      }

      // 7) Lv.2 丰收集棚挂灯
      if (this.village && this.village.buildProgress.stall >= 0.92) {
        const sy = sim.getGroundY(lm.stallX) + 48;
        drawWarmPool(lm.stallX, sy - 20, 22, 0.44);
      }

      // 8) Lv.3 山坡钟楼表盘暖光（保持指针清晰）+ 乡间小径石灯笼路灯
      if (this.village && this.village.buildProgress.bellTower >= 0.92) {
        const bty = sim.getGroundY(lm.bellTowerX) + 6;
        drawWarmPool(lm.bellTowerX, bty - 46, 23, 0.46);
        const lanternXs = [928, 1044, 1308, 1595, 1806];
        for (let i = 0; i < lanternXs.length; i++) {
          const lx = lanternXs[i];
          const ly = sim.getPathY(lx) + 14;
          drawWarmPool(lx, ly - 14, 22, 0.48);
        }
      }

      // 9) 来访双桅商船船尾暖舱灯
      if (this.ecology && this.ecology.ship) {
        const sh = this.ecology.ship;
        const dir = sh.state === 'depart' ? -1 : 1;
        drawWarmPool(sh.x - 32 * dir, sh.y - 12, 22, 0.50);
      }

      // 10) 东侧高山气象石木小屋暖光窗口 + 严锁天池盆地内的月光水波/冰面柔润倒影（绝不溢上岸坡、绝无硬椭圆贴片！）
      const ahy = sim.getGroundY(lm.alpineHutX) + 10;
      drawWarmPool(lm.alpineHutX + 8.5, ahy - 17, 25, 0.56);
      if (sim.nightFactor > 0.32 && sim.moon.y < sim.alpineLakeSurfaceY - 12) {
        const lakeY = sim.alpineLakeSurfaceY;
        let leftX = 3226;
        let rightX = 3592;
        for (let x = 3205; x <= 3410; x += 2) {
          if (sim.getGroundY(x) >= lakeY) { leftX = x; break; }
        }
        for (let x = 3600; x >= 3410; x -= 2) {
          if (sim.getGroundY(x) >= lakeY) { rightX = x; break; }
        }
        const basinW = Math.max(60, rightX - leftX);
        const moonAbove = 1 - smoothstep(lakeY - 70, lakeY - 10, sim.moon.y);
        const distToLake = Math.abs(sim.moon.x - lm.alpineLakeX);
        const lakeProximity = 1 - smoothstep(160, 620, distToLake);
        const iceK = clamp(this.alpine ? this.alpine.iceCover : 0, 0, 1);
        const baseVis = sim.nightFactor * moonAbove * (0.28 + 0.72 * lakeProximity);

        if (baseVis > 0.03) {
          // 严格裁剪在天池水面/冰面轮廓之内，彻底消除任何溢出山坡的月晕！
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(leftX + 1, lakeY);
          ctx.lineTo(rightX - 1, lakeY);
          for (let x = rightX; x >= leftX; x -= 6) {
            ctx.lineTo(x, sim.getGroundY(x) + 1.5);
          }
          ctx.closePath();
          ctx.clip();

          ctx.globalCompositeOperation = 'screen';

          // 倒影水平中心随月亮移动，并温柔留出两岸边距，不紧贴干岸
          const pad = Math.min(48, basinW * 0.20);
          const reflectX = clamp(sim.moon.x, leftX + pad, rightX - pad);
          const cx = lerp(lm.alpineLakeX, reflectX, 0.25 + 0.75 * lakeProximity);

          // A) 单位圆等比缩放柔径向辉光（边缘严格渐变至 0，彻底告别生硬圆盘切割边缘！）
          const glowRx = lerp(52, 74, iceK);
          const glowRy = lerp(12, 16, iceK);
          const glowAlpha = baseVis * lerp(0.24, 0.17, iceK);
          ctx.save();
          ctx.translate(cx, lakeY + 9);
          ctx.scale(glowRx, glowRy);
          const sheen = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
          sheen.addColorStop(0.0, `rgba(224, 240, 255, ${glowAlpha.toFixed(3)})`);
          sheen.addColorStop(0.48, `rgba(196, 224, 252, ${(glowAlpha * 0.45).toFixed(3)})`);
          sheen.addColorStop(1.0, 'rgba(196, 224, 252, 0)');
          ctx.fillStyle = sheen;
          ctx.beginPath();
          ctx.arc(0, 0, 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // B) 未结冰液态天池：细腻摇曳的水平碎银月光水纹（结冰后平滑淡出）
          const waterWeight = 1 - smoothstep(0.15, 0.75, iceK);
          if (waterWeight > 0.04) {
            for (let k = 0; k < 5; k++) {
              const ry = lakeY + 3.5 + k * 4.6;
              const rw = Math.max(8, (30 - k * 4.4) + Math.sin(t * 2.3 + k * 1.4) * 4.5);
              const ox = Math.sin(t * 1.6 + k * 1.1) * 4.0;
              const ra = baseVis * waterWeight * (0.36 - k * 0.055);
              if (ra < 0.02) continue;
              ctx.save();
              ctx.translate(cx + ox, ry);
              ctx.scale(rw, 1.55);
              const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
              rg.addColorStop(0, `rgba(240, 248, 255, ${ra.toFixed(3)})`);
              rg.addColorStop(1, 'rgba(218, 236, 255, 0)');
              ctx.fillStyle = rg;
              ctx.beginPath();
              ctx.arc(0, 0, 1, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
          }

          // C) 结冰天池：冰面磨砂冷月斜向冰晶折光（跟随月亮方位轻柔漫反射，严锁冰面绝不发白成贴片！）
          if (iceK > 0.12) {
            const iceVis = baseVis * smoothstep(0.12, 0.65, iceK);
            // 一缕随月亮位置微微倾斜的柔和冰面月光带
            const slant = clamp((sim.moon.x - cx) * 0.06, -14, 14);
            const bandGrad = ctx.createLinearGradient(cx - 38, lakeY, cx + 38, lakeY + 26);
            bandGrad.addColorStop(0.0, 'rgba(218, 238, 255, 0)');
            bandGrad.addColorStop(0.5, `rgba(232, 246, 255, ${(iceVis * 0.22).toFixed(3)})`);
            bandGrad.addColorStop(1.0, 'rgba(218, 238, 255, 0)');
            ctx.fillStyle = bandGrad;
            ctx.beginPath();
            ctx.moveTo(cx - 24 + slant * 0.3, lakeY);
            ctx.lineTo(cx + 24 + slant * 0.3, lakeY);
            ctx.lineTo(cx + 12 - slant * 0.5, lakeY + 30);
            ctx.lineTo(cx - 32 - slant * 0.5, lakeY + 30);
            ctx.closePath();
            ctx.fill();

            // 冰面 3 颗极纤细清透的月下冰晶微芒（柔呼吸，不刺眼）
            for (let s = 0; s < 3; s++) {
              const sx = cx + (s - 1) * 24 + Math.sin(s * 2.1) * 5;
              const sy = lakeY + 5 + s * 4.5;
              const tw = 0.45 + 0.55 * Math.sin(t * 2.1 + s * 2.4);
              const sa = iceVis * tw * 0.38;
              ctx.save();
              ctx.translate(sx, sy);
              ctx.scale(10, 1.8);
              const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
              sg.addColorStop(0, `rgba(248, 252, 255, ${sa.toFixed(3)})`);
              sg.addColorStop(1, 'rgba(220, 240, 255, 0)');
              ctx.fillStyle = sg;
              ctx.beginPath();
              ctx.arc(0, 0, 1, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
          }

          ctx.restore();
        }
      }

      // 11) 夜巡提灯村民手中的柔和提灯光晕
      if (this.village) {
        for (let i = 0; i < this.village.villagers.length; i++) {
          const v = this.village.villagers[i];
          if (v.carryingLantern && !v.restingIndoors) {
            drawWarmPool(v.x + v.facing * 9, v.y - 13, 25, 0.52);
          }
        }
      }

      // 12) 东境雪山观测员风灯、黄昏/夜航滑翔翼与叠瀑水车木坊暖光窗口
      if (this.eastern) {
        const ol = this.eastern.getObserverLanternPos();
        if (ol) drawWarmPool(ol.x, ol.y, 26, 0.54);
        const gl = this.eastern.getGliderLightPos();
        if (gl) drawWarmPool(gl.x, gl.y, 18, 0.42);
      }
      if (this.wonders) {
        const ml = this.wonders.getWatermillLightPos();
        if (ml) drawWarmPool(ml.x, ml.y, 26, 0.54);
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

    /** v1.9.2 Layer 5（夜幕滤镜之后）：世界空间流星雨划痕（严格裁切于山脊之上） + 海面/草坡落星星尘涟漪 + 拾取星芒 */
    renderWorldMeteors(ctx) {
      const sim = this.sim;
      const t = sim.time;
      const nf = sim.nightFactor;
      const stormDim = 1 - clamp(sim.rainAudioLevel * 0.72, 0, 0.72);
      const starVis = Math.max(smoothstep(0.22, 0.76, nf), smoothstep(0.45, 0.86, sim.duskFactor) * 0.78) * stormDim;

      // 1) 世界空间手绘流星划痕（裁剪于山脊之上，优雅掠过雪峰与村落夜空）
      if (this.shootingStars.length > 0 && starVis > 0.04) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(this.w, 0);
        ctx.lineTo(this.w, sim.getGroundY(this.w));
        for (let x = this.w; x >= 0; x -= 24) {
          ctx.lineTo(x, sim.getGroundY(x) + 2);
        }
        ctx.closePath();
        ctx.clip();

        ctx.globalCompositeOperation = 'screen';
        ctx.lineCap = 'round';
        for (let i = 0; i < this.shootingStars.length; i++) {
          const ss = this.shootingStars[i];
          const env = Math.sin(clamp(ss.life / ss.maxLife, 0, 1) * Math.PI);
          const a = env * starVis;
          if (a < 0.02) continue;

          const hx = ss.x;
          const hy = ss.y;
          const tx = hx - ss.vx * ss.trailLen;
          const ty = hy - ss.vy * ss.trailLen;

          // 外柔光尾晕
          const sg = ctx.createLinearGradient(hx, hy, tx, ty);
          if (ss.warmTint) {
            sg.addColorStop(0.0, `rgba(255, 248, 212, ${(a * 0.96).toFixed(3)})`);
            sg.addColorStop(0.45, `rgba(255, 224, 152, ${(a * 0.45).toFixed(3)})`);
            sg.addColorStop(1.0, 'rgba(200, 224, 255, 0)');
          } else {
            sg.addColorStop(0.0, `rgba(248, 254, 255, ${(a * 0.96).toFixed(3)})`);
            sg.addColorStop(0.45, `rgba(176, 228, 255, ${(a * 0.45).toFixed(3)})`);
            sg.addColorStop(1.0, 'rgba(176, 228, 255, 0)');
          }
          ctx.strokeStyle = sg;
          ctx.lineWidth = ss.fromTap ? 3.2 : 2.5;
          ctx.beginPath();
          ctx.moveTo(hx, hy);
          ctx.lineTo(tx, ty);
          ctx.stroke();

          // 流星头部晶莹微光星芒
          const hg = ctx.createRadialGradient(hx, hy, 0.5, hx, hy, ss.fromTap ? 14 : 11);
          hg.addColorStop(0, `rgba(255, 255, 246, ${(a * 0.95).toFixed(3)})`);
          hg.addColorStop(0.42, ss.warmTint ? `rgba(255, 224, 146, ${(a * 0.50).toFixed(3)})` : `rgba(176, 232, 255, ${(a * 0.50).toFixed(3)})`);
          hg.addColorStop(1, 'rgba(176, 232, 255, 0)');
          ctx.fillStyle = hg;
          ctx.beginPath();
          ctx.arc(hx, hy, ss.fromTap ? 14 : 11, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 2) 海湾或草坡上的落星星尘涟漪（可轻点拾取许愿！）
      if (this.starRipples.length > 0 && nf > 0.16) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (let i = 0; i < this.starRipples.length; i++) {
          const sr = this.starRipples[i];
          const env = clamp(sr.life / 3.0, 0, 1) * smoothstep(0.16, 0.55, nf);
          const pulse = 0.72 + 0.28 * Math.sin(t * 3.6 + sr.phase);
          const a = env * pulse;
          if (a < 0.03) continue;

          // 贴地/贴海椭圆星辉涟漪（单位圆等比缩放，四面零硬边）
          ctx.save();
          ctx.translate(sr.x, sr.y);
          ctx.scale(22 * (0.85 + 0.18 * pulse), 8.2 * (0.85 + 0.18 * pulse));
          const rg = ctx.createRadialGradient(0, 0, 0.08, 0, 0, 1);
          rg.addColorStop(0.0, `rgba(255, 250, 212, ${(a * 0.65).toFixed(3)})`);
          rg.addColorStop(0.45, `rgba(176, 230, 255, ${(a * 0.34).toFixed(3)})`);
          rg.addColorStop(1.0, 'rgba(148, 206, 255, 0)');
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(0, 0, 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // 扩散星尘水纹环
          const ringP = (t * 0.55 + sr.phase) % 1;
          const ringA = Math.sin(ringP * Math.PI) * env * 0.56;
          ctx.strokeStyle = `rgba(240, 248, 255, ${ringA.toFixed(3)})`;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.ellipse(sr.x, sr.y, lerp(6, 26, ringP), lerp(2.2, 9.2, ringP), 0, 0, Math.PI * 2);
          ctx.stroke();

          // 中心柔和呼吸四角星芒
          const arm = 5.5 + pulse * 3.0;
          ctx.strokeStyle = `rgba(255, 252, 224, ${(a * 0.92).toFixed(3)})`;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(sr.x - arm, sr.y - 2); ctx.lineTo(sr.x + arm, sr.y - 2);
          ctx.moveTo(sr.x, sr.y - 2 - arm); ctx.lineTo(sr.x, sr.y - 2 + arm);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 3) 拾取落星星尘时绽放的金银微光粒子
      if (this.meteorMotes.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (let i = 0; i < this.meteorMotes.length; i++) {
          const m = this.meteorMotes[i];
          const a = clamp(m.life / m.maxLife, 0, 1);
          ctx.fillStyle = m.gold
            ? `rgba(255, 240, 174, ${(a * 0.94).toFixed(3)})`
            : `rgba(202, 238, 255, ${(a * 0.92).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.NightAtmosphere = NightAtmosphere;
})(window);
