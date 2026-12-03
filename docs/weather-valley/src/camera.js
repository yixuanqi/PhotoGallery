// camera.js — 横版长卷自由相机（平滑漫游 / 光标中心无级缩放 / 边界软锁 / 多层视差摄影台）
(function (global) {
  'use strict';

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  class ValleyCamera {
    constructor(worldW, worldH, viewW, viewH) {
      this.worldW = worldW;
      this.worldH = worldH;
      this.viewW = Math.max(1, viewW);
      this.viewH = Math.max(1, viewH);

      // 缩放范围动态适配屏幕高度，确保最小缩放时绝不露出世界上下黑边
      this.minZoom = 0.65;
      this.maxZoom = 1.85;

      // 相机焦点（固定锚定在海湾—村落主构图中心 x=1240，东扩至 4200 时不偏离初始视口）
      this.x = 1240;
      this.y = worldH * 0.52;
      this.zoom = 1.0;

      this.targetX = this.x;
      this.targetY = this.y;
      this.targetZoom = this.zoom;

      // 漫游松手后的丝滑画卷惯性速度（世界像素/秒）
      this.panVelX = 0;
      this.panVelY = 0;

      this.recomputeLimits();
      this.resetView(true);
    }

    recomputeLimits() {
      // 保证视口在最大拉远时高度与宽度都不超过世界尺寸
      const fitW = this.viewW / this.worldW;
      const fitH = this.viewH / this.worldH;
      this.minZoom = Math.max(0.62, fitW, fitH);
      this.maxZoom = Math.max(this.minZoom + 0.5, 1.85);
    }

    setViewport(viewW, viewH) {
      this.viewW = Math.max(1, viewW);
      this.viewH = Math.max(1, viewH);
      this.recomputeLimits();
      this.targetZoom = clamp(this.targetZoom, this.minZoom, this.maxZoom);
      this.zoom = clamp(this.zoom, this.minZoom, this.maxZoom);
      this.clampTargets();
      this.clampCurrent();
    }

    /** 默认构图：聚焦海港、农舍、风车与林缘，右侧平滑延展至高寒雪峰与天池 */
    resetView(immediate = false) {
      this.recomputeLimits();
      const idealZoom = clamp((this.viewH / this.worldH) * 1.08, this.minZoom, 1.35);
      this.targetZoom = idealZoom;
      this.targetX = 1240;
      this.targetY = this.worldH * 0.52;
      this.clampTargets();
      if (immediate) {
        this.x = this.targetX;
        this.y = this.targetY;
        this.zoom = this.targetZoom;
      }
    }

    /** 丝滑漫游切换至指定世界焦点（用于快捷切换海湾 / 村落 / 东侧雪峰天池） */
    focusOn(wx, wy, desiredZoom = null) {
      this.stopInertia();
      if (desiredZoom !== null) {
        this.targetZoom = clamp(desiredZoom, this.minZoom, this.maxZoom);
      }
      this.targetX = wx;
      this.targetY = wy !== undefined ? wy : this.worldH * 0.50;
      this.clampTargets();
    }

    /** 屏幕像素拖拽平移（除以当前缩放得到对应世界位移） */
    panByScreenDelta(dx, dy, dtHint = 0) {
      const dwx = -dx / this.targetZoom;
      const dwy = -dy / this.targetZoom;
      this.targetX += dwx;
      this.targetY += dwy;
      if (dtHint > 0.001 && dtHint < 0.08) {
        const vx = clamp(dwx / dtHint, -2400, 2400);
        const vy = clamp(dwy / dtHint, -1600, 1600);
        this.panVelX = this.panVelX * 0.45 + vx * 0.55;
        this.panVelY = this.panVelY * 0.45 + vy * 0.55;
      }
      this.clampTargets();
    }

    stopInertia() {
      this.panVelX = 0;
      this.panVelY = 0;
    }

    /** 键盘方向键/AD 世界空间平移 */
    panByWorldDelta(wx, wy) {
      this.targetX += wx;
      this.targetY += wy;
      this.clampTargets();
    }

    /** 以屏幕某点（如鼠标光标）为中心缩放，保持光标下方世界景物丝滑锚定 */
    zoomAtScreenPoint(sx, sy, factor) {
      const oldZoom = this.targetZoom;
      const newZoom = clamp(oldZoom * factor, this.minZoom, this.maxZoom);
      if (Math.abs(newZoom - oldZoom) < 1e-4) return;

      // 光标当前对应的目标世界坐标
      const worldBeforeX = this.targetX + (sx - this.viewW * 0.5) / oldZoom;
      const worldBeforeY = this.targetY + (sy - this.viewH * 0.5) / oldZoom;

      this.targetZoom = newZoom;
      this.targetX = worldBeforeX - (sx - this.viewW * 0.5) / newZoom;
      this.targetY = worldBeforeY - (sy - this.viewH * 0.5) / newZoom;
      this.clampTargets();
    }

    clampTargets() {
      const halfW = (this.viewW * 0.5) / this.targetZoom;
      const halfH = (this.viewH * 0.5) / this.targetZoom;

      if (halfW * 2 >= this.worldW) {
        this.targetX = this.worldW * 0.5;
      } else {
        this.targetX = clamp(this.targetX, halfW, this.worldW - halfW);
      }

      if (halfH * 2 >= this.worldH) {
        this.targetY = this.worldH * 0.5;
      } else {
        this.targetY = clamp(this.targetY, halfH, this.worldH - halfH);
      }
    }

    clampCurrent() {
      const halfW = (this.viewW * 0.5) / this.zoom;
      const halfH = (this.viewH * 0.5) / this.zoom;
      if (halfW * 2 >= this.worldW) this.x = this.worldW * 0.5;
      else this.x = clamp(this.x, halfW, this.worldW - halfW);

      if (halfH * 2 >= this.worldH) this.y = this.worldH * 0.5;
      else this.y = clamp(this.y, halfH, this.worldH - halfH);
    }

    update(dt) {
      // 松手后的柔和画卷惯性滑行（自然指数衰减）
      if (Math.hypot(this.panVelX, this.panVelY) > 6) {
        this.targetX += this.panVelX * dt;
        this.targetY += this.panVelY * dt;
        const decay = Math.exp(-6.2 * dt);
        this.panVelX *= decay;
        this.panVelY *= decay;
        this.clampTargets();
      } else {
        this.panVelX = 0;
        this.panVelY = 0;
      }

      const ease = 1 - Math.exp(-13 * dt);
      this.x += (this.targetX - this.x) * ease;
      this.y += (this.targetY - this.y) * ease;
      this.zoom += (this.targetZoom - this.zoom) * ease;
      this.clampCurrent();
    }

    /** 屏幕坐标 -> 主世界（1.0x 视差层）坐标 */
    screenToWorld(sx, sy) {
      return {
        x: this.x + (sx - this.viewW * 0.5) / this.zoom,
        y: this.y + (sy - this.viewH * 0.5) / this.zoom,
      };
    }

    /** 主世界坐标 -> 屏幕坐标 */
    worldToScreen(wx, wy) {
      return {
        x: (wx - this.x) * this.zoom + this.viewW * 0.5,
        y: (wy - this.y) * this.zoom + this.viewH * 0.5,
      };
    }

    /** 应用标准 1.0x 世界相机变换（需在 ctx.save() 后调用） */
    applyWorldTransform(ctx) {
      ctx.translate(this.viewW * 0.5, this.viewH * 0.5);
      ctx.scale(this.zoom, this.zoom);
      ctx.translate(-this.x, -this.y);
    }

    /**
     * 多层视差摄影台变换（Multiplane Camera）：
     * - px < 1.0：远山缓慢移动，营造深远空间感
     * - px > 1.0：前景草丛加速掠过，呈现吉卜力镜头景深
     */
    applyParallaxTransform(ctx, px = 1.0, py = 1.0) {
      const anchorX = this.worldW * 0.42;
      const anchorY = this.worldH * 0.65;
      const camX = anchorX + (this.x - anchorX) * px;
      const camY = anchorY + (this.y - anchorY) * py;
      const layerZoom = 1 + (this.zoom - 1) * (0.55 + 0.45 * px);

      ctx.translate(this.viewW * 0.5, this.viewH * 0.5);
      ctx.scale(layerZoom, layerZoom);
      ctx.translate(-camX, -camY);
    }
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.ValleyCamera = ValleyCamera;
})(window);
