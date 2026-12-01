// 《山海经》六异兽水墨视差、地域生态粒子与专属化形光效引擎 v2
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

  function createPaperPattern(ctx) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const g = c.getContext("2d");

    for (let i = 0; i < 1600; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const a = Math.random() * 0.032;
      g.fillStyle = Math.random() > 0.5
        ? `rgba(115, 98, 72, ${a.toFixed(3)})`
        : `rgba(255, 252, 245, ${a.toFixed(3)})`;
      g.fillRect(x, y, Math.random() * 1.8 + 0.5, Math.random() * 1.8 + 0.5);
    }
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

      // 前景化形专属特效池
      this.fxBursts = [];   // 粒子（圆点 / 羽毛 / 竹叶 / 明珠 / 火星 / 墨滴）
      this.fxRings = [];    // 圆形波纹 / 椭圆水波 / 日蚀环
      this.fxFlashes = [];  // 柔和光晕
      this.fxRibbons = [];  // 水墨螺旋丝带 / 九尾弧光 / 凤凰金芒 / 烛龙竖瞳光束 / 玄龟地裂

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
      for (let i = 0; i < 78; i++) {
        this.ambientParticles.push({
          x: Math.random() * this.width,
          y: Math.random() * this.height,
          size: 1.5 + Math.random() * 3.4,
          vx: (Math.random() - 0.5) * 14,
          vy: -6 - Math.random() * 14,
          alpha: 0.16 + Math.random() * 0.36,
          phase: Math.random() * Math.PI * 2,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 1.1
        });
      }
    }

    spawnCursorDust(x, y) {
      if (this.cursorDust.length > 48 || Math.random() > 0.45) return;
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

    // ==================== 6 异兽专属化形光效编排 ====================
    triggerEvolution(beastId, x, y, groundY, hexColor, stage) {
      const rgb = hexToRgb(hexColor);
      const isFinal = (stage === 3);
      const isReset = (stage === 0);

      if (isReset) {
        // 归于剪影：向心收墨环
        this.fxRings.push({
          kind: "circle", x, y,
          r0: 230, r1: 24,
          rgb: { r: 42, g: 40, b: 37 },
          dashed: true, lineWidth: 2.2, delay: 0, life: 0, maxLife: 0.72
        });
        for (let i = 0; i < 28; i++) {
          const ang = (Math.PI * 2 * i) / 28;
          const dist = 140 + Math.random() * 90;
          this.fxBursts.push({
            shape: "ink",
            x: x + Math.cos(ang) * dist,
            y: y + Math.sin(ang) * dist,
            vx: -Math.cos(ang) * (150 + Math.random() * 80),
            vy: -Math.sin(ang) * (150 + Math.random() * 80),
            size: 2.4 + Math.random() * 3.5,
            rot: ang, vrot: 1,
            rgb: { r: 35, g: 34, b: 31 },
            life: 0, maxLife: 0.65, drag: 1.8, gravity: 0, swirl: 0
          });
        }
        return;
      }

      // 中心柔光脉冲（灵蛇走克制宣纸留白路线，降低冲光感）
      this.fxFlashes.push({
        x, y,
        r: isFinal ? (beastId === "01" ? 230 : 330) : (beastId === "01" ? 160 : 220),
        rgb: beastId === "04" ? { r: 224, g: 180, b: 78 } : rgb,
        life: 0,
        maxLife: isFinal ? 1.1 : 0.75,
        strength: beastId === "01" ? (isFinal ? 0.18 : 0.12) : (isFinal ? 0.45 : 0.28)
      });

      if (beastId === "01") {
        // 壹·灵蛇：克制淡墨笔锋 + 幽谷微尘（去水花与水波感，突出本体 WebGL 宣纸洇墨）
        const ribbonCount = isFinal ? 2 : 1;
        for (let i = 0; i < ribbonCount; i++) {
          this.fxRibbons.push({
            kind: "spiral",
            x, y: groundY - 24,
            startAngle: (Math.PI * 2 * i) / ribbonCount + 0.4,
            radius: (isFinal ? 135 : 95) + i * 18,
            rise: isFinal ? 290 : 185,
            rgb: i === 0 ? rgb : { r: 72, g: 70, b: 65 },
            width: isFinal ? 2.1 : 1.6,
            life: 0, maxLife: isFinal ? 1.05 : 0.8
          });
        }
        this._spawnParticles(isFinal ? 26 : 16, x, y, "ink", { r: 58, g: 68, b: 68 }, rgb, isFinal ? 125 : 85, -45);

      } else if (beastId === "02") {
        // 贰·九尾狐：九道青绿幻尾扇弧 + 飞舞竹叶与狐火光尘
        const arcCount = stage === 1 ? 3 : stage === 2 ? 6 : 9;
        for (let i = 0; i < arcCount; i++) {
          const spread = -Math.PI * 0.85 + (i / Math.max(1, arcCount - 1)) * Math.PI * 0.7;
          this.fxRibbons.push({
            kind: "tailArc",
            x, y: y + 30,
            angle: spread,
            length: (isFinal ? 240 : 155) + (i % 3) * 28,
            curve: (i % 2 === 0 ? 1 : -1) * (48 + (i % 3) * 18),
            rgb: i % 3 === 0 ? { r: 214, g: 186, b: 162 } : rgb,
            width: isFinal ? 5.2 : 3.6,
            delay: i * 0.032,
            life: 0, maxLife: isFinal ? 1.15 : 0.85
          });
        }
        this._spawnParticles(isFinal ? 56 : 32, x, y, "leaf", rgb, { r: 196, g: 158, b: 132 }, isFinal ? 190 : 130, -40);

      } else if (beastId === "03") {
        // 叁·烛龙：竖瞳金红光柱 + 日蚀黑朱双环 + 炽烈上升火星
        this.fxRibbons.push({
          kind: "verticalBeam",
          x, y: y - 35,
          height: isFinal ? 560 : 320,
          width: isFinal ? 46 : 26,
          rgb: { r: 230, g: 98, b: 56 },
          life: 0, maxLife: isFinal ? 1.05 : 0.72
        });
        for (let i = 0; i < (isFinal ? 3 : 2); i++) {
          this.fxRings.push({
            kind: "circle", x, y,
            r0: 32 + i * 24, r1: (isFinal ? 330 : 210) + i * 55,
            rgb: i === 0 ? { r: 30, g: 24, b: 22 } : { r: 204, g: 72, b: 46 },
            dashed: i === 2, lineWidth: i === 0 ? 5.0 : 2.2,
            delay: i * 0.075, life: 0, maxLife: 1.15 + i * 0.1
          });
        }
        this._spawnParticles(isFinal ? 95 : 52, x, y, "spark", { r: 226, g: 94, b: 52 }, { r: 246, g: 192, b: 108 }, isFinal ? 250 : 160, -110);

      } else if (beastId === "04") {
        // 肆·凤凰：旋转暖金日光射线 + 手绘五采凤羽漫天飘散
        this.fxRibbons.push({
          kind: "sunbeam",
          x, y: y - 10,
          rays: isFinal ? 16 : 10,
          radius: isFinal ? 320 : 210,
          rgb: { r: 212, g: 164, b: 64 },
          life: 0, maxLife: isFinal ? 1.45 : 0.95
        });
        for (let i = 0; i < 2; i++) {
          this.fxRings.push({
            kind: "circle", x, y,
            r0: 25, r1: (isFinal ? 300 : 190) + i * 40,
            rgb: i === 0 ? { r: 208, g: 162, b: 64 } : { r: 184, g: 59, b: 42 },
            dashed: i === 1, lineWidth: i === 0 ? 2.6 : 1.5,
            delay: i * 0.08, life: 0, maxLife: 1.1
          });
        }
        this._spawnParticles(isFinal ? 46 : 26, x, y, "feather", { r: 204, g: 156, b: 62 }, { r: 184, g: 68, b: 48 }, isFinal ? 210 : 145, -80);
        this._spawnParticles(isFinal ? 44 : 20, x, y, "spark", { r: 228, g: 188, b: 92 }, { r: 74, g: 124, b: 111 }, isFinal ? 180 : 120, -60);

      } else if (beastId === "05") {
        // 伍·鲛人：多层沧海椭圆水波 + 泣泪成珠升腾明珠 + 水绡涟漪
        const waveCount = isFinal ? 5 : 3;
        for (let i = 0; i < waveCount; i++) {
          this.fxRings.push({
            kind: "ellipse", x, y: groundY - i * 18,
            r0: 24 + i * 12, r1: (isFinal ? 290 : 190) + i * 32,
            rgb: i % 2 === 0 ? rgb : { r: 168, g: 205, b: 218 },
            dashed: i % 2 === 1, lineWidth: 2.2,
            delay: i * 0.09, life: 0, maxLife: 1.25
          });
        }
        this._spawnParticles(isFinal ? 54 : 30, x, y + 30, "pearl", { r: 235, g: 244, b: 246 }, rgb, isFinal ? 150 : 105, -135);

      } else if (beastId === "06") {
        // 陆·玄龟：重岳踏地基线墨裂冲击波 + 青铜玄甲古尘
        this.fxRibbons.push({
          kind: "groundCrack",
          x, y: groundY,
          span: isFinal ? 310 : 200,
          branches: isFinal ? 10 : 6,
          rgb: { r: 110, g: 44, b: 44 },
          life: 0, maxLife: isFinal ? 1.35 : 0.95
        });
        for (let i = 0; i < (isFinal ? 3 : 2); i++) {
          this.fxRings.push({
            kind: "ellipse", x, y: groundY,
            r0: 28, r1: (isFinal ? 320 : 210) + i * 45,
            rgb: i === 0 ? { r: 42, g: 38, b: 36 } : rgb,
            dashed: i === 2, lineWidth: i === 0 ? 4.2 : 2.0,
            delay: i * 0.08, life: 0, maxLife: 1.05
          });
        }
        this._spawnParticles(isFinal ? 68 : 38, x, groundY - 12, "ink", rgb, { r: 62, g: 56, b: 52 }, isFinal ? 230 : 150, -140);
      }
    }

    _spawnParticles(count, x, y, shape, rgb1, rgb2, maxSpeed, liftY) {
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
        const speed = maxSpeed * (0.35 + Math.random() * 0.75);
        this.fxBursts.push({
          shape,
          x: x + Math.cos(ang) * (8 + Math.random() * 26),
          y: y + Math.sin(ang) * (8 + Math.random() * 26),
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed + liftY * (0.5 + Math.random() * 0.7),
          size: shape === "feather" ? (6 + Math.random() * 7) : (2.2 + Math.random() * 4.0),
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 4.5,
          rgb: Math.random() < 0.62 ? rgb1 : rgb2,
          life: 0,
          maxLife: (shape === "feather" || shape === "pearl" ? 1.2 : 0.82) + Math.random() * 0.75,
          drag: shape === "feather" ? 2.1 : 2.5,
          gravity: shape === "feather" ? 28 : shape === "droplet" ? 95 : shape === "pearl" ? -32 : 0,
          swirl: (Math.random() - 0.5) * 2.8
        });
      }
    }

    triggerInkRipple(x, y, hexColor) {
      const rgb = hexToRgb(hexColor || "#B83B2A");
      for (let i = 0; i < 2; i++) {
        this.fxRings.push({
          kind: "circle", x, y,
          r0: 8, r1: 72 + i * 32,
          rgb, dashed: i === 1, lineWidth: i === 0 ? 2.0 : 1.0,
          delay: i * 0.065, life: 0, maxLife: 0.65 + i * 0.1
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

      if (this.paperPattern) {
        ctx.save();
        ctx.globalAlpha = this.nightMode ? 0.25 : 0.85;
        ctx.fillStyle = this.paperPattern;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }

      const tr = Math.round(this.currentTheme.r);
      const tg = Math.round(this.currentTheme.g);
      const tb = Math.round(this.currentTheme.b);
      const topGlow = ctx.createRadialGradient(w * 0.35, h * 0.18, 20, w * 0.35, h * 0.18, w * 0.72);
      if (this.nightMode) {
        topGlow.addColorStop(0, "rgba(184, 72, 48, 0.18)");
        topGlow.addColorStop(1, "rgba(24, 19, 18, 0)");
      } else {
        topGlow.addColorStop(0, `rgba(${tr}, ${tg}, ${tb}, 0.09)`);
        topGlow.addColorStop(1, `rgba(${tr}, ${tg}, ${tb}, 0)`);
      }
      ctx.fillStyle = topGlow;
      ctx.fillRect(0, 0, w, h);

      this._drawMountainLayer(ctx, 0.06, h * 0.73, 120, 0.0022, 1.1, this.nightMode ? "rgba(62, 46, 42, 0.26)" : `rgba(${tr}, ${tg}, ${tb}, 0.065)`);
      this._drawMountainLayer(ctx, 0.13, h * 0.80, 92,  0.0031, 2.7, this.nightMode ? "rgba(48, 36, 33, 0.36)" : `rgba(${Math.round(tr * 0.7)}, ${Math.round(tg * 0.7)}, ${Math.round(tb * 0.7)}, 0.085)`);
      this._drawMountainLayer(ctx, 0.22, h * 0.88, 62,  0.0044, 4.3, this.nightMode ? "rgba(32, 24, 22, 0.48)" : "rgba(56, 52, 46, 0.075)");

      for (let i = 0; i < this.clouds.length; i++) {
        const cl = this.clouds[i];
        cl.x += cl.vx * dt;
        const span = w + cl.rx * 2.4;
        const drawX = (((cl.x - this.scrollX * cl.parallax) % span) + span) % span - cl.rx * 1.2;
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

      this._updateAndDrawAmbientParticles(ctx, dt, tr, tg, tb);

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
          p.x += (16 + Math.sin(p.phase) * 14) * dt;
          p.y += (14 + Math.cos(p.phase * 0.7) * 6) * dt;
        } else if (mode === "ember") {
          p.x += Math.sin(p.phase * 1.8) * 18 * dt;
          p.y -= (20 + p.size * 5) * dt;
        } else if (mode === "gold") {
          p.x += Math.cos(p.phase) * 10 * dt;
          p.y -= (9 + p.size * 2.2) * dt;
        } else if (mode === "bubble") {
          p.x += Math.sin(p.phase * 1.4) * 12 * dt;
          p.y -= (14 + p.size * 3) * dt;
        } else if (mode === "ripple") {
          p.x += Math.sin(p.phase * 0.8) * 8 * dt;
          p.y += Math.cos(p.phase * 0.6) * 6 * dt;
        } else {
          p.x += (10 + Math.sin(p.phase) * 8) * dt;
          p.y -= (5 + Math.cos(p.phase) * 4) * dt;
        }

        if (p.x > w + 20) p.x = -16;
        if (p.x < -20) p.x = w + 16;
        if (p.y < -20) p.y = h + 16;
        if (p.y > h + 20) p.y = -16;

        const a = p.alpha * (0.65 + 0.35 * Math.sin(p.phase));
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
          ctx.fillStyle = this.nightMode
            ? `rgba(246, 152, 92, ${(a * 1.45).toFixed(3)})`
            : `rgba(184, 59, 42, ${(a * 1.15).toFixed(3)})`;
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

      // 1. 中心光晕脉冲
      for (let i = this.fxFlashes.length - 1; i >= 0; i--) {
        const fl = this.fxFlashes[i];
        fl.life += dt;
        if (fl.life >= fl.maxLife) {
          this.fxFlashes.splice(i, 1);
          continue;
        }
        const p = fl.life / fl.maxLife;
        const a = Math.sin(p * Math.PI) * fl.strength;
        const curR = fl.r * (0.45 + p * 0.78);
        const grad = ctx.createRadialGradient(fl.x, fl.y, 4, fl.x, fl.y, curR);
        grad.addColorStop(0, `rgba(255, 248, 226, ${(a * 1.2).toFixed(3)})`);
        grad.addColorStop(0.45, `rgba(${fl.rgb.r}, ${fl.rgb.g}, ${fl.rgb.b}, ${(a * 0.68).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${fl.rgb.r}, ${fl.rgb.g}, ${fl.rgb.b}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(fl.x, fl.y, curR, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. 异兽专属几何/水墨编排（螺旋丝带、九尾弧光、烛龙光柱、凤凰金芒、玄龟墨裂）
      for (let i = this.fxRibbons.length - 1; i >= 0; i--) {
        const rb = this.fxRibbons[i];
        rb.life += dt;
        if (rb.delay && rb.life < rb.delay) continue;
        const t = (rb.life - (rb.delay || 0)) / rb.maxLife;
        if (t >= 1) {
          this.fxRibbons.splice(i, 1);
          continue;
        }
        const fade = Math.sin(Math.min(1, t) * Math.PI);
        ctx.save();

        if (rb.kind === "spiral") {
          ctx.strokeStyle = `rgba(${rb.rgb.r}, ${rb.rgb.g}, ${rb.rgb.b}, ${(fade * 0.65).toFixed(3)})`;
          ctx.lineWidth = rb.width * (1 - t * 0.55);
          ctx.lineCap = "round";
          ctx.beginPath();
          const steps = 22;
          const head = t;
          const tail = Math.max(0, t - 0.36);
          for (let s = 0; s <= steps; s++) {
            const u = lerp(tail, head, s / steps);
            const ang = rb.startAngle + u * Math.PI * 3.1;
            const rad = rb.radius * (1 - u * 0.35);
            const px = rb.x + Math.cos(ang) * rad;
            const py = rb.y - u * rb.rise;
            if (s === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();

        } else if (rb.kind === "tailArc") {
          const ease = 1 - Math.pow(1 - t, 3);
          const len = rb.length * ease;
          const ex = rb.x + Math.cos(rb.angle) * len;
          const ey = rb.y + Math.sin(rb.angle) * len;
          const mx = (rb.x + ex) * 0.5 + Math.cos(rb.angle + Math.PI * 0.5) * rb.curve * ease;
          const my = (rb.y + ey) * 0.5 + Math.sin(rb.angle + Math.PI * 0.5) * rb.curve * ease;
          ctx.strokeStyle = `rgba(${rb.rgb.r}, ${rb.rgb.g}, ${rb.rgb.b}, ${(fade * 0.62).toFixed(3)})`;
          ctx.lineWidth = rb.width * (1 - t * 0.6);
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(rb.x, rb.y);
          ctx.quadraticCurveTo(mx, my, ex, ey);
          ctx.stroke();

        } else if (rb.kind === "verticalBeam") {
          const bw = rb.width * Math.sin(t * Math.PI);
          const grad = ctx.createLinearGradient(rb.x, rb.y - rb.height * 0.5, rb.x, rb.y + rb.height * 0.5);
          grad.addColorStop(0, `rgba(${rb.rgb.r}, ${rb.rgb.g}, ${rb.rgb.b}, 0)`);
          grad.addColorStop(0.5, `rgba(255, 224, 178, ${(fade * 0.72).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${rb.rgb.r}, ${rb.rgb.g}, ${rb.rgb.b}, 0)`);
          ctx.fillStyle = grad;
          ctx.fillRect(rb.x - bw * 0.5, rb.y - rb.height * 0.5, bw, rb.height);

        } else if (rb.kind === "sunbeam") {
          ctx.translate(rb.x, rb.y);
          ctx.rotate(t * 0.42);
          for (let r = 0; r < rb.rays; r++) {
            const ang = (Math.PI * 2 * r) / rb.rays;
            const len = rb.radius * (0.65 + (r % 2) * 0.35) * (0.4 + t * 0.6);
            ctx.save();
            ctx.rotate(ang);
            const g = ctx.createLinearGradient(0, 0, len, 0);
            g.addColorStop(0, `rgba(${rb.rgb.r}, ${rb.rgb.g}, ${rb.rgb.b}, ${(fade * 0.34).toFixed(3)})`);
            g.addColorStop(1, `rgba(${rb.rgb.r}, ${rb.rgb.g}, ${rb.rgb.b}, 0)`);
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.moveTo(0, -2);
            ctx.lineTo(len, -10);
            ctx.lineTo(len, 10);
            ctx.lineTo(0, 2);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }

        } else if (rb.kind === "groundCrack") {
          const ease = 1 - Math.pow(1 - Math.min(1, t * 2.1), 3);
          const alpha = (1 - t) * 0.78;
          ctx.strokeStyle = `rgba(${rb.rgb.r}, ${rb.rgb.g}, ${rb.rgb.b}, ${alpha.toFixed(3)})`;
          ctx.lineCap = "round";
          for (let b = 0; b < rb.branches; b++) {
            const dir = b % 2 === 0 ? 1 : -1;
            const ratio = ((Math.floor(b / 2) + 1) / (rb.branches * 0.5));
            const maxX = rb.span * ratio * ease * dir;
            const yOff = (b % 3 - 1) * 14 * ease;
            ctx.lineWidth = (3.0 - ratio * 1.4) * (1 - t * 0.4);
            ctx.beginPath();
            ctx.moveTo(rb.x, rb.y);
            ctx.lineTo(rb.x + maxX * 0.45, rb.y + yOff * 0.6);
            ctx.lineTo(rb.x + maxX * 0.78, rb.y - yOff * 0.35);
            ctx.lineTo(rb.x + maxX, rb.y + yOff);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // 3. 扩散波纹（圆形 / 地面水波椭圆）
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
        if (rg.kind === "ellipse") {
          ctx.scale(1, 0.24);
        }
        if (rg.dashed) {
          ctx.rotate(t * 0.65);
          ctx.setLineDash([8, 7]);
        }
        ctx.strokeStyle = `rgba(${rg.rgb.r}, ${rg.rgb.g}, ${rg.rgb.b}, ${a.toFixed(3)})`;
        ctx.lineWidth = rg.lineWidth * (1 - t * 0.5);
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(1, r), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 4. 差异化爆发粒子（羽毛 / 明珠 / 竹叶 / 水滴 / 火星 / 墨点）
      for (let i = this.fxBursts.length - 1; i >= 0; i--) {
        const pt = this.fxBursts[i];
        pt.life += dt;
        if (pt.life >= pt.maxLife) {
          this.fxBursts.splice(i, 1);
          continue;
        }
        const drag = Math.exp(-pt.drag * dt);
        pt.vx *= drag;
        pt.vy = pt.vy * drag + pt.gravity * dt;
        pt.x += (pt.vx + Math.sin(pt.life * 5.2) * pt.swirl * 16) * dt;
        pt.y += pt.vy * dt;
        pt.rot += pt.vrot * dt;

        const t = pt.life / pt.maxLife;
        const a = (1 - t) * (1 - t * 0.25);

        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot);

        if (pt.shape === "feather") {
          // 手绘感弯月凤羽
          const sz = pt.size * (1 - t * 0.25);
          ctx.fillStyle = `rgba(${pt.rgb.r}, ${pt.rgb.g}, ${pt.rgb.b}, ${(a * 0.9).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(-sz, 0);
          ctx.quadraticCurveTo(0, -sz * 0.48, sz * 1.15, 0);
          ctx.quadraticCurveTo(0, sz * 0.36, -sz, 0);
          ctx.fill();
          ctx.strokeStyle = `rgba(255, 246, 224, ${(a * 0.7).toFixed(3)})`;
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(-sz * 0.9, 0);
          ctx.lineTo(sz * 0.95, 0);
          ctx.stroke();
        } else if (pt.shape === "pearl") {
          const sz = pt.size * (1.1 - t * 0.35);
          ctx.fillStyle = `rgba(${pt.rgb.r}, ${pt.rgb.g}, ${pt.rgb.b}, ${(a * 0.85).toFixed(3)})`;
          ctx.strokeStyle = `rgba(46, 91, 112, ${(a * 0.75).toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(0, 0, sz, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = `rgba(255, 255, 255, ${(a * 0.95).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(-sz * 0.32, -sz * 0.32, sz * 0.28, 0, Math.PI * 2);
          ctx.fill();
        } else if (pt.shape === "leaf") {
          const sz = pt.size * (1 - t * 0.3);
          ctx.fillStyle = `rgba(${pt.rgb.r}, ${pt.rgb.g}, ${pt.rgb.b}, ${(a * 0.88).toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(0, 0, sz * 2.2, sz * 0.65, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (pt.shape === "droplet") {
          const sz = pt.size * (1 - t * 0.35);
          ctx.fillStyle = `rgba(${pt.rgb.r}, ${pt.rgb.g}, ${pt.rgb.b}, ${(a * 0.82).toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(0, 0, sz * 1.45, sz * 0.75, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const sz = pt.size * (1 - t * 0.45);
          ctx.fillStyle = `rgba(${pt.rgb.r}, ${pt.rgb.g}, ${pt.rgb.b}, ${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(0.6, sz), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  global.ShanhaiCanvasFX = ShanhaiCanvasFX;
})(window);
