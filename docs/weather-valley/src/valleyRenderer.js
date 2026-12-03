// valleyRenderer.js — v0.4 多层视差摄影台调度器（远山 0.30x / 中山 0.58x / 主世界 1.0x / 前景 1.18x + 丁达尔光束）
(function (global) {
  'use strict';

  const { ArtKit, BackdropRenderer, SceneryRenderer } = global.WeatherValley;
  const { clamp, lerp, hash1 } = ArtKit;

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
      this.shutterFlash = 0;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.viewW = window.innerWidth;
      this.viewH = window.innerHeight;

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

    resize() {
      this.viewW = window.innerWidth;
      this.viewH = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(this.viewW * this.dpr);
      this.canvas.height = Math.round(this.viewH * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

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
        this.nightAtmos.renderStarfieldScreen(ctx, vw, vh);
        this.nightAtmos.renderDuskHorizonGlow(ctx, vw, vh);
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
      if (this.seasonal) this.seasonal.renderBridgeSnow(ctx);
      if (this.eastern) this.eastern.renderAlpineGroundExtras(ctx);
      this.scenery.renderWheatField(ctx);

      // Stage 3B · 统一坡面脚底 anchorY 深度排序队列（全部树木 + 梅花鹿 + 村民/绵羊 + 全谷建筑/地标/摊位/路灯/篝火/野花严格按真实脚底 Y 从远到近绘制，彻底杜绝穿模！）
      const slopeQueue = [];
      this.scenery.collectTreeItems(slopeQueue, ctx, autumnFactor);
      this.scenery.collectVillageBuildingItems(slopeQueue, ctx, this.seasonal);
      if (this.villageLife) {
        this.villageLife.collectEvolvedBuildingItems(slopeQueue, ctx, this.seasonal);
        this.villageLife.collectLivingActorItems(slopeQueue, ctx, mistHalo);
      }
      if (this.alpine) this.alpine.collectLandmarkItems(slopeQueue, ctx);
      if (this.wonders) this.wonders.collectWatermillItem(slopeQueue, ctx, mistHalo, this.seasonal);
      if (this.eastern) this.eastern.collectSlopeActorItems(slopeQueue, ctx);
      if (this.ecology) this.ecology.collectGroundItems(slopeQueue, ctx);

      slopeQueue.sort((a, b) => a.anchorY - b.anchorY || a.tie - b.tie);
      for (let i = 0; i < slopeQueue.length; i++) {
        slopeQueue[i].draw();
      }

      // Stage 3C · 角色头顶与屋檐上方飘浮特效（爱心麦穗、屋檐滴水、面粉暖烟、地形爬坡雾、地标脉冲飞鸽）
      if (this.villageLife) this.villageLife.renderFloaters(ctx);
      if (this.seasonal) this.seasonal.renderRoofDrips(ctx);
      if (this.ecology) this.ecology.renderEcologyParticles(ctx, mistHalo);
      if (this.alpine) this.alpine.renderOroMist(ctx, mistHalo);
      if (this.finale) this.finale.renderWorldEffects(ctx);

      // 晨曦云海与可拨散平流海雾（柔和漫于海湾与低洼山谷之间，位于前景草丘之后）
      if (this.wonders) this.wonders.renderValleyMist(ctx, this.backdrop.cloudStamps.mistHalo);

      // 独立次级前景草丘 + 1.0x 扎根草花（自然覆叠遮住东侧叠瀑下游入丘段，脊线柔和零硬边！）
      this.backdrop.renderFrontKnoll(ctx);
      this.scenery.renderFrontKnollFlora(ctx);

      this.drawParticles(ctx);
      this.drawWindRibbons(ctx);
      this.drawWhirlwinds(ctx);
      if (this.wonders) this.wonders.renderSeasonalDrift(ctx);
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
        this.nightAtmos.renderWorldMoodWash(ctx, vw, vh);
        ctx.save();
        cam.applyWorldTransform(ctx);
        if (this.wonders) {
          this.wonders.renderAuroraSky(ctx);
          this.wonders.renderLakeAuroraReflection(ctx);
        }
        if (this.seasonal) this.seasonal.renderNightSeasonalGlows(ctx);
        this.nightAtmos.renderVillageLights(ctx);
        this.nightAtmos.renderFireflies(ctx);
        if (this.finale) this.finale.renderNightLanterns(ctx);
        ctx.restore();
      }

      // Layer 6 · 屏幕空间闪电柔光 + 冷压水彩纸正片叠底 + 左上角繁荣花蕾（明信片快照隐藏 HUD！）
      if (sim.flash > 0.02) {
        ctx.fillStyle = `rgba(255, 252, 236, ${(sim.flash * 0.34).toFixed(3)})`;
        ctx.fillRect(0, 0, vw, vh);
      }
      this.backdrop.renderPaperOverlay(ctx, vw, vh);

      if (includeHud) {
        if (this.shutterFlash > 0.01) {
          ctx.fillStyle = `rgba(255, 252, 244, ${(this.shutterFlash * 0.55).toFixed(3)})`;
          ctx.fillRect(0, 0, vw, vh);
          this.shutterFlash = Math.max(0, this.shutterFlash - 0.06);
        }
        if (this.villageLife) this.villageLife.renderProsperityBlossoms(ctx);
        if (this.journal) this.journal.renderToastScreen(ctx, vw);
      }

      ctx.restore();
    }

    render() {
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
          grad.addColorStop(0, `rgba(255, 248, 212, ${(peak * 1.05).toFixed(3)})`);
          grad.addColorStop(0.45, `rgba(255, 240, 186, ${(peak * 0.52).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(255, 236, 176, 0)');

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
      const windStep = sim.wind * 0.010;
      const w = sim.w;
      const h = sim.h;

      ctx.save();
      for (let i = 0; i < this.pollen.length; i++) {
        const m = this.pollen[i];
        m.x += (windStep + 0.32 * m.speed) * 1.1;
        m.y += Math.sin(t * 1.4 * m.speed + m.phase) * 0.28;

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
          ctx.fillStyle = `rgba(255, 244, 188, ${a.toFixed(3)})`;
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

      ctx.strokeStyle = 'rgba(228, 246, 255, 0.72)';
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      for (let i = 0; i < sim.raindrops.length; i++) {
        const rd = sim.raindrops[i];
        const dx = (rd.vx / rd.vy) * rd.len;
        ctx.moveTo(rd.x, rd.y);
        ctx.lineTo(rd.x + dx, rd.y + rd.len);
      }
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      for (let i = 0; i < sim.snowflakes.length; i++) {
        const sf = sim.snowflakes[i];
        ctx.beginPath();
        ctx.arc(sf.x, sf.y, sf.r, 0, Math.PI * 2);
        ctx.fill();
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

        ctx.strokeStyle = `rgba(172, 226, 255, ${(a * 0.64).toFixed(3)})`;
        ctx.lineWidth = 11;
        tracePath(b.pts);

        ctx.strokeStyle = `rgba(255, 255, 245, ${a.toFixed(3)})`;
        ctx.lineWidth = 3.2;
        tracePath(b.pts);

        if (b.branch) {
          ctx.strokeStyle = `rgba(218, 244, 255, ${(a * 0.76).toFixed(3)})`;
          ctx.lineWidth = 2.0;
          tracePath(b.branch);
        }
      }
      ctx.restore();
    }
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.ValleyRenderer = ValleyRenderer;
})(window);
