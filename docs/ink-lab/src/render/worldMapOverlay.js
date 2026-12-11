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

function computeMapProjection(viewW, viewH) {
  const scrollW = Math.min(920, viewW - 36);
  const scrollH = Math.min(620, viewH - 28);
  const sx = Math.round((viewW - scrollW) * 0.5);
  const sy = Math.round((viewH - scrollH) * 0.5);
  const mapX1 = sx + 28, mapX2 = sx + scrollW - 28;
  const mapY1 = sy + 80, mapY2 = sy + scrollH - 104;
  const scale = Math.min((mapX2 - mapX1) / WORLD_W, (mapY2 - mapY1) / WORLD_H);
  const mapOffX = (mapX1 + mapX2) * 0.5 - (WORLD_W * 0.5) * scale;
  const mapOffY = (mapY1 + mapY2) * 0.5 - (WORLD_H * 0.5) * scale;
  return { scrollW, scrollH, sx, sy, mapX1, mapX2, mapY1, mapY2, scale, mapOffX, mapOffY };
}

/** 将舆图上的鼠标点击坐标反算为真实世界坐标；若命中已点亮营火则优先返回直传目标 hitCampfireId！ */
export function screenPointToWorldOnMap(mx, my, viewW, viewH, { litCampfires = null } = {}) {
  const p = computeMapProjection(viewW, viewH);
  if (mx >= p.sx + p.scrollW - 195 && mx <= p.sx + p.scrollW - 24 && my >= p.sy + 18 && my <= p.sy + 52) {
    return { hitTabToggle: true };
  }
  if (mx >= p.sx + p.scrollW - 324 && mx <= p.sx + p.scrollW - 202 && my >= p.sy + 18 && my <= p.sy + 52) {
    return { hitOpenCompendium: true };
  }
  if (mx < p.mapX1 || mx > p.mapX2 || my < p.mapY1 || my > p.mapY2) return null;

  // 优先检测是否点击任意已点亮营火（半径 16px，支持舆图一键缩地驿行！）
  let bestCamp = null;
  let bestD = 16;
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
  const { scrollW, scrollH, sx, sy, scale, mapOffX, mapOffY } = proj;

  const parchment = ctx.createLinearGradient(sx, sy, sx + scrollW, sy + scrollH);
  parchment.addColorStop(0, '#efe3c6');
  parchment.addColorStop(0.55, '#e5d4b0');
  parchment.addColorStop(1, '#d6c198');
  ctx.fillStyle = parchment;
  ctx.strokeStyle = '#3a2c1e';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(sx, sy, scrollW, scrollH, 8);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(58, 44, 30, 0.42)';
  ctx.lineWidth = 1.0;
  ctx.strokeRect(sx + 10, sy + 10, scrollW - 20, scrollH - 20);

  // 右上「万物墨录 · B」直达按钮
  const compBtnX = sx + scrollW - 322, compBtnY = sy + 20;
  ctx.fillStyle = 'rgba(42, 88, 76, 0.14)';
  ctx.strokeStyle = '#2a5c50';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.roundRect(compBtnX, compBtnY, 120, 28, 5);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = 'bold 12px "Songti SC", serif';
  ctx.fillStyle = '#1d4a40';
  ctx.fillText('万物墨录 · B', compBtnX + 60, compBtnY + 19);

  // 右上翻页签按钮（点击或按 Q 在「疆域舆图」与「风闻·刀装」间翻页）
  const tabBtnX = sx + scrollW - 190, tabBtnY = sy + 20;
  ctx.fillStyle = 'rgba(156, 43, 34, 0.14)';
  ctx.strokeStyle = '#8c281e';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.roundRect(tabBtnX, tabBtnY, 162, 28, 5);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = 'bold 12px "Songti SC", serif';
  ctx.fillStyle = '#7a1e16';
  ctx.fillText(mapPage === 'map' ? 'Q · 翻阅《风闻·刀装》' : 'Q · 返回《疆域舆图》', tabBtnX + 81, tabBtnY + 18.5);

  if (mapPage === 'rumors') {
    ctx.textAlign = 'left';
    ctx.font = 'bold 20px "Songti SC", "STSong", serif';
    ctx.fillStyle = '#201811';
    ctx.fillText('江 湖 风 闻 录  ·  三 才 刀 装', sx + 28, sy + 42);

    const bSt = heroBuild ? heroBuild.state : null;
    ctx.font = '12.5px "Songti SC", serif';
    ctx.fillStyle = '#5a3e28';
    const soulTxt = bSt
      ? `古剑魄 ×${bSt.swordSouls}  |  枯苇绒 ×${bSt.materials.reed_herb} · 霜髓晶 ×${bSt.materials.frost_grass} · 赤硝铁 ×${bSt.materials.iron_nitre}（篝火按 E 淬刃/煎茶/易铭）`
      : '';
    ctx.fillText(soulTxt, sx + 28, sy + 66);

    // 三才刀装栏
    if (bSt) {
      let slotY = sy + 94;
      ctx.font = 'bold 13.5px "Songti SC", serif';
      ctx.fillStyle = '#7c2218';
      ctx.fillText('【当前三才刀装】', sx + 28, slotY);
      slotY += 22;
      for (const [slotKey, slotLabel] of [['guard', '刀镡'], ['tassel', '刀穗'], ['clasp', '鞘扣']]) {
        const eqId = bSt.equipped[slotKey];
        const info = eqId ? HERO_INSCRIPTIONS[eqId] : null;
        ctx.font = 'bold 12.5px "Songti SC", serif';
        ctx.fillStyle = '#261b12';
        ctx.fillText(`${slotLabel}：${info ? info.name : '未佩'}`, sx + 34, slotY);
        ctx.font = '12px "Songti SC", serif';
        ctx.fillStyle = 'rgba(54, 42, 30, 0.85)';
        ctx.fillText(info ? `— ${info.shortDesc}` : '', sx + 148, slotY);
        slotY += 22;
      }
    }

    ctx.strokeStyle = 'rgba(66, 52, 38, 0.26)';
    ctx.beginPath(); ctx.moveTo(sx + 26, sy + 190); ctx.lineTo(sx + scrollW - 26, sy + 190); ctx.stroke();

    // 江湖风闻手札列表
    ctx.font = 'bold 13.5px "Songti SC", serif';
    ctx.fillStyle = '#7c2218';
    ctx.fillText('【沿途所闻手札】', sx + 28, sy + 214);
    const activeRumors = RUMOR_ENTRIES.filter((r) => worldFacts && r.check(worldFacts, visitedRegions));
    let ry = sy + 240;
    if (!activeRumors.length) {
      ctx.font = '12.5px "Songti SC", serif';
      ctx.fillStyle = 'rgba(68, 54, 40, 0.72)';
      ctx.fillText('风沙初起，尚未听闻关外秘辛。不妨与废茶棚老马叙话，或留心戍卒碑铭。', sx + 34, ry);
    } else {
      for (const rm of activeRumors) {
        if (ry > sy + scrollH - 52) break;
        ctx.font = 'bold 12.5px "Songti SC", serif';
        ctx.fillStyle = '#2c1d12';
        ctx.fillText(`◆ ${rm.title}`, sx + 32, ry);
        ctx.font = '12px "Songti SC", serif';
        ctx.fillStyle = 'rgba(52, 40, 28, 0.86)';
        ctx.fillText(rm.text, sx + 46, ry + 19);
        ry += 44;
      }
    }

    ctx.textAlign = 'center';
    ctx.font = '11.5px "Songti SC", serif';
    ctx.fillStyle = 'rgba(54, 42, 30, 0.74)';
    ctx.fillText('按 Q 返回舆图 · 按 Tab / Esc 收卷', sx + scrollW * 0.5, sy + scrollH - 16);
    ctx.restore();
    return;
  }

  // 标题与当前所处流域
  ctx.textAlign = 'left';
  ctx.font = 'bold 20px "Songti SC", "STSong", serif';
  ctx.fillStyle = '#201811';
  ctx.fillText('赤 沙 悬 墨 · 五 万 六 千 尺 疆 域 舆 图', sx + 28, sy + 42);

  ctx.font = '12px "Songti SC", "STSong", serif';
  ctx.fillStyle = 'rgba(54, 42, 30, 0.84)';
  const curBasin = hero ? resolveBasinAtPoint(hero.x, hero.y) : BASIN_DEFS[0];
  const litCount = litCampfires ? litCampfires.size : 1;
  const fogPct = mapFog ? Math.round(mapFog.getExploredRatio() * 100) : 100;
  const litBeaconsCnt = mapFog ? mapFog.getLitBeaconIds().length : WATCH_BEACON_SPECS.length;
  const stampTypeObj = MAP_STAMP_TYPES.find((t) => t.id === activeStampType) || MAP_STAMP_TYPES[2];
  ctx.fillText(
    `当前：${curBasin.name} · ${timeLabel} · 已探山河 ${fogPct}% · 望烽 ${litBeaconsCnt}/${WATCH_BEACON_SPECS.length} · 营火 ${litCount}/${CAMPFIRE_IDS.length}  |  目印[1-4]：「${stampTypeObj.label}」`,
    sx + 28,
    sy + 64,
  );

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

  // 4. 玩家自定义朱砂目印
  if (heroBuild && heroBuild.state) {
    for (const st of heroBuild.state.mapStamps) {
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

  // 6. 底部自绘行迹栏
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
  ctx.fillText('左键点击已亮橙色营火：缩地驿行 · 点击空白：落印/消印 · 1~4切印章 · Q翻《风闻与刀装》', sx + scrollW * 0.5, sy + scrollH - 16);
  ctx.restore();
}
