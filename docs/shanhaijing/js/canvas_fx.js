// 《山海经 · 十二境》v7.0 克制展陈级微动效引擎（去除廉价科幻扫描线与杂乱粒子）
(function (global) {
  "use strict";

  class ShanhaiFX12 {
    constructor(bgCanvas, fxCanvas) {
      this.bgCanvas = bgCanvas;
      this.fxCanvas = fxCanvas;
      this.bgCtx = bgCanvas.getContext("2d");
      this.fxCtx = fxCanvas.getContext("2d");
      this.w = 1; this.h = 1;
      this.activeSkin = "map";
      this.accentHex = "#D6281E";
      this.bursts = [];
      this.resize();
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

    setSkin(skinId, accent) {
      this.activeSkin = skinId || "map";
      this.accentHex = accent || "#D6281E";
      this._drawStaticGrid();
    }

    _drawStaticGrid() {
      const ctx = this.bgCtx;
      const w = this.w, h = this.h;
      ctx.clearRect(0, 0, w, h);
      if (this.activeSkin === "map") return;

      // 极轻的平面出版物基线网格（仅 1 条中轴细线，零 AI 特效干扰）
      ctx.save();
      ctx.strokeStyle = this.accentHex;
      ctx.globalAlpha = 0.08;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(w * 0.56, 84);
      ctx.lineTo(w * 0.56, h - 72);
      ctx.stroke();
      ctx.restore();
    }

    triggerEvolveBurst(cx, cy, skinId, accent, isFinal) {
      const count = isFinal ? 22 : 12;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.2;
        const spd = (isFinal ? 120 : 75) + Math.random() * 90;
        this.bursts.push({
          x: cx, y: cy,
          vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
          size: skinId === "pixel" ? 5 : (2 + Math.random() * 2.5),
          color: accent,
          square: (skinId === "pixel" || skinId === "mecha"),
          life: 0, maxLife: 0.55 + Math.random() * 0.3
        });
      }
    }

    update(dt) {
      const ctx = this.fxCtx;
      ctx.clearRect(0, 0, this.w, this.h);
      for (let i = this.bursts.length - 1; i >= 0; i--) {
        const p = this.bursts[i];
        p.life += dt;
        if (p.life >= p.maxLife) { this.bursts.splice(i, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vx *= Math.pow(0.2, dt); p.vy *= Math.pow(0.2, dt);
        ctx.save();
        ctx.globalAlpha = (1 - p.life / p.maxLife) * 0.78;
        ctx.fillStyle = p.color;
        if (p.square) ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        else { ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill(); }
        ctx.restore();
      }
    }
  }

  global.ShanhaiFX12 = ShanhaiFX12;
})(window);
