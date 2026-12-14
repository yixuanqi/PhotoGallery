// introSequence.js — v1.9.5 宫崎骏冷压水彩 7.2s 开卷过程动画与初始化镜头编排（零外部资源 / 铅笔落墨起稿 / 湿边水彩晕开显景 / 长卷西摇入画）
(function (global) {
  'use strict';

  const Art = global.WeatherValley.ArtKit;
  const { clamp, lerp, smoothstep, hash1 } = Art;

  function easeInOutCubic(t) {
    t = clamp(t, 0, 1);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function easeOutCubic(t) {
    t = clamp(t, 0, 1);
    return 1 - Math.pow(1 - t, 3);
  }

  class IntroSequence {
    constructor(sim, camera, backdrop) {
      this.sim = sim;
      this.camera = camera;
      this.backdrop = backdrop;

      this.duration = 7.2; // 7.2s 完整水彩开卷过程动画（落墨起稿 → 水彩晕开长卷西摇 → 题字落印 → 初始化菜单）
      this.enterDuration = 0.95;

      this.state = 'intro'; // 'intro' | 'menu' | 'entering' | 'done'
      this.elapsed = 0;
      this.menuIdleTime = 0;
      this.enterTimer = 0;
      this.enterMode = 'play'; // 'play' | 'cinema'
      this.skipping = false;
      this.skipTimer = 0;
      this.openedFromGameplay = false;
      this._lastStage = '';
      this.onStageChange = null;
      this.onEnterComplete = null;

      // 离屏水彩遮罩画布（用于制作真实冷压纸「清水晕开显景」有机退散遮罩）
      this.maskCanvas = document.createElement('canvas');
      this.maskCanvas.width = 512;
      this.maskCanvas.height = 288;
      this.maskCtx = this.maskCanvas.getContext('2d');

      // 预烘焙软羽水彩扩散图章与铅笔底稿淡彩笔触
      this.revealStamps = [
        Art.createSoftCloudPuffStamp(2.3),
        Art.createSoftCloudPuffStamp(7.1),
        Art.createSoftCloudPuffStamp(13.7),
      ];
      this.washStamps = {
        sky: Art.createWatercolorDabStamp([122, 188, 214], 4.1, 0.22),
        sun: Art.createWatercolorDabStamp([246, 202, 118], 9.3, 0.16),
        meadow: Art.createWatercolorDabStamp([146, 194, 116], 15.7, 0.20),
        coral: Art.createWatercolorDabStamp([226, 126, 94], 21.1, 0.18),
        rim: Art.createWatercolorDabStamp([136, 174, 196], 27.3, 0.28),
      };

      // 9 个有机错落的水彩晕开中心（由画面中央向四周自然漫延）
      this.revealBlooms = [
        { nx: 0.50, ny: 0.52, delay: 0.00, rx: 0.56, ry: 0.50, sIdx: 0 },
        { nx: 0.34, ny: 0.54, delay: 0.12, rx: 0.44, ry: 0.42, sIdx: 1 },
        { nx: 0.67, ny: 0.48, delay: 0.16, rx: 0.46, ry: 0.44, sIdx: 2 },
        { nx: 0.20, ny: 0.46, delay: 0.26, rx: 0.42, ry: 0.44, sIdx: 0 },
        { nx: 0.82, ny: 0.44, delay: 0.28, rx: 0.44, ry: 0.44, sIdx: 1 },
        { nx: 0.48, ny: 0.22, delay: 0.30, rx: 0.54, ry: 0.40, sIdx: 2 },
        { nx: 0.52, ny: 0.82, delay: 0.34, rx: 0.54, ry: 0.38, sIdx: 0 },
        { nx: 0.10, ny: 0.78, delay: 0.42, rx: 0.46, ry: 0.42, sIdx: 1 },
        { nx: 0.90, ny: 0.78, delay: 0.44, rx: 0.46, ry: 0.42, sIdx: 2 },
      ];

      // 开场拂面晨风丝与飘落金尘/春樱瓣
      this.windRibbons = [
        { startT: 2.05, dur: 2.35, yFrac: 0.34, amp: 24, freq: 2.6, phase: 0.4, width: 2.4, warm: true },
        { startT: 2.65, dur: 2.50, yFrac: 0.50, amp: 18, freq: 3.1, phase: 1.9, width: 1.9, warm: false },
        { startT: 3.35, dur: 2.35, yFrac: 0.26, amp: 20, freq: 2.3, phase: 3.5, width: 1.6, warm: true },
      ];
      this.motes = [];
      this._initMotes();

      // 预构建全屏中央的极简手绘山谷长卷铅笔速写路径（归一化坐标，自动适配任意横竖屏！）
      this.sketchStrokes = this._buildPanoramaSketch();

      this.startIntro(true);
    }

    _initMotes() {
      this.motes = [];
      for (let i = 0; i < 24; i++) {
        this.motes.push({
          nx: hash1(i * 11.3 + 0.7),
          ny: 0.14 + hash1(i * 17.9 + 2.1) * 0.72,
          vx: 0.032 + hash1(i * 5.7) * 0.042,
          vy: (hash1(i * 9.1) - 0.55) * 0.014,
          r: 1.8 + hash1(i * 13.1) * 2.2,
          phase: hash1(i * 23.7) * Math.PI * 2,
          rot: hash1(i * 7.3) * Math.PI * 2,
          rotSpd: (hash1(i * 3.9) - 0.5) * 2.4,
          isPetal: i % 3 === 0,
        });
      }
    }

    /** 构造极简吉卜力绘本钢笔速写：西海浪与灯塔 → 溪桥红瓦农舍 → 大风车 → 东境双尖雪峰 + 暖阳风纹 */
    _buildPanoramaSketch() {
      // 坐标基于画幅中心锚点 [-1..1] × [-0.5..0.5]
      return [
        // 1. 西海柔浪与海岸地平线
        {
          t0: 0.00, t1: 0.20, width: 1.45, color: 'ink',
          pts: [
            [-0.92, 0.11], [-0.80, 0.08], [-0.68, 0.11], [-0.56, 0.09],
            [-0.45, 0.11], [-0.36, 0.10],
          ],
        },
        // 2. 西岸小灯塔轮廓
        {
          t0: 0.10, t1: 0.25, width: 1.35, color: 'ink',
          pts: [
            [-0.68, 0.09], [-0.66, -0.05], [-0.64, -0.10], [-0.61, -0.10],
            [-0.59, -0.05], [-0.57, 0.09],
          ],
        },
        {
          t0: 0.18, t1: 0.28, width: 1.2, color: 'ink',
          pts: [[-0.65, -0.10], [-0.625, -0.155], [-0.60, -0.10]],
        },
        // 3. 温柔绵延的山谷主山脊线
        {
          t0: 0.16, t1: 0.58, width: 1.65, color: 'ink',
          pts: [
            [-0.52, 0.10], [-0.38, 0.05], [-0.24, 0.07], [-0.10, 0.03],
            [0.06, 0.06], [0.22, 0.02], [0.38, 0.05], [0.54, -0.02],
          ],
        },
        // 4. 村口石拱桥小弧
        {
          t0: 0.26, t1: 0.40, width: 1.3, color: 'ink',
          pts: [[-0.36, 0.10], [-0.31, 0.045], [-0.25, 0.045], [-0.20, 0.10]],
        },
        // 5. 红瓦农舍屋脊、屋身与小烟囱
        {
          t0: 0.34, t1: 0.54, width: 1.5, color: 'ink',
          pts: [
            [-0.17, 0.04], [-0.17, -0.04], [-0.20, -0.04], [-0.09, -0.135],
            [0.02, -0.04], [-0.01, -0.04], [-0.01, 0.04],
          ],
        },
        // 农舍袅袅炊烟曲线
        {
          t0: 0.46, t1: 0.62, width: 1.15, color: 'soft',
          pts: [
            [-0.04, -0.115], [-0.03, -0.17], [0.00, -0.215], [0.04, -0.245], [0.09, -0.26],
          ],
        },
        // 6. 大风车塔身与四叶帆
        {
          t0: 0.50, t1: 0.72, width: 1.45, color: 'ink',
          pts: [
            [0.18, 0.03], [0.20, -0.10], [0.23, -0.13], [0.26, -0.10], [0.28, 0.03],
          ],
        },
        {
          t0: 0.60, t1: 0.78, width: 1.25, color: 'ink',
          pts: [[0.145, -0.175], [0.23, -0.105], [0.315, -0.035]],
        },
        {
          t0: 0.63, t1: 0.80, width: 1.25, color: 'ink',
          pts: [[0.315, -0.175], [0.23, -0.105], [0.145, -0.035]],
        },
        // 7. 东境双尖阿尔卑斯雪峰轮廓与山脊积雪线
        {
          t0: 0.66, t1: 0.94, width: 1.7, color: 'ink',
          pts: [
            [0.42, 0.03], [0.58, -0.16], [0.68, -0.07], [0.80, -0.22], [0.94, 0.04],
          ],
        },
        {
          t0: 0.80, t1: 0.96, width: 1.1, color: 'soft',
          pts: [[0.73, -0.135], [0.77, -0.115], [0.81, -0.14], [0.86, -0.11]],
        },
        // 8. 高空一缕微风卷云弧与小太阳圈
        {
          t0: 0.56, t1: 0.88, width: 1.15, color: 'soft',
          pts: [
            [-0.46, -0.21], [-0.30, -0.25], [-0.14, -0.21], [-0.02, -0.24], [0.14, -0.22],
          ],
        },
        {
          t0: 0.72, t1: 1.00, width: 1.25, color: 'gold',
          pts: [
            [0.42, -0.27], [0.46, -0.295], [0.50, -0.27], [0.485, -0.23],
            [0.435, -0.23], [0.42, -0.27],
          ],
        },
      ];
    }

    /** 启动或重播完整 7.2s 过程动画 */
    startIntro(immediateSnap = true) {
      this.state = 'intro';
      this.elapsed = 0;
      this.menuIdleTime = 0;
      this.enterTimer = 0;
      this.skipping = false;
      this.skipTimer = 0;
      this.openedFromGameplay = false;
      this._lastStage = '';
      this._initMotes();

      if (this.camera) {
        this.camera.setCinematicMode(false);
        this.camera.stopInertia();
        const idealZoom = this.camera.getIdealZoom ? this.camera.getIdealZoom() : clamp((this.camera.viewH / this.camera.worldH) * 1.08, this.camera.minZoom, 1.35);
        const startZoom = clamp(idealZoom * 0.90, this.camera.minZoom, 1.18);
        this.camera.targetX = 2940;
        this.camera.targetY = this.camera.worldH * 0.465;
        this.camera.targetZoom = startZoom;
        this.camera.clampTargets();
        if (immediateSnap) {
          this.camera.x = this.camera.targetX;
          this.camera.y = this.camera.targetY;
          this.camera.zoom = this.camera.targetZoom;
          this.camera.clampCurrent();
        }
      }
      this._notifyStage('sketch');
    }

    /** 直接打开初始化菜单（供游戏内按 Esc 返回标题时使用） */
    openMenu(fromGameplay = true) {
      this.state = 'menu';
      this.elapsed = this.duration;
      this.menuIdleTime = 0;
      this.skipping = false;
      this.openedFromGameplay = !!fromGameplay;
      if (this.camera) {
        this.camera.setCinematicMode(false);
        this.camera.stopInertia();
      }
      this._notifyStage('menu');
    }

    /** 动画播放期间平滑跳过，直达初始化菜单 */
    skipToMenu() {
      if (this.state !== 'intro' || this.skipping) return false;
      if (this.elapsed < 0.32) return false;
      this.skipping = true;
      this.skipTimer = 0;
      this.elapsed = Math.max(this.elapsed, 4.95);
      this._notifyStage('menu');
      return true;
    }

    /** 点击菜单入口：丝滑淡出标题并移交操控权给玩家（或直入电影慢巡游） */
    beginEnter(mode = 'play') {
      if (this.state === 'entering' || this.state === 'done') return;
      this.state = 'entering';
      this.enterTimer = 0;
      this.enterMode = mode;
      this._notifyStage('entering');

      if (this.camera && mode !== 'cinema') {
        if (!this.openedFromGameplay) {
          this.camera.resetView(false);
        }
      }
    }

    isBlockingGameplay() {
      return this.state !== 'done';
    }

    shouldHideHud() {
      return this.state === 'intro' || this.state === 'menu';
    }

    _notifyStage(stage) {
      if (this._lastStage === stage) return;
      this._lastStage = stage;
      if (typeof this.onStageChange === 'function') {
        this.onStageChange(stage, this);
      }
    }

    update(dt) {
      if (this.state === 'done') return;

      // 推进飘浮花粉与樱瓣（开场与菜单期持续轻柔飘荡）
      for (let i = 0; i < this.motes.length; i++) {
        const m = this.motes[i];
        m.nx += m.vx * dt;
        m.ny += (m.vy + Math.sin(this.elapsed * 1.4 + this.menuIdleTime * 1.4 + m.phase) * 0.012) * dt;
        m.rot += m.rotSpd * dt;
        if (m.nx > 1.06) {
          m.nx = -0.06;
          m.ny = 0.14 + hash1(i * 19.3 + this.elapsed) * 0.72;
        }
      }

      if (this.state === 'intro') {
        if (this.skipping) {
          this.skipTimer += dt;
          this.elapsed = Math.min(this.duration, this.elapsed + dt * 5.2);
        } else {
          this.elapsed += dt;
        }

        // 触发 DOM 阶段切换：0.0s sketch -> 4.05s title -> 5.45s menu
        if (this.elapsed >= 5.45) {
          this._notifyStage('menu');
        } else if (this.elapsed >= 4.05) {
          this._notifyStage('title');
        } else {
          this._notifyStage('sketch');
        }

        this._updateIntroCamera(dt);

        if (this.elapsed >= this.duration) {
          this.elapsed = this.duration;
          this.state = 'menu';
          this.skipping = false;
          this._notifyStage('menu');
        }
      } else if (this.state === 'menu') {
        this.menuIdleTime += dt;
        if (!this.openedFromGameplay && this.camera) {
          const idealZoom = this.camera.getIdealZoom ? this.camera.getIdealZoom() : clamp((this.camera.viewH / this.camera.worldH) * 1.08, this.camera.minZoom, 1.35);
          const anchor = this.camera.getDefaultAnchor ? this.camera.getDefaultAnchor() : { x: 1240, y: this.camera.worldH * 0.505 };
          const breathe = Math.sin(this.menuIdleTime * 0.36) * 0.018;
          this.camera.targetX = anchor.x + Math.sin(this.menuIdleTime * 0.24) * 38;
          this.camera.targetY = anchor.y + Math.cos(this.menuIdleTime * 0.29) * 7;
          this.camera.targetZoom = clamp(idealZoom * (1.01 + breathe), this.camera.minZoom, this.camera.maxZoom);
          this.camera.clampTargets();
        }
      } else if (this.state === 'entering') {
        this.enterTimer += dt;
        if (this.enterTimer >= this.enterDuration) {
          this.state = 'done';
          this._notifyStage('done');
          if (typeof this.onEnterComplete === 'function') {
            this.onEnterComplete(this.enterMode);
          }
        }
      }
    }

    /** 7.2s 过程动画镜头编排：从东境雪峰云海平滑西摇穿越瀑布、风车与麦田，稳稳落锚村落海湾主构图 */
    _updateIntroCamera(dt) {
      const cam = this.camera;
      if (!cam) return;
      const idealZoom = cam.getIdealZoom ? cam.getIdealZoom() : clamp((cam.viewH / cam.worldH) * 1.08, cam.minZoom, 1.35);
      const anchor = cam.getDefaultAnchor ? cam.getDefaultAnchor() : { x: 1240, y: cam.worldH * 0.505 };
      const startX = 2940;
      const endX = anchor.x;
      const startY = cam.worldH * 0.465;
      const endY = anchor.y;
      const startZoom = clamp(idealZoom * 0.90, cam.minZoom, 1.18);
      const endZoom = clamp(idealZoom * 1.01, cam.minZoom, 1.36);

      const panU = easeInOutCubic((this.elapsed - 0.55) / 5.15);
      cam.targetX = lerp(startX, endX, panU);
      cam.targetY = lerp(startY, endY, panU) - Math.sin(panU * Math.PI) * 20;
      cam.targetZoom = lerp(startZoom, endZoom, easeOutCubic((this.elapsed - 0.8) / 5.2));
      cam.clampTargets();
    }

    /** 在 Layer 6.5 绘制冷压水彩纸面、钢笔速写起稿、湿边水彩晕开遮罩与晨风丝带 */
    renderScreen(ctx, vw, vh) {
      if (this.state === 'done') return;

      const t = this.elapsed;
      const enterFade = this.state === 'entering' ? 1 - smoothstep(0.0, 0.85, this.enterTimer / this.enterDuration) : 1;

      // 1) 左下角无边映画暗角渐变（彻底无卡片无边界，仅以极轻柔的电影暗角托出左下象牙白题字与菜单）
      const titleGlow = smoothstep(3.75, 4.95, t) * enterFade;
      if (titleGlow > 0.01) {
        const nf = this.sim ? this.sim.nightFactor : 0;
        ctx.save();
        ctx.translate(0, vh);
        ctx.scale(Math.min(vw * 0.56, 560), Math.min(vh * 0.62, 460));
        const halo = ctx.createRadialGradient(0, 0, 0.04, 0, 0, 1);
        if (nf > 0.45) {
          halo.addColorStop(0.0, `rgba(10, 18, 42, ${(titleGlow * 0.46).toFixed(3)})`);
          halo.addColorStop(0.52, `rgba(14, 24, 52, ${(titleGlow * 0.20).toFixed(3)})`);
          halo.addColorStop(1.0, 'rgba(14, 24, 52, 0)');
        } else {
          halo.addColorStop(0.0, `rgba(20, 48, 68, ${(titleGlow * 0.36).toFixed(3)})`);
          halo.addColorStop(0.52, `rgba(26, 58, 78, ${(titleGlow * 0.15).toFixed(3)})`);
          halo.addColorStop(1.0, 'rgba(26, 58, 78, 0)');
        }
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 2) 开场阶段：冷压水彩棉纸底幕 + 清水水彩扩散显景遮罩（0.0s .. 4.95s）
      const revealP = clamp((t - 1.65) / 3.05, 0, 1);
      const paperOverallAlpha = (1 - smoothstep(4.25, 4.95, t)) * enterFade;
      if (this.state === 'intro' && paperOverallAlpha > 0.008) {
        this._renderPaperVeilWithWatercolorReveal(ctx, vw, vh, revealP, paperOverallAlpha);
      }

      // 3) 淡彩晕染 + 暖棕钢笔长卷速写（0.12s .. 3.95s，随后优雅消融进真实的活态山谷！）
      const sketchFadeOut = 1 - smoothstep(2.45, 3.85, t);
      if (this.state === 'intro' && sketchFadeOut > 0.01) {
        this._renderWatercolorSketchOverlay(ctx, vw, vh, t, sketchFadeOut * enterFade);
      }

      // 4) 唤醒山谷的 3 缕金色晨风丝带（2.0s .. 5.8s）
      if (this.state === 'intro' && t > 2.0 && t < 5.85) {
        this._renderWindRibbons(ctx, vw, vh, t, enterFade);
      }

      // 5) 柔和漂浮的暖金花粉与樱瓣光尘（2.1s 后持续伴随至进入山谷）
      const moteVis = smoothstep(2.0, 3.2, t) * enterFade * (this.state === 'menu' ? 0.58 : 0.85);
      if (moteVis > 0.02) {
        this._renderMotes(ctx, vw, vh, moteVis);
      }
    }

    /** 离屏合成冷压水彩纸幕，并用多团有机水彩笔刷从中心向外「浸润冲开」露出活态山谷！ */
    _renderPaperVeilWithWatercolorReveal(ctx, vw, vh, revealP, overallAlpha) {
      const mc = this.maskCanvas;
      const mctx = this.maskCtx;
      const MW = mc.width;
      const MH = mc.height;

      mctx.save();
      mctx.globalCompositeOperation = 'source-over';
      mctx.clearRect(0, 0, MW, MH);

      // 暖象牙手工水彩纸底色
      const bg = mctx.createLinearGradient(0, 0, MW, MH);
      bg.addColorStop(0.0, '#fcf7ea');
      bg.addColorStop(0.55, '#f6eedb');
      bg.addColorStop(1.0, '#ece0c7');
      mctx.fillStyle = bg;
      mctx.fillRect(0, 0, MW, MH);

      // 叠加细腻冷压棉纸纹理
      if (this.backdrop && this.backdrop.paperPattern) {
        mctx.save();
        mctx.globalCompositeOperation = 'multiply';
        mctx.globalAlpha = 0.28;
        mctx.fillStyle = this.backdrop.paperPattern;
        mctx.fillRect(0, 0, MW, MH);
        mctx.restore();
      }

      // 从中心向外以软羽水彩图章打孔显景（destination-out，完全无硬圆边缘！）
      if (revealP > 0.005) {
        mctx.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < this.revealBlooms.length; i++) {
          const b = this.revealBlooms[i];
          const localP = clamp((revealP - b.delay) / Math.max(0.18, 1 - b.delay), 0, 1);
          if (localP <= 0.005) continue;
          const eased = easeOutCubic(localP);
          const wPx = MW * b.rx * (0.28 + eased * 1.55);
          const hPx = MH * b.ry * (0.28 + eased * 1.55);
          const stamp = this.revealStamps[b.sIdx];
          mctx.globalAlpha = clamp(eased * 1.35, 0, 1);
          mctx.drawImage(stamp, b.nx * MW - wPx * 0.5, b.ny * MH - hPx * 0.5, wPx, hPx);
        }
        // 尾段柔和全画幅羽化清屏
        if (revealP > 0.68) {
          mctx.globalAlpha = smoothstep(0.68, 1.0, revealP) * 0.85;
          mctx.fillStyle = '#000000';
          mctx.fillRect(0, 0, MW, MH);
        }
      }
      mctx.restore();

      // 落笔主画布（高柔润双线性放大，纸纹与水彩湿边丝滑通透）
      ctx.save();
      ctx.globalAlpha = overallAlpha;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(mc, 0, 0, vw, vh);

      // 在水彩扩散边缘叠一层极淡的天青/暖金湿边水痕感（0.15 < revealP < 0.88）
      if (revealP > 0.08 && revealP < 0.88) {
        const rimA = Math.sin(clamp((revealP - 0.08) / 0.80, 0, 1) * Math.PI) * 0.16 * overallAlpha;
        const rx = vw * (0.14 + easeOutCubic(revealP) * 0.62);
        const ry = vh * (0.14 + easeOutCubic(revealP) * 0.58);
        ctx.save();
        ctx.translate(vw * 0.5, vh * 0.52);
        ctx.scale(Math.max(1, rx), Math.max(1, ry));
        const rg = ctx.createRadialGradient(0, 0, 0.72, 0, 0, 1.0);
        rg.addColorStop(0.0, 'rgba(136, 184, 206, 0)');
        rg.addColorStop(0.55, `rgba(136, 184, 206, ${rimA.toFixed(3)})`);
        rg.addColorStop(1.0, 'rgba(232, 194, 134, 0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(0, 0, 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    /** 绘制淡雅水彩铺色与逐笔生长的吉卜力钢笔山谷速写 */
    _renderWatercolorSketchOverlay(ctx, vw, vh, t, alpha) {
      const cx = vw * 0.5;
      const cy = vh * 0.54;
      const halfSpan = Math.min(vw * 0.38, 360);
      const scaleY = Math.min(vh * 0.34, halfSpan * 0.62);

      ctx.save();
      ctx.globalAlpha = alpha;

      // 1) 轻柔水彩铺色（0.80s .. 2.70s 慢慢在铅笔线后晕开天青、暖阳、草绿与红瓦点彩）
      const washP = smoothstep(0.75, 2.35, t);
      if (washP > 0.01) {
        const ws = this.washStamps;
        const drawDab = (stamp, nx, ny, sz, aMul) => {
          ctx.save();
          ctx.globalAlpha = alpha * washP * aMul;
          ctx.drawImage(stamp, cx + nx * halfSpan - sz * 0.5, cy + ny * scaleY - sz * 0.5, sz, sz * 0.76);
          ctx.restore();
        };
        drawDab(ws.sky, -0.32, -0.14, halfSpan * 0.68, 0.26);
        drawDab(ws.sky, 0.56, -0.16, halfSpan * 0.64, 0.24);
        drawDab(ws.sun, 0.44, -0.26, halfSpan * 0.42, 0.34);
        drawDab(ws.meadow, -0.06, 0.08, halfSpan * 0.78, 0.24);
        drawDab(ws.meadow, 0.36, 0.06, halfSpan * 0.58, 0.20);
        drawDab(ws.coral, -0.09, -0.07, halfSpan * 0.24, 0.30);
      }

      // 2) 逐笔平滑生长的暖棕钢笔细线
      const drawProgress = clamp((t - 0.12) / 2.25, 0, 1);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      let penTipX = null;
      let penTipY = null;

      for (let i = 0; i < this.sketchStrokes.length; i++) {
        const st = this.sketchStrokes[i];
        const segP = clamp((drawProgress - st.t0) / Math.max(0.01, st.t1 - st.t0), 0, 1);
        if (segP <= 0) continue;

        const pts = st.pts.map(([px, py]) => ({
          x: cx + px * halfSpan,
          y: cy + py * scaleY,
        }));

        // 计算折线总长度并按 segP 精确截断，呈现真实的画师提笔运线感
        let totalLen = 0;
        const segLens = [];
        for (let k = 1; k < pts.length; k++) {
          const d = Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y);
          segLens.push(d);
          totalLen += d;
        }
        const targetLen = totalLen * easeOutCubic(segP);

        ctx.strokeStyle =
          st.color === 'gold'
            ? 'rgba(208, 144, 62, 0.78)'
            : st.color === 'soft'
            ? 'rgba(116, 94, 72, 0.46)'
            : 'rgba(84, 62, 44, 0.74)';
        ctx.lineWidth = st.width;

        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        let acc = 0;
        for (let k = 1; k < pts.length; k++) {
          const sl = segLens[k - 1];
          if (acc + sl <= targetLen) {
            ctx.lineTo(pts[k].x, pts[k].y);
            acc += sl;
            if (segP < 0.995) {
              penTipX = pts[k].x;
              penTipY = pts[k].y;
            }
          } else {
            const frac = sl > 0.001 ? clamp((targetLen - acc) / sl, 0, 1) : 0;
            const lx = lerp(pts[k - 1].x, pts[k].x, frac);
            const ly = lerp(pts[k - 1].y, pts[k].y, frac);
            ctx.lineTo(lx, ly);
            if (segP < 0.995) {
              penTipX = lx;
              penTipY = ly;
            }
            break;
          }
        }
        ctx.stroke();
      }

      // 落笔瞬间的极克制暖金笔尖微光
      if (penTipX !== null && drawProgress < 0.98) {
        const g = ctx.createRadialGradient(penTipX, penTipY, 0.5, penTipX, penTipY, 9);
        g.addColorStop(0, 'rgba(255, 224, 146, 0.85)');
        g.addColorStop(1, 'rgba(255, 212, 128, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(penTipX, penTipY, 9, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3) 序幕绘本诗意轻语（0.55s .. 3.55s，主标题浮现前彻底隐退，零干扰！）
      const capA = smoothstep(0.55, 1.25, t) * (1 - smoothstep(2.65, 3.55, t));
      if (capA > 0.01) {
        ctx.save();
        ctx.globalAlpha = alpha * capA * 0.78;
        ctx.fillStyle = '#5c4938';
        ctx.font = '500 14px "Songti SC", "STSong", Georgia, serif';
        ctx.textAlign = 'center';
        ctx.letterSpacing = '5px';
        ctx.fillText('一缕山风 · 唤醒四季画卷', cx, cy + scaleY * 0.56);
        ctx.restore();
      }

      ctx.restore();
    }

    /** 绘制拂过画幅的 3 缕柔和晨风丝带 */
    _renderWindRibbons(ctx, vw, vh, t, alpha) {
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < this.windRibbons.length; i++) {
        const rb = this.windRibbons[i];
        const p = (t - rb.startT) / rb.dur;
        if (p <= 0 || p >= 1) continue;
        const env = Math.sin(p * Math.PI);
        const headX = lerp(-vw * 0.12, vw * 1.18, easeOutCubic(p));
        const span = Math.min(vw * 0.34, 340);
        const tailX = headX - span;
        const baseY = vh * rb.yFrac;

        const steps = 22;
        ctx.beginPath();
        for (let k = 0; k <= steps; k++) {
          const u = k / steps;
          const x = lerp(tailX, headX, u);
          const y = baseY + Math.sin(u * Math.PI * rb.freq + rb.phase + p * 3.5) * rb.amp * (0.4 + 0.6 * Math.sin(u * Math.PI));
          if (k === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }

        const g = ctx.createLinearGradient(tailX, baseY, headX, baseY);
        const rgb = rb.warm ? '255, 246, 214' : '255, 253, 248';
        g.addColorStop(0.0, `rgba(${rgb}, 0)`);
        g.addColorStop(0.55, `rgba(${rgb}, ${(env * 0.44 * alpha).toFixed(3)})`);
        g.addColorStop(0.88, `rgba(${rgb}, ${(env * 0.28 * alpha).toFixed(3)})`);
        g.addColorStop(1.0, `rgba(${rgb}, 0)`);
        ctx.strokeStyle = g;
        ctx.lineWidth = rb.width;
        ctx.stroke();
      }
      ctx.restore();
    }

    /** 飘浮在过程动画与菜单前景的暖金花粉与樱粉小花瓣 */
    _renderMotes(ctx, vw, vh, vis) {
      const nf = this.sim ? this.sim.nightFactor : 0;
      const t = this.elapsed + this.menuIdleTime;
      ctx.save();
      for (let i = 0; i < this.motes.length; i++) {
        const m = this.motes[i];
        const tw = 0.45 + 0.55 * Math.sin(t * 2.4 + m.phase);
        const a = vis * tw * 0.78;
        if (a < 0.03) continue;
        const x = m.nx * vw;
        const y = m.ny * vh;
        ctx.save();
        ctx.translate(x, y);
        if (m.isPetal) {
          ctx.rotate(m.rot);
          ctx.fillStyle = nf > 0.45
            ? `rgba(220, 236, 255, ${(a * 0.85).toFixed(3)})`
            : `rgba(252, 214, 224, ${(a * 0.90).toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(0, 0, m.r * 1.35, m.r * 0.72, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = nf > 0.45
            ? `rgba(246, 244, 198, ${a.toFixed(3)})`
            : `rgba(255, 248, 214, ${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(0, 0, m.r * 0.85, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
    }
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.IntroSequence = IntroSequence;
})(window);
