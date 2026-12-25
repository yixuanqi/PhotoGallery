// Phase 5 · 优化 Step 2: 大世界建筑、植被、断桥与关闸 2D 手绘水墨精绘器
// 与主角 brushEngine 统一焦墨轮廓 (#18130f)、暖冷体面受光、砖石错缝与飞白笔触，彻底告别简笔画色块！

import { clamp, lerp } from '../core/math.js';
import { CLIFF_H } from '../terrain/continentSpec.js';
import { paintWindGrass } from './wildInk.js';
import { drawTeaKeeper } from './wayfarers.js';

const INK_LINE = '#19130f';
const INK_SOFT = 'rgba(28, 20, 14, 0.44)';
const DOMAIN_INK = '#110f0d';
const DOMAIN_PAPER = '#f5f1e6';

/** 统一西北受光→东南淡墨接地投影 + 碎石/草根咬合（彻底取代孤立深色扁椭圆影！） */
function drawInkContactShadow(ctx, rx, ry, {
  shiftX = 11,
  shiftY = 4.5,
  rgb = '24, 20, 16',
  alpha = 0.24,
  screeRgb = null,
  tuftRgb = null,
  seed = 1,
} = {}) {
  ctx.save();
  // 外层柔羽淡墨投射影（向东南拉长，与全图太阳方位一致）
  const g = ctx.createRadialGradient(shiftX * 0.65, shiftY * 0.8, rx * 0.14, shiftX, shiftY, rx * 1.18);
  g.addColorStop(0, `rgba(${rgb}, ${(alpha * 1.12).toFixed(3)})`);
  g.addColorStop(0.55, `rgba(${rgb}, ${(alpha * 0.58).toFixed(3)})`);
  g.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(shiftX, shiftY, rx * 1.16, ry * 1.02, 0.08, 0, Math.PI * 2);
  ctx.fill();

  // 近脚接触暗晕（贴实物体底座，消除漂浮感）
  const cg = ctx.createRadialGradient(0, 2, rx * 0.08, 2, 3, rx * 0.78);
  cg.addColorStop(0, `rgba(${rgb}, ${(alpha * 1.25).toFixed(3)})`);
  cg.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.ellipse(2, 3, rx * 0.78, ry * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();

  // 接地碎石咬合
  if (screeRgb) {
    ctx.fillStyle = screeRgb;
    for (let k = 0; k < 4; k++) {
      const a = (hashProp(seed + k * 13.7) - 0.5) * 1.7;
      const sx = a * rx * 0.78;
      const sy = 2 + hashProp(seed + k * 29.3) * ry * 0.52;
      const sr = 2.6 + hashProp(seed + k * 41.1) * 3.6;
      ctx.beginPath();
      ctx.ellipse(sx, sy, sr * 1.25, sr * 0.56, (k - 1.5) * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // 接地细草/苔簇咬合
  if (tuftRgb) {
    ctx.strokeStyle = tuftRgb;
    ctx.lineWidth = 1.15;
    ctx.lineCap = 'round';
    for (let k = 0; k < 5; k++) {
      const bx = (hashProp(seed + 71 + k * 17.3) - 0.5) * rx * 1.32;
      const by = 3 + (hashProp(seed + 97 + k * 11.9) - 0.3) * ry * 0.55;
      const h = 4.5 + hashProp(seed + 131 + k * 7.1) * 5.2;
      const lean = (hashProp(seed + 151 + k * 5.3) - 0.42) * 6.5;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + lean * 0.45, by - h * 0.62, bx + lean, by - h);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function hashProp(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** 绘制带翘角飞檐与黑瓦楞的传统水墨屋顶 */
function drawInkTiledRoof(ctx, halfW, baseY, peakY, {
  eaveLift = 7,
  sil = false,
  ridge = true,
  ribs = 7,
} = {}) {
  ctx.save();
  // 屋檐下深影
  ctx.fillStyle = sil ? DOMAIN_INK : '#16110e';
  ctx.beginPath();
  ctx.moveTo(-halfW * 0.90, baseY + 3);
  ctx.lineTo(halfW * 0.90, baseY + 3);
  ctx.lineTo(halfW * 0.80, baseY + 8);
  ctx.lineTo(-halfW * 0.80, baseY + 8);
  ctx.closePath();
  ctx.fill();

  // 主瓦坡（两侧微翘飞檐）
  ctx.fillStyle = sil ? DOMAIN_INK : '#2a221d';
  ctx.strokeStyle = INK_LINE;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-halfW, baseY - eaveLift);
  ctx.quadraticCurveTo(-halfW * 0.48, (baseY + peakY) * 0.52, -halfW * 0.24, peakY);
  ctx.lineTo(halfW * 0.24, peakY);
  ctx.quadraticCurveTo(halfW * 0.48, (baseY + peakY) * 0.52, halfW, baseY - eaveLift);
  ctx.quadraticCurveTo(halfW * 0.50, baseY + 4, 0, baseY + 3);
  ctx.quadraticCurveTo(-halfW * 0.50, baseY + 4, -halfW, baseY - eaveLift);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (!sil) {
    // 西北受光暖灰亮坡
    ctx.fillStyle = 'rgba(132, 114, 96, 0.26)';
    ctx.beginPath();
    ctx.moveTo(-halfW * 0.92, baseY - eaveLift + 1);
    ctx.quadraticCurveTo(-halfW * 0.44, (baseY + peakY) * 0.54, -halfW * 0.22, peakY + 1);
    ctx.lineTo(2, peakY + 1);
    ctx.lineTo(-4, baseY + 2);
    ctx.quadraticCurveTo(-halfW * 0.46, baseY + 2, -halfW * 0.92, baseY - eaveLift + 1);
    ctx.closePath();
    ctx.fill();

    // 瓦楞条纹
    ctx.strokeStyle = 'rgba(16, 12, 9, 0.48)';
    ctx.lineWidth = 1.1;
    for (let i = 1; i < ribs; i++) {
      const u = (i / ribs) * 2 - 1;
      const topX = u * halfW * 0.22;
      const botX = u * halfW * 0.84;
      ctx.beginPath();
      ctx.moveTo(topX, peakY + 2);
      ctx.quadraticCurveTo((topX + botX) * 0.5, (peakY + baseY) * 0.54, botX, baseY + 1);
      ctx.stroke();
    }
    // 正脊与吻兽微翘
    if (ridge) {
      ctx.strokeStyle = '#4e4238';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-halfW * 0.27, peakY - 1);
      ctx.lineTo(halfW * 0.27, peakY - 1);
      ctx.stroke();
      ctx.strokeStyle = INK_LINE;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-halfW * 0.28, peakY - 2);
      ctx.lineTo(halfW * 0.28, peakY - 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** 绘制手绘水墨苍松针叶簇（层次锯齿轮廓 + 暗底/中绿/暖梢 + 松针短笔） */
function drawPineNeedleCluster(ctx, cx, cy, rx, ry, seed, sil) {
  ctx.save();
  ctx.translate(cx, cy);
  const lobes = 9;

  const traceCloud = (scaleX, scaleY, ox, oy) => {
    ctx.beginPath();
    for (let i = 0; i <= lobes; i++) {
      const a = (i / lobes) * Math.PI * 2;
      const aNext = ((i + 0.5) / lobes) * Math.PI * 2;
      const rVar = 0.86 + hashProp(seed + i * 7.3) * 0.26;
      const rMid = 0.72 + hashProp(seed + i * 11.1 + 3) * 0.16;
      const x1 = ox + Math.cos(a) * rx * scaleX * rVar;
      const y1 = oy + Math.sin(a) * ry * scaleY * rVar;
      const xm = ox + Math.cos(aNext) * rx * scaleX * rMid;
      const ym = oy + Math.sin(aNext) * ry * scaleY * rMid;
      if (i === 0) ctx.moveTo(x1, y1);
      else ctx.quadraticCurveTo(xm, ym, x1, y1);
    }
    ctx.closePath();
  };

  // 1) 暗墨松冠底影
  traceCloud(1.03, 1.04, 2, 3);
  ctx.fillStyle = sil ? DOMAIN_INK : '#1d261e';
  ctx.fill();
  ctx.strokeStyle = INK_LINE;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  if (!sil) {
    // 2) 青墨松针中层
    traceCloud(0.92, 0.88, -2, -1);
    ctx.fillStyle = '#2d3f2e';
    ctx.fill();

    // 3) 西北受光暖苔青顶面
    traceCloud(0.68, 0.58, -rx * 0.16, -ry * 0.22);
    ctx.fillStyle = '#475c42';
    ctx.fill();

    // 4) 外缘细锐松针短笔（手绘国画攒针质感）
    ctx.strokeStyle = 'rgba(20, 26, 20, 0.76)';
    ctx.lineWidth = 1.15;
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2 + hashProp(seed + k) * 0.25;
      const r0 = 0.78 + hashProp(seed + k * 3.1) * 0.16;
      const x0 = Math.cos(a) * rx * r0;
      const y0 = Math.sin(a) * ry * r0;
      const len = 4.2 + hashProp(seed + k * 5.7) * 3.8;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + Math.cos(a) * len, y0 + Math.sin(a) * len * 0.72);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** 绘制雕刻青石桥墩（错缝砌石 + 铁栓环 + 碎石基座） */
function drawStoneBridgePier(ctx, px, py, ang, halfW, sil) {
  const pierW = 24;
  const pierHalfH = halfW * 0.82;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(ang);

  // 接触阴影
  ctx.fillStyle = 'rgba(18, 12, 8, 0.34)';
  ctx.fillRect(-pierW * 0.5 + 4, -pierHalfH + 6, pierW + 2, pierHalfH * 2 + 2);

  // 下层宽基座
  ctx.fillStyle = sil ? DOMAIN_INK : '#4c4339';
  ctx.strokeStyle = INK_LINE;
  ctx.lineWidth = 1.6;
  ctx.fillRect(-pierW * 0.5 - 3, -pierHalfH - 3, pierW + 6, pierHalfH * 2 + 6);
  ctx.strokeRect(-pierW * 0.5 - 3, -pierHalfH - 3, pierW + 6, pierHalfH * 2 + 6);

  // 上层青石台面
  ctx.fillStyle = sil ? DOMAIN_INK : '#6f6253';
  ctx.fillRect(-pierW * 0.5, -pierHalfH, pierW, pierHalfH * 2);
  ctx.strokeRect(-pierW * 0.5, -pierHalfH, pierW, pierHalfH * 2);

  if (!sil) {
    // 迎光面亮边 + 石缝
    ctx.fillStyle = 'rgba(228, 206, 174, 0.24)';
    ctx.fillRect(-pierW * 0.5 + 1, -pierHalfH + 1, pierW * 0.45, pierHalfH * 2 - 2);
    ctx.strokeStyle = 'rgba(26, 19, 14, 0.52)';
    ctx.lineWidth = 1.1;
    for (let sy = -pierHalfH + 18; sy < pierHalfH - 8; sy += 18) {
      ctx.beginPath();
      ctx.moveTo(-pierW * 0.5, sy);
      ctx.lineTo(pierW * 0.5, sy);
      ctx.stroke();
    }
  }

  // 两端铸铁拴链石柱
  for (const by of [-pierHalfH + 2, pierHalfH - 2]) {
    ctx.fillStyle = sil ? DOMAIN_INK : '#2b231d';
    ctx.strokeStyle = INK_LINE;
    ctx.lineWidth = 1.4;
    ctx.fillRect(-6, by - 6, 12, 12);
    ctx.strokeRect(-6, by - 6, 12, 12);
    if (!sil) {
      ctx.strokeStyle = '#8b7b66';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(0, by, 3.2, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * 精绘东崖铁索木板吊桥与古河石拱桥：
 * - 未放桥态彻底废除悬空歪黑方块，改绘「断裂残木桥头 + 悬垂深谷随风微晃的铁索与断绳 + 对岸残桩」！
 * - 放桥态绘出逐块错落手绘木板、木纹钉帽、自然垂弧铁链扶手与桥下悬崖投影。
 */
export function drawContinentBridges(ctx, bridges, factsProxy, viewRect, time = 0, renderMode = 'normal', animState = null) {
  const isDomain = renderMode === 'ink_domain';
  for (let i = 0; i < bridges.length; i++) {
    const b = bridges[i];
    if (Math.max(b.x1, b.x2) < viewRect.x1 - 260 || Math.min(b.x1, b.x2) > viewRect.x2 + 260) continue;
    const active = !b.requiresFact || Boolean(factsProxy[b.requiresFact]);
    const isDrawbridge = b.kind === 'drawbridge';
    const rawProg = isDrawbridge
      ? (active ? (animState && Number.isFinite(animState.drawbridgeProgress) ? clamp(animState.drawbridgeProgress, 0, 1) : 1) : 0)
      : (active ? 1 : 0);
    const y1 = b.y1 - b.z1 * CLIFF_H;
    const y2 = b.y2 - b.z2 * CLIFF_H;
    const dx = b.x2 - b.x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;
    const ang = Math.atan2(dy, dx);

    ctx.save();
    if (isDomain) {
      ctx.shadowColor = DOMAIN_PAPER;
      ctx.shadowBlur = 3.5;
    }

    // 两端精雕青石桥墩
    drawStoneBridgePier(ctx, b.x1, y1, ang, b.halfW, isDomain);
    drawStoneBridgePier(ctx, b.x2, y2, ang, b.halfW, isDomain);

    if (isDrawbridge && rawProg < 0.999) {
      // === 东崖铁索吊桥：收起高悬态 (rawProg=0) -> 链断砸落动画 (0<rawProg<1) ===
      const p = clamp(rawProg, 0, 1);
      // 铰接旋转角：收起时近 76° 昂起悬在西崖门墩之上，落下时加速归平至 0°
      const theta = (1 - p) * (Math.PI * 0.42);
      const reach = Math.cos(theta);
      const liftY = Math.sin(theta) * len * 0.36;
      const tipX = b.x1 + dx * reach;
      const tipY = y1 + dy * reach - liftY;
      const halfSpan = b.halfW * 0.72;

      // 1) 随桥板下砸在深谷拉长变浓的投影
      if (!isDomain) {
        const shAlpha = 0.14 + p * 0.22;
        ctx.strokeStyle = `rgba(18, 12, 8, ${shAlpha.toFixed(3)})`;
        ctx.lineWidth = b.halfW * (1.15 + p * 0.35);
        ctx.beginPath();
        ctx.moveTo(b.x1, y1 + 16);
        ctx.lineTo(b.x1 + dx * (0.22 + p * 0.78), y1 + dy * (0.22 + p * 0.78) + 24);
        ctx.stroke();
      }

      // 2) 承重双木纵梁（随仰角缩短与上翘）
      for (const side of [-0.46, 0.46]) {
        const ox = nx * b.halfW * side;
        const oy = ny * b.halfW * side;
        ctx.strokeStyle = isDomain ? DOMAIN_INK : '#342418';
        ctx.lineWidth = 7.2;
        ctx.beginPath();
        ctx.moveTo(b.x1 + ox, y1 + oy + 2);
        ctx.lineTo(tipX + ox, tipY + oy + 2);
        ctx.stroke();
      }

      // 3) 透视缩短的实木吊桥桥板
      const plankCount = 24;
      const effSpanLen = Math.hypot(tipX - b.x1, tipY - y1) || 1;
      const swingAng = Math.atan2(tipY - y1, tipX - b.x1);
      const plankStep = effSpanLen / plankCount;
      for (let s = 0; s < plankCount; s++) {
        const u = (s + 0.5) / plankCount;
        const cx = lerp(b.x1, tipX, u);
        const cy = lerp(y1, tipY, u);
        const h1 = hashProp(i * 97 + s * 13.3);
        const h2 = hashProp(i * 97 + s * 29.7);
        const pW = Math.max(3.2, plankStep * (0.82 + h1 * 0.12));
        const pLen = halfSpan * (0.94 + h2 * 0.08);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(swingAng);
        if (isDomain) {
          ctx.fillStyle = DOMAIN_INK;
          ctx.strokeStyle = DOMAIN_PAPER;
          ctx.lineWidth = 0.9;
        } else {
          const shade = Math.round((h2 - 0.5) * 22 - (1 - p) * 16);
          ctx.fillStyle = `rgb(${clamp(112 + shade, 48, 170)}, ${clamp(82 + Math.round(shade * 0.8), 36, 136)}, ${clamp(56 + Math.round(shade * 0.6), 26, 102)})`;
          ctx.strokeStyle = 'rgba(30, 20, 14, 0.72)';
          ctx.lineWidth = 1.1;
        }
        ctx.fillRect(-pW * 0.5, -pLen, pW, pLen * 2);
        ctx.strokeRect(-pW * 0.5, -pLen, pW, pLen * 2);
        ctx.restore();
      }

      // 4) 西崖绞盘拴链铁索（拉紧吊起或放链下坠）
      for (const side of [-0.74, 0.74]) {
        const ox = nx * b.halfW * side;
        const oy = ny * b.halfW * side;
        const anchorX = b.x1 + ox - ux * 16;
        const anchorY = y1 + oy - 22;
        const hookX = lerp(b.x1, tipX, 0.86) + ox;
        const hookY = lerp(y1, tipY, 0.86) + oy - 4;
        const slack = p > 0.02 ? Math.sin(p * Math.PI) * 26 : 4;
        ctx.strokeStyle = isDomain ? DOMAIN_INK : '#1f1814';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(anchorX, anchorY);
        ctx.quadraticCurveTo((anchorX + hookX) * 0.5, (anchorY + hookY) * 0.5 + slack, hookX, hookY);
        ctx.stroke();
      }

      // 5) 对岸东崖等待搭接的石墩垂风断链
      for (const side of [-0.72, 0.72]) {
        const ax = b.x2 + nx * b.halfW * side - ux * 8;
        const ay = y2 + ny * b.halfW * side - 6;
        const sway = Math.sin(time * 2.2 + side * 4) * 7;
        ctx.strokeStyle = isDomain ? DOMAIN_INK : 'rgba(34, 27, 22, 0.82)';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(ax - ux * 18 + sway * 0.5, ay + 24, ax - ux * 12 + sway, ay + 44);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    } else if (active) {
      // 1) 桥身投射入深谷的柔化长影
      if (!isDomain) {
        ctx.strokeStyle = 'rgba(18, 12, 8, 0.30)';
        ctx.lineWidth = b.halfW * 1.48;
        ctx.beginPath();
        ctx.moveTo(b.x1, y1 + 18);
        ctx.lineTo(b.x2, y2 + 18);
        ctx.stroke();
      }

      // 2) 底部双道承重粗木纵梁
      for (const side of [-0.46, 0.46]) {
        const ox = nx * b.halfW * side;
        const oy = ny * b.halfW * side;
        ctx.strokeStyle = isDomain ? DOMAIN_INK : '#342418';
        ctx.lineWidth = 7.5;
        ctx.beginPath();
        ctx.moveTo(b.x1 + ox, y1 + oy + 3);
        ctx.lineTo(b.x2 + ox, y2 + oy + 3);
        ctx.stroke();
      }

      // 3) 逐块错落手绘实木桥板（带木纹、微小缝隙、铁钉与焦墨廓线！）
      const plankCount = Math.max(12, Math.round(len / 20));
      const plankStep = len / plankCount;
      const halfSpan = b.halfW * 0.72;
      for (let s = 0; s < plankCount; s++) {
        const t = (s + 0.5) / plankCount;
        const cx = lerp(b.x1, b.x2, t);
        const cy = lerp(y1, y2, t);
        const h1 = hashProp(i * 97 + s * 13.3);
        const h2 = hashProp(i * 97 + s * 29.7);
        const pW = plankStep * (0.78 + h1 * 0.14);
        const pLen = halfSpan * (0.94 + h2 * 0.10);
        const jitterA = (h1 - 0.5) * 0.045;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ang + jitterA);
        if (isDomain) {
          ctx.fillStyle = DOMAIN_INK;
          ctx.strokeStyle = DOMAIN_PAPER;
          ctx.lineWidth = 1.0;
        } else {
          const shade = Math.round((h2 - 0.5) * 24);
          ctx.fillStyle = `rgb(${112 + shade}, ${82 + Math.round(shade * 0.8)}, ${56 + Math.round(shade * 0.6)})`;
          ctx.strokeStyle = INK_LINE;
          ctx.lineWidth = 1.25;
        }
        ctx.fillRect(-pW * 0.5, -pLen, pW, pLen * 2);
        ctx.strokeRect(-pW * 0.5, -pLen, pW, pLen * 2);
        if (!isDomain) {
          // 迎光木板缘 + 铁钉点
          ctx.fillStyle = 'rgba(222, 186, 142, 0.22)';
          ctx.fillRect(-pW * 0.5 + 1, -pLen + 1, pW * 0.35, pLen * 2 - 2);
          ctx.fillStyle = '#241a13';
          ctx.fillRect(-1.5, -pLen * 0.66, 2.5, 2.5);
          ctx.fillRect(-1.5, pLen * 0.62, 2.5, 2.5);
        }
        ctx.restore();
      }

      // 4) 两侧自然微垂的玄铁索扶手 + 木立柱 + 麻绳绑扎
      const sag = Math.min(18, len * 0.032);
      const postSteps = Math.max(4, Math.round(len / 95));
      for (const side of [-0.74, 0.74]) {
        const ox = nx * b.halfW * side;
        const oy = ny * b.halfW * side;
        const midX = (b.x1 + b.x2) * 0.5 + ox;
        const midY = (y1 + y2) * 0.5 + oy + sag;

        // 下层索
        ctx.strokeStyle = isDomain ? DOMAIN_INK : '#2a221c';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(b.x1 + ox, y1 + oy - 5);
        ctx.quadraticCurveTo(midX, midY - 4, b.x2 + ox, y2 + oy - 5);
        ctx.stroke();

        // 上层主铁链扶手（带微弱高光丝）
        ctx.strokeStyle = isDomain ? DOMAIN_INK : '#1d1713';
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.moveTo(b.x1 + ox, y1 + oy - 16);
        ctx.quadraticCurveTo(midX, midY - 12, b.x2 + ox, y2 + oy - 16);
        ctx.stroke();

        if (!isDomain) {
          ctx.strokeStyle = 'rgba(196, 178, 152, 0.36)';
          ctx.lineWidth = 1.0;
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.moveTo(b.x1 + ox, y1 + oy - 17);
          ctx.quadraticCurveTo(midX, midY - 13, b.x2 + ox, y2 + oy - 17);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // 护栏木桩
        for (let k = 1; k < postSteps; k++) {
          const u = k / postSteps;
          const px = lerp(b.x1, b.x2, u) + ox;
          const py = lerp(y1, y2, u) + oy + 4 * u * (1 - u) * sag * 0.35;
          ctx.fillStyle = isDomain ? DOMAIN_INK : '#3c2b1e';
          ctx.strokeStyle = INK_LINE;
          ctx.lineWidth = 1.2;
          ctx.fillRect(px - 3, py - 19, 6, 21);
          ctx.strokeRect(px - 3, py - 19, 6, 21);
        }
      }
    } else {
      // === 未放桥态：自然断裂木栈头 + 垂落峡谷随风轻摆的铁索断绳（彻底消灭悬空歪方块！） ===
      const drawBrokenBridgehead = (endX, endY, dirSign, stubLen) => {
        const sx = ux * dirSign;
        const sy = uy * dirSign;
        const halfSpan = b.halfW * 0.72;
        const plankCnt = stubLen > 24 ? 3 : 2;
        const step = stubLen / plankCnt;
        for (let s = 0; s < plankCnt; s++) {
          const dist = 10 + s * step;
          const cx = endX + sx * dist;
          const cy = endY + sy * dist;
          const h = hashProp(i * 41 + s * 17 + dirSign * 3);
          const jagged = s === plankCnt - 1;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(ang + (h - 0.5) * 0.14);
          ctx.fillStyle = isDomain ? DOMAIN_INK : (s % 2 === 0 ? '#684c35' : '#583f2b');
          ctx.strokeStyle = INK_LINE;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(-step * 0.45, -halfSpan * 0.92);
          ctx.lineTo(step * (jagged ? 0.55 : 0.45), -halfSpan * 0.85);
          if (jagged) {
            ctx.lineTo(step * 0.12, -halfSpan * 0.25);
            ctx.lineTo(step * 0.62, halfSpan * 0.18);
            ctx.lineTo(step * 0.24, halfSpan * 0.86);
          } else {
            ctx.lineTo(step * 0.45, halfSpan * 0.90);
          }
          ctx.lineTo(-step * 0.45, halfSpan * 0.92);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        // 两根垂入深谷、随山风缓缓摇曳的断链残索
        for (const side of [-0.72, 0.72]) {
          const ax = endX + nx * b.halfW * side + sx * 8;
          const ay = endY + ny * b.halfW * side - 6;
          const sway = Math.sin(time * 2.2 + side * 4 + dirSign) * 9;
          const dropLen = stubLen > 24 ? 64 : 42;
          ctx.strokeStyle = isDomain ? DOMAIN_INK : '#221b16';
          ctx.lineWidth = 2.6;
          ctx.setLineDash([6, 3]);
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.quadraticCurveTo(ax + sx * 22 + sway * 0.5, ay + dropLen * 0.55, ax + sx * 14 + sway, ay + dropLen);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      };

      drawBrokenBridgehead(b.x1, y1, 1, 34);
      drawBrokenBridgehead(b.x2, y2, -1, 20);
    }

    ctx.restore();
  }
}

/** 精绘双向物理关口（石砌门墩 + 铆钉铁栅栏 + 朱漆「铁闸」封牌） */
export function drawContinentGatesInk(ctx, gates, factsProxy, viewRect, renderMode = 'normal', animState = null) {
  const isDomain = renderMode === 'ink_domain';
  for (let i = 0; i < gates.length; i++) {
    const g = gates[i];
    const gx = g.visualX;
    const y1 = g.visualY1 - g.z * CLIFF_H;
    const y2 = g.visualY2 - g.z * CLIFF_H;
    if (gx < viewRect.x1 - 220 || gx > viewRect.x2 + 220 || y2 < viewRect.y1 - 240 || y1 > viewRect.y2 + 240) continue;
    const open = !g.requiresFact || Boolean(factsProxy[g.requiresFact]);
    const openProg = open
      ? (animState && Number.isFinite(animState.ironGateProgress) ? clamp(animState.ironGateProgress, 0, 1) : 1)
      : 0;
    ctx.save();
    if (isDomain) {
      ctx.shadowColor = DOMAIN_PAPER;
      ctx.shadowBlur = 3.5;
    }

    // 南北两座水墨玄石门墩碉堡（阶梯玄石基 + 错缝斧劈砌石 + 锯齿垛口女墙，无粗黑框！）
    for (const py of [y1, y2]) {
      ctx.fillStyle = 'rgba(14, 14, 18, 0.34)';
      ctx.beginPath(); ctx.ellipse(gx + 10, py + 24, 38, 14, 0, 0, Math.PI * 2); ctx.fill();
      const pierG = ctx.createLinearGradient(gx - 28, py - 34, gx + 28, py + 26);
      pierG.addColorStop(0, isDomain ? DOMAIN_INK : '#6f6c68');
      pierG.addColorStop(0.55, isDomain ? DOMAIN_INK : '#494746');
      pierG.addColorStop(1, isDomain ? DOMAIN_INK : '#272628');
      ctx.fillStyle = pierG;
      ctx.beginPath(); ctx.roundRect(gx - 28, py - 32, 56, 58, 3); ctx.fill();
      if (!isDomain) {
        // 错缝砌石线与斧劈暗面
        ctx.fillStyle = 'rgba(18, 18, 22, 0.34)';
        ctx.fillRect(gx + 4, py - 32, 24, 58);
        ctx.strokeStyle = 'rgba(20, 18, 16, 0.42)'; ctx.lineWidth = 1.1;
        for (let r = -16; r <= 14; r += 15) {
          ctx.beginPath(); ctx.moveTo(gx - 28, py + r); ctx.lineTo(gx + 28, py + r); ctx.stroke();
        }
        // 顶部城垛垛口
        ctx.fillStyle = '#363436';
        for (const mx of [-26, -7, 12]) {
          ctx.beginPath(); ctx.roundRect(gx + mx, py - 40, 14, 9, 1.5); ctx.fill();
        }
      }
    }

    // 地面玄石门槛槽
    ctx.fillStyle = isDomain ? DOMAIN_INK : 'rgba(30, 28, 30, 0.62)';
    ctx.fillRect(gx - 6, y1 + 24, 12, y2 - y1 - 48);

    if (openProg < 0.999) {
      // 水墨玄铁重闸（支持向南北石墩对开滑动的启闸演出动画！）
      const totalSpan = Math.max(20, y2 - y1 - 48);
      const leafLen = totalSpan * 0.5 * (1 - openProg);
      const gateG = ctx.createLinearGradient(gx - 13, y1, gx + 13, y1);
      gateG.addColorStop(0, isDomain ? DOMAIN_INK : '#42464c');
      gateG.addColorStop(0.5, isDomain ? DOMAIN_INK : '#26282e');
      gateG.addColorStop(1, isDomain ? DOMAIN_INK : '#14161a');

      const drawLeaf = (topY, hLen) => {
        if (hLen <= 2) return;
        ctx.fillStyle = 'rgba(12, 12, 16, 0.34)';
        ctx.fillRect(gx - 8, topY, 28, hLen);
        ctx.fillStyle = gateG;
        ctx.fillRect(gx - 13, topY, 26, hLen);
        if (!isDomain) {
          for (let py = topY + 18; py < topY + hLen - 6; py += 26) {
            ctx.fillStyle = 'rgba(84, 88, 96, 0.72)';
            ctx.fillRect(gx - 14, py - 2, 28, 4);
            ctx.fillStyle = 'rgba(176, 168, 152, 0.65)';
            ctx.beginPath(); ctx.arc(gx - 7, py, 1.6, 0, Math.PI * 2); ctx.arc(gx + 7, py, 1.6, 0, Math.PI * 2); ctx.fill();
          }
        }
      };
      drawLeaf(y1 + 24, leafLen);
      drawLeaf(y2 - 24 - leafLen, leafLen);

      if (openProg < 0.35) {
        const sealA = clamp(1 - openProg / 0.35, 0, 1);
        const midY = (y1 + y2) * 0.5;
        ctx.save();
        ctx.globalAlpha = sealA;
        ctx.fillStyle = 'rgba(138, 30, 24, 0.96)';
        ctx.beginPath(); ctx.roundRect(gx - 16, midY - 26, 32, 52, 3); ctx.fill();
        ctx.strokeStyle = 'rgba(218, 174, 86, 0.85)'; ctx.lineWidth = 1.3;
        ctx.strokeRect(gx - 12.5, midY - 22.5, 25, 45);
        ctx.font = 'bold 13px "Songti SC", serif';
        ctx.fillStyle = '#f8e2b2';
        ctx.textAlign = 'center';
        ctx.fillText('铁', gx, midY - 5);
        ctx.fillText('闸', gx, midY + 14);
        ctx.restore();
      }
    } else {
      ctx.strokeStyle = 'rgba(136, 114, 86, 0.52)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.moveTo(gx, y1 + 24);
      ctx.lineTo(gx, y2 - 24);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }
}

/** 统一 2D 手绘水墨大世界物件绘制器（覆盖关楼、箭楼、牌坊、茶棚、残墙、苍松、枯树、石灯、火盆、石柱、巨岩、油酒坛、拒马、战鼓、断车、兵架） */
export function drawContinentPropInk(ctx, p, {
  time = 0,
  windGust = 1.0,
  heroX = null,
  heroY = null,
  propSil = false,
  silhouetteOnly = false,
  isInkDomain = false,
  sprites = null,
} = {}) {
  const seed = (p.x || 0) * 0.13 + (p.y || 0) * 0.07;
  const variantHash = Math.abs(Math.floor((p.x || 0) * 0.37 + (p.y || 0) * 0.71));
  const flipSign = (variantHash % 2 === 0) ? 1 : -1;

  if (p.type === 'archway') {
    const archSp = !propSil && sprites && sprites.getArchway ? sprites.getArchway() : null;
    if (archSp && archSp.canvas) {
      ctx.drawImage(archSp.canvas, -archSp.ax, -archSp.ay);
      // 实时落款牌匾书法（支持各流域自定义匾名）
      ctx.fillStyle = '#f4dfb4';
      ctx.font = 'bold 12px "Songti SC", "STSong", serif';
      ctx.textAlign = 'center';
      ctx.fillText(p.plaque || '赤沙断驿', 0, -93);
      // 随风拂动的风蚀朱红残幡（无黑描边，轻盈飘逸）
      const wv = Math.sin(time * 3.6 + (p.x || 0) * 0.01) * (7 + Math.min(8, windGust * 3));
      const bg = ctx.createLinearGradient(-68, -94, -56 + wv, -38);
      bg.addColorStop(0, 'rgba(156, 36, 28, 0.92)');
      bg.addColorStop(0.7, 'rgba(128, 28, 22, 0.86)');
      bg.addColorStop(1, 'rgba(84, 20, 16, 0.72)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(-63, -94);
      ctx.quadraticCurveTo(-67 + wv * 0.45, -66, -61 + wv, -39);
      ctx.lineTo(-55 + wv * 0.92, -45);
      ctx.quadraticCurveTo(-58 + wv * 0.42, -68, -55, -94);
      ctx.closePath();
      ctx.fill();
      return;
    }
    // 精绘木石牌坊（抱鼓石础 + 斗拱横枋 + 飞檐瓦楞 + 书法牌匾 + 飘动残幡）
    ctx.fillStyle = 'rgba(20, 14, 10, 0.30)';
    ctx.beginPath(); ctx.ellipse(18, 6, 98, 20, 0, 0, Math.PI * 2); ctx.fill();
    // 抱鼓石础
    ctx.fillStyle = propSil ? DOMAIN_INK : '#6d5e4e';
    ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.5;
    for (const bx of [-78, 54]) {
      ctx.fillRect(bx, -16, 24, 18); ctx.strokeRect(bx, -16, 24, 18);
      if (!propSil) {
        ctx.fillStyle = '#4a3f34'; ctx.fillRect(bx + 12, -16, 12, 18);
        ctx.fillStyle = '#6d5e4e';
      }
    }
    // 粗木柱 + 焦墨勾边
    ctx.fillStyle = propSil ? DOMAIN_INK : '#3e2d20';
    for (const px of [-72, 60]) {
      ctx.fillRect(px, -118, 12, 114); ctx.strokeRect(px, -118, 12, 114);
      if (!propSil) {
        ctx.fillStyle = 'rgba(182, 144, 104, 0.18)'; ctx.fillRect(px + 1, -116, 4, 110);
        ctx.fillStyle = '#3e2d20';
      }
    }
    // 双层横枋与斗拱
    ctx.fillStyle = propSil ? DOMAIN_INK : '#32241a';
    ctx.fillRect(-86, -112, 172, 12); ctx.strokeRect(-86, -112, 172, 12);
    ctx.fillRect(-78, -94, 156, 8); ctx.strokeRect(-78, -94, 156, 8);
    if (!propSil) {
      ctx.fillStyle = '#4e3928';
      for (const dx of [-54, -28, 24, 50]) {
        ctx.fillRect(dx, -102, 8, 9);
      }
    }
    drawInkTiledRoof(ctx, 106, -112, -142, { eaveLift: 9, sil: propSil, ribs: 11 });
    // 牌匾
    ctx.fillStyle = propSil ? DOMAIN_INK : '#241a13';
    ctx.fillRect(-38, -106, 76, 23); ctx.strokeRect(-38, -106, 76, 23);
    if (!propSil) {
      ctx.strokeStyle = '#c4984e'; ctx.lineWidth = 1.2; ctx.strokeRect(-35, -103, 70, 17);
      ctx.fillStyle = '#f4dfb4';
      ctx.font = 'bold 12px "Songti SC", "STSong", serif';
      ctx.textAlign = 'center';
      ctx.fillText(p.plaque || '赤沙断驿', 0, -90);
      const wv = Math.sin(time * 3.8 + p.x) * 8;
      ctx.fillStyle = '#a82c22'; ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-64, -90); ctx.quadraticCurveTo(-68 + wv * 0.5, -62, -62 + wv, -38);
      ctx.lineTo(-54 + wv, -43); ctx.lineTo(-56, -90); ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
  } else if (p.type === 'tea_shed') {
    const teaSp = !propSil && sprites && sprites.getTeaShed ? sprites.getTeaShed() : null;
    if (teaSp && teaSp.canvas) {
      const { canvas, ax, ay, w, h } = teaSp;
      // A single depth-sorted shed used to hide the player behind the roof.
      // Fade the upper part only when the player's feet are behind the table.
      if (heroY != null && heroX != null && heroY < p.y && heroY > p.y - 120 && Math.abs(heroX - p.x) < 108) {
        const cut = ay - 40;
        ctx.save();
        ctx.globalAlpha *= 0.32;
        ctx.drawImage(canvas, 0, 0, w, cut, -ax, -ay, w, cut);
        ctx.restore();
        ctx.drawImage(canvas, 0, cut, w, h - cut, -ax, cut - ay, w, h - cut);
      } else {
        ctx.drawImage(canvas, -ax, -ay);
      }
      drawTeaKeeper(ctx, silhouetteOnly || isInkDomain);
      if (!silhouetteOnly && !isInkDomain) {
        const sw = Math.sin(time * 2.5) * 4;
        ctx.strokeStyle = 'rgba(38, 26, 18, 0.78)'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(-50, -70); ctx.lineTo(-50 + sw, -54); ctx.stroke();
        const lg = ctx.createRadialGradient(-50 + sw, -48, 2, -50 + sw, -48, 42);
        lg.addColorStop(0, 'rgba(255, 194, 96, 0.56)');
        lg.addColorStop(0.55, 'rgba(248, 152, 54, 0.20)');
        lg.addColorStop(1, 'rgba(255, 140, 48, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.arc(-50 + sw, -48, 42, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f4b252';
        ctx.beginPath(); ctx.ellipse(-50 + sw, -48, 5.8, 8.2, 0, 0, Math.PI * 2); ctx.fill();
        // 壶口袅袅升腾的暖白茶烟
        const st = (time * 0.5) % 1;
        ctx.fillStyle = `rgba(244, 238, 224, ${(Math.sin(st * Math.PI) * 0.36).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(-16 + Math.sin(time * 2) * 5, -34 - st * 28, 3.8 + st * 5, 0, Math.PI * 2); ctx.fill();
      }
      return;
    }
    // 墨境/剪影回退
    ctx.fillStyle = 'rgba(20, 14, 10, 0.30)';
    ctx.beginPath(); ctx.ellipse(16, 8, 94, 24, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = propSil ? DOMAIN_INK : '#3d2d20';
    ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.4;
    ctx.fillRect(-64, -84, 8, 86); ctx.strokeRect(-64, -84, 8, 86);
    ctx.fillRect(56, -84, 8, 86); ctx.strokeRect(56, -84, 8, 86);
    ctx.fillRect(-62, -46, 124, 6); ctx.strokeRect(-62, -46, 124, 6);
    if (!propSil) {
      ctx.fillStyle = 'rgba(78, 58, 38, 0.58)';
      ctx.fillRect(-56, -78, 112, 32);
      ctx.strokeStyle = 'rgba(34, 24, 16, 0.38)'; ctx.lineWidth = 1.0;
      for (let bx = -48; bx <= 48; bx += 8) {
        ctx.beginPath(); ctx.moveTo(bx, -78); ctx.lineTo(bx, -46); ctx.stroke();
      }
    }
    ctx.fillStyle = propSil ? DOMAIN_INK : '#5e442c';
    ctx.fillRect(-42, -24, 52, 8); ctx.strokeRect(-42, -24, 52, 8);
    ctx.fillStyle = propSil ? DOMAIN_INK : '#3e2c1c';
    ctx.fillRect(-38, -16, 5, 18); ctx.fillRect(2, -16, 5, 18);
    ctx.fillRect(-60, -14, 14, 5);
    drawTeaKeeper(ctx, propSil || silhouetteOnly || isInkDomain);
    drawInkTiledRoof(ctx, 90, -72, -108, { eaveLift: 8, sil: propSil, ribs: 9 });
    if (!silhouetteOnly && !isInkDomain) {
      const sw = Math.sin(time * 2.5) * 4;
      ctx.strokeStyle = '#1e1610'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-50, -68); ctx.lineTo(-50 + sw, -52); ctx.stroke();
      const lg = ctx.createRadialGradient(-50 + sw, -46, 2, -50 + sw, -46, 38);
      lg.addColorStop(0, 'rgba(255, 188, 92, 0.52)');
      lg.addColorStop(1, 'rgba(255, 140, 48, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.arc(-50 + sw, -46, 38, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f2aa4c'; ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.ellipse(-50 + sw, -46, 6, 8.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      const st = (time * 0.5) % 1;
      ctx.fillStyle = `rgba(244, 238, 224, ${(Math.sin(st * Math.PI) * 0.34).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(-14 + Math.sin(time * 2) * 5, -30 - st * 28, 4 + st * 5, 0, Math.PI * 2); ctx.fill();
    }
  } else if (p.type === 'watchtower' || p.type === 'gate_tower') {
    const isGate = p.type === 'gate_tower';
    if (!propSil && sprites) {
      const sp = isGate ? sprites.getGateTower?.() : sprites.getWatchtower?.();
      if (sp && sp.canvas) {
        ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
        return;
      }
    }
    ctx.fillStyle = 'rgba(20, 14, 10, 0.34)';
    ctx.beginPath(); ctx.ellipse(20, 8, isGate ? 72 : 56, 20, 0, 0, Math.PI * 2); ctx.fill();
    if (isGate) {
      // === 精绘东崖石砌关楼碉台（告别纯色梯形！阶梯石基 + 错缝砌石 + 箭眼 + 垛口 + 飞檐黑瓦顶） ===
      // 底层阶梯石基
      ctx.fillStyle = propSil ? DOMAIN_INK : '#4c4136';
      ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.6;
      ctx.fillRect(-52, -10, 104, 15); ctx.strokeRect(-52, -10, 104, 15);

      // 主塔身
      ctx.fillStyle = propSil ? DOMAIN_INK : '#6f5e4e';
      ctx.beginPath();
      ctx.moveTo(-47, -8); ctx.lineTo(-39, -96); ctx.lineTo(39, -96); ctx.lineTo(47, -8);
      ctx.closePath();
      ctx.fill(); ctx.stroke();

      if (!propSil) {
        // 东侧背阴体面
        ctx.fillStyle = '#483c32';
        ctx.beginPath();
        ctx.moveTo(7, -96); ctx.lineTo(39, -96); ctx.lineTo(47, -8); ctx.lineTo(9, -8);
        ctx.closePath();
        ctx.fill();
        // 西北受光亮棱
        ctx.fillStyle = 'rgba(232, 206, 170, 0.22)';
        ctx.beginPath();
        ctx.moveTo(-45, -10); ctx.lineTo(-38, -94); ctx.lineTo(-22, -94); ctx.lineTo(-26, -10);
        ctx.closePath();
        ctx.fill();

        // 错缝青石砌层线与风化裂纹
        ctx.strokeStyle = 'rgba(26, 19, 14, 0.44)'; ctx.lineWidth = 1.1;
        for (let r = 0; r < 6; r++) {
          const yy = -20 - r * 13;
          const hw = lerp(46, 39, (r + 1) / 6);
          ctx.beginPath(); ctx.moveTo(-hw, yy); ctx.lineTo(hw, yy); ctx.stroke();
          const offset = (r & 1) * 11;
          for (let vx = -hw + 14 + offset; vx < hw - 8; vx += 22) {
            ctx.beginPath(); ctx.moveTo(vx, yy); ctx.lineTo(vx, yy + 13); ctx.stroke();
          }
        }
        // 底部拱门洞与双扇铁钉木门
        ctx.fillStyle = '#251c15'; ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-14, -8); ctx.lineTo(-14, -30); ctx.arc(0, -30, 14, Math.PI, 0); ctx.lineTo(14, -8); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#5c4836'; ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.moveTo(0, -44); ctx.lineTo(0, -8); ctx.stroke();
        // 狭长深邃箭眼
        ctx.fillStyle = '#15100d';
        ctx.fillRect(-20, -76, 6, 16);
        ctx.fillRect(16, -76, 6, 16);
      }

      // 木托梁与锯齿城垛女墙（垛口）
      ctx.fillStyle = propSil ? DOMAIN_INK : '#3e2e21';
      ctx.fillRect(-45, -101, 90, 6); ctx.strokeRect(-45, -101, 90, 6);
      ctx.fillStyle = propSil ? DOMAIN_INK : '#584a3e';
      for (const mx of [-44, -24, -4, 16, 34]) {
        ctx.fillRect(mx, -112, 12, 11); ctx.strokeRect(mx, -112, 12, 11);
      }
      // 飞檐黑瓦顶
      drawInkTiledRoof(ctx, 60, -110, -142, { eaveLift: 8, sil: propSil, ribs: 9 });
    } else {
      // === 精绘木质演武箭楼（石础 + 斜撑木架 + 护栏箭台 + 飞檐黑瓦顶） ===
      ctx.fillStyle = propSil ? DOMAIN_INK : '#5c5044';
      ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.4;
      ctx.fillRect(-38, -5, 14, 10); ctx.strokeRect(-38, -5, 14, 10);
      ctx.fillRect(24, -5, 14, 10); ctx.strokeRect(24, -5, 14, 10);

      // 主立柱与交叉斜撑
      ctx.strokeStyle = INK_LINE; ctx.lineWidth = 8; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-31, 1); ctx.lineTo(-25, -88);
      ctx.moveTo(31, 1); ctx.lineTo(25, -88);
      ctx.stroke();
      if (!propSil) {
        ctx.strokeStyle = '#4b3624'; ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(-31, 1); ctx.lineTo(-25, -88);
        ctx.moveTo(31, 1); ctx.lineTo(25, -88);
        ctx.stroke();
      }
      ctx.strokeStyle = propSil ? DOMAIN_INK : '#3c2b1d'; ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(-29, -24); ctx.lineTo(28, -58);
      ctx.moveTo(29, -24); ctx.lineTo(-28, -58);
      ctx.moveTo(-28, -58); ctx.lineTo(26, -86);
      ctx.moveTo(28, -58); ctx.lineTo(-26, -86);
      ctx.stroke();

      // 挑出木平台与栅栏
      ctx.fillStyle = propSil ? DOMAIN_INK : '#5a422d';
      ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.5;
      ctx.fillRect(-43, -95, 86, 10); ctx.strokeRect(-43, -95, 86, 10);
      ctx.fillStyle = propSil ? DOMAIN_INK : '#3e2d1f';
      ctx.fillRect(-34, -124, 6, 30); ctx.strokeRect(-34, -124, 6, 30);
      ctx.fillRect(28, -124, 6, 30); ctx.strokeRect(28, -124, 6, 30);
      if (!propSil) {
        ctx.strokeStyle = '#4e3927'; ctx.lineWidth = 2.0;
        ctx.beginPath(); ctx.moveTo(-40, -108); ctx.lineTo(40, -108); ctx.stroke();
        for (let bx = -36; bx <= 36; bx += 12) {
          ctx.beginPath(); ctx.moveTo(bx, -95); ctx.lineTo(bx, -109); ctx.stroke();
        }
      }
      drawInkTiledRoof(ctx, 56, -121, -148, { eaveLift: 7, sil: propSil, ribs: 8 });
    }
  } else if (p.type === 'ruined_wall') {
    const w = p.w || 140;
    const h = p.h || 42;
    const wallSp = !propSil && sprites && sprites.getRuinedWall ? sprites.getRuinedWall(variantHash % 3) : null;
    if (wallSp && wallSp.canvas) {
      ctx.save();
      ctx.scale(flipSign * (w / 156), h / 44);
      ctx.drawImage(wallSp.canvas, -wallSp.ax, -wallSp.ay);
      ctx.restore();
      return;
    }
    // 墨境/剪影回退
    ctx.fillStyle = 'rgba(20, 14, 10, 0.28)';
    ctx.beginPath(); ctx.ellipse(10, 5, w * 0.56, 13, 0, 0, Math.PI * 2); ctx.fill();

    // 顶面厚沿（赋予残墙 2.5D 厚度感）
    ctx.fillStyle = propSil ? DOMAIN_INK : '#a28668';
    ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-w * 0.5, 4);
    ctx.lineTo(-w * 0.48, -h);
    ctx.lineTo(-w * 0.28, -h - 3);
    ctx.lineTo(-w * 0.14, -h + 7);
    ctx.lineTo(0, -h * 0.52);
    ctx.lineTo(w * 0.16, -h + 4);
    ctx.lineTo(w * 0.34, -h - 1);
    ctx.lineTo(w * 0.48, -h * 0.78);
    ctx.lineTo(w * 0.5, 4);
    ctx.closePath();
    ctx.fill();

    if (!propSil) {
      // 主墙正面略深
      ctx.fillStyle = '#7e654c';
      ctx.beginPath();
      ctx.moveTo(-w * 0.5, 4);
      ctx.lineTo(-w * 0.48, -h + 5);
      ctx.lineTo(-w * 0.28, -h + 3);
      ctx.lineTo(-w * 0.14, -h + 12);
      ctx.lineTo(0, -h * 0.44);
      ctx.lineTo(w * 0.16, -h + 9);
      ctx.lineTo(w * 0.34, -h + 5);
      ctx.lineTo(w * 0.48, -h * 0.72);
      ctx.lineTo(w * 0.5, 4);
      ctx.closePath();
      ctx.fill();

      // 墙脚潮暗石基
      ctx.fillStyle = '#534131';
      ctx.fillRect(-w * 0.49, -7, w * 0.98, 11);

      // 夯土层纹与砖块接缝 + 竖裂纹
      ctx.strokeStyle = 'rgba(34, 22, 14, 0.44)'; ctx.lineWidth = 1.1;
      for (const frac of [0.30, 0.58]) {
        ctx.beginPath(); ctx.moveTo(-w * 0.44, -h * frac); ctx.lineTo(w * 0.44, -h * frac); ctx.stroke();
      }
      for (const vx of [-w * 0.30, -w * 0.08, w * 0.18, w * 0.34]) {
        ctx.beginPath(); ctx.moveTo(vx, -h * 0.58); ctx.lineTo(vx + 3, -h * 0.24); ctx.stroke();
      }
    }
    // 焦墨外廓
    ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-w * 0.5, 4);
    ctx.lineTo(-w * 0.48, -h);
    ctx.lineTo(-w * 0.28, -h - 3);
    ctx.lineTo(-w * 0.14, -h + 7);
    ctx.lineTo(0, -h * 0.52);
    ctx.lineTo(w * 0.16, -h + 4);
    ctx.lineTo(w * 0.34, -h - 1);
    ctx.lineTo(w * 0.48, -h * 0.78);
    ctx.lineTo(w * 0.5, 4);
    ctx.closePath();
    ctx.stroke();
  } else if (p.type === 'weapon_rack') {
    const rackSp = !propSil && sprites && sprites.getWeaponRack ? sprites.getWeaponRack() : null;
    if (rackSp && rackSp.canvas) {
      ctx.save();
      ctx.scale(flipSign, 1);
      ctx.drawImage(rackSp.canvas, -rackSp.ax, -rackSp.ay);
      ctx.restore();
      return;
    }
    ctx.fillStyle = 'rgba(20, 14, 10, 0.28)';
    ctx.beginPath(); ctx.ellipse(4, 4, 34, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK_LINE; ctx.lineWidth = 5.6; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-26, 2); ctx.lineTo(-26, -42);
    ctx.moveTo(26, 2); ctx.lineTo(26, -42);
    ctx.moveTo(-30, -34); ctx.lineTo(30, -34);
    ctx.moveTo(-30, -14); ctx.lineTo(30, -14);
    ctx.stroke();
    if (!propSil) {
      ctx.strokeStyle = '#4a3524'; ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-26, 2); ctx.lineTo(-26, -42);
      ctx.moveTo(26, 2); ctx.lineTo(26, -42);
      ctx.moveTo(-30, -34); ctx.lineTo(30, -34);
      ctx.moveTo(-30, -14); ctx.lineTo(30, -14);
      ctx.stroke();
    }
    for (const wx of [-16, -4, 8, 18]) {
      ctx.strokeStyle = propSil ? DOMAIN_INK : '#6f5b46'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(wx, 2); ctx.lineTo(wx + 2, -56); ctx.stroke();
      ctx.fillStyle = propSil ? DOMAIN_INK : '#d8dfe4'; ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.0;
      ctx.beginPath(); ctx.moveTo(wx + 2, -67); ctx.lineTo(wx - 1.5, -54); ctx.lineTo(wx + 5.5, -54); ctx.closePath(); ctx.fill(); ctx.stroke();
      if (!propSil && (wx === -16 || wx === 8)) {
        ctx.fillStyle = '#a82c22';
        ctx.fillRect(wx, -54, 4, 6);
      }
    }
  } else if (p.type === 'war_drum') {
    const isBroken = (p.hp ?? 24) <= 0;
    const drumSp = !propSil && sprites && sprites.getWarDrum ? sprites.getWarDrum(isBroken ? 1 : 0) : null;
    if (drumSp && drumSp.canvas) {
      const pulse = isBroken ? 0 : (p._pulseFlash || 0);
      if (!isBroken && !silhouetteOnly && pulse > 0) {
        const pr = 26 + (1 - pulse / 0.72) * 115;
        ctx.strokeStyle = `rgba(224, 78, 42, ${(pulse * 0.85).toFixed(3)})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.ellipse(0, -26, pr, pr * 0.45, 0, 0, Math.PI * 2); ctx.stroke();
      }
      const jiggle = (!isBroken && pulse > 0) ? Math.sin(time * 42) * 2.5 : 0;
      ctx.drawImage(drumSp.canvas, -drumSp.ax + jiggle, -drumSp.ay);
      return;
    }
    if ((p.hp ?? 24) <= 0) {
      ctx.fillStyle = 'rgba(20, 14, 10, 0.22)';
      ctx.beginPath(); ctx.ellipse(4, 5, 30, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#3b281a'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-22, 4); ctx.lineTo(-10, -10); ctx.moveTo(20, 5); ctx.lineTo(8, -12); ctx.stroke();
      ctx.fillStyle = propSil ? DOMAIN_INK : '#5a1e18'; ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(2, -4, 18, 8, 0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = propSil ? DOMAIN_INK : '#bfb08c';
      ctx.beginPath(); ctx.moveTo(-10, -6); ctx.lineTo(4, -10); ctx.lineTo(14, -2); ctx.lineTo(-6, 2); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else {
      const pulse = p._pulseFlash || 0;
      if (!silhouetteOnly && pulse > 0) {
        const pr = 26 + (1 - pulse / 0.72) * 115;
        ctx.strokeStyle = `rgba(224, 78, 42, ${(pulse * 0.85).toFixed(3)})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.ellipse(0, -24, pr, pr * 0.45, 0, 0, Math.PI * 2); ctx.stroke();
      }
      const jiggle = pulse > 0 ? Math.sin(time * 42) * 2.5 : 0;
      ctx.fillStyle = 'rgba(20, 14, 10, 0.30)';
      ctx.beginPath(); ctx.ellipse(6, 5, 32, 11, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = INK_LINE; ctx.lineWidth = 6.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-22, 4); ctx.lineTo(-14, -44); ctx.moveTo(22, 4); ctx.lineTo(14, -44); ctx.stroke();
      if (!propSil) {
        ctx.strokeStyle = '#4a3220'; ctx.lineWidth = 3.8;
        ctx.beginPath(); ctx.moveTo(-22, 4); ctx.lineTo(-14, -44); ctx.moveTo(22, 4); ctx.lineTo(14, -44); ctx.stroke();
      }
      ctx.fillStyle = propSil ? DOMAIN_INK : (pulse > 0 ? '#a82c20' : '#7e241b');
      ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.ellipse(jiggle, -32, 24, 18, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = propSil ? '#2a2622' : '#e4d0a6';
      ctx.beginPath(); ctx.ellipse(-10 + jiggle, -32, 10, 15, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (!propSil) {
        // 鼓面铜钉圈
        ctx.fillStyle = '#c89b44';
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          ctx.beginPath(); ctx.arc(2 + jiggle + Math.cos(a) * 12, -32 + Math.sin(a) * 14, 1.5, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  } else if (p.type === 'cart_wreck') {
    const cartSp = !propSil && sprites && sprites.getCartWreck ? sprites.getCartWreck() : null;
    if (cartSp && cartSp.canvas) {
      ctx.save();
      ctx.scale(flipSign, 1);
      ctx.drawImage(cartSp.canvas, -cartSp.ax, -cartSp.ay);
      ctx.restore();
      return;
    }
    ctx.fillStyle = 'rgba(20, 14, 10, 0.28)';
    ctx.beginPath(); ctx.ellipse(6, 6, 52, 16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.rotate(-0.14);
    ctx.fillStyle = propSil ? DOMAIN_INK : '#63472e'; ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.6;
    ctx.fillRect(-38, -28, 66, 22); ctx.strokeRect(-38, -28, 66, 22);
    if (!propSil) {
      ctx.fillStyle = '#402e1d'; ctx.fillRect(-38, -14, 66, 8);
      ctx.strokeStyle = INK_SOFT; ctx.lineWidth = 1.1;
      for (const vx of [-20, -2, 14]) {
        ctx.beginPath(); ctx.moveTo(vx, -28); ctx.lineTo(vx, -6); ctx.stroke();
      }
    }
    ctx.strokeStyle = INK_LINE; ctx.lineWidth = 4.6;
    ctx.beginPath(); ctx.moveTo(28, -12); ctx.lineTo(54, -4); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = INK_LINE; ctx.lineWidth = 4.2;
    ctx.beginPath(); ctx.arc(-18, -8, 15, 0, Math.PI * 2); ctx.stroke();
    if (!propSil) {
      ctx.strokeStyle = '#4a3522'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(-18, -8, 15, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.strokeStyle = '#3b291a'; ctx.lineWidth = 2.2;
    for (let a = 0; a < 4; a++) {
      const ang = (a / 4) * Math.PI;
      ctx.beginPath(); ctx.moveTo(-18 - Math.cos(ang) * 14, -8 - Math.sin(ang) * 14);
      ctx.lineTo(-18 + Math.cos(ang) * 14, -8 + Math.sin(ang) * 14); ctx.stroke();
    }
  } else if (p.type === 'incense_burner' || p.type === 'brazier_stand') {
    const isIncense = p.type === 'incense_burner';
    const brazSp = !propSil && sprites && sprites.getBrazier ? sprites.getBrazier(isIncense ? 1 : 0) : null;
    if (brazSp && brazSp.canvas) {
      ctx.drawImage(brazSp.canvas, -brazSp.ax, -brazSp.ay);
      if (!silhouetteOnly) {
        if (!isIncense) {
          const fl = 0.88 + Math.sin(time * 8 + (p.x || 0)) * 0.12;
          const sw = Math.sin(time * 6.4 + (p.x || 0) * 0.3) * 2.5;
          if (!isInkDomain) {
            const glow = ctx.createRadialGradient(0, -35, 4, 0, -35, 46);
            glow.addColorStop(0, 'rgba(255, 160, 64, 0.44)');
            glow.addColorStop(0.55, 'rgba(244, 122, 38, 0.16)');
            glow.addColorStop(1, 'rgba(255, 110, 32, 0)');
            ctx.fillStyle = glow;
            ctx.beginPath(); ctx.arc(0, -35, 46, 0, Math.PI * 2); ctx.fill();
          }
          // 柔边焦墨烟雾 + 朦胧炽焰火光 + 细丝火星（彻底告别尖三角形火苗！）
          const leanB = -5 + sw * 1.4;
          if (!isInkDomain) {
            const smk = ctx.createRadialGradient(leanB * 0.9, -52 * fl, 3, leanB * 1.2, -56 * fl, 24);
            smk.addColorStop(0, 'rgba(32, 18, 14, 0.38)');
            smk.addColorStop(0.6, 'rgba(46, 28, 22, 0.16)');
            smk.addColorStop(1, 'rgba(36, 22, 18, 0)');
            ctx.fillStyle = smk;
            ctx.beginPath(); ctx.ellipse(leanB * 1.0, -54 * fl, 20, 24, -0.22, 0, Math.PI * 2); ctx.fill();
          }
          const bfg = ctx.createRadialGradient(0, -33, 2, leanB * 0.4, -40 * fl, 20);
          if (isInkDomain) {
            bfg.addColorStop(0, 'rgba(214, 46, 32, 0.90)');
            bfg.addColorStop(0.6, 'rgba(168, 28, 22, 0.42)');
            bfg.addColorStop(1, 'rgba(168, 28, 22, 0)');
          } else {
            bfg.addColorStop(0, 'rgba(255, 244, 192, 0.92)');
            bfg.addColorStop(0.38, 'rgba(246, 124, 34, 0.78)');
            bfg.addColorStop(0.76, 'rgba(186, 36, 16, 0.34)');
            bfg.addColorStop(1, 'rgba(140, 22, 12, 0)');
          }
          ctx.fillStyle = bfg;
          ctx.beginPath(); ctx.ellipse(leanB * 0.3, -39 * fl, 16, 21, -0.14, 0, Math.PI * 2); ctx.fill();
          ctx.lineCap = 'round';
          ctx.strokeStyle = isInkDomain ? 'rgba(220, 48, 34, 0.80)' : 'rgba(255, 206, 108, 0.85)';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(-2, -30);
          ctx.quadraticCurveTo(leanB * 0.5 - 3, -44 * fl, leanB * 0.9, -54 * fl);
          ctx.stroke();
        } else {
          for (let k = 0; k < 2; k++) {
            const st = (time * 0.34 + (p.x || 0) * 0.01 + k * 0.5) % 1;
            const env = Math.sin(st * Math.PI);
            ctx.fillStyle = `rgba(238, 232, 218, ${(env * 0.34).toFixed(3)})`;
            ctx.beginPath(); ctx.arc(Math.sin(time * 1.8 + k * 2) * 6, -34 - st * 46, 4.5 + st * 9, 0, Math.PI * 2); ctx.fill();
          }
        }
      }
      return;
    }
    // 墨境/剪影回退
    ctx.fillStyle = 'rgba(18, 13, 9, 0.30)';
    ctx.beginPath(); ctx.ellipse(4, 4, 24, 8.5, 0, 0, Math.PI * 2); ctx.fill();

    // 锻铁三足支架
    ctx.strokeStyle = INK_LINE; ctx.lineWidth = 4.0; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-13, 3); ctx.lineTo(-9, -15);
    ctx.moveTo(13, 3); ctx.lineTo(9, -15);
    ctx.moveTo(0, 5); ctx.lineTo(0, -14);
    ctx.stroke();

    // 弧腹炉盆身 + 铆钉铁箍 + 双耳环
    ctx.fillStyle = propSil ? DOMAIN_INK : '#3e3630';
    ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-18, -26);
    ctx.quadraticCurveTo(-17, -11, 0, -10);
    ctx.quadraticCurveTo(17, -11, 18, -26);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = propSil ? DOMAIN_INK : '#2a2420';
    ctx.fillRect(-20, -29, 40, 5); ctx.strokeRect(-20, -29, 40, 5);
    if (!propSil) {
      // 迎光铁沿与铆钉
      ctx.fillStyle = 'rgba(196, 174, 146, 0.22)';
      ctx.fillRect(-16, -24, 10, 8);
      ctx.strokeStyle = '#241e19'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(-19, -20, 3.2, 0, Math.PI * 2); ctx.arc(19, -20, 3.2, 0, Math.PI * 2); ctx.stroke();
    }

    if (!silhouetteOnly) {
      if (p.type === 'brazier_stand') {
        const fl = 0.88 + Math.sin(time * 8 + p.x) * 0.12;
        const sw = Math.sin(time * 6.4 + p.x * 0.3) * 2.5;
        if (!isInkDomain) {
          const glow = ctx.createRadialGradient(0, -34, 4, 0, -34, 42);
          glow.addColorStop(0, 'rgba(255, 152, 58, 0.42)');
          glow.addColorStop(1, 'rgba(255, 110, 32, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath(); ctx.arc(0, -34, 42, 0, Math.PI * 2); ctx.fill();
        }
        // 红炭底 + 跃动外焰与亮芯
        ctx.fillStyle = isInkDomain ? '#c82b20' : '#c4321c';
        ctx.beginPath(); ctx.ellipse(0, -28, 14, 4, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = isInkDomain ? '#c82b20' : '#ea6b24';
        ctx.beginPath();
        ctx.moveTo(-11, -28);
        ctx.quadraticCurveTo(-8 + sw * 0.5, -45 * fl, sw, -54 * fl);
        ctx.quadraticCurveTo(9 + sw * 0.4, -44 * fl, 11, -28);
        ctx.closePath();
        ctx.fill();
        if (!isInkDomain) {
          ctx.fillStyle = '#ffe082';
          ctx.beginPath();
          ctx.moveTo(-5, -28);
          ctx.quadraticCurveTo(sw * 0.4, -42 * fl, 5, -28);
          ctx.closePath();
          ctx.fill();
        }
      } else {
        const st = (time * 0.35 + p.x * 0.01) % 1;
        ctx.fillStyle = `rgba(238, 232, 218, ${(Math.sin(st * Math.PI) * 0.38).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(Math.sin(time * 1.8) * 6, -34 - st * 44, 5 + st * 9, 0, Math.PI * 2); ctx.fill();
      }
    }
  } else if (p.type === 'stone_lantern') {
    const isLushZone = (p.y || 0) > 11800;
    const lanSp = !propSil && sprites && sprites.getStoneLantern ? sprites.getStoneLantern(isLushZone ? 1 : 0) : null;
    if (lanSp && lanSp.canvas) {
      ctx.drawImage(lanSp.canvas, -lanSp.ax, -lanSp.ay);
      if (!silhouetteOnly && !isInkDomain) {
        const flick = 0.88 + Math.sin(time * 5.2 + (p.x || 0)) * 0.12;
        const halo = ctx.createRadialGradient(0, -49, 2, 0, -49, 34);
        halo.addColorStop(0, `rgba(255, 204, 108, ${(0.48 * flick).toFixed(3)})`);
        halo.addColorStop(0.55, `rgba(255, 168, 68, ${(0.18 * flick).toFixed(3)})`);
        halo.addColorStop(1, 'rgba(255, 152, 54, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath(); ctx.arc(0, -49, 34, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(252, 214, 126, ${(0.92 * flick).toFixed(3)})`;
        ctx.fillRect(-6.5, -53.5, 13, 9.5);
        ctx.strokeStyle = 'rgba(52, 38, 28, 0.72)'; ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.moveTo(0, -54); ctx.lineTo(0, -43.5); ctx.stroke();
      }
      return;
    }
    // 墨境/剪影回退
    ctx.fillStyle = 'rgba(20, 14, 10, 0.28)';
    ctx.beginPath(); ctx.ellipse(6, 4, 18, 6.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.4;

    // 阶梯石座
    ctx.fillStyle = propSil ? DOMAIN_INK : '#544a40';
    ctx.fillRect(-13, -5, 26, 7); ctx.strokeRect(-13, -5, 26, 7);
    ctx.fillStyle = propSil ? DOMAIN_INK : '#675c50';
    ctx.fillRect(-9, -11, 18, 6); ctx.strokeRect(-9, -11, 18, 6);

    // 束腰立柱
    ctx.fillStyle = propSil ? DOMAIN_INK : '#6a5e52';
    ctx.beginPath();
    ctx.moveTo(-7, -11); ctx.lineTo(-5, -34); ctx.lineTo(5, -34); ctx.lineTo(7, -11); ctx.closePath();
    ctx.fill(); ctx.stroke();
    if (!propSil) {
      ctx.fillStyle = '#473e36';
      ctx.beginPath(); ctx.moveTo(1, -34); ctx.lineTo(5, -34); ctx.lineTo(7, -11); ctx.lineTo(1, -11); ctx.closePath(); ctx.fill();
    }

    // 托盘与镂空灯室
    ctx.fillStyle = propSil ? DOMAIN_INK : '#584e43';
    ctx.fillRect(-13, -37, 26, 4); ctx.strokeRect(-13, -37, 26, 4);
    ctx.fillStyle = propSil ? DOMAIN_INK : '#332c26';
    ctx.fillRect(-10, -49, 20, 12); ctx.strokeRect(-10, -49, 20, 12);
    if (!silhouetteOnly && !isInkDomain) {
      const flick = 0.88 + Math.sin(time * 5.2 + p.x) * 0.12;
      const halo = ctx.createRadialGradient(0, -43, 2, 0, -43, 30);
      halo.addColorStop(0, `rgba(255, 198, 102, ${(0.44 * flick).toFixed(3)})`);
      halo.addColorStop(1, 'rgba(255, 160, 62, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(0, -43, 30, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f8ca6e';
      ctx.fillRect(-6.5, -47, 13, 8.5);
      // 细木窗棂
      ctx.strokeStyle = '#332b24'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(0, -48); ctx.lineTo(0, -38); ctx.stroke();
    }

    // 翘角石笠盖与宝珠顶
    ctx.fillStyle = propSil ? DOMAIN_INK : '#463e37';
    ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-20, -47);
    ctx.quadraticCurveTo(-9, -53, -4, -60);
    ctx.lineTo(4, -60);
    ctx.quadraticCurveTo(9, -53, 20, -47);
    ctx.quadraticCurveTo(0, -45, -20, -47);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -62.5, 3.0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (p.type === 'pine_tree') {
    const sc = p.scale || 1;
    const isSnowZone = (p.y || 0) < 6800;
    const pineSp = !propSil && sprites
      ? (isSnowZone && sprites.getSnowPine ? sprites.getSnowPine(variantHash % 2) : sprites.getPine?.(variantHash % 3))
      : null;
    if (pineSp && pineSp.canvas) {
      const windTilt = Math.sin(time * 1.5 + seed) * 0.016 * Math.max(0.6, Math.min(2.0, windGust || 1.0));
      const drawSc = sc * 0.86;
      ctx.save();
      ctx.transform(flipSign * drawSc, 0, windTilt, drawSc, 0, 0);
      ctx.drawImage(pineSp.canvas, -pineSp.ax, -pineSp.ay);
      ctx.restore();
      return;
    }
    // 墨境/剪影回退
    ctx.scale(sc, sc);
    ctx.fillStyle = 'rgba(18, 14, 10, 0.28)';
    ctx.beginPath(); ctx.ellipse(14, 5, 48, 14, 0, 0, Math.PI * 2); ctx.fill();

    // 暴露苍劲松根
    ctx.strokeStyle = INK_LINE; ctx.lineCap = 'round'; ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-2, 1); ctx.quadraticCurveTo(-12, 4, -20, 6);
    ctx.moveTo(2, 1); ctx.quadraticCurveTo(11, 3, 18, 5);
    ctx.stroke();

    // 变宽虬曲主干（底部粗、顶部收细，焦墨描边 + 暖褐鳞皮）
    ctx.fillStyle = propSil ? DOMAIN_INK : '#3b2c20';
    ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-8, 3);
    ctx.quadraticCurveTo(-15, -38, -2, -96);
    ctx.lineTo(5, -96);
    ctx.quadraticCurveTo(-3, -38, 7, 3);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    if (!propSil) {
      // 松皮受光飞白纹理
      ctx.strokeStyle = 'rgba(166, 134, 98, 0.34)'; ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-5, -10); ctx.quadraticCurveTo(-9, -32, -6, -54);
      ctx.moveTo(-2, -62); ctx.lineTo(0, -82);
      ctx.stroke();
    }

    // 苍劲横斜分枝（带折角骨力）
    ctx.strokeStyle = INK_LINE; ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.moveTo(-4, -46); ctx.lineTo(-22, -54); ctx.lineTo(-39, -64);
    ctx.moveTo(1, -64); ctx.lineTo(22, -70); ctx.lineTo(40, -80);
    ctx.moveTo(0, -82); ctx.lineTo(-16, -96);
    ctx.stroke();
    if (!propSil) {
      ctx.strokeStyle = '#4a3727'; ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-4, -46); ctx.lineTo(-22, -54); ctx.lineTo(-39, -64);
      ctx.moveTo(1, -64); ctx.lineTo(22, -70); ctx.lineTo(40, -80);
      ctx.stroke();
    }

    // 四层交错手绘攒针松云
    const sway = Math.sin(time * 1.5 + p.x * 0.01) * 2.8;
    drawPineNeedleCluster(ctx, -34 + sway, -69, 32, 13, seed + 1, propSil);
    drawPineNeedleCluster(ctx, 34 + sway * 1.1, -83, 34, 14, seed + 23, propSil);
    drawPineNeedleCluster(ctx, -12 + sway * 0.9, -95, 28, 12, seed + 47, propSil);
    drawPineNeedleCluster(ctx, 8 + sway * 1.2, -105, 38, 15, seed + 71, propSil);
  } else if (p.type === 'desert_shrub') {
    const sc = p.scale || 1;
    const shSp = !propSil && sprites && sprites.getShrub ? sprites.getShrub(variantHash % 2) : null;
    if (shSp && shSp.canvas) {
      const windSkew = Math.sin(time * 2.1 + seed) * 0.024 * Math.max(0.6, Math.min(2.0, windGust || 1.0));
      const drawSc = sc * 0.84;
      ctx.save();
      ctx.transform(flipSign * drawSc, 0, windSkew, drawSc, 0, 0);
      ctx.drawImage(shSp.canvas, -shSp.ax, -shSp.ay);
      ctx.restore();
      return;
    }
    ctx.fillStyle = propSil ? DOMAIN_INK : 'rgba(94, 114, 68, 0.72)';
    ctx.beginPath(); ctx.ellipse(0, -14 * sc, 24 * sc, 13 * sc, 0, 0, Math.PI * 2); ctx.fill();
  } else if (p.type === 'grass_tuft') {
    const windPow = Math.max(0.7, Math.min(2.2, 0.75 + (windGust || 1.0) * 0.5));
    const sway = Math.sin(time * 2.5 - p.x * 0.0046 + p.y * 0.0018) * 5.8 * windPow - 1.8 * windPow;
    let part = 0;
    if (Number.isFinite(heroX) && Number.isFinite(heroY)) {
      const hd = Math.hypot(p.x - heroX, (p.y - heroY) * 1.4);
      if (hd < 44 && hd > 0.1) part = Math.sign((p.x - heroX) || 1) * (1 - hd / 44) * 13;
    }
    if (!propSil && paintWindGrass(ctx, sway + part, flipSign, variantHash)) return;
    ctx.strokeStyle = propSil ? DOMAIN_INK : '#6f603a';
    ctx.lineWidth = 1.65; ctx.lineCap = 'round';
    for (let g = -2; g <= 2; g++) {
      const h = 13 + ((g + 3) % 3) * 6;
      const tip = g * 8 + sway + part;
      ctx.beginPath();
      ctx.moveTo(g * 4, 0);
      ctx.quadraticCurveTo(g * 5 + (sway + part) * 0.45, -h * 0.6, tip, -h);
      ctx.stroke();
    }
  } else if (p.type === 'altar_ring') {
    if (!propSil && (p.y || 0) < 6800 && sprites && sprites.getSwordTombAltar) {
      const tombSp = sprites.getSwordTombAltar();
      if (tombSp && tombSp.canvas) {
        ctx.drawImage(tombSp.canvas, -tombSp.ax, -tombSp.ay);
        return;
      }
    }
    ctx.strokeStyle = propSil ? 'rgba(17, 15, 13, 0.52)' : 'rgba(92, 74, 54, 0.48)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(0, 0, 145, 74, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = propSil ? 'rgba(17, 15, 13, 0.34)' : 'rgba(186, 146, 86, 0.36)';
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.ellipse(0, 0, 118, 60, 0, 0, Math.PI * 2); ctx.stroke();
  } else if (p.type === 'citadel_palace') {
    const palSp = !propSil && sprites && sprites.getCitadelPalace ? sprites.getCitadelPalace() : null;
    if (palSp && palSp.canvas) {
      const sc = p.scale || 1;
      ctx.save();
      ctx.scale(sc, sc);
      ctx.drawImage(palSp.canvas, -palSp.ax, -palSp.ay);
      ctx.restore();
      return;
    }
    ctx.fillStyle = DOMAIN_INK;
    ctx.fillRect(-180, -160, 360, 160);
  } else if (p.type === 'citadel_dais') {
    const daisSp = !propSil && sprites && sprites.getCitadelDais ? sprites.getCitadelDais() : null;
    if (daisSp && daisSp.canvas) {
      const sc = p.scale || 1;
      ctx.save();
      ctx.scale(sc, sc);
      ctx.drawImage(daisSp.canvas, -daisSp.ax, -daisSp.ay);
      ctx.restore();
      return;
    }
  } else if (p.type === 'pillar') {
    const isCitadelPillar = (p.x || 0) > 25000;
    const isSnowPillar = (p.y || 0) < 6800;
    const isLushPillar = (p.y || 0) > 11800;
    const pilSp = !propSil && sprites
      ? (isCitadelPillar && sprites.getObsidianPillar
          ? sprites.getObsidianPillar()
          : (isSnowPillar && sprites.getSnowPillar
              ? sprites.getSnowPillar()
              : sprites.getStonePillar?.(isLushPillar ? 1 : 0)))
      : null;
    if (pilSp && pilSp.canvas) {
      ctx.save();
      ctx.scale(flipSign, 1);
      ctx.drawImage(pilSp.canvas, -pilSp.ax, -pilSp.ay);
      ctx.restore();
      return;
    }
    // 墨境/剪影回退
    ctx.fillStyle = 'rgba(20, 16, 12, 0.30)';
    ctx.beginPath(); ctx.ellipse(9, 4, 26, 9.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.5;

    ctx.fillStyle = propSil ? DOMAIN_INK : '#736354';
    ctx.fillRect(-18, -6, 36, 9); ctx.strokeRect(-18, -6, 36, 9);
    ctx.fillStyle = propSil ? DOMAIN_INK : '#695b4d';
    ctx.fillRect(-14, -78, 28, 74); ctx.strokeRect(-14, -78, 28, 74);
    if (!propSil) {
      ctx.fillStyle = '#423830'; ctx.fillRect(2, -78, 12, 74);
      ctx.fillStyle = 'rgba(232, 208, 174, 0.22)'; ctx.fillRect(-13, -76, 6, 70);
      ctx.strokeStyle = 'rgba(26, 19, 14, 0.46)'; ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-14, -52); ctx.lineTo(14, -52);
      ctx.moveTo(-14, -26); ctx.lineTo(14, -26);
      ctx.moveTo(-6, -68); ctx.lineTo(-4, -42); ctx.lineTo(-8, -32);
      ctx.stroke();
    }
    ctx.fillStyle = propSil ? DOMAIN_INK : '#7a6b5b';
    ctx.fillRect(-20, -86, 40, 9); ctx.strokeRect(-20, -86, 40, 9);
  } else if (p.type === 'rock') {
    const sc = p.scale || 1;
    const isSnowRock = (p.y || 0) < 6800;
    const isLushRock = (p.y || 0) > 11800;
    const danxiaPool = [0, 2, 3];
    const rockVar = isLushRock ? (variantHash % 3 === 0 ? 0 : 1) : danxiaPool[variantHash % danxiaPool.length];
    const rockSp = !propSil && sprites
      ? (isSnowRock && sprites.getSnowRock ? sprites.getSnowRock(variantHash % 2) : sprites.getRock?.(rockVar))
      : null;
    if (rockSp && rockSp.canvas) {
      const drawSc = sc * 0.82;
      ctx.save();
      ctx.scale(flipSign * drawSc, drawSc);
      ctx.drawImage(rockSp.canvas, -rockSp.ax, -rockSp.ay);
      ctx.restore();
      return;
    }
    // 墨境/剪影回退（柔墨接地投影 + 断续斧劈轮廓，去除粗黑闭口卡通描边）
    ctx.scale(sc, sc);
    if (!silhouetteOnly) {
      drawInkContactShadow(ctx, 40, 13, {
        shiftX: 11, shiftY: 4.5, rgb: '24, 18, 13', alpha: 0.23,
        screeRgb: propSil ? null : 'rgba(104, 78, 58, 0.58)',
        tuftRgb: propSil ? null : 'rgba(84, 76, 46, 0.44)',
        seed,
      });
    }
    ctx.fillStyle = propSil ? DOMAIN_INK : '#8c694d';
    ctx.beginPath();
    ctx.moveTo(-36, 3); ctx.lineTo(-26, -22); ctx.lineTo(-8, -34); ctx.lineTo(12, -37); ctx.lineTo(34, -13); ctx.lineTo(30, 4);
    ctx.closePath();
    ctx.fill();
    if (!propSil) {
      ctx.fillStyle = '#563e2e';
      ctx.beginPath();
      ctx.moveTo(6, -35); ctx.lineTo(12, -37); ctx.lineTo(34, -13); ctx.lineTo(30, 4); ctx.lineTo(-1, 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#b48b65';
      ctx.beginPath();
      ctx.moveTo(-26, -22); ctx.lineTo(-8, -34); ctx.lineTo(10, -35); ctx.lineTo(4, -20); ctx.lineTo(-14, -13);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(38, 24, 16, 0.42)'; ctx.lineWidth = 1.1; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-22, -10); ctx.lineTo(18, -14);
      ctx.moveTo(-4, -32); ctx.lineTo(0, -14); ctx.lineTo(6, 2);
      ctx.moveTo(-34, 2); ctx.lineTo(-26, -22); ctx.lineTo(-8, -34); ctx.lineTo(12, -37);
      ctx.stroke();
    }
  } else if (p.type === 'dead_tree') {
    const sc = p.scale || 1;
    const deadSp = !propSil && sprites && sprites.getDeadTree ? sprites.getDeadTree(variantHash % 3) : null;
    if (deadSp && deadSp.canvas) {
      const drawSc = sc * 0.88;
      ctx.save();
      ctx.scale(flipSign * drawSc, drawSc);
      ctx.drawImage(deadSp.canvas, -deadSp.ax, -deadSp.ay);
      ctx.restore();
      return;
    }
    ctx.scale(sc, sc);
    ctx.fillStyle = 'rgba(20, 16, 12, 0.26)';
    ctx.beginPath(); ctx.ellipse(10, 3, 32, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = propSil ? DOMAIN_INK : '#34261c';
    ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-6, 3); ctx.quadraticCurveTo(-11, -36, -1, -74); ctx.lineTo(4, -74); ctx.quadraticCurveTo(-2, -36, 6, 3); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = INK_LINE; ctx.lineCap = 'round'; ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(-2, -42); ctx.lineTo(-30, -68);
    ctx.moveTo(1, -54); ctx.lineTo(32, -76);
    ctx.moveTo(2, -68); ctx.lineTo(-16, -96);
    ctx.stroke();
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-20, -58); ctx.lineTo(-39, -56);
    ctx.moveTo(20, -68); ctx.lineTo(39, -88);
    ctx.moveTo(-9, -82); ctx.lineTo(6, -98);
    ctx.stroke();
  } else if (p.type === 'oil_jar' || p.type === 'wine_jar') {
    const isOil = p.type === 'oil_jar';
    const jarSp = !propSil && sprites && sprites.getPotteryJar ? sprites.getPotteryJar(isOil ? 1 : 0) : null;
    if (jarSp && jarSp.canvas) {
      ctx.drawImage(jarSp.canvas, -jarSp.ax, -jarSp.ay);
      return;
    }
    ctx.fillStyle = 'rgba(18, 14, 10, 0.28)';
    ctx.beginPath(); ctx.ellipse(3, 3, 14, 5.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = propSil ? DOMAIN_INK : (isOil ? '#3a231c' : '#7b4c2f');
    ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(0, -12, 12.5, 14, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (!propSil) {
      ctx.fillStyle = 'rgba(235, 206, 170, 0.22)';
      ctx.beginPath(); ctx.ellipse(-4.5, -16, 3.2, 6.0, -0.25, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#bfa272'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(-11, -12); ctx.quadraticCurveTo(0, -9, 11, -12); ctx.stroke();
    }
    ctx.fillStyle = propSil ? (isOil && isInkDomain ? '#c82b20' : DOMAIN_INK) : (isOil ? '#bc3024' : '#d8a64c');
    ctx.fillRect(-6.5, -27, 13, 6); ctx.strokeRect(-6.5, -27, 13, 6);
  } else if (p.type === 'wood_barricade') {
    const barSp = !propSil && sprites && sprites.getWoodBarricade ? sprites.getWoodBarricade() : null;
    if (barSp && barSp.canvas) {
      ctx.save();
      ctx.scale(flipSign, 1);
      ctx.drawImage(barSp.canvas, -barSp.ax, -barSp.ay);
      ctx.restore();
      return;
    }
    ctx.fillStyle = 'rgba(20, 14, 10, 0.30)';
    ctx.beginPath(); ctx.ellipse(8, 5, 44, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK_LINE; ctx.lineWidth = 6.6; ctx.lineCap = 'round';
    for (const bx of [-26, 0, 26]) {
      ctx.beginPath();
      ctx.moveTo(bx - 12, 4); ctx.lineTo(bx + 12, -33);
      ctx.moveTo(bx + 12, 4); ctx.lineTo(bx - 12, -29);
      ctx.stroke();
    }
    if (!propSil) {
      ctx.strokeStyle = '#4c3522'; ctx.lineWidth = 3.8;
      for (const bx of [-26, 0, 26]) {
        ctx.beginPath();
        ctx.moveTo(bx - 12, 4); ctx.lineTo(bx + 12, -33);
        ctx.moveTo(bx + 12, 4); ctx.lineTo(bx - 12, -29);
        ctx.stroke();
      }
    }
    ctx.strokeStyle = INK_LINE; ctx.lineWidth = 8.4;
    ctx.beginPath(); ctx.moveTo(-36, -13); ctx.lineTo(36, -13); ctx.stroke();
    if (!propSil) {
      ctx.strokeStyle = '#62462e'; ctx.lineWidth = 5.4;
      ctx.beginPath(); ctx.moveTo(-36, -13); ctx.lineTo(36, -13); ctx.stroke();
      ctx.strokeStyle = '#c4a87a'; ctx.lineWidth = 2.0;
      for (const bx of [-26, 0, 26]) {
        ctx.beginPath(); ctx.moveTo(bx - 4, -18); ctx.lineTo(bx + 4, -8); ctx.stroke();
      }
    }
  } else if (p.type === 'frost_ice_wall') {
    const pulse = 0.72 + 0.28 * Math.sin(time * 3.2 + (p.x || 0) * 0.05);
    ctx.fillStyle = 'rgba(18, 32, 42, 0.34)';
    ctx.beginPath(); ctx.ellipse(4, 6, 52, 15, 0, 0, Math.PI * 2); ctx.fill();
    const shards = [
      [[-42, 4], [-34, -46], [-12, -32], [-4, 6]],
      [[-18, 6], [-8, -66], [14, -54], [22, 6]],
      [[10, 5], [24, -48], [44, -22], [38, 4]],
    ];
    for (let s = 0; s < shards.length; s++) {
      const pts = shards[s];
      const ig = ctx.createLinearGradient(0, -68, 0, 8);
      if (propSil) {
        ig.addColorStop(0, DOMAIN_INK); ig.addColorStop(1, DOMAIN_INK);
      } else if (isInkDomain) {
        ig.addColorStop(0, s === 1 ? '#edf2f4' : '#d6dfe4');
        ig.addColorStop(0.55, s === 1 ? '#96a6b0' : '#7c8c96');
        ig.addColorStop(1, '#323e46');
      } else {
        ig.addColorStop(0, s === 1 ? '#e4f8ff' : '#c6ecfa');
        ig.addColorStop(0.55, s === 1 ? '#7ec4dc' : '#5e9eb8');
        ig.addColorStop(1, '#264454');
      }
      ctx.fillStyle = ig;
      ctx.strokeStyle = propSil ? '#f5f1e6' : '#1b2c36';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    if (!propSil) {
      ctx.strokeStyle = `rgba(232, 252, 255, ${(0.58 + 0.32 * pulse).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-26, -12); ctx.lineTo(-4, -38); ctx.lineTo(14, -24); ctx.lineTo(30, -34);
      ctx.moveTo(-4, -38); ctx.lineTo(4, -6);
      ctx.stroke();
      const gl = ctx.createRadialGradient(2, -32, 4, 2, -32, 48);
      gl.addColorStop(0, `rgba(196, 246, 255, ${(0.28 * pulse).toFixed(3)})`);
      gl.addColorStop(1, 'rgba(136, 212, 238, 0)');
      ctx.fillStyle = gl;
      ctx.beginPath(); ctx.arc(2, -32, 48, 0, Math.PI * 2); ctx.fill();
    }
  } else if (p.type === 'sword_tomb_scars') {
    // 绝壁剑冢百年雪面剑痕：两头针尖收锋的极淡干笔飞白雪沟（彻底告别直尺画出的死板灰线！）
    ctx.save();
    const marks = [
      [-155, -34, 138, 30, 3.6, 0.22],
      [-105,  58, 122, -48, 3.0, 0.19],
      [-180,  16, -24, -10, 2.2, 0.16],
      [24,    22, 165, -14, 2.4, 0.17],
      [-48,  -64,  44,  62, 1.9, 0.15],
    ];
    for (let i = 0; i < marks.length; i++) {
      const [x1, y1, x2, y2, w, al] = marks[i];
      const dx = x2 - x1, dy = y2 - y1;
      const d = Math.hypot(dx, dy) || 1;
      const nx = -dy / d, ny = dx / d;
      const mx = (x1 + x2) * 0.5 + nx * (i % 2 === 0 ? 10 : -11);
      const my = (y1 + y2) * 0.5 + ny * (i % 2 === 0 ? 10 : -11);
      // 柔和的柳叶形两头尖细淡青墨痕
      ctx.fillStyle = isInkDomain
        ? `rgba(42, 48, 54, ${(al * 1.15).toFixed(3)})`
        : `rgba(82, 102, 118, ${al.toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(mx + nx * w, my + ny * w, x2, y2);
      ctx.quadraticCurveTo(mx - nx * w * 0.7, my - ny * w * 0.7, x1, y1);
      ctx.closePath();
      ctx.fill();
      if (!silhouetteOnly) {
        // 顺侧积雪高光细边
        ctx.strokeStyle = `rgba(246, 250, 252, ${(al * 1.4).toFixed(3)})`;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(x1 + nx * 2, y1 + ny * 2);
        ctx.quadraticCurveTo(mx + nx * (w + 1.5), my + ny * (w + 1.5), x2 + nx * 2, y2 + ny * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  } else if (p.type === 'sword_tomb_cluster') {
    // 万剑残冢雪丘残剑丛：5-6 柄深浅参差的断剑斜插雪堆，系素白与一点朱砂残穗迎风猎猎！
    const sc = p.scale || 1.0;
    const seed = ((p.x || 0) * 0.07 + (p.y || 0) * 0.11);
    const sw = Math.sin(time * 3.4 + seed) * 6.0 * Math.max(0.75, windGust * 0.6);
    const cluster = !propSil && sprites?.getSwordCluster?.();
    if (cluster?.painted) {
      ctx.save();
      ctx.scale(sc * (variantHash % 2 ? -1 : 1), sc);
      ctx.drawImage(cluster.canvas, -cluster.ax, -cluster.ay);
      ctx.strokeStyle = 'rgba(163,38,28,.88)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-1, -50);
      ctx.quadraticCurveTo(-9, -46 + sw * .2, -16 - sw, -42 + sw * .5);
      ctx.stroke();
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.scale(sc, sc);
    // 不规则雪丘与淡墨落地影
    ctx.fillStyle = isInkDomain ? 'rgba(17, 15, 13, 0.24)' : 'rgba(24, 34, 42, 0.22)';
    ctx.beginPath(); ctx.ellipse(2, 6, 42, 13, 0.06, 0, Math.PI * 2); ctx.fill();
    if (!propSil) {
      ctx.fillStyle = 'rgba(226, 234, 240, 0.90)';
      ctx.beginPath();
      ctx.moveTo(-38, 4); ctx.quadraticCurveTo(-14, -12, 8, -9); ctx.quadraticCurveTo(28, -6, 38, 4);
      ctx.quadraticCurveTo(0, 12, -38, 4); ctx.closePath(); ctx.fill();
    }
    const blades = [
      { ox: -24, oy: 2,  h: 36, rot: -0.34, broken: true,  ribbon: false },
      { ox: -11, oy: -2, h: 54, rot: -0.14, broken: false, ribbon: true  },
      { ox: 4,   oy: 1,  h: 48, rot: 0.10,  broken: true,  ribbon: false },
      { ox: 18,  oy: 3,  h: 40, rot: 0.28,  broken: true,  ribbon: true  },
      { ox: -2,  oy: 5,  h: 30, rot: -0.22, broken: true,  ribbon: false },
    ];
    for (let k = 0; k < blades.length; k++) {
      const bl = blades[k];
      ctx.save();
      ctx.translate(bl.ox, bl.oy);
      ctx.rotate(bl.rot);
      ctx.fillStyle = propSil ? DOMAIN_INK : (k % 2 === 0 ? '#404c56' : '#6e7c86');
      ctx.strokeStyle = DOMAIN_INK;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(-2.6, 2);
      ctx.lineTo(-2.2, -bl.h * 0.62);
      ctx.lineTo(2.2, -bl.h * 0.62);
      ctx.lineTo(2.6, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // 剑格与墨柄
      ctx.fillStyle = propSil ? DOMAIN_INK : '#342c24';
      ctx.fillRect(-7.5, -bl.h * 0.62 - 2.2, 15, 3.0);
      ctx.fillStyle = DOMAIN_INK;
      ctx.fillRect(-2.0, -bl.h, 4.0, bl.h * 0.38);
      if (bl.ribbon && !silhouetteOnly) {
        const isCrimson = (k === 1 && Math.floor(seed) % 2 === 0);
        ctx.strokeStyle = isCrimson
          ? 'rgba(196, 40, 32, 0.88)'
          : (isInkDomain ? 'rgba(28, 24, 22, 0.72)' : 'rgba(220, 232, 238, 0.82)');
        ctx.lineWidth = isCrimson ? 1.8 : 1.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, -bl.h);
        ctx.quadraticCurveTo(-11 - sw * 0.6, -bl.h + 4 + sw * 0.2, -24 - sw * 1.1, -bl.h + 10 + sw * 0.4);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  } else if (p.type === 'planted_broken_sword') {
    const sw = Math.sin(time * 3.8) * 6.5 * Math.max(0.7, windGust * 0.6);
    ctx.fillStyle = propSil ? DOMAIN_INK : 'rgba(222, 234, 240, 0.88)';
    ctx.beginPath(); ctx.ellipse(0, 3, 24, 9.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(24, 34, 42, 0.30)';
    ctx.beginPath(); ctx.ellipse(4, 5, 16, 5.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.rotate(-0.18);
    ctx.fillStyle = propSil ? DOMAIN_INK : '#d8e6ee';
    ctx.strokeStyle = INK_LINE;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-3.2, 2); ctx.lineTo(-2.6, -24); ctx.lineTo(2.6, -24); ctx.lineTo(3.2, 2);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = propSil ? DOMAIN_INK : '#c8b48a';
    ctx.fillRect(-9.5, -26, 19, 3.6);
    ctx.fillStyle = INK_LINE;
    ctx.fillRect(-2.4, -42, 4.8, 16);
    if (!propSil) {
      ctx.strokeStyle = '#92d8ee';
      ctx.lineWidth = 2.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -42);
      ctx.quadraticCurveTo(-12 - sw * 0.5, -38 + sw * 0.25, -24 - sw, -32 + sw * 0.45);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(242, 252, 255, 0.85)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(0, -42);
      ctx.quadraticCurveTo(-10 - sw * 0.4, -41 + sw * 0.2, -19 - sw * 0.85, -36 + sw * 0.35);
      ctx.stroke();
    }
    ctx.restore();
  } else if (p.type === 'kapok_crimson') {
    // Phase E1-R4.1c 优先渲染离线精绘「岭南写意朱红老木棉」（解索皴苍灰树皮 + S弯折枝 + 220笔没骨朱砂点花！）
    const sc = p.scale || 1.0;
    const kapSp = !propSil && sprites ? sprites.getRainforestKapok?.(variantHash % 3) : null;
    if (kapSp && kapSp.canvas) {
      const windTilt = Math.sin(time * 1.4 + seed) * 0.015 * Math.max(0.6, Math.min(2.0, windGust || 1.0));
      const heroBehind = Boolean(Number.isFinite(heroX) && Number.isFinite(heroY) && heroY < p.y + 8 && heroY > p.y - 195 * sc && Math.abs(heroX - p.x) < 96 * sc);
      ctx.save();
      if (heroBehind) ctx.globalAlpha = 0.56;
      const drawSc = sc * 0.86;
      ctx.transform(flipSign * drawSc, 0, windTilt, drawSc, 0, 0);
      ctx.drawImage(kapSp.canvas, -kapSp.ax, -kapSp.ay);
      ctx.restore();
      return;
    }
    const sway = Math.sin(time * 1.35 + seed) * 3.2 * Math.max(0.7, windGust * 0.55);
    const lean = (hashProp(seed * 19.7) - 0.5) * 20;
    ctx.save();
    ctx.scale(flipSign * sc, sc);

    // 1) 轻盈淡墨树影 + 散落枝下朱砂点瓣
    if (!silhouetteOnly) {
      const shG = ctx.createRadialGradient(lean * 0.35 + 4, 6, 8, lean * 0.35 + 4, 6, 72);
      shG.addColorStop(0, 'rgba(18, 28, 22, 0.24)');
      shG.addColorStop(0.65, 'rgba(20, 32, 24, 0.10)');
      shG.addColorStop(1, 'rgba(20, 32, 24, 0)');
      ctx.fillStyle = shG;
      ctx.beginPath(); ctx.ellipse(lean * 0.35 + 4, 6, 72, 21, 0, 0, Math.PI * 2); ctx.fill();
      for (let f = 0; f < 9; f++) {
        const fx = (hashProp(seed + f * 11.3) - 0.5) * 108;
        const fy = 2 + (hashProp(seed + f * 7.1) - 0.5) * 26;
        ctx.fillStyle = f % 2 === 0 ? 'rgba(208, 52, 42, 0.62)' : 'rgba(232, 92, 58, 0.50)';
        ctx.beginPath(); ctx.ellipse(fx, fy, 3.2, 1.5, f * 1.1, 0, Math.PI * 2); ctx.fill();
      }
    }

    // 2) 苍劲屈曲灰褐老木棉主干（非对称 S 势 + 干笔飞白皴纹）
    const kg = ctx.createLinearGradient(-26, -135, 26, 10);
    if (propSil) { kg.addColorStop(0, DOMAIN_INK); kg.addColorStop(1, DOMAIN_INK); }
    else { kg.addColorStop(0, '#72695e'); kg.addColorStop(0.48, '#4b443c'); kg.addColorStop(1, '#29241f'); }
    ctx.fillStyle = kg;
    ctx.beginPath();
    ctx.moveTo(-24, 9);
    ctx.quadraticCurveTo(-11, -14, -9 + lean * 0.18, -58);
    ctx.quadraticCurveTo(-7 + lean * 0.35, -94, -14 + lean * 0.5, -124);
    ctx.lineTo(-2 + lean * 0.55, -130);
    ctx.quadraticCurveTo(6 + lean * 0.38, -92, 9 + lean * 0.16, -54);
    ctx.quadraticCurveTo(13, -12, 23, 8);
    ctx.quadraticCurveTo(6, 2, -2, 10);
    ctx.quadraticCurveTo(-12, 3, -24, 9);
    ctx.closePath();
    ctx.fill();
    if (!propSil) {
      ctx.strokeStyle = 'rgba(26, 22, 18, 0.72)';
      ctx.lineWidth = 1.25;
      ctx.stroke();
      // 干笔皴擦树纹
      ctx.strokeStyle = 'rgba(28, 24, 20, 0.42)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(-4, -8); ctx.quadraticCurveTo(-2 + lean * 0.2, -52, -7 + lean * 0.45, -104);
      ctx.moveTo(5, -4);  ctx.quadraticCurveTo(4 + lean * 0.15, -44, 1 + lean * 0.35, -88);
      ctx.stroke();
    }

    // 3) 铁画银钩般舒展的露骨虬枝（不对称高低错落，留出大块呼吸留白！）
    const heroBehind = Boolean(!propSil && Number.isFinite(heroX) && Number.isFinite(heroY) && heroY < p.y + 8 && heroY > p.y - 205 * sc && Math.abs(heroX - p.x) < 104 * sc);
    ctx.save();
    if (heroBehind) ctx.globalAlpha = 0.42;
    const swC = sway * 0.55;
    const limbs = [
      // [x0, y0, cx, cy, x1, y1, w0]
      [-7 + lean * 0.40, -106, -34 + lean * 0.5, -118, -68 + lean * 0.6 + swC, -114, 7.2],
      [-5 + lean * 0.48, -118, -26 + lean * 0.55, -142, -52 + lean * 0.65 + swC, -148, 5.4],
      [ 1 + lean * 0.52, -124,  -6 + lean * 0.60, -156,  14 + lean * 0.72 + swC, -168, 5.6],
      [ 4 + lean * 0.44, -110,  32 + lean * 0.56, -124,  70 + lean * 0.70 + swC, -132, 6.8],
      [ 3 + lean * 0.36,  -94,  28 + lean * 0.45,  -98,  54 + lean * 0.55 + swC, -106, 4.6],
    ];
    ctx.lineCap = 'round';
    for (let i = 0; i < limbs.length; i++) {
      const [x0, y0, cx1, cy1, x1, y1, w0] = limbs[i];
      ctx.strokeStyle = propSil ? DOMAIN_INK : '#362f29';
      ctx.lineWidth = w0;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx1, cy1, x1, y1); ctx.stroke();
      // 细梢分杈
      const mx = (x0 + 2 * cx1 + x1) * 0.25;
      const my = (y0 + 2 * cy1 + y1) * 0.25;
      ctx.lineWidth = w0 * 0.48;
      ctx.beginPath(); ctx.moveTo(mx, my); ctx.quadraticCurveTo(mx + (i % 2 === 0 ? -12 : 12), my - 14, mx + (i % 2 === 0 ? -24 : 22) + swC * 0.5, my - 20); ctx.stroke();
    }

    // 4) 极轻盈的淡墨石绿底叶晕染（仅作衬托，绝不糊满整冠！）
    if (!propSil) {
      const leafWashes = [
        [-58, -114, 24, 10], [-42, -146, 22, 9], [10, -162, 26, 11],
        [58, -132, 24, 10],  [46, -106, 18, 8],  [-14, -132, 22, 9],
      ];
      for (let i = 0; i < leafWashes.length; i++) {
        const [lx, ly, rx, ry] = leafWashes[i];
        const px = lx + lean * 0.65 + swC;
        const lg = ctx.createRadialGradient(px, ly, 2, px, ly, rx);
        lg.addColorStop(0, 'rgba(38, 92, 64, 0.56)');
        lg.addColorStop(0.65, 'rgba(54, 116, 78, 0.30)');
        lg.addColorStop(1, 'rgba(54, 116, 78, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.ellipse(px, ly, rx, ry, (i - 2) * 0.15, 0, Math.PI * 2); ctx.fill();
      }
    }

    // 5) 没骨朱砂点花簇：沿枝梢疏密错落点染 22 朵写意木棉花（透出背后枯枝与留白，轻盈如国画！）
    const flowerNodes = [
      [-68, -116, 1.15], [-56, -122, 0.92], [-46, -110, 0.85], [-60, -106, 0.78],
      [-52, -150, 1.12], [-38, -146, 0.96], [-44, -158, 0.82], [-26, -138, 0.88],
      [ 14, -170, 1.18], [  0, -164, 0.95], [ 24, -160, 0.90], [ -6, -154, 0.82],
      [ 68, -134, 1.15], [ 54, -130, 0.96], [ 42, -122, 0.88], [ 62, -122, 0.84],
      [ 54, -108, 0.96], [ 42, -102, 0.82], [ 26, -144, 0.90], [-14, -130, 0.86],
      [ 16, -126, 0.78], [-32, -124, 0.80],
    ];
    for (let i = 0; i < flowerNodes.length; i++) {
      const [fx0, fy0, fsc] = flowerNodes[i];
      const fx = fx0 + lean * 0.65 + swC;
      const fy = fy0 + Math.sin(time * 1.8 + seed + i) * 1.2;
      if (propSil) {
        ctx.fillStyle = DOMAIN_INK;
        ctx.beginPath(); ctx.arc(fx, fy, 6.2 * fsc, 0, Math.PI * 2); ctx.fill();
        continue;
      }
      // 淡朱砂水晕底
      const fg = ctx.createRadialGradient(fx, fy, 1, fx, fy, 11 * fsc);
      fg.addColorStop(0, i % 3 === 0 ? 'rgba(226, 62, 46, 0.82)' : 'rgba(204, 44, 38, 0.76)');
      fg.addColorStop(0.65, 'rgba(238, 92, 62, 0.34)');
      fg.addColorStop(1, 'rgba(238, 92, 62, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.arc(fx, fy, 11 * fsc, 0, Math.PI * 2); ctx.fill();

      // 5 笔没骨散瓣（错落微卷，零圆饼感）
      ctx.fillStyle = i % 3 === 0 ? '#e64c38' : (i % 3 === 1 ? '#c8342a' : '#f26a4a');
      for (let pt = 0; pt < 5; pt++) {
        const pa = (pt / 5) * Math.PI * 2 + i * 0.7;
        ctx.beginPath();
        ctx.ellipse(fx + Math.cos(pa) * 3.8 * fsc, fy + Math.sin(pa) * 2.8 * fsc, 3.6 * fsc, 2.0 * fsc, pa, 0, Math.PI * 2);
        ctx.fill();
      }
      // 暖金花蕊一点提亮
      ctx.fillStyle = 'rgba(255, 224, 146, 0.88)';
      ctx.beginPath(); ctx.arc(fx, fy, 1.5 * fsc, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  } else if (p.type === 'water_cypress') {
    // Phase E1-R4.2 优先渲染离线精绘「宋元写意落羽水杉」（解索皴红褐干 + 呼吸膝根 + 260笔羽叶松针）+ 轻量实时微涟漪！
    const sc = p.scale || 1.0;
    const cypSp = !propSil && sprites ? sprites.getRainforestWaterCypress?.(variantHash % 3) : null;
    if (cypSp && cypSp.canvas) {
      const windTilt = Math.sin(time * 1.55 + seed) * 0.015 * Math.max(0.6, Math.min(2.0, windGust || 1.0));
      const heroBehind = Boolean(Number.isFinite(heroX) && Number.isFinite(heroY) && heroY < p.y + 8 && heroY > p.y - 210 * sc && Math.abs(heroX - p.x) < 76 * sc);
      ctx.save();
      // 仅当水杉真正立于水中 (waterSD <= 2) 或图鉴独立预览时绘制白色水面涟漪，彻底消除干草地水波穿帮！
      const showWaterRipple = p.inWaterRipple !== undefined ? Boolean(p.inWaterRipple) : true;
      if (!silhouetteOnly && showWaterRipple) {
        const rRip = (28 + Math.sin(time * 1.5 + seed) * 3.2) * sc;
        ctx.strokeStyle = 'rgba(222, 254, 248, 0.38)';
        ctx.lineWidth = 1.05;
        ctx.beginPath(); ctx.ellipse(0, 5 * sc, rRip, rRip * 0.34, 0, 0, Math.PI * 2); ctx.stroke();
      }
      if (heroBehind) ctx.globalAlpha = 0.56;
      const drawSc = sc * 0.88;
      ctx.transform(flipSign * drawSc, 0, windTilt, drawSc, 0, 0);
      ctx.drawImage(cypSp.canvas, -cypSp.ax, -cypSp.ay);
      ctx.restore();
      return;
    }
    const sway = Math.sin(time * 1.65 + seed) * 3.8 * Math.max(0.7, windGust * 0.6);
    ctx.save();
    ctx.scale(flipSign * sc, sc);
    if (!silhouetteOnly) {
      // 水中柔和倒影与微涟漪
      const refG = ctx.createRadialGradient(0, 6, 4, 0, 8, 46);
      refG.addColorStop(0, 'rgba(22, 68, 56, 0.34)');
      refG.addColorStop(1, 'rgba(22, 68, 56, 0)');
      ctx.fillStyle = refG;
      ctx.beginPath(); ctx.ellipse(0, 8, 46, 15, 0, 0, Math.PI * 2); ctx.fill();
      const showFallbackRipple = p.inWaterRipple !== undefined ? Boolean(p.inWaterRipple) : true;
      if (showFallbackRipple) {
        ctx.strokeStyle = 'rgba(218, 252, 248, 0.38)';
        ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.ellipse(0, 4, 34 + Math.sin(time * 1.6 + seed) * 3, 11, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = '#4e3f32';
      for (const [kx, ky, kh] of [[-24, 4, 13], [-15, 7, 9], [16, 6, 11], [26, 3, 14]]) {
        ctx.beginPath(); ctx.moveTo(kx - 3.2, ky); ctx.quadraticCurveTo(kx, ky - kh, kx + 3.2, ky); ctx.closePath(); ctx.fill();
      }
    }
    ctx.fillStyle = propSil ? DOMAIN_INK : '#543f32';
    ctx.beginPath();
    ctx.moveTo(-14, 6); ctx.quadraticCurveTo(-8, -24, -4, -142); ctx.lineTo(4, -142); ctx.quadraticCurveTo(8, -24, 14, 6); ctx.closePath();
    ctx.fill();
    if (!propSil) {
      ctx.strokeStyle = 'rgba(24, 18, 14, 0.55)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
    // 6 层半透没骨水墨羽冠（去生硬黑框，改用渐变晕染 + 细羽笔触）
    const tiers = [
      { y: -52,  w: 44, h: 22, col: 'rgba(26, 86, 64, 0.84)' },
      { y: -76,  w: 38, h: 21, col: 'rgba(34, 104, 76, 0.82)' },
      { y: -100, w: 32, h: 19, col: 'rgba(46, 126, 88, 0.80)' },
      { y: -122, w: 25, h: 17, col: 'rgba(64, 148, 102, 0.78)' },
      { y: -142, w: 17, h: 15, col: 'rgba(92, 174, 122, 0.76)' },
      { y: -158, w: 10, h: 13, col: 'rgba(132, 206, 148, 0.72)' },
    ];
    for (let i = 0; i < tiers.length; i++) {
      const tr = tiers[i];
      const sx = sway * (0.22 + i * 0.16);
      ctx.fillStyle = propSil ? DOMAIN_INK : tr.col;
      ctx.beginPath();
      ctx.moveTo(sx, tr.y - tr.h);
      ctx.quadraticCurveTo(sx + tr.w * 0.48, tr.y - tr.h * 0.20, sx + tr.w, tr.y + 3);
      ctx.quadraticCurveTo(sx + tr.w * 0.35, tr.y - 3, sx, tr.y + 1);
      ctx.quadraticCurveTo(sx - tr.w * 0.35, tr.y - 3, sx - tr.w, tr.y + 3);
      ctx.quadraticCurveTo(sx - tr.w * 0.48, tr.y - tr.h * 0.20, sx, tr.y - tr.h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  } else if (p.type === 'blossom_wisteria') {
    // Phase E1-R4.4 优先渲染离线没骨「垂瀑紫白/淡金花藤」（虬藤古拱 + 柔润水墨花穗）
    const sc = p.scale || 1.0;
    const isGold = p.variant === 'gold' || (hashProp(seed * 9.3) > 0.58);
    const wSp = !propSil && sprites ? sprites.getRainforestWisteria?.(isGold ? 1 : 0) : null;
    if (wSp && wSp.canvas) {
      const windTilt = Math.sin(time * 1.85 + seed) * 0.024 * Math.max(0.6, Math.min(2.0, windGust || 1.0));
      ctx.save();
      const drawSc = sc * 0.94;
      ctx.transform(flipSign * drawSc, 0, windTilt, drawSc, 0, 0);
      ctx.drawImage(wSp.canvas, -wSp.ax, -wSp.ay);
      ctx.restore();
      return;
    }
    const sway = Math.sin(time * 1.85 + seed) * 5.8 * Math.max(0.7, windGust * 0.62);
    ctx.save();
    ctx.scale(flipSign * sc, sc);

    // 1) 轻柔树荫 + 覆苔苍老虬藤古木柱（粗细渐变，非细铁丝！）
    if (!silhouetteOnly) {
      const sg = ctx.createRadialGradient(4, 4, 6, 4, 4, 44);
      sg.addColorStop(0, 'rgba(14, 32, 24, 0.22)');
      sg.addColorStop(1, 'rgba(14, 32, 24, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.ellipse(4, 4, 44, 14, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = propSil ? DOMAIN_INK : '#3e352d';
    ctx.beginPath();
    ctx.moveTo(-28, 7);
    ctx.quadraticCurveTo(-24, -46, -6, -92);
    ctx.quadraticCurveTo(16, -112, 46, -96);
    ctx.lineTo(44, -90);
    ctx.quadraticCurveTo(16, -102, 4, -84);
    ctx.quadraticCurveTo(-12, -44, -14, 7);
    ctx.closePath();
    ctx.fill();
    if (!propSil) {
      ctx.strokeStyle = 'rgba(22, 18, 15, 0.55)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      // 淡翠晕染藤叶云（柔边没骨）
      const lg = ctx.createRadialGradient(12, -96, 4, 12, -96, 38);
      lg.addColorStop(0, 'rgba(42, 114, 76, 0.72)');
      lg.addColorStop(0.65, 'rgba(54, 134, 88, 0.34)');
      lg.addColorStop(1, 'rgba(54, 134, 88, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.ellipse(12, -96, 38, 16, -0.08, 0, Math.PI * 2); ctx.fill();
    }

    // 2) 5 缕疏密错落、渐隐入空的水墨垂瀑花穗（上密下疏、带淡彩水晕与细瓣，轻盈如丝！）
    const strands = [
      { x: -12, y0: -88, len: 52, w: 6.5 },
      { x:   1, y0: -96, len: 74, w: 8.0 },
      { x:  14, y0: -98, len: 62, w: 7.2 },
      { x:  28, y0: -94, len: 70, w: 7.5 },
      { x:  40, y0: -88, len: 46, w: 6.0 },
    ];
    for (let i = 0; i < strands.length; i++) {
      const st = strands[i];
      const swS = sway * (0.65 + (i % 3) * 0.24);
      const ex = st.x + swS;
      const ey = st.y0 + st.len;
      // 先画柔焦水彩花穗主晕（由浓转淡、尖端消散入空气！）
      if (!propSil) {
        const wg = ctx.createLinearGradient(st.x, st.y0, ex, ey);
        if (isGold) {
          wg.addColorStop(0, 'rgba(228, 186, 82, 0.68)');
          wg.addColorStop(0.55, 'rgba(248, 226, 138, 0.46)');
          wg.addColorStop(1, 'rgba(255, 248, 212, 0)');
        } else {
          wg.addColorStop(0, 'rgba(136, 98, 186, 0.66)');
          wg.addColorStop(0.55, 'rgba(198, 170, 236, 0.46)');
          wg.addColorStop(1, 'rgba(244, 236, 255, 0)');
        }
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.moveTo(st.x - st.w * 0.65, st.y0);
        ctx.quadraticCurveTo(st.x + swS * 0.45 - st.w * 0.5, st.y0 + st.len * 0.55, ex, ey);
        ctx.quadraticCurveTo(st.x + swS * 0.45 + st.w * 0.5, st.y0 + st.len * 0.55, st.x + st.w * 0.65, st.y0);
        ctx.closePath();
        ctx.fill();
      }
      // 细碎轻盈小花瓣点缀（随高度渐小渐透，杜绝糖葫芦圆点感！）
      const dots = Math.floor(st.len / 9);
      for (let d = 0; d < dots; d++) {
        const u = d / dots;
        const bx = st.x + swS * u * u + Math.sin(d * 2.3 + i) * (1 - u) * 3.2;
        const by = st.y0 + st.len * u;
        const rx = (1 - u * 0.62) * 3.8;
        const ry = (1 - u * 0.62) * 2.2;
        const al = (1 - u * 0.72) * 0.85;
        ctx.fillStyle = propSil
          ? DOMAIN_INK
          : isGold
            ? `rgba(255, 240, 176, ${al.toFixed(3)})`
            : `rgba(232, 216, 255, ${al.toFixed(3)})`;
        ctx.beginPath(); ctx.ellipse(bx, by, rx, ry, (d % 2 === 0 ? 0.4 : -0.4), 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  } else if (p.type === 'hanging_liana_curtain') {
    // Phase E1-R3.5 迷蕨垂藤廊「轻盈垂空藤帘」：彻底删除悬空横木棍！长藤自高空树冠雾霭自然垂落，顶淡底清、挥刀可斩！
    const sc = p.scale || 1.0;
    const cut = Boolean(p.sliced);
    const sway = Math.sin(time * 1.9 + seed) * 7.5 * Math.max(0.7, windGust * 0.65);
    ctx.save();
    ctx.scale(sc, sc);
    const vineSpecs = [
      { x: -38, y0: -215, len: 165, w: 1.8 },
      { x: -24, y0: -235, len: 205, w: 2.2 },
      { x: -10, y0: -205, len: 148, w: 1.5 },
      { x:   4, y0: -242, len: 218, w: 2.3 },
      { x:  18, y0: -220, len: 176, w: 1.7 },
      { x:  32, y0: -208, len: 155, w: 1.6 },
    ];
    for (let i = 0; i < vineSpecs.length; i++) {
      const vs = vineSpecs[i];
      const len = cut ? vs.len * 0.34 : vs.len;
      const swV = sway * (0.65 + (i % 3) * 0.24);
      const vg = ctx.createLinearGradient(vs.x, vs.y0, vs.x + swV, vs.y0 + len);
      if (propSil) {
        vg.addColorStop(0, 'rgba(17, 15, 13, 0)');
        vg.addColorStop(0.28, DOMAIN_INK);
        vg.addColorStop(1, DOMAIN_INK);
      } else {
        const col = i % 2 === 0 ? '42, 112, 68' : '62, 138, 86';
        vg.addColorStop(0, `rgba(${col}, 0)`);
        vg.addColorStop(0.26, `rgba(${col}, 0.72)`);
        vg.addColorStop(0.85, `rgba(${col}, 0.86)`);
        vg.addColorStop(1, `rgba(${col}, 0.45)`);
      }
      ctx.strokeStyle = vg;
      ctx.lineWidth = vs.w;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(vs.x, vs.y0);
      ctx.quadraticCurveTo(vs.x + swV * 0.48, vs.y0 + len * 0.55, vs.x + swV, vs.y0 + len);
      ctx.stroke();
      if (!propSil) {
        const leafN = Math.max(2, Math.floor(len / 28));
        for (let k = 1; k <= leafN; k++) {
          const u = k / (leafN + 0.5);
          if (u < 0.22) continue;
          const lx = vs.x + swV * u * u;
          const ly = vs.y0 + len * u;
          const al = clamp((u - 0.18) * 1.4, 0, 0.84);
          ctx.fillStyle = k % 2 === 0 ? `rgba(76, 168, 102, ${al.toFixed(3)})` : `rgba(116, 204, 132, ${al.toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(lx + (k % 2 === 0 ? 5.2 : -5.2), ly, 6.2, 2.2, k % 2 === 0 ? 0.55 : -0.55, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  } else if (p.type === 'thorny_bramble') {
    // Phase E1-R4.3 优先渲染离线破墨「荆棘刺藤墙」（深黛灌木底 + 枯笔盘结老刺藤，告别几何椭圆！）
    const sc = p.scale || 1.0;
    const brSp = !propSil && sprites ? sprites.getRainforestBramble?.(variantHash % 2) : null;
    if (brSp && brSp.canvas) {
      ctx.save();
      const drawSc = sc * 0.94;
      ctx.scale(flipSign * drawSc, drawSc);
      ctx.drawImage(brSp.canvas, -brSp.ax, -brSp.ay);
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.scale(flipSign * sc, sc);
    if (!silhouetteOnly) {
      ctx.fillStyle = 'rgba(10, 26, 18, 0.34)';
      ctx.beginPath(); ctx.ellipse(0, 6, 56, 17, 0, 0, Math.PI * 2); ctx.fill();
    }
    // 暗墨绿密叶灌木基体
    const blobs = [
      { x: -32, y: -12, rx: 28, ry: 18, col: '#173d2c' },
      { x:  28, y: -14, rx: 26, ry: 17, col: '#1a4432' },
      { x:   0, y: -22, rx: 36, ry: 22, col: '#22543d' },
      { x: -14, y: -28, rx: 20, ry: 14, col: '#2e6a4c' },
    ];
    for (const b of blobs) {
      ctx.fillStyle = propSil ? DOMAIN_INK : b.col;
      ctx.beginPath(); ctx.ellipse(b.x, b.y, b.rx, b.ry, 0, 0, Math.PI * 2); ctx.fill();
    }
    // 缠结暗紫褐粗刺藤与锐棘
    ctx.strokeStyle = propSil ? DOMAIN_INK : '#34262e';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-50, 2); ctx.bezierCurveTo(-24, -36, 14, 4, 48, -24);
    ctx.moveTo(-42, -20); ctx.bezierCurveTo(-8, -42, 20, -10, 50, 4);
    ctx.stroke();
    if (!propSil) {
      ctx.fillStyle = '#8e6c64';
      for (const [tx, ty] of [[-30, -14], [-8, -28], [14, -18], [34, -12]]) {
        ctx.beginPath(); ctx.moveTo(tx - 3, ty); ctx.lineTo(tx, ty - 8); ctx.lineTo(tx + 3, ty); ctx.closePath(); ctx.fill();
      }
    }
    ctx.restore();
  } else if (p.type === 'giant_taro') {
    // Phase E1-R4.1d 优先渲染离线没骨写意「滴水巨芋」（柔润叶面渐变、零黑框卡通心形！）
    const sc = p.scale || 1.0;
    const taroSp = !propSil && sprites ? sprites.getRainforestTaro?.(variantHash % 2) : null;
    if (taroSp && taroSp.canvas) {
      const windTilt = Math.sin(time * 1.7 + seed) * 0.018 * Math.max(0.6, Math.min(2.0, windGust || 1.0));
      ctx.save();
      const drawSc = sc * 0.92;
      ctx.transform(flipSign * drawSc, 0, windTilt, drawSc, 0, 0);
      ctx.drawImage(taroSp.canvas, -taroSp.ax, -taroSp.ay);
      // 极克制的叶尖悬滴露珠反光
      const dropU = (time * 0.72 + seed) % 1;
      if (dropU < 0.30) {
        ctx.fillStyle = `rgba(222, 254, 248, ${((1 - dropU / 0.30) * 0.75).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(14, -12 + dropU * 18, 1.7, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
      return;
    }
    const sway = Math.sin(time * 1.8 + seed) * 3.0 * Math.max(0.7, windGust * 0.6);
    ctx.save();
    ctx.scale(flipSign * sc, sc);
    if (!silhouetteOnly) {
      ctx.fillStyle = 'rgba(10, 30, 20, 0.28)';
      ctx.beginPath(); ctx.ellipse(2, 5, 38, 12, 0, 0, Math.PI * 2); ctx.fill();
    }
    const ears = [
      { ox: -22, oy: -28, rot: -0.52, sz: 24, col: '#226444' },
      { ox:  22, oy: -32, rot:  0.48, sz: 26, col: '#2d7c52' },
      { ox:  -2, oy: -46, rot: -0.06, sz: 30, col: '#3c9862' },
    ];
    for (let i = 0; i < ears.length; i++) {
      const er = ears[i];
      ctx.strokeStyle = propSil ? DOMAIN_INK : '#265c3e';
      ctx.lineWidth = 3.0;
      ctx.beginPath(); ctx.moveTo(0, 4); ctx.quadraticCurveTo(er.ox * 0.35, er.oy * 0.55, er.ox + sway * 0.4, er.oy); ctx.stroke();
      ctx.save();
      ctx.translate(er.ox + sway * 0.4, er.oy);
      ctx.rotate(er.rot + sway * 0.01);
      ctx.fillStyle = propSil ? DOMAIN_INK : er.col;
      ctx.strokeStyle = propSil ? DOMAIN_INK : '#123624';
      ctx.lineWidth = 1.25;
      // 巨型箭耳叶轮廓
      ctx.beginPath();
      ctx.moveTo(0, er.sz * 0.72);
      ctx.bezierCurveTo(-er.sz * 0.95, er.sz * 0.1, -er.sz * 0.85, -er.sz * 0.85, -er.sz * 0.22, -er.sz * 0.68);
      ctx.lineTo(0, -er.sz * 0.28);
      ctx.lineTo(er.sz * 0.22, -er.sz * 0.68);
      ctx.bezierCurveTo(er.sz * 0.85, -er.sz * 0.85, er.sz * 0.95, er.sz * 0.1, 0, er.sz * 0.72);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      if (!propSil) {
        ctx.strokeStyle = 'rgba(182, 240, 178, 0.54)';
        ctx.lineWidth = 1.05;
        ctx.beginPath(); ctx.moveTo(0, -er.sz * 0.25); ctx.lineTo(0, er.sz * 0.62); ctx.stroke();
        // 叶尖滴水露珠反光
        const dropU = (time * 0.8 + seed + i) % 1;
        if (dropU < 0.35) {
          ctx.fillStyle = 'rgba(218, 252, 248, 0.88)';
          ctx.beginPath(); ctx.arc(0, er.sz * 0.76 + dropU * 26, 2.0, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
    }
    ctx.restore();
  } else if (p.type === 'pitcher_plant') {
    // Phase E1-R4.5 优先渲染离线没骨「捕虫笼草丛」（零粗黑线，柔润绛红碧玉囊！）
    const sc = p.scale || 1.0;
    const ppSp = !propSil && sprites ? sprites.getRainforestPitcherPlant?.(variantHash % 2) : null;
    if (ppSp && ppSp.canvas) {
      const windTilt = Math.sin(time * 2.1 + seed) * 0.022 * Math.max(0.6, Math.min(2.0, windGust || 1.0));
      ctx.save();
      const drawSc = sc * 0.94;
      ctx.transform(flipSign * drawSc, 0, windTilt, drawSc, 0, 0);
      ctx.drawImage(ppSp.canvas, -ppSp.ax, -ppSp.ay);
      ctx.restore();
      return;
    }
    const sway = Math.sin(time * 2.2 + seed) * 2.8;
    ctx.save();
    ctx.scale(flipSign * sc, sc);
    if (!silhouetteOnly) {
      ctx.fillStyle = 'rgba(10, 26, 20, 0.28)';
      ctx.beginPath(); ctx.ellipse(0, 4, 28, 9, 0, 0, Math.PI * 2); ctx.fill();
    }
    const traps = [
      { ox: -16, oy: -24, sz: 1.0 },
      { ox:   2, oy: -34, sz: 1.18 },
      { ox:  17, oy: -20, sz: 0.92 },
    ];
    for (let i = 0; i < traps.length; i++) {
      const tp = traps[i];
      const swT = sway * (i === 1 ? 1.1 : 0.8);
      // 弯拱细叶茎
      ctx.strokeStyle = propSil ? DOMAIN_INK : '#2e6e48';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(0, 3); ctx.quadraticCurveTo(tp.ox * 0.5, tp.oy - 14, tp.ox + swT, tp.oy - 8); ctx.stroke();
      ctx.save();
      ctx.translate(tp.ox + swT, tp.oy);
      ctx.scale(tp.sz, tp.sz);
      // 垂挂捕虫瓶主体（下翠上绛红）
      const pg = ctx.createLinearGradient(0, -10, 0, 12);
      if (propSil) { pg.addColorStop(0, DOMAIN_INK); pg.addColorStop(1, DOMAIN_INK); }
      else { pg.addColorStop(0, '#9e343e'); pg.addColorStop(0.55, '#5a6e44'); pg.addColorStop(1, '#346e48'); }
      ctx.fillStyle = pg;
      ctx.strokeStyle = '#142018';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-5, -8); ctx.bezierCurveTo(-10, 2, -7, 13, 0, 14);
      ctx.bezierCurveTo(7, 13, 10, 2, 5, -8); ctx.closePath();
      ctx.fill(); ctx.stroke();
      // 绛红瓶盖
      if (!propSil) {
        ctx.fillStyle = '#c84248';
        ctx.beginPath(); ctx.ellipse(0, -9.5, 6.2, 2.4, -0.18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  } else if (p.type === 'hollow_snag') {
    // Phase E1-R4.5 优先渲染离线解索皴「空心巨朽木桩」（幽暗树洞 + 荧光阶梯蓝木耳呼吸微光！）
    const sc = p.scale || 1.0;
    const pulse = 0.72 + 0.28 * Math.sin(time * 2.5 + seed);
    const snSp = !propSil && sprites ? sprites.getRainforestHollowSnag?.(variantHash % 2) : null;
    if (snSp && snSp.canvas) {
      ctx.save();
      const drawSc = sc * 0.96;
      ctx.scale(flipSign * drawSc, drawSc);
      ctx.drawImage(snSp.canvas, -snSp.ax, -snSp.ay);
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.scale(flipSign * sc, sc);
    if (!silhouetteOnly) {
      ctx.fillStyle = 'rgba(8, 22, 22, 0.36)';
      ctx.beginPath(); ctx.ellipse(2, 6, 44, 15, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = propSil ? DOMAIN_INK : '#322b26';
    ctx.strokeStyle = INK_LINE;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-30, 8); ctx.quadraticCurveTo(-20, -28, -24, -68);
    ctx.lineTo(-10, -82); ctx.lineTo(4, -66); ctx.lineTo(18, -76);
    ctx.quadraticCurveTo(18, -24, 30, 7);
    ctx.quadraticCurveTo(0, 12, -30, 8);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    if (!propSil) {
      // 中空树洞暗口
      ctx.fillStyle = '#121818';
      ctx.beginPath(); ctx.ellipse(0, -22, 10, 18, 0, 0, Math.PI * 2); ctx.fill();
      // 4 片幽蓝荧光木耳阶梯
      for (const [fx, fy, fr] of [[-18, -42, 10], [-14, -26, 8], [16, -48, 11], [19, -30, 9]]) {
        ctx.fillStyle = `rgba(74, 218, 255, ${(0.86 * pulse).toFixed(3)})`;
        ctx.strokeStyle = '#123a52';
        ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.ellipse(fx, fy, fr, fr * 0.46, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
    ctx.restore();
  } else if (p.type === 'steppe_elm') {
    const sc = p.scale || 1.0;
    const sp = !propSil && sprites ? sprites.getSteppeElm?.(variantHash % 3) : null;
    if (sp && sp.canvas) {
      const windTilt = Math.sin(time * 1.35 + seed) * 0.015 * Math.max(0.6, Math.min(1.8, windGust || 1.0));
      const heroBehind = Boolean(Number.isFinite(heroX) && Number.isFinite(heroY) && heroY < p.y + 8 && heroY > p.y - 200 * sc && Math.abs(heroX - p.x) < 100 * sc);
      ctx.save();
      if (heroBehind) ctx.globalAlpha = 0.56;
      ctx.transform(flipSign * sc, 0, windTilt, sc, 0, 0);
      ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
      ctx.restore();
      return;
    }
    ctx.fillStyle = propSil ? DOMAIN_INK : '#5c6e3c';
    ctx.beginPath(); ctx.ellipse(18 * sc, -96 * sc, 56 * sc, 26 * sc, 0.1, 0, Math.PI * 2); ctx.fill();
  } else if (p.type === 'steppe_relay_ruin') {
    const sc = p.scale || 1.0;
    const sp = !propSil && sprites ? sprites.getSteppeRelayRuin?.(variantHash % 2) : null;
    if (sp && sp.canvas) {
      ctx.save();
      ctx.scale(flipSign * sc, sc);
      ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
      ctx.restore();
      return;
    }
    ctx.fillStyle = propSil ? DOMAIN_INK : '#8c7656';
    ctx.fillRect(-60 * sc, -48 * sc, 120 * sc, 52 * sc);
  } else if (p.type === 'steppe_earth_wall') {
    const sc = p.scale || 1.0;
    const sp = !propSil && sprites ? sprites.getSteppeEarthWall?.(variantHash % 2) : null;
    if (sp && sp.canvas) {
      ctx.save();
      ctx.scale(flipSign * sc, sc);
      ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
      ctx.restore();
      return;
    }
    ctx.fillStyle = propSil ? DOMAIN_INK : '#9a805a';
    ctx.fillRect(-62 * sc, -28 * sc, 124 * sc, 32 * sc);
  } else if (p.type === 'steppe_wagon') {
    const sc = p.scale || 1.0;
    const sp = !propSil && sprites ? sprites.getSteppeWagon?.() : null;
    if (sp && sp.canvas) {
      ctx.save();
      ctx.scale(flipSign * sc, sc);
      ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
      ctx.restore();
      return;
    }
    ctx.fillStyle = propSil ? DOMAIN_INK : '#887458';
    ctx.fillRect(-44 * sc, -32 * sc, 88 * sc, 36 * sc);
  } else if (p.type === 'steppe_hitching_post') {
    const sc = p.scale || 1.0;
    const sp = !propSil && sprites ? sprites.getSteppeHitchingPost?.() : null;
    if (sp && sp.canvas) {
      const windTilt = Math.sin(time * 2.6 + seed) * 0.015 * Math.max(0.7, windGust || 1.0);
      ctx.save();
      ctx.transform(sc, 0, windTilt, sc, 0, 0);
      ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
      ctx.restore();
      return;
    }
    ctx.fillStyle = propSil ? DOMAIN_INK : '#5a4632';
    ctx.fillRect(-26 * sc, -34 * sc, 52 * sc, 36 * sc);
  } else if (p.type === 'steppe_tall_grass') {
    const sc = p.scale || 1.0;
    const sp = !propSil && sprites ? sprites.getSteppeTallGrass?.(variantHash % 3) : null;
    if (sp && sp.canvas) {
      const heroIn = Boolean(Number.isFinite(heroX) && Number.isFinite(heroY) && Math.hypot(heroX - p.x, (heroY - p.y) * 1.4) < 76 * sc);
      const windTilt = Math.sin(time * 2.1 + seed) * (heroIn ? 0.046 : 0.024) * Math.max(0.6, Math.min(1.8, windGust || 1.0));
      ctx.save();
      ctx.transform(flipSign * sc, 0, windTilt, sc, 0, 0);
      ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
      ctx.restore();
      return;
    }
    ctx.fillStyle = propSil ? DOMAIN_INK : '#8ca04c';
    ctx.beginPath(); ctx.ellipse(0, -14 * sc, 38 * sc, 18 * sc, 0, 0, Math.PI * 2); ctx.fill();
  } else if (p.type === 'steppe_wildflower') {
    const sc = p.scale || 1.0;
    const sp = !propSil && sprites ? sprites.getSteppeWildflower?.(variantHash % 2) : null;
    if (sp && sp.canvas) {
      const windTilt = Math.sin(time * 2.0 + seed) * 0.022 * Math.max(0.6, Math.min(1.8, windGust || 1.0));
      ctx.save();
      ctx.transform(flipSign * sc, 0, windTilt, sc, 0, 0);
      ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
      ctx.restore();
      return;
    }
    ctx.fillStyle = propSil ? DOMAIN_INK : '#c8b45c';
    ctx.beginPath(); ctx.ellipse(0, -10 * sc, 26 * sc, 12 * sc, 0, 0, Math.PI * 2); ctx.fill();
  } else if (p.type === 'steppe_weeping_willow') {
    const sc = p.scale || 1.0;
    const sp = !propSil && sprites ? sprites.getSteppeWeepingWillow?.(variantHash % 2) : null;
    if (sp && sp.canvas) {
      const windTilt = Math.sin(time * 1.45 + seed) * 0.018 * Math.max(0.6, Math.min(1.8, windGust || 1.0));
      const heroBehind = Boolean(Number.isFinite(heroX) && Number.isFinite(heroY) && heroY < p.y + 8 && heroY > p.y - 195 * sc && Math.abs(heroX - p.x) < 92 * sc);
      ctx.save();
      if (heroBehind) ctx.globalAlpha = 0.56;
      ctx.transform(flipSign * sc, 0, windTilt, sc, 0, 0);
      ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
      ctx.restore();
      return;
    }
    ctx.fillStyle = propSil ? DOMAIN_INK : '#6f8a48';
    ctx.beginPath(); ctx.ellipse(16 * sc, -90 * sc, 54 * sc, 28 * sc, 0.1, 0, Math.PI * 2); ctx.fill();
  } else if (p.type === 'steppe_reed_bed') {
    const sc = p.scale || 1.0;
    const sp = !propSil && sprites ? sprites.getSteppeReedBed?.(variantHash % 2) : null;
    if (sp && sp.canvas) {
      const heroIn = Boolean(Number.isFinite(heroX) && Number.isFinite(heroY) && Math.hypot(heroX - p.x, (heroY - p.y) * 1.4) < 76 * sc);
      const windTilt = Math.sin(time * 2.2 + seed) * (heroIn ? 0.048 : 0.026) * Math.max(0.6, Math.min(1.8, windGust || 1.0));
      ctx.save();
      ctx.transform(flipSign * sc, 0, windTilt, sc, 0, 0);
      ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
      ctx.restore();
      return;
    }
    ctx.fillStyle = propSil ? DOMAIN_INK : '#b8a856';
    ctx.beginPath(); ctx.ellipse(0, -18 * sc, 42 * sc, 18 * sc, 0, 0, Math.PI * 2); ctx.fill();
  } else if (p.type === 'steppe_ferry_pier') {
    const sc = p.scale || 1.0;
    const sp = !propSil && sprites ? sprites.getSteppeFerryPier?.() : null;
    if (sp && sp.canvas) {
      ctx.save();
      ctx.scale(sc, sc);
      ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
      ctx.restore();
      return;
    }
    ctx.fillStyle = propSil ? DOMAIN_INK : '#7a5e40';
    ctx.fillRect(-38 * sc, -16 * sc, 76 * sc, 32 * sc);
  } else if (p.type === 'steppe_hay_bale') {
    const sc = p.scale || 1.0;
    const burned = Boolean(p.burned);
    const burning = (p.burnTimer || 0) > 0;
    if (burned && !burning) {
      // 燃尽后的焦灰残渣（零硬边正圆！）
      ctx.save();
      ctx.scale(sc, sc);
      ctx.fillStyle = propSil ? DOMAIN_INK : 'rgba(34, 30, 26, 0.62)';
      ctx.beginPath(); ctx.ellipse(0, 2, 26, 9.5, 0.1, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      return;
    }
    const sp = !propSil && sprites ? sprites.getSteppeHayBale?.() : null;
    ctx.save();
    ctx.scale(flipSign * sc, sc);
    if (sp && sp.canvas) {
      ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
    } else {
      ctx.fillStyle = propSil ? DOMAIN_INK : '#c8a44c';
      ctx.beginPath(); ctx.roundRect(-22, -20, 44, 24, 8); ctx.fill();
    }
    if (burning && !propSil && !silhouetteOnly) {
      // 顺西风向右（东）翻涌的柔焦暖橘火云与火星（彻底无锯齿三角形火舌！）
      const fl = 0.78 + 0.22 * Math.sin(time * 12 + seed);
      const fg = ctx.createRadialGradient(8, -18, 4, 14, -22, 46);
      fg.addColorStop(0, `rgba(255, 242, 178, ${(0.88 * fl).toFixed(3)})`);
      fg.addColorStop(0.45, `rgba(242, 118, 36, ${(0.62 * fl).toFixed(3)})`);
      fg.addColorStop(1, 'rgba(186, 44, 16, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.ellipse(14, -22, 44, 24, -0.18, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    return;
  } else if (p.type === 'steppe_windmill_ruin') {
    // Phase E2-R3 残旗古牧垒地标：离线风车木架 + 实时随西风缓转的三叶破布风帆（一叶残断！）
    const sc = p.scale || 1.0;
    const sp = !propSil && sprites ? sprites.getSteppeWindmillRuin?.() : null;
    ctx.save();
    ctx.scale(sc, sc);
    if (sp && sp.canvas) {
      ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
    } else {
      ctx.fillStyle = propSil ? DOMAIN_INK : '#7a6246';
      ctx.fillRect(-34, -150, 68, 154);
    }
    // 顶部实时缓转的四臂破帆风轮（轴心 0, -158）
    const rot = time * 0.42 * Math.max(0.7, Math.min(1.8, windGust || 1.0)) + seed;
    ctx.save();
    ctx.translate(0, -158);
    ctx.rotate(rot);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      const broken = k === 3;
      const len = broken ? 36 : 74;
      ctx.save();
      ctx.rotate(a);
      ctx.strokeStyle = propSil ? DOMAIN_INK : '#36281a';
      ctx.lineWidth = 4.0;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len, 0); ctx.stroke();
      if (!broken && !propSil) {
        // 撕裂泛黄麻布风帆（带横格木骨）
        ctx.fillStyle = 'rgba(226, 212, 174, 0.84)';
        ctx.strokeStyle = 'rgba(68, 54, 38, 0.62)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(18, 1); ctx.lineTo(len - 2, 2);
        ctx.lineTo(len - 8, 18); ctx.lineTo(len - 18, 13);
        ctx.lineTo(18, 16);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }
    ctx.fillStyle = propSil ? DOMAIN_INK : '#463422';
    ctx.beginPath(); ctx.arc(0, 0, 7.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.restore();
    return;
  } else if (p.type === 'steppe_sheepfold_fence') {
    const sc = p.scale || 1.0;
    const sp = !propSil && sprites ? sprites.getSteppeSheepfoldFence?.(variantHash % 2) : null;
    if (sp && sp.canvas) {
      ctx.save();
      ctx.scale(flipSign * sc, sc);
      ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
      ctx.restore();
      return;
    }
    ctx.fillStyle = propSil ? DOMAIN_INK : '#6a5236';
    ctx.fillRect(-52 * sc, -30 * sc, 104 * sc, 34 * sc);
  } else if (p.type === 'steppe_banner_pole') {
    // Phase E2-R3 可斩断「引风残旗桩」：立态赤赭残旗猎猎东展；斩断后向右倒伏砸地！
    const sc = p.scale || 1.0;
    const chopped = Boolean(p.chopped);
    const sp = !propSil && sprites ? sprites.getSteppeBannerPole?.() : null;
    ctx.save();
    ctx.scale(sc, sc);
    if (chopped) {
      // v41g 独立贴地横卧断旗渲染（原乱石基座+劈裂断桩留地，长杆顺西风向东平倒，赤赭破旗贴草舒展，零竖影穿帮！）
      if (!propSil) {
        // 压基阴影与沿倒杆舒展的贴地投影
        ctx.fillStyle = 'rgba(22, 22, 14, 0.30)';
        ctx.beginPath(); ctx.ellipse(4, 4, 24, 8.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(74, 8, 64, 9.5, 0.05, 0, Math.PI * 2); ctx.fill();
      }
      // 1) 原位乱石压基 + 劈裂倾斜断木桩 + 断绳碎头
      for (const [ox, oy, rx, ry] of [[-11, 1, 10.5, 5.6], [10, 2, 9.5, 5.2], [0, 4, 11.5, 5.2]]) {
        ctx.fillStyle = propSil ? DOMAIN_INK : '#6c6658';
        ctx.strokeStyle = '#221e16';
        ctx.lineWidth = 1.05;
        ctx.beginPath(); ctx.ellipse(ox, oy, rx, ry, 0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.fillStyle = propSil ? DOMAIN_INK : '#5a442c';
      ctx.strokeStyle = '#1e160e';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-4, 2); ctx.lineTo(-4, -22); ctx.lineTo(1, -16); ctx.lineTo(5, -24); ctx.lineTo(5, 2);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      if (!propSil) {
        // 斩断后垂落桩侧的淡金断绳
        ctx.strokeStyle = '#d4b262';
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(4, -14); ctx.quadraticCurveTo(13, -8, 12, 3); ctx.stroke();
      }
      // 2) 贴地平铺的褪色赤赭燕尾破旗（压于倒杆下/侧，微随草风轻颤）
      const flutter = Math.sin(time * 3.8 + seed) * 1.4;
      ctx.fillStyle = propSil ? DOMAIN_INK : '#a83628';
      ctx.strokeStyle = propSil ? DOMAIN_INK : '#4c1810';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(82, 4);
      ctx.quadraticCurveTo(104, -8 + flutter, 126, -3);
      ctx.lineTo(116, 7);
      ctx.lineTo(132, 14 + flutter);
      ctx.quadraticCurveTo(104, 18, 78, 11);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      if (!propSil) {
        // 旗面布褶暗影与淡金镶纹
        ctx.strokeStyle = 'rgba(54, 16, 12, 0.36)';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(88, 7); ctx.quadraticCurveTo(104, 3, 120, 9); ctx.stroke();
        ctx.strokeStyle = 'rgba(228, 194, 114, 0.56)';
        ctx.lineWidth = 1.25;
        ctx.beginPath(); ctx.moveTo(86, 10); ctx.quadraticCurveTo(102, 12, 118, 12); ctx.stroke();
      }
      // 3) 横卧草地的古木断旗杆 + 杆端青铜矛头
      ctx.strokeStyle = propSil ? DOMAIN_INK : '#3e2d1c';
      ctx.lineWidth = 6.2;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(16, 2); ctx.lineTo(128, 7); ctx.stroke();
      if (!propSil) {
        ctx.strokeStyle = '#7e6242';
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(18, 0.5); ctx.lineTo(126, 5.5); ctx.stroke();
      }
      ctx.fillStyle = propSil ? DOMAIN_INK : '#9c783c';
      ctx.strokeStyle = '#241a10';
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(142, 8); ctx.lineTo(126, 2.5); ctx.lineTo(126, 11.5);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
      return;
    }
    if (sp && sp.canvas) {
      ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
    } else {
      ctx.fillStyle = propSil ? DOMAIN_INK : '#5a442e';
      ctx.fillRect(-3, -140, 6, 144);
    }
    // 随劲西风向右 (+X) 剧烈猎猎飞舞的赤赭燕尾残旗
    const w1 = Math.sin(time * 5.8 + seed) * 6.5 * Math.max(0.8, windGust || 1.1);
    const w2 = Math.cos(time * 7.2 + seed * 1.4) * 5.2;
    ctx.fillStyle = propSil ? DOMAIN_INK : '#b83c2c';
    ctx.strokeStyle = propSil ? DOMAIN_INK : '#4c1810';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(8, -138);
    ctx.quadraticCurveTo(36, -146 + w1 * 0.5, 68, -136 + w1);
    ctx.lineTo(54, -122 + w2 * 0.6);
    ctx.lineTo(72, -110 + w2);
    ctx.quadraticCurveTo(38, -114 + w1 * 0.4, 8, -112);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    if (!propSil) {
      ctx.strokeStyle = 'rgba(232, 198, 118, 0.68)';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(14, -125); ctx.quadraticCurveTo(34, -128 + w1 * 0.4, 52, -123 + w2 * 0.5); ctx.stroke();
    }
    ctx.restore();
    return;
  } else if (p.type === 'steppe_trilithon') {
    const sc = p.scale || 1.0;
    const sp = !propSil && sprites ? sprites.getSteppeTrilithon?.() : null;
    if (sp && sp.canvas) {
      ctx.save();
      ctx.scale(sc, sc);
      ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
      ctx.restore();
      return;
    }
    ctx.fillStyle = propSil ? DOMAIN_INK : '#7e786a';
    ctx.fillRect(-62 * sc, -130 * sc, 124 * sc, 134 * sc);
  } else if (p.type === 'steppe_megalith') {
    const sc = p.scale || 1.0;
    const broken = Boolean(p.collapsed || (p.hp != null && p.hp <= 0));
    if (broken) {
      ctx.save();
      ctx.scale(sc, sc);
      if (!propSil) {
        ctx.fillStyle = 'rgba(24, 22, 16, 0.34)';
        ctx.beginPath(); ctx.ellipse(14, 5, 48, 13, 0.06, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = propSil ? DOMAIN_INK : '#7e786a';
      ctx.strokeStyle = '#22201a';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-24, 4); ctx.lineTo(-20, -24); ctx.lineTo(-4, -34); ctx.lineTo(14, -22); ctx.lineTo(22, 4);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      for (const [rx, ry, rw, rh, rot] of [[32, 3, 18, 9, 0.25], [50, -2, 13, 7, -0.3], [18, 9, 14, 7, 0.12], [-28, 7, 11, 5.5, -0.2]]) {
        ctx.save();
        ctx.translate(rx, ry); ctx.rotate(rot);
        ctx.fillStyle = propSil ? DOMAIN_INK : '#8c8676';
        ctx.beginPath(); ctx.ellipse(0, 0, rw, rh, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
      return;
    }
    const sp = !propSil && sprites ? sprites.getSteppeMegalith?.(variantHash % 2) : null;
    if (sp && sp.canvas) {
      ctx.save();
      ctx.scale(flipSign * sc, sc);
      ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
      ctx.restore();
      return;
    }
    ctx.fillStyle = propSil ? DOMAIN_INK : '#888274';
    ctx.fillRect(-26 * sc, -124 * sc, 52 * sc, 128 * sc);
  } else if (p.type === 'steppe_prayer_cairn') {
    const sc = p.scale || 1.0;
    const sp = !propSil && sprites ? sprites.getSteppePrayerCairn?.(variantHash % 2) : null;
    ctx.save();
    ctx.scale(sc, sc);
    if (sp && sp.canvas) {
      ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
    } else {
      ctx.fillStyle = propSil ? DOMAIN_INK : '#928c7c';
      ctx.beginPath(); ctx.ellipse(0, -14, 24, 16, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (!propSil) {
      const wMul = Math.max(0.8, Math.min(2.4, windGust || 1.1));
      const ribSpec = [
        [2, -82, 42, '#3b79ab'],
        [2, -74, 36, '#dfa844'],
        [2, -66, 32, '#eee4c8'],
      ];
      ctx.lineCap = 'round';
      for (let r = 0; r < ribSpec.length; r++) {
        const [rx0, ry0, rLen, col] = ribSpec[r];
        const w1 = Math.sin(time * (5.2 + r * 0.9) + seed + r) * 4.5 * wMul;
        const w2 = Math.cos(time * (6.4 + r * 0.8) + seed * 1.3) * 5.2 * wMul;
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.6 - r * 0.25;
        ctx.beginPath();
        ctx.moveTo(rx0, ry0);
        ctx.quadraticCurveTo(rx0 + rLen * 0.5, ry0 - 3 + w1 * 0.5, rx0 + rLen, ry0 + 2 + w2 * 0.6);
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  } else if (p.type === 'weathered_shrine') {
    // Phase E1-R4.4 优先渲染离线斧劈皴「风化药宗小石龛」（告别圆角矩形矢量龛！）
    const sc = p.scale || 1.0;
    const shSp = !propSil && sprites ? sprites.getRainforestWeatheredShrine?.() : null;
    if (shSp && shSp.canvas) {
      ctx.save();
      ctx.scale(flipSign * sc, sc);
      ctx.drawImage(shSp.canvas, -shSp.ax, -shSp.ay);
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.scale(sc, sc);
    if (!silhouetteOnly) {
      ctx.fillStyle = 'rgba(12, 30, 22, 0.30)';
      ctx.beginPath(); ctx.ellipse(2, 6, 28, 10, 0.08, 0, Math.PI * 2); ctx.fill();
    }
    // 残破青石底座与方柱龛身（微倾带沧桑感）
    ctx.save();
    ctx.rotate(0.06);
    const sg = ctx.createLinearGradient(-16, -42, 18, 6);
    if (propSil) { sg.addColorStop(0, DOMAIN_INK); sg.addColorStop(1, DOMAIN_INK); }
    else { sg.addColorStop(0, '#6a7970'); sg.addColorStop(0.55, '#46544d'); sg.addColorStop(1, '#29332f'); }
    ctx.fillStyle = sg;
    ctx.strokeStyle = 'rgba(20, 28, 24, 0.72)';
    ctx.lineWidth = 1.25;
    // 石座
    ctx.beginPath(); ctx.roundRect(-20, -6, 40, 11, 3); ctx.fill(); ctx.stroke();
    // 龛身
    ctx.beginPath(); ctx.roundRect(-14, -32, 28, 27, 2); ctx.fill(); ctx.stroke();
    // 龛洞暗凹与一抹褪色朱砂旧封纹
    if (!propSil) {
      ctx.fillStyle = '#18221e';
      ctx.beginPath();
      ctx.moveTo(-7, -8); ctx.lineTo(-7, -23); ctx.quadraticCurveTo(0, -29, 7, -23); ctx.lineTo(7, -8);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(198, 56, 44, 0.76)';
      ctx.fillRect(-1.6, -24, 3.2, 11);
    }
    // 残缺飞檐石盖（右角缺裂，自然苍古）
    ctx.fillStyle = propSil ? DOMAIN_INK : '#5b6c63';
    ctx.beginPath();
    ctx.moveTo(-24, -30);
    ctx.quadraticCurveTo(-8, -42, 0, -45);
    ctx.quadraticCurveTo(10, -41, 22, -32);
    ctx.lineTo(17, -29);
    ctx.lineTo(-22, -29);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    if (!propSil) {
      // 檐顶厚青苔与两片木棉落瓣
      ctx.fillStyle = 'rgba(62, 138, 86, 0.78)';
      ctx.beginPath(); ctx.ellipse(-7, -38, 12, 4.2, -0.25, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(224, 62, 48, 0.82)';
      ctx.beginPath(); ctx.ellipse(9, -35, 3.2, 1.5, 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-14, 5, 3.4, 1.6, -0.3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  } else if (p.type === 'mother_tree_core') {
    // Phase E1-R4.1c 离线精绘「擎天建木 · 盘根母榕」（多股绞干 + 宋元解索皴深裂树皮 + 探崖横枝 + 340笔墨叶）+ 轻量实时微动效！
    const sc = p.scale || 1.0;
    const sway = Math.sin(time * 1.05 + seed) * 5.0;
    const pulse = 0.74 + 0.26 * Math.sin(time * 2.0);
    const mtSp = !propSil && sprites ? sprites.getRainforestMotherTree?.() : null;
    if (mtSp && mtSp.canvas) {
      ctx.save();
      ctx.scale(sc, sc);
      // 1) 单次贴上 960×740 高精宋元水墨盘根巨木图元（零每帧重绘开销！）
      ctx.drawImage(mtSp.canvas, -mtSp.ax, -mtSp.ay);

      // 2) 轻量实时动态层 A：右前斜藏树洞圣穴（柔金翡翠呼吸微光 + 摇曳气根细须）
      const cavG = ctx.createRadialGradient(8, -4, 5, 6, 0, 56);
      cavG.addColorStop(0, `rgba(255, 240, 178, ${(0.64 * pulse).toFixed(3)})`);
      cavG.addColorStop(0.42, 'rgba(66, 166, 148, 0.58)');
      cavG.addColorStop(0.82, 'rgba(16, 42, 38, 0.86)');
      cavG.addColorStop(1, 'rgba(14, 24, 20, 0)');
      ctx.fillStyle = cavG;
      ctx.beginPath();
      ctx.moveTo(-38, 26);
      ctx.bezierCurveTo(-34, -22, -16, -52, 8, -56);
      ctx.bezierCurveTo(32, -50, 46, -20, 48, 26);
      ctx.quadraticCurveTo(6, 34, -38, 26);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(54, 72, 50, 0.72)';
      ctx.lineWidth = 1.25;
      for (const [vx, vy, vl] of [[-16, -40, 22], [-2, -52, 27], [12, -54, 19], [24, -44, 25], [34, -32, 17]]) {
        ctx.beginPath();
        ctx.moveTo(vx, vy);
        ctx.quadraticCurveTo(vx + sway * 0.22, vy + vl * 0.55, vx + sway * 0.36, vy + vl);
        ctx.stroke();
      }

      // 3) 轻量实时动态层 B：仅在离线烘焙的木质菌褶暗缝处叠加极克制的柔和翡翠呼吸微晕（彻底消除漂浮蓝椭圆贴纸！）
      for (const [fx, fy, fr] of [[-114, -76, 18], [-124, -134, 15], [-132, -188, 16]]) {
        const bg = ctx.createRadialGradient(fx, fy, 1, fx, fy, fr);
        bg.addColorStop(0, `rgba(128, 226, 212, ${(0.18 * pulse).toFixed(3)})`);
        bg.addColorStop(1, 'rgba(72, 178, 168, 0)');
        ctx.fillStyle = bg;
        ctx.beginPath(); ctx.arc(fx, fy, fr, 0, Math.PI * 2); ctx.fill();
      }

      // 4) 轻量实时动态层 C：3 组疏密错落、柔弯飘逸的水墨垂瀑花藤（彻底取代 9 根笔直等距冰锥！）
      const wisteriaGroups = [
        // 组 1（近干紫白花簇：一长一短自然依偎，带枝头绿叶蔓）
        { x: 118, y0: -204, len: 108, curve:  14, gold: false, leaves: true },
        { x: 134, y0: -205, len:  74, curve:  -8, gold: false, leaves: false },
        { x: 148, y0: -202, len:  52, curve:  10, gold: false, leaves: false },
        // 组 2（中段淡金花簇：错落疏放，与紫白拉开明显空隙留白！）
        { x: 222, y0: -190, len: 126, curve:  18, gold: true,  leaves: true },
        { x: 242, y0: -186, len:  84, curve:  -9, gold: true,  leaves: false },
        // 组 3（枝梢紫金交织小簇：轻盈收尾！）
        { x: 332, y0: -172, len:  92, curve:  15, gold: false, leaves: true },
        { x: 350, y0: -170, len:  58, curve:  -6, gold: true,  leaves: false },
      ];
      for (let i = 0; i < wisteriaGroups.length; i++) {
        const ws = wisteriaGroups[i];
        const swW = sway * (0.65 + (i % 3) * 0.25) + ws.curve;
        const midX = ws.x + swW * 0.42;
        const midY = ws.y0 + ws.len * 0.52;
        const ex = ws.x + swW;
        const ey = ws.y0 + ws.len;

        // 4a) 细柔蜿蜒青绿藤蔓主丝（连接横枝与花串，绝非粗三角锥！）
        ctx.strokeStyle = 'rgba(54, 108, 66, 0.58)';
        ctx.lineWidth = 1.15;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ws.x, ws.y0);
        ctx.quadraticCurveTo(midX, midY, ex, ey);
        ctx.stroke();

        // 4b) 枝头缠绕的几片柔淡小绿叶（自然过渡横枝与花藤！）
        if (ws.leaves) {
          ctx.fillStyle = 'rgba(46, 114, 68, 0.72)';
          for (const [lx, ly, rot] of [[-7, 3, -0.5], [6, 5, 0.45], [-2, 11, -0.2]]) {
            ctx.beginPath(); ctx.ellipse(ws.x + lx, ws.y0 + ly, 5.2, 2.3, rot, 0, Math.PI * 2); ctx.fill();
          }
        }

        // 4c) 沿弯曲藤丝疏密点染的没骨散花团（上繁下疏、错落飘逸，彻底无冰锥感！）
        const steps = Math.max(5, Math.floor(ws.len / 11));
        for (let k = 0; k < steps; k++) {
          const u = (k + 0.4) / steps;
          const mt = 1 - u;
          const bx = mt * mt * ws.x + 2 * mt * u * midX + u * u * ex;
          const by = mt * mt * ws.y0 + 2 * mt * u * midY + u * u * ey;
          const env = (1 - u * 0.72) * (0.78 + 0.35 * Math.sin(k * 2.1 + i));
          const spread = (1 - u * 0.65) * 7.5;
          const al = (1 - u * 0.68) * 0.74;
          // 柔和花影微晕
          const cMain = ws.gold ? `rgba(244, 212, 118, ${(al * 0.55).toFixed(3)})` : `rgba(176, 146, 224, ${(al * 0.55).toFixed(3)})`;
          ctx.fillStyle = cMain;
          ctx.beginPath(); ctx.arc(bx, by, 5.5 * env, 0, Math.PI * 2); ctx.fill();
          // 左右错落 2 笔细瓣
          for (const side of [-1, 1]) {
            const px = bx + side * spread * (0.45 + 0.45 * Math.sin(k * 3.7 + side));
            const py = by + (side * 1.4);
            ctx.fillStyle = ws.gold
              ? (side < 0 ? `rgba(232, 188, 82, ${al.toFixed(3)})` : `rgba(255, 244, 192, ${al.toFixed(3)})`)
              : (side < 0 ? `rgba(146, 108, 198, ${al.toFixed(3)})` : `rgba(238, 226, 255, ${al.toFixed(3)})`);
            ctx.beginPath();
            ctx.ellipse(px, py, 3.6 * env, 2.0 * env, side * 0.45 + k * 0.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.restore();
      return;
    }
    // 剪影/无离屏图元回退
    ctx.save();
    ctx.scale(sc, sc);

    // 1) 偏左上深暗底荫（柔边晕染，不压向右方留白）
    if (!silhouetteOnly) {
      const shG = ctx.createRadialGradient(-24, 16, 22, -24, 18, 228);
      shG.addColorStop(0, 'rgba(8, 28, 20, 0.40)');
      shG.addColorStop(0.58, 'rgba(10, 34, 24, 0.16)');
      shG.addColorStop(1, 'rgba(10, 34, 24, 0)');
      ctx.fillStyle = shG;
      ctx.beginPath(); ctx.ellipse(-24, 18, 228, 74, -0.14, 0, Math.PI * 2); ctx.fill();
    }

    // 2) 左下角被老树根半吞的 3 级风化残破古石阶（故事感细节！）
    if (!propSil) {
      ctx.save();
      const steps = [
        { x: -138, y: 66, w: 54, h: 15, rot: -0.44 },
        { x: -164, y: 86, w: 50, h: 14, rot: -0.40 },
        { x: -188, y: 108, w: 46, h: 13, rot: -0.36 },
      ];
      for (let i = 0; i < steps.length; i++) {
        const st = steps[i];
        ctx.save();
        ctx.translate(st.x, st.y);
        ctx.rotate(st.rot);
        ctx.fillStyle = 'rgba(12, 28, 22, 0.28)';
        ctx.beginPath(); ctx.roundRect(-st.w * 0.5 + 2, -st.h * 0.5 + 4, st.w, st.h, 3); ctx.fill();
        ctx.fillStyle = i % 2 === 0 ? '#68776e' : '#586860';
        ctx.strokeStyle = 'rgba(22, 32, 26, 0.56)';
        ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.roundRect(-st.w * 0.5, -st.h * 0.5, st.w, st.h, 3); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(66, 138, 86, 0.54)';
        ctx.beginPath(); ctx.ellipse(-st.w * 0.22, -st.h * 0.18, st.w * 0.26, 4.0, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    // 3) 自左上向东南大幅斜探的百丈巨干（顶部渐隐入苍青宣纸云霭！）
    const trunkG = ctx.createLinearGradient(-195, -520, 80, 48);
    if (propSil) {
      trunkG.addColorStop(0, DOMAIN_INK); trunkG.addColorStop(1, DOMAIN_INK);
    } else {
      trunkG.addColorStop(0, 'rgba(54, 84, 72, 0.22)');
      trunkG.addColorStop(0.24, 'rgba(64, 76, 66, 0.80)');
      trunkG.addColorStop(0.58, '#463e35');
      trunkG.addColorStop(0.86, '#332d26');
      trunkG.addColorStop(1, '#211d18');
    }
    ctx.fillStyle = trunkG;
    ctx.beginPath();
    ctx.moveTo(-132, 32);
    ctx.bezierCurveTo(-134, -36, -148, -124, -172, -238);
    ctx.bezierCurveTo(-194, -342, -218, -438, -248, -520);
    ctx.lineTo(68, -520);
    ctx.bezierCurveTo(64, -424, 68, -320, 82, -214);
    ctx.bezierCurveTo(96, -110, 122, -32, 146, 22);
    ctx.quadraticCurveTo(106, 44, 64, 34);
    ctx.quadraticCurveTo(34, -22, 4, -34); // 斜藏于右前方的树洞圣穴拱口
    ctx.quadraticCurveTo(-24, -18, -46, 36);
    ctx.quadraticCurveTo(-88, 48, -132, 32);
    ctx.closePath();
    ctx.fill();

    // 4) 4 股非对称短距折曲抱地老根（贴地弯曲起伏、宽窄自然，绝无长三角木棍！）
    const drawOrganicRoot = (pts, wBase, mossBias) => {
      const [p0, c1, p1, c2, p2] = pts;
      const trace = (ox, oy, wMul) => {
        const samples = [];
        for (let seg = 0; seg < 2; seg++) {
          const a = seg === 0 ? p0 : p1;
          const c = seg === 0 ? c1 : c2;
          const b = seg === 0 ? p1 : p2;
          for (let s = 0; s <= 7; s++) {
            if (seg === 1 && s === 0) continue;
            const t = s / 7, inv = 1 - t;
            const x = inv * inv * a[0] + 2 * inv * t * c[0] + t * t * b[0];
            const y = inv * inv * a[1] + 2 * inv * t * c[1] + t * t * b[1];
            const tx = 2 * inv * (c[0] - a[0]) + 2 * t * (b[0] - c[0]);
            const ty = 2 * inv * (c[1] - a[1]) + 2 * t * (b[1] - c[1]);
            const tl = Math.hypot(tx, ty) || 1;
            const u = (seg * 7 + s) / 14;
            const knuckle = 1 + 0.16 * Math.sin(u * Math.PI * 2.4);
            const hw = wBase * (0.26 + 0.74 * Math.cos(u * Math.PI * 0.45)) * knuckle * 0.5 * wMul;
            samples.push({ x: x + ox, y: y + oy, nx: -ty / tl, ny: tx / tl, hw });
          }
        }
        ctx.beginPath();
        for (let i = 0; i < samples.length; i++) {
          const s = samples[i];
          if (i === 0) ctx.moveTo(s.x + s.nx * s.hw, s.y + s.ny * s.hw);
          else ctx.lineTo(s.x + s.nx * s.hw, s.y + s.ny * s.hw);
        }
        const last = samples[samples.length - 1];
        ctx.quadraticCurveTo(last.x + (p2[0] - c2[0]) * 0.14, last.y + (p2[1] - c2[1]) * 0.14, last.x - last.nx * last.hw, last.y - last.ny * last.hw);
        for (let i = samples.length - 2; i >= 0; i--) {
          const s = samples[i];
          ctx.lineTo(s.x - s.nx * s.hw, s.y - s.ny * s.hw);
        }
        ctx.closePath();
      };
      if (!silhouetteOnly) {
        ctx.fillStyle = 'rgba(8, 24, 18, 0.28)';
        trace(2, 6, 1.08);
        ctx.fill();
      }
      const rg = ctx.createLinearGradient(p0[0], p0[1], p2[0], p2[1]);
      if (propSil) { rg.addColorStop(0, DOMAIN_INK); rg.addColorStop(1, DOMAIN_INK); }
      else { rg.addColorStop(0, '#3a322a'); rg.addColorStop(0.55, '#4b4236'); rg.addColorStop(0.88, '#384436'); rg.addColorStop(1, 'rgba(42, 68, 52, 0.22)'); }
      ctx.fillStyle = rg;
      trace(0, 0, 1.0);
      ctx.fill();
      if (!propSil) {
        ctx.strokeStyle = 'rgba(22, 18, 14, 0.45)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
        const mg = ctx.createLinearGradient(p0[0], p0[1] - 4, p2[0], p2[1]);
        mg.addColorStop(0, `rgba(60, 138, 86, ${(0.58 * mossBias).toFixed(3)})`);
        mg.addColorStop(1, 'rgba(74, 152, 94, 0)');
        ctx.fillStyle = mg;
        trace(-1, -3, 0.46);
        ctx.fill();
      }
    };

    // 非对称 4 股抱地老根（左两股紧抱古石阶与岩脚，右两股短探向泉眼与根坛，彻底打破左右对称！）
    const asymRoots = [
      { pts: [[-102,  -8], [-142,  20], [-164,  48], [-186,  62], [-204,  58]], w: 30, moss: 1.0 },
      { pts: [[ -68,  22], [ -96,  48], [-118,  76], [-136,  94], [-152, 108]], w: 25, moss: 0.92 },
      { pts: [[ 104,  -6], [ 146,   8], [ 182,  16], [ 210,  26], [ 232,  24]], w: 28, moss: 0.88 },
      { pts: [[  78,  20], [ 108,  42], [ 132,  64], [ 152,  76], [ 168,  84]], w: 24, moss: 0.85 },
    ];
    for (let i = 0; i < asymRoots.length; i++) {
      drawOrganicRoot(asymRoots[i].pts, asymRoots[i].w, asymRoots[i].moss);
    }

    if (!propSil) {
      // 5) 树干枯笔皴纹 + 苍绿缠干老藤
      ctx.strokeStyle = 'rgba(20, 17, 14, 0.42)';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      for (const [xb, xm, xt] of [[-96, -118, -168], [-44, -68, -108], [32, 14, -22], [84, 58, 34]]) {
        ctx.beginPath(); ctx.moveTo(xb, 20); ctx.quadraticCurveTo(xm, -165, xt, -420); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(42, 108, 68, 0.62)';
      ctx.lineWidth = 3.0;
      ctx.beginPath(); ctx.moveTo(-116, -24); ctx.bezierCurveTo(-48, -98, 44, -152, 86, -248); ctx.stroke();

      // 6) 右前斜藏树洞圣穴（柔金翡翠微光 + 轻盈气根须）
      const cavG = ctx.createRadialGradient(8, -2, 6, 6, 2, 60);
      cavG.addColorStop(0, `rgba(255, 240, 176, ${(0.64 * pulse).toFixed(3)})`);
      cavG.addColorStop(0.42, 'rgba(68, 168, 150, 0.62)');
      cavG.addColorStop(0.82, 'rgba(16, 44, 40, 0.88)');
      cavG.addColorStop(1, 'rgba(12, 24, 22, 0.94)');
      ctx.fillStyle = cavG;
      ctx.beginPath();
      ctx.moveTo(-42, 30);
      ctx.bezierCurveTo(-36, -22, -16, -54, 8, -58);
      ctx.bezierCurveTo(32, -52, 48, -22, 52, 28);
      ctx.quadraticCurveTo(8, 36, -42, 30);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(54, 72, 52, 0.72)';
      ctx.lineWidth = 1.25;
      for (const [vx, vy, vl] of [[-18, -42, 24], [-4, -54, 28], [10, -56, 20], [24, -46, 26], [36, -34, 18]]) {
        ctx.beginPath();
        ctx.moveTo(vx, vy);
        ctx.quadraticCurveTo(vx + sway * 0.2, vy + vl * 0.55, vx + sway * 0.35, vy + vl);
        ctx.stroke();
      }

      // 7) 树皮暗缝阶梯幽蓝荧光木耳（只藏于左侧背阴面！）
      for (const [fx, fy, fr] of [[-130, -82, 14], [-142, -138, 11], [-152, -196, 12], [-112, -32, 9]]) {
        const bg = ctx.createRadialGradient(fx, fy, 2, fx, fy, fr * 2.1);
        bg.addColorStop(0, `rgba(92, 234, 255, ${(0.36 * pulse).toFixed(3)})`);
        bg.addColorStop(1, 'rgba(42, 168, 224, 0)');
        ctx.fillStyle = bg;
        ctx.beginPath(); ctx.arc(fx, fy, fr * 2.1, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(96, 234, 255, ${(0.84 * pulse).toFixed(3)})`;
        ctx.beginPath(); ctx.ellipse(fx, fy, fr, fr * 0.42, -0.15, 0, Math.PI * 2); ctx.fill();
      }

      // 8) 马远「探崖斜枝」：自树干高处向东南天空大幅横探的苍劲主横枝 + 直接垂落的紫白/淡金花藤！
      //    彻底替代地上孤立花藤杆，让紫金花瀑轻盈飘拂在画面上空！
      ctx.save();
      const boughG = ctx.createLinearGradient(25, -245, 425, -185);
      boughG.addColorStop(0, '#362e27');
      boughG.addColorStop(0.65, '#463c33');
      boughG.addColorStop(1, '#322b24');
      ctx.strokeStyle = boughG;
      ctx.lineCap = 'round';
      // 粗主横枝（渐细微曲向右上方探出 410px！）
      ctx.lineWidth = 22;
      ctx.beginPath(); ctx.moveTo(42, -238); ctx.quadraticCurveTo(165, -264, 275, -242); ctx.stroke();
      ctx.lineWidth = 13;
      ctx.beginPath(); ctx.moveTo(268, -243); ctx.quadraticCurveTo(352, -228, 418, -206); ctx.stroke();
      // 向上分杈细枝
      ctx.lineWidth = 7.5;
      ctx.beginPath(); ctx.moveTo(195, -252); ctx.quadraticCurveTo(255, -296, 336, -304); ctx.stroke();

      // 直接自横枝底缘垂挂的 9 缕疏密错落紫白 + 淡金垂瀑花藤！
      const boughWisteria = [
        { x: 118, y0: -248, len: 122, w: 6.5, gold: false },
        { x: 146, y0: -254, len: 152, w: 7.5, gold: false },
        { x: 174, y0: -256, len: 108, w: 5.5, gold: true },
        { x: 218, y0: -252, len: 164, w: 8.0, gold: true },
        { x: 246, y0: -248, len: 126, w: 6.0, gold: true },
        { x: 294, y0: -238, len: 146, w: 7.2, gold: false },
        { x: 320, y0: -232, len: 114, w: 5.8, gold: false },
        { x: 364, y0: -220, len: 132, w: 6.4, gold: true },
        { x: 394, y0: -212, len:  92, w: 5.0, gold: false },
      ];
      for (let i = 0; i < boughWisteria.length; i++) {
        const ws = boughWisteria[i];
        const swW = sway * (0.72 + (i % 3) * 0.24);
        const ex = ws.x + swW, ey = ws.y0 + ws.len;
        const wg = ctx.createLinearGradient(ws.x, ws.y0, ex, ey);
        if (ws.gold) {
          wg.addColorStop(0, 'rgba(232, 194, 88, 0.72)');
          wg.addColorStop(0.55, 'rgba(252, 234, 148, 0.48)');
          wg.addColorStop(1, 'rgba(255, 248, 214, 0)');
        } else {
          wg.addColorStop(0, 'rgba(146, 108, 198, 0.72)');
          wg.addColorStop(0.55, 'rgba(208, 180, 246, 0.48)');
          wg.addColorStop(1, 'rgba(244, 236, 255, 0)');
        }
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.moveTo(ws.x - ws.w * 0.72, ws.y0);
        ctx.quadraticCurveTo(ws.x + swW * 0.46 - ws.w * 0.48, ws.y0 + ws.len * 0.55, ex, ey);
        ctx.quadraticCurveTo(ws.x + swW * 0.46 + ws.w * 0.48, ws.y0 + ws.len * 0.55, ws.x + ws.w * 0.72, ws.y0);
        ctx.closePath();
        ctx.fill();
        // 细碎轻盈水墨点瓣（上密下疏）
        const dots = Math.floor(ws.len / 14);
        for (let d = 0; d < dots; d++) {
          const u = d / dots;
          const bx = ws.x + swW * u * u + Math.sin(d * 2.5 + i) * (1 - u) * 3.0;
          const by = ws.y0 + ws.len * u;
          const al = (1 - u * 0.75) * 0.80;
          ctx.fillStyle = ws.gold ? `rgba(255, 242, 182, ${al.toFixed(3)})` : `rgba(236, 222, 255, ${al.toFixed(3)})`;
          ctx.beginPath(); ctx.ellipse(bx, by, (1 - u * 0.55) * 3.6, (1 - u * 0.55) * 2.0, d * 0.5, 0, Math.PI * 2); ctx.fill();
        }
      }

      // 横枝上方的轻盈没骨苍翠叶云（不糊死，透出横枝骨架与留白！）
      const boughClouds = [
        { x: -160, y: -335, rx: 165, ry: 62, col: 'rgba(20, 68, 52, 0.74)' },
        { x:   20, y: -355, rx: 185, ry: 64, col: 'rgba(28, 84, 62, 0.68)' },
        { x:  185, y: -292, rx: 132, ry: 42, col: 'rgba(42, 108, 76, 0.58)' },
        { x:  325, y: -268, rx: 112, ry: 36, col: 'rgba(58, 134, 92, 0.48)' },
      ];
      for (const tc of boughClouds) {
        const cg = ctx.createRadialGradient(tc.x + sway * 0.45, tc.y, tc.rx * 0.14, tc.x + sway * 0.45, tc.y, tc.rx);
        cg.addColorStop(0, tc.col);
        cg.addColorStop(0.72, tc.col);
        cg.addColorStop(1, 'rgba(32, 92, 68, 0)');
        ctx.fillStyle = cg;
        ctx.beginPath(); ctx.ellipse(tc.x + sway * 0.45, tc.y, tc.rx, tc.ry, -0.06, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  } else if (p.type === 'spore_pod') {
    // Phase E1-R4.5b 优先渲染离线没骨「皱褶剧毒孢囊丛」（告别亮面绿玻璃球！保留微幅呼吸脉动提示可交互引爆）
    const sc = p.scale || 1.0;
    const intact = p.intact !== false;
    const spSp = intact && !propSil && sprites ? sprites.getRainforestSporePod?.(variantHash % 2) : null;
    if (spSp && spSp.canvas) {
      const pulse = 1 + 0.036 * Math.sin(time * 3.1 + seed * 2.1);
      ctx.save();
      const drawSc = sc * 0.96;
      ctx.scale(flipSign * drawSc * pulse, drawSc * (2 - pulse));
      ctx.drawImage(spSp.canvas, -spSp.ax, -spSp.ay);
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.scale(sc, sc);
    if (!silhouetteOnly) {
      ctx.fillStyle = 'rgba(14, 34, 24, 0.30)';
      ctx.beginPath(); ctx.ellipse(2, 5, 24, 9, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = propSil ? DOMAIN_INK : '#2b3e36';
    ctx.strokeStyle = INK_LINE;
    ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.ellipse(0, 2, 18, 7.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    if (intact) {
      const pulse = 1 + 0.065 * Math.sin(time * 3.6 + seed * 2.1);
      ctx.save();
      ctx.scale(pulse, 2 - pulse);
      if (!silhouetteOnly) {
        const mg = ctx.createRadialGradient(0, -16, 4, 0, -16, 36);
        mg.addColorStop(0, 'rgba(92, 232, 152, 0.34)');
        mg.addColorStop(0.55, 'rgba(66, 178, 126, 0.14)');
        mg.addColorStop(1, 'rgba(66, 178, 126, 0)');
        ctx.fillStyle = mg;
        ctx.beginPath(); ctx.arc(0, -16, 36, 0, Math.PI * 2); ctx.fill();
      }
      const sg = ctx.createRadialGradient(-4, -22, 3, 0, -15, 22);
      if (propSil) {
        sg.addColorStop(0, DOMAIN_INK); sg.addColorStop(1, DOMAIN_INK);
      } else {
        sg.addColorStop(0, '#88f0a8');
        sg.addColorStop(0.45, '#3b7e5e');
        sg.addColorStop(0.85, '#3e2d48');
        sg.addColorStop(1, '#201828');
      }
      ctx.fillStyle = sg;
      ctx.strokeStyle = '#141e18';
      ctx.lineWidth = 1.45;
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.bezierCurveTo(-22, -12, -16, -32, 0, -34);
      ctx.bezierCurveTo(16, -32, 22, -12, 12, 0);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      if (!propSil) {
        ctx.fillStyle = 'rgba(176, 255, 206, 0.78)';
        ctx.beginPath(); ctx.arc(-6, -20, 2.6, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(7, -14, 2.2, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(1, -26, 1.8, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    } else if (!propSil) {
      const regrowRatio = p.regrows && p.regrowTimer > 0 ? clamp(1 - p.regrowTimer / 18, 0, 1) : 0;
      ctx.fillStyle = '#2d3a36';
      ctx.beginPath(); ctx.ellipse(0, -1, 13, 4.5, 0, 0, Math.PI * 2); ctx.fill();
      if (regrowRatio > 0.25) {
        const budR = 4 + regrowRatio * 7;
        ctx.fillStyle = 'rgba(84, 212, 146, 0.75)';
        ctx.beginPath(); ctx.arc(0, -budR * 0.6, budR, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  } else if (p.type === 'vine_rock') {
    // Phase E1-R2 苍翠雨林「藤缚悬石」（粗藤高吊青苔巨石，地面留暗影，斩断悬藤即轰然砸落震晕下方敌兵！）
    const sc = p.scale || 1.0;
    const dropped = Boolean(p.dropped || (p.hp != null && p.hp <= 0));
    const dropT = clamp(p.dropT || (dropped ? 1 : 0), 0, 1);
    const swing = dropped ? 0 : Math.sin(time * 1.9 + seed) * 5.0 * Math.max(0.7, windGust * 0.55);
    ctx.save();
    ctx.scale(sc, sc);
    if (!silhouetteOnly) {
      ctx.fillStyle = `rgba(12, 28, 22, ${(0.24 + dropT * 0.18).toFixed(3)})`;
      ctx.beginPath(); ctx.ellipse(0, 5, 26 + dropT * 10, 10 + dropT * 4, 0, 0, Math.PI * 2); ctx.fill();
    }
    const rockY = -74 * (1 - dropT * dropT);
    const rockX = swing * (1 - dropT);
    if (!dropped) {
      ctx.strokeStyle = propSil ? DOMAIN_INK : '#3e3328';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-26, 4); ctx.lineTo(-18, -112); ctx.lineTo(14, -116); ctx.stroke();
      ctx.strokeStyle = propSil ? DOMAIN_INK : '#3f8a54';
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(4, -114); ctx.quadraticCurveTo(rockX * 0.5, -94, rockX, rockY - 18); ctx.stroke();
      if (!propSil) {
        ctx.fillStyle = '#9cf0a8';
        ctx.beginPath(); ctx.arc(rockX * 0.5 + 1, -96, 3.2, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.save();
    ctx.translate(rockX, rockY);
    const rg = ctx.createLinearGradient(-20, -24, 22, 16);
    if (propSil) {
      rg.addColorStop(0, DOMAIN_INK); rg.addColorStop(1, DOMAIN_INK);
    } else {
      rg.addColorStop(0, '#5a6e66');
      rg.addColorStop(0.55, '#344642');
      rg.addColorStop(1, '#1d2826');
    }
    ctx.fillStyle = rg;
    ctx.strokeStyle = INK_LINE;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-22, 6); ctx.lineTo(-18, -14); ctx.lineTo(-2, -22); ctx.lineTo(18, -12); ctx.lineTo(22, 8); ctx.lineTo(6, 16); ctx.lineTo(-14, 14);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    if (!propSil) {
      ctx.strokeStyle = 'rgba(66, 146, 86, 0.85)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-16, -6); ctx.quadraticCurveTo(0, 4, 17, -4);
      ctx.moveTo(-6, -20); ctx.quadraticCurveTo(2, 0, -4, 14);
      ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
  } else if (p.type === 'bamboo_chime') {
    // Phase E1-R2 苍翠雨林「鸣竹风铃」（替代沙漠战鼓！空心青竹挂架，斩断即静音失效并震慑守卫！）
    const sc = p.scale || 1.0;
    const intact = (p.hp ?? 18) > 0;
    const sway = Math.sin(time * 2.8 + seed) * 0.14 * Math.max(0.7, windGust * 0.65);
    const sh = (p.shake || 0) > 0 ? Math.sin(time * 48) * 3.5 : 0;
    ctx.save();
    ctx.scale(sc, sc);
    ctx.translate(sh, 0);
    if (!silhouetteOnly) {
      ctx.fillStyle = 'rgba(12, 30, 22, 0.28)';
      ctx.beginPath(); ctx.ellipse(0, 5, 28, 9, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = propSil ? DOMAIN_INK : '#3d6e4a';
    ctx.lineWidth = 4.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-22, 4); ctx.lineTo(-15, -56);
    ctx.moveTo(22, 4);  ctx.lineTo(15, -56);
    ctx.moveTo(-22, -52); ctx.lineTo(22, -52);
    ctx.stroke();
    if (!propSil) {
      ctx.strokeStyle = '#182b1e';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    if (intact) {
      const tubes = [
        { ox: -10, len: 26, col: '#6cb87a' },
        { ox:   0, len: 34, col: '#84cc8c' },
        { ox:  10, len: 22, col: '#5aa66c' },
      ];
      for (let i = 0; i < tubes.length; i++) {
        const tb = tubes[i];
        ctx.save();
        ctx.translate(tb.ox, -52);
        ctx.rotate(sway * (i === 1 ? 1.25 : 0.9));
        ctx.strokeStyle = '#c8c098';
        ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 8); ctx.stroke();
        ctx.fillStyle = propSil ? DOMAIN_INK : tb.col;
        ctx.strokeStyle = INK_LINE;
        ctx.lineWidth = 1.25;
        ctx.beginPath(); ctx.roundRect(-3.2, 8, 6.4, tb.len, 2); ctx.fill(); ctx.stroke();
        if (!propSil && i === 1) {
          ctx.fillStyle = '#c8483c';
          ctx.fillRect(-2.4, 8 + tb.len + 3, 4.8, 9);
        }
        ctx.restore();
      }
    } else if (!propSil) {
      ctx.fillStyle = '#5a9c68';
      ctx.strokeStyle = INK_LINE;
      ctx.lineWidth = 1.1;
      for (const [bx, by, rot] of [[-12, 2, 0.3], [4, 4, -0.45], [14, 1, 0.8]]) {
        ctx.save(); ctx.translate(bx, by); ctx.rotate(rot);
        ctx.fillRect(-8, -2.2, 16, 4.4); ctx.strokeRect(-8, -2.2, 16, 4.4);
        ctx.restore();
      }
    }
    ctx.restore();
  } else if (p.type === 'rainforest_lotus') {
    // Phase E1 精修「碧潭睡莲泉洼」：自带深碧林间水洼与青苔岸石，使睡莲自然浮水而非贴在干草上！
    const sc = p.scale || 1.0;
    const bob = Math.sin(time * 2.0 + seed) * 1.4;
    ctx.save();
    ctx.scale(sc, sc);
    if (!silhouetteOnly) {
      if (p.inTrueWater) {
        // Phase E1-R4.1 真水浮莲模式：零假水洼贴纸！仅绘荷叶水下淡影与清透涟漪双环！
        ctx.fillStyle = 'rgba(10, 48, 46, 0.24)';
        ctx.beginPath(); ctx.ellipse(1, 5, 29, 12, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(218, 254, 248, 0.42)';
        ctx.lineWidth = 1.1;
        const rRip = 29 + Math.sin(time * 1.6 + seed) * 3.0;
        ctx.beginPath(); ctx.ellipse(0, 2, rRip, rRip * 0.40, 0, 0, Math.PI * 2); ctx.stroke();
      } else {
        // 兼容未迁移亚区的自带泉洼模式
        const poolG = ctx.createRadialGradient(-2, 2, 6, 0, 3, 44);
        poolG.addColorStop(0, 'rgba(24, 98, 96, 0.84)');
        poolG.addColorStop(0.58, 'rgba(34, 122, 114, 0.66)');
        poolG.addColorStop(0.84, 'rgba(42, 104, 84, 0.32)');
        poolG.addColorStop(1, 'rgba(42, 104, 84, 0)');
        ctx.fillStyle = poolG;
        ctx.beginPath(); ctx.ellipse(0, 3, 44, 19, -0.06, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#384c45';
        ctx.strokeStyle = 'rgba(18, 30, 26, 0.72)';
        ctx.lineWidth = 1.0;
        ctx.beginPath(); ctx.ellipse(-30, 10, 6.5, 3.6, 0.15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(29, -4, 5.2, 2.9, -0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = 'rgba(202, 246, 240, 0.36)';
        ctx.lineWidth = 1.05;
        ctx.beginPath(); ctx.ellipse(0, 2, 28 + Math.sin(time * 1.5 + seed) * 2.5, 11, 0, 0, Math.PI * 2); ctx.stroke();
      }
    }
    ctx.translate(0, bob);
    const pads = [
      { ox: -15, oy: 2, rx: 14, ry: 7.2, notch: 0.4, col: '#246648' },
      { ox:  14, oy: 4, rx: 12, ry: 6.2, notch: 2.3, col: '#2d7a55' },
      { ox:  -1, oy: -4, rx: 15, ry: 7.8, notch: 4.5, col: '#3a9063' },
    ];
    for (let i = 0; i < pads.length; i++) {
      const pd = pads[i];
      ctx.fillStyle = propSil ? DOMAIN_INK : pd.col;
      ctx.strokeStyle = propSil ? DOMAIN_INK : 'rgba(16, 44, 32, 0.72)';
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.ellipse(pd.ox, pd.oy, pd.rx, pd.ry, 0, pd.notch + 0.35, pd.notch + Math.PI * 2 - 0.25);
      ctx.lineTo(pd.ox, pd.oy);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
    const petalCols = propSil ? [DOMAIN_INK, DOMAIN_INK] : ['#f2c2cc', '#fff4f6'];
    for (let layer = 0; layer < 2; layer++) {
      const cnt = layer === 0 ? 7 : 5;
      const rLen = layer === 0 ? 11.2 : 7.8;
      ctx.fillStyle = petalCols[layer];
      ctx.strokeStyle = propSil ? DOMAIN_INK : 'rgba(128, 66, 78, 0.55)';
      ctx.lineWidth = 0.85;
      for (let k = 0; k < cnt; k++) {
        const a = (k / cnt) * Math.PI * 2 + layer * 0.4;
        ctx.save();
        ctx.translate(-1, -7);
        ctx.rotate(a);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(rLen * 0.5, -3.1, rLen, 0);
        ctx.quadraticCurveTo(rLen * 0.5, 3.1, 0, 0);
        ctx.closePath();
        ctx.fill();
        if (!propSil) ctx.stroke();
        ctx.restore();
      }
    }
    if (!propSil) {
      ctx.fillStyle = '#f4cf58';
      ctx.beginPath(); ctx.arc(-1, -7, 2.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  } else if (p.type === 'rainforest_banyan') {
    // Phase E1-R4.1c 优先渲染离线精绘「虬曲垂藤古榕」（双绞盘根树干 + 宋元解索皴树皮 + 310笔青绿混点叶！）
    const sc = p.scale || 1.0;
    const banSp = !propSil && sprites ? sprites.getRainforestBanyan?.(variantHash % 3) : null;
    if (banSp && banSp.canvas) {
      const windTilt = Math.sin(time * 1.35 + seed) * 0.013 * Math.max(0.6, Math.min(2.0, windGust || 1.0));
      const heroBehind = Boolean(Number.isFinite(heroX) && Number.isFinite(heroY) && heroY < p.y + 8 && heroY > p.y - 175 * sc && Math.abs(heroX - p.x) < 96 * sc);
      ctx.save();
      if (heroBehind) ctx.globalAlpha = 0.54;
      const drawSc = sc * 0.88;
      ctx.transform(flipSign * drawSc, 0, windTilt, drawSc, 0, 0);
      ctx.drawImage(banSp.canvas, -banSp.ax, -banSp.ay);
      ctx.restore();
      return;
    }
    const sway = Math.sin(time * 1.5 + seed) * 3.8 * Math.max(0.7, windGust * 0.6);
    const lean = ((hashProp(seed * 17.3) - 0.5) * 14);
    ctx.save();
    ctx.scale(flipSign * sc, sc);

    // 1) 柔和斑驳树荫落地影
    if (!silhouetteOnly) {
      const shG = ctx.createRadialGradient(lean * 0.4 + 6, 6, 12, lean * 0.4 + 6, 6, 78);
      shG.addColorStop(0, 'rgba(12, 30, 22, 0.34)');
      shG.addColorStop(0.65, 'rgba(14, 34, 24, 0.16)');
      shG.addColorStop(1, 'rgba(14, 34, 24, 0)');
      ctx.fillStyle = shG;
      ctx.beginPath(); ctx.ellipse(lean * 0.4 + 6, 6, 78, 24, 0, 0, Math.PI * 2); ctx.fill();
    }

    // 2) 非对称盘错板根与虬曲树干 + 三股斜伸粗枝（左低右高错落，展现国画古木章法！）
    const barkG = ctx.createLinearGradient(-28, -96, 32, 10);
    if (propSil) {
      barkG.addColorStop(0, DOMAIN_INK); barkG.addColorStop(1, DOMAIN_INK);
    } else {
      barkG.addColorStop(0, '#50473c');
      barkG.addColorStop(0.55, '#342e27');
      barkG.addColorStop(1, '#1f1c18');
    }
    ctx.fillStyle = barkG;
    ctx.strokeStyle = INK_LINE;
    ctx.lineWidth = 1.6;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-36, 9);
    ctx.quadraticCurveTo(-18, -6, -15, -36);
    ctx.quadraticCurveTo(-14, -58, -42 + lean * 0.4, -76);
    ctx.lineTo(-34 + lean * 0.4, -84);
    ctx.quadraticCurveTo(-14, -68, -6 + lean * 0.5, -94);
    ctx.lineTo(6 + lean * 0.5, -96);
    ctx.quadraticCurveTo(12, -74, 42 + lean * 0.6, -86);
    ctx.lineTo(48 + lean * 0.6, -77);
    ctx.quadraticCurveTo(22, -62, 14, -44);
    ctx.quadraticCurveTo(17, -14, 34, 8);
    ctx.quadraticCurveTo(16, 1, 9, 10);
    ctx.quadraticCurveTo(-2, -2, -10, 11);
    ctx.quadraticCurveTo(-20, 2, -36, 9);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // 树皮皴擦纹理 + 树根青苔点染
    if (!propSil) {
      ctx.strokeStyle = 'rgba(20, 18, 15, 0.55)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-6, -12); ctx.quadraticCurveTo(-4, -38, -14, -64);
      ctx.moveTo(5, -6);   ctx.quadraticCurveTo(8, -32, 18, -62);
      ctx.stroke();
      ctx.fillStyle = 'rgba(66, 134, 86, 0.56)';
      ctx.beginPath(); ctx.ellipse(-18, 3, 11, 4.2, -0.18, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(16, 4, 9, 3.6, 0.22, 0, Math.PI * 2); ctx.fill();
    }

    // 3) 垂地气根藤蔓（7 缕长短错落，几缕扎入苔地、几缕随风轻曳）
    if (!propSil) {
      const vines = [
        { x: -46, y0: -76, len: 74, w: 1.5 },
        { x: -34, y0: -80, len: 56, w: 1.1 },
        { x: -24, y0: -72, len: 68, w: 1.3 },
        { x:  22, y0: -78, len: 62, w: 1.2 },
        { x:  34, y0: -82, len: 76, w: 1.5 },
        { x:  48, y0: -78, len: 52, w: 1.0 },
      ];
      for (let v = 0; v < vines.length; v++) {
        const vn = vines[v];
        const vx = vn.x + lean * 0.45;
        ctx.strokeStyle = v % 2 === 0 ? 'rgba(48, 66, 46, 0.78)' : 'rgba(68, 92, 62, 0.62)';
        ctx.lineWidth = vn.w;
        ctx.beginPath();
        ctx.moveTo(vx, vn.y0);
        ctx.quadraticCurveTo(vx + sway * 0.55, vn.y0 + vn.len * 0.55, vx + sway * (0.8 + (v % 3) * 0.18), vn.y0 + vn.len);
        ctx.stroke();
      }
    }

    // 3.5) 智能树冠穿透：主角步入巨榕树冠阴影后方时平滑淡出树冠，既保留遮天密林包裹感又绝不遮挡立回读招！
    const heroBehindCanopy = Boolean(
      !propSil && Number.isFinite(heroX) && Number.isFinite(heroY)
      && heroY < p.y + 8 && heroY > p.y - 165 * sc && Math.abs(heroX - p.x) < 92 * sc,
    );
    ctx.save();
    if (heroBehindCanopy) ctx.globalAlpha = 0.38;

    // 4) 破墨写意树冠（用多叶波浪锯齿云团取代圆滑椭圆！6 组错落高矮枝簇 + 墨点攒叶！）
    const drawInkCanopyCloud = (cx0, cy0, rx, ry, col, outlineA, seedOff) => {
      const lobes = 11;
      ctx.fillStyle = propSil ? DOMAIN_INK : col;
      ctx.beginPath();
      for (let k = 0; k <= lobes; k++) {
        const a = (k / lobes) * Math.PI * 2;
        const wob = 0.80 + 0.24 * Math.sin(a * 3.0 + seedOff) + 0.12 * Math.cos(a * 5.0 - seedOff * 1.4);
        const px = cx0 + Math.cos(a) * rx * wob;
        const py = cy0 + Math.sin(a) * ry * wob;
        if (k === 0) ctx.moveTo(px, py);
        else {
          const pa = ((k - 0.5) / lobes) * Math.PI * 2;
          const pwob = 0.96 + 0.20 * Math.sin(pa * 3.0 + seedOff + 0.6);
          ctx.quadraticCurveTo(cx0 + Math.cos(pa) * rx * pwob, cy0 + Math.sin(pa) * ry * pwob, px, py);
        }
      }
      ctx.closePath();
      ctx.fill();
      if (!propSil && outlineA > 0) {
        ctx.strokeStyle = `rgba(16, 40, 30, ${(outlineA * 0.42).toFixed(3)})`;
        ctx.lineWidth = 0.95;
        ctx.stroke();
      }
    };

    const swC = sway * 0.48;
    const clusters = [
      { ox: -48, oy: -82,  rx: 34, ry: 20, col: '#183f2f', oa: 0.62, s: 1.1 },
      { ox:  46, oy: -86,  rx: 36, ry: 21, col: '#1b4534', oa: 0.60, s: 2.3 },
      { ox:  -6, oy: -102, rx: 46, ry: 26, col: '#245b42', oa: 0.55, s: 3.7 },
      { ox: -30, oy: -106, rx: 30, ry: 18, col: '#317252', oa: 0.35, s: 4.9 },
      { ox:  26, oy: -112, rx: 32, ry: 19, col: '#3a7e5a', oa: 0.35, s: 6.1 },
      { ox:   4, oy: -120, rx: 28, ry: 15, col: '#589d6d', oa: 0.00, s: 7.4 },
      { ox: -18, oy: -118, rx: 18, ry: 10, col: '#7ec088', oa: 0.00, s: 8.6 },
    ];
    for (let i = 0; i < clusters.length; i++) {
      const cl = clusters[i];
      drawInkCanopyCloud(cl.ox + lean * 0.55 + swC, cl.oy, cl.rx, cl.ry, cl.col, cl.oa, cl.s + seed);
    }

    // 5) 宋元「米点皴」攒叶墨点（破开平涂感，一眼手绘国画气息！）
    if (!propSil) {
      for (let d = 0; d < 18; d++) {
        const ang = hashProp(seed + d * 13.7) * Math.PI * 2;
        const rad = 14 + hashProp(seed + d * 29.1) * 52;
        const dx = Math.cos(ang) * rad + lean * 0.5 + swC;
        const dy = -102 + Math.sin(ang) * rad * 0.44;
        ctx.fillStyle = d % 3 === 0 ? 'rgba(16, 46, 34, 0.58)' : (d % 3 === 1 ? 'rgba(132, 198, 134, 0.46)' : 'rgba(38, 96, 66, 0.52)');
        ctx.beginPath();
        ctx.ellipse(dx, dy, 4.5 + (d % 3) * 1.4, 2.2 + (d % 2) * 0.9, ang * 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore(); // end canopy fade
    ctx.restore();
  } else if (p.type === 'canopy_giant') {
    // Phase E1-R4.1c 优先渲染离线精绘「高耸雨林望天树」（S弯苍灰巨干 + 解索皴裂纹 + 螺旋绿藤 + 300笔双层伞冠！）
    const sc = p.scale || 1.0;
    const cgSp = !propSil && sprites ? sprites.getRainforestCanopyGiant?.(variantHash % 2) : null;
    if (cgSp && cgSp.canvas) {
      const windTilt = Math.sin(time * 1.2 + seed) * 0.012 * Math.max(0.6, Math.min(2.0, windGust || 1.0));
      const heroBehind = Boolean(Number.isFinite(heroX) && Number.isFinite(heroY) && heroY < p.y + 10 && heroY > p.y - 245 * sc && Math.abs(heroX - p.x) < 108 * sc);
      ctx.save();
      if (heroBehind) ctx.globalAlpha = 0.52;
      const drawSc = sc * 0.86;
      ctx.transform(flipSign * drawSc, 0, windTilt, drawSc, 0, 0);
      ctx.drawImage(cgSp.canvas, -cgSp.ax, -cgSp.ay);
      ctx.restore();
      return;
    }
    const sway = Math.sin(time * 1.3 + seed) * 4.4 * Math.max(0.7, windGust * 0.6);
    const lean = (hashProp(seed * 23.1) - 0.5) * 16;
    ctx.save();
    ctx.scale(flipSign * sc, sc);
    if (!silhouetteOnly) {
      const shG = ctx.createRadialGradient(lean * 0.4 + 8, 7, 14, lean * 0.4 + 8, 7, 90);
      shG.addColorStop(0, 'rgba(10, 28, 22, 0.36)');
      shG.addColorStop(0.65, 'rgba(12, 32, 24, 0.16)');
      shG.addColorStop(1, 'rgba(12, 32, 24, 0)');
      ctx.fillStyle = shG;
      ctx.beginPath(); ctx.ellipse(lean * 0.4 + 8, 7, 90, 28, 0, 0, Math.PI * 2); ctx.fill();
    }
    // 挺拔微弯望天巨干（高 165 px，气势远高于普通灌木）
    const tg = ctx.createLinearGradient(-24, -155, 24, 10);
    if (propSil) {
      tg.addColorStop(0, DOMAIN_INK); tg.addColorStop(1, DOMAIN_INK);
    } else {
      tg.addColorStop(0, '#5a5c52');
      tg.addColorStop(0.5, '#3b3e36');
      tg.addColorStop(1, '#222621');
    }
    ctx.fillStyle = tg;
    ctx.strokeStyle = INK_LINE;
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    ctx.moveTo(-34, 10);
    ctx.quadraticCurveTo(-16, -8, -13, -48);
    ctx.quadraticCurveTo(-11, -104, -16 + lean * 0.5, -144);
    ctx.lineTo(-42 + lean * 0.6, -154);
    ctx.lineTo(-36 + lean * 0.6, -162);
    ctx.quadraticCurveTo(-6 + lean * 0.6, -148, 4 + lean * 0.7, -166);
    ctx.lineTo(14 + lean * 0.7, -164);
    ctx.quadraticCurveTo(18 + lean * 0.6, -146, 44 + lean * 0.8, -156);
    ctx.lineTo(48 + lean * 0.8, -146);
    ctx.quadraticCurveTo(18 + lean * 0.5, -132, 13, -84);
    ctx.quadraticCurveTo(15, -20, 32, 9);
    ctx.quadraticCurveTo(10, 1, 2, 11);
    ctx.quadraticCurveTo(-12, 2, -34, 10);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    if (!propSil) {
      // 缠干螺旋绿藤
      ctx.strokeStyle = 'rgba(54, 128, 76, 0.76)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-12, -16);
      ctx.bezierCurveTo(16, -42, -16, -78, 12 + lean * 0.3, -112);
      ctx.stroke();
      // 树根厚苔
      ctx.fillStyle = 'rgba(64, 142, 88, 0.62)';
      ctx.beginPath(); ctx.ellipse(-16, 4, 13, 4.8, -0.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(15, 5, 11, 4.2, 0.18, 0, Math.PI * 2); ctx.fill();
    }

    const heroUnderGiant = Boolean(
      !propSil && Number.isFinite(heroX) && Number.isFinite(heroY)
      && heroY < p.y + 10 && heroY > p.y - 235 * sc && Math.abs(heroX - p.x) < 108 * sc,
    );
    ctx.save();
    if (heroUnderGiant) ctx.globalAlpha = 0.36;

    const drawGiantCloud = (cx0, cy0, rx, ry, col, oa, so) => {
      const lobes = 12;
      ctx.fillStyle = propSil ? DOMAIN_INK : col;
      ctx.beginPath();
      for (let k = 0; k <= lobes; k++) {
        const a = (k / lobes) * Math.PI * 2;
        const wob = 0.78 + 0.24 * Math.sin(a * 3 + so) + 0.12 * Math.cos(a * 5 - so * 1.3);
        const px = cx0 + Math.cos(a) * rx * wob;
        const py = cy0 + Math.sin(a) * ry * wob;
        if (k === 0) ctx.moveTo(px, py);
        else {
          const pa = ((k - 0.5) / lobes) * Math.PI * 2;
          const pw = 0.96 + 0.18 * Math.sin(pa * 3 + so + 0.5);
          ctx.quadraticCurveTo(cx0 + Math.cos(pa) * rx * pw, cy0 + Math.sin(pa) * ry * pw, px, py);
        }
      }
      ctx.closePath();
      ctx.fill();
      if (!propSil && oa > 0) {
        ctx.strokeStyle = `rgba(14, 38, 28, ${(oa * 0.40).toFixed(3)})`;
        ctx.lineWidth = 0.95;
        ctx.stroke();
      }
    };

    const swG = sway * 0.52;
    const layers = [
      { ox: -56, oy: -152, rx: 38, ry: 20, col: '#163c2d', oa: 0.62, s: 1.4 },
      { ox:  54, oy: -156, rx: 40, ry: 21, col: '#194333', oa: 0.60, s: 2.8 },
      { ox:   0, oy: -172, rx: 56, ry: 27, col: '#225941', oa: 0.54, s: 4.1 },
      { ox: -28, oy: -182, rx: 34, ry: 18, col: '#317654', oa: 0.34, s: 5.5 },
      { ox:  30, oy: -180, rx: 36, ry: 18, col: '#3e8960', oa: 0.30, s: 6.9 },
      { ox:  -4, oy: -194, rx: 32, ry: 15, col: '#62aa75', oa: 0.00, s: 8.2 },
    ];
    for (let i = 0; i < layers.length; i++) {
      const ly = layers[i];
      drawGiantCloud(ly.ox + lean * 0.65 + swG, ly.oy, ly.rx, ly.ry, ly.col, ly.oa, ly.s + seed);
    }
    if (!propSil) {
      for (let d = 0; d < 20; d++) {
        const ang = hashProp(seed + d * 19.3) * Math.PI * 2;
        const rad = 16 + hashProp(seed + d * 31.7) * 62;
        const dx = Math.cos(ang) * rad + lean * 0.65 + swG;
        const dy = -172 + Math.sin(ang) * rad * 0.42;
        ctx.fillStyle = d % 3 === 0 ? 'rgba(14, 42, 30, 0.56)' : (d % 3 === 1 ? 'rgba(148, 214, 146, 0.48)' : 'rgba(34, 92, 62, 0.50)');
        ctx.beginPath(); ctx.ellipse(dx, dy, 5.2, 2.4, ang * 0.3, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
    ctx.restore();
  } else if (p.type === 'fern_cluster') {
    // Phase E1-R4.1d 优先渲染离线没骨写意「翠绿巨蕨丛」（丰润羽叶扇 + 柔墨苔底，告别细刺铁丝星！）
    const sc = p.scale || 1.0;
    const fernSp = !propSil && sprites ? sprites.getRainforestFern?.(variantHash % 3) : null;
    if (fernSp && fernSp.canvas) {
      const heroIn = Boolean(Number.isFinite(heroX) && Number.isFinite(heroY) && Math.hypot(heroX - p.x, (heroY - p.y) * 1.4) < 76 * sc);
      const windTilt = Math.sin(time * 2.0 + seed) * (heroIn ? 0.048 : 0.022) * Math.max(0.6, Math.min(2.0, windGust || 1.0));
      ctx.save();
      const drawSc = sc * 0.96;
      ctx.transform(flipSign * drawSc, 0, windTilt, drawSc, 0, 0);
      ctx.drawImage(fernSp.canvas, -fernSp.ax, -fernSp.ay);
      ctx.restore();
      return;
    }
    const sway = Math.sin(time * 2.2 + seed) * 4.2 * Math.max(0.7, windGust * 0.65);
    const heroIn = Boolean(Number.isFinite(heroX) && Number.isFinite(heroY) && Math.hypot(heroX - p.x, (heroY - p.y) * 1.4) < 76 * sc);
    const partAmt = heroIn ? 0.14 : 0;
    ctx.save();
    ctx.scale(sc, sc);
    if (!silhouetteOnly) {
      ctx.fillStyle = 'rgba(12, 32, 22, 0.28)';
      ctx.beginPath(); ctx.ellipse(0, 4, 46, 15, 0, 0, Math.PI * 2); ctx.fill();
    }
    const frondSpecs = [
      { ang: -2.72 - partAmt, len: 48, col: '#1c4f38' },
      { ang: -2.30 - partAmt, len: 56, col: '#266847' },
      { ang: -1.86 - partAmt * 0.5, len: 60, col: '#317d54' },
      { ang: -1.42 + partAmt * 0.5, len: 58, col: '#3c9260' },
      { ang: -0.96 + partAmt, len: 54, col: '#2a724d' },
      { ang: -0.48 + partAmt, len: 46, col: '#4ca66f' },
      { ang: -2.55, len: 38, col: '#58b478' },
      { ang: -0.70, len: 36, col: '#52aa72' },
    ];
    for (let i = 0; i < frondSpecs.length; i++) {
      const fr = frondSpecs[i];
      const a = fr.ang + sway * 0.011;
      ctx.save();
      ctx.translate((i % 3 - 1) * 9, (i % 2) * 3);
      ctx.rotate(a);
      // 羽状复叶主茎
      ctx.strokeStyle = propSil ? DOMAIN_INK : 'rgba(18, 48, 32, 0.78)';
      ctx.lineWidth = 1.45;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(fr.len * 0.5, -4, fr.len, 2);
      ctx.stroke();
      // 两侧 5 对羽裂小叶
      ctx.fillStyle = propSil ? DOMAIN_INK : fr.col;
      for (let k = 1; k <= 5; k++) {
        const u = k / 5.6;
        const bx = fr.len * u;
        const by = -4 * Math.sin(u * Math.PI);
        const leafW = (1 - u * 0.65) * 11.5;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.quadraticCurveTo(bx + 3.5, by + side * leafW * 0.72, bx + 6.5, by + side * leafW);
          ctx.quadraticCurveTo(bx + 1.5, by + side * leafW * 0.45, bx - 2.0, by);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();
    }
    ctx.restore();
  } else if (p.type === 'monstera_clump') {
    // Phase E1-R4.2c 优先渲染离线没骨写意「龟背竹阔叶丛」（零重黑框卡通感！）
    const sc = p.scale || 1.0;
    const monSp = !propSil && sprites ? sprites.getRainforestMonstera?.(variantHash % 2) : null;
    if (monSp && monSp.canvas) {
      const windTilt = Math.sin(time * 1.85 + seed) * 0.020 * Math.max(0.6, Math.min(2.0, windGust || 1.0));
      ctx.save();
      const drawSc = sc * 0.92;
      ctx.transform(flipSign * drawSc, 0, windTilt, drawSc, 0, 0);
      ctx.drawImage(monSp.canvas, -monSp.ax, -monSp.ay);
      ctx.restore();
      return;
    }
    const sway = Math.sin(time * 1.9 + seed) * 3.2 * Math.max(0.7, windGust * 0.6);
    ctx.save();
    ctx.scale(flipSign * sc, sc);
    if (!silhouetteOnly) {
      ctx.fillStyle = 'rgba(12, 32, 22, 0.26)';
      ctx.beginPath(); ctx.ellipse(2, 4, 34, 11, 0, 0, Math.PI * 2); ctx.fill();
    }
    const leaves = [
      { ox: -18, oy: -18, rot: -0.65, r: 19, col: '#1f5a3f' },
      { ox:  16, oy: -20, rot:  0.55, r: 18, col: '#246646' },
      { ox:  -4, oy: -32, rot: -0.10, r: 22, col: '#2e7d54' },
      { ox:  14, oy: -30, rot:  0.32, r: 16, col: '#429665' },
      { ox: -15, oy: -28, rot: -0.35, r: 15, col: '#3a8c5e' },
    ];
    for (let i = 0; i < leaves.length; i++) {
      const lf = leaves[i];
      ctx.save();
      // 叶柄
      ctx.strokeStyle = propSil ? DOMAIN_INK : '#1e4a35';
      ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(0, 2); ctx.quadraticCurveTo(lf.ox * 0.4, lf.oy * 0.5, lf.ox + sway * 0.4, lf.oy); ctx.stroke();
      ctx.translate(lf.ox + sway * 0.4, lf.oy);
      ctx.rotate(lf.rot + sway * 0.01);
      ctx.fillStyle = propSil ? DOMAIN_INK : lf.col;
      ctx.strokeStyle = propSil ? DOMAIN_INK : 'rgba(14, 38, 26, 0.72)';
      ctx.lineWidth = 1.15;
      // 心形龟背阔叶
      ctx.beginPath();
      ctx.moveTo(0, lf.r * 0.5);
      ctx.bezierCurveTo(-lf.r, lf.r * 0.2, -lf.r * 0.9, -lf.r * 0.85, 0, -lf.r);
      ctx.bezierCurveTo(lf.r * 0.9, -lf.r * 0.85, lf.r, lf.r * 0.2, 0, lf.r * 0.5);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      if (!propSil) {
        ctx.strokeStyle = 'rgba(176, 230, 174, 0.48)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(0, lf.r * 0.35); ctx.lineTo(0, -lf.r * 0.82);
        ctx.moveTo(0, -lf.r * 0.15); ctx.lineTo(-lf.r * 0.55, -lf.r * 0.38);
        ctx.moveTo(0, -lf.r * 0.15); ctx.lineTo(lf.r * 0.55, -lf.r * 0.38);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  } else if (p.type === 'glow_mushroom') {
    // Phase E1-R4.1f 优先渲染离线精绘「宋元青碧微光菌簇」（粗细渐弯菌柄 + 没骨波浪青玉菌盖 + 碎苔接地，零矢量细棍！）
    const sc = p.scale || 1.0;
    const pulse = 0.72 + 0.28 * Math.sin(time * 2.2 + seed * 1.7);
    const mushSp = !propSil && sprites ? sprites.getRainforestMushroom?.(variantHash % 3) : null;
    if (mushSp && mushSp.canvas) {
      ctx.save();
      ctx.scale(flipSign * sc, sc);
      if (!silhouetteOnly) {
        ctx.save();
        ctx.translate(0, -8);
        ctx.scale(1.0, 0.46);
        const gg = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
        gg.addColorStop(0, `rgba(132, 214, 196, ${(0.20 * pulse).toFixed(3)})`);
        gg.addColorStop(0.55, `rgba(68, 148, 136, ${(0.08 * pulse).toFixed(3)})`);
        gg.addColorStop(1, 'rgba(42, 108, 98, 0)');
        ctx.fillStyle = gg;
        ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      ctx.drawImage(mushSp.canvas, -mushSp.ax, -mushSp.ay);
      ctx.restore();
      return;
    }
    const count = 2 + Math.floor(hashProp(seed * 7.3) * 3); // 2, 3, or 4 caps
    ctx.save();
    ctx.scale(flipSign * sc, sc);
    if (!silhouetteOnly) {
      // 柔和暗苔接地影，让菌簇稳稳长在岩缝泥土中
      ctx.fillStyle = 'rgba(12, 32, 22, 0.28)';
      ctx.beginPath(); ctx.ellipse(0, 3, 16 + count * 2.5, 5.5, 0, 0, Math.PI * 2); ctx.fill();
      // 极克制的淡青碧柔雾微光（严格等比椭圆缩放，无切边、不跳色！）
      const auraR = 22 + count * 3.5;
      ctx.save();
      ctx.translate(0, -6);
      ctx.scale(1.0, 0.46);
      const gg = ctx.createRadialGradient(0, 0, 2, 0, 0, auraR);
      gg.addColorStop(0, `rgba(124, 214, 196, ${(0.22 * pulse).toFixed(3)})`);
      gg.addColorStop(0.55, `rgba(68, 152, 138, ${(0.09 * pulse).toFixed(3)})`);
      gg.addColorStop(1, 'rgba(42, 108, 98, 0)');
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.arc(0, 0, auraR, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    const baseOffsets = count === 2 ? [-7, 7] : (count === 3 ? [-11, 1, 12] : [-13, -3, 6, 14]);
    for (let i = 0; i < count; i++) {
      const r1 = hashProp(seed * 11.1 + i * 5.7);
      const r2 = hashProp(seed * 19.3 + i * 9.1);
      const ox = baseOffsets[i] + (r1 - 0.5) * 4.2;
      const isMain = (i === 1);
      const h = (isMain ? 14 + r2 * 7 : 6.5 + r2 * 7.5);
      const rx = (isMain ? 8.4 + r1 * 3.6 : 4.6 + r1 * 3.4);
      const ry = rx * (0.46 + r2 * 0.14);
      const bend = (r1 - 0.5) * 7.5 + (i - (count - 1) * 0.5) * 2.4;
      const tipX = ox + bend * 0.65;
      const tilt = clamp(bend * 0.032, -0.28, 0.28);

      // 淡玉灰微弯渐细菌柄（下暗上柔，彻底告别刺眼纯白细棍！）
      const stemG = ctx.createLinearGradient(ox, 2, tipX, -h);
      if (propSil) {
        stemG.addColorStop(0, DOMAIN_INK); stemG.addColorStop(1, DOMAIN_INK);
      } else {
        stemG.addColorStop(0, 'rgba(64, 88, 78, 0.78)');
        stemG.addColorStop(0.45, 'rgba(136, 174, 162, 0.80)');
        stemG.addColorStop(1, 'rgba(178, 214, 204, 0.82)');
      }
      ctx.strokeStyle = stemG;
      ctx.lineWidth = isMain ? 2.2 : 1.55;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ox, 2);
      ctx.quadraticCurveTo(ox + bend * 0.38, -h * 0.52, tipX, -h);
      ctx.stroke();

      // 没骨矿石青碧伞盖（顶淡青玉 -> 中石绿青 -> 缘烟墨暗青，极柔和淡墨轮廓！）
      ctx.save();
      ctx.translate(tipX, -h);
      ctx.rotate(tilt);
      if (!propSil) {
        const cg = ctx.createRadialGradient(-rx * 0.22, -ry * 0.35, 0.8, 0, 0, rx * 1.12);
        if (isMain) {
          cg.addColorStop(0, '#a6e6d6');
          cg.addColorStop(0.48, '#5aa698');
          cg.addColorStop(0.88, '#386860');
          cg.addColorStop(1, '#264642');
        } else if (i % 2 === 0) {
          cg.addColorStop(0, '#92d8c8');
          cg.addColorStop(0.52, '#4c8e82');
          cg.addColorStop(1, '#2a4d48');
        } else {
          cg.addColorStop(0, '#b4eee0');
          cg.addColorStop(0.50, '#62b2a2');
          cg.addColorStop(1, '#325a54');
        }
        ctx.fillStyle = cg;
      } else {
        ctx.fillStyle = DOMAIN_INK;
      }
      ctx.strokeStyle = propSil ? DOMAIN_INK : 'rgba(20, 44, 38, 0.42)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, Math.PI, Math.PI * 2);
      ctx.quadraticCurveTo(0, 2.0, -rx, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (!propSil) {
        // 伞盖边缘一丝柔润青玉反光
        ctx.fillStyle = `rgba(214, 248, 238, ${(0.48 * pulse).toFixed(3)})`;
        ctx.beginPath(); ctx.ellipse(-rx * 0.20, -ry * 0.38, rx * 0.26, ry * 0.18, -0.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  } else if (p.type === 'mossy_fallen_log') {
    // Phase E1-R4.3 优先渲染离线解索皴「青苔朽木倒木」（真实老木裂纹 + 翡翠厚苔 + 青玉小菇，去黑框！）
    const sc = p.scale || 1.0;
    const logSp = !propSil && sprites ? sprites.getRainforestFallenLog?.(variantHash % 2) : null;
    if (logSp && logSp.canvas) {
      ctx.save();
      const drawSc = sc * 0.96;
      ctx.scale(flipSign * drawSc, drawSc);
      ctx.drawImage(logSp.canvas, -logSp.ax, -logSp.ay);
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.scale(flipSign * sc, sc);
    if (!silhouetteOnly) {
      ctx.fillStyle = 'rgba(12, 30, 22, 0.32)';
      ctx.beginPath(); ctx.ellipse(2, 7, 54, 14, 0.04, 0, Math.PI * 2); ctx.fill();
    }
    const lg = ctx.createLinearGradient(0, -18, 0, 10);
    if (propSil) {
      lg.addColorStop(0, DOMAIN_INK); lg.addColorStop(1, DOMAIN_INK);
    } else {
      lg.addColorStop(0, '#5a4d3c');
      lg.addColorStop(0.55, '#3b3228');
      lg.addColorStop(1, '#231e18');
    }
    ctx.fillStyle = lg;
    ctx.strokeStyle = INK_LINE;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-48, 2);
    ctx.quadraticCurveTo(-18, -14, 42, -10);
    ctx.quadraticCurveTo(50, -4, 46, 6);
    ctx.quadraticCurveTo(-10, 12, -46, 8);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // 左侧空心朽木断面
    ctx.fillStyle = propSil ? DOMAIN_INK : '#1d1813';
    ctx.beginPath(); ctx.ellipse(-46, 5, 6.5, 8.5, 0.12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (!propSil) {
      // 树干顶部翡翠厚苔毯
      ctx.fillStyle = 'rgba(58, 138, 86, 0.84)';
      ctx.beginPath();
      ctx.moveTo(-32, -6);
      ctx.quadraticCurveTo(-6, -18, 26, -12);
      ctx.quadraticCurveTo(8, -4, -32, -6);
      ctx.closePath();
      ctx.fill();
      // 朽木上生出的两朵小青菇
      ctx.fillStyle = '#8ef0d2';
      ctx.beginPath(); ctx.ellipse(-10, -13, 4.5, 2.4, 0, Math.PI, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(12, -12, 3.6, 2.0, 0, Math.PI, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  } else if (p.type === 'jungle_ruin_wall') {
    // Phase E1-R4.3 优先渲染离线斧劈皴「南疆青苔残垣」（风化石纹 + 云雷浅浮雕 + 垂藤厚苔，去粗黑框！）
    const w = p.w || 148;
    const rwSp = !propSil && sprites ? sprites.getRainforestRuinWall?.(variantHash % 2) : null;
    if (rwSp && rwSp.canvas) {
      const drawSc = (w / 148) * (p.scale || 1.0);
      ctx.save();
      ctx.scale(flipSign * drawSc, drawSc);
      ctx.drawImage(rwSp.canvas, -rwSp.ax, -rwSp.ay);
      ctx.restore();
      return;
    }
    const h = p.h || 42;
    const hw = w * 0.5;
    ctx.save();
    if (!silhouetteOnly) {
      ctx.fillStyle = 'rgba(12, 28, 24, 0.34)';
      ctx.beginPath(); ctx.ellipse(3, 6, hw * 1.06, 13, 0, 0, Math.PI * 2); ctx.fill();
    }
    const wg = ctx.createLinearGradient(0, -h, 0, 6);
    if (propSil) {
      wg.addColorStop(0, DOMAIN_INK); wg.addColorStop(1, DOMAIN_INK);
    } else {
      wg.addColorStop(0, '#5a6b65');
      wg.addColorStop(0.55, '#3b4b47');
      wg.addColorStop(1, '#232e2c');
    }
    ctx.fillStyle = wg;
    ctx.strokeStyle = '#141c1a';
    ctx.lineWidth = 1.55;
    // 残缺风化的南疆祭坛石雕轮廓（非直尺长方砖墙！）
    ctx.beginPath();
    ctx.moveTo(-hw, 5);
    ctx.lineTo(-hw + 4, -h * 0.78);
    ctx.lineTo(-hw * 0.55, -h * 0.96);
    ctx.lineTo(-hw * 0.18, -h * 0.68);
    ctx.lineTo(hw * 0.12, -h * 1.02);
    ctx.lineTo(hw * 0.62, -h * 0.88);
    ctx.lineTo(hw - 3, -h * 0.62);
    ctx.lineTo(hw, 5);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    if (!propSil) {
      // 古老蛇藤云雷浅浮雕纹
      ctx.strokeStyle = 'rgba(20, 34, 30, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-hw * 0.68, -h * 0.36);
      ctx.quadraticCurveTo(-hw * 0.35, -h * 0.56, 0, -h * 0.34);
      ctx.quadraticCurveTo(hw * 0.35, -h * 0.14, hw * 0.64, -h * 0.38);
      ctx.stroke();
      // 顶缘厚青苔与垂落青藤
      ctx.fillStyle = 'rgba(54, 132, 82, 0.84)';
      ctx.beginPath();
      ctx.ellipse(-hw * 0.45, -h * 0.84, hw * 0.28, 6.5, -0.1, 0, Math.PI * 2);
      ctx.ellipse(hw * 0.28, -h * 0.88, hw * 0.32, 7.0, 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(42, 108, 66, 0.85)';
      ctx.lineWidth = 1.6;
      for (const vx of [-hw * 0.52, -hw * 0.08, hw * 0.36]) {
        ctx.beginPath();
        ctx.moveTo(vx, -h * 0.78);
        ctx.quadraticCurveTo(vx + 5, -h * 0.32, vx - 3, 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  } else if (p.type === 'rainforest_palm') {
    // Phase E1-R4.2c 优先渲染离线没骨写意「雨林芭蕉丛」（告别黑框卡通刺球！）
    const sc = p.scale || 1.0;
    const palmSp = !propSil && sprites ? sprites.getRainforestPalm?.(variantHash % 2) : null;
    if (palmSp && palmSp.canvas) {
      const windTilt = Math.sin(time * 2.0 + seed) * 0.024 * Math.max(0.6, Math.min(2.0, windGust || 1.0));
      ctx.save();
      const drawSc = sc * 0.94;
      ctx.transform(flipSign * drawSc, 0, windTilt, drawSc, 0, 0);
      ctx.drawImage(palmSp.canvas, -palmSp.ax, -palmSp.ay);
      ctx.restore();
      return;
    }
    const sway = Math.sin(time * 2.1 + seed) * 4.5 * Math.max(0.7, windGust * 0.65);
    ctx.save();
    ctx.scale(sc, sc);
    if (!silhouetteOnly) {
      ctx.fillStyle = 'rgba(14, 34, 24, 0.24)';
      ctx.beginPath(); ctx.ellipse(2, 3, 28, 9, 0, 0, Math.PI * 2); ctx.fill();
    }
    const fronds = [
      { ang: -2.45, len: 46, w: 12, col: '#245c43' },
      { ang: -1.95, len: 54, w: 14, col: '#317552' },
      { ang: -1.45, len: 58, w: 14, col: '#3e8a60' },
      { ang: -0.95, len: 52, w: 13, col: '#2e6e4d' },
      { ang: -0.45, len: 42, w: 11, col: '#4e9c6e' },
    ];
    for (let i = 0; i < fronds.length; i++) {
      const fr = fronds[i];
      const a = fr.ang + sway * 0.012;
      ctx.save();
      ctx.rotate(a);
      ctx.fillStyle = propSil ? DOMAIN_INK : fr.col;
      ctx.strokeStyle = propSil ? DOMAIN_INK : 'rgba(16, 40, 28, 0.72)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(fr.len * 0.48, -fr.w, fr.len, 0);
      ctx.quadraticCurveTo(fr.len * 0.48, fr.w * 0.85, 0, 0);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      if (!propSil) {
        ctx.strokeStyle = 'rgba(196, 232, 186, 0.46)';
        ctx.lineWidth = 0.95;
        ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(fr.len * 0.88, 0); ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  } else if (p.type === 'mossy_boulder') {
    // Phase E1-R4.1d 优先渲染离线宋元斧劈皴「青苔卧岩」（零重黑框卡通多边形！）
    const sc = p.scale || 1.0;
    const rockSp = !propSil && sprites ? sprites.getRainforestMossRock?.(variantHash % 3) : null;
    if (rockSp && rockSp.canvas) {
      ctx.save();
      const drawSc = sc * 0.94;
      ctx.scale(flipSign * drawSc, drawSc);
      ctx.drawImage(rockSp.canvas, -rockSp.ax, -rockSp.ay);
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.scale(flipSign * sc, sc);
    if (!silhouetteOnly) {
      drawInkContactShadow(ctx, 35, 11.5, {
        shiftX: 9 * flipSign, shiftY: 4.5, rgb: '16, 30, 26', alpha: 0.24,
        screeRgb: propSil ? null : 'rgba(56, 72, 66, 0.52)',
        tuftRgb: propSil ? null : 'rgba(52, 110, 72, 0.46)',
        seed,
      });
    }
    const rg = ctx.createLinearGradient(-26, -34, 24, 6);
    if (propSil) {
      rg.addColorStop(0, DOMAIN_INK); rg.addColorStop(1, DOMAIN_INK);
    } else {
      rg.addColorStop(0, '#62766d');
      rg.addColorStop(0.55, '#3b4c47');
      rg.addColorStop(1, '#23302e');
    }
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(-30, 4);
    ctx.lineTo(-24, -18);
    ctx.lineTo(-6, -32);
    ctx.lineTo(16, -24);
    ctx.lineTo(29, -6);
    ctx.lineTo(26, 6);
    ctx.lineTo(-22, 7);
    ctx.closePath();
    ctx.fill();
    if (!propSil) {
      ctx.strokeStyle = 'rgba(24, 36, 32, 0.40)';
      ctx.lineWidth = 1.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-29, 3); ctx.lineTo(-24, -18); ctx.lineTo(-6, -32); ctx.lineTo(15, -24);
      ctx.moveTo(-4, -22); ctx.lineTo(4, 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(64, 146, 98, 0.66)';
      ctx.beginPath();
      ctx.moveTo(-22, -16);
      ctx.quadraticCurveTo(-5, -34, 15, -22);
      ctx.quadraticCurveTo(2, -12, -22, -16);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  } else if (p.type === 'thunder_pillar') {
    // 紫电雷台「古铜引雷柱」：宋元斧劈皴玄铁石柱 + 氧化铜绿箍环 + 东南柔墨接地投影（零硬黑卡通描边！）
    const sc = p.scale || 1.0;
    const pulse = 0.65 + 0.35 * Math.sin(time * 5.2 + seed);
    ctx.save();
    ctx.scale(sc, sc);
    if (!silhouetteOnly) {
      drawInkContactShadow(ctx, 32, 11, {
        shiftX: 14, shiftY: 5, rgb: '18, 20, 30', alpha: 0.26,
        screeRgb: propSil ? null : 'rgba(64, 70, 84, 0.64)',
        tuftRgb: propSil ? null : 'rgba(68, 76, 86, 0.36)',
        seed,
      });
    }
    // 焦石基座（西北受光青灰石面 + 东南暗面，断续干笔墨韵）
    const baseG = ctx.createLinearGradient(-24, -10, 24, 6);
    if (propSil) {
      baseG.addColorStop(0, DOMAIN_INK); baseG.addColorStop(1, DOMAIN_INK);
    } else {
      baseG.addColorStop(0, '#50586a');
      baseG.addColorStop(0.55, '#333947');
      baseG.addColorStop(1, '#212530');
    }
    ctx.fillStyle = baseG;
    ctx.beginPath();
    ctx.moveTo(-25, 5); ctx.lineTo(-19, -11); ctx.lineTo(17, -10); ctx.lineTo(25, 5);
    ctx.quadraticCurveTo(0, 8, -25, 5);
    ctx.closePath();
    ctx.fill();
    if (!propSil) {
      ctx.strokeStyle = 'rgba(24, 28, 40, 0.42)';
      ctx.lineWidth = 1.05;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-24, 4); ctx.lineTo(-19, -11); ctx.lineTo(17, -10);
      ctx.stroke();
    }

    // 古铜玄铁引雷柱身（左右受光/背光双体面 + 斧劈短皴）
    const pg = ctx.createLinearGradient(-13, -104, 14, -10);
    if (propSil) {
      pg.addColorStop(0, DOMAIN_INK); pg.addColorStop(1, DOMAIN_INK);
    } else {
      pg.addColorStop(0, '#6a7488');
      pg.addColorStop(0.46, '#3f4656');
      pg.addColorStop(1, '#222633');
    }
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.moveTo(-12.5, -10); ctx.lineTo(-8.5, -86); ctx.lineTo(0, -108); ctx.lineTo(8.5, -86); ctx.lineTo(12.5, -10);
    ctx.closePath();
    ctx.fill();

    if (!propSil) {
      // 东侧背光立面体量收暗 + 西北受光棱线
      ctx.fillStyle = 'rgba(20, 24, 36, 0.34)';
      ctx.beginPath();
      ctx.moveTo(1, -105); ctx.lineTo(8.5, -86); ctx.lineTo(12.5, -10); ctx.lineTo(2, -10);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(176, 190, 210, 0.32)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-11, -14); ctx.lineTo(-7.5, -84); ctx.lineTo(-0.5, -104);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(24, 28, 38, 0.38)';
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(0, -106); ctx.lineTo(8.5, -86); ctx.lineTo(12, -12);
      ctx.moveTo(-6, -66); ctx.lineTo(4, -60);
      ctx.moveTo(-8, -40); ctx.lineTo(6, -35);
      ctx.stroke();

      // 三道铜绿引雷金属箍环（柔和釉彩 + 暗缝）
      for (const ry of [-28, -54, -76]) {
        const hw = ry < -65 ? 9.2 : (ry < -45 ? 10.2 : 11.4);
        ctx.strokeStyle = 'rgba(30, 56, 54, 0.56)';
        ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.moveTo(-hw, ry + 1); ctx.lineTo(hw, ry + 1); ctx.stroke();
        ctx.strokeStyle = 'rgba(98, 174, 158, 0.86)';
        ctx.lineWidth = 2.0;
        ctx.beginPath(); ctx.moveTo(-hw, ry); ctx.lineTo(hw * 0.4, ry); ctx.stroke();
      }
      // 柱顶极克制靛蓝静电弧光与电火花
      const gArc = ctx.createRadialGradient(0, -104, 2, 0, -104, 24);
      gArc.addColorStop(0, `rgba(210, 232, 255, ${(0.72 * pulse).toFixed(3)})`);
      gArc.addColorStop(0.5, `rgba(128, 152, 255, ${(0.34 * pulse).toFixed(3)})`);
      gArc.addColorStop(1, 'rgba(110, 128, 255, 0)');
      ctx.fillStyle = gArc;
      ctx.beginPath(); ctx.arc(0, -104, 24, 0, Math.PI * 2); ctx.fill();

      // 细锐锯齿小电丝（仅在脉动波峰偶现，克制不花哨）
      if (Math.sin(time * 7.5 + seed * 3) > 0.25) {
        ctx.strokeStyle = 'rgba(220, 238, 255, 0.86)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(0, -106);
        ctx.lineTo(8, -94);
        ctx.lineTo(3, -84);
        ctx.lineTo(11, -74);
        ctx.stroke();
      }
    }
    ctx.restore();
  } else if (p.type === 'basalt_spire') {
    // 紫电雷台「玄黑六棱雷岩柱丛」：宋元斧劈玄武岩尖峰 + 东南淡墨投影与碎岩接地（零硬黑卡通描边！）
    const sc = p.scale || 1.0;
    ctx.save();
    ctx.scale(flipSign * sc, sc);
    if (!silhouetteOnly) {
      drawInkContactShadow(ctx, 39, 12, {
        shiftX: 12 * flipSign, shiftY: 5, rgb: '18, 20, 30', alpha: 0.24,
        screeRgb: propSil ? null : 'rgba(66, 72, 86, 0.62)',
        tuftRgb: propSil ? null : 'rgba(64, 72, 80, 0.34)',
        seed,
      });
    }
    const spires = [
      { ox: -18, w: 14, h: 46, c1: '#5c6476', c2: '#292e3b', tilt: -0.06 },
      { ox:   0, w: 18, h: 72, c1: '#6c758a', c2: '#2f3544', tilt:  0.03 },
      { ox:  19, w: 13, h: 38, c1: '#52596a', c2: '#252936', tilt:  0.08 },
    ];
    for (let i = 0; i < spires.length; i++) {
      const sp = spires[i];
      const sg = ctx.createLinearGradient(sp.ox - sp.w, -sp.h, sp.ox + sp.w, 6);
      if (propSil) {
        sg.addColorStop(0, DOMAIN_INK); sg.addColorStop(1, DOMAIN_INK);
      } else {
        sg.addColorStop(0, sp.c1); sg.addColorStop(1, sp.c2);
      }
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(sp.ox - sp.w * 0.78, 4);
      ctx.lineTo(sp.ox - sp.w * 0.56 + sp.tilt * 16, -sp.h * 0.80);
      ctx.lineTo(sp.ox + sp.w * 0.08 + sp.tilt * 24, -sp.h);
      ctx.lineTo(sp.ox + sp.w * 0.66 + sp.tilt * 14, -sp.h * 0.72);
      ctx.lineTo(sp.ox + sp.w * 0.84, 4);
      ctx.closePath();
      ctx.fill();

      if (!propSil) {
        // 斧劈双棱面：西北冷亮面 + 东南暗面 + 细断续山脊皴线（彻底取消 #12141c 卡通全闭描边！）
        ctx.fillStyle = 'rgba(176, 190, 212, 0.16)';
        ctx.beginPath();
        ctx.moveTo(sp.ox - sp.w * 0.74, 3);
        ctx.lineTo(sp.ox - sp.w * 0.54 + sp.tilt * 16, -sp.h * 0.78);
        ctx.lineTo(sp.ox + sp.w * 0.08 + sp.tilt * 24, -sp.h);
        ctx.lineTo(sp.ox + sp.w * 0.04, 3);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = 'rgba(18, 22, 32, 0.30)';
        ctx.beginPath();
        ctx.moveTo(sp.ox + sp.w * 0.08 + sp.tilt * 24, -sp.h);
        ctx.lineTo(sp.ox + sp.w * 0.66 + sp.tilt * 14, -sp.h * 0.72);
        ctx.lineTo(sp.ox + sp.w * 0.84, 4);
        ctx.lineTo(sp.ox + sp.w * 0.06, 4);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(24, 28, 40, 0.38)';
        ctx.lineWidth = 1.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sp.ox - sp.w * 0.52 + sp.tilt * 16, -sp.h * 0.76);
        ctx.lineTo(sp.ox + sp.w * 0.08 + sp.tilt * 24, -sp.h);
        ctx.lineTo(sp.ox + sp.w * 0.62 + sp.tilt * 14, -sp.h * 0.72);
        ctx.moveTo(sp.ox + sp.w * 0.06 + sp.tilt * 12, -sp.h * 0.84);
        ctx.lineTo(sp.ox + sp.w * 0.02, -sp.h * 0.14);
        ctx.stroke();
      }
    }
    ctx.restore();
  } else if (p.type === 'thunder_temple_ruin') {
    // Phase E3-R1 紫电雷台「引雷古庙残殿」：玄黑台基 + 焦木斗拱断梁 + 青铜飞檐铜铃 + 东南淡墨投影（零硬黑描边！）
    const sc = p.scale || 1.0;
    ctx.save();
    ctx.scale(flipSign * sc, sc);
    if (!silhouetteOnly) {
      drawInkContactShadow(ctx, 64, 22, {
        shiftX: 16 * flipSign, shiftY: 7, rgb: '18, 20, 30', alpha: 0.28,
        screeRgb: propSil ? null : 'rgba(66, 72, 86, 0.62)',
        tuftRgb: propSil ? null : 'rgba(72, 80, 92, 0.34)',
        seed,
      });
    }
    // 二阶玄武岩台基
    const bg = ctx.createLinearGradient(-56, -18, 56, 12);
    bg.addColorStop(0, propSil ? DOMAIN_INK : '#586072');
    bg.addColorStop(0.55, propSil ? DOMAIN_INK : '#363c4b');
    bg.addColorStop(1, propSil ? DOMAIN_INK : '#222634');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(-58, 10); ctx.lineTo(-48, -14); ctx.lineTo(46, -12); ctx.lineTo(56, 10);
    ctx.closePath();
    ctx.fill();
    // 三根残断焦木石柱
    const cols = [-36, -6, 30];
    for (let i = 0; i < cols.length; i++) {
      const cx = cols[i];
      const h = i === 1 ? 66 : (i === 0 ? 58 : 48);
      ctx.fillStyle = propSil ? DOMAIN_INK : (i === 1 ? '#383244' : '#2d2838');
      ctx.fillRect(cx - 5, -12 - h, 10, h);
      if (!propSil) {
        ctx.fillStyle = 'rgba(176, 192, 214, 0.16)';
        ctx.fillRect(cx - 5, -12 - h, 3.5, h);
      }
    }
    // 残破飞檐殿顶（一侧折裂，古铜瓦脊）
    const rg = ctx.createLinearGradient(-54, -98, 44, -56);
    rg.addColorStop(0, propSil ? DOMAIN_INK : '#4c5468');
    rg.addColorStop(0.6, propSil ? DOMAIN_INK : '#2a2f3e');
    rg.addColorStop(1, propSil ? DOMAIN_INK : '#1d202c');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(-62, -62);
    ctx.quadraticCurveTo(-30, -82, -12, -98);
    ctx.lineTo(28, -92);
    ctx.quadraticCurveTo(38, -72, 48, -58);
    ctx.lineTo(-52, -56);
    ctx.closePath();
    ctx.fill();
    if (!propSil) {
      // 古铜脊饰与屋檐避雷铜铃
      ctx.strokeStyle = '#7ea494';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-12, -98); ctx.lineTo(28, -92);
      ctx.stroke();
      ctx.fillStyle = '#9ac0ad';
      ctx.beginPath(); ctx.arc(-56, -54, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(44, -52, 2.8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(24, 28, 40, 0.36)';
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(-58, -61); ctx.quadraticCurveTo(-28, -81, -12, -98); ctx.lineTo(28, -92);
      ctx.stroke();
    }
    ctx.restore();
  } else if (p.type === 'thunder_charred_tree') {
    // Phase E3-R1 「焦电古枯松」：雷劈黑焦苍劲枝干 + 枯墨裂缝微紫炭光（马远虬枝！）
    const sc = p.scale || 1.0;
    const pulse = 0.55 + 0.45 * Math.sin(time * 3.8 + seed);
    ctx.save();
    ctx.scale(flipSign * sc, sc);
    if (!silhouetteOnly) {
      drawInkContactShadow(ctx, 42, 13, {
        shiftX: 14 * flipSign, shiftY: 5, rgb: '18, 20, 28', alpha: 0.25,
        screeRgb: propSil ? null : 'rgba(62, 68, 82, 0.56)',
        tuftRgb: propSil ? null : 'rgba(70, 76, 86, 0.30)',
        seed,
      });
    }
    ctx.fillStyle = propSil ? DOMAIN_INK : '#2a2832';
    ctx.beginPath();
    ctx.moveTo(-14, 4);
    ctx.quadraticCurveTo(-11, -34, -4, -76);
    ctx.lineTo(-28, -98); ctx.lineTo(-22, -104); ctx.lineTo(0, -82);
    ctx.lineTo(24, -112); ctx.lineTo(28, -106); ctx.lineTo(8, -74);
    ctx.quadraticCurveTo(10, -30, 15, 4);
    ctx.closePath();
    ctx.fill();
    if (!propSil) {
      // 西北受光灰白枯皮 + 焦裂淡紫炭脉
      ctx.strokeStyle = 'rgba(168, 178, 198, 0.30)';
      ctx.lineWidth = 2.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-10, -4); ctx.quadraticCurveTo(-7, -38, -2, -74);
      ctx.stroke();
      ctx.strokeStyle = `rgba(176, 144, 248, ${(0.34 * pulse).toFixed(3)})`;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(1, -24); ctx.lineTo(-2, -48); ctx.lineTo(4, -68);
      ctx.stroke();
    }
    ctx.restore();
  } else if (p.type === 'copper_conductor') {
    // Phase E3-R1 原生交互物「古铜引雷柱（导电链机关）」：赤铜绕环 + 蓄电紫弧（受击触发导电链高亮！）
    const sc = p.scale || 1.0;
    const glowing = (p.arcGlow || 0) > 0;
    const pulse = glowing ? 1.0 : (0.58 + 0.42 * Math.sin(time * 5.8 + seed));
    ctx.save();
    ctx.scale(sc, sc);
    if (!silhouetteOnly) {
      drawInkContactShadow(ctx, 28, 10, {
        shiftX: 12, shiftY: 4, rgb: '18, 20, 30', alpha: 0.25,
        screeRgb: propSil ? null : 'rgba(66, 72, 86, 0.60)',
        seed,
      });
    }
    // 焦石基座 + 赤铜线圈柱身
    ctx.fillStyle = propSil ? DOMAIN_INK : '#343b4a';
    ctx.beginPath();
    ctx.moveTo(-21, 5); ctx.lineTo(-15, -10); ctx.lineTo(15, -10); ctx.lineTo(21, 5);
    ctx.closePath();
    ctx.fill();
    const cg = ctx.createLinearGradient(-10, -96, 12, -10);
    cg.addColorStop(0, propSil ? DOMAIN_INK : '#9a6e54');
    cg.addColorStop(0.5, propSil ? DOMAIN_INK : '#5b443c');
    cg.addColorStop(1, propSil ? DOMAIN_INK : '#2c2224');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.moveTo(-9, -10); ctx.lineTo(-6, -84); ctx.lineTo(0, -102); ctx.lineTo(6, -84); ctx.lineTo(9, -10);
    ctx.closePath();
    ctx.fill();
    if (!propSil) {
      // 三道氧化铜绿/赤金引雷箍环
      for (const ry of [-28, -50, -72]) {
        ctx.strokeStyle = glowing ? '#e2d4ff' : '#78b09a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(0, ry, 10.5, 3.6, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      // 柱顶蓄电紫金灵光
      const rGlow = glowing ? 32 : 21;
      const ag = ctx.createRadialGradient(0, -98, 2, 0, -98, rGlow);
      ag.addColorStop(0, `rgba(232, 220, 255, ${(0.88 * pulse).toFixed(3)})`);
      ag.addColorStop(0.5, `rgba(148, 114, 248, ${(0.44 * pulse).toFixed(3)})`);
      ag.addColorStop(1, 'rgba(110, 86, 220, 0)');
      ctx.fillStyle = ag;
      ctx.beginPath(); ctx.arc(0, -98, rGlow, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  } else if (p.type === 'magnet_vein') {
    // Phase E3-R1 原生交互地貌「赤铜磁矿脉」：焦岩裂隙内嵌暗红铜与导电苍紫细脉！
    const sc = p.scale || 1.0;
    const glowing = (p.arcGlow || 0) > 0;
    const pulse = glowing ? 1.0 : (0.45 + 0.45 * Math.sin(time * 4.4 + seed));
    ctx.save();
    ctx.scale(flipSign * sc, sc);
    ctx.lineCap = 'round';
    ctx.strokeStyle = propSil ? DOMAIN_INK : 'rgba(128, 72, 54, 0.68)';
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.moveTo(-42, 8); ctx.quadraticCurveTo(-12, -6, 12, 4); ctx.quadraticCurveTo(28, 10, 44, -8);
    ctx.stroke();
    if (!propSil) {
      ctx.strokeStyle = glowing
        ? 'rgba(232, 220, 255, 0.94)'
        : `rgba(166, 134, 248, ${(0.52 * pulse).toFixed(3)})`;
      ctx.lineWidth = glowing ? 2.8 : 1.6;
      ctx.beginPath();
      ctx.moveTo(-38, 7); ctx.lineTo(-10, -4); ctx.lineTo(14, 3); ctx.lineTo(40, -7);
      ctx.stroke();
    }
    ctx.restore();
  } else if (p.type === 'thunder_bell') {
    // Phase E3-R1 原生交互物「避雷古铜铃」：玄木单臂钟架 + 氧化青铜挂铃（斩响晃动并展清鸣卸电环！）
    const sc = p.scale || 1.0;
    const sway = (p.ringAnim || 0) > 0
      ? Math.sin(time * 28) * 0.28 * (p.ringAnim || 0)
      : Math.sin(time * 2.2 + seed) * 0.04;
    ctx.save();
    ctx.scale(flipSign * sc, sc);
    if (!silhouetteOnly) {
      drawInkContactShadow(ctx, 26, 9, {
        shiftX: 10 * flipSign, shiftY: 4, rgb: '18, 20, 30', alpha: 0.22,
        screeRgb: propSil ? null : 'rgba(66, 72, 86, 0.52)',
        seed,
      });
    }
    // 玄木柱与斜挑梁
    ctx.fillStyle = propSil ? DOMAIN_INK : '#322b36';
    ctx.fillRect(-14, -78, 7, 82);
    ctx.fillRect(-16, -78, 34, 6);
    // 悬挂青铜古铃
    ctx.save();
    ctx.translate(10, -72);
    ctx.rotate(sway);
    ctx.strokeStyle = propSil ? DOMAIN_INK : '#8c867c';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 14); ctx.stroke();
    const bgBell = ctx.createLinearGradient(-10, 14, 10, 38);
    bgBell.addColorStop(0, propSil ? DOMAIN_INK : '#88b8a2');
    bgBell.addColorStop(0.55, propSil ? DOMAIN_INK : '#4c7264');
    bgBell.addColorStop(1, propSil ? DOMAIN_INK : '#2a3e38');
    ctx.fillStyle = bgBell;
    ctx.beginPath();
    ctx.moveTo(-6, 14); ctx.quadraticCurveTo(-11, 28, -13, 38);
    ctx.lineTo(13, 38); ctx.quadraticCurveTo(11, 28, 6, 14);
    ctx.closePath();
    ctx.fill();
    if (!propSil) {
      ctx.fillStyle = '#d4b468';
      ctx.beginPath(); ctx.arc(0, 39, 3.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  } else if (p.type === 'thunder_scree_rock') {
    // Phase E3-R1 「焦岩碎石堆」：斧劈青灰焦岩聚生碎块 + 柔墨接地影
    const sc = p.scale || 1.0;
    ctx.save();
    ctx.scale(flipSign * sc, sc);
    if (!silhouetteOnly) {
      drawInkContactShadow(ctx, 26, 8, { shiftX: 7 * flipSign, shiftY: 3, rgb: '18, 20, 30', alpha: 0.20, seed });
    }
    const rocks = [
      [-14, 2, 13, 9, '#565f72'],
      [4, 3, 15, 11, '#444b5c'],
      [16, 4, 9, 6, '#343a48'],
    ];
    for (const [rx, ry, rw, rh, col] of rocks) {
      ctx.fillStyle = propSil ? DOMAIN_INK : col;
      ctx.beginPath();
      ctx.moveTo(rx - rw, ry);
      ctx.lineTo(rx - rw * 0.55, ry - rh);
      ctx.lineTo(rx + rw * 0.35, ry - rh * 0.85);
      ctx.lineTo(rx + rw, ry);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

/** 精绘 12 处独立营火（手绘多边形围石圈 + 焦裂柴堆 + 暖炭火光 + 跃动火焰与飞星） */
export function drawContinentCampfireInk(ctx, c, {
  time = 0,
  isLit = true,
  propSil = false,
  silhouetteOnly = false,
  isInkDomain = false,
} = {}) {
  const seed = (c.x || 0) * 0.11 + (c.y || 0) * 0.09;
  // Phase E1-R3 雨林原生营火「古根栖火 · 荧光菌龛」（彻底剥离沙漠石头圈篝火模板！）
  if (c && c.regionId === 'rainforest') {
    const pulse = 0.78 + 0.22 * Math.sin(time * 4.2 + seed);
    ctx.save();
    if (!silhouetteOnly) {
      const auraG = ctx.createRadialGradient(0, -8, 4, 0, -4, isLit ? 62 : 34);
      if (isLit) {
        auraG.addColorStop(0, `rgba(116, 248, 224, ${(0.34 * pulse).toFixed(3)})`);
        auraG.addColorStop(0.55, `rgba(246, 206, 112, ${(0.20 * pulse).toFixed(3)})`);
        auraG.addColorStop(1, 'rgba(64, 180, 160, 0)');
      } else {
        auraG.addColorStop(0, 'rgba(54, 164, 198, 0.22)');
        auraG.addColorStop(1, 'rgba(54, 164, 198, 0)');
      }
      ctx.fillStyle = auraG;
      ctx.beginPath(); ctx.ellipse(0, -2, isLit ? 62 : 34, isLit ? 28 : 14, 0, 0, Math.PI * 2); ctx.fill();
    }
    // 盘绕覆苔古树根环底座
    ctx.strokeStyle = propSil ? DOMAIN_INK : '#332d26';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.ellipse(0, 2, 22, 9.5, 0, 0, Math.PI * 2); ctx.stroke();
    if (!propSil) {
      ctx.strokeStyle = 'rgba(58, 138, 86, 0.82)';
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.ellipse(0, 0, 21, 8.5, 0, Math.PI * 0.85, Math.PI * 2.15); ctx.stroke();
      // 3 枚幽蓝微光小菌绕根生长
      for (const [mx, my, mr] of [[-22, 1, 5.2], [21, 3, 4.8], [-11, 9, 4.0]]) {
        ctx.fillStyle = '#52dcff';
        ctx.strokeStyle = '#123e54';
        ctx.lineWidth = 1.0;
        ctx.beginPath(); ctx.ellipse(mx, my - 4, mr, mr * 0.55, 0, Math.PI, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
    // 中心碧金灵火
    if (isLit && !propSil) {
      const fl = Math.sin(time * 9.5 + seed) * 2.5;
      const fg = ctx.createRadialGradient(0, -14, 2, 0, -10, 22);
      fg.addColorStop(0, '#fffbe6');
      fg.addColorStop(0.45, '#f4c868');
      fg.addColorStop(0.85, '#54d8b8');
      fg.addColorStop(1, 'rgba(54, 186, 152, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.quadraticCurveTo(-12, -16, fl, -30 * pulse);
      ctx.quadraticCurveTo(12, -16, 10, 0);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    return;
  }

  ctx.fillStyle = 'rgba(20, 14, 10, 0.30)';
  ctx.beginPath(); ctx.ellipse(2, 4, 26, 10.5, 0, 0, Math.PI * 2); ctx.fill();

  // 7 块没骨水墨围石（柔和暗面 + 暖火反光，告别生硬黑框！）
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + 0.25;
    const sx = Math.cos(a) * 16.5;
    const sy = Math.sin(a) * 6.8 + 1;
    const rx = 5.4 + hashProp(seed + k * 5.1) * 2.2;
    const ry = 3.2 + hashProp(seed + k * 7.3) * 1.4;
    ctx.fillStyle = propSil ? DOMAIN_INK : (k % 2 === 0 ? 'rgba(98, 84, 72, 0.92)' : 'rgba(72, 60, 50, 0.94)');
    ctx.beginPath();
    ctx.moveTo(sx - rx, sy + ry * 0.2);
    ctx.lineTo(sx - rx * 0.5, sy - ry);
    ctx.lineTo(sx + rx * 0.6, sy - ry * 0.8);
    ctx.lineTo(sx + rx, sy + ry * 0.3);
    ctx.lineTo(sx + rx * 0.2, sy + ry * 0.9);
    ctx.closePath();
    ctx.fill();
    if (!propSil && isLit) {
      ctx.fillStyle = 'rgba(244, 174, 96, 0.28)';
      ctx.beginPath(); ctx.ellipse(sx * 0.85, sy - 0.8, rx * 0.52, ry * 0.44, 0, 0, Math.PI * 2); ctx.fill();
    }
  }

  // 灰烬焦炭底
  ctx.fillStyle = propSil ? DOMAIN_INK : (isLit ? 'rgba(84, 34, 20, 0.88)' : 'rgba(58, 52, 48, 0.85)');
  ctx.beginPath(); ctx.ellipse(0, 0, 12.5, 5.2, 0, 0, Math.PI * 2); ctx.fill();

  // 交叉枯笔老柴（柔焦暖褐木纹，取消粗黑卡通描边）
  ctx.strokeStyle = propSil ? DOMAIN_INK : 'rgba(54, 36, 24, 0.92)'; ctx.lineWidth = 4.6; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-13, 3); ctx.lineTo(11, -7);
  ctx.moveTo(13, 3); ctx.lineTo(-11, -7);
  ctx.moveTo(-4, 4); ctx.lineTo(3, -10);
  ctx.stroke();
  if (!propSil) {
    ctx.strokeStyle = 'rgba(136, 92, 54, 0.55)'; ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-12, 2); ctx.lineTo(10, -7);
    ctx.moveTo(12, 2); ctx.lineTo(-10, -7);
    ctx.stroke();
  }

  if (isLit && !silhouetteOnly) {
    const flick = 0.88 + Math.sin(time * 9.2 + c.x) * 0.12;
    const sway = Math.sin(time * 6.8 + c.y * 0.1) * 2.8;
    if (!isInkDomain) {
      const g = ctx.createRadialGradient(0, -12, 4, 0, -12, 68 * flick);
      g.addColorStop(0, 'rgba(255, 178, 72, 0.46)');
      g.addColorStop(0.55, 'rgba(240, 124, 38, 0.16)');
      g.addColorStop(1, 'rgba(255, 118, 32, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, -12, 68 * flick, 0, Math.PI * 2); ctx.fill();
    }
    // 灼红炭芯
    ctx.fillStyle = isInkDomain ? '#c82b20' : '#d63b1e';
    ctx.beginPath(); ctx.ellipse(0, -2, 8.5, 3.6, 0, 0, Math.PI * 2); ctx.fill();
    // 跃动双瓣外焰
    ctx.fillStyle = isInkDomain ? '#c82b20' : '#ea6a24';
    ctx.beginPath();
    ctx.moveTo(-10, -2);
    ctx.quadraticCurveTo(-7 + sway * 0.4, -22 * flick, sway, -37 * flick);
    ctx.quadraticCurveTo(8 + sway * 0.5, -23 * flick, 10, -2);
    ctx.closePath();
    ctx.fill();
    if (!isInkDomain) {
      ctx.fillStyle = '#ffe588';
      ctx.beginPath();
      ctx.moveTo(-4.5, -3);
      ctx.quadraticCurveTo(sway * 0.35, -22 * flick, 4.5, -3);
      ctx.closePath();
      ctx.fill();
      // 3 颗缓慢升腾的暖金火星
      for (let sp = 0; sp < 3; sp++) {
        const u = (time * 0.72 + sp * 0.33 + seed) % 1;
        const sx = Math.sin(time * 3.4 + sp * 2.1) * (5 + u * 8);
        const sy = -14 - u * 42;
        ctx.fillStyle = `rgba(255, 214, 116, ${((1 - u) * 0.85).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(sx, sy, 1.4 * (1 - u * 0.4), 0, Math.PI * 2); ctx.fill();
      }
    }
  } else if (!silhouetteOnly && !isInkDomain) {
    // 熄灭余烬 + 一缕极淡青烟
    const u = (time * 0.35 + seed) % 1;
    ctx.fillStyle = `rgba(176, 170, 162, ${(Math.sin(u * Math.PI) * 0.24).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(Math.sin(time * 1.4 + seed) * 5, -8 - u * 26, 3.5 + u * 5, 0, Math.PI * 2); ctx.fill();
  }
}

/** 精绘芦苇潜行掩体（升级为离线水墨芦苇丛多簇叠层 + 风摆剪切 + 角色潜行拨苇交互！） */
export function drawContinentReedPatchInk(ctx, rd, {
  time = 0,
  windGust = 1.0,
  heroX = null,
  heroY = null,
  propSil = false,
  silhouetteOnly = false,
  sprites = null,
} = {}) {
  const rx = rd.rx || 140;
  const ry = rd.ry || 70;
  const seed = (rd.x || 0) * 0.07 + (rd.y || 0) * 0.13;
  const isSnowReed = (rd.y || 0) < 6800;

  // 柔和渐隐的湿地草根暗影（边缘羽化至 0，绝无生硬棕色椭圆！）
  if (!silhouetteOnly && !propSil) {
    const sg = ctx.createRadialGradient(0, 2, rx * 0.10, 0, 2, rx * 0.94);
    if (isSnowReed) {
      sg.addColorStop(0, 'rgba(84, 104, 124, 0.20)');
      sg.addColorStop(0.62, 'rgba(98, 118, 138, 0.08)');
      sg.addColorStop(1, 'rgba(98, 118, 138, 0)');
    } else {
      sg.addColorStop(0, 'rgba(62, 52, 32, 0.22)');
      sg.addColorStop(0.62, 'rgba(82, 70, 44, 0.09)');
      sg.addColorStop(1, 'rgba(82, 70, 44, 0)');
    }
    ctx.save();
    ctx.scale(1, ry / Math.max(1, rx));
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.arc(0, 2, rx * 0.94, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // 优先使用离线水墨芦苇图元（按纵深由远及近错落排布 6–8 簇，风吹摇曳 + 拨苇潜行反馈）
  if (!propSil && !silhouetteOnly && sprites && sprites.getReedCluster) {
    const tuftCount = Math.max(5, Math.min(9, Math.round((rx * ry) / 1450)));
    const tufts = [];
    for (let k = 0; k < tuftCount; k++) {
      const ang = k * 2.39996 + (seed % 5);
      const rr = Math.sqrt((k + 0.35) / tuftCount);
      const px = Math.cos(ang) * rx * 0.68 * rr;
      const py = Math.sin(ang) * ry * 0.66 * rr;
      tufts.push({ k, px, py });
    }
    tufts.sort((a, b) => a.py - b.py);
    const windAmp = Math.max(0.65, Math.min(2.1, 0.8 + (windGust || 1.0) * 0.45));

    for (let i = 0; i < tufts.length; i++) {
      const tf = tufts[i];
      const vIdx = isSnowReed ? 2 : ((tf.k + Math.floor(seed)) % 2);
      const sp = sprites.getReedCluster(vIdx);
      if (!sp || !sp.canvas) continue;
      const sc = 0.72 + hashProp(seed + tf.k * 11.3) * 0.26;
      const flip = (tf.k % 2 === 0) ? 1 : -1;
      let skew = Math.sin(time * 2.25 + tf.k * 0.9 + (rd.x || 0) * 0.01) * 0.075 * windAmp;
      if (Number.isFinite(heroX) && Number.isFinite(heroY)) {
        const wx = (rd.x || 0) + tf.px;
        const wy = (rd.y || 0) + tf.py;
        const hd = Math.hypot(wx - heroX, (wy - heroY) * 1.35);
        if (hd < 62 && hd > 0.1) {
          skew += Math.sign((wx - heroX) || 1) * (1 - hd / 62) * 0.28;
        }
      }
      ctx.save();
      ctx.transform(flip * sc, 0, skew, sc, tf.px, tf.py);
      ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
      ctx.restore();
    }
    return;
  }

  const count = 28;
  ctx.lineCap = 'round';
  for (let k = 0; k < count; k++) {
    const ang = k * 2.39996 + (seed % 3);
    const rr = Math.sqrt((k + 0.45) / count);
    const px = Math.cos(ang) * rx * 0.84 * rr;
    const py = Math.sin(ang) * ry * 0.84 * rr;
    const hVar = hashProp(seed + k * 7.1);
    const sway = Math.sin(time * 2.2 + k * 0.75 + rd.x * 0.01) * (5.5 + hVar * 3.5);
    const h = 30 + hVar * 18;
    const lean = (hashProp(seed + k * 13.7) - 0.5) * 14;
    const tipX = px + lean + sway;
    const tipY = py - h;

    // 贴地根部短影
    if (!propSil) {
      ctx.fillStyle = 'rgba(28, 22, 14, 0.24)';
      ctx.beginPath(); ctx.ellipse(px + 2, py + 1.5, 4.2, 1.8, 0, 0, Math.PI * 2); ctx.fill();
    }

    // 苇秆（前密后疏、明暗交替）
    ctx.strokeStyle = propSil ? DOMAIN_INK : (k % 3 === 0 ? '#423c26' : (k % 3 === 1 ? '#5d5436' : '#786b46'));
    ctx.lineWidth = 1.65 + (k % 2) * 0.45;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.quadraticCurveTo(px + lean * 0.4 + sway * 0.45, py - h * 0.55, tipX, tipY);
    ctx.stroke();

    // 中段垂落细长苇叶
    if (k % 2 === 0) {
      const midX = px + lean * 0.35 + sway * 0.35;
      const midY = py - h * 0.46;
      const dir = k % 4 === 0 ? 1 : -1;
      ctx.strokeStyle = propSil ? DOMAIN_INK : '#685f3e';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(midX, midY);
      ctx.quadraticCurveTo(midX + dir * 10, midY - 6, midX + dir * 17 + sway * 0.3, midY + 4);
      ctx.stroke();
    }

    // 蓬松水墨芦花穗（3 瓣错落暖白穂簇 + 焦墨细柄）
    if (!silhouetteOnly && !propSil && hVar > 0.28) {
      const plumeAng = Math.atan2(tipY - (py - h * 0.55), tipX - (px + lean * 0.4 + sway * 0.45)) + Math.PI * 0.5;
      ctx.save();
      ctx.translate(tipX, tipY);
      ctx.rotate(plumeAng);
      ctx.fillStyle = '#ddd0af';
      ctx.beginPath(); ctx.ellipse(0, -4.5, 2.3, 6.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f2ead4';
      ctx.beginPath(); ctx.ellipse(-1.2, -5.5, 1.5, 4.4, -0.22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(136, 120, 88, 0.55)';
      ctx.beginPath(); ctx.ellipse(1.1, -3.5, 1.3, 4.0, 0.2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }
}

/** 精绘 6 类室内洞窟门户（破山古庙 / 埋骨古井 / 西崖炭窟 / 霜崖冰窟 / 地下官仓 / 枯河暗渠） */
export function drawContinentPortalInk(ctx, p, {
  time = 0,
  propSil = false,
  silhouetteOnly = false,
  isInkDomain = false,
} = {}) {
  const cid = p.caveId || '';
  ctx.fillStyle = 'rgba(20, 14, 10, 0.34)';
  ctx.beginPath(); ctx.ellipse(10, 7, cid === 'cave_ruined_shrine' ? 92 : 60, cid === 'cave_ruined_shrine' ? 24 : 18, 0, 0, Math.PI * 2); ctx.fill();

  if (cid === 'cave_ruined_shrine') {
    // === 破山古庙：三层青石阶 + 砖砌残墙 + 铜钉朱门 + 双层飞檐黑瓦顶 + 暖灯 ===
    ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.5;
    ctx.fillStyle = propSil ? DOMAIN_INK : '#736556';
    ctx.fillRect(-76, -6, 152, 14); ctx.strokeRect(-76, -6, 152, 14);
    ctx.fillStyle = propSil ? DOMAIN_INK : '#5d5145';
    ctx.fillRect(-64, -15, 128, 10); ctx.strokeRect(-64, -15, 128, 10);

    // 殿墙（迎光/背阴分面 + 砖缝）
    ctx.fillStyle = propSil ? DOMAIN_INK : '#4c3c2f';
    ctx.fillRect(-66, -90, 132, 76); ctx.strokeRect(-66, -90, 132, 76);
    if (!propSil) {
      ctx.fillStyle = '#332820'; ctx.fillRect(14, -90, 52, 76);
      ctx.strokeStyle = 'rgba(22, 16, 12, 0.42)'; ctx.lineWidth = 1.1;
      for (let yy = -72; yy <= -32; yy += 16) {
        ctx.beginPath(); ctx.moveTo(-66, yy); ctx.lineTo(66, yy); ctx.stroke();
      }
    }
    // 朱漆木门框与黑邃殿口
    ctx.fillStyle = propSil ? DOMAIN_INK : '#6f2920';
    ctx.fillRect(-27, -64, 54, 50); ctx.strokeRect(-27, -64, 54, 50);
    ctx.fillStyle = '#120d0a';
    ctx.fillRect(-18, -56, 36, 42);
    if (!silhouetteOnly && !isInkDomain) {
      const g = ctx.createRadialGradient(0, -34, 4, 0, -34, 46);
      g.addColorStop(0, 'rgba(255, 198, 102, 0.48)');
      g.addColorStop(1, 'rgba(255, 150, 58, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(-24, -60, 48, 46);
    }
    drawInkTiledRoof(ctx, 102, -82, -118, { eaveLift: 9, sil: propSil, ribs: 11 });
    drawInkTiledRoof(ctx, 64, -108, -138, { eaveLift: 7, sil: propSil, ribs: 7 });
    if (!silhouetteOnly && !isInkDomain) {
      const sw = Math.sin(time * 2.8 + p.x) * 4;
      ctx.strokeStyle = '#1c1510'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-72, -78); ctx.lineTo(-72 + sw, -60); ctx.stroke();
      ctx.fillStyle = '#efa244'; ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.ellipse(-72 + sw, -55, 5.5, 7.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  } else if (cid === 'cave_dry_well_crypt') {
    // === 枯河埋骨古井：青石井栏 + 木绞架 + 垂井麻绳 + 飘动红布条 ===
    ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.6;
    ctx.fillStyle = propSil ? DOMAIN_INK : '#665b50';
    ctx.beginPath(); ctx.ellipse(0, -8, 34, 16, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = propSil ? DOMAIN_INK : '#4e453d';
    ctx.fillRect(-34, -10, 68, 14);
    ctx.beginPath(); ctx.ellipse(0, 4, 34, 15, 0, 0, Math.PI); ctx.fill(); ctx.stroke();
    ctx.fillStyle = propSil ? DOMAIN_INK : '#7d7063';
    ctx.beginPath(); ctx.ellipse(0, -10, 34, 15, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#120e0c';
    ctx.beginPath(); ctx.ellipse(0, -10, 23, 10, 0, 0, Math.PI * 2); ctx.fill();
    // 木绞架与飘动红布
    ctx.strokeStyle = INK_LINE; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-26, -8); ctx.lineTo(-24, -56);
    ctx.moveTo(26, -8); ctx.lineTo(24, -56);
    ctx.moveTo(-30, -52); ctx.lineTo(30, -52);
    ctx.stroke();
    ctx.strokeStyle = propSil ? DOMAIN_INK : '#b89f72'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(0, -6); ctx.stroke();
    if (!propSil) {
      const wv = Math.sin(time * 3.6 + p.x) * 7;
      ctx.fillStyle = '#b42c22'; ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(22, -50); ctx.quadraticCurveTo(30 + wv * 0.5, -36, 26 + wv, -20);
      ctx.lineTo(19 + wv, -23); ctx.lineTo(17, -50); ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
  } else if (cid === 'cave_west_charcoal' || cid === 'cave_frost_healing') {
    // === 西崖炭窟 / 霜崖冰窟：天然峭壁劈岩洞口（带洞内暖炭微光 / 冰瀑帘幕晶棱） ===
    const isIce = cid === 'cave_frost_healing';
    ctx.fillStyle = propSil ? DOMAIN_INK : (isIce ? '#768c9a' : '#7b5840');
    ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-58, 6); ctx.lineTo(-48, -42); ctx.lineTo(-18, -68); ctx.lineTo(20, -64); ctx.lineTo(52, -38); ctx.lineTo(58, 6);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    if (!propSil) {
      ctx.fillStyle = isIce ? '#9ab6c8' : '#a27754';
      ctx.beginPath();
      ctx.moveTo(-48, -42); ctx.lineTo(-18, -68); ctx.lineTo(6, -65); ctx.lineTo(-14, -44); ctx.lineTo(-34, -22);
      ctx.closePath(); ctx.fill();
    }
    // 幽深岩洞口
    ctx.fillStyle = '#130f0d';
    ctx.beginPath();
    ctx.moveTo(-26, 6); ctx.lineTo(-22, -32); ctx.lineTo(-4, -46); ctx.lineTo(18, -36); ctx.lineTo(24, 6); ctx.closePath();
    ctx.fill();
    if (!silhouetteOnly && !isInkDomain) {
      const gw = ctx.createRadialGradient(0, -16, 3, 0, -16, 34);
      gw.addColorStop(0, isIce ? 'rgba(255, 198, 112, 0.45)' : 'rgba(255, 152, 66, 0.48)');
      gw.addColorStop(1, 'rgba(255, 140, 52, 0)');
      ctx.fillStyle = gw;
      ctx.beginPath(); ctx.arc(0, -16, 34, 0, Math.PI * 2); ctx.fill();
      if (isIce) {
        // 冰瀑冰锥帘幕
        ctx.fillStyle = 'rgba(214, 240, 252, 0.78)';
        for (const ix of [-18, -8, 4, 14]) {
          ctx.beginPath(); ctx.moveTo(ix - 3, -44); ctx.lineTo(ix + 3, -44); ctx.lineTo(ix, -22 + Math.abs(ix) * 0.4); ctx.closePath(); ctx.fill();
        }
      }
    }
  } else {
    // === 枯河暗渠拱门 / 地下官仓地窖口：青石拱券砌块 + 铁栅与苔痕 ===
    ctx.fillStyle = propSil ? DOMAIN_INK : '#544b43';
    ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.arc(0, -34, 52, Math.PI, 0);
    ctx.lineTo(52, 6); ctx.lineTo(-52, 6); ctx.closePath();
    ctx.fill(); ctx.stroke();
    if (!propSil) {
      // 拱券放射状楔石缝
      ctx.strokeStyle = 'rgba(24, 18, 14, 0.48)'; ctx.lineWidth = 1.2;
      for (let k = 1; k < 8; k++) {
        const a = Math.PI + (k / 8) * Math.PI;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 34, -30 + Math.sin(a) * 34);
        ctx.lineTo(Math.cos(a) * 52, -34 + Math.sin(a) * 52);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#130f0e';
    ctx.beginPath();
    ctx.arc(0, -30, 34, Math.PI, 0);
    ctx.lineTo(34, 6); ctx.lineTo(-34, 6); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = propSil ? DOMAIN_INK : '#675e56'; ctx.lineWidth = 2.6;
    for (let gx = -24; gx <= 24; gx += 12) {
      ctx.beginPath(); ctx.moveTo(gx, -58); ctx.lineTo(gx, 6); ctx.stroke();
    }
    ctx.strokeStyle = INK_LINE; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.moveTo(-32, -26); ctx.lineTo(32, -26); ctx.stroke();
  }
}

/** 精绘悬赏榜与雕檐古石碑 */
export function drawContinentStorySpotInk(ctx, s, {
  propSil = false,
  silhouetteOnly = false,
  sprites = null,
} = {}) {
  const spotSp = !propSil && sprites && sprites.getStorySpot ? sprites.getStorySpot(s.storyKind === 'bounty' ? 0 : 1) : null;
  if (spotSp && spotSp.canvas) {
    ctx.drawImage(spotSp.canvas, -spotSp.ax, -spotSp.ay);
    return;
  }
  ctx.fillStyle = 'rgba(20, 15, 11, 0.28)';
  ctx.beginPath(); ctx.ellipse(6, 4, 24, 7.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.4;

  if (s.storyKind === 'bounty') {
    ctx.fillStyle = propSil ? DOMAIN_INK : '#3e2d20';
    ctx.fillRect(-21, -62, 5.5, 64); ctx.strokeRect(-21, -62, 5.5, 64);
    ctx.fillRect(15.5, -62, 5.5, 64); ctx.strokeRect(15.5, -62, 5.5, 64);
    ctx.fillStyle = propSil ? DOMAIN_INK : '#5e4530';
    ctx.fillRect(-23, -58, 46, 32); ctx.strokeRect(-23, -58, 46, 32);
    if (!propSil) {
      ctx.fillStyle = '#efe2c0';
      ctx.fillRect(-17, -54, 34, 24); ctx.strokeRect(-17, -54, 34, 24);
      ctx.fillStyle = '#b62b22'; ctx.fillRect(-7, -49, 14, 4.5);
      ctx.fillStyle = '#362a20'; ctx.fillRect(-12, -41, 24, 2); ctx.fillRect(-10, -37, 20, 2); ctx.fillRect(-8, -33, 14, 2);
    }
    drawInkTiledRoof(ctx, 31, -59, -74, { eaveLift: 4, sil: propSil, ribs: 5, ridge: false });
  } else {
    // 雕檐古石碑（双层基座 + 斜棱碑身 + 风化裂痕 + 翘角碑帽）
    ctx.fillStyle = propSil ? DOMAIN_INK : '#544a40';
    ctx.fillRect(-18, -6, 36, 9); ctx.strokeRect(-18, -6, 36, 9);
    ctx.fillStyle = propSil ? DOMAIN_INK : '#685e53';
    ctx.fillRect(-13, -54, 26, 48); ctx.strokeRect(-13, -54, 26, 48);
    if (!propSil) {
      ctx.fillStyle = '#443d36'; ctx.fillRect(2, -54, 11, 48);
      ctx.fillStyle = 'rgba(232, 212, 174, 0.24)'; ctx.fillRect(-12, -52, 5, 44);
      ctx.fillStyle = 'rgba(220, 198, 158, 0.44)';
      ctx.fillRect(-7, -45, 2, 28); ctx.fillRect(-2, -42, 2, 24);
      ctx.strokeStyle = 'rgba(26, 19, 14, 0.5)'; ctx.lineWidth = 1.0;
      ctx.beginPath(); ctx.moveTo(-12, -22); ctx.lineTo(-4, -18); ctx.lineTo(1, -24); ctx.stroke();
    }
    ctx.fillStyle = propSil ? DOMAIN_INK : '#3e362f';
    ctx.beginPath(); ctx.moveTo(-20, -52); ctx.lineTo(0, -64); ctx.lineTo(20, -52); ctx.closePath();
    ctx.fill(); ctx.stroke();
  }
}

/** 精绘残锋试锋石（斜劈裂开的玄青巨碑 + 碎石基座 + 流金刀意光丝） */
export function drawContinentBladeScarInk(ctx, s, {
  time = 0,
  idx = 0,
  learned = false,
  propSil = false,
  silhouetteOnly = false,
} = {}) {
  ctx.fillStyle = 'rgba(20, 16, 12, 0.32)';
  ctx.beginPath(); ctx.ellipse(2, 4, 28, 10, 0, 0, Math.PI * 2); ctx.fill();

  ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.6;
  // 左半玄青碑体
  ctx.fillStyle = propSil ? DOMAIN_INK : '#46413c';
  ctx.beginPath();
  ctx.moveTo(-18, 3); ctx.lineTo(-13, -58); ctx.lineTo(3, -66); ctx.lineTo(-5, -30); ctx.lineTo(4, 3);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  // 右半斜劈错位碑体
  ctx.fillStyle = propSil ? DOMAIN_INK : '#332f2b';
  ctx.beginPath();
  ctx.moveTo(6, 3); ctx.lineTo(-1, -29); ctx.lineTo(8, -62); ctx.lineTo(17, -54); ctx.lineTo(20, 3);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  if (!learned && !silhouetteOnly) {
    const pulse = 0.65 + Math.sin(time * 4.5 + idx) * 0.35;
    const g = ctx.createRadialGradient(2, -32, 3, 2, -32, 36);
    g.addColorStop(0, `rgba(248, 208, 118, ${(0.38 * pulse).toFixed(3)})`);
    g.addColorStop(1, 'rgba(248, 208, 118, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(2, -32, 36, 0, Math.PI * 2); ctx.fill();

    ctx.strokeStyle = `rgba(252, 220, 134, ${pulse.toFixed(3)})`;
    ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.moveTo(6, -60); ctx.lineTo(-3, -30); ctx.lineTo(5, -4); ctx.stroke();
  }
}

/** 精绘江湖故人行客（阿七 / 老陈 / 小林 — 与主角同源水墨披风斗笠身姿 + 身旁解甲兵器） */
export function drawContinentTravelerInk(ctx, tr, {
  time = 0,
  propSil = false,
  silhouetteOnly = false,
} = {}) {
  const breathe = Math.sin(time * 2.2 + (tr.x || 0) * 0.05) * 1.1;
  ctx.fillStyle = 'rgba(18, 14, 10, 0.30)';
  ctx.beginPath(); ctx.ellipse(2, 3, 19, 7, 0, 0, Math.PI * 2); ctx.fill();

  // 身旁斜倚的解甲兵器
  const tid = tr.travelerId || tr.id || '';
  ctx.strokeStyle = INK_LINE; ctx.lineWidth = 2.8; ctx.lineCap = 'round';
  if (tid.includes('laochen')) {
    // 长枪斜倚
    ctx.beginPath(); ctx.moveTo(14, 2); ctx.lineTo(22, -56); ctx.stroke();
    ctx.fillStyle = propSil ? DOMAIN_INK : '#cfd7dc';
    ctx.beginPath(); ctx.moveTo(22, -65); ctx.lineTo(19, -54); ctx.lineTo(25, -54); ctx.closePath(); ctx.fill();
  } else if (tid.includes('xiaolin')) {
    // 战弓斜倚
    ctx.beginPath(); ctx.moveTo(15, 1); ctx.quadraticCurveTo(25, -22, 16, -44); ctx.stroke();
  } else {
    // 佩刀横搁膝旁
    ctx.beginPath(); ctx.moveTo(-18, -4); ctx.lineTo(18, -11); ctx.stroke();
  }

  // 水墨披风与交领袍服
  ctx.fillStyle = propSil ? DOMAIN_INK : '#2b2520';
  ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-14, 3);
  ctx.quadraticCurveTo(-15, -22, -9, -37 + breathe);
  ctx.lineTo(9, -37 + breathe);
  ctx.quadraticCurveTo(15, -22, 14, 3);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  if (!propSil) {
    // 交领留白与朱砂系带
    ctx.strokeStyle = '#ece1c9'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-4, -35 + breathe); ctx.lineTo(1, -24 + breathe); ctx.lineTo(5, -35 + breathe); ctx.stroke();
    ctx.strokeStyle = '#9f281f'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(-9, -18 + breathe); ctx.lineTo(9, -18 + breathe); ctx.stroke();
  }

  // 头部与低檐竹笠
  ctx.fillStyle = INK_LINE;
  ctx.beginPath(); ctx.arc(0, -42 + breathe, 6.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = propSil ? DOMAIN_INK : '#9a8058';
  ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-20, -44 + breathe);
  ctx.quadraticCurveTo(0, -56 + breathe, 20, -44 + breathe);
  ctx.quadraticCurveTo(0, -40 + breathe, -20, -44 + breathe);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
}

/**
 * Phase B: 地域宝衣秘龛手绘工笔绘制（北域寒玉宝衣龛 / 南河龙渊鳞甲龛）
 * 拾取前：古玉石龛内悬垂微光宝衣缩影；拾取后：归于古朴空龛，全程零飘字！
 */
export function drawAttireShrineInk(ctx, sh, {
  time = 0,
  claimed = false,
  propSil = false,
  silhouetteOnly = false,
} = {}) {
  const isFrost = sh.theme === 'frost';
  const isWind = sh.theme === 'wind';
  const pulse = 0.72 + 0.28 * Math.sin(time * 2.8 + (sh.x || 0) * 0.02);

  ctx.save();
  if (!silhouetteOnly) {
    ctx.fillStyle = 'rgba(20, 16, 12, 0.32)';
    ctx.beginPath(); ctx.ellipse(2, 4, 34, 11, 0, 0, Math.PI * 2); ctx.fill();
  }

  const stoneG = ctx.createLinearGradient(0, -68, 0, 6);
  if (propSil || silhouetteOnly) {
    stoneG.addColorStop(0, '#110f0d'); stoneG.addColorStop(1, '#110f0d');
  } else if (isFrost) {
    stoneG.addColorStop(0, '#96aeb8');
    stoneG.addColorStop(0.55, '#5b727e');
    stoneG.addColorStop(1, '#314048');
  } else if (isWind) {
    stoneG.addColorStop(0, '#c8b68c');
    stoneG.addColorStop(0.55, '#867352');
    stoneG.addColorStop(1, '#443828');
  } else {
    stoneG.addColorStop(0, '#5a7472');
    stoneG.addColorStop(0.55, '#354b4a');
    stoneG.addColorStop(1, '#1f2e2f');
  }
  ctx.fillStyle = stoneG;
  ctx.strokeStyle = '#141210';
  ctx.lineWidth = 1.7;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-26, 4);
  ctx.lineTo(-22, -46);
  ctx.quadraticCurveTo(0, -68, 22, -46);
  ctx.lineTo(26, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = (propSil || silhouetteOnly) ? '#110f0d' : (isFrost ? '#233540' : '#132426');
  ctx.beginPath();
  ctx.moveTo(-14, 0);
  ctx.lineTo(-13, -40);
  ctx.quadraticCurveTo(0, -54, 13, -40);
  ctx.lineTo(14, 0);
  ctx.closePath();
  ctx.fill();

  if (!claimed && !propSil && !silhouetteOnly) {
    const glowG = ctx.createRadialGradient(0, -28, 3, 0, -28, 36);
    if (isFrost) {
      glowG.addColorStop(0, `rgba(196, 242, 255, ${(0.52 * pulse).toFixed(3)})`);
      glowG.addColorStop(0.55, `rgba(104, 198, 224, ${(0.22 * pulse).toFixed(3)})`);
      glowG.addColorStop(1, 'rgba(104, 198, 224, 0)');
    } else if (isWind) {
      glowG.addColorStop(0, `rgba(250, 226, 154, ${(0.52 * pulse).toFixed(3)})`);
      glowG.addColorStop(0.55, `rgba(212, 162, 68, ${(0.22 * pulse).toFixed(3)})`);
      glowG.addColorStop(1, 'rgba(212, 162, 68, 0)');
    } else {
      glowG.addColorStop(0, `rgba(122, 244, 218, ${(0.48 * pulse).toFixed(3)})`);
      glowG.addColorStop(0.55, `rgba(46, 176, 152, ${(0.22 * pulse).toFixed(3)})`);
      glowG.addColorStop(1, 'rgba(46, 176, 152, 0)');
    }
    ctx.fillStyle = glowG;
    ctx.beginPath(); ctx.arc(0, -28, 36, 0, Math.PI * 2); ctx.fill();

    const floatY = Math.sin(time * 2.4) * 2.0;
    ctx.save();
    ctx.translate(0, floatY);
    ctx.fillStyle = isFrost ? '#d8eef6' : (isWind ? '#c6aa7c' : '#1f5456');
    ctx.strokeStyle = isFrost ? '#243c48' : (isWind ? '#4e3c24' : '#5bd2ba');
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(-9, -37);
    ctx.lineTo(9, -37);
    ctx.lineTo(7, -14);
    ctx.lineTo(-7, -14);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = isFrost ? '#eefaff' : (isWind ? '#dfcaa0' : '#2a6c68');
    ctx.beginPath(); ctx.ellipse(-10, -35, 4.5, 3.0, -0.35, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse( 10, -35, 4.5, 3.0,  0.35, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = isFrost ? '#5caac2' : (isWind ? '#e4b252' : '#4ee2c4');
    ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.moveTo(-7, -23); ctx.lineTo(7, -23); ctx.stroke();
    ctx.restore();
  }

  if (!propSil && !silhouetteOnly) {
    ctx.strokeStyle = isFrost ? 'rgba(218, 246, 255, 0.56)' : 'rgba(112, 224, 200, 0.48)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-18, -44); ctx.quadraticCurveTo(0, -61, 18, -44);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Phase C: 区域主「望烽碑 / 观星石台」工笔水墨绘制
 * - 未点亮：巍峨青灰古石烽塔 + 顶上空铜盆与缕缕冷青淡烟（自然地标剪影，吸引远眺探索）；
 * - 已点亮：盆中燃起赤金烽火（零三角形！柔羽火光 + 细丝火星）+ 碑身金红刻纹亮起！
 */
export function drawWatchBeaconInk(ctx, beacon, {
  time = 0,
  lit = false,
  propSil = false,
  silhouetteOnly = false,
  sprites = null,
} = {}) {
  const pulse = 0.78 + 0.22 * Math.sin(time * 3.4 + (beacon.x || 0) * 0.015);
  const sil = Boolean(propSil || silhouetteOnly);
  const isRf = beacon && (beacon.regionId === 'rainforest' || beacon.id === 'beacon_rainforest');
  const wbSp = !sil && sprites ? sprites.getWatchBeacon?.(isRf ? 1 : 0) : null;

  ctx.save();
  if (wbSp && wbSp.canvas) {
    // Phase E1-R4.2c 优先渲染离线斧劈皴水墨望烽碑（青苔石纹、无粗黑几何边框！）
    ctx.drawImage(wbSp.canvas, -wbSp.ax, -wbSp.ay);
    // 碑心「望」古篆刻纹（点亮泛暖金朱辉）
    ctx.strokeStyle = lit
      ? `rgba(255, 212, 118, ${(0.78 * pulse).toFixed(3)})`
      : 'rgba(214, 222, 206, 0.28)';
    ctx.lineWidth = lit ? 1.8 : 1.05;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -82); ctx.lineTo(0, -60);
    ctx.moveTo(-6, -74); ctx.lineTo(6, -74);
    ctx.moveTo(-5, -66); ctx.lineTo(5, -66);
    ctx.stroke();
  } else {
    if (!silhouetteOnly) {
      ctx.fillStyle = 'rgba(18, 14, 10, 0.36)';
      ctx.beginPath(); ctx.ellipse(5, 6, 40, 13, 0, 0, Math.PI * 2); ctx.fill();
    }
    const baseG = ctx.createLinearGradient(-32, -16, 32, 8);
    if (sil) { baseG.addColorStop(0, '#110f0d'); baseG.addColorStop(1, '#110f0d'); }
    else { baseG.addColorStop(0, '#6e6559'); baseG.addColorStop(0.55, '#463f37'); baseG.addColorStop(1, '#2a241f'); }
    ctx.fillStyle = baseG;
    ctx.strokeStyle = '#14110e';
    ctx.lineWidth = 1.65;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-34, 6); ctx.lineTo(-28, -8); ctx.lineTo(28, -8); ctx.lineTo(34, 6);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    const shaftG = ctx.createLinearGradient(-16, -108, 16, -8);
    if (sil) { shaftG.addColorStop(0, '#110f0d'); shaftG.addColorStop(1, '#110f0d'); }
    else { shaftG.addColorStop(0, '#787166'); shaftG.addColorStop(0.48, '#4c463e'); shaftG.addColorStop(1, '#2b2520'); }
    ctx.fillStyle = shaftG;
    ctx.beginPath();
    ctx.moveTo(-20, -8); ctx.lineTo(-14, -92); ctx.lineTo(14, -92); ctx.lineTo(20, -8);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    ctx.fillStyle = sil ? '#110f0d' : '#352f29';
    ctx.beginPath();
    ctx.moveTo(-22, -48); ctx.lineTo(-18, -54); ctx.lineTo(18, -54); ctx.lineTo(22, -48);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    ctx.fillStyle = sil ? '#110f0d' : '#2d2722';
    ctx.beginPath();
    ctx.moveTo(-24, -92); ctx.lineTo(-28, -104); ctx.quadraticCurveTo(0, -98, 28, -104); ctx.lineTo(24, -92);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  }

  // 4) 顶部烽焰 / 淡青古烟（严格零三角形！）
  if (!sil) {
    if (lit) {
      // 柔和暖金烽火体积光 + 细长飘逸飞火丝
      const fg = ctx.createRadialGradient(0, -114, 4, 0, -116, 46);
      fg.addColorStop(0, `rgba(255, 246, 198, ${(0.92 * pulse).toFixed(3)})`);
      fg.addColorStop(0.32, `rgba(248, 134, 38, ${(0.72 * pulse).toFixed(3)})`);
      fg.addColorStop(0.68, `rgba(196, 44, 18, ${(0.32 * pulse).toFixed(3)})`);
      fg.addColorStop(1, 'rgba(140, 24, 12, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.ellipse(0, -118, 34, 40, 0, 0, Math.PI * 2); ctx.fill();

      // 细柔升腾火星丝与一缕淡墨烽烟
      ctx.lineCap = 'round';
      for (let k = 0; k < 5; k++) {
        const ph = (time * (0.65 + k * 0.14) + k * 0.21) % 1;
        const env = Math.sin(ph * Math.PI);
        const sx = (k - 2) * 6 + Math.sin(time * 3.5 + k * 2) * 5 - ph * 14;
        const sy = -106 - ph * 58;
        ctx.strokeStyle = k % 2 === 0
          ? `rgba(255, 224, 126, ${(env * 0.92).toFixed(3)})`
          : `rgba(246, 114, 34, ${(env * 0.85).toFixed(3)})`;
        ctx.lineWidth = 1.7;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 3.5, sy + 7); ctx.stroke();
      }
    } else {
      // 未点亮：三团淡青冷烟缓缓斜升，作为克制的自然地标远景线索
      for (let k = 0; k < 3; k++) {
        const ph = (time * 0.26 + k * 0.33) % 1;
        const env = Math.sin(ph * Math.PI);
        const sx = Math.sin(time * 1.4 + k * 2.1) * 7 - ph * 16;
        const sy = -108 - ph * 48;
        const sr = 8 + ph * 14;
        const sg = ctx.createRadialGradient(sx, sy, 1, sx, sy, sr);
        sg.addColorStop(0, `rgba(222, 232, 228, ${(env * 0.30).toFixed(3)})`);
        sg.addColorStop(1, 'rgba(222, 232, 228, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  ctx.restore();
}
