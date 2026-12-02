// 《山海经 · 十二境》12 风格自适应背景与演化特效引擎 v5
(function (global) {
  "use strict";

  class ShanhaiFX12 {
    constructor(bgCanvas, fxCanvas) {
      this.bgCanvas = bgCanvas;
      this.fxCanvas = fxCanvas;
      this.bgCtx = bgCanvas.getContext("2d");
      this.fxCtx = fxCanvas.getContext("2d");
      this.w = 1;
      this.h = 1;
      this.time = 0;
      this.activeSkin = "map";
      this.accentHex = "#2F5D62";
      this.accent2Hex = "#B83B2A";
      this.motes = [];
      this.bursts = [];
      this._initMotes();
      this.resize();
    }

    _initMotes() {
      this.motes = [];
      for (let i = 0; i < 48; i++) {
        this.motes.push({
          x: Math.random(),
          y: Math.random(),
          r: 1.5 + Math.random() * 4,
          vx: (Math.random() - 0.5) * 0.015,
          vy: -0.008 - Math.random() * 0.02,
          phase: Math.random() * Math.PI * 2,
          col: i % 2
        });
      }
    }

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.w = window.innerWidth;
      this.h = window.innerHeight;
      [this.bgCanvas, this.fxCanvas].forEach((c) => {
        c.width = Math.max(1, Math.round(this.w * dpr));
        c.height = Math.max(1, Math.round(this.h * dpr));
      });
      this.bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    setSkin(skinId, accent, accent2) {
      this.activeSkin = skinId || "map";
      this.accentHex = accent || "#2F5D62";
      this.accent2Hex = accent2 || "#B83B2A";
    }

    triggerEvolveBurst(cx, cy, skinId, accent, accent2, isFinal) {
      const count = isFinal ? 36 : 22;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
        const spd = (isFinal ? 130 : 85) + Math.random() * 140;
        this.bursts.push({
          x: cx, y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 20,
          size: skinId === "pixel" ? (4 + Math.floor(Math.random() * 3) * 3) : (2.5 + Math.random() * 4),
          color: i % 2 === 0 ? accent : accent2,
          shape: skinId === "pixel" ? "square" : (skinId === "origami" ? "tri" : "circle"),
          life: 0,
          maxLife: 0.7 + Math.random() * 0.45
        });
      }
    }

    update(dt) {
      this.time += dt;
      this._drawBackground(dt);
      this._drawBursts(dt);
    }

    _drawBackground(dt) {
      const ctx = this.bgCtx;
      const w = this.w, h = this.h, t = this.time;
      const skin = this.activeSkin;
      ctx.clearRect(0, 0, w, h);

      if (skin === "mecha" || skin === "cyber") {
        // 战术网格 / 赛博扫描线
        const grid = skin === "mecha" ? 44 : 52;
        ctx.strokeStyle = skin === "mecha" ? "rgba(61, 214, 184, 0.065)" : "rgba(0, 229, 255, 0.065)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = 0; x < w; x += grid) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
        for (let y = 0; y < h; y += grid) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
        ctx.stroke();

        // 慢速雷达扫描横带
        const scanY = ((t * 58) % (h + 140)) - 70;
        const grad = ctx.createLinearGradient(0, scanY - 40, 0, scanY + 40);
        grad.addColorStop(0, "transparent");
        grad.addColorStop(0.5, skin === "mecha" ? "rgba(61,214,184,0.08)" : "rgba(255,42,133,0.09)");
        grad.addColorStop(1, "transparent");
        ctx.fillStyle = grad;
        ctx.fillRect(0, scanY - 40, w, 80);
      } else if (skin === "cosmos") {
        // 黑金星穹星轨
        ctx.save();
        ctx.translate(w * 0.34, h * 0.5);
        ctx.strokeStyle = "rgba(229, 185, 92, 0.09)";
        ctx.lineWidth = 1;
        [240, 360, 500].forEach((r, idx) => {
          ctx.beginPath();
          ctx.ellipse(0, 0, r, r * 0.52, idx * 0.25 + t * 0.04, 0, Math.PI * 2);
          ctx.stroke();
        });
        ctx.restore();
      } else if (skin === "steam") {
        // 蒸汽朋克淡黄铜齿轮轮廓
        const drawGear = (gx, gy, r, rot) => {
          ctx.save();
          ctx.translate(gx, gy);
          ctx.rotate(rot);
          ctx.strokeStyle = "rgba(156, 91, 37, 0.11)";
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
          ctx.beginPath(); ctx.arc(0, 0, r * 0.65, 0, Math.PI * 2); ctx.stroke();
          for (let i = 0; i < 12; i++) {
            const a = (Math.PI * 2 * i) / 12;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
            ctx.lineTo(Math.cos(a) * (r + 12), Math.sin(a) * (r + 12));
            ctx.stroke();
          }
          ctx.restore();
        };
        drawGear(w * 0.14, h * 0.24, 78, t * 0.16);
        drawGear(w * 0.86, h * 0.74, 108, -t * 0.11);
      } else if (skin === "pixel") {
        // 复古 16-bit 像素云与方块星海
        ctx.fillStyle = "rgba(99, 155, 255, 0.10)";
        for (let i = 0; i < 5; i++) {
          const cx = ((w * (0.15 + i * 0.22) + t * (10 + i * 3)) % (w + 160)) - 80;
          const cy = h * (0.18 + (i % 3) * 0.24);
          ctx.fillRect(Math.round(cx / 8) * 8, Math.round(cy / 8) * 8, 64, 16);
          ctx.fillRect(Math.round((cx + 16) / 8) * 8, Math.round((cy - 12) / 8) * 8, 32, 12);
        }
      } else if (skin === "shadow") {
        // 非遗皮影暖黄油纸背光晕
        const g = ctx.createRadialGradient(w * 0.36, h * 0.5, 40, w * 0.36, h * 0.5, w * 0.52);
        g.addColorStop(0, "rgba(255, 226, 148, 0.42)");
        g.addColorStop(1, "transparent");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      } else if (skin === "porcelain") {
        // 青花瓷柔和淡蓝开片细纹
        ctx.strokeStyle = "rgba(27, 75, 138, 0.06)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, h * 0.25); ctx.lineTo(w * 0.32, h * 0.48); ctx.lineTo(w * 0.18, h);
        ctx.moveTo(w * 0.32, h * 0.48); ctx.lineTo(w * 0.72, h * 0.34); ctx.lineTo(w, h * 0.62);
        ctx.stroke();
      } else if (skin === "dunhuang" || skin === "enamel") {
        // 敦煌 / 珐琅暖金藻井光环
        ctx.save();
        ctx.translate(w * 0.35, h * 0.5);
        ctx.strokeStyle = skin === "dunhuang" ? "rgba(184, 132, 66, 0.12)" : "rgba(196, 138, 35, 0.14)";
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(0, 0, 310, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, 342, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      } else {
        // 水墨 / 总览 / 深海 / 折纸：极淡远山波浪底纹
        ctx.fillStyle = skin === "abyss" ? "rgba(74, 227, 214, 0.045)" : "rgba(44, 88, 92, 0.045)";
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 60) {
          const y = h * 0.78 + Math.sin(x * 0.004 + t * 0.25) * 26 + Math.cos(x * 0.009) * 14;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();
      }

      // 风格化氛围粒子（轻量 48 颗，不抢主视觉）
      this.motes.forEach((m) => {
        m.x = (m.x + m.vx * dt + 1) % 1;
        m.y = (m.y + m.vy * dt + 1) % 1;
        const px = m.x * w;
        const py = m.y * h;
        const a = 0.14 + 0.16 * (0.5 + 0.5 * Math.sin(t * 1.6 + m.phase));
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = m.col === 0 ? this.accentHex : this.accent2Hex;
        if (skin === "pixel") {
          const sz = Math.max(4, Math.round(m.r) * 2);
          ctx.fillRect(Math.round(px / 4) * 4, Math.round(py / 4) * 4, sz, sz);
        } else if (skin === "origami") {
          ctx.translate(px, py);
          ctx.rotate(t * 0.4 + m.phase);
          ctx.beginPath();
          ctx.moveTo(0, -m.r * 1.6); ctx.lineTo(m.r * 1.4, m.r * 1.2); ctx.lineTo(-m.r * 1.4, m.r * 1.2);
          ctx.closePath(); ctx.fill();
        } else {
          ctx.beginPath(); ctx.arc(px, py, m.r * 0.7, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      });
    }

    _drawBursts(dt) {
      const ctx = this.fxCtx;
      ctx.clearRect(0, 0, this.w, this.h);
      for (let i = this.bursts.length - 1; i >= 0; i--) {
        const p = this.bursts[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          this.bursts.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= Math.pow(0.25, dt);
        p.vy *= Math.pow(0.25, dt);
        const alpha = 1 - p.life / p.maxLife;
        ctx.save();
        ctx.globalAlpha = alpha * 0.85;
        ctx.fillStyle = p.color;
        if (p.shape === "square") {
          ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        } else if (p.shape === "tri") {
          ctx.beginPath();
          ctx.moveTo(p.x, p.y - p.size);
          ctx.lineTo(p.x + p.size, p.y + p.size);
          ctx.lineTo(p.x - p.size, p.y + p.size);
          ctx.closePath(); ctx.fill();
        } else {
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  global.ShanhaiFX12 = ShanhaiFX12;
})(window);
