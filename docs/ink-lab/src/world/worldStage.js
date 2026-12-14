import {
  drawCalligraphicRibbon,
  drawCastInkShadow,
  drawDelayedHazardStrike,
  drawInkSilhouetteSheet,
  drawWallCastShadow,
  INK,
} from '../render/brushEngine.js';
import { clamp, lerp } from '../core/math.js';
import {
  getActorAirZ,
  getActorTerrainZ,
  LEGACY_ELEV_UNIT_PX,
  setActorAirZ,
  setActorTerrainZ,
  syncActorHeightMirrors,
} from '../physics/elevation.js';
import { BLADE_SCARS, isTravelerPresent } from '../narrative/worldFacts.js';
import {
  clampToWalkableSectors,
  DEFAULT_REGION_ID,
  getRegionDef,
  listRegionDefs,
  resolveRegionAtPoint,
  SEAMLESS_CHASMS,
  SEAMLESS_ICE_ZONES,
  SEAMLESS_OIL_TRENCHES,
  SEAMLESS_OUTER_PROPS,
  SEAMLESS_OUTER_REEDS,
  SEAMLESS_PLATEAUS,
  SEAMLESS_QUICKSANDS,
  SEAMLESS_STAIRS,
  SEAMLESS_WATER_ZONES,
  SEAMLESS_WORLD_BOUNDS,
  SEAMLESS_ZIPLINES,
  WALKABLE_SECTORS,
  WORLD_BOUNDARY_CORNERS,
  WORLD_BOUNDARY_EDGES,
  WORLD_OUTER_MASSES,
} from './worldRegions.js';
import { createAct1TerrainEngine } from '../terrain/terrainEngine.js';

export const WORLD_BOUNDS = { x1: 80, x2: 2520, y1: 120, y2: 960 };
export const AFTERLIGHT_LAMP_POS = { x: 572, y: 578, radius: 52 };
export const AFTERLIGHT_REST_SPOT = { x: 648, y: 586, faceSign: -1 };

export const TIME_PRESETS = {
  dusk: {
    id: 'dusk',
    label: '暮沙残阳',
    skyTop: 'rgba(232, 186, 128, 0.44)',
    skyMid: 'rgba(242, 214, 172, 0.16)',
    sunColor: 'rgba(188, 52, 32, 0.30)',
    sunCore: 'rgba(214, 72, 42, 0.45)',
    sunPos: { x: 0.72, y: 0.25, r: 72 },
    farMount: 'rgba(92, 66, 48, 0.20)',
    midMount: 'rgba(72, 54, 42, 0.28)',
    wallTint: 'rgba(66, 50, 38, 0.48)',
    nightWash: 0,
    ambientWind: 1.0,
    fireGlowAlpha: 0.34,
  },
  wind: {
    id: 'wind',
    label: '苍昼朔风',
    skyTop: 'rgba(246, 240, 226, 0.56)',
    skyMid: 'rgba(232, 222, 200, 0.12)',
    sunColor: 'rgba(170, 148, 114, 0.16)',
    sunCore: 'rgba(248, 240, 220, 0.35)',
    sunPos: { x: 0.24, y: 0.20, r: 54 },
    farMount: 'rgba(68, 60, 52, 0.18)',
    midMount: 'rgba(54, 48, 42, 0.26)',
    wallTint: 'rgba(54, 46, 38, 0.44)',
    nightWash: 0,
    ambientWind: 1.65,
    fireGlowAlpha: 0.22,
  },
  night: {
    id: 'night',
    label: '血月孤夜',
    skyTop: 'rgba(22, 28, 38, 0.62)',
    skyMid: 'rgba(34, 40, 50, 0.36)',
    sunColor: 'rgba(196, 62, 48, 0.26)',
    sunCore: 'rgba(235, 194, 168, 0.62)',
    sunPos: { x: 0.76, y: 0.20, r: 58 },
    farMount: 'rgba(22, 26, 34, 0.34)',
    midMount: 'rgba(18, 20, 26, 0.44)',
    wallTint: 'rgba(24, 24, 28, 0.58)',
    nightWash: 0.34,
    ambientWind: 1.25,
    fireGlowAlpha: 0.58,
  },
  dawn: {
    id: 'dawn',
    label: '破晓天光',
    skyTop: '#d7e3ee',
    skyMid: '#f3d8b4',
    skyBot: '#f5e4c8',
    sunColor: 'rgba(255, 224, 152, 0.88)',
    sunPos: { x: 0.24, y: 0.24, r: 66 },
    farMount: 'rgba(98, 108, 122, 0.26)',
    midMount: 'rgba(72, 74, 82, 0.34)',
    wallTint: 'rgba(84, 70, 58, 0.32)',
    nightWash: 0,
    ambientWind: 0.65,
    fireGlowAlpha: 0.28,
  },
};

export const TIME_ORDER = ['dusk', 'wind', 'night'];

function makeBannerChain(x, y, count = 6, seg = 11) {
  const nodes = [];
  for (let i = 0; i < count; i++) {
    nodes.push({ x: x - i * seg, y: y + i * 2, ox: x - i * seg, oy: y + i * 2 });
  }
  return { nodes, seg };
}

function stepBannerChain(ch, pinX, pinY, windX, dt, phase = 0) {
  const { nodes, seg } = ch;
  const dtSq = dt * dt;
  const t = performance.now() * 0.001;
  nodes[0].x = pinX; nodes[0].y = pinY; nodes[0].ox = pinX; nodes[0].oy = pinY;
  for (let i = 1; i < nodes.length; i++) {
    const p = nodes[i];
    const vx = (p.x - p.ox) * 0.90;
    const vy = (p.y - p.oy) * 0.90;
    p.ox = p.x; p.oy = p.y;
    const wave = Math.sin(t * 7.2 - i * 0.9 + phase) * (95 + i * 32);
    p.x += vx + windX * dtSq;
    p.y += vy + (240 + wave) * dtSq;
  }
  for (let it = 0; it < 4; it++) {
    nodes[0].x = pinX; nodes[0].y = pinY;
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1], b = nodes[i];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.001;
      const diff = (d - seg) / d;
      b.x -= dx * diff;
      b.y -= dy * diff;
    }
  }
}

/** 创建「赤沙断驿 · 孤烟古道」单区交互切片状态 */
/** 为场景所有静态物件与芦苇挂接统一 3/4 空间元数据（heightClass / sortY / footprints / occluderBox） */
function buildPropSpatialMeta(pr) {
  const x = pr.x;
  const y = pr.y;
  if (pr.type === 'tea_shed') {
    return {
      heightClass: 'solid',
      sortY: y + 8,
      occluderSortY: y + 6,
      roofAlpha: 1,
      // 仅茶炉/老马内芯与四根棚柱占地面脚印；棚北与西口(696,590)/(648,586)完全畅通
      footprints: [
        { kind: 'rect', x1: x - 18, y1: y - 20, x2: x + 34, y2: y - 4 },
        { kind: 'ellipse', cx: x - 48, cy: y - 24, rx: 7, ry: 4.5 },
        { kind: 'ellipse', cx: x + 48, cy: y - 24, rx: 7, ry: 4.5 },
        { kind: 'ellipse', cx: x - 48, cy: y + 2,  rx: 7, ry: 4.5 },
        { kind: 'ellipse', cx: x + 48, cy: y + 2,  rx: 7, ry: 4.5 },
      ],
      occluderBox: { x1: x - 70, x2: x + 70, y1: y - 104, y2: y + 4 },
    };
  }
  if (pr.type === 'gate') {
    return {
      heightClass: 'solid',
      sortY: y + 6,
      occluderSortY: y + 2,
      roofAlpha: 1,
      // 仅左右双石柱墩占地面脚印，中央拱门通道完全可南北穿行！
      footprints: [
        { kind: 'ellipse', cx: x - 50, cy: y + 2, rx: 14, ry: 8.5 },
        { kind: 'ellipse', cx: x + 50, cy: y + 2, rx: 14, ry: 8.5 },
      ],
      occluderBox: { x1: x - 80, x2: x + 80, y1: y - 160, y2: y + 2 },
    };
  }
  if (pr.type === 'cover_wall') {
    return {
      heightClass: 'low',
      sortY: y + 2,
      footprints: [
        { kind: 'rect', x1: pr.x1, y1: y - 8, x2: pr.x2, y2: y + 6 },
      ],
    };
  }
  if (pr.type === 'pillar') {
    return {
      heightClass: 'solid',
      sortY: y + 2,
      footprints: [
        { kind: 'ellipse', cx: x, cy: y, rx: 21, ry: 12 },
      ],
    };
  }
  if (pr.type === 'beacon') {
    return {
      heightClass: 'solid',
      sortY: y + 6,
      occluderSortY: y + 2,
      roofAlpha: 1,
      footprints: [
        { kind: 'rect', x1: x - 38, y1: y - 18, x2: x + 38, y2: y + 6 },
      ],
      occluderBox: { x1: x - 52, x2: x + 52, y1: y - 138, y2: y - 12 },
    };
  }
  if (pr.type === 'campfire') {
    return {
      heightClass: 'low',
      sortY: y,
      footprints: [
        { kind: 'ellipse', cx: x, cy: y, rx: 20, ry: 11 },
      ],
    };
  }
  if (pr.type === 'afterlight_lamp') {
    return {
      heightClass: 'low',
      sortY: y + 4,
      // 灯柱与矮茶桌占小脚印，东侧木凳(x+64..92, AFTERLIGHT_REST_SPOT=648,586)留空方便落座
      footprints: [
        { kind: 'ellipse', cx: x, cy: y + 2, rx: 7, ry: 4.5 },
        { kind: 'rect', x1: x + 21, y1: y - 6, x2: x + 60, y2: y + 4, tag: 'afterlight_table' },
      ],
    };
  }
  if (pr.type === 'bounty_post' || pr.type === 'lore_tablet') {
    return {
      heightClass: 'solid',
      sortY: y + 2,
      footprints: [{ kind: 'ellipse', cx: x, cy: y, rx: 13, ry: 7 }],
    };
  }
  if (pr.type === 'blade_scar') {
    return {
      heightClass: 'solid',
      sortY: y + 2,
      footprints: [{ kind: 'ellipse', cx: x, cy: y, rx: 22, ry: 11 }],
    };
  }
  if (pr.type === 'traveler_npc') {
    return {
      heightClass: 'low',
      sortY: y + 2,
      footprints: [],
    };
  }
  if (pr.type === 'canal_brazier') {
    return {
      heightClass: 'low',
      sortY: y + 2,
      footprints: [{ kind: 'ellipse', cx: x, cy: y, rx: 14, ry: 8 }],
    };
  }
  if (pr.type === 'sluice_wheel' || pr.type === 'zipline_post' || pr.type === 'drawbridge_lever') {
    return {
      heightClass: 'solid',
      sortY: y + 2,
      footprints: [{ kind: 'ellipse', cx: x, cy: y, rx: 18, ry: 10 }],
    };
  }
  if (pr.type === 'wood_barricade') {
    return {
      heightClass: 'low',
      sortY: y + 2,
      footprints: [{ kind: 'rect', x1: x - 18, y1: y - 34, x2: x + 18, y2: y + 34 }],
    };
  }
  if (pr.type === 'cracked_rock') {
    return {
      heightClass: 'solid',
      sortY: y + 2,
      footprints: [{ kind: 'ellipse', cx: x, cy: y, rx: 28, ry: 34 }],
    };
  }
  if (pr.type === 'banner') {
    return {
      heightClass: 'solid',
      sortY: y,
      footprints: [{ kind: 'ellipse', cx: x, cy: y, rx: 7, ry: 4.5 }],
    };
  }
  if (pr.type === 'lantern') {
    return {
      heightClass: 'solid',
      sortY: y - 2,
      footprints: [{ kind: 'ellipse', cx: x - 62, cy: y - 6, rx: 9, ry: 5.5 }],
    };
  }
  if (pr.type === 'stele') {
    return {
      heightClass: 'solid',
      sortY: y + 2,
      footprints: [{ kind: 'ellipse', cx: x, cy: y, rx: 14, ry: 8 }],
    };
  }
  if (pr.type === 'dead_tree') {
    return {
      hp: pr.hp ?? 2,
      maxHp: pr.maxHp ?? 2,
      shake: 0,
      fallT: 0,
      fallDirX: pr.flip || 1,
      fallDirY: 0,
      bridgedChasmId: null,
      heightClass: 'solid',
      sortY: y + 2,
      footprints: [{ kind: 'ellipse', cx: x, cy: y, rx: 12, ry: 7.5 }],
    };
  }
  if (pr.type === 'frost_stone') {
    return {
      shake: 0,
      pulse: 0,
      cooldown: 0,
      heightClass: 'solid',
      sortY: y + 2,
      footprints: [{ kind: 'ellipse', cx: x, cy: y, rx: 16, ry: 9.5 }],
    };
  }
  if (pr.type === 'sword_shrine') {
    return {
      solved: Boolean(pr.solved),
      pulse: 0,
      shake: 0,
      heightClass: 'solid',
      sortY: y + 2,
      footprints: [{ kind: 'ellipse', cx: x, cy: y, rx: 18, ry: 10 }],
    };
  }
  if (pr.type === 'desert_rock') {
    const rx = Math.max(16, (pr.rx || 32) * 0.62);
    const ry = Math.max(9, (pr.ry || 16) * 0.56);
    return {
      heightClass: 'low',
      sortY: y + 2,
      footprints: [{ kind: 'ellipse', cx: x, cy: y, rx, ry }],
    };
  }
  return {
    heightClass: 'low',
    sortY: y,
    footprints: [],
  };
}

/** 返回该物件当前生效的地面碰撞脚印（倒塌残柱自动失效） */
export function getActivePropFootprints(pr) {
  if (!pr || !pr.footprints || pr.footprints.length === 0) return [];
  if ((pr.type === 'pillar' || pr.type === 'wood_barricade' || pr.type === 'cracked_rock' || pr.type === 'dead_tree') && pr.hp <= 0) return [];
  return pr.footprints;
}

function testFootprintOverlap(fp, x, y, padX, padY) {
  if (fp.kind === 'ellipse') {
    const erx = fp.rx + padX;
    const ery = fp.ry + padY;
    const nx = (x - fp.cx) / erx;
    const ny = (y - fp.cy) / ery;
    return (nx * nx + ny * ny) < 1;
  }
  if (fp.kind === 'rect') {
    const qx = clamp(x, fp.x1, fp.x2);
    const qy = clamp(y, fp.y1, fp.y2);
    const dx = x - qx;
    const dy = y - qy;
    const sy = padX / Math.max(1, padY);
    return Math.hypot(dx, dy * sy) < padX;
  }
  return false;
}

/** 统一 3/4 地面脚印碰撞解算：支持椭圆与圆角矩形顺滑贴墙，且敌兵/首领高速冲锋撞上残柱时将震塌石柱并眩晕破势！ */
export function resolveFootprintCollisions(stage, actors, { hero = null, onEffect = null } = {}) {
  const padX = 12.5;
  const padY = 7.8;
  const sy = padX / padY;

  for (let pass = 0; pass < 2; pass++) {
    for (const pr of stage.props) {
      const fps = getActivePropFootprints(pr);
      if (!fps.length) continue;
      const prX = pr.x != null ? pr.x : ((pr.x1 + pr.x2) * 0.5);
      const prY = pr.y;
      for (const act of actors) {
        if (!act || act.animState === 'dead') continue;
        if (Math.abs(act.x - prX) > 260 || Math.abs(act.y - prY) > 180) continue;
        const actAirH = getActorAirZ(act, LEGACY_ELEV_UNIT_PX);
        if ((pr.type === 'cover_wall' || pr.type === 'wood_barricade') && actAirH > 24) continue;
        const skipAfterlightTable = Boolean(
          pr.type === 'afterlight_lamp'
          && (act.afterlightState === 'settling' || act.afterlightState === 'resting'),
        );
        for (const fp of fps) {
          if (skipAfterlightTable && fp.tag === 'afterlight_table') continue;
          let hitNow = false;
          if (fp.kind === 'ellipse') {
            const erx = fp.rx + padX;
            const ery = fp.ry + padY;
            const dx = act.x - fp.cx;
            const dyScaled = (act.y - fp.cy) * (erx / ery);
            const d = Math.hypot(dx, dyScaled);
            if (d < erx) {
              hitNow = true;
              if (d > 0.001) {
                const push = erx - d;
                act.x += (dx / d) * push;
                act.y += (dyScaled / d) * push * (ery / erx);
              } else {
                act.y += ery;
              }
            }
          } else if (fp.kind === 'rect') {
            const qx = clamp(act.x, fp.x1, fp.x2);
            const qy = clamp(act.y, fp.y1, fp.y2);
            const dx = act.x - qx;
            const dy = act.y - qy;
            const d = Math.hypot(dx, dy * sy);
            if (d > 0.0001 && d < padX) {
              hitNow = true;
              const push = padX - d;
              act.x += (dx / d) * push;
              act.y += ((dy * sy) / d) * (push / sy);
            } else if (d <= 0.0001) {
              hitNow = true;
              const penL = act.x - fp.x1 + padX;
              const penR = fp.x2 - act.x + padX;
              const penT = (act.y - fp.y1 + padY) * sy;
              const penB = (fp.y2 - act.y + padY) * sy;
              const minP = Math.min(penL, penR, penT, penB);
              if (minP === penL) act.x = fp.x1 - padX;
              else if (minP === penR) act.x = fp.x2 + padX;
              else if (minP === penT) act.y = fp.y1 - padY;
              else act.y = fp.y2 + padY;
            }
          }
          // 真实地形战术博弈：敌兵或首领冲锋撞上石柱 -> 石柱崩塌、敌身破势眩晕（旷野绕石引撞人马体验！）
          if (
            hitNow && pass === 0 && pr.type === 'pillar' && pr.hp > 0
            && act !== hero && act.animState === 'attack'
            && act.combat && act.combat.activeMove
            && ((act.combat.activeMove.lunge || 0) >= 120 || Math.hypot(act.vx || 0, act.vy || 0) >= 175)
          ) {
            pr.hp = 0;
            pr.collapseDir = (act.x <= pr.x) ? 1 : -1;
            pr.shake = 0.25;
            act.combat.activeMove = null;
            act.activeArc = null;
            act.glintFlash = null;
            act.posture = act.maxPosture || 100;
            act.animState = 'staggered';
            act.staggerTimer = act.isBoss ? 2.6 : 3.2;
            act.hitFlash = 0.26;
            act.vx = -(act.vx || 0) * 0.35;
            act.vy = -(act.vy || 0) * 0.35;
            act.murmur = { text: act.isBoss ? '呃……竟借石柱卸我冲势！' : '哎哟！撞柱上了！', life: 2.6, maxLife: 2.6 };
            spawnShatterBits(stage, pr.x, pr.y - 46, '#7a6852', 16);
            onEffect?.({ type: 'pillar_collapse', x: pr.x, y: pr.y - 36, faceSign: pr.collapseDir, hitstop: 0.09, shake: 15 });
            onEffect?.({ type: 'posture_break', x: act.x, y: act.y - 54, faceSign: act.faceSign || 1 });
          }
        }
      }
    }
    for (const act of actors) {
      if (!act || act.animState === 'dead') continue;
      const cl = clampToWalkableSectors(act.x, act.y, 16);
      if (cl.clamped) {
        if (Math.abs(cl.x - act.x) > 0.1) act.vx = 0;
        if (Math.abs(cl.y - act.y) > 0.1) act.vy = 0;
        act.x = cl.x;
        act.y = cl.y;
      }
    }
  }
}

export function createWorldStage(timeId = 'dusk', regionId = DEFAULT_REGION_ID) {
  const regionDef = getRegionDef(regionId);
  const bounds = { ...SEAMLESS_WORLD_BOUNDS };
  const exits = [];

  if (false) {
    const reeds = (regionDef.reeds || []).map((r, i) => ({
      ...r,
      id: i,
      cut: false,
      heightClass: r.tall ? 'cover' : 'ground',
      sortY: r.y + (r.tall ? 6 : 0),
      swayPhase: i * 1.37,
      blades: r.tall ? 9 : (5 + (i % 3)),
    }));

    const props = (regionDef.props || []).map((raw) => {
      const pr = { ...raw };
      if (pr.type === 'banner' && !pr.chain) {
        pr.chain = makeBannerChain(pr.x, pr.y - (pr.height || 152) + 10, 6, 12);
      }
      return { ...pr, ...buildPropSpatialMeta(pr) };
    });

    const cloudShadows = (regionDef.cloudShadows || []).map((c) => ({ ...c }));
    const sandStreaks = Array.from({ length: 34 }, (_, i) => ({
      x: (i * 197) % 1680,
      y: 30 + (i * 97) % 980,
      len: 20 + (i % 5) * 14,
      spd: 145 + (i % 4) * 58,
    }));

    return {
      regionId: regionDef.id,
      regionDef,
      bounds,
      exits,
      timeId,
      windGust: 1.0,
      windBlast: 0,
      bossTriggered: false,
      victoryLit: false,
      teaNpc: null,
      storyFlags: {
        talkedTeaNpc: false,
        teaGifted: false,
        readBounty: false,
        usedSidePath: false,
        reachedMainNode: false,
        bossDefeated: false,
        afterlightLit: false,
      },
      reeds,
      props,
      oilPools: [],
      fireZones: [],
      pickups: [],
      relics: [],
      pebbles: [],
      soundRipples: [],
      arrows: [],
      hooks: [],
      swordWaves: [],
      bombs: [],
      oilTrenches: (regionDef.oilTrenches || []).map((t) => ({ ...t })),
      waterRipples: [],
      galeState: regionDef.galeSpec ? { timer: 0, phase: 'calm', strength: 0, forceX: 0, forceY: 0 } : null,
      cutLeaves: [],
      cloudShadows,
      sandStreaks,
    };
  }

  const reeds = [
    { x: 185, y: 455 }, { x: 245, y: 585 }, { x: 465, y: 430 }, { x: 560, y: 600 },
    { x: 690, y: 445 },
    // 院落北侧高密苇丛（纵深向北拉开至 y≈300..438，提供北翼迂回与藏身动线）
    { x: 925, y: 436, tall: true },
    { x: 1125, y: 424, tall: true },
    { x: 1215, y: 312, tall: true },
    { x: 1580, y: 318, tall: true },
    { x: 1615, y: 438, tall: true },
    { x: 1830, y: 392, tall: true },
    // 南墙苇沟短支路（tall: true — 紧贴茶棚后方三段矮垣与缺口，覆盖斜角视线，按 Shift 慢步即可悄声绕抵东石门）
    { x: 795, y: 606, tall: true },
    { x: 880, y: 608, tall: true },
    { x: 1135, y: 608, tall: true },
    { x: 1230, y: 610, tall: true },
    { x: 1420, y: 608, tall: true },
    { x: 1495, y: 608, tall: true },
    { x: 1665, y: 598, tall: true },
    { x: 2040, y: 605 },
    { x: 2340, y: 445 },
    // 3/4 四向荒野延展芦苇与沙草（北碑道 / 南干河床 / 西沙坡）
    { x: 310, y: 315 }, { x: 545, y: 270 }, { x: 470, y: 185 }, { x: 675, y: 245 },
    { x: 375, y: 715 }, { x: 525, y: 745, tall: true }, { x: 640, y: 790 }, { x: 420, y: 880 },
    { x: 575, y: 905, tall: true }, { x: 745, y: 725 }, { x: 165, y: 345 }, { x: 190, y: 695 },
    ...SEAMLESS_OUTER_REEDS,
  ].map((r, i) => ({
    ...r,
    id: i,
    cut: false,
    heightClass: r.tall ? 'cover' : 'ground',
    sortY: r.y + (r.tall ? 6 : 0),
    swayPhase: i * 1.37,
    blades: r.tall ? 9 : (5 + (i % 3)),
  }));

  const props = [
    // 1. 西口篝火（歇脚调息 + 换时辰）
    { type: 'campfire', id: 'camp_west', x: 355, y: 472, lit: true, pulse: 0 },
    // 1.5 西口风化悬赏木桩（交代“无名捉钱客”东行缘由，无弹窗可按 E 细读）
    {
      type: 'bounty_post', id: 'bounty_west', x: 615, y: 452,
      title: '大朔悬赏榜 · 残页',
      lines: [
        '“赤沙断驿百户裴骁，私放北境流民、抗旨拒缴官银。取其首级或残印者，赏纹银三百两。”',
        '榜文边角已被大漠风沙撕裂，下方用炭笔歪斜添着一行小字：莫信官府，他们自己先逃了。',
      ],
    },
    // 1.8 院落入口南侧废茶棚（主路清晰可见：炉烟、暖灯、断臂伤卒老马衣影，无箭头不强制对话）
    { type: 'tea_shed', id: 'tea_shed_west', x: 725, y: 584, smokePhase: 0 },
    // 1.85 茶棚西外沿低挂冷灯笼 + 矮茶桌与木凳（独立于战斗灯笼，仅裴骁战败后显为可互动）
    { type: 'afterlight_lamp', id: 'tea_afterlight_lamp', x: AFTERLIGHT_LAMP_POS.x, y: AFTERLIGHT_LAMP_POS.y, litT: 0 },
    // 1.9 院落南北残垣围合（南缘三段矮垣保留苇沟潜行，北缘新增两段风化断垣拉开 3/4 立体院落纵深）
    { type: 'cover_wall', id: 'wall_s1', x1: 915,  x2: 1110, y: 566, h: 42 },
    { type: 'cover_wall', id: 'wall_s2', x1: 1215, x2: 1390, y: 566, h: 40 },
    { type: 'cover_wall', id: 'wall_s3', x1: 1490, x2: 1635, y: 566, h: 42 },
    { type: 'cover_wall', id: 'wall_n1', x1: 950,  x2: 1130, y: 344, h: 40 },
    { type: 'cover_wall', id: 'wall_n2', x1: 1310, x2: 1505, y: 344, h: 42 },
    // 2. 驿道破旗（Verlet 物理残幡）
    { type: 'banner', id: 'flag_west', x: 430, y: 416, height: 148, label: '悬', chain: makeBannerChain(430, 416 - 138, 6, 12) },
    { type: 'banner', id: 'flag_gate', x: 1645, y: 412, height: 162, label: '驿', chain: makeBannerChain(1645, 412 - 152, 6, 13) },
    // 3. 可破坏陶酒坛（击碎掉落回血葫芦）
    { type: 'wine_jar', id: 'wine_1', x: 520, y: 505, intact: true, hasGourd: true },
    { type: 'wine_jar', id: 'wine_2', x: 1475, y: 458, intact: true, hasGourd: true },
    { type: 'wine_jar', id: 'wine_3', x: 1860, y: 562, intact: true, hasGourd: true },
    // 4. 火油坛（轻斩泼油减速；重劈/火源/落灯瞬间引爆赤墨火海！）
    { type: 'oil_jar', id: 'oil_1', x: 1055, y: 515, intact: true },
    { type: 'oil_jar', id: 'oil_2', x: 1340, y: 538, intact: true },
    { type: 'oil_jar', id: 'oil_3', x: 2015, y: 505, intact: true },
    // 5. 悬吊铁灯笼（挂在枯木驿架下，刀风/居合断绳坠地爆燃，与下方油坛形成绝妙连锁！）
    { type: 'lantern', id: 'lan_1', x: 1055, y: 502, anchorY: 318, state: 'hanging', curY: 382, vy: 0, swing: 0, swingV: 0 },
    { type: 'lantern', id: 'lan_2', x: 2015, y: 492, anchorY: 312, state: 'hanging', curY: 376, vy: 0, swing: 0.4, swingV: 0 },
    // 6. 风化夯土残柱（南北错落拉开演武坪与院落立体空间，可挡箭、更可引诱裴骁/敌兵冲锋撞柱震塌眩晕！）
    { type: 'pillar', id: 'pil_1', x: 1185, y: 432, hp: 2, maxHp: 2, shake: 0, collapseT: 0, collapseDir: 1 },
    { type: 'pillar', id: 'pil_2', x: 1410, y: 565, hp: 2, maxHp: 2, shake: 0, collapseT: 0, collapseDir: 1 },
    { type: 'pillar', id: 'pil_3', x: 1930, y: 406, hp: 2, maxHp: 2, shake: 0, collapseT: 0, collapseDir: 1 },
    { type: 'pillar', id: 'pil_4', x: 2245, y: 604, hp: 2, maxHp: 2, shake: 0, collapseT: 0, collapseDir: -1 },
    // 6.5 初始台地试炼石碑：断驿东院「崩山试锋石」（参悟解锁长按 J 蓄力崩山斩 + 赠玄铁碎锋）
    { type: 'blade_scar', id: 'trial_heavy_cleave', x: 1625, y: 492 },
    // 7. 断驿石门牌坊（中段 -> Boss 演武坪的视觉地标）
    { type: 'gate', id: 'east_gate', x: 1685, y: 422 },
    // 8. 东端烽燧台（击败裴骁后点亮直冲云霄的朱砂狼烟）
    { type: 'beacon', id: 'east_beacon', x: 2415, y: 438, lit: false, smokeT: 0, vistaRegionIds: ['0,0', '1,0', '0,1', '0,-1'] },
    // 9. 3/4 四向荒野自然地标（北荒碑道 / 南干河床 / 西沙丘 / 东侧外缘）
    { type: 'stele', id: 'stele_n1', x: 432, y: 286, h: 92, tilt: -0.08 },
    { type: 'stele', id: 'stele_n2', x: 608, y: 204, h: 106, tilt: 0.06 },
    { type: 'dead_tree', id: 'tree_n1', x: 252, y: 242, h: 106, flip: 1 },
    { type: 'dead_tree', id: 'tree_n2', x: 786, y: 294, h: 92, flip: -1 },
    { type: 'desert_rock', id: 'rock_n1', x: 326, y: 174, rx: 36, ry: 18, h: 28 },
    { type: 'desert_rock', id: 'rock_n2', x: 716, y: 164, rx: 42, ry: 20, h: 32 },
    { type: 'desert_rock', id: 'rock_s1', x: 458, y: 762, rx: 36, ry: 18, h: 26 },
    { type: 'desert_rock', id: 'rock_s2', x: 794, y: 816, rx: 44, ry: 20, h: 30 },
    { type: 'dead_tree', id: 'tree_s1', x: 288, y: 842, h: 98, flip: -1 },
    { type: 'stele', id: 'stele_s1', x: 668, y: 884, h: 76, tilt: 0.12 },
    { type: 'desert_rock', id: 'rock_w1', x: 146, y: 396, rx: 32, ry: 16, h: 24 },
    { type: 'desert_rock', id: 'rock_w2', x: 160, y: 636, rx: 36, ry: 18, h: 26 },
    { type: 'desert_rock', id: 'rock_en1', x: 1125, y: 252, rx: 44, ry: 20, h: 32 },
    { type: 'dead_tree', id: 'tree_en1', x: 1495, y: 238, h: 102, flip: 1 },
    { type: 'desert_rock', id: 'rock_es1', x: 1275, y: 806, rx: 46, ry: 22, h: 30 },
    { type: 'dead_tree', id: 'tree_es1', x: 1890, y: 824, h: 94, flip: -1 },
    ...SEAMLESS_OUTER_PROPS.map((raw) => {
      const pr = { ...raw };
      if (pr.type === 'banner' && !pr.chain) {
        pr.chain = makeBannerChain(pr.x, pr.y - (pr.height || 152) + 10, 6, 12);
      }
      return pr;
    }),
  ].map((pr) => ({
    ...pr,
    ...buildPropSpatialMeta(pr),
  }));

  // 世界空间缓慢掠过沙地的流云暗影（烘托 3/4 俯视角开阔天光）
  const cloudShadows = [
    { x: 380,  y: 260, rx: 240, ry: 115, vx: -18, vy: 5.5, alpha: 0.065 },
    { x: 1180, y: 580, rx: 290, ry: 135, vx: -15, vy: 4.5, alpha: 0.058 },
    { x: 1960, y: 310, rx: 260, ry: 120, vx: -20, vy: 6.0, alpha: 0.060 },
    { x: 740,  y: 830, rx: 250, ry: 110, vx: -16, vy: 4.8, alpha: 0.055 },
  ];

  // 飞沙笔丝（覆盖全视口，随风斜掠）
  const sandStreaks = Array.from({ length: 34 }, (_, i) => ({
    x: (i * 197) % 1680,
    y: 30 + (i * 97) % 980,
    len: 20 + (i % 5) * 14,
    spd: 145 + (i % 4) * 58,
  }));

  const act1Terrain = createAct1TerrainEngine();
  const stageObj = {
    regionId: regionDef.id,
    regionDef,
    bounds,
    exits,
    timeId,
    windGust: 1.0,
    windBlast: 0,
    bossTriggered: false,
    victoryLit: false,
    teaNpc: {
      x: 738,
      y: 584,
      murmur: null,
      murmurCd: 3.5,
      greetedOnce: false,
      cueGestureT: 0,
    },
    storyFlags: {
      talkedTeaNpc: false,
      teaGifted: false,
      readBounty: false,
      usedSidePath: false,
      reachedMainNode: false,
      bossDefeated: false,
      afterlightLit: false,
    },
    reeds,
    props,
    oilPools: [],     // { x, y, r, life, maxLife, burning }
    fireZones: [],    // { x, y, r, life, maxLife, tick }
    pickups: [],      // { x, y, vx, vy, groundY, kind: 'gourd', life }
    relics: [],       // { id, x, y, title, lines, read: false, phase }
    pebbles: [],      // { kind, x, y, z, vx, vy, vz, bounces, life }
    darts: [],        // { x, y, vx, vy, angle, zOffset, ownerZ, life, trail }
    smokeClouds: [],  // { x, y, r, life, maxLife }
    miasmaClouds: [], // Phase E1-R2 雨林剧毒孢囊/菌甲重卫爆裂瘴雾 { x, y, r, life, maxLife, tick }
    soundRipples: [], // { x, y, r, maxR, life, maxLife }
    arrows: [],
    hooks: [],
    swordWaves: [],
    bombs: [],
    hazardStrikes: [], // { x, y, radius, delay, timer, dmg, postureDmg, style, angle }
    plateaus: SEAMLESS_PLATEAUS.map((p) => ({ ...p })),
    stairs: SEAMLESS_STAIRS.map((s) => ({ ...s })),
    chasms: SEAMLESS_CHASMS.map((c) => ({ ...c })),
    iceZones: SEAMLESS_ICE_ZONES.map((z) => ({ ...z })),
    waterZones: SEAMLESS_WATER_ZONES.map((z) => ({ ...z })),
    oilTrenches: SEAMLESS_OIL_TRENCHES.map((t) => ({ ...t })),
    ziplines: SEAMLESS_ZIPLINES.map((z) => ({ ...z })),
    quicksands: SEAMLESS_QUICKSANDS.map((q) => ({ ...q })),
    powderFlooded: false,
    logBridges: [],      // 砍倒古树形成的横跨深渊原木桥：{ id, treeId, chasmId, x1, y1, x2, y2, halfW }
    tempIcePatches: [],  // 霜风剑气水面凝结的临时浮冰：{ x, y, rx, ry, life, maxLife, seed }
    steamClouds: [],     // 水火相激蒸腾的浓白隐身水雾：{ x, y, r, life, maxLife }
    waterRipples: [],
    galeState: { timer: 0, phase: 'calm', strength: 0, forceX: 0, forceY: 0, active: false },
    activeBiome: 'post_main',
    canalDarkness: 0,
    cutLeaves: [],    // { x, y, vx, vy, rot, vrot, life, maxLife, color, size }
    cloudShadows,
    sandStreaks,
    act1Terrain,
  };
  // 启动时执行 SDF 摆件净空与防错叠校验（彻底消灭枯树/石碑插进断崖裂谷或山崖接缝！）
  stageObj.sdfAudit = act1Terrain.enforceStagePropRules(stageObj, buildPropSpatialMeta);
  return stageObj;
}

export function cycleTimeOfDay(stage) {
  const idx = TIME_ORDER.indexOf(stage.timeId);
  stage.timeId = TIME_ORDER[(idx + 1) % TIME_ORDER.length];
  return TIME_PRESETS[stage.timeId];
}

export function getTimePreset(stage) {
  return TIME_PRESETS[stage.timeId] || TIME_PRESETS.dusk;
}

/** 敌兵陨落后在风沙中留下随身微光遗物（碎片化世界观叙事） */
export function spawnStageRelic(stage, x, y, { id, title, lines, factKey = null, toastText = null }) {
  if (!title || !lines || stage.relics.some((r) => r.id === id)) return;
  stage.relics.push({ id, x, y: y + 4, title, lines, factKey, toastText, read: false, phase: Math.random() * 6 });
}

/** 查找主角身旁最近的残锋刀痕或迁徙故人 */
export function getNearestBladeScar(stage, hero) {
  for (const pr of stage.props) {
    if (pr.type !== 'blade_scar') continue;
    if (Math.hypot(hero.x - pr.x, (hero.y - pr.y) * 1.4) < 92) return pr;
  }
  return null;
}

export function getNearestTravelerNpc(stage, hero, facts) {
  for (const pr of stage.props) {
    if (pr.type !== 'traveler_npc') continue;
    if (!isTravelerPresent(pr.id, facts)) continue;
    if (Math.hypot(hero.x - pr.x, (hero.y - pr.y) * 1.4) < 92) return pr;
  }
  return null;
}

/** 查找主角身旁最近的可阅读物件（悬赏木桩、石碑铭文或随身遗物） */
export function getNearestStorySpot(stage, hero) {
  let best = null;
  let bestD = 88;
  for (const rl of stage.relics) {
    const d = Math.hypot(hero.x - rl.x, (hero.y - rl.y) * 1.45);
    if (d < bestD) { bestD = d; best = { kind: 'relic', ref: rl, x: rl.x, y: rl.y, title: rl.title, lines: rl.lines }; }
  }
  for (const pr of stage.props) {
    if (pr.type !== 'bounty_post' && pr.type !== 'lore_tablet') continue;
    const d = Math.hypot(hero.x - pr.x, (hero.y - pr.y) * 1.45);
    if (d < bestD) {
      bestD = d;
      best = {
        kind: pr.type === 'bounty_post' ? 'bounty' : 'lore_tablet',
        ref: pr,
        x: pr.x, y: pr.y,
        title: pr.title, lines: pr.lines,
      };
    }
  }
  return best;
}

/** 检测主角是否踏入当前区域的某个切区出口热区（校验 requiresFact 锁闭条件） */
export function getTriggeredRegionExit(stage, hero, facts = null) {
  if (!stage || !Array.isArray(stage.exits) || !hero) return null;
  for (const ex of stage.exits) {
    if (ex.requiresFact && (!facts || !facts.has(ex.requiresFact))) continue;
    if (hero.x >= ex.x1 && hero.x <= ex.x2 && hero.y >= ex.y1 && hero.y <= ex.y2) {
      return ex;
    }
  }
  return null;
}

export function isPointOnLogBridge(stage, x, y) {
  if (!stage || !stage.logBridges || !stage.logBridges.length) return null;
  for (const lb of stage.logBridges) {
    const vx = lb.x2 - lb.x1;
    const vy = lb.y2 - lb.y1;
    const lenSq = Math.max(1, vx * vx + vy * vy);
    const t = clamp(((x - lb.x1) * vx + (y - lb.y1) * vy) / lenSq, 0, 1);
    const px = lb.x1 + vx * t;
    const py = lb.y1 + vy * t;
    const d = Math.hypot(x - px, (y - py) * 1.15);
    if (d <= (lb.halfW || 28)) return lb;
  }
  return null;
}

export function isPointOnTempIce(stage, x, y) {
  if (!stage || !stage.tempIcePatches || !stage.tempIcePatches.length) return false;
  for (const ip of stage.tempIcePatches) {
    if (ip.life <= 0.12) continue;
    const nx = (x - ip.x) / ip.rx;
    const ny = (y - ip.y) / ip.ry;
    if (nx * nx + ny * ny <= 1.0) return true;
  }
  return false;
}

export function isPointOverWaterOrWaterChasm(stage, x, y) {
  const zones = (stage && stage.waterZones) || SEAMLESS_WATER_ZONES;
  for (const wz of zones) {
    if (x >= wz.x1 - 8 && x <= wz.x2 + 8 && y >= wz.y1 - 8 && y <= wz.y2 + 8) return true;
  }
  for (const ch of (stage && stage.chasms) || []) {
    if (ch.style === 'water' && x >= ch.x1 - 8 && x <= ch.x2 + 8 && y >= ch.y1 - 8 && y <= ch.y2 + 8) {
      return true;
    }
  }
  return false;
}

/** 霜风剑气或寒霜落地在浅水/深水渠面凝结临时水墨浮冰，并冻结涉水敌兵双足！ */
export function spawnTempIceAt(stage, x, y, enemies = [], { rx = 62, ry = 40, onEffect = null } = {}) {
  if (!stage || !stage.tempIcePatches) return false;
  if (!isPointOverWaterOrWaterChasm(stage, x, y)) return false;

  let refreshed = false;
  for (const ip of stage.tempIcePatches) {
    if (Math.hypot(ip.x - x, (ip.y - y) * 1.25) <= 38) {
      ip.life = ip.maxLife;
      ip.rx = Math.max(ip.rx, rx);
      ip.ry = Math.max(ip.ry, ry);
      refreshed = true;
      break;
    }
  }
  if (!refreshed) {
    stage.tempIcePatches.push({
      x, y, rx, ry,
      life: 9.5,
      maxLife: 9.5,
      seed: Math.round(Math.abs(x * 0.37 + y * 0.53)) % 97 + 1,
    });
    if (stage.tempIcePatches.length > 24) stage.tempIcePatches.shift();
    onEffect?.({ type: 'ice_freeze', x, y });
  }

  for (const en of enemies || []) {
    if (!en || en.animState === 'dead') continue;
    if (Math.hypot(en.x - x, (en.y - y) * 1.3) <= rx + 18) {
      if (en.inWater || isActorInWater(stage, en.x, en.y, en.elevation || 0)) {
        en.frozenTimer = Math.max(en.frozenTimer || 0, 3.4);
        en.vx = 0;
        en.vy = 0;
      }
    }
  }
  return true;
}

/** 坠星劈砸击浮冰：瞬间轰碎浮冰绽放寒晶破片，重创周围敌兵架势！ */
export function shatterTempIceNear(stage, x, y, r = 92, enemies = [], { onEffect = null, onHazardHit = null } = {}) {
  if (!stage || !stage.tempIcePatches || !stage.tempIcePatches.length) return false;
  let shatteredCount = 0;
  for (let i = stage.tempIcePatches.length - 1; i >= 0; i--) {
    const ip = stage.tempIcePatches[i];
    if (Math.hypot(ip.x - x, (ip.y - y) * 1.25) <= r + ip.rx * 0.55) {
      spawnShatterBits(stage, ip.x, ip.y - 6, '#cbeefa', 12);
      stage.tempIcePatches.splice(i, 1);
      shatteredCount += 1;
    }
  }
  if (shatteredCount > 0) {
    onEffect?.({ type: 'ice_shatter', x, y });
    for (const en of enemies || []) {
      if (!en || en.animState === 'dead') continue;
      if (Math.hypot(en.x - x, (en.y - y) * 1.35) <= r + 42) {
        onHazardHit?.(en, {
          dmg: 24,
          postureDmg: 48,
          knockX: (en.x >= x ? 1 : -1) * 165,
          ignite: false,
          label: '碎冰破势!',
        });
      }
    }
  }
  return shatteredCount > 0;
}

/** 砍倒场景古枯树：自动吸附邻近断崖方向搭成永久可通行独木桥（同时支持存档恢复） */
export function fellTreeProp(stage, pr, rawDirX = 1, rawDirY = 0, { instant = false } = {}) {
  if (!stage || !pr || pr.type !== 'dead_tree') return false;
  pr.hp = 0;
  pr.fallT = instant ? 1 : 0.04;
  let dx = rawDirX;
  let dy = rawDirY;
  const dLen = Math.hypot(dx, dy) || 1;
  dx /= dLen;
  dy /= dLen;

  let bridgedChasm = null;
  const trunkSpan = Math.max(132, (pr.h || 110) * 1.08);
  for (const ch of stage.chasms || []) {
    const cx = clamp(pr.x, ch.x1, ch.x2);
    const cy = clamp(pr.y, ch.y1, ch.y2);
    const distToChasm = Math.hypot(pr.x - cx, pr.y - cy);
    if (distToChasm > 68) continue;
    const cw = ch.x2 - ch.x1;
    const chH = ch.y2 - ch.y1;
    if (chH >= cw) {
      // 南北走向裂谷：横跨东西两岸搭桥
      const toChasmSign = ((ch.x1 + ch.x2) * 0.5 >= pr.x) ? 1 : -1;
      if (instant || dx * toChasmSign >= -0.35 || pr.bridgeHint) {
        dx = toChasmSign;
        dy = 0;
        bridgedChasm = ch;
        break;
      }
    } else {
      // 东西走向深渠：纵跨南北两岸搭桥
      const toChasmSign = ((ch.y1 + ch.y2) * 0.5 >= pr.y) ? 1 : -1;
      if (instant || dy * toChasmSign >= -0.35 || pr.bridgeHint) {
        dx = 0;
        dy = toChasmSign;
        bridgedChasm = ch;
        break;
      }
    }
  }

  pr.fallDirX = dx;
  pr.fallDirY = dy;
  if (bridgedChasm) {
    pr.bridgedChasmId = bridgedChasm.id;
    if (!stage.logBridges) stage.logBridges = [];
    if (!stage.logBridges.some((lb) => lb.treeId === pr.id)) {
      const cw = bridgedChasm.x2 - bridgedChasm.x1;
      const chH = bridgedChasm.y2 - bridgedChasm.y1;
      const bx1 = chH >= cw ? (bridgedChasm.x1 - 24) : pr.x;
      const bx2 = chH >= cw ? (bridgedChasm.x2 + 24) : pr.x;
      const by1 = chH >= cw ? pr.y : (bridgedChasm.y1 - 22);
      const by2 = chH >= cw ? pr.y : (bridgedChasm.y2 + 22);
      stage.logBridges.push({
        id: `log_${pr.id}`,
        treeId: pr.id,
        chasmId: bridgedChasm.id,
        x1: bx1, y1: by1,
        x2: bx2, y2: by2,
        halfW: 30,
      });
    }
  } else {
    // 陆地倒木：同样记录原木段供视觉绘制
    pr.trunkSpan = trunkSpan;
  }
  return Boolean(bridgedChasm);
}

export function isActorInWater(stage, x, y, elevation = 0) {
  if (elevation > 0) return false;
  if (isPointOnTempIce(stage, x, y) || isPointOnLogBridge(stage, x, y)) return false;
  const zones = (stage && stage.waterZones) || SEAMLESS_WATER_ZONES;
  for (const wz of zones) {
    if (x < wz.x1 || x > wz.x2 || y < wz.y1 || y > wz.y2) continue;
    // 与有机圆角水池视觉严格对齐（剔除 4 个干地外角，杜绝踩在干土上溅水减速！）
    const cr = Math.min(48, (wz.x2 - wz.x1) * 0.16, (wz.y2 - wz.y1) * 0.28);
    const ix = clamp(x, wz.x1 + cr, wz.x2 - cr);
    const iy = clamp(y, wz.y1 + cr, wz.y2 - cr);
    if (Math.hypot(x - ix, y - iy) <= cr) return true;
  }
  return false;
}

export function isActorOnIce(stage, x, y) {
  if (isPointOnTempIce(stage, x, y)) return true;
  const zones = (stage && stage.iceZones) || SEAMLESS_ICE_ZONES;
  for (const iz of zones) {
    // 与椭圆冰面视觉完全一致（消除矩形四角裸地却打滑的错位）
    const cx = (iz.x1 + iz.x2) * 0.5;
    const cy = (iz.y1 + iz.y2) * 0.5;
    const rx = Math.max(1, (iz.x2 - iz.x1) * 0.5);
    const ry = Math.max(1, (iz.y2 - iz.y1) * 0.5);
    const nx = (x - cx) / rx;
    const ny = (y - cy) / ry;
    if (nx * nx + ny * ny <= 1.0) return true;
  }
  return false;
}

/** 采样角色当前脚下地形物理参数（冰面低摩擦打滑 / 浅水移动阻力 / 普通沙地） */
export function isActorInQuicksand(stage, x, y, elevation = 0) {
  if (elevation > 0 || !stage || !stage.quicksands) return false;
  for (const qs of stage.quicksands) {
    const nx = (x - qs.x) / qs.rx;
    const ny = (y - qs.y) / qs.ry;
    if (nx * nx + ny * ny <= 1.0) return true;
  }
  return false;
}

export function getTerrainPhysicsAt(stage, x, y, elevation = 0) {
  const onIce = isActorOnIce(stage, x, y);
  const inWater = isActorInWater(stage, x, y, elevation);
  const onQuicksand = !onIce && !inWater && isActorInQuicksand(stage, x, y, elevation);
  const inDarkZone = Boolean(stage && (stage.canalDarkness || 0) > 0.35);
  const gs = stage && stage.galeState;
  const galeActive = Boolean(gs && gs.active && gs.phase === 'surge');
  const galeSheltered = galeActive && Boolean(
    stage.props && stage.props.some((pr) =>
      (pr.type === 'stele' || pr.type === 'pillar') && (pr.hp == null || pr.hp > 0)
      && x < pr.x && (pr.x - x) < 84 && Math.abs(y - pr.y) < 42,
    ),
  );
  const galeStrength = galeActive && !galeSheltered ? (gs.strength || 1.0) : 0;
  const galeDirX = -1; // 霜骨绝壁朔风自东向西劲吹
  if (onIce) {
    return { onIce: true, inWater: false, onQuicksand: false, inDarkZone, galeActive, galeSheltered, galeStrength, galeDirX, accel: 3.6, decel: 2.3, speedMult: 1.06 };
  }
  if (onQuicksand) {
    return { onIce: false, inWater: false, onQuicksand: true, inDarkZone, galeActive, galeSheltered, galeStrength, galeDirX, accel: 8.5, decel: 18, speedMult: 0.74 };
  }
  if (inWater) {
    return { onIce: false, inWater: true, onQuicksand: false, inDarkZone, galeActive, galeSheltered, galeStrength, galeDirX, accel: 11, decel: 15, speedMult: 0.78 };
  }
  return { onIce: false, inWater: false, onQuicksand: false, inDarkZone, galeActive, galeSheltered, galeStrength, galeDirX, accel: 14, decel: 14, speedMult: 1.0 };
}

export function findPlateauAt(stage, x, y, pad = 0) {
  for (const pl of stage.plateaus || []) {
    if (x >= pl.x1 - pad && x <= pl.x2 + pad && y >= pl.y1 - pad && y <= pl.y2 + pad) return pl;
  }
  return null;
}

function isInStairZone(stage, x, y) {
  for (const st of stage.stairs || []) {
    if (x >= st.x1 && x <= st.x2 && y >= st.y1 && y <= st.y2) return true;
  }
  return false;
}

/** 单一数据源：计算有机弯曲峡谷/护城深壑在主轴坐标上的精确左右（或上下）崖缘位置，保证画面与碰撞 1:1 严丝合缝！ */
export function sampleChasmCrossSection(ch, mainCoord) {
  const cw = ch.x2 - ch.x1;
  const chH = ch.y2 - ch.y1;
  const isVert = chH >= cw;
  const seed = ch.x1 * 0.17 + ch.y1 * 0.23;
  const lo = isVert ? ch.y1 : ch.x1;
  const hi = isVert ? ch.y2 : ch.x2;
  const span = Math.max(1, hi - lo);
  const u = clamp((mainCoord - lo) / span, 0, 1);

  const smoothEnd = (t) => {
    const k = clamp(t / 0.24, 0, 1);
    return k * k * (3 - 2 * k);
  };
  let widthScale = 1.0;
  if (ch.taperTop) widthScale *= lerp(0.03, 1.0, smoothEnd(u));
  if (ch.taperBottom) widthScale *= lerp(0.03, 1.0, smoothEnd(1 - u));

  const centerBase = isVert ? ((ch.x1 + ch.x2) * 0.5) : ((ch.y1 + ch.y2) * 0.5);
  const halfBase = (isVert ? cw : chH) * 0.5;
  const bend = (Math.sin(mainCoord * 0.011 + seed) * 15.5 + Math.cos(mainCoord * 0.024 + seed * 1.6) * 6.5) * widthScale;
  const jitterA = Math.sin(mainCoord * 0.052 + seed * 2.1) * 5.8 * widthScale;
  const jitterB = Math.cos(mainCoord * 0.059 + seed * 3.3) * 5.8 * widthScale;
  const c = centerBase + bend;
  const minHw = (ch.taperTop || ch.taperBottom) ? 1.5 : 8;
  const hw = Math.max(minHw, halfBase * widthScale);
  return {
    isVert,
    u,
    widthScale,
    center: c,
    edgeA: c - hw + jitterA,
    edgeB: c + hw + jitterB,
  };
}

/** 精确判断点 (x, y) 是否落入未架桥峡谷内部（与渲染崖缘 100% 重合） */
function testPointInChasm(ch, x, y, pad = 0) {
  const cw = ch.x2 - ch.x1;
  const chH = ch.y2 - ch.y1;
  const isVert = chH >= cw;
  if (isVert) {
    if (y < ch.y1 + pad || y > ch.y2 - pad) return null;
    const s = sampleChasmCrossSection(ch, y);
    if (x > s.edgeA + pad && x < s.edgeB - pad) return s;
    return null;
  }
  if (x < ch.x1 + pad || x > ch.x2 - pad) return null;
  const s = sampleChasmCrossSection(ch, x);
  if (y > s.edgeA + pad && y < s.edgeB - pad) return s;
  return null;
}

/** 将角色平滑稳驻在峡谷外缘实土上（崖边护栏，彻底防止步行贴边莫名扣血！） */
function pushActorToChasmRim(ch, act, margin = 5) {
  const cw = ch.x2 - ch.x1;
  const chH = ch.y2 - ch.y1;
  const isVert = chH >= cw;
  if (isVert) {
    const s = sampleChasmCrossSection(ch, act.y);
    const penL = act.x - (s.edgeA - margin);
    const penR = (s.edgeB + margin) - act.x;
    const penT = act.y - (ch.y1 - margin);
    const penB = (ch.y2 + margin) - act.y;
    const minP = Math.min(penL, penR, penT, penB);
    if (minP === penL) { act.x = s.edgeA - margin; if (act.vx > 0) act.vx = 0; }
    else if (minP === penR) { act.x = s.edgeB + margin; if (act.vx < 0) act.vx = 0; }
    else if (minP === penT) { act.y = ch.y1 - margin; if (act.vy > 0) act.vy = 0; }
    else { act.y = ch.y2 + margin; if (act.vy < 0) act.vy = 0; }
  } else {
    const s = sampleChasmCrossSection(ch, act.x);
    const penT = act.y - (s.edgeA - margin);
    const penB = (s.edgeB + margin) - act.y;
    const penL = act.x - (ch.x1 - margin);
    const penR = (ch.x2 + margin) - act.x;
    const minP = Math.min(penT, penB, penL, penR);
    if (minP === penT) { act.y = s.edgeA - margin; if (act.vy > 0) act.vy = 0; }
    else if (minP === penB) { act.y = s.edgeB + margin; if (act.vy < 0) act.vy = 0; }
    else if (minP === penL) { act.x = ch.x1 - margin; if (act.vx > 0) act.vx = 0; }
    else { act.x = ch.x2 + margin; if (act.vx < 0) act.vx = 0; }
  }
}

/** 计算角色在石阶上的连续坡面高度（0..32px），消除登台/下阶瞬间 32px 跳变 */
export function sampleStairRampZ(stage, x, y) {
  const stairs = (stage && stage.stairs) || [];
  for (const s of stairs) {
    if (x < s.x1 - 8 || x > s.x2 + 8 || y < s.y1 - 8 || y > s.y2 + 8) continue;
    let u = 0;
    if (s.dir === 'east') u = clamp((x - s.x1) / Math.max(1, s.x2 - s.x1), 0, 1);
    else if (s.dir === 'west') u = clamp((s.x2 - x) / Math.max(1, s.x2 - s.x1), 0, 1);
    else if (s.dir === 'north') u = clamp((s.y2 - y) / Math.max(1, s.y2 - s.y1), 0, 1);
    else if (s.dir === 'south') u = clamp((y - s.y1) / Math.max(1, s.y2 - s.y1), 0, 1);
    return u * 32;
  }
  return null;
}

/** 解算立体高台、阶梯与断崖深渊（支持平滑石阶连续爬坡、崖边稳驻防误摔、轻功飞越、倒木独木桥与击退敌兵坠崖绝杀！） */
export function resolveElevationAndChasms(stage, hero, enemies, facts, { onEffect = null, onHazardHit = null } = {}) {
  const actors = [hero, ...enemies];
  const padX = 12, padY = 8;

  for (const act of actors) {
    if (!act || act.animState === 'dead') continue;
    const isHero = act === hero;
    const stairRampZ = sampleStairRampZ(stage, act.x, act.y);
    const onStairs = stairRampZ !== null || isInStairZone(stage, act.x, act.y);
    const isDashing = act.animState === 'dash' || Boolean(act.combat && act.combat.activeMove && act.combat.activeMove.isIaido);
    const curElev = Math.round(getActorTerrainZ(act, LEGACY_ELEV_UNIT_PX));

    // 1. 高台碰撞与升降解算 + 连续平滑石阶坡度 + 第 1 幕下沉干涸河床高度场同步（统一通过 terrainZ/airZ 契约）
    const insidePlat = findPlateauAt(stage, act.x, act.y, 0);
    const riverbedDip = (curElev === 0 && stage.act1Terrain)
      ? stage.act1Terrain.getVisualElevation(act.x, act.y)
      : 0;

    if (stairRampZ !== null && !act.airborne) {
      // 步入石阶区域：按阶梯朝向平滑升降（0 -> 32px），不再瞬间跳变！
      const targetZ = insidePlat ? Math.max(stairRampZ, 26) : stairRampZ;
      const targetTerrainZ = targetZ / LEGACY_ELEV_UNIT_PX;
      if (isHero) {
        act.airZ = 0;
        setActorTerrainZ(act, lerp(getActorTerrainZ(act), targetTerrainZ, 0.55), LEGACY_ELEV_UNIT_PX);
        act.vz = 0;
        act.elevVisual = act.z;
      } else {
        setActorTerrainZ(act, targetTerrainZ, LEGACY_ELEV_UNIT_PX);
        act.elevVisual = lerp(act.elevVisual || 0, targetZ, 0.45);
      }
    } else if (curElev === 0) {
      if (insidePlat) {
        const jumpedHighEnough = isHero && (act.z || 0) >= 20;
        if (onStairs || isDashing || jumpedHighEnough) {
          if (isHero) {
            const prevTotal = act.z || 0;
            setActorTerrainZ(act, 1, LEGACY_ELEV_UNIT_PX);
            setActorAirZ(act, Math.max(0, prevTotal - LEGACY_ELEV_UNIT_PX), LEGACY_ELEV_UNIT_PX);
          } else {
            setActorTerrainZ(act, 1, LEGACY_ELEV_UNIT_PX);
          }
        } else {
          // 低处步行撞上绝壁台墙：沿最短穿透轴顺滑推出
          const penL = act.x - insidePlat.x1 + padX;
          const penR = insidePlat.x2 - act.x + padX;
          const penT = act.y - insidePlat.y1 + padY;
          const penB = insidePlat.y2 - act.y + padY;
          const minP = Math.min(penL, penR, penT, penB);
          if (minP === penL) act.x = insidePlat.x1 - padX;
          else if (minP === penR) act.x = insidePlat.x2 + padX;
          else if (minP === penT) act.y = insidePlat.y1 - padY;
          else act.y = insidePlat.y2 + padY;
        }
      } else if (riverbedDip < -0.2 || (act.groundZ || 0) < -0.2) {
        // 角色步入下沉干涸河床：顺斜坡自然下沉至 -15px，走出河床平滑回升至 0！
        const targetTerrainZ = riverbedDip / LEGACY_ELEV_UNIT_PX;
        if (isHero) {
          if (!act.airborne) {
            act.airZ = 0;
            setActorTerrainZ(act, lerp(getActorTerrainZ(act), targetTerrainZ, 0.35), LEGACY_ELEV_UNIT_PX);
            act.elevVisual = act.z;
          } else {
            setActorTerrainZ(act, targetTerrainZ, LEGACY_ELEV_UNIT_PX);
          }
        } else {
          setActorTerrainZ(act, targetTerrainZ, LEGACY_ELEV_UNIT_PX);
          act.elevVisual = lerp(act.elevVisual || 0, riverbedDip, 0.25);
        }
      }
    } else if (!insidePlat) {
      // 从高台边缘迈出：保留当前真实空中高度进入抛物线腾空
      const prevTotal = act.z || LEGACY_ELEV_UNIT_PX;
      if (isHero) {
        if (!onStairs) {
          setActorTerrainZ(act, 0, LEGACY_ELEV_UNIT_PX);
          setActorAirZ(act, Math.max(LEGACY_ELEV_UNIT_PX, prevTotal), LEGACY_ELEV_UNIT_PX);
          act.vz = Math.max(act.vz || 0, 92);
          act.airborne = true;
          act.jumpPeakZ = Math.max(act.jumpPeakZ || act.z, act.z);
        } else {
          act.airZ = 0;
          setActorTerrainZ(act, lerp(getActorTerrainZ(act), 0, 0.45), LEGACY_ELEV_UNIT_PX);
          act.vz = 0;
          act.airborne = false;
        }
      } else {
        setActorTerrainZ(act, 0, LEGACY_ELEV_UNIT_PX);
        if (!onStairs) {
          onEffect?.({ type: 'ledge_drop', x: act.x, y: act.y });
        }
      }
    }
    syncActorHeightMirrors(act, LEGACY_ELEV_UNIT_PX);

    // 2. 断崖裂隙与护城深壑解算（统一有机 SDF 边界 + 崖边稳驻防误摔，彻底杜绝贴边莫名扣血！）
    let inOpenChasm = null;
    for (const ch of stage.chasms || []) {
      const bridged = Boolean(ch.bridgeFact && facts && facts.has(ch.bridgeFact));
      if (bridged) continue;
      if (testPointInChasm(ch, act.x, act.y, 4)) {
        inOpenChasm = ch;
        break;
      }
    }

    const onLogBridge = Boolean(inOpenChasm && isPointOnLogBridge(stage, act.x, act.y));
    const onIceBridge = Boolean(inOpenChasm && inOpenChasm.style === 'water' && isPointOnTempIce(stage, act.x, act.y));
    const jumpingOverChasm = Boolean(isHero && ((act.z || 0) - (act.groundZ || 0) > 10));

    if (inOpenChasm && !onLogBridge && !onIceBridge) {
      if (isDashing || jumpingOverChasm) {
        // 轻功瞬移或居合穿身凌空飞渡窄裂谷（记录正在跨越，落点贴近对岸自动拉上实土）
        if (isHero) act._wasCrossingChasm = inOpenChasm.id;
      } else if (isHero) {
        const wasCrossing = act._wasCrossingChasm === inOpenChasm.id;
        act._wasCrossingChasm = null;
        if (wasCrossing && inOpenChasm.bridgeFact) {
          // 强行瞬移冲入需开机关架桥的宽护城深壑：无伤柔和退回起跳岸边，给出清晰提示
          act.x = act.lastSafeX ?? 318;
          act.y = act.lastSafeY ?? 506;
          act.vx = 0;
          act.vy = 0;
          onEffect?.({ type: 'chasm_ledge_hint', x: act.x, y: act.y, bridgeLabel: inOpenChasm.bridgeLabel || '机关通路', locked: true });
        } else {
          // 正常步行/挥刀靠边，或轻功落点贴近对岸：顺着真实有机崖缘稳驻实土（零扣血、零莫名瞬移！）
          pushActorToChasmRim(inOpenChasm, act, 5);
          const nowT = performance.now() * 0.001;
          if (!wasCrossing && (!act._chasmHintT || nowT - act._chasmHintT > 5.5)) {
            act._chasmHintT = nowT;
            onEffect?.({
              type: 'chasm_ledge_hint',
              x: act.x, y: act.y,
              bridgeLabel: inOpenChasm.bridgeLabel || null,
              locked: Boolean(inOpenChasm.bridgeFact),
            });
          }
        }
      } else if (!act.isBoss && act.alertState === 'combat' && Math.hypot(act.vx || 0, act.vy || 0) > 65) {
        // 非 Boss 敌兵被击退入断崖：触发爽快的「坠崖绝杀」！
        onHazardHit?.(act, {
          dmg: act.hp + 999,
          postureDmg: act.maxPosture,
          knockX: 0,
          ignite: false,
          label: '坠崖绝杀!',
        });
        onEffect?.({ type: 'chasm_enemy_kill', x: act.x, y: act.y });
      } else {
        // 普通巡逻敌兵/Boss 自动沿有机崖缘稳驻避让
        pushActorToChasmRim(inOpenChasm, act, 6);
      }
    } else if (isHero && !isDashing) {
      act._wasCrossingChasm = null;
      // 安全实地上持续记录安全回退点（距断崖外沿留足安全余量）
      const nearChasm = (stage.chasms || []).some((ch) => {
        if (ch.bridgeFact && facts && facts.has(ch.bridgeFact)) return false;
        return act.x >= ch.x1 - 18 && act.x <= ch.x2 + 18 && act.y >= ch.y1 - 18 && act.y <= ch.y2 + 18;
      });
      if (!nearChasm) {
        act.lastSafeX = act.x;
        act.lastSafeY = act.y;
        act.lastSafeElev = act.elevation || 0;
      }
    }
  }
}

export function spawnWaterRipple(stage, x, y, { subtle = false, maxR = 34 } = {}) {
  if (!stage || !stage.waterRipples) return;
  stage.waterRipples.push({ x, y, r: 5, maxR, life: subtle ? 0.85 : 0.65, maxLife: subtle ? 0.85 : 0.65, subtle });
  if (stage.waterRipples.length > 28) stage.waterRipples.shift();
}

export function spawnEnemyHook(stage, { owner, x, y, targetX, targetY, speed = 640 }) {
  if (!stage || !stage.hooks) return;
  const dx = targetX - x;
  const dy = targetY - y;
  const d = Math.hypot(dx, dy) || 1;
  stage.hooks.push({
    owner,
    x, y,
    startX: x, startY: y,
    vx: (dx / d) * speed,
    vy: (dy / d) * speed,
    maxDist: 380,
    state: 'out',
    life: 1.35,
  });
  if (stage.hooks.length > 8) stage.hooks.shift();
}

export function getNearestCanalBrazier(stage, hero) {
  for (const pr of stage.props) {
    if (pr.type !== 'canal_brazier') continue;
    if (Math.hypot(hero.x - pr.x, (hero.y - pr.y) * 1.4) < 88) return pr;
  }
  return null;
}

export function getNearestSluiceWheel(stage, hero) {
  for (const pr of stage.props) {
    if (pr.type !== 'sluice_wheel') continue;
    if (Math.hypot(hero.x - pr.x, (hero.y - pr.y) * 1.4) < 96) return pr;
  }
  return null;
}

export function getNearestZiplinePost(stage, hero) {
  for (const pr of stage.props) {
    if (pr.type !== 'zipline_post') continue;
    if (Math.hypot(hero.x - pr.x, (hero.y - pr.y) * 1.4) < 96) return pr;
  }
  return null;
}

export function getNearestDrawbridgeLever(stage, hero) {
  for (const pr of stage.props) {
    if (pr.type !== 'drawbridge_lever') continue;
    if (Math.hypot(hero.x - pr.x, (hero.y - pr.y) * 1.4) < 96) return pr;
  }
  return null;
}

/** 查找身旁可登高远眺的烽燧高塔 */
export function getNearestBeacon(stage, hero) {
  for (const pr of stage.props) {
    if (pr.type !== 'beacon') continue;
    if (Math.hypot(hero.x - pr.x, (hero.y - pr.y) * 1.25) < 108) return pr;
  }
  return null;
}

/** 查找身旁需潜影参悟的古刀冢 */
export function getNearestStealthShrine(stage, hero) {
  if (!hero || !hero.inStealthCover) return null;
  for (const pr of stage.props) {
    if (pr.type !== 'sword_shrine' || pr.solved || pr.trialType !== 'stealth') continue;
    if (Math.hypot(hero.x - pr.x, (hero.y - pr.y) * 1.35) < 98) return pr;
  }
  return null;
}

/** 查找主角身旁可直接挂索滑降的飞索端点 */
export function getNearestZiplineEndpoint(stage, hero, facts = null) {
  if (!stage || !stage.ziplines || !hero) return null;
  let best = null;
  let bestD = 88;
  for (const zip of stage.ziplines) {
    if (zip.requiresFact && (!facts || !facts.has(zip.requiresFact))) continue;
    const d1 = Math.hypot(hero.x - zip.x1, (hero.y - zip.y1) * 1.25);
    if (d1 < bestD) { bestD = d1; best = { zip, u: 0, dir: 1, x: zip.x1, y: zip.y1 }; }
    const d2 = Math.hypot(hero.x - zip.x2, (hero.y - zip.y2) * 1.25);
    if (d2 < bestD) { bestD = d2; best = { zip, u: 1, dir: -1, x: zip.x2, y: zip.y2 }; }
  }
  return best;
}

export function spawnHazardStrike(stage, {
  x, y, radius = 74, slashLen = null, delay = 0.85, dmg = 18, postureDmg = 26, style = 'cleft', angle = 0,
}) {
  if (!stage || !stage.hazardStrikes) return;
  stage.hazardStrikes.push({
    x, y, radius, slashLen, delay, timer: delay, dmg, postureDmg, style, angle,
  });
  if (stage.hazardStrikes.length > 14) stage.hazardStrikes.shift();
}

export function drawStageHazardStrikes(ctx, stage, silhouetteOnly, viewRect = null) {
  if (!stage || !stage.hazardStrikes || !stage.hazardStrikes.length) return;
  for (const hz of stage.hazardStrikes) {
    if (viewRect && (hz.x < viewRect.x1 - 140 || hz.x > viewRect.x2 + 140 || hz.y < viewRect.y1 - 140 || hz.y > viewRect.y2 + 140)) continue;
    drawDelayedHazardStrike(ctx, hz, silhouetteOnly);
  }
}

export function spawnFireBomb(stage, { owner = null, x, y, targetX, targetY }) {
  if (!stage || !stage.bombs) return;
  const flightT = 0.56;
  stage.bombs.push({
    owner,
    team: 'enemy',
    batted: false,
    x, y, z: 58,
    vx: (targetX - x) / flightT,
    vy: (targetY - y) / flightT,
    vz: 210,
    fuse: 1.55,
    maxFuse: 1.55,
  });
  if (stage.bombs.length > 10) stage.bombs.shift();
}

export function spawnSwordWave(stage, {
  owner = null, team = 'enemy', x, y, groundY = null, angle = 0,
  speed = 620, dmg = 16, postureDmg = 22, heavy = false, frost = false, life = 1.05,
  windStyle = null, reflected = false,
}) {
  if (!stage || !stage.swordWaves) return;
  stage.swordWaves.push({
    owner, team,
    x, y,
    groundY: groundY ?? (y + 52),
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed * 0.78,
    angle,
    dmg, postureDmg,
    heavy: Boolean(heavy),
    frost: Boolean(frost),
    windStyle: windStyle || null,
    reflected: Boolean(reflected),
    iceSampleDist: 44,
    life,
    maxLife: life,
  });
  if (stage.swordWaves.length > 14) stage.swordWaves.shift();
}

/** 判断点是否处于墨烟丸浓烟或水火蒸腾白雾中 */
export function isPointInSmokeCloud(stage, x, y) {
  if (!stage) return false;
  if (stage.smokeClouds) {
    for (const sc of stage.smokeClouds) {
      if (sc.life > 0.2 && Math.hypot(x - sc.x, (y - sc.y) * 1.35) <= sc.r) return true;
    }
  }
  if (stage.steamClouds) {
    for (const sc of stage.steamClouds) {
      if (sc.life > 0.2 && Math.hypot(x - sc.x, (y - sc.y) * 1.35) <= sc.r) return true;
    }
  }
  return false;
}

/** 判断两点连线是否穿过墨烟/浓雾（真实阻断敌兵视线！） */
export function isLineBlockedBySmoke(stage, ax, ay, bx, by) {
  if (!stage) return false;
  const checkList = (arr) => {
    if (!arr || !arr.length) return false;
    const vx = bx - ax;
    const vy = by - ay;
    const lenSq = vx * vx + vy * vy;
    for (let i = 0; i < arr.length; i++) {
      const sc = arr[i];
      if (sc.life <= 0.2) continue;
      const t = lenSq > 1e-4 ? clamp(((sc.x - ax) * vx + (sc.y - ay) * vy) / lenSq, 0, 1) : 0;
      const qx = ax + vx * t;
      const qy = ay + vy * t;
      if (Math.hypot(sc.x - qx, (sc.y - qy) * 1.32) <= sc.r * 0.92) return true;
    }
    return false;
  };
  return checkList(stage.smokeClouds) || checkList(stage.steamClouds);
}

/** 判断角色是否藏身于未斩断的高密芦苇丛或墨烟/冰火蒸腾浓雾中 */
export function isActorInReedCover(stage, x, y) {
  if (isPointInSmokeCloud(stage, x, y)) return true;
  for (const rd of stage.reeds) {
    if (rd.cut) continue;
    const rx = rd.tall ? 48 : 26;
    const ry = rd.tall ? 30 : 16;
    if (Math.abs(x - rd.x) <= rx && Math.abs(y - rd.y) <= ry) return true;
  }
  return false;
}

function segmentIntersectsRect(x1, y1, x2, y2, rx1, ry1, rx2, ry2) {
  let t0 = 0;
  let t1 = 1;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const checks = [
    [-dx, x1 - rx1],
    [dx,  rx2 - x1],
    [-dy, y1 - ry1],
    [dy,  ry2 - y1],
  ];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-6) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

function segmentIntersectsEllipse(x1, y1, x2, y2, cx, cy, rx, ry) {
  const ax = (x1 - cx) / rx, ay = (y1 - cy) / ry;
  const bx = (x2 - cx) / rx, by = (y2 - cy) / ry;
  const dx = bx - ax, dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return (ax * ax + ay * ay) <= 1;
  const t = clamp(-(ax * dx + ay * dy) / lenSq, 0, 1);
  const px = ax + dx * t;
  const py = ay + dy * t;
  return (px * px + py * py) <= 1;
}

/** 统一 3/4 2D 视线遮挡检测：同时判定低矮残垣（heightClass='low'）与高大实体建筑/残柱/茶棚/石碑（heightClass='solid'） */
export function isSightBlockedByWalls(stage, x1, y1, x2, y2, { includeLow = true } = {}) {
  for (const pr of stage.props) {
    if (pr.type === 'cover_wall') {
      if (!includeLow) continue;
      const wy = pr.y;
      if ((y1 < wy - 2 && y2 > wy + 2) || (y2 < wy - 2 && y1 > wy + 2)) {
        const t = (wy - y1) / (y2 - y1);
        const ix = x1 + (x2 - x1) * t;
        if (ix >= pr.x1 - 14 && ix <= pr.x2 + 14) return true;
      }
      continue;
    }
    if (pr.heightClass !== 'solid') continue;
    if (pr.type === 'pillar' && pr.hp <= 0) continue;
    if (pr.type === 'bounty_post' || pr.type === 'banner' || pr.type === 'dead_tree' || pr.type === 'lantern') continue;

    if (pr.type === 'tea_shed') {
      if (segmentIntersectsRect(x1, y1, x2, y2, pr.x - 50, pr.y - 26, pr.x + 50, pr.y + 4)) return true;
      continue;
    }
    const fps = getActivePropFootprints(pr);
    for (const fp of fps) {
      if (fp.kind === 'ellipse') {
        if (segmentIntersectsEllipse(x1, y1, x2, y2, fp.cx, fp.cy, fp.rx + 4, fp.ry + 3)) return true;
      } else if (fp.kind === 'rect') {
        if (segmentIntersectsRect(x1, y1, x2, y2, fp.x1 - 3, fp.y1 - 3, fp.x2 + 3, fp.y2 + 3)) return true;
      }
    }
  }
  // 低地视线无法穿透 32px 高台岩体（仅两端都在高台外且连线横穿高台时遮挡）
  for (const pl of stage.plateaus || []) {
    const p1In = x1 >= pl.x1 - 4 && x1 <= pl.x2 + 4 && y1 >= pl.y1 - 4 && y1 <= pl.y2 + 4;
    const p2In = x2 >= pl.x1 - 4 && x2 <= pl.x2 + 4 && y2 >= pl.y1 - 4 && y2 <= pl.y2 + 4;
    if (!p1In && !p2In && segmentIntersectsRect(x1, y1, x2, y2, pl.x1 + 6, pl.y1 + 6, pl.x2 - 6, pl.y2 - 6)) {
      return true;
    }
  }
  return false;
}
export const isSightBlockedByStage = isSightBlockedByWalls;

/** 检测主角是否站在废茶棚可交谈/歇脚范围内 */
export function isNearTeaShed(stage, hero) {
  const shed = stage.props.find((p) => p.type === 'tea_shed');
  if (!shed) return false;
  return Math.hypot(hero.x - shed.x, (hero.y - shed.y) * 1.35) < 98;
}

/** 检测主角是否站在茶棚外沿冷灯笼可点灯热区内（仅裴骁战败且尚未点灯时有效，与老马热区零重叠） */
export function isNearAfterlightLamp(stage, hero) {
  if (!stage.storyFlags || !stage.storyFlags.bossDefeated || stage.storyFlags.afterlightLit) return false;
  const lamp = stage.props.find((p) => p.type === 'afterlight_lamp');
  if (!lamp) return false;
  return Math.hypot(hero.x - lamp.x, (hero.y - lamp.y) * 1.35) < AFTERLIGHT_LAMP_POS.radius;
}

/** 校验某世界坐标是否位于界内且不与任意有效地面碰撞脚印重叠 */
export function isWalkableStagePoint(stage, x, y, { padX = 13, padY = 8 } = {}) {
  const b = (stage && stage.bounds) || WORLD_BOUNDS;
  if (x < b.x1 + 20 || x > b.x2 - 20) return false;
  if (y < b.y1 + 15 || y > b.y2 - 15) return false;
  if (clampToWalkableSectors(x, y, 16).clamped) return false;
  for (const pr of stage.props) {
    const fps = getActivePropFootprints(pr);
    for (const fp of fps) {
      if (testFootprintOverlap(fp, x, y, padX, padY)) return false;
    }
  }
  return true;
}

/** 一次性生成赴茶棚落座的有限路点（全程锁定路线、不逐帧切换主/南路、不穿残垣与残柱） */
export function buildAfterlightWaypoints(stage, startX, startY, target = AFTERLIGHT_REST_SPOT) {
  const sx = clamp(startX, WORLD_BOUNDS.x1 + 20, WORLD_BOUNDS.x2 - 20);
  const sy = clamp(startY, WORLD_BOUNDS.y1 + 15, WORLD_BOUNDS.y2 - 15);
  const raw = [];
  if (Math.hypot(target.x - sx, target.y - sy) <= 18) {
    return [{ x: target.x, y: target.y }];
  }

  // 选定唯一走廊：仅当起点已处于残垣南侧且在院落东段时沿南苇沟回棚，否则统一走无障碍主路 y=516
  const startSouthOfWall = sx >= 890 && sy > 566;
  const laneY = startSouthOfWall ? 604 : 516;
  let entryX = sx;

  // 若起点与目标走廊之间存在未塌残柱阻挡垂向出列，则先水平侧移一步绕开残柱
  const minY = Math.min(sy, laneY) - 18;
  const maxY = Math.max(sy, laneY) + 18;
  for (const pr of stage.props) {
    if (pr.type === 'pillar' && pr.hp > 0 && pr.y >= minY && pr.y <= maxY && Math.abs(entryX - pr.x) < 42) {
      const side = entryX >= pr.x ? 1 : -1;
      entryX = clamp(pr.x + side * 46, WORLD_BOUNDS.x1 + 24, WORLD_BOUNDS.x2 - 24);
    }
  }

  if (Math.abs(entryX - sx) > 8) raw.push({ x: entryX, y: sy });
  if (Math.abs(sy - laneY) > 8) raw.push({ x: entryX, y: laneY });

  if (startSouthOfWall) {
    // 沿南路西行至残垣西侧空地后，直抵木凳落点
    if (entryX > 790) raw.push({ x: 785, y: laneY });
  } else {
    // 沿主路行至茶棚西檐外侧通道（避开矮桌与灯柱），再南折入座
    if (Math.abs(entryX - 672) > 10) raw.push({ x: 672, y: laneY });
  }
  raw.push({ x: target.x, y: target.y });

  const dedup = [];
  let prev = { x: sx, y: sy };
  for (const wp of raw) {
    if (Math.hypot(wp.x - prev.x, wp.y - prev.y) > 6) {
      dedup.push(wp);
      prev = wp;
    }
  }
  if (!dedup.length) dedup.push({ x: target.x, y: target.y });
  return dedup;
}

/** 检测主角是否站在西口篝火歇脚范围内 */
export function getNearestCampfire(stage, hero) {
  for (const pr of stage.props) {
    if (pr.type !== 'campfire') continue;
    if (Math.hypot(hero.x - pr.x, (hero.y - pr.y) * 1.5) < 92) return pr;
  }
  return null;
}

export function isNearCampfire(stage, hero) {
  return Boolean(getNearestCampfire(stage, hero));
}

/** 检测主角是否处于烈焰或危险陷阱范围内（防止将陷阱态写入存档） */
export function isHeroInFireHazard(stage, hero) {
  for (const fz of stage.fireZones) {
    if (Math.hypot(hero.x - fz.x, (hero.y - fz.y) * 1.55) <= fz.r + 24) return true;
  }
  for (const ar of stage.arrows) {
    if (ar.team === 'enemy' && Math.hypot(hero.x - ar.x, hero.y - ar.groundY) < 120) return true;
  }
  return false;
}

/** Phase 4.5 三类江湖暗器规格：飞石（无限引敌/砸油坛）、玄铁飞镖（强打断/破灯）、墨烟丸（浓烟断视线脱困） */
export const HIDDEN_WEAPON_ORDER = Object.freeze(['pebble', 'dart', 'smoke']);
export const HIDDEN_WEAPONS = Object.freeze({
  pebble: Object.freeze({ id: 'pebble', name: '飞石', shortName: '飞石', maxAmmo: Infinity, cd: 0.55 }),
  dart:   Object.freeze({ id: 'dart',   name: '玄铁飞镖', shortName: '飞镖', maxAmmo: 6, cd: 0.40 }),
  smoke:  Object.freeze({ id: 'smoke',  name: '墨烟丸', shortName: '墨烟', maxAmmo: 3, cd: 0.70 }),
});

export function createHeroThrowablesState() {
  return { activeId: 'pebble', dart: 6, smoke: 3 };
}

/** 读取当前主角的暗器上限（含据点肃清里程碑扩容加成！） */
export function getHeroThrowableMax(hero, id) {
  const spec = HIDDEN_WEAPONS[id];
  if (!spec) return 0;
  if (spec.maxAmmo === Infinity) return Infinity;
  const caps = hero && hero.throwableCaps;
  if (id === 'dart') return Math.max(spec.maxAmmo, (caps && caps.dart) || spec.maxAmmo);
  if (id === 'smoke') return Math.max(spec.maxAmmo, (caps && caps.smoke) || spec.maxAmmo);
  return spec.maxAmmo;
}

export function refillHeroThrowables(hero, { full = true, darts = 3, smokes = 1 } = {}) {
  if (!hero) return { addedDarts: 0, addedSmokes: 0 };
  if (!hero.throwables) hero.throwables = createHeroThrowablesState();
  const th = hero.throwables;
  const maxD = getHeroThrowableMax(hero, 'dart');
  const maxS = getHeroThrowableMax(hero, 'smoke');
  const prevD = th.dart || 0;
  const prevS = th.smoke || 0;
  th.dart = full ? maxD : Math.min(maxD, prevD + darts);
  th.smoke = full ? maxS : Math.min(maxS, prevS + smokes);
  return { addedDarts: th.dart - prevD, addedSmokes: th.smoke - prevS };
}

/** C 键抛石（保留兼容入口，内部转发至统一暗器投掷） */
export function throwDistractionPebble(stage, hero, { onEffect = null } = {}) {
  return throwHiddenWeapon(stage, hero, { activeId: 'pebble', onEffect });
}

/** 统一三类武侠暗器投掷入口：支持飞石 / 玄铁飞镖 / 墨烟丸（大世界与室内洞窟通用） */
export function throwHiddenWeapon(stage, hero, { activeId = null, aimAngle = null, onEffect = null } = {}) {
  if (!stage || !hero) return { ok: false, reason: 'invalid', id: 'pebble' };
  if (!hero.throwables) hero.throwables = createHeroThrowablesState();
  const th = hero.throwables;
  const id = HIDDEN_WEAPONS[activeId] ? activeId : (HIDDEN_WEAPONS[th.activeId] ? th.activeId : 'pebble');
  const ang = Number.isFinite(aimAngle) ? aimAngle : (typeof hero.facing === 'number' ? hero.facing : (hero.faceSign === -1 ? Math.PI : 0));
  const cosA = Math.cos(ang);
  const sinA = Math.sin(ang);

  if (id === 'dart') {
    if ((th.dart || 0) <= 0) return { ok: false, reason: 'empty', id };
    th.dart -= 1;
    if (!stage.darts) stage.darts = [];
    const sx = hero.x + cosA * 26;
    const sy = hero.y + sinA * 18;
    const spd = 960;
    stage.darts.push({
      x: sx,
      y: sy,
      vx: cosA * spd,
      vy: sinA * spd * 0.86,
      angle: Math.atan2(sinA * 0.86, cosA),
      zOffset: hero.crouching ? 42 : 58,
      ownerZ: Number.isFinite(hero.terrainZ) ? hero.terrainZ : 0,
      life: 0.72,
      trail: [{ x: sx, y: sy }],
    });
    if (stage.darts.length > 16) stage.darts.shift();
    hero.throwAnimTimer = 0.20;
    onEffect?.({ type: 'dart_throw', x: sx, y: sy - 54, angle: ang });
    return { ok: true, id, cd: HIDDEN_WEAPONS.dart.cd };
  }

  if (id === 'smoke') {
    if ((th.smoke || 0) <= 0) return { ok: false, reason: 'empty', id };
    th.smoke -= 1;
    const throwSpd = hero.crouching ? 145 : 320;
    stage.pebbles.push({
      kind: 'smoke',
      x: hero.x + cosA * 18,
      y: hero.y + sinA * 12,
      z: hero.crouching ? 36 : 58,
      vx: cosA * throwSpd,
      vy: sinA * throwSpd * 0.82,
      vz: hero.crouching ? 55 : 130,
      bounces: 0,
      life: 1.6,
    });
    hero.throwAnimTimer = 0.24;
    onEffect?.({ type: 'smoke_throw', x: hero.x + cosA * 18, y: hero.y - 52 + sinA * 10 });
    return { ok: true, id, cd: HIDDEN_WEAPONS.smoke.cd };
  }

  stage.pebbles.push({
    kind: 'pebble',
    x: hero.x + cosA * 20,
    y: hero.y + sinA * 14,
    z: hero.crouching ? 44 : 64,
    vx: cosA * 385,
    vy: sinA * 310,
    vz: 145,
    bounces: 0,
    life: 2.2,
  });
  hero.throwAnimTimer = 0.24;
  onEffect?.({ type: 'pebble_throw', x: hero.x + cosA * 20, y: hero.y - 64 + sinA * 10 });
  return { ok: true, id: 'pebble', cd: HIDDEN_WEAPONS.pebble.cd };
}

/** 弓手放箭：生成一支具备飞行轨迹与弹反属性的实体羽箭 */
export function spawnEnemyArrow(stage, {
  owner, x, y, targetX, targetY, speed = 760, dmg = 14, postureDmg = 16, fiery = false, venomDart = false,
}) {
  const dx = targetX - x;
  const dy = targetY - y;
  const d = Math.hypot(dx, dy) || 1;
  // 3/4 俯视角全向羽箭：支持朝北/朝南/斜向放箭，同步贴合目标纵深高度
  const vx = (dx / d) * speed;
  const vy = clamp((dy / d) * speed, -speed * 0.88, speed * 0.88);
  stage.arrows.push({
    x, y,
    vx, vy,
    groundY: owner ? owner.y : (y + 66),
    owner,
    team: 'enemy',
    dmg,
    postureDmg,
    fiery: Boolean(fiery),
    venomDart: Boolean(venomDart),
    reflected: false,
    life: 2.0,
    trail: [{ x, y }],
  });
  if (stage.arrows.length > 24) stage.arrows.shift();
}

/** 引燃某点附近的油渍并生成赤墨烈焰区（支持连锁爆燃 + 水火相激化生隐身浓雾！） */
export function igniteFireAt(stage, x, y, r, enemies, { onEffect = null, onHazardHit = null, dmgMult = 1.0, postureMult = 1.0, label = '火油爆燃!' } = {}) {
  // 冰火相克：火焰触及临时浮冰或浅水时，融冰灭焰并蒸腾起大片浓白水雾（可藏身潜行暗袭！）
  let meltedIce = false;
  if (stage.tempIcePatches && stage.tempIcePatches.length) {
    for (let i = stage.tempIcePatches.length - 1; i >= 0; i--) {
      const ip = stage.tempIcePatches[i];
      if (Math.hypot(ip.x - x, (ip.y - y) * 1.3) <= r + ip.rx * 0.75) {
        stage.tempIcePatches.splice(i, 1);
        meltedIce = true;
        if (stage.steamClouds) {
          stage.steamClouds.push({ x: ip.x, y: ip.y, r: 92, life: 6.8, maxLife: 6.8 });
          if (stage.steamClouds.length > 10) stage.steamClouds.shift();
        }
      }
    }
  }
  const onShallowWater = !meltedIce && isActorInWater(stage, x, y, 0);
  if (onShallowWater && stage.steamClouds) {
    stage.steamClouds.push({ x, y, r: 84, life: 5.8, maxLife: 5.8 });
    if (stage.steamClouds.length > 10) stage.steamClouds.shift();
  }

  const fireLife = (meltedIce || onShallowWater) ? 1.15 : 5.5;
  stage.fireZones.push({ x, y, r, life: fireLife, maxLife: 5.5, tick: 0 });
  if (stage.fireZones.length > 8) stage.fireZones.shift();
  stage.windBlast = Math.max(stage.windBlast, 1.0);
  onEffect?.({ type: 'fire_ignite', x, y, r });

  if (stage.oilTrenches && stage.oilTrenches.length) {
    for (const tr of stage.oilTrenches) {
      if (tr.ignited) continue;
      const qx = clamp(x, tr.x1, tr.x2);
      const qy = clamp(y, tr.y1, tr.y2);
      if (Math.hypot(x - qx, y - qy) <= r + 28) {
        tr.ignited = true;
        const midY = (tr.y1 + tr.y2) * 0.5;
        const steps = 3;
        for (let s = 0; s < steps; s++) {
          const fx = lerp(tr.x1 + 48, tr.x2 - 48, s / (steps - 1));
          stage.fireZones.push({ x: fx, y: midY, r: 74, life: 6.2, maxLife: 6.2, tick: 0, fromTrench: true });
        }
        if (stage.fireZones.length > 12) stage.fireZones.splice(0, stage.fireZones.length - 12);
      }
    }
  }

  // 爆炸瞬间直接冲击范围内敌人！
  for (const en of enemies) {
    if (en.animState === 'dead') continue;
    const d = Math.hypot(en.x - x, (en.y - y) * 1.5);
    if (d <= r + 32) {
      const kDir = en.x >= x ? 1 : -1;
      onHazardHit?.(en, {
        dmg: Math.round((en.archetype === 'raider' ? 44 : 38) * dmgMult),
        postureDmg: Math.round(52 * postureMult),
        knockX: kDir * 240,
        ignite: true,
        label,
      });
    }
  }

  // 连锁引燃邻近油池与未碎油坛！
  for (const pool of stage.oilPools) {
    if (!pool.burning && Math.hypot(pool.x - x, (pool.y - y) * 1.4) <= r + pool.r) {
      pool.burning = true;
      pool.life = Math.min(pool.life, 0.35);
      igniteFireAt(stage, pool.x, pool.y, pool.r * 1.15, enemies, { onEffect, onHazardHit });
    }
  }
  for (const pr of stage.props) {
    if (pr.type === 'oil_jar' && pr.intact && Math.hypot(pr.x - x, (pr.y - y) * 1.4) <= r + 34) {
      pr.intact = false;
      spawnShatterBits(stage, pr.x, pr.y - 16, '#261e19', 10);
      igniteFireAt(stage, pr.x, pr.y, 92, enemies, { onEffect, onHazardHit });
    }
  }
}

function spawnShatterBits(stage, x, y, color, count = 8) {
  for (let i = 0; i < count; i++) {
    const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 2.2;
    const spd = 90 + Math.random() * 220;
    const maxL = 0.45 + Math.random() * 0.35;
    stage.cutLeaves.push({
      x: x + (Math.random() - 0.5) * 16,
      y: y + (Math.random() - 0.5) * 10,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 40,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 14,
      life: maxL, maxLife: maxL,
      color,
      size: 3.5 + Math.random() * 4.5,
    });
  }
  if (stage.cutLeaves.length > 80) stage.cutLeaves.splice(0, stage.cutLeaves.length - 80);
}

/** 玩家或敌将挥刀时触发环境物件交互（斩苇 / 碎坛 / 断绳落灯 / 重劈塌柱） */
export function spawnMiasmaCloud(stage, x, y, { r = 155, life = 6.5, onEffect = null } = {}) {
  if (!stage) return null;
  if (!stage.miasmaClouds) stage.miasmaClouds = [];
  const cloud = { x, y, r, life, maxLife: life, tick: 0 };
  stage.miasmaClouds.push(cloud);
  if (stage.miasmaClouds.length > 10) stage.miasmaClouds.shift();
  onEffect?.({ type: 'spore_pod_burst', x, y, r });
  return cloud;
}

export function resolveWeaponEnvHits(stage, actor, move, enemies, { onEffect = null, onHazardHit = null } = {}) {
  const f = actor.faceSign || 1;
  const hasFacing = typeof actor.facing === 'number';
  const dirX = hasFacing ? Math.cos(actor.facing) : f;
  const dirY = hasFacing ? Math.sin(actor.facing) : 0;
  const reach = (move.reach || 126) + 18;
  const hitCx = actor.x + dirX * (reach * 0.52);
  const hitCy = actor.y + dirY * (reach * 0.42);
  const isHeavy = Boolean(move.heavy || move.guardBreak || move.isIaido);

  // 1. 斩断风摇芦苇（刀过处芦花飞散）
  const hasFireBlade = Boolean(actor.inscriptions && actor.inscriptions.fireBlade);
  for (const rd of stage.reeds) {
    if (rd.cut) continue;
    if (Math.abs(rd.x - hitCx) <= reach * 0.62 && Math.abs(rd.y - hitCy) <= 44) {
      rd.cut = true;
      spawnShatterBits(stage, rd.x, rd.y - 18, '#584836', 6);
      onEffect?.({ type: 'reed_cut', x: rd.x, y: rd.y - 14, byHero: actor.inscriptions !== undefined });
      if (hasFireBlade && stage.fireZones.length < 8) {
        igniteFireAt(stage, rd.x, rd.y, 58, enemies, { onEffect, onHazardHit });
      }
    }
  }

  // 2. 悬吊铁灯笼断绳（在灯笼下方附近挥刀/居合即可斩断垂绳！）
  for (const pr of stage.props) {
    if (pr.type === 'lantern' && pr.state === 'hanging') {
      if (Math.abs(pr.x - hitCx) <= reach * 0.68 && Math.abs(pr.y - hitCy) <= 78) {
        pr.state = 'falling';
        pr.vy = 140;
        onEffect?.({ type: 'rope_snap', x: pr.x, y: pr.curY - 12 });
      }
    }

    // 3. 陶酒坛（击碎掉落可拾取回血葫芦）
    if (pr.type === 'wine_jar' && pr.intact) {
      if (Math.abs(pr.x - hitCx) <= reach * 0.58 && Math.abs(pr.y - hitCy) <= 46) {
        pr.intact = false;
        spawnShatterBits(stage, pr.x, pr.y - 14, '#7d4d32', 9);
        onEffect?.({ type: 'pot_break', x: pr.x, y: pr.y - 14 });
        if (pr.hasGourd) {
          stage.pickups.push({
            x: pr.x, y: pr.y - 16, groundY: pr.y + 2,
            vx: f * 85, vy: -180, kind: 'gourd', life: 24,
          });
        }
      }
    }

    // 4. 黑火油坛（普通刀泼油减速；重劈/崩山火星直接引爆！）
    if (pr.type === 'oil_jar' && pr.intact) {
      if (Math.abs(pr.x - hitCx) <= reach * 0.60 && Math.abs(pr.y - hitCy) <= 48) {
        pr.intact = false;
        spawnShatterBits(stage, pr.x, pr.y - 16, '#221c18', 10);
        onEffect?.({ type: 'pot_break', x: pr.x, y: pr.y - 16 });
        const nearFire = stage.fireZones.some((fz) => Math.hypot(fz.x - pr.x, fz.y - pr.y) < fz.r + 48);
        if (isHeavy || nearFire || hasFireBlade) {
          igniteFireAt(stage, pr.x, pr.y, 96, enemies, { onEffect, onHazardHit });
        } else {
          stage.oilPools.push({ x: pr.x, y: pr.y, r: 76, life: 14, maxLife: 14, burning: false });
          onEffect?.({ type: 'oil_spill', x: pr.x, y: pr.y });
        }
      }
    }

    // 4.4b Phase E1-R2 雨林原生交互物：剧毒孢囊 (spore_pod) / 藤缚悬石 (vine_rock) / 鸣竹风铃 (bamboo_chime) — 全程零文字提示！
    if (pr.type === 'spore_pod' && pr.intact !== false) {
      if (Math.abs(pr.x - hitCx) <= reach * 0.70 && Math.abs(pr.y - hitCy) <= 64) {
        pr.intact = false;
        if (pr.regrows) pr.regrowTimer = 18.0;
        spawnShatterBits(stage, pr.x, pr.y - 18, '#46b87c', 12);
        spawnMiasmaCloud(stage, pr.x, pr.y, { r: 158, life: 6.5, onEffect });
        for (const en of enemies) {
          if (!en || en.animState === 'dead' || en.hiddenMigrated) continue;
          if (Math.hypot(en.x - pr.x, (en.y - pr.y) * 1.35) <= 165) {
            onHazardHit?.(en, {
              dmg: en.isBoss ? 14 : 24,
              postureDmg: en.isBoss ? 25 : 42,
              knockX: Math.sign(en.x - pr.x || 1) * 90,
              label: '毒孢瘴爆',
            });
            en.stunTimer = Math.max(en.stunTimer || 0, en.isBoss ? 0.55 : 1.25);
            // M3 场地联动：毒孢瘴爆直接侵蚀柳青岚「翠扇瘴盾」55 点，归零当场碎盾大破势！
            if (en.archetype === 'liuqinglan' && en.miasmaShieldActive) {
              en.miasmaShield = Math.max(0, (en.miasmaShield || 0) - 55);
              if (en.miasmaShield <= 0) {
                en.miasmaShieldActive = false;
                en.miasmaShieldRegenCd = 15.0;
                en.posture = Math.min(en.maxPosture || 170, (en.posture || 0) + 42);
                en.animState = 'staggered';
                en.staggerTimer = Math.max(en.staggerTimer || 0, 2.35);
                if (en.combat) en.combat.activeMove = null;
                en.activeArc = null;
                if (en.m3Stats) en.m3Stats.shieldShatters = (en.m3Stats.shieldShatters || 0) + 1;
                onEffect?.({ type: 'lql_shield_shatter', x: en.x, y: en.y - 68, boss: en, source: 'spore_pod' });
              }
            }
          }
        }
      }
    }

    if (pr.type === 'vine_rock' && !pr.dropped && (pr.hp ?? 1) > 0) {
      if (Math.abs(pr.x - hitCx) <= reach * 0.72 && Math.abs(pr.y - hitCy) <= 68) {
        pr.dropped = true;
        pr.hp = 0;
        pr.dropT = 0.05;
        spawnShatterBits(stage, pr.x, pr.y - 60, '#448c58', 10);
        onEffect?.({ type: 'vine_rock_drop', x: pr.x, y: pr.y, faceSign: f });
        for (const en of enemies) {
          if (!en || en.animState === 'dead' || en.hiddenMigrated) continue;
          if (Math.hypot(en.x - pr.x, (en.y - pr.y) * 1.35) <= 122) {
            onHazardHit?.(en, {
              dmg: en.isBoss ? 32 : 52,
              postureDmg: en.isBoss ? 48 : 72,
              knockX: Math.sign(en.x - pr.x || f) * 140,
              label: '悬石砸落',
            });
            en.stunTimer = Math.max(en.stunTimer || 0, en.isBoss ? 0.9 : 2.0);
          }
        }
      }
    }

    if (pr.type === 'bamboo_chime' && (pr.hp ?? 18) > 0) {
      if (Math.abs(pr.x - hitCx) <= reach * 0.68 && Math.abs(pr.y - hitCy) <= 64) {
        if (!actor.combat.hitPillars) actor.combat.hitPillars = new Set();
        if (!actor.combat.hitPillars.has(pr.id)) {
          actor.combat.hitPillars.add(pr.id);
          pr.hp = 0;
          pr.shake = 0.28;
          spawnShatterBits(stage, pr.x, pr.y - 34, '#62a870', 12);
          onEffect?.({ type: 'bamboo_chime_cut', x: pr.x, y: pr.y - 28, chime: pr });
        }
      }
    }

    // 4.4 据点战鼓枢纽（重劈/居合/坠星劈一刀劈碎，轻斩两刀击裂；碎鼓震慑全营！）
    if (pr.type === 'war_drum' && (pr.hp ?? 24) > 0) {
      if (Math.abs(pr.x - hitCx) <= reach * 0.68 && Math.abs(pr.y - hitCy) <= 64) {
        if (!actor.combat.hitPillars) actor.combat.hitPillars = new Set();
        if (!actor.combat.hitPillars.has(pr.id)) {
          actor.combat.hitPillars.add(pr.id);
          pr.hp = Math.max(0, (pr.hp ?? 24) - (isHeavy ? 24 : 12));
          pr.shake = 0.35;
          spawnShatterBits(stage, pr.x, pr.y - 30, '#8a281d', pr.hp <= 0 ? 16 : 8);
          onEffect?.({ type: pr.hp <= 0 ? 'war_drum_break' : 'pot_break', x: pr.x, y: pr.y - 26, drum: pr });
        }
      }
    }

    // 4.5 可劈碎枯木栅栏（任意挥刀 2 击或重劈 1 击劈开捷径！）
    if (pr.type === 'wood_barricade' && pr.hp > 0) {
      if (Math.abs(pr.x - hitCx) <= reach * 0.65 && Math.abs(pr.y - hitCy) <= 62) {
        if (!actor.combat.hitPillars) actor.combat.hitPillars = new Set();
        if (!actor.combat.hitPillars.has(pr.id)) {
          actor.combat.hitPillars.add(pr.id);
          pr.hp -= isHeavy ? 2 : 1;
          pr.shake = 0.28;
          spawnShatterBits(stage, pr.x, pr.y - 24, '#5a3d24', 10);
          onEffect?.({ type: pr.hp <= 0 ? 'barricade_break' : 'pot_break', x: pr.x, y: pr.y - 20 });
        }
      }
    }

    // 4.6 隐藏脆岩暗墙（轻斩弹火花提示；蓄力重劈/崩山/居合一击碎岩！）
    if (pr.type === 'cracked_rock' && pr.hp > 0) {
      if (Math.abs(pr.x - hitCx) <= reach * 0.65 && Math.abs(pr.y - hitCy) <= 64) {
        if (!actor.combat.hitPillars) actor.combat.hitPillars = new Set();
        if (!actor.combat.hitPillars.has(pr.id)) {
          actor.combat.hitPillars.add(pr.id);
          if (!isHeavy) {
            pr.shake = 0.16;
            onEffect?.({ type: 'cracked_rock_clang', x: pr.x, y: pr.y - 32 });
          } else {
            pr.hp -= (actor.skills && actor.skills.ironBreaker ? 2 : 2);
            pr.shake = 0.35;
            spawnShatterBits(stage, pr.x, pr.y - 34, '#4c4238', 16);
            onEffect?.({ type: 'pillar_collapse', x: pr.x, y: pr.y, faceSign: f, shake: 14, hitstop: 0.06 });
          }
        }
      }
    }

    // 4.7 古枯树劈砍搭桥（轻斩两刀出木屑豁口、重劈/居合/坠星劈一刀轰然放倒，崖边自动横架成独木桥！）
    if (pr.type === 'dead_tree' && (pr.hp ?? 2) > 0) {
      if (Math.abs(pr.x - hitCx) <= reach * 0.64 && Math.abs(pr.y - hitCy) <= 58) {
        if (!actor.combat.hitPillars) actor.combat.hitPillars = new Set();
        if (!actor.combat.hitPillars.has(pr.id)) {
          actor.combat.hitPillars.add(pr.id);
          pr.hp = (pr.hp ?? 2) - (isHeavy ? 2 : 1);
          pr.shake = 0.32;
          spawnShatterBits(stage, pr.x, pr.y - 32, '#5c4228', isHeavy ? 14 : 8);
          if (pr.hp <= 0) {
            const bridged = fellTreeProp(stage, pr, dirX, dirY, { instant: false });
            onEffect?.({
              type: 'tree_fell',
              x: pr.x,
              y: pr.y,
              faceSign: f,
              bridged,
              shake: 14,
              hitstop: 0.065,
            });
            // 倒下的粗壮树干同样能砸伤倒向路径上的敌兵！
            const tipX = pr.x + pr.fallDirX * 118;
            const tipY = pr.y + pr.fallDirY * 118;
            for (const en of enemies) {
              if (en.animState === 'dead') continue;
              const vxT = tipX - pr.x, vyT = tipY - pr.y;
              const lenSq = Math.max(1, vxT * vxT + vyT * vyT);
              const tProj = clamp(((en.x - pr.x) * vxT + (en.y - pr.y) * vyT) / lenSq, 0, 1);
              const qx = pr.x + vxT * tProj, qy = pr.y + vyT * tProj;
              if (Math.hypot(en.x - qx, (en.y - qy) * 1.3) <= 52) {
                onHazardHit?.(en, {
                  dmg: 38,
                  postureDmg: 70,
                  knockX: (pr.fallDirX || f) * 190,
                  ignite: false,
                  label: '枯木压顶!',
                });
              }
            }
          } else {
            onEffect?.({ type: 'tree_chop', x: pr.x, y: pr.y - 30, shake: 6 });
          }
        }
      }
    }

    // 4.8 寒髓冰石（挥刀击中迸发凛冽霜华：为长刀附着 24s「寒霜刃」并顺斩向激发一道凝冰霜风剑气！）
    if (pr.type === 'frost_stone' && (pr.cooldown || 0) <= 0 && actor.frostBladeTimer !== undefined) {
      if (Math.abs(pr.x - hitCx) <= reach * 0.66 && Math.abs(pr.y - hitCy) <= 58) {
        if (!actor.combat.hitPillars) actor.combat.hitPillars = new Set();
        if (!actor.combat.hitPillars.has(pr.id)) {
          actor.combat.hitPillars.add(pr.id);
          pr.cooldown = 0.55;
          pr.shake = 0.30;
          actor.frostBladeTimer = (actor.inscriptions && actor.inscriptions.frostGuard) ? 48.0 : 24.0;
          spawnShatterBits(stage, pr.x, pr.y - 26, '#c8f2ff', 12);
          spawnSwordWave(stage, {
            owner: actor,
            team: 'hero',
            x: actor.x + dirX * 44,
            y: actor.y - 52 + dirY * 22,
            groundY: actor.y + dirY * 18,
            angle: hasFacing ? actor.facing : (f === 1 ? 0 : Math.PI),
            speed: 640,
            dmg: 22,
            postureDmg: 28,
            heavy: true,
            frost: true,
            life: 0.92,
          });
          onEffect?.({ type: 'frost_imbue', x: pr.x, y: pr.y - 24, shake: 8, hitstop: 0.045 });
        }
      }
    }

    // 4.9 古刀冢 · 残局试炼
    if (pr.type === 'sword_shrine' && !pr.solved && actor.inscriptions !== undefined) {
      if (Math.abs(pr.x - hitCx) <= reach * 0.72 && Math.abs(pr.y - hitCy) <= 66) {
        if (!actor.combat.hitPillars) actor.combat.hitPillars = new Set();
        if (!actor.combat.hitPillars.has(pr.id)) {
          actor.combat.hitPillars.add(pr.id);
          let pass = false;
          if (pr.trialType === 'plunge') pass = Boolean(move.isPlunge);
          else if (pr.trialType === 'iaido') pass = Boolean(move.isIaido);
          else if (pr.trialType === 'heavy') pass = Boolean(isHeavy || hasFireBlade);
          else if (pr.trialType === 'frost') pass = Boolean((actor.frostBladeTimer || 0) > 0 || (actor.skills && actor.skills.galeBlade));
          if (pass) {
            pr.solved = true;
            pr.shake = 0.36;
            spawnShatterBits(stage, pr.x, pr.y - 32, '#ffe498', 16);
            onEffect?.({ type: 'shrine_solved', shrine: pr, x: pr.x, y: pr.y, shake: 12, hitstop: 0.06 });
          } else {
            pr.shake = 0.18;
            onEffect?.({ type: 'shrine_hint', shrine: pr, x: pr.x, y: pr.y - 28 });
          }
        }
      }
    }

    // 4.95 绝壁剑冢「玄冰封崖壁」：需习得「驭风断刃」的霜风重劈/拔刀斩（或霜风剑气波）一击破冰开崖！
    if (pr.type === 'frost_ice_wall' && pr.hp > 0 && actor.inscriptions !== undefined) {
      if (Math.abs(pr.x - hitCx) <= reach * 0.78 && Math.abs(pr.y - hitCy) <= 74) {
        if (!actor.combat.hitPillars) actor.combat.hitPillars = new Set();
        if (!actor.combat.hitPillars.has(pr.id)) {
          actor.combat.hitPillars.add(pr.id);
          const canShatter = Boolean((isHeavy || move.isIaido) && ((actor.skills && actor.skills.galeBlade) || (actor.frostBladeTimer || 0) > 0));
          if (canShatter) {
            pr.hp = 0;
            spawnShatterBits(stage, pr.x, pr.y - 34, '#c8f2ff', 22);
            onEffect?.({ type: 'frost_ice_wall_shattered', prop: pr, x: pr.x, y: pr.y, faceSign: f });
          } else {
            spawnShatterBits(stage, pr.x, pr.y - 26, '#d8f4ff', 6);
            onEffect?.({ type: 'frost_ice_wall_clink', prop: pr, x: pr.x, y: pr.y - 26 });
          }
        }
      }
    }

    // 5. 风化残柱（重劈/崩山斩/敌将裂地劈可轰裂、二次轰塌砸晕近身敌兵！）
    if (pr.type === 'pillar' && pr.hp > 0 && isHeavy) {
      if (Math.abs(pr.x - hitCx) <= reach * 0.62 && Math.abs(pr.y - hitCy) <= 56) {
        if (!actor.combat.hitPillars) actor.combat.hitPillars = new Set();
        if (!actor.combat.hitPillars.has(pr.id)) {
          actor.combat.hitPillars.add(pr.id);
          const breakDmg = (actor.skills && actor.skills.ironBreaker && move.id === 'heavy_cleave') ? 2 : 1;
          pr.hp -= breakDmg;
          pr.shake = 0.35;
          pr.collapseDir = f;
          spawnShatterBits(stage, pr.x, pr.y - 42, '#5a4a3a', 10);
          if (pr.hp <= 0) {
            stage.windBlast = Math.max(stage.windBlast, 1.2);
            onEffect?.({ type: 'pillar_collapse', x: pr.x, y: pr.y, faceSign: f, shake: 18, hitstop: 0.08 });
            // 倒塌砸向击打方向前方 135px 范围内的敌兵！
            const fallCx = pr.x + f * 68;
            for (const en of enemies) {
              if (en.animState === 'dead') continue;
              if (Math.abs(en.x - fallCx) <= 84 && Math.abs(en.y - pr.y) <= 58) {
                onHazardHit?.(en, {
                  dmg: 40,
                  postureDmg: 75,
                  knockX: f * 180,
                  ignite: false,
                  label: '塌柱压顶!',
                });
              }
            }
          } else {
            onEffect?.({ type: 'pillar_crack', x: pr.x, y: pr.y - 30, shake: 9 });
          }
        }
      }
    }
  }

  // 6. 重劈火星也能直接引燃地上的黑油池！
  if (isHeavy || hasFireBlade) {
    for (const pool of stage.oilPools) {
      if (!pool.burning && Math.hypot(pool.x - hitCx, (pool.y - hitCy) * 1.4) <= pool.r + 42) {
        pool.burning = true;
        pool.life = Math.min(pool.life, 0.25);
        igniteFireAt(stage, pool.x, pool.y, pool.r * 1.18, enemies, { onEffect, onHazardHit });
      }
    }
  }
}

/** 每帧推进环境风场、物理布幡、坠落灯笼、油池/烈焰与拾取物 */
/** 独立更新三类暗器投射物与墨烟（大世界与室内洞窟共用，确保洞窟内同样可用飞石/飞镖/墨烟丸！） */
export function updateHiddenWeaponProjectiles(stage, enemies, dt, {
  hero = null,
  bounds = null,
  props = null,
  obstacleTest = null,
  weatherState = null,
  onEffect = null,
  onHazardHit = null,
  onNoise = null,
  onDartHitEnemy = null,
  onDartLanded = null,
  onSmokeBurst = null,
  onPebbleBonkEnemy = null,
} = {}) {
  if (!stage) return;
  const sb = bounds || stage.bounds || WORLD_BOUNDS;
  const propList = props || stage.props || [];

  const popSmoke = (x, y) => {
    if (!stage.smokeClouds) stage.smokeClouds = [];
    const r = 142;
    stage.smokeClouds.push({ x, y, r, life: 4.8, maxLife: 4.8 });
    if (stage.smokeClouds.length > 8) stage.smokeClouds.shift();
    onEffect?.({ type: 'smoke_burst', x, y, r });
    onSmokeBurst?.(x, y, r);
  };

  const tryBreakJarAt = (x, y, radius = 26) => {
    for (let j = 0; j < propList.length; j++) {
      const pr = propList[j];
      if (pr.type === 'spore_pod' && pr.intact !== false && Math.hypot(x - pr.x, (y - pr.y) * 1.3) <= radius + 14) {
        pr.intact = false;
        if (pr.regrows) pr.regrowTimer = 18.0;
        spawnShatterBits(stage, pr.x, pr.y - 18, '#46b87c', 12);
        spawnMiasmaCloud(stage, pr.x, pr.y, { r: 158, life: 6.5, onEffect });
        for (const en of enemies || []) {
          if (!en || en.animState === 'dead' || en.hiddenMigrated) continue;
          if (Math.hypot(en.x - pr.x, (en.y - pr.y) * 1.35) <= 165) {
            onHazardHit?.(en, { dmg: en.isBoss ? 14 : 24, postureDmg: en.isBoss ? 25 : 42, knockX: Math.sign(en.x - pr.x || 1) * 90, label: '毒孢瘴爆' });
            en.stunTimer = Math.max(en.stunTimer || 0, en.isBoss ? 0.55 : 1.25);
          }
        }
        return pr;
      }
      if (pr.type === 'vine_rock' && !pr.dropped && (pr.hp ?? 1) > 0 && Math.hypot(x - pr.x, (y - pr.y) * 1.3) <= radius + 18) {
        pr.dropped = true;
        pr.hp = 0;
        pr.dropT = 0.05;
        spawnShatterBits(stage, pr.x, pr.y - 60, '#448c58', 10);
        onEffect?.({ type: 'vine_rock_drop', x: pr.x, y: pr.y, faceSign: 1 });
        for (const en of enemies || []) {
          if (!en || en.animState === 'dead' || en.hiddenMigrated) continue;
          if (Math.hypot(en.x - pr.x, (en.y - pr.y) * 1.35) <= 122) {
            onHazardHit?.(en, { dmg: en.isBoss ? 32 : 52, postureDmg: en.isBoss ? 48 : 72, knockX: Math.sign(en.x - pr.x || 1) * 140, label: '悬石砸落' });
            en.stunTimer = Math.max(en.stunTimer || 0, en.isBoss ? 0.9 : 2.0);
          }
        }
        return pr;
      }
      if (pr.type === 'bamboo_chime' && (pr.hp ?? 18) > 0 && Math.hypot(x - pr.x, (y - pr.y) * 1.3) <= radius + 14) {
        pr.hp = 0;
        pr.shake = 0.28;
        spawnShatterBits(stage, pr.x, pr.y - 34, '#62a870', 12);
        onEffect?.({ type: 'bamboo_chime_cut', x: pr.x, y: pr.y - 28, chime: pr });
        return pr;
      }
      if ((pr.type !== 'oil_jar' && pr.type !== 'wine_jar') || !pr.intact) continue;
      if (Math.hypot(x - pr.x, (y - pr.y) * 1.3) <= radius) {
        pr.intact = false;
        spawnShatterBits(stage, pr.x, pr.y - 16, pr.type === 'oil_jar' ? '#2c221d' : '#8a5a36', 9);
        if (pr.type === 'oil_jar') {
          stage.oilPools.push({ x: pr.x, y: pr.y + 4, r: 86, life: 18.0, maxLife: 18.0, burning: false });
          if (stage.oilPools.length > 14) stage.oilPools.shift();
          onEffect?.({ type: 'oil_spill', x: pr.x, y: pr.y });
          stage.soundRipples.push({ x: pr.x, y: pr.y, r: 10, maxR: 155, life: 1.0, maxLife: 1.0 });
          onNoise?.(pr.x, pr.y, 390);
        } else {
          onEffect?.({ type: 'pebble_land', x: pr.x, y: pr.y });
          stage.soundRipples.push({ x: pr.x, y: pr.y, r: 10, maxR: 168, life: 1.05, maxLife: 1.05 });
          onNoise?.(pr.x, pr.y, 430);
        }
        return pr;
      }
    }
    return null;
  };

  // 1) 飞石与墨烟丸抛物线解算
  for (let i = stage.pebbles.length - 1; i >= 0; i--) {
    const pb = stage.pebbles[i];
    pb.life -= dt;
    const nx = clamp(pb.x + pb.vx * dt, sb.x1 + 10, sb.x2 - 10);
    const ny = clamp(pb.y + pb.vy * dt, sb.y1 + 10, sb.y2 - 10);
    const hitObs = Boolean(obstacleTest && pb.z < 52 && obstacleTest(nx, ny));
    if (hitObs) {
      if (pb.kind === 'smoke') {
        popSmoke(pb.x, pb.y);
        stage.pebbles.splice(i, 1);
        continue;
      }
      pb.vx *= -0.35;
      pb.vy *= -0.35;
      if (pb.bounces === 0) {
        pb.bounces = 1;
        stage.soundRipples.push({ x: pb.x, y: pb.y, r: 8, maxR: 132, life: 0.9, maxLife: 0.9 });
        onEffect?.({ type: 'pebble_land', x: pb.x, y: pb.y });
        onNoise?.(pb.x, pb.y, 340);
      }
    } else {
      pb.x = nx;
      pb.y = ny;
    }
    pb.z += pb.vz * dt;
    pb.vz -= 780 * dt;

    if (pb.z <= 48 && pb.kind !== 'smoke') {
      const brokenJar = tryBreakJarAt(pb.x, pb.y, 26);
      if (brokenJar) {
        stage.pebbles.splice(i, 1);
        continue;
      }
    }

    if (pb.bounces === 0 && pb.z <= 76 && Array.isArray(enemies)) {
      let hitEn = null;
      for (let eIdx = 0; eIdx < enemies.length; eIdx++) {
        const en = enemies[eIdx];
        if (!en || en.hiddenMigrated || en.animState === 'dead') continue;
        if (Math.hypot(pb.x - en.x, (pb.y - en.y) * 1.25) <= 26) {
          hitEn = en;
          break;
        }
      }
      if (hitEn) {
        if (pb.kind === 'smoke') {
          popSmoke(pb.x, pb.y);
          stage.pebbles.splice(i, 1);
          continue;
        }
        pb.bounces = 1;
        pb.vx *= -0.25;
        pb.vy *= -0.25;
        pb.vz = 75;
        stage.soundRipples.push({ x: pb.x, y: pb.y, r: 8, maxR: 120, life: 0.85, maxLife: 0.85 });
        onEffect?.({ type: 'pebble_land', x: pb.x, y: pb.y });
        onPebbleBonkEnemy?.(hitEn, pb);
      }
    }

    if (pb.z <= 0) {
      pb.z = 0;
      if (pb.kind === 'smoke') {
        popSmoke(pb.x, pb.y);
        stage.pebbles.splice(i, 1);
        continue;
      }
      if (pb.bounces === 0) {
        pb.bounces = 1;
        pb.vz = 110;
        pb.vx *= 0.36;
        pb.vy *= 0.36;
        tryBreakJarAt(pb.x, pb.y, 32);
        stage.soundRipples.push({ x: pb.x, y: pb.y, r: 8, maxR: 138, life: 0.95, maxLife: 0.95 });
        onEffect?.({ type: 'pebble_land', x: pb.x, y: pb.y });
        onNoise?.(pb.x, pb.y, 365);
      } else {
        pb.vx *= 0.35;
        pb.vy *= 0.35;
        pb.vz = 0;
        pb.life = Math.min(pb.life, 0.35);
      }
    }
    if (pb.life <= 0) stage.pebbles.splice(i, 1);
  }

  // 2) 玄铁飞镖高速直飞解算（阶段三：顺风提速增程，强横风微偏转）
  const dartWindPush = weatherState && weatherState.windSpeed > 1.15 ? (weatherState.windSpeed - 1.0) * 145 : 0;
  const dartWindX = weatherState ? weatherState.windDirX * dartWindPush : 0;
  const dartWindY = weatherState ? weatherState.windDirY * dartWindPush * 0.72 : 0;
  if (stage.darts && stage.darts.length) {
    for (let i = stage.darts.length - 1; i >= 0; i--) {
      const dtObj = stage.darts[i];
      dtObj.life -= dt;
      if (dartWindPush > 0) {
        dtObj.vx += dartWindX * dt;
        dtObj.vy += dartWindY * dt;
        dtObj.angle = Math.atan2(dtObj.vy, dtObj.vx);
      }
      dtObj.x += dtObj.vx * dt;
      dtObj.y += dtObj.vy * dt;
      dtObj.trail.push({ x: dtObj.x, y: dtObj.y });
      if (dtObj.trail.length > 6) dtObj.trail.shift();

      let dead = dtObj.life <= 0
        || dtObj.x < sb.x1 + 6 || dtObj.x > sb.x2 - 6
        || dtObj.y < sb.y1 + 6 || dtObj.y > sb.y2 - 6;

      if (!dead && obstacleTest && obstacleTest(dtObj.x, dtObj.y, dtObj.ownerZ)) {
        dead = true;
        spawnShatterBits(stage, dtObj.x, dtObj.y - 36, '#7a6c5a', 4);
        onEffect?.({ type: 'arrow_hit_stone', x: dtObj.x, y: dtObj.y - 42 });
        onDartLanded?.(dtObj.x, dtObj.y);
      }
      if (!dead && tryBreakJarAt(dtObj.x, dtObj.y, 24)) {
        dead = true;
      }
      // 玄铁飞镖可远程击裂/破坏据点战鼓并延缓鼓点！
      if (!dead) {
        for (let j = 0; j < propList.length; j++) {
          const pr = propList[j];
          if (pr.type !== 'war_drum' || (pr.hp ?? 24) <= 0) continue;
          if (Math.hypot(dtObj.x - pr.x, (dtObj.y - pr.y) * 1.25) <= 30) {
            dead = true;
            pr.hp = Math.max(0, (pr.hp ?? 24) - 14);
            pr.shake = 0.30;
            pr._pulseCd = Math.max(pr._pulseCd || 0, 3.6);
            spawnShatterBits(stage, pr.x, pr.y - 28, '#8a281d', pr.hp <= 0 ? 14 : 6);
            onEffect?.({ type: pr.hp <= 0 ? 'war_drum_break' : 'pot_break', x: pr.x, y: pr.y - 24, drum: pr });
            break;
          }
        }
      }
      if (!dead && Array.isArray(enemies)) {
        for (let eIdx = 0; eIdx < enemies.length; eIdx++) {
          const en = enemies[eIdx];
          if (!en || en.hiddenMigrated || en.animState === 'dead' || en.animState === 'mercy_kneel' || en.yielded || en.standDown) continue;
          const ez = Number.isFinite(en.terrainZ) ? en.terrainZ : 0;
          if (Math.abs(ez - (dtObj.ownerZ || 0)) > 0.85) continue;
          if (Math.hypot(dtObj.x - en.x, (dtObj.y - en.y) * 1.2) <= 28) {
            dead = true;
            onDartHitEnemy?.(en, dtObj);
            break;
          }
        }
      }
      if (dead) stage.darts.splice(i, 1);
    }
  }

  // 3) 落地声波纹与墨烟丸浓烟衰减
  for (let i = stage.soundRipples.length - 1; i >= 0; i--) {
    const sr = stage.soundRipples[i];
    sr.life -= dt;
    const u = 1 - clamp(sr.life / sr.maxLife, 0, 1);
    sr.r = 10 + (1 - Math.pow(1 - u, 2.4)) * sr.maxR;
    if (sr.life <= 0) stage.soundRipples.splice(i, 1);
  }
  // 大风/沙暴会顺风吹移并加速吹散墨烟丸浓烟！
  const smokeDecayMul = weatherState && weatherState.windSpeed > 1.35
    ? (1 + (weatherState.windSpeed - 1.25) * 0.85)
    : 1.0;
  const smokeDriftX = weatherState && weatherState.windSpeed > 1.25 ? weatherState.windDirX * weatherState.windSpeed * 24 : 0;
  const smokeDriftY = weatherState && weatherState.windSpeed > 1.25 ? weatherState.windDirY * weatherState.windSpeed * 16 : 0;
  if (stage.smokeClouds && stage.smokeClouds.length) {
    for (let i = stage.smokeClouds.length - 1; i >= 0; i--) {
      const sc = stage.smokeClouds[i];
      sc.life -= dt * smokeDecayMul;
      sc.x += smokeDriftX * dt;
      sc.y += smokeDriftY * dt;
      if (sc.life <= 0) stage.smokeClouds.splice(i, 1);
    }
  }
  if (stage.miasmaClouds && stage.miasmaClouds.length) {
    for (let i = stage.miasmaClouds.length - 1; i >= 0; i--) {
      const mc = stage.miasmaClouds[i];
      mc.life -= dt;
      mc.tick = (mc.tick || 0) + dt;
      if (mc.tick >= 0.72) {
        mc.tick = 0;
        if (hero && hero.hp > 0 && hero.iframes <= 0 && Math.hypot(hero.x - mc.x, (hero.y - mc.y) * 1.32) <= mc.r) {
          hero.hp = Math.max(1, hero.hp - 3);
          hero.posture = Math.min(hero.maxPosture || 100, (hero.posture || 0) + 7);
        }
        for (const en of enemies || []) {
          if (!en || en.hiddenMigrated || en.animState === 'dead') continue;
          if (Math.hypot(en.x - mc.x, (en.y - mc.y) * 1.32) <= mc.r) {
            en.posture = Math.min(en.maxPosture || 60, (en.posture || 0) + (en.isBoss ? 6 : 12));
            en.hp = Math.max(1, en.hp - (en.isBoss ? 4 : 7));
          }
        }
      }
      if (mc.life <= 0) stage.miasmaClouds.splice(i, 1);
    }
  }
}

export function updateWorldStage(stage, hero, enemies, dt, {
  facts = null,
  weatherState = null,
  onEffect = null,
  onHazardHit = null,
  onNoise = null,
  obstacleTest = null,
  onDartHitEnemy = null,
  onDartLanded = null,
  onSmokeBurst = null,
  onPebbleBonkEnemy = null,
} = {}) {
  const preset = getTimePreset(stage);
  const now = performance.now() * 0.001;
  stage.windBlast = Math.max(0, stage.windBlast - dt * 2.2);
  // 连续无缝大世界实时环境态：根据主角当前坐标平滑过渡暗渠暗度与霜崖阵风！
  const curReg = hero ? resolveRegionAtPoint(hero.x, hero.y) : stage.regionDef;
  stage.regionId = curReg.id;
  stage.regionDef = curReg;
  stage.activeBiome = curReg.terrain;
  if (!stage.continentMode) {
    stage.powderFlooded = Boolean(facts && facts.has('drained_canal_gate'));
  }
  let galeBoost = 0;
  if (!stage.continentMode) {
    const targetDark = hero
      ? clamp((hero.y - 1720) / 220, 0, 1) * (hero.x > 1760 ? 0.84 : 0.78)
      : 0;
    stage.canalDarkness = lerp(stage.canalDarkness || 0, targetDark, Math.min(1, dt * 4.5));
  }

  const inFrostGaleZone = Boolean(!stage.continentMode && hero && hero.y < -740);
  if (!stage.continentMode && stage.galeState) {
    stage.galeState.active = inFrostGaleZone;
  }
  if (inFrostGaleZone && stage.galeState) {
    const gs = (curReg && curReg.galeSpec) || { period: 11.0, warnDur: 2.0, surgeDur: 3.8, forceX: -152, forceY: 20 };
    const st = stage.galeState;
    st.timer = (st.timer + dt) % gs.period;
    const warnStart = gs.period - gs.warnDur - gs.surgeDur;
    const surgeStart = gs.period - gs.surgeDur;
    if (st.timer >= surgeStart) {
      const su = clamp((st.timer - surgeStart) / Math.max(0.1, gs.surgeDur), 0, 1);
      const env = Math.sin(su * Math.PI);
      st.phase = 'surge';
      st.strength = 0.55 + 0.45 * env;
      st.forceX = gs.forceX * st.strength;
      st.forceY = gs.forceY * st.strength;
      galeBoost = 2.6 * st.strength;
    } else if (st.timer >= warnStart) {
      const wu = clamp((st.timer - warnStart) / Math.max(0.1, gs.warnDur), 0, 1);
      st.phase = 'warn';
      st.strength = 0.28 * wu;
      st.forceX = gs.forceX * 0.15 * wu;
      st.forceY = gs.forceY * 0.15 * wu;
      galeBoost = 0.85 * wu;
    } else {
      st.phase = 'calm';
      st.strength = 0;
      st.forceX = 0;
      st.forceY = 0;
    }
  }
  if (!stage.continentMode) {
    stage.windGust = preset.ambientWind * (0.85 + Math.sin(now * 1.4) * 0.22 + Math.sin(now * 3.1) * 0.12) + stage.windBlast * 1.8 + galeBoost;
  }

  // 飞沙笔丝与流云暗影
  for (const s of stage.sandStreaks) {
    s.x -= s.spd * stage.windGust * dt;
    s.y += s.spd * 0.09 * stage.windGust * dt;
    if (s.x < -90 || s.y > 1120) {
      s.x = 1680 + Math.random() * 140;
      s.y = Math.random() * 960;
    }
  }
  if (stage.cloudShadows) {
    for (const cl of stage.cloudShadows) {
      cl.x += cl.vx * stage.windGust * dt;
      cl.y += cl.vy * stage.windGust * dt;
      const cb = stage.bounds || WORLD_BOUNDS;
      if (cl.x < cb.x1 - 360) cl.x = cb.x2 + 340;
      if (cl.y > cb.y2 + 220) cl.y = cb.y1 - 180;
    }
  }

  // 残旗布幡 + 悬吊铁灯笼 + 残柱震动倒塌 + 篝火/烽燧
  const bannerWindX = -320 * stage.windGust;
  for (const pr of stage.props) {
    if (pr.type === 'banner') {
      stepBannerChain(pr.chain, pr.x, pr.y - pr.height + 10, bannerWindX, dt, pr.x * 0.01);
    } else if (pr.type === 'campfire' || pr.type === 'canal_brazier') {
      pr.pulse = (pr.pulse || 0) + dt * 6.2;
    } else if (pr.type === 'tea_shed') {
      pr.smokePhase += dt * 2.4;
      if (stage.teaNpc && stage.teaNpc.cueGestureT > 0) {
        stage.teaNpc.cueGestureT = Math.max(0, stage.teaNpc.cueGestureT - dt);
      }
    } else if (pr.type === 'afterlight_lamp') {
      const curLit = pr.litT || 0;
      const targetLit = stage.storyFlags.afterlightLit ? 1 : 0;
      if (curLit < targetLit) pr.litT = Math.min(targetLit, curLit + dt * 3.8);
      else if (curLit > targetLit) pr.litT = Math.max(targetLit, curLit - dt * 4.5);
      else pr.litT = targetLit;
    } else if (pr.type === 'beacon' && pr.lit) {
      pr.smokeT += dt;
    } else if (pr.type === 'pillar' || pr.type === 'wood_barricade' || pr.type === 'cracked_rock' || pr.type === 'dead_tree' || pr.type === 'frost_stone') {
      pr.shake = Math.max(0, (pr.shake || 0) - dt);
      if (pr.type === 'pillar' && pr.hp <= 0 && pr.collapseT < 1) {
        pr.collapseT = Math.min(1, pr.collapseT + dt * 3.4);
      }
      if (pr.type === 'dead_tree' && pr.hp <= 0 && pr.fallT < 1) {
        pr.fallT = Math.min(1, (pr.fallT || 0) + dt * 3.2);
      }
      if (pr.type === 'frost_stone') {
        pr.pulse = (pr.pulse || 0) + dt * 3.8;
        pr.cooldown = Math.max(0, (pr.cooldown || 0) - dt);
      }
    } else if (pr.type === 'spore_pod') {
      if (pr.intact === false && pr.regrows && (pr.regrowTimer || 0) > 0) {
        pr.regrowTimer = Math.max(0, pr.regrowTimer - dt);
        if (pr.regrowTimer <= 0) pr.intact = true;
      }
    } else if (pr.type === 'vine_rock') {
      if (pr.dropped && (pr.dropT || 0) < 1) {
        pr.dropT = Math.min(1, (pr.dropT || 0) + dt * 5.2);
      }
    } else if (pr.type === 'bamboo_chime') {
      pr.shake = Math.max(0, (pr.shake || 0) - dt);
    } else if (pr.type === 'sword_shrine') {
      pr.pulse = (pr.pulse || 0) + dt * 3.4;
      pr.shake = Math.max(0, (pr.shake || 0) - dt);
    } else if (pr.type === 'lantern') {
      if (pr.state === 'hanging') {
        const targetAng = -0.14 * stage.windGust + Math.sin(now * 2.4 + pr.x) * 0.12 * stage.windGust;
        pr.swing = lerp(pr.swing, targetAng, Math.min(1, dt * 4));
      } else if (pr.state === 'falling') {
        pr.vy += 1180 * dt;
        pr.curY += pr.vy * dt;
        if (pr.curY >= pr.y) {
          pr.curY = pr.y;
          pr.state = 'smashed';
          spawnShatterBits(stage, pr.x, pr.y - 8, '#36261d', 10);
          igniteFireAt(stage, pr.x, pr.y, 88, enemies, { onEffect, onHazardHit });
        }
      }
    }
    // 绕背自动半透：主角走入茶棚/牌坊/烽燧台后侧遮挡区时，屋顶/横梁丝滑褪至 0.36，永不丢失角色视野
    if (pr.occluderBox && hero) {
      const b = pr.occluderBox;
      const sortCut = pr.occluderSortY ?? pr.sortY ?? pr.y;
      const heroBehind = hero.y < sortCut;
      const inBox = hero.x >= b.x1 && hero.x <= b.x2
        && ((hero.y >= b.y1 && hero.y <= b.y2) || (hero.y - 52 >= b.y1 && hero.y - 52 <= b.y2));
      const targetAlpha = (heroBehind && inBox) ? 0.36 : 1.0;
      pr.roofAlpha = lerp(pr.roofAlpha ?? 1.0, targetAlpha, Math.min(1, dt * 10));
    }
  }

  // 黑火油池减速判定
  for (let i = stage.oilPools.length - 1; i >= 0; i--) {
    const pool = stage.oilPools[i];
    pool.life -= dt;
    if (!pool.burning) {
      for (const en of enemies) {
        if (en.animState === 'dead') continue;
        if (Math.hypot(en.x - pool.x, (en.y - pool.y) * 1.6) <= pool.r) {
          en.oiledTimer = Math.max(en.oiledTimer || 0, 1.4);
        }
      }
    }
    if (pool.life <= 0) stage.oilPools.splice(i, 1);
  }

  // 赤墨烈焰持续灼烧 + 阶段三水墨化学（雨灭火化雾 + 顺风烧荒连焰！）
  const wRain = weatherState ? (weatherState.rainIntensity || 0) : 0;
  const wWindSpd = weatherState ? (weatherState.windSpeed || stage.windGust || 1.0) : clamp(stage.windGust, 0.5, 2.5);
  const wDirX = weatherState ? weatherState.windDirX : -1;
  const wDirY = weatherState ? weatherState.windDirY : 0;
  const fireDecayMul = wRain >= 0.35 ? (1.0 + wRain * 3.6) : (wWindSpd > 1.45 ? 0.82 : 1.0);
  const windShiftX = wDirX * 36 * clamp(wWindSpd, 0.5, 2.6);
  const windShiftY = wDirY * 26 * clamp(wWindSpd, 0.5, 2.6);
  const reedSpreadPad = wRain >= 0.40 ? 0 : (44 + Math.max(0, wWindSpd - 1.0) * 34);
  for (let i = stage.fireZones.length - 1; i >= 0; i--) {
    const fz = stage.fireZones[i];
    fz.life -= dt * fireDecayMul;
    fz.tick += dt;
    if (fz.tick >= 0.45) {
      fz.tick = 0;
      for (const en of enemies) {
        if (en.animState === 'dead') continue;
        if (Math.hypot(en.x - fz.x, (en.y - fz.y) * 1.6) <= fz.r + 12) {
          en.burnTimer = Math.max(en.burnTimer || 0, wRain >= 0.45 ? 0.9 : 2.2);
        }
      }
      if (reedSpreadPad > 0) {
        for (const rd of stage.reeds) {
          if (rd.cut) continue;
          if (Math.hypot(rd.x - (fz.x + windShiftX), (rd.y - (fz.y + windShiftY)) * 1.25) <= fz.r + reedSpreadPad) {
            rd.cut = true;
            spawnShatterBits(stage, rd.x, rd.y - 14, '#d95826', 6);
            if (stage.fireZones.length < 11) {
              stage.fireZones.push({ x: rd.x, y: rd.y, r: 62, life: 4.0, maxLife: 4.0, tick: 0, fromReed: true });
              onEffect?.({ type: 'reed_fire_spread', x: rd.x, y: rd.y, r: 62 });
            }
          }
        }
      }
      for (const pr of stage.props) {
        if (pr.type === 'sword_shrine' && !pr.solved && pr.trialType === 'fire_wind') {
          if (Math.hypot(pr.x - fz.x, (pr.y - fz.y) * 1.3) <= fz.r + 58) {
            pr.solved = true;
            pr.shake = 0.36;
            spawnShatterBits(stage, pr.x, pr.y - 32, '#ffe498', 16);
            onEffect?.({ type: 'shrine_solved', shrine: pr, x: pr.x, y: pr.y, shake: 12, hitstop: 0.06 });
          }
        }
      }
    }
    if (fz.life <= 0) {
      if (wRain >= 0.38 && stage.steamClouds) {
        stage.steamClouds.push({ x: fz.x, y: fz.y, r: Math.max(68, fz.r * 1.05), life: 4.8, maxLife: 4.8 });
        if (stage.steamClouds.length > 10) stage.steamClouds.shift();
      }
      stage.fireZones.splice(i, 1);
    }
  }

  // 掉落回血葫芦物理与自动拾取
  for (let i = stage.pickups.length - 1; i >= 0; i--) {
    const pk = stage.pickups[i];
    pk.life -= dt;
    pk.x += pk.vx * dt;
    pk.y += pk.vy * dt;
    pk.vy += 880 * dt;
    if (pk.y > pk.groundY) {
      pk.y = pk.groundY;
      pk.vy *= -0.35;
      pk.vx *= 0.65;
    }
    if (Math.hypot(hero.x - pk.x, (hero.y - pk.y) * 1.4) <= 44 && hero.hp > 0) {
      const heal = Math.min(hero.maxHp - hero.hp, 38);
      hero.hp = Math.min(hero.maxHp, hero.hp + 38);
      hero.gourds = Math.min(3, (hero.gourds || 0) + (heal < 12 ? 1 : 0));
      onEffect?.({ type: 'gourd_pickup', x: hero.x, y: hero.y - 96, heal });
      stage.pickups.splice(i, 1);
      continue;
    }
    if (pk.life <= 0) stage.pickups.splice(i, 1);
  }

  // 据点战鼓动态擂鼓光环：附近战事起且战鼓未碎时每 6.8s 擂鼓助威（提升敌兵移速与攻频；劈碎战鼓可瞬间逆转！）
  for (let i = 0; i < (stage.props || []).length; i++) {
    const pr = stage.props[i];
    if (pr.type !== 'war_drum') continue;
    if ((pr._pulseFlash || 0) > 0) pr._pulseFlash = Math.max(0, pr._pulseFlash - dt);
    if ((pr.hp ?? 24) <= 0) continue;
    if (hero && Math.hypot(pr.x - hero.x, pr.y - hero.y) > 1050) continue;
    let hasCombatNear = false;
    for (let eIdx = 0; eIdx < (enemies || []).length; eIdx++) {
      const en = enemies[eIdx];
      if (!en || en.hiddenMigrated || en.animState === 'dead' || en.standDown || en.alertState !== 'combat') continue;
      if (Math.hypot(en.x - pr.x, en.y - pr.y) <= 560) {
        hasCombatNear = true;
        break;
      }
    }
    if (!hasCombatNear) {
      pr._pulseCd = 2.0;
      continue;
    }
    pr._pulseCd = (pr._pulseCd ?? 2.0) - dt;
    if (pr._pulseCd <= 0) {
      pr._pulseCd = 6.8;
      pr._pulseFlash = 0.72;
      for (let eIdx = 0; eIdx < (enemies || []).length; eIdx++) {
        const en = enemies[eIdx];
        if (!en || en.hiddenMigrated || en.animState === 'dead' || en.standDown) continue;
        if (Math.hypot(en.x - pr.x, en.y - pr.y) <= 580) {
          en.drumBuffTimer = Math.max(en.drumBuffTimer || 0, 5.2);
        }
      }
      onEffect?.({ type: 'war_drum_pulse', x: pr.x, y: pr.y - 28, drum: pr });
    }
  }

  // 统一更新三类武侠暗器（飞石/玄铁飞镖/墨烟丸）、声波纹与墨烟团
  updateHiddenWeaponProjectiles(stage, enemies, dt, {
    hero,
    bounds: stage.bounds || WORLD_BOUNDS,
    props: stage.props,
    obstacleTest,
    weatherState,
    onEffect,
    onHazardHit,
    onNoise,
    onDartHitEnemy,
    onDartLanded,
    onSmokeBurst,
    onPebbleBonkEnemy,
  });

  // 飞行羽箭物理与场景掩体/机关交互（阶段三：强风影响箭矢航速与偏转，暴雨浇灭空中火箭！）
  const arrWindAcc = weatherState && weatherState.windSpeed > 1.20 ? (weatherState.windSpeed - 1.05) * 190 : 0;
  const arrWindX = weatherState ? weatherState.windDirX * arrWindAcc : 0;
  const arrWindY = weatherState ? weatherState.windDirY * arrWindAcc * 0.72 : 0;
  for (let i = stage.arrows.length - 1; i >= 0; i--) {
    const ar = stage.arrows[i];
    ar.life -= dt;
    if (wRain >= 0.55 && ar.fiery) ar.fiery = false;
    if (arrWindAcc > 0) {
      ar.vx += arrWindX * dt;
      ar.vy += arrWindY * dt;
    }
    ar.x += ar.vx * dt;
    ar.y += ar.vy * dt;
    const ab = stage.bounds || WORLD_BOUNDS;
    ar.groundY = clamp(ar.groundY + ar.vy * dt, ab.y1, ab.y2);
    ar.trail.push({ x: ar.x, y: ar.y });
    if (ar.trail.length > 8) ar.trail.shift();

    let deadArrow = ar.life <= 0
      || ar.x < ab.x1 - 40 || ar.x > ab.x2 + 40
      || ar.groundY < ab.y1 - 30 || ar.groundY > ab.y2 + 30;

    // 残柱可实打实挡住弓手羽箭（掩体博弈！）
    if (!deadArrow) {
      for (const pr of stage.props) {
        if (pr.type === 'pillar' && pr.hp > 0) {
          if (Math.abs(ar.x - pr.x) <= 22 && Math.abs(ar.groundY - pr.y) <= 42 && ar.y >= pr.y - 118 && ar.y <= pr.y) {
            deadArrow = true;
            spawnShatterBits(stage, ar.x, ar.y, '#6d5c48', 5);
            onEffect?.({ type: 'arrow_hit_stone', x: ar.x, y: ar.y });
            break;
          }
        }
        if (pr.type === 'cover_wall') {
          if (ar.x >= pr.x1 - 6 && ar.x <= pr.x2 + 6 && Math.abs(ar.groundY - pr.y) <= 16 && ar.y >= pr.y - pr.h - 24) {
            deadArrow = true;
            spawnShatterBits(stage, ar.x, ar.y, '#6d5c48', 4);
            onEffect?.({ type: 'arrow_hit_stone', x: ar.x, y: ar.y });
            break;
          }
        }
        if (pr.type === 'desert_rock' && (pr.rx || 32) >= 32) {
          const rx = (pr.rx || 36) * 0.92;
          const ry = (pr.ry || 18) * 1.1;
          if (Math.hypot((ar.x - pr.x) / rx, (ar.groundY - pr.y) / ry) <= 1.0 && ar.y >= pr.y - (pr.h || 28) - 24) {
            deadArrow = true;
            spawnShatterBits(stage, ar.x, ar.y, '#6d5c48', 5);
            onEffect?.({ type: 'arrow_hit_stone', x: ar.x, y: ar.y });
            break;
          }
        }
        if (pr.type === 'oil_jar' && pr.intact && Math.abs(ar.x - pr.x) <= 20 && Math.abs(ar.groundY - pr.y) <= 38) {
          pr.intact = false;
          deadArrow = true;
          spawnShatterBits(stage, pr.x, pr.y - 16, '#221c18', 10);
          onEffect?.({ type: 'pot_break', x: pr.x, y: pr.y - 16 });
          if (ar.fiery || ar.reflected) {
            igniteFireAt(stage, pr.x, pr.y, 96, enemies, { onEffect, onHazardHit });
          } else {
            stage.oilPools.push({ x: pr.x, y: pr.y, r: 76, life: 14, maxLife: 14, burning: false });
            onEffect?.({ type: 'oil_spill', x: pr.x, y: pr.y });
          }
          break;
        }
        if (pr.type === 'wine_jar' && pr.intact && Math.abs(ar.x - pr.x) <= 18 && Math.abs(ar.groundY - pr.y) <= 36) {
          pr.intact = false;
          deadArrow = true;
          spawnShatterBits(stage, pr.x, pr.y - 14, '#7d4d32', 8);
          onEffect?.({ type: 'pot_break', x: pr.x, y: pr.y - 14 });
          if (pr.hasGourd) {
            stage.pickups.push({ x: pr.x, y: pr.y - 16, groundY: pr.y + 2, vx: Math.sign(ar.vx) * 65, vy: -165, kind: 'gourd', life: 24 });
          }
          break;
        }
      }
    }

    // 火箭掠过地上油池时也能瞬间引爆！
    if (!deadArrow && ar.fiery) {
      for (const pool of stage.oilPools) {
        if (!pool.burning && Math.abs(ar.x - pool.x) <= pool.r * 0.85 && Math.abs(ar.groundY - pool.y) <= 34) {
          pool.burning = true;
          pool.life = Math.min(pool.life, 0.25);
          igniteFireAt(stage, pool.x, pool.y, pool.r * 1.15, enemies, { onEffect, onHazardHit });
        }
      }
    }

    if (deadArrow) stage.arrows.splice(i, 1);
  }

  // 碎叶与陶片
  for (let i = stage.cutLeaves.length - 1; i >= 0; i--) {
    const lf = stage.cutLeaves[i];
    lf.life -= dt;
    lf.x += (lf.vx - 85 * stage.windGust) * dt;
    lf.y += lf.vy * dt;
    lf.vy += 460 * dt;
    lf.rot += lf.vrot * dt;
    if (lf.life <= 0) stage.cutLeaves.splice(i, 1);
  }

  if (stage.waterRipples) {
    for (let i = stage.waterRipples.length - 1; i >= 0; i--) {
      const wrp = stage.waterRipples[i];
      wrp.life -= dt;
      const u = 1 - clamp(wrp.life / wrp.maxLife, 0, 1);
      wrp.r = 5 + u * wrp.maxR;
      if (wrp.life <= 0) stage.waterRipples.splice(i, 1);
    }
  }
  if (stage.hooks) {
    for (let i = stage.hooks.length - 1; i >= 0; i--) {
      const hk = stage.hooks[i];
      hk.life -= dt;
      if (!hk.owner || hk.owner.animState === 'dead') {
        stage.hooks.splice(i, 1);
        continue;
      }
      const ox = hk.owner.x, oy = hk.owner.y - 62;
      if (hk.state === 'out') {
        hk.x += hk.vx * dt;
        hk.y += hk.vy * dt;
        if (Math.hypot(hk.x - ox, hk.y - oy) >= hk.maxDist || hk.life < 0.72) {
          hk.state = 'retract';
        }
      } else {
        const rdx = ox - hk.x, rdy = oy - hk.y;
        const rd = Math.hypot(rdx, rdy) || 1;
        hk.x += (rdx / rd) * 760 * dt;
        hk.y += (rdy / rd) * 760 * dt;
        if (rd < 24) hk.life = 0;
      }
      if (hk.life <= 0) stage.hooks.splice(i, 1);
    }
  }

  if (stage.hazardStrikes && stage.hazardStrikes.length) {
    for (let i = stage.hazardStrikes.length - 1; i >= 0; i--) {
      const hz = stage.hazardStrikes[i];
      hz.timer -= dt;
      if (hz.timer <= 0) {
        stage.hazardStrikes.splice(i, 1);
        onEffect?.({
          type: 'hazard_strike_detonate',
          x: hz.x, y: hz.y,
          radius: hz.radius,
          slashLen: hz.slashLen || null,
          dmg: hz.dmg,
          postureDmg: hz.postureDmg,
          style: hz.style,
          angle: hz.angle,
        });
      }
    }
  }

  if (stage.bombs) {
    const bb = stage.bounds || WORLD_BOUNDS;
    for (let i = stage.bombs.length - 1; i >= 0; i--) {
      const bm = stage.bombs[i];
      bm.fuse -= dt;
      bm.x = clamp(bm.x + bm.vx * dt, bb.x1 + 14, bb.x2 - 14);
      bm.y = clamp(bm.y + bm.vy * dt, bb.y1 + 14, bb.y2 - 14);
      bm.z += bm.vz * dt;
      bm.vz -= 780 * dt;
      if (bm.z <= 0) {
        bm.z = 0;
        bm.vz = Math.abs(bm.vz) > 120 ? -bm.vz * 0.32 : 0;
        bm.vx *= Math.pow(0.06, dt);
        bm.vy *= Math.pow(0.06, dt);
      }
      let detonateNow = bm.fuse <= 0;
      if (!detonateNow && bm.batted && bm.team === 'hero') {
        for (const en of enemies) {
          if (en.animState === 'dead') continue;
          if (Math.hypot(en.x - bm.x, (en.y - bm.y) * 1.25) <= 52) {
            detonateNow = true;
            break;
          }
        }
      }
      if (detonateNow) {
        stage.bombs.splice(i, 1);
        const blastR = bm.blastRadius || (bm.batted ? 114 : 92);
        const dmgMult = bm.dmgMult || 1.0;
        const postureMult = bm.batted && dmgMult > 1 ? 1.55 : 1.0;
        igniteFireAt(stage, bm.x, bm.y, blastR, enemies, {
          onEffect,
          onHazardHit,
          dmgMult,
          postureMult,
          label: bm.batted && dmgMult > 1 ? '震甲焚雷!' : '火油爆燃!',
        });
        if (!bm.batted && hero && hero.hp > 0 && hero.iframes <= 0) {
          if (Math.hypot(hero.x - bm.x, (hero.y - bm.y) * 1.35) <= 92) {
            onEffect?.({ type: 'bomb_hit_hero', x: bm.x, y: bm.y, dmg: 18 });
          }
        }
      }
    }
  }

  if (stage.swordWaves) {
    const wb = stage.bounds || WORLD_BOUNDS;
    for (let i = stage.swordWaves.length - 1; i >= 0; i--) {
      const sw = stage.swordWaves[i];
      sw.life -= dt;
      // M3 对波反抽追踪：完美弹反后的风刃自动微幅制导回原施放 Boss，形成高爽感对波反馈！
      if (sw.reflected && sw.team === 'hero' && sw.owner && sw.owner.animState !== 'dead' && sw.owner.animState !== 'mercy_kneel') {
        const dx = sw.owner.x - sw.x;
        const dy = sw.owner.y - sw.groundY;
        const d = Math.hypot(dx, dy) || 1;
        const spd = Math.max(660, Math.hypot(sw.vx, sw.vy));
        const tgtVx = (dx / d) * spd;
        const tgtVy = (dy / d) * spd;
        const blend = Math.min(1, dt * 11.5);
        sw.vx += (tgtVx - sw.vx) * blend;
        sw.vy += (tgtVy - sw.vy) * blend;
        sw.angle = Math.atan2(sw.vy, sw.vx);
      }
      const stepDist = Math.hypot(sw.vx, sw.vy) * dt;
      sw.x += sw.vx * dt;
      sw.y += sw.vy * dt;
      sw.groundY += sw.vy * dt;
      if (sw.frost) {
        sw.iceSampleDist = (sw.iceSampleDist || 0) + stepDist;
        if (sw.iceSampleDist >= 42) {
          sw.iceSampleDist = 0;
          spawnTempIceAt(stage, sw.x, sw.groundY, enemies, { rx: 62, ry: 40, onEffect });
        }
      }
      if (sw.life <= 0 || sw.x < wb.x1 - 50 || sw.x > wb.x2 + 50 || sw.groundY < wb.y1 - 40 || sw.groundY > wb.y2 + 40) {
        stage.swordWaves.splice(i, 1);
      }
    }
  }

  if (stage.tempIcePatches && stage.tempIcePatches.length) {
    for (let i = stage.tempIcePatches.length - 1; i >= 0; i--) {
      stage.tempIcePatches[i].life -= dt;
      if (stage.tempIcePatches[i].life <= 0) stage.tempIcePatches.splice(i, 1);
    }
  }
  if (stage.steamClouds && stage.steamClouds.length) {
    for (let i = stage.steamClouds.length - 1; i >= 0; i--) {
      stage.steamClouds[i].life -= dt;
      if (stage.steamClouds[i].life <= 0) stage.steamClouds.splice(i, 1);
    }
  }

  const actors = [hero, ...enemies];
  // 朔风物理重构：彻底取消直接改写角色坐标造成的“原地吹着滑步”，仅偏折空中箭矢；
  // 角色的逆风步阻、顺风借势与扎马顶风姿态交由 skeletonRig 结合步态自然解算！
  if (stage.galeState && stage.galeState.active && stage.galeState.phase === 'surge') {
    const fxGale = stage.galeState.forceX;
    const fyGale = stage.galeState.forceY;
    for (const ar of stage.arrows) {
      ar.vx += fxGale * 1.15 * dt;
      ar.vy += fyGale * 0.85 * dt;
    }
  }
  if (!stage.continentMode) {
    for (const act of actors) {
      if (!act || act.animState === 'dead') continue;
      const inWater = isActorInWater(stage, act.x, act.y, act.elevation || 0);
      act.inWater = inWater;
      act.onIce = isActorOnIce(stage, act.x, act.y);
      if (inWater) {
        if (act.burnTimer > 0) act.burnTimer = Math.max(0, act.burnTimer - dt * 3.5);
        const spd = Math.hypot(act.vx || 0, act.vy || 0);
        act._waterStepCd = Math.max(0, (act._waterStepCd || 0) - dt);
        if (spd > 42 && act._waterStepCd <= 0) {
          act._waterStepCd = spd > 240 ? 0.16 : 0.30;
          spawnWaterRipple(stage, act.x, act.y + 1, { subtle: false, maxR: spd > 240 ? 42 : 28 });
        }
      }
    }
  }

  // 大漠流沙旋涡（重甲兵深陷破防）
  if (stage.quicksands && stage.quicksands.length) {
    for (const qs of stage.quicksands) {
      for (const act of actors) {
        if (!act || act.animState === 'dead' || getActorTerrainZ(act) > 0.35 || act.airborne || act.ziplineRide || act.rappelRide) continue;
        const nx = (act.x - qs.x) / qs.rx;
        const ny = (act.y - qs.y) / qs.ry;
        const dSq = nx * nx + ny * ny;
        if (dSq < 1.0) {
          const pull = (1 - dSq) * 0.24 * dt;
          act.x += (qs.x - act.x) * pull;
          act.y += (qs.y - act.y) * pull;
          if (act !== hero && act.profile && act.profile.armorType === 'heavy') {
            act.oiledTimer = Math.max(act.oiledTimer || 0, 1.2);
            act.quicksandMired = 0.4;
            if (act.ai) act.ai.guardTimer = 0;
            act.vx *= Math.pow(0.08, dt);
            act.vy *= Math.pow(0.08, dt);
          }
        }
      }
    }
  }

  // 霜崖严寒侵体
  if (hero && hero.hp > 0) {
    hero.warmthTimer = Math.max(0, (hero.warmthTimer || 0) - dt);
    let warm = (hero.warmthTimer || 0) > 0
      || Boolean(hero.inscriptions && (hero.inscriptions.calmTea || hero.inscriptions.fireBlade));
    if (!warm && inFrostGaleZone) {
      warm = stage.fireZones.some((fz) => Math.hypot(hero.x - fz.x, hero.y - fz.y) <= fz.r + 135)
        || stage.props.some((pr) => (pr.type === 'campfire' || pr.type === 'canal_brazier') && pr.lit && Math.hypot(hero.x - pr.x, hero.y - pr.y) <= 175);
    }
    if (inFrostGaleZone && !warm) {
      hero.coldExposure = clamp((hero.coldExposure || 0) + dt * 0.085, 0, 1);
    } else {
      hero.coldExposure = Math.max(0, (hero.coldExposure || 0) - dt * 0.45);
    }
  }

  if (!stage.continentMode) {
    resolveElevationAndChasms(stage, hero, enemies, facts, { onEffect, onHazardHit });
    resolveFootprintCollisions(stage, actors, { hero, onEffect });
  }
}

