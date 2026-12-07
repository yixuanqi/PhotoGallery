import {
  drawCalligraphicRibbon,
  drawCastInkShadow,
  drawDelayedHazardStrike,
  drawInkSilhouetteSheet,
  drawWallCastShadow,
  INK,
} from './brushEngine.js';
import { clamp, lerp } from './combatActions.js';
import { BLADE_SCARS, isTravelerPresent } from './worldFacts.js';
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
import { createAct1TerrainEngine } from './terrainEngine.js';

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
  if (pr.type === 'grapple_post') {
    return {
      heightClass: 'solid',
      sortY: y + 2,
      footprints: [{ kind: 'ellipse', cx: x, cy: y, rx: 10, ry: 6 }],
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

/** 统一 3/4 地面脚印碰撞解算：支持椭圆与圆角矩形双向顺滑贴墙滑行，绝不卡死或抖动 */
export function resolveFootprintCollisions(stage, actors) {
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
        // 真 Z 轴跳跃凌空翻越：腾空高度超过 24px 时可直接飞越矮垣与低矮路障！
        const actAirH = (act.z || 0) - ((act.elevation || 0) * 32);
        if ((pr.type === 'cover_wall' || pr.type === 'wood_barricade') && actAirH > 24) continue;
        // 赴茶棚落座的幸存者在落座阶段豁免矮桌微碰，避免被推离木凳
        const skipAfterlightTable = Boolean(
          pr.type === 'afterlight_lamp'
          && (act.afterlightState === 'settling' || act.afterlightState === 'resting'),
        );
        for (const fp of fps) {
          if (skipAfterlightTable && fp.tag === 'afterlight_table') continue;
          if (fp.kind === 'ellipse') {
            const erx = fp.rx + padX;
            const ery = fp.ry + padY;
            const dx = act.x - fp.cx;
            const dyScaled = (act.y - fp.cy) * (erx / ery);
            const d = Math.hypot(dx, dyScaled);
            if (d < erx) {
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
              const push = padX - d;
              act.x += (dx / d) * push;
              act.y += ((dy * sy) / d) * (push / sy);
            } else if (d <= 0.0001) {
              // 角色中心进入矩形内部时沿最小穿透轴推出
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
    // 6. 风化夯土残柱（南北错落拉开演武坪与院落立体空间，可挡位、重劈 2 次震塌砸晕近身敌兵！）
    { type: 'pillar', id: 'pil_1', x: 1185, y: 432, hp: 2, maxHp: 2, shake: 0, collapseT: 0, collapseDir: 1 },
    { type: 'pillar', id: 'pil_2', x: 1410, y: 565, hp: 2, maxHp: 2, shake: 0, collapseT: 0, collapseDir: 1 },
    { type: 'pillar', id: 'pil_3', x: 1930, y: 406, hp: 2, maxHp: 2, shake: 0, collapseT: 0, collapseDir: 1 },
    { type: 'pillar', id: 'pil_4', x: 2245, y: 604, hp: 2, maxHp: 2, shake: 0, collapseT: 0, collapseDir: -1 },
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
    pebbles: [],      // { x, y, z, vx, vy, vz, life }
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
    if (x >= wz.x1 && x <= wz.x2 && y >= wz.y1 && y <= wz.y2) return true;
  }
  return false;
}

export function isActorOnIce(stage, x, y) {
  if (isPointOnTempIce(stage, x, y)) return true;
  const zones = (stage && stage.iceZones) || SEAMLESS_ICE_ZONES;
  for (const iz of zones) {
    if (x >= iz.x1 && x <= iz.x2 && y >= iz.y1 && y <= iz.y2) return true;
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

function findPlateauAt(stage, x, y, pad = 0) {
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
function sampleChasmCrossSection(ch, mainCoord) {
  const cw = ch.x2 - ch.x1;
  const chH = ch.y2 - ch.y1;
  const isVert = chH >= cw;
  const seed = ch.x1 * 0.17 + ch.y1 * 0.23;
  const lo = isVert ? ch.y1 : ch.x1;
  const hi = isVert ? ch.y2 : ch.x2;
  const span = Math.max(1, hi - lo);
  const u = clamp((mainCoord - lo) / span, 0, 1);

  const smoothEnd = (t) => {
    const k = clamp(t / 0.16, 0, 1);
    return k * k * (3 - 2 * k);
  };
  let widthScale = 1.0;
  if (ch.taperTop) widthScale *= lerp(0.18, 1.0, smoothEnd(u));
  if (ch.taperBottom) widthScale *= lerp(0.18, 1.0, smoothEnd(1 - u));

  const centerBase = isVert ? ((ch.x1 + ch.x2) * 0.5) : ((ch.y1 + ch.y2) * 0.5);
  const halfBase = (isVert ? cw : chH) * 0.5;
  const bend = (Math.sin(mainCoord * 0.012 + seed) * 10.5 + Math.cos(mainCoord * 0.025 + seed * 1.6) * 4.5) * widthScale;
  const jitterA = Math.sin(mainCoord * 0.058 + seed * 2.1) * 4.2 * widthScale;
  const jitterB = Math.cos(mainCoord * 0.063 + seed * 3.3) * 4.2 * widthScale;
  const c = centerBase + bend;
  const hw = Math.max(8, halfBase * widthScale);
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

/** 解算立体高台、阶梯与断崖深渊（支持崖边稳驻防误摔、轻功飞越、倒木独木桥与击退敌兵坠崖绝杀！） */
export function resolveElevationAndChasms(stage, hero, enemies, facts, { onEffect = null, onHazardHit = null } = {}) {
  const actors = [hero, ...enemies];
  const padX = 12, padY = 8;

  for (const act of actors) {
    if (!act || act.animState === 'dead') continue;
    const isHero = act === hero;
    const onStairs = isInStairZone(stage, act.x, act.y);
    const isDashing = act.animState === 'dash' || Boolean(act.combat && act.combat.activeMove && act.combat.activeMove.isIaido);
    const curElev = act.elevation || 0;

    // 1. 高台碰撞与升降解算 + 第 1 幕下沉干涸河床真实高度场同步！
    const insidePlat = findPlateauAt(stage, act.x, act.y, 0);
    const riverbedDip = (curElev === 0 && stage.act1Terrain)
      ? stage.act1Terrain.getVisualElevation(act.x, act.y)
      : 0;
    if (curElev === 0) {
      if (insidePlat) {
        const jumpedHighEnough = isHero && (act.z || 0) >= 20;
        if (onStairs || isDashing || jumpedHighEnough) {
          act.elevation = 1;
          if (isHero) {
            act.groundZ = 32;
            act.z = Math.max(act.z || 0, 32);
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
        if (isHero) {
          act.groundZ = riverbedDip;
          if (!act.airborne) {
            act.z = lerp(act.z || 0, riverbedDip, 0.35);
            act.elevVisual = act.z;
          }
        } else {
          act.elevVisual = lerp(act.elevVisual || 0, riverbedDip, 0.25);
        }
      }
    } else if (!insidePlat) {
      // 从高台边缘迈出：保留当前真实空中高度 z=32 进入抛物线腾空（可随时按 J 触发天降坠星劈！）
      act.elevation = 0;
      if (isHero) {
        act.groundZ = 0;
        if (!onStairs) {
          act.z = Math.max(act.z || 32, 32);
          act.vz = Math.max(act.vz || 0, 92);
          act.airborne = true;
          act.jumpPeakZ = Math.max(act.jumpPeakZ || act.z, act.z);
        } else {
          act.z = 0;
          act.vz = 0;
          act.airborne = false;
        }
      } else if (!onStairs) {
        onEffect?.({ type: 'ledge_drop', x: act.x, y: act.y });
      }
    }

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

/** 副手墨铁飞爪智能锚点/敌兵搜索（G / H） */
export function findGrappleTarget(stage, hero, enemies = [], facts = null) {
  if (!stage || !hero) return null;
  const fAng = typeof hero.facing === 'number' ? hero.facing : (hero.faceSign === 1 ? 0 : Math.PI);
  const fDx = Math.cos(fAng);
  const fDy = Math.sin(fAng);
  let best = null;
  let bestScore = -1e9;
  const evalCandidate = (cand, maxDist, bonus = 0) => {
    const dx = cand.tx - hero.x;
    const dy = cand.ty - hero.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 42 || dist > maxDist) return;
    const dot = (dx / dist) * fDx + (dy / dist) * fDy;
    if (dot < -0.18) return;
    const score = dot * 220 - dist * 0.36 + bonus;
    if (score > bestScore) { bestScore = score; best = { ...cand, dist }; }
  };
  for (const zip of stage.ziplines || []) {
    if (zip.requiresFact && (!facts || !facts.has(zip.requiresFact))) continue;
    evalCandidate({ kind: 'zipline', zip, u: 0, dir: 1, tx: zip.x1, ty: zip.y1, targetElev: zip.elev1 || 0 }, 390, 55);
    evalCandidate({ kind: 'zipline', zip, u: 1, dir: -1, tx: zip.x2, ty: zip.y2, targetElev: zip.elev2 || 0 }, 390, 55);
  }
  for (const pr of stage.props || []) {
    if (pr.type === 'grapple_post') {
      const elev = pr.targetElev != null ? pr.targetElev : (findPlateauAt(stage, pr.x, pr.y, 12) ? 1 : 0);
      evalCandidate({ kind: 'anchor', prop: pr, tx: pr.x, ty: pr.y, targetElev: elev }, 435, 68);
    } else if (pr.type === 'zipline_post') {
      const elev = findPlateauAt(stage, pr.x, pr.y, 12) ? 1 : 0;
      evalCandidate({ kind: 'anchor', prop: pr, tx: pr.x, ty: pr.y, targetElev: elev }, 410, 38);
    } else if ((pr.type === 'dead_tree' && (pr.hp ?? 2) > 0) || (pr.type === 'pillar' && pr.hp > 0)) {
      const elev = findPlateauAt(stage, pr.x, pr.y, 10) ? 1 : 0;
      evalCandidate({ kind: 'anchor', prop: pr, tx: pr.x - Math.sign(pr.x - hero.x || 1) * 26, ty: pr.y + 6, targetElev: elev }, 380, 12);
    } else if (pr.type === 'lantern' && pr.state === 'hanging') {
      evalCandidate({ kind: 'anchor', prop: pr, tx: pr.x - 40, ty: pr.y, targetElev: 0 }, 380, 6);
    }
  }
  for (const en of enemies || []) {
    if (!en || en.animState === 'dead' || en.standDown || en.animState === 'mercy_kneel') continue;
    evalCandidate({ kind: 'enemy', enemy: en, tx: en.x, ty: en.y, targetElev: en.elevation || 0 }, 395, 42);
  }
  return best;
}

export function spawnHazardStrike(stage, {
  x, y, radius = 74, delay = 0.85, dmg = 18, postureDmg = 26, style = 'cleft', angle = 0,
}) {
  if (!stage || !stage.hazardStrikes) return;
  stage.hazardStrikes.push({
    x, y, radius, delay, timer: delay, dmg, postureDmg, style, angle,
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
    iceSampleDist: 44,
    life,
    maxLife: life,
  });
  if (stage.swordWaves.length > 14) stage.swordWaves.shift();
}

/** 判断角色是否藏身于未斩断的高密芦苇丛或冰火蒸腾浓雾中 */
export function isActorInReedCover(stage, x, y) {
  if (stage && stage.steamClouds) {
    for (const sc of stage.steamClouds) {
      if (sc.life > 0.2 && Math.hypot(x - sc.x, (y - sc.y) * 1.35) <= sc.r) return true;
    }
  }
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

/** C 键抛石声东击西：沿当前朝向抛出一颗小石子，落地发出脆响与水墨声波纹引敌探查 */
export function throwDistractionPebble(stage, hero, { onEffect = null } = {}) {
  const f = hero.faceSign || 1;
  stage.pebbles.push({
    x: hero.x + f * 18,
    y: hero.y - 2,
    z: 64,
    vx: f * 355,
    vy: 0,
    vz: 145,
    bounces: 0,
    life: 2.2,
  });
  hero.throwAnimTimer = 0.24;
  onEffect?.({ type: 'pebble_throw', x: hero.x + f * 18, y: hero.y - 64 });
}

/** 弓手放箭：生成一支具备飞行轨迹与弹反属性的实体羽箭 */
export function spawnEnemyArrow(stage, {
  owner, x, y, targetX, targetY, speed = 760, dmg = 14, postureDmg = 16, fiery = false,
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
    reflected: false,
    life: 2.0,
    trail: [{ x, y }],
  });
  if (stage.arrows.length > 24) stage.arrows.shift();
}

/** 引燃某点附近的油渍并生成赤墨烈焰区（支持连锁爆燃 + 水火相激化生隐身浓雾！） */
export function igniteFireAt(stage, x, y, r, enemies, { onEffect = null, onHazardHit = null } = {}) {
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
          stage.fireZones.push({ x: fx, y: midY, r: 74, life: 6.2, maxLife: 6.2, tick: 0 });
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
        dmg: en.archetype === 'raider' ? 44 : 38,
        postureDmg: 52,
        knockX: kDir * 240,
        ignite: true,
        label: '火油爆燃!',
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
export function updateWorldStage(stage, hero, enemies, dt, { facts = null, onEffect = null, onHazardHit = null, onNoise = null } = {}) {
  const preset = getTimePreset(stage);
  const now = performance.now() * 0.001;
  stage.windBlast = Math.max(0, stage.windBlast - dt * 2.2);
  // 连续无缝大世界实时环境态：根据主角当前坐标平滑过渡暗渠暗度与霜崖阵风！
  const curReg = hero ? resolveRegionAtPoint(hero.x, hero.y) : stage.regionDef;
  stage.regionId = curReg.id;
  stage.regionDef = curReg;
  stage.activeBiome = curReg.terrain;
  stage.powderFlooded = Boolean(facts && facts.has('drained_canal_gate'));
  const targetDark = hero
    ? clamp((hero.y - 1720) / 220, 0, 1) * (hero.x > 1760 ? 0.84 : 0.78)
    : 0;
  stage.canalDarkness = lerp(stage.canalDarkness || 0, targetDark, Math.min(1, dt * 4.5));

  let galeBoost = 0;
  const inFrostGaleZone = Boolean(hero && hero.y < -740);
  if (stage.galeState) {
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
  stage.windGust = preset.ambientWind * (0.85 + Math.sin(now * 1.4) * 0.22 + Math.sin(now * 3.1) * 0.12) + stage.windBlast * 1.8 + galeBoost;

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

  // 赤墨烈焰持续灼烧 + 顺风蔓烧枯苇丛 + 「风助火威」古刀冢
  const windShiftX = -28 * clamp(stage.windGust, 0.5, 2.5);
  for (let i = stage.fireZones.length - 1; i >= 0; i--) {
    const fz = stage.fireZones[i];
    fz.life -= dt;
    fz.tick += dt;
    if (fz.tick >= 0.45) {
      fz.tick = 0;
      for (const en of enemies) {
        if (en.animState === 'dead') continue;
        if (Math.hypot(en.x - fz.x, (en.y - fz.y) * 1.6) <= fz.r + 12) {
          en.burnTimer = Math.max(en.burnTimer || 0, 2.2);
        }
      }
      for (const rd of stage.reeds) {
        if (rd.cut) continue;
        if (Math.hypot(rd.x - (fz.x + windShiftX), (rd.y - fz.y) * 1.25) <= fz.r + 44) {
          rd.cut = true;
          spawnShatterBits(stage, rd.x, rd.y - 14, '#d95826', 6);
          if (stage.fireZones.length < 11) {
            stage.fireZones.push({ x: rd.x, y: rd.y, r: 58, life: 3.6, maxLife: 3.6, tick: 0, fromReed: true });
            onEffect?.({ type: 'reed_fire_spread', x: rd.x, y: rd.y, r: 58 });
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
    if (fz.life <= 0) stage.fireZones.splice(i, 1);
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

  // 抛石物理与落地声东击西引敌
  for (let i = stage.pebbles.length - 1; i >= 0; i--) {
    const pb = stage.pebbles[i];
    pb.life -= dt;
    const sb = stage.bounds || WORLD_BOUNDS;
    pb.x = clamp(pb.x + pb.vx * dt, sb.x1 + 10, sb.x2 - 10);
    pb.y = clamp(pb.y + pb.vy * dt, sb.y1 + 10, sb.y2 - 10);
    pb.z += pb.vz * dt;
    pb.vz -= 780 * dt;
    if (pb.z <= 0) {
      pb.z = 0;
      if (pb.bounces === 0) {
        pb.bounces = 1;
        pb.vz = 110;
        pb.vx *= 0.36;
        stage.soundRipples.push({ x: pb.x, y: pb.y, r: 8, maxR: 138, life: 0.95, maxLife: 0.95 });
        onEffect?.({ type: 'pebble_land', x: pb.x, y: pb.y });
        onNoise?.(pb.x, pb.y, 355);
      } else {
        pb.vx *= 0.35;
        pb.vz = 0;
        pb.life = Math.min(pb.life, 0.35);
      }
    }
    if (pb.life <= 0) stage.pebbles.splice(i, 1);
  }

  // 落地水墨声波纹
  for (let i = stage.soundRipples.length - 1; i >= 0; i--) {
    const sr = stage.soundRipples[i];
    sr.life -= dt;
    const u = 1 - clamp(sr.life / sr.maxLife, 0, 1);
    sr.r = 10 + (1 - Math.pow(1 - u, 2.4)) * sr.maxR;
    if (sr.life <= 0) stage.soundRipples.splice(i, 1);
  }

  // 飞行羽箭物理与场景掩体/机关交互（残柱挡箭、火箭引燃油坛/油池！）
  for (let i = stage.arrows.length - 1; i >= 0; i--) {
    const ar = stage.arrows[i];
    ar.life -= dt;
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
        igniteFireAt(stage, bm.x, bm.y, bm.batted ? 114 : 92, enemies, { onEffect, onHazardHit });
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

  // 大漠流沙旋涡（重甲兵深陷破防）
  if (stage.quicksands && stage.quicksands.length) {
    for (const qs of stage.quicksands) {
      for (const act of actors) {
        if (!act || act.animState === 'dead' || (act.elevation || 0) > 0 || act.airborne || act.ziplineRide || act.grappleZip) continue;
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

  resolveElevationAndChasms(stage, hero, enemies, facts, { onEffect, onHazardHit });
  resolveFootprintCollisions(stage, actors);
}

/** 3/4 俯视角全画幅生宣沙地底纹 + 低角度斜射天光晕染（彻底移除固定天空与地平线） */
export function drawWorldBackdrop(ctx, paperPattern, stage, camX, camY, effZoom, viewW, viewH, t, silhouetteOnly) {
  if (silhouetteOnly) {
    ctx.fillStyle = '#f6f3ec';
    ctx.fillRect(0, 0, viewW, viewH);
    return;
  }
  const zoom = effZoom || 1.18;
  const ox = -(((camX * zoom) % 512) + 512) % 512;
  const oy = -(((camY * zoom) % 512) + 512) % 512;

  ctx.save();
  ctx.translate(ox, oy);
  ctx.fillStyle = paperPattern;
  ctx.fillRect(-512, -512, viewW + 1024, viewH + 1024);
  ctx.restore();

  const terrain = stage.regionDef ? stage.regionDef.terrain : 'post_main';
  if (terrain === 'canal_tunnels' || terrain === 'canal_sanctum') {
    ctx.save();
    ctx.fillStyle = 'rgba(22, 34, 42, 0.44)';
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.restore();
    return;
  }
  if (terrain === 'burnt_camp' || terrain === 'iron_gate') {
    ctx.save();
    const emberWash = ctx.createLinearGradient(0, 0, viewW, viewH);
    emberWash.addColorStop(0, 'rgba(66, 36, 26, 0.36)');
    emberWash.addColorStop(0.55, 'rgba(46, 32, 26, 0.24)');
    emberWash.addColorStop(1, 'rgba(26, 18, 16, 0.42)');
    ctx.fillStyle = emberWash;
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.restore();
    return;
  }
  if (terrain === 'frost_cliff' || terrain === 'sword_tomb') {
    ctx.save();
    const snowWash = ctx.createLinearGradient(0, 0, viewW, viewH);
    snowWash.addColorStop(0, 'rgba(234, 240, 246, 0.56)');
    snowWash.addColorStop(0.55, 'rgba(216, 224, 232, 0.34)');
    snowWash.addColorStop(1, 'rgba(136, 150, 166, 0.28)');
    ctx.fillStyle = snowWash;
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.restore();
    return;
  }

  // 低仰角画外天光晕染（保留暮沙/朔风/血月三时辰苍凉氛围，但不再把画面切成天与地）
  ctx.save();
  if (stage.timeId === 'dusk') {
    const sunWash = ctx.createRadialGradient(viewW * 0.10, viewH * 0.08, 20, viewW * 0.16, viewH * 0.12, viewW * 0.92);
    sunWash.addColorStop(0, 'rgba(226, 126, 62, 0.24)');
    sunWash.addColorStop(0.45, 'rgba(232, 184, 120, 0.12)');
    sunWash.addColorStop(1, 'rgba(72, 48, 34, 0.08)');
    ctx.fillStyle = sunWash;
    ctx.fillRect(0, 0, viewW, viewH);
  } else if (stage.timeId === 'wind') {
    const windWash = ctx.createLinearGradient(0, 0, viewW, viewH);
    windWash.addColorStop(0, 'rgba(250, 244, 230, 0.22)');
    windWash.addColorStop(0.6, 'rgba(232, 222, 198, 0.04)');
    windWash.addColorStop(1, 'rgba(110, 96, 78, 0.10)');
    ctx.fillStyle = windWash;
    ctx.fillRect(0, 0, viewW, viewH);
  } else {
    const moonWash = ctx.createRadialGradient(viewW * 0.88, viewH * 0.10, 18, viewW * 0.84, viewH * 0.16, viewW * 0.88);
    moonWash.addColorStop(0, 'rgba(196, 86, 72, 0.18)');
    moonWash.addColorStop(0.42, 'rgba(38, 46, 64, 0.22)');
    moonWash.addColorStop(1, 'rgba(18, 22, 32, 0.34)');
    ctx.fillStyle = moonWash;
    ctx.fillRect(0, 0, viewW, viewH);
  }
  ctx.restore();
}

/** 绘制全静态场景物件的统一 3/4 斜向长影层（置于地面之上、实体深度队列之下，零穿模） */
function drawWorldCastShadows(ctx, stage, silhouetteOnly, viewRect = null) {
  if (silhouetteOnly) return;
  const tid = stage.timeId;
  const inView = (x, y, m = 240) => (!viewRect || (x >= viewRect.x1 - m && x <= viewRect.x2 + m && y >= viewRect.y1 - m && y <= viewRect.y2 + m));
  for (const rd of stage.reeds) {
    if (rd.cut || !inView(rd.x, rd.y, 140)) continue;
    if (isActorInWater(stage, rd.x, rd.y, 0)) continue;
    drawCastInkShadow(ctx, rd.x, rd.y + 1, {
      height: rd.tall ? 44 : 24,
      radiusX: rd.tall ? 24 : 15,
      radiusY: rd.tall ? 8 : 5,
      timeId: tid,
      shape: 'reed',
      alphaScale: rd.tall ? 0.68 : 0.50,
    });
  }
  for (const pr of stage.props) {
    const px = pr.x != null ? pr.x : ((pr.x1 + pr.x2) * 0.5);
    if (!inView(px, pr.y, 260)) continue;
    if (pr.type === 'tea_shed') {
      drawCastInkShadow(ctx, pr.x, pr.y + 4, {
        height: 92, radiusX: 56, radiusY: 22, timeId: tid, shape: 'canopy', alphaScale: 1.05,
      });
    } else if (pr.type === 'afterlight_lamp') {
      const litBoost = (pr.litT || 0) > 0.2 && tid === 'night' ? 0.55 : 1.0;
      drawCastInkShadow(ctx, pr.x, pr.y + 3, { height: 76, radiusX: 10, radiusY: 5, timeId: tid, shape: 'pillar', alphaScale: 0.9 * litBoost });
      drawCastInkShadow(ctx, pr.x + 41, pr.y + 3, { height: 22, radiusX: 24, radiusY: 9, timeId: tid, shape: 'low', alphaScale: 0.78 * litBoost });
      drawCastInkShadow(ctx, pr.x + 78, pr.y + 7, { height: 18, radiusX: 16, radiusY: 7, timeId: tid, shape: 'low', alphaScale: 0.72 * litBoost });
    } else if (pr.type === 'cover_wall') {
      drawWallCastShadow(ctx, pr.x1, pr.x2, pr.y + 2, pr.h || 42, tid, 0.95);
    } else if (pr.type === 'bounty_post' || pr.type === 'lore_tablet') {
      drawCastInkShadow(ctx, pr.x, pr.y + 2, { height: 78, radiusX: 17, radiusY: 7.0, timeId: tid, shape: 'pillar', alphaScale: 0.95 });
    } else if (pr.type === 'blade_scar') {
      drawCastInkShadow(ctx, pr.x, pr.y + 2, { height: 56, radiusX: 28, radiusY: 11, timeId: tid, shape: 'mound', alphaScale: 0.92 });
    } else if (pr.type === 'banner') {
      drawCastInkShadow(ctx, pr.x, pr.y + 1, { height: pr.height * 0.85, radiusX: 10, radiusY: 5, timeId: tid, shape: 'pillar', alphaScale: 0.88 });
    } else if ((pr.type === 'oil_jar' || pr.type === 'wine_jar') && pr.intact) {
      drawCastInkShadow(ctx, pr.x, pr.y + 1, { height: 24, radiusX: 14, radiusY: 6.5, timeId: tid, shape: 'mound', alphaScale: 0.86 });
    } else if (pr.type === 'lantern') {
      drawCastInkShadow(ctx, pr.x - 62, pr.y - 4, { height: 132, radiusX: 12, radiusY: 6, timeId: tid, shape: 'pillar', alphaScale: 0.9 });
    } else if (pr.type === 'pillar') {
      if (pr.hp > 0) {
        drawCastInkShadow(ctx, pr.x, pr.y + 2, { height: 112, radiusX: 24, radiusY: 9.5, timeId: tid, shape: 'pillar', alphaScale: 1.05 });
      } else {
        drawCastInkShadow(ctx, pr.x + pr.collapseDir * 44, pr.y + 2, { height: 26, radiusX: 52, radiusY: 14, timeId: tid, shape: 'low', alphaScale: 0.72 });
      }
    } else if (pr.type === 'gate') {
      drawCastInkShadow(ctx, pr.x - 46, pr.y + 4, { height: 156, radiusX: 16, radiusY: 8, timeId: tid, shape: 'pillar', alphaScale: 1.0 });
      drawCastInkShadow(ctx, pr.x + 46, pr.y + 4, { height: 148, radiusX: 16, radiusY: 8, timeId: tid, shape: 'pillar', alphaScale: 1.0 });
    } else if (pr.type === 'beacon') {
      drawCastInkShadow(ctx, pr.x, pr.y + 5, { height: 138, radiusX: 40, radiusY: 16, timeId: tid, shape: 'pillar', alphaScale: 1.1 });
    } else if (pr.type === 'stele') {
      drawCastInkShadow(ctx, pr.x, pr.y + 2, { height: pr.h || 90, radiusX: 18, radiusY: 7.5, timeId: tid, shape: 'pillar', alphaScale: 1.0 });
    } else if (pr.type === 'dead_tree') {
      if ((pr.hp ?? 2) > 0) {
        drawCastInkShadow(ctx, pr.x, pr.y + 2, { height: pr.h || 96, radiusX: 18, radiusY: 8, timeId: tid, shape: 'pillar', alphaScale: 0.92 });
      }
    } else if (pr.type === 'frost_stone') {
      drawCastInkShadow(ctx, pr.x, pr.y + 2, { height: 52, radiusX: 20, radiusY: 8.5, timeId: tid, shape: 'low', alphaScale: 0.92 });
    } else if (pr.type === 'grapple_post') {
      drawCastInkShadow(ctx, pr.x, pr.y + 2, { height: 68, radiusX: 12, radiusY: 5.5, timeId: tid, shape: 'pillar', alphaScale: 0.90 });
    } else if (pr.type === 'sword_shrine') {
      drawCastInkShadow(ctx, pr.x, pr.y + 2, { height: 74, radiusX: 24, radiusY: 10, timeId: tid, shape: 'low', alphaScale: 0.98 });
    } else if (pr.type === 'desert_rock') {
      drawCastInkShadow(ctx, pr.x, pr.y + 2, { height: (pr.h || 26) * 1.05, radiusX: (pr.rx || 34) * 1.02, radiusY: (pr.ry || 16) * 0.74, timeId: tid, shape: 'mound', alphaScale: 0.88 });
    }
  }
}

/** 绘制 3/4 俯视角世界地面层（四向荒野路痕、沙丘等高纹、干涸河床、流云暗影、统一斜影、油池火海） */
function drawRegionExitGroundHints(ctx, stage, now, facts = null) {
  if (!stage.exits || !stage.exits.length) return;
  for (const ex of stage.exits) {
    const locked = Boolean(ex.requiresFact && (!facts || !facts.has(ex.requiresFact)));
    const mx = ex.markerX ?? ((ex.x1 + ex.x2) * 0.5);
    const my = ex.markerY ?? ((ex.y1 + ex.y2) * 0.5);
    const pulse = locked ? 0.55 : (0.72 + Math.sin(now * 2.2 + mx * 0.01) * 0.16);

    ctx.save();
    const g = ctx.createRadialGradient(mx, my, 8, mx, my, 66);
    g.addColorStop(0, `rgba(176, 136, 78, ${(0.20 * pulse).toFixed(3)})`);
    g.addColorStop(0.6, `rgba(116, 92, 62, ${(0.09 * pulse).toFixed(3)})`);
    g.addColorStop(1, 'rgba(116, 92, 62, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(mx, my, 64, 28, 0, 0, Math.PI * 2);
    ctx.fill();

    let ang = 0;
    if (ex.side === 'north') ang = -Math.PI * 0.5;
    else if (ex.side === 'south') ang = Math.PI * 0.5;
    else if (ex.side === 'west') ang = Math.PI;
    else ang = 0;

    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(ang);
    ctx.strokeStyle = `rgba(54, 40, 28, ${(0.62 * pulse).toFixed(3)})`;
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-12, 0); ctx.lineTo(10, 0);
    ctx.moveTo(4, -6); ctx.lineTo(11, 0); ctx.lineTo(4, 6);
    ctx.stroke();
    ctx.restore();

    const lblY = ex.side === 'north' ? my + 24 : ex.side === 'south' ? my - 20 : my - 22;
    ctx.font = 'bold 11.5px "Songti SC", "STSong", serif';
    ctx.textAlign = 'center';
    const txt = locked ? (ex.lockedLabel || `封锁 · ${ex.label}`) : `通往 · ${ex.label}`;
    const tw = ctx.measureText(txt).width + 14;
    ctx.fillStyle = 'rgba(24, 18, 13, 0.56)';
    ctx.strokeStyle = 'rgba(216, 174, 96, 0.42)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.roundRect(mx - tw * 0.5, lblY - 12, tw, 19, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(244, 228, 192, 0.90)';
    ctx.fillText(txt, mx, lblY + 1);
    ctx.restore();
  }
}

function drawOuterRegionTerrain(ctx, stage) {
  const terrain = stage.regionDef ? stage.regionDef.terrain : 'post_main';
  if (terrain === 'north_steles') {
    const pg = ctx.createRadialGradient(760, 430, 32, 760, 430, 310);
    pg.addColorStop(0, 'rgba(118, 104, 86, 0.16)');
    pg.addColorStop(0.7, 'rgba(96, 84, 68, 0.07)');
    pg.addColorStop(1, 'rgba(96, 84, 68, 0)');
    ctx.fillStyle = pg;
    ctx.beginPath(); ctx.ellipse(760, 430, 320, 185, 0, 0, Math.PI * 2); ctx.fill();

    drawCalligraphicRibbon(ctx, [
      { x: 760, y: 895 }, { x: 752, y: 710 }, { x: 762, y: 515 }, { x: 760, y: 330 },
    ], { wStart: 20, wMid: 24, wEnd: 16, fillStyle: 'rgba(102, 86, 66, 0.14)', wobble: 0.28 });
    for (const [sx, sy, rot] of [[758, 810, 0.06], [754, 710, -0.08], [758, 620, 0.10], [760, 480, -0.06], [760, 388, 0.05]]) {
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(rot);
      ctx.fillStyle = 'rgba(72, 60, 48, 0.22)';
      ctx.beginPath(); ctx.ellipse(0, 0, 22, 8.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.save();
    ctx.strokeStyle = 'rgba(72, 58, 44, 0.14)';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.ellipse(760, 395, 255, 132, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  } else if (terrain === 'south_riverbed') {
    drawCalligraphicRibbon(ctx, [
      { x: 780, y: 125 }, { x: 720, y: 310 }, { x: 790, y: 495 },
      { x: 1120, y: 520 }, { x: 1380, y: 505 }, { x: 1615, y: 515 },
    ], { wStart: 42, wMid: 74, wEnd: 52, fillStyle: 'rgba(104, 100, 88, 0.18)', wobble: 0.34 });
    drawCalligraphicRibbon(ctx, [
      { x: 780, y: 130 }, { x: 725, y: 315 }, { x: 800, y: 498 },
      { x: 1130, y: 522 }, { x: 1390, y: 508 }, { x: 1610, y: 515 },
    ], { wStart: 2.2, wMid: 3.6, wEnd: 2.0, fillStyle: 'rgba(64, 54, 44, 0.22)', wobble: 0.28 });
    for (const [cx, cy] of [[755, 260], [740, 420], [925, 512], [1165, 518], [1420, 512]]) {
      ctx.save();
      ctx.strokeStyle = 'rgba(64, 52, 40, 0.22)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(cx - 24, cy - 6); ctx.lineTo(cx - 4, cy + 3); ctx.lineTo(cx + 22, cy - 7);
      ctx.moveTo(cx - 4, cy + 3); ctx.lineTo(cx + 6, cy + 16);
      ctx.stroke();
      ctx.restore();
    }
  } else if (terrain === 'west_pass') {
    drawCalligraphicRibbon(ctx, [
      { x: 95, y: 512 }, { x: 460, y: 492 }, { x: 920, y: 505 }, { x: 1455, y: 492 },
    ], { wStart: 18, wMid: 28, wEnd: 22, fillStyle: 'rgba(116, 92, 64, 0.13)', wobble: 0.26 });
    for (const dy of [-10, 10]) {
      drawCalligraphicRibbon(ctx, [
        { x: 120, y: 512 + dy }, { x: 560, y: 494 + dy }, { x: 1020, y: 504 + dy }, { x: 1450, y: 492 + dy },
      ], { wStart: 1.0, wMid: 2.1, wEnd: 1.0, fillStyle: 'rgba(84, 64, 46, 0.18)', wobble: 0.16 });
    }
  } else if (terrain === 'east_frontier') {
    drawCalligraphicRibbon(ctx, [
      { x: 85, y: 500 }, { x: 480, y: 506 }, { x: 960, y: 498 }, { x: 1520, y: 505 },
    ], { wStart: 20, wMid: 28, wEnd: 20, fillStyle: 'rgba(114, 92, 64, 0.13)', wobble: 0.24 });
    for (const dy of [-10, 10]) {
      drawCalligraphicRibbon(ctx, [
        { x: 95, y: 500 + dy }, { x: 540, y: 506 + dy }, { x: 1050, y: 498 + dy }, { x: 1480, y: 504 + dy },
      ], { wStart: 1.0, wMid: 2.1, wEnd: 1.0, fillStyle: 'rgba(82, 62, 44, 0.19)', wobble: 0.15 });
    }
    drawCalligraphicRibbon(ctx, [
      { x: 830, y: 895 }, { x: 825, y: 740 }, { x: 810, y: 615 }, { x: 820, y: 518 },
    ], { wStart: 22, wMid: 18, wEnd: 14, fillStyle: 'rgba(104, 96, 82, 0.16)', wobble: 0.30 });
  } else if (terrain === 'canal_tunnels' || terrain === 'canal_sanctum') {
    const b = stage.bounds || WORLD_BOUNDS;
    ctx.save();
    ctx.strokeStyle = 'rgba(42, 54, 62, 0.24)';
    ctx.lineWidth = 1.0;
    for (let x = b.x1; x < b.x2; x += 96) {
      for (let y = b.y1; y < b.y2; y += 64) {
        ctx.strokeRect(x + 4, y + 4, 88, 56);
      }
    }
    const zones = (stage.regionDef && stage.regionDef.waterZones) || [];
    for (const wz of zones) {
      const wg = ctx.createLinearGradient(wz.x1, wz.y1, wz.x1, wz.y2);
      wg.addColorStop(0, 'rgba(20, 42, 52, 0.42)');
      wg.addColorStop(0.5, 'rgba(28, 56, 68, 0.50)');
      wg.addColorStop(1, 'rgba(18, 36, 46, 0.44)');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.roundRect(wz.x1, wz.y1, wz.x2 - wz.x1, wz.y2 - wz.y1, 18);
      ctx.fill();
      ctx.strokeStyle = 'rgba(136, 182, 196, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    if (stage.waterRipples) {
      for (const wrp of stage.waterRipples) {
        const a = clamp(wrp.life / wrp.maxLife, 0, 1);
        ctx.strokeStyle = wrp.subtle
          ? `rgba(218, 128, 114, ${(a * 0.58).toFixed(3)})`
          : `rgba(176, 214, 224, ${(a * 0.46).toFixed(3)})`;
        ctx.lineWidth = wrp.subtle ? 1.8 : 1.3;
        ctx.beginPath();
        ctx.ellipse(wrp.x, wrp.y, wrp.r, wrp.r * 0.44, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  } else if (terrain === 'frost_cliff' || terrain === 'sword_tomb') {
    const b = stage.bounds || WORLD_BOUNDS;
    ctx.save();
    const cliffG = ctx.createLinearGradient(0, b.y1 - 90, 0, b.y1 + 22);
    cliffG.addColorStop(0, 'rgba(34, 44, 56, 0.34)');
    cliffG.addColorStop(1, 'rgba(34, 44, 56, 0)');
    ctx.fillStyle = cliffG;
    ctx.fillRect(b.x1 - 200, b.y1 - 90, b.x2 - b.x1 + 400, 112);

    const ices = (stage.regionDef && stage.regionDef.iceZones) || [];
    for (const iz of ices) {
      const ig = ctx.createRadialGradient((iz.x1 + iz.x2) * 0.5, (iz.y1 + iz.y2) * 0.5, 24, (iz.x1 + iz.x2) * 0.5, (iz.y1 + iz.y2) * 0.5, (iz.x2 - iz.x1) * 0.55);
      ig.addColorStop(0, 'rgba(206, 228, 240, 0.42)');
      ig.addColorStop(1, 'rgba(172, 198, 214, 0.10)');
      ctx.fillStyle = ig;
      ctx.beginPath();
      ctx.ellipse((iz.x1 + iz.x2) * 0.5, (iz.y1 + iz.y2) * 0.5, (iz.x2 - iz.x1) * 0.5, (iz.y2 - iz.y1) * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(250, 254, 255, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    if (terrain === 'sword_tomb') {
      ctx.strokeStyle = 'rgba(42, 52, 62, 0.20)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(840, 510, 325, 175, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(840, 510, 210, 112, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  } else if (terrain === 'burnt_camp' || terrain === 'iron_gate') {
    ctx.save();
    for (const [ax, ay, ar] of [[620, 480, 180], [1160, 510, 210], [840, 510, 260]]) {
      const ag = ctx.createRadialGradient(ax, ay, 24, ax, ay, ar);
      ag.addColorStop(0, 'rgba(28, 20, 16, 0.30)');
      ag.addColorStop(1, 'rgba(28, 20, 16, 0)');
      ctx.fillStyle = ag;
      ctx.beginPath(); ctx.ellipse(ax, ay, ar, ar * 0.56, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (terrain === 'iron_gate') {
      ctx.strokeStyle = 'rgba(54, 42, 36, 0.26)';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(840, 510, 340, 185, 0, 0, Math.PI * 2); ctx.stroke();
    }
    if (stage.oilTrenches && stage.oilTrenches.length) {
      for (const tr of stage.oilTrenches) {
        ctx.fillStyle = tr.ignited ? 'rgba(92, 32, 18, 0.42)' : 'rgba(18, 16, 15, 0.72)';
        ctx.strokeStyle = tr.ignited ? 'rgba(244, 128, 42, 0.52)' : 'rgba(116, 134, 152, 0.28)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(tr.x1, tr.y1, tr.x2 - tr.x1, tr.y2 - tr.y1, 14);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

/** 绘制 3/4 俯视角世界地面层（四向荒野路痕、沙丘等高纹、干涸河床、流云暗影、统一斜影、油池火海） */
function hashTerrain(seed) {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** 生成手绘感不规则岩石多边形（彻底替代生硬直尺圆角矩形） */
function buildOrganicRockPolygon(x1, y1, x2, y2, seed, { jitter = 7.5, step = 36, taperTop = false, taperBottom = false } = {}) {
  const pts = [];
  const w = x2 - x1;
  const h = y2 - y1;
  const nx = Math.max(2, Math.round(w / step));
  const ny = Math.max(2, Math.round(h / step));
  const cx = (x1 + x2) * 0.5;

  // 北边（左 -> 右）
  for (let i = 0; i <= nx; i++) {
    const u = i / nx;
    const x = x1 + u * w;
    const pinch = taperTop ? (1 - Math.abs(u - 0.5) * 0.7) : 1;
    const jx = (i === 0 || i === nx) ? 0 : (hashTerrain(seed + i * 3.1) - 0.5) * jitter;
    const jy = (hashTerrain(seed + i * 5.7 + 11) - 0.5) * jitter * (taperTop ? 1.4 : 0.85);
    pts.push({ x: taperTop ? lerp(cx, x, 0.35 + 0.65 * Math.abs(u - 0.5)) + jx : x + jx, y: y1 + jy * pinch });
  }
  // 东边（上 -> 下）
  for (let i = 1; i < ny; i++) {
    const u = i / ny;
    const y = y1 + u * h;
    const jx = (hashTerrain(seed + i * 7.3 + 41) - 0.5) * jitter * 1.15;
    const jy = (hashTerrain(seed + i * 2.9 + 53) - 0.5) * jitter * 0.6;
    pts.push({ x: x2 + jx, y: y + jy });
  }
  // 南边（右 -> 左）
  for (let i = nx; i >= 0; i--) {
    const u = i / nx;
    const x = x1 + u * w;
    const jx = (i === 0 || i === nx) ? 0 : (hashTerrain(seed + i * 4.3 + 89) - 0.5) * jitter;
    const jy = (hashTerrain(seed + i * 6.1 + 97) - 0.5) * jitter * (taperBottom ? 1.4 : 0.85);
    pts.push({ x: taperBottom ? lerp(cx, x, 0.35 + 0.65 * Math.abs(u - 0.5)) + jx : x + jx, y: y2 + jy });
  }
  // 西边（下 -> 上）
  for (let i = ny - 1; i >= 1; i--) {
    const u = i / ny;
    const y = y1 + u * h;
    const jx = (hashTerrain(seed + i * 8.1 + 131) - 0.5) * jitter * 1.15;
    const jy = (hashTerrain(seed + i * 3.7 + 149) - 0.5) * jitter * 0.6;
    pts.push({ x: x1 + jx, y: y + jy });
  }
  return pts;
}

function tracePolyPath(ctx, pts) {
  if (!pts.length) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

/** 绘出破损木栈桥断端（纯视觉环境叙事：一眼读出可借轻功跃过，零 UI 浮字！） */
function drawBrokenBridgeStubs(ctx, ch) {
  const yMid = ch.bridgeAtY ?? ((ch.y1 + ch.y2) * 0.5);
  const sec = sampleChasmCrossSection(ch, yMid);
  const leftEdge = sec.edgeA;
  const rightEdge = sec.edgeB;

  const drawSide = (edgeX, dir) => {
    ctx.save();
    // 桥板投在下方崖壁上的纵深阴影（瞬间拉出下方百尺悬空的立体落差！）
    ctx.fillStyle = 'rgba(18, 13, 10, 0.42)';
    ctx.beginPath();
    ctx.ellipse(edgeX + dir * 10, yMid + 26, 20, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // 两侧深埋土岸的风化木桩
    for (const dy of [-25, 25]) {
      ctx.fillStyle = '#33251a';
      ctx.strokeStyle = 'rgba(26, 18, 12, 0.85)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(edgeX - dir * 8, yMid + dy, 5.2, 4.0, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // 三块长短参差、斜断悬空的旧桥木板
    const planks = [
      { dy: -15, len: 22, tilt: -0.06 },
      { dy: 0,   len: 28, tilt: 0.04 },
      { dy: 15,  len: 19, tilt: -0.07 },
    ];
    for (const pk of planks) {
      ctx.save();
      ctx.translate(edgeX - dir * 12, yMid + pk.dy);
      ctx.rotate(pk.tilt * dir);
      ctx.fillStyle = '#342418';
      ctx.fillRect(dir > 0 ? 0 : -pk.len, 3, pk.len, 3.5);
      ctx.fillStyle = '#73573c';
      ctx.strokeStyle = 'rgba(28, 20, 14, 0.82)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -4.5);
      ctx.lineTo(dir * pk.len, -4.0);
      ctx.lineTo(dir * (pk.len - 5), 0);
      ctx.lineTo(dir * (pk.len + 2), 4.2);
      ctx.lineTo(0, 4.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    // 垂落深谷的断绳残索（向下垂进深渊，强化立体重力感）
    ctx.strokeStyle = 'rgba(138, 114, 82, 0.78)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(edgeX - dir * 8, yMid - 25);
    ctx.quadraticCurveTo(edgeX + dir * 8, yMid - 8, edgeX + dir * 11, yMid + 14);
    ctx.stroke();
    ctx.restore();
  };
  drawSide(leftEdge, 1);
  drawSide(rightEdge, -1);
}

/** 生成四角大幅圆润内收的有机水潭轮廓点列（彻底根除水池 90° 硬直角！） */
function buildOrganicWaterPoolPoints(x1, y1, x2, y2, seed, inset = 0) {
  const ix1 = x1 + inset, iy1 = y1 + inset;
  const ix2 = x2 - inset, iy2 = y2 - inset;
  const w = Math.max(24, ix2 - ix1);
  const h = Math.max(20, iy2 - iy1);
  const cr = Math.min(48, w * 0.26, h * 0.38);
  const pts = [];
  const step = 68;

  const nx = Math.max(2, Math.round((w - cr * 2) / step));
  for (let i = 0; i <= nx; i++) {
    const u = i / nx;
    const x = ix1 + cr + u * (w - cr * 2);
    const jy = (hashTerrain(seed + i * 5.3 + 11) - 0.5) * 16;
    pts.push({ x, y: iy1 + jy });
  }
  pts.push({ x: ix2 - cr * 0.28 + (hashTerrain(seed + 41) - 0.5) * 8, y: iy1 + cr * 0.28 + (hashTerrain(seed + 43) - 0.5) * 8 });
  const ny = Math.max(1, Math.round((h - cr * 2) / step));
  for (let i = 0; i <= ny; i++) {
    const u = ny > 0 ? i / ny : 0.5;
    const y = iy1 + cr + u * (h - cr * 2);
    const jx = (hashTerrain(seed + i * 7.1 + 61) - 0.5) * 16;
    pts.push({ x: ix2 + jx, y });
  }
  pts.push({ x: ix2 - cr * 0.28 + (hashTerrain(seed + 83) - 0.5) * 8, y: iy2 - cr * 0.28 + (hashTerrain(seed + 89) - 0.5) * 8 });
  for (let i = nx; i >= 0; i--) {
    const u = i / nx;
    const x = ix1 + cr + u * (w - cr * 2);
    const jy = (hashTerrain(seed + i * 6.7 + 109) - 0.5) * 16;
    pts.push({ x, y: iy2 + jy });
  }
  pts.push({ x: ix1 + cr * 0.28 + (hashTerrain(seed + 131) - 0.5) * 8, y: iy2 - cr * 0.28 + (hashTerrain(seed + 137) - 0.5) * 8 });
  for (let i = ny; i >= 0; i--) {
    const u = ny > 0 ? i / ny : 0.5;
    const y = iy1 + cr + u * (h - cr * 2);
    const jx = (hashTerrain(seed + i * 8.3 + 157) - 0.5) * 16;
    pts.push({ x: ix1 + jx, y });
  }
  pts.push({ x: ix1 + cr * 0.28 + (hashTerrain(seed + 179) - 0.5) * 8, y: iy1 + cr * 0.28 + (hashTerrain(seed + 181) - 0.5) * 8 });
  return pts;
}

/** 闭合平滑二次贝塞尔曲线（无任何尖角或直尺折边） */
function traceSmoothClosedPoly(ctx, pts) {
  const n = pts.length;
  if (n < 3) return;
  const startMx = (pts[n - 1].x + pts[0].x) * 0.5;
  const startMy = (pts[n - 1].y + pts[0].y) * 0.5;
  ctx.beginPath();
  ctx.moveTo(startMx, startMy);
  for (let i = 0; i < n; i++) {
    const cur = pts[i];
    const nxt = pts[(i + 1) % n];
    ctx.quadraticCurveTo(cur.x, cur.y, (cur.x + nxt.x) * 0.5, (cur.y + nxt.y) * 0.5);
  }
  ctx.closePath();
}

function drawSeamlessTerrainFeatures(ctx, stage, viewRect, facts, now) {
  const rectInView = (r, m = 220) => (!viewRect || (r.x2 >= viewRect.x1 - m && r.x1 <= viewRect.x2 + m && r.y2 >= viewRect.y1 - m && r.y1 <= viewRect.y2 + m));

  // 1. 分区连续水墨地貌色晕（跨区边缘全部采用 180~260px 柔墨羽化过渡，彻底消灭直线切割感与表格地砖！）
  ctx.save();
  const vX1 = viewRect ? viewRect.x1 - 140 : -1500;
  const vX2 = viewRect ? viewRect.x2 + 140 : 7800;
  const vY1 = viewRect ? viewRect.y1 - 140 : -1800;
  const vY2 = viewRect ? viewRect.y2 + 140 : 2700;

  // 1A. 北境霜雪区（y <= -760，向南羽化 210px 融进荒漠沙地）
  if (vY1 < -560) {
    const fX1 = Math.max(60, vX1), fX2 = Math.min(3300, vX2);
    if (fX2 > fX1) {
      if (vY1 < -850) {
        ctx.fillStyle = 'rgba(226, 236, 245, 0.42)';
        ctx.fillRect(fX1, Math.max(-1700, vY1), fX2 - fX1, Math.min(-850, vY2) - Math.max(-1700, vY1));
      }
      const fg = ctx.createLinearGradient(0, -850, 0, -640);
      fg.addColorStop(0, 'rgba(226, 236, 245, 0.42)');
      fg.addColorStop(0.55, 'rgba(226, 236, 245, 0.16)');
      fg.addColorStop(1, 'rgba(226, 236, 245, 0)');
      ctx.fillStyle = fg;
      ctx.fillRect(fX1, -850, fX2 - fX1, 210);
    }
  }

  // 1B. 南境枯河暗渠与无灯水闸（y >= 1780，向北羽化 260px 柔和渗入古河床，改用稀疏风化交错残石板！）
  if (vY2 > 1620) {
    const cX1 = Math.max(60, vX1), cX2 = Math.min(3300, vX2);
    if (cX2 > cX1) {
      const cg = ctx.createLinearGradient(0, 1650, 0, 1910);
      cg.addColorStop(0, 'rgba(28, 42, 50, 0)');
      cg.addColorStop(0.50, 'rgba(28, 42, 50, 0.16)');
      cg.addColorStop(1, 'rgba(28, 42, 50, 0.34)');
      ctx.fillStyle = cg;
      ctx.fillRect(cX1, 1650, cX2 - cX1, 260);
      if (vY2 > 1910) {
        ctx.fillStyle = 'rgba(28, 42, 50, 0.34)';
        ctx.fillRect(cX1, 1910, cX2 - cX1, Math.min(2580, vY2) - 1910);
      }

      // 交错风化暗渠残青石板（稀疏断笔 + 入口渐隐被流沙半埋 + 水池内自动隐去不穿帮！）
      const rowH = 74;
      const colW = 114;
      const r0 = Math.max(Math.floor(1730 / rowH), Math.floor(vY1 / rowH));
      const r1 = Math.min(Math.ceil(2550 / rowH), Math.ceil(vY2 / rowH));
      const c0 = Math.max(Math.floor(80 / colW), Math.floor(cX1 / colW) - 1);
      const c1 = Math.min(Math.ceil(3260 / colW), Math.ceil(cX2 / colW) + 1);
      for (let r = r0; r <= r1; r++) {
        const sy = r * rowH;
        const enterFade = clamp((sy - 1715) / 195, 0, 1);
        if (enterFade <= 0.04) continue;
        const rowShift = (r & 1) ? colW * 0.5 : 0;
        for (let c = c0; c <= c1; c++) {
          const sx = c * colW + rowShift;
          const h = hashTerrain(c * 13.7 + r * 29.3);
          if (h < 0.44) continue;
          const cx = sx + colW * 0.5, cy = sy + rowH * 0.5;
          if (isActorInWater(stage, cx, cy, 0)) continue;
          const sw = 72 + (h - 0.44) * 34;
          const sh = 42 + (hashTerrain(c * 7.1 - r * 19.1) * 16);
          const poly = buildOrganicRockPolygon(cx - sw * 0.5, cy - sh * 0.5, cx + sw * 0.5, cy + sh * 0.5, c * 17 + r * 31, { jitter: 3.0, step: 28 });
          ctx.fillStyle = `rgba(38, 52, 60, ${(0.08 * enterFade).toFixed(3)})`;
          tracePolyPath(ctx, poly);
          ctx.fill();
          ctx.strokeStyle = `rgba(24, 34, 42, ${(0.18 * enterFade).toFixed(3)})`;
          ctx.lineWidth = 1.0;
          ctx.stroke();
        }
      }
    }
  }

  // 1C. 东境焚粮焦土区（x >= 3960，向西羽化 240px 融入东关古道）
  if (vX2 > 3820 && vY2 > 100 && vY1 < 1000) {
    const bY1 = Math.max(100, vY1), bY2 = Math.min(980, vY2);
    const bg = ctx.createLinearGradient(3840, 0, 4080, 0);
    bg.addColorStop(0, 'rgba(48, 30, 22, 0)');
    bg.addColorStop(1, 'rgba(48, 30, 22, 0.22)');
    ctx.fillStyle = bg;
    ctx.fillRect(3840, bY1, 240, bY2 - bY1);
    if (vX2 > 4080) {
      ctx.fillStyle = 'rgba(48, 30, 22, 0.22)';
      ctx.fillRect(4080, bY1, Math.min(6360, vX2) - 4080, bY2 - bY1);
    }
  }

  // 1D. 凉州镇抚总坛（x >= 6340，向西羽化 200px）
  if (vX2 > 6220 && vY2 > 100 && vY1 < 1000) {
    const zY1 = Math.max(100, vY1), zY2 = Math.min(980, vY2);
    const zg = ctx.createLinearGradient(6240, 0, 6440, 0);
    zg.addColorStop(0, 'rgba(34, 24, 28, 0)');
    zg.addColorStop(1, 'rgba(34, 24, 28, 0.30)');
    ctx.fillStyle = zg;
    ctx.fillRect(6240, zY1, 200, zY2 - zY1);
    if (vX2 > 6440) {
      ctx.fillStyle = 'rgba(34, 24, 28, 0.30)';
      ctx.fillRect(6440, zY1, Math.min(7700, vX2) - 6440, zY2 - zY1);
    }
    const ccx = 7010, ccy = 540;
    ctx.strokeStyle = 'rgba(216, 174, 96, 0.18)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(ccx, ccy, 310, 170, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(ccx, ccy, 195, 108, 0, 0, Math.PI * 2); ctx.stroke();
    if (stage.powderFlooded) {
      const fg = ctx.createRadialGradient(ccx, ccy, 40, ccx, ccy, 340);
      fg.addColorStop(0, 'rgba(32, 82, 98, 0.38)');
      fg.addColorStop(0.7, 'rgba(24, 62, 76, 0.22)');
      fg.addColorStop(1, 'rgba(24, 62, 76, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.ellipse(ccx, ccy, 340, 185, 0, 0, Math.PI * 2); ctx.fill();
    }
  }

  // 1B. 大漠流沙旋涡
  for (const qs of stage.quicksands || []) {
    if (!rectInView({ x1: qs.x - qs.rx, y1: qs.y - qs.ry, x2: qs.x + qs.rx, y2: qs.y + qs.ry }, 100)) continue;
    const qg = ctx.createRadialGradient(qs.x, qs.y, 8, qs.x, qs.y, qs.rx);
    qg.addColorStop(0, 'rgba(58, 42, 26, 0.56)');
    qg.addColorStop(0.55, 'rgba(116, 88, 54, 0.34)');
    qg.addColorStop(1, 'rgba(148, 118, 76, 0)');
    ctx.fillStyle = qg;
    ctx.beginPath(); ctx.ellipse(qs.x, qs.y, qs.rx, qs.ry, 0, 0, Math.PI * 2); ctx.fill();
    for (let ring = 0; ring < 3; ring++) {
      const rot = now * (1.2 - ring * 0.28) + ring * 1.4;
      ctx.strokeStyle = `rgba(62, 44, 28, ${(0.42 - ring * 0.10).toFixed(2)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(qs.x, qs.y, qs.rx * (0.28 + ring * 0.26), qs.ry * (0.28 + ring * 0.26), 0, rot, rot + Math.PI * 1.45);
      ctx.stroke();
    }
  }

  // 2. 霜冰打滑区（淡青冰面 + 有机冰裂笔丝）
  for (const iz of stage.iceZones || []) {
    if (!rectInView(iz, 120)) continue;
    const cx = (iz.x1 + iz.x2) * 0.5, cy = (iz.y1 + iz.y2) * 0.5;
    const rx = (iz.x2 - iz.x1) * 0.5, ry = (iz.y2 - iz.y1) * 0.5;
    const ig = ctx.createRadialGradient(cx, cy, 20, cx, cy, rx * 1.05);
    ig.addColorStop(0, 'rgba(202, 230, 244, 0.52)');
    ig.addColorStop(0.75, 'rgba(182, 212, 228, 0.24)');
    ig.addColorStop(1, 'rgba(170, 202, 220, 0)');
    ctx.fillStyle = ig;
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx - rx * 0.45, cy - ry * 0.15);
    ctx.lineTo(cx - rx * 0.05, cy + ry * 0.08);
    ctx.lineTo(cx + rx * 0.38, cy - ry * 0.12);
    ctx.stroke();
  }

  // 3. 水墨浅水潭与暗渠水道（圆润柔边多层次水墨晕染 + 湿岸浸润 + 缓流水纹，彻底消灭 90° 硬直角！）
  for (const wz of stage.waterZones || []) {
    if (!rectInView(wz, 160)) continue;
    const wSeed = wz.x1 * 0.13 + wz.y1 * 0.07;

    const wetPts = buildOrganicWaterPoolPoints(wz.x1, wz.y1, wz.x2, wz.y2, wSeed + 7, -11);
    ctx.fillStyle = 'rgba(42, 62, 70, 0.20)';
    traceSmoothClosedPoly(ctx, wetPts);
    ctx.fill();

    const mainPts = buildOrganicWaterPoolPoints(wz.x1, wz.y1, wz.x2, wz.y2, wSeed, 0);
    const wg = ctx.createLinearGradient(wz.x1, wz.y1, wz.x1, wz.y2);
    wg.addColorStop(0, 'rgba(28, 58, 70, 0.48)');
    wg.addColorStop(0.5, 'rgba(20, 48, 60, 0.62)');
    wg.addColorStop(1, 'rgba(26, 54, 66, 0.46)');
    ctx.fillStyle = wg;
    traceSmoothClosedPoly(ctx, mainPts);
    ctx.fill();

    ctx.save();
    traceSmoothClosedPoly(ctx, mainPts);
    ctx.clip();

    const corePts = buildOrganicWaterPoolPoints(wz.x1, wz.y1, wz.x2, wz.y2, wSeed + 19, 18);
    ctx.fillStyle = 'rgba(14, 34, 44, 0.34)';
    traceSmoothClosedPoly(ctx, corePts);
    ctx.fill();

    const wx0 = Math.max(wz.x1 + 26, Math.floor((viewRect ? viewRect.x1 : wz.x1) / 110) * 110);
    const wx1 = Math.min(wz.x2 - 26, (viewRect ? viewRect.x2 : wz.x2) + 110);
    ctx.strokeStyle = 'rgba(176, 218, 228, 0.22)';
    ctx.lineWidth = 1.2;
    for (let y = wz.y1 + 26; y < wz.y2 - 20; y += 34) {
      for (let x = wx0; x < wx1; x += 110) {
        const hv = hashTerrain(x * 0.03 + y * 0.07);
        const drift = Math.sin(now * 1.4 + hv * 6.28) * 10;
        const len = 26 + hv * 28;
        ctx.beginPath();
        ctx.moveTo(x + drift, y + (hv - 0.5) * 10);
        ctx.quadraticCurveTo(x + drift + len * 0.5, y - 3.5 + (hv - 0.5) * 10, x + drift + len, y + (hv - 0.5) * 10);
        ctx.stroke();
      }
    }
    ctx.restore();

    ctx.strokeStyle = 'rgba(164, 206, 218, 0.24)';
    ctx.lineWidth = 1.6;
    traceSmoothClosedPoly(ctx, mainPts);
    ctx.stroke();
  }
  for (const wrp of stage.waterRipples || []) {
    if (viewRect && (wrp.x < viewRect.x1 - 80 || wrp.x > viewRect.x2 + 80 || wrp.y < viewRect.y1 - 80 || wrp.y > viewRect.y2 + 80)) continue;
    const a = clamp(wrp.life / wrp.maxLife, 0, 1);
    ctx.strokeStyle = wrp.subtle
      ? `rgba(218, 128, 114, ${(a * 0.62).toFixed(3)})`
      : `rgba(176, 220, 232, ${(a * 0.50).toFixed(3)})`;
    ctx.lineWidth = wrp.subtle ? 1.8 : 1.3;
    ctx.beginPath(); ctx.ellipse(wrp.x, wrp.y, wrp.r, wrp.r * 0.44, 0, 0, Math.PI * 2); ctx.stroke();
  }

  // 3B. 霜风剑气水面凝结的临时水墨浮冰（有机冰莲岩片 + 消融前裂纹闪烁提示）
  for (const ip of stage.tempIcePatches || []) {
    if (viewRect && (ip.x < viewRect.x1 - 110 || ip.x > viewRect.x2 + 110 || ip.y < viewRect.y1 - 90 || ip.y > viewRect.y2 + 90)) continue;
    const fade = ip.life < 2.0 ? (0.45 + 0.45 * Math.sin(now * 16)) * clamp(ip.life / 0.6, 0, 1) : 1.0;
    const poly = buildOrganicRockPolygon(ip.x - ip.rx, ip.y - ip.ry, ip.x + ip.rx, ip.y + ip.ry, ip.seed, { jitter: 7.5, step: 28 });
    ctx.save();
    ctx.globalAlpha = fade;
    const ig = ctx.createRadialGradient(ip.x - 8, ip.y - 6, 6, ip.x, ip.y, ip.rx * 1.05);
    ig.addColorStop(0, 'rgba(238, 252, 255, 0.88)');
    ig.addColorStop(0.65, 'rgba(182, 228, 244, 0.76)');
    ig.addColorStop(1, 'rgba(128, 188, 212, 0.56)');
    ctx.fillStyle = ig;
    tracePolyPath(ctx, poly);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.86)';
    ctx.lineWidth = 1.7;
    ctx.stroke();
    // 内部水墨冰裂细纹
    ctx.strokeStyle = ip.life < 2.2 ? 'rgba(42, 86, 108, 0.68)' : 'rgba(96, 158, 184, 0.46)';
    ctx.lineWidth = ip.life < 2.2 ? 1.5 : 1.1;
    ctx.beginPath();
    ctx.moveTo(ip.x - ip.rx * 0.52, ip.y - ip.ry * 0.14);
    ctx.lineTo(ip.x - 4, ip.y + 4);
    ctx.lineTo(ip.x + ip.rx * 0.48, ip.y - ip.ry * 0.18);
    ctx.moveTo(ip.x - 4, ip.y + 4);
    ctx.lineTo(ip.x + 8, ip.y + ip.ry * 0.46);
    ctx.stroke();
    ctx.restore();
  }

  // 4. 东线连环黑火油沟（焦土凹岸 + 沉墨油光波纹，柔和渗入沙地）
  for (const tr of stage.oilTrenches || []) {
    if (!rectInView(tr, 120)) continue;
    const trSeed = tr.x1 * 0.11 + tr.y1 * 0.07;
    const outerPoly = buildOrganicRockPolygon(tr.x1 - 10, tr.y1 - 8, tr.x2 + 10, tr.y2 + 8, trSeed + 9, { jitter: 8, step: 44 });
    ctx.fillStyle = tr.ignited ? 'rgba(84, 34, 20, 0.28)' : 'rgba(54, 42, 30, 0.24)';
    tracePolyPath(ctx, outerPoly);
    ctx.fill();

    const poly = buildOrganicRockPolygon(tr.x1, tr.y1, tr.x2, tr.y2, trSeed, { jitter: 6.5, step: 42 });
    const og = ctx.createLinearGradient(tr.x1, tr.y1, tr.x1, tr.y2);
    if (tr.ignited) {
      og.addColorStop(0, 'rgba(118, 38, 18, 0.58)');
      og.addColorStop(0.5, 'rgba(64, 22, 14, 0.68)');
      og.addColorStop(1, 'rgba(98, 34, 16, 0.50)');
    } else {
      og.addColorStop(0, 'rgba(26, 24, 22, 0.76)');
      og.addColorStop(0.5, 'rgba(14, 15, 18, 0.84)');
      og.addColorStop(1, 'rgba(28, 24, 20, 0.72)');
    }
    ctx.fillStyle = og;
    tracePolyPath(ctx, poly);
    ctx.fill();
    ctx.strokeStyle = tr.ignited ? 'rgba(244, 128, 42, 0.52)' : 'rgba(24, 18, 14, 0.48)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 沉墨油面微光与焦痕笔丝
    const midY = (tr.y1 + tr.y2) * 0.5;
    ctx.strokeStyle = tr.ignited ? 'rgba(255, 198, 98, 0.34)' : 'rgba(154, 174, 190, 0.22)';
    ctx.lineWidth = 1.2;
    for (let sx = tr.x1 + 26; sx < tr.x2 - 40; sx += 76) {
      const sy = midY + (hashTerrain(trSeed + sx * 0.09) - 0.5) * 18;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + 18, sy - 4, sx + 38, sy + 1);
      ctx.stroke();
    }
  }

  // 5. 3/4 立体层叠水墨断崖裂谷（阶梯状下切岩壁 + 斧劈皴崖纹 + 谷底飘渺云雾 + 两端地裂残缝，彻底告别“平地黑洞”！）
  for (const ch of stage.chasms || []) {
    if (!rectInView(ch, 200)) continue;
    const bridged = Boolean(ch.bridgeFact && facts && facts.has(ch.bridgeFact));
    const cw = ch.x2 - ch.x1, chH = ch.y2 - ch.y1;
    const isVert = chH >= cw;
    const seed = ch.x1 * 0.17 + ch.y1 * 0.23;

    // 采样与物理碰撞 1:1 严丝合缝的有机裂谷轮廓点列
    const samples = Math.max(10, Math.round((isVert ? chH : cw) / 26));
    const edgeAPts = [];
    const edgeBPts = [];
    for (let i = 0; i <= samples; i++) {
      const u = i / samples;
      const mc = isVert ? lerp(ch.y1, ch.y2, u) : lerp(ch.x1, ch.x2, u);
      const sec = sampleChasmCrossSection(ch, mc);
      if (isVert) {
        edgeAPts.push({ x: sec.edgeA, y: mc, u, w: sec.widthScale });
        edgeBPts.push({ x: sec.edgeB, y: mc, u, w: sec.widthScale });
      } else {
        edgeAPts.push({ x: mc, y: sec.edgeA, u, w: sec.widthScale });
        edgeBPts.push({ x: mc, y: sec.edgeB, u, w: sec.widthScale });
      }
    }
    const canyonPoly = [...edgeAPts, ...[...edgeBPts].reverse()];

    // 地貌专属悬崖色板（绝不用死黑填底，用通透的深谷雾色营造“脚下百尺空阔”感！）
    const pal = ch.style === 'frost'
      ? {
          rimTint: 'rgba(138, 158, 178, 0.28)',
          voidTop: '#4e6174', voidMid: '#6e8498', voidBot: '#9bb2c4',
          wall1Top: '#9cb0c2', wall1Bot: '#5c7084',
          wall2Top: '#586c7e', wall2Bot: '#394a5a',
          fissure: 'rgba(28, 40, 54, 0.44)',
          rimHighlight: 'rgba(244, 250, 255, 0.62)',
          mistRgb: '234, 244, 252',
        }
      : ch.style === 'water'
      ? {
          rimTint: 'rgba(42, 62, 72, 0.30)',
          voidTop: '#142b38', voidMid: '#1f4152', voidBot: '#122632',
          wall1Top: '#56646c', wall1Bot: '#2e3c44',
          wall2Top: '#2c3d46', wall2Bot: '#182832',
          fissure: 'rgba(14, 24, 30, 0.50)',
          rimHighlight: 'rgba(182, 214, 226, 0.40)',
          mistRgb: '158, 204, 218',
        }
      : {
          rimTint: 'rgba(116, 94, 68, 0.24)',
          voidTop: '#544a3f', voidMid: '#786e60', voidBot: '#a49988',
          wall1Top: '#a48a6a', wall1Bot: '#6c5842',
          wall2Top: '#64523e', wall2Bot: '#46392c',
          fissure: 'rgba(34, 25, 18, 0.46)',
          rimHighlight: 'rgba(248, 236, 208, 0.56)',
          mistRgb: '236, 226, 206',
        };

    // 5A. 两端延伸入大地的地裂残缝（让裂谷看起来是大地崩裂，绝非孤立黑盒！）
    if (isVert) {
      const drawTipCracks = (tipX, tipY, dirY) => {
        ctx.save();
        ctx.strokeStyle = pal.fissure;
        for (const [angOff, len, lw] of [[0, 46, 2.2], [-0.42, 34, 1.4], [0.38, 30, 1.3]]) {
          const mx = tipX + Math.sin(angOff) * len * 0.5 + (hashTerrain(seed + len) - 0.5) * 8;
          const my = tipY + dirY * len * 0.52;
          const ex = tipX + Math.sin(angOff) * len * 1.15;
          const ey = tipY + dirY * len;
          ctx.lineWidth = lw;
          ctx.beginPath(); ctx.moveTo(tipX, tipY); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
        }
        ctx.restore();
      };
      if (ch.taperTop) drawTipCracks((edgeAPts[0].x + edgeBPts[0].x) * 0.5, ch.y1 + 4, -1);
      if (ch.taperBottom) drawTipCracks((edgeAPts[samples].x + edgeBPts[samples].x) * 0.5, ch.y2 - 4, 1);
    }

    // 5B. 外围风化碎石崖缘晕染
    ctx.save();
    tracePolyPath(ctx, canyonPoly);
    ctx.strokeStyle = pal.rimTint;
    ctx.lineWidth = 14;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();

    // 5C. 谷底纵深空气透视底色（由近处沉墨向下淡化为百尺高空的苍茫谷雾，一眼读出悬空纵深！）
    const voidG = ctx.createLinearGradient(ch.x1, ch.y1, ch.x1, ch.y2);
    voidG.addColorStop(0, pal.voidTop);
    voidG.addColorStop(0.55, pal.voidMid);
    voidG.addColorStop(1, pal.voidBot);
    ctx.fillStyle = voidG;
    tracePolyPath(ctx, canyonPoly);
    ctx.fill();

    // 5D. 裁切进峡谷内部，绘制真正的「双层 3/4 陡崖下切立面」+「垂直斧劈皴」+「谷底流动云岚」！
    ctx.save();
    tracePolyPath(ctx, canyonPoly);
    ctx.clip();

    if (isVert) {
      // (1) 北端向下切落的正面悬崖壁（彻底消除顶端像纸板剪口一样平切！）
      const topWallH = ch.taperTop ? 58 : 74;
      const nwG = ctx.createLinearGradient(0, ch.y1, 0, ch.y1 + topWallH);
      nwG.addColorStop(0, pal.wall1Top);
      nwG.addColorStop(0.42, pal.wall1Bot);
      nwG.addColorStop(0.75, pal.wall2Bot);
      nwG.addColorStop(1, 'rgba(60, 52, 44, 0)');
      ctx.fillStyle = nwG;
      ctx.fillRect(ch.x1 - 24, ch.y1 - 4, cw + 48, topWallH + 8);

      // (2) 西侧内崖壁（受光面较宽、斜向下切入谷底，双阶岩层清楚交代悬崖厚度！）
      const westDropX1 = 22, westDropY1 = 18;
      const westDropX2 = 38, westDropY2 = 34;
      ctx.fillStyle = pal.wall2Bot;
      ctx.beginPath();
      ctx.moveTo(edgeAPts[0].x, edgeAPts[0].y);
      for (let i = 1; i < edgeAPts.length; i++) ctx.lineTo(edgeAPts[i].x, edgeAPts[i].y);
      for (let i = edgeAPts.length - 1; i >= 0; i--) {
        ctx.lineTo(edgeAPts[i].x + westDropX2 * edgeAPts[i].w, edgeAPts[i].y + westDropY2);
      }
      ctx.closePath();
      ctx.fill();

      const w1G = ctx.createLinearGradient(ch.x1, 0, ch.x1 + 32, 0);
      w1G.addColorStop(0, pal.wall1Top);
      w1G.addColorStop(0.65, pal.wall1Bot);
      w1G.addColorStop(1, pal.wall2Top);
      ctx.fillStyle = w1G;
      ctx.beginPath();
      ctx.moveTo(edgeAPts[0].x, edgeAPts[0].y);
      for (let i = 1; i < edgeAPts.length; i++) ctx.lineTo(edgeAPts[i].x, edgeAPts[i].y);
      for (let i = edgeAPts.length - 1; i >= 0; i--) {
        ctx.lineTo(edgeAPts[i].x + westDropX1 * edgeAPts[i].w, edgeAPts[i].y + westDropY1);
      }
      ctx.closePath();
      ctx.fill();

      // (3) 东侧背阴内崖壁（窄而深沉，与西侧亮壁形成强烈 3/4 立体明暗对比！）
      const eastDropX = 16, eastDropY = 16;
      const e1G = ctx.createLinearGradient(ch.x2 - 22, 0, ch.x2 + 4, 0);
      e1G.addColorStop(0, pal.wall2Bot);
      e1G.addColorStop(1, pal.wall1Bot);
      ctx.fillStyle = e1G;
      ctx.beginPath();
      ctx.moveTo(edgeBPts[0].x, edgeBPts[0].y);
      for (let i = 1; i < edgeBPts.length; i++) ctx.lineTo(edgeBPts[i].x, edgeBPts[i].y);
      for (let i = edgeBPts.length - 1; i >= 0; i--) {
        ctx.lineTo(edgeBPts[i].x - eastDropX * edgeBPts[i].w, edgeBPts[i].y + eastDropY);
      }
      ctx.closePath();
      ctx.fill();

      // (4) 垂直下切岩层斧劈皴线（顺重力向下切落，强化视觉下坠深度！）
      ctx.strokeStyle = pal.fissure;
      ctx.lineWidth = 1.25;
      for (let i = 1; i < edgeAPts.length - 1; i++) {
        const p = edgeAPts[i];
        const hv = hashTerrain(seed + i * 7.3);
        ctx.beginPath();
        ctx.moveTo(p.x + 2, p.y + 1);
        ctx.lineTo(p.x + (14 + hv * 12) * p.w, p.y + 14 + hv * 10);
        ctx.lineTo(p.x + (18 + hv * 14) * p.w, p.y + 30 + hv * 14);
        ctx.stroke();

        const q = edgeBPts[i];
        ctx.beginPath();
        ctx.moveTo(q.x - 2, q.y + 1);
        ctx.lineTo(q.x - (10 + hv * 8) * q.w, q.y + 16 + hv * 8);
        ctx.stroke();
      }
    } else {
      // 横向护城深壑 / 悬索深渊：沿整个北崖壁向下挤出双层 3/4 陡立大崖面（46px 上崖 + 36px 下崖！）
      const h1 = Math.min(46, chH * 0.44);
      const h2 = Math.min(82, chH * 0.74);
      const upperG = ctx.createLinearGradient(0, ch.y1, 0, ch.y1 + h1);
      upperG.addColorStop(0, pal.wall1Top);
      upperG.addColorStop(0.55, pal.wall1Bot);
      upperG.addColorStop(1, pal.wall2Top);
      ctx.fillStyle = upperG;
      ctx.beginPath();
      ctx.moveTo(edgeAPts[0].x, edgeAPts[0].y);
      for (let i = 1; i < edgeAPts.length; i++) ctx.lineTo(edgeAPts[i].x, edgeAPts[i].y);
      for (let i = edgeAPts.length - 1; i >= 0; i--) ctx.lineTo(edgeAPts[i].x, edgeAPts[i].y + h1);
      ctx.closePath();
      ctx.fill();

      const lowerG = ctx.createLinearGradient(0, ch.y1 + h1, 0, ch.y1 + h2);
      lowerG.addColorStop(0, pal.wall2Top);
      lowerG.addColorStop(0.65, pal.wall2Bot);
      lowerG.addColorStop(1, 'rgba(30, 26, 22, 0)');
      ctx.fillStyle = lowerG;
      ctx.beginPath();
      ctx.moveTo(edgeAPts[0].x, edgeAPts[0].y + h1);
      for (let i = 1; i < edgeAPts.length; i++) ctx.lineTo(edgeAPts[i].x, edgeAPts[i].y + h1);
      for (let i = edgeAPts.length - 1; i >= 0; i--) ctx.lineTo(edgeAPts[i].x, edgeAPts[i].y + h2);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = pal.fissure;
      ctx.lineWidth = 1.3;
      for (let i = 1; i < edgeAPts.length - 1; i++) {
        const p = edgeAPts[i];
        const hv = hashTerrain(seed + i * 9.1);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y + 2);
        ctx.lineTo(p.x + (hv - 0.5) * 10, p.y + h1 * 0.55);
        ctx.lineTo(p.x + (hv - 0.5) * 14, p.y + h2 * 0.88);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(24, 18, 14, 0.34)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(edgeAPts[0].x, edgeAPts[0].y + h1);
      for (let i = 1; i < edgeAPts.length; i++) ctx.lineTo(edgeAPts[i].x, edgeAPts[i].y + h1);
      ctx.stroke();
    }

    // (5) 谷底缓缓飘移的层叠水墨云气 / 深水波纹（压在深崖最底层，彻底拉出空间纵深！）
    if (ch.style === 'water') {
      ctx.strokeStyle = 'rgba(176, 218, 232, 0.24)';
      ctx.lineWidth = 1.2;
      for (let wy = ch.y1 + 52; wy < ch.y2 - 12; wy += 24) {
        const drift = Math.sin(now * 1.4 + wy * 0.05) * 14;
        ctx.beginPath();
        ctx.moveTo(ch.x1 + 24 + drift, wy);
        ctx.quadraticCurveTo((ch.x1 + ch.x2) * 0.5 + drift, wy - 5, ch.x2 - 24 + drift, wy);
        ctx.stroke();
      }
    } else {
      const mistN = Math.max(3, Math.min(7, Math.round(Math.max(cw, chH) / 110)));
      for (let k = 0; k < mistN; k++) {
        const u = (k + 0.5) / mistN;
        const mx = (isVert ? sampleChasmCrossSection(ch, lerp(ch.y1, ch.y2, u)).center : lerp(ch.x1, ch.x2, u)) + Math.sin(now * 0.55 + k * 2.1) * 14;
        const my = (isVert ? lerp(ch.y1 + 36, ch.y2 - 24, u) : (ch.y1 + chH * 0.72)) + Math.cos(now * 0.45 + k * 1.7) * 8;
        const mr = Math.min(cw, chH) * 0.62;
        const mg = ctx.createRadialGradient(mx, my, mr * 0.08, mx, my, mr);
        mg.addColorStop(0, `rgba(${pal.mistRgb}, 0.42)`);
        mg.addColorStop(0.55, `rgba(${pal.mistRgb}, 0.16)`);
        mg.addColorStop(1, `rgba(${pal.mistRgb}, 0)`);
        ctx.fillStyle = mg;
        ctx.beginPath(); ctx.ellipse(mx, my, mr * 1.15, mr * 0.78, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();

    // 5E. 受光悬崖顶缘亮唇 + 干笔焦墨崖口轮廓（让地面“折下去”的立体边缘清晰锐利！）
    ctx.strokeStyle = pal.rimHighlight;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(edgeAPts[0].x - (isVert ? 2 : 0), edgeAPts[0].y - (isVert ? 0 : 2));
    for (let i = 1; i < edgeAPts.length; i++) {
      ctx.lineTo(edgeAPts[i].x - (isVert ? 2 : 0), edgeAPts[i].y - (isVert ? 0 : 2));
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(32, 24, 18, 0.78)';
    ctx.lineWidth = 1.9;
    tracePolyPath(ctx, canyonPoly);
    ctx.stroke();

    // 5F. 断桥残端 / 已启石桥吊桥 / 铁环索桩
    if (bridged) {
      const bx1 = ch.x1 + cw * 0.16, bx2 = ch.x2 - cw * 0.16;
      ctx.fillStyle = 'rgba(16, 12, 9, 0.36)';
      ctx.fillRect(bx1 + 6, ch.y1 + 6, bx2 - bx1, chH + 8);
      ctx.fillStyle = ch.style === 'water' ? '#70685c' : '#6c4d32';
      ctx.strokeStyle = INK.CHAR;
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.roundRect(bx1, ch.y1 - 6, bx2 - bx1, chH + 12, 3); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(28, 20, 14, 0.52)';
      ctx.lineWidth = 1.4;
      for (let py = ch.y1 + 10; py < ch.y2 - 4; py += 16) {
        ctx.beginPath(); ctx.moveTo(bx1 + 3, py); ctx.lineTo(bx2 - 3, py); ctx.stroke();
      }
      ctx.strokeStyle = '#3a2b1c';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(bx1 + 2, ch.y1 - 8); ctx.lineTo(bx1 + 2, ch.y2 + 8);
      ctx.moveTo(bx2 - 2, ch.y1 - 8); ctx.lineTo(bx2 - 2, ch.y2 + 8);
      ctx.stroke();
    } else if (!ch.bridgeFact) {
      drawBrokenBridgeStubs(ctx, ch);
    } else {
      const cx = (ch.x1 + ch.x2) * 0.5;
      ctx.fillStyle = '#382e26';
      ctx.strokeStyle = INK.CHAR;
      ctx.lineWidth = 1.5;
      for (const ox of [-36, 36]) {
        ctx.beginPath(); ctx.arc(cx + ox, ch.y1 - 4, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx + ox, ch.y2 + 4, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
  }

  // 5D. 玩家挥刀砍倒横跨断崖的原木独木桥（真实树皮纹理 + 枝节断茬 + 深渊投影！）
  for (const lb of stage.logBridges || []) {
    const minX = Math.min(lb.x1, lb.x2) - 40, maxX = Math.max(lb.x1, lb.x2) + 40;
    const minY = Math.min(lb.y1, lb.y2) - 40, maxY = Math.max(lb.y1, lb.y2) + 40;
    if (!rectInView({ x1: minX, y1: minY, x2: maxX, y2: maxY }, 120)) continue;
    const treeRef = (stage.props || []).find((p) => p.id === lb.treeId);
    const fallEase = treeRef ? (1 - Math.pow(1 - clamp(treeRef.fallT ?? 1, 0, 1), 3)) : 1;
    const curX2 = lerp(lb.x1, lb.x2, fallEase);
    const curY2 = lerp(lb.y1, lb.y2, fallEase);
    const ang = Math.atan2(curY2 - lb.y1, curX2 - lb.x1);
    const span = Math.hypot(curX2 - lb.x1, curY2 - lb.y1);
    if (span < 8) continue;

    ctx.save();
    ctx.translate(lb.x1, lb.y1);
    ctx.rotate(ang);
    // 桥下深渊暗影
    ctx.fillStyle = 'rgba(12, 9, 7, 0.52)';
    ctx.beginPath();
    ctx.roundRect(-6, 5, span + 12, 18, 7);
    ctx.fill();
    // 沧桑古木主干桥面
    const logGrad = ctx.createLinearGradient(0, -13, 0, 13);
    logGrad.addColorStop(0, '#7c5d3f');
    logGrad.addColorStop(0.45, '#583f2a');
    logGrad.addColorStop(1, '#2b1e14');
    ctx.fillStyle = logGrad;
    ctx.strokeStyle = INK.CHAR;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.roundRect(-4, -12, span + 8, 24, 6);
    ctx.fill();
    ctx.stroke();
    // 原木表面踩踏浅色木芯纹与侧枝树瘤
    ctx.strokeStyle = 'rgba(232, 206, 168, 0.34)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(8, -4); ctx.lineTo(span - 8, -3);
    ctx.moveTo(14, 3); ctx.lineTo(span - 14, 2);
    ctx.stroke();
    ctx.fillStyle = '#3a291b';
    for (const u of [0.28, 0.68]) {
      ctx.beginPath();
      ctx.ellipse(span * u, u < 0.5 ? -12 : 12, 5.5, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  // 同步在深壑上覆绘延伸过水面的临时浮冰桥（确保冰面盖在深水裂谷之上！）
  for (const ip of stage.tempIcePatches || []) {
    const overWaterChasm = (stage.chasms || []).some((ch) =>
      ch.style === 'water' && ip.x >= ch.x1 - 36 && ip.x <= ch.x2 + 36 && ip.y >= ch.y1 - 36 && ip.y <= ch.y2 + 36,
    );
    if (!overWaterChasm) continue;
    const fade = ip.life < 2.0 ? (0.45 + 0.45 * Math.sin(now * 16)) * clamp(ip.life / 0.6, 0, 1) : 1.0;
    const poly = buildOrganicRockPolygon(ip.x - ip.rx, ip.y - ip.ry, ip.x + ip.rx, ip.y + ip.ry, ip.seed, { jitter: 7.5, step: 28 });
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.fillStyle = 'rgba(212, 244, 252, 0.86)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.90)';
    ctx.lineWidth = 1.7;
    tracePolyPath(ctx, poly);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 6. 3/4 水墨皴法立体高台（第 1 幕弓手高台已由 terrainEngine 离屏烘焙，此处仅绘外延区域高台）
  for (const pl of stage.plateaus || []) {
    if (stage.act1Terrain && pl.id === 'plat_hub_archer') continue;
    if (!rectInView(pl, 200)) continue;
    const h = pl.h || 32;
    const pw = pl.x2 - pl.x1, ph = pl.y2 - pl.y1;
    const seed = pl.x1 * 0.19 + pl.y1 * 0.29;
    const topPoly = buildOrganicRockPolygon(pl.x1, pl.y1 - h, pl.x2, pl.y2 - h, seed, { jitter: 5.5, step: 46 });

    // 6A. 底部柔和接地水墨长影
    const shGrad = ctx.createLinearGradient(0, pl.y2 - 6, 0, pl.y2 + 24);
    shGrad.addColorStop(0, 'rgba(24, 18, 13, 0.34)');
    shGrad.addColorStop(1, 'rgba(24, 18, 13, 0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.roundRect(pl.x1 + 6, pl.y2 - 6, pw + 14, 30, 12);
    ctx.fill();

    // 6B. 不规则南侧岩壁立面（随南缘轮廓下延 h，呈真实斧劈皴石崖！）
    const southPts = [];
    const nx = Math.max(3, Math.round(pw / 46));
    for (let i = 0; i <= nx; i++) {
      const u = i / nx;
      const sx = pl.x1 + u * pw;
      const jx = (i === 0 || i === nx) ? 0 : (hashTerrain(seed + i * 4.3 + 89) - 0.5) * 5.5;
      const jy = (hashTerrain(seed + i * 6.1 + 97) - 0.5) * 4.5;
      southPts.push({ x: sx + jx, y: pl.y2 - h + jy });
    }
    const wallGrad = ctx.createLinearGradient(0, pl.y2 - h, 0, pl.y2 + 4);
    if (pl.style === 'frost') {
      wallGrad.addColorStop(0, '#7c8e9e'); wallGrad.addColorStop(0.55, '#526170'); wallGrad.addColorStop(1, '#313b46');
    } else if (pl.style === 'wood') {
      wallGrad.addColorStop(0, '#62432a'); wallGrad.addColorStop(0.6, '#3e2919'); wallGrad.addColorStop(1, '#24170e');
    } else if (pl.style === 'sand') {
      wallGrad.addColorStop(0, '#8d7355'); wallGrad.addColorStop(0.6, '#614d38'); wallGrad.addColorStop(1, '#392c20');
    } else {
      wallGrad.addColorStop(0, '#685e52'); wallGrad.addColorStop(0.6, '#453e36'); wallGrad.addColorStop(1, '#26211c');
    }
    ctx.fillStyle = wallGrad;
    ctx.beginPath();
    ctx.moveTo(southPts[0].x, southPts[0].y);
    for (let i = 1; i < southPts.length; i++) ctx.lineTo(southPts[i].x, southPts[i].y);
    for (let i = southPts.length - 1; i >= 0; i--) {
      const botJ = (hashTerrain(seed + i * 9.1 + 211) - 0.5) * 4;
      ctx.lineTo(southPts[i].x + botJ * 0.5, southPts[i].y + h + botJ * 0.4);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(24, 18, 14, 0.78)';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // 斧劈皴不规则斜向石壁折痕（非等距直尺线！）
    ctx.strokeStyle = 'rgba(20, 15, 11, 0.34)';
    ctx.lineWidth = 1.3;
    for (let i = 1; i < southPts.length; i++) {
      const p0 = southPts[i];
      const slant = (hashTerrain(seed + i * 13.7) - 0.5) * 14;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y + 3);
      ctx.lineTo(p0.x + slant * 0.6, p0.y + h * 0.55);
      ctx.lineTo(p0.x + slant, p0.y + h - 2);
      ctx.stroke();
    }

    // 6C. 抬升顶面（带柔和水墨受光渐变 + 枯笔岩面石纹）
    const topGrad = ctx.createLinearGradient(pl.x1, pl.y1 - h, pl.x2, pl.y2 - h);
    if (pl.style === 'frost') {
      topGrad.addColorStop(0, '#e6eef4'); topGrad.addColorStop(1, '#cbd8e2');
    } else if (pl.style === 'wood') {
      topGrad.addColorStop(0, '#886544'); topGrad.addColorStop(1, '#63462c');
    } else if (pl.style === 'sand') {
      topGrad.addColorStop(0, '#e0cca8'); topGrad.addColorStop(1, '#c6ae88');
    } else {
      topGrad.addColorStop(0, '#cbc0ab'); topGrad.addColorStop(1, '#a99d88');
    }
    ctx.fillStyle = topGrad;
    tracePolyPath(ctx, topPoly);
    ctx.fill();
    ctx.strokeStyle = 'rgba(28, 22, 16, 0.76)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 顶面风化裂纹、积沙柔晕与北侧天光留白（告别纯色大块贴图）
    ctx.save();
    tracePolyPath(ctx, topPoly);
    ctx.clip();
    const crackN = Math.max(2, Math.floor(pw / 95));
    ctx.strokeStyle = 'rgba(38, 28, 18, 0.24)';
    ctx.lineWidth = 1.1;
    for (let ci = 0; ci < crackN; ci++) {
      const cx0 = pl.x1 + 22 + ((ci + 0.4) / crackN) * (pw - 44);
      const cy0 = pl.y1 - h + 14 + hashTerrain(seed + ci * 13.7) * (ph - 28);
      const len = 24 + hashTerrain(seed + ci * 29.3) * 34;
      ctx.beginPath();
      ctx.moveTo(cx0, cy0);
      ctx.quadraticCurveTo(cx0 + len * 0.45, cy0 + (hashTerrain(seed + ci * 5.1) - 0.5) * 14, cx0 + len, cy0 + (hashTerrain(seed + ci * 8.3) - 0.5) * 10);
      ctx.stroke();
    }
    const rimShade = ctx.createLinearGradient(0, pl.y2 - h - 18, 0, pl.y2 - h + 4);
    rimShade.addColorStop(0, 'rgba(36, 26, 18, 0)');
    rimShade.addColorStop(1, 'rgba(36, 26, 18, 0.22)');
    ctx.fillStyle = rimShade;
    ctx.fillRect(pl.x1, pl.y2 - h - 18, pw, 22);
    ctx.restore();

    ctx.strokeStyle = 'rgba(255, 248, 232, 0.46)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(pl.x1 + 14, pl.y1 - h + 4);
    ctx.quadraticCurveTo(pl.x1 + pw * 0.5, pl.y1 - h + 1, pl.x2 - 14, pl.y1 - h + 4);
    ctx.stroke();

    // 崖脚自然散落风化碎石（锚定高台与地面衔接）
    const screeCnt = Math.max(3, Math.floor(pw / 56));
    for (let si = 0; si < screeCnt; si++) {
      const sx = pl.x1 + 14 + (si / Math.max(1, screeCnt - 1)) * (pw - 28) + (hashTerrain(seed + si * 19.1) - 0.5) * 16;
      const sy = pl.y2 + 4 + hashTerrain(seed + si * 23.7) * 11;
      const sr = 3.2 + hashTerrain(seed + si * 31.3) * 5.2;
      ctx.fillStyle = pl.style === 'frost' ? 'rgba(66, 82, 98, 0.56)' : 'rgba(66, 52, 38, 0.52)';
      ctx.beginPath();
      ctx.ellipse(sx, sy, sr, sr * 0.48, (hashTerrain(seed + si * 7.7) - 0.5) * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 7. 风化古石阶（第 1 幕弓手台石阶已由 terrainEngine 离屏烘焙，此处仅绘外延区域石阶）
  for (const st of stage.stairs || []) {
    if (stage.act1Terrain && st.x1 >= 1400 && st.x2 <= 1520 && st.y1 >= 340 && st.y2 <= 440) continue;
    if (!rectInView(st, 140)) continue;
    const sw = st.x2 - st.x1, sh = st.y2 - st.y1;
    const steps = 5;
    const sSeed = st.x1 * 0.13 + st.y1 * 0.17;
    ctx.fillStyle = 'rgba(24, 18, 12, 0.22)';
    ctx.beginPath();
    ctx.ellipse((st.x1 + st.x2) * 0.5 + 8, st.y2 + 6, sw * 0.58, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    for (let k = 0; k < steps; k++) {
      const u = k / steps;
      const lift = u * 24;
      const jit = (hashTerrain(sSeed + k * 7.1) - 0.5) * 4.0;
      const shade = 0.88 + u * 0.16;
      const topR = Math.round(176 * shade), topG = Math.round(160 * shade), topB = Math.round(134 * shade);
      const sideR = Math.round(112 * shade), sideG = Math.round(98 * shade), sideB = Math.round(78 * shade);
      if (st.dir === 'east' || st.dir === 'west') {
        const bx = st.dir === 'east' ? (st.x1 + u * sw) : (st.x2 - (u + 1 / steps) * sw);
        const tw = sw / steps + 3;
        const ty = st.y1 - lift + jit * 0.35;
        const th = sh - 2;
        ctx.fillStyle = `rgb(${sideR},${sideG},${sideB})`;
        ctx.fillRect(bx + 1, ty + th - 2, tw - 1, 7);
        const poly = buildOrganicRockPolygon(bx, ty, bx + tw, ty + th, sSeed + k * 19.3, { jitter: 2.2, step: 22 });
        ctx.fillStyle = `rgb(${topR},${topG},${topB})`;
        tracePolyPath(ctx, poly);
        ctx.fill();
        ctx.strokeStyle = 'rgba(34, 26, 18, 0.58)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(248, 238, 214, 0.40)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(bx + 3, ty + 2.5);
        ctx.lineTo(bx + tw - 3, ty + 2.5);
        ctx.stroke();
      } else {
        const by = st.dir === 'north' ? (st.y2 - (u + 1 / steps) * sh) : (st.y1 + u * sh);
        const th = sh / steps + 3;
        const tx = st.x1 + jit * 0.45;
        const ty = by - lift * 0.65;
        ctx.fillStyle = `rgb(${sideR},${sideG},${sideB})`;
        ctx.fillRect(tx + 1, ty + th - 2, sw - 2, 6);
        const poly = buildOrganicRockPolygon(tx, ty, tx + sw - 2, ty + th, sSeed + k * 23.1, { jitter: 2.2, step: 22 });
        ctx.fillStyle = `rgb(${topR},${topG},${topB})`;
        tracePolyPath(ctx, poly);
        ctx.fill();
        ctx.strokeStyle = 'rgba(34, 26, 18, 0.58)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

/** 沿点列描出柔和流畅的二次贝塞尔曲线（起点已 moveTo 或内部自动起笔） */
function traceSmoothCurve(ctx, pts, moveFirst = true) {
  if (!pts.length) return;
  if (moveFirst) ctx.moveTo(pts[0].x, pts[0].y);
  else ctx.lineTo(pts[0].x, pts[0].y);
  if (pts.length === 2) {
    ctx.lineTo(pts[1].x, pts[1].y);
    return;
  }
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) * 0.5;
    const my = (pts[i].y + pts[i + 1].y) * 0.5;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
}

/**
 * 3/4 水墨山水外围山体与皴法崖壁层（严格锚定固定世界坐标格点，零镜头抖动、零生硬拼缝）
 * - 外围不可通行山体：透宣纸肌理的淡墨底晕 + 多层叠嶂远山积墨 + 山腰留白谷岚
 * - 四向崖壁：平滑有机岩脊 + 淡墨羽化融入山体 + 斧劈皴岩面 + 坡脚散落风化碎石
 * - 拐角岩峰：在横纵崖壁交汇处自然叠绘水墨突岩与薄雾，消除直角接缝
 */
function drawWorldOuterBoundaryLayer(ctx, stage, viewRect, silhouetteOnly) {
  const rectInView = (x1, y1, x2, y2, m = 200) =>
    (!viewRect || (x2 >= viewRect.x1 - m && x1 <= viewRect.x2 + m && y2 >= viewRect.y1 - m && y1 <= viewRect.y2 + m));

  const paletteOf = (style) => {
    if (style === 'frost') {
      return {
        massBase: 'rgba(66, 82, 98, 0.50)',
        ridgeRgb: '48, 62, 78',
        mistRgb: '234, 242, 248',
        wallTopRgb: '116, 134, 150',
        wallMidRgb: '72, 88, 104',
        wallBotRgb: '38, 48, 60',
        inkRgb: '26, 34, 44',
        crestRgb: '236, 244, 250',
        screeRgb: '58, 72, 86',
      };
    }
    if (style === 'canal') {
      return {
        massBase: 'rgba(18, 26, 33, 0.78)',
        ridgeRgb: '12, 18, 24',
        mistRgb: '108, 134, 148',
        wallTopRgb: '48, 60, 68',
        wallMidRgb: '28, 36, 44',
        wallBotRgb: '14, 20, 26',
        inkRgb: '10, 14, 18',
        crestRgb: '116, 136, 148',
        screeRgb: '24, 34, 40',
      };
    }
    if (style === 'burnt') {
      return {
        massBase: 'rgba(54, 36, 28, 0.60)',
        ridgeRgb: '38, 24, 18',
        mistRgb: '198, 152, 114',
        wallTopRgb: '98, 72, 56',
        wallMidRgb: '64, 46, 35',
        wallBotRgb: '30, 20, 16',
        inkRgb: '22, 14, 10',
        crestRgb: '192, 152, 116',
        screeRgb: '46, 32, 24',
      };
    }
    // 大漠赤沙主色调：温润茶墨透生宣，与沙地自然呼应
    return {
      massBase: 'rgba(78, 62, 46, 0.48)',
      ridgeRgb: '56, 44, 32',
      mistRgb: '238, 224, 196',
      wallTopRgb: '132, 110, 84',
      wallMidRgb: '86, 70, 52',
      wallBotRgb: '44, 34, 25',
      inkRgb: '30, 22, 16',
      crestRgb: '234, 218, 188',
      screeRgb: '68, 54, 40',
    };
  };

  // 按固定世界格点采样可见区间（镜头任意小数平移时顶点 0.000px 漂移！）
  const sampleFixedLattice = (eStart, eEnd, visMin, visMax, step) => {
    const lo = Math.max(eStart, visMin);
    const hi = Math.min(eEnd, visMax);
    if (hi <= lo) return [];
    const coords = [];
    const kFirst = Math.floor(lo / step);
    const kLast = Math.ceil(hi / step);
    const startPt = Math.max(eStart, kFirst * step);
    coords.push(startPt);
    for (let k = kFirst + 1; k < kLast; k++) {
      const v = k * step;
      if (v > startPt + 2 && v < eEnd - 2) coords.push(v);
    }
    const endPt = Math.min(eEnd, kLast * step);
    if (endPt > coords[coords.length - 1] + 0.5) coords.push(endPt);
    return coords;
  };

  ctx.save();

  // =========================================================================
  // 1. 外围不可通行水墨山体（透宣纸底晕 + 多层叠嶂远山积墨 + 山腰留白岚雾）
  // =========================================================================
  for (const m of WORLD_OUTER_MASSES) {
    if (!rectInView(m.x1, m.y1, m.x2, m.y2, 120)) continue;
    const pal = paletteOf(m.style);
    const cx1 = viewRect ? Math.max(m.x1, viewRect.x1 - 160) : m.x1;
    const cy1 = viewRect ? Math.max(m.y1, viewRect.y1 - 160) : m.y1;
    const cx2 = viewRect ? Math.min(m.x2, viewRect.x2 + 160) : m.x2;
    const cy2 = viewRect ? Math.min(m.y2, viewRect.y2 + 160) : m.y2;
    if (cx2 <= cx1 || cy2 <= cy1) continue;

    // 1A. 温润半透水墨底晕（保留生宣肌理，彻底告别平涂黑泥块！）
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : pal.massBase;
    ctx.fillRect(cx1 - 2, cy1 - 2, cx2 - cx1 + 4, cy2 - cy1 + 4);

    if (!silhouetteOnly) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(cx1 - 2, cy1 - 2, cx2 - cx1 + 4, cy2 - cy1 + 4);
      ctx.clip();

      // 1B. 叠嶂远山层（按固定世界行距 128px、水平格点 112px 生成连续起伏山峦，山脊浓墨、山腰淡墨留白！）
      const rowStep = 128;
      const colStep = 112;
      const rStart = Math.floor((cy1 - 90) / rowStep);
      const rEnd = Math.ceil((cy2 + 120) / rowStep);
      const cStart = Math.floor((cx1 - 120) / colStep);
      const cEnd = Math.ceil((cx2 + 120) / colStep);

      for (let r = rStart; r <= rEnd; r++) {
        const baseY = r * rowStep;
        const pts = [];
        for (let c = cStart; c <= cEnd; c++) {
          const px = c * colStep + (r & 1 ? 56 : 0);
          const h1 = Math.sin(px * 0.0052 + r * 2.13) * 28;
          const h2 = (hashTerrain(c * 7.31 + r * 19.7) - 0.5) * 32;
          pts.push({ x: px, y: baseY + h1 + h2 });
        }
        if (pts.length < 2) continue;

        // 墨晕山坡（自山脊向下淡出成山腰岚雾）
        const ridgeAlpha = 0.28 + ((Math.abs(r) % 3) * 0.06);
        const mg = ctx.createLinearGradient(0, baseY - 46, 0, baseY + rowStep * 0.92);
        mg.addColorStop(0, `rgba(${pal.ridgeRgb}, ${ridgeAlpha.toFixed(2)})`);
        mg.addColorStop(0.52, `rgba(${pal.ridgeRgb}, ${(ridgeAlpha * 0.36).toFixed(2)})`);
        mg.addColorStop(1, `rgba(${pal.mistRgb}, 0.14)`);

        ctx.fillStyle = mg;
        ctx.beginPath();
        traceSmoothCurve(ctx, pts, true);
        ctx.lineTo(pts[pts.length - 1].x, baseY + rowStep + 24);
        ctx.lineTo(pts[0].x, baseY + rowStep + 24);
        ctx.closePath();
        ctx.fill();

        // 山脊干笔焦墨枯线（极克制，呼应宋元山水笔意）
        ctx.strokeStyle = `rgba(${pal.inkRgb}, 0.24)`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        traceSmoothCurve(ctx, pts, true);
        ctx.stroke();

        // 山脊下方淡淡宣纸留白雾线
        ctx.strokeStyle = `rgba(${pal.mistRgb}, 0.18)`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        traceSmoothCurve(ctx, pts.map((p) => ({ x: p.x, y: p.y + 4 })), true);
        ctx.stroke();
      }

      // 1C. 稀疏点苔墨点（固定世界坐标，打破大面积均匀感）
      const dotStep = 148;
      const dx0 = Math.floor(cx1 / dotStep) * dotStep;
      const dy0 = Math.floor(cy1 / dotStep) * dotStep;
      ctx.fillStyle = `rgba(${pal.inkRgb}, 0.18)`;
      for (let y = dy0; y < cy2 + dotStep; y += dotStep) {
        for (let x = dx0; x < cx2 + dotStep; x += dotStep) {
          const h = hashTerrain(x * 0.037 + y * 0.053);
          if (h < 0.42) continue;
          const ox = (hashTerrain(x * 0.11 + y * 0.07) - 0.5) * 86;
          const oy = (hashTerrain(x * 0.07 + y * 0.13) - 0.5) * 86;
          const rx = 3.2 + (h - 0.42) * 8;
          ctx.beginPath();
          ctx.ellipse(x + ox, y + oy, rx, rx * 0.48, (h - 0.5) * 0.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    }
  }

  // =========================================================================
  // 2. 沿 26 条精确碰撞边界绘制柔和过渡水墨崖壁（先东西纵崖，再南北横崖，层次自然！）
  // =========================================================================
  const orderedEdges = [
    ...WORLD_BOUNDARY_EDGES.filter((e) => e.side === 'west' || e.side === 'east'),
    ...WORLD_BOUNDARY_EDGES.filter((e) => e.side === 'south'),
    ...WORLD_BOUNDARY_EDGES.filter((e) => e.side === 'north'),
  ];

  for (const e of orderedEdges) {
    if (!rectInView(Math.min(e.x1, e.x2), Math.min(e.y1, e.y2), Math.max(e.x1, e.x2), Math.max(e.y1, e.y2), 200)) continue;
    const pal = paletteOf(e.style);
    const seed = e.x1 * 0.13 + e.y1 * 0.19 + (e.side.charCodeAt(0) * 7);

    if (e.side === 'north') {
      const visMin = viewRect ? (viewRect.x1 - 150) : e.x1;
      const visMax = viewRect ? (viewRect.x2 + 150) : e.x2;
      const xs = sampleFixedLattice(e.x1, e.x2, visMin, visMax, 52);
      if (xs.length < 2) continue;
      const xStart = xs[0], xEnd = xs[xs.length - 1];
      const y = e.y1;
      const wallH = 66;

      // 2A. 坡脚宽柔沙影与碎石散墨（让崖脚自然长在沙地上）
      if (!silhouetteOnly) {
        const sh = ctx.createLinearGradient(0, y - 8, 0, y + 48);
        sh.addColorStop(0, `rgba(${pal.inkRgb}, 0.34)`);
        sh.addColorStop(0.45, `rgba(${pal.wallMidRgb}, 0.14)`);
        sh.addColorStop(1, `rgba(${pal.wallMidRgb}, 0)`);
        ctx.fillStyle = sh;
        ctx.fillRect(xStart - 12, y - 8, xEnd - xStart + 24, 56);
      }

      const topPts = [];
      const midPts = [];
      const botPts = [];
      for (const px of xs) {
        const key = Math.round(px);
        const endScale = (px === e.x1 || px === e.x2) ? 0.25 : 1.0;
        const wave = Math.sin(px * 0.011 + seed) * 9 * endScale;
        const hJit = (hashTerrain(seed + key * 0.031) - 0.5) * 16 * endScale;
        const bJit = (hashTerrain(seed + key * 0.047 + 19) - 0.5) * 7 * endScale;
        const ty = y - wallH + wave + hJit;
        const by = y + 3 + bJit;
        topPts.push({ x: px, y: ty, key });
        midPts.push({ x: px, y: (ty + by) * 0.52 + (hashTerrain(seed + key * 0.061) - 0.5) * 7 });
        botPts.push({ x: px, y: by, key });
      }

      // 2B. 顶缘向上羽化入山体的淡墨过渡雾带（彻底消除崖顶与深色山体之间的割裂硬线！）
      if (!silhouetteOnly) {
        const blendTop = ctx.createLinearGradient(0, y - wallH - 36, 0, y - wallH + 14);
        blendTop.addColorStop(0, `rgba(${pal.ridgeRgb}, 0)`);
        blendTop.addColorStop(0.65, `rgba(${pal.wallTopRgb}, 0.36)`);
        blendTop.addColorStop(1, `rgba(${pal.wallMidRgb}, 0.55)`);
        ctx.fillStyle = blendTop;
        ctx.beginPath();
        ctx.moveTo(xStart, y - wallH - 34);
        ctx.lineTo(xEnd, y - wallH - 34);
        ctx.lineTo(topPts[topPts.length - 1].x, topPts[topPts.length - 1].y + 12);
        for (let i = topPts.length - 1; i >= 0; i--) ctx.lineTo(topPts[i].x, topPts[i].y + 12);
        ctx.closePath();
        ctx.fill();
      }

      // 2C. 柔和起伏崖壁主体（平滑曲线 + 多层渐变）
      const wg = ctx.createLinearGradient(0, y - wallH - 12, 0, y + 8);
      if (silhouetteOnly) {
        wg.addColorStop(0, INK.CHAR); wg.addColorStop(1, INK.CHAR);
      } else {
        wg.addColorStop(0, `rgba(${pal.wallTopRgb}, 0.72)`);
        wg.addColorStop(0.45, `rgba(${pal.wallMidRgb}, 0.88)`);
        wg.addColorStop(0.88, `rgba(${pal.wallBotRgb}, 0.90)`);
        wg.addColorStop(1, `rgba(${pal.wallBotRgb}, 0.25)`);
      }
      ctx.fillStyle = wg;
      ctx.beginPath();
      traceSmoothCurve(ctx, topPts, true);
      traceSmoothCurve(ctx, [...botPts].reverse(), false);
      ctx.closePath();
      ctx.fill();

      if (!silhouetteOnly) {
        // 2D. 积墨斧劈皴岩面（交替暗面与受光棱面，摒弃等距黑竖线！）
        ctx.save();
        ctx.beginPath();
        traceSmoothCurve(ctx, topPts, true);
        traceSmoothCurve(ctx, [...botPts].reverse(), false);
        ctx.closePath();
        ctx.clip();

        for (let i = 0; i < topPts.length - 1; i++) {
          const t0 = topPts[i], t1 = topPts[i + 1];
          const b0 = botPts[i], b1 = botPts[i + 1];
          const m0 = midPts[i], m1 = midPts[i + 1];
          const hVal = hashTerrain(seed + t0.key * 0.083);
          const slant = (hVal - 0.5) * 18;

          // 阴面水墨岩块（每隔一段自然积墨）
          if (hVal > 0.42) {
            ctx.fillStyle = `rgba(${pal.inkRgb}, ${(0.10 + (hVal - 0.42) * 0.34).toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(t0.x, t0.y);
            ctx.lineTo(t1.x, t1.y);
            ctx.lineTo(b1.x + slant * 0.5, b1.y);
            ctx.lineTo(b0.x + slant * 0.5, b0.y);
            ctx.closePath();
            ctx.fill();
          }

          // 横向岩层断笔皴纹
          if (hVal < 0.68) {
            ctx.strokeStyle = `rgba(${pal.inkRgb}, 0.22)`;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(m0.x + 4, m0.y);
            ctx.quadraticCurveTo((m0.x + m1.x) * 0.5, m0.y + (hVal - 0.35) * 8, m1.x - 4, m1.y);
            ctx.stroke();
          }

          // 斜向披麻/斧劈干笔皴丝
          ctx.strokeStyle = `rgba(${pal.inkRgb}, ${(0.16 + hVal * 0.22).toFixed(2)})`;
          ctx.lineWidth = 1.1 + hVal * 0.9;
          ctx.beginPath();
          ctx.moveTo(t0.x + 6, t0.y + 4);
          ctx.quadraticCurveTo(t0.x + slant * 0.55, (t0.y + b0.y) * 0.52, b0.x + slant, b0.y - 3);
          ctx.stroke();
        }
        ctx.restore();

        // 2E. 柔和受光崖顶留白 + 断续飞白崖脚墨线 + 坡脚散落风化碎石
        ctx.strokeStyle = `rgba(${pal.crestRgb}, 0.34)`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        traceSmoothCurve(ctx, topPts.map((p) => ({ x: p.x, y: p.y + 3 })), true);
        ctx.stroke();

        for (let i = 0; i < botPts.length - 1; i++) {
          const b0 = botPts[i], b1 = botPts[i + 1];
          const hv = hashTerrain(seed + b0.key * 0.123);
          ctx.strokeStyle = `rgba(${pal.inkRgb}, ${(0.42 + hv * 0.36).toFixed(2)})`;
          ctx.lineWidth = 1.1 + hv * 1.4;
          ctx.beginPath();
          ctx.moveTo(b0.x, b0.y);
          ctx.quadraticCurveTo((b0.x + b1.x) * 0.5, (b0.y + b1.y) * 0.5 + (hv - 0.5) * 3, b1.x, b1.y);
          ctx.stroke();

          // 坡脚自然碎石与风沙小块
          if (hv > 0.52) {
            const sx = (b0.x + b1.x) * 0.5 + (hv - 0.7) * 24;
            const sy = b0.y + 6 + (hv - 0.5) * 26;
            const sr = 3.5 + (hv - 0.5) * 9;
            ctx.fillStyle = `rgba(${pal.screeRgb}, 0.56)`;
            ctx.beginPath();
            ctx.ellipse(sx, sy, sr, sr * 0.46, (hv - 0.5) * 0.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    } else if (e.side === 'south') {
      const visMin = viewRect ? (viewRect.x1 - 150) : e.x1;
      const visMax = viewRect ? (viewRect.x2 + 150) : e.x2;
      const xs = sampleFixedLattice(e.x1, e.x2, visMin, visMax, 52);
      if (xs.length < 2) continue;
      const xStart = xs[0], xEnd = xs[xs.length - 1];
      const y = e.y1;

      const crestPts = [];
      for (const px of xs) {
        const key = Math.round(px);
        const endScale = (px === e.x1 || px === e.x2) ? 0.25 : 1.0;
        const jit = (Math.sin(px * 0.013 + seed) * 5 + (hashTerrain(seed + key * 0.037) - 0.5) * 9) * endScale;
        crestPts.push({ x: px, y: y - 3 + jit, key });
      }

      // 向北侧沙地微晕淡影，过渡自然
      if (!silhouetteOnly) {
        const nSh = ctx.createLinearGradient(0, y - 22, 0, y + 4);
        nSh.addColorStop(0, `rgba(${pal.inkRgb}, 0)`);
        nSh.addColorStop(1, `rgba(${pal.inkRgb}, 0.22)`);
        ctx.fillStyle = nSh;
        ctx.fillRect(xStart, y - 22, xEnd - xStart, 26);
      }

      const sg = ctx.createLinearGradient(0, y - 8, 0, y + 46);
      if (silhouetteOnly) {
        sg.addColorStop(0, INK.CHAR); sg.addColorStop(1, INK.CHAR);
      } else {
        sg.addColorStop(0, `rgba(${pal.wallMidRgb}, 0.86)`);
        sg.addColorStop(0.55, `rgba(${pal.wallBotRgb}, 0.55)`);
        sg.addColorStop(1, `rgba(${pal.ridgeRgb}, 0)`);
      }
      ctx.fillStyle = sg;
      ctx.beginPath();
      traceSmoothCurve(ctx, crestPts, true);
      ctx.lineTo(xEnd, y + 46);
      ctx.lineTo(xStart, y + 46);
      ctx.closePath();
      ctx.fill();

      if (!silhouetteOnly) {
        ctx.strokeStyle = `rgba(${pal.crestRgb}, 0.36)`;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        traceSmoothCurve(ctx, crestPts.map((p) => ({ x: p.x, y: p.y + 3 })), true);
        ctx.stroke();
        for (let i = 0; i < crestPts.length - 1; i++) {
          const c0 = crestPts[i], c1 = crestPts[i + 1];
          const hv = hashTerrain(seed + c0.key * 0.097);
          ctx.strokeStyle = `rgba(${pal.inkRgb}, ${(0.45 + hv * 0.35).toFixed(2)})`;
          ctx.lineWidth = 1.2 + hv * 1.2;
          ctx.beginPath();
          ctx.moveTo(c0.x, c0.y);
          ctx.lineTo(c1.x, c1.y);
          ctx.stroke();
        }
      }
    } else {
      // 西侧 / 东侧纵向山崖：向外侧自然羽化融入外围山体，向可通行沙地散落柔和坡脚影与碎石！
      const visMin = viewRect ? (viewRect.y1 - 150) : e.y1;
      const visMax = viewRect ? (viewRect.y2 + 150) : e.y2;
      const ys = sampleFixedLattice(e.y1, e.y2, visMin, visMax, 48);
      if (ys.length < 2) continue;
      const yStart = ys[0], yEnd = ys[ys.length - 1];
      const x = e.x1;
      const inward = e.side === 'west' ? 1 : -1;
      const cliffDepth = 58;

      if (!silhouetteOnly) {
        const shG = ctx.createLinearGradient(x - inward * 6, 0, x + inward * 46, 0);
        shG.addColorStop(0, `rgba(${pal.inkRgb}, 0.32)`);
        shG.addColorStop(0.5, `rgba(${pal.wallMidRgb}, 0.12)`);
        shG.addColorStop(1, `rgba(${pal.wallMidRgb}, 0)`);
        ctx.fillStyle = shG;
        ctx.fillRect(inward === 1 ? (x - 6) : (x - 46), yStart - 6, 52, yEnd - yStart + 12);
      }

      const innerPts = [];
      const outerPts = [];
      for (const py of ys) {
        const key = Math.round(py);
        const endScale = (py === e.y1 || py === e.y2) ? 0.25 : 1.0;
        const wave = Math.sin(py * 0.012 + seed) * 7 * endScale;
        const jIn = (hashTerrain(seed + key * 0.041) - 0.5) * 10 * endScale;
        const jOut = (hashTerrain(seed + key * 0.029 + 31) - 0.5) * 14 * endScale;
        innerPts.push({ x: x - inward * 2 + wave * 0.6 + jIn, y: py, key });
        outerPts.push({ x: x - inward * cliffDepth + wave + jOut, y: py, key });
      }

      // 横向多段渐变：外沿 alpha=0 丝滑融进深色山体，彻底告别直尺硬边！
      const sideG = ctx.createLinearGradient(x - inward * cliffDepth, 0, x + inward * 8, 0);
      if (silhouetteOnly) {
        sideG.addColorStop(0, INK.CHAR); sideG.addColorStop(1, INK.CHAR);
      } else {
        sideG.addColorStop(0, `rgba(${pal.ridgeRgb}, 0)`);
        sideG.addColorStop(0.32, `rgba(${pal.wallTopRgb}, 0.68)`);
        sideG.addColorStop(0.76, `rgba(${pal.wallBotRgb}, 0.88)`);
        sideG.addColorStop(1, `rgba(${pal.wallBotRgb}, 0.20)`);
      }
      ctx.fillStyle = sideG;
      ctx.beginPath();
      traceSmoothCurve(ctx, outerPts, true);
      traceSmoothCurve(ctx, [...innerPts].reverse(), false);
      ctx.closePath();
      ctx.fill();

      if (!silhouetteOnly) {
        ctx.save();
        ctx.beginPath();
        traceSmoothCurve(ctx, outerPts, true);
        traceSmoothCurve(ctx, [...innerPts].reverse(), false);
        ctx.closePath();
        ctx.clip();

        for (let i = 0; i < innerPts.length - 1; i++) {
          const ip0 = innerPts[i], ip1 = innerPts[i + 1];
          const op0 = outerPts[i], op1 = outerPts[i + 1];
          const hv = hashTerrain(seed + ip0.key * 0.071);
          if (hv > 0.44) {
            ctx.fillStyle = `rgba(${pal.inkRgb}, ${(0.10 + (hv - 0.44) * 0.30).toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(op0.x, op0.y); ctx.lineTo(op1.x, op1.y);
            ctx.lineTo(ip1.x, ip1.y); ctx.lineTo(ip0.x, ip0.y);
            ctx.closePath();
            ctx.fill();
          }
          ctx.strokeStyle = `rgba(${pal.inkRgb}, ${(0.16 + hv * 0.22).toFixed(2)})`;
          ctx.lineWidth = 1.1 + hv * 0.8;
          ctx.beginPath();
          ctx.moveTo(op0.x + inward * 12, op0.y - 4);
          ctx.quadraticCurveTo((op0.x + ip0.x) * 0.5, ip0.y - 2 + (hv - 0.5) * 10, ip0.x, ip0.y + 4);
          ctx.stroke();
        }
        ctx.restore();

        // 受光岩脊柔光 + 断续干笔崖脚线 + 坡脚碎石
        ctx.strokeStyle = `rgba(${pal.crestRgb}, 0.30)`;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        traceSmoothCurve(ctx, outerPts.map((p) => ({ x: p.x + inward * 20, y: p.y })), true);
        ctx.stroke();

        for (let i = 0; i < innerPts.length - 1; i++) {
          const p0 = innerPts[i], p1 = innerPts[i + 1];
          const hv = hashTerrain(seed + p0.key * 0.117);
          ctx.strokeStyle = `rgba(${pal.inkRgb}, ${(0.42 + hv * 0.34).toFixed(2)})`;
          ctx.lineWidth = 1.1 + hv * 1.3;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();

          if (hv > 0.54) {
            const sx = p0.x + inward * (7 + (hv - 0.5) * 24);
            const sy = (p0.y + p1.y) * 0.5;
            const sr = 3.2 + (hv - 0.5) * 8;
            ctx.fillStyle = `rgba(${pal.screeRgb}, 0.54)`;
            ctx.beginPath();
            ctx.ellipse(sx, sy, sr, sr * 0.48, (hv - 0.5) * 0.7, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
  }

  // =========================================================================
  // 2.5 崖壁地貌过渡缝收口（在沙崖↔暗渠壁 / 沙崖↔霜壁交接处柔墨羽化并叠岩遮缝，消灭横切硬线！）
  // =========================================================================
  if (!silhouetteOnly) {
    const seamMap = new Map();
    for (const e of WORLD_BOUNDARY_EDGES) {
      for (const [px, py] of [[e.x1, e.y1], [e.x2, e.y2]]) {
        const k = `${e.side}|${Math.round(px)}|${Math.round(py)}`;
        if (!seamMap.has(k)) seamMap.set(k, { side: e.side, x: px, y: py, styles: new Set() });
        seamMap.get(k).styles.add(e.style);
      }
    }
    for (const sm of seamMap.values()) {
      if (sm.styles.size < 2) continue;
      if (!rectInView(sm.x - 160, sm.y - 160, sm.x + 160, sm.y + 160, 120)) continue;
      const stArr = Array.from(sm.styles);
      const pA = paletteOf(stArr[0]);
      const pB = paletteOf(stArr[1]);
      if (sm.side === 'west' || sm.side === 'east') {
        const inward = sm.side === 'west' ? 1 : -1;
        const bx = sm.side === 'west' ? (sm.x - 360) : sm.x;
        const blendG = ctx.createLinearGradient(0, sm.y - 95, 0, sm.y + 95);
        blendG.addColorStop(0, `rgba(${pA.wallMidRgb}, 0)`);
        blendG.addColorStop(0.5, `rgba(${pB.wallBotRgb}, 0.58)`);
        blendG.addColorStop(1, `rgba(${pB.wallBotRgb}, 0)`);
        ctx.fillStyle = blendG;
        ctx.fillRect(bx, sm.y - 95, 360, 190);
        const rx = sm.x - inward * 18;
        const poly = buildOrganicRockPolygon(rx - 26, sm.y - 24, rx + 26, sm.y + 24, sm.x * 0.11 + sm.y * 0.17, { jitter: 7, step: 16 });
        ctx.fillStyle = `rgba(${pB.wallMidRgb}, 0.86)`;
        tracePolyPath(ctx, poly);
        ctx.fill();
        ctx.strokeStyle = `rgba(${pB.inkRgb}, 0.42)`;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else {
        const by = sm.side === 'north' ? (sm.y - 320) : sm.y;
        const blendG = ctx.createLinearGradient(sm.x - 95, 0, sm.x + 95, 0);
        blendG.addColorStop(0, `rgba(${pA.wallMidRgb}, 0)`);
        blendG.addColorStop(0.5, `rgba(${pB.wallBotRgb}, 0.52)`);
        blendG.addColorStop(1, `rgba(${pB.wallBotRgb}, 0)`);
        ctx.fillStyle = blendG;
        ctx.fillRect(sm.x - 95, by, 190, 320);
      }
    }
  }

  // =========================================================================
  // 3. 水墨转角突岩与谷岚（柔和覆盖横纵崖壁交汇点，彻底消除 T 形接缝！）
  // =========================================================================
  if (!silhouetteOnly) {
    for (const c of WORLD_BOUNDARY_CORNERS) {
      if (!rectInView(c.x - 80, c.y - 80, c.x + 80, c.y + 80, 120)) continue;
      const pal = paletteOf(c.style);
      const offX = c.hasWest ? -22 : c.hasEast ? 22 : 0;
      const offY = c.hasNorth ? -22 : c.hasSouth ? 16 : 0;
      const rx = c.x + offX;
      const ry = c.y + offY;
      const cragSeed = Math.round(c.x) * 0.17 + Math.round(c.y) * 0.23;

      // 层叠风化水墨乱岩与碎石收口拐角（彻底去除难看的圆形径向黑晕与方石块！）
      const boulders = [
        { ox: -10, oy: -8, w: 30, h: 20, s: 1.1 },
        { ox: 12,  oy: 4,  w: 22, h: 15, s: 2.7 },
        { ox: -4,  oy: 10, w: 18, h: 12, s: 4.3 },
      ];
      for (const b of boulders) {
        const bx = rx + b.ox, by = ry + b.oy;
        const poly = buildOrganicRockPolygon(bx - b.w, by - b.h, bx + b.w, by + b.h * 0.85, cragSeed + b.s * 17, { jitter: 7.5, step: 16 });
        const rg = ctx.createLinearGradient(bx - b.w, by - b.h, bx + b.w, by + b.h);
        rg.addColorStop(0, `rgba(${pal.wallTopRgb}, 0.86)`);
        rg.addColorStop(0.58, `rgba(${pal.wallMidRgb}, 0.90)`);
        rg.addColorStop(1, `rgba(${pal.wallBotRgb}, 0.84)`);
        ctx.fillStyle = rg;
        tracePolyPath(ctx, poly);
        ctx.fill();
        ctx.strokeStyle = `rgba(${pal.inkRgb}, 0.50)`;
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.strokeStyle = `rgba(${pal.inkRgb}, 0.28)`;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(bx - b.w * 0.4, by - b.h * 0.35);
        ctx.lineTo(bx + b.w * 0.2, by + b.h * 0.3);
        ctx.stroke();
      }
    }
  }

  ctx.restore();
}

/** 绘制 3/4 俯视角无缝世界地面层（按视口动态裁剪，零全图无效重绘！） */
export function drawWorldGroundLayer(ctx, stage, silhouetteOnly, facts = null, viewRect = null) {
  const now = performance.now() * 0.001;
  const vx1 = viewRect ? viewRect.x1 - 240 : -1500;
  const vx2 = viewRect ? viewRect.x2 + 240 : 6500;
  const vy1 = viewRect ? viewRect.y1 - 240 : -1800;
  const vy2 = viewRect ? viewRect.y2 + 240 : 2700;

  if (!silhouetteOnly) {
    // 1. 外延荒漠 3/4 沙丘等高波纹（严格屏蔽暗渠 y>1640、霜崖 y<-740、水潭以及第 1 幕已烘焙区块，绝不跨地貌串线！）
    const rStart = Math.floor((vy1 - 155) / 146) - 1;
    const rEnd   = Math.ceil((vy2 - 155) / 146) + 1;
    const xStart = Math.floor(vx1 / 305) * 305;
    const xEnd   = vx2 + 305;
    for (let row = rStart; row <= rEnd; row++) {
      const baseY = 155 + row * 146;
      if (baseY > 1640 || baseY < -720) continue;
      for (let x = xStart; x < xEnd; x += 305) {
        const yOff = Math.sin(x * 0.006 + row * 1.7) * 26;
        const midX = x + 118;
        const midY = baseY + yOff - 14 + Math.cos(x * 0.009 + row) * 11;
        if (stage.act1Terrain && stage.act1Terrain.isInsideAct1BakedBounds(midX, midY)) continue;
        if (isActorInWater(stage, midX, midY, 0)) continue;
        drawCalligraphicRibbon(ctx, [
          { x, y: baseY + yOff },
          { x: midX, y: midY },
          { x: x + 238, y: baseY + yOff + 7 },
        ], { wStart: 0.6, wMid: 2.3, wEnd: 0.5, fillStyle: 'rgba(92, 74, 54, 0.13)', wobble: 0.24 });
      }
    }

    // 1.1 第 1 幕「赤沙断驿」规则构造离屏 512×512 水墨分块烘焙层（立体沙丘 / 真下沉干涸河床 / 院落青石 / 演武坪 / 弓手高台！）
    if (stage.act1Terrain) {
      stage.act1Terrain.drawAct1BakedTerrain(ctx, viewRect, silhouetteOnly);
    }

    // 1.2 动态随风轻摇的荒漠微枯草（第 1 幕内仅在 'sand' 表面动态绘制风摆小草；外延区保持完整微生态）
    const mStep = 176;
    const mx0 = Math.floor(vx1 / mStep) * mStep;
    const my0 = Math.floor(vy1 / mStep) * mStep;
    ctx.save();
    for (let gy = my0; gy <= vy2; gy += mStep) {
      for (let gx = mx0; gx <= vx2; gx += mStep) {
        const h1 = hashTerrain(gx * 0.031 + gy * 0.057);
        const h2 = hashTerrain(gx * 0.073 - gy * 0.041);
        const px = gx + (h1 - 0.5) * 130;
        const py = gy + (h2 - 0.5) * 124;
        if (py > 1660) continue;
        const inAct1 = Boolean(stage.act1Terrain && stage.act1Terrain.isInsideAct1BakedBounds(px, py));
        if (inAct1) {
          if (h1 < 0.34 && stage.act1Terrain.getSurfaceAt(px, py) === 'sand') {
            const swTiny = Math.sin(now * 2.2 + gx * 0.02) * 2.2 * stage.windGust;
            ctx.strokeStyle = 'rgba(78, 62, 44, 0.36)';
            ctx.lineWidth = 1.05;
            for (const [ox, hh, lean] of [[-4, 11, -5], [0, 14, 1], [4, 9, 6]]) {
              ctx.beginPath();
              ctx.moveTo(px + ox, py);
              ctx.quadraticCurveTo(px + ox + lean * 0.4 + swTiny * 0.4, py - hh * 0.6, px + ox + lean + swTiny, py - hh);
              ctx.stroke();
            }
          }
          continue;
        }
        const isFrost = py < -760;
        if (h1 > 0.56) {
          // 2~3 颗风化散落小石子
          ctx.fillStyle = isFrost ? 'rgba(92, 108, 124, 0.34)' : 'rgba(84, 68, 50, 0.30)';
          const r = 2.0 + (h2 * 3.2);
          ctx.beginPath(); ctx.ellipse(px, py, r * 1.3, r * 0.62, h2 * 1.4, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.ellipse(px + 9, py + 3, r * 0.85, r * 0.45, -h1, 0, Math.PI * 2); ctx.fill();
        } else if (h1 < 0.34 && !isFrost) {
          // 极稀疏写意枯草小簇（3 根细弧墨丝，增添大漠荒凉生机）
          const swTiny = Math.sin(now * 2.2 + gx * 0.02) * 2.2 * stage.windGust;
          ctx.strokeStyle = 'rgba(78, 62, 44, 0.36)';
          ctx.lineWidth = 1.05;
          for (const [ox, hh, lean] of [[-4, 11, -5], [0, 14, 1], [4, 9, 6]]) {
            ctx.beginPath();
            ctx.moveTo(px + ox, py);
            ctx.quadraticCurveTo(px + ox + lean * 0.4 + swTiny * 0.4, py - hh * 0.6, px + ox + lean + swTiny, py - hh);
            ctx.stroke();
          }
        } else if (h2 > 0.72) {
          // 淡墨干笔沙晕（丰富生宣沙地的手绘层次）
          ctx.fillStyle = isFrost ? 'rgba(156, 178, 198, 0.10)' : 'rgba(116, 94, 68, 0.075)';
          ctx.beginPath();
          ctx.ellipse(px, py, 28 + h1 * 24, 8 + h2 * 6, (h1 - 0.5) * 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();

    // 1.5 连续无缝地貌（雪崖、暗渠青石、浅水、冰面、火油沟、断崖深壑、立体高台与石阶！）
    drawSeamlessTerrainFeatures(ctx, stage, viewRect, facts, now);

    // 第 1 幕主域古道、干涸河床、院落石坪与演武坪已由 terrainEngine 离屏烘焙，仅无引擎时退回旧绘法
    const hubInView = !stage.act1Terrain && (!viewRect || (viewRect.x2 >= 0 && viewRect.x1 <= 2620 && viewRect.y2 >= 40 && viewRect.y1 <= 1040));
    if (hubInView) {
    // 2. 茶寮-篝火十字中心沙坪（视觉枢纽）
    const hubG = ctx.createRadialGradient(545, 515, 28, 545, 515, 235);
    hubG.addColorStop(0, 'rgba(138, 112, 82, 0.15)');
    hubG.addColorStop(0.65, 'rgba(116, 94, 68, 0.07)');
    hubG.addColorStop(1, 'rgba(116, 94, 68, 0)');
    ctx.fillStyle = hubG;
    ctx.beginPath();
    ctx.ellipse(545, 515, 250, 140, -0.06, 0, Math.PI * 2);
    ctx.fill();

    // 3A. 东向 · 断驿古道（双道车辙与压实黄土，直通院落与演武坪）
    drawCalligraphicRibbon(ctx, [
      { x: 350, y: 498 }, { x: 760, y: 510 }, { x: 1220, y: 504 },
      { x: 1685, y: 496 }, { x: 2140, y: 512 }, { x: 2450, y: 495 },
    ], { wStart: 16, wMid: 26, wEnd: 18, fillStyle: 'rgba(118, 94, 66, 0.11)', wobble: 0.25 });
    for (const dy of [-9, 9]) {
      drawCalligraphicRibbon(ctx, [
        { x: 360, y: 498 + dy }, { x: 840, y: 510 + dy }, { x: 1380, y: 502 + dy },
        { x: 1780, y: 498 + dy }, { x: 2240, y: 512 + dy },
      ], { wStart: 1.0, wMid: 2.0, wEnd: 0.9, fillStyle: 'rgba(84, 64, 46, 0.18)', wobble: 0.15 });
    }

    // 3B. 北向 · 荒碑古道（从茶寮/悬赏榜北延至北荒石碑阵，配风化青石踏板）
    drawCalligraphicRibbon(ctx, [
      { x: 525, y: 482 }, { x: 510, y: 368 }, { x: 492, y: 256 }, { x: 518, y: 128 },
    ], { wStart: 18, wMid: 22, wEnd: 14, fillStyle: 'rgba(104, 86, 64, 0.13)', wobble: 0.28 });
    for (const [sx, sy, rot] of [
      [522, 424, -0.10], [508, 362, 0.08], [496, 304, -0.14], [506, 242, 0.12], [516, 176, -0.06],
    ]) {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(rot);
      ctx.fillStyle = 'rgba(74, 60, 48, 0.20)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 18, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3C. 南向 · 干涸河床（从废茶棚南侧蜿蜒向南，淡青灰淤沙带 + 龟裂干纹）
    drawCalligraphicRibbon(ctx, [
      { x: 642, y: 626 }, { x: 602, y: 726 }, { x: 538, y: 834 }, { x: 468, y: 952 },
    ], { wStart: 22, wMid: 42, wEnd: 34, fillStyle: 'rgba(108, 102, 88, 0.16)', wobble: 0.35 });
    drawCalligraphicRibbon(ctx, [
      { x: 636, y: 634 }, { x: 598, y: 730 }, { x: 534, y: 838 }, { x: 466, y: 950 },
    ], { wStart: 1.6, wMid: 3.0, wEnd: 1.4, fillStyle: 'rgba(66, 56, 46, 0.20)', wobble: 0.30 });
    for (const [cx, cy] of [[612, 688], [578, 762], [534, 836], [492, 902]]) {
      ctx.save();
      ctx.strokeStyle = 'rgba(66, 54, 42, 0.20)';
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(cx - 18, cy - 4); ctx.lineTo(cx - 4, cy + 2); ctx.lineTo(cx + 15, cy - 5);
      ctx.moveTo(cx - 4, cy + 2); ctx.lineTo(cx + 4, cy + 12);
      ctx.stroke();
      ctx.restore();
    }

    // 3D. 西向 · 朔风沙道（从西口篝火向西出沙口）
    drawCalligraphicRibbon(ctx, [
      { x: 336, y: 506 }, { x: 224, y: 514 }, { x: 132, y: 502 }, { x: 82, y: 492 },
    ], { wStart: 16, wMid: 20, wEnd: 14, fillStyle: 'rgba(116, 92, 66, 0.12)', wobble: 0.24 });

    // 南墙苇沟隐约踩痕与踏石（从废茶棚后延伸至东石门外，留心观察即可一眼读出可借之道，无任何发光箭头）
    drawCalligraphicRibbon(ctx, [
      { x: 755, y: 604 }, { x: 960, y: 612 }, { x: 1180, y: 614 },
      { x: 1435, y: 612 }, { x: 1645, y: 604 }, { x: 1735, y: 564 },
    ], { wStart: 3.5, wMid: 8.5, wEnd: 3.0, fillStyle: 'rgba(72, 56, 40, 0.13)', wobble: 0.25 });
    for (const [sx, sy] of [[810, 608], [995, 614], [1165, 613], [1325, 614], [1455, 611], [1595, 607], [1700, 582]]) {
      ctx.save();
      ctx.fillStyle = 'rgba(64, 50, 38, 0.20)';
      ctx.beginPath();
      ctx.ellipse(sx, sy, 14, 4.2, 0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 断驿院落立体方坪铺石纹（y: 350..562，打破纯横向窄条感，呈现完整古驿院落格局）
    ctx.save();
    const yardG = ctx.createRadialGradient(1285, 458, 40, 1285, 458, 360);
    yardG.addColorStop(0, 'rgba(116, 96, 72, 0.11)');
    yardG.addColorStop(0.7, 'rgba(98, 80, 58, 0.05)');
    yardG.addColorStop(1, 'rgba(98, 80, 58, 0)');
    ctx.fillStyle = yardG;
    ctx.beginPath();
    ctx.ellipse(1285, 458, 365, 138, 0, 0, Math.PI * 2);
    ctx.fill();
    // 手凿风化残青石板（有机裂边 + 受光亮棱 + 缝隙积沙，彻底告别标准圆角矩形！）
    for (const [fx, fy, fw, fh, rot] of [
      [968, 435, 42, 18, -0.04], [1025, 392, 38, 17, 0.04], [1108, 428, 44, 18, 0.02],
      [1160, 386, 42, 18, -0.05], [1285, 402, 46, 19, 0.03], [1362, 438, 40, 17, -0.03],
      [1420, 390, 40, 17, -0.04], [1545, 406, 36, 16, 0.05], [1598, 488, 42, 18, -0.02],
      [1090, 470, 42, 18, -0.03], [1265, 474, 48, 20, 0.04], [1465, 478, 42, 18, -0.04],
      [1190, 532, 44, 18, 0.03], [1385, 536, 40, 17, -0.05],
    ]) {
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(rot);
      const slabPoly = buildOrganicRockPolygon(-fw * 0.5, -fh * 0.5, fw * 0.5, fh * 0.5, fx * 0.19 + fy * 0.11, { jitter: 2.6, step: 16 });
      ctx.fillStyle = 'rgba(92, 76, 58, 0.14)';
      tracePolyPath(ctx, slabPoly);
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 44, 32, 0.22)';
      ctx.lineWidth = 0.95;
      ctx.stroke();
      // 石板北沿淡淡受光边与中部微裂纹
      ctx.strokeStyle = 'rgba(248, 236, 210, 0.24)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-fw * 0.36, -fh * 0.34);
      ctx.lineTo(fw * 0.34, -fh * 0.30);
      ctx.stroke();
      if (hashTerrain(fx + fy) > 0.45) {
        ctx.strokeStyle = 'rgba(48, 36, 26, 0.22)';
        ctx.beginPath();
        ctx.moveTo(-fw * 0.12, -fh * 0.42);
        ctx.lineTo(fw * 0.06, fh * 0.05);
        ctx.lineTo(fw * 0.14, fh * 0.44);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();

    // 北墙外荒野绕行小径（y≈305，与南墙苇沟呼应形成双向立体绕行格局）
    drawCalligraphicRibbon(ctx, [
      { x: 845, y: 316 }, { x: 1080, y: 298 }, { x: 1320, y: 302 },
      { x: 1560, y: 312 }, { x: 1710, y: 368 },
    ], { wStart: 3.2, wMid: 8.0, wEnd: 3.0, fillStyle: 'rgba(86, 68, 50, 0.11)', wobble: 0.25 });

    // 东端演武坪残破水墨石环阵（断续飞白双弧 + 8 枚风化镇坪界石 + 场地旧刀痕，极具宗师决战仪式感！）
    ctx.save();
    const acx = 2085, acy = 512;
    const arenaG = ctx.createRadialGradient(acx, acy, 35, acx, acy, 320);
    arenaG.addColorStop(0, 'rgba(116, 92, 66, 0.11)');
    arenaG.addColorStop(0.75, 'rgba(92, 74, 54, 0.04)');
    arenaG.addColorStop(1, 'rgba(92, 74, 54, 0)');
    ctx.fillStyle = arenaG;
    ctx.beginPath(); ctx.ellipse(acx, acy, 325, 170, 0, 0, Math.PI * 2); ctx.fill();

    // 断续飞白外环与内环（非机械闭合细椭圆）
    const arcSegs = [[0.14, 1.38], [1.62, 2.94], [3.22, 4.52], [4.76, 6.08]];
    ctx.strokeStyle = 'rgba(64, 50, 36, 0.22)';
    ctx.lineWidth = 2.4;
    for (const [a0, a1] of arcSegs) {
      ctx.beginPath(); ctx.ellipse(acx, acy, 305, 158, 0, a0, a1); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(72, 58, 44, 0.14)';
    ctx.lineWidth = 1.3;
    for (const [a0, a1] of [[0.35, 2.55], [3.35, 5.75]]) {
      ctx.beginPath(); ctx.ellipse(acx, acy, 224, 112, 0, a0, a1); ctx.stroke();
    }
    // 8 枚环缘嵌入沙地的风化方界石
    for (let k = 0; k < 8; k++) {
      const ang = (k / 8) * Math.PI * 2 + 0.18;
      const sx = acx + Math.cos(ang) * 305;
      const sy = acy + Math.sin(ang) * 158;
      const sp = buildOrganicRockPolygon(sx - 12, sy - 6, sx + 12, sy + 6, k * 17.3 + 5, { jitter: 2.2, step: 12 });
      ctx.fillStyle = 'rgba(74, 60, 46, 0.24)';
      tracePolyPath(ctx, sp);
      ctx.fill();
      ctx.strokeStyle = 'rgba(42, 32, 24, 0.28)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }
    // 坪心古旧演武劈痕
    ctx.strokeStyle = 'rgba(68, 52, 38, 0.18)';
    ctx.lineWidth = 1.4;
    for (const [x0, y0, x1, y1] of [[1995, 486, 2058, 514], [2138, 542, 2196, 508], [2042, 548, 2108, 558]]) {
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    ctx.restore();

    } // end isHub ground landmarks

    // 3.9 区域边界水墨路引
    drawRegionExitGroundHints(ctx, stage, now, facts);

    // 4. 缓慢掠过沙地的淡墨流云暗影
    if (stage.cloudShadows) {
      for (const cl of stage.cloudShadows) {
        const cg = ctx.createRadialGradient(cl.x, cl.y, cl.ry * 0.15, cl.x, cl.y, cl.rx);
        const a = stage.timeId === 'night' ? cl.alpha * 0.65 : cl.alpha;
        cg.addColorStop(0, `rgba(38, 30, 22, ${a.toFixed(3)})`);
        cg.addColorStop(0.6, `rgba(44, 34, 24, ${(a * 0.45).toFixed(3)})`);
        cg.addColorStop(1, 'rgba(44, 34, 24, 0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.ellipse(cl.x, cl.y, cl.rx, cl.ry, -0.16, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 5. 统一 3/4 静态物件斜向投影层（按视口裁剪，严格贴地不压角色）
    drawWorldCastShadows(ctx, stage, silhouetteOnly, viewRect);

    // 5.5 规则构造 Marching Squares 全境无缝 3/4 水墨山崖（连续闭合轮廓自动挤出，零拐角错叠！）
    if (stage.act1Terrain) {
      stage.act1Terrain.drawSeamlessGlobalCliffs(ctx, WORLD_OUTER_MASSES, viewRect, silhouetteOnly);
    } else {
      drawWorldOuterBoundaryLayer(ctx, stage, viewRect, silhouetteOnly);
    }

    // 烽烟后茶棚外灯点亮时，在矮桌、木凳与空位地面铺开柔和暖晕（离开再回常驻）
    const afterLamp = stage.props.find((p) => p.type === 'afterlight_lamp');
    if (afterLamp && afterLamp.litT > 0.01) {
      const lt = afterLamp.litT;
      const pulse = 1 + Math.sin(now * 4.2) * 0.05;
      const g = ctx.createRadialGradient(618, 582, 6, 618, 582, 82 * pulse);
      g.addColorStop(0, `rgba(248, 178, 76, ${(0.40 * lt).toFixed(3)})`);
      g.addColorStop(0.55, `rgba(208, 102, 38, ${(0.18 * lt).toFixed(3)})`);
      g.addColorStop(1, 'rgba(208, 102, 38, 0)');
      ctx.save();
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(618, 582, 82 * pulse, 30 * pulse, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 2. 泼洒的黑火油池（油光沉墨，踩入减速、遇火星爆燃）
  for (const pool of stage.oilPools) {
    const a = Math.min(1, pool.life / 1.5);
    ctx.save();
    ctx.globalAlpha = a * 0.85;
    ctx.fillStyle = INK.CHAR;
    ctx.beginPath();
    ctx.ellipse(pool.x, pool.y, pool.r, pool.r * 0.32, 0.08, 0, Math.PI * 2);
    ctx.fill();
    if (!silhouetteOnly) {
      ctx.fillStyle = 'rgba(130, 148, 168, 0.24)';
      ctx.beginPath();
      ctx.ellipse(pool.x - pool.r * 0.22, pool.y - pool.r * 0.06, pool.r * 0.36, pool.r * 0.09, -0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 3. 赤墨烈焰燃烧区（焦墨底烬 + 跃动赤金火舌 + 暖色光晕）
  for (const fz of stage.fireZones) {
    const a = Math.min(1, fz.life / 1.1);
    ctx.save();
    ctx.globalAlpha = a;
    if (!silhouetteOnly) {
      const glow = ctx.createRadialGradient(fz.x, fz.y, 8, fz.x, fz.y, fz.r * 1.45);
      glow.addColorStop(0, 'rgba(235, 118, 38, 0.38)');
      glow.addColorStop(0.55, 'rgba(180, 44, 24, 0.16)');
      glow.addColorStop(1, 'rgba(180, 44, 24, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(fz.x, fz.y, fz.r * 1.45, fz.r * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(20, 15, 11, 0.72)';
    ctx.beginPath();
    ctx.ellipse(fz.x, fz.y, fz.r * 0.86, fz.r * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();

    // 7 缕跃动水墨火舌
    for (let k = 0; k < 7; k++) {
      const ang = (k / 7) * Math.PI * 2;
      const fx = fz.x + Math.cos(ang) * fz.r * 0.48;
      const fy = fz.y + Math.sin(ang) * fz.r * 0.16;
      const h = (26 + (k % 3) * 14 + Math.sin(now * 14 + k * 2.1) * 9) * a;
      const lean = -10 * stage.windGust + Math.sin(now * 11 + k) * 5;
      drawCalligraphicRibbon(ctx, [
        { x: fx, y: fy + 2 },
        { x: fx + lean * 0.45, y: fy - h * 0.52 },
        { x: fx + lean, y: fy - h },
      ], {
        wStart: 12 * a, wMid: 8 * a, wEnd: 0.6,
        fillStyle: silhouetteOnly ? INK.CHAR : (k % 2 === 0 ? '#c83020' : '#eb9834'),
        alpha: 0.90, wobble: 0.3,
      });
    }
    ctx.restore();
  }

  // 4. 抛石落地扩散水墨声波纹（纯视听潜行信号）
  for (const sr of stage.soundRipples) {
    const a = clamp(sr.life / sr.maxLife, 0, 1);
    ctx.save();
    ctx.globalAlpha = a * 0.62;
    ctx.strokeStyle = silhouetteOnly ? INK.CHAR : '#f2d498';
    ctx.lineWidth = 2.0 * a + 0.6;
    ctx.beginPath();
    ctx.ellipse(sr.x, sr.y, sr.r, sr.r * 0.34, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (sr.r > 24) {
      ctx.globalAlpha = a * 0.38;
      ctx.strokeStyle = INK.CHAR;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(sr.x, sr.y, sr.r * 0.68, sr.r * 0.23, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/** 收集所有需要按 Y 轴深度排序的可绘制物件列表 */
export function collectStageDepthDrawables(stage, hero, bank, silhouetteOnly, facts = null, viewRect = null) {
  const items = [];
  const now = performance.now() * 0.001;
  const preset = getTimePreset(stage);
  const inView = (x, y, m = 280) => (!viewRect || (x >= viewRect.x1 - m && x <= viewRect.x2 + m && y >= viewRect.y1 - m && y <= viewRect.y2 + m));

  // 1. 芦苇丛（按视口裁剪）
  for (const rd of stage.reeds) {
    if (!inView(rd.x, rd.y, 160)) continue;
    items.push({
      y: rd.y + (rd.tall ? 6 : 0),
      draw: (ctx) => {
        const heroInside = !rd.cut && rd.tall && Math.abs(hero.x - rd.x) <= 46 && Math.abs(hero.y - rd.y) <= 28;
        const sw = Math.sin(now * 2.8 + rd.swayPhase) * (rd.tall ? 8.5 : 6.5) * stage.windGust;
        // 写意水墨丛生芦苇：若长在规则下沉干涸河床内，自动随地形高度场同步下沉贴合河底！
        const reedDip = stage.act1Terrain ? stage.act1Terrain.getVisualElevation(rd.x, rd.y) : 0;
        ctx.save();
        if (Math.abs(reedDip) > 0.2) ctx.translate(0, -reedDip);
        const rSeed = rd.x * 0.17 + rd.y * 0.23;
        const reedInWater = isActorInWater(stage, rd.x, rd.y, 0);
        if (!silhouetteOnly && !rd.cut) {
          if (reedInWater) {
            const rpPulse = 0.88 + Math.sin(now * 2.2 + rSeed) * 0.12;
            ctx.strokeStyle = 'rgba(176, 218, 230, 0.30)';
            ctx.lineWidth = 1.15;
            ctx.beginPath();
            ctx.ellipse(rd.x, rd.y + 1, (rd.tall ? 22 : 14) * rpPulse, (rd.tall ? 6.5 : 4.2) * rpPulse, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.strokeStyle = 'rgba(176, 218, 230, 0.16)';
            ctx.beginPath();
            ctx.ellipse(rd.x, rd.y + 1, (rd.tall ? 31 : 20) * rpPulse, (rd.tall ? 9.5 : 6.0) * rpPulse, 0, 0, Math.PI * 2);
            ctx.stroke();
          } else {
            const rw = rd.tall ? 28 : 16;
            const rg = ctx.createRadialGradient(rd.x, rd.y + 1, 2, rd.x, rd.y + 1, rw);
            rg.addColorStop(0, heroInside ? 'rgba(38, 30, 22, 0.28)' : 'rgba(46, 36, 26, 0.20)');
            rg.addColorStop(0.55, 'rgba(46, 36, 26, 0.08)');
            rg.addColorStop(1, 'rgba(46, 36, 26, 0)');
            ctx.fillStyle = rg;
            ctx.beginPath();
            ctx.ellipse(rd.x, rd.y + 1, rw, rd.tall ? 8.5 : 5.2, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        const bladeCnt = rd.tall ? Math.max(9, rd.blades + 2) : Math.max(6, rd.blades + 1);
        for (let b = 0; b < bladeCnt; b++) {
          const u = bladeCnt > 1 ? (b / (bladeCnt - 1)) * 2 - 1 : 0;
          const hRand = hashTerrain(rSeed + b * 11.3);
          const ox = u * (rd.tall ? 17 : 10) + (hashTerrain(rSeed + b * 5.7) - 0.5) * 8;
          const oy = (hashTerrain(rSeed + b * 9.1) - 0.5) * (rd.tall ? 8 : 5);
          const fanBend = u * (rd.tall ? 24 : 15) + (hRand - 0.5) * 12;
          const partPush = heroInside ? Math.sign(u || 1) * 12 : 0;
          const archFactor = 0.78 + (1 - Math.abs(u)) * 0.32;
          const baseH = (rd.tall ? (50 + hRand * 34) : (24 + hRand * 18)) * archFactor;
          const h = rd.cut ? (7 + hRand * 5) : baseH;
          const bendTotal = rd.cut ? (u * 3) : (fanBend + sw * (0.7 + hRand * 0.55) + partPush);
          const midX = rd.x + ox + bendTotal * 0.36;
          const midY = rd.y + oy - h * 0.58;
          const tipX = rd.x + ox + bendTotal;
          const tipY = rd.y + oy - h + Math.abs(bendTotal) * 0.12;
          const inkTone = b % 3 === 0 ? 'rgba(34, 27, 20, 0.88)' : b % 3 === 1 ? 'rgba(58, 47, 35, 0.72)' : 'rgba(84, 70, 52, 0.58)';
          drawCalligraphicRibbon(ctx, [
            { x: rd.x + ox, y: rd.y + oy },
            { x: midX, y: midY },
            { x: tipX, y: tipY },
          ], {
            wStart: rd.tall ? (2.6 + hRand * 1.4) : (1.8 + hRand * 0.9),
            wMid: rd.tall ? (1.6 + hRand * 0.7) : (1.1 + hRand * 0.4),
            wEnd: 0.3,
            fillStyle: silhouetteOnly ? INK.CHAR : inkTone,
          });
          if (rd.tall && !rd.cut && !silhouetteOnly && hRand > 0.38) {
            const plumeAng = Math.atan2(tipY - midY, tipX - midX) + Math.PI * 0.5;
            ctx.save();
            ctx.translate(tipX, tipY);
            ctx.rotate(plumeAng);
            ctx.fillStyle = 'rgba(222, 202, 162, 0.76)';
            ctx.beginPath();
            ctx.ellipse(0, -5, 2.8, 7.2, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(246, 236, 208, 0.48)';
            ctx.beginPath();
            ctx.ellipse(-0.6, -7, 1.5, 4.4, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
        ctx.restore();
      },
    });
  }

  // 2. 场景核心交互物件
  for (const pr of stage.props) {
    const prX = pr.x != null ? pr.x : ((pr.x1 + pr.x2) * 0.5);
    if (!inView(prX, pr.y, 320)) continue;
    if (pr.type === 'wood_barricade') {
      if (pr.hp <= 0) continue;
      items.push({
        y: pr.y + 4,
        draw: (ctx) => {
          const x = pr.x + (pr.shake > 0 ? Math.sin(now * 60) * 3.5 : 0);
          const y = pr.y;
          ctx.save();
          for (const dy of [-22, 0, 22]) {
            drawCalligraphicRibbon(ctx, [{ x: x - 14, y: y + dy + 6 }, { x: x + 12, y: y + dy - 38 }], {
              wStart: 7.5, wMid: 6.5, wEnd: 4.5, fillStyle: silhouetteOnly ? INK.CHAR : '#4a321e',
            });
          }
          drawCalligraphicRibbon(ctx, [{ x: x - 12, y: y - 24 }, { x: x + 14, y: y + 18 }], {
            wStart: 6.0, wMid: 6.5, wEnd: 5.5, fillStyle: INK.CHAR,
          });
          if (!silhouetteOnly && Math.hypot(hero.x - x, hero.y - y) < 110) {
            ctx.font = 'bold 11.5px "Songti SC", serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = 'rgba(246, 226, 180, 0.85)';
            ctx.fillText('可挥刀劈碎木栅', x, y - 48);
          }
          ctx.restore();
        },
      });
    } else if (pr.type === 'cracked_rock') {
      if (pr.hp <= 0) continue;
      items.push({
        y: pr.y + 6,
        draw: (ctx) => {
          const x = pr.x + (pr.shake > 0 ? Math.sin(now * 65) * 3.5 : 0);
          const y = pr.y;
          ctx.save();
          const rg = ctx.createLinearGradient(x - 28, y - 78, x + 28, y + 10);
          if (silhouetteOnly) {
            rg.addColorStop(0, INK.CHAR); rg.addColorStop(1, INK.CHAR);
          } else {
            rg.addColorStop(0, '#5a4e42'); rg.addColorStop(0.6, '#352d25'); rg.addColorStop(1, '#1a1510');
          }
          ctx.fillStyle = rg;
          ctx.strokeStyle = INK.CHAR; ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(x - 30, y + 14);
          ctx.lineTo(x - 24, y - 58);
          ctx.lineTo(x + 2, y - 74);
          ctx.lineTo(x + 26, y - 52);
          ctx.lineTo(x + 30, y + 14);
          ctx.closePath();
          ctx.fill(); ctx.stroke();
          if (!silhouetteOnly) {
            // 金墨裂纹提示：需重劈/崩山/居合轰碎！
            drawCalligraphicRibbon(ctx, [{ x: x - 12, y: y - 54 }, { x: x + 4, y: y - 28 }, { x: x - 6, y: y + 4 }], {
              wStart: 1.5, wMid: 3.0, wEnd: 1.0, fillStyle: '#f0c45c', alpha: 0.78,
            });
            if (Math.hypot(hero.x - x, hero.y - y) < 118) {
              ctx.font = 'bold 11.5px "Songti SC", serif';
              ctx.textAlign = 'center';
              ctx.fillStyle = 'rgba(255, 228, 152, 0.90)';
              ctx.fillText('脆岩暗墙（蓄力崩山 / 居合可碎）', x, y - 82);
            }
          }
          ctx.restore();
        },
      });
    } else if (pr.type === 'canal_brazier') {
      items.push({
        y: pr.y + 2,
        draw: (ctx) => {
          const x = pr.x, y = pr.y;
          const isLit = Boolean(pr.lit);
          const p = Math.sin((pr.pulse || 0) + x * 0.02);
          ctx.save();
          if (!silhouetteOnly) {
            ctx.globalAlpha = 0.65;
            ctx.drawImage(bank.groundShadow, x - 24, y - 8, 48, 16);
            ctx.globalAlpha = 1;
            if (isLit) {
              const g = ctx.createRadialGradient(x, y - 24, 4, x, y - 24, 72 + p * 6);
              g.addColorStop(0, 'rgba(255, 198, 92, 0.50)');
              g.addColorStop(0.55, 'rgba(218, 102, 36, 0.18)');
              g.addColorStop(1, 'rgba(218, 102, 36, 0)');
              ctx.fillStyle = g;
              ctx.beginPath(); ctx.arc(x, y - 24, 72 + p * 6, 0, Math.PI * 2); ctx.fill();
            }
          }
          drawCalligraphicRibbon(ctx, [{ x: x - 11, y: y + 2 }, { x: x - 6, y: y - 26 }], { wStart: 4.0, wMid: 3.4, wEnd: 3.0, fillStyle: INK.CHAR });
          drawCalligraphicRibbon(ctx, [{ x: x + 11, y: y + 2 }, { x: x + 6, y: y - 26 }], { wStart: 4.0, wMid: 3.4, wEnd: 3.0, fillStyle: INK.CHAR });
          ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#26221e';
          ctx.strokeStyle = INK.CHAR;
          ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.ellipse(x, y - 28, 15, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          if (!silhouetteOnly && isLit) {
            ctx.fillStyle = '#e85d26';
            ctx.beginPath();
            ctx.moveTo(x - 8, y - 28);
            ctx.quadraticCurveTo(x - 3, y - 48 - p * 4, x + p * 2, y - 54 - p * 4);
            ctx.quadraticCurveTo(x + 6, y - 44, x + 8, y - 28);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#fff0b2';
            ctx.beginPath(); ctx.ellipse(x, y - 34, 4.5, 8, 0, 0, Math.PI * 2); ctx.fill();
          }
          if (!silhouetteOnly && !isLit && Math.hypot(hero.x - x, (hero.y - y) * 1.4) < 88) {
            ctx.font = 'bold 12px "Songti SC", serif';
            ctx.textAlign = 'center';
            const txt = 'E · 点燃油灯';
            const tw = ctx.measureText(txt).width + 18;
            ctx.fillStyle = 'rgba(20, 15, 11, 0.84)';
            ctx.strokeStyle = 'rgba(232, 174, 76, 0.76)';
            ctx.lineWidth = 1.1;
            ctx.beginPath(); ctx.roundRect(x - tw * 0.5, y - 74, tw, 22, 5); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#ffebb6';
            ctx.fillText(txt, x, y - 59);
          }
          ctx.restore();
        },
      });
    } else if (pr.type === 'drawbridge_lever') {
      items.push({
        y: pr.y + 2,
        draw: (ctx) => {
          const x = pr.x, y = pr.y;
          const isOpen = Boolean(pr.opened || (facts && facts.has('dropped_east_drawbridge')));
          ctx.save();
          if (!silhouetteOnly) {
            ctx.globalAlpha = 0.68;
            ctx.drawImage(bank.groundShadow, x - 28, y - 9, 56, 18);
            ctx.globalAlpha = 1;
          }
          ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#38302a';
          ctx.strokeStyle = INK.CHAR; ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.roundRect(x - 18, y - 46, 36, 48, 4); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = silhouetteOnly ? INK.CHAR : (isOpen ? '#e8b954' : '#8c7e70');
          ctx.lineWidth = 4.2;
          ctx.beginPath();
          ctx.moveTo(x, y - 34);
          ctx.lineTo(x + (isOpen ? 24 : -22), y - 62);
          ctx.stroke();
          if (!silhouetteOnly && Math.hypot(hero.x - x, (hero.y - y) * 1.4) < 96) {
            ctx.font = 'bold 12px "Songti SC", serif';
            ctx.textAlign = 'center';
            const txt = isOpen ? '吊桥已落 · 南归赤沙断驿' : 'E · 放铁闸吊桥';
            const tw = ctx.measureText(txt).width + 18;
            ctx.fillStyle = 'rgba(20, 15, 11, 0.84)';
            ctx.strokeStyle = isOpen ? 'rgba(136, 198, 174, 0.72)' : 'rgba(232, 174, 76, 0.76)';
            ctx.lineWidth = 1.1;
            ctx.beginPath(); ctx.roundRect(x - tw * 0.5, y - 96, tw, 22, 5); ctx.fill(); ctx.stroke();
            ctx.fillStyle = isOpen ? '#c6f0df' : '#ffebb6';
            ctx.fillText(txt, x, y - 81);
          }
          ctx.restore();
        },
      });
    } else if (pr.type === 'zipline_post') {
      items.push({
        y: pr.y + 2,
        draw: (ctx) => {
          const x = pr.x, y = pr.y;
          const isOpen = Boolean(pr.opened || (facts && facts.has('dropped_cliff_zipline')));
          ctx.save();
          if (!silhouetteOnly) {
            ctx.globalAlpha = 0.68;
            ctx.drawImage(bank.groundShadow, x - 26, y - 9, 52, 18);
            ctx.globalAlpha = 1;
          }
          drawCalligraphicRibbon(ctx, [{ x, y: y + 4 }, { x: x - 2, y: y - 72 }], { wStart: 10, wMid: 8.5, wEnd: 7, fillStyle: INK.CHAR });
          ctx.strokeStyle = silhouetteOnly ? INK.CHAR : (isOpen ? '#c8a258' : '#6c645a');
          ctx.lineWidth = 3.2;
          ctx.beginPath(); ctx.arc(x, y - 48, 11, 0, Math.PI * 2); ctx.stroke();
          if (isOpen) {
            drawCalligraphicRibbon(ctx, [{ x, y: y - 48 }, { x: x + 8, y: y + 135 }], { wStart: 3.4, wMid: 2.8, wEnd: 1.8, fillStyle: INK.CHAR });
          }
          if (!silhouetteOnly && Math.hypot(hero.x - x, (hero.y - y) * 1.4) < 96) {
            ctx.font = 'bold 12px "Songti SC", serif';
            ctx.textAlign = 'center';
            const txt = isOpen ? '悬索已放 · 南通东关' : 'E · 放悬索连东关';
            const tw = ctx.measureText(txt).width + 18;
            ctx.fillStyle = 'rgba(20, 15, 11, 0.84)';
            ctx.strokeStyle = isOpen ? 'rgba(136, 198, 174, 0.72)' : 'rgba(232, 174, 76, 0.76)';
            ctx.lineWidth = 1.1;
            ctx.beginPath(); ctx.roundRect(x - tw * 0.5, y - 96, tw, 22, 5); ctx.fill(); ctx.stroke();
            ctx.fillStyle = isOpen ? '#c6f0df' : '#ffebb6';
            ctx.fillText(txt, x, y - 81);
          }
          ctx.restore();
        },
      });
    } else if (pr.type === 'sluice_wheel') {
      items.push({
        y: pr.y + 2,
        draw: (ctx) => {
          const x = pr.x, y = pr.y;
          const isOpen = Boolean(pr.opened || (facts && facts.has('drained_canal_gate')));
          ctx.save();
          if (!silhouetteOnly) {
            ctx.globalAlpha = 0.68;
            ctx.drawImage(bank.groundShadow, x - 28, y - 9, 56, 18);
            ctx.globalAlpha = 1;
          }
          ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#38342e';
          ctx.strokeStyle = INK.CHAR;
          ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.roundRect(x - 18, y - 44, 36, 46, 4); ctx.fill(); ctx.stroke();
          ctx.save();
          ctx.translate(x, y - 34);
          ctx.rotate(isOpen ? 1.1 : 0);
          ctx.strokeStyle = silhouetteOnly ? INK.CHAR : (isOpen ? '#c8a258' : '#7a6c5c');
          ctx.lineWidth = 3.6;
          ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.stroke();
          for (let k = 0; k < 4; k++) {
            const a = (k * Math.PI) / 2;
            ctx.beginPath(); ctx.moveTo(Math.cos(a) * -18, Math.sin(a) * -18); ctx.lineTo(Math.cos(a) * 18, Math.sin(a) * 18); ctx.stroke();
          }
          ctx.restore();
          if (!silhouetteOnly && Math.hypot(hero.x - x, (hero.y - y) * 1.4) < 96) {
            ctx.font = 'bold 12px "Songti SC", serif';
            ctx.textAlign = 'center';
            const txt = isOpen ? '水闸已启 · 北通东关' : 'E · 启水闸排水';
            const tw = ctx.measureText(txt).width + 18;
            ctx.fillStyle = 'rgba(20, 15, 11, 0.84)';
            ctx.strokeStyle = isOpen ? 'rgba(136, 198, 174, 0.72)' : 'rgba(232, 174, 76, 0.76)';
            ctx.lineWidth = 1.1;
            ctx.beginPath(); ctx.roundRect(x - tw * 0.5, y - 82, tw, 22, 5); ctx.fill(); ctx.stroke();
            ctx.fillStyle = isOpen ? '#c6f0df' : '#ffebb6';
            ctx.fillText(txt, x, y - 67);
          }
          ctx.restore();
        },
      });
    } else if (pr.type === 'campfire') {
      items.push({
        y: pr.y,
        draw: (ctx) => {
          ctx.save();
          if (!silhouetteOnly) {
            const r = 82 + Math.sin(pr.pulse) * 8;
            const g = ctx.createRadialGradient(pr.x, pr.y - 12, 6, pr.x, pr.y - 12, r);
            g.addColorStop(0, `rgba(246, 152, 54, ${(preset.fireGlowAlpha * 0.95).toFixed(2)})`);
            g.addColorStop(0.55, `rgba(184, 56, 28, ${(preset.fireGlowAlpha * 0.42).toFixed(2)})`);
            g.addColorStop(1, 'rgba(184, 56, 28, 0)');
            ctx.fillStyle = g;
            ctx.beginPath(); ctx.ellipse(pr.x, pr.y - 8, r, r * 0.62, 0, 0, Math.PI * 2); ctx.fill();
          }
          // 焦黑炭灰床 + 手绘围炉石块 + 交叉枯柴
          if (!silhouetteOnly) {
            ctx.fillStyle = 'rgba(26, 18, 14, 0.44)';
            ctx.beginPath(); ctx.ellipse(pr.x, pr.y, 24, 9.5, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = 'rgba(232, 92, 32, 0.42)';
            ctx.beginPath(); ctx.ellipse(pr.x, pr.y - 1, 13, 5.2, 0, 0, Math.PI * 2); ctx.fill();
          }
          for (let i = 0; i < 7; i++) {
            const a = (i / 7) * Math.PI * 2 + 0.18;
            const sx = pr.x + Math.cos(a) * 18.5;
            const sy = pr.y + Math.sin(a) * 6.5;
            ctx.fillStyle = silhouetteOnly ? INK.CHAR : (i % 2 === 0 ? '#322820' : '#4a3c30');
            ctx.strokeStyle = INK.CHAR;
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.ellipse(sx, sy, 6.8 + (i % 2) * 1.4, 3.8 + (i % 3) * 0.5, a * 0.25, 0, Math.PI * 2);
            ctx.fill(); ctx.stroke();
          }
          drawCalligraphicRibbon(ctx, [{ x: pr.x - 16, y: pr.y + 1 }, { x: pr.x + 15, y: pr.y - 8 }], { wStart: 4.5, wMid: 4.2, wEnd: 3.5, fillStyle: INK.DARK });
          drawCalligraphicRibbon(ctx, [{ x: pr.x + 15, y: pr.y + 2 }, { x: pr.x - 14, y: pr.y - 9 }], { wStart: 4.5, wMid: 4.2, wEnd: 3.5, fillStyle: INK.CHAR });
          // 跃动篝火火苗
          for (let k = -1; k <= 1; k++) {
            const fh = (28 + (k === 0 ? 12 : 0) + Math.sin(pr.pulse * 1.4 + k * 2) * 6);
            const lean = -8 * stage.windGust + Math.sin(pr.pulse + k) * 3;
            drawCalligraphicRibbon(ctx, [
              { x: pr.x + k * 7, y: pr.y - 2 },
              { x: pr.x + k * 5 + lean * 0.4, y: pr.y - fh * 0.55 },
              { x: pr.x + k * 3 + lean, y: pr.y - fh },
            ], {
              wStart: k === 0 ? 11 : 7, wMid: k === 0 ? 7 : 5, wEnd: 0.6,
              fillStyle: silhouetteOnly ? INK.CHAR : (k === 0 ? '#f6c858' : '#c93822'),
              wobble: 0.25,
            });
          }
          // 随风升腾的极细淡墨炊烟与零星暖金火星
          if (!silhouetteOnly) {
            const smLean = -22 * stage.windGust;
            drawCalligraphicRibbon(ctx, [
              { x: pr.x - 2, y: pr.y - 36 },
              { x: pr.x + smLean * 0.45 + Math.sin(now * 2.1 + pr.x) * 6, y: pr.y - 68 },
              { x: pr.x + smLean + Math.cos(now * 1.7 + pr.y) * 9, y: pr.y - 104 },
            ], { wStart: 5.5, wMid: 10, wEnd: 2.0, fillStyle: 'rgba(66, 56, 46, 0.16)', wobble: 0.35 });
            for (let sp = 0; sp < 5; sp++) {
              const cyc = (now * (0.55 + sp * 0.08) + sp * 0.23 + pr.x * 0.01) % 1;
              const ex = pr.x + Math.sin(cyc * 7 + sp * 2) * 7 - cyc * 28 * stage.windGust;
              const ey = pr.y - 16 - cyc * 64;
              const ea = Math.sin(cyc * Math.PI) * 0.85;
              ctx.fillStyle = sp % 2 === 0 ? `rgba(255, 224, 132, ${ea.toFixed(2)})` : `rgba(244, 128, 48, ${ea.toFixed(2)})`;
              ctx.beginPath(); ctx.arc(ex, ey, 1.4 + (1 - cyc) * 1.1, 0, Math.PI * 2); ctx.fill();
            }
          }
          // 靠近篝火时的极简环境按键印记（非弹窗教程）
          if (!silhouetteOnly && Math.hypot(hero.x - pr.x, (hero.y - pr.y) * 1.5) < 92) {
            ctx.font = 'bold 12.5px "Songti SC", serif';
            ctx.textAlign = 'center';
            const txt = `E · 调息存记`;
            const tw = ctx.measureText(txt).width + 20;
            ctx.fillStyle = 'rgba(20, 15, 11, 0.80)';
            ctx.strokeStyle = 'rgba(216, 162, 74, 0.65)';
            ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.roundRect(pr.x - tw * 0.5, pr.y - 78, tw, 24, 5); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#f8e4b6';
            ctx.fillText(txt, pr.x, pr.y - 62);
          }
          ctx.restore();
        },
      });
    } else if (pr.type === 'tea_shed') {
      // 3/4 立体废茶棚拆分为两层按 Y 排序：
      // (A) 棚底夯土席 + 北侧两根后立柱 + 泥茶炉 + 坐于棚内的老马 (y - 10)
      items.push({
        y: pr.y - 10,
        draw: (ctx) => {
          const x = pr.x, y = pr.y;
          ctx.save();
          if (!silhouetteOnly) {
            // 棚下压实黄土垫面（明确交代 3/4 地面进深）
            ctx.fillStyle = 'rgba(56, 44, 34, 0.22)';
            ctx.beginPath();
            ctx.roundRect(x - 52, y - 26, 104, 32, 8);
            ctx.fill();
            ctx.globalAlpha = 0.62;
            ctx.drawImage(bank.groundShadow, x - 64, y - 20, 128, 38);
            ctx.globalAlpha = 1;
            // 炉火与旧纸灯暖晕
            const glowR = 76 + Math.sin(now * 4.5) * 6;
            const g = ctx.createRadialGradient(x - 16, y - 18, 4, x - 16, y - 18, glowR);
            g.addColorStop(0, `rgba(246, 166, 72, ${(preset.fireGlowAlpha + 0.18).toFixed(2)})`);
            g.addColorStop(0.55, `rgba(184, 78, 34, ${(preset.fireGlowAlpha * 0.45).toFixed(2)})`);
            g.addColorStop(1, 'rgba(184, 78, 34, 0)');
            ctx.fillStyle = g;
            ctx.beginPath(); ctx.ellipse(x - 16, y - 12, glowR, glowR * 0.56, 0, 0, Math.PI * 2); ctx.fill();
          }

          // 北侧两根后立木柱 + 横撑（3/4 透视后柱略高略细）
          drawCalligraphicRibbon(ctx, [{ x: x - 48, y: y - 24 }, { x: x - 50, y: y - 104 }], {
            wStart: 6.4, wMid: 5.4, wEnd: 4.5, fillStyle: silhouetteOnly ? INK.CHAR : '#231b15',
          });
          drawCalligraphicRibbon(ctx, [{ x: x + 48, y: y - 24 }, { x: x + 46, y: y - 96 }], {
            wStart: 6.2, wMid: 5.2, wEnd: 4.4, fillStyle: silhouetteOnly ? INK.CHAR : '#231b15',
          });
          drawCalligraphicRibbon(ctx, [{ x: x - 50, y: y - 98 }, { x: x + 46, y: y - 92 }], {
            wStart: 4.5, wMid: 4.8, wEnd: 4.2, fillStyle: silhouetteOnly ? INK.CHAR : '#2a2018',
          });

          // 泥茶炉（补出 3/4 炉顶口面） + 粗陶茶壶 + 袅袅炉烟
          ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#2b221b';
          ctx.beginPath(); ctx.ellipse(x - 16, y - 11, 13.5, 10.5, 0, 0, Math.PI * 2); ctx.fill();
          if (!silhouetteOnly) {
            ctx.fillStyle = '#433529';
            ctx.beginPath(); ctx.ellipse(x - 16, y - 15, 11.5, 5.2, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#e8782c';
            ctx.beginPath(); ctx.ellipse(x - 16, y - 15, 5.6, 2.8, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#5c3c28';
            ctx.strokeStyle = INK.CHAR;
            ctx.lineWidth = 1.3;
            ctx.beginPath(); ctx.ellipse(x - 16, y - 22, 7.6, 5.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            for (let k = 0; k < 3; k++) {
              const ph = (pr.smokePhase * 0.45 + k * 0.33) % 1;
              const sy0 = y - 28 - ph * 68;
              const drift = -ph * 26 * stage.windGust + Math.sin(now * 2.2 + k * 2.1 + ph * 4) * 6;
              const a = Math.sin(ph * Math.PI) * 0.34;
              ctx.fillStyle = `rgba(110, 96, 82, ${a.toFixed(3)})`;
              ctx.beginPath();
              ctx.ellipse(x - 16 + drift, sy0, 5 + ph * 9, 3.5 + ph * 5, 0.2, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          // 断臂伤卒 · 老马（坐于棚内石墩，左臂裹生宣白布，旁置破竹笠）
          const nx = x + 16, ny = y - 7;
          const br = Math.sin(now * 2.0) * 1.1;
          const npc = stage.teaNpc;
          const cueLift = (!silhouetteOnly && npc && npc.cueGestureT > 0) ? Math.min(1, npc.cueGestureT / 0.45) : 0;
          if (!silhouetteOnly) {
            ctx.fillStyle = '#3f3429';
            ctx.beginPath(); ctx.ellipse(nx + 1, ny + 1, 13, 6.2, 0, 0, Math.PI * 2); ctx.fill();
          }
          ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#2a221b';
          ctx.beginPath();
          ctx.moveTo(nx - 14, ny + 2);
          ctx.quadraticCurveTo(nx - 15, ny - 26 + br, nx - 2, ny - 36 + br);
          ctx.quadraticCurveTo(nx + 14, ny - 28 + br, nx + 16, ny + 2);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = INK.CHAR;
          ctx.beginPath(); ctx.ellipse(nx - 1, ny - 44 + br, 7.2, 7.8, -0.1, 0, Math.PI * 2); ctx.fill();
          if (!silhouetteOnly) {
            ctx.strokeStyle = 'rgba(236, 225, 201, 0.82)';
            ctx.lineWidth = 4.2;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(nx - 6, ny - 26 + br);
            ctx.quadraticCurveTo(nx - 12, ny - 16 + br, nx - 3, ny - 13 + br);
            ctx.stroke();
            if (cueLift > 0.02) {
              const tilt = Math.sin(now * 4.2) * 1.8 * cueLift;
              ctx.strokeStyle = `rgba(62, 46, 34, ${(0.82 * cueLift).toFixed(3)})`;
              ctx.lineWidth = 3.2;
              ctx.beginPath();
              ctx.moveTo(nx - 2, ny - 24 + br);
              ctx.quadraticCurveTo(nx - 12, ny - 25 + tilt, nx - 17, ny - 19 + tilt);
              ctx.stroke();
              for (let k = 0; k < 2; k++) {
                const ph = (now * 0.72 + k * 0.5) % 1;
                const sx = nx - 15 + Math.sin(now * 3.1 + k * 2.4 + ph * 4) * 3.2;
                const sy = ny - 22 - ph * 34;
                const sa = Math.sin(ph * Math.PI) * 0.52 * cueLift;
                ctx.fillStyle = `rgba(244, 232, 206, ${sa.toFixed(3)})`;
                ctx.beginPath();
                ctx.ellipse(sx, sy, 2.4 + ph * 3.6, 2.0 + ph * 2.4, -0.15, 0, Math.PI * 2);
                ctx.fill();
              }
            }
            ctx.fillStyle = '#4d3b29';
            ctx.beginPath(); ctx.ellipse(nx + 21, ny + 1, 12.5, 4.8, 0.08, 0, Math.PI * 2); ctx.fill();
          }
          ctx.restore();
        },
      });

      // (B) 南侧前立柱 + 3/4 俯视厚苇席坡顶（绕背至棚北时平滑半透至 0.36，透出人物与棚内老马！）
      items.push({
        y: pr.y + 8,
        draw: (ctx) => {
          const x = pr.x, y = pr.y;
          const roofA = silhouetteOnly ? 1.0 : clamp(pr.roofAlpha ?? 1.0, 0.34, 1.0);
          ctx.save();

          // 南侧两根前立木柱（始终实墨扎根地面）
          drawCalligraphicRibbon(ctx, [{ x: x - 48, y: y + 4 }, { x: x - 50, y: y - 78 }], {
            wStart: 7.4, wMid: 6.2, wEnd: 5.0, fillStyle: INK.CHAR,
          });
          drawCalligraphicRibbon(ctx, [{ x: x + 48, y: y + 4 }, { x: x + 46, y: y - 72 }], {
            wStart: 7.0, wMid: 5.8, wEnd: 4.8, fillStyle: INK.CHAR,
          });

          // 3/4 俯视坡顶苇篷（带可见屋顶斜面、脊梁、斜椽与前檐阴影厚度，随 roofA 丝滑半透）
          ctx.save();
          ctx.globalAlpha *= roofA;
          // 1) 前檐暗面底唇（展现屋顶悬空厚度）
          ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#19130e';
          ctx.beginPath();
          ctx.moveTo(x - 62, y - 73);
          ctx.lineTo(x + 60, y - 64);
          ctx.lineTo(x + 58, y - 56);
          ctx.lineTo(x - 60, y - 65);
          ctx.closePath();
          ctx.fill();

          // 2) 3/4 可见顶面坡面（从北屋脊 y-112 向前南倾泻至前檐 y-70）
          const roofGrad = ctx.createLinearGradient(x - 56, y - 112, x + 48, y - 62);
          if (silhouetteOnly) {
            roofGrad.addColorStop(0, INK.CHAR); roofGrad.addColorStop(1, INK.CHAR);
          } else {
            roofGrad.addColorStop(0, '#624d38');
            roofGrad.addColorStop(0.42, '#473626');
            roofGrad.addColorStop(0.82, '#2d2219');
            roofGrad.addColorStop(1, '#1e1610');
          }
          ctx.fillStyle = roofGrad;
          ctx.beginPath();
          ctx.moveTo(x - 58, y - 110);
          ctx.quadraticCurveTo(x - 2, y - 107, x + 56, y - 100);
          ctx.lineTo(x + 62, y - 64);
          // 前檐风蚀锯齿参差草帘边
          ctx.lineTo(x + 36, y - 67);
          ctx.lineTo(x + 22, y - 63);
          ctx.lineTo(x - 6,  y - 69);
          ctx.lineTo(x - 26, y - 66);
          ctx.lineTo(x - 63, y - 73);
          ctx.closePath();
          ctx.fill();

          // 顶脊焦墨主梁 + 俯视草帘竹篾斜纹
          drawCalligraphicRibbon(ctx, [
            { x: x - 60, y: y - 110 }, { x: x - 2, y: y - 106 }, { x: x + 58, y: y - 100 },
          ], { wStart: 3.0, wMid: 4.4, wEnd: 2.8, fillStyle: INK.CHAR, wobble: 0.20 });
          drawCalligraphicRibbon(ctx, [
            { x: x - 63, y: y - 73 }, { x: x - 2, y: y - 68 }, { x: x + 62, y: y - 64 },
          ], { wStart: 2.2, wMid: 3.0, wEnd: 2.0, fillStyle: INK.CHAR, wobble: 0.24 });

          if (!silhouetteOnly) {
            // 斜向苇草束纹与竹椽受光筋
            ctx.strokeStyle = 'rgba(232, 212, 174, 0.22)';
            ctx.lineWidth = 1.05;
            for (const rx of [-42, -24, -6, 12, 30, 46]) {
              ctx.beginPath();
              ctx.moveTo(x + rx, y - 108 + (rx + 50) * 0.08);
              ctx.lineTo(x + rx + 3, y - 72 + (rx + 50) * 0.08);
              ctx.stroke();
            }
            // 北屋脊顶缘天光受光笔触
            ctx.strokeStyle = 'rgba(246, 232, 202, 0.30)';
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.moveTo(x - 56, y - 109);
            ctx.quadraticCurveTo(x - 2, y - 106, x + 54, y - 99);
            ctx.stroke();
          }
          ctx.restore();

          // 棚前西角随风微摆的旧茶幌小灯
          const sway = Math.sin(now * 2.6) * 3.5 * stage.windGust;
          if (!silhouetteOnly) {
            ctx.save();
            ctx.globalAlpha *= Math.max(0.65, roofA);
            ctx.strokeStyle = '#9c8664';
            ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.moveTo(x - 46, y - 70); ctx.lineTo(x - 46 + sway, y - 52); ctx.stroke();
            ctx.fillStyle = '#c97830';
            ctx.strokeStyle = INK.CHAR;
            ctx.lineWidth = 1.4;
            ctx.beginPath(); ctx.roundRect(x - 51 + sway, y - 52, 10, 14, 3); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#fff0b8';
            ctx.beginPath(); ctx.arc(x - 46 + sway, y - 45, 2.6, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
          }

          // 靠近茶棚时的极简按键提示（始终 100% 清晰可见）
          if (!silhouetteOnly && Math.hypot(hero.x - x, (hero.y - y) * 1.35) < 98) {
            ctx.font = 'bold 12px "Songti SC", serif';
            ctx.textAlign = 'center';
            const txt = stage.storyFlags.talkedTeaNpc ? 'E · 歇脚存记' : 'E · 歇茶问路';
            const tw = ctx.measureText(txt).width + 18;
            ctx.fillStyle = 'rgba(20, 15, 11, 0.80)';
            ctx.strokeStyle = 'rgba(216, 162, 74, 0.65)';
            ctx.lineWidth = 1.1;
            ctx.beginPath(); ctx.roundRect(x - tw * 0.5, y - 134, tw, 22, 5); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#f6e2b4';
            ctx.fillText(txt, x, y - 119);
          }
          ctx.restore();
        },
      });
    } else if (pr.type === 'afterlight_lamp') {
      items.push({
        y: pr.y + 4,
        draw: (ctx) => {
          const x = pr.x, y = pr.y;
          const lt = clamp(pr.litT || 0, 0, 1);
          const sway = Math.sin(now * 2.2 + 0.7) * 2.4 * stage.windGust;
          const lx = x + 20 + sway;
          const ly = y - 52;
          ctx.save();
          if (!silhouetteOnly) {
            ctx.globalAlpha = 0.56;
            ctx.drawImage(bank.groundShadow, x - 16, y - 6, 36, 14);
            ctx.drawImage(bank.groundShadow, x + 20, y - 5, 52, 16);
            ctx.drawImage(bank.groundShadow, x + 62, y - 1, 36, 14);
            ctx.globalAlpha = 1;
          }

          // 1. 低矮枯木灯柱与短横挑臂
          drawCalligraphicRibbon(ctx, [{ x, y: y + 4 }, { x: x - 1, y: y - 84 }], {
            wStart: 7.2, wMid: 5.8, wEnd: 4.4, fillStyle: INK.CHAR,
          });
          drawCalligraphicRibbon(ctx, [{ x: x - 6, y: y - 76 }, { x: x + 26, y: y - 78 }], {
            wStart: 5.2, wMid: 4.2, wEnd: 3.0, fillStyle: INK.CHAR,
          });
          ctx.strokeStyle = silhouetteOnly ? INK.CHAR : '#8f7d64';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(x + 20, y - 77);
          ctx.lineTo(lx, ly - 12);
          ctx.stroke();

          // 2. 3/4 透视矮茶桌（x ∈ [592, 634]，含四足、可见木桌面与两只粗陶碗）
          const tx1 = x + 20, tx2 = x + 62, topY = y - 22;
          // 后排双足
          drawCalligraphicRibbon(ctx, [{ x: tx1 + 6, y: y - 4 }, { x: tx1 + 6, y: topY - 5 }], { wStart: 3.6, wMid: 3.2, wEnd: 3.0, fillStyle: INK.CHAR });
          drawCalligraphicRibbon(ctx, [{ x: tx2 - 6, y: y - 4 }, { x: tx2 - 6, y: topY - 5 }], { wStart: 3.6, wMid: 3.2, wEnd: 3.0, fillStyle: INK.CHAR });
          // 前排双足
          drawCalligraphicRibbon(ctx, [{ x: tx1 + 4, y: y + 4 }, { x: tx1 + 5, y: topY + 3 }], { wStart: 4.6, wMid: 4.0, wEnd: 3.6, fillStyle: INK.CHAR });
          drawCalligraphicRibbon(ctx, [{ x: tx2 - 4, y: y + 4 }, { x: tx2 - 5, y: topY + 3 }], { wStart: 4.6, wMid: 4.0, wEnd: 3.6, fillStyle: INK.CHAR });
          // 3/4 桌面顶面
          ctx.fillStyle = silhouetteOnly ? INK.CHAR : (lt > 0.02 ? '#61462e' : '#3e342b');
          ctx.strokeStyle = INK.CHAR;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(tx1 + 3, topY - 9);
          ctx.lineTo(tx2 - 3, topY - 9);
          ctx.lineTo(tx2, topY + 1);
          ctx.lineTo(tx1, topY + 1);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // 桌面侧厚边
          ctx.fillStyle = silhouetteOnly ? INK.CHAR : (lt > 0.02 ? '#3d2a1b' : '#26201a');
          ctx.beginPath();
          ctx.roundRect(tx1, topY, tx2 - tx1, 5.5, 1.5);
          ctx.fill();
          ctx.stroke();
          if (!silhouetteOnly && lt > 0.02) {
            ctx.fillStyle = `rgba(255, 206, 118, ${(0.44 * lt).toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(tx1 + 5, topY - 7); ctx.lineTo(tx2 - 5, topY - 7);
            ctx.lineTo(tx2 - 2, topY - 1); ctx.lineTo(tx1 + 2, topY - 1);
            ctx.closePath();
            ctx.fill();
          }
          for (const bx of [tx1 + 13, tx1 + 31]) {
            ctx.fillStyle = silhouetteOnly ? INK.CHAR : (lt > 0.02 ? '#8f5d38' : '#584c42');
            ctx.strokeStyle = INK.CHAR;
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.arc(bx, topY - 4, 4.6, 0, Math.PI);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            if (!silhouetteOnly) {
              ctx.fillStyle = lt > 0.02 ? '#d6a468' : '#746658';
              ctx.beginPath(); ctx.ellipse(bx, topY - 4, 4.2, 1.8, 0, 0, Math.PI * 2); ctx.fill();
            }
          }

          // 3. 3/4 透视桌东低木凳（x ∈ [636, 664]，存活者坐歇点 / 全灭时映灯空位）
          const sx1 = x + 64, sx2 = x + 92, seatY = y - 20;
          drawCalligraphicRibbon(ctx, [{ x: sx1 + 5, y: y + 1 }, { x: sx1 + 5, y: seatY - 3 }], { wStart: 3.4, wMid: 3.0, wEnd: 2.8, fillStyle: INK.CHAR });
          drawCalligraphicRibbon(ctx, [{ x: sx2 - 5, y: y + 1 }, { x: sx2 - 5, y: seatY - 3 }], { wStart: 3.4, wMid: 3.0, wEnd: 2.8, fillStyle: INK.CHAR });
          drawCalligraphicRibbon(ctx, [{ x: sx1 + 4, y: y + 8 }, { x: sx1 + 5, y: seatY + 3 }], { wStart: 4.2, wMid: 3.8, wEnd: 3.4, fillStyle: INK.CHAR });
          drawCalligraphicRibbon(ctx, [{ x: sx2 - 4, y: y + 8 }, { x: sx2 - 5, y: seatY + 3 }], { wStart: 4.2, wMid: 3.8, wEnd: 3.4, fillStyle: INK.CHAR });
          ctx.fillStyle = silhouetteOnly ? INK.CHAR : (lt > 0.02 ? '#59402b' : '#3a3128');
          ctx.strokeStyle = INK.CHAR;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(sx1 + 2, seatY - 7); ctx.lineTo(sx2 - 2, seatY - 7);
          ctx.lineTo(sx2, seatY + 1); ctx.lineTo(sx1, seatY + 1);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = silhouetteOnly ? INK.CHAR : (lt > 0.02 ? '#39281b' : '#241e19');
          ctx.beginPath();
          ctx.roundRect(sx1, seatY, sx2 - sx1, 4.8, 1.5);
          ctx.fill();
          ctx.stroke();

          // 4. 低挂灯笼本体（冷灰未燃 <-> 暖金赤焰）
          if (!silhouetteOnly && lt > 0.02) {
            const haloR = (88 + Math.sin(now * 5.2) * 5) * (0.7 + 0.3 * lt);
            const hg = ctx.createRadialGradient(lx, ly, 4, lx, ly, haloR);
            hg.addColorStop(0, `rgba(255, 214, 120, ${((preset.fireGlowAlpha + 0.30) * lt).toFixed(3)})`);
            hg.addColorStop(0.45, `rgba(232, 118, 42, ${((preset.fireGlowAlpha + 0.08) * lt).toFixed(3)})`);
            hg.addColorStop(1, 'rgba(232, 118, 42, 0)');
            ctx.fillStyle = hg;
            ctx.beginPath();
            ctx.arc(lx, ly, haloR, 0, Math.PI * 2);
            ctx.fill();
          }
          if (silhouetteOnly) {
            ctx.fillStyle = INK.CHAR;
          } else if (lt > 0.02) {
            const lg = ctx.createLinearGradient(lx, ly - 11, lx, ly + 11);
            lg.addColorStop(0, '#fae090');
            lg.addColorStop(0.55, '#e88a34');
            lg.addColorStop(1, '#b64022');
            ctx.fillStyle = lg;
          } else {
            const cg = ctx.createLinearGradient(lx, ly - 11, lx, ly + 11);
            cg.addColorStop(0, '#8d928f');
            cg.addColorStop(1, '#585d5c');
            ctx.fillStyle = cg;
          }
          ctx.strokeStyle = INK.CHAR;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.roundRect(lx - 9, ly - 11, 18, 22, 5);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = INK.CHAR;
          ctx.fillRect(lx - 6, ly - 13, 12, 3);
          ctx.fillRect(lx - 5, ly + 10, 10, 2.5);
          if (!silhouetteOnly && lt > 0.05) {
            ctx.fillStyle = `rgba(255, 248, 212, ${(0.94 * lt).toFixed(3)})`;
            ctx.beginPath();
            ctx.ellipse(lx, ly, 4.0, 6.2, 0, 0, Math.PI * 2);
            ctx.fill();
          }

          // 5. 仅裴骁战败且未点灯、主角入灯柱热区时显示极简 E · 点灯
          if (!silhouetteOnly && isNearAfterlightLamp(stage, hero)) {
            ctx.font = 'bold 12px "Songti SC", serif';
            ctx.textAlign = 'center';
            const txt = 'E · 点灯';
            const tw = ctx.measureText(txt).width + 18;
            ctx.fillStyle = 'rgba(20, 15, 11, 0.80)';
            ctx.strokeStyle = 'rgba(216, 162, 74, 0.65)';
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.roundRect(x + 10 - tw * 0.5, y - 108, tw, 22, 5);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#f6e2b4';
            ctx.fillText(txt, x + 10, y - 93);
          }
          ctx.restore();
        },
      });
    } else if (pr.type === 'cover_wall') {
      items.push({
        y: pr.y,
        draw: (ctx) => {
          const w = pr.x2 - pr.x1;
          const h = pr.h || 42;
          const wSeed = pr.x1 * 0.13 + pr.y * 0.19;
          ctx.save();

          // 3/4 写意风化夯土残垣：两端自然坍塌成缓坡乱土与碎石，告别生硬竖直切边与漆黑“顶棚感”！
          const topDepth = 10.5;
          const ridgePts = [
            { x: pr.x1 + 10,       y: pr.y - h * 0.42 },
            { x: pr.x1 + w * 0.18, y: pr.y - h * 0.92 },
            { x: pr.x1 + w * 0.42, y: pr.y - h * 0.76 },
            { x: pr.x1 + w * 0.66, y: pr.y - h * 0.96 },
            { x: pr.x1 + w * 0.84, y: pr.y - h * 0.72 },
            { x: pr.x2 - 10,       y: pr.y - h * 0.36 },
          ];

          // 1) 柔和夯土受光顶面（暖黄沙土色，顺自然塌坡收口于两端）
          const topGrad = ctx.createLinearGradient(0, pr.y - h - topDepth, 0, pr.y - h * 0.3);
          if (silhouetteOnly) {
            topGrad.addColorStop(0, INK.CHAR); topGrad.addColorStop(1, INK.CHAR);
          } else {
            topGrad.addColorStop(0, '#b59d7d');
            topGrad.addColorStop(1, '#8c7559');
          }
          ctx.fillStyle = topGrad;
          ctx.beginPath();
          ctx.moveTo(pr.x1 + 3, pr.y + 1);
          ctx.lineTo(ridgePts[0].x + 2, ridgePts[0].y - topDepth * 0.7);
          for (let i = 1; i < ridgePts.length - 1; i++) {
            ctx.lineTo(ridgePts[i].x, ridgePts[i].y - topDepth);
          }
          ctx.lineTo(ridgePts[ridgePts.length - 1].x - 2, ridgePts[ridgePts.length - 1].y - topDepth * 0.7);
          ctx.lineTo(pr.x2 - 3, pr.y + 1);
          for (let i = ridgePts.length - 1; i >= 0; i--) {
            ctx.lineTo(ridgePts[i].x, ridgePts[i].y);
          }
          ctx.closePath();
          ctx.fill();

          // 2) 夯土南立面（温润土褐渐变，自然衔接沙地，绝不再涂成发黑软枕！）
          const faceGrad = ctx.createLinearGradient(pr.x1, pr.y - h, pr.x1, pr.y + 6);
          if (silhouetteOnly) {
            faceGrad.addColorStop(0, INK.CHAR); faceGrad.addColorStop(1, INK.CHAR);
          } else {
            faceGrad.addColorStop(0, '#78624b');
            faceGrad.addColorStop(0.52, '#534334');
            faceGrad.addColorStop(1, '#342920');
          }
          ctx.fillStyle = faceGrad;
          ctx.beginPath();
          ctx.moveTo(pr.x1 + 1, pr.y + 4);
          for (const pt of ridgePts) ctx.lineTo(pt.x, pt.y);
          ctx.lineTo(pr.x2 - 1, pr.y + 4);
          ctx.quadraticCurveTo(pr.x1 + w * 0.5, pr.y + 6.5, pr.x1 + 1, pr.y + 4);
          ctx.closePath();
          ctx.fill();

          // 3) 干笔焦墨断续轮廓（柔和轻描，告别厚重死黑边）
          ctx.strokeStyle = 'rgba(32, 24, 18, 0.72)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(pr.x1 + 2, pr.y + 3);
          ctx.lineTo(ridgePts[0].x + 2, ridgePts[0].y - topDepth * 0.7);
          for (let i = 1; i < ridgePts.length - 1; i++) ctx.lineTo(ridgePts[i].x, ridgePts[i].y - topDepth);
          ctx.lineTo(ridgePts[ridgePts.length - 1].x - 2, ridgePts[ridgePts.length - 1].y - topDepth * 0.7);
          ctx.lineTo(pr.x2 - 2, pr.y + 3);
          ctx.stroke();

          if (!silhouetteOnly) {
            ctx.strokeStyle = 'rgba(246, 232, 202, 0.42)';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(ridgePts[0].x, ridgePts[0].y);
            for (let i = 1; i < ridgePts.length; i++) ctx.lineTo(ridgePts[i].x, ridgePts[i].y);
            ctx.stroke();

            // 夯土横向层理干笔与细微竖向雨蚀纹（自然写意，彻底去除方格子 strokeRect！）
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(pr.x1 + 2, pr.y + 4);
            for (const pt of ridgePts) ctx.lineTo(pt.x, pt.y);
            ctx.lineTo(pr.x2 - 2, pr.y + 4);
            ctx.closePath();
            ctx.clip();

            ctx.strokeStyle = 'rgba(28, 20, 14, 0.28)';
            ctx.lineWidth = 1.15;
            for (const frac of [0.28, 0.52, 0.74]) {
              const ly = pr.y - h * frac;
              ctx.beginPath();
              ctx.moveTo(pr.x1 + 12, ly);
              ctx.quadraticCurveTo(pr.x1 + w * 0.35, ly + 2.5, pr.x1 + w * 0.65, ly - 1.5);
              ctx.lineTo(pr.x2 - 12, ly + 1.5);
              ctx.stroke();
            }
            const crackCols = Math.max(3, Math.floor(w / 44));
            ctx.strokeStyle = 'rgba(24, 18, 13, 0.26)';
            for (let ci = 0; ci < crackCols; ci++) {
              const cx = pr.x1 + 22 + (ci / crackCols) * (w - 44);
              const ch = hashTerrain(wSeed + ci * 9.7);
              ctx.beginPath();
              ctx.moveTo(cx, pr.y - h * (0.55 + ch * 0.25));
              ctx.lineTo(cx + (ch - 0.5) * 8, pr.y - 3);
              ctx.stroke();
            }
            ctx.restore();

            // 4) 墙根柔和积沙过渡 + 两端坍塌散落的碎土块石（让墙体真正“埋”在沙地里）
            const sandG = ctx.createLinearGradient(0, pr.y - 4, 0, pr.y + 11);
            sandG.addColorStop(0, 'rgba(222, 204, 170, 0)');
            sandG.addColorStop(0.50, 'rgba(218, 198, 162, 0.42)');
            sandG.addColorStop(1, 'rgba(218, 198, 162, 0)');
            ctx.fillStyle = sandG;
            ctx.fillRect(pr.x1 - 4, pr.y - 4, w + 8, 15);

            for (const [rx, ry, rrx, rry] of [
              [pr.x1 + 4, pr.y + 4, 7.5, 3.6], [pr.x1 - 5, pr.y + 6, 4.8, 2.4],
              [pr.x2 - 4, pr.y + 4, 7.2, 3.5], [pr.x2 + 6, pr.y + 6, 4.5, 2.2],
              [pr.x1 + w * 0.44, pr.y + 5, 5.2, 2.5],
            ]) {
              ctx.fillStyle = '#5c4b3a';
              ctx.strokeStyle = 'rgba(26, 20, 14, 0.55)';
              ctx.lineWidth = 0.9;
              ctx.beginPath(); ctx.ellipse(rx, ry, rrx, rry, 0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            }

            // 5) 残垣豁口自然长出的几根枯草
            const gx = ridgePts[2].x, gy = ridgePts[2].y - 3;
            const gSw = Math.sin(now * 2.6 + wSeed) * 2.4 * stage.windGust;
            ctx.strokeStyle = 'rgba(56, 44, 32, 0.68)';
            ctx.lineWidth = 1.05;
            for (const [ox, hh, lean] of [[-4, 11, -4], [1, 14, 2], [5, 9, 5]]) {
              ctx.beginPath();
              ctx.moveTo(gx + ox, gy);
              ctx.quadraticCurveTo(gx + ox + lean * 0.4 + gSw * 0.5, gy - hh * 0.6, gx + ox + lean + gSw, gy - hh);
              ctx.stroke();
            }
          }
          ctx.restore();
        },
      });
    } else if (pr.type === 'bounty_post') {
      items.push({
        y: pr.y,
        draw: (ctx) => {
          ctx.save();
          if (!silhouetteOnly) {
            ctx.globalAlpha = 0.65;
            ctx.drawImage(bank.groundShadow, pr.x - 24, pr.y - 8, 48, 16);
            ctx.globalAlpha = 1;
          }
          // 风化木桩与残破告示板
          drawCalligraphicRibbon(ctx, [{ x: pr.x, y: pr.y + 2 }, { x: pr.x + 2, y: pr.y - 78 }], {
            wStart: 8.5, wMid: 7.0, wEnd: 5.5, fillStyle: INK.CHAR,
          });
          ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#382a1e';
          ctx.strokeStyle = INK.CHAR;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.roundRect(pr.x - 19, pr.y - 72, 38, 30, 2);
          ctx.fill();
          ctx.stroke();

          if (!silhouetteOnly) {
            // 贴在木板上的发黄悬赏残纸（随风微颤）
            const fl = Math.sin(now * 5.2) * 1.8 * stage.windGust;
            ctx.fillStyle = '#ead9b7';
            ctx.beginPath();
            ctx.moveTo(pr.x - 12, pr.y - 67);
            ctx.lineTo(pr.x + 12, pr.y - 67);
            ctx.lineTo(pr.x + 11 - fl, pr.y - 45);
            ctx.lineTo(pr.x - 13 - fl * 0.6, pr.y - 46);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#a8261c';
            ctx.fillRect(pr.x - 5, pr.y - 63, 10, 4);
            ctx.fillStyle = '#3a2d22';
            ctx.fillRect(pr.x - 7, pr.y - 56, 14, 1.6);
            ctx.fillRect(pr.x - 7, pr.y - 52, 10, 1.6);

            if (Math.hypot(hero.x - pr.x, (hero.y - pr.y) * 1.45) < 86) {
              ctx.font = 'bold 12px "Songti SC", serif';
              ctx.textAlign = 'center';
              const txt = 'E · 观悬赏榜';
              const tw = ctx.measureText(txt).width + 18;
              ctx.fillStyle = 'rgba(20, 15, 11, 0.78)';
              ctx.strokeStyle = 'rgba(216, 162, 74, 0.60)';
              ctx.lineWidth = 1.1;
              ctx.beginPath(); ctx.roundRect(pr.x - tw * 0.5, pr.y - 104, tw, 22, 5); ctx.fill(); ctx.stroke();
              ctx.fillStyle = '#f6e2b4';
              ctx.fillText(txt, pr.x, pr.y - 89);
            }
          }
          ctx.restore();
        },
      });
    } else if (pr.type === 'lore_tablet') {
      items.push({
        y: pr.y + 2,
        draw: (ctx) => {
          const x = pr.x, y = pr.y;
          ctx.save();
          if (!silhouetteOnly) {
            ctx.globalAlpha = 0.66;
            ctx.drawImage(bank.groundShadow, x - 26, y - 9, 52, 18);
            ctx.globalAlpha = 1;
            ctx.fillStyle = '#3b3126';
            ctx.strokeStyle = INK.CHAR;
            ctx.lineWidth = 1.4;
            ctx.beginPath(); ctx.ellipse(x, y + 1, 20, 8.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          }
          const tGrad = ctx.createLinearGradient(x - 16, y - 88, x + 16, y);
          if (silhouetteOnly) {
            tGrad.addColorStop(0, INK.CHAR); tGrad.addColorStop(1, INK.CHAR);
          } else {
            tGrad.addColorStop(0, '#5a4d3f');
            tGrad.addColorStop(0.55, '#342b22');
            tGrad.addColorStop(1, '#1c1611');
          }
          ctx.fillStyle = tGrad;
          ctx.strokeStyle = INK.CHAR;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(x - 15, y);
          ctx.lineTo(x - 13, y - 78);
          ctx.lineTo(x - 3, y - 86);
          ctx.lineTo(x + 12, y - 80);
          ctx.lineTo(x + 15, y);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          if (!silhouetteOnly) {
            ctx.strokeStyle = 'rgba(232, 206, 152, 0.36)';
            ctx.lineWidth = 1.1;
            for (const ox of [-6, 0, 6]) {
              ctx.beginPath();
              ctx.moveTo(x + ox, y - 66);
              ctx.lineTo(x + ox, y - 24);
              ctx.stroke();
            }
            if (Math.hypot(hero.x - x, (hero.y - y) * 1.45) < 88) {
              ctx.font = 'bold 12px "Songti SC", serif';
              ctx.textAlign = 'center';
              const txt = pr.promptLabel || 'E · 细读碑铭';
              const tw = ctx.measureText(txt).width + 18;
              ctx.fillStyle = 'rgba(20, 15, 11, 0.80)';
              ctx.strokeStyle = 'rgba(216, 162, 74, 0.64)';
              ctx.lineWidth = 1.1;
              ctx.beginPath(); ctx.roundRect(x - tw * 0.5, y - 112, tw, 22, 5); ctx.fill(); ctx.stroke();
              ctx.fillStyle = '#f6e2b4';
              ctx.fillText(txt, x, y - 97);
            }
          }
          ctx.restore();
        },
      });
    } else if (pr.type === 'blade_scar') {
      items.push({
        y: pr.y + 2,
        draw: (ctx) => {
          const x = pr.x, y = pr.y;
          const learned = Boolean(facts && facts.has(pr.id));
          const info = BLADE_SCARS[pr.id];
          const pulse = 0.65 + Math.sin(now * 3.1 + x * 0.02) * 0.35;
          ctx.save();
          if (!silhouetteOnly) {
            ctx.globalAlpha = 0.68;
            ctx.drawImage(bank.groundShadow, x - 34, y - 10, 68, 22);
            ctx.globalAlpha = 1;
          }
          // 一劈两半的 3/4 古石（左高右低，中间现出一道深三寸斜刀沟！）
          const gRock = ctx.createLinearGradient(x - 28, y - 62, x + 28, y + 6);
          if (silhouetteOnly) {
            gRock.addColorStop(0, INK.CHAR); gRock.addColorStop(1, INK.CHAR);
          } else {
            gRock.addColorStop(0, '#544638');
            gRock.addColorStop(0.55, '#2f261e');
            gRock.addColorStop(1, '#17120e');
          }
          ctx.fillStyle = gRock;
          ctx.strokeStyle = INK.CHAR;
          ctx.lineWidth = 1.6;
          // 左侧主石
          ctx.beginPath();
          ctx.moveTo(x - 28, y + 4);
          ctx.lineTo(x - 22, y - 48);
          ctx.lineTo(x - 4, y - 64);
          ctx.lineTo(x + 3, y - 54);
          ctx.lineTo(x - 7, y + 4);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // 右侧斜裂断石
          ctx.beginPath();
          ctx.moveTo(x + 2, y + 5);
          ctx.lineTo(x + 11, y - 44);
          ctx.lineTo(x + 24, y - 34);
          ctx.lineTo(x + 28, y + 4);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // 焦墨斜刀痕 + 未参悟时极克制的金墨剑意微芒
          drawCalligraphicRibbon(ctx, [
            { x: x + 9, y: y - 58 },
            { x: x + 2, y: y - 26 },
            { x: x - 4, y: y + 4 },
          ], { wStart: 2.2, wMid: 4.0, wEnd: 1.4, fillStyle: INK.CHAR, wobble: 0.14 });

          if (!silhouetteOnly && !learned) {
            const aura = ctx.createRadialGradient(x + 2, y - 28, 3, x + 2, y - 28, 42);
            aura.addColorStop(0, `rgba(244, 198, 96, ${(0.32 * pulse).toFixed(3)})`);
            aura.addColorStop(1, 'rgba(244, 198, 96, 0)');
            ctx.fillStyle = aura;
            ctx.beginPath(); ctx.arc(x + 2, y - 28, 42, 0, Math.PI * 2); ctx.fill();

            drawCalligraphicRibbon(ctx, [
              { x: x + 8, y: y - 54 },
              { x: x + 2, y: y - 26 },
              { x: x - 3, y: y },
            ], { wStart: 0.8, wMid: 2.2, wEnd: 0.6, fillStyle: `rgba(255, 224, 134, ${(0.76 * pulse).toFixed(2)})`, wobble: 0.08 });
          }

          if (!silhouetteOnly && Math.hypot(hero.x - x, (hero.y - y) * 1.4) < 92) {
            ctx.font = 'bold 12px "Songti SC", serif';
            ctx.textAlign = 'center';
            const txt = learned ? `E · 重观残锋（${info ? info.name : '已悟'}）` : 'E · 观残锋';
            const tw = ctx.measureText(txt).width + 18;
            ctx.fillStyle = 'rgba(20, 15, 11, 0.82)';
            ctx.strokeStyle = learned ? 'rgba(182, 162, 128, 0.56)' : 'rgba(232, 182, 82, 0.78)';
            ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.roundRect(x - tw * 0.5, y - 92, tw, 22, 5); ctx.fill(); ctx.stroke();
            ctx.fillStyle = learned ? '#dfd0b4' : '#ffebb6';
            ctx.fillText(txt, x, y - 77);
          }
          ctx.restore();
        },
      });
    } else if (pr.type === 'traveler_npc') {
      if (isTravelerPresent(pr.id, facts)) {
        items.push({
          y: pr.y + 2,
          draw: (ctx) => {
            const x = pr.x, y = pr.y;
            const tf = pr.faceSign || 1;
            const br = Math.sin(now * 2.1 + x * 0.01) * 1.1;
            ctx.save();
            if (!silhouetteOnly) {
              drawCastInkShadow(ctx, x, y + 1, { height: 64, radiusX: 18, radiusY: 7, timeId: stage.timeId, shape: 'human', alphaScale: 0.85 });
            }
            // 解甲故人剪影（与战斗态敌兵截然不同：歇脚披风/行囊/收刃姿态）
            ctx.fillStyle = silhouetteOnly ? INK.CHAR : (pr.role === 'raider' ? '#352b22' : pr.role === 'spearman' ? '#29231d' : '#2d2822');
            ctx.beginPath();
            ctx.moveTo(x - 14, y + 2);
            ctx.quadraticCurveTo(x - 15, y - 34 + br, x - 3, y - 48 + br);
            ctx.quadraticCurveTo(x + 15, y - 36 + br, x + 15, y + 2);
            ctx.closePath();
            ctx.fill();
            // 头部与各自身份标识
            ctx.fillStyle = INK.CHAR;
            ctx.beginPath(); ctx.ellipse(x, y - 56 + br, 7.6, 8.2, 0, 0, Math.PI * 2); ctx.fill();
            if (!silhouetteOnly) {
              if (pr.role === 'raider') {
                // 阿七：褐色包头巾 + 膝前斜放缺口短刀
                ctx.fillStyle = '#52402e';
                ctx.beginPath(); ctx.ellipse(x, y - 61 + br, 9.5, 5.2, 0, 0, Math.PI * 2); ctx.fill();
                drawCalligraphicRibbon(ctx, [{ x: x - 10, y: y - 16 }, { x: x + tf * 26, y: y - 6 }], { wStart: 3.4, wMid: 3.0, wEnd: 1.0, fillStyle: INK.STEEL });
              } else if (pr.role === 'spearman') {
                // 老陈：身旁斜倚铁枪 + 背负简朴行囊 + 朱红旧腰带
                ctx.fillStyle = '#9c2a20';
                ctx.fillRect(x - 11, y - 24 + br, 22, 4);
                ctx.fillStyle = '#5a4632';
                ctx.beginPath(); ctx.ellipse(x - tf * 11, y - 32 + br, 7.5, 11, 0.2 * tf, 0, Math.PI * 2); ctx.fill();
                drawCalligraphicRibbon(ctx, [{ x: x + tf * 16, y: y + 2 }, { x: x + tf * 22, y: y - 82 }], { wStart: 4.0, wMid: 3.6, wEnd: 2.2, fillStyle: INK.CHAR });
              } else {
                // 小林：毡帽白翎 + 身前燃着一缕细细敬香轻烟
                ctx.fillStyle = '#3d3328';
                ctx.beginPath(); ctx.ellipse(x, y - 61 + br, 11.5, 5.8, 0, 0, Math.PI * 2); ctx.fill();
                ctx.strokeStyle = '#efe3c6'; ctx.lineWidth = 1.8;
                ctx.beginPath(); ctx.moveTo(x - tf * 3, y - 64 + br); ctx.lineTo(x - tf * 13, y - 73 + br); ctx.stroke();
                const iph = (now * 0.65) % 1;
                ctx.fillStyle = `rgba(220, 210, 190, ${(Math.sin(iph * Math.PI) * 0.45).toFixed(2)})`;
                ctx.beginPath(); ctx.ellipse(x + tf * 16 + Math.sin(now * 2.5) * 3, y - 10 - iph * 34, 2.5 + iph * 4, 2 + iph * 3, 0, 0, Math.PI * 2); ctx.fill();
              }

              if (Math.hypot(hero.x - x, (hero.y - y) * 1.4) < 92) {
                ctx.font = 'bold 12px "Songti SC", serif';
                ctx.textAlign = 'center';
                const nm = pr.role === 'raider' ? '阿七' : pr.role === 'spearman' ? '老陈' : '小林';
                const txt = `E · 叙旧（${nm}）`;
                const tw = ctx.measureText(txt).width + 18;
                ctx.fillStyle = 'rgba(20, 15, 11, 0.80)';
                ctx.strokeStyle = 'rgba(216, 162, 74, 0.65)';
                ctx.lineWidth = 1.1;
                ctx.beginPath(); ctx.roundRect(x - tw * 0.5, y - 96, tw, 22, 5); ctx.fill(); ctx.stroke();
                ctx.fillStyle = '#f6e2b4';
                ctx.fillText(txt, x, y - 81);
              }
            }
            ctx.restore();
          },
        });
      }
    } else if (pr.type === 'banner') {
      items.push({
        y: pr.y,
        draw: (ctx) => {
          // 枯木旗杆
          drawCalligraphicRibbon(ctx, [
            { x: pr.x, y: pr.y }, { x: pr.x + 2, y: pr.y - pr.height * 0.5 }, { x: pr.x - 1, y: pr.y - pr.height },
          ], { wStart: 6.5, wMid: 5.0, wEnd: 3.2, fillStyle: INK.CHAR });
          // 随风翻卷的物理布幡
          const top = pr.chain.nodes;
          const bot = top.map((p, idx) => ({ x: p.x + 2, y: p.y + 30 - idx * 1.6 }));
          drawInkSilhouetteSheet(ctx, top, bot, {
            fillTop: silhouetteOnly ? INK.CHAR : '#8b241c',
            fillBot: silhouetteOnly ? INK.CHAR : '#381512',
            rimLight: true, hemNotch: true, silhouetteOnly,
          });
          if (!silhouetteOnly && top.length > 2) {
            ctx.save();
            ctx.font = 'bold 15px "Songti SC", serif';
            ctx.fillStyle = '#f5e4be';
            ctx.textAlign = 'center';
            ctx.fillText(pr.label, top[2].x, top[2].y + 19);
            ctx.restore();
          }
        },
      });
    } else if (pr.type === 'oil_jar' || pr.type === 'wine_jar') {
      if (!pr.intact) continue;
      items.push({
        y: pr.y,
        draw: (ctx) => {
          const isOil = pr.type === 'oil_jar';
          ctx.save();
          if (!silhouetteOnly) {
            ctx.globalAlpha = 0.65;
            ctx.drawImage(bank.groundShadow, pr.x - 24, pr.y - 9, 48, 18);
            ctx.globalAlpha = 1;
          }
          const jx = pr.x, jy = pr.y;
          const bw = isOil ? 15 : 13, bh = isOil ? 29 : 27;
          // 1) 手拉粗陶坛身（收底、鼓腹、束颈、翻唇立体轮廓）
          const jGrad = ctx.createLinearGradient(jx - bw, jy - bh, jx + bw, jy);
          if (silhouetteOnly) {
            jGrad.addColorStop(0, INK.CHAR); jGrad.addColorStop(1, INK.CHAR);
          } else if (isOil) {
            jGrad.addColorStop(0, '#3e3630'); jGrad.addColorStop(0.45, '#201b18'); jGrad.addColorStop(1, '#100d0b');
          } else {
            jGrad.addColorStop(0, '#9c6640'); jGrad.addColorStop(0.50, '#6a4026'); jGrad.addColorStop(1, '#341f13');
          }
          ctx.fillStyle = jGrad;
          ctx.strokeStyle = INK.CHAR;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(jx - bw * 0.56, jy + 1);
          ctx.bezierCurveTo(jx - bw * 1.12, jy - bh * 0.32, jx - bw * 1.05, jy - bh * 0.78, jx - bw * 0.44, jy - bh * 0.90);
          ctx.lineTo(jx - bw * 0.54, jy - bh - 3);
          ctx.lineTo(jx + bw * 0.54, jy - bh - 3);
          ctx.lineTo(jx + bw * 0.44, jy - bh * 0.90);
          ctx.bezierCurveTo(jx + bw * 1.05, jy - bh * 0.78, jx + bw * 1.12, jy - bh * 0.32, jx + bw * 0.56, jy + 1);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          if (!silhouetteOnly) {
            // 釉面左侧暖光笔触 + 坛颈麻绳
            ctx.strokeStyle = isOil ? 'rgba(218, 206, 186, 0.28)' : 'rgba(252, 232, 198, 0.42)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(jx - bw * 0.62, jy - bh * 0.28);
            ctx.quadraticCurveTo(jx - bw * 0.72, jy - bh * 0.56, jx - bw * 0.44, jy - bh * 0.76);
            ctx.stroke();

            if (isOil) {
              // 略斜手贴旧朱砂「油」符纸（带毛边与墨框）
              ctx.save();
              ctx.translate(jx + 1, jy - bh * 0.48);
              ctx.rotate(-0.08);
              ctx.fillStyle = '#bf3020';
              ctx.strokeStyle = '#26140e';
              ctx.lineWidth = 1.0;
              ctx.fillRect(-6.5, -7.5, 13, 14.5);
              ctx.strokeRect(-6.5, -7.5, 13, 14.5);
              ctx.font = 'bold 10px "Songti SC", serif';
              ctx.fillStyle = '#ffebc0';
              ctx.textAlign = 'center';
              ctx.fillText('油', 0, 3.5);
              ctx.restore();
            } else {
              // 烈酒坛：粗麻封布盖顶 + 朱红细绳结
              ctx.fillStyle = '#dfcaa0';
              ctx.strokeStyle = INK.CHAR;
              ctx.lineWidth = 1.1;
              ctx.beginPath();
              ctx.moveTo(jx - 8.5, jy - bh - 3);
              ctx.quadraticCurveTo(jx, jy - bh - 7.5, jx + 8.5, jy - bh - 3);
              ctx.lineTo(jx + 7.5, jy - bh + 2);
              ctx.lineTo(jx - 7.5, jy - bh + 2);
              ctx.closePath();
              ctx.fill(); ctx.stroke();
              ctx.strokeStyle = '#c42e20';
              ctx.lineWidth = 1.8;
              ctx.beginPath();
              ctx.moveTo(jx - 7, jy - bh + 0.5); ctx.lineTo(jx + 7, jy - bh + 0.5);
              ctx.stroke();
            }
          }
          ctx.restore();
        },
      });
    } else if (pr.type === 'lantern') {
      items.push({
        y: pr.y - 2,
        draw: (ctx) => {
          // 枯木悬架立柱 + 横梁
          const postX = pr.x - 62;
          drawCalligraphicRibbon(ctx, [{ x: postX, y: pr.y - 6 }, { x: postX + 4, y: pr.anchorY - 6 }], {
            wStart: 9, wMid: 7, wEnd: 5.5, fillStyle: INK.CHAR,
          });
          drawCalligraphicRibbon(ctx, [{ x: postX - 10, y: pr.anchorY + 4 }, { x: pr.x + 18, y: pr.anchorY - 2 }], {
            wStart: 6.5, wMid: 5.2, wEnd: 3.5, fillStyle: INK.CHAR,
          });

          if (pr.state === 'smashed') return;
          const lx = pr.x + (pr.state === 'hanging' ? Math.sin(pr.swing) * 58 : 0);
          const ly = pr.curY;
          if (pr.state === 'hanging') {
            ctx.save();
            ctx.strokeStyle = silhouetteOnly ? INK.CHAR : '#bfa476';
            ctx.lineWidth = 1.8;
            ctx.beginPath(); ctx.moveTo(pr.x, pr.anchorY); ctx.lineTo(lx, ly - 14); ctx.stroke();
            ctx.restore();
          }
          ctx.save();
          if (!silhouetteOnly) {
            const g = ctx.createRadialGradient(lx, ly, 4, lx, ly, 62);
            g.addColorStop(0, `rgba(248, 168, 66, ${(preset.fireGlowAlpha + 0.16).toFixed(2)})`);
            g.addColorStop(1, 'rgba(248, 168, 66, 0)');
            ctx.fillStyle = g;
            ctx.beginPath(); ctx.arc(lx, ly, 62, 0, Math.PI * 2); ctx.fill();
          }
          ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#b83222';
          ctx.strokeStyle = INK.CHAR;
          ctx.lineWidth = 2.0;
          ctx.beginPath(); ctx.roundRect(lx - 10, ly - 13, 20, 24, 5); ctx.fill(); ctx.stroke();
          if (!silhouetteOnly) {
            ctx.fillStyle = '#ffeab0';
            ctx.beginPath(); ctx.ellipse(lx, ly, 4.5, 7, 0, 0, Math.PI * 2); ctx.fill();
          }
          ctx.restore();
        },
      });
    } else if (pr.type === 'pillar') {
      items.push({
        y: pr.y,
        draw: (ctx) => {
          ctx.save();
          const sh = pr.shake > 0 ? Math.sin(now * 65) * 4.5 * (pr.shake / 0.35) : 0;
          if (!silhouetteOnly) {
            ctx.globalAlpha = 0.72;
            ctx.drawImage(bank.groundShadow, pr.x - 36, pr.y - 12, 72, 24);
            ctx.globalAlpha = 1;
          }
          ctx.translate(pr.x + sh, pr.y);
          if (pr.hp <= 0) {
            // 倒塌过程动画与落地残垣石堆
            const ang = pr.collapseDir * pr.collapseT * (Math.PI * 0.48);
            ctx.rotate(ang);
            ctx.globalAlpha = 1 - pr.collapseT * 0.32;
          }
          const h = 114;
          // 3/4 石质柱础底座（贴地交代夯土柱体积）
          if (pr.hp > 0) {
            ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#382e24';
            ctx.strokeStyle = INK.CHAR;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.ellipse(0, 2, 23, 10.5, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
          // 3/4 残柱断顶受光截面
          ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#6c5a47';
          ctx.beginPath();
          ctx.moveTo(-17, -h + 10);
          ctx.lineTo(-9, -h - 7);
          ctx.lineTo(7, -h - 2);
          ctx.lineTo(18, -h + 6);
          ctx.lineTo(10, -h + 15);
          ctx.lineTo(-6, -h + 2);
          ctx.closePath();
          ctx.fill();

          const grad = ctx.createLinearGradient(-18, -h, 18, 0);
          if (silhouetteOnly) {
            grad.addColorStop(0, INK.CHAR); grad.addColorStop(1, INK.CHAR);
          } else {
            grad.addColorStop(0, '#4a3d31'); grad.addColorStop(0.65, '#2b221b'); grad.addColorStop(1, '#17120e');
          }
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(-20, 3);
          ctx.lineTo(-17, -h + 10);
          ctx.lineTo(-6, -h + 2);
          ctx.lineTo(10, -h + 15);
          ctx.lineTo(18, -h + 6);
          ctx.lineTo(20, 3);
          ctx.quadraticCurveTo(0, 8, -20, 3);
          ctx.closePath();
          ctx.fill();

          if (!silhouetteOnly) {
            // 斧劈皴柱面明暗竖棱 + 剥落风化层纹 + 柱础碎石
            ctx.strokeStyle = 'rgba(244, 230, 200, 0.30)';
            ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.moveTo(-17, -4); ctx.lineTo(-15, -h + 12); ctx.stroke();
            ctx.strokeStyle = 'rgba(18, 13, 10, 0.44)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(-4, -h + 8); ctx.lineTo(-6, -34); ctx.lineTo(-3, -6);
            ctx.moveTo(8, -h + 18); ctx.lineTo(6, -48); ctx.lineTo(9, -14);
            ctx.moveTo(-14, -h * 0.56); ctx.lineTo(12, -h * 0.52);
            ctx.moveTo(-12, -h * 0.26); ctx.lineTo(14, -h * 0.28);
            ctx.stroke();
            // 柱础边缘碎砂石
            if (pr.hp > 0) {
              ctx.fillStyle = 'rgba(72, 58, 44, 0.52)';
              ctx.beginPath(); ctx.ellipse(-20, 7, 5.2, 2.5, 0.2, 0, Math.PI * 2); ctx.fill();
              ctx.beginPath(); ctx.ellipse(18, 8, 4.4, 2.2, -0.3, 0, Math.PI * 2); ctx.fill();
            }
            // 受损 1 次后露出明显焦墨裂痕提示（告诉玩家再来一重劈必塌！）
            if (pr.hp === 1) {
              drawCalligraphicRibbon(ctx, [
                { x: -15, y: -52 }, { x: -2, y: -42 }, { x: 14, y: -56 },
              ], { wStart: 3.2, wMid: 4.5, wEnd: 1.5, fillStyle: INK.CHAR });
              drawCalligraphicRibbon(ctx, [
                { x: -2, y: -42 }, { x: 4, y: -22 }, { x: 12, y: -12 },
              ], { wStart: 2.8, wMid: 2.0, wEnd: 0.6, fillStyle: '#e8b954', alpha: 0.72 });
            }
          }
          ctx.restore();
        },
      });
    } else if (pr.type === 'gate') {
      // 3/4 立体「赤沙断驿」石牌坊：底座石柱实绘，顶部瓦檐横梁与匾额绕背时丝滑半透！
      items.push({
        y: pr.y + 2,
        draw: (ctx) => {
          const x = pr.x, y = pr.y;
          const roofA = silhouetteOnly ? 1.0 : clamp(pr.roofAlpha ?? 1.0, 0.34, 1.0);
          ctx.save();

          // 1. 地面 3/4 石阶门槛印记 + 左右双石墩基座（人物可从双柱之间自由穿行）
          if (!silhouetteOnly) {
            ctx.fillStyle = 'rgba(72, 58, 44, 0.16)';
            ctx.beginPath();
            ctx.roundRect(x - 46, y - 6, 92, 16, 4);
            ctx.fill();
          }
          for (const px of [x - 50, x + 50]) {
            // 3/4 切角石墩顶面 + 正面
            ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#5d4d3c';
            ctx.strokeStyle = INK.CHAR;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(px - 14, y - 8);
            ctx.lineTo(px + 14, y - 8);
            ctx.lineTo(px + 17, y + 1);
            ctx.lineTo(px - 17, y + 1);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#2a211a';
            ctx.beginPath();
            ctx.rect(px - 17, y + 1, 34, 7.5);
            ctx.fill();
            ctx.stroke();
          }

          // 2. 双立石柱（柱身下半始终稳立，上半随过梁微带景深）
          drawCalligraphicRibbon(ctx, [{ x: x - 50, y: y - 2 }, { x: x - 46, y: y - 162 }], { wStart: 15, wMid: 12.5, wEnd: 10.5, fillStyle: INK.DARK });
          drawCalligraphicRibbon(ctx, [{ x: x + 50, y: y - 2 }, { x: x + 46, y: y - 154 }], { wStart: 15, wMid: 12.5, wEnd: 10.5, fillStyle: INK.DARK });
          if (!silhouetteOnly) {
            ctx.strokeStyle = 'rgba(240, 224, 192, 0.24)';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(x - 53, y - 8); ctx.lineTo(x - 49, y - 152);
            ctx.moveTo(x + 47, y - 8); ctx.lineTo(x + 43, y - 144);
            ctx.stroke();
          }

          // 3. 3/4 俯视石牌坊瓦顶檐脊 + 斗拱横额 + 「赤沙断驿」金边木匾（绕背自动半透）
          ctx.save();
          ctx.globalAlpha *= roofA;
          // 斗拱与主横梁
          drawCalligraphicRibbon(ctx, [
            { x: x - 68, y: y - 144 }, { x, y: y - 150 }, { x: x + 68, y: y - 138 },
          ], { wStart: 11, wMid: 15, wEnd: 10, fillStyle: INK.CHAR });
          drawCalligraphicRibbon(ctx, [
            { x: x - 54, y: y - 128 }, { x, y: y - 132 }, { x: x + 54, y: y - 124 },
          ], { wStart: 6, wMid: 7.5, wEnd: 6, fillStyle: silhouetteOnly ? INK.CHAR : '#2a211a' });

          // 3/4 顶面飞檐石瓦盖（北高南低，带受光屋脊与瓦垄纹）
          const capGrad = ctx.createLinearGradient(x, y - 176, x, y - 144);
          if (silhouetteOnly) {
            capGrad.addColorStop(0, INK.CHAR); capGrad.addColorStop(1, INK.CHAR);
          } else {
            capGrad.addColorStop(0, '#6a5846');
            capGrad.addColorStop(0.55, '#413429');
            capGrad.addColorStop(1, '#1f1813');
          }
          ctx.fillStyle = capGrad;
          ctx.strokeStyle = INK.CHAR;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(x - 74, y - 166);
          ctx.quadraticCurveTo(x, y - 178, x + 74, y - 160);
          ctx.lineTo(x + 80, y - 142);
          ctx.quadraticCurveTo(x, y - 152, x - 80, y - 148);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          if (!silhouetteOnly) {
            // 瓦垄与脊线高光
            ctx.strokeStyle = 'rgba(238, 222, 192, 0.24)';
            ctx.lineWidth = 1.0;
            for (const wx of [-56, -38, -20, -2, 16, 34, 52]) {
              ctx.beginPath();
              ctx.moveTo(x + wx, y - 170 + Math.abs(wx) * 0.08);
              ctx.lineTo(x + wx * 1.05, y - 148 + Math.abs(wx) * 0.06);
              ctx.stroke();
            }
            // 「赤沙断驿」匾额
            ctx.fillStyle = 'rgba(20, 15, 11, 0.90)';
            ctx.strokeStyle = 'rgba(206, 160, 72, 0.72)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(x - 30, y - 142, 60, 24, 2);
            ctx.fill();
            ctx.stroke();
            ctx.font = 'bold 13px "Songti SC", serif';
            ctx.fillStyle = '#f2d9a2';
            ctx.textAlign = 'center';
            ctx.fillText('赤沙断驿', x, y - 125.5);
          }
          ctx.restore();
          ctx.restore();
        },
      });
    } else if (pr.type === 'beacon') {
      items.push({
        y: pr.y + 4,
        draw: (ctx) => {
          const x = pr.x, y = pr.y;
          const topA = silhouetteOnly ? 1.0 : clamp(pr.roofAlpha ?? 1.0, 0.42, 1.0);
          ctx.save();
          // 3/4 烽燧台阶状夯土底座
          ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#3f3328';
          ctx.strokeStyle = INK.CHAR;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(x - 46, y + 6);
          ctx.lineTo(x - 42, y - 14);
          ctx.lineTo(x + 42, y - 14);
          ctx.lineTo(x + 46, y + 6);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.save();
          ctx.globalAlpha *= topA;
          // 塔身渐变立体光影
          const bGrad = ctx.createLinearGradient(x - 40, y - 135, x + 40, y + 6);
          if (silhouetteOnly) {
            bGrad.addColorStop(0, INK.CHAR); bGrad.addColorStop(1, INK.CHAR);
          } else {
            bGrad.addColorStop(0, '#4d3e30');
            bGrad.addColorStop(0.55, '#2b221a');
            bGrad.addColorStop(1, '#17120e');
          }
          ctx.fillStyle = bGrad;
          ctx.beginPath();
          ctx.moveTo(x - 40, y + 4);
          ctx.lineTo(x - 28, y - 132);
          ctx.lineTo(x + 28, y - 132);
          ctx.lineTo(x + 40, y + 4);
          ctx.closePath();
          ctx.fill();

          // 3/4 顶台面与垛口女墙
          ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#645240';
          ctx.strokeStyle = INK.CHAR;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(x - 32, y - 132);
          ctx.lineTo(x - 24, y - 146);
          ctx.lineTo(x + 24, y - 146);
          ctx.lineTo(x + 32, y - 132);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          if (!silhouetteOnly) {
            // 顶台烽火槽（点亮后燃赤炭火光）
            ctx.fillStyle = pr.lit ? '#e85828' : '#1b1510';
            ctx.beginPath();
            ctx.ellipse(x, y - 139, 14, 5.2, 0, 0, Math.PI * 2);
            ctx.fill();
            // 左侧天光棱线
            ctx.strokeStyle = 'rgba(238, 224, 194, 0.24)';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(x - 37, y); ctx.lineTo(x - 26, y - 130);
            ctx.stroke();
          }
          ctx.restore();

          if (pr.lit) {
            // 胜出后直冲云霄的朱砂狼烟！
            for (let k = 0; k < 4; k++) {
              const sw = Math.sin(now * 2.2 + k) * (16 + k * 8) - 24 * stage.windGust;
              drawCalligraphicRibbon(ctx, [
                { x, y: y - 135 },
                { x: x + sw * 0.4, y: y - 210 - k * 25 },
                { x: x + sw, y: y - 300 - k * 35 },
              ], {
                wStart: 18, wMid: 26, wEnd: 6,
                fillStyle: silhouetteOnly ? INK.CHAR : (k === 0 ? '#c43222' : 'rgba(42, 32, 26, 0.55)'),
                alpha: 0.72, dryStreaks: 1,
              });
            }
          }
          if (!silhouetteOnly && Math.hypot(hero.x - x, (hero.y - y) * 1.25) < 108) {
            ctx.font = 'bold 12px "Songti SC", serif';
            ctx.textAlign = 'center';
            const txt = 'E · 登台远眺疆域';
            const tw = ctx.measureText(txt).width + 18;
            ctx.fillStyle = 'rgba(20, 15, 11, 0.84)';
            ctx.strokeStyle = 'rgba(242, 204, 124, 0.72)';
            ctx.lineWidth = 1.1;
            ctx.beginPath(); ctx.roundRect(x - tw * 0.5, y - 168, tw, 21, 5); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#ffe9b8';
            ctx.fillText(txt, x, y - 153.5);
          }
          ctx.restore();
        },
      });
    } else if (pr.type === 'stele') {
      items.push({
        y: pr.y,
        draw: (ctx) => {
          const x = pr.x, y = pr.y, h = pr.h || 92;
          const stSeed = x * 0.13 + y * 0.19;
          ctx.save();
          ctx.translate(x, y);
          // 1) 半埋风沙中的残石碑座（不随碑身倾斜）
          if (!silhouetteOnly) {
            ctx.fillStyle = '#473c31';
            ctx.strokeStyle = INK.CHAR;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.ellipse(0, 3, 22, 8.2, 0, 0, Math.PI * 2);
            ctx.fill(); ctx.stroke();
          }

          ctx.rotate(pr.tilt || 0);
          // 2) 左侧受光石厚度棱面（3/4 立体感关键！）
          if (!silhouetteOnly) {
            ctx.fillStyle = '#6c5d4c';
            ctx.beginPath();
            ctx.moveTo(-19, 1);
            ctx.lineTo(-17, -h + 15);
            ctx.lineTo(-7, -h + 1);
            ctx.lineTo(-4, -h);
            ctx.lineTo(-13, -h + 14);
            ctx.lineTo(-14, 2);
            ctx.closePath();
            ctx.fill();
          }

          // 3) 残碑正面石身
          const grad = ctx.createLinearGradient(-14, -h, 16, 2);
          if (silhouetteOnly) {
            grad.addColorStop(0, INK.CHAR); grad.addColorStop(1, INK.CHAR);
          } else {
            grad.addColorStop(0, '#55493c'); grad.addColorStop(0.62, '#302820'); grad.addColorStop(1, '#19140f');
          }
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(-14, 2);
          ctx.lineTo(-13, -h + 14);
          ctx.lineTo(-4, -h);
          ctx.lineTo(6, -h + 5);
          ctx.lineTo(13, -h + 12);
          ctx.lineTo(16, 2);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(20, 15, 11, 0.72)';
          ctx.lineWidth = 1.3;
          ctx.stroke();

          if (!silhouetteOnly) {
            // 受光石脊高光
            ctx.strokeStyle = 'rgba(242, 228, 198, 0.34)';
            ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.moveTo(-13, -3); ctx.lineTo(-12, -h + 15); ctx.lineTo(-4, -h + 1); ctx.stroke();

            // 竖排双列残缺碑铭笔意（替代 4 条生硬横方块！）
            ctx.strokeStyle = 'rgba(222, 206, 174, 0.36)';
            ctx.lineWidth = 1.15;
            for (const colX of [-3.5, 4.2]) {
              for (let row = 0; row < 5; row++) {
                const hv = hashTerrain(stSeed + colX * 7 + row * 13);
                if (hv < 0.22) continue;
                const ry = -h + 22 + row * 11;
                if (ry > -14) break;
                ctx.beginPath();
                ctx.moveTo(colX - 2.2, ry);
                ctx.lineTo(colX + 2.0, ry + (hv - 0.5) * 2.5);
                ctx.moveTo(colX, ry - 1.5);
                ctx.lineTo(colX + (hv - 0.5) * 2, ry + 5.2);
                ctx.stroke();
              }
            }
            // 斜向风化石裂纹
            ctx.strokeStyle = 'rgba(18, 13, 10, 0.62)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(-12, -h * 0.46); ctx.lineTo(-1, -h * 0.40); ctx.lineTo(9, -h * 0.49);
            ctx.stroke();
          }
          ctx.restore();
        },
      });
    } else if (pr.type === 'dead_tree') {
      items.push({
        y: pr.y,
        draw: (ctx) => {
          const x = pr.x, y = pr.y, h = pr.h || 98, fl = pr.flip || 1;
          const sh = (pr.shake || 0) > 0 ? Math.sin(now * 68) * 4.2 * (pr.shake / 0.32) : 0;
          const col = silhouetteOnly ? INK.CHAR : '#2b221a';
          ctx.save();
          if ((pr.hp ?? 2) <= 0) {
            // 已被砍倒：保留苍劲木桩年轮切口；若非断崖桥木，则在地面绘出倒伏枯干
            ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#38291d';
            ctx.strokeStyle = INK.CHAR;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(x - 9, y + 3);
            ctx.lineTo(x - 7, y - 14);
            ctx.lineTo(x + 8, y - 11);
            ctx.lineTo(x + 10, y + 3);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            if (!silhouetteOnly) {
              ctx.fillStyle = '#c8aa7e';
              ctx.beginPath();
              ctx.ellipse(x + 0.5, y - 12.5, 7.2, 3.2, 0.14, 0, Math.PI * 2);
              ctx.fill();
            }
            if (!pr.bridgedChasmId) {
              const ft = 1 - Math.pow(1 - clamp(pr.fallT || 0, 0, 1), 3);
              const fAng = Math.atan2(pr.fallDirY || 0, pr.fallDirX || fl);
              ctx.save();
              ctx.translate(x, y - 10);
              ctx.rotate(lerp(-Math.PI * 0.5, fAng, ft));
              drawCalligraphicRibbon(ctx, [
                { x: 0, y: 0 },
                { x: h * 0.52, y: -3 },
                { x: h * 0.98, y: 2 },
              ], { wStart: 11, wMid: 7.2, wEnd: 2.5, fillStyle: col, wobble: 0.28, alpha: 0.92 });
              ctx.restore();
            }
            ctx.restore();
            return;
          }

          ctx.translate(sh, 0);
          const tSeed = x * 0.17 + y * 0.23;
          const tipSway = Math.sin(now * 2.1 + tSeed) * 2.2 * stage.windGust;

          // 1) 盘根抓地树根 + 树下零星落枝
          drawCalligraphicRibbon(ctx, [
            { x: x - fl * 2, y: y - 10 }, { x: x - fl * 14, y: y + 1 }, { x: x - fl * 24, y: y + 5 },
          ], { wStart: 6.5, wMid: 3.8, wEnd: 0.8, fillStyle: col, wobble: 0.28 });
          drawCalligraphicRibbon(ctx, [
            { x: x + fl * 2, y: y - 8 }, { x: x + fl * 12, y: y + 2 }, { x: x + fl * 21, y: y + 4 },
          ], { wStart: 5.8, wMid: 3.2, wEnd: 0.7, fillStyle: col, wobble: 0.25 });

          // 2) 苍劲曲折老树主干（带树皮干笔明暗与扭节）
          const midX = x - fl * 9, midY = y - h * 0.44;
          const upX = x + fl * (pr.bridgeHint ? 12 : 6), upY = y - h * 0.80;
          const topX = x + fl * (pr.bridgeHint ? 22 : 14) + tipSway * 0.4, topY = y - h * 1.04;
          drawCalligraphicRibbon(ctx, [
            { x, y: y + 3 },
            { x: midX, y: midY },
            { x: upX, y: upY },
            { x: topX, y: topY },
          ], {
            wStart: pr.bridgeHint ? 15.5 : 13.5,
            wMid: pr.bridgeHint ? 8.8 : 7.4,
            wEnd: 1.6,
            fillStyle: col, wobble: 0.36, dryStreaks: silhouetteOnly ? 0 : 1,
          });

          // 3) 宋元山水「蟹爪枯枝」：主干分出老枝，老枝再折出尖锐小枝！
          const drawGnarledBranch = (pts, w0, w1) => {
            drawCalligraphicRibbon(ctx, pts, {
              wStart: w0, wMid: (w0 + w1) * 0.55, wEnd: w1, fillStyle: col, wobble: 0.32,
            });
          };
          // 左伸老枝 + 两根蟹爪分梢
          const b1x = midX - fl * 26, b1y = midY - h * 0.20;
          drawGnarledBranch([{ x: midX + fl * 1, y: midY - 4 }, { x: b1x, y: b1y }, { x: b1x - fl * 24 + tipSway, y: b1y - h * 0.14 }], 5.8, 0.7);
          drawGnarledBranch([{ x: b1x + fl * 5, y: b1y + 3 }, { x: b1x - fl * 6, y: b1y - h * 0.18 }, { x: b1x + fl * 4 + tipSway, y: b1y - h * 0.27 }], 2.8, 0.5);
          drawGnarledBranch([{ x: b1x - fl * 8, y: b1y - 4 }, { x: b1x - fl * 22, y: b1y + 6 }, { x: b1x - fl * 32 + tipSway, y: b1y + 2 }], 2.2, 0.4);

          // 右伸老枝 + 蟹爪分梢
          const b2x = upX + fl * 24, b2y = upY - h * 0.12;
          drawGnarledBranch([{ x: upX - fl * 2, y: upY + 8 }, { x: b2x, y: b2y }, { x: b2x + fl * 24 + tipSway, y: b2y - h * 0.10 }], 4.8, 0.6);
          drawGnarledBranch([{ x: b2x - fl * 4, y: b2y + 2 }, { x: b2x + fl * 6, y: b2y - h * 0.16 }, { x: b2x + fl * 16 + tipSway, y: b2y - h * 0.20 }], 2.4, 0.45);
          drawGnarledBranch([{ x: b2x + fl * 6, y: b2y - 2 }, { x: b2x + fl * 18, y: b2y + 9 }, { x: b2x + fl * 26 + tipSway, y: b2y + 6 }], 2.0, 0.4);

          // 顶冠短枯杈
          drawGnarledBranch([{ x: upX + fl * 2, y: upY - 6 }, { x: upX - fl * 12, y: upY - h * 0.18 }, { x: upX - fl * 20 + tipSway, y: upY - h * 0.26 }], 3.0, 0.5);

          if (!silhouetteOnly) {
            // 树干左侧淡宣受光枯笔边线 + 树皮皴裂
            ctx.strokeStyle = 'rgba(226, 208, 174, 0.24)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(x - 4, y - 4);
            ctx.quadraticCurveTo(midX - 3, midY, upX - 2, upY);
            ctx.stroke();
          }

          if (!silhouetteOnly) {
            // 崖畔搭桥古树在树腰带有淡淡风化裂纹；已挨一刀 (hp===1) 时露出鲜明浅木刀口！
            if ((pr.hp ?? 2) === 1) {
              ctx.fillStyle = '#e6c896';
              ctx.strokeStyle = INK.CHAR;
              ctx.lineWidth = 1.1;
              ctx.beginPath();
              ctx.moveTo(x - 6, y - 28);
              ctx.lineTo(x + 5, y - 24);
              ctx.lineTo(x - 5, y - 20);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
            } else if (pr.bridgeHint) {
              ctx.strokeStyle = 'rgba(232, 206, 162, 0.42)';
              ctx.lineWidth = 1.3;
              ctx.beginPath();
              ctx.moveTo(x - 4, y - 26);
              ctx.lineTo(x + 4, y - 22);
              ctx.stroke();
            }
          }
          ctx.restore();
        },
      });
    } else if (pr.type === 'frost_stone') {
      items.push({
        y: pr.y + 2,
        draw: (ctx) => {
          const x = pr.x, y = pr.y;
          const sh = (pr.shake || 0) > 0 ? Math.sin(now * 70) * 3.8 * (pr.shake / 0.30) : 0;
          const pulse = 0.72 + Math.sin((pr.pulse || now * 3.2)) * 0.28;
          ctx.save();
          ctx.translate(x + sh, y);
          if (!silhouetteOnly) {
            const aura = ctx.createRadialGradient(0, -22, 4, 0, -22, 48);
            aura.addColorStop(0, `rgba(176, 238, 255, ${(0.42 * pulse).toFixed(3)})`);
            aura.addColorStop(1, 'rgba(176, 238, 255, 0)');
            ctx.fillStyle = aura;
            ctx.beginPath(); ctx.arc(0, -22, 48, 0, Math.PI * 2); ctx.fill();
          }
          // 嶙峋寒髓冰晶石簇（主棱柱 + 侧生冰笋）
          const fg = ctx.createLinearGradient(-14, -52, 16, 4);
          if (silhouetteOnly) {
            fg.addColorStop(0, INK.CHAR); fg.addColorStop(1, INK.CHAR);
          } else {
            fg.addColorStop(0, '#ebfbff');
            fg.addColorStop(0.48, '#88cee4');
            fg.addColorStop(1, '#2b5d72');
          }
          ctx.fillStyle = fg;
          ctx.strokeStyle = INK.CHAR;
          ctx.lineWidth = 1.7;
          ctx.beginPath();
          ctx.moveTo(-16, 3);
          ctx.lineTo(-19, -22);
          ctx.lineTo(-9, -46);
          ctx.lineTo(2, -54);
          ctx.lineTo(13, -34);
          ctx.lineTo(18, -16);
          ctx.lineTo(15, 3);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          if (!silhouetteOnly) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(-7, -43); ctx.lineTo(-2, -12);
            ctx.moveTo(2, -50);  ctx.lineTo(6, -20);
            ctx.stroke();
            if (Math.hypot(hero.x - x, (hero.y - y) * 1.4) < 96) {
              ctx.font = 'bold 11.5px "Songti SC", serif';
              ctx.textAlign = 'center';
              const txt = '挥刀击石 · 凝霜附刃';
              const tw = ctx.measureText(txt).width + 16;
              ctx.fillStyle = 'rgba(16, 24, 30, 0.82)';
              ctx.strokeStyle = 'rgba(148, 224, 246, 0.72)';
              ctx.lineWidth = 1.1;
              ctx.beginPath(); ctx.roundRect(-tw * 0.5, -78, tw, 20, 5); ctx.fill(); ctx.stroke();
              ctx.fillStyle = '#dff8ff';
              ctx.fillText(txt, 0, -64);
            }
          }
          ctx.restore();
        },
      });
    } else if (pr.type === 'grapple_post') {
      items.push({
        y: pr.y + 2,
        draw: (ctx) => {
          const x = pr.x;
          const elevLift = (findPlateauAt(stage, pr.x, pr.y, 4) ? 1 : 0) * 32;
          const y = pr.y - elevLift;
          const distH = Math.hypot(hero.x - pr.x, hero.y - pr.y);
          const inRange = distH <= 430 && distH >= 42;
          ctx.save();
          ctx.translate(x, y);
          drawCalligraphicRibbon(ctx, [{ x: 0, y: 2 }, { x: -1.5, y: -34 }, { x: 1, y: -66 }],
            { wStart: 9.5, wMid: 7.5, wEnd: 5.8, fillStyle: silhouetteOnly ? INK.CHAR : '#38291d' });
          ctx.strokeStyle = silhouetteOnly ? INK.CHAR : (inRange ? '#ffd978' : '#b89452');
          ctx.lineWidth = inRange ? 2.5 : 1.9;
          ctx.beginPath(); ctx.arc(0, -68, 7.5, 0, Math.PI * 2); ctx.stroke();
          if (!silhouetteOnly && inRange) {
            const pulse = 0.65 + Math.sin(now * 5.2 + x * 0.02) * 0.35;
            ctx.strokeStyle = `rgba(255, 232, 152, ${(0.55 * pulse).toFixed(2)})`;
            ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.arc(0, -68, 12 + pulse * 3, 0, Math.PI * 2); ctx.stroke();
            if (distH < 340) {
              ctx.font = 'bold 11px "Songti SC", serif';
              ctx.textAlign = 'center';
              ctx.fillStyle = 'rgba(20, 15, 11, 0.78)';
              ctx.beginPath(); ctx.roundRect(-28, -94, 56, 18, 4); ctx.fill();
              ctx.fillStyle = '#ffe8a4';
              ctx.fillText('G · 飞爪', 0, -81.5);
            }
          }
          ctx.restore();
        },
      });
    } else if (pr.type === 'sword_shrine') {
      items.push({
        y: pr.y + 3,
        draw: (ctx) => {
          const x = pr.x, y = pr.y;
          const sh = (pr.shake || 0) > 0 ? Math.sin(now * 68) * 3.8 * (pr.shake / 0.36) : 0;
          const pulse = 0.70 + Math.sin(pr.pulse || now * 3.0) * 0.30;
          ctx.save();
          ctx.translate(x + sh, y);
          if (!silhouetteOnly) {
            const auraCol = pr.solved ? '148, 224, 188' : '246, 198, 92';
            const aura = ctx.createRadialGradient(0, -28, 4, 0, -28, 54);
            aura.addColorStop(0, `rgba(${auraCol}, ${(0.40 * pulse).toFixed(3)})`);
            aura.addColorStop(1, `rgba(${auraCol}, 0)`);
            ctx.fillStyle = aura;
            ctx.beginPath(); ctx.arc(0, -28, 54, 0, Math.PI * 2); ctx.fill();
          }
          ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#3e352c';
          ctx.strokeStyle = INK.CHAR;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(-22, 3); ctx.lineTo(-18, -16); ctx.lineTo(0, -22); ctx.lineTo(18, -16); ctx.lineTo(22, 3);
          ctx.closePath(); ctx.fill(); ctx.stroke();
          const blades = [{ ox: -9, ang: -0.22, len: 38 }, { ox: 0, ang: 0.03, len: 52 }, { ox: 10, ang: 0.24, len: 34 }];
          for (const bl of blades) {
            ctx.save();
            ctx.translate(bl.ox, -16);
            ctx.rotate(bl.ang);
            ctx.fillStyle = silhouetteOnly ? INK.CHAR : (pr.solved ? '#9ce6c6' : '#d8ccb4');
            ctx.strokeStyle = INK.CHAR;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(-2.6, 0); ctx.lineTo(-1.8, -bl.len); ctx.lineTo(0, -bl.len - 6); ctx.lineTo(2.2, -bl.len + 2); ctx.lineTo(2.6, 0);
            ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.fillStyle = silhouetteOnly ? INK.CHAR : (pr.solved ? '#6bc8a4' : '#c89238');
            ctx.fillRect(-6, -bl.len + 7, 12, 3);
            ctx.restore();
          }
          if (!silhouetteOnly && Math.hypot(hero.x - x, (hero.y - y) * 1.35) < 122) {
            ctx.font = 'bold 11.5px "Songti SC", serif';
            ctx.textAlign = 'center';
            const title = pr.title || '古刀冢';
            const txt = pr.solved ? `${title} · 已悟剑魄` : `${title}（${pr.hint || '以契合刀势破局'}）`;
            const tw = ctx.measureText(txt).width + 18;
            ctx.fillStyle = 'rgba(18, 14, 11, 0.86)';
            ctx.strokeStyle = pr.solved ? 'rgba(132, 218, 178, 0.72)' : 'rgba(238, 192, 96, 0.78)';
            ctx.lineWidth = 1.1;
            ctx.beginPath(); ctx.roundRect(-tw * 0.5, -92, tw, 21, 5); ctx.fill(); ctx.stroke();
            ctx.fillStyle = pr.solved ? '#c6f6e0' : '#ffeab6';
            ctx.fillText(txt, 0, -77.5);
          }
          ctx.restore();
        },
      });
    } else if (pr.type === 'desert_rock') {
      items.push({
        y: pr.y,
        draw: (ctx) => {
          const dip = stage.act1Terrain ? stage.act1Terrain.getVisualElevation(pr.x, pr.y) : 0;
          const x = pr.x, y = pr.y - dip, rx = pr.rx || 34, h = pr.h || 26;
          const rSeed = x * 0.19 + y * 0.27;
          ctx.save();
          // 1) 伴生副石（打破孤零零单块五边形感）
          const subSide = hashTerrain(rSeed) > 0.5 ? 1 : -1;
          const subX = x + subSide * rx * 0.68;
          const subY = y + 3;
          const subRx = rx * 0.46, subH = h * 0.56;
          ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#3f3327';
          ctx.strokeStyle = 'rgba(22, 16, 12, 0.72)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(subX - subRx, subY + 1);
          ctx.lineTo(subX - subRx * 0.62, subY - subH * 0.82);
          ctx.lineTo(subX + subRx * 0.22, subY - subH);
          ctx.lineTo(subX + subRx, subY + 1);
          ctx.closePath();
          ctx.fill(); ctx.stroke();

          // 2) 主风化石体（斧劈皴受光顶面 + 沉墨暗面）
          const grad = ctx.createLinearGradient(x - rx, y - h, x + rx * 0.6, y + 6);
          if (silhouetteOnly) {
            grad.addColorStop(0, INK.CHAR); grad.addColorStop(1, INK.CHAR);
          } else {
            grad.addColorStop(0, '#7c6952'); grad.addColorStop(0.52, '#44372a'); grad.addColorStop(1, '#201913');
          }
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(x - rx, y + 2);
          ctx.lineTo(x - rx * 0.80, y - h * 0.58);
          ctx.lineTo(x - rx * 0.20, y - h);
          ctx.lineTo(x + rx * 0.42, y - h * 0.76);
          ctx.lineTo(x + rx * 0.88, y - h * 0.34);
          ctx.lineTo(x + rx, y + 2);
          ctx.quadraticCurveTo(x, y + 8, x - rx, y + 2);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(24, 18, 14, 0.78)';
          ctx.lineWidth = 1.4;
          ctx.stroke();

          if (!silhouetteOnly) {
            // 受光顶棱亮面（斧劈皴折面）
            ctx.fillStyle = 'rgba(232, 214, 180, 0.20)';
            ctx.beginPath();
            ctx.moveTo(x - rx * 0.80, y - h * 0.58);
            ctx.lineTo(x - rx * 0.20, y - h);
            ctx.lineTo(x + rx * 0.42, y - h * 0.76);
            ctx.lineTo(x - rx * 0.08, y - h * 0.36);
            ctx.closePath();
            ctx.fill();

            // 干笔石棱斜裂痕 + 坡脚积沙柔晕
            ctx.strokeStyle = 'rgba(20, 14, 10, 0.45)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(x - rx * 0.16, y - h + 3);
            ctx.lineTo(x - rx * 0.06, y - h * 0.34);
            ctx.lineTo(x + rx * 0.24, y + 1);
            ctx.moveTo(x + rx * 0.38, y - h * 0.72);
            ctx.lineTo(x + rx * 0.54, y - h * 0.22);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(246, 232, 202, 0.36)';
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.moveTo(x - rx * 0.76, y - h * 0.56);
            ctx.lineTo(x - rx * 0.20, y - h + 1.5);
            ctx.lineTo(x + rx * 0.40, y - h * 0.74);
            ctx.stroke();

            const sdG = ctx.createLinearGradient(0, y - 3, 0, y + 9);
            sdG.addColorStop(0, 'rgba(218, 198, 162, 0)');
            sdG.addColorStop(0.55, 'rgba(218, 198, 162, 0.38)');
            sdG.addColorStop(1, 'rgba(218, 198, 162, 0)');
            ctx.fillStyle = sdG;
            ctx.beginPath(); ctx.ellipse(x, y + 5, rx * 1.05, 6, 0, 0, Math.PI * 2); ctx.fill();
          }
          ctx.restore();
        },
      });
    }
  }

  // 3. 掉落的回血烈酒葫芦
  for (const pk of stage.pickups) {
    items.push({
      y: pk.y,
      draw: (ctx) => {
        const bob = Math.sin(now * 5 + pk.x) * 2.5;
        ctx.save();
        ctx.translate(pk.x, pk.y - 8 + bob);
        if (!silhouetteOnly) {
          const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
          g.addColorStop(0, 'rgba(242, 200, 96, 0.45)');
          g.addColorStop(1, 'rgba(242, 200, 96, 0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#c88d3a';
        ctx.strokeStyle = INK.CHAR;
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(0, 4, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, -5, 4.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        if (!silhouetteOnly) {
          ctx.strokeStyle = INK.CINNABAR;
          ctx.lineWidth = 2.0;
          ctx.beginPath(); ctx.moveTo(-5, -1); ctx.lineTo(5, -1); ctx.stroke();
        }
        ctx.restore();
      },
    });
  }

  // 4. 陨落敌兵随身微光遗物（淡金残笺微芒，走近按 E 静静品读其生前小故事）
  for (const rl of stage.relics) {
    items.push({
      y: rl.y + 1,
      draw: (ctx) => {
        if (silhouetteOnly) return;
        const bob = Math.sin(now * 3.4 + rl.phase) * 3.0;
        const pulse = 0.72 + Math.sin(now * 4.2 + rl.phase) * 0.25;
        ctx.save();
        ctx.translate(rl.x, rl.y - 10 + bob);
        const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 24 * pulse);
        g.addColorStop(0, rl.read ? 'rgba(220, 200, 158, 0.35)' : 'rgba(246, 214, 128, 0.65)');
        g.addColorStop(1, 'rgba(246, 214, 128, 0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, 24 * pulse, 0, Math.PI * 2); ctx.fill();

        // 宣纸残笺 / 木筹微影
        ctx.fillStyle = rl.read ? '#cbb894' : '#f7e8c4';
        ctx.strokeStyle = INK.CHAR;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(-5, -6, 10, 12, 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#a8261c';
        ctx.fillRect(-2.5, -2.5, 5, 2.2);

        if (Math.hypot(hero.x - rl.x, (hero.y - rl.y) * 1.45) < 86) {
          ctx.font = 'bold 12px "Songti SC", serif';
          ctx.textAlign = 'center';
          const txt = 'E · 拾遗物';
          const tw = ctx.measureText(txt).width + 16;
          ctx.fillStyle = 'rgba(20, 15, 11, 0.78)';
          ctx.strokeStyle = 'rgba(216, 162, 74, 0.60)';
          ctx.lineWidth = 1.1;
          ctx.beginPath(); ctx.roundRect(-tw * 0.5, -38, tw, 21, 5); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#f6e2b4';
          ctx.fillText(txt, 0, -23.5);
        }
        ctx.restore();
      },
    });
  }

  // 5. 冰火相激蒸腾的浓白隐身水雾（遮蔽视线，主角入内自动进入潜影态！）
  for (const sc of stage.steamClouds || []) {
    if (viewRect && (sc.x < viewRect.x1 - 140 || sc.x > viewRect.x2 + 140 || sc.y < viewRect.y1 - 140 || sc.y > viewRect.y2 + 140)) continue;
    items.push({
      y: sc.y + 18,
      draw: (ctx) => {
        if (silhouetteOnly) return;
        const a = Math.sin(clamp(sc.life / sc.maxLife, 0, 1) * Math.PI * 0.85 + 0.15) * clamp(sc.life / 1.2, 0, 1);
        ctx.save();
        for (let k = 0; k < 3; k++) {
          const ox = Math.sin(now * 1.4 + k * 2.1 + sc.x * 0.02) * 18;
          const oy = -14 - k * 12 + Math.cos(now * 1.1 + k) * 6;
          const pr = sc.r * (0.85 - k * 0.12);
          const mg = ctx.createRadialGradient(sc.x + ox, sc.y + oy, pr * 0.12, sc.x + ox, sc.y + oy, pr);
          mg.addColorStop(0, `rgba(244, 248, 250, ${(0.56 * a).toFixed(3)})`);
          mg.addColorStop(0.6, `rgba(222, 232, 236, ${(0.28 * a).toFixed(3)})`);
          mg.addColorStop(1, 'rgba(222, 232, 236, 0)');
          ctx.fillStyle = mg;
          ctx.beginPath();
          ctx.ellipse(sc.x + ox, sc.y + oy, pr * 1.15, pr * 0.68, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      },
    });
  }

  // 6. 凌空飞索
  for (const zip of stage.ziplines || []) {
    if (zip.requiresFact && (!facts || !facts.has(zip.requiresFact))) continue;
    const minX = Math.min(zip.x1, zip.x2) - 80, maxX = Math.max(zip.x1, zip.x2) + 80;
    const minY = Math.min(zip.y1, zip.y2) - 120, maxY = Math.max(zip.y1, zip.y2) + 80;
    if (viewRect && (maxX < viewRect.x1 || minX > viewRect.x2 || maxY < viewRect.y1 || minY > viewRect.y2)) continue;
    items.push({
      y: Math.max(zip.y1, zip.y2) + 12,
      draw: (ctx) => {
        const base1 = zip.y1 - (zip.elev1 || 0) * 32;
        const base2 = zip.y2 - (zip.elev2 || 0) * 32;
        const ax = zip.x1, ay = base1 - 64;
        const bx = zip.x2, by = base2 - 64;
        const mx = (ax + bx) * 0.5;
        const my = (ay + by) * 0.5 + 18 + Math.sin(now * 2.2) * 2.5 * stage.windGust;
        ctx.save();
        for (const [px, py, basePy] of [[ax, ay, base1], [bx, by, base2]]) {
          drawCalligraphicRibbon(ctx, [{ x: px, y: basePy + 2 }, { x: px, y: py - 4 }], {
            wStart: 9, wMid: 7, wEnd: 5.5, fillStyle: silhouetteOnly ? INK.CHAR : '#35261a',
          });
          if (!silhouetteOnly) {
            ctx.strokeStyle = '#d8a852';
            ctx.lineWidth = 2.0;
            ctx.beginPath(); ctx.arc(px, py, 5.5, 0, Math.PI * 2); ctx.stroke();
          }
        }
        ctx.strokeStyle = silhouetteOnly ? INK.CHAR : '#2a2420';
        ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(mx, my, bx, by); ctx.stroke();
        if (!silhouetteOnly) {
          ctx.strokeStyle = 'rgba(232, 214, 178, 0.38)';
          ctx.lineWidth = 1.0;
          ctx.beginPath(); ctx.moveTo(ax, ay - 1); ctx.quadraticCurveTo(mx, my - 1, bx, by - 1); ctx.stroke();
          const d1 = Math.hypot(hero.x - zip.x1, (hero.y - zip.y1) * 1.25);
          const d2 = Math.hypot(hero.x - zip.x2, (hero.y - zip.y2) * 1.25);
          if ((d1 < 88 || d2 < 88) && !hero.ziplineRide) {
            const hx = d1 < d2 ? ax : bx;
            const hy = (d1 < d2 ? ay : by) - 22;
            ctx.font = 'bold 11.5px "Songti SC", serif';
            ctx.textAlign = 'center';
            const txt = `E · 乘飞索（${zip.label || '凌空飞渡'}）`;
            const tw = ctx.measureText(txt).width + 16;
            ctx.fillStyle = 'rgba(20, 15, 11, 0.84)';
            ctx.strokeStyle = 'rgba(238, 196, 106, 0.72)';
            ctx.lineWidth = 1.1;
            ctx.beginPath(); ctx.roundRect(hx - tw * 0.5, hy - 14, tw, 20, 5); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#ffeab8';
            ctx.fillText(txt, hx, hy);
          }
        }
        ctx.restore();
      },
    });
  }

  return items;
}

/** 绘制飞散碎叶/陶片（位于角色层之后） */
export function drawStageDebris(ctx, stage, silhouetteOnly) {
  for (const lf of stage.cutLeaves) {
    const a = Math.min(1, (lf.life / lf.maxLife) * 1.5);
    ctx.save();
    ctx.translate(lf.x, lf.y);
    ctx.rotate(lf.rot);
    ctx.globalAlpha = a;
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : lf.color;
    ctx.beginPath();
    ctx.moveTo(-lf.size, 0);
    ctx.quadraticCurveTo(0, -lf.size * 0.55, lf.size, 0);
    ctx.quadraticCurveTo(0, lf.size * 0.55, -lf.size, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

/** 在人物与道具排序之后绘制老马招呼气泡，避免被站在棚前的主角遮挡 */
export function drawTeaNpcMurmur(ctx, stage, silhouetteOnly) {
  if (silhouetteOnly) return;
  const npc = stage.teaNpc;
  if (!npc || !npc.murmur || npc.murmur.life <= 0) return;
  const shed = stage.props.find((p) => p.type === 'tea_shed');
  const nx = shed ? shed.x + 16 : npc.x;
  const ny = shed ? shed.y - 2 : npc.y;

  const fadeIn = clamp((npc.murmur.maxLife - npc.murmur.life) / 0.06, 0, 1);
  const fadeOut = clamp(npc.murmur.life / 0.45, 0, 1);
  const alpha = Math.min(fadeIn, fadeOut) * 0.94;
  if (alpha <= 0.02) return;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = '13px "Songti SC", "STSong", serif';
  ctx.textAlign = 'center';
  const tw = ctx.measureText(npc.murmur.text).width;
  const bw = tw + 22;
  const bh = 25;
  const cx = nx - 10; // 略偏西，避开右侧院落守卫低语气泡
  const by = ny - 86; // 占 y∈[496,521]，与 y-116 处的 E 按键提示不重叠
  ctx.fillStyle = 'rgba(20, 15, 11, 0.84)';
  ctx.strokeStyle = 'rgba(224, 184, 118, 0.56)';
  ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.roundRect(cx - bw * 0.5, by, bw, bh, 5); ctx.fill(); ctx.stroke();
  // 指向老马头顶的极小三角尖
  ctx.beginPath();
  ctx.moveTo(nx - 5, by + bh);
  ctx.lineTo(nx + 4, by + bh);
  ctx.lineTo(nx - 1, by + bh + 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f4e6c6';
  ctx.fillText(npc.murmur.text, cx, by + 16.5);
  ctx.restore();
}

/** 绘制飞行中的石子与羽箭（含破空墨线拖尾、火箭赤焰、弹反熔金箭芒） */
export function drawStageProjectiles(ctx, stage, silhouetteOnly) {
  if (stage.bombs && stage.bombs.length) {
    for (const bm of stage.bombs) {
      const ratio = clamp(bm.fuse / bm.maxFuse, 0, 1);
      const pulse = 0.65 + Math.sin(performance.now() * 0.032) * 0.35;
      ctx.save();
      if (!silhouetteOnly) {
        ctx.fillStyle = 'rgba(20, 14, 10, 0.36)';
        ctx.beginPath(); ctx.ellipse(bm.x, bm.y + 2, 12, 5.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = bm.batted ? 'rgba(255, 224, 120, 0.85)' : `rgba(236, 78, 38, ${(0.35 + (1 - ratio) * 0.55).toFixed(2)})`;
        ctx.lineWidth = bm.batted ? 2.4 : 1.6;
        ctx.beginPath();
        ctx.ellipse(bm.x, bm.y, 18 + (1 - ratio) * 44, (18 + (1 - ratio) * 44) * 0.44, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      const by = bm.y - bm.z - 8;
      ctx.fillStyle = INK.CHAR;
      ctx.strokeStyle = bm.batted ? '#ffe696' : '#d84a28';
      ctx.lineWidth = bm.batted ? 2.4 : 1.6;
      ctx.beginPath(); ctx.arc(bm.x, by, 8.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (!silhouetteOnly) {
        ctx.fillStyle = bm.batted ? '#fff4b8' : '#ff9a36';
        ctx.beginPath(); ctx.arc(bm.x + 4, by - 7, 4.4 * pulse, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  if (stage.swordWaves && stage.swordWaves.length) {
    for (const sw of stage.swordWaves) {
      const a = clamp(sw.life / sw.maxLife, 0, 1);
      const r = sw.heavy ? 54 : 42;
      ctx.save();
      ctx.translate(sw.x, sw.y);
      ctx.rotate(sw.angle);
      ctx.globalAlpha = Math.min(1, a * 1.6);
      ctx.fillStyle = INK.CHAR;
      ctx.beginPath();
      ctx.arc(0, 0, r, -1.08, 1.08);
      ctx.arc(-14, 0, r * 0.94, 1.02, -1.02, true);
      ctx.closePath();
      ctx.fill();
      if (!silhouetteOnly) {
        ctx.fillStyle = sw.frost ? '#b8f2ff' : (sw.team === 'hero' ? '#d8f4ff' : (sw.heavy ? '#ff9678' : '#e4eef6'));
        ctx.beginPath();
        ctx.arc(2, 0, r * 0.96, -0.96, 0.96);
        ctx.arc(-7, 0, r * 0.92, 0.92, -0.92, true);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  if (stage.hooks && stage.hooks.length) {
    for (const hk of stage.hooks) {
      if (!hk.owner) continue;
      const ox = hk.owner.x, oy = hk.owner.y - 60;
      ctx.save();
      ctx.strokeStyle = silhouetteOnly ? INK.CHAR : '#3e3832';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(hk.x, hk.y);
      ctx.stroke();
      ctx.setLineDash([]);
      const ang = Math.atan2(hk.y - oy, hk.x - ox);
      ctx.translate(hk.x, hk.y);
      ctx.rotate(ang);
      ctx.strokeStyle = silhouetteOnly ? INK.CHAR : '#e6eef4';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.moveTo(-6, 0); ctx.lineTo(10, 0);
      ctx.quadraticCurveTo(18, -2, 12, 10);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 1. 抛出的引敌小石子
  for (const pb of stage.pebbles) {
    ctx.save();
    if (!silhouetteOnly) {
      ctx.fillStyle = 'rgba(20, 15, 11, 0.32)';
      ctx.beginPath(); ctx.ellipse(pb.x, pb.y, 4.5, 2.0, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = INK.CHAR;
    ctx.beginPath();
    ctx.arc(pb.x, pb.y - pb.z, 3.6, 0, Math.PI * 2);
    ctx.fill();
    if (!silhouetteOnly) {
      ctx.fillStyle = '#d9ccb2';
      ctx.beginPath();
      ctx.arc(pb.x - 1, pb.y - pb.z - 1, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 2. 飞行的实体羽箭
  for (const ar of stage.arrows) {
    const ang = Math.atan2(ar.vy, ar.vx);
    ctx.save();

    // 破空水墨拖尾
    if (ar.trail.length >= 2) {
      drawCalligraphicRibbon(ctx, ar.trail, {
        wStart: 0.4,
        wMid: ar.reflected ? 4.8 : (ar.fiery ? 4.2 : 2.6),
        wEnd: ar.reflected ? 1.8 : 1.0,
        fillStyle: silhouetteOnly
          ? INK.CHAR
          : ar.reflected
            ? '#ffe694'
            : ar.fiery
              ? 'rgba(232, 92, 34, 0.78)'
              : 'rgba(38, 30, 24, 0.48)',
        alpha: 0.88,
        wobble: 0.1,
      });
    }

    // 地面淡投影
    if (!silhouetteOnly) {
      ctx.fillStyle = 'rgba(20, 15, 11, 0.24)';
      ctx.beginPath();
      ctx.ellipse(ar.x, ar.groundY, 14, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 箭身 + 羽尾 + 寒铁/烈焰箭镞
    ctx.translate(ar.x, ar.y);
    ctx.rotate(ang);

    ctx.strokeStyle = INK.CHAR;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-24, 0);
    ctx.lineTo(14, 0);
    ctx.stroke();

    // 箭尾白/赤羽
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : (ar.reflected ? '#ffe89a' : ar.fiery ? '#c83422' : '#f0e4ca');
    ctx.beginPath();
    ctx.moveTo(-24, 0); ctx.lineTo(-16, -4.5); ctx.lineTo(-13, 0); ctx.lineTo(-16, 4.5);
    ctx.closePath();
    ctx.fill();

    // 锋锐箭镞
    ctx.fillStyle = silhouetteOnly ? INK.CHAR : (ar.reflected ? '#fff6ce' : ar.fiery ? '#ff7236' : '#f5eedc');
    ctx.strokeStyle = INK.CHAR;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(21, 0); ctx.lineTo(11, -4.0); ctx.lineTo(13, 0); ctx.lineTo(11, 4.0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if ((ar.fiery || ar.reflected) && !silhouetteOnly) {
      const g = ctx.createRadialGradient(15, 0, 1, 15, 0, 14);
      g.addColorStop(0, ar.reflected ? 'rgba(255, 244, 184, 0.92)' : 'rgba(255, 210, 110, 0.92)');
      g.addColorStop(0.5, ar.reflected ? 'rgba(232, 184, 72, 0.45)' : 'rgba(220, 62, 28, 0.55)');
      g.addColorStop(1, 'rgba(220, 62, 28, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(15, 0, 14, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

/** 3/4 俯视角前景氛围层：残夜冷墨幕 + 全屏斜掠飞沙笔丝（移除横版底边芦苇幕） */
export function drawWorldForeground(ctx, stage, camX, viewW, viewH, t, silhouetteOnly) {
  if (silhouetteOnly) return;
  const preset = getTimePreset(stage);

  if (preset.nightWash > 0) {
    ctx.save();
    ctx.fillStyle = `rgba(14, 18, 28, ${(preset.nightWash * 0.85).toFixed(3)})`;
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.restore();
  }

  const terrain = stage.regionDef ? stage.regionDef.terrain : 'post_main';
  const isSnowCliff = terrain === 'frost_cliff' || terrain === 'sword_tomb';
  const gs = stage.galeState;

  ctx.save();
  const galeMult = gs && gs.phase === 'surge' ? 2.4 : gs && gs.phase === 'warn' ? 1.45 : 1.0;
  ctx.strokeStyle = isSnowCliff
    ? (gs && gs.phase === 'surge' ? 'rgba(248, 252, 255, 0.58)' : 'rgba(240, 246, 252, 0.34)')
    : (stage.timeId === 'night' ? 'rgba(216, 224, 236, 0.14)' : 'rgba(102, 82, 58, 0.17)');
  ctx.lineWidth = isSnowCliff ? (gs && gs.phase === 'surge' ? 1.9 : 1.3) : 1.05;
  for (const s of stage.sandStreaks) {
    const sx = ((s.x % (viewW + 160)) + (viewW + 160)) % (viewW + 160) - 80;
    const sy = ((s.y % (viewH + 120)) + (viewH + 120)) % (viewH + 120) - 60;
    const seg = s.len * (0.65 + stage.windGust * 0.55) * (isSnowCliff ? galeMult : 1.0);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx - seg, sy + seg * (isSnowCliff ? 0.15 : 0.09));
    ctx.stroke();
  }

  // 暮沙柔光斜射与缓缓浮游的暖尘微粒（极克制氛围层次，绝不遮挡战斗读招！）
  const isCanal = terrain === 'canal_tunnels' || terrain === 'canal_sanctum';
  if (!isCanal && !isSnowCliff && stage.timeId === 'dusk') {
    const beam = ctx.createLinearGradient(0, 0, viewW * 0.68, viewH * 0.62);
    beam.addColorStop(0, 'rgba(248, 178, 92, 0.10)');
    beam.addColorStop(0.55, 'rgba(240, 198, 134, 0.04)');
    beam.addColorStop(1, 'rgba(240, 198, 134, 0)');
    ctx.fillStyle = beam;
    ctx.fillRect(0, 0, viewW, viewH);
  }
  if (!isCanal) {
    const moteColor = isSnowCliff
      ? '242, 248, 255'
      : stage.timeId === 'night' ? '208, 222, 240' : '248, 212, 146';
    const moteCnt = isSnowCliff ? 22 : 16;
    for (let mi = 0; mi < moteCnt; mi++) {
      const mx = (((mi * 197.3 - t * (28 + (mi % 4) * 14) - camX * 0.22) % (viewW + 80)) + (viewW + 80)) % (viewW + 80) - 40;
      const my = (((mi * 113.7 + Math.sin(t * 0.9 + mi * 1.7) * 26 + t * (isSnowCliff ? 22 : 6)) % (viewH + 60)) + (viewH + 60)) % (viewH + 60) - 30;
      const mr = isSnowCliff ? (1.4 + (mi % 3) * 0.8) : (1.1 + (mi % 3) * 0.6);
      const ma = (0.20 + Math.sin(t * 1.8 + mi * 2.3) * 0.12) * (isSnowCliff ? 1.4 : 1.0);
      ctx.fillStyle = `rgba(${moteColor}, ${Math.max(0.05, ma).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // 极轻古画画幅四缘宣墨微晕（收束视觉焦点，保持清澈透亮）
  const vig = ctx.createRadialGradient(viewW * 0.5, viewH * 0.5, Math.min(viewW, viewH) * 0.36, viewW * 0.5, viewH * 0.5, Math.max(viewW, viewH) * 0.72);
  vig.addColorStop(0, 'rgba(24, 18, 12, 0)');
  vig.addColorStop(1, stage.timeId === 'night' ? 'rgba(10, 14, 22, 0.24)' : 'rgba(38, 28, 18, 0.14)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, viewW, viewH);

  if (isSnowCliff && gs && (gs.phase === 'warn' || gs.phase === 'surge')) {
    ctx.font = 'bold 12px "Songti SC", serif';
    ctx.textAlign = 'center';
    const txt = gs.phase === 'surge' ? '◀ 朔风骤起 · 逆风难行（躲碑后或驭风破之）' : '◀ 崖风渐紧……';
    const tw = ctx.measureText(txt).width + 22;
    ctx.fillStyle = gs.phase === 'surge' ? 'rgba(22, 30, 40, 0.72)' : 'rgba(22, 30, 40, 0.48)';
    ctx.strokeStyle = gs.phase === 'surge' ? 'rgba(214, 232, 246, 0.65)' : 'rgba(196, 214, 228, 0.38)';
    ctx.lineWidth = 1.0;
    ctx.beginPath(); ctx.roundRect(viewW * 0.5 - tw * 0.5, 86, tw, 22, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = gs.phase === 'surge' ? '#f0f8ff' : '#d2e2ee';
    ctx.fillText(txt, viewW * 0.5, 101);
  }
  ctx.restore();
}

/** 骨架调试模式专用：可视化所有 3/4 地面碰撞脚印与绕背半透遮挡区（正常水墨模式完全不绘制） */
export function drawStageFootprintsDebug(ctx, stage) {
  ctx.save();
  ctx.save();
  ctx.strokeStyle = 'rgba(42, 214, 198, 0.75)';
  ctx.lineWidth = 2.0;
  ctx.setLineDash([8, 5]);
  for (const e of WORLD_BOUNDARY_EDGES) {
    ctx.beginPath();
    ctx.moveTo(e.x1, e.y1);
    ctx.lineTo(e.x2, e.y2);
    ctx.stroke();
  }
  ctx.restore();
  for (const pr of stage.props) {
    const fps = getActivePropFootprints(pr);
    for (const fp of fps) {
      ctx.strokeStyle = pr.heightClass === 'solid' ? 'rgba(56, 178, 206, 0.72)' : 'rgba(226, 166, 62, 0.72)';
      ctx.fillStyle = pr.heightClass === 'solid' ? 'rgba(56, 178, 206, 0.14)' : 'rgba(226, 166, 62, 0.14)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      if (fp.kind === 'ellipse') {
        ctx.ellipse(fp.cx, fp.cy, fp.rx, fp.ry, 0, 0, Math.PI * 2);
      } else if (fp.kind === 'rect') {
        ctx.roundRect(fp.x1, fp.y1, fp.x2 - fp.x1, fp.y2 - fp.y1, 4);
      }
      ctx.fill();
      ctx.stroke();
    }
    if (pr.occluderBox) {
      const b = pr.occluderBox;
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = 'rgba(196, 56, 44, 0.68)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(b.x1, b.y1, b.x2 - b.x1, b.y2 - b.y1);
      ctx.restore();
    }
  }
  ctx.restore();
}

let _canalLightCanvas = null;
let _canalLightCtx = null;

/** 暗渠动态提灯与油灯火光遮罩（destination-out 挖光圈，零每帧新建画布 GC） */
export function drawCanalLightingOverlay(ctx, stage, hero, enemies, camX, camY, effZoom, viewW, viewH, silhouetteOnly) {
  if (silhouetteOnly) return;
  const dark = stage ? (stage.canalDarkness || 0) : 0;
  if (dark <= 0.04) return;

  const w = Math.max(1, Math.round(viewW));
  const h = Math.max(1, Math.round(viewH));
  if (!_canalLightCanvas) {
    _canalLightCanvas = document.createElement('canvas');
    _canalLightCtx = _canalLightCanvas.getContext('2d');
  }
  if (_canalLightCanvas.width !== w || _canalLightCanvas.height !== h) {
    _canalLightCanvas.width = w;
    _canalLightCanvas.height = h;
  }

  const lctx = _canalLightCtx;
  const toScreen = (wx, wy) => ({
    x: (wx - camX) * effZoom + w * 0.5,
    y: (wy - camY) * effZoom + h * 0.50,
  });

  lctx.save();
  lctx.globalCompositeOperation = 'source-over';
  lctx.clearRect(0, 0, w, h);
  lctx.fillStyle = `rgba(9, 13, 20, ${dark.toFixed(2)})`;
  lctx.fillRect(0, 0, w, h);

  lctx.globalCompositeOperation = 'destination-out';
  const punch = (wx, wy, radius, strength = 1.0) => {
    const p = toScreen(wx, wy);
    const r = radius * effZoom;
    if (p.x + r < 0 || p.x - r > w || p.y + r < 0 || p.y - r > h) return;
    const g = lctx.createRadialGradient(p.x, p.y, r * 0.14, p.x, p.y, r);
    g.addColorStop(0, `rgba(0,0,0,${strength.toFixed(2)})`);
    g.addColorStop(0.62, `rgba(0,0,0,${(strength * 0.58).toFixed(2)})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = g;
    lctx.beginPath();
    lctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    lctx.fill();
  };

  if (hero) {
    const frostBonus = (hero.frostBladeTimer || 0) > 0 ? 35 : 0;
    const heroLightR = ((hero.skills && hero.skills.shadowSense) ? 255 : 152) + frostBonus;
    punch(hero.x, hero.y - 42, heroLightR, 0.96);
  }
  for (const pr of stage.props) {
    if (pr.type === 'campfire' && pr.lit) punch(pr.x, pr.y - 18, 275, 1.0);
    else if (pr.type === 'canal_brazier' && pr.lit) punch(pr.x, pr.y - 28, 255, 1.0);
    else if (pr.type === 'lantern' && pr.state === 'hanging') punch(pr.x, pr.curY, 195, 0.90);
    else if (pr.type === 'frost_stone') punch(pr.x, pr.y - 20, 128, 0.68);
  }
  for (const fz of stage.fireZones) {
    punch(fz.x, fz.y - 12, fz.r * 2.2, 0.96);
  }
  for (const en of enemies) {
    if (en.animState === 'dead') continue;
    if (en.archetype === 'hookman' && en.lanternIntact) {
      punch(en.x + en.faceSign * 14, en.y - 52, 220, 0.95);
    } else if (en.archetype === 'chiwei' && !en.inShadowStealth) {
      punch(en.x, en.y - 48, 128, 0.72);
    }
  }
  lctx.restore();

  ctx.save();
  ctx.drawImage(_canalLightCanvas, 0, 0, w, h);
  ctx.restore();
}
