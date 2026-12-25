// Phase 2: 32,000 × 19,000 连续高度场权威数学核 + 608 格 (1024×1024) 空间基元分桶索引
// - 采用三级地质构造域扭曲（宏观板块 + 中频丹霞棱脊 + 微观岩面凿刻）与多叶棱角超椭圆组合，
//   塑造自然险峻的丹霞方山、雅丹长脊、锯齿雪岭与蜿蜒河谷，彻底杜绝椭圆/胶囊/直尺矩形拼接感；
// - Layer 0 粗表与 Layer 1 高清瓦片共用同一 evaluateHeightPoint()，保证 1024 px 瓦片边界零接缝。

import { clamp, distToSegment, fbm, lerp, noise2, smin, smoothstep } from '../core/math.js';
import {
  CONTINENT_BRIDGES,
  CONTINENT_RAMPS,
  createBiomeWeightObj,
  HEIGHT_TILE_PX,
  MICRO_TERRACES,
  PLATEAU_SPEC,
  RIVER_SEGS,
  ROAD_SEGS,
  WEST_MESAS,
  WORLD_H,
  WORLD_W,
} from './continentSpec.js';

/** 高速棱角方山/岩柱距离场（零 Math.pow，欧氏距离与切比雪夫方岩距离混合，兼具险峻丹霞棱角与极致性能） */
function angularDist(dx, dy, rx, ry, cosA = 1, sinA = 0, squareness = 0.44) {
  const rxp = (dx * cosA - dy * sinA) / rx;
  const ryp = (dx * sinA + dy * cosA) / ry;
  const ax = rxp < 0 ? -rxp : rxp;
  const ay = ryp < 0 ? -ryp : ryp;
  const euclid = Math.sqrt(ax * ax + ay * ay);
  const cheb = ax > ay ? ax : ay;
  return euclid + (cheb - euclid) * squareness;
}

const BUCKET_SIZE = HEIGHT_TILE_PX; // 1024 px
const BUCKET_COLS = Math.ceil(WORLD_W / BUCKET_SIZE); // 32
const BUCKET_ROWS = Math.ceil(WORLD_H / BUCKET_SIZE); // 19
const RIVER_PAD = 760;
const ROAD_PAD = 180;

function buildPrimitiveBuckets() {
  const count = BUCKET_COLS * BUCKET_ROWS;
  const buckets = new Array(count);
  for (let i = 0; i < count; i++) {
    buckets[i] = { riverSegs: [], roadSegs: [], ramps: [], mesas: [], microTerraces: [] };
  }

  const addBounds = (field, item, minX, minY, maxX, maxY) => {
    const c0 = clamp(Math.floor(minX / BUCKET_SIZE), 0, BUCKET_COLS - 1);
    const c1 = clamp(Math.floor(maxX / BUCKET_SIZE), 0, BUCKET_COLS - 1);
    const r0 = clamp(Math.floor(minY / BUCKET_SIZE), 0, BUCKET_ROWS - 1);
    const r1 = clamp(Math.floor(maxY / BUCKET_SIZE), 0, BUCKET_ROWS - 1);
    for (let r = r0; r <= r1; r++) {
      const rowOff = r * BUCKET_COLS;
      for (let c = c0; c <= c1; c++) {
        buckets[rowOff + c][field].push(item);
      }
    }
  };

  for (let i = 0; i < RIVER_SEGS.length; i++) {
    const s = RIVER_SEGS[i];
    addBounds('riverSegs', s, s.minX - RIVER_PAD, s.minY - RIVER_PAD, s.maxX + RIVER_PAD, s.maxY + RIVER_PAD);
  }
  for (let i = 0; i < ROAD_SEGS.length; i++) {
    const s = ROAD_SEGS[i];
    addBounds('roadSegs', s, s.minX - ROAD_PAD, s.minY - ROAD_PAD, s.maxX + ROAD_PAD, s.maxY + ROAD_PAD);
  }
  for (let i = 0; i < CONTINENT_RAMPS.length; i++) {
    const rp = CONTINENT_RAMPS[i];
    const pad = rp.w + rp.feather + 40;
    addBounds(
      'ramps',
      rp,
      Math.min(rp.x1, rp.x2) - pad,
      Math.min(rp.y1, rp.y2) - pad,
      Math.max(rp.x1, rp.x2) + pad,
      Math.max(rp.y1, rp.y2) + pad,
    );
  }
  for (let i = 0; i < WEST_MESAS.length; i++) {
    const ms = WEST_MESAS[i];
    const padX = ms.rx * 1.35 + 260;
    const padY = ms.ry * 1.35 + 260;
    addBounds('mesas', ms, ms.cx - padX, ms.cy - padY, ms.cx + padX, ms.cy + padY);
  }
  for (let i = 0; i < MICRO_TERRACES.length; i++) {
    const mt = MICRO_TERRACES[i];
    const padX = mt.rx * 1.30 + 90;
    const padY = mt.ry * 1.30 + 90;
    addBounds('microTerraces', mt, mt.cx - padX, mt.cy - padY, mt.cx + padX, mt.cy + padY);
  }

  return buckets;
}

const PRIMITIVE_BUCKETS = buildPrimitiveBuckets();

export function getPrimitiveBucket(wx, wy) {
  const c = clamp((wx / BUCKET_SIZE) | 0, 0, BUCKET_COLS - 1);
  const r = clamp((wy / BUCKET_SIZE) | 0, 0, BUCKET_ROWS - 1);
  return PRIMITIVE_BUCKETS[r * BUCKET_COLS + c];
}

const DEFAULT_SHARPNESS = 8.4;
const DEFAULT_HALF_INV_TANH = 0.5 / Math.tanh(0.5 * DEFAULT_SHARPNESS);
const _segTmp = { dist: 0, width: 70 };

/** 峻峭等高线阶梯函数：顶面自然微起伏，半整数处形成清晰陡峭 2.5D 悬崖 */
export function terraceHeight(v, sharpness = DEFAULT_SHARPNESS) {
  const k = Math.floor(v);
  const f = v - k;
  const invTanh = sharpness === DEFAULT_SHARPNESS ? DEFAULT_HALF_INV_TANH : 0.5 / Math.tanh(0.5 * sharpness);
  const s = 0.5 + Math.tanh((f - 0.5) * sharpness) * invTanh;
  return k + lerp(f, s, 0.96);
}

function distToBucketSegs(px, py, segs, maxPad) {
  let bestD2 = maxPad * maxPad;
  let bestW = 70;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    if (px < s.minX - maxPad || px > s.maxX + maxPad || py < s.minY - maxPad || py > s.maxY + maxPad) continue;
    const t = clamp(((px - s.ax) * s.dx + (py - s.ay) * s.dy) / s.l2, 0, 1);
    const qx = s.ax + s.dx * t;
    const qy = s.ay + s.dy * t;
    const d2 = (px - qx) * (px - qx) + (py - qy) * (py - qy);
    if (d2 < bestD2) {
      bestD2 = d2;
      bestW = lerp(s.wa, s.wb, t);
    }
  }
  _segTmp.dist = Math.sqrt(bestD2);
  _segTmp.width = bestW;
  return _segTmp;
}

/** 连续生物群系权重采样（仅在 Layer 0 启动时计算一次，Layer 2 零 FBM 查表） */
export function sampleBiomeWeights(wx, wy, z, out = null) {
  const n1 = (noise2(wx * 0.00042 + 3.1, wy * 0.00042 - 1.7) - 0.5) * 820;
  const n2 = (noise2(wx * 0.00046 - 5.4, wy * 0.00046 + 2.9) - 0.5) * 740;
  const x = wx + n1;
  const y = wy + n2;

  let snow = smoothstep(7400, 4800, y) * 0.96 + smoothstep(2.48, 3.02, z) * 0.55;
  const dPlat = Math.hypot((wx - PLATEAU_SPEC.cx) / 2850, (wy - PLATEAU_SPEC.cy) / 1850);
  snow *= smoothstep(0.92, 1.32, dPlat);

  // 覆盖完整东关焦土古道（东桥赤崖断龙骨 16480 -> 焚粮荒营 20200 -> 铁闸关 23980），同时严密保护丹霞孤台不受染色！
  const dBurnt = Math.hypot((x - 20250) / 4550, (y - 9550) / 2150);
  const burnt = smoothstep(1.18, 0.26, dBurnt) * smoothstep(0.45, 0.95, z) * smoothstep(0.95, 1.32, dPlat);

  const dCitadel = Math.hypot((wx - 28400) / 2450, (wy - 9650) / 2550);
  const citadel = smoothstep(1.08, 0.45, dCitadel);

  const river = smoothstep(0.62, 0.14, z);

  const danxia = clamp(
    smoothstep(1.30, 0.72, dPlat)
    + smoothstep(9400, 3200, x) * smoothstep(6400, 9000, y) * smoothstep(13800, 11400, y) * 0.88,
    0,
    1,
  );

  // Phase D-Polish: 大尺度地质扭曲生物群系边界（彻底消除十字直线色块！同时严密保护旧大陆 x<30200&&y<17200 零染色）
  const extWarpX = (noise2(wx * 0.00016 + 7.3, wy * 0.00016 - 4.1) - 0.5) * 3200
    + Math.sin(wy * 0.00038 + 0.6) * 950;
  const extWarpY = (noise2(wx * 0.00016 - 3.9, wy * 0.00016 + 8.7) - 0.5) * 2800
    + Math.sin(wx * 0.00026 - 0.5) * 1150;
  const outsideOld = clamp(Math.max(smoothstep(30200, 31600, wx), smoothstep(17200, 18400, wy)), 0, 1);
  const ex = wx + extWarpX * outsideOld;
  const ey = wy + extWarpY * outsideOld;

  const inNewEast = smoothstep(30600, 33400, ex) * smoothstep(30200, 31200, wx);
  const inNewSouth = smoothstep(17600, 19600, ey) * smoothstep(17200, 18100, wy);

  // 6) 苍翠雨林（东南下沉盆地：仅在旧东南谷西侧守住 y>=17900，巨瀑以东任由 ey 地质波浪自由蜿蜒！）
  const eastOfOld = smoothstep(32600, 34400, wx);
  const rfSouthGuard = Math.max(smoothstep(17900, 18550, wy), eastOfOld);
  const wfProximity = smoothstep(950, 220, Math.hypot(wx - 33600, wy - 18750));
  const rainforest = clamp(
    smoothstep(30200, 33600, ex) * smoothstep(17600, 19400, ey) * rfSouthGuard
    + wfProximity * smoothstep(18380, 18620, wy),
    0,
    1,
  );
  // 7) 苍茫大草原（西南广袤牧野，与泽林古道自然交融）
  const grassland = smoothstep(33600, 28600, ex) * inNewSouth * (1 - rainforest * 0.72);
  // 8) 紫电雷台（极东雷暴焦岩台地，沿东北-东南斜山自然收束）
  const thunder = inNewEast * smoothstep(19400, 16800, ey) * (1 - rainforest * 0.85);

  // 新外域自动淡出北雪与旧河灰染色，保持各域水墨辨识度
  snow *= smoothstep(34000, 30600, x);
  const riverEff = river * (1 - rainforest * 0.72) * (1 - grassland * 0.65);

  const res = out || createBiomeWeightObj();
  res.snow = clamp(snow, 0, 1);
  res.burnt = clamp(burnt, 0, 1);
  res.citadel = clamp(citadel, 0, 1);
  res.river = clamp(riverEff, 0, 1);
  res.danxia = danxia * (1 - inNewEast * 0.9) * (1 - inNewSouth * 0.9);
  res.rainforest = clamp(rainforest, 0, 1);
  res.grassland = clamp(grassland, 0, 1);
  res.thunder = clamp(thunder, 0, 1);
  return res;
}

/**
 * 权威单点高度/水深/道路/石阶求值器（写入复用对象 out，零 GC 分配）
 * 所有悬崖过渡宽度严格按世界像素尺度（~45–70 px）收敛，确保真陡崖坡度 > 0.055。
 */
export function evaluateHeightPoint(wx, wy, out, bucketOverride = null) {
  const bucket = bucketOverride || getPrimitiveBucket(wx, wy);

  // 三级自然地质构造域扭曲（3 次 noise2 + 零三角函数高速折棱波，兼具峻峭丹霞轮廓、0 鞍点越崖与 <20ms 烘焙）
  const w1x = (noise2(wx * 0.00044 + 11.3, wy * 0.00044 + 4.7) - 0.5) * 840;
  const w1y = (noise2(wx * 0.00044 - 7.1, wy * 0.00044 + 19.2) - 0.5) * 760;
  const rawDet = noise2(wx * 0.00195 - 6.3, wy * 0.00195 + 4.1);
  const detail = (rawDet - 0.5) * 0.11;
  const u1 = wx * 0.00028 + w1y * 0.00055;
  const u2 = wy * 0.00026 - w1x * 0.00050;
  const tri1 = 1 - Math.abs((u1 - Math.floor(u1)) * 4 - 2);
  const tri2 = 1 - Math.abs((u2 - Math.floor(u2)) * 4 - 2);
  const cragX = tri1 * tri2 * 220 + detail * 480;
  const cragY = (tri2 - tri1) * 150 - detail * 420;
  const micro = detail * 300;
  const warpX = w1x * 0.60 + cragX;
  const warpY = w1y * 0.60 + cragY;

  // 默认基础平原海拔 L1.0
  let rawH = 1.02 + detail * 0.40;

  // A. 丹霞孤台（L2.0 多叶棱角丹霞方山：西驿主台 + 西南古庙断崖岬 + 东北试锋峻岭 + 东桥崖岬）
  let platMask = 0;
  if (wx > 7400 && wx < 16400 && wy > 6600 && wy < 12800) {
    const px = wx - PLATEAU_SPEC.cx + warpX * 0.72;
    const py = wy - PLATEAU_SPEC.cy + warpY * 0.68;
    // 主体：微倾棱角方山（非圆蛋形），叠加三大自然突岬与凹谷
    let dPlat = angularDist(px, py, PLATEAU_SPEC.rx * 0.96, PLATEAU_SPEC.ry * 0.92, 0.992, -0.125, 0.44);
    if (wx < 12200 && wy < 10900) {
      const dNwLobe = angularDist(wx - 10150 + cragX * 0.85, wy - 9220 + cragY * 0.85, 1180, 920, 0.94, 0.34, 0.38);
      dPlat = smin(dPlat, dNwLobe, 0.18);
    }
    if (wx < 13000 && wy > 9200) {
      const dSwLobe = angularDist(wx - 10950 + cragX * 0.80, wy - 10380 + cragY * 0.80, 1280, 760, 0.96, -0.28, 0.48);
      dPlat = smin(dPlat, dSwLobe, 0.18);
    }
    if (wx > 11300 && wy < 10400) {
      const dNeLobe = angularDist(wx - 13050 + cragX * 0.75, wy - 8880 + cragY * 0.75, 1080, 820, 0.92, -0.39, 0.45);
      dPlat = smin(dPlat, dNeLobe, 0.16);
    }
    if (wx > 13000 && wy > 8400 && wy < 10800) {
      const dSpur = angularDist(wx - PLATEAU_SPEC.spurCx + cragX * 0.30, wy - PLATEAU_SPEC.spurCy + cragY * 0.35, PLATEAU_SPEC.spurRx * 1.12, PLATEAU_SPEC.spurRy * 1.18, 1, 0, 0.62);
      dPlat = smin(dPlat, dSpur, 0.12);
    }

    platMask = smoothstep(1.012, 0.988, dPlat);
    if (platMask > 0) {
      rawH = lerp(rawH, 2.02 + detail * 0.16, platMask);
      // 孤台东北试锋令坛 L2.5（棱角方台，告别纯圆土包）
      const dAltar = angularDist(
        wx - PLATEAU_SPEC.altarCx + cragX * 0.42 + micro * 0.5,
        wy - PLATEAU_SPEC.altarCy + cragY * 0.42 + micro * 0.5,
        PLATEAU_SPEC.altarRx * 1.04,
        PLATEAU_SPEC.altarRy * 1.02,
        0.95,
        -0.31,
        0.52,
      );
      const altarMask = smoothstep(1.04, 0.93, dAltar) * platMask;
      if (altarMask > 0) rawH = lerp(rawH, 2.50, altarMask);
    }

    // B. 东崖断谷裂隙（x ~14600，锯齿状深切峡谷凸显铁索吊桥）
    const dChasm = angularDist(
      wx - PLATEAU_SPEC.chasmCx + cragX * 0.22,
      wy - PLATEAU_SPEC.chasmCy + warpY * 0.32,
      PLATEAU_SPEC.chasmRx * 0.96,
      PLATEAU_SPEC.chasmRy * 1.38,
      0.98,
      0.19,
      0.46,
    );
    const chasmMask = smoothstep(1.05, 0.84, dChasm);
    if (chasmMask > 0) {
      rawH = lerp(rawH, 0.28, chasmMask * 0.94);
    }

    // 吊桥东端落脚方岩台 L1.60（宽厚方石桥头，自然衔接东盘山石道，彻底消除“钥匙孔圆珠”造型）
    const dEastHead = angularDist(
      wx - (PLATEAU_SPEC.eastHeadCx + 140) + cragX * 0.32,
      wy - PLATEAU_SPEC.eastHeadCy + cragY * 0.42,
      PLATEAU_SPEC.eastHeadRx * 1.55,
      PLATEAU_SPEC.eastHeadRy * 1.48,
      0.99,
      -0.14,
      0.56,
    );
    const eastHeadMask = smoothstep(1.04, 0.86, dEastHead);
    if (eastHeadMask > 0) {
      rawH = lerp(rawH, 1.60, eastHeadMask);
    }
  }

  // C. 北域雪岭抬升（蜿蜒锯齿雪崖，消除直尺水平/垂直分割线）
  const northY = wy + w1y * 0.95 + cragY * 0.90 + micro;
  if (wy < 8400) {
    const shelfX = smoothstep(13100, 13650, wx + w1x * 0.85 + cragX * 0.85) * smoothstep(25450, 24950, wx + cragX * 0.65);
    const northShelf = smoothstep(5020, 4800, northY) * shelfX;
    if (northShelf > 0) {
      rawH = Math.max(rawH, lerp(rawH, 2.02 + detail * 0.25, northShelf));
    }
    // 绝壁剑冢东崖高台 (24350, 5650, L2.5) — 锯齿峭壁崖台
    const dRidge = angularDist(wx - 24200 + cragX * 0.60, wy - 5600 + cragY * 0.60, 760, 600, 0.93, 0.36, 0.48);
    const ridgeMask = smoothstep(1.04, 0.94, dRidge);
    if (ridgeMask > 0) {
      rawH = Math.max(rawH, lerp(rawH, 2.50, ridgeMask));
    }
    // 东北雪麓与总坛北翼之间的 L3 锯齿山脊支脉（自极北雪山向南自然延伸的刀锋雪岭，彻底告别孤立灰色胶囊！）
    const spineShiftX = Math.sin((wy - 3000) * 0.0011) * 180 + w1x * 0.35 + cragX * 0.88 + micro;
    const dSpine = angularDist(wx - 25960 + spineShiftX, wy - 4850 + cragY * 0.55, 490, 3550, 0.996, -0.08, 0.38);
    const barrierMask = smoothstep(1.04, 0.86, dSpine);
    if (barrierMask > 0) {
      rawH = Math.max(rawH, lerp(rawH, 3.12 + detail * 0.45, barrierMask));
    }
    // 极北 L3 雪峰山脉（大跨度起伏峰峦，平滑延展全大陆北缘）
    const northPeaks = smoothstep(1940, 1620, northY - Math.sin(wx * 0.00042) * 260);
    if (northPeaks > 0) {
      rawH = Math.max(rawH, lerp(rawH, 3.12 + detail * 0.5, northPeaks));
    }
  }

  // D. 西风沙口 6 座风蚀丹霞雅丹长脊岩柱（各具旋转倾角与锯齿棱角，告别圆豆造型）
  const mesas = bucket.mesas;
  for (let i = 0; i < mesas.length; i++) {
    const ms = mesas[i];
    const ang = (ms.cx * 0.0017 + ms.cy * 0.0013) % 1.4 - 0.7;
    const dm = angularDist(
      wx - ms.cx + cragX * 0.68 + micro * 0.6,
      wy - ms.cy + cragY * 0.68 + micro * 0.6,
      ms.rx * 1.18,
      ms.ry * 0.86,
      Math.cos(ang),
      Math.sin(ang),
      0.52,
    );
    if (dm < 1.08) {
      rawH = Math.max(rawH, lerp(1.0, ms.z, smoothstep(1.04, 0.89, dm)));
    }
  }

  // E. 东线铁闸关 L1.5 关隘山脊 & 凉州镇抚总坛 L2.0 阶梯雄城山台 + L2.5 内殿玄墨坛 + 北翼 L2.2
  if (wx > 20800 && wy > 6200 && wy < 13400) {
    // 铁闸关：嵌入南北山势的棱角关隘台地（告别孤立椭圆）
    const dIron = angularDist(
      wx - 23700 + w1x * 0.35 + cragX * 0.85,
      wy - 9600 + w1y * 0.35 + cragY * 0.85,
      1420,
      2180,
      0.985,
      0.17,
      0.55,
    );
    const ironMask = smoothstep(1.03, 0.95, dIron);
    if (ironMask > 0) {
      rawH = Math.max(rawH, lerp(rawH, 1.50, ironMask));
    }

    // 凉州镇抚总坛：背倚东山、棱角森严的阶梯雄城高台（与东侧 L3 群山自然嵌合，告别独立正圆）
    const dCitadel = angularDist(
      wx - 28550 + cragX * 0.62 + micro * 0.6,
      wy - 9600 + cragY * 0.68 + micro * 0.6,
      2350,
      2360,
      1,
      0,
      0.66,
    );
    const citMask = smoothstep(1.02, 0.975, dCitadel);
    if (citMask > 0) {
      rawH = Math.max(rawH, lerp(rawH, 2.02, citMask));
      const dSanctum = angularDist(wx - 29580 + cragX * 0.25, wy - 9600 + cragY * 0.25, 920, 1180, 1, 0, 0.68);
      const sanctumMask = smoothstep(1.04, 0.94, dSanctum) * citMask;
      if (sanctumMask > 0) rawH = lerp(rawH, 2.50, sanctumMask);
    }

    const dNorthWing = angularDist(wx - 26920 + cragX * 0.45, wy - 7450 + cragY * 0.45, 620, 480, 0.95, -0.31, 0.48);
    const nwMask = smoothstep(1.05, 0.92, dNorthWing);
    if (nwMask > 0) {
      rawH = Math.max(rawH, lerp(rawH, 2.20, nwMask));
    }
  }

  // F. 干涸古河床与东南水门暗道（下切至 L0.0，自然蜿蜒曲岸，彻底消除直尺方框河床！）
  let waterDepth = 0;
  let riverValleyCut = 0;
  if (bucket.riverSegs.length > 0) {
    const rv = distToBucketSegs(wx + w1x * 0.22 + cragX * 0.35, wy + w1y * 0.22 + cragY * 0.35, bucket.riverSegs, RIVER_PAD);
    const valleyFactor = smoothstep(rv.width * 1.75, rv.width * 1.26, rv.dist);
    const riverCut = valleyFactor * (1 - platMask);
    riverValleyCut = riverCut;
    if (riverCut > 0.001) {
      rawH = lerp(rawH, 0.05 + detail * 0.12, riverCut);
    }
    const channelW = rv.width * 0.28 * (0.76 + 0.36 * noise2(wx * 0.0018, wy * 0.0018));
    waterDepth = smoothstep(channelW * 1.25, channelW * 0.30, rv.dist) * (1 - platMask);
  }
  // 广域南带古河床冲积平谷（带大振幅自然曲岸与丹霞冲沟，四面全平滑过渡，严禁任何横平竖直硬切线！）
  if (wy > 11200 && wy < 19200 && wx > 3800 && wx < 26800) {
    const bankWaveY = Math.sin(wx * 0.00038 + 0.7) * 340 + w1y * 0.68 + cragY * 0.82;
    const bankWaveX = Math.sin(wy * 0.00055) * 280 + w1x * 0.65 + cragX * 0.75;
    // 南缘自然蜿蜒退坡（保证 Y<=17200 旧核心大陆零偏移，同时彻底消灭 wy=17900 处 1px 直线阶跃断崖！）
    const southBankWave = Math.sin(wx * 0.00024 + 0.4) * 380 + Math.cos(wx * 0.00058) * 160 + cragY * 0.48;
    const southBankY = 18120 + southBankWave;
    const southFloor = smoothstep(12260, 12520, wy + bankWaveY)
      * smoothstep(southBankY + 340, southBankY - 220, wy)
      * smoothstep(4520, 4880, wx + bankWaveX)
      * smoothstep(25880, 25480, wx + bankWaveX * 0.85)
      * (1 - platMask);
    if (southFloor > 0) {
      rawH = lerp(rawH, Math.min(rawH, 0.05 + detail * 0.10), southFloor);
    }
  }

  // F2. Phase D-Polish 3 倍大陆山水级有机地质构造（彻底消灭十字直线与空平板！旧大陆 X<30200 && Y<17200 零位移！）
  // F2-a) 东境「断雷山脉」（蜿蜒锯齿峰链，仅在 Y≈6200 劈出断雷深渊供铁索桥跨越，南端敞开主河奔向百丈巨瀑）
  if (wx > 29900 && wx < 34200 && wy > 1400 && wy < 17200) {
    const bridgeNear = smoothstep(1250, 420, Math.abs(wy - 6200));
    const ridgeCurve = (1 - bridgeNear) * (Math.sin(wy * 0.00042) * 520 + Math.cos(wy * 0.00095) * 240) + cragX * 0.72;
    const dEastDiv = Math.abs(wx - (31350 + ridgeCurve));
    const eastRidge = smoothstep(820, 340, dEastDiv) * smoothstep(16800, 15500, wy);
    const bridgeGap = smoothstep(660, 260, Math.abs(wy - 6200));
    const ridgeFinal = eastRidge * (1 - bridgeGap);
    if (ridgeFinal > 0.01) {
      rawH = Math.max(rawH, lerp(rawH, 3.08 + detail * 0.45, ridgeFinal));
    }
    if (bridgeGap > 0.01) {
      const chasmSpan = smoothstep(580, 220, Math.abs(wx - 31200)) * bridgeGap;
      if (chasmSpan > 0.01) {
        rawH = lerp(rawH, 0.24, chasmSpan * 0.92);
      }
    }
  }

  // F2-b) 极东「断雷峡谷」(L1.00) 与「紫电雷台」(多级锯齿雷山：L2.0 外台 + L2.52 雷坛孤峰 + L3.08 环北/东雷峰 + 深切焦岩裂谷！)
  if (wx > 33800 && wy < 19400) {
    const tCurveX = Math.sin(wy * 0.00038 + 0.5) * 1150 + w1x * 0.85 + cragX * 0.88;
    const tCurveY = Math.sin(wx * 0.00032 - 0.8) * 1180 + w1y * 0.85 + cragY * 0.88;
    const thunderEdgeX = smoothstep(35800, 37200, wx + tCurveX);
    const thunderEdgeY = smoothstep(18450, 16900, wy + tCurveY);
    const thunderMask = thunderEdgeX * thunderEdgeY;
    if (thunderMask > 0.01) {
      rawH = Math.max(rawH, lerp(rawH, 2.02 + detail * 0.28, thunderMask));
    }
    // 紫电雷台核心「天雷玄坛」高台 L2.52 (47600, 8200) — 多叶锯齿火山方台
    const dStormAltar = angularDist(wx - 47600 + cragX * 0.72, wy - 8200 + cragY * 0.72, 2650, 2150, 0.94, -0.34, 0.52);
    const stormAltarM = smoothstep(1.05, 0.90, dStormAltar) * thunderMask;
    if (stormAltarM > 0.01) {
      rawH = Math.max(rawH, lerp(rawH, 2.52 + detail * 0.22, stormAltarM));
    }
    // 4 座雷台锯齿玄岩峰脊（打破平板，构筑险峻雷山剪影，刻意绕开断雷引电烽 41200,9600！）
    const thunderPeaks = [
      [39400, 4600, 2250, 1380, 0.95, 0.31, 3.06],
      [44600, 14200, 2650, 1450, 0.96, -0.28, 3.04],
      [51200, 13400, 2100, 1850, 0.92, 0.39, 3.08],
      [43200, 4200, 1850, 1180, 0.98, -0.20, 2.56],
    ];
    for (let k = 0; k < thunderPeaks.length; k++) {
      const tp = thunderPeaks[k];
      const dp = angularDist(wx - tp[0] + cragX * 0.85, wy - tp[1] + cragY * 0.85, tp[2], tp[3], tp[4], tp[5], 0.48);
      if (dp < 1.08) {
        rawH = Math.max(rawH, lerp(rawH, tp[6] + detail * 0.36, smoothstep(1.05, 0.86, dp)));
      }
    }
    // 雷台西南焦岩深谷（下切至 L1.0 形成双层玄崖落差，位于 38800, 12800）
    const dThVal = angularDist(wx - 38800 + w1x * 0.6, wy - 12800 + w1y * 0.6, 2100, 1450, 0.92, 0.38, 0.42);
    if (dThVal < 1.06) {
      rawH = lerp(rawH, 1.04 + detail * 0.16, smoothstep(1.04, 0.82, dThVal) * 0.92);
    }
  }

  // F2-c) 苍茫大草原（西南广袤牧野：L0.06 起伏绿原 + L1.02 环缘风蚀草原台地 + 月弦牧湖 + 蜿蜒野河！）
  if (wy > 16400 && wx < 33200) {
    const southDivWave = Math.sin(wx * 0.00024 + 0.4) * 580 + Math.cos(wx * 0.00058) * 260 + cragY * 0.72;
    const southRidge = smoothstep(540, 190, Math.abs(wy - (17920 + southDivWave)))
      * smoothstep(16650, 17350, wy)
      * smoothstep(4650, 5600, wx)
      * smoothstep(29800, 28200, wx);
    if (southRidge > 0.01) {
      rawH = Math.max(rawH, lerp(rawH, 1.04 + detail * 0.24, southRidge));
    }
    const steppeEastBound = 31400 + Math.sin(wy * 0.00032 + 1.1) * 1450 + w1x * 0.8;
    const steppeFloor = smoothstep(18080, 18720, wy + southDivWave * 0.55)
      * smoothstep(steppeEastBound + 750, steppeEastBound - 650, wx);
    if (steppeFloor > 0.01) {
      rawH = lerp(rawH, 0.06 + detail * 0.14, steppeFloor);
    }

    // 苍茫草原 5 座错落牧野风蚀台地与缓山丘（L1.02–L2.04，刻意避开牧野望风烽 15800,24600 与主驿道！）
    const steppeBluffs = [
      [6200,  28600, 2850, 1850, 0.96, -0.28, 1.06],
      [12600, 30400, 3100, 1650, 0.98, 0.18,  2.02],
      [22400, 29800, 2750, 1750, 0.94, -0.34, 1.08],
      [19600, 20600, 2450, 1380, 0.95, 0.31,  1.06],
      [8800,  19800, 1950, 1080, 0.97, -0.24, 1.04],
    ];
    for (let k = 0; k < steppeBluffs.length; k++) {
      const sb = steppeBluffs[k];
      const db = angularDist(wx - sb[0] + cragX * 0.80, wy - sb[1] + cragY * 0.80, sb[2], sb[3], sb[4], sb[5], 0.44);
      if (db < 1.08) {
        rawH = Math.max(rawH, lerp(rawH, sb[6] + detail * 0.26, smoothstep(1.05, 0.85, db)));
      }
    }
    // 草原明珠「月弦牧湖」(13800, 26200) — 下凹浅水碧湖
    const dSteppeLake = Math.hypot((wx - 13800 + cragX * 0.45) / 1450, (wy - 26200 + cragY * 0.45) / 860);
    if (dSteppeLake < 1.12) {
      const lkM = smoothstep(1.10, 0.58, dSteppeLake);
      rawH = lerp(rawH, -0.02, lkM);
      if (lkM > waterDepth) waterDepth = lkM;
    }
  }

  // F2-d) 东南「百丈落日巨瀑」悬崖断层 & 「苍翠雨林」喀斯特秘境盆地 (L-1.00 潭谷 + 桂林式黛青石峰 L0.04/L1.04 + 翡翠碧湖！)
  if (wx > 29600 && wy > 16800) {
    // 瀑口上游东南河坪 (X: 30200..34600, Y: 16900..18360) 平稳保持 L0.02 河岸
    const lipShelf = smoothstep(30000, 31400, wx) * smoothstep(35100, 34250, wx)
      * smoothstep(16800, 17450, wy) * smoothstep(18450, 18260, wy);
    if (lipShelf > 0.01) {
      rawH = lerp(rawH, 0.04 + detail * 0.08, lipShelf);
    }

    // 苍翠雨林大盆地：瀑口段 (33600, 18440) 保持真陡峭百丈悬崖，两侧向东延展为大振幅曲折山崖！
    const nearWaterfallX = smoothstep(680, 240, Math.abs(wx - 33600));
    const rfRimY = 18440 + (1 - nearWaterfallX) * (
      Math.sin((wx - 33600) * 0.00028) * 1120
      + Math.cos((wx - 33600) * 0.00062) * 420
      + w1y * 0.72 + cragY * 0.78
    );
    const rfSouth = smoothstep(rfRimY - 82, rfRimY + 82, wy);
    const rfWestCurve = 31300 + Math.sin(wy * 0.00032 + 1.1) * 1450 + w1x * 0.80;
    const rfEast = smoothstep(rfWestCurve - 680, rfWestCurve + 680, wx);
    const rainforestBasin = rfSouth * rfEast;
    if (rainforestBasin > 0.005) {
      rawH = lerp(rawH, -1.00 + detail * 0.14, rainforestBasin);
    }

    // Phase E1-R1 苍翠雨林 5 座桂林喀斯特孤峰翠台（避开 5 条河系、古榕天坑与上林高台！）
    const karstPeaks = [
      [39800, 19900, 1450, 1050, 0.94, 0.34,  0.08],
      [43600, 21200, 1950, 1380, 0.96, -0.28, 1.04],
      [39100, 28600, 2100, 1450, 0.92, 0.38,  0.08],
      [48200, 26600, 1950, 1450, 0.95, -0.31, 1.06],
      [51600, 25000, 1650, 1180, 0.93, -0.36, 1.04],
    ];
    for (let k = 0; k < karstPeaks.length; k++) {
      const kp = karstPeaks[k];
      const dk = angularDist(wx - kp[0] + cragX * 0.85, wy - kp[1] + cragY * 0.85, kp[2], kp[3], kp[4], kp[5], 0.42);
      if (dk < 1.08) {
        rawH = Math.max(rawH, lerp(rawH, kp[6] + detail * 0.24, smoothstep(1.05, 0.84, dk)));
      }
    }

    // 百丈落日巨瀑瀑底「苍翠碧潭」(33600, 18820) + 中心「翡翠幽湖」(42600, 26400)
    const dPlungePool = Math.hypot((wx - 33600) / 480, (wy - 18840) / 310);
    if (dPlungePool < 1.15 && wy > 18480) {
      const ppM = smoothstep(1.12, 0.48, dPlungePool);
      if (ppM > waterDepth) waterDepth = ppM;
    }
    const dJadeLagoon = Math.hypot((wx - 42600 + cragX * 0.5) / 1720, (wy - 26400 + cragY * 0.5) / 1180);
    if (dJadeLagoon < 1.12) {
      const jlM = smoothstep(1.10, 0.52, dJadeLagoon);
      rawH = lerp(rawH, -1.02, jlM);
      if (jlM > waterDepth) waterDepth = jlM;
    }
  }

  // G. 四周 1,400 px L3 自然群山环廓（自然连绵锯齿峰峦，消除四方直尺边框）
  const edgeWaveX = w1x * 0.85 + cragX * 0.90 + Math.sin(wy * 0.00052) * 210;
  const edgeWaveY = w1y * 0.85 + cragY * 0.90 + Math.sin(wx * 0.00044) * 230;
  const edgeDist = Math.min(
    wx + edgeWaveX,
    WORLD_W - wx - edgeWaveX,
    wy + edgeWaveY,
    WORLD_H - wy - edgeWaveY,
  );
  const rimMount = smoothstep(1520, 1240, edgeDist);
  if (rimMount > 0) {
    rawH = Math.max(rawH, lerp(rawH, 3.12 + detail * 0.55, rimMount));
  }

  // 离散阶梯等高线化
  let h = terraceHeight(rawH, 8.4);

  // Phase E1-R1 苍翠雨林三阶跌水立体地貌（在整数阶梯后精雕 -0.58 上林高台 / -1.00 中层泽域 / -1.40 深渊古榕天坑！）
  if (wx > 30800 && wy > 18200 && h < -0.50) {
    // 第一阶：上林瀑源/东溪/西南高林台地（z = -0.58，与中层形成 0.42 层真实青苔矮崖落差）
    const upperTerraces = [
      [48600, 23200, 3850, 2950, 0.96, -0.26],
      [37400, 20600, 2450, 1450, 0.94,  0.32],
      [35200, 29400, 3250, 2450, 0.97,  0.22],
    ];
    for (let k = 0; k < upperTerraces.length; k++) {
      const ut = upperTerraces[k];
      const du = angularDist(wx - ut[0] + cragX * 0.65, wy - ut[1] + cragY * 0.65, ut[2], ut[3], ut[4], ut[5], 0.44);
      if (du < 1.06) {
        h = lerp(h, -0.58, smoothstep(1.04, 0.91, du));
      }
    }
    // 第三阶：深渊古榕天坑 (43800, 29400) 与东林幽谷（下沉至 z = -1.40！）
    const sinkholes = [
      [43800, 29400, 2450, 1950, 0.96, -0.26],
      [49800, 29800, 2850, 2150, 0.94,  0.30],
    ];
    for (let k = 0; k < sinkholes.length; k++) {
      const sk = sinkholes[k];
      const ds = angularDist(wx - sk[0] + cragX * 0.55, wy - sk[1] + cragY * 0.55, sk[2], sk[3], sk[4], sk[5], 0.36);
      if (ds < 1.06) {
        h = lerp(h, -1.40, smoothstep(1.04, 0.90, ds));
      }
    }
  }

  // 负海拔规则：旧大陆浅水溪床下凹至 -0.18；雨林三阶河槽按所在阶梯分别下凹至 -0.78 / -1.18 / -1.62！
  if (waterDepth > 0.02 && h < 0.35) {
    const bedFloor = h < -1.20 ? -1.62 : (h < -0.78 ? -1.18 : (h < -0.35 ? -0.78 : -0.18));
    h = Math.max(bedFloor, h - waterDepth * 0.16);
  }

  // G1a. 西风沙口连绵风蚀沙丘波浪（仅柔化开阔 L1.0 沙漠平地，最大坡度 <= 0.0095、ny <= 0.0036，全向畅通无阻！）
  if (wx > 1900 && wx < 8400 && wy > 6900 && wy < 12300) {
    const flatL1 = smoothstep(0.18, 0.03, Math.abs(h - 1.0));
    const westBox = smoothstep(1900, 2600, wx) * smoothstep(8400, 7600, wx)
      * smoothstep(6900, 7500, wy) * smoothstep(12300, 11700, wy);
    const duneMask = flatL1 * westBox;
    if (duneMask > 0.005) {
      const phase = wx * 0.0044 + wy * 0.0021 + Math.sin(wy * 0.0014 + wx * 0.0006) * 1.15;
      const duneShape = Math.sin(phase) + 0.18 * Math.sin(phase * 2.0 - 0.45);
      h += duneShape * 0.19 * duneMask;
    }
  }

  // G1a1. Phase D 苍茫大草原超缓起伏草浪（仅作用于 Y > 19200 && X < 26200 的草原平地，最大坡度 <= 0.004）
  if (wx > 2200 && wx < 26400 && wy > 19000 && wy < 32800) {
    const flatSteppe = smoothstep(0.22, 0.05, Math.abs(h - 0.06));
    const stBox = smoothstep(2200, 3200, wx) * smoothstep(26400, 25200, wx)
      * smoothstep(19000, 20000, wy) * smoothstep(32800, 31600, wy);
    const stMask = flatSteppe * stBox;
    if (stMask > 0.005) {
      const wave = Math.sin(wx * 0.0011 + wy * 0.0007) * 0.10 + Math.cos(wx * 0.0005 - wy * 0.0012) * 0.06;
      h += wave * stMask;
    }
  }

  // G1a2. 西南大漠巨型「月牙绿洲」下凹盆地 (6800, 15550, 跨度 4200×3000 px)：
  // 外围沙丘脊环绕（北高 L0.96、南缓 L0.54），内降为 1840×820 碧泉大湖（浅滩可涉 z=-0.14 / 东西深潭 z=-0.34 / 湖心莲洲 z=+0.08）！
  if (wx > 3100 && wx < 10500 && wy > 12800 && wy < 18250) {
    const odx = (wx - 6800) / 2120;
    const ody = (wy - 15550) / 1520;
    const ou2 = odx * odx + ody * ody;
    if (ou2 < 3.2) {
      const oAng = Math.atan2(ody, odx);
      const oWob = Math.sin(oAng * 3.0 + 0.6) * 0.042 + Math.cos(oAng * 5.0 - 0.8) * 0.018;
      const ou = Math.sqrt(ou2) + oWob;
      const northBias = clamp(0.76 - ody * 0.24, 0.50, 0.98);
      const outerRise = smoothstep(1.68, 1.04, ou);
      const innerDesc = smoothstep(0.42, 0.98, ou);
      const rimH = outerRise * innerDesc * northBias;
      const duneRip = Math.sin(wx * 0.0038 + wy * 0.0019) * 0.038 * outerRise * innerDesc;
      // 绿洲外围北沙脊遇古河道自然收口，绝不掩埋或截断古河水流！
      const zOasis = (rimH + duneRip) * (1 - smoothstep(0.12, 0.68, riverValleyCut));

      const lx = (wx - 6800) / 920;
      const lBend = (1 - clamp(lx * lx, 0, 1)) * 138;
      const ly = (wy - (15575 + lBend)) / 410;
      const lu = Math.hypot(lx, ly);
      const oWater = smoothstep(1.06, 0.72, lu);
      const oDeep = smoothstep(0.76, 0.34, lu);

      const isletU = Math.hypot((wx - 6820) / 215, (wy - 15725) / 118);
      const isletMask = smoothstep(1.22, 0.38, isletU);

      // 保障北岸木栈桥与南岸水中汀步石通道始终为浅水可涉，直达湖心莲洲！
      const pierBand = smoothstep(82, 32, Math.abs(wx - 6800)) * smoothstep(15050, 15200, wy) * smoothstep(15700, 15580, wy);
      const stepBand = smoothstep(86, 34, Math.abs(wx - 6820)) * smoothstep(15760, 15850, wy) * smoothstep(16240, 16120, wy);
      const walkwayMask = clamp(Math.max(pierBand, stepBand), 0, 1);

      const effOasisWater = oWater * (1 - isletMask);
      const effDeep = oDeep * (1 - isletMask) * (1 - walkwayMask);

      if (zOasis > h && h < 1.25) {
        h = zOasis;
      }
      if (effOasisWater > 0.01) {
        const bedZ = lerp(-0.14, -0.34, effDeep);
        h = lerp(h, bedZ, effOasisWater);
        if (effOasisWater > waterDepth) waterDepth = effOasisWater;
      }
      if (isletMask > 0.01) {
        h = Math.max(h, lerp(h, 0.08, isletMask));
      }
    }
  }

  // G1b. 北域雪岭双层错台雪崖（L1.0 -> 宽厚 L1.50 雪檐错台 -> L2.00 主雪岭，打破单面平顶蛋糕层！）
  if (wy > 4350 && wy < 5750 && wx > 15450 && wx < 23650) {
    const ledgeX = smoothstep(15450, 16150, wx) * smoothstep(23650, 22950, wx);
    const ledgeY = smoothstep(5340, 5210, northY);
    const ledgeMask = ledgeX * ledgeY;
    if (ledgeMask > 0.005 && h < 1.52) {
      h = Math.max(h, lerp(h, 1.50, ledgeMask));
    }
  }

  // G2. Phase 4.5 据点微地形高台（平顶陡缘，位于阶梯化之后、斜坡石阶之前，保证顶面平整且立面峻峭可触发天降暗杀）
  const mTerraces = bucket.microTerraces;
  for (let i = 0; i < mTerraces.length; i++) {
    const mt = mTerraces[i];
    const dm = angularDist(wx - mt.cx, wy - mt.cy, mt.rx, mt.ry, mt.cosA, mt.sinA, mt.sq);
    if (dm < 1.08) {
      const m = smoothstep(1.03, 0.92, dm);
      if (m > 0) {
        h = Math.max(h, lerp(h, mt.z, m));
      }
    }
  }

  // H. 叠加自然斜坡与盘山石阶（仅查本空间桶内斜坡）
  let road = 0;
  let stone = 0;
  const ramps = bucket.ramps;
  for (let i = 0; i < ramps.length; i++) {
    const rp = ramps[i];
    const seg = distToSegment(wx, wy, rp.x1, rp.y1, rp.x2, rp.y2);
    if (seg.dist < rp.w + rp.feather) {
      const m = smoothstep(rp.w + rp.feather, rp.w * 0.62, seg.dist);
      const targetZ = lerp(rp.z1, rp.z2, smoothstep(0.03, 0.97, seg.t));
      h = lerp(h, targetZ, m);
      const pathW = rp.w * (0.42 + 0.06 * Math.sin(seg.t * 5));
      const track = smoothstep(pathW + 14, pathW * 0.55, seg.dist);
      if (track * 0.95 > road) road = track * 0.95;
      if (rp.stone && track > 0.12) stone = 1;
    }
  }

  // I. 古驿道土路纹理权重
  if (bucket.roadSegs.length > 0) {
    const rd = distToBucketSegs(wx + warpX * 0.05, wy + warpY * 0.05, bucket.roadSegs, ROAD_PAD);
    const roadM = smoothstep(rd.width * 1.35, rd.width * 0.45, rd.dist);
    if (roadM * 0.85 > road) {
      const inEastChasm = wx > 14320 && wx < 14880 && Math.abs(wy - 9600) < 260;
      if (!inEastChasm) road = roadM * 0.85;
    }
  }

  out.z = h;
  out.river = waterDepth;
  out.road = road;
  out.stone = stone;
  return out;
}

/** 查询点是否位于已激活的桥梁上（覆盖高度与通行权） */
export function sampleBridgeAt(wx, wy, facts = null) {
  const hasFact = (k) => {
    if (!k) return true;
    if (!facts) return false;
    return typeof facts.has === 'function' ? Boolean(facts.has(k)) : Boolean(facts[k]);
  };
  for (let i = 0; i < CONTINENT_BRIDGES.length; i++) {
    const b = CONTINENT_BRIDGES[i];
    if (!hasFact(b.requiresFact)) continue;
    const seg = distToSegment(wx, wy, b.x1, b.y1, b.x2, b.y2);
    if (seg.dist <= b.halfW) {
      const arch = b.archLift ? Math.sin(seg.t * Math.PI) * b.archLift : 0;
      return {
        id: b.id,
        kind: b.kind,
        z: lerp(b.z1, b.z2, seg.t) + arch,
      };
    }
  }
  return null;
}
