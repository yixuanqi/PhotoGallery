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
        mistHalo: Art.createWatercolorDabStamp([255, 252, 246], 15.1, 0.02),
      };

      this.farMountainCache = document.createElement('canvas');
      this.midMountainCache = document.createElement('canvas');
      this.hillCache = document.createElement('canvas');
      this.creekPts = [];
      this.estuaryMouth = { x: 598, y: 806 };

      this.cirrusSeeds = [];
      for (let i = 0; i < 14; i++) {
        this.cirrusSeeds.push({
          x: 120 + i * 205 + (hash1(i * 4.7) - 0.5) * 90,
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
      const seaY = this.sim.getSeaY();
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
      const seaY = this.sim.getSeaY();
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
      const swell1 = Math.exp(-Math.pow((nx - 0.44) / 0.16, 2)) * 78;
      const swell2 = Math.exp(-Math.pow((nx - 0.72) / 0.18, 2)) * 96;
      const swell3 = Math.exp(-Math.pow((nx - 0.96) / 0.16, 2)) * 145;
      const ripple = (fbm2D(nx * 7.5 + 2.1, 1.4, 2) - 0.5) * 20;
      const base = lerp(h + 24, 882, smoothRise);
      return base - (swell1 + swell2 + swell3) * smoothRise + ripple * smoothRise;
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
          if (nx < 0.08) return 745;
          const t = (nx - 0.08) / 0.92;
          return 720 - Math.sin(t * Math.PI * 1.05) * 215 - Math.sin(t * Math.PI * 2.6 + 0.5) * 58 - t * 140;
        },
      });

      this.bakeMountainLayer(this.midMountainCache, {
        seed: 8.7,
        topY: 400,
        noiseFreq: 6.2,
        noiseAmp: 26,
        topColor: 'rgba(102, 152, 150, 0.80)',
        midColor: 'rgba(138, 184, 168, 0.74)',
        botColor: 'rgba(206, 226, 208, 0.44)',
        wetEdge: 'rgba(84, 132, 128, 0.24)',
        mistAlpha: 0.42,
        profile: (nx) => {
          if (nx < 0.14) return 755;
          const t = (nx - 0.14) / 0.86;
          return 735 - Math.sin(t * Math.PI * 1.25) * 145 - Math.cos(t * Math.PI * 3.1) * 32 - t * 125;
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
      const seaY = this.sim.getSeaY();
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

      // 干笔顺坡水彩草纹
      ctx.lineWidth = 1.3;
      for (let i = 0; i < 240; i++) {
        const gx = 720 + hash1(i * 19.1) * (w - 740);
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
      ctx.restore(); // <--- 结束主草坡裁剪！以下所有元素均跨越草沙边界，绝不被硬切！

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

      // ---- D) 统一地形轮廓剪裁内的渐宽山溪与入海河口（上游严丝合缝藏于山脊线内绝不穿模，下游畅通穿沙入海！） ----
      const bridgeBaseY = this.sim.getGroundY(lm.bridgeX);
      const creekPts = [
        { x: lm.bridgeX + 26, y: this.sim.getGroundY(lm.bridgeX + 26) + 2 }, // 紧贴山脊内侧源头弯道（绝不探出山顶！）
        { x: lm.bridgeX + 12, y: bridgeBaseY + 10 },
        { x: lm.bridgeX,      y: bridgeBaseY + 24 },
        { x: lm.bridgeX - 54, y: bridgeBaseY + 52 },
        { x: 830,             y: 774 },
        { x: 725,             y: 786 }, // 自然穿过草沙交界
        { x: 648,             y: 798 }, // 切穿暖沙滩
        { x: 586,             y: 808 }, // 汇入海湾浅滩浪花！
      ];
      this.creekPts = creekPts;
      this.estuaryMouth = { x: 598, y: 806 };

      // 构造覆盖“海面 + 沙滩 + 草坡”的统一地形外轮廓剪裁：左通大海，上严锁坡脊！
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, h + 40);
      ctx.lineTo(0, seaY - 2);
      ctx.lineTo(626, seaY - 2);
      Art.traceOrganicRidge(ctx, beachTopPts.filter((p) => p.x <= 716), false);
      Art.traceOrganicRidge(ctx, mainPts, false);
      ctx.lineTo(w + 10, h + 40);
      ctx.closePath();
      ctx.clip();

      // 辅助：沿溪流中心点列构建【上游窄 -> 下游宽】的自然透视渐宽多边形，彻底消灭圆头香肠穿模！
      const drawTaperedChannel = (pts, widths, fillStyle) => {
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
      };

      // 1) 上游草坡段渐宽凹岸湿影（从坡脊 10px 渐宽至 32px）
      const grassCreekPts = creekPts.slice(0, 6);
      drawTaperedChannel(grassCreekPts, [11, 18, 28, 32, 34, 30], 'rgba(48, 86, 62, 0.34)');

      // 2) 全程渐宽暖砂卵石河床（从坡脊 8px 渐宽至沙滩入海口 30px）
      drawTaperedChannel(creekPts, [8, 14, 21, 24, 25, 25, 28, 36], 'rgba(188, 166, 126, 0.80)');

      // 3) 沙滩入海口的喇叭形湿沙冲刷滩涂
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

      // 4) 清透水彩溪水主河道（上游细窄 5px -> 穿桥 14px -> 入海 24px 柔化渐隐）
      const creekGrad = ctx.createLinearGradient(creekPts[0].x, creekPts[0].y, creekPts[7].x, creekPts[7].y);
      creekGrad.addColorStop(0, '#96dce0');
      creekGrad.addColorStop(0.45, '#66becb');
      creekGrad.addColorStop(0.84, '#52b2c4');
      creekGrad.addColorStop(1, 'rgba(78, 174, 194, 0.22)');
      drawTaperedChannel(creekPts, [5, 9.5, 14, 15.5, 16.5, 17, 19, 25], creekGrad);

      // 5) 喇叭形透明水彩入海口羽流
      ctx.globalAlpha = 0.76;
      ctx.drawImage(creekWaterDab, 566, 774, 96, 56);
      ctx.globalAlpha = 0.50;
      ctx.drawImage(creekWaterDab, 540, 770, 88, 66);
      ctx.globalAlpha = 1.0;

      // 6) 溪口两岸与源头弯道零星清透卵石
      ctx.fillStyle = 'rgba(154, 146, 132, 0.78)';
      const mouthPebbles = [
        [720, 770, 5.5, 3.2], [706, 774, 4.2, 2.5], [716, 800, 6.0, 3.4],
        [684, 806, 4.8, 2.8], [666, 782, 4.5, 2.4],
      ];
      for (let i = 0; i < mouthPebbles.length; i++) {
        const [px, py, rx, ry] = mouthPebbles[i];
        ctx.beginPath();
        ctx.ellipse(px, py, rx, ry, 0.15, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore(); // 结束统一地形剪裁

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

      const topR = lerp(lerp(66, 74, t), 72, storm) | 0;
      const topG = lerp(lerp(122, 152, t), 94, storm) | 0;
      const topB = lerp(lerp(182, 212, t), 124, storm) | 0;

      const midR = lerp(lerp(136, 148, t), 124, storm) | 0;
      const midG = lerp(lerp(186, 206, t), 146, storm) | 0;
      const midB = lerp(lerp(222, 226, t), 168, storm) | 0;

      const botR = lerp(lerp(224, 254, t), 186, storm) | 0;
      const botG = lerp(lerp(236, 242, t), 198, storm) | 0;
      const botB = lerp(lerp(244, 212, t), 208, storm) | 0;

      const grad = ctx.createLinearGradient(0, 0, 0, viewH * 0.85);
      grad.addColorStop(0, `rgb(${topR}, ${topG}, ${topB})`);
      grad.addColorStop(0.44, `rgb(${midR}, ${midG}, ${midB})`);
      grad.addColorStop(1, `rgb(${botR}, ${botG}, ${botB})`);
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
      const t = this.sim.time;
      ctx.save();

      const glowR = s.r * (s.grabbed ? 5.6 : 4.6);
      const grad = ctx.createRadialGradient(s.x, s.y, s.r * 0.2, s.x, s.y, glowR);
      grad.addColorStop(0, 'rgba(255, 250, 222, 0.94)');
      grad.addColorStop(0.24, 'rgba(255, 226, 152, 0.44)');
      grad.addColorStop(0.56, 'rgba(255, 212, 138, 0.14)');
      grad.addColorStop(1, 'rgba(255, 212, 138, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(s.x, s.y, glowR, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(s.x, s.y);
      ctx.rotate(t * 0.06);
      ctx.strokeStyle = 'rgba(255, 246, 206, 0.28)';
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
      core.addColorStop(0, '#fffef6');
      core.addColorStop(0.75, '#fff3c6');
      core.addColorStop(1, '#f7d688');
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

      // 1) 澄澈碧海铺底
      const seaGrad = ctx.createLinearGradient(0, seaY, 0, h);
      seaGrad.addColorStop(0, '#7cd1d6');
      seaGrad.addColorStop(0.24, '#4eaec2');
      seaGrad.addColorStop(0.66, '#317ea0');
      seaGrad.addColorStop(1, '#205778');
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

      // 3) 沿真实湾弧水岸线的半透明翡翠浅水过渡层（柔化浸水沙滩与海面）
      ctx.save();
      const shallowGrad = ctx.createLinearGradient(460, seaY, 690, seaY + 30);
      shallowGrad.addColorStop(0, 'rgba(72, 166, 188, 0.42)');
      shallowGrad.addColorStop(0.58, 'rgba(132, 218, 216, 0.34)');
      shallowGrad.addColorStop(1, 'rgba(196, 238, 226, 0)');
      ctx.fillStyle = shallowGrad;
      ctx.beginPath();
      ctx.moveTo(440, h + 20);
      ctx.lineTo(440, seaY);
      for (let y = seaY; y <= h + 20; y += 16) {
        ctx.lineTo(this.getShorelineX(y) + 28, y);
      }
      ctx.closePath();
      ctx.fill();

      // 4) 手绘海面波光与太阳碎金反光
      ctx.lineCap = 'round';
      for (let k = 0; k < 20; k++) {
        const y = seaY + 14 + k * ((h - seaY - 18) / 20);
        const maxX = this.getShorelineX(y) - 48;
        const x = ((hash1(k * 7.7) * maxX + t * (5.5 + (k % 3) * 2.8)) % Math.max(120, maxX));
        const len = 22 + hash1(k * 3.9) * 36;
        ctx.strokeStyle = k % 2 === 0 ? 'rgba(246, 254, 252, 0.30)' : 'rgba(26, 72, 98, 0.15)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + len * 0.5, y - 2.0, x + len, y);
        ctx.stroke();
      }

      if (this.sim.sun.x < 920) {
        const rx = clamp(this.sim.sun.x, 80, 560);
        for (let k = 0; k < 9; k++) {
          const y = seaY + 9 + k * 14;
          const rw = (40 - k * 3.6) + Math.sin(t * 3.6 + k * 1.3) * 8;
          ctx.fillStyle = `rgba(255, 244, 190, ${(0.45 - k * 0.04).toFixed(2)})`;
          ctx.beginPath();
          ctx.ellipse(rx + Math.sin(t * 2.0 + k) * 6, y, Math.max(6, rw), 2.2, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 5) 柔和分段蕾丝拍岸浪花（紧贴真实水岸线呼吸起伏，告别生硬白实线！）
      const surfShift = Math.sin(t * 1.8) * 5.5;
      const surfAlpha = 0.44 + 0.22 * (Math.sin(t * 1.8) * 0.5 + 0.5);
      // 柔和宽羽化泡沫晕
      ctx.strokeStyle = `rgba(250, 254, 252, ${(surfAlpha * 0.45).toFixed(3)})`;
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      for (let y = seaY + 2; y <= h + 8; y += 12) {
        const x = this.getShorelineX(y) + surfShift + Math.sin(y * 0.06 + t * 2.4) * 2.2;
        if (y === seaY + 2) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // 细碎断续白沫浪纹
      ctx.strokeStyle = `rgba(255, 255, 253, ${(surfAlpha * 0.85).toFixed(3)})`;
      ctx.lineWidth = 1.9;
      ctx.setLineDash([14, 10, 6, 12]);
      ctx.lineDashOffset = t * 6;
      ctx.stroke();
      ctx.setLineDash([]);

      // 退潮第二道极淡回浪涟漪
      const backShift = Math.sin(t * 1.8 - 1.4) * 5.5 - 15;
      ctx.strokeStyle = 'rgba(244, 253, 252, 0.28)';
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
        ctx.fillRect(640, 380, w - 630, h - 350);
      } else if (temp < 0.34) {
        const k = clamp((0.34 - temp) / 0.22, 0, 1);
        ctx.fillStyle = `rgba(222, 240, 254, ${(k * 0.32).toFixed(3)})`;
        ctx.fillRect(640, 380, w - 630, h - 350);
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
      const sun = this.sim.sun;
      const st = this.cloudStamps;

      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i];
        const r = c.radius;
        const storm = clamp((c.moisture - 0.55) / 0.65, 0, 1);

        const sdx = sun.x - c.x;
        const sdy = sun.y - c.y;
        const sDist = Math.hypot(sdx, sdy) || 1;
        const lx = clamp(sdx / sDist, -1, 1);
        const ly = clamp(sdy / sDist, -1, 0.25);

        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.scale(c.squashX, c.squashY);

        ctx.globalAlpha = 0.28 * (1 - storm * 0.45);
        ctx.drawImage(st.mistHalo, -r * 1.55, -r * 1.05, r * 3.1, r * 2.1);

        const shadowStamp = storm > 0.45 ? st.shadowStorm : st.shadowSunny;
        ctx.globalAlpha = 0.86;
        for (let p = 0; p < c.puffs.length; p++) {
          const pf = c.puffs[p];
          if (pf.tier > 1) continue;
          const sz = pf.r * r * 2.55;
          const px = pf.ox * r - lx * r * 0.09;
          const py = pf.oy * r + r * 0.14;
          ctx.drawImage(shadowStamp, px - sz * 0.5, py - sz * 0.5, sz, sz);
        }

        ctx.globalAlpha = lerp(0.92, 0.78, storm);
        for (let p = 0; p < c.puffs.length; p++) {
          const pf = c.puffs[p];
          const sz = pf.r * r * 2.42;
          const px = pf.ox * r;
          const py = pf.oy * r + r * 0.04;
          ctx.drawImage(st.midWarm, px - sz * 0.5, py - sz * 0.5, sz, sz);
        }

        ctx.globalAlpha = lerp(0.96, 0.62, storm);
        for (let p = 0; p < c.puffs.length; p++) {
          const pf = c.puffs[p];
          if (pf.tier === 0) continue;
          const sz = pf.r * r * 2.25;
          const px = pf.ox * r + lx * r * 0.11;
          const py = pf.oy * r + ly * r * 0.09 - r * 0.04;
          ctx.drawImage(st.brightTop, px - sz * 0.5, py - sz * 0.5, sz, sz);
        }

        ctx.globalAlpha = 0.65 * (1 - storm * 0.65);
        for (let p = 0; p < c.puffs.length; p++) {
          const pf = c.puffs[p];
          if (pf.tier < 2) continue;
          const sz = pf.r * r * 1.72;
          const px = pf.ox * r + lx * r * 0.17;
          const py = pf.oy * r + ly * r * 0.14 - r * 0.09;
          ctx.drawImage(st.rimGold, px - sz * 0.5, py - sz * 0.5, sz, sz);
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
