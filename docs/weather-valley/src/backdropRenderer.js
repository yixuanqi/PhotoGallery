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

      // 不规则水彩积云与雾晕图章
      this.cloudStamps = {
        rimGold: Art.createWatercolorDabStamp([255, 244, 212], 1.7, 0.06),
        brightTop: Art.createWatercolorDabStamp([255, 253, 245], 3.1, 0.10),
        midWarm: Art.createWatercolorDabStamp([236, 239, 244], 5.3, 0.14),
        shadowSunny: Art.createWatercolorDabStamp([164, 180, 210], 7.9, 0.18),
        shadowStorm: Art.createWatercolorDabStamp([92, 108, 138], 11.3, 0.22),
        duskFlame: Art.createWatercolorDabStamp([255, 138, 92], 19.3, 0.14),
        duskGold: Art.createWatercolorDabStamp([255, 214, 134], 23.7, 0.10),
        duskViolet: Art.createWatercolorDabStamp([136, 98, 138], 27.1, 0.18),
        nightSilver: Art.createWatercolorDabStamp([184, 204, 236], 31.3, 0.12),
        nightShadow: Art.createWatercolorDabStamp([56, 72, 112], 35.9, 0.20),
        mistHalo: Art.createWatercolorDabStamp([255, 252, 246], 15.1, 0.02),
      };

      this.farMountainCache = document.createElement('canvas');
      this.midMountainCache = document.createElement('canvas');
      this.hillCache = document.createElement('canvas');
      this.creekPts = [];
      this.estuaryMouth = { x: 598, y: 806 };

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

    bakeAllCaches() {
      this.bakeMountainLayer(this.farMountainCache, {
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

      this.bakeMountainLayer(this.midMountainCache, {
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

    bakeMountainLayer(canvas, cfg) {
      const w = this.w;
      const h = this.h;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, w, h);

      const pts = [];
      const steps = 110;
      for (let i = 0; i <= steps; i++) {
        const nx = i / steps;
        const x = nx * w;
        const y = cfg.profile(nx) + (fbm2D(nx * cfg.noiseFreq + cfg.seed, cfg.seed * 0.7, 3) - 0.5) * cfg.noiseAmp;
        pts.push({ x, y });
      }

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

      this.hillCache.width = w;
      this.hillCache.height = h;
      const ctx = this.hillCache.getContext('2d');
      ctx.clearRect(0, 0, w, h);

      // 预烘焙过渡用水彩笔触图章
      const sandDryDab = Art.createWatercolorDabStamp([239, 224, 186], 2.7, 0.12);
      const sandWetDab = Art.createWatercolorDabStamp([196, 171, 128], 6.1, 0.14);
      const oliveBlendDab = Art.createWatercolorDabStamp([168, 186, 110], 9.3, 0.14);
      const grassSunDab = Art.createWatercolorDabStamp([144, 192, 92], 12.7, 0.16);
      const grassMidDab = Art.createWatercolorDabStamp([98, 154, 88], 16.3, 0.18);
      const grassDeepDab = Art.createWatercolorDabStamp([68, 122, 82], 19.9, 0.16);
      const creekWaterDab = Art.createWatercolorDabStamp([86, 182, 198], 23.1, 0.10);

      // ---- A) 有机湾弧沙滩（严格沿 getShorelineX 贴合浪线，左湿右干，含水彩沙粒笔触） ----
      const shorePts = [];
      for (let y = seaY - 2; y <= h + 24; y += 10) {
        shorePts.push({ x: this.getShorelineX(y), y });
      }
      const beachTopPts = [];
      for (let x = 626; x <= 900; x += 14) {
        beachTopPts.push({ x, y: this.sim.getGroundY(x) });
      }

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

      // ---- B2) 东扩高寒花岗岩山脊、天池岩盆与双峰（多层手绘水彩湿画晕染，彻底告别硬几何块与椭圆贴片） ----
      const rockWarmDab = Art.createWatercolorDabStamp([218, 210, 194], 31.1, 0.14);
      const rockMidDab = Art.createWatercolorDabStamp([152, 164, 178], 37.7, 0.16);
      const rockShadowDab = Art.createWatercolorDabStamp([92, 108, 138], 43.3, 0.18);
      const alpineMossDab = Art.createWatercolorDabStamp([104, 142, 96], 49.9, 0.16);
      const subalpineSageDab = Art.createWatercolorDabStamp([134, 168, 102], 55.1, 0.14);
      const screeOchreDab = Art.createWatercolorDabStamp([184, 174, 146], 61.7, 0.14);

      // 有机地质岩线边界（随高度和分形噪声自然蜿蜒，上坡岩石更早显露，谷底绿草更深入山脚）
      const getAlpineEdgeX = (y) => {
        const t = clamp((y - 420) / (h - 420), 0, 1);
        const diag = lerp(2760, 3140, Math.pow(t, 0.92));
        const strata = (fbm2D(4.2, t * 5.6 + 1.8, 3) - 0.5) * 140;
        return diag + strata;
      };

      // 1) 超宽柔和水彩底色渐晕（x = 2580 -> 3460 跨越 880px 柔和渗入，绝无竖向接缝！）
      const alpineBaseGrad = ctx.createLinearGradient(2580, 420, 3480, 620);
      alpineBaseGrad.addColorStop(0, 'rgba(136, 152, 144, 0)');
      alpineBaseGrad.addColorStop(0.28, 'rgba(142, 156, 152, 0.34)');
      alpineBaseGrad.addColorStop(0.62, 'rgba(154, 164, 174, 0.82)');
      alpineBaseGrad.addColorStop(1, '#9ba6b4');
      ctx.fillStyle = alpineBaseGrad;
      ctx.fillRect(2560, 140, w - 2550, h - 120);

      // 2) 东侧高寒山体自然纵向青灰深岩层底色（沿着有机岩线向右渐显）
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(getAlpineEdgeX(h + 20) + 220, h + 20);
      for (let y = h + 20; y >= 360; y -= 18) {
        ctx.lineTo(getAlpineEdgeX(y) + 95, y);
      }
      ctx.lineTo(w + 10, 140);
      ctx.lineTo(w + 10, h + 20);
      ctx.closePath();
      const rockDepthGrad = ctx.createLinearGradient(2960, 220, 4120, h);
      rockDepthGrad.addColorStop(0, 'rgba(174, 182, 192, 0.20)');
      rockDepthGrad.addColorStop(0.45, 'rgba(118, 132, 150, 0.42)');
      rockDepthGrad.addColorStop(1, 'rgba(66, 82, 104, 0.68)');
      ctx.fillStyle = rockDepthGrad;
      ctx.fill();
      ctx.restore();

      // 3) 核心：草坡 ↔ 雪山岩石【多层湿画水彩笔触晕染带】（~145 笔交错不规则水彩图章，像真水彩纸一样湿边互渗！）
      ctx.save();
      for (let i = 0; i < 145; i++) {
        const py = lerp(425, h + 10, hash1(i * 11.3 + 0.7));
        const edgeX = getAlpineEdgeX(py);
        // 在有机岩线左右 ±280px 宽带内自由撒落水彩笔触
        const spread = (hash1(i * 17.9 + 2.1) - 0.5) * 560;
        const px = edgeX + spread;
        const groundTop = this.sim.getGroundY(clamp(px, 0, w));
        if (py < groundTop - 16) continue;

        const normPos = clamp((spread + 280) / 560, 0, 1); // 0=偏西草坡侧, 1=偏东岩山侧
        const szW = 68 + hash1(i * 7.3) * 92;
        const szH = szW * (0.58 + hash1(i * 13.7) * 0.28);

        let stamp;
        if (normPos < 0.28) {
          stamp = i % 3 === 0 ? subalpineSageDab : i % 3 === 1 ? grassMidDab : alpineMossDab;
        } else if (normPos < 0.54) {
          stamp = i % 4 === 0 ? screeOchreDab : i % 4 === 1 ? alpineMossDab : i % 4 === 2 ? subalpineSageDab : rockWarmDab;
        } else if (normPos < 0.78) {
          stamp = i % 3 === 0 ? rockWarmDab : i % 3 === 1 ? screeOchreDab : rockMidDab;
        } else {
          stamp = i % 3 === 0 ? rockMidDab : i % 3 === 1 ? rockWarmDab : rockShadowDab;
        }

        // 中间地带略高透明度，两侧轻柔淡出
        const bell = Math.sin(normPos * Math.PI);
        ctx.globalAlpha = (0.20 + bell * 0.34) * (0.75 + hash1(i * 23.1) * 0.35);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(-0.22 + (hash1(i * 5.9) - 0.5) * 0.36);
        ctx.drawImage(stamp, -szW * 0.5, -szH * 0.5, szW, szH);
        ctx.restore();
      }
      ctx.globalAlpha = 1.0;

      // 4) 东侧高寒双峰与天池盆地的【水彩笔触光影塑形】（以柔和斜向水彩笔触簇取代硬边缘几何多边形！）
      // 4a) 西坡向阳暖花岗岩日光笔触晕染（围绕垭口 3040..3240、主峰西坡 3620..3940、东峰西坡 4030..4120）
      const sunlitZones = [
        { x0: 2940, x1: 3230, yOffMin: 4, yOffMax: 155, count: 24, alpha: 0.42 },
        { x0: 3580, x1: 3945, yOffMin: 4, yOffMax: 240, count: 36, alpha: 0.48 },
        { x0: 4015, x1: 4125, yOffMin: 4, yOffMax: 190, count: 16, alpha: 0.44 },
      ];
      for (let z = 0; z < sunlitZones.length; z++) {
        const zn = sunlitZones[z];
        for (let i = 0; i < zn.count; i++) {
          const px = lerp(zn.x0, zn.x1, hash1(z * 97 + i * 7.1));
          const gy = this.sim.getGroundY(px);
          const py = gy + lerp(zn.yOffMin, zn.yOffMax, Math.pow(hash1(z * 53 + i * 11.7), 0.85));
          const szW = 62 + hash1(z * 31 + i * 19.3) * 86;
          const szH = szW * 0.62;
          ctx.globalAlpha = zn.alpha * (0.65 + hash1(i * 3.7) * 0.45);
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(-0.42 + (hash1(i * 9.1) - 0.5) * 0.28);
          ctx.drawImage(i % 4 === 0 ? screeOchreDab : rockWarmDab, -szW * 0.5, -szH * 0.5, szW, szH);
          ctx.restore();
        }
      }

      // 4b) 东坡背光冷靛水彩阴影笔触晕染（主峰东崖 3940..4055、东卫峰背崖 4118..4200、天池西坎下影 3200..3340）
      const shadowZones = [
        { x0: 3200, x1: 3350, yOffMin: 18, yOffMax: 145, count: 16, alpha: 0.34 },
        { x0: 3940, x1: 4060, yOffMin: 10, yOffMax: 270, count: 24, alpha: 0.42 },
        { x0: 4118, x1: 4205, yOffMin: 10, yOffMax: 280, count: 20, alpha: 0.44 },
      ];
      for (let z = 0; z < shadowZones.length; z++) {
        const zn = shadowZones[z];
        for (let i = 0; i < zn.count; i++) {
          const px = lerp(zn.x0, zn.x1, hash1(z * 113 + i * 8.3));
          const gy = this.sim.getGroundY(px);
          const py = gy + lerp(zn.yOffMin, zn.yOffMax, hash1(z * 71 + i * 13.1));
          const szW = 58 + hash1(z * 41 + i * 17.7) * 82;
          const szH = szW * 0.68;
          ctx.globalAlpha = zn.alpha * (0.62 + hash1(i * 4.3) * 0.45);
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(0.32 + (hash1(i * 6.7) - 0.5) * 0.26);
          ctx.drawImage(i % 3 === 0 ? rockMidDab : rockShadowDab, -szW * 0.5, -szH * 0.5, szW, szH);
          ctx.restore();
        }
      }

      // 4c) 柔和点缀的高山地衣与苔藓水彩笔触（彻底取代原先两个生硬的绿椭圆！）
      const mossPatches = [
        { cx: 3060, cy: 520, rx: 145, ry: 55, count: 16 },
        { cx: 3640, cy: 465, rx: 95,  ry: 42, count: 12 },
        { cx: 3320, cy: 565, rx: 120, ry: 48, count: 10 },
      ];
      for (let m = 0; m < mossPatches.length; m++) {
        const mp = mossPatches[m];
        for (let i = 0; i < mp.count; i++) {
          const ang = hash1(m * 89 + i * 7.9) * Math.PI * 2;
          const dist = Math.pow(hash1(m * 47 + i * 13.3), 0.65);
          const px = mp.cx + Math.cos(ang) * mp.rx * dist;
          const py = mp.cy + Math.sin(ang) * mp.ry * dist;
          const sz = 36 + hash1(m * 29 + i * 5.3) * 44;
          ctx.globalAlpha = 0.24 + (1 - dist) * 0.24;
          ctx.drawImage(i % 2 === 0 ? alpineMossDab : subalpineSageDab, px - sz * 0.5, py - sz * 0.38, sz, sz * 0.74);
        }
      }
      ctx.globalAlpha = 1.0;

      // 5) 顺岩层走向的细腻干笔水彩石纹 + 克制钢笔岩棱细线
      ctx.lineCap = 'round';
      ctx.lineWidth = 1.15;
      for (let i = 0; i < 95; i++) {
        const rx = 2760 + hash1(i * 19.7) * 1410;
        const topY = this.sim.getGroundY(rx);
        const ry = lerp(topY + 12, h - 22, hash1(i * 29.1));
        const len = 14 + hash1(i * 7.7) * 26;
        const isHi = hash1(i * 11.3) > 0.58;
        ctx.strokeStyle = isHi ? 'rgba(244, 240, 228, 0.24)' : 'rgba(62, 76, 98, 0.22)';
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.quadraticCurveTo(rx + len * 0.5, ry - 4.5, rx + len, ry - 7.5);
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(64, 72, 92, 0.30)';
      ctx.lineWidth = 1.15;
      const cragLines = [
        [3932, 194, 3956, 395],
        [3932, 194, 3790, 355],
        [4115, 214, 4122, 410],
        [3740, 342, 3685, 495],
        [3140, 452, 3045, 575],
      ];
      for (let i = 0; i < cragLines.length; i++) {
        const [x1, y1, x2, y2] = cragLines[i];
        Art.drawInkLine(ctx, x1, y1, x2, y2, 0.95, 700 + i * 11);
      }

      // 6) 草岩过渡带散落的手绘青苔碎岩块与山坡草丛（自然衔接森林绿坡与高山乱石坡！）
      const screeRocks = [
        [2710, 566, 15, 7.5], [2768, 612, 18, 9.0], [2824, 542, 14, 7.0],
        [2858, 648, 21, 10.5], [2906, 584, 16, 8.0], [2952, 526, 15, 7.5],
        [2984, 672, 22, 11.0], [3038, 618, 18, 9.0], [3094, 548, 16, 8.2],
        [3142, 658, 20, 9.8], [3202, 594, 17, 8.5], [3268, 528, 15, 7.5],
      ];
      for (let i = 0; i < screeRocks.length; i++) {
        const [rx, ry, rw, rh] = screeRocks[i];
        if (ry < this.sim.getGroundY(rx) + 6) continue;
        // 柔和贴地青影
        ctx.fillStyle = 'rgba(46, 70, 62, 0.22)';
        ctx.beginPath();
        ctx.ellipse(rx + 2, ry + rh * 0.48, rw * 1.05, rh * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
        // 手绘石块
        const rg = ctx.createLinearGradient(rx - rw, ry - rh, rx + rw, ry + rh);
        rg.addColorStop(0, '#dcd5c6');
        rg.addColorStop(0.6, '#b4b2ac');
        rg.addColorStop(1, '#848b98');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(rx - rw, ry + rh * 0.2);
        ctx.lineTo(rx - rw * 0.68, ry - rh * 0.72);
        ctx.lineTo(rx + rw * 0.24, ry - rh * 0.92);
        ctx.lineTo(rx + rw * 0.96, ry + rh * 0.14);
        ctx.lineTo(rx + rw * 0.42, ry + rh * 0.65);
        ctx.lineTo(rx - rw * 0.56, ry + rh * 0.58);
        ctx.closePath();
        ctx.fill();
        // 顶部柔和青苔
        ctx.fillStyle = 'rgba(116, 156, 88, 0.68)';
        ctx.beginPath();
        ctx.ellipse(rx - rw * 0.16, ry - rh * 0.58, rw * 0.48, rh * 0.30, -0.18, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(72, 66, 60, 0.36)';
        ctx.lineWidth = 0.95;
        ctx.stroke();

        // 石旁冒出的两三笔高山野草
        ctx.strokeStyle = 'rgba(92, 134, 76, 0.58)';
        ctx.lineWidth = 1.2;
        for (let b = -1; b <= 1; b++) {
          ctx.beginPath();
          ctx.moveTo(rx - rw * 0.7 + b * 2.5, ry + rh * 0.45);
          ctx.quadraticCurveTo(rx - rw * 0.7 + b * 4.5, ry - 2, rx - rw * 0.7 + b * 6, ry - 6 - Math.abs(b) * 2);
          ctx.stroke();
        }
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

      // 4) 沙滩入海口的喇叭形湿沙冲刷滩涂
      const mouthX = 612;
      const mouthY = 804;
      const deltaSandGrad = ctx.createRadialGradient(mouthX, mouthY, 8, mouthX - 10, mouthY + 4, 62);
      deltaSandGrad.addColorStop(0, 'rgba(164, 140, 102, 0.54)');
      deltaSandGrad.addColorStop(0.55, 'rgba(182, 162, 124, 0.26)');
      deltaSandGrad.addColorStop(1, 'rgba(182, 162, 124, 0)');
      ctx.fillStyle = deltaSandGrad;
      ctx.beginPath();
      ctx.ellipse(mouthX - 6, mouthY + 2, 62, 28, -0.14, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // ---- E) 乡间小径（左段平滑弯下直抵木栈码头入口，右段接石桥通向村落与风车） ----
      const bLeftX = lm.bridgeX - 38;
      const bLeftY = bridgeBaseY + 14;
      const bRightX = lm.bridgeX + 38;
      const bRightY = bridgeBaseY + 14;

      // 左段路：从木栈码头东端入口(718, seaY - 9)自然爬坡连接石桥左桥头（彻底告别悬空圆头！）
      const pierEntryX = 720;
      const pierEntryY = seaY - 9;
      const traceLeftRoad = () => {
        ctx.beginPath();
        ctx.moveTo(pierEntryX, pierEntryY);
        ctx.bezierCurveTo(775, pierEntryY - 22, 855, this.sim.getGroundY(855) + 12, bLeftX, bLeftY);
      };

      const p2x = lm.cottageX,  p2y = this.sim.getGroundY(p2x) + 16;
      const p3x = lm.barnX,     p3y = this.sim.getGroundY(p3x) + 20;
      const p4x = lm.windmillX, p4y = this.sim.getGroundY(p4x) + 14;
      const p5x = 2040,         p5y = this.sim.getGroundY(p5x) + 24;
      const traceRightRoad = () => {
        ctx.beginPath();
        ctx.moveTo(bRightX, bRightY);
        ctx.quadraticCurveTo(1105, p2y + 18, p2x, p2y);
        ctx.quadraticCurveTo(1345, p2y + 24, p3x, p3y);
        ctx.quadraticCurveTo(1590, p4y + 22, p4x, p4y);
        ctx.quadraticCurveTo(1880, p4y + 24, p5x, p5y);
      };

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

      // ---- F) 次级前景起伏草丘（与沙滩边缘做同样柔和的左端收束） ----
      const knollPts = [];
      for (let x = 720; x <= w + 12; x += 14) {
        const cx = Math.min(w, x);
        knollPts.push({ x: cx, y: this.getFrontKnollY(cx) });
      }

      ctx.save();
      ctx.strokeStyle = 'rgba(40, 76, 66, 0.22)';
      ctx.lineWidth = 16;
      ctx.beginPath();
      Art.traceOrganicRidge(ctx, knollPts, true);
      ctx.stroke();

      const knollGrad = ctx.createLinearGradient(0, 740, 0, h);
      knollGrad.addColorStop(0, '#7cb660');
      knollGrad.addColorStop(0.42, '#4f8c56');
      knollGrad.addColorStop(1, '#2c5b49');

      Art.drawWetWashPath(
        ctx,
        (c) => {
          c.moveTo(720, h + 40);
          Art.traceOrganicRidge(c, knollPts, false);
          c.lineTo(w + 10, h + 40);
          c.closePath();
        },
        knollGrad,
        'rgba(186, 218, 122, 0.36)',
        2.0
      );

      // 前景草丘东段（x > 2680）轻染一层清透冷翠松岚水彩，与背景雪山岩坡和谐呼应
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(720, h + 40);
      Art.traceOrganicRidge(ctx, knollPts, false);
      ctx.lineTo(w + 10, h + 40);
      ctx.closePath();
      ctx.clip();
      const eastKnollWash = ctx.createLinearGradient(2680, 0, 3950, 0);
      eastKnollWash.addColorStop(0, 'rgba(66, 108, 102, 0)');
      eastKnollWash.addColorStop(0.55, 'rgba(74, 114, 112, 0.38)');
      eastKnollWash.addColorStop(1, 'rgba(72, 102, 116, 0.58)');
      ctx.fillStyle = eastKnollWash;
      ctx.fillRect(2680, 680, w - 2670, h - 660);
      ctx.restore();
      ctx.restore();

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
        { x: 768, y: seaY - 24, rx: 22, ry: 11, moss: true, seed: 1 },
        { x: 812, y: seaY - 32, rx: 18, ry: 9.5, moss: true, seed: 2 },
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

      // 白昼基色
      let topR = lerp(lerp(66, 74, t), 72, storm);
      let topG = lerp(lerp(122, 152, t), 94, storm);
      let topB = lerp(lerp(182, 212, t), 124, storm);

      let midR = lerp(lerp(136, 148, t), 124, storm);
      let midG = lerp(lerp(186, 206, t), 146, storm);
      let midB = lerp(lerp(222, 226, t), 168, storm);

      let botR = lerp(lerp(224, 254, t), 186, storm);
      let botG = lerp(lerp(236, 242, t), 198, storm);
      let botB = lerp(lerp(244, 212, t), 208, storm);

      // 叠入黄昏/破晓火烧云渐变（紫蓝天顶 -> 绯红珊瑚天腰 -> 暖金地平线）
      if (df > 0.01) {
        topR = lerp(topR, 82, df * 0.88);
        topG = lerp(topG, 74, df * 0.88);
        topB = lerp(topB, 134, df * 0.88);

        midR = lerp(midR, 228, df * 0.90);
        midG = lerp(midG, 132, df * 0.90);
        midB = lerp(midB, 118, df * 0.90);

        botR = lerp(botR, 255, df * 0.94);
        botG = lerp(botG, 198, df * 0.94);
        botB = lerp(botB, 128, df * 0.94);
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
      ctx.save();
      const mistStamp = this.cloudStamps.mistHalo;
      for (let i = 0; i < this.cirrusSeeds.length; i++) {
        const cs = this.cirrusSeeds[i];
        const cx = ((cs.x + this.sim.time * cs.speed) % (this.w + 260)) - 130;
        ctx.globalAlpha = cs.alpha * (1 - storm * 0.55);
        ctx.drawImage(mistStamp, cx - 78 * cs.sx, cs.y - 34 * cs.sy, 156 * cs.sx, 68 * cs.sy);
      }
      ctx.restore();
    }

    renderFarMountains(ctx) {
      ctx.drawImage(this.farMountainCache, 0, 0);
    }

    renderMidMountains(ctx) {
      ctx.drawImage(this.midMountainCache, 0, 0);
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
      ctx.drawImage(this.hillCache, 0, 0);

      // 3) 实时潮汐覆水层（涨潮时轻柔漫上湿沙滩与木桩，退潮时收缩显露潮间带！）
      ctx.save();
      const shallowGrad = ctx.createLinearGradient(460, seaY, 690 + tideShoreShift, seaY + 30);
      shallowGrad.addColorStop(0, nf > 0.4 ? 'rgba(34, 68, 108, 0.56)' : 'rgba(72, 166, 188, 0.46)');
      shallowGrad.addColorStop(0.62, nf > 0.4 ? 'rgba(56, 98, 142, 0.42)' : 'rgba(132, 218, 216, 0.38)');
      shallowGrad.addColorStop(1, 'rgba(196, 238, 226, 0)');
      ctx.fillStyle = shallowGrad;
      ctx.beginPath();
      ctx.moveTo(440, h + 20);
      ctx.lineTo(440, seaY);
      for (let y = seaY; y <= h + 20; y += 14) {
        ctx.lineTo(this.getShorelineX(y) + 26 + tideShoreShift, y);
      }
      ctx.closePath();
      ctx.fill();

      // 4) 手绘海面波光、太阳碎金反光与星夜银白月光海道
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

      if (nf < 0.65 && this.sim.sun.x < 960) {
        const rx = clamp(this.sim.sun.x, 80, 560);
        const reflVis = 1 - nf * 1.4;
        for (let k = 0; k < 9; k++) {
          const y = seaY + 9 + k * 14;
          const rw = (42 - k * 3.6) + Math.sin(t * 3.6 + k * 1.3) * 8;
          ctx.fillStyle = df > 0.25
            ? `rgba(255, 198, 122, ${((0.52 - k * 0.045) * reflVis).toFixed(2)})`
            : `rgba(255, 244, 190, ${((0.45 - k * 0.04) * reflVis).toFixed(2)})`;
          ctx.beginPath();
          ctx.ellipse(rx + Math.sin(t * 2.0 + k) * 6, y, Math.max(6, rw), 2.3, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 星夜珍珠明月投射在海湾上的碎银波光！
      if (nf > 0.22 && this.sim.moon.x < 1200) {
        const mrx = clamp(this.sim.moon.x * 0.56, 70, 540);
        const mVis = smoothstep(0.22, 0.72, nf);
        for (let k = 0; k < 10; k++) {
          const y = seaY + 8 + k * 15;
          const rw = (38 - k * 3.1) + Math.sin(t * 2.8 + k * 1.4) * 7;
          ctx.fillStyle = `rgba(228, 240, 255, ${((0.50 - k * 0.042) * mVis).toFixed(2)})`;
          ctx.beginPath();
          ctx.ellipse(mrx + Math.sin(t * 1.7 + k) * 6, y, Math.max(5, rw), 2.1, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 5) 随潮汐伸缩的柔和分段蕾丝拍岸浪花
      const surfShift = Math.sin(t * 1.8) * 5.5 + tideShoreShift;
      const surfAlpha = 0.44 + 0.22 * (Math.sin(t * 1.8) * 0.5 + 0.5);
      ctx.strokeStyle = nf > 0.5
        ? `rgba(196, 224, 248, ${(surfAlpha * 0.40).toFixed(3)})`
        : `rgba(250, 254, 252, ${(surfAlpha * 0.45).toFixed(3)})`;
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      for (let y = seaY + 2; y <= h + 8; y += 12) {
        const x = this.getShorelineX(y) + surfShift + Math.sin(y * 0.06 + t * 2.4) * 2.2;
        if (y === seaY + 2) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      ctx.strokeStyle = nf > 0.5
        ? `rgba(226, 242, 255, ${(surfAlpha * 0.78).toFixed(3)})`
        : `rgba(255, 255, 253, ${(surfAlpha * 0.85).toFixed(3)})`;
      ctx.lineWidth = 1.9;
      ctx.setLineDash([14, 10, 6, 12]);
      ctx.lineDashOffset = t * 6;
      ctx.stroke();
      ctx.setLineDash([]);

      const backShift = Math.sin(t * 1.8 - 1.4) * 5.5 - 15 + tideShoreShift;
      ctx.strokeStyle = nf > 0.5 ? 'rgba(186, 214, 246, 0.26)' : 'rgba(244, 253, 252, 0.28)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([18, 16]);
      ctx.beginPath();
      for (let y = seaY + 14; y <= h + 8; y += 14) {
        const x = this.getShorelineX(y) + backShift;
        if (y === seaY + 14) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // 6) 河流入海口向外扩散的 2 圈柔和淡水汇海弧形波纹
      const em = this.estuaryMouth;
      for (let r = 0; r < 2; r++) {
        const phase = (t * 0.42 + r * 0.5) % 1;
        const rad = 14 + phase * 36;
        const a = Math.sin(phase * Math.PI) * 0.45;
        ctx.strokeStyle = `rgba(246, 254, 253, ${a.toFixed(3)})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(em.x - phase * 16, em.y + phase * 4, rad * 0.65, rad, 0.12, Math.PI * 0.58, Math.PI * 1.42);
        ctx.stroke();
      }
      ctx.restore();

      // 7) 动态干暖 / 寒霜滤镜 + 云朵流动地面投影
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(645, h + 20);
      ctx.lineTo(710, this.sim.getGroundY(710));
      for (let x = 720; x <= w; x += 20) {
        ctx.lineTo(x, this.sim.getGroundY(x));
      }
      ctx.lineTo(w, h + 20);
      ctx.closePath();
      ctx.clip();

      const temp = this.sim.temperature;
      if (temp > 0.68) {
        const k = clamp((temp - 0.68) / 0.28, 0, 1);
        ctx.fillStyle = `rgba(226, 174, 78, ${(k * 0.24).toFixed(3)})`;
        ctx.fillRect(640, 150, w - 630, h - 130);
      } else if (temp < 0.34) {
        const k = clamp((0.34 - temp) / 0.22, 0, 1);
        ctx.fillStyle = `rgba(222, 240, 254, ${(k * 0.32).toFixed(3)})`;
        ctx.fillRect(640, 150, w - 630, h - 130);
      }

      const sunOffsetX = (w * 0.5 - this.sim.sun.x) * 0.14;
      for (let i = 0; i < this.sim.clouds.length; i++) {
        const c = this.sim.clouds[i];
        const sx = c.x + sunOffsetX;
        const sy = this.sim.getGroundY(sx) + 42;
        const rx = c.radius * 1.75;
        const ry = 30;
        const g = ctx.createRadialGradient(sx, sy, 4, sx, sy, rx);
        g.addColorStop(0, 'rgba(38, 68, 86, 0.20)');
        g.addColorStop(1, 'rgba(38, 68, 86, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    renderClouds(ctx) {
      const clouds = this.sim.clouds;
      const df = this.sim.duskFactor;
      const nf = this.sim.nightFactor;
      // 夜晚云朵自动改朝月亮受光！
      const lightSrc = nf > 0.5 ? this.sim.moon : this.sim.sun;
      const st = this.cloudStamps;

      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i];
        const r = c.radius;
        const storm = clamp((c.moisture - 0.55) / 0.65, 0, 1);

        const sdx = lightSrc.x - c.x;
        const sdy = lightSrc.y - c.y;
        const sDist = Math.hypot(sdx, sdy) || 1;
        const lx = clamp(sdx / sDist, -1, 1);
        const ly = clamp(sdy / sDist, -1, 0.25);

        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.scale(c.squashX, c.squashY);

        ctx.globalAlpha = 0.28 * (1 - storm * 0.45) * (1 - nf * 0.55);
        ctx.drawImage(st.mistHalo, -r * 1.55, -r * 1.05, r * 3.1, r * 2.1);

        // Pass 2: 云底阴影（白昼靛蓝 / 黄昏紫霞 / 星夜深蓝）
        const shadowStamp = nf > 0.5 ? st.nightShadow : df > 0.45 ? st.duskViolet : storm > 0.45 ? st.shadowStorm : st.shadowSunny;
        ctx.globalAlpha = 0.86;
        for (let p = 0; p < c.puffs.length; p++) {
          const pf = c.puffs[p];
          if (pf.tier > 1) continue;
          const sz = pf.r * r * 2.55;
          const px = pf.ox * r - lx * r * 0.09;
          const py = pf.oy * r + r * 0.14;
          ctx.drawImage(shadowStamp, px - sz * 0.5, py - sz * 0.5, sz, sz);
        }

        // Pass 3: 云腹过渡（黄昏时染上绝美火烧云珊瑚橘！）
        const midStamp = nf > 0.55 ? st.nightShadow : st.midWarm;
        ctx.globalAlpha = lerp(0.92, 0.78, storm) * (1 - df * 0.25);
        for (let p = 0; p < c.puffs.length; p++) {
          const pf = c.puffs[p];
          const sz = pf.r * r * 2.42;
          const px = pf.ox * r;
          const py = pf.oy * r + r * 0.04;
          ctx.drawImage(midStamp, px - sz * 0.5, py - sz * 0.5, sz, sz);
        }

        // 黄昏火烧云专属珊瑚霞光渲染层
        if (df > 0.08 && nf < 0.75) {
          ctx.globalAlpha = df * (1 - nf * 0.8) * (0.86 - storm * 0.30);
          for (let p = 0; p < c.puffs.length; p++) {
            const pf = c.puffs[p];
            const sz = pf.r * r * 2.38;
            const px = pf.ox * r + lx * r * 0.06;
            const py = pf.oy * r + r * 0.08;
            ctx.drawImage(st.duskFlame, px - sz * 0.5, py - sz * 0.5, sz, sz);
          }
        }

        // Pass 4: 云顶受光面（白昼奶油白 / 星夜银月白）
        const topStamp = nf > 0.5 ? st.nightSilver : st.brightTop;
        ctx.globalAlpha = lerp(0.96, 0.62, storm) * (nf > 0.5 ? 0.78 : (1 - df * 0.35));
        for (let p = 0; p < c.puffs.length; p++) {
          const pf = c.puffs[p];
          if (pf.tier === 0) continue;
          const sz = pf.r * r * 2.25;
          const px = pf.ox * r + lx * r * 0.11;
          const py = pf.oy * r + ly * r * 0.09 - r * 0.04;
          ctx.drawImage(topStamp, px - sz * 0.5, py - sz * 0.5, sz, sz);
        }

        // Pass 5: 迎光云冠金边（黄昏时爆发炽烈火烧金边！）
        const rimStamp = df > 0.25 && nf < 0.6 ? st.duskGold : nf > 0.5 ? st.nightSilver : st.rimGold;
        ctx.globalAlpha = (df > 0.25 ? 0.85 : 0.65) * (1 - storm * 0.60);
        for (let p = 0; p < c.puffs.length; p++) {
          const pf = c.puffs[p];
          if (pf.tier < 2) continue;
          const sz = pf.r * r * 1.78;
          const px = pf.ox * r + lx * r * 0.17;
          const py = pf.oy * r + ly * r * 0.14 - r * 0.09;
          ctx.drawImage(rimStamp, px - sz * 0.5, py - sz * 0.5, sz, sz);
        }

        ctx.globalAlpha = 1.0;
        if (c.grabbed || c.squeezing) {
          ctx.strokeStyle = c.squeezing ? 'rgba(130, 214, 245, 0.80)' : 'rgba(255, 250, 232, 0.65)';
          ctx.lineWidth = 1.8;
          ctx.setLineDash([5, 6]);
          ctx.beginPath();
          ctx.ellipse(0, 0, r * 1.32, r * 0.85, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.restore();
      }
    }

    renderPaperOverlay(ctx, viewW, viewH) {
      ctx.save();
      if (this.paperPattern) {
        ctx.globalCompositeOperation = 'multiply';
        ctx.globalAlpha = 0.26;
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
