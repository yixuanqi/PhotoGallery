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
    } else if (lm.kind === 'steppe_beacon') {
      ctx.fillStyle = 'rgba(66, 56, 42, 0.62)';
      ctx.beginPath();
      ctx.moveTo(-22, 4); ctx.lineTo(-14, -30); ctx.lineTo(14, -30); ctx.lineTo(22, 4);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(228, 134, 62, 0.55)';
      ctx.beginPath(); ctx.arc(0, -34, 7, 0, Math.PI * 2); ctx.fill();
    } else if (lm.kind === 'thunder_altar') {
      ctx.fillStyle = 'rgba(42, 34, 58, 0.68)';
      ctx.beginPath();
      ctx.moveTo(-36, 4); ctx.lineTo(-22, -26); ctx.lineTo(0, -42); ctx.lineTo(22, -26); ctx.lineTo(36, 4);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(186, 158, 242, 0.72)';
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(0, -48); ctx.lineTo(-4, -34); ctx.lineTo(3, -24); ctx.stroke();
    } else if (lm.kind === 'waterfall_plume') {
      ctx.fillStyle = 'rgba(164, 206, 216, 0.56)';
      ctx.fillRect(-16, -34, 32, 38);
      ctx.fillStyle = 'rgba(236, 246, 250, 0.58)';
      ctx.beginPath(); ctx.ellipse(0, 2, 34, 10, 0, 0, Math.PI * 2); ctx.fill();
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

function hasWorldFact(worldFacts, key) {
  if (!worldFacts || !key) return false;
  if (typeof worldFacts.get === 'function') return Boolean(worldFacts.get(key));
  if (typeof worldFacts.has === 'function') return worldFacts.has(key);
  return Boolean(worldFacts[key]);
}

function hasLitCampfire(litCampfires, id) {
  if (!litCampfires || !id) return false;
  if (typeof litCampfires.has === 'function') return litCampfires.has(id);
  if (Array.isArray(litCampfires)) return litCampfires.includes(id);
  return Boolean(litCampfires[id]);
}

function shortestAngleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

function shortAnchorName(raw) {
  if (!raw) return '远方';
  const s = String(raw).replace(/\s+/g, '');
  const split = s.split('·');
  const last = split[split.length - 1] || s;
  return last.length > 5 ? last.slice(0, 5) : last;
}

function skylineGlyph(kind) {
  if (kind === 'citadel_silhouette') return '城';
  if (kind === 'snow_peaks' || kind === 'danxia_pillars' || kind === 'sword_peak') return '峰';
  if (kind === 'mother_tree_skyline') return '木';
  if (kind === 'waterfall_plume') return '瀑';
  if (kind === 'steppe_beacon') return '烽';
  if (kind === 'thunder_altar') return '雷';
  return '烟';
}

/**
 * 计算塞尔达式常驻水墨远山方位罗盘的 2~3 个精选空间锚点：
 * - 永远给玩家 1 个最近探索目标（未点亮营火 / 未点亮望烽）+ 1~2 座不同方位的宏观山岳/巨观地标
 * - 确保即便身处最空旷的草原/沙海/雨林走廊，无需打开大地图也随时知道东南西北有什么地标
 */
export function computeHorizonCompassItems({
  hero,
  campfires = [],
  litCampfires = null,
  watchBeacons = [],
  worldFacts = null,
  maxItems = 3,
} = {}) {
  if (!hero || !Number.isFinite(hero.x) || !Number.isFinite(hero.y)) return [];
  const cap = clamp(Math.floor(maxItems || 3), 2, 3);
  const chosen = [];

  // 1) 优先挑选 1 处最近未点亮营火或未点亮望烽（260px ~ 11000px 范围内）
  let bestLocal = null;
  let bestLocalScore = Infinity;
  for (let i = 0; i < campfires.length; i++) {
    const c = campfires[i];
    if (!c || !Number.isFinite(c.x) || !Number.isFinite(c.y)) continue;
    const d = Math.hypot(c.x - hero.x, c.y - hero.y);
    if (d < 260 || d > 11000) continue;
    const lit = hasLitCampfire(litCampfires, c.id);
    const score = lit ? d * 2.15 : d * 0.85;
    if (score < bestLocalScore) {
      bestLocalScore = score;
      bestLocal = {
        id: c.id || `camp_${i}`,
        label: shortAnchorName(c.name || c.label || '篝火'),
        glyph: '火',
        category: lit ? 'fire_lit' : 'fire',
        x: c.x,
        y: c.y,
        dist: d,
      };
    }
  }
  for (let i = 0; i < watchBeacons.length; i++) {
    const wb = watchBeacons[i];
    if (!wb || !Number.isFinite(wb.x) || !Number.isFinite(wb.y)) continue;
    if (hasWorldFact(worldFacts, wb.factKey)) continue;
    const d = Math.hypot(wb.x - hero.x, wb.y - hero.y);
    if (d < 280 || d > 13000) continue;
    const score = d * 0.92;
    if (score < bestLocalScore) {
      bestLocalScore = score;
      bestLocal = {
        id: wb.id || `beacon_${i}`,
        label: shortAnchorName(wb.name || wb.label || '望烽'),
        glyph: '烽',
        category: 'beacon',
        x: wb.x,
        y: wb.y,
        dist: d,
      };
    }
  }

  const pushEntry = (raw) => {
    const dx = raw.x - hero.x;
    const dy = raw.y - hero.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    chosen.push({
      id: raw.id,
      label: raw.label,
      glyph: raw.glyph,
      category: raw.category,
      angle: Math.atan2(dy, dx),
      dist,
      steps: Math.max(10, Math.round(dist / 32)),
      dirX: dx / dist,
      dirY: dy / dist,
    });
  };

  if (bestLocal) pushEntry(bestLocal);

  // 2) 补齐不同方位的宏观山岳/奇观天际线地标（总计 2~3 项，彼此方位角间隔 >= 0.72 rad）
  const macroCandidates = [];
  for (let i = 0; i < SKYLINE_LANDMARKS.length; i++) {
    const lm = SKYLINE_LANDMARKS[i];
    const dx = lm.x - hero.x;
    const dy = lm.y - hero.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 320) continue;
    macroCandidates.push({
      id: lm.id,
      label: lm.shortLabel || shortAnchorName(lm.label),
      glyph: skylineGlyph(lm.kind),
      category: 'landmark',
      x: lm.x,
      y: lm.y,
      dist,
      angle: Math.atan2(dy, dx),
    });
  }
  macroCandidates.sort((a, b) => a.dist - b.dist);

  for (let pass = 0; pass < 2 && chosen.length < cap; pass++) {
    const minSep = pass === 0 ? 0.72 : 0.28;
    for (let i = 0; i < macroCandidates.length && chosen.length < cap; i++) {
      const cand = macroCandidates[i];
      if (chosen.some((ex) => ex.id === cand.id)) continue;
      if (chosen.some((ex) => shortestAngleDiff(ex.angle, cand.angle) < minSep)) continue;
      pushEntry(cand);
    }
  }

  // 按东西左右方位排序（西在左、东在右），读起来贴合自然空间直觉
  chosen.sort((a, b) => a.dirX - b.dirX);
  return chosen;
}

/**
 * 渲染顶部常驻极简水墨远山方位罗盘条（仿《旷野之息》顶部视觉锚定但不遮视野）：
 * - 自动避让 Boss 血条、天象大地图、开场幕、玄墨领域与极窄屏幕
 */
export function drawHorizonCompassBar(ctx, {
  slot = null,
  viewW = 1280,
  viewH = 720,
  hero = null,
  regionLabel = '',
  campfires = [],
  litCampfires = null,
  watchBeacons = [],
  worldFacts = null,
  renderMode = 'normal',
} = {}) {
  if (!ctx || !hero || renderMode === 'ink_domain' || !Number.isFinite(viewW) || viewW < 420) return;
  const maxItems = viewW < 760 ? 2 : 3;
  const items = computeHorizonCompassItems({
    hero,
    campfires,
    litCampfires,
    watchBeacons,
    worldFacts,
    maxItems,
  });
  if (items.length === 0) return;

  ctx.save();
  ctx.font = '12px "Songti SC", "STSong", serif';
  ctx.textAlign = 'left';

  const chipTexts = items.map((it) => `${it.label} ${it.steps}步`);
  const chipWidths = chipTexts.map((txt) => 35 + ctx.measureText(txt).width);
  const gap = 18;
  const padX = 16;
  let contentW = 0;
  for (let i = 0; i < chipWidths.length; i++) {
    contentW += chipWidths[i] + (i > 0 ? gap : 0);
  }
  const avail = slot ? slot.width : viewW - 40;
  while (items.length && contentW + padX * 2 > avail) {
    items.pop();
    contentW -= chipWidths.pop() + gap;
  }
  if (!items.length) { ctx.restore(); return; }
  const barW = contentW + padX * 2;
  const barH = 26;
  const desired = (viewW - barW) * 0.5;
  const barX = Math.round(slot ? Math.max(slot.x, Math.min(slot.x + avail - barW, desired)) : desired);
  const barY = slot ? slot.y : 12;

  // 1) 轻淡宣纸暗墨卷轴底条
  ctx.fillStyle = 'rgba(18, 14, 10, 0.72)';
  ctx.strokeStyle = 'rgba(214, 174, 110, 0.42)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, 13);
  ctx.fill();
  ctx.stroke();

  // 顶部细微金线收边
  ctx.strokeStyle = 'rgba(244, 214, 148, 0.24)';
  ctx.beginPath();
  ctx.moveTo(barX + 18, barY + 1.5);
  ctx.lineTo(barX + barW - 18, barY + 1.5);
  ctx.stroke();

  // 2) 逐个绘制方向锚点芯片（实时旋转小箭 + 地标短名 + 步距）
  let cursorX = barX + (barW - contentW) * 0.5;
  const midY = barY + barH * 0.5;

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const txt = chipTexts[i];
    const isHot = it.category === 'fire' || it.category === 'beacon';

    if (i > 0) {
      ctx.strokeStyle = 'rgba(216, 178, 114, 0.34)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cursorX - gap * 0.5, midY - 4);
      ctx.lineTo(cursorX - gap * 0.5, midY + 4);
      ctx.stroke();
    }

    // 实时指向旋转箭镞
    ctx.save();
    ctx.translate(cursorX + 8, midY);
    ctx.rotate(it.angle);
    ctx.fillStyle = isHot ? '#f6c86a' : '#d8cdb4';
    ctx.strokeStyle = 'rgba(16, 11, 7, 0.85)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(6.5, 0);
    ctx.lineTo(-3.8, -4.0);
    ctx.lineTo(-1.4, 0);
    ctx.lineTo(-3.8, 4.0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 类别印记单字
    ctx.fillStyle = it.category === 'fire'
      ? '#f39c4f'
      : it.category === 'beacon'
        ? '#eb6a4e'
        : '#a9c6bc';
    ctx.fillText(it.glyph, cursorX + 17, midY + 4);

    // 名称与步距
    ctx.fillStyle = isHot ? '#faebd0' : '#dfd2b8';
    ctx.fillText(txt, cursorX + 33, midY + 4);

    cursorX += chipWidths[i] + gap;
  }

  ctx.restore();
}
