// 《山海经 · 十二境》v7.0 极简展陈活态舞台（零底部杂字、贴地微呼吸、像素锐利保真）
(function (global) {
  "use strict";

  const STAGE_KEYS = ["silhouette", "stage1", "stage2", "stage3"];

  class ShanhaiStyleStage12 {
    constructor(beast, canvas) {
      this.beast = beast;
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.stage = 0;
      this.prevStage = 0;
      this.morph = 1;
      this.time = 0;
      this.active = false;
      this.customImages = [null, null, null, null];
      this.resize();
      this._loadAssets();
    }

    _loadAssets() {
      const embedded = (global.SHANHAI_ART_12 && global.SHANHAI_ART_12[this.beast.id]) || null;
      STAGE_KEYS.forEach((key, idx) => {
        if (embedded && embedded[idx]) {
          const eImg = new Image();
          eImg.onload = () => { if (!this.customImages[idx]) this.customImages[idx] = eImg; };
          eImg.src = embedded[idx];
        }
        const img = new Image();
        img.onload = () => { this.customImages[idx] = img; };
        img.onerror = () => {};
        img.src = "assets/" + this.beast.id + "_" + key + ".png";
      });
    }

    setCustomImage(stageIdx, img) {
      this.customImages[stageIdx] = img;
    }

    setStage(newStage) {
      const clamped = Math.max(0, Math.min(3, newStage));
      if (clamped !== this.stage) {
        this.prevStage = this.stage;
        this.stage = clamped;
        this.morph = 0;
      }
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(240, Math.round((rect.width || 540) * dpr));
      const h = Math.max(240, Math.round((rect.height || 540) * dpr));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
    }

    update(dt) {
      if (!this.active) return;
      this.time += dt;
      if (this.morph < 1) this.morph = Math.min(1, this.morph + dt * 3.2);

      const ctx = this.ctx;
      const cw = this.canvas.width;
      const ch = this.canvas.height;
      ctx.clearRect(0, 0, cw, ch);
      ctx.save();
      ctx.scale(cw / 600, ch / 600);

      // 极细贴地基准墨线（无多余圆框与水印文字）
      ctx.save();
      ctx.strokeStyle = this.beast.skin.rule;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(64, 554);
      ctx.lineTo(536, 554);
      ctx.stroke();
      ctx.restore();

      const ease = 1 - Math.pow(1 - this.morph, 3);
      const prevImg = this.customImages[this.prevStage];
      const curImg = this.customImages[this.stage];

      if (this.morph < 1 && prevImg) {
        this._drawSprite(ctx, prevImg, 1 - ease, 1 - (1 - ease) * 0.015);
      }
      if (curImg) {
        this._drawSprite(ctx, curImg, ease, 0.985 + ease * 0.015);
      }

      ctx.restore();
    }

    _drawSprite(ctx, img, alpha, extraScale) {
      const isPixel = (this.beast.id === "08");
      const breath = Math.sin(this.time * (isPixel ? 2.2 : 1.65));
      const sy = (1 + (isPixel ? breath * 0.005 : breath * 0.009)) * (extraScale || 1);
      const sx = (1 - (isPixel ? breath * 0.002 : breath * 0.003)) * (extraScale || 1);

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.imageSmoothingEnabled = !isPixel;
      ctx.translate(300, 554);
      ctx.scale(sx, sy);
      ctx.translate(-300, -554);
      ctx.drawImage(img, 0, 0, 600, 600);
      ctx.restore();
    }
  }

  global.ShanhaiStyleStage12 = ShanhaiStyleStage12;
})(window);
