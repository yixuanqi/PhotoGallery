// 阶段一 · 《旷野之息》式水墨自然生机层（零离屏分配、固定对象池、全有限值守卫）
// 包含五大轻量化自然细节：
// 1) 动态流云投影：缓慢扫过山川与屋瓦的大尺度水墨云影；
// 2) 风动草浪与踏草分开：按流域着色的确定性草海，随全局风波起伏，角色走过平滑向两侧分开；
// 3) 绝壁飞鹤/孤雁群：高空滑翔的 V 字水墨鸟群与地面淡影；
// 4) 交互式地面生灵（白鹭 / 山雀 / 雪兔）：疾跑经过受惊振翅或跃逃，按 Z 静步或观景静坐可悄然近观；
// 5) 暮夜流萤与飘落草叶/松针：烘托林野与水畔呼吸感。

import { createSkyMotion, skyBrush } from '../render/inkSky.js';
import { clamp } from '../core/math.js';
import { CLIFF_H, MAX_WALKABLE_SLOPE, resolveBasinAtPoint, WORLD_H, WORLD_W } from '../terrain/continentSpec.js';

const NUM_SKY_BIRDS = 16;
const NUM_WILDLIFE = 12;
const NUM_FIREFLIES = 34;
const NUM_WIND_LEAVES = 24;
const GRASS_CELL = 116;

function hash2(ix, iy, salt = 0) {
  const n = Math.sin(ix * 127.1 + iy * 311.7 + salt * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

/** 单一真源水墨生灵绘制（山雀 / 白鹭 / 雪兔），供大世界与「万物墨录」图鉴共同调用 */
export function drawWildlifeCreatureInk(ctx, kind, {
  faceSign = 1,
  state = 'idle',
  animPhase = 0,
  silhouetteOnly = false,
} = {}) {
  const sil = Boolean(silhouetteOnly);
  ctx.save();
  ctx.scale(faceSign >= 0 ? 1 : -1, 1);
  if (kind === 'egret') {
    if (state !== 'flee') {
      ctx.strokeStyle = 'rgba(46, 38, 30, 0.78)'; ctx.lineWidth = 1.05;
      ctx.beginPath(); ctx.moveTo(-1.5, -1); ctx.lineTo(-2.5, -11); ctx.moveTo(2, -1); ctx.lineTo(1.5, -11); ctx.stroke();
    }
    ctx.fillStyle = sil ? '#110f0d' : '#f4f0e6';
    ctx.strokeStyle = 'rgba(32, 26, 20, 0.68)'; ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(-10, -11);
    ctx.quadraticCurveTo(-2, -18, 7, -14);
    ctx.quadraticCurveTo(2, -9, -10, -11);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = sil ? '#110f0d' : '#f0ece2'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(5.5, -14.5); ctx.bezierCurveTo(9, -18, 7, -23, 9.5, -25.5); ctx.stroke();
    ctx.strokeStyle = 'rgba(32, 26, 20, 0.55)'; ctx.lineWidth = 0.85;
    ctx.beginPath(); ctx.moveTo(5.5, -14.5); ctx.bezierCurveTo(9, -18, 7, -23, 9.5, -25.5); ctx.stroke();
    ctx.fillStyle = sil ? '#110f0d' : '#f4f0e6';
    ctx.beginPath(); ctx.arc(9.5, -25.5, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(38, 32, 26, 0.62)'; ctx.lineWidth = 0.85;
    ctx.beginPath(); ctx.moveTo(8, -26.5); ctx.quadraticCurveTo(4, -28, 2, -26); ctx.stroke();
    ctx.strokeStyle = sil ? '#110f0d' : '#b88238'; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(11.5, -25.5); ctx.lineTo(17.5, -24.5); ctx.stroke();
    if (state === 'flee') {
      const fl = Math.sin(animPhase) * 12;
      ctx.fillStyle = sil ? '#110f0d' : '#f0ece2';
      ctx.beginPath();
      ctx.moveTo(1, -14);
      ctx.quadraticCurveTo(-8, -20 - fl, -19, -13 - fl);
      ctx.quadraticCurveTo(-8, -14 - fl * 0.6, -2, -12);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#26201a';
      ctx.beginPath(); ctx.moveTo(-13, -15 - fl * 0.85); ctx.lineTo(-19.5, -13 - fl); ctx.lineTo(-14, -12.5 - fl * 0.72); ctx.closePath(); ctx.fill();
    }
  } else if (kind === 'hare') {
    const hopLift = state === 'flee' ? Math.abs(Math.sin(animPhase * 1.4)) * 5 : 0;
    ctx.translate(0, -hopLift);
    ctx.fillStyle = sil ? '#110f0d' : '#edf2f5';
    ctx.strokeStyle = 'rgba(42, 48, 54, 0.58)'; ctx.lineWidth = 0.95;
    ctx.beginPath(); ctx.ellipse(-0.5, -5.2, 6.2, 4.4, -0.08, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(4.8, -8.0, 2.9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(3.2, -13.6, 1.15, 3.8, -0.28, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(5.2, -13.2, 1.05, 3.4, 0.08, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (kind === 'frog') {
    const hopLift = state === 'flee'
      ? Math.abs(Math.sin(animPhase * 1.5)) * 10
      : (Math.sin(animPhase * 0.7) > 0.85 ? 2.8 : 0);
    ctx.translate(0, -hopLift);
    ctx.strokeStyle = sil ? '#110f0d' : 'rgba(20, 48, 34, 0.78)';
    ctx.lineWidth = 1.15;
    ctx.fillStyle = sil ? '#110f0d' : '#266b46';
    ctx.beginPath();
    ctx.ellipse(-4.2, -3.2 + (hopLift > 3 ? 2.5 : 0), 4.2, 2.5, hopLift > 3 ? -0.55 : 0.25, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = sil ? '#110f0d' : '#3a945f';
    ctx.beginPath(); ctx.ellipse(0.5, -5.4, 6.4, 4.0, -0.18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (!sil) {
      ctx.fillStyle = '#dce6a2';
      ctx.beginPath(); ctx.ellipse(2.4, -3.6, 3.8, 2.0, -0.1, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(166, 224, 152, 0.65)';
      ctx.lineWidth = 1.0;
      ctx.beginPath(); ctx.moveTo(-2.5, -7.2); ctx.quadraticCurveTo(1.5, -8.5, 4.8, -6.5); ctx.stroke();
    }
    ctx.fillStyle = sil ? '#110f0d' : '#225e3c';
    ctx.beginPath(); ctx.arc(4.8, -8.6, 2.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (!sil) {
      ctx.fillStyle = '#f8e67a';
      ctx.beginPath(); ctx.arc(5.4, -8.9, 1.05, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#141812';
      ctx.beginPath(); ctx.arc(5.7, -8.9, 0.48, 0, Math.PI * 2); ctx.fill();
    }
  } else if (kind === 'butterfly') {
    // Phase E1-R1 苍翠雨林「林间墨蝶」：墨青双翅 + 翡翠眼斑，轻盈翩跹于巨蕨与睡莲之间
    const flutter = Math.sin(animPhase * 2.8);
    const hoverY = -18 + Math.sin(animPhase * 1.1) * 5;
    const wingOpen = 0.35 + Math.abs(flutter) * 0.65;
    ctx.translate(0, hoverY);
    ctx.fillStyle = sil ? '#110f0d' : '#1b3634';
    ctx.strokeStyle = sil ? '#110f0d' : '#10201e';
    ctx.lineWidth = 0.85;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(side * 6 * wingOpen, -9 * wingOpen, side * 11 * wingOpen, -3 * wingOpen);
      ctx.quadraticCurveTo(side * 8 * wingOpen, 4 * wingOpen, 0, 2);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      if (!sil) {
        ctx.fillStyle = '#6cf0c8';
        ctx.beginPath(); ctx.arc(side * 5.8 * wingOpen, -2.2 * wingOpen, 2.0 * wingOpen, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1b3634';
      }
    }
    ctx.fillStyle = '#141818';
    ctx.beginPath(); ctx.ellipse(0, 0, 1.1, 4.2, 0, 0, Math.PI * 2); ctx.fill();
  } else {
    const peck = (state === 'idle' && Math.sin(animPhase * 0.9) > 0.72) ? 0.35 : 0;
    ctx.rotate(peck);
    if (state !== 'flee') {
      ctx.strokeStyle = 'rgba(44, 34, 24, 0.65)'; ctx.lineWidth = 0.85;
      ctx.beginPath(); ctx.moveTo(-1, -0.5); ctx.lineTo(-1.5, -3.5); ctx.moveTo(1.2, -0.5); ctx.lineTo(0.8, -3.5); ctx.stroke();
    }
    ctx.fillStyle = sil ? '#110f0d' : '#3a3028';
    ctx.beginPath();
    ctx.moveTo(-3.5, -4.5); ctx.lineTo(-8.8, -6.4); ctx.lineTo(-8.0, -4.4); ctx.lineTo(-3.5, -3.5);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = sil ? '#110f0d' : '#584a3c';
    ctx.beginPath(); ctx.ellipse(0, -4.8, 4.6, 3.1, -0.18, 0, Math.PI * 2); ctx.fill();
    if (!sil) {
      ctx.fillStyle = '#d9ccb2';
      ctx.beginPath(); ctx.ellipse(0.8, -3.8, 3.2, 1.8, -0.1, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = sil ? '#110f0d' : '#2d241d';
    ctx.beginPath(); ctx.arc(3.8, -7.2, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(5.6, -7.4); ctx.lineTo(8.0, -6.9); ctx.lineTo(5.6, -6.2); ctx.closePath(); ctx.fill();
    if (state === 'flee') {
      const fl = Math.sin(animPhase * 1.35) * 7.5;
      ctx.fillStyle = sil ? '#110f0d' : '#382e26';
      ctx.beginPath();
      ctx.moveTo(1.2, -5.5);
      ctx.quadraticCurveTo(-3.5, -10.5 - fl, -8.5, -7.5 - fl);
      ctx.quadraticCurveTo(-3.2, -6.2 - fl * 0.5, -0.8, -4.5);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(2.0, -5.8);
      ctx.quadraticCurveTo(5.5, -9.8 + fl * 0.65, 9.5, -7.0 + fl * 0.65);
      ctx.quadraticCurveTo(5.2, -5.5 + fl * 0.35, 1.5, -4.8);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}

export function createLivingNatureSystem({ heightCache }) {
  // 1. 高空飞鸟群（固定 16 只，分 4 组小群沿风缓行）
  const skyBirds = [];
  for (let i = 0; i < NUM_SKY_BIRDS; i++) {
    const flockId = Math.floor(i / 4);
    const rank = i % 4;
    skyBirds.push({
      flockId,
      rank,
      x: 9200 + flockId * 420 + rank * 34,
      y: 9200 + flockId * 280 + (rank % 2 === 0 ? -1 : 1) * rank * 16,
      vx: -48 - flockId * 9,
      vy: 14 + (flockId % 2 === 0 ? -8 : 10),
      altitude: 165 + (flockId % 3) * 48,
      wingPhase: i * 1.37,
      scale: 0.78 + (flockId % 3) * 0.14,
    });
  }

  // 2. 交互式地面生灵（白鹭 / 山雀 / 雪兔，围绕玩家视野动态循环补位）
  const wildlife = [];
  for (let i = 0; i < NUM_WILDLIFE; i++) {
    wildlife.push({
      active: false,
      kind: 'sparrow', // 'sparrow' | 'egret' | 'hare'
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      airZ: 0,
      vz: 0,
      state: 'idle', // 'idle' | 'hop' | 'flee'
      timer: 1 + (i % 4),
      face: i % 2 === 0 ? 1 : -1,
      animPhase: i * 2.1,
    });
  }

  // 3. 流萤与飘叶固定对象池
  const fireflies = [];
  for (let i = 0; i < NUM_FIREFLIES; i++) {
    fireflies.push({
      x: 9600 + ((i * 257) % 1400) - 700,
      y: 9600 + ((i * 193) % 1000) - 500,
      phase: i * 1.91,
      speed: 14 + (i % 5) * 4,
      r: 1.5 + (i % 3) * 0.65,
    });
  }

  const leaves = [];
  for (let i = 0; i < NUM_WIND_LEAVES; i++) {
    leaves.push({
      x: 9600 + ((i * 311) % 1600) - 800,
      y: 9600 + ((i * 211) % 1100) - 550,
      z: 18 + (i % 5) * 16,
      rot: i * 0.9,
      vrot: (i % 2 === 0 ? 1 : -1) * (1.4 + (i % 4) * 0.5),
      size: 3.2 + (i % 3) * 1.1,
      seed: i * 7.3,
    });
  }

  // 踏草惊叶冷却 & 预烘柔和流云圆盘（零逐帧 createRadialGradient 分配！）
  let grassKickCd = 0;
  let flushSoundCd = 0;
  const cloudMotion = createSkyMotion();
  const cloudStamps = Object.create(null);
  const grassBucketsA = new Map();
  const grassBucketsB = new Map();

  function getCloudStamp(rgb) {
    if (cloudStamps[rgb]) return cloudStamps[rgb];
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const gctx = c.getContext('2d');
    const g = gctx.createRadialGradient(64, 64, 9, 64, 64, 64);
    g.addColorStop(0, `rgba(${rgb}, 1)`);
    g.addColorStop(0.58, `rgba(${rgb}, 0.52)`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    gctx.fillStyle = g;
    gctx.fillRect(0, 0, 128, 128);
    cloudStamps[rgb] = c;
    return c;
  }

  function respawnWildlifeCritter(w, hero, idx, time) {
    // 在玩家周围 460..980 px 环带挑选一处平坦合法地形
    const baseAng = hash2(Math.floor(hero.x * 0.01) + idx, Math.floor(time * 2), idx + 11) * Math.PI * 2;
    for (let attempt = 0; attempt < 6; attempt++) {
      const a = baseAng + attempt * 1.05;
      const dist = 480 + hash2(idx + attempt, Math.floor(hero.y * 0.01), 37) * 460;
      const cx = clamp(hero.x + Math.cos(a) * dist, 1600, WORLD_W - 1600);
      const cy = clamp(hero.y + Math.sin(a) * dist, 1600, WORLD_H - 1600);
      const sl = heightCache.sampleSlopeIfReady ? heightCache.sampleSlopeIfReady(cx, cy) : heightCache.sampleSlope(cx, cy);
      if (sl === null) continue;
      const z = heightCache.sampleZIfReady ? heightCache.sampleZIfReady(cx, cy) : heightCache.sampleZ(cx, cy);
      if (z === null || sl > MAX_WALKABLE_SLOPE || z > 2.65 || z < -1.65) continue;
      const basin = resolveBasinAtPoint(cx, cy);
      let kind = 'sparrow';
      if (basin.id === 'rainforest' || basin.id === 'marsh_pass') {
        kind = idx % 3 === 0 ? 'butterfly' : (idx % 3 === 1 ? 'frog' : 'egret');
      }
      else if (basin.id === 'north_snow' || basin.id === 'ne_transition') kind = 'hare';
      else if (basin.id === 'south_river' || basin.id === 'sw_transition' || z < 0.25) kind = 'egret';
      w.active = true;
      w.kind = kind;
      w.x = cx;
      w.y = cy;
      w.z = z;
      w.vx = 0;
      w.vy = 0;
      w.airZ = 0;
      w.vz = 0;
      w.state = 'idle';
      w.timer = 1.2 + hash2(idx, attempt, 91) * 3.0;
      w.face = hash2(idx, attempt, 53) < 0.5 ? -1 : 1;
      return;
    }
    w.active = false;
  }

  function update(dt, { hero, camX, camY, viewW, viewH, zoom = 1, time = 0, windGust = 1.0, weatherState = null, onFlutter = null }) {
    if (!hero || !Number.isFinite(dt) || dt <= 0) return;
    const halfW = (viewW * 0.5) / Math.max(0.5, zoom) + 460;
    const halfH = (viewH * 0.5) / Math.max(0.5, zoom) + 380;
    grassKickCd = Math.max(0, grassKickCd - dt);
    flushSoundCd = Math.max(0, flushSoundCd - dt);

    // 1. 高空飞鸟环绕视口平滑滑翔
    const windMul = clamp(0.85 + windGust * 0.28, 0.7, 2.2);
    for (let i = 0; i < skyBirds.length; i++) {
      const b = skyBirds[i];
      b.x += b.vx * windMul * dt;
      b.y += b.vy * dt;
      b.wingPhase += dt * (4.6 + (b.flockId % 2) * 0.8);
      if (b.x < camX - halfW - 120) b.x = camX + halfW + 60 + (i % 4) * 28;
      else if (b.x > camX + halfW + 180) b.x = camX - halfW - 40;
      if (b.y < camY - halfH - 120) b.y = camY + halfH + 40;
      else if (b.y > camY + halfH + 140) b.y = camY - halfH - 40;
    }

    // 2. 地面交互生灵（惊飞 / 静步观赏）
    const heroNoisy = Boolean(
      hero.animState === 'run'
      || hero.dashTimer > 0
      || (hero.combat && hero.combat.activeMove),
    );
    const heroQuiet = Boolean(hero.crouching || hero.scenicResting);
    const harshWeather = Boolean(weatherState && (weatherState.stormIntensity > 0.45 || weatherState.sandIntensity > 0.55 || weatherState.snowIntensity > 0.65));
    const startleDist = harshWeather ? 420 : (heroNoisy ? 225 : (heroQuiet ? 42 : 120));

    for (let i = 0; i < wildlife.length; i++) {
      const w = wildlife[i];
      if (!w.active || Math.hypot(w.x - hero.x, w.y - hero.y) > 1250 || w.airZ > 360) {
        respawnWildlifeCritter(w, hero, i, time);
        continue;
      }
      w.animPhase += dt * (w.state === 'flee' ? 14 : 4.2);
      const dx = w.x - hero.x;
      const dy = w.y - hero.y;
      const d = Math.hypot(dx, dy);

      if (w.state !== 'flee' && d < startleDist) {
        w.state = 'flee';
        const ang = Math.atan2(dy, dx) + (hash2(i, Math.floor(time), 19) - 0.5) * 0.65;
        const isGroundHopper = w.kind === 'hare' || w.kind === 'frog';
        const spd = w.kind === 'frog' ? 185 : (w.kind === 'hare' ? 235 : (w.kind === 'egret' ? 185 : 225));
        w.vx = Math.cos(ang) * spd;
        w.vy = Math.sin(ang) * spd * 0.72;
        w.vz = isGroundHopper ? 0 : (115 + (i % 3) * 22);
        w.face = w.vx >= 0 ? 1 : -1;
        if (!isGroundHopper && flushSoundCd <= 0) {
          flushSoundCd = 0.75;
          onFlutter?.(w.x);
        }
      }

      if (w.state === 'flee') {
        w.x += w.vx * dt;
        w.y += w.vy * dt;
        if (w.kind !== 'hare' && w.kind !== 'frog') {
          w.airZ += w.vz * dt;
          w.vz = Math.min(185, w.vz + 42 * dt);
        } else {
          const nz = heightCache.sampleZIfReady ? heightCache.sampleZIfReady(w.x, w.y) : heightCache.sampleZ(w.x, w.y);
          if (nz !== null) w.z = nz;
          w.airZ = Math.abs(Math.sin(w.animPhase * (w.kind === 'frog' ? 1.4 : 1.1))) * (w.kind === 'frog' ? 16 : 12);
        }
      } else {
        w.timer -= dt;
        if (w.timer <= 0) {
          if (w.state === 'idle') {
            w.state = 'hop';
            w.timer = 0.55 + hash2(i, Math.floor(time * 3), 29) * 0.55;
            const hopAng = hash2(i, Math.floor(time * 5), 41) * Math.PI * 2;
            const hopSpd = w.kind === 'egret' ? 28 : 42;
            w.vx = Math.cos(hopAng) * hopSpd;
            w.vy = Math.sin(hopAng) * hopSpd * 0.65;
            w.face = w.vx >= 0 ? 1 : -1;
          } else {
            w.state = 'idle';
            w.vx = 0;
            w.vy = 0;
            w.timer = 1.6 + hash2(i, Math.floor(time * 2), 67) * 2.8;
          }
        }
        if (w.state === 'hop') {
          const nx = w.x + w.vx * dt;
          const ny = w.y + w.vy * dt;
          const nSl = heightCache.sampleSlopeIfReady ? heightCache.sampleSlopeIfReady(nx, ny) : heightCache.sampleSlope(nx, ny);
          const nZ = nSl !== null ? (heightCache.sampleZIfReady ? heightCache.sampleZIfReady(nx, ny) : heightCache.sampleZ(nx, ny)) : null;
          if (nSl !== null && nZ !== null && nSl <= MAX_WALKABLE_SLOPE) {
            w.x = nx;
            w.y = ny;
            w.z = nZ;
          } else {
            w.state = 'idle';
            w.vx = 0;
            w.vy = 0;
          }
        }
      }
    }

    // 3. 流萤与飘叶环绕视口轻缓漂移
    for (let i = 0; i < fireflies.length; i++) {
      const f = fireflies[i];
      f.phase += dt * 1.8;
      f.x += Math.cos(f.phase * 0.7 + i) * f.speed * dt;
      f.y += Math.sin(f.phase * 0.9 + i * 1.3) * f.speed * 0.65 * dt;
      if (f.x < camX - halfW) f.x += halfW * 2;
      else if (f.x > camX + halfW) f.x -= halfW * 2;
      if (f.y < camY - halfH) f.y += halfH * 2;
      else if (f.y > camY + halfH) f.y -= halfH * 2;
    }

    const wDirX = weatherState ? weatherState.windDirX : -1;
    const wDirY = weatherState ? weatherState.windDirY : 0.15;
    for (let i = 0; i < leaves.length; i++) {
      const lf = leaves[i];
      const lSpd = 34 + windGust * 38 + (i % 4) * 9;
      lf.x += wDirX * lSpd * dt;
      lf.y += (wDirY * lSpd * 0.45 + 10 + Math.sin(time * 2.1 + lf.seed) * 14) * dt;
      lf.rot += lf.vrot * dt;
      if (lf.x < camX - halfW) lf.x = camX + halfW - 10;
      else if (lf.x > camX + halfW) lf.x = camX - halfW + 10;
      if (lf.y < camY - halfH) lf.y = camY + halfH - 10;
      else if (lf.y > camY + halfH) lf.y = camY - halfH + 10;
    }

    // 主角踏过草丛时偶发顺风惊起 1 片飘叶（复用叶子池，零分配）
    if (grassKickCd <= 0 && Math.hypot(hero.vx || 0, hero.vy || 0) > 130) {
      grassKickCd = 0.42;
      const pick = leaves[Math.floor(time * 7) % leaves.length];
      pick.x = hero.x + (Math.random() - 0.5) * 26;
      pick.y = hero.y - (hero.terrainZ || 0) * CLIFF_H - 10;
      pick.rot = Math.random() * Math.PI;
    }
  }

  /** 绘制大尺度随风漂移的水墨流云地面投影（叠于地形层之上、角色层之下） */
  function drawCloudShadowsLayer(ctx, { camX, camY, viewW, viewH, zoom = 1, time = 0, timeId = 'dusk', windGust = 1.0, weatherState = null, renderMode = 'normal' }) {
    if (renderMode === 'ink_domain' || !Number.isFinite(camX) || !Number.isFinite(camY)) return;
    const halfW = (viewW * 0.5) / Math.max(0.45, zoom) + 540;
    const halfH = (viewH * 0.5) / Math.max(0.45, zoom) + 420;
    const CELL = 1280;
    const wind = cloudMotion(time, weatherState);
    const driftX = wind.x;
    const driftY = wind.y;

    const gx0 = Math.floor((camX - halfW - driftX) / CELL);
    const gx1 = Math.floor((camX + halfW - driftX) / CELL);
    const gy0 = Math.floor((camY - halfH - driftY) / CELL);
    const gy1 = Math.floor((camY + halfH - driftY) / CELL);

    const coverBoost = weatherState ? (0.75 + weatherState.cloudCover * 0.65) : 1.0;
    const baseAlpha = (timeId === 'night' ? 0.085 : (timeId === 'wind' ? 0.115 : 0.095)) * coverBoost;
    const rgb = timeId === 'night' ? '14, 18, 28' : (timeId === 'wind' ? '26, 32, 38' : '38, 28, 22');

    ctx.save();
    for (let gy = gy0; gy <= gy1; gy++) {
      for (let gx = gx0; gx <= gx1; gx++) {
        const h1 = hash2(gx, gy, 101);
        if (h1 < 0.34) continue; // 约 66% 网格出现流云投影，保留大片明媚阳光空隙
        const h2 = hash2(gx, gy, 211);
        const h3 = hash2(gx, gy, 307);
        const cx = (gx + 0.2 + h2 * 0.6) * CELL + driftX;
        const cy = (gy + 0.2 + h3 * 0.6) * CELL + driftY;
        const rx = 280 + h1 * 290;
        const ry = 120 + h2 * 130;
        if (!Number.isFinite(cx) || !Number.isFinite(cy) || rx <= 10 || ry <= 10) continue;

        const stamp = skyBrush('cloud') || getCloudStamp(rgb);
        if (stamp) {
          ctx.globalAlpha = baseAlpha * 1.43;
          ctx.drawImage(stamp, cx - rx, cy - ry, rx * 2, ry * 2);
        }
      }
    }
    ctx.restore();
  }

  /** 绘制世界坐标确定性「风动草浪」（随全局风波涟漪伏倒，主角走过向两侧平滑分开！） */
  function drawAmbientGrassWaves(ctx, { hero, viewRect, time = 0, windGust = 1.0, weatherState = null, renderMode = 'normal' }) {
    if (renderMode === 'ink_domain' || !viewRect) return;
    const padY = Math.ceil(2.6 * CLIFF_H) + 60;
    const gx0 = Math.floor((viewRect.x1 - 40) / GRASS_CELL);
    const gx1 = Math.floor((viewRect.x2 + 40) / GRASS_CELL);
    const gy0 = Math.floor((viewRect.y1 - 40) / GRASS_CELL);
    const gy1 = Math.floor((viewRect.y2 + padY) / GRASS_CELL);
    const windPow = clamp(0.75 + windGust * 0.55, 0.7, 2.2);

    // 按颜色桶合批提交所有草叶（把 0.68 俯瞰时的 1,400+ 次独立 stroke 压到 2–6 次，性能暴涨 10 倍！）
    for (const arr of grassBucketsA.values()) arr.length = 0;
    for (const arr of grassBucketsB.values()) arr.length = 0;
    const pushBlade = (map, col, x0, y0, cx0, cy0, x1, y1) => {
      let arr = map.get(col);
      if (!arr) { arr = []; map.set(col, arr); }
      arr.push(x0, y0, cx0, cy0, x1, y1);
    };
    const wDx = weatherState ? weatherState.windDirX : -1;
    const gustBias = wDx * 2.6 * windPow;

    for (let gy = gy0; gy <= gy1; gy++) {
      for (let gx = gx0; gx <= gx1; gx++) {
        const h1 = hash2(gx, gy, 17);
        if (h1 < 0.48) continue;
        const wx = (gx + 0.15 + hash2(gx, gy, 31) * 0.7) * GRASS_CELL;
        const wy = (gy + 0.15 + hash2(gx, gy, 47) * 0.7) * GRASS_CELL;
        if (wx < 1500 || wx > 30500 || wy < 1500 || wy > 17500) continue;
        if (wx < viewRect.x1 - 36 || wx > viewRect.x2 + 36) continue;

        const z = heightCache.sampleZIfReady ? heightCache.sampleZIfReady(wx, wy) : heightCache.sampleZ(wx, wy);
        if (z === null || z < -1.65 || z > 2.62) continue;
        const sy = wy - z * CLIFF_H;
        if (sy < viewRect.y1 - 36 || sy > viewRect.y2 + 36) continue;
        const sl = heightCache.sampleSlopeIfReady ? heightCache.sampleSlopeIfReady(wx, wy) : heightCache.sampleSlope(wx, wy);
        if (sl === null || sl > 0.011) continue;

        const basin = resolveBasinAtPoint(wx, wy);
        if (basin.id === 'citadel' && h1 < 0.80) continue;

        const wave = Math.sin(time * 2.5 + wDx * wx * 0.0046 + wy * 0.0018) * 5.2 * windPow;
        let partPush = 0;
        if (hero) {
          const hdx = wx - hero.x;
          const hdy = wy - hero.y;
          if (Math.abs(hdx) < 46 && Math.abs(hdy) < 36) {
            const hd = Math.hypot(hdx, hdy * 1.4);
            if (hd < 44 && hd > 0.1) {
              partPush = Math.sign(hdx || 1) * (1 - hd / 44) * 14;
            }
          }
        }

        let colA = '#685f3c';
        let colB = '#8a7c4c';
        if (basin.id === 'north_snow' || basin.id === 'ne_transition') {
          colA = '#6c7c7e';
          colB = '#a8bec4';
        } else if (basin.id === 'west_pass') {
          colA = '#866942';
          colB = '#a88754';
        } else if (basin.id === 'east_road') {
          colA = '#584a39';
          colB = '#76634b';
        } else if (basin.id === 'south_river' || basin.id === 'sw_transition') {
          colA = '#52623c';
          colB = '#7d8a54';
        }

        const blades = 4 + (h1 > 0.78 ? 2 : 0);
        for (let b = 0; b < blades; b++) {
          const ox = (b - (blades - 1) * 0.5) * 4.8;
          const oy = ((b * 7) % 3 - 1) * 2.0;
          const bh = 10 + hash2(gx * 7 + b, gy, 83) * 10;
          const lean = wave + gustBias + partPush + (b - blades * 0.5) * 1.6;
          const x0 = wx + ox;
          const y0 = sy + oy;
          if ((b & 1) === 0) {
            pushBlade(grassBucketsA, colA, x0, y0, x0 + lean * 0.45, y0 - bh * 0.58, x0 + lean, y0 - bh);
          } else {
            pushBlade(grassBucketsB, colB, x0, y0, x0 + lean * 0.45, y0 - bh * 0.58, x0 + lean, y0 - bh);
          }
        }
      }
    }

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.35;
    for (const [col, arr] of grassBucketsA.entries()) {
      if (!arr.length) continue;
      ctx.strokeStyle = col;
      ctx.beginPath();
      for (let i = 0; i < arr.length; i += 6) {
        ctx.moveTo(arr[i], arr[i + 1]);
        ctx.quadraticCurveTo(arr[i + 2], arr[i + 3], arr[i + 4], arr[i + 5]);
      }
      ctx.stroke();
    }
    ctx.lineWidth = 1.1;
    for (const [col, arr] of grassBucketsB.entries()) {
      if (!arr.length) continue;
      ctx.strokeStyle = col;
      ctx.beginPath();
      for (let i = 0; i < arr.length; i += 6) {
        ctx.moveTo(arr[i], arr[i + 1]);
        ctx.quadraticCurveTo(arr[i + 2], arr[i + 3], arr[i + 4], arr[i + 5]);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  /** 将地面生灵（白鹭 / 山雀 / 雪兔）压入统一 Y 深度排序队列 */
  function collectWildlifeDrawables(drawQueue, { viewRect, silhouetteOnly = false, renderMode = 'normal' }) {
    const isDomain = renderMode === 'ink_domain';
    const sil = silhouetteOnly || isDomain;
    for (let i = 0; i < wildlife.length; i++) {
      const w = wildlife[i];
      if (!w.active) continue;
      const groundSy = w.y - w.z * CLIFF_H;
      const sy = groundSy - w.airZ;
      if (w.x < viewRect.x1 - 80 || w.x > viewRect.x2 + 80 || sy < viewRect.y1 - 80 || sy > viewRect.y2 + 80) continue;

      drawQueue.push({
        y: w.y,
        draw: (ctx) => {
          const f = w.face || 1;
          ctx.save();
          // 地面柔影
          const shScale = clamp(1 - w.airZ / 220, 0.25, 1);
          ctx.fillStyle = `rgba(22, 16, 12, ${(0.24 * shScale).toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(w.x, groundSy + 1, (w.kind === 'egret' ? 9 : 6) * shScale, 3 * shScale, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.translate(w.x, sy);
          drawWildlifeCreatureInk(ctx, w.kind, {
            faceSign: f,
            state: w.state,
            animPhase: w.animPhase,
            silhouetteOnly: sil,
          });
          ctx.restore();
        },
      });
    }
  }

  /** 绘制高空飞鹤/孤雁、暮夜流萤与飘落草叶（置于角色层之上，营造空间层次感） */
  function drawSkyAndParticles(ctx, { viewRect, time = 0, timeId = 'dusk', weatherState = null, renderMode = 'normal' }) {
    if (renderMode === 'ink_domain' || !viewRect) return;

    const calmSkyFactor = weatherState
      ? clamp(1 - weatherState.stormIntensity * 0.9 - weatherState.sandIntensity * 0.75 - weatherState.snowIntensity * 0.75, 0.08, 1)
      : 1;
    const fireflyWeather = weatherState
      ? clamp(1 - weatherState.rainIntensity * 0.9 - weatherState.snowIntensity * 0.95 - weatherState.sandIntensity * 0.8, 0, 1)
      : 1;

    ctx.save();
    // 1. 暮色/月夜点点暖金流萤（雨雪风沙天自动敛迹，晴雾暮夜跃动）
    if (timeId !== 'wind' && fireflyWeather > 0.08) {
      const fireflyAlpha = (timeId === 'night' ? 0.85 : 0.42) * fireflyWeather;
      for (let i = 0; i < fireflies.length; i++) {
        const f = fireflies[i];
        if (f.x < viewRect.x1 - 30 || f.x > viewRect.x2 + 30) continue;
        const z = heightCache.sampleZIfReady ? heightCache.sampleZIfReady(f.x, f.y) : heightCache.sampleZ(f.x, f.y);
        if (z === null || z > 2.45) continue;
        const sy = f.y - z * CLIFF_H - 18 - Math.sin(f.phase * 1.4) * 10;
        if (f.x < viewRect.x1 - 30 || f.x > viewRect.x2 + 30 || sy < viewRect.y1 - 30 || sy > viewRect.y2 + 30) continue;
        const glow = (0.35 + 0.65 * Math.max(0, Math.sin(f.phase * 2.1))) * fireflyAlpha;
        if (glow < 0.06) continue;
        const r = f.r * 5.2;
        if (Number.isFinite(f.x) && Number.isFinite(sy) && r > 1) {
          const g = ctx.createRadialGradient(f.x, sy, 0.5, f.x, sy, r);
          g.addColorStop(0, `rgba(255, 240, 152, ${glow.toFixed(3)})`);
          g.addColorStop(0.45, `rgba(202, 232, 128, ${(glow * 0.45).toFixed(3)})`);
          g.addColorStop(1, 'rgba(202, 232, 128, 0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(f.x, sy, r, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    // 2. 顺风飘舞的细小草叶 / 松针
    for (let i = 0; i < leaves.length; i++) {
      const lf = leaves[i];
      if (lf.x < viewRect.x1 - 24 || lf.x > viewRect.x2 + 24 || lf.y < viewRect.y1 - 24 || lf.y > viewRect.y2 + 24) continue;
      ctx.save();
      ctx.translate(lf.x, lf.y);
      ctx.rotate(lf.rot);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(176, 114, 58, 0.62)' : 'rgba(96, 86, 54, 0.56)';
      ctx.beginPath();
      ctx.moveTo(-lf.size, 0);
      ctx.quadraticCurveTo(-lf.size * .26, -lf.size * .8, lf.size, 0);
      ctx.quadraticCurveTo(lf.size * .12, lf.size * .54, -lf.size, 0);
      ctx.fill();
      ctx.restore();
    }

    // 3. 高空飞鹤与地面淡影（严格沿飞行航向旋转 + 肘腕两段式折翼与滑翔节奏，根治翅膀长在头尾的怪异动作！）
    const activeSkyCount = Math.round(skyBirds.length * calmSkyFactor);
    for (let i = 0; i < activeSkyCount; i++) {
      const b = skyBirds[i];
      if (b.x < viewRect.x1 - 80 || b.x > viewRect.x2 + 80 || b.y < viewRect.y1 - 80 || b.y > viewRect.y2 + 220) continue;
      const sc = b.scale;
      const heading = Math.atan2(b.vy * 0.78, b.vx);
      // 间歇滑翔节奏：约 35% 周期平稳滑翔，65% 周期舒缓扇翅（下扑有力、上扬轻柔）
      const cyc = (b.wingPhase * 0.55) % (Math.PI * 2);
      const glideBlend = cyc > Math.PI * 1.35 ? Math.sin(((cyc - Math.PI * 1.35) / (Math.PI * 0.65)) * Math.PI) : 0;
      const rawStroke = Math.sin(b.wingPhase);
      const asymStroke = rawStroke >= 0 ? Math.pow(rawStroke, 0.82) : -Math.pow(-rawStroke, 1.15) * 0.72;
      const flap = asymStroke * (1 - glideBlend * 0.82);

      const span = 14.5 * sc;
      // 俯视透视下：扇翅时翼展略收窄、翼尖向后掠弧
      const wingReach = span * (0.94 - Math.abs(flap) * 0.16);
      const elbowSweep = -2.2 * sc - flap * 2.4 * sc;
      const tipSweep = -7.6 * sc - flap * 5.2 * sc;
      const inkCol = timeId === 'night' ? 'rgba(216, 226, 234, 0.48)' : 'rgba(36, 28, 22, 0.58)';

      // 地面高空淡影（同步航向旋转）
      ctx.save();
      ctx.translate(b.x + 28, b.y + b.altitude * 0.38);
      ctx.rotate(heading);
      ctx.fillStyle = 'rgba(24, 18, 14, 0.085)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.5 * sc, wingReach * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 国画写意孤雁/飞鹤（+X 为机头朝向，±Y 为左右双翼展开方向！）
      ctx.save();
      ctx.translate(b.x, b.y - b.altitude * 0.28);
      ctx.rotate(heading);
      ctx.fillStyle = inkCol;

      // 细长鹤躯 + 前伸长颈与尖喙 + 后掠尾羽
      ctx.beginPath();
      ctx.moveTo(9.2 * sc, 0);                        // 尖喙
      ctx.quadraticCurveTo(4.8 * sc, -1.1 * sc, 1.8 * sc, -1.5 * sc); // 颈肩过渡
      ctx.quadraticCurveTo(-2.5 * sc, -1.7 * sc, -6.4 * sc, -0.7 * sc);
      ctx.lineTo(-7.8 * sc, 0);                       // 尾羽尖
      ctx.lineTo(-6.4 * sc, 0.7 * sc);
      ctx.quadraticCurveTo(-2.5 * sc, 1.7 * sc, 1.8 * sc, 1.5 * sc);
      ctx.quadraticCurveTo(4.8 * sc, 1.1 * sc, 9.2 * sc, 0);
      ctx.closePath();
      ctx.fill();

      // 双翼（腕关节微折 + 初级飞羽向后优雅掠出）
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(2.0 * sc, side * 0.8 * sc);
        ctx.quadraticCurveTo(elbowSweep + 2.4 * sc, side * wingReach * 0.52, tipSweep, side * wingReach);
        ctx.quadraticCurveTo(elbowSweep - 1.6 * sc, side * wingReach * 0.46, -2.6 * sc, side * 1.1 * sc);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  return {
    wildlife,
    update,
    drawCloudShadowsLayer,
    drawAmbientGrassWaves,
    collectWildlifeDrawables,
    drawSkyAndParticles,
  };
}
