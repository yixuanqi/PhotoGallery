// Phase A: 「万物墨录」双模水墨图鉴与实时资产观察台
// 100% 复用真实引擎渲染函数（drawGeneralInk / drawSwordsmanInk / drawContinentPropInk / drawWildlifeCreatureInk / qinDemonBoss.drawPreview）

import { clamp } from '../core/math.js';
import {
  COMPENDIUM_BY_ID,
  COMPENDIUM_CATEGORIES,
  COMPENDIUM_ENTRIES,
  getEntriesByCategory,
} from '../core/compendiumCatalog.js';
import {
  createArcherRig,
  createBomberRig,
  createChiweiRig,
  createFlameMinionRig,
  createGeneralRig,
  createHookmanRig,
  createMonolithRig,
  createRaiderRig,
  createShenRig,
  createShieldmanRig,
  createSpearmanRig,
  createDartStalkerRig,
  createLiuqinglanRig,
  createMireToadRig,
  createChileWindlordRig,
  createThunderHalberdierRig,
  createMagnetBruiserRig,
  createThunderLordRig,
  createLassoHunterRig,
  createSteppeMaulerRig,
  createSteppeScoutRig,
  createSteppeWolfRig,
  createMossBruteRig,
  createVineHunterRig,
  createVineguardRig,
  createXiewujiuRig,
  createYantuoRig,
  drawGeneralInk,
  startEnemyMove,
  updateGeneralRig,
} from '../combat/enemyRig.js';
import {
  createSwordsmanRig,
  drawSwordsmanInk,
  startCombatAction,
  updateSwordsmanRig,
} from '../combat/skeletonRig.js';
import {
  drawContinentPropInk,
  drawContinentReedPatchInk,
} from './continentPropsRenderer.js';
import { drawWildlifeCreatureInk } from '../world/livingNature.js';
import {
  drawSanctuaryBambooPreview,
  drawSanctuaryFishPreview,
} from '../world/inkSanctuaries.js';

const ZOOM_LEVELS = Object.freeze([0.5, 1.0, 1.5, 2.2]);
const BACKDROPS = Object.freeze([
  { id: 'xuan',   label: '黄宣' },
  { id: 'night',  label: '暗渠' },
  { id: 'domain', label: '墨境' },
]);
const POSES = Object.freeze([
  { id: 'idle',   label: '静立' },
  { id: 'move',   label: '步态' },
  { id: 'action', label: '演武' },
  { id: 'phase2', label: '二境' },
]);

const PREVIEW_ATTACK_MOVES = Object.freeze({
  raider: 'raider_slash',
  spearman: 'spear_poke_1',
  archer: 'archer_aim_shot',
  hookman: 'hook_rip',
  shieldman: 'shield_bash',
  bomber: 'bomber_lob',
  monolith: 'monolith_slam',
  general: 'modao_iaido_flash',
  chiwei: 'chiwei_crimson_arc',
  shen: 'shen_gale_draw',
  yantuo: 'yantuo_shield_charge',
  xiewujiu: 'xiewujiu_blood_eclipse',
  vineguard: 'vg_curved_slash',
  dart_stalker: 'ds_dart_shot',
  vine_hunter: 'vh_curved_combo',
  moss_brute: 'mb_root_slam',
  mire_toad: 'mt_tongue_lash',
  steppe_wolf: 'sw_pounce_bite',
  steppe_scout: 'ss_wind_shot',
  lasso_hunter: 'lh_lasso_cast',
  steppe_mauler: 'sm_maul_slam',
  chile_windlord: 'cw_gale_cleave',
  thunder_halberdier: 'th_halberd_thrust',
  magnet_bruiser: 'mb_magnet_slam',
  thunder_lord: 'tl_volt_cleave',
  liuqinglan: 'lql_fan_flurry',
});

const PREVIEW_BOUNDS = Object.freeze({ x1: -260, x2: 260, y1: -200, y2: 200 });

function buildPreviewEnemyRig(renderId) {
  const map = {
    raider: () => createRaiderRig(0, 0, { startCombat: true }),
    spearman: () => createSpearmanRig(0, 0, { startCombat: true }),
    archer: () => createArcherRig(0, 0, { startCombat: true }),
    hookman: () => createHookmanRig(0, 0, { startCombat: true }),
    shieldman: () => createShieldmanRig(0, 0, { startCombat: true }),
    bomber: () => createBomberRig(0, 0, { startCombat: true }),
    monolith: () => createMonolithRig(0, 0, { startCombat: true }),
    general: () => createGeneralRig(0, 0, { startCombat: true }),
    chiwei: () => createChiweiRig(0, 0, { startCombat: true }),
    shen: () => createShenRig(0, 0, { startCombat: true }),
    yantuo: () => createYantuoRig(0, 0, { startCombat: true }),
    xiewujiu: () => createXiewujiuRig(0, 0, { startCombat: true }),
    ember_revenant: () => createFlameMinionRig(0, 0, { startCombat: true }),
    vineguard: () => createVineguardRig(0, 0, { startCombat: true }),
    dart_stalker: () => createDartStalkerRig(0, 0, { startCombat: true }),
    vine_hunter: () => createVineHunterRig(0, 0, { startCombat: true }),
    moss_brute: () => createMossBruteRig(0, 0, { startCombat: true }),
    mire_toad: () => createMireToadRig(0, 0, { startCombat: true }),
  steppe_wolf: () => createSteppeWolfRig(0, 0, { startCombat: true }),
  steppe_scout: () => createSteppeScoutRig(0, 0, { startCombat: true }),
  lasso_hunter: () => createLassoHunterRig(0, 0, { startCombat: true }),
  steppe_mauler: () => createSteppeMaulerRig(0, 0, { startCombat: true }),
  chile_windlord: () => createChileWindlordRig(0, 0, { startCombat: true }),
  thunder_halberdier: () => createThunderHalberdierRig(0, 0, { startCombat: true }),
  magnet_bruiser: () => createMagnetBruiserRig(0, 0, { startCombat: true }),
  thunder_lord: () => createThunderLordRig(0, 0, { startCombat: true }),
    liuqinglan: () => createLiuqinglanRig(0, 0, { startCombat: true }),
  };
  const fn = map[renderId];
  if (!fn) return null;
  const rig = fn();
  rig.awake = true;
  rig.alertState = 'combat';
  rig.standDown = false;
  rig.yielded = false;
  rig.murmur = null;
  rig.ai.mode = 'passive';
  return rig;
}

export function createCompendiumController() {
  return {
    open: false,
    category: 'foes',
    selectedIdx: 0,
    scrollOffset: 0,
    zoomIdx: 2,
    faceSign: 1,
    backdropIdx: 0,
    poseIdx: 0,
    paused: false,
    previewAll: false,
    simTime: 0,
    actionLoopCd: 0,
    rigCache: new Map(),
    heroPreviewRig: null,
    hitboxes: [],
  };
}

export function getActiveCompendiumEntry(ctrl) {
  const list = getEntriesByCategory(ctrl.category);
  if (!list.length) return null;
  const idx = clamp(ctrl.selectedIdx, 0, list.length - 1);
  ctrl.selectedIdx = idx;
  return list[idx];
}

export function selectCompendiumEntryById(ctrl, entryId) {
  const entry = COMPENDIUM_BY_ID[entryId];
  if (!entry) return false;
  ctrl.category = entry.category;
  const list = getEntriesByCategory(entry.category);
  const idx = list.findIndex((e) => e.id === entry.id);
  ctrl.selectedIdx = idx >= 0 ? idx : 0;
  const zIdx = ZOOM_LEVELS.indexOf(entry.defaultZoom);
  if (zIdx >= 0) ctrl.zoomIdx = zIdx;
  ctrl.poseIdx = 0;
  ctrl.actionLoopCd = 0;
  return true;
}

function getOrCreateEnemyPreview(ctrl, renderId) {
  let rig = ctrl.rigCache.get(renderId);
  if (!rig) {
    rig = buildPreviewEnemyRig(renderId);
    if (rig) ctrl.rigCache.set(renderId, rig);
  }
  return rig;
}

function getOrCreateHeroPreview(ctrl) {
  if (!ctrl.heroPreviewRig) {
    ctrl.heroPreviewRig = createSwordsmanRig(0, 0);
  }
  return ctrl.heroPreviewRig;
}

function wrapCanvasText(ctx, text, maxW, maxLines = 2) {
  if (!text) return [];
  const chars = Array.from(String(text));
  const lines = [];
  let cur = '';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === '\n') {
      lines.push(cur);
      cur = '';
      if (lines.length >= maxLines) break;
      continue;
    }
    const test = cur + ch;
    if (cur && ctx.measureText(test).width > maxW) {
      if (lines.length + 1 >= maxLines) {
        let trimmed = cur;
        while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxW) {
          trimmed = trimmed.slice(0, -1);
        }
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

function stepAndDrawPreviewEntity(ctx, ctrl, entry, {
  cx, cy, dt, silhouetteOnly, renderMode, continent, spriteBank, hero = null, fitScale = 1,
}) {
  const zoom = (ZOOM_LEVELS[ctrl.zoomIdx] || 1.5) * fitScale;
  const pose = POSES[ctrl.poseIdx]?.id || 'idle';
  const simDt = ctrl.paused ? 0 : Math.min(0.033, Math.max(0.004, dt || 0.016));
  if (!ctrl.paused) ctrl.simTime += simDt;
  const t = ctrl.simTime;

  ctx.save();
  if (entry.renderKind === 'enemy' || entry.renderKind === 'ember_revenant') {
    const rig = getOrCreateEnemyPreview(ctrl, entry.renderId);
    if (rig) {
      const isP2 = pose === 'phase2' && Boolean(entry.supportsPhase2);
      rig.phase2 = isP2;
      if (rig.archetype === 'xiewujiu') rig.phase3 = isP2;
      if (rig.archetype === 'yantuo') {
        rig.shieldIntact = !isP2;
        rig.shieldHp = isP2 ? 0 : 4;
      }
      if (rig.archetype === 'general') {
        rig.flameBladeTimer = isP2 ? 8 : 0;
      }
      if (rig.isFlameSkull) {
        rig.skullState = isP2 ? 'fusing' : 'scurry';
        rig.skullFuseTimer = isP2 ? 0.36 : 0;
        rig.x = 0;
        rig.y = 0;
        rig.faceSign = ctrl.faceSign;
        rig.facing = ctrl.faceSign >= 0 ? 0 : Math.PI;
        if (!ctrl.paused) {
          rig.skullScurryPhase = (rig.skullScurryPhase || 0) + simDt * (pose === 'idle' ? 2.4 : 7.6);
        }
      } else {
        rig.x = 0;
        rig.y = 0;
        rig.elevVisual = 0;
        rig.terrainZ = 0;
        rig.faceSign = ctrl.faceSign;
        rig.facing = ctrl.faceSign >= 0 ? 0 : Math.PI;
        rig.depthFacing = 0;
        if (pose === 'action') {
          ctrl.actionLoopCd -= simDt;
          if (!rig.combat.activeMove && ctrl.actionLoopCd <= 0) {
            const mvId = PREVIEW_ATTACK_MOVES[rig.archetype];
            if (mvId) startEnemyMove(rig, mvId, {});
            ctrl.actionLoopCd = 0.55;
          }
        } else {
          rig.combat.activeMove = null;
          rig.activeArc = null;
          rig.animState = 'stalk';
        }
        const dummyHero = {
          x: ctrl.faceSign * 260,
          y: 0,
          hp: 100,
          facing: ctrl.faceSign >= 0 ? Math.PI : 0,
          animState: 'idle',
          crouching: false,
          isStealthSlide: false,
          inStealthCover: false,
          inCoverShadow: false,
          inDarkZone: false,
          combat: { activeMove: null, charging: false },
        };
        const stepDt = (!rig.joints || !rig.joints.head) ? 0.016 : simDt;
        if (pose === 'move' && !ctrl.paused) {
          rig.gaitPhase = (rig.gaitPhase + stepDt * 1.15) % 1;
          rig.moveBlend = 0.85;
          rig.vx = ctrl.faceSign * 110;
        } else {
          rig.moveBlend = 0;
          rig.vx = 0;
        }
        updateGeneralRig(rig, dummyHero, stepDt, {
          bounds: PREVIEW_BOUNDS,
          stage: null,
          allowAttack: false,
        });
        rig.x = 0;
        rig.y = 0;
        rig.faceSign = ctrl.faceSign;
        rig.facing = ctrl.faceSign >= 0 ? 0 : Math.PI;
        if (pose === 'move') rig.moveBlend = 0.85;
      }

      ctx.translate(cx, cy + 54 * zoom);
      drawGeneralInk(ctx, null, rig, {
        silhouetteOnly,
        renderMode,
        timeId: ctrl.backdropIdx === 1 ? 'night' : 'dusk',
        suppressMurmur: true,
        actorScale: 0.78 * zoom,
      });
    }
  } else if (entry.renderKind === 'hero') {
    const hRig = getOrCreateHeroPreview(ctrl);
    if (hero) {
      hRig.attireId = hero.attireId || 'attire_wanderer';
      hRig.attireSpec = hero.attireSpec || null;
      if (hero.buildVisuals) hRig.buildVisuals = hero.buildVisuals;
    }
    hRig.x = 0;
    hRig.y = 0;
    hRig.elevVisual = 0;
    hRig.terrainZ = 0;
    hRig.faceSign = ctrl.faceSign;
    hRig.facing = ctrl.faceSign >= 0 ? 0 : Math.PI;
    hRig.depthFacing = 0;
    if (pose === 'action') {
      ctrl.actionLoopCd -= simDt;
      if (!hRig.combat.activeMove && ctrl.actionLoopCd <= 0) {
        startCombatAction(hRig, 'slash_3', {});
        ctrl.actionLoopCd = 0.55;
      }
    } else if (pose !== 'move') {
      hRig.combat.activeMove = null;
      hRig.animState = 'idle';
    }
    const heroStepDt = (!hRig.joints || !hRig.joints.head) ? 0.016 : simDt;
    updateSwordsmanRig(hRig, heroStepDt, {
      moveX: pose === 'move' ? ctrl.faceSign : 0,
      moveY: 0,
      wantRun: false,
      bounds: PREVIEW_BOUNDS,
    });
    hRig.x = 0;
    hRig.y = 0;
    hRig.faceSign = ctrl.faceSign;
    hRig.facing = ctrl.faceSign >= 0 ? 0 : Math.PI;
    ctx.translate(cx, cy + 54 * zoom);
    drawSwordsmanInk(ctx, null, hRig, {
      silhouetteOnly,
      renderMode,
      timeId: ctrl.backdropIdx === 1 ? 'night' : 'dusk',
      actorScale: 0.78 * zoom,
    });
  } else if (entry.renderKind === 'qinmo') {
    const isP2 = pose === 'phase2';
    ctx.translate(cx, cy + 42 * zoom);
    ctx.scale(zoom, zoom);
    if (continent && continent.qinDemonBoss && typeof continent.qinDemonBoss.drawPreview === 'function') {
      continent.qinDemonBoss.drawPreview(ctx, 0, 0, {
        time: t,
        phase2: isP2,
        faceSign: ctrl.faceSign,
        silhouetteOnly,
        renderMode,
      });
    }
  } else if (entry.renderKind === 'prop') {
    const propObj = {
      type: entry.renderId,
      x: 100,
      y: entry.renderId === 'pine_tree' ? 9600 : 12000,
      scale: entry.renderId === 'frost_ice_wall' ? 0.78 : 1.0,
      variant: 0,
      intact: true,
      broken: false,
      shattered: false,
    };
    const yOff = entry.renderId === 'mother_tree_core'
      ? 155
      : (entry.renderId === 'canopy_giant' || entry.renderId === 'kapok_crimson' || entry.renderId === 'water_cypress')
        ? 106
        : (entry.renderId === 'pine_tree' || entry.renderId === 'dead_tree' || entry.renderId === 'rainforest_banyan' || entry.renderId === 'hanging_liana_curtain')
          ? 70
          : (entry.renderId === 'rainforest_lotus' || entry.renderId === 'glow_mushroom' || entry.renderId === 'pitcher_plant') ? 16 : 34;
    ctx.translate(cx, cy + yOff * zoom);
    ctx.scale(ctrl.faceSign * zoom, zoom);
    drawContinentPropInk(ctx, propObj, {
      time: t,
      windGust: pose === 'move' || pose === 'action' ? 1.8 : 0.9,
      propSil: silhouetteOnly,
      silhouetteOnly,
      isInkDomain: renderMode === 'ink_domain',
      sprites: spriteBank,
    });
  } else if (entry.renderKind === 'bamboo') {
    ctx.translate(cx, cy + 54 * zoom);
    ctx.scale(ctrl.faceSign * zoom, zoom);
    drawSanctuaryBambooPreview(ctx, {
      time: t,
      windGust: pose === 'move' || pose === 'action' ? 1.9 : 1.0,
      silhouetteOnly,
    });
  } else if (entry.renderKind === 'reed') {
    ctx.translate(cx, cy + 32 * zoom);
    ctx.scale(ctrl.faceSign * zoom, zoom);
    drawContinentReedPatchInk(ctx, { x: 0, y: 12000, rx: 56, ry: 28, seed: 3.14 }, {
      time: t,
      windGust: pose === 'move' || pose === 'action' ? 2.0 : 1.0,
      propSil: silhouetteOnly,
      silhouetteOnly,
    });
  } else if (entry.renderKind === 'wildlife') {
    const wState = (pose === 'move' || pose === 'action') ? 'flee' : 'idle';
    ctx.translate(cx, cy + 16 * zoom);
    ctx.scale(zoom * 2.1, zoom * 2.1);
    drawWildlifeCreatureInk(ctx, entry.renderId, {
      faceSign: ctrl.faceSign,
      state: wState,
      animPhase: t * (wState === 'flee' ? 10 : 3.2),
      silhouetteOnly,
    });
  } else if (entry.renderKind === 'fish') {
    ctx.translate(cx, cy + 4);
    ctx.scale(zoom * 1.4, zoom * 1.4);
    drawSanctuaryFishPreview(ctx, entry.renderId, {
      time: t,
      faceSign: ctrl.faceSign,
      size: 1.5,
      silhouetteOnly,
    });
  }
  ctx.restore();
}

function drawCompendiumBackdrop(ctx, x, y, w, h, backdropId, zoom) {
  ctx.save();
  if (backdropId === 'night') {
    const bg = ctx.createLinearGradient(x, y, x, y + h);
    bg.addColorStop(0, '#171c24');
    bg.addColorStop(0.65, '#1f242c');
    bg.addColorStop(1, '#14171c');
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, w, h);
    const glow = ctx.createRadialGradient(x + w * 0.5, y + h * 0.52, 18, x + w * 0.5, y + h * 0.52, w * 0.46);
    glow.addColorStop(0, 'rgba(218, 152, 74, 0.14)');
    glow.addColorStop(1, 'rgba(20, 24, 32, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x, y, w, h);
  } else if (backdropId === 'domain') {
    ctx.fillStyle = '#f3f0e8';
    ctx.fillRect(x, y, w, h);
    const vig = ctx.createRadialGradient(x + w * 0.5, y + h * 0.5, w * 0.16, x + w * 0.5, y + h * 0.5, w * 0.62);
    vig.addColorStop(0, 'rgba(20, 18, 16, 0)');
    vig.addColorStop(1, 'rgba(20, 18, 16, 0.14)');
    ctx.fillStyle = vig;
    ctx.fillRect(x, y, w, h);
  } else {
    const bg = ctx.createLinearGradient(x, y, x, y + h);
    bg.addColorStop(0, '#f0e3c4');
    bg.addColorStop(0.68, '#e3d0a8');
    bg.addColorStop(1, '#d3bc90');
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, w, h);
  }

  const groundY = y + h * 0.56 + 54 * zoom;
  const lineCol = backdropId === 'night' ? 'rgba(226, 214, 192, 0.16)' : 'rgba(56, 42, 28, 0.18)';
  if (groundY > y + 24 && groundY < y + h - 14) {
    ctx.strokeStyle = lineCol;
    ctx.lineWidth = 1.0;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(x + 24, groundY);
    ctx.lineTo(x + w - 24, groundY);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

export function drawCompendiumOverlay(ctx, viewW, viewH, ctrl, {
  dt = 0.016,
  discoveredSet = null,
  continent = null,
  spriteBank = null,
  hero = null,
} = {}) {
  if (!ctrl || !ctrl.open) return;
  ctrl.hitboxes = [];

  const compact = viewH <= 520 || viewW <= 920;
  const isTouch = typeof document !== 'undefined' && Boolean(document.body?.classList?.contains('touch-device'));
  const capsuleSafeRight = isTouch ? 122 : 18;

  ctx.save();
  ctx.fillStyle = 'rgba(16, 12, 9, 0.78)';
  ctx.fillRect(0, 0, viewW, viewH);

  const marginX = compact ? 10 : 16;
  const marginY = compact ? 8 : 14;
  const scrollW = Math.min(980, viewW - marginX * 2);
  const scrollH = Math.min(640, viewH - marginY * 2);
  const sx = Math.round((viewW - scrollW) * 0.5);
  const sy = Math.round((viewH - scrollH) * 0.5);
  const padX = compact ? 14 : 24;

  const parchment = ctx.createLinearGradient(sx, sy, sx + scrollW, sy + scrollH);
  parchment.addColorStop(0, '#f1e6cc');
  parchment.addColorStop(0.55, '#e7d7b6');
  parchment.addColorStop(1, '#d8c49c');
  ctx.fillStyle = parchment;
  ctx.strokeStyle = '#36281b';
  ctx.lineWidth = compact ? 1.8 : 2.4;
  ctx.beginPath();
  ctx.roundRect(sx, sy, scrollW, scrollH, 8);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(54, 40, 27, 0.36)';
  ctx.lineWidth = 1.0;
  ctx.strokeRect(sx + 8, sy + 8, scrollW - 16, scrollH - 16);

  // ==================== 顶栏：左侧原生「返回」+ 标题，右侧动态排版分类与全览（严格避让胶囊） ====================
  const headerH = compact ? 44 : 58;
  const tabH = compact ? 26 : 28;
  const tabY = sy + (compact ? 11 : 19);

  // 左侧「← 返回」印钮
  const backW = compact ? 54 : 62;
  const backX = sx + padX;
  ctx.fillStyle = 'rgba(156, 43, 34, 0.14)';
  ctx.strokeStyle = 'rgba(142, 40, 30, 0.65)';
  ctx.lineWidth = 1.25;
  ctx.beginPath(); ctx.roundRect(backX, tabY, backW, tabH, 5); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#7a1e16';
  ctx.font = compact ? 'bold 11.5px "Songti SC", serif' : 'bold 12px "Songti SC", serif';
  ctx.textAlign = 'center';
  ctx.fillText('← 返回', backX + backW * 0.5, tabY + (compact ? 17 : 19));
  ctrl.hitboxes.push({ x: backX, y: tabY, w: backW, h: tabH, kind: 'close' });

  const totalDisc = discoveredSet ? discoveredSet.size : 1;
  const totalAll = COMPENDIUM_ENTRIES.length;
  const titleX = backX + backW + (compact ? 10 : 14);
  ctx.fillStyle = '#241a12';
  ctx.font = compact ? 'bold 16px "Songti SC", "STSong", serif' : 'bold 21px "Songti SC", "STSong", serif';
  ctx.textAlign = 'left';
  const titleTxt = compact ? '万物墨录' : '万 物 墨 录';
  ctx.fillText(titleTxt, titleX, tabY + (compact ? 18 : 22));
  let leftEndX = titleX + ctx.measureText(titleTxt).width + 8;

  if (!compact) {
    ctx.fillStyle = '#b42c22';
    ctx.beginPath(); ctx.roundRect(leftEndX, tabY + 3, 21, 21, 3); ctx.fill();
    ctx.fillStyle = '#f5ebd6';
    ctx.font = 'bold 12.5px "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.fillText('录', leftEndX + 10.5, tabY + 18);
    leftEndX += 30;
  }

  ctx.fillStyle = '#5c4936';
  ctx.font = compact ? '11px "Songti SC", serif' : '12px "Songti SC", serif';
  ctx.textAlign = 'left';
  const cntTxt = compact ? `${totalDisc}/${totalAll}` : `已收录 ${totalDisc}/${totalAll}`;
  ctx.fillText(cntTxt, leftEndX, tabY + (compact ? 17 : 19));
  leftEndX += ctx.measureText(cntTxt).width + 10;

  // 右侧按钮组（3 分类 + 全览开关，PC 端末尾补 ✕）：严格限定在 [leftEndX, rightLimit] 内，数学上零重叠！
  const closeDeskW = isTouch ? 0 : 34;
  const rightLimit = sx + scrollW - Math.max(padX, capsuleSafeRight) - closeDeskW;
  const availRightW = Math.max(220, rightLimit - leftEndX);
  const gapTab = compact ? 5 : 8;
  const modeW = clamp(Math.floor(availRightW * (compact ? 0.22 : 0.24)), 62, 118);
  const catsAvailW = availRightW - modeW - gapTab * COMPENDIUM_CATEGORIES.length;
  const catW = clamp(Math.floor(catsAvailW / COMPENDIUM_CATEGORIES.length), 58, 106);
  const totalRightW = catW * COMPENDIUM_CATEGORIES.length + modeW + gapTab * COMPENDIUM_CATEGORIES.length;
  let tabX = Math.max(leftEndX, rightLimit - totalRightW);

  for (let i = 0; i < COMPENDIUM_CATEGORIES.length; i++) {
    const cat = COMPENDIUM_CATEGORIES[i];
    const catList = getEntriesByCategory(cat.id);
    const catFound = catList.filter((e) => e.alwaysUnlocked || (discoveredSet && discoveredSet.has(e.id))).length;
    const isAct = ctrl.category === cat.id;
    ctx.fillStyle = isAct ? 'rgba(156, 43, 34, 0.16)' : 'rgba(54, 40, 27, 0.06)';
    ctx.strokeStyle = isAct ? '#8e281e' : 'rgba(54, 40, 27, 0.34)';
    ctx.lineWidth = isAct ? 1.5 : 1.0;
    ctx.beginPath(); ctx.roundRect(tabX, tabY, catW, tabH, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = isAct ? '#7a1e16' : '#3a2c1e';
    ctx.font = compact
      ? (isAct ? 'bold 11px "Songti SC", serif' : '11px "Songti SC", serif')
      : (isAct ? 'bold 13px "Songti SC", serif' : '12px "Songti SC", serif');
    ctx.textAlign = 'center';
    ctx.fillText(`${cat.label} ${catFound}/${catList.length}`, tabX + catW * 0.5, tabY + (compact ? 17 : 19));
    ctrl.hitboxes.push({ x: tabX, y: tabY, w: catW, h: tabH, kind: 'category', value: cat.id });
    tabX += catW + gapTab;
  }

  const modeX = tabX;
  ctx.fillStyle = ctrl.previewAll ? 'rgba(38, 108, 94, 0.18)' : 'rgba(54, 40, 27, 0.08)';
  ctx.strokeStyle = ctrl.previewAll ? '#226658' : 'rgba(54, 40, 27, 0.42)';
  ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.roundRect(modeX, tabY, modeW, tabH, 5); ctx.fill(); ctx.stroke();
  ctx.fillStyle = ctrl.previewAll ? '#195045' : '#3a2c1e';
  ctx.font = compact ? 'bold 11px "Songti SC", serif' : 'bold 12px "Songti SC", serif';
  ctx.textAlign = 'center';
  const modeTxt = isTouch || compact
    ? (ctrl.previewAll ? '全览中' : '遭遇录')
    : (ctrl.previewAll ? '全览模式 · G' : '遭遇收录 · G');
  ctx.fillText(modeTxt, modeX + modeW * 0.5, tabY + (compact ? 17 : 19));
  ctrl.hitboxes.push({ x: modeX, y: tabY, w: modeW, h: tabH, kind: 'toggle_preview_all' });

  if (!isTouch) {
    const closeX = sx + scrollW - padX - 28;
    ctx.fillStyle = 'rgba(156, 43, 34, 0.12)';
    ctx.strokeStyle = 'rgba(140, 40, 30, 0.55)';
    ctx.beginPath(); ctx.roundRect(closeX, tabY, 28, tabH, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7a1e16';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('✕', closeX + 14, tabY + (compact ? 18 : 19));
    ctrl.hitboxes.push({ x: closeX, y: tabY, w: 28, h: tabH, kind: 'close' });
  }

  ctx.strokeStyle = 'rgba(54, 40, 27, 0.24)';
  ctx.lineWidth = 1.0;
  ctx.beginPath(); ctx.moveTo(sx + padX, sy + headerH); ctx.lineTo(sx + scrollW - padX, sy + headerH); ctx.stroke();

  // ==================== 左栏目录（自适应宽度 + 触控拖拽滑动 + 滚动条） ====================
  const footerReserve = compact ? 14 : 34;
  const listX = sx + padX;
  const listY = sy + headerH + (compact ? 8 : 12);
  const listW = compact ? Math.round(clamp(scrollW * 0.30, 178, 224)) : 248;
  const listH = scrollH - (listY - sy) - footerReserve;
  const entries = getEntriesByCategory(ctrl.category);
  const activeEntry = getActiveCompendiumEntry(ctrl);
  const rowH = compact ? 28 : 34;
  const maxVisible = Math.max(1, Math.floor((listH - 10) / rowH));
  if (!ctrl._drag) {
    if (ctrl.selectedIdx < ctrl.scrollOffset) ctrl.scrollOffset = ctrl.selectedIdx;
    if (ctrl.selectedIdx >= ctrl.scrollOffset + maxVisible) ctrl.scrollOffset = ctrl.selectedIdx - maxVisible + 1;
  }
  ctrl.scrollOffset = clamp(ctrl.scrollOffset, 0, Math.max(0, entries.length - maxVisible));
  ctrl.listRect = { x: listX, y: listY, w: listW, h: listH, rowH };

  ctx.fillStyle = 'rgba(38, 28, 18, 0.05)';
  ctx.strokeStyle = 'rgba(54, 40, 27, 0.20)';
  ctx.beginPath(); ctx.roundRect(listX, listY, listW, listH, 6); ctx.fill(); ctx.stroke();

  for (let i = 0; i < maxVisible; i++) {
    const idx = ctrl.scrollOffset + i;
    if (idx >= entries.length) break;
    const item = entries[idx];
    const isSel = idx === ctrl.selectedIdx;
    const isDisc = Boolean(item.alwaysUnlocked || (discoveredSet && discoveredSet.has(item.id)));
    const ry = listY + 5 + i * rowH;

    if (isSel) {
      ctx.fillStyle = 'rgba(156, 43, 34, 0.16)';
      ctx.strokeStyle = '#8e281e';
      ctx.lineWidth = 1.25;
      ctx.beginPath(); ctx.roundRect(listX + 5, ry, listW - 14, rowH - 3, 4); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = isDisc ? '#b42c22' : 'rgba(84, 68, 52, 0.32)';
    ctx.beginPath(); ctx.arc(listX + 16, ry + (rowH - 3) * 0.5, isDisc ? 3.2 : 2.4, 0, Math.PI * 2); ctx.fill();

    ctx.textAlign = 'left';
    ctx.font = compact
      ? (isSel ? 'bold 11.5px "Songti SC", serif' : '11.5px "Songti SC", serif')
      : (isSel ? 'bold 13px "Songti SC", serif' : '13px "Songti SC", serif');
    ctx.fillStyle = isDisc || ctrl.previewAll ? (isSel ? '#6e1912' : '#241a12') : 'rgba(64, 52, 40, 0.56)';
    const dispName = (isDisc || ctrl.previewAll) ? item.name : '？？？';
    ctx.fillText(dispName, listX + 26, ry + (compact ? 17 : 19));

    if (isDisc || ctrl.previewAll) {
      ctx.textAlign = 'right';
      ctx.font = compact ? '9.5px "Songti SC", serif' : '10px "Songti SC", serif';
      ctx.fillStyle = 'rgba(72, 56, 42, 0.65)';
      const shortHab = item.habitat.split('·')[0].trim();
      ctx.fillText(shortHab, listX + listW - 14, ry + (compact ? 17 : 19));
    }
    ctrl.hitboxes.push({ x: listX + 5, y: ry, w: listW - 14, h: rowH - 3, kind: 'entry', value: idx });
  }

  // 右侧微缩滚动轨提示
  if (entries.length > maxVisible) {
    const trackH = listH - 12;
    const thumbH = Math.max(22, (maxVisible / entries.length) * trackH);
    const ratio = ctrl.scrollOffset / Math.max(1, entries.length - maxVisible);
    const thumbY = listY + 6 + ratio * (trackH - thumbH);
    ctx.fillStyle = 'rgba(54, 40, 27, 0.14)';
    ctx.fillRect(listX + listW - 6, listY + 6, 3, trackH);
    ctx.fillStyle = 'rgba(142, 40, 30, 0.55)';
    ctx.beginPath(); ctx.roundRect(listX + listW - 6, thumbY, 3, thumbH, 1.5); ctx.fill();
  }

  // ==================== 右栏：实景赏鉴台（自适应缩放防裁切）+ 等宽五钮 + 自动折行物志 ====================
  const colGap = compact ? 12 : 18;
  const stageX = listX + listW + colGap;
  const stageY = listY;
  const stageW = sx + scrollW - padX - stageX;
  const ctrlBarH = compact ? 29 : 26;
  const noteH = compact ? 70 : 88;
  const gapV = compact ? 6 : 10;
  const stageH = Math.max(106, listH - ctrlBarH - noteH - gapV * 2);
  const backdrop = BACKDROPS[ctrl.backdropIdx] || BACKDROPS[0];
  const zoom = ZOOM_LEVELS[ctrl.zoomIdx] || 1.5;
  const fitScale = clamp((stageH - 16) / 228, 0.52, 1.0);

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(stageX, stageY, stageW, stageH, 6);
  ctx.clip();

  drawCompendiumBackdrop(ctx, stageX, stageY, stageW, stageH, backdrop.id, zoom * fitScale);

  if (activeEntry) {
    const isDisc = Boolean(activeEntry.alwaysUnlocked || (discoveredSet && discoveredSet.has(activeEntry.id)));
    const showFull = isDisc || ctrl.previewAll;
    const renderMode = backdrop.id === 'domain' ? 'ink_domain' : 'normal';
    ctx.save();
    if (!showFull) ctx.globalAlpha = 0.42;
    stepAndDrawPreviewEntity(ctx, ctrl, activeEntry, {
      cx: stageX + stageW * 0.5,
      cy: stageY + stageH * 0.54,
      dt,
      silhouetteOnly: !showFull,
      renderMode,
      continent,
      spriteBank,
      hero,
      fitScale,
    });
    ctx.restore();

    ctx.textAlign = 'left';
    ctx.font = compact ? '10.5px "Songti SC", serif' : '11px "Songti SC", serif';
    ctx.fillStyle = backdrop.id === 'night' ? 'rgba(232, 222, 202, 0.74)' : 'rgba(46, 34, 24, 0.68)';
    const poseLabel = POSES[ctrl.poseIdx]?.label || '静立';
    ctx.fillText(
      `${zoom.toFixed(1)}× · ${backdrop.label} · ${poseLabel}${ctrl.paused ? '（定格）' : ''}`,
      stageX + 12,
      stageY + (compact ? 18 : 22),
    );

    if (!showFull) {
      ctx.textAlign = 'center';
      ctx.font = compact ? 'bold 12.5px "Songti SC", serif' : 'bold 14px "Songti SC", serif';
      ctx.fillStyle = backdrop.id === 'night' ? 'rgba(232, 222, 202, 0.62)' : 'rgba(64, 48, 34, 0.62)';
      ctx.fillText('未曾逢面 · 仅留淡影', stageX + stageW * 0.5, stageY + stageH - 14);
    }
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(54, 40, 27, 0.44)';
  ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.roundRect(stageX, stageY, stageW, stageH, 6); ctx.stroke();

  // 五枚观赏操控钮：按 stageW 精确等分，100% 永不右溢！
  const barY = stageY + stageH + gapV;
  const btnGap = compact ? 5 : 8;
  const ctrlItems = (isTouch || compact)
    ? [
        { label: `缩放 ${zoom.toFixed(1)}×`, active: false, kind: 'cycle_zoom' },
        { label: `朝向 ${ctrl.faceSign >= 0 ? '右' : '左'}`, active: false, kind: 'flip_face' },
        { label: `底纸 ${backdrop.label}`, active: false, kind: 'cycle_backdrop' },
        { label: `姿态 ${POSES[ctrl.poseIdx]?.label || '静立'}`, active: false, kind: 'cycle_pose' },
        { label: ctrl.paused ? '继续动态' : '单帧定格', active: ctrl.paused, kind: 'toggle_pause' },
      ]
    : [
        { label: `缩放 ${zoom.toFixed(1)}× · Z/X`, active: false, kind: 'cycle_zoom' },
        { label: `朝向 ${ctrl.faceSign >= 0 ? '右' : '左'} · F`, active: false, kind: 'flip_face' },
        { label: `底纸 ${backdrop.label} · C`, active: false, kind: 'cycle_backdrop' },
        { label: `姿态 ${POSES[ctrl.poseIdx]?.label || '静立'} · V`, active: false, kind: 'cycle_pose' },
        { label: ctrl.paused ? '继续动态 · P' : '单帧定格 · P', active: ctrl.paused, kind: 'toggle_pause' },
      ];
  const btnW = Math.floor((stageW - btnGap * (ctrlItems.length - 1)) / ctrlItems.length);
  for (let i = 0; i < ctrlItems.length; i++) {
    const it = ctrlItems[i];
    const bx = stageX + i * (btnW + btnGap);
    const wThis = i === ctrlItems.length - 1 ? (stageX + stageW - bx) : btnW;
    ctx.fillStyle = it.active ? 'rgba(156, 43, 34, 0.16)' : 'rgba(54, 40, 27, 0.07)';
    ctx.strokeStyle = it.active ? '#8e281e' : 'rgba(54, 40, 27, 0.32)';
    ctx.lineWidth = it.active ? 1.4 : 1.0;
    ctx.beginPath(); ctx.roundRect(bx, barY, wThis, ctrlBarH, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = it.active ? '#7a1e16' : '#322518';
    ctx.font = compact
      ? (it.active ? 'bold 10.5px "Songti SC", serif' : '10.5px "Songti SC", serif')
      : (it.active ? 'bold 11.5px "Songti SC", serif' : '11.5px "Songti SC", serif');
    ctx.textAlign = 'center';
    ctx.fillText(it.label, bx + wThis * 0.5, barY + (compact ? 18.5 : 17));
    ctrl.hitboxes.push({ x: bx, y: barY, w: wThis, h: ctrlBarH, kind: it.kind });
  }

  // 下方物志说明卡（严格像素级折行，绝不右溢！）
  const noteY = barY + ctrlBarH + gapV;
  ctx.fillStyle = 'rgba(38, 28, 18, 0.055)';
  ctx.strokeStyle = 'rgba(54, 40, 27, 0.22)';
  ctx.lineWidth = 1.0;
  ctx.beginPath(); ctx.roundRect(stageX, noteY, stageW, noteH, 6); ctx.fill(); ctx.stroke();

  if (activeEntry) {
    const isDisc = Boolean(activeEntry.alwaysUnlocked || (discoveredSet && discoveredSet.has(activeEntry.id)));
    const showFull = isDisc || ctrl.previewAll;
    const textMaxW = Math.max(120, stageW - 26);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#241a12';
    ctx.font = compact ? 'bold 13.5px "Songti SC", serif' : 'bold 16px "Songti SC", serif';
    const nameStr = showFull ? activeEntry.name : '未录之物';
    ctx.fillText(nameStr, stageX + 13, noteY + (compact ? 20 : 25));
    const nameW = ctx.measureText(nameStr).width;

    // 紧凑模式下将副标题并排置于名称右侧，省出一整行留给正文折行！
    ctx.fillStyle = '#8a2b20';
    ctx.font = compact ? '10.5px "Songti SC", serif' : '12px "Songti SC", serif';
    const subStr = showFull ? `${activeEntry.title} · 出没：${activeEntry.habitat}` : '行历山河，逢面即录';
    if (compact) {
      const subStartX = stageX + 13 + nameW + 14;
      const subAvailW = Math.max(60, stageX + stageW - 12 - subStartX);
      const subLines = wrapCanvasText(ctx, subStr, subAvailW, 1);
      if (subLines[0]) ctx.fillText(subLines[0], subStartX, noteY + 20);
    } else {
      const subLines = wrapCanvasText(ctx, subStr, textMaxW, 1);
      if (subLines[0]) ctx.fillText(subLines[0], stageX + 13, noteY + 45);
    }

    ctx.fillStyle = '#463728';
    ctx.font = compact ? '11.5px "Songti SC", serif' : '12.5px "Songti SC", serif';
    const noteStr = showFull ? activeEntry.inkNote : '纸面尚留淡墨轮廓，待亲身行至其境方可补全物志。';
    const noteLines = wrapCanvasText(ctx, noteStr, textMaxW, 2);
    const noteStartY = noteY + (compact ? 40 : 66);
    const lineStep = compact ? 16 : 18;
    for (let li = 0; li < noteLines.length; li++) {
      ctx.fillText(noteLines[li], stageX + 13, noteStartY + li * lineStep);
    }
  }

  if (!compact) {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(54, 40, 27, 0.72)';
    ctx.font = '11.5px "Songti SC", serif';
    ctx.fillText(
      isTouch
        ? '轻触左侧目录赏鉴 · 上下滑动翻阅 · 轻触右上切换分类'
        : 'W/S 选目 · Q/E 切类 · Z/X 缩放 · F 转向 · C 换底纸 · V 切姿态 · P 定格 · G 切换全览 · B/Esc 合卷',
      sx + scrollW * 0.5,
      sy + scrollH - 13,
    );
  }

  ctx.restore();
}

export function handleCompendiumKeydown(e, ctrl, { audio = null } = {}) {
  if (!ctrl || !ctrl.open) return false;
  const list = getEntriesByCategory(ctrl.category);
  const catIds = COMPENDIUM_CATEGORIES.map((c) => c.id);

  if (e.code === 'Escape' || e.code === 'KeyB') {
    e.preventDefault();
    if (!e.repeat) {
      ctrl.open = false;
      audio?.play?.('relic_read');
    }
    return true;
  }
  if (e.code === 'ArrowUp' || e.code === 'KeyW') {
    e.preventDefault();
    if (list.length) {
      ctrl.selectedIdx = (ctrl.selectedIdx - 1 + list.length) % list.length;
      ctrl.actionLoopCd = 0;
      audio?.play?.('stamp_mark');
    }
    return true;
  }
  if (e.code === 'ArrowDown' || e.code === 'KeyS') {
    e.preventDefault();
    if (list.length) {
      ctrl.selectedIdx = (ctrl.selectedIdx + 1) % list.length;
      ctrl.actionLoopCd = 0;
      audio?.play?.('stamp_mark');
    }
    return true;
  }
  if ((e.code === 'KeyQ' || e.code === 'ArrowLeft') && !e.repeat) {
    e.preventDefault();
    const ci = (catIds.indexOf(ctrl.category) - 1 + catIds.length) % catIds.length;
    ctrl.category = catIds[ci];
    ctrl.selectedIdx = 0;
    ctrl.scrollOffset = 0;
    audio?.play?.('relic_read');
    return true;
  }
  if ((e.code === 'KeyE' || e.code === 'ArrowRight') && !e.repeat) {
    e.preventDefault();
    const ci = (catIds.indexOf(ctrl.category) + 1) % catIds.length;
    ctrl.category = catIds[ci];
    ctrl.selectedIdx = 0;
    ctrl.scrollOffset = 0;
    audio?.play?.('relic_read');
    return true;
  }
  if (e.code === 'KeyZ' && !e.repeat) {
    e.preventDefault();
    ctrl.zoomIdx = Math.max(0, ctrl.zoomIdx - 1);
    return true;
  }
  if (e.code === 'KeyX' && !e.repeat) {
    e.preventDefault();
    ctrl.zoomIdx = Math.min(ZOOM_LEVELS.length - 1, ctrl.zoomIdx + 1);
    return true;
  }
  if (e.code === 'KeyF' && !e.repeat) {
    e.preventDefault();
    ctrl.faceSign = -ctrl.faceSign;
    return true;
  }
  if (e.code === 'KeyC' && !e.repeat) {
    e.preventDefault();
    ctrl.backdropIdx = (ctrl.backdropIdx + 1) % BACKDROPS.length;
    return true;
  }
  if (e.code === 'KeyV' && !e.repeat) {
    e.preventDefault();
    ctrl.poseIdx = (ctrl.poseIdx + 1) % POSES.length;
    ctrl.actionLoopCd = 0;
    return true;
  }
  if (e.code === 'KeyP' && !e.repeat) {
    e.preventDefault();
    ctrl.paused = !ctrl.paused;
    return true;
  }
  if (e.code === 'KeyG' && !e.repeat) {
    e.preventDefault();
    ctrl.previewAll = !ctrl.previewAll;
    audio?.play?.('relic_read');
    return true;
  }
  return true;
}

export function handleCompendiumClick(mx, my, ctrl, { audio = null } = {}) {
  if (!ctrl || !ctrl.open) return false;
  for (let i = 0; i < ctrl.hitboxes.length; i++) {
    const b = ctrl.hitboxes[i];
    if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) {
      if (b.kind === 'close') {
        ctrl.open = false;
        audio?.play?.('relic_read');
      } else if (b.kind === 'category') {
        ctrl.category = b.value;
        ctrl.selectedIdx = 0;
        ctrl.scrollOffset = 0;
        audio?.play?.('relic_read');
      } else if (b.kind === 'entry') {
        ctrl.selectedIdx = b.value;
        ctrl.actionLoopCd = 0;
        audio?.play?.('stamp_mark');
      } else if (b.kind === 'toggle_preview_all') {
        ctrl.previewAll = !ctrl.previewAll;
        audio?.play?.('relic_read');
      } else if (b.kind === 'cycle_zoom') {
        ctrl.zoomIdx = (ctrl.zoomIdx + 1) % ZOOM_LEVELS.length;
      } else if (b.kind === 'flip_face') {
        ctrl.faceSign = -ctrl.faceSign;
      } else if (b.kind === 'cycle_backdrop') {
        ctrl.backdropIdx = (ctrl.backdropIdx + 1) % BACKDROPS.length;
      } else if (b.kind === 'cycle_pose') {
        ctrl.poseIdx = (ctrl.poseIdx + 1) % POSES.length;
        ctrl.actionLoopCd = 0;
      } else if (b.kind === 'toggle_pause') {
        ctrl.paused = !ctrl.paused;
      }
      return true;
    }
  }
  return true;
}
