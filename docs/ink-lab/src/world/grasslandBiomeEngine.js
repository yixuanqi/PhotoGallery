// Phase E2-R0 / E2-R1 / E2-R2 · 苍茫大草原（grassland）专属生态造景、方案 A 弯河水陆与西风火道引擎
// - 覆盖「牧野长风驿 (changfeng_relay)」与「弯河芦苇渡 (reed_bend_ford)」两座已精修亚区；
// - 全量地物经 PlacementSolver 校验（Gate E3-d 零违规）；
// - 弯河水体 100% 同源读取 surfaceTruth.js evalReedBendWaterSD，含 2.5D 旧木桩栈桥、4 石沙洲绕翼渡口、5 尾游鱼、4 只惊群草原黄羊与干燥枯草捆顺西风火道！

import { paintWetStone } from '../render/wildInk.js';
import { clamp } from '../core/math.js';
import { CLIFF_H, resolveBasinAtPoint } from '../terrain/continentSpec.js';
import { createPlacementSolver } from '../terrain/placementSolver.js';
import {
  evalReedBendWaterSD,
  RAINFOREST_CROSSINGS,
  RAINFOREST_WATER_BY_ID,
} from '../terrain/surfaceTruth.js';
import { drawContinentPropInk } from '../render/continentPropsRenderer.js';

export function resolveGrasslandSubRegion(wx, wy) {
  if (Math.hypot(wx - 15860, wy - 24830) <= 1350) {
    return { id: 'changfeng_relay', name: '牧野长风驿' };
  }
  if (Math.hypot(wx - 18200, wy - 26560) <= 1350) {
    return { id: 'reed_bend_ford', name: '弯河芦苇渡' };
  }
  if (Math.hypot(wx - 22200, wy - 23900) <= 1350) {
    return { id: 'banner_fort', name: '残旗古牧垒' };
  }
  if (Math.hypot(wx - 17800, wy - 29200) <= 1350) {
    return { id: 'megalith_arena', name: '古牧巨石阵' };
  }
  return { id: 'grassland_wild', name: '苍茫大草原' };
}

/**
 * 构建苍茫大草原已精修亚区的引擎级静态自然造景（全部走 PlacementSolver 零违规校验！）
 */
export function buildGrasslandScenicFlora(heightCache) {
  const sampleZ = (x, y) => (heightCache && typeof heightCache.sampleZ === 'function' ? heightCache.sampleZ(x, y) : 0.06);
  const solver = createPlacementSolver({ heightCache, includeMacroRivers: true });
  const items = [];
  const push = (p) => {
    if (!p) return null;
    items.push({
      ...p,
      terrainZ: p.terrainZ != null ? p.terrainZ : sampleZ(p.x, p.y),
    });
    return p;
  };

  // 1) Phase E2-R1 「牧野长风驿」外围远景孤榆、西南风丘高草与东南野花坡（东侧风道刻意留出 ~35% 辽阔空白！）
  [
    ['gr_e_cf_elm_w',     'steppe_elm',        15140, 24360, 1.28],
    ['gr_e_cf_elm_s',     'steppe_elm',        15360, 25360, 1.16],
    ['gr_e_cf_grass_nw',  'steppe_tall_grass', 15265, 24695, 1.24],
    ['gr_e_cf_grass_w',   'steppe_tall_grass', 15195, 24985, 1.20],
    ['gr_e_cf_grass_s1',  'steppe_tall_grass', 15745, 25295, 1.22],
    ['gr_e_cf_grass_se',  'steppe_tall_grass', 16245, 25215, 1.18],
    ['gr_e_cf_flower_sw', 'steppe_wildflower', 15285, 25165, 1.14],
    ['gr_e_cf_flower_se', 'steppe_wildflower', 16210, 25045, 1.16],
    ['gr_e_cf_flower_ne', 'steppe_wildflower', 16320, 24455, 1.10],
  ].forEach(([id, type, x, y, scale]) => {
    push(solver.tryPlace({ id, type, x, y, scale }, { maxRadius: 72 }));
  });

  // 2) Phase E2-R2 「弯河芦苇渡」外围框景孤榆、西南高草、东南野花与东岸芦苇荡（东北 ~35% 惊鹿草甸留白！）
  [
    ['gr_e_rb_elm_w',     'steppe_elm',        17325, 26360, 1.18],
    ['gr_e_rb_elm_s',     'steppe_elm',        18240, 26940, 1.16],
    ['gr_e_rb_grass_w',   'steppe_tall_grass', 17420, 26820, 1.22],
    ['gr_e_rb_grass_se',  'steppe_tall_grass', 18755, 26885, 1.18],
    ['gr_e_rb_flower_nw', 'steppe_wildflower', 17455, 26175, 1.12],
    ['gr_e_rb_flower_s',  'steppe_wildflower', 18115, 26925, 1.14],
    ['gr_e_rb_reed_e',    'steppe_reed_bed',   18820, 26365, 1.16],
  ].forEach(([id, type, x, y, scale]) => {
    push(solver.tryPlace({ id, type, x, y, scale }, { maxRadius: 72 }));
  });

  // 3) Phase E2-R3 「残旗古牧垒」外围框景孤榆、高草与野花（东侧 ~33% 顺风拉扯区彻底留白！）
  [
    ['gr_e_bf_elm_w',     'steppe_elm',        21395, 23925, 1.16],
    ['gr_e_bf_grass_ne',  'steppe_tall_grass', 22520, 23650, 1.18],
    ['gr_e_bf_grass_nw',  'steppe_tall_grass', 21625, 23540, 1.20],
    ['gr_e_bf_flower_sw', 'steppe_wildflower', 21715, 24265, 1.14],
    ['gr_e_bf_flower_ne', 'steppe_wildflower', 22625, 23535, 1.10],
  ].forEach(([id, type, x, y, scale]) => {
    push(solver.tryPlace({ id, type, x, y, scale }, { maxRadius: 72 }));
  });

  // 4) Phase E2-R4 「古牧巨石阵」外缘框景孤榆、高草与野花（东/东南 ~35% 游斗留白区彻底清透！）
  [
    ['gr_e_ma_elm_s',     'steppe_elm',        17620, 29680, 1.18],
    ['gr_e_ma_grass_nw',  'steppe_tall_grass', 17025, 28730, 1.20],
    ['gr_e_ma_grass_w',   'steppe_tall_grass', 17065, 29340, 1.18],
    ['gr_e_ma_flower_sw', 'steppe_wildflower', 17090, 29545, 1.14],
    ['gr_e_ma_flower_e',  'steppe_wildflower', 18440, 29485, 1.10],
  ].forEach(([id, type, x, y, scale]) => {
    push(solver.tryPlace({ id, type, x, y, scale }, { maxRadius: 72 }));
  });

  return items;
}

export function createGrasslandBiomeEngine({ heightCache, spriteBank = null }) {
  const scenicFlora = buildGrasslandScenicFlora(heightCache);
  const windMotes = [];
  for (let i = 0; i < 42; i++) {
    windMotes.push({
      u: (i * 0.371) % 1,
      v: ((i * 0.618 + 0.13) % 1),
      spd: 0.24 + (i % 5) * 0.065,
      size: 1.8 + (i % 3) * 0.9,
      phase: i * 1.47,
      kind: i % 3 === 0 ? 'seed' : 'blade',
    });
  }

  // 弯河芦苇渡 5 尾草原游鱼（在河湾深浅水中自由游弋，主角涉水或斩水时受惊跃水！）
  const reedBendFish = [
    { x: 17965, y: 26585, angle:  0.14, speed: 30, size: 1.08, kind: 'koi',  phase: 0.4, fleeTimer: 0, jumpZ: 0, jumpVz: 0 },
    { x: 18155, y: 26562, angle:  3.02, speed: 27, size: 0.96, kind: 'jade', phase: 1.8, fleeTimer: 0, jumpZ: 0, jumpVz: 0 },
    { x: 18315, y: 26468, angle: -0.18, speed: 32, size: 1.02, kind: 'jade', phase: 3.1, fleeTimer: 0, jumpZ: 0, jumpVz: 0 },
    { x: 18525, y: 26625, angle:  2.88, speed: 29, size: 1.10, kind: 'koi',  phase: 4.5, fleeTimer: 0, jumpZ: 0, jumpVz: 0 },
    { x: 18715, y: 26525, angle: -0.22, speed: 28, size: 0.94, kind: 'jade', phase: 5.6, fleeTimer: 0, jumpZ: 0, jumpVz: 0 },
  ];

  // 东北 ~35% 开阔草甸：4 只低头啃草的草原黄羊/野鹿（受疾跑或斩击惊动沿东北成群狂奔！）
  const antelopeHerd = [
    { x: 18575, y: 26245, homeX: 18575, homeY: 26245, vx: 0, vy: 0, face:  1, state: 'graze', phase: 0.5, calmCd: 0 },
    { x: 18645, y: 26278, homeX: 18645, homeY: 26278, vx: 0, vy: 0, face: -1, state: 'graze', phase: 1.9, calmCd: 0 },
    { x: 18715, y: 26238, homeX: 18715, homeY: 26238, vx: 0, vy: 0, face:  1, state: 'graze', phase: 3.2, calmCd: 0 },
    { x: 18695, y: 26308, homeX: 18695, homeY: 26308, vx: 0, vy: 0, face:  1, state: 'graze', phase: 4.7, calmCd: 0 },
  ];

  // 弯河水纹、斩水碧浪与干燥枯草捆顺西风蔓延火道
  const waterRipples = [];
  const waterSlashes = [];
  const windFireStrips = []; // { x, y, len, life, maxLife, tickCd }
  const bannerDropRings = []; // { x, y, r0, r1, life, maxLife }
  let heroRippleCd = 0;

  function isInReedBendWater(wx, wy) {
    if (wx < 16920 || wx > 19280 || wy < 26080 || wy > 27040) return false;
    return evalReedBendWaterSD(wx, wy) <= 0;
  }

  function triggerWaterSlash(wx, wy, angle = 0, heavy = false) {
    if (!isInReedBendWater(wx, wy) && evalReedBendWaterSD(wx, wy) > 58) return false;
    waterSlashes.push({
      x: wx,
      y: wy,
      angle,
      heavy: Boolean(heavy),
      life: heavy ? 0.62 : 0.46,
      maxLife: heavy ? 0.62 : 0.46,
      r0: heavy ? 42 : 30,
      r1: heavy ? 132 : 96,
    });
    for (let i = 0; i < reedBendFish.length; i++) {
      const f = reedBendFish[i];
      if (Math.hypot(f.x - wx, f.y - wy) < 220) {
        f.fleeTimer = 2.4;
        f.angle = Math.atan2(f.y - wy, f.x - wx);
        if (f.jumpZ <= 0.1) f.jumpVz = 95 + (i % 3) * 18;
      }
    }
    return true;
  }

  function triggerPebbleWaterSplash(wx, wy) {
    if (!isInReedBendWater(wx, wy)) return false;
    waterRipples.push({ x: wx, y: wy, r0: 6, r1: 48, life: 0.72, maxLife: 0.72, color: '236, 255, 248' });
    waterRipples.push({ x: wx, y: wy, r0: 4, r1: 28, life: 0.52, maxLife: 0.52, color: '248, 255, 252' });
    return true;
  }

  /** 点燃草原干燥枯草捆 -> 顺西风 (+X) 铺开 225px 狭长火道，并自动链式引燃下风口枯草捆！ */
  function igniteHayBaleNear(props, wx, wy, radius = 92) {
    if (!Array.isArray(props)) return false;
    let ignited = false;
    const queue = [];
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (!p || p.type !== 'steppe_hay_bale' || p.burned || (p.burnTimer || 0) > 0) continue;
      if (Math.hypot(p.x - wx, p.y - wy) <= radius) {
        queue.push(p);
      }
    }
    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur.burned || (cur.burnTimer || 0) > 0) continue;
      cur.burnTimer = 6.5;
      cur.burned = true;
      ignited = true;
      windFireStrips.push({
        x: cur.x + 12,
        y: cur.y,
        len: 225,
        life: 6.5,
        maxLife: 6.5,
        tickCd: 0.25,
      });
      // 顺西风链式引燃东侧下风口相邻枯草捆（+240px 内且 |Δy| <= 52）
      for (let j = 0; j < props.length; j++) {
        const nxt = props[j];
        if (!nxt || nxt === cur || nxt.type !== 'steppe_hay_bale' || nxt.burned || (nxt.burnTimer || 0) > 0) continue;
        if (nxt.x > cur.x && nxt.x - cur.x <= 240 && Math.abs(nxt.y - cur.y) <= 52) {
          queue.push(nxt);
        }
      }
    }
    return ignited;
  }

  /** 挥刀斩断「引风残旗桩」拉绳 -> 旗杆顺西风向东轰然砸落，砸晕并重创落点周边敌兵架势！ */
  function chopBannerPoleNear(props, enemies, wx, wy, radius = 92) {
    if (!Array.isArray(props)) return 0;
    let choppedCount = 0;
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (!p || p.type !== 'steppe_banner_pole' || p.chopped) continue;
      if (Math.hypot(p.x - wx, p.y - wy) <= radius) {
        p.chopped = true;
        choppedCount += 1;
        const hitX = p.x + 68;
        const hitY = p.y + 8;
        bannerDropRings.push({ x: hitX, y: hitY, r0: 14, r1: 118, life: 0.65, maxLife: 0.65 });
        if (Array.isArray(enemies)) {
          for (let k = 0; k < enemies.length; k++) {
            const en = enemies[k];
            if (!en || en.animState === 'dead') continue;
            if (Math.hypot(en.x - hitX, (en.y - hitY) * 1.2) <= 135) {
              en.posture = Math.min(en.maxPosture || 96, (en.posture || 0) + 72);
              en.hp = Math.max(1, (en.hp || 100) - 28);
              en.hitFlash = 0.25;
              en.animState = 'staggered';
              en.staggerTimer = Math.max(en.staggerTimer || 0, 2.8);
              if (en.combat) en.combat.activeMove = null;
            }
          }
        }
      }
    }
    return choppedCount;
  }

  function update(dt, { hero = null, enemies = null, props = null, onWaterSplash = null } = {}) {
    const step = Math.min(0.05, Math.max(0.001, dt || 0.016));
    for (let i = 0; i < windMotes.length; i++) {
      const m = windMotes[i];
      m.u = (m.u + m.spd * step) % 1;
      m.v = (m.v + 0.025 * step + Math.sin(m.phase + m.u * 9) * 0.004 * step + 1) % 1;
    }

    // 1) 更新枯草捆余火计时与顺西风火道灼烧敌兵（仅在草原附近或存在活跃火道时扫描 props，零全图空转）
    const nearGrassland = !hero || (hero.x <= 32500 && hero.y >= 16200);
    if (Array.isArray(props) && (nearGrassland || windFireStrips.length > 0)) {
      for (let i = 0; i < props.length; i++) {
        const p = props[i];
        if (p && p.type === 'steppe_hay_bale' && (p.burnTimer || 0) > 0) {
          p.burnTimer = Math.max(0, p.burnTimer - step);
        }
      }
    }
    for (let i = windFireStrips.length - 1; i >= 0; i--) {
      const fs = windFireStrips[i];
      fs.life -= step;
      fs.tickCd -= step;
      if (fs.tickCd <= 0 && Array.isArray(enemies)) {
        fs.tickCd = 0.45;
        const spread = clamp(1 - fs.life / fs.maxLife, 0.25, 1.0) * fs.len;
        for (let k = 0; k < enemies.length; k++) {
          const en = enemies[k];
          if (!en || en.animState === 'dead') continue;
          if (en.x >= fs.x - 24 && en.x <= fs.x + spread && Math.abs(en.y - fs.y) <= 44) {
            en.burnTimer = Math.max(en.burnTimer || 0, 2.2);
          }
        }
      }
      if (fs.life <= 0) windFireStrips.splice(i, 1);
    }

    // 2) 更新弯河水纹与斩水浪
    for (let i = waterRipples.length - 1; i >= 0; i--) {
      waterRipples[i].life -= step;
      if (waterRipples[i].life <= 0) waterRipples.splice(i, 1);
    }
    for (let i = waterSlashes.length - 1; i >= 0; i--) {
      waterSlashes[i].life -= step;
      if (waterSlashes[i].life <= 0) waterSlashes.splice(i, 1);
    }
    for (let i = bannerDropRings.length - 1; i >= 0; i--) {
      bannerDropRings[i].life -= step;
      if (bannerDropRings[i].life <= 0) bannerDropRings.splice(i, 1);
    }

    // 主角在弯河浅滩行走时激起柔白涟漪
    heroRippleCd = Math.max(0, heroRippleCd - step);
    if (hero && hero.inWater && !hero.onBridge && isInReedBendWater(hero.x, hero.y)) {
      const spd = Math.hypot(hero.vx || 0, hero.vy || 0);
      if (spd > 28 && heroRippleCd <= 0) {
        heroRippleCd = spd > 180 ? 0.16 : 0.30;
        waterRipples.push({ x: hero.x, y: hero.y + 2, r0: 8, r1: spd > 180 ? 44 : 28, life: 0.62, maxLife: 0.62, color: '234, 254, 248' });
        if (spd > 180) onWaterSplash?.(hero.x);
      }
    }

    // 3) 仅当主角靠近弯河芦苇渡时更新游鱼与惊群黄羊
    if (hero && Math.hypot(hero.x - 18200, hero.y - 26560) < 1650) {
      for (let i = 0; i < reedBendFish.length; i++) {
        const f = reedBendFish[i];
        f.fleeTimer = Math.max(0, f.fleeTimer - step);
        if (f.jumpZ > 0 || f.jumpVz > 0) {
          f.jumpZ += f.jumpVz * step;
          f.jumpVz -= 320 * step;
          if (f.jumpZ <= 0) {
            f.jumpZ = 0; f.jumpVz = 0;
            waterRipples.push({ x: f.x, y: f.y, r0: 6, r1: 30, life: 0.55, maxLife: 0.55, color: '236, 255, 250' });
          }
        }
        const curSpd = f.fleeTimer > 0 ? f.speed * 2.4 : f.speed;
        const nx = f.x + Math.cos(f.angle) * curSpd * step;
        const ny = f.y + Math.sin(f.angle) * curSpd * step;
        if (nx > 17320 && nx < 18980 && evalReedBendWaterSD(nx, ny) <= -14) {
          f.x = nx; f.y = ny;
          f.angle += Math.sin(f.phase + nx * 0.008) * 0.45 * step;
        } else {
          f.angle += 1.65;
        }
      }

      // 惊群草原黄羊：主角疾跑/挥刀逼近 260px 内 -> 成群向东北狂奔并散回
      const heroNoisy = Boolean(hero.animState === 'run' || hero.animState === 'dash' || (hero.combat && hero.combat.activeMove));
      for (let i = 0; i < antelopeHerd.length; i++) {
        const a = antelopeHerd[i];
        const dH = Math.hypot(hero.x - a.x, hero.y - a.y);
        if (dH < (heroNoisy ? 290 : 145) && a.state !== 'flee') {
          for (let j = 0; j < antelopeHerd.length; j++) {
            antelopeHerd[j].state = 'flee';
            antelopeHerd[j].calmCd = 5.5;
            antelopeHerd[j].face = 1;
          }
        }
        if (a.state === 'flee') {
          a.calmCd -= step;
          a.vx = 235 + (i % 3) * 26;
          a.vy = -52 + (i - 1.5) * 14;
          a.x = clamp(a.x + a.vx * step, 18200, 19180);
          a.y = clamp(a.y + a.vy * step, 26060, 26390);
          if (a.calmCd <= 0) a.state = 'return';
        } else if (a.state === 'return') {
          const dx = a.homeX - a.x, dy = a.homeY - a.y;
          const d = Math.hypot(dx, dy);
          if (d < 14) { a.state = 'graze'; a.vx = 0; a.vy = 0; }
          else {
            a.vx = (dx / d) * 72; a.vy = (dy / d) * 72;
            a.face = a.vx >= 0 ? 1 : -1;
            a.x += a.vx * step; a.y += a.vy * step;
          }
        }
      }
    }
  }

  function drawGroundLayer(ctx, { viewRect, time = 0, renderMode = 'normal' }) {
    if (!viewRect) return;
    const isDomain = renderMode === 'ink_domain';

    // === A. 牧野长风驿 (15860, 24830) 地面层 ===
    {
      const cx = 15860, cy = 24830;
      const zBase = heightCache ? heightCache.sampleZ(cx, cy) : 0.06;
      const sy = cy - zBase * CLIFF_H;
      if (cx >= viewRect.x1 - 1250 && cx <= viewRect.x2 + 1250 && sy >= viewRect.y1 - 950 && sy <= viewRect.y2 + 950) {
        ctx.save();
        if (!isDomain) {
          const yg = ctx.createRadialGradient(cx, sy + 18, 22, cx, sy + 18, 215);
          yg.addColorStop(0, 'rgba(182, 158, 114, 0.34)');
          yg.addColorStop(0.58, 'rgba(168, 150, 106, 0.16)');
          yg.addColorStop(1, 'rgba(168, 150, 106, 0)');
          ctx.fillStyle = yg;
          ctx.beginPath(); ctx.ellipse(cx, sy + 18, 215, 115, -0.06, 0, Math.PI * 2); ctx.fill();

          const eg = ctx.createRadialGradient(16460, sy - 65, 30, 16460, sy - 65, 360);
          eg.addColorStop(0, 'rgba(248, 236, 194, 0.22)');
          eg.addColorStop(0.65, 'rgba(232, 222, 178, 0.09)');
          eg.addColorStop(1, 'rgba(232, 222, 178, 0)');
          ctx.fillStyle = eg;
          ctx.beginPath(); ctx.ellipse(16460, sy - 65, 360, 175, 0.05, 0, Math.PI * 2); ctx.fill();
        }
        const tx = 16045, tyW = 25095;
        const tSy = tyW - (heightCache ? heightCache.sampleZ(tx, tyW) : 0.06) * CLIFF_H;
        const runeStones = [
          [-62, -12, 18, 9, 0.22], [-38, 28, 20, 10, -0.14], [12, 36, 22, 10, 0.18],
          [58, 18, 19, 9, -0.25],  [52, -22, 17, 8, 0.32],   [-14, -36, 21, 9, -0.08],
        ];
        for (let i = 0; i < runeStones.length; i++) {
          const [ox, oy, rx, ry, rot] = runeStones[i];
          ctx.save();
          ctx.translate(tx + ox, tSy + oy);
          ctx.rotate(rot);
          ctx.fillStyle = isDomain ? 'rgba(34, 32, 28, 0.44)' : 'rgba(138, 126, 100, 0.50)';
          ctx.strokeStyle = 'rgba(42, 36, 26, 0.34)';
          ctx.lineWidth = 0.9;
          ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.restore();
        }
        if (!isDomain) {
          ctx.strokeStyle = 'rgba(236, 226, 186, 0.28)';
          ctx.lineWidth = 1.4;
          ctx.lineCap = 'round';
          for (let k = 0; k < 7; k++) {
            const ph = (time * (0.28 + (k % 3) * 0.06) + k * 0.17) % 1;
            const wx = 15450 + ph * 1350;
            const wy = sy - 190 + k * 76 + Math.sin(ph * 6.28 + k) * 14;
            const env = Math.sin(ph * Math.PI);
            ctx.globalAlpha = env * 0.45;
            ctx.beginPath();
            ctx.moveTo(wx, wy);
            ctx.quadraticCurveTo(wx + 48, wy - 6, wx + 96, wy + 5);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }

    // === B. 弯河芦苇渡 (18200, 26560) 地面层：Smooth-Min 弯河 × 2.5D 旧木桩栈桥 × 4 石汀步 × 游鱼 × 枯草火道！ ===
    {
      const cx = 18200, cy = 26560;
      const zBase = 0.0;
      const sy = cy - zBase * CLIFF_H;
      if (cx >= viewRect.x1 - 1350 && cx <= viewRect.x2 + 1350 && sy >= viewRect.y1 - 950 && sy <= viewRect.y2 + 950) {
        ctx.save();

        // 1) 东北 ~35% 开阔草甸柔亮日光留白
        if (!isDomain) {
          const ng = ctx.createRadialGradient(18660, sy - 300, 30, 18660, sy - 300, 360);
          ng.addColorStop(0, 'rgba(250, 242, 206, 0.24)');
          ng.addColorStop(0.62, 'rgba(236, 228, 188, 0.10)');
          ng.addColorStop(1, 'rgba(236, 228, 188, 0)');
          ctx.fillStyle = ng;
          ctx.beginPath(); ctx.ellipse(18660, sy - 300, 360, 165, -0.06, 0, Math.PI * 2); ctx.fill();
        }

        // 2) Smooth-Min 连续 SDF 弯河与河心干沙洲（100% Render = Physics = Gate E3-d 同源！）
        const rwSp = !isDomain && spriteBank ? spriteBank.getSteppeReedBendWater?.() : null;
        if (rwSp && rwSp.canvas) {
          ctx.drawImage(rwSp.canvas, cx - rwSp.ax, sy - rwSp.ay, rwSp.w, rwSp.h);

          // 顺流飘移的 10 缕飞白水丝
          const rS = RAINFOREST_WATER_BY_ID.gr_reed_bend_river.samples;
          ctx.save();
          ctx.strokeStyle = 'rgba(242, 255, 250, 0.36)';
          ctx.lineCap = 'round';
          for (let w = 0; w < 10; w++) {
            const uHead = (time * (0.052 + (w % 3) * 0.012) + w / 10) % 0.90;
            const i0 = clamp(Math.floor(uHead * (rS.length - 6)), 1, rS.length - 7);
            const lane = (w % 2 === 0 ? -0.34 : 0.34);
            const env = Math.sin(clamp(uHead / 0.90, 0, 1) * Math.PI);
            ctx.globalAlpha = env * 0.44;
            ctx.lineWidth = w % 2 === 0 ? 1.45 : 1.05;
            ctx.beginPath();
            for (let k = 0; k < 5; k++) {
              const s = rS[i0 + k];
              const px = s.x + s.nx * s.hw * lane;
              const py = s.y + s.ny * s.hw * lane;
              if (k === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.stroke();
          }
          ctx.restore();

          // 5 尾草原游鱼
          for (let fi = 0; fi < reedBendFish.length; fi++) {
            const f = reedBendFish[fi];
            const fsy = f.y - f.jumpZ;
            const tailWag = Math.sin(time * (f.fleeTimer > 0 ? 15 : 6.5) + f.phase) * 0.34;
            ctx.save();
            ctx.translate(f.x, fsy);
            ctx.fillStyle = 'rgba(12, 38, 38, 0.24)';
            ctx.beginPath(); ctx.ellipse(2, 4 + f.jumpZ * 0.7, 9 * f.size, 3.6 * f.size, f.angle, 0, Math.PI * 2); ctx.fill();
            ctx.rotate(f.angle);
            ctx.scale(f.size, f.size);
            ctx.fillStyle = f.kind === 'koi' ? 'rgba(218, 98, 56, 0.84)' : 'rgba(54, 114, 102, 0.80)';
            ctx.beginPath();
            ctx.moveTo(9.5, 0); ctx.quadraticCurveTo(3, -3.8, -5.5, -1.2);
            ctx.lineTo(-10.5, -3.5 + tailWag * 5); ctx.lineTo(-8.2, 0); ctx.lineTo(-10.5, 3.5 + tailWag * 5);
            ctx.lineTo(-5.5, 1.2); ctx.quadraticCurveTo(3, 3.8, 9.5, 0); ctx.closePath(); ctx.fill();
            ctx.restore();
          }
        }

        // 3) 4 块天然青苔汀步石渡口（北段 2 石 + 南段 2 石，100% 读取 surfaceTruth.js！）
        for (const crId of ['gr_reed_stones_n', 'gr_reed_stones_s']) {
          const stCr = RAINFOREST_CROSSINGS.find((cr) => cr.id === crId);
          if (!stCr || !stCr.stones) continue;
          for (let si = 0; si < stCr.stones.length; si++) {
            const st = stCr.stones[si];
            const rot = st.rot || 0.1;
            const { rx, ry } = st;
            ctx.save();
            ctx.translate(st.x, st.y);
            ctx.rotate(rot);
            if (!isDomain) {
              ctx.strokeStyle = 'rgba(232, 254, 248, 0.36)';
              ctx.lineWidth = 1.05;
              ctx.beginPath(); ctx.ellipse(0, 2, rx + 5, ry + 3, 0, 0, Math.PI * 2); ctx.stroke();
              ctx.fillStyle = 'rgba(14, 38, 38, 0.36)';
              ctx.beginPath(); ctx.ellipse(2, 4, rx * 1.02, ry * 0.96, 0, 0, Math.PI * 2); ctx.fill();
            }
            if (!isDomain && paintWetStone(ctx, 0, 0, rx, ry, si % 2)) {
              ctx.restore();
              continue;
            }
            ctx.fillStyle = isDomain ? '#dad4c6' : (si % 2 === 0 ? '#8c8a74' : '#7f836f');
            ctx.beginPath();
            ctx.moveTo(-rx, 1.4); ctx.lineTo(-rx * 0.62, -ry * 0.86); ctx.lineTo(rx * 0.44, -ry * 0.96);
            ctx.lineTo(rx * 0.98, -ry * 0.12); ctx.lineTo(rx * 0.68, ry * 0.90); ctx.lineTo(-rx * 0.48, ry * 0.86);
            ctx.closePath();
            ctx.fill();
            if (!isDomain) {
              ctx.strokeStyle = 'rgba(32, 34, 26, 0.46)'; ctx.lineWidth = 0.95; ctx.stroke();
              ctx.fillStyle = 'rgba(222, 218, 192, 0.34)';
              ctx.beginPath(); ctx.ellipse(-rx * 0.16, -ry * 0.18, rx * 0.46, ry * 0.38, -0.1, 0, Math.PI * 2); ctx.fill();
            }
            ctx.restore();
          }
        }

        // 4) 2.5D 牧野旧木桩栈桥（96° 微斜跨窄泓：朝下水影 + 3 排入水粗木桩 + 10 块古旧厚木桥板 + 西侧背栏；东侧前栏在 collectDepthDrawables 独立 Y 排序！）
        const wbr = RAINFOREST_CROSSINGS.find((cr) => cr.id === 'gr_reed_wood_bridge');
        if (wbr) {
          const bx = wbr.cx;
          const by = wbr.cy;
          const hl = wbr.halfLen;
          const hw = wbr.halfW;
          const ux = Math.cos(wbr.angle);
          const uy = Math.sin(wbr.angle);
          // For angle = 96° (ux≈-0.10, uy≈+0.99), bridge runs N→S! Front side = +X (east) slightly down, back side = -X (west).
          let fx = -uy;
          let fy = ux;
          if (fx < 0) { fx = -fx; fy = -fy; }
          const pt = (t, s, lift = 0) => ({
            x: bx + ux * t + fx * s,
            y: by + uy * t + fy * s - lift,
          });
          const drawQuad = (p0, p1, p2, p3) => {
            ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.closePath();
          };

          // (i) 桥下朝右下方 (+X,+Y) 水面柔影
          if (!isDomain) {
            const s0 = pt(-hl + 6, -hw, -14);
            const s1 = pt( hl - 6, -hw, -14);
            const s2 = pt( hl - 6,  hw, -14);
            const s3 = pt(-hl + 6,  hw, -14);
            ctx.fillStyle = 'rgba(14, 34, 32, 0.32)';
            drawQuad({ x: s0.x + 12, y: s0.y + 4 }, { x: s1.x + 12, y: s1.y + 4 }, { x: s2.x + 12, y: s2.y + 4 }, { x: s3.x + 12, y: s3.y + 4 });
            ctx.fill();
          }

          // (ii) 垂直入水粗木桩 + 水面环漪
          for (const tp of [-46, 0, 46]) {
            for (const sideS of [-hw + 3, hw - 3]) {
              const top = pt(tp, sideS, -4);
              const bot = { x: top.x, y: top.y + 22 };
              if (!isDomain) {
                const rW = 11 + Math.sin(time * 1.8 + tp * 0.1) * 1.3;
                ctx.strokeStyle = 'rgba(232, 254, 248, 0.42)';
                ctx.lineWidth = 1.0;
                ctx.beginPath(); ctx.ellipse(bot.x, bot.y, rW, rW * 0.36, 0, 0, Math.PI * 2); ctx.stroke();
              }
              ctx.strokeStyle = isDomain ? '#1c1a18' : '#4a3622';
              ctx.lineWidth = 8.4;
              ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(bot.x, bot.y); ctx.stroke();
            }
          }

          // (iii) 10 块粗犷风化草原厚木桥板（错落暖褐木纹 + 麻绳绑扣！）
          for (let p = -4.5; p <= 4.5; p += 1.0) {
            const tc = p * 19.2;
            const halfP = 8.8;
            const a0 = pt(tc - halfP, -hw + 1, 0);
            const a1 = pt(tc + halfP, -hw + 1, 0);
            const a2 = pt(tc + halfP,  hw - 1, 0);
            const a3 = pt(tc - halfP,  hw - 1, 0);
            ctx.fillStyle = isDomain ? '#38342e' : (Math.floor(p + 5) % 2 === 0 ? '#927450' : '#826646');
            ctx.strokeStyle = 'rgba(32, 24, 16, 0.54)';
            ctx.lineWidth = 1.0;
            drawQuad(a0, a1, a2, a3);
            ctx.fill(); ctx.stroke();
          }

          // (iv) 两侧粗木立桩与拉紧粗麻绳护栏（桥面为南北向，两侧护栏在地面层绘制护桩主体！）
          const postTs = [-86, -43, 0, 43, 86];
          for (const sideS of [-hw + 2, hw - 2]) {
            const rA = pt(-hl + 6, sideS, 14);
            const rB = pt( hl - 6, sideS, 14);
            ctx.strokeStyle = isDomain ? '#24201c' : '#b2945e';
            ctx.lineWidth = 3.2;
            ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(rA.x, rA.y); ctx.lineTo(rB.x, rB.y); ctx.stroke();
            for (let pi = 0; pi < postTs.length; pi++) {
              const pBot = pt(postTs[pi], sideS, 0);
              const pTop = pt(postTs[pi], sideS, 20);
              ctx.strokeStyle = isDomain ? '#1c1a18' : '#4e3a24';
              ctx.lineWidth = 6.0;
              ctx.beginPath(); ctx.moveTo(pBot.x, pBot.y); ctx.lineTo(pTop.x, pTop.y); ctx.stroke();
              if (!isDomain) {
                ctx.fillStyle = '#c4a874';
                ctx.beginPath(); ctx.arc(pTop.x, pTop.y - 1, 3.0, 0, Math.PI * 2); ctx.fill();
              }
            }
          }
        }

        // 5) 涉水涟漪、斩水碧浪与干燥枯草捆顺西风铺开的狭长火道！
        if (!isDomain) {
          for (let i = 0; i < waterRipples.length; i++) {
            const rp = waterRipples[i];
            const u = 1 - rp.life / rp.maxLife;
            const r = rp.r0 + (rp.r1 - rp.r0) * u;
            ctx.strokeStyle = `rgba(${rp.color}, ${((1 - u) * 0.56).toFixed(3)})`;
            ctx.lineWidth = 1.3;
            ctx.beginPath(); ctx.ellipse(rp.x, rp.y, r, r * 0.42, 0, 0, Math.PI * 2); ctx.stroke();
          }
          for (let i = 0; i < waterSlashes.length; i++) {
            const ws = waterSlashes[i];
            const u = 1 - ws.life / ws.maxLife;
            const r = ws.r0 + (ws.r1 - ws.r0) * u;
            const a = (1 - u) * (ws.heavy ? 0.85 : 0.68);
            ctx.strokeStyle = `rgba(228, 255, 248, ${a.toFixed(3)})`;
            ctx.lineWidth = ws.heavy ? 5.2 * (1 - u * 0.45) : 3.4 * (1 - u * 0.45);
            ctx.lineCap = 'round';
            ctx.beginPath(); ctx.arc(ws.x, ws.y, r, ws.angle - 0.72, ws.angle + 0.72); ctx.stroke();
            ctx.strokeStyle = `rgba(54, 174, 166, ${(a * 0.52).toFixed(3)})`;
            ctx.lineWidth = ws.heavy ? 9.0 * (1 - u * 0.5) : 6.0 * (1 - u * 0.5);
            ctx.beginPath(); ctx.arc(ws.x, ws.y, r * 0.92, ws.angle - 0.62, ws.angle + 0.62); ctx.stroke();
          }
          for (let i = 0; i < windFireStrips.length; i++) {
            const fs = windFireStrips[i];
            const fade = clamp(fs.life / Math.min(2.0, fs.maxLife), 0, 1);
            const spread = clamp(1 - fs.life / fs.maxLife, 0.25, 1.0) * fs.len;
            const fg = ctx.createLinearGradient(fs.x, fs.y, fs.x + spread, fs.y);
            fg.addColorStop(0, `rgba(255, 224, 132, ${(0.62 * fade).toFixed(3)})`);
            fg.addColorStop(0.55, `rgba(236, 98, 32, ${(0.48 * fade).toFixed(3)})`);
            fg.addColorStop(1, 'rgba(182, 42, 16, 0)');
            ctx.fillStyle = fg;
            ctx.beginPath(); ctx.ellipse(fs.x + spread * 0.48, fs.y, spread * 0.55, 26, 0.04, 0, Math.PI * 2); ctx.fill();
          }
        }
        ctx.restore();
      }
    }

    // === C. 残旗古牧垒 (22200, 23900) 地面层：夯土院坪 + 东侧 ~33% 顺风留白日晕 + 枯草火道 & 断旗尘波！ ===
    {
      const cx = 22200, cy = 23900;
      const zBase = heightCache ? heightCache.sampleZ(cx, cy) : 0.06;
      const sy = cy - zBase * CLIFF_H;
      if (cx >= viewRect.x1 - 1350 && cx <= viewRect.x2 + 1350 && sy >= viewRect.y1 - 950 && sy <= viewRect.y2 + 950) {
        ctx.save();
        if (!isDomain) {
          // 牧垒中庭踩实黄土柔晕（零几何硬框！）
          const cg = ctx.createRadialGradient(22040, sy - 20, 32, 22040, sy - 20, 290);
          cg.addColorStop(0, 'rgba(180, 154, 108, 0.34)');
          cg.addColorStop(0.60, 'rgba(166, 146, 100, 0.14)');
          cg.addColorStop(1, 'rgba(166, 146, 100, 0)');
          ctx.fillStyle = cg;
          ctx.beginPath(); ctx.ellipse(22040, sy - 20, 290, 165, -0.10, 0, Math.PI * 2); ctx.fill();

          // 东侧 ~33% 顺风拉扯留白日光晕
          const eg = ctx.createRadialGradient(22720, sy + 20, 28, 22720, sy + 20, 340);
          eg.addColorStop(0, 'rgba(250, 240, 200, 0.24)');
          eg.addColorStop(0.62, 'rgba(236, 226, 184, 0.10)');
          eg.addColorStop(1, 'rgba(236, 226, 184, 0)');
          ctx.fillStyle = eg;
          ctx.beginPath(); ctx.ellipse(22720, sy + 20, 340, 185, 0.04, 0, Math.PI * 2); ctx.fill();

          // 顺西风火道与断旗砸地尘波
          for (let i = 0; i < windFireStrips.length; i++) {
            const fs = windFireStrips[i];
            if (fs.x < 21000) continue;
            const fade = clamp(fs.life / Math.min(2.0, fs.maxLife), 0, 1);
            const spread = clamp(1 - fs.life / fs.maxLife, 0.25, 1.0) * fs.len;
            const fg = ctx.createLinearGradient(fs.x, fs.y, fs.x + spread, fs.y);
            fg.addColorStop(0, `rgba(255, 224, 132, ${(0.64 * fade).toFixed(3)})`);
            fg.addColorStop(0.55, `rgba(236, 98, 32, ${(0.50 * fade).toFixed(3)})`);
            fg.addColorStop(1, 'rgba(182, 42, 16, 0)');
            ctx.fillStyle = fg;
            ctx.beginPath(); ctx.ellipse(fs.x + spread * 0.48, fs.y, spread * 0.55, 28, 0.04, 0, Math.PI * 2); ctx.fill();
          }
          for (let i = 0; i < bannerDropRings.length; i++) {
            const dr = bannerDropRings[i];
            const u = 1 - dr.life / dr.maxLife;
            const r = dr.r0 + (dr.r1 - dr.r0) * u;
            ctx.strokeStyle = `rgba(226, 198, 136, ${((1 - u) * 0.72).toFixed(3)})`;
            ctx.lineWidth = 3.6 * (1 - u * 0.5);
            ctx.beginPath(); ctx.ellipse(dr.x, dr.y, r, r * 0.46, 0, 0, Math.PI * 2); ctx.stroke();
          }
        }
        ctx.restore();
      }
    }

    // === D. 古牧巨石阵 (17800, 29200) 地面层：风蚀古石板祭坛 + 东侧 ~35% 游斗留白 + 枯草火道 & 断旗尘波！ ===
    {
      const cx = 17800, cy = 29200;
      const zBase = heightCache ? heightCache.sampleZ(cx, cy) : 0.06;
      const sy = cy - zBase * CLIFF_H;
      if (cx >= viewRect.x1 - 1350 && cx <= viewRect.x2 + 1350 && sy >= viewRect.y1 - 950 && sy <= viewRect.y2 + 950) {
        ctx.save();
        if (!isDomain) {
          const ag = ctx.createRadialGradient(cx, sy, 36, cx, sy, 330);
          ag.addColorStop(0, 'rgba(176, 152, 108, 0.36)');
          ag.addColorStop(0.58, 'rgba(164, 146, 102, 0.16)');
          ag.addColorStop(1, 'rgba(164, 146, 102, 0)');
          ctx.fillStyle = ag;
          ctx.beginPath(); ctx.ellipse(cx, sy, 330, 195, -0.07, 0, Math.PI * 2); ctx.fill();

          const eg = ctx.createRadialGradient(18360, sy + 20, 28, 18360, sy + 20, 340);
          eg.addColorStop(0, 'rgba(250, 242, 204, 0.24)');
          eg.addColorStop(0.62, 'rgba(236, 226, 186, 0.10)');
          eg.addColorStop(1, 'rgba(236, 226, 186, 0)');
          ctx.fillStyle = eg;
          ctx.beginPath(); ctx.ellipse(18360, sy + 20, 340, 190, 0.04, 0, Math.PI * 2); ctx.fill();
        }
        const slabs = [
          [-56, -24, 72, 34, -0.18], [32, -16, 78, 32, 0.12],
          [-16,  28, 84, 36, -0.06], [-92, 16, 58, 26, 0.22], [74, 24, 62, 28, -0.14],
        ];
        for (let i = 0; i < slabs.length; i++) {
          const [ox, oy, sw, sh, rot] = slabs[i];
          ctx.save();
          ctx.translate(cx + ox, sy + oy);
          ctx.rotate(rot);
          ctx.fillStyle = isDomain ? 'rgba(34, 32, 28, 0.44)' : (i % 2 === 0 ? 'rgba(156, 146, 118, 0.56)' : 'rgba(144, 134, 108, 0.52)');
          ctx.strokeStyle = 'rgba(42, 36, 26, 0.40)';
          ctx.lineWidth = 1.05;
          ctx.beginPath(); ctx.roundRect(-sw * 0.5, -sh * 0.5, sw, sh, 4); ctx.fill(); ctx.stroke();
          ctx.restore();
        }
        if (!isDomain) {
          for (let i = 0; i < windFireStrips.length; i++) {
            const fs = windFireStrips[i];
            if (fs.y < 28400) continue;
            const fade = clamp(fs.life / Math.min(2.0, fs.maxLife), 0, 1);
            const spread = clamp(1 - fs.life / fs.maxLife, 0.25, 1.0) * fs.len;
            const fg = ctx.createLinearGradient(fs.x, fs.y, fs.x + spread, fs.y);
            fg.addColorStop(0, `rgba(255, 224, 132, ${(0.64 * fade).toFixed(3)})`);
            fg.addColorStop(0.55, `rgba(236, 98, 32, ${(0.50 * fade).toFixed(3)})`);
            fg.addColorStop(1, 'rgba(182, 42, 16, 0)');
            ctx.fillStyle = fg;
            ctx.beginPath(); ctx.ellipse(fs.x + spread * 0.48, fs.y, spread * 0.55, 28, 0.04, 0, Math.PI * 2); ctx.fill();
          }
          for (let i = 0; i < bannerDropRings.length; i++) {
            const dr = bannerDropRings[i];
            if (dr.y < 28400) continue;
            const u = 1 - dr.life / dr.maxLife;
            const r = dr.r0 + (dr.r1 - dr.r0) * u;
            ctx.strokeStyle = `rgba(226, 198, 136, ${((1 - u) * 0.72).toFixed(3)})`;
            ctx.lineWidth = 3.6 * (1 - u * 0.5);
            ctx.beginPath(); ctx.ellipse(dr.x, dr.y, r, r * 0.46, 0, 0, Math.PI * 2); ctx.stroke();
          }
        }
        ctx.restore();
      }
    }
  }

  /** 主角在弯河浅滩涉水时叠加漫过靴踝的半透清碧水幕与足边微涟漪 */
  function drawHeroWaterSubmersion(ctx, hero, time = 0, renderMode = 'normal') {
    if (!hero || !hero.inWater || hero.onBridge || renderMode === 'ink_domain') return;
    if (!isInReedBendWater(hero.x, hero.y)) return;
    const hSy = hero.y - (hero.elevVisual || 0);
    const wd = clamp(hero.waterDepth01 || 0.35, 0.15, 0.95);
    ctx.save();
    const wg = ctx.createLinearGradient(hero.x, hSy - 16 * wd, hero.x, hSy + 10);
    wg.addColorStop(0, `rgba(62, 160, 152, ${(0.28 + wd * 0.24).toFixed(3)})`);
    wg.addColorStop(0.65, `rgba(34, 122, 122, ${(0.58 + wd * 0.26).toFixed(3)})`);
    wg.addColorStop(1, 'rgba(34, 122, 122, 0)');
    ctx.fillStyle = wg;
    ctx.beginPath(); ctx.ellipse(hero.x, hSy - 2, 26, 11, 0, 0, Math.PI * 2); ctx.fill();
    const ph = (time * 1.45) % 1;
    ctx.strokeStyle = `rgba(236, 255, 248, ${((1 - ph) * 0.60).toFixed(3)})`;
    ctx.lineWidth = 1.25;
    ctx.beginPath(); ctx.ellipse(hero.x, hSy + 1, 14 + ph * 16, 5 + ph * 6, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  function collectDepthDrawables(drawQueue, {
    hero = null,
    viewRect,
    time = 0,
    windGust = 1.0,
    silhouetteOnly = false,
    renderMode = 'normal',
  }) {
    if (!viewRect) return;
    const isInkDomain = renderMode === 'ink_domain';
    const propSil = silhouetteOnly || isInkDomain;

    // 1) 东北开阔草甸 4 只草原黄羊（Y 排序入队，惊动时奔跃！）
    for (let i = 0; i < antelopeHerd.length; i++) {
      const a = antelopeHerd[i];
      if (a.x < viewRect.x1 - 120 || a.x > viewRect.x2 + 120 || a.y < viewRect.y1 - 120 || a.y > viewRect.y2 + 120) continue;
      drawQueue.push({
        y: a.y,
        draw: (ctx) => {
          const hop = a.state === 'flee' ? Math.abs(Math.sin(time * 12 + a.phase)) * 12 : 0;
          const nod = a.state === 'graze' ? Math.sin(time * 1.6 + a.phase) * 3.5 : 0;
          ctx.save();
          ctx.translate(a.x, a.y);
          if (!silhouetteOnly) {
            ctx.fillStyle = 'rgba(26, 28, 16, 0.28)';
            ctx.beginPath(); ctx.ellipse(0, 3, 18, 6, 0, 0, Math.PI * 2); ctx.fill();
          }
          ctx.translate(0, -hop);
          ctx.scale(a.face, 1);
          const bodyCol = propSil ? '#110f0d' : '#c69a5c';
          const legCol  = propSil ? '#110f0d' : '#6e502c';
          // 四条细长羚腿
          const st = a.state === 'flee' ? Math.sin(time * 12 + a.phase) * 8 : 0;
          ctx.strokeStyle = legCol;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(-10, -10); ctx.lineTo(-12 - st, 2);
          ctx.moveTo( -7, -10); ctx.lineTo( -6 + st, 2);
          ctx.moveTo(  8, -10); ctx.lineTo( 10 + st, 2);
          ctx.moveTo( 11, -10); ctx.lineTo( 13 - st, 2);
          ctx.stroke();
          // 轻盈修长身躯 + 白臀斑 + 昂首双弯角
          ctx.fillStyle = bodyCol;
          ctx.beginPath(); ctx.ellipse(0, -14, 14, 6.5, 0, 0, Math.PI * 2); ctx.fill();
          if (!propSil) {
            ctx.fillStyle = '#f2e8cc';
            ctx.beginPath(); ctx.ellipse(-12, -13, 3.6, 4.2, 0, 0, Math.PI * 2); ctx.fill();
          }
          ctx.strokeStyle = bodyCol;
          ctx.lineWidth = 4.2;
          ctx.beginPath(); ctx.moveTo(10, -16); ctx.lineTo(17, -24 + nod); ctx.stroke();
          ctx.fillStyle = bodyCol;
          ctx.beginPath(); ctx.ellipse(19, -24 + nod, 5.2, 3.2, 0.2, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = propSil ? '#110f0d' : '#3e2d1a';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(17, -26 + nod); ctx.quadraticCurveTo(14, -34 + nod, 10, -35 + nod);
          ctx.moveTo(19, -26 + nod); ctx.quadraticCurveTo(17, -34 + nod, 13, -35 + nod);
          ctx.stroke();
          ctx.restore();
        },
      });
    }

    // 2) 引擎级自然静态造景
    for (let i = 0; i < scenicFlora.length; i++) {
      const p = scenicFlora[i];
      const sy = p.y - p.terrainZ * CLIFF_H;
      const pad = 320;
      if (p.x < viewRect.x1 - pad || p.x > viewRect.x2 + pad || sy < viewRect.y1 - pad || sy > viewRect.y2 + pad) continue;
      drawQueue.push({
        y: p.y,
        draw: (ctx) => {
          ctx.save();
          ctx.translate(p.x, sy);
          drawContinentPropInk(ctx, p, {
            time,
            windGust,
            heroX: hero ? hero.x : null,
            heroY: hero ? hero.y : null,
            propSil,
            silhouetteOnly,
            isInkDomain,
            sprites: spriteBank,
          });
          ctx.restore();
        },
      });
    }
  }

  function renderForeground(ctx, { camX, camY, viewRect, time = 0, renderMode = 'normal' }) {
    if (renderMode === 'ink_domain' || !viewRect) return;
    const b = resolveBasinAtPoint(camX, camY);
    if (b.id !== 'grassland' && b.id !== 'marsh_pass') return;

    const vw = viewRect.x2 - viewRect.x1;
    const vh = viewRect.y2 - viewRect.y1;
    const inWindBelt = (camX >= 15850 && camX <= 17550 && camY >= 24200 && camY <= 25300)
      || (camX >= 17400 && camX <= 19050 && camY >= 26100 && camY <= 27050)
      || (camX >= 21380 && camX <= 23100 && camY >= 23400 && camY <= 24400)
      || (camX >= 16900 && camX <= 18750 && camY >= 28650 && camY <= 29750);
    const ribCount = inWindBelt ? 8 : 5;

    ctx.save();
    ctx.lineCap = 'round';
    for (let r = 0; r < ribCount; r++) {
      const ph = (time * (inWindBelt ? 0.42 : 0.28) + r * (1 / ribCount)) % 1;
      const env = Math.sin(ph * Math.PI);
      const sx = viewRect.x1 - 120 + ph * (vw + 240);
      const sy = viewRect.y1 + ((r * 0.23 + 0.11) % 0.82) * vh + Math.sin(time * 1.4 + r) * 16;
      const len = inWindBelt ? 155 : 108;
      ctx.strokeStyle = `rgba(246, 238, 206, ${(env * (inWindBelt ? 0.34 : 0.20)).toFixed(3)})`;
      ctx.lineWidth = r % 2 === 0 ? 1.8 : 1.15;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.bezierCurveTo(sx + len * 0.35, sy - 10, sx + len * 0.70, sy + 9, sx + len, sy + 6);
      ctx.stroke();
    }

    for (let i = 0; i < windMotes.length; i++) {
      const m = windMotes[i];
      const mx = viewRect.x1 + m.u * vw;
      const my = viewRect.y1 + m.v * vh;
      const a = 0.28 + 0.34 * Math.sin(time * 2.2 + m.phase);
      if (m.kind === 'seed') {
        ctx.fillStyle = `rgba(252, 246, 222, ${(a * 0.85).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(mx, my, m.size * 0.65, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = `rgba(148, 158, 76, ${(a * 0.72).toFixed(3)})`;
        ctx.beginPath(); ctx.ellipse(mx, my, m.size * 1.8, m.size * 0.55, 0.22, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  return {
    scenicFlora,
    antelopeHerd,
    update,
    drawGroundLayer,
    drawHeroWaterSubmersion,
    collectDepthDrawables,
    renderForeground,
    triggerWaterSlash,
    triggerPebbleWaterSplash,
    igniteHayBaleNear,
    chopBannerPoleNear,
    resolveSubRegion: resolveGrasslandSubRegion,
  };
}
