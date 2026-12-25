// 第一步 · 荒野中景水墨地标群 (25 处) + 「引路清风」无地图探索引导系统
// 1) 在古河床、西风沙口、东关古道与北荒过渡带置入 25 处零碰撞干扰的手绘水墨中景地标（半埋古渡断船、枯胡杨林、风蚀石马经幢、断檐茶亭、积雪玛尼堆），
//    彻底消除跑图时满屏空旷的荒漠单调感；
// 2) 「引路清风」：按 N 键随时唤起（或在空旷荒野游历满 16 秒后自动轻拂），数缕水墨青金清风环绕侠客飘向最近未探绝景/奇观/未亮营火/据点，
//    并伴随极简淡墨屏缘方位标与步距提示，无需频繁按 Tab 翻地图！

import { clamp } from '../core/math.js';
import { CLIFF_H } from '../terrain/continentSpec.js';

const INK_LINE = '#1b140f';
const DOMAIN_INK = '#110f0d';

/** 63 处经全图高度场复核的空旷走廊中景水墨地标（全 16 流域覆盖，坡度 <= 0.005、零同步构片） */
const WILDERNESS_LANDMARK_SPECS = Object.freeze([
  // 南河谷 / 干涸古河床（重点填补空旷感！）
  { id: 'wl_sr_boat_1',    kind: 'sunken_boat',     x: 8650,  y: 14350, dir: 1 },
  { id: 'wl_sr_grove_1',   kind: 'huyang_grove',    x: 9150,  y: 15250, dir: -1 },
  { id: 'wl_sr_boat_2',    kind: 'sunken_boat',     x: 11100, y: 15450, dir: -1 },
  { id: 'wl_sr_cairn_1',   kind: 'steppe_cairn',    x: 12400, y: 16400, dir: 1 },
  { id: 'wl_sr_guard_1',   kind: 'stone_guardian',  x: 13650, y: 14850, dir: 1 },
  { id: 'wl_sr_boat_3',    kind: 'sunken_boat',     x: 14550, y: 16050, dir: 1 },
  { id: 'wl_sr_pav_1',     kind: 'way_pavilion',    x: 16900, y: 13850, dir: 1 },
  { id: 'wl_sr_pav_3',     kind: 'way_pavilion',    x: 17400, y: 15800, dir: -1 },
  { id: 'wl_sr_boat_4',    kind: 'sunken_boat',     x: 19950, y: 14650, dir: -1 },
  { id: 'wl_sr_guard_2',   kind: 'stone_guardian',  x: 21400, y: 16440, dir: 1 },
  { id: 'wl_sr_grove_2',   kind: 'huyang_grove',    x: 22350, y: 14950, dir: 1 },
  { id: 'wl_sr_boat_5',    kind: 'sunken_boat',     x: 23950, y: 15450, dir: 1 },
  { id: 'wl_sr_pav_2',     kind: 'way_pavilion',    x: 8650,  y: 13250, dir: -1 },
  // 西风沙口 & 西南河滩 & 西北/东南过渡带
  { id: 'wl_wp_grove_1',   kind: 'huyang_grove',    x: 3850,  y: 9850,  dir: 1 },
  { id: 'wl_wp_guard_1',   kind: 'stone_guardian',  x: 4850,  y: 10450, dir: -1 },
  { id: 'wl_wp_cairn_1',   kind: 'steppe_cairn',    x: 5400,  y: 8800,  dir: 1 },
  { id: 'wl_wp_pav_1',     kind: 'way_pavilion',    x: 6450,  y: 10550, dir: 1 },
  { id: 'wl_sw_grove_1',   kind: 'huyang_grove',    x: 3850,  y: 11850, dir: -1 },
  { id: 'wl_sw_boat_1',    kind: 'sunken_boat',     x: 6050,  y: 13650, dir: 1 },
  { id: 'wl_nw_pav_1',     kind: 'way_pavilion',    x: 3200,  y: 5200,  dir: 1 },
  { id: 'wl_se_guard_1',   kind: 'stone_guardian',  x: 26800, y: 14400, dir: -1 },
  // 丹霞孤台开阔段
  { id: 'wl_pl_grove_1',   kind: 'huyang_grove',    x: 10650, y: 8850,  dir: 1 },
  { id: 'wl_pl_guard_1',   kind: 'stone_guardian',  x: 12450, y: 9950,  dir: -1 },
  // 东关古道开阔段
  { id: 'wl_er_guard_1',   kind: 'stone_guardian',  x: 15850, y: 9350,  dir: 1 },
  { id: 'wl_er_grove_1',   kind: 'huyang_grove',    x: 17150, y: 10250, dir: -1 },
  { id: 'wl_er_pav_1',     kind: 'way_pavilion',    x: 18800, y: 8800,  dir: 1 },
  { id: 'wl_er_grove_2',   kind: 'huyang_grove',    x: 20450, y: 10950, dir: 1 },
  // 北域雪岭 & 过渡带
  { id: 'wl_ns_cairn_1',   kind: 'snow_cairn',      x: 7950,  y: 5450,  dir: 1 },
  { id: 'wl_ns_cairn_2',   kind: 'snow_cairn',      x: 11050, y: 4850,  dir: -1 },
  { id: 'wl_ns_pav_1',     kind: 'way_pavilion',    x: 13250, y: 5650,  dir: 1 },
  { id: 'wl_ns_cairn_4',   kind: 'snow_cairn',      x: 16400, y: 4800,  dir: -1 },
  { id: 'wl_ns_cairn_3',   kind: 'snow_cairn',      x: 20950, y: 3950,  dir: 1 },
  { id: 'wl_ne_cairn_1',   kind: 'snow_cairn',      x: 24250, y: 6850,  dir: -1 },
  // 苍茫大草原（补齐 13 处荒原敖包/老榆/驿亭/古牧石人）
  { id: 'wl_gr_cairn_1',   kind: 'steppe_cairn',    x: 6400,  y: 20800, dir: 1 },
  { id: 'wl_gr_pav_1',     kind: 'way_pavilion',    x: 9200,  y: 22400, dir: -1 },
  { id: 'wl_gr_grove_1',   kind: 'huyang_grove',    x: 12200, y: 21400, dir: 1 },
  { id: 'wl_gr_guard_1',   kind: 'stone_guardian',  x: 14200, y: 23600, dir: -1 },
  { id: 'wl_gr_cairn_2',   kind: 'steppe_cairn',    x: 17600, y: 23200, dir: 1 },
  { id: 'wl_gr_grove_2',   kind: 'huyang_grove',    x: 20800, y: 24800, dir: -1 },
  { id: 'wl_gr_pav_2',     kind: 'way_pavilion',    x: 23600, y: 25840, dir: 1 },
  { id: 'wl_gr_cairn_3',   kind: 'steppe_cairn',    x: 10800, y: 26400, dir: -1 },
  { id: 'wl_gr_guard_2',   kind: 'stone_guardian',  x: 16800, y: 27800, dir: 1 },
  { id: 'wl_gr_grove_3',   kind: 'huyang_grove',    x: 19800, y: 27600, dir: -1 },
  { id: 'wl_gr_cairn_4',   kind: 'steppe_cairn',    x: 7800,  y: 24600, dir: 1 },
  { id: 'wl_gr_pav_3',     kind: 'way_pavilion',    x: 24800, y: 22800, dir: -1 },
  { id: 'wl_mp_boat_1',    kind: 'sunken_boat',     x: 27600, y: 23600, dir: 1 },
  // 南荒泽林古道 & 苍翠雨林（补齐 10 处古藤石龛/沼泽断舟/雨亭）
  { id: 'wl_mp_totem_1',   kind: 'jungle_totem',    x: 29600, y: 24800, dir: 1 },
  { id: 'wl_mp_pav_1',     kind: 'way_pavilion',    x: 31200, y: 25600, dir: -1 },
  { id: 'wl_rf_totem_1',   kind: 'jungle_totem',    x: 35200, y: 22200, dir: 1 },
  { id: 'wl_rf_pav_1',     kind: 'way_pavilion',    x: 37600, y: 23800, dir: -1 },
  { id: 'wl_rf_totem_2',   kind: 'jungle_totem',    x: 40200, y: 25200, dir: 1 },
  { id: 'wl_rf_boat_1',    kind: 'sunken_boat',     x: 43200, y: 24400, dir: -1 },
  { id: 'wl_rf_totem_3',   kind: 'jungle_totem',    x: 46400, y: 25400, dir: 1 },
  { id: 'wl_rf_guard_1',   kind: 'stone_guardian',  x: 36600, y: 27200, dir: -1 },
  { id: 'wl_rf_totem_4',   kind: 'jungle_totem',    x: 48800, y: 22600, dir: 1 },
  { id: 'wl_rf_pav_2',     kind: 'way_pavilion',    x: 45040, y: 27800, dir: -1 },
  // 极东断雷峡谷 & 紫电雷台（补齐 7 处玄黑引雷碑柱/风幡石堆）
  { id: 'wl_tg_obelisk_1', kind: 'thunder_obelisk', x: 32800, y: 6600,  dir: 1 },
  { id: 'wl_tg_cairn_1',   kind: 'snow_cairn',      x: 34200, y: 9800,  dir: -1 },
  { id: 'wl_tg_obelisk_2', kind: 'thunder_obelisk', x: 35200, y: 13200, dir: 1 },
  { id: 'wl_th_obelisk_1', kind: 'thunder_obelisk', x: 38600, y: 7600,  dir: -1 },
  { id: 'wl_th_guard_1',   kind: 'stone_guardian',  x: 42600, y: 8200,  dir: 1 },
  { id: 'wl_th_obelisk_2', kind: 'thunder_obelisk', x: 45400, y: 10400, dir: -1 },
  { id: 'wl_th_cairn_1',   kind: 'snow_cairn',      x: 41800, y: 11800, dir: 1 },
]);

function compassDirLabel(dx, dy) {
  const ang = Math.atan2(dy, dx);
  const dirs = ['正东', '东南', '正南', '西南', '正西', '西北', '正北', '东北'];
  const idx = Math.round(((ang + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8;
  return dirs[idx];
}

export function createWayfinderAndLandmarks({ heightCache, macroLut = null, spriteBank = null }) {
  // 严格零冷启动同步构片：初始用 macroLut 极速近似海拔，可见时非阻塞精修 Layer 1 高度！
  const landmarks = WILDERNESS_LANDMARK_SPECS.map((sp, i) => ({
    ...sp,
    terrainZ: macroLut && typeof macroLut.sampleMacroZ === 'function'
      ? macroLut.sampleMacroZ(sp.x, sp.y)
      : (heightCache && typeof heightCache.sampleZNonBlocking === 'function'
        ? (heightCache.sampleZNonBlocking(sp.x, sp.y, { queueBuild: false }) ?? 0)
        : 0),
    _refinedZ: false,
    seed: i * 19.3 + 5,
  }));

  // 「引路清风」运行时状态（固定 8 缕风丝对象池，零 GC；空旷跑图 ~6 秒自动轻拂引导！）
  const guideWind = {
    active: false,
    timer: 0,
    duration: 4.6,
    autoCooldown: 6.0,
    target: null,
    dirX: 1,
    dirY: 0,
    dist: 0,
    strands: [],
  };
  for (let i = 0; i < 8; i++) {
    guideWind.strands.push({
      ox: (i - 3.5) * 26,
      oy: ((i % 3) - 1) * 22,
      phase: i * 0.14,
      speed: 0.78 + (i % 4) * 0.12,
      len: 76 + (i % 3) * 28,
      gold: i % 3 === 0,
    });
  }


  function findBestGuideTarget(hero, {
    campfires = [],
    litCampfires = null,
    strongholds = [],
    vistas = [],
    wonders = [],
    sanctuaries = [],
    worldFacts = null,
  }) {
    let best = null;
    let bestScore = 1e9;
    const consider = (x, y, label, kind, priorityWeight) => {
      const d = Math.hypot(x - hero.x, y - hero.y);
      if (d < 260) return;
      const score = d * priorityWeight;
      if (score < bestScore) {
        bestScore = score;
        best = { x, y, label, kind, dist: d };
      }
    };

    for (let i = 0; i < sanctuaries.length; i++) {
      const s = sanctuaries[i];
      const seen = Boolean(s.discovered || (worldFacts && worldFacts.has(s.factKey)));
      if (!seen) consider(s.x, s.y, s.shortName || s.name, 'sanctuary', 0.70);
    }
    for (let i = 0; i < wonders.length; i++) {
      const w = wonders[i];
      const seen = Boolean(w.discovered || (worldFacts && worldFacts.has(w.factKey)));
      if (!seen) consider(w.x, w.y, w.name.split('·')[0].trim(), 'wonder', 0.76);
    }
    for (let i = 0; i < vistas.length; i++) {
      const v = vistas[i];
      const seen = Boolean(v.discovered || (worldFacts && worldFacts.has(v.factKey)));
      if (!seen) consider(v.x, v.y, v.name, 'vista', 0.82);
    }
    for (let i = 0; i < campfires.length; i++) {
      const c = campfires[i];
      if (litCampfires && litCampfires.has(c.id)) continue;
      consider(c.x, c.y, c.label, 'campfire', 0.88);
    }
    for (let i = 0; i < strongholds.length; i++) {
      const sh = strongholds[i];
      const clr = Boolean(sh.cleared || (worldFacts && sh.aftermath?.clearFact && worldFacts.has(sh.aftermath.clearFact)));
      if (!clr) consider(sh.anchor.x, sh.anchor.y, sh.name, 'stronghold', 1.05);
    }
    if (!best && campfires.length) {
      for (let i = 0; i < campfires.length; i++) {
        consider(campfires[i].x, campfires[i].y, campfires[i].label, 'campfire', 1.0);
      }
    }
    return best;
  }

  function triggerGuideWind(hero, worldRefs, { manual = true } = {}) {
    if (!hero) return null;
    const tgt = findBestGuideTarget(hero, worldRefs || {});
    if (!tgt) return null;
    const dx = tgt.x - hero.x;
    const dy = tgt.y - hero.y;
    const d = Math.hypot(dx, dy) || 1;
    guideWind.active = true;
    guideWind.duration = manual ? 4.8 : 3.8;
    guideWind.timer = guideWind.duration;
    guideWind.autoCooldown = manual ? 16.0 : 11.0;
    guideWind.target = tgt;
    guideWind.dirX = dx / d;
    guideWind.dirY = dy / d;
    guideWind.dist = d;
    return {
      ...tgt,
      dirLabel: compassDirLabel(dx, dy),
      steps: Math.max(10, Math.round(d / 32)),
    };
  }

  function update(dt, { hero, inCombat = false, worldRefs = null, onAutoBreeze = null } = {}) {
    if (!hero || !Number.isFinite(dt) || dt <= 0) return;

    if (guideWind.active) {
      guideWind.timer -= dt;
      if (guideWind.target) {
        const dx = guideWind.target.x - hero.x;
        const dy = guideWind.target.y - hero.y;
        const d = Math.hypot(dx, dy) || 1;
        guideWind.dirX = dx / d;
        guideWind.dirY = dy / d;
        guideWind.dist = d;
        if (d < 220) guideWind.timer = Math.min(guideWind.timer, 0.35);
      }
      if (guideWind.timer <= 0) {
        guideWind.active = false;
      }
    } else if (!inCombat && !hero.scenicResting) {
      const moving = Math.hypot(hero.vx || 0, hero.vy || 0) > 85;
      if (moving) {
        guideWind.autoCooldown -= dt;
        if (guideWind.autoCooldown <= 0 && worldRefs) {
          const nearAny = (worldRefs.strongholds || []).some((s) => Math.hypot(s.anchor.x - hero.x, s.anchor.y - hero.y) < 500)
            || (worldRefs.campfires || []).some((c) => Math.hypot(c.x - hero.x, c.y - hero.y) < 420)
            || (worldRefs.vistas || []).some((v) => Math.hypot(v.x - hero.x, v.y - hero.y) < 340);
          if (!nearAny) {
            const info = triggerGuideWind(hero, worldRefs, { manual: false });
            if (info) onAutoBreeze?.(info);
          } else {
            guideWind.autoCooldown = 5.5;
          }
        }
      }
    }
  }

  function collectLandmarkDrawables(drawQueue, { viewRect, time = 0, silhouetteOnly = false, renderMode = 'normal' }) {
    const isDomain = renderMode === 'ink_domain';
    const sil = silhouetteOnly || isDomain;
    if (!viewRect) return;

    for (let i = 0; i < landmarks.length; i++) {
      const lm = landmarks[i];
      if (!lm._refinedZ && heightCache && typeof heightCache.sampleZIfReady === 'function') {
        const zR = heightCache.sampleZIfReady(lm.x, lm.y);
        if (zR !== null) {
          lm.terrainZ = zR;
          lm._refinedZ = true;
        }
      }
      const sy = lm.y - lm.terrainZ * CLIFF_H;
      if (lm.x < viewRect.x1 - 220 || lm.x > viewRect.x2 + 220 || sy < viewRect.y1 - 220 || sy > viewRect.y2 + 220) continue;

      drawQueue.push({
        y: lm.y,
        draw: (ctx) => {
          const d = lm.dir || 1;
          const sway = Math.sin(time * 2.2 + lm.seed) * 4.5;
          ctx.save();
          if (isDomain) { ctx.shadowColor = '#f5f1e6'; ctx.shadowBlur = 3.5; }
          ctx.translate(lm.x, sy);
          ctx.scale(d, 1);

          if (lm.kind === 'sunken_boat') {
            ctx.fillStyle = 'rgba(24, 17, 12, 0.25)';
            ctx.beginPath(); ctx.ellipse(4, 5, 64, 15, -0.06, 0, Math.PI * 2); ctx.fill();

            ctx.fillStyle = sil ? DOMAIN_INK : '#634c38';
            ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(-58, -14);
            ctx.quadraticCurveTo(-24, -4, 48, -8);
            ctx.lineTo(58, -22);
            ctx.quadraticCurveTo(22, 10, -48, 8);
            ctx.closePath();
            ctx.fill(); ctx.stroke();
            if (!sil) {
              ctx.strokeStyle = '#3c2b1e'; ctx.lineWidth = 2.0;
              for (let r = -32; r <= 28; r += 15) {
                ctx.beginPath(); ctx.moveTo(r, -6); ctx.lineTo(r + 3, 6); ctx.stroke();
              }
              ctx.strokeStyle = INK_LINE; ctx.lineWidth = 2.8;
              ctx.beginPath(); ctx.moveTo(-10, -6); ctx.lineTo(-18, -64); ctx.stroke();
              ctx.fillStyle = 'rgba(222, 206, 174, 0.72)'; ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.0;
              ctx.beginPath();
              ctx.moveTo(-17, -60);
              ctx.quadraticCurveTo(-2 + sway * 0.7, -50, 8 + sway * 1.1, -36);
              ctx.lineTo(-14, -40);
              ctx.closePath(); ctx.fill(); ctx.stroke();
            }
          } else if (lm.kind === 'huyang_grove') {
            const sp = spriteBank ? spriteBank.getHuyang(i) : null;
            if (!sil && sp && sp.canvas) {
              ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
            } else {
              ctx.strokeStyle = DOMAIN_INK; ctx.lineWidth = 5; ctx.lineCap = 'round';
              ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-12, -45, 8, -92); ctx.stroke();
            }
          } else if (lm.kind === 'stone_guardian') {
            ctx.fillStyle = 'rgba(22, 16, 12, 0.26)';
            ctx.beginPath(); ctx.ellipse(6, 4, 34, 11, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = sil ? DOMAIN_INK : '#8c7b68';
            ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.5;
            ctx.fillRect(-20, -8, 40, 10); ctx.strokeRect(-20, -8, 40, 10);
            ctx.fillStyle = sil ? DOMAIN_INK : '#7a6c5d';
            ctx.beginPath();
            ctx.moveTo(-11, -8); ctx.lineTo(-9, -62); ctx.lineTo(9, -62); ctx.lineTo(11, -8);
            ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.fillStyle = sil ? DOMAIN_INK : '#948470';
            ctx.beginPath();
            ctx.moveTo(-22, -60); ctx.lineTo(0, -76); ctx.lineTo(22, -60); ctx.closePath();
            ctx.fill(); ctx.stroke();
            if (!sil) {
              ctx.strokeStyle = 'rgba(34, 24, 16, 0.48)'; ctx.lineWidth = 1.0;
              ctx.beginPath();
              ctx.moveTo(-3, -52); ctx.lineTo(-3, -20);
              ctx.moveTo(3, -50); ctx.lineTo(3, -24);
              ctx.stroke();
            }
          } else if (lm.kind === 'way_pavilion') {
            ctx.fillStyle = 'rgba(20, 14, 10, 0.28)';
            ctx.beginPath(); ctx.ellipse(8, 5, 58, 17, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = sil ? DOMAIN_INK : '#746452';
            ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.5;
            ctx.fillRect(-44, -4, 88, 9); ctx.strokeRect(-44, -4, 88, 9);
            ctx.fillStyle = sil ? DOMAIN_INK : '#4c3a2b';
            ctx.fillRect(-34, -70, 7, 66); ctx.strokeRect(-34, -70, 7, 66);
            ctx.fillRect(27, -70, 7, 66); ctx.strokeRect(27, -70, 7, 66);
            ctx.fillStyle = sil ? DOMAIN_INK : '#2b2420';
            ctx.beginPath();
            ctx.moveTo(-58, -66);
            ctx.quadraticCurveTo(0, -104, 58, -66);
            ctx.lineTo(42, -60);
            ctx.lineTo(-42, -60);
            ctx.closePath();
            ctx.fill(); ctx.stroke();
            if (!sil) {
              ctx.strokeStyle = '#9c3626'; ctx.lineWidth = 1.8;
              ctx.beginPath();
              ctx.moveTo(42, -60);
              ctx.quadraticCurveTo(44 + sway * 0.6, -44, 42 + sway * 1.1, -30);
              ctx.stroke();
            }
          } else if (lm.kind === 'steppe_cairn') {
            // 苍茫草原风蚀敖包 + 拴马桩 + 迎风青朱经幡
            ctx.fillStyle = 'rgba(22, 18, 12, 0.24)';
            ctx.beginPath(); ctx.ellipse(5, 4, 38, 12, 0, 0, Math.PI * 2); ctx.fill();
            const stones = [[-15, -3, 15, 7], [11, -3, 14, 7], [0, -13, 16, 8], [-3, -24, 11, 6], [1, -33, 7, 4.5]];
            for (const [sx2, sy2, rx, ry] of stones) {
              ctx.fillStyle = sil ? DOMAIN_INK : '#8c8470';
              ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.3;
              ctx.beginPath(); ctx.ellipse(sx2, sy2, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            }
            ctx.strokeStyle = INK_LINE; ctx.lineWidth = 2.4;
            ctx.beginPath(); ctx.moveTo(-1, -34); ctx.lineTo(2, -88); ctx.stroke();
            if (!sil) {
              ctx.fillStyle = '#3b6c88'; ctx.strokeStyle = INK_LINE; ctx.lineWidth = 0.9;
              ctx.beginPath();
              ctx.moveTo(2, -86);
              ctx.quadraticCurveTo(18 + sway * 0.8, -81, 36 + sway * 1.4, -75);
              ctx.lineTo(29 + sway * 1.2, -67);
              ctx.lineTo(2, -73);
              ctx.closePath(); ctx.fill(); ctx.stroke();
              ctx.fillStyle = '#c43b2c';
              ctx.beginPath();
              ctx.moveTo(1, -66);
              ctx.quadraticCurveTo(15 + sway * 0.7, -62, 28 + sway * 1.1, -56);
              ctx.lineTo(22 + sway * 0.9, -50);
              ctx.lineTo(1, -56);
              ctx.closePath(); ctx.fill(); ctx.stroke();
            }
          } else if (lm.kind === 'jungle_totem') {
            // 苍翠雨林青苔古石龛 + 垂藤 + 幽翠萤光
            ctx.fillStyle = 'rgba(12, 24, 18, 0.28)';
            ctx.beginPath(); ctx.ellipse(5, 4, 34, 11, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = sil ? DOMAIN_INK : '#495f52';
            ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(-16, 0); ctx.lineTo(-13, -58); ctx.quadraticCurveTo(0, -76, 13, -58); ctx.lineTo(16, 0);
            ctx.closePath(); ctx.fill(); ctx.stroke();
            if (!sil) {
              ctx.fillStyle = 'rgba(66, 128, 76, 0.56)';
              ctx.beginPath(); ctx.ellipse(-4, -52, 13, 6, -0.15, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = 'rgba(136, 232, 198, 0.55)';
              ctx.beginPath(); ctx.arc(0, -34, 4.5 + Math.sin(time * 2.8 + lm.seed) * 1.2, 0, Math.PI * 2); ctx.fill();
              ctx.strokeStyle = '#2d5c40'; ctx.lineWidth = 1.4;
              ctx.beginPath(); ctx.moveTo(-10, -54); ctx.quadraticCurveTo(-16 + sway * 0.4, -30, -12 + sway * 0.7, -8); ctx.stroke();
            }
          } else if (lm.kind === 'thunder_obelisk') {
            // 紫电雷台/断雷峡谷玄黑引雷石柱 + 靛青电纹
            ctx.fillStyle = 'rgba(14, 14, 22, 0.30)';
            ctx.beginPath(); ctx.ellipse(6, 4, 30, 10, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = sil ? DOMAIN_INK : '#3b4052';
            ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(-13, 0); ctx.lineTo(-9, -74); ctx.lineTo(0, -90); ctx.lineTo(9, -74); ctx.lineTo(13, 0);
            ctx.closePath(); ctx.fill(); ctx.stroke();
            if (!sil) {
              const pulse = 0.42 + 0.32 * Math.sin(time * 3.8 + lm.seed);
              ctx.strokeStyle = `rgba(142, 186, 255, ${pulse.toFixed(3)})`;
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              ctx.moveTo(0, -76); ctx.lineTo(-4, -54); ctx.lineTo(4, -36); ctx.lineTo(-2, -16);
              ctx.stroke();
            }
          } else {
            ctx.fillStyle = 'rgba(20, 24, 28, 0.24)';
            ctx.beginPath(); ctx.ellipse(4, 4, 34, 11, 0, 0, Math.PI * 2); ctx.fill();
            const stones = [
              [-14, -4, 14, 7], [10, -4, 15, 7], [0, -14, 16, 8], [-2, -24, 11, 6], [0, -32, 7, 4.5],
            ];
            for (const [sx, sy2, rx, ry] of stones) {
              ctx.fillStyle = sil ? DOMAIN_INK : '#6f7b84';
              ctx.strokeStyle = INK_LINE; ctx.lineWidth = 1.3;
              ctx.beginPath(); ctx.ellipse(sx, sy2, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
              if (!sil) {
                ctx.fillStyle = 'rgba(238, 246, 252, 0.78)';
                ctx.beginPath(); ctx.ellipse(sx, sy2 - ry * 0.45, rx * 0.72, ry * 0.42, 0, 0, Math.PI * 2); ctx.fill();
              }
            }
            ctx.strokeStyle = INK_LINE; ctx.lineWidth = 2.2;
            ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(2, -82); ctx.stroke();
            if (!sil) {
              ctx.fillStyle = '#c43b2c'; ctx.strokeStyle = INK_LINE; ctx.lineWidth = 0.9;
              ctx.beginPath();
              ctx.moveTo(2, -80);
              ctx.quadraticCurveTo(18 + sway * 0.8, -76, 34 + sway * 1.4, -70);
              ctx.lineTo(28 + sway * 1.2, -62);
              ctx.lineTo(2, -68);
              ctx.closePath(); ctx.fill(); ctx.stroke();
            }
          }
          ctx.restore();
        },
      });
    }
  }

  function drawGuideWindWorld(ctx, { hero, time = 0, renderMode = 'normal' }) {
    if (!guideWind.active || !hero || renderMode === 'ink_domain') return;
    const u = clamp(guideWind.timer / Math.max(0.1, guideWind.duration), 0, 1);
    const env = Math.min(1, (1 - u) * 5.0, u * 3.0);
    if (env <= 0.02) return;

    const hx = hero.x;
    const hsy = hero.y - (hero.terrainZ || 0) * CLIFF_H - 26;
    const dx = guideWind.dirX;
    const dy = guideWind.dirY;
    const px = -dy;
    const py = dx;

    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < guideWind.strands.length; i++) {
      const st = guideWind.strands[i];
      const prog = ((1 - u) * 1.65 * st.speed + st.phase) % 1;
      const travel = -70 + prog * 310;
      const lat = st.ox * (1 - prog * 0.35) + Math.sin(time * 4.5 + i * 1.7) * 10;
      const cx = hx + dx * travel + px * lat;
      const cy = hsy + dy * travel * 0.82 + py * lat * 0.65 - prog * 14;
      const x0 = cx - dx * st.len * 0.55;
      const y0 = cy - dy * st.len * 0.45;
      const x2 = cx + dx * st.len * 0.55;
      const y2 = cy + dy * st.len * 0.45;
      const curl = Math.sin(prog * Math.PI * 2 + i) * 14;
      const mx = cx + px * curl;
      const my = cy + py * curl * 0.7;

      const alpha = Math.sin(prog * Math.PI) * env * (st.gold ? 0.68 : 0.56);
      if (alpha < 0.03) continue;
      ctx.strokeStyle = st.gold
        ? `rgba(248, 224, 152, ${alpha.toFixed(3)})`
        : `rgba(182, 232, 222, ${alpha.toFixed(3)})`;
      ctx.lineWidth = st.gold ? 2.2 : 1.7;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(mx, my, x2, y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawGuideCompassHud(ctx, { viewW, viewH, renderMode = 'normal' }) {
    if (!guideWind.active || !guideWind.target || renderMode === 'ink_domain') return;
    if (!Number.isFinite(viewW) || !Number.isFinite(viewH) || viewW < 120) return;
    const u = clamp(guideWind.timer / Math.max(0.1, guideWind.duration), 0, 1);
    const env = Math.min(1, (1 - u) * 5.0, u * 2.6);
    if (env <= 0.02) return;

    const ang = Math.atan2(guideWind.dirY, guideWind.dirX);
    const rx = Math.min(viewW * 0.42, 420);
    const ry = Math.min(viewH * 0.38, 260);
    const sx = clamp(viewW * 0.5 + Math.cos(ang) * rx, 86, viewW - 86);
    const sy = clamp(viewH * 0.5 + Math.sin(ang) * ry, 74, viewH - 86);
    const steps = Math.max(10, Math.round(guideWind.dist / 32));
    const label = `${guideWind.target.label} · 约 ${steps} 步`;

    ctx.save();
    ctx.globalAlpha = env * 0.90;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ang);
    ctx.fillStyle = '#f2cf84';
    ctx.strokeStyle = 'rgba(24, 16, 12, 0.85)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.lineTo(-5, -6.5);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-5, 6.5);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();

    ctx.font = '11.5px "Songti SC", "STSong", serif';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(label).width + 18;
    const lx = clamp(sx, tw * 0.5 + 14, viewW - tw * 0.5 - 14);
    const ly = sy + (Math.sin(ang) > 0.35 ? -22 : 22);
    ctx.fillStyle = 'rgba(20, 15, 11, 0.74)';
    ctx.strokeStyle = 'rgba(218, 178, 108, 0.52)';
    ctx.lineWidth = 1.0;
    ctx.beginPath(); ctx.roundRect(lx - tw * 0.5, ly - 11, tw, 22, 11); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f6e4bc';
    ctx.fillText(label, lx, ly + 4);
    ctx.restore();
  }

  return {
    landmarks,
    guideWind,
    triggerGuideWind,
    update,
    collectLandmarkDrawables,
    drawGuideWindWorld,
    drawGuideCompassHud,
  };
}
