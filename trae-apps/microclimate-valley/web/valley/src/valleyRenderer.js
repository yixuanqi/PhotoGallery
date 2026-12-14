// valleyRenderer.js — v0.4 多层视差摄影台调度器（远山 0.30x / 中山 0.58x / 主世界 1.0x / 前景 1.18x + 丁达尔光束）
(function (global) {
  'use strict';

  const { ArtKit, BackdropRenderer, SceneryRenderer } = global.WeatherValley;
  const { clamp, lerp, hash1 } = ArtKit;

  // 微信 / 手机竖屏 CSS 90° 强制横屏舞台管理器（PC 桌面端恒不触发）
  const StageViewport = {
    state: {
      rawW: window.innerWidth || 1,
      rawH: window.innerHeight || 1,
      stageW: window.innerWidth || 1,
      stageH: window.innerHeight || 1,
      forceLandscape: false,
      compactLandscape: false,
      mobileCompactHud: false,
      capsuleRight: 14,
    },
    isTouchMobile() {
      const isCoarse = !!(
        window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches
      );
      const isMobileUA = /Mobi|Android|iPhone|iPad|iPod|MicroMessenger|WeChat|TapTap/i.test(
        navigator.userAgent || ''
      );
      const hasTouch = 'ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0;
      return isCoarse || (isMobileUA && hasTouch);
    },
    getPlatformCapsuleRect() {
      try {
        const hosts = [window.wx, window.tt, window.tap, window.TapTap, window.qg, window.swan, window.my];
        for (let i = 0; i < hosts.length; i++) {
          const h = hosts[i];
          if (h && typeof h.getMenuButtonBoundingClientRect === 'function') {
            const rect = h.getMenuButtonBoundingClientRect();
            if (rect && rect.width > 0 && rect.left >= 0) return rect;
          }
        }
      } catch (e) {}
      return null;
    },
    detectForceLandscape(rawW, rawH) {
      if (!(rawH > rawW)) return false;
      const isCoarse = !!(
        window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches
      );
      const isMobileUA = /Mobi|Android|iPhone|iPad|iPod|MicroMessenger|WeChat|TapTap/i.test(
        navigator.userAgent || ''
      );
      const hasTouch = 'ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0;
      return isCoarse || (isMobileUA && hasTouch);
    },
    sync() {
      const vv = window.visualViewport;
      const rawW = Math.max(1, Math.round(vv && vv.width > 0 ? vv.width : window.innerWidth));
      const bannerHeight = parseFloat(document.documentElement.style.getPropertyValue('--host-bar')) || 0;
      const rawH = Math.max(1, Math.round((vv && vv.height > 0 ? vv.height : window.innerHeight) - bannerHeight));
      const forceLandscape = this.detectForceLandscape(rawW, rawH);
      const stageW = forceLandscape ? rawH : rawW;
      const stageH = forceLandscape ? rawW : rawH;
      const isMobile = this.isTouchMobile();
      const compactLandscape = stageH <= 520 && stageW > stageH;
      const mobileCompactHud = stageW <= 850 || (isMobile && (compactLandscape || forceLandscape || stageW <= 940));

      // 计算右上角原生小游戏胶囊避让距离（优先读平台 API，否则移动端兜底预留 118px）
      let capsuleRightExpr = 'calc(14px + var(--safe-right))';
      let capsuleRightPx = 14;
      const menuRect = this.getPlatformCapsuleRect();
      if (menuRect) {
        let rightGap = 0;
        if (forceLandscape) {
          // 90° 顺时针旋转舞台中，物理底部靠近逻辑右侧；若胶囊固定在物理右上角则映射到逻辑顶部左侧或右侧，取安全余量
          const mappedRight = Math.max(
            rawH - (menuRect.top || 0) + 12,
            rawW - (menuRect.left || 0) + 12
          );
          rightGap = clamp(Math.ceil(mappedRight), 108, Math.round(stageW * 0.38));
        } else {
          rightGap = clamp(Math.ceil(stageW - menuRect.left + 12), 16, Math.round(stageW * 0.42));
        }
        capsuleRightPx = rightGap;
        capsuleRightExpr = rightGap + 'px';
      } else if (mobileCompactHud && isMobile && stageW > 680) {
        capsuleRightPx = 118;
        capsuleRightExpr = 'max(118px, calc(104px + var(--safe-right)))';
      }

      this.state.rawW = rawW;
      this.state.rawH = rawH;
      this.state.stageW = stageW;
      this.state.stageH = stageH;
      this.state.forceLandscape = forceLandscape;
      this.state.compactLandscape = compactLandscape;
      this.state.mobileCompactHud = mobileCompactHud;
      this.state.capsuleRight = capsuleRightPx;

      const docEl = document.documentElement;
      if (docEl) {
        docEl.style.setProperty('--raw-w', rawW + 'px');
        docEl.style.setProperty('--raw-h', rawH + 'px');
        docEl.style.setProperty('--stage-w', stageW + 'px');
        docEl.style.setProperty('--stage-h', stageH + 'px');
        docEl.style.setProperty('--hud-capsule-right', capsuleRightExpr);
      }
      if (document.body) {
        document.body.classList.toggle('force-landscape', forceLandscape);
        document.body.classList.toggle('compact-landscape', compactLandscape);
        document.body.classList.toggle('mobile-compact-hud', mobileCompactHud);
      }
      return this.state;
    },
    mapClientToStage(clientX, clientY, el) {
      const st = this.state;
      const rect = el && typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
      if (!st.forceLandscape) {
        if (rect && rect.width > 0 && rect.height > 0) {
          return {
            x: (clientX - rect.left) * (st.stageW / rect.width),
            y: (clientY - rect.top) * (st.stageH / rect.height),
          };
        }
        return { x: clientX, y: clientY };
      }
      if (rect && rect.width > 0 && rect.height > 0) {
        return {
          x: (clientY - rect.top) * (st.stageW / rect.height),
          y: (rect.right - clientX) * (st.stageH / rect.width),
        };
      }
      return {
        x: clientY,
        y: st.rawW - clientX,
      };
    },
  };

  class ValleyRenderer {
    constructor(canvas, sim, camera, villageLife, ecology, nightAtmos, alpine, journal, eastern, wonders, finale, seasonal, westernOcean) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.sim = sim;
      this.camera = camera;
      this.villageLife = villageLife;
      this.ecology = ecology;
      this.nightAtmos = nightAtmos;
      this.alpine = alpine;
      this.journal = journal;
      this.eastern = eastern || null;
      this.wonders = wonders || null;
      this.finale = finale || null;
      this.seasonal = seasonal || null;
      this.westernOcean = westernOcean || null;
      this.climate = null;
      this.introSequence = null;
      this.shutterFlash = 0;
      this.hudAlpha = 1.0; // v1.9.4 电影慢巡游时柔和淡隐画布内 HUD（繁荣花蕾与盖章提示）
      this.edgePanGlow = { left: 0, right: 0 }; // v1.9.8 移动端拖云跨屏边缘推镜水彩柔光提示
      this.edgePanTarget = { left: 0, right: 0 };
      this._frameDt = 1 / 60;
      this.dpr = this.getOptimalDpr();
      this.viewW = window.innerWidth;
      this.viewH = window.innerHeight;
      this.safeInsets = { top: 0, right: 0, bottom: 0, left: 0 };
      this._safeProbe = null;

      this.backdrop = new BackdropRenderer(sim, this.ctx);
      this.scenery = new SceneryRenderer(sim, this.backdrop);

      // 飘浮在 2800×960 世界长卷中的暖金花粉与蒲公英光尘
      this.pollen = [];
      this.initPollen();

      this.resize();
    }

    initPollen() {
      this.pollen = [];
      const count = 76;
      for (let i = 0; i < count; i++) {
        this.pollen.push({
          x: hash1(i * 7.3) * this.sim.w,
          y: 340 + hash1(i * 11.9) * (this.sim.h - 380),
          r: 1.4 + hash1(i * 5.1) * 2.0,
          phase: hash1(i * 17.7) * Math.PI * 2,
          speed: 0.6 + hash1(i * 3.7) * 0.9,
          isDandelion: i % 5 === 0,
        });
      }
    }

    getOptimalDpr() {
      const rawDpr = window.devicePixelRatio || 1;
      const isTouchMobile = StageViewport.isTouchMobile();
      // v1.9.7 提升移动端渲染 DPR 上限至 2.25（3x 旗舰屏水彩笔触与小人轮廓彻底锐利，同时控制高分屏发热）
      return Math.min(rawDpr, isTouchMobile ? 2.25 : 2);
    }

    /** 实时读取 iPhone 灵动岛/刘海/Home Bar 安全区像素偏移（PC 端恒为 0） */
    measureSafeInsets() {
      try {
        if (!this._safeProbe && document.body) {
          const el = document.createElement('div');
          el.setAttribute('aria-hidden', 'true');
          el.style.cssText =
            'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
            'padding-top:env(safe-area-inset-top,0px);padding-right:env(safe-area-inset-right,0px);' +
            'padding-bottom:env(safe-area-inset-bottom,0px);padding-left:env(safe-area-inset-left,0px);';
          document.body.appendChild(el);
          this._safeProbe = el;
        }
        if (this._safeProbe) {
          const cs = window.getComputedStyle(this._safeProbe);
          const raw = {
            top: parseFloat(cs.paddingTop) || 0,
            right: parseFloat(cs.paddingRight) || 0,
            bottom: parseFloat(cs.paddingBottom) || 0,
            left: parseFloat(cs.paddingLeft) || 0,
          };
          if (StageViewport.state.forceLandscape) {
            this.safeInsets = {
              top: raw.right,
              right: raw.bottom,
              bottom: raw.left,
              left: raw.top,
            };
          } else {
            this.safeInsets = raw;
          }
        }
      } catch (e) {
        this.safeInsets = { top: 0, right: 0, bottom: 0, left: 0 };
      }
      return this.safeInsets;
    }

    resize() {
      const vp = StageViewport.sync();
      this.viewW = vp.stageW;
      this.viewH = vp.stageH;
      this.dpr = this.getOptimalDpr();
      this.measureSafeInsets();
      this.canvas.width = Math.round(this.viewW * this.dpr);
      this.canvas.height = Math.round(this.viewH * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.ctx.imageSmoothingEnabled = true;
      this.ctx.imageSmoothingQuality = 'high';

      if (this.camera) {
        this.camera.setViewport(this.viewW, this.viewH);
      }
    }

    /** 6 层吉卜力多平面摄影台核心绘制（主屏渲染与纯净明信片快照共用同一套管线！） */
    renderPipeline(ctx, vw, vh, includeHud) {
      const sim = this.sim;
      const cam = this.camera;

      ctx.save();
      if (includeHud && sim.shake > 0.2) {
        ctx.translate((Math.random() - 0.5) * sim.shake, (Math.random() - 0.5) * sim.shake);
      }

      // Layer 0 · 屏幕空间昼夜渐变 + 星夜繁星银河 + 黄昏火烧云地平线辉光
      this.backdrop.renderSkyScreen(ctx, vw, vh);
      if (this.nightAtmos) {
        this.nightAtmos.renderStarfieldScreen(ctx, vw, vh, cam.x, cam.y);
        this.nightAtmos.renderDuskHorizonGlow(ctx, vw, vh, cam);
      }

      // Layer 1 · 高空卷云 + 远景阿尔卑斯远峰（0.30x 缓慢视差）
      ctx.save();
      cam.applyParallaxTransform(ctx, 0.30, 0.45);
      this.backdrop.renderCirrus(ctx);
      this.backdrop.renderFarMountains(ctx);
      ctx.restore();

      // Layer 2 · 中远景青岚丘岭（0.58x 中景视差）
      ctx.save();
      cam.applyParallaxTransform(ctx, 0.58, 0.72);
      this.backdrop.renderMidMountains(ctx);
      ctx.restore();

      // Layer 3 · 1.0x 主世界画卷（太阳、丁达尔斜光、海面、草丘、石桥、农舍、谷仓、风车、森林、麦浪、雨雪云团）
      ctx.save();
      cam.applyWorldTransform(ctx);

      this.backdrop.renderSun(ctx);
      this.backdrop.renderSolarHalo(ctx, this._frameDt);
      if (this.nightAtmos) this.nightAtmos.renderMoon(ctx);
      this.drawTyndallSunbeams(ctx);
      if (this.ecology) this.ecology.renderRainbow(ctx);
      this.backdrop.renderSteamWisps(ctx);
      if (this.villageLife) this.villageLife.renderSeagulls(ctx);
      if (this.alpine) this.alpine.renderAlpineHawks(ctx);
      if (this.seasonal) this.seasonal.renderMigratoryFlock(ctx);

      const autumnFactor = this.wonders ? this.wonders.getAutumnFactor() : 0;

      const mistHalo = this.backdrop.cloudStamps.mistHalo;

      // Stage 3A · 地形、海面、河湖瀑布、码头与石拱桥（供所有角色在其表面行走）
      this.backdrop.renderSeaAndHills(ctx);
      if (this.nightAtmos) this.nightAtmos.renderIntertidalTreasures(ctx);
      if (this.alpine) this.alpine.renderAlpineTerrainAndWater(ctx, mistHalo, this.backdrop);
      this.drawWaterRainRipples(ctx);
      if (this.westernOcean) this.westernOcean.render(ctx);
      if (this.ecology) this.ecology.renderMerchantShip(ctx);
      this.scenery.renderPierAndBoat(ctx);
      this.scenery.drawCreekWaterAndBridge(ctx, this.ecology);
      if (this.seasonal) {
        this.seasonal.renderPaperBoats(ctx);
        this.seasonal.renderBridgeSnow(ctx);
      }
      if (this.eastern) this.eastern.renderAlpineGroundExtras(ctx);
      if (this.seasonal) this.seasonal.renderSeasonalMeadowFloor(ctx);
      this.scenery.renderWheatField(ctx);
      if (this.nightAtmos && this.nightAtmos.renderGoldenHourSidelight) {
        this.nightAtmos.renderGoldenHourSidelight(ctx);
      }

      // Stage 3B · 统一坡面脚底 anchorY 深度排序队列（全部树木 + 梅花鹿 + 村民/绵羊 + 全谷建筑/地标/摊位/路灯/篝火/野花严格按真实脚底 Y 从远到近绘制，彻底杜绝穿模！）
      const slopeQueue = [];
      const coldAdapt = this.climate
        ? Math.max(this.climate.getAdaptation('cold'), this.alpine && this.alpine.iceCover > 0.25 ? this.alpine.iceCover * 0.52 : 0)
        : 0;
      this.scenery.collectTreeItems(slopeQueue, ctx, autumnFactor, coldAdapt);
      this.scenery.collectVillageBuildingItems(slopeQueue, ctx, this.seasonal, this.wonders);
      if (this.villageLife) {
        this.villageLife.collectEvolvedBuildingItems(slopeQueue, ctx, this.seasonal);
        this.villageLife.collectLivingActorItems(slopeQueue, ctx, mistHalo);
      }
      if (this.alpine) this.alpine.collectLandmarkItems(slopeQueue, ctx);
      if (this.wonders) this.wonders.collectWatermillItem(slopeQueue, ctx, mistHalo, this.seasonal);
      if (this.eastern) this.eastern.collectSlopeActorItems(slopeQueue, ctx);
      if (this.ecology) this.ecology.collectGroundItems(slopeQueue, ctx);
      if (this.seasonal) this.seasonal.collectSeasonalMeadowItems(slopeQueue, ctx);
      if (this.climate) this.climate.collectRodItems(slopeQueue, ctx);

      slopeQueue.sort((a, b) => a.anchorY - b.anchorY || a.tie - b.tie);
      for (let i = 0; i < slopeQueue.length; i++) {
        slopeQueue[i].draw();
      }

      // Stage 3C · 角色头顶与屋檐上方飘浮特效（低飞雨燕、爱心麦穗、屋檐滴水、面粉暖烟、地形爬坡雾、地标脉冲飞鸽）
      if (this.villageLife) {
        if (this.villageLife.renderLowSwallows) this.villageLife.renderLowSwallows(ctx);
        this.villageLife.renderFloaters(ctx);
      }
      if (this.seasonal) this.seasonal.renderRoofDrips(ctx);
      if (this.ecology) {
        this.ecology.renderEcologyParticles(ctx, mistHalo);
        this.ecology.renderSunshowerArcs(ctx);
      }
      if (this.alpine) this.alpine.renderOroMist(ctx, mistHalo);
      if (this.finale) this.finale.renderWorldEffects(ctx);
      if (this.climate) this.climate.renderEffects(ctx);

      // 晨曦云海与可拨散平流海雾（柔和漫于海湾与低洼山谷之间，位于前景草丘之后）
      if (this.wonders) this.wonders.renderValleyMist(ctx, this.backdrop.cloudStamps.mistHalo);

      // 独立次级前景草丘 + 1.0x 扎根草花（自然覆叠遮住东侧叠瀑下游入丘段，脊线柔和零硬边！）
      this.backdrop.renderFrontKnoll(ctx);
      this.scenery.renderFrontKnollFlora(ctx);

      this.drawParticles(ctx);
      this.drawBreezeRibbons(ctx);
      this.drawWindRibbons(ctx);
      this.drawCycloneEyes(ctx);
      this.drawWhirlwinds(ctx);
      if (this.wonders) this.wonders.renderSeasonalDrift(ctx);
      if (this.seasonal) this.seasonal.renderSeasonalAirWildlife(ctx);
      if (this.eastern) this.eastern.renderSkyWildlifeAndAir(ctx, this.backdrop.cloudStamps.mistHalo);
      this.backdrop.renderClouds(ctx);
      this.drawLightningBolts(ctx);

      ctx.restore();

      // Layer 4 · 前景草簇、野花、柔焦灌木与飘浮花粉光尘（1.16x 轻微前景视差，增强电影景深）
      ctx.save();
      cam.applyParallaxTransform(ctx, 1.16, 1.05);
      this.scenery.renderForegroundFraming(ctx);
      this.drawPollenMotes(ctx);
      ctx.restore();

      // Layer 5 · 黄昏暖橘 / 星夜靛蓝柔光滤镜 -> 随后叠加通透极光幕、天池极光倒影、孔明灯河、暖灯火与仲夏萤火虫（确保光芒不被夜色压暗！）
      if (this.nightAtmos) {
        this.nightAtmos.renderWorldMoodWash(ctx, vw, vh, cam);
        ctx.save();
        cam.applyWorldTransform(ctx);
        if (this.wonders) {
          this.wonders.renderAuroraSky(ctx);
          this.wonders.renderLakeAuroraReflection(ctx);
        }
        if (this.seasonal) this.seasonal.renderNightSeasonalGlows(ctx);
        if (this.westernOcean) this.westernOcean.renderNightGlow(ctx);
        this.nightAtmos.renderVillageLights(ctx);
        if (this.climate) this.climate.renderNightColdGlows(ctx);
        this.nightAtmos.renderFireflies(ctx);
        if (this.finale) this.finale.renderNightLanterns(ctx);
        if (this.nightAtmos && this.nightAtmos.renderWorldMeteors) {
          this.nightAtmos.renderWorldMeteors(ctx);
        }
        ctx.restore();
      }

      // Layer 6 · 屏幕空间闪电柔光 + 冷压水彩纸正片叠底 + 左上角繁荣花蕾（明信片快照隐藏 HUD！）
      if (sim.flash > 0.02) {
        ctx.fillStyle = `rgba(255, 252, 236, ${(sim.flash * 0.34).toFixed(3)})`;
        ctx.fillRect(0, 0, vw, vh);
      }
      this.backdrop.renderPaperOverlay(ctx, vw, vh);

      if (includeHud) {
        this.renderEdgePanGlow(ctx, vw, vh);
        if (this.shutterFlash > 0.01) {
          ctx.fillStyle = `rgba(255, 252, 244, ${(this.shutterFlash * 0.55).toFixed(3)})`;
          ctx.fillRect(0, 0, vw, vh);
          this.shutterFlash = Math.max(0, this.shutterFlash - this._frameDt * 3.4);
        }
        const hideForIntro = !!(this.introSequence && this.introSequence.shouldHideHud());
        const isCinemaOrIntro = (cam && cam.cinematicMode) || hideForIntro;
        const isHudIdle = !!(
          document.body &&
          document.body.classList.contains('mobile-compact-hud') &&
          document.body.classList.contains('hud-idle')
        );
        const hudTarget = isCinemaOrIntro ? 0 : (isHudIdle ? 0.24 : 1);
        this.hudAlpha += (hudTarget - this.hudAlpha) * Math.min(1, this._frameDt * 4.5);
        if (this.hudAlpha > 0.01) {
          ctx.save();
          ctx.globalAlpha = this.hudAlpha;
          if (this.villageLife) this.villageLife.renderProsperityBlossoms(ctx, this.safeInsets, vh);
          ctx.restore();
        }
        if (!isCinemaOrIntro && this.journal) {
          ctx.save();
          ctx.globalAlpha = Math.max(this.hudAlpha, 0.96);
          this.journal.renderToastScreen(ctx, vw, this.safeInsets);
          ctx.restore();
        }
        if (this.introSequence) {
          this.introSequence.renderScreen(ctx, vw, vh);
        }
      }

      ctx.restore();
    }

    /** v1.9.8 设置移动端拖云/日月跨屏边缘推镜的暖色水彩柔光提示强度（0~1） */
    setEdgePanHint(leftIntensity = 0, rightIntensity = 0) {
      this.edgePanTarget.left = clamp(leftIntensity, 0, 1);
      this.edgePanTarget.right = clamp(rightIntensity, 0, 1);
    }

    /** v1.9.8 绘制屏幕左右边缘极淡暖色/月色水彩推镜柔光与柔弧提示（明信片快照不绘制） */
    renderEdgePanGlow(ctx, vw, vh) {
      const ease = Math.min(1, this._frameDt * 12);
      this.edgePanGlow.left += (this.edgePanTarget.left - this.edgePanGlow.left) * ease;
      this.edgePanGlow.right += (this.edgePanTarget.right - this.edgePanGlow.right) * ease;

      const lVal = this.edgePanGlow.left;
      const rVal = this.edgePanGlow.right;
      if (lVal <= 0.01 && rVal <= 0.01) return;

      const nightMix = this.sim ? clamp(this.sim.nightFactor || 0, 0, 1) : 0;
      const rCol = Math.round(lerp(255, 194, nightMix));
      const gCol = Math.round(lerp(240, 224, nightMix));
      const bCol = Math.round(lerp(202, 255, nightMix));
      const bandW = Math.min(48, vw * 0.075);

      ctx.save();
      const drawSide = (isRight, intensity) => {
        if (intensity <= 0.01) return;
        const x0 = isRight ? vw : 0;
        const x1 = isRight ? vw - bandW : bandW;
        const grad = ctx.createLinearGradient(x0, 0, x1, 0);
        grad.addColorStop(0, `rgba(${rCol}, ${gCol}, ${bCol}, ${(intensity * 0.34).toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(${rCol}, ${gCol}, ${bCol}, ${(intensity * 0.12).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${rCol}, ${gCol}, ${bCol}, 0)`);
        ctx.fillStyle = grad;
        ctx.fillRect(isRight ? vw - bandW : 0, 0, bandW, vh);

        // 极轻无字水彩方向小柔弧，提示画卷正随指尖延展
        const cy = vh * 0.48;
        const cx = isRight ? vw - 14 : 14;
        const dir = isRight ? 1 : -1;
        ctx.strokeStyle = `rgba(${rCol}, ${gCol}, ${bCol}, ${(intensity * 0.72).toFixed(3)})`;
        ctx.lineWidth = 2.0;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - dir * 4, cy - 8);
        ctx.lineTo(cx + dir * 3, cy);
        ctx.lineTo(cx - dir * 4, cy + 8);
        ctx.stroke();
      };

      drawSide(false, lVal);
      drawSide(true, rVal);
      ctx.restore();
    }

    render(dt = 1 / 60) {
      this._frameDt = clamp(dt, 0.001, 0.05);
      this.renderPipeline(this.ctx, this.viewW, this.viewH, true);
    }

    /** 渲染纯净无 HUD 的高清水彩快照（供 PostcardExporter 居中无变形导出明信片） */
    renderCleanSnapshot(targetCtx, snapW, snapH) {
      const cam = this.camera;
      const oldVW = cam.viewW;
      const oldVH = cam.viewH;
      const oldZoom = cam.zoom;
      const oldX = cam.x;
      const oldY = cam.y;

      // 保持与当前屏幕一致的取景中心与垂直视野，优雅适配 16:9 明信片画幅
      const scaleAdapt = snapH / Math.max(1, oldVH);
      cam.viewW = snapW;
      cam.viewH = snapH;
      cam.zoom = clamp(oldZoom * scaleAdapt, Math.max(snapW / this.sim.w, snapH / this.sim.h), 2.2);
      cam.clampCurrent();

      this.renderPipeline(targetCtx, snapW, snapH, false);

      // 无缝还原实时相机参数
      cam.viewW = oldVW;
      cam.viewH = oldVH;
      cam.zoom = oldZoom;
      cam.x = oldX;
      cam.y = oldY;
    }

    /**
     * 1.0x 世界坐标下的柔和丁达尔散射阳光束：
     * 太阳在左时斜射向右下，移至头顶时对称垂直向下，移至右侧时自然斜射向左下；
     * 每束光由 3 层同心宽窄叠加实现柔边羽化，告别生硬三角条纹
     */
    drawTyndallSunbeams(ctx) {
      const sim = this.sim;
      const sun = sim.sun;
      const cam = this.camera;
      const visibility = clamp((1 - sim.rainAudioLevel * 0.85) * (1 - sim.nightFactor * 1.35) * (0.45 + sim.temperature * 0.55), 0, 1);
      if (visibility < 0.12) return;

      // 主光轴实时指向当前视口焦点偏下的大地（太阳在左 -> 向右下；太阳在中 -> 垂直向下；太阳在右 -> 向左下）
      const focusX = cam ? cam.x : sim.w * 0.5;
      const targetX = focusX * 0.65 + sim.w * 0.5 * 0.35;
      const targetY = sim.h * 0.88;
      const rawAim = Math.atan2(targetY - sun.y, targetX - sun.x);
      // 柔和限制在 [0.22π ~ 0.78π]（左下斜射 ~ 正下 ~ 右下斜射），始终自然洒向山谷
      const centerAngle = clamp(rawAim, Math.PI * 0.24, Math.PI * 0.76);

      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      const rays = [
        { offset: -0.34, spread: 0.16, len: 920,  alpha: 0.065 },
        { offset: -0.12, spread: 0.20, len: 1080, alpha: 0.085 },
        { offset:  0.11, spread: 0.18, len: 1060, alpha: 0.080 },
        { offset:  0.34, spread: 0.16, len: 920,  alpha: 0.060 },
      ];

      for (let i = 0; i < rays.length; i++) {
        const ry = rays[i];
        const pulse = 0.80 + 0.20 * Math.sin(sim.time * 0.65 + i * 1.7);
        const rayAngle = centerAngle + ry.offset;

        // 用两层宽窄柔和光锥叠出羽化边缘（彻底消除锋利斜边）
        for (let pass = 0; pass < 2; pass++) {
          const halfSpread = ry.spread * (pass === 0 ? 0.62 : 0.34);
          const a1 = rayAngle - halfSpread;
          const a2 = rayAngle + halfSpread;
          const x1 = sun.x + Math.cos(a1) * ry.len;
          const y1 = sun.y + Math.sin(a1) * ry.len;
          const x2 = sun.x + Math.cos(a2) * ry.len;
          const y2 = sun.y + Math.sin(a2) * ry.len;

          const mx = (x1 + x2) * 0.5;
          const my = (y1 + y2) * 0.5;
          const grad = ctx.createLinearGradient(sun.x, sun.y, mx, my);
          const peak = ry.alpha * visibility * pulse * (pass === 0 ? 0.55 : 0.75);
          const df = sim.duskFactor || 0;
          const dawn = sim.dawnFactor || 0;
          const sunset = sim.sunsetFactor !== undefined ? sim.sunsetFactor : df;
          const dawnR = clamp(dawn / Math.max(0.01, dawn + sunset), 0, 1);
          const gCore = Math.round(lerp(248, lerp(208, 224, dawnR), df));
          const bCore = Math.round(lerp(212, lerp(142, 188, dawnR), df));
          const gMid = Math.round(lerp(240, lerp(186, 204, dawnR), df));
          const bMid = Math.round(lerp(186, lerp(120, 168, dawnR), df));
          grad.addColorStop(0, `rgba(255, ${gCore}, ${bCore}, ${(peak * (1.05 + df * 0.36)).toFixed(3)})`);
          grad.addColorStop(0.45, `rgba(255, ${gMid}, ${bMid}, ${(peak * (0.52 + df * 0.24)).toFixed(3)})`);
          grad.addColorStop(1, `rgba(255, ${gMid}, ${bMid}, 0)`);

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(sun.x, sun.y);
          ctx.lineTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();
    }

    drawPollenMotes(ctx) {
      const sim = this.sim;
      const pollenVis = clamp((1 - sim.rainAudioLevel * 1.4) * (1 - sim.nightFactor * 1.5) * ((sim.temperature - 0.24) / 0.3), 0, 1);
      if (pollenVis < 0.05) return;

      const t = sim.time;
      const dt = this._frameDt;
      const windVel = sim.wind * 0.62;
      const w = sim.w;
      const h = sim.h;

      ctx.save();
      for (let i = 0; i < this.pollen.length; i++) {
        const m = this.pollen[i];
        m.x += (windVel + 21 * m.speed) * dt;
        m.y += Math.sin(t * 1.4 * m.speed + m.phase) * 16.5 * dt;

        if (m.x > w + 24) m.x = -18;
        if (m.x < -24) m.x = w + 18;
        if (m.y < 300) m.y = h - 70;
        if (m.y > h - 20) m.y = 380;

        const twinkle = 0.42 + 0.58 * Math.sin(t * 2.2 + m.phase);
        const a = pollenVis * twinkle * 0.65;

        if (m.isDandelion) {
          ctx.strokeStyle = `rgba(255, 252, 240, ${(a * 0.9).toFixed(3)})`;
          ctx.lineWidth = 0.95;
          ctx.beginPath();
          ctx.moveTo(m.x, m.y);
          ctx.lineTo(m.x - 1.6, m.y + 5.0);
          ctx.stroke();

          ctx.fillStyle = `rgba(255, 253, 244, ${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r * 1.15, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const goldenDust = sim.duskFactor || 0;
          const dawnDust = sim.dawnFactor || 0;
          const dawnMixP = clamp(dawnDust / Math.max(0.01, goldenDust), 0, 1);
          const pG = Math.round(lerp(244, lerp(206, 220, dawnMixP), goldenDust));
          const pB = Math.round(lerp(188, lerp(136, 182, dawnMixP), goldenDust));
          ctx.fillStyle = `rgba(255, ${pG}, ${pB}, ${clamp(a * (1 + goldenDust * 0.38), 0, 0.92).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    drawParticles(ctx) {
      const sim = this.sim;
      ctx.save();

      // v1.9.2 太阳雨（狐狸嫁女）暖金银色雨丝折射
      const sfRain = sim.sunshowerFactor || 0;
      const rR = Math.round(lerp(228, 255, sfRain));
      const rG = Math.round(lerp(246, 242, sfRain));
      const rB = Math.round(lerp(255, 188, sfRain));
      ctx.strokeStyle = `rgba(${rR}, ${rG}, ${rB}, ${(0.72 + sfRain * 0.14).toFixed(3)})`;
      ctx.lineWidth = 1.35 + sfRain * 0.22;
      ctx.beginPath();
      for (let i = 0; i < sim.raindrops.length; i++) {
        const rd = sim.raindrops[i];
        const dx = (rd.vx / rd.vy) * rd.len;
        ctx.moveTo(rd.x, rd.y);
        ctx.lineTo(rd.x + dx, rd.y + rd.len);
      }
      ctx.stroke();

      if (sfRain > 0.22 && sim.raindrops.length > 0) {
        ctx.strokeStyle = `rgba(255, 252, 224, ${(sfRain * 0.62).toFixed(3)})`;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        for (let i = 0; i < sim.raindrops.length; i += 3) {
          const rd = sim.raindrops[i];
          const dx = (rd.vx / rd.vy) * rd.len * 0.58;
          ctx.moveTo(rd.x, rd.y);
          ctx.lineTo(rd.x + dx, rd.y + rd.len * 0.58);
        }
        ctx.stroke();
      }

      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      for (let i = 0; i < sim.snowflakes.length; i++) {
        const sf = sim.snowflakes[i];
        ctx.beginPath();
        ctx.arc(sf.x, sf.y, sf.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // v1.7.1 晶莹弹跳小冰雹（带微弱下落光迹、冷青冰晶切面与高光点）
      if (sim.hailstones && sim.hailstones.length > 0) {
        for (let i = 0; i < sim.hailstones.length; i++) {
          const h = sim.hailstones[i];
          const a = h.settled ? clamp(h.life / Math.max(0.01, h.maxLife), 0, 1) : 1.0;
          if (a < 0.03) continue;
          if (!h.settled && Math.hypot(h.vx, h.vy) > 150) {
            ctx.strokeStyle = `rgba(222, 246, 255, ${(a * 0.42).toFixed(3)})`;
            ctx.lineWidth = h.r * 0.72;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(h.x, h.y);
            ctx.lineTo(h.x - h.vx * 0.020, h.y - h.vy * 0.020);
            ctx.stroke();
          }
          ctx.save();
          ctx.globalAlpha = a;
          ctx.translate(h.x, h.y);
          ctx.rotate(h.rot);
          // 淡冰青小多面体冰粒
          ctx.fillStyle = '#e8f7ff';
          ctx.strokeStyle = 'rgba(116, 168, 206, 0.65)';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(-h.r, -h.r * 0.25);
          ctx.lineTo(-h.r * 0.2, -h.r);
          ctx.lineTo(h.r * 0.95, -h.r * 0.3);
          ctx.lineTo(h.r * 0.65, h.r * 0.85);
          ctx.lineTo(-h.r * 0.6, h.r * 0.75);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // 冰晶亮点
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(-h.r * 0.22, -h.r * 0.28, h.r * 0.34, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      for (let i = 0; i < sim.splashes.length; i++) {
        const sp = sim.splashes[i];
        const a = clamp(sp.life / sp.maxLife, 0, 1);
        ctx.fillStyle = sp.hot
          ? `rgba(255, 212, 114, ${a.toFixed(2)})`
          : `rgba(238, 250, 255, ${(a * 0.85).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = 0; i < sim.embers.length; i++) {
        const em = sim.embers[i];
        const a = clamp(em.life / em.maxLife, 0, 1);
        ctx.fillStyle = `rgba(255, 174, 58, ${a.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(em.x, em.y, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }

      const mistStamp = this.backdrop.cloudStamps.mistHalo;
      for (let i = 0; i < sim.smokePuffs.length; i++) {
        const sm = sim.smokePuffs[i];
        const a = Math.sin((sm.life / sm.maxLife) * Math.PI) * 0.56;
        ctx.globalAlpha = a;
        const sz = sm.r * 3.0;
        ctx.drawImage(mistStamp, sm.x - sz * 0.5, sm.y - sz * 0.5, sz, sz);
      }
      ctx.globalAlpha = 1.0;

      ctx.restore();
    }

    /** v1.9.1 昼夜自然海陆风纤细微丝（白昼暖海风淡白金 / 晨昏柔霞金 / 星夜山谷陆风清月蓝，柔美克制） */
    drawBreezeRibbons(ctx) {
      const list = this.sim.breezeRibbons;
      if (!list || list.length === 0) return;
      const df = this.sim.duskFactor || 0;
      const dawn = this.sim.dawnFactor || 0;
      const nf = this.sim.nightFactor || 0;

      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < list.length; i++) {
        const br = list[i];
        if (!br.pts || br.pts.length < 3) continue;
        const prog = 1 - br.life / br.maxLife;
        const env = Math.sin(clamp(prog, 0, 1) * Math.PI);
        const a = env * (nf > 0.45 ? 0.17 : 0.21);
        if (a < 0.015) continue;

        const p0 = br.pts[0];
        const pN = br.pts[br.pts.length - 1];
        const rgb = nf > 0.45
          ? '196, 228, 255'
          : df > 0.28
            ? (dawn > 0.35 ? '255, 224, 212' : '255, 226, 178')
            : '255, 253, 245';
        const g = ctx.createLinearGradient(p0.x, p0.y, pN.x, pN.y);
        g.addColorStop(0.0, `rgba(${rgb}, 0)`);
        g.addColorStop(0.45, `rgba(${rgb}, ${a.toFixed(3)})`);
        g.addColorStop(0.85, `rgba(${rgb}, ${(a * 0.72).toFixed(3)})`);
        g.addColorStop(1.0, `rgba(${rgb}, 0)`);

        ctx.strokeStyle = g;
        ctx.lineWidth = 1.45;
        ctx.beginPath();
        for (let k = 0; k < br.pts.length; k++) {
          if (k === 0) ctx.moveTo(br.pts[k].x, br.pts[k].y);
          else ctx.lineTo(br.pts[k].x, br.pts[k].y);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    drawWindRibbons(ctx) {
      const list = this.sim.windRibbons;
      if (list.length === 0) return;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < list.length; i++) {
        const rb = list[i];
        if (rb.pts.length < 2) continue;
        const a = clamp(rb.life / rb.maxLife, 0, 1) * 0.58;
        ctx.strokeStyle = `rgba(255, 253, 246, ${a.toFixed(3)})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(rb.pts[0].x, rb.pts[0].y);
        for (let k = 1; k < rb.pts.length - 1; k++) {
          const xc = (rb.pts[k].x + rb.pts[k + 1].x) * 0.5;
          const yc = (rb.pts[k].y + rb.pts[k + 1].y) * 0.5;
          ctx.quadraticCurveTo(rb.pts[k].x, rb.pts[k].y, xc, yc);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    /** v1.6 水面细密同心雨纹（海湾、未冰封高山天池、双翡翠跌水潭） */
    drawWaterRainRipples(ctx) {
      const list = this.sim.waterRipples;
      if (!list || list.length === 0) return;
      const nf = this.sim.nightFactor;
      const lakeFrozen = !!(this.alpine && this.alpine.iceCover > 0.70);

      ctx.save();
      for (let i = 0; i < list.length; i++) {
        const rp = list[i];
        if (rp.kind === 'lake' && lakeFrozen) continue;
        const a = clamp(rp.life / rp.maxLife, 0, 1);
        const alpha = a * (rp.kind === 'sea' ? 0.54 : 0.62);
        ctx.strokeStyle = nf > 0.45
          ? `rgba(196, 232, 255, ${alpha.toFixed(3)})`
          : `rgba(248, 255, 254, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 0.85 + a * 0.65;
        ctx.beginPath();
        ctx.ellipse(rp.x, rp.y, rp.r, rp.r * 0.28, 0, 0, Math.PI * 2);
        ctx.stroke();

        // 刚落水瞬间加一圈纤细内环，增强雨滴弹跳质感
        if (rp.r > 4.5 && a > 0.35) {
          ctx.strokeStyle = nf > 0.45
            ? `rgba(218, 242, 255, ${(alpha * 0.55).toFixed(3)})`
            : `rgba(255, 255, 255, ${(alpha * 0.60).toFixed(3)})`;
          ctx.lineWidth = 0.75;
          ctx.beginPath();
          ctx.ellipse(rp.x, rp.y, rp.r * 0.52, rp.r * 0.145, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    /** v1.7.1 高空画圈低压聚云风眼（清透手绘水彩螺旋气流丝，柔顺汇聚碎云） */
    drawCycloneEyes(ctx) {
      const list = this.sim.cycloneEyes;
      if (!list || list.length === 0) return;
      const nf = this.sim.nightFactor;

      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < list.length; i++) {
        const eye = list[i];
        const prog = 1 - eye.life / eye.maxLife;
        const env = Math.sin(clamp(prog, 0, 1) * Math.PI);
        if (env < 0.02) continue;

        // 3 条向心汇聚的柔润水彩气流螺线
        for (let arm = 0; arm < 3; arm++) {
          const baseAng = eye.phase + (arm * Math.PI * 2) / 3;
          const steps = 18;
          const pts = [];
          for (let k = 0; k <= steps; k++) {
            const u = k / steps; // 0(外缘吸入) .. 1(接近风眼中心)
            const rad = lerp(128, 16, Math.pow(u, 0.85)) * (0.85 + 0.15 * env);
            const ang = baseAng + u * Math.PI * 1.45 * eye.spinDir;
            pts.push({
              x: eye.x + Math.cos(ang) * rad,
              y: eye.y + Math.sin(ang) * rad * 0.58,
            });
          }
          const p0 = pts[0];
          const pN = pts[pts.length - 1];
          const g = ctx.createLinearGradient(p0.x, p0.y, pN.x, pN.y);
          const peakA = env * (nf > 0.45 ? 0.30 : 0.40);
          const rgb = nf > 0.45 ? '204, 232, 255' : '255, 253, 244';
          g.addColorStop(0.0, `rgba(${rgb}, 0)`);
          g.addColorStop(0.45, `rgba(${rgb}, ${peakA.toFixed(3)})`);
          g.addColorStop(0.85, `rgba(${rgb}, ${(peakA * 0.65).toFixed(3)})`);
          g.addColorStop(1.0, `rgba(${rgb}, 0)`);

          ctx.strokeStyle = g;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          for (let k = 0; k < pts.length; k++) {
            if (k === 0) ctx.moveTo(pts[k].x, pts[k].y);
            else ctx.lineTo(pts[k].x, pts[k].y);
          }
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    /** v1.6 轻柔水彩小微旋风（螺旋轻纱风丝 + 卷起旋转升空的花瓣/麦芒/水花） */
    drawWhirlwinds(ctx) {
      const list = this.sim.whirlwinds;
      if (!list || list.length === 0) return;
      const nf = this.sim.nightFactor;

      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < list.length; i++) {
        const ww = list[i];
        const prog = 1 - ww.life / ww.maxLife;
        const env = Math.sin(clamp(prog, 0, 1) * Math.PI);
        if (env < 0.02) continue;

        // 1) 4 层优雅螺旋上升的半透明风带弧线
        for (let s = 0; s < 4; s++) {
          const hStart = s * 0.20;
          const pts = [];
          const steps = 16;
          for (let k = 0; k <= steps; k++) {
            const u = k / steps;
            const hFrac = clamp(hStart + u * 0.48, 0, 1);
            const rad = lerp(ww.baseRadius, ww.topRadius, Math.pow(hFrac, 0.85)) * (0.78 + 0.22 * env);
            const ang = ww.phase + s * 1.55 + u * Math.PI * 2.1 * ww.spinDir;
            const swayX = Math.sin(ww.phase * 0.35 + hFrac * 3.0) * 6 * hFrac;
            const px = ww.x + swayX + Math.cos(ang) * rad;
            const py = ww.y - hFrac * ww.height + Math.sin(ang) * rad * 0.26;
            pts.push({ x: px, y: py });
          }

          const a = env * (0.34 - s * 0.04);
          ctx.strokeStyle = nf > 0.45
            ? `rgba(208, 232, 255, ${a.toFixed(3)})`
            : `rgba(255, 253, 244, ${a.toFixed(3)})`;
          ctx.lineWidth = lerp(2.2, 1.1, s / 4);
          ctx.beginPath();
          for (let k = 0; k < pts.length; k++) {
            if (k === 0) ctx.moveTo(pts[k].x, pts[k].y);
            else ctx.lineTo(pts[k].x, pts[k].y);
          }
          ctx.stroke();
        }

        // 2) 随旋风旋转升空再轻轻散落的花瓣、麦芒、雪粒与水花
        for (let m = 0; m < ww.motes.length; m++) {
          const mt = ww.motes[m];
          const hf = clamp(mt.heightFrac, 0, 1);
          const rad = lerp(ww.baseRadius * 0.9, ww.topRadius * 1.15, hf) * mt.radMul;
          const swayX = Math.sin(ww.phase * 0.35 + hf * 3.0) * 6 * hf;
          const mx = ww.x + swayX + Math.cos(mt.angle) * rad;
          const my = ww.y - hf * ww.height + Math.sin(mt.angle) * rad * 0.28;
          const ma = env * Math.sin(hf * Math.PI) * 0.92;
          if (ma < 0.04) continue;

          ctx.save();
          ctx.globalAlpha = ma;
          ctx.translate(mx, my);
          ctx.rotate(mt.rot);
          ctx.fillStyle = mt.color;
          if (mt.kind === 'straw') {
            ctx.fillRect(-mt.size * 0.5, -0.7, mt.size, 1.4);
          } else if (mt.kind === 'petal') {
            ctx.beginPath();
            ctx.ellipse(0, 0, mt.size, mt.size * 0.58, 0, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.beginPath();
            ctx.arc(0, 0, mt.size * 0.65, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }
      ctx.restore();
    }

    drawLightningBolts(ctx) {
      const bolts = this.sim.lightningBolts;
      if (bolts.length === 0) return;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < bolts.length; i++) {
        const b = bolts[i];
        const a = clamp(b.life / b.maxLife, 0, 1);

        const tracePath = (pts) => {
          ctx.beginPath();
          pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
          ctx.stroke();
        };

        ctx.strokeStyle = b.tamed
          ? `rgba(255, 222, 128, ${(a * 0.68).toFixed(3)})`
          : `rgba(172, 226, 255, ${(a * 0.64).toFixed(3)})`;
        ctx.lineWidth = b.tamed ? 12 : 11;
        tracePath(b.pts);

        ctx.strokeStyle = b.tamed
          ? `rgba(255, 254, 232, ${a.toFixed(3)})`
          : `rgba(255, 255, 245, ${a.toFixed(3)})`;
        ctx.lineWidth = 3.2;
        tracePath(b.pts);

        if (b.branch) {
          ctx.strokeStyle = b.tamed
            ? `rgba(255, 236, 168, ${(a * 0.72).toFixed(3)})`
            : `rgba(218, 244, 255, ${(a * 0.76).toFixed(3)})`;
          ctx.lineWidth = 2.0;
          tracePath(b.branch);
        }
      }
      ctx.restore();
    }
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.StageViewport = StageViewport;
  global.WeatherValley.ValleyRenderer = ValleyRenderer;
})(window);
