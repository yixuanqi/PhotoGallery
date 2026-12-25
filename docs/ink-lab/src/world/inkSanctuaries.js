// 路线一升级版 · 十倍「大漠月牙绿洲（下凹盆地 + 游鱼 + 涉水交互）」 + 「高山流水 · 青绿竹海秘境」
// 1) 十倍大漠月牙绿洲 (6800, 15550, 盆地跨度 ~3600×2600 px)：
//    - 真实由外到内缓降盆地：外圈暖金流沙丘脊 (L0.88) -> 中环青苔胡杨垂柳林 (L0.45) -> 浅滩碧泉湖 (-0.14) + 湖心莲洲 (L0.07)；
//    - 58 处 10 种非重复离线水墨植物（4 型胡杨 + 2 型垂柳 + 2 型红柳灌丛 + 2 型苍松 + 柔墨水苇 + 斧劈皴石），告别单调贴片；
//    - 丰富湖畔景致：北岸临水木栈桥、湖心碧泉水榭、南岸水中汀步石、西岸驼铃古肆遗迹、东岸清泉石眼、4 只丹顶仙鹤；
//    - 22 尾水墨游鱼（朱砂锦鲤 / 玄墨游鲤 / 青银细鱼）+ 零新键水体交互：涉水踏浪涟漪、静步聚鱼、投石惊鱼跃水、斩水激浪、E 捕锦鲤/采白莲/栈桥观鱼/饮清泉！
// 2) 高山流水 · 青绿竹海秘境 (21400, 13150)：保持完整，无缝衔接「琴魔 · 素商」。

import { paintWetStone } from '../render/wildInk.js';
import { clamp, lerp } from '../core/math.js';
import { CLIFF_H } from '../terrain/continentSpec.js';
import { createInkWashSpriteBank, paintWetWashBlob } from '../render/inkWashSprites.js';

const INK_LINE = '#1b140f';
const DOMAIN_INK = '#110f0d';

export const INK_SANCTUARY_SPECS = Object.freeze([
  {
    id: 'sanctuary_crescent_oasis',
    factKey: 'sanctuary_seen_crescent_oasis',
    name: '大漠月牙绿洲 · 碧泉莲洲',
    shortName: '月牙绿洲',
    subTitle: '大漠秘境 · 沙丘环抱碧泉，锦鲤戏莲，水榭凌波',
    regionId: 'south_river',
    x: 6800,
    y: 15550,
    rx: 2080,
    ry: 1480,
    interactX: 7780,
    interactY: 15560,
    interactPrompt: 'E · 掬饮月牙清泉',
    verse: ['大漠沙丘合碧湾，胡杨垂柳映清澜。', '游鱼跃水莲初绽，暂寄孤锋半日闲。'],
  },
  {
    id: 'sanctuary_bamboo_gorge',
    factKey: 'sanctuary_seen_bamboo_gorge',
    name: '高山流水 · 青绿竹海秘境',
    shortName: '青绿竹海',
    subTitle: '青绿秘境 · 飞瀑清溪绕翠竹听琴台',
    regionId: 'south_river',
    x: 21400,
    y: 13150,
    rx: 920,
    ry: 740,
    interactX: 21710,
    interactY: 12980,
    interactPrompt: 'E · 抚琴听水（高山流水）',
    verse: ['青绿重山泻玉泉，翠竹摇风入七弦。', '高山流水知音在，一曲松涛散旧烟。'],
  },
]);

function hashS(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** 精确采样巨型月牙碧泉湖水深（0=陆地/莲洲，0.01..0.55=浅滩可涉，0.55..1.0=深邃靛蓝潭心） */
function sampleOasisLakeWater(wx, wy, cx, cy) {
  const lx = (wx - cx) / 915;
  const bend = (1 - clamp(lx * lx, 0, 1)) * 138;
  const ly = (wy - (cy + 25 + bend)) / 405;
  const lu = Math.hypot(lx, ly);
  if (lu >= 1.02) return 0;
  const isletU = Math.hypot((wx - (cx + 20)) / 224, (wy - (cy + 175)) / 122);
  if (isletU <= 1.0) return 0;
  const shoreDepth = clamp((1.02 - lu) / 0.56, 0, 1);
  const isletFade = clamp((isletU - 1.0) / 0.34, 0, 1);
  return shoreDepth * isletFade;
}

/** 游鱼专用月牙湖可游水域场（自动留出湖心沙洲外缘、北木栈桥与南岸 8 块汀步石净空，杜绝穿石贴岸！） */
function sampleOasisFishWater(wx, wy, cx, cy) {
  const lx = (wx - cx) / 885;
  const bend = (1 - clamp(lx * lx, 0, 1)) * 138;
  const ly = (wy - (cy + 25 + bend)) / 382;
  const lu = Math.hypot(lx, ly);
  if (lu >= 0.98) return 0;
  // 湖心莲洲外扩安全环（补偿游鱼视觉下沉偏移）
  const isletU = Math.hypot((wx - (cx + 20)) / 258, (wy - (cy + 165)) / 146);
  if (isletU <= 1.0) return 0;
  // 避让南岸 8 块汀步石带 (x ≈ cx + 20, y ∈ [cy + 245, cy + 610])
  if (wy > cy + 235 && wy < cy + 625) {
    const stepDx = Math.abs(wx - (cx + 20));
    if (stepDx < 58) return 0;
  }
  // 避让北岸长木栈桥木桩带 (x ≈ cx, y ∈ [cy - 320, cy + 100])
  if (wy > cy - 325 && wy < cy + 105) {
    const pierDx = Math.abs(wx - cx);
    if (pierDx < 48) return 0;
  }
  const shoreDepth = clamp((0.98 - lu) / 0.50, 0, 1);
  const isletFade = clamp((isletU - 1.0) / 0.36, 0, 1);
  let structFade = 1.0;
  if (wy > cy + 235 && wy < cy + 625) {
    structFade = Math.min(structFade, clamp((Math.abs(wx - (cx + 20)) - 58) / 36, 0, 1));
  }
  if (wy > cy - 325 && wy < cy + 105) {
    structFade = Math.min(structFade, clamp((Math.abs(wx - cx) - 48) / 34, 0, 1));
  }
  return shoreDepth * isletFade * structFade;
}

/** 精确采样青绿竹海九曲清溪中心线（含下碧潭与浅滩伏流收尾，与离线水墨溪流图元 100% 同源！） */
function buildBambooStreamSpine(cx, cy) {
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
    const sub = 8;
    for (let s = 0; s < sub; s++) {
      const t = s / sub;
      const mt = 1 - t;
      spine.push({
        x: mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0],
        y: mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1],
      });
    }
  }
  spine.push({ x: ctrl[ctrl.length - 1][0], y: ctrl[ctrl.length - 1][1] });
  return spine;
}

/** 生成巨型月牙绿洲的自然生态布局（68 处非重复水墨林木灌丛 + 12 处岸石 + 32 丛柔苇 + 4 仙鹤 + 4 处采莲点） */
function buildGrandOasisProps(cx, cy, heightCache) {
  const flora = [];
  const pushFlora = (kind, variant, dx, dy, scale, flip = 1) => {
    const x = Math.round(cx + dx);
    const y = Math.round(cy + dy);
    flora.push({
      kind,
      variant,
      x,
      y,
      z: heightCache.sampleZ(x, y),
      scale,
      flip,
      seed: flora.length * 7.3 + variant * 2.1,
    });
  };

  // A. 临水烟雨垂柳（12 株，沿宽阔东西北岸与湖心莲洲畔错落垂丝）
  const willowSpots = [
    [-810, -45, 1.16, 0, 1], [-560, -210, 1.04, 1, -1], [575, -205, 1.10, 0, -1], [825, -35, 1.08, 1, 1],
    [-890, 210, 1.02, 0, 1], [905, 195, 1.05, 1, -1], [-465, 490, 0.96, 1, 1], [485, 480, 0.98, 0, -1],
    [-162, 138, 0.86, 0, 1], [198, 142, 0.84, 1, -1], [-310, -265, 0.92, 0, 1], [325, -258, 0.90, 1, -1],
  ];
  for (const [dx, dy, sc, v, fl] of willowSpots) pushFlora('willow', v, dx, dy, sc, fl);

  // B. 盆地中坡饱满多态胡杨群（20 株，聚散成 4 大自然林带，大小参差）
  const huyangSpots = [
    [-1120, -340, 1.34, 0, 1], [-920, -485, 1.12, 2, -1], [-1280, -110, 1.02, 1, 1],
    [-760, -410, 0.94, 3, -1], [-1180, 120, 1.18, 0, -1],
    [740, -460, 1.28, 2, -1], [980, -350, 1.12, 1, 1], [1190, -195, 0.98, 3, -1],
    [1140, 125, 1.22, 0, 1], [1310, -20, 0.92, 2, 1],
    [-1160, 380, 1.15, 1, 1], [-890, 560, 1.00, 3, -1], [-640, 640, 1.08, 0, 1], [-1290, 520, 0.88, 2, -1],
    [650, 610, 1.10, 1, -1], [920, 525, 1.20, 2, 1], [1180, 360, 0.96, 3, 1], [1320, 210, 0.92, 0, -1],
    [-220, -560, 1.06, 1, 1], [260, -545, 1.14, 0, -1],
  ];
  for (const [dx, dy, sc, v, fl] of huyangSpots) pushFlora('huyang', v, dx, dy, sc, fl);

  // C. 外圈高沙坡苍松（10 株，稳住大盆地远景格局）
  const pineSpots = [
    [-1420, -540, 1.24, 0, 1], [-620, -780, 1.16, 1, -1], [640, -750, 1.24, 0, -1], [1410, -490, 1.14, 1, 1],
    [-1480, 190, 1.12, 1, 1], [1490, 240, 1.14, 0, -1], [-980, 820, 1.08, 0, 1], [1020, 790, 1.10, 1, -1],
    [-265, -850, 1.15, 0, 1], [295, -830, 1.12, 1, -1], [1460, -120, 1.06, 1, -1],
  ];
  for (const [dx, dy, sc, v, fl] of pineSpots) pushFlora('pine', v, dx, dy, sc, fl);

  // D. 中低层红柳与苍翠灌丛（26 丛）
  const shrubSpots = [
    [-980, -210, 1.02, 0, 1], [-680, -300, 0.90, 1, -1], [-390, -350, 0.86, 0, 1], [410, -340, 0.90, 1, -1],
    [710, -290, 0.96, 0, -1], [990, -140, 0.92, 1, 1], [-1040, 130, 0.98, 0, -1], [-860, 340, 0.92, 1, 1],
    [-580, 520, 0.88, 0, 1], [-280, 595, 0.84, 1, -1], [290, 585, 0.86, 0, 1], [610, 510, 0.92, 1, -1],
    [880, 330, 0.96, 0, 1], [1050, 220, 0.88, 1, -1], [-1220, -320, 0.95, 0, 1], [1220, -300, 0.94, 0, -1],
    [-440, -640, 0.92, 0, 1], [450, -620, 0.90, 0, -1], [-1120, 620, 0.88, 0, 1], [1100, 590, 0.90, 0, -1],
    [-112, 220, 0.68, 1, 1], [136, 212, 0.70, 0, -1], [-195, -245, 0.76, 1, 1], [215, -240, 0.78, 0, -1],
    [-740, 440, 0.86, 1, 1], [760, 430, 0.86, 0, -1],
  ];
  for (const [dx, dy, sc, v, fl] of shrubSpots) pushFlora('shrub', v, dx, dy, sc, fl);

  // E. 岸边与洲际错落斧劈皴石（12 处）
  const shoreRocks = [
    [-895, -18, 0.82, 1, 1], [-660, -175, 0.70, 0, -1], [670, -165, 0.74, 1, -1], [905, 10, 0.80, 0, 1],
    [-770, 345, 0.68, 1, -1], [785, 335, 0.72, 1, 1], [-210, 198, 0.52, 1, 1], [238, 192, 0.54, 1, -1],
    [-390, -230, 0.62, 0, 1], [405, -225, 0.60, 0, -1], [-360, 515, 0.60, 1, 1], [380, 505, 0.62, 0, -1],
  ].map(([dx, dy, sc, v, fl]) => ({
    x: cx + dx, y: cy + dy, z: heightCache.sampleZ(cx + dx, cy + dy), scale: sc, variant: v, flip: fl,
  }));

  // F. 32 丛手绘柔墨水苇（沿 1840×820 宽阔曲岸错落点缀）
  const reeds = [];
  for (let i = 0; i < 34; i++) {
    const t = (i / 34) * Math.PI * 2 + 0.14;
    const lx = Math.cos(t);
    const bend = (1 - Math.min(1, lx * lx)) * 138;
    const rx = Math.round(cx + lx * (895 + hashS(i * 19) * 76));
    const ry = Math.round(cy + 25 + bend + Math.sin(t) * (392 + hashS(i * 23) * 48));
    if (Math.abs(rx - cx) < 92) continue;
    reeds.push({ x: rx, y: ry, z: heightCache.sampleZ(rx, ry), seed: i * 5.3 });
  }

  // G. 4 只栖泉丹顶仙鹤（立于东西浅滩）
  const cranes = [
    { x: cx - 720, y: cy + 86, face: 1, phase: 0.7 },
    { x: cx - 660, y: cy + 128, face: -1, phase: 2.1 },
    { x: cx + 715, y: cy + 78, face: -1, phase: 1.4 },
    { x: cx + 762, y: cy + 132, face: 1, phase: 3.1 },
  ].map((c) => ({ ...c, z: heightCache.sampleZ(c.x, c.y) }));

  // H. 4 处可交互「月牙白莲」采莲点（分布于东西浅湾荷丛）
  const lotusPickSpots = [
    { id: 'lotus_w',  x: cx - 545, y: cy + 168, pickedUntil: 0 },
    { id: 'lotus_e',  x: cx + 560, y: cy + 158, pickedUntil: 0 },
    { id: 'lotus_sw', x: cx - 285, y: cy + 298, pickedUntil: 0 },
    { id: 'lotus_se', x: cx + 312, y: cy + 295, pickedUntil: 0 },
  ].map((l) => ({ ...l, z: heightCache.sampleZ(l.x, l.y) }));

  return { flora, shoreRocks, reeds, cranes, lotusPickSpots };
}

/** 生成 30 尾水墨游鱼（严格校验出生在开阔水域 > 0.34，绝不卡死在莲洲或浅岸边缘！） */
function buildOasisFishSchool(cx, cy) {
  const fish = [];
  let attempts = 0;
  while (fish.length < 30 && attempts < 400) {
    attempts += 1;
    const i = fish.length;
    const ang = (i / 30) * Math.PI * 2 + (hashS(attempts * 13) - 0.5) * 0.25;
    const rad = 0.42 + hashS(attempts * 17 + 3) * 0.40;
    const cosA = Math.cos(ang);
    const bend = (1 - Math.min(1, cosA * cosA)) * 138;
    const fx = cx + cosA * 915 * rad;
    const fy = cy + 25 + bend + Math.sin(ang) * 405 * rad;
    // 严格确保出生点处于开阔水体中（远离莲洲、木栈桥与南岸汀步石，零卡死零穿石！）
    if (sampleOasisFishWater(fx, fy, cx, cy) < 0.34) continue;
    const species = i % 3 === 0 ? 'koi' : (i % 3 === 1 ? 'ink_carp' : 'dace');
    const orbitDir = i % 2 === 0 ? 1 : -1;
    fish.push({
      id: i,
      species,
      x: fx,
      y: fy,
      angle: ang + orbitDir * Math.PI * 0.5,
      orbitDir,
      speed: species === 'dace' ? 46 : 30,
      baseSpeed: species === 'dace' ? 46 : 30,
      size: species === 'koi' ? (1.08 + hashS(i * 7) * 0.26) : (species === 'ink_carp' ? (0.98 + hashS(i * 11) * 0.24) : 0.76),
      swimPhase: i * 1.37,
      turnTimer: 1.8 + hashS(i * 31) * 3.0,
      fleeTimer: 0,
      jumpZ: 0,
      jumpVz: 0,
      caughtCooldown: 0,
    });
  }
  return fish;
}

/** 生成宋元青绿山水「疏密聚散」竹海构图（4 大自然竹林聚落 + 溪畔垂柳 + 青绿灌丛 + 溪涧游鱼，完整保留琴魔战场清坪！） */
function buildBambooGorgeProps(cx, cy, heightCache) {
  const bamboos = [];
  // 4 组非对称竹海聚落（西崖密竹、北瀑云竹、东亭雅竹、南溪疏竹），告别机械圆环排布！
  const clusterCenters = [
    { dx: -440, dy: -220, rx: 220, ry: 210, count: 14 }, // 西北密竹
    { dx: -390, dy: 240,  rx: 210, ry: 185, count: 12 }, // 西南疏竹
    { dx: 410,  dy: -310, rx: 210, ry: 180, count: 11 }, // 东北听琴后林
    { dx: 460,  dy: 250,  rx: 225, ry: 195, count: 13 }, // 东南清溪竹影
    { dx: -195, dy: -560, rx: 140, ry: 110, count: 6 },  // 北瀑西岸云竹
    { dx: 210,  dy: -545, rx: 140, ry: 110, count: 6 },  // 北瀑东岸云竹
    { dx: -225, dy: 705,  rx: 135, ry: 105, count: 6 },  // 下碧潭西岸翠竹
    { dx: 235,  dy: 685,  rx: 135, ry: 105, count: 6 },  // 下碧潭东岸翠竹
  ];
  let idx = 0;
  for (let c = 0; c < clusterCenters.length; c++) {
    const cl = clusterCenters[c];
    for (let k = 0; k < cl.count; k++) {
      idx += 1;
      const a = hashS(idx * 17 + 3) * Math.PI * 2;
      const r = Math.pow(hashS(idx * 29 + 7), 0.58);
      const bx = Math.round(cx + cl.dx + Math.cos(a) * cl.rx * r);
      const by = Math.round(cy + cl.dy + Math.sin(a) * cl.ry * r);
      // 严守中央 430×350 琴魔清坪、上瀑碧潭、拱桥与听琴水榭净空！
      if (Math.hypot((bx - (cx + 50)) / 235, (by - (cy - 30)) / 185) < 1.0) continue;
      if (Math.hypot(bx - cx, by - (cy - 670)) < 175) continue;
      if (Math.hypot((bx - (cx + 22)) / 182, (by - (cy + 685)) / 108) < 1.0) continue;
      if (Math.hypot(bx - cx, by - (cy - 88)) < 155) continue;
      if (Math.hypot(bx - (cx + 310), by - (cy - 180)) < 150) continue;
      const nearStream = Math.abs(bx - cx) < 200;
      const variant = nearStream && hashS(idx * 41) < 0.45
        ? 1 // 临溪斜竹
        : (r > 0.78 && hashS(idx * 53) < 0.5 ? 2 : (idx % 5)); // 外缘穿插远景淡青雾竹与矮丛春笋
      bamboos.push({
        x: bx,
        y: by,
        z: heightCache.sampleZ(bx, by),
        variant,
        scale: 0.82 + hashS(idx * 37) * 0.36,
        flip: idx % 2 === 0 ? 1 : -1,
        seed: idx * 7.1,
        sliced: false,
        fallT: 0,
        fallDir: 1,
        shakeTimer: 0,
        shakeDir: 1,
        regrowTimer: 0,
      });
    }
  }

  // 点缀 3 株临水青绿垂柳、2 株苍松与 10 丛石绿灌木，打破纯竹林单调感！
  const accentFlora = [
    { kind: 'willow', variant: 0, dx: -175, dy: -610, scale: 0.96, flip: 1 },
    { kind: 'willow', variant: 1, dx: 188,  dy: -590, scale: 0.92, flip: -1 },
    { kind: 'willow', variant: 0, dx: 245,  dy: 325,  scale: 0.98, flip: -1 },
    { kind: 'pine',   variant: 0, dx: -540, dy: -460, scale: 1.12, flip: 1 },
    { kind: 'pine',   variant: 1, dx: 530,  dy: -420, scale: 1.08, flip: -1 },
    { kind: 'shrub',  variant: 1, dx: -165, dy: -260, scale: 0.84, flip: 1 },
    { kind: 'shrub',  variant: 1, dx: 215,  dy: -240, scale: 0.80, flip: -1 },
    { kind: 'shrub',  variant: 1, dx: -230, dy: 95,   scale: 0.88, flip: 1 },
    { kind: 'shrub',  variant: 1, dx: 265,  dy: 140,  scale: 0.86, flip: -1 },
    { kind: 'shrub',  variant: 1, dx: -135, dy: 340,  scale: 0.82, flip: 1 },
    { kind: 'shrub',  variant: 1, dx: 365,  dy: -80,  scale: 0.78, flip: -1 },
    { kind: 'shrub',  variant: 0, dx: -295, dy: -115, scale: 0.74, flip: 1 },
    { kind: 'shrub',  variant: 1, dx: 140,  dy: 465,  scale: 0.85, flip: -1 },
    { kind: 'willow', variant: 1, dx: -168, dy: 645,  scale: 0.94, flip: 1 },
    { kind: 'willow', variant: 0, dx: 196,  dy: 660,  scale: 0.92, flip: -1 },
    { kind: 'shrub',  variant: 1, dx: -130, dy: 795,  scale: 0.86, flip: 1 },
    { kind: 'shrub',  variant: 0, dx: 118,  dy: 785,  scale: 0.84, flip: -1 },
  ].map((f, i) => ({ ...f, x: cx + f.dx, y: cy + f.dy, z: heightCache.sampleZ(cx + f.dx, cy + f.dy), seed: i * 11.3 }));

  const mossRocks = [
    { x: cx - 155, y: cy - 610, sc: 0.82, flip: 1 },
    { x: cx + 158, y: cy - 595, sc: 0.78, flip: -1 },
    { x: cx - 155, y: cy - 355, sc: 0.72, flip: 1 },
    { x: cx + 148, y: cy - 335, sc: 0.68, flip: -1 },
    { x: cx - 190, y: cy + 40,  sc: 0.66, flip: 1 },
    { x: cx + 178, y: cy + 165, sc: 0.74, flip: -1 },
    { x: cx - 95,  y: cy + 360, sc: 0.64, flip: 1 },
    { x: cx + 240, y: cy - 120, sc: 0.58, flip: -1 },
    // 下碧潭围合青苔巨石与浅滩伏流收口石组（彻底自然收尾！）
    { x: cx - 142, y: cy + 660, sc: 0.84, flip: 1 },
    { x: cx + 178, y: cy + 675, sc: 0.80, flip: -1 },
    { x: cx + 96,  y: cy + 772, sc: 0.70, flip: 1 },
    { x: cx - 118, y: cy + 825, sc: 0.72, flip: -1 },
    { x: cx - 22,  y: cy + 872, sc: 0.60, flip: 1 },
  ].map((r) => ({ ...r, z: heightCache.sampleZ(r.x, r.y) }));

  // 13 尾溪涧与上下双潭游鱼：前 5 尾居上瀑翡翠潭、中 5 尾游曳九曲清溪、后 3 尾栖居下碧潭！
  const streamSpine = buildBambooStreamSpine(cx, cy);
  const creekSlots = [0.18, 0.30, 0.44, 0.56, 0.68];
  const creekFish = [];
  for (let i = 0; i < 13; i++) {
    const inPool = i < 5 || i >= 10;
    let fx;
    let fy;
    let initAng = hashS(i * 31) * Math.PI * 2;
    if (i < 5) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      const r = 0.35 + hashS(i * 19) * 0.38;
      fx = cx + Math.cos(a) * 105 * r;
      fy = cy - 670 + Math.sin(a) * 52 * r;
    } else if (i >= 10) {
      const k = i - 10;
      const a = (k / 3) * Math.PI * 2 + 0.7;
      const r = 0.36 + hashS(i * 29) * 0.36;
      fx = cx + 22 + Math.cos(a) * 102 * r;
      fy = cy + 685 + Math.sin(a) * 48 * r;
    } else {
      const slotT = creekSlots[i - 5];
      const idx = clamp(Math.round(slotT * (streamSpine.length - 1)), 1, streamSpine.length - 2);
      const pt = streamSpine[idx];
      const nxt = streamSpine[idx + 1];
      const prev = streamSpine[idx - 1];
      initAng = Math.atan2(nxt.y - prev.y, nxt.x - prev.x);
      const latOff = (hashS(i * 23) - 0.5) * 16;
      fx = pt.x - Math.sin(initAng) * latOff;
      fy = pt.y + Math.cos(initAng) * latOff;
    }
    creekFish.push({
      id: 100 + i,
      inPool,
      species: i % 3 === 0 ? 'koi' : (i % 2 === 0 ? 'ink_carp' : 'dace'),
      x: fx,
      y: fy,
      homeX: fx,
      homeY: fy,
      angle: initAng,
      speed: i % 2 === 0 ? 24 : 32,
      baseSpeed: i % 2 === 0 ? 24 : 32,
      size: i % 3 === 0 ? 0.90 : 0.74,
      swimPhase: i * 1.5,
      turnTimer: 1.4 + hashS(i * 37) * 2.0,
      fleeTimer: 0,
      jumpZ: 0,
      jumpVz: 0,
      caughtCooldown: 0,
    });
  }
  return { bamboos, accentFlora, mossRocks, creekFish, streamSpine };
}

export function createInkSanctuariesSystem({ heightCache, spriteBank = null }) {
  const sprites = spriteBank || createInkWashSpriteBank();
  const oasisSpec = INK_SANCTUARY_SPECS[0];
  const bambooSpec = INK_SANCTUARY_SPECS[1];

  const oasis = {
    ...oasisSpec,
    z: heightCache.sampleZ(oasisSpec.x, oasisSpec.y),
    discovered: false,
    lastDrinkT: -999,
    pierX: oasisSpec.x,
    pierY: oasisSpec.y - 310,
    isletX: oasisSpec.x + 20,
    isletY: oasisSpec.y + 175,
    caravanX: oasisSpec.x - 1140,
    caravanY: oasisSpec.y - 25,
    ...buildGrandOasisProps(oasisSpec.x, oasisSpec.y, heightCache),
    fish: buildOasisFishSchool(oasisSpec.x, oasisSpec.y),
  };
  const bamboo = {
    ...bambooSpec,
    z: heightCache.sampleZ(bambooSpec.x, bambooSpec.y),
    discovered: false,
    ...buildBambooGorgeProps(bambooSpec.x, bambooSpec.y, heightCache),
  };
  const sanctuaries = [oasis, bamboo];

  const streamPts = [
    { x: bamboo.x,       y: bamboo.y - 670 },
    { x: bamboo.x - 95,  y: bamboo.y - 420 },
    { x: bamboo.x - 135, y: bamboo.y - 220 },
    { x: bamboo.x,       y: bamboo.y - 70 },
    { x: bamboo.x + 145, y: bamboo.y + 150 },
    { x: bamboo.x + 185, y: bamboo.y + 370 },
    { x: bamboo.x + 95,  y: bamboo.y + 545 },
    { x: bamboo.x + 22,  y: bamboo.y + 685 },
    { x: bamboo.x - 32,  y: bamboo.y + 808 },
    { x: bamboo.x - 68,  y: bamboo.y + 895 },
  ];

  // 飘叶、水花涟漪、斩水激浪波纹与抚琴音波对象池
  const motes = [];
  for (let i = 0; i < 48; i++) {
    const isOasis = i < 28;
    const host = isOasis ? oasis : bamboo;
    motes.push({
      isOasis,
      x: host.x + (hashS(i * 11) - 0.5) * host.rx * 1.5,
      y: host.y + (hashS(i * 17) - 0.5) * host.ry * 1.3,
      z: host.z,
      phase: i * 1.43,
      rot: i * 0.8,
      vrot: (i % 2 === 0 ? 1 : -1) * (1.2 + (i % 3) * 0.5),
      size: isOasis ? (3.2 + (i % 3) * 0.9) : (4.8 + (i % 3) * 1.4),
    });
  }
  const lakeRipples = [];
  const waterWaves = [];
  const qinRipples = [];
  const bambooLeaves = [];
  let heroWadeRippleCd = 0;

  function spawnBambooLeafBurst(wx, wy, count = 14, dirX = 1, swirl = false) {
    const z = heightCache.sampleZ(wx, wy);
    for (let k = 0; k < count; k++) {
      const a = swirl ? ((k / count) * Math.PI * 2 + Math.random() * 0.5) : ((dirX >= 0 ? -0.4 : Math.PI + 0.4) + (Math.random() - 0.5) * 2.1);
      const spd = swirl ? (48 + Math.random() * 88) : (65 + Math.random() * 135);
      const maxL = 0.85 + Math.random() * 0.95;
      bambooLeaves.push({
        x: wx + (Math.random() - 0.5) * 34,
        y: wy + (Math.random() - 0.5) * 26,
        z,
        airH: 22 + Math.random() * 68,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.65,
        vz: swirl ? (18 + Math.random() * 34) : (32 + Math.random() * 48),
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 9.5,
        size: 5.5 + Math.random() * 4.5,
        life: maxL,
        maxLife: maxL,
        dark: k % 3 === 0,
      });
    }
    if (bambooLeaves.length > 140) bambooLeaves.splice(0, bambooLeaves.length - 140);
  }

  function sliceBambooNear(wx, wy, radius = 64, dirX = 1) {
    let slicedNow = 0;
    const list = bamboo.bamboos || [];
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b.sliced) continue;
      if (Math.hypot(b.x - wx, (b.y - wy) * 1.15) <= radius) {
        b.sliced = true;
        b.fallT = 0.001;
        b.fallDir = dirX >= 0 ? 1 : -1;
        b.regrowTimer = 38.0;
        slicedNow += 1;
        spawnBambooLeafBurst(b.x, b.y, 12, b.fallDir, false);
      }
    }
    return slicedNow;
  }

  function rustleBambooNear(wx, wy, radius = 230, dirX = 1) {
    let rustled = 0;
    const list = bamboo.bamboos || [];
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b.sliced) continue;
      const d = Math.hypot(b.x - wx, (b.y - wy) * 1.15);
      if (d <= radius) {
        b.shakeTimer = Math.max(b.shakeTimer || 0, 0.95);
        b.shakeDir = dirX >= 0 ? 1 : -1;
        rustled += 1;
        if (rustled <= 3) spawnBambooLeafBurst(b.x, b.y, 7, b.shakeDir, true);
      }
    }
    if (rustled === 0) spawnBambooLeafBurst(wx, wy, 10, dirX, true);
    return rustled;
  }

  function regrowBambooGroves() {
    const list = bamboo.bamboos || [];
    for (let i = 0; i < list.length; i++) {
      list[i].sliced = false;
      list[i].fallT = 0;
      list[i].shakeTimer = 0;
      list[i].regrowTimer = 0;
    }
  }

  function getSlicedBambooCount() {
    const list = bamboo.bamboos || [];
    let c = 0;
    for (let i = 0; i < list.length; i++) if (list[i].sliced) c += 1;
    return c;
  }

  function spawnLakeRipple(x, y, maxR = 44, life = 0.9, color = '232, 250, 244') {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    lakeRipples.push({ x, y, r: 4, maxR, life, maxLife: life, color });
    if (lakeRipples.length > 48) lakeRipples.shift();
  }

  function sampleBambooWater(wx, wy) {
    const upPoolU = Math.hypot((wx - bamboo.x) / 142, (wy - (bamboo.y - 670)) / 74);
    if (upPoolU <= 1.0) return clamp((1.05 - upPoolU) / 0.55, 0.25, 1.0);
    const dnPoolU = Math.hypot((wx - (bamboo.x + 22)) / 152, (wy - (bamboo.y + 685)) / 82);
    if (dnPoolU <= 1.0) return clamp((1.05 - dnPoolU) / 0.55, 0.22, 1.0);
    if (Math.abs(wx - bamboo.x) > 280 || wy < bamboo.y - 700 || wy > bamboo.y + 885) return 0;
    const sp = bamboo.streamSpine || streamPts;
    let minD = 9999;
    for (let k = 0; k < sp.length - 1; k++) {
      const a = sp[k], b = sp[k + 1];
      const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1;
      const t = clamp(((wx - a.x) * dx + (wy - a.y) * dy) / l2, 0, 1);
      const d = Math.hypot(wx - (a.x + dx * t), wy - (a.y + dy * t));
      if (d < minD) minD = d;
    }
    const maxW = wy > bamboo.y + 740 ? 22 : 38;
    if (minD <= maxW) return clamp((maxW - minD) / (maxW * 0.65), 0.12, 1.0);
    return 0;
  }

  /** 玩家在绿洲湖畔或竹海清溪挥刀斩水 -> 激起碧墨水浪弧波并惊起游鱼跃水！ */
  function triggerWaterSlash(x, y, angle, heavy = false) {
    const inOrNear = sampleOasisLakeWater(x, y, oasis.x, oasis.y) > 0.05
      || sampleOasisLakeWater(x + Math.cos(angle) * 65, y + Math.sin(angle) * 55, oasis.x, oasis.y) > 0.12
      || sampleBambooWater(x, y) > 0.10
      || sampleBambooWater(x + Math.cos(angle) * 60, y + Math.sin(angle) * 50) > 0.15;
    if (!inOrNear) return false;
    const spd = heavy ? 310 : 240;
    waterWaves.push({
      x: x + Math.cos(angle) * 28,
      y: y + Math.sin(angle) * 22,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd * 0.78,
      angle,
      life: heavy ? 0.72 : 0.52,
      maxLife: heavy ? 0.72 : 0.52,
      r: heavy ? 46 : 32,
    });
    if (waterWaves.length > 10) waterWaves.shift();
    spawnLakeRipple(x + Math.cos(angle) * 32, y + Math.sin(angle) * 24, heavy ? 86 : 58, 1.05);
    // 激起前方游鱼跃出水面
    for (let i = 0; i < oasis.fish.length; i++) {
      const f = oasis.fish[i];
      if (Math.hypot(f.x - (x + Math.cos(angle) * 75), f.y - (y + Math.sin(angle) * 60)) < 165 && f.jumpZ <= 0.1) {
        f.jumpZ = 1.0;
        f.jumpVz = 135 + Math.random() * 55;
        f.fleeTimer = 1.8;
        spawnLakeRipple(f.x, f.y, 48, 0.85, '246, 252, 250');
      }
    }
    return true;
  }

  /** 投掷飞石落入绿洲湖面或竹海碧潭清溪 -> 水漂涟漪 + 附近游鱼欢跃！ */
  function triggerPebbleWaterSplash(x, y) {
    const inOasis = sampleOasisLakeWater(x, y, oasis.x, oasis.y) > 0.05;
    const inBamboo = !inOasis && sampleBambooWater(x, y) > 0.10;
    if (!inOasis && !inBamboo) return false;
    const targetSchool = inOasis ? oasis.fish : (bamboo.creekFish || []);
    if (inBamboo) {
      spawnLakeRipple(x, y, 64, 1.05, '232, 250, 246');
      for (let i = 0; i < targetSchool.length; i++) {
        const f = targetSchool[i];
        if (Math.hypot(f.x - x, f.y - y) < 180 && f.jumpZ <= 0.1) {
          f.jumpZ = 1.0; f.jumpVz = 118 + Math.random() * 44;
          spawnLakeRipple(f.x, f.y, 38, 0.78);
        }
      }
      return true;
    }
    spawnLakeRipple(x, y, 76, 1.15, '236, 252, 248');
    spawnLakeRipple(x, y, 42, 0.75, '255, 244, 210');
    let leaped = 0;
    for (let i = 0; i < oasis.fish.length; i++) {
      const f = oasis.fish[i];
      const d = Math.hypot(f.x - x, f.y - y);
      if (d < 210 && f.jumpZ <= 0.1 && leaped < 4) {
        f.jumpZ = 1.0;
        f.jumpVz = 128 + Math.random() * 52;
        f.angle = Math.atan2(f.y - y, f.x - x);
        spawnLakeRipple(f.x, f.y, 44, 0.85);
        leaped += 1;
      }
    }
    return true;
  }

  function triggerQinRipple(x, y) {
    const z = heightCache.sampleZ(x, y);
    for (let k = 0; k < 3; k++) {
      qinRipples.push({ x, y, z, delay: k * 0.24, elapsed: 0, duration: 1.65, maxR: 175 + k * 48 });
    }
    if (qinRipples.length > 9) qinRipples.splice(0, qinRipples.length - 9);
  }

  function countDiscovered(worldFacts) {
    let n = 0;
    for (let i = 0; i < sanctuaries.length; i++) {
      if (sanctuaries[i].discovered || (worldFacts && worldFacts.has(sanctuaries[i].factKey))) n += 1;
    }
    return n;
  }

  function isPointInOasisLake(x, y) {
    return sampleOasisLakeWater(x, y, oasis.x, oasis.y) > 0.14;
  }

  function update(dt, { hero, worldFacts = null, time = 0, weatherState = null, onSanctuaryDiscovered = null, onWaterSplash = null } = {}) {
    if (!hero || !Number.isFinite(dt) || dt <= 0) return;

    // 1. 秘境发现与清灵回息
    for (let i = 0; i < sanctuaries.length; i++) {
      const s = sanctuaries[i];
      if (!s.discovered && worldFacts && worldFacts.has(s.factKey)) s.discovered = true;
      const nx = (hero.x - s.x) / s.rx;
      const ny = (hero.y - s.y) / s.ry;
      if ((nx * nx + ny * ny) <= 1.0) {
        if (!s.discovered) {
          s.discovered = true;
          if (worldFacts) worldFacts.set(s.factKey, true);
          onSanctuaryDiscovered?.(s, countDiscovered(worldFacts));
        }
        if (hero.hp > 0) {
          hero.posture = Math.max(0, (hero.posture || 0) - 16 * dt);
          hero.stamina = Math.min(hero.maxStamina || 100, (hero.stamina || 0) + 12 * dt);
        }
      }
    }

    // 2. 玩家涉水踏浪交互（仅在绿洲视野范围内步进游鱼与水波，O(1) 零浪费）
    const distToOasis = Math.hypot(hero.x - oasis.x, hero.y - oasis.y);
    if (distToOasis < 2100) {
      const heroInLake = sampleOasisLakeWater(hero.x, hero.y, oasis.x, oasis.y) > 0.16;
      const heroSpd = Math.hypot(hero.vx || 0, hero.vy || 0);
      const heroNoisy = hero.animState === 'run' || hero.dashTimer > 0 || (hero.combat && hero.combat.activeMove);
      const heroCalm = Boolean(hero.crouching || hero.scenicResting || heroSpd < 25);

      heroWadeRippleCd = Math.max(0, heroWadeRippleCd - dt);
      if (heroInLake && heroSpd > 20 && heroWadeRippleCd <= 0) {
        heroWadeRippleCd = heroNoisy ? 0.16 : 0.34;
        spawnLakeRipple(hero.x, hero.y + 4, heroNoisy ? 54 : 34, heroNoisy ? 0.85 : 0.95);
        if (heroNoisy) onWaterSplash?.(hero.x);
      }

      // 更新 30 尾水墨游鱼（前瞻水深梯度平滑转向 + 环湖巡游，100% 根治莲洲卡死与原地抖动！）
      const rainActive = weatherState && (weatherState.rainIntensity || 0) > 0.35;
      const steerTowardAngle = (curA, targetA, maxRate) => {
        let diff = targetA - curA;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        return curA + clamp(diff, -maxRate, maxRate);
      };
      for (let i = 0; i < oasis.fish.length; i++) {
        const f = oasis.fish[i];
        f.caughtCooldown = Math.max(0, f.caughtCooldown - dt);
        f.swimPhase += dt * (f.fleeTimer > 0 ? 14 : 6.0);

        if (f.jumpZ > 0 || f.jumpVz !== 0) {
          f.jumpZ += f.jumpVz * dt;
          f.jumpVz -= 420 * dt;
          if (f.jumpZ <= 0) {
            f.jumpZ = 0;
            f.jumpVz = 0;
            spawnLakeRipple(f.x, f.y, 44, 0.85);
          }
        } else if (rainActive && Math.random() < dt * 0.12) {
          f.jumpZ = 0.5;
          f.jumpVz = 105 + Math.random() * 35;
        }

        const curWater = sampleOasisFishWater(f.x, f.y, oasis.x, oasis.y);
        const dxH = f.x - hero.x;
        const dyH = f.y - hero.y;
        const dH = Math.hypot(dxH, dyH);

        // 1. 前瞻三向探针：自动避让浅岸、湖心莲洲外缘、北栈桥与南岸汀步石！
        const probeD = 56;
        const wFwd = sampleOasisFishWater(f.x + Math.cos(f.angle) * probeD, f.y + Math.sin(f.angle) * probeD * 0.72, oasis.x, oasis.y);
        const wLeft = sampleOasisFishWater(f.x + Math.cos(f.angle - 0.78) * probeD, f.y + Math.sin(f.angle - 0.78) * probeD * 0.72, oasis.x, oasis.y);
        const wRight = sampleOasisFishWater(f.x + Math.cos(f.angle + 0.78) * probeD, f.y + Math.sin(f.angle + 0.78) * probeD * 0.72, oasis.x, oasis.y);

        if (curWater < 0.20) {
          const gwx = sampleOasisFishWater(f.x + 22, f.y, oasis.x, oasis.y) - sampleOasisFishWater(f.x - 22, f.y, oasis.x, oasis.y);
          const gwy = sampleOasisFishWater(f.x, f.y + 22, oasis.x, oasis.y) - sampleOasisFishWater(f.x, f.y - 22, oasis.x, oasis.y);
          const gradAng = Math.hypot(gwx, gwy) > 1e-4 ? Math.atan2(gwy, gwx) : Math.atan2((oasis.y + 125) - f.y, (oasis.x + (f.x < oasis.x ? -355 : 365)) - f.x);
          f.angle = steerTowardAngle(f.angle, gradAng, dt * 4.8);
          f.speed = lerp(f.speed, f.baseSpeed * 1.35, Math.min(1, dt * 5));
        } else if (wFwd < 0.26) {
          const turnSign = wLeft >= wRight ? -1 : 1;
          f.angle += turnSign * dt * 3.5;
          f.speed = lerp(f.speed, f.baseSpeed * 0.85, Math.min(1, dt * 4));
        } else if (f.fleeTimer > 0) {
          f.fleeTimer -= dt;
          f.speed = lerp(f.speed, f.baseSpeed * 2.8, Math.min(1, dt * 6));
        } else if (heroInLake && heroNoisy && dH < 185) {
          f.fleeTimer = 1.3;
          f.angle = steerTowardAngle(f.angle, Math.atan2(dyH, dxH), dt * 6.5);
          f.speed = f.baseSpeed * 2.9;
          spawnLakeRipple(f.x, f.y, 38, 0.72);
        } else if (heroCalm && dH < 260 && dH > 68 && (heroInLake || Math.hypot(hero.x - oasis.pierX, hero.y - (oasis.pierY + 180)) < 140)) {
          f.angle = steerTowardAngle(f.angle, Math.atan2(-dyH, -dxH), dt * 2.0);
          f.speed = lerp(f.speed, f.baseSpeed * 0.92, Math.min(1, dt * 4));
        } else {
          f.turnTimer -= dt;
          if (f.turnTimer <= 0) {
            f.turnTimer = 2.0 + Math.random() * 2.8;
            f.targetDrift = (Math.random() - 0.5) * 0.72;
          }
          f.angle += ((f.orbitDir || 1) * 0.14 + (f.targetDrift || 0) * 0.35) * dt;
          f.speed = lerp(f.speed, f.baseSpeed, Math.min(1, dt * 3));
        }

        const nx = f.x + Math.cos(f.angle) * f.speed * dt;
        const ny = f.y + Math.sin(f.angle) * f.speed * 0.72 * dt;
        const nextW = sampleOasisFishWater(nx, ny, oasis.x, oasis.y);
        if (nextW > 0.18 || nextW > curWater) {
          f.x = nx;
          f.y = ny;
        }
      }
    }

    // 2.5 更新青绿竹海碧潭与溪涧游鱼
    if (Math.hypot(hero.x - bamboo.x, hero.y - bamboo.y) < 1450 && bamboo.creekFish) {
      const heroInCreek = sampleBambooWater(hero.x, hero.y) > 0.18;
      const heroSpdB = Math.hypot(hero.vx || 0, hero.vy || 0);
      if (heroInCreek && heroSpdB > 22 && heroWadeRippleCd <= 0) {
        heroWadeRippleCd = 0.28;
        spawnLakeRipple(hero.x, hero.y, 38, 0.85);
      }
      for (let i = 0; i < bamboo.creekFish.length; i++) {
        const f = bamboo.creekFish[i];
        f.swimPhase += dt * 6.8;
        if (f.jumpZ > 0 || f.jumpVz !== 0) {
          f.jumpZ += f.jumpVz * dt;
          f.jumpVz -= 420 * dt;
          if (f.jumpZ <= 0) { f.jumpZ = 0; f.jumpVz = 0; spawnLakeRipple(f.x, f.y, 36, 0.78); }
        }
        const curBW = sampleBambooWater(f.x, f.y);
        const maxR = f.inPool ? 78 : 54;
        const distHome = Math.hypot(f.x - f.homeX, f.y - f.homeY);
        const fwdBW = sampleBambooWater(f.x + Math.cos(f.angle) * 28, f.y + Math.sin(f.angle) * 22);
        const wantHome = curBW < 0.28 || fwdBW < 0.24 || distHome > maxR * 0.86;
        if (wantHome) {
          const toHome = Math.atan2(f.homeY - f.y, f.homeX - f.x);
          let diff = toHome - f.angle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          f.angle += clamp(diff, -dt * 3.8, dt * 3.8);
        } else {
          f.turnTimer -= dt;
          if (f.turnTimer <= 0) {
            f.turnTimer = 1.5 + Math.random() * 2.2;
            f.targetDrift = (Math.random() - 0.5) * 0.9;
          }
          f.angle += (f.targetDrift || 0) * 0.45 * dt;
        }
        const nx = f.x + Math.cos(f.angle) * f.baseSpeed * dt;
        const ny = f.y + Math.sin(f.angle) * f.baseSpeed * 0.75 * dt;
        const nextBW = sampleBambooWater(nx, ny);
        if (nextBW > 0.24 || nextBW > curBW) {
          f.x = nx; f.y = ny;
        }
      }
    }

    // 3. 更新湖面涟漪、斩水弧波与抚琴音波
    for (let i = lakeRipples.length - 1; i >= 0; i--) {
      const rp = lakeRipples[i];
      rp.life -= dt;
      const u = clamp(1 - rp.life / rp.maxLife, 0, 1);
      rp.r = 4 + (1 - Math.pow(1 - u, 2.2)) * rp.maxR;
      if (rp.life <= 0) lakeRipples.splice(i, 1);
    }
    for (let i = waterWaves.length - 1; i >= 0; i--) {
      const wv = waterWaves[i];
      wv.life -= dt;
      wv.x += wv.vx * dt;
      wv.y += wv.vy * dt;
      wv.vx *= Math.pow(0.28, dt);
      wv.vy *= Math.pow(0.28, dt);
      if (wv.life <= 0) waterWaves.splice(i, 1);
    }
    for (let i = qinRipples.length - 1; i >= 0; i--) {
      const qr = qinRipples[i];
      if (qr.delay > 0) { qr.delay -= dt; continue; }
      qr.elapsed += dt;
      if (qr.elapsed >= qr.duration) qinRipples.splice(i, 1);
    }
    const bList = bamboo.bamboos || [];
    for (let i = 0; i < bList.length; i++) {
      const b = bList[i];
      if (b.shakeTimer > 0) b.shakeTimer = Math.max(0, b.shakeTimer - dt);
      if (b.sliced) {
        if (b.fallT < 1) b.fallT = Math.min(1, b.fallT + dt * 1.9);
        if (b.regrowTimer > 0) {
          b.regrowTimer -= dt;
          if (b.regrowTimer <= 0) { b.sliced = false; b.fallT = 0; }
        }
      }
    }
    for (let i = bambooLeaves.length - 1; i >= 0; i--) {
      const lf = bambooLeaves[i];
      lf.life -= dt;
      lf.x += lf.vx * dt;
      lf.y += lf.vy * dt;
      lf.vx *= Math.pow(0.28, dt);
      lf.vy *= Math.pow(0.32, dt);
      lf.airH = Math.max(0, lf.airH + lf.vz * dt);
      lf.vz -= 95 * dt;
      lf.rot += lf.vrot * dt;
      if (lf.life <= 0) bambooLeaves.splice(i, 1);
    }

    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      const host = m.isOasis ? oasis : bamboo;
      m.phase += dt * 1.4;
      m.x -= (18 + (i % 4) * 5) * dt;
      m.y += (8 + Math.sin(time * 1.7 + m.phase) * 9) * dt;
      m.rot += m.vrot * dt;
      if (m.x < host.x - host.rx) m.x = host.x + host.rx;
      if (m.y > host.y + host.ry) m.y = host.y - host.ry;
    }
  }

  /** 检测附近可交互的绿洲/竹海点位（饮泉 / 临水观鱼栈桥 / 捕锦鲤 / 采白莲 / 竹海听琴台） */
  function getNearestInteractable(hero, maxDist = 115) {
    if (!hero) return null;
    const nowSec = typeof performance !== 'undefined' ? performance.now() * 0.001 : 0;

    // 1. 绿洲：栈桥观鱼 / 东岸清泉 / 湖心水榭 / 采白莲 / 抄水捕锦鲤
    if (Math.hypot(hero.x - oasis.x, hero.y - oasis.y) < 1850) {
      if (Math.hypot(hero.x - oasis.pierX, hero.y - (oasis.pierY + 260)) <= 105) {
        return {
          id: 'oasis_pier_watch',
          kind: 'oasis_pier',
          interactX: oasis.pierX,
          interactY: oasis.pierY + 80,
          interactPrompt: 'E · 临水栈桥观鱼小憩',
          verse: oasis.verse,
        };
      }
      if (Math.hypot(hero.x - oasis.isletX, hero.y - oasis.isletY) <= 105) {
        return {
          id: 'oasis_islet_rest',
          kind: 'oasis_pier',
          interactX: oasis.isletX,
          interactY: oasis.isletY,
          interactPrompt: 'E · 湖心莲亭静坐观景',
          verse: oasis.verse,
        };
      }
      if (Math.hypot(hero.x - oasis.interactX, hero.y - oasis.interactY) <= maxDist) {
        return { ...oasis, kind: 'oasis_spring' };
      }
      for (let i = 0; i < oasis.lotusPickSpots.length; i++) {
        const lt = oasis.lotusPickSpots[i];
        if (nowSec >= lt.pickedUntil && Math.hypot(hero.x - lt.x, hero.y - lt.y) <= 84) {
          return {
            id: lt.id,
            kind: 'oasis_lotus',
            lotusRef: lt,
            interactX: lt.x,
            interactY: lt.y,
            interactPrompt: 'E · 采摘月牙白莲（补酒葫芦）',
          };
        }
      }
      // 抄水捕锦鲤（在浅滩靠近游鱼或跃水锦鲤时）
      for (let i = 0; i < oasis.fish.length; i++) {
        const f = oasis.fish[i];
        if (f.caughtCooldown <= 0 && Math.hypot(hero.x - f.x, hero.y - f.y) <= 82) {
          return {
            id: `fish_${f.id}`,
            kind: 'oasis_fish',
            fishRef: f,
            interactX: f.x,
            interactY: f.y,
            interactPrompt: f.species === 'koi' ? 'E · 抄水捕朱砂锦鲤（碧泉轻身）' : 'E · 抄水戏鱼（碧泉轻身）',
          };
        }
      }
    }

    // 2. 竹海听琴台
    if (Math.hypot(hero.x - bamboo.interactX, hero.y - bamboo.interactY) <= maxDist) {
      return { ...bamboo, kind: 'bamboo_pavilion' };
    }
    return null;
  }

  function sampleSanctuaryAmbience(x, y) {
    for (let i = 0; i < sanctuaries.length; i++) {
      const s = sanctuaries[i];
      const nx = (x - s.x) / (s.rx * 1.08);
      const ny = (y - s.y) / (s.ry * 1.08);
      const d2 = nx * nx + ny * ny;
      if (d2 <= 1.0) {
        return { inSanctuary: true, id: s.id, nearWater: clamp(1 - Math.sqrt(d2) * 0.72, 0.28, 0.94) };
      }
    }
    return { inSanctuary: false, id: null, nearWater: 0 };
  }

  /** 绘制单尾水墨游鱼（水深透视明暗 + 正弦摆尾 + 湖底柔影 + 跃水银弧） */
  function drawInkFish(ctx, f, time, isDomain, isBambooCreek = false) {
    const wDepth = isBambooCreek ? sampleBambooWater(f.x, f.y) : sampleOasisLakeWater(f.x, f.y, oasis.x, oasis.y);
    const baseY = isBambooCreek ? (f.y - bamboo.z * CLIFF_H) : (f.y + lerp(14, 28, wDepth));
    const jumpLift = f.jumpZ || 0;
    const sc = f.size;
    // 深潭中的鱼略微幽暗沉底，浮至浅滩或跃出水面时鲜明灵动，强化水深层次！
    const depthAlpha = jumpLift > 2 ? 0.94 : lerp(0.84, 0.48, clamp((wDepth - 0.35) / 0.65, 0, 1));

    ctx.save();
    // 1. 湖底淡影（越深影距越远越柔，直觉呈现水深！）
    const shOff = lerp(4, 13, wDepth);
    ctx.fillStyle = `rgba(6, 26, 32, ${(0.24 * (1 - wDepth * 0.4)).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(f.x + shOff * 0.5, baseY + shOff, 10 * sc, 3.6 * sc, f.angle, 0, Math.PI * 2);
    ctx.fill();

    // 2. 鱼身与摆动尾鳍
    ctx.translate(f.x, baseY - jumpLift);
    ctx.rotate(f.angle);
    const wag = Math.sin(f.swimPhase) * 3.8 * sc;
    const bodyCol = isDomain
      ? '#110f0d'
      : f.species === 'koi'
        ? '#d4422a'
        : f.species === 'ink_carp'
          ? '#1c2a2e'
          : '#9ed2c8';
    const accentCol = f.species === 'koi' ? '#f6d88a' : (f.species === 'ink_carp' ? '#5e7c80' : '#e6f6f2');

    ctx.fillStyle = bodyCol;
    ctx.globalAlpha = depthAlpha;
    ctx.beginPath();
    ctx.moveTo(-7 * sc, 0);
    ctx.quadraticCurveTo(-13 * sc, -4.5 * sc + wag, -16 * sc, -3.2 * sc + wag);
    ctx.quadraticCurveTo(-12 * sc, wag * 0.5, -16 * sc, 3.2 * sc + wag);
    ctx.quadraticCurveTo(-13 * sc, 4.5 * sc + wag, -7 * sc, 0);
    ctx.closePath();
    ctx.fill();

    // 梭形鱼体
    ctx.beginPath();
    ctx.moveTo(9 * sc, 0);
    ctx.quadraticCurveTo(3 * sc, -4.2 * sc, -8 * sc, wag * 0.25);
    ctx.quadraticCurveTo(3 * sc, 4.2 * sc, 9 * sc, 0);
    ctx.closePath();
    ctx.fill();

    // 背部点彩（锦鲤金斑 / 银鱼亮背）
    if (!isDomain) {
      ctx.fillStyle = accentCol;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.ellipse(2 * sc, -0.5 * sc, 3.6 * sc, 1.5 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** 地面层：十倍月牙碧泉湖 + 22 尾水墨游鱼 + 木栈桥/汀步石 + 涉水涟漪与斩水激浪 + 青绿竹海溪流 */
  function drawGroundLayer(ctx, { viewRect, time = 0, renderMode = 'normal' }) {
    const isDomain = renderMode === 'ink_domain';
    if (!viewRect) return;

    ctx.save();

    // --- A. 巨型大漠月牙碧泉湖 (1840×820 水面 + 四层水深 + 30 尾游鱼) ---
    const lakeBaseSy = oasis.y;
    if (oasis.x > viewRect.x1 - 1280 && oasis.x < viewRect.x2 + 1280 && lakeBaseSy > viewRect.y1 - 860 && lakeBaseSy < viewRect.y2 + 860) {
      ctx.save();
      const lakeSp = sprites.getOasisLake();
      if (!isDomain && lakeSp && lakeSp.canvas) {
        ctx.drawImage(lakeSp.canvas, oasis.x - lakeSp.ax, lakeBaseSy - lakeSp.ay + 12, lakeSp.w, lakeSp.h);
      } else {
        ctx.strokeStyle = 'rgba(17, 15, 13, 0.52)'; ctx.lineWidth = 2.0;
        ctx.beginPath(); ctx.ellipse(oasis.x, lakeBaseSy + 80, 520, 200, 0, 0, Math.PI * 2); ctx.stroke();
      }

      // 1) 动态轻拍岸际柔浪 + 阳光水波浮光（自然呼吸感，彻底融化水陆边缘！）
      if (!isDomain) {
        ctx.lineCap = 'round';
        // 1a) 沿月牙曲岸缓缓吞吐的极淡白沫细浪（18 段自然短弧）
        for (let k = 0; k < 18; k++) {
          const ang = (k / 18) * Math.PI * 2 + 0.12;
          const ph = (time * 0.26 + k * 0.37) % 1;
          const env = Math.sin(ph * Math.PI);
          if (env < 0.04) continue;
          const rScale = 0.90 + ph * 0.075;
          const cosA = Math.cos(ang);
          const sinA = Math.sin(ang);
          const bend = (1 - Math.min(1, cosA * cosA)) * 138;
          const wx = oasis.x + cosA * 915 * rScale;
          const wy = lakeBaseSy + 37 + bend + sinA * 405 * rScale;
          const tx = -sinA * 915;
          const ty = cosA * 405 - 2 * cosA * (-sinA) * 138;
          const tLen = Math.hypot(tx, ty) || 1;
          const ux = tx / tLen;
          const uy = ty / tLen;
          const arcHalf = 22 + ph * 16;
          ctx.strokeStyle = `rgba(232, 252, 246, ${(env * 0.22).toFixed(3)})`;
          ctx.lineWidth = 1.15;
          ctx.beginPath();
          ctx.moveTo(wx - ux * arcHalf, wy - uy * arcHalf);
          ctx.quadraticCurveTo(wx, wy + 2.2, wx + ux * arcHalf, wy + uy * arcHalf);
          ctx.stroke();
        }
        // 1b) 湖心莲洲周围细柔岸浪
        for (let k = 0; k < 6; k++) {
          const ang = (k / 6) * Math.PI * 2 + 0.3;
          const ph = (time * 0.24 + k * 0.29) % 1;
          const env = Math.sin(ph * Math.PI);
          const rScale = 1.02 + ph * 0.12;
          const wx = oasis.isletX + Math.cos(ang) * 212 * rScale;
          const wy = oasis.isletY + 12 + Math.sin(ang) * 112 * rScale;
          const tx = -Math.sin(ang) * 212;
          const ty = Math.cos(ang) * 112;
          const tLen = Math.hypot(tx, ty) || 1;
          ctx.strokeStyle = `rgba(232, 252, 246, ${(env * 0.20).toFixed(3)})`;
          ctx.lineWidth = 1.05;
          ctx.beginPath();
          ctx.moveTo(wx - (tx / tLen) * 18, wy - (ty / tLen) * 18);
          ctx.lineTo(wx + (tx / tLen) * 18, wy + (ty / tLen) * 18);
          ctx.stroke();
        }
        // 1c) 中水阳光焦散浮光丝 + 东西深潭缓波
        for (let k = 0; k < 10; k++) {
          const ph = (time * 0.20 + k * 0.17) % 1;
          const env = Math.sin(ph * Math.PI);
          const ox = oasis.x + (k % 2 === 0 ? -1 : 1) * (190 + (k * 67) % 410) + Math.sin(time * 0.6 + k) * 14;
          const oy = lakeBaseSy + 65 + ((k * 53) % 210);
          const half = 18 + (k % 3) * 11;
          ctx.strokeStyle = `rgba(230, 252, 246, ${(env * 0.18).toFixed(3)})`;
          ctx.lineWidth = 1.0;
          ctx.beginPath();
          ctx.moveTo(ox - half, oy);
          ctx.quadraticCurveTo(ox, oy + Math.sin(time * 1.8 + k) * 3.2, ox + half, oy);
          ctx.stroke();
        }
      }

      // 2) 3 处可采摘「月牙白莲」柔光花朵
      const nowSec = typeof performance !== 'undefined' ? performance.now() * 0.001 : 0;
      if (!isDomain) {
        for (let i = 0; i < oasis.lotusPickSpots.length; i++) {
          const lt = oasis.lotusPickSpots[i];
          if (nowSec < lt.pickedUntil) continue;
          const bob = Math.sin(time * 2.1 + i * 1.9) * 1.6;
          const lsy = lt.y + 18;
          const g = ctx.createRadialGradient(lt.x, lsy, 2, lt.x, lsy, 22);
          g.addColorStop(0, 'rgba(255, 232, 224, 0.52)');
          g.addColorStop(1, 'rgba(255, 232, 224, 0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(lt.x, lsy, 22, 0, Math.PI * 2); ctx.fill();
          for (let p = -2; p <= 2; p++) {
            ctx.fillStyle = p === 0 ? '#fff5f2' : '#f4cbc4';
            ctx.beginPath();
            ctx.ellipse(lt.x + p * 3.0, lsy - 4 + bob, 3.2, 6.2, p * 0.3, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = '#f2c852';
          ctx.beginPath(); ctx.arc(lt.x, lsy - 2 + bob, 2.2, 0, Math.PI * 2); ctx.fill();
        }
      }

      // 3) 22 尾水墨游鱼
      for (let i = 0; i < oasis.fish.length; i++) {
        drawInkFish(ctx, oasis.fish[i], time, isDomain);
      }

      // 4) 交互涟漪（踏水、投石、跃鱼）
      for (let i = 0; i < lakeRipples.length; i++) {
        const rp = lakeRipples[i];
        const a = clamp(rp.life / rp.maxLife, 0, 1) * 0.56;
        ctx.strokeStyle = `rgba(${rp.color}, ${a.toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.ellipse(rp.x, rp.y + 14, rp.r, rp.r * 0.44, 0, 0, Math.PI * 2); ctx.stroke();
      }

      // 5) 斩水激浪水墨弧波
      for (let i = 0; i < waterWaves.length; i++) {
        const wv = waterWaves[i];
        const a = clamp(wv.life / wv.maxLife, 0, 1);
        ctx.save();
        ctx.translate(wv.x, wv.y + 6);
        ctx.rotate(wv.angle);
        ctx.strokeStyle = `rgba(228, 250, 246, ${(a * 0.85).toFixed(3)})`;
        ctx.lineWidth = 4.5 * a + 1.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, wv.r * (1.3 - a * 0.3), -0.95, 0.95);
        ctx.stroke();
        ctx.strokeStyle = `rgba(54, 152, 142, ${(a * 0.55).toFixed(3)})`;
        ctx.lineWidth = 9 * a;
        ctx.beginPath();
        ctx.arc(-5, 0, wv.r * (1.2 - a * 0.2), -0.8, 0.8);
        ctx.stroke();
        ctx.restore();
      }

      // 6) 北岸古朴老木栈桥（错缝手绘木板 + 岸端石阶衔接 + 入水柔影，告别直边塑料长条！）
      const px = oasis.pierX;
      const py0 = oasis.y - 315;
      const py1 = oasis.y + 82;
      ctx.save();
      // 水面柔和木影
      ctx.fillStyle = 'rgba(10, 34, 38, 0.28)';
      ctx.fillRect(px - 22, py0 + 10, 50, py1 - py0 - 6);
      // 两侧纵向承重暗木纵梁
      ctx.fillStyle = isDomain ? DOMAIN_INK : '#4d3726';
      ctx.fillRect(px - 21, py0 + 4, 5, py1 - py0 - 6);
      ctx.fillRect(px + 16, py0 + 4, 5, py1 - py0 - 6);
      // 逐块错落手绘风蚀木板（略微参差、色调温润自然）
      let pIdx = 0;
      for (let yPl = py0; yPl < py1; yPl += 11) {
        pIdx += 1;
        const jL = Math.sin(pIdx * 2.3) * 2.8;
        const jR = Math.cos(pIdx * 1.9) * 2.8;
        const tone = (pIdx % 3 === 0) ? '#846547' : ((pIdx % 3 === 1) ? '#947454' : '#7a5c3f');
        ctx.fillStyle = isDomain ? '#ded8ca' : tone;
        ctx.fillRect(px - 25 + jL, yPl, 50 - jL + jR, 9.6);
        if (!isDomain) {
          ctx.strokeStyle = 'rgba(42, 28, 18, 0.34)';
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.moveTo(px - 22 + jL, yPl + 4.5);
          ctx.lineTo(px + 20 + jR, yPl + 4.5 + (pIdx % 2 === 0 ? 0.6 : -0.6));
          ctx.stroke();
        }
      }
      // 栈桥老木桩与圆头木帽 + 水面倒影
      for (let yP = py0 + 18; yP <= py1 - 6; yP += 54) {
        ctx.fillStyle = 'rgba(10, 34, 38, 0.32)';
        ctx.fillRect(px - 29, yP + 4, 6, 15);
        ctx.fillRect(px + 23, yP + 4, 6, 15);
        ctx.fillStyle = isDomain ? DOMAIN_INK : '#4a3423';
        ctx.beginPath(); ctx.roundRect(px - 29, yP - 7, 6.5, 13, 2); ctx.fill();
        ctx.beginPath(); ctx.roundRect(px + 22.5, yP - 7, 6.5, 13, 2); ctx.fill();
      }
      ctx.restore();

      // 7) 南岸手绘青苔不规则汀步石（8 块天然扁青石错落连接湖心莲洲与南岸，彻底告别棕色圆饼！）
      for (let s = 0; s < 8; s++) {
        const sx = oasis.isletX + Math.sin(s * 1.15) * 18;
        const sy = oasis.y + 278 + s * 42;
        const rx = 22 + (s % 3) * 4;
        const ry = 10 + (s % 2) * 2.5;
        // 浸水暗边与轻柔水纹
        ctx.strokeStyle = 'rgba(222, 248, 242, 0.24)';
        ctx.lineWidth = 1.0;
        ctx.beginPath(); ctx.ellipse(sx, sy + 2, rx + 5, ry + 3, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = 'rgba(12, 42, 46, 0.34)';
        ctx.beginPath(); ctx.ellipse(sx + 2, sy + 4, rx + 2, ry + 1, 0, 0, Math.PI * 2); ctx.fill();
        if (!isDomain && paintWetStone(ctx, sx, sy, rx, ry, s % 2)) continue;
        // 不规则多边形扁平青石板（无闭合黑框）
        ctx.fillStyle = isDomain ? '#dad4c6' : (s % 2 === 0 ? '#7c867b' : '#8c8878');
        ctx.beginPath();
        ctx.moveTo(sx - rx, sy + 1);
        ctx.lineTo(sx - rx * 0.55, sy - ry * 0.85);
        ctx.lineTo(sx + rx * 0.45, sy - ry);
        ctx.lineTo(sx + rx, sy - ry * 0.15);
        ctx.lineTo(sx + rx * 0.65, sy + ry * 0.92);
        ctx.lineTo(sx - rx * 0.42, sy + ry * 0.85);
        ctx.closePath();
        ctx.fill();
        if (!isDomain) {
          ctx.fillStyle = 'rgba(196, 206, 186, 0.34)';
          ctx.beginPath(); ctx.ellipse(sx - 4, sy - 2, rx * 0.48, ry * 0.38, -0.1, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(66, 114, 78, 0.36)';
          ctx.beginPath(); ctx.ellipse(sx + rx * 0.42, sy + 1, 5.5, 3.0, 0.2, 0, Math.PI * 2); ctx.fill();
        }
      }

      ctx.restore();
    }

    // --- B. 高山流水 · 青绿竹海（上瀑碧潭 + 九曲清溪 + 下碧潭汇水与伏流雾隐 + 溪鱼 + 拱桥！） ---
    const bsy = bamboo.y - bamboo.z * CLIFF_H;
    if (bamboo.x > viewRect.x1 - 960 && bamboo.x < viewRect.x2 + 960 && bsy > viewRect.y1 - 1150 && bsy < viewRect.y2 + 960) {
      ctx.save();
      const toSy = (pt) => pt.y - bamboo.z * CLIFF_H;
      const denseSpine = bamboo.streamSpine || streamPts;
      const streamSp = sprites.getBambooStream();
      if (!isDomain && streamSp && streamSp.canvas) {
        ctx.drawImage(streamSp.canvas, bamboo.x - streamSp.ax, bsy - streamSp.ay, streamSp.w, streamSp.h);

        // 1) 上瀑碧潭柔缓同心水波 + 下游「翠影汇潭」柔缓汇水波环
        const upPoolY = bamboo.y - 670 - bamboo.z * CLIFF_H;
        const dnPoolX = bamboo.x + 22;
        const dnPoolY = bamboo.y + 685 - bamboo.z * CLIFF_H;
        for (let k = 0; k < 3; k++) {
          const ph = (time * 0.34 + k * 0.33) % 1;
          ctx.strokeStyle = `rgba(232, 250, 246, ${((1 - ph) * 0.30).toFixed(3)})`;
          ctx.lineWidth = 1.1;
          ctx.beginPath(); ctx.ellipse(bamboo.x, upPoolY, 18 + ph * 94, 8 + ph * 38, 0, 0, Math.PI * 2); ctx.stroke();

          const ph2 = (time * 0.24 + k * 0.33 + 0.15) % 1;
          ctx.strokeStyle = `rgba(228, 250, 246, ${((1 - ph2) * 0.24).toFixed(3)})`;
          ctx.lineWidth = 1.05;
          ctx.beginPath(); ctx.ellipse(dnPoolX + 6, dnPoolY - 6, 20 + ph2 * 106, 10 + ph2 * 46, 0, 0, Math.PI * 2); ctx.stroke();
        }

        // 2) 严循 72 点平滑九曲样条的双层灵动流水丝带（告别 7 点折线飘上岸！）
        ctx.lineCap = 'round';
        const spLen = denseSpine.length;
        const streamCount = 26;
        for (let s = 0; s < streamCount; s++) {
          const lane = ((s % 3) - 1) * 14;
          const speed = 0.068 + (s % 4) * 0.014;
          const uHead = (time * speed + s / streamCount) % 0.88;
          if (uHead < 0.03 || uHead > 0.84) continue;
          const env = Math.sin(clamp((uHead - 0.03) / 0.81, 0, 1) * Math.PI);
          const fIdx = uHead * (spLen - 2);
          const i0 = clamp(Math.floor(fIdx), 0, spLen - 3);
          const frac = fIdx - i0;
          const p0 = denseSpine[i0];
          const p1 = denseSpine[i0 + 1];
          const p2 = denseSpine[i0 + 2];
          const x0 = lerp(p0.x, p1.x, frac);
          const y0 = lerp(toSy(p0), toSy(p1), frac);
          const ang0 = Math.atan2(toSy(p2) - toSy(p0), p2.x - p0.x);
          const nx = -Math.sin(ang0);
          const ny = Math.cos(ang0);
          const sway = lane + Math.sin(uHead * 18 + s * 2.1) * 4.5;
          const wx = x0 + nx * sway;
          const wy = y0 + ny * sway;
          const segLen = 18 + (s % 3) * 9;

          // 底层淡青柔水带
          ctx.strokeStyle = `rgba(148, 224, 212, ${(env * 0.16).toFixed(3)})`;
          ctx.lineWidth = 3.8;
          ctx.beginPath();
          ctx.moveTo(wx - Math.cos(ang0) * segLen * 0.65, wy - Math.sin(ang0) * segLen * 0.65);
          ctx.quadraticCurveTo(wx + nx * 2.4, wy + ny * 2.4, wx + Math.cos(ang0) * segLen * 0.65, wy + Math.sin(ang0) * segLen * 0.65);
          ctx.stroke();

          // 表层纤细白玉水光丝
          ctx.strokeStyle = `rgba(234, 252, 248, ${(env * 0.30).toFixed(3)})`;
          ctx.lineWidth = 1.15;
          ctx.beginPath();
          ctx.moveTo(wx - Math.cos(ang0) * segLen * 0.5, wy - Math.sin(ang0) * segLen * 0.5);
          ctx.quadraticCurveTo(wx + nx * 2.0, wy + ny * 2.0, wx + Math.cos(ang0) * segLen * 0.5, wy + Math.sin(ang0) * segLen * 0.5);
          ctx.stroke();
        }

        // 3) 下碧潭南端伏流淡墨轻岚（缓缓飘散的水汽烟岚，令下游尾流化入山水画境！）
        for (let m = 0; m < 3; m++) {
          const drift = Math.sin(time * 0.38 + m * 2.1) * 18;
          const mx = dnPoolX - 38 + (m - 1) * 46 + drift;
          const my = dnPoolY + 115 + m * 28;
          const mg = ctx.createRadialGradient(mx, my, 12, mx, my, 118);
          mg.addColorStop(0, 'rgba(226, 240, 236, 0.24)');
          mg.addColorStop(0.55, 'rgba(196, 222, 216, 0.10)');
          mg.addColorStop(1, 'rgba(196, 222, 216, 0)');
          ctx.fillStyle = mg;
          ctx.beginPath();
          ctx.ellipse(mx, my, 118, 52, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.strokeStyle = 'rgba(17, 15, 13, 0.32)'; ctx.lineWidth = 44; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(denseSpine[0].x, toSy(denseSpine[0]));
        for (let k = 1; k < denseSpine.length; k++) ctx.lineTo(denseSpine[k].x, toSy(denseSpine[k]));
        ctx.stroke();
      }

      // 溪涧与碧潭游鱼 + 交互水波
      if (bamboo.creekFish) {
        for (let i = 0; i < bamboo.creekFish.length; i++) {
          drawInkFish(ctx, bamboo.creekFish[i], time, isDomain, true);
        }
      }
      for (let i = 0; i < lakeRipples.length; i++) {
        const rp = lakeRipples[i];
        if (Math.abs(rp.x - bamboo.x) > 700) continue;
        const a = clamp(rp.life / rp.maxLife, 0, 1) * 0.54;
        ctx.strokeStyle = `rgba(${rp.color}, ${a.toFixed(3)})`;
        ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.ellipse(rp.x, rp.y, rp.r, rp.r * 0.44, 0, 0, Math.PI * 2); ctx.stroke();
      }
      for (let i = 0; i < waterWaves.length; i++) {
        const wv = waterWaves[i];
        if (Math.abs(wv.x - bamboo.x) > 700) continue;
        const a = clamp(wv.life / wv.maxLife, 0, 1);
        ctx.save();
        ctx.translate(wv.x, wv.y);
        ctx.rotate(wv.angle);
        ctx.strokeStyle = `rgba(228, 250, 246, ${(a * 0.85).toFixed(3)})`;
        ctx.lineWidth = 4.2 * a + 1.0; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(0, 0, wv.r * (1.3 - a * 0.3), -0.95, 0.95); ctx.stroke();
        ctx.restore();
      }

      // 离线水墨朱栏木拱桥底座（含水面湿影、青石桥台、枯笔老木板与后侧朱漆曲栏）
      const brX = bamboo.x;
      const brY = bamboo.y - 88 - bamboo.z * CLIFF_H;
      const bridgeSp = sprites.getArchBridge();
      if (!isDomain && bridgeSp && bridgeSp.base && bridgeSp.base.canvas) {
        ctx.drawImage(bridgeSp.base.canvas, brX - bridgeSp.base.ax, brY - bridgeSp.base.ay);
      } else {
        ctx.save(); ctx.translate(brX, brY);
        ctx.fillStyle = '#dcd6c8'; ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.6;
        ctx.fillRect(-92, -16, 184, 36); ctx.strokeRect(-92, -16, 184, 36);
        ctx.restore();
      }
      ctx.restore();
    }

    // --- C. 抚琴水墨音波扩散环 ---
    for (let i = 0; i < qinRipples.length; i++) {
      const qr = qinRipples[i];
      if (qr.delay > 0) continue;
      const u = clamp(qr.elapsed / qr.duration, 0, 1);
      const r = 18 + (1 - Math.pow(1 - u, 2.5)) * qr.maxR;
      const a = Math.pow(1 - u, 1.4) * 0.72;
      const qsy = qr.y - qr.z * CLIFF_H;
      if (!Number.isFinite(qr.x) || !Number.isFinite(qsy) || a < 0.02) continue;
      ctx.strokeStyle = isDomain
        ? `rgba(200, 43, 32, ${a.toFixed(3)})`
        : `rgba(116, 208, 186, ${a.toFixed(3)})`;
      ctx.lineWidth = 2.6 * (1 - u * 0.55);
      ctx.beginPath();
      ctx.ellipse(qr.x, qsy, r, r * 0.48, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawBambooCluster(ctx, b, hero, time, windGust, sil) {
    const windPow = clamp(0.75 + windGust * 0.55, 0.7, 2.2);
    const wave = Math.sin(time * 2.2 - b.x * 0.004 + b.seed) * 9 * windPow;
    let part = 0;
    if (hero) {
      const hd = Math.hypot(b.x - hero.x, (b.y - hero.y) * 1.4);
      if (hd < 56 && hd > 0.1) part = Math.sign((b.x - hero.x) || 1) * (1 - hd / 56) * 16;
    }
    const culmCol = sil ? DOMAIN_INK : (b.tint === 0 ? '#2b5842' : b.tint === 1 ? '#396e52' : '#264a3e');
    const leafDark = sil ? DOMAIN_INK : (b.tint === 0 ? '#224a38' : '#2f6148');
    const leafLite = sil ? DOMAIN_INK : (b.tint === 1 ? '#64a678' : '#4f8e68');

    ctx.fillStyle = 'rgba(20, 32, 26, 0.22)';
    ctx.beginPath(); ctx.ellipse(4, 3, 24, 8, 0, 0, Math.PI * 2); ctx.fill();

    for (let c = 0; c < b.culms; c++) {
      const ox = (c - (b.culms - 1) * 0.5) * 9.5;
      const ch = b.h * (0.76 + ((c * 7) % 4) * 0.08);
      const lean = wave + part + (c - (b.culms - 1) * 0.5) * 4.5;
      const midX = ox + lean * 0.42;
      const midY = -ch * 0.55;
      const tipX = ox + lean;
      const tipY = -ch;

      ctx.strokeStyle = culmCol;
      ctx.lineWidth = c % 2 === 0 ? 3.2 : 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ox, 2);
      ctx.quadraticCurveTo(midX, midY, tipX, tipY);
      ctx.stroke();

      if (!sil) {
        ctx.strokeStyle = 'rgba(218, 240, 214, 0.55)';
        ctx.lineWidth = 1.0;
        for (let s = 1; s <= 3; s++) {
          const t = s * 0.24;
          const jx = (1 - t) * (1 - t) * ox + 2 * (1 - t) * t * midX + t * t * tipX;
          const jy = (1 - t) * (1 - t) * 2 + 2 * (1 - t) * t * midY + t * t * tipY;
          ctx.beginPath(); ctx.moveTo(jx - 2.4, jy); ctx.lineTo(jx + 2.4, jy); ctx.stroke();
        }
      }
      const nodes = [[tipX, tipY, 1.0], [lerp(midX, tipX, 0.45), lerp(midY, tipY, 0.45), 0.85]];
      for (const [nx, ny, sc] of nodes) {
        const lAngs = [-2.5, -2.0, -0.9, -0.35, 0.35];
        for (let k = 0; k < lAngs.length; k++) {
          const ang = lAngs[k] + (wave * 0.015);
          const lLen = (14 + (k % 2) * 5) * sc;
          ctx.save();
          ctx.translate(nx, ny);
          ctx.rotate(ang);
          ctx.fillStyle = (k % 2 === 0) ? leafDark : leafLite;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(lLen * 0.45, -2.6, lLen, 0);
          ctx.quadraticCurveTo(lLen * 0.45, 2.2, 0, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }
    }
  }

  /** 将 58 处多样水墨植物、湖心水榭、西岸驼铃古肆、东岸石泉、仙鹤与青绿竹海压入统一 Y 深度队列 */
  function collectDepthDrawables(drawQueue, { hero, viewRect, time = 0, windGust = 1.0, silhouetteOnly = false, renderMode = 'normal' }) {
    const isDomain = renderMode === 'ink_domain';
    const sil = silhouetteOnly || isDomain;
    if (!viewRect) return;

    const sway = Math.sin(time * 2.1) * 4.5 * clamp(windGust, 0.6, 2.0);

    // --- A. 十倍大漠月牙绿洲物件 ---
    if (oasis.x > viewRect.x1 - 2450 && oasis.x < viewRect.x2 + 2450 && oasis.y > viewRect.y1 - 1850 && oasis.y < viewRect.y2 + 1850) {
      // 1) 58 处 10 种非重复离线水墨植物（胡杨 + 垂柳 + 红柳灌丛 + 苍松）
      for (let i = 0; i < oasis.flora.length; i++) {
        const fl = oasis.flora[i];
        const fsy = fl.y - fl.z * CLIFF_H;
        if (fl.x < viewRect.x1 - 200 || fl.x > viewRect.x2 + 200 || fsy < viewRect.y1 - 240 || fsy > viewRect.y2 + 180) continue;
        drawQueue.push({
          y: fl.y,
          draw: (ctx) => {
            const sp = fl.kind === 'huyang' ? sprites.getHuyang(fl.variant)
              : fl.kind === 'willow' ? sprites.getWillow(fl.variant)
                : fl.kind === 'pine' ? sprites.getPine(fl.variant)
                  : sprites.getShrub(fl.variant);
            ctx.save();
            ctx.translate(fl.x, fsy);
            const tiltAmp = fl.kind === 'willow' ? 0.032 : (fl.kind === 'shrub' ? 0.028 : 0.018);
            const windTilt = Math.sin(time * 1.7 + fl.seed) * tiltAmp * clamp(windGust, 0.6, 2.0);
            ctx.transform(fl.flip * fl.scale, 0, windTilt, fl.scale, 0, 0);
            if (!sil && sp && sp.canvas) {
              ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
            } else {
              ctx.strokeStyle = DOMAIN_INK; ctx.lineWidth = 4; ctx.lineCap = 'round';
              ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -64); ctx.stroke();
            }
            ctx.restore();
          },
        });
      }

      // 2) 10 处斧劈皴岸石
      for (let i = 0; i < oasis.shoreRocks.length; i++) {
        const rk = oasis.shoreRocks[i];
        const rsy = rk.y - rk.z * CLIFF_H;
        if (rk.x < viewRect.x1 - 120 || rk.x > viewRect.x2 + 120 || rsy < viewRect.y1 - 120 || rsy > viewRect.y2 + 120) continue;
        drawQueue.push({
          y: rk.y,
          draw: (ctx) => {
            const sp = sprites.getRock(rk.variant);
            if (!sp || !sp.canvas || sil) return;
            ctx.save();
            ctx.translate(rk.x, rsy);
            ctx.scale(rk.flip * rk.scale, rk.scale);
            ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
            ctx.restore();
          },
        });
      }

      // 3) 26 丛柔墨水苇（弯曲渐细毛笔水苇，告别竖直棍草！）
      for (let i = 0; i < oasis.reeds.length; i++) {
        const rd = oasis.reeds[i];
        const rsy = rd.y - rd.z * CLIFF_H;
        if (rd.x < viewRect.x1 - 60 || rd.x > viewRect.x2 + 60 || rsy < viewRect.y1 - 60 || rsy > viewRect.y2 + 60) continue;
        drawQueue.push({
          y: rd.y,
          draw: (ctx) => {
            ctx.save();
            ctx.translate(rd.x, rsy);
            const sw = Math.sin(time * 2.2 + rd.seed) * 6.5 * clamp(windGust, 0.6, 1.8);
            ctx.lineCap = 'round';
            for (let g = -2; g <= 2; g++) {
              const bh = 20 + ((g + 3) % 3) * 7;
              const bend = g * 7.5 + sw;
              ctx.strokeStyle = sil ? DOMAIN_INK : (g % 2 === 0 ? 'rgba(52, 98, 72, 0.72)' : 'rgba(92, 134, 88, 0.64)');
              ctx.lineWidth = g === 0 ? 1.8 : 1.25;
              ctx.beginPath();
              ctx.moveTo(g * 3.5, 2);
              ctx.quadraticCurveTo(g * 4 + bend * 0.45, -bh * 0.58, g * 4 + bend, -bh);
              ctx.stroke();
              if (!sil && (g === -1 || g === 1)) {
                // 淡褐苇穗
                ctx.strokeStyle = 'rgba(184, 152, 104, 0.68)'; ctx.lineWidth = 2.6;
                ctx.beginPath(); ctx.moveTo(g * 4 + bend * 0.85, -bh * 0.85); ctx.lineTo(g * 4 + bend * 1.06, -bh - 4); ctx.stroke();
              }
            }
            ctx.restore();
          },
        });
      }

      // 4) 4 只栖泉丹顶仙鹤
      for (let i = 0; i < oasis.cranes.length; i++) {
        const cr = oasis.cranes[i];
        const csy = cr.y - cr.z * CLIFF_H;
        if (cr.x < viewRect.x1 - 60 || cr.x > viewRect.x2 + 60 || csy < viewRect.y1 - 60 || csy > viewRect.y2 + 60) continue;
        drawQueue.push({
          y: cr.y,
          draw: (ctx) => {
            ctx.save();
            ctx.translate(cr.x, csy);
            ctx.scale(cr.face, 1);
            const bob = Math.sin(time * 1.6 + cr.phase) * 1.4;
            ctx.fillStyle = 'rgba(20, 32, 28, 0.24)';
            ctx.beginPath(); ctx.ellipse(0, 2, 10, 3.5, 0, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#383028'; ctx.lineWidth = 1.1;
            ctx.beginPath(); ctx.moveTo(-2, 0); ctx.lineTo(-2, -13); ctx.moveTo(2, 0); ctx.lineTo(1.5, -13); ctx.stroke();
            ctx.fillStyle = sil ? DOMAIN_INK : '#f6f2e8';
            ctx.beginPath(); ctx.ellipse(0, -16 + bob * 0.4, 9.5, 4.8, -0.15, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#241e18';
            ctx.beginPath(); ctx.ellipse(-8.5, -14 + bob * 0.4, 4.2, 2.4, -0.25, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = sil ? DOMAIN_INK : '#f6f2e8'; ctx.lineWidth = 2.4;
            ctx.beginPath(); ctx.moveTo(6.5, -17); ctx.bezierCurveTo(10, -22, 8, -28, 11, -30 + bob); ctx.stroke();
            ctx.fillStyle = sil ? DOMAIN_INK : '#f6f2e8';
            ctx.beginPath(); ctx.arc(11, -30 + bob, 2.5, 0, Math.PI * 2); ctx.fill();
            if (!sil) {
              ctx.fillStyle = '#c83426';
              ctx.beginPath(); ctx.arc(10.5, -32 + bob, 1.3, 0, Math.PI * 2); ctx.fill();
            }
            ctx.strokeStyle = sil ? DOMAIN_INK : '#c28836'; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.moveTo(13, -30 + bob); ctx.lineTo(19, -29 + bob); ctx.stroke();
            ctx.restore();
          },
        });
      }

      // 5) 湖心碧泉水榭（离线水墨宋式重檐莲亭 + 摇曳暖玉风灯！）
      const isX = oasis.isletX;
      const isY = oasis.isletY - 14;
      const isSy = isY - 0.07 * CLIFF_H;
      drawQueue.push({
        y: isY,
        draw: (ctx) => {
          const pavSp = sprites.getPavilion(1);
          ctx.save();
          ctx.translate(isX, isSy);
          if (!sil && pavSp && pavSp.canvas) {
            ctx.drawImage(pavSp.canvas, -pavSp.ax, -pavSp.ay);
            const lx = 54 + sway * 0.45;
            const ly = -72;
            const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, 36);
            lg.addColorStop(0, 'rgba(255, 218, 132, 0.58)');
            lg.addColorStop(1, 'rgba(255, 172, 76, 0)');
            ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lx, ly, 36, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = 'rgba(42, 30, 20, 0.72)'; ctx.lineWidth = 1.0;
            ctx.beginPath(); ctx.moveTo(52, -88); ctx.lineTo(lx, ly - 6); ctx.stroke();
            ctx.fillStyle = '#f4be62';
            ctx.beginPath(); ctx.ellipse(lx, ly, 4.4, 6.8, 0, 0, Math.PI * 2); ctx.fill();
          } else {
            ctx.fillStyle = DOMAIN_INK;
            ctx.beginPath(); ctx.moveTo(-64, -76); ctx.quadraticCurveTo(0, -128, 64, -76); ctx.closePath(); ctx.fill();
          }
          ctx.restore();
        },
      });

      // 6) 西岸「古道驼铃茶肆遗迹」（系马石桩 + 半埋陶瓮 + 暖灯，丰富西岸探索记忆点）
      const cvX = oasis.caravanX;
      const cvY = oasis.caravanY;
      const cvZ = heightCache.sampleZ(cvX, cvY);
      const cvSy = cvY - cvZ * CLIFF_H;
      if (cvX > viewRect.x1 - 140 && cvX < viewRect.x2 + 140 && cvSy > viewRect.y1 - 140 && cvSy < viewRect.y2 + 140) {
        drawQueue.push({
          y: cvY,
          draw: (ctx) => {
            ctx.save();
            ctx.translate(cvX, cvSy);
            const rkSp = sprites.getRock(0);
            if (!sil && rkSp && rkSp.canvas) {
              ctx.save(); ctx.translate(-26, 4); ctx.scale(0.62, 0.58);
              ctx.drawImage(rkSp.canvas, -rkSp.ax, -rkSp.ay); ctx.restore();
            }
            // 风蚀木挑灯架 + 半埋沙中陶瓮
            ctx.strokeStyle = 'rgba(42, 30, 20, 0.85)'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(14, 4); ctx.lineTo(18, -68); ctx.lineTo(36, -64); ctx.stroke();
            if (!sil) {
              const g = ctx.createRadialGradient(34, -52, 2, 34, -52, 32);
              g.addColorStop(0, 'rgba(255, 204, 114, 0.56)'); g.addColorStop(1, 'rgba(255, 162, 68, 0)');
              ctx.fillStyle = g; ctx.beginPath(); ctx.arc(34, -52, 32, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = '#eca848'; ctx.beginPath(); ctx.ellipse(34, -52, 4, 6, 0, 0, Math.PI * 2); ctx.fill();
              // 陶瓮两只
              ctx.fillStyle = '#8b5c3c'; ctx.beginPath(); ctx.ellipse(2, -4, 9, 11, 0.25, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = '#754b32'; ctx.beginPath(); ctx.ellipse(26, 2, 7.5, 9, -0.35, 0, Math.PI * 2); ctx.fill();
            }
            ctx.restore();
          },
        });
      }

      // 7) 东岸清泉石眼（斧劈皴石 + 涌泉竹勺）
      const spX = oasis.interactX;
      const spY = oasis.interactY;
      const spZ = heightCache.sampleZ(spX, spY);
      const spSy = spY - spZ * CLIFF_H;
      drawQueue.push({
        y: spY,
        draw: (ctx) => {
          const sp = sprites.getRock(1);
          ctx.save();
          ctx.translate(spX, spSy);
          if (!sil && sp && sp.canvas) {
            ctx.save(); ctx.scale(0.56, 0.52);
            ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
            ctx.restore();
            const g = ctx.createRadialGradient(18, 2, 2, 18, 2, 26);
            g.addColorStop(0, 'rgba(98, 198, 182, 0.72)');
            g.addColorStop(1, 'rgba(98, 198, 182, 0)');
            ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(18, 2, 26, 11, 0, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = 'rgba(132, 98, 52, 0.85)'; ctx.lineWidth = 2.0;
            ctx.beginPath(); ctx.moveTo(4, -5); ctx.lineTo(28, -12); ctx.stroke();
          }
          ctx.restore();
        },
      });
    }

    // --- B. 高山流水 · 青绿竹海秘境物件（全量离线水墨笔刷图元！） ---
    const bsy = bamboo.y - bamboo.z * CLIFF_H;
    if (bamboo.x > viewRect.x1 - 1120 && bamboo.x < viewRect.x2 + 1120 && bsy > viewRect.y1 - 1220 && bsy < viewRect.y2 + 980) {
      // 1) 5 种国画写意墨竹丛（带弹性风摆 + 惊竹示警颤动 + 刀气/音刃斜切倒伏与青竹断桩！）
      for (let i = 0; i < bamboo.bamboos.length; i++) {
        const b = bamboo.bamboos[i];
        const bSy = b.y - b.z * CLIFF_H;
        if (b.x < viewRect.x1 - 160 || b.x > viewRect.x2 + 160 || bSy < viewRect.y1 - 240 || bSy > viewRect.y2 + 140) continue;
        drawQueue.push({
          y: b.y,
          draw: (ctx) => {
            const sp = sprites.getBambooGrove(b.variant);
            ctx.save();
            ctx.translate(b.x, bSy);
            if (b.sliced) {
              for (let st = -1; st <= 1; st++) {
                const sx = st * 11 * b.scale;
                const sh = (15 + (st === 0 ? 7 : 0)) * b.scale;
                ctx.fillStyle = sil ? DOMAIN_INK : '#34664a';
                ctx.beginPath();
                ctx.moveTo(sx - 3, 2);
                ctx.lineTo(sx - 2.5, -sh);
                ctx.lineTo(sx + 3.2, -sh + 4.5);
                ctx.lineTo(sx + 3, 2);
                ctx.closePath();
                ctx.fill();
                if (!sil) {
                  ctx.fillStyle = '#dce8c6';
                  ctx.beginPath();
                  ctx.ellipse(sx + 0.3, -sh + 2.2, 3.0, 1.5, 0.45, 0, Math.PI * 2);
                  ctx.fill();
                }
              }
              if (b.fallT < 0.99 && !sil && sp && sp.canvas) {
                const ease = 1 - Math.pow(1 - b.fallT, 2.4);
                const fade = clamp(1 - Math.max(0, (b.fallT - 0.45) / 0.55), 0, 1);
                ctx.globalAlpha = fade;
                ctx.translate(b.fallDir * ease * 32, -12 + ease * 14);
                ctx.rotate(b.fallDir * ease * 1.38);
                ctx.scale(b.flip * b.scale, b.scale);
                ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
              }
              ctx.restore();
              return;
            }
            const windPow = clamp(0.75 + windGust * 0.55, 0.7, 2.2);
            let tilt = Math.sin(time * 2.1 - b.x * 0.0038 + b.seed) * 0.042 * windPow;
            if (b.shakeTimer > 0) {
              tilt += Math.sin(time * 34 + b.seed) * 0.14 * clamp(b.shakeTimer / 0.95, 0, 1) * (b.shakeDir || 1);
            }
            if (hero) {
              const hd = Math.hypot(b.x - hero.x, (b.y - hero.y) * 1.35);
              if (hd < 62 && hd > 0.1) tilt += Math.sign((b.x - hero.x) || 1) * (1 - hd / 62) * 0.12;
            }
            ctx.transform(b.flip * b.scale, 0, tilt, b.scale, 0, 0);
            if (!sil && sp && sp.canvas) {
              ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
            } else {
              drawBambooCluster(ctx, { ...b, culms: 4, h: 110, tint: 0 }, hero, time, windGust, true);
            }
            ctx.restore();
          },
        });
      }

      // 2) 竹海点缀垂柳、远坡苍松与青绿灌丛（打破纯竹单调，呈现完整宋画山水！）
      for (let i = 0; i < (bamboo.accentFlora || []).length; i++) {
        const af = bamboo.accentFlora[i];
        const afSy = af.y - af.z * CLIFF_H;
        if (af.x < viewRect.x1 - 180 || af.x > viewRect.x2 + 180 || afSy < viewRect.y1 - 240 || afSy > viewRect.y2 + 160) continue;
        drawQueue.push({
          y: af.y,
          draw: (ctx) => {
            const sp = af.kind === 'willow' ? sprites.getWillow(af.variant)
              : af.kind === 'pine' ? sprites.getPine(af.variant)
                : sprites.getShrub(af.variant);
            if (sil || !sp || !sp.canvas) return;
            const wt = Math.sin(time * 1.8 + af.seed) * (af.kind === 'willow' ? 0.032 : 0.018) * clamp(windGust, 0.6, 2.0);
            ctx.save();
            ctx.translate(af.x, afSy);
            ctx.transform(af.flip * af.scale, 0, wt, af.scale, 0, 0);
            ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
            ctx.restore();
          },
        });
      }

      // 3) 溪畔斧劈皴青苔卧石
      for (let i = 0; i < bamboo.mossRocks.length; i++) {
        const r = bamboo.mossRocks[i];
        const rSy = r.y - r.z * CLIFF_H;
        if (r.x < viewRect.x1 - 100 || r.x > viewRect.x2 + 100 || rSy < viewRect.y1 - 100 || rSy > viewRect.y2 + 100) continue;
        drawQueue.push({
          y: r.y,
          draw: (ctx) => {
            const sp = sprites.getRock(1);
            if (!sil && sp && sp.canvas) {
              ctx.save();
              ctx.translate(r.x, rSy);
              ctx.scale((r.flip || 1) * r.sc, r.sc);
              ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
              ctx.restore();
            }
          },
        });
      }

      // 4) 离线水墨木拱桥前侧朱漆曲栏（独立 Y 深度，过桥时精准遮挡人物双足！）
      const brFrontY = bamboo.y - 64;
      const brFrontSy = brFrontY - bamboo.z * CLIFF_H;
      drawQueue.push({
        y: brFrontY,
        draw: (ctx) => {
          const bridgeSp = sprites.getArchBridge();
          ctx.save();
          ctx.translate(bamboo.x, brFrontSy);
          if (!sil && bridgeSp && bridgeSp.frontRail && bridgeSp.frontRail.canvas) {
            ctx.drawImage(bridgeSp.frontRail.canvas, -bridgeSp.frontRail.ax, -bridgeSp.frontRail.ay);
          } else {
            ctx.strokeStyle = DOMAIN_INK; ctx.lineWidth = 3.2;
            ctx.beginPath(); ctx.moveTo(-92, -14); ctx.quadraticCurveTo(0, -34, 92, -14); ctx.stroke();
          }
          ctx.restore();
        },
      });

      // 5) 离线水墨重檐「听琴水榭」（带七弦古琴案 + 檐下轻晃暖玉风灯，无缝承接琴魔 · 素商！）
      const px = bamboo.interactX;
      const py = bamboo.interactY - 12;
      const psy = py - bamboo.z * CLIFF_H;
      drawQueue.push({
        y: py,
        draw: (ctx) => {
          const pavSp = sprites.getPavilion(0);
          ctx.save();
          if (isDomain) { ctx.shadowColor = '#f5f1e6'; ctx.shadowBlur = 4; }
          ctx.translate(px, psy);
          if (!sil && pavSp && pavSp.canvas) {
            ctx.drawImage(pavSp.canvas, -pavSp.ax, -pavSp.ay);
            // 檐下动态轻晃暖玉风灯
            const lx = -58 + sway * 0.45;
            const ly = -76;
            const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, 38);
            lg.addColorStop(0, 'rgba(255, 224, 138, 0.58)');
            lg.addColorStop(1, 'rgba(255, 178, 84, 0)');
            ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lx, ly, 38, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = 'rgba(42, 30, 20, 0.72)'; ctx.lineWidth = 1.0;
            ctx.beginPath(); ctx.moveTo(-56, -92); ctx.lineTo(lx, ly - 6); ctx.stroke();
            ctx.fillStyle = '#f4c268';
            ctx.beginPath(); ctx.ellipse(lx, ly, 4.6, 7.0, 0, 0, Math.PI * 2); ctx.fill();
          } else {
            ctx.fillStyle = DOMAIN_INK;
            ctx.beginPath(); ctx.moveTo(-72, -82); ctx.quadraticCurveTo(0, -138, 72, -82); ctx.closePath(); ctx.fill();
          }
          ctx.restore();
        },
      });
    }
  }

  function drawParticlesOverlay(ctx, { viewRect, time = 0, timeId = 'dusk', renderMode = 'normal' }) {
    if (renderMode === 'ink_domain' || !viewRect) return;
    ctx.save();
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      const mz = heightCache.sampleZ(m.x, m.y);
      const sy = m.y - mz * CLIFF_H - 18;
      if (m.x < viewRect.x1 - 30 || m.x > viewRect.x2 + 30 || sy < viewRect.y1 - 30 || sy > viewRect.y2 + 30) continue;
      ctx.save();
      ctx.translate(m.x, sy);
      ctx.rotate(m.rot);
      if (m.isOasis) {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(236, 188, 76, 0.72)' : (i % 3 === 1 ? 'rgba(198, 134, 48, 0.64)' : 'rgba(116, 168, 108, 0.62)');
        ctx.beginPath(); ctx.ellipse(0, 0, m.size, m.size * 0.52, 0, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(84, 166, 118, 0.68)' : 'rgba(54, 128, 92, 0.62)';
        ctx.beginPath();
        ctx.moveTo(-m.size, 0); ctx.quadraticCurveTo(0, -1.8, m.size, 0); ctx.quadraticCurveTo(0, 1.8, -m.size, 0);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();

      if (timeId !== 'wind' && i % 2 === 0) {
        const gA = (0.32 + 0.68 * Math.max(0, Math.sin(time * 2.4 + m.phase))) * (timeId === 'night' ? 0.85 : 0.42);
        if (gA > 0.08 && Number.isFinite(m.x) && Number.isFinite(sy)) {
          const g = ctx.createRadialGradient(m.x, sy - 10, 0.5, m.x, sy - 10, 8.5);
          g.addColorStop(0, m.isOasis ? `rgba(255, 240, 164, ${gA.toFixed(3)})` : `rgba(176, 252, 212, ${gA.toFixed(3)})`);
          g.addColorStop(1, 'rgba(116, 224, 178, 0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(m.x, sy - 10, 8.5, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    for (let i = 0; i < bambooLeaves.length; i++) {
      const lf = bambooLeaves[i];
      const sy = lf.y - lf.z * CLIFF_H - lf.airH;
      if (lf.x < viewRect.x1 - 40 || lf.x > viewRect.x2 + 40 || sy < viewRect.y1 - 40 || sy > viewRect.y2 + 40) continue;
      const a = clamp(lf.life / Math.min(0.45, lf.maxLife), 0, 1) * 0.88;
      ctx.save();
      ctx.translate(lf.x, sy);
      ctx.rotate(lf.rot);
      ctx.fillStyle = lf.dark
        ? `rgba(26, 62, 48, ${a.toFixed(3)})`
        : `rgba(74, 154, 114, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(-lf.size, 0);
      ctx.quadraticCurveTo(0, -lf.size * 0.34, lf.size, 0);
      ctx.quadraticCurveTo(0, lf.size * 0.34, -lf.size, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  /** 在涉水主角双脚处绘制实时水深浸没柔雾与水波环（让玩家切身感受到「踩进湖水里」的深度！） */
  function drawHeroWaterSubmersion(ctx, hero, time = 0, renderMode = 'normal') {
    if (!hero || renderMode === 'ink_domain') return;
    // 在绿洲木栈桥、绿洲汀步石或青绿竹海朱栏木拱桥上不浸湿双脚！
    const onPier = Math.abs(hero.x - oasis.pierX) <= 32 && hero.y >= oasis.y - 320 && hero.y <= oasis.y + 88;
    const onSteps = Math.abs(hero.x - oasis.isletX) <= 34 && hero.y >= oasis.y + 260 && hero.y <= oasis.y + 605;
    const onBambooArch = Math.abs(hero.x - bamboo.x) <= 96 && Math.abs(hero.y - (bamboo.y - 88)) <= 24;
    if (onPier || onSteps || onBambooArch) return;
    const wOasis = sampleOasisLakeWater(hero.x, hero.y, oasis.x, oasis.y);
    const wBam = wOasis > 0 ? 0 : sampleBambooWater(hero.x, hero.y);
    const wd = Math.max(wOasis, wBam);
    if (wd < 0.08) return;

    const hsy = hero.y - (hero.terrainZ || 0) * CLIFF_H;
    const subH = clamp(5 + wd * 15, 5, 17);
    ctx.save();
    // 覆在靴踝之上的半透碧水幕（瞬间消除「浮在水面走地板」的割裂感！）
    const wg = ctx.createLinearGradient(hero.x, hsy - subH, hero.x, hsy + 6);
    wg.addColorStop(0, `rgba(48, 146, 138, ${(0.22 + wd * 0.25).toFixed(3)})`);
    wg.addColorStop(0.65, `rgba(26, 114, 116, ${(0.58 + wd * 0.28).toFixed(3)})`);
    wg.addColorStop(1, 'rgba(26, 114, 116, 0)');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.ellipse(hero.x, hsy - subH * 0.25, 22, subH * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();

    // 脚踝处轻荡的水面亮环
    const ph = (time * 1.45) % 1;
    ctx.strokeStyle = `rgba(232, 250, 246, ${((1 - ph) * 0.56).toFixed(3)})`;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.ellipse(hero.x, hsy - subH * 0.35, 11 + ph * 22, 4.5 + ph * 8.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  return {
    oasis,
    bamboo,
    sanctuaries,
    isPointInOasisLake,
    sampleOasisFishWater: (wx, wy) => sampleOasisFishWater(wx, wy, oasis.x, oasis.y),
    sampleBambooWater,
    drawHeroWaterSubmersion,
    triggerWaterSlash,
    triggerPebbleWaterSplash,
    triggerQinRipple,
    spawnLakeRipple,
    spawnBambooLeafBurst,
    sliceBambooNear,
    rustleBambooNear,
    regrowBambooGroves,
    getSlicedBambooCount,
    countDiscovered,
    update,
    getNearestInteractable,
    sampleSanctuaryAmbience,
    drawGroundLayer,
    collectDepthDrawables,
    drawParticlesOverlay,
    dispose: () => { if (!spriteBank) sprites.dispose(); },
  };
}

/** 供「万物墨录」图鉴直接复用的青绿修竹绘制 */
export function drawSanctuaryBambooPreview(ctx, { time = 0, windGust = 1.0, silhouetteOnly = false } = {}) {
  const sil = Boolean(silhouetteOnly);
  const windPow = clamp(0.75 + windGust * 0.55, 0.7, 2.2);
  const wave = Math.sin(time * 2.2) * 9 * windPow;
  const culmCol = sil ? '#110f0d' : '#2b5842';
  const leafDark = sil ? '#110f0d' : '#224a38';
  const leafLite = sil ? '#110f0d' : '#589c70';

  ctx.save();
  ctx.fillStyle = 'rgba(20, 32, 26, 0.22)';
  ctx.beginPath(); ctx.ellipse(4, 3, 28, 9, 0, 0, Math.PI * 2); ctx.fill();

  const culms = 5;
  const h = 112;
  for (let c = 0; c < culms; c++) {
    const ox = (c - (culms - 1) * 0.5) * 10.5;
    const ch = h * (0.76 + ((c * 7) % 4) * 0.08);
    const lean = wave + (c - (culms - 1) * 0.5) * 4.5;
    const midX = ox + lean * 0.42;
    const midY = -ch * 0.55;
    const tipX = ox + lean;
    const tipY = -ch;

    ctx.strokeStyle = culmCol;
    ctx.lineWidth = c % 2 === 0 ? 3.4 : 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ox, 2);
    ctx.quadraticCurveTo(midX, midY, tipX, tipY);
    ctx.stroke();

    if (!sil) {
      ctx.strokeStyle = 'rgba(218, 240, 214, 0.55)';
      ctx.lineWidth = 1.0;
      for (let s = 1; s <= 3; s++) {
        const t = s * 0.24;
        const jx = (1 - t) * (1 - t) * ox + 2 * (1 - t) * t * midX + t * t * tipX;
        const jy = (1 - t) * (1 - t) * 2 + 2 * (1 - t) * t * midY + t * t * tipY;
        ctx.beginPath(); ctx.moveTo(jx - 2.6, jy); ctx.lineTo(jx + 2.6, jy); ctx.stroke();
      }
    }
    const nodes = [[tipX, tipY, 1.0], [lerp(midX, tipX, 0.45), lerp(midY, tipY, 0.45), 0.85]];
    for (const [nx, ny, sc] of nodes) {
      const lAngs = [-2.5, -2.0, -0.9, -0.35, 0.35];
      for (let k = 0; k < lAngs.length; k++) {
        const ang = lAngs[k] + (wave * 0.015);
        const lLen = (15 + (k % 2) * 5) * sc;
        ctx.save();
        ctx.translate(nx, ny);
        ctx.rotate(ang);
        ctx.fillStyle = (k % 2 === 0) ? leafDark : leafLite;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(lLen * 0.45, -2.8, lLen, 0);
        ctx.quadraticCurveTo(lLen * 0.45, 2.4, 0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  }
  ctx.restore();
}

/** 供「万物墨录」图鉴直接复用的墨池锦鲤绘制 */
export function drawSanctuaryFishPreview(ctx, species = 'koi', { time = 0, faceSign = 1, size = 1.5, silhouetteOnly = false } = {}) {
  const isDomain = Boolean(silhouetteOnly);
  const sc = size;
  const wag = Math.sin(time * 5.2) * 3.8 * sc;
  const bodyCol = isDomain
    ? '#110f0d'
    : species === 'koi'
      ? '#d4422a'
      : species === 'ink_carp'
        ? '#1c2a2e'
        : '#9ed2c8';
  const accentCol = species === 'koi' ? '#f6d88a' : (species === 'ink_carp' ? '#5e7c80' : '#e6f6f2');

  ctx.save();
  ctx.scale(faceSign >= 0 ? 1 : -1, 1);
  if (!isDomain) {
    ctx.strokeStyle = 'rgba(46, 108, 114, 0.26)';
    ctx.lineWidth = 1.2;
    const rW = 22 + Math.sin(time * 2.4) * 4;
    ctx.beginPath(); ctx.ellipse(0, 8, rW, rW * 0.38, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(6, 26, 32, 0.22)';
  ctx.beginPath(); ctx.ellipse(3, 10, 11 * sc, 3.8 * sc, 0, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = bodyCol;
  ctx.beginPath();
  ctx.moveTo(-7 * sc, 0);
  ctx.quadraticCurveTo(-13 * sc, -4.5 * sc + wag, -16 * sc, -3.2 * sc + wag);
  ctx.quadraticCurveTo(-12 * sc, wag * 0.5, -16 * sc, 3.2 * sc + wag);
  ctx.quadraticCurveTo(-13 * sc, 4.5 * sc + wag, -7 * sc, 0);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(9 * sc, 0);
  ctx.quadraticCurveTo(3 * sc, -4.2 * sc, -8 * sc, wag * 0.25);
  ctx.quadraticCurveTo(3 * sc, 4.2 * sc, 9 * sc, 0);
  ctx.closePath();
  ctx.fill();

  if (!isDomain) {
    ctx.fillStyle = accentCol;
    ctx.globalAlpha = 0.78;
    ctx.beginPath(); ctx.ellipse(2 * sc, -0.5 * sc, 3.6 * sc, 1.5 * sc, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
