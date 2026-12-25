// 问题 2 核心模块：全大陆山口/斜坡水墨路标 + 绝壁受阻智能寻路引导系统
// 1) 为所有跨区主斜坡、桥梁与降索口提供统一数据结构与水墨山口路标/迎风朱幡（零碰撞、避开 90px 中心净空、零同步构片）；
// 2) 当主角持续顶着不可通行绝壁移动 >= 0.50s 时，自动沿崖壁流出一缕青金寻路风丝与极简方位标，
//    精准指向能跨越当前绝壁的最近山口/斜坡/吊桥/降索（彻底消除“以为撞空气墙下不去”的迷茫与挫败感）。

import { clamp } from '../core/math.js';
import {
  CLIFF_H,
  CONTINENT_BRIDGES,
  CONTINENT_RAMPS,
  WATERFALL_PASSAGES,
} from '../terrain/continentSpec.js';

const INK_LINE = '#19130f';
const DOMAIN_INK = '#110f0d';

/** 跨区主通道元数据（仅涵盖大区通行主斜坡，排除据点内微瞭望台小台阶） */
const MAJOR_RAMP_INFO = Object.freeze({
  ramp_east_descent:         { name: '东崖盘山道', fromDest: '东关古道',   toDest: '丹霞孤台' },
  ramp_iron_gate_rise:       { name: '铁闸关古道', fromDest: '铁闸关',     toDest: '焚粮荒营' },
  ramp_citadel_stairs:       { name: '百级玄石阶', fromDest: '凉州总坛',   toDest: '铁闸关' },
  ramp_nw_headwater:         { name: '西北河源道', fromDest: '北域雪岭',   toDest: '西风沙口' },
  ramp_sw_river:             { name: '西南河岸坡', fromDest: '干涸古河床', toDest: '西风沙口' },
  ramp_se_breach:            { name: '东南豁口坡', fromDest: '东关古道',   toDest: '干涸古河床' },
  ramp_north_snow_pass:      { name: '霜崖盘雪道', fromDest: '霜骨绝壁',   toDest: '北荒残碑林' },
  ramp_sword_tomb_ridge:     { name: '剑冢东脊道', fromDest: '剑冢长索台', toDest: '绝壁剑冢' },
  ramp_ne_foothill_return:   { name: '雪麓东归道', fromDest: '东关铁闸',   toDest: '东北雪麓' },
  ramp_se_south_wing_a:      { name: '南翼登城谷', fromDest: '凉州南翼',   toDest: '东南暗渠口' },
  ramp_sw_grassland_pass:    { name: '西南风道',   fromDest: '苍茫大草原', toDest: '西南沙洲' },
  ramp_marsh_to_rainforest:  { name: '南荒泽林古道', fromDest: '苍翠雨林', toDest: '苍茫大草原' },
  ramp_thunder_gorge_ascent: { name: '断雷登台道', fromDest: '紫电雷台',   toDest: '断雷峡谷' },
  ramp_rf_upper_terrace:     { name: '上林苔石坡', fromDest: '绯花古药台', toDest: '雨林中层泽域' },
  ramp_rf_sinkhole_entry:    { name: '古榕幽渊坡', fromDest: '幽菌毒瘴渊', toDest: '雨林中层泽域' },
});

function compassDirLabel(dx, dy) {
  const ang = Math.atan2(dy, dx);
  const dirs = ['正东', '东南', '正南', '西南', '正西', '西北', '正北', '东北'];
  const idx = Math.round(((ang + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8;
  return dirs[idx];
}

function hasFact(factsProxy, key) {
  if (!key) return true;
  if (!factsProxy) return false;
  return typeof factsProxy.has === 'function' ? Boolean(factsProxy.has(key)) : Boolean(factsProxy[key]);
}

export function createPassGuidanceSystem({ heightCache, rappelPosts = [] } = {}) {
  const endpoints = [];
  const signposts = [];

  const sampleZSafe = (x, y, fallbackZ = 0) => {
    if (!heightCache) return fallbackZ;
    if (typeof heightCache.sampleZIfReady === 'function') {
      const zR = heightCache.sampleZIfReady(x, y);
      if (zR !== null && Number.isFinite(zR)) return zR;
    }
    if (typeof heightCache.sampleZ === 'function') {
      const zS = heightCache.sampleZ(x, y);
      if (Number.isFinite(zS)) return zS;
    }
    return fallbackZ;
  };

  // 1) 注册主斜坡双端通道点 + 入口路标（仅放在单侧路肩，非对称避免镜像且严守 90px 通道中心净空）
  for (let i = 0; i < CONTINENT_RAMPS.length; i++) {
    const rp = CONTINENT_RAMPS[i];
    const meta = MAJOR_RAMP_INFO[rp.id];
    if (!meta) continue;
    const dx = rp.x2 - rp.x1;
    const dy = rp.y2 - rp.y1;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const px = -uy;
    const py = ux;
    const shoulder = Math.max(108, (rp.w || 140) * 0.52 + 24);

    endpoints.push({
      id: rp.id,
      kind: 'ramp',
      label: meta.name,
      destLabel: meta.fromDest,
      x: rp.x1,
      y: rp.y1,
      z: rp.z1,
      crossDx: ux,
      crossDy: uy,
      requiresFact: null,
    });
    endpoints.push({
      id: rp.id,
      kind: 'ramp',
      label: meta.name,
      destLabel: meta.toDest,
      x: rp.x2,
      y: rp.y2,
      z: rp.z2,
      crossDx: -ux,
      crossDy: -uy,
      requiresFact: null,
    });

    // 在起点端单侧路肩放置水墨指路牌与朱幡（大区核心跨界口再放终点端对侧路标）
    const sx1 = rp.x1 + px * shoulder;
    const sy1 = rp.y1 + py * shoulder;
    signposts.push({
      id: `sign_${rp.id}_a`,
      passId: rp.id,
      label: meta.name,
      destLabel: meta.fromDest,
      x: sx1,
      y: sy1,
      terrainZ: sampleZSafe(sx1, sy1, rp.z1),
      dirX: ux,
      dirY: uy,
      seed: i * 17.3 + 3.1,
    });

    if (
      rp.id === 'ramp_sw_grassland_pass'
      || rp.id === 'ramp_marsh_to_rainforest'
      || rp.id === 'ramp_thunder_gorge_ascent'
      || rp.id === 'ramp_sw_river'
      || rp.id === 'ramp_se_breach'
      || rp.id === 'ramp_north_snow_pass'
    ) {
      const sx2 = rp.x2 - px * shoulder;
      const sy2 = rp.y2 - py * shoulder;
      signposts.push({
        id: `sign_${rp.id}_b`,
        passId: rp.id,
        label: meta.name,
        destLabel: meta.toDest,
        x: sx2,
        y: sy2,
        terrainZ: sampleZSafe(sx2, sy2, rp.z2),
        dirX: -ux,
        dirY: -uy,
        seed: i * 29.1 + 11.7,
      });
    }
  }

  // 2) 注册跨崖主桥梁
  for (let i = 0; i < CONTINENT_BRIDGES.length; i++) {
    const br = CONTINENT_BRIDGES[i];
    if (br.id !== 'bridge_east_drawbridge' && br.id !== 'bridge_thunder_suspension') continue;
    const dx = br.x2 - br.x1;
    const dy = br.y2 - br.y1;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const isDraw = br.id === 'bridge_east_drawbridge';
    endpoints.push({
      id: br.id,
      kind: 'bridge',
      label: isDraw ? '东崖吊桥' : '断雷铁索云桥',
      destLabel: isDraw ? '东关古道' : '断雷峡谷',
      x: br.x1,
      y: br.y1,
      z: br.z1,
      crossDx: ux,
      crossDy: uy,
      requiresFact: br.requiresFact || null,
    });
    endpoints.push({
      id: br.id,
      kind: 'bridge',
      label: isDraw ? '东崖吊桥' : '断雷铁索云桥',
      destLabel: isDraw ? '丹霞孤台' : '东北雪麓',
      x: br.x2,
      y: br.y2,
      z: br.z2,
      crossDx: -ux,
      crossDy: -uy,
      requiresFact: br.requiresFact || null,
    });
  }

  // 3) 注册 4 条绝壁降索起落端
  for (let i = 0; i < rappelPosts.length; i++) {
    const rp = rappelPosts[i];
    if (!rp || !rp.top || !rp.bot) continue;
    const dx = rp.bot.x - rp.top.x;
    const dy = rp.bot.y - rp.top.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    endpoints.push({
      id: rp.id,
      kind: 'rappel',
      label: rp.name || '绝壁降索',
      destLabel: rp.destName || '崖下',
      x: rp.top.x,
      y: rp.top.y,
      z: rp.top.z,
      crossDx: ux,
      crossDy: uy,
      requiresFact: rp.requiresFact || null,
    });
    endpoints.push({
      id: rp.id,
      kind: 'rappel',
      label: rp.name || '绝壁降索',
      destLabel: rp.returnName || '崖上',
      x: rp.bot.x,
      y: rp.bot.y,
      z: rp.bot.z,
      crossDx: -ux,
      crossDy: -uy,
      requiresFact: rp.requiresFact || null,
    });
  }

  // 4) 注册百丈落日巨瀑入口
  for (let i = 0; i < WATERFALL_PASSAGES.length; i++) {
    const wf = WATERFALL_PASSAGES[i];
    endpoints.push({
      id: wf.id,
      kind: 'waterfall',
      label: wf.name,
      destLabel: '苍翠雨林',
      x: wf.lipSafeX,
      y: wf.lipSafeY,
      z: 0.04,
      crossDx: 0,
      crossDy: 1,
      requiresFact: null,
    });
  }

  // 运行时绝壁受阻引导状态（零每帧分配）
  const state = {
    blockedAccum: 0,
    activeTimer: 0,
    activeDuration: 4.5,
    cooldown: 0,
    target: null,
    bannerText: '',
    dirX: 1,
    dirY: 0,
    dist: 0,
    strands: Array.from({ length: 6 }, (_, i) => ({
      phase: i * 0.17,
      offset: (i - 2.5) * 14,
      speed: 0.92 + (i % 3) * 0.15,
      len: 64 + (i % 3) * 20,
    })),
  };

  /** 根据主角当前位置、海拔与受阻企图方向，选出最贴合的跨越山口/斜坡/吊桥/降索 */
  function findBestPassForBlockedHero(hero, { reqDx = 0, reqDy = 0, factsProxy = null } = {}) {
    if (!hero || !Number.isFinite(hero.x) || !Number.isFinite(hero.y)) return null;
    const heroZ = Number.isFinite(hero.terrainZ) ? hero.terrainZ : 0;
    const reqLen = Math.hypot(reqDx, reqDy);
    const uReqX = reqLen > 0.01 ? reqDx / reqLen : 0;
    const uReqY = reqLen > 0.01 ? reqDy / reqLen : 0;

    // 特殊情景感知：在南河谷北侧往南撞上 25,000px 分水岭 southRidge -> 强优先指引下草原通道
    const pushingSouthAtRidge = uReqY > 0.45 && hero.y >= 13600 && hero.y <= 17950 && hero.x >= 4400 && hero.x <= 31500 && heroZ < 0.75;

    let best = null;
    let bestScore = Infinity;

    for (let i = 0; i < endpoints.length; i++) {
      const ep = endpoints[i];
      const dx = ep.x - hero.x;
      const dy = ep.y - hero.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 75) continue;

      const unlocked = hasFact(factsProxy, ep.requiresFact);
      const dz = Math.abs(ep.z - heroZ);
      const crossAlign = reqLen > 0.01 ? (ep.crossDx * uReqX + ep.crossDy * uReqY) : 0;

      let score = dist;
      // 1) 未解锁降索/吊桥降权（但若完全无其它近路仍可提示方向）
      if (!unlocked) score *= 2.6;
      // 2) 海拔兼容优先（同层起步的山口最直接可达）
      if (dz <= 0.45) score *= 0.62;
      else if (dz <= 1.05) score *= 1.05;
      else score *= (1.65 + dz * 1.15);
      // 3) 通行跨越方向与玩家受阻方向一致时强加权
      if (crossAlign >= 0.45) score *= 0.32;
      else if (crossAlign >= 0.10) score *= 0.72;
      else if (crossAlign <= -0.35) score *= 2.8;

      if (pushingSouthAtRidge) {
        if (ep.id === 'ramp_sw_grassland_pass' && ep.crossDy > 0.5) {
          score *= 0.16;
        } else if (ep.id === 'wf_sunset_rainforest' && hero.x > 26500) {
          score *= 0.35;
        }
      }

      if (score < bestScore) {
        bestScore = score;
        const invD = 1 / (dist || 1);
        const dirLabel = compassDirLabel(dx, dy);
        const bannerText = unlocked
          ? `前方绝壁 · 向${dirLabel}寻「${ep.label}」往${ep.destLabel}`
          : `前方绝壁 · 「${ep.label}」需铁令开启（先往东崖破阵）`;
        best = {
          id: ep.id,
          kind: ep.kind,
          label: ep.label,
          destLabel: ep.destLabel,
          x: ep.x,
          y: ep.y,
          z: ep.z,
          dist,
          dirX: dx * invD,
          dirY: dy * invD,
          dirLabel,
          locked: !unlocked,
          bannerText,
        };
      }
    }
    return best;
  }

  function updateBlockedState(dt, {
    hero,
    blockedByCliff = false,
    reqDx = 0,
    reqDy = 0,
    factsProxy = null,
    inCombat = false,
  } = {}) {
    if (!hero || !Number.isFinite(dt) || dt <= 0) return null;
    if (state.cooldown > 0) state.cooldown = Math.max(0, state.cooldown - dt);

    if (state.activeTimer > 0) {
      state.activeTimer = Math.max(0, state.activeTimer - dt);
      if (state.target) {
        const dx = state.target.x - hero.x;
        const dy = state.target.y - hero.y;
        const d = Math.hypot(dx, dy) || 1;
        state.dirX = dx / d;
        state.dirY = dy / d;
        state.dist = d;
        if (d < 160) state.activeTimer = Math.min(state.activeTimer, 0.25);
      }
      if (state.activeTimer <= 0) {
        state.target = null;
        state.bannerText = '';
      }
    }

    if (inCombat) {
      state.blockedAccum = 0;
      return null;
    }

    const pressing = Math.hypot(reqDx, reqDy) > 0.15;
    if (blockedByCliff && pressing) {
      state.blockedAccum += dt;
      if (state.blockedAccum >= 0.50 && state.cooldown <= 0) {
        const best = findBestPassForBlockedHero(hero, { reqDx, reqDy, factsProxy });
        if (best) {
          state.target = best;
          state.bannerText = best.bannerText;
          state.dirX = best.dirX;
          state.dirY = best.dirY;
          state.dist = best.dist;
          state.activeDuration = 4.6;
          state.activeTimer = state.activeDuration;
          state.cooldown = 3.2;
          state.blockedAccum = 0;
          return best;
        }
      }
    } else {
      state.blockedAccum = Math.max(0, state.blockedAccum - dt * 2.4);
    }
    return null;
  }

  function getActiveGuidance() {
    if (state.activeTimer <= 0 || !state.target) return null;
    return {
      target: state.target,
      bannerText: state.bannerText,
      dirX: state.dirX,
      dirY: state.dirY,
      dist: state.dist,
      alpha: clamp(Math.min(state.activeTimer * 2.0, (state.activeDuration - state.activeTimer) * 4.5 + 0.15), 0, 1),
    };
  }

  /** 将全图主要山口水墨指路牌与朱金引路幡提交至统一 Y 深度队列 */
  function collectSignpostDrawables(drawQueue, {
    viewRect,
    hero = null,
    time = 0,
    silhouetteOnly = false,
    renderMode = 'normal',
  }) {
    if (!viewRect) return;
    const isDomain = renderMode === 'ink_domain';
    const sil = silhouetteOnly || isDomain;

    for (let i = 0; i < signposts.length; i++) {
      const sp = signposts[i];
      const sy = sp.y - sp.terrainZ * CLIFF_H;
      if (sp.x < viewRect.x1 - 180 || sp.x > viewRect.x2 + 180 || sy < viewRect.y1 - 180 || sy > viewRect.y2 + 180) {
        continue;
      }
      const heroDist = hero ? Math.hypot(hero.x - sp.x, hero.y - sp.y) : 9999;

      drawQueue.push({
        y: sp.y,
        draw: (ctx) => {
          const flutter = Math.sin(time * 3.4 + sp.seed) * 4.5;
          const dirSign = sp.dirX >= -0.05 ? 1 : -1;
          ctx.save();
          ctx.translate(sp.x, sy);

          // 1) 接地碎石堆与投影
          if (!sil) {
            ctx.fillStyle = 'rgba(22, 15, 10, 0.28)';
            ctx.beginPath();
            ctx.ellipse(5, 3, 20, 7.5, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#7e7161';
            ctx.strokeStyle = INK_LINE;
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.ellipse(-7, 2, 7.5, 4.2, -0.1, 0, Math.PI * 2);
            ctx.ellipse(6, 3, 6.2, 3.6, 0.15, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }

          // 2) 木质山口路柱 + 挑出指路木牌
          ctx.fillStyle = sil ? DOMAIN_INK : '#4c3624';
          ctx.strokeStyle = INK_LINE;
          ctx.lineWidth = 1.6;
          ctx.fillRect(-3.5, -56, 7, 58);
          ctx.strokeRect(-3.5, -56, 7, 58);

          // 指向通道方向的尖头木牌
          ctx.save();
          ctx.translate(0, -40);
          ctx.fillStyle = sil ? DOMAIN_INK : '#7a5a3a';
          ctx.beginPath();
          ctx.moveTo(-dirSign * 6, -7);
          ctx.lineTo(dirSign * 22, -7);
          ctx.lineTo(dirSign * 31, 0);
          ctx.lineTo(dirSign * 22, 7);
          ctx.lineTo(-dirSign * 6, 7);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();

          // 3) 迎风飘动朱金引路长幡（远距离高辨识度，一眼看出前方有路可通！）
          if (!sil) {
            ctx.fillStyle = '#b93224';
            ctx.strokeStyle = INK_LINE;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(0, -56);
            ctx.quadraticCurveTo(dirSign * 14, -52 + flutter * 0.45, dirSign * 26, -45 + flutter);
            ctx.lineTo(dirSign * 20, -37 + flutter * 0.85);
            ctx.quadraticCurveTo(dirSign * 10, -43 + flutter * 0.35, 0, -46);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // 幡沿细金边
            ctx.strokeStyle = 'rgba(246, 214, 138, 0.75)';
            ctx.lineWidth = 1.0;
            ctx.beginPath();
            ctx.moveTo(dirSign * 2, -54);
            ctx.quadraticCurveTo(dirSign * 13, -50 + flutter * 0.42, dirSign * 24, -44 + flutter);
            ctx.stroke();
          }

          // 4) 靠近时自动浮现极简水墨木牌地名（无攻略按键文案，纯世界地标语境）
          if (!sil && heroDist < 420) {
            const labelAlpha = clamp((420 - heroDist) / 140, 0, 1);
            const arrowGlyph = sp.dirY > 0.45 ? '↓' : sp.dirY < -0.45 ? '↑' : (sp.dirX >= 0 ? '→' : '←');
            const text = `${sp.label} ${arrowGlyph} ${sp.destLabel}`;
            ctx.save();
            ctx.globalAlpha = labelAlpha * 0.92;
            ctx.font = 'bold 12.5px "Songti SC", "STSong", serif';
            ctx.textAlign = 'center';
            const tw = ctx.measureText(text).width + 18;
            ctx.fillStyle = 'rgba(20, 15, 11, 0.82)';
            ctx.strokeStyle = 'rgba(226, 182, 108, 0.68)';
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.roundRect(-tw * 0.5, -86, tw, 22, 11);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#f8e6bd';
            ctx.fillText(text, 0, -71);
            ctx.restore();
          }

          ctx.restore();
        },
      });
    }
  }

  /** 世界空间绝壁寻路风丝（顶崖受阻时从主角脚边柔和流向最近山口方向） */
  function drawGuidanceWorld(ctx, { hero, time = 0, renderMode = 'normal' }) {
    if (renderMode === 'ink_domain' || !hero) return;
    const active = getActiveGuidance();
    if (!active || active.alpha <= 0.02) return;

    const hx = hero.x;
    const hsy = hero.y - (hero.terrainZ || 0) * CLIFF_H - 22;
    const ux = active.dirX;
    const uy = active.dirY;
    const px = -uy;
    const py = ux;

    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < state.strands.length; i++) {
      const s = state.strands[i];
      const prog = (time * s.speed + s.phase) % 1;
      const travel = 24 + prog * 150;
      const sway = Math.sin(prog * Math.PI * 2 + i * 1.4) * 10;
      const sx = hx + ux * travel + px * (s.offset + sway);
      const sy = hsy + uy * travel + py * (s.offset + sway);
      const ex = sx + ux * s.len;
      const ey = sy + uy * s.len;
      const mx = (sx + ex) * 0.5 + px * Math.sin(prog * Math.PI * 3 + i) * 7;
      const my = (sy + ey) * 0.5 + py * Math.sin(prog * Math.PI * 3 + i) * 7;
      const segAlpha = Math.sin(prog * Math.PI) * active.alpha * (i % 2 === 0 ? 0.68 : 0.44);
      if (segAlpha <= 0.03) continue;
      ctx.strokeStyle = i % 2 === 0
        ? `rgba(248, 218, 140, ${segAlpha.toFixed(3)})`
        : `rgba(176, 224, 212, ${segAlpha.toFixed(3)})`;
      ctx.lineWidth = i % 2 === 0 ? 2.1 : 1.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(mx, my, ex, ey);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** 屏幕空间绝壁山口方向提示条（自动避让顶部罗盘与俯瞰题款，绝不遮挡战斗视野） */
  function drawGuidanceHud(ctx, { viewW, viewH, renderMode = 'normal', topOffset = 0 }) {
    if (renderMode === 'ink_domain' || !Number.isFinite(viewW) || viewW < 160) return;
    const active = getActiveGuidance();
    if (!active || active.alpha <= 0.02) return;

    const ang = Math.atan2(active.dirY, active.dirX);
    const steps = Math.max(10, Math.round(active.dist / 32));
    const text = `${active.bannerText} · 约 ${steps} 步`;

    ctx.save();
    ctx.globalAlpha = active.alpha * 0.94;
    ctx.font = 'bold 13.5px "Songti SC", "STSong", serif';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(text).width + 44;
    const cx = viewW * 0.5;
    const cy = Math.min(98, Math.max(62, viewH * 0.10)) + topOffset;

    ctx.fillStyle = 'rgba(20, 15, 11, 0.86)';
    ctx.strokeStyle = 'rgba(232, 184, 96, 0.72)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(cx - tw * 0.5, cy - 15, tw, 30, 15);
    ctx.fill();
    ctx.stroke();

    // 左侧小方向箭头
    ctx.save();
    ctx.translate(cx - tw * 0.5 + 18, cy);
    ctx.rotate(ang);
    ctx.fillStyle = '#f5cf7a';
    ctx.strokeStyle = '#1b120c';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(-4, -5);
    ctx.lineTo(-1.5, 0);
    ctx.lineTo(-4, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#fff0c8';
    ctx.fillText(text, cx + 8, cy + 4.5);
    ctx.restore();
  }

  return {
    endpoints,
    signposts,
    findBestPassForBlockedHero,
    updateBlockedState,
    getActiveGuidance,
    collectSignpostDrawables,
    drawGuidanceWorld,
    drawGuidanceHud,
  };
}
