// Phase 2: 崖边俯瞰极远地标视差天际线层 + Style C 谷底限高云海（z <= 1.25, alpha <= 0.34）

import { clamp } from '../core/math.js';
import { CLIFF_H, SKYLINE_LANDMARKS } from './continentSpec.js';

let _valleyMistStamp = null;
function getValleyMistStamp() {
  if (_valleyMistStamp) return _valleyMistStamp;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const gctx = c.getContext('2d');
  const g = gctx.createRadialGradient(64, 64, 5, 64, 64, 64);
  g.addColorStop(0, 'rgba(222, 232, 238, 0.78)');
  g.addColorStop(0.55, 'rgba(210, 224, 232, 0.34)');
  g.addColorStop(1, 'rgba(210, 224, 232, 0)');
  gctx.fillStyle = g;
  gctx.fillRect(0, 0, 128, 128);
  _valleyMistStamp = c;
  return c;
}

/** 绘制低谷限高流动云海（硬限高 z <= 1.25 且不透明度 <= 0.34，预烘软雾贴图零每帧渐变分配！） */
export function drawValleyMistLayer(ctx, clouds, { time = 0, mistScale = 1.0, camX = 0, camY = 0, viewW = 1280, viewH = 720, zoom = 1.0, heroZ = 1.0 }) {
  const halfW = (viewW * 0.5) / zoom + 420;
  const halfH = (viewH * 0.5) / zoom + 320;

  ctx.save();
  for (let i = 0; i < clouds.length; i++) {
    const m = clouds[i];
    const zClamped = Math.min(1.25, m.z);
    const baseSy = m.y - zClamped * CLIFF_H;
    // 高度视差：当主角立于更高崖顶时，谷底云海以轻微滞后感相对移动，立刻产生三维深渊感！
    const depthGap = clamp((heroZ || 0) - zClamped, 0, 2.0);
    const px = m.x + (camX - m.x) * (depthGap * 0.075);
    const py = baseSy + (camY - baseSy) * (depthGap * 0.075);
    if (Math.abs(px - camX) > halfW + m.rx || Math.abs(py - camY) > halfH + m.ry) continue;
    const alpha = clamp(m.alpha * mistScale, 0.04, 0.34);
    const driftY = Math.sin(time * 0.35 + i) * 6;
    if (!Number.isFinite(px) || !Number.isFinite(py) || m.rx <= 4) continue;
    const stamp = getValleyMistStamp();
    if (stamp) {
      ctx.globalAlpha = alpha;
      ctx.drawImage(stamp, px - m.rx, py + driftY - m.ry, m.rx * 2, m.ry * 2);
    }
  }
  ctx.restore();
}

/**
 * 崖边俯瞰态叠加轻量远景天际线剪影层：
 * 仅在面向北侧/西侧/东侧远山天际线时于屏幕最上方淡墨呈现（面向正南/东南俯视谷底时不悬浮在身后台地上！），
 * 并自动执行横向防重叠排布（间距 >= 220 px），杜绝地标与文字互相叠压。
 */
export function drawOverlookSkylineLayer(ctx, {
  overlookStrength = 0,
  overlookDirX = 0,
  overlookDirY = 0,
  playerX = 11600,
  playerY = 9600,
  viewW = 1280,
  viewH = 720,
  time = 0,
  scenicPanorama = false,
  visibility = 1.0,
}) {
  if (overlookStrength < 0.14 || !Number.isFinite(viewW) || !Number.isFinite(viewH) || viewW < 64) return;
  const visMul = clamp(visibility, 0.18, 1.0);
  // 面向正南/东南深谷俯瞰时避免剪影悬空；静坐绝景台全景模式允许完整呈现远山画卷
  const skyFade = scenicPanorama ? 1.0 : clamp((0.45 - overlookDirY) / 0.55, 0, 1);
  if (skyFade < 0.05) return;
  const alpha = clamp((overlookStrength - 0.14) / 0.86, 0, 1) * (scenicPanorama ? 0.64 : 0.52) * skyFade * visMul;

  ctx.save();
  ctx.globalAlpha = alpha;

  // 顶部极淡墨远山雾带
  const horizonY = Math.round(viewH * 0.11);
  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY + 64);
  skyGrad.addColorStop(0, 'rgba(36, 28, 22, 0.36)');
  skyGrad.addColorStop(0.65, 'rgba(72, 62, 54, 0.10)');
  skyGrad.addColorStop(1, 'rgba(72, 62, 54, 0)');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, viewW, horizonY + 64);

  // 静坐入画时叠加一层极轻的远山连绵墨影（《旷野之息》式远景纵深感）
  if (scenicPanorama) {
    ctx.fillStyle = 'rgba(44, 38, 34, 0.24)';
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 24);
    for (let x = 0; x <= viewW + 80; x += 80) {
      const ridge = Math.sin(x * 0.0055 + playerX * 0.0003) * 16 + Math.cos(x * 0.011 - playerY * 0.0002) * 9;
      ctx.lineTo(x, horizonY - 4 - ridge);
    }
    ctx.lineTo(viewW, horizonY + 28);
    ctx.closePath();
    ctx.fill();
  }

  // 收集符合方位条件的远景地标并按横向位置排序、自动推开间距（>= 220 px 零重叠）
  const items = [];
  for (let i = 0; i < SKYLINE_LANDMARKS.length; i++) {
    const lm = SKYLINE_LANDMARKS[i];
    const dx = lm.x - playerX;
    const dy = lm.y - playerY;
    const dist = Math.hypot(dx, dy);
    if (dist < 2200) continue;
    const ux = dx / dist;
    const uy = dy / dist;
    const align = ux * overlookDirX + uy * overlookDirY;
    if (align < 0.32) continue;
    const perp = -overlookDirY * ux + overlookDirX * uy;
    const rawSx = clamp(viewW * 0.5 + perp * viewW * 0.38, 170, viewW - 170);
    items.push({ lm, sx: rawSx, weight: clamp((align - 0.32) / 0.55, 0, 1) });
  }
  items.sort((a, b) => a.sx - b.sx);
  for (let i = 1; i < items.length; i++) {
    if (items[i].sx - items[i - 1].sx < 220) {
      const mid = (items[i].sx + items[i - 1].sx) * 0.5;
      items[i - 1].sx = clamp(mid - 110, 140, viewW - 360);
      items[i].sx = clamp(mid + 110, 360, viewW - 140);
    }
  }

  for (let i = 0; i < items.length; i++) {
    const { lm, sx, weight } = items[i];
    const sy = horizonY + 18;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.globalAlpha = alpha * weight;

    if (lm.kind === 'citadel_silhouette') {
      ctx.fillStyle = 'rgba(34, 30, 32, 0.62)';
      ctx.fillRect(-44, -12, 88, 14);
      ctx.beginPath();
      ctx.moveTo(-54, -10); ctx.quadraticCurveTo(0, -32, 54, -10); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-34, -22); ctx.quadraticCurveTo(0, -42, 34, -22); ctx.closePath(); ctx.fill();
    } else if (lm.kind === 'soot_plume' || lm.kind === 'white_smoke') {
      const isSoot = lm.kind === 'soot_plume';
      for (let k = 0; k < 5; k++) {
        const cyc = (time * 0.22 + k * 0.2) % 1;
        const px = Math.sin(cyc * 4 + k) * 9 + cyc * 14;
        const py = -cyc * 48;
        ctx.fillStyle = isSoot
          ? `rgba(34, 30, 28, ${((1 - cyc) * 0.44).toFixed(3)})`
          : `rgba(236, 228, 214, ${((1 - cyc) * 0.42).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, 5 + cyc * 12, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (lm.kind === 'snow_peaks') {
      ctx.fillStyle = 'rgba(176, 194, 208, 0.48)';
      ctx.beginPath();
      ctx.moveTo(-110, 4); ctx.lineTo(-44, -36); ctx.lineTo(10, -12); ctx.lineTo(62, -42); ctx.lineTo(126, 4);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(242, 248, 254, 0.65)';
      ctx.beginPath();
      ctx.moveTo(-60, -24); ctx.lineTo(-44, -36); ctx.lineTo(-30, -26); ctx.closePath();
      ctx.moveTo(46, -30); ctx.lineTo(62, -42); ctx.lineTo(78, -29); ctx.closePath();
      ctx.fill();
    } else if (lm.kind === 'sword_peak') {
      ctx.fillStyle = 'rgba(46, 52, 58, 0.62)';
      ctx.beginPath(); ctx.moveTo(-24, 4); ctx.lineTo(-4, -36); ctx.lineTo(14, -28); ctx.lineTo(26, 4); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(232, 242, 248, 0.65)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, -44); ctx.lineTo(0, -14); ctx.stroke();
    } else if (lm.kind === 'danxia_pillars') {
      ctx.fillStyle = 'rgba(112, 68, 44, 0.56)';
      ctx.fillRect(-38, -28, 18, 32);
      ctx.fillRect(-10, -38, 22, 42);
      ctx.fillRect(22, -24, 16, 28);
    } else if (lm.kind === 'mother_tree_skyline') {
      // 苍翠雨林中心「擎天建木 · 盘根母榕」极远天际线巨木剪影
      ctx.fillStyle = 'rgba(20, 56, 46, 0.68)';
      ctx.beginPath();
      ctx.moveTo(-24, 4); ctx.quadraticCurveTo(-12, -14, -10, -34);
      ctx.lineTo(10, -34); ctx.quadraticCurveTo(12, -14, 24, 4);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(28, 86, 66, 0.62)';
      ctx.beginPath();
      ctx.ellipse(-28, -32, 26, 12, -0.1, 0, Math.PI * 2);
      ctx.ellipse(28, -30, 24, 11, 0.1, 0, Math.PI * 2);
      ctx.ellipse(0, -40, 38, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(232, 214, 150, 0.45)';
      ctx.beginPath(); ctx.ellipse(0, -44, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
    }

    ctx.font = '11px "Songti SC", "STSong", serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(24, 18, 14, 0.65)';
    ctx.lineWidth = 2.4;
    ctx.strokeText(lm.label, 0, 16);
    ctx.fillStyle = 'rgba(248, 236, 208, 0.88)';
    ctx.fillText(lm.label, 0, 16);
    ctx.restore();
  }

  ctx.restore();
}
