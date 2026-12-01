// 《山海经》水墨山峦视差、云雾粒子与进化光效双画布引擎（支持 60Hz~144Hz 自适应帧率）
(function (global) {
  "use strict";

  function hexToRgb(hex) {
    const h = (hex || "#2F5D62").replace("#", "");
    return {
      r: parseInt(h.substring(0, 2), 16) || 47,
      g: parseInt(h.substring(2, 4), 16) || 93,
      b: parseInt(h.substring(4, 6), 16) || 98
    };
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  // 生成宣纸纤维无缝平铺纹理缓存
  function createPaperPattern(ctx) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const g = c.getContext("2d");

    // 极细腻纸浆颗粒
    for (let i = 0; i < 1600; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const a = Math.random() * 0.032;
      g.fillStyle = Math.random() > 0.5
        ? `rgba(115, 98, 72, ${a.toFixed(3)})`
        : `rgba(255, 252, 245, ${a.toFixed(3)})`;
      g.fillRect(x, y, Math.random() * 1.8 + 0.5, Math.random() * 1.8 + 0.5);
    }
    // 微弱桑皮宣纸短纤维
    g.lineWidth = 0.6;
    for (let i = 0; i < 65; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const len = 8 + Math.random() * 18;
      const ang = (Math.random() - 0.5) * 0.6;
      g.strokeStyle = `rgba(128, 112, 86, ${(0.018 + Math.random() * 0.022).toFixed(3)})`;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      g.stroke();
    }
    return ctx.createPattern(c, "repeat");
  }

  class ShanhaiCanvasFX {
    constructor(bgCanvas, fxCanvas) {
      this.bgCanvas = bgCanvas;
      this.fxCanvas = fxCanvas;
      this.bgCtx = bgCanvas.getContext("2d");
      this.fxCtx = fxCanvas.getContext("2d");

      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);

      this.scrollX = 0;
      this.time = 0;
      this.nightMode = false;

      this.targetTheme = hexToRgb("#2F5D62");
      this.currentTheme = { r: 47, g: 93, b: 98 };
      this.particleMode = "mist";

      this.paperPattern = createPaperPattern(this.bgCtx);
      this.clouds = [];
      this.ambientParticles = [];
      this.cursorDust = [];
      this.fxBursts = [];
      this.fxRings = [];
      this.fxFlashes = [];

      this.resize();
      this._initClouds();
      this._initAmbientParticles();
    }

    resize() {
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);

      [this.bgCanvas, this.fxCanvas].forEach((cv) => {
        cv.width = Math.round(this.width * this.dpr);
        cv.height = Math.round(this.height * this.dpr);
        cv.style.width = this.width + "px";
        cv.style.height = this.height + "px";
      });

      this.bgCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.fxCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    setTheme(hex, particleMode) {
      this.targetTheme = hexToRgb(hex);
      this.particleMode = particleMode || "mist";
    }

    setNightMode(isNight) {
      this.nightMode = !!isNight;
    }

    setScroll(scrollX) {
      this.scrollX = scrollX;
    }

    _initClouds() {
      this.clouds = [];
      for (let i = 0; i < 16; i++) {
        this.clouds.push({
          x: Math.random() * (this.width + 600) - 300,
          y: this.height * (0.14 + Math.random() * 0.72),
          rx: 180 + Math.random() * 240,
          ry: 55 + Math.random() * 85,
          vx: 4 + Math.random() * 10,
          parallax: 0.08 + Math.random() * 0.16,
          alpha: 0.032 + Math.random() * 0.045,
          phase: Math.random() * Math.PI * 2
        });
      }
    }

    _initAmbientParticles() {
      this.ambientParticles = [];
      const count = 78;
      for (let i = 0; i < count; i++) {
        this.ambientParticles.push(this._makeAmbientParticle(true));
      }
    }

    _makeAmbientParticle(randomPos) {
      return {
        x: randomPos ? Math.random() * this.width : (Math.random() > 0.5 ? -10 : this.width + 10),
        y: randomPos ? Math.random() * this.height : Math.random() * this.height,
        size: 1.5 + Math.random() * 3.4,
        vx: (Math.random() - 0.5) * 14,
        vy: -6 - Math.random() * 14,
        alpha: 0.16 + Math.random() * 0.36,
        phase: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 1.1
      };
    }

    // 鼠标划过卷轴时播撒极轻墨尘
    spawnCursorDust(x, y) {
      if (this.cursorDust.length > 48) return;
      if (Math.random() > 0.45) return;
      this.cursorDust.push({
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 18,
        vy: -8 - Math.random() * 16,
        r: 1.4 + Math.random() * 2.6,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.45
      });
    }

    // 进化光效：水墨波纹 + 星象金环 + 矿物光尘升腾
    triggerEvolution(x, y, hexColor, stage) {
      const rgb = hexToRgb(hexColor);
      const isFinal = (stage === 3);

      // 中心柔光脉冲
      this.fxFlashes.push({
        x, y,
        r: isFinal ? 300 : 210,
        rgb,
        life: 0,
        maxLife: isFinal ? 1.15 : 0.78,
        strength: isFinal ? 0.42 : 0.28
      });

      // 多重水墨扩散波 + 星象细环
      const ringCount = isFinal ? 4 : 2;
      for (let i = 0; i < ringCount; i++) {
        this.fxRings.push({
          x, y,
          r0: 26 + i * 16,
          r1: (isFinal ? 310 : 220) + i * 48,
          rgb: i === 1 && isFinal ? { r: 200, g: 155, b: 60 } : rgb,
          dashed: i % 2 === 1,
          lineWidth: i === 0 ? 3.2 : 1.5,
          delay: i * 0.085,
          life: 0,
          maxLife: (isFinal ? 1.25 : 0.88) + i * 0.12
        });
      }

      // 矿物光尘与墨点爆发
      const count = isFinal ? 88 : 52;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
        const speed = (isFinal ? 90 : 65) + Math.random() * (isFinal ? 210 : 145);
        const isGold = isFinal && Math.random() < 0.38;
        const isVermilion = Math.random() < 0.22;
        const col = isGold
          ? { r: 214, g: 170, b: 78 }
          : isVermilion
            ? { r: 184, g: 59, b: 42 }
            : rgb;
        this.fxBursts.push({
          x: x + Math.cos(ang) * (10 + Math.random() * 24),
          y: y + Math.sin(ang) * (10 + Math.random() * 24),
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed - 35,
          size: (isFinal ? 2.0 : 1.6) + Math.random() * 3.8,
          rgb: col,
          life: 0,
          maxLife: 0.75 + Math.random() * 0.75,
          swirl: (Math.random() - 0.5) * 2.2
        });
      }
    }

    // 轻盈水墨涟漪（点击热区或坐标点）
    triggerInkRipple(x, y, hexColor) {
      const rgb = hexToRgb(hexColor || "#B83B2A");
      for (let i = 0; i < 2; i++) {
        this.fxRings.push({
          x, y,
          r0: 8,
          r1: 68 + i * 28,
          rgb,
          dashed: i === 1,
          lineWidth: i === 0 ? 2.0 : 1.0,
          delay: i * 0.07,
          life: 0,
          maxLife: 0.62 + i * 0.1
        });
      }
    }

    update(dt) {
      this.time += dt;
      const smooth = 1 - Math.exp(-3.2 * dt);
      this.currentTheme.r = lerp(this.currentTheme.r, this.targetTheme.r, smooth);
      this.currentTheme.g = lerp(this.currentTheme.g, this.targetTheme.g, smooth);
      this.currentTheme.b = lerp(this.currentTheme.b, this.targetTheme.b, smooth);

      this._drawBackground(dt);
      this._drawForegroundFX(dt);
    }

    _drawBackground(dt) {
      const ctx = this.bgCtx;
      const w = this.width;
      const h = this.height;
      ctx.clearRect(0, 0, w, h);

      // 1. 宣纸纹理铺底
      if (this.paperPattern) {
        ctx.save();
        ctx.globalAlpha = this.nightMode ? 0.25 : 0.85;
        ctx.fillStyle = this.paperPattern;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }

      // 2. 顶部与底部的古卷淡淡晕染
      const tr = Math.round(this.currentTheme.r);
      const tg = Math.round(this.currentTheme.g);
      const tb = Math.round(this.currentTheme.b);
      const topGlow = ctx.createRadialGradient(w * 0.35, h * 0.18, 20, w * 0.35, h * 0.18, w * 0.72);
      if (this.nightMode) {
        topGlow.addColorStop(0, "rgba(184, 72, 48, 0.16)");
        topGlow.addColorStop(1, "rgba(24, 19, 18, 0)");
      } else {
        topGlow.addColorStop(0, `rgba(${tr}, ${tg}, ${tb}, 0.085)`);
        topGlow.addColorStop(1, `rgba(${tr}, ${tg}, ${tb}, 0)`);
      }
      ctx.fillStyle = topGlow;
      ctx.fillRect(0, 0, w, h);

      // 3. 三层视差手绘水墨山峦
      this._drawMountainLayer(ctx, 0.06, h * 0.73, 120, 0.0022, 1.1, this.nightMode ? "rgba(62, 46, 42, 0.26)" : `rgba(${tr}, ${tg}, ${tb}, 0.065)`);
      this._drawMountainLayer(ctx, 0.13, h * 0.80, 92,  0.0031, 2.7, this.nightMode ? "rgba(48, 36, 33, 0.36)" : `rgba(${Math.round(tr * 0.7)}, ${Math.round(tg * 0.7)}, ${Math.round(tb * 0.7)}, 0.085)`);
      this._drawMountainLayer(ctx, 0.22, h * 0.88, 62,  0.0044, 4.3, this.nightMode ? "rgba(32, 24, 22, 0.48)" : "rgba(56, 52, 46, 0.075)");

      // 4. 飘逸水墨烟岚云雾
      for (let i = 0; i < this.clouds.length; i++) {
        const cl = this.clouds[i];
        cl.x += cl.vx * dt;
        const drawX = ((cl.x - this.scrollX * cl.parallax) % (w + cl.rx * 2.4) + (w + cl.rx * 2.4)) % (w + cl.rx * 2.4) - cl.rx * 1.2;
        const drawY = cl.y + Math.sin(this.time * 0.45 + cl.phase) * 10;

        ctx.save();
        ctx.translate(drawX, drawY);
        ctx.scale(1, cl.ry / cl.rx);
        const grd = ctx.createRadialGradient(0, 0, cl.rx * 0.08, 0, 0, cl.rx);
        if (this.nightMode) {
          grd.addColorStop(0, `rgba(184, 88, 62, ${(cl.alpha * 0.85).toFixed(3)})`);
          grd.addColorStop(1, "rgba(24, 19, 18, 0)");
        } else {
          grd.addColorStop(0, `rgba(${tr}, ${tg}, ${tb}, ${cl.alpha.toFixed(3)})`);
          grd.addColorStop(0.55, `rgba(250, 246, 238, ${(cl.alpha * 1.2).toFixed(3)})`);
          grd.addColorStop(1, "rgba(243, 237, 224, 0)");
        }
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.arc(0, 0, cl.rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 5. 地域专属浮动氛围粒子
      this._updateAndDrawAmbientParticles(ctx, dt, tr, tg, tb);

      // 6. 鼠标划过的细微墨尘
      for (let i = this.cursorDust.length - 1; i >= 0; i--) {
        const p = this.cursorDust[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          this.cursorDust.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const t = 1 - p.life / p.maxLife;
        ctx.fillStyle = this.nightMode
          ? `rgba(240, 178, 128, ${(t * 0.35).toFixed(3)})`
          : `rgba(${tr}, ${tg}, ${tb}, ${(t * 0.28).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * t, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _drawMountainLayer(ctx, parallax, baseY, amp, freq, seed, fillStyle) {
      const w = this.width;
      const h = this.height;
      const offset = this.scrollX * parallax;
      const step = 28;

      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w + step; x += step) {
        const wx = x + offset;
        const y = baseY
          - Math.sin(wx * freq + seed) * amp * 0.55
          - Math.sin(wx * freq * 2.15 + seed * 1.7) * amp * 0.28
          - Math.cos(wx * freq * 0.48 - seed) * amp * 0.35;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();

      const grad = ctx.createLinearGradient(0, baseY - amp, 0, h);
      grad.addColorStop(0, fillStyle);
      grad.addColorStop(1, "rgba(243, 237, 224, 0)");
      ctx.fillStyle = grad;
      ctx.fill();
    }

    _updateAndDrawAmbientParticles(ctx, dt, tr, tg, tb) {
      const w = this.width;
      const h = this.height;
      const mode = this.particleMode;

      for (let i = 0; i < this.ambientParticles.length; i++) {
        const p = this.ambientParticles[i];
        p.phase += dt * 1.3;
        p.rot += p.vrot * dt;

        if (mode === "leaf") {
          // 九尾狐：青丘竹叶斜飘
          p.x += (16 + Math.sin(p.phase) * 14) * dt;
          p.y += (14 + Math.cos(p.phase * 0.7) * 6) * dt;
        } else if (mode === "ember") {
          // 烛龙：上升暖红火星
          p.x += Math.sin(p.phase * 1.8) * 18 * dt;
          p.y -= (20 + p.size * 5) * dt;
        } else if (mode === "gold") {
          // 凤凰：暖金微尘缓浮
          p.x += Math.cos(p.phase) * 10 * dt;
          p.y -= (9 + p.size * 2.2) * dt;
        } else if (mode === "bubble") {
          // 鲛人：沧海珠沫轻升
          p.x += Math.sin(p.phase * 1.4) * 12 * dt;
          p.y -= (14 + p.size * 3) * dt;
        } else if (mode === "ripple") {
          // 玄龟：幽水微尘慢漂
          p.x += (Math.sin(p.phase * 0.8) * 8) * dt;
          p.y += (Math.cos(p.phase * 0.6) * 6) * dt;
        } else {
          // 灵蛇 / 总览：水墨薄岚轻拂
          p.x += (10 + Math.sin(p.phase) * 8) * dt;
          p.y -= (5 + Math.cos(p.phase) * 4) * dt;
        }

        // 边界环绕
        if (p.x > w + 20) p.x = -16;
        if (p.x < -20) p.x = w + 16;
        if (p.y < -20) p.y = h + 16;
        if (p.y > h + 20) p.y = -16;

        const pulse = 0.65 + 0.35 * Math.sin(p.phase);
        const a = p.alpha * pulse;

        ctx.save();
        ctx.translate(p.x, p.y);
        if (mode === "leaf") {
          ctx.rotate(p.rot);
          ctx.fillStyle = `rgba(74, 124, 111, ${(a * 0.85).toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size * 2.1, p.size * 0.65, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (mode === "bubble") {
          ctx.strokeStyle = `rgba(46, 91, 112, ${(a * 0.95).toFixed(3)})`;
          ctx.fillStyle = `rgba(255, 255, 255, ${(a * 0.45).toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 1.15, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (mode === "ember") {
          const glowCol = this.nightMode ? `rgba(246, 152, 92, ${(a * 1.45).toFixed(3)})` : `rgba(184, 59, 42, ${(a * 1.15).toFixed(3)})`;
          ctx.fillStyle = glowCol;
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.95, 0, Math.PI * 2);
          ctx.fill();
        } else if (mode === "gold") {
          ctx.fillStyle = `rgba(200, 155, 60, ${(a * 1.25).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.95, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(${tr}, ${tg}, ${tb}, ${(a * 0.85).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.85, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    _drawForegroundFX(dt) {
      const ctx = this.fxCtx;
      ctx.clearRect(0, 0, this.width, this.height);

      // 1. 中心进化柔光脉冲
      for (let i = this.fxFlashes.length - 1; i >= 0; i--) {
        const fl = this.fxFlashes[i];
        fl.life += dt;
        if (fl.life >= fl.maxLife) {
          this.fxFlashes.splice(i, 1);
          continue;
        }
        const p = fl.life / fl.maxLife;
        const a = Math.sin(p * Math.PI) * fl.strength;
        const curR = fl.r * (0.45 + p * 0.75);
        const grad = ctx.createRadialGradient(fl.x, fl.y, 4, fl.x, fl.y, curR);
        grad.addColorStop(0, `rgba(255, 248, 226, ${(a * 1.25).toFixed(3)})`);
        grad.addColorStop(0.45, `rgba(${fl.rgb.r}, ${fl.rgb.g}, ${fl.rgb.b}, ${(a * 0.7).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${fl.rgb.r}, ${fl.rgb.g}, ${fl.rgb.b}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(fl.x, fl.y, curR, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. 扩散水墨波纹与星象细环
      for (let i = this.fxRings.length - 1; i >= 0; i--) {
        const rg = this.fxRings[i];
        rg.life += dt;
        if (rg.life < rg.delay) continue;
        const t = (rg.life - rg.delay) / rg.maxLife;
        if (t >= 1) {
          this.fxRings.splice(i, 1);
          continue;
        }
        const ease = 1 - Math.pow(1 - t, 3);
        const r = lerp(rg.r0, rg.r1, ease);
        const a = (1 - t) * 0.72;

        ctx.save();
        ctx.translate(rg.x, rg.y);
        if (rg.dashed) {
          ctx.rotate(t * 0.65);
          ctx.setLineDash([8, 7]);
        }
        ctx.strokeStyle = `rgba(${rg.rgb.r}, ${rg.rgb.g}, ${rg.rgb.b}, ${a.toFixed(3)})`;
        ctx.lineWidth = rg.lineWidth * (1 - t * 0.55);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 3. 矿物光尘爆发粒子
      for (let i = this.fxBursts.length - 1; i >= 0; i--) {
        const pt = this.fxBursts[i];
        pt.life += dt;
        if (pt.life >= pt.maxLife) {
          this.fxBursts.splice(i, 1);
          continue;
        }
        const drag = Math.exp(-2.6 * dt);
        pt.vx *= drag;
        pt.vy = pt.vy * drag - 18 * dt;
        pt.x += (pt.vx + Math.sin(pt.life * 5) * pt.swirl * 12) * dt;
        pt.y += pt.vy * dt;

        const t = pt.life / pt.maxLife;
        const a = (1 - t) * (1 - t * 0.35);
        ctx.fillStyle = `rgba(${pt.rgb.r}, ${pt.rgb.g}, ${pt.rgb.b}, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * (1 - t * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  global.ShanhaiCanvasFX = ShanhaiCanvasFX;
})(window);
