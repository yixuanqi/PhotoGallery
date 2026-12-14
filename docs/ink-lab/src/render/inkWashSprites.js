// 路线一精绘版 · 离线多层水墨笔刷烘焙管线（饱满写意林木 + 斧劈皴石 + 四层水深巨型月牙碧泉湖 + 青绿竹海）
// 重点升级：
// 1) 废除树根实心深褐梯形“底座”，改为自然渐细老干融地 + 柔墨苔影；
// 2) 胡杨/垂柳/红柳/苍松全面增厚树冠体量与明暗受光层次（3 层湿染云底 + 260–340 笔国画点叶与 55 条飘逸柳丝）；
// 3) 巨型 2048×1120 月牙碧泉湖：明澈浅滩透沙 -> 碧玉中水与阳光焦散 -> 水下断坎暗影 -> 墨青靛蓝深潭！

import {
  evalAbyssMoatWaterSD,
  evalCorridorStreamWaterSD,
  evalCypressValleyWaterSD,
  evalKapokStreamWaterSD,
  evalMotherHubWaterSD,
  evalReedBendWaterSD,
  evalShrinePondWaterSD,
} from '../terrain/surfaceTruth.js';

function makeRng(seed) {
  let s = (Math.floor(seed * 1000) >>> 0) || 1337;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
function smooth01(a, b, x) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
function hash2W(ix, iy) {
  const s = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
function valueNoise2W(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2W(ix, iy);
  const b = hash2W(ix + 1, iy);
  const c = hash2W(ix, iy + 1);
  const d = hash2W(ix + 1, iy + 1);
  return (a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uy;
}
function fbmWater2(x, y) {
  return valueNoise2W(x, y) * 0.56
    + valueNoise2W(x * 2.07 + 13.4, y * 2.07 - 7.1) * 0.29
    + valueNoise2W(x * 4.18 - 5.2, y * 4.18 + 19.3) * 0.15;
}

/** 枯笔飞白变宽主干/枝干（多股毛笔鬃丝并行，带左侧受光暖边与右侧浓墨暗面） */
export function strokeDryBrushBranch(ctx, x0, y0, cx, cy, x1, y1, w0, w1, rng, {
  inkRgb = '38, 28, 20',
  warmRgb = '104, 76, 50',
  bristles = 6,
  alpha = 0.90,
} = {}) {
  const steps = 16;
  ctx.save();
  ctx.lineCap = 'round';
  for (let b = 0; b < bristles; b++) {
    const uOff = (b / Math.max(1, bristles - 1) - 0.5);
    const isLightSide = uOff < -0.12;
    const isCore = Math.abs(uOff) < 0.24;
    const bAlpha = alpha * (isCore ? 0.66 : (0.30 + rng() * 0.24));
    ctx.strokeStyle = isLightSide
      ? `rgba(${warmRgb}, ${(bAlpha * 0.92).toFixed(3)})`
      : `rgba(${inkRgb}, ${bAlpha.toFixed(3)})`;
    let px = x0;
    let py = y0;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const mt = 1 - t;
      const w = w0 * mt + w1 * t;
      const nx = mt * mt * x0 + 2 * mt * t * cx + t * t * x1 + uOff * w * 0.56 + (rng() - 0.5) * 1.1;
      const ny = mt * mt * y0 + 2 * mt * t * cy + t * t * y1 + (rng() - 0.5) * 1.1;
      if (!isCore && rng() < 0.12) {
        px = nx; py = ny;
        continue;
      }
      ctx.lineWidth = Math.max(0.75, w * (isCore ? 0.56 : 0.32));
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(nx, ny);
      ctx.stroke();
      px = nx;
      py = ny;
    }
  }
  ctx.restore();
}

/** 湿画法泼墨晕染团（零硬边！） */
export function paintWetWashBlob(ctx, x, y, rx, ry, rgb, alpha, rng) {
  const rMax = Math.max(rx, ry, 4);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((rng() - 0.5) * 0.5);
  ctx.scale(rx / rMax, ry / rMax);
  // 渐变圆心严格位于本地坐标系 (0, 0)，彻底根治二次平移导致的透明消失 Bug！
  const g = ctx.createRadialGradient(0, 0, rMax * 0.08, 0, 0, rMax);
  g.addColorStop(0, `rgba(${rgb}, ${alpha.toFixed(3)})`);
  g.addColorStop(0.56, `rgba(${rgb}, ${(alpha * 0.52).toFixed(3)})`);
  g.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rMax, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 国画「混点 / 攒三聚五」不规则点叶笔触 */
function paintFoliageDab(ctx, x, y, len, thick, angle, rgb, alpha, rng) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
  ctx.beginPath();
  const l1 = len * (0.76 + rng() * 0.46);
  const t1 = thick * (0.72 + rng() * 0.50);
  ctx.moveTo(-l1 * 0.55, 0);
  ctx.quadraticCurveTo(-l1 * 0.08, -t1, l1 * 0.58, (rng() - 0.5) * t1 * 0.45);
  ctx.quadraticCurveTo(l1 * 0.06, t1 * 0.92, -l1 * 0.55, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** 自然柔墨入地根基（彻底废除生硬深褐梯形杯托！仅以柔焦树荫 + 贴土微根 + 苔草自然衔接大地） */
function paintNaturalRootBase(ctx, ax, ay, baseW, rng, moss = true) {
  // 大尺度柔焦冠影投地
  paintWetWashBlob(ctx, ax + 18, ay + 6, baseW * 5.6, baseW * 1.55, '30, 24, 18', 0.22, rng);
  paintWetWashBlob(ctx, ax - 4, ay + 3, baseW * 2.4, baseW * 0.85, '42, 34, 24', 0.22, rng);
  // 顺树干自然微撇入土的 2 缕柔和老根（极低对比，与树干无缝融合）
  strokeDryBrushBranch(ctx, ax - baseW * 0.22, ay - 14, ax - baseW * 0.55, ay - 3, ax - baseW * 1.15, ay + 4, baseW * 0.52, 1.2, rng, { bristles: 3, alpha: 0.62 });
  strokeDryBrushBranch(ctx, ax + baseW * 0.22, ay - 12, ax + baseW * 0.55, ay - 2, ax + baseW * 1.05, ay + 4, baseW * 0.46, 1.1, rng, { bristles: 3, alpha: 0.58 });
  if (moss) {
    for (let k = 0; k < 7; k++) {
      paintFoliageDab(
        ctx,
        ax + (rng() - 0.5) * baseW * 3.4,
        ay + 2 + (rng() - 0.5) * 5,
        6 + rng() * 6, 2.0 + rng() * 1.4, (rng() - 0.5) * 0.7,
        k % 2 === 0 ? '54, 96, 62' : '84, 124, 72', 0.44, rng,
      );
    }
  }
}

/** 1. 四种饱满苍劲的国画胡杨（高冠古树 / 卧风曲干 / 双干并枝 / 枯荣老干） */
function bakeHuyangTreeSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 310;
  const H = 285;
  const ax = 155;
  const ay = 248;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(409 + variant * 157);

  paintNaturalRootBase(ctx, ax, ay, variant === 0 ? 12 : 10.5, rng, true);

  const branches = [];
  let clusters = [];
  let palettes = [
    ['72, 44, 22', 0.64, 34],   // 冠底深墨赭（立体体量压暗！）
    ['156, 96, 30', 0.74, 52],  // 苍赭秋金中调
    ['214, 156, 44', 0.80, 58], // 饱满明秋金
    ['244, 206, 92', 0.78, 36], // 左上迎光藤黄亮叶
  ];

  if (variant === 0) {
    // 变体 0：参天古胡杨（浑厚宽冠，云团层次饱满）
    strokeDryBrushBranch(ctx, ax, ay + 2, ax - 12, ay - 66, ax + 6, ay - 134, 13.5, 5.2, rng);
    branches.push(
      [ax - 8, ay - 72, ax - 48, ay - 94, ax - 84, ay - 118, 6.4, 2.0],
      [ax + 2, ay - 86, ax + 46, ay - 104, ax + 82, ay - 126, 6.0, 1.8],
      [ax + 6, ay - 128, ax - 24, ay - 162, ax - 42, ay - 184, 5.0, 1.6],
      [ax + 6, ay - 130, ax + 32, ay - 156, ax + 50, ay - 174, 4.6, 1.5],
      [ax - 4, ay - 110, ax + 4, ay - 144, ax + 4, ay - 172, 4.2, 1.4],
    );
    clusters = [
      { x: ax - 76, y: ay - 124, rx: 56, ry: 32 },
      { x: ax + 74, y: ay - 130, rx: 56, ry: 30 },
      { x: ax - 34, y: ay - 176, rx: 64, ry: 36 },
      { x: ax + 38, y: ay - 170, rx: 58, ry: 34 },
      { x: ax,      y: ay - 152, rx: 66, ry: 36 },
    ];
  } else if (variant === 1) {
    // 变体 1：大漠卧风老胡杨（粗壮曲干横斜探向水面，冠叶厚密如丹霞云）
    strokeDryBrushBranch(ctx, ax - 6, ay + 2, ax + 24, ay - 48, ax + 68, ay - 96, 12.8, 4.8, rng);
    branches.push(
      [ax + 18, ay - 48, ax - 22, ay - 78, ax - 54, ay - 108, 6.2, 1.8],
      [ax + 48, ay - 78, ax + 88, ay - 94, ax + 114, ay - 112, 5.4, 1.6],
      [ax + 66, ay - 94, ax + 56, ay - 134, ax + 40, ay - 158, 4.8, 1.5],
      [ax + 34, ay - 68, ax + 12, ay - 108, ax - 2, ay - 136, 4.4, 1.4],
    );
    clusters = [
      { x: ax - 52, y: ay - 112, rx: 52, ry: 30 },
      { x: ax + 102, y: ay - 114, rx: 58, ry: 32 },
      { x: ax + 42, y: ay - 156, rx: 64, ry: 36 },
      { x: ax + 6,  y: ay - 134, rx: 56, ry: 30 },
    ];
    palettes = [
      ['82, 38, 20', 0.62, 34],
      ['178, 86, 30', 0.74, 52], // 枫赭暖红秋叶
      ['224, 148, 44', 0.80, 56],
      ['248, 204, 92', 0.76, 32],
    ];
  } else if (variant === 2) {
    // 变体 2：双干交柯古胡杨（一高一低相映成趣，冠幅舒展宽厚）
    strokeDryBrushBranch(ctx, ax - 8, ay + 2, ax - 30, ay - 56, ax - 44, ay - 122, 10.8, 4.2, rng);
    strokeDryBrushBranch(ctx, ax + 8, ay + 2, ax + 26, ay - 48, ax + 50, ay - 104, 9.5, 3.6, rng);
    branches.push(
      [ax - 42, ay - 112, ax - 78, ay - 132, ax - 94, ay - 150, 4.8, 1.5],
      [ax - 36, ay - 118, ax - 8, ay - 148, ax + 4, ay - 168, 4.6, 1.4],
      [ax + 46, ay - 96, ax + 82, ay - 112, ax + 98, ay - 128, 4.4, 1.4],
      [ax + 44, ay - 100, ax + 26, ay - 132, ax + 20, ay - 150, 4.0, 1.3],
    );
    clusters = [
      { x: ax - 84, y: ay - 148, rx: 54, ry: 30 },
      { x: ax - 8,  y: ay - 164, rx: 62, ry: 34 },
      { x: ax + 86, y: ay - 128, rx: 54, ry: 30 },
      { x: ax + 28, y: ay - 146, rx: 52, ry: 28 },
    ];
  } else {
    // 变体 3：枯荣白皮老胡杨（左半苍白枯骨倔强虬曲 + 右半厚密秋金丹叶）
    const dryOpts = { inkRgb: '68, 58, 48', warmRgb: '166, 152, 132', bristles: 6, alpha: 0.88 };
    strokeDryBrushBranch(ctx, ax, ay + 2, ax - 18, ay - 58, ax + 12, ay - 120, 12.2, 4.6, rng, dryOpts);
    const dryB = [
      [ax - 12, ay - 66, ax - 54, ay - 90, ax - 86, ay - 132, 5.4, 1.3],
      [ax - 52, ay - 94, ax - 42, ay - 126, ax - 58, ay - 152, 3.2, 0.9],
      [ax - 36, ay - 82, ax - 76, ay - 96, ax - 98, ay - 106, 2.8, 0.8],
    ];
    for (const b of dryB) strokeDryBrushBranch(ctx, b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], rng, dryOpts);
    branches.push(
      [ax + 10, ay - 116, ax + 50, ay - 132, ax + 80, ay - 146, 5.0, 1.6],
      [ax + 12, ay - 118, ax + 4, ay - 156, ax + 20, ay - 178, 4.4, 1.4],
    );
    clusters = [
      { x: ax + 72, y: ay - 144, rx: 56, ry: 30 },
      { x: ax + 24, y: ay - 174, rx: 54, ry: 30 },
      { x: ax + 46, y: ay - 156, rx: 48, ry: 26 },
    ];
    palettes = [
      ['98, 38, 22', 0.62, 30],
      ['184, 82, 30', 0.74, 46],
      ['228, 146, 44', 0.80, 50],
      ['246, 200, 88', 0.74, 28],
    ];
  }

  for (const b of branches) {
    strokeDryBrushBranch(ctx, b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], rng);
  }

  // 先铺三层通透湿画云底（赋予树冠真实体积感，不再透空像零散碎点！）
  for (let c = 0; c < clusters.length; c++) {
    const cl = clusters[c];
    paintWetWashBlob(ctx, cl.x + 6, cl.y + 10, cl.rx * 1.06, cl.ry * 0.96, '104, 62, 24', 0.42, rng);
    paintWetWashBlob(ctx, cl.x, cl.y, cl.rx * 1.02, cl.ry * 0.94, '196, 134, 40', 0.48, rng);
    paintWetWashBlob(ctx, cl.x - 10, cl.y - 8, cl.rx * 0.76, cl.ry * 0.72, '240, 194, 78', 0.42, rng);
  }

  // 逐层叠刷 260–340 笔国画混点叶簇（暗底 -> 中调 -> 受光高光）
  for (let p = 0; p < palettes.length; p++) {
    const [rgb, alpha, perCluster] = palettes[p];
    const xBias = p === 0 ? 6 : (p === 3 ? -8 : 0);
    const yBias = p === 0 ? 10 : (p === 3 ? -10 : 0);
    for (let c = 0; c < clusters.length; c++) {
      const cl = clusters[c];
      const cnt = Math.round(perCluster * (cl.rx / 56));
      for (let k = 0; k < cnt; k++) {
        const ang = rng() * Math.PI * 2;
        const rad = Math.pow(rng(), 0.58);
        paintFoliageDab(
          ctx,
          cl.x + xBias + Math.cos(ang) * cl.rx * rad,
          cl.y + yBias + Math.sin(ang) * cl.ry * rad,
          8 + rng() * 9.5,
          3.0 + rng() * 3.2,
          (rng() - 0.5) * 1.6,
          rgb,
          alpha * (0.68 + rng() * 0.32),
          rng,
        );
      }
    }
  }

  // 枝冠缝隙微露几笔老干穿枝，保持国画灵动骨力
  for (let i = 0; i < Math.min(2, branches.length); i++) {
    const b = branches[i];
    strokeDryBrushBranch(ctx, b[0], b[1], b[2], b[3], (b[2] + b[4]) * 0.5, (b[3] + b[5]) * 0.5, b[6] * 0.65, b[7] * 0.9, rng, { bristles: 3, alpha: 0.52 });
  }

  return { canvas, w: W, h: H, ax, ay };
}

/** 2. 烟雨碧泉垂柳（2 种变体：饱满如烟似雾的青绿柳冠 + 55 条飘拂柳丝，彻底告别图 1 光秃 Y 枯枝！） */
function bakeWillowSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 300;
  const H = 270;
  const ax = 150;
  const ay = 232;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(1129 + variant * 193);

  paintNaturalRootBase(ctx, ax, ay, 11.5, rng, true);

  const dir = variant === 0 ? 1 : -1;
  const topX = ax + dir * 22;
  const topY = ay - 122;
  const bark = { inkRgb: '44, 38, 30', warmRgb: '92, 78, 56', bristles: 6, alpha: 0.88 };
  strokeDryBrushBranch(ctx, ax, ay + 2, ax - dir * 12, ay - 62, topX, topY, 12.2, 5.0, rng, bark);
  strokeDryBrushBranch(ctx, ax - dir * 2, ay - 70, ax - dir * 38, ay - 102, ax - dir * 68, ay - 122, 5.8, 1.8, rng, bark);
  strokeDryBrushBranch(ctx, topX, topY + 6, topX + dir * 42, topY - 18, topX + dir * 74, topY - 8, 5.4, 1.6, rng, bark);
  strokeDryBrushBranch(ctx, topX - dir * 6, topY + 4, topX - dir * 18, topY - 28, topX - dir * 22, topY - 46, 4.6, 1.5, rng, bark);

  // 1. 饱满湿画柳烟云底（深石绿背光底 + 翠绿中调 + 鹅黄嫩绿迎光顶，先立住丰盈冠形！）
  const puffs = [
    { x: ax - dir * 64,   y: ay - 128, rx: 56, ry: 34 },
    { x: topX - dir * 18, y: topY - 34, rx: 68, ry: 40 },
    { x: topX + dir * 44, y: topY - 14, rx: 66, ry: 36 },
    { x: topX + dir * 8,  y: topY - 6,  rx: 72, ry: 38 },
  ];
  for (const pf of puffs) {
    paintWetWashBlob(ctx, pf.x + 8, pf.y + 10, pf.rx * 1.05, pf.ry * 1.02, '34, 78, 56', 0.44, rng);
    paintWetWashBlob(ctx, pf.x, pf.y, pf.rx * 0.98, pf.ry * 0.94, '72, 134, 84', 0.50, rng);
    paintWetWashBlob(ctx, pf.x - 10, pf.y - 10, pf.rx * 0.72, pf.ry * 0.68, '142, 188, 114', 0.44, rng);
  }

  // 2. 上冠密簇细柳叶点染
  const crownPals = [
    ['32, 74, 52', 0.66, 26],
    ['66, 128, 78', 0.74, 38],
    ['132, 180, 106', 0.72, 28],
  ];
  for (let p = 0; p < crownPals.length; p++) {
    const [rgb, al, per] = crownPals[p];
    for (const pf of puffs) {
      for (let k = 0; k < per; k++) {
        const a = rng() * Math.PI * 2;
        const r = Math.pow(rng(), 0.58);
        paintFoliageDab(
          ctx,
          pf.x + Math.cos(a) * pf.rx * r,
          pf.y + Math.sin(a) * pf.ry * r,
          7 + rng() * 6, 1.9 + rng() * 1.2,
          Math.PI * 0.48 + (rng() - 0.5) * 0.75,
          rgb, al * (0.7 + rng() * 0.3), rng,
        );
      }
    }
  }

  // 3. 56 条飘逸垂拂柳丝（如青绿丝绦帘幕垂落水面，每条缀满 8–11 片细嫩柳叶！）
  ctx.lineCap = 'round';
  for (let s = 0; s < 56; s++) {
    const pf = puffs[s % puffs.length];
    const sx = pf.x + (rng() - 0.5) * pf.rx * 1.85;
    const sy = pf.y + (rng() - 0.35) * pf.ry * 1.0;
    const drop = 54 + rng() * 72;
    const swayX = dir * (10 + rng() * 20);
    const isBack = s % 3 === 0;
    ctx.strokeStyle = isBack
      ? 'rgba(38, 86, 58, 0.50)'
      : (s % 3 === 1 ? 'rgba(72, 136, 82, 0.62)' : 'rgba(134, 184, 108, 0.56)');
    ctx.lineWidth = isBack ? 1.0 : (1.2 + rng() * 0.7);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(sx + swayX * 0.35, sy + drop * 0.55, sx + swayX, sy + drop);
    ctx.stroke();

    const leaves = 8 + Math.floor(rng() * 4);
    for (let l = 1; l <= leaves; l++) {
      const t = l / (leaves + 0.4);
      const lx = sx + swayX * (t * t * 0.75 + t * 0.25) + (rng() - 0.5) * 3.5;
      const ly = sy + drop * t;
      paintFoliageDab(
        ctx, lx, ly, 7.2 + rng() * 4.2, 1.65 + rng() * 0.8,
        Math.PI * 0.46 + dir * 0.14 + (rng() - 0.5) * 0.45,
        isBack ? '42, 92, 62' : (l % 2 === 0 ? '68, 132, 82' : '136, 186, 110'),
        isBack ? 0.56 : 0.76, rng,
      );
    }
  }
  return { canvas, w: W, h: H, ax, ay };
}

/** 3. 沙洲红柳 / 苍翠灌丛（浓郁饱满的中低层水墨花灌，告别淡灰模糊团） */
function bakeTamariskShrubSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 170;
  const H = 128;
  const ax = 85;
  const ay = 102;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(1539 + variant * 199);

  const isRosy = variant === 0;
  paintWetWashBlob(ctx, ax + 6, ay + 4, 52, 15, '28, 24, 18', 0.26, rng);

  for (let b = 0; b < 7; b++) {
    const u = (b / 6 - 0.5) * 2;
    strokeDryBrushBranch(
      ctx,
      ax + u * 8, ay + 1,
      ax + u * 28, ay - 22 - rng() * 14,
      ax + u * 48, ay - 38 - rng() * 20,
      3.0, 0.8, rng, { bristles: 3, alpha: 0.78 },
    );
  }

  // 饱和厚润的湿画底色
  paintWetWashBlob(ctx, ax + 4, ay - 22, 54, 26, isRosy ? '68, 92, 58' : '32, 76, 52', 0.44, rng);
  paintWetWashBlob(ctx, ax - 4, ay - 32, 48, 24, isRosy ? '186, 98, 94' : '64, 126, 78', 0.40, rng);

  const dabs = isRosy
    ? [['46, 76, 48', 0.74, 44], ['86, 126, 74', 0.76, 42], ['188, 86, 84', 0.80, 48], ['236, 158, 148', 0.76, 28]]
    : [['24, 62, 44', 0.76, 48], ['52, 112, 72', 0.80, 52], ['108, 166, 98', 0.76, 36]];
  for (const [rgb, al, cnt] of dabs) {
    for (let k = 0; k < cnt; k++) {
      const a = rng() * Math.PI * 2;
      const r = Math.pow(rng(), 0.56);
      paintFoliageDab(
        ctx,
        ax + Math.cos(a) * 50 * r,
        ay - 30 + Math.sin(a) * 25 * r,
        6.5 + rng() * 5.5, 2.3 + rng() * 2.0, (rng() - 0.5) * 1.6,
        rgb, al * (0.7 + rng() * 0.3), rng,
      );
    }
  }
  return { canvas, w: W, h: H, ax, ay };
}

/** 4. 大漠与孤台苍松（3 种变体：挺拔古松 / 卧风斜松 / 丹霞虬枝迎客松） */
function bakeDesertPineSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 290;
  const H = 270;
  const ax = 145;
  const ay = 234;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(2119 + variant * 151);

  paintNaturalRootBase(ctx, ax, ay, 12, rng, variant !== 2);

  const dir = variant === 1 ? -1 : 1;
  if (variant === 2) {
    // 变体 2：丹霞孤台虬枝迎客松（遒劲曲干 + 一枝大幅横探出云，极具国画孤台苍茫气象！）
    strokeDryBrushBranch(ctx, ax - 4, ay + 2, ax - 26, ay - 56, ax + 18, ay - 132, 13.5, 4.6, rng, {
      inkRgb: '36, 26, 20', warmRgb: '98, 70, 48',
    });
    strokeDryBrushBranch(ctx, ax - 6, ay - 78, ax + 48, ay - 88, ax + 92, ay - 96, 6.2, 1.8, rng, {
      inkRgb: '36, 26, 20', warmRgb: '98, 70, 48',
    });
  } else {
    strokeDryBrushBranch(ctx, ax, ay + 2, ax - dir * 20, ay - 68, ax + dir * 14, ay - 148, 13.0, 4.8, rng, {
      inkRgb: '34, 28, 24', warmRgb: '84, 62, 44',
    });
  }
  const pads = variant === 0
    ? [
        { x: ax - 62, y: ay - 96,  rx: 52, ry: 20 },
        { x: ax + 60, y: ay - 118, rx: 54, ry: 22 },
        { x: ax - 20, y: ay - 152, rx: 58, ry: 24 },
        { x: ax + 26, y: ay - 170, rx: 48, ry: 20 },
      ]
    : variant === 1
      ? [
          { x: ax + 64, y: ay - 102, rx: 54, ry: 21 },
          { x: ax - 54, y: ay - 126, rx: 56, ry: 22 },
          { x: ax + 8,  y: ay - 162, rx: 64, ry: 25 },
        ]
      : [
          { x: ax + 82, y: ay - 98,  rx: 56, ry: 20 },
          { x: ax - 54, y: ay - 114, rx: 48, ry: 19 },
          { x: ax + 14, y: ay - 142, rx: 62, ry: 24 },
          { x: ax - 18, y: ay - 160, rx: 44, ry: 18 },
        ];
  for (const pd of pads) {
    strokeDryBrushBranch(ctx, ax, pd.y + 20, (ax + pd.x) * 0.5, pd.y + 7, pd.x, pd.y + 3, 5.0, 1.8, rng);
    paintWetWashBlob(ctx, pd.x + 4, pd.y + 5, pd.rx * 1.05, pd.ry * 1.12, '18, 42, 36', 0.52, rng);
    paintWetWashBlob(ctx, pd.x, pd.y - 2, pd.rx * 0.90, pd.ry * 0.90, '42, 86, 66', 0.54, rng);
    paintWetWashBlob(ctx, pd.x - 8, pd.y - 6, pd.rx * 0.62, pd.ry * 0.60, '88, 138, 96', 0.40, rng);
    for (let k = 0; k < 42; k++) {
      const fx = pd.x + (rng() - 0.5) * pd.rx * 1.75;
      const fy = pd.y + (rng() - 0.5) * pd.ry * 1.15;
      for (let n = -2; n <= 2; n++) {
        const na = -Math.PI * 0.5 + n * 0.32 + (rng() - 0.5) * 0.2;
        const nl = 8 + rng() * 6;
        ctx.strokeStyle = k % 3 === 0 ? 'rgba(20, 44, 38, 0.78)' : (k % 3 === 1 ? 'rgba(52, 98, 72, 0.72)' : 'rgba(96, 146, 102, 0.62)');
        ctx.lineWidth = 1.15;
        ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + Math.cos(na) * nl, fy + Math.sin(na) * nl); ctx.stroke();
      }
    }
  }
  return { canvas, w: W, h: H, ax, ay };
}

/** 5. 斧劈皴水墨怪石（4 种变体：丹霞奇岩 / 青苔卧石 / 峭拔招风岩 / 丹霞厚层风蚀卧岩） */
function bakeCunfaRockSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 190;
  const H = 155;
  const ax = 95;
  const ay = 130;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(811 + variant * 131);

  const isDanxia = variant === 0 || variant === 2 || variant === 3;
  const isMossy = variant === 1;

  // 西北受光→东南柔墨长影 + 脚底碎岩/荒草咬合，消除孤立圆影漂浮感
  paintWetWashBlob(ctx, ax + 14, ay + 5, variant === 3 ? 66 : 56, 15, '26, 20, 14', 0.22, rng);
  paintWetWashBlob(ctx, ax + 3, ay + 3, variant === 3 ? 48 : 40, 11, '24, 18, 12', 0.20, rng);

  const peakH = variant === 2 ? 78 : (variant === 1 ? 46 : (variant === 3 ? 50 : 64));
  const halfW = variant === 3 ? 56 : (variant === 1 ? 46 : 42);
  const pts = [
    [ax - halfW, ay + 4],
    [ax - halfW * 0.88, ay - peakH * 0.45],
    [ax - halfW * 0.36, ay - peakH * 0.92],
    [ax + halfW * 0.08, ay - peakH],
    [ax + halfW * 0.52, ay - peakH * 0.62],
    [ax + halfW * 0.92, ay - peakH * 0.22],
    [ax + halfW * 0.85, ay + 6],
  ];

  const g = ctx.createLinearGradient(ax - halfW, ay - peakH, ax + halfW, ay);
  if (isDanxia) {
    g.addColorStop(0, 'rgba(186, 128, 84, 0.92)');
    g.addColorStop(0.55, 'rgba(138, 88, 56, 0.90)');
    g.addColorStop(1, 'rgba(68, 44, 30, 0.92)');
  } else {
    g.addColorStop(0, 'rgba(134, 148, 140, 0.90)');
    g.addColorStop(0.55, 'rgba(84, 102, 96, 0.90)');
    g.addColorStop(1, 'rgba(42, 54, 50, 0.92)');
  }
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.clip();
  for (let k = 0; k < 22; k++) {
    const sx = ax - halfW * 0.2 + rng() * halfW * 1.1;
    const sy = ay - peakH * (0.1 + rng() * 0.85);
    const len = 14 + rng() * 26;
    ctx.strokeStyle = isDanxia
      ? `rgba(42, 24, 16, ${(0.16 + rng() * 0.28).toFixed(3)})`
      : `rgba(22, 30, 28, ${(0.18 + rng() * 0.28).toFixed(3)})`;
    ctx.lineWidth = 2.0 + rng() * 4.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + len * 0.38, sy + len * 0.82);
    ctx.stroke();
  }
  paintWetWashBlob(ctx, ax - halfW * 0.35, ay - peakH * 0.65, 26, 20, isDanxia ? '238, 198, 146' : '198, 216, 208', 0.32, rng);
  if (isMossy) {
    for (let m = 0; m < 18; m++) {
      paintFoliageDab(
        ctx,
        ax - halfW * 0.55 + rng() * halfW * 0.95,
        ay - peakH * (0.45 + rng() * 0.45),
        5 + rng() * 5, 2.2 + rng() * 2, (rng() - 0.5) * 1.2,
        m % 2 === 0 ? '48, 108, 72' : '82, 142, 92', 0.58, rng,
      );
    }
  }
  ctx.restore();

  for (let i = 0; i < pts.length - 1; i++) {
    if (i === 5) continue;
    strokeDryBrushBranch(
      ctx,
      pts[i][0], pts[i][1],
      (pts[i][0] + pts[i + 1][0]) * 0.5 + (rng() - 0.5) * 3,
      (pts[i][1] + pts[i + 1][1]) * 0.5 + (rng() - 0.5) * 3,
      pts[i + 1][0], pts[i + 1][1],
      1.7, 0.9, rng, { bristles: 3, alpha: 0.44 },
    );
  }
  strokeDryBrushBranch(ctx, pts[3][0], pts[3][1], ax - 2, ay - peakH * 0.45, ax + 6, ay + 2, 1.8, 0.8, rng, { bristles: 3, alpha: 0.40 });
  // 岩脚碎石与野草接地咬合
  for (let k = 0; k < 5; k++) {
    const px = ax + (rng() - 0.5) * halfW * 1.65;
    const py = ay + 5 + (rng() - 0.4) * 5;
    ctx.fillStyle = isDanxia ? 'rgba(116, 78, 52, 0.58)' : 'rgba(66, 80, 74, 0.56)';
    ctx.beginPath(); ctx.ellipse(px, py, 4.2 + rng() * 4.2, 2.0 + rng() * 1.4, (rng() - 0.5) * 0.5, 0, Math.PI * 2); ctx.fill();
  }
  for (let k = 0; k < 7; k++) {
    paintFoliageDab(ctx, ax + (rng() - 0.5) * halfW * 1.6, ay + 5 + (rng() - 0.5) * 4, 5 + rng() * 4, 1.9, (rng() - 0.5) * 0.9,
      isMossy ? '52, 114, 72' : '108, 96, 56', 0.48, rng);
  }

  return { canvas, w: W, h: H, ax, ay };
}

/** 6. 巨型大漠月牙碧泉湖底图（2160×1240 · 零硬裁剪连续距离场水彩过渡：干沙 -> 湿沙洇润带 -> 透底浅滩 -> 翡翠中水 -> 东西靛蓝深潭 + 柔缘莲洲！） */
function bakeGrandOasisLakeSprite() {
  if (typeof document === 'undefined') return null;
  const W = 2160;
  const H = 1240;
  const cx = 1080;
  const cy = 485;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(20281);

  // 第 1 步：半分辨率 (1080×620) 连续有向距离场水彩基色（彻底废弃硬 ctx.clip，实现宣纸湿画法零硬边渐变！）
  const sw = W >> 1;
  const sh = H >> 1;
  const scratch = document.createElement('canvas');
  scratch.width = sw;
  scratch.height = sh;
  const sctx = scratch.getContext('2d');
  const img = sctx.createImageData(sw, sh);
  const data = img.data;

  const ix = cx + 20;
  const iy = cy + 175;
  const westPoolX = cx - 355;
  const westPoolY = cy + 125;
  const eastPoolX = cx + 365;
  const eastPoolY = cy + 120;

  for (let py = 0; py < sh; py++) {
    const y = py * 2 + 1;
    const rowOff = py * sw;
    for (let px = 0; px < sw; px++) {
      const x = px * 2 + 1;
      const lx0 = (x - cx) / 915;
      const bend = (1 - Math.min(1, lx0 * lx0)) * 138;
      const ly0 = (y - (cy + 25 + bend)) / 405;
      const rRaw = Math.hypot(lx0, ly0);
      if (rRaw > 1.24) continue;

      // 多频自然水彩岸线微起伏（打破几何椭圆感，形成真实沙湾与浅岬）
      const ang = Math.atan2(ly0, lx0);
      const n1 = fbmWater2(x * 0.0046 + 3.1, y * 0.0046 - 2.4) - 0.5;
      const n2 = fbmWater2(x * 0.0155 - 8.2, y * 0.0155 + 4.7) - 0.5;
      const harm = Math.sin(ang * 3 + 0.6) * 0.032 + Math.cos(ang * 5 - 0.4) * 0.016;
      const lu = rRaw + harm + n1 * 0.095 + n2 * 0.036;

      // 湖心莲洲同样纳入有机水彩距离场（自然沙洲柔边过渡，告别椭圆贴片！）
      const islDx = (x - ix) / 212;
      const islDy = (y - iy) / 112;
      const islRaw = Math.hypot(islDx, islDy);
      const islAng = Math.atan2(islDy, islDx);
      const islWob = Math.sin(islAng * 3 - 0.7) * 0.045 + n1 * 0.13 + n2 * 0.05;
      const isletU = islRaw + islWob;

      if (lu > 1.18) continue;

      // 1) 岸外湿沙洇润晕带（干沙 -> 湿润暖褐青苔沙 -> 涉水边缘，alpha 丝滑淡出至 0）
      const outerWet = smooth01(1.17, 0.99, lu);
      // 2) 真正水体覆盖度（从 lu=1.02 极清透水膜平滑过渡至 lu=0.84 饱满浅水）
      const shoreWater = smooth01(1.03, 0.85, lu);
      const isletCut = smooth01(0.95, 1.17, isletU);
      const waterCover = shoreWater * isletCut;

      // 水深标量：0 = 极浅透沙边，0.35 = 翡翠浅滩，0.68 = 孔雀青中水，1.0 = 东西靛青深潭
      const shoreDepth = smooth01(1.00, 0.42, lu);
      const isletDepth = smooth01(0.96, 1.48, isletU);
      const dWest = Math.hypot((x - westPoolX) / 360, (y - westPoolY) / 210);
      const dEast = Math.hypot((x - eastPoolX) / 365, (y - eastPoolY) / 210);
      const springDeep = Math.max(smooth01(1.15, 0.18, dWest), smooth01(1.15, 0.18, dEast));
      const depth = clamp01(shoreDepth * isletDepth * 0.78 + springDeep * 0.46 * shoreWater * isletCut + n2 * 0.06);

      // 湿沙基色（融入大漠绿洲草坡与暖沙盆地）
      const mossMix = clamp01(0.5 + n1 * 1.4 + n2 * 0.6);
      let r = 136 + (102 - 136) * mossMix;
      let g = 132 + (122 - 132) * mossMix;
      let b = 96 + (86 - 96) * mossMix;
      let a = outerWet * 0.46;

      // 叠加五层水彩水体色彩（随水深连续无断层过渡！）
      if (waterCover > 0.002) {
        let wr, wg, wb;
        if (depth < 0.28) {
          const t = depth / 0.28;
          // 极浅透沙水膜 -> 浅青碧玉
          wr = 166 + (96 - 166) * t;
          wg = 188 + (166 - 188) * t;
          wb = 148 + (146 - 148) * t;
        } else if (depth < 0.62) {
          const t = (depth - 0.28) / 0.34;
          // 翡翠浅滩 -> 孔雀石青中水
          wr = 96 + (26 - 96) * t;
          wg = 166 + (108 - 166) * t;
          wb = 146 + (114 - 146) * t;
        } else {
          const t = (depth - 0.62) / 0.38;
          // 孔雀青 -> 深邃墨靛深潭（泉眼微泛一缕矿青光）
          wr = 26 + (8 - 26) * t;
          wg = 108 + (42 - 108) * t;
          wb = 114 + (58 - 114) * t;
        }
        // 水底微弱沙纹与水彩肌理
        const tex = n2 * 16;
        wr += tex * (1 - depth * 0.65);
        wg += tex * 0.85 * (1 - depth * 0.55);
        wb += tex * 0.60 * (1 - depth * 0.55);

        // 东西泉眼中心一缕幽微碧光
        const eyeGlow = Math.max(smooth01(0.42, 0.0, dWest), smooth01(0.42, 0.0, dEast)) * 0.20;
        wr += (46 - wr) * eyeGlow;
        wg += (138 - wg) * eyeGlow;
        wb += (144 - wb) * eyeGlow;

        // 浅边极清透、深处饱满沉静
        const wa = clamp01(waterCover * (0.58 + depth * 0.40));
        // Porter-Duff source-over 混合到湿沙层之上
        const outA = wa + a * (1 - wa);
        if (outA > 1e-4) {
          r = (wr * wa + r * a * (1 - wa)) / outA;
          g = (wg * wa + g * a * (1 - wa)) / outA;
          b = (wb * wa + b * a * (1 - wa)) / outA;
          a = outA;
        }
      }

      // 3) 湖心莲洲陆面（由湿沙环柔化过渡至青苔暖沙洲顶）
      if (isletU < 1.08) {
        const islWet = smooth01(1.08, 0.94, isletU);
        const islDry = smooth01(0.98, 0.72, isletU);
        const islMoss = clamp01(0.42 + (fbmWater2(x * 0.011 + 2.3, y * 0.011 - 1.9) - 0.42) * 1.8);
        const ir = (140 + (182 - 140) * islDry) * (1 - islMoss * 0.36) + 104 * (islMoss * 0.36);
        const ig = (134 + (170 - 134) * islDry) * (1 - islMoss * 0.24) + 148 * (islMoss * 0.24);
        const ib = (98 + (128 - 98) * islDry) * (1 - islMoss * 0.28) + 96 * (islMoss * 0.28);
        const ia = clamp01(islWet * (0.48 + islDry * 0.50));
        const outA = ia + a * (1 - ia);
        if (outA > 1e-4) {
          r = (ir * ia + r * a * (1 - ia)) / outA;
          g = (ig * ia + g * a * (1 - ia)) / outA;
          b = (ib * ia + b * a * (1 - ia)) / outA;
          a = outA;
        }
      }

      if (a > 0.002) {
        const off = (rowOff + px) * 4;
        data[off] = Math.max(0, Math.min(255, Math.round(r)));
        data[off + 1] = Math.max(0, Math.min(255, Math.round(g)));
        data[off + 2] = Math.max(0, Math.min(255, Math.round(b)));
        data[off + 3] = Math.max(0, Math.min(255, Math.round(a * 255)));
      }
    }
  }
  sctx.putImageData(img, 0, 0);

  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(scratch, 0, 0, sw, sh, 0, 0, W, H);

  // 第 2 步：1:1 手绘细腻浅滩卵石、林冠柔影、宣纸水波与水墨荷叶（全无硬边框！）
  for (let k = 0; k < 150; k++) {
    const a = rng() * Math.PI * 2;
    const rad = 0.78 + rng() * 0.24;
    const cosA = Math.cos(a);
    const bend = (1 - Math.min(1, cosA * cosA)) * 138;
    const sx = cx + cosA * 915 * rad;
    const sy = cy + 25 + bend + Math.sin(a) * 405 * rad;
    const isOuterWet = rad > 0.94;
    paintWetWashBlob(
      ctx, sx, sy, 4 + rng() * 6.5, 2.5 + rng() * 3.5,
      isOuterWet ? '118, 110, 82' : (k % 2 === 0 ? '88, 118, 92' : '156, 174, 134'),
      isOuterWet ? 0.26 : 0.30, rng,
    );
  }
  // 湖心莲洲周边浅滩细卵石
  for (let k = 0; k < 36; k++) {
    const a = rng() * Math.PI * 2;
    const rad = 0.94 + rng() * 0.22;
    const sx = ix + Math.cos(a) * 212 * rad;
    const sy = iy + Math.sin(a) * 112 * rad;
    paintWetWashBlob(ctx, sx, sy, 4 + rng() * 5, 2.2 + rng() * 2.8, k % 2 === 0 ? '96, 120, 88' : '152, 162, 124', 0.28, rng);
  }

  // 岸林秋金胡杨与垂柳映入湖边浅水的柔彩倒影
  paintWetWashBlob(ctx, cx - 560, cy + 75, 165, 68, '196, 146, 54', 0.16, rng);
  paintWetWashBlob(ctx, cx + 550, cy + 70, 170, 70, '188, 140, 50', 0.15, rng);
  paintWetWashBlob(ctx, cx - 340, cy + 275, 150, 56, '44, 112, 78', 0.17, rng);
  paintWetWashBlob(ctx, cx + 360, cy + 270, 155, 58, '44, 108, 76', 0.17, rng);

  // 柔和宣纸细水波纹（仅落在湖面内部）
  for (let k = 0; k < 96; k++) {
    const a = rng() * Math.PI * 2;
    const rad = 0.20 + Math.sqrt(rng()) * 0.68;
    const cosA = Math.cos(a);
    const bend = (1 - Math.min(1, cosA * cosA)) * 138;
    const wx = cx + cosA * 900 * rad;
    const wy = cy + 25 + bend + Math.sin(a) * 390 * rad;
    if (Math.hypot((wx - ix) / 235, (wy - iy) / 132) < 1.0) continue;
    const wLen = 22 + rng() * 64;
    const isLight = k % 3 === 0;
    ctx.strokeStyle = isLight
      ? `rgba(228, 252, 246, ${(0.08 + rng() * 0.11).toFixed(3)})`
      : `rgba(8, 44, 54, ${(0.09 + rng() * 0.11).toFixed(3)})`;
    ctx.lineWidth = 0.95 + rng() * 1.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(wx - wLen * 0.5, wy);
    ctx.quadraticCurveTo(wx, wy + (rng() - 0.5) * 3.5, wx + wLen * 0.5, wy);
    ctx.stroke();
  }

  // 沿水岸随机点染极柔湿苔点与细水草簇，彻底打散水陆边界
  for (let i = 0; i < 64; i++) {
    const t = (i / 64) * Math.PI * 2 + (rng() - 0.5) * 0.08;
    const cosT = Math.cos(t);
    const bend = (1 - Math.min(1, cosT * cosT)) * 138;
    const wob = 1.0 + Math.sin(t * 3 + 0.6) * 0.032 + (rng() - 0.5) * 0.06;
    const px = cx + cosT * 925 * wob;
    const py = cy + 25 + bend + Math.sin(t) * 412 * wob;
    if (rng() < 0.72) {
      paintWetWashBlob(ctx, px, py, 14 + rng() * 18, 5 + rng() * 6, '58, 102, 72', 0.18, rng);
    }
  }

  // 6 片水墨泼彩荷叶池（位置与采莲交互点严格对齐）
  const lotusClusters = [
    [cx - 560, cy + 160], [cx - 515, cy + 185], [cx - 600, cy + 138], [cx - 485, cy + 145],
    [cx + 555, cy + 150], [cx + 602, cy + 174], [cx + 518, cy + 186], [cx + 625, cy + 132],
    [cx - 295, cy + 295], [cx - 252, cy + 318], [cx - 335, cy + 278],
    [cx + 305, cy + 292], [cx + 348, cy + 314], [cx + 265, cy + 312],
    [cx - 220, cy + 40],  [cx + 235, cy + 38],
  ];
  for (const [px, py] of lotusClusters) {
    const pr = 17 + rng() * 11;
    paintWetWashBlob(ctx, px, py + 3, pr * 1.22, pr * 0.62, '14, 40, 34', 0.34, rng);
    paintWetWashBlob(ctx, px, py, pr, pr * 0.54, '42, 104, 72', 0.76, rng);
    paintWetWashBlob(ctx, px - pr * 0.22, py - 1.5, pr * 0.58, pr * 0.30, '98, 158, 98', 0.48, rng);
  }

  return { canvas, w: W, h: H, ax: cx, ay: cy };
}

/** 7. 五种截然不同的国画写意墨竹丛（重墨主竹 / 临溪斜倚竹 / 远景淡青雾竹 / 高竿老竹 / 矮丛嫩竹与春笋） */
function bakeBambooGroveSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 210;
  const H = 250;
  const ax = 105;
  const ay = 220;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(3109 + variant * 179);

  // 柔和林下青苔地面湿晕（零硬圆影）
  paintWetWashBlob(ctx, ax + 6, ay + 4, 46, 13, '24, 44, 34', 0.24, rng);
  paintWetWashBlob(ctx, ax - 4, ay + 2, 32, 10, '56, 104, 72', 0.20, rng);

  // 配色：宋元青绿墨竹（石绿、花青、淡墨分层，前后景深自然拉开）
  const isMisty = variant === 2;
  const isShort = variant === 4;
  const isLeaning = variant === 1;
  const culmCount = isShort ? 4 : (variant === 3 ? 6 : 5);

  const drawBambooLeaf = (lx, ly, len, wid, ang, rgb, al) => {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(ang);
    ctx.fillStyle = `rgba(${rgb}, ${al.toFixed(3)})`;
    // 国画撇叶：起笔顿、中腹微饱、收锋如燕尾针尖
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.28, -wid, len, 0.4);
    ctx.quadraticCurveTo(len * 0.32, wid * 0.85, 0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  // 先绘后景淡墨陪衬竹叶云气（制造竹林层叠深邃感）
  paintWetWashBlob(ctx, ax + (isLeaning ? 22 : 0), ay - (isShort ? 62 : 128), isShort ? 44 : 58, isShort ? 32 : 52, isMisty ? '96, 146, 134' : '48, 96, 72', isMisty ? 0.16 : 0.14, rng);

  // 逐竿绘制竹节分明、带受光竹青与细枝的毛笔竹竿
  const leafAnchors = [];
  for (let c = 0; c < culmCount; c++) {
    const u = culmCount > 1 ? (c / (culmCount - 1) - 0.5) : 0;
    const isBack = c % 2 === 0;
    const bx = ax + u * (isShort ? 34 : 46) + (rng() - 0.5) * 8;
    const by = ay + (rng() - 0.5) * 6;
    const h = (isShort ? 88 : (variant === 3 ? 174 : 148)) * (0.76 + rng() * 0.30);
    const leanDir = isLeaning ? (36 + rng() * 28) : (u * 26 + (rng() - 0.5) * 18);
    const segs = isShort ? 4 : 6;
    const baseThick = (isShort ? 3.2 : (variant === 3 ? 5.6 : 4.6)) * (isBack ? 0.82 : 1.04);

    let px = bx;
    let py = by;
    const culmRgb = isMisty
      ? (isBack ? '104, 148, 136' : '74, 122, 108')
      : (isBack ? '58, 104, 82' : '32, 74, 54');
    const hiRgb = isMisty ? '178, 212, 198' : '138, 186, 136';
    const nodeRgb = isMisty ? '56, 88, 78' : '22, 42, 32';

    for (let s = 1; s <= segs; s++) {
      const t = s / segs;
      const nx = bx + leanDir * (t * t * 0.9 + t * 0.15) + Math.sin(t * 2.5 + c) * 2.2;
      const ny = by - h * t;
      const w = baseThick * (1 - t * 0.52);

      // 竹竿主体（一节一笔，微微收腰蓄墨）
      ctx.strokeStyle = `rgba(${culmRgb}, ${(isMisty ? 0.64 : (isBack ? 0.74 : 0.92)).toFixed(3)})`;
      ctx.lineWidth = w;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(nx, ny);
      ctx.stroke();

      // 左侧迎光一缕石绿高光筋
      if (!isBack && w > 2.2) {
        ctx.strokeStyle = `rgba(${hiRgb}, 0.42)`;
        ctx.lineWidth = Math.max(0.8, w * 0.28);
        ctx.beginPath();
        ctx.moveTo(px - w * 0.22, py);
        ctx.lineTo(nx - w * 0.22, ny);
        ctx.stroke();
      }

      // 浓墨「乙字 / 凹月」竹节（中锋点顿）
      if (s < segs) {
        const angSeg = Math.atan2(ny - py, nx - px);
        const perpX = -Math.sin(angSeg);
        const perpY = Math.cos(angSeg);
        const nw = w * 0.72 + 1.0;
        ctx.strokeStyle = `rgba(${nodeRgb}, ${(isMisty ? 0.56 : 0.85).toFixed(3)})`;
        ctx.lineWidth = 1.45;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(nx - perpX * nw, ny - perpY * nw + 0.6);
        ctx.quadraticCurveTo(nx, ny - 0.8, nx + perpX * nw, ny + perpY * nw + 0.6);
        ctx.stroke();
      }

      // 中上部竹节生出细劲小竹枝，并登记为「个字 / 介字」竹叶生长点
      if (s >= 2) {
        const side = ((s + c) % 2 === 0 ? 1 : -1);
        const twigLen = (14 + rng() * 18) * (1 - t * 0.22);
        const tx = nx + side * twigLen;
        const ty = ny - twigLen * (0.42 + rng() * 0.35);
        ctx.strokeStyle = `rgba(${nodeRgb}, ${(isMisty ? 0.42 : 0.65).toFixed(3)})`;
        ctx.lineWidth = 0.95;
        ctx.beginPath();
        ctx.moveTo(nx, ny);
        ctx.quadraticCurveTo((nx + tx) * 0.5, ny - twigLen * 0.15, tx, ty);
        ctx.stroke();
        leafAnchors.push({ x: tx, y: ty, side, isBack, depth: t });
        if (s === segs) leafAnchors.push({ x: nx, y: ny, side: -side, isBack, depth: 1.0 });
      }
      px = nx;
      py = ny;
    }
  }

  // 按国画「个字 / 介字 / 分字」撇叶法叠画浓淡两层竹叶
  const leafColsBack = isMisty ? ['108, 156, 144', '142, 184, 168'] : ['62, 114, 86', '92, 144, 102'];
  const leafColsFront = isMisty ? ['68, 118, 106', '96, 152, 134'] : ['26, 62, 46', '42, 92, 64', '88, 148, 96'];
  for (let i = 0; i < leafAnchors.length; i++) {
    const a = leafAnchors[i];
    const fanCount = a.isBack ? 3 : (4 + (i % 2));
    const baseDir = a.side > 0 ? 0.38 : (Math.PI - 0.38);
    for (let k = 0; k < fanCount; k++) {
      const spread = (k / Math.max(1, fanCount - 1) - 0.5) * 1.45;
      const ang = baseDir + spread + (rng() - 0.5) * 0.24;
      const len = (17 + rng() * 14) * (isShort ? 0.85 : 1.0);
      const wid = 2.1 + rng() * 1.4;
      const pal = a.isBack ? leafColsBack : leafColsFront;
      const col = pal[Math.floor(rng() * pal.length)];
      const al = (isMisty ? 0.48 : (a.isBack ? 0.58 : 0.84)) * (0.78 + rng() * 0.22);
      drawBambooLeaf(a.x + (rng() - 0.5) * 4, a.y + (rng() - 0.5) * 4, len, wid, ang, col, al);
    }
  }

  // 矮丛变体加 2–3 枚墨赭春笋与青苔点缀，丰富林脚细节
  if (isShort) {
    for (let s = 0; s < 3; s++) {
      const sx = ax + (s - 1) * 18 + (rng() - 0.5) * 6;
      const sy = ay + 2;
      const sh = 16 + rng() * 10;
      ctx.fillStyle = 'rgba(116, 94, 62, 0.84)';
      ctx.beginPath();
      ctx.moveTo(sx - 4.5, sy);
      ctx.quadraticCurveTo(sx - 2, sy - sh * 0.65, sx + 1, sy - sh);
      ctx.quadraticCurveTo(sx + 3.5, sy - sh * 0.55, sx + 4.5, sy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(44, 34, 24, 0.55)'; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.moveTo(sx - 3, sy - sh * 0.32); ctx.lineTo(sx + 3, sy - sh * 0.48); ctx.stroke();
    }
  }

  return { canvas, w: W, h: H, ax, ay };
}

/** 8. 国画飞檐水榭 / 湖心莲亭离线图元（variant 0: 青绿竹海听琴水榭含七弦古琴案；variant 1: 绿洲湖心莲亭） */
function bakeInkPavilionSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 250;
  const H = 220;
  const ax = 125;
  const ay = 186;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(4211 + variant * 211);
  const isBamboo = variant === 0;

  // 1. 亭底临水湿墨投影 + 青石台基（斧劈皴质感，彻底告别黑边扁椭圆）
  paintWetWashBlob(ctx, ax + 8, ay + 8, 86, 26, '18, 28, 26', 0.32, rng);
  paintWetWashBlob(ctx, ax, ay + 3, 74, 22, isBamboo ? '76, 96, 88' : '116, 108, 88', 0.88, rng);
  // 石台台阶与青石块面
  const baseG = ctx.createLinearGradient(ax - 68, ay - 8, ax + 68, ay + 14);
  baseG.addColorStop(0, isBamboo ? 'rgba(134, 150, 140, 0.94)' : 'rgba(164, 148, 122, 0.94)');
  baseG.addColorStop(0.6, isBamboo ? 'rgba(92, 108, 100, 0.94)' : 'rgba(122, 106, 86, 0.94)');
  baseG.addColorStop(1, isBamboo ? 'rgba(54, 68, 64, 0.95)' : 'rgba(76, 64, 52, 0.95)');
  ctx.fillStyle = baseG;
  ctx.beginPath();
  ctx.moveTo(ax - 66, ay + 4);
  ctx.lineTo(ax - 60, ay - 10);
  ctx.lineTo(ax + 60, ay - 10);
  ctx.lineTo(ax + 66, ay + 4);
  ctx.quadraticCurveTo(ax, ay + 18, ax - 66, ay + 4);
  ctx.closePath();
  ctx.fill();
  // 石基斧劈皴线与点苔
  for (let k = 0; k < 10; k++) {
    const sx = ax - 54 + k * 11 + (rng() - 0.5) * 4;
    ctx.strokeStyle = 'rgba(28, 36, 32, 0.36)'; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(sx, ay - 8); ctx.lineTo(sx + 2, ay + 8); ctx.stroke();
  }
  for (let m = 0; m < 12; m++) {
    paintFoliageDab(ctx, ax + (rng() - 0.5) * 116, ay + 4 + (rng() - 0.5) * 10, 5 + rng() * 4, 1.8, (rng() - 0.5), '56, 108, 76', 0.48, rng);
  }
  strokeDryBrushBranch(ctx, ax - 62, ay - 10, ax, ay - 12, ax + 62, ay - 10, 2.0, 1.8, rng, { bristles: 3, alpha: 0.58 });

  // 2. 四根古木亭柱 + 后侧曲尺美人靠木栏（干笔木纹，非扁平黑框矩形）
  const pillarCol = isBamboo ? { inkRgb: '48, 32, 24', warmRgb: '96, 62, 42' } : { inkRgb: '58, 36, 24', warmRgb: '118, 72, 44' };
  // 后排两柱略细淡，营造前后透视进深
  strokeDryBrushBranch(ctx, ax - 34, ay - 12, ax - 34, ay - 52, ax - 33, ay - 92, 5.2, 4.6, rng, { ...pillarCol, alpha: 0.68 });
  strokeDryBrushBranch(ctx, ax + 34, ay - 12, ax + 34, ay - 52, ax + 33, ay - 92, 5.2, 4.6, rng, { ...pillarCol, alpha: 0.68 });
  // 后侧雕花木栏
  strokeDryBrushBranch(ctx, ax - 34, ay - 30, ax, ay - 32, ax + 34, ay - 30, 2.4, 2.4, rng, { ...pillarCol, alpha: 0.65 });
  strokeDryBrushBranch(ctx, ax - 34, ay - 18, ax, ay - 19, ax + 34, ay - 18, 2.0, 2.0, rng, { ...pillarCol, alpha: 0.55 });

  // 前排主柱 + 檐下雀替横梁
  strokeDryBrushBranch(ctx, ax - 48, ay - 2, ax - 48, ay - 46, ax - 46, ay - 94, 7.2, 6.0, rng, { ...pillarCol, alpha: 0.92 });
  strokeDryBrushBranch(ctx, ax + 48, ay - 2, ax + 48, ay - 46, ax + 46, ay - 94, 7.2, 6.0, rng, { ...pillarCol, alpha: 0.92 });
  strokeDryBrushBranch(ctx, ax - 54, ay - 88, ax, ay - 90, ax + 54, ay - 88, 4.8, 4.8, rng, { ...pillarCol, alpha: 0.85 });

  // 亭内半卷水墨竹帘（轻柔垂挂于梁下）
  ctx.fillStyle = 'rgba(196, 178, 134, 0.34)';
  ctx.fillRect(ax - 42, ay - 86, 84, 14);
  for (let b = -38; b <= 38; b += 6) {
    ctx.strokeStyle = 'rgba(72, 56, 38, 0.32)'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(ax + b, ay - 86); ctx.lineTo(ax + b, ay - 72); ctx.stroke();
  }

  // 3. 亭内器物：青绿竹海为「七弦古琴石案」，月牙绿洲为「温茶石几」
  if (isBamboo) {
    // 雕石琴案
    ctx.fillStyle = 'rgba(82, 96, 88, 0.92)';
    ctx.fillRect(ax - 22, ay - 24, 44, 16);
    strokeDryBrushBranch(ctx, ax - 24, ay - 24, ax, ay - 25, ax + 24, ay - 24, 2.4, 2.4, rng, { bristles: 2, alpha: 0.72 });
    // 焦尾七弦古琴
    ctx.fillStyle = 'rgba(42, 24, 16, 0.95)';
    ctx.beginPath(); ctx.roundRect(ax - 26, ay - 30, 52, 6.5, 2.5); ctx.fill();
    ctx.strokeStyle = 'rgba(244, 224, 174, 0.85)'; ctx.lineWidth = 0.85;
    ctx.beginPath(); ctx.moveTo(ax - 22, ay - 27.5); ctx.lineTo(ax + 22, ay - 27.5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ax - 22, ay - 25.8); ctx.lineTo(ax + 22, ay - 25.8); ctx.stroke();
  } else {
    // 绿洲茶几与青瓷茶壶
    ctx.fillStyle = 'rgba(98, 86, 72, 0.88)';
    ctx.beginPath(); ctx.ellipse(ax, ay - 14, 18, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5ca496';
    ctx.beginPath(); ctx.arc(ax - 4, ay - 18, 4.2, 0, Math.PI * 2); ctx.fill();
  }

  // 4. 宋式重檐攒尖青黛飞檐屋顶（下檐 + 颈窗 + 上檐 + 宝顶 + 瓦垄干笔！）
  const roofDark = isBamboo ? '26, 48, 48' : '42, 46, 44';
  const roofMid = isBamboo ? '46, 84, 80' : '68, 74, 68';
  const roofLite = isBamboo ? '118, 178, 162' : '158, 152, 132';

  const drawEaveTier = (yBase, halfSpan, rise, topSpan) => {
    const rg = ctx.createLinearGradient(ax - halfSpan, yBase - rise, ax + halfSpan, yBase + 6);
    rg.addColorStop(0, `rgba(${roofMid}, 0.94)`);
    rg.addColorStop(0.55, `rgba(${roofDark}, 0.96)`);
    rg.addColorStop(1, 'rgba(18, 26, 26, 0.96)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(ax - halfSpan - 10, yBase - 4); // 左翘角飞檐
    ctx.quadraticCurveTo(ax - halfSpan * 0.48, yBase - rise * 0.45, ax - topSpan, yBase - rise);
    ctx.lineTo(ax + topSpan, yBase - rise);
    ctx.quadraticCurveTo(ax + halfSpan * 0.48, yBase - rise * 0.45, ax + halfSpan + 10, yBase - 4); // 右翘角飞檐
    ctx.quadraticCurveTo(ax + halfSpan * 0.5, yBase + 6, ax, yBase + 4);
    ctx.quadraticCurveTo(ax - halfSpan * 0.5, yBase + 6, ax - halfSpan - 10, yBase - 4);
    ctx.closePath();
    ctx.fill();

    // 放射状手绘瓦垄笔触
    for (let r = -6; r <= 6; r++) {
      const u = r / 6;
      const xTop = ax + u * topSpan;
      const xBot = ax + u * (halfSpan - 2);
      ctx.strokeStyle = r % 2 === 0 ? `rgba(${roofLite}, 0.24)` : 'rgba(12, 18, 18, 0.36)';
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(xTop, yBase - rise + 2);
      ctx.quadraticCurveTo((xTop + xBot) * 0.5, yBase - rise * 0.35, xBot, yBase + 2);
      ctx.stroke();
    }
    // 飞檐迎光石青亮脊 + 断续焦墨檐骨
    strokeDryBrushBranch(ctx, ax - halfSpan - 9, yBase - 4, ax - halfSpan * 0.45, yBase - rise * 0.48, ax - topSpan, yBase - rise, 2.4, 1.4, rng, { inkRgb: roofLite, warmRgb: '218, 236, 224', bristles: 2, alpha: 0.58 });
    strokeDryBrushBranch(ctx, ax - halfSpan - 8, yBase - 2, ax, yBase + 6, ax + halfSpan + 8, yBase - 2, 2.2, 2.2, rng, { inkRgb: '18, 22, 20', warmRgb: roofDark, bristles: 3, alpha: 0.72 });
  };

  // 下层宽檐 -> 束腰暗颈 -> 上层攒尖顶 -> 葫芦铜宝顶
  drawEaveTier(ay - 90, 74, 34, 30);
  ctx.fillStyle = 'rgba(34, 28, 22, 0.88)';
  ctx.fillRect(ax - 28, ay - 130, 56, 10);
  drawEaveTier(ay - 126, 48, 36, 4);

  // 亭尖古铜宝顶
  ctx.fillStyle = isBamboo ? '#c8a65a' : '#d2a854';
  ctx.beginPath(); ctx.arc(ax, ay - 165, 3.6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(38, 28, 18, 0.75)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(ax, ay - 168); ctx.lineTo(ax, ay - 176); ctx.stroke();

  return { canvas, w: W, h: H, ax, ay };
}

/** 9. 水墨朱栏木拱桥离线双层图元（base 桥面+水影+后栏 / frontRail 前侧朱漆曲栏） */
function bakeInkArchBridgeSprites() {
  if (typeof document === 'undefined') return null;
  const W = 260;
  const H = 140;
  const ax = 130;
  const ay = 78;
  const rng = makeRng(5321);

  const archOffset = (dx) => -(1 - Math.min(1, (dx / 104) * (dx / 104))) * 16;

  // --- A. 桥身底层（水面湿影 + 青石桥墩 + 枯笔老木桥板 + 后侧褪色朱栏） ---
  const baseCanvas = document.createElement('canvas');
  baseCanvas.width = W;
  baseCanvas.height = H;
  const bctx = baseCanvas.getContext('2d');

  // 桥下水中湿墨倒影
  paintWetWashBlob(bctx, ax, ay + 24, 112, 30, '16, 42, 40', 0.34, rng);
  paintWetWashBlob(bctx, ax, ay + 14, 96, 18, '24, 32, 28', 0.24, rng);

  // 两端青石桥台
  for (const side of [-1, 1]) {
    paintWetWashBlob(bctx, ax + side * 98, ay + 4, 24, 18, '88, 98, 90', 0.82, rng);
    strokeDryBrushBranch(bctx, ax + side * 86, ay - 14, ax + side * 102, ay + 2, ax + side * 112, ay + 16, 3.2, 2.0, rng, { bristles: 3, alpha: 0.65 });
  }

  // 拱形老木桥面（暖褐宣纸渐变，零黑描边硬框！）
  const deckG = bctx.createLinearGradient(ax - 100, ay - 28, ax + 100, ay + 26);
  deckG.addColorStop(0, 'rgba(126, 96, 66, 0.94)');
  deckG.addColorStop(0.5, 'rgba(166, 130, 92, 0.96)');
  deckG.addColorStop(1, 'rgba(116, 86, 58, 0.94)');
  bctx.fillStyle = deckG;
  bctx.beginPath();
  bctx.moveTo(ax - 104, ay - 16);
  bctx.quadraticCurveTo(ax, ay - 46, ax + 104, ay - 16);
  bctx.lineTo(ax + 104, ay + 26);
  bctx.quadraticCurveTo(ax, ay - 4, ax - 104, ay + 26);
  bctx.closePath();
  bctx.fill();

  // 干笔手绘错缝老木桥板与木纹
  for (let dx = -92; dx <= 92; dx += 13) {
    const ao = archOffset(dx);
    bctx.strokeStyle = `rgba(48, 32, 20, ${(0.34 + rng() * 0.24).toFixed(3)})`;
    bctx.lineWidth = 1.1 + rng() * 0.7;
    bctx.beginPath();
    bctx.moveTo(ax + dx, ay - 15 + ao);
    bctx.lineTo(ax + dx + (rng() - 0.5) * 1.6, ay + 24 + ao);
    bctx.stroke();
  }
  // 桥腹侧厚木拱梁
  strokeDryBrushBranch(bctx, ax - 104, ay + 26, ax, ay - 4, ax + 104, ay + 26, 4.6, 4.6, rng, { inkRgb: '52, 34, 22', warmRgb: '92, 62, 38', bristles: 4, alpha: 0.88 });

  // 后侧褪色朱漆曲栏与望柱
  const railStyle = { inkRgb: '122, 38, 28', warmRgb: '164, 64, 46', bristles: 3, alpha: 0.82 };
  strokeDryBrushBranch(bctx, ax - 98, ay - 30, ax, ay - 62, ax + 98, ay - 30, 3.6, 3.6, rng, railStyle);
  strokeDryBrushBranch(bctx, ax - 96, ay - 22, ax, ay - 52, ax + 96, ay - 22, 2.0, 2.0, rng, { ...railStyle, alpha: 0.62 });
  for (const dx of [-96, -48, 0, 48, 96]) {
    const ao = archOffset(dx);
    strokeDryBrushBranch(bctx, ax + dx, ay - 15 + ao, ax + dx, ay - 26 + ao, ax + dx, ay - 36 + ao, 4.6, 4.0, rng, railStyle);
    bctx.fillStyle = 'rgba(214, 178, 118, 0.85)';
    bctx.beginPath(); bctx.arc(ax + dx, ay - 37 + ao, 2.6, 0, Math.PI * 2); bctx.fill();
  }

  // --- B. 前侧朱漆曲栏前景层（独立 Y 排序，主角踏桥时精准遮挡小腿！） ---
  const frontCanvas = document.createElement('canvas');
  frontCanvas.width = W;
  frontCanvas.height = H;
  const fctx = frontCanvas.getContext('2d');
  const frontRailStyle = { inkRgb: '132, 42, 30', warmRgb: '176, 68, 48', bristles: 4, alpha: 0.92 };
  strokeDryBrushBranch(fctx, ax - 98, ay - 14, ax, ay - 46, ax + 98, ay - 14, 4.2, 4.2, rng, frontRailStyle);
  strokeDryBrushBranch(fctx, ax - 96, ay - 4, ax, ay - 34, ax + 96, ay - 4, 2.2, 2.2, rng, { ...frontRailStyle, alpha: 0.68 });
  for (const dx of [-96, -48, 0, 48, 96]) {
    const ao = archOffset(dx);
    strokeDryBrushBranch(fctx, ax + dx, ay + 4 + ao, ax + dx, ay - 8 + ao, ax + dx, ay - 20 + ao, 5.2, 4.4, rng, frontRailStyle);
    fctx.fillStyle = 'rgba(226, 188, 124, 0.90)';
    fctx.beginPath(); fctx.arc(ax + dx, ay - 21 + ao, 2.9, 0, Math.PI * 2); fctx.fill();
  }

  return {
    base: { canvas: baseCanvas, w: W, h: H, ax, ay },
    frontRail: { canvas: frontCanvas, w: W, h: H, ax, ay },
  };
}

/** 10. 宋元青绿竹海「上瀑碧潭 + 九曲清溪 + 下碧潭汇水 + 砾石伏流消隐」连续距离场水墨底图（零硬边、零下游截断！） */
function bakeBambooStreamSprite() {
  if (typeof document === 'undefined') return null;
  const W = 1080;
  const H = 1760;
  const cx = 540;
  const cy = 760;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(6151);

  // 九曲清溪全段控制点：上瀑碧潭 -> 曲折竹林清溪 -> 拱桥 -> 下碧潭汇水 -> 浅滩砾石伏流自然消隐
  const ctrl = [
    [cx,       cy - 670],
    [cx - 95,  cy - 420],
    [cx - 135, cy - 220],
    [cx,       cy - 70],
    [cx + 145, cy + 150],
    [cx + 185, cy + 370],
    [cx + 95,  cy + 545],
    [cx + 22,  cy + 685],
    [cx - 32,  cy + 808],
    [cx - 68,  cy + 895],
  ];

  const spine = [];
  for (let k = 0; k < ctrl.length - 1; k++) {
    const p0 = k === 0 ? ctrl[0] : [(ctrl[k - 1][0] + ctrl[k][0]) * 0.5, (ctrl[k - 1][1] + ctrl[k][1]) * 0.5];
    const p1 = ctrl[k];
    const p2 = k === ctrl.length - 2 ? ctrl[k + 1] : [(ctrl[k][0] + ctrl[k + 1][0]) * 0.5, (ctrl[k][1] + ctrl[k + 1][1]) * 0.5];
    const sub = 10;
    for (let s = 0; s < sub; s++) {
      const t = s / sub;
      const mt = 1 - t;
      const x = mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0];
      const y = mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1];
      const u = (k + t) / (ctrl.length - 1);
      // 自然宽窄收放：上潭宽 -> 桥下微收 -> 中游舒展 -> 下碧潭汇水 -> 尾流渐窄入砾石消隐！
      let halfW = 44 + Math.sin(u * Math.PI * 5.5 + 0.4) * 12 + Math.cos(u * Math.PI * 10.0) * 5;
      if (u < 0.12) halfW += (1 - u / 0.12) * 26;
      if (u > 0.78) {
        const tailU = clamp01((u - 0.78) / 0.22);
        halfW *= Math.max(0.24, 1 - tailU * 0.76);
      }
      spine.push({ x, y, halfW, u });
    }
  }
  spine.push({ x: ctrl[ctrl.length - 1][0], y: ctrl[ctrl.length - 1][1], halfW: 12, u: 1 });

  // 预计算段向量供距离场高速扫描
  const segs = [];
  for (let i = 0; i < spine.length - 1; i++) {
    const a = spine[i];
    const b = spine[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy || 1;
    segs.push({
      ax: a.x, ay: a.y, dx, dy, invL2: 1 / l2,
      wA: a.halfW, wB: b.halfW, uA: a.u, uB: b.u,
      minX: Math.min(a.x, b.x) - 110, maxX: Math.max(a.x, b.x) + 110,
      minY: Math.min(a.y, b.y) - 110, maxY: Math.max(a.y, b.y) + 110,
    });
  }

  const upPoolX = cx;
  const upPoolY = cy - 670;
  const dnPoolX = cx + 22;
  const dnPoolY = cy + 685;

  // 第 1 步：半分辨率 (540×880) 连续有向距离场（彻底消除硬边裁剪与下游平切截断！）
  const sw = W >> 1;
  const sh = H >> 1;
  const scratch = document.createElement('canvas');
  scratch.width = sw;
  scratch.height = sh;
  const sctx = scratch.getContext('2d');
  const img = sctx.createImageData(sw, sh);
  const data = img.data;

  for (let py = 0; py < sh; py++) {
    const y = py * 2 + 1;
    const rowOff = py * sw;
    // 预筛当前扫描行附近的有效溪段，极大加速离线烘焙
    const activeSegs = [];
    for (let s = 0; s < segs.length; s++) {
      const sg = segs[s];
      if (y >= sg.minY && y <= sg.maxY) activeSegs.push(sg);
    }

    for (let px = 0; px < sw; px++) {
      const x = px * 2 + 1;
      let dNorm = 2.0;
      let bestU = 0.5;

      // 1) 上瀑翡翠碧潭距离场
      const uPoolD = Math.hypot((x - upPoolX) / 146, (y - upPoolY) / 78);
      if (uPoolD < dNorm) { dNorm = uPoolD; bestU = 0.04; }

      // 2) 下游「翠影汇潭」自然承水深潭距离场（消除下方河道突然断掉！）
      const dPoolD = Math.hypot((x - dnPoolX) / 158, (y - dnPoolY) / 88);
      if (dPoolD < dNorm) { dNorm = dPoolD; bestU = 0.78; }

      // 3) 九曲清溪主体与尾流距离场
      for (let s = 0; s < activeSegs.length; s++) {
        const sg = activeSegs[s];
        if (x < sg.minX || x > sg.maxX) continue;
        const t = clamp01(((x - sg.ax) * sg.dx + (y - sg.ay) * sg.dy) * sg.invL2);
        const dist = Math.hypot(x - (sg.ax + sg.dx * t), y - (sg.ay + sg.dy * t));
        const halfW = sg.wA + (sg.wB - sg.wA) * t;
        const dn = dist / Math.max(10, halfW);
        if (dn < dNorm) {
          dNorm = dn;
          bestU = sg.uA + (sg.uB - sg.uA) * t;
        }
      }

      if (dNorm > 1.56) continue;

      // 多频自然溪岸水彩微扰动（石岸凹凸、苔藓漫延）
      const n1 = fbmWater2(x * 0.0085 + 5.2, y * 0.0085 - 3.7) - 0.5;
      const n2 = fbmWater2(x * 0.026 - 4.1, y * 0.026 + 9.4) - 0.5;
      const dOrg = dNorm + n1 * 0.24 + n2 * 0.09;
      if (dOrg > 1.48) continue;

      // 尾流伏流消隐因子：在 y > dnPoolY + 62 后渐次变浅、清透并自然融隐入湿润砾石林地！
      const tailFade = y > dnPoolY + 55
        ? smooth01(dnPoolY + 235, dnPoolY + 55, y)
        : 1.0;
      if (tailFade <= 0.004) continue;

      // 1) 湿润青苔卵石岸带（dOrg ∈ [0.96, 1.46] -> 平滑融入青绿林地，零生硬边线！）
      const bankWet = smooth01(1.46, 0.98, dOrg) * (0.45 + 0.55 * tailFade);
      const mossK = clamp01(0.5 + n1 * 1.4);
      let r = 64 + (92 - 64) * mossK;
      let g = 108 + (130 - 108) * mossK;
      let b = 86 + (102 - 86) * mossK;
      let a = bankWet * 0.34;

      // 2) 清溪与上下双潭水体（从浅透边 -> 矿石翡翠 -> 墨青深泓连续过渡）
      const waterCover = smooth01(1.04, 0.78, dOrg) * tailFade;
      if (waterCover > 0.002) {
        const poolBoost = Math.max(smooth01(0.92, 0.20, uPoolD), smooth01(0.95, 0.22, dPoolD)) * 0.32;
        const depth = clamp01((smooth01(0.98, 0.24, dOrg) * 0.80 + poolBoost + n2 * 0.08) * (0.45 + 0.55 * tailFade));

        let wr, wg, wb;
        if (depth < 0.32) {
          const t = depth / 0.32;
          wr = 128 + (66 - 128) * t;
          wg = 176 + (152 - 176) * t;
          wb = 152 + (142 - 152) * t;
        } else if (depth < 0.68) {
          const t = (depth - 0.32) / 0.36;
          wr = 66 + (22 - 66) * t;
          wg = 152 + (98 - 152) * t;
          wb = 142 + (106 - 142) * t;
        } else {
          const t = (depth - 0.68) / 0.32;
          wr = 22 + (10 - 22) * t;
          wg = 98 + (54 - 98) * t;
          wb = 106 + (68 - 106) * t;
        }

        // 微妙水底光斑肌理
        const tex = n2 * 14;
        wr += tex * (1 - depth * 0.6);
        wg += tex * 0.9 * (1 - depth * 0.5);
        wb += tex * 0.7 * (1 - depth * 0.5);

        const wa = clamp01(waterCover * (0.56 + depth * 0.38));
        const outA = wa + a * (1 - wa);
        if (outA > 1e-4) {
          r = (wr * wa + r * a * (1 - wa)) / outA;
          g = (wg * wa + g * a * (1 - wa)) / outA;
          b = (wb * wa + b * a * (1 - wa)) / outA;
          a = outA;
        }
      }

      if (a > 0.002) {
        const off = (rowOff + px) * 4;
        data[off] = Math.max(0, Math.min(255, Math.round(r)));
        data[off + 1] = Math.max(0, Math.min(255, Math.round(g)));
        data[off + 2] = Math.max(0, Math.min(255, Math.round(b)));
        data[off + 3] = Math.max(0, Math.min(255, Math.round(a * 255)));
      }
    }
  }
  sctx.putImageData(img, 0, 0);

  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(scratch, 0, 0, sw, sh, 0, 0, W, H);

  // 第 2 步：1:1 手绘竹影倒影、溪底卵石、上潭白沫与下游汇潭砾石滩收尾
  // 竹林碧影柔染进水面
  for (let i = 4; i < spine.length - 10; i += 5) {
    const p = spine[i];
    const side = (i % 10 === 4 ? 1 : -1) * p.halfW * 0.42;
    paintWetWashBlob(ctx, p.x + side, p.y, 18 + rng() * 14, 9 + rng() * 7, '34, 88, 66', 0.16, rng);
  }
  // 溪底若隐若现的湿滑卵石与下游砾石浅滩
  for (let i = 2; i < spine.length - 2; i++) {
    const p = spine[i];
    const isTail = p.u > 0.78;
    const count = isTail ? 2 : 1;
    for (let c = 0; c < count; c++) {
      const side = (rng() - 0.5) * 1.65;
      const px = p.x + side * p.halfW;
      const py = p.y + (rng() - 0.5) * 18;
      paintWetWashBlob(
        ctx, px, py,
        (isTail ? 5 : 6) + rng() * 6, (isTail ? 3 : 3.5) + rng() * 3,
        (i + c) % 3 === 0 ? '104, 122, 102' : '46, 76, 72',
        isTail ? 0.34 : 0.28, rng,
      );
    }
  }
  // 下碧潭周边圆润溪石与青苔湿边
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * Math.PI * 2 + (rng() - 0.5) * 0.14;
    const rad = 0.88 + rng() * 0.22;
    const rx = dnPoolX + Math.cos(a) * 156 * rad;
    const ry = dnPoolY + Math.sin(a) * 86 * rad;
    paintWetWashBlob(ctx, rx, ry, 10 + rng() * 10, 5 + rng() * 5, k % 2 === 0 ? '48, 94, 72' : '78, 92, 84', 0.32, rng);
  }
  // 上瀑落水柔白水沫环 + 下潭入口细微激沫
  paintWetWashBlob(ctx, upPoolX, upPoolY - 4, 64, 24, '228, 248, 244', 0.26, rng);
  paintWetWashBlob(ctx, dnPoolX + 14, dnPoolY - 46, 36, 14, '224, 246, 242', 0.20, rng);

  // 柔和的手绘顺流细水光丝（严循九曲样条切向）
  for (let i = 2; i < spine.length - 5; i += 2) {
    const p = spine[i];
    const next = spine[Math.min(spine.length - 1, i + 2)];
    const ang = Math.atan2(next.y - p.y, next.x - p.x);
    const lat = (rng() - 0.5) * p.halfW * 0.85;
    const sx = p.x - Math.sin(ang) * lat;
    const sy = p.y + Math.cos(ang) * lat;
    const len = 14 + rng() * 20;
    const fadeTail = p.u > 0.80 ? Math.max(0.2, 1 - (p.u - 0.80) / 0.20) : 1;
    ctx.strokeStyle = `rgba(230, 252, 248, ${((0.12 + rng() * 0.12) * fadeTail).toFixed(3)})`;
    ctx.lineWidth = 0.9 + rng() * 0.7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx - Math.cos(ang) * len * 0.5, sy - Math.sin(ang) * len * 0.5);
    ctx.quadraticCurveTo(sx + (rng() - 0.5) * 3.5, sy + (rng() - 0.5) * 3.5, sx + Math.cos(ang) * len * 0.5, sy + Math.sin(ang) * len * 0.5);
    ctx.stroke();
  }

  // 沿左右溪岸点染稀疏青苔团与鹅卵岸石
  for (let i = 3; i < spine.length - 4; i += 4) {
    const p = spine[i];
    const next = spine[Math.min(spine.length - 1, i + 1)];
    const dx = next.x - p.x, dy = next.y - p.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const side = (i % 8 === 3) ? 1 : -1;
    const bx = p.x + nx * side * p.halfW * (0.98 + rng() * 0.18);
    const by = p.y + ny * side * p.halfW * (0.98 + rng() * 0.18);
    paintWetWashBlob(ctx, bx, by, 10 + rng() * 10, 5 + rng() * 4, '46, 94, 70', 0.26, rng);
    if (rng() < 0.45) {
      paintWetWashBlob(ctx, bx + (rng() - 0.5) * 8, by, 5.5 + rng() * 5, 3.5 + rng() * 3, '74, 88, 80', 0.54, rng);
    }
  }

  return { canvas, w: W, h: H, ax: cx, ay: cy };
}


/** 11. 大漠与孤台枯树（3 种变体：虬曲白骨枯干 / 雷劈双杈老枯木 / 残叶老枯树） */
function bakeDeadTreeSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 240;
  const H = 225;
  const ax = 120;
  const ay = 196;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(7109 + variant * 193);

  paintNaturalRootBase(ctx, ax, ay, 9.5, rng, false);

  const bark = variant === 0
    ? { inkRgb: '48, 38, 30', warmRgb: '132, 114, 92', bristles: 5, alpha: 0.88 }
    : variant === 1
      ? { inkRgb: '38, 30, 24', warmRgb: '108, 88, 68', bristles: 5, alpha: 0.90 }
      : { inkRgb: '52, 40, 30', warmRgb: '146, 124, 96', bristles: 5, alpha: 0.88 };

  const limbs = [];
  if (variant === 0) {
    strokeDryBrushBranch(ctx, ax, ay + 2, ax - 14, ay - 52, ax + 6, ay - 108, 10.5, 3.6, rng, bark);
    limbs.push(
      [ax - 8, ay - 58, ax - 42, ay - 76, ax - 70, ay - 104, 4.8, 1.0],
      [ax - 38, ay - 76, ax - 54, ay - 96, ax - 64, ay - 118, 2.2, 0.7],
      [ax + 2, ay - 82, ax + 36, ay - 96, ax + 66, ay - 118, 4.4, 0.9],
      [ax + 34, ay - 96, ax + 52, ay - 116, ax + 64, ay - 134, 2.0, 0.6],
      [ax + 5, ay - 104, ax - 12, ay - 132, ax - 24, ay - 150, 3.2, 0.8],
      [ax + 5, ay - 104, ax + 18, ay - 128, ax + 28, ay - 142, 2.4, 0.7],
    );
  } else if (variant === 1) {
    strokeDryBrushBranch(ctx, ax - 4, ay + 2, ax - 20, ay - 46, ax - 32, ay - 102, 9.8, 3.0, rng, bark);
    strokeDryBrushBranch(ctx, ax + 4, ay + 2, ax + 22, ay - 40, ax + 42, ay - 88, 8.2, 2.6, rng, bark);
    limbs.push(
      [ax - 28, ay - 88, ax - 60, ay - 106, ax - 78, ay - 126, 3.4, 0.8],
      [ax - 30, ay - 96, ax - 12, ay - 124, ax - 6, ay - 144, 2.8, 0.7],
      [ax + 36, ay - 78, ax + 68, ay - 92, ax + 82, ay - 110, 3.2, 0.8],
      [ax + 38, ay - 82, ax + 24, ay - 108, ax + 18, ay - 128, 2.2, 0.6],
    );
  } else {
    strokeDryBrushBranch(ctx, ax, ay + 2, ax + 16, ay - 48, ax + 34, ay - 100, 10.2, 3.4, rng, bark);
    limbs.push(
      [ax + 12, ay - 56, ax - 24, ay - 78, ax - 54, ay - 102, 4.4, 1.0],
      [ax - 28, ay - 82, ax - 48, ay - 90, ax - 66, ay - 88, 2.0, 0.7],
      [ax + 30, ay - 92, ax + 64, ay - 104, ax + 82, ay - 118, 3.8, 0.9],
      [ax + 32, ay - 96, ax + 18, ay - 126, ax + 8, ay - 146, 3.0, 0.8],
    );
  }
  for (const b of limbs) {
    strokeDryBrushBranch(ctx, b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], rng, bark);
  }

  // 变体 2 梢头留几笔极稀疏的秋赭枯叶，呼应大漠暮沙苍凉感
  if (variant === 2) {
    const spots = [[ax + 68, ay - 112], [ax + 12, ay - 140], [ax - 44, ay - 96]];
    for (const [sx, sy] of spots) {
      paintWetWashBlob(ctx, sx, sy, 22, 12, '168, 106, 42', 0.24, rng);
      for (let k = 0; k < 12; k++) {
        paintFoliageDab(
          ctx,
          sx + (rng() - 0.5) * 32,
          sy + (rng() - 0.5) * 16,
          6 + rng() * 5, 2.2 + rng() * 1.6, (rng() - 0.5) * 1.5,
          k % 2 === 0 ? '184, 118, 44' : '132, 76, 32',
          0.68, rng,
        );
      }
    }
  }
  return { canvas, w: W, h: H, ax, ay };
}

/** 12. 丹霞夯土残墙（3 种变体：废驿断垣 / 缺口砖墙 / 风蚀土墙，彻底去除粗黑闭合框！） */
function bakeRuinedWallSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 220;
  const H = 112;
  const ax = 110;
  const ay = 86;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(8207 + variant * 173);

  const halfW = 78;
  const h = 44;

  // 柔墨落地投影与墙脚风沙堆积
  paintWetWashBlob(ctx, ax + 10, ay + 6, halfW * 1.15, 16, '30, 22, 16', 0.28, rng);
  paintWetWashBlob(ctx, ax - 8, ay + 3, halfW * 0.95, 11, '166, 128, 86', 0.22, rng);

  // 3 套不同的自然残缺墙顶轮廓
  const profiles = [
    [[-1.0, 0], [-0.96, -1.0], [-0.56, -1.06], [-0.26, -0.82], [-0.02, -0.46], [0.24, -0.86], [0.64, -1.02], [0.94, -0.78], [1.0, 0]],
    [[-1.0, 0], [-0.94, -0.74], [-0.58, -1.04], [-0.14, -0.96], [0.16, -0.58], [0.46, -0.48], [0.76, -0.88], [0.96, -0.68], [1.0, 0]],
    [[-1.0, 0], [-0.96, -1.02], [-0.42, -0.94], [-0.18, -0.60], [0.06, -0.50], [0.32, -0.92], [0.72, -1.05], [0.95, -0.90], [1.0, 0]],
  ];
  const prof = profiles[variant % profiles.length];
  const pts = prof.map(([ux, uy]) => [ax + ux * halfW, ay + 3 + uy * h]);

  const traceWall = (yOff = 0) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i++) {
      ctx.lineTo(pts[i][0], pts[i][1] + yOff);
    }
    ctx.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
    ctx.closePath();
  };

  // 1. 迎光顶沿厚度面（暖沙赭，营造 2.5D 墙厚）
  const topG = ctx.createLinearGradient(ax - halfW, ay - h, ax + halfW, ay);
  topG.addColorStop(0, 'rgba(196, 156, 112, 0.94)');
  topG.addColorStop(0.55, 'rgba(164, 126, 88, 0.94)');
  topG.addColorStop(1, 'rgba(116, 86, 60, 0.94)');
  ctx.fillStyle = topG;
  traceWall(0);
  ctx.fill();

  // 2. 夯土主立面（温润水彩渐变 + 裁剪内铺夯土层纹、散落露砖、风蚀暗缝与墙脚潮渍）
  const faceG = ctx.createLinearGradient(ax, ay - h, ax, ay + 6);
  faceG.addColorStop(0, 'rgba(154, 118, 84, 0.94)');
  faceG.addColorStop(0.55, 'rgba(124, 92, 66, 0.94)');
  faceG.addColorStop(1, 'rgba(72, 54, 38, 0.95)');
  ctx.save();
  traceWall(6);
  ctx.fillStyle = faceG;
  ctx.fill();
  ctx.clip();

  // 水平夯土层与水彩斑驳
  for (let row = 0; row < 4; row++) {
    const ry = ay - 6 - row * 10;
    ctx.strokeStyle = `rgba(52, 34, 22, ${(0.18 + rng() * 0.14).toFixed(3)})`;
    ctx.lineWidth = 1.1 + rng() * 0.8;
    ctx.beginPath();
    ctx.moveTo(ax - halfW, ry);
    ctx.quadraticCurveTo(ax, ry + (rng() - 0.5) * 4, ax + halfW, ry + (rng() - 0.5) * 3);
    ctx.stroke();
  }
  // 零星裸露的古青砖与赭砖块（打破纯色平板感）
  for (let b = 0; b < 14; b++) {
    const bx = ax - halfW * 0.85 + rng() * halfW * 1.6;
    const by = ay - 6 - rng() * (h - 12);
    const bw = 11 + rng() * 8;
    const bh = 5 + rng() * 3;
    ctx.fillStyle = b % 3 === 0 ? 'rgba(92, 82, 72, 0.42)' : 'rgba(168, 126, 86, 0.36)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = 'rgba(42, 28, 18, 0.28)'; ctx.lineWidth = 0.7;
    ctx.strokeRect(bx, by, bw, bh);
  }
  // 墙面右侧暗部斜皴与风化竖裂纹
  paintWetWashBlob(ctx, ax + halfW * 0.55, ay - h * 0.35, 58, 36, '44, 30, 20', 0.30, rng);
  for (let c = 0; c < 5; c++) {
    const cx0 = ax - halfW * 0.7 + c * 28 + (rng() - 0.5) * 10;
    ctx.strokeStyle = 'rgba(36, 22, 14, 0.42)'; ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(cx0, ay - h * 0.8);
    ctx.lineTo(cx0 + (rng() - 0.5) * 6, ay - h * 0.45);
    ctx.lineTo(cx0 + (rng() - 0.5) * 8, ay - 6);
    ctx.stroke();
  }
  ctx.restore();

  // 3. 断续枯笔勾出墙顶与立面骨力（不画死板闭合黑框！）
  for (let i = 0; i < pts.length - 1; i++) {
    if (i === pts.length - 2) continue;
    strokeDryBrushBranch(
      ctx,
      pts[i][0], pts[i][1],
      (pts[i][0] + pts[i + 1][0]) * 0.5,
      (pts[i][1] + pts[i + 1][1]) * 0.5 + (rng() - 0.5) * 2,
      pts[i + 1][0], pts[i + 1][1],
      1.9, 1.3, rng, { inkRgb: '44, 30, 20', warmRgb: '96, 68, 46', bristles: 3, alpha: 0.68 },
    );
  }
  // 墙脚散落碎砖与干草苔点
  for (let k = 0; k < 8; k++) {
    const gx = ax + (rng() - 0.5) * halfW * 1.9;
    const gy = ay + 3 + (rng() - 0.5) * 5;
    if (k % 2 === 0) {
      paintWetWashBlob(ctx, gx, gy, 5 + rng() * 5, 2.5 + rng() * 2, '94, 74, 54', 0.55, rng);
    } else {
      paintFoliageDab(ctx, gx, gy, 5 + rng() * 4, 1.6, (rng() - 0.5) * 0.9, '104, 118, 72', 0.48, rng);
    }
  }
  return { canvas, w: W, h: H, ax, ay };
}

/** 13. 风化古石灯笼（2 种变体：丹霞暖砂石灯 / 青苔灰石灯，保留动态暖光于实时层叠绘！） */
function bakeStoneLanternSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 110;
  const H = 132;
  const ax = 55;
  const ay = 112;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(9103 + variant * 149);
  const isMoss = variant === 1;

  const sLight = isMoss ? '148, 156, 146' : '168, 144, 118';
  const sMid   = isMoss ? '104, 114, 108' : '124, 104, 84';
  const sDark  = isMoss ? '56, 64, 62'    : '68, 54, 44';
  const lineOpt = { inkRgb: '38, 30, 24', warmRgb: sMid, bristles: 2, alpha: 0.62 };

  // 柔和落地阴影
  paintWetWashBlob(ctx, ax + 8, ay + 4, 24, 8, '26, 20, 14', 0.28, rng);

  // 1. 双层雕石基座（渐变无黑框）
  const drawStoneTier = (x0, y0, w, h) => {
    const g = ctx.createLinearGradient(x0, y0, x0 + w, y0 + h);
    g.addColorStop(0, `rgba(${sLight}, 0.94)`);
    g.addColorStop(0.58, `rgba(${sMid}, 0.95)`);
    g.addColorStop(1, `rgba(${sDark}, 0.96)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(x0, y0, w, h, 2);
    ctx.fill();
  };
  drawStoneTier(ax - 15, ay - 6, 30, 8);
  drawStoneTier(ax - 10, ay - 13, 20, 7);

  // 2. 束腰石柱（斧劈侧影）
  const shaftG = ctx.createLinearGradient(ax - 7, ay - 38, ax + 7, ay - 12);
  shaftG.addColorStop(0, `rgba(${sLight}, 0.95)`);
  shaftG.addColorStop(0.55, `rgba(${sMid}, 0.95)`);
  shaftG.addColorStop(1, `rgba(${sDark}, 0.96)`);
  ctx.fillStyle = shaftG;
  ctx.beginPath();
  ctx.moveTo(ax - 7.5, ay - 12);
  ctx.quadraticCurveTo(ax - 5, ay - 24, ax - 6, ay - 38);
  ctx.lineTo(ax + 6, ay - 38);
  ctx.quadraticCurveTo(ax + 5, ay - 24, ax + 7.5, ay - 12);
  ctx.closePath();
  ctx.fill();

  // 3. 莲瓣石托与镂空灯笼室
  drawStoneTier(ax - 14, ay - 42, 28, 5);
  ctx.fillStyle = `rgba(${sDark}, 0.94)`;
  ctx.beginPath(); ctx.roundRect(ax - 10.5, ay - 56, 21, 14, 1.5); ctx.fill();
  // 灯室四角细石柱
  ctx.fillStyle = `rgba(${sLight}, 0.85)`;
  ctx.fillRect(ax - 10.5, ay - 56, 2.5, 14);
  ctx.fillStyle = `rgba(${sMid}, 0.85)`;
  ctx.fillRect(ax + 8, ay - 56, 2.5, 14);

  // 4. 翘角石笠盖与莲花宝珠顶
  const capG = ctx.createLinearGradient(ax - 22, ay - 70, ax + 22, ay - 52);
  capG.addColorStop(0, `rgba(${sLight}, 0.94)`);
  capG.addColorStop(0.52, `rgba(${sMid}, 0.96)`);
  capG.addColorStop(1, `rgba(${sDark}, 0.97)`);
  ctx.fillStyle = capG;
  ctx.beginPath();
  ctx.moveTo(ax - 23, ay - 54);
  ctx.quadraticCurveTo(ax - 10, ay - 62, ax - 4, ay - 70);
  ctx.lineTo(ax + 4, ay - 70);
  ctx.quadraticCurveTo(ax + 10, ay - 62, ax + 23, ay - 54);
  ctx.quadraticCurveTo(ax, ay - 51, ax - 23, ay - 54);
  ctx.closePath();
  ctx.fill();
  // 宝珠顶
  ctx.fillStyle = `rgba(${sMid}, 0.96)`;
  ctx.beginPath(); ctx.arc(ax, ay - 73, 3.4, 0, Math.PI * 2); ctx.fill();

  // 5. 断续枯笔檐棱与苔点风化
  strokeDryBrushBranch(ctx, ax - 22, ay - 54, ax, ay - 51, ax + 22, ay - 54, 1.8, 1.6, rng, lineOpt);
  strokeDryBrushBranch(ctx, ax - 14, ay - 42, ax, ay - 41, ax + 14, ay - 42, 1.5, 1.4, rng, lineOpt);
  for (let m = 0; m < (isMoss ? 9 : 4); m++) {
    paintFoliageDab(
      ctx,
      ax + (rng() - 0.5) * 28,
      m < 3 ? (ay - 58 + (rng() - 0.5) * 6) : (ay - 4 + (rng() - 0.5) * 8),
      4.5 + rng() * 3.5, 1.5, (rng() - 0.5) * 1.2,
      isMoss ? '56, 112, 74' : '116, 126, 78',
      isMoss ? 0.54 : 0.36, rng,
    );
  }
  return { canvas, w: W, h: H, ax, ay };
}

/** 14. 「赤沙断驿」宋明式水墨木石牌坊离线主图元（抱鼓石础 + 枯笔老木柱 + 斗拱双枋 + 飞檐瓦顶 + 匾额框；匾字与残幡实时叠绘！） */
function bakeArchwaySprite() {
  if (typeof document === 'undefined') return null;
  const W = 310;
  const H = 225;
  const ax = 155;
  const ay = 194;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(10477);

  // 1. 柔墨大片投影（绝非硬灰椭圆）
  paintWetWashBlob(ctx, ax + 18, ay + 6, 118, 26, '28, 20, 14', 0.28, rng);
  paintWetWashBlob(ctx, ax - 64, ay + 4, 34, 12, '32, 24, 18', 0.22, rng);
  paintWetWashBlob(ctx, ax + 64, ay + 4, 34, 12, '32, 24, 18', 0.22, rng);

  // 2. 两尊风化抱鼓石础（斧劈皴砂岩质感）
  for (const bx of [ax - 68, ax + 68]) {
    const sg = ctx.createLinearGradient(bx - 16, ay - 22, bx + 16, ay + 4);
    sg.addColorStop(0, 'rgba(168, 146, 120, 0.95)');
    sg.addColorStop(0.55, 'rgba(116, 98, 80, 0.96)');
    sg.addColorStop(1, 'rgba(62, 50, 40, 0.96)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(bx - 16, ay + 3);
    ctx.lineTo(bx - 14, ay - 18);
    ctx.quadraticCurveTo(bx, ay - 22, bx + 14, ay - 18);
    ctx.lineTo(bx + 16, ay + 3);
    ctx.closePath();
    ctx.fill();
    // 抱鼓石侧面斜皴
    ctx.strokeStyle = 'rgba(38, 28, 20, 0.38)'; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(bx - 8, ay - 15); ctx.lineTo(bx - 5, ay); ctx.moveTo(bx + 4, ay - 16); ctx.lineTo(bx + 8, ay); ctx.stroke();
    strokeDryBrushBranch(ctx, bx - 15, ay - 17, bx, ay - 19, bx + 15, ay - 17, 1.8, 1.6, rng, { inkRgb: '44, 32, 24', warmRgb: '112, 88, 66', bristles: 2, alpha: 0.65 });
  }

  // 3. 两根粗壮枯笔老木立柱（带左侧暖木受光筋与自然木纹）
  const timberOpt = { inkRgb: '46, 30, 20', warmRgb: '112, 74, 46', bristles: 6, alpha: 0.94 };
  strokeDryBrushBranch(ctx, ax - 68, ay - 14, ax - 69, ay - 68, ax - 68, ay - 122, 13.5, 11.8, rng, timberOpt);
  strokeDryBrushBranch(ctx, ax + 68, ay - 14, ax + 69, ay - 68, ax + 68, ay - 122, 13.5, 11.8, rng, timberOpt);

  // 4. 双层古木额枋与斗拱雀替（褪色老木 + 微微朱漆古痕）
  const beamG = ctx.createLinearGradient(ax - 92, ay - 118, ax + 92, ay - 92);
  beamG.addColorStop(0, 'rgba(92, 62, 42, 0.95)');
  beamG.addColorStop(0.5, 'rgba(68, 46, 32, 0.96)');
  beamG.addColorStop(1, 'rgba(42, 28, 20, 0.96)');
  ctx.fillStyle = beamG;
  ctx.beginPath(); ctx.roundRect(ax - 92, ay - 116, 184, 13, 2); ctx.fill();
  ctx.beginPath(); ctx.roundRect(ax - 82, ay - 96, 164, 9, 2); ctx.fill();
  // 斗拱垫块
  for (const dx of [-58, -32, 24, 50]) {
    ctx.fillStyle = 'rgba(116, 74, 46, 0.88)';
    ctx.fillRect(ax + dx, ay - 104, 9, 9);
    ctx.fillStyle = 'rgba(34, 22, 14, 0.45)';
    ctx.fillRect(ax + dx + 5, ay - 104, 4, 9);
  }
  strokeDryBrushBranch(ctx, ax - 92, ay - 116, ax, ay - 117, ax + 92, ay - 116, 2.4, 2.2, rng, { inkRgb: '32, 22, 16', warmRgb: '98, 66, 42', bristles: 3, alpha: 0.78 });
  strokeDryBrushBranch(ctx, ax - 82, ay - 88, ax, ay - 87, ax + 82, ay - 88, 2.0, 2.0, rng, { inkRgb: '32, 22, 16', warmRgb: '92, 62, 40', bristles: 3, alpha: 0.68 });

  // 5. 宋明式飞檐青黛瓦顶（完全对齐 bakeInkPavilionSprite 的水墨瓦垄与翘角飞檐！）
  const yBase = ay - 114;
  const halfSpan = 108;
  const rise = 42;
  const topSpan = 62;

  const rg = ctx.createLinearGradient(ax - halfSpan, yBase - rise, ax + halfSpan, yBase + 6);
  rg.addColorStop(0, 'rgba(72, 62, 54, 0.95)');
  rg.addColorStop(0.52, 'rgba(44, 38, 34, 0.97)');
  rg.addColorStop(1, 'rgba(22, 18, 16, 0.98)');
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.moveTo(ax - halfSpan - 12, yBase - 6);
  ctx.quadraticCurveTo(ax - halfSpan * 0.56, yBase - rise * 0.42, ax - topSpan, yBase - rise);
  ctx.lineTo(ax + topSpan, yBase - rise);
  ctx.quadraticCurveTo(ax + halfSpan * 0.56, yBase - rise * 0.42, ax + halfSpan + 12, yBase - 6);
  ctx.quadraticCurveTo(ax + halfSpan * 0.5, yBase + 6, ax, yBase + 3);
  ctx.quadraticCurveTo(ax - halfSpan * 0.5, yBase + 6, ax - halfSpan - 12, yBase - 6);
  ctx.closePath();
  ctx.fill();

  // 手绘瓦垄笔触
  for (let r = -9; r <= 9; r++) {
    const u = r / 9;
    const xTop = ax + u * topSpan;
    const xBot = ax + u * (halfSpan - 2);
    ctx.strokeStyle = r % 2 === 0 ? 'rgba(182, 162, 134, 0.22)' : 'rgba(14, 10, 8, 0.36)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(xTop, yBase - rise + 2);
    ctx.quadraticCurveTo((xTop + xBot) * 0.5, yBase - rise * 0.36, xBot, yBase + 2);
    ctx.stroke();
  }
  // 正脊与吻兽翘角 + 迎光亮脊
  strokeDryBrushBranch(ctx, ax - topSpan - 4, yBase - rise - 1, ax, yBase - rise - 3, ax + topSpan + 4, yBase - rise - 1, 4.2, 4.2, rng, { inkRgb: '34, 28, 24', warmRgb: '154, 132, 104', bristles: 3, alpha: 0.90 });
  strokeDryBrushBranch(ctx, ax - halfSpan - 11, yBase - 6, ax - halfSpan * 0.52, yBase - rise * 0.46, ax - topSpan, yBase - rise, 2.4, 1.4, rng, { inkRgb: '176, 154, 124', warmRgb: '226, 206, 174', bristles: 2, alpha: 0.55 });
  strokeDryBrushBranch(ctx, ax - halfSpan - 10, yBase - 3, ax, yBase + 5, ax + halfSpan + 10, yBase - 3, 2.2, 2.2, rng, { inkRgb: '22, 16, 12', warmRgb: '56, 44, 34', bristles: 3, alpha: 0.72 });

  // 6. 漆黑古木牌匾底板 + 褪色描金内框（书法匾字由运行期实时落款！）
  ctx.fillStyle = 'rgba(30, 21, 15, 0.96)';
  ctx.beginPath(); ctx.roundRect(ax - 42, ay - 110, 84, 26, 2.5); ctx.fill();
  ctx.strokeStyle = 'rgba(202, 158, 84, 0.72)'; ctx.lineWidth = 1.2;
  ctx.strokeRect(ax - 38, ay - 106, 76, 18);

  return { canvas, w: W, h: H, ax, ay };
}

/** 15. 手绘陶瓮（variant 0: 粗陶酒坛 / variant 1: 墨釉火油坛，无闭合黑框） */
function bakePotteryJarSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 76;
  const H = 80;
  const ax = 38;
  const ay = 64;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(11311 + variant * 137);
  const isOil = variant === 1;

  paintWetWashBlob(ctx, ax + 4, ay + 3, 18, 6.5, '24, 18, 12', 0.30, rng);

  // 浑圆陶腹水彩渐变
  const g = ctx.createRadialGradient(ax - 5, ay - 18, 2, ax, ay - 13, 18);
  if (isOil) {
    g.addColorStop(0, 'rgba(96, 62, 50, 0.96)');
    g.addColorStop(0.55, 'rgba(56, 34, 28, 0.97)');
    g.addColorStop(1, 'rgba(28, 18, 14, 0.98)');
  } else {
    g.addColorStop(0, 'rgba(176, 120, 74, 0.96)');
    g.addColorStop(0.55, 'rgba(122, 76, 44, 0.97)');
    g.addColorStop(1, 'rgba(64, 40, 24, 0.98)');
  }
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(ax - 8, ay + 2);
  ctx.bezierCurveTo(ax - 16, ay - 4, ax - 16, ay - 22, ax - 7, ay - 27);
  ctx.lineTo(ax + 7, ay - 27);
  ctx.bezierCurveTo(ax + 16, ay - 22, ax + 16, ay - 4, ax + 8, ay + 2);
  ctx.closePath();
  ctx.fill();

  // 釉面柔光与草绳束腰
  paintWetWashBlob(ctx, ax - 5, ay - 17, 4.5, 7.5, '244, 218, 182', 0.28, rng);
  ctx.strokeStyle = 'rgba(198, 168, 118, 0.72)'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(ax - 12, ay - 15); ctx.quadraticCurveTo(ax, ay - 12, ax + 12, ay - 15); ctx.stroke();

  // 坛口朱红/杏黄封布
  ctx.fillStyle = isOil ? 'rgba(186, 46, 36, 0.94)' : 'rgba(214, 162, 76, 0.94)';
  ctx.beginPath();
  ctx.moveTo(ax - 8, ay - 25);
  ctx.quadraticCurveTo(ax, ay - 33, ax + 8, ay - 25);
  ctx.lineTo(ax + 9, ay - 20);
  ctx.quadraticCurveTo(ax, ay - 22, ax - 9, ay - 20);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(42, 26, 16, 0.55)'; ctx.lineWidth = 1.0;
  ctx.beginPath(); ctx.moveTo(ax - 8, ay - 23); ctx.quadraticCurveTo(ax, ay - 21, ax + 8, ay - 23); ctx.stroke();

  return { canvas, w: W, h: H, ax, ay };
}

/** 16. 悬赏告示榜与雕檐古石碑（variant 0: 官府悬赏榜 / variant 1: 风化雕檐古石碑） */
function bakeStorySpotSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 132;
  const H = 142;
  const ax = 66;
  const ay = 118;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(12409 + variant * 181);

  paintWetWashBlob(ctx, ax + 8, ay + 4, 30, 9.5, '26, 20, 14', 0.28, rng);

  if (variant === 0) {
    // 官府悬赏木榜（枯笔双柱 + 旧木板 + 微卷宣纸榜文朱印 + 小飞檐瓦顶）
    const wood = { inkRgb: '48, 32, 22', warmRgb: '108, 72, 46', bristles: 4, alpha: 0.92 };
    strokeDryBrushBranch(ctx, ax - 20, ay + 2, ax - 20, ay - 32, ax - 20, ay - 66, 5.8, 5.0, rng, wood);
    strokeDryBrushBranch(ctx, ax + 20, ay + 2, ax + 20, ay - 32, ax + 20, ay - 66, 5.8, 5.0, rng, wood);

    const bg = ctx.createLinearGradient(ax - 24, ay - 62, ax + 24, ay - 26);
    bg.addColorStop(0, 'rgba(116, 84, 56, 0.95)');
    bg.addColorStop(1, 'rgba(66, 46, 30, 0.96)');
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.roundRect(ax - 25, ay - 62, 50, 34, 2); ctx.fill();

    // 微微卷角的暖黄宣纸悬赏令
    ctx.fillStyle = 'rgba(240, 226, 192, 0.95)';
    ctx.beginPath();
    ctx.moveTo(ax - 18, ay - 57);
    ctx.lineTo(ax + 18, ay - 57);
    ctx.lineTo(ax + 19, ay - 32);
    ctx.quadraticCurveTo(ax + 4, ay - 34, ax - 18, ay - 31);
    ctx.closePath();
    ctx.fill();
    // 朱砂官印与墨迹行书
    ctx.fillStyle = 'rgba(176, 42, 34, 0.88)';
    ctx.fillRect(ax - 6, ay - 53, 12, 4.5);
    ctx.strokeStyle = 'rgba(42, 32, 24, 0.72)'; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ax - 12, ay - 44); ctx.lineTo(ax + 12, ay - 44);
    ctx.moveTo(ax - 10, ay - 39.5); ctx.lineTo(ax + 10, ay - 39.5);
    ctx.moveTo(ax - 8, ay - 35); ctx.lineTo(ax + 6, ay - 35);
    ctx.stroke();

    // 小飞檐青灰瓦帽
    const rg = ctx.createLinearGradient(ax - 34, ay - 80, ax + 34, ay - 60);
    rg.addColorStop(0, 'rgba(84, 72, 62, 0.95)');
    rg.addColorStop(0.6, 'rgba(46, 38, 34, 0.97)');
    rg.addColorStop(1, 'rgba(24, 20, 18, 0.98)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(ax - 36, ay - 62);
    ctx.quadraticCurveTo(ax - 16, ay - 70, ax - 12, ay - 79);
    ctx.lineTo(ax + 12, ay - 79);
    ctx.quadraticCurveTo(ax + 16, ay - 70, ax + 36, ay - 62);
    ctx.quadraticCurveTo(ax, ay - 58, ax - 36, ay - 62);
    ctx.closePath();
    ctx.fill();
    strokeDryBrushBranch(ctx, ax - 34, ay - 61, ax, ay - 58, ax + 34, ay - 61, 1.8, 1.8, rng, { inkRgb: '28, 22, 18', warmRgb: '82, 68, 54', bristles: 2, alpha: 0.72 });
  } else {
    // 风化雕檐古石碑（青砂岩双基 + 斧劈碑身 + 碑文刻痕 + 翘角碑帽）
    const sg = ctx.createLinearGradient(ax - 18, ay - 62, ax + 18, ay + 4);
    sg.addColorStop(0, 'rgba(154, 146, 132, 0.95)');
    sg.addColorStop(0.55, 'rgba(108, 100, 90, 0.96)');
    sg.addColorStop(1, 'rgba(58, 52, 46, 0.97)');
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.roundRect(ax - 20, ay - 7, 40, 10, 2); ctx.fill();
    ctx.beginPath(); ctx.roundRect(ax - 14, ay - 58, 28, 52, 2); ctx.fill();
    // 竖行淡金碑文与斜风化裂纹
    ctx.fillStyle = 'rgba(226, 208, 174, 0.42)';
    ctx.fillRect(ax - 7, ay - 48, 2.2, 30);
    ctx.fillRect(ax - 1.5, ay - 46, 2.2, 26);
    ctx.fillRect(ax + 4, ay - 44, 2.0, 22);
    ctx.strokeStyle = 'rgba(32, 24, 18, 0.46)'; ctx.lineWidth = 1.0;
    ctx.beginPath(); ctx.moveTo(ax - 13, ay - 22); ctx.lineTo(ax - 3, ay - 18); ctx.lineTo(ax + 5, ay - 25); ctx.stroke();
    // 碑帽
    ctx.fillStyle = 'rgba(66, 60, 54, 0.96)';
    ctx.beginPath();
    ctx.moveTo(ax - 23, ay - 55);
    ctx.quadraticCurveTo(ax, ay - 72, ax + 23, ay - 55);
    ctx.quadraticCurveTo(ax, ay - 52, ax - 23, ay - 55);
    ctx.closePath();
    ctx.fill();
    strokeDryBrushBranch(ctx, ax - 22, ay - 55, ax, ay - 52, ax + 22, ay - 55, 1.8, 1.6, rng, { inkRgb: '34, 28, 22', warmRgb: '92, 84, 74', bristles: 2, alpha: 0.68 });
  }
  return { canvas, w: W, h: H, ax, ay };
}


/** 17. 丹霞孤台「老马废茶棚」离线水墨精绘主图元（柱础 + 枯笔木柱 + 竹帘 + 茶桌泥炉 + 老马斗笠 + 飞檐瓦顶；纸灯暖光与茶烟实时叠绘！） */
function bakeTeaShedSprite() {
  if (typeof document === 'undefined') return null;
  const W = 260;
  const H = 190;
  const ax = 130;
  const ay = 158;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(13579);

  // 1. 柔墨大片投影与地面茶席尘影
  paintWetWashBlob(ctx, ax + 14, ay + 6, 104, 26, '28, 20, 14', 0.28, rng);
  paintWetWashBlob(ctx, ax - 10, ay + 3, 74, 16, '88, 66, 44', 0.18, rng);

  // 2. 两尊风化鼓形石柱础
  for (const px of [ax - 64, ax + 64]) {
    const sg = ctx.createLinearGradient(px - 10, ay - 10, px + 10, ay + 4);
    sg.addColorStop(0, 'rgba(156, 138, 116, 0.95)');
    sg.addColorStop(1, 'rgba(68, 56, 46, 0.96)');
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.roundRect(px - 10, ay - 8, 20, 11, 2); ctx.fill();
  }

  // 3. 枯笔老木立柱与横梁
  const woodOpt = { inkRgb: '46, 30, 20', warmRgb: '108, 72, 46', bristles: 5, alpha: 0.92 };
  strokeDryBrushBranch(ctx, ax - 64, ay - 6, ax - 65, ay - 46, ax - 64, ay - 84, 9.2, 8.2, rng, woodOpt);
  strokeDryBrushBranch(ctx, ax + 64, ay - 6, ax + 65, ay - 46, ax + 64, ay - 84, 9.2, 8.2, rng, woodOpt);
  strokeDryBrushBranch(ctx, ax - 66, ay - 48, ax, ay - 49, ax + 66, ay - 48, 5.2, 5.0, rng, woodOpt);

  // 4. 半卷风蚀竹帘（水彩底染 + 细密枯笔竹篾条纹）
  const curtainG = ctx.createLinearGradient(ax - 58, ay - 78, ax + 58, ay - 46);
  curtainG.addColorStop(0, 'rgba(132, 106, 68, 0.56)');
  curtainG.addColorStop(0.5, 'rgba(104, 82, 52, 0.62)');
  curtainG.addColorStop(1, 'rgba(68, 52, 34, 0.66)');
  ctx.fillStyle = curtainG;
  ctx.fillRect(ax - 58, ay - 78, 116, 30);
  for (let bx = ax - 54; bx <= ax + 54; bx += 6) {
    ctx.strokeStyle = bx % 12 === 0 ? 'rgba(42, 28, 18, 0.42)' : 'rgba(186, 154, 104, 0.28)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(bx, ay - 78);
    ctx.lineTo(bx + (rng() - 0.5) * 1.4, ay - 48);
    ctx.stroke();
  }

  // 5. 棚下老木茶案、长凳、粗陶茶壶与泥炉
  const tableG = ctx.createLinearGradient(ax - 44, ay - 26, ax + 12, ay - 16);
  tableG.addColorStop(0, 'rgba(128, 92, 58, 0.95)');
  tableG.addColorStop(1, 'rgba(72, 48, 30, 0.96)');
  ctx.fillStyle = tableG;
  ctx.beginPath(); ctx.roundRect(ax - 45, ay - 26, 56, 8, 2); ctx.fill();
  strokeDryBrushBranch(ctx, ax - 38, ay - 18, ax - 38, ay - 8, ax - 38, ay + 2, 4.6, 4.0, rng, woodOpt);
  strokeDryBrushBranch(ctx, ax + 4, ay - 18, ax + 4, ay - 8, ax + 4, ay + 2, 4.6, 4.0, rng, woodOpt);
  // 条凳
  ctx.fillStyle = 'rgba(84, 58, 36, 0.94)';
  ctx.fillRect(ax - 62, ay - 14, 15, 5);
  ctx.fillRect(ax - 59, ay - 9, 4, 11);
  // 案上粗陶茶壶与茶碗
  ctx.fillStyle = 'rgba(148, 86, 48, 0.95)';
  ctx.beginPath(); ctx.ellipse(ax - 16, ay - 30, 5.5, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(218, 204, 174, 0.92)';
  ctx.fillRect(ax - 30, ay - 29, 4.5, 3);
  ctx.fillRect(ax - 4, ay - 29, 4.5, 3);

  // 6. 棚内老马写意水墨身形与宽沿斗笠（取消生硬黑方块）
  const robeG = ctx.createLinearGradient(ax + 16, ay - 44, ax + 40, ay + 2);
  robeG.addColorStop(0, 'rgba(66, 56, 46, 0.95)');
  robeG.addColorStop(1, 'rgba(28, 22, 18, 0.97)');
  ctx.fillStyle = robeG;
  ctx.beginPath();
  ctx.moveTo(ax + 16, ay + 2);
  ctx.quadraticCurveTo(ax + 17, ay - 22, ax + 21, ay - 38);
  ctx.lineTo(ax + 35, ay - 38);
  ctx.quadraticCurveTo(ax + 39, ay - 22, ax + 40, ay + 2);
  ctx.closePath();
  ctx.fill();
  // 斗笠水彩渐变 + 枯笔笠沿
  const hatG = ctx.createLinearGradient(ax + 10, ay - 58, ax + 46, ay - 44);
  hatG.addColorStop(0, 'rgba(154, 126, 84, 0.96)');
  hatG.addColorStop(1, 'rgba(76, 58, 38, 0.97)');
  ctx.fillStyle = hatG;
  ctx.beginPath();
  ctx.moveTo(ax + 10, ay - 45);
  ctx.quadraticCurveTo(ax + 28, ay - 60, ax + 46, ay - 45);
  ctx.quadraticCurveTo(ax + 28, ay - 42, ax + 10, ay - 45);
  ctx.closePath();
  ctx.fill();
  strokeDryBrushBranch(ctx, ax + 10, ay - 45, ax + 28, ay - 42, ax + 46, ay - 45, 1.8, 1.6, rng, { inkRgb: '42, 30, 20', warmRgb: '112, 86, 56', bristles: 2, alpha: 0.72 });

  // 7. 飞檐青黛瓦顶（与牌坊、听琴水榭同源笔触）
  const yBase = ay - 76;
  const halfSpan = 94;
  const rise = 36;
  const topSpan = 52;
  const rg = ctx.createLinearGradient(ax - halfSpan, yBase - rise, ax + halfSpan, yBase + 6);
  rg.addColorStop(0, 'rgba(76, 64, 54, 0.95)');
  rg.addColorStop(0.55, 'rgba(46, 38, 34, 0.97)');
  rg.addColorStop(1, 'rgba(24, 19, 16, 0.98)');
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.moveTo(ax - halfSpan - 10, yBase - 5);
  ctx.quadraticCurveTo(ax - halfSpan * 0.55, yBase - rise * 0.42, ax - topSpan, yBase - rise);
  ctx.lineTo(ax + topSpan, yBase - rise);
  ctx.quadraticCurveTo(ax + halfSpan * 0.55, yBase - rise * 0.42, ax + halfSpan + 10, yBase - 5);
  ctx.quadraticCurveTo(ax + halfSpan * 0.5, yBase + 5, ax, yBase + 3);
  ctx.quadraticCurveTo(ax - halfSpan * 0.5, yBase + 5, ax - halfSpan - 10, yBase - 5);
  ctx.closePath();
  ctx.fill();

  for (let r = -8; r <= 8; r++) {
    const u = r / 8;
    const xTop = ax + u * topSpan;
    const xBot = ax + u * (halfSpan - 2);
    ctx.strokeStyle = r % 2 === 0 ? 'rgba(182, 162, 134, 0.22)' : 'rgba(14, 10, 8, 0.36)';
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(xTop, yBase - rise + 2);
    ctx.quadraticCurveTo((xTop + xBot) * 0.5, yBase - rise * 0.36, xBot, yBase + 2);
    ctx.stroke();
  }
  strokeDryBrushBranch(ctx, ax - topSpan - 3, yBase - rise - 1, ax, yBase - rise - 2.5, ax + topSpan + 3, yBase - rise - 1, 3.8, 3.8, rng, { inkRgb: '34, 28, 24', warmRgb: '150, 128, 100', bristles: 3, alpha: 0.88 });
  strokeDryBrushBranch(ctx, ax - halfSpan - 9, yBase - 3, ax, yBase + 4, ax + halfSpan + 9, yBase - 3, 2.0, 2.0, rng, { inkRgb: '22, 16, 12', warmRgb: '56, 44, 34', bristles: 3, alpha: 0.72 });

  return { canvas, w: W, h: H, ax, ay };
}

/** 18. 东崖铁索关楼碉台离线水墨主图元（斧劈丹霞砌石基 + 收分石塔 + 拱门铁钉木门 + 垛口女墙 + 飞檐黑瓦顶） */
function bakeGateTowerSprite() {
  if (typeof document === 'undefined') return null;
  const W = 220;
  const H = 235;
  const ax = 110;
  const ay = 204;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(14683);

  // 1. 柔墨投影
  paintWetWashBlob(ctx, ax + 18, ay + 6, 78, 22, '26, 18, 12', 0.32, rng);

  // 2. 阶梯砂岩基座（无闭合黑框）
  const baseG = ctx.createLinearGradient(ax - 54, ay - 12, ax + 54, ay + 5);
  baseG.addColorStop(0, 'rgba(136, 114, 92, 0.96)');
  baseG.addColorStop(0.6, 'rgba(92, 76, 62, 0.97)');
  baseG.addColorStop(1, 'rgba(48, 38, 30, 0.98)');
  ctx.fillStyle = baseG;
  ctx.beginPath(); ctx.roundRect(ax - 54, ay - 11, 108, 16, 2); ctx.fill();

  // 3. 收分丹霞青石塔身（西北受光暖赭 + 东南背阴浓墨体面）
  const towerPath = () => {
    ctx.beginPath();
    ctx.moveTo(ax - 48, ay - 9);
    ctx.lineTo(ax - 40, ay - 102);
    ctx.lineTo(ax + 40, ay - 102);
    ctx.lineTo(ax + 48, ay - 9);
    ctx.closePath();
  };
  const bodyG = ctx.createLinearGradient(ax - 48, ay - 102, ax + 48, ay - 9);
  bodyG.addColorStop(0, 'rgba(156, 126, 98, 0.96)');
  bodyG.addColorStop(0.52, 'rgba(112, 92, 74, 0.97)');
  bodyG.addColorStop(1, 'rgba(58, 46, 38, 0.98)');
  ctx.save();
  towerPath();
  ctx.fillStyle = bodyG;
  ctx.fill();
  ctx.clip();

  // 东南侧背阴体面与西北受光亮棱
  ctx.fillStyle = 'rgba(34, 26, 20, 0.34)';
  ctx.beginPath();
  ctx.moveTo(ax + 8, ay - 102); ctx.lineTo(ax + 42, ay - 102); ctx.lineTo(ax + 50, ay - 9); ctx.lineTo(ax + 10, ay - 9);
  ctx.closePath();
  ctx.fill();
  paintWetWashBlob(ctx, ax - 32, ay - 62, 26, 52, '236, 204, 162', 0.24, rng);

  // 错缝砌石层纹与斧劈风化裂痕
  for (let r = 0; r < 6; r++) {
    const yy = ay - 22 - r * 14;
    ctx.strokeStyle = `rgba(32, 22, 16, ${(0.28 + rng() * 0.14).toFixed(3)})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(ax - 50, yy);
    ctx.quadraticCurveTo(ax, yy + (rng() - 0.5) * 2.5, ax + 50, yy);
    ctx.stroke();
    const off = (r & 1) * 11;
    for (let vx = ax - 38 + off; vx < ax + 38; vx += 21) {
      ctx.beginPath();
      ctx.moveTo(vx, yy);
      ctx.lineTo(vx + (rng() - 0.5) * 1.5, yy + 14);
      ctx.stroke();
    }
  }
  // 底部拱门洞与铁钉老木门
  ctx.fillStyle = 'rgba(28, 20, 14, 0.96)';
  ctx.beginPath();
  ctx.moveTo(ax - 15, ay - 9);
  ctx.lineTo(ax - 15, ay - 32);
  ctx.arc(ax, ay - 32, 15, Math.PI, 0);
  ctx.lineTo(ax + 15, ay - 9);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(98, 76, 56, 0.65)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(ax, ay - 47); ctx.lineTo(ax, ay - 9); ctx.stroke();

  // 狭长深邃箭眼
  ctx.fillStyle = 'rgba(18, 13, 10, 0.96)';
  ctx.fillRect(ax - 21, ay - 80, 6.5, 17);
  ctx.fillRect(ax + 15, ay - 80, 6.5, 17);
  ctx.restore();

  // 塔身两侧断续枯笔骨力轮廓
  strokeDryBrushBranch(ctx, ax - 48, ay - 9, ax - 44, ay - 56, ax - 40, ay - 102, 2.2, 1.8, rng, { inkRgb: '36, 26, 20', warmRgb: '104, 80, 58', bristles: 3, alpha: 0.75 });
  strokeDryBrushBranch(ctx, ax + 48, ay - 9, ax + 44, ay - 56, ax + 40, ay - 102, 2.4, 2.0, rng, { inkRgb: '26, 18, 14', warmRgb: '68, 52, 40', bristles: 3, alpha: 0.80 });

  // 4. 木托梁与锯齿城垛女墙
  ctx.fillStyle = 'rgba(56, 40, 28, 0.96)';
  ctx.fillRect(ax - 46, ay - 107, 92, 6.5);
  for (const mx of [-45, -24, -4, 16, 34]) {
    const mg = ctx.createLinearGradient(ax + mx, ay - 119, ax + mx + 12, ay - 107);
    mg.addColorStop(0, 'rgba(128, 106, 84, 0.95)');
    mg.addColorStop(1, 'rgba(64, 52, 42, 0.97)');
    ctx.fillStyle = mg;
    ctx.beginPath(); ctx.roundRect(ax + mx, ay - 119, 12, 12, 1.5); ctx.fill();
  }

  // 5. 关楼飞檐青黛瓦顶
  const yBase = ay - 117;
  const halfSpan = 64;
  const rise = 34;
  const topSpan = 34;
  const rg = ctx.createLinearGradient(ax - halfSpan, yBase - rise, ax + halfSpan, yBase + 5);
  rg.addColorStop(0, 'rgba(72, 62, 52, 0.95)');
  rg.addColorStop(0.55, 'rgba(42, 36, 32, 0.97)');
  rg.addColorStop(1, 'rgba(20, 16, 14, 0.98)');
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.moveTo(ax - halfSpan - 9, yBase - 4);
  ctx.quadraticCurveTo(ax - halfSpan * 0.56, yBase - rise * 0.42, ax - topSpan, yBase - rise);
  ctx.lineTo(ax + topSpan, yBase - rise);
  ctx.quadraticCurveTo(ax + halfSpan * 0.56, yBase - rise * 0.42, ax + halfSpan + 9, yBase - 4);
  ctx.quadraticCurveTo(ax + halfSpan * 0.5, yBase + 5, ax, yBase + 3);
  ctx.quadraticCurveTo(ax - halfSpan * 0.5, yBase + 5, ax - halfSpan - 9, yBase - 4);
  ctx.closePath();
  ctx.fill();

  for (let r = -6; r <= 6; r++) {
    const u = r / 6;
    const xTop = ax + u * topSpan;
    const xBot = ax + u * (halfSpan - 2);
    ctx.strokeStyle = r % 2 === 0 ? 'rgba(182, 162, 134, 0.22)' : 'rgba(14, 10, 8, 0.36)';
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(xTop, yBase - rise + 2);
    ctx.quadraticCurveTo((xTop + xBot) * 0.5, yBase - rise * 0.36, xBot, yBase + 2);
    ctx.stroke();
  }
  strokeDryBrushBranch(ctx, ax - topSpan - 3, yBase - rise - 1, ax, yBase - rise - 2.5, ax + topSpan + 3, yBase - rise - 1, 3.8, 3.8, rng, { inkRgb: '32, 26, 22', warmRgb: '148, 126, 98', bristles: 3, alpha: 0.88 });
  strokeDryBrushBranch(ctx, ax - halfSpan - 8, yBase - 2, ax, yBase + 4, ax + halfSpan + 8, yBase - 2, 2.0, 2.0, rng, { inkRgb: '20, 16, 12', warmRgb: '52, 42, 32', bristles: 3, alpha: 0.72 });

  return { canvas, w: W, h: H, ax, ay };
}


/** 19. 营寨青石雕柱（2 态：丹霞风化暖砂岩柱 / 苔痕灰石柱，告别粗黑框长方形！） */
function bakeStonePillarSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 104;
  const H = 138;
  const ax = 52;
  const ay = 116;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(15709 + variant * 157);
  const isMoss = variant === 1;

  const sLight = isMoss ? '152, 160, 150' : '176, 148, 118';
  const sMid   = isMoss ? '106, 114, 108' : '128, 104, 82';
  const sDark  = isMoss ? '54, 62, 58'    : '66, 52, 42';
  const lineOpt = { inkRgb: '40, 30, 22', warmRgb: sMid, bristles: 2, alpha: 0.64 };

  // 柔和落地阴影
  paintWetWashBlob(ctx, ax + 10, ay + 4, 28, 9.5, '26, 18, 12', 0.30, rng);

  // 1. 阶梯石础（温润矿物渐变）
  const baseG = ctx.createLinearGradient(ax - 20, ay - 9, ax + 20, ay + 5);
  baseG.addColorStop(0, `rgba(${sLight}, 0.96)`);
  baseG.addColorStop(0.55, `rgba(${sMid}, 0.96)`);
  baseG.addColorStop(1, `rgba(${sDark}, 0.97)`);
  ctx.fillStyle = baseG;
  ctx.beginPath(); ctx.roundRect(ax - 20, ay - 8, 40, 11, 2); ctx.fill();

  // 2. 略带收分的风化方石柱身（左侧暖光、右侧背阴、斧劈皴裂与分段刻槽）
  const shaftG = ctx.createLinearGradient(ax - 15, ay - 84, ax + 15, ay - 6);
  shaftG.addColorStop(0, `rgba(${sLight}, 0.96)`);
  shaftG.addColorStop(0.52, `rgba(${sMid}, 0.96)`);
  shaftG.addColorStop(1, `rgba(${sDark}, 0.98)`);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ax - 14.5, ay - 6);
  ctx.lineTo(ax - 13.0, ay - 82);
  ctx.lineTo(ax + 13.0, ay - 82);
  ctx.lineTo(ax + 14.5, ay - 6);
  ctx.closePath();
  ctx.fillStyle = shaftG;
  ctx.fill();
  ctx.clip();

  // 右侧背阴体面 + 左侧迎光亮棱
  ctx.fillStyle = 'rgba(32, 24, 18, 0.30)';
  ctx.fillRect(ax + 3, ay - 84, 14, 80);
  paintWetWashBlob(ctx, ax - 10, ay - 46, 8, 36, '240, 214, 178', 0.22, rng);

  // 叠石分缝与风蚀断纹
  ctx.strokeStyle = 'rgba(34, 24, 18, 0.38)'; ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(ax - 15, ay - 56); ctx.quadraticCurveTo(ax, ay - 54.5, ax + 15, ay - 56);
  ctx.moveTo(ax - 15, ay - 29); ctx.quadraticCurveTo(ax, ay - 28, ax + 15, ay - 29);
  ctx.moveTo(ax - 6, ay - 74); ctx.lineTo(ax - 4, ay - 46); ctx.lineTo(ax - 8, ay - 34);
  ctx.moveTo(ax + 4, ay - 50); ctx.lineTo(ax + 7, ay - 22);
  ctx.stroke();
  ctx.restore();

  // 3. 斗笠石柱帽与莲瓣收边
  const capG = ctx.createLinearGradient(ax - 22, ay - 94, ax + 22, ay - 80);
  capG.addColorStop(0, `rgba(${sLight}, 0.96)`);
  capG.addColorStop(0.55, `rgba(${sMid}, 0.97)`);
  capG.addColorStop(1, `rgba(${sDark}, 0.98)`);
  ctx.fillStyle = capG;
  ctx.beginPath();
  ctx.moveTo(ax - 22, ay - 82);
  ctx.lineTo(ax - 18, ay - 91);
  ctx.lineTo(ax + 18, ay - 91);
  ctx.lineTo(ax + 22, ay - 82);
  ctx.closePath();
  ctx.fill();

  // 断续枯笔勾棱 + 柱脚微苔
  strokeDryBrushBranch(ctx, ax - 14, ay - 7, ax - 13.5, ay - 44, ax - 13, ay - 82, 1.8, 1.5, rng, lineOpt);
  strokeDryBrushBranch(ctx, ax - 21, ay - 82, ax, ay - 81, ax + 21, ay - 82, 1.8, 1.6, rng, lineOpt);
  for (let m = 0; m < (isMoss ? 7 : 3); m++) {
    paintFoliageDab(
      ctx,
      ax + (rng() - 0.5) * 28,
      m === 0 ? (ay - 89) : (ay - 3 + (rng() - 0.5) * 6),
      4.5 + rng() * 3.5, 1.6, (rng() - 0.5) * 1.1,
      isMoss ? '56, 112, 74' : '116, 124, 76',
      isMoss ? 0.52 : 0.34, rng,
    );
  }
  return { canvas, w: W, h: H, ax, ay };
}

/** 20. 营寨削尖原木拒马离线水墨图元（多鬃枯笔老木桩 + 横梁 + 麻绳绑扎 + 柔墨投影） */
function bakeWoodBarricadeSprite() {
  if (typeof document === 'undefined') return null;
  const W = 136;
  const H = 84;
  const ax = 68;
  const ay = 64;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(16823);

  paintWetWashBlob(ctx, ax + 8, ay + 4, 48, 13, '26, 18, 12', 0.28, rng);

  const backWood = { inkRgb: '48, 32, 22', warmRgb: '98, 66, 42', bristles: 4, alpha: 0.90 };
  const foreWood = { inkRgb: '56, 38, 24', warmRgb: '126, 86, 54', bristles: 5, alpha: 0.94 };

  // 后排交叉削尖木刺
  for (const bx of [-27, 0, 27]) {
    strokeDryBrushBranch(ctx, ax + bx + 13, ay + 3, ax + bx, ay - 14, ax + bx - 13, ay - 33, 6.2, 2.0, rng, backWood);
  }
  // 粗壮横向主梁（枯笔暖褐木纹）
  strokeDryBrushBranch(ctx, ax - 42, ay - 14, ax, ay - 15.5, ax + 42, ay - 14, 8.6, 8.2, rng, {
    inkRgb: '50, 34, 22', warmRgb: '120, 82, 50', bristles: 6, alpha: 0.95,
  });
  // 前排交叉削尖木刺（尖端微泛削白木茬）
  for (const bx of [-27, 0, 27]) {
    strokeDryBrushBranch(ctx, ax + bx - 13, ay + 4, ax + bx, ay - 15, ax + bx + 14, ay - 37, 6.6, 1.8, rng, foreWood);
    ctx.strokeStyle = 'rgba(224, 194, 146, 0.56)'; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ax + bx + 9, ay - 29); ctx.lineTo(ax + bx + 14, ay - 37); ctx.stroke();
  }
  // 三处粗麻绳交叉捆扎
  for (const bx of [-27, 0, 27]) {
    ctx.strokeStyle = 'rgba(196, 166, 114, 0.86)'; ctx.lineWidth = 2.0; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ax + bx - 5, ay - 19); ctx.lineTo(ax + bx + 5, ay - 9);
    ctx.moveTo(ax + bx + 5, ay - 19); ctx.lineTo(ax + bx - 5, ay - 9);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(84, 62, 38, 0.48)'; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(ax + bx - 5, ay - 16); ctx.lineTo(ax + bx + 5, ay - 12); ctx.stroke();
  }
  return { canvas, w: W, h: H, ax, ay };
}

/** 21. 木质演武箭楼离线水墨主图元（风化石础 + 枯笔斜撑木架 + 挑出木箭台与护栏 + 宋明飞檐青黛瓦顶） */
function bakeWatchtowerSprite() {
  if (typeof document === 'undefined') return null;
  const W = 200;
  const H = 228;
  const ax = 100;
  const ay = 198;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(17911);

  paintWetWashBlob(ctx, ax + 16, ay + 6, 62, 18, '26, 18, 12', 0.30, rng);

  // 1. 两尊风化石柱础
  for (const bx of [ax - 32, ax + 32]) {
    const sg = ctx.createLinearGradient(bx - 10, ay - 8, bx + 10, ay + 5);
    sg.addColorStop(0, 'rgba(156, 138, 114, 0.95)');
    sg.addColorStop(1, 'rgba(66, 54, 44, 0.96)');
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.roundRect(bx - 9, ay - 7, 18, 11, 2); ctx.fill();
  }

  // 2. 四根枯笔老木立柱与 X 型斜撑木构
  const timberMain = { inkRgb: '44, 30, 20', warmRgb: '108, 74, 46', bristles: 5, alpha: 0.94 };
  const timberBrace = { inkRgb: '52, 36, 24', warmRgb: '96, 66, 42', bristles: 3, alpha: 0.88 };
  // 后侧暗木斜撑
  strokeDryBrushBranch(ctx, ax - 30, ay - 22, ax, ay - 41, ax + 28, ay - 58, 4.2, 3.8, rng, timberBrace);
  strokeDryBrushBranch(ctx, ax + 30, ay - 22, ax, ay - 41, ax - 28, ay - 58, 4.2, 3.8, rng, timberBrace);
  strokeDryBrushBranch(ctx, ax - 28, ay - 58, ax, ay - 73, ax + 26, ay - 88, 4.0, 3.6, rng, timberBrace);
  strokeDryBrushBranch(ctx, ax + 28, ay - 58, ax, ay - 73, ax - 26, ay - 88, 4.0, 3.6, rng, timberBrace);
  // 主木立柱
  strokeDryBrushBranch(ctx, ax - 32, ay - 4, ax - 29, ay - 46, ax - 26, ay - 92, 8.2, 7.0, rng, timberMain);
  strokeDryBrushBranch(ctx, ax + 32, ay - 4, ax + 29, ay - 46, ax + 26, ay - 92, 8.2, 7.0, rng, timberMain);
  // 侧面斜木梯（增加箭楼实景生活细节）
  strokeDryBrushBranch(ctx, ax - 12, ay + 1, ax - 15, ay - 44, ax - 18, ay - 90, 2.8, 2.4, rng, timberBrace);
  strokeDryBrushBranch(ctx, ax + 2, ay + 1, ax - 1, ay - 44, ax - 4, ay - 90, 2.8, 2.4, rng, timberBrace);
  for (let ly = ay - 12; ly >= ay - 80; ly -= 14) {
    const shift = ((ay - ly) / 90) * 6;
    ctx.strokeStyle = 'rgba(72, 50, 34, 0.78)'; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.moveTo(ax - 12 - shift, ly); ctx.lineTo(ax + 2 - shift, ly); ctx.stroke();
  }

  // 3. 挑出木箭台与箭栏立柱
  const deckG = ctx.createLinearGradient(ax - 46, ay - 99, ax + 46, ay - 87);
  deckG.addColorStop(0, 'rgba(132, 94, 60, 0.96)');
  deckG.addColorStop(0.55, 'rgba(94, 66, 42, 0.97)');
  deckG.addColorStop(1, 'rgba(54, 38, 26, 0.98)');
  ctx.fillStyle = deckG;
  ctx.beginPath(); ctx.roundRect(ax - 45, ay - 98, 90, 11, 2); ctx.fill();
  strokeDryBrushBranch(ctx, ax - 45, ay - 98, ax, ay - 99, ax + 45, ay - 98, 2.0, 2.0, rng, timberBrace);

  // 望楼顶柱与木护栏
  strokeDryBrushBranch(ctx, ax - 33, ay - 96, ax - 33, ay - 112, ax - 33, ay - 128, 6.0, 5.4, rng, timberMain);
  strokeDryBrushBranch(ctx, ax + 33, ay - 96, ax + 33, ay - 112, ax + 33, ay - 128, 6.0, 5.4, rng, timberMain);
  strokeDryBrushBranch(ctx, ax - 42, ay - 112, ax, ay - 112.5, ax + 42, ay - 112, 2.6, 2.4, rng, timberBrace);
  for (let bx = -36; bx <= 36; bx += 12) {
    ctx.strokeStyle = 'rgba(76, 54, 36, 0.85)'; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.moveTo(ax + bx, ay - 98); ctx.lineTo(ax + bx, ay - 112); ctx.stroke();
  }

  // 4. 箭楼飞檐青黛瓦顶（同源笔墨）
  const yBase = ay - 126;
  const halfSpan = 58;
  const rise = 31;
  const topSpan = 28;
  const rg = ctx.createLinearGradient(ax - halfSpan, yBase - rise, ax + halfSpan, yBase + 4);
  rg.addColorStop(0, 'rgba(74, 64, 54, 0.95)');
  rg.addColorStop(0.55, 'rgba(44, 38, 34, 0.97)');
  rg.addColorStop(1, 'rgba(22, 18, 16, 0.98)');
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.moveTo(ax - halfSpan - 8, yBase - 4);
  ctx.quadraticCurveTo(ax - halfSpan * 0.56, yBase - rise * 0.42, ax - topSpan, yBase - rise);
  ctx.lineTo(ax + topSpan, yBase - rise);
  ctx.quadraticCurveTo(ax + halfSpan * 0.56, yBase - rise * 0.42, ax + halfSpan + 8, yBase - 4);
  ctx.quadraticCurveTo(ax + halfSpan * 0.5, yBase + 4, ax, yBase + 2.5);
  ctx.quadraticCurveTo(ax - halfSpan * 0.5, yBase + 4, ax - halfSpan - 8, yBase - 4);
  ctx.closePath();
  ctx.fill();

  for (let r = -5; r <= 5; r++) {
    const u = r / 5;
    const xTop = ax + u * topSpan;
    const xBot = ax + u * (halfSpan - 2);
    ctx.strokeStyle = r % 2 === 0 ? 'rgba(182, 162, 134, 0.22)' : 'rgba(14, 10, 8, 0.36)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(xTop, yBase - rise + 2);
    ctx.quadraticCurveTo((xTop + xBot) * 0.5, yBase - rise * 0.36, xBot, yBase + 2);
    ctx.stroke();
  }
  strokeDryBrushBranch(ctx, ax - topSpan - 3, yBase - rise - 1, ax, yBase - rise - 2, ax + topSpan + 3, yBase - rise - 1, 3.4, 3.4, rng, { inkRgb: '34, 28, 24', warmRgb: '148, 126, 98', bristles: 3, alpha: 0.88 });
  strokeDryBrushBranch(ctx, ax - halfSpan - 7, yBase - 2, ax, yBase + 3.5, ax + halfSpan + 7, yBase - 2, 1.9, 1.9, rng, { inkRgb: '20, 16, 12', warmRgb: '52, 42, 32', bristles: 3, alpha: 0.72 });

  return { canvas, w: W, h: H, ax, ay };
}

/** 22. 锻铁三足火盆 / 古青铜香炉离线水墨底图（variant 0: 乌铁营寨火盆 / variant 1: 铜绿古寺香炉；火焰与袅袅青烟实时叠绘！） */
function bakeBrazierSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 86;
  const H = 82;
  const ax = 43;
  const ay = 64;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(18973 + variant * 139);
  const isBronze = variant === 1;

  paintWetWashBlob(ctx, ax + 5, ay + 4, 24, 8.5, '24, 16, 12', 0.30, rng);

  // 1. 三足曲腿支架
  const legOpt = isBronze
    ? { inkRgb: '42, 52, 46', warmRgb: '86, 112, 98', bristles: 3, alpha: 0.92 }
    : { inkRgb: '34, 30, 28', warmRgb: '82, 72, 66', bristles: 3, alpha: 0.94 };
  strokeDryBrushBranch(ctx, ax - 14, ay + 3, ax - 12, ay - 6, ax - 9, ay - 16, 4.2, 3.4, rng, legOpt);
  strokeDryBrushBranch(ctx, ax + 14, ay + 3, ax + 12, ay - 6, ax + 9, ay - 16, 4.2, 3.4, rng, legOpt);
  strokeDryBrushBranch(ctx, ax, ay + 5, ax, ay - 5, ax, ay - 15, 4.0, 3.2, rng, legOpt);

  // 2. 浑厚弧腹炉身（水彩金属过渡，取消黑描边）
  const bowlG = ctx.createLinearGradient(ax - 20, ay - 30, ax + 20, ay - 10);
  if (isBronze) {
    bowlG.addColorStop(0, 'rgba(116, 146, 126, 0.96)');
    bowlG.addColorStop(0.5, 'rgba(72, 92, 82, 0.97)');
    bowlG.addColorStop(1, 'rgba(38, 46, 42, 0.98)');
  } else {
    bowlG.addColorStop(0, 'rgba(104, 92, 84, 0.96)');
    bowlG.addColorStop(0.5, 'rgba(62, 54, 48, 0.97)');
    bowlG.addColorStop(1, 'rgba(30, 26, 24, 0.98)');
  }
  ctx.fillStyle = bowlG;
  ctx.beginPath();
  ctx.moveTo(ax - 19, ay - 27);
  ctx.quadraticCurveTo(ax - 18, ay - 11, ax, ay - 10);
  ctx.quadraticCurveTo(ax + 18, ay - 11, ax + 19, ay - 27);
  ctx.closePath();
  ctx.fill();

  // 厚沿铁箍 + 双耳环 + 迎光微亮斑
  ctx.fillStyle = isBronze ? 'rgba(54, 68, 60, 0.96)' : 'rgba(42, 36, 32, 0.96)';
  ctx.beginPath(); ctx.roundRect(ax - 21, ay - 31, 42, 5.5, 2); ctx.fill();
  paintWetWashBlob(ctx, ax - 10, ay - 20, 7, 5, isBronze ? '194, 224, 206' : '216, 192, 162', 0.24, rng);
  ctx.strokeStyle = isBronze ? 'rgba(62, 78, 68, 0.85)' : 'rgba(42, 36, 32, 0.88)'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(ax - 20, ay - 20, 3.4, 0, Math.PI * 2); ctx.arc(ax + 20, ay - 20, 3.4, 0, Math.PI * 2); ctx.stroke();

  // 铆钉细节
  ctx.fillStyle = isBronze ? 'rgba(154, 186, 164, 0.65)' : 'rgba(164, 144, 120, 0.55)';
  for (const rx of [-12, -4, 4, 12]) {
    ctx.beginPath(); ctx.arc(ax + rx, ay - 28.2, 1.1, 0, Math.PI * 2); ctx.fill();
  }
  return { canvas, w: W, h: H, ax, ay };
}

/** 23. 军营战旗旗杆与石座离线水墨底图（飘扬残破朱红战旗于运行期随风实时叠绘！） */
function bakeBannerPoleSprite() {
  if (typeof document === 'undefined') return null;
  const W = 54;
  const H = 114;
  const ax = 27;
  const ay = 98;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(19841);

  paintWetWashBlob(ctx, ax + 6, ay + 3, 16, 5.5, '24, 18, 12', 0.28, rng);
  // 石质插旗墩
  const sg = ctx.createLinearGradient(ax - 9, ay - 8, ax + 9, ay + 3);
  sg.addColorStop(0, 'rgba(154, 134, 110, 0.95)');
  sg.addColorStop(1, 'rgba(66, 54, 44, 0.97)');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.moveTo(ax - 9, ay + 2); ctx.lineTo(ax - 6.5, ay - 7); ctx.lineTo(ax + 6.5, ay - 7); ctx.lineTo(ax + 9, ay + 2);
  ctx.closePath(); ctx.fill();

  // 枯笔细长老木旗杆
  strokeDryBrushBranch(ctx, ax, ay - 5, ax - 0.8, ay - 44, ax, ay - 84, 3.8, 2.4, rng, {
    inkRgb: '44, 30, 20', warmRgb: '108, 74, 46', bristles: 3, alpha: 0.94,
  });
  // 枪尖铁顶与古铜缨环
  ctx.fillStyle = 'rgba(176, 182, 184, 0.94)';
  ctx.beginPath(); ctx.moveTo(ax, ay - 94); ctx.lineTo(ax - 3.2, ay - 83); ctx.lineTo(ax + 3.2, ay - 83); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(202, 158, 78, 0.90)';
  ctx.beginPath(); ctx.ellipse(ax, ay - 82, 3.8, 1.8, 0, 0, Math.PI * 2); ctx.fill();

  return { canvas, w: W, h: H, ax, ay };
}

/** 24. 演武大牛皮战鼓（variant 0: 完好朱漆铜钉战鼓 / variant 1: 劈裂残破战鼓） */
function bakeWarDrumSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 108;
  const H = 96;
  const ax = 54;
  const ay = 74;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(20929 + variant * 163);
  const woodOpt = { inkRgb: '46, 30, 20', warmRgb: '112, 74, 46', bristles: 4, alpha: 0.92 };

  if (variant === 1) {
    // 劈碎倾倒的残破战鼓
    paintWetWashBlob(ctx, ax + 5, ay + 5, 34, 11, '26, 18, 12', 0.24, rng);
    strokeDryBrushBranch(ctx, ax - 24, ay + 5, ax - 16, ay - 4, ax - 9, ay - 12, 4.6, 3.4, rng, woodOpt);
    strokeDryBrushBranch(ctx, ax + 22, ay + 6, ax + 14, ay - 4, ax + 7, ay - 13, 4.6, 3.4, rng, woodOpt);
    const dg = ctx.createLinearGradient(ax - 18, ay - 14, ax + 20, ay + 4);
    dg.addColorStop(0, 'rgba(136, 42, 32, 0.94)');
    dg.addColorStop(1, 'rgba(64, 20, 16, 0.96)');
    ctx.fillStyle = dg;
    ctx.beginPath(); ctx.ellipse(ax + 2, ay - 4, 20, 9, 0.18, 0, Math.PI * 2); ctx.fill();
    // 撕裂的焦黄牛皮鼓面
    ctx.fillStyle = 'rgba(208, 188, 146, 0.92)';
    ctx.beginPath();
    ctx.moveTo(ax - 12, ay - 6); ctx.lineTo(ax + 3, ay - 11); ctx.lineTo(ax + 15, ay - 2); ctx.lineTo(ax - 5, ay + 3);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(42, 26, 18, 0.65)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(ax - 4, ay - 9); ctx.lineTo(ax + 4, ay - 1); ctx.stroke();
    return { canvas, w: W, h: H, ax, ay };
  }

  paintWetWashBlob(ctx, ax + 7, ay + 5, 36, 12, '26, 18, 12', 0.30, rng);
  // 木架双斜腿与底部横档
  strokeDryBrushBranch(ctx, ax - 24, ay + 4, ax - 19, ay - 20, ax - 14, ay - 46, 6.2, 4.6, rng, woodOpt);
  strokeDryBrushBranch(ctx, ax + 24, ay + 4, ax + 19, ay - 20, ax + 14, ay - 46, 6.2, 4.6, rng, woodOpt);
  strokeDryBrushBranch(ctx, ax - 20, ay - 6, ax, ay - 7, ax + 20, ay - 6, 4.2, 4.0, rng, woodOpt);

  // 朱漆鼓身水彩球面渐变
  const bodyG = ctx.createRadialGradient(ax + 4, ay - 42, 4, ax, ay - 33, 28);
  bodyG.addColorStop(0, 'rgba(176, 56, 40, 0.97)');
  bodyG.addColorStop(0.55, 'rgba(126, 36, 26, 0.98)');
  bodyG.addColorStop(1, 'rgba(64, 18, 14, 0.99)');
  ctx.fillStyle = bodyG;
  ctx.beginPath(); ctx.ellipse(ax + 2, ay - 33, 25, 19, 0, 0, Math.PI * 2); ctx.fill();

  // 紧绷老牛皮鼓面（暖宣黄 + 微微击鼓中心暗印）
  const headG = ctx.createRadialGradient(ax - 10, ay - 35, 2, ax - 10, ay - 33, 16);
  headG.addColorStop(0, 'rgba(240, 224, 186, 0.97)');
  headG.addColorStop(0.7, 'rgba(214, 190, 146, 0.97)');
  headG.addColorStop(1, 'rgba(154, 130, 96, 0.97)');
  ctx.fillStyle = headG;
  ctx.beginPath(); ctx.ellipse(ax - 10, ay - 33, 10.5, 16, 0, 0, Math.PI * 2); ctx.fill();
  paintWetWashBlob(ctx, ax - 10, ay - 33, 5.5, 8, '124, 98, 66', 0.22, rng);

  // 古铜鼓钉圈
  ctx.fillStyle = 'rgba(214, 168, 78, 0.90)';
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2;
    ctx.beginPath(); ctx.arc(ax + 2 + Math.cos(a) * 12.5, ay - 33 + Math.sin(a) * 14.5, 1.5, 0, Math.PI * 2); ctx.fill();
  }
  return { canvas, w: W, h: H, ax, ay };
}

/** 25. 军营长枪兵架离线水墨图元（枯笔老木兵架 + 寒铁长枪/陌刀 + 褪色红缨，无粗黑卡通线） */
function bakeWeaponRackSprite() {
  if (typeof document === 'undefined') return null;
  const W = 104;
  const H = 104;
  const ax = 52;
  const ay = 86;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(22157);

  paintWetWashBlob(ctx, ax + 5, ay + 4, 36, 10, '26, 18, 12', 0.28, rng);
  const woodOpt = { inkRgb: '48, 32, 22', warmRgb: '112, 76, 48', bristles: 4, alpha: 0.93 };

  // 兵架立柱与上下横档
  strokeDryBrushBranch(ctx, ax - 27, ay + 2, ax - 27, ay - 22, ax - 27, ay - 46, 5.2, 4.6, rng, woodOpt);
  strokeDryBrushBranch(ctx, ax + 27, ay + 2, ax + 27, ay - 22, ax + 27, ay - 46, 5.2, 4.6, rng, woodOpt);
  strokeDryBrushBranch(ctx, ax - 32, ay - 36, ax, ay - 37, ax + 32, ay - 36, 4.2, 4.0, rng, woodOpt);
  strokeDryBrushBranch(ctx, ax - 32, ay - 14, ax, ay - 15, ax + 32, ay - 14, 4.4, 4.2, rng, woodOpt);

  // 4 杆斜倚长枪（白蜡木杆 + 寒青钢锋 + 柔红枪缨）
  const shafts = [-17, -5, 7, 19];
  for (let i = 0; i < shafts.length; i++) {
    const wx = shafts[i];
    const lean = (i - 1.5) * 1.4;
    strokeDryBrushBranch(ctx, ax + wx, ay + 2, ax + wx + lean * 0.5, ay - 28, ax + wx + lean, ay - 59, 2.8, 2.2, rng, {
      inkRgb: '68, 50, 36', warmRgb: '138, 106, 74', bristles: 2, alpha: 0.92,
    });
    const tx = ax + wx + lean;
    // 寒铁枪头渐变
    const tipG = ctx.createLinearGradient(tx - 3, ay - 72, tx + 3, ay - 57);
    tipG.addColorStop(0, 'rgba(232, 238, 242, 0.96)');
    tipG.addColorStop(0.6, 'rgba(154, 166, 174, 0.96)');
    tipG.addColorStop(1, 'rgba(72, 82, 88, 0.96)');
    ctx.fillStyle = tipG;
    ctx.beginPath();
    ctx.moveTo(tx, ay - 73);
    ctx.lineTo(tx - 3.2, ay - 58);
    ctx.lineTo(tx + 3.2, ay - 58);
    ctx.closePath();
    ctx.fill();
    // 隔杆缀暗红散穗枪缨
    if (i === 0 || i === 2) {
      paintWetWashBlob(ctx, tx, ay - 54, 4.2, 5.2, '166, 42, 34', 0.85, rng);
    }
  }
  return { canvas, w: W, h: H, ax, ay };
}

/** 26. 倾覆断轴粮车离线水墨图元（残破木车厢 + 断辕 + 裂辐木轮 + 散落干草，无粗黑卡通线） */
function bakeCartWreckSprite() {
  if (typeof document === 'undefined') return null;
  const W = 152;
  const H = 104;
  const ax = 72;
  const ay = 78;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(23417);
  const woodOpt = { inkRgb: '48, 32, 22', warmRgb: '116, 78, 48', bristles: 4, alpha: 0.93 };

  paintWetWashBlob(ctx, ax + 6, ay + 6, 58, 17, '26, 18, 12', 0.28, rng);
  // 车下散落枯黄粮草
  for (let k = 0; k < 12; k++) {
    paintFoliageDab(
      ctx,
      ax + (rng() - 0.5) * 72,
      ay + 2 + (rng() - 0.5) * 12,
      8 + rng() * 6, 1.8, (rng() - 0.5) * 0.9,
      k % 2 === 0 ? '176, 146, 86' : '136, 108, 62',
      0.56, rng,
    );
  }

  // 倾斜的破损木板车厢
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(-0.14);
  const boxG = ctx.createLinearGradient(-40, -32, 32, -4);
  boxG.addColorStop(0, 'rgba(138, 98, 62, 0.96)');
  boxG.addColorStop(0.55, 'rgba(98, 68, 44, 0.97)');
  boxG.addColorStop(1, 'rgba(54, 38, 24, 0.98)');
  ctx.fillStyle = boxG;
  ctx.beginPath(); ctx.roundRect(-40, -30, 70, 24, 2); ctx.fill();
  // 下缘阴影板与竖木板拼缝
  ctx.fillStyle = 'rgba(42, 28, 18, 0.36)';
  ctx.fillRect(-40, -14, 70, 8);
  ctx.strokeStyle = 'rgba(38, 24, 16, 0.44)'; ctx.lineWidth = 1.1;
  for (const vx of [-22, -4, 14]) {
    ctx.beginPath(); ctx.moveTo(vx, -30); ctx.lineTo(vx, -6); ctx.stroke();
  }
  // 厢内半露麻袋粮包
  ctx.fillStyle = 'rgba(182, 154, 108, 0.88)';
  ctx.beginPath(); ctx.ellipse(-10, -30, 14, 6.5, -0.08, 0, Math.PI * 2); ctx.fill();
  // 断裂向前伸出的木车辕
  strokeDryBrushBranch(ctx, 28, -14, 42, -9, 58, -3, 5.0, 3.6, rng, woodOpt);
  strokeDryBrushBranch(ctx, -40, -30, -4, -31, 30, -30, 2.2, 2.0, rng, woodOpt);
  ctx.restore();

  // 前侧风化木辐车轮（带旧铁轮箍）
  const wx = ax - 18, wy = ay - 9, wr = 16;
  ctx.strokeStyle = 'rgba(72, 50, 32, 0.94)'; ctx.lineWidth = 3.8;
  ctx.beginPath(); ctx.arc(wx, wy, wr, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(146, 106, 68, 0.56)'; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.arc(wx, wy, wr - 1.2, Math.PI * 0.9, Math.PI * 1.85); ctx.stroke();
  ctx.strokeStyle = 'rgba(64, 44, 28, 0.90)'; ctx.lineWidth = 2.0;
  for (let a = 0; a < 4; a++) {
    const ang = (a / 4) * Math.PI + 0.18;
    ctx.beginPath();
    ctx.moveTo(wx - Math.cos(ang) * (wr - 1), wy - Math.sin(ang) * (wr - 1));
    ctx.lineTo(wx + Math.cos(ang) * (wr - 1), wy + Math.sin(ang) * (wr - 1));
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(48, 34, 24, 0.96)';
  ctx.beginPath(); ctx.arc(wx, wy, 4.0, 0, Math.PI * 2); ctx.fill();

  return { canvas, w: W, h: H, ax, ay };
}


/** 27. 玄墨王城「重檐玄墨大殿」离线水墨巨型建筑图元（双层飞檐黑玉瓦顶 + 汉白玄石须弥座 + 朱漆金钉殿柱 + 描金「玄墨总坛」匾额！） */
function bakeCitadelPalaceHallSprite() {
  if (typeof document === 'undefined') return null;
  const W = 520;
  const H = 310;
  const ax = 260;
  const ay = 266;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(25117);

  // 1. 庄严大片柔墨落地投影
  paintWetWashBlob(ctx, ax + 22, ay + 8, 232, 42, '14, 14, 18', 0.42, rng);

  // 2. 三层收分玄石须弥高台基座 + 中央御阶
  const drawPlinth = (hw, y0, h, c0, c1) => {
    const g = ctx.createLinearGradient(ax - hw, y0, ax + hw, y0 + h);
    g.addColorStop(0, c0);
    g.addColorStop(0.55, c1);
    g.addColorStop(1, 'rgba(26, 28, 34, 0.98)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.roundRect(ax - hw, y0, hw * 2, h, 2); ctx.fill();
  };
  drawPlinth(210, ay - 20, 24, 'rgba(98, 102, 110, 0.97)', 'rgba(56, 60, 68, 0.98)');
  drawPlinth(192, ay - 36, 18, 'rgba(116, 120, 128, 0.97)', 'rgba(66, 70, 78, 0.98)');
  // 中央御阶踏步
  for (let s = 0; s < 5; s++) {
    const sy = ay - 32 + s * 7;
    ctx.fillStyle = s % 2 === 0 ? 'rgba(132, 136, 144, 0.94)' : 'rgba(78, 82, 90, 0.96)';
    ctx.fillRect(ax - 38, sy, 76, 6);
  }
  // 须弥座石栏望柱
  for (const bx of [-182, -138, -94, -46, 46, 94, 138, 182]) {
    ctx.fillStyle = 'rgba(124, 128, 136, 0.92)';
    ctx.fillRect(ax + bx - 3, ay - 46, 6, 12);
  }

  // 3. 大殿暗墨殿墙 + 六根朱漆金箍殿柱 + 深邃朱金殿门
  const wallG = ctx.createLinearGradient(ax - 175, ay - 135, ax + 175, ay - 34);
  wallG.addColorStop(0, 'rgba(48, 44, 46, 0.97)');
  wallG.addColorStop(0.5, 'rgba(30, 28, 32, 0.98)');
  wallG.addColorStop(1, 'rgba(18, 18, 22, 0.99)');
  ctx.fillStyle = wallG;
  ctx.fillRect(ax - 174, ay - 132, 348, 98);

  // 中央双扇朱漆铜钉巨门（微露殿内烛火暖光）
  const doorGlow = ctx.createRadialGradient(ax, ay - 62, 6, ax, ay - 62, 46);
  doorGlow.addColorStop(0, 'rgba(232, 132, 54, 0.42)');
  doorGlow.addColorStop(1, 'rgba(180, 56, 28, 0)');
  ctx.fillStyle = doorGlow;
  ctx.fillRect(ax - 44, ay - 106, 88, 72);

  ctx.fillStyle = 'rgba(104, 28, 22, 0.96)';
  ctx.fillRect(ax - 34, ay - 102, 68, 68);
  ctx.strokeStyle = 'rgba(214, 168, 82, 0.65)'; ctx.lineWidth = 1.4;
  ctx.strokeRect(ax - 34, ay - 102, 68, 68);
  ctx.beginPath(); ctx.moveTo(ax, ay - 102); ctx.lineTo(ax, ay - 34); ctx.stroke();

  // 六根粗壮褪色朱漆殿柱
  const colOpt = { inkRgb: '78, 22, 18', warmRgb: '146, 44, 34', bristles: 5, alpha: 0.95 };
  for (const cx0 of [-158, -104, -52, 52, 104, 158]) {
    strokeDryBrushBranch(ctx, ax + cx0, ay - 34, ax + cx0, ay - 84, ax + cx0, ay - 132, 11.0, 10.2, rng, colOpt);
    ctx.fillStyle = 'rgba(196, 156, 82, 0.72)';
    ctx.fillRect(ax + cx0 - 6, ay - 39, 12, 5);
  }

  // 4. 下层飞檐黑玉瓦顶
  const drawTierRoof = (yBase, halfSpan, rise, topSpan, ribs) => {
    const rg = ctx.createLinearGradient(ax - halfSpan, yBase - rise, ax + halfSpan, yBase + 8);
    rg.addColorStop(0, 'rgba(66, 72, 82, 0.97)');
    rg.addColorStop(0.5, 'rgba(34, 38, 46, 0.98)');
    rg.addColorStop(1, 'rgba(14, 16, 22, 0.99)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(ax - halfSpan - 18, yBase - 9);
    ctx.quadraticCurveTo(ax - halfSpan * 0.56, yBase - rise * 0.40, ax - topSpan, yBase - rise);
    ctx.lineTo(ax + topSpan, yBase - rise);
    ctx.quadraticCurveTo(ax + halfSpan * 0.56, yBase - rise * 0.40, ax + halfSpan + 18, yBase - 9);
    ctx.quadraticCurveTo(ax + halfSpan * 0.5, yBase + 8, ax, yBase + 4);
    ctx.quadraticCurveTo(ax - halfSpan * 0.5, yBase + 8, ax - halfSpan - 18, yBase - 9);
    ctx.closePath();
    ctx.fill();

    for (let r = -ribs; r <= ribs; r++) {
      const u = r / ribs;
      const xTop = ax + u * topSpan;
      const xBot = ax + u * (halfSpan - 2);
      ctx.strokeStyle = r % 2 === 0 ? 'rgba(162, 174, 188, 0.22)' : 'rgba(8, 10, 14, 0.42)';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(xTop, yBase - rise + 2);
      ctx.quadraticCurveTo((xTop + xBot) * 0.5, yBase - rise * 0.36, xBot, yBase + 3);
      ctx.stroke();
    }
    // 鎏金正脊与吻兽翘角
    strokeDryBrushBranch(ctx, ax - topSpan - 6, yBase - rise - 1, ax, yBase - rise - 3, ax + topSpan + 6, yBase - rise - 1, 4.6, 4.6, rng, {
      inkRgb: '34, 36, 42', warmRgb: '198, 162, 92', bristles: 3, alpha: 0.92,
    });
    // 两侧吻兽金尖
    ctx.fillStyle = 'rgba(208, 168, 86, 0.88)';
    ctx.beginPath(); ctx.moveTo(ax - topSpan - 4, yBase - rise); ctx.lineTo(ax - topSpan - 12, yBase - rise - 11); ctx.lineTo(ax - topSpan + 3, yBase - rise - 3); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(ax + topSpan + 4, yBase - rise); ctx.lineTo(ax + topSpan + 12, yBase - rise - 11); ctx.lineTo(ax + topSpan - 3, yBase - rise - 3); ctx.closePath(); ctx.fill();
  };

  drawTierRoof(ay - 126, 212, 46, 134, 15);
  // 重檐夹层暗楼与窗棂
  ctx.fillStyle = 'rgba(24, 24, 30, 0.98)';
  ctx.fillRect(ax - 124, ay - 196, 248, 30);
  ctx.strokeStyle = 'rgba(186, 148, 80, 0.42)'; ctx.lineWidth = 1.2;
  for (let wx = -104; wx <= 104; wx += 26) {
    ctx.strokeRect(ax + wx - 8, ay - 190, 16, 16);
  }
  // 上层主殿飞檐黑玉瓦顶
  drawTierRoof(ay - 192, 166, 52, 88, 12);

  // 5. 漆黑描金大殿匾额「玄墨总坛」
  ctx.fillStyle = 'rgba(20, 16, 18, 0.98)';
  ctx.beginPath(); ctx.roundRect(ax - 46, ay - 134, 92, 26, 2.5); ctx.fill();
  ctx.strokeStyle = 'rgba(218, 174, 88, 0.86)'; ctx.lineWidth = 1.4;
  ctx.strokeRect(ax - 42, ay - 130, 84, 18);
  ctx.fillStyle = '#f6dfaa';
  ctx.font = 'bold 13px "Songti SC", "STSong", serif';
  ctx.textAlign = 'center';
  ctx.fillText('玄墨总坛', ax, ay - 117);

  return { canvas, w: W, h: H, ax, ay };
}

/** 28. 玄墨内殿「玄玉龙纹祭坛」地面巨型石刻法阵（压入地面层，赋予终局内殿庄严仪式感！） */
function bakeCitadelDaisSprite() {
  if (typeof document === 'undefined') return null;
  const W = 440;
  const H = 260;
  const ax = 220;
  const ay = 130;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(26233);

  // 外圈柔墨晕染
  paintWetWashBlob(ctx, ax, ay, 205, 114, '16, 18, 24', 0.46, rng);

  // 双层玄墨石坛椭圆
  const g = ctx.createRadialGradient(ax, ay - 8, 22, ax, ay, 190);
  g.addColorStop(0, 'rgba(62, 68, 78, 0.88)');
  g.addColorStop(0.58, 'rgba(42, 46, 54, 0.84)');
  g.addColorStop(0.88, 'rgba(28, 30, 38, 0.68)');
  g.addColorStop(1, 'rgba(20, 22, 28, 0)');
  ctx.save();
  ctx.translate(ax, ay);
  ctx.scale(1, 0.54);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, 190, 0, Math.PI * 2); ctx.fill();

  // 鎏金与朱砂双环石刻纹
  ctx.strokeStyle = 'rgba(206, 162, 82, 0.46)'; ctx.lineWidth = 3.2;
  ctx.beginPath(); ctx.arc(0, 0, 162, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(168, 44, 34, 0.42)'; ctx.lineWidth = 2.0;
  ctx.beginPath(); ctx.arc(0, 0, 148, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(206, 162, 82, 0.34)'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(0, 0, 92, 0, Math.PI * 2); ctx.stroke();

  // 八卦方位放射刻线
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    ctx.strokeStyle = 'rgba(196, 158, 86, 0.28)'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 92, Math.sin(a) * 92);
    ctx.lineTo(Math.cos(a) * 162, Math.sin(a) * 162);
    ctx.stroke();
  }
  ctx.restore();

  return { canvas, w: W, h: H, ax, ay };
}

/** 29. 玄墨王城「玄墨蟠龙石柱」离线水墨图元（深玄黑玉柱身 + 鎏金龙纹箍 + 朱漆柱顶斗拱） */
function bakeObsidianPillarSprite() {
  if (typeof document === 'undefined') return null;
  const W = 112;
  const H = 166;
  const ax = 56;
  const ay = 142;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(27341);

  paintWetWashBlob(ctx, ax + 12, ay + 5, 32, 11, '14, 14, 18', 0.36, rng);

  // 阶梯玄石须弥座
  const baseG = ctx.createLinearGradient(ax - 24, ay - 12, ax + 24, ay + 5);
  baseG.addColorStop(0, 'rgba(104, 108, 118, 0.97)');
  baseG.addColorStop(0.55, 'rgba(60, 64, 72, 0.98)');
  baseG.addColorStop(1, 'rgba(28, 30, 36, 0.99)');
  ctx.fillStyle = baseG;
  ctx.beginPath(); ctx.roundRect(ax - 23, ay - 10, 46, 13, 2); ctx.fill();

  // 高大玄墨柱身
  const shaftG = ctx.createLinearGradient(ax - 15, ay - 112, ax + 15, ay - 8);
  shaftG.addColorStop(0, 'rgba(92, 98, 108, 0.97)');
  shaftG.addColorStop(0.45, 'rgba(48, 52, 60, 0.98)');
  shaftG.addColorStop(1, 'rgba(20, 22, 28, 0.99)');
  ctx.fillStyle = shaftG;
  ctx.beginPath();
  ctx.moveTo(ax - 15, ay - 8);
  ctx.lineTo(ax - 13.5, ay - 108);
  ctx.lineTo(ax + 13.5, ay - 108);
  ctx.lineTo(ax + 15, ay - 8);
  ctx.closePath();
  ctx.fill();

  // 鎏金蟠龙螺旋暗纹与朱金铜箍
  ctx.strokeStyle = 'rgba(212, 168, 82, 0.52)'; ctx.lineWidth = 2.0; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(ax - 11, ay - 22);
  ctx.bezierCurveTo(ax + 14, ay - 36, ax - 14, ay - 56, ax + 11, ay - 74);
  ctx.bezierCurveTo(ax - 12, ay - 88, ax + 10, ay - 98, ax, ay - 106);
  ctx.stroke();
  // 上下朱金环箍
  for (const hy of [ay - 22, ay - 96]) {
    ctx.fillStyle = 'rgba(154, 38, 28, 0.88)';
    ctx.fillRect(ax - 15, hy, 30, 6);
    ctx.fillStyle = 'rgba(218, 174, 86, 0.78)';
    ctx.fillRect(ax - 15, hy, 30, 1.8);
  }

  // 斗笠玄石柱冠 + 鎏金宝顶
  const capG = ctx.createLinearGradient(ax - 24, ay - 122, ax + 24, ay - 106);
  capG.addColorStop(0, 'rgba(104, 110, 120, 0.97)');
  capG.addColorStop(1, 'rgba(30, 32, 40, 0.99)');
  ctx.fillStyle = capG;
  ctx.beginPath();
  ctx.moveTo(ax - 24, ay - 108);
  ctx.lineTo(ax - 18, ay - 119);
  ctx.lineTo(ax + 18, ay - 119);
  ctx.lineTo(ax + 24, ay - 108);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(218, 174, 86, 0.90)';
  ctx.beginPath(); ctx.arc(ax, ay - 123, 4.2, 0, Math.PI * 2); ctx.fill();

  return { canvas, w: W, h: H, ax, ay };
}


/** 30. 北域雪岭「覆雪寒松」（2 态：苍黛针叶云团 + 枝顶厚实宣白积雪帽） */
function bakeSnowPineSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 280;
  const H = 265;
  const ax = 140;
  const ay = 230;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(28411 + variant * 157);

  paintWetWashBlob(ctx, ax + 12, ay + 5, 58, 16, '88, 108, 126', 0.24, rng);

  const dir = variant === 0 ? 1 : -1;
  strokeDryBrushBranch(ctx, ax, ay + 2, ax - dir * 16, ay - 66, ax + dir * 12, ay - 148, 12.5, 4.4, rng, {
    inkRgb: '34, 38, 44', warmRgb: '78, 86, 94', bristles: 5, alpha: 0.92,
  });

  const pads = variant === 0
    ? [
        { x: ax - 58, y: ay - 94,  rx: 50, ry: 19 },
        { x: ax + 56, y: ay - 116, rx: 52, ry: 21 },
        { x: ax - 18, y: ay - 150, rx: 56, ry: 23 },
        { x: ax + 22, y: ay - 168, rx: 46, ry: 19 },
      ]
    : [
        { x: ax + 58, y: ay - 100, rx: 52, ry: 20 },
        { x: ax - 52, y: ay - 124, rx: 54, ry: 21 },
        { x: ax + 6,  y: ay - 160, rx: 60, ry: 24 },
      ];

  for (const pd of pads) {
    strokeDryBrushBranch(ctx, ax, pd.y + 24, (ax + pd.x) * 0.5, pd.y + 8, pd.x, pd.y + 2, 4.6, 1.5, rng, {
      inkRgb: '36, 40, 46', warmRgb: '82, 90, 98', bristles: 3, alpha: 0.85,
    });
    // 冷黛松针底染
    paintWetWashBlob(ctx, pd.x, pd.y + 4, pd.rx * 0.96, pd.ry * 0.95, '30, 52, 58', 0.62, rng);
    paintWetWashBlob(ctx, pd.x, pd.y - 1, pd.rx * 0.86, pd.ry * 0.84, '48, 82, 82', 0.52, rng);
    for (let k = 0; k < 34; k++) {
      const fx = pd.x + (rng() - 0.5) * pd.rx * 1.65;
      const fy = pd.y + (rng() - 0.5) * pd.ry * 1.1;
      for (let n = -2; n <= 2; n++) {
        const na = -Math.PI * 0.5 + n * 0.32 + (rng() - 0.5) * 0.2;
        const nl = 7 + rng() * 5;
        ctx.strokeStyle = k % 2 === 0 ? 'rgba(24, 44, 50, 0.76)' : 'rgba(54, 90, 88, 0.68)';
        ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + Math.cos(na) * nl, fy + Math.sin(na) * nl); ctx.stroke();
      }
    }
    // 松云顶部蓬松宣白积雪帽（让雪岭苍松一眼有冬韵！）
    paintWetWashBlob(ctx, pd.x - 4, pd.y - pd.ry * 0.42, pd.rx * 0.82, pd.ry * 0.52, '232, 242, 250', 0.84, rng);
    paintWetWashBlob(ctx, pd.x + 6, pd.y - pd.ry * 0.48, pd.rx * 0.54, pd.ry * 0.36, '248, 252, 255', 0.88, rng);
  }
  return { canvas, w: W, h: H, ax, ay };
}

/** 31. 北域雪岭「覆雪寒岩」（2 态：冷青玄武岩 + 斧劈暗皴 + 顶部厚积雪） */
function bakeSnowRockSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 184;
  const H = 150;
  const ax = 92;
  const ay = 126;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(29513 + variant * 139);

  paintWetWashBlob(ctx, ax + 14, ay + 5, 58, 14, '76, 96, 118', 0.21, rng);
  paintWetWashBlob(ctx, ax + 2, ay + 3, 42, 10, '64, 84, 104', 0.19, rng);

  const peakH = variant === 0 ? 64 : 48;
  const halfW = variant === 0 ? 46 : 54;
  const pts = [
    [ax - halfW, ay + 4],
    [ax - halfW * 0.84, ay - peakH * 0.48],
    [ax - halfW * 0.34, ay - peakH * 0.94],
    [ax + halfW * 0.12, ay - peakH],
    [ax + halfW * 0.58, ay - peakH * 0.62],
    [ax + halfW * 0.92, ay - peakH * 0.22],
    [ax + halfW * 0.84, ay + 6],
  ];
  const g = ctx.createLinearGradient(ax - halfW, ay - peakH, ax + halfW, ay);
  g.addColorStop(0, 'rgba(136, 154, 168, 0.94)');
  g.addColorStop(0.55, 'rgba(84, 102, 118, 0.95)');
  g.addColorStop(1, 'rgba(46, 58, 70, 0.96)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.clip();
  for (let k = 0; k < 18; k++) {
    const sx = ax - halfW * 0.2 + rng() * halfW * 1.1;
    const sy = ay - peakH * (0.1 + rng() * 0.85);
    const len = 14 + rng() * 24;
    ctx.strokeStyle = `rgba(26, 36, 48, ${(0.18 + rng() * 0.24).toFixed(3)})`;
    ctx.lineWidth = 2.0 + rng() * 3.8;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + len * 0.36, sy + len * 0.82); ctx.stroke();
  }
  // 岩顶覆雪
  paintWetWashBlob(ctx, ax - halfW * 0.12, ay - peakH * 0.78, halfW * 0.66, peakH * 0.34, '236, 246, 254', 0.90, rng);
  ctx.restore();

  // 岩脚覆雪碎石咬合
  for (let k = 0; k < 5; k++) {
    ctx.fillStyle = k % 2 === 0 ? 'rgba(98, 116, 132, 0.56)' : 'rgba(222, 234, 244, 0.62)';
    ctx.beginPath(); ctx.ellipse(ax + (rng() - 0.5) * halfW * 1.6, ay + 5 + (rng() - 0.4) * 4, 4.2 + rng() * 3.8, 2.0 + rng() * 1.2, (rng() - 0.5) * 0.4, 0, Math.PI * 2); ctx.fill();
  }

  return { canvas, w: W, h: H, ax, ay };
}

/** 32. 北域雪岭「覆霜青石柱」（冷灰青石 + 柱帽厚雪，彻底替换雪地里的暖砂岩柱！） */
function bakeSnowPillarSprite() {
  if (typeof document === 'undefined') return null;
  const W = 104;
  const H = 138;
  const ax = 52;
  const ay = 116;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(30619);

  paintWetWashBlob(ctx, ax + 10, ay + 4, 28, 9.5, '84, 104, 124', 0.26, rng);

  const baseG = ctx.createLinearGradient(ax - 20, ay - 9, ax + 20, ay + 5);
  baseG.addColorStop(0, 'rgba(154, 168, 180, 0.96)');
  baseG.addColorStop(1, 'rgba(66, 78, 90, 0.98)');
  ctx.fillStyle = baseG;
  ctx.beginPath(); ctx.roundRect(ax - 20, ay - 8, 40, 11, 2); ctx.fill();

  const shaftG = ctx.createLinearGradient(ax - 15, ay - 84, ax + 15, ay - 6);
  shaftG.addColorStop(0, 'rgba(148, 164, 178, 0.96)');
  shaftG.addColorStop(0.55, 'rgba(98, 112, 126, 0.97)');
  shaftG.addColorStop(1, 'rgba(52, 64, 76, 0.98)');
  ctx.fillStyle = shaftG;
  ctx.beginPath();
  ctx.moveTo(ax - 14.5, ay - 6); ctx.lineTo(ax - 13, ay - 82); ctx.lineTo(ax + 13, ay - 82); ctx.lineTo(ax + 14.5, ay - 6);
  ctx.closePath(); ctx.fill();

  ctx.strokeStyle = 'rgba(34, 46, 58, 0.36)'; ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(ax - 14, ay - 54); ctx.lineTo(ax + 14, ay - 54);
  ctx.moveTo(ax - 14, ay - 28); ctx.lineTo(ax + 14, ay - 28);
  ctx.stroke();

  // 石帽 + 顶部蓬松积雪
  ctx.fillStyle = 'rgba(84, 98, 112, 0.98)';
  ctx.beginPath();
  ctx.moveTo(ax - 22, ay - 82); ctx.lineTo(ax - 18, ay - 91); ctx.lineTo(ax + 18, ay - 91); ctx.lineTo(ax + 22, ay - 82);
  ctx.closePath(); ctx.fill();
  paintWetWashBlob(ctx, ax, ay - 92, 22, 6.5, '240, 248, 255', 0.92, rng);
  paintWetWashBlob(ctx, ax - 14, ay - 7, 10, 4, '234, 244, 252', 0.72, rng);

  return { canvas, w: W, h: H, ax, ay };
}

/** 33. 绝壁剑冢「古剑石阵祭坛」（水墨裂纹青石圆坛 + 6 柄斜插风雪古残剑，取代两条单薄细圆线！） */
function bakeSwordTombAltarSprite() {
  if (typeof document === 'undefined') return null;
  const W = 400;
  const H = 250;
  const ax = 200;
  const ay = 132;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(31727);

  paintWetWashBlob(ctx, ax, ay + 4, 178, 92, '76, 94, 112', 0.30, rng);

  // 龟裂冷青石板圆坛
  ctx.save();
  ctx.translate(ax, ay);
  ctx.scale(1, 0.52);
  const g = ctx.createRadialGradient(0, -10, 18, 0, 0, 164);
  g.addColorStop(0, 'rgba(136, 152, 166, 0.86)');
  g.addColorStop(0.65, 'rgba(98, 114, 128, 0.80)');
  g.addColorStop(0.92, 'rgba(74, 90, 104, 0.45)');
  g.addColorStop(1, 'rgba(74, 90, 104, 0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, 164, 0, Math.PI * 2); ctx.fill();

  // 双环剑纹石刻
  ctx.strokeStyle = 'rgba(42, 54, 68, 0.52)'; ctx.lineWidth = 3.2;
  ctx.beginPath(); ctx.arc(0, 0, 146, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(218, 234, 246, 0.56)'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(0, 0, 118, 0, Math.PI * 2); ctx.stroke();
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    ctx.strokeStyle = 'rgba(44, 58, 72, 0.34)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * 60, Math.sin(a) * 60); ctx.lineTo(Math.cos(a) * 146, Math.sin(a) * 146); ctx.stroke();
  }
  ctx.restore();

  // 沿坛边斜插 6 柄风雪古残剑（赋予「绝壁剑冢」灵魂！）
  const swords = [
    [-124, -18, -0.22], [-86, -54, -0.14], [92, -52, 0.16],
    [126, -14, 0.24],   [-108, 46, -0.18], [108, 44, 0.18],
  ];
  for (const [ox, oy, tilt] of swords) {
    const sx = ax + ox, sy = ay + oy;
    paintWetWashBlob(ctx, sx + 4, sy + 2, 12, 4.5, '46, 60, 74', 0.28, rng);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(tilt);
    // 寒铁剑身
    ctx.fillStyle = 'rgba(176, 194, 208, 0.94)';
    ctx.beginPath(); ctx.moveTo(-2.4, 0); ctx.lineTo(-1.8, -32); ctx.lineTo(1.8, -32); ctx.lineTo(2.4, 0); ctx.closePath(); ctx.fill();
    // 剑格与剑柄
    ctx.fillStyle = 'rgba(54, 62, 72, 0.96)';
    ctx.fillRect(-7, -34, 14, 3);
    ctx.fillRect(-1.8, -44, 3.6, 11);
    ctx.fillStyle = 'rgba(198, 166, 98, 0.85)';
    ctx.beginPath(); ctx.arc(0, -45, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  return { canvas, w: W, h: H, ax, ay };
}

/** 34. 霜岭听雪断亭离线水墨主图元（覆雪翘角飞檐 + 四柱石台 + 暖黄寒灯） */
function bakeSnowPavilionSprite() {
  if (typeof document === 'undefined') return null;
  const W = 210;
  const H = 195;
  const ax = 105;
  const ay = 164;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(32843);

  paintWetWashBlob(ctx, ax + 14, ay + 6, 72, 20, '82, 102, 122', 0.28, rng);

  // 八角青石亭台
  const baseG = ctx.createLinearGradient(ax - 56, ay - 10, ax + 56, ay + 8);
  baseG.addColorStop(0, 'rgba(164, 178, 190, 0.96)');
  baseG.addColorStop(1, 'rgba(78, 92, 106, 0.98)');
  ctx.fillStyle = baseG;
  ctx.beginPath(); ctx.ellipse(ax, ay + 2, 56, 19, 0, 0, Math.PI * 2); ctx.fill();
  paintWetWashBlob(ctx, ax - 18, ay - 4, 24, 7, '236, 246, 254', 0.65, rng);

  // 四根风化老木亭柱与坐栏
  const colOpt = { inkRgb: '48, 38, 34', warmRgb: '98, 76, 62', bristles: 4, alpha: 0.94 };
  for (const cx0 of [-38, -16, 16, 38]) {
    strokeDryBrushBranch(ctx, ax + cx0, ay - 2, ax + cx0, ay - 44, ax + cx0, ay - 84, 6.2, 5.6, rng, colOpt);
  }
  strokeDryBrushBranch(ctx, ax - 38, ay - 22, ax, ay - 20, ax + 38, ay - 22, 3.6, 3.4, rng, colOpt);

  // 飞檐青黛瓦顶 + 厚实白雪覆顶
  const yBase = ay - 82;
  const halfSpan = 74;
  const rise = 44;
  const rg = ctx.createLinearGradient(ax - halfSpan, yBase - rise, ax + halfSpan, yBase + 6);
  rg.addColorStop(0, 'rgba(72, 86, 98, 0.96)');
  rg.addColorStop(0.55, 'rgba(42, 52, 62, 0.98)');
  rg.addColorStop(1, 'rgba(22, 28, 36, 0.99)');
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.moveTo(ax - halfSpan - 10, yBase - 4);
  ctx.quadraticCurveTo(ax - halfSpan * 0.45, yBase - rise * 0.45, ax, yBase - rise);
  ctx.quadraticCurveTo(ax + halfSpan * 0.45, yBase - rise * 0.45, ax + halfSpan + 10, yBase - 4);
  ctx.quadraticCurveTo(ax, yBase + 8, ax - halfSpan - 10, yBase - 4);
  ctx.closePath();
  ctx.fill();

  // 蓬松积雪覆盖亭顶
  const sg = ctx.createLinearGradient(ax, yBase - rise, ax, yBase + 2);
  sg.addColorStop(0, 'rgba(248, 252, 255, 0.96)');
  sg.addColorStop(0.7, 'rgba(224, 238, 248, 0.90)');
  sg.addColorStop(1, 'rgba(196, 216, 232, 0.72)');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.moveTo(ax - halfSpan - 4, yBase - 7);
  ctx.quadraticCurveTo(ax - halfSpan * 0.42, yBase - rise * 0.48, ax, yBase - rise - 2);
  ctx.quadraticCurveTo(ax + halfSpan * 0.42, yBase - rise * 0.48, ax + halfSpan + 4, yBase - 7);
  ctx.quadraticCurveTo(ax + halfSpan * 0.35, yBase - 14, ax, yBase - 12);
  ctx.quadraticCurveTo(ax - halfSpan * 0.35, yBase - 14, ax - halfSpan - 4, yBase - 7);
  ctx.closePath();
  ctx.fill();
  // 亭尖宝顶
  ctx.fillStyle = 'rgba(186, 152, 86, 0.92)';
  ctx.beginPath(); ctx.arc(ax, yBase - rise - 4, 4.2, 0, Math.PI * 2); ctx.fill();

  return { canvas, w: W, h: H, ax, ay };
}


/** 35. 离线水墨芦苇掩体丛（3 态：0=暮沙枯金秋苇 / 1=苍青湿滩浓苇 / 2=北域寒霜覆雪芦苇，取代稀疏细折线！） */
function bakeReedClusterSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 136;
  const H = 108;
  const ax = 68;
  const ay = 90;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(33941 + variant * 173);

  const isSnow = variant === 2;
  const isOlive = variant === 1;

  // 1. 柔和湿画根部土影与浓密草底晕染
  paintWetWashBlob(ctx, ax + 3, ay + 3, 42, 11, isSnow ? '82, 100, 118' : '44, 36, 22', 0.28, rng);
  paintWetWashBlob(ctx, ax, ay - 6, 36, 14, isSnow ? '104, 122, 134' : (isOlive ? '68, 76, 46' : '98, 82, 48'), 0.30, rng);

  // 2. 分层手绘弯垂苇叶（底叶深、前叶亮，营造饱满掩体层次）
  const leafColors = isSnow
    ? ['rgba(78, 96, 108, 0.76)', 'rgba(116, 134, 144, 0.72)', 'rgba(154, 170, 178, 0.66)']
    : isOlive
      ? ['rgba(58, 68, 40, 0.82)', 'rgba(88, 96, 56, 0.78)', 'rgba(128, 122, 74, 0.72)']
      : ['rgba(84, 68, 38, 0.82)', 'rgba(126, 102, 56, 0.78)', 'rgba(166, 138, 82, 0.72)'];

  ctx.lineCap = 'round';
  for (let i = 0; i < 18; i++) {
    const u = (i / 17) - 0.5;
    const bx = ax + u * 64 + (rng() - 0.5) * 6;
    const by = ay + (rng() - 0.5) * 7;
    const h = 34 + (1 - Math.abs(u) * 0.9) * 26 + rng() * 14;
    const bend = u * 26 + (rng() - 0.5) * 18;
    const tipX = bx + bend;
    const tipY = by - h;
    const midX = bx + bend * 0.42;
    const midY = by - h * 0.56;

    // 苇秆（自然粗细收尖）
    ctx.strokeStyle = leafColors[i % 3];
    ctx.lineWidth = 1.6 + rng() * 1.1;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(midX, midY, tipX, tipY);
    ctx.stroke();

    // 两侧披拂宽苇叶（水墨撇捺叶瓣）
    if (i % 2 === 0) {
      const dir = (i % 4 === 0 ? 1 : -1);
      ctx.strokeStyle = leafColors[(i + 1) % 3];
      ctx.lineWidth = 1.9 + rng() * 0.8;
      ctx.beginPath();
      ctx.moveTo(midX, midY + 4);
      ctx.quadraticCurveTo(midX + dir * (12 + rng() * 8), midY - 6, midX + dir * (22 + rng() * 10), midY + 8);
      ctx.stroke();
    }

    // 3. 蓬松水墨芦花穗（3 层羽毛状湿染笔触，彻底取代生硬小圆点！）
    if (h > 44 && rng() > 0.24) {
      const pAng = Math.atan2(tipY - midY, tipX - midX) + Math.PI * 0.5;
      ctx.save();
      ctx.translate(tipX, tipY);
      ctx.rotate(pAng);
      const plumeBase = isSnow ? 'rgba(210, 224, 236, 0.82)' : 'rgba(208, 188, 146, 0.80)';
      const plumeHi   = isSnow ? 'rgba(246, 252, 255, 0.92)' : 'rgba(244, 234, 206, 0.88)';
      const plumeDark = isSnow ? 'rgba(132, 152, 168, 0.55)' : 'rgba(132, 110, 72, 0.52)';
      ctx.fillStyle = plumeBase;
      ctx.beginPath(); ctx.ellipse(0, -6, 3.4, 8.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = plumeHi;
      ctx.beginPath(); ctx.ellipse(-1.6, -7.5, 2.3, 6.4, -0.22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = plumeDark;
      ctx.beginPath(); ctx.ellipse(1.5, -4.5, 1.9, 5.6, 0.24, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }
  return { canvas, w: W, h: H, ax, ay };
}


// =========================================================================
// Phase E1-R4.1c · 宋元/岭南写意「苍劲树皮皴法与离线雨林古木烘焙管线」
// 彻底根治“树干太直、缺乏树皮纹理”：
// 1) paintGnarledBarkSpine：多点弯曲脊线 + 横向圆柱明暗体面 + 宋元解索皴/披麻皴深裂树纹 + 受光飞白亮脊 + 树瘤涡纹 + 暗缝青苔 + 枯笔断续墨边；
// 2) 四套离线精绘精灵（擎天盘根母榕 / 岭南写意朱红老木棉×3 / 虬曲垂藤古榕×3 / 望天巨木×2），运行期单次 drawImage 保持 60+ FPS！
// =========================================================================

function sampleCatmullSpine(ctrlPts, segsPerSpan = 8) {
  const out = [];
  if (!ctrlPts || ctrlPts.length < 2) return out;
  for (let i = 0; i < ctrlPts.length - 1; i++) {
    const p0 = ctrlPts[Math.max(0, i - 1)];
    const p1 = ctrlPts[i];
    const p2 = ctrlPts[i + 1];
    const p3 = ctrlPts[Math.min(ctrlPts.length - 1, i + 2)];
    for (let s = 0; s < segsPerSpan; s++) {
      const t = s / segsPerSpan;
      const t2 = t * t;
      const t3 = t2 * t;
      const x = 0.5 * (
        (2 * p1[0])
        + (-p0[0] + p2[0]) * t
        + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2
        + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3
      );
      const y = 0.5 * (
        (2 * p1[1])
        + (-p0[1] + p2[1]) * t
        + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2
        + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3
      );
      const w = p1[2] + (p2[2] - p1[2]) * t;
      out.push({ x, y, w, nx: 0, ny: 1, u: 0 });
    }
  }
  const last = ctrlPts[ctrlPts.length - 1];
  out.push({ x: last[0], y: last[1], w: last[2], nx: 0, ny: 1, u: 1 });
  const n = out.length;
  for (let i = 0; i < n; i++) {
    const a = out[Math.max(0, i - 1)];
    const b = out[Math.min(n - 1, i + 1)];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    out[i].nx = -dy / len;
    out[i].ny = dx / len;
    out[i].u = i / Math.max(1, n - 1);
  }
  return out;
}

/**
 * 宋元解索皴苍劲树干/粗枝/老根精绘原语：
 * - 非直尺多段曲脊 + 树节凹凸起伏（gnarlAmp）
 * - 三维圆柱受光体面（受光灰褐 -> 中调树皮 -> 背阴焦墨 -> 微弱石绿环境反光）
 * - 密集顺纹解索皴裂纹 + 受光飞白亮脊 + 横向鳞裂 + 螺旋树瘤涡纹 + 暗缝点苔 + 断续干笔轮廓
 */
function paintGnarledBarkSpine(ctx, ctrlPts, rng, {
  litRgb = '128, 114, 96',
  midRgb = '74, 63, 52',
  darkRgb = '32, 26, 21',
  bounceRgb = '58, 86, 68',
  fissureCount = 14,
  knotCount = 2,
  mossCount = 8,
  gnarlAmp = 0.14,
  segsPerSpan = 8,
  fadeTop = false,
  fadeTip = false,
} = {}) {
  const pts = sampleCatmullSpine(ctrlPts, segsPerSpan);
  if (pts.length < 3) return pts;
  const n = pts.length;
  const phaseA = rng() * Math.PI * 2;
  const phaseB = rng() * Math.PI * 2;

  // 注入有机凹凸树节起伏（拒绝平滑水管！）
  const knots = [];
  for (let k = 0; k < knotCount; k++) {
    knots.push({
      u: 0.18 + ((k + 0.35 + rng() * 0.35) / Math.max(1, knotCount)) * 0.64,
      lat: (rng() - 0.5) * 0.65,
      rad: 0.18 + rng() * 0.16,
    });
  }
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const gnarl = 1
      + gnarlAmp * Math.sin(p.u * 13.5 + phaseA) * (1 - p.u * 0.3)
      + gnarlAmp * 0.55 * Math.cos(p.u * 23.0 + phaseB);
    let bump = 0;
    for (let k = 0; k < knots.length; k++) {
      const du = (p.u - knots[k].u) / 0.09;
      bump += Math.exp(-du * du) * 0.18;
    }
    p.hw = Math.max(1.2, p.w * 0.5 * (gnarl + bump));
  }

  const traceSubRibbon = (latL, latR) => {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const px = p.x + p.nx * p.hw * latL;
      const py = p.y + p.ny * p.hw * latL;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    for (let i = n - 1; i >= 0; i--) {
      const p = pts[i];
      const px = p.x + p.nx * p.hw * latR;
      const py = p.y + p.ny * p.hw * latR;
      ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  ctx.save();
  // 1) 建立树干剪裁区域，所有皴纹严格贴合树身绝不溢出！
  traceSubRibbon(-1.0, 1.0);
  ctx.save();
  ctx.clip();

  // 2) 三维圆柱纵向叠层体面（左受光暖灰 -> 中调苍褐 -> 右侧浓墨暗面 -> 最右微弱林间青绿反光！）
  const bands = [
    [-1.08,  1.08, midRgb,    0.96],
    [-1.06, -0.22, litRgb,    0.66],
    [-0.98, -0.56, litRgb,    0.42],
    [ 0.12,  1.08, darkRgb,   0.64],
    [ 0.48,  1.08, darkRgb,   0.52],
    [ 0.78,  1.08, bounceRgb, 0.28],
  ];
  for (let b = 0; b < bands.length; b++) {
    const [l0, l1, rgb, al] = bands[b];
    if (fadeTop || fadeTip) {
      const g = ctx.createLinearGradient(pts[0].x, pts[0].y, pts[n - 1].x, pts[n - 1].y);
      g.addColorStop(0, `rgba(${rgb}, ${al})`);
      g.addColorStop(0.72, `rgba(${rgb}, ${(al * 0.92).toFixed(3)})`);
      g.addColorStop(1, `rgba(${rgb}, ${(fadeTop ? al * 0.22 : 0.05).toFixed(3)})`);
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = `rgba(${rgb}, ${al})`;
    }
    traceSubRibbon(l0, l1);
    ctx.fill();
  }

  // 3) 宋元「解索皴 / 披麻皴」顺纹深裂树皮沟壑 + 受光侧飞白亮脊（核心纹理！）
  ctx.lineCap = 'round';
  for (let f = 0; f < fissureCount; f++) {
    const baseLat = -0.84 + (f / Math.max(1, fissureCount - 1)) * 1.68 + (rng() - 0.5) * 0.14;
    const uStart = rng() * 0.26;
    const uEnd = Math.min(1, uStart + 0.36 + rng() * 0.62);
    const twistFreq = 7.5 + rng() * 8.5;
    const twistPhase = rng() * Math.PI * 2;
    const twistAmp = 0.08 + rng() * 0.12;
    const lwBase = Math.max(0.8, (pts[0].w * 0.022) + rng() * 1.45);
    const darkAl = 0.28 + rng() * 0.44;
    const litAl = 0.18 + rng() * 0.24;

    // 预采样当前裂纹路径（遇树瘤自动绕行！）
    const crackPts = [];
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      if (p.u < uStart || p.u > uEnd) continue;
      let lat = baseLat + Math.sin(p.u * twistFreq + twistPhase) * twistAmp;
      for (let k = 0; k < knots.length; k++) {
        const du = p.u - knots[k].u;
        const dl = lat - knots[k].lat;
        const dist2 = (du * du) / 0.008 + (dl * dl) / 0.08;
        if (dist2 < 1.8) {
          const push = Math.exp(-dist2 * 1.2) * 0.36 * (dl >= 0 ? 1 : -1);
          lat += push;
        }
      }
      crackPts.push({
        x: p.x + p.nx * p.hw * lat,
        y: p.y + p.ny * p.hw * lat,
        nx: p.nx,
        ny: p.ny,
        u: p.u,
      });
    }
    if (crackPts.length < 3) continue;

    // 3a) 深裂墨沟（带随机枯笔断点）
    ctx.strokeStyle = `rgba(${darkRgb}, ${darkAl.toFixed(3)})`;
    ctx.lineWidth = lwBase;
    for (let s = 1; s < crackPts.length; s++) {
      if (rng() < 0.14) continue; // 飞白断笔呼吸感
      ctx.beginPath();
      ctx.moveTo(crackPts[s - 1].x, crackPts[s - 1].y);
      ctx.lineTo(crackPts[s].x, crackPts[s].y);
      ctx.stroke();
    }
    // 3b) 紧贴裂纹受光侧的干笔亮脊（制造 3D 凹凸树皮片块感！）
    if (baseLat < 0.55) {
      ctx.strokeStyle = `rgba(${litRgb}, ${litAl.toFixed(3)})`;
      ctx.lineWidth = Math.max(0.75, lwBase * 0.85);
      for (let s = 1; s < crackPts.length; s++) {
        if (rng() < 0.24) continue;
        const a = crackPts[s - 1];
        const b = crackPts[s];
        const off = lwBase * 1.25;
        ctx.beginPath();
        ctx.moveTo(a.x - a.nx * off, a.y - a.ny * off);
        ctx.lineTo(b.x - b.nx * off, b.y - b.ny * off);
        ctx.stroke();
      }
    }
  }

  // 4) 横向鳞片皴 / 老皮横裂短笔（打破纯竖条感，真实表现木棉与老榕苍皮！）
  const crossCount = Math.max(6, Math.floor(fissureCount * 0.65));
  for (let c = 0; c < crossCount; c++) {
    const idx = Math.floor((0.08 + rng() * 0.82) * (n - 1));
    const p = pts[idx];
    const lat = (rng() - 0.5) * 1.3;
    const span = (0.18 + rng() * 0.34) * p.hw;
    const cx0 = p.x + p.nx * p.hw * lat;
    const cy0 = p.y + p.ny * p.hw * lat;
    ctx.strokeStyle = `rgba(${darkRgb}, ${(0.24 + rng() * 0.32).toFixed(3)})`;
    ctx.lineWidth = 0.85 + rng() * 1.1;
    ctx.beginPath();
    ctx.moveTo(cx0 - p.nx * span, cy0 - p.ny * span);
    ctx.quadraticCurveTo(cx0, cy0 + (rng() - 0.5) * 5, cx0 + p.nx * span, cy0 + p.ny * span);
    ctx.stroke();
  }

  // 5) 螺旋树节 / 树瘤涡纹（点睛老树苍劲沧桑感！）
  for (let k = 0; k < knots.length; k++) {
    const kn = knots[k];
    const idx = Math.min(n - 2, Math.max(1, Math.floor(kn.u * (n - 1))));
    const p = pts[idx];
    const kx = p.x + p.nx * p.hw * kn.lat;
    const ky = p.y + p.ny * p.hw * kn.lat;
    const kr = Math.max(4.5, p.hw * kn.rad);
    const tangAng = Math.atan2(pts[idx + 1].y - pts[idx - 1].y, pts[idx + 1].x - pts[idx - 1].x);
    ctx.save();
    ctx.translate(kx, ky);
    ctx.rotate(tangAng);
    ctx.fillStyle = `rgba(${darkRgb}, 0.55)`;
    ctx.beginPath(); ctx.ellipse(0, 0, kr * 1.15, kr * 0.58, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(${litRgb}, 0.42)`;
    ctx.lineWidth = 1.15;
    ctx.beginPath(); ctx.ellipse(-1.2, -0.8, kr * 1.45, kr * 0.78, 0, Math.PI * 0.9, Math.PI * 2.1); ctx.stroke();
    ctx.strokeStyle = `rgba(${darkRgb}, 0.62)`;
    ctx.lineWidth = 1.0;
    ctx.beginPath(); ctx.ellipse(0.5, 0.5, kr * 0.65, kr * 0.34, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  // 6) 树皮暗缝青苔湿晕与微粒地衣（绝非生硬绿条！）
  for (let m = 0; m < mossCount; m++) {
    const idx = Math.floor((0.04 + rng() * 0.72) * (n - 1));
    const p = pts[idx];
    const lat = -0.75 + rng() * 1.5;
    const mx = p.x + p.nx * p.hw * lat;
    const my = p.y + p.ny * p.hw * lat;
    const mr = 4 + rng() * Math.min(18, p.hw * 0.48);
    paintWetWashBlob(ctx, mx, my, mr, mr * 0.62, m % 2 === 0 ? '48, 118, 72' : '74, 142, 86', 0.38 + rng() * 0.24, rng);
    paintFoliageDab(ctx, mx + (rng() - 0.5) * mr, my + (rng() - 0.5) * mr * 0.5, 4 + rng() * 4, 2.0, rng() * 3, '96, 168, 102', 0.42, rng);
  }

  ctx.restore(); // end clip

  // 7) 干笔飞白外轮廓线（左侧淡暖干笔 + 右侧焦墨重压，告别统一黑描边！）
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.strokeStyle = side < 0 ? `rgba(${darkRgb}, 0.52)` : `rgba(${darkRgb}, 0.80)`;
    for (let i = 1; i < n; i++) {
      if (rng() < 0.16) continue;
      const a = pts[i - 1];
      const b = pts[i];
      ctx.lineWidth = side < 0 ? (0.9 + rng() * 0.9) : (1.35 + rng() * 1.3);
      ctx.beginPath();
      ctx.moveTo(a.x + a.nx * a.hw * side, a.y + a.ny * a.hw * side);
      ctx.lineTo(b.x + b.nx * b.hw * side, b.y + b.ny * b.hw * side);
      ctx.stroke();
    }
  }
  ctx.restore();
  return pts;
}

/** 苍翠雨林古木自然入地根基（彻底消灭“尖锐 V 字蜘蛛脚”！用柔焦暗苔底影 + 短平贴地渐隐板根 + 碎草苔笔触融地） */
function paintGroundedRainforestRootBase(ctx, ax, ay, baseW, rng, {
  inkRgb = '34, 28, 22',
  warmRgb = '112, 98, 82',
  moss = true,
} = {}) {
  // 1) 多层柔焦湿地荫影（先把树脚稳稳压进泥土里）
  paintWetWashBlob(ctx, ax + 6, ay + 6, baseW * 3.1, baseW * 0.92, '10, 28, 20', 0.34, rng);
  paintWetWashBlob(ctx, ax, ay + 4, baseW * 1.65, baseW * 0.56, '22, 24, 18', 0.32, rng);

  // 2) 3–4 股贴地平展、末端柔和消隐的短圆板根（顺着地面水平摊开而非硬扎斜直线！）
  const roots = [
    [ax - baseW * 0.28, ay - 10, ax - baseW * 0.72, ay + 2, ax - baseW * 1.28, ay + 5, baseW * 0.42, 1.4],
    [ax + baseW * 0.26, ay - 9,  ax + baseW * 0.68, ay + 3, ax + baseW * 1.22, ay + 6, baseW * 0.40, 1.4],
    [ax - baseW * 0.05, ay - 4,  ax - baseW * 0.22, ay + 6, ax - baseW * 0.45, ay + 11, baseW * 0.30, 1.2],
  ];
  for (let i = 0; i < roots.length; i++) {
    const r = roots[i];
    strokeDryBrushBranch(ctx, r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], rng, {
      inkRgb, warmRgb, bristles: 4, alpha: 0.64,
    });
  }

  // 3) 压住根土接缝的柔和青苔水晕与细草笔触（彻底消除树干悬浮感！）
  if (moss) {
    paintWetWashBlob(ctx, ax - baseW * 0.55, ay + 4, baseW * 0.72, baseW * 0.26, '44, 102, 62', 0.46, rng);
    paintWetWashBlob(ctx, ax + baseW * 0.50, ay + 5, baseW * 0.68, baseW * 0.24, '54, 114, 68', 0.42, rng);
    for (let k = 0; k < 12; k++) {
      const gx = ax + (rng() - 0.5) * baseW * 2.5;
      const gy = ay + 2 + (rng() - 0.5) * 9;
      paintFoliageDab(ctx, gx, gy, 5.5 + rng() * 6.5, 2.2 + rng() * 1.6, (rng() - 0.5) * 0.9,
        k % 2 === 0 ? '42, 98, 58' : '74, 134, 78', 0.52, rng);
    }
  }
}

/** A. 离线精绘「擎天建木 · 盘根母榕」（960×740，多股盘错绞干 + 宋元解索皴树皮 + 抱地老根 + 探崖横枝与360笔水墨华盖！） */
function bakeMotherTreeSprite() {
  if (typeof document === 'undefined') return null;
  const W = 960;
  const H = 740;
  const ax = 360;
  const ay = 590;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(9103);

  // 1) 偏左上柔焦树荫与覆苔根丘
  paintWetWashBlob(ctx, ax - 18, ay + 18, 235, 76, '10, 32, 22', 0.34, rng);
  paintWetWashBlob(ctx, ax - 35, ay + 34, 175, 58, '28, 68, 46', 0.24, rng);

  // 2) 左下角被粗老虬根半吞的 3 级风化残破青苔古石阶
  const steps = [
    { x: ax - 134, y: ay + 58, w: 54, h: 15, rot: -0.44 },
    { x: ax - 160, y: ay + 78, w: 50, h: 14, rot: -0.40 },
    { x: ax - 184, y: ay + 98, w: 46, h: 13, rot: -0.36 },
  ];
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i];
    ctx.save();
    ctx.translate(st.x, st.y);
    ctx.rotate(st.rot);
    ctx.fillStyle = 'rgba(12, 28, 22, 0.28)';
    ctx.beginPath(); ctx.roundRect(-st.w * 0.5 + 2, -st.h * 0.5 + 4, st.w, st.h, 3); ctx.fill();
    ctx.fillStyle = i % 2 === 0 ? '#68776e' : '#586860';
    ctx.strokeStyle = 'rgba(22, 32, 26, 0.58)';
    ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.roundRect(-st.w * 0.5, -st.h * 0.5, st.w, st.h, 3); ctx.fill(); ctx.stroke();
    paintWetWashBlob(ctx, -st.w * 0.2, -2, st.w * 0.32, 5, '62, 136, 82', 0.62, rng);
    ctx.restore();
  }

  // 3) 背后远侧盘根与主躯体暗底（消除多股绞干缝隙漏底）
  paintGnarledBarkSpine(ctx, [
    [ax - 4,   ay + 24,  238],
    [ax - 22,  ay - 90,  218],
    [ax - 54,  ay - 225, 226],
    [ax - 98,  ay - 385, 255],
    [ax - 136, ay - 565, 288],
  ], rng, {
    litRgb: '104, 92, 78', midRgb: '56, 48, 40', darkRgb: '24, 19, 15',
    fissureCount: 38, knotCount: 3, mossCount: 16, gnarlAmp: 0.08, fadeTop: true,
  });

  // 4) 四股苍劲盘绕的古榕绞干脊柱（彻底打破平滑圆锥感！每股皆有独立凹凸木纹与光影！）
  const braidedCords = [
    // 左外侧强力曲脊（自高处扭折下来抱住左侧古石阶！）
    {
      pts: [
        [ax - 178, ay - 545, 76],
        [ax - 132, ay - 355, 72],
        [ax - 118, ay - 185, 80],
        [ax - 102, ay - 48,  74],
        [ax - 128, ay + 24,  58],
        [ax - 172, ay + 54,  34],
        [ax - 212, ay + 50,  12],
      ],
      fissures: 18, knots: 2, moss: 8,
    },
    // 左前绞合老筋（向下斜缠抱入石阶内沿）
    {
      pts: [
        [ax - 92,  ay - 535, 68],
        [ax - 74,  ay - 320, 62],
        [ax - 52,  ay - 140, 66],
        [ax - 68,  ay - 12,  56],
        [ax - 96,  ay + 46,  42],
        [ax - 126, ay + 84,  24],
        [ax - 152, ay + 104,  9],
      ],
      fissures: 15, knots: 2, moss: 7,
    },
    // 右侧外缘盘柱（向上分探入马远横枝！）
    {
      pts: [
        [ax + 12,  ay - 530, 74],
        [ax + 34,  ay - 325, 72],
        [ax + 68,  ay - 165, 78],
        [ax + 92,  ay - 36,  72],
        [ax + 126, ay + 16,  52],
        [ax + 178, ay + 24,  30],
        [ax + 228, ay + 18,  10],
      ],
      fissures: 18, knots: 2, moss: 8,
    },
    // 右前抱地曲根（环拱树洞右唇，蜿蜒潜入泉眼岸土！）
    {
      pts: [
        [ax + 26,  ay - 215, 58],
        [ax + 52,  ay - 96,  54],
        [ax + 68,  ay - 4,   48],
        [ax + 98,  ay + 42,  36],
        [ax + 138, ay + 68,  20],
        [ax + 176, ay + 82,   8],
      ],
      fissures: 12, knots: 1, moss: 6,
    },
  ];
  for (let i = 0; i < braidedCords.length; i++) {
    const bc = braidedCords[i];
    paintGnarledBarkSpine(ctx, bc.pts, rng, {
      litRgb: i % 2 === 0 ? '138, 122, 102' : '124, 110, 92',
      midRgb: i % 2 === 0 ? '76, 65, 54' : '66, 56, 46',
      darkRgb: '26, 21, 16',
      fissureCount: bc.fissures,
      knotCount: bc.knots,
      mossCount: bc.moss,
      gnarlAmp: 0.14,
      fadeTip: true,
    });
  }

  // 根际蜿蜒入土的 6 缕枯笔细须根（轻盈自然过渡到地面，彻底消除贴片感！）
  const fineRootTips = [
    [ax - 196, ay + 52, ax - 224, ay + 58, ax - 252, ay + 52, 8.5, 1.4],
    [ax - 142, ay + 96, ax - 166, ay + 114, ax - 192, ay + 122, 7.5, 1.2],
    [ax - 74,  ay + 42, ax - 84,  ay + 72,  ax - 98,  ay + 96,  6.5, 1.2],
    [ax + 206, ay + 20, ax + 240, ay + 14,  ax + 272, ay + 22,  8.0, 1.4],
    [ax + 158, ay + 74, ax + 186, ay + 92,  ax + 214, ay + 96,  7.0, 1.2],
    [ax + 68,  ay + 36, ax + 82,  ay + 62,  ax + 96,  ay + 84,  6.0, 1.1],
  ];
  for (const fr of fineRootTips) {
    strokeDryBrushBranch(ctx, fr[0], fr[1], fr[2], fr[3], fr[4], fr[5], fr[6], fr[7], rng, {
      inkRgb: '34, 28, 22', warmRgb: '112, 98, 82', bristles: 5, alpha: 0.72,
    });
  }

  // 5) 马远「探崖斜枝」：自树干中上部 (y = -195..-165) 向右下方曲折横探 420px 的苍劲大横枝（全景与微距均完整入画！）
  paintGnarledBarkSpine(ctx, [
    [ax + 22,  ay - 186, 46],
    [ax + 108, ay - 210, 36],
    [ax + 206, ay - 196, 28],
    [ax + 305, ay - 178, 20],
    [ax + 392, ay - 166, 12],
    [ax + 458, ay - 174,  5],
  ], rng, {
    litRgb: '132, 118, 98', midRgb: '72, 62, 50', darkRgb: '26, 21, 16',
    fissureCount: 14, knotCount: 2, mossCount: 9, gnarlAmp: 0.16,
  });
  // 横枝上方折角分出的 3 股苍劲次枝与枯笔细梢
  const boughSubBranches = [
    [ax + 142, ay - 204, ax + 188, ay - 246, ax + 248, ay - 266, 16, 4.5],
    [ax + 258, ay - 186, ax + 312, ay - 224, ax + 372, ay - 238, 12, 3.2],
    [ax + 344, ay - 172, ax + 394, ay - 144, ax + 438, ay - 134,  9, 2.2],
    [ax - 115, ay - 245, ax - 195, ay - 275, ax - 265, ay - 262, 22, 5.5],
  ];
  for (const sb of boughSubBranches) {
    strokeDryBrushBranch(ctx, sb[0], sb[1], sb[2], sb[3], sb[4], sb[5], sb[6], sb[7], rng, {
      inkRgb: '32, 26, 20', warmRgb: '116, 102, 84', bristles: 7, alpha: 0.92,
    });
  }

  // 6) 树皮暗缝贴生木质菌褶（灵芝/木耳群：深褐底影 + 褶皱波浪缘 + 极克制淡青微光边，彻底取代漂浮蓝椭圆贴纸与斜拉晾衣绳绿藤！）
  const shelfClusters = [
    { x: ax - 114, y: ay - 76,  caps: [[0, 0, 16, 6.2], [-8, 5, 11, 4.5], [9, 6, 9, 3.8]] },
    { x: ax - 124, y: ay - 134, caps: [[0, 0, 13, 5.2], [7, 4, 9, 3.6]] },
    { x: ax - 132, y: ay - 188, caps: [[0, 0, 14, 5.4], [-6, 5, 10, 4.0]] },
    { x: ax - 98,  y: ay - 26,  caps: [[0, 0, 11, 4.4], [6, 3, 7, 3.0]] },
  ];
  for (let scI = 0; scI < shelfClusters.length; scI++) {
    const cl = shelfClusters[scI];
    // 暗缝苔影垫底，让菌褶真正“长在树皮里”
    paintWetWashBlob(ctx, cl.x, cl.y + 4, 22, 11, '18, 28, 22', 0.45, rng);
    for (let ci = 0; ci < cl.caps.length; ci++) {
      const [ox, oy, rx, ry] = cl.caps[ci];
      const fx = cl.x + ox;
      const fy = cl.y + oy;
      // 菌褶下方深褐背影
      ctx.fillStyle = 'rgba(20, 18, 16, 0.72)';
      ctx.beginPath();
      ctx.ellipse(fx, fy + 2.2, rx * 0.96, ry * 0.85, -0.14, 0, Math.PI * 2);
      ctx.fill();
      // 扇形波浪边缘木质灵芝/荧光木耳主体（内褐外青苍，极自然过渡！）
      const fg = ctx.createRadialGradient(fx - rx * 0.2, fy - ry * 0.2, 1, fx, fy, rx);
      fg.addColorStop(0, '#444c44');
      fg.addColorStop(0.58, '#4e7c74');
      fg.addColorStop(0.90, '#7cc6b8');
      fg.addColorStop(1, 'rgba(136, 222, 208, 0.75)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(fx - rx, fy + 1);
      ctx.bezierCurveTo(fx - rx * 0.7, fy - ry * 1.25, fx - rx * 0.15, fy - ry * 0.85, fx + rx * 0.15, fy - ry * 1.18);
      ctx.bezierCurveTo(fx + rx * 0.55, fy - ry * 1.15, fx + rx * 0.95, fy - ry * 0.35, fx + rx, fy + 1.5);
      ctx.quadraticCurveTo(fx, fy + ry * 0.82, fx - rx, fy + 1);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(18, 30, 26, 0.52)';
      ctx.lineWidth = 0.85;
      ctx.stroke();
    }
  }
  // 顺着树皮沟壑自然攀爬的细碎苔蔓点叶（不再横空拉一根直绿线！）
  for (let v = 0; v < 22; v++) {
    const u = v / 22;
    const vx = ax - 96 + u * 125 + Math.sin(u * 12) * 16;
    const vy = ay - 20 - u * 165 + Math.cos(u * 9) * 8;
    paintFoliageDab(ctx, vx, vy, 6 + rng() * 5, 2.4 + rng() * 1.4, (rng() - 0.5) * 1.4,
      v % 2 === 0 ? '42, 102, 60' : '68, 134, 80', 0.58, rng);
  }

  // 7) 宋元写意华盖（3 层通透湿染云底 + 340 笔「混点 / 攒三聚五」国画墨叶点染，轻盈透枝！）
  const canopyZones = [
    { x: ax - 195, y: ay - 305, rx: 145, ry: 56 },
    { x: ax - 30,  y: ay - 335, rx: 168, ry: 62 },
    { x: ax + 155, y: ay - 272, rx: 132, ry: 48 },
    { x: ax + 310, y: ay - 235, rx: 118, ry: 42 },
    { x: ax + 425, y: ay - 196, rx:  82, ry: 32 },
  ];
  for (let c = 0; c < canopyZones.length; c++) {
    const cz = canopyZones[c];
    paintWetWashBlob(ctx, cz.x + 8, cz.y + 10, cz.rx * 1.06, cz.ry * 0.96, '14, 48, 36', 0.44, rng);
    paintWetWashBlob(ctx, cz.x, cz.y, cz.rx * 0.95, cz.ry * 0.88, '34, 92, 66', 0.46, rng);
    paintWetWashBlob(ctx, cz.x - 14, cz.y - 10, cz.rx * 0.68, cz.ry * 0.62, '76, 146, 98', 0.36, rng);
  }
  const leafPalettes = [
    ['16, 52, 38', 0.68, 95],
    ['34, 96, 66', 0.72, 115],
    ['64, 142, 92', 0.68, 90],
    ['118, 186, 116', 0.56, 55],
  ];
  for (let p = 0; p < leafPalettes.length; p++) {
    const [rgb, al, cnt] = leafPalettes[p];
    for (let k = 0; k < cnt; k++) {
      const cz = canopyZones[Math.floor(rng() * canopyZones.length)];
      const ang = rng() * Math.PI * 2;
      const rr = Math.pow(rng(), 0.62);
      const lx = cz.x + Math.cos(ang) * cz.rx * rr + (p === 3 ? -12 : (p === 0 ? 8 : 0));
      const ly = cz.y + Math.sin(ang) * cz.ry * rr + (p === 3 ? -8 : (p === 0 ? 8 : 0));
      paintFoliageDab(ctx, lx, ly, 11 + rng() * 12, 4.2 + rng() * 3.5, (rng() - 0.5) * 1.1, rgb, al * (0.7 + rng() * 0.35), rng);
    }
  }

  return { canvas, w: W, h: H, ax, ay };
}

/** B. 离线精绘「岭南写意朱红老木棉」（3 种非对称苍劲曲干变体：斜探古干 / 卧风弧干 / 双干交柯） */
function bakeCrimsonKapokSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 380;
  const H = 340;
  const ax = 190;
  const ay = 294;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(6217 + variant * 193);

  // 柔和斑驳树影 + 树下散落朱红木棉落瓣
  paintWetWashBlob(ctx, ax + 12, ay + 6, 86, 24, '18, 30, 22', 0.28, rng);
  for (let f = 0; f < 10; f++) {
    paintFoliageDab(ctx, ax + (rng() - 0.5) * 135, ay + 3 + (rng() - 0.5) * 24, 6 + rng() * 4, 2.4, rng() * 3.1, f % 2 === 0 ? '214, 56, 44' : '238, 102, 66', 0.64, rng);
  }

  const barkOpts = {
    litRgb: '146, 136, 122', midRgb: '86, 78, 70', darkRgb: '36, 31, 27',
    bounceRgb: '64, 92, 74', fissureCount: 14, knotCount: 2, mossCount: 6, gnarlAmp: 0.16,
  };
  const boughOpts = { inkRgb: '42, 36, 30', warmRgb: '134, 124, 110', bristles: 6, alpha: 0.92 };

  let trunkPts = [];
  let limbs = [];
  let blossomClusters = [];

  if (variant === 0) {
    // 变体 0：苍劲 S 弯斜探老木棉（先向左拗、再向右舒展，铁画银钩露骨枯枝！）
    trunkPts = [
      [ax - 4,  ay + 4,   34],
      [ax - 18, ay - 38,  26],
      [ax - 22, ay - 88,  20],
      [ax - 4,  ay - 134, 15],
      [ax + 18, ay - 166,  9],
    ];
    limbs = [
      [ax - 20, ay - 96,  ax - 62, ay - 108, ax - 114, ay - 122, 11.0, 2.6],
      [ax - 74, ay - 112, ax - 94, ay - 142, ax - 118, ay - 162,  5.5, 1.5],
      [ax - 12, ay - 126, ax - 42, ay - 166, ax - 68,  ay - 196,  8.5, 2.0],
      [ax + 2,  ay - 142, ax + 48, ay - 152, ax + 102, ay - 144,  9.5, 2.2],
      [ax + 48, ay - 148, ax + 78, ay - 176, ax + 108, ay - 192,  5.2, 1.4],
      [ax + 14, ay - 162, ax + 6,  ay - 198, ax + 24,  ay - 222,  6.5, 1.6],
    ];
    blossomClusters = [
      { x: ax - 106, y: ay - 126, r: 34 },
      { x: ax - 110, y: ay - 162, r: 28 },
      { x: ax - 62,  y: ay - 192, r: 36 },
      { x: ax + 22,  y: ay - 216, r: 34 },
      { x: ax + 96,  y: ay - 148, r: 36 },
      { x: ax + 102, y: ay - 188, r: 30 },
      { x: ax - 14,  y: ay - 160, r: 26 },
    ];
  } else if (variant === 1) {
    // 变体 1：临水卧风曲干木棉（整体向右大幅斜倾，一枝低掠水面，极具宋元小品气韵！）
    trunkPts = [
      [ax - 22, ay + 4,   34],
      [ax - 2,  ay - 36,  26],
      [ax + 24, ay - 82,  21],
      [ax + 16, ay - 128, 15],
      [ax - 6,  ay - 162,  8],
    ];
    limbs = [
      [ax + 20, ay - 86,  ax + 68, ay - 96,  ax + 124, ay - 114, 10.5, 2.4],
      [ax + 78, ay - 100, ax + 106, ay - 130, ax + 132, ay - 148, 5.2, 1.4],
      [ax + 16, ay - 118, ax - 32, ay - 134, ax - 84,  ay - 142,  9.0, 2.2],
      [ax - 40, ay - 136, ax - 68, ay - 166, ax - 96,  ay - 182,  5.0, 1.4],
      [ax + 4,  ay - 148, ax + 34, ay - 182, ax + 58,  ay - 208,  7.2, 1.8],
      [ax - 4,  ay - 158, ax - 24, ay - 192, ax - 14,  ay - 214,  5.8, 1.5],
    ];
    blossomClusters = [
      { x: ax + 118, y: ay - 116, r: 34 },
      { x: ax + 124, y: ay - 150, r: 28 },
      { x: ax + 54,  y: ay - 202, r: 36 },
      { x: ax - 16,  y: ay - 208, r: 32 },
      { x: ax - 82,  y: ay - 144, r: 34 },
      { x: ax - 92,  y: ay - 180, r: 28 },
    ];
  } else {
    // 变体 2：双干错落老木棉（主干拗折高挺，旁生一曲枝低垂呼应）
    trunkPts = [
      [ax + 6,  ay + 4,   32],
      [ax + 20, ay - 40,  24],
      [ax + 4,  ay - 96,  19],
      [ax - 18, ay - 142, 14],
      [ax - 28, ay - 178,  8],
    ];
    paintGnarledBarkSpine(ctx, [
      [ax - 6,  ay + 2,   22],
      [ax - 26, ay - 36,  16],
      [ax - 54, ay - 78,  11],
      [ax - 92, ay - 108,  5],
    ], rng, { ...barkOpts, fissureCount: 8, knotCount: 1, mossCount: 3 });
    limbs = [
      [ax + 6,  ay - 94,  ax + 54, ay - 112, ax + 106, ay - 134,  9.5, 2.2],
      [ax + 54, ay - 114, ax + 78, ay - 148, ax + 104, ay - 172,  5.2, 1.4],
      [ax - 14, ay - 138, ax + 24, ay - 172, ax + 48,  ay - 204,  7.4, 1.8],
      [ax - 24, ay - 166, ax - 64, ay - 184, ax - 102, ay - 196,  6.8, 1.6],
      [ax - 58, ay - 82,  ax - 88, ay - 122, ax - 118, ay - 136,  5.4, 1.5],
    ];
    blossomClusters = [
      { x: ax + 102, y: ay - 136, r: 34 },
      { x: ax + 98,  y: ay - 172, r: 28 },
      { x: ax + 44,  y: ay - 198, r: 34 },
      { x: ax - 96,  y: ay - 192, r: 32 },
      { x: ax - 110, y: ay - 132, r: 32 },
      { x: ax - 28,  y: ay - 178, r: 26 },
    ];
  }

  // 主干 + 自然入地根基（消除尖锐斜棍脚！） + 枯笔折枝
  paintGnarledBarkSpine(ctx, trunkPts, rng, barkOpts);
  paintGroundedRainforestRootBase(ctx, trunkPts[0][0], ay + 2, 22, rng, { inkRgb: '40, 34, 28', warmRgb: '128, 118, 104', moss: true });
  for (const b of limbs) {
    strokeDryBrushBranch(ctx, b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], rng, boughOpts);
  }

  // 轻盈淡墨石绿底叶晕 + 疏密错落露枝点叶
  for (let i = 0; i < blossomClusters.length; i++) {
    const cl = blossomClusters[i];
    paintWetWashBlob(ctx, cl.x + 4, cl.y + 6, cl.r * 1.05, cl.r * 0.52, '34, 86, 58', 0.42, rng);
    for (let k = 0; k < 10; k++) {
      const a = rng() * Math.PI * 2;
      const d = rng() * cl.r * 0.95;
      paintFoliageDab(ctx, cl.x + Math.cos(a) * d, cl.y + Math.sin(a) * d * 0.65, 8 + rng() * 6, 2.8, a * 0.4, k % 2 === 0 ? '42, 102, 68' : '68, 128, 82', 0.54, rng);
    }
  }

  // 岭南画派没骨朱砂点花（多层次疏密散瓣 + 暖金花蕊，彻底告别大红圆球！）
  for (let i = 0; i < blossomClusters.length; i++) {
    const cl = blossomClusters[i];
    paintWetWashBlob(ctx, cl.x, cl.y, cl.r * 0.92, cl.r * 0.64, '218, 62, 46', 0.36, rng);
    const flCnt = 7 + Math.floor(rng() * 5);
    for (let f = 0; f < flCnt; f++) {
      const a = rng() * Math.PI * 2;
      const d = Math.pow(rng(), 0.72) * cl.r * 0.88;
      const fx = cl.x + Math.cos(a) * d;
      const fy = cl.y + Math.sin(a) * d * 0.68;
      const fsc = 0.76 + rng() * 0.52;
      const col = f % 3 === 0 ? '#e44c38' : (f % 3 === 1 ? '#c43228' : '#f2704e');
      ctx.fillStyle = col;
      for (let pt = 0; pt < 5; pt++) {
        const pa = (pt / 5) * Math.PI * 2 + f * 0.8;
        ctx.beginPath();
        ctx.ellipse(fx + Math.cos(pa) * 3.8 * fsc, fy + Math.sin(pa) * 2.6 * fsc, 3.8 * fsc, 2.0 * fsc, pa, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255, 228, 148, 0.88)';
      ctx.beginPath(); ctx.arc(fx, fy, 1.45 * fsc, 0, Math.PI * 2); ctx.fill();
    }
  }
  return { canvas, w: W, h: H, ax, ay };
}

/** C. 离线精绘「虬曲垂藤古榕」（3 种扎实盘根绞干变体 + 气根垂丝 + 宋元青绿攒叶华盖，彻底消除空心O形腿！） */
function bakeRainforestBanyanSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 390;
  const H = 330;
  const ax = 195;
  const ay = 282;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(7411 + variant * 179);

  paintWetWashBlob(ctx, ax + 10, ay + 6, 102, 28, '12, 32, 22', 0.30, rng);

  const barkOpts = {
    litRgb: '124, 112, 94', midRgb: '68, 58, 48', darkRgb: '26, 22, 17',
    bounceRgb: '52, 92, 66', fissureCount: 18, knotCount: 2, mossCount: 10, gnarlAmp: 0.14,
  };
  const limbOpts = { inkRgb: '34, 28, 22', warmRgb: '112, 98, 82', bristles: 6, alpha: 0.90 };

  const dir = variant === 1 ? -1 : 1;
  const leanX = variant === 2 ? -14 : (dir * 16);

  // 1) 扎实浑厚、带优雅侧倾的主树干（无任何中空圆洞！）
  paintGnarledBarkSpine(ctx, [
    [ax - leanX * 0.35, ay + 8,   58],
    [ax - leanX * 0.55, ay - 34,  44],
    [ax - leanX * 0.15, ay - 80,  34],
    [ax + leanX * 0.55, ay - 122, 22],
  ], rng, barkOpts);

  // 2) 紧贴主干缠绕融合的苍老根筋（紧咬树身外侧滑入泥土，形成地道古榕板根立体筋骨！）
  paintGnarledBarkSpine(ctx, [
    [ax + leanX * 0.45, ay + 8,   30],
    [ax + leanX * 0.20, ay - 26,  24],
    [ax - leanX * 0.25, ay - 72,  18],
    [ax + leanX * 0.15, ay - 108, 12],
  ], rng, { ...barkOpts, litRgb: '134, 120, 100', fissureCount: 10, knotCount: 1, mossCount: 5 });

  // 变体 2 增绘一侧低斜短枝（差异化剪影，告别两棵相邻古榕撞脸！）
  if (variant === 2) {
    strokeDryBrushBranch(ctx, ax + 14, ay - 62, ax + 54, ay - 72, ax + 96, ay - 64, 11, 2.6, rng, limbOpts);
  }

  // 自然入地盘根与苔草接缝
  paintGroundedRainforestRootBase(ctx, ax, ay + 4, 32, rng, { inkRgb: '32, 26, 20', warmRgb: '110, 96, 80', moss: true });

  // 3) 4 股非对称宽展弯曲老枝
  const boughs = [
    [ax + leanX * 0.1,  ay - 90,  ax - dir * 64, ay - 112, ax - dir * 124, ay - 122, 14.0, 3.2],
    [ax + leanX * 0.25, ay - 100, ax + dir * 68, ay - 122, ax + dir * 128, ay - 128, 13.5, 3.0],
    [ax + leanX * 0.35, ay - 116, ax - dir * 22, ay - 154, ax - dir * 58,  ay - 182, 10.5, 2.4],
    [ax + leanX * 0.45, ay - 120, ax + dir * 46, ay - 158, ax + dir * 72,  ay - 186,  9.5, 2.2],
  ];
  for (const b of boughs) strokeDryBrushBranch(ctx, b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], rng, limbOpts);

  // 4) 8 缕随风轻垂的细密榕树气根须
  for (let v = 0; v < 8; v++) {
    const vx = ax + (-102 + v * 29) + (rng() - 0.5) * 12;
    const vy0 = ay - 118 - (v % 3) * 14;
    const vLen = 48 + rng() * 54;
    ctx.strokeStyle = v % 2 === 0 ? 'rgba(54, 72, 50, 0.70)' : 'rgba(72, 94, 62, 0.52)';
    ctx.lineWidth = 1.0 + rng() * 0.65;
    ctx.beginPath();
    ctx.moveTo(vx, vy0);
    ctx.quadraticCurveTo(vx + (rng() - 0.5) * 14, vy0 + vLen * 0.55, vx + (rng() - 0.5) * 18, vy0 + vLen);
    ctx.stroke();
  }

  // 5) 宋元青绿破墨树冠（3 层通透湿画云底 + 310 笔国画混点叶簇）
  const clouds = [
    { x: ax - dir * 108, y: ay - 134, rx: 68, ry: 34 },
    { x: ax + dir * 112, y: ay - 140, rx: 66, ry: 34 },
    { x: ax - dir * 42,  y: ay - 184, rx: 74, ry: 38 },
    { x: ax + dir * 52,  y: ay - 186, rx: 68, ry: 35 },
    { x: ax,             y: ay - 164, rx: 82, ry: 40 },
  ];
  for (const cl of clouds) {
    paintWetWashBlob(ctx, cl.x + 6, cl.y + 8, cl.rx * 1.06, cl.ry * 0.96, '14, 46, 34', 0.52, rng);
    paintWetWashBlob(ctx, cl.x, cl.y, cl.rx * 0.94, cl.ry * 0.88, '34, 94, 64', 0.50, rng);
    paintWetWashBlob(ctx, cl.x - 10, cl.y - 8, cl.rx * 0.64, cl.ry * 0.58, '76, 148, 96', 0.38, rng);
  }
  const pals = [
    ['16, 48, 36', 0.74, 80],
    ['32, 92, 62', 0.76, 105],
    ['62, 138, 88', 0.72, 85],
    ['118, 186, 114', 0.62, 48],
  ];
  for (let p = 0; p < pals.length; p++) {
    const [rgb, al, cnt] = pals[p];
    for (let k = 0; k < cnt; k++) {
      const cl = clouds[Math.floor(rng() * clouds.length)];
      const a = rng() * Math.PI * 2;
      const rr = Math.pow(rng(), 0.62);
      const lx = cl.x + Math.cos(a) * cl.rx * rr + (p === 3 ? -8 : (p === 0 ? 6 : 0));
      const ly = cl.y + Math.sin(a) * cl.ry * rr + (p === 3 ? -6 : (p === 0 ? 6 : 0));
      paintFoliageDab(ctx, lx, ly, 9 + rng() * 9, 3.6 + rng() * 2.8, (rng() - 0.5) * 1.1, rgb, al * (0.72 + rng() * 0.3), rng);
    }
  }
  return { canvas, w: W, h: H, ax, ay };
}

/** D. 离线精绘「高耸雨林望天树」（2 种优雅 S 弯苍灰板根巨干 + 螺旋缠藤 + 双层攒叶伞冠！） */
function bakeCanopyGiantSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 400;
  const H = 420;
  const ax = 200;
  const ay = 368;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(8329 + variant * 211);

  paintWetWashBlob(ctx, ax + 12, ay + 6, 108, 30, '10, 28, 22', 0.30, rng);
  const dir = variant === 0 ? 1 : -1;

  // 巍峨 S 弯苍灰青主干（优雅曲势 + 深解索皴，绝不笔直如电线杆！）
  const trunkPts = [
    [ax - dir * 8,  ay + 8,   46],
    [ax - dir * 20, ay - 62,  32],
    [ax - dir * 10, ay - 146, 26],
    [ax + dir * 14, ay - 228, 20],
    [ax + dir * 4,  ay - 284, 12],
  ];
  paintGnarledBarkSpine(ctx, trunkPts, rng, {
    litRgb: '138, 140, 126', midRgb: '76, 80, 72', darkRgb: '28, 32, 27',
    bounceRgb: '56, 98, 72', fissureCount: 18, knotCount: 3, mossCount: 10, gnarlAmp: 0.14,
  });
  // 自然贴地根基（彻底替换尖锐倒V蜘蛛脚！）
  const limbOpts = { inkRgb: '34, 38, 32', warmRgb: '124, 126, 114', bristles: 6, alpha: 0.90 };
  paintGroundedRainforestRootBase(ctx, ax - dir * 6, ay + 4, 28, rng, { inkRgb: '34, 38, 32', warmRgb: '120, 122, 110', moss: true });

  // 螺旋缠干绿藤（贴合弯曲主干盘绕上升）
  strokeDryBrushBranch(ctx, ax - dir * 18, ay - 22, ax + dir * 18, ay - 96, ax - dir * 14, ay - 178, 5.2, 2.8, rng, {
    inkRgb: '34, 86, 52', warmRgb: '88, 164, 102', bristles: 4, alpha: 0.80,
  });

  // 高悬双层斜伸苍枝
  const boughs = [
    [ax + dir * 6,  ay - 210, ax - dir * 56, ay - 232, ax - dir * 124, ay - 244, 13.5, 3.0],
    [ax + dir * 12, ay - 226, ax + dir * 68, ay - 246, ax + dir * 130, ay - 256, 13.0, 2.8],
    [ax + dir * 8,  ay - 258, ax - dir * 32, ay - 294, ax - dir * 68,  ay - 318,  9.5, 2.2],
    [ax + dir * 6,  ay - 266, ax + dir * 42, ay - 302, ax + dir * 74,  ay - 322,  9.0, 2.0],
  ];
  for (const b of boughs) strokeDryBrushBranch(ctx, b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], rng, limbOpts);

  // 双层错落轻盈伞冠（300 笔水墨混点叶簇）
  const clouds = [
    { x: ax - dir * 108, y: ay - 252, rx: 68, ry: 32 },
    { x: ax + dir * 114, y: ay - 262, rx: 66, ry: 32 },
    { x: ax - dir * 38,  y: ay - 314, rx: 76, ry: 36 },
    { x: ax + dir * 48,  y: ay - 316, rx: 70, ry: 34 },
    { x: ax + dir * 4,   y: ay - 288, rx: 86, ry: 38 },
  ];
  for (const cl of clouds) {
    paintWetWashBlob(ctx, cl.x + 6, cl.y + 8, cl.rx * 1.06, cl.ry * 0.96, '14, 46, 36', 0.48, rng);
    paintWetWashBlob(ctx, cl.x, cl.y, cl.rx * 0.94, cl.ry * 0.88, '34, 92, 66', 0.48, rng);
    paintWetWashBlob(ctx, cl.x - 10, cl.y - 8, cl.rx * 0.64, cl.ry * 0.58, '86, 156, 102', 0.36, rng);
  }
  const pals = [
    ['16, 48, 36', 0.72, 75],
    ['32, 92, 64', 0.74, 100],
    ['64, 142, 90', 0.70, 82],
    ['124, 194, 120', 0.60, 48],
  ];
  for (let p = 0; p < pals.length; p++) {
    const [rgb, al, cnt] = pals[p];
    for (let k = 0; k < cnt; k++) {
      const cl = clouds[Math.floor(rng() * clouds.length)];
      const a = rng() * Math.PI * 2;
      const rr = Math.pow(rng(), 0.62);
      paintFoliageDab(ctx, cl.x + Math.cos(a) * cl.rx * rr, cl.y + Math.sin(a) * cl.ry * rr, 9 + rng() * 9, 3.5 + rng() * 2.6, (rng() - 0.5) * 1.0, rgb, al * (0.7 + rng() * 0.32), rng);
    }
  }
  return { canvas, w: W, h: H, ax, ay };
}


/** E. 离线精绘「写意翠绿巨蕨丛」（3 种变体：舒展羽叶扇 + 柔墨苔底，彻底告别细刺铁丝星！） */
function bakeRainforestFernSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 180;
  const H = 120;
  const ax = 90;
  const ay = 94;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(5123 + variant * 137);

  // 柔和暗绿苔底影（让蕨丛自然伏贴于林土！）
  paintWetWashBlob(ctx, ax + 2, ay + 3, 56, 18, '12, 34, 22', 0.34, rng);
  paintWetWashBlob(ctx, ax, ay - 6, 44, 16, '24, 68, 42', 0.30, rng);

  // 9–11 支舒展优美弧形羽状蕨叶（由深到浅叠染，每片羽裂丰润柔软，零生硬刺棍感！）
  const frondCount = 9 + (variant % 3);
  const fronds = [];
  for (let i = 0; i < frondCount; i++) {
    const u = (i / (frondCount - 1)) * 2 - 1; // -1 .. +1
    const baseAng = -Math.PI * 0.5 + u * 1.18 + (rng() - 0.5) * 0.14;
    const len = (42 + (1 - Math.abs(u) * 0.35) * 26) * (0.86 + rng() * 0.24);
    const arch = (u >= 0 ? 1 : -1) * (8 + rng() * 10);
    const layer = i % 3; // 0 dark back, 1 mid, 2 bright sunlit front
    fronds.push({ baseAng, len, arch, layer, ox: u * 10 + (rng() - 0.5) * 5, oy: (rng() - 0.5) * 4 });
  }
  fronds.sort((a, b) => a.layer - b.layer);

  const pal = [
    ['22, 68, 44',  '32, 86, 54'],
    ['38, 102, 62', '54, 126, 74'],
    ['64, 144, 84', '98, 178, 104'],
  ];

  for (let i = 0; i < fronds.length; i++) {
    const fr = fronds[i];
    const [rgbDark, rgbLit] = pal[fr.layer];
    const x0 = ax + fr.ox;
    const y0 = ay + fr.oy;
    const ca = Math.cos(fr.baseAng);
    const sa = Math.sin(fr.baseAng);
    const nx = -sa;
    const ny = ca;
    const cx = x0 + ca * fr.len * 0.52 + nx * fr.arch;
    const cy = y0 + sa * fr.len * 0.52 + ny * fr.arch;
    const x1 = x0 + ca * fr.len + nx * fr.arch * 0.4;
    const y1 = y0 + sa * fr.len + ny * fr.arch * 0.4 + 6; // 自然微垂叶尖

    // 柔淡细叶脉主梗
    ctx.strokeStyle = `rgba(${rgbDark}, 0.62)`;
    ctx.lineWidth = 1.3;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx, cy, x1, y1); ctx.stroke();

    // 沿弧线密生 7 对柔润没骨小羽叶（由根到尖平滑渐小！）
    const pairs = 7;
    for (let k = 1; k <= pairs; k++) {
      const t = k / (pairs + 0.7);
      const mt = 1 - t;
      const px = mt * mt * x0 + 2 * mt * t * cx + t * t * x1;
      const py = mt * mt * y0 + 2 * mt * t * cy + t * t * y1;
      const tx = 2 * mt * (cx - x0) + 2 * t * (x1 - cx);
      const ty = 2 * mt * (cy - y0) + 2 * t * (y1 - cy);
      const tang = Math.atan2(ty, tx);
      const env = Math.sin(t * Math.PI * 0.88) * (1 - t * 0.25);
      const leafL = (9 + env * 11) * (fr.layer === 2 ? 0.92 : 1.04);
      const leafT = 2.6 + env * 2.4;
      for (const side of [-1, 1]) {
        const la = tang + side * (0.78 - t * 0.22);
        const lx = px + Math.cos(la) * leafL * 0.45;
        const ly = py + Math.sin(la) * leafL * 0.45;
        paintFoliageDab(ctx, lx, ly, leafL, leafT, la, side < 0 ? rgbLit : rgbDark, 0.74 + fr.layer * 0.06, rng);
      }
    }
  }
  return { canvas, w: W, h: H, ax, ay };
}

/** F. 离线精绘「没骨写意滴水巨芋」（2 种变体：柔润青绿宽叶渐变 + 淡叶脉，彻底消除黑框卡通心形！） */
function bakeGiantTaroSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 170;
  const H = 148;
  const ax = 85;
  const ay = 122;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(6341 + variant * 149);

  paintWetWashBlob(ctx, ax + 2, ay + 4, 48, 16, '10, 32, 20', 0.32, rng);
  paintWetWashBlob(ctx, ax, ay - 2, 28, 10, '26, 72, 46', 0.28, rng);

  const ears = variant === 0
    ? [
        { ox: -28, oy: -28, rot: -0.62, sz: 24, d: '#1d563a', m: '#2e7c50', h: '#58a870' },
        { ox:  29, oy: -26, rot:  0.56, sz: 23, d: '#215e40', m: '#348656', h: '#62b278' },
        { ox: -14, oy: -52, rot: -0.24, sz: 27, d: '#266c48', m: '#3c9460', h: '#78c488' },
        { ox:  16, oy: -48, rot:  0.28, sz: 25, d: '#236444', m: '#388e5c', h: '#6eba80' },
        { ox:   1, oy: -38, rot:  0.04, sz: 21, d: '#2c764e', m: '#48a46c', h: '#8cd496' },
      ]
    : [
        { ox: -30, oy: -24, rot: -0.68, sz: 22, d: '#1e583b', m: '#307e52', h: '#5aa870' },
        { ox:  26, oy: -34, rot:  0.48, sz: 26, d: '#246644', m: '#3a925e', h: '#72be82' },
        { ox:  -6, oy: -54, rot: -0.10, sz: 28, d: '#28704a', m: '#429c66', h: '#82cc8e' },
        { ox:  12, oy: -22, rot:  0.34, sz: 19, d: '#1d5438', m: '#328254', h: '#64b276' },
      ];

  for (let i = 0; i < ears.length; i++) {
    const er = ears[i];
    // 柔润渐细青绿叶柄（无生硬粗黑线）
    strokeDryBrushBranch(ctx, ax + er.ox * 0.12, ay + 2, ax + er.ox * 0.42, ay + er.oy * 0.56, ax + er.ox, ay + er.oy, 4.4, 2.0, rng, {
      inkRgb: '24, 66, 44', warmRgb: '68, 128, 82', bristles: 3, alpha: 0.78,
    });
    ctx.save();
    ctx.translate(ax + er.ox, ay + er.oy);
    ctx.rotate(er.rot);

    // 柔和叶片渐变填充（无重黑描边，改用柔墨水彩边缘！）
    const lg = ctx.createRadialGradient(-er.sz * 0.2, -er.sz * 0.25, er.sz * 0.08, 0, 0, er.sz * 1.05);
    lg.addColorStop(0, er.h);
    lg.addColorStop(0.55, er.m);
    lg.addColorStop(1, er.d);
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(0, er.sz * 0.76);
    ctx.bezierCurveTo(-er.sz * 0.92, er.sz * 0.14, -er.sz * 0.86, -er.sz * 0.82, -er.sz * 0.22, -er.sz * 0.66);
    ctx.quadraticCurveTo(0, -er.sz * 0.18, er.sz * 0.22, -er.sz * 0.66);
    ctx.bezierCurveTo(er.sz * 0.86, -er.sz * 0.82, er.sz * 0.92, er.sz * 0.14, 0, er.sz * 0.76);
    ctx.closePath();
    ctx.fill();

    // 极轻的没骨淡墨叶缘（alpha 0.35）+ 淡雅嫩绿主/侧叶脉
    ctx.strokeStyle = 'rgba(16, 48, 32, 0.34)';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(196, 242, 184, 0.42)';
    ctx.lineWidth = 0.95;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -er.sz * 0.22); ctx.lineTo(0, er.sz * 0.66);
    ctx.moveTo(0, -er.sz * 0.05); ctx.quadraticCurveTo(-er.sz * 0.30, -er.sz * 0.12, -er.sz * 0.56, -er.sz * 0.30);
    ctx.moveTo(0, -er.sz * 0.05); ctx.quadraticCurveTo( er.sz * 0.30, -er.sz * 0.12,  er.sz * 0.56, -er.sz * 0.30);
    ctx.moveTo(0,  er.sz * 0.20); ctx.quadraticCurveTo(-er.sz * 0.24,  er.sz * 0.16, -er.sz * 0.46,  er.sz * 0.04);
    ctx.moveTo(0,  er.sz * 0.20); ctx.quadraticCurveTo( er.sz * 0.24,  er.sz * 0.16,  er.sz * 0.46,  er.sz * 0.04);
    ctx.stroke();
    ctx.restore();
  }
  return { canvas, w: W, h: H, ax, ay };
}

/** G. 离线精绘「宋元斧劈皴青苔卧岩」（3 种变体：柔影融地 + 斧劈皴石面 + 没骨石绿厚苔，告别黑框多边形！） */
function bakeRainforestMossRockSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 160;
  const H = 120;
  const ax = 80;
  const ay = 94;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(7823 + variant * 167);

  paintWetWashBlob(ctx, ax + 12, ay + 5, 50, 14, '14, 30, 24', 0.24, rng);
  paintWetWashBlob(ctx, ax + 1, ay + 4, 34, 10, '12, 26, 20', 0.20, rng);

  const shapes = [
    [[-34, 6], [-32, -12], [-18, -28], [2, -36], [20, -24], [34, -8], [30, 8]],
    [[-38, 5], [-28, -20], [-6, -30], [14, -28], [32, -14], [36, 6], [12, 9]],
    [[-30, 6], [-34, -14], [-12, -34], [12, -32], [28, -16], [30, 5], [-4, 8]],
  ];
  const pts = shapes[variant % shapes.length];

  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(ax + pts[0][0], ay + pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(ax + pts[i][0], ay + pts[i][1]);
    ctx.closePath();
  };

  ctx.save();
  trace();
  ctx.save();
  ctx.clip();

  // 湿润青灰黛岩受光体面
  const rg = ctx.createLinearGradient(ax - 28, ay - 36, ax + 30, ay + 8);
  rg.addColorStop(0, '#728279');
  rg.addColorStop(0.45, '#4b5a54');
  rg.addColorStop(0.82, '#2d3936');
  rg.addColorStop(1, '#1c2624');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, W, H);

  // 斧劈皴斜向干笔石面刀劈纹理
  for (let c = 0; c < 18; c++) {
    const sx = ax + (rng() - 0.5) * 60;
    const sy = ay - 32 + rng() * 36;
    const len = 10 + rng() * 18;
    const ang = 0.45 + (rng() - 0.5) * 0.35;
    ctx.strokeStyle = c % 3 === 0 ? 'rgba(154, 172, 160, 0.28)' : 'rgba(18, 26, 24, 0.42)';
    ctx.lineWidth = 1.0 + rng() * 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len); ctx.stroke();
  }

  // 顶面柔边没骨翡翠厚苔毯（自然垂覆石脊，绝非生硬绿贴块！）
  paintWetWashBlob(ctx, ax - 8, ay - 26, 26, 12, '46, 118, 74', 0.72, rng);
  paintWetWashBlob(ctx, ax + 8, ay - 22, 22, 10, '68, 146, 88', 0.64, rng);
  for (let m = 0; m < 14; m++) {
    paintFoliageDab(ctx, ax + (rng() - 0.5) * 44, ay - 28 + rng() * 16, 6 + rng() * 5, 2.4, (rng() - 0.5) * 1.0,
      m % 2 === 0 ? '54, 128, 78' : '98, 172, 102', 0.54, rng);
  }
  ctx.restore(); // end clip

  // 极轻干笔断续石轮廓（仅勾受光顶脊与左侧，彻底取消闭口重黑描边！）
  ctx.strokeStyle = 'rgba(22, 32, 28, 0.34)';
  ctx.lineWidth = 0.95;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(ax + pts[0][0], ay + pts[0][1]);
  ctx.lineTo(ax + pts[1][0], ay + pts[1][1]);
  ctx.lineTo(ax + pts[2][0], ay + pts[2][1]);
  ctx.lineTo(ax + pts[3][0], ay + pts[3][1]);
  ctx.lineTo(ax + pts[4][0], ay + pts[4][1]);
  ctx.stroke();

  // 石脚压入地面的几笔碎石与碎苔草
  for (let k = 0; k < 4; k++) {
    ctx.fillStyle = 'rgba(46, 58, 54, 0.56)';
    ctx.beginPath(); ctx.ellipse(ax + (rng() - 0.5) * 56, ay + 6 + (rng() - 0.4) * 4, 4.0 + rng() * 3.5, 2.0 + rng() * 1.2, (rng() - 0.5) * 0.4, 0, Math.PI * 2); ctx.fill();
  }
  for (let k = 0; k < 8; k++) {
    paintFoliageDab(ctx, ax + (rng() - 0.5) * 62, ay + 5 + (rng() - 0.5) * 4, 6 + rng() * 5, 2.0, (rng() - 0.5) * 0.6, '44, 100, 62', 0.52, rng);
  }
  ctx.restore();
  return { canvas, w: W, h: H, ax, ay };
}


/** H. 离线精绘「宋元青碧微光菌簇」（3 种变体：苔土融地 + 粗细渐弯老菌柄 + 没骨波浪青玉菌盖，彻底告别矢量细棍蓝蘑菇！） */
function bakeRainforestMushroomSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 120;
  const H = 96;
  const ax = 60;
  const ay = 74;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(8917 + variant * 157);

  // 1) 柔和暗苔接地影 + 湿润林土碎草（先把菌脚自然埋进苔土里！）
  paintWetWashBlob(ctx, ax + 1, ay + 3, 28, 9.5, '12, 32, 22', 0.36, rng);
  paintWetWashBlob(ctx, ax, ay + 1, 18, 6.5, '32, 74, 50', 0.34, rng);

  const presets = [
    // 变体 0：高低错落三株（主株微右倾，左低右小依偎）
    [
      { ox: -13, h: 15, rx: 9.2,  ry: 4.8, bend: -7.5, tilt: -0.22, tone: 0 },
      { ox:   1, h: 25, rx: 13.8, ry: 6.8, bend:  5.5, tilt:  0.14, tone: 1 },
      { ox:  14, h: 11, rx: 7.4,  ry: 3.9, bend:  8.0, tilt:  0.25, tone: 2 },
    ],
    // 变体 1：双株一大一小斜依（留白精巧）
    [
      { ox: -9,  h: 22, rx: 12.6, ry: 6.2, bend: -6.5, tilt: -0.18, tone: 1 },
      { ox:  10, h: 13, rx: 8.6,  ry: 4.5, bend:  7.2, tilt:  0.22, tone: 0 },
      { ox:  -1, h:  8, rx: 5.8,  ry: 3.2, bend:  2.2, tilt:  0.08, tone: 2 },
    ],
    // 变体 2：四株疏密聚丛（一大三小高低错落）
    [
      { ox: -15, h: 12, rx: 7.8,  ry: 4.0, bend: -8.5, tilt: -0.26, tone: 0 },
      { ox:  -3, h: 24, rx: 13.0, ry: 6.4, bend: -3.2, tilt: -0.10, tone: 1 },
      { ox:   9, h: 16, rx: 9.4,  ry: 4.9, bend:  6.0, tilt:  0.18, tone: 2 },
      { ox:  17, h:  9, rx: 6.2,  ry: 3.3, bend:  7.8, tilt:  0.28, tone: 0 },
    ],
  ];
  const caps = presets[variant % presets.length];

  // 先绘所有柔和弯曲渐细菌柄（粗根细颈，烟灰青玉渐变，绝非纯白直棍！）
  for (let i = 0; i < caps.length; i++) {
    const cp = caps[i];
    const x0 = ax + cp.ox;
    const y0 = ay + 2;
    const cx = x0 + cp.bend * 0.42;
    const cy = y0 - cp.h * 0.52;
    const tipX = x0 + cp.bend * 0.72;
    const tipY = y0 - cp.h;
    const baseW = cp.rx * 0.28;
    const topW = cp.rx * 0.14;

    const sg = ctx.createLinearGradient(x0, y0, tipX, tipY);
    sg.addColorStop(0, '#2e463b');
    sg.addColorStop(0.42, '#5c7c70');
    sg.addColorStop(0.85, '#8cb4a8');
    sg.addColorStop(1, '#58786e');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(x0 - baseW, y0);
    ctx.quadraticCurveTo(cx - (baseW + topW) * 0.45, cy, tipX - topW, tipY);
    ctx.lineTo(tipX + topW, tipY);
    ctx.quadraticCurveTo(cx + (baseW + topW) * 0.45, cy, x0 + baseW, y0);
    ctx.closePath();
    ctx.fill();
  }

  // 再绘宋元矿石青碧波浪菌盖（带暗色菌褶底面 + 没骨石绿青玉晕染 + 微弱斑点，与树干木质菌褶 100% 同画风！）
  for (let i = 0; i < caps.length; i++) {
    const cp = caps[i];
    const tipX = ax + cp.ox + cp.bend * 0.72;
    const tipY = ay + 2 - cp.h;
    const { rx, ry } = cp;

    ctx.save();
    ctx.translate(tipX, tipY);
    ctx.rotate(cp.tilt);

    // 菌盖底面暗影菌褶
    ctx.fillStyle = 'rgba(20, 38, 34, 0.76)';
    ctx.beginPath();
    ctx.ellipse(0, 1.4, rx * 0.92, ry * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    // 不规则微浪形没骨伞盖（顶淡青玉 -> 中石青绿 -> 缘苍墨青）
    const cg = ctx.createRadialGradient(-rx * 0.24, -ry * 0.45, 0.8, 0, 0, rx * 1.15);
    if (cp.tone === 1) {
      cg.addColorStop(0, '#9ad4c4');
      cg.addColorStop(0.45, '#528e82');
      cg.addColorStop(0.82, '#325a54');
      cg.addColorStop(1, '#1f3834');
    } else if (cp.tone === 0) {
      cg.addColorStop(0, '#84bfb0');
      cg.addColorStop(0.48, '#467a70');
      cg.addColorStop(0.85, '#2b4d48');
      cg.addColorStop(1, '#1c322e');
    } else {
      cg.addColorStop(0, '#a8e0d0');
      cg.addColorStop(0.46, '#5c9c8e');
      cg.addColorStop(0.85, '#345e58');
      cg.addColorStop(1, '#223d39');
    }
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.moveTo(-rx, 0.8);
    ctx.bezierCurveTo(-rx * 0.92, -ry * 1.32, -rx * 0.25, -ry * 1.52, rx * 0.08, -ry * 1.38);
    ctx.bezierCurveTo(rx * 0.48, -ry * 1.42, rx * 0.96, -ry * 0.92, rx, 0.8);
    ctx.quadraticCurveTo(rx * 0.35, ry * 0.42, 0, ry * 0.28);
    ctx.quadraticCurveTo(-rx * 0.35, ry * 0.45, -rx, 0.8);
    ctx.closePath();
    ctx.fill();

    // 极轻淡墨边线 + 柔润水彩斑点
    ctx.strokeStyle = 'rgba(18, 36, 32, 0.44)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.fillStyle = 'rgba(206, 242, 232, 0.46)';
    ctx.beginPath(); ctx.ellipse(-rx * 0.22, -ry * 0.62, rx * 0.24, ry * 0.20, -0.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(rx * 0.28, -ry * 0.42, rx * 0.14, ry * 0.12, 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // 压住菌脚与地面接缝的 7 笔细碎湿苔草
  for (let k = 0; k < 7; k++) {
    paintFoliageDab(ctx, ax + (rng() - 0.5) * 34, ay + 2 + (rng() - 0.5) * 4, 4.5 + rng() * 4.5, 1.8, (rng() - 0.5) * 0.8,
      k % 2 === 0 ? '40, 92, 56' : '66, 124, 74', 0.58, rng);
  }
  return { canvas, w: W, h: H, ax, ay };
}


/**
 * I. 离线精绘「擎天母木心 · Smooth-Min 连续 SDF 水墨活水浅湾」（2240×1040 半分辨率距离场烘焙！）
 * 100% 同源读取 surfaceTruth.js 的 evalMotherHubWaterSD（主浅湾 + 根岩细泉 + 圆形涌泉潭平滑融合）：
 * - 零 T 字锐角、零三层卡纸硬色带、零尖针断头；
 * - 浅滩 (sd ∈ [-28, 0]) 通透淡青玉透卵石（一眼可读「可涉水减速 0.68×」）；
 * - 深泓 (sd < -28) 渐次沉入宋元石青靛碧深水（一眼可读「深水禁淌，须踏汀步石/垫步/蛟龙甲」）。
 */
function bakeMotherTreeWaterSprite() {
  if (typeof document === 'undefined') return null;
  const W = 2240;
  const H = 1040;
  const wx0 = 39580;
  const wy0 = 23320;
  const ax = 40600 - wx0;
  const ay = 23600 - wy0;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(9421);

  const sw = W >> 1;
  const sh = H >> 1;
  const scratch = document.createElement('canvas');
  scratch.width = sw;
  scratch.height = sh;
  const sctx = scratch.getContext('2d');
  const img = sctx.createImageData(sw, sh);
  const data = img.data;

  for (let py = 0; py < sh; py++) {
    const wy = wy0 + py * 2 + 1;
    const rowOff = py * sw;
    for (let px = 0; px < sw; px++) {
      const wx = wx0 + px * 2 + 1;
      const rawSd = evalMotherHubWaterSD(wx, wy);
      if (rawSd > 66) continue;

      const n1 = fbmWater2(wx * 0.0075 + 4.3, wy * 0.0075 - 2.9) - 0.5;
      const n2 = fbmWater2(wx * 0.024 - 6.1, wy * 0.024 + 8.7) - 0.5;
      const sdOrg = rawSd + n1 * 18.0 + n2 * 5.5;
      if (sdOrg > 42) continue;

      const bankWet = smooth01(42, -2, sdOrg);
      const mossK = clamp01(0.5 + n1 * 1.45);
      let r = 38 + (68 - 38) * mossK;
      let g = 82 + (116 - 82) * mossK;
      let b = 64 + (84 - 64) * mossK;
      let a = bankWet * 0.36;

      const waterCover = smooth01(6.5, -5.5, sdOrg);
      if (waterCover > 0.002) {
        const depth = clamp01((-sdOrg + 4) / 114 + n2 * 0.05);
        const caustic = smooth01(0.54, 0.86, fbmWater2(wx * 0.018 + 11.2, wy * 0.022 - 5.4));
        const pebble = smooth01(0.66, 0.88, valueNoise2W(wx * 0.095, wy * 0.095));

        let wr, wg, wb;
        if (depth < 0.30) {
          const t = depth / 0.30;
          wr = 112 + (54 - 112) * t;
          wg = 182 + (154 - 182) * t;
          wb = 166 + (148 - 166) * t;
          wr += pebble * 14 * (1 - t);
          wg += pebble * 10 * (1 - t);
          wb += pebble * 6 * (1 - t);
        } else if (depth < 0.68) {
          const t = (depth - 0.30) / 0.38;
          wr = 54 + (20 - 54) * t;
          wg = 154 + (98 - 154) * t;
          wb = 148 + (106 - 148) * t;
        } else {
          const t = (depth - 0.68) / 0.32;
          wr = 20 + (12 - 20) * t;
          wg = 98 + (66 - 98) * t;
          wb = 106 + (78 - 106) * t;
        }
        const cAmt = caustic * (0.14 + 0.16 * (1 - Math.abs(depth - 0.48) * 1.6));
        wr = Math.min(242, wr + cAmt * 72);
        wg = Math.min(250, wg + cAmt * 84);
        wb = Math.min(246, wb + cAmt * 76);

        const wa = clamp01(waterCover * (0.72 + depth * 0.24));
        const outA = wa + a * (1 - wa);
        if (outA > 0.001) {
          r = (wr * wa + r * a * (1 - wa)) / outA;
          g = (wg * wa + g * a * (1 - wa)) / outA;
          b = (wb * wa + b * a * (1 - wa)) / outA;
          a = outA;
        }
      }

      const idx = (rowOff + px) * 4;
      data[idx] = r | 0;
      data[idx + 1] = g | 0;
      data[idx + 2] = b | 0;
      data[idx + 3] = Math.round(clamp01(a) * 255);
    }
  }

  sctx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(scratch, 0, 0, W, H);

  const hx = 40304 - wx0;
  const hy = 23524 - wy0;
  paintWetWashBlob(ctx, hx, hy - 6, 36, 18, '28, 72, 54', 0.38, rng);
  const rimStones = [
    [-20, -14, 16, 8.2, -0.32],
    [ -2, -20, 19, 9.2,  0.04],
    [ 18, -12, 14, 7.2,  0.34],
    [-24,  -1, 11, 5.8, -0.52],
  ];
  for (let i = 0; i < rimStones.length; i++) {
    const [ox, oy, rx, ry, rot] = rimStones[i];
    ctx.save();
    ctx.translate(hx + ox, hy + oy);
    ctx.rotate(rot);
    ctx.fillStyle = 'rgba(16, 40, 34, 0.34)';
    ctx.beginPath(); ctx.ellipse(1, 3, rx * 1.05, ry * 0.96, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = i % 2 === 0 ? '#52655d' : '#465750';
    ctx.beginPath();
    ctx.moveTo(-rx, 1);
    ctx.lineTo(-rx * 0.52, -ry * 0.88);
    ctx.lineTo(rx * 0.46, -ry);
    ctx.lineTo(rx, -ry * 0.12);
    ctx.lineTo(rx * 0.62, ry * 0.90);
    ctx.lineTo(-rx * 0.45, ry * 0.84);
    ctx.closePath();
    ctx.fill();
    paintWetWashBlob(ctx, -rx * 0.18, -ry * 0.25, rx * 0.56, ry * 0.50, '68, 142, 88', 0.62, rng);
    ctx.restore();
  }

  for (let p = 0; p < 34; p++) {
    const px = 220 + rng() * (W - 440);
    const py = 240 + rng() * (H - 420);
    const sd = evalMotherHubWaterSD(wx0 + px, wy0 + py);
    if (sd > -2 || sd < -28) continue;
    ctx.fillStyle = p % 2 === 0 ? 'rgba(66, 98, 86, 0.28)' : 'rgba(98, 126, 108, 0.24)';
    ctx.beginPath();
    ctx.ellipse(px, py, 4.5 + rng() * 6.5, 2.5 + rng() * 3.4, rng() * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  return { canvas, w: W, h: H, ax, ay };
}


/**
 * J. 离线精绘「宋元写意落羽水杉」（3 种临水清秀变体：挺拔尖塔 / 临水微斜 / 双梢疏影）
 * 彻底告别平涂绿三角形：解索皴红褐杉干 + 膨大板根底座 + 水中呼吸膝根与淡倒影 + 260 笔松针羽叶叠染！
 */
function bakeWaterCypressSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 250;
  const H = 330;
  const ax = 125;
  const ay = 282;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(7219 + variant * 181);

  // 1) 水际柔和暗翠倒影与湿地苔荫
  paintWetWashBlob(ctx, ax + 4, ay + 10, 62, 19, '16, 56, 48', 0.30, rng);
  paintWetWashBlob(ctx, ax, ay + 4, 34, 11, '26, 48, 38', 0.28, rng);

  // 2) 自然融地膨大根裙 + 贴根青苔水晕（彻底删除悬浮尖锥“小棕三角”，用柔和贴地根爪与碎苔融进岸水！）
  paintGroundedRainforestRootBase(ctx, ax, ay + 4, 22, rng, {
    inkRgb: '42, 30, 22', warmRgb: '126, 92, 68', moss: true,
  });
  // 紧贴树根左右微隆的两小团圆润覆苔老根瘤（贴身融根，绝不孤立悬浮成尖刺！）
  for (const [rxOff, ryOff, rw, rh] of [[-18, 4, 9.5, 4.8], [17, 5, 8.5, 4.4]]) {
    ctx.fillStyle = '#5a4435';
    ctx.beginPath(); ctx.ellipse(ax + rxOff, ay + ryOff, rw, rh, 0, Math.PI, Math.PI * 2); ctx.fill();
    paintWetWashBlob(ctx, ax + rxOff, ay + ryOff - 1, rw * 0.78, rh * 0.72, '52, 114, 72', 0.56, rng);
  }

  // 3) 膨大根座 + 微弯清秀红褐解索皴主干（绝非直尺棕棍！）
  const lean = variant === 1 ? 14 : (variant === 2 ? -12 : 4);
  const topY = variant === 2 ? (ay - 216) : (variant === 1 ? (ay - 228) : (ay - 238));
  const trunkPts = [
    [ax,                ay + 6,   36],
    [ax + lean * 0.12,  ay - 28,  22],
    [ax + lean * 0.38,  ay - 94,  15],
    [ax + lean * 0.74,  ay - 164,  9],
    [ax + lean,         topY,      3.5],
  ];
  paintGnarledBarkSpine(ctx, trunkPts, rng, {
    litRgb: '148, 108, 82', midRgb: '92, 66, 50', darkRgb: '36, 25, 19',
    bounceRgb: '52, 98, 84', fissureCount: 14, knotCount: 2, mossCount: 6, gnarlAmp: 0.12,
  });

  // 4) 轻盈斜展枯笔羽枝骨架 + 7 层疏密错落松针羽冠（上尖下宽、露枝留白、清秀雅致！）
  const tierDefs = [
    { dy: -56,  wL: 58, wR: 54, h: 16 },
    { dy: -82,  wL: 52, wR: 56, h: 15 },
    { dy: -108, wL: 46, wR: 48, h: 14 },
    { dy: -134, wL: 40, wR: 38, h: 13 },
    { dy: -158, wL: 32, wR: 34, h: 12 },
    { dy: -182, wL: 24, wR: 22, h: 11 },
    { dy: -204, wL: 15, wR: 16, h: 10 },
  ];
  const branchOpts = { inkRgb: '42, 30, 22', warmRgb: '126, 94, 70', bristles: 4, alpha: 0.78 };
  for (let i = 0; i < tierDefs.length; i++) {
    const tr = tierDefs[i];
    const u = Math.min(1, -tr.dy / 228);
    const tx = ax + lean * (0.25 + u * 0.75);
    const ty = ay + tr.dy;
    const drop = 6 + (1 - u) * 7;
    // 左右微垂老枝（微微透出叶隙，展现真实针叶骨架）
    strokeDryBrushBranch(ctx, tx, ty - 2, tx - tr.wL * 0.48, ty + drop * 0.4, tx - tr.wL * 0.92, ty + drop, 3.8 * (1 - u * 0.55), 1.0, rng, branchOpts);
    strokeDryBrushBranch(ctx, tx, ty - 1, tx + tr.wR * 0.48, ty + drop * 0.35, tx + tr.wR * 0.92, ty + drop, 3.6 * (1 - u * 0.55), 1.0, rng, branchOpts);

    // 轻薄湿画羽云底（半透柔焦，绝无生硬三角边）
    paintWetWashBlob(ctx, tx - tr.wL * 0.32, ty + 4, tr.wL * 0.62, tr.h * 0.92, '20, 74, 54', 0.42, rng);
    paintWetWashBlob(ctx, tx + tr.wR * 0.32, ty + 4, tr.wR * 0.62, tr.h * 0.92, '26, 86, 62', 0.40, rng);
    paintWetWashBlob(ctx, tx, ty - 2, (tr.wL + tr.wR) * 0.38, tr.h * 0.85, '54, 126, 86', 0.36, rng);

    // 32–42 笔细密羽状水杉松针笔触（深黛绿 -> 石青杉绿 -> 迎光嫩翠/微赭秋梢！）
    const needles = Math.max(16, Math.round(42 - i * 3.5));
    for (let k = 0; k < needles; k++) {
      const side = (k % 2 === 0 ? -1 : 1);
      const frac = Math.pow(rng(), 0.75);
      const span = side < 0 ? tr.wL : tr.wR;
      const nx = tx + side * frac * span * 1.04 + (rng() - 0.5) * 8;
      const ny = ty + frac * drop * 0.9 + (rng() - 0.5) * tr.h * 1.1;
      const ang = side * (0.28 + frac * 0.38) + (rng() - 0.5) * 0.45;
      const isLit = (side < 0 && rng() < 0.48) || (i >= 4 && rng() < 0.55);
      const isRusset = variant === 2 && i >= 3 && rng() < 0.22; // 变体2微带一抹水杉初秋赭金梢，极富诗意！
      const rgb = isRusset
        ? '176, 126, 68'
        : isLit
          ? (rng() < 0.45 ? '118, 192, 132' : '74, 152, 102')
          : (rng() < 0.5 ? '22, 74, 54' : '38, 104, 72');
      paintFoliageDab(ctx, nx, ny, 9.5 + rng() * 8.5, 2.2 + rng() * 1.6, ang, rgb, 0.66 + rng() * 0.24, rng);
    }
  }
  // 顶梢轻灵尖冠
  const tipX = ax + lean;
  for (let k = 0; k < 14; k++) {
    paintFoliageDab(ctx, tipX + (rng() - 0.5) * 14, topY - 4 + rng() * 22, 8 + rng() * 6, 2.0, -Math.PI * 0.5 + (rng() - 0.5) * 0.9, k % 2 === 0 ? '86, 166, 108' : '132, 204, 138', 0.72, rng);
  }

  return { canvas, w: W, h: H, ax, ay };
}

/**
 * K. 离线精绘「瀑源水杉谷 · Smooth-Min 连续 SDF 水墨清溪」（2320×1260 半分辨率距离场烘焙！）
 * 100% 同源读取 surfaceTruth.js evalCypressValleyWaterSD：
 * - 西北无缝衔接百丈落日巨瀑主潭，经中段窄泓竹桥舒展为东侧开阔水杉浅滩湾；
 * - 浅滩清透透卵石 (sd ∈ [-28, 0]) -> 深泓沉郁翡翠青碧 (sd <= -28)，一眼可读方案 A 水陆博弈！
 */
function bakeCypressCreekWaterSprite() {
  if (typeof document === 'undefined') return null;
  const W = 2320;
  const H = 1260;
  const wx0 = 33420;
  const wy0 = 19280;
  const ax = 34560 - wx0; // 1140
  const ay = 19860 - wy0; // 580
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(8643);

  const sw = W >> 1;
  const sh = H >> 1;
  const scratch = document.createElement('canvas');
  scratch.width = sw;
  scratch.height = sh;
  const sctx = scratch.getContext('2d');
  const img = sctx.createImageData(sw, sh);
  const data = img.data;

  for (let py = 0; py < sh; py++) {
    const wy = wy0 + py * 2 + 1;
    const rowOff = py * sw;
    for (let px = 0; px < sw; px++) {
      const wx = wx0 + px * 2 + 1;
      const rawSd = evalCypressValleyWaterSD(wx, wy);
      if (rawSd > 66) continue;

      const n1 = fbmWater2(wx * 0.0078 + 2.7, wy * 0.0078 - 4.1) - 0.5;
      const n2 = fbmWater2(wx * 0.025 - 5.3, wy * 0.025 + 6.9) - 0.5;
      const sdOrg = rawSd + n1 * 17.5 + n2 * 5.2;
      if (sdOrg > 42) continue;

      // 1) 湿润青苔卵石岸带
      const bankWet = smooth01(42, -2, sdOrg);
      const mossK = clamp01(0.5 + n1 * 1.45);
      let r = 38 + (68 - 38) * mossK;
      let g = 84 + (118 - 84) * mossK;
      let b = 66 + (86 - 66) * mossK;
      let a = bankWet * 0.36;

      // 2) 清溪连续水深渲染（较母木心略更清透碧亮，呼应瀑源活水清秀气韵！）
      const waterCover = smooth01(6.2, -5.2, sdOrg);
      if (waterCover > 0.002) {
        const depth = clamp01((-sdOrg + 4) / 112 + n2 * 0.05);
        const caustic = smooth01(0.52, 0.85, fbmWater2(wx * 0.019 + 8.4, wy * 0.021 - 3.9));
        const pebble = smooth01(0.65, 0.88, valueNoise2W(wx * 0.095, wy * 0.095));

        let wr, wg, wb;
        if (depth < 0.30) {
          const t = depth / 0.30;
          wr = 118 + (58 - 118) * t;
          wg = 188 + (162 - 188) * t;
          wb = 172 + (154 - 172) * t;
          wr += pebble * 14 * (1 - t);
          wg += pebble * 10 * (1 - t);
          wb += pebble * 6 * (1 - t);
        } else if (depth < 0.68) {
          const t = (depth - 0.30) / 0.38;
          wr = 58 + (22 - 58) * t;
          wg = 162 + (104 - 162) * t;
          wb = 154 + (112 - 154) * t;
        } else {
          const t = (depth - 0.68) / 0.32;
          wr = 22 + (14 - 22) * t;
          wg = 104 + (72 - 104) * t;
          wb = 112 + (84 - 112) * t;
        }
        const cAmt = caustic * (0.16 + 0.16 * (1 - Math.abs(depth - 0.45) * 1.6));
        wr = Math.min(244, wr + cAmt * 74);
        wg = Math.min(252, wg + cAmt * 86);
        wb = Math.min(248, wb + cAmt * 78);

        const wa = clamp01(waterCover * (0.72 + depth * 0.24));
        const outA = wa + a * (1 - wa);
        if (outA > 0.001) {
          r = (wr * wa + r * a * (1 - wa)) / outA;
          g = (wg * wa + g * a * (1 - wa)) / outA;
          b = (wb * wa + b * a * (1 - wa)) / outA;
          a = outA;
        }
      }

      const idx = (rowOff + px) * 4;
      data[idx] = r | 0;
      data[idx + 1] = g | 0;
      data[idx + 2] = b | 0;
      data[idx + 3] = Math.round(clamp01(a) * 255);
    }
  }

  sctx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(scratch, 0, 0, W, H);

  // 浅滩水底散落淡影鹅卵石
  for (let p = 0; p < 42; p++) {
    const px = 140 + rng() * (W - 280);
    const py = 140 + rng() * (H - 280);
    const sd = evalCypressValleyWaterSD(wx0 + px, wy0 + py);
    if (sd > -2 || sd < -28) continue;
    ctx.fillStyle = p % 2 === 0 ? 'rgba(64, 98, 86, 0.30)' : 'rgba(102, 130, 112, 0.24)';
    ctx.beginPath();
    ctx.ellipse(px, py, 4.5 + rng() * 6.5, 2.4 + rng() * 3.4, rng() * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  return { canvas, w: W, h: H, ax, ay };
}


/** L. 离线精绘「没骨写意雨林芭蕉丛」（2 种变体：舒展拱弧大蕉叶 + 柔和风裂叶缘 + 淡叶脉，彻底告别黑框卡通刺球！） */
function bakeRainforestPalmSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 180;
  const H = 148;
  const ax = 90;
  const ay = 118;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(6917 + variant * 163);

  paintWetWashBlob(ctx, ax + 2, ay + 4, 46, 15, '12, 32, 22', 0.32, rng);
  paintWetWashBlob(ctx, ax, ay - 2, 26, 10, '26, 70, 44', 0.28, rng);

  const fronds = variant === 0
    ? [
        { ang: -2.52, len: 56, w: 13, arch: -10, d: '#1c5238', m: '#2c764e', h: '#58a66e' },
        { ang: -2.02, len: 64, w: 15, arch:  -6, d: '#225e40', m: '#368858', h: '#6cb87c' },
        { ang: -1.48, len: 68, w: 15, arch:   4, d: '#286c48', m: '#429862', h: '#82cc8e' },
        { ang: -0.96, len: 60, w: 14, arch:   9, d: '#205a3d', m: '#328052', h: '#62ae74' },
        { ang: -0.44, len: 50, w: 12, arch:  11, d: '#266644', m: '#3e925c', h: '#78c286' },
      ]
    : [
        { ang: -2.42, len: 54, w: 13, arch:  -9, d: '#1d5439', m: '#2e7a50', h: '#5caa72' },
        { ang: -1.86, len: 66, w: 15, arch:  -4, d: '#256644', m: '#3c905c', h: '#76c284' },
        { ang: -1.32, len: 62, w: 14, arch:   6, d: '#296e4a', m: '#469e66', h: '#88d092' },
        { ang: -0.74, len: 56, w: 13, arch:  10, d: '#1f583c', m: '#348254', h: '#64b076' },
      ];

  for (let i = 0; i < fronds.length; i++) {
    const fr = fronds[i];
    ctx.save();
    ctx.translate(ax + (i - (fronds.length - 1) * 0.5) * 4, ay + 2);
    ctx.rotate(fr.ang);
    const lg = ctx.createLinearGradient(0, -fr.w, fr.len, fr.w);
    lg.addColorStop(0, fr.d);
    lg.addColorStop(0.52, fr.m);
    lg.addColorStop(1, fr.h);
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(fr.len * 0.44, -fr.w + fr.arch * 0.25, fr.len, fr.arch * 0.45);
    ctx.quadraticCurveTo(fr.len * 0.46, fr.w * 0.88 + fr.arch * 0.25, 0, 0);
    ctx.closePath();
    ctx.fill();
    // 极轻没骨淡墨缘（彻底去重黑框！）
    ctx.strokeStyle = 'rgba(16, 46, 30, 0.30)';
    ctx.lineWidth = 0.85;
    ctx.stroke();
    // 柔和淡嫩绿叶脉
    ctx.strokeStyle = 'rgba(202, 242, 188, 0.46)';
    ctx.lineWidth = 1.05;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.quadraticCurveTo(fr.len * 0.48, fr.arch * 0.22, fr.len * 0.90, fr.arch * 0.40);
    ctx.stroke();
    ctx.restore();
  }
  for (let k = 0; k < 7; k++) {
    paintFoliageDab(ctx, ax + (rng() - 0.5) * 44, ay + 3 + (rng() - 0.5) * 5, 6 + rng() * 5, 2.2, (rng() - 0.5) * 0.8, '42, 98, 60', 0.54, rng);
  }
  return { canvas, w: W, h: H, ax, ay };
}

/** M. 离线精绘「没骨写意龟背竹阔叶丛」（2 种变体：水墨柔边大裂叶 + 淡绿脉络，零黑框卡通感！） */
function bakeMonsteraClumpSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 160;
  const H = 136;
  const ax = 80;
  const ay = 110;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(7129 + variant * 173);

  paintWetWashBlob(ctx, ax + 2, ay + 4, 42, 13, '12, 32, 22', 0.32, rng);

  const leaves = variant === 0
    ? [
        { ox: -22, oy: -20, rot: -0.68, r: 20, d: '#1b5036', m: '#2a724c', h: '#52a06a' },
        { ox:  20, oy: -22, rot:  0.58, r: 19, d: '#1e583b', m: '#307c52', h: '#5eaa72' },
        { ox:  -3, oy: -36, rot: -0.08, r: 23, d: '#246644', m: '#3c905e', h: '#76c286' },
        { ox:  15, oy: -34, rot:  0.34, r: 17, d: '#286e4a', m: '#449a64', h: '#82cc90' },
        { ox: -16, oy: -32, rot: -0.36, r: 16, d: '#226242', m: '#388a5a', h: '#6cb87e' },
      ]
    : [
        { ox: -24, oy: -22, rot: -0.72, r: 19, d: '#1c5238', m: '#2c764e', h: '#56a46e' },
        { ox:  22, oy: -18, rot:  0.64, r: 18, d: '#1f5a3d', m: '#327e54', h: '#62ae76' },
        { ox:   4, oy: -38, rot:  0.12, r: 24, d: '#266846', m: '#3e9260', h: '#7ac68a' },
        { ox: -14, oy: -34, rot: -0.32, r: 17, d: '#226040', m: '#368858', h: '#6eb880' },
      ];

  for (let i = 0; i < leaves.length; i++) {
    const lf = leaves[i];
    strokeDryBrushBranch(ctx, ax + lf.ox * 0.15, ay + 2, ax + lf.ox * 0.45, ay + lf.oy * 0.55, ax + lf.ox, ay + lf.oy, 3.6, 1.6, rng, {
      inkRgb: '24, 66, 44', warmRgb: '64, 124, 78', bristles: 3, alpha: 0.76,
    });
    ctx.save();
    ctx.translate(ax + lf.ox, ay + lf.oy);
    ctx.rotate(lf.rot);
    const lg = ctx.createRadialGradient(-lf.r * 0.2, -lf.r * 0.25, 2, 0, 0, lf.r * 1.1);
    lg.addColorStop(0, lf.h);
    lg.addColorStop(0.55, lf.m);
    lg.addColorStop(1, lf.d);
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(0, lf.r * 0.52);
    ctx.bezierCurveTo(-lf.r * 0.96, lf.r * 0.22, -lf.r * 0.88, -lf.r * 0.84, 0, -lf.r);
    ctx.bezierCurveTo(lf.r * 0.88, -lf.r * 0.84, lf.r * 0.96, lf.r * 0.22, 0, lf.r * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(16, 46, 30, 0.32)';
    ctx.lineWidth = 0.85;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(192, 238, 184, 0.44)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(0, lf.r * 0.36); ctx.lineTo(0, -lf.r * 0.78);
    ctx.moveTo(0, 0); ctx.lineTo(-lf.r * 0.48, -lf.r * 0.26);
    ctx.moveTo(0, 0); ctx.lineTo( lf.r * 0.48, -lf.r * 0.26);
    ctx.stroke();
    ctx.restore();
  }
  return { canvas, w: W, h: H, ax, ay };
}

/** N. 离线精绘「宋元斧劈皴古石望烽碑」（2 种变体：0 苍古风蚀石烽 / 1 雨林覆苔青石望瀑烽，彻底告别黑框几何梯形！） */
function bakeWatchBeaconSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 136;
  const H = 166;
  const ax = 68;
  const ay = 142;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(8453 + variant * 197);
  const isMossy = variant === 1;

  // 1) 柔和长影与青苔接地影
  paintWetWashBlob(ctx, ax + 5, ay + 4, 44, 14, '16, 26, 20', 0.36, rng);

  // 辅助绘制带斧劈皴石纹与干笔淡墨轮廓的石构件
  const paintWeatheredStonePoly = (pts, topCol, midCol, botCol, mossTop = false) => {
    const trace = () => {
      ctx.beginPath();
      ctx.moveTo(ax + pts[0][0], ay + pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(ax + pts[i][0], ay + pts[i][1]);
      ctx.closePath();
    };
    ctx.save();
    trace();
    ctx.save();
    ctx.clip();
    let minY = 999, maxY = -999, minX = 999, maxX = -999;
    for (const [px, py] of pts) {
      if (px < minX) minX = px; if (px > maxX) maxX = px;
      if (py < minY) minY = py; if (py > maxY) maxY = py;
    }
    const g = ctx.createLinearGradient(ax + minX, ay + minY, ax + maxX, ay + maxY);
    g.addColorStop(0, topCol);
    g.addColorStop(0.52, midCol);
    g.addColorStop(1, botCol);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // 斧劈皴斜向干笔风蚀凿痕
    for (let c = 0; c < 14; c++) {
      const sx = ax + minX + rng() * (maxX - minX);
      const sy = ay + minY + rng() * (maxY - minY);
      const len = 6 + rng() * 14;
      const ang = 0.25 + (rng() - 0.5) * 0.4;
      ctx.strokeStyle = c % 3 === 0 ? 'rgba(208, 214, 198, 0.24)' : 'rgba(20, 26, 22, 0.36)';
      ctx.lineWidth = 0.9 + rng() * 1.4;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len); ctx.stroke();
    }
    if (isMossy && mossTop) {
      paintWetWashBlob(ctx, ax + (minX + maxX) * 0.5 - 4, ay + minY + 3, (maxX - minX) * 0.48, 8, '56, 128, 78', 0.68, rng);
      for (let m = 0; m < 8; m++) {
        paintFoliageDab(ctx, ax + minX + rng() * (maxX - minX), ay + minY + rng() * 10, 5 + rng() * 4, 2.0, (rng() - 0.5) * 0.9, '74, 148, 88', 0.58, rng);
      }
    }
    ctx.restore();
    // 极轻手绘干笔轮廓（绝无粗硬黑框！）
    ctx.strokeStyle = 'rgba(24, 28, 24, 0.48)';
    ctx.lineWidth = 1.05;
    trace();
    ctx.stroke();
    ctx.restore();
  };

  const cTop = isMossy ? '#7e8c82' : '#807668';
  const cMid = isMossy ? '#54625a' : '#564e44';
  const cBot = isMossy ? '#2e3834' : '#322b25';

  // 2) 两级风化青石基座（微缺残角）
  paintWeatheredStonePoly([[-34, 6], [-31, -4], [-25, -9], [26, -9], [32, -3], [33, 6]], cTop, cMid, cBot, true);
  // 3) 巍峨收腰石碑身（带自然凿面起伏）
  paintWeatheredStonePoly([[-21, -8], [-18, -50], [-14, -92], [14, -92], [17, -52], [20, -8]], cTop, cMid, cBot, false);
  // 4) 中腰飞檐石笠（微残带苔）
  paintWeatheredStonePoly([[-23, -48], [-18, -55], [17, -55], [22, -49], [18, -46], [-19, -46]], '#6b7970', '#445049', '#252e2a', true);
  // 5) 碑顶铜绿古铜烽火盆（带双耳翘檐）
  paintWeatheredStonePoly(
    [[-24, -92], [-29, -104], [-14, -101], [0, -100], [14, -101], [29, -104], [24, -92]],
    isMossy ? '#5c7268' : '#584e44',
    isMossy ? '#3b4e47' : '#3c342d',
    '#1f2421',
    false,
  );

  // 6) 雨林变体：石脚缠绕碎苔草与一缕攀石细藤
  if (isMossy) {
    for (let k = 0; k < 10; k++) {
      paintFoliageDab(ctx, ax + (rng() - 0.5) * 62, ay + 5 + (rng() - 0.5) * 4, 6 + rng() * 5, 2.2, (rng() - 0.5) * 0.7, k % 2 === 0 ? '44, 104, 64' : '74, 138, 82', 0.62, rng);
    }
    paintWetWashBlob(ctx, ax - 14, ay - 26, 10, 14, '54, 122, 74', 0.44, rng);
  }
  return { canvas, w: W, h: H, ax, ay };
}


/**
 * O. 离线精绘「迷蕨垂藤廊 · Smooth-Min 连续 SDF 深黛幽溪」（2240×980 半分辨率距离场烘焙！）
 * 100% 同源读取 surfaceTruth.js evalCorridorStreamWaterSD：
 * - 较水杉谷更沉郁清冷的深黛翡翠水色，烘托幽深林廊潜行氛围；
 * - 浅滩清透透卵石 (sd ∈ [-28, 0]) -> 深泓深黛石青 (sd <= -28)，一眼可读方案 A 水陆博弈！
 */
function bakeCorridorStreamWaterSprite() {
  if (typeof document === 'undefined') return null;
  const W = 2240;
  const H = 980;
  const wx0 = 34360;
  const wy0 = 22120;
  const ax = 35450 - wx0; // 1090
  const ay = 22450 - wy0; // 330
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(9713);

  const sw = W >> 1;
  const sh = H >> 1;
  const scratch = document.createElement('canvas');
  scratch.width = sw;
  scratch.height = sh;
  const sctx = scratch.getContext('2d');
  const img = sctx.createImageData(sw, sh);
  const data = img.data;

  for (let py = 0; py < sh; py++) {
    const wy = wy0 + py * 2 + 1;
    const rowOff = py * sw;
    for (let px = 0; px < sw; px++) {
      const wx = wx0 + px * 2 + 1;
      const rawSd = evalCorridorStreamWaterSD(wx, wy);
      if (rawSd > 64) continue;

      const n1 = fbmWater2(wx * 0.0082 + 6.4, wy * 0.0082 - 3.3) - 0.5;
      const n2 = fbmWater2(wx * 0.026 - 4.7, wy * 0.026 + 7.2) - 0.5;
      const sdOrg = rawSd + n1 * 17.0 + n2 * 5.2;
      if (sdOrg > 40) continue;

      // 1) 幽暗湿润青苔泥岸带
      const bankWet = smooth01(40, -2, sdOrg);
      const mossK = clamp01(0.5 + n1 * 1.45);
      let r = 30 + (58 - 30) * mossK;
      let g = 72 + (104 - 72) * mossK;
      let b = 56 + (76 - 56) * mossK;
      let a = bankWet * 0.38;

      // 2) 深黛幽溪连续水深渲染
      const waterCover = smooth01(6.0, -5.0, sdOrg);
      if (waterCover > 0.002) {
        const depth = clamp01((-sdOrg + 4) / 102 + n2 * 0.05);
        const caustic = smooth01(0.54, 0.86, fbmWater2(wx * 0.020 + 5.1, wy * 0.022 - 8.2));
        const pebble = smooth01(0.66, 0.88, valueNoise2W(wx * 0.098, wy * 0.098));

        let wr, wg, wb;
        if (depth < 0.32) {
          const t = depth / 0.32;
          wr = 98 + (44 - 98) * t;
          wg = 166 + (136 - 166) * t;
          wb = 152 + (132 - 152) * t;
          wr += pebble * 13 * (1 - t);
          wg += pebble * 10 * (1 - t);
          wb += pebble * 6 * (1 - t);
        } else if (depth < 0.68) {
          const t = (depth - 0.32) / 0.36;
          wr = 44 + (16 - 44) * t;
          wg = 136 + (86 - 136) * t;
          wb = 132 + (94 - 132) * t;
        } else {
          const t = (depth - 0.68) / 0.32;
          wr = 16 + (10 - 16) * t;
          wg = 86 + (56 - 86) * t;
          wb = 94 + (68 - 94) * t;
        }
        const cAmt = caustic * (0.12 + 0.14 * (1 - Math.abs(depth - 0.44) * 1.6));
        wr = Math.min(238, wr + cAmt * 66);
        wg = Math.min(248, wg + cAmt * 78);
        wb = Math.min(244, wb + cAmt * 72);

        const wa = clamp01(waterCover * (0.74 + depth * 0.23));
        const outA = wa + a * (1 - wa);
        if (outA > 0.001) {
          r = (wr * wa + r * a * (1 - wa)) / outA;
          g = (wg * wa + g * a * (1 - wa)) / outA;
          b = (wb * wa + b * a * (1 - wa)) / outA;
          a = outA;
        }
      }

      const idx = (rowOff + px) * 4;
      data[idx] = r | 0;
      data[idx + 1] = g | 0;
      data[idx + 2] = b | 0;
      data[idx + 3] = Math.round(clamp01(a) * 255);
    }
  }

  sctx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(scratch, 0, 0, W, H);

  // 浅滩水底零星淡影鹅卵石
  for (let p = 0; p < 34; p++) {
    const px = 140 + rng() * (W - 280);
    const py = 120 + rng() * (H - 240);
    const sd = evalCorridorStreamWaterSD(wx0 + px, wy0 + py);
    if (sd > -2 || sd < -28) continue;
    ctx.fillStyle = p % 2 === 0 ? 'rgba(54, 88, 76, 0.30)' : 'rgba(86, 114, 98, 0.24)';
    ctx.beginPath();
    ctx.ellipse(px, py, 4.2 + rng() * 6.0, 2.2 + rng() * 3.2, rng() * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  return { canvas, w: W, h: H, ax, ay };
}

/**
 * P. 离线精绘「宋元破墨荆棘刺藤墙」（2 种变体：深黛灌木底 + 盘结枯笔紫褐老刺藤 + 细密混点暗叶，彻底告别椭圆色块！）
 */
function bakeThornyBrambleSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 180;
  const H = 112;
  const ax = 90;
  const ay = 82;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(6619 + variant * 191);

  // 1) 柔和深影融地
  paintWetWashBlob(ctx, ax + 2, ay + 6, 62, 19, '10, 26, 18', 0.38, rng);
  // 2) 多层破墨暗绿灌木云底（非硬边几何椭圆！）
  const clouds = variant === 0
    ? [[-34, -10, 32, 18], [32, -12, 30, 17], [0, -20, 42, 22], [-14, -26, 24, 15], [18, -22, 22, 14]]
    : [[-36, -12, 30, 17], [28, -10, 34, 18], [-4, -22, 40, 21], [16, -27, 25, 14], [-22, -20, 22, 14]];
  for (let i = 0; i < clouds.length; i++) {
    const [ox, oy, rx, ry] = clouds[i];
    paintWetWashBlob(ctx, ax + ox, ay + oy + 3, rx * 1.12, ry * 1.05, '16, 44, 30', 0.62, rng);
    paintWetWashBlob(ctx, ax + ox - 3, ay + oy - 2, rx * 0.88, ry * 0.82, '28, 72, 48', 0.56, rng);
  }
  // 3) 85 笔深黛与灰绿混点棘丛碎叶
  for (let k = 0; k < 85; k++) {
    const c = clouds[Math.floor(rng() * clouds.length)];
    const a = rng() * Math.PI * 2;
    const rr = Math.pow(rng(), 0.62);
    const lx = ax + c[0] + Math.cos(a) * c[2] * rr;
    const ly = ay + c[1] + Math.sin(a) * c[3] * rr;
    const rgb = k % 3 === 0 ? '18, 48, 34' : (k % 3 === 1 ? '36, 86, 56' : '64, 118, 76');
    paintFoliageDab(ctx, lx, ly, 6.5 + rng() * 6.5, 2.6 + rng() * 2.0, (rng() - 0.5) * 1.3, rgb, 0.68 + rng() * 0.24, rng);
  }
  // 4) 3 股交缠盘曲的枯笔暗紫褐老刺藤 + 锐利暗赭棘刺
  const vineOpts = { inkRgb: '42, 26, 30', warmRgb: '112, 82, 74', bristles: 4, alpha: 0.90 };
  strokeDryBrushBranch(ctx, ax - 54, ay + 2, ax - 16, ay - 34, ax + 48, ay - 18, 5.2, 2.8, rng, vineOpts);
  strokeDryBrushBranch(ctx, ax - 46, ay - 18, ax + 4, ay - 38, ax + 54, ay + 4, 4.8, 2.6, rng, vineOpts);
  strokeDryBrushBranch(ctx, ax - 24, ay + 4, ax + 14, ay - 26, ax + 44, ay - 28, 3.8, 1.8, rng, vineOpts);
  const thorns = [[-36, -12, -0.5], [-16, -27, -0.2], [4, -22, 0.3], [22, -25, 0.5], [38, -12, 0.7], [-6, -10, -0.3]];
  for (let t = 0; t < thorns.length; t++) {
    const [tx, ty, rot] = thorns[t];
    ctx.save();
    ctx.translate(ax + tx, ay + ty);
    ctx.rotate(rot);
    ctx.fillStyle = '#7e5c52';
    ctx.beginPath();
    ctx.moveTo(-2.4, 1); ctx.lineTo(0.4, -7.2); ctx.lineTo(2.4, 1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // 5) 压住底缘的碎苔草
  for (let m = 0; m < 10; m++) {
    paintFoliageDab(ctx, ax + (rng() - 0.5) * 96, ay + 4 + (rng() - 0.5) * 5, 6 + rng() * 5, 2.0, (rng() - 0.5) * 0.8, '42, 98, 60', 0.56, rng);
  }
  return { canvas, w: W, h: H, ax, ay };
}

/**
 * Q. 离线精绘「南疆斧劈皴青苔残垣」（2 种变体：残缺祭坛风化石垣 + 云雷浅浮雕 + 顶覆翡翠厚苔与垂藤，彻底去粗黑框！）
 */
function bakeJungleRuinWallSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 210;
  const H = 104;
  const ax = 105;
  const ay = 78;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(7529 + variant * 211);

  paintWetWashBlob(ctx, ax + 3, ay + 6, 84, 17, '12, 28, 22', 0.36, rng);

  const pts = variant === 0
    ? [[-76, 6], [-72, -32], [-44, -44], [-14, -30], [10, -48], [48, -40], [72, -26], [76, 6]]
    : [[-74, 6], [-68, -26], [-34, -46], [4, -42], [28, -28], [58, -40], [74, -22], [75, 6]];

  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(ax + pts[0][0], ay + pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(ax + pts[i][0], ay + pts[i][1]);
    ctx.closePath();
  };

  ctx.save();
  trace();
  ctx.save();
  ctx.clip();

  // 湿润青灰古石渐变受光面
  const wg = ctx.createLinearGradient(ax - 70, ay - 48, ax + 72, ay + 8);
  wg.addColorStop(0, '#728279');
  wg.addColorStop(0.48, '#4a5a54');
  wg.addColorStop(0.84, '#2d3b37');
  wg.addColorStop(1, '#1d2724');
  ctx.fillStyle = wg;
  ctx.fillRect(0, 0, W, H);

  // 石砖拼缝与斧劈皴风蚀斜凿痕
  for (let c = 0; c < 26; c++) {
    const sx = ax - 70 + rng() * 140;
    const sy = ay - 44 + rng() * 48;
    const len = 8 + rng() * 18;
    const ang = 0.20 + (rng() - 0.5) * 0.42;
    ctx.strokeStyle = c % 3 === 0 ? 'rgba(182, 196, 184, 0.24)' : 'rgba(18, 26, 24, 0.42)';
    ctx.lineWidth = 0.9 + rng() * 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len); ctx.stroke();
  }
  // 横向古石砌缝
  ctx.strokeStyle = 'rgba(20, 30, 26, 0.42)';
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.moveTo(ax - 74, ay - 16); ctx.lineTo(ax + 74, ay - 14);
  ctx.moveTo(ax - 32, ay - 42); ctx.lineTo(ax - 30, ay - 16);
  ctx.moveTo(ax + 24, ay - 40); ctx.lineTo(ax + 22, ay - 15);
  ctx.moveTo(ax - 6,  ay - 15); ctx.lineTo(ax - 4,  ay + 6);
  ctx.stroke();

  // 古老蛇藤云雷浅浮雕纹
  ctx.strokeStyle = 'rgba(24, 42, 36, 0.48)';
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.moveTo(ax - 54, ay - 22);
  ctx.quadraticCurveTo(ax - 28, ay - 34, ax, ay - 22);
  ctx.quadraticCurveTo(ax + 26, ay - 10, ax + 50, ay - 24);
  ctx.stroke();

  // 墙顶厚青苔毯
  paintWetWashBlob(ctx, ax - 36, ay - 38, 34, 12, '46, 118, 72', 0.72, rng);
  paintWetWashBlob(ctx, ax + 24, ay - 38, 38, 12, '62, 138, 82', 0.68, rng);
  for (let m = 0; m < 22; m++) {
    paintFoliageDab(ctx, ax - 64 + rng() * 128, ay - 44 + rng() * 18, 6 + rng() * 5, 2.4, (rng() - 0.5) * 1.1,
      m % 2 === 0 ? '48, 122, 74' : '88, 162, 96', 0.60, rng);
  }
  ctx.restore(); // end clip

  // 极轻手绘干笔轮廓
  ctx.strokeStyle = 'rgba(20, 28, 24, 0.48)';
  ctx.lineWidth = 1.05;
  trace();
  ctx.stroke();

  // 墙面自然垂落的 4 缕苍绿攀藤与墙脚碎苔草
  for (const [vx, vy0, vl] of [[-42, -38, 32], [-8, -32, 26], [30, -40, 36], [56, -30, 24]]) {
    ctx.strokeStyle = 'rgba(42, 108, 64, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(ax + vx, ay + vy0);
    ctx.quadraticCurveTo(ax + vx + 5, ay + vy0 + vl * 0.5, ax + vx - 2, ay + vy0 + vl);
    ctx.stroke();
    paintFoliageDab(ctx, ax + vx + 2, ay + vy0 + vl * 0.65, 5.5, 2.2, 0.5, '66, 142, 82', 0.68, rng);
  }
  for (let k = 0; k < 12; k++) {
    paintFoliageDab(ctx, ax + (rng() - 0.5) * 144, ay + 5 + (rng() - 0.5) * 4, 6 + rng() * 5, 2.0, (rng() - 0.5) * 0.7, '42, 98, 60', 0.56, rng);
  }
  ctx.restore();
  return { canvas, w: W, h: H, ax, ay };
}

/**
 * R. 离线精绘「宋元解索皴青苔朽木倒木」（2 种变体：空心老木横卧 + 真实树皮裂纹 + 没骨翡翠厚苔与青玉小菇，告别黑框香蕉！）
 */
function bakeMossyFallenLogSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 160;
  const H = 86;
  const ax = 80;
  const ay = 56;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(8191 + variant * 157);

  paintWetWashBlob(ctx, ax + 2, ay + 7, 58, 15, '10, 28, 20', 0.36, rng);

  // 用宋元树皮皴法原语直接横绘苍老倒木干身！
  const pts = variant === 0
    ? [[ax - 50, ay + 2, 24], [ax - 16, ay - 4, 26], [ax + 20, ay - 3, 22], [ax + 50, ay + 2, 16]]
    : [[ax - 52, ay + 4, 22], [ax - 14, ay - 2, 25], [ax + 24, ay - 5, 23], [ax + 52, ay + 0, 15]];
  paintGnarledBarkSpine(ctx, pts, rng, {
    litRgb: '126, 108, 86', midRgb: '72, 60, 48', darkRgb: '28, 22, 17',
    bounceRgb: '52, 94, 66', fissureCount: 12, knotCount: 1, mossCount: 8, gnarlAmp: 0.14,
  });

  // 左侧空心朽木暗断面 + 枯枝断茬
  ctx.fillStyle = '#1f1a15';
  ctx.beginPath(); ctx.ellipse(ax - 50, ay + 2, 5.8, 9.2, 0.14, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(138, 118, 94, 0.56)';
  ctx.lineWidth = 1.25;
  ctx.stroke();
  strokeDryBrushBranch(ctx, ax + 28, ay - 5, ax + 42, ay - 16, ax + 54, ay - 22, 5.2, 1.4, rng, {
    inkRgb: '38, 30, 22', warmRgb: '118, 102, 82', bristles: 4, alpha: 0.85,
  });

  // 倒木背脊柔润翡翠厚苔毯 + 2 朵淡青碧小菇
  paintWetWashBlob(ctx, ax - 10, ay - 10, 32, 8.5, '46, 120, 74', 0.72, rng);
  paintWetWashBlob(ctx, ax + 12, ay - 9, 22, 7.0, '72, 152, 88', 0.62, rng);
  for (let m = 0; m < 14; m++) {
    paintFoliageDab(ctx, ax - 36 + rng() * 72, ay - 12 + rng() * 10, 5 + rng() * 5, 2.2, (rng() - 0.5) * 0.9,
      m % 2 === 0 ? '48, 122, 72' : '92, 168, 98', 0.62, rng);
  }
  for (const [mx, my, rx, ry] of [[-14, -14, 5.2, 2.6], [8, -13, 4.2, 2.2], [-6, -12, 3.2, 1.8]]) {
    ctx.fillStyle = '#6eb4a4';
    ctx.beginPath(); ctx.ellipse(ax + mx, ay + my, rx, ry, -0.1, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#a4dfd0';
    ctx.beginPath(); ctx.ellipse(ax + mx - 0.8, ay + my - 0.6, rx * 0.45, ry * 0.4, 0, 0, Math.PI * 2); ctx.fill();
  }
  // 压住倒木底部泥土接缝的碎草
  for (let k = 0; k < 10; k++) {
    paintFoliageDab(ctx, ax + (rng() - 0.5) * 96, ay + 7 + (rng() - 0.5) * 4, 5.5 + rng() * 4.5, 2.0, (rng() - 0.5) * 0.7, '42, 98, 60', 0.56, rng);
  }
  return { canvas, w: W, h: H, ax, ay };
}


/**
 * S. 离线精绘「绯花古药台 · 东翼上林高台 Smooth-Min 连续 SDF 清溪」（2040×1420 半分辨率距离场烘焙！）
 * 100% 同源读取 surfaceTruth.js evalKapokStreamWaterSD：
 * - 暖阳清亮岭南翡翠水色 + 浅滩清透卵石 + 水面飘浮朱红木棉落瓣！
 */
function bakeKapokStreamWaterSprite() {
  if (typeof document === 'undefined') return null;
  const W = 2040;
  const H = 1420;
  const wx0 = 46060;
  const wy0 = 22740;
  const ax = 47200 - wx0; // 1140
  const ay = 23600 - wy0; // 860
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(9341);

  const sw = W >> 1;
  const sh = H >> 1;
  const scratch = document.createElement('canvas');
  scratch.width = sw;
  scratch.height = sh;
  const sctx = scratch.getContext('2d');
  const img = sctx.createImageData(sw, sh);
  const data = img.data;

  for (let py = 0; py < sh; py++) {
    const wy = wy0 + py * 2 + 1;
    const rowOff = py * sw;
    for (let px = 0; px < sw; px++) {
      const wx = wx0 + px * 2 + 1;
      const rawSd = evalKapokStreamWaterSD(wx, wy);
      if (rawSd > 64) continue;

      const n1 = fbmWater2(wx * 0.0080 + 3.1, wy * 0.0080 - 5.2) - 0.5;
      const n2 = fbmWater2(wx * 0.025 - 2.9, wy * 0.025 + 6.4) - 0.5;
      const sdOrg = rawSd + n1 * 17.0 + n2 * 5.2;
      if (sdOrg > 40) continue;

      const bankWet = smooth01(40, -2, sdOrg);
      const mossK = clamp01(0.5 + n1 * 1.45);
      let r = 42 + (74 - 42) * mossK;
      let g = 88 + (122 - 88) * mossK;
      let b = 68 + (88 - 68) * mossK;
      let a = bankWet * 0.36;

      const waterCover = smooth01(6.2, -5.0, sdOrg);
      if (waterCover > 0.002) {
        const depth = clamp01((-sdOrg + 4) / 108 + n2 * 0.05);
        const caustic = smooth01(0.52, 0.85, fbmWater2(wx * 0.019 + 9.1, wy * 0.021 - 4.7));
        const pebble = smooth01(0.65, 0.88, valueNoise2W(wx * 0.095, wy * 0.095));

        let wr, wg, wb;
        if (depth < 0.32) {
          const t = depth / 0.32;
          wr = 122 + (60 - 122) * t;
          wg = 192 + (164 - 192) * t;
          wb = 174 + (154 - 174) * t;
          wr += pebble * 14 * (1 - t);
          wg += pebble * 10 * (1 - t);
          wb += pebble * 6 * (1 - t);
        } else if (depth < 0.68) {
          const t = (depth - 0.32) / 0.36;
          wr = 60 + (22 - 60) * t;
          wg = 164 + (108 - 164) * t;
          wb = 154 + (116 - 154) * t;
        } else {
          const t = (depth - 0.68) / 0.32;
          wr = 22 + (14 - 22) * t;
          wg = 108 + (74 - 108) * t;
          wb = 116 + (86 - 116) * t;
        }
        const cAmt = caustic * (0.16 + 0.16 * (1 - Math.abs(depth - 0.45) * 1.6));
        wr = Math.min(246, wr + cAmt * 74);
        wg = Math.min(252, wg + cAmt * 84);
        wb = Math.min(248, wb + cAmt * 74);

        const wa = clamp01(waterCover * (0.72 + depth * 0.24));
        const outA = wa + a * (1 - wa);
        if (outA > 0.001) {
          r = (wr * wa + r * a * (1 - wa)) / outA;
          g = (wg * wa + g * a * (1 - wa)) / outA;
          b = (wb * wa + b * a * (1 - wa)) / outA;
          a = outA;
        }
      }

      const idx = (rowOff + px) * 4;
      data[idx] = r | 0;
      data[idx + 1] = g | 0;
      data[idx + 2] = b | 0;
      data[idx + 3] = Math.round(clamp01(a) * 255);
    }
  }

  sctx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(scratch, 0, 0, W, H);

  // 浅滩淡影鹅卵石与零星漂浮木棉朱红落瓣
  for (let p = 0; p < 36; p++) {
    const px = 120 + rng() * (W - 240);
    const py = 120 + rng() * (H - 240);
    const sd = evalKapokStreamWaterSD(wx0 + px, wy0 + py);
    if (sd > -2 || sd < -28) continue;
    ctx.fillStyle = p % 2 === 0 ? 'rgba(68, 102, 88, 0.28)' : 'rgba(104, 132, 114, 0.24)';
    ctx.beginPath();
    ctx.ellipse(px, py, 4.5 + rng() * 6.0, 2.3 + rng() * 3.2, rng() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let k = 0; k < 22; k++) {
    const px = 380 + rng() * (W - 760);
    const py = 260 + rng() * (H - 520);
    const sd = evalKapokStreamWaterSD(wx0 + px, wy0 + py);
    if (sd > -4) continue;
    ctx.fillStyle = k % 2 === 0 ? 'rgba(222, 62, 48, 0.72)' : 'rgba(244, 112, 74, 0.64)';
    ctx.beginPath();
    ctx.ellipse(px, py, 4.2, 2.1, rng() * 3.14, 0, Math.PI * 2);
    ctx.fill();
  }

  return { canvas, w: W, h: H, ax, ay };
}

/**
 * T. 离线精绘「翡翠古榕蔓祠 · 西南新月古药泉潭」（960×520 半分辨率 Smooth-Min SDF 水墨泉潭！）
 */
function bakeShrinePondWaterSprite() {
  if (typeof document === 'undefined') return null;
  const W = 960;
  const H = 520;
  const wx0 = 37680;
  const wy0 = 24960;
  const ax = 38200 - wx0; // 520
  const ay = 25050 - wy0; // 90
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(9517);

  const sw = W >> 1;
  const sh = H >> 1;
  const scratch = document.createElement('canvas');
  scratch.width = sw;
  scratch.height = sh;
  const sctx = scratch.getContext('2d');
  const img = sctx.createImageData(sw, sh);
  const data = img.data;

  for (let py = 0; py < sh; py++) {
    const wy = wy0 + py * 2 + 1;
    const rowOff = py * sw;
    for (let px = 0; px < sw; px++) {
      const wx = wx0 + px * 2 + 1;
      const rawSd = evalShrinePondWaterSD(wx, wy);
      if (rawSd > 60) continue;

      const n1 = fbmWater2(wx * 0.0085 + 7.2, wy * 0.0085 - 2.1) - 0.5;
      const n2 = fbmWater2(wx * 0.026 - 3.8, wy * 0.026 + 5.9) - 0.5;
      const sdOrg = rawSd + n1 * 15.0 + n2 * 4.8;
      if (sdOrg > 38) continue;

      const bankWet = smooth01(38, -2, sdOrg);
      const mossK = clamp01(0.5 + n1 * 1.45);
      let r = 34 + (62 - 34) * mossK;
      let g = 78 + (112 - 78) * mossK;
      let b = 62 + (82 - 62) * mossK;
      let a = bankWet * 0.36;

      const waterCover = smooth01(5.8, -4.8, sdOrg);
      if (waterCover > 0.002) {
        const depth = clamp01((-sdOrg + 4) / 96 + n2 * 0.05);
        const caustic = smooth01(0.54, 0.86, fbmWater2(wx * 0.021 + 4.3, wy * 0.022 - 7.1));
        let wr, wg, wb;
        if (depth < 0.32) {
          const t = depth / 0.32;
          wr = 108 + (48 - 108) * t;
          wg = 178 + (148 - 178) * t;
          wb = 162 + (142 - 162) * t;
        } else if (depth < 0.68) {
          const t = (depth - 0.32) / 0.36;
          wr = 48 + (18 - 48) * t;
          wg = 148 + (94 - 148) * t;
          wb = 142 + (102 - 142) * t;
        } else {
          const t = (depth - 0.68) / 0.32;
          wr = 18 + (11 - 18) * t;
          wg = 94 + (64 - 94) * t;
          wb = 102 + (74 - 102) * t;
        }
        const cAmt = caustic * (0.14 + 0.14 * (1 - Math.abs(depth - 0.45) * 1.6));
        wr = Math.min(240, wr + cAmt * 68);
        wg = Math.min(248, wg + cAmt * 78);
        wb = Math.min(244, wb + cAmt * 72);

        const wa = clamp01(waterCover * (0.74 + depth * 0.23));
        const outA = wa + a * (1 - wa);
        if (outA > 0.001) {
          r = (wr * wa + r * a * (1 - wa)) / outA;
          g = (wg * wa + g * a * (1 - wa)) / outA;
          b = (wb * wa + b * a * (1 - wa)) / outA;
          a = outA;
        }
      }

      const idx = (rowOff + px) * 4;
      data[idx] = r | 0;
      data[idx + 1] = g | 0;
      data[idx + 2] = b | 0;
      data[idx + 3] = Math.round(clamp01(a) * 255);
    }
  }

  sctx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(scratch, 0, 0, W, H);

  for (let p = 0; p < 18; p++) {
    const px = 120 + rng() * (W - 240);
    const py = 100 + rng() * (H - 200);
    const sd = evalShrinePondWaterSD(wx0 + px, wy0 + py);
    if (sd > -2 || sd < -28) continue;
    ctx.fillStyle = 'rgba(64, 96, 84, 0.28)';
    ctx.beginPath(); ctx.ellipse(px, py, 4.2 + rng() * 5.2, 2.2 + rng() * 2.8, rng() * 3, 0, Math.PI * 2); ctx.fill();
  }
  return { canvas, w: W, h: H, ax, ay };
}

/**
 * U. 离线精绘「宋元写意没骨垂藤花枝」（2 种变体：0 烟霞紫藤 / 1 疏淡秋金藤）
 * 彻底废除僵硬垂直“梳齿/玉米棒”排布：改用斜展飘逸老藤枯枝 + 疏密错落青绿羽叶 + 随风微弯的轻盈点厾碎花穗（顶柔底散、零柱状硬块！）
 */
function bakeBlossomWisteriaSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 188;
  const H = 184;
  const ax = 76;
  const ay = 154;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(7841 + variant * 197);
  const isGold = variant === 1;

  // 1) 轻柔贴地淡影（不抢主树根影）
  paintWetWashBlob(ctx, ax + 10, ay + 4, 38, 11, '14, 34, 24', 0.24, rng);

  // 2) 细劲苍古、带优雅 S 弯斜挑的老藤主枝（从主木侧缘自然缠绕挑出，绝非生硬晾衣架！）
  paintGnarledBarkSpine(ctx, [
    [ax - 16, ay + 4,    12],
    [ax - 10, ay - 38,   9.5],
    [ax + 6,  ay - 84,   7.2],
    [ax + 34, ay - 108,  5.0],
    [ax + 68, ay - 104,  3.0],
  ], rng, {
    litRgb: '112, 98, 82', midRgb: '62, 52, 43', darkRgb: '26, 21, 17',
    bounceRgb: '50, 92, 66', fissureCount: 7, knotCount: 1, mossCount: 4, gnarlAmp: 0.16,
  });
  // 顺势分出的两股细巧枯笔侧梢
  const twigOpts = { inkRgb: '42, 34, 26', warmRgb: '108, 94, 78', bristles: 3, alpha: 0.80 };
  strokeDryBrushBranch(ctx, ax + 12, ay - 92, ax - 14, ay - 108, ax - 34, ay - 100, 4.4, 1.2, rng, twigOpts);
  strokeDryBrushBranch(ctx, ax + 38, ay - 106, ax + 64, ay - 120, ax + 88, ay - 112, 3.8, 1.0, rng, twigOpts);

  // 3) 枝梢疏朗通透的青绿羽叶云（露枝留白、绝不糊成厚绿帽！）
  const leafZones = [
    [ax - 16, ay - 102, 26, 12],
    [ax + 24, ay - 112, 36, 15],
    [ax + 64, ay - 108, 28, 12],
  ];
  for (const [lx, ly, rx, ry] of leafZones) {
    paintWetWashBlob(ctx, lx, ly, rx, ry, '34, 92, 58', 0.36, rng);
  }
  for (let k = 0; k < 36; k++) {
    const lz = leafZones[Math.floor(rng() * leafZones.length)];
    const lx = lz[0] + (rng() - 0.5) * lz[2] * 2.1;
    const ly = lz[1] + (rng() - 0.5) * lz[3] * 1.9;
    paintFoliageDab(ctx, lx, ly, 6.5 + rng() * 6.5, 2.2 + rng() * 1.4, (rng() - 0.5) * 1.4,
      k % 3 === 0 ? '26, 78, 48' : (k % 3 === 1 ? '48, 118, 72' : '86, 156, 94'), 0.66, rng);
  }

  // 4) 疏密错落、随风斜飘的宋元点厾碎花穗（高低不等、弧度各异、完全告别竖直玉米棒/梳齿帘！）
  const sprays = isGold
    ? [
        { ox: -24, oy: -98,  len: 36, bend:  10, buds: 11, scale: 0.78 },
        { ox:  -2, oy: -106, len: 56, bend:  15, buds: 17, scale: 1.02 },
        { ox:  16, oy: -112, len: 68, bend:  18, buds: 20, scale: 1.12 },
        { ox:  42, oy: -108, len: 48, bend:  13, buds: 14, scale: 0.90 },
        { ox:  66, oy: -104, len: 58, bend:  16, buds: 16, scale: 0.96 },
        { ox:  82, oy: -106, len: 30, bend:   9, buds:  9, scale: 0.72 },
      ]
    : [
        { ox: -26, oy: -96,  len: 42, bend:  11, buds: 13, scale: 0.84 },
        { ox:  -4, oy: -106, len: 66, bend:  17, buds: 19, scale: 1.08 },
        { ox:  20, oy: -110, len: 52, bend:  14, buds: 15, scale: 0.94 },
        { ox:  38, oy: -108, len: 70, bend:  19, buds: 21, scale: 1.12 },
        { ox:  64, oy: -105, len: 44, bend:  12, buds: 13, scale: 0.86 },
        { ox:  80, oy: -108, len: 32, bend:  10, buds:  9, scale: 0.72 },
      ];

  const colDeep = isGold ? '194, 146, 56'  : '132, 98, 172';
  const colMid  = isGold ? '228, 192, 96'  : '178, 148, 214';
  const colLite = isGold ? '248, 232, 168' : '228, 212, 246';

  for (let i = 0; i < sprays.length; i++) {
    const sp = sprays[i];
    const x0 = ax + sp.ox;
    const y0 = ay + sp.oy;
    const xMid = x0 + sp.bend * 0.42;
    const yMid = y0 + sp.len * 0.52;
    const xEnd = x0 + sp.bend;
    const yEnd = y0 + sp.len;

    // 极细微青绿花梗丝（自然随风弯弧）
    ctx.strokeStyle = 'rgba(54, 108, 66, 0.46)';
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(xMid, yMid, xEnd, yEnd);
    ctx.stroke();

    // 极薄柔焦淡彩雾晕（仅在花穗中上部微晕，零硬边锥块！）
    paintWetWashBlob(ctx, x0 + sp.bend * 0.34, y0 + sp.len * 0.36, 7.5 * sp.scale, sp.len * 0.34, colMid, 0.22, rng);

    // 沿弯弧点厾大小错落的散碎花瓣与花苞（上密下疏，尾端收为 1-2 粒欲坠微苞！）
    for (let b = 0; b < sp.buds; b++) {
      const u = Math.pow(b / Math.max(1, sp.buds - 1), 0.92);
      const mt = 1 - u;
      const cx = mt * mt * x0 + 2 * mt * u * xMid + u * u * xEnd;
      const cy = mt * mt * y0 + 2 * mt * u * yMid + u * u * yEnd;
      const spread = (1 - u * 0.78) * 7.8 * sp.scale;
      const px = cx + (rng() - 0.5) * spread * 2.0;
      const py = cy + (rng() - 0.5) * 4.2;
      const rx = (2.8 + rng() * 2.4) * (1 - u * 0.52) * sp.scale;
      const ry = rx * (0.62 + rng() * 0.28);
      const rgb = u < 0.28 ? colDeep : (rng() < 0.48 ? colLite : colMid);
      const alpha = (0.58 + rng() * 0.28) * (1 - u * 0.32);
      ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, (rng() - 0.5) * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 5) 2-3 缕极细垂空嫩绿藤须与 4 片飘散微花瓣，增添空灵飘逸感
  ctx.strokeStyle = 'rgba(56, 114, 68, 0.50)';
  ctx.lineWidth = 0.95;
  for (const [tx, ty, tl, tb] of [[-12, -96, 54, 12], [52, -104, 62, 16]]) {
    ctx.beginPath();
    ctx.moveTo(ax + tx, ay + ty);
    ctx.quadraticCurveTo(ax + tx + tb * 0.5, ay + ty + tl * 0.5, ax + tx + tb, ay + ty + tl);
    ctx.stroke();
  }
  for (let p = 0; p < 5; p++) {
    ctx.fillStyle = `rgba(${p % 2 === 0 ? colLite : colMid}, 0.62)`;
    ctx.beginPath();
    ctx.ellipse(ax + 12 + (rng() - 0.5) * 86, ay - 26 + (rng() - 0.5) * 44, 2.6, 1.3, rng() * 3.14, 0, Math.PI * 2);
    ctx.fill();
  }

  return { canvas, w: W, h: H, ax, ay };
}

/**
 * V. 离线精绘「宋元斧劈皴风化药宗小石龛」（青石残檐 + 厚青苔 + 褪色朱砂药封 + 落瓣，告别圆角矩形矢量龛！）
 */
function bakeWeatheredShrineSprite() {
  if (typeof document === 'undefined') return null;
  const W = 112;
  const H = 116;
  const ax = 56;
  const ay = 94;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(8831);

  paintWetWashBlob(ctx, ax + 2, ay + 4, 34, 11, '12, 28, 22', 0.34, rng);

  const paintStone = (pts, c0, c1, c2) => {
    const trace = () => {
      ctx.beginPath();
      ctx.moveTo(ax + pts[0][0], ay + pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(ax + pts[i][0], ay + pts[i][1]);
      ctx.closePath();
    };
    ctx.save();
    trace();
    ctx.save();
    ctx.clip();
    const g = ctx.createLinearGradient(ax - 24, ay - 46, ax + 24, ay + 8);
    g.addColorStop(0, c0); g.addColorStop(0.55, c1); g.addColorStop(1, c2);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    for (let c = 0; c < 12; c++) {
      const sx = ax - 24 + rng() * 48;
      const sy = ay - 44 + rng() * 48;
      ctx.strokeStyle = c % 3 === 0 ? 'rgba(196, 208, 194, 0.24)' : 'rgba(18, 26, 24, 0.36)';
      ctx.lineWidth = 0.9 + rng() * 1.1;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 5 + rng() * 8, sy + 2 + rng() * 4); ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(20, 28, 24, 0.46)';
    ctx.lineWidth = 1.0;
    trace();
    ctx.stroke();
    ctx.restore();
  };

  // 石座、龛身、残缺飞檐石盖
  paintStone([[-22, 6], [-19, -6], [20, -6], [22, 6]], '#728279', '#4c5b54', '#2a3531');
  paintStone([[-15, -5], [-14, -33], [14, -33], [15, -5]], '#78887f', '#52625a', '#2e3a36');
  // 龛洞暗凹与朱砂旧药封
  ctx.fillStyle = '#18231f';
  ctx.beginPath();
  ctx.moveTo(-7 + ax, -7 + ay); ctx.lineTo(-7 + ax, -23 + ay);
  ctx.quadraticCurveTo(ax, -30 + ay, 7 + ax, -23 + ay); ctx.lineTo(7 + ax, -7 + ay);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(206, 62, 48, 0.82)';
  ctx.fillRect(ax - 1.8, ay - 24, 3.6, 11.5);
  paintStone([[-25, -30], [-10, -43], [1, -46], [13, -41], [23, -32], [18, -29], [-22, -29]], '#6e7e75', '#46544d', '#242e2a');

  // 檐顶厚苔与两片飘落朱红木棉瓣 + 底部碎苔草
  paintWetWashBlob(ctx, ax - 4, ay - 39, 15, 5.5, '54, 130, 78', 0.72, rng);
  ctx.fillStyle = 'rgba(226, 60, 48, 0.84)';
  ctx.beginPath(); ctx.ellipse(ax + 9, ay - 35, 3.8, 1.8, 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(ax - 12, ay + 2, 3.5, 1.7, -0.3, 0, Math.PI * 2); ctx.fill();
  for (let k = 0; k < 8; k++) {
    paintFoliageDab(ctx, ax + (rng() - 0.5) * 44, ay + 5 + (rng() - 0.5) * 4, 5 + rng() * 4, 2.0, (rng() - 0.5) * 0.7, '46, 108, 66', 0.58, rng);
  }
  return { canvas, w: W, h: H, ax, ay };
}


/**
 * W. 离线精绘「幽菌毒瘴渊 · 马蹄形 Smooth-Min 深渊毒瘴水壕」（1460×920 半分辨率距离场烘焙！）
 * 100% 同源读取 surfaceTruth.js evalAbyssMoatWaterSD：
 * - 深墨石青至幽蓝冷韵水深过渡 + 柔焦水底冷辉菌丝涟漪 + 湿润深苔卵石岸带！
 */
function bakeAbyssMoatWaterSprite() {
  if (typeof document === 'undefined') return null;
  const W = 1460;
  const H = 920;
  const wx0 = 43120;
  const wy0 = 28960;
  const ax = 43800 - wx0; // 680
  const ay = 29400 - wy0; // 440
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(9817);

  const sw = W >> 1;
  const sh = H >> 1;
  const scratch = document.createElement('canvas');
  scratch.width = sw;
  scratch.height = sh;
  const sctx = scratch.getContext('2d');
  const img = sctx.createImageData(sw, sh);
  const data = img.data;

  for (let py = 0; py < sh; py++) {
    const wy = wy0 + py * 2 + 1;
    const rowOff = py * sw;
    for (let px = 0; px < sw; px++) {
      const wx = wx0 + px * 2 + 1;
      const rawSd = evalAbyssMoatWaterSD(wx, wy);
      if (rawSd > 62) continue;

      const n1 = fbmWater2(wx * 0.0086 + 5.7, wy * 0.0086 - 4.3) - 0.5;
      const n2 = fbmWater2(wx * 0.028 - 6.1, wy * 0.028 + 3.8) - 0.5;
      const sdOrg = rawSd + n1 * 16.5 + n2 * 5.0;
      if (sdOrg > 40) continue;

      // 1) 幽暗湿润深青苔岸带
      const bankWet = smooth01(40, -2, sdOrg);
      const mossK = clamp01(0.5 + n1 * 1.45);
      let r = 18 + (42 - 18) * mossK;
      let g = 56 + (86 - 56) * mossK;
      let b = 58 + (82 - 58) * mossK;
      let a = bankWet * 0.40;

      // 2) 深渊毒瘴水壕：浅滩清幽青碧 -> 深泓沉郁玄靛 -> 微弱水底幽蓝菌辉
      const waterCover = smooth01(6.0, -4.8, sdOrg);
      if (waterCover > 0.002) {
        const depth = clamp01((-sdOrg + 4) / 98 + n2 * 0.05);
        const bioVeil = smooth01(0.56, 0.88, fbmWater2(wx * 0.022 + 2.4, wy * 0.024 - 6.5));
        const pebble = smooth01(0.66, 0.88, valueNoise2W(wx * 0.098, wy * 0.098));

        let wr, wg, wb;
        if (depth < 0.30) {
          const t = depth / 0.30;
          wr = 76 + (32 - 76) * t;
          wg = 148 + (120 - 148) * t;
          wb = 148 + (130 - 148) * t;
          wr += pebble * 11 * (1 - t);
          wg += pebble * 10 * (1 - t);
          wb += pebble * 9 * (1 - t);
        } else if (depth < 0.68) {
          const t = (depth - 0.30) / 0.38;
          wr = 32 + (14 - 32) * t;
          wg = 120 + (74 - 120) * t;
          wb = 130 + (94 - 130) * t;
        } else {
          const t = (depth - 0.68) / 0.32;
          wr = 14 + (9 - 14) * t;
          wg = 74 + (48 - 74) * t;
          wb = 94 + (68 - 94) * t;
        }
        const bAmt = bioVeil * (0.14 + 0.16 * (1 - Math.abs(depth - 0.48) * 1.6));
        wr = Math.min(220, wr + bAmt * 52);
        wg = Math.min(248, wg + bAmt * 104);
        wb = Math.min(255, wb + bAmt * 126);

        const wa = clamp01(waterCover * (0.76 + depth * 0.22));
        const outA = wa + a * (1 - wa);
        if (outA > 0.001) {
          r = (wr * wa + r * a * (1 - wa)) / outA;
          g = (wg * wa + g * a * (1 - wa)) / outA;
          b = (wb * wa + b * a * (1 - wa)) / outA;
          a = outA;
        }
      }

      const idx = (rowOff + px) * 4;
      data[idx] = r | 0;
      data[idx + 1] = g | 0;
      data[idx + 2] = b | 0;
      data[idx + 3] = Math.round(clamp01(a) * 255);
    }
  }

  sctx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(scratch, 0, 0, W, H);

  for (let p = 0; p < 26; p++) {
    const px = 110 + rng() * (W - 220);
    const py = 90 + rng() * (H - 180);
    const sd = evalAbyssMoatWaterSD(wx0 + px, wy0 + py);
    if (sd > -2 || sd < -28) continue;
    ctx.fillStyle = 'rgba(46, 86, 84, 0.30)';
    ctx.beginPath(); ctx.ellipse(px, py, 4.4 + rng() * 5.6, 2.2 + rng() * 3.0, rng() * 3, 0, Math.PI * 2); ctx.fill();
  }
  return { canvas, w: W, h: H, ax, ay };
}

/**
 * X. 离线精绘「幽菌毒瘴渊 · 宋元解索皴古裂朽木桩」（2 种变体）
 * 彻底消除“居中大黑洞+左右对称荧光蓝胡须”的诡异外星人脸感：
 * 改为不对称枯裂树桩 + 偏置低位幽暗树根缝 + 单侧 2–3 片低饱和青灰玉质小木耳 + 厚实苍苔盘根！
 */
function bakeHollowSnagSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 156;
  const H = 166;
  const ax = 78;
  const ay = 138;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(8329 + variant * 199);
  const dir = variant === 1 ? -1 : 1;

  // 1) 柔和融地暗影
  paintWetWashBlob(ctx, ax + dir * 3, ay + 6, 48, 15, '10, 24, 22', 0.38, rng);

  // 2) 不对称苍裂朽木主干（自然折断斜茬，告别居中对称圆筒！）
  paintGnarledBarkSpine(ctx, [
    [ax - dir * 4,  ay + 6,  50],
    [ax - dir * 1,  ay - 24, 39],
    [ax + dir * 7,  ay - 58, 31],
    [ax + dir * 13, ay - 84, 17],
  ], rng, {
    litRgb: '104, 94, 82', midRgb: '56, 49, 43', darkRgb: '22, 19, 17',
    bounceRgb: '38, 78, 74', fissureCount: 16, knotCount: 2, mossCount: 10, gnarlAmp: 0.17,
  });

  // 枯裂断杈与微翘残枝（一大一小，非对称自然折痕）
  const twigOpts = { inkRgb: '32, 27, 23', warmRgb: '96, 86, 74', bristles: 4, alpha: 0.88 };
  strokeDryBrushBranch(ctx, ax + dir * 2, ay - 56, ax - dir * 18, ay - 78, ax - dir * 26, ay - 96, 10.5, 2.2, rng, twigOpts);
  strokeDryBrushBranch(ctx, ax + dir * 10, ay - 46, ax + dir * 28, ay - 62, ax + dir * 38, ay - 68, 7.5, 1.8, rng, twigOpts);

  // 贴地盘根与深青苔草
  paintGroundedRainforestRootBase(ctx, ax, ay + 4, 28, rng, { inkRgb: '24, 20, 18', warmRgb: '92, 82, 70', moss: true });

  // 3) 偏置在树根低侧的窄长幽暗树缝（绝非居中大圆眼！）
  ctx.save();
  ctx.fillStyle = '#121817';
  ctx.beginPath();
  ctx.moveTo(ax - dir * 10, ay + 2);
  ctx.quadraticCurveTo(ax - dir * 13, ay - 16, ax - dir * 5, ay - 26);
  ctx.quadraticCurveTo(ax - dir * 1, ay - 14, ax - dir * 3, ay + 3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 4) 断口顶部与一侧肩部的翡翠苍苔毯
  paintWetWashBlob(ctx, ax - dir * 8, ay - 68, 16, 7, '42, 102, 66', 0.66, rng);
  for (let m = 0; m < 10; m++) {
    paintFoliageDab(ctx, ax + (rng() - 0.5) * 44, ay - 52 + (rng() - 0.5) * 32, 5.5 + rng() * 4.5, 2.2, (rng() - 0.5) * 1.1,
      m % 2 === 0 ? '38, 94, 62' : '68, 128, 82', 0.58, rng);
  }

  // 5) 仅在单侧树肩自然丛生 3 片大小错落、低饱和淡青灰玉质小木耳（彻底告别高饱和荧光蓝猫须！）
  const shelves = variant === 0
    ? [[17, -42, 10.5, 4.4], [21, -33, 7.8, 3.4], [14, -26, 6.2, 2.8]]
    : [[-18, -46, 10.2, 4.2], [-22, -37, 7.5, 3.3], [-14, -30, 6.0, 2.7]];
  for (let i = 0; i < shelves.length; i++) {
    const [ox, oy, rx, ry] = shelves[i];
    const sx = ax + ox;
    const sy = ay + oy;
    const fg = ctx.createRadialGradient(sx - rx * 0.2, sy - ry * 0.25, 1, sx, sy, rx * 1.1);
    fg.addColorStop(0, '#c6ded6');
    fg.addColorStop(0.55, '#72a69c');
    fg.addColorStop(1, '#315452');
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.ellipse(sx, sy, rx, ry, ox > 0 ? 0.16 : -0.16, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(20, 38, 38, 0.40)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }
  return { canvas, w: W, h: H, ax, ay };
}

/**
 * Y. 离线精绘「幽菌毒瘴渊 · 宋元没骨幽谷笼草丛」（2 种变体）
 * 彻底告别“直挺挺竖在草地上的 3 根鲜红蜡烛”：
 * 改为贴地舒展的深翠暗碧宽叶莲座 + 隐藏于叶隙间微垂倾倒的 2–3 枚暗绛褐/橄榄青小捕虫囊！
 */
function bakePitcherPlantSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 140;
  const H = 104;
  const ax = 70;
  const ay = 78;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(8597 + variant * 173);

  // 1) 柔和贴地暗影
  paintWetWashBlob(ctx, ax + 2, ay + 4, 42, 12, '10, 26, 20', 0.34, rng);

  // 2) 贴地舒展的深碧长叶莲座（10 片大小错落的没骨宽披针叶，饱满托起整个株丛！）
  const leaves = variant === 0
    ? [
        [-28, -4, -2.75, 28, 6.2, '24, 72, 48'], [-18, -14, -2.25, 32, 6.8, '34, 92, 60'],
        [ -4, -18, -1.72, 30, 6.5, '42, 108, 68'], [ 12, -16, -1.20, 32, 6.6, '30, 86, 56'],
        [ 26, -6, -0.52, 29, 6.0, '24, 74, 50'], [-32,  4, -2.95, 24, 5.2, '18, 58, 40'],
        [ 30,  3, -0.18, 25, 5.4, '20, 64, 44'], [ -8, -8, -1.95, 22, 5.5, '56, 124, 78'],
        [ 10, -8, -1.05, 22, 5.5, '52, 118, 74'],
      ]
    : [
        [-26, -6, -2.65, 29, 6.4, '26, 76, 50'], [-14, -16, -2.10, 33, 6.8, '38, 98, 64'],
        [  2, -18, -1.52, 30, 6.4, '46, 112, 70'], [ 18, -14, -0.95, 31, 6.5, '32, 88, 58'],
        [ 28, -3, -0.35, 26, 5.8, '22, 68, 46'], [-30,  3, -2.92, 23, 5.0, '18, 56, 38'],
        [ 24,  5, -0.12, 22, 5.0, '20, 62, 42'], [  4, -8, -1.35, 21, 5.2, '58, 126, 80'],
      ];
  for (let i = 0; i < leaves.length; i++) {
    const [ox, oy, ang, len, wid, rgb] = leaves[i];
    paintFoliageDab(ctx, ax + ox * 0.45, ay + oy * 0.45, len, wid, ang, rgb, 0.82, rng);
  }

  // 3) 2–3 枚低伏微斜、自拱弯叶尖自然垂挂的暗橄榄/沉绛褐捕虫小囊（低饱和雅致，完全融入水墨林地！）
  const traps = variant === 0
    ? [{ ox: -22, oy: -12, sz: 0.90, tilt: -0.38 }, { ox: 18, oy: -15, sz: 1.02, tilt: 0.34 }, { ox: -2, oy: -22, sz: 0.84, tilt: -0.14 }]
    : [{ ox: -18, oy: -16, sz: 0.98, tilt: -0.32 }, { ox: 22, oy: -10, sz: 0.88, tilt: 0.40 }];

  for (let i = 0; i < traps.length; i++) {
    const tp = traps[i];
    // 细弯下垂叶卷须
    ctx.strokeStyle = 'rgba(38, 86, 56, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(ax + tp.ox * 0.35, ay - 6);
    ctx.quadraticCurveTo(ax + tp.ox * 0.85, ay + tp.oy - 14, ax + tp.ox, ay + tp.oy - 7);
    ctx.stroke();

    ctx.save();
    ctx.translate(ax + tp.ox, ay + tp.oy);
    ctx.rotate(tp.tilt);
    ctx.scale(tp.sz, tp.sz);

    // 沉稳古雅的橄榄绿 -> 暗绛褐没骨壶身（绝无荧光红蜡烛感！）
    const pg = ctx.createLinearGradient(-4, -9, 5, 11);
    pg.addColorStop(0, '#784644');
    pg.addColorStop(0.45, '#585c40');
    pg.addColorStop(1, '#2c5c42');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.moveTo(-4.8, -7);
    ctx.quadraticCurveTo(-8.4, 3, -3.8, 10.5);
    ctx.quadraticCurveTo(0, 12.6, 3.8, 10.5);
    ctx.quadraticCurveTo(8.4, 3, 4.8, -7);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(18, 30, 22, 0.36)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // 暗赭壶唇与微翘小盖
    ctx.fillStyle = '#8e524a';
    ctx.beginPath(); ctx.ellipse(0, -7, 5.2, 2.0, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5c3c36';
    ctx.beginPath(); ctx.ellipse(2.0, -10.5, 4.2, 1.8, -0.35, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  return { canvas, w: W, h: H, ax, ay };
}

/**
 * Z. 离线精绘「宋元没骨剧毒孢囊菌包」（2 种变体）
 * 彻底替代旧版“亮面绿玻璃弹珠/塑料气球”：
 * 改为扎根腐苔的皱褶马勃孢囊丛（暗绛紫根托 + 没骨青灰皱纹孢囊 + 干笔脉纹 + 极淡幽绿微雾），既有战术可辨识度又 100% 融入宋元水墨！
 */
function bakeSporePodSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 112;
  const H = 104;
  const ax = 56;
  const ay = 78;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(8941 + variant * 181);
  const dir = variant === 1 ? -1 : 1;

  // 1) 贴地湿苔影与盘结枯根菌丝托座
  paintWetWashBlob(ctx, ax + 1, ay + 5, 32, 11, '12, 26, 22', 0.38, rng);
  paintWetWashBlob(ctx, ax, ay + 2, 22, 8, '42, 68, 52', 0.44, rng);
  // 细碎盘根须丝锚定地表
  ctx.strokeStyle = 'rgba(36, 48, 38, 0.65)';
  ctx.lineWidth = 1.25;
  ctx.lineCap = 'round';
  for (let r = 0; r < 6; r++) {
    const a = (r / 6) * Math.PI * 2 + 0.3;
    ctx.beginPath();
    ctx.moveTo(ax + Math.cos(a) * 10, ay + Math.sin(a) * 4);
    ctx.quadraticCurveTo(ax + Math.cos(a) * 19, ay + Math.sin(a) * 7 + 2, ax + Math.cos(a) * 26, ay + Math.sin(a) * 9 + 3);
    ctx.stroke();
  }

  // 辅助绘制没骨皱褶有机孢囊（非圆球气球！）
  const paintOrganicPuffball = (cx, cy, rx, ry, tilt) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);
    const tracePod = () => {
      ctx.beginPath();
      ctx.moveTo(-rx * 0.62, ry * 0.82);
      ctx.bezierCurveTo(-rx * 1.12, ry * 0.22, -rx * 0.96, -ry * 0.82, -rx * 0.12, -ry * 1.02);
      ctx.bezierCurveTo(rx * 0.32, -ry * 1.06, rx * 1.08, -ry * 0.72, rx * 1.02, ry * 0.25);
      ctx.bezierCurveTo(rx * 0.92, ry * 0.68, rx * 0.45, ry * 0.90, -rx * 0.62, ry * 0.82);
      ctx.closePath();
    };
    tracePod();
    ctx.save();
    ctx.clip();
    // 哑光古雅没骨渐变：顶部淡青灰玉 -> 中部苔翠 -> 底部沉紫褐
    const g = ctx.createRadialGradient(-rx * 0.22, -ry * 0.35, 2, 0, 0, Math.max(rx, ry) * 1.28);
    g.addColorStop(0, '#9ac2a2');
    g.addColorStop(0.42, '#4a7a62');
    g.addColorStop(0.76, '#3e3848');
    g.addColorStop(1, '#201e26');
    ctx.fillStyle = g;
    ctx.fillRect(-rx * 1.3, -ry * 1.3, rx * 2.6, ry * 2.6);
    // 干笔有机皱褶筋脉（彻底打破塑料气球平滑感！）
    ctx.strokeStyle = 'rgba(22, 34, 28, 0.34)';
    ctx.lineWidth = 1.05;
    for (let v = -2; v <= 2; v++) {
      ctx.beginPath();
      ctx.moveTo(v * rx * 0.14, -ry * 0.95);
      ctx.quadraticCurveTo(v * rx * 0.46, -ry * 0.1, v * rx * 0.28, ry * 0.82);
      ctx.stroke();
    }
    // 顶部细微淡青孢孔斑点（柔和哑光，非塑料反光点！）
    for (let d = 0; d < 6; d++) {
      ctx.fillStyle = 'rgba(182, 224, 186, 0.46)';
      ctx.beginPath();
      ctx.ellipse((rng() - 0.5) * rx * 1.0, -ry * 0.25 + (rng() - 0.5) * ry * 0.7, 2.0 + rng() * 1.4, 1.3 + rng() * 0.9, rng(), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // 极轻手绘干笔淡墨缘
    ctx.strokeStyle = 'rgba(20, 28, 24, 0.48)';
    ctx.lineWidth = 1.0;
    tracePod();
    ctx.stroke();
    ctx.restore();
  };

  // 2) 极淡幽绿孢雾底晕（保留清晰战术可识别度，但不刺眼）
  paintWetWashBlob(ctx, ax, ay - 16, 28, 22, '88, 194, 134', 0.16, rng);

  // 3) 一主两副错落孢囊丛（侧副小囊 + 主皱褶囊 + 前侧幼苞）
  paintOrganicPuffball(ax - dir * 13, ay - 9, 9.5, 11.5, -dir * 0.28);
  paintOrganicPuffball(ax + dir * 2,  ay - 17, 15.5, 18.5, dir * 0.08);
  paintOrganicPuffball(ax + dir * 14, ay - 7,  7.5, 8.8,  dir * 0.32);

  // 4) 压住底缘的几笔碎苔草
  for (let k = 0; k < 7; k++) {
    paintFoliageDab(ctx, ax + (rng() - 0.5) * 40, ay + 4 + (rng() - 0.5) * 4, 5 + rng() * 4, 1.9, (rng() - 0.5) * 0.8, '42, 96, 60', 0.60, rng);
  }
  return { canvas, w: W, h: H, ax, ay };
}


// =========================================================================
// Phase E2-R0 / E2-R1 · 苍茫大草原「牧野长风驿」7 类离线宋元水墨图元烘焙器
// 彻底零沙漠模板复用：青黄草原暖风色温 × 披麻解索皴老榆 × 风蚀夯土残构 × 破损篷车 × 高草潜行海
// =========================================================================

/** G1. 离线精绘「草原苍劲老榆树」（3 变体：自然直立微虬古干 + 饱满分层宋元青黄榆冠，彻底告别全员向右歪斜！） */
function bakeSteppeElmSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 320;
  const H = 300;
  const ax = 160;
  const ay = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(9109 + variant * 223);

  // 1) 柔和居中略偏的草地树荫
  paintWetWashBlob(ctx, ax + 6, ay + 6, 86, 22, '24, 34, 18', 0.32, rng);

  // 2) 自然稳健的微 S 弯直立古榆干（仅 ±6~10px 自然树姿，绝不 25° 集体右倾！）
  const swayMid = variant === 0 ? -7 : (variant === 1 ? 8 : -3);
  const swayTop = variant === 0 ? 5 : (variant === 1 ? -6 : 7);
  paintGnarledBarkSpine(ctx, [
    [ax,           ay + 6,   34],
    [ax + swayMid, ay - 46,  25],
    [ax + swayTop * 0.6, ay - 98,  19],
    [ax + swayTop, ay - 142, 12],
  ], rng, {
    litRgb: '124, 106, 82', midRgb: '70, 56, 42', darkRgb: '26, 20, 15',
    bounceRgb: '82, 98, 54', fissureCount: 16, knotCount: 2, mossCount: 5, gnarlAmp: 0.14,
  });

  // 均衡向左右舒展的沧桑大枝杈（左低右高/右低左高错落有致，国画鹿角/蟹爪枝势）
  const brOpts = { inkRgb: '34, 26, 18', warmRgb: '114, 96, 72', bristles: 4, alpha: 0.88 };
  const s = variant === 1 ? -1 : 1;
  strokeDryBrushBranch(ctx, ax + swayTop * 0.5, ay - 92,  ax - s * 44, ay - 122, ax - s * 86, ay - 134, 11.0, 2.2, rng, brOpts);
  strokeDryBrushBranch(ctx, ax + swayTop * 0.6, ay - 104, ax + s * 48, ay - 132, ax + s * 92, ay - 140, 10.5, 2.0, rng, brOpts);
  strokeDryBrushBranch(ctx, ax + swayTop * 0.8, ay - 128, ax - s * 22, ay - 168, ax - s * 52, ay - 190, 9.0, 1.8, rng, brOpts);
  strokeDryBrushBranch(ctx, ax + swayTop * 0.9, ay - 132, ax + s * 24, ay - 174, ax + s * 56, ay - 194, 8.5, 1.7, rng, brOpts);
  strokeDryBrushBranch(ctx, ax + swayTop,       ay - 140, ax + s * 4,  ay - 186, ax - s * 8,  ay - 210, 7.5, 1.5, rng, brOpts);

  // 贴地抓土老根与碎草
  paintGroundedRainforestRootBase(ctx, ax, ay + 4, 26, rng, { inkRgb: '28, 22, 16', warmRgb: '108, 92, 68', moss: false });

  // 3) 饱满丰润的分层宋元老榆树冠（深墨底荫 -> 苍翠中层 -> 暖阳青金受光冠顶，320 笔没骨点叶！）
  const crowns = [
    [ax - s * 74, ay - 144, 58, 32],
    [ax + s * 76, ay - 150, 60, 34],
    [ax - s * 30, ay - 186, 66, 36],
    [ax + s * 34, ay - 190, 62, 34],
    [ax,          ay - 208, 56, 30],
    [ax + s * 6,  ay - 158, 72, 36],
  ];
  // 深影衬底湿染层（赋予饱满树冠体量，告别稀薄露骨！）
  for (const [cx, cy, rx, ry] of crowns) {
    paintWetWashBlob(ctx, cx, cy + 8, rx * 0.96, ry * 0.90, '38, 60, 32', 0.62, rng);
    paintWetWashBlob(ctx, cx, cy, rx * 0.88, ry * 0.82, '68, 96, 46', 0.56, rng);
  }
  // 暗部叶簇 -> 中间苍绿 -> 顶层受光青黄暖金点叶
  const layers = [
    { count: 105, yOff:  8, cols: ['32, 54, 28', '44, 70, 36'], alpha: 0.84 },
    { count: 130, yOff:  0, cols: ['66, 96, 46', '88, 114, 52', '52, 82, 40'], alpha: 0.82 },
    { count: 95,  yOff: -9, cols: ['126, 140, 64', '156, 154, 74', '104, 128, 58'], alpha: 0.80 },
  ];
  for (const lyr of layers) {
    for (let k = 0; k < lyr.count; k++) {
      const cr = crowns[Math.floor(rng() * crowns.length)];
      const a = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng());
      const lx = cr[0] + Math.cos(a) * cr[2] * rad * 0.98;
      const ly = cr[1] + Math.sin(a) * cr[3] * rad * 0.96 + lyr.yOff;
      const col = lyr.cols[Math.floor(rng() * lyr.cols.length)];
      paintFoliageDab(ctx, lx, ly, 7.5 + rng() * 6.5, 3.2 + rng() * 2.0, (rng() - 0.5) * 1.4, col, lyr.alpha, rng);
    }
  }
  return { canvas, w: W, h: H, ax, ay };
}

/** G2. 离线精绘「长风驿 · 宋元界画斜 3/4 废弃驿馆残屋」（2 变体：受光正面 + 暗面斜侧山墙 + 残塌院垣 + 破檐露椽，彻底告别玩具小木屋！） */
function bakeSteppeRelayRuinSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 280;
  const H = 216;
  const ax = 134;
  const ay = 174;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(9257 + variant * 193);

  const frontW = variant === 1 ? 56 : 64; // 正面受光墙半宽（偏向左前）
  const wallH  = variant === 1 ? 52 : 58;
  const sideDx = variant === 1 ? 42 : 46; // 右侧 3/4 纵深山墙投影偏移
  const sideDy = -16;

  // 1) 偏东南拉长的斜 3/4 建筑暗影（贴合屋体足迹）
  paintWetWashBlob(ctx, ax + 24, ay + 7, 102, 24, '24, 22, 15', 0.38, rng);
  paintWetWashBlob(ctx, ax - 32, ay + 8, 56, 16, '28, 24, 16', 0.28, rng);

  // 2) 左侧断塌的半高院墙残翼（打破对称盒子轮廓！）
  ctx.save();
  const stubG = ctx.createLinearGradient(ax - frontW - 38, ay - 26, ax - frontW + 4, ay + 4);
  stubG.addColorStop(0, '#c8b086');
  stubG.addColorStop(0.6, '#9c825a');
  stubG.addColorStop(1, '#68543a');
  ctx.fillStyle = stubG;
  ctx.beginPath();
  ctx.moveTo(ax - frontW - 38, ay + 3);
  ctx.lineTo(ax - frontW - 32, ay - 18);
  ctx.lineTo(ax - frontW - 16, ay - 28);
  ctx.lineTo(ax - frontW + 2,  ay - 26);
  ctx.lineTo(ax - frontW + 2,  ay + 4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(34, 26, 18, 0.56)';
  ctx.lineWidth = 1.15;
  ctx.stroke();
  // 院墙顶面受光棱
  ctx.fillStyle = '#dec99e';
  ctx.beginPath();
  ctx.moveTo(ax - frontW - 32, ay - 18);
  ctx.lineTo(ax - frontW - 26, ay - 22);
  ctx.lineTo(ax - frontW - 11, ay - 32);
  ctx.lineTo(ax - frontW + 4,  ay - 30);
  ctx.lineTo(ax - frontW + 2,  ay - 26);
  ctx.lineTo(ax - frontW - 16, ay - 28);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 3) 主建筑正立面（受光暖赭夯土抹灰墙，左 -frontW .. 右 +frontW*0.72）
  const fxL = ax - frontW;
  const fxR = ax + Math.round(frontW * 0.72);
  const fg = ctx.createLinearGradient(fxL, ay - wallH, fxR, ay + 4);
  fg.addColorStop(0, '#d2bc92');
  fg.addColorStop(0.55, '#a88f66');
  fg.addColorStop(1, '#766144');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(fxL, ay + 4);
  ctx.lineTo(fxL + 2, ay - wallH);
  ctx.lineTo(fxR, ay - wallH - 2);
  ctx.lineTo(fxR + 2, ay + 5);
  ctx.closePath();
  ctx.fill();

  // 4) 右侧 3/4 透视暗面山墙（明确立体体块感！）
  const sxR = fxR + sideDx;
  const syBase = ay + 5 + sideDy;
  const syTop = ay - wallH - 2 + sideDy;
  const sg = ctx.createLinearGradient(fxR, syTop - 22, sxR, syBase);
  sg.addColorStop(0, '#786346');
  sg.addColorStop(0.60, '#5a4934');
  sg.addColorStop(1, '#3b2f21');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.moveTo(fxR + 2, ay + 5);
  ctx.lineTo(fxR, ay - wallH - 2);
  ctx.lineTo(fxR + sideDx * 0.52, syTop - 28); // 山墙脊顶三角
  ctx.lineTo(sxR, syTop + 6);
  ctx.lineTo(sxR - 2, syBase);
  ctx.closePath();
  ctx.fill();

  // 正墙 + 侧墙石砌勒脚与风蚀剥落层理
  ctx.fillStyle = 'rgba(66, 56, 42, 0.42)';
  ctx.fillRect(fxL + 1, ay - 8, fxR - fxL, 12);
  ctx.strokeStyle = 'rgba(38, 28, 18, 0.34)';
  ctx.lineWidth = 1.05;
  for (let r = 0; r < 6; r++) {
    const ry = ay - 10 - r * 7.8;
    ctx.beginPath();
    ctx.moveTo(fxL + 4, ry);
    ctx.quadraticCurveTo((fxL + fxR) * 0.5, ry + (rng() - 0.5) * 3.5, fxR - 4, ry - 0.8);
    ctx.stroke();
  }
  // 墙面泥皮剥落露出几块深褐残砖/土坯
  for (let k = 0; k < 5; k++) {
    const bx = fxL + 10 + rng() * (fxR - fxL - 22);
    const by = ay - 14 - rng() * (wallH - 22);
    ctx.fillStyle = k % 2 === 0 ? 'rgba(84, 62, 42, 0.45)' : 'rgba(56, 42, 28, 0.42)';
    ctx.fillRect(bx, by, 9 + rng() * 8, 4.2);
  }
  // 垂直风蚀墙缝 + 界画墨线转角
  ctx.strokeStyle = 'rgba(26, 20, 14, 0.62)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(fxL, ay + 4); ctx.lineTo(fxL + 2, ay - wallH);
  ctx.moveTo(fxR + 2, ay + 5); ctx.lineTo(fxR, ay - wallH - 2);
  ctx.moveTo(sxR - 2, syBase); ctx.lineTo(sxR, syTop + 6);
  ctx.stroke();

  // 5) 偏置老木驿门（非居中！带倾歪半掩旧木门扇 + 横梁）与破窗洞
  const doorX = variant === 1 ? (fxL + 24) : (fxL + 30);
  ctx.fillStyle = '#1e1813';
  ctx.beginPath();
  ctx.moveTo(doorX, ay + 4);
  ctx.lineTo(doorX, ay - 35);
  ctx.lineTo(doorX + 28, ay - 36);
  ctx.lineTo(doorX + 28, ay + 4);
  ctx.closePath();
  ctx.fill();
  // 半掩倾斜旧木门板
  ctx.fillStyle = '#5a432c';
  ctx.strokeStyle = '#241a10';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(doorX + 1, ay + 3);
  ctx.lineTo(doorX + 2, ay - 33);
  ctx.lineTo(doorX + 13, ay - 31);
  ctx.lineTo(doorX + 11, ay + 3);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  // 粗旧木门框与沉重门楣
  ctx.strokeStyle = '#483422';
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.moveTo(doorX - 1, ay + 4); ctx.lineTo(doorX - 1, ay - 36);
  ctx.lineTo(doorX + 29, ay - 37); ctx.lineTo(doorX + 29, ay + 4);
  ctx.stroke();
  ctx.fillStyle = '#3c2b1c';
  ctx.fillRect(doorX - 6, ay - 41, 40, 5.5);

  // 门侧残破窄木窗格（或暗面侧墙窄通风窗）
  const winX = variant === 1 ? (fxR - 26) : (fxR - 30);
  ctx.fillStyle = '#241c16';
  ctx.fillRect(winX, ay - 34, 16, 15);
  ctx.strokeStyle = '#4e3a26';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(winX, ay - 34, 16, 15);
  ctx.beginPath(); ctx.moveTo(winX + 8, ay - 34); ctx.lineTo(winX + 8, ay - 19); ctx.stroke();

  // 暗面山墙老木立柱与窄窗洞
  ctx.fillStyle = '#1b1510';
  ctx.fillRect(fxR + 14, syTop + 20, 12, 16);
  ctx.strokeStyle = '#38291b';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(fxR + 14, syTop + 20, 12, 16);

  // 6) 宋元青灰瓦顶（斜 3/4 悬山曲檐 + 左侧微翘古角 + 右侧塌缺露黑木椽架！）
  const eaveY = ay - wallH + 4;
  const ridgeY = ay - wallH - 38;
  const ridgeLx = fxL + 16;
  const ridgeRx = fxR + sideDx * 0.52;

  // 屋檐下深影
  ctx.fillStyle = 'rgba(20, 18, 14, 0.42)';
  ctx.beginPath();
  ctx.moveTo(fxL - 10, eaveY + 1);
  ctx.lineTo(fxR + 6, eaveY - 1);
  ctx.lineTo(fxR + 2, eaveY + 8);
  ctx.lineTo(fxL - 4, eaveY + 7);
  ctx.closePath();
  ctx.fill();

  // 先画塌缺洞内露出的苍黑木椽与檩条
  ctx.strokeStyle = '#4a3624';
  ctx.lineWidth = 2.8;
  for (let k = 0; k < 4; k++) {
    const rx0 = fxR - 30 + k * 9;
    ctx.beginPath();
    ctx.moveTo(rx0 + 10, ridgeY + 5);
    ctx.lineTo(rx0 - 6, eaveY - 2);
    ctx.stroke();
  }
  ctx.strokeStyle = '#342518';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(fxR - 32, ridgeY + 18); ctx.lineTo(fxR + 16, ridgeY + 16);
  ctx.stroke();

  // 主前坡青灰瓦面（右侧斜缺露出屋椽，告别对称梯形！）
  const rg = ctx.createLinearGradient(fxL - 12, ridgeY, fxR + 10, eaveY + 6);
  rg.addColorStop(0, '#62696c');
  rg.addColorStop(0.48, '#41474b');
  rg.addColorStop(1, '#262b2e');
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.moveTo(fxL - 16, eaveY + 2);
  ctx.quadraticCurveTo(fxL - 2, (eaveY + ridgeY) * 0.52, ridgeLx, ridgeY);
  ctx.lineTo(ridgeRx - 18, ridgeY - 1);
  ctx.lineTo(fxR - 22, ridgeY + 14); // 塌缺参差边缘
  ctx.lineTo(fxR - 6,  ridgeY + 20);
  ctx.lineTo(fxR - 14, eaveY - 6);
  ctx.lineTo(fxR + 10, eaveY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(18, 20, 22, 0.72)';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // 瓦垄干笔细纹 + 屋脊灰瓦脊砖
  ctx.strokeStyle = 'rgba(188, 192, 186, 0.25)';
  ctx.lineWidth = 1.05;
  for (let tx = ridgeLx + 4; tx < fxR - 16; tx += 9.5) {
    ctx.beginPath();
    ctx.moveTo(tx, ridgeY + 2);
    ctx.quadraticCurveTo(tx - 6, (ridgeY + eaveY) * 0.54, tx - 14, eaveY);
    ctx.stroke();
  }
  ctx.strokeStyle = '#2d3236';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(ridgeLx - 3, ridgeY);
  ctx.lineTo(ridgeRx - 16, ridgeY - 1);
  ctx.stroke();

  // 暗面右侧挑檐边瓦
  ctx.strokeStyle = '#32383c';
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(ridgeRx, syTop - 28);
  ctx.quadraticCurveTo(sxR - 8, syTop - 10, sxR + 8, syTop + 8);
  ctx.stroke();

  // 7) 墙脚碎石土块 + 几簇贴墙牧草（让建筑真正长在草原地上！）
  for (let k = 0; k < 5; k++) {
    ctx.fillStyle = k % 2 === 0 ? '#786852' : '#5e503e';
    ctx.beginPath();
    ctx.ellipse(fxL - 22 + rng() * (sxR - fxL + 26), ay + 5 + (rng() - 0.5) * 6, 4.5 + rng() * 5, 2.4 + rng() * 2.2, rng(), 0, Math.PI * 2);
    ctx.fill();
  }
  for (let k = 0; k < 16; k++) {
    paintFoliageDab(ctx, ax + (rng() - 0.5) * 168, ay + 5 + (rng() - 0.5) * 6, 6 + rng() * 5.5, 2.2, (rng() - 0.5) * 1.1,
      k % 2 === 0 ? '86, 108, 52' : '136, 134, 72', 0.72, rng);
  }
  return { canvas, w: W, h: H, ax, ay };
}

/** G3. 离线精绘「风蚀夯土残垒矮墙」（2 变体：清晰 2.5D 三面体块——受光顶棱 + 夯土层理正面 + 暗面斜侧截断面 + 墙脚碎土，彻底告别圆软土包！） */
function bakeSteppeEarthWallSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 216;
  const H = 112;
  const ax = 108;
  const ay = 82;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(9391 + variant * 179);

  // 1) 偏东南清晰接地投影
  paintWetWashBlob(ctx, ax + 12, ay + 6, 82, 16, '24, 22, 14', 0.40, rng);

  // 阶梯状风蚀残壁顶缘轮廓（棱角分明，边塞古夯土残垒骨架！）
  const crest = variant === 0
    ? [[-76, -16], [-62, -32], [-28, -36], [-18, -24], [8, -26], [18, -38], [52, -34], [62, -20]]
    : [[-72, -22], [-50, -38], [-12, -35], [2, -22], [28, -28], [46, -34], [64, -18]];
  const sideOffX = 16;
  const sideOffY = -9;

  // 2) 顶面受光厚墙顶棱（亮暖黄土，立出 2.5D 墙体厚度！）
  ctx.save();
  ctx.fillStyle = '#dec89c';
  ctx.strokeStyle = 'rgba(48, 36, 22, 0.48)';
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.moveTo(ax + crest[0][0], ay + crest[0][1]);
  for (let i = 1; i < crest.length; i++) ctx.lineTo(ax + crest[i][0], ay + crest[i][1]);
  for (let i = crest.length - 1; i >= 0; i--) ctx.lineTo(ax + crest[i][0] + sideOffX, ay + crest[i][1] + sideOffY);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();

  // 3) 右端暗面 2.5D 侧截断面
  const last = crest[crest.length - 1];
  ctx.save();
  const sideG = ctx.createLinearGradient(ax + last[0], ay + last[1], ax + last[0] + sideOffX, ay + 5);
  sideG.addColorStop(0, '#6a563b');
  sideG.addColorStop(1, '#3d3020');
  ctx.fillStyle = sideG;
  ctx.beginPath();
  ctx.moveTo(ax + last[0], ay + last[1]);
  ctx.lineTo(ax + last[0] + sideOffX, ay + last[1] + sideOffY);
  ctx.lineTo(ax + last[0] + sideOffX + 2, ay + 5 + sideOffY);
  ctx.lineTo(ax + last[0] + 4, ay + 5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(28, 22, 14, 0.62)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();

  // 4) 主正面垂直夯土立面（清晰层理 + 垂直风蚀沟槽 + 残砖凹洞！）
  const traceFront = () => {
    ctx.beginPath();
    ctx.moveTo(ax + crest[0][0] - 2, ay + 6);
    for (let i = 0; i < crest.length; i++) ctx.lineTo(ax + crest[i][0], ay + crest[i][1]);
    ctx.lineTo(ax + last[0] + 4, ay + 5);
    ctx.closePath();
  };
  ctx.save();
  traceFront();
  ctx.save();
  ctx.clip();
  const fg = ctx.createLinearGradient(ax - 76, ay - 40, ax + 68, ay + 6);
  fg.addColorStop(0, '#c6ae80');
  fg.addColorStop(0.52, '#9c8258');
  fg.addColorStop(1, '#685438');
  ctx.fillStyle = fg;
  ctx.fillRect(0, 0, W, H);

  // 水平夯筑压实层带（交错深浅横纹，极具西北夯土特征！）
  for (let y = -34; y <= 2; y += 6.5) {
    ctx.fillStyle = Math.floor(y) % 2 === 0 ? 'rgba(54, 40, 24, 0.16)' : 'rgba(232, 214, 174, 0.14)';
    ctx.fillRect(ax - 80, ay + y, 160, 2.4);
    ctx.strokeStyle = 'rgba(38, 28, 18, 0.36)';
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(ax - 78, ay + y);
    ctx.quadraticCurveTo(ax, ay + y + (rng() - 0.5) * 2.4, ax + 72, ay + y);
    ctx.stroke();
  }
  // 竖向风蚀雨淋沟裂与剥落暗洞
  for (let k = 0; k < 10; k++) {
    const cx = ax - 60 + rng() * 116;
    const cy = ay - 30 + rng() * 20;
    ctx.strokeStyle = k % 3 === 0 ? 'rgba(232, 214, 176, 0.32)' : 'rgba(28, 20, 14, 0.48)';
    ctx.lineWidth = 1.15;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + (rng() - 0.5) * 4, cy + 10 + rng() * 14); ctx.stroke();
  }
  for (let k = 0; k < 4; k++) {
    ctx.fillStyle = 'rgba(36, 26, 18, 0.38)';
    ctx.fillRect(ax - 52 + k * 32 + rng() * 8, ay - 20 + rng() * 14, 9 + rng() * 6, 4.2);
  }
  ctx.restore();
  // 硬朗墨线轮廓与受光棱高光
  ctx.strokeStyle = 'rgba(30, 22, 14, 0.64)';
  ctx.lineWidth = 1.25;
  traceFront();
  ctx.stroke();
  ctx.restore();

  // 5) 墙脚坍落土块碎石与野草
  for (let k = 0; k < 6; k++) {
    ctx.fillStyle = k % 2 === 0 ? '#8c7552' : '#64523a';
    ctx.strokeStyle = 'rgba(30, 22, 14, 0.45)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.ellipse(ax - 62 + rng() * 136, ay + 6 + (rng() - 0.5) * 5, 5 + rng() * 6, 2.8 + rng() * 2.2, rng(), 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  for (let k = 0; k < 12; k++) {
    paintFoliageDab(ctx, ax + (rng() - 0.5) * 144, ay + 6 + (rng() - 0.5) * 4, 5.5 + rng() * 5, 2.0, (rng() - 0.5) * 1.0,
      k % 2 === 0 ? '88, 108, 52' : '142, 136, 74', 0.68, rng);
  }
  return { canvas, w: W, h: H, ax, ay };
}

/** G4. 离线精绘「牧野破损篷车」（倾斜古木车厢 + 折断木辐轮 + 撕裂泛黄麻布篷顶） */
function bakeSteppeWagonSprite() {
  if (typeof document === 'undefined') return null;
  const W = 166;
  const H = 122;
  const ax = 83;
  const ay = 94;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(9491);

  paintWetWashBlob(ctx, ax + 4, ay + 5, 56, 15, '24, 24, 16', 0.36, rng);

  ctx.save();
  ctx.translate(ax, ay - 6);
  ctx.rotate(-0.08);

  // 破损泛黄麻布弧形车篷（后侧缺口露出竹木篷骨）
  const cg = ctx.createLinearGradient(-34, -46, 36, -6);
  cg.addColorStop(0, '#e2d4b0');
  cg.addColorStop(0.55, '#bca982');
  cg.addColorStop(1, '#7c6c52');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.moveTo(-40, -14);
  ctx.quadraticCurveTo(-36, -50, 2, -52);
  ctx.quadraticCurveTo(30, -50, 38, -22);
  ctx.lineTo(22, -16);
  ctx.lineTo(-40, -14);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(38, 30, 22, 0.48)';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // 裸露弧形木篷骨
  ctx.strokeStyle = '#56422e';
  ctx.lineWidth = 2.0;
  for (const bx of [-16, 8, 28]) {
    ctx.beginPath(); ctx.moveTo(bx - 4, -14); ctx.quadraticCurveTo(bx, -48, bx + 6, -44); ctx.stroke();
  }

  // 厚重旧木车厢板与前伸车辕
  const wg = ctx.createLinearGradient(-44, -16, 44, 6);
  wg.addColorStop(0, '#785e42'); wg.addColorStop(1, '#3e2f20');
  ctx.fillStyle = wg;
  ctx.beginPath(); ctx.roundRect(-44, -16, 84, 20, 2); ctx.fill();
  ctx.strokeStyle = '#241a12'; ctx.lineWidth = 1.25; ctx.stroke();
  ctx.strokeStyle = '#4c3a28'; ctx.lineWidth = 3.2;
  ctx.beginPath(); ctx.moveTo(40, -4); ctx.lineTo(66, 4); ctx.stroke();

  // 大木辐车轮（一完整 + 一半陷土）
  const drawWheel = (wx, wy, r) => {
    ctx.save();
    ctx.translate(wx, wy);
    ctx.strokeStyle = '#2d2218'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#6c543a'; ctx.lineWidth = 1.8;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); ctx.stroke();
    }
    ctx.fillStyle = '#382a1e'; ctx.beginPath(); ctx.arc(0, 0, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  };
  drawWheel(-24, 4, 15.5);
  drawWheel(22, 6, 14.0);
  ctx.restore();
  return { canvas, w: W, h: H, ax, ay };
}

/** G5. 离线精绘「长风驿拴马桩与猎猎引风布幡」 */
function bakeSteppeHitchingPostSprite() {
  if (typeof document === 'undefined') return null;
  const W = 120;
  const H = 96;
  const ax = 60;
  const ay = 78;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(9601);

  paintWetWashBlob(ctx, ax + 6, ay + 4, 42, 10, '24, 24, 16', 0.30, rng);
  // 双旧木立桩 + 横拴木梁 + 垂系麻绳圈
  const brOpts = { inkRgb: '34, 26, 18', warmRgb: '114, 94, 68', bristles: 3, alpha: 0.90 };
  strokeDryBrushBranch(ctx, ax - 24, ay + 4, ax - 25, ay - 22, ax - 24, ay - 46, 7.5, 6.2, rng, brOpts);
  strokeDryBrushBranch(ctx, ax + 24, ay + 4, ax + 25, ay - 20, ax + 26, ay - 42, 7.2, 5.8, rng, brOpts);
  strokeDryBrushBranch(ctx, ax - 32, ay - 32, ax, ay - 31, ax + 34, ay - 30, 6.0, 5.4, rng, brOpts);
  // 右桩系一条被西风吹平的褪色赭红布条（直观视觉指示西风方向！）
  ctx.fillStyle = 'rgba(176, 68, 46, 0.80)';
  ctx.beginPath();
  ctx.moveTo(ax + 26, ay - 38);
  ctx.quadraticCurveTo(ax + 42, ay - 42, ax + 54, ay - 34);
  ctx.quadraticCurveTo(ax + 42, ay - 32, ax + 26, ay - 31);
  ctx.closePath();
  ctx.fill();
  return { canvas, w: W, h: H, ax, ay };
}

/** G6. 离线精绘「草原高草潜行海」（3 变体：自然呈扇形向四周柔拱舒展的饱满草丛，彻底告别平行斜杠 `//////`！） */
function bakeSteppeTallGrassSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 160;
  const H = 104;
  const ax = 80;
  const ay = 80;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(9733 + variant * 163);

  // 1) 柔和贴地草根荫影与没骨青底晕
  paintWetWashBlob(ctx, ax, ay + 4, 54, 15, '30, 44, 20', 0.34, rng);
  paintWetWashBlob(ctx, ax, ay - 6, 44, 16, '64, 92, 42', 0.28, rng);

  // 2) 由 3 个错落扎根小簇组成自然扇形草丛（左侧草叶向左柔弯、中部直立微拱、右侧向右柔弯！）
  const subTufts = variant === 0
    ? [[-26, 2, 16], [0, -2, 20], [28, 3, 15]]
    : (variant === 1 ? [[-22, 3, 15], [4, -1, 21], [30, 2, 14]] : [[-28, 1, 17], [-2, -2, 19], [24, 3, 16]]);

  const backCols  = ['44, 72, 32', '58, 88, 38'];
  const midCols   = ['78, 108, 46', '104, 126, 52'];
  const frontCols = ['138, 148, 64', '172, 164, 80'];

  for (let pass = 0; pass < 3; pass++) {
    const pal = pass === 0 ? backCols : (pass === 1 ? midCols : frontCols);
    for (let tIdx = 0; tIdx < subTufts.length; tIdx++) {
      const [tx, ty, cnt] = subTufts[tIdx];
      const nBlades = Math.round(cnt * (pass === 1 ? 0.45 : 0.30));
      for (let i = 0; i < nBlades; i++) {
        const u = nBlades > 1 ? (i / (nBlades - 1)) * 2 - 1 : 0; // -1 (left) .. +1 (right)
        const bx = ax + tx + u * 16 + (rng() - 0.5) * 6;
        const by = ay + ty + (rng() - 0.5) * 9 + pass * 1.5;
        const h = (22 + (1 - Math.abs(u) * 0.38) * 26) * (0.82 + rng() * 0.32);
        // 自然放射扇形弯曲：左叶向左弯、中叶微偏、右叶向右弯！
        const spread = u * (14 + rng() * 11) + (rng() - 0.5) * 7;
        const col = pal[Math.floor(rng() * pal.length)];
        const alpha = pass === 0 ? 0.72 : (pass === 1 ? 0.80 : 0.86);

        ctx.strokeStyle = `rgba(${col}, ${alpha.toFixed(2)})`;
        ctx.lineWidth = (pass === 0 ? 2.4 : (pass === 1 ? 2.0 : 1.5)) + rng() * 0.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(bx + spread * 0.35, by - h * 0.62, bx + spread, by - h);
        ctx.stroke();

        // 顶端偶点柔和金黄草穗（随叶尖方向自然下垂）
        if (pass === 2 && i % 3 === 0) {
          const tipAng = Math.atan2(-h * 0.38, spread * 0.65);
          ctx.fillStyle = 'rgba(218, 200, 134, 0.78)';
          ctx.beginPath();
          ctx.ellipse(bx + spread, by - h, 4.2, 1.4, tipAng, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
  return { canvas, w: W, h: H, ax, ay };
}

/** G7. 离线精绘「牧野风铃野花丛」（2 变体：自然放射细草丛 + 错落淡紫/明黄野花，彻底去除单侧倾斜！） */
function bakeSteppeWildflowerSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 118;
  const H = 82;
  const ax = 59;
  const ay = 62;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(9859 + variant * 149);

  paintWetWashBlob(ctx, ax, ay + 3, 36, 11, '38, 56, 24', 0.28, rng);
  const count = 24;
  for (let i = 0; i < count; i++) {
    const u = (i / (count - 1)) * 2 - 1;
    const bx = ax + u * 26 + (rng() - 0.5) * 6;
    const by = ay + (rng() - 0.5) * 12;
    const h = (13 + (1 - Math.abs(u) * 0.35) * 16) * (0.8 + rng() * 0.35);
    const spread = u * (7 + rng() * 7) + (rng() - 0.5) * 5;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(66, 102, 44, 0.76)' : 'rgba(98, 128, 54, 0.72)';
    ctx.lineWidth = 1.35;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(bx + spread * 0.38, by - h * 0.58, bx + spread, by - h);
    ctx.stroke();
    if (i % 2 === 0) {
      const fCol = variant === 0
        ? (i % 4 === 0 ? 'rgba(182, 152, 224, 0.88)' : 'rgba(240, 212, 108, 0.88)')
        : (i % 4 === 0 ? 'rgba(246, 226, 136, 0.90)' : 'rgba(232, 148, 126, 0.84)');
      ctx.fillStyle = fCol;
      ctx.beginPath();
      ctx.ellipse(bx + spread, by - h, 3.1 + rng() * 1.4, 2.2 + rng() * 1.0, rng(), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return { canvas, w: W, h: H, ax, ay };
}

/**
 * G8. 离线精绘「弯河芦苇渡 · Smooth-Min 草原弯河与河心沙洲」（2280×960 半分辨率距离场烘焙！）
 * 100% 同源读取 surfaceTruth.js evalReedBendWaterSD：
 * - 暖日草原清碧河水 + 金沙浅滩卵石 + 河心干地沙洲缓过渡，彻底零双河鬼影！
 */
function bakeReedBendWaterSprite() {
  if (typeof document === 'undefined') return null;
  const W = 2280;
  const H = 960;
  const wx0 = 17020;
  const wy0 = 26080;
  const ax = 18200 - wx0; // 1180
  const ay = 26560 - wy0; // 480
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(9941);

  const sw = W >> 1;
  const sh = H >> 1;
  const scratch = document.createElement('canvas');
  scratch.width = sw;
  scratch.height = sh;
  const sctx = scratch.getContext('2d');
  const img = sctx.createImageData(sw, sh);
  const data = img.data;

  for (let py = 0; py < sh; py++) {
    const wy = wy0 + py * 2 + 1;
    const rowOff = py * sw;
    for (let px = 0; px < sw; px++) {
      const wx = wx0 + px * 2 + 1;
      const rawSd = evalReedBendWaterSD(wx, wy);
      if (rawSd > 62) continue;

      const n1 = fbmWater2(wx * 0.0078 + 4.1, wy * 0.0078 - 3.6) - 0.5;
      const n2 = fbmWater2(wx * 0.024 - 5.2, wy * 0.024 + 4.9) - 0.5;
      const sdOrg = rawSd + n1 * 15.0 + n2 * 4.5;
      if (sdOrg > 40) continue;

      // 湿润金黄细沙河岸带（区分于雨林深苔岸！）
      const bankWet = smooth01(40, -2, sdOrg);
      const sandK = clamp01(0.5 + n1 * 1.4);
      let r = 136 + (168 - 136) * sandK;
      let g = 132 + (158 - 132) * sandK;
      let b = 88 + (104 - 88) * sandK;
      let a = bankWet * 0.42;

      // 草原平远清澈青碧河水（浅滩透金沙、深泓清靛碧！）
      const waterCover = smooth01(6.0, -4.8, sdOrg);
      if (waterCover > 0.002) {
        const depth = clamp01((-sdOrg + 4) / 104 + n2 * 0.05);
        const caustic = smooth01(0.54, 0.86, fbmWater2(wx * 0.018 + 6.4, wy * 0.020 - 3.1));
        const pebble = smooth01(0.65, 0.88, valueNoise2W(wx * 0.095, wy * 0.095));

        let wr, wg, wb;
        if (depth < 0.32) {
          const t = depth / 0.32;
          wr = 138 + (64 - 138) * t;
          wg = 186 + (158 - 186) * t;
          wb = 160 + (150 - 160) * t;
          wr += pebble * 14 * (1 - t);
          wg += pebble * 10 * (1 - t);
          wb += pebble * 5 * (1 - t);
        } else if (depth < 0.68) {
          const t = (depth - 0.32) / 0.36;
          wr = 64 + (28 - 64) * t;
          wg = 158 + (112 - 158) * t;
          wb = 150 + (120 - 150) * t;
        } else {
          const t = (depth - 0.68) / 0.32;
          wr = 28 + (18 - 28) * t;
          wg = 112 + (82 - 112) * t;
          wb = 120 + (94 - 120) * t;
        }
        const cAmt = caustic * (0.16 + 0.16 * (1 - Math.abs(depth - 0.44) * 1.6));
        wr = Math.min(248, wr + cAmt * 72);
        wg = Math.min(252, wg + cAmt * 80);
        wb = Math.min(246, wb + cAmt * 70);

        const wa = clamp01(waterCover * (0.74 + depth * 0.23));
        const outA = wa + a * (1 - wa);
        if (outA > 0.001) {
          r = (wr * wa + r * a * (1 - wa)) / outA;
          g = (wg * wa + g * a * (1 - wa)) / outA;
          b = (wb * wa + b * a * (1 - wa)) / outA;
          a = outA;
        }
      }

      const idx = (rowOff + px) * 4;
      data[idx] = r | 0;
      data[idx + 1] = g | 0;
      data[idx + 2] = b | 0;
      data[idx + 3] = Math.round(clamp01(a) * 255);
    }
  }

  sctx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(scratch, 0, 0, W, H);

  // 浅滩细卵石点缀
  for (let p = 0; p < 44; p++) {
    const px = 120 + rng() * (W - 240);
    const py = 100 + rng() * (H - 200);
    const sd = evalReedBendWaterSD(wx0 + px, wy0 + py);
    if (sd > -2 || sd < -28) continue;
    ctx.fillStyle = p % 2 === 0 ? 'rgba(116, 118, 84, 0.28)' : 'rgba(148, 146, 108, 0.24)';
    ctx.beginPath(); ctx.ellipse(px, py, 4.4 + rng() * 5.8, 2.2 + rng() * 3.0, rng() * 3, 0, Math.PI * 2); ctx.fill();
  }
  return { canvas, w: W, h: H, ax, ay };
}

/** G9. 离线精绘「弯河临水古垂柳」（2 变体：直立虬干 + 丰润多层次宋元柳冠团 + 34 缕前中后错落垂柳帘，彻底消除中冠单薄与雨伞感！） */
function bakeSteppeWeepingWillowSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 304;
  const H = 286;
  const ax = 152;
  const ay = 244;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(9983 + variant * 211);

  // 1) 柔和贴水草岸阴影
  paintWetWashBlob(ctx, ax + 4, ay + 6, 84, 21, '20, 36, 20', 0.34, rng);

  // 2) 背景层深影垂柳帘（先画在树干之后，立刻拉出立体树冠纵深！）
  for (let s = 0; s < 10; s++) {
    const u = (s / 9) * 2 - 1;
    const sx = ax + u * 84 + (rng() - 0.5) * 8;
    const sy = ay - 142 + Math.abs(u) * 14;
    const len = 76 + (1 - Math.abs(u) * 0.3) * 44 + rng() * 14;
    const sway = u * 9 + (rng() - 0.5) * 10;
    ctx.strokeStyle = 'rgba(42, 74, 34, 0.56)';
    ctx.lineWidth = 1.65;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(sx + sway * 0.4, sy + len * 0.52, sx + sway, sy + len);
    ctx.stroke();
  }

  // 3) 苍劲自然微弯直立老柳干与均衡舒展大枝
  const bend = variant === 1 ? -8 : 9;
  paintGnarledBarkSpine(ctx, [
    [ax,              ay + 6,   32],
    [ax + bend * 0.4, ay - 46,  24],
    [ax + bend * 0.8, ay - 98,  17],
    [ax + bend,       ay - 144, 11],
  ], rng, {
    litRgb: '122, 108, 86', midRgb: '68, 58, 44', darkRgb: '26, 22, 16',
    bounceRgb: '82, 108, 62', fissureCount: 15, knotCount: 2, mossCount: 6, gnarlAmp: 0.13,
  });
  const brOpts = { inkRgb: '32, 26, 18', warmRgb: '112, 98, 76', bristles: 3, alpha: 0.88 };
  strokeDryBrushBranch(ctx, ax + bend * 0.7, ay - 96,  ax - 48, ay - 130, ax - 90, ay - 122, 10.0, 2.0, rng, brOpts);
  strokeDryBrushBranch(ctx, ax + bend * 0.7, ay - 98,  ax + 50, ay - 132, ax + 92, ay - 124, 10.0, 2.0, rng, brOpts);
  strokeDryBrushBranch(ctx, ax + bend * 0.9, ay - 130, ax - 22, ay - 174, ax - 48, ay - 182, 8.5, 1.6, rng, brOpts);
  strokeDryBrushBranch(ctx, ax + bend * 0.9, ay - 132, ax + 24, ay - 174, ax + 50, ay - 180, 8.5, 1.6, rng, brOpts);
  paintGroundedRainforestRootBase(ctx, ax, ay + 4, 24, rng, { inkRgb: '28, 22, 16', warmRgb: '108, 92, 68', moss: true });

  // 4) 丰润多层次的宋元柳冠云团（8 组非对称高低错落云团，彻底填实中冠衔接处！）
  const flip = variant === 1 ? -1 : 1;
  const crowns = [
    [ax - flip * 72, ay - 136, 54, 34],
    [ax + flip * 74, ay - 142, 56, 36],
    [ax - flip * 36, ay - 166, 62, 38],
    [ax + flip * 38, ay - 172, 60, 36],
    [ax,             ay - 188, 66, 34],
    [ax - flip * 16, ay - 138, 62, 34],
    [ax + flip * 24, ay - 134, 58, 32],
    [ax + flip * 6,  ay - 156, 74, 40],
  ];
  for (const [cx, cy, rx, ry] of crowns) {
    paintWetWashBlob(ctx, cx, cy + 7, rx * 0.96, ry * 0.92, '38, 66, 30', 0.60, rng);
    paintWetWashBlob(ctx, cx, cy, rx * 0.88, ry * 0.84, '76, 112, 48', 0.56, rng);
  }
  const leafLayers = [
    { n: 75, yOff:  8, cols: ['38, 68, 32', '52, 86, 38'], a: 0.82 },
    { n: 90, yOff:  0, cols: ['78, 114, 48', '104, 134, 56'], a: 0.80 },
    { n: 65, yOff: -9, cols: ['138, 156, 68', '166, 174, 82'], a: 0.78 },
  ];
  for (const lyr of leafLayers) {
    for (let k = 0; k < lyr.n; k++) {
      const cr = crowns[Math.floor(rng() * crowns.length)];
      const a = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng());
      const lx = cr[0] + Math.cos(a) * cr[2] * rad * 0.98;
      const ly = cr[1] + Math.sin(a) * cr[3] * rad * 0.95 + lyr.yOff;
      paintFoliageDab(ctx, lx, ly, 7.5 + rng() * 6, 2.8 + rng() * 1.4, (rng() - 0.5) * 1.1,
        lyr.cols[Math.floor(rng() * lyr.cols.length)], lyr.a, rng);
    }
  }

  // 5) 前中层 24 缕长短错落、柔美 S 形垂柳丝与细柳叶（高低疏密节奏感！）
  for (let s = 0; s < 24; s++) {
    const u = (s / 23) * 2 - 1;
    const sx = ax + u * 94 + (rng() - 0.5) * 8;
    const sy = ay - 150 + Math.abs(u) * 22 + (s % 3) * 10 + (rng() - 0.5) * 8;
    const len = (s % 3 === 0 ? 96 : (s % 3 === 1 ? 74 : 52)) + (1 - Math.abs(u) * 0.4) * 32 + rng() * 14;
    const sway1 = u * 7 + (rng() - 0.5) * 8;
    const sway2 = u * 11 + (rng() - 0.5) * 12;
    const col = s % 3 === 0 ? '62, 102, 44' : (s % 3 === 1 ? '106, 140, 58' : '152, 168, 76');
    ctx.strokeStyle = `rgba(${col}, ${(0.56 + rng() * 0.28).toFixed(3)})`;
    ctx.lineWidth = 1.25 + rng() * 0.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.bezierCurveTo(sx + sway1, sy + len * 0.36, sx - sway1 * 0.4 + sway2 * 0.6, sy + len * 0.72, sx + sway2, sy + len);
    ctx.stroke();
    for (let b = 1; b <= 6; b++) {
      const t = b / 7;
      const mt = 1 - t;
      const lx = mt * mt * sx + 2 * mt * t * (sx + sway1 * 0.6) + t * t * (sx + sway2);
      const ly = mt * mt * sy + 2 * mt * t * (sy + len * 0.52) + t * t * (sy + len);
      ctx.fillStyle = `rgba(${col}, ${(0.66 * (1 - t * 0.28)).toFixed(3)})`;
      ctx.beginPath(); ctx.ellipse(lx, ly, 3.4, 1.2, 0.32 + u * 0.22, 0, Math.PI * 2); ctx.fill();
    }
  }
  return { canvas, w: W, h: H, ax, ay };
}

/** G10. 离线精绘「沿岸秋金芦苇荡」（2 变体：自然呈扇形舒展的修长芦苇丛 + 蓬松白金芦花穗，零平行斜杠感！） */
function bakeSteppeReedBedSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 176;
  const H = 124;
  const ax = 88;
  const ay = 96;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(10049 + variant * 173);

  paintWetWashBlob(ctx, ax, ay + 4, 60, 15, '34, 46, 24', 0.32, rng);
  paintWetWashBlob(ctx, ax, ay - 6, 48, 16, '88, 102, 50', 0.24, rng);

  const stemCols = ['74, 94, 46', '98, 114, 54', '134, 134, 66', '166, 154, 82'];
  const total = 40;
  for (let i = 0; i < total; i++) {
    const u = (i / (total - 1)) * 2 - 1;
    const bx = ax + u * 44 + (rng() - 0.5) * 8;
    const by = ay + (rng() - 0.5) * 16;
    const h = (34 + (1 - Math.abs(u) * 0.32) * 38) * (0.84 + rng() * 0.30);
    // 自然向外扇形微拱（左侧向左弯、中间直立、右侧向右弯！）
    const spread = u * (14 + rng() * 12) + (rng() - 0.5) * 8;
    const col = stemCols[Math.floor(rng() * stemCols.length)];
    ctx.strokeStyle = `rgba(${col}, ${(0.68 + rng() * 0.26).toFixed(3)})`;
    ctx.lineWidth = 1.5 + rng() * 1.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(bx + spread * 0.36, by - h * 0.60, bx + spread, by - h);
    ctx.stroke();

    if (i % 2 === 0) {
      const tx = bx + spread;
      const ty = by - h;
      const tipAng = Math.atan2(-h * 0.36, spread * 0.68);
      ctx.fillStyle = i % 4 === 0 ? 'rgba(240, 228, 188, 0.88)' : 'rgba(220, 200, 148, 0.82)';
      ctx.beginPath();
      ctx.ellipse(tx, ty - 2, 7.6 + rng() * 3.8, 2.5 + rng() * 1.1, tipAng, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return { canvas, w: W, h: H, ax, ay };
}

/** G11. 离线精绘「废旧牧野渡口木栈与搁浅破木舟」 */
function bakeSteppeFerryPierSprite() {
  if (typeof document === 'undefined') return null;
  const W = 188;
  const H = 122;
  const ax = 82;
  const ay = 76;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(10111);

  // 水面柔影与细涟漪
  paintWetWashBlob(ctx, ax + 14, ay + 12, 68, 18, '14, 42, 40', 0.34, rng);
  ctx.strokeStyle = 'rgba(232, 252, 246, 0.34)';
  ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.ellipse(ax + 44, ay + 14, 34, 12, -0.22, 0, Math.PI * 2); ctx.stroke();

  // 短木栈头（4 根旧木桩 + 5 块风化横板）
  const pg = ctx.createLinearGradient(ax - 38, ay - 22, ax + 18, ay + 14);
  pg.addColorStop(0, '#8e7454'); pg.addColorStop(1, '#4c3c2a');
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#866c4c' : '#765e40';
    ctx.strokeStyle = '#261c12';
    ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.roundRect(ax - 34 + i * 11, ay - 18, 9.5, 32, 1.5); ctx.fill(); ctx.stroke();
  }
  for (const [px, py] of [[-32, -16], [14, -16], [-32, 12], [14, 12]]) {
    ctx.fillStyle = '#4a3826';
    ctx.strokeStyle = '#1e1610';
    ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.roundRect(ax + px - 4, ay + py - 14, 8, 22, 2); ctx.fill(); ctx.stroke();
  }

  // 半搁浅在渡口东侧浅滩的旧渔渡木舟（系麻绳拴于木桩！）
  ctx.save();
  ctx.translate(ax + 48, ay + 12);
  ctx.rotate(-0.28);
  const bg = ctx.createLinearGradient(-32, -10, 32, 12);
  bg.addColorStop(0, '#7a5e40'); bg.addColorStop(0.55, '#543f2a'); bg.addColorStop(1, '#2e2216');
  ctx.fillStyle = bg;
  ctx.strokeStyle = '#1c140e';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-36, 0);
  ctx.quadraticCurveTo(-12, -15, 34, -2);
  ctx.quadraticCurveTo(10, 15, -36, 0);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  // 船舱暗凹与横坐板
  ctx.fillStyle = '#2c2218';
  ctx.beginPath(); ctx.ellipse(-2, 0, 22, 6.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#8c704c'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(-8, -6); ctx.lineTo(-8, 6); ctx.moveTo(8, -5); ctx.lineTo(8, 5); ctx.stroke();
  ctx.restore();
  // 系船麻绳
  ctx.strokeStyle = '#b49a6c';
  ctx.lineWidth = 1.35;
  ctx.beginPath(); ctx.moveTo(ax + 14, ay + 4); ctx.quadraticCurveTo(ax + 24, ay + 12, ax + 18, ay + 18); ctx.stroke();

  return { canvas, w: W, h: H, ax, ay };
}

/** G12. 离线精绘「牧野干燥枯草捆」（粗麻绳捆扎的金黄干草垛，火锋劈燃可顺西风铺开火道！） */
function bakeSteppeHayBaleSprite() {
  if (typeof document === 'undefined') return null;
  const W = 104;
  const H = 84;
  const ax = 52;
  const ay = 62;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(10223);

  paintWetWashBlob(ctx, ax + 3, ay + 5, 34, 11, '28, 24, 14', 0.34, rng);

  // 两卷叠倚的金黄干草卷
  const drawRoll = (cx, cy, rx, ry, rot) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    const g = ctx.createLinearGradient(-rx, -ry, rx, ry);
    g.addColorStop(0, '#e6cb7a');
    g.addColorStop(0.55, '#c29e4c');
    g.addColorStop(1, '#7a5c28');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#362612';
    ctx.lineWidth = 1.25;
    ctx.beginPath(); ctx.roundRect(-rx, -ry, rx * 2, ry * 2, ry * 0.72); ctx.fill(); ctx.stroke();
    // 干草纤维纹理笔触
    ctx.strokeStyle = 'rgba(92, 66, 26, 0.42)';
    ctx.lineWidth = 0.95;
    for (let k = 0; k < 10; k++) {
      const y = -ry + 3 + (k / 10) * (ry * 2 - 6);
      ctx.beginPath(); ctx.moveTo(-rx + 4, y); ctx.lineTo(rx - 4, y + (rng() - 0.5) * 3); ctx.stroke();
    }
    // 两道深褐捆草麻绳
    ctx.strokeStyle = '#4e3418';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.36, -ry); ctx.lineTo(-rx * 0.36, ry);
    ctx.moveTo( rx * 0.36, -ry); ctx.lineTo( rx * 0.36, ry);
    ctx.stroke();
    ctx.restore();
  };
  drawRoll(ax - 7, ay - 6, 20, 12, -0.14);
  drawRoll(ax + 9, ay - 15, 17, 10.5, 0.20);

  // 几缕散落干草秆
  ctx.strokeStyle = 'rgba(196, 166, 86, 0.78)';
  ctx.lineWidth = 1.2;
  for (let k = 0; k < 8; k++) {
    const sx = ax + (rng() - 0.5) * 44;
    const sy = ay + 3 + (rng() - 0.5) * 6;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 8 + rng() * 8, sy + (rng() - 0.5) * 4); ctx.stroke();
  }
  return { canvas, w: W, h: H, ax, ay };
}


/**
 * G13. 离线精绘「残旗古牧垒 · 残破牧野风车木架」（静态塔身 + 实时旋转风帆在 renderer 叠绘！）
 * 2.5D 八角乱石夯土双明暗基座 + 窄木门缝 + 铁箍斜撑古木塔架 + 残破灰瓦轴仓，锚点与 (0,-158) 轮轴 100% 对齐！
 */
function bakeSteppeWindmillRuinSprite() {
  if (typeof document === 'undefined') return null;
  const W = 216;
  const H = 260;
  const ax = 108;
  const ay = 224;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(10339);

  // 1) 偏东南厚重接地影
  paintWetWashBlob(ctx, ax + 24, ay + 6, 76, 21, '24, 22, 15', 0.40, rng);

  // 2) 2.5D 八角收分石土基座（左侧受光暖面 + 右侧暗面转折，彻底摆脱平滑梯形！）
  const baseLeftG = ctx.createLinearGradient(ax - 46, ay - 46, ax + 14, ay + 6);
  baseLeftG.addColorStop(0, '#d2bc90');
  baseLeftG.addColorStop(0.58, '#a48a62');
  baseLeftG.addColorStop(1, '#766042');
  ctx.fillStyle = baseLeftG;
  ctx.beginPath();
  ctx.moveTo(ax - 46, ay + 4);
  ctx.lineTo(ax - 37, ay - 46);
  ctx.lineTo(ax + 12, ay - 46);
  ctx.lineTo(ax + 16, ay + 6);
  ctx.closePath();
  ctx.fill();

  const baseRightG = ctx.createLinearGradient(ax + 12, ay - 46, ax + 46, ay + 4);
  baseRightG.addColorStop(0, '#725d40');
  baseRightG.addColorStop(1, '#423424');
  ctx.fillStyle = baseRightG;
  ctx.beginPath();
  ctx.moveTo(ax + 16, ay + 6);
  ctx.lineTo(ax + 12, ay - 46);
  ctx.lineTo(ax + 37, ay - 46);
  ctx.lineTo(ax + 46, ay + 3);
  ctx.closePath();
  ctx.fill();

  // 石砌压顶缘 + 错落乱石块砌缝（下重上轻，厚实稳重！）
  ctx.fillStyle = '#c8b48a';
  ctx.strokeStyle = 'rgba(30, 22, 14, 0.58)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(ax - 39, ay - 44);
  ctx.lineTo(ax - 35, ay - 50);
  ctx.lineTo(ax + 35, ay - 50);
  ctx.lineTo(ax + 39, ay - 44);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  // 手绘砌石块纹理与风蚀灰缝
  for (let row = 0; row < 4; row++) {
    const ry = ay - 6 - row * 10;
    const hw = 43 - row * 2.2;
    ctx.strokeStyle = 'rgba(32, 24, 16, 0.38)';
    ctx.lineWidth = 1.05;
    ctx.beginPath(); ctx.moveTo(ax - hw, ry); ctx.lineTo(ax + hw, ry); ctx.stroke();
    for (let sx = -hw + 8; sx < hw - 8; sx += 15 + (row % 2) * 3) {
      const shade = sx > 12 ? 'rgba(34, 26, 18, 0.24)' : (rng() > 0.5 ? 'rgba(232, 218, 186, 0.16)' : 'rgba(54, 42, 28, 0.18)');
      ctx.fillStyle = shade;
      ctx.fillRect(ax + sx, ry - 9, 13, 8.2);
      ctx.strokeStyle = 'rgba(28, 22, 14, 0.34)';
      ctx.beginPath(); ctx.moveTo(ax + sx, ry - 9); ctx.lineTo(ax + sx, ry); ctx.stroke();
    }
  }
  // 基座外轮廓与明暗转折棱墨线
  ctx.strokeStyle = 'rgba(24, 18, 12, 0.68)';
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.moveTo(ax - 46, ay + 4); ctx.lineTo(ax - 37, ay - 46); ctx.lineTo(ax + 37, ay - 46); ctx.lineTo(ax + 46, ay + 3); ctx.lineTo(ax + 16, ay + 6); ctx.closePath();
  ctx.stroke();
  ctx.beginPath(); ctx.moveTo(ax + 12, ay - 46); ctx.lineTo(ax + 16, ay + 6); ctx.stroke();

  // 基座正面微凹窄木门洞 + 厚石门楣
  ctx.fillStyle = '#1f1913';
  ctx.beginPath();
  ctx.roundRect(ax - 17, ay - 29, 19, 32, 2);
  ctx.fill();
  ctx.fillStyle = '#58422c';
  ctx.fillRect(ax - 15, ay - 27, 8, 29);
  ctx.fillStyle = '#8e7c5c';
  ctx.strokeStyle = '#261e14';
  ctx.lineWidth = 1.1;
  ctx.fillRect(ax - 21, ay - 33, 27, 5);
  ctx.strokeRect(ax - 21, ay - 33, 27, 5);

  // 3) 4 根斜立粗木支柱与交叉横撑（风蚀深褐解索木纹 + 暗铁箍铆钉！）
  const timber = { inkRgb: '32, 22, 14', warmRgb: '118, 96, 68', bristles: 3, alpha: 0.92 };
  strokeDryBrushBranch(ctx, ax - 30, ay - 46, ax - 24, ay - 102, ax - 18, ay - 154, 10.5, 7.5, rng, timber);
  strokeDryBrushBranch(ctx, ax + 30, ay - 46, ax + 24, ay - 102, ax + 18, ay - 154, 10.5, 7.5, rng, timber);
  strokeDryBrushBranch(ctx, ax - 28, ay - 58, ax,      ay - 84,  ax + 24, ay - 110, 6.2,  5.2, rng, timber);
  strokeDryBrushBranch(ctx, ax + 28, ay - 58, ax,      ay - 84,  ax - 24, ay - 110, 6.2,  5.2, rng, timber);
  strokeDryBrushBranch(ctx, ax - 26, ay - 96, ax,      ay - 96,  ax + 26, ay - 96,  6.5,  6.0, rng, timber);
  strokeDryBrushBranch(ctx, ax - 22, ay - 144,ax,      ay - 144, ax + 22, ay - 144, 6.8,  6.2, rng, timber);
  // 关键榫卯铁箍点缀
  ctx.fillStyle = '#2e2b28';
  for (const [jx, jy] of [[-24, -96], [24, -96], [-19, -144], [19, -144]]) {
    ctx.fillRect(ax + jx - 4, ay + jy - 3, 8, 6);
  }

  // 4) 顶部残破斜木轴仓与灰墨瓦帽
  const cg = ctx.createLinearGradient(ax - 28, ay - 184, ax + 28, ay - 144);
  cg.addColorStop(0, '#5c6264'); cg.addColorStop(0.55, '#3b4042'); cg.addColorStop(1, '#24282a');
  ctx.fillStyle = cg;
  ctx.strokeStyle = '#181c1e';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(ax - 30, ay - 144);
  ctx.lineTo(ax - 18, ay - 178);
  ctx.lineTo(ax + 16, ay - 182);
  ctx.lineTo(ax + 32, ay - 144);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  // 基座散落碎石与贴地草簇
  for (let k = 0; k < 5; k++) {
    ctx.fillStyle = k % 2 === 0 ? '#7c6c54' : '#584b38';
    ctx.beginPath(); ctx.ellipse(ax - 44 + rng() * 92, ay + 6 + (rng() - 0.5) * 4, 5 + rng() * 5, 2.6 + rng() * 2, rng(), 0, Math.PI * 2); ctx.fill();
  }
  for (let k = 0; k < 12; k++) {
    paintFoliageDab(ctx, ax + (rng() - 0.5) * 98, ay + 5 + (rng() - 0.5) * 4, 6 + rng() * 5, 2.0, (rng() - 0.5) * 0.9,
      k % 2 === 0 ? '92, 110, 54' : '142, 134, 72', 0.68, rng);
  }
  return { canvas, w: W, h: H, ax, ay };
}

/**
 * G14. 离线精绘「牧野原木羊圈栅栏」（2 变体：粗削枯木桩 + 横绑木条 + 麻绳扎扣，非对称古牧垒围栏！）
 */
function bakeSteppeSheepfoldFenceSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 152;
  const H = 82;
  const ax = 76;
  const ay = 62;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(10457 + variant * 173);

  paintWetWashBlob(ctx, ax + 5, ay + 4, 58, 12, '26, 26, 16', 0.30, rng);
  const brOpts = { inkRgb: '34, 24, 16', warmRgb: '116, 94, 66', bristles: 3, alpha: 0.90 };
  const tilt = variant === 1 ? -4 : 4;
  // 4 根高低略错落的粗削木栅立桩
  for (const [px, h] of [[-52, 38], [-18, 42], [18, 36], [52, 40]]) {
    strokeDryBrushBranch(ctx, ax + px, ay + 4, ax + px + tilt * 0.3, ay - h * 0.5, ax + px + tilt, ay - h, 7.2, 5.4, rng, brOpts);
  }
  // 两道横绑粗糙原木横杠
  strokeDryBrushBranch(ctx, ax - 58, ay - 28, ax, ay - 26 + (rng() - 0.5) * 4, ax + 58, ay - 29, 5.8, 5.2, rng, brOpts);
  strokeDryBrushBranch(ctx, ax - 56, ay - 13, ax, ay - 12 + (rng() - 0.5) * 3, ax + 56, ay - 14, 5.5, 5.0, rng, brOpts);
  // 麻绳交叉绑扣与桩脚牧草
  ctx.strokeStyle = '#c4aa74';
  ctx.lineWidth = 1.6;
  for (const px of [-52, -18, 18, 52]) {
    ctx.beginPath();
    ctx.moveTo(ax + px - 4, ay - 30); ctx.lineTo(ax + px + 4, ay - 24);
    ctx.moveTo(ax + px + 4, ay - 30); ctx.lineTo(ax + px - 4, ay - 24);
    ctx.stroke();
  }
  for (let k = 0; k < 8; k++) {
    paintFoliageDab(ctx, ax + (rng() - 0.5) * 108, ay + 4 + (rng() - 0.5) * 3, 5 + rng() * 4, 1.8, (rng() - 0.5) * 0.8,
      '108, 122, 60', 0.62, rng);
  }
  return { canvas, w: W, h: H, ax, ay };
}

/**
 * G15. 离线精绘「引风残旗桩底座与古木旗杆」（飘扬残旗在 renderer 实时随西风摆动，斩断后转为倒伏态！）
 */
function bakeSteppeBannerPoleSprite() {
  if (typeof document === 'undefined') return null;
  const W = 96;
  const H = 180;
  const ax = 48;
  const ay = 158;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(10567);

  paintWetWashBlob(ctx, ax + 8, ay + 4, 28, 10, '24, 24, 16', 0.34, rng);
  // 乱石压基 + 绑绳旧木旗杆（略微被西风吹斜向东！）
  for (const [ox, oy, rx, ry] of [[-12, 1, 11, 6], [10, 2, 10, 5.5], [-1, 4, 12, 5.5]]) {
    ctx.fillStyle = '#6c6658';
    ctx.strokeStyle = '#242018';
    ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.ellipse(ax + ox, ay + oy, rx, ry, 0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  const brOpts = { inkRgb: '34, 24, 16', warmRgb: '116, 94, 66', bristles: 3, alpha: 0.92 };
  strokeDryBrushBranch(ctx, ax, ay + 2, ax + 4, ay - 68, ax + 9, ay - 142, 8.2, 4.6, rng, brOpts);
  // 杆腰一道醒目浅金拉风麻绳扣（暗示可斩断位置！）
  ctx.strokeStyle = '#d8b664';
  ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(ax - 3, ay - 36); ctx.lineTo(ax + 7, ay - 32); ctx.moveTo(ax - 3, ay - 31); ctx.lineTo(ax + 7, ay - 36); ctx.stroke();
  // 杆顶铜矛头
  ctx.fillStyle = '#9c783c';
  ctx.strokeStyle = '#241a10';
  ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.moveTo(ax + 9, ay - 156); ctx.lineTo(ax + 14, ay - 140); ctx.lineTo(ax + 4, ay - 140); ctx.closePath(); ctx.fill(); ctx.stroke();
  return { canvas, w: W, h: H, ax, ay };
}


/**
 * G16. 离线精绘「古牧巨石阵 · 粗凿残石门（Trilithon）」
 * 2.5D 双立巨石柱 + 沉重横压青灰石梁 + 斧劈风蚀层理与苍古草原太阳风纹，绝非规整现代石拱！
 */
function bakeSteppeTrilithonSprite() {
  if (typeof document === 'undefined') return null;
  const W = 240;
  const H = 228;
  const ax = 120;
  const ay = 190;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(10687);

  paintWetWashBlob(ctx, ax + 24, ay + 6, 86, 20, '24, 22, 16', 0.25, rng);
  paintWetWashBlob(ctx, ax + 4, ay + 4, 62, 13, '22, 20, 14', 0.22, rng);

  const drawPillarBlock = (cx, botY, w, h, tilt = 0) => {
    ctx.save();
    ctx.translate(cx, botY);
    ctx.rotate(tilt);
    const hw = w * 0.5;
    const sd = 15;
    const sg = ctx.createLinearGradient(hw, -h, hw + sd, 4);
    sg.addColorStop(0, '#5a564c'); sg.addColorStop(1, '#312f29');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(hw, 2); ctx.lineTo(hw - 2, -h); ctx.lineTo(hw + sd - 3, -h - 8); ctx.lineTo(hw + sd, -5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(26, 24, 18, 0.36)'; ctx.lineWidth = 1.05; ctx.stroke();

    const fg = ctx.createLinearGradient(-hw, -h, hw, 4);
    fg.addColorStop(0, '#beb8a4'); fg.addColorStop(0.55, '#8e8878'); fg.addColorStop(1, '#5c584e');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-hw - 2, 4);
    ctx.lineTo(-hw + 3, -h * 0.48);
    ctx.lineTo(-hw + 1, -h);
    ctx.lineTo(hw - 2, -h + 3);
    ctx.lineTo(hw, 2);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(32, 30, 24, 0.42)';
    ctx.lineWidth = 1.1;
    for (let k = 0; k < 9; k++) {
      const sy = -12 - k * (h / 10);
      ctx.beginPath();
      ctx.moveTo(-hw + 5, sy);
      ctx.lineTo(hw - 5, sy + (rng() - 0.5) * 9);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(154, 66, 44, 0.44)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, -h * 0.54, 7.5, 0.2, Math.PI * 1.65);
    ctx.moveTo(-7, -h * 0.36); ctx.quadraticCurveTo(0, -h * 0.42, 7, -h * 0.36);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(26, 24, 18, 0.42)'; ctx.lineWidth = 1.1; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-hw - 2, 4); ctx.lineTo(-hw + 3, -h * 0.48); ctx.lineTo(-hw + 1, -h);
    ctx.lineTo(hw - 2, -h + 3);
    ctx.stroke();
    ctx.restore();
  };

  drawPillarBlock(ax - 44, ay + 2, 36, 126, -0.04);
  drawPillarBlock(ax + 44, ay + 4, 34, 118,  0.05);

  ctx.save();
  ctx.translate(ax, ay - 122);
  ctx.rotate(-0.04);
  ctx.fillStyle = 'rgba(20, 18, 14, 0.36)';
  ctx.fillRect(-68, 12, 136, 9);
  ctx.fillStyle = '#d2cbb6';
  ctx.strokeStyle = 'rgba(32, 30, 24, 0.56)';
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.moveTo(-76, -14); ctx.lineTo(-62, -24); ctx.lineTo(78, -22); ctx.lineTo(66, -12);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#4a463e';
  ctx.beginPath();
  ctx.moveTo(66, -12); ctx.lineTo(78, -22); ctx.lineTo(76, 8); ctx.lineTo(64, 16);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  const lg = ctx.createLinearGradient(-76, -14, 66, 16);
  lg.addColorStop(0, '#c2bba6'); lg.addColorStop(0.55, '#8c8676'); lg.addColorStop(1, '#58544a');
  ctx.fillStyle = lg;
  ctx.beginPath();
  ctx.moveTo(-76, -14); ctx.lineTo(66, -12); ctx.lineTo(64, 16); ctx.lineTo(-72, 15);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(26, 24, 18, 0.40)'; ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-14, -13); ctx.lineTo(-6, 15);
  ctx.moveTo(26, -12); ctx.lineTo(32, 6);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(26, 24, 18, 0.44)'; ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.moveTo(-76, -14); ctx.lineTo(66, -12); ctx.lineTo(64, 16);
  ctx.stroke();
  ctx.restore();

  for (let k = 0; k < 6; k++) {
    ctx.fillStyle = k % 2 === 0 ? '#7c7668' : '#58544a';
    ctx.beginPath(); ctx.ellipse(ax - 62 + rng() * 136, ay + 6 + (rng() - 0.5) * 6, 6 + rng() * 6, 3 + rng() * 2.2, rng(), 0, Math.PI * 2); ctx.fill();
  }
  for (let k = 0; k < 14; k++) {
    paintFoliageDab(ctx, ax + (rng() - 0.5) * 144, ay + 6 + (rng() - 0.5) * 5, 6 + rng() * 5, 2.2, (rng() - 0.5) * 1.1,
      k % 2 === 0 ? '88, 108, 52' : '142, 134, 72', 0.70, rng);
  }
  return { canvas, w: W, h: H, ax, ay };
}

/**
 * G17. 离线精绘「古牧风蚀巨石柱」（2 变体：高耸斜切 2.5D 斧劈立石 + 苍古风纹石刻 + 避风阴影锚点！）
 */
function bakeSteppeMegalithSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 160;
  const H = 204;
  const ax = 80;
  const ay = 172;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(10789 + variant * 181);

  paintWetWashBlob(ctx, ax + 18, ay + 6, 52, 14, '24, 22, 16', 0.24, rng);
  paintWetWashBlob(ctx, ax + 3, ay + 4, 34, 10, '22, 20, 14', 0.22, rng);

  const h = variant === 1 ? 116 : 134;
  const wL = variant === 1 ? -24 : -26;
  const wR = variant === 1 ? 18 : 20;
  const sdX = 16;
  const sdY = -8;

  const sg = ctx.createLinearGradient(ax + wR, ay - h, ax + wR + sdX, ay + 4);
  sg.addColorStop(0, '#5a564c'); sg.addColorStop(1, '#2f2d27');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.moveTo(ax + wR, ay + 4);
  ctx.lineTo(ax + wR - 2, ay - h + 12);
  ctx.lineTo(ax + 4, ay - h);
  ctx.lineTo(ax + 4 + sdX, ay - h + sdY);
  ctx.lineTo(ax + wR + sdX - 2, ay - h + 14 + sdY);
  ctx.lineTo(ax + wR + sdX, ay + 4 + sdY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(26, 24, 18, 0.38)'; ctx.lineWidth = 1.05; ctx.stroke();

  const traceFace = () => {
    ctx.beginPath();
    ctx.moveTo(ax + wL - 3, ay + 5);
    ctx.lineTo(ax + wL + 2, ay - h * 0.56);
    ctx.lineTo(ax + wL + 7, ay - h + 16);
    ctx.lineTo(ax + 4, ay - h);
    ctx.lineTo(ax + wR - 2, ay - h + 12);
    ctx.lineTo(ax + wR, ay + 4);
    ctx.closePath();
  };
  ctx.save();
  traceFace();
  ctx.save();
  ctx.clip();
  const fg = ctx.createLinearGradient(ax + wL, ay - h, ax + wR, ay + 5);
  fg.addColorStop(0, '#ccc5b0');
  fg.addColorStop(0.52, '#928c7b');
  fg.addColorStop(1, '#5c584e');
  ctx.fillStyle = fg;
  ctx.fillRect(0, 0, W, H);
  for (let k = 0; k < 10; k++) {
    const sy = ay - 10 - k * (h / 11);
    ctx.strokeStyle = k % 3 === 0 ? 'rgba(232, 226, 206, 0.30)' : 'rgba(30, 28, 22, 0.44)';
    ctx.lineWidth = 1.15;
    ctx.beginPath(); ctx.moveTo(ax + wL, sy); ctx.lineTo(ax + wR, sy + (rng() - 0.5) * 12); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(164, 68, 44, 0.52)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(ax - 3, ay - h * 0.56, 9, 0.15, Math.PI * 1.72);
  ctx.moveTo(ax - 13, ay - h * 0.38); ctx.quadraticCurveTo(ax - 2, ay - h * 0.45, ax + 9, ay - h * 0.38);
  ctx.moveTo(ax - 10, ay - h * 0.28); ctx.quadraticCurveTo(ax - 2, ay - h * 0.33, ax + 6, ay - h * 0.28);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(26, 24, 18, 0.42)'; ctx.lineWidth = 1.1; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(ax + wL - 3, ay + 5);
  ctx.lineTo(ax + wL + 2, ay - h * 0.56);
  ctx.lineTo(ax + wL + 7, ay - h + 16);
  ctx.lineTo(ax + 4, ay - h);
  ctx.lineTo(ax + wR - 2, ay - h + 12);
  ctx.stroke();
  ctx.restore();

  for (let k = 0; k < 4; k++) {
    ctx.fillStyle = k % 2 === 0 ? '#787264' : '#58544a';
    ctx.beginPath(); ctx.ellipse(ax - 26 + k * 19, ay + 6 + (k % 2) * 2, 6 + rng() * 5, 3 + rng() * 1.8, rng(), 0, Math.PI * 2); ctx.fill();
  }
  for (let k = 0; k < 9; k++) {
    paintFoliageDab(ctx, ax + (rng() - 0.5) * 68, ay + 6 + (rng() - 0.5) * 4, 5.5 + rng() * 4.5, 2.0, (rng() - 0.5) * 1.0,
      k % 2 === 0 ? '88, 108, 52' : '142, 136, 74', 0.68, rng);
  }
  return { canvas, w: W, h: H, ax, ay };
}

/**
 * G18. 离线精绘「草原敖包祭石堆」（2 变体：层层堆叠的风化圆石堆 + 中心枯木神杆；飘拂青黄风幡在 renderer 实时绘制！）
 */
function bakeSteppePrayerCairnSprite(variant = 0) {
  if (typeof document === 'undefined') return null;
  const W = 124;
  const H = 132;
  const ax = 62;
  const ay = 104;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(10891 + variant * 149);

  paintWetWashBlob(ctx, ax + 12, ay + 5, 40, 12, '24, 22, 16', 0.24, rng);
  paintWetWashBlob(ctx, ax + 1, ay + 4, 26, 9, '22, 20, 14', 0.20, rng);

  const brOpts = { inkRgb: '34, 26, 18', warmRgb: '116, 94, 68', bristles: 3, alpha: 0.90 };
  strokeDryBrushBranch(ctx, ax, ay - 22, ax + (variant === 1 ? -2 : 2), ay - 56, ax + (variant === 1 ? -4 : 4), ay - 86, 6.2, 3.6, rng, brOpts);
  strokeDryBrushBranch(ctx, ax - 14, ay - 26, ax - 18, ay - 48, ax - 24, ay - 66, 4.2, 2.4, rng, brOpts);
  strokeDryBrushBranch(ctx, ax + 12, ay - 24, ax + 18, ay - 46, ax + 24, ay - 62, 4.0, 2.2, rng, brOpts);

  const stoneRows = [
    [[-22, 0, 14, 8], [-6, 3, 15, 8.5], [12, 2, 14, 8], [24, -1, 11, 6.5]],
    [[-16, -11, 13, 7.5], [0, -10, 14, 8], [15, -11, 12, 7]],
    [[-8, -21, 11, 6.5], [7, -20, 11, 6.5], [0, -29, 9.5, 5.8]],
  ];
  for (let r = 0; r < stoneRows.length; r++) {
    for (const [ox, oy, rx, ry] of stoneRows[r]) {
      const sg = ctx.createLinearGradient(ax + ox - rx, ay + oy - ry, ax + ox + rx, ay + oy + ry);
      sg.addColorStop(0, '#cdc6b2');
      sg.addColorStop(0.55, '#928c7c');
      sg.addColorStop(1, '#524e45');
      ctx.fillStyle = sg;
      ctx.strokeStyle = 'rgba(28, 24, 18, 0.38)';
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.ellipse(ax + ox + (rng() - 0.5) * 3, ay + oy + (rng() - 0.5) * 2, rx, ry, (rng() - 0.5) * 0.35, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    }
  }
  return { canvas, w: W, h: H, ax, ay };
}

/** 统一离线水墨图元银行（惰性创建，退出时释放全部 GPU 画布） */
export function createInkWashSpriteBank() {
  let huyangTrees = null;
  let willows = null;
  let shrubs = null;
  let pines = null;
  let cunfaRocks = null;
  let oasisLake = null;
  let bambooGroves = null;
  let pavilions = null;
  let archBridge = null;
  let bambooStream = null;
  let deadTrees = null;
  let ruinedWalls = null;
  let stoneLanterns = null;
  let archway = null;
  let potteryJars = null;
  let storySpots = null;
  let teaShed = null;
  let gateTower = null;
  let stonePillars = null;
  let woodBarricade = null;
  let watchtower = null;
  let braziers = null;
  let bannerPole = null;
  let warDrums = null;
  let weaponRack = null;
  let cartWreck = null;
  let citadelPalace = null;
  let citadelDais = null;
  let obsidianPillar = null;
  let snowPines = null;
  let snowRocks = null;
  let snowPillar = null;
  let swordTombAltar = null;
  let snowPavilion = null;
  let reedClusters = null;
  // Phase E1-R4.1c 苍翠雨林离线古木图元（惰性烘焙：仅首次踏入雨林或翻阅图鉴时烘焙，零旧区启动开销！）
  let rfMotherTree = null;
  let rfKapoks = null;
  let rfBanyans = null;
  let rfCanopyGiants = null;
  let rfFerns = null;
  let rfTaros = null;
  let rfMossRocks = null;
  let rfMushrooms = null;
  let rfMotherWater = null;
  let rfWaterCypresses = null;
  let rfCypressWater = null;
  let rfPalms = null;
  let rfMonsteras = null;
  let rfCorridorWater = null;
  let rfBrambles = null;
  let rfRuinWalls = null;
  let rfFallenLogs = null;
  let rfKapokWater = null;
  let rfShrinePond = null;
  let rfWisterias = null;
  let rfShrineStone = null;
  let rfAbyssMoat = null;
  let rfHollowSnags = null;
  let rfPitchers = null;
  let rfSporePods = null;
  let grElms = null;
  let grRelayRuins = null;
  let grEarthWalls = null;
  let grWagon = null;
  let grHitchPost = null;
  let grTallGrasses = null;
  let grWildflowers = null;
  let grReedBendWater = null;
  let grWillows = null;
  let grReedBeds = null;
  let grFerryPier = null;
  let grHayBale = null;
  let grWindmill = null;
  let grFences = null;
  let grBannerPole = null;
  let grTrilithon = null;
  let grMegaliths = null;
  let grCairns = null;
  let watchBeacons = null;

  function ensureRainforestBaked() {
    if (rfMotherTree || typeof document === 'undefined') return;
    rfMotherTree = bakeMotherTreeSprite();
    rfKapoks = [
      bakeCrimsonKapokSprite(0),
      bakeCrimsonKapokSprite(1),
      bakeCrimsonKapokSprite(2),
    ];
    rfBanyans = [
      bakeRainforestBanyanSprite(0),
      bakeRainforestBanyanSprite(1),
      bakeRainforestBanyanSprite(2),
    ];
    rfCanopyGiants = [
      bakeCanopyGiantSprite(0),
      bakeCanopyGiantSprite(1),
    ];
    rfFerns = [
      bakeRainforestFernSprite(0),
      bakeRainforestFernSprite(1),
      bakeRainforestFernSprite(2),
    ];
    rfTaros = [
      bakeGiantTaroSprite(0),
      bakeGiantTaroSprite(1),
    ];
    rfMossRocks = [
      bakeRainforestMossRockSprite(0),
      bakeRainforestMossRockSprite(1),
      bakeRainforestMossRockSprite(2),
    ];
    rfMushrooms = [
      bakeRainforestMushroomSprite(0),
      bakeRainforestMushroomSprite(1),
      bakeRainforestMushroomSprite(2),
    ];
    rfMotherWater = bakeMotherTreeWaterSprite();
    rfWaterCypresses = [
      bakeWaterCypressSprite(0),
      bakeWaterCypressSprite(1),
      bakeWaterCypressSprite(2),
    ];
    rfCypressWater = bakeCypressCreekWaterSprite();
    rfPalms = [
      bakeRainforestPalmSprite(0),
      bakeRainforestPalmSprite(1),
    ];
    rfMonsteras = [
      bakeMonsteraClumpSprite(0),
      bakeMonsteraClumpSprite(1),
    ];
    rfCorridorWater = bakeCorridorStreamWaterSprite();
    rfBrambles = [
      bakeThornyBrambleSprite(0),
      bakeThornyBrambleSprite(1),
    ];
    rfRuinWalls = [
      bakeJungleRuinWallSprite(0),
      bakeJungleRuinWallSprite(1),
    ];
    rfFallenLogs = [
      bakeMossyFallenLogSprite(0),
      bakeMossyFallenLogSprite(1),
    ];
    rfKapokWater = bakeKapokStreamWaterSprite();
    rfShrinePond = bakeShrinePondWaterSprite();
    rfWisterias = [
      bakeBlossomWisteriaSprite(0),
      bakeBlossomWisteriaSprite(1),
    ];
    rfShrineStone = bakeWeatheredShrineSprite();
    rfAbyssMoat = bakeAbyssMoatWaterSprite();
    rfHollowSnags = [
      bakeHollowSnagSprite(0),
      bakeHollowSnagSprite(1),
    ];
    rfPitchers = [
      bakePitcherPlantSprite(0),
      bakePitcherPlantSprite(1),
    ];
    rfSporePods = [
      bakeSporePodSprite(0),
      bakeSporePodSprite(1),
    ];
  }

  function ensureGrasslandBaked() {
    if (grElms) return;
    grElms = [bakeSteppeElmSprite(0), bakeSteppeElmSprite(1), bakeSteppeElmSprite(2)];
    grRelayRuins = [bakeSteppeRelayRuinSprite(0), bakeSteppeRelayRuinSprite(1)];
    grEarthWalls = [bakeSteppeEarthWallSprite(0), bakeSteppeEarthWallSprite(1)];
    grWagon = bakeSteppeWagonSprite();
    grHitchPost = bakeSteppeHitchingPostSprite();
    grTallGrasses = [bakeSteppeTallGrassSprite(0), bakeSteppeTallGrassSprite(1), bakeSteppeTallGrassSprite(2)];
    grWildflowers = [bakeSteppeWildflowerSprite(0), bakeSteppeWildflowerSprite(1)];
    grReedBendWater = bakeReedBendWaterSprite();
    grWillows = [bakeSteppeWeepingWillowSprite(0), bakeSteppeWeepingWillowSprite(1)];
    grReedBeds = [bakeSteppeReedBedSprite(0), bakeSteppeReedBedSprite(1)];
    grFerryPier = bakeSteppeFerryPierSprite();
    grHayBale = bakeSteppeHayBaleSprite();
    grWindmill = bakeSteppeWindmillRuinSprite();
    grFences = [bakeSteppeSheepfoldFenceSprite(0), bakeSteppeSheepfoldFenceSprite(1)];
    grBannerPole = bakeSteppeBannerPoleSprite();
    grTrilithon = bakeSteppeTrilithonSprite();
    grMegaliths = [bakeSteppeMegalithSprite(0), bakeSteppeMegalithSprite(1)];
    grCairns = [bakeSteppePrayerCairnSprite(0), bakeSteppePrayerCairnSprite(1)];
  }

  function ensureWatchBeaconsBaked() {
    if (watchBeacons || typeof document === 'undefined') return;
    watchBeacons = [
      bakeWatchBeaconSprite(0),
      bakeWatchBeaconSprite(1),
    ];
  }

  function ensureBaked() {
    if (huyangTrees || typeof document === 'undefined') return;
    huyangTrees = [
      bakeHuyangTreeSprite(0),
      bakeHuyangTreeSprite(1),
      bakeHuyangTreeSprite(2),
      bakeHuyangTreeSprite(3),
    ];
    willows = [
      bakeWillowSprite(0),
      bakeWillowSprite(1),
    ];
    shrubs = [
      bakeTamariskShrubSprite(0),
      bakeTamariskShrubSprite(1),
    ];
    pines = [
      bakeDesertPineSprite(0),
      bakeDesertPineSprite(1),
      bakeDesertPineSprite(2),
    ];
    cunfaRocks = [
      bakeCunfaRockSprite(0),
      bakeCunfaRockSprite(1),
      bakeCunfaRockSprite(2),
      bakeCunfaRockSprite(3),
    ];
    oasisLake = bakeGrandOasisLakeSprite();
    bambooGroves = [
      bakeBambooGroveSprite(0),
      bakeBambooGroveSprite(1),
      bakeBambooGroveSprite(2),
      bakeBambooGroveSprite(3),
      bakeBambooGroveSprite(4),
    ];
    pavilions = [
      bakeInkPavilionSprite(0),
      bakeInkPavilionSprite(1),
    ];
    archBridge = bakeInkArchBridgeSprites();
    bambooStream = bakeBambooStreamSprite();
    deadTrees = [
      bakeDeadTreeSprite(0),
      bakeDeadTreeSprite(1),
      bakeDeadTreeSprite(2),
    ];
    ruinedWalls = [
      bakeRuinedWallSprite(0),
      bakeRuinedWallSprite(1),
      bakeRuinedWallSprite(2),
    ];
    stoneLanterns = [
      bakeStoneLanternSprite(0),
      bakeStoneLanternSprite(1),
    ];
    archway = bakeArchwaySprite();
    potteryJars = [
      bakePotteryJarSprite(0),
      bakePotteryJarSprite(1),
    ];
    storySpots = [
      bakeStorySpotSprite(0),
      bakeStorySpotSprite(1),
    ];
    teaShed = bakeTeaShedSprite();
    gateTower = bakeGateTowerSprite();
    stonePillars = [
      bakeStonePillarSprite(0),
      bakeStonePillarSprite(1),
    ];
    woodBarricade = bakeWoodBarricadeSprite();
    watchtower = bakeWatchtowerSprite();
    braziers = [
      bakeBrazierSprite(0),
      bakeBrazierSprite(1),
    ];
    bannerPole = bakeBannerPoleSprite();
    warDrums = [
      bakeWarDrumSprite(0),
      bakeWarDrumSprite(1),
    ];
    weaponRack = bakeWeaponRackSprite();
    cartWreck = bakeCartWreckSprite();
    citadelPalace = bakeCitadelPalaceHallSprite();
    citadelDais = bakeCitadelDaisSprite();
    obsidianPillar = bakeObsidianPillarSprite();
    snowPines = [
      bakeSnowPineSprite(0),
      bakeSnowPineSprite(1),
    ];
    snowRocks = [
      bakeSnowRockSprite(0),
      bakeSnowRockSprite(1),
    ];
    snowPillar = bakeSnowPillarSprite();
    swordTombAltar = bakeSwordTombAltarSprite();
    snowPavilion = bakeSnowPavilionSprite();
    reedClusters = [
      bakeReedClusterSprite(0),
      bakeReedClusterSprite(1),
      bakeReedClusterSprite(2),
    ];
  }

  return {
    getHuyang: (v = 0) => { ensureBaked(); return huyangTrees ? huyangTrees[Math.abs(v) % huyangTrees.length] : null; },
    getWillow: (v = 0) => { ensureBaked(); return willows ? willows[Math.abs(v) % willows.length] : null; },
    getShrub: (v = 0) => { ensureBaked(); return shrubs ? shrubs[Math.abs(v) % shrubs.length] : null; },
    getPine: (v = 0) => { ensureBaked(); return pines ? pines[Math.abs(v) % pines.length] : null; },
    getRock: (v = 0) => { ensureBaked(); return cunfaRocks ? cunfaRocks[Math.abs(v) % cunfaRocks.length] : null; },
    getOasisLake: () => { ensureBaked(); return oasisLake; },
    getOasisPond: () => { ensureBaked(); return oasisLake; },
    getBambooGrove: (v = 0) => { ensureBaked(); return bambooGroves ? bambooGroves[Math.abs(v) % bambooGroves.length] : null; },
    getPavilion: (v = 0) => { ensureBaked(); return pavilions ? pavilions[Math.abs(v) % pavilions.length] : null; },
    getArchBridge: () => { ensureBaked(); return archBridge; },
    getBambooStream: () => { ensureBaked(); return bambooStream; },
    getDeadTree: (v = 0) => { ensureBaked(); return deadTrees ? deadTrees[Math.abs(v) % deadTrees.length] : null; },
    getRuinedWall: (v = 0) => { ensureBaked(); return ruinedWalls ? ruinedWalls[Math.abs(v) % ruinedWalls.length] : null; },
    getStoneLantern: (v = 0) => { ensureBaked(); return stoneLanterns ? stoneLanterns[Math.abs(v) % stoneLanterns.length] : null; },
    getArchway: () => { ensureBaked(); return archway; },
    getPotteryJar: (v = 0) => { ensureBaked(); return potteryJars ? potteryJars[Math.abs(v) % potteryJars.length] : null; },
    getStorySpot: (v = 0) => { ensureBaked(); return storySpots ? storySpots[Math.abs(v) % storySpots.length] : null; },
    getTeaShed: () => { ensureBaked(); return teaShed; },
    getGateTower: () => { ensureBaked(); return gateTower; },
    getStonePillar: (v = 0) => { ensureBaked(); return stonePillars ? stonePillars[Math.abs(v) % stonePillars.length] : null; },
    getWoodBarricade: () => { ensureBaked(); return woodBarricade; },
    getWatchtower: () => { ensureBaked(); return watchtower; },
    getBrazier: (v = 0) => { ensureBaked(); return braziers ? braziers[Math.abs(v) % braziers.length] : null; },
    getBannerPole: () => { ensureBaked(); return bannerPole; },
    getWarDrum: (v = 0) => { ensureBaked(); return warDrums ? warDrums[Math.abs(v) % warDrums.length] : null; },
    getWeaponRack: () => { ensureBaked(); return weaponRack; },
    getCartWreck: () => { ensureBaked(); return cartWreck; },
    getCitadelPalace: () => { ensureBaked(); return citadelPalace; },
    getCitadelDais: () => { ensureBaked(); return citadelDais; },
    getObsidianPillar: () => { ensureBaked(); return obsidianPillar; },
    getSnowPine: (v = 0) => { ensureBaked(); return snowPines ? snowPines[Math.abs(v) % snowPines.length] : null; },
    getSnowRock: (v = 0) => { ensureBaked(); return snowRocks ? snowRocks[Math.abs(v) % snowRocks.length] : null; },
    getSnowPillar: () => { ensureBaked(); return snowPillar; },
    getSwordTombAltar: () => { ensureBaked(); return swordTombAltar; },
    getSnowPavilion: () => { ensureBaked(); return snowPavilion; },
    getReedCluster: (v = 0) => { ensureBaked(); return reedClusters ? reedClusters[Math.abs(v) % reedClusters.length] : null; },
    getRainforestMotherTree: () => { ensureRainforestBaked(); return rfMotherTree; },
    getRainforestKapok: (v = 0) => { ensureRainforestBaked(); return rfKapoks ? rfKapoks[Math.abs(v) % rfKapoks.length] : null; },
    getRainforestBanyan: (v = 0) => { ensureRainforestBaked(); return rfBanyans ? rfBanyans[Math.abs(v) % rfBanyans.length] : null; },
    getRainforestCanopyGiant: (v = 0) => { ensureRainforestBaked(); return rfCanopyGiants ? rfCanopyGiants[Math.abs(v) % rfCanopyGiants.length] : null; },
    getRainforestFern: (v = 0) => { ensureRainforestBaked(); return rfFerns ? rfFerns[Math.abs(v) % rfFerns.length] : null; },
    getRainforestTaro: (v = 0) => { ensureRainforestBaked(); return rfTaros ? rfTaros[Math.abs(v) % rfTaros.length] : null; },
    getRainforestMossRock: (v = 0) => { ensureRainforestBaked(); return rfMossRocks ? rfMossRocks[Math.abs(v) % rfMossRocks.length] : null; },
    getRainforestMushroom: (v = 0) => { ensureRainforestBaked(); return rfMushrooms ? rfMushrooms[Math.abs(v) % rfMushrooms.length] : null; },
    getRainforestMotherWater: () => { ensureRainforestBaked(); return rfMotherWater; },
    getRainforestWaterCypress: (v = 0) => { ensureRainforestBaked(); return rfWaterCypresses ? rfWaterCypresses[Math.abs(v) % rfWaterCypresses.length] : null; },
    getRainforestCypressWater: () => { ensureRainforestBaked(); return rfCypressWater; },
    getRainforestPalm: (v = 0) => { ensureRainforestBaked(); return rfPalms ? rfPalms[Math.abs(v) % rfPalms.length] : null; },
    getRainforestMonstera: (v = 0) => { ensureRainforestBaked(); return rfMonsteras ? rfMonsteras[Math.abs(v) % rfMonsteras.length] : null; },
    getRainforestCorridorWater: () => { ensureRainforestBaked(); return rfCorridorWater; },
    getRainforestBramble: (v = 0) => { ensureRainforestBaked(); return rfBrambles ? rfBrambles[Math.abs(v) % rfBrambles.length] : null; },
    getRainforestRuinWall: (v = 0) => { ensureRainforestBaked(); return rfRuinWalls ? rfRuinWalls[Math.abs(v) % rfRuinWalls.length] : null; },
    getRainforestFallenLog: (v = 0) => { ensureRainforestBaked(); return rfFallenLogs ? rfFallenLogs[Math.abs(v) % rfFallenLogs.length] : null; },
    getRainforestKapokWater: () => { ensureRainforestBaked(); return rfKapokWater; },
    getRainforestShrinePond: () => { ensureRainforestBaked(); return rfShrinePond; },
    getRainforestWisteria: (v = 0) => { ensureRainforestBaked(); return rfWisterias ? rfWisterias[Math.abs(v) % rfWisterias.length] : null; },
    getRainforestWeatheredShrine: () => { ensureRainforestBaked(); return rfShrineStone; },
    getRainforestAbyssMoat: () => { ensureRainforestBaked(); return rfAbyssMoat; },
    getRainforestHollowSnag: (v = 0) => { ensureRainforestBaked(); return rfHollowSnags ? rfHollowSnags[Math.abs(v) % rfHollowSnags.length] : null; },
    getRainforestPitcherPlant: (v = 0) => { ensureRainforestBaked(); return rfPitchers ? rfPitchers[Math.abs(v) % rfPitchers.length] : null; },
    getRainforestSporePod: (v = 0) => { ensureRainforestBaked(); return rfSporePods ? rfSporePods[Math.abs(v) % rfSporePods.length] : null; },
    getSteppeElm: (v = 0) => { ensureGrasslandBaked(); return grElms ? grElms[Math.abs(v) % grElms.length] : null; },
    getSteppeRelayRuin: (v = 0) => { ensureGrasslandBaked(); return grRelayRuins ? grRelayRuins[Math.abs(v) % grRelayRuins.length] : null; },
    getSteppeEarthWall: (v = 0) => { ensureGrasslandBaked(); return grEarthWalls ? grEarthWalls[Math.abs(v) % grEarthWalls.length] : null; },
    getSteppeWagon: () => { ensureGrasslandBaked(); return grWagon; },
    getSteppeHitchingPost: () => { ensureGrasslandBaked(); return grHitchPost; },
    getSteppeTallGrass: (v = 0) => { ensureGrasslandBaked(); return grTallGrasses ? grTallGrasses[Math.abs(v) % grTallGrasses.length] : null; },
    getSteppeWildflower: (v = 0) => { ensureGrasslandBaked(); return grWildflowers ? grWildflowers[Math.abs(v) % grWildflowers.length] : null; },
    getSteppeReedBendWater: () => { ensureGrasslandBaked(); return grReedBendWater; },
    getSteppeWeepingWillow: (v = 0) => { ensureGrasslandBaked(); return grWillows ? grWillows[Math.abs(v) % grWillows.length] : null; },
    getSteppeReedBed: (v = 0) => { ensureGrasslandBaked(); return grReedBeds ? grReedBeds[Math.abs(v) % grReedBeds.length] : null; },
    getSteppeFerryPier: () => { ensureGrasslandBaked(); return grFerryPier; },
    getSteppeHayBale: () => { ensureGrasslandBaked(); return grHayBale; },
    getSteppeWindmillRuin: () => { ensureGrasslandBaked(); return grWindmill; },
    getSteppeSheepfoldFence: (v = 0) => { ensureGrasslandBaked(); return grFences ? grFences[Math.abs(v) % grFences.length] : null; },
    getSteppeBannerPole: () => { ensureGrasslandBaked(); return grBannerPole; },
    getSteppeTrilithon: () => { ensureGrasslandBaked(); return grTrilithon; },
    getSteppeMegalith: (v = 0) => { ensureGrasslandBaked(); return grMegaliths ? grMegaliths[Math.abs(v) % grMegaliths.length] : null; },
    getSteppePrayerCairn: (v = 0) => { ensureGrasslandBaked(); return grCairns ? grCairns[Math.abs(v) % grCairns.length] : null; },
    getWatchBeacon: (v = 0) => { ensureWatchBeaconsBaked(); return watchBeacons ? watchBeacons[Math.abs(v) % watchBeacons.length] : null; },
    dispose: () => {
      const free = (sp) => {
        if (sp && sp.canvas) { sp.canvas.width = 0; sp.canvas.height = 0; sp.canvas = null; }
      };
      if (huyangTrees) huyangTrees.forEach(free);
      if (willows) willows.forEach(free);
      if (shrubs) shrubs.forEach(free);
      if (pines) pines.forEach(free);
      if (cunfaRocks) cunfaRocks.forEach(free);
      if (bambooGroves) bambooGroves.forEach(free);
      if (pavilions) pavilions.forEach(free);
      if (deadTrees) deadTrees.forEach(free);
      if (ruinedWalls) ruinedWalls.forEach(free);
      if (stoneLanterns) stoneLanterns.forEach(free);
      if (potteryJars) potteryJars.forEach(free);
      if (storySpots) storySpots.forEach(free);
      if (archBridge) { free(archBridge.base); free(archBridge.frontRail); }
      if (stonePillars) stonePillars.forEach(free);
      if (braziers) braziers.forEach(free);
      if (warDrums) warDrums.forEach(free);
      free(archway);
      free(teaShed);
      free(gateTower);
      free(woodBarricade);
      free(watchtower);
      free(bannerPole);
      free(weaponRack);
      free(cartWreck);
      if (snowPines) snowPines.forEach(free);
      if (snowRocks) snowRocks.forEach(free);
      if (reedClusters) reedClusters.forEach(free);
      free(citadelPalace);
      free(citadelDais);
      free(obsidianPillar);
      free(snowPillar);
      free(swordTombAltar);
      free(snowPavilion);
      free(oasisLake);
      free(bambooStream);
      free(rfMotherTree);
      if (rfKapoks) rfKapoks.forEach(free);
      if (rfBanyans) rfBanyans.forEach(free);
      if (rfCanopyGiants) rfCanopyGiants.forEach(free);
      if (rfFerns) rfFerns.forEach(free);
      if (rfTaros) rfTaros.forEach(free);
      if (rfMossRocks) rfMossRocks.forEach(free);
      if (rfMushrooms) rfMushrooms.forEach(free);
      free(rfMotherWater);
      if (rfWaterCypresses) rfWaterCypresses.forEach(free);
      free(rfCypressWater);
      if (rfPalms) rfPalms.forEach(free);
      if (rfMonsteras) rfMonsteras.forEach(free);
      free(rfCorridorWater);
      if (rfBrambles) rfBrambles.forEach(free);
      if (rfRuinWalls) rfRuinWalls.forEach(free);
      if (rfFallenLogs) rfFallenLogs.forEach(free);
      free(rfKapokWater);
      free(rfShrinePond);
      if (rfWisterias) rfWisterias.forEach(free);
      free(rfShrineStone);
      free(rfAbyssMoat);
      if (rfHollowSnags) rfHollowSnags.forEach(free);
      if (rfPitchers) rfPitchers.forEach(free);
      if (rfSporePods) rfSporePods.forEach(free);
      if (grElms) grElms.forEach(free);
      if (grRelayRuins) grRelayRuins.forEach(free);
      if (grEarthWalls) grEarthWalls.forEach(free);
      free(grWagon);
      free(grHitchPost);
      if (grTallGrasses) grTallGrasses.forEach(free);
      if (grWildflowers) grWildflowers.forEach(free);
      free(grReedBendWater);
      if (grWillows) grWillows.forEach(free);
      if (grReedBeds) grReedBeds.forEach(free);
      free(grFerryPier);
      free(grHayBale);
      free(grWindmill);
      if (grFences) grFences.forEach(free);
      free(grBannerPole);
      free(grTrilithon);
      if (grMegaliths) grMegaliths.forEach(free);
      if (grCairns) grCairns.forEach(free);
      if (watchBeacons) watchBeacons.forEach(free);
      rfMotherTree = rfKapoks = rfBanyans = rfCanopyGiants = rfFerns = rfTaros = rfMossRocks = rfMushrooms = rfMotherWater = rfWaterCypresses = rfCypressWater = rfPalms = rfMonsteras = rfCorridorWater = rfBrambles = rfRuinWalls = rfFallenLogs = rfKapokWater = rfShrinePond = rfWisterias = rfShrineStone = rfAbyssMoat = rfHollowSnags = rfPitchers = rfSporePods = grElms = grRelayRuins = grEarthWalls = grWagon = grHitchPost = grTallGrasses = grWildflowers = grReedBendWater = grWillows = grReedBeds = grFerryPier = grHayBale = grWindmill = grFences = grBannerPole = grTrilithon = grMegaliths = grCairns = watchBeacons = null;
      huyangTrees = willows = shrubs = pines = cunfaRocks = oasisLake = bambooGroves = pavilions = archBridge = bambooStream = deadTrees = ruinedWalls = stoneLanterns = archway = potteryJars = storySpots = teaShed = gateTower = stonePillars = woodBarricade = watchtower = braziers = bannerPole = warDrums = weaponRack = cartWreck = citadelPalace = citadelDais = obsidianPillar = snowPines = snowRocks = snowPillar = swordTombAltar = snowPavilion = reedClusters = null;
    },
  };
}
