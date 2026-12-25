// Phase E1-R3.5 · 苍翠雨林水墨轻盈与大场面精修引擎
// 1) 变宽水墨有机溪流与深渊沼泽多边形（彻底告别等宽圆头蓝棍与数学正椭圆！）
// 2) 擎天建木非对称盘错板根多边形（由左右根裙自然收细延伸并分叉支根，洞口圣潭留白清澈！）
// 3) 宣纸流岚云带（横向流动淡青水墨云雾）+ 前景四角轻盈水墨叶影框景，拉满国画轻盈感与大场面震撼感！

import { paintWetStone } from '../render/wildInk.js';
import { clamp, lerp } from '../core/math.js';
import { CLIFF_H, resolveBasinAtPoint } from '../terrain/continentSpec.js';
import {
  RAINFOREST_CROSSINGS,
  RAINFOREST_WATER_BY_ID,
  sampleSurfaceAt,
} from '../terrain/surfaceTruth.js';
import { createPlacementSolver } from '../terrain/placementSolver.js';
import { drawContinentPropInk } from '../render/continentPropsRenderer.js';

const CANOPY_TILE = 512;

export const MOTHER_TREE_ANCHOR = Object.freeze({ x: 40150, y: 23375, z: -1.00 });

export const RAINFOREST_SUBREGIONS = Object.freeze({
  waterfall_cypress:     { id: 'waterfall_cypress',     name: '瀑源水杉谷',   subTitle: '浅溪水杉 · 竹桥王莲' },
  fern_liana_corridor:   { id: 'fern_liana_corridor',   name: '迷蕨垂藤廊',   subTitle: '刺藤绿廊 · 垂帘巨蕨' },
  mother_tree_hub:       { id: 'mother_tree_hub',       name: '擎天母木心',   subTitle: '建木盘根 · 垂瀑花藤' },
  crimson_kapok_terrace: { id: 'crimson_kapok_terrace', name: '绯花古药台',   subTitle: '朱红木棉 · 垂藤石阶' },
  fungal_miasma_abyss:   { id: 'fungal_miasma_abyss',   name: '幽菌毒瘴渊',   subTitle: '深渊天坑 · 幽蓝荧菌' },
});

export function resolveRainforestSubRegion(wx, wy, z = -1.0) {
  if (z <= -1.22 || Math.hypot(wx - 43800, wy - 29400) < 2300) {
    return RAINFOREST_SUBREGIONS.fungal_miasma_abyss;
  }
  if (Math.hypot((wx - 40600) / 2150, (wy - 23600) / 1850) < 1.0) {
    return RAINFOREST_SUBREGIONS.mother_tree_hub;
  }
  if (wx < 36800 && wy < 21400) {
    return RAINFOREST_SUBREGIONS.waterfall_cypress;
  }
  if ((z >= -0.78 && wx > 37200) || Math.hypot(wx - 38200, wy - 25050) < 1650 || Math.hypot(wx - 47200, wy - 23600) < 2600) {
    return RAINFOREST_SUBREGIONS.crimson_kapok_terrace;
  }
  return RAINFOREST_SUBREGIONS.fern_liana_corridor;
}

function hashDet(a, b) {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** 严格按椭圆比例缩放的柔焦径向渐变（彻底根治 createRadialGradient 在 ctx.ellipse 内被生硬切边的 Bug！） */
function fillSoftRadialEllipse(ctx, cx, cy, rx, ry, rot, stops) {
  if (rx <= 1 || ry <= 1) return;
  ctx.save();
  ctx.translate(cx, cy);
  if (rot) ctx.rotate(rot);
  ctx.scale(1.0, ry / rx);
  const g = ctx.createRadialGradient(0, 0, rx * 0.04, 0, 0, rx);
  for (let i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 直接读取 surfaceTruth.js 注册的水域样本绘制变宽水墨河道多边形（100% Render = Truth！） */
function drawRegisteredWaterRibbon(ctx, waterBody, {
  time = 0,
  isDomain = false,
} = {}) {
  const samples = waterBody && waterBody.samples;
  if (!samples || samples.length < 2) return;
  const zLift = -(waterBody.zRef || -1.0) * CLIFF_H;
  const n = samples.length;

  const isSpring = Boolean(waterBody.isSpring);
  const fillBand = (widthMul, style) => {
    ctx.fillStyle = style;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const s = samples[i];
      // 泉眼起端柔和渐细成圆弧，杜绝剪刀直切方头！
      const endTaper = isSpring && i < 5 ? (0.35 + 0.65 * (i / 5)) : 1.0;
      const px = s.x + s.nx * s.hw * widthMul * endTaper;
      const py = s.y + zLift + s.ny * s.hw * widthMul * endTaper;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    for (let i = n - 1; i >= 0; i--) {
      const s = samples[i];
      const endTaper = isSpring && i < 5 ? (0.35 + 0.65 * (i / 5)) : 1.0;
      const px = s.x - s.nx * s.hw * widthMul * endTaper;
      const py = s.y + zLift - s.ny * s.hw * widthMul * endTaper;
      ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  };

  fillBand(1.36, isDomain ? 'rgba(20, 24, 22, 0.24)' : waterBody.bankCol);
  fillBand(1.00, isDomain ? 'rgba(30, 36, 34, 0.36)' : waterBody.outerCol);

  // 泉眼源头自然青苔泉眼小洼 + 叠石泉唇（彻底掩盖起端，让活水真正从苔石根缝涌出！）
  if (isSpring && !isDomain) {
    const head = samples[0];
    const hx = head.x;
    const hy = head.y + zLift;
    fillSoftRadialEllipse(ctx, hx, hy + 4, 34, 20, 0.15, [
      [0, 'rgba(36, 138, 134, 0.72)'],
      [0.58, 'rgba(24, 86, 76, 0.44)'],
      [1, 'rgba(24, 86, 76, 0)'],
    ]);
    // 泉口北缘三枚湿润青苔护泉小石 + 涌泉白沫涟漪
    for (const [ox, oy, rx, ry, rot] of [[-14, -7, 13, 6.5, -0.25], [2, -11, 15, 7.2, 0.08], [15, -5, 11, 5.5, 0.32]]) {
      ctx.fillStyle = '#485b53';
      ctx.strokeStyle = 'rgba(18, 30, 26, 0.48)';
      ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.ellipse(hx + ox, hy + oy, rx, ry, rot, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(66, 142, 88, 0.56)';
      ctx.beginPath(); ctx.ellipse(hx + ox - 2, hy + oy - 2, rx * 0.58, ry * 0.48, rot, 0, Math.PI * 2); ctx.fill();
    }
    const rBub = 8 + ((time * 14) % 14);
    ctx.strokeStyle = `rgba(232, 255, 250, ${((1 - (rBub - 8) / 14) * 0.52).toFixed(3)})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.ellipse(hx + 2, hy + 3, rBub, rBub * 0.46, 0, 0, Math.PI * 2); ctx.stroke();
  }
  if (!isDomain) {
    fillBand(0.58, waterBody.coreCol);
    ctx.save();
    ctx.strokeStyle = waterBody.foamCol;
    ctx.lineCap = 'round';
    for (const [lat, lw, dashA, dashB, spd] of [[-0.22, 1.8, 34, 48, 36], [0.24, 1.3, 24, 58, 28]]) {
      ctx.lineWidth = lw;
      ctx.setLineDash([dashA, dashB]);
      ctx.lineDashOffset = -time * spd;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const s = samples[i];
        const px = s.x + s.nx * s.hw * lat;
        const py = s.y + zLift + s.ny * s.hw * lat;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
  }
}

/**
 * 合并绘制多条汇流水带（如根岩细泉 + 主浅湾）：
 * 将所有水带的 岸晕(1.36×) / 主水体(1.00×) / 亮水心(0.58×) 各自归入同一个 ctx.beginPath() 做 nonzero 并集填充，
 * 像素级彻底消除半透明叠色接缝与岸线横切水口！
 */
function drawCompositeWaterRibbons(ctx, waterBodies, {
  time = 0,
  isDomain = false,
} = {}) {
  const bodies = (waterBodies || []).filter((wb) => wb && wb.samples && wb.samples.length >= 2);
  if (!bodies.length) return;
  const primary = bodies[0];

  const traceBodyIntoPath = (wb, widthMul) => {
    const samples = wb.samples;
    const n = samples.length;
    const zLift = -(wb.zRef || -1.0) * CLIFF_H;
    const isSpring = Boolean(wb.isSpring);
    const calcTaper = (i) => {
      if (!isSpring) return 1.0;
      const headTaper = i < 5 ? (0.35 + 0.65 * (i / 5)) : 1.0;
      // 入湾口末段 14 采样点平滑张开喇叭状入水口，消除任何硬转角！
      const tailU = i > n - 15 ? (i - (n - 15)) / 14 : 0;
      return headTaper * (1.0 + tailU * tailU * 0.85);
    };
    for (let i = 0; i < n; i++) {
      const s = samples[i];
      const endTaper = calcTaper(i);
      const px = s.x + s.nx * s.hw * widthMul * endTaper;
      const py = s.y + zLift + s.ny * s.hw * widthMul * endTaper;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    for (let i = n - 1; i >= 0; i--) {
      const s = samples[i];
      const endTaper = calcTaper(i);
      const px = s.x - s.nx * s.hw * widthMul * endTaper;
      const py = s.y + zLift - s.ny * s.hw * widthMul * endTaper;
      ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  const fillUnionBand = (widthMul, style) => {
    ctx.fillStyle = style;
    ctx.beginPath();
    for (let b = 0; b < bodies.length; b++) {
      traceBodyIntoPath(bodies[b], widthMul);
    }
    ctx.fill('nonzero');
  };

  // 1) 合并湿泥岸晕（单一路径并集填充，绝不横切细泉入口！）
  fillUnionBand(1.36, isDomain ? 'rgba(20, 24, 22, 0.24)' : primary.bankCol);
  // 2) 合并主碧水体（零双层叠色暗带！）
  fillUnionBand(1.00, isDomain ? 'rgba(30, 36, 34, 0.36)' : primary.outerCol);

  // 3) 泉眼护泉青苔叠石与涌泉微涟漪（仅对 isSpring 源头绘石唇）
  if (!isDomain) {
    for (let b = 0; b < bodies.length; b++) {
      const wb = bodies[b];
      if (!wb.isSpring) continue;
      const zLift = -(wb.zRef || -1.0) * CLIFF_H;
      const head = wb.samples[0];
      const hx = head.x;
      const hy = head.y + zLift;
      for (const [ox, oy, rx, ry, rot] of [[-14, -7, 13, 6.5, -0.25], [2, -11, 15, 7.2, 0.08], [15, -5, 11, 5.5, 0.32]]) {
        ctx.fillStyle = '#485b53';
        ctx.strokeStyle = 'rgba(18, 30, 26, 0.48)';
        ctx.lineWidth = 0.9;
        ctx.beginPath(); ctx.ellipse(hx + ox, hy + oy, rx, ry, rot, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(66, 142, 88, 0.56)';
        ctx.beginPath(); ctx.ellipse(hx + ox - 2, hy + oy - 2, rx * 0.58, ry * 0.48, rot, 0, Math.PI * 2); ctx.fill();
      }
      const rBub = 8 + ((time * 14) % 14);
      ctx.strokeStyle = `rgba(232, 255, 250, ${((1 - (rBub - 8) / 14) * 0.48).toFixed(3)})`;
      ctx.lineWidth = 1.05;
      ctx.beginPath(); ctx.ellipse(hx + 2, hy + 3, rBub, rBub * 0.46, 0, 0, Math.PI * 2); ctx.stroke();
    }

    // 4) 合并通透水心（细泉与浅湾亮水心无缝融为一体！）
    fillUnionBand(0.58, primary.coreCol);

    // 5) 流动飞白细水纹（细泉尾段提前 5 点自然止步，避免笔直水纹戳穿浅湾主纹）
    ctx.save();
    ctx.strokeStyle = primary.foamCol;
    ctx.lineCap = 'round';
    for (let b = 0; b < bodies.length; b++) {
      const wb = bodies[b];
      const samples = wb.samples;
      const zLift = -(wb.zRef || -1.0) * CLIFF_H;
      const startIdx = wb.isSpring ? 3 : 0;
      const endIdx = wb.isSpring ? Math.max(startIdx + 2, samples.length - 8) : samples.length;
      const lines = wb.isSpring
        ? [[-0.14, 1.0, 14, 42, 24], [0.16, 0.85, 10, 50, 20]]
        : [[-0.22, 1.7, 34, 48, 36], [0.24, 1.25, 24, 58, 28]];
      for (let li = 0; li < lines.length; li++) {
        const [lat, lw, dashA, dashB, spd] = lines[li];
        ctx.lineWidth = lw;
        ctx.setLineDash([dashA, dashB]);
        ctx.lineDashOffset = -time * spd;
        ctx.beginPath();
        for (let i = startIdx; i < endIdx; i++) {
          const s = samples[i];
          const px = s.x + s.nx * s.hw * lat;
          const py = s.y + zLift + s.ny * s.hw * lat;
          if (i === startIdx) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    ctx.restore();
  }
}

export function buildRainforestScenicFlora(heightCache) {
  const items = [];
  const sampleZ = (x, y) => heightCache.sampleZ(x, y);
  const add = (id, type, x, y, opts = {}) => {
    items.push({
      id,
      type,
      x: Math.round(x),
      y: Math.round(y),
      terrainZ: sampleZ(x, y),
      scale: opts.scale || 1.0,
      variant: opts.variant || 0,
      w: opts.w,
      h: opts.h,
      ...(type === 'water_cypress' ? { inWaterRipple: sampleSurfaceAt(x, y, { includeMacroRivers: false }).waterSignedDist <= 2 } : {}),
      sliced: false,
      regrowTimer: 0,
    });
  };

  const addPerimeterGrove = (prefix, cx, cy, rx, ry, count, palette, openings = []) => {
    for (let i = 0; i < count; i++) {
      const baseA = (i / count) * Math.PI * 2 + (hashDet(i, cx * 0.01) - 0.5) * 0.24;
      let inOpening = false;
      for (let oi = 0; oi < openings.length; oi++) {
        let da = Math.abs(baseA - openings[oi][0]);
        if (da > Math.PI) da = Math.PI * 2 - da;
        if (da < openings[oi][1]) { inOpening = true; break; }
      }
      if (inOpening) continue;
      const rMul = 0.86 + hashDet(i * 3.1, cy * 0.01) * 0.34;
      const px = cx + Math.cos(baseA) * rx * rMul;
      const py = cy + Math.sin(baseA) * ry * rMul;
      const pick = palette[Math.floor(hashDet(i * 7.7, cx + cy) * palette.length)];
      const sc = (0.94 + hashDet(i * 5.3, py * 0.02) * 0.44) * (pick.sc || 1.0);
      add(`${prefix}_${i}`, pick.type, px, py, { scale: sc, variant: pick.variant || 0 });
    }
  };

  // 1) Phase E1-R4.2 瀑源水杉谷 (34560, 19860)：宋元平远清秀构图（全量 PlacementSolver 约束 · Gate E3-d 永久 0 违规！）
  //    三簇落羽水杉攒三聚五严守 riparian 岸带 + 东湾 3 朵真水王莲 + 东北 ~36% 通透留白！
  {
    const wcSolver = createPlacementSolver({ heightCache, includeMacroRivers: false });
    const pushWc = (p) => {
      if (!p) return null;
      const inWaterRipple = p.type === 'water_cypress'
        ? (sampleSurfaceAt(p.x, p.y, { includeMacroRivers: false }).waterSignedDist <= 2)
        : undefined;
      items.push({
        ...p,
        ...(inWaterRipple !== undefined ? { inWaterRipple } : {}),
        terrainZ: p.terrainZ != null ? p.terrainZ : sampleZ(p.x, p.y),
        sliced: false,
        regrowTimer: 0,
      });
      return p;
    };

    // ① 三簇落羽水杉（西北瀑弯 3 株 / 东湾主视觉 4 株 / 东南对岸压脚 2 株，全部 riparian 亲水岸带！）
    [
      ['rf_e_cyp_nw1', 33955, 19572, 1.24, 0],
      ['rf_e_cyp_nw2', 34068, 19648, 1.04, 1],
      ['rf_e_cyp_nw3', 33862, 19718, 1.18, 2],
      ['rf_e_cyp_e1',  34748, 20002, 1.16, 1],
      ['rf_e_cyp_e2',  34852, 19982, 1.38, 0],
      ['rf_e_cyp_e3',  34946, 20018, 1.02, 2],
      ['rf_e_cyp_e4',  35135, 20028, 1.22, 0],
      ['rf_e_cyp_se1', 34788, 20218, 1.14, 2],
      ['rf_e_cyp_se2', 35192, 20278, 1.30, 1],
    ].forEach(([id, x, y, sc, variant]) => {
      pushWc(wcSolver.tryPlace({ id, type: 'water_cypress', x, y, scale: sc, variant }, { maxRadius: 48 }));
    });

    // ② 东侧宽阔镜面浅滩湾真水王莲（仅 2 处 3 朵，inTrueWater=true 零假水洼，大片水面留白！）
    [
      ['rf_e_lotus_wc_0', 34878, 20124, 1.18],
      ['rf_e_lotus_wc_1', 34948, 20152, 0.88],
      ['rf_e_lotus_wc_2', 35088, 20118, 1.12],
    ].forEach(([id, x, y, sc]) => {
      pushWc(wcSolver.tryPlace({ id, type: 'rainforest_lotus', x, y, scale: sc, inTrueWater: true }, { maxRadius: 64 }));
    });

    // ③ 少量边角地被过渡（严格避让东北留白区与桥头/营火/望烽净空）
    [
      ['rf_e_wc_taro_1', 'giant_taro',   34655, 20285, 1.12],
      ['rf_e_wc_fern_1', 'fern_cluster', 34715, 20335, 1.18],
      ['rf_e_wc_fern_2', 'fern_cluster', 34055, 20305, 1.08],
      ['rf_e_wc_fern_3', 'fern_cluster', 34255, 19575, 1.14],
    ].forEach(([id, type, x, y, sc]) => {
      pushWc(wcSolver.tryPlace({ id, type, x, y, scale: sc }, { maxRadius: 72 }));
    });
  }

  // 2) Phase E1-R4.3 迷蕨垂藤廊 (35450, 22450)：潜行战术幽廊（全量 PlacementSolver 约束 · Gate E3-d 永久 0 违规！）
  //    废除工整椭圆围圈：6 处荆棘刺藤墙收束西北/东南翼侧 + 4 处咽喉可斩垂藤帘 + 东湾 2 朵真水王莲！
  {
    const flSolver = createPlacementSolver({ heightCache, includeMacroRivers: true });
    // 预登记苔溪哨北壁与东侧的已有乔木宿主（仅用于 overhead 垂藤帘 260px 宿主校验，不重复推入 items！）
    [
      ['__host_fl_nw', 'canopy_giant',      34880, 22185, 1.38],
      ['__host_fl_n1', 'rainforest_banyan', 35065, 22125, 1.28],
      ['__host_fl_n2', 'rainforest_banyan', 35260, 22145, 1.20],
      ['__host_fl_ne', 'rainforest_banyan', 35585, 22155, 1.24],
      ['__host_fl_w',  'canopy_giant',      34770, 22360, 1.34],
      ['__host_fl_e',  'rainforest_banyan', 35785, 22375, 1.18],
    ].forEach(([id, type, x, y, sc]) => {
      flSolver.addFixed({ id, type, x, y, scale: sc });
    });

    const pushFl = (p) => {
      if (!p) return null;
      items.push({
        ...p,
        terrainZ: p.terrainZ != null ? p.terrainZ : sampleZ(p.x, p.y),
        sliced: false,
        regrowTimer: 0,
      });
      return p;
    };

    // ① 6 处离线破墨荆棘刺藤墙（自然收束西北与东南廊道边界）
    [
      ['rf_e_fl_bramble_nw1', 34845, 22295, 1.24],
      ['rf_e_fl_bramble_nw2', 34955, 22220, 1.16],
      ['rf_e_fl_bramble_ne1', 35680, 22170, 1.14],
      ['rf_e_fl_bramble_se1', 35985, 22745, 1.26],
      ['rf_e_fl_bramble_se2', 35785, 22820, 1.18],
      ['rf_e_fl_bramble_sw1', 34895, 22885, 1.20],
    ].forEach(([id, x, y, sc]) => {
      pushFl(flSolver.tryPlace({ id, type: 'thorny_bramble', x, y, scale: sc }, { maxRadius: 72 }));
    });

    // ② 4 处咽喉要道可挥刀斩断的高空垂藤帘（零悬空木棍，均在乔木宿主 260px 内！）
    [
      ['rf_e_liana_0', 35055, 22360, 1.14],
      ['rf_e_liana_1', 35315, 22365, 1.10],
      ['rf_e_liana_2', 35565, 22345, 1.12],
      ['rf_e_liana_3', 35735, 22455, 1.08],
    ].forEach(([id, x, y, sc]) => {
      pushFl(flSolver.tryPlace({ id, type: 'hanging_liana_curtain', x, y, scale: sc }, { maxRadius: 56 }));
    });

    // ③ 东侧静水浅湾 2 朵真水王莲（inTrueWater=true，水面留白！）
    [
      ['rf_e_lotus_fl_0', 35805, 22580, 1.18],
      ['rf_e_lotus_fl_1', 35892, 22552, 0.90],
    ].forEach(([id, x, y, sc]) => {
      pushFl(flSolver.tryPlace({ id, type: 'rainforest_lotus', x, y, scale: sc, inTrueWater: true }, { maxRadius: 64 }));
    });
  }

  // 3) Phase E1-R4.1b 擎天母木心：马远/夏圭「一角半边」宋元边角构图（全量 PlacementSolver 约束 · Gate E3-d 永久 0 违规！）
  //    彻底告别垂直中轴对称与均匀波点圆环：左上重墨巨木背阴聚落 (~28%) + 东北/中右大片留白 (~42%) + 东南朱红木棉与石龛压角 (~6%)！
  {
    const mtSolver = createPlacementSolver({ heightCache, includeMacroRivers: false });
    const pushPlaced = (p) => {
      if (!p) return null;
      items.push({
        ...p,
        terrainZ: p.terrainZ != null ? p.terrainZ : sampleZ(p.x, p.y),
        sliced: false,
        regrowTimer: 0,
      });
      return p;
    };

    // ① 左上偏置核心主景：「擎天建木 · 盘根母榕」（高枝自带紫白/淡金垂瀑花藤，0 地上独立花藤杆！）
    pushPlaced(mtSolver.addFixed({
      id: 'rf_e_mother_tree_center',
      type: 'mother_tree_core',
      x: MOTHER_TREE_ANCHOR.x,
      y: MOTHER_TREE_ANCHOR.y,
      scale: 1.24,
      variant: 0,
    }));

    // ② 左上背阴极密聚落（苔岩 + 远景背林 + 成簇巨蕨 + 仅 3 处大小错落暗角蓝菌，彻底告别对称打灯！）
    [
      ['rf_e_mt_rock_nw1',    'mossy_boulder',     39935, 23430, 1.28],
      ['rf_e_mt_rock_nw2',    'mossy_boulder',     39868, 23478, 0.92],
      ['rf_e_mt_rock_spring', 'mossy_boulder',     40228, 23462, 1.04],
      ['rf_e_mt_nw_banyan1',  'rainforest_banyan', 39775, 23320, 1.22],
      ['rf_e_mt_nw_giant1',   'canopy_giant',      39740, 23545, 1.18],
      ['rf_e_mt_taro_nw1',    'giant_taro',        39832, 23585, 1.18],
      ['rf_e_mt_fern_nw1',    'fern_cluster',      39888, 23530, 1.24],
      ['rf_e_mt_fern_nw2',    'fern_cluster',      39948, 23578, 0.96],
      ['rf_e_mt_fern_sw1',    'fern_cluster',      39845, 23650, 1.28],
      ['rf_e_mt_fern_sw2',    'fern_cluster',      39912, 23692, 0.92],
    ].forEach(([id, type, x, y, sc]) => {
      pushPlaced(mtSolver.tryPlace({ id, type, x, y, scale: sc }, { maxRadius: 96 }));
    });

    // 仅 3 处藏身左上暗角岩脚与根缝的幽蓝荧光菌（按种子变化朵数、高低与倾角！）
    [
      ['rf_e_mt_mush_nw1', 39980, 23442, 1.14],
      ['rf_e_mt_mush_nw2', 40045, 23482, 0.86],
      ['rf_e_mt_mush_spr', 40202, 23505, 0.98],
    ].forEach(([id, x, y, sc]) => {
      pushPlaced(mtSolver.tryPlace({ id, type: 'glow_mushroom', x, y, scale: sc }, { maxRadius: 64 }));
    });

    // ③ 活水浅湾真水王莲（仅疏落 2 处 3 朵，超过七成镜面水面留白映衬树影与云岚！）
    [
      ['rf_e_mt_lotus_1', 40478, 23845, 1.20],
      ['rf_e_mt_lotus_2', 40548, 23876, 0.88],
      ['rf_e_mt_lotus_3', 40955, 23748, 1.14],
    ].forEach(([id, x, y, sc]) => {
      pushPlaced(mtSolver.tryPlace({
        id,
        type: 'rainforest_lotus',
        x,
        y,
        scale: sc,
        inTrueWater: true,
      }, { maxRadius: 72 }));
    });

    // ④ 东南干岸压角呼应（主宾对角平衡：一株斜倾岭南朱红老木棉 + 风化小石龛 + 滴水巨芋，100% 干岸！）
    [
      ['rf_e_mt_se_kapok',  'kapok_crimson',    41225, 23985, 1.32],
      ['rf_e_mt_se_shrine', 'weathered_shrine', 41078, 23955, 1.08],
      ['rf_e_mt_se_taro1',  'giant_taro',       41165, 24022, 1.16],
      ['rf_e_mt_se_taro2',  'monstera_clump',   41298, 23972, 1.06],
      ['rf_e_mt_se_fern1',  'fern_cluster',     41125, 24015, 1.05],
      // 远南边缘轻点一株古榕压脚，东北与中右彻底大片留白！
      ['rf_e_mt_s_banyan',  'rainforest_banyan', 40255, 24135, 1.12],
      ['rf_e_mt_s_fern',    'fern_cluster',      40325, 24110, 1.08],
    ].forEach(([id, type, x, y, sc]) => {
      pushPlaced(mtSolver.tryPlace({ id, type, x, y, scale: sc }, { maxRadius: 96 }));
    });
  }

  // 4) Phase E1-R4.4 绯花古药台（东翼上林高台 47200,23600 & 伴生下祠 38200,25050）：全量 PlacementSolver 约束 · Gate E3-d 永久 0 违规！
  //    废除木棉圆环套框与悬浮花藤：朱红老木棉非对称聚团 + 全部花藤严格依附木棉(<=55px) + 东溪 3 朵真水王莲 + 东侧 ~35% 云岚留白！
  {
    const ktSolver = createPlacementSolver({ heightCache, includeMacroRivers: true });
    const pushKt = (p) => {
      if (!p) return null;
      items.push({
        ...p,
        terrainZ: p.terrainZ != null ? p.terrainZ : sampleZ(p.x, p.y),
        sliced: false,
        regrowTimer: 0,
      });
      return p;
    };

    // 4A) 东翼上林高台主景 (47200, 23600, z=-0.58)
    [
      ['rf_e_kt_kapok_nw1', 'kapok_crimson',     46815, 23310, 1.34],
      ['rf_e_kt_kapok_nw2', 'kapok_crimson',     47065, 23175, 1.18],
      ['rf_e_kt_kapok_ne',  'kapok_crimson',     47420, 23385, 1.44],
      ['rf_e_kt_kapok_se1', 'kapok_crimson',     47695, 23865, 1.38],
      ['rf_e_kt_kapok_se2', 'kapok_crimson',     47855, 23760, 1.16],
      ['rf_e_kt_banyan_w',  'rainforest_banyan', 46555, 23480, 1.26],
      ['rf_e_kt_banyan_s',  'rainforest_banyan', 46965, 23895, 1.20],
    ].forEach(([id, type, x, y, sc]) => {
      pushKt(ktSolver.tryPlace({ id, type, x, y, scale: sc }, { maxRadius: 72 }));
    });
    // 严格依附木棉的紫白/淡金花藤（零平地悬浮！）
    [
      ['rf_e_kt_wist_0', 46870, 23355, 1.16, 'purple'],
      ['rf_e_kt_wist_1', 47355, 23425, 1.18, 'gold'],
      ['rf_e_kt_wist_2', 47635, 23845, 1.14, 'purple'],
    ].forEach(([id, x, y, sc, variant]) => {
      pushKt(ktSolver.tryPlace({ id, type: 'blossom_wisteria', x, y, scale: sc, variant }, { maxRadius: 56 }));
    });
    // 东翼高台清溪落瓣潭 3 朵真水王莲（inTrueWater=true！）
    [
      ['rf_e_kt_lotus_0', 47085, 23365, 1.16],
      ['rf_e_kt_lotus_1', 47152, 23338, 0.88],
      ['rf_e_kt_lotus_2', 46605, 23722, 1.10],
    ].forEach(([id, x, y, sc]) => {
      pushKt(ktSolver.tryPlace({ id, type: 'rainforest_lotus', x, y, scale: sc, inTrueWater: true }, { maxRadius: 64 }));
    });
    // 滴水巨芋、青苔岩与巨蕨点缀（绝不侵占东侧云岚高远留白！）
    [
      ['rf_e_kt_taro_1',  'giant_taro',    47575, 23895, 1.16],
      ['rf_e_kt_taro_2',  'giant_taro',    46640, 23415, 1.12],
      ['rf_e_kt_taro_3',  'giant_taro',    47490, 23445, 1.10],
      ['rf_e_kt_rock_se', 'mossy_boulder', 47615, 23765, 1.14],
      ['rf_e_kt_fern_1',  'fern_cluster',  46930, 23780, 1.22],
      ['rf_e_kt_fern_2',  'fern_cluster',  47505, 23905, 1.24],
      ['rf_e_kt_fern_3',  'fern_cluster',  46525, 23595, 1.18],
    ].forEach(([id, type, x, y, sc]) => {
      pushKt(ktSolver.tryPlace({ id, type, x, y, scale: sc }, { maxRadius: 72 }));
    });

    // 4B) 西南伴生下祠「翡翠古榕蔓祠」(38200, 25050, z=-1.00) 呼应朱红老木棉与依树花藤
    [
      ['rf_e_bs_kapok_nw', 'kapok_crimson', 37860, 24835, 1.38],
      ['rf_e_bs_kapok_ne', 'kapok_crimson', 38565, 24885, 1.32],
      ['rf_e_bs_kapok_se', 'kapok_crimson', 38620, 25285, 1.30],
    ].forEach(([id, type, x, y, sc]) => {
      pushKt(ktSolver.tryPlace({ id, type, x, y, scale: sc }, { maxRadius: 72 }));
    });
    [
      ['rf_e_bs_wist_0', 37920, 24870, 1.16, 'purple'],
      ['rf_e_bs_wist_1', 38505, 24915, 1.18, 'gold'],
    ].forEach(([id, x, y, sc, variant]) => {
      pushKt(ktSolver.tryPlace({ id, type: 'blossom_wisteria', x, y, scale: sc, variant }, { maxRadius: 56 }));
    });
  }

  // 5) Phase E1-R4.5 幽菌毒瘴渊 (43800, 29400, z = -1.40)：全量 PlacementSolver 约束 · Gate E3-d 永久 0 违规！
  //    彻底废除椭圆围圈与漂浮荧光菌：5 尊离线解索皴空心巨朽木 + 5 丛离线没骨捕虫笼草 + 6 处外崖离线破墨荆棘墙！
  {
    const abSolver = createPlacementSolver({ heightCache, includeMacroRivers: true });
    const pushAb = (p) => {
      if (!p) return null;
      items.push({
        ...p,
        terrainZ: p.terrainZ != null ? p.terrainZ : sampleZ(p.x, p.y),
        sliced: false,
        regrowTimer: 0,
      });
      return p;
    };

    // ① 5 尊离线解索皴空心巨朽木桩（西北夹道 + 外崖四隅压镇！）
    [
      ['rf_e_ab_snag_0', 43345, 29175, 1.32],
      ['rf_e_ab_snag_1', 43765, 29065, 1.36],
      ['rf_e_ab_snag_2', 44415, 29345, 1.28],
      ['rf_e_ab_snag_3', 44265, 29725, 1.26],
      ['rf_e_ab_snag_4', 43495, 29775, 1.24],
    ].forEach(([id, x, y, sc]) => {
      pushAb(abSolver.tryPlace({ id, type: 'hollow_snag', x, y, scale: sc }, { maxRadius: 72 }));
    });

    // ② 5 丛离线没骨捕虫笼草（点缀湿润岸缘与内岛边缘，零阻塞决战中心！）
    [
      ['rf_e_ab_pitch_0', 43425, 29335, 1.18],
      ['rf_e_ab_pitch_1', 44120, 29435, 1.16],
      ['rf_e_ab_pitch_2', 43855, 29545, 1.14],
      ['rf_e_ab_pitch_3', 43645, 29165, 1.15],
      ['rf_e_ab_pitch_4', 43210, 29515, 1.18],
    ].forEach(([id, x, y, sc]) => {
      pushAb(abSolver.tryPlace({ id, type: 'pitcher_plant', x, y, scale: sc }, { maxRadius: 64 }));
    });

    // ③ 6 处外崖离线破墨荆棘刺藤墙（收束东北/东/南/西天坑深崖边缘）
    [
      ['rf_e_ab_bram_0', 44180, 29025, 1.24],
      ['rf_e_ab_bram_1', 44495, 29225, 1.22],
      ['rf_e_ab_bram_2', 44475, 29465, 1.20],
      ['rf_e_ab_bram_3', 44365, 29805, 1.24],
      ['rf_e_ab_bram_4', 43135, 29520, 1.20],
      ['rf_e_ab_bram_5', 43115, 29345, 1.18],
    ].forEach(([id, x, y, sc]) => {
      pushAb(abSolver.tryPlace({ id, type: 'thorny_bramble', x, y, scale: sc }, { maxRadius: 72 }));
    });
  }

  return items;
}

function buildCanopyShadowTile() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = CANOPY_TILE;
  c.height = CANOPY_TILE;
  const g = c.getContext('2d');
  if (!g) return null;

  let s = 918273;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 24; i++) {
    const cx = rnd() * CANOPY_TILE;
    const cy = rnd() * CANOPY_TILE;
    const rx = 54 + rnd() * 94;
    const ry = rx * (0.42 + rnd() * 0.28);
    const rot = (rnd() - 0.5) * 1.3;
    const al = 0.07 + rnd() * 0.10;
    for (let ox = -CANOPY_TILE; ox <= CANOPY_TILE; ox += CANOPY_TILE) {
      for (let oy = -CANOPY_TILE; oy <= CANOPY_TILE; oy += CANOPY_TILE) {
        const px = cx + ox, py = cy + oy;
        if (px + rx < -20 || px - rx > CANOPY_TILE + 20 || py + ry < -20 || py - ry > CANOPY_TILE + 20) continue;
        g.save();
        g.translate(px, py);
        g.rotate(rot);
        const rad = g.createRadialGradient(0, 0, rx * 0.12, 0, 0, rx);
        rad.addColorStop(0, `rgba(8, 28, 22, ${al.toFixed(3)})`);
        rad.addColorStop(0.62, `rgba(12, 38, 28, ${(al * 0.48).toFixed(3)})`);
        rad.addColorStop(1, 'rgba(12, 38, 28, 0)');
        g.fillStyle = rad;
        g.scale(1.0, ry / rx);
        g.beginPath(); g.arc(0, 0, rx, 0, Math.PI * 2); g.fill();
        g.restore();
      }
    }
  }
  return c;
}

export function createRainforestBiomeEngine({ heightCache, spriteBank = null }) {
  const scenicFlora = buildRainforestScenicFlora(heightCache);
  let canopyTile = null;
  const slicedBurstParticles = [];
  const waterRipples = [];
  const waterSlashWaves = [];
  let heroWadeRippleCd = 0;

  const motherBayFish = [
    { x: 40360, y: 23868, angle:  0.18, speed: 30, size: 1.05, kind: 'jade',  phase: 0.4, fleeTimer: 0, jumpZ: 0, jumpVz: 0, minX: 39920, maxX: 41320 },
    { x: 40520, y: 23832, angle: -0.22, speed: 34, size: 1.18, kind: 'koi',   phase: 1.7, fleeTimer: 0, jumpZ: 0, jumpVz: 0, minX: 39920, maxX: 41320 },
    { x: 40615, y: 23850, angle:  2.85, speed: 28, size: 0.92, kind: 'jade',  phase: 2.9, fleeTimer: 0, jumpZ: 0, jumpVz: 0, minX: 39920, maxX: 41320 },
    { x: 40845, y: 23788, angle: -0.32, speed: 36, size: 1.24, kind: 'koi',   phase: 4.1, fleeTimer: 0, jumpZ: 0, jumpVz: 0, minX: 39920, maxX: 41320 },
    { x: 40925, y: 23772, angle:  2.72, speed: 31, size: 0.96, kind: 'jade',  phase: 5.2, fleeTimer: 0, jumpZ: 0, jumpVz: 0, minX: 39920, maxX: 41320 },
    { x: 41085, y: 23718, angle: -0.36, speed: 29, size: 1.08, kind: 'jade',  phase: 0.9, fleeTimer: 0, jumpZ: 0, jumpVz: 0, minX: 39920, maxX: 41320 },
    { x: 40445, y: 23878, angle:  0.12, speed: 26, size: 0.88, kind: 'koi',   phase: 3.3, fleeTimer: 0, jumpZ: 0, jumpVz: 0, minX: 39920, maxX: 41320 },
    // Phase E1-R4.2 瀑源水杉谷东浅滩湾 5 尾水墨溪鱼
    { x: 34675, y: 20092, angle:  0.22, speed: 32, size: 1.02, kind: 'jade',  phase: 0.8, fleeTimer: 0, jumpZ: 0, jumpVz: 0, minX: 33920, maxX: 35380, zone: 'cypress' },
    { x: 34820, y: 20105, angle:  0.08, speed: 35, size: 1.16, kind: 'koi',   phase: 2.1, fleeTimer: 0, jumpZ: 0, jumpVz: 0, minX: 33920, maxX: 35380, zone: 'cypress' },
    { x: 34995, y: 20118, angle:  2.95, speed: 29, size: 0.94, kind: 'jade',  phase: 3.4, fleeTimer: 0, jumpZ: 0, jumpVz: 0, minX: 33920, maxX: 35380, zone: 'cypress' },
    { x: 35145, y: 20155, angle: -2.88, speed: 33, size: 1.12, kind: 'koi',   phase: 4.7, fleeTimer: 0, jumpZ: 0, jumpVz: 0, minX: 33920, maxX: 35380, zone: 'cypress' },
    { x: 34185, y: 19825, angle:  0.65, speed: 28, size: 0.90, kind: 'jade',  phase: 1.5, fleeTimer: 0, jumpZ: 0, jumpVz: 0, minX: 33920, maxX: 35380, zone: 'cypress' },
    // Phase E1-R4.3 迷蕨垂藤廊东侧幽溪浅湾 4 尾水墨溪鱼
    { x: 35485, y: 22668, angle: -0.18, speed: 28, size: 0.96, kind: 'jade',  phase: 0.5, fleeTimer: 0, jumpZ: 0, jumpVz: 0, minX: 34780, maxX: 36160, zone: 'corridor' },
    { x: 35745, y: 22592, angle: -0.32, speed: 32, size: 1.12, kind: 'koi',   phase: 1.9, fleeTimer: 0, jumpZ: 0, jumpVz: 0, minX: 34780, maxX: 36160, zone: 'corridor' },
    { x: 35865, y: 22562, angle:  2.75, speed: 30, size: 0.92, kind: 'jade',  phase: 3.6, fleeTimer: 0, jumpZ: 0, jumpVz: 0, minX: 34780, maxX: 36160, zone: 'corridor' },
    { x: 35995, y: 22505, angle: -0.40, speed: 29, size: 1.04, kind: 'jade',  phase: 5.1, fleeTimer: 0, jumpZ: 0, jumpVz: 0, minX: 34780, maxX: 36160, zone: 'corridor' },
    // Phase E1-R4.4 绯花古药台东翼高台清溪 4 尾锦鲤/翠鲦 + 蔓祠新月泉潭 2 尾游鱼
    { x: 47045, y: 23385, angle:  2.42, speed: 30, size: 1.14, kind: 'koi',   phase: 0.7, fleeTimer: 0, jumpZ: 0, jumpVz: 0, minX: 46380, maxX: 47580, zone: 'kapok' },
    { x: 47175, y: 23305, angle:  2.55, speed: 28, size: 0.96, kind: 'jade',  phase: 2.3, fleeTimer: 0, jumpZ: 0, jumpVz: 0, minX: 46380, maxX: 47580, zone: 'kapok' },
    { x: 46725, y: 23635, angle: -0.68, speed: 32, size: 1.08, kind: 'koi',   phase: 3.9, fleeTimer: 0, jumpZ: 0, jumpVz: 0, minX: 46380, maxX: 47580, zone: 'kapok' },
    { x: 46530, y: 23770, angle:  2.48, speed: 26, size: 0.92, kind: 'jade',  phase: 5.4, fleeTimer: 0, jumpZ: 0, jumpVz: 0, minX: 46380, maxX: 47580, zone: 'kapok' },
    { x: 38105, y: 25245, angle:  0.18, speed: 26, size: 1.04, kind: 'koi',   phase: 1.2, fleeTimer: 0, jumpZ: 0, jumpVz: 0, minX: 37920, maxX: 38390, zone: 'shrine' },
    { x: 38265, y: 25262, angle:  2.95, speed: 24, size: 0.92, kind: 'jade',  phase: 4.0, fleeTimer: 0, jumpZ: 0, jumpVz: 0, minX: 37920, maxX: 38390, zone: 'shrine' },
    // Phase E1-R4.5 幽菌毒瘴渊马蹄水壕 4 尾盲渊淡青异鱼
    { x: 44175, y: 29240, angle:  0.85, speed: 26, size: 0.98, kind: 'abyss', phase: 0.6, fleeTimer: 0, jumpZ: 0, jumpVz: 0, minX: 43340, maxX: 44310, zone: 'abyss' },
    { x: 44245, y: 29445, angle:  1.95, speed: 28, size: 1.08, kind: 'abyss', phase: 2.1, fleeTimer: 0, jumpZ: 0, jumpVz: 0, minX: 43340, maxX: 44310, zone: 'abyss' },
    { x: 43905, y: 29665, angle:  3.05, speed: 25, size: 0.94, kind: 'abyss', phase: 3.7, fleeTimer: 0, jumpZ: 0, jumpVz: 0, minX: 43340, maxX: 44310, zone: 'abyss' },
    { x: 43610, y: 29645, angle: -2.65, speed: 27, size: 1.02, kind: 'abyss', phase: 5.0, fleeTimer: 0, jumpZ: 0, jumpVz: 0, minX: 43340, maxX: 44310, zone: 'abyss' },
  ];

  function spawnWaterRipple(wx, wy, maxR = 44, life = 0.85, color = '226, 252, 246') {
    if (!Number.isFinite(wx) || !Number.isFinite(wy)) return;
    waterRipples.push({ x: wx, y: wy, z: heightCache.sampleZ(wx, wy), r: 5, maxR, life, maxLife: life, color });
    if (waterRipples.length > 52) waterRipples.shift();
  }

  function startleFishNear(wx, wy, radius = 165, jump = false) {
    for (let i = 0; i < motherBayFish.length; i++) {
      const f = motherBayFish[i];
      const d = Math.hypot(f.x - wx, f.y - wy);
      if (d < radius) {
        f.angle = Math.atan2(f.y - wy, f.x - wx) + (Math.random() - 0.5) * 0.55;
        f.fleeTimer = Math.max(f.fleeTimer, 1.55);
        if (jump && f.jumpZ <= 0.1) {
          f.jumpZ = 1.0;
          f.jumpVz = 115 + Math.random() * 48;
          spawnWaterRipple(f.x, f.y, 40, 0.78, '244, 254, 250');
        }
      }
    }
  }

  function triggerWaterSlash(wx, wy, angle, heavy = false) {
    const s0 = sampleSurfaceAt(wx, wy, { includeMacroRivers: false });
    const fx = wx + Math.cos(angle) * 64;
    const fy = wy + Math.sin(angle) * 52;
    const s1 = sampleSurfaceAt(fx, fy, { includeMacroRivers: false });
    if (s0.waterSignedDist > 12 && s1.waterSignedDist > 6) return false;
    const spd = heavy ? 300 : 230;
    const zHere = heightCache.sampleZ(fx, fy);
    waterSlashWaves.push({
      x: wx + Math.cos(angle) * 26,
      y: wy + Math.sin(angle) * 20,
      z: zHere,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd * 0.76,
      angle,
      life: heavy ? 0.68 : 0.48,
      maxLife: heavy ? 0.68 : 0.48,
      r: heavy ? 46 : 32,
    });
    if (waterSlashWaves.length > 10) waterSlashWaves.shift();
    spawnWaterRipple(wx + Math.cos(angle) * 34, wy + Math.sin(angle) * 26, heavy ? 86 : 58, 1.02, '232, 254, 248');
    startleFishNear(fx, fy, heavy ? 220 : 165, true);
    for (let i = 0; i < scenicFlora.length; i++) {
      const fl = scenicFlora[i];
      if (fl.type === 'rainforest_lotus' && Math.hypot(fl.x - fx, fl.y - fy) < 135) {
        spawnWaterRipple(fl.x, fl.y, 46, 0.9, '218, 252, 244');
      }
    }
    return true;
  }

  function triggerPebbleWaterSplash(wx, wy) {
    const sf = sampleSurfaceAt(wx, wy, { includeMacroRivers: false });
    if (sf.onBridge || sf.waterSignedDist > 4) return false;
    spawnWaterRipple(wx, wy, 64, 1.0, '234, 254, 248');
    spawnWaterRipple(wx, wy, 36, 0.72, '246, 255, 252');
    startleFishNear(wx, wy, 195, true);
    return true;
  }

  const ambientParticles = [];
  for (let i = 0; i < 56; i++) {
    ambientParticles.push({
      ox: ((i * 397) % 1640) - 820,
      oy: ((i * 251) % 980) - 490,
      phase: i * 1.43,
      speed: 12 + (i % 5) * 5,
      r: 1.8 + (i % 3) * 0.9,
      rot: i * 0.7,
    });
  }

  function sliceFoliageNear(wx, wy, radius = 84, dirX = 1) {
    let count = 0;
    for (let i = 0; i < scenicFlora.length; i++) {
      const f = scenicFlora[i];
      if (f.type !== 'hanging_liana_curtain' || f.sliced) continue;
      if (Math.hypot(f.x - wx, (f.y - wy) * 1.35) <= radius) {
        f.sliced = true;
        f.regrowTimer = 26;
        count += 1;
        for (let k = 0; k < 8; k++) {
          const ang = (k / 8) * Math.PI * 2 + Math.random() * 0.4;
          slicedBurstParticles.push({
            x: f.x + (Math.random() - 0.5) * 36,
            y: f.y - f.terrainZ * CLIFF_H - 48 + (Math.random() - 0.5) * 32,
            vx: dirX * (45 + Math.random() * 95) + Math.cos(ang) * 40,
            vy: -35 - Math.random() * 65,
            rot: Math.random() * Math.PI * 2,
            vrot: (Math.random() - 0.5) * 8,
            life: 0.95 + Math.random() * 0.45,
            maxLife: 1.4,
            col: k % 2 === 0 ? '#4cb874' : '#7ae296',
          });
        }
      }
    }
    return count;
  }

  function update(dt, { hero = null, time = 0, onWaterSplash = null } = {}) {
    if (!Number.isFinite(dt) || dt <= 0) return;

    heroWadeRippleCd = Math.max(0, heroWadeRippleCd - dt);
    if (hero && Number.isFinite(hero.x) && Number.isFinite(hero.y)) {
      const sf = sampleSurfaceAt(hero.x, hero.y, { includeMacroRivers: false });
      const speed = Math.hypot(hero.vx || 0, hero.vy || 0);
      const isDashing = (hero.dashTimer || 0) > 0;
      if (!sf.onBridge && sf.waterSignedDist <= 0) {
        if ((speed > 26 || isDashing) && heroWadeRippleCd <= 0) {
          heroWadeRippleCd = isDashing ? 0.08 : (speed > 180 ? 0.18 : 0.28);
          spawnWaterRipple(
            hero.x,
            hero.y + 2,
            isDashing ? 58 : (speed > 180 ? 44 : 32),
            isDashing ? 0.85 : 0.72,
            isDashing ? '236, 255, 250' : '216, 248, 242',
          );
          startleFishNear(hero.x, hero.y, isDashing ? 185 : 125, isDashing);
          if (isDashing) onWaterSplash?.(hero.x);
        }
      }
    }

    for (let i = 0; i < motherBayFish.length; i++) {
      const f = motherBayFish[i];
      if (f.fleeTimer > 0) f.fleeTimer = Math.max(0, f.fleeTimer - dt);
      if (f.jumpZ > 0 || f.jumpVz !== 0) {
        f.jumpZ += f.jumpVz * dt;
        f.jumpVz -= 420 * dt;
        if (f.jumpZ <= 0) {
          f.jumpZ = 0;
          f.jumpVz = 0;
          spawnWaterRipple(f.x, f.y, 38, 0.75, '232, 254, 248');
        }
      }
      const spd = f.speed * (f.fleeTimer > 0 ? 2.5 : 1.0);
      f.angle += Math.sin(time * 0.9 + f.phase) * 0.45 * dt;
      const nx = f.x + Math.cos(f.angle) * spd * dt;
      const ny = f.y + Math.sin(f.angle) * spd * dt;
      const nSf = sampleSurfaceAt(nx, ny, { includeMacroRivers: false });
      if (nSf.waterSignedDist <= -18 && nx >= (f.minX || 39920) && nx <= (f.maxX || 41320)) {
        f.x = nx;
        f.y = ny;
      } else {
        f.angle += 1.45 + (i % 2 === 0 ? 0.35 : -0.35);
      }
    }

    for (let i = waterRipples.length - 1; i >= 0; i--) {
      const rp = waterRipples[i];
      rp.life -= dt;
      const u = clamp(1 - rp.life / rp.maxLife, 0, 1);
      rp.r = 5 + (rp.maxR - 5) * (1 - Math.pow(1 - u, 2.2));
      if (rp.life <= 0) waterRipples.splice(i, 1);
    }
    for (let i = waterSlashWaves.length - 1; i >= 0; i--) {
      const wv = waterSlashWaves[i];
      wv.life -= dt;
      wv.x += wv.vx * dt;
      wv.y += wv.vy * dt;
      wv.vx *= Math.pow(0.28, dt);
      wv.vy *= Math.pow(0.28, dt);
      if (wv.life <= 0) waterSlashWaves.splice(i, 1);
    }
    for (let i = 0; i < scenicFlora.length; i++) {
      const f = scenicFlora[i];
      if (f.sliced && f.regrowTimer > 0) {
        f.regrowTimer = Math.max(0, f.regrowTimer - dt);
        if (f.regrowTimer <= 0) f.sliced = false;
      }
    }
    for (let i = slicedBurstParticles.length - 1; i >= 0; i--) {
      const p = slicedBurstParticles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 120 * dt;
      p.vx *= Math.pow(0.25, dt);
      p.rot += p.vrot * dt;
      if (p.life <= 0) slicedBurstParticles.splice(i, 1);
    }
  }

  /**
   * 实景地面层：变宽水墨有机溪流 + 擎天母木左右盘错分叉板根 + 古药台青石花毯 + 深渊多瓣有机水壕！
   */
  function drawGroundLayer(ctx, { viewRect, time = 0, renderMode = 'normal' }) {
    if (!viewRect) return;
    const isDomain = renderMode === 'ink_domain';
    const inRect = (x, sy, pad = 520) => (
      x >= viewRect.x1 - pad && x <= viewRect.x2 + pad && sy >= viewRect.y1 - pad && sy <= viewRect.y2 + pad
    );

    // 1) Phase E1-R4.2 瀑源水杉谷 (34560, 19860)：Smooth-Min 连续 SDF 水墨清溪 + 游鱼 + 斜跨带护栏竹木吊脚栈桥 + 东北留白柔光！
    {
      const cx = 34560, cy = 19860, sy = cy - (-1.00) * CLIFF_H;
      if (inRect(cx, sy, 1280)) {
        ctx.save();

        // 1a) 东北 ~36% 留白缓坡柔染宣纸清光 + 根泉营火半岛干燥苔坪与 3 块自然半埋青石
        if (!isDomain) {
          fillSoftRadialEllipse(ctx, 35040, sy - 140, 390, 195, -0.08, [
            [0, 'rgba(234, 242, 222, 0.24)'],
            [0.62, 'rgba(224, 236, 214, 0.10)'],
            [1, 'rgba(224, 236, 214, 0)'],
          ]);
          // 西南观瀑烽高台微烘青苔基座
          const bSy = 20200 - (-1.00) * CLIFF_H;
          fillSoftRadialEllipse(ctx, 34200, bSy + 6, 175, 96, 0.12, [
            [0, 'rgba(42, 86, 58, 0.28)'],
            [0.65, 'rgba(46, 94, 64, 0.12)'],
            [1, 'rgba(46, 94, 64, 0)'],
          ]);
          // 根泉营火 (34560, 19860) 旁极克制的 3 块不规则青苔踏石
          ctx.fillStyle = 'rgba(72, 94, 82, 0.36)';
          ctx.strokeStyle = 'rgba(22, 38, 30, 0.26)';
          ctx.lineWidth = 1.0;
          for (const [ox, oy, sw, sh, rot] of [[-54, 18, 32, 14, -0.32], [44, -22, 28, 12, 0.18], [-12, 52, 30, 13, 0.10]]) {
            ctx.save(); ctx.translate(cx + ox, sy + oy); ctx.rotate(rot);
            ctx.beginPath(); ctx.roundRect(-sw * 0.5, -sh * 0.5, sw, sh, 6); ctx.fill(); ctx.stroke();
            ctx.restore();
          }
        }

        // 1b) Smooth-Min 连续 SDF 离屏水墨清溪（100% Render = Physics = Gate E3-d 同源！）
        const cwSp = !isDomain && spriteBank ? spriteBank.getRainforestCypressWater?.() : null;
        if (cwSp && cwSp.canvas) {
          ctx.drawImage(cwSp.canvas, cx - cwSp.ax, sy - cwSp.ay, cwSp.w, cwSp.h);

          // 顺流轻盈飘移的 10 缕飞白细水丝
          const cS = RAINFOREST_WATER_BY_ID.rf_cypress_creek.samples;
          ctx.save();
          ctx.strokeStyle = 'rgba(234, 255, 250, 0.36)';
          ctx.lineCap = 'round';
          for (let w = 0; w < 10; w++) {
            const uHead = (time * (0.062 + (w % 3) * 0.015) + w / 10) % 0.92;
            const i0 = clamp(Math.floor(uHead * (cS.length - 6)), 1, cS.length - 7);
            const lane = ((w % 3) - 1) * 0.24;
            const env = Math.sin(clamp(uHead / 0.92, 0, 1) * Math.PI);
            ctx.globalAlpha = env * 0.48;
            ctx.lineWidth = w % 2 === 0 ? 1.45 : 1.05;
            ctx.beginPath();
            for (let k = 0; k < 5; k++) {
              const s = cS[i0 + k];
              const px = s.x + s.nx * s.hw * lane;
              const py = s.y - (-1.00) * CLIFF_H + s.ny * s.hw * lane;
              if (k === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.stroke();
          }
          ctx.restore();

          // 东侧浅滩湾天光柔倒影
          const shoalSy = 20115 - (-1.00) * CLIFF_H;
          fillSoftRadialEllipse(ctx, 35005, shoalSy, 210, 68, 0.14, [
            [0, 'rgba(246, 252, 236, 0.22)'],
            [0.58, 'rgba(148, 240, 228, 0.11)'],
            [1, 'rgba(148, 240, 228, 0)'],
          ]);

          // 水杉谷清溪 5 尾水墨游鱼
          for (let fi = 0; fi < motherBayFish.length; fi++) {
            const f = motherBayFish[fi];
            if (f.zone !== 'cypress') continue;
            const fsy = f.y - (-1.00) * CLIFF_H - f.jumpZ;
            const tailWag = Math.sin(time * (f.fleeTimer > 0 ? 15 : 6.5) + f.phase) * 0.34;
            ctx.save();
            ctx.translate(f.x, fsy);
            ctx.fillStyle = 'rgba(10, 38, 42, 0.24)';
            ctx.beginPath(); ctx.ellipse(2, 4 + f.jumpZ * 0.7, 9 * f.size, 3.6 * f.size, f.angle, 0, Math.PI * 2); ctx.fill();
            ctx.rotate(f.angle);
            ctx.scale(f.size, f.size);
            ctx.fillStyle = f.kind === 'koi' ? 'rgba(218, 92, 58, 0.84)' : 'rgba(54, 108, 102, 0.78)';
            ctx.beginPath();
            ctx.moveTo(9.5, 0);
            ctx.quadraticCurveTo(3, -3.8, -5.5, -1.2);
            ctx.lineTo(-10.5, -3.5 + tailWag * 5);
            ctx.lineTo(-8.2, 0);
            ctx.lineTo(-10.5, 3.5 + tailWag * 5);
            ctx.lineTo(-5.5, 1.2);
            ctx.quadraticCurveTo(3, 3.8, 9.5, 0);
            ctx.closePath();
            ctx.fill();
            if (f.kind === 'koi') {
              ctx.fillStyle = 'rgba(252, 240, 224, 0.78)';
              ctx.beginPath(); ctx.ellipse(1.5, -0.4, 3.2, 1.6, 0, 0, Math.PI * 2); ctx.fill();
            }
            ctx.restore();
          }
        } else {
          drawRegisteredWaterRibbon(ctx, RAINFOREST_WATER_BY_ID.rf_cypress_creek, { time, isDomain });
        }

        // 1c) Phase E1-R4.2b 真 2.5D 立体斜跨竹木吊脚栈桥（垂直向下入水竹桩 + 朝下投水阴影 + 桥身侧缘厚度 + 背侧竹栏；前侧青竹栏在 collectDepthDrawables 独立 Y 排序遮挡主角靴踝！）
        {
          const fb = RAINFOREST_CROSSINGS[0];
          const bx = fb.cx;
          const by = fb.cy - fb.zRef * CLIFF_H;
          const hl = fb.halfLen;
          const hw = fb.halfW;
          const ux = Math.cos(fb.angle);
          const uy = Math.sin(fb.angle);
          let fx = -uy;
          let fy = ux;
          if (fy < 0) { fx = -fx; fy = -fy; }
          const pt = (t, s, lift = 0) => ({
            x: bx + ux * t + fx * s,
            y: by + uy * t + fy * s - lift,
          });
          const drawQuad = (p0, p1, p2, p3) => {
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.lineTo(p3.x, p3.y);
            ctx.closePath();
          };

          // (i) 正确朝下 (+Y) 投射在水面上的桥体柔影
          if (!isDomain) {
            const shOffX = 4;
            const shDrop = 19;
            const s0 = pt(-hl + 4, -hw, -shDrop);
            const s1 = pt( hl - 4, -hw, -shDrop);
            const s2 = pt( hl - 4,  hw, -shDrop);
            const s3 = pt(-hl + 4,  hw, -shDrop);
            ctx.fillStyle = 'rgba(8, 30, 28, 0.34)';
            drawQuad(
              { x: s0.x + shOffX, y: s0.y },
              { x: s1.x + shOffX, y: s1.y },
              { x: s2.x + shOffX, y: s2.y },
              { x: s3.x + shOffX, y: s3.y },
            );
            ctx.fill();
          }

          // (ii) 垂直向下 (+Y) 扎入溪水的吊脚竹桩与水下横撑
          const stiltDrop = 24;
          const drawVerticalStilt = (tPos, sPos, dropPx, isFront) => {
            const top = pt(tPos, sPos, -5);
            const bot = { x: top.x, y: top.y + dropPx };
            if (!isDomain) {
              const rW = (isFront ? 9.5 : 7.5) + Math.sin(time * 1.8 + tPos * 0.1) * 1.2;
              ctx.strokeStyle = `rgba(224, 254, 248, ${isFront ? '0.44' : '0.26'})`;
              ctx.lineWidth = 1.0;
              ctx.beginPath(); ctx.ellipse(bot.x, bot.y, rW, rW * 0.38, 0, 0, Math.PI * 2); ctx.stroke();
              ctx.fillStyle = 'rgba(8, 30, 28, 0.34)';
              ctx.beginPath(); ctx.ellipse(bot.x + 2, bot.y + 1.5, 6.5, 2.8, 0, 0, Math.PI * 2); ctx.fill();
            }
            const pw = isFront ? 3.4 : 2.7;
            const sg = ctx.createLinearGradient(top.x - pw, top.y, top.x + pw, bot.y);
            if (isDomain) {
              sg.addColorStop(0, '#22201e'); sg.addColorStop(1, '#181614');
            } else {
              sg.addColorStop(0, '#6a533c');
              sg.addColorStop(0.55, '#473626');
              sg.addColorStop(0.85, '#2b3228');
              sg.addColorStop(1, 'rgba(20, 48, 44, 0.72)');
            }
            ctx.fillStyle = sg;
            ctx.beginPath();
            ctx.moveTo(top.x - pw, top.y);
            ctx.lineTo(top.x + pw, top.y);
            ctx.lineTo(bot.x + pw * 0.86, bot.y);
            ctx.lineTo(bot.x - pw * 0.86, bot.y);
            ctx.closePath();
            ctx.fill();
            if (!isDomain) {
              ctx.strokeStyle = 'rgba(20, 16, 12, 0.58)';
              ctx.lineWidth = 0.9;
              ctx.stroke();
              ctx.strokeStyle = 'rgba(186, 164, 126, 0.32)';
              ctx.beginPath();
              ctx.moveTo(top.x - pw + 0.6, top.y + dropPx * 0.42);
              ctx.lineTo(top.x + pw - 0.6, top.y + dropPx * 0.42);
              ctx.stroke();
            }
          };

          for (const tp of [-44, 12, 52]) drawVerticalStilt(tp, -hw + 5, 19, false);
          const frontStilts = [-56, -18, 18, 56];
          if (!isDomain) {
            const bA = pt(-56, hw - 3, -15);
            const bB = pt( 56, hw - 3, -15);
            ctx.strokeStyle = '#483828';
            ctx.lineWidth = 3.2;
            ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(bA.x, bA.y); ctx.lineTo(bB.x, bB.y); ctx.stroke();
          }
          for (let si = 0; si < frontStilts.length; si++) {
            drawVerticalStilt(frontStilts[si], hw - 3, stiltDrop, true);
          }

          // (iii) 两端桥头 3D 青苔石阶桥台（带朝下 6px 厚度立面）
          for (const [t0, t1] of [[-hl - 14, -hl + 2], [hl - 2, hl + 14]]) {
            const p0 = pt(t0, -hw + 1, 0);
            const p1 = pt(t1, -hw + 1, 0);
            const p2 = pt(t1,  hw - 1, 0);
            const p3 = pt(t0,  hw - 1, 0);
            const p2b = pt(t1,  hw - 1, -6);
            const p3b = pt(t0,  hw - 1, -6);
            const p1b = pt(t1, -hw + 1, -6);
            ctx.fillStyle = isDomain ? '#242220' : '#404e47';
            drawQuad(p3, p2, p2b, p3b);
            ctx.fill();
            if (t1 > 0) {
              drawQuad(p1, p2, p2b, p1b);
              ctx.fill();
            }
            ctx.fillStyle = isDomain ? '#383632' : '#6b7b70';
            ctx.strokeStyle = 'rgba(22, 34, 28, 0.50)';
            ctx.lineWidth = 0.95;
            drawQuad(p0, p1, p2, p3);
            ctx.fill();
            ctx.stroke();
            if (!isDomain) {
              const mid = pt((t0 + t1) * 0.5, -4, 0);
              ctx.fillStyle = 'rgba(72, 144, 88, 0.44)';
              ctx.beginPath(); ctx.ellipse(mid.x, mid.y, 8, 4.2, -0.4, 0, Math.PI * 2); ctx.fill();
            }
          }

          // (iv) 桥身前缘 3D 厚木托梁立面（沿 SE 侧垂直向下 9.5px）
          {
            const f0 = pt(-hl + 1, hw, 0);
            const f1 = pt( hl - 1, hw, 0);
            const f1b = pt( hl - 1, hw, -9.5);
            const f0b = pt(-hl + 1, hw, -9.5);
            const beamG = ctx.createLinearGradient(f0.x, f0.y, f0b.x, f0b.y);
            if (isDomain) {
              beamG.addColorStop(0, '#262422'); beamG.addColorStop(1, '#181614');
            } else {
              beamG.addColorStop(0, '#4f3d2b');
              beamG.addColorStop(0.55, '#3b2d20');
              beamG.addColorStop(1, '#261d15');
            }
            ctx.fillStyle = beamG;
            drawQuad(f0, f1, f1b, f0b);
            ctx.fill();
            ctx.strokeStyle = 'rgba(18, 14, 10, 0.65)';
            ctx.lineWidth = 1.0;
            ctx.stroke();
          }

          // (v) 13 根手绘 2.5D 老木竹桥板（顶面木纹 + SE 端头 4.5px 截面厚度）
          for (let p = -6; p <= 6; p++) {
            const tc = p * 12.2;
            const j = ((p * 17) % 3) - 1;
            const halfP = 5.1;
            const sBack = -hw + 1 + j * 0.5;
            const sFront = hw - 0.5 + j * 0.5;
            const a0 = pt(tc - halfP, sBack, 0);
            const a1 = pt(tc + halfP, sBack, 0);
            const a2 = pt(tc + halfP, sFront, 0);
            const a3 = pt(tc - halfP, sFront, 0);

            if (!isDomain) {
              const a2b = pt(tc + halfP, sFront, -4.5);
              const a3b = pt(tc - halfP, sFront, -4.5);
              ctx.fillStyle = p % 2 === 0 ? '#4d3b29' : '#3f3021';
              drawQuad(a3, a2, a2b, a3b);
              ctx.fill();
            }
            ctx.fillStyle = isDomain ? '#32302c' : (p % 2 === 0 ? '#7c6446' : '#6a543b');
            ctx.strokeStyle = 'rgba(26, 20, 14, 0.58)';
            ctx.lineWidth = 0.95;
            drawQuad(a0, a1, a2, a3);
            ctx.fill();
            ctx.stroke();
            if (!isDomain) {
              const h0 = pt(tc - 1.5, sBack + 3, 0);
              const h1 = pt(tc - 1.5, sFront - 3, 0);
              ctx.strokeStyle = 'rgba(214, 190, 146, 0.28)';
              ctx.lineWidth = 1.5;
              ctx.beginPath(); ctx.moveTo(h0.x, h0.y); ctx.lineTo(h1.x, h1.y); ctx.stroke();
            }
          }

          // (vi) 后侧 (NW) 青竹护栏（垂直向上立柱 23px + 双层横竹竿，位于主角身后！）
          const postTs = [-78, -39, 0, 39, 78];
          const backS = -hw + 2;
          for (const [liftH, lw] of [[10, 2.4], [20, 3.8]]) {
            const rA = pt(-hl + 3, backS, liftH);
            const rB = pt( hl - 3, backS, liftH);
            ctx.strokeStyle = isDomain ? '#242220' : '#254c33';
            ctx.lineWidth = lw;
            ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(rA.x, rA.y); ctx.lineTo(rB.x, rB.y); ctx.stroke();
            if (!isDomain) {
              ctx.strokeStyle = 'rgba(138, 196, 128, 0.44)';
              ctx.lineWidth = lw * 0.34;
              ctx.beginPath(); ctx.moveTo(rA.x, rA.y - 0.8); ctx.lineTo(rB.x, rB.y - 0.8); ctx.stroke();
            }
          }
          for (let pi = 0; pi < postTs.length; pi++) {
            const pBot = pt(postTs[pi], backS, 0);
            const pTop = pt(postTs[pi], backS, 23);
            ctx.strokeStyle = isDomain ? '#1e1c1a' : '#2c583b';
            ctx.lineWidth = 4.2;
            ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(pBot.x, pBot.y); ctx.lineTo(pTop.x, pTop.y); ctx.stroke();
            if (!isDomain) {
              ctx.strokeStyle = 'rgba(154, 210, 140, 0.46)';
              ctx.lineWidth = 1.2;
              ctx.beginPath(); ctx.moveTo(pBot.x - 1, pBot.y - 1); ctx.lineTo(pTop.x - 1, pTop.y + 1); ctx.stroke();
              ctx.fillStyle = '#9c8058';
              ctx.fillRect(pTop.x - 2.6, pTop.y + 2.2, 5.2, 2.2);
              ctx.fillRect(pBot.x - 2.4, pBot.y - 11.2, 4.8, 2.0);
            }
          }
        }
        ctx.restore();
      }
    }

    // 2) Phase E1-R4.3 迷蕨垂藤廊 (35450, 22450)：Smooth-Min 深黛幽溪 + 4 尾溪鱼 + 东北~30%留白柔光 + 弧弯 5 块天然青苔扁石渡口！
    {
      const cx = 35450, cy = 22450, sy = cy - (-1.00) * CLIFF_H;
      if (inRect(cx, sy, 1240)) {
        ctx.save();

        // 2a) 东偏北 ~30% 留白缓坡柔染宣纸清光 + 北壁残垣脚下幽深阴翳 + 西南潜蕨海柔苔底
        if (!isDomain) {
          fillSoftRadialEllipse(ctx, 35960, sy - 180, 360, 185, -0.10, [
            [0, 'rgba(232, 240, 220, 0.22)'],
            [0.62, 'rgba(222, 234, 212, 0.09)'],
            [1, 'rgba(222, 234, 212, 0)'],
          ]);
          fillSoftRadialEllipse(ctx, 35160, sy - 210, 380, 155, -0.14, [
            [0, 'rgba(24, 62, 42, 0.34)'],
            [0.62, 'rgba(30, 74, 50, 0.14)'],
            [1, 'rgba(30, 74, 50, 0)'],
          ]);
          fillSoftRadialEllipse(ctx, 35080, sy + 335, 290, 125, -0.08, [
            [0, 'rgba(28, 74, 48, 0.24)'],
            [0.65, 'rgba(34, 86, 56, 0.10)'],
            [1, 'rgba(34, 86, 56, 0)'],
          ]);
        }

        // 2b) Smooth-Min 连续 SDF 离屏水墨深黛幽溪（100% Render = Physics = Gate E3-d 同源！）
        const flWSp = !isDomain && spriteBank ? spriteBank.getRainforestCorridorWater?.() : null;
        if (flWSp && flWSp.canvas) {
          ctx.drawImage(flWSp.canvas, cx - flWSp.ax, sy - flWSp.ay, flWSp.w, flWSp.h);

          // 顺流轻盈飘移的 9 缕飞白细水丝
          const fS = RAINFOREST_WATER_BY_ID.rf_corridor_stream.samples;
          ctx.save();
          ctx.strokeStyle = 'rgba(228, 254, 248, 0.34)';
          ctx.lineCap = 'round';
          for (let w = 0; w < 9; w++) {
            const uHead = (time * (0.056 + (w % 3) * 0.014) + w / 9) % 0.92;
            const i0 = clamp(Math.floor(uHead * (fS.length - 6)), 1, fS.length - 7);
            const lane = ((w % 3) - 1) * 0.22;
            const env = Math.sin(clamp(uHead / 0.92, 0, 1) * Math.PI);
            ctx.globalAlpha = env * 0.44;
            ctx.lineWidth = w % 2 === 0 ? 1.4 : 1.0;
            ctx.beginPath();
            for (let k = 0; k < 5; k++) {
              const s = fS[i0 + k];
              const px = s.x + s.nx * s.hw * lane;
              const py = s.y - (-1.00) * CLIFF_H + s.ny * s.hw * lane;
              if (k === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.stroke();
          }
          ctx.restore();

          // 东侧浅湾柔和天光倒影
          const baySy = 22575 - (-1.00) * CLIFF_H;
          fillSoftRadialEllipse(ctx, 35815, baySy, 165, 58, -0.22, [
            [0, 'rgba(240, 250, 232, 0.20)'],
            [0.58, 'rgba(134, 228, 218, 0.10)'],
            [1, 'rgba(134, 228, 218, 0)'],
          ]);

          // 幽溪东湾 4 尾水墨游鱼
          for (let fi = 0; fi < motherBayFish.length; fi++) {
            const f = motherBayFish[fi];
            if (f.zone !== 'corridor') continue;
            const fsy = f.y - (-1.00) * CLIFF_H - f.jumpZ;
            const tailWag = Math.sin(time * (f.fleeTimer > 0 ? 15 : 6.5) + f.phase) * 0.34;
            ctx.save();
            ctx.translate(f.x, fsy);
            ctx.fillStyle = 'rgba(10, 36, 40, 0.24)';
            ctx.beginPath(); ctx.ellipse(2, 4 + f.jumpZ * 0.7, 9 * f.size, 3.6 * f.size, f.angle, 0, Math.PI * 2); ctx.fill();
            ctx.rotate(f.angle);
            ctx.scale(f.size, f.size);
            ctx.fillStyle = f.kind === 'koi' ? 'rgba(218, 92, 58, 0.84)' : 'rgba(54, 108, 102, 0.78)';
            ctx.beginPath();
            ctx.moveTo(9.5, 0);
            ctx.quadraticCurveTo(3, -3.8, -5.5, -1.2);
            ctx.lineTo(-10.5, -3.5 + tailWag * 5);
            ctx.lineTo(-8.2, 0);
            ctx.lineTo(-10.5, 3.5 + tailWag * 5);
            ctx.lineTo(-5.5, 1.2);
            ctx.quadraticCurveTo(3, 3.8, 9.5, 0);
            ctx.closePath();
            ctx.fill();
            if (f.kind === 'koi') {
              ctx.fillStyle = 'rgba(252, 240, 224, 0.78)';
              ctx.beginPath(); ctx.ellipse(1.5, -0.4, 3.2, 1.6, 0, 0, Math.PI * 2); ctx.fill();
            }
            ctx.restore();
          }
        } else {
          drawRegisteredWaterRibbon(ctx, RAINFOREST_WATER_BY_ID.rf_corridor_stream, { time, isDomain });
        }

        // 2c) 单条自然弧弯 5 块天然青苔扁石渡口（100% 读取 surfaceTruth.js rf_corridor_stones！）
        const stSpec = RAINFOREST_CROSSINGS[1];
        if (stSpec && stSpec.stones) {
          for (let si = 0; si < stSpec.stones.length; si++) {
            const st = stSpec.stones[si];
            const stSy = st.y - stSpec.zRef * CLIFF_H;
            const rot = st.rot || 0.12;
            const { rx, ry } = st;
            ctx.save();
            ctx.translate(st.x, stSy);
            ctx.rotate(rot);
            if (!isDomain) {
              ctx.strokeStyle = 'rgba(220, 252, 246, 0.34)';
              ctx.lineWidth = 1.05;
              ctx.beginPath(); ctx.ellipse(0, 2, rx + 5.0, ry + 3.0, 0, 0, Math.PI * 2); ctx.stroke();
              ctx.fillStyle = 'rgba(10, 36, 38, 0.36)';
              ctx.beginPath(); ctx.ellipse(2, 4.2, rx * 1.02, ry * 0.96, 0, 0, Math.PI * 2); ctx.fill();
            }
            if (!isDomain && paintWetStone(ctx, 0, 0, rx, ry, si % 2)) {
              ctx.restore();
              continue;
            }
            ctx.fillStyle = isDomain ? '#dad4c6' : (si % 2 === 0 ? '#748278' : '#808678');
            ctx.beginPath();
            ctx.moveTo(-rx, 1.4);
            ctx.lineTo(-rx * 0.62, -ry * 0.86);
            ctx.lineTo(rx * 0.44, -ry * 0.96);
            ctx.lineTo(rx * 0.98, -ry * 0.12);
            ctx.lineTo(rx * 0.68, ry * 0.90);
            ctx.lineTo(-rx * 0.48, ry * 0.86);
            ctx.closePath();
            ctx.fill();
            if (!isDomain) {
              ctx.strokeStyle = 'rgba(22, 36, 30, 0.44)';
              ctx.lineWidth = 0.95;
              ctx.stroke();
              ctx.fillStyle = 'rgba(202, 212, 192, 0.34)';
              ctx.beginPath(); ctx.ellipse(-rx * 0.16, -ry * 0.18, rx * 0.48, ry * 0.40, -0.1, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = 'rgba(60, 132, 80, 0.48)';
              ctx.beginPath(); ctx.ellipse(rx * 0.42, ry * 0.22, rx * 0.28, ry * 0.28, 0.2, 0, Math.PI * 2); ctx.fill();
            }
            ctx.restore();
          }
        }
        ctx.restore();
      }
    }

    // 3) Phase E1-R4.1b 擎天母木心 (40600, 23600)：宋元「一角半边」边角构图实景地面层
    //    左上偏置深暗苔丘 + 根岩清泉细流 + SW→E 斜穿活水镜面浅湾 + 单条斜弯青苔汀步石 + 东北大片留白 + 东南压角落瓣！
    {
      const cx = 40600, cy = 23600, sy = cy - (-1.00) * CLIFF_H;
      if (inRect(cx, sy, 1180)) {
        ctx.save();
        const mX = MOTHER_TREE_ANCHOR.x;
        const mSy = MOTHER_TREE_ANCHOR.y - (-1.00) * CLIFF_H;

        // 3a) 左上母树脚下柔焦覆苔暗丘（严格椭圆缩放渐变，彻底零切边！）
        if (!isDomain) {
          fillSoftRadialEllipse(ctx, mX - 18, mSy + 56, 320, 175, -0.18, [
            [0, 'rgba(32, 78, 52, 0.42)'],
            [0.55, 'rgba(42, 96, 64, 0.18)'],
            [1, 'rgba(42, 96, 64, 0)'],
          ]);

          // 东北大片留白区轻染一抹温润宣纸淡光（拉出「疏可走马」的空灵呼吸感，零硬边！）
          fillSoftRadialEllipse(ctx, 41020, sy - 160, 440, 220, -0.10, [
            [0, 'rgba(232, 238, 214, 0.22)'],
            [0.62, 'rgba(224, 234, 210, 0.09)'],
            [1, 'rgba(224, 234, 210, 0)'],
          ]);

          // 建木根火 (40600, 23600) 旁极克制的 4 块不规则半埋青苔踏石（彻底废除工整圆环石板！）
          ctx.fillStyle = 'rgba(72, 94, 82, 0.38)';
          ctx.strokeStyle = 'rgba(22, 38, 30, 0.28)';
          ctx.lineWidth = 1.0;
          for (const [ox, oy, sw, sh, rot] of [[-58, -14, 34, 15, -0.26], [-18, 44, 30, 13, 0.14], [46, -24, 26, 12, 0.20], [54, 28, 32, 14, -0.16]]) {
            ctx.save(); ctx.translate(cx + ox, sy + oy); ctx.rotate(rot);
            ctx.beginPath(); ctx.roundRect(-sw * 0.5, -sh * 0.5, sw, sh, 6); ctx.fill(); ctx.stroke();
            ctx.restore();
          }
        }

        // 3b) Smooth-Min 连续 SDF 离屏水墨活水浅湾（100% 零 T 字硬角、零卡纸色带、浅滩透卵石与深泓石青自然分层！）
        const mwSp = !isDomain && spriteBank ? spriteBank.getRainforestMotherWater?.() : null;
        if (mwSp && mwSp.canvas) {
          ctx.drawImage(mwSp.canvas, cx - mwSp.ax, sy - mwSp.ay, mwSp.w, mwSp.h);
          const hx = 40304;
          const hy = 23524 - (-1.00) * CLIFF_H;
          const rBub = 8 + ((time * 13) % 16);
          ctx.strokeStyle = `rgba(232, 255, 250, ${((1 - (rBub - 8) / 16) * 0.46).toFixed(3)})`;
          ctx.lineWidth = 1.05;
          ctx.beginPath(); ctx.ellipse(hx + 2, hy + 4, rBub, rBub * 0.45, 0, 0, Math.PI * 2); ctx.stroke();

          const bayS = RAINFOREST_WATER_BY_ID.rf_mother_pool.samples;
          ctx.save();
          ctx.strokeStyle = 'rgba(232, 255, 250, 0.34)';
          ctx.lineCap = 'round';
          for (let w = 0; w < 10; w++) {
            const uHead = (time * (0.055 + (w % 3) * 0.014) + w / 10) % 0.92;
            const i0 = clamp(Math.floor(uHead * (bayS.length - 6)), 1, bayS.length - 7);
            const lane = ((w % 3) - 1) * 0.24;
            const env = Math.sin(clamp(uHead / 0.92, 0, 1) * Math.PI);
            ctx.globalAlpha = env * 0.46;
            ctx.lineWidth = w % 2 === 0 ? 1.45 : 1.05;
            ctx.beginPath();
            for (let k = 0; k < 5; k++) {
              const s = bayS[i0 + k];
              const px = s.x + s.nx * s.hw * lane;
              const py = s.y - (-1.00) * CLIFF_H + s.ny * s.hw * lane;
              if (k === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.stroke();
          }
          ctx.restore();

          for (let fi = 0; fi < motherBayFish.length; fi++) {
            const f = motherBayFish[fi];
            if (f.zone) continue;
            const fsy = f.y - (-1.00) * CLIFF_H - f.jumpZ;
            const tailWag = Math.sin(time * (f.fleeTimer > 0 ? 15 : 6.5) + f.phase) * 0.34;
            ctx.save();
            ctx.translate(f.x, fsy);
            ctx.fillStyle = 'rgba(10, 38, 42, 0.26)';
            ctx.beginPath(); ctx.ellipse(2, 4 + f.jumpZ * 0.7, 9 * f.size, 3.6 * f.size, f.angle, 0, Math.PI * 2); ctx.fill();
            ctx.rotate(f.angle);
            ctx.scale(f.size, f.size);
            ctx.fillStyle = f.kind === 'koi' ? 'rgba(218, 92, 58, 0.84)' : 'rgba(54, 108, 102, 0.78)';
            ctx.beginPath();
            ctx.moveTo(9.5, 0);
            ctx.quadraticCurveTo(3, -3.8, -5.5, -1.2);
            ctx.lineTo(-10.5, -3.5 + tailWag * 5);
            ctx.lineTo(-8.2, 0);
            ctx.lineTo(-10.5, 3.5 + tailWag * 5);
            ctx.lineTo(-5.5, 1.2);
            ctx.quadraticCurveTo(3, 3.8, 9.5, 0);
            ctx.closePath();
            ctx.fill();
            if (f.kind === 'koi') {
              ctx.fillStyle = 'rgba(252, 240, 224, 0.78)';
              ctx.beginPath(); ctx.ellipse(1.5, -0.4, 3.2, 1.6, 0, 0, Math.PI * 2); ctx.fill();
            }
            ctx.restore();
          }
        } else {
          drawCompositeWaterRibbons(
            ctx,
            [RAINFOREST_WATER_BY_ID.rf_mother_pool, RAINFOREST_WATER_BY_ID.rf_mother_spring],
            { time, isDomain },
          );
        }

        if (!isDomain) {
          // 宽阔浅湾镜面上的巨树斜枝淡影与柔和天光倒影（严格椭圆缩放，零硬边！）
          const baySy = 23810 - (-1.00) * CLIFF_H;
          fillSoftRadialEllipse(ctx, 40680, baySy, 235, 72, -0.18, [
            [0, 'rgba(248, 250, 230, 0.24)'],
            [0.55, 'rgba(148, 238, 226, 0.12)'],
            [1, 'rgba(148, 238, 226, 0)'],
          ]);

          // 漂浮于浅湾水面与横枝下方的疏落紫白/淡金落瓣（少量点缀，绝不铺成麻点！）
          for (let p = 0; p < 16; p++) {
            const px = 40320 + hashDet(p, 91) * 720;
            const py = sy - 95 + hashDet(p, 37) * 320;
            ctx.fillStyle = p % 2 === 0 ? 'rgba(218, 194, 252, 0.58)' : 'rgba(252, 232, 150, 0.62)';
            ctx.beginPath(); ctx.ellipse(px, py, 3.6, 1.7, p * 0.9, 0, Math.PI * 2); ctx.fill();
          }

          // 东南压角朱红木棉树下的一抹红花落瓣
          const kpSy = 23985 - (-1.00) * CLIFF_H;
          for (let p = 0; p < 14; p++) {
            const px = 41180 + (hashDet(p, 13.7) - 0.5) * 210;
            const py = kpSy + (hashDet(p, 29.3) - 0.5) * 95;
            ctx.fillStyle = p % 2 === 0 ? 'rgba(224, 58, 46, 0.72)' : 'rgba(246, 108, 72, 0.60)';
            ctx.beginPath(); ctx.ellipse(px, py, 3.8, 1.8, p * 0.6, 0, Math.PI * 2); ctx.fill();
          }
        }

        // 3c) 6 块天然不规则青苔扁石渡口（告别几何椭圆！清晰呈现干燥可踏石面 + 水石相接细漪！）
        for (let ci = 0; ci < RAINFOREST_CROSSINGS.length; ci++) {
          const cr = RAINFOREST_CROSSINGS[ci];
          if (cr.subRegion !== 'mother_tree_hub' || cr.kind !== 'stepping_stones') continue;
          for (let si = 0; si < cr.stones.length; si++) {
            const st = cr.stones[si];
            const stSy = st.y - cr.zRef * CLIFF_H;
            const rot = st.rot || 0.18;
            const { rx, ry } = st;
            ctx.save();
            ctx.translate(st.x, stSy);
            ctx.rotate(rot);
            if (!isDomain) {
              ctx.strokeStyle = 'rgba(224, 254, 248, 0.34)';
              ctx.lineWidth = 1.05;
              ctx.beginPath(); ctx.ellipse(0, 2, rx + 5.5, ry + 3.2, 0, 0, Math.PI * 2); ctx.stroke();
              ctx.fillStyle = 'rgba(10, 38, 40, 0.36)';
              ctx.beginPath(); ctx.ellipse(2, 4.5, rx * 1.02, ry * 0.96, 0, 0, Math.PI * 2); ctx.fill();
            }
            if (!isDomain && paintWetStone(ctx, 0, 0, rx, ry, si % 2)) {
              ctx.restore();
              continue;
            }
            ctx.fillStyle = isDomain ? '#dad4c6' : (si % 2 === 0 ? '#788479' : '#84887a');
            ctx.beginPath();
            ctx.moveTo(-rx, 1.5);
            ctx.lineTo(-rx * 0.62, -ry * 0.86);
            ctx.lineTo(rx * 0.44, -ry * 0.96);
            ctx.lineTo(rx * 0.98, -ry * 0.12);
            ctx.lineTo(rx * 0.68, ry * 0.90);
            ctx.lineTo(-rx * 0.48, ry * 0.86);
            ctx.closePath();
            ctx.fill();
            if (!isDomain) {
              ctx.strokeStyle = 'rgba(22, 36, 30, 0.44)';
              ctx.lineWidth = 0.95;
              ctx.stroke();
              ctx.fillStyle = 'rgba(204, 214, 194, 0.34)';
              ctx.beginPath(); ctx.ellipse(-rx * 0.16, -ry * 0.18, rx * 0.48, ry * 0.40, -0.1, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = 'rgba(62, 134, 82, 0.48)';
              ctx.beginPath(); ctx.ellipse(rx * 0.42, ry * 0.22, rx * 0.28, ry * 0.28, 0.2, 0, Math.PI * 2); ctx.fill();
            }
            ctx.restore();
          }
        }
        ctx.restore();
      }
    }

    // 4) Phase E1-R4.4 绯花古药台（东翼上林高台 47200,23600 z=-0.58 & 伴生下祠 38200,25050 z=-1.00）：
    //    Smooth-Min 东翼清溪 + 2.5D 古药青石板桥（带石栏）+ 自然青苔石径 + 飘落红瓣 + 东侧 ~35% 云岚高远留白 + 下祠新月古药泉潭！
    {
      // --- 4A. 东翼上林高台主景 (47200, 23600, z = -0.58) ---
      const cx = 47200, cy = 23600, zBase = -0.58, sy = cy - zBase * CLIFF_H;
      if (inRect(cx, sy, 1280)) {
        ctx.save();
        // 东侧与东南 ~35% 高远暖阳云岚留白光晕
        if (!isDomain) {
          fillSoftRadialEllipse(ctx, 47710, sy - 65, 380, 210, -0.06, [
            [0, 'rgba(252, 246, 224, 0.28)'],
            [0.62, 'rgba(244, 238, 214, 0.12)'],
            [1, 'rgba(244, 238, 214, 0)'],
          ]);
        }

        // Smooth-Min 连续 SDF 东翼高台清溪（100% Render = Physics = Gate E3-d 同源！）
        const kwSp = !isDomain && spriteBank ? spriteBank.getRainforestKapokWater?.() : null;
        if (kwSp && kwSp.canvas) {
          ctx.drawImage(kwSp.canvas, cx - kwSp.ax, sy - kwSp.ay, kwSp.w, kwSp.h);

          // 顺流飘移的 9 缕飞白水丝
          const kS = RAINFOREST_WATER_BY_ID.rf_kapok_stream.samples;
          ctx.save();
          ctx.strokeStyle = 'rgba(238, 255, 250, 0.36)';
          ctx.lineCap = 'round';
          for (let w = 0; w < 9; w++) {
            const uHead = (time * (0.058 + (w % 3) * 0.014) + w / 9) % 0.92;
            const i0 = clamp(Math.floor(uHead * (kS.length - 6)), 1, kS.length - 7);
            const lane = ((w % 3) - 1) * 0.22;
            const env = Math.sin(clamp(uHead / 0.92, 0, 1) * Math.PI);
            ctx.globalAlpha = env * 0.46;
            ctx.lineWidth = w % 2 === 0 ? 1.45 : 1.05;
            ctx.beginPath();
            for (let k = 0; k < 5; k++) {
              const s = kS[i0 + k];
              const px = s.x + s.nx * s.hw * lane;
              const py = s.y - zBase * CLIFF_H + s.ny * s.hw * lane;
              if (k === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.stroke();
          }
          ctx.restore();

          // 东溪 4 尾游鱼
          for (let fi = 0; fi < motherBayFish.length; fi++) {
            const f = motherBayFish[fi];
            if (f.zone !== 'kapok') continue;
            const fsy = f.y - zBase * CLIFF_H - f.jumpZ;
            const tailWag = Math.sin(time * (f.fleeTimer > 0 ? 15 : 6.5) + f.phase) * 0.34;
            ctx.save();
            ctx.translate(f.x, fsy);
            ctx.fillStyle = 'rgba(10, 38, 42, 0.24)';
            ctx.beginPath(); ctx.ellipse(2, 4 + f.jumpZ * 0.7, 9 * f.size, 3.6 * f.size, f.angle, 0, Math.PI * 2); ctx.fill();
            ctx.rotate(f.angle);
            ctx.scale(f.size, f.size);
            ctx.fillStyle = f.kind === 'koi' ? 'rgba(222, 92, 56, 0.86)' : 'rgba(54, 112, 104, 0.80)';
            ctx.beginPath();
            ctx.moveTo(9.5, 0); ctx.quadraticCurveTo(3, -3.8, -5.5, -1.2);
            ctx.lineTo(-10.5, -3.5 + tailWag * 5); ctx.lineTo(-8.2, 0); ctx.lineTo(-10.5, 3.5 + tailWag * 5);
            ctx.lineTo(-5.5, 1.2); ctx.quadraticCurveTo(3, 3.8, 9.5, 0); ctx.closePath(); ctx.fill();
            if (f.kind === 'koi') {
              ctx.fillStyle = 'rgba(252, 240, 224, 0.80)';
              ctx.beginPath(); ctx.ellipse(1.5, -0.4, 3.2, 1.6, 0, 0, Math.PI * 2); ctx.fill();
            }
            ctx.restore();
          }
        } else {
          drawRegisteredWaterRibbon(ctx, RAINFOREST_WATER_BY_ID.rf_kapok_stream, { time, isDomain });
        }

        // 2.5D 风化青石板古药桥（53° 斜跨东翼清溪，带入水石墩、朝下水影、石板侧缘厚度与背侧青苔低石栏；前侧石栏在 collectDepthDrawables 独立 Y 排序！）
        const kbr = RAINFOREST_CROSSINGS.find((cr) => cr.id === 'rf_kapok_stone_bridge');
        if (kbr) {
          const bx = kbr.cx;
          const by = kbr.cy - kbr.zRef * CLIFF_H;
          const hl = kbr.halfLen;
          const hw = kbr.halfW;
          const ux = Math.cos(kbr.angle);
          const uy = Math.sin(kbr.angle);
          let fx = -uy;
          let fy = ux;
          if (fy < 0) { fx = -fx; fy = -fy; }
          const pt = (t, s, lift = 0) => ({
            x: bx + ux * t + fx * s,
            y: by + uy * t + fy * s - lift,
          });
          const drawQuad = (p0, p1, p2, p3) => {
            ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.closePath();
          };

          // (i) 正确朝下 (+Y) 投射在水面的石桥柔影
          if (!isDomain) {
            const shDrop = 20;
            const s0 = pt(-hl + 6, -hw, -shDrop);
            const s1 = pt( hl - 6, -hw, -shDrop);
            const s2 = pt( hl - 6,  hw, -shDrop);
            const s3 = pt(-hl + 6,  hw, -shDrop);
            ctx.fillStyle = 'rgba(10, 32, 30, 0.34)';
            drawQuad({ x: s0.x + 5, y: s0.y }, { x: s1.x + 5, y: s1.y }, { x: s2.x + 5, y: s2.y }, { x: s3.x + 5, y: s3.y });
            ctx.fill();
          }

          // (ii) 垂直向下 (+Y) 扎入溪水的青石桥墩（前排 3 墩 + 墩脚入水白漪！）
          for (const tp of [-44, 0, 44]) {
            const top = pt(tp, hw - 4, -6);
            const drop = 24;
            const bot = { x: top.x, y: top.y + drop };
            if (!isDomain) {
              const rW = 13 + Math.sin(time * 1.7 + tp * 0.1) * 1.4;
              ctx.strokeStyle = 'rgba(226, 254, 248, 0.44)';
              ctx.lineWidth = 1.05;
              ctx.beginPath(); ctx.ellipse(bot.x, bot.y, rW, rW * 0.38, 0, 0, Math.PI * 2); ctx.stroke();
            }
            const pw = 7.2;
            const pg = ctx.createLinearGradient(top.x - pw, top.y, top.x + pw, bot.y);
            if (isDomain) { pg.addColorStop(0, '#262422'); pg.addColorStop(1, '#181614'); }
            else { pg.addColorStop(0, '#6a7870'); pg.addColorStop(0.6, '#44524b'); pg.addColorStop(1, 'rgba(24, 52, 48, 0.80)'); }
            ctx.fillStyle = pg;
            ctx.beginPath();
            ctx.moveTo(top.x - pw, top.y); ctx.lineTo(top.x + pw, top.y);
            ctx.lineTo(bot.x + pw * 0.92, bot.y); ctx.lineTo(bot.x - pw * 0.92, bot.y);
            ctx.closePath();
            ctx.fill();
            if (!isDomain) {
              ctx.strokeStyle = 'rgba(20, 28, 24, 0.55)'; ctx.lineWidth = 0.95; ctx.stroke();
            }
          }

          // (iii) 桥身前缘 3D 厚青石拱梁立面（11px 垂直立面厚度！）
          {
            const f0 = pt(-hl + 1, hw, 0);
            const f1 = pt( hl - 1, hw, 0);
            const f1b = pt( hl - 1, hw, -11);
            const f0b = pt(-hl + 1, hw, -11);
            const sg = ctx.createLinearGradient(f0.x, f0.y, f0b.x, f0b.y);
            if (isDomain) { sg.addColorStop(0, '#2c2a28'); sg.addColorStop(1, '#1a1816'); }
            else { sg.addColorStop(0, '#5a6860'); sg.addColorStop(0.55, '#3d4943'); sg.addColorStop(1, '#252f2b'); }
            ctx.fillStyle = sg;
            drawQuad(f0, f1, f1b, f0b);
            ctx.fill();
            ctx.strokeStyle = 'rgba(18, 26, 22, 0.60)'; ctx.lineWidth = 1.0; ctx.stroke();
          }

          // (iv) 9 块风化青石厚桥板（错落暖灰石面 + 缝间青苔 + 飘落红木棉瓣！）
          for (let p = -4; p <= 4; p++) {
            const tc = p * 20.6;
            const halfP = 9.6;
            const a0 = pt(tc - halfP, -hw + 1, 0);
            const a1 = pt(tc + halfP, -hw + 1, 0);
            const a2 = pt(tc + halfP,  hw - 1, 0);
            const a3 = pt(tc - halfP,  hw - 1, 0);
            ctx.fillStyle = isDomain ? '#383632' : (p % 2 === 0 ? '#858f85' : '#78847b');
            ctx.strokeStyle = 'rgba(26, 36, 30, 0.52)';
            ctx.lineWidth = 1.0;
            drawQuad(a0, a1, a2, a3);
            ctx.fill(); ctx.stroke();
            if (!isDomain) {
              const mid = pt(tc, (p % 2 === 0 ? -7 : 6), 0);
              ctx.fillStyle = 'rgba(218, 224, 206, 0.24)';
              ctx.beginPath(); ctx.ellipse(mid.x, mid.y, 7.5, 3.8, kbr.angle, 0, Math.PI * 2); ctx.fill();
              if (p === -2 || p === 1 || p === 3) {
                const mp = pt(tc - 3, hw - 6, 0);
                ctx.fillStyle = 'rgba(62, 134, 82, 0.42)';
                ctx.beginPath(); ctx.ellipse(mp.x, mp.y, 6, 3, 0.2, 0, Math.PI * 2); ctx.fill();
              }
            }
          }

          // (v) 后侧 (NW) 风化低矮青石雕栏（在地面层绘制，位于主角身后！）
          const postTs = [-88, -44, 0, 44, 88];
          const backS = -hw + 2;
          const rA = pt(-hl + 4, backS, 14);
          const rB = pt( hl - 4, backS, 14);
          ctx.strokeStyle = isDomain ? '#242220' : '#4a5850';
          ctx.lineWidth = 5.4;
          ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(rA.x, rA.y); ctx.lineTo(rB.x, rB.y); ctx.stroke();
          if (!isDomain) {
            ctx.strokeStyle = 'rgba(196, 208, 192, 0.42)';
            ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.moveTo(rA.x, rA.y - 1.5); ctx.lineTo(rB.x, rB.y - 1.5); ctx.stroke();
          }
          for (let pi = 0; pi < postTs.length; pi++) {
            const pBot = pt(postTs[pi], backS, 0);
            const pTop = pt(postTs[pi], backS, 19);
            ctx.strokeStyle = isDomain ? '#1e1c1a' : '#586860';
            ctx.lineWidth = 6.2;
            ctx.beginPath(); ctx.moveTo(pBot.x, pBot.y); ctx.lineTo(pTop.x, pTop.y); ctx.stroke();
            if (!isDomain) {
              ctx.fillStyle = '#8b998e';
              ctx.beginPath(); ctx.arc(pTop.x, pTop.y - 1, 3.6, 0, Math.PI * 2); ctx.fill();
            }
          }
        }

        // 废除旧版 14 块同心圆矩形石阵 -> 自然蜿蜒不规则风化青苔踏石径（连结古药石桥 -> 上林苔台界石 -> 东侧眺望坪！）
        const pathStones = [
          [46930, 23620, 24, 12,  0.32], [46995, 23635, 28, 13,  0.12], [47065, 23625, 26, 12, -0.10],
          [47135, 23612, 30, 14, -0.06], [47200, 23600, 40, 21,  0.04], [47285, 23620, 26, 12,  0.16],
          [47365, 23642, 24, 11,  0.22], [47228, 23518, 24, 11, -0.18],
        ];
        for (let si = 0; si < pathStones.length; si++) {
          const [sx, syW, rx, ry, rot] = pathStones[si];
          const sSy = syW - zBase * CLIFF_H;
          ctx.save();
          ctx.translate(sx, sSy);
          ctx.rotate(rot);
          ctx.fillStyle = isDomain ? 'rgba(34, 36, 34, 0.42)' : (si % 2 === 0 ? 'rgba(114, 128, 116, 0.56)' : 'rgba(126, 132, 118, 0.52)');
          ctx.strokeStyle = 'rgba(26, 38, 30, 0.34)';
          ctx.lineWidth = 0.95;
          ctx.beginPath();
          ctx.moveTo(-rx, 1); ctx.lineTo(-rx * 0.58, -ry * 0.86); ctx.lineTo(rx * 0.48, -ry * 0.94);
          ctx.lineTo(rx * 0.96, -ry * 0.08); ctx.lineTo(rx * 0.62, ry * 0.88); ctx.lineTo(-rx * 0.46, ry * 0.84);
          ctx.closePath();
          ctx.fill(); ctx.stroke();
          if (!isDomain) {
            ctx.fillStyle = 'rgba(64, 132, 82, 0.34)';
            ctx.beginPath(); ctx.ellipse(rx * 0.38, ry * 0.16, rx * 0.28, ry * 0.28, 0.2, 0, Math.PI * 2); ctx.fill();
          }
          ctx.restore();
        }

        // 漫地飘落岭南朱红木棉瓣与淡紫藤花瓣
        if (!isDomain) {
          for (let p = 0; p < 44; p++) {
            const px = cx + (hashDet(p * 1.7, cx * 0.01) - 0.5) * 980;
            const py = sy + (hashDet(p * 2.3, cy * 0.01) - 0.5) * 540;
            ctx.fillStyle = p % 3 === 0 ? 'rgba(226, 56, 46, 0.72)' : (p % 3 === 1 ? 'rgba(246, 112, 72, 0.64)' : 'rgba(214, 186, 244, 0.52)');
            ctx.beginPath(); ctx.ellipse(px, py, 4.2, 2.0, p * 0.7, 0, Math.PI * 2); ctx.fill();
          }
        }
        ctx.restore();
      }

      // --- 4B. 西南伴生下祠「翡翠古榕蔓祠」(38200, 25050, z = -1.00) ---
      const scx = 38200, scy = 25050, szBase = -1.00, ssy = scy - szBase * CLIFF_H;
      if (inRect(scx, ssy, 1180)) {
        ctx.save();
        // 东北 ~30% 留白柔光
        if (!isDomain) {
          fillSoftRadialEllipse(ctx, 38720, ssy - 210, 320, 175, -0.08, [
            [0, 'rgba(240, 244, 224, 0.22)'],
            [0.62, 'rgba(228, 236, 214, 0.09)'],
            [1, 'rgba(228, 236, 214, 0)'],
          ]);
        }

        // Smooth-Min 连续 SDF 西南新月古药泉潭（承托 2 朵真水王莲 + 半潜巨蟾！）
        const spSp = !isDomain && spriteBank ? spriteBank.getRainforestShrinePond?.() : null;
        if (spSp && spSp.canvas) {
          ctx.drawImage(spSp.canvas, scx - spSp.ax, ssy - spSp.ay, spSp.w, spSp.h);
          // 泉潭柔涟漪与 2 尾锦鲤/翠鲦
          const pSy = 25252 - szBase * CLIFF_H;
          for (let k = 0; k < 2; k++) {
            const ph = (time * 0.28 + k * 0.5) % 1;
            ctx.strokeStyle = `rgba(228, 254, 248, ${((1 - ph) * 0.30).toFixed(3)})`;
            ctx.lineWidth = 1.05;
            ctx.beginPath(); ctx.ellipse(38195, pSy, 24 + ph * 88, 10 + ph * 34, 0.08, 0, Math.PI * 2); ctx.stroke();
          }
          for (let fi = 0; fi < motherBayFish.length; fi++) {
            const f = motherBayFish[fi];
            if (f.zone !== 'shrine') continue;
            const fsy = f.y - szBase * CLIFF_H - f.jumpZ;
            const tailWag = Math.sin(time * (f.fleeTimer > 0 ? 15 : 6.5) + f.phase) * 0.34;
            ctx.save();
            ctx.translate(f.x, fsy);
            ctx.fillStyle = 'rgba(10, 36, 40, 0.24)';
            ctx.beginPath(); ctx.ellipse(2, 4 + f.jumpZ * 0.7, 8.5 * f.size, 3.4 * f.size, f.angle, 0, Math.PI * 2); ctx.fill();
            ctx.rotate(f.angle);
            ctx.scale(f.size, f.size);
            ctx.fillStyle = f.kind === 'koi' ? 'rgba(222, 92, 56, 0.84)' : 'rgba(54, 112, 104, 0.78)';
            ctx.beginPath();
            ctx.moveTo(9.5, 0); ctx.quadraticCurveTo(3, -3.8, -5.5, -1.2);
            ctx.lineTo(-10.5, -3.5 + tailWag * 5); ctx.lineTo(-8.2, 0); ctx.lineTo(-10.5, 3.5 + tailWag * 5);
            ctx.lineTo(-5.5, 1.2); ctx.quadraticCurveTo(3, 3.8, 9.5, 0); ctx.closePath(); ctx.fill();
            ctx.restore();
          }
        } else {
          drawRegisteredWaterRibbon(ctx, RAINFOREST_WATER_BY_ID.rf_shrine_pond, { time, isDomain });
        }

        // 零星风化青苔碎石与木棉红瓣（彻底告别圆环地砖阵！）
        if (!isDomain) {
          for (const [ox, oy, rx, ry, rot] of [[-95, -55, 24, 11, -0.22], [15, -35, 26, 12, 0.14], [125, -15, 22, 10, -0.10], [-35, 45, 24, 11, 0.18]]) {
            ctx.save(); ctx.translate(scx + ox, ssy + oy); ctx.rotate(rot);
            ctx.fillStyle = 'rgba(98, 114, 104, 0.42)';
            ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
          }
          for (let p = 0; p < 28; p++) {
            const px = scx + (hashDet(p * 1.9, scx * 0.01) - 0.5) * 760;
            const py = ssy + (hashDet(p * 2.7, scy * 0.01) - 0.5) * 440;
            ctx.fillStyle = p % 2 === 0 ? 'rgba(224, 58, 48, 0.66)' : 'rgba(218, 190, 246, 0.48)';
            ctx.beginPath(); ctx.ellipse(px, py, 3.8, 1.9, p * 0.6, 0, Math.PI * 2); ctx.fill();
          }
        }
        ctx.restore();
      }
    }

    // 5) Phase E1-R4.5 幽菌毒瘴渊 (43800, 29400, z=-1.40)：马蹄形 Smooth-Min 深渊水壕 + 荧光菌丝水脉 + 4 尾盲渊异鱼 + 沉渊古石坛 + 西南 4 石渡口！
    {
      const cx = 43800, cy = 29400, zBase = -1.40, sy = cy - zBase * CLIFF_H;
      if (inRect(cx, sy, 1280)) {
        ctx.save();

        // 5a) 中心祭坛岛柔焦暗苔微辉（高对比衬托柳青岚决战招式与弹反闪光！）
        if (!isDomain) {
          fillSoftRadialEllipse(ctx, cx, sy - 16, 270, 145, -0.04, [
            [0, 'rgba(66, 124, 118, 0.20)'],
            [0.62, 'rgba(38, 86, 84, 0.10)'],
            [1, 'rgba(38, 86, 84, 0)'],
          ]);
        }

        // 5b) Smooth-Min 连续 SDF 马蹄形深渊毒瘴水壕（100% Render = Physics = Gate E3-d 同源！）
        const abSp = !isDomain && spriteBank ? spriteBank.getRainforestAbyssMoat?.() : null;
        if (abSp && abSp.canvas) {
          ctx.drawImage(abSp.canvas, cx - abSp.ax, sy - abSp.ay, abSp.w, abSp.h);

          // 沿马蹄水壕流动的 10 缕幽蓝荧光菌丝细水脉
          const aS = RAINFOREST_WATER_BY_ID.rf_abyss_moat.samples;
          const pulse = 0.62 + 0.38 * Math.sin(time * 2.1);
          ctx.save();
          ctx.strokeStyle = `rgba(118, 242, 255, ${(0.42 * pulse).toFixed(3)})`;
          ctx.lineCap = 'round';
          for (let w = 0; w < 10; w++) {
            const uHead = (time * (0.048 + (w % 3) * 0.012) + w / 10) % 0.90;
            const i0 = clamp(Math.floor(uHead * (aS.length - 6)), 1, aS.length - 7);
            const lane = ((w % 3) - 1) * 0.22;
            const env = Math.sin(clamp(uHead / 0.90, 0, 1) * Math.PI);
            ctx.globalAlpha = env * 0.56;
            ctx.lineWidth = w % 2 === 0 ? 1.55 : 1.05;
            ctx.beginPath();
            for (let k = 0; k < 5; k++) {
              const s = aS[i0 + k];
              const px = s.x + s.nx * s.hw * lane;
              const py = s.y - zBase * CLIFF_H + s.ny * s.hw * lane;
              if (k === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.stroke();
          }
          ctx.restore();

          // 4 尾淡青微光盲渊异鱼
          for (let fi = 0; fi < motherBayFish.length; fi++) {
            const f = motherBayFish[fi];
            if (f.zone !== 'abyss') continue;
            const fsy = f.y - zBase * CLIFF_H - f.jumpZ;
            const tailWag = Math.sin(time * (f.fleeTimer > 0 ? 15 : 6.0) + f.phase) * 0.34;
            ctx.save();
            ctx.translate(f.x, fsy);
            ctx.fillStyle = 'rgba(6, 22, 28, 0.32)';
            ctx.beginPath(); ctx.ellipse(2, 4 + f.jumpZ * 0.7, 9 * f.size, 3.6 * f.size, f.angle, 0, Math.PI * 2); ctx.fill();
            ctx.rotate(f.angle);
            ctx.scale(f.size, f.size);
            ctx.fillStyle = 'rgba(116, 230, 238, 0.76)';
            ctx.beginPath();
            ctx.moveTo(9.5, 0); ctx.quadraticCurveTo(3, -3.6, -5.5, -1.2);
            ctx.lineTo(-10.5, -3.5 + tailWag * 5); ctx.lineTo(-8.2, 0); ctx.lineTo(-10.5, 3.5 + tailWag * 5);
            ctx.lineTo(-5.5, 1.2); ctx.quadraticCurveTo(3, 3.6, 9.5, 0); ctx.closePath(); ctx.fill();
            ctx.fillStyle = 'rgba(218, 254, 255, 0.72)';
            ctx.beginPath(); ctx.ellipse(2, 0, 3.0, 1.3, 0, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
          }
        } else {
          drawRegisteredWaterRibbon(ctx, RAINFOREST_WATER_BY_ID.rf_abyss_moat, { time, isDomain });
        }

        // 5c) 西北干地主入口 -> 中心沉渊古祭坛的残缺风化苔石板（不规则古拙排布，零机械对称圆！）
        const altarStones = [
          [43520, 29245, 28, 13,  0.34], [43605, 29295, 30, 14,  0.22], [43695, 29340, 26, 12,  0.12],
          [43800, 29376, 56, 27,  0.04], [43915, 29395, 28, 13, -0.10], [43755, 29468, 26, 12,  0.14],
        ];
        for (let si = 0; si < altarStones.length; si++) {
          const [sx, syW, rx, ry, rot] = altarStones[si];
          const sSy = syW - zBase * CLIFF_H;
          ctx.save();
          ctx.translate(sx, sSy);
          ctx.rotate(rot);
          ctx.fillStyle = isDomain ? 'rgba(30, 32, 32, 0.46)' : (si === 3 ? 'rgba(66, 92, 90, 0.56)' : 'rgba(72, 92, 88, 0.48)');
          ctx.strokeStyle = 'rgba(18, 34, 34, 0.42)';
          ctx.lineWidth = 1.0;
          ctx.beginPath();
          ctx.moveTo(-rx, 1.2); ctx.lineTo(-rx * 0.60, -ry * 0.88); ctx.lineTo(rx * 0.46, -ry * 0.94);
          ctx.lineTo(rx * 0.96, -ry * 0.10); ctx.lineTo(rx * 0.64, ry * 0.90); ctx.lineTo(-rx * 0.48, ry * 0.84);
          ctx.closePath();
          ctx.fill(); ctx.stroke();
          if (!isDomain && si === 3) {
            // 祭坛石面极淡的药宗双叶古刻纹
            ctx.strokeStyle = 'rgba(116, 232, 236, 0.24)';
            ctx.lineWidth = 1.1;
            ctx.beginPath(); ctx.ellipse(0, 0, rx * 0.62, ry * 0.58, 0, 0, Math.PI * 2); ctx.stroke();
          }
          ctx.restore();
        }

        // 5d) 西南 4 块天然青苔扁石逃生/绕翼渡口（100% 读取 surfaceTruth.js rf_abyss_stones！）
        const abCr = RAINFOREST_CROSSINGS.find((cr) => cr.id === 'rf_abyss_stones');
        if (abCr && abCr.stones) {
          for (let si = 0; si < abCr.stones.length; si++) {
            const st = abCr.stones[si];
            const stSy = st.y - abCr.zRef * CLIFF_H;
            const rot = st.rot || 0.25;
            const { rx, ry } = st;
            ctx.save();
            ctx.translate(st.x, stSy);
            ctx.rotate(rot);
            if (!isDomain) {
              ctx.strokeStyle = 'rgba(146, 244, 252, 0.34)';
              ctx.lineWidth = 1.05;
              ctx.beginPath(); ctx.ellipse(0, 2, rx + 5.0, ry + 3.0, 0, 0, Math.PI * 2); ctx.stroke();
              ctx.fillStyle = 'rgba(8, 28, 34, 0.42)';
              ctx.beginPath(); ctx.ellipse(2, 4.2, rx * 1.02, ry * 0.96, 0, 0, Math.PI * 2); ctx.fill();
            }
            if (!isDomain && paintWetStone(ctx, 0, 0, rx, ry, si % 2)) {
              ctx.restore();
              continue;
            }
            ctx.fillStyle = isDomain ? '#dad4c6' : (si % 2 === 0 ? '#5c7270' : '#687a76');
            ctx.beginPath();
            ctx.moveTo(-rx, 1.4); ctx.lineTo(-rx * 0.62, -ry * 0.86); ctx.lineTo(rx * 0.44, -ry * 0.96);
            ctx.lineTo(rx * 0.98, -ry * 0.12); ctx.lineTo(rx * 0.68, ry * 0.90); ctx.lineTo(-rx * 0.48, ry * 0.86);
            ctx.closePath();
            ctx.fill();
            if (!isDomain) {
              ctx.strokeStyle = 'rgba(16, 32, 34, 0.48)';
              ctx.lineWidth = 0.95;
              ctx.stroke();
              ctx.fillStyle = 'rgba(104, 224, 222, 0.26)';
              ctx.beginPath(); ctx.ellipse(rx * 0.36, ry * 0.20, rx * 0.28, ry * 0.26, 0.2, 0, Math.PI * 2); ctx.fill();
            }
            ctx.restore();
          }
        }
        ctx.restore();
      }
    }

    if (!isDomain && (waterRipples.length > 0 || waterSlashWaves.length > 0)) {
      ctx.save();
      for (let i = 0; i < waterRipples.length; i++) {
        const rp = waterRipples[i];
        const rsy = rp.y - rp.z * CLIFF_H;
        if (!inRect(rp.x, rsy, 120)) continue;
        const a = clamp(rp.life / rp.maxLife, 0, 1) * 0.58;
        ctx.strokeStyle = `rgba(${rp.color}, ${a.toFixed(3)})`;
        ctx.lineWidth = 1.6 * a + 0.7;
        ctx.beginPath();
        ctx.ellipse(rp.x, rsy, rp.r, rp.r * 0.46, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (let i = 0; i < waterSlashWaves.length; i++) {
        const wv = waterSlashWaves[i];
        const wsy = wv.y - wv.z * CLIFF_H;
        if (!inRect(wv.x, wsy, 140)) continue;
        const a = clamp(wv.life / wv.maxLife, 0, 1);
        ctx.save();
        ctx.translate(wv.x, wsy);
        ctx.rotate(wv.angle);
        ctx.strokeStyle = `rgba(226, 254, 248, ${(a * 0.86).toFixed(3)})`;
        ctx.lineWidth = 4.2 * a + 1.1;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, wv.r * (1.28 - a * 0.28), -0.95, 0.95);
        ctx.stroke();
        ctx.strokeStyle = `rgba(54, 176, 168, ${(a * 0.52).toFixed(3)})`;
        ctx.lineWidth = 7.5 * a;
        ctx.beginPath();
        ctx.arc(-4, 0, wv.r * (1.22 - a * 0.26), -0.78, 0.78);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  function drawHeroWaterSubmersion(ctx, hero, time = 0, renderMode = 'normal') {
    if (!hero || renderMode === 'ink_domain') return;
    const sf = sampleSurfaceAt(hero.x, hero.y, { includeMacroRivers: false });
    if (sf.onBridge || sf.waterSignedDist > 0) return;
    const wd = sf.waterDepth01;
    if (wd < 0.06) return;

    const hsy = hero.y - (hero.terrainZ || 0) * CLIFF_H;
    const subH = clamp(6 + wd * 15, 6, 19);
    ctx.save();
    const wg = ctx.createLinearGradient(hero.x, hsy - subH, hero.x, hsy + 6);
    wg.addColorStop(0, `rgba(52, 158, 150, ${(0.28 + wd * 0.26).toFixed(3)})`);
    wg.addColorStop(0.65, `rgba(24, 118, 120, ${(0.62 + wd * 0.28).toFixed(3)})`);
    wg.addColorStop(1, 'rgba(24, 118, 120, 0)');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.ellipse(hero.x, hsy - subH * 0.24, 22, subH * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();

    for (let k = 0; k < 2; k++) {
      const ph = (time * 1.45 + k * 0.5) % 1;
      ctx.strokeStyle = `rgba(232, 254, 248, ${((1 - ph) * 0.62).toFixed(3)})`;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(hero.x, hsy - subH * 0.34, 10 + ph * 24, 4.2 + ph * 9.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function collectDepthDrawables(drawQueue, { hero = null, viewRect, time = 0, windGust = 1.0, silhouetteOnly = false, renderMode = 'normal' }) {
    if (!viewRect || !drawQueue) return;
    const isInkDomain = renderMode === 'ink_domain';
    const propSil = silhouetteOnly;

    // 0) Phase E1-R4.2b 瀑源水杉谷 135° 竹木吊脚栈桥「前侧 (SE) 青竹护栏」独立分段 Y 排序入队，
    //    主角踏桥时精准遮挡靴踝与小腿，彻底消除平贴纸片感！
    {
      const fb = RAINFOREST_CROSSINGS[0];
      const bx = fb.cx;
      const by = fb.cy - fb.zRef * CLIFF_H;
      if (bx >= viewRect.x1 - 240 && bx <= viewRect.x2 + 240 && by >= viewRect.y1 - 240 && by <= viewRect.y2 + 240) {
        const hw = fb.halfW;
        const ux = Math.cos(fb.angle);
        const uy = Math.sin(fb.angle);
        let fx = -uy;
        let fy = ux;
        if (fy < 0) { fx = -fx; fy = -fy; }
        const frontS = hw - 2;
        const pt = (t, lift = 0) => ({
          x: bx + ux * t + fx * frontS,
          y: by + uy * t + fy * frontS - lift,
        });
        const worldYAt = (t) => fb.cy + uy * t + fy * frontS;

        const postTs = [-78, -39, 0, 39, 78];
        for (let b = 0; b < postTs.length - 1; b++) {
          const tA = postTs[b];
          const tB = postTs[b + 1];
          const sortY = Math.max(worldYAt(tA), worldYAt(tB)) + 6;
          const drawPostStart = (b === 0);
          drawQueue.push({
            y: sortY,
            draw: (ctx) => {
              ctx.save();
              ctx.lineCap = 'round';
              for (const [liftH, lw] of [[10, 2.7], [20, 4.3]]) {
                const pA = pt(tA, liftH);
                const pB = pt(tB, liftH);
                ctx.strokeStyle = propSil ? '#110f0d' : '#1b3826';
                ctx.lineWidth = lw + 1.4;
                ctx.beginPath(); ctx.moveTo(pA.x, pA.y + 0.8); ctx.lineTo(pB.x, pB.y + 0.8); ctx.stroke();
                ctx.strokeStyle = propSil ? '#110f0d' : '#316443';
                ctx.lineWidth = lw;
                ctx.beginPath(); ctx.moveTo(pA.x, pA.y); ctx.lineTo(pB.x, pB.y); ctx.stroke();
                if (!propSil) {
                  ctx.strokeStyle = 'rgba(164, 222, 148, 0.56)';
                  ctx.lineWidth = lw * 0.34;
                  ctx.beginPath(); ctx.moveTo(pA.x, pA.y - 0.9); ctx.lineTo(pB.x, pB.y - 0.9); ctx.stroke();
                }
              }
              const drawFrontPost = (tPos) => {
                const pBot = pt(tPos, -2);
                const pTop = pt(tPos, 24);
                ctx.strokeStyle = propSil ? '#110f0d' : '#1b3625';
                ctx.lineWidth = 6.0;
                ctx.beginPath(); ctx.moveTo(pBot.x, pBot.y); ctx.lineTo(pTop.x, pTop.y); ctx.stroke();
                ctx.strokeStyle = propSil ? '#110f0d' : '#356c48';
                ctx.lineWidth = 4.4;
                ctx.beginPath(); ctx.moveTo(pBot.x, pBot.y); ctx.lineTo(pTop.x, pTop.y); ctx.stroke();
                if (!propSil) {
                  ctx.strokeStyle = 'rgba(174, 228, 158, 0.56)';
                  ctx.lineWidth = 1.3;
                  ctx.beginPath(); ctx.moveTo(pBot.x - 1.1, pBot.y - 1); ctx.lineTo(pTop.x - 1.1, pTop.y + 1); ctx.stroke();
                  ctx.fillStyle = '#a88c60';
                  ctx.fillRect(pTop.x - 2.8, pTop.y + 3.0, 5.6, 2.4);
                  ctx.fillRect(pBot.x - 2.6, pBot.y - 13.0, 5.2, 2.2);
                  ctx.fillStyle = '#c8ae7c';
                  ctx.beginPath(); ctx.arc(pTop.x, pTop.y - 0.5, 2.5, 0, Math.PI * 2); ctx.fill();
                }
              };
              if (drawPostStart) drawFrontPost(tA);
              drawFrontPost(tB);
              ctx.restore();
            },
          });
        }
      }
    }

    // 0b) Phase E1-R4.4 绯花古药台 53° 2.5D 古药青石板桥「前侧 (SE) 青苔石栏」独立分段 Y 排序入队，主角踏桥时精准遮挡靴踝！
    {
      const kbr = RAINFOREST_CROSSINGS.find((cr) => cr.id === 'rf_kapok_stone_bridge');
      if (kbr) {
        const bx = kbr.cx;
        const by = kbr.cy - kbr.zRef * CLIFF_H;
        if (bx >= viewRect.x1 - 260 && bx <= viewRect.x2 + 260 && by >= viewRect.y1 - 260 && by <= viewRect.y2 + 260) {
          const hw = kbr.halfW;
          const ux = Math.cos(kbr.angle);
          const uy = Math.sin(kbr.angle);
          let fx = -uy;
          let fy = ux;
          if (fy < 0) { fx = -fx; fy = -fy; }
          const frontS = hw - 2;
          const pt = (t, lift = 0) => ({
            x: bx + ux * t + fx * frontS,
            y: by + uy * t + fy * frontS - lift,
          });
          const worldYAt = (t) => kbr.cy + uy * t + fy * frontS;
          const postTs = [-88, -44, 0, 44, 88];
          for (let b = 0; b < postTs.length - 1; b++) {
            const tA = postTs[b];
            const tB = postTs[b + 1];
            const sortY = Math.max(worldYAt(tA), worldYAt(tB)) + 6;
            const drawPostStart = (b === 0);
            drawQueue.push({
              y: sortY,
              draw: (ctx) => {
                ctx.save();
                ctx.lineCap = 'round';
                // 前侧低矮风化青石栏板（升起 14px，稳重厚实且精准遮挡靴踝！）
                const pA = pt(tA, 14);
                const pB = pt(tB, 14);
                ctx.strokeStyle = propSil ? '#110f0d' : '#26322c';
                ctx.lineWidth = 7.4;
                ctx.beginPath(); ctx.moveTo(pA.x, pA.y + 1.2); ctx.lineTo(pB.x, pB.y + 1.2); ctx.stroke();
                ctx.strokeStyle = propSil ? '#110f0d' : '#65746c';
                ctx.lineWidth = 5.6;
                ctx.beginPath(); ctx.moveTo(pA.x, pA.y); ctx.lineTo(pB.x, pB.y); ctx.stroke();
                if (!propSil) {
                  ctx.strokeStyle = 'rgba(210, 220, 202, 0.52)';
                  ctx.lineWidth = 1.6;
                  ctx.beginPath(); ctx.moveTo(pA.x, pA.y - 1.5); ctx.lineTo(pB.x, pB.y - 1.5); ctx.stroke();
                }
                const drawStonePost = (tPos) => {
                  const pBot = pt(tPos, -2);
                  const pTop = pt(tPos, 20);
                  ctx.strokeStyle = propSil ? '#110f0d' : '#24302a';
                  ctx.lineWidth = 8.4;
                  ctx.beginPath(); ctx.moveTo(pBot.x, pBot.y); ctx.lineTo(pTop.x, pTop.y); ctx.stroke();
                  ctx.strokeStyle = propSil ? '#110f0d' : '#6c7c72';
                  ctx.lineWidth = 6.4;
                  ctx.beginPath(); ctx.moveTo(pBot.x, pBot.y); ctx.lineTo(pTop.x, pTop.y); ctx.stroke();
                  if (!propSil) {
                    ctx.fillStyle = '#9aa89e';
                    ctx.beginPath(); ctx.arc(pTop.x, pTop.y - 1.2, 3.8, 0, Math.PI * 2); ctx.fill();
                    ctx.fillStyle = 'rgba(64, 136, 84, 0.56)';
                    ctx.beginPath(); ctx.ellipse(pTop.x + 1.5, pTop.y + 4, 3.2, 2.0, 0.2, 0, Math.PI * 2); ctx.fill();
                  }
                };
                if (drawPostStart) drawStonePost(tA);
                drawStonePost(tB);
                ctx.restore();
              },
            });
          }
        }
      }
    }

    for (let i = 0; i < scenicFlora.length; i++) {
      const p = scenicFlora[i];
      const sy = p.y - p.terrainZ * CLIFF_H;
      const pad = p.type === 'mother_tree_core' ? 620 : 360;
      if (p.x < viewRect.x1 - pad || p.x > viewRect.x2 + pad || sy < viewRect.y1 - pad || sy > viewRect.y2 + pad) continue;
      drawQueue.push({
        y: p.type === 'mother_tree_core' ? p.y - 12 : p.y,
        draw: (ctx) => {
          ctx.save();
          ctx.translate(p.x, sy);
          drawContinentPropInk(ctx, p, {
            time,
            windGust,
            heroX: hero ? hero.x : null,
            heroY: hero ? hero.y : null,
            propSil,
            silhouetteOnly,
            isInkDomain,
            sprites: spriteBank,
          });
          ctx.restore();
        },
      });
    }
  }

  /** 前景大气与宣纸流岚层：摇曳树荫 + 流动宣纸云岚（水墨轻盈大场面！）+ 丁达尔天光 + 飘瓣孢子 + 极轻四角前景叶影框景 */
  function renderForeground(ctx, { camX, camY, hero = null, viewRect, time = 0, timeId = 'dusk', renderMode = 'normal' }) {
    if (renderMode === 'ink_domain' || !viewRect) return;
    const b = resolveBasinAtPoint(camX, camY);
    const presence = b.id === 'rainforest' ? 1.0 : (b.id === 'marsh_pass' ? clamp((camX - 28600) / 3600, 0, 0.55) : 0);
    if (presence <= 0.02) return;

    const sub = resolveRainforestSubRegion(camX, camY, hero ? (hero.terrainZ ?? -1.0) : -1.0);
    if (!canopyTile) canopyTile = buildCanopyShadowTile();
    const vw = viewRect.x2 - viewRect.x1;
    const vh = viewRect.y2 - viewRect.y1;
    ctx.save();

    // 1. 轻盈树冠斑驳投影
    if (canopyTile) {
      const swayX = Math.sin(time * 0.50) * 26 + Math.cos(time * 0.25) * 12;
      const swayY = Math.cos(time * 0.38) * 14;
      const x0 = Math.floor((viewRect.x1 - swayX) / CANOPY_TILE) * CANOPY_TILE + swayX;
      const y0 = Math.floor((viewRect.y1 - swayY) / CANOPY_TILE) * CANOPY_TILE + swayY;
      const shadowMul = sub.id === 'fungal_miasma_abyss' ? 0.96 : (sub.id === 'waterfall_cypress' ? 0.50 : 0.72);
      ctx.save();
      ctx.globalAlpha = presence * shadowMul * (timeId === 'night' ? 0.55 : 0.78);
      for (let py = y0; py <= viewRect.y2 + CANOPY_TILE; py += CANOPY_TILE) {
        for (let px = x0; px <= viewRect.x2 + CANOPY_TILE; px += CANOPY_TILE) {
          ctx.drawImage(canopyTile, px, py);
        }
      }
      ctx.restore();
    }

    // 2. 亚区专属色温微罩
    if (sub.id === 'fungal_miasma_abyss') {
      ctx.fillStyle = `rgba(6, 26, 36, ${(0.24 * presence).toFixed(3)})`;
      ctx.fillRect(viewRect.x1 - 40, viewRect.y1 - 40, vw + 80, vh + 80);
    } else if (sub.id === 'waterfall_cypress') {
      ctx.fillStyle = `rgba(18, 74, 70, ${(0.05 * presence).toFixed(3)})`;
      ctx.fillRect(viewRect.x1 - 40, viewRect.y1 - 40, vw + 80, vh + 80);
    }

    // 3. 宋元山水「宣纸留白流岚云带」（营造水墨轻盈感与百丈林海纵深大场面！）
    {
      const mistRgb = sub.id === 'fungal_miasma_abyss'
        ? '138, 218, 232'
        : sub.id === 'crimson_kapok_terrace'
          ? '242, 232, 214'
          : '222, 244, 234';
      const mistBaseA = (sub.id === 'waterfall_cypress' ? 0.18 : (sub.id === 'mother_tree_hub' ? 0.13 : 0.14)) * presence;
      for (let m = 0; m < 3; m++) {
        const drift = Math.sin(time * (0.26 + m * 0.07) + m * 2.1) * 85;
        // 母木心流岚偏置东北留白与远景上缘，避免生硬白雾横切主角与画面正中！
        const mx = sub.id === 'mother_tree_hub'
          ? (viewRect.x1 + vw * (0.58 + m * 0.14) + drift)
          : (camX + (m - 1) * vw * 0.28 + drift);
        const my = viewRect.y1 + vh * (0.09 + m * 0.09);
        const rx = vw * (0.36 + m * 0.07);
        const ry = vh * 0.14;
        // 严格椭圆缩放渐变：彻底消灭此前横向硬切雾线！
        fillSoftRadialEllipse(ctx, mx, my, rx, ry, 0, [
          [0, `rgba(${mistRgb}, ${mistBaseA.toFixed(3)})`],
          [0.52, `rgba(${mistRgb}, ${(mistBaseA * 0.42).toFixed(3)})`],
          [1, `rgba(${mistRgb}, 0)`],
        ]);
      }
    }

    // 4. 柔和写意丁达尔天光晕（彻底废除硬边梯形激光条！改用双层斜倾椭圆径向羽化光晕，四边 100% 丝滑消散！）
    if (timeId !== 'night') {
      const rays = [
        { x: 34560, y: 19860, z: -1.00, rx: 145, ry: 270, a: 0.14, col: '214, 252, 232' },
        { x: 40520, y: 23585, z: -1.00, rx: 165, ry: 320, a: 0.13, col: '255, 242, 186' },
        { x: 47200, y: 23600, z: -0.58, rx: 150, ry: 280, a: 0.13, col: '255, 224, 192' },
        { x: 43800, y: 29400, z: -1.40, rx: 158, ry: 300, a: 0.14, col: '132, 236, 255' },
      ];
      for (let i = 0; i < rays.length; i++) {
        const gr = rays[i];
        const sy = gr.y - gr.z * CLIFF_H;
        if (gr.x < viewRect.x1 - 460 || gr.x > viewRect.x2 + 460 || sy < viewRect.y1 - 560 || sy > viewRect.y2 + 340) continue;
        const breath = 0.86 + 0.14 * Math.sin(time * 0.85 + i * 1.9);
        const alpha = gr.a * presence * breath;
        // 主斜光束柔羽（四边全羽化，零直线硬边！）
        fillSoftRadialEllipse(ctx, gr.x - 58, sy - gr.ry * 0.56, gr.rx, gr.ry, -0.32, [
          [0, `rgba(${gr.col}, ${alpha.toFixed(3)})`],
          [0.48, `rgba(${gr.col}, ${(alpha * 0.44).toFixed(3)})`],
          [1, `rgba(${gr.col}, 0)`],
        ]);
        // 落地柔和光斑
        fillSoftRadialEllipse(ctx, gr.x + 12, sy + 18, gr.rx * 0.92, gr.rx * 0.36, -0.06, [
          [0, `rgba(${gr.col}, ${(alpha * 0.62).toFixed(3)})`],
          [0.58, `rgba(${gr.col}, ${(alpha * 0.22).toFixed(3)})`],
          [1, `rgba(${gr.col}, 0)`],
        ]);
      }
    }

    // 5. 亚区专属飘浮微粒（朱红落瓣 / 紫金花瓣 / 幽蓝荧光孢子 / 清翠飞叶）
    const spanW = Math.max(1200, vw + 260);
    const spanH = Math.max(760, vh + 220);
    for (let i = 0; i < ambientParticles.length; i++) {
      const sp = ambientParticles[i];
      const wx = viewRect.x1 - 120 + (((sp.ox + time * sp.speed * 1.15 - viewRect.x1) % spanW) + spanW) % spanW;
      const wy = viewRect.y1 - 90 + (((sp.oy + (sub.id === 'fungal_miasma_abyss' ? -time * sp.speed * 0.55 : time * sp.speed * 0.55) + Math.sin(time * 1.5 + sp.phase) * 26 - viewRect.y1) % spanH) + spanH) % spanH;
      const glow = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(time * 2.4 + sp.phase));
      const a = glow * presence * 0.78;
      if (sub.id === 'crimson_kapok_terrace') {
        ctx.save(); ctx.translate(wx, wy); ctx.rotate(sp.rot + time * 1.6);
        ctx.fillStyle = i % 3 === 0 ? `rgba(232, 62, 50, ${a.toFixed(3)})` : (i % 3 === 1 ? `rgba(250, 114, 76, ${a.toFixed(3)})` : `rgba(216, 188, 250, ${(a * 0.8).toFixed(3)})`);
        ctx.beginPath(); ctx.ellipse(0, 0, sp.r * 2.2, sp.r * 1.1, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else if (sub.id === 'mother_tree_hub') {
        ctx.save(); ctx.translate(wx, wy); ctx.rotate(sp.rot + time * 1.2);
        ctx.fillStyle = i % 3 === 0 ? `rgba(252, 228, 134, ${a.toFixed(3)})` : (i % 3 === 1 ? `rgba(214, 182, 248, ${a.toFixed(3)})` : `rgba(116, 246, 224, ${(a * 0.85).toFixed(3)})`);
        ctx.beginPath(); ctx.ellipse(0, 0, sp.r * 1.8, sp.r * 1.0, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else if (sub.id === 'fungal_miasma_abyss') {
        ctx.fillStyle = i % 2 === 0 ? `rgba(92, 232, 255, ${(a * 0.95).toFixed(3)})` : `rgba(114, 248, 198, ${(a * 0.85).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(wx, wy, sp.r * (0.9 + glow * 0.45), 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = i % 2 === 0 ? `rgba(216, 255, 228, ${(a * 0.72).toFixed(3)})` : `rgba(116, 232, 178, ${(a * 0.76).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(wx, wy, sp.r * 0.95, 0, Math.PI * 2); ctx.fill();
      }
    }

    // 6. 挥刀斩断藤帘爆出的飞叶微粒
    for (let i = 0; i < slicedBurstParticles.length; i++) {
      const p = slicedBurstParticles[i];
      const al = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = al;
      ctx.fillStyle = p.col;
      ctx.beginPath(); ctx.ellipse(0, 0, 6.2, 2.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // 7. 极轻盈四角前景水墨枝叶框景（alpha <= 0.22，绝不遮挡战斗，营造置身参天林海的电影纵深感！）
    {
      const swL = Math.sin(time * 1.2) * 8;
      const cornerAl = (0.19 * presence).toFixed(3);
      ctx.fillStyle = sub.id === 'fungal_miasma_abyss' ? `rgba(8, 24, 26, ${cornerAl})` : `rgba(12, 36, 26, ${cornerAl})`;
      const corners = [
        [viewRect.x1 + 30, viewRect.y1 + 25,  1,  1],
        [viewRect.x2 - 30, viewRect.y1 + 25, -1,  1],
        [viewRect.x1 + 25, viewRect.y2 - 20,  1, -1],
        [viewRect.x2 - 25, viewRect.y2 - 20, -1, -1],
      ];
      for (let c = 0; c < corners.length; c++) {
        const [cx0, cy0, sx, sy] = corners[c];
        ctx.save();
        ctx.translate(cx0 + swL * sx * 0.4, cy0);
        ctx.scale(sx, sy);
        for (let k = 0; k < 4; k++) {
          ctx.save();
          ctx.rotate(0.18 + k * 0.28);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(58, -22, 128 - k * 14, 4);
          ctx.quadraticCurveTo(58, 22, 0, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }
    }

    ctx.restore();
  }

  return {
    scenicFlora,
    sampleSurfaceAt: (wx, wy) => sampleSurfaceAt(wx, wy, { heightCache }),
    createSolver: () => createPlacementSolver({ heightCache }),
    resolveSubRegion: resolveRainforestSubRegion,
    sliceFoliageNear,
    triggerWaterSlash,
    triggerPebbleWaterSplash,
    drawHeroWaterSubmersion,
    update,
    drawGroundLayer,
    collectDepthDrawables,
    renderForeground,
  };
}
