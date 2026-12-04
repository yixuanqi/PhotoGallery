// sceneryRenderer.js — v0.5.2 清透吉卜力水彩绘本中近景层（干净明快手绘建筑/石桥/码头 / 优雅麦浪 / 顺坡入海溪流）
(function (global) {
  'use strict';

  const Art = global.WeatherValley.ArtKit;
  const { clamp, lerp, smoothstep, hash1, PALETTE } = Art;

  class SceneryRenderer {
    constructor(sim, backdrop) {
      this.sim = sim;
      this.backdrop = backdrop;
      this.w = sim.w;
      this.h = sim.h;

      // 预烘焙清透干净的水彩-水粉建筑、码头、石桥与分形树木图章
      this.treeSprites = this.bakeFractalTreeSprites();
      this.cottageSprite = this.bakeCottageSprite();
      this.barnSprite = this.bakeBarnSprite();
      this.windmillSprite = this.bakeWindmillSprite();
      this.pierSprite = this.bakePierSprite();
      this.bridgeSprite = this.bakeBridgeSprite();

      this.fgTufts = [];
      this.fgFlowers = [];
      this.fgBushes = [];
      this.buildForegroundDetails();
    }

    resize() {}

    /** 辅助：极细微手绘温润多边形（克制抖动 0.45px，既有钢笔手绘感又保持画面干净利落） */
    traceHandPoly(ctx, pts, wobble = 0.45, seed = 1) {
      if (pts.length < 2) return;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const steps = Math.max(2, Math.min(6, Math.round(dist / 16)));
        for (let s = 1; s <= steps; s++) {
          const f = s / steps;
          const j = s === steps ? 0 : wobble;
          const jx = (hash1(seed + i * 31 + s * 7.1) - 0.5) * j * 2;
          const jy = (hash1(seed + i * 31 + s * 11.9) - 0.5) * j * 2;
          ctx.lineTo(lerp(a[0], b[0], f) + jx, lerp(a[1], b[1], f) + jy);
        }
      }
      ctx.closePath();
    }

    /** 1. 预烘焙清透吉卜力风红瓦农舍（明净象牙白墙 + 通透靛紫屋檐投影 + 细画陶瓦片与青藤，彻底告别脏污色斑） */
    bakeCottageSprite() {
      const W = 220;
      const H = 186;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const ctx = c.getContext('2d');
      const cx = 112;
      const by = 152;
      const ink = 'rgba(84, 58, 42, 0.62)';

      // 1) 柔和清透草地投影（贴地暖绿冷影，不显灰脏）
      const shGrad = ctx.createRadialGradient(cx + 6, by + 3, 12, cx + 6, by + 3, 56);
      shGrad.addColorStop(0, 'rgba(46, 82, 58, 0.28)');
      shGrad.addColorStop(1, 'rgba(46, 82, 58, 0)');
      ctx.fillStyle = shGrad;
      ctx.beginPath();
      ctx.ellipse(cx + 6, by + 3, 56, 13, 0, 0, Math.PI * 2);
      ctx.fill();

      // 2) 左侧整洁的乡村木篱笆
      ctx.save();
      ctx.lineCap = 'round';
      for (let k = 0; k < 5; k++) {
        const fx = cx - 76 + k * 9.5;
        ctx.strokeStyle = '#7e593b';
        ctx.lineWidth = 2.6;
        Art.drawInkLine(ctx, fx, by + 2, fx, by - 13, 0.35, 100 + k);
        // 篱笆柱向阳亮丝
        ctx.strokeStyle = 'rgba(235, 208, 166, 0.55)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(fx - 0.8, by + 1);
        ctx.lineTo(fx - 0.8, by - 12);
        ctx.stroke();
      }
      ctx.strokeStyle = '#8b6342';
      ctx.lineWidth = 2.1;
      Art.drawInkLine(ctx, cx - 80, by - 9, cx - 35, by - 9, 0.35, 112);
      Art.drawInkLine(ctx, cx - 80, by - 3.5, cx - 35, by - 3.5, 0.35, 113);
      ctx.restore();

      // 3) 整洁石砌烟囱（逐块细画浅暖石灰岩砖块）
      ctx.save();
      const chGrad = ctx.createLinearGradient(cx + 12, by - 78, cx + 26, by - 78);
      chGrad.addColorStop(0, '#ddd4c4');
      chGrad.addColorStop(0.62, '#c5bba9');
      chGrad.addColorStop(1, '#9c968e');
      ctx.fillStyle = chGrad;
      this.traceHandPoly(ctx, [[cx + 13, by - 78], [cx + 26, by - 78], [cx + 27, by - 38], [cx + 13, by - 38]], 0.4, 120);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.05;
      ctx.stroke();

      // 烟囱砖缝细线
      ctx.strokeStyle = 'rgba(96, 82, 68, 0.34)';
      ctx.lineWidth = 0.8;
      for (let ry = by - 71; ry <= by - 46; ry += 6.5) {
        ctx.beginPath();
        ctx.moveTo(cx + 13.5, ry);
        ctx.lineTo(cx + 26, ry);
        ctx.stroke();
      }
      // 烟囱檐帽
      ctx.fillStyle = '#8e8478';
      this.traceHandPoly(ctx, [[cx + 10.5, by - 81], [cx + 28.5, by - 81], [cx + 28, by - 76.5], [cx + 11, by - 76.5]], 0.35, 125);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.0;
      ctx.stroke();
      ctx.restore();

      // 4) 明净象牙白灰泥墙体（左亮右柔暖阴影，绝无灰黑脏斑！）
      const wallPoly = [[cx - 37, by + 2], [cx - 38, by - 41], [cx + 38, by - 41], [cx + 37, by + 2]];
      ctx.save();
      this.traceHandPoly(ctx, wallPoly, 0.45, 140);
      const wallGrad = ctx.createLinearGradient(cx - 38, by - 41, cx + 38, by + 2);
      wallGrad.addColorStop(0, '#fffdf6');
      wallGrad.addColorStop(0.58, '#faf2e1');
      wallGrad.addColorStop(1, '#e8dcc6');
      ctx.fillStyle = wallGrad;
      ctx.fill();
      ctx.clip();

      // 屋檐下【一道干干净净的通透冷紫蓝斜影】（吉卜力日光建筑的灵魂！）
      const eaveGrad = ctx.createLinearGradient(0, by - 41, 0, by - 27);
      eaveGrad.addColorStop(0, 'rgba(98, 108, 144, 0.28)');
      eaveGrad.addColorStop(1, 'rgba(98, 108, 144, 0.04)');
      ctx.fillStyle = eaveGrad;
      ctx.beginPath();
      ctx.moveTo(cx - 40, by - 41);
      ctx.lineTo(cx + 40, by - 41);
      ctx.lineTo(cx + 40, by - 25);
      ctx.lineTo(cx - 40, by - 31);
      ctx.closePath();
      ctx.fill();

      // 整洁石砌底座（细画错落基石块，而非灰斑点）
      ctx.fillStyle = '#c4baa8';
      ctx.fillRect(cx - 39, by - 5.5, 78, 8);
      ctx.strokeStyle = 'rgba(94, 82, 68, 0.35)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(cx - 38, by - 5.5);
      ctx.lineTo(cx + 38, by - 5.5);
      for (let sx = cx - 28; sx <= cx + 28; sx += 11.5) {
        ctx.moveTo(sx, by - 5.5);
        ctx.lineTo(sx, by + 2);
      }
      ctx.stroke();

      // 露木梁柱（干净温暖橡木色）
      ctx.strokeStyle = '#8b603e';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(cx - 36.5, by - 5.5); ctx.lineTo(cx - 37.5, by - 40);
      ctx.moveTo(cx + 36.5, by - 5.5); ctx.lineTo(cx + 37.5, by - 40);
      ctx.moveTo(cx - 37, by - 21); ctx.lineTo(cx + 37, by - 21);
      ctx.stroke();
      ctx.restore();

      // 墙体细腻暖棕外轮廓
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.1;
      this.traceHandPoly(ctx, wallPoly, 0.45, 140);
      ctx.stroke();

      // 5) 左侧清新精致的常春藤叶蔓（一片片清透小绿叶 + 几点小红花，不再糊成绿泥）
      ctx.save();
      ctx.strokeStyle = 'rgba(72, 122, 66, 0.72)';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(cx - 34, by - 2);
      ctx.quadraticCurveTo(cx - 35, by - 18, cx - 25, by - 34);
      ctx.stroke();
      const leaves = [
        [-35, -6, -0.5], [-31, -10, 0.4], [-35, -16, -0.6],
        [-31, -21, 0.5], [-34, -27, -0.4], [-28, -31, 0.3], [-24, -34, -0.2],
      ];
      for (let i = 0; i < leaves.length; i++) {
        const [lx, ly, ang] = leaves[i];
        ctx.fillStyle = i % 2 === 0 ? '#68a856' : '#8bc462';
        ctx.beginPath();
        ctx.ellipse(cx + lx, by + ly, 3.2, 1.9, ang, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#f28ca4';
      ctx.beginPath();
      ctx.arc(cx - 33, by - 13, 1.5, 0, Math.PI * 2);
      ctx.arc(cx - 30, by - 26, 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 6) 精致拱形木门（竖木板缝 + 小铜门把手 + 小门廊檐）
      ctx.save();
      const doorGrad = ctx.createLinearGradient(cx - 8, by - 18, cx + 8, by + 2);
      doorGrad.addColorStop(0, '#966642');
      doorGrad.addColorStop(1, '#6f482c');
      ctx.fillStyle = doorGrad;
      ctx.beginPath();
      ctx.moveTo(cx - 8, by + 2);
      ctx.lineTo(cx - 8, by - 15);
      ctx.arc(cx, by - 15, 8, Math.PI, 0);
      ctx.lineTo(cx + 8, by + 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // 门板竖缝 & 黄铜小把手
      ctx.strokeStyle = 'rgba(62, 38, 22, 0.38)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(cx - 2.6, by - 22); ctx.lineTo(cx - 2.6, by + 2);
      ctx.moveTo(cx + 2.6, by - 22); ctx.lineTo(cx + 2.6, by + 2);
      ctx.stroke();
      ctx.fillStyle = '#f5d276';
      ctx.beginPath();
      ctx.arc(cx + 4.8, by - 9, 1.3, 0, Math.PI * 2);
      ctx.fill();

      // 门上方小木眉檐
      ctx.fillStyle = '#c86042';
      ctx.beginPath();
      ctx.moveTo(cx - 11.5, by - 22);
      ctx.lineTo(cx, by - 27.5);
      ctx.lineTo(cx + 11.5, by - 22);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 0.9;
      ctx.stroke();

      // 7) 清澈暖光木格窗 + 小蓝绿百叶窗扇 + 精致花箱
      const drawWin = (wx, wy) => {
        const wg = ctx.createRadialGradient(wx, wy, 1, wx, wy, 14);
        wg.addColorStop(0, 'rgba(255, 236, 152, 0.38)');
        wg.addColorStop(1, 'rgba(255, 236, 152, 0)');
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.arc(wx, wy, 14, 0, Math.PI * 2);
        ctx.fill();

        // 两侧淡青木百叶窗扇
        ctx.fillStyle = '#7aa49c';
        ctx.fillRect(wx - 9.5, wy - 6, 3.2, 12);
        ctx.fillRect(wx + 6.3, wy - 6, 3.2, 12);

        // 温暖阳光玻璃
        const glassGrad = ctx.createLinearGradient(wx - 6, wy - 6, wx + 6, wy + 6);
        glassGrad.addColorStop(0, '#fff3b8');
        glassGrad.addColorStop(1, '#f7d274');
        ctx.fillStyle = glassGrad;
        ctx.fillRect(wx - 6, wy - 6, 12, 12);
        ctx.strokeStyle = '#6c492e';
        ctx.lineWidth = 1.15;
        ctx.strokeRect(wx - 6, wy - 6, 12, 12);
        ctx.beginPath();
        ctx.moveTo(wx, wy - 6); ctx.lineTo(wx, wy + 6);
        ctx.moveTo(wx - 6, wy); ctx.lineTo(wx + 6, wy);
        ctx.stroke();

        // 窗台木花箱 + 亮丽小天竺葵
        ctx.fillStyle = '#8b613e';
        ctx.fillRect(wx - 7.5, wy + 6, 15, 3.6);
        ctx.fillStyle = '#6ba854';
        ctx.beginPath();
        ctx.ellipse(wx, wy + 5.6, 7.2, 2.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f2829b';
        ctx.beginPath();
        ctx.arc(wx - 3.6, wy + 4.8, 1.7, 0, Math.PI * 2);
        ctx.arc(wx + 0.4, wy + 4.2, 1.8, 0, Math.PI * 2);
        ctx.arc(wx + 4.0, wy + 5.0, 1.6, 0, Math.PI * 2);
        ctx.fill();
      };
      drawWin(cx - 21.5, by - 22);
      drawWin(cx + 21.5, by - 22);
      ctx.restore();

      // 8) 清透温暖的珊瑚陶瓦坡顶（干净日光渐变 + 精细瓦片弧纹 + 木檐口，零脏污斑块！）
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx - 50, by - 35);
      ctx.quadraticCurveTo(cx - 23, by - 56, cx, by - 77);
      ctx.quadraticCurveTo(cx + 23, by - 56, cx + 50, by - 35);
      ctx.quadraticCurveTo(cx, by - 39.5, cx - 50, by - 35);
      ctx.closePath();

      const roofGrad = ctx.createLinearGradient(cx - 46, by - 74, cx + 44, by - 34);
      roofGrad.addColorStop(0, '#e5865e');   // 左上暖阳珊瑚橘
      roofGrad.addColorStop(0.52, '#cc6243'); // 中段饱满陶瓦红
      roofGrad.addColorStop(1, '#a64936');    // 右下柔和背光深赭红
      ctx.fillStyle = roofGrad;
      ctx.fill();
      ctx.clip();

      // 左坡柔和日光亮面
      ctx.fillStyle = 'rgba(255, 224, 170, 0.22)';
      ctx.beginPath();
      ctx.moveTo(cx - 50, by - 35);
      ctx.quadraticCurveTo(cx - 23, by - 56, cx, by - 77);
      ctx.lineTo(cx - 4, by - 37);
      ctx.closePath();
      ctx.fill();

      // 细腻整齐的手绘圆弧陶瓦片排纹（清透绘本细节！）
      ctx.strokeStyle = 'rgba(116, 46, 32, 0.28)';
      ctx.lineWidth = 0.95;
      for (let r = 1; r <= 5; r++) {
        const yy = by - 74 + r * 7.2;
        const hw = r * 9.6;
        // 瓦行横线
        ctx.beginPath();
        ctx.moveTo(cx - hw, yy);
        ctx.quadraticCurveTo(cx, yy - 1.5, cx + hw, yy);
        ctx.stroke();
        // 细密小瓦弧
        for (let tx = -hw + 5; tx <= hw - 5; tx += 7.5) {
          ctx.beginPath();
          ctx.arc(cx + tx, yy - 1.2, 3.2, 0.15, Math.PI - 0.15);
          ctx.stroke();
        }
      }

      // 仅在屋檐一角点缀一星半点极克制的清新浅青苔（绝不大片涂抹）
      ctx.fillStyle = 'rgba(134, 178, 86, 0.45)';
      ctx.beginPath();
      ctx.ellipse(cx - 18, by - 46, 5.5, 2.2, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 屋脊顶饰与清秀暖棕檐线
      ctx.strokeStyle = 'rgba(92, 48, 34, 0.65)';
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 50, by - 35);
      ctx.quadraticCurveTo(cx - 23, by - 56, cx, by - 77);
      ctx.quadraticCurveTo(cx + 23, by - 56, cx + 50, by - 35);
      ctx.quadraticCurveTo(cx, by - 39.5, cx - 50, by - 35);
      ctx.stroke();

      return { canvas: c, anchorX: cx, anchorY: by };
    }

    /** 2. 预烘焙清透手绘暖木谷仓与干草垛 */
    bakeBarnSprite() {
      const W = 166;
      const H = 132;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const ctx = c.getContext('2d');
      const cx = 68;
      const by = 108;
      const ink = 'rgba(78, 54, 38, 0.60)';

      // 地面柔影
      const shGrad = ctx.createRadialGradient(cx + 12, by + 3, 8, cx + 12, by + 3, 46);
      shGrad.addColorStop(0, 'rgba(44, 78, 56, 0.25)');
      shGrad.addColorStop(1, 'rgba(44, 78, 56, 0)');
      ctx.fillStyle = shGrad;
      ctx.beginPath();
      ctx.ellipse(cx + 12, by + 3, 46, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      // 暖蜂蜜橡木谷仓墙（清透渐变 + 整齐木板竖缝）
      const bodyPoly = [[cx - 24, by + 2], [cx - 25, by - 29], [cx + 25, by - 29], [cx + 24, by + 2]];
      ctx.save();
      this.traceHandPoly(ctx, bodyPoly, 0.4, 310);
      const woodGrad = ctx.createLinearGradient(cx - 25, by - 29, cx + 25, by + 2);
      woodGrad.addColorStop(0, '#c8925e');
      woodGrad.addColorStop(0.62, '#b07a49');
      woodGrad.addColorStop(1, '#8c5e38');
      ctx.fillStyle = woodGrad;
      ctx.fill();
      ctx.clip();

      // 屋檐投下的清透冷阴影
      ctx.fillStyle = 'rgba(78, 72, 96, 0.24)';
      ctx.fillRect(cx - 26, by - 29, 52, 7.5);

      // 细腻木板竖缝
      ctx.strokeStyle = 'rgba(78, 48, 26, 0.30)';
      ctx.lineWidth = 0.85;
      for (let x = cx - 18; x <= cx + 18; x += 6) {
        ctx.beginPath();
        ctx.moveTo(x, by - 29);
        ctx.lineTo(x, by + 2);
        ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.05;
      this.traceHandPoly(ctx, bodyPoly, 0.4, 310);
      ctx.stroke();

      // 折线黛青石板屋顶（清透平滑渐变 + 细密屋瓦横线）
      const roofPoly = [
        [cx - 31, by - 25], [cx - 17, by - 43], [cx, by - 51],
        [cx + 17, by - 43], [cx + 31, by - 25]
      ];
      ctx.save();
      this.traceHandPoly(ctx, roofPoly, 0.4, 340);
      const rGrad = ctx.createLinearGradient(cx - 30, by - 50, cx + 30, by - 25);
      rGrad.addColorStop(0, '#7892a0');
      rGrad.addColorStop(0.55, '#5d7684');
      rGrad.addColorStop(1, '#465b69');
      ctx.fillStyle = rGrad;
      ctx.fill();
      ctx.clip();

      ctx.strokeStyle = 'rgba(42, 54, 66, 0.26)';
      ctx.lineWidth = 0.85;
      for (let ry = by - 45; ry <= by - 29; ry += 5.5) {
        ctx.beginPath();
        ctx.moveTo(cx - 30, ry);
        ctx.lineTo(cx + 30, ry);
        ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.15;
      this.traceHandPoly(ctx, roofPoly, 0.4, 340);
      ctx.stroke();

      // 谷仓 X 形撑木双开门
      ctx.fillStyle = '#754b2d';
      ctx.fillRect(cx - 10, by - 17, 20, 19);
      ctx.strokeStyle = '#e4c89a';
      ctx.lineWidth = 1.25;
      ctx.strokeRect(cx - 10, by - 17, 20, 19);
      ctx.beginPath();
      ctx.moveTo(cx - 10, by - 17); ctx.lineTo(cx + 10, by + 2);
      ctx.moveTo(cx + 10, by - 17); ctx.lineTo(cx - 10, by + 2);
      ctx.stroke();

      // 谷仓阁楼小圆通风窗
      ctx.fillStyle = '#48352a';
      ctx.beginPath();
      ctx.arc(cx, by - 35, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d8be94';
      ctx.lineWidth = 1.0;
      ctx.stroke();

      // 右侧两堆干净蓬松的金黄干草垛（细麦秆短笔触，绝不糊成黄斑）
      const drawHay = (hx, hy, r) => {
        const hg = ctx.createRadialGradient(hx - r * 0.25, hy - r * 0.45, 2, hx, hy, r * 1.15);
        hg.addColorStop(0, '#fae08c');
        hg.addColorStop(0.58, '#dfb458');
        hg.addColorStop(1, '#b6893c');
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(hx, hy, r, Math.PI, 0);
        ctx.lineTo(hx + r, hy + 2);
        ctx.lineTo(hx - r, hy + 2);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(138, 96, 38, 0.38)';
        ctx.lineWidth = 0.85;
        ctx.stroke();
        // 几笔轻巧的草束高光线
        ctx.strokeStyle = 'rgba(255, 246, 194, 0.65)';
        ctx.beginPath();
        ctx.moveTo(hx - r * 0.45, hy - r * 0.2); ctx.lineTo(hx - r * 0.15, hy - r * 0.72);
        ctx.moveTo(hx + r * 0.05, hy - r * 0.15); ctx.lineTo(hx + r * 0.28, hy - r * 0.65);
        ctx.stroke();
      };
      drawHay(cx + 35, by + 1, 11.5);
      drawHay(cx + 50, by + 2, 8.2);

      return { canvas: c, anchorX: cx, anchorY: by };
    }

    /** 3. 预烘焙清透手绘石灰岩大风车塔身 */
    bakeWindmillSprite() {
      const W = 140;
      const H = 170;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const ctx = c.getContext('2d');
      const cx = 70;
      const by = 146;
      const ink = 'rgba(78, 58, 42, 0.58)';

      // 柔和草地投影
      const shGrad = ctx.createRadialGradient(cx + 6, by + 3, 6, cx + 6, by + 3, 34);
      shGrad.addColorStop(0, 'rgba(42, 76, 56, 0.26)');
      shGrad.addColorStop(1, 'rgba(42, 76, 56, 0)');
      ctx.fillStyle = shGrad;
      ctx.beginPath();
      ctx.ellipse(cx + 6, by + 3, 34, 9.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 明净奶油石灰岩锥形塔身（受光渐变干净利落）
      const towerPoly = [[cx - 22, by + 2], [cx - 14, by - 71], [cx + 14, by - 71], [cx + 22, by + 2]];
      ctx.save();
      this.traceHandPoly(ctx, towerPoly, 0.45, 401);
      const tGrad = ctx.createLinearGradient(cx - 22, 0, cx + 22, 0);
      tGrad.addColorStop(0, '#fffdf5');
      tGrad.addColorStop(0.56, '#f4ead4');
      tGrad.addColorStop(1, '#cfc2aa');
      ctx.fillStyle = tGrad;
      ctx.fill();
      ctx.clip();

      // 屋檐下清透冷影
      ctx.fillStyle = 'rgba(92, 102, 132, 0.22)';
      ctx.fillRect(cx - 18, by - 71, 36, 9);

      // 几块手绘点缀暖灰石块肌理（精致克制，绝不脏污）
      ctx.fillStyle = 'rgba(176, 162, 140, 0.34)';
      ctx.fillRect(cx - 14, by - 18, 8, 4.2);
      ctx.fillRect(cx + 5, by - 31, 7.5, 4.2);
      ctx.fillRect(cx - 11, by - 48, 7, 3.8);
      ctx.fillRect(cx + 3, by - 58, 6.5, 3.5);
      ctx.restore();

      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.15;
      this.traceHandPoly(ctx, towerPoly, 0.45, 401);
      ctx.stroke();

      // 黛青穹顶帽
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx - 18.5, by - 68);
      ctx.quadraticCurveTo(cx, by - 93, cx + 18.5, by - 68);
      ctx.closePath();
      const capGrad = ctx.createLinearGradient(cx - 18, by - 90, cx + 18, by - 68);
      capGrad.addColorStop(0, '#7898a8');
      capGrad.addColorStop(0.55, '#597888');
      capGrad.addColorStop(1, '#3f5766');
      ctx.fillStyle = capGrad;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // 顶部避雷铜针
      ctx.strokeStyle = '#5c422c';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, by - 82);
      ctx.lineTo(cx, by - 92);
      ctx.stroke();
      ctx.restore();

      // 拱形木门 & 暖光阁楼圆窗
      ctx.fillStyle = '#7c5234';
      ctx.beginPath();
      ctx.arc(cx, by - 8, 6.5, Math.PI, 0);
      ctx.lineTo(cx + 6.5, by + 2);
      ctx.lineTo(cx - 6.5, by + 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.0;
      ctx.stroke();

      ctx.fillStyle = '#ffe998';
      ctx.beginPath();
      ctx.arc(cx, by - 41, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#68482e';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, by - 45.8); ctx.lineTo(cx, by - 36.2);
      ctx.moveTo(cx - 4.8, by - 41); ctx.lineTo(cx + 4.8, by - 41);
      ctx.stroke();

      return { canvas: c, anchorX: cx, anchorY: by, hubOffsetY: -66 };
    }

    /** 4. 预烘焙清透手绘木栈码头（干净旧橡木纹理 + 清透水中倒影，告别豹纹斑点） */
    bakePierSprite() {
      const W = 212;
      const H = 104;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const ctx = c.getContext('2d');
      const ox = 28;
      const py = 36;
      const pierW = 152;
      const ink = 'rgba(72, 48, 30, 0.56)';

      // 5 根木桩 + 清透水中倒影
      for (let k = 0; k < 5; k++) {
        const px = ox + 12 + k * 31;
        // 柔和水面倒影
        const rfGrad = ctx.createLinearGradient(px, py + 34, px, py + 54);
        rfGrad.addColorStop(0, 'rgba(34, 76, 96, 0.28)');
        rfGrad.addColorStop(1, 'rgba(34, 76, 96, 0)');
        ctx.fillStyle = rfGrad;
        ctx.fillRect(px + 0.5, py + 35, 5.5, 18);

        // 木桩主体（左暖亮右背光 + 水线湿润加深）
        const pGrad = ctx.createLinearGradient(px, py + 4, px + 6.5, py + 38);
        pGrad.addColorStop(0, '#9e724c');
        pGrad.addColorStop(0.65, '#785234');
        pGrad.addColorStop(1, '#58483a');
        ctx.fillStyle = pGrad;
        ctx.fillRect(px, py + 4, 6.2, 34);

        // 水线一点清淡湿苔
        ctx.fillStyle = 'rgba(84, 134, 88, 0.45)';
        ctx.fillRect(px, py + 29, 6.2, 5.5);

        ctx.strokeStyle = ink;
        ctx.lineWidth = 0.9;
        ctx.strokeRect(px, py + 4, 6.2, 34);
      }

      // 码头横木桥面（明朗暖木渐变 + 清晰木板接缝）
      const deckGrad = ctx.createLinearGradient(ox, py, ox, py + 9);
      deckGrad.addColorStop(0, '#c69a6c');
      deckGrad.addColorStop(0.45, '#ab7e52');
      deckGrad.addColorStop(1, '#855c39');
      ctx.fillStyle = deckGrad;
      ctx.fillRect(ox, py, pierW, 8.5);

      // 顶部向阳木板亮条与板缝
      ctx.fillStyle = 'rgba(248, 224, 184, 0.35)';
      ctx.fillRect(ox, py, pierW, 2.2);
      ctx.strokeStyle = 'rgba(72, 48, 30, 0.34)';
      ctx.lineWidth = 0.85;
      for (let x = ox + 16; x < ox + pierW - 6; x += 15) {
        ctx.beginPath();
        ctx.moveTo(x, py);
        ctx.lineTo(x, py + 8.5);
        ctx.stroke();
      }
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.1;
      ctx.strokeRect(ox, py, pierW, 8.5);

      // 码头系船木桩 + 挂灯铁臂
      const poleX = ox + 10;
      const poleGrad = ctx.createLinearGradient(poleX - 3, 0, poleX + 3, 0);
      poleGrad.addColorStop(0, '#966b46');
      poleGrad.addColorStop(1, '#644229');
      ctx.fillStyle = poleGrad;
      ctx.fillRect(poleX - 2.8, py - 25, 5.6, 26);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.0;
      ctx.strokeRect(poleX - 2.8, py - 25, 5.6, 26);

      ctx.strokeStyle = '#523822';
      ctx.lineWidth = 1.7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(poleX, py - 22);
      ctx.lineTo(poleX - 10, py - 22);
      ctx.stroke();

      return { canvas: c, anchorX: ox, anchorY: py, lanternX: poleX - 10 - ox, lanternY: -22 };
    }

    /** 5. 预烘焙清透手绘石灰岩石拱桥（清晰拱圈楔石砌缝 + 干净暖砂桥面，彻底告别奶牛灰斑！） */
    bakeBridgeSprite() {
      const W = 136;
      const H = 78;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const ctx = c.getContext('2d');
      const cx = 68;
      const by = 48;
      const ink = 'rgba(76, 58, 44, 0.56)';

      // 桥洞下方通透水面拱影
      ctx.fillStyle = 'rgba(34, 72, 88, 0.36)';
      ctx.beginPath();
      ctx.ellipse(cx, by + 12, 22, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 后侧矮石栏
      ctx.fillStyle = '#c0b7a8';
      ctx.beginPath();
      ctx.moveTo(cx - 42, by - 1);
      ctx.quadraticCurveTo(cx, by - 23, cx + 42, by - 1);
      ctx.lineTo(cx + 40, by + 5);
      ctx.quadraticCurveTo(cx, by - 15, cx - 40, by + 5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(84, 68, 54, 0.42)';
      ctx.lineWidth = 0.9;
      ctx.stroke();

      // 桥面暖砂土路（平顺接驳左右乡间小路）
      const deckGrad = ctx.createLinearGradient(0, by - 16, 0, by + 10);
      deckGrad.addColorStop(0, '#f5e6c4');
      deckGrad.addColorStop(1, '#e1c89a');
      ctx.fillStyle = deckGrad;
      ctx.beginPath();
      ctx.moveTo(cx - 47, by + 4);
      ctx.quadraticCurveTo(cx, by - 17, cx + 47, by + 4);
      ctx.lineTo(cx + 44, by + 13);
      ctx.quadraticCurveTo(cx, by - 6, cx - 44, by + 13);
      ctx.closePath();
      ctx.fill();

      // 前侧石灰岩石拱桥腹与桥墩（清透渐变 + 手绘放射状拱石砌块）
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx - 45, by + 5);
      ctx.quadraticCurveTo(cx, by - 16, cx + 45, by + 5);
      ctx.lineTo(cx + 43, by + 20);
      ctx.lineTo(cx + 24, by + 20);
      ctx.quadraticCurveTo(cx, by - 2, cx - 24, by + 20);
      ctx.lineTo(cx - 43, by + 20);
      ctx.closePath();

      const stGrad = ctx.createLinearGradient(cx - 44, by - 14, cx + 44, by + 20);
      stGrad.addColorStop(0, '#efe7d8');
      stGrad.addColorStop(0.55, '#d6ccbc');
      stGrad.addColorStop(1, '#b4ab9e');
      ctx.fillStyle = stGrad;
      ctx.fill();
      ctx.clip();

      // 桥腹砌石横竖细缝
      ctx.strokeStyle = 'rgba(88, 74, 60, 0.32)';
      ctx.lineWidth = 0.85;
      // 桥栏顶檐阴影线
      ctx.beginPath();
      ctx.moveTo(cx - 45, by + 9.5);
      ctx.quadraticCurveTo(cx, by - 11.5, cx + 45, by + 9.5);
      ctx.stroke();

      // 沿拱洞辐射状楔石石缝（一笔即现绘本手工石桥质感！）
      for (let k = -3; k <= 3; k++) {
        const ang = -Math.PI * 0.5 + k * 0.28;
        const rIn = 18;
        const rOut = 27;
        const ax = cx + Math.cos(ang) * rIn * 1.25;
        const ay = by + 24 + Math.sin(ang) * rIn;
        const bx = cx + Math.cos(ang) * rOut * 1.25;
        const by2 = by + 24 + Math.sin(ang) * rOut;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by2);
        ctx.stroke();
      }

      // 两小撮极精致的护栏青苔
      ctx.fillStyle = 'rgba(126, 174, 84, 0.68)';
      ctx.beginPath();
      ctx.ellipse(cx - 24, by - 1.5, 6, 2.2, -0.35, 0, Math.PI * 2);
      ctx.ellipse(cx + 22, by - 1.5, 5.5, 2.0, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 桥身暖棕细墨轮廓
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.15;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 45, by + 5);
      ctx.quadraticCurveTo(cx, by - 16, cx + 45, by + 5);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(cx - 24, by + 20);
      ctx.quadraticCurveTo(cx, by - 2, cx + 24, by + 20);
      ctx.stroke();

      return { canvas: c, anchorX: cx, anchorY: by };
    }

    /** 6. 预烘焙分形枝干 + 清透吉卜力水彩树冠图章 */
    bakeFractalTreeSprites() {
      const makeTree = (kind, pal, seedOffset) => {
        const W = 160;
        const H = 184;
        const c = document.createElement('canvas');
        c.width = W;
        c.height = H;
        const ctx = c.getContext('2d');
        const cx = W * 0.5;
        const baseY = H - 16;

        const stShadow = Art.createWatercolorDabStamp(pal.shadowRgb, seedOffset + 1.1, 0.24);
        const stMid = Art.createWatercolorDabStamp(pal.midRgb, seedOffset + 3.7, 0.18);
        const stLight = Art.createWatercolorDabStamp(pal.lightRgb, seedOffset + 7.3, 0.14);
        const stHi = Art.createWatercolorDabStamp(pal.hiRgb, seedOffset + 11.9, 0.10);
        const tips = [];

        const drawBranch = (x, y, len, angle, width, depth, seed) => {
          const x2 = x + Math.cos(angle) * len;
          const y2 = y + Math.sin(angle) * len;
          const mx = (x + x2) * 0.5 + (hash1(seed + 2.1) - 0.5) * len * 0.18;
          const my = (y + y2) * 0.5 + (hash1(seed + 5.3) - 0.5) * len * 0.12;

          ctx.strokeStyle = pal.trunkDark;
          ctx.lineWidth = width + 1.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.quadraticCurveTo(mx, my, x2, y2);
          ctx.stroke();

          ctx.strokeStyle = pal.trunk;
          ctx.lineWidth = Math.max(1.2, width);
          ctx.stroke();

          if (width > 2.2) {
            ctx.strokeStyle = pal.trunkLight;
            ctx.lineWidth = Math.max(0.8, width * 0.34);
            ctx.beginPath();
            ctx.moveTo(x - width * 0.22, y);
            ctx.quadraticCurveTo(mx - width * 0.2, my, x2 - width * 0.15, y2);
            ctx.stroke();
          }

          if (depth <= 0) {
            tips.push({ x: x2, y: y2, w: width });
            return;
          }

          const spread = kind === 'oak' ? 0.58 : 0.42;
          const subLen = len * (0.68 + hash1(seed + 9.7) * 0.12);
          drawBranch(x2, y2, subLen, angle - spread + (hash1(seed + 13) - 0.5) * 0.18, width * 0.66, depth - 1, seed + 17.3);
          drawBranch(x2, y2, subLen * 0.96, angle + spread + (hash1(seed + 19) - 0.5) * 0.18, width * 0.66, depth - 1, seed + 31.7);
          if (depth === 2 && kind === 'oak') {
            drawBranch(x2, y2, subLen * 0.88, angle + (hash1(seed + 23) - 0.5) * 0.22, width * 0.58, depth - 1, seed + 47.1);
          }
        };

        const stampLeaves = (stamp, x, y, rx, ry, count, alpha, seed) => {
          ctx.save();
          for (let i = 0; i < count; i++) {
            const ang = hash1(seed + i * 4.3) * Math.PI * 2;
            const d = Math.pow(hash1(seed + i * 8.1), 0.65);
            const lx = x + Math.cos(ang) * rx * d;
            const ly = y + Math.sin(ang) * ry * d;
            const sz = (13 + hash1(seed + i * 12.7) * 14) * (0.85 + 0.25 * (1 - d));
            ctx.globalAlpha = alpha * (0.76 + hash1(seed + i * 17.9) * 0.24);
            ctx.drawImage(stamp, lx - sz * 0.5, ly - sz * 0.5, sz, sz * 0.86);
          }
          ctx.restore();
        };

        // 绘制自然微张的树根基座（贴地扎根，告别平直圆头木棍感）
        const drawRootCollar = (halfW) => {
          ctx.save();
          ctx.fillStyle = pal.trunkDark;
          ctx.beginPath();
          ctx.moveTo(cx - halfW * 0.62, baseY - 9);
          ctx.quadraticCurveTo(cx - halfW * 0.85, baseY - 1, cx - halfW * 1.48, baseY + 2.2);
          ctx.quadraticCurveTo(cx, baseY + 3.4, cx + halfW * 1.48, baseY + 2.2);
          ctx.quadraticCurveTo(cx + halfW * 0.85, baseY - 1, cx + halfW * 0.62, baseY - 9);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = pal.trunk;
          ctx.beginPath();
          ctx.moveTo(cx - halfW * 0.50, baseY - 9);
          ctx.quadraticCurveTo(cx - halfW * 0.72, baseY - 1, cx - halfW * 1.24, baseY + 1.8);
          ctx.quadraticCurveTo(cx, baseY + 2.6, cx + halfW * 1.20, baseY + 1.8);
          ctx.quadraticCurveTo(cx + halfW * 0.68, baseY - 1, cx + halfW * 0.48, baseY - 9);
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = pal.trunkLight;
          ctx.lineWidth = 1.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(cx - halfW * 0.25, baseY - 8);
          ctx.quadraticCurveTo(cx - halfW * 0.45, baseY - 1, cx - halfW * 0.88, baseY + 1.4);
          ctx.stroke();
          ctx.restore();
        };

        if (kind === 'oak') {
          drawBranch(cx, baseY, 44, -Math.PI * 0.5 + (hash1(seedOffset) - 0.5) * 0.08, 9.5, 2, seedOffset + 10);
          drawRootCollar(5.4);
          for (let i = 0; i < tips.length; i++) {
            const tp = tips[i];
            stampLeaves(stShadow, tp.x + 4, tp.y + 4, 20, 14, 7, 0.85, seedOffset + 100 + i * 29);
          }
          for (let i = 0; i < tips.length; i++) {
            const tp = tips[i];
            stampLeaves(stMid, tp.x - 1, tp.y - 2, 18, 13, 7, 0.86, seedOffset + 300 + i * 29);
          }
          for (let i = 0; i < tips.length; i++) {
            const tp = tips[i];
            if (tp.y < baseY - 62) {
              stampLeaves(stLight, tp.x - 6, tp.y - 7, 14, 9, 5, 0.82, seedOffset + 500 + i * 29);
              if (tp.x < cx + 14) {
                stampLeaves(stHi, tp.x - 9, tp.y - 11, 10, 6.5, 3, 0.76, seedOffset + 700 + i * 29);
              }
            }
          }
        } else if (kind === 'pine') {
          drawBranch(cx, baseY, 118, -Math.PI * 0.5, 7.2, 0, seedOffset + 5);
          drawRootCollar(4.4);
          const tiers = [
            { y: baseY - 38, rx: 36, ry: 10 },
            { y: baseY - 62, rx: 30, ry: 9.5 },
            { y: baseY - 84, rx: 24, ry: 9.0 },
            { y: baseY - 104, rx: 17, ry: 8.5 },
            { y: baseY - 122, rx: 11, ry: 7.5 },
          ];
          tiers.forEach((t, idx) => {
            ctx.strokeStyle = pal.trunkDark;
            ctx.lineWidth = 2.0 - idx * 0.2;
            Art.drawInkLine(ctx, cx, t.y + 4, cx - t.rx * 0.78, t.y + 7, 0.7, seedOffset + idx * 11);
            Art.drawInkLine(ctx, cx, t.y + 4, cx + t.rx * 0.78, t.y + 7, 0.7, seedOffset + idx * 13);
            stampLeaves(stShadow, cx + 3, t.y + 3, t.rx, t.ry, 9, 0.86, seedOffset + 120 + idx * 41);
            stampLeaves(stMid, cx - 1, t.y - 1, t.rx * 0.92, t.ry * 0.86, 9, 0.86, seedOffset + 320 + idx * 41);
            stampLeaves(stLight, cx - t.rx * 0.30, t.y - 4, t.rx * 0.56, t.ry * 0.65, 6, 0.80, seedOffset + 520 + idx * 41);
          });
          stampLeaves(stHi, cx - 3, baseY - 130, 8, 6, 4, 0.78, seedOffset + 780);
        } else {
          drawBranch(cx, baseY, 126, -Math.PI * 0.5, 6.0, 0, seedOffset + 8);
          drawRootCollar(3.9);
          const tiers = [
            { y: baseY - 34, rx: 20, ry: 12 },
            { y: baseY - 58, rx: 19, ry: 13 },
            { y: baseY - 82, rx: 16, ry: 12 },
            { y: baseY - 104, rx: 12, ry: 11 },
            { y: baseY - 124, rx: 8.5, ry: 9 },
            { y: baseY - 138, rx: 5.5, ry: 6.5 },
          ];
          tiers.forEach((t, idx) => {
            stampLeaves(stShadow, cx + 3, t.y + 3, t.rx, t.ry, 7, 0.86, seedOffset + 150 + idx * 33);
            stampLeaves(stMid, cx - 1, t.y, t.rx * 0.9, t.ry * 0.9, 7, 0.86, seedOffset + 350 + idx * 33);
            stampLeaves(stLight, cx - t.rx * 0.32, t.y - 3, t.rx * 0.54, t.ry * 0.65, 5, 0.82, seedOffset + 550 + idx * 33);
          });
          stampLeaves(stHi, cx - 2, baseY - 144, 5, 5, 3, 0.78, seedOffset + 820);
        }

        ctx.strokeStyle = 'rgba(66, 52, 38, 0.28)';
        ctx.lineWidth = 1.05;
        ctx.lineCap = 'round';
        for (let k = 0; k < 8; k++) {
          const sx = cx + (hash1(seedOffset + 900 + k * 7) - 0.5) * 44;
          const sy = baseY - 50 - hash1(seedOffset + 900 + k * 11) * 70;
          ctx.beginPath();
          ctx.arc(sx, sy, 5.5 + hash1(seedOffset + k * 3) * 5.0, -2.5, -0.6);
          ctx.stroke();
        }
        return c;
      };

      const lushOak = {
        trunk: '#7d5c43', trunkDark: '#4f3928', trunkLight: '#aa8664',
        shadowRgb: [44, 96, 86], midRgb: [86, 152, 90], lightRgb: [152, 198, 92], hiRgb: [212, 230, 126],
      };
      const lushPine = {
        trunk: '#70503a', trunkDark: '#473121', trunkLight: '#997456',
        shadowRgb: [38, 84, 84], midRgb: [64, 126, 102], lightRgb: [118, 170, 104], hiRgb: [176, 212, 126],
      };
      const backHaze = {
        trunk: '#6e7674', trunkDark: '#556160', trunkLight: '#899894',
        shadowRgb: [78, 120, 124], midRgb: [108, 152, 138], lightRgb: [148, 184, 150], hiRgb: [182, 208, 168],
      };
      const charredPal = {
        trunk: '#38302b', trunkDark: '#231e1b', trunkLight: '#544a42',
        shadowRgb: [56, 50, 48], midRgb: [78, 70, 66], lightRgb: [106, 96, 88], hiRgb: [128, 116, 106],
      };
      const snowyPal = {
        trunk: '#725746', trunkDark: '#4c392d', trunkLight: '#9a7e6c',
        shadowRgb: [116, 152, 178], midRgb: [184, 212, 228], lightRgb: [232, 244, 252], hiRgb: [255, 255, 255],
      };
      const springOak = {
        trunk: '#7d5c43', trunkDark: '#4f3928', trunkLight: '#aa8664',
        shadowRgb: [112, 152, 98], midRgb: [236, 174, 192], lightRgb: [250, 210, 222], hiRgb: [255, 246, 248],
      };
      const springPine = {
        trunk: '#74543d', trunkDark: '#4a3322', trunkLight: '#a07b5c',
        shadowRgb: [54, 114, 86], midRgb: [104, 168, 92], lightRgb: [168, 214, 104], hiRgb: [220, 240, 146],
      };
      const springCedar = {
        trunk: '#74543d', trunkDark: '#4a3322', trunkLight: '#a07b5c',
        shadowRgb: [68, 126, 84], midRgb: [128, 184, 92], lightRgb: [186, 224, 112], hiRgb: [232, 244, 158],
      };
      const autumnOak = {
        trunk: '#7d5c43', trunkDark: '#4f3928', trunkLight: '#aa8664',
        shadowRgb: [138, 66, 48], midRgb: [204, 104, 52], lightRgb: [236, 166, 68], hiRgb: [252, 214, 104],
      };
      // 高山落叶松（cedar）：金秋整棵转为耀眼金黄琥珀松冠！
      const autumnLarch = {
        trunk: '#70503a', trunkDark: '#473121', trunkLight: '#997456',
        shadowRgb: [148, 98, 42], midRgb: [212, 156, 54], lightRgb: [244, 198, 76], hiRgb: [255, 232, 134],
      };
      // 深秋青松（pine）：转为古铜暖橄榄绿与赤松暖褐调，与秋林融为一体不再突兀发冷！
      const autumnPine = {
        trunk: '#70503a', trunkDark: '#473121', trunkLight: '#997456',
        shadowRgb: [68, 86, 64], midRgb: [112, 128, 68], lightRgb: [168, 164, 78], hiRgb: [214, 196, 104],
      };

      // v1.8.0 冬日落叶疏枝橡树（枝干覆雪，彻底改变冬季山谷林廓剪影！）
      const makeWinterBareOak = (seedOffset) => {
        const W = 160, H = 184, cx = 80, baseY = 168;
        const c = document.createElement('canvas');
        c.width = W; c.height = H;
        const ctx = c.getContext('2d');
        const snowDab = Art.createWatercolorDabStamp([246, 251, 255], seedOffset + 3.3, 0.06);
        const branchPts = [];

        const drawBare = (x, y, len, angle, width, depth, seed) => {
          const x2 = x + Math.cos(angle) * len;
          const y2 = y + Math.sin(angle) * len;
          const mx = (x + x2) * 0.5 + (hash1(seed + 2.1) - 0.5) * len * 0.18;
          const my = (y + y2) * 0.5 + (hash1(seed + 5.3) - 0.5) * len * 0.12;

          ctx.strokeStyle = '#47372d';
          ctx.lineWidth = width + 1.1;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x, y); ctx.quadraticCurveTo(mx, my, x2, y2);
          ctx.stroke();

          ctx.strokeStyle = '#6c5648';
          ctx.lineWidth = Math.max(1.0, width);
          ctx.stroke();

          // 枝条背风上缘轻覆一层柔白积雪线
          if (depth <= 2) {
            ctx.strokeStyle = 'rgba(244, 250, 255, 0.85)';
            ctx.lineWidth = Math.max(1.0, width * 0.45);
            ctx.beginPath();
            ctx.moveTo(x, y - width * 0.42);
            ctx.quadraticCurveTo(mx, my - width * 0.45, x2, y2 - width * 0.35);
            ctx.stroke();
          }

          if (depth <= 1) branchPts.push({ x: x2, y: y2, r: 9 + depth * 4 });
          if (depth <= 0) return;

          const subLen = len * (0.68 + hash1(seed + 9.7) * 0.12);
          drawBare(x2, y2, subLen, angle - 0.54 + (hash1(seed + 13) - 0.5) * 0.18, width * 0.65, depth - 1, seed + 17.3);
          drawBare(x2, y2, subLen * 0.94, angle + 0.54 + (hash1(seed + 19) - 0.5) * 0.18, width * 0.65, depth - 1, seed + 31.7);
          if (depth === 2) {
            drawBare(x2, y2, subLen * 0.84, angle + (hash1(seed + 23) - 0.5) * 0.22, width * 0.56, depth - 1, seed + 47.1);
          }
        };

        drawBare(cx, baseY, 44, -Math.PI * 0.5, 9.2, 3, seedOffset + 10);
        // 枝桠分叉与梢头点缀几簇小巧柔和的蓬松枝头雪团
        for (let i = 0; i < branchPts.length; i++) {
          const bp = branchPts[i];
          if (i % 2 !== 0) continue;
          const sz = bp.r * 1.45;
          ctx.globalAlpha = 0.78;
          ctx.drawImage(snowDab, bp.x - sz * 0.5, bp.y - sz * 0.55, sz, sz * 0.65);
        }
        ctx.globalAlpha = 1.0;
        return c;
      };

      return {
        front: {
          oak: makeTree('oak', lushOak, 10),
          pine: makeTree('pine', lushPine, 110),
          cedar: makeTree('cedar', lushPine, 210),
        },
        spring: {
          oak: makeTree('oak', springOak, 1150),
          pine: makeTree('pine', springPine, 1170),
          cedar: makeTree('cedar', springCedar, 1190),
        },
        autumn: {
          oak: makeTree('oak', autumnOak, 1210),
          pine: makeTree('pine', autumnPine, 1230),
          cedar: makeTree('cedar', autumnLarch, 1250),
        },
        winter: {
          oak: makeWinterBareOak(1290),
        },
        back: {
          oak: makeTree('oak', backHaze, 310),
          pine: makeTree('pine', backHaze, 410),
          cedar: makeTree('cedar', backHaze, 510),
        },
        charred: {
          oak: makeTree('oak', charredPal, 610),
          pine: makeTree('pine', charredPal, 710),
          cedar: makeTree('cedar', charredPal, 810),
        },
        snowy: {
          oak: makeTree('oak', snowyPal, 910),
          pine: makeTree('pine', snowyPal, 1010),
          cedar: makeTree('cedar', snowyPal, 1110),
        },
        rime: {
          pine: (() => {
            const W = 160, H = 184, cx = 80, baseY = 168;
            const c = document.createElement('canvas');
            c.width = W; c.height = H;
            const ctx = c.getContext('2d');
            const rimeCyan = Art.createWatercolorDabStamp([214, 240, 255], 1311.3, 0.08);
            const rimeWhite = Art.createWatercolorDabStamp([252, 254, 255], 1327.9, 0.06);
            const tiers = [
              { y: baseY - 38, rx: 37, ry: 10 },
              { y: baseY - 62, rx: 31, ry: 9.5 },
              { y: baseY - 84, rx: 25, ry: 9.0 },
              { y: baseY - 104, rx: 18, ry: 8.5 },
              { y: baseY - 122, rx: 12, ry: 7.5 },
            ];
            ctx.lineCap = 'round';
            tiers.forEach((t, idx) => {
              // 仅沿松枝外梢与迎光上缘凝结轻透羽毛状雾凇，保留深翠针叶底色层次！
              for (let k = 0; k < 12; k++) {
                const u = (k / 11) * 2 - 1;
                const px = cx + u * t.rx * 0.94;
                const py = t.y - (1 - Math.abs(u)) * 3.5 + (hash1(idx * 23 + k * 7.1) - 0.5) * 4.5;
                const sz = 9 + hash1(idx * 17 + k * 11.3) * 8;
                ctx.globalAlpha = 0.54 + Math.abs(u) * 0.24;
                ctx.drawImage(k % 2 === 0 ? rimeWhite : rimeCyan, px - sz * 0.5, py - sz * 0.45, sz, sz * 0.72);
                // 纤细雾凇冰针毛刺
                ctx.globalAlpha = 0.72;
                ctx.strokeStyle = k % 2 === 0 ? '#ffffff' : '#d6f0ff';
                ctx.lineWidth = 0.85;
                const dir = u >= 0 ? 1 : -1;
                ctx.beginPath();
                ctx.moveTo(px, py);
                ctx.lineTo(px + dir * (3.5 + hash1(idx * 13 + k) * 3.2), py - 2.2 - hash1(k * 9.7) * 2.5);
                ctx.stroke();
              }
            });
            // 树顶星芒微霜
            ctx.globalAlpha = 0.82;
            ctx.drawImage(rimeWhite, cx - 8, baseY - 138, 16, 13);
            return c;
          })(),
          cedar: (() => {
            const W = 160, H = 184, cx = 80, baseY = 168;
            const c = document.createElement('canvas');
            c.width = W; c.height = H;
            const ctx = c.getContext('2d');
            const rimeCyan = Art.createWatercolorDabStamp([214, 240, 255], 1411.7, 0.08);
            const rimeWhite = Art.createWatercolorDabStamp([252, 254, 255], 1433.1, 0.06);
            const tiers = [
              { y: baseY - 34, rx: 21, ry: 12 },
              { y: baseY - 58, rx: 20, ry: 13 },
              { y: baseY - 82, rx: 17, ry: 12 },
              { y: baseY - 104, rx: 13, ry: 11 },
              { y: baseY - 124, rx: 9.5, ry: 9 },
              { y: baseY - 138, rx: 6.5, ry: 6.5 },
            ];
            ctx.lineCap = 'round';
            tiers.forEach((t, idx) => {
              for (let k = 0; k < 9; k++) {
                const u = (k / 8) * 2 - 1;
                const px = cx + u * t.rx * 0.92;
                const py = t.y - (1 - Math.abs(u)) * 4.0 + (hash1(idx * 19 + k * 5.7) - 0.5) * 4.0;
                const sz = 8 + hash1(idx * 11 + k * 8.9) * 7;
                ctx.globalAlpha = 0.56 + Math.abs(u) * 0.24;
                ctx.drawImage(k % 2 === 0 ? rimeWhite : rimeCyan, px - sz * 0.5, py - sz * 0.45, sz, sz * 0.78);
                ctx.globalAlpha = 0.74;
                ctx.strokeStyle = k % 2 === 0 ? '#ffffff' : '#d6f0ff';
                ctx.lineWidth = 0.8;
                const dir = u >= 0 ? 1 : -1;
                ctx.beginPath();
                ctx.moveTo(px, py);
                ctx.lineTo(px + dir * (3.0 + hash1(idx * 7 + k) * 2.8), py - 2.4);
                ctx.stroke();
              }
            });
            ctx.globalAlpha = 0.84;
            ctx.drawImage(rimeWhite, cx - 6.5, baseY - 150, 13, 12);
            return c;
          })(),
        },
      };
    }

    buildForegroundDetails() {
      const w = this.w;
      const h = this.h;

      this.fgTufts = [];
      const clusterCenters = [
        760, 815, 920, 1045, 1120, 1265, 1340, 1495, 1560, 1690,
        1825, 1910, 2060, 2150, 2285, 2380, 2520, 2610, 2710, 2840,
        2990, 3140, 3310, 3490, 3680, 3860, 4040, 4145
      ];
      for (let i = 0; i < clusterCenters.length; i++) {
        const cx = clusterCenters[i] + (hash1(i * 5.7) - 0.5) * 40;
        const knollY = this.backdrop ? this.backdrop.getFrontKnollY(cx) : h - 55;
        const cy = lerp(knollY + 24, h - 4, hash1(i * 9.3));
        const bladeCount = 5 + (i % 3);
        const blades = [];
        for (let b = 0; b < bladeCount; b++) {
          const frac = (b / (bladeCount - 1)) - 0.5;
          blades.push({
            ox: frac * (22 + hash1(i * 13 + b) * 14),
            len: 16 + hash1(i * 17 + b * 3) * 24,
            width: 3.4 + hash1(i * 7 + b * 5) * 2.6,
            baseAngle: frac * 0.95 + (hash1(i * 11 + b) - 0.5) * 0.25,
            tone: (i + b) % 3,
          });
        }
        this.fgTufts.push({ x: cx, y: cy, phase: hash1(i * 19.3) * Math.PI * 2, blades });
      }

      this.fgFlowers = [];
      const colors = ['#fffbf0', '#fce27c', '#f4b2c2', '#d2c0f2', '#f7b279'];
      const alpineColors = ['#ffffff', '#7bbce8', '#c8b8f2', '#eef6ff'];
      for (let i = 0; i < 88; i++) {
        const x = 790 + hash1(i * 8.3) * (w - 830);
        const knollY = this.backdrop ? this.backdrop.getFrontKnollY(x) : h * 0.86;
        const y = lerp(knollY + 18, h - 14, hash1(i * 12.9));
        const isAlpine = x > 2950;
        this.fgFlowers.push({
          x,
          y,
          r: (isAlpine ? 1.9 : 2.2) + hash1(i * 5.1) * 2.4,
          color: isAlpine ? alpineColors[i % alpineColors.length] : colors[i % colors.length],
          phase: hash1(i * 19.7) * Math.PI * 2,
        });
      }

      this.fgBushes = [
        { x: 765,  y: h + 8,  rx: 56, ry: 34, dark: true },
        { x: 1410, y: h + 14, rx: 52, ry: 28, dark: false },
        { x: 2220, y: h + 12, rx: 64, ry: 32, dark: false },
        { x: 2840, y: h + 10, rx: 76, ry: 42, dark: true },
        { x: 3560, y: h + 12, rx: 70, ry: 38, dark: true },
        { x: 4090, y: h + 6,  rx: 96, ry: 52, dark: true },
      ];
    }

    // ==================== 对外分层渲染接口 ====================

    renderPierAndBoat(ctx) {
      const seaY = this.sim.getSeaY();
      const lm = this.sim.config.landmarks;
      const t = this.sim.time;
      const waveAmp = 2.0 + clamp(Math.abs(this.sim.wind) * 0.022, 0, 6.2);

      // 1) 水彩双帆木船
      const bt = this.sim.boat;
      const by = seaY + Math.sin(bt.x * 0.036 - t * 2.5) * waveAmp - 2;
      ctx.save();
      ctx.translate(bt.x, by);
      ctx.rotate(bt.tilt + Math.sin(t * 2.1) * 0.045);

      ctx.fillStyle = 'rgba(24, 62, 86, 0.24)';
      ctx.beginPath();
      ctx.ellipse(0, 10, 28, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();

      const hullGrad = ctx.createLinearGradient(-26, -6, 28, 13);
      hullGrad.addColorStop(0, '#a26e48');
      hullGrad.addColorStop(0.65, '#805234');
      hullGrad.addColorStop(1, '#5a3924');
      ctx.fillStyle = hullGrad;
      ctx.beginPath();
      ctx.moveTo(-27, -1);
      ctx.quadraticCurveTo(0, 16.5, 29, -1);
      ctx.lineTo(22, -6.5);
      ctx.lineTo(-21, -6.5);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(250, 238, 206, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-21, -1.5);
      ctx.quadraticCurveTo(0, 6, 23, -1.5);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(62, 42, 26, 0.56)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(-27, -1);
      ctx.quadraticCurveTo(0, 16.5, 29, -1);
      ctx.stroke();

      ctx.strokeStyle = '#5a3d28';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(0, -54);
      ctx.stroke();

      const fDir = this.sim.wind >= 0 ? 1 : -1;
      const fWave = Math.sin(t * 8.5) * 2.6;
      ctx.fillStyle = '#d25e42';
      ctx.beginPath();
      ctx.moveTo(0, -54);
      ctx.lineTo(fDir * 15, -50.5 + fWave);
      ctx.lineTo(0, -46);
      ctx.closePath();
      ctx.fill();

      const billow = clamp(this.sim.wind * 0.095, -19, 19);
      const sailGrad = ctx.createLinearGradient(-4, -48, 20, -10);
      sailGrad.addColorStop(0, '#fffdf5');
      sailGrad.addColorStop(0.75, '#f6e9ce');
      sailGrad.addColorStop(1, '#ddd0b8');
      ctx.fillStyle = sailGrad;
      ctx.strokeStyle = 'rgba(84, 64, 46, 0.42)';
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(0, -49);
      ctx.quadraticCurveTo(billow + 13, -29, 22, -10);
      ctx.lineTo(0, -10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(202, 88, 60, 0.68)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(1, -28);
      ctx.quadraticCurveTo(billow * 0.5 + 6, -26, 13, -25);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 250, 238, 0.90)';
      ctx.strokeStyle = 'rgba(84, 64, 46, 0.38)';
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(-1, -41);
      ctx.quadraticCurveTo(billow * 0.5 - 10, -24, -17, -10);
      ctx.lineTo(-1, -10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // 2) 清透手绘木栈码头（固定桩基，涨潮时海水明显漫上木桩，退潮时露出青苔桩脚！）
      const pierX = lm.pierX - 60;
      const pierY = this.sim.getBaseSeaY() - 12;
      const ps = this.pierSprite;
      ctx.drawImage(ps.canvas, pierX - ps.anchorX, pierY - ps.anchorY);

      const swing = clamp(this.sim.wind * 0.0022, -0.45, 0.45) + Math.sin(t * 2.8) * 0.06;
      ctx.save();
      ctx.translate(pierX + ps.lanternX, pierY + ps.lanternY);
      ctx.rotate(swing);
      ctx.strokeStyle = '#523822';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 7);
      ctx.stroke();

      const lg = ctx.createRadialGradient(0, 10, 1, 0, 10, 11);
      lg.addColorStop(0, 'rgba(255, 212, 118, 0.38)');
      lg.addColorStop(1, 'rgba(255, 212, 118, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(0, 10, 11, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffe588';
      ctx.strokeStyle = 'rgba(92, 62, 36, 0.65)';
      ctx.lineWidth = 1.0;
      ctx.fillRect(-2.8, 7, 5.6, 6.8);
      ctx.strokeRect(-2.8, 7, 5.6, 6.8);
      ctx.restore();
    }

    /** 仅绘制农舍烟囱炊烟（v1.9.2 随破晓粉金 / 落日珊瑚 / 星夜银蓝动态叠染霞光色温） */
    renderChimneySmoke(ctx) {
      const list = this.sim.chimneySmoke;
      if (list.length === 0) return;
      const sim = this.sim;
      const df = sim.duskFactor || 0;
      const dawn = sim.dawnFactor || 0;
      const sunset = sim.sunsetFactor !== undefined ? sim.sunsetFactor : df;
      const nf = sim.nightFactor || 0;
      const dawnRatio = clamp(dawn / Math.max(0.01, dawn + sunset), 0, 1);

      ctx.save();
      const mistStamp = this.backdrop ? this.backdrop.cloudStamps.mistHalo : null;
      const useTinted = df > 0.14 || nf > 0.22;
      const baseR = Math.round(lerp(lerp(255, 255, df), 188, nf));
      const baseG = Math.round(lerp(lerp(251, lerp(202, 218, dawnRatio), df * 0.85), 210, nf));
      const baseB = Math.round(lerp(lerp(244, lerp(152, 200, dawnRatio), df * 0.85), 244, nf));

      for (let i = 0; i < list.length; i++) {
        const sm = list[i];
        const a = Math.sin((sm.life / sm.maxLife) * Math.PI) * 0.46;
        if (a < 0.01) continue;
        if (useTinted) {
          const rad = sm.r * 1.65;
          const g = ctx.createRadialGradient(sm.x - rad * 0.18, sm.y - rad * 0.18, rad * 0.08, sm.x, sm.y, rad);
          g.addColorStop(0.0, `rgba(${baseR}, ${baseG}, ${baseB}, ${(a * 0.92).toFixed(3)})`);
          g.addColorStop(0.55, `rgba(${baseR}, ${baseG}, ${baseB}, ${(a * 0.44).toFixed(3)})`);
          g.addColorStop(1.0, `rgba(${baseR}, ${baseG}, ${baseB}, 0)`);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(sm.x, sm.y, rad, 0, Math.PI * 2);
          ctx.fill();
        } else if (mistStamp) {
          ctx.globalAlpha = a;
          const sz = sm.r * 3.3;
          ctx.drawImage(mistStamp, sm.x - sz * 0.5, sm.y - sz * 0.5, sz, sz);
        }
      }
      ctx.restore();
    }

    /** v1.9.4 农舍门楣 (hx, hy - 21.5) 四季手绘花环 / 秋日干麦束 + 门檐两侧陪伴年轮微型挂饰 */
    drawCottageSeasonalWreath(ctx, hx, hy, wonders) {
      const sVal = wonders ? wonders.season : (typeof this.sim.season === 'number' ? this.sim.season : 0.55);
      const sIdx = Math.floor(((sVal % 4) + 4) % 4);
      const years = wonders ? (wonders.completedYears || 0) : 0;
      const t = this.sim.time || 0;
      const windTilt = clamp((this.sim.wind || 0) * 0.0024, -0.22, 0.22);

      const wx = hx;
      const wy = hy - 21.5;

      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(Math.sin(t * 2.1) * 0.03 + windTilt * 0.25);

      if (sIdx === 0) {
        // 春：嫩绿柳藤与 5 朵樱粉小花环
        ctx.strokeStyle = '#5c944c';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(0, 0, 4.1, 0, Math.PI * 2);
        ctx.stroke();

        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2 - 0.3;
          ctx.fillStyle = k % 2 === 0 ? '#f8b2c6' : '#ffe4ec';
          ctx.beginPath();
          ctx.arc(Math.cos(a) * 4.1, Math.sin(a) * 4.1, 1.55, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#fce078';
        ctx.beginPath();
        ctx.arc(0, -4.1, 0.8, 0, Math.PI * 2);
        ctx.arc(3.8, 1.4, 0.75, 0, Math.PI * 2);
        ctx.fill();
      } else if (sIdx === 1) {
        // 夏：翠叶小雏菊花环 + 清蓝丝带尾
        ctx.strokeStyle = '#6db2c8';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(-1.0, 3.8); ctx.lineTo(-2.2, 6.8);
        ctx.moveTo(1.0, 3.8);  ctx.lineTo(2.1, 6.6);
        ctx.stroke();

        ctx.strokeStyle = '#4c8e48';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
        ctx.stroke();

        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2 + 0.4;
          const fx = Math.cos(a) * 4.1;
          const fy = Math.sin(a) * 4.1;
          ctx.fillStyle = '#fffdf4';
          ctx.beginPath(); ctx.arc(fx, fy, 1.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#f4c244';
          ctx.beginPath(); ctx.arc(fx, fy, 0.72, 0, Math.PI * 2); ctx.fill();
        }
      } else if (sIdx === 2) {
        // 秋：红绳束腰的金黄干麦穗挂束
        ctx.strokeStyle = '#c88d3a';
        ctx.lineWidth = 1.0;
        ctx.lineCap = 'round';
        const stalks = [-0.34, -0.16, 0, 0.16, 0.34];
        for (let i = 0; i < stalks.length; i++) {
          const a = stalks[i];
          ctx.beginPath();
          ctx.moveTo(-Math.sin(a) * 4.5, -4.4);
          ctx.quadraticCurveTo(0, 0, Math.sin(a) * 5.2, 5.4);
          ctx.stroke();
        }
        // 丰满金麦粒
        ctx.fillStyle = '#f0be52';
        for (let i = 0; i < stalks.length; i++) {
          const a = stalks[i];
          ctx.beginPath();
          ctx.ellipse(Math.sin(a) * 3.8, 3.8, 1.15, 2.0, -a, 0, Math.PI * 2);
          ctx.fill();
        }
        // 朱红麻绳蝴蝶结
        ctx.fillStyle = '#d85842';
        ctx.fillRect(-2.4, -0.9, 4.8, 1.8);
        ctx.beginPath();
        ctx.arc(-2.2, 0, 1.1, 0, Math.PI * 2);
        ctx.arc(2.2, 0, 1.1, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 冬：常青松柏冬青红果花环 + 暖红结
        ctx.strokeStyle = '#2f6548';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
        ctx.stroke();

        // 极细微白霜点光
        ctx.strokeStyle = 'rgba(232, 248, 255, 0.65)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.arc(0, 0, 4.4, -2.5, -0.6);
        ctx.stroke();

        // 冬青红果
        ctx.fillStyle = '#dc4640';
        const berries = [[-2.6, -2.9], [2.8, -2.5], [0, 4.1], [-3.8, 1.3], [3.7, 1.4]];
        for (let i = 0; i < berries.length; i++) {
          ctx.beginPath();
          ctx.arc(berries[i][0], berries[i][1], 1.15, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // 随完整四季陪伴年轮 (completedYears) 在门檐与前檐两侧累积的微型手绘挂饰（最多展示 6 枚对称挂件）
      if (years > 0) {
        const charmAnchors = [
          { dx: -10.5, dy: -21.8, kind: 'bell',   color: '#e8bc58' }, // 第 1 年：左门檐小铜铃
          { dx:  10.5, dy: -21.8, kind: 'bell',   color: '#e8bc58' }, // 第 2 年：右门檐小铜铃
          { dx: -27.0, dy: -35.8, kind: 'tassel', color: '#e27458' }, // 第 3 年：左屋檐暖红祈愿穗
          { dx:  27.0, dy: -35.8, kind: 'tassel', color: '#78b8c4' }, // 第 4 年：右屋檐清青风铃穗
          { dx: -36.5, dy: -35.2, kind: 'star',   color: '#f7d872' }, // 第 5 年：左外檐木雕星饰
          { dx:  36.5, dy: -35.2, kind: 'star',   color: '#f7d872' }, // 第 6 年+：右外檐木雕星饰
        ];
        const count = Math.min(charmAnchors.length, years);
        ctx.save();
        for (let i = 0; i < count; i++) {
          const ch = charmAnchors[i];
          const sway = Math.sin(t * 2.6 + i * 1.45) * 0.09 + windTilt * 0.85;
          ctx.save();
          ctx.translate(hx + ch.dx, hy + ch.dy);
          ctx.rotate(sway);
          ctx.strokeStyle = 'rgba(92, 66, 44, 0.55)';
          ctx.lineWidth = 0.75;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(0, 3.6);
          ctx.stroke();

          if (ch.kind === 'bell') {
            ctx.fillStyle = ch.color;
            ctx.beginPath();
            ctx.arc(0, 4.6, 1.8, Math.PI, 0);
            ctx.lineTo(2.1, 6.4);
            ctx.lineTo(-2.1, 6.4);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#fff2be';
            ctx.beginPath(); ctx.arc(0, 6.8, 0.75, 0, Math.PI * 2); ctx.fill();
          } else if (ch.kind === 'tassel') {
            ctx.fillStyle = ch.color;
            ctx.beginPath();
            ctx.roundRect(-1.3, 3.6, 2.6, 4.8, 0.8);
            ctx.fill();
            ctx.fillStyle = '#f8e6b8';
            ctx.beginPath(); ctx.arc(0, 3.6, 1.05, 0, Math.PI * 2); ctx.fill();
          } else {
            ctx.fillStyle = ch.color;
            ctx.beginPath();
            ctx.moveTo(0, 2.4);
            ctx.lineTo(1.7, 4.8);
            ctx.lineTo(0, 7.2);
            ctx.lineTo(-1.7, 4.8);
            ctx.closePath();
            ctx.fill();
          }
          ctx.restore();
        }
        ctx.restore();
      }
    }

    /** 收集基础村落建筑（红瓦农舍/木谷仓/大风车）及其屋顶积雪至统一 anchorY 深度队列 */
    collectVillageBuildingItems(queue, ctx, seasonal, wonders = null) {
      const lm = this.sim.config.landmarks;

      // 1) 清透吉卜力红瓦农舍 + 炊烟 + 门楣四季花环/年轮挂饰 + 晾衣绳 + 屋顶雪
      const hx = lm.cottageX;
      const hy = this.sim.getGroundY(hx) + 10;
      queue.push({
        anchorY: hy,
        tie: 10,
        draw: () => {
          this.renderChimneySmoke(ctx);
          const cs = this.cottageSprite;
          ctx.drawImage(cs.canvas, hx - cs.anchorX, hy - cs.anchorY);
          this.drawCottageSeasonalWreath(ctx, hx, hy, wonders);
          this.drawLaundryLine(ctx, hx + 37, hy - 28, hx + 96, hy - 18);
          if (seasonal) seasonal.renderBuildingSnow(ctx, 'cottage');
        },
      });

      // 2) 清透暖木谷仓与干草垛 + 屋顶雪
      const bx = lm.barnX;
      const by = this.sim.getGroundY(bx) + 12;
      queue.push({
        anchorY: by,
        tie: 10,
        draw: () => {
          const bs = this.barnSprite;
          ctx.drawImage(bs.canvas, bx - bs.anchorX, by - bs.anchorY);
          if (seasonal) seasonal.renderBuildingSnow(ctx, 'barn');
        },
      });

      // 3) 清透石灰岩风车（先画雪帽于穹顶，再画前景旋转帆叶免遮挡）
      const wx = lm.windmillX;
      const wy = this.sim.getGroundY(wx) + 10;
      queue.push({
        anchorY: wy,
        tie: 10,
        draw: () => {
          this.drawWindmill(ctx, wx, wy, seasonal);
        },
      });
    }

    renderVillage(ctx, ecology, seasonal) {
      this.drawCreekWaterAndBridge(ctx, ecology);
      const q = [];
      this.collectVillageBuildingItems(q, ctx, seasonal);
      q.sort((a, b) => a.anchorY - b.anchorY || a.tie - b.tie);
      for (let i = 0; i < q.length; i++) q[i].draw();
    }

    drawCreekWaterAndBridge(ctx, ecology) {
      const lm = this.sim.config.landmarks;
      const bd = this.backdrop;
      const pts = bd && bd.creekPts;
      const bx = lm.bridgeX;
      const by = this.sim.getGroundY(bx) + 12;

      const level = ecology ? ecology.creekLevel : 0.62;
      const phase = ecology ? ecology.creekPhase : this.sim.time * 28;

      if (pts && pts.length >= 2) {
        ctx.save();
        // 严锁统一地形外轮廓：上游绝不越过坡脊，下游畅通穿沙入海
        bd.applyUnifiedTerrainClip(ctx);

        // Pass 1: 动态水位透视渐宽水彩主河道（枯水时收窄露出鹅卵石，丰水时饱满充盈！）
        const widthScale = lerp(0.32, 1.24, level);
        const baseWidths = [5, 9.5, 14, 15.5, 16.5, 17, 19, 25];
        const liveWidths = baseWidths.map((w) => w * widthScale);

        const lastP = pts[pts.length - 1];
        const creekGrad = ctx.createLinearGradient(pts[0].x, pts[0].y, lastP.x, lastP.y);
        creekGrad.addColorStop(0.0, level > 0.7 ? '#9ee4e8' : '#8ed0d6');
        creekGrad.addColorStop(0.45, level > 0.7 ? '#5cb8ca' : '#6cb9c4');
        creekGrad.addColorStop(0.76, 'rgba(79, 174, 194, 0.88)');
        creekGrad.addColorStop(0.91, 'rgba(79, 174, 194, 0.36)');
        creekGrad.addColorStop(1.0, 'rgba(78, 174, 194, 0)');
        bd.drawTaperedChannel(ctx, pts, liveWidths, creekGrad);

        // 柔和扁平水彩入海口混合羽流（单位圆等比椭圆渐变，自然融海零色块边界！）
        const plumeScale = lerp(0.65, 1.15, level);
        const tideShift = -this.sim.tideOffset * 1.95 * 0.55;
        ctx.save();
        ctx.translate(604 + tideShift, 805);
        ctx.rotate(-0.12);
        ctx.scale(48 * plumeScale, 17 * plumeScale);
        const mouthG = ctx.createRadialGradient(0.18, 0, 0.06, 0, 0, 1);
        mouthG.addColorStop(0.0, `rgba(92, 188, 204, ${(lerp(0.28, 0.52, level)).toFixed(3)})`);
        mouthG.addColorStop(0.55, `rgba(82, 178, 198, ${(lerp(0.14, 0.26, level)).toFixed(3)})`);
        mouthG.addColorStop(1.0, 'rgba(82, 178, 198, 0)');
        ctx.fillStyle = mouthG;
        ctx.beginPath();
        ctx.arc(0, 0, 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Pass 2: v1.8.4 错落有机手绘水彩流丝（按真实弧长连续采样、两端渐隐羽化，彻底告别整齐药丸虚线！）
        const arcPts = [];
        let totalArc = 0;
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          const prev = pts[Math.max(0, i - 1)];
          const next = pts[Math.min(pts.length - 1, i + 1)];
          if (i > 0) totalArc += Math.hypot(p.x - prev.x, p.y - prev.y);
          const dx = next.x - prev.x;
          const dy = next.y - prev.y;
          const len = Math.hypot(dx, dy) || 1;
          arcPts.push({
            s: totalArc,
            x: p.x,
            y: p.y,
            nx: -dy / len,
            ny: dx / len,
            w: liveWidths[i],
          });
        }
        const evalCreekArc = (sQ) => {
          const sq = clamp(sQ, 0, totalArc);
          let lo = 0;
          for (let i = 0; i < arcPts.length - 1; i++) {
            if (arcPts[i + 1].s >= sq) { lo = i; break; }
          }
          const a = arcPts[lo];
          const b = arcPts[Math.min(arcPts.length - 1, lo + 1)];
          const u = clamp((sq - a.s) / Math.max(0.001, b.s - a.s), 0, 1);
          return {
            x: lerp(a.x, b.x, u),
            y: lerp(a.y, b.y, u),
            nx: lerp(a.nx, b.nx, u),
            ny: lerp(a.ny, b.ny, u),
            w: lerp(a.w, b.w, u),
          };
        };

        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const shimmerAlpha = lerp(0.30, 0.64, level);
        const nf = this.sim.nightFactor;
        const tNow = this.sim.time;
        const strandCount = level > 0.42 ? 12 : 7;

        for (let r = 0; r < strandCount; r++) {
          const sOff = hash1(r * 17.3 + 0.9);
          const latBase = (hash1(r * 11.7 + 2.1) - 0.5) * 0.58;
          const spdMul = lerp(0.76, 1.18, 1 - Math.abs(latBase) / 0.36);
          const rLen = 20 + hash1(r * 7.9 + 1.4) * 28;
          const headS = (sOff * totalArc + phase * spdMul) % totalArc;
          const tailS = headS - rLen;
          if (tailS < 22 || headS > totalArc - 4) continue;

          const mouthFade = 1 - smoothstep(totalArc * 0.78, totalArc * 0.98, headS);
          const segs = 4;
          const rPts = [];
          for (let k = 0; k <= segs; k++) {
            const sc = lerp(tailS, headS, k / segs);
            const sm = evalCreekArc(sc);
            const sway = latBase + Math.sin(sc * 0.022 + r * 2.3 + tNow * 1.4) * 0.06;
            rPts.push({ x: sm.x + sm.nx * (sm.w * sway), y: sm.y + sm.ny * (sm.w * sway) });
          }

          const p0 = rPts[0];
          const pN = rPts[rPts.length - 1];
          const peakA = shimmerAlpha * (0.55 + hash1(r * 5.1) * 0.45) * (0.25 + 0.75 * mouthFade);
          const sg = ctx.createLinearGradient(p0.x, p0.y, pN.x, pN.y);
          const rgb = nf > 0.45 ? '208, 234, 255' : '246, 255, 254';
          sg.addColorStop(0.0, `rgba(${rgb}, 0)`);
          sg.addColorStop(0.36, `rgba(${rgb}, ${peakA.toFixed(3)})`);
          sg.addColorStop(0.78, `rgba(${rgb}, ${(peakA * 0.65).toFixed(3)})`);
          sg.addColorStop(1.0, `rgba(${rgb}, 0)`);

          ctx.strokeStyle = sg;
          ctx.lineWidth = lerp(0.95, 1.75, level) * (r % 3 === 0 ? 1.15 : 0.85);
          ctx.beginPath();
          Art.traceOrganicRidge(ctx, rPts, true);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Pass 3: 清透石灰岩石拱桥
      const br = this.bridgeSprite;
      ctx.drawImage(br.canvas, bx - br.anchorX, by - br.anchorY);
    }

    drawLaundryLine(ctx, x1, y1, x2, y2) {
      const t = this.sim.time;
      const windPush = clamp(this.sim.wind * 0.0042, -0.82, 0.82);

      ctx.save();
      ctx.strokeStyle = '#6d4b30';
      ctx.lineWidth = 2.4;
      Art.drawInkLine(ctx, x2, y2 + 24, x2, y2 - 2, 0.35, 280);

      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5 + 8;
      ctx.strokeStyle = 'rgba(92, 74, 56, 0.58)';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(mx, my, x2, y2);
      ctx.stroke();

      const clothes = [
        { f: 0.24, w: 9.5, h: 11.5, color: '#fffaf0' },
        { f: 0.52, w: 8.5, h: 12.5, color: '#dc7b5b' },
        { f: 0.78, w: 7.5, h: 10.5, color: '#78b6c8' },
      ];
      for (let i = 0; i < clothes.length; i++) {
        const cl = clothes[i];
        const u = 1 - cl.f;
        const px = u * u * x1 + 2 * u * cl.f * mx + cl.f * cl.f * x2;
        const py = u * u * y1 + 2 * u * cl.f * my + cl.f * cl.f * y2;
        const flutter = windPush + Math.sin(t * 5.2 + i * 1.9) * (0.12 + Math.abs(windPush) * 0.22);

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(-flutter);
        ctx.fillStyle = cl.color;
        ctx.strokeStyle = 'rgba(78, 60, 46, 0.38)';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(-cl.w * 0.5, 0);
        ctx.lineTo(cl.w * 0.5, 0);
        ctx.quadraticCurveTo(cl.w * 0.5 + flutter * 4, cl.h * 0.5, cl.w * 0.48, cl.h);
        ctx.lineTo(-cl.w * 0.48, cl.h);
        ctx.quadraticCurveTo(-cl.w * 0.5 + flutter * 3, cl.h * 0.5, -cl.w * 0.5, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    drawWindmill(ctx, wx, wy, seasonal) {
      const ws = this.windmillSprite;
      ctx.drawImage(ws.canvas, wx - ws.anchorX, wy - ws.anchorY);
      if (seasonal) seasonal.renderBuildingSnow(ctx, 'windmill');

      ctx.save();
      ctx.translate(wx, wy + ws.hubOffsetY);
      ctx.rotate(this.sim.windmillAngle);
      for (let k = 0; k < 4; k++) {
        ctx.rotate(Math.PI * 0.5);
        ctx.strokeStyle = '#62432b';
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -56);
        ctx.stroke();

        const sailGrad = ctx.createLinearGradient(2, -53, 17, -16);
        sailGrad.addColorStop(0, 'rgba(255, 251, 240, 0.92)');
        sailGrad.addColorStop(1, 'rgba(236, 224, 198, 0.85)');
        ctx.fillStyle = sailGrad;
        ctx.strokeStyle = 'rgba(104, 76, 48, 0.48)';
        ctx.lineWidth = 0.95;
        ctx.fillRect(3, -53, 14, 37);
        ctx.strokeRect(3, -53, 14, 37);

        ctx.beginPath();
        ctx.moveTo(3, -41); ctx.lineTo(17, -41);
        ctx.moveTo(3, -29); ctx.lineTo(17, -29);
        ctx.stroke();
      }
      ctx.fillStyle = '#5c4028';
      ctx.beginPath();
      ctx.arc(0, 0, 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    /** 绘制单棵扎根于草坡的手绘水彩树（支持由统一 anchorY 深度队列逐棵调度） */
    drawSingleTree(ctx, tr, autumnFactor = 0, coldAdapt = 0) {
      const layerIndex = tr.layer;
      // 精灵图内树根精确锚点比例（baseY = 168 / H = 184），确保大风摇曳时树根 0px 漂移、绝不离地！
      const anchorRatio = 168 / 184;
      const gx = tr.x;
      const gy = this.sim.getGroundY(gx) + tr.yOffset;
      const sc = tr.scale;

      // 采样局地山坡倾角，让树影与树根草簇自然贴合山势，绝不悬空平贴
      const slopeAngle = Math.atan2(
        this.sim.getGroundY(gx + 14) - this.sim.getGroundY(gx - 14),
        28
      );

      ctx.save();
      ctx.translate(gx, gy);

      // 1) 顺山势贴地树影（紧贴树根中心，大风时树冠投影微幅顺风拉伸而根影不动）
      ctx.save();
      ctx.rotate(slopeAngle);
      ctx.fillStyle = layerIndex === 0 ? 'rgba(42, 74, 70, 0.14)' : 'rgba(34, 62, 54, 0.25)';
      ctx.beginPath();
      ctx.ellipse((3 + tr.sway * 10) * sc, 1.5 * sc, (21 + Math.abs(tr.sway) * 14) * sc, 6.2 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 2) 扎根式剪切弯曲（Rooted Shear）：y=0 处树根纹丝不动，越高处随风摆动幅度越大
      const baseSprite =
        layerIndex === 0 ? this.treeSprites.back[tr.kind] : this.treeSprites.front[tr.kind];
      const drawW = 134 * sc;
      const drawH = 154 * sc;
      const drawX = -drawW * 0.5;
      const drawY = -drawH * anchorRatio;

      const shear = tr.sway;
      const compressY = 1 - Math.min(0.06, shear * shear * 0.24);

      const sw = this.sim.getSeasonWeights();
      const winterBareK = tr.kind === 'oak' ? clamp(sw.winter * 0.95, 0, 1) : 0;

      ctx.save();
      ctx.transform(1, 0, -shear, compressY, 0, 0);

      // v1.8.0 橡树四季轮换：春樱粉绿花冠 / 夏浓翠叶 / 秋红金枫冠 / 冬落叶覆雪疏枝
      if (winterBareK > 0.05 && this.treeSprites.winter && this.treeSprites.winter.oak) {
        if (winterBareK < 0.95) {
          ctx.save();
          ctx.globalAlpha = clamp(1 - winterBareK, 0, 1);
          ctx.drawImage(baseSprite, drawX, drawY, drawW, drawH);
          ctx.restore();
        }
        ctx.save();
        ctx.globalAlpha = clamp(winterBareK * (layerIndex === 0 ? 0.78 : 1.0), 0, 1);
        ctx.drawImage(this.treeSprites.winter.oak, drawX, drawY, drawW, drawH);
        ctx.restore();
      } else {
        ctx.drawImage(baseSprite, drawX, drawY, drawW, drawH);
      }

      // v1.8.1 全树种春季焕新（橡树粉樱 / 松树嫩绿新芽 / 落叶松嫩黄春梢）
      if (sw.spring > 0.05 && this.treeSprites.spring && this.treeSprites.spring[tr.kind]) {
        const spMul = tr.kind === 'oak' ? (layerIndex === 0 ? 0.62 : 0.90) : (layerIndex === 0 ? 0.52 : 0.78);
        ctx.save();
        ctx.globalAlpha = clamp(sw.spring * spMul, 0, 0.92);
        ctx.drawImage(this.treeSprites.spring[tr.kind], drawX, drawY, drawW, drawH);
        ctx.restore();
      }

      // v1.8.1 全树种金秋换装（橡树火红 / 落叶松金黄 / 青松古铜暖橄榄，远近林层皆有层次！）
      const autWeight = Math.max(autumnFactor, sw.autumn);
      if (autWeight > 0.05 && this.treeSprites.autumn && this.treeSprites.autumn[tr.kind]) {
        const auMul =
          tr.kind === 'oak'
            ? (layerIndex === 0 ? 0.68 : 0.94)
            : tr.kind === 'cedar'
              ? (layerIndex === 0 ? 0.64 : 0.92)
              : (layerIndex === 0 ? 0.52 : 0.78);
        ctx.save();
        ctx.globalAlpha = clamp(autWeight * auMul, 0, 0.94);
        ctx.drawImage(this.treeSprites.autumn[tr.kind], drawX, drawY, drawW, drawH);
        ctx.restore();
      }

      if (tr.charred > 0.05) {
        ctx.save();
        ctx.globalAlpha = clamp(tr.charred, 0, 0.94);
        ctx.drawImage(this.treeSprites.charred[tr.kind], drawX, drawY, drawW, drawH);
        ctx.restore();
      }

      // 冬季松柏自动渐披柔白冬雪（不依赖刚下完雪，切入冬季即有直观雪林层次）
      const winterPineSnow = tr.kind !== 'oak' ? clamp(sw.winter * 0.72 * clamp(this.sim.groundSnow * 1.25, 0, 1), 0, 0.72) : 0;
      const effectiveTreeSnow = Math.max(tr.snow, winterPineSnow);
      if (effectiveTreeSnow > 0.08 && tr.fire < 0.05) {
        ctx.save();
        ctx.globalAlpha = clamp(effectiveTreeSnow * (layerIndex === 0 ? 0.76 : 0.92), 0, 0.92);
        ctx.drawImage(this.treeSprites.snowy[tr.kind], drawX, drawY, drawW, drawH);
        ctx.restore();
      }

      // v1.7.4 + v1.8.1 高寒与冬日松枝雾凇（东侧高海拔云杉率先挂霜，冬季全谷松柏共绽银霜晶枝！）
      if (tr.kind !== 'oak' && this.treeSprites.rime && this.treeSprites.rime[tr.kind]) {
        const elevBias = tr.x > 2500 ? smoothstep(2500, 3050, tr.x) * 0.34 : 0;
        const winterRime = sw.winter * 0.78;
        const rimeK = clamp(Math.max(coldAdapt * (0.82 + elevBias) + (coldAdapt > 0.05 ? elevBias * 0.45 : 0), winterRime), 0, 0.94);
        if (rimeK > 0.06 && tr.fire < 0.05) {
          ctx.save();
          ctx.globalAlpha = rimeK * (layerIndex === 0 ? 0.68 : 0.92);
          ctx.drawImage(this.treeSprites.rime[tr.kind], drawX, drawY, drawW, drawH);
          ctx.restore();
        }
      }

      if (tr.fire > 0.05) {
        const fl = tr.fire * (0.85 + 0.28 * Math.sin(this.sim.time * 15 + tr.seed));
        const fy = -42 * sc;
        const fGrad = ctx.createRadialGradient(0, fy, 2, 0, fy, 42 * sc * fl);
        fGrad.addColorStop(0, 'rgba(255, 248, 160, 0.95)');
        fGrad.addColorStop(0.42, 'rgba(255, 134, 42, 0.80)');
        fGrad.addColorStop(1, 'rgba(225, 64, 24, 0)');
        ctx.fillStyle = fGrad;
        ctx.beginPath();
        ctx.arc(0, fy, 42 * sc * fl, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 3) 静止贴坡树根草簇/苔藓覆土（轻轻包住树根入土缝，彻底融入山坡水彩质感）
      ctx.save();
      ctx.rotate(slopeAngle);
      const isAlpine = gx > 2780;
      const rootTuftCol =
        tr.snow > 0.35
          ? 'rgba(232, 244, 252, 0.82)'
          : layerIndex === 0
          ? isAlpine
            ? 'rgba(104, 132, 118, 0.55)'
            : 'rgba(72, 114, 88, 0.55)'
          : isAlpine
          ? 'rgba(84, 118, 92, 0.72)'
          : 'rgba(56, 102, 62, 0.76)';
      ctx.fillStyle = rootTuftCol;
      ctx.beginPath();
      ctx.ellipse(-4.5 * sc, 1.4 * sc, 5.2 * sc, 2.3 * sc, -0.15, 0, Math.PI * 2);
      ctx.ellipse(4.8 * sc, 1.5 * sc, 4.8 * sc, 2.1 * sc, 0.15, 0, Math.PI * 2);
      ctx.ellipse(0.4 * sc, 2.2 * sc, 5.8 * sc, 2.0 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.restore();
    }

    /** 收集全部林木（不再硬切 layer 0 / layer 1 绘制批次，严格按真实树根 anchorY 参与全图排序） */
    collectTreeItems(queue, ctx, autumnFactor = 0, coldAdapt = 0) {
      const trees = this.sim.trees;
      for (let i = 0; i < trees.length; i++) {
        const tr = trees[i];
        const anchorY = this.sim.getGroundY(tr.x) + tr.yOffset;
        queue.push({
          anchorY,
          tie: tr.layer === 0 ? 1 : 2,
          draw: () => this.drawSingleTree(ctx, tr, autumnFactor, coldAdapt),
        });
      }
    }

    renderForestLayer(ctx, layerIndex, autumnFactor = 0) {
      const trees = this.sim.trees;
      for (let i = 0; i < trees.length; i++) {
        if (trees[i].layer === layerIndex) {
          this.drawSingleTree(ctx, trees[i], autumnFactor);
        }
      }
    }

    /** 扎实扎根草坡的优雅麦浪（高度克制柔和、无悬空、无树重叠、无闪白） */
    renderWheatField(ctx) {
      const list = this.sim.wheat;
      if (list.length === 0) return;

      const phase = this.sim.wheatWavePhase;
      const sw = this.sim.getSeasonWeights();

      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < list.length; i++) {
        const wh = list[i];
        const gx = wh.x;
        // 双重保险：确保麦根永远在坡脊线下至少 +5px（牢牢种进草坡内，绝不浮空！）
        const gy = this.sim.getGroundY(gx) + Math.max(5, wh.depthOffset);
        const seasonHeightMul = lerp(1.0, 0.72, sw.spring * 0.55) * lerp(1.0, 0.58, sw.winter);
        const baseH = (12 + wh.growth * 20) * seasonHeightMul;

        const waveVal = Math.sin(phase - gx * 0.015);
        const crest = waveVal * 0.5 + 0.5;

        // 四季麦色联动：春嫩翠青苗 -> 夏盛绿泛金 -> 秋满田丰收金黄 -> 冬霜雪短茬
        const ripeK = clamp(
          smoothstep(0.45, 0.82, wh.growth) * (1 - sw.spring * 0.72) + sw.autumn * 0.65,
          0,
          1
        );
        const dryK = smoothstep(0.32, 0.12, wh.hydration);
        const snowK = clamp(Math.max(smoothstep(0.18, 0.65, wh.snow), sw.winter * 0.78), 0, 1);

        let sR = lerp(lerp(96, 122, crest), lerp(172, 198, crest), ripeK);
        let sG = lerp(lerp(144, 168, crest), lerp(138, 162, crest), ripeK);
        let sB = lerp(lerp(66, 76, crest), lerp(52, 64, crest), ripeK);

        let hR = lerp(lerp(148, 178, crest), lerp(212, 232, crest), ripeK);
        let hG = lerp(lerp(184, 204, crest), lerp(172, 194, crest), ripeK);
        let hB = lerp(lerp(82, 94, crest), lerp(64, 78, crest), ripeK);

        if (dryK > 0.01) {
          sR = lerp(sR, 168, dryK); sG = lerp(sG, 134, dryK); sB = lerp(sB, 78, dryK);
          hR = lerp(hR, 194, dryK); hG = lerp(hG, 156, dryK); hB = lerp(hB, 88, dryK);
        }
        if (snowK > 0.01) {
          sR = lerp(sR, 206, snowK); sG = lerp(sG, 224, snowK); sB = lerp(sB, 236, snowK);
          hR = lerp(hR, 240, snowK); hG = lerp(hG, 248, snowK); hB = lerp(hB, 254, snowK);
        }

        // 温柔的麦根田土底影
        ctx.fillStyle = 'rgba(58, 86, 44, 0.22)';
        ctx.beginPath();
        ctx.ellipse(gx, gy + 1.5, 9, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();

        const stemStyleDim = `rgba(${sR | 0}, ${sG | 0}, ${sB | 0}, 0.62)`;
        const stemStyleFull = `rgba(${sR | 0}, ${sG | 0}, ${sB | 0}, 0.88)`;
        const headStyle = `rgb(${hR | 0}, ${hG | 0}, ${hB | 0})`;

        for (let b = -2; b <= 2; b++) {
          const sx = gx + b * 2.9;
          const hScale = 0.78 + hash1(wh.seed + b * 6.7) * 0.34;
          const height = baseH * hScale;
          const bend = wh.bend + b * 0.09 + waveVal * 0.06;
          const tipX = sx + Math.sin(bend) * height;
          const tipY = gy - Math.cos(bend) * height;
          const ctrlX = sx + Math.sin(bend) * height * 0.40;
          const ctrlY = gy - height * 0.58;

          ctx.strokeStyle = b === -2 || b === 2 ? stemStyleDim : stemStyleFull;
          ctx.lineWidth = b === 0 ? 1.9 : 1.4;
          ctx.beginPath();
          ctx.moveTo(sx, gy);
          ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
          ctx.stroke();

          if (wh.growth > 0.42) {
            ctx.fillStyle = headStyle;
            ctx.beginPath();
            ctx.ellipse(tipX, tipY, 2.1, 4.8 * hScale, bend, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.restore();
    }

    /** 1.0x 严格扎根于前景草丘表面的野花与随风草簇（与草丘同速移动，绝不悬空滑离脊线！） */
    renderFrontKnollFlora(ctx) {
      const windLean = clamp(this.sim.wind * 0.0018, -0.52, 0.52);
      const t = this.sim.time;
      const sw = this.sim.getSeasonWeights();
      const snowCov = clamp(this.sim.groundSnow, 0, 1);

      ctx.save();
      // 冬季覆雪时前景野花温柔休眠隐去，春季花朵更丰润灵动
      const flowerVis = clamp(1 - Math.max(sw.winter * 0.92, snowCov * 0.95), 0, 1);
      if (flowerVis > 0.04) {
        const flowerScale = lerp(1.0, 1.24, sw.spring) * flowerVis;
        ctx.globalAlpha = flowerVis;
        for (let i = 0; i < this.fgFlowers.length; i++) {
          const fl = this.fgFlowers[i];
          const sway = Math.sin(t * 2.2 + fl.phase) * 2.4 + windLean * 5.0;
          ctx.strokeStyle = sw.autumn > 0.45 ? 'rgba(134, 102, 54, 0.54)' : 'rgba(54, 96, 56, 0.52)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(fl.x, fl.y + 7);
          ctx.quadraticCurveTo(fl.x + sway * 0.4, fl.y + 3.5, fl.x + sway, fl.y);
          ctx.stroke();

          ctx.fillStyle = sw.autumn > 0.55 && i % 2 === 0 ? '#efb454' : fl.color;
          ctx.beginPath();
          ctx.arc(fl.x + sway, fl.y, fl.r * flowerScale, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(232, 174, 58, 0.78)';
          ctx.beginPath();
          ctx.arc(fl.x + sway, fl.y, fl.r * 0.36 * flowerScale, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1.0;
      }

      // 前景草簇随四季换色：春嫩青 / 夏深翠 / 秋金褐 / 冬银霜冷青
      const mixTone = (cSpr, cSum, cAut, cWin, a) => {
        const r = (sw.spring * cSpr[0] + sw.summer * cSum[0] + sw.autumn * cAut[0] + sw.winter * cWin[0]) | 0;
        const g = (sw.spring * cSpr[1] + sw.summer * cSum[1] + sw.autumn * cAut[1] + sw.winter * cWin[1]) | 0;
        const b = (sw.spring * cSpr[2] + sw.summer * cSum[2] + sw.autumn * cAut[2] + sw.winter * cWin[2]) | 0;
        return `rgba(${r}, ${g}, ${b}, ${a})`;
      };
      const tones = [
        mixTone([56, 108, 58], [30, 68, 48],  [124, 90, 42],  [126, 152, 176], 0.76),
        mixTone([86, 140, 62], [48, 96, 56],  [162, 114, 48], [168, 192, 214], 0.70),
        mixTone([132, 178, 72],[84, 134, 64], [198, 146, 58], [218, 232, 246], 0.66),
      ];
      for (let i = 0; i < this.fgTufts.length; i++) {
        const tf = this.fgTufts[i];
        ctx.fillStyle = 'rgba(32, 60, 44, 0.22)';
        ctx.beginPath();
        ctx.ellipse(tf.x, tf.y + 2, 16, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();

        for (let b = 0; b < tf.blades.length; b++) {
          const bl = tf.blades[b];
          const ang = bl.baseAngle + windLean + Math.sin(t * 2.4 + tf.phase + b) * 0.08;
          const bx = tf.x + bl.ox;
          const by = tf.y + 2;
          const tipX = bx + Math.sin(ang) * bl.len;
          const tipY = by - Math.cos(ang) * bl.len;
          const midX = bx + Math.sin(ang * 0.55) * bl.len * 0.52;
          const midY = by - Math.cos(ang * 0.55) * bl.len * 0.52;
          const hw = bl.width * 0.5;

          ctx.fillStyle = tones[bl.tone];
          ctx.beginPath();
          ctx.moveTo(bx - hw, by);
          ctx.quadraticCurveTo(midX - hw * 0.45, midY, tipX, tipY);
          ctx.quadraticCurveTo(midX + hw * 0.45, midY, bx + hw, by);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();
    }

    /** 1.16x 前景景深柔焦底边灌木框架 */
    renderForegroundFraming(ctx) {
      ctx.save();
      for (let i = 0; i < this.fgBushes.length; i++) {
        const bs = this.fgBushes[i];
        ctx.save();
        ctx.translate(bs.x, bs.y);
        ctx.scale(bs.rx, bs.ry);
        const g = ctx.createRadialGradient(0, -0.15, 0.08, 0, 0, 1);
        g.addColorStop(0, bs.dark ? 'rgba(30, 62, 48, 0.72)' : 'rgba(46, 86, 56, 0.60)');
        g.addColorStop(0.62, bs.dark ? 'rgba(30, 62, 48, 0.28)' : 'rgba(46, 86, 56, 0.22)');
        g.addColorStop(1, 'rgba(30, 62, 48, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.SceneryRenderer = SceneryRenderer;
})(window);
