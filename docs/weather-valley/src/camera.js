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
      // 可选：定时平滑运镜动画（供导演 camera_move.duration_ms 使用）
      this.moveAnim = null;

      // v1.9.4 自动电影慢巡游状态（纯画幅无 HUD 慢摇 + 奇观优先智能聚焦）
      this.cinematicMode = false;
      this.tourTime = 0;
      this.tourWaypointIdx = 1;
      this.tourDwellTimer = 0;
      this.tourFocusKey = null;
      this.tourFocusTimer = 0;
      this.tourCooldowns = {};
      this.tourWaypoints = [
        { x: 640,  y: 550, zoom: 1.04, dwell: 9.0 },  // 西海湾灯塔与港湾
        { x: 1260, y: 525, zoom: 1.08, dwell: 9.5 },  // 红瓦农舍、石桥与村落广场
        { x: 1860, y: 515, zoom: 1.00, dwell: 8.5 },  // 大风车、花房与麦田
        { x: 2660, y: 505, zoom: 1.04, dwell: 9.0 },  // 森林瀑布水车与温泉木屋
        { x: 3560, y: 472, zoom: 0.98, dwell: 9.5 },  // 东境天池与雪峰垭口
        { x: 2120, y: 498, zoom: 0.86, dwell: 7.5 },  // 中远景山谷全卷呼吸拉远
      ];

      this.recomputeLimits();
      this.resetView(true);
    }

    isCompactMobileViewport() {
      return this.viewH <= 520 && this.viewW > this.viewH;
    }

    /** 计算当前设备的理想默认焦距：PC 维持开阔全卷，手机矮横屏优化构图比例（地平线约 70%，腾出底部约 30% 地面/海面单指漫游区） */
    getIdealZoom() {
      if (this.isCompactMobileViewport()) {
        return clamp((this.viewH / this.worldH) * 1.36, Math.max(this.minZoom, 0.54), 1.25);
      }
      return clamp((this.viewH / this.worldH) * 1.08, this.minZoom, 1.35);
    }

    getDefaultAnchor() {
      if (this.isCompactMobileViewport()) {
        return { x: 1380, y: this.worldH * 0.53 };
      }
      return { x: 1240, y: this.worldH * 0.52 };
    }

    recomputeLimits() {
      // 保证视口在最大拉远时高度与宽度都不超过世界尺寸；手机矮横屏（viewH <= 520）放宽下限以支持双指拉远看全景，同时提高放大上限
      const fitW = this.viewW / this.worldW;
      const fitH = this.viewH / this.worldH;
      const isCompact = this.isCompactMobileViewport();
      const baseFloor = isCompact ? 0.42 : 0.62;
      this.minZoom = Math.max(baseFloor, fitW, fitH);
      this.maxZoom = Math.max(this.minZoom + 0.5, isCompact ? 2.25 : 1.85);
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

    /** 默认构图：PC 聚焦海港村落全卷，手机横屏自动采用清晰近景构图（风车/农舍/钟楼/云层同框清晰） */
    resetView(immediate = false) {
      this.recomputeLimits();
      const anchor = this.getDefaultAnchor();
      this.targetZoom = this.getIdealZoom();
      this.targetX = anchor.x;
      this.targetY = anchor.y;
      this.clampTargets();
      if (immediate) {
        this.x = this.targetX;
        this.y = this.targetY;
        this.zoom = this.targetZoom;
      }
    }

    /** 手机横屏一键在“默认清晰近景”与“宽幅全景俯瞰”之间平滑切换 */
    toggleCompactOverview() {
      this.recomputeLimits();
      this.stopInertia();
      const idealZoom = this.getIdealZoom();
      const overviewZoom = clamp(this.minZoom * 1.05, this.minZoom, idealZoom * 0.80);
      const anchor = this.getDefaultAnchor();
      const nearDefaultZoom = Math.abs(this.targetZoom - idealZoom) < 0.08;
      const nearDefaultCenter = Math.abs(this.targetX - anchor.x) < 260;
      if (this.isCompactMobileViewport() && nearDefaultZoom && nearDefaultCenter && overviewZoom < idealZoom - 0.06) {
        this.targetZoom = overviewZoom;
        this.targetX = 1520;
        this.targetY = this.worldH * 0.50;
      } else {
        this.targetZoom = idealZoom;
        this.targetX = anchor.x;
        this.targetY = anchor.y;
      }
      this.clampTargets();
    }

    /** 丝滑漫游切换至指定世界焦点（支持可选 durationMs 平滑运镜时长） */
    focusOn(wx, wy, desiredZoom = null, durationMs = null) {
      this.stopInertia();
      if (desiredZoom !== null && desiredZoom !== undefined) {
        this.targetZoom = clamp(desiredZoom, this.minZoom, this.maxZoom);
      }
      this.targetX = wx;
      this.targetY = wy !== undefined ? wy : this.worldH * 0.50;
      this.clampTargets();
      if (typeof durationMs === 'number' && isFinite(durationMs) && durationMs >= 180) {
        this.moveAnim = {
          startX: this.x,
          startY: this.y,
          startZoom: this.zoom,
          endX: this.targetX,
          endY: this.targetY,
          endZoom: this.targetZoom,
          elapsed: 0,
          duration: clamp(durationMs / 1000, 0.18, 8.0),
        };
      } else {
        this.moveAnim = null;
      }
    }

    isSettled() {
      if (this.moveAnim) return false;
      return (
        Math.abs(this.x - this.targetX) < 18 &&
        Math.abs(this.y - this.targetY) < 14 &&
        Math.abs(this.zoom - this.targetZoom) < 0.03
      );
    }

    /** 屏幕像素拖拽平移（除以当前缩放得到对应世界位移） */
    panByScreenDelta(dx, dy, dtHint = 0) {
      this.moveAnim = null;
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
      this.moveAnim = null;
      this.targetX += wx;
      this.targetY += wy;
      this.clampTargets();
    }

    /** 以屏幕某点（如鼠标光标）为中心缩放，保持光标下方世界景物丝滑锚定 */
    zoomAtScreenPoint(sx, sy, factor) {
      this.moveAnim = null;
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

    /** v1.9.4 开启/关闭电影慢巡游模式 */
    setCinematicMode(enabled) {
      const next = !!enabled;
      if (this.cinematicMode === next) return;
      this.cinematicMode = next;
      this.stopInertia();
      if (next) {
        this.tourDwellTimer = 2.0;
        this.tourFocusKey = null;
        this.tourFocusTimer = 0;
        // 选取距离当前镜头最近的下一个景观点，避免开启瞬间大幅跳切
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let i = 0; i < this.tourWaypoints.length; i++) {
          const d = Math.abs(this.tourWaypoints[i].x - this.x);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = i;
          }
        }
        this.tourWaypointIdx = (bestIdx + 1) % this.tourWaypoints.length;
      }
    }

    /** v1.9.4 电影慢巡游智能导播：缓缓巡游 4200px 全卷，遇到高光奇观自动温柔摇镜追踪 */
    updateCinemaTour(dt, refs) {
      if (!this.cinematicMode || !refs) return;
      this.tourTime += dt;

      // 冷却已追踪过的奇观，防止镜头反复锁定同一处
      for (const k in this.tourCooldowns) {
        this.tourCooldowns[k] = Math.max(0, this.tourCooldowns[k] - dt);
      }

      const baseScale = clamp(this.getIdealZoom() * 0.97, this.minZoom, 1.24);

      // 1) 扫描当前正在发生的实时奇观（按稀缺与视觉冲击度排序）
      const pickWonder = () => {
        const wo = refs.westernOcean;
        const fin = refs.finale;
        const won = refs.wonders;
        const na = refs.nightAtmos;
        const east = refs.eastern;
        const eco = refs.ecology;
        const alp = refs.alpine;

        if (wo && wo.whale && wo.whale.active && !(this.tourCooldowns.whale > 0)) {
          return { key: 'whale', x: clamp(wo.whale.x + 80, 460, 960), y: 560, zoom: 1.06, dur: 9.5, cd: 28 };
        }
        if (fin && fin.lanterns && fin.lanterns.length >= 3 && !(this.tourCooldowns.lanterns > 0)) {
          return { key: 'lanterns', x: 1360, y: 445, zoom: 0.96, dur: 11.0, cd: 30 };
        }
        if (na && na.shootingStars && na.shootingStars.length > 0 && !(this.tourCooldowns.meteor > 0)) {
          const st = na.shootingStars[0];
          return { key: 'meteor', x: clamp(st.x, 680, 3550), y: 440, zoom: 0.98, dur: 8.5, cd: 22 };
        }
        if (won && won.auroraAlpha > 0.36 && !(this.tourCooldowns.aurora > 0)) {
          return { key: 'aurora', x: 3520, y: 425, zoom: 0.95, dur: 10.5, cd: 34 };
        }
        if (east && east.glider && east.glider.state === 'flying' && !(this.tourCooldowns.glider > 0)) {
          return { key: 'glider', x: clamp(east.glider.x, 1200, 3560), y: 455, zoom: 1.02, dur: 8.5, cd: 26 };
        }
        if (eco && eco.ship && eco.ship.state !== 'leaving' && !(this.tourCooldowns.ship > 0)) {
          return { key: 'ship', x: 690, y: 552, zoom: 1.06, dur: 9.0, cd: 36 };
        }
        if (eco && eco.sunshowerArcs && eco.sunshowerArcs.length > 0 && eco.sunshowerArcs[0].alpha > 0.30 && !(this.tourCooldowns.sunshower > 0)) {
          return { key: 'sunshower', x: clamp(eco.sunshowerArcs[0].x, 960, 2900), y: 515, zoom: 1.08, dur: 8.5, cd: 24 };
        }
        if (alp && alp.cascadeCloudAlpha > 0.44 && !(this.tourCooldowns.cloudCascade > 0)) {
          return { key: 'cloudCascade', x: 3540, y: 462, zoom: 0.98, dur: 9.5, cd: 30 };
        }
        if (eco && eco.rainbowAlpha > 0.42 && !(this.tourCooldowns.rainbow > 0)) {
          return { key: 'rainbow', x: 1460, y: 478, zoom: 0.95, dur: 9.0, cd: 30 };
        }
        if (wo && wo.jellyVis > 0.46 && !(this.tourCooldowns.jellyfish > 0)) {
          return { key: 'jellyfish', x: 480, y: 575, zoom: 1.10, dur: 8.5, cd: 32 };
        }
        return null;
      };

      if (this.tourFocusTimer > 0) {
        this.tourFocusTimer -= dt;
        // 持续微跟移动中的目标（如跃海巨鲸 / 滑翔翼）
        if (this.tourFocusKey === 'whale' && refs.westernOcean && refs.westernOcean.whale && refs.westernOcean.whale.active) {
          this.targetX = clamp(refs.westernOcean.whale.x + 80, 460, 960);
        } else if (this.tourFocusKey === 'glider' && refs.eastern && refs.eastern.glider && refs.eastern.glider.state === 'flying') {
          this.targetX = clamp(refs.eastern.glider.x, 1200, 3560);
        }
        if (this.tourFocusTimer <= 0) {
          this.tourFocusKey = null;
        }
      } else {
        const wonder = pickWonder();
        if (wonder) {
          this.tourFocusKey = wonder.key;
          this.tourFocusTimer = wonder.dur;
          this.tourCooldowns[wonder.key] = wonder.cd;
          this.targetX = wonder.x;
          this.targetY = wonder.y;
          this.targetZoom = clamp(baseScale * wonder.zoom, this.minZoom, this.maxZoom);
        } else {
          // 常规吉卜力电影慢摇巡游
          const wp = this.tourWaypoints[this.tourWaypointIdx];
          const breathe = Math.sin(this.tourTime * 0.42) * 0.028;
          this.targetX = wp.x + Math.sin(this.tourTime * 0.25) * 46;
          this.targetY = wp.y + Math.cos(this.tourTime * 0.31) * 14;
          this.targetZoom = clamp(baseScale * (wp.zoom + breathe), this.minZoom, this.maxZoom);

          const dist = Math.hypot(this.x - wp.x, this.y - wp.y);
          if (dist < 130) {
            this.tourDwellTimer += dt;
            if (this.tourDwellTimer >= wp.dwell) {
              this.tourDwellTimer = 0;
              this.tourWaypointIdx = (this.tourWaypointIdx + 1) % this.tourWaypoints.length;
            }
          }
        }
      }

      this.clampTargets();
    }

    update(dt) {
      // 松手后的柔和画卷惯性滑行（自然指数衰减）
      if (!this.cinematicMode && Math.hypot(this.panVelX, this.panVelY) > 6) {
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

      if (this.moveAnim && !this.cinematicMode) {
        const anim = this.moveAnim;
        anim.elapsed += dt;
        const t = clamp(anim.elapsed / anim.duration, 0, 1);
        const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        this.x = anim.startX + (anim.endX - anim.startX) * ease;
        this.y = anim.startY + (anim.endY - anim.startY) * ease;
        this.zoom = anim.startZoom + (anim.endZoom - anim.startZoom) * ease;
        this.targetX = anim.endX;
        this.targetY = anim.endY;
        this.targetZoom = anim.endZoom;
        if (t >= 1) {
          this.moveAnim = null;
        }
        this.clampCurrent();
        return;
      }

      const posEase = this.cinematicMode ? (1 - Math.exp(-0.92 * dt)) : (1 - Math.exp(-13 * dt));
      const zoomEase = this.cinematicMode ? (1 - Math.exp(-0.72 * dt)) : (1 - Math.exp(-13 * dt));
      this.x += (this.targetX - this.x) * posEase;
      this.y += (this.targetY - this.y) * posEase;
      this.zoom += (this.targetZoom - this.zoom) * zoomEase;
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
