// Phase 2: 崖边俯瞰极远地标视差天际线层 + Style C 谷底限高云海（z <= 1.25, alpha <= 0.34）

import { clamp } from '../core/math.js';
import { CLIFF_H, SKYLINE_LANDMARKS } from './continentSpec.js';

/** 绘制低谷限高流动云海（硬限高 z <= 1.25 且不透明度 <= 0.34，绝不遮挡高处建筑与烟柱） */
export function drawValleyMistLayer(ctx, clouds, { time = 0, mistScale = 1.0, camX = 0, camY = 0, viewW = 1280, viewH = 720, zoom = 1.0 }) {
  const halfW = (viewW * 0.5) / zoom + 360;
  const halfH = (viewH * 0.5) / zoom + 260;

  ctx.save();
  for (let i = 0; i < clouds.length; i++) {
    const m = clouds[i];
    const zClamped = Math.min(1.25, m.z);
    const sy = m.y - zClamped * CLIFF_H;
    if (Math.abs(m.x - camX) > halfW + m.rx || Math.abs(sy - camY) > halfH + m.ry) continue;
    const alpha = clamp(m.alpha * mistScale, 0.04, 0.34);
    const driftY = Math.sin(time * 0.35 + i) * 6;
    const g = ctx.createRadialGradient(m.x, sy + driftY, m.rx * 0.12, m.x, sy + driftY, m.rx);
    g.addColorStop(0, `rgba(222, 232, 238, ${alpha.toFixed(3)})`);
    g.addColorStop(0.65, `rgba(210, 224, 232, ${(alpha * 0.55).toFixed(3)})`);
    g.addColorStop(1, 'rgba(210, 224, 232, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(m.x, sy + driftY, m.rx, m.ry, 0, 0, Math.PI * 2);
    ctx.fill();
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
}) {
  if (overlookStrength < 0.14) return;
  // 面向正南/东南深谷俯瞰时，屏幕上方是主角身后的平地而非远方天际，避免剪影悬空浮在台地上
  const skyFade = clamp((0.45 - overlookDirY) / 0.55, 0, 1);
  if (skyFade < 0.05) return;
  const alpha = clamp((overlookStrength - 0.14) / 0.86, 0, 1) * 0.52 * skyFade;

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
