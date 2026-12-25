// Phase 6 · P0: 32,000 × 19,000 四大流域真实环境机制引擎
// 1) 北域雪岭：六息周期朔风（平静 5s -> 预警 2s -> 狂风 3.8s）+ 贴墙/石碑避风 + 8 处冰面低摩擦滑行区
// 2) 东关古道：10 条可引燃连环黑火油沟（踩踏沾油减速、遇火/重劈/油坛炸裂化作连环火墙）+ 地面油池/烈焰全海拔精绘
// 3) 西风沙口：7 处风蚀流沙洼地（步行与重甲敌兵大幅减速，轻功见影/居合可凌空掠过）
// 4) 南河暗渠：3 处幽暗阴翳区（收束敌兵视野、强化潜行与影雾扣，营火/火盆/石灯/烈焰/提灯动态破暗）

import { inActionArea, skyBrush } from '../render/inkSky.js';
import { clamp, lerp } from '../core/math.js';
import { drawInkOilTrenchChannel, drawInkWildfirePlume, drawScorchedInkCrater } from '../render/brushEngine.js';
import { CLIFF_H, resolveBasinAtPoint } from '../terrain/continentSpec.js';
import { DEEP_WATER_THRESHOLD, sampleSurfaceAt } from '../terrain/surfaceTruth.js';

/** 东关古道 · 焚粮荒营 · 铁闸关：10 条连环黑火油沟（精准对齐 5 处据点与严拓阵前） */
const OIL_TRENCH_SPECS = Object.freeze([
  // 1. 东关税卡哨所 (17600, 9550)
  { id: 'ot_er_chk_1', x1: 17490, y1: 9500, x2: 17710, y2: 9555 },
  // 2. 焦土北转运栈 (18850, 8820)
  { id: 'ot_er_nsd_1', x1: 18740, y1: 8795, x2: 18980, y2: 8855 },
  { id: 'ot_er_nsd_2', x1: 18720, y1: 8890, x2: 18950, y2: 8945 },
  // 3. 东关南火油沟防线 (18950, 10420)
  { id: 'ot_er_sot_1', x1: 18800, y1: 10345, x2: 19110, y2: 10405 },
  { id: 'ot_er_sot_2', x1: 18820, y1: 10460, x2: 19120, y2: 10515 },
  // 4. 焚粮荒营主场 (21250, 9880)
  { id: 'ot_er_bgy_1', x1: 21100, y1: 9810, x2: 21400, y2: 9870 },
  { id: 'ot_er_bgy_2', x1: 21120, y1: 9930, x2: 21410, y2: 9990 },
  // （铁闸关严拓演武坪移除固定油沟条块，火海完全由二境严拓以自身为中心随身展开！）
]);

/** 西风沙口 · 丹霞岩林：7 处风蚀流沙洼地 */
const QUICKSAND_SPECS = Object.freeze([
  { id: 'qs_wp_mp_1', cx: 6620, cy: 9825, rx: 145, ry: 72 },
  { id: 'qs_wp_mp_2', cx: 6840, cy: 9695, rx: 120, ry: 64 },
  { id: 'qs_wp_qc_1', cx: 4540, cy: 10240, rx: 165, ry: 82 },
  { id: 'qs_wp_qc_2', cx: 4720, cy: 10140, rx: 130, ry: 68 },
  { id: 'qs_wp_rc_1', cx: 4380, cy: 8210, rx: 145, ry: 72 },
  { id: 'qs_wp_mid',  cx: 5620, cy: 9760, rx: 170, ry: 84 },
  { id: 'qs_wp_sw',   cx: 4120, cy: 10680, rx: 150, ry: 74 },
]);

/** 北域雪岭：8 处寒冰滑行区 */
const ICE_ZONE_SPECS = Object.freeze([
  { id: 'ice_ns_sw',   cx: 6640,  cy: 5390, rx: 155, ry: 76 },
  { id: 'ice_ns_sc',   cx: 9560,  cy: 5710, rx: 165, ry: 82 },
  { id: 'ice_ns_sp',   cx: 12360, cy: 4480, rx: 150, ry: 74 },
  { id: 'ice_ns_fb',   cx: 17680, cy: 3690, rx: 165, ry: 82 },
  { id: 'ice_ns_gb_1', cx: 19660, cy: 3480, rx: 175, ry: 86 },
  { id: 'ice_ns_gb_2', cx: 19910, cy: 3390, rx: 135, ry: 68 },
  { id: 'ice_ns_st',   cx: 22240, cy: 3480, rx: 155, ry: 78 },
  { id: 'ice_tr_ne',   cx: 27620, cy: 4880, rx: 145, ry: 72 },
]);

/** 南河暗渠外围与东南水门：3 处幽暗阴翳区（动态火光破暗 + 潜行增强） */
const DARK_ZONE_SPECS = Object.freeze([
  { id: 'dk_sr_canal', cx: 17850, cy: 15180, rx: 1120, ry: 780, maxDark: 0.72 },
  { id: 'dk_sr_se',    cx: 25920, cy: 14450, rx: 1050, ry: 760, maxDark: 0.70 },
  { id: 'dk_tr_se',    cx: 28150, cy: 13680, rx: 920,  ry: 720, maxDark: 0.66 },
]);

export function createContinentHazards({ heightCache, props = [], campfires = [] }) {
  // 可变运行时油沟列表（直接共享给 app.stage.oilTrenches，与 igniteFireAt 原生联动！）
  const oilTrenches = OIL_TRENCH_SPECS.map((s) => ({
    ...s,
    ignited: false,
    burnTimer: 0,
    cooldown: 0,
    terrainZ: heightCache.sampleZ((s.x1 + s.x2) * 0.5, (s.y1 + s.y2) * 0.5),
  }));

  const quicksandZones = QUICKSAND_SPECS.map((s) => ({
    ...s,
    terrainZ: heightCache.sampleZ(s.cx, s.cy),
  }));

  const iceZones = ICE_ZONE_SPECS.map((s) => ({
    ...s,
    terrainZ: heightCache.sampleZ(s.cx, s.cy),
  }));

  const darkZones = DARK_ZONE_SPECS.map((s) => ({ ...s }));

  // 六息周期朔风权威状态
  const galeState = {
    active: false,
    phase: 'calm', // 'calm' | 'warn' | 'surge'
    timer: 0,
    period: 10.8,
    warnDur: 2.0,
    surgeDur: 3.8,
    strength: 0,
    dirX: -1,
    sheltered: false,
    forcedSurgeTimer: 0,
  };

  let smoothDarkness = 0;
  let activeBiomeId = 'plateau';

  // 复用的暗幕离屏画布（1/2 分辨率，零每帧分配，显式 dispose 释放 GPU 纹理）
  let darkCanvas = null;
  let darkCtx = null;

  // 预筛发光静态物件（火盆、石灯、茶棚）用于南渠暗区动态破暗
  const staticLights = [];
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (p.type === 'brazier_stand' || p.type === 'stone_lantern' || p.type === 'tea_shed') {
      staticLights.push({
        x: p.x,
        y: p.y,
        z: p.terrainZ || 0,
        r: p.type === 'brazier_stand' ? 175 : (p.type === 'tea_shed' ? 190 : 145),
      });
    }
  }

  function isPointInEllipse(x, y, cx, cy, rx, ry) {
    const dx = (x - cx) / rx;
    const dy = (y - cy) / ry;
    return dx * dx + dy * dy <= 1.0;
  }

  function sampleQuicksandAt(x, y, scale = 1.0) {
    for (let i = 0; i < quicksandZones.length; i++) {
      const q = quicksandZones[i];
      const rx = q.rx * scale;
      const ry = q.ry * scale;
      if (Math.abs(x - q.cx) > rx || Math.abs(y - q.cy) > ry) continue;
      if (isPointInEllipse(x, y, q.cx, q.cy, rx, ry)) return q;
    }
    return null;
  }

  function isNearWarmHeatSource(x, y, litCampfires = null) {
    for (let i = 0; i < campfires.length; i++) {
      const c = campfires[i];
      if (litCampfires && !litCampfires.has(c.id)) continue;
      if (Math.hypot(x - c.x, y - c.y) <= 255) return true;
    }
    for (let i = 0; i < staticLights.length; i++) {
      const l = staticLights[i];
      if (l.r >= 170 && Math.hypot(x - l.x, y - l.y) <= 210) return true;
    }
    return false;
  }

  function sampleIceAt(x, y) {
    for (let i = 0; i < iceZones.length; i++) {
      const ic = iceZones[i];
      if (Math.abs(x - ic.cx) > ic.rx || Math.abs(y - ic.cy) > ic.ry) continue;
      if (isPointInEllipse(x, y, ic.cx, ic.cy, ic.rx, ic.ry)) return ic;
    }
    return null;
  }

  function sampleDarknessAt(x, y) {
    let best = 0;
    for (let i = 0; i < darkZones.length; i++) {
      const d = darkZones[i];
      const dx = (x - d.cx) / d.rx;
      const dy = (y - d.cy) / d.ry;
      const dist = Math.hypot(dx, dy);
      if (dist < 1.0) {
        const w = clamp((1.0 - dist) / 0.34, 0, 1) * d.maxDark;
        if (w > best) best = w;
      }
    }
    return best;
  }

  function sampleUnlitOilTrenchAt(x, y) {
    for (let i = 0; i < oilTrenches.length; i++) {
      const tr = oilTrenches[i];
      if (tr.ignited) continue;
      if (x >= tr.x1 - 16 && x <= tr.x2 + 16 && y >= tr.y1 - 16 && y <= tr.y2 + 16) {
        return tr;
      }
    }
    return null;
  }

  /** 为主角与敌兵返回实时四流域地形物理参数（阶段三：融合 6 种动态天象化学交互！） */
  function sampleTerrainPhysicsAt(x, y, { inCoverShadow = false, weatherState = null, litCampfires = null } = {}) {
    const rv = heightCache.sampleRiver(x, y);
    const z = heightCache.sampleZ(x, y);
    const surfTruth = sampleSurfaceAt(x, y, { includeMacroRivers: false });
    const onBridge = Boolean(surfTruth.onBridge);
    const deckSurface = onBridge ? (surfTruth.deckSurface || 'stone') : null;
    const ecoWater = !onBridge && surfTruth.waterSignedDist <= 0;
    const inDeepWater = !onBridge && surfTruth.waterSignedDist <= DEEP_WATER_THRESHOLD;
    const rawWater = !onBridge && ((rv > 0.35 && z < 0.25) || ecoWater);
    const basin = resolveBasinAtPoint(x, y);
    const isSnow = basin.id === 'north_snow' || basin.id === 'ne_transition';
    const isGrassland = basin.id === 'grassland' || basin.id === 'marsh_pass';
    const rainInt = weatherState ? (weatherState.rainIntensity || 0) : 0;
    const sandInt = weatherState ? (weatherState.sandIntensity || 0) : 0;
    const snowInt = weatherState ? (weatherState.snowIntensity || 0) : 0;
    const stormInt = weatherState ? (weatherState.stormIntensity || 0) : 0;

    const frozenRiver = Boolean(rawWater && snowInt >= 0.48);
    const inWater = rawWater && !frozenRiver;
    const waterDepth01 = inWater ? (ecoWater ? surfTruth.waterDepth01 : 0.52) : 0;
    const onIce = frozenRiver || (isSnow && Boolean(sampleIceAt(x, y)));
    const sandScale = sandInt > 0.40 ? 1.18 : 1.0;
    const inQuicksand = (basin.id === 'west_pass' || basin.id === 'sw_transition') && Boolean(sampleQuicksandAt(x, y, sandScale));
    const darkAmt = sampleDarknessAt(x, y);
    const inDarkZone = darkAmt >= 0.22;
    const inOilTrench = Boolean(sampleUnlitOilTrenchAt(x, y));

    // 动态天象强风（雪岭六息朔风 / 苍茫草原西风带 / 风沙暴雪雷暴狂风）：贴靠掩体同样触发避风！
    const inRelayWindBelt = isGrassland && x >= 15920 && x <= 17450 && y >= 24260 && y <= 25200;
    const steppeWind = isGrassland
      ? Math.max(galeState.steppeStrength || 0.34, inRelayWindBelt ? 0.78 : 0.28)
      : 0;
    const weatherGale = Math.max(sandInt * 0.68, snowInt * 0.62, stormInt * 0.48);
    const rawGale = Math.max(isSnow && galeState.active ? galeState.strength : 0, steppeWind, weatherGale);
    const effGale = (!inCoverShadow && rawGale > 0.12) ? rawGale : 0;
    const sheltered = Boolean(rawGale > 0.22 && inCoverShadow);
    const nearWarmth = Boolean((isSnow || snowInt > 0.35 || rainInt > 0.35) && isNearWarmHeatSource(x, y, litCampfires));

    let speedMult = 1.0;
    let accel = 14;
    let decel = 14;
    if (inQuicksand) {
      speedMult = 0.62;
      accel = 8.5;
      decel = 18;
    } else if (onIce) {
      speedMult = 1.15;
      accel = 5.2;
      decel = 2.6;
    } else if (inOilTrench) {
      speedMult = rainInt >= 0.35 ? 0.68 : 0.76;
      accel = rainInt >= 0.35 ? 8.5 : 10;
      decel = 12;
    } else if (inWater) {
      speedMult = ecoWater ? (inDeepWater ? 0.58 : 0.68) : 0.78;
    }

    return {
      basinId: basin.id,
      inWater,
      inDeepWater,
      waterDepth01,
      onBridge,
      deckSurface,
      frozenRiver,
      onIce,
      inQuicksand,
      inOilTrench,
      inDarkZone,
      darkAmount: darkAmt,
      sheltered,
      nearWarmth,
      speedMult,
      accel,
      decel,
      galeStrength: effGale,
      galePhase: isSnow ? galeState.phase : (rawGale > 0.55 ? 'surge' : 'calm'),
      galeDirX: isGrassland ? 0.99 : (weatherState ? weatherState.windDirX : galeState.dirX),
      galeDirY: isGrassland ? 0.12 : (weatherState ? weatherState.windDirY : 0),
    };
  }

  /** 每帧更新六息朔风、连环油沟燃烧/回油、流沙与冰面敌兵交互、暗渠柔化明暗 */
  function update(dt, { hero, enemies = [], stage = null, weatherState = null } = {}) {
    if (!hero) return;
    const basin = resolveBasinAtPoint(hero.x, hero.y);
    activeBiomeId = basin.id;
    const inSnowZone = basin.id === 'north_snow' || basin.id === 'ne_transition';
    const inGrasslandZone = basin.id === 'grassland' || basin.id === 'marsh_pass';
    galeState.steppePhaseT = ((galeState.steppePhaseT || 0) + dt) % 14.0;
    galeState.steppeStrength = inGrasslandZone
      ? (0.34 + 0.52 * (0.5 + 0.5 * Math.sin((galeState.steppePhaseT / 14.0) * Math.PI * 2)))
      : 0;

    // 1. 北域雪岭六息周期朔风（支持 Shen P2 强唤满级朔风）
    galeState.active = inSnowZone;
    if (inSnowZone) {
      if (stage && stage.galeState && stage.galeState.phase === 'surge' && stage.galeState.timer > 7.0 && galeState.forcedSurgeTimer <= 0) {
        galeState.forcedSurgeTimer = 4.2;
      }
      if (galeState.forcedSurgeTimer > 0) {
        galeState.forcedSurgeTimer = Math.max(0, galeState.forcedSurgeTimer - dt);
        galeState.phase = 'surge';
        galeState.strength = 1.0;
      } else {
        galeState.timer = (galeState.timer + dt) % galeState.period;
        const warnStart = galeState.period - galeState.warnDur - galeState.surgeDur;
        const surgeStart = galeState.period - galeState.surgeDur;
        if (galeState.timer >= surgeStart) {
          const su = clamp((galeState.timer - surgeStart) / galeState.surgeDur, 0, 1);
          galeState.phase = 'surge';
          galeState.strength = 0.62 + 0.38 * Math.sin(su * Math.PI);
        } else if (galeState.timer >= warnStart) {
          const wu = clamp((galeState.timer - warnStart) / galeState.warnDur, 0, 1);
          galeState.phase = 'warn';
          galeState.strength = 0.28 * wu;
        } else {
          galeState.phase = 'calm';
          galeState.strength = 0.08;
        }
      }
      galeState.sheltered = Boolean(hero.inCoverShadow && galeState.strength > 0.15);
    } else {
      galeState.phase = 'calm';
      galeState.strength = 0;
      galeState.sheltered = false;
      galeState.forcedSurgeTimer = 0;
    }

    if (stage) {
      if (stage.galeState) {
        stage.galeState.active = galeState.active;
        stage.galeState.phase = galeState.phase;
        stage.galeState.strength = galeState.strength;
        stage.galeState.timer = galeState.timer;
      }
      const baseWind = weatherState
        ? weatherState.windSpeed
        : (basin.id === 'west_pass' ? 1.55 : 0.95);
      const targetWind = inSnowZone ? Math.max(baseWind, 1.0 + galeState.strength * 2.1) : baseWind;
      stage.windGust = lerp(stage.windGust || 1.0, targetWind, Math.min(1, dt * 3.0));
    }

    // 2. 南河暗渠平滑暗度
    const targetDark = sampleDarknessAt(hero.x, hero.y);
    smoothDarkness = lerp(smoothDarkness, targetDark, Math.min(1, dt * 3.2));
    if (stage) stage.canalDarkness = smoothDarkness;

    // 3. 东关连环黑火油沟：燃烧计时、雨天快速浇灭化雾与自动回油
    const rainExtinguish = weatherState && weatherState.rainIntensity >= 0.38 ? (1 + weatherState.rainIntensity * 3.4) : 1.0;
    for (let i = 0; i < oilTrenches.length; i++) {
      const tr = oilTrenches[i];
      if (tr.ignited) {
        if (tr.burnTimer <= 0) tr.burnTimer = 6.4;
        tr.burnTimer -= dt * rainExtinguish;
        if (tr.burnTimer <= 0) {
          tr.ignited = false;
          tr.cooldown = 22.0;
          if (rainExtinguish > 1.5 && stage && stage.steamClouds) {
            stage.steamClouds.push({
              x: (tr.x1 + tr.x2) * 0.5,
              y: (tr.y1 + tr.y2) * 0.5,
              r: 96,
              life: 5.4,
              maxLife: 5.4,
            });
            if (stage.steamClouds.length > 10) stage.steamClouds.shift();
          }
        }
      } else if (tr.cooldown > 0) {
        tr.cooldown = Math.max(0, tr.cooldown - dt);
      }
    }

    // 4. 敌兵实时响应流沙减速、油沟沾油与冰面打滑（仅遍历活跃近距敌兵，零性能开销）
    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i];
      if (!en || en.hiddenMigrated || en.animState === 'dead') continue;
      if (Math.abs(en.x - hero.x) > 1350 || Math.abs(en.y - hero.y) > 950) continue;

      if (basin.id === 'west_pass' || basin.id === 'sw_transition') {
        if (sampleQuicksandAt(en.x, en.y)) {
          en.quicksandSlowTimer = Math.max(en.quicksandSlowTimer || 0, 0.35);
        }
      } else if (basin.id === 'east_road') {
        if (sampleUnlitOilTrenchAt(en.x, en.y)) {
          en.oiledTimer = Math.max(en.oiledTimer || 0, 0.9);
        }
      } else if (inSnowZone) {
        if (sampleIceAt(en.x, en.y)) {
          en.onIceTimer = Math.max(en.onIceTimer || 0, 0.35);
        }
      }
    }
  }

  /** 在地形层绘制四大流域地面特征（流沙旋涡 / 冰面裂纹 / 黑火油沟 / 油池 / 烈焰），按真实海拔精确抬升！ */
  function drawGroundHazards(ctx, { stage, viewRect, time, renderMode = 'normal' }) {
    const isDomain = renderMode === 'ink_domain';
    const inRect = (x, y, pad = 260) => (
      x >= viewRect.x1 - pad && x <= viewRect.x2 + pad
      && y >= viewRect.y1 - pad && y <= viewRect.y2 + pad
    );

    ctx.save();
    // 1. 西风沙口：风蚀流沙洼地（缓慢旋转的赭黄沙涡与浅坑阴影）
    for (let i = 0; i < quicksandZones.length; i++) {
      const q = quicksandZones[i];
      const sy = q.cy - q.terrainZ * CLIFF_H;
      if (!inRect(q.cx, sy, q.rx + 80)) continue;
      ctx.save();
      ctx.translate(q.cx, sy);
      if (!isDomain) {
        const g = ctx.createRadialGradient(0, 0, q.rx * 0.12, 0, 0, q.rx);
        g.addColorStop(0, 'rgba(136, 92, 46, 0.44)');
        g.addColorStop(0.68, 'rgba(176, 128, 72, 0.24)');
        g.addColorStop(1, 'rgba(176, 128, 72, 0)');
        ctx.save();
        ctx.scale(1, q.ry / q.rx);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, q.rx, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      ctx.strokeStyle = isDomain ? 'rgba(17, 15, 13, 0.45)' : 'rgba(98, 62, 28, 0.46)';
      ctx.lineWidth = 1.6;
      for (let r = 0; r < 3; r++) {
        const frac = 0.28 + r * 0.25;
        const spin = time * (0.42 - r * 0.08) + i;
        ctx.beginPath();
        ctx.ellipse(0, 0, q.rx * frac, q.ry * frac, 0, spin, spin + Math.PI * 1.45);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. 北域雪岭：寒冰滑行面（清透苍青冰镜 + 细锐冰裂纹与高光反光带）
    for (let i = 0; i < iceZones.length; i++) {
      const ic = iceZones[i];
      const sy = ic.cy - ic.terrainZ * CLIFF_H;
      if (!inRect(ic.cx, sy, ic.rx + 80)) continue;
      ctx.save();
      ctx.translate(ic.cx, sy);
      if (!isDomain) {
        const ig = ctx.createRadialGradient(-ic.rx * 0.2, -ic.ry * 0.2, ic.rx * 0.1, 0, 0, ic.rx);
        ig.addColorStop(0, 'rgba(210, 238, 250, 0.54)');
        ig.addColorStop(0.70, 'rgba(148, 198, 222, 0.34)');
        ig.addColorStop(1, 'rgba(148, 198, 222, 0)');
        ctx.save();
        ctx.scale(1, ic.ry / ic.rx);
        ctx.fillStyle = ig;
        ctx.beginPath(); ctx.arc(0, 0, ic.rx, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        ctx.strokeStyle = 'rgba(246, 252, 255, 0.56)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(-ic.rx * 0.45, -ic.ry * 0.15);
        ctx.lineTo(ic.rx * 0.22, -ic.ry * 0.38);
        ctx.moveTo(-ic.rx * 0.12, ic.ry * 0.26);
        ctx.lineTo(ic.rx * 0.42, ic.ry * 0.04);
        ctx.stroke();
      }
      ctx.strokeStyle = isDomain ? 'rgba(17, 15, 13, 0.45)' : 'rgba(66, 114, 142, 0.42)';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(-ic.rx * 0.52, ic.ry * 0.05);
      ctx.lineTo(-ic.rx * 0.10, -ic.ry * 0.14);
      ctx.lineTo(ic.rx * 0.38, ic.ry * 0.18);
      ctx.moveTo(-ic.rx * 0.10, -ic.ry * 0.14);
      ctx.lineTo(ic.rx * 0.08, -ic.ry * 0.48);
      ctx.stroke();
      ctx.restore();
    }

    // 3. 东关古道：参差裂地黑火油沟底槽（彻底废除椭圆与小三角！烈焰主体交由 2.5D 深度队列绘成拔地水墨火墙！）
    for (let i = 0; i < oilTrenches.length; i++) {
      const tr = oilTrenches[i];
      const cx = (tr.x1 + tr.x2) * 0.5;
      const cy = (tr.y1 + tr.y2) * 0.5;
      const sy = cy - tr.terrainZ * CLIFF_H;
      const w = tr.x2 - tr.x1;
      const h = Math.max(24, tr.y2 - tr.y1);
      if (!inRect(cx, sy, w * 0.6 + 80)) continue;
      ctx.save();
      ctx.translate(cx, sy);
      drawInkOilTrenchChannel(ctx, w, h, { time, seed: i + 1.3, ignited: Boolean(tr.ignited), isDomain });
      ctx.restore();
    }

    // 4. 动态黑火油池与焦土裂坑底床（全数改为星裂焦墨泼痕，零椭圆！）
    if (stage) {
      for (let i = 0; i < (stage.oilPools || []).length; i++) {
        const pool = stage.oilPools[i];
        const pz = heightCache.sampleZ(pool.x, pool.y);
        const sy = pool.y - pz * CLIFF_H;
        if (!inRect(pool.x, sy, pool.r + 40)) continue;
        const a = clamp(pool.life / Math.max(1, pool.maxLife || 14), 0, 1);
        drawScorchedInkCrater(ctx, pool.x, sy, pool.r * 0.96, pool.r * 0.46, {
          time, seed: pool.x * 0.03 + i, ignited: false, alpha: a * 0.86, isDomain,
        });
      }

      for (let i = 0; i < (stage.fireZones || []).length; i++) {
        const fz = stage.fireZones[i];
        if (!fz || fz.fromTrench || !Number.isFinite(fz.x) || !Number.isFinite(fz.y) || !Number.isFinite(fz.r) || fz.r <= 4.5) continue;
        const fzZ = heightCache.sampleZ(fz.x, fz.y);
        const sy = fz.y - fzZ * CLIFF_H;
        if (!inRect(fz.x, sy, fz.r + 60)) continue;
        const a = clamp(fz.life / Math.max(0.5, fz.maxLife || 5.5), 0, 1);
        drawScorchedInkCrater(ctx, fz.x, sy, fz.r * 0.92, fz.r * 0.44, {
          time, seed: fz.x * 0.04 + fz.y * 0.02 + i, ignited: true, alpha: Math.min(1, a * 1.45), isDomain,
        });
      }
    }
    ctx.restore();
  }


  /** 2.5D 深度排序水墨烈焰火墙与腾空烟焰柱（与人物/石柱/箭楼按 Y 轴真实前后遮挡，打造焚天攻城震撼感！） */
  function collectFireWallDrawables(drawQueue, {
    stage = null,
    viewRect,
    time = 0,
    windGust = 1.0,
    renderMode = 'normal',
  }) {
    if (!viewRect || !drawQueue) return;
    const isDomain = renderMode === 'ink_domain';
    const windLean = -(24 + Math.min(2.2, windGust || 1.0) * 16);
    const inRect = (x, sy, pad = 220) => (
      x >= viewRect.x1 - pad && x <= viewRect.x2 + pad
      && sy >= viewRect.y1 - pad && sy <= viewRect.y2 + pad
    );

    // 1) 已点燃的黑火油沟 -> 整条沟槽升腾拔地「狂草泼墨火墙」（焦墨浓烟 + 朱砂炽金烈焰长舌！）
    for (let i = 0; i < oilTrenches.length; i++) {
      const tr = oilTrenches[i];
      if (!tr.ignited) continue;
      const cx = (tr.x1 + tr.x2) * 0.5;
      const cy = (tr.y1 + tr.y2) * 0.5;
      const sy = cy - tr.terrainZ * CLIFF_H;
      const w = tr.x2 - tr.x1;
      if (!inRect(cx, sy, w * 0.65 + 140)) continue;
      const fade = tr.burnTimer > 0 ? clamp(tr.burnTimer / 1.1, 0.35, 1.0) : 1.0;
      drawQueue.push({
        y: cy + 4,
        draw: (ctx) => {
          drawInkWildfirePlume(ctx, cx, sy + 2, {
            width: w * 0.94,
            height: 108,
            time,
            seed: i * 3.7 + 1.1,
            windLean,
            intensity: fade,
            isDomain,
            tongueCount: Math.max(7, Math.round(w / 34)),
          });
        },
      });
    }

    // 1.5) Phase E1-R2 雨林翠绿瘴雾云（剧毒孢囊 / 菌甲重卫背囊炸裂后的翻涌碧雾！）
    if (stage && stage.miasmaClouds && stage.miasmaClouds.length) {
      for (let i = 0; i < stage.miasmaClouds.length; i++) {
        const mc = stage.miasmaClouds[i];
        if (!mc || !Number.isFinite(mc.x) || !Number.isFinite(mc.y)) continue;
        const mZ = heightCache.sampleZ(mc.x, mc.y);
        const sy = mc.y - mZ * CLIFF_H;
        if (!inRect(mc.x, sy, mc.r + 120)) continue;
        const fade = clamp(mc.life / Math.max(0.8, mc.maxLife * 0.35), 0, 1);
        drawQueue.push({
          y: mc.y + 8,
          draw: (ctx) => {
            ctx.save();
            for (let k = 0; k < 5; k++) {
              const a = time * (0.45 + k * 0.12) + k * 1.26;
              const ox = Math.cos(a) * mc.r * 0.32;
              const oy = Math.sin(a) * mc.r * 0.14 - 16 - (k % 3) * 10;
              const rr = mc.r * (0.56 + (k % 2) * 0.16);
              const g = ctx.createRadialGradient(mc.x + ox, sy + oy, rr * 0.12, mc.x + ox, sy + oy, rr);
              if (isDomain) {
                g.addColorStop(0, `rgba(26, 36, 30, ${(0.34 * fade).toFixed(3)})`);
                g.addColorStop(1, 'rgba(26, 36, 30, 0)');
              } else {
                g.addColorStop(0, `rgba(88, 224, 146, ${(0.36 * fade).toFixed(3)})`);
                g.addColorStop(0.55, `rgba(38, 138, 96, ${(0.22 * fade).toFixed(3)})`);
                g.addColorStop(1, 'rgba(24, 86, 64, 0)');
              }
              ctx.fillStyle = g;
              ctx.beginPath(); ctx.ellipse(mc.x + ox, sy + oy, rr, rr * 0.52, 0, 0, Math.PI * 2); ctx.fill();
            }
            ctx.restore();
          },
        });
      }
    }

    // 2) 独立爆燃火区（黑火雷、油坛、严拓裂地劈、焦土爆炎地缝）-> 拔地水墨烟焰柱！
    if (stage && stage.fireZones) {
      for (let i = 0; i < stage.fireZones.length; i++) {
        const fz = stage.fireZones[i];
        if (!fz || fz.fromTrench || !Number.isFinite(fz.x) || !Number.isFinite(fz.y) || !Number.isFinite(fz.r) || fz.r <= 4.5) continue;
        const fzZ = heightCache.sampleZ(fz.x, fz.y);
        const sy = fz.y - fzZ * CLIFF_H;
        if (!inRect(fz.x, sy, fz.r + 140)) continue;
        const a = clamp(fz.life / Math.max(0.5, fz.maxLife || 5.5), 0, 1);
        const visI = Math.min(1, a * 1.65);
        const fW = Math.max(66, fz.r * 1.48);
        const fH = Math.max(76, fz.r * 1.24);
        drawQueue.push({
          y: fz.y + 4,
          draw: (ctx) => {
            drawInkWildfirePlume(ctx, fz.x, sy + 2, {
              width: fW,
              height: fH,
              time,
              seed: fz.x * 0.03 + fz.y * 0.02 + i,
              windLean: windLean * 0.85,
              intensity: visI,
              isDomain,
              tongueCount: Math.max(5, Math.round(fW / 24)),
            });
          },
        });
      }
    }
  }

  /** 屏幕空间后处理：北域朔风飞雪、西峡风沙、东关焦土余烬、南渠暗影阴翳与动态火光破暗！ */
  function renderAtmosphereOverlay(ctx, {
    focus = 0,
    hero,
    enemies = [],
    stage = null,
    litCampfires = null,
    camX,
    camY,
    zoom,
    viewW,
    viewH,
    time,
    renderMode = 'normal',
    weatherState = null,
  }) {
    if (renderMode === 'ink_domain' || !hero) return;

    // 1. 南河暗渠幽暗阴翳层（1/2 缩放离屏暗幕，用营火/火盆/石灯/烈焰/提灯动态破暗！）
    if (smoothDarkness > 0.04 && typeof document !== 'undefined') {
      const ds = 0.5;
      const dw = Math.max(64, Math.ceil(viewW * ds));
      const dh = Math.max(64, Math.ceil(viewH * ds));
      if (!darkCanvas || darkCanvas.width !== dw || darkCanvas.height !== dh) {
        if (!darkCanvas) darkCanvas = document.createElement('canvas');
        darkCanvas.width = dw;
        darkCanvas.height = dh;
        darkCtx = darkCanvas.getContext('2d');
      }
      darkCtx.save();
      darkCtx.setTransform(1, 0, 0, 1, 0, 0);
      darkCtx.globalCompositeOperation = 'source-over';
      darkCtx.clearRect(0, 0, dw, dh);
      darkCtx.fillStyle = `rgba(11, 14, 18, ${smoothDarkness.toFixed(3)})`;
      darkCtx.fillRect(0, 0, dw, dh);

      const toDarkXY = (wx, wy, wz = 0) => [
        ((wx - camX) * zoom + viewW * 0.5) * ds,
        ((wy - wz * CLIFF_H - camY) * zoom + viewH * 0.5) * ds,
      ];
      const punchLight = (wx, wy, wz, radiusPx) => {
        const [sx, sy] = toDarkXY(wx, wy, wz);
        const r = radiusPx * zoom * ds;
        if (!Number.isFinite(sx) || !Number.isFinite(sy) || !Number.isFinite(r) || r <= 1) return;
        if (sx < -r || sx > dw + r || sy < -r || sy > dh + r) return;
        const g = darkCtx.createRadialGradient(sx, sy, r * 0.14, sx, sy, r);
        g.addColorStop(0, 'rgba(0,0,0,1)');
        g.addColorStop(0.62, 'rgba(0,0,0,0.68)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        darkCtx.fillStyle = g;
        darkCtx.beginPath();
        darkCtx.arc(sx, sy, r, 0, Math.PI * 2);
        darkCtx.fill();
      };

      darkCtx.globalCompositeOperation = 'destination-out';
      const hasShadowSense = Boolean(hero.skills && hero.skills.shadowSense);
      punchLight(hero.x, hero.y - 26, hero.terrainZ || 0, hasShadowSense ? 340 : 195);

      for (let i = 0; i < campfires.length; i++) {
        const c = campfires[i];
        if (litCampfires && !litCampfires.has(c.id)) continue;
        if (Math.abs(c.x - camX) > 1600 || Math.abs(c.y - camY) > 1200) continue;
        punchLight(c.x, c.y - 16, c.terrainZ || 0, 260);
      }
      for (let i = 0; i < staticLights.length; i++) {
        const l = staticLights[i];
        if (Math.abs(l.x - camX) > 1400 || Math.abs(l.y - camY) > 1000) continue;
        punchLight(l.x, l.y - 28, l.z, l.r);
      }
      for (let i = 0; i < enemies.length; i++) {
        const en = enemies[i];
        if (!en || en.hiddenMigrated || en.animState === 'dead') continue;
        if (en.archetype === 'hookman' && en.lanternIntact) {
          punchLight(en.x + (en.faceSign || 1) * 18, en.y - 44, en.terrainZ || 0, 155);
        }
      }
      if (stage && stage.fireZones) {
        for (let i = 0; i < stage.fireZones.length; i++) {
          const fz = stage.fireZones[i];
          punchLight(fz.x, fz.y - 14, heightCache.sampleZ(fz.x, fz.y), fz.r * 2.4);
        }
      }
      darkCtx.restore();

      ctx.save();
      ctx.drawImage(darkCanvas, 0, 0, dw, dh, 0, 0, viewW, viewH);
      ctx.restore();
    }

    const px = (hero.x - camX) * zoom + viewW / 2;
    const py = (hero.y - (hero.terrainZ || 0) * CLIFF_H - 34 - camY) * zoom + viewH / 2;
    // 2. 北域雪岭：仅在天气系统未主导飞雪时补充六息朔风风丝（避免双倍雪片叠画！）
    if (galeState.active && (!weatherState || weatherState.snowIntensity < 0.25)) {
      const gs = galeState.strength;
      const count = galeState.phase === 'surge' ? 42 : (galeState.phase === 'warn' ? 28 : 18);
      ctx.save();
      for (let i = 0; i < count; i++) {
        const spd = (140 + (i % 5) * 48) * (1 + gs * 3.4);
        const sx = viewW - (((time * spd + i * 193.7) % (viewW + 180)) - 90);
        const sy = ((time * (65 + (i % 4) * 28) + i * 97.3) % (viewH + 100)) - 50;
        if (focus > .15 && inActionArea(sx, sy, viewW, viewH, px, py)) continue;
        if (gs > 0.22 && i % 2 === 0) {
          const len = 34 + gs * 76 + (i % 3) * 18;
          ctx.strokeStyle = `rgba(232, 244, 252, ${(0.18 + gs * 0.34).toFixed(3)})`;
          ctx.lineWidth = 1.2 + gs * 0.9;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx - len, sy + len * 0.14);
          ctx.stroke();
        } else {
          ctx.fillStyle = `rgba(242, 248, 255, ${(0.42 + (i % 3) * 0.14).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, 1.5 + (i % 3) * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    } else if (activeBiomeId === 'west_pass' && (!weatherState || weatherState.sandIntensity < 0.25)) {
      // 3. 西风沙口：横掠赤沙风丝
      ctx.save();
      const dust = skyBrush('silt');
      if (dust) {
        ctx.globalAlpha = .42 * (1 - focus * .8);
        ctx.drawImage(dust, viewW * (.08 + .21 * Math.cos(time * .44)), viewH * .56, viewW, viewH * .55);
        ctx.globalAlpha = 1;
      }
      ctx.strokeStyle = 'rgba(245, 203, 145, 0.29)';
      ctx.beginPath();
      ctx.lineWidth = 1.3;
      for (let i = 0; i < 16; i++) {
        const sx = viewW - (((time * (260 + (i % 4) * 65) + i * 211) % (viewW + 160)) - 80);
        const sy = ((i * 89.3 + Math.sin(time * 1.4 + i) * 18) % viewH + viewH) % viewH;
        const len = 42 + (i % 4) * 18;
        if (focus > .15 && inActionArea(sx - len * .5, sy, viewW, viewH, px, py)) continue;
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(sx - len * .5, sy - Math.sin(time + i) * 7, sx - len, sy + 6);
      }
      ctx.stroke();
      ctx.restore();
    } else if (activeBiomeId === 'east_road') {
      // 4. 东关焦土：缓升暖红余烬火星
      ctx.save();
      for (let i = 0; i < 18; i++) {
        const u = (time * (0.22 + (i % 4) * 0.06) + i * 0.17) % 1;
        const sx = ((i * 173.1 - time * 38) % viewW + viewW) % viewW;
        const sy = viewH * (1 - u);
        if (focus > .15 && inActionArea(sx, sy, viewW, viewH, px, py)) continue;
        ctx.fillStyle = i % 2 === 0
          ? `rgba(246, 128, 48, ${(Math.sin(u * Math.PI) * 0.65).toFixed(3)})`
          : `rgba(255, 206, 114, ${(Math.sin(u * Math.PI) * 0.55).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(sx, sy, 1.2, 2.5 + (i % 3), Math.sin(i + time) * .6 - .45, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function dispose() {
    if (darkCanvas) {
      darkCanvas.width = 0;
      darkCanvas.height = 0;
      darkCanvas = null;
      darkCtx = null;
    }
  }

  return {
    oilTrenches,
    quicksandZones,
    iceZones,
    darkZones,
    galeState,
    sampleTerrainPhysicsAt,
    update,
    drawGroundHazards,
    collectFireWallDrawables,
    renderAtmosphereOverlay,
    dispose,
  };
}
