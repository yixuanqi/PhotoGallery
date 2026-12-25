// 阶段二 · 《赤沙悬墨》6 种动态天象演替引擎（零离屏 Canvas 分配、零地形重烘、全有限值守卫）
// 支持 6 种天象平滑演替：晴岚 (clear) / 山雾 (fog) / 骤雨 (rain) / 雷暴 (storm) / 风沙 (sandstorm) / 飞雪 (blizzard)
// 特性：
// 1) 按所在流域微气候权重自动演替，切换经 16 秒连续插值，变天前 10 秒自带起风/暗云/远雷无字前兆；
// 2) 全局动态风向向量 (windDirX, windDirY) 随天象自然游移，驱动草浪、云影、雨丝斜度、沙雪流向；
// 3) 山雾按真实海拔分层：L0–L1 河谷雾锁云沉，L2+ 孤台/高坡居高俯瞰滚滚云海，灯火与营火在雾中晕开暖光；
// 4) 雷暴具备 1.8 秒地面静电预警环 -> 凌空水墨雷柱 -> 空间立体声落雷；
// 5) 完整兼容 Style E「玄墨领域」（领域展开期间自动隐去彩色天气滤镜，守护黑白红终战视觉纯净度）。

import { createSkyMotion, skyBrush, paintAir, inActionArea } from '../render/inkSky.js';
import { clamp, lerp } from '../core/math.js';
import { CLIFF_H, resolveBasinAtPoint } from '../terrain/continentSpec.js';

export const WEATHER_IDS = Object.freeze(['clear', 'fog', 'rain', 'storm', 'sandstorm', 'blizzard']);

export const WEATHER_SPECS = Object.freeze({
  clear: Object.freeze({
    id: 'clear',
    name: '晴岚',
    glyph: '晴',
    desc: '云淡风轻，视野澄明，飞鸟与远山皆清晰可见',
    windSpeed: 0.92,
    visibility: 1.0,
    cloudCover: 0.34,
    wetness: 0,
    fog: 0,
    rain: 0,
    storm: 0,
    sand: 0,
    snow: 0,
    tintRgb: null,
    tintAlpha: 0,
  }),
  fog: Object.freeze({
    id: 'fog',
    name: '山雾',
    glyph: '雾',
    desc: '谷底涌起水墨云海，高台之上云雾在脚下翻涌',
    windSpeed: 0.56,
    visibility: 0.42,
    cloudCover: 0.55,
    wetness: 0.18,
    fog: 1.0,
    rain: 0,
    storm: 0,
    sand: 0,
    snow: 0,
    tintRgb: '214, 224, 226',
    tintAlpha: 0.14,
  }),
  rain: Object.freeze({
    id: 'rain',
    name: '骤雨',
    glyph: '雨',
    desc: '斜风细雨润湿古道，雨点溅起地面涟漪，掩蔽足音',
    windSpeed: 1.28,
    visibility: 0.68,
    cloudCover: 0.78,
    wetness: 1.0,
    fog: 0.24,
    rain: 1.0,
    storm: 0,
    sand: 0,
    snow: 0,
    tintRgb: '46, 62, 74',
    tintAlpha: 0.16,
  }),
  storm: Object.freeze({
    id: 'storm',
    name: '雷暴',
    glyph: '雷',
    desc: '乌云压境，骤雨倾盆，远空闷雷与落雷交错闪现',
    windSpeed: 1.85,
    visibility: 0.52,
    cloudCover: 0.94,
    wetness: 1.0,
    fog: 0.32,
    rain: 1.0,
    storm: 1.0,
    sand: 0,
    snow: 0,
    tintRgb: '24, 32, 48',
    tintAlpha: 0.24,
  }),
  sandstorm: Object.freeze({
    id: 'sandstorm',
    name: '风沙',
    glyph: '沙',
    desc: '西域赤沙漫卷长空，劲风拉长沙丝并压缩远距视界',
    windSpeed: 2.10,
    visibility: 0.36,
    cloudCover: 0.62,
    wetness: 0,
    fog: 0.22,
    rain: 0,
    storm: 0,
    sand: 1.0,
    snow: 0,
    tintRgb: '188, 134, 78',
    tintAlpha: 0.22,
  }),
  blizzard: Object.freeze({
    id: 'blizzard',
    name: '飞雪',
    glyph: '雪',
    desc: '寒潮劲雪横掠群峰，霜岚沉沉，林野静寂',
    windSpeed: 1.92,
    visibility: 0.44,
    cloudCover: 0.72,
    wetness: 0.25,
    fog: 0.28,
    rain: 0,
    storm: 0,
    sand: 0,
    snow: 1.0,
    tintRgb: '198, 218, 232',
    tintAlpha: 0.17,
  }),
});

/** 各流域微气候天象权重（确保每个地域既有标志性天气，又有自然变化） */
const BIOME_WEATHER_WEIGHTS = Object.freeze({
  plateau:        { clear: 36, fog: 22, rain: 22, storm: 12, sandstorm: 8,  blizzard: 0 },
  south_river:    { clear: 22, fog: 28, rain: 30, storm: 20, sandstorm: 0,  blizzard: 0 },
  sw_transition:  { clear: 26, fog: 24, rain: 28, storm: 14, sandstorm: 8,  blizzard: 0 },
  se_transition:  { clear: 22, fog: 28, rain: 28, storm: 22, sandstorm: 0,  blizzard: 0 },
  west_pass:      { clear: 34, fog: 12, rain: 6,  storm: 10, sandstorm: 38, blizzard: 0 },
  north_snow:     { clear: 24, fog: 22, rain: 0,  storm: 10, sandstorm: 0,  blizzard: 44 },
  ne_transition:  { clear: 26, fog: 22, rain: 0,  storm: 10, sandstorm: 0,  blizzard: 42 },
  nw_transition:  { clear: 28, fog: 24, rain: 14, storm: 8,  sandstorm: 0,  blizzard: 26 },
  east_road:      { clear: 28, fog: 12, rain: 18, storm: 20, sandstorm: 22, blizzard: 0 },
  citadel_stairs: { clear: 26, fog: 16, rain: 18, storm: 24, sandstorm: 16, blizzard: 0 },
  citadel:        { clear: 24, fog: 16, rain: 18, storm: 28, sandstorm: 14, blizzard: 0 },
});

const MAX_RIPPLES = 36;
const MAX_RAIN_STREAKS = 112;
const MAX_SNOW_FLAKES = 86;
const MAX_SAND_STREAKS = 56;
const MAX_VALLEY_FOG = 22;

function pickWeightedWeather(basinId, excludeId = null) {
  const table = BIOME_WEATHER_WEIGHTS[basinId] || BIOME_WEATHER_WEIGHTS.plateau;
  let total = 0;
  for (let i = 0; i < WEATHER_IDS.length; i++) {
    const id = WEATHER_IDS[i];
    if (id === excludeId) continue;
    total += table[id] || 0;
  }
  if (total <= 0) return 'clear';
  let r = Math.random() * total;
  for (let i = 0; i < WEATHER_IDS.length; i++) {
    const id = WEATHER_IDS[i];
    if (id === excludeId) continue;
    r -= (table[id] || 0);
    if (r <= 0) return id;
  }
  return 'clear';
}

let _weatherFogStamp = null;
let _weatherBloomStamp = null;
function getWeatherFogStamp() {
  if (_weatherFogStamp) return _weatherFogStamp;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const gctx = c.getContext('2d');
  const g = gctx.createRadialGradient(64, 64, 9, 64, 64, 64);
  g.addColorStop(0, 'rgba(222, 232, 234, 1)');
  g.addColorStop(0.62, 'rgba(210, 224, 228, 0.52)');
  g.addColorStop(1, 'rgba(210, 224, 228, 0)');
  gctx.fillStyle = g; gctx.fillRect(0, 0, 128, 128);
  _weatherFogStamp = c;
  return c;
}
function getWeatherBloomStamp() {
  if (_weatherBloomStamp) return _weatherBloomStamp;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const gctx = c.getContext('2d');
  const g = gctx.createRadialGradient(64, 64, 5, 64, 64, 64);
  g.addColorStop(0, 'rgba(255, 204, 112, 1)');
  g.addColorStop(0.55, 'rgba(240, 166, 76, 0.42)');
  g.addColorStop(1, 'rgba(240, 166, 76, 0)');
  gctx.fillStyle = g; gctx.fillRect(0, 0, 128, 128);
  _weatherBloomStamp = c;
  return c;
}

export function createWeatherSystem({ heightCache, campfires = [], props = [] }) {
  // 局部 Boss 天象控制器：取消全大陆自动天气演替，默认零开销晴朗；后期雨/雷主题 Boss 只需注册局部战区即可激活！
  const motion = createSkyMotion();
  const fighters = [];
  let currentId = 'clear';
  let targetId = 'clear';
  let transitionElapsed = 1;
  let transitionDur = 1.0;
  let manualOverrideId = null; // 仅保留供测试桥接与调试强制切换
  const localZones = new Map(); // id -> { id, x, y, radius, fadeRadius, weatherId, intensity, active }

  // 平滑混合后的实时标量状态
  const weights = { clear: 1, fog: 0, rain: 0, storm: 0, sandstorm: 0, blizzard: 0 };
  let windAngle = Math.PI - 0.18;
  let gustPhase = 0;

  const state = {
    mode: 'local_boss_only',
    activeZoneId: null,
    activeZoneCount: 0,
    currentId: 'clear',
    targetId: 'clear',
    label: WEATHER_SPECS.clear.name,
    glyph: WEATHER_SPECS.clear.glyph,
    transitionProgress: 1,
    weights,
    windDirX: Math.cos(windAngle),
    windDirY: Math.sin(windAngle),
    windSpeed: 0.92,
    wetness: 0,
    fogDensity: 0,
    rainIntensity: 0,
    stormIntensity: 0,
    sandIntensity: 0,
    snowIntensity: 0,
    cloudCover: 0.34,
    visibility: 1.0,
    lightningFlash: 0,
    foreshadowIntensity: 0,
  };

  // 固定对象池：地面雨滴涟漪
  const ripples = [];
  for (let i = 0; i < MAX_RIPPLES; i++) {
    ripples.push({ active: false, x: 0, y: 0, z: 0, life: 0, maxLife: 0.45, maxR: 12 });
  }
  let rippleSpawnAccum = 0;
  let rippleCursor = 0;

  // 固定对象池：雷暴落雷事件（支持飞镖引雷针、持铁盾/石碑敌兵、石柱箭楼优先引雷！）
  const lightning = {
    active: false,
    phase: 'idle', // 'idle' | 'warn' | 'strike'
    x: 0,
    y: 0,
    z: 0,
    targetEnemy: null,
    targetProp: null,
    targetKind: 'ground', // 'rod' | 'metal_enemy' | 'tall_prop' | 'ground'
    timer: 0,
    duration: 1.8,
    cooldown: 5.0,
    distantRumbleCd: 6.0,
    seed: 1,
  };
  // 玄铁飞镖引雷点池（最多 6 处，每枚存活 7.5 s）
  const lightningRods = [];

  function addLightningRod(x, y, enemy = null) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (enemy) {
      enemy.lightningRodTimer = Math.max(enemy.lightningRodTimer || 0, 7.5);
    }
    const z = heightCache.sampleZ(x, y);
    lightningRods.push({ x, y, z, enemy, life: 7.5, maxLife: 7.5 });
    if (lightningRods.length > 6) lightningRods.shift();
    // 若当前处于雷暴且落雷未激活，大幅缩短下次引雷等待（即时兑现战术反馈！）
    if (state.stormIntensity > 0.35 && !lightning.active) {
      lightning.cooldown = Math.min(lightning.cooldown, 0.75);
    }
  }

  // 预筛暖光静态光源（火盆与石灯），用于在雾天晕开柔暖光环
  const fogLights = [];
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (p && (p.type === 'brazier_stand' || p.type === 'stone_lantern' || p.type === 'tea_shed')) {
      fogLights.push({
        x: p.x + (p.type === 'tea_shed' ? -50 : 0),
        y: p.y - (p.type === 'brazier_stand' ? 35 : 49),
        z: p.terrainZ || 0,
        r: p.type === 'tea_shed' ? 104 : (p.type === 'brazier_stand' ? 106 : 87),
      });
    }
  }

  /** 注册局部 Boss 战区天象（供后期雨/雷/雪主题 Boss 挂载，离开战区或停用后自动归零开销！） */
  function registerWeatherZone({
    id,
    x,
    y,
    radius = 640,
    fadeRadius = 260,
    weatherId = 'rain',
    intensity = 1.0,
    active = true,
  } = {}) {
    if (!id || !WEATHER_SPECS[weatherId] || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    localZones.set(String(id), {
      id: String(id),
      x,
      y,
      radius: Math.max(120, radius),
      fadeRadius: Math.max(60, fadeRadius),
      weatherId,
      intensity: clamp(intensity, 0.1, 1.0),
      active: Boolean(active),
    });
    state.activeZoneCount = countActiveZones();
    return true;
  }

  function setWeatherZoneActive(id, active) {
    const z = localZones.get(String(id));
    if (!z) return false;
    z.active = Boolean(active);
    state.activeZoneCount = countActiveZones();
    return true;
  }

  function updateWeatherZone(id, patch = {}) {
    const z = localZones.get(String(id));
    if (!z) return false;
    if (Number.isFinite(patch.x)) z.x = patch.x;
    if (Number.isFinite(patch.y)) z.y = patch.y;
    if (Number.isFinite(patch.radius)) z.radius = Math.max(120, patch.radius);
    if (Number.isFinite(patch.fadeRadius)) z.fadeRadius = Math.max(60, patch.fadeRadius);
    if (patch.weatherId && WEATHER_SPECS[patch.weatherId]) z.weatherId = patch.weatherId;
    if (Number.isFinite(patch.intensity)) z.intensity = clamp(patch.intensity, 0.1, 1.0);
    if (typeof patch.active === 'boolean') z.active = patch.active;
    state.activeZoneCount = countActiveZones();
    return true;
  }

  function unregisterWeatherZone(id) {
    const ok = localZones.delete(String(id));
    state.activeZoneCount = countActiveZones();
    return ok;
  }

  function clearWeatherZones() {
    localZones.clear();
    state.activeZoneCount = 0;
    state.activeZoneId = null;
  }

  function countActiveZones() {
    let cnt = 0;
    for (const z of localZones.values()) if (z.active) cnt += 1;
    return cnt;
  }

  function isDormantClear() {
    return !manualOverrideId
      && state.activeZoneCount === 0
      && currentId === 'clear'
      && targetId === 'clear'
      && weights.clear > 0.995
      && !lightning.active
      && state.lightningFlash <= 0.002
      && lightningRods.length === 0;
  }

  function setWeather(id, { instant = false, transitionSec = 2.4 } = {}) {
    if (!WEATHER_SPECS[id]) return false;
    manualOverrideId = id === 'clear' ? null : id;
    if (instant) {
      currentId = id;
      targetId = id;
      transitionElapsed = 1;
      transitionDur = 1;
      for (let i = 0; i < WEATHER_IDS.length; i++) {
        weights[WEATHER_IDS[i]] = WEATHER_IDS[i] === id ? 1 : 0;
      }
      recomputeBlendedState(0);
      return true;
    }
    if (id === targetId && id === currentId) return true;
    targetId = id;
    transitionElapsed = 0;
    transitionDur = Math.max(0.4, transitionSec);
    return true;
  }

  function reset() {
    manualOverrideId = null;
    state.activeZoneId = null;
    state.activeZoneCount = countActiveZones();
    setWeather('clear', { instant: true });
    lightning.active = false;
    lightning.phase = 'idle';
    lightning.targetEnemy = null;
    lightning.targetProp = null;
    lightning.cooldown = 5.0;
    lightningRods.length = 0;
    state.lightningFlash = 0;
    for (let i = 0; i < ripples.length; i++) ripples[i].active = false;
  }

  function recomputeBlendedState(dt) {
    // 归一化 6 维权重并计算加权标量
    let sum = 0;
    for (let i = 0; i < WEATHER_IDS.length; i++) sum += weights[WEATHER_IDS[i]];
    const inv = sum > 1e-5 ? 1 / sum : 1;

    let windBase = 0;
    let vis = 0;
    let cc = 0;
    let wet = 0;
    let fog = 0;
    let rain = 0;
    let storm = 0;
    let sand = 0;
    let snow = 0;
    let domId = targetId;
    let domW = -1;

    for (let i = 0; i < WEATHER_IDS.length; i++) {
      const id = WEATHER_IDS[i];
      const w = weights[id] * inv;
      weights[id] = w;
      if (w > domW) { domW = w; domId = id; }
      const sp = WEATHER_SPECS[id];
      windBase += sp.windSpeed * w;
      vis += sp.visibility * w;
      cc += sp.cloudCover * w;
      wet += sp.wetness * w;
      fog += sp.fog * w;
      rain += sp.rain * w;
      storm += sp.storm * w;
      sand += sp.sand * w;
      snow += sp.snow * w;
    }

    gustPhase += dt * (0.55 + storm * 0.65 + sand * 0.55 + snow * 0.45);
    const organicWave = 0.86 + Math.sin(gustPhase) * 0.16 + Math.sin(gustPhase * 2.37 + 1.1) * 0.09;
    const preBoost = state.foreshadowIntensity * 0.35;

    state.currentId = domId;
    state.targetId = targetId;
    state.label = WEATHER_SPECS[domId].name;
    state.glyph = WEATHER_SPECS[domId].glyph;
    state.transitionProgress = transitionDur > 0 ? clamp(transitionElapsed / transitionDur, 0, 1) : 1;
    state.windDirX = Math.cos(windAngle);
    state.windDirY = Math.sin(windAngle);
    state.windSpeed = clamp((windBase + preBoost) * organicWave, 0.35, 2.85);
    state.wetness = clamp(wet, 0, 1);
    state.fogDensity = clamp(fog, 0, 1);
    state.rainIntensity = clamp(rain, 0, 1);
    state.stormIntensity = clamp(storm, 0, 1);
    state.sandIntensity = clamp(sand, 0, 1);
    state.snowIntensity = clamp(snow, 0, 1);
    state.cloudCover = clamp(cc + state.foreshadowIntensity * 0.16, 0.15, 0.98);
    state.visibility = clamp(vis, 0.28, 1.0);
  }

  function update(dt, {
    hero,
    enemies = null,
    props = null,
    camX = 0,
    camY = 0,
    viewW = 1280,
    viewH = 720,
    zoom = 1,
    inCave = false,
    paused = false,
    onThunderAudio = null,
    onLightningStrike = null,
  } = {}) {
    if (paused || !Number.isFinite(dt) || dt <= 0 || !hero) return state;

    // 零开销休眠快返：无局部 Boss 天象且无调试覆写时直接 O(1) 返回，0 全局性能负担！
    if (isDormantClear()) {
      state.activeZoneId = null;
      return state;
    }

    // 1. 局部 Boss 战区天象权重计算（离开战区自动平滑归零恢复晴朗）
    if (manualOverrideId) {
      state.activeZoneId = null;
      if (targetId !== currentId || transitionElapsed < transitionDur) {
        transitionElapsed = Math.min(transitionDur, transitionElapsed + dt);
        const rate = Math.min(1, dt * (3.2 / Math.max(0.8, transitionDur)));
        for (let i = 0; i < WEATHER_IDS.length; i++) {
          const id = WEATHER_IDS[i];
          weights[id] = lerp(weights[id], id === targetId ? 1 : 0, rate);
        }
        if (transitionElapsed >= transitionDur) {
          currentId = targetId;
          for (let i = 0; i < WEATHER_IDS.length; i++) {
            weights[WEATHER_IDS[i]] = WEATHER_IDS[i] === targetId ? 1 : 0;
          }
        }
      }
    } else {
      let bestZone = null;
      let bestBlend = 0;
      for (const z of localZones.values()) {
        if (!z.active) continue;
        const d = Math.hypot(hero.x - z.x, hero.y - z.y);
        if (d >= z.radius + z.fadeRadius) continue;
        const b = clamp(1 - Math.max(0, d - z.radius) / z.fadeRadius, 0, 1) * z.intensity;
        if (b > bestBlend) {
          bestBlend = b;
          bestZone = z;
        }
      }
      state.activeZoneId = bestZone ? bestZone.id : null;
      const desiredId = bestZone && bestBlend > 0.02 ? bestZone.weatherId : 'clear';
      const rate = Math.min(1, dt * 2.8);
      for (let i = 0; i < WEATHER_IDS.length; i++) {
        const id = WEATHER_IDS[i];
        let tgt = 0;
        if (id === 'clear') tgt = bestZone ? Math.max(0, 1 - bestBlend) : 1;
        else if (bestZone && id === bestZone.weatherId) tgt = bestBlend;
        weights[id] = lerp(weights[id], tgt, rate);
      }
      targetId = desiredId;
      if (weights.clear > 0.996 && desiredId === 'clear') {
        for (let i = 0; i < WEATHER_IDS.length; i++) {
          weights[WEATHER_IDS[i]] = WEATHER_IDS[i] === 'clear' ? 1 : 0;
        }
        currentId = 'clear';
      } else {
        currentId = desiredId;
      }
    }
    state.foreshadowIntensity = 0;

    recomputeBlendedState(dt);

    // 3. 地面雨滴涟漪对象池步进（仅在骤雨/雷暴期间活跃）
    for (let i = 0; i < ripples.length; i++) {
      const rp = ripples[i];
      if (!rp.active) continue;
      rp.life -= dt;
      if (rp.life <= 0) rp.active = false;
    }
    if (!inCave && state.rainIntensity > 0.14) {
      const halfW = (viewW * 0.5) / Math.max(0.5, zoom);
      const halfH = (viewH * 0.5) / Math.max(0.5, zoom);
      rippleSpawnAccum += dt * (22 + state.rainIntensity * 34 + state.stormIntensity * 18);
      while (rippleSpawnAccum >= 1) {
        rippleSpawnAccum -= 1;
        const rp = ripples[rippleCursor];
        rippleCursor = (rippleCursor + 1) % MAX_RIPPLES;
        const rx = camX + (Math.random() - 0.5) * halfW * 1.9;
        const ry = camY + (Math.random() - 0.5) * halfH * 1.9 + 120;
        const z = heightCache.sampleZIfReady ? heightCache.sampleZIfReady(rx, ry) : heightCache.sampleZ(rx, ry);
        if (z !== null && z <= 2.75 && z >= -0.18) {
          rp.active = true;
          rp.x = rx;
          rp.y = ry;
          rp.z = z;
          rp.maxLife = 0.34 + Math.random() * 0.24;
          rp.life = rp.maxLife;
          rp.maxR = 7 + Math.random() * 7;
        }
      }
    }

    // 3.5 更新玄铁飞镖引雷针寿命
    for (let i = lightningRods.length - 1; i >= 0; i--) {
      const rod = lightningRods[i];
      rod.life -= dt;
      if (rod.enemy && rod.enemy.animState !== 'dead' && !rod.enemy.hiddenMigrated) {
        rod.x = rod.enemy.x;
        rod.y = rod.enemy.y;
        rod.z = rod.enemy.terrainZ ?? heightCache.sampleZ(rod.x, rod.y);
      }
      if (rod.life <= 0) lightningRods.splice(i, 1);
    }

    // 4. 雷暴闪电、金属引雷破盾与远雷调度
    state.lightningFlash = Math.max(0, state.lightningFlash - dt * 2.8);
    state.hasActiveLightningThreat = false;
    if (!inCave && state.stormIntensity > 0.35) {
      lightning.distantRumbleCd -= dt;
      if (lightning.distantRumbleCd <= 0) {
        lightning.distantRumbleCd = 7.5 + Math.random() * 8.5;
        state.lightningFlash = Math.max(state.lightningFlash, 0.22 * state.stormIntensity);
        onThunderAudio?.('thunder_distant', { pan: (Math.random() - 0.5) * 0.9 });
      }

      if (lightning.active) {
        lightning.timer -= dt;
        // 预警前 1.25 秒平滑追踪移动中的金属目标，最后 0.55 秒锁死落点给玩家清晰闪避/引敌窗口！
        if (lightning.phase === 'warn') {
          state.hasActiveLightningThreat = true;
          if (lightning.targetEnemy && lightning.targetEnemy.animState !== 'dead' && !lightning.targetEnemy.hiddenMigrated) {
            lightning.targetEnemy.lightningWarnTimer = Math.max(lightning.targetEnemy.lightningWarnTimer || 0, 0.22);
            if (lightning.timer > 0.55) {
              lightning.x = lightning.targetEnemy.x;
              lightning.y = lightning.targetEnemy.y;
              lightning.z = lightning.targetEnemy.terrainZ ?? heightCache.sampleZ(lightning.x, lightning.y);
            }
          }
          if (lightning.timer <= 0) {
            lightning.phase = 'strike';
            lightning.timer = 0.34;
            lightning.seed = Math.random() * 999;
            state.lightningFlash = 0.72 * state.stormIntensity;
            onThunderAudio?.('thunder_crack', { x: lightning.x });
            onLightningStrike?.({
              x: lightning.x,
              y: lightning.y,
              z: lightning.z,
              targetEnemy: lightning.targetEnemy,
              targetProp: lightning.targetProp,
              targetKind: lightning.targetKind,
            });
            if (lightning.targetKind === 'rod' && lightningRods.length) {
              // 消耗被触发的引雷点
              for (let rIdx = lightningRods.length - 1; rIdx >= 0; rIdx--) {
                if (Math.hypot(lightningRods[rIdx].x - lightning.x, lightningRods[rIdx].y - lightning.y) < 110) {
                  lightningRods.splice(rIdx, 1);
                }
              }
            }
          }
        } else if (lightning.phase === 'strike' && lightning.timer <= 0) {
          lightning.active = false;
          lightning.phase = 'idle';
          lightning.targetEnemy = null;
          lightning.targetProp = null;
          lightning.cooldown = 5.5 + Math.random() * 6.5;
        }
      } else {
        lightning.cooldown -= dt;
        if (lightning.cooldown <= 0) {
          // 优先级 1：视野内玄铁飞镖引雷点 -> 2：重盾/负碑金属敌兵 -> 3：高处完整石柱/箭楼 -> 4：空旷地面
          let picked = null;
          for (let i = lightningRods.length - 1; i >= 0; i--) {
            const rod = lightningRods[i];
            if (Math.hypot(rod.x - hero.x, rod.y - hero.y) <= 720) {
              picked = { x: rod.x, y: rod.y, z: rod.z, enemy: rod.enemy || null, prop: null, kind: 'rod' };
              break;
            }
          }
          if (!picked && Array.isArray(enemies)) {
            let bestMetal = null;
            let bestScore = -1e9;
            for (let i = 0; i < enemies.length; i++) {
              const en = enemies[i];
              if (!en || en.hiddenMigrated || en.animState === 'dead' || en.standDown || en.yielded) continue;
              const isMetal = (en.archetype === 'shieldman' && en.shieldIntact)
                || (en.archetype === 'monolith' && en.steleIntact)
                || (en.archetype === 'yantuo' && en.shieldIntact)
                || (en.lightningRodTimer || 0) > 0;
              if (!isMetal) continue;
              const d = Math.hypot(en.x - hero.x, en.y - hero.y);
              if (d < 85 || d > 660) continue;
              const sc = ((en.lightningRodTimer || 0) > 0 ? 400 : 0) + (en.alertState === 'combat' ? 120 : 0) - d * 0.4;
              if (sc > bestScore) { bestScore = sc; bestMetal = en; }
            }
            if (bestMetal) {
              picked = {
                x: bestMetal.x,
                y: bestMetal.y,
                z: bestMetal.terrainZ ?? heightCache.sampleZ(bestMetal.x, bestMetal.y),
                enemy: bestMetal,
                prop: null,
                kind: 'metal_enemy',
              };
            }
          }
          if (!picked && Array.isArray(props) && Math.random() < 0.65) {
            let bestProp = null;
            let bestDist = 640;
            for (let i = 0; i < props.length; i++) {
              const pr = props[i];
              if (!pr) continue;
              const tall = (pr.type === 'pillar' && (pr.hp == null || pr.hp > 0)) || pr.type === 'watchtower';
              if (!tall) continue;
              const d = Math.hypot(pr.x - hero.x, pr.y - hero.y);
              if (d >= 160 && d < bestDist) { bestDist = d; bestProp = pr; }
            }
            if (bestProp) {
              picked = {
                x: bestProp.x,
                y: bestProp.y,
                z: bestProp.terrainZ ?? heightCache.sampleZ(bestProp.x, bestProp.y),
                enemy: null,
                prop: bestProp,
                kind: 'tall_prop',
              };
            }
          }
          if (!picked) {
            const ang = Math.random() * Math.PI * 2;
            const dist = 250 + Math.random() * 310;
            const lx = clamp(hero.x + Math.cos(ang) * dist, 1500, 30500);
            const ly = clamp(hero.y + Math.sin(ang) * dist * 0.72, 1500, 17500);
            picked = { x: lx, y: ly, z: heightCache.sampleZ(lx, ly), enemy: null, prop: null, kind: 'ground' };
          }
          lightning.active = true;
          lightning.phase = 'warn';
          lightning.x = picked.x;
          lightning.y = picked.y;
          lightning.z = picked.z;
          lightning.targetEnemy = picked.enemy;
          lightning.targetProp = picked.prop;
          lightning.targetKind = picked.kind;
          lightning.duration = picked.kind === 'rod' ? 1.35 : 1.8;
          lightning.timer = lightning.duration;
        }
      }
    } else {
      lightning.active = false;
      lightning.phase = 'idle';
      lightning.targetEnemy = null;
      lightning.targetProp = null;
    }
    state.activeRodCount = lightningRods.length;

    return state;
  }

  /** 地形层绘制：地面雨滴涟漪 + 海拔分层山雾（L0–L1 谷底云雾翻涌，L2+ 孤台俯瞰云海）+ 落雷地面静电预警 */
  function drawGroundWeatherLayer(ctx, { hero, viewRect, time = 0, renderMode = 'normal' }) {
    if (renderMode === 'ink_domain' || !viewRect) return;
    if (state.rainIntensity <= 0.04 && state.fogDensity <= 0.04 && state.stormIntensity <= 0.04 && !lightning.active && lightningRods.length === 0) return;

    ctx.save();
    // 1. 骤雨/雷暴地面雨滴水花涟漪
    if (state.rainIntensity > 0.12) {
      const rA = state.rainIntensity;
      ctx.lineWidth = 1.1;
      for (let i = 0; i < ripples.length; i++) {
        const rp = ripples[i];
        if (!rp.active) continue;
        const sy = rp.y - rp.z * CLIFF_H;
        if (rp.x < viewRect.x1 - 30 || rp.x > viewRect.x2 + 30 || sy < viewRect.y1 - 30 || sy > viewRect.y2 + 30) continue;
        const u = clamp(1 - rp.life / rp.maxLife, 0, 1);
        const rad = 1.5 + u * rp.maxR;
        const a = (1 - u) * 0.34 * rA;
        if (a < 0.02) continue;
        ctx.strokeStyle = `rgba(218, 232, 240, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(rp.x, sy, rad, rad * .42, 0, .12, Math.PI * 1.74);
        if (u < .33) {
          ctx.moveTo(rp.x - 2, sy - 1);
          ctx.lineTo(rp.x - 3, sy - 4 + u * 9);
          ctx.moveTo(rp.x + 1, sy);
          ctx.lineTo(rp.x + 4, sy - 5 + u * 10);
        }
        ctx.stroke();
      }
    }

    // 2. 山雾海拔分层雾团（仅铺展在 z <= 1.25 的低谷与河床，主角站 L2 孤台时雾在脚下翻涌！）
    if (state.fogDensity > 0.08) {
      const fd = state.fogDensity;
      const cell = 640;
      const wind = motion(time, state);
      const driftX = wind.x * .62;
      const driftY = wind.y * .64;
      const gx0 = Math.floor((viewRect.x1 - 240 - driftX) / cell);
      const gx1 = Math.floor((viewRect.x2 + 240 - driftX) / cell);
      const gy0 = Math.floor((viewRect.y1 - 200 - driftY) / cell);
      const gy1 = Math.floor((viewRect.y2 + 420 - driftY) / cell);
      let drawn = 0;

      for (let gy = gy0; gy <= gy1 && drawn < MAX_VALLEY_FOG; gy++) {
        for (let gx = gx0; gx <= gx1 && drawn < MAX_VALLEY_FOG; gx++) {
          const h = Math.sin(gx * 127.1 + gy * 311.7) * 43758.5453;
          const hf = h - Math.floor(h);
          if (hf < 0.35) continue;
          const wx = (gx + 0.25 + hf * 0.5) * cell + driftX;
          const wy = (gy + 0.25 + ((hf * 7.3) % 1) * 0.5) * cell + driftY;
          const z = heightCache.sampleZIfReady ? heightCache.sampleZIfReady(wx, wy) : heightCache.sampleZ(wx, wy);
          if (z === null || z > 1.32) continue; // 非阻塞采样：未就绪片跳过，绝不卡顿主线程！
          const elevWeight = clamp((1.35 - z) / 1.15, 0.25, 1.0);
          const sy = wy - Math.min(1.15, z + 0.22) * CLIFF_H;
          const rx = 240 + hf * 180;
          const ry = 95 + hf * 75;
          if (!Number.isFinite(wx) || !Number.isFinite(sy) || rx < 10) continue;
          const stamp = skyBrush('mist') || getWeatherFogStamp();
          if (stamp) {
            ctx.globalAlpha = .37 * fd * elevWeight;
            ctx.drawImage(stamp, wx - rx, sy - ry, rx * 2, ry * 2);
          }
          drawn += 1;
        }
      }
    }

    // 2.5 雷暴期间激活的玄铁飞镖引雷针微光
    if (state.stormIntensity > 0.25 && lightningRods.length > 0) {
      for (let i = 0; i < lightningRods.length; i++) {
        const rod = lightningRods[i];
        const rsy = rod.y - rod.z * CLIFF_H;
        if (rod.x < viewRect.x1 - 40 || rod.x > viewRect.x2 + 40 || rsy < viewRect.y1 - 40 || rsy > viewRect.y2 + 40) continue;
        const pulse = 0.6 + 0.4 * Math.sin(time * 24 + i * 2.1);
        ctx.strokeStyle = `rgba(176, 214, 255, ${(0.65 * pulse).toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(rod.x - 7, rsy - 14);
        ctx.lineTo(rod.x + 2, rsy - 24);
        ctx.lineTo(rod.x - 2, rsy - 34);
        ctx.stroke();
      }
    }

    // 3. 雷暴地面静电预警环与落雷水墨雷柱
    if (lightning.active) {
      const lsy = lightning.y - lightning.z * CLIFF_H;
      if (lightning.phase === 'warn') {
        const u = clamp(1 - lightning.timer / Math.max(0.1, lightning.duration), 0, 1);
        const pulse = 0.65 + 0.35 * Math.sin(time * 28);
        const rad = lerp(74, 26, u);
        ctx.strokeStyle = `rgba(196, 224, 255, ${(0.35 + u * 0.55 * pulse).toFixed(3)})`;
        ctx.lineWidth = 1.6 + u * 1.4;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.ellipse(lightning.x, lsy, rad, rad * 0.46, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        // 细碎跳动静电弧
        ctx.strokeStyle = `rgba(232, 242, 255, ${(0.55 * pulse).toFixed(3)})`;
        ctx.lineWidth = 1.2;
        for (let k = 0; k < 3; k++) {
          const a = time * 5 + k * 2.1;
          ctx.beginPath();
          ctx.moveTo(lightning.x + Math.cos(a) * rad * 0.6, lsy + Math.sin(a) * rad * 0.25);
          ctx.lineTo(lightning.x + Math.cos(a + 0.4) * rad * 0.2, lsy - 8 - u * 16);
          ctx.stroke();
        }
      } else if (lightning.phase === 'strike') {
        const fade = clamp(lightning.timer / 0.32, 0, 1);
        // 焦灼地环
        if (Number.isFinite(lightning.x) && Number.isFinite(lsy)) {
          const g = ctx.createRadialGradient(lightning.x, lsy, 4, lightning.x, lsy, 86);
          g.addColorStop(0, `rgba(244, 250, 255, ${(0.88 * fade).toFixed(3)})`);
          g.addColorStop(0.45, `rgba(154, 198, 255, ${(0.45 * fade).toFixed(3)})`);
          g.addColorStop(1, 'rgba(154, 198, 255, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(lightning.x, lsy, 86, 38, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        // 折线水墨天雷
        ctx.save();
        ctx.strokeStyle = `rgba(176, 214, 255, ${(0.85 * fade).toFixed(3)})`;
        ctx.lineWidth = 7 * fade + 1;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const drawBolt = () => {
          ctx.beginPath();
          let bx = lightning.x;
          let by = lsy;
          ctx.moveTo(bx, by);
          for (let s = 1; s <= 7; s++) {
            const j = Math.sin(lightning.seed + s * 4.7) * (s < 7 ? 24 : 8);
            bx = lightning.x + j;
            by = lsy - s * 78;
            ctx.lineTo(bx, by);
          }
          ctx.stroke();
        };
        drawBolt();
        ctx.strokeStyle = `rgba(255, 255, 255, ${(0.95 * fade).toFixed(3)})`;
        ctx.lineWidth = 2.6 * fade + 0.5;
        drawBolt();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  /** 屏幕空间后处理：天象色温洗染、海拔感知山雾、暖灯雾晕、雨丝、风沙与飞雪、天空闪电 */
  function drawScreenWeatherOverlay(ctx, {
    focus = 0,
    enemies = [],
    hero,
    litCampfires = null,
    camX = 0,
    camY = 0,
    zoom = 1,
    viewW = 1280,
    viewH = 720,
    time = 0,
    timeId = 'dusk',
    renderMode = 'normal',
  }) {
    if (renderMode === 'ink_domain' || !Number.isFinite(viewW) || !Number.isFinite(viewH) || viewW < 16 || viewH < 16) return;
    const wind = motion(time, state);
    const quiet = 1 - focus * .64;
    const playerX = ((hero?.x ?? camX) - camX) * zoom + viewW * .5;
    const playerY = ((hero?.y ?? camY) - (hero?.terrainZ || 0) * CLIFF_H - 34 - camY) * zoom + viewH * .5;
    // Retain the silhouette and the telegraph of a ranged attacker off centre.
    fighters.length = 0;
    if (focus > .15) {
      for (const e of enemies) {
        if (!e || e.hiddenMigrated || e.animState === 'dead' || e.hp <= 0) continue;
        if (e.alertState !== 'combat' && !e.combat?.activeMove) continue;
        const x = (e.x - camX) * zoom + viewW * .5;
        const y = (e.y - (e.terrainZ || 0) * CLIFF_H - 39 - camY) * zoom + viewH * .5;
        if (x > -80 && x < viewW + 80 && y > -90 && y < viewH + 90) fighters.push(x, y);
      }
    }
    const protectedArea = (x, y) => {
      if (focus <= .15) return false;
      if (inActionArea(x, y, viewW, viewH, playerX, playerY)) return true;
      for (let i = 0; i < fighters.length; i += 2) {
        if (Math.abs(x - fighters[i]) < 84 * zoom && Math.abs(y - fighters[i+1]) < 94 * zoom) return true;
      }
      return false;
    };
    paintAir(ctx, viewW, viewH, timeId, state, wind, focus);
    const night = timeId === 'night';
    const dusk = timeId === 'dusk';
    if (!night && !dusk &&
      state.fogDensity <= 0.04
      && state.rainIntensity <= 0.04
      && state.stormIntensity <= 0.04
      && state.sandIntensity <= 0.04
      && state.snowIntensity <= 0.04
      && state.lightningFlash <= 0.01
    ) return;

    ctx.save();

    // 1. 天象薄染随战斗收淡，灯火在时辰调色之后绘制。
    for (let i = 0; i < WEATHER_IDS.length; i++) {
      const id = WEATHER_IDS[i];
      const w = weights[id];
      const sp = WEATHER_SPECS[id];
      if (w > 0.03 && sp.tintRgb && sp.tintAlpha > 0) {
        const a = sp.tintAlpha * w * quiet * .68 * (timeId === 'night' && id === 'fog' ? 0.55 : 1.0);
        ctx.fillStyle = `rgba(${sp.tintRgb}, ${a.toFixed(3)})`;
        ctx.fillRect(0, 0, viewW, viewH);
      }
    }

    // 2. 山雾全局深度薄纱（随主角海拔自调：谷底雾浓，L2 孤台上方清明、仅屏幕下方留云海气韵）
    if (state.fogDensity > 0.05 && hero) {
      const heroZ = Number.isFinite(hero.terrainZ) ? hero.terrainZ : 1.0;
      const valleyFactor = clamp(1.18 - heroZ * 0.42, 0.32, 1.0);
      const topA = .023 * quiet * state.fogDensity * valleyFactor;
      const botA = .13 * quiet * state.fogDensity * (0.55 + valleyFactor * 0.45);
      const fg = ctx.createLinearGradient(0, 0, 0, viewH);
      fg.addColorStop(0, `rgba(218, 228, 232, ${topA.toFixed(3)})`);
      fg.addColorStop(0.55, `rgba(212, 224, 228, ${(topA * 1.4).toFixed(3)})`);
      fg.addColorStop(1, `rgba(206, 220, 226, ${botA.toFixed(3)})`);
      ctx.fillStyle = fg;
      ctx.fillRect(0, 0, viewW, viewH);

    }

    // Localised lamplight follows projected world props even on clear nights.
    const glow = (night ? .39 : dusk ? .15 : .015) + .16 * state.fogDensity;
    if (glow > .04) {
      const bloom = getWeatherBloomStamp();
      const drawBloom = (wx, wy, wz, rad, fire, seed) => {
        if (!bloom) return;
        const sx = (wx - camX) * zoom + viewW * .5;
        const sy = (wy - wz * CLIFF_H - camY) * zoom + viewH * .5;
        const r = rad * zoom;
        if (!Number.isFinite(sx + sy + r) || r < 4 || sx < -r || sx > viewW + r || sy < -r || sy > viewH + r) return;
        const flicker = .96 + .04 * Math.sin(wind.age * 6.5 + seed);
        ctx.globalAlpha = glow * flicker * (protectedArea(sx,sy) ? .19 : 1 - focus * .55);
        ctx.drawImage(bloom, sx - r, sy - r * .68, r * 2, r * 1.36);
        ctx.drawImage(bloom, sx - r * .15, sy - r * .16, r * .30, r * .32);
        if (!fire || focus > .2) return;
        ctx.fillStyle = '#ffca6a';
        ctx.globalAlpha = night ? .96 : .72;
        ctx.beginPath();
        for (let k = 0; k < 7; k++) {
          const t = (wind.age * (.44 + k * .022) + k * .417) % 1;
          const x = sx + (Math.sin(seed + k * 2 + t * 5) * (4 + t * 10) + state.windDirX * t * 30) * zoom;
          const y = sy - t * zoom * (60 + k * 7);
          const size = Math.sin(t * Math.PI) * 1.45 * zoom;
          ctx.moveTo(x - size, y);
          ctx.lineTo(x + size, y);
          ctx.lineTo(x + size * state.windDirX, y - size * 3);
        }
        ctx.fill();
      };
      for (const c of campfires) {
        if (litCampfires && !litCampfires.has(c.id)) continue;
        if (Math.abs(c.x - camX) < 1500 && Math.abs(c.y - camY) < 1100)
          drawBloom(c.x, c.y - 15, c.terrainZ || 0, 152, true, c.x);
      }
      for (const fl of fogLights) {
        if (Math.abs(fl.x - camX) < 1400 && Math.abs(fl.y - camY) < 1000)
          drawBloom(fl.x, fl.y, fl.z, fl.r * .82, false, fl.y);
      }
      ctx.globalAlpha = 1;
    }

    // 3. 骤雨 / 雷暴斜掠雨丝（角度实时响应动态风向向量！）
    if (state.rainIntensity > 0.06) {
      const rInt = state.rainIntensity;
      const count = Math.round(MAX_RAIN_STREAKS * clamp(rInt * (0.75 + state.stormIntensity * 0.35), 0.15, 1));
      const slantX = state.windDirX * (14 + state.windSpeed * 12);
      const dropY = 34 + state.stormIntensity * 14;
      const drift = wind.x * 6.65;

      for (let layer = 0; layer < 2; layer++) {
        ctx.globalAlpha = rInt * (layer ? .55 : .31) * (1 - focus * .32);
        ctx.fillStyle = night ? '#c2e0ff' : '#effaff';
        ctx.beginPath();
        for (let i = layer; i < count; i += 2) {
          const px = ((i * 197.3 + (i * i % 83) * 1.41 + drift * (.85 + (i % 5) * .1)) % (viewW + 160) + viewW + 160) % (viewW + 160) - 80;
          const py = (i * 113.7 + (i * i % 59) + wind.fall * (.78 + (i % 7) * .07)) % (viewH + 120) - 60;
          const scale = (layer ? .94 : .48) + (i % 3) * .14;
          const x = px + slantX * scale, y = py + dropY * scale;
          if (protectedArea(x, y)) continue;
          const r = layer ? 1.12 : .69;
          ctx.moveTo(px, py);
          ctx.lineTo(x + r, y);
          ctx.lineTo(x - r, y);
        }
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // 4. 风沙漫卷（赤黄沙幕 + 劲风沙丝）
    if (state.sandIntensity > 0.06) {
      const sInt = state.sandIntensity;
      const count = Math.round(MAX_SAND_STREAKS * sInt);
      const tx = wind.x * 11.8;
      const ty = wind.age * 42 + wind.y * 1.75;

      // 底部滚滚低空沙雾
      const sg = ctx.createLinearGradient(0, viewH * 0.45, 0, viewH);
      sg.addColorStop(0, 'rgba(196, 148, 92, 0)');
      sg.addColorStop(1, `rgba(186, 134, 78, ${(0.18 * quiet * sInt).toFixed(3)})`);
      ctx.fillStyle = sg;
      ctx.fillRect(0, viewH * 0.45, viewW, viewH * 0.55);

      ctx.strokeStyle = `rgba(232, 186, 126, ${(.52 * sInt * (1 - focus * .32)).toFixed(3)})`;
      ctx.lineWidth = 1.45;
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const px = ((i * 223.1 + tx * (0.78 + (i % 4) * 0.12)) % (viewW + 200) + (viewW + 200)) % (viewW + 200) - 100;
        const py = ((i * 91.7 + ty + Math.sin(wind.age * 2.2 + i) * 18) % (viewH + 80) + (viewH + 80)) % (viewH + 80) - 40;
        const dx = state.windDirX * (33 + (i % 5) * 17);
        if (protectedArea(px + dx * .5, py)) continue;
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo(px + dx * .5, py + 8 * Math.sin(i + wind.age), px + dx, py + state.windDirY * 10);
        ctx.moveTo(px - 4, py + 3);
        ctx.lineTo(px - 6, py + 3);
      }
      ctx.stroke();
    }

    // 5. 飞雪 / 暴雪（全合批：1 次风丝 stroke + 2 档雪片 fill，替代百次独立提交！）
    if (state.snowIntensity > 0.06) {
      const snInt = state.snowIntensity;
      const count = Math.round(MAX_SNOW_FLAKES * snInt);
      const tx = wind.x * 6.32;
      const ty = wind.snow;
      const showStreaks = state.windSpeed > 1.35;
      const streakLen = 28 + state.windSpeed * 24;
      const spanW = viewW + 160;
      const spanH = viewH + 80;

      if (showStreaks) {
        ctx.strokeStyle = `rgba(232, 244, 252, ${(0.28 * snInt).toFixed(3)})`;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        for (let i = 0; i < count; i += 3) {
          const layer = 0.7 + (i % 4) * 0.22;
          const px = ((i * 181.3 + tx * layer) % spanW + spanW) % spanW - 80;
          const py = ((i * 103.9 + ty * layer + Math.sin(wind.age * 1.9 + i) * 14) % spanH + spanH) % spanH - 40;
          if (protectedArea(px, py)) continue;
          ctx.moveTo(px, py);
          ctx.quadraticCurveTo(px + state.windDirX * streakLen * .5, py + Math.sin(wind.age + i) * 7, px + state.windDirX * streakLen, py + 8);
        }
        ctx.stroke();
      }

      // 近景/远景两层合批雪片
      for (let tier = 0; tier < 2; tier++) {
        ctx.fillStyle = `rgba(244, 250, 255, ${((tier === 0 ? 0.50 : 0.72) * snInt).toFixed(3)})`;
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
          if (showStreaks && i % 3 === 0) continue;
          if ((i & 1) !== tier) continue;
          const layer = 0.7 + (i % 4) * 0.22;
          const px = ((i * 181.3 + tx * layer) % spanW + spanW) % spanW - 80;
          const py = ((i * 103.9 + ty * layer + Math.sin(wind.age * 1.9 + i) * 14) % spanH + spanH) % spanH - 40;
          if (protectedArea(px, py)) continue;
          const r = (.95 + (i % 3) * .79) * layer;
          const tilt = Math.sin(i + wind.age * 2) * .95;
          ctx.moveTo(px + r, py);
          ctx.ellipse(px, py, r, r * (.44 + .42 * Math.abs(tilt)), tilt, 0, Math.PI * 2);
        }
        ctx.fill();
      }
    }

    // 6. 雷暴天空瞬间闪电泛白（柔和克制，不刺眼）
    if (state.lightningFlash > 0.01) {
      ctx.fillStyle = `rgba(224, 238, 255, ${(state.lightningFlash * .18 * quiet).toFixed(3)})`;
      ctx.fillRect(0, 0, viewW, viewH);
    }

    ctx.restore();
  }

  return {
    getState: () => state,
    setWeather,
    registerWeatherZone,
    setWeatherZoneActive,
    updateWeatherZone,
    unregisterWeatherZone,
    clearWeatherZones,
    getWeatherZones: () => Array.from(localZones.values()),
    addLightningRod,
    reset,
    update,
    drawGroundWeatherLayer,
    drawScreenWeatherOverlay,
  };
}
