// 纯程序水墨矢量引擎 v2：彻底废除“沿边盖章”，改用连续变宽书法多边形 + 留白折痕 + 宣纸吸墨质感

export const INK = {
  CHAR:        '#14100d', // 焦墨：结构重压、发髻、帽檐底影、刀背
  DARK:        '#211b16', // 浓墨：近侧衣袍、大氅主面、近侧肢体
  HEAVY:       '#3a3129', // 重墨：中层布料、肩披层次、远侧手臂
  LIGHT:       '#5e5144', // 淡墨：远侧腿、远景残影
  CLEAR:       '#8c7e6c', // 清墨：远山烟岚、枯草淡影
  PAPER:       '#ece1c9', // 生宣本色（用于“计白当黑”留白领口与飞白裂丝）
  PAPER_BRIGHT:'#f6eedb', // 宣纸高光
  CINNABAR:    '#9f281f', // 沉稳朱砂：腰绳、刀穗、笠顶结
  CINNABAR_DK: '#6d1b15',
  GOLD:        '#c89b44', // 残金：刀镡、甲扣
  STEEL:       '#e7dfd0', // 寒铁刃面
  STEEL_EDGE:  '#faf5e8', // 刀锋冷白
};

/** Phase 5 Style E「玄墨领域」纯黑白线条 + 唯一朱红视觉规范常量 */
export const INK_DOMAIN = Object.freeze({
  PAPER:        '#f5f1e6', // 素白宣纸底
  INK:          '#110f0d', // 极浓焦墨剪影与等高线
  INK_SOFT:     '#3a3530', // 皴擦灰墨
  STROKE_WHITE: '#f5f1e6', // 纯黑剪影外缘素白描边
  CRIMSON:      '#c82b20', // 唯一朱红（杀招「危」/ 弹反 / 死印 / 火油）
  CRIMSON_GLOW: 'rgba(200, 43, 32, 0.32)',
});

/** 绘制 Style E 0.65s 领域展开/收拢的奔涌墨浪前缘（纯程序笔触环，零额外离屏开销） */
export function drawInkDomainWaveRing(ctx, ox, oy, radius, alpha = 1, { time = 0, label = '' } = {}) {
  if (radius <= 2 || alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  const segs = 44;
  ctx.beginPath();
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const wob = 1 + Math.sin(a * 7 + time * 4.5) * 0.032 + Math.cos(a * 11 - time * 3.1) * 0.018;
    const px = ox + Math.cos(a) * radius * wob;
    const py = oy + Math.sin(a) * radius * wob;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.strokeStyle = INK_DOMAIN.INK;
  ctx.lineWidth = 14 * alpha + 3;
  ctx.stroke();

  ctx.strokeStyle = INK_DOMAIN.CRIMSON;
  ctx.lineWidth = 2.6 * alpha + 0.8;
  ctx.setLineDash([22, 16]);
  ctx.stroke();
  ctx.setLineDash([]);

  if (label && alpha > 0.35) {
    ctx.fillStyle = INK_DOMAIN.CRIMSON;
    ctx.font = 'bold 13px "Songti SC", "STSong", serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, ox, oy - Math.min(radius * 0.35, 96));
  }
  ctx.restore();
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash1(n) {
  let x = Math.imul(n ^ 0x45d9f3b, 0x119de1f3);
  x = (x ^ (x >>> 16)) >>> 0;
  return (x / 4294967296);
}

function valueNoise2D(x, y, period) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const ux = xf * xf * (3 - 2 * xf);
  const uy = yf * yf * (3 - 2 * yf);
  const h = (ix, iy) => {
    const px = ((ix % period) + period) % period;
    const py = ((iy % period) + period) % period;
    return hash1(px * 374761 + py * 668265 + 17);
  };
  const a = h(xi, yi);
  const b = h(xi + 1, yi);
  const c = h(xi, yi + 1);
  const d = h(xi + 1, yi + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** 烘焙真正细腻、无圆形斑块的无缝生宣纸纹理（低频平滑色温 + 极细桑皮纤维） */
export function bakeRicePaper(size = 512) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // 无缝平铺多频平滑噪声（完全告别旧版圆形水印斑块）
      const n1 = valueNoise2D((x / size) * 4, (y / size) * 4, 4);
      const n2 = valueNoise2D((x / size) * 12, (y / size) * 12, 12);
      const n3 = valueNoise2D((x / size) * 32, (y / size) * 32, 32);
      const grain = hash1(x * 73856093 ^ y * 19349663) - 0.5;
      const cloud = (n1 * 0.55 + n2 * 0.30 + n3 * 0.15) - 0.5;

      const r = 236 + cloud * 16 + grain * 5;
      const gr = 225 + cloud * 15 + grain * 5;
      const b = 201 + cloud * 13 + grain * 4;
      const idx = (y * size + x) * 4;
      data[idx]     = Math.max(0, Math.min(255, r));
      data[idx + 1] = Math.max(0, Math.min(255, gr));
      data[idx + 2] = Math.max(0, Math.min(255, b));
      data[idx + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);

  // 极轻桑皮细纤维（低透明度、极细线宽，不抢角色主体）
  const rnd = mulberry32(9023);
  for (let i = 0; i < 420; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const len = 5 + rnd() * 16;
    const ang = rnd() * Math.PI * 2;
    g.strokeStyle = rnd() > 0.45 ? 'rgba(116, 92, 64, 0.048)' : 'rgba(255, 250, 238, 0.065)';
    g.lineWidth = 0.45 + rnd() * 0.45;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(
      x + Math.cos(ang) * len * 0.5 + (rnd() - 0.5) * 3,
      y + Math.sin(ang) * len * 0.5 + (rnd() - 0.5) * 3,
      x + Math.cos(ang) * len,
      y + Math.sin(ang) * len,
    );
    g.stroke();
  }
  return c;
}

/** 烘焙纸纹吸墨叠层（叠加在角色离屏画布上，让纯色墨块透出宣纸肌理） */
export function bakeInkToothPattern(size = 256) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const data = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n1 = valueNoise2D((x / size) * 16, (y / size) * 16, 16);
      const n2 = valueNoise2D((x / size) * 48, (y / size) * 48, 48);
      const v = n1 * 0.6 + n2 * 0.4;
      // 明亮微粒，经 source-atop 极低不透明度叠在墨色上，呈现“墨透纸纹”
      const idx = (y * size + x) * 4;
      data[idx] = 236;
      data[idx + 1] = 225;
      data[idx + 2] = 201;
      data[idx + 3] = v > 0.58 ? Math.round((v - 0.58) * 135) : 0;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** 烘焙柔和接地水墨淡影（用于脚下着地暗晕，非边缘盖章） */
function bakeGroundShadow() {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 56;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(80, 28, 6, 80, 28, 74);
  grad.addColorStop(0, 'rgba(26, 20, 15, 0.34)');
  grad.addColorStop(0.55, 'rgba(34, 26, 20, 0.16)');
  grad.addColorStop(1, 'rgba(34, 26, 20, 0)');
  g.fillStyle = grad;
  g.beginPath();
  g.ellipse(80, 28, 76, 24, 0, 0, Math.PI * 2);
  g.fill();
  return c;
}

export function createBrushBank() {
  return {
    paper: bakeRicePaper(512),
    inkTooth: bakeInkToothPattern(256),
    groundShadow: bakeGroundShadow(),
  };
}

/** 3/4 俯视角统一低仰角斜影光源向量（随暮沙/朔风/血月三时辰自然切换方向与长短） */
export function getSunShadowVector(timeId = 'dusk') {
  if (timeId === 'wind') {
    return { dx: 0.64, dy: 0.36, alpha: 0.21, rgb: '30, 24, 18' };
  }
  if (timeId === 'night') {
    return { dx: -0.84, dy: 0.46, alpha: 0.25, rgb: '12, 16, 24' };
  }
  // dusk：低垂西斜残阳，从左上拉出修长苍凉的水墨斜影
  return { dx: 1.16, dy: 0.44, alpha: 0.27, rgb: '26, 19, 14' };
}

/**
 * 3/4 俯视角统一斜向水墨投影（贴地渐变长影 + 脚底柔焦暗晕）
 * shape: 'pillar' | 'human' | 'canopy' | 'low'
 */
export function drawCastInkShadow(ctx, x, y, {
  height = 72,
  radiusX = 16,
  radiusY = 6.5,
  timeId = 'dusk',
  alphaScale = 1.0,
  shape = 'pillar',
  stretch = 1.0,
} = {}) {
  const sv = getSunShadowVector(timeId);
  const a = sv.alpha * alphaScale;
  if (a <= 0.005) return;

  const sx = sv.dx * height * stretch;
  const sy = sv.dy * height * stretch;
  const tipX = x + sx;
  const tipY = y + sy;
  const len = Math.hypot(sx, sy) || 1;
  const nx = -sy / len;
  const ny = sx / len;

  ctx.save();
  // 1. 斜向延伸水墨长影（由脚底向远处柔淡晕散，无硬几何边）
  const grad = ctx.createLinearGradient(x, y, tipX, tipY);
  grad.addColorStop(0, `rgba(${sv.rgb}, ${(a * 0.96).toFixed(3)})`);
  grad.addColorStop(0.55, `rgba(${sv.rgb}, ${(a * 0.54).toFixed(3)})`);
  grad.addColorStop(1, `rgba(${sv.rgb}, 0)`);
  ctx.fillStyle = grad;

  if (shape === 'reed') {
    // 写意芦苇纤细簇影：顺日光斜逸的淡墨细苇影 + 羽化根影，彻底告别大灰方框投影！
    const bladeN = radiusX > 20 ? 6 : 4;
    const seed = Math.round(x) * 0.13 + Math.round(y) * 0.19;
    ctx.lineCap = 'round';
    for (let i = 0; i < bladeN; i++) {
      const u = bladeN > 1 ? (i / (bladeN - 1)) * 2 - 1 : 0;
      const ox = u * (radiusX * 0.56);
      const oy = Math.sin(seed + i * 2.7) * (radiusY * 0.35);
      const lenMul = 0.72 + ((Math.sin(seed + i * 5.1) + 1) * 0.24);
      const bx = x + ox, by = y + oy;
      const ex = bx + sx * lenMul + u * 6;
      const ey = by + sy * lenMul + oy * 0.4;
      const gBlade = ctx.createLinearGradient(bx, by, ex, ey);
      gBlade.addColorStop(0, `rgba(${sv.rgb}, ${(a * 0.65).toFixed(3)})`);
      gBlade.addColorStop(0.6, `rgba(${sv.rgb}, ${(a * 0.28).toFixed(3)})`);
      gBlade.addColorStop(1, `rgba(${sv.rgb}, 0)`);
      ctx.strokeStyle = gBlade;
      ctx.lineWidth = radiusX > 20 ? 2.6 : 1.9;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo((bx + ex) * 0.5 + u * 4, (by + ey) * 0.5 - 2, ex, ey);
      ctx.stroke();
    }
    const cg = ctx.createRadialGradient(x, y, 2, x, y, radiusX * 0.92);
    cg.addColorStop(0, `rgba(${sv.rgb}, ${(a * 0.52).toFixed(3)})`);
    cg.addColorStop(0.55, `rgba(${sv.rgb}, ${(a * 0.18).toFixed(3)})`);
    cg.addColorStop(1, `rgba(${sv.rgb}, 0)`);
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(x, y, radiusX * 0.92, radiusY * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (shape === 'mound' || shape === 'low') {
    // 轮廓贴合丘石/倒地躯体柔影：无任何垂向梯形边角，顺日照方向自然拉长的柔墨椭圆晕影！
    const isLow = shape === 'low';
    const midX = x + sx * (isLow ? 0.28 : 0.42);
    const midY = y + sy * (isLow ? 0.28 : 0.42);
    const majorR = isLow ? Math.max(radiusX * 1.05, len * 0.55 + radiusX * 0.52) : Math.max(radiusX * 1.05, len * 0.62 + radiusX * 0.42);
    const minorR = isLow ? Math.max(radiusY * 1.12, 9) : Math.max(radiusY * 1.15, radiusX * 0.36);
    const rot = isLow ? Math.atan2(sy, sx) * 0.35 : Math.atan2(sy, sx);

    ctx.save();
    ctx.translate(midX, midY);
    ctx.rotate(rot);
    const mg = ctx.createRadialGradient(-majorR * 0.20, 0, minorR * 0.15, 0, 0, majorR);
    mg.addColorStop(0, `rgba(${sv.rgb}, ${(a * (isLow ? 0.68 : 0.78)).toFixed(3)})`);
    mg.addColorStop(0.58, `rgba(${sv.rgb}, ${(a * (isLow ? 0.28 : 0.34)).toFixed(3)})`);
    mg.addColorStop(1, `rgba(${sv.rgb}, 0)`);
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.ellipse(0, 0, majorR, minorR, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 紧贴底部的柔化接触暗晕
    const cg = ctx.createRadialGradient(x, y + 1, Math.min(radiusX, radiusY) * 0.15, x, y + 1, radiusX * 1.02);
    cg.addColorStop(0, `rgba(${sv.rgb}, ${(a * (isLow ? 0.85 : 1.05)).toFixed(3)})`);
    cg.addColorStop(0.60, `rgba(${sv.rgb}, ${(a * 0.36).toFixed(3)})`);
    cg.addColorStop(1, `rgba(${sv.rgb}, 0)`);
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(x, y + 1, radiusX * 1.02, radiusY * 1.05, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (shape === 'canopy') {
    // 棚顶/牌坊类宽体斜影（保持 3/4 矩形透视平行四边形）
    const hw = radiusX;
    const hd = radiusY;
    ctx.beginPath();
    ctx.moveTo(x - hw, y - hd * 0.4);
    ctx.lineTo(x + hw, y - hd * 0.4);
    ctx.lineTo(tipX + hw * 0.96, tipY + hd * 0.5);
    ctx.lineTo(tipX - hw * 0.96, tipY + hd * 0.5);
    ctx.closePath();
    ctx.fill();
  } else if (shape === 'human') {
    const baseW = Math.max(8, radiusX * 0.58);
    const midW = Math.max(10, radiusX * 0.78);
    const tipW = Math.max(5, radiusX * 0.42);
    const m1x = x + sx * 0.55, m1y = y + sy * 0.55;
    const m2x = x + sx * 0.84, m2y = y + sy * 0.84;
    ctx.beginPath();
    ctx.moveTo(x + nx * baseW, y + ny * baseW);
    ctx.quadraticCurveTo(m1x + nx * midW, m1y + ny * midW, m2x + nx * tipW, m2y + ny * tipW);
    ctx.quadraticCurveTo(tipX + (sx / len) * 6, tipY + (sy / len) * 6, m2x - nx * tipW, m2y - ny * tipW);
    ctx.quadraticCurveTo(m1x - nx * midW, m1y - ny * midW, x - nx * baseW, y - ny * baseW);
    ctx.closePath();
    ctx.fill();
  } else {
    const baseW = Math.max(4.5, radiusX * (shape === 'low' ? 0.92 : 0.74));
    const tipW = Math.max(2.5, radiusX * (shape === 'low' ? 0.65 : 0.36));
    ctx.beginPath();
    ctx.moveTo(x + nx * baseW, y + ny * baseW);
    ctx.lineTo(tipX + nx * tipW, tipY + ny * tipW);
    ctx.quadraticCurveTo(tipX + (sx / len) * (tipW * 1.1), tipY + (sy / len) * (tipW * 1.1), tipX - nx * tipW, tipY - ny * tipW);
    ctx.lineTo(x - nx * baseW, y - ny * baseW);
    ctx.closePath();
    ctx.fill();
  }

  // 2. 紧贴地面的接触重墨影（把人物和景物稳稳“按”在沙地上）
  const cg = ctx.createRadialGradient(x, y, Math.min(radiusX, radiusY) * 0.15, x, y, Math.max(radiusX, radiusY));
  cg.addColorStop(0, `rgba(${sv.rgb}, ${(a * 1.18).toFixed(3)})`);
  cg.addColorStop(0.62, `rgba(${sv.rgb}, ${(a * 0.50).toFixed(3)})`);
  cg.addColorStop(1, `rgba(${sv.rgb}, 0)`);
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 矮垣/长墙段统一斜向投射长影 */
export function drawWallCastShadow(ctx, x1, x2, y, h, timeId = 'dusk', alphaScale = 1.0) {
  const sv = getSunShadowVector(timeId);
  const a = sv.alpha * alphaScale;
  if (a <= 0.005) return;
  const sx = sv.dx * h * 0.92;
  const sy = sv.dy * h * 0.92;
  ctx.save();
  const grad = ctx.createLinearGradient(x1, y, x1 + sx, y + sy);
  grad.addColorStop(0, `rgba(${sv.rgb}, ${(a * 1.05).toFixed(3)})`);
  grad.addColorStop(0.65, `rgba(${sv.rgb}, ${(a * 0.45).toFixed(3)})`);
  grad.addColorStop(1, `rgba(${sv.rgb}, 0)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(x1 + 4, y + 1);
  ctx.lineTo(x2 - 4, y + 1);
  ctx.quadraticCurveTo(x2 + sx * 0.5 + 4, y + sy * 0.5 + 3, x2 + sx - 6, y + sy + 3);
  ctx.lineTo(x1 + sx + 6, y + sy + 3);
  ctx.quadraticCurveTo(x1 + sx * 0.5 - 4, y + sy * 0.5 + 3, x1 + 4, y + 1);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Catmull-Rom 样条细化：将稀疏控制点插值为顺滑书法曲线 */
export function sampleSpline(pts, segsPerSpan = 7) {
  if (!pts || pts.length < 2) return pts || [];
  if (pts.length === 2) {
    const out = [];
    for (let i = 0; i <= segsPerSpan; i++) {
      const t = i / segsPerSpan;
      out.push({
        x: pts[0].x + (pts[1].x - pts[0].x) * t,
        y: pts[0].y + (pts[1].y - pts[0].y) * t,
      });
    }
    return out;
  }
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const count = i === pts.length - 2 ? segsPerSpan : segsPerSpan - 1;
    for (let s = 0; s <= count; s++) {
      const t = s / segsPerSpan;
      const t2 = t * t;
      const t3 = t2 * t;
      const x = 0.5 * (
        (2 * p1.x) +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3
      );
      const y = 0.5 * (
        (2 * p1.y) +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3
      );
      out.push({ x, y });
    }
  }
  return out;
}

/**
 * 连续变宽书法多边形笔触（彻底取代盖章，零毛毛虫、零锯齿）
 * - 支持任意宽度函数 widthFn(u) 或三段提按 (wStart, wMid, wEnd)
 * - 可选内部枯笔飞白细丝（严格沿笔势流向镂刻，而非在边缘瞎盖点）
 */
export function drawCalligraphicRibbon(ctx, rawPts, {
  wStart = 6,
  wMid = 10,
  wEnd = 2,
  widthFn = null,
  fillStyle = INK.DARK,
  alpha = 1.0,
  wobble = 0.45,
  seed = 1,
  dryStreaks = 0,       // 0~2 条内部顺势飞白细丝
  paperColor = INK.PAPER,
  capStart = true,
  capEnd = false,
} = {}) {
  const pts = sampleSpline(rawPts, 7);
  if (pts.length < 2) return;

  const left = [];
  const right = [];
  const n = pts.length;

  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(n - 1, i + 1)];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    const nx = -ty / len;
    const ny = tx / len;

    let halfW;
    if (widthFn) {
      halfW = Math.max(0.25, widthFn(u) * 0.5);
    } else {
      const w = u < 0.45
        ? wStart + (wMid - wStart) * Math.sin((u / 0.45) * Math.PI * 0.5)
        : wMid + (wEnd - wMid) * Math.pow((u - 0.45) / 0.55, 1.35);
      halfW = Math.max(0.25, w * 0.5);
    }

    // 极克制的低频运笔自然起伏（绝非毛刺锯齿）
    const waveL = Math.sin(u * 11.3 + seed * 1.7) * wobble * Math.min(1, halfW * 0.25);
    const waveR = Math.cos(u * 9.7 + seed * 2.3) * wobble * Math.min(1, halfW * 0.25);

    left.push({ x: pts[i].x + nx * (halfW + waveL), y: pts[i].y + ny * (halfW + waveL) });
    right.push({ x: pts[i].x - nx * (halfW + waveR), y: pts[i].y - ny * (halfW + waveR) });
  }

  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = fillStyle;
  ctx.beginPath();
  ctx.moveTo(left[0].x, left[0].y);
  for (let i = 1; i < n; i++) ctx.lineTo(left[i].x, left[i].y);
  if (capEnd) {
    const tip = pts[n - 1];
    const prev = pts[n - 2];
    const ang = Math.atan2(tip.y - prev.y, tip.x - prev.x);
    const rEnd = Math.hypot(left[n - 1].x - right[n - 1].x, left[n - 1].y - right[n - 1].y) * 0.5;
    ctx.lineTo(tip.x + Math.cos(ang) * rEnd * 0.85, tip.y + Math.sin(ang) * rEnd * 0.85);
  }
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
  if (capStart) {
    const p0 = pts[0];
    const p1 = pts[1];
    const ang = Math.atan2(p0.y - p1.y, p0.x - p1.x);
    const rSt = Math.hypot(left[0].x - right[0].x, left[0].y - right[0].y) * 0.5;
    ctx.quadraticCurveTo(
      p0.x + Math.cos(ang) * rSt * 0.75,
      p0.y + Math.sin(ang) * rSt * 0.75,
      left[0].x, left[0].y,
    );
  }
  ctx.closePath();
  ctx.fill();

  // 顺势枯笔飞白细丝（仅在笔势中后段出现，清透克制）
  if (dryStreaks > 0 && n >= 6) {
    ctx.strokeStyle = paperColor;
    ctx.lineCap = 'round';
    for (let s = 0; s < dryStreaks; s++) {
      const bias = s === 0 ? 0.34 : 0.68;
      const startIdx = Math.floor(n * (0.28 + s * 0.16));
      ctx.globalAlpha = alpha * (s === 0 ? 0.42 : 0.28);
      ctx.lineWidth = s === 0 ? 1.15 : 0.85;
      ctx.beginPath();
      for (let i = startIdx; i < n; i++) {
        const fx = left[i].x * bias + right[i].x * (1 - bias);
        const fy = left[i].y * bias + right[i].y * (1 - bias);
        if (i === startIdx) ctx.moveTo(fx, fy);
        else ctx.lineTo(fx, fy);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * 写意平滑水墨布料面片（用于大氅、衣袍、开衩衣摆、裤腿）
 * - 左右两侧经 Catmull-Rom 样条平滑，下摆支持自然波浪/残缺燕尾，无任何矩形切边或边缘盖章
 */
export function drawInkSilhouetteSheet(ctx, rawLeft, rawRight, {
  fillTop = INK.DARK,
  fillBot = INK.HEAVY,
  alpha = 1.0,
  rimLight = true,
  folds = [],           // 数组元素为 [0..1] 区间偏移，沿布料走向绘出留白衣褶或浓墨暗折
  hemNotch = false,     // 下摆自然风蚀流苏燕尾
  silhouetteOnly = false,
} = {}) {
  const left = sampleSpline(rawLeft, 6);
  const right = sampleSpline(rawRight, 6);
  const n = Math.min(left.length, right.length);
  if (n < 2) return;

  ctx.save();
  ctx.globalAlpha *= alpha;

  const topMidX = (left[0].x + right[0].x) * 0.5;
  const topMidY = (left[0].y + right[0].y) * 0.5;
  const botMidX = (left[n - 1].x + right[n - 1].x) * 0.5;
  const botMidY = (left[n - 1].y + right[n - 1].y) * 0.5;

  if (silhouetteOnly) {
    ctx.fillStyle = INK.CHAR;
  } else {
    const grad = ctx.createLinearGradient(topMidX, topMidY, botMidX, botMidY);
    grad.addColorStop(0, fillTop);
    grad.addColorStop(0.68, fillTop);
    grad.addColorStop(1, fillBot);
    ctx.fillStyle = grad;
  }

  ctx.beginPath();
  ctx.moveTo(left[0].x, left[0].y);
  for (let i = 1; i < n; i++) ctx.lineTo(left[i].x, left[i].y);

  // 下摆收口：自然弧形飘摆或风蚀开衩，绝不是直尺画的平底！
  const lEnd = left[n - 1];
  const rEnd = right[n - 1];
  const dx = rEnd.x - lEnd.x;
  const dy = rEnd.y - lEnd.y;
  const nx = -dy;
  const ny = dx;
  const hLen = Math.hypot(dx, dy) || 1;
  const unx = nx / hLen;
  const uny = ny / hLen;

  if (hemNotch && hLen > 12) {
    const p1 = { x: lEnd.x + dx * 0.26 + unx * 3.5, y: lEnd.y + dy * 0.26 + uny * 3.5 };
    const p2 = { x: lEnd.x + dx * 0.44 - unx * 6.5, y: lEnd.y + dy * 0.44 - uny * 6.5 };
    const p3 = { x: lEnd.x + dx * 0.68 + unx * 4.2, y: lEnd.y + dy * 0.68 + uny * 4.2 };
    const p4 = { x: lEnd.x + dx * 0.84 - unx * 3.5, y: lEnd.y + dy * 0.84 - uny * 3.5 };
    ctx.quadraticCurveTo(p1.x, p1.y, p2.x, p2.y);
    ctx.quadraticCurveTo(p3.x, p3.y, p4.x, p4.y);
    ctx.lineTo(rEnd.x, rEnd.y);
  } else {
    ctx.quadraticCurveTo(
      lEnd.x + dx * 0.5 + unx * 4,
      lEnd.y + dy * 0.5 + uny * 4,
      rEnd.x, rEnd.y,
    );
  }

  for (let i = n - 2; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
  ctx.closePath();
  ctx.fill();

  if (!silhouetteOnly) {
    // 内部流畅衣褶（留白折光 + 深墨折影，用变宽细笔划出布料垂坠感）
    for (const f of folds) {
      const bias = typeof f === 'number' ? f : f.bias;
      const isDark = typeof f === 'object' && f.dark;
      const foldPts = [];
      const start = Math.floor(n * 0.14);
      const end = Math.max(start + 2, Math.floor(n * 0.94));
      for (let i = start; i < end; i++) {
        foldPts.push({
          x: left[i].x * bias + right[i].x * (1 - bias),
          y: left[i].y * bias + right[i].y * (1 - bias),
        });
      }
      drawCalligraphicRibbon(ctx, foldPts, {
        wStart: 0.6,
        wMid: isDark ? 2.6 : 1.7,
        wEnd: 0.3,
        fillStyle: isDark ? 'rgba(14, 10, 8, 0.42)' : 'rgba(238, 227, 202, 0.25)',
        alpha: 1,
        wobble: 0.15,
        capStart: false,
      });
    }

    // 受光轮廓一抹克制留白高光（把大氅与身体从暗部中切分出来）
    if (rimLight) {
      drawCalligraphicRibbon(ctx, left.slice(0, Math.max(3, Math.floor(n * 0.72))), {
        wStart: 0.7,
        wMid: 1.5,
        wEnd: 0.2,
        fillStyle: 'rgba(246, 238, 219, 0.30)',
        alpha: 1,
        wobble: 0.1,
        capStart: false,
      });
    }
  }
  ctx.restore();
}

/**
 * 参数化狂草刀光月牙（36段平滑曲线 + 笔锋提按 + 飞白破丝 + 甩尾枯笔丝）
 * - 彻底告别稀疏帧连线导致的折角“蝙蝠翼”穿帮
 * - headT / tailT 控制刀光前沿与拖尾进度，1:1 紧贴刀刃挥斩方向
 */
export function drawCalligraphicSlashArc(ctx, {
  cx, cy,
  radius = 108,
  scaleX = 1.0,
  scaleY = 0.94,
  startAngle = -2.35,
  endAngle = 0.58,
  rotation = 0,
  tiltY = 1.0,
  headT = 1.0,
  tailT = 0.0,
  thickness = 38,
  alpha = 1.0,
  accentColor = INK.CINNABAR,
  heavy = false,
  silhouetteOnly = false,
  seed = 1,
} = {}) {
  const spanT = headT - tailT;
  if (spanT <= 0.015 || alpha <= 0.01) return;

  const segs = 36;
  const outer = [];
  const inner = [];
  const accentInner = [];
  const dir = endAngle >= startAngle ? 1 : -1;
  const cosR = rotation ? Math.cos(rotation) : 1;
  const sinR = rotation ? Math.sin(rotation) : 0;

  const projectPt = (lx, ly) => {
    if (!rotation && tiltY === 1.0) return { x: cx + lx, y: cy + ly };
    const wx = lx * cosR - ly * sinR;
    const wy = (lx * sinR + ly * cosR) * tiltY;
    return { x: cx + wx, y: cy + wy };
  };

  for (let i = 0; i <= segs; i++) {
    const u = i / segs; // 0 = trailing tail, 1 = leading razor tip
    const t = tailT + spanT * u;
    const ang = startAngle + (endAngle - startAngle) * t;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);

    // 狂草笔锋宽度包络：前端 88% 处最锋利饱满，尾端渐细甩墨，收尖极锐
    const bodyProfile = Math.pow(Math.sin(Math.pow(u, 0.78) * Math.PI), 0.72);
    const tipBoost = Math.pow(u, 0.45);
    const ripple = 1 + Math.sin(u * 13.7 + seed * 2.1) * 0.06;
    const w = thickness * bodyProfile * (0.35 + 0.65 * tipBoost) * ripple;

    const rOut = radius + w * 0.22;
    const rIn = Math.max(14, radius - w * 0.88);
    const rAcc = Math.max(18, radius - w * (heavy ? 0.34 : 0.26));

    outer.push(projectPt(ca * rOut * scaleX, sa * rOut * scaleY));
    inner.push(projectPt(ca * rIn * scaleX,  sa * rIn * scaleY));
    accentInner.push(projectPt(ca * rAcc * scaleX, sa * rAcc * scaleY));
  }

  ctx.save();
  ctx.globalAlpha *= alpha;

  // 1. 焦墨狂草主月牙
  ctx.fillStyle = INK.CHAR;
  ctx.beginPath();
  ctx.moveTo(outer[0].x, outer[0].y);
  for (let i = 1; i <= segs; i++) ctx.lineTo(outer[i].x, outer[i].y);
  for (let i = segs; i >= 0; i--) ctx.lineTo(inner[i].x, inner[i].y);
  ctx.closePath();
  ctx.fill();

  if (!silhouetteOnly) {
    // 2. 浓淡渐变朱砂 / 熔金内锋（贴合外刃，不发灰不浑浊）
    const leadPt = outer[segs];
    const tailPt = outer[Math.floor(segs * 0.2)];
    const grad = ctx.createLinearGradient(tailPt.x, tailPt.y, leadPt.x, leadPt.y);
    if (accentColor === INK.GOLD) {
      grad.addColorStop(0, 'rgba(184, 126, 36, 0.15)');
      grad.addColorStop(0.55, 'rgba(218, 166, 62, 0.85)');
      grad.addColorStop(1, '#fff3c4');
    } else {
      grad.addColorStop(0, 'rgba(138, 28, 22, 0.18)');
      grad.addColorStop(0.55, 'rgba(198, 46, 34, 0.88)');
      grad.addColorStop(1, '#ff9c78');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(outer[3].x, outer[3].y);
    for (let i = 4; i <= segs; i++) ctx.lineTo(outer[i].x, outer[i].y);
    for (let i = segs; i >= 3; i--) ctx.lineTo(accentInner[i].x, accentInner[i].y);
    ctx.closePath();
    ctx.fill();

    // 3. 宣纸留白飞白破丝（2 条随弧线流动的干笔裂隙，赋予真毛笔速度感）
    const drawStreak = (bias, startRatio, endRatio, lw, op) => {
      const i0 = Math.floor(segs * startRatio);
      const i1 = Math.floor(segs * endRatio);
      if (i1 <= i0 + 1) return;
      ctx.save();
      ctx.globalAlpha = alpha * op;
      ctx.strokeStyle = INK.PAPER;
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = i0; i <= i1; i++) {
        const fx = outer[i].x * bias + inner[i].x * (1 - bias);
        const fy = outer[i].y * bias + inner[i].y * (1 - bias);
        if (i === i0) ctx.moveTo(fx, fy);
        else ctx.lineTo(fx, fy);
      }
      ctx.stroke();
      ctx.restore();
    };
    drawStreak(0.56, 0.12, 0.88, heavy ? 2.1 : 1.4, 0.52);
    drawStreak(0.32, 0.06, 0.72, heavy ? 1.5 : 1.0, 0.36);

    // 4. 炽白极锐外刃锋线（集中在挥刀前沿 40%..100%）
    ctx.save();
    ctx.globalAlpha = alpha * 0.94;
    ctx.strokeStyle = INK.STEEL_EDGE;
    ctx.lineWidth = heavy ? 2.8 : 1.8;
    ctx.lineCap = 'round';
    const s0 = Math.floor(segs * 0.36);
    ctx.beginPath();
    for (let i = s0; i <= segs; i++) {
      if (i === s0) ctx.moveTo(outer[i].x, outer[i].y);
      else ctx.lineTo(outer[i].x, outer[i].y);
    }
    ctx.stroke();
    ctx.restore();

    // 5. 甩尾飞墨散锋（2 缕外缘切向细丝，增强狂草张力）
    if (heavy) {
      for (const offsetR of [1.07, 0.84]) {
        const wispPts = [];
        for (let k = 0; k <= 8; k++) {
          const u = 0.08 + (k / 8) * 0.62;
          const t = tailT + spanT * u;
          const ang = startAngle + (endAngle - startAngle) * t - dir * (1 - u) * 0.05;
          wispPts.push(projectPt(
            Math.cos(ang) * radius * offsetR * scaleX,
            Math.sin(ang) * radius * offsetR * scaleY,
          ));
        }
        drawCalligraphicRibbon(ctx, wispPts, {
          wStart: 0.4, wMid: 2.2, wEnd: 0.5,
          fillStyle: INK.CHAR, alpha: alpha * 0.62, wobble: 0.2, capStart: false,
        });
      }
    }
  }
  ctx.restore();
}

/**
 * 重劈 / 崩山斩 裂地墨痕（非对称顺势扇形龟裂 + 中心劈口墨槽，彻底告别蜘蛛脚与黄圈）
 */
export function drawEarthCleftCracks(ctx, x, y, faceSign, scale, alpha, silhouetteOnly = false, angle = null) {
  if (alpha <= 0.01) return;
  const f = faceSign || 1;
  const ang = typeof angle === 'number' ? angle : (f === 1 ? 0 : Math.PI);
  const cosA = Math.cos(ang);
  const sinA = Math.sin(ang);
  const ySquash = 1.0 - 0.28 * Math.abs(sinA);
  const mapPt = (lx, ly) => ({
    x: (lx * cosA - ly * sinA) * scale,
    y: (lx * sinA + ly * cosA) * ySquash * scale,
  });

  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;

  // 1. 砸地中心深墨劈口与沙尘暗凹（3/4 地面透视椭圆，随斩击角旋转）
  if (!silhouetteOnly) {
    const cPos = mapPt(6, 0);
    const crater = ctx.createRadialGradient(cPos.x, cPos.y, 2, cPos.x, cPos.y, 44 * scale);
    crater.addColorStop(0, 'rgba(20, 15, 11, 0.58)');
    crater.addColorStop(0.55, 'rgba(42, 32, 23, 0.24)');
    crater.addColorStop(1, 'rgba(42, 32, 23, 0)');
    ctx.fillStyle = crater;
    ctx.beginPath();
    ctx.ellipse(cPos.x, cPos.y, 46 * scale, 16 * scale, ang * (1 - 0.5 * Math.abs(sinA)), 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. 刀刃嵌入处的主劈槽（顺 2D 斩击方向切入黄土）
  drawCalligraphicRibbon(ctx, [
    mapPt(-16, -1),
    mapPt(8, 1.5),
    mapPt(38, 0.5),
  ], {
    wStart: 2.5 * scale, wMid: 6.2 * scale, wEnd: 1.2 * scale,
    fillStyle: INK.CHAR, wobble: 0.25, capEnd: true,
  });

  // 3. 顺势向前扩散的不对称有机龟裂（全向随刀锋朝向劈裂）
  const fissures = [
    [[0, 0], [26, -6], [54, -12], [76, -8]],
    [[4, 1], [34, 6], [64, 11], [86, 8]],
    [[10, 0], [28, -14], [44, -19]],
    [[6, 2], [20, 15], [36, 20]],
    [[-4, 0], [-24, -7], [-40, -5]],
    [[-6, 1], [-22, 10], [-34, 13]],
  ];
  for (let i = 0; i < fissures.length; i++) {
    const pts = fissures[i].map(([px, py]) => mapPt(px, py));
    drawCalligraphicRibbon(ctx, pts, {
      wStart: (i < 2 ? 3.8 : 2.5) * scale,
      wMid: (i < 2 ? 2.2 : 1.5) * scale,
      wEnd: 0.35,
      fillStyle: silhouetteOnly ? INK.CHAR : 'rgba(22, 17, 13, 0.86)',
      wobble: 0.35,
      seed: i + 3,
    });
  }

  // 4. 劈裂边缘极克制的翻土亮沙棱
  if (!silhouetteOnly) {
    drawCalligraphicRibbon(ctx, [
      mapPt(-12, -3.5),
      mapPt(12, -2.2),
      mapPt(34, -2.8),
    ], {
      wStart: 0.6, wMid: 1.8 * scale, wEnd: 0.4,
      fillStyle: 'rgba(246, 238, 219, 0.55)',
      wobble: 0.15,
    });
  }
  ctx.restore();
}

/**
 * 崩山斩触地瞬间：冲天墨浪气波 + 极短斩裂寒芒（0.00..0.46s 自动消散）
 */
export function drawImpactPlumeWave(ctx, x, y, faceSign, progress, heavy, silhouetteOnly = false, angle = null) {
  const p = Math.max(0, Math.min(1, progress));
  if (p >= 1) return;
  const f = faceSign || 1;
  const ang = typeof angle === 'number' ? angle : (f === 1 ? 0 : Math.PI);
  const dx = Math.cos(ang);
  const dy = Math.sin(ang) * 0.58;
  const latX = -Math.sin(ang) * 0.22;
  const easeOut = 1 - Math.pow(1 - p, 3);
  const fade = Math.pow(1 - p, 1.35);
  const sc = heavy ? 1.18 : 0.85;

  ctx.save();
  ctx.translate(x, y);

  // 1. 全向 2D 前冲墨浪气刃（顺斩击方向贴地前涌同时向上卷起浪锋）
  const waveReach = (34 + easeOut * 84) * sc;
  const waveH = (26 + Math.sin(p * Math.PI * 0.72) * 58) * sc;
  drawCalligraphicRibbon(ctx, [
    { x: -dx * 8 * sc, y: 2 - dy * 8 * sc },
    { x: dx * waveReach * 0.45 + latX * 16 * sc, y: dy * waveReach * 0.45 - waveH * 0.55 },
    { x: dx * waveReach * 0.85 + latX * 22 * sc, y: dy * waveReach * 0.85 - waveH * 0.92 },
    { x: dx * waveReach * 1.08 + latX * 14 * sc, y: dy * waveReach * 1.08 - waveH * 0.62 },
  ], {
    wStart: 12 * sc * fade,
    wMid: 20 * sc * fade,
    wEnd: 1.2,
    fillStyle: INK.CHAR,
    alpha: fade * 0.82,
    dryStreaks: silhouetteOnly ? 0 : 2,
    wobble: 0.4,
  });

  if (!silhouetteOnly) {
    // 浪脊一抹熔金/朱砂残芒
    drawCalligraphicRibbon(ctx, [
      { x: dx * waveReach * 0.18 + latX * 8 * sc,  y: dy * waveReach * 0.18 - waveH * 0.25 },
      { x: dx * waveReach * 0.68 + latX * 18 * sc, y: dy * waveReach * 0.68 - waveH * 0.86 },
      { x: dx * waveReach * 1.02 + latX * 12 * sc, y: dy * waveReach * 1.02 - waveH * 0.66 },
    ], {
      wStart: 2.5 * sc * fade,
      wMid: 5.5 * sc * fade,
      wEnd: 0.6,
      fillStyle: heavy ? INK.GOLD : INK.CINNABAR,
      alpha: fade * 0.88,
      wobble: 0.2,
    });

    // 2. 后方反卷尘浪（平衡砸地动势）
    const backReach = (18 + easeOut * 42) * sc;
    const backH = (16 + easeOut * 28) * sc;
    drawCalligraphicRibbon(ctx, [
      { x: 0, y: 1 },
      { x: -dx * backReach * 0.55 - latX * 10 * sc, y: -dy * backReach * 0.55 - backH * 0.72 },
      { x: -dx * backReach - latX * 12 * sc,        y: -dy * backReach - backH * 0.48 },
    ], {
      wStart: 7 * sc * fade,
      wMid: 10 * sc * fade,
      wEnd: 1.0,
      fillStyle: 'rgba(66, 54, 42, 0.65)',
      alpha: fade * 0.75,
      dryStreaks: 1,
    });

    // 3. 触地 0.00..0.28 极短纵横裂芒闪光（瞬间炸开即逝，提供清脆击打锚点）
    if (p < 0.28) {
      const fp = 1 - p / 0.28;
      ctx.save();
      ctx.globalAlpha = fp * 0.95;
      // 竖直劈裂白金芒
      ctx.fillStyle = INK.PAPER_BRIGHT;
      const vLen = (54 + p * 80) * sc;
      const vW = 7.5 * fp * sc;
      ctx.beginPath();
      ctx.moveTo(0, -vLen);
      ctx.lineTo(vW, -6);
      ctx.lineTo(0, 10);
      ctx.lineTo(-vW, -6);
      ctx.closePath();
      ctx.fill();

      // 贴地横向斩风细芒
      const hLen = (68 + p * 120) * sc;
      const hW = 4.2 * fp * sc;
      ctx.fillStyle = heavy ? '#fff2be' : '#ffcf9e';
      ctx.beginPath();
      ctx.moveTo(-hLen * 0.55, 0);
      ctx.lineTo(0, -hW);
      ctx.lineTo(hLen, 0);
      ctx.lineTo(0, hW);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

/** 蓄力 / 崩山聚势时的向心金墨丝（替代生硬圆圈进度条） */
export function drawGatherQiWisps(ctx, cx, cy, ratio, ready, t, silhouetteOnly = false) {
  if (silhouetteOnly) return;
  ctx.save();
  ctx.translate(cx, cy);
  const count = ready ? 7 : 5;
  for (let i = 0; i < count; i++) {
    const phase = ((t * (ready ? 2.6 : 1.7) + i / count) % 1);
    const ang = (i / count) * Math.PI * 2 + t * 1.4;
    const rOuter = 66 - phase * 48;
    const rInner = Math.max(8, rOuter - 20);
    const a = Math.sin(phase * Math.PI) * (ready ? 0.85 : 0.55);
    drawCalligraphicRibbon(ctx, [
      { x: Math.cos(ang) * rOuter, y: Math.sin(ang) * rOuter },
      { x: Math.cos(ang + 0.14) * ((rOuter + rInner) * 0.5), y: Math.sin(ang + 0.14) * ((rOuter + rInner) * 0.5) },
      { x: Math.cos(ang + 0.24) * rInner, y: Math.sin(ang + 0.24) * rInner },
    ], {
      wStart: 0.5, wMid: ready ? 3.2 : 2.2, wEnd: 0.4,
      fillStyle: i % 2 === 0 ? (ready ? '#f4cd68' : INK.GOLD) : INK.CHAR,
      alpha: a,
      wobble: 0.15,
    });
  }
  if (ready) {
    // 满蓄瞬间刀心一闪金星
    const pulse = 0.65 + Math.sin(t * 24) * 0.35;
    ctx.strokeStyle = `rgba(255, 244, 198, ${(0.88 * pulse).toFixed(2)})`;
    ctx.lineWidth = 2.0;
    const s = 14 + pulse * 6;
    ctx.beginPath();
    ctx.moveTo(-s, 0); ctx.lineTo(s, 0);
    ctx.moveTo(0, -s); ctx.lineTo(0, s);
    ctx.stroke();
  }
  ctx.restore();
}

/** 刀锋弹反 / 格挡 金银火花放射（完美弹反呈灼金十字锋芒，普通格挡呈冷银短星） */
export function drawClashSparksVfx(ctx, x, y, progress, { perfect = false, silhouetteOnly = false } = {}) {
  const p = Math.max(0, Math.min(1, progress));
  if (p >= 1) return;
  const fade = Math.pow(1 - p, 1.4);
  const expand = 1 - Math.pow(1 - p, 3);
  ctx.save();
  ctx.translate(x, y);

  // 1. 冲击水墨涟漪环（仅完美弹反/崩防显示破势墨圈）
  if (perfect) {
    const r = 18 + expand * 74;
    ctx.strokeStyle = silhouetteOnly ? INK.CHAR : `rgba(232, 184, 82, ${(fade * 0.85).toFixed(3)})`;
    ctx.lineWidth = (5.5 - p * 4.2);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    if (!silhouetteOnly) {
      ctx.strokeStyle = `rgba(20, 16, 13, ${(fade * 0.65).toFixed(3)})`;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, -0.4, 2.5);
      ctx.stroke();
    }
  }

  // 2. 十字核心冷白/金芒星闪
  const coreLen = (perfect ? 54 : 28) * (0.45 + expand * 0.75);
  const coreW = (perfect ? 6.2 : 3.2) * fade;
  ctx.globalAlpha = fade;
  ctx.fillStyle = silhouetteOnly ? INK.CHAR : (perfect ? '#fff7d6' : '#f0f4f8');
  for (const rot of [0.22, 0.22 + Math.PI * 0.5]) {
    ctx.save();
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(-coreLen, 0);
    ctx.lineTo(0, -coreW);
    ctx.lineTo(coreLen, 0);
    ctx.lineTo(0, coreW);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 3. 放射状锐利金星细针
  const rays = perfect ? 10 : 6;
  ctx.strokeStyle = silhouetteOnly ? INK.CHAR : (perfect ? '#f0be52' : '#d8e4ec');
  ctx.lineWidth = perfect ? 2.2 : 1.5;
  ctx.lineCap = 'round';
  for (let i = 0; i < rays; i++) {
    const ang = (i / rays) * Math.PI * 2 + 0.35;
    const r0 = (10 + expand * (perfect ? 44 : 24));
    const r1 = r0 + (perfect ? 26 : 14) * fade;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
    ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
    ctx.stroke();
  }
  ctx.restore();
}

/** 战场书法字印（「危」不可格挡红印 / 「破」崩防处决印 / 「弹」完美弹反印） */
export function drawInkKanjiStamp(ctx, x, y, glyph, {
  color = INK.CINNABAR_HI || '#d93829',
  scale = 1.0,
  alpha = 1.0,
  ring = true,
} = {}) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;

  if (ring) {
    ctx.fillStyle = 'rgba(20, 15, 11, 0.84)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.font = 'bold 19px "Songti SC", "STSong", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(glyph, 0, 1);
  ctx.restore();
}


/** 斩击命中瞬间：斜穿身躯的寒锋裂芒与焦墨切口（用纯粹刀光与破墨替代伤害数字！） */
export function drawCutFlashVfx(ctx, x, y, angle, progress, {
  heavy = false,
  execution = false,
  color = INK.CINNABAR,
  silhouetteOnly = false,
} = {}) {
  const p = Math.max(0, Math.min(1, progress));
  if (p >= 1) return;
  const expand = 1 - Math.pow(1 - p, 3.2);
  const fade = Math.pow(1 - p, 1.35);
  const halfLen = (execution ? 128 : heavy ? 86 : 56) * (0.45 + expand * 0.72);
  const halfW = (execution ? 12.5 : heavy ? 8.2 : 5.0) * fade;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha = fade;

  // 1. 外缘焦墨劈痕
  ctx.fillStyle = INK.CHAR;
  ctx.beginPath();
  ctx.moveTo(-halfLen * 1.06, 0);
  ctx.quadraticCurveTo(0, -halfW * 1.45, halfLen * 1.06, 0);
  ctx.quadraticCurveTo(0, halfW * 1.45, -halfLen * 1.06, 0);
  ctx.closePath();
  ctx.fill();

  if (!silhouetteOnly) {
    // 2. 朱砂/熔金血墨中芯
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-halfLen * 0.94, 0);
    ctx.quadraticCurveTo(0, -halfW * 0.85, halfLen * 0.94, 0);
    ctx.quadraticCurveTo(0, halfW * 0.85, -halfLen * 0.94, 0);
    ctx.closePath();
    ctx.fill();

    // 3. 炽白极锐瞬闪中轴（前 45% 帧最亮，制造清脆“切进去”的手感）
    if (p < 0.55) {
      const cf = 1 - p / 0.55;
      ctx.globalAlpha = cf;
      ctx.fillStyle = '#fffaf0';
      ctx.beginPath();
      ctx.moveTo(-halfLen * 0.85, 0);
      ctx.quadraticCurveTo(0, -halfW * 0.36, halfLen * 0.85, 0);
      ctx.quadraticCurveTo(0, halfW * 0.36, -halfLen * 0.85, 0);
      ctx.closePath();
      ctx.fill();
    }

    // 4. 处决或重破防：附加一道交叉斜斩星芒
    if (heavy || execution) {
      ctx.rotate(execution ? 0.58 : 0.72);
      ctx.globalAlpha = fade * 0.72;
      ctx.fillStyle = execution ? '#ff523e' : '#ffeaa8';
      const cLen = halfLen * 0.58;
      const cW = halfW * 0.45;
      ctx.beginPath();
      ctx.moveTo(-cLen, 0);
      ctx.quadraticCurveTo(0, -cW, cLen, 0);
      ctx.quadraticCurveTo(0, cW, -cLen, 0);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

/** 破防 / 弹反 / 崩势 / 二阶段 / 爆燃 扩散水墨气浪环（手绘笔触感，非死板细圈） */
export function drawInkShockwaveRing(ctx, x, y, progress, {
  maxR = 96,
  color = INK.GOLD,
  inkColor = INK.CHAR,
  heavy = false,
  squashY = 1.0,
  silhouetteOnly = false,
} = {}) {
  const p = Math.max(0, Math.min(1, progress));
  if (p >= 1) return;
  const ease = 1 - Math.pow(1 - p, 3);
  const fade = Math.pow(1 - p, 1.45);
  const r = 12 + ease * maxR;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, squashY);

  // 1. 粗墨断笔气环（两段缺口，保有手绘写意张力）
  ctx.strokeStyle = inkColor;
  ctx.globalAlpha = fade * (heavy ? 0.76 : 0.56);
  ctx.lineWidth = (heavy ? 7.5 : 4.5) * (1 - p * 0.65);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, r, -0.35 + p * 0.4, Math.PI * 1.15 + p * 0.4);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.96, Math.PI * 1.32 + p * 0.4, Math.PI * 1.88 + p * 0.4);
  ctx.stroke();

  if (!silhouetteOnly) {
    // 2. 内圈金/赤高光锋线
    ctx.strokeStyle = color;
    ctx.globalAlpha = fade * 0.88;
    ctx.lineWidth = (heavy ? 3.2 : 2.0) * (1 - p * 0.5);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** 架势崩碎「朱砂死印」（只狼式心口红印，纯视觉无任何文字，一眼知晓可处决！） */
export function drawDeathblowSeal(ctx, x, y, t, silhouetteOnly = false) {
  const pulse = 0.86 + Math.sin(t * 14) * 0.16;
  const rot = t * 1.4;
  ctx.save();
  ctx.translate(x, y);

  if (!silhouetteOnly) {
    // 心口外围暗红晕光
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 28 * pulse);
    g.addColorStop(0, 'rgba(255, 68, 46, 0.88)');
    g.addColorStop(0.45, 'rgba(186, 26, 20, 0.44)');
    g.addColorStop(1, 'rgba(186, 26, 20, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 28 * pulse, 0, Math.PI * 2);
    ctx.fill();
  }

  // 旋转碎墨戒环
  ctx.save();
  ctx.rotate(rot);
  ctx.strokeStyle = silhouetteOnly ? INK.CHAR : '#ff4e38';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, 0, 14.5 * pulse, 0.2, Math.PI - 0.25); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 14.5 * pulse, Math.PI + 0.2, Math.PI * 2 - 0.25); ctx.stroke();
  ctx.restore();

  // 朱砂死印核心星点 + 十字锋芒
  ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#ff3a26';
  ctx.beginPath();
  ctx.arc(0, 0, 5.8 * pulse, 0, Math.PI * 2);
  ctx.fill();

  if (!silhouetteOnly) {
    ctx.fillStyle = '#fff2d2';
    ctx.beginPath();
    ctx.arc(0, 0, 2.4 * pulse, 0, Math.PI * 2);
    ctx.fill();
    const s = 18 * pulse;
    ctx.strokeStyle = 'rgba(255, 224, 178, 0.78)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-s, 0); ctx.lineTo(s, 0);
    ctx.moveTo(0, -s * 0.75); ctx.lineTo(0, s * 0.75);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * 地面 2D 招式空间水墨预警（纯水墨淡朱砂笔意，绝无刺眼霓虹圈！）
 * - kind: 'line'（直线冲锋道） | 'cone'（扇形劈斩域） | 'ring'（周身环斩/震地圈）
 * - progress ∈ [0..1]：前摇越接近出刀瞬间，内层朱砂墨色渐浓收紧，清晰传达弹反/闪避时机
 */
export function drawGroundTelegraph(ctx, {
  kind = 'line',
  x, y,
  angle = 0,
  len = 220,
  width = 58,
  radius = 128,
  halfAngle = 0.72,
  offsetFwd = 0,
  progress = 0.5,
  unblockable = false,
  accent = 'cinnabar',
  silhouetteOnly = false,
} = {}) {
  const p = Math.max(0, Math.min(1, progress));
  if (p <= 0.02) return;

  const isRed = unblockable || accent === 'cinnabar';
  const fillRgb = isRed ? '182, 38, 28' : '176, 126, 46';
  const edgeRgb = isRed ? '198, 42, 30' : '194, 140, 52';
  const baseA = (0.10 + p * 0.16) * (unblockable ? 1.18 : 0.92);
  const strokeA = (0.28 + p * 0.46) * (unblockable ? 1.15 : 0.90);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1.0, 0.78); // 3/4 俯视角地面透视压扁

  if (kind === 'line') {
    ctx.rotate(angle);
    const x0 = offsetFwd;
    const hw = width * 0.5;
    const curLen = len * (0.28 + 0.72 * p);

    // 外框淡墨预警带
    ctx.fillStyle = silhouetteOnly ? `rgba(24,20,16,${(baseA * 0.8).toFixed(3)})` : `rgba(${fillRgb}, ${(baseA * 0.65).toFixed(3)})`;
    ctx.beginPath();
    ctx.roundRect(x0, -hw, len, width, 6);
    ctx.fill();

    // 随前摇推进的蓄势墨流
    ctx.fillStyle = silhouetteOnly ? `rgba(24,20,16,${(baseA * 1.3).toFixed(3)})` : `rgba(${fillRgb}, ${(baseA * 1.45).toFixed(3)})`;
    ctx.beginPath();
    ctx.roundRect(x0, -hw * 0.86, curLen, width * 0.86, 5);
    ctx.fill();

    // 两侧毛笔断续边界线 + 尖端箭头锋
    ctx.strokeStyle = silhouetteOnly ? 'rgba(20,16,12,0.55)' : `rgba(${edgeRgb}, ${strokeA.toFixed(3)})`;
    ctx.lineWidth = unblockable ? 2.2 : 1.6;
    ctx.setLineDash(unblockable ? [10, 5] : [7, 6]);
    ctx.beginPath();
    ctx.moveTo(x0, -hw); ctx.lineTo(x0 + len - 14, -hw); ctx.lineTo(x0 + len, 0);
    ctx.lineTo(x0 + len - 14, hw); ctx.lineTo(x0, hw);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (kind === 'cone') {
    const ox = Math.cos(angle) * offsetFwd;
    const oy = Math.sin(angle) * offsetFwd;
    ctx.translate(ox, oy);
    const curR = radius * (0.30 + 0.70 * p);

    ctx.fillStyle = silhouetteOnly ? `rgba(24,20,16,${(baseA * 0.7).toFixed(3)})` : `rgba(${fillRgb}, ${(baseA * 0.68).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, angle - halfAngle, angle + halfAngle);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = silhouetteOnly ? `rgba(24,20,16,${(baseA * 1.3).toFixed(3)})` : `rgba(${fillRgb}, ${(baseA * 1.45).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, curR, angle - halfAngle, angle + halfAngle);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = silhouetteOnly ? 'rgba(20,16,12,0.55)' : `rgba(${edgeRgb}, ${strokeA.toFixed(3)})`;
    ctx.lineWidth = unblockable ? 2.3 : 1.7;
    ctx.beginPath();
    ctx.arc(0, 0, radius, angle - halfAngle, angle + halfAngle);
    ctx.stroke();
  } else {
    // 'ring' 周身震地/环斩预警圈
    const curR = radius * (0.24 + 0.76 * p);
    ctx.fillStyle = silhouetteOnly ? `rgba(24,20,16,${(baseA * 0.65).toFixed(3)})` : `rgba(${fillRgb}, ${(baseA * 0.62).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = silhouetteOnly ? `rgba(24,20,16,${(baseA * 1.25).toFixed(3)})` : `rgba(${fillRgb}, ${(baseA * 1.35).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(0, 0, curR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = silhouetteOnly ? 'rgba(20,16,12,0.58)' : `rgba(${edgeRgb}, ${strokeA.toFixed(3)})`;
    ctx.lineWidth = unblockable ? 2.4 : 1.8;
    ctx.setLineDash([12, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

/** 延时空间危险印（Boss 裂地/霜剑/焦土爆/赤苇陷阱：外圈定界，内圈随倒计时收缩至爆点） */
export function drawDelayedHazardStrike(ctx, hz, silhouetteOnly = false) {
  const u = Math.max(0, Math.min(1, 1 - (hz.timer / Math.max(0.05, hz.delay))));
  const r = hz.radius || 76;
  const style = hz.style || 'cleft';
  const colorRgb = style === 'frost_sword' ? '122, 182, 214'
    : style === 'ember' ? '224, 96, 36'
    : style === 'reed_trap' ? '196, 46, 38'
    : '186, 42, 32';

  ctx.save();
  ctx.translate(hz.x, hz.y);
  ctx.scale(1.0, 0.68);

  // 1. 地面水墨预警底晕
  ctx.fillStyle = silhouetteOnly
    ? `rgba(22, 18, 14, ${(0.12 + u * 0.22).toFixed(3)})`
    : `rgba(${colorRgb}, ${(0.11 + u * 0.24).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  // 2. 外沿断笔墨圈
  ctx.strokeStyle = silhouetteOnly ? 'rgba(20,16,12,0.65)' : `rgba(${colorRgb}, ${(0.45 + u * 0.45).toFixed(3)})`;
  ctx.lineWidth = 2.0;
  ctx.setLineDash([10, 6]);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // 3. 向心收缩触发环（缩至中心瞬间引爆！）
  const innerR = Math.max(6, r * (1 - u));
  ctx.strokeStyle = silhouetteOnly ? INK.CHAR : (u > 0.78 ? '#fff0c8' : `rgba(${colorRgb}, 0.85)`);
  ctx.lineWidth = u > 0.78 ? 2.6 : 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, innerR, 0, Math.PI * 2);
  ctx.stroke();

  // 4. 中心书法十字刀印
  const cr = 10 + u * 10;
  ctx.strokeStyle = silhouetteOnly ? INK.CHAR : `rgba(24, 18, 14, ${(0.45 + u * 0.45).toFixed(2)})`;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-cr, -cr * 0.65); ctx.lineTo(cr, cr * 0.65);
  ctx.moveTo(cr, -cr * 0.65);  ctx.lineTo(-cr, cr * 0.65);
  ctx.stroke();
  ctx.restore();
}
