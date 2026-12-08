// Phase 5 · 优化 Step 2: 大世界建筑、植被、断桥与关闸 2D 手绘水墨精绘器
// 与主角 brushEngine 统一焦墨轮廓 (#18130f)、暖冷体面受光、砖石错缝与飞白笔触，彻底告别简笔画色块！

import { lerp } from '../core/math.js';
import { CLIFF_H } from '../terrain/continentSpec.js';

const INK_LINE = '#19130f';
const INK_SOFT = 'rgba(28, 20, 14, 0.56)';
const DOMAIN_INK = '#110f0d';
const DOMAIN_PAPER = '#f5f1e6';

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
export function drawContinentBridges(ctx, bridges, factsProxy, viewRect, time = 0, renderMode = 'normal') {
  const isDomain = renderMode === 'ink_domain';
  for (let i = 0; i < bridges.length; i++) {
    const b = bridges[i];
    if (Math.max(b.x1, b.x2) < viewRect.x1 - 260 || Math.min(b.x1, b.x2) > viewRect.x2 + 260) continue;
    const active = !b.requiresFact || Boolean(factsProxy[b.requiresFact]);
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

    if (active) {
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
export function drawContinentGatesInk(ctx, gates, factsProxy, viewRect, renderMode = 'normal') {
  const isDomain = renderMode === 'ink_domain';
  for (let i = 0; i < gates.length; i++) {
    const g = gates[i];
    const gx = g.visualX;
    const y1 = g.visualY1 - g.z * CLIFF_H;
    const y2 = g.visualY2 - g.z * CLIFF_H;
    if (gx < viewRect.x1 - 220 || gx > viewRect.x2 + 220 || y2 < viewRect.y1 - 240 || y1 > viewRect.y2 + 240) continue;
    const open = !g.requiresFact || Boolean(factsProxy[g.requiresFact]);
    ctx.save();
    if (isDomain) {
      ctx.shadowColor = DOMAIN_PAPER;
      ctx.shadowBlur = 3.5;
    }

    // 南北两座青石门墩碉座（错缝石块 + 顶檐）
    for (const py of [y1, y2]) {
      ctx.fillStyle = 'rgba(18, 13, 10, 0.34)';
      ctx.fillRect(gx - 24, py - 20 + 8, 52, 46);
      ctx.fillStyle = isDomain ? DOMAIN_INK : '#544a40';
      ctx.strokeStyle = INK_LINE;
      ctx.lineWidth = 1.8;
      ctx.fillRect(gx - 24, py - 26, 48, 52);
      ctx.strokeRect(gx - 24, py - 26, 48, 52);
      if (!isDomain) {
        ctx.fillStyle = '#3b332c';
        ctx.fillRect(gx + 2, py - 26, 22, 52);
        ctx.strokeStyle = INK_SOFT;
        ctx.lineWidth = 1.1;
        for (let r = -12; r <= 14; r += 13) {
          ctx.beginPath(); ctx.moveTo(gx - 24, py + r); ctx.lineTo(gx + 24, py + r); ctx.stroke();
        }
        ctx.fillStyle = '#26201b';
        ctx.fillRect(gx - 27, py - 30, 54, 7);
        ctx.strokeStyle = INK_LINE;
        ctx.strokeRect(gx - 27, py - 30, 54, 7);
      }
    }

    // 地面门槛石槽
    ctx.strokeStyle = isDomain ? DOMAIN_INK : 'rgba(34, 26, 20, 0.68)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(gx, y1 + 22);
    ctx.lineTo(gx, y2 - 22);
    ctx.stroke();

    if (!open) {
      // 玄铁重闸：带竖铁栏、横铆铁条与齿尖
      ctx.fillStyle = 'rgba(16, 12, 10, 0.36)';
      ctx.fillRect(gx - 10, y1 + 22, 26, y2 - y1 - 44);
      ctx.fillStyle = isDomain ? DOMAIN_INK : '#2a2726';
      ctx.strokeStyle = INK_LINE;
      ctx.lineWidth = 1.8;
      ctx.fillRect(gx - 11, y1 + 22, 22, y2 - y1 - 44);
      ctx.strokeRect(gx - 11, y1 + 22, 22, y2 - y1 - 44);
      if (!isDomain) {
        ctx.strokeStyle = '#625a52';
        ctx.lineWidth = 2.0;
        for (let py = y1 + 40; py < y2 - 28; py += 24) {
          ctx.beginPath(); ctx.moveTo(gx - 12, py); ctx.lineTo(gx + 12, py); ctx.stroke();
          ctx.fillStyle = '#8b8072';
          ctx.fillRect(gx - 7, py - 2, 3, 3);
          ctx.fillRect(gx + 4, py - 2, 3, 3);
        }
      }
      const midY = (y1 + y2) * 0.5;
      ctx.fillStyle = '#9e261c';
      ctx.strokeStyle = INK_LINE;
      ctx.lineWidth = 1.6;
      ctx.fillRect(gx - 14, midY - 24, 28, 48);
      ctx.strokeRect(gx - 14, midY - 24, 28, 48);
      ctx.strokeStyle = '#c89b44';
      ctx.lineWidth = 1.0;
      ctx.strokeRect(gx - 11, midY - 21, 22, 42);
      ctx.font = 'bold 13px "Songti SC", serif';
      ctx.fillStyle = '#f8e2b2';
      ctx.textAlign = 'center';
      ctx.fillText('铁', gx, midY - 5);
      ctx.fillText('闸', gx, midY + 14);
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
  propSil = false,
  silhouetteOnly = false,
  isInkDomain = false,
} = {}) {
  const seed = (p.x || 0) * 0.13 + (p.y || 0) * 0.07;

  if (p.type === 'archway') {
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
    // 精绘废茶棚（柱础 + 竹帘 + 瓦檐飞翘 + 茶桌铜壶 + 老马斗笠剪影 + 暖黄纸灯）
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
    // 老马斗笠剪影
    ctx.fillStyle = '#1b1613';
    ctx.fillRect(18, -36, 20, 32);
    ctx.beginPath(); ctx.arc(28, -44, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = propSil ? DOMAIN_INK : '#5e4d36';
    ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(11, -46); ctx.quadraticCurveTo(28, -59, 45, -46); ctx.closePath(); ctx.fill(); ctx.stroke();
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
    // 精绘残破夯土青砖残墙（阶梯乱石基 + 错缝残砖 + 缺口立面厚度 + 焦墨轮廓）
    const w = p.w || 140;
    const h = p.h || 42;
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
    // === 精绘锻铁火盆 / 青铜三足香炉（告别单色小黑块！） ===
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
    // === 精绘传统雕檐古石灯（阶梯底座 + 束腰石柱 + 棂格灯笼室 + 翘檐宝珠顶 + 暖光晕） ===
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
    // === 精绘国画苍松（告别三个光秃绿椭圆！虬曲树根 + 变宽枯笔枝干 + 鳞片松皮 + 四层攒针松冠） ===
    const sc = p.scale || 1;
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
  } else if (p.type === 'grass_tuft') {
    const sway = Math.sin(time * 2.6 + p.x * 0.02) * 5;
    ctx.strokeStyle = propSil ? DOMAIN_INK : '#6f603a';
    ctx.lineWidth = 1.65; ctx.lineCap = 'round';
    for (let g = -2; g <= 2; g++) {
      const h = 13 + ((g + 3) % 3) * 6;
      ctx.beginPath();
      ctx.moveTo(g * 4, 0);
      ctx.quadraticCurveTo(g * 5 + sway * 0.4, -h * 0.6, g * 8 + sway, -h);
      ctx.stroke();
    }
  } else if (p.type === 'altar_ring') {
    ctx.strokeStyle = propSil ? 'rgba(17, 15, 13, 0.52)' : 'rgba(92, 74, 54, 0.48)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(0, 0, 145, 74, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = propSil ? 'rgba(17, 15, 13, 0.34)' : 'rgba(186, 146, 86, 0.36)';
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.ellipse(0, 0, 118, 60, 0, 0, Math.PI * 2); ctx.stroke();
  } else if (p.type === 'pillar') {
    // 精绘青石雕柱（阶梯柱础 + 柱身刻槽与风化裂纹 + 斗笠柱帽）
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
    // 精绘丹霞风蚀巨岩（多棱岩面 + 沉积纹 + 斧劈暗缝 + 焦墨轮廓）
    const sc = p.scale || 1;
    ctx.scale(sc, sc);
    ctx.fillStyle = 'rgba(22, 16, 12, 0.30)';
    ctx.beginPath(); ctx.ellipse(8, 5, 40, 14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = propSil ? DOMAIN_INK : '#8c694d';
    ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-36, 3); ctx.lineTo(-26, -22); ctx.lineTo(-8, -34); ctx.lineTo(12, -37); ctx.lineTo(34, -13); ctx.lineTo(30, 4);
    ctx.closePath();
    ctx.fill();
    if (!propSil) {
      ctx.fillStyle = '#523b2c';
      ctx.beginPath();
      ctx.moveTo(6, -35); ctx.lineTo(12, -37); ctx.lineTo(34, -13); ctx.lineTo(30, 4); ctx.lineTo(-1, 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#b48b65';
      ctx.beginPath();
      ctx.moveTo(-26, -22); ctx.lineTo(-8, -34); ctx.lineTo(10, -35); ctx.lineTo(4, -20); ctx.lineTo(-14, -13);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(34, 20, 12, 0.56)'; ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-22, -10); ctx.lineTo(18, -14);
      ctx.moveTo(-4, -32); ctx.lineTo(0, -14); ctx.lineTo(6, 2);
      ctx.stroke();
    }
    ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-36, 3); ctx.lineTo(-26, -22); ctx.lineTo(-8, -34); ctx.lineTo(12, -37); ctx.lineTo(34, -13); ctx.lineTo(30, 4);
    ctx.closePath();
    ctx.stroke();
  } else if (p.type === 'dead_tree') {
    const sc = p.scale || 1;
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
  ctx.fillStyle = 'rgba(20, 14, 10, 0.30)';
  ctx.beginPath(); ctx.ellipse(2, 4, 26, 10.5, 0, 0, Math.PI * 2); ctx.fill();

  // 7 块手绘不规则焦黑围石（带焦墨勾边与迎光石面）
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + 0.25;
    const sx = Math.cos(a) * 16;
    const sy = Math.sin(a) * 6.8 + 1;
    const rx = 5.2 + hashProp(seed + k * 5.1) * 2.2;
    const ry = 3.2 + hashProp(seed + k * 7.3) * 1.4;
    ctx.fillStyle = propSil ? DOMAIN_INK : (k % 2 === 0 ? '#574c42' : '#433a32');
    ctx.strokeStyle = INK_LINE;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(sx - rx, sy + ry * 0.2);
    ctx.lineTo(sx - rx * 0.5, sy - ry);
    ctx.lineTo(sx + rx * 0.6, sy - ry * 0.8);
    ctx.lineTo(sx + rx, sy + ry * 0.3);
    ctx.lineTo(sx + rx * 0.2, sy + ry * 0.9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 灰烬焦炭底
  ctx.fillStyle = propSil ? DOMAIN_INK : (isLit ? '#4a2216' : '#3a3430');
  ctx.beginPath(); ctx.ellipse(0, 0, 12, 5, 0, 0, Math.PI * 2); ctx.fill();

  // 交叉焦木柴堆（带焦墨外框）
  ctx.strokeStyle = INK_LINE; ctx.lineWidth = 6.2; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-13, 3); ctx.lineTo(11, -7);
  ctx.moveTo(13, 3); ctx.lineTo(-11, -7);
  ctx.moveTo(-4, 4); ctx.lineTo(3, -10);
  ctx.stroke();
  if (!propSil) {
    ctx.strokeStyle = '#4e3522'; ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-13, 3); ctx.lineTo(11, -7);
    ctx.moveTo(13, 3); ctx.lineTo(-11, -7);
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

/** 精绘芦苇潜行掩体（彻底删除突兀褐色大椭圆底盘！改为柔羽径向草影 + 弯垂苇叶 + 蓬松手绘芦花穗） */
export function drawContinentReedPatchInk(ctx, rd, {
  time = 0,
  propSil = false,
  silhouetteOnly = false,
} = {}) {
  const rx = rd.rx || 140;
  const ry = rd.ry || 70;
  const seed = (rd.x || 0) * 0.07 + (rd.y || 0) * 0.13;

  // 柔和渐隐的湿地草根暗影（边缘羽化至 0，彻底告别生硬棕色大椭圆！）
  if (!silhouetteOnly && !propSil) {
    const sg = ctx.createRadialGradient(0, 2, rx * 0.12, 0, 2, rx * 0.96);
    sg.addColorStop(0, 'rgba(68, 58, 36, 0.20)');
    sg.addColorStop(0.62, 'rgba(84, 72, 46, 0.09)');
    sg.addColorStop(1, 'rgba(84, 72, 46, 0)');
    ctx.save();
    ctx.scale(1, ry / Math.max(1, rx));
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.arc(0, 2, rx * 0.96, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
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
} = {}) {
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
