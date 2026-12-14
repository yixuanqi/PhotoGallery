// backdropRenderer.js — v0.5.1 长卷世界坐标水彩基底（自然海湾入海口 / 羽化草沙过渡 / 湿地沙滩 / 阶梯入港小径）
(function (global) {
  'use strict';

  const Art = global.WeatherValley.ArtKit;
  const { clamp, lerp, smoothstep, hash1, fbm2D, PALETTE } = Art;

  class BackdropRenderer {
    constructor(sim, targetCtx) {
      this.sim = sim;
      this.w = sim.w; // 2800
      this.h = sim.h; // 960

      this.paperPattern = Art.createPaperPattern(targetCtx);

      // 柔润水彩云朵轮廓遮罩组 + 离屏统一着色合成画布（彻底消除单泡硬圈、阴影渗漏与外围脏晕！）
      this.cloudStamps = {
        puffMasks: [
          Art.createSoftCloudPuffStamp(1.7),
          Art.createSoftCloudPuffStamp(5.9),
          Art.createSoftCloudPuffStamp(11.3),
        ],
        mistHalo: Art.createWatercolorDabStamp([255, 252, 246], 15.1, 0.02),
        mistCool: Art.createWatercolorDabStamp([168, 192, 226], 19.7, 0.02),
      };
      this.cloudScratch = document.createElement('canvas');
      this.cloudScratch.width = 520;
      this.cloudScratch.height = 340;
      this.cloudScratchCtx = this.cloudScratch.getContext('2d');

      // 移动端 GPU 纹理上限保护：将 4200×960 长卷离屏缓存横向切分为 3 块 1400×960（远低于 2048/4096 上限，带 32px 出血无缝拼接）
      this.cacheTileWidth = 1400;
      this.farMountainCache = [];
      this.midMountainCache = [];
      this.hillCache = [];
      this.frontKnollCache = [];
      this.creekPts = [];
      this.estuaryMouth = { x: 598, y: 806 };
      this.solarHaloAlpha = 0;

      this.cirrusSeeds = [];
      for (let i = 0; i < 22; i++) {
        this.cirrusSeeds.push({
          x: 110 + i * 195 + (hash1(i * 4.7) - 0.5) * 85,
          y: 75 + hash1(i * 8.3) * 140,
          sx: 1.0 + hash1(i * 6.1) * 1.25,
          sy: 0.22 + hash1(i * 3.9) * 0.18,
          speed: 2.8 + hash1(i * 11.1) * 3.2,
          alpha: 0.12 + hash1(i * 13.7) * 0.11,
        });
      }

      this.bakeAllCaches();
    }

    /** 2.5D 海湾水岸线（海水与湿沙滩交界的有机湾弧，y >= seaY） */
    getShorelineX(y) {
      const seaY = this.sim.getBaseSeaY();
      const t = clamp((y - seaY) / (this.h - seaY), 0, 1);
      // 顶部在木栈码头中段(632, seaY)，向下柔和弯向左前方(568, h)，并在溪口处略微内凹成自然小河湾
      const base = lerp(632, 568, Math.pow(t, 0.85));
      const coveCurve = Math.sin(t * Math.PI * 1.15) * 16;
      const mouthIndent = Math.exp(-Math.pow((y - 806) / 36, 2)) * 22;
      const organic = (fbm2D(2.7, t * 4.8 + 1.1, 2) - 0.5) * 14;
      return base - coveCurve + mouthIndent + organic;
    }

    /**
     * 共享海湾拍岸冲滩波浪采样器（供白昼/星夜水彩浪花与夏夜蓝眼泪共用，保证水沫与荧光 100% 同频咬合）
     * - 近水平线码头处（y ≈ seaY）平滑归零，绝不生硬凸出或压住木桩
     * - 呈不对称真实冲滩节律（快涌慢退）与非周期手绘蕾丝浪舌起伏
     */
    sampleShoreSwash(y, t, tideShoreShift, phaseOffset = 0) {
      const seaY = this.sim.getSeaY();
      const persp = smoothstep(seaY + 2, seaY + 46, y);
      const depthFrac = clamp((y - seaY) / Math.max(1, this.h - seaY), 0, 1);

      const cycle = t * 1.42 - y * 0.0115 + phaseOffset;
      const surge = 0.5 + 0.5 * Math.sin(cycle + 0.36 * Math.sin(cycle));

      // 多重非谐波有机浪舌起伏（彻底告别机械重复波形）
      const scallop =
        Math.sin(y * 0.052 + t * 0.62 + phaseOffset) * 4.2 +
        Math.sin(y * 0.117 - t * 0.88 + phaseOffset * 1.7) * 2.3 +
        Math.cos(y * 0.193 + t * 0.45 + phaseOffset * 0.6) * 1.1;

      const reach =
        (lerp(-8.0, 7.8, surge) * (0.55 + 0.62 * depthFrac) +
          scallop * (0.45 + 0.65 * depthFrac)) *
        persp;

      const baseX = this.getShorelineX(y) + tideShoreShift * (0.38 + 0.62 * persp);
      const frontX = baseX + reach;
      // 蕾丝浪沫带宽度：涌浪波峰与浪舌尖饱满丰润，回退波谷纤细轻透，近码头处自然收尖归 0
      const laceNoise = 0.62 + 0.38 * Math.sin(y * 0.165 + t * 0.95 + phaseOffset * 2.1);
      const foamWidth =
        (1.4 + 4.2 * surge + Math.max(0, scallop) * 0.58) *
        laceNoise *
        persp *
        (0.62 + 0.52 * depthFrac);

      return {
        persp,
        depthFrac,
        surge,
        scallop,
        baseX,
        frontX,
        foamWidth,
      };
    }

    /** 辅助：绘制一条两端自然收尖的手绘有机水彩浪沫带（取代生硬等宽实线/虚线！） */
    traceTaperedFoamRibbon(ctx, outerPts, innerPts) {
      if (outerPts.length < 2) return;
      ctx.beginPath();
      Art.traceOrganicRidge(ctx, outerPts, true);
      const revInner = innerPts.slice().reverse();
      Art.traceOrganicRidge(ctx, revInner, false);
      ctx.closePath();
    }

    /** 草坡与干沙滩自然过渡中心线（位于水岸线右侧 ~85px 处，平滑斜接坡顶） */
    getGrassEdgeX(y) {
      const seaY = this.sim.getBaseSeaY();
      const t = clamp((y - (seaY - 40)) / (this.h - (seaY - 40)), 0, 1);
      const base = lerp(728, 668, Math.pow(t, 0.9));
      const undul = (fbm2D(6.3, t * 5.2 + 2.4, 2) - 0.5) * 26;
      return base + undul;
    }

    /** 次级前景起伏草丘 */
    getFrontKnollY(x) {
      const w = this.w;
      const h = this.h;
      const nx = clamp(x / w, 0, 1);
      const riseIn = clamp((x - 740) / 360, 0, 1);
      const smoothRise = riseIn * riseIn * (3 - 2 * riseIn);
      const swell1 = Math.exp(-Math.pow((nx - 0.30) / 0.12, 2)) * 76;
      const swell2 = Math.exp(-Math.pow((nx - 0.52) / 0.13, 2)) * 92;
      const swell3 = Math.exp(-Math.pow((nx - 0.72) / 0.12, 2)) * 116;
      const swell4 = Math.exp(-Math.pow((nx - 0.94) / 0.14, 2)) * 142;
      const ripple = (fbm2D(nx * 10.5 + 2.1, 1.4, 2) - 0.5) * 20;
      const base = lerp(h + 24, 884, smoothRise);
      return base - (swell1 + swell2 + swell3 + swell4) * smoothRise + ripple * smoothRise;
    }

    resize() {}

    /** 通用无缝分块烘焙器：保留 8px 实体邻域出血（单片总宽 <= 1416px < 2048 纹理上限），渲染时按整设备像素无缝裁剪，根治缩放/高分屏 1px 接缝白线与半透明叠边 */
    bakeTiledLayer(drawFn, bleed = 32) {
      const tileW = this.cacheTileWidth;
      const h = this.h;
      const count = Math.ceil(this.w / tileW);
      const pad = 8;
      const effBleed = Math.max(bleed, pad + 8);
      const tiles = [];

      const scratch = document.createElement('canvas');
      scratch.width = tileW + effBleed * 2;
      scratch.height = h;
      const sCtx = scratch.getContext('2d');

      for (let i = 0; i < count; i++) {
        const startX = i * tileW;
        const curW = Math.min(tileW, this.w - startX);
        const padL = i > 0 ? pad : 0;
        const padR = i < count - 1 ? pad : 0;
        const outW = curW + padL + padR;

        sCtx.setTransform(1, 0, 0, 1, 0, 0);
        sCtx.clearRect(0, 0, scratch.width, h);
        sCtx.save();
        sCtx.translate(effBleed - startX, 0);
        drawFn(sCtx);
        sCtx.restore();

        const tile = document.createElement('canvas');
        tile.width = outW;
        tile.height = h;
        const tCtx = tile.getContext('2d');
        tCtx.drawImage(scratch, effBleed - padL, 0, outW, h, 0, 0, outW, h);
        tiles.push({ canvas: tile, x: startX, w: curW, padL, padR });
      }
      scratch.width = 1;
      scratch.height = 1;
      return tiles;
    }

    drawTiledLayer(ctx, tiles) {
      if (!tiles || tiles.length === 0) return;
      const m = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null;
      const cw = ctx.canvas ? ctx.canvas.width : 0;
      const ch = ctx.canvas ? ctx.canvas.height : 0;

      // 主路径（纯缩放+平移）：将接缝对齐至严格一致的整数设备像素列，并借 8px 实体邻域出血屏蔽双三次重采样边缘渗白
      if (m && cw > 0 && ch > 0 && Math.abs(m.b) < 1e-6 && Math.abs(m.c) < 1e-6 && m.a > 0) {
        const lastIdx = tiles.length - 1;
        for (let i = 0; i <= lastIdx; i++) {
          const t = tiles[i];
          const devL = i === 0 ? 0 : Math.round(m.a * t.x + m.e);
          const devR = i === lastIdx ? cw : Math.round(m.a * (t.x + t.w) + m.e);
          const clipL = Math.max(0, devL);
          const clipR = Math.min(cw, devR);
          if (clipR <= clipL) continue;

          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.beginPath();
          ctx.rect(clipL, 0, clipR - clipL, ch);
          ctx.clip();
          ctx.setTransform(m);
          ctx.drawImage(t.canvas, t.x - t.padL, 0);
          ctx.restore();
        }
        return;
      }

      // 兜底路径（存在旋转变换或旧引擎无 getTransform）：借实体出血做 1px 搭接防露白
      for (let i = 0; i < tiles.length; i++) {
        const t = tiles[i];
        const ext = t.padR > 0 ? 1 : 0;
        ctx.drawImage(t.canvas, t.padL, 0, t.w + ext, t.canvas.height, t.x, 0, t.w + ext, t.canvas.height);
      }
    }

    bakeAllCaches() {
      this.farMountainCache = this.bakeMountainLayer({
        seed: 2.3,
        topY: 280,
        noiseFreq: 7.5,
        noiseAmp: 38,
        topColor: 'rgba(130, 166, 200, 0.72)',
        midColor: 'rgba(168, 198, 218, 0.62)',
        botColor: 'rgba(226, 238, 240, 0.34)',
        wetEdge: 'rgba(116, 150, 184, 0.22)',
        mistAlpha: 0.32,
        profile: (nx) => {
          if (nx < 0.06) return 745;
          const t = (nx - 0.06) / 0.94;
          return 722 - Math.sin(t * Math.PI * 0.95) * 185 - Math.sin(t * Math.PI * 3.2 + 0.4) * 56 - t * 265;
        },
      });

      this.midMountainCache = this.bakeMountainLayer({
        seed: 8.7,
        topY: 340,
        noiseFreq: 7.4,
        noiseAmp: 28,
        topColor: 'rgba(102, 152, 150, 0.80)',
        midColor: 'rgba(138, 184, 168, 0.74)',
        botColor: 'rgba(206, 226, 208, 0.44)',
        wetEdge: 'rgba(84, 132, 128, 0.24)',
        mistAlpha: 0.42,
        profile: (nx) => {
          if (nx < 0.10) return 755;
          const t = (nx - 0.10) / 0.90;
          return 738 - Math.sin(t * Math.PI * 1.05) * 135 - Math.cos(t * Math.PI * 3.8) * 34 - t * 240;
        },
      });

      this.bakeLayeredHills();
    }

    bakeMountainLayer(cfg) {
      const w = this.w;
      const h = this.h;

      const pts = [];
      const steps = 110;
      for (let i = 0; i <= steps; i++) {
        const nx = i / steps;
        const x = nx * w;
        const y = cfg.profile(nx) + (fbm2D(nx * cfg.noiseFreq + cfg.seed, cfg.seed * 0.7, 3) - 0.5) * cfg.noiseAmp;
        pts.push({ x, y });
      }

      return this.bakeTiledLayer((ctx) => {
        const grad = ctx.createLinearGradient(0, cfg.topY, 0, h * 0.84);
        grad.addColorStop(0, cfg.topColor);
        grad.addColorStop(0.62, cfg.midColor);
        grad.addColorStop(1, cfg.botColor);

        Art.drawWetWashPath(
          ctx,
          (c) => {
            c.moveTo(0, h + 20);
            Art.traceOrganicRidge(c, pts, false);
            c.lineTo(w, h + 20);
            c.closePath();
          },
          grad,
          cfg.wetEdge,
          1.5
        );

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0, h + 20);
        Art.traceOrganicRidge(ctx, pts, false);
        ctx.lineTo(w, h + 20);
        ctx.closePath();
        ctx.clip();

        for (let i = 4; i < pts.length - 4; i += 6) {
          const slope = pts[i + 3].y - pts[i - 3].y;
          if (Math.abs(slope) < 4) continue;
          const cx = pts[i].x;
          const cy = pts[i].y + 42;
          const rx = 110;
          const ry = 85;
          const sg = ctx.createRadialGradient(cx, cy, 8, cx, cy, rx);
          if (slope > 0) {
            sg.addColorStop(0, 'rgba(72, 102, 134, 0.16)');
            sg.addColorStop(1, 'rgba(72, 102, 134, 0)');
          } else {
            sg.addColorStop(0, 'rgba(248, 246, 232, 0.16)');
            sg.addColorStop(1, 'rgba(248, 246, 232, 0)');
          }
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        const mist = ctx.createLinearGradient(0, h * 0.54, 0, h * 0.78);
        mist.addColorStop(0, 'rgba(250, 248, 238, 0)');
        mist.addColorStop(0.52, `rgba(250, 248, 238, ${cfg.mistAlpha})`);
        mist.addColorStop(1, 'rgba(250, 248, 238, 0)');
        ctx.fillStyle = mist;
        ctx.fillRect(0, h * 0.54, w, h * 0.24);
      }, 12);
    }

    /**
     * 烘焙 2800×960 无缝海岸沙滩、羽化草沙过渡、完整入海溪谷河口、石砌海堤与乡间小径
     * 关键修复：山溪现在绘制在草坡裁剪区域【外部】，畅通无阻穿过沙滩并呈扇形融入海湾！
     */
    bakeLayeredHills() {
      const w = this.w;
      const h = this.h;
      const seaY = this.sim.getBaseSeaY();
      const lm = this.sim.config.landmarks;
      const hasFilter = Art.supportsCanvasFilter();

      // 预烘焙过渡用水彩笔触图章（全分块共享，仅生成一次）
      const sandDryDab = Art.createWatercolorDabStamp([239, 224, 186], 2.7, 0.12);
      const sandWetDab = Art.createWatercolorDabStamp([196, 171, 128], 6.1, 0.14);
      const oliveBlendDab = Art.createWatercolorDabStamp([168, 186, 110], 9.3, 0.14);
      const grassSunDab = Art.createWatercolorDabStamp([144, 192, 92], 12.7, 0.16);
      const grassMidDab = Art.createWatercolorDabStamp([98, 154, 88], 16.3, 0.18);
      const grassDeepDab = Art.createWatercolorDabStamp([68, 122, 82], 19.9, 0.16);
      const creekWaterDab = Art.createWatercolorDabStamp([86, 182, 198], 23.1, 0.10);

      // 预计算跨分块共享的岸线、坡脊与溪流几何
      const shorePts = [];
      for (let y = seaY - 2; y <= h + 24; y += 10) {
        shorePts.push({ x: this.getShorelineX(y), y });
      }
      const beachTopPts = [];
      for (let x = 626; x <= 900; x += 14) {
        beachTopPts.push({ x, y: this.sim.getGroundY(x) });
      }
      const mainPts = [];
      for (let x = 716; x <= w + 10; x += 12) {
        const cx = Math.min(w, x);
        const y = this.sim.getGroundY(cx) + (fbm2D(cx * 0.012, 2.3, 2) - 0.5) * 3.2;
        mainPts.push({ x: cx, y });
      }
      const grassEdgePts = [];
      for (let y = mainPts[0].y; y <= h + 24; y += 12) {
        grassEdgePts.push({ x: this.getGrassEdgeX(y), y });
      }
      const bridgeBaseY = this.sim.getGroundY(lm.bridgeX);
      const creekPts = [
        { x: lm.bridgeX + 26, y: this.sim.getGroundY(lm.bridgeX + 26) + 2 },
        { x: lm.bridgeX + 12, y: bridgeBaseY + 10 },
        { x: lm.bridgeX,      y: bridgeBaseY + 24 },
        { x: lm.bridgeX - 54, y: bridgeBaseY + 52 },
        { x: 830,             y: 774 },
        { x: 725,             y: 786 },
        { x: 648,             y: 798 },
        { x: 586,             y: 808 },
      ];
      this.creekPts = creekPts;
      this.estuaryMouth = { x: 598, y: 806 };
      this.creekWaterDab = creekWaterDab;
      this.beachTopPts = beachTopPts.filter((p) => p.x <= 716);
      this.mainPts = mainPts;

      this.hillCache = this.bakeTiledLayer((ctx) => {
      // ---- A) 有机湾弧沙滩（严格沿 getShorelineX 贴合浪线，左湿右干，含水彩沙粒笔触） ----
      ctx.save();
      ctx.beginPath();
      // 从海底微向左延展 28px 做水下浅沙渐变底，再顺着坡脊向右
      ctx.moveTo(shorePts[shorePts.length - 1].x - 28, h + 24);
      for (let i = shorePts.length - 1; i >= 0; i--) {
        ctx.lineTo(shorePts[i].x - 26, shorePts[i].y);
      }
      Art.traceOrganicRidge(ctx, beachTopPts, false);
      ctx.lineTo(920, h + 24);
      ctx.closePath();

      const sandGrad = ctx.createLinearGradient(565, seaY, 790, seaY + 40);
      sandGrad.addColorStop(0, 'rgba(138, 186, 176, 0.35)'); // 水下浸润浅沙
      sandGrad.addColorStop(0.24, '#cfb384');                // 浪打湿沙带
      sandGrad.addColorStop(0.56, '#e9d8b0');                // 暖奶油干沙滩
      sandGrad.addColorStop(1, '#dfd0a6');
      ctx.fillStyle = sandGrad;
      ctx.fill();

      // 在沙滩内部铺柔和的水彩沙色斑驳（告别单一塑料米黄）
      ctx.clip();
      for (let i = 0; i < 42; i++) {
        const py = lerp(seaY - 12, h, hash1(i * 11.7));
        const sx = this.getShorelineX(py);
        const px = sx + hash1(i * 7.3) * 145 - 8;
        const isWet = px < sx + 34;
        const sz = 28 + hash1(i * 15.1) * 34;
        ctx.globalAlpha = isWet ? 0.42 : 0.36;
        ctx.drawImage(isWet ? sandWetDab : sandDryDab, px - sz * 0.5, py - sz * 0.5, sz, sz * 0.72);
      }
      ctx.globalAlpha = 1.0;

      // 沿真实水岸线铺一道柔和的深色湿沙水痕带
      ctx.strokeStyle = 'rgba(156, 128, 86, 0.32)';
      ctx.lineWidth = 22;
      ctx.lineCap = 'round';
      ctx.beginPath();
      Art.traceOrganicRidge(ctx, shorePts, true);
      ctx.stroke();
      ctx.restore();

      // ---- B) 主体山谷草坡（有机草缘） ----
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(grassEdgePts[grassEdgePts.length - 1].x, h + 24);
      for (let i = grassEdgePts.length - 1; i >= 0; i--) {
        ctx.lineTo(grassEdgePts[i].x, grassEdgePts[i].y);
      }
      Art.traceOrganicRidge(ctx, mainPts, false);
      ctx.lineTo(w + 10, h + 24);
      ctx.closePath();
      ctx.clip();

      const meadowGrad = ctx.createLinearGradient(900, 440, 1750, h);
      meadowGrad.addColorStop(0, '#b9da78');
      meadowGrad.addColorStop(0.24, '#8ac062');
      meadowGrad.addColorStop(0.60, '#5a9458');
      meadowGrad.addColorStop(1, '#366650');
      ctx.fillStyle = meadowGrad;
      ctx.fillRect(630, 380, w - 610, h - 340);

      const bands = [
        { dy: 10,  width: 28, color: 'rgba(218, 236, 132, 0.34)' },
        { dy: 38,  width: 36, color: 'rgba(154, 198, 92, 0.24)' },
        { dy: 76,  width: 44, color: 'rgba(72, 128, 86, 0.20)' },
        { dy: 118, width: 52, color: 'rgba(54, 104, 82, 0.22)' },
        { dy: 168, width: 58, color: 'rgba(42, 82, 74, 0.24)' },
        { dy: 224, width: 64, color: 'rgba(34, 68, 64, 0.22)' },
      ];
      ctx.lineCap = 'round';
      for (let b = 0; b < bands.length; b++) {
        const bd = bands[b];
        ctx.strokeStyle = bd.color;
        ctx.lineWidth = bd.width;
        ctx.beginPath();
        for (let i = 0; i < mainPts.length; i++) {
          const p = mainPts[i];
          const wave = Math.sin(p.x * 0.0085 + b * 1.4) * 12;
          const py = p.y + bd.dy + wave;
          if (i === 0) ctx.moveTo(p.x, py);
          else ctx.lineTo(p.x, py);
        }
        ctx.stroke();
      }

      // 干笔顺坡水彩草纹（集中于草坡与林缘 x <= 3050）
      ctx.lineWidth = 1.3;
      for (let i = 0; i < 240; i++) {
        const gx = 720 + hash1(i * 19.1) * 2320;
        const topY = this.sim.getGroundY(gx);
        const gy = lerp(topY + 8, h - 18, hash1(i * 29.3));
        const isLight = gy - topY < 46 || hash1(i * 11.7) > 0.68;
        ctx.strokeStyle = isLight ? 'rgba(226, 240, 150, 0.25)' : 'rgba(44, 84, 58, 0.20)';
        const len = 11 + hash1(i * 5.9) * 20;
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.quadraticCurveTo(gx + len * 0.5, gy - 2.6, gx + len, gy + 1.4);
        ctx.stroke();
      }

      // ---- B2) 东扩高寒清透吉卜力水彩岩山（大面积顺势湿画叠染 + 干净青岚山脊光影 + 聚散自然岩群，零碎斑零泥污） ----
      // 1) 有机地质过渡脊线（草坡与青灰花岗岩自然斜向交汇，上坡岩体先显露，谷底绿草向东延伸）
      const getAlpineEdgeX = (y) => {
        const t = clamp((y - 420) / (h - 420), 0, 1);
        const diag = lerp(2760, 3190, Math.pow(t, 0.90));
        const wave = Math.sin(t * Math.PI * 1.9 + 0.4) * 56 + (fbm2D(3.8, t * 3.2 + 1.2, 2) - 0.5) * 68;
        return diag + wave;
      };

      const traceAlpineMask = (xShift) => {
        ctx.beginPath();
        ctx.moveTo(getAlpineEdgeX(h + 40) + xShift, h + 40);
        for (let y = h + 40; y >= 340; y -= 16) {
          ctx.lineTo(getAlpineEdgeX(y) + xShift, y);
        }
        ctx.lineTo(w + 40, 120);
        ctx.lineTo(w + 40, h + 40);
        ctx.closePath();
      };

      // 2) 清透湿画法草→岩大笔触层叠过渡（3 层渐进羽化水彩底染；不支持 ctx.filter 的旧版 iOS 自动走多遍柔边羽化）
      ctx.save();
      const sageBridgeGrad = ctx.createLinearGradient(2580, 420, 3260, h);
      sageBridgeGrad.addColorStop(0, 'rgba(132, 168, 134, 0.44)');
      sageBridgeGrad.addColorStop(0.55, 'rgba(104, 146, 132, 0.40)');
      sageBridgeGrad.addColorStop(1, 'rgba(72, 114, 118, 0.36)');

      const rockSoftGrad = ctx.createLinearGradient(2800, 220, 3960, h);
      rockSoftGrad.addColorStop(0, 'rgba(196, 208, 220, 0.68)');
      rockSoftGrad.addColorStop(0.48, 'rgba(150, 168, 188, 0.72)');
      rockSoftGrad.addColorStop(1, 'rgba(102, 122, 148, 0.78)');

      const alpineBodyGrad = ctx.createLinearGradient(3100, 190, 4120, h);
      alpineBodyGrad.addColorStop(0, '#cad6e2');
      alpineBodyGrad.addColorStop(0.32, '#a7b8cb');
      alpineBodyGrad.addColorStop(0.68, '#8397b2');
      alpineBodyGrad.addColorStop(1, '#617694');

      if (hasFilter) {
        ctx.filter = 'blur(26px)';
        traceAlpineMask(-115);
        ctx.fillStyle = sageBridgeGrad;
        ctx.fill();

        traceAlpineMask(-20);
        ctx.fillStyle = rockSoftGrad;
        ctx.fill();

        traceAlpineMask(78);
        ctx.fillStyle = alpineBodyGrad;
        ctx.fill();
      } else {
        const featherShifts = [-26, -12, 4, 20];
        const drawFeatheredMask = (baseShift, style) => {
          ctx.fillStyle = style;
          for (let fi = 0; fi < featherShifts.length; fi++) {
            ctx.globalAlpha = fi === featherShifts.length - 1 ? 0.52 : 0.24;
            traceAlpineMask(baseShift + featherShifts[fi]);
            ctx.fill();
          }
          ctx.globalAlpha = 1.0;
        };
        drawFeatheredMask(-115, sageBridgeGrad);
        drawFeatheredMask(-20, rockSoftGrad);
        drawFeatheredMask(78, alpineBodyGrad);
      }
      ctx.restore();

      // 3) 顺山势连绵起伏的柔边水彩层带笔触（移除硬裁剪，改用沿草岩过渡斜线的水平透明渐入 + 柔化滤镜，彻底消除下水潭下方深灰硬竖边！）
      ctx.save();
      if (hasFilter) ctx.filter = 'blur(11px)';
      else ctx.globalAlpha = 0.62;
      const rockBands = [
        { dy: 24,  width: 34, rgb: '232, 238, 242', a: 0.22 },
        { dy: 72,  width: 48, rgb: '192, 206, 220', a: 0.16 },
        { dy: 136, width: 62, rgb: '92, 112, 144',  a: 0.14 },
        { dy: 215, width: 76, rgb: '68, 88, 122',   a: 0.17 },
        { dy: 310, width: 88, rgb: '54, 72, 104',   a: 0.17 },
      ];
      ctx.lineCap = 'round';
      for (let b = 0; b < rockBands.length; b++) {
        const bd = rockBands[b];
        const refY = clamp(470 + bd.dy, 420, h);
        const fadeStartX = getAlpineEdgeX(refY) - 25;
        const fadeEndX = fadeStartX + 390;
        const bg = ctx.createLinearGradient(fadeStartX, 0, fadeEndX, 0);
        bg.addColorStop(0.0, `rgba(${bd.rgb}, 0)`);
        bg.addColorStop(0.42, `rgba(${bd.rgb}, ${(bd.a * 0.45).toFixed(3)})`);
        bg.addColorStop(1.0, `rgba(${bd.rgb}, ${bd.a.toFixed(3)})`);
        ctx.strokeStyle = bg;
        ctx.lineWidth = bd.width;
        ctx.beginPath();
        let started = false;
        for (let i = 0; i < mainPts.length; i++) {
          const p = mainPts[i];
          if (p.x < fadeStartX - 30) continue;
          const wave = Math.sin(p.x * 0.0068 + b * 1.6) * 18;
          const py = p.y + bd.dy + wave;
          if (!started) { ctx.moveTo(p.x, py); started = true; }
          else ctx.lineTo(p.x, py);
        }
        ctx.stroke();
      }
      ctx.restore();

      // 4) 统一干净的吉卜力山脊大块面光影（西坡清朗暖日光 × 东坡清透靛蓝背影，连续完整无零碎脏斑！）
      ctx.save();
      if (hasFilter) ctx.filter = 'blur(10px)';
      else ctx.globalAlpha = 0.68;

      // 4a) 主峰与东卫峰西侧向阳暖石坡面（洁净暖象牙石色向下自然融化消失）
      const sunlitSlopes = [
        {
          pts: [[3590, 428], [3760, 315], [3932, 192], [3946, 395], [3765, 535], [3575, 498]],
          g: [3740, 210, 3780, 540],
          c0: 'rgba(244, 240, 228, 0.46)', c1: 'rgba(224, 226, 224, 0.18)', c2: 'rgba(182, 196, 212, 0)'
        },
        {
          pts: [[4015, 224], [4115, 212], [4118, 415], [4025, 465]],
          g: [4065, 212, 4070, 465],
          c0: 'rgba(242, 238, 226, 0.42)', c1: 'rgba(218, 224, 226, 0.16)', c2: 'rgba(176, 190, 208, 0)'
        },
        {
          pts: [[2940, 476], [3120, 440], [3222, 436], [3165, 560], [2920, 580]],
          g: [3080, 436, 3070, 585],
          c0: 'rgba(232, 234, 222, 0.30)', c1: 'rgba(204, 214, 212, 0.12)', c2: 'rgba(168, 184, 196, 0)'
        },
      ];
      for (let s = 0; s < sunlitSlopes.length; s++) {
        const sl = sunlitSlopes[s];
        const fg = ctx.createLinearGradient(sl.g[0], sl.g[1], sl.g[2], sl.g[3]);
        fg.addColorStop(0, sl.c0);
        fg.addColorStop(0.58, sl.c1);
        fg.addColorStop(1, sl.c2);
        ctx.fillStyle = fg;
        ctx.beginPath();
        sl.pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
        ctx.closePath();
        ctx.fill();
      }

      // 4b) 主峰与东峰东侧背光靛蓝山崖（与雪冠蓝影同脉相连，立体干净）
      const shadowSlopes = [
        {
          pts: [[3932, 192], [4022, 226], [4062, 575], [3946, 515]],
          g: [3970, 200, 3990, 580],
          c0: 'rgba(68, 88, 126, 0.38)', c1: 'rgba(72, 92, 128, 0.16)', c2: 'rgba(72, 92, 128, 0)'
        },
        {
          pts: [[4115, 212], [4205, 248], [4205, 650], [4116, 550]],
          g: [4155, 212, 4160, 650],
          c0: 'rgba(64, 84, 122, 0.40)', c1: 'rgba(68, 88, 124, 0.16)', c2: 'rgba(68, 88, 124, 0)'
        },
      ];
      for (let s = 0; s < shadowSlopes.length; s++) {
        const sl = shadowSlopes[s];
        const fg = ctx.createLinearGradient(sl.g[0], sl.g[1], sl.g[2], sl.g[3]);
        fg.addColorStop(0, sl.c0);
        fg.addColorStop(0.62, sl.c1);
        fg.addColorStop(1, sl.c2);
        ctx.fillStyle = fg;
        ctx.beginPath();
        sl.pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
        ctx.closePath();
        ctx.fill();
      }

      // 4c) 柔和连贯的高山草甸缓坡晕染（自然贴合垭口西坡与气象小屋脚下，绝无圆团绿污）
      if (hasFilter) ctx.filter = 'blur(18px)';
      else ctx.globalAlpha = 0.56;
      const turfTongues = [
        {
          pts: [[2740, 500], [2950, 466], [3175, 444], [3125, 520], [2920, 595], [2720, 625]],
          g: [2940, 450, 2960, 625],
          c0: 'rgba(130, 174, 108, 0.42)', c1: 'rgba(98, 146, 104, 0.18)', c2: 'rgba(98, 146, 104, 0)'
        },
        {
          pts: [[3565, 434], [3645, 410], [3720, 428], [3690, 488], [3575, 484]],
          g: [3640, 410, 3640, 492],
          c0: 'rgba(134, 172, 114, 0.36)', c1: 'rgba(108, 148, 114, 0.12)', c2: 'rgba(108, 148, 114, 0)'
        },
      ];
      for (let tIdx = 0; tIdx < turfTongues.length; tIdx++) {
        const tf = turfTongues[tIdx];
        const tg = ctx.createLinearGradient(tf.g[0], tf.g[1], tf.g[2], tf.g[3]);
        tg.addColorStop(0, tf.c0);
        tg.addColorStop(0.62, tf.c1);
        tg.addColorStop(1, tf.c2);
        ctx.fillStyle = tg;
        ctx.beginPath();
        tf.pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // 5) 极克制的清秀山脊主棱线（仅在双峰高岩处点出 3 笔自然弯折岩脊，保持岩面通透呼吸感）
      ctx.save();
      ctx.strokeStyle = 'rgba(72, 86, 114, 0.22)';
      ctx.lineWidth = 1.15;
      ctx.lineCap = 'round';
      const ridgeCreases = [
        [[3932, 194], [3944, 290], [3952, 388]],
        [[3932, 194], [3862, 274], [3788, 344]],
        [[4115, 214], [4120, 315], [4118, 405]],
      ];
      for (let i = 0; i < ridgeCreases.length; i++) {
        const rc = ridgeCreases[i];
        ctx.beginPath();
        ctx.moveTo(rc[0][0], rc[0][1]);
        ctx.quadraticCurveTo(rc[1][0], rc[1][1], rc[2][0], rc[2][1]);
        ctx.stroke();
      }
      ctx.restore();

      // 6) 聚散有致、大小悬殊的自然岩群（仅在林缘、飞瀑折弯与雪峰碎石带成簇落石，留出大片清透呼吸感！）
      const alpineRockClusters = [
        // 簇 1：林缘北岸草坡低矮青苔母岩 + 伴生碎石（避开宽阔溪流主河道）
        { x: 2668, y: 618, rw: 21, rh: 8.8, tilt: -0.10, moss: 0.72, style: 'slab', seed: 11 },
        { x: 2696, y: 625, rw: 7.5, rh: 4.2, tilt: 0.16, moss: 0.45, style: 'pebble', seed: 19 },
        { x: 2648, y: 627, rw: 5.2, rh: 2.8, tilt: -0.05, moss: 0.0, style: 'pebble', seed: 23 },

        // 簇 2：下层绿潭南岸的湿润花岗岩块组（大中小依偎，托住叠瀑水潭南岸）
        { x: 2956, y: 678, rw: 24, rh: 10.5, tilt: -0.16, moss: 0.56, style: 'crag', seed: 37 },
        { x: 2926, y: 686, rw: 11.5, rh: 6.2, tilt: 0.12, moss: 0.35, style: 'slab', seed: 43 },
        { x: 2986, y: 685, rw: 6.2, rh: 3.2, tilt: -0.08, moss: 0.0, style: 'pebble', seed: 51 },

        // 簇 3：上层叠瀑南侧岩台陡棱冷灰石（紧贴叠瀑水雾下方）
        { x: 3172, y: 558, rw: 18, rh: 9.4, tilt: -0.20, moss: 0.22, style: 'crag', seed: 67 },
        { x: 3194, y: 566, rw: 8.5, rh: 4.6, tilt: 0.08, moss: 0.0, style: 'pebble', seed: 73 },

        // 簇 4：气象小屋右侧高山冰碛碎石坡（清冷淡青岩块 + 极小碎石，呼应雪山）
        { x: 3696, y: 472, rw: 22, rh: 9.8, tilt: -0.24, moss: 0.0, style: 'crag', seed: 89 },
        { x: 3726, y: 482, rw: 9.0, rh: 4.6, tilt: -0.12, moss: 0.0, style: 'slab', seed: 97 },
        { x: 3674, y: 481, rw: 5.5, rh: 3.0, tilt: 0.14, moss: 0.0, style: 'pebble', seed: 103 },
      ];

      ctx.save();
      for (let i = 0; i < alpineRockClusters.length; i++) {
        const rk = alpineRockClusters[i];
        const groundY = this.sim.getGroundY(rk.x);
        if (rk.y < groundY + 6) continue;
        const { x, y, rw, rh, tilt, moss, style, seed } = rk;

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(tilt);

        // 贴地冷青投影（柔和自然，不发黑）
        ctx.fillStyle = 'rgba(48, 66, 84, 0.20)';
        ctx.beginPath();
        ctx.ellipse(2.5, rh * 0.44, rw * 1.04, rh * 0.48, 0, 0, Math.PI * 2);
        ctx.fill();

        // 按风格生成形态各异的石块切面轮廓（扁长岩板 / 尖棱山岩 / 圆润伴生小石）
        let pts;
        if (style === 'slab') {
          pts = [
            [-rw, rh * 0.34],
            [-rw * 0.86, -rh * 0.48],
            [-rw * 0.22, -rh * 0.82],
            [rw * 0.54, -rh * 0.64],
            [rw * 0.98, rh * 0.24],
            [rw * 0.56, rh * 0.52],
            [-rw * 0.62, rh * 0.50],
          ];
        } else if (style === 'crag') {
          pts = [
            [-rw * 0.96, rh * 0.36],
            [-rw * 0.64, -rh * 0.62],
            [-rw * 0.06, -rh * 1.08],
            [rw * 0.44, -rh * 0.70],
            [rw * 0.94, rh * 0.18],
            [rw * 0.46, rh * 0.54],
            [-rw * 0.48, rh * 0.52],
          ];
        } else {
          pts = [
            [-rw, rh * 0.26],
            [-rw * 0.62, -rh * 0.72],
            [rw * 0.18, -rh * 0.86],
            [rw * 0.94, rh * 0.16],
            [rw * 0.42, rh * 0.56],
            [-rw * 0.54, rh * 0.52],
          ];
        }

        // 清透花岗岩主色（冷暖和谐，绝不泥黄）
        const rg = ctx.createLinearGradient(-rw, -rh, rw, rh);
        rg.addColorStop(0, '#e3e6e4');
        rg.addColorStop(0.52, '#bcc6d2');
        rg.addColorStop(1, '#8596ae');
        ctx.fillStyle = rg;
        ctx.beginPath();
        pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
        ctx.closePath();
        ctx.fill();

        // 右侧清透靛青背光棱面（形成干脆利落的吉卜力石块体积感）
        ctx.fillStyle = 'rgba(72, 92, 126, 0.24)';
        ctx.beginPath();
        ctx.moveTo(pts[2][0], pts[2][1]);
        ctx.lineTo(pts[3][0], pts[3][1]);
        ctx.lineTo(pts[4][0], pts[4][1]);
        if (pts.length > 5) ctx.lineTo(pts[5][0], pts[5][1]);
        ctx.lineTo(0, rh * 0.08);
        ctx.closePath();
        ctx.fill();

        // 仅低海拔个别大石边缘轻缀一抹非对称青苔（彻底去掉整齐划一的椭圆绿帽！）
        if (moss > 0.1 && rw > 10) {
          ctx.fillStyle = `rgba(110, 152, 94, ${(moss * 0.72).toFixed(2)})`;
          ctx.beginPath();
          ctx.moveTo(pts[1][0] * 0.82, pts[1][1] * 0.88);
          ctx.quadraticCurveTo(pts[2][0] * 0.6, pts[2][1] * 0.95, pts[2][0] + rw * 0.28, pts[2][1] + rh * 0.32);
          ctx.quadraticCurveTo(-rw * 0.18, -rh * 0.12, pts[1][0] * 0.82, pts[1][1] * 0.88);
          ctx.closePath();
          ctx.fill();
        }

        // 极细暖灰钢笔描边
        ctx.strokeStyle = 'rgba(66, 76, 94, 0.34)';
        ctx.lineWidth = rw > 12 ? 0.95 : 0.75;
        ctx.beginPath();
        pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
        ctx.closePath();
        ctx.stroke();

        // 低海拔主石脚下轻轻冒出几笔贴地野草（不画在孤立小碎石或高寒裸岩上）
        if (moss > 0.35 && rw >= 16) {
          ctx.strokeStyle = 'rgba(76, 118, 72, 0.56)';
          ctx.lineWidth = 1.15;
          ctx.lineCap = 'round';
          for (let b = 0; b < 3; b++) {
            const bx = -rw * 0.72 + b * 3.4 + (hash1(seed + b) - 0.5) * 2;
            const by = rh * 0.42;
            ctx.beginPath();
            ctx.moveTo(bx, by);
            ctx.quadraticCurveTo(bx - 1.5 + b, by - 4.5, bx - 2.5 + b * 2.2, by - 7.5 - (b % 2) * 2.5);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
      ctx.restore();

      ctx.restore(); // <--- 结束主草坡+高山裁剪！以下所有元素均跨越草沙边界，绝不被硬切！

      // ---- C) 水彩羽化草沙过渡带（多层黄绿/橄榄/干沙笔触图章交错晕染，彻底抹去草沙交界硬线！） ----
      ctx.save();
      for (let i = 0; i < 58; i++) {
        const py = lerp(mainPts[0].y + 4, h + 6, i / 57);
        const edgeX = this.getGrassEdgeX(py);
        const jitterX = (hash1(i * 13.3) - 0.5) * 34;
        const px = edgeX + jitterX;
        const sz = 24 + hash1(i * 7.9) * 32;

        // 靠近沙滩一侧用枯草橄榄与沙色交融，靠近草地一侧用向阳绿与深草绿伸出有机草舌
        let stamp;
        if (jitterX < -6) {
          stamp = i % 2 === 0 ? oliveBlendDab : sandDryDab;
        } else if (py < seaY + 75) {
          stamp = i % 3 === 0 ? oliveBlendDab : grassSunDab;
        } else {
          stamp = i % 2 === 0 ? grassMidDab : grassDeepDab;
        }
        ctx.globalAlpha = 0.52 + hash1(i * 19.1) * 0.34;
        ctx.drawImage(stamp, px - sz * 0.5, py - sz * 0.45, sz * 1.15, sz * 0.85);
      }
      ctx.globalAlpha = 1.0;

      // 过渡带零星细碎的海岸滨草短笔触（自然衔接沙滩与草岸）
      ctx.lineCap = 'round';
      for (let i = 0; i < 36; i++) {
        const py = lerp(mainPts[0].y + 14, h - 10, hash1(i * 23.7));
        // 避开溪流主河道
        if (py > 770 && py < 828) continue;
        const px = this.getGrassEdgeX(py) + (hash1(i * 17.1) - 0.5) * 36;
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(116, 152, 74, 0.55)' : 'rgba(72, 114, 68, 0.50)';
        ctx.lineWidth = 1.3;
        for (let b = -1; b <= 1; b++) {
          ctx.beginPath();
          ctx.moveTo(px + b * 2.5, py);
          ctx.quadraticCurveTo(px + b * 4.5, py - 5, px + b * 6, py - 8 - hash1(i + b) * 4);
          ctx.stroke();
        }
      }
      ctx.restore();

      // ---- D) 烘焙凹槽砂石河床与裸露鹅卵石（动态水位水体交由 sceneryRenderer 实时按 creekLevel 绘制！） ----
      ctx.save();
      this.applyUnifiedTerrainClip(ctx);

      // 1) 上游草坡段渐宽凹岸湿影
      const grassCreekPts = creekPts.slice(0, 6);
      this.drawTaperedChannel(ctx, grassCreekPts, [11, 18, 28, 32, 34, 30], 'rgba(48, 86, 62, 0.34)');

      // 2) 全程渐宽暖砂卵石河床（枯水时优雅显露！）
      this.drawTaperedChannel(ctx, creekPts, [8, 14, 21, 24, 25, 25, 28, 36], 'rgba(188, 166, 126, 0.84)');

      // 3) 河床底部圆润小卵石（水位下降时逐渐露出水面，成为最直观的旱涝视觉指示）
      const bedPebbles = [
        [934, 756, 4.2, 2.3], [898, 764, 3.8, 2.2], [860, 770, 4.6, 2.5],
        [814, 776, 3.6, 2.1], [776, 780, 4.4, 2.4], [742, 785, 3.8, 2.2],
        [696, 792, 4.2, 2.3], [662, 797, 3.5, 2.0],
        [720, 770, 5.5, 3.2], [706, 774, 4.2, 2.5], [716, 800, 6.0, 3.4],
        [684, 806, 4.8, 2.8], [666, 782, 4.5, 2.4],
      ];
      for (let i = 0; i < bedPebbles.length; i++) {
        const [px, py, rx, ry] = bedPebbles[i];
        ctx.fillStyle = i % 2 === 0 ? 'rgba(154, 144, 128, 0.80)' : 'rgba(196, 186, 166, 0.78)';
        ctx.beginPath();
        ctx.ellipse(px, py, rx, ry, 0.15, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4) 沙滩入海口的喇叭形湿沙冲刷滩涂（单位圆等比椭圆渐变，四面羽化归零无硬边）
      const mouthX = 606;
      const mouthY = 806;
      ctx.save();
      ctx.translate(mouthX, mouthY);
      ctx.rotate(-0.14);
      ctx.scale(62, 28);
      const deltaSandGrad = ctx.createRadialGradient(0.1, -0.05, 0.08, 0, 0, 1);
      deltaSandGrad.addColorStop(0, 'rgba(164, 140, 102, 0.48)');
      deltaSandGrad.addColorStop(0.55, 'rgba(182, 162, 124, 0.22)');
      deltaSandGrad.addColorStop(1, 'rgba(182, 162, 124, 0)');
      ctx.fillStyle = deltaSandGrad;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.restore();

      // ---- E) 乡间小径（直接采样 sim.getPathY 单一数据源，与村民脚步像素级重合、零瞬移！） ----
      const bLeftX = lm.bridgeX - 38;
      const bRightX = lm.bridgeX + 38;
      const traceRoadSpan = (xStart, xEnd, yBias = 2.5) => {
        ctx.beginPath();
        for (let x = xStart; x <= xEnd; x += 6) {
          const cx = Math.min(xEnd, x);
          const cy = this.sim.getPathY(cx) + yBias;
          if (x === xStart) ctx.moveTo(cx, cy);
          else ctx.lineTo(cx, cy);
        }
        ctx.lineTo(xEnd, this.sim.getPathY(xEnd) + yBias);
      };
      const traceLeftRoad = () => traceRoadSpan(716, bLeftX, 2.5);
      const traceRightRoad = () => traceRoadSpan(bRightX, 2040, 2.0);

      const paintRoadStroke = (traceFn) => {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(68, 102, 56, 0.28)';
        ctx.lineWidth = 24;
        traceFn();
        ctx.stroke();

        ctx.strokeStyle = PALETTE.pathWarm;
        ctx.lineWidth = 15.5;
        traceFn();
        ctx.stroke();

        ctx.strokeStyle = PALETTE.pathLight;
        ctx.lineWidth = 7.2;
        traceFn();
        ctx.stroke();
        ctx.restore();
      };
      paintRoadStroke(traceLeftRoad);
      paintRoadStroke(traceRightRoad);

      // ---- G) 水彩海湾礁石（避开入海口河道与码头路径，错落点缀在岸边） ----
      this.drawCoastalSeawall(ctx, seaY);

      // ---- H) 主草坡脊线极淡暖墨笔触 ----
      ctx.save();
      ctx.strokeStyle = 'rgba(72, 88, 52, 0.32)';
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      Art.traceOrganicRidge(ctx, mainPts, true);
      ctx.stroke();
      ctx.restore();
      }, 72);

      // ---- F) 独立烘焙次级前景起伏草丘（带柔和草叶剪影与水彩羽化脊线，在溪流与中景之后绘制，杜绝硬切缝与截断穿模！） ----
      this.bakeFrontKnoll(grassSunDab, grassMidDab, grassDeepDab);
    }

    /** 独立烘焙次级前景草丘（柔和自然草叶脊线 + 水彩叠染 + 东侧溪口芦苇草丛遮挡，彻底告别纸片硬边！） */
    bakeFrontKnoll(grassSunDab, grassMidDab, grassDeepDab) {
      const w = this.w;
      const h = this.h;
      const hasFilter = Art.supportsCanvasFilter();

      const knollPts = [];
      for (let x = 720; x <= w + 12; x += 14) {
        const cx = Math.min(w, x);
        knollPts.push({ x: cx, y: this.getFrontKnollY(cx) });
      }
      this.knollPts = knollPts;

      this.frontKnollCache = this.bakeTiledLayer((ctx) => {
      // 1) 柔和坡背深绿大气投影（柔化前景丘与中景坡面明暗过渡）
      ctx.save();
      if (hasFilter) {
        ctx.filter = 'blur(8px)';
        ctx.strokeStyle = 'rgba(32, 66, 54, 0.34)';
        ctx.lineWidth = 18;
        ctx.beginPath();
        Art.traceOrganicRidge(ctx, knollPts, true);
        ctx.stroke();
      } else {
        ctx.lineCap = 'round';
        const shadowPasses = [[30, 0.11], [22, 0.14], [14, 0.16]];
        for (let sp = 0; sp < shadowPasses.length; sp++) {
          ctx.strokeStyle = `rgba(32, 66, 54, ${shadowPasses[sp][1]})`;
          ctx.lineWidth = shadowPasses[sp][0];
          ctx.beginPath();
          Art.traceOrganicRidge(ctx, knollPts, true);
          ctx.stroke();
        }
      }
      ctx.restore();

      // 2) 前景草丘主体（温润协调的草坡水彩渐变，去掉刺眼的硬亮绿 2px 矢量边线！）
      const knollGrad = ctx.createLinearGradient(0, 745, 0, h);
      knollGrad.addColorStop(0, '#6ba656');
      knollGrad.addColorStop(0.38, '#4a8552');
      knollGrad.addColorStop(1, '#295747');

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(720, h + 40);
      Art.traceOrganicRidge(ctx, knollPts, false);
      ctx.lineTo(w + 10, h + 40);
      ctx.closePath();
      ctx.fillStyle = knollGrad;
      ctx.fill();

      // 3) 内部水彩笔触纹理 + 东段松岚冷翠叠染
      ctx.clip();
      for (let i = 0; i < 64; i++) {
        const px = 760 + hash1(i * 19.7) * (w - 780);
        const ky = this.getFrontKnollY(px);
        const py = ky + 10 + hash1(i * 11.3) * Math.max(24, h - ky - 8);
        const sz = 42 + hash1(i * 7.1) * 58;
        const st = py < ky + 45 ? grassSunDab : i % 2 === 0 ? grassMidDab : grassDeepDab;
        ctx.globalAlpha = 0.24 + hash1(i * 5.9) * 0.16;
        ctx.drawImage(st, px - sz * 0.5, py - sz * 0.42, sz * 1.25, sz * 0.78);
      }
      ctx.globalAlpha = 1.0;

      // 沿脊线下方铺一条柔和的顺坡日光水彩笔触带（无硬边）
      ctx.save();
      const shiftedKnollPts = knollPts.map((p) => ({ x: p.x, y: p.y + 8 }));
      if (hasFilter) {
        ctx.filter = 'blur(9px)';
        ctx.strokeStyle = 'rgba(154, 198, 96, 0.34)';
        ctx.lineWidth = 22;
        ctx.beginPath();
        Art.traceOrganicRidge(ctx, shiftedKnollPts, true);
        ctx.stroke();
      } else {
        ctx.lineCap = 'round';
        const rimPasses = [[34, 0.10], [24, 0.13], [15, 0.15]];
        for (let rp = 0; rp < rimPasses.length; rp++) {
          ctx.strokeStyle = `rgba(154, 198, 96, ${rimPasses[rp][1]})`;
          ctx.lineWidth = rimPasses[rp][0];
          ctx.beginPath();
          Art.traceOrganicRidge(ctx, shiftedKnollPts, true);
          ctx.stroke();
        }
      }
      ctx.restore();

      const eastKnollWash = ctx.createLinearGradient(2640, 0, 3950, 0);
      eastKnollWash.addColorStop(0, 'rgba(62, 104, 98, 0)');
      eastKnollWash.addColorStop(0.55, 'rgba(68, 108, 106, 0.40)');
      eastKnollWash.addColorStop(1, 'rgba(66, 98, 112, 0.58)');
      ctx.fillStyle = eastKnollWash;
      ctx.fillRect(2640, 680, w - 2630, h - 660);
      ctx.restore();

      // 4) 沿前景草丘整条脊线种植聚散自然的细碎手绘草叶剪影（彻底打散生硬平滑直线！）
      ctx.save();
      ctx.lineCap = 'round';
      for (let x = 768; x < w - 16; x += 11) {
        const seed = x * 0.37;
        const n = hash1(seed * 7.3);
        // 聚散留白：约 68% 处冒出小簇草尖，东侧溪口交汇处(2640..2785)加茂成自然水畔草丛！
        const nearStream = x >= 2635 && x <= 2785;
        if (!nearStream && n < 0.30) continue;

        const ky = this.getFrontKnollY(x);
        const isEast = x > 2820;
        const blades = nearStream ? 4 + (x % 3) : 2 + (x % 3);

        // 先垫一笔极轻柔的小水彩草晕，让草脊过渡浑然天成
        if (n > 0.52 || nearStream) {
          const sz = nearStream ? 22 : 15 + hash1(seed + 4.1) * 10;
          ctx.globalAlpha = nearStream ? 0.42 : 0.26;
          ctx.drawImage(isEast ? grassMidDab : grassSunDab, x - sz * 0.5, ky - sz * 0.32, sz * 1.1, sz * 0.65);
          ctx.globalAlpha = 1.0;
        }

        for (let b = 0; b < blades; b++) {
          const bx = x + (b - blades * 0.5) * 3.2 + (hash1(seed + b * 3.1) - 0.5) * 2.5;
          const by = ky + 2.5;
          const hBlade = nearStream
            ? 8.5 + hash1(seed + b * 9.7) * 11.5
            : 4.5 + hash1(seed + b * 9.7) * 7.2;
          const lean = (hash1(seed + b * 13.3) - 0.5) * (nearStream ? 9.5 : 6.2);
          ctx.strokeStyle = isEast
            ? (b % 2 === 0 ? 'rgba(92, 138, 92, 0.78)' : 'rgba(64, 108, 86, 0.72)')
            : (b % 2 === 0 ? 'rgba(116, 168, 84, 0.84)' : 'rgba(78, 132, 74, 0.78)');
          ctx.lineWidth = nearStream ? 1.55 : 1.25;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.quadraticCurveTo(bx + lean * 0.45, by - hBlade * 0.55, bx + lean, by - hBlade);
          ctx.stroke();
        }
      }
      ctx.restore();
      }, 32);
    }

    /** 渲染独立次级前景草丘（含干暖/霜雪联动色，自动温柔遮住东侧叠瀑下游入丘段） */
    renderFrontKnoll(ctx) {
      this.drawTiledLayer(ctx, this.frontKnollCache);

      const sw = this.sim.getSeasonWeights();
      const snowCov = clamp(this.sim.groundSnow, 0, 1);
      if (this.knollPts && this.knollPts.length > 1) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(720, this.h + 40);
        Art.traceOrganicRidge(ctx, this.knollPts, false);
        ctx.lineTo(this.w + 10, this.h + 40);
        ctx.closePath();
        ctx.clip();

        if (sw.spring > 0.04 && snowCov < 0.85) {
          ctx.fillStyle = `rgba(188, 228, 102, ${(sw.spring * (1 - snowCov) * 0.24).toFixed(3)})`;
          ctx.fillRect(0, 600, this.w, this.h - 560);
        }
        if (sw.summer > 0.04 && snowCov < 0.85) {
          ctx.fillStyle = `rgba(34, 128, 66, ${(sw.summer * (1 - snowCov) * 0.24).toFixed(3)})`;
          ctx.fillRect(0, 600, this.w, this.h - 560);
        }
        if (sw.autumn > 0.04 && snowCov < 0.85) {
          ctx.fillStyle = `rgba(208, 134, 46, ${(sw.autumn * (1 - snowCov) * 0.44).toFixed(3)})`;
          ctx.fillRect(0, 600, this.w, this.h - 560);
        }
        if (snowCov > 0.02) {
          const kSnow = ctx.createLinearGradient(0, 710, 0, this.h);
          kSnow.addColorStop(0, `rgba(246, 251, 255, ${(snowCov * 0.86).toFixed(3)})`);
          kSnow.addColorStop(0.55, `rgba(210, 228, 244, ${(snowCov * 0.82).toFixed(3)})`);
          kSnow.addColorStop(1, `rgba(162, 190, 220, ${(snowCov * 0.80).toFixed(3)})`);
          ctx.fillStyle = kSnow;
          ctx.fillRect(0, 600, this.w, this.h - 560);
        }
        ctx.restore();
      }
    }

    /** 统一地形外轮廓剪裁：左通大海、上严锁沙滩与草坡脊线，确保动态山溪上游 100% 不穿模 */
    applyUnifiedTerrainClip(ctx) {
      const seaY = this.sim.getBaseSeaY();
      ctx.beginPath();
      ctx.moveTo(0, this.h + 40);
      ctx.lineTo(0, seaY - 2);
      ctx.lineTo(626, seaY - 2);
      if (this.beachTopPts && this.beachTopPts.length > 1) {
        Art.traceOrganicRidge(ctx, this.beachTopPts, false);
      }
      if (this.mainPts && this.mainPts.length > 1) {
        Art.traceOrganicRidge(ctx, this.mainPts, false);
      }
      ctx.lineTo(this.w + 10, this.h + 40);
      ctx.closePath();
      ctx.clip();
    }

    /** 沿中心点列绘制透视渐宽多边形通道（供静态河床与动态涨落溪水共用） */
    drawTaperedChannel(ctx, pts, widths, fillStyle) {
      const leftSide = [];
      const rightSide = [];
      for (let i = 0; i < pts.length; i++) {
        const prev = pts[Math.max(0, i - 1)];
        const next = pts[Math.min(pts.length - 1, i + 1)];
        const dx = next.x - prev.x;
        const dy = next.y - prev.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const hw = widths[i] * 0.5;
        leftSide.push({ x: pts[i].x + nx * hw, y: pts[i].y + ny * hw });
        rightSide.push({ x: pts[i].x - nx * hw, y: pts[i].y - ny * hw });
      }
      ctx.fillStyle = fillStyle;
      ctx.beginPath();
      Art.traceOrganicRidge(ctx, leftSide, true);
      const revRight = rightSide.slice().reverse();
      Art.traceOrganicRidge(ctx, revRight, false);
      ctx.closePath();
      ctx.fill();
    }

    /** 清透手绘切面水彩礁石（明暗分面干净利落 + 暖棕细墨线 + 清新青苔帽，彻底告别脏灰晕团） */
    drawCoastalSeawall(ctx, seaY) {
      const rocks = [
        // 避开码头通往村落的小径（roadY ≈ 705..715），错落点缀在路前草坡与海湾礁岸
        { x: 772, y: seaY + 7, rx: 22, ry: 11, moss: true, seed: 1 },
        { x: 828, y: seaY + 5, rx: 18, ry: 9.5, moss: true, seed: 2 },
        { x: 698, y: seaY + 25, rx: 18, ry: 9.5, moss: true, seed: 3 },
        { x: 646, y: seaY + 114, rx: 22, ry: 11, moss: true, seed: 4 },
        { x: 668, y: seaY + 158, rx: 25, ry: 12.5, moss: true, seed: 5 },
      ];

      ctx.save();
      for (let i = 0; i < rocks.length; i++) {
        const rk = rocks[i];
        const { x, y, rx, ry } = rk;
        // 地面柔影
        ctx.fillStyle = 'rgba(54, 78, 72, 0.22)';
        ctx.beginPath();
        ctx.ellipse(x + 2, y + ry * 0.42, rx * 1.02, ry * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();

        // 切面多边形岩体轮廓
        const pts = [
          [x - rx, y + ry * 0.25],
          [x - rx * 0.82, y - ry * 0.58],
          [x - rx * 0.16, y - ry * 0.96],
          [x + rx * 0.58, y - ry * 0.68],
          [x + rx * 0.98, y + ry * 0.18],
          [x + rx * 0.52, y + ry * 0.65],
          [x - rx * 0.48, y + ry * 0.62],
        ];
        const g = ctx.createLinearGradient(x - rx, y - ry, x + rx, y + ry);
        g.addColorStop(0, '#e3dac8');
        g.addColorStop(0.55, '#beb5a4');
        g.addColorStop(1, '#8c8a92');
        ctx.fillStyle = g;
        ctx.beginPath();
        pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
        ctx.closePath();
        ctx.fill();

        // 右下冷紫背光切面
        ctx.fillStyle = 'rgba(92, 98, 120, 0.22)';
        ctx.beginPath();
        ctx.moveTo(x - rx * 0.08, y - ry * 0.22);
        ctx.lineTo(x + rx * 0.58, y - ry * 0.68);
        ctx.lineTo(x + rx * 0.98, y + ry * 0.18);
        ctx.lineTo(x + rx * 0.52, y + ry * 0.65);
        ctx.closePath();
        ctx.fill();

        // 清新青苔小顶
        if (rk.moss) {
          ctx.fillStyle = 'rgba(124, 172, 84, 0.78)';
          ctx.beginPath();
          ctx.moveTo(x - rx * 0.62, y - ry * 0.52);
          ctx.quadraticCurveTo(x - rx * 0.10, y - ry * 1.05, x + rx * 0.44, y - ry * 0.64);
          ctx.quadraticCurveTo(x - rx * 0.05, y - ry * 0.36, x - rx * 0.62, y - ry * 0.52);
          ctx.closePath();
          ctx.fill();
        }

        // 细暖棕描边
        ctx.strokeStyle = 'rgba(78, 62, 48, 0.44)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
        ctx.closePath();
        ctx.stroke();
      }
      ctx.restore();
    }

    // ==================== 分层视差渲染接口 ====================

    renderSkyScreen(ctx, viewW, viewH) {
      const t = this.sim.temperature;
      const storm = clamp(this.sim.rainAudioLevel * 0.52, 0, 0.48);
      const df = this.sim.duskFactor;
      const nf = this.sim.nightFactor;

      // v1.8.0 四季鲜明白昼天空基色（春清粉青 / 夏浓蔚蓝 / 秋暖金珀 / 冬清冽雪青）
      const sw = this.sim.getSeasonWeights();
      let topR = sw.spring * 78  + sw.summer * 48  + sw.autumn * 96  + sw.winter * 98;
      let topG = sw.spring * 150 + sw.summer * 136 + sw.autumn * 132 + sw.winter * 128;
      let topB = sw.spring * 204 + sw.summer * 224 + sw.autumn * 182 + sw.winter * 168;

      let midR = sw.spring * 154 + sw.summer * 114 + sw.autumn * 176 + sw.winter * 168;
      let midG = sw.spring * 208 + sw.summer * 198 + sw.autumn * 182 + sw.winter * 192;
      let midB = sw.spring * 226 + sw.summer * 238 + sw.autumn * 198 + sw.winter * 214;

      let botR = sw.spring * 246 + sw.summer * 228 + sw.autumn * 255 + sw.winter * 232;
      let botG = sw.spring * 244 + sw.summer * 248 + sw.autumn * 228 + sw.winter * 240;
      let botB = sw.spring * 232 + sw.summer * 238 + sw.autumn * 192 + sw.winter * 248;

      // 叠入冷暖温差与暴风雨压暗
      topR = lerp(topR, 72, storm);  topG = lerp(topG, 94, storm);  topB = lerp(topB, 124, storm);
      midR = lerp(midR, 124, storm); midG = lerp(midG, 146, storm); midB = lerp(midB, 168, storm);
      botR = lerp(botR, 186, storm); botG = lerp(botG, 198, storm); botB = lerp(botB, 208, storm);

      // v1.9.1 叠入宫崎骏晨昏双态天幕（破晓：清透浅青紫→玫瑰粉霞→蜜桃金；落日：深靛紫→绯红珊瑚→暖琥珀金）
      if (df > 0.01) {
        const dawn = this.sim.dawnFactor || 0;
        const sunset = this.sim.sunsetFactor !== undefined ? this.sim.sunsetFactor : df;
        const dawnMix = clamp(dawn / Math.max(0.01, dawn + sunset), 0, 1);

        topR = lerp(topR, lerp(82,  92,  dawnMix), df * 0.88);
        topG = lerp(topG, lerp(74,  112, dawnMix), df * 0.88);
        topB = lerp(topB, lerp(134, 174, dawnMix), df * 0.88);

        midR = lerp(midR, lerp(228, 240, dawnMix), df * 0.90);
        midG = lerp(midG, lerp(132, 168, dawnMix), df * 0.90);
        midB = lerp(midB, lerp(118, 174, dawnMix), df * 0.90);

        botR = lerp(botR, lerp(255, 255, dawnMix), df * 0.94);
        botG = lerp(botG, lerp(198, 214, dawnMix), df * 0.94);
        botB = lerp(botB, lerp(128, 168, dawnMix), df * 0.94);
      }

      // 叠入静谧靛蓝星夜（深海蓝天顶 -> 靛紫天腰 -> 雾青地平线）
      if (nf > 0.01) {
        topR = lerp(topR, 18, nf);
        topG = lerp(topG, 28, nf);
        topB = lerp(topB, 64, nf);

        midR = lerp(midR, 34, nf);
        midG = lerp(midG, 52, nf);
        midB = lerp(midB, 98, nf);

        botR = lerp(botR, 58, nf);
        botG = lerp(botG, 78, nf);
        botB = lerp(botB, 124, nf);
      }

      const grad = ctx.createLinearGradient(0, 0, 0, viewH * 0.86);
      grad.addColorStop(0, `rgb(${topR | 0}, ${topG | 0}, ${topB | 0})`);
      grad.addColorStop(0.46, `rgb(${midR | 0}, ${midG | 0}, ${midB | 0})`);
      grad.addColorStop(1, `rgb(${botR | 0}, ${botG | 0}, ${botB | 0})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, viewW, viewH);
    }

    renderCirrus(ctx) {
      const storm = clamp(this.sim.rainAudioLevel * 0.52, 0, 0.48);
      const nf = this.sim.nightFactor;
      const df = this.sim.duskFactor;
      ctx.save();
      ctx.lineCap = 'round';

      // 轻盈优雅的高空卷云丝带弧线（增添天空空气透视与微风流向感）
      for (let i = 0; i < this.cirrusSeeds.length; i++) {
        const cs = this.cirrusSeeds[i];
        const cx = ((cs.x + this.sim.time * cs.speed) % (this.w + 360)) - 180;
        const cy = cs.y;
        const span = 125 * cs.sx;
        const arch = (i % 2 === 0 ? -1 : 1) * (14 + cs.sy * 36);
        const a = cs.alpha * 0.78 * (1 - storm * 0.6) * (1 - nf * 0.45);
        if (a < 0.015) continue;

        const rgb = nf > 0.45
          ? '196, 218, 248'
          : df > 0.35
            ? '255, 224, 178'
            : '255, 253, 246';

        for (let s = 0; s < 2; s++) {
          const oy = s * 6.5;
          const x0 = cx - span * (0.5 - s * 0.08);
          const x1 = cx + span * (0.5 + s * 0.06);
          const g = ctx.createLinearGradient(x0, cy + oy, x1, cy + oy + arch * 0.25);
          g.addColorStop(0.0, `rgba(${rgb}, 0)`);
          g.addColorStop(0.32, `rgba(${rgb}, ${(a * (s === 0 ? 0.95 : 0.62)).toFixed(3)})`);
          g.addColorStop(0.72, `rgba(${rgb}, ${(a * (s === 0 ? 0.78 : 0.45)).toFixed(3)})`);
          g.addColorStop(1.0, `rgba(${rgb}, 0)`);

          ctx.strokeStyle = g;
          ctx.lineWidth = s === 0 ? 3.2 : 1.8;
          ctx.beginPath();
          ctx.moveTo(x0, cy + oy);
          ctx.quadraticCurveTo(cx, cy + oy + arch, x1, cy + oy + arch * 0.25);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    renderFarMountains(ctx) {
      this.drawTiledLayer(ctx, this.farMountainCache);
    }

    renderMidMountains(ctx) {
      this.drawTiledLayer(ctx, this.midMountainCache);
      const sw = this.sim.getSeasonWeights();
      const nf = this.sim.nightFactor;
      if (nf > 0.75) return;
      const vis = 1 - nf * 0.7;
      // 仅在秋/冬给中景丘岭叠一层上下羽化过渡的暖琥珀/霜蓝空气透视（杜绝手机超宽屏天空横向硬边色带）
      if (sw.autumn > 0.08) {
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        const peak = sw.autumn * 0.13 * vis;
        const g = ctx.createLinearGradient(0, 290, 0, 760);
        g.addColorStop(0, 'rgba(214, 152, 92, 0)');
        g.addColorStop(0.32, `rgba(214, 152, 92, ${peak.toFixed(3)})`);
        g.addColorStop(0.70, `rgba(214, 152, 92, ${(peak * 0.48).toFixed(3)})`);
        g.addColorStop(1, 'rgba(214, 152, 92, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 290, this.w, 470);
        ctx.restore();
      }
      if (sw.winter > 0.08) {
        ctx.save();
        const peak = sw.winter * 0.21 * vis;
        const g = ctx.createLinearGradient(0, 270, 0, 760);
        g.addColorStop(0, 'rgba(224, 238, 252, 0)');
        g.addColorStop(0.32, `rgba(224, 238, 252, ${peak.toFixed(3)})`);
        g.addColorStop(0.70, `rgba(224, 238, 252, ${(peak * 0.48).toFixed(3)})`);
        g.addColorStop(1, 'rgba(224, 238, 252, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 270, this.w, 490);
        ctx.restore();
      }
    }

    renderSun(ctx) {
      const s = this.sim.sun;
      const vis = 1 - smoothstep(0.35, 0.85, this.sim.nightFactor);
      if (vis < 0.02 || s.y > 760) return;

      const t = this.sim.time;
      const df = this.sim.duskFactor;
      ctx.save();
      ctx.globalAlpha = vis;

      const glowR = s.r * (s.grabbed ? 5.8 : 4.8) * (1 + df * 0.25);
      const grad = ctx.createRadialGradient(s.x, s.y, s.r * 0.2, s.x, s.y, glowR);
      grad.addColorStop(0, df > 0.3 ? 'rgba(255, 224, 168, 0.96)' : 'rgba(255, 250, 222, 0.94)');
      grad.addColorStop(0.26, df > 0.3 ? 'rgba(255, 146, 94, 0.52)' : 'rgba(255, 226, 152, 0.44)');
      grad.addColorStop(0.58, df > 0.3 ? 'rgba(246, 114, 96, 0.18)' : 'rgba(255, 212, 138, 0.14)');
      grad.addColorStop(1, 'rgba(255, 164, 110, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(s.x, s.y, glowR, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(s.x, s.y);
      ctx.rotate(t * 0.06);
      ctx.strokeStyle = df > 0.3 ? 'rgba(255, 208, 148, 0.32)' : 'rgba(255, 246, 206, 0.28)';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        const r0 = s.r * 1.15;
        const r1 = s.r * (i % 2 === 0 ? 1.65 : 1.38);
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
        ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
        ctx.stroke();
      }

      const core = ctx.createRadialGradient(-s.r * 0.18, -s.r * 0.18, 2, 0, 0, s.r);
      core.addColorStop(0, df > 0.3 ? '#fff6d8' : '#fffef6');
      core.addColorStop(0.72, df > 0.3 ? '#ffb86e' : '#fff3c6');
      core.addColorStop(1, df > 0.3 ? '#eb744c' : '#f7d688');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, 0, s.r * (s.grabbed ? 1.08 : 1.0), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    /** v1.7.1 清透水彩日晕与微光幻日（太阳靠近薄云或在清凉高空薄卷云下柔和浮现） */
    renderSolarHalo(ctx, dt = 1 / 60) {
      const sim = this.sim;
      const s = sim.sun;
      const dayVis = 1 - smoothstep(0.14, 0.50, sim.nightFactor);
      const sunAlt = 1 - smoothstep(420, 560, s.y);
      const stormClear = 1 - smoothstep(0.42, 0.78, sim.rainAudioLevel);

      let cloudVeil = 0;
      if (dayVis > 0.02 && sunAlt > 0.02) {
        for (let i = 0; i < sim.clouds.length; i++) {
          const c = sim.clouds[i];
          const reach = s.r + c.radius * 2.75 * (c.aspectX || 1);
          const d = Math.hypot(c.x - s.x, c.y - s.y);
          if (d >= reach) continue;
          const prox = 1 - smoothstep(reach * 0.14, reach, d);
          // 轻薄至中等水汽云最易折射晶莹冰晶日晕，浓黑雷暴云则略收暗
          const thinness = 1 - smoothstep(0.88, 1.38, c.moisture) * 0.55;
          cloudVeil = Math.max(cloudVeil, prox * thinness);
        }
      }
      // 清凉晴空下的极淡冰晶卷云底晕 + 薄云掠近时的饱满 22° 水彩日晕
      const coolCirrus = smoothstep(0.60, 0.28, sim.temperature) * 0.42;
      const target = clamp(Math.max(cloudVeil, coolCirrus) * dayVis * sunAlt * stormClear, 0, 1);
      this.solarHaloAlpha += (target - this.solarHaloAlpha) * Math.min(1, dt * 3.2);

      const a = this.solarHaloAlpha;
      if (a < 0.02 || s.y > 680) return;

      const df = sim.duskFactor;
      const breathe = 0.94 + 0.06 * Math.sin(sim.time * 1.15);
      const haloR = s.r * 3.85; // ~154px，经典 22° 日晕优雅比例
      const peak = a * breathe * (1 - df * 0.25);

      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      // 1) 主 22° 水彩光谱日晕环（内暖珊瑚杏 -> 莹白金 -> 淡天青 -> 极淡薰衣草紫，双侧羽化归零）
      const ringGrad = ctx.createRadialGradient(s.x, s.y, haloR * 0.52, s.x, s.y, haloR);
      ringGrad.addColorStop(0.00, 'rgba(255, 240, 200, 0)');
      ringGrad.addColorStop(0.40, 'rgba(255, 220, 175, 0)');
      ringGrad.addColorStop(0.56, `rgba(255, 198, 152, ${(peak * 0.16).toFixed(3)})`);
      ringGrad.addColorStop(0.67, `rgba(255, 244, 198, ${(peak * 0.24).toFixed(3)})`);
      ringGrad.addColorStop(0.77, `rgba(176, 232, 248, ${(peak * 0.18).toFixed(3)})`);
      ringGrad.addColorStop(0.87, `rgba(182, 168, 242, ${(peak * 0.10).toFixed(3)})`);
      ringGrad.addColorStop(1.00, 'rgba(182, 168, 242, 0)');
      ctx.fillStyle = ringGrad;
      ctx.beginPath();
      ctx.arc(s.x, s.y, haloR, 0, Math.PI * 2);
      ctx.fill();

      // 2) 左右两侧柔和幻日微光点（Parhelia / Sundogs，冰晶折射的诗意细节）
      if (peak > 0.20) {
        const dogA = (peak - 0.16) * 0.34;
        const dogDist = haloR * 0.785;
        for (let side = -1; side <= 1; side += 2) {
          const dx = s.x + side * dogDist;
          const dy = s.y;
          ctx.save();
          ctx.translate(dx, dy);
          ctx.scale(26, 15);
          const dg = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
          dg.addColorStop(0.0, `rgba(255, 248, 222, ${dogA.toFixed(3)})`);
          dg.addColorStop(0.45, `rgba(255, 212, 166, ${(dogA * 0.55).toFixed(3)})`);
          dg.addColorStop(0.78, `rgba(168, 224, 248, ${(dogA * 0.25).toFixed(3)})`);
          dg.addColorStop(1.0, 'rgba(168, 224, 248, 0)');
          ctx.fillStyle = dg;
          ctx.beginPath();
          ctx.arc(0, 0, 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      ctx.restore();
    }

    renderSteamWisps(ctx) {
      const wisps = this.sim.steamWisps;
      if (wisps.length === 0) return;
      ctx.save();
      const stamp = this.cloudStamps.mistHalo;
      for (let i = 0; i < wisps.length; i++) {
        const s = wisps[i];
        const a = Math.sin((s.life / s.maxLife) * Math.PI) * 0.52;
        ctx.globalAlpha = a;
        const sz = s.r * 3.2;
        ctx.drawImage(stamp, s.x - sz * 0.5, s.y - sz * 0.5, sz, sz);
      }
      ctx.restore();
    }

    /** 1.0x 主世界海面、完整海岸地形、柔和拍岸浪沫与溪口混合水纹 */
    renderSeaAndHills(ctx) {
      const w = this.w;
      const h = this.h;
      const seaY = this.sim.getSeaY();
      const t = this.sim.time;
      const waveAmp = 2.0 + clamp(Math.abs(this.sim.wind) * 0.022, 0, 6.2);

      const df = this.sim.duskFactor;
      const nf = this.sim.nightFactor;
      // 潮汐引起的滩涂水岸水平位移：涨潮(tideOffset<0)水面漫向右侧沙滩，退潮(>0)向左退去露出贝壳！
      const tideShoreShift = -this.sim.tideOffset * 1.95;

      // 1) 随昼夜与潮汐动态呼吸的碧海（晴日松石蓝 / 黄昏琥珀青 / 星夜深海靛）
      const s0r = lerp(lerp(124, 214, df * 0.65), 42, nf) | 0;
      const s0g = lerp(lerp(209, 152, df * 0.65), 74, nf) | 0;
      const s0b = lerp(lerp(214, 146, df * 0.65), 118, nf) | 0;
      const s1r = lerp(lerp(78, 108, df * 0.5), 28, nf) | 0;
      const s1g = lerp(lerp(174, 128, df * 0.5), 54, nf) | 0;
      const s1b = lerp(lerp(194, 144, df * 0.5), 96, nf) | 0;
      const s2r = lerp(49, 18, nf) | 0;
      const s2g = lerp(126, 36, nf) | 0;
      const s2b = lerp(160, 74, nf) | 0;

      const seaGrad = ctx.createLinearGradient(0, seaY, 0, h);
      seaGrad.addColorStop(0, `rgb(${s0r}, ${s0g}, ${s0b})`);
      seaGrad.addColorStop(0.28, `rgb(${s1r}, ${s1g}, ${s1b})`);
      seaGrad.addColorStop(0.75, `rgb(${s2r}, ${s2g}, ${s2b})`);
      seaGrad.addColorStop(1, `rgb(${(s2r * 0.72) | 0}, ${(s2g * 0.72) | 0}, ${(s2b * 0.82) | 0})`);
      ctx.fillStyle = seaGrad;

      ctx.beginPath();
      ctx.moveTo(-40, h + 40);
      ctx.lineTo(-40, seaY);
      for (let x = 0; x <= 740; x += 12) {
        const wy = seaY + Math.sin(x * 0.036 - t * 2.5) * waveAmp + Math.cos(x * 0.075 + t * 1.3) * 1.1;
        ctx.lineTo(x, wy);
      }
      ctx.lineTo(740, h + 40);
      ctx.closePath();
      ctx.fill();

      // 2) 贴上烘焙好的沙滩、羽化草沙带、完整入海溪流与草丘
      this.drawTiledLayer(ctx, this.hillCache);

      // 3) 实时潮汐覆水层（从 x=410 零透明度平滑渐入，消除海面垂直色块接缝！）
      ctx.save();
      const shallowGrad = ctx.createLinearGradient(410, seaY, 690 + tideShoreShift, seaY + 24);
      shallowGrad.addColorStop(0, nf > 0.4 ? 'rgba(34, 68, 108, 0)' : 'rgba(72, 166, 188, 0)');
      shallowGrad.addColorStop(0.32, nf > 0.4 ? 'rgba(42, 78, 120, 0.42)' : 'rgba(92, 186, 200, 0.36)');
      shallowGrad.addColorStop(0.68, nf > 0.4 ? 'rgba(56, 98, 142, 0.38)' : 'rgba(132, 218, 216, 0.34)');
      shallowGrad.addColorStop(1, 'rgba(196, 238, 226, 0)');
      ctx.fillStyle = shallowGrad;
      ctx.beginPath();
      ctx.moveTo(410, h + 20);
      ctx.lineTo(410, seaY);
      for (let y = seaY; y <= h + 20; y += 14) {
        ctx.lineTo(this.getShorelineX(y) + 26 + tideShoreShift, y);
      }
      ctx.closePath();
      ctx.fill();

      // 4) 手绘海面波光、太阳碎金反光与星夜银白月光海道（严格垂直对齐日月真实 X，并按海岸线精准裁剪！）
      ctx.lineCap = 'round';
      for (let k = 0; k < 20; k++) {
        const y = seaY + 14 + k * ((h - seaY - 18) / 20);
        const maxX = this.getShorelineX(y) - 48 + tideShoreShift;
        const x = ((hash1(k * 7.7) * Math.max(120, maxX) + t * (5.5 + (k % 3) * 2.8)) % Math.max(120, maxX));
        const len = 22 + hash1(k * 3.9) * 36;
        ctx.strokeStyle = k % 2 === 0
          ? (nf > 0.45 ? 'rgba(196, 222, 255, 0.24)' : 'rgba(246, 254, 252, 0.30)')
          : 'rgba(20, 52, 82, 0.16)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + len * 0.5, y - 2.0, x + len, y);
        ctx.stroke();
      }

      // 构建真实海湾水面剪裁区（确保反光贴合水岸，绝不漫到沙滩或草地上，也不需错误左移！）
      const shoreAtSeaY = this.getShorelineX(seaY) + tideShoreShift;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-40, h + 20);
      ctx.lineTo(-40, seaY - 2);
      for (let y = seaY; y <= h + 20; y += 14) {
        ctx.lineTo(this.getShorelineX(y) + tideShoreShift - 2, y);
      }
      ctx.closePath();
      ctx.clip();

      // 太阳海面碎金反光（精确正对 sun.x，移向内陆时自然淡出）
      const sunAboveSea = 1 - smoothstep(seaY - 60, seaY + 30, this.sim.sun.y);
      const sunCoastFade = 1 - smoothstep(shoreAtSeaY - 15, shoreAtSeaY + 140, this.sim.sun.x);
      const sunReflVis = clamp((1 - nf * 1.45) * sunAboveSea * sunCoastFade, 0, 1);
      if (sunReflVis > 0.02) {
        const rx = this.sim.sun.x;
        for (let k = 0; k < 9; k++) {
          const y = seaY + 9 + k * 14;
          const rw = (42 - k * 3.6) + Math.sin(t * 3.6 + k * 1.3) * 8;
          ctx.fillStyle = df > 0.25
            ? `rgba(255, 198, 122, ${((0.52 - k * 0.045) * sunReflVis).toFixed(3)})`
            : `rgba(255, 244, 190, ${((0.45 - k * 0.04) * sunReflVis).toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(rx + Math.sin(t * 2.0 + k) * 6, y, Math.max(6, rw), 2.3, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 星夜珍珠明月投射在海湾上的碎银波光（精确正对 moon.x，彻底修复错位！）
      const moonAboveSea = 1 - smoothstep(seaY - 60, seaY + 30, this.sim.moon.y);
      const moonCoastFade = 1 - smoothstep(shoreAtSeaY - 15, shoreAtSeaY + 140, this.sim.moon.x);
      const moonReflVis = clamp(smoothstep(0.22, 0.72, nf) * moonAboveSea * moonCoastFade, 0, 1);
      if (moonReflVis > 0.02) {
        const mrx = this.sim.moon.x;
        for (let k = 0; k < 10; k++) {
          const y = seaY + 8 + k * 15;
          const rw = (38 - k * 3.1) + Math.sin(t * 2.8 + k * 1.4) * 7;
          ctx.fillStyle = `rgba(228, 240, 255, ${((0.50 - k * 0.042) * moonReflVis).toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(mrx + Math.sin(t * 1.7 + k) * 6, y, Math.max(5, rw), 2.1, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // 5) 手绘水彩海岸拍岸浪花（半透明冲滩水膜 + 变宽有机蕾丝白沫带 + 退浪细沫点 + 柔尖离岸轻涌，彻底告别虚线公路感！）
      const yStart = seaY + 2;
      const yEnd = h + 10;
      const stepY = 8;

      const primaryFront = [];
      const primaryInner = [];
      const primaryVeilSea = [];
      const retreatFront = [];
      const retreatInner = [];

      for (let y = yStart; y <= yEnd; y += stepY) {
        const w1 = this.sampleShoreSwash(y, t, tideShoreShift, 0);
        primaryFront.push({ x: w1.frontX, y });
        const innerFeather =
          w1.foamWidth +
          Math.sin(y * 0.24 - t * 1.1) * 1.2 * w1.persp;
        primaryInner.push({ x: w1.frontX - Math.max(0.2, innerFeather), y });
        primaryVeilSea.push({ x: w1.frontX - (14 + 14 * w1.surge) * w1.persp, y });

        // 第二道滞后退浪残沫（前一波浪退去时留在湿沙上的轻纱泡影）
        const w2 = this.sampleShoreSwash(y, t, tideShoreShift, -1.75);
        const rx = Math.max(w2.frontX, w1.frontX - 5 * w1.persp);
        retreatFront.push({ x: rx, y });
        retreatInner.push({ x: rx - Math.max(0.2, w2.foamWidth * 0.58), y });
      }

      // 5a) 湿润冲滩浅水薄纱（海面柔和过渡到浪尖，不生硬、不发白）
      const swashGrad = ctx.createLinearGradient(545 + tideShoreShift, seaY, 648 + tideShoreShift, seaY);
      if (nf > 0.45) {
        swashGrad.addColorStop(0.0, 'rgba(62, 108, 152, 0)');
        swashGrad.addColorStop(0.62, 'rgba(128, 174, 218, 0.14)');
        swashGrad.addColorStop(1.0, 'rgba(182, 216, 246, 0.24)');
      } else if (df > 0.30) {
        swashGrad.addColorStop(0.0, 'rgba(240, 198, 162, 0)');
        swashGrad.addColorStop(0.65, 'rgba(255, 224, 186, 0.20)');
        swashGrad.addColorStop(1.0, 'rgba(255, 242, 218, 0.34)');
      } else {
        swashGrad.addColorStop(0.0, 'rgba(148, 224, 224, 0)');
        swashGrad.addColorStop(0.62, 'rgba(218, 248, 244, 0.22)');
        swashGrad.addColorStop(1.0, 'rgba(252, 255, 252, 0.36)');
      }
      this.traceTaperedFoamRibbon(ctx, primaryFront, primaryVeilSea);
      ctx.fillStyle = swashGrad;
      ctx.fill();

      // 5b) 滞后退浪极轻残沫薄纱（营造波浪一层叠一层的通透水彩层次）
      this.traceTaperedFoamRibbon(ctx, retreatFront, retreatInner);
      ctx.fillStyle = nf > 0.45
        ? 'rgba(176, 210, 244, 0.18)'
        : df > 0.30
        ? 'rgba(255, 232, 204, 0.24)'
        : 'rgba(246, 254, 252, 0.28)';
      ctx.fill();

      // 5c) 主浪尖变宽手绘蕾丝白沫带（丰润处 ~6px，收腰处 ~1px，码头处自然归 0）
      this.traceTaperedFoamRibbon(ctx, primaryFront, primaryInner);
      ctx.fillStyle = nf > 0.45
        ? 'rgba(206, 230, 252, 0.46)'
        : df > 0.30
        ? 'rgba(255, 240, 214, 0.62)'
        : 'rgba(254, 255, 253, 0.72)';
      ctx.fill();

      // 5d) 浪尖最外缘极纤细清透的迎光水膜细丝（非虚线，随波浪起伏明暗呼吸）
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 1; i < primaryFront.length - 1; i++) {
        const p0 = primaryFront[i - 1];
        const p1 = primaryFront[i];
        const persp = smoothstep(seaY + 6, seaY + 46, p1.y);
        if (persp < 0.05) continue;
        const wSample = this.sampleShoreSwash(p1.y, t, tideShoreShift, 0);
        const crestA = persp * (0.20 + 0.56 * wSample.surge) * (nf > 0.45 ? 0.68 : 0.92);
        ctx.strokeStyle = nf > 0.45
          ? `rgba(226, 242, 255, ${crestA.toFixed(3)})`
          : df > 0.30
          ? `rgba(255, 246, 224, ${crestA.toFixed(3)})`
          : `rgba(255, 255, 254, ${crestA.toFixed(3)})`;
        ctx.lineWidth = lerp(0.6, 1.85, wSample.surge) * persp;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }
      ctx.restore();

      // 5e) 湿沙浪缘自然散落的细碎泡沫气泡与小浪花点（代替呆板虚线段！）
      for (let k = 0; k < 28; k++) {
        const fy = lerp(seaY + 26, h - 8, hash1(k * 13.7 + 0.4));
        const w = this.sampleShoreSwash(fy, t, tideShoreShift, (k % 3) * -0.55);
        const shimmer = 0.35 + 0.65 * Math.sin(t * 2.1 + k * 2.3) * Math.sin(t * 1.1 + k);
        const fa = clamp(w.persp * (0.28 + 0.52 * w.surge) * Math.abs(shimmer), 0, 0.72);
        if (fa < 0.05) continue;
        const offsetIn = -hash1(k * 7.9) * (w.foamWidth * 1.45 + 5.5) + 1.2;
        const rx = 1.0 + hash1(k * 5.3) * 2.2;
        const ry = rx * (0.55 + hash1(k * 9.1) * 0.45);
        ctx.fillStyle = nf > 0.45
          ? `rgba(210, 232, 255, ${(fa * 0.72).toFixed(3)})`
          : `rgba(255, 255, 253, ${fa.toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(w.frontX + offsetIn, fy, rx, ry, -0.25, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5f) 离岸 16~38px 处 5 道独立滑向海岸的柔尖月牙细涌浪（两端尖收至 0px，绝非公路虚线！）
      for (let k = 0; k < 5; k++) {
        const life = (t * 0.24 + k * 0.205) % 1.0;
        const env = Math.sin(life * Math.PI);
        if (env < 0.04) continue;
        const cy = lerp(seaY + 38, h - 22, hash1(k * 17.3 + 2.1));
        const halfLen = (18 + hash1(k * 9.7) * 22) * (0.75 + 0.35 * life);
        const distSea = lerp(34, 9, life);
        const segs = 10;
        const outP = [];
        const inP = [];
        for (let s = 0; s <= segs; s++) {
          const u = s / segs; // 0..1
          const py = cy + (u - 0.5) * 2 * halfLen;
          if (py < seaY + 10) continue;
          const taper = Math.sin(u * Math.PI); // 两端 0，中段 1
          const bx = this.getShorelineX(py) + tideShoreShift - distSea + Math.sin(py * 0.05 + t * 1.8) * 1.8;
          const thick = taper * (1.5 + 1.4 * env);
          outP.push({ x: bx, y: py });
          inP.push({ x: bx - thick, y: py });
        }
        if (outP.length >= 3) {
          this.traceTaperedFoamRibbon(ctx, outP, inP);
          const swA = env * (nf > 0.45 ? 0.26 : 0.38);
          ctx.fillStyle = nf > 0.45
            ? `rgba(198, 224, 252, ${swA.toFixed(3)})`
            : df > 0.30
            ? `rgba(255, 234, 202, ${swA.toFixed(3)})`
            : `rgba(250, 255, 254, ${swA.toFixed(3)})`;
          ctx.fill();
        }
      }

      // 6) v1.8.4 河流入海口 2.5D 扁平透视汇海波纹（严守水面俯视扁椭圆比例，两端尖收羽化，彻底告别竖直月牙贴片！）
      const em = this.estuaryMouth;
      const mouthX = em.x - 10 + tideShoreShift * 0.72;
      const mouthY = em.y + 1.5;

      // 6a) 极轻柔的淡水入海浅青水彩扩散晕（单位圆等比缩放，四面零硬边）
      ctx.save();
      ctx.translate(mouthX - 18, mouthY + 2);
      ctx.rotate(-0.12);
      ctx.scale(54, 18);
      const plumeG = ctx.createRadialGradient(0.25, 0, 0.05, 0, 0, 1);
      if (nf > 0.45) {
        plumeG.addColorStop(0.0, 'rgba(98, 162, 206, 0.26)');
        plumeG.addColorStop(0.58, 'rgba(72, 134, 182, 0.11)');
        plumeG.addColorStop(1.0, 'rgba(72, 134, 182, 0)');
      } else {
        plumeG.addColorStop(0.0, 'rgba(134, 224, 228, 0.34)');
        plumeG.addColorStop(0.58, 'rgba(102, 198, 214, 0.14)');
        plumeG.addColorStop(1.0, 'rgba(102, 198, 214, 0)');
      }
      ctx.fillStyle = plumeG;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 6b) 3 道沿水平海面扁平舒展的柔尖汇海细波弧（ry = rx * 0.34 符合海面透视，两端收尖至 0px！）
      for (let r = 0; r < 3; r++) {
        const phase = (t * 0.28 + r / 3) % 1;
        const env = Math.sin(phase * Math.PI);
        if (env < 0.03) continue;

        const cx = mouthX - 6 - phase * 30;
        const cy = mouthY + 1.5 + phase * 4.5;
        const rx = lerp(14, 48, phase);
        const ry = rx * 0.34;
        const tilt = -0.10;
        const cosT = Math.cos(tilt);
        const sinT = Math.sin(tilt);

        const segs = 12;
        const outP = [];
        const inP = [];
        const angStart = Math.PI * 0.56;
        const angEnd = Math.PI * 1.44;
        for (let s = 0; s <= segs; s++) {
          const u = s / segs;
          const ang = lerp(angStart, angEnd, u);
          const taper = Math.sin(u * Math.PI); // 两端严格收尖至 0
          const wobble = Math.sin(u * Math.PI * 3 + t * 2.2 + r * 2.1) * 0.85 * taper;
          const thick = taper * lerp(2.1, 1.0, phase) * (0.65 + 0.35 * env);

          const lx = Math.cos(ang) * (rx + wobble);
          const ly = Math.sin(ang) * (ry + wobble * 0.35);
          const ix = Math.cos(ang) * Math.max(2, rx + wobble - thick);
          const iy = Math.sin(ang) * Math.max(1, ry + wobble * 0.35 - thick * 0.52);

          outP.push({ x: cx + lx * cosT - ly * sinT, y: cy + lx * sinT + ly * cosT });
          inP.push({ x: cx + ix * cosT - iy * sinT, y: cy + ix * sinT + iy * cosT });
        }

        const ripA = env * (nf > 0.45 ? 0.32 : df > 0.30 ? 0.42 : 0.48) * lerp(1.0, 0.55, phase);
        this.traceTaperedFoamRibbon(ctx, outP, inP);
        ctx.fillStyle = nf > 0.45
          ? `rgba(204, 232, 255, ${ripA.toFixed(3)})`
          : df > 0.30
          ? `rgba(255, 240, 214, ${ripA.toFixed(3)})`
          : `rgba(250, 255, 254, ${ripA.toFixed(3)})`;
        ctx.fill();
      }

      // 6c) 河口淡咸水交汇处随水流向外飘散的 6 颗细碎小浮沫点
      for (let k = 0; k < 6; k++) {
        const lp = (t * 0.34 + hash1(k * 13.7 + 1.1)) % 1;
        const env = Math.sin(lp * Math.PI);
        if (env < 0.05) continue;
        const spread = (hash1(k * 7.3 + 0.5) - 0.5) * 2;
        const fx = mouthX - 4 - lp * (34 + hash1(k * 5.9) * 24);
        const fy = mouthY + spread * lerp(6, 15, lp) + lp * 4;
        const fa = env * (nf > 0.45 ? 0.38 : 0.54);
        ctx.fillStyle = nf > 0.45
          ? `rgba(212, 236, 255, ${fa.toFixed(3)})`
          : `rgba(252, 255, 254, ${fa.toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(fx, fy, 1.8 + (1 - lp) * 1.1, 0.85 + (1 - lp) * 0.45, -0.15, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 7) v1.8.1 全幅无接缝四季地形水彩叠染 + 云朵流动地面投影（严格沿地形轮廓裁剪、左右两端零透明度羽化，彻底杜绝任何矩形/直线截断！）
      ctx.save();
      this.applyUnifiedTerrainClip(ctx);

      const sw = this.sim.getSeasonWeights();
      const snowCov = clamp(this.sim.groundSnow, 0, 1);

      // 辅助：创建横向两端严格归零的水彩草坡过渡渐变（x<=685 沙滩完全零染色，x>=3120 高寒岩山柔和淡出，全程无硬边！）
      const fillSeamlessMeadowWash = (rgbTop, alphaPeak, yFadeTop = false) => {
        if (alphaPeak <= 0.008) return;
        const g = ctx.createLinearGradient(685, 0, 3120, 0);
        g.addColorStop(0.00, `rgba(${rgbTop}, 0)`);
        g.addColorStop(0.06, `rgba(${rgbTop}, ${(alphaPeak * 0.72).toFixed(3)})`);
        g.addColorStop(0.14, `rgba(${rgbTop}, ${alphaPeak.toFixed(3)})`);
        g.addColorStop(0.76, `rgba(${rgbTop}, ${(alphaPeak * 0.94).toFixed(3)})`);
        g.addColorStop(0.90, `rgba(${rgbTop}, ${(alphaPeak * 0.36).toFixed(3)})`);
        g.addColorStop(1.00, `rgba(${rgbTop}, 0)`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 140, w, h - 100);

        if (yFadeTop && this.mainPts && this.mainPts.length > 2) {
          // 沿真实山脊线起伏轻扫一层柔润暖光坡脊带（随山势蜿蜒，彻底替代硬矩形！）
          ctx.save();
          ctx.lineCap = 'round';
          const ridgeG = ctx.createLinearGradient(720, 0, 2980, 0);
          ridgeG.addColorStop(0.00, `rgba(${yFadeTop.rgb}, 0)`);
          ridgeG.addColorStop(0.08, `rgba(${yFadeTop.rgb}, ${yFadeTop.a.toFixed(3)})`);
          ridgeG.addColorStop(0.78, `rgba(${yFadeTop.rgb}, ${(yFadeTop.a * 0.85).toFixed(3)})`);
          ridgeG.addColorStop(1.00, `rgba(${yFadeTop.rgb}, 0)`);
          ctx.strokeStyle = ridgeG;
          ctx.lineWidth = yFadeTop.width;
          ctx.beginPath();
          for (let i = 0; i < this.mainPts.length; i++) {
            const mp = this.mainPts[i];
            if (mp.x > 3020) break;
            const py = mp.y + yFadeTop.dy;
            if (i === 0) ctx.moveTo(mp.x, py);
            else ctx.lineTo(mp.x, py);
          }
          ctx.stroke();
          ctx.restore();
        }
      };

      // A) 春季：清透嫩黄绿春日新草坡 + 柔润春阳坡脊光晕
      if (sw.spring > 0.04) {
        const spA = sw.spring * (1 - snowCov * 0.88);
        fillSeamlessMeadowWash('188, 228, 102', spA * 0.24, {
          rgb: '226, 244, 142',
          a: spA * 0.22,
          width: 72,
          dy: 28,
        });
      }

      // B) 夏季：清澈浓郁的深翠绿荫草坡（纯 source-over 横向零归零羽化，沙滩 100% 洁净无截断！）
      if (sw.summer > 0.04) {
        const suA = sw.summer * (1 - snowCov * 0.92);
        fillSeamlessMeadowWash('34, 128, 66', suA * 0.24, {
          rgb: '112, 186, 86',
          a: suA * 0.16,
          width: 66,
          dy: 24,
        });
      }

      // C) 秋季：连绵无断层的金黄琥珀秋原 + 顺山势蜿蜒的暖金夕照脊光
      if (sw.autumn > 0.04) {
        const auA = sw.autumn * (1 - snowCov * 0.88);
        fillSeamlessMeadowWash('208, 134, 46', auA * 0.44, {
          rgb: '246, 198, 96',
          a: auA * 0.24,
          width: 84,
          dy: 32,
        });
      }

      // D) 冬季：覆盖山谷的蓬松立体水彩白雪毯（沿山脊自然起伏，左端在干沙滩边缘轻柔羽化，右端无缝接入雪峰！）
      if (snowCov > 0.02) {
        const snowH = ctx.createLinearGradient(670, 0, 3520, 0);
        snowH.addColorStop(0.00, 'rgba(244, 250, 255, 0)');
        snowH.addColorStop(0.05, `rgba(244, 250, 255, ${(snowCov * 0.68).toFixed(3)})`);
        snowH.addColorStop(0.12, `rgba(244, 250, 255, ${(snowCov * 0.84).toFixed(3)})`);
        snowH.addColorStop(0.78, `rgba(232, 244, 254, ${(snowCov * 0.80).toFixed(3)})`);
        snowH.addColorStop(0.92, `rgba(216, 234, 248, ${(snowCov * 0.44).toFixed(3)})`);
        snowH.addColorStop(1.00, 'rgba(216, 234, 248, 0)');
        ctx.fillStyle = snowH;
        ctx.fillRect(0, 140, w, h - 100);

        // 顺山势铺出 3 道清透靛蓝雪坡起伏柔影（赋予白雪毯手绘水彩立体感，绝非平板白纸！）
        if (this.mainPts && this.mainPts.length > 2) {
          ctx.save();
          ctx.lineCap = 'round';
          const snowContours = [
            { dy: 44,  w: 44, a: 0.14 },
            { dy: 112, w: 62, a: 0.18 },
            { dy: 192, w: 78, a: 0.20 },
          ];
          for (let sc = 0; sc < snowContours.length; sc++) {
            const ct = snowContours[sc];
            const cg = ctx.createLinearGradient(710, 0, 3150, 0);
            cg.addColorStop(0.0, 'rgba(136, 170, 208, 0)');
            cg.addColorStop(0.08, `rgba(136, 170, 208, ${(snowCov * ct.a).toFixed(3)})`);
            cg.addColorStop(0.82, `rgba(126, 160, 202, ${(snowCov * ct.a).toFixed(3)})`);
            cg.addColorStop(1.0, 'rgba(126, 160, 202, 0)');
            ctx.strokeStyle = cg;
            ctx.lineWidth = ct.w;
            ctx.beginPath();
            for (let i = 0; i < this.mainPts.length; i++) {
              const mp = this.mainPts[i];
              if (mp.x > 3180) break;
              const py = mp.y + ct.dy + Math.sin(mp.x * 0.007 + sc * 1.9) * 14;
              if (i === 0) ctx.moveTo(mp.x, py);
              else ctx.lineTo(mp.x, py);
            }
            ctx.stroke();
          }
          ctx.restore();
        }

        // 在雪毯之上轻描一遍清浅暖灰雪辙小径，确保冬日小路依然清晰可辨！
        ctx.save();
        ctx.strokeStyle = `rgba(176, 166, 152, ${(snowCov * 0.42).toFixed(3)})`;
        ctx.lineWidth = 13.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let px = 720; px <= 2040; px += 12) {
          const py = this.sim.getPathY(px) + 2;
          if (px === 720) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.restore();
      }

      const sunOffsetX = (w * 0.5 - this.sim.sun.x) * 0.14;
      for (let i = 0; i < this.sim.clouds.length; i++) {
        const c = this.sim.clouds[i];
        const sx = c.x + sunOffsetX;
        const sy = this.sim.getGroundY(sx) + 42;
        const rx = c.radius * 1.75 * (c.aspectX || 1);
        const ry = 30;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.scale(rx, ry);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        g.addColorStop(0, 'rgba(38, 68, 86, 0.20)');
        g.addColorStop(0.6, 'rgba(38, 68, 86, 0.08)');
        g.addColorStop(1, 'rgba(38, 68, 86, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    renderClouds(ctx) {
      const clouds = this.sim.clouds;
      const wisps = this.sim.cloudWisps;
      const t = this.sim.time;
      const df = this.sim.duskFactor;
      const nf = this.sim.nightFactor;
      const lightSrc = nf > 0.5 ? this.sim.moon : this.sim.sun;
      const st = this.cloudStamps;
      const masks = st.puffMasks;
      const sCanvas = this.cloudScratch;
      const sCtx = this.cloudScratchCtx;
      const SW = sCanvas.width;
      const SH = sCanvas.height;
      const SCX = SW * 0.5;
      const SCY = SH * 0.58;

      const lerpRgb = (a, b, k) => [
        lerp(a[0], b[0], k),
        lerp(a[1], b[1], k),
        lerp(a[2], b[2], k),
      ];
      const rgbaStr = (rgb, a) => `rgba(${rgb[0] | 0}, ${rgb[1] | 0}, ${rgb[2] | 0}, ${clamp(a, 0, 1).toFixed(3)})`;

      // 0) 云缘剥离飘散的轻柔水彩碎雾（仅在挤雨/消融瞬间轻盈浮现）
      if (wisps && wisps.length > 0) {
        ctx.save();
        for (let i = 0; i < wisps.length; i++) {
          const w = wisps[i];
          const prog = 1 - clamp(w.life / w.maxLife, 0, 1);
          const env = Math.sin(clamp(prog, 0, 1) * Math.PI);
          const a = w.alpha * env * (1 - nf * 0.35);
          if (a < 0.01) continue;
          const stamp = nf > 0.5 || w.dark ? st.mistCool : st.mistHalo;
          ctx.globalAlpha = a;
          const sw = w.r * 2.4;
          const sh = w.r * 1.75;
          ctx.drawImage(stamp, w.x - sw * 0.5, w.y - sh * 0.5, sw, sh);
        }
        ctx.globalAlpha = 1.0;
        ctx.restore();
      }

      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i];
        const r = c.radius;
        const ax = c.aspectX || 1;
        const ay = c.aspectY || 1;
        const m = c.moisture;
        const sq = c.squeezeAmt || 0;
        const glow = c.grabGlow || 0;
        const storm = clamp((m - 0.56) / 0.64, 0, 1);
        const wet = clamp(storm + sq * 0.42, 0, 1);

        // 分层消融生命值：云冠(tier 2)最先下沉淡出 -> 云腹(tier 1)渐薄 -> 底云(tier 0)化轻纱散尽
        const baseFade = smoothstep(0.02, 0.24, m);
        const tierLife = [
          smoothstep(0.02, 0.28, m),
          smoothstep(0.08, 0.44, m),
          smoothstep(0.24, 0.66, m),
        ];
        if (baseFade < 0.015) continue;

        const sdx = lightSrc.x - c.x;
        const sdy = lightSrc.y - c.y;
        const sDist = Math.hypot(sdx, sdy) || 1;
        const lx = clamp(sdx / sDist, -1, 1);
        const ly = clamp(sdy / sDist, -1, 0.25);

        // 计算离屏适配缩放，确保极大合并云团也 100% 不被裁边
        const fitScale = Math.min(1.0, 215 / Math.max(80, r * ax * 1.95), 140 / Math.max(60, r * ay * 1.35));

        const activePuffs = [];
        let minY = 9999;
        let maxY = -9999;
        for (let p = 0; p < c.puffs.length; p++) {
          const pf = c.puffs[p];
          const edgeFade = smoothstep(0.02 + pf.edge * 0.14, 0.26 + pf.edge * 0.22, m);
          const life = tierLife[pf.tier] * (0.35 + 0.65 * edgeFade);
          if (life < 0.015) continue;

          const breatheSpd = 0.95 + sq * 2.0;
          const bx = Math.sin(t * breatheSpd + pf.phase) * (0.018 + sq * 0.018);
          const by = Math.cos(t * (breatheSpd * 0.9) + pf.phase * 1.3) * (0.014 + sq * 0.015);

          const inward = 1 - sq * (0.14 + pf.edge * 0.06);
          const tierSink =
            pf.tier === 2
              ? (1 - tierLife[2]) * 0.22 + sq * 0.06
              : pf.tier === 1
                ? (1 - tierLife[1]) * 0.10 + sq * 0.03
                : sq * 0.10;

          const px = (pf.ox * inward + bx) * r * ax * fitScale;
          const py = (pf.oy + tierSink + by) * r * ay * fitScale;
          const rScale = lerp(0.58, 1.0, Math.pow(life, 0.55)) * (1 + (pf.tier === 0 ? sq * 0.04 : -sq * 0.03));
          const pr = pf.r * r * rScale * fitScale;
          const sx = pf.sx || 1.0;
          const sy = pf.sy || 1.0;

          if (py - pr * sy < minY) minY = py - pr * sy;
          if (py + pr * sy > maxY) maxY = py + pr * sy;

          activePuffs.push({
            px,
            py,
            pr,
            sx,
            sy,
            variant: pf.variant || 0,
            tier: pf.tier,
            sculpt: !!pf.sculpt,
            life,
          });
        }
        if (activePuffs.length === 0) continue;

        // ==================== Step 1: 在离屏画布合成连贯柔润的整朵云轮廓（零接缝、零爆米花、零散点） ====================
        sCtx.globalCompositeOperation = 'source-over';
        sCtx.clearRect(0, 0, SW, SH);

        for (let p = 0; p < activePuffs.length; p++) {
          const ev = activePuffs[p];
          const dw = ev.pr * 2.48 * ev.sx;
          const dh = ev.pr * 2.48 * ev.sy;
          sCtx.globalAlpha = clamp(ev.life * 1.12, 0, 1);
          sCtx.drawImage(masks[ev.variant % masks.length], SCX + ev.px - dw * 0.5, SCY + ev.py - dh * 0.5, dw, dh);
        }

        // ==================== Step 2: 连续丝滑色板插值（晴日/暴雨/晚霞/星夜无缝渐染，绝无色阶跳变） ====================
        let topCol = lerpRgb([255, 253, 247], [228, 234, 242], wet);
        let midCol = lerpRgb([246, 248, 251], [176, 188, 208], wet);
        let botCol = lerpRgb([180, 196, 224], [104, 120, 152], wet);
        let rimCol = lerpRgb([255, 250, 230], [238, 242, 248], wet);

        // 叠入黄昏珊瑚暖霞
        if (df > 0.01) {
          const dk = df * (1 - nf * 0.72);
          topCol = lerpRgb(topCol, [255, 232, 180], dk * 0.92);
          midCol = lerpRgb(midCol, [250, 174, 136], dk * 0.88);
          botCol = lerpRgb(botCol, [146, 112, 154], dk * 0.86);
          rimCol = lerpRgb(rimCol, [255, 242, 178], dk * 0.95);
        }

        // 叠入静谧月夜银蓝
        if (nf > 0.01) {
          topCol = lerpRgb(topCol, [196, 214, 242], nf);
          midCol = lerpRgb(midCol, [132, 152, 192], nf);
          botCol = lerpRgb(botCol, [70, 88, 132], nf);
          rimCol = lerpRgb(rimCol, [224, 236, 255], nf);
        }

        // ==================== Step 3: source-atop 内部柔光着色（阴影 100% 严锁在云体之内，绝不渗出脏晕！） ====================
        sCtx.globalCompositeOperation = 'source-atop';
        sCtx.globalAlpha = 1.0;

        // 3a) 整朵云随太阳/月亮方向倾斜的丝滑主体积渐变（顶亮、腹柔、底润蓝灰）
        const gradSpanY = Math.max(24, maxY - minY);
        const gx0 = SCX + lx * r * 0.35 * fitScale;
        const gy0 = SCY + minY - gradSpanY * 0.08;
        const gx1 = SCX - lx * r * 0.28 * fitScale;
        const gy1 = SCY + maxY + gradSpanY * 0.06;
        const bodyGrad = sCtx.createLinearGradient(gx0, gy0, gx1, gy1);
        bodyGrad.addColorStop(0.00, rgbaStr(topCol, 1));
        bodyGrad.addColorStop(0.46, rgbaStr(midCol, 1));
        bodyGrad.addColorStop(0.76, rgbaStr(lerpRgb(midCol, botCol, 0.58), 1));
        bodyGrad.addColorStop(1.00, rgbaStr(botCol, 1));
        sCtx.fillStyle = bodyGrad;
        sCtx.fillRect(0, 0, SW, SH);

        // 3b) 仅在 1~3 个主结构云穹内部轻柔雕出棉絮体积感（超柔径向渐变，告别爆米花硬圈！）
        for (let p = 0; p < activePuffs.length; p++) {
          const ev = activePuffs[p];
          if (!ev.sculpt) continue;
          const rad = ev.pr * 1.18;

          // 背光底侧轻柔新月阴翳
          const shX = SCX + ev.px - lx * ev.pr * 0.22;
          const shY = SCY + ev.py + ev.pr * 0.28;
          const sg = sCtx.createRadialGradient(shX, shY, rad * 0.12, shX, shY, rad * 1.15);
          sg.addColorStop(0.0, rgbaStr(botCol, (0.26 + wet * 0.10) * ev.life));
          sg.addColorStop(0.65, rgbaStr(botCol, 0.08 * ev.life));
          sg.addColorStop(1.0, rgbaStr(botCol, 0));
          sCtx.fillStyle = sg;
          sCtx.beginPath();
          sCtx.arc(shX, shY, rad * 1.15, 0, Math.PI * 2);
          sCtx.fill();

          // 迎光顶侧暖奶油受光面
          const hiX = SCX + ev.px + lx * ev.pr * 0.20;
          const hiY = SCY + ev.py + ly * ev.pr * 0.14 - ev.pr * 0.18;
          const hg = sCtx.createRadialGradient(hiX, hiY, rad * 0.08, hiX, hiY, rad * 1.05);
          hg.addColorStop(0.0, rgbaStr(rimCol, (0.48 - wet * 0.18) * ev.life));
          hg.addColorStop(0.62, rgbaStr(rimCol, 0.14 * ev.life));
          hg.addColorStop(1.0, rgbaStr(rimCol, 0));
          sCtx.fillStyle = hg;
          sCtx.beginPath();
          sCtx.arc(hiX, hiY, rad * 1.05, 0, Math.PI * 2);
          sCtx.fill();
        }

        // 3c) 轻触抓握时的极柔和内部暖亮提光（无外围脏晕、无虚线 UI 框）
        if (glow > 0.04 && sq < 0.65) {
          sCtx.fillStyle = rgbaStr(rimCol, glow * (1 - sq * 0.85) * 0.16);
          sCtx.fillRect(0, 0, SW, SH);
        }

        // 3d) v1.7.7 劈雷云内透光电光（严锁于 source-atop 云体轮廓之内，彻底消除云外模糊椭圆圈！）
        if (c.internalFlash > 0.02) {
          const fl = c.internalFlash;
          const ph = c.flashPhase || 0;
          const doublePulse = 0.55 + 0.45 * Math.abs(Math.cos(ph * 26)) + (ph > 0.11 && ph < 0.20 ? 0.35 : 0);
          const intensity = clamp(fl * doublePulse, 0, 1.15);
          const isViolet = c.flashHue === 'violet';

          const fRX = Math.max(24, r * 1.10 * ax * fitScale);
          const fRY = Math.max(16, r * 0.68 * ay * fitScale);
          const fCY = SCY + r * 0.04 * ay * fitScale;

          sCtx.save();
          sCtx.translate(SCX, fCY);
          sCtx.scale(fRX, fRY);
          const coreG = sCtx.createRadialGradient(0, 0, 0.04, 0, 0, 1);
          if (isViolet) {
            coreG.addColorStop(0.00, `rgba(255, 250, 255, ${clamp(intensity * 0.92, 0, 0.94).toFixed(3)})`);
            coreG.addColorStop(0.42, `rgba(222, 192, 255, ${clamp(intensity * 0.68, 0, 0.76).toFixed(3)})`);
            coreG.addColorStop(0.78, `rgba(164, 150, 245, ${clamp(intensity * 0.34, 0, 0.42).toFixed(3)})`);
            coreG.addColorStop(1.00, 'rgba(148, 138, 238, 0)');
          } else {
            coreG.addColorStop(0.00, `rgba(248, 254, 255, ${clamp(intensity * 0.94, 0, 0.95).toFixed(3)})`);
            coreG.addColorStop(0.42, `rgba(176, 234, 255, ${clamp(intensity * 0.68, 0, 0.76).toFixed(3)})`);
            coreG.addColorStop(0.78, `rgba(128, 186, 250, ${clamp(intensity * 0.32, 0, 0.40).toFixed(3)})`);
            coreG.addColorStop(1.00, 'rgba(128, 186, 250, 0)');
          }
          sCtx.fillStyle = coreG;
          sCtx.beginPath();
          sCtx.arc(0, 0, 1, 0, Math.PI * 2);
          sCtx.fill();
          sCtx.restore();

          // 云腹内部的晶亮隐约电弧丝（同样严格裁切在云体轮廓内）
          if (intensity > 0.40) {
            const arcA = clamp((intensity - 0.35) * 0.88, 0, 0.92);
            sCtx.strokeStyle = isViolet
              ? `rgba(252, 238, 255, ${arcA.toFixed(3)})`
              : `rgba(236, 253, 255, ${arcA.toFixed(3)})`;
            sCtx.lineWidth = Math.max(1.2, 2.0 * fitScale);
            sCtx.lineCap = 'round';
            sCtx.beginPath();
            sCtx.moveTo(SCX - r * 0.42 * ax * fitScale, SCY - r * 0.08 * ay * fitScale);
            sCtx.lineTo(SCX - r * 0.14 * ax * fitScale, SCY + r * 0.06 * ay * fitScale);
            sCtx.lineTo(SCX + r * 0.08 * ax * fitScale, SCY - r * 0.04 * ay * fitScale);
            sCtx.lineTo(SCX + r * 0.36 * ax * fitScale, SCY + r * 0.12 * ay * fitScale);
            sCtx.stroke();
          }
        }

        // ==================== Step 4: 将洁净柔润的整朵云落笔到主天空画布 ====================
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.scale(c.squashX, c.squashY);

        // 攥紧挤雨时，云腹正下方浮现一层清透的凝水雾纱（单位圆等比椭圆渐变，四面无硬边）
        if (sq > 0.04 && baseFade > 0.08) {
          const veilA = sq * baseFade * (nf > 0.5 ? 0.24 : 0.30);
          const vrx = Math.max(8, r * 1.02 * ax);
          const vry = Math.max(6, r * 0.36 * ay);
          ctx.save();
          ctx.globalAlpha = 1.0;
          ctx.translate(0, r * 0.32 * ay);
          ctx.scale(vrx, vry);
          const vg = ctx.createRadialGradient(0, 0, 0.08, 0, 0, 1);
          if (nf > 0.5) {
            vg.addColorStop(0, `rgba(148, 186, 232, ${veilA.toFixed(3)})`);
            vg.addColorStop(0.55, `rgba(104, 142, 194, ${(veilA * 0.42).toFixed(3)})`);
            vg.addColorStop(1, 'rgba(104, 142, 194, 0)');
          } else {
            vg.addColorStop(0, `rgba(122, 158, 196, ${veilA.toFixed(3)})`);
            vg.addColorStop(0.55, `rgba(174, 206, 228, ${(veilA * 0.40).toFixed(3)})`);
            vg.addColorStop(1, 'rgba(174, 206, 228, 0)');
          }
          ctx.fillStyle = vg;
          ctx.beginPath();
          ctx.arc(0, 0, 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // 绘制合成完成的云朵（含内部透光电光，边缘洁净无云外模糊圈）
        ctx.globalAlpha = baseFade * (nf > 0.5 ? 0.90 : 0.96);
        const invScale = 1.0 / fitScale;
        ctx.drawImage(sCanvas, -SCX * invScale, -SCY * invScale, SW * invScale, SH * invScale);

        ctx.globalAlpha = 1.0;
        ctx.restore();
      }
    }

    renderPaperOverlay(ctx, viewW, viewH) {
      ctx.save();
      if (this.paperPattern) {
        ctx.globalCompositeOperation = 'multiply';
        ctx.globalAlpha = viewH <= 520 ? 0.16 : 0.26;
        ctx.fillStyle = this.paperPattern;
        ctx.fillRect(0, 0, viewW, viewH);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1.0;

      const rOuter = Math.hypot(viewW, viewH) * 0.58;
      const rInner = Math.min(viewW, viewH) * 0.42;
      const vig = ctx.createRadialGradient(viewW * 0.5, viewH * 0.5, rInner, viewW * 0.5, viewH * 0.5, rOuter);
      vig.addColorStop(0, 'rgba(70, 56, 42, 0)');
      vig.addColorStop(1, 'rgba(70, 56, 42, 0.13)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.restore();
    }
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.BackdropRenderer = BackdropRenderer;
})(window);
