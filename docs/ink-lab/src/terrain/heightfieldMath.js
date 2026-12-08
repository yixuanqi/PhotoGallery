// Phase 2: 32,000 × 19,000 连续高度场权威数学核 + 608 格 (1024×1024) 空间基元分桶索引
// - 采用三级地质构造域扭曲（宏观板块 + 中频丹霞棱脊 + 微观岩面凿刻）与多叶棱角超椭圆组合，
//   塑造自然险峻的丹霞方山、雅丹长脊、锯齿雪岭与蜿蜒河谷，彻底杜绝椭圆/胶囊/直尺矩形拼接感；
// - Layer 0 粗表与 Layer 1 高清瓦片共用同一 evaluateHeightPoint()，保证 1024 px 瓦片边界零接缝。

import { clamp, distToSegment, fbm, lerp, noise2, smin, smoothstep } from '../core/math.js';
import {
  CONTINENT_BRIDGES,
  CONTINENT_RAMPS,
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

  const dBurnt = Math.hypot((x - 20200) / 2600, (y - 9500) / 1850);
  const burnt = smoothstep(1.18, 0.25, dBurnt) * smoothstep(0.45, 0.95, z);

  const dCitadel = Math.hypot((wx - 28400) / 2450, (wy - 9650) / 2550);
  const citadel = smoothstep(1.08, 0.45, dCitadel);

  const river = smoothstep(0.62, 0.14, z);

  const danxia = clamp(
    smoothstep(1.30, 0.72, dPlat)
    + smoothstep(9400, 3200, x) * smoothstep(6400, 9000, y) * smoothstep(13800, 11400, y) * 0.88,
    0,
    1,
  );

  const res = out || { snow: 0, burnt: 0, citadel: 0, river: 0, danxia: 0 };
  res.snow = clamp(snow, 0, 1);
  res.burnt = clamp(burnt, 0, 1);
  res.citadel = clamp(citadel, 0, 1);
  res.river = clamp(river, 0, 1);
  res.danxia = danxia;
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
  if (wy < 8400) {
    const northY = wy + w1y * 0.95 + cragY * 0.90 + micro;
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
    // 极北 L3 雪峰山脉（大跨度起伏峰峦）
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
  if (bucket.riverSegs.length > 0) {
    const rv = distToBucketSegs(wx + w1x * 0.22 + cragX * 0.35, wy + w1y * 0.22 + cragY * 0.35, bucket.riverSegs, RIVER_PAD);
    const valleyFactor = smoothstep(rv.width * 1.75, rv.width * 1.26, rv.dist);
    const riverCut = valleyFactor * (1 - platMask);
    if (riverCut > 0.001) {
      rawH = lerp(rawH, 0.05 + detail * 0.12, riverCut);
    }
    const channelW = rv.width * 0.28 * (0.76 + 0.36 * noise2(wx * 0.0018, wy * 0.0018));
    waterDepth = smoothstep(channelW * 1.25, channelW * 0.30, rv.dist) * (1 - platMask);
  }
  // 广域南带古河床冲积平谷（带大振幅自然曲岸与丹霞冲沟，严禁横平竖直切割线）
  if (wy > 11200 && wy < 17900 && wx > 3800 && wx < 26800) {
    const bankWaveY = Math.sin(wx * 0.00038 + 0.7) * 340 + w1y * 0.68 + cragY * 0.82;
    const bankWaveX = Math.sin(wy * 0.00055) * 280 + w1x * 0.65 + cragX * 0.75;
    const southFloor = smoothstep(12260, 12520, wy + bankWaveY)
      * smoothstep(4520, 4880, wx + bankWaveX)
      * smoothstep(25880, 25480, wx + bankWaveX * 0.85)
      * (1 - platMask);
    if (southFloor > 0) {
      rawH = lerp(rawH, Math.min(rawH, 0.05 + detail * 0.10), southFloor);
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

  // 负海拔规则：浅水溪床微下凹 z ∈ [-0.18, 0.00)
  if (waterDepth > 0.02 && h < 0.35) {
    h = Math.max(-0.18, h - waterDepth * 0.16);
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
    // 内联 distToSegment（算术顺序完全一致），彻底消除每格每斜坡一次的对象分配与 GC 压力
    const rdx = rp.x2 - rp.x1;
    const rdy = rp.y2 - rp.y1;
    const rl2 = rdx * rdx + rdy * rdy || 1;
    const segT = clamp(((wx - rp.x1) * rdx + (wy - rp.y1) * rdy) / rl2, 0, 1);
    const segDist = Math.hypot(wx - (rp.x1 + rdx * segT), wy - (rp.y1 + rdy * segT));
    if (segDist < rp.w + rp.feather) {
      const m = smoothstep(rp.w + rp.feather, rp.w * 0.62, segDist);
      const targetZ = lerp(rp.z1, rp.z2, smoothstep(0.03, 0.97, segT));
      h = lerp(h, targetZ, m);
      const pathW = rp.w * (0.42 + 0.06 * Math.sin(segT * 5));
      const track = smoothstep(pathW + 14, pathW * 0.55, segDist);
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
