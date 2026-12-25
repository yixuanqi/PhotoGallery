// 地貌奇观层 · 4 座整体一体雕琢的宋画斧劈皴天然奇观（跨谷丹霞石拱 / 飞瀑翡翠寒潭 / 双峰锁雪一线天 / 赤崖风蚀断龙骨）
// 核心工艺升级（彻底消灭“两个圆柱+头上扣香蕉帽+脚底椭圆脚趾”的拼贴感！）：
// 1) 与全工程 bakeCunfaRockSprite 同源的宋画「斧劈皴」硬朗切角岩面 + 西北受光暖晕 + 断续飞白焦墨轮廓；
// 2) 每座奇观先在单张高清主画布上作为【一整块浑然天成的天然巨岩】统一雕刻（不对称山体块面 + 贯通全岩的斧劈斜皴），
//    再通过互补柔和羽化切分为左墩、右墩与凌空桥顶——兼顾 100% 一体零接缝与角色穿拱精确前后遮挡！

import { paintCragTexture } from '../render/terrainInk.js';
import { clamp, lerp } from '../core/math.js';
import { CLIFF_H } from '../terrain/continentSpec.js';

const DOMAIN_INK = '#110f0d';

export const GEOLOGICAL_WONDER_SPECS = Object.freeze([
  {
    id: 'wonder_danxia_arch',
    factKey: 'wonder_seen_danxia_arch',
    name: '红霞天门 · 天然丹霞石拱',
    subTitle: '西风沙口天然奇观 · 风蚀石桥凌空横跨古道',
    regionId: 'west_pass',
    kind: 'danxia_arch',
    x: 5380,
    y: 9560,
    discoverR: 320,
    spanHalf: 138,
    archH: 158,
  },
  {
    id: 'wonder_waterfall_grotto',
    factKey: 'wonder_seen_waterfall_grotto',
    name: '飞瀑寒潭 · 翡翠悬瀑深潭',
    subTitle: '南河谷天然奇观 · 悬瀑垂落清潭，涤尘稳架',
    regionId: 'south_river',
    kind: 'waterfall_grotto',
    x: 15800,
    y: 12490,
    discoverR: 300,
    poolRx: 145,
    poolRy: 64,
  },
  {
    id: 'wonder_twin_frost_spires',
    factKey: 'wonder_seen_twin_frost_spires',
    name: '双峰锁雪 · 冰裂一线天',
    subTitle: '北域雪岭天然奇观 · 双刃雪峰夹峙盘山古道',
    regionId: 'north_snow',
    kind: 'twin_spires',
    x: 14550,
    y: 4650,
    discoverR: 320,
    spanHalf: 132,
    spireH: 196,
  },
  {
    id: 'wonder_dragon_spine_crag',
    factKey: 'wonder_seen_dragon_spine_crag',
    name: '赤崖断龙骨 · 风蚀巨岩肋',
    subTitle: '东关古道天然奇观 · 弧形风蚀岩肋如巨龙脊骨',
    regionId: 'east_road',
    kind: 'dragon_spine',
    x: 16420,
    y: 9540,
    discoverR: 310,
    spanHalf: 136,
    archH: 142,
  },
]);

function makeRng(seed) {
  let s = seed | 0;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return ((s >>> 0) % 100000) / 100000;
  };
}

function createOffscreen(w, h) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function tracePoly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

/** 与 inkWashSprites.bakeCunfaRockSprite 一脉相承的湿墨水彩晕染团 */
function paintWetWashBlob(ctx, cx, cy, rx, ry, rgbStr, alpha, rng) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / Math.max(1, rx));
  const g = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
  g.addColorStop(0, `rgba(${rgbStr}, ${alpha.toFixed(3)})`);
  g.addColorStop(0.55, `rgba(${rgbStr}, ${(alpha * 0.48).toFixed(3)})`);
  g.addColorStop(1, `rgba(${rgbStr}, 0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 飞白干笔焦墨轮廓（3 毫断续笔意，跳过底边让巨岩自然入土） */
function strokeDryEdge(ctx, x0, y0, x1, y1, rng, { alpha = 0.42, width = 1.5, colorRgb = '36, 20, 13' } = {}) {
  ctx.save();
  ctx.lineCap = 'round';
  for (let b = 0; b < 3; b++) {
    const ox = (rng() - 0.5) * 1.4;
    const oy = (rng() - 0.5) * 1.4;
    const mx = (x0 + x1) * 0.5 + (rng() - 0.5) * 3.0;
    const my = (y0 + y1) * 0.5 + (rng() - 0.5) * 3.0;
    ctx.strokeStyle = `rgba(${colorRgb}, ${(alpha * (0.55 + rng() * 0.45)).toFixed(3)})`;
    ctx.lineWidth = Math.max(0.6, width * (0.55 + rng() * 0.55));
    ctx.beginPath();
    ctx.moveTo(x0 + ox, y0 + oy);
    ctx.quadraticCurveTo(mx + ox, my + oy, x1 + ox, y1 + oy);
    ctx.stroke();
  }
  ctx.restore();
}

/** 宋画「斧劈皴」斜向劈岩笔触（直接复现大世界优质巨石质感！） */
function paintCunfaRockBody(ctx, { x0, y0, w, h, rng, theme = 'danxia' }) {
  const g = ctx.createLinearGradient(x0, y0, x0 + w * 0.92, y0 + h * 0.95);
  if (theme === 'snow') {
    g.addColorStop(0, 'rgba(176, 198, 214, 0.96)');
    g.addColorStop(0.45, 'rgba(112, 134, 152, 0.96)');
    g.addColorStop(0.85, 'rgba(58, 76, 92, 0.97)');
    g.addColorStop(1, 'rgba(38, 52, 66, 0.98)');
  } else if (theme === 'spine') {
    g.addColorStop(0, 'rgba(196, 138, 92, 0.96)');
    g.addColorStop(0.42, 'rgba(148, 92, 58, 0.96)');
    g.addColorStop(0.78, 'rgba(98, 56, 36, 0.97)');
    g.addColorStop(1, 'rgba(58, 34, 22, 0.98)');
  } else {
    g.addColorStop(0, 'rgba(206, 132, 86, 0.96)');
    g.addColorStop(0.44, 'rgba(156, 86, 54, 0.96)');
    g.addColorStop(0.80, 'rgba(104, 52, 34, 0.97)');
    g.addColorStop(1, 'rgba(62, 30, 20, 0.98)');
  }
  ctx.fillStyle = g;
  ctx.fillRect(x0 - 8, y0 - 8, w + 16, h + 16);

  // 1) 轻柔自然风蚀沉积岩色带（无死板线条）
  const bandStep = theme === 'snow' ? 22 : 16;
  for (let y = y0; y < y0 + h; y += bandStep) {
    const bh = bandStep * (0.4 + rng() * 0.55);
    const isWarm = rng() > 0.45;
    ctx.fillStyle = theme === 'snow'
      ? (isWarm ? 'rgba(232, 244, 254, 0.14)' : 'rgba(36, 50, 66, 0.16)')
      : (isWarm ? 'rgba(238, 194, 140, 0.14)' : 'rgba(46, 22, 14, 0.16)');
    ctx.beginPath();
    ctx.moveTo(x0 - 6, y);
    for (let x = x0; x <= x0 + w + 12; x += 36) {
      ctx.lineTo(x, y + (rng() - 0.5) * 6);
    }
    ctx.lineTo(x0 + w + 12, y + bh);
    ctx.lineTo(x0 - 6, y + bh);
    ctx.closePath();
    ctx.fill();
  }

  // 2) 宋画斜向「斧劈皴」墨笔（右上向左下 / 左上向右下成组劈削，立刻立体有石骨！）
  const strokes = Math.floor((w * h) / 760);
  ctx.lineCap = 'round';
  for (let k = 0; k < strokes; k++) {
    const sx = x0 + rng() * w;
    const sy = y0 + rng() * h;
    const len = 14 + rng() * 34;
    const dir = sx > x0 + w * 0.45 ? 0.42 : 0.28;
    ctx.strokeStyle = theme === 'snow'
      ? `rgba(24, 38, 52, ${(0.12 + rng() * 0.22).toFixed(3)})`
      : `rgba(42, 22, 14, ${(0.14 + rng() * 0.24).toFixed(3)})`;
    ctx.lineWidth = 2.0 + rng() * 4.8;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + len * dir, sy + len * 0.86);
    ctx.stroke();
  }

  // 3) 西北受光面温润水彩高光团 + 东南背阴冷褐暗部
  paintWetWashBlob(
    ctx,
    x0 + w * 0.26, y0 + h * 0.24,
    w * 0.34, h * 0.28,
    theme === 'snow' ? '240, 249, 255' : '244, 202, 148',
    0.26, rng,
  );
  paintWetWashBlob(
    ctx,
    x0 + w * 0.78, y0 + h * 0.72,
    w * 0.34, h * 0.32,
    theme === 'snow' ? '26, 38, 52' : '38, 18, 11',
    0.32, rng,
  );
  paintCragTexture(ctx, x0, y0, w, h);
}

/**
 * 将一整块浑然天成的奇观主画布，按 splitY 柔和切分为：
 * - leftPier（左岩墩，Y 排序压入队列）
 * - rightPier（右岩墩，Y 排序压入队列）
 * - overhead（上方桥拱/峰顶，绘于角色之上）
 * 保证合绘时 alpha 完美互补、零接缝、零“帽子扣柱子”拼贴感！
 */
function sliceMasterWonder(master, { ax, ay, splitYOffset = -84, feather = 12 }) {
  const W = master.width;
  const H = master.height;
  const splitY = ay + splitYOffset;

  // 1) 上半部（凌空拱顶 / 峰刃）
  const overC = createOffscreen(W, H);
  const octx = overC.getContext('2d');
  octx.drawImage(master, 0, 0);
  // 抹除 splitY + feather 以下，并在 [splitY, splitY + feather] 平滑渐隐
  octx.globalCompositeOperation = 'destination-out';
  const oMask = octx.createLinearGradient(0, splitY, 0, splitY + feather);
  oMask.addColorStop(0, 'rgba(0,0,0,0)');
  oMask.addColorStop(1, 'rgba(0,0,0,1)');
  octx.fillStyle = oMask;
  octx.fillRect(0, splitY, W, feather);
  octx.fillStyle = 'rgba(0,0,0,1)';
  octx.fillRect(0, splitY + feather, W, H - (splitY + feather));

  // 2) 下半部整块，再按中轴 ax 拆为左右两岩墩
  const baseFull = createOffscreen(W, H);
  const bctx = baseFull.getContext('2d');
  bctx.drawImage(master, 0, 0);
  bctx.globalCompositeOperation = 'destination-out';
  bctx.fillStyle = 'rgba(0,0,0,1)';
  bctx.fillRect(0, 0, W, splitY);
  const bMask = bctx.createLinearGradient(0, splitY, 0, splitY + feather);
  bMask.addColorStop(0, 'rgba(0,0,0,1)');
  bMask.addColorStop(1, 'rgba(0,0,0,0)');
  bctx.fillStyle = bMask;
  bctx.fillRect(0, splitY, W, feather);

  const leftW = Math.ceil(ax);
  const rightW = W - leftW;
  const leftC = createOffscreen(leftW, H);
  leftC.getContext('2d').drawImage(baseFull, 0, 0, leftW, H, 0, 0, leftW, H);
  const rightC = createOffscreen(rightW, H);
  rightC.getContext('2d').drawImage(baseFull, leftW, 0, rightW, H, 0, 0, rightW, H);

  return {
    leftPier:  { canvas: leftC,  ax, ay },
    rightPier: { canvas: rightC, ax: 0, ay },
    overhead:  { canvas: overC,  ax, ay },
  };
}

/** 烘焙单座浑然一体的天然奇观精灵组 */
function bakeUnifiedWonder(kind, spanHalf, spireH = 196) {
  const W = 520;
  const H = 310;
  const master = createOffscreen(W, H);
  if (!master) return null;
  const ctx = master.getContext('2d');
  const ax = W * 0.5;
  const ay = H - 36;
  const spH = spanHalf || 136;

  ctx.save();
  ctx.translate(ax, ay);

  if (kind === 'danxia_arch' || kind === 'dragon_spine') {
    const isSpine = kind === 'dragon_spine';
    const rng = makeRng(isSpine ? 9137 : 4721);

    // 1) 一整块不对称雄浑天然岩桥外廓（西厚东峭，自然山肩直通桥顶，绝无圆柱+帽子拼接！）
    const outerPts = isSpine
      ? [
          // 赤崖断龙骨：西侧宽阔阶梯赤岩山肩 -> 凌厉斜冲脊顶 -> 东侧断崖峭壁岩墩
          [-spH - 64, 10], [-spH - 58, -28], [-spH - 42, -56], [-spH - 36, -98],
          [-spH * 0.86, -148], [-spH * 0.44, -184], [-spH * 0.08, -206],
          [spH * 0.24, -182], [spH * 0.58, -166], [spH * 0.92, -130],
          [spH + 34, -84], [spH + 46, -42], [spH + 56, 8],
          // 东墩底边 -> 穿过拱洞内壁 -> 西墩底边（整体单连通一体雕刻！）
          [spH - 28, 12], [spH - 34, -36], [spH - 30, -82],
          [spH * 0.54, -124], [spH * 0.14, -140], [-spH * 0.26, -138],
          [-spH * 0.62, -116], [-spH + 36, -72], [-spH + 42, -26], [-spH + 34, 12],
        ]
      : [
          // 红霞天门：天然丹霞天生石桥（东西双阶风蚀山体浑然跨谷！）
          [-spH - 56, 10], [-spH - 46, -34], [-spH - 38, -78],
          [-spH * 0.90, -136], [-spH * 0.52, -174], [-spH * 0.12, -188],
          [spH * 0.28, -184], [spH * 0.68, -162], [spH + 24, -116],
          [spH + 42, -62], [spH + 58, -18], [spH + 62, 10],
          // 东墩底边 -> 拱洞内廓 -> 西墩底边
          [spH - 26, 12], [spH - 30, -40], [spH - 26, -86],
          [spH * 0.52, -130], [0, -144], [-spH * 0.50, -132],
          [-spH + 32, -82], [-spH + 36, -34], [-spH + 28, 12],
        ];

    // 2) 拱洞背阴立面厚度（只画在拱洞内圈后侧，绝不覆盖前脸岩面！）
    const vaultBack = isSpine
      ? [
          [-spH + 30, -76], [-spH * 0.60, -126], [-spH * 0.22, -152],
          [spH * 0.16, -154], [spH * 0.56, -134], [spH - 24, -84],
          [spH - 34, -76], [spH * 0.50, -120], [spH * 0.12, -136],
          [-spH * 0.28, -134], [-spH * 0.64, -112], [-spH + 40, -68],
        ]
      : [
          [-spH + 26, -86], [-spH * 0.48, -142], [0, -156],
          [spH * 0.50, -140], [spH - 22, -88],
          [spH - 32, -80], [spH * 0.48, -126], [0, -140],
          [-spH * 0.52, -128], [-spH + 36, -78],
        ];
    tracePoly(ctx, vaultBack);
    ctx.fillStyle = isSpine ? '#462618' : '#4a2115';
    ctx.fill();

    // 3) 整体浑然天成的斧劈皴丹霞巨岩主体
    ctx.save();
    tracePoly(ctx, outerPts);
    ctx.clip();
    paintCunfaRockBody(ctx, {
      x0: -spH - 68, y0: -214, w: (spH + 68) * 2, h: 230,
      rng, theme: isSpine ? 'spine' : 'danxia',
    });

    // 几个清晰但不生硬的宋画大岩面折影（塑造真正的山体体积，而非平涂块！）
    ctx.fillStyle = 'rgba(248, 212, 160, 0.20)';
    tracePoly(ctx, [
      [-spH - 42, -56], [-spH * 0.86, -148], [-spH * 0.44, -184],
      [-spH * 0.08, -206], [spH * 0.22, -172], [-spH * 0.36, -152], [-spH * 0.72, -82],
    ]);
    ctx.fill();

    // 东侧背阴大岩面折影
    ctx.fillStyle = 'rgba(38, 18, 11, 0.26)';
    tracePoly(ctx, [
      [spH * 0.28, -184], [spH + 62, 10], [spH - 26, 12], [spH * 0.56, -122],
    ]);
    ctx.fill();

    // 拱顶内侧轻柔背阴暗晕（只在拱底边缘，绝不盖住左右岩肩！）
    ctx.strokeStyle = 'rgba(36, 16, 10, 0.36)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-spH + 32, -74);
    ctx.quadraticCurveTo(0, -154, spH - 28, -82);
    ctx.stroke();
    ctx.restore();

    // 4) 飞白干笔焦墨外廓（只勾外山脊与拱洞边缘，跳过脚底横线让岩基自然融地！）
    const topOuterCount = isSpine ? 12 : 11;
    for (let i = 0; i < topOuterCount; i++) {
      strokeDryEdge(ctx, outerPts[i][0], outerPts[i][1], outerPts[i + 1][0], outerPts[i + 1][1], rng, {
        alpha: 0.44, width: 1.55,
      });
    }
    for (let i = topOuterCount + 1; i < outerPts.length - 1; i++) {
      strokeDryEdge(ctx, outerPts[i][0], outerPts[i][1], outerPts[i + 1][0], outerPts[i + 1][1], rng, {
        alpha: 0.36, width: 1.35,
      });
    }

    // 5) 脚底 12px 柔和 alpha 融地渐隐（彻底告别生硬贴片底边与“大象脚趾”！）
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    const footFade = ctx.createLinearGradient(0, -2, 0, 14);
    footFade.addColorStop(0, 'rgba(0,0,0,0)');
    footFade.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = footFade;
    ctx.fillRect(-spH - 72, -2, (spH + 72) * 2, 18);
    ctx.restore();

  } else if (kind === 'twin_spires') {
    // 3. 双峰锁雪：两座一气呵成、从宽阔岩基直刺苍穹的尖削冰刃雪峰（零收腰鼓包、零蘑菇头！）
    const rng = makeRng(6203);
    for (const side of [-1, 1]) {
      const sx = side * spH;
      const peakX = sx - side * (side < 0 ? 18 : 12);
      const peakY = -spireH - (side < 0 ? 22 : 4);
      const pts = side < 0
        ? [
            [sx - 66, 12], [sx - 54, -44], [sx - 34, -108],
            [peakX - 18, peakY + 56], [peakX, peakY],
            [peakX + 20, peakY + 48], [sx + 28, -96],
            [sx + 48, -32], [sx + 54, 12],
          ]
        : [
            [sx - 52, 12], [sx - 44, -36], [sx - 24, -104],
            [peakX - 16, peakY + 52], [peakX, peakY],
            [peakX + 22, peakY + 56], [sx + 40, -102],
            [sx + 58, -40], [sx + 68, 12],
          ];

      ctx.save();
      tracePoly(ctx, pts);
      ctx.clip();
      paintCunfaRockBody(ctx, {
        x0: sx - 72, y0: peakY - 8, w: 144, h: -peakY + 24,
        rng, theme: 'snow',
      });

      // 锋利刀削背阴峰面（从峰尖直劈到底部，棱角立现！）
      ctx.fillStyle = 'rgba(24, 36, 50, 0.36)';
      tracePoly(ctx, [
        [peakX, peakY], [sx + 72, 16], [sx + 4, 16], [peakX - 6, -90],
      ]);
      ctx.fill();

      // 西北迎阳素白积雪峰脊（顺山脊自然披覆，非圆饼贴片！）
      ctx.fillStyle = 'rgba(242, 250, 255, 0.90)';
      tracePoly(ctx, [
        [peakX, peakY],
        [peakX - 18, peakY + 56],
        [sx - 34, -108],
        [sx - 12, -124],
        [peakX - 2, peakY + 78],
        [peakX + 14, peakY + 42],
      ]);
      ctx.fill();
      ctx.restore();

      for (let i = 0; i < pts.length - 1; i++) {
        strokeDryEdge(ctx, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], rng, {
          alpha: 0.42, width: 1.45, colorRgb: '28, 40, 54',
        });
      }
    }

    // 底部柔和入雪渐隐
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    const footFade = ctx.createLinearGradient(0, -2, 0, 14);
    footFade.addColorStop(0, 'rgba(0,0,0,0)');
    footFade.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = footFade;
    ctx.fillRect(-spH - 76, -2, (spH + 76) * 2, 18);
    ctx.restore();
  }

  ctx.restore();
  return sliceMasterWonder(master, { ax, ay, splitYOffset: -84, feather: 12 });
}

export function createGeologicalWondersSystem({ heightCache }) {
  const wonderCache = new Map();
  function getWonderSlices(w) {
    if (wonderCache.has(w.id)) return wonderCache.get(w.id);
    const slices = bakeUnifiedWonder(w.kind, w.spanHalf, w.spireH);
    wonderCache.set(w.id, slices);
    return slices;
  }

  const wonders = GEOLOGICAL_WONDER_SPECS.map((sp, idx) => ({
    ...sp,
    terrainZ: heightCache.sampleZ(sp.x, sp.y),
    discovered: false,
    overheadAlpha: 1.0,
    seed: idx * 31.7 + 7,
  }));

  function countDiscovered(worldFacts) {
    let n = 0;
    for (let i = 0; i < wonders.length; i++) {
      const w = wonders[i];
      if (w.discovered || (worldFacts && worldFacts.has(w.factKey))) n += 1;
    }
    return n;
  }

  function update(dt, { hero, worldFacts = null, onWonderDiscovered = null } = {}) {
    if (!hero || !Number.isFinite(dt) || dt <= 0) return;

    for (let i = 0; i < wonders.length; i++) {
      const w = wonders[i];
      if (!w.discovered && worldFacts && worldFacts.has(w.factKey)) {
        w.discovered = true;
      }
      const dx = hero.x - w.x;
      const dy = hero.y - w.y;
      const dist = Math.hypot(dx, dy);

      if (!w.discovered && dist <= w.discoverR) {
        w.discovered = true;
        if (worldFacts) worldFacts.set(w.factKey, true);
        onWonderDiscovered?.(w, countDiscovered(worldFacts));
      }

      const spH = w.spanHalf || 132;
      let underOverhead = false;
      if (w.kind === 'twin_spires') {
        underOverhead = Math.abs(Math.abs(dx) - (spH - 10)) < 44 && dy < -56 && dy > -210;
      } else if (w.kind !== 'waterfall_grotto') {
        underOverhead = Math.abs(dx) < spH + 14 && dy < -62 && dy > -185;
      }
      w.overheadAlpha = lerp(w.overheadAlpha, underOverhead ? 0.48 : 1.0, Math.min(1, dt * 8));

      if (w.kind === 'waterfall_grotto' && dist <= 185 && hero.hp > 0) {
        hero.posture = Math.max(0, (hero.posture || 0) - 22 * dt);
        hero.stamina = Math.min(hero.maxStamina || 100, (hero.stamina || 0) + 16 * dt);
        if (hero.hp < hero.maxHp) hero.hp = Math.min(hero.maxHp, hero.hp + 2.5 * dt);
      }
    }
  }

  /** 地面层：柔墨落影 + 翡翠寒潭水波 */
  function drawGroundLayer(ctx, { viewRect, time = 0, renderMode = 'normal' }) {
    const isDomain = renderMode === 'ink_domain';
    if (!viewRect) return;

    ctx.save();
    for (let i = 0; i < wonders.length; i++) {
      const w = wonders[i];
      const sy = w.y - w.terrainZ * CLIFF_H;
      if (w.x < viewRect.x1 - 380 || w.x > viewRect.x2 + 380 || sy < viewRect.y1 - 320 || sy > viewRect.y2 + 320) continue;

      ctx.save();
      ctx.translate(w.x, sy);

      if (w.kind === 'waterfall_grotto') {
        const rx = w.poolRx || 145;
        const ry = w.poolRy || 64;
        if (!isDomain && Number.isFinite(rx) && rx > 8) {
          const pg = ctx.createRadialGradient(0, -6, rx * 0.10, 0, 0, rx);
          pg.addColorStop(0, 'rgba(36, 98, 102, 0.88)');
          pg.addColorStop(0.55, 'rgba(66, 134, 132, 0.72)');
          pg.addColorStop(0.84, 'rgba(116, 168, 158, 0.42)');
          pg.addColorStop(1, 'rgba(116, 168, 158, 0)');
          ctx.save();
          ctx.scale(1, ry / rx);
          ctx.fillStyle = pg;
          ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
          ctx.restore();

          ctx.lineWidth = 1.4;
          for (let r = 0; r < 3; r++) {
            const ph = (time * 0.48 + r * 0.33) % 1;
            const rrx = 16 + ph * (rx * 0.74);
            const rry = 7 + ph * (ry * 0.72);
            const a = (1 - ph) * 0.56;
            ctx.strokeStyle = `rgba(226, 248, 246, ${a.toFixed(3)})`;
            ctx.beginPath(); ctx.ellipse(0, -14, rrx, rry, 0, 0, Math.PI * 2); ctx.stroke();
          }
        } else {
          ctx.strokeStyle = 'rgba(17, 15, 13, 0.55)';
          ctx.lineWidth = 2.0;
          ctx.beginPath(); ctx.ellipse(0, 0, rx * 0.85, ry * 0.85, 0, 0, Math.PI * 2); ctx.stroke();
        }
      } else if (!isDomain) {
        // 左右岩基与跨拱的柔和接地长影（与 bakeCunfaRockSprite 同色温）
        const spH = w.spanHalf || 136;
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.translate(side * spH + 14, 10);
          ctx.scale(1, 0.28);
          const bg = ctx.createRadialGradient(0, 0, 12, 0, 0, 82);
          bg.addColorStop(0, 'rgba(26, 18, 12, 0.28)');
          bg.addColorStop(0.6, 'rgba(26, 18, 12, 0.12)');
          bg.addColorStop(1, 'rgba(26, 18, 12, 0)');
          ctx.fillStyle = bg;
          ctx.beginPath(); ctx.arc(0, 0, 82, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
        if (w.kind !== 'twin_spires') {
          ctx.save();
          ctx.translate(22, 18);
          ctx.scale(1, 0.22);
          const ag = ctx.createRadialGradient(0, 0, 20, 0, 0, spH * 1.15);
          ag.addColorStop(0, 'rgba(26, 18, 12, 0.18)');
          ag.addColorStop(0.65, 'rgba(26, 18, 12, 0.08)');
          ag.addColorStop(1, 'rgba(26, 18, 12, 0)');
          ctx.fillStyle = ag;
          ctx.beginPath(); ctx.arc(0, 0, spH * 1.15, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      }
      ctx.restore();
    }
    ctx.restore();
  }

  /** Y 排序基底岩墩层（与凌空顶层来自同一张整体雕刻主画布，零接缝且前后遮挡精准） */
  function collectBaseDrawables(drawQueue, { viewRect, silhouetteOnly = false, renderMode = 'normal' }) {
    const isDomain = renderMode === 'ink_domain';
    const sil = silhouetteOnly || isDomain;
    if (!viewRect) return;

    for (let i = 0; i < wonders.length; i++) {
      const w = wonders[i];
      const sy = w.y - w.terrainZ * CLIFF_H;
      if (w.x < viewRect.x1 - 380 || w.x > viewRect.x2 + 380 || sy < viewRect.y1 - 320 || sy > viewRect.y2 + 320) continue;

      if (w.kind === 'waterfall_grotto') {
        for (const side of [-1, 1]) {
          const bx = w.x + side * 124;
          const by = w.y + (side === -1 ? -18 : 14);
          const bsy = by - w.terrainZ * CLIFF_H;
          drawQueue.push({
            y: by,
            draw: (ctx) => {
              ctx.save();
              ctx.translate(bx, bsy);
              const pts = side < 0
                ? [[-38, 8], [-32, -16], [-12, -32], [12, -26], [30, -8], [28, 9]]
                : [[-34, 8], [-24, -22], [2, -30], [24, -18], [36, 4], [26, 10]];
              tracePoly(ctx, pts);
              const rg = ctx.createLinearGradient(-32, -30, 32, 10);
              rg.addColorStop(0, sil ? DOMAIN_INK : '#6f8278');
              rg.addColorStop(0.55, sil ? DOMAIN_INK : '#4d5f56');
              rg.addColorStop(1, sil ? DOMAIN_INK : '#2b3933');
              ctx.fillStyle = rg;
              ctx.fill();
              if (!sil) {
                ctx.fillStyle = 'rgba(72, 126, 86, 0.56)';
                ctx.beginPath(); ctx.ellipse(-4, -20, 18, 6.2, -0.12, 0, Math.PI * 2); ctx.fill();
              }
              ctx.restore();
            },
          });
        }
        continue;
      }

      const slices = !sil ? getWonderSlices(w) : null;
      const spH = w.spanHalf || 136;
      for (const side of [-1, 1]) {
        const piece = slices ? (side < 0 ? slices.leftPier : slices.rightPier) : null;
        drawQueue.push({
          y: w.y + 8,
          draw: (ctx) => {
            ctx.save();
            if (isDomain) { ctx.shadowColor = '#f5f1e6'; ctx.shadowBlur = 4; }
            if (piece && piece.canvas) {
              ctx.drawImage(piece.canvas, w.x - piece.ax, sy - piece.ay);
            } else {
              ctx.translate(w.x + side * spH, sy);
              ctx.fillStyle = DOMAIN_INK;
              ctx.beginPath();
              ctx.ellipse(0, -48, 38, 60, 0, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          },
        });
      }
    }
  }

  /** 凌空奇观顶层（与基底无缝合一 + 迎风布幡/风雪经幡动态点缀） */
  function drawOverheadLayer(ctx, { viewRect, time = 0, windGust = 1.0, silhouetteOnly = false, renderMode = 'normal' }) {
    const isDomain = renderMode === 'ink_domain';
    const sil = silhouetteOnly || isDomain;
    if (!viewRect) return;

    const sway = Math.sin(time * 2.8) * 6.0 * clamp(windGust, 0.6, 2.2);

    ctx.save();
    for (let i = 0; i < wonders.length; i++) {
      const w = wonders[i];
      if (w.kind === 'waterfall_grotto') continue;
      const sy = w.y - w.terrainZ * CLIFF_H;
      if (w.x < viewRect.x1 - 380 || w.x > viewRect.x2 + 380 || sy < viewRect.y1 - 340 || sy > viewRect.y2 + 340) continue;

      const spH = w.spanHalf || 136;
      const slices = !sil ? getWonderSlices(w) : null;

      ctx.save();
      ctx.translate(w.x, sy);
      ctx.globalAlpha = w.overheadAlpha;

      if (slices && slices.overhead && slices.overhead.canvas) {
        ctx.drawImage(slices.overhead.canvas, -slices.overhead.ax, -slices.overhead.ay);
      } else {
        ctx.fillStyle = DOMAIN_INK;
        ctx.beginPath();
        ctx.moveTo(-spH - 20, -86);
        ctx.quadraticCurveTo(0, -192, spH + 20, -86);
        ctx.lineTo(spH - 12, -80);
        ctx.quadraticCurveTo(0, -140, -spH + 12, -80);
        ctx.closePath();
        ctx.fill();
      }

      // 动态迎风细节点缀（克制不抢主体，避免压盖周围已有大世界松树）
      if (w.kind === 'danxia_arch' && !sil) {
        ctx.lineCap = 'round';
        for (const [rx, len] of [[-38, 36], [34, 28]]) {
          ctx.strokeStyle = 'rgba(168, 42, 32, 0.80)';
          ctx.lineWidth = 2.1;
          ctx.beginPath();
          ctx.moveTo(rx, -142);
          ctx.quadraticCurveTo(rx + sway * 0.7, -142 + len * 0.52, rx + sway * 1.32, -142 + len);
          ctx.stroke();
        }
      } else if (w.kind === 'twin_spires' && !sil) {
        ctx.strokeStyle = 'rgba(42, 48, 56, 0.72)'; ctx.lineWidth = 1.35;
        ctx.beginPath();
        ctx.moveTo(-spH + 18, -162);
        ctx.quadraticCurveTo(0, -134 + sway * 0.4, spH - 16, -154);
        ctx.stroke();
        for (let f = -3; f <= 3; f++) {
          const fx = f * 26;
          const fy = -142 + Math.abs(f) * -2.8 + sway * 0.25;
          ctx.fillStyle = f % 2 === 0 ? 'rgba(228, 242, 250, 0.90)' : 'rgba(176, 44, 34, 0.86)';
          ctx.beginPath();
          ctx.moveTo(fx - 4.2, fy); ctx.lineTo(fx + 4.2, fy); ctx.lineTo(fx + sway * 0.52, fy + 16);
          ctx.closePath(); ctx.fill();
        }
      }

      ctx.restore();
    }
    ctx.restore();
  }

  return {
    wonders,
    countDiscovered,
    update,
    drawGroundLayer,
    collectBaseDrawables,
    drawOverheadLayer,
  };
}
