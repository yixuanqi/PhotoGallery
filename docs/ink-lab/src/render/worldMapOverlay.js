// 无缝连续大世界手绘生宣舆图与《江湖风闻 · 三才刀装录》渲染层
import { INK } from './brushEngine.js';
import { BLADE_SCARS } from '../narrative/worldFacts.js';
import { HERO_INSCRIPTIONS, MAP_STAMP_TYPES, RUMOR_ENTRIES } from '../combat/heroBuild.js';
import {
  DEFAULT_REGION_ID,
  getRegionDef,
  listRegionDefs,
  resolveRegionAtPoint,
  SEAMLESS_CHASMS,
  SEAMLESS_OUTER_PROPS,
  SEAMLESS_WATER_ZONES,
  SEAMLESS_WORLD_BOUNDS,
  VALID_REGION_IDS,
  WALKABLE_SECTORS,
} from '../world/worldRegions.js';

import { CAMPFIRE_DEFS, CAMPFIRE_IDS, DEFAULT_CAMPFIRE_ID } from '../core/saveMemory.js';
import {
  BASIN_DEFS,
  INDOOR_PORTAL_SPECS,
  resolveBasinAtPoint,
  WATERFALL_PASSAGES,
  WORLD_H,
  WORLD_W,
} from '../terrain/continentSpec.js';
import { OVERVIEW_H, OVERVIEW_W } from '../terrain/macroLut.js';
import {
  FOG_GRID_H,
  FOG_GRID_W,
  WATCH_BEACON_SPECS,
} from '../world/mapFogSystem.js';

let _fogLayerCanvas = null;
let _fogLayerCtx = null;
let _fogCachedVersion = -1;

/** 按 mapFog.version 懒烘焙生宣水墨云海迷雾层（仅在足迹擦雾或望烽开图变化时重绘，零每帧开销！） */
function getOrBakeInkFogCanvas(mapFog) {
  if (typeof document === 'undefined' || !mapFog) return null;
  const fw = 400;
  const fh = 250;
  if (!_fogLayerCanvas) {
    _fogLayerCanvas = document.createElement('canvas');
    _fogLayerCanvas.width = fw;
    _fogLayerCanvas.height = fh;
    _fogLayerCtx = _fogLayerCanvas.getContext('2d');
  }
  if (_fogCachedVersion === mapFog.version) return _fogLayerCanvas;
  _fogCachedVersion = mapFog.version;

  const fctx = _fogLayerCtx;
  fctx.save();
  fctx.setTransform(1, 0, 0, 1, 0, 0);
  fctx.globalCompositeOperation = 'source-over';
  fctx.clearRect(0, 0, fw, fh);

  // 1) 未探疆域底色：古旧生宣淡灰墨云幕（完全遮盖未知地形轮廓）
  const baseG = fctx.createLinearGradient(0, 0, fw, fh);
  baseG.addColorStop(0, 'rgba(226, 214, 186, 0.96)');
  baseG.addColorStop(0.5, 'rgba(214, 200, 170, 0.96)');
  baseG.addColorStop(1, 'rgba(202, 186, 154, 0.97)');
  fctx.fillStyle = baseG;
  fctx.fillRect(0, 0, fw, fh);

  // 2) 手绘流动水墨云团与远山淡影（赋予未探区域国画留白意境，绝非死板黑幕！）
  for (let i = 0; i < 26; i++) {
    const cx = ((i * 73.7 + 19) % fw);
    const cy = ((i * 47.3 + 13) % fh);
    const rx = 26 + (i % 5) * 11;
    const ry = 12 + (i % 4) * 5;
    const cg = fctx.createRadialGradient(cx, cy, 3, cx, cy, rx);
    if (i % 3 === 0) {
      cg.addColorStop(0, 'rgba(132, 120, 102, 0.24)');
      cg.addColorStop(1, 'rgba(132, 120, 102, 0)');
    } else {
      cg.addColorStop(0, 'rgba(248, 240, 220, 0.38)');
      cg.addColorStop(1, 'rgba(248, 240, 220, 0)');
    }
    fctx.fillStyle = cg;
    fctx.beginPath();
    fctx.ellipse(cx, cy, rx, ry, (i % 3 - 1) * 0.16, 0, Math.PI * 2);
    fctx.fill();
  }
  // 几笔淡墨山峦波纹线
  fctx.strokeStyle = 'rgba(104, 92, 76, 0.16)';
  fctx.lineWidth = 1.2;
  for (let r = 0; r < 5; r++) {
    const by = 24 + r * 36;
    fctx.beginPath();
    fctx.moveTo(0, by);
    for (let x = 0; x <= fw; x += 24) {
      fctx.lineTo(x, by + Math.sin(x * 0.045 + r * 1.9) * 6.5);
    }
    fctx.stroke();
  }

  // 3) 以 destination-out 柔性笔刷抠出已走过足迹与已点亮望烽碑的流域！
  fctx.globalCompositeOperation = 'destination-out';
  const sx = fw / FOG_GRID_W;
  const sy = fh / FOG_GRID_H;
  const grid = mapFog.grid;
  for (let gy = 0; gy < FOG_GRID_H; gy++) {
    const rowOff = gy * FOG_GRID_W;
    for (let gx = 0; gx < FOG_GRID_W; gx++) {
      const v = grid[rowOff + gx];
      if (v < 24) continue;
      const a = Math.min(1, v / 220);
      const px = (gx + 0.5) * sx;
      const py = (gy + 0.5) * sy;
      const rad = Math.max(sx, sy) * 1.85;
      const rg = fctx.createRadialGradient(px, py, rad * 0.28, px, py, rad);
      rg.addColorStop(0, `rgba(0, 0, 0, ${a.toFixed(3)})`);
      rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      fctx.fillStyle = rg;
      fctx.beginPath();
      fctx.arc(px, py, rad, 0, Math.PI * 2);
      fctx.fill();
    }
  }

  // 已点亮望烽碑的整片流域用「内芯全清 + 沿边界有机水墨云团羽化」取代生硬直角矩形框！
  for (const b of BASIN_DEFS) {
    if (!mapFog.isBasinRevealed(b.id)) continue;
    const x1 = (b.x1 / WORLD_W) * fw;
    const y1 = (b.y1 / WORLD_H) * fh;
    const x2 = (b.x2 / WORLD_W) * fw;
    const y2 = (b.y2 / WORLD_H) * fh;
    const bw = x2 - x1;
    const bh = y2 - y1;
    const pad = Math.min(7, bw * 0.16, bh * 0.16);
    if (bw > pad * 2 && bh > pad * 2) {
      fctx.fillStyle = 'rgba(0, 0, 0, 1)';
      fctx.beginPath();
      fctx.roundRect(x1 + pad, y1 + pad, bw - pad * 2, bh - pad * 2, pad * 0.9);
      fctx.fill();
    }
    const stampCloudEdge = (ex, ey, idx) => {
      const r = 9.5 + ((idx * 7) % 5) * 1.4;
      const rg = fctx.createRadialGradient(ex, ey, r * 0.34, ex, ey, r);
      rg.addColorStop(0, 'rgba(0, 0, 0, 1)');
      rg.addColorStop(0.65, 'rgba(0, 0, 0, 0.72)');
      rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      fctx.fillStyle = rg;
      fctx.beginPath();
      fctx.arc(ex, ey, r, 0, Math.PI * 2);
      fctx.fill();
    };
    const step = 7.5;
    let idx = 0;
    for (let x = x1 + 3; x <= x2 - 3; x += step) {
      const wv1 = Math.sin(x * 0.19 + b.code) * 2.6;
      const wv2 = Math.cos(x * 0.17 + b.code * 2) * 2.6;
      stampCloudEdge(x, y1 + 3 + wv1, idx++);
      stampCloudEdge(x, y2 - 3 + wv2, idx++);
    }
    for (let y = y1 + 3; y <= y2 - 3; y += step) {
      const wv1 = Math.sin(y * 0.21 + b.code * 3) * 2.6;
      const wv2 = Math.cos(y * 0.18 + b.code * 4) * 2.6;
      stampCloudEdge(x1 + 3 + wv1, y, idx++);
      stampCloudEdge(x2 - 3 + wv2, y, idx++);
    }
  }

  fctx.restore();
  return _fogLayerCanvas;
}

function wrapMapText(ctx, text, maxW, maxLines = 2) {
  if (!text) return [];
  const chars = Array.from(String(text));
  const lines = [];
  let cur = '';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const test = cur + ch;
    if (cur && ctx.measureText(test).width > maxW) {
      if (lines.length + 1 >= maxLines) {
        let trimmed = cur;
        while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxW) trimmed = trimmed.slice(0, -1);
        lines.push(`${trimmed}…`);
        return lines;
      }
      lines.push(cur);
      cur = ch;
    } else {
      cur = test;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
}

function computeMapProjection(viewW, viewH) {
  const compact = viewH <= 520 || viewW <= 920;
  const isTouch = typeof document !== 'undefined' && Boolean(document.body?.classList?.contains('touch-device'));
  const marginX = compact ? 8 : 18;
  const marginY = compact ? 6 : 14;
  const scrollW = Math.min(920, viewW - marginX * 2);
  const scrollH = Math.min(620, viewH - marginY * 2);
  const sx = Math.round((viewW - scrollW) * 0.5);
  const sy = Math.round((viewH - scrollH) * 0.5);
  const padX = compact ? 14 : 26;
  const capsuleSafeRight = isTouch ? 122 : padX;

  const btnH = compact ? 27 : 28;
  const btnY = sy + (compact ? 10 : 19);
  const closeBtn = { x: sx + padX, y: btnY, w: compact ? 58 : 62, h: btnH };

  const rightEdge = sx + scrollW - Math.max(padX, capsuleSafeRight);
  const tabW = compact ? (isTouch ? 86 : 110) : 162;
  const compW = compact ? (isTouch ? 74 : 90) : 120;
  const btnGap = compact ? 6 : 10;
  const tabBtn = { x: rightEdge - tabW, y: btnY, w: tabW, h: btnH };
  const compBtn = { x: tabBtn.x - btnGap - compW, y: btnY, w: compW, h: btnH };

  // 紧凑横屏（手机 780×360 ~ 932×430）：采用「左信息栏 + 右大画幅 1.6:1 舆图」黄金双栏，舆图面积暴增 2.2 倍！
  const useSideLayout = compact && scrollW >= 540;
  const headerBottom = sy + (compact ? 43 : 72);
  const sideRect = useSideLayout
    ? {
        x: sx + padX,
        y: headerBottom + 6,
        w: Math.max(176, Math.min(212, Math.round(scrollW * 0.255))),
        h: scrollH - (headerBottom + 6 - sy) - 12,
      }
    : null;

  // 紧凑双栏下，左侧栏内置 2×2 直选四印按钮（疑 / 险 / 宝 / 胜），点击即切章！
  const stampGridBtns = [];
  if (useSideLayout && sideRect) {
    const gPad = 8;
    const gGap = 6;
    const gW = Math.floor((sideRect.w - gPad * 2 - gGap) * 0.5);
    const gH = 24;
    const gTop = sideRect.y + sideRect.h - 24 - gH * 2 - gGap;
    for (let i = 0; i < MAP_STAMP_TYPES.length && i < 4; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      stampGridBtns.push({
        id: MAP_STAMP_TYPES[i].id,
        label: MAP_STAMP_TYPES[i].label,
        color: MAP_STAMP_TYPES[i].color,
        x: sideRect.x + gPad + col * (gW + gGap),
        y: gTop + row * (gH + gGap),
        w: gW,
        h: gH,
      });
    }
  }

  const subY = sy + (compact ? 47 : 62);
  const stampBtn = useSideLayout
    ? null
    : {
        x: rightEdge - 96,
        y: subY - 15,
        w: 96,
        h: 22,
      };

  const mapX1 = useSideLayout ? (sideRect.x + sideRect.w + 10) : (sx + padX);
  const mapX2 = sx + scrollW - padX;
  const mapY1 = useSideLayout ? (headerBottom + 6) : (sy + 78);
  const mapY2 = useSideLayout ? (sy + scrollH - 12) : (sy + scrollH - 104);
  const scale = Math.min((mapX2 - mapX1) / WORLD_W, (mapY2 - mapY1) / WORLD_H);
  const mapOffX = (mapX1 + mapX2) * 0.5 - (WORLD_W * 0.5) * scale;
  const mapOffY = (mapY1 + mapY2) * 0.5 - (WORLD_H * 0.5) * scale;
  return {
    compact, isTouch, useSideLayout, padX, scrollW, scrollH, sx, sy,
    mapX1, mapX2, mapY1, mapY2, scale, mapOffX, mapOffY,
    closeBtn, compBtn, tabBtn, stampBtn, stampGridBtns, sideRect, headerBottom, subY,
  };
}

function hitRect(mx, my, r) {
  return Boolean(r && mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h);
}

/** 将舆图上的鼠标/触屏点击坐标反算为真实世界坐标；若命中顶栏钮、印章钮或已点亮营火则优先返回对应动作！ */
export function screenPointToWorldOnMap(mx, my, viewW, viewH, { litCampfires = null } = {}) {
  const p = computeMapProjection(viewW, viewH);
  if (hitRect(mx, my, p.closeBtn)) return { hitClose: true };
  if (hitRect(mx, my, p.tabBtn)) return { hitTabToggle: true };
  if (hitRect(mx, my, p.compBtn)) return { hitOpenCompendium: true };
  if (p.stampBtn && hitRect(mx, my, p.stampBtn)) return { hitCycleStamp: true };
  for (let i = 0; i < p.stampGridBtns.length; i++) {
    if (hitRect(mx, my, p.stampGridBtns[i])) {
      return { hitStampId: p.stampGridBtns[i].id };
    }
  }

  const mapW = WORLD_W * p.scale;
  const mapH = WORLD_H * p.scale;
  if (mx < p.mapOffX || mx > p.mapOffX + mapW || my < p.mapOffY || my > p.mapOffY + mapH) return null;

  // 优先检测是否点击任意已点亮营火（移动端适当放大命中半径至 22px，支持舆图一键缩地驿行！）
  let bestCamp = null;
  let bestD = p.isTouch ? 22 : 16;
  for (let i = 0; i < CAMPFIRE_IDS.length; i++) {
    const cid = CAMPFIRE_IDS[i];
    const isLit = litCampfires ? litCampfires.has(cid) : (cid === DEFAULT_CAMPFIRE_ID);
    if (!isLit) continue;
    const c = CAMPFIRE_DEFS[cid];
    const cx = p.mapOffX + c.x * p.scale;
    const cy = p.mapOffY + c.y * p.scale;
    const d = Math.hypot(mx - cx, my - cy);
    if (d < bestD) { bestD = d; bestCamp = cid; }
  }
  if (bestCamp) {
    return { hitCampfireId: bestCamp };
  }

  return {
    wx: (mx - p.mapOffX) / p.scale,
    wy: (my - p.mapOffY) / p.scale,
  };
}

/**
 * 无缝连续大世界手绘生宣舆图 & 《江湖风闻 · 三才刀装录》双页长卷（按 Tab 展开/收起，按 Q 翻页）
 */
export function drawInkWorldMapOverlay(ctx, viewW, viewH, {
  currentRegionId = DEFAULT_REGION_ID,
  visitedRegions = new Set([DEFAULT_REGION_ID]),
  hero = null,
  bossDefeated = false,
  timeLabel = '暮沙残阳',
  learnedScars = [],
  earnedSeals = [],
  worldFacts = null,
  heroBuild = null,
  mapPage = 'map',
  activeStampType = 'puzzle',
  restPoints = null,
  continent = null,
  litCampfires = null,
  mapFog = null,
} = {}) {
  ctx.save();
  ctx.fillStyle = 'rgba(18, 14, 10, 0.74)';
  ctx.fillRect(0, 0, viewW, viewH);

  const proj = computeMapProjection(viewW, viewH);
  const {
    compact, isTouch, useSideLayout, padX, scrollW, scrollH, sx, sy, scale, mapOffX, mapOffY,
    closeBtn, compBtn, tabBtn, stampBtn, stampGridBtns, sideRect, headerBottom, subY,
  } = proj;

  const parchment = ctx.createLinearGradient(sx, sy, sx + scrollW, sy + scrollH);
  parchment.addColorStop(0, '#efe3c6');
  parchment.addColorStop(0.55, '#e5d4b0');
  parchment.addColorStop(1, '#d6c198');
  ctx.fillStyle = parchment;
  ctx.strokeStyle = '#3a2c1e';
  ctx.lineWidth = compact ? 1.8 : 2.4;
  ctx.beginPath();
  ctx.roundRect(sx, sy, scrollW, scrollH, 8);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(58, 44, 30, 0.42)';
  ctx.lineWidth = 1.0;
  ctx.strokeRect(sx + 8, sy + 8, scrollW - 16, scrollH - 16);

  // 左侧原生「← 返回」印钮
  ctx.fillStyle = 'rgba(156, 43, 34, 0.14)';
  ctx.strokeStyle = 'rgba(142, 40, 30, 0.65)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.roundRect(closeBtn.x, closeBtn.y, closeBtn.w, closeBtn.h, 5);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = compact ? 'bold 11px "Songti SC", serif' : 'bold 12px "Songti SC", serif';
  ctx.fillStyle = '#7a1e16';
  ctx.fillText('← 返回', closeBtn.x + closeBtn.w * 0.5, closeBtn.y + (compact ? 16.5 : 18.5));

  // 右上「万物墨录」直达按钮（严格避让移动端右上胶囊）
  ctx.fillStyle = 'rgba(42, 88, 76, 0.14)';
  ctx.strokeStyle = '#2a5c50';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.roundRect(compBtn.x, compBtn.y, compBtn.w, compBtn.h, 5);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = compact ? 'bold 11px "Songti SC", serif' : 'bold 12px "Songti SC", serif';
  ctx.fillStyle = '#1d4a40';
  ctx.fillText((isTouch || compact) ? '万物墨录' : '万物墨录 · B', compBtn.x + compBtn.w * 0.5, compBtn.y + (compact ? 16.5 : 18.5));

  // 右上翻页签按钮（点击或按 Q 在「疆域舆图」与「风闻·刀装」间翻页）
  ctx.fillStyle = 'rgba(156, 43, 34, 0.14)';
  ctx.strokeStyle = '#8c281e';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.roundRect(tabBtn.x, tabBtn.y, tabBtn.w, tabBtn.h, 5);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = compact ? 'bold 11px "Songti SC", serif' : 'bold 12px "Songti SC", serif';
  ctx.fillStyle = '#7a1e16';
  const tabLabel = (isTouch || compact)
    ? (mapPage === 'map' ? '风闻 · 刀装' : '疆域舆图')
    : (mapPage === 'map' ? 'Q · 翻阅《风闻·刀装》' : 'Q · 返回《疆域舆图》');
  ctx.fillText(tabLabel, tabBtn.x + tabBtn.w * 0.5, tabBtn.y + (compact ? 16.5 : 18.5));

  const titleX = closeBtn.x + closeBtn.w + (compact ? 10 : 14);
  const titleMaxW = Math.max(80, compBtn.x - titleX - 10);

  if (mapPage === 'rumors') {
    ctx.textAlign = 'left';
    ctx.font = compact ? 'bold 15.5px "Songti SC", "STSong", serif' : 'bold 20px "Songti SC", "STSong", serif';
    ctx.fillStyle = '#201811';
    ctx.fillText(compact ? '江湖风闻 · 三才刀装' : '江 湖 风 闻 录  ·  三 才 刀 装', titleX, closeBtn.y + (compact ? 18 : 22));

    if (useSideLayout) {
      ctx.strokeStyle = 'rgba(58, 44, 30, 0.24)';
      ctx.lineWidth = 1.0;
      ctx.beginPath(); ctx.moveTo(sx + padX, headerBottom); ctx.lineTo(sx + scrollW - padX, headerBottom); ctx.stroke();

      // 移动端双栏《风闻·刀装》：左栏三才刀装与行囊材料，右栏江湖风闻手札（零拥挤！）
      const bSt = heroBuild ? heroBuild.state : null;
      const colY = headerBottom + 8;
      const colH = scrollH - (colY - sy) - 12;
      const leftW = Math.round((scrollW - padX * 2 - 12) * 0.43);
      const rightX = sx + padX + leftW + 12;
      const rightW = scrollW - padX * 2 - leftW - 12;

      ctx.fillStyle = 'rgba(38, 28, 18, 0.05)';
      ctx.strokeStyle = 'rgba(58, 44, 30, 0.22)';
      ctx.beginPath(); ctx.roundRect(sx + padX, colY, leftW, colH, 6); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(rightX, colY, rightW, colH, 6); ctx.fill(); ctx.stroke();

      let ly = colY + 20;
      ctx.fillStyle = '#7c2218';
      ctx.font = 'bold 12px "Songti SC", serif';
      ctx.fillText('【行囊与古剑魄】', sx + padX + 10, ly);
      ly += 19;
      if (bSt) {
        ctx.fillStyle = '#4e3722';
        ctx.font = '11px "Songti SC", serif';
        ctx.fillText(`古剑魄 ×${bSt.swordSouls}  ·  枯苇绒 ×${bSt.materials.reed_herb}`, sx + padX + 12, ly);
        ly += 17;
        ctx.fillText(`霜髓晶 ×${bSt.materials.frost_grass}  ·  赤硝铁 ×${bSt.materials.iron_nitre}`, sx + padX + 12, ly);
        ly += 22;
        ctx.strokeStyle = 'rgba(66, 52, 38, 0.18)';
        ctx.beginPath(); ctx.moveTo(sx + padX + 10, ly - 10); ctx.lineTo(sx + padX + leftW - 10, ly - 10); ctx.stroke();
        ctx.fillStyle = '#7c2218';
        ctx.font = 'bold 12px "Songti SC", serif';
        ctx.fillText('【三才刀装】', sx + padX + 10, ly + 4);
        ly += 22;
        for (const [slotKey, slotLabel] of [['guard', '刀镡'], ['tassel', '刀穗'], ['clasp', '鞘扣']]) {
          const eqId = bSt.equipped[slotKey];
          const info = eqId ? HERO_INSCRIPTIONS[eqId] : null;
          ctx.fillStyle = '#261b12';
          ctx.font = 'bold 11.5px "Songti SC", serif';
          ctx.fillText(`${slotLabel}：${info ? info.name : '未佩'}`, sx + padX + 12, ly);
          if (info && info.shortDesc) {
            ctx.fillStyle = 'rgba(54, 42, 30, 0.80)';
            ctx.font = '10.5px "Songti SC", serif';
            const dLines = wrapMapText(ctx, info.shortDesc, leftW - 24, 1);
            if (dLines[0]) ctx.fillText(dLines[0], sx + padX + 12, ly + 14);
            ly += 34;
          } else {
            ly += 22;
          }
        }
      }

      let ry = colY + 20;
      ctx.fillStyle = '#7c2218';
      ctx.font = 'bold 12px "Songti SC", serif';
      ctx.fillText('【沿途所闻手札】', rightX + 10, ry);
      ry += 20;
      const activeRumors = RUMOR_ENTRIES.filter((r) => worldFacts && r.check(worldFacts, visitedRegions));
      if (!activeRumors.length) {
        ctx.font = '11.5px "Songti SC", serif';
        ctx.fillStyle = 'rgba(68, 54, 40, 0.76)';
        const empLines = wrapMapText(ctx, '风沙初起，尚未听闻关外秘辛。不妨与废茶棚老马叙话，或留心戍卒碑铭。', rightW - 22, 3);
        for (let li = 0; li < empLines.length; li++) ctx.fillText(empLines[li], rightX + 12, ry + li * 18);
      } else {
        for (const rm of activeRumors) {
          if (ry > colY + colH - 26) break;
          ctx.font = 'bold 11.5px "Songti SC", serif';
          ctx.fillStyle = '#2c1d12';
          ctx.fillText(`◆ ${rm.title}`, rightX + 10, ry);
          ctx.font = '10.5px "Songti SC", serif';
          ctx.fillStyle = 'rgba(52, 40, 28, 0.86)';
          const rLines = wrapMapText(ctx, rm.text, rightW - 26, 2);
          for (let li = 0; li < rLines.length; li++) ctx.fillText(rLines[li], rightX + 18, ry + 15 + li * 14);
          ry += 18 + rLines.length * 15;
        }
      }
      ctx.restore();
      return;
    }

    const bSt = heroBuild ? heroBuild.state : null;
    ctx.font = '12.5px "Songti SC", serif';
    ctx.fillStyle = '#5a3e28';
    const soulTxt = bSt
      ? `古剑魄 ×${bSt.swordSouls}  |  枯苇绒 ×${bSt.materials.reed_herb} · 霜髓晶 ×${bSt.materials.frost_grass} · 赤硝铁 ×${bSt.materials.iron_nitre}`
      : '';
    const soulLines = wrapMapText(ctx, soulTxt, scrollW - padX * 2, 1);
    if (soulLines[0]) ctx.fillText(soulLines[0], sx + padX, subY);

    let curY = subY + 28;
    if (bSt) {
      ctx.font = 'bold 13.5px "Songti SC", serif';
      ctx.fillStyle = '#7c2218';
      ctx.fillText('【当前三才刀装】', sx + padX, curY);
      curY += 22;
      for (const [slotKey, slotLabel] of [['guard', '刀镡'], ['tassel', '刀穗'], ['clasp', '鞘扣']]) {
        const eqId = bSt.equipped[slotKey];
        const info = eqId ? HERO_INSCRIPTIONS[eqId] : null;
        ctx.font = 'bold 12.5px "Songti SC", serif';
        ctx.fillStyle = '#261b12';
        ctx.fillText(`${slotLabel}：${info ? info.name : '未佩'}`, sx + padX + 6, curY);
        ctx.font = '12px "Songti SC", serif';
        ctx.fillStyle = 'rgba(54, 42, 30, 0.85)';
        if (info) {
          const descLines = wrapMapText(ctx, `— ${info.shortDesc}`, scrollW - padX * 2 - 120, 1);
          if (descLines[0]) ctx.fillText(descLines[0], sx + padX + 118, curY);
        }
        curY += 22;
      }
    }

    ctx.strokeStyle = 'rgba(66, 52, 38, 0.26)';
    ctx.beginPath(); ctx.moveTo(sx + padX, curY + 2); ctx.lineTo(sx + scrollW - padX, curY + 2); ctx.stroke();

    curY += 24;
    ctx.font = 'bold 13.5px "Songti SC", serif';
    ctx.fillStyle = '#7c2218';
    ctx.fillText('【沿途所闻手札】', sx + padX, curY);
    const activeRumors = RUMOR_ENTRIES.filter((r) => worldFacts && r.check(worldFacts, visitedRegions));
    let ry = curY + 26;
    if (!activeRumors.length) {
      ctx.font = '12.5px "Songti SC", serif';
      ctx.fillStyle = 'rgba(68, 54, 40, 0.72)';
      const empLines = wrapMapText(ctx, '风沙初起，尚未听闻关外秘辛。不妨与废茶棚老马叙话，或留心戍卒碑铭。', scrollW - padX * 2 - 12, 2);
      for (let li = 0; li < empLines.length; li++) ctx.fillText(empLines[li], sx + padX + 6, ry + li * 17);
    } else {
      const rumorMaxW = scrollW - padX * 2 - 24;
      for (const rm of activeRumors) {
        if (ry > sy + scrollH - 36) break;
        ctx.font = 'bold 12.5px "Songti SC", serif';
        ctx.fillStyle = '#2c1d12';
        ctx.fillText(`◆ ${rm.title}`, sx + padX + 4, ry);
        ctx.font = '12px "Songti SC", serif';
        ctx.fillStyle = 'rgba(52, 40, 28, 0.86)';
        const rLines = wrapMapText(ctx, rm.text, rumorMaxW, 2);
        for (let li = 0; li < rLines.length; li++) {
          ctx.fillText(rLines[li], sx + padX + 18, ry + 16 + li * 15);
        }
        ry += 20 + rLines.length * 16;
      }
    }

    ctx.textAlign = 'center';
    ctx.font = '11.5px "Songti SC", serif';
    ctx.fillStyle = 'rgba(54, 42, 30, 0.74)';
    ctx.fillText(isTouch ? '轻触「← 返回」收卷 · 轻触右上「疆域舆图」切页' : '按 Q 返回舆图 · 按 Tab / Esc 收卷', sx + scrollW * 0.5, sy + scrollH - 16);
    ctx.restore();
    return;
  }

  // 标题与当前所处流域（自动裁剪适配宽度，永不与按钮重叠！）
  ctx.textAlign = 'left';
  ctx.font = compact ? 'bold 15.5px "Songti SC", "STSong", serif' : 'bold 20px "Songti SC", "STSong", serif';
  ctx.fillStyle = '#201811';
  const mapTitleStr = compact ? '赤沙悬墨 · 疆域舆图' : '赤 沙 悬 墨 · 五 万 六 千 尺 疆 域 舆 图';
  const fitTitle = wrapMapText(ctx, mapTitleStr, titleMaxW, 1)[0] || '疆域舆图';
  ctx.fillText(fitTitle, titleX, closeBtn.y + (compact ? 18 : 22));

  const curBasin = hero ? resolveBasinAtPoint(hero.x, hero.y) : BASIN_DEFS[0];
  const litCount = litCampfires ? litCampfires.size : 1;
  const fogPct = mapFog ? Math.round(mapFog.getExploredRatio() * 100) : 100;
  const litBeaconsCnt = mapFog ? mapFog.getLitBeaconIds().length : WATCH_BEACON_SPECS.length;
  const stampTypeObj = MAP_STAMP_TYPES.find((t) => t.id === activeStampType) || MAP_STAMP_TYPES[2];

  if (useSideLayout) {
    ctx.strokeStyle = 'rgba(58, 44, 30, 0.24)';
    ctx.lineWidth = 1.0;
    ctx.beginPath(); ctx.moveTo(sx + padX, headerBottom); ctx.lineTo(sx + scrollW - padX, headerBottom); ctx.stroke();
  } else {
    ctx.font = '12px "Songti SC", "STSong", serif';
    ctx.fillStyle = 'rgba(54, 42, 30, 0.84)';
    const subTxt = `${curBasin.name} · ${timeLabel} · 探索 ${fogPct}% · 望烽 ${litBeaconsCnt}/${WATCH_BEACON_SPECS.length} · 营火 ${litCount}/${CAMPFIRE_IDS.length}`;
    const subMaxW = Math.max(120, (stampBtn ? stampBtn.x : (sx + scrollW - padX)) - (sx + padX) - 10);
    const subLine = wrapMapText(ctx, subTxt, subMaxW, 1)[0] || subTxt;
    ctx.fillText(subLine, sx + padX, subY);

    if (stampBtn) {
      ctx.fillStyle = 'rgba(156, 43, 34, 0.10)';
      ctx.strokeStyle = 'rgba(140, 42, 32, 0.48)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.roundRect(stampBtn.x, stampBtn.y, stampBtn.w, stampBtn.h, 4);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.font = 'bold 11.5px "Songti SC", serif';
      ctx.fillStyle = '#7a1e16';
      ctx.fillText(
        isTouch ? `目印：${stampTypeObj.label}` : `目印[1-4]：${stampTypeObj.label}`,
        stampBtn.x + stampBtn.w * 0.5,
        stampBtn.y + 15,
      );
    }
  }

  const toM = (wx, wy) => ({ x: wx * scale + mapOffX, y: wy * scale + mapOffY });

  // 1. 渲染 Layer 0 全大陆 32,000 × 19,000 真实等高线/地貌舆图底图
  const mapW = WORLD_W * scale;
  const mapH = WORLD_H * scale;
  if (continent && continent.macroLut && continent.macroLut.overviewCanvas) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(mapOffX, mapOffY, mapW, mapH, 4);
    ctx.clip();
    ctx.drawImage(continent.macroLut.overviewCanvas, 0, 0, OVERVIEW_W, OVERVIEW_H, mapOffX, mapOffY, mapW, mapH);
    ctx.fillStyle = 'rgba(232, 212, 174, 0.14)';
    ctx.fillRect(mapOffX, mapOffY, mapW, mapH);
    ctx.restore();
  }
  ctx.strokeStyle = 'rgba(58, 44, 30, 0.72)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(mapOffX, mapOffY, mapW, mapH);

  const isRevealed = (wx, wy) => (!mapFog ? true : mapFog.isPointRevealed(wx, wy));

  // 2. 流域水墨地名题款（仅显露已开图或当前所处流域，未探流域隐于水墨云海之中！）
  ctx.save();
  ctx.textAlign = 'center';
  for (const b of BASIN_DEFS) {
    const isCur = b.id === curBasin.id;
    const basinKnown = !mapFog || mapFog.isBasinRevealed(b.id) || isCur;
    if (!basinKnown) continue;
    const p1 = toM(b.x1, b.y1);
    const p2 = toM(b.x2, b.y2);
    const cx = (p1.x + p2.x) * 0.5;
    const cy = (p1.y + p2.y) * 0.5 + (b.id === 'citadel_stairs' ? 30 : 3);
    const label = b.id === 'citadel_stairs' ? '玄石登阶' : b.name.split('·')[0].trim();
    ctx.font = `bold ${isCur ? 12.5 : 10.5}px "Songti SC", "STSong", serif`;
    ctx.strokeStyle = 'rgba(239, 227, 198, 0.78)';
    ctx.lineWidth = 3.2;
    ctx.strokeText(label, cx, cy);
    ctx.fillStyle = isCur ? '#8a1e16' : 'rgba(34, 25, 17, 0.86)';
    ctx.fillText(label, cx, cy);
    if (isCur) {
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = '#a8261c';
      ctx.fillRect(cx - tw * 0.5 - 12, cy - 9, 8, 8);
    }
  }
  ctx.restore();

  // 3. 12 处独立营火（仅已点亮或已擦雾区域显露）与 4 处室内门户
  for (const id of CAMPFIRE_IDS) {
    const c = CAMPFIRE_DEFS[id];
    const isLit = litCampfires ? litCampfires.has(id) : (id === DEFAULT_CAMPFIRE_ID);
    if (!isLit && !isRevealed(c.x, c.y)) continue;
    const p = toM(c.x, c.y);
    ctx.save();
    if (isLit) {
      ctx.fillStyle = 'rgba(255, 152, 48, 0.34)';
      ctx.beginPath(); ctx.arc(p.x, p.y, 7.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#eb7b22';
      ctx.beginPath(); ctx.arc(p.x, p.y, 4.0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff5dc';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(56, 46, 36, 0.45)';
      ctx.beginPath(); ctx.arc(p.x, p.y, 3.0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(220, 200, 168, 0.65)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
    ctx.restore();
  }
  for (const pt of INDOOR_PORTAL_SPECS) {
    if (!isRevealed(pt.x, pt.y)) continue;
    const p = toM(pt.x, pt.y);
    ctx.save();
    ctx.fillStyle = '#3696b4';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 4.5);
    ctx.lineTo(p.x + 4.5, p.y);
    ctx.lineTo(p.x, p.y + 4.5);
    ctx.lineTo(p.x - 4.5, p.y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 3.5 全大陆 26 处精雕据点状态（未肃清为淡墨菱点，已肃清为暖金朱印圆标）
  let clearedShCount = 0;
  const shList = continent && Array.isArray(continent.strongholds) ? continent.strongholds : [];
  for (let i = 0; i < shList.length; i++) {
    const sh = shList[i];
    const isClr = Boolean(sh.cleared || (worldFacts && sh.aftermath?.clearFact && worldFacts.has(sh.aftermath.clearFact)));
    if (isClr) clearedShCount += 1;
    if (!isClr && !isRevealed(sh.anchor.x, sh.anchor.y)) continue;
    const sp = toM(sh.anchor.x, sh.anchor.y);
    ctx.save();
    if (isClr) {
      ctx.fillStyle = 'rgba(218, 166, 68, 0.88)';
      ctx.strokeStyle = '#7c2218';
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.arc(sp.x, sp.y, 3.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(64, 48, 36, 0.52)';
      ctx.strokeStyle = 'rgba(220, 198, 160, 0.72)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(sp.x, sp.y - 3.4);
      ctx.lineTo(sp.x + 3.4, sp.y);
      ctx.lineTo(sp.x, sp.y + 3.4);
      ctx.lineTo(sp.x - 3.4, sp.y);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  // 3.8 全大陆 8 处江湖绝景台（未访为淡青空心小山印，已访为暖翠金星标）
  let seenVistaCount = 0;
  const vistaList = continent && continent.scenicVistas ? continent.scenicVistas.vistas : [];
  for (let i = 0; i < vistaList.length; i++) {
    const v = vistaList[i];
    const seen = Boolean(v.discovered || (worldFacts && worldFacts.has(v.factKey)));
    if (seen) seenVistaCount += 1;
    if (!seen && !isRevealed(v.x, v.y)) continue;
    const vp = toM(v.x, v.y);
    ctx.save();
    if (seen) {
      ctx.fillStyle = '#3c9684';
      ctx.strokeStyle = '#f8e6b4';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(vp.x, vp.y - 4.4);
      ctx.lineTo(vp.x + 4.4, vp.y + 3.2);
      ctx.lineTo(vp.x - 4.4, vp.y + 3.2);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(54, 118, 108, 0.52)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(vp.x, vp.y - 3.6);
      ctx.lineTo(vp.x + 3.6, vp.y + 2.6);
      ctx.lineTo(vp.x - 3.6, vp.y + 2.6);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3.9 全大陆 4 座天然地貌奇观（已发现亮起暖金琥珀双圈星印，未发现呈淡赭空心圆）
  let seenWonderCount = 0;
  const wonderList = continent && continent.geologicalWonders ? continent.geologicalWonders.wonders : [];
  for (let i = 0; i < wonderList.length; i++) {
    const w = wonderList[i];
    const seen = Boolean(w.discovered || (worldFacts && worldFacts.has(w.factKey)));
    if (seen) seenWonderCount += 1;
    if (!seen && !isRevealed(w.x, w.y)) continue;
    const wp = toM(w.x, w.y);
    ctx.save();
    if (seen) {
      ctx.fillStyle = 'rgba(232, 168, 62, 0.30)';
      ctx.beginPath(); ctx.arc(wp.x, wp.y, 7.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#d4862a';
      ctx.strokeStyle = '#fff5d8';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(wp.x, wp.y, 3.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(156, 102, 46, 0.56)';
      ctx.lineWidth = 1.0;
      ctx.beginPath(); ctx.arc(wp.x, wp.y, 3.6, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  // 3.95 国画青绿秘境（月牙绿洲 & 青绿竹海：柔和石绿水墨晕点）
  const sancList = continent && continent.inkSanctuaries ? continent.inkSanctuaries.sanctuaries : [];
  for (let i = 0; i < sancList.length; i++) {
    const s = sancList[i];
    const seen = Boolean(s.discovered || (worldFacts && worldFacts.has(s.factKey)));
    if (!seen && !isRevealed(s.x, s.y)) continue;
    const sp = toM(s.x, s.y);
    ctx.save();
    ctx.fillStyle = seen ? 'rgba(48, 152, 128, 0.36)' : 'rgba(48, 152, 128, 0.18)';
    ctx.beginPath(); ctx.ellipse(sp.x, sp.y, 13, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = seen ? '#2e9e86' : 'rgba(46, 158, 134, 0.65)';
    ctx.strokeStyle = '#f8efd6';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(sp.x, sp.y, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.font = 'bold 9.5px "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#1f5a4c';
    ctx.fillText(s.shortName, sp.x, sp.y - 7.5);
    ctx.restore();
  }

  // 3.97 东南百丈落日巨瀑水墨瀑印（已探索或开图后清晰显露跨区瀑口！）
  for (let i = 0; i < WATERFALL_PASSAGES.length; i++) {
    const wf = WATERFALL_PASSAGES[i];
    if (!isRevealed(wf.lipX, wf.lipY) && !isRevealed(wf.poolX, wf.poolY)) continue;
    const wp = toM(wf.cascadeX, wf.cascadeY);
    ctx.save();
    ctx.fillStyle = 'rgba(42, 168, 174, 0.34)';
    ctx.beginPath(); ctx.arc(wp.x, wp.y, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#24949c';
    ctx.strokeStyle = '#eefaff';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(wp.x, wp.y - 6);
    ctx.lineTo(wp.x + 5.5, wp.y + 4.5);
    ctx.lineTo(wp.x - 5.5, wp.y + 4.5);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.font = 'bold 9.5px "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#18545c';
    ctx.fillText('落日巨瀑', wp.x, wp.y - 9);
    ctx.restore();
  }

  // 3.98 双层水墨云海迷雾覆层（覆盖未探索疆域，抠出主角足迹与已点亮望烽碑之流域！）
  if (mapFog) {
    const fogCv = getOrBakeInkFogCanvas(mapFog);
    if (fogCv) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(mapOffX, mapOffY, mapW, mapH, 4);
      ctx.clip();
      ctx.drawImage(fogCv, 0, 0, fogCv.width, fogCv.height, mapOffX, mapOffY, mapW, mapH);
      ctx.restore();
    }
  }

  // 3.99 6 座区域主望烽碑（已点亮为暖金朱砂「望」印；未点亮在云海之上仅现极淡古烽剪影以供远望！）
  for (let i = 0; i < WATCH_BEACON_SPECS.length; i++) {
    const wb = WATCH_BEACON_SPECS[i];
    const bp = toM(wb.x, wb.y);
    const isLit = mapFog ? mapFog.isBeaconLit(wb.id) : true;
    ctx.save();
    if (isLit) {
      ctx.fillStyle = 'rgba(232, 162, 54, 0.28)';
      ctx.beginPath(); ctx.arc(bp.x, bp.y, 9.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#a8281c';
      ctx.strokeStyle = '#f8e6b4';
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.roundRect(bp.x - 6.5, bp.y - 6.5, 13, 13, 2.5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff5dc';
      ctx.font = 'bold 9px "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.fillText('望', bp.x, bp.y + 3.2);
    } else {
      // 未点亮望烽碑：云海间隐约可见的极克制小石塔剪影（无文字提示，凭视线自然吸引）
      ctx.strokeStyle = 'rgba(66, 54, 40, 0.56)';
      ctx.fillStyle = 'rgba(244, 234, 210, 0.72)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(bp.x - 4.2, bp.y + 4.5);
      ctx.lineTo(bp.x - 2.6, bp.y - 5.0);
      ctx.lineTo(bp.x + 2.6, bp.y - 5.0);
      ctx.lineTo(bp.x + 4.2, bp.y + 4.5);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  // 4. 玩家自定义朱砂目印（严格过滤老存档中越出舆图边界的异常目印！）
  if (heroBuild && heroBuild.state) {
    for (const st of heroBuild.state.mapStamps) {
      if (!st || !Number.isFinite(st.x) || !Number.isFinite(st.y)) continue;
      if (st.x < 0 || st.x > WORLD_W || st.y < 0 || st.y > WORLD_H) continue;
      const mp = toM(st.x, st.y);
      const tInfo = MAP_STAMP_TYPES.find((t) => t.id === st.typeId) || MAP_STAMP_TYPES[2];
      ctx.save();
      ctx.fillStyle = 'rgba(250, 242, 224, 0.90)';
      ctx.strokeStyle = tInfo.color;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(mp.x - 8, mp.y - 8, 16, 16, 3); ctx.fill(); ctx.stroke();
      ctx.font = 'bold 10.5px "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = tInfo.color;
      ctx.fillText(tInfo.label, mp.x, mp.y + 4);
      ctx.restore();
    }
  }

  // 5.8 苍翠雨林中心「擎天建木 · 盘根母榕」和平探索中枢地标图标
  {
    const mp = toM(40150, 23375);
    ctx.save();
    ctx.translate(mp.x, mp.y);
    ctx.fillStyle = 'rgba(24, 92, 68, 0.90)';
    ctx.strokeStyle = 'rgba(246, 224, 138, 0.92)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(0, -4, 9.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#3c3024';
    ctx.fillRect(-2.2, 4, 4.4, 6.5);
    ctx.font = 'bold 11px "Songti SC", "STSong", serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(246, 238, 218, 0.86)';
    ctx.lineWidth = 2.6;
    ctx.strokeText('擎天母木', 0, 21);
    ctx.fillStyle = '#184a36';
    ctx.fillText('擎天母木', 0, 21);
    ctx.restore();
  }

  if (hero) {
    const hp = toM(hero.x, hero.y);
    ctx.save();
    ctx.fillStyle = 'rgba(186, 36, 26, 0.28)';
    ctx.beginPath(); ctx.arc(hp.x, hp.y, 7.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = INK.CINNABAR || '#c02b20';
    ctx.beginPath(); ctx.arc(hp.x, hp.y, 3.8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff3d6';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();
  }

  // 6. 移动端左栏行迹面板 + 直选四印 / 桌面端底栏行迹
  if (useSideLayout && sideRect) {
    ctx.fillStyle = 'rgba(38, 28, 18, 0.055)';
    ctx.strokeStyle = 'rgba(58, 44, 30, 0.24)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.roundRect(sideRect.x, sideRect.y, sideRect.w, sideRect.h, 6);
    ctx.fill();
    ctx.stroke();

    const lx = sideRect.x + 10;
    const rx = sideRect.x + sideRect.w - 10;
    const innerW = sideRect.w - 20;
    let cy = sideRect.y + 18;

    // 当前所处流域 + 时辰
    ctx.textAlign = 'left';
    ctx.font = 'bold 12.5px "Songti SC", serif';
    ctx.fillStyle = '#7a1e16';
    const basinShort = curBasin.name.split('·')[0].trim();
    ctx.fillText(wrapMapText(ctx, `${basinShort} · ${timeLabel.slice(0, 2)}`, innerW, 1)[0], lx, cy);
    cy += 16;

    // 探索度进度条
    ctx.font = '10.5px "Songti SC", serif';
    ctx.fillStyle = '#523e2a';
    ctx.fillText('山河探索', lx, cy);
    ctx.textAlign = 'right';
    ctx.font = 'bold 10.5px "Songti SC", serif';
    ctx.fillText(`${fogPct}%`, rx, cy);
    cy += 6;
    ctx.fillStyle = 'rgba(54, 40, 27, 0.14)';
    ctx.beginPath(); ctx.roundRect(lx, cy, innerW, 4, 2); ctx.fill();
    ctx.fillStyle = '#a83022';
    ctx.beginPath(); ctx.roundRect(lx, cy, Math.max(4, innerW * (fogPct / 100)), 4, 2); ctx.fill();
    cy += 18;

    // 探索统计 2 列对齐
    const rows = [
      ['望烽', `${litBeaconsCnt}/${WATCH_BEACON_SPECS.length}`, '营火', `${litCount}/${CAMPFIRE_IDS.length}`],
      ['据点', `${clearedShCount}/${shList.length}`, '绝景', `${seenVistaCount}/${vistaList.length}`],
      ['奇观', `${seenWonderCount}/${wonderList.length}`, '行迹', `${earnedSeals.length}`],
    ];
    const halfW = innerW * 0.5;
    for (const [k1, v1, k2, v2] of rows) {
      ctx.textAlign = 'left';
      ctx.font = '10.5px "Songti SC", serif';
      ctx.fillStyle = '#624d36';
      ctx.fillText(k1, lx, cy);
      ctx.textAlign = 'right';
      ctx.font = 'bold 10.5px "Songti SC", serif';
      ctx.fillStyle = '#2a1e14';
      ctx.fillText(v1, lx + halfW - 6, cy);

      ctx.textAlign = 'left';
      ctx.font = '10.5px "Songti SC", serif';
      ctx.fillStyle = '#624d36';
      ctx.fillText(k2, lx + halfW + 4, cy);
      ctx.textAlign = 'right';
      ctx.font = 'bold 10.5px "Songti SC", serif';
      ctx.fillStyle = '#2a1e14';
      ctx.fillText(v2, rx, cy);
      cy += 16;
    }

    // 分割线 + 已悟残锋
    ctx.strokeStyle = 'rgba(58, 44, 30, 0.18)';
    ctx.beginPath(); ctx.moveTo(lx, cy - 6); ctx.lineTo(rx, cy - 6); ctx.stroke();
    cy += 6;
    ctx.textAlign = 'left';
    ctx.font = 'bold 10.5px "Songti SC", serif';
    ctx.fillStyle = '#5c3c22';
    const scarShort = learnedScars.length
      ? `残锋：${learnedScars.map((id) => (BLADE_SCARS[id] ? BLADE_SCARS[id].name : id)).join(' · ')}`
      : '残锋：尚未参悟';
    const scarLines = wrapMapText(ctx, scarShort, innerW, 2);
    for (let li = 0; li < scarLines.length; li++) {
      ctx.fillText(scarLines[li], lx, cy + li * 14);
    }

    // 底部 2×2 直选朱砂目印按钮（疑 / 险 / 宝 / 胜）
    if (stampGridBtns.length) {
      const labelY = stampGridBtns[0].y - 6;
      ctx.textAlign = 'left';
      ctx.font = '10px "Songti SC", serif';
      ctx.fillStyle = '#6a5238';
      ctx.fillText('轻触切换目印（点图面落印）', lx, labelY);
      for (const sb of stampGridBtns) {
        const isAct = sb.id === activeStampType;
        ctx.fillStyle = isAct ? 'rgba(156, 43, 34, 0.18)' : 'rgba(54, 40, 27, 0.06)';
        ctx.strokeStyle = isAct ? sb.color : 'rgba(54, 40, 27, 0.30)';
        ctx.lineWidth = isAct ? 1.5 : 1.0;
        ctx.beginPath(); ctx.roundRect(sb.x, sb.y, sb.w, sb.h, 4); ctx.fill(); ctx.stroke();
        ctx.textAlign = 'center';
        ctx.font = isAct ? 'bold 11.5px "Songti SC", serif' : '11px "Songti SC", serif';
        ctx.fillStyle = isAct ? sb.color : '#3a2c1e';
        ctx.fillText(`「${sb.label}」`, sb.x + sb.w * 0.5, sb.y + 16);
      }
      ctx.textAlign = 'center';
      ctx.font = '10px "Songti SC", serif';
      ctx.fillStyle = 'rgba(72, 54, 38, 0.78)';
      ctx.fillText('点已亮营火可缩地驿行', sideRect.x + sideRect.w * 0.5, sideRect.y + sideRect.h - 7);
    }
  } else if (compact) {
    const footerLineY = sy + scrollH - 46;
    ctx.strokeStyle = 'rgba(66, 52, 38, 0.24)';
    ctx.lineWidth = 1.0;
    ctx.beginPath(); ctx.moveTo(sx + padX, footerLineY); ctx.lineTo(sx + scrollW - padX, footerLineY); ctx.stroke();

    const statsStr = shList.length > 0
      ? `据点 ${clearedShCount}/${shList.length}${vistaList.length > 0 ? ` · 绝景 ${seenVistaCount}/${vistaList.length}` : ''}${wonderList.length > 0 ? ` · 奇观 ${seenWonderCount}/${wonderList.length}` : ''}`
      : '';
    ctx.textAlign = 'right';
    ctx.font = 'bold 10.5px "Songti SC", serif';
    ctx.fillStyle = '#7a2c1c';
    const statsW = statsStr ? ctx.measureText(statsStr).width + 12 : 0;
    if (statsStr) ctx.fillText(statsStr, sx + scrollW - padX, footerLineY + 15);

    ctx.textAlign = 'left';
    ctx.font = 'bold 11px "Songti SC", serif';
    ctx.fillStyle = '#382a1d';
    const scarShort = learnedScars.length
      ? `残锋：${learnedScars.map((id) => (BLADE_SCARS[id] ? BLADE_SCARS[id].name : id)).join(' · ')}`
      : '残锋：尚未参悟';
    const scarFit = wrapMapText(ctx, scarShort, Math.max(90, scrollW - padX * 2 - statsW), 1)[0] || scarShort;
    ctx.fillText(scarFit, sx + padX, footerLineY + 15);

    ctx.textAlign = 'center';
    ctx.font = '10.5px "Songti SC", "STSong", serif';
    ctx.fillStyle = 'rgba(54, 42, 30, 0.72)';
    ctx.fillText('轻触已亮营火缩地驿行 · 轻触空白落印/消印', sx + scrollW * 0.5, sy + scrollH - 12);
  } else {
    const footerY = sy + scrollH - 82;
    ctx.strokeStyle = 'rgba(66, 52, 38, 0.28)';
    ctx.lineWidth = 1.0;
    ctx.beginPath(); ctx.moveTo(sx + 26, footerY - 12); ctx.lineTo(sx + scrollW - 26, footerY - 12); ctx.stroke();

    ctx.textAlign = 'left';
    ctx.font = 'bold 12px "Songti SC", serif';
    ctx.fillStyle = '#382a1d';
    const scarText = learnedScars.length
      ? `已悟残锋：${learnedScars.map((id) => (BLADE_SCARS[id] ? BLADE_SCARS[id].name : id)).join('  ·  ')}`
      : '已悟残锋：尚未参悟（荒野古石间偶见深刀痕）';
    ctx.fillText(scarText, sx + 28, footerY + 6);
    if (shList.length > 0) {
      ctx.save();
      ctx.textAlign = 'right';
      ctx.font = 'bold 11.5px "Songti SC", serif';
      ctx.fillStyle = '#7a2c1c';
      const vistaTxt = vistaList.length > 0 ? ` · 绝景：${seenVistaCount}/${vistaList.length}` : '';
      const wonderTxt = wonderList.length > 0 ? ` · 奇观：${seenWonderCount}/${wonderList.length}` : '';
      ctx.fillText(`据点：${clearedShCount}/${shList.length}${vistaTxt}${wonderTxt}`, sx + scrollW - 28, footerY + 6);
      ctx.restore();
    }

    if (earnedSeals.length) {
      ctx.fillStyle = '#6c241b';
      ctx.fillText('江湖行迹：', sx + 28, footerY + 26);
      let stampX = sx + 96;
      let stampY = footerY + 13;
      let row = 0;
      ctx.font = 'bold 10.5px "Songti SC", serif';
      for (const s of earnedSeals) {
        const tw = ctx.measureText(s.label).width + 11;
        if (stampX + tw > sx + scrollW - 24) {
          row += 1;
          if (row >= 2) break;
          stampX = sx + 96;
          stampY += 20;
        }
        ctx.fillStyle = 'rgba(176, 40, 30, 0.12)';
        ctx.strokeStyle = 'rgba(176, 40, 30, 0.68)';
        ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.roundRect(stampX, stampY, tw, 17, 3); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#922018';
        ctx.fillText(s.label, stampX + 5.5, stampY + 12.5);
        stampX += tw + 6;
      }
    } else {
      ctx.font = '12px "Songti SC", serif';
      ctx.fillStyle = 'rgba(72, 58, 44, 0.72)';
      ctx.fillText('江湖行迹：风沙初起，诸事未明', sx + 28, footerY + 30);
    }

    ctx.textAlign = 'center';
    ctx.font = '11.5px "Songti SC", "STSong", serif';
    ctx.fillStyle = 'rgba(54, 42, 30, 0.74)';
    ctx.fillText(
      isTouch
        ? '轻触已亮橙色营火：缩地驿行 · 轻触空白：落印/消印 · 轻触右上切换目印'
        : '左键点击已亮橙色营火：缩地驿行 · 点击空白：落印/消印 · 1~4切印章 · Q翻《风闻与刀装》',
      sx + scrollW * 0.5,
      sy + scrollH - 16,
    );
  }
  ctx.restore();
}
