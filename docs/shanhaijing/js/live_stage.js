// 《山海经》类 Live2D 自然眨眼 + 眼神追踪 + 柔韧整体呼吸引擎 v4.1
// 修复 v4 错位虚影：将整只异兽作为完整底图渲染，消除椭圆蒙版切片导致的头部/伞膜错位虚影
(function (global) {
  "use strict";

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  // ==================== 01 灵蛇四态骨骼与眼部配置（600×600 原画像素坐标系） ====================
  const LIVE_RIGS = {
    "01": [
      // Stage 0: 剪影
      {
        isSilhouette: true,
        groundY: 555,
        bodyPivot: [300, 555],
        eye: null,
        swayAmp: 0.011,
        swayFreq: 0.95,
        breathSpeed: 1.25,
        liftAmp: 4.0
      },
      // Stage 1: 幼态
      {
        isSilhouette: false,
        groundY: 555,
        bodyPivot: [316, 555],
        eye: {
          x: 337.0, y: 385.5,
          rx: 5.5, ry: 4.8,
          angle: -0.10,
          pupilRx: 1.8, pupilRy: 3.4,
          maxShiftX: 2.0, maxShiftY: 1.4,
          lidColor: "#615f61",
          rimColor: "#242321"
        },
        swayAmp: 0.014,
        swayFreq: 1.55,
        breathSpeed: 1.95,
        liftAmp: 3.5
      },
      // Stage 2: 成长期
      {
        isSilhouette: false,
        groundY: 555,
        bodyPivot: [302, 555],
        eye: {
          x: 299.0, y: 278.5,
          rx: 6.5, ry: 4.5,
          angle: -0.05,
          pupilRx: 1.8, pupilRy: 3.4,
          maxShiftX: 2.6, maxShiftY: 1.3,
          lidColor: "#555559",
          rimColor: "#1f1e1c"
        },
        swayAmp: 0.013,
        swayFreq: 1.25,
        breathSpeed: 1.6,
        liftAmp: 4.5
      },
      // Stage 3: 完全体
      {
        isSilhouette: false,
        groundY: 555,
        bodyPivot: [265, 555],
        eye: {
          x: 227.5, y: 185.5,
          rx: 10.5, ry: 5.8,
          angle: -0.22,
          pupilRx: 2.3, pupilRy: 4.6,
          maxShiftX: 4.2, maxShiftY: 1.6,
          lidColor: "#5f626b",
          rimColor: "#1d1c1b"
        },
        swayAmp: 0.013,
        swayFreq: 1.1,
        breathSpeed: 1.4,
        liftAmp: 5.0
      }
    ]
  };

  class ShanhaiLiveStage {
    static isSupportedFor(beastId) {
      return !!(LIVE_RIGS[beastId] && global.SHANHAI_WEBGL_TEXTURES && global.SHANHAI_WEBGL_TEXTURES[beastId]);
    }

    constructor(opts) {
      this.beastId = opts.beastId;
      this.container = opts.container;
      this.rigs = LIVE_RIGS[this.beastId];
      this.sources = (global.SHANHAI_WEBGL_TEXTURES && global.SHANHAI_WEBGL_TEXTURES[this.beastId]) || [];

      this.stage = opts.initialStage || 0;
      this.prevStage = this.stage;
      this.morph = 1.0;
      this.morphDuration = 0.72;
      this.morphElapsed = 0.72;
      this.active = true;
      this.ready = false;
      this.debugLayers = false;

      // 鼠标交互与眼神追踪状态
      this.pointerUV = [0.5, 0.5];
      this.pointerInside = false;
      this.lookX = 0;
      this.lookY = 0;

      // 自然眨眼状态机
      this.time = 0;
      this.blinkProgress = 0;
      this.blinkTimer = 1.8 + Math.random() * 2.2;
      this.blinkPhase = "idle"; // idle | closing | opening
      this.blinkDouble = false;

      // 点击警觉反馈
      this.alertAge = 99;

      // 完整原图缓存（避免切片边缘产生虚影）
      this.images = [null, null, null, null];

      this.canvas = document.createElement("canvas");
      this.canvas.className = "live-beast-canvas";
      this.ctx = this.canvas.getContext("2d");
      if (!this.ctx) return;

      this.container.appendChild(this.canvas);
      this.resize();
      this._loadImages();
      this.ready = true;
    }

    _loadImages() {
      this.sources.forEach((src, idx) => {
        const img = new Image();
        img.onload = () => {
          this.images[idx] = img;
        };
        img.src = src;
      });
    }

    resize() {
      if (!this.container || !this.canvas) return;
      const rect = this.container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
    }

    setStage(newStage, animate) {
      const clamped = clamp(newStage, 0, 3);
      if (!animate) {
        this.prevStage = clamped;
        this.stage = clamped;
        this.morph = 1.0;
        this.morphElapsed = this.morphDuration;
        return;
      }
      if (clamped === this.stage) {
        this.triggerPoke();
        return;
      }
      this.prevStage = this.stage;
      this.stage = clamped;
      this.morph = 0.0;
      this.morphElapsed = 0.0;
      this.morphDuration = clamped === 3 ? 0.90 : 0.70;
      this.alertAge = 0.0;
    }

    setPointer(u, v, inside) {
      this.pointerInside = !!inside;
      if (inside) {
        this.pointerUV[0] = u;
        this.pointerUV[1] = v;
      }
    }

    triggerPoke() {
      this.alertAge = 0.0;
      if (this.blinkPhase === "idle") {
        this.blinkPhase = "closing";
        this.blinkDouble = false;
      }
    }

    toggleDebugMesh() {
      this.debugLayers = !this.debugLayers;
      return this.debugLayers;
    }

    _updateBlink(dt) {
      if (this.blinkPhase === "idle") {
        this.blinkTimer -= dt;
        if (this.blinkTimer <= 0) {
          this.blinkPhase = "closing";
          this.blinkDouble = Math.random() < 0.24;
        }
      } else if (this.blinkPhase === "closing") {
        this.blinkProgress += dt / 0.068;
        if (this.blinkProgress >= 1) {
          this.blinkProgress = 1;
          this.blinkPhase = "opening";
        }
      } else if (this.blinkPhase === "opening") {
        this.blinkProgress -= dt / 0.115;
        if (this.blinkProgress <= 0) {
          this.blinkProgress = 0;
          if (this.blinkDouble) {
            this.blinkDouble = false;
            this.blinkPhase = "idle";
            this.blinkTimer = 0.14;
          } else {
            this.blinkPhase = "idle";
            this.blinkTimer = 2.6 + Math.random() * 3.4;
          }
        }
      }
    }

    // 在眼眶原位绘制竖瞳追踪与自然眨眼眼睑（与完整原图严格同一坐标变换矩阵）
    _drawLiveEye(ctx, eye) {
      if (!eye) return;
      ctx.save();
      ctx.translate(eye.x, eye.y);
      ctx.rotate(eye.angle);

      ctx.beginPath();
      ctx.ellipse(0, 0, eye.rx, eye.ry, 0, 0, Math.PI * 2);
      ctx.clip();

      const scleraGrad = ctx.createRadialGradient(-eye.rx * 0.15, -eye.ry * 0.2, 0.5, 0, 0, eye.rx * 1.1);
      scleraGrad.addColorStop(0, "#f5f3ee");
      scleraGrad.addColorStop(0.75, "#e2e0da");
      scleraGrad.addColorStop(1, "#c4c2bc");
      ctx.fillStyle = scleraGrad;
      ctx.fillRect(-eye.rx - 2, -eye.ry - 2, eye.rx * 2 + 4, eye.ry * 2 + 4);

      const px = this.lookX * eye.maxShiftX;
      const py = this.lookY * eye.maxShiftY;
      ctx.fillStyle = "#18191b";
      ctx.beginPath();
      ctx.ellipse(px, py, eye.pupilRx, eye.pupilRy, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(255, 253, 248, 0.88)";
      ctx.beginPath();
      ctx.arc(px - eye.pupilRx * 0.45, py - eye.pupilRy * 0.38, Math.max(0.9, eye.pupilRx * 0.48), 0, Math.PI * 2);
      ctx.fill();

      if (this.blinkProgress > 0.01) {
        const lidH = (eye.ry * 2 + 2) * this.blinkProgress;
        ctx.fillStyle = eye.lidColor;
        ctx.fillRect(-eye.rx - 2, -eye.ry - 1, eye.rx * 2 + 4, lidH);

        ctx.strokeStyle = eye.rimColor;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-eye.rx - 1, -eye.ry - 1 + lidH);
        ctx.quadraticCurveTo(0, -eye.ry + lidH + 1.5, eye.rx + 1, -eye.ry - 1 + lidH);
        ctx.stroke();
      }

      ctx.restore();

      ctx.save();
      ctx.translate(eye.x, eye.y);
      ctx.rotate(eye.angle);
      ctx.strokeStyle = eye.rimColor;
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.ellipse(0, 0, eye.rx, eye.ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    _drawStageRig(ctx, stageIdx, alpha, riseOffset, scaleBoost) {
      const img = this.images[stageIdx];
      const rig = this.rigs[stageIdx];
      if (!img || !rig) return;

      const t = this.time;
      const breath = Math.sin(t * rig.breathSpeed);
      const breathPos = breath * 0.5 + 0.5;
      const alert = this.alertAge < 1.1 ? Math.exp(-this.alertAge * 3.8) * Math.sin(this.alertAge * 10.5) : 0;

      // 整只异兽以地面支点为中心做柔和呼吸起伏与视线微倾（零切片接缝、零错位虚影）
      const rotZ = Math.sin(t * rig.swayFreq) * rig.swayAmp + this.lookX * 0.024 - alert * 0.032;
      const liftY = -breathPos * rig.liftAmp + this.lookY * 2.2 - Math.max(0, alert) * 5.5;
      const shiftX = this.lookX * 3.2;
      const scaleX = (1.0 + breath * 0.008 - Math.max(0, alert) * 0.012) * scaleBoost;
      const scaleY = (1.0 - breath * 0.009 + breathPos * 0.010 + Math.max(0, alert) * 0.018) * scaleBoost;

      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.translate(rig.bodyPivot[0] + shiftX, rig.groundY + riseOffset + liftY);
      ctx.rotate(rotZ);
      ctx.scale(scaleX, scaleY);
      ctx.translate(-rig.bodyPivot[0], -rig.groundY);

      ctx.drawImage(img, 0, 0, 600, 600);

      if (rig.eye) {
        this._drawLiveEye(ctx, rig.eye);
      }

      if (this.debugLayers && rig.eye) {
        ctx.strokeStyle = "rgba(184, 59, 42, 0.85)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(rig.eye.x, rig.eye.y, Math.max(rig.eye.rx, rig.eye.ry) + 4, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = "#2F5D62";
        ctx.beginPath();
        ctx.arc(rig.bodyPivot[0], rig.groundY, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    update(dt) {
      if (!this.ready || !this.ctx || !this.active) return;

      this.time += dt;
      this._updateBlink(dt);

      if (this.alertAge < 2.0) {
        this.alertAge += dt;
      }

      if (this.morph < 1.0) {
        this.morphElapsed += dt;
        const linear = Math.min(1.0, this.morphElapsed / this.morphDuration);
        this.morph = linear < 0.5
          ? 4 * linear * linear * linear
          : 1 - Math.pow(-2 * linear + 2, 3) / 2;
        if (linear >= 1.0) this.morph = 1.0;
      }

      const rig = this.rigs[this.stage];
      let targetX = Math.sin(this.time * 0.55) * 0.22;
      let targetY = Math.cos(this.time * 0.42) * 0.14;
      if (this.pointerInside && rig && rig.eye) {
        const eyeU = rig.eye.x / 600;
        const eyeV = rig.eye.y / 600;
        targetX = clamp((this.pointerUV[0] - eyeU) * 2.6, -1, 1);
        targetY = clamp((this.pointerUV[1] - eyeV) * 2.6, -1, 1);
      } else if (this.pointerInside) {
        targetX = clamp((this.pointerUV[0] - 0.5) * 2.0, -1, 1);
        targetY = clamp((this.pointerUV[1] - 0.5) * 2.0, -1, 1);
      }

      const k = 1 - Math.exp(-8.5 * dt);
      this.lookX = lerp(this.lookX, targetX, k);
      this.lookY = lerp(this.lookY, targetY, k);

      const ctx = this.ctx;
      const cw = this.canvas.width;
      const ch = this.canvas.height;
      ctx.clearRect(0, 0, cw, ch);

      ctx.save();
      ctx.scale(cw / 600, ch / 600);

      if (this.morph < 0.999) {
        const m = this.morph;
        this._drawStageRig(ctx, this.prevStage, 1 - m, -m * 12, 1 + m * 0.03);
        this._drawStageRig(ctx, this.stage, m, (1 - m) * 14, 0.95 + m * 0.05);
      } else {
        this._drawStageRig(ctx, this.stage, 1.0, 0, 1.0);
      }

      ctx.restore();
    }
  }

  global.ShanhaiLiveStage = ShanhaiLiveStage;
})(window);
