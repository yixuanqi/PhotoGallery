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
  if (timeId === 'dawn') {
    return { dx: -1.08, dy: .43, alpha: .23, rgb: '35, 44, 55' };
  }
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
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(radiusX) || !Number.isFinite(radiusY) || radiusX <= 0.5 || radiusY <= 0.5 || !Number.isFinite(height) || !Number.isFinite(stretch)) return;
  const sv = getSunShadowVector(timeId);
  const a = sv.alpha * alphaScale;
  if (!Number.isFinite(a) || a <= 0.005) return;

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
    const outerR = Math.max(2.5, radiusX * 0.92);
    const cg = ctx.createRadialGradient(x, y, Math.min(2, outerR * 0.3), x, y, outerR);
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
  if (!Number.isFinite(x1) || !Number.isFinite(x2) || !Number.isFinite(y) || !Number.isFinite(h)) return;
  const sv = getSunShadowVector(timeId);
  const a = sv.alpha * alphaScale;
  if (!Number.isFinite(a) || a <= 0.005) return;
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

// Scratch space shared by synchronous Canvas draws. Each sample stores the
// outer point plus the vector across the wet stroke, in projected coordinates.
const SLASH_STEPS = 36;
const bladePath = new Float64Array((SLASH_STEPS + 1) * 4);
const pressure = Float64Array.from({ length: SLASH_STEPS + 1 }, (_, i) => {
  const u = i / SLASH_STEPS;
  return Math.pow(Math.sin(Math.pow(u, .78) * Math.PI), .72) * (.35 + .65 * Math.pow(u, .45));
});

// A tapered strand between two arbitrary tracks through the same stroke.
// Changing ink density must never change headT, tailT or the leading radius.
function brushStrand(ctx, start, end, track, width, dry = 0) {
  const path = bladePath;
  for (let i = start; i <= end; i++) {
    const k = i * 4;
    const x = path[k] + path[k + 2] * track, y = path[k + 1] + path[k + 3] * track;
    if (i === start) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  const inv = 1 / (end - start);
  for (let i = end; i >= start; i--) {
    const k = i * 4, t = (i - start) * inv;
    const bias = track + width * (4 * t * (1 - t)) * (1 - dry * ((i * 13) % 7) / 7);
    ctx.lineTo(path[k] + path[k + 2] * bias, path[k + 1] + path[k + 3] * bias);
  }
  ctx.closePath();
}

const arcColors = {
  cinnabar: ['#361518', '#bc3222', '#ff9866', '#fff0cd'],
  gold: ['#38251b', '#c48328', '#ffcf65', '#fffde1'],
  frost: ['#152d41', '#367b9b', '#9de3ed', '#f4ffff'],
  jade: ['#122e27', '#388a74', '#82e5bc', '#e2ffed'],
  violet: ['#211730', '#79549c', '#d5b4ff', '#fff7ff'],
};

// Sword waves travel along local +X. Keep the luminous ridge on the leading
// face and let the dry ink stream backwards, away from the damage front.
export function brushWave(ctx, r, life, ink, edge, reflected, heavy) {
  ctx.save();
  ctx.scale(r, r);
  const flutter = Math.sin(life * 29) * .066;
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.moveTo(-.34, -1.04);
  ctx.bezierCurveTo(.76, -.78, .97, .50, -.34, 1.04);
  ctx.bezierCurveTo(.18, .58, .21, .26, .27, .02);
  ctx.quadraticCurveTo(.22, -.70, -.34, -1.04);
  ctx.fill();

  // Pigment pools at the point of greatest pressure, opening into dry
  // strands along either side. The gold hairline identifies a returned wave.
  ctx.fillStyle = edge;
  ctx.beginPath();
  ctx.moveTo(-.27, -1);
  ctx.bezierCurveTo(.71, -.72, .86, .48, -.29, 1);
  ctx.bezierCurveTo(.62, .41, .61, -.59, -.27, -1);
  ctx.fill();
  ctx.strokeStyle = reflected ? '#ffde83' : '#fffaf0';
  ctx.lineWidth = reflected || heavy ? .05 : .032;
  ctx.beginPath();
  ctx.moveTo(-.23, -1);
  ctx.bezierCurveTo(.76, -.71, .9, .54, -.2, 1);
  ctx.stroke();

  ctx.globalAlpha *= .82;
  for (let sign = -1; sign <= 1; sign += 2) {
    ctx.save();
    ctx.scale(1, sign);
    const pull = sign * flutter;
    ctx.beginPath();
    ctx.moveTo(.41, .09);
    ctx.quadraticCurveTo(.16, .72, -.9 + pull, .81 + pull);
    ctx.quadraticCurveTo(.07, .61, .41, .09);
    ctx.moveTo(.29, .67);
    ctx.quadraticCurveTo(-.05, .99, -.66, 1 + pull);
    ctx.quadraticCurveTo(-.28, .98, .29, .67);
    ctx.fillStyle = edge;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(.26, .04);
    ctx.quadraticCurveTo(.19, .59, -.86 + pull, .63 + pull);
    ctx.quadraticCurveTo(.1, .53, .26, .04);
    ctx.moveTo(.05, .29);
    ctx.quadraticCurveTo(-.21, .46, -.81, .39 - pull);
    ctx.quadraticCurveTo(-.29, .41, .05, .29);
    ctx.moveTo(.49, .44);
    ctx.quadraticCurveTo(.35, .81, -.31, 1.06);
    ctx.quadraticCurveTo(.3, .80, .49, .44);
    ctx.fillStyle = ink;
    ctx.fill();
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const x = .06 - .127 * i + pull;
      const y = .11 + .119 * ((i * 5 + sign + 1) % 7) + pull;
      const size = .009 + (i % 3) * .009;
      ctx.moveTo(x + size, y);
      ctx.arc(x, y, size, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.restore();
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
  wash = null,
  heavy = false,
  silhouetteOnly = false,
  seed = 1,
} = {}) {
  const spanT = headT - tailT;
  if (spanT <= 0.015 || alpha <= 0.01) return;

  const cosR = Math.cos(rotation), sinR = Math.sin(rotation);
  const path = bladePath;
  for (let i = 0; i <= SLASH_STEPS; i++) {
    const k = i * 4;
    const u = i / SLASH_STEPS;
    const ang = startAngle + (endAngle - startAngle) * (tailT + spanT * u);
    const x = Math.cos(ang) * scaleX, y = Math.sin(ang) * scaleY;
    const dx = x * cosR - y * sinR, dy = (x * sinR + y * cosR) * tiltY;
    const w = thickness * pressure[i] * (1 + Math.sin(u * 13.7 + seed * 2.1) * .06);
    const out = radius + w * .22, across = Math.max(14, radius - w * .88) - out;
    path[k] = cx + dx * out;
    path[k + 1] = cy + dy * out;
    path[k + 2] = dx * across;
    path[k + 3] = dy * across;
  }

  ctx.save();
  const opacity = ctx.globalAlpha * alpha;
  ctx.globalAlpha = opacity;
  ctx.fillStyle = INK.CHAR;
  ctx.beginPath();
  ctx.moveTo(path[0], path[1]);
  for (let i = 4; i < path.length; i += 4) ctx.lineTo(path[i], path[i + 1]);
  for (let i = SLASH_STEPS * 4; i >= 0; i -= 4) {
    const ragged = silhouetteOnly ? 1 : .85 + .022 * ((i + seed) % 7);
    ctx.lineTo(path[i] + path[i + 2] * ragged, path[i + 1] + path[i + 3] * ragged);
  }
  ctx.closePath();
  ctx.fill();

  if (!silhouetteOnly) {
    const colors = arcColors[wash] || (accentColor === INK.GOLD ? arcColors.gold : arcColors.cinnabar);
    const pigment = ctx.createLinearGradient(path[16], path[17], path[136], path[137]);
    pigment.addColorStop(0, colors[0]);
    pigment.addColorStop(.42, colors[1]);
    pigment.addColorStop(.76, colors[2]);
    pigment.addColorStop(1, colors[3]);
    ctx.fillStyle = pigment;
    ctx.beginPath();
    brushStrand(ctx, 1, 36, .014, heavy ? .61 : .51, .36);
    brushStrand(ctx, 9, 34, .62, .10, .74);
    brushStrand(ctx, 2, 20, .79, .055);
    ctx.fill();

    // Split bristles on the inner curve and a few trailing drops. Their
    // pattern follows this swing's seed and consumes no simulation RNG.
    ctx.globalAlpha = opacity * .76;
    ctx.fillStyle = colors[0];
    ctx.beginPath();
    brushStrand(ctx, 1, 30, 1.01, .11, .72);
    brushStrand(ctx, 4, 18, 1.23, .06);
    brushStrand(ctx, 8, 27, -.16, .054, .45);
    if (heavy) brushStrand(ctx, 4, 26, 1.4, .085, .78);
    if (spanT > .14) {
      for (let i = 0; i < (heavy ? 16 : 9); i++) {
        const k = (5 + (i * 11 + (seed | 0)) % 22) * 4;
        const track = (i % 4 === 0 ? -.22 : 1.08) + ((i * 17 + seed) % 9) * .084;
        const x = path[k] + path[k + 2] * track, y = path[k + 1] + path[k + 3] * track;
        const r = (.44 + (i * 7 % 5) * .27) * (heavy ? 1.3 : 1);
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, Math.PI * 2);
      }
    }
    ctx.fill();
    ctx.globalAlpha = opacity;
    ctx.fillStyle = colors[3];
    ctx.beginPath();
    brushStrand(ctx, 6, 36, -.036, .136, .19);
    brushStrand(ctx, 11, 33, .24, .076, .68);
    brushStrand(ctx, 2, 18, .52, .046);
    brushStrand(ctx, 17, 29, .74, .053, .85);
    ctx.fill();
    // The brightest thread runs right to the solved cutting front, including
    // the very first short arc of the move.
    ctx.strokeStyle = colors[3];
    ctx.lineWidth = heavy ? 1.55 : 1.02;
    ctx.beginPath();
    ctx.moveTo(path[76], path[77]);
    for (let k = 80; k < path.length; k += 4) ctx.lineTo(path[k], path[k + 1]);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * 重劈 / 崩山斩 裂地墨痕（非对称顺势扇形龟裂 + 中心劈口墨槽，彻底告别蜘蛛脚与黄圈）
 */
export function drawEarthCleftCracks(ctx, x, y, faceSign, scale, alpha, silhouetteOnly = false, angle = null) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(scale) || scale <= 0.05 || !Number.isFinite(alpha) || alpha <= 0.01) return;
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
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(progress)) return;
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
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(progress)) return;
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
    ctx.fillStyle = ctx.strokeStyle;
    impactRing(ctx, r, 5.5 - p * 4.2, p * .5);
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
  ctx.fillStyle = ctx.strokeStyle;
  ctx.beginPath();
  for (let i = 0; i < rays; i++) {
    const ang = (i / rays) * Math.PI * 2 + .35 + .035 * ((7 * i) % 5);
    const dx = Math.cos(ang), dy = Math.sin(ang);
    const r0 = (10 + expand * (perfect ? 44 : 24)) * (.7 + .07 * (i % 5));
    const r1 = r0 + (perfect ? 26 : 14) * fade * (.64 + .17 * ((i * 5) % 6));
    const width = (perfect ? 1.95 : 1.25) * fade;
    ctx.moveTo(dx * r0 - dy * width, dy * r0 + dx * width);
    ctx.lineTo(dx * r1, dy * r1);
    ctx.lineTo(dx * r0 + dy * width, dy * r0 - dx * width);
    ctx.closePath();
  }
  ctx.fill();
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
// Unit circle and ink pressure are shared across impacts. Dry breaks and
// flecks rotate with the original shockwave timer and stay inside its radius.
const ringSamples = Array.from({ length: 65 }, (_, i) => {
  const a = i * Math.PI / 32;
  return [Math.cos(a), Math.sin(a), .16 + .94 * Math.sin(a + .61) ** 2 + (i * 7 % 5) * .087];
});
function impactRing(ctx, r, w, angle) {
  ctx.save();
  ctx.rotate(angle);
  ctx.beginPath();
  for (let part = 0; part < 2; part++) {
    const start = part ? 35 : 0, end = part ? 62 : 33;
    for (let i = start; i <= end; i++) {
      const p = ringSamples[i];
      if (i === start) ctx.moveTo(r * p[0], r * p[1]);
      else ctx.lineTo(r * p[0], r * p[1]);
    }
    for (let i = end; i >= start; i--) {
      const p = ringSamples[i];
      const inside = r - w * p[2] * Math.min(1, (end - i) * .17, (i - start) * .35);
      ctx.lineTo(inside * p[0], inside * p[1]);
    }
    ctx.closePath();
  }
  ctx.fill();
  ctx.lineWidth = Math.max(.65, w * .21);
  ctx.beginPath();
  ctx.arc(0, 0, r * .86, -.5, 1.58);
  ctx.moveTo(-.89 * r, 0);
  ctx.arc(0, 0, r * .89, Math.PI, 4.95);
  ctx.stroke();
  ctx.restore();
}

export function drawInkShockwaveRing(ctx, x, y, progress, {
  maxR = 96,
  color = INK.GOLD,
  inkColor = INK.CHAR,
  heavy = false,
  squashY = 1.0,
  silhouetteOnly = false,
} = {}) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(progress) || !Number.isFinite(maxR) || maxR <= 1) return;
  const p = Math.max(0, Math.min(1, progress));
  if (p >= 1) return;
  const ease = 1 - Math.pow(1 - p, 3);
  const fade = Math.pow(1 - p, 1.45);
  const r = 12 + ease * maxR;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, squashY);

  ctx.strokeStyle = ctx.fillStyle = inkColor;
  ctx.globalAlpha = fade * (heavy ? .76 : .56);
  impactRing(ctx, r, (heavy ? 7.5 : 4.5) * (1 - p * .65), -.41 + p * .4);
  if (!silhouetteOnly) {
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.globalAlpha = fade * .9;
    impactRing(ctx, r * .83, (heavy ? 3.6 : 2.3) * (1 - p * .5), 1.4 - p * .6);
  }
  ctx.restore();
}

/** 架势崩碎「朱砂死印」（只狼式心口红印，纯视觉无任何文字，一眼知晓可处决！） */
export function drawDeathblowSeal(ctx, x, y, t, silhouetteOnly = false) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(t)) return;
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

  const isFrost = accent === 'frost' && !unblockable;
  const isRed = unblockable || accent === 'cinnabar';
  const fillRgb = isFrost ? '78, 142, 174' : (isRed ? '182, 38, 28' : '176, 126, 46');
  const edgeRgb = isFrost ? '156, 224, 248' : (isRed ? '198, 42, 30' : '194, 140, 52');
  const baseA = (0.10 + p * 0.16) * (unblockable ? 1.18 : 0.92);
  const strokeA = (0.28 + p * 0.46) * (unblockable ? 1.15 : 0.90);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1.0, 0.78); // 3/4 俯视角地面透视压扁

  if (kind === 'ink_brush_line') {
    // 狂草飞白墨道预警（两头尖锐毛笔收锋 + 两侧飞散细墨点，彻底告别圆角矩形框！）
    ctx.rotate(angle);
    const x0 = offsetFwd;
    const hw = width * 0.44;
    const curLen = len * (0.25 + 0.75 * p);
    // 底层宣纸湿晕淡墨带
    ctx.fillStyle = silhouetteOnly ? `rgba(24,20,16,${(baseA * 0.9).toFixed(3)})` : `rgba(24, 18, 16, ${(baseA * 0.72).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.quadraticCurveTo(x0 + len * 0.28, -hw * 0.85, x0 + len * 0.76, -hw * 0.42);
    ctx.lineTo(x0 + len, 0);
    ctx.lineTo(x0 + len * 0.76, hw * 0.42);
    ctx.quadraticCurveTo(x0 + len * 0.28, hw * 0.85, x0, 0);
    ctx.closePath();
    ctx.fill();
    // 推进中的朱砂飞白主笔锋
    ctx.fillStyle = silhouetteOnly ? `rgba(20,16,12,${(baseA * 1.4).toFixed(3)})` : `rgba(${fillRgb}, ${(baseA * 1.55).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.quadraticCurveTo(x0 + curLen * 0.34, -hw * 0.56, x0 + curLen * 0.80, -hw * 0.22);
    ctx.lineTo(x0 + curLen, 0);
    ctx.lineTo(x0 + curLen * 0.80, hw * 0.22);
    ctx.quadraticCurveTo(x0 + curLen * 0.34, hw * 0.56, x0, 0);
    ctx.closePath();
    ctx.fill();
    // 三道细碎干笔飞白丝与墨星
    ctx.strokeStyle = silhouetteOnly ? 'rgba(20,16,12,0.55)' : `rgba(${edgeRgb}, ${(strokeA * 0.92).toFixed(3)})`;
    ctx.lineCap = 'round';
    for (const off of [-0.42, 0, 0.42]) {
      ctx.lineWidth = off === 0 ? (unblockable ? 2.2 : 1.7) : 1.05;
      ctx.beginPath();
      ctx.moveTo(x0 + 6, hw * off * 0.6);
      ctx.quadraticCurveTo(x0 + curLen * 0.55, hw * off * 0.95 + off * 4, x0 + curLen, hw * off * 0.12);
      ctx.stroke();
    }
    if (!silhouetteOnly) {
      ctx.fillStyle = `rgba(${edgeRgb}, ${(strokeA * 0.76).toFixed(3)})`;
      for (let d = 0; d < 5; d++) {
        const dt = 0.22 + d * 0.16;
        const side = (d % 2 === 0 ? 1 : -1) * (hw * 0.52 + (d % 3) * 4);
        ctx.beginPath();
        ctx.arc(x0 + curLen * dt, side, 1.5 + (d % 2) * 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (kind === 'ink_splash_fan') {
    // 泼墨扇面预警（三道交错斜掠飞白笔痕 + 渐浓泼墨晕染，零机械几何圆环！）
    const ox = Math.cos(angle) * offsetFwd;
    const oy = Math.sin(angle) * offsetFwd;
    ctx.translate(ox, oy);
    const curR = radius * (0.34 + 0.66 * p);
    const rays = 5;
    for (let k = 0; k < rays; k++) {
      const frac = rays > 1 ? (k / (rays - 1) - 0.5) * 2 : 0;
      const a = angle + frac * halfAngle;
      const rayLen = curR * (0.86 + (1 - Math.abs(frac)) * 0.22);
      const nx = -Math.sin(a), ny = Math.cos(a);
      const bw = (9 + (1 - Math.abs(frac)) * 8) * (0.65 + 0.35 * p);
      // 焦墨底扫
      ctx.fillStyle = silhouetteOnly
        ? `rgba(22,18,14,${(baseA * 1.1).toFixed(3)})`
        : (k % 2 === 0 ? `rgba(24, 16, 16, ${(baseA * 1.15).toFixed(3)})` : `rgba(${fillRgb}, ${(baseA * 1.25).toFixed(3)})`);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(Math.cos(a) * rayLen * 0.52 + nx * bw, Math.sin(a) * rayLen * 0.52 + ny * bw, Math.cos(a) * rayLen, Math.sin(a) * rayLen);
      ctx.quadraticCurveTo(Math.cos(a) * rayLen * 0.52 - nx * bw * 0.72, Math.sin(a) * rayLen * 0.52 - ny * bw * 0.72, 0, 0);
      ctx.closePath();
      ctx.fill();
      // 尖端朱砂飞白墨星
      if (!silhouetteOnly) {
        ctx.fillStyle = `rgba(${edgeRgb}, ${(strokeA * 0.85).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * (rayLen + 8), Math.sin(a) * (rayLen + 8), 2.2 + p * 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // 扇缘两道断续手绘挥毫弧（非闭合圆！）
    ctx.strokeStyle = silhouetteOnly ? 'rgba(20,16,12,0.58)' : `rgba(${edgeRgb}, ${(strokeA * 0.92).toFixed(3)})`;
    ctx.lineCap = 'round';
    ctx.lineWidth = unblockable ? 2.6 : 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, curR * 0.94, angle - halfAngle * 0.95, angle - halfAngle * 0.12);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, curR * 0.98, angle + halfAngle * 0.08, angle + halfAngle * 0.96);
    ctx.stroke();
  } else if (kind === 'ink_fissure_cross') {
    // 严拓专属「焦土裂地」放射状焦墨熔岩地缝预警（6 道参差折线岩缝 + 沸腾赤橙火星，彻底零圆形！）
    const curR = radius * (0.28 + 0.72 * p);
    const rays = 6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let k = 0; k < rays; k++) {
      const a = angle + (k / rays) * Math.PI * 2 + (k % 2 === 0 ? 0.14 : -0.12);
      const rLen = curR * (0.82 + (k % 3) * 0.12);
      const ca = Math.cos(a), sa = Math.sin(a);
      const nx = -sa, ny = ca;
      const mid1X = ca * rLen * 0.38 + nx * (k % 2 === 0 ? 11 : -11);
      const mid1Y = sa * rLen * 0.38 + ny * (k % 2 === 0 ? 11 : -11);
      const mid2X = ca * rLen * 0.72 + nx * (k % 2 === 0 ? -9 : 9);
      const mid2Y = sa * rLen * 0.72 + ny * (k % 2 === 0 ? -9 : 9);
      // 焦墨岩缝底槽
      ctx.strokeStyle = silhouetteOnly ? `rgba(22,18,14,${(0.45 + p * 0.45).toFixed(3)})` : `rgba(28, 16, 12, ${(0.48 + p * 0.42).toFixed(3)})`;
      ctx.lineWidth = 6.5 + p * 4.5;
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(mid1X, mid1Y); ctx.lineTo(mid2X, mid2Y); ctx.lineTo(ca * rLen, sa * rLen);
      ctx.stroke();
      // 内芯炙热余烬红橙线
      if (!silhouetteOnly) {
        ctx.strokeStyle = p > 0.72 ? `rgba(255, 224, 142, ${(0.76 + p * 0.22).toFixed(3)})` : `rgba(232, 92, 34, ${(0.52 + p * 0.42).toFixed(3)})`;
        ctx.lineWidth = 2.0 + p * 1.4;
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(mid1X, mid1Y); ctx.lineTo(mid2X, mid2Y); ctx.lineTo(ca * rLen * 0.96, sa * rLen * 0.96);
        ctx.stroke();
      }
    }
  } else if (kind === 'line') {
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
    : style === 'vine' ? '56, 208, 128'
    : style === 'venom_lob' ? '164, 232, 74'
    : style === 'ember' ? '224, 96, 36'
    : style === 'reed_trap' ? '196, 46, 38'
    : '186, 42, 32';

  ctx.save();
  ctx.translate(hz.x, hz.y);
  ctx.scale(1.0, 0.68);

  // Phase E1-R2 柳青岚二境「青藤破土预兆」：零圆形！沿地面绽出放射状蠕动墨绿藤蔓裂纹 + 尖刺萌芽！
  if (style === 'vine') {
    const hot = u > 0.72;
    const grow = 0.22 + 0.78 * Math.min(1, u * 1.18);
    ctx.strokeStyle = silhouetteOnly
      ? INK.CHAR
      : (hot ? 'rgba(136, 255, 192, 0.92)' : `rgba(38, 148, 88, ${(0.48 + u * 0.44).toFixed(3)})`);
    ctx.lineCap = 'round';
    for (let k = 0; k < 6; k++) {
      const a = (hz.angle || 0) + (k / 6) * Math.PI * 2 + Math.sin(k * 2.1) * 0.25;
      const len = r * grow * (0.72 + (k % 3) * 0.16);
      const midA = a + Math.sin(u * 6 + k) * 0.22;
      ctx.lineWidth = (hot ? 3.4 : 2.2) * (1 - (k % 2) * 0.2);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(Math.cos(midA) * len * 0.55, Math.sin(midA) * len * 0.55, Math.cos(a) * len, Math.sin(a) * len);
      ctx.stroke();
    }
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : `rgba(20, 68, 44, ${(0.42 + u * 0.36).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.32 * grow, r * 0.24 * grow, 0, 0, Math.PI * 2);
    ctx.fill();
    if (hot && !silhouetteOnly) {
      ctx.fillStyle = 'rgba(168, 255, 206, 0.85)';
      ctx.beginPath(); ctx.moveTo(-6, 4); ctx.lineTo(0, -24 * u); ctx.lineTo(6, 4); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    return;
  }

  // 泽沼巨蟾专属「抛物毒痰落点预兆」：淡酸绿涟漪靶环 + 从高空坠落的粘稠发光毒痰球！
  if (style === 'venom_lob') {
    const rCur = r * (0.28 + 0.72 * u);
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : `rgba(148, 224, 68, ${(0.14 + u * 0.24).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(0, 0, rCur, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = silhouetteOnly ? INK.CHAR : `rgba(182, 248, 96, ${(0.45 + u * 0.45).toFixed(3)})`;
    ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
    if (!silhouetteOnly) {
      const dropY = -(1 - u * u) * 145;
      ctx.fillStyle = '#c4f862';
      ctx.strokeStyle = '#2a561c';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(0, dropY, 9.5, 11.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // 赤苇专属「折苇十字墨痕」：彻底废弃地面圆圈，改以毛笔狂草「×」交叉长刀痕蓄势浸染！
  if (style === 'reed_trap') {
    const slashLen = (hz.slashLen || r * 2.05);
    const baseAng = hz.angle || 0.42;
    const arms = [baseAng + 0.62, baseAng - 0.62];
    const grow = 0.28 + 0.72 * Math.min(1, u * 1.25);
    const hot = u > 0.74;
    for (let k = 0; k < arms.length; k++) {
      const a = arms[k];
      const half = slashLen * 0.5 * grow;
      const ca = Math.cos(a), sa = Math.sin(a);
      const nx = -sa, ny = ca;
      const wMid = (7 + u * 8) * (hot ? 1.18 : 1.0);
      // 焦墨宣纸浸染主笔划（两头锐尖收锋！）
      ctx.fillStyle = silhouetteOnly
        ? `rgba(22, 18, 14, ${(0.35 + u * 0.45).toFixed(3)})`
        : `rgba(22, 14, 14, ${(0.36 + u * 0.46).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(-ca * half, -sa * half);
      ctx.quadraticCurveTo(nx * wMid, ny * wMid, ca * half, sa * half);
      ctx.quadraticCurveTo(-nx * wMid * 0.85, -ny * wMid * 0.85, -ca * half, -sa * half);
      ctx.closePath();
      ctx.fill();

      // 朱砂刀锋中脊与飞白亮丝
      ctx.strokeStyle = silhouetteOnly
        ? INK.CHAR
        : (hot ? `rgba(255, 224, 174, ${(0.72 + u * 0.26).toFixed(3)})` : `rgba(216, 48, 36, ${(0.52 + u * 0.44).toFixed(3)})`);
      ctx.lineWidth = hot ? 3.0 : 1.9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-ca * half * 0.92, -sa * half * 0.92);
      ctx.quadraticCurveTo(nx * 2.5, ny * 2.5, ca * half * 0.92, sa * half * 0.92);
      ctx.stroke();

      // 笔尖飞散墨点
      if (!silhouetteOnly) {
        ctx.fillStyle = `rgba(198, 42, 32, ${(0.45 + u * 0.45).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(ca * (half + 8), sa * (half + 8), 2.2 + u * 1.6, 0, Math.PI * 2);
        ctx.arc(-ca * (half + 7), -sa * (half + 7), 1.8 + u * 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    return;
  }

  // 沈孤鸿专属「断碑寒剑意」：彻底废弃地面圆圈，改作垂直落剑冰墨裂痕 + 高空悬坠寒剑虚影（零圆形！）
  if (style === 'frost_sword') {
    const crackLen = (hz.slashLen || r * 2.15) * (0.34 + 0.66 * Math.min(1, u * 1.2));
    const half = crackLen * 0.5;
    const ang = hz.angle || 0;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const nx = -sa, ny = ca;
    const hot = u > 0.72;

    ctx.fillStyle = silhouetteOnly
      ? `rgba(22, 18, 14, ${(0.34 + u * 0.44).toFixed(3)})`
      : `rgba(24, 46, 62, ${(0.34 + u * 0.44).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(-ca * half, -sa * half);
    ctx.quadraticCurveTo(nx * (8 + u * 7), ny * (8 + u * 7), ca * half, sa * half);
    ctx.quadraticCurveTo(-nx * (7 + u * 6), -ny * (7 + u * 6), -ca * half, -sa * half);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = silhouetteOnly
      ? INK.CHAR
      : (hot ? `rgba(232, 252, 255, ${(0.82 + u * 0.16).toFixed(3)})` : `rgba(146, 218, 244, ${(0.56 + u * 0.38).toFixed(3)})`);
    ctx.lineWidth = hot ? 2.8 : 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-ca * half * 0.94, -sa * half * 0.94);
    ctx.lineTo(ca * half * 0.94, sa * half * 0.94);
    ctx.stroke();

    if (!silhouetteOnly) {
      ctx.strokeStyle = `rgba(182, 236, 252, ${(0.38 + u * 0.46).toFixed(3)})`;
      ctx.lineWidth = 1.25;
      for (const frac of [-0.55, -0.18, 0.24, 0.58]) {
        const bx = ca * half * frac;
        const by = sa * half * frac;
        const side = frac < 0 ? 1 : -1;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + (nx * side * 18 + ca * 10) * (0.4 + 0.6 * u), by + (ny * side * 18 + sa * 10) * (0.4 + 0.6 * u));
        ctx.stroke();
      }
      ctx.scale(1.0, 1 / 0.68);
      const dropY = -125 * Math.pow(1 - u, 1.8);
      ctx.strokeStyle = hot ? 'rgba(244, 254, 255, 0.94)' : `rgba(156, 224, 248, ${(0.42 + u * 0.48).toFixed(3)})`;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(0, dropY - 56);
      ctx.lineTo(0, dropY);
      ctx.stroke();
      ctx.strokeStyle = `rgba(24, 42, 54, ${(0.52 + u * 0.36).toFixed(3)})`;
      ctx.lineWidth = 5.4;
      ctx.beginPath();
      ctx.moveTo(-10, dropY - 40);
      ctx.lineTo(10, dropY - 40);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // 严拓专属「焦土爆炎地缝」：彻底废除地面同心圆，改作焦墨熔岩星裂地缝 + 升腾火星（零圆形！）
  if (style === 'ember') {
    const grow = 0.30 + 0.70 * Math.min(1, u * 1.25);
    const armR = r * 1.08 * grow;
    const baseA = hz.angle || 0.28;
    const hot = u > 0.74;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // 底层不规则焦黑炭晕（非正圆）
    if (!silhouetteOnly) {
      const cg = ctx.createRadialGradient(0, 0, 4, 0, 0, armR * 0.95);
      cg.addColorStop(0, `rgba(228, 86, 28, ${(0.22 + u * 0.36).toFixed(3)})`);
      cg.addColorStop(0.55, `rgba(38, 20, 14, ${(0.28 + u * 0.32).toFixed(3)})`);
      cg.addColorStop(1, 'rgba(24, 14, 10, 0)');
      ctx.fillStyle = cg;
      ctx.beginPath(); ctx.arc(0, 0, armR * 0.95, 0, Math.PI * 2); ctx.fill();
    }
    for (let k = 0; k < 5; k++) {
      const a = baseA + (k / 5) * Math.PI * 2 + (k % 2 === 0 ? 0.16 : -0.14);
      const len = armR * (0.76 + (k % 3) * 0.14);
      const ca = Math.cos(a), sa = Math.sin(a);
      const nx = -sa, ny = ca;
      const mx = ca * len * 0.52 + nx * (k % 2 === 0 ? 10 : -9);
      const my = sa * len * 0.52 + ny * (k % 2 === 0 ? 10 : -9);
      ctx.strokeStyle = silhouetteOnly ? INK.CHAR : `rgba(26, 15, 11, ${(0.52 + u * 0.40).toFixed(3)})`;
      ctx.lineWidth = 5.4 + u * 3.8;
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(mx, my); ctx.lineTo(ca * len, sa * len);
      ctx.stroke();
      if (!silhouetteOnly) {
        ctx.strokeStyle = hot ? 'rgba(255, 234, 166, 0.95)' : `rgba(238, 102, 34, ${(0.56 + u * 0.40).toFixed(3)})`;
        ctx.lineWidth = hot ? 2.6 : 1.7;
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(mx, my); ctx.lineTo(ca * len * 0.94, sa * len * 0.94);
        ctx.stroke();
      }
    }
    if (!silhouetteOnly) {
      // 裂缝中心翻涌炙热余烬核
      ctx.fillStyle = hot ? '#fff0b8' : '#ff8c32';
      ctx.beginPath(); ctx.arc(0, 0, 4.2 + u * 4.8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    return;
  }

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


/** 赤苇娘子专属水墨手法 1：地面「泼墨血苇」不规则泼墨水痕（多瓣墨团 + 放射状飞白墨锋 + 错落墨星，零圆形！） */
export function drawInkSplashStain(ctx, sp, silhouetteOnly = false) {
  const a = Math.max(0, Math.min(1, sp.life / Math.max(0.05, sp.maxLife)));
  const fade = Math.min(1, a * 2.4);
  const spread = 1 - Math.pow(Math.max(0, 1 - (1 - a) * 5.2), 2.6);
  const s = (sp.scale || 1.0) * (0.45 + 0.55 * spread);
  const seed = sp.seed || 1.7;

  ctx.save();
  ctx.translate(sp.x, sp.y);
  ctx.rotate(sp.angle || 0);
  ctx.scale(1.0, 0.74);

  // 1) 不规则湿画法焦墨主泼团（8 瓣有机起伏，模拟重墨落宣纸浸开）
  ctx.fillStyle = silhouetteOnly
    ? `rgba(20, 16, 14, ${(fade * 0.78).toFixed(3)})`
    : `rgba(20, 14, 15, ${(fade * 0.76).toFixed(3)})`;
  ctx.beginPath();
  const lobes = 14;
  for (let i = 0; i <= lobes; i++) {
    const t = (i / lobes) * Math.PI * 2;
    const wob = 0.68 + 0.34 * Math.sin(t * 3 + seed) + 0.22 * Math.cos(t * 5 - seed * 1.7);
    const rx = (34 + (i % 3 === 0 ? 12 : 0)) * s * wob;
    const ry = (22 + (i % 2 === 0 ? 8 : 0)) * s * wob;
    const px = Math.cos(t) * rx;
    const py = Math.sin(t) * ry;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  if (!silhouetteOnly) {
    // 2) 内层朱砂赤苇渗染晕（黑中透红，极具杀意美感）
    const rg = ctx.createRadialGradient(4 * s, 0, 2, 0, 0, 36 * s);
    rg.addColorStop(0, `rgba(198, 40, 32, ${(fade * 0.66).toFixed(3)})`);
    rg.addColorStop(0.58, `rgba(128, 24, 22, ${(fade * 0.32).toFixed(3)})`);
    rg.addColorStop(1, 'rgba(32, 16, 16, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.ellipse(2 * s, 0, 38 * s, 26 * s, 0.15, 0, Math.PI * 2);
    ctx.fill();

    // 3) 放射状甩墨飞白笔锋与错落溅落墨星
    for (let k = 0; k < 9; k++) {
      const ka = (k / 9) * Math.PI * 2 + Math.sin(seed + k * 2.1) * 0.32;
      const dist = (26 + ((k * 17) % 34)) * s;
      const len = (14 + (k % 3) * 11) * s;
      const isCrimson = k % 3 === 0;
      ctx.strokeStyle = isCrimson
        ? `rgba(208, 46, 36, ${(fade * 0.72).toFixed(3)})`
        : `rgba(22, 16, 16, ${(fade * 0.68).toFixed(3)})`;
      ctx.lineWidth = (2.6 - (k % 3) * 0.6) * fade;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(Math.cos(ka) * dist * 0.55, Math.sin(ka) * dist * 0.55);
      ctx.lineTo(Math.cos(ka) * (dist + len), Math.sin(ka) * (dist + len));
      ctx.stroke();

      ctx.fillStyle = isCrimson
        ? `rgba(218, 52, 40, ${(fade * 0.82).toFixed(3)})`
        : `rgba(24, 18, 16, ${(fade * 0.74).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(Math.cos(ka) * (dist + len + 6 * s), Math.sin(ka) * (dist + len + 6 * s), (1.8 + (k % 3) * 1.1) * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** 赤苇娘子专属水墨手法 2：「踏水墨浪」多层焦墨朱砂挥毫弧波（非圆形弹道！） */
export function drawInkReedWave(ctx, wv, silhouetteOnly = false) {
  const a = Math.max(0, Math.min(1, wv.life / Math.max(0.05, wv.maxLife)));
  const isHero = wv.team === 'hero';
  ctx.save();
  ctx.translate(wv.x, wv.y);
  ctx.rotate(wv.angle || 0);

  // 1) 外层泼墨拖尾晕染
  if (!silhouetteOnly) {
    const g = ctx.createRadialGradient(2, 0, 2, -6, 0, 42);
    g.addColorStop(0, isHero ? `rgba(255, 232, 164, ${(a * 0.52).toFixed(3)})` : `rgba(218, 52, 42, ${(a * 0.44).toFixed(3)})`);
    g.addColorStop(0.6, isHero ? `rgba(218, 164, 62, ${(a * 0.22).toFixed(3)})` : `rgba(24, 16, 18, ${(a * 0.34).toFixed(3)})`);
    g.addColorStop(1, 'rgba(20, 14, 14, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(-6, 0, 42, 0, Math.PI * 2); ctx.fill();
  }

  // 2) 主体焦墨飞白弯浪（两头极细收锋，中腹饱满泼墨）
  ctx.fillStyle = silhouetteOnly ? INK.CHAR : (isHero ? '#e6b84c' : '#1b1314');
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.quadraticCurveTo(10, -34, -14, -40);
  ctx.quadraticCurveTo(6, -14, 11, 0);
  ctx.quadraticCurveTo(6, 14, -14, 40);
  ctx.quadraticCurveTo(10, 34, 22, 0);
  ctx.closePath();
  ctx.fill();

  if (!silhouetteOnly) {
    // 3) 朱砂赤苇锋芒 + 尾随干笔飞白副弧 + 溅墨星点
    ctx.lineCap = 'round';
    ctx.strokeStyle = isHero ? `rgba(255, 248, 212, ${(a * 0.94).toFixed(3)})` : `rgba(224, 52, 40, ${(a * 0.92).toFixed(3)})`;
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(-2, 0, 24, -0.96, 0.96); ctx.stroke();

    ctx.strokeStyle = isHero ? `rgba(244, 212, 116, ${(a * 0.56).toFixed(3)})` : `rgba(182, 232, 224, ${(a * 0.48).toFixed(3)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(-12, 0, 30, -0.82, 0.82); ctx.stroke();

    ctx.fillStyle = isHero ? '#fff3c4' : '#d8382c';
    ctx.beginPath();
    ctx.arc(-10, -24, 2.2, 0, Math.PI * 2);
    ctx.arc(-18, 18, 1.9, 0, Math.PI * 2);
    ctx.arc(-16, -6, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}


/** 沈孤鸿全程黑白墨化世界层氛围：流动松烟云岚 + 远崖巨剑残影 + 飞白狂风雪带（彻底告别空荡白板！） */
export function drawShenInkDomainWorldLayer(ctx, {
  originX = 24150,
  originY = 5450,
  time = 0,
  phase2 = false,
  progress = 1,
  viewRect = null,
} = {}) {
  const a = Math.max(0, Math.min(1, progress));
  if (a <= 0.03) return;
  ctx.save();
  ctx.globalAlpha = a;

  // 1) 北崖远景隐约耸立的巨型残剑碑影（水墨淡灰剪影，营造「万剑归冢」史诗压迫感！）
  const giantBlades = [
    [-340, -250, 145, -0.18, 0.11],
    [-190, -285, 180,  0.09, 0.14],
    [  45, -295, 205, -0.06, 0.15],
    [ 230, -268, 165,  0.16, 0.12],
    [ 385, -230, 130, -0.22, 0.10],
  ];
  for (let i = 0; i < giantBlades.length; i++) {
    const [dx, dy, h, rot, op] = giantBlades[i];
    const gx = originX + dx;
    const gy = originY + dy;
    if (viewRect && (gx < viewRect.x1 - 240 || gx > viewRect.x2 + 240)) continue;
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(rot);
    const bg = ctx.createLinearGradient(0, -h, 0, 24);
    bg.addColorStop(0, `rgba(18, 16, 15, ${(op * (phase2 ? 1.55 : 1.0)).toFixed(3)})`);
    bg.addColorStop(0.7, `rgba(24, 22, 20, ${(op * (phase2 ? 1.1 : 0.72)).toFixed(3)})`);
    bg.addColorStop(1, 'rgba(24, 22, 20, 0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(-10, 20); ctx.lineTo(-7, -h * 0.72); ctx.lineTo(0, -h); ctx.lineTo(7, -h * 0.72); ctx.lineTo(10, 20);
    ctx.closePath();
    ctx.fill();
    // 横剑格
    ctx.fillRect(-26, -h * 0.68, 52, 7);
    ctx.restore();
  }

  // 2) 横贯剑冢地面缓慢西流的淡墨松烟云岚（5 缕长幅水墨淡雾带）
  for (let k = 0; k < 5; k++) {
    const drift = ((time * (38 + k * 14) + k * 210) % 980) - 490;
    const mx = originX - drift;
    const my = originY - 140 + k * 76 + Math.sin(time * 0.9 + k * 1.7) * 14;
    const rx = 210 + (k % 3) * 75;
    const ry = 38 + (k % 2) * 16;
    const mg = ctx.createRadialGradient(mx, my, 12, mx, my, rx);
    const mOp = phase2 ? 0.14 : 0.095;
    mg.addColorStop(0, `rgba(22, 20, 19, ${mOp.toFixed(3)})`);
    mg.addColorStop(0.55, `rgba(36, 34, 32, ${(mOp * 0.45).toFixed(3)})`);
    mg.addColorStop(1, 'rgba(36, 34, 32, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.ellipse(mx, my, rx, ry, -0.06, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3) 随北域朔风西掠的狂草飞白风雪墨丝（动态呼应逆风/顺风风向！）
  ctx.lineCap = 'round';
  const streakCnt = phase2 ? 22 : 14;
  for (let i = 0; i < streakCnt; i++) {
    const ph = (time * (0.48 + (i % 4) * 0.12) + i * 0.21) % 1;
    const sx = originX + 440 - ph * 880;
    const sy = originY - 210 + ((i * 73) % 420) + ph * 68;
    const len = 54 + (i % 4) * 28 + (phase2 ? 24 : 0);
    const env = Math.sin(ph * Math.PI);
    ctx.strokeStyle = i % 3 === 0
      ? `rgba(17, 15, 13, ${(env * (phase2 ? 0.34 : 0.22)).toFixed(3)})`
      : `rgba(74, 72, 70, ${(env * (phase2 ? 0.24 : 0.15)).toFixed(3)})`;
    ctx.lineWidth = i % 3 === 0 ? 1.8 : 1.1;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(sx - len * 0.5, sy + 5 + Math.sin(time * 4 + i) * 3, sx - len, sy + 11);
    ctx.stroke();
  }
  ctx.restore();
}

/** 沈孤鸿全程黑白墨化屏幕层史诗构图：远山泼墨雪崖天际 + 宣纸焦墨暗角 + 斜飞墨雪与孤点朱砂！ */
export function drawShenInkDomainScreenAtmosphere(ctx, viewW, viewH, {
  time = 0,
  phase2 = false,
  progress = 1,
  camX = 0,
} = {}) {
  const a = Math.max(0, Math.min(1, progress));
  if (a <= 0.03) return;
  ctx.save();
  ctx.globalAlpha = a;

  // 1) 顶部远景水墨重峦雪崖剪影（双层视差淡墨山脊，瞬间拉出百丈绝壁史诗构图！）
  const par1 = -((camX * 0.04) % 360);
  ctx.fillStyle = phase2 ? 'rgba(17, 15, 13, 0.22)' : 'rgba(22, 20, 19, 0.15)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const px = (i / steps) * viewW;
    const ridgeH = 26 + Math.sin(i * 1.35 + par1 * 0.01) * 18 + Math.cos(i * 2.7) * 12 + (i === 0 || i === steps ? 38 : 0);
    ctx.lineTo(px, ridgeH);
  }
  ctx.lineTo(viewW, 0);
  ctx.closePath();
  ctx.fill();

  // 2) 四角宣纸焦墨泼染电影暗角（聚焦中央剑决，绝不糊屏！）
  const vig = ctx.createRadialGradient(viewW * 0.5, viewH * 0.5, viewW * 0.28, viewW * 0.5, viewH * 0.5, viewW * 0.72);
  vig.addColorStop(0, 'rgba(17, 15, 13, 0)');
  vig.addColorStop(0.72, `rgba(17, 15, 13, ${(phase2 ? 0.16 : 0.10).toFixed(3)})`);
  vig.addColorStop(1, `rgba(17, 15, 13, ${(phase2 ? 0.44 : 0.30).toFixed(3)})`);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, viewW, viewH);

  // 3) 斜飞黑墨雪片 + 极克制的单点朱砂落瓣（黑白画卷中的点睛一抹红！）
  const flakeCnt = phase2 ? 42 : 26;
  for (let i = 0; i < flakeCnt; i++) {
    const spdX = (180 + (i % 5) * 65) * (phase2 ? 1.38 : 1.0);
    const spdY = (64 + (i % 4) * 28) * (phase2 ? 1.25 : 1.0);
    const fx = viewW - (((time * spdX + i * 197.3) % (viewW + 120)) - 60);
    const fy = ((time * spdY + i * 113.7) % (viewH + 80)) - 40;
    const isCrimsonDot = (i % 13 === 0);
    const isInkSlash = (i % 4 === 0);
    if (isCrimsonDot) {
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(time * 2.4 + i);
      ctx.fillStyle = phase2 ? 'rgba(198, 42, 32, 0.84)' : 'rgba(186, 40, 32, 0.68)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.2, 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (isInkSlash) {
      const sl = 18 + (i % 3) * 14;
      ctx.strokeStyle = phase2 ? 'rgba(17, 15, 13, 0.38)' : 'rgba(24, 22, 20, 0.24)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx - sl, fy + sl * 0.24);
      ctx.stroke();
    } else {
      const fineLen = 8 + (i % 3) * 5;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(54, 62, 70, 0.24)' : 'rgba(255, 254, 250, 0.78)';
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx - fineLen, fy + fineLen * 0.28);
      ctx.stroke();
    }
  }
  ctx.restore();
}




/**
 * 焦土黑火油沟底槽（彻底废除椭圆！改作参差裂地壕沟 + 飞白焦墨裂纹 + 浮油/熔岩暗脉）
 */
export function drawInkOilTrenchChannel(ctx, w, h, {
  time = 0,
  seed = 1,
  ignited = false,
  isDomain = false,
} = {}) {
  const hw = w * 0.5;
  const hh = Math.max(12, h * 0.5);
  const hash = (k) => {
    const s = Math.sin(k * 127.1 + seed * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };

  // 构建不规则折角裂地沟槽多边形（尖峭两端 + 参差土壁，绝无椭圆感！）
  const traceJaggedChannel = (sx, sy, salt) => {
    const topPts = [];
    const botPts = [];
    const segs = 10;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const x = -hw * sx + u * w * sx;
      const endPinch = Math.sin(u * Math.PI);
      const pinch = Math.pow(Math.max(0.06, endPinch), 0.52);
      const jT = (hash(i * 3 + salt) - 0.5) * 0.42;
      const jB = (hash(i * 3 + 17 + salt) - 0.5) * 0.42;
      topPts.push([x, -hh * sy * pinch * (0.85 + jT)]);
      botPts.push([x,  hh * sy * pinch * (0.85 + jB)]);
    }
    ctx.beginPath();
    ctx.moveTo(-hw * sx * 1.08, (hash(salt + 99) - 0.5) * 5);
    for (let i = 0; i <= segs; i++) ctx.lineTo(topPts[i][0], topPts[i][1]);
    ctx.lineTo(hw * sx * 1.08, (hash(salt + 101) - 0.5) * 5);
    for (let i = segs; i >= 0; i--) ctx.lineTo(botPts[i][0], botPts[i][1]);
    ctx.closePath();
  };

  ctx.save();
  // 1) 外缘焦黑翻土与炭灰泼墨晕染
  if (!isDomain) {
    ctx.fillStyle = ignited ? 'rgba(26, 15, 11, 0.62)' : 'rgba(52, 38, 26, 0.44)';
    traceJaggedChannel(1.06, 1.38, 1);
    ctx.fill();
  }

  // 2) 主体深挖黑油裂沟
  const bedG = ctx.createLinearGradient(0, -hh, 0, hh);
  if (isDomain) {
    bedG.addColorStop(0, '#14110f');
    bedG.addColorStop(1, '#14110f');
  } else if (ignited) {
    bedG.addColorStop(0, 'rgba(32, 14, 10, 0.94)');
    bedG.addColorStop(0.5, 'rgba(138, 30, 14, 0.92)');
    bedG.addColorStop(1, 'rgba(22, 12, 10, 0.96)');
  } else {
    bedG.addColorStop(0, 'rgba(18, 16, 17, 0.90)');
    bedG.addColorStop(0.55, 'rgba(34, 32, 36, 0.86)');
    bedG.addColorStop(1, 'rgba(14, 12, 13, 0.94)');
  }
  ctx.fillStyle = bedG;
  traceJaggedChannel(0.98, 0.92, 5);
  ctx.fill();

  // 3) 沟畔向外放射的干笔焦墨地裂缝（彻底打破规则轮廓！）
  ctx.lineCap = 'round';
  ctx.strokeStyle = isDomain ? 'rgba(18, 15, 13, 0.72)' : 'rgba(24, 16, 12, 0.62)';
  ctx.lineWidth = 1.6;
  for (let c = 0; c < 6; c++) {
    const cx = (-0.75 + c * 0.30) * hw;
    const side = c % 2 === 0 ? -1 : 1;
    const y0 = side * hh * 0.62;
    const len = 14 + hash(c * 11 + 3) * 20;
    const slant = (hash(c * 13 + 7) - 0.5) * 24;
    ctx.beginPath();
    ctx.moveTo(cx, y0);
    ctx.lineTo(cx + slant * 0.45, y0 + side * len * 0.52);
    ctx.lineTo(cx + slant, y0 + side * len);
    ctx.stroke();
  }

  if (ignited) {
    // 沟底奔涌的赤金熔岩裂脉（随火势呼吸跳动）
    const pulse = 0.78 + 0.22 * Math.sin(time * 10 + seed * 2.3);
    ctx.strokeStyle = isDomain ? '#c82b20' : `rgba(255, 138, 42, ${(0.82 * pulse).toFixed(3)})`;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    for (let s = 0; s <= 10; s++) {
      const u = s / 10;
      const x = -hw * 0.88 + u * w * 0.88;
      const y = (hash(s * 7 + 41) - 0.5) * hh * 0.65 + Math.sin(time * 7 + s * 1.4) * 2.2;
      if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    if (!isDomain) {
      ctx.strokeStyle = `rgba(255, 236, 168, ${(0.76 * pulse).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  } else if (!isDomain) {
    // 未燃黑油面的青灰浮光断笔
    const shim = 0.45 + 0.35 * Math.sin(time * 2.4 + seed);
    ctx.strokeStyle = `rgba(132, 156, 178, ${(0.36 * shim).toFixed(3)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.62, -hh * 0.14);
    ctx.quadraticCurveTo(-hw * 0.12, -hh * 0.32, hw * 0.36, -hh * 0.08);
    ctx.stroke();
    ctx.strokeStyle = `rgba(196, 156, 98, ${(0.24 * shim).toFixed(3)})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.30, hh * 0.16);
    ctx.quadraticCurveTo(hw * 0.14, hh * 0.28, hw * 0.56, hh * 0.08);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * 焦土泼墨灼痕地坑（彻底取代圆/椭圆火区底晕：星裂焦炭墨迹 + 炙热熔岩缝！）
 */
export function drawScorchedInkCrater(ctx, x, y, rx, ry, {
  time = 0,
  seed = 1,
  ignited = true,
  alpha = 1,
  isDomain = false,
} = {}) {
  const hash = (k) => {
    const s = Math.sin(k * 91.7 + seed * 173.3) * 43758.5453;
    return s - Math.floor(s);
  };
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha *= alpha;

  // 1) 不规则星裂焦炭泼墨底床（尖锐撕裂边缘，彻底零椭圆！）
  const pts = 14;
  ctx.fillStyle = isDomain ? 'rgba(18, 15, 13, 0.78)' : 'rgba(24, 15, 12, 0.72)';
  ctx.beginPath();
  for (let i = 0; i < pts; i++) {
    const a = (i / pts) * Math.PI * 2 + seed * 0.3;
    const spike = (i % 2 === 0 ? 1.12 : 0.66) + (hash(i * 5 + 1) - 0.5) * 0.34;
    const px = Math.cos(a) * rx * spike;
    const py = Math.sin(a) * ry * spike;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  // 2) 放射焦墨地裂 + 熔岩火脉
  const rays = 6;
  const pulse = 0.78 + 0.22 * Math.sin(time * 9.5 + seed * 1.9);
  ctx.lineCap = 'round';
  for (let k = 0; k < rays; k++) {
    const a = seed * 0.7 + (k / rays) * Math.PI * 2 + (hash(k + 20) - 0.5) * 0.45;
    const len = (0.72 + hash(k + 30) * 0.52);
    const ex = Math.cos(a) * rx * len;
    const ey = Math.sin(a) * ry * len;
    const mx = ex * 0.5 + (hash(k + 40) - 0.5) * 14;
    const my = ey * 0.5 + (hash(k + 50) - 0.5) * 9;
    ctx.strokeStyle = isDomain ? '#14110f' : 'rgba(18, 11, 9, 0.82)';
    ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(mx, my); ctx.lineTo(ex, ey); ctx.stroke();
    if (ignited) {
      ctx.strokeStyle = isDomain ? '#c82b20' : `rgba(255, 132, 38, ${(0.82 * pulse).toFixed(3)})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(mx, my); ctx.lineTo(ex * 0.84, ey * 0.84); ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * 写意水墨烟焰（彻底零三角形！由翻涌墨烟云团 + 朦胧朱砂炽金火雾 + 细柔狂草飞火丝 + 漫天炭屑火星构成）
 * 用于火油沟火墙、黑火雷爆燃与油坛炸裂——告别锯齿三角栅栏，真正呈现浓烟滚滚、炙焰翻腾的国画攻城大火！
 */
export function drawInkWildfirePlume(ctx, x, y, {
  width = 120,
  height = 84,
  time = 0,
  seed = 1,
  windLean = -24,
  intensity = 1.0,
  isDomain = false,
  tongueCount = 6,
} = {}) {
  const a = Math.max(0, Math.min(1, intensity));
  if (a <= 0.03) return;
  const hash = (k) => {
    const s = Math.sin(k * 73.1 + seed * 197.9) * 43758.5453;
    return s - Math.floor(s);
  };

  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha *= a;

  const hw = width * 0.5;
  const gust = Math.sin(time * 4.2 + seed * 1.9) * 9;
  const lean = windLean + gust;

  // 1) 翻涌升腾的柔边焦墨浓烟云团（多团错落羽化烟雾顺风飘卷，彻底告别锐利尖角！）
  const puffCnt = Math.max(4, Math.min(9, tongueCount));
  for (let i = 0; i < puffCnt; i++) {
    const ph = (time * (0.36 + (i % 4) * 0.09) + hash(i * 5 + 1)) % 1;
    const env = Math.sin(ph * Math.PI);
    const u = puffCnt === 1 ? 0 : (i / (puffCnt - 1) - 0.5) * 2;
    const px = u * hw * 0.84 + lean * ph * 1.35 + Math.sin(time * 2.8 + i * 1.7) * 8;
    const py = -8 - ph * height * (1.15 + (i % 3) * 0.22);
    const pr = (18 + hash(i * 5 + 3) * 18) * (0.72 + ph * 0.85) * Math.min(1.25, width / 95);
    const sg = ctx.createRadialGradient(px, py, pr * 0.12, px, py, pr);
    if (isDomain) {
      sg.addColorStop(0, `rgba(18, 15, 13, ${(env * 0.44).toFixed(3)})`);
      sg.addColorStop(0.6, `rgba(28, 24, 22, ${(env * 0.22).toFixed(3)})`);
      sg.addColorStop(1, 'rgba(28, 24, 22, 0)');
    } else {
      sg.addColorStop(0, `rgba(24, 15, 12, ${(env * 0.42).toFixed(3)})`);
      sg.addColorStop(0.55, `rgba(48, 28, 18, ${(env * 0.24).toFixed(3)})`);
      sg.addColorStop(1, 'rgba(36, 22, 16, 0)');
    }
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.ellipse(px, py, pr * 1.12, pr * 0.82, -0.22, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2) 贴地翻腾的半透明泼墨火雾体积（深朱砂 -> 炽橘 -> 熔金柔羽交融，像真火热浪而非硬贴纸！）
  const glowCnt = Math.max(3, Math.min(7, Math.round(tongueCount * 0.85)));
  for (let i = 0; i < glowCnt; i++) {
    const u = glowCnt === 1 ? 0 : (i / (glowCnt - 1) - 0.5) * 2;
    const ph = time * (7.2 + (i % 3) * 1.8) + i * 2.1 + seed;
    const breathe = 0.84 + 0.18 * Math.sin(ph);
    const gx = u * hw * 0.82 + lean * 0.22 + Math.cos(ph * 0.6) * 5;
    const gy = -14 - hash(i * 7 + 9) * height * 0.30;
    const gr = (20 + hash(i * 7 + 10) * 16) * breathe * Math.min(1.25, width / 100);
    const fg = ctx.createRadialGradient(gx, gy + gr * 0.2, 2, gx + lean * 0.14, gy - gr * 0.15, gr * 1.25);
    if (isDomain) {
      fg.addColorStop(0, 'rgba(218, 48, 32, 0.72)');
      fg.addColorStop(0.55, 'rgba(156, 26, 20, 0.36)');
      fg.addColorStop(1, 'rgba(156, 26, 20, 0)');
    } else {
      fg.addColorStop(0, 'rgba(255, 240, 178, 0.74)');
      fg.addColorStop(0.32, 'rgba(248, 128, 34, 0.62)');
      fg.addColorStop(0.68, 'rgba(196, 38, 16, 0.34)');
      fg.addColorStop(1, 'rgba(148, 22, 12, 0)');
    }
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.ellipse(gx, gy, gr * 1.18, gr * 0.92, -0.18, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3) 几笔飘逸细长的狂草飞火笔触丝（柔弧曲线描边，零填充三角形！）
  const wispCnt = Math.max(3, Math.min(6, Math.round(tongueCount * 0.65)));
  ctx.lineCap = 'round';
  for (let i = 0; i < wispCnt; i++) {
    const sp = (time * (0.95 + (i % 3) * 0.25) + hash(i * 11 + 21)) % 1;
    const env = Math.sin(sp * Math.PI);
    const u = wispCnt === 1 ? 0 : (i / (wispCnt - 1) - 0.5) * 2;
    const bx = u * hw * 0.78 + (hash(i * 11 + 22) - 0.5) * 14;
    const by = -4 - sp * height * 0.35;
    const wh = height * (0.42 + hash(i * 11 + 23) * 0.38);
    const curl = Math.sin(time * 7.5 + i * 2.3 + seed) * 14;
    const ex = bx + lean * (0.65 + sp * 0.45) + curl * 0.5;
    const ey = by - wh;
    const c1x = bx + curl * 0.8 + lean * 0.22;
    const c1y = by - wh * 0.42;
    const c2x = bx - curl * 0.45 + lean * 0.58;
    const c2y = by - wh * 0.78;
    ctx.strokeStyle = isDomain
      ? `rgba(208, 42, 30, ${(env * 0.72).toFixed(3)})`
      : (i % 2 === 0
          ? `rgba(246, 112, 30, ${(env * 0.78).toFixed(3)})`
          : `rgba(255, 218, 124, ${(env * 0.76).toFixed(3)})`);
    ctx.lineWidth = (2.6 - sp * 1.4) * (i % 2 === 0 ? 1.25 : 0.9);
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.bezierCurveTo(c1x, c1y, c2x, c2y, ex, ey);
    ctx.stroke();
  }

  // 4) 密集斜掠升空的炽亮火星与微小焦炭灰屑
  const sparkCnt = Math.min(14, Math.max(6, Math.round(width / 22)));
  for (let s = 0; s < sparkCnt; s++) {
    const sp = (time * (0.62 + (s % 4) * 0.18) + hash(s * 9 + 77)) % 1;
    const env = Math.sin(sp * Math.PI);
    const sx = (hash(s * 9 + 78) - 0.5) * width * 0.94 + lean * sp * 1.48;
    const sy = -10 - sp * height * 1.42;
    if (s % 4 === 0) {
      ctx.fillStyle = `rgba(22, 14, 12, ${(env * 0.72).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(sx, sy, 2.8, 1.3, -0.5 + sp * 2.4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const len = 5 + (s % 3) * 4.5;
      ctx.strokeStyle = isDomain
        ? `rgba(218, 46, 32, ${(env * 0.88).toFixed(3)})`
        : `rgba(255, ${172 + (s % 3) * 32}, 86, ${(env * 0.94).toFixed(3)})`;
      ctx.lineWidth = 1.45;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - lean * 0.14, sy + len);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * 严拓二境「弃盾焚营 · 末日焦土火海」（以严拓为圆心随身展开的纯水墨焦土熔岩火海！）
 * - 彻底告别三块固定油沟条块、告别棕色蜘蛛腿细线、告别三角形栅栏！
 * - 1) 24 节点有机泼墨焦黑炭土大地（边缘自然波浪羽化，绝非生硬几何圆）
 * - 2) 由外至内层层递进的熔岩热海（暗焦红 -> 炽朱砂 -> 中心严拓脚下熔金炽白，直觉可读「越近越痛」）
 * - 3) 三圈顺势旋卷的写意水墨火浪笔触（宽窄自然收锋的狂草红金流焰）+ 嵌于黑炭底内的短裂熔岩脉
 * - 4) 血量 <= 30% 时火海内浮现双处炙红召唤熔岩裂口，供可爱小火骷髅爬出！
 */
export function drawYantuoScorchedEarthField(ctx, cx, cy, radius, {
  time = 0,
  progress = 1,
  isBelow30 = false,
  chilled = false,
  isDomain = false,
} = {}) {
  const p = Math.max(0, Math.min(1, progress));
  if (p <= 0.02 || radius <= 10) return;

  const r = radius * (0.24 + 0.76 * (1 - Math.pow(1 - p, 2.2)));
  const squashY = 0.66;
  const pulse = 0.86 + 0.14 * Math.sin(time * 4.4);
  const chillDim = chilled ? 0.52 : 1.0;

  const traceOrganicSea = (rad, amp, freqA, freqB, phaseOff) => {
    const segs = 32;
    const pts = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const wob = 1
        + Math.sin(a * freqA + time * 1.1 + phaseOff) * amp
        + Math.cos(a * freqB - time * 1.5 + phaseOff * 1.7) * (amp * 0.62);
      pts.push([Math.cos(a) * rad * wob, Math.sin(a) * rad * wob]);
    }
    ctx.beginPath();
    for (let i = 0; i < segs; i++) {
      const p0 = pts[i];
      const p1 = pts[(i + 1) % segs];
      const mx = (p0[0] + p1[0]) * 0.5;
      const my = (p0[1] + p1[1]) * 0.5;
      if (i === 0) ctx.moveTo(mx, my);
      else ctx.quadraticCurveTo(p0[0], p0[1], mx, my);
    }
    ctx.quadraticCurveTo(pts[0][0], pts[0][1], (pts[0][0] + pts[1][0]) * 0.5, (pts[0][1] + pts[1][1]) * 0.5);
    ctx.closePath();
  };

  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalAlpha *= p;
  ctx.scale(1.0, squashY);

  // === 1. 最外层柔羽焦烟扩散晕（让整片大地像被烈火炙烤浸染，自然融入地面） ===
  const outerHalo = ctx.createRadialGradient(0, 0, r * 0.45, 0, 0, r * 1.18);
  if (isDomain) {
    outerHalo.addColorStop(0, 'rgba(18, 15, 13, 0.72)');
    outerHalo.addColorStop(0.70, 'rgba(24, 18, 16, 0.34)');
    outerHalo.addColorStop(1, 'rgba(24, 18, 16, 0)');
  } else {
    outerHalo.addColorStop(0, 'rgba(26, 12, 8, 0.80)');
    outerHalo.addColorStop(0.58, 'rgba(48, 18, 10, 0.48)');
    outerHalo.addColorStop(0.84, 'rgba(92, 28, 12, 0.22)');
    outerHalo.addColorStop(1, 'rgba(42, 16, 10, 0)');
  }
  ctx.fillStyle = outerHalo;
  traceOrganicSea(r * 1.14, 0.065, 5, 7, 0.2);
  ctx.fill();

  // === 2. 主体焦黑炭土与炙热熔岩海床（从外缘黑炭 -> 深朱砂 -> 中圈赤橘 -> 中心严拓脚下熔金！） ===
  const seaGrad = ctx.createRadialGradient(0, 0, 8, 0, 0, r * 0.98);
  if (isDomain) {
    seaGrad.addColorStop(0, 'rgba(208, 42, 28, 0.84)');
    seaGrad.addColorStop(0.42, 'rgba(128, 22, 18, 0.76)');
    seaGrad.addColorStop(0.78, 'rgba(26, 16, 14, 0.88)');
    seaGrad.addColorStop(1, 'rgba(16, 12, 11, 0.12)');
  } else {
    seaGrad.addColorStop(0, `rgba(255, 226, 132, ${(0.72 * pulse * chillDim).toFixed(3)})`);
    seaGrad.addColorStop(0.24, `rgba(244, 118, 28, ${(0.68 * pulse * chillDim).toFixed(3)})`);
    seaGrad.addColorStop(0.52, `rgba(186, 36, 14, ${(0.64 * chillDim).toFixed(3)})`);
    seaGrad.addColorStop(0.78, 'rgba(54, 15, 10, 0.78)');
    seaGrad.addColorStop(1, 'rgba(20, 11, 9, 0.14)');
  }
  ctx.fillStyle = seaGrad;
  traceOrganicSea(r * 0.96, 0.075, 6, 9, 1.4);
  ctx.fill();

  // === 3. 3 圈旋卷流动的写意「水墨火浪」（宽窄收锋的狂草弧带，营造整片火海奔腾翻涌的质感！） ===
  const waveBands = [
    { rad: r * 0.80, count: 6, wMax: 16, speed: 0.36, color: isDomain ? 'rgba(196, 38, 26, 0.56)' : `rgba(226, 58, 18, ${(0.58 * chillDim).toFixed(3)})` },
    { rad: r * 0.54, count: 5, wMax: 14, speed: -0.52, color: isDomain ? 'rgba(218, 48, 32, 0.64)' : `rgba(248, 124, 30, ${(0.64 * pulse * chillDim).toFixed(3)})` },
    { rad: r * 0.30, count: 4, wMax: 11, speed: 0.74, color: isDomain ? 'rgba(242, 72, 42, 0.70)' : `rgba(255, 214, 112, ${(0.68 * pulse * chillDim).toFixed(3)})` },
  ];
  for (let b = 0; b < waveBands.length; b++) {
    const wb = waveBands[b];
    for (let k = 0; k < wb.count; k++) {
      const a0 = time * wb.speed + (k / wb.count) * Math.PI * 2 + b * 0.9;
      const span = 0.78 + (k % 2) * 0.24;
      const steps = 8;
      const outerP = [];
      const innerP = [];
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const a = a0 + u * span;
        const env = Math.sin(u * Math.PI);
        const halfW = wb.wMax * 0.5 * env;
        const rWave = wb.rad + Math.sin(u * Math.PI * 2 + time * 4 + k) * 7;
        outerP.push([Math.cos(a) * (rWave + halfW), Math.sin(a) * (rWave + halfW)]);
        innerP.push([Math.cos(a) * (rWave - halfW), Math.sin(a) * (rWave - halfW)]);
      }
      ctx.fillStyle = wb.color;
      ctx.beginPath();
      ctx.moveTo(outerP[0][0], outerP[0][1]);
      for (let s = 1; s <= steps; s++) ctx.lineTo(outerP[s][0], outerP[s][1]);
      for (let s = steps; s >= 0; s--) ctx.lineTo(innerP[s][0], innerP[s][1]);
      ctx.closePath();
      ctx.fill();
    }
  }

  // === 4. 严格嵌入黑炭火海内部的短促熔岩裂脉（绝不伸出火海外变成棕色蜘蛛腿！） ===
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.32;
    const r0 = r * 0.16;
    const r1 = r * (0.48 + (k % 3) * 0.08);
    const ca = Math.cos(a), sa = Math.sin(a);
    const nx = -sa, ny = ca;
    const j1 = (k % 2 === 0 ? 9 : -9);
    const mx = ca * (r0 + r1) * 0.5 + nx * j1;
    const my = sa * (r0 + r1) * 0.5 + ny * j1;
    ctx.strokeStyle = isDomain
      ? 'rgba(218, 48, 32, 0.72)'
      : `rgba(255, 198, 92, ${(0.62 * pulse * chillDim).toFixed(3)})`;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(ca * r0, sa * r0);
    ctx.lineTo(mx, my);
    ctx.lineTo(ca * r1, sa * r1);
    ctx.stroke();
  }

  // === 5. 低于 30% 血量：火海内圈两侧泛起炙亮熔岩召唤裂口（可爱小火骷髅正由此爬出！） ===
  if (isBelow30 && !isDomain) {
    const rPulse = 0.70 + 0.30 * Math.sin(time * 7.8);
    for (const side of [-1, 1]) {
      const rx = side * r * 0.44;
      const ry = side * r * 0.12;
      const rg = ctx.createRadialGradient(rx, ry, 4, rx, ry, 46);
      rg.addColorStop(0, `rgba(255, 244, 178, ${(0.72 * rPulse).toFixed(3)})`);
      rg.addColorStop(0.45, `rgba(242, 76, 22, ${(0.48 * rPulse).toFixed(3)})`);
      rg.addColorStop(1, 'rgba(160, 22, 10, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(rx, ry, 46, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * 严拓末日焦土火海 2.5D 深度前景层：环绕火海翻涌升腾的焦墨战烟与飞火长丝（零三角形、零遮挡拼刀！）
 */
export function drawYantuoScorchedEarthRim(ctx, cx, cy, radius, {
  time = 0,
  progress = 1,
  isBelow30 = false,
  chilled = false,
  isDomain = false,
} = {}) {
  const p = Math.max(0, Math.min(1, progress));
  if (p <= 0.05) return;
  const r = radius * (0.24 + 0.76 * (1 - Math.pow(1 - p, 2.2)));
  const squashY = 0.66;
  const chillDim = chilled ? 0.52 : 1.0;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalAlpha *= p;
  ctx.lineCap = 'round';

  // 1) 14 团沿火海外缘与中圈缓缓升腾的柔羽焦墨烟火雾
  const puffN = isBelow30 ? 16 : 12;
  for (let i = 0; i < puffN; i++) {
    const ph = (time * (0.36 + (i % 4) * 0.09) + i * 0.137) % 1;
    const env = Math.sin(ph * Math.PI);
    const ang = i * 2.39996 + time * 0.16;
    const distF = 0.32 + ((i * 29) % 100) / 100 * 0.62;
    const px = Math.cos(ang) * r * distF - ph * 22;
    const py = Math.sin(ang) * r * distF * squashY - ph * (56 + (i % 3) * 18);
    const pr = 18 + ph * 24;
    const g = ctx.createRadialGradient(px, py, 2, px, py, pr);
    if (i % 3 === 0) {
      // 焦墨战烟团
      g.addColorStop(0, `rgba(22, 13, 10, ${(env * 0.34).toFixed(3)})`);
      g.addColorStop(1, 'rgba(22, 13, 10, 0)');
    } else if (isDomain) {
      g.addColorStop(0, `rgba(208, 42, 30, ${(env * 0.32).toFixed(3)})`);
      g.addColorStop(1, 'rgba(208, 42, 30, 0)');
    } else {
      g.addColorStop(0, `rgba(255, 168, 56, ${(env * 0.36 * chillDim).toFixed(3)})`);
      g.addColorStop(0.55, `rgba(222, 54, 18, ${(env * 0.22 * chillDim).toFixed(3)})`);
      g.addColorStop(1, 'rgba(180, 28, 12, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(px, py, pr * 1.15, pr * 0.85, -0.2, 0, Math.PI * 2); ctx.fill();
  }

  // 2) 10 笔飘逸细长的狂草飞火丝 + 18 粒炽亮火星拖尾（绝无锯齿三角形！）
  for (let i = 0; i < 10; i++) {
    const ph = (time * (0.82 + (i % 3) * 0.22) + i * 0.19) % 1;
    const env = Math.sin(ph * Math.PI);
    const ang = i * 0.628 + time * 0.24;
    const distF = 0.24 + (i % 4) * 0.19;
    const bx = Math.cos(ang) * r * distF;
    const by = Math.sin(ang) * r * distF * squashY - ph * 14;
    const wh = 34 + (i % 3) * 18;
    const curl = Math.sin(time * 6.5 + i * 2.1) * 14;
    ctx.strokeStyle = isDomain
      ? `rgba(218, 48, 32, ${(env * 0.72).toFixed(3)})`
      : (i % 2 === 0
          ? `rgba(252, 118, 28, ${(env * 0.78 * chillDim).toFixed(3)})`
          : `rgba(255, 224, 126, ${(env * 0.76 * chillDim).toFixed(3)})`);
    ctx.lineWidth = (2.4 - ph * 1.1);
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.bezierCurveTo(bx + curl * 0.7 - 6, by - wh * 0.4, bx - curl * 0.4 - 14, by - wh * 0.78, bx - 18 + curl * 0.3, by - wh);
    ctx.stroke();
  }

  for (let s = 0; s < 18; s++) {
    const sp = (time * (0.58 + (s % 4) * 0.16) + s * 0.113) % 1;
    const env = Math.sin(sp * Math.PI);
    const ang = s * 1.618 + time * 0.22;
    const distF = 0.14 + ((s * 43) % 100) / 100 * 0.84;
    const sx = Math.cos(ang) * r * distF - sp * 28;
    const sy = Math.sin(ang) * r * distF * squashY - 8 - sp * 78;
    const sl = 6 + (s % 3) * 4;
    ctx.strokeStyle = isDomain
      ? `rgba(220, 48, 32, ${(env * 0.86).toFixed(3)})`
      : `rgba(255, ${168 + (s % 3) * 32}, 78, ${(env * 0.92 * chillDim).toFixed(3)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + sl * 0.45, sy + sl);
    ctx.stroke();
  }
  ctx.restore();
}

/** 严拓二境「弃盾焚营」焦土浓烟与飞火攻城氛围（边角浓烟翻卷 + 拉长飞火炭屑，战罢自动清零！） */
export function drawYantuoSiegeEmberAtmosphere(ctx, viewW, viewH, { time = 0, intensity = 1 } = {}) {
  const a = Math.max(0, Math.min(1, intensity));
  if (a <= 0.03) return;
  ctx.save();
  ctx.globalAlpha = a;
  const vig = ctx.createRadialGradient(viewW * 0.5, viewH * 0.52, viewW * 0.28, viewW * 0.5, viewH * 0.52, viewW * 0.72);
  vig.addColorStop(0, 'rgba(42, 16, 8, 0)');
  vig.addColorStop(0.70, 'rgba(58, 22, 10, 0.16)');
  vig.addColorStop(1, 'rgba(22, 10, 8, 0.44)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, viewW, viewH);

  // 底部与两侧飘散的 4 缕淡焦墨战烟
  for (let k = 0; k < 4; k++) {
    const sx = ((time * (36 + k * 12) + k * 340) % (viewW + 420)) - 210;
    const sy = viewH - 36 - (k % 2) * 58 + Math.sin(time * 1.4 + k) * 14;
    const sg = ctx.createRadialGradient(sx, sy, 14, sx, sy, 220);
    sg.addColorStop(0, 'rgba(24, 14, 11, 0.22)');
    sg.addColorStop(0.55, 'rgba(84, 28, 14, 0.10)');
    sg.addColorStop(1, 'rgba(24, 14, 11, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.ellipse(sx, sy, 220, 68, -0.08, 0, Math.PI * 2); ctx.fill();
  }

  // 36 道拉长飞溅的赤金火星拖尾与黑灰炭片
  ctx.lineCap = 'round';
  for (let i = 0; i < 36; i++) {
    const ph = (time * (0.32 + (i % 5) * 0.09) + i * 0.13) % 1;
    const x = viewW - (((i * 187.3 + time * (68 + (i % 4) * 28)) % (viewW + 100)) - 50);
    const y = viewH + 24 - ph * (viewH + 72);
    const env = Math.sin(ph * Math.PI);
    if (i % 4 === 0) {
      ctx.fillStyle = `rgba(24, 15, 12, ${(env * 0.66).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(x, y, 4.2, 1.8, -0.5 + time * 1.4 + i, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const len = 10 + (i % 3) * 7;
      ctx.strokeStyle = `rgba(255, ${132 + (i % 4) * 30}, 44, ${(env * 0.86).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len * 0.72, y + len);
      ctx.stroke();
    }
  }
  ctx.restore();
}
