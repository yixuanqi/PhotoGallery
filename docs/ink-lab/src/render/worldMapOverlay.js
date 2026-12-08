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
  WORLD_H,
  WORLD_W,
} from '../terrain/continentSpec.js';
import { OVERVIEW_H, OVERVIEW_W } from '../terrain/macroLut.js';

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

/** 将舆图上的鼠标点击坐标反算为真实世界坐标（用于点击宣纸盖下/擦除自定义朱砂目印！） */
export function screenPointToWorldOnMap(mx, my, viewW, viewH) {
  const p = computeMapProjection(viewW, viewH);
  if (mx >= p.sx + p.scrollW - 195 && mx <= p.sx + p.scrollW - 24 && my >= p.sy + 18 && my <= p.sy + 52) {
    return { hitTabToggle: true };
  }
  if (mx < p.mapX1 || mx > p.mapX2 || my < p.mapY1 || my > p.mapY2) return null;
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
  ctx.fillText('赤 沙 悬 墨 · 三 万 两 千 尺 疆 域 舆 图', sx + 28, sy + 42);

  ctx.font = '12px "Songti SC", "STSong", serif';
  ctx.fillStyle = 'rgba(54, 42, 30, 0.84)';
  const curBasin = hero ? resolveBasinAtPoint(hero.x, hero.y) : BASIN_DEFS[0];
  const litCount = litCampfires ? litCampfires.size : 1;
  const stampTypeObj = MAP_STAMP_TYPES.find((t) => t.id === activeStampType) || MAP_STAMP_TYPES[2];
  ctx.fillText(`当前：${curBasin.name} · ${timeLabel} · 已点亮营火 ${litCount}/${CAMPFIRE_IDS.length}  |  目印[1战/2碑/3疑/4宝]：当前「${stampTypeObj.label}」`, sx + 28, sy + 64);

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

  // 2. 流域水墨地名题款（去除呆板方框网格线，当前所在流域以朱砂印点标注）
  ctx.save();
  ctx.textAlign = 'center';
  for (const b of BASIN_DEFS) {
    const p1 = toM(b.x1, b.y1);
    const p2 = toM(b.x2, b.y2);
    const cx = (p1.x + p2.x) * 0.5;
    const cy = (p1.y + p2.y) * 0.5 + (b.id === 'citadel_stairs' ? 30 : 3);
    const isCur = b.id === curBasin.id;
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

  // 3. 12 处独立营火（已点亮为亮橙火点，未点亮为暗褐空圈）与 4 处室内门户
  for (const id of CAMPFIRE_IDS) {
    const c = CAMPFIRE_DEFS[id];
    const p = toM(c.x, c.y);
    const isLit = litCampfires ? litCampfires.has(id) : (id === DEFAULT_CAMPFIRE_ID);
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
  ctx.fillText('左键点击舆图：落印/消印 · 1~4切印章 · Q翻阅《风闻与刀装》 · Tab/Esc收卷', sx + scrollW * 0.5, sy + scrollH - 16);
  ctx.restore();
}
