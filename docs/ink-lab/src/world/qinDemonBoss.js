import { facingOctant } from '../render/rigPose.js';
// Step 3 · 标杆级专属隐藏 Boss：「琴魔 · 素商」（坐镇高山流水 · 青绿竹海听琴台）
// 视觉 / 声乐 / 动作 / 环境四维重做：
// 1) 10 节 Verlet 物理模拟青墨水彩披帛丝带（随身法、风势与瞬移真实甩动拖曳，宽窄渐变 + 尾端墨羽飞白）；
// 2) 专属古筝战曲：一境《十面埋伏》（疾促轮指埋伏） / 二境《广陵散》（金戈扫弦大开大合）；
// 3) 写意水墨音波重构：三层宣纸晕染声纹弧 + 枯笔飞白尾迹 + 震弦共鸣光丝（弹反化作金碧折返流光）；
// 4) 全新核心杀招「竹影瞬杀」：化墨瞬隐入竹影 -> 惊动近处翠竹落叶示警 + 寒芒小刀闪现预警 -> 贴背短刃疾刺（可完美弹反重创琴罡！）；
// 5) 竹海环境联动：音刃/切弦可斩断周围翠竹（竹竿斜倒落叶漫天）；引弦震溪可沿 72 点九曲清溪激起奔涌「沧浪琴浪」！

import { paintMusician, paintMusicianGrip } from '../render/martialPaint.js';
import { clamp, lerp } from '../core/math.js';
import { CLIFF_H } from '../terrain/continentSpec.js';

const DOMAIN_INK = '#110f0d';
const PENTATONIC_GLYPHS = Object.freeze(['宫', '商', '角', '徵', '羽']);
const RIBBON_NODES = 10;
const RIBBON_SEG_LEN = 8.2;

function distPointToSeg(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy || 1;
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / l2, 0, 1);
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}

function createVerletRibbon(anchorX, anchorY, dirSign = -1) {
  const nodes = [];
  for (let i = 0; i < RIBBON_NODES; i++) {
    const nx = anchorX + dirSign * i * RIBBON_SEG_LEN * 0.8;
    const ny = anchorY + i * 2.4;
    nodes.push({ x: nx, y: ny, px: nx, py: ny });
  }
  return nodes;
}

export function createQinDemonBossSystem({ heightCache, inkSanctuaries = null }) {
  const HOME_X = 21710;
  const HOME_Y = 13008;
  const ARENA_X = 21450;
  const ARENA_Y = 13120;
  const ARENA_R = 495;
  const BASE_Z = heightCache.sampleZ(ARENA_X, ARENA_Y);

  const boss = {
    id: 'boss_qinmo_sushang',
    archetype: 'qinmo',
    isBoss: true,
    isQinDemon: true,
    name: '竹海琴魔 · 素商',
    shortName: '琴魔 · 素商',
    story: { shortName: '素商' },
    x: HOME_X,
    y: HOME_Y,
    terrainZ: BASE_Z,
    airZ: 0,
    z: BASE_Z * CLIFF_H,
    elevVisual: BASE_Z * CLIFF_H,
    facing: Math.PI,
    faceSign: -1,
    hp: 640,
    maxHp: 640,
    posture: 0,
    maxPosture: 140,
    aegis: 140,
    maxAegis: 140,
    phaseInvulnTimer: 0,
    meleeHitStreak: 0,
    awake: false,
    phase2: false,
    defeated: false,
    standDown: true,
    yielded: false,
    hiddenMigrated: false,
    vanished: false,
    animState: 'idle',
    alertState: 'routine',
    hitFlash: 0,
    staggerTimer: 0,
    aegisRegenDelay: 0,
    attackCd: 1.4,
    patternIdx: 0,
    castTimer: 0,
    castKind: null,
    strumPulse: 0,
    glideTarget: null,
    hoverOffset: 0,
    animTime: 0,
    murmur: null,
    murmurCd: 4.5,
    afterimages: [],
    blinkState: {
      phase: 'none',
      timer: 0,
      dur: 0.4,
      targetX: HOME_X,
      targetY: HOME_Y,
      lungeEndX: HOME_X,
      lungeEndY: HOME_Y,
      angle: Math.PI,
      hitHero: false,
      chainLeft: 0,
    },
    slashArcs: [],
  };

  let ribbonL = createVerletRibbon(HOME_X - 8, HOME_Y - BASE_Z * CLIFF_H - 44, -1);
  let ribbonR = createVerletRibbon(HOME_X + 8, HOME_Y - BASE_Z * CLIFF_H - 44, 1);

  const sonicBlades = [];
  const inkStrings = [];
  const sealZones = [];
  const creekWaves = [];
  const inkNotes = [];

  function resetRibbonsToBoss() {
    const sy = boss.y - boss.terrainZ * CLIFF_H - (boss.hoverOffset || 0) - 44;
    ribbonL = createVerletRibbon(boss.x - 8, sy, -1);
    ribbonR = createVerletRibbon(boss.x + 8, sy, 1);
  }

  function stepRibbon(nodes, ax, ay, dt, sideSign, time) {
    const clampDt = Math.min(0.033, Math.max(0.001, dt));
    nodes[0].x = ax;
    nodes[0].y = ay;
    nodes[0].px = ax;
    nodes[0].py = ay;

    const windX = (boss.faceSign >= 0 ? -1 : 1) * (boss.phase2 ? 72 : 46) + Math.sin(time * 2.4 + sideSign * 1.4) * 24;
    const damp = 0.89;
    for (let i = 1; i < nodes.length; i++) {
      const nd = nodes[i];
      const vx = clamp((nd.x - nd.px) * damp, -18, 18);
      const vy = clamp((nd.y - nd.py) * damp, -18, 18);
      nd.px = nd.x;
      nd.py = nd.y;
      const u = i / (nodes.length - 1);
      const flutter = Math.sin(time * (boss.phase2 ? 8.2 : 5.4) - i * 0.65 + sideSign * 1.6) * (28 + u * 54);
      const lift = (boss.animState === 'staggered' ? 95 : (-16 + Math.cos(time * 3.1 + i * 0.5) * 18));
      nd.x += vx + (windX + sideSign * (18 + u * 16)) * clampDt * clampDt * 18;
      nd.y += vy + (lift + flutter) * clampDt * clampDt * 14;
    }

    for (let iter = 0; iter < 4; iter++) {
      nodes[0].x = ax;
      nodes[0].y = ay;
      for (let i = 1; i < nodes.length; i++) {
        const prev = nodes[i - 1];
        const cur = nodes[i];
        const dx = cur.x - prev.x;
        const dy = cur.y - prev.y;
        const d = Math.hypot(dx, dy) || 0.001;
        const diff = (d - RIBBON_SEG_LEN) / d;
        if (i === 1) {
          cur.x -= dx * diff;
          cur.y -= dy * diff;
        } else {
          prev.x += dx * diff * 0.35;
          prev.y += dy * diff * 0.35;
          cur.x -= dx * diff * 0.65;
          cur.y -= dy * diff * 0.65;
        }
      }
    }
  }

  function clearProjectiles() {
    sonicBlades.length = 0;
    inkStrings.length = 0;
    sealZones.length = 0;
    creekWaves.length = 0;
    boss.slashArcs.length = 0;
  }

  function reset({ defeated = false } = {}) {
    clearProjectiles();
    inkSanctuaries?.regrowBambooGroves?.();
    boss.x = HOME_X;
    boss.y = HOME_Y;
    boss.terrainZ = heightCache.sampleZ(HOME_X, HOME_Y);
    boss.airZ = 0;
    boss.z = boss.terrainZ * CLIFF_H;
    boss.elevVisual = boss.z;
    boss.facing = Math.PI;
    boss.faceSign = -1;
    boss.hp = boss.maxHp;
    boss.posture = 0;
    boss.aegis = boss.maxAegis;
    boss.awake = false;
    boss.phase2 = false;
    boss.defeated = Boolean(defeated);
    boss.standDown = true;
    boss.yielded = Boolean(defeated);
    boss.vanished = false;
    boss.animState = defeated ? 'defeated' : 'idle';
    boss.alertState = 'routine';
    boss.hitFlash = 0;
    boss.staggerTimer = 0;
    boss.aegisRegenDelay = 0;
    boss.attackCd = 1.3;
    boss.patternIdx = 0;
    boss.castTimer = 0;
    boss.castKind = null;
    boss.strumPulse = 0;
    boss.glideTarget = null;
    boss.hoverOffset = 0;
    boss.murmur = null;
    boss.afterimages.length = 0;
    boss.blinkState.phase = 'none';
    boss.blinkState.timer = 0;
    boss.blinkState.chainLeft = 0;
    resetRibbonsToBoss();
  }

  function startDuel({ hero = null, onAwaken = null, rematch = false } = {}) {
    clearProjectiles();
    boss.hp = boss.maxHp;
    boss.posture = 0;
    boss.aegis = boss.maxAegis;
    boss.awake = true;
    boss.phase2 = false;
    boss.standDown = false;
    boss.yielded = false;
    boss.vanished = false;
    boss.animState = 'glide';
    boss.alertState = 'combat';
    boss.staggerTimer = 0;
    boss.attackCd = 1.2;
    boss.patternIdx = 0;
    boss.castTimer = 0;
    boss.castKind = null;
    boss.blinkState.phase = 'none';
    boss.blinkState.chainLeft = 0;
    if (hero) {
      const ang = Math.atan2(boss.y - hero.y, boss.x - hero.x);
      const tx = clamp(hero.x + Math.cos(ang) * 245, ARENA_X - 240, ARENA_X + 280);
      const ty = clamp(hero.y + Math.sin(ang) * 145, ARENA_Y - 170, ARENA_Y + 150);
      boss.glideTarget = { x: tx, y: ty };
    } else {
      boss.glideTarget = { x: ARENA_X + 210, y: ARENA_Y - 55 };
    }
    boss.murmur = {
      text: rematch ? '再起《十面埋伏》，看君破阵！' : '一曲《十面埋伏》，请君入竹影！',
      life: 3.2,
      maxLife: 3.2,
    };
    resetRibbonsToBoss();
    onAwaken?.(boss);
  }

  function enterPhase2({ onPhase2 = null } = {}) {
    if (boss.phase2) return;
    boss.phase2 = true;
    boss.aegis = boss.maxAegis;
    boss.staggerTimer = 0;
    boss.phaseInvulnTimer = 0.85;
    boss.meleeHitStreak = 0;
    boss.vanished = false;
    boss.blinkState.phase = 'none';
    boss.animState = 'cast';
    boss.castKind = 'phase2_roar';
    boss.castTimer = 0.85;
    boss.strumPulse = 1.0;
    boss.attackCd = 0.95;
    boss.murmur = { text: '弦转《广陵散》——竹海沧浪，皆为吾刃！', life: 3.5, maxLife: 3.5 };
    onPhase2?.(boss);
  }

  function shatterAegis({ onAegisBreak = null } = {}) {
    boss.aegis = 0;
    boss.posture = boss.maxPosture;
    boss.staggerTimer = 3.0;
    boss.aegisRegenDelay = 4.0;
    boss.meleeHitStreak = 0;
    boss.vanished = false;
    boss.blinkState.phase = 'none';
    boss.animState = 'staggered';
    boss.castKind = null;
    boss.castTimer = 0;
    boss.glideTarget = null;
    boss.murmur = { text: '琴罡竟破……！', life: 2.2, maxLife: 2.2 };
    onAegisBreak?.(boss);
  }

  function applyDamageToBoss(rawDmg, rawPosture, {
    aegisDmg = 18,
    fromReflection = false,
    isExecution = false,
    onAegisBreak = null,
    onPhase2 = null,
    onDefeated = null,
  } = {}) {
    if (!boss.awake || boss.animState === 'defeated' || boss.vanished) return { hit: false };
    if ((boss.phaseInvulnTimer || 0) > 0 && !isExecution) {
      boss.hitFlash = 0.08;
      return { hit: true, defeated: false, dmg: 0, phaseGuarded: true };
    }
    boss.hitFlash = 0.18;

    const aegisActive = boss.aegis > 0 && boss.animState !== 'staggered';
    // 琴罡护体期间减伤至 35%（迫使玩家弹反音刃/破罡而非无脑贴脸莽砍！）；单次非处决伤害封顶 11% maxHp
    const dmgScale = isExecution ? 1.0 : (boss.animState === 'staggered' ? 1.24 : (aegisActive ? 0.35 : 1.0));
    const rawScaled = isExecution
      ? Math.max(rawDmg, Math.round(boss.maxHp * 0.16))
      : Math.min(Math.round(rawDmg * dmgScale), Math.max(42, Math.round(boss.maxHp * 0.11)));
    const effDmg = Math.max(1, rawScaled);
    const p2Floor = !boss.phase2 ? Math.round(boss.maxHp * 0.55) : 0;
    const nextHp = Math.max(0, boss.hp - effDmg);
    boss.hp = (p2Floor > 0 && boss.hp > p2Floor && nextHp < p2Floor) ? p2Floor : nextHp;

    if (aegisActive) {
      boss.aegis = Math.max(0, boss.aegis - aegisDmg);
      boss.posture = Math.min(boss.maxPosture, boss.posture + rawPosture * 0.62);
      if (!fromReflection) {
        boss.meleeHitStreak = (boss.meleeHitStreak || 0) + 1;
        if (boss.meleeHitStreak >= 3 && boss.aegis > 0 && boss.blinkState.phase === 'none') {
          boss.meleeHitStreak = 0;
          boss.glideTarget = pickGlideSpot({ x: boss.x, y: boss.y });
          boss.animState = 'glide';
          boss.attackCd = Math.min(boss.attackCd, 0.45);
          boss.murmur = { text: '莫近琴案！', life: 1.8, maxLife: 1.8 };
        }
      }
      if (boss.aegis <= 0 || boss.posture >= boss.maxPosture) {
        shatterAegis({ onAegisBreak });
      }
    } else if (boss.animState !== 'staggered') {
      boss.posture = Math.min(boss.maxPosture, boss.posture + rawPosture);
      if (boss.posture >= boss.maxPosture) {
        shatterAegis({ onAegisBreak });
      }
    } else if (isExecution) {
      boss.staggerTimer = 0.12;
      boss.posture = 0;
      boss.aegis = boss.maxAegis;
    } else {
      boss.staggerTimer = Math.max(0.20, boss.staggerTimer - 0.72);
    }

    if (boss.hp <= 0) {
      clearProjectiles();
      boss.hp = 0;
      boss.awake = false;
      boss.defeated = true;
      boss.standDown = true;
      boss.yielded = true;
      boss.vanished = false;
      boss.blinkState.phase = 'none';
      boss.animState = 'defeated';
      boss.alertState = 'routine';
      boss.staggerTimer = 0;
      boss.hoverOffset = 0;
      boss.murmur = { text: '曲终弦歇……这缕逐影步法，便赠予知音。', life: 4.2, maxLife: 4.2 };
      onDefeated?.(boss);
      return { hit: true, defeated: true, dmg: effDmg, fromReflection };
    }

    if (!boss.phase2 && boss.hp <= boss.maxHp * 0.55) {
      enterPhase2({ onPhase2 });
    }
    return { hit: true, defeated: false, dmg: effDmg, aegisBroken: boss.animState === 'staggered', fromReflection };
  }

  function spawnSonicBladeVolley(hero, count = 2, spread = 0.24) {
    const baseAng = Math.atan2(hero.y - boss.y, hero.x - boss.x);
    const spd = boss.phase2 ? 440 : 380;
    boss.strumPulse = 1.0;
    for (let i = 0; i < count; i++) {
      const off = count === 1 ? 0 : (i / (count - 1) - 0.5) * spread * (count - 1);
      const ang = baseAng + off;
      const sx = boss.x + Math.cos(ang) * 34;
      const sy = boss.y + Math.sin(ang) * 26;
      sonicBlades.push({
        x: sx,
        y: sy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.88,
        angle: ang,
        team: 'enemy',
        life: 2.25,
        maxLife: 2.25,
        r: 28,
        dmg: boss.phase2 ? 22 : 18,
        postureDmg: 24,
        reflected: false,
        glyph: PENTATONIC_GLYPHS[(boss.patternIdx + i) % 5],
        trail: [{ x: sx, y: sy }],
      });
    }
  }

  function spawnFiveStringSnare(hero) {
    const count = boss.phase2 ? 5 : 3;
    const baseAng = Math.atan2(hero.y - boss.y, hero.x - boss.x);
    const len = 460;
    boss.strumPulse = 1.0;
    for (let i = 0; i < count; i++) {
      const a = baseAng + (i - (count - 1) * 0.5) * (boss.phase2 ? 0.34 : 0.42) + (i % 2 === 0 ? 0.14 : -0.14);
      const cx = lerp(hero.x, ARENA_X, 0.22) + Math.cos(a + Math.PI * 0.5) * (i - (count - 1) * 0.5) * 62;
      const cy = lerp(hero.y, ARENA_Y, 0.22) + Math.sin(a + Math.PI * 0.5) * (i - (count - 1) * 0.5) * 44;
      inkStrings.push({
        x1: cx - Math.cos(a) * len,
        y1: cy - Math.sin(a) * len * 0.78,
        x2: cx + Math.cos(a) * len,
        y2: cy + Math.sin(a) * len * 0.78,
        timer: 0,
        warnDur: boss.phase2 ? 1.02 : 1.18,
        activeDur: 0.26,
        snapped: false,
        hitHero: false,
      });
    }
  }

  function spawnPentatonicSeals(hero) {
    const count = boss.phase2 ? 4 : 3;
    boss.strumPulse = 1.0;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.6;
      const dist = i === 0 ? 18 : (110 + Math.random() * 80);
      const sx = clamp(hero.x + Math.cos(ang) * dist, ARENA_X - ARENA_R + 70, ARENA_X + ARENA_R - 70);
      const sy = clamp(hero.y + Math.sin(ang) * dist * 0.72, ARENA_Y - ARENA_R * 0.65, ARENA_Y + ARENA_R * 0.65);
      sealZones.push({
        x: sx,
        y: sy,
        r: boss.phase2 ? 84 : 76,
        glyph: PENTATONIC_GLYPHS[(boss.patternIdx + i) % PENTATONIC_GLYPHS.length],
        timer: -i * 0.22,
        warnDur: 1.28,
        detonated: false,
        fadeTimer: 0.55,
        hitHero: false,
      });
    }
  }

  function spawnCreekSonicSurge(onAudio = null) {
    const spine = inkSanctuaries?.bamboo?.streamSpine;
    if (!spine || spine.length < 6) return false;
    const waveCount = boss.phase2 ? 3 : 2;
    boss.strumPulse = 1.0;
    for (let k = 0; k < waveCount; k++) {
      const startU = 0.08 + k * 0.14;
      const idx = clamp(Math.floor(startU * (spine.length - 2)), 0, spine.length - 2);
      const pt = spine[idx];
      const nxt = spine[idx + 1];
      creekWaves.push({
        u: startU,
        speed: boss.phase2 ? 0.26 : 0.21,
        life: 3.1,
        maxLife: 3.1,
        hitHero: false,
        x: pt.x,
        y: pt.y,
        angle: Math.atan2(nxt.y - pt.y, nxt.x - pt.x),
        r: 58,
      });
      inkSanctuaries.spawnLakeRipple?.(pt.x, pt.y - BASE_Z * CLIFF_H, 74, 0.95, '168, 242, 228');
    }
    onAudio?.('qin_creek_surge', { x: ARENA_X });
    return true;
  }

  function beginBlinkDaggerAmbush(hero, { chainLeft = 0, onAudio = null, onVfx = null } = {}) {
    const bs = boss.blinkState;
    boss.afterimages.push({ x: boss.x, y: boss.y, z: boss.terrainZ, hover: boss.hoverOffset, life: 0.42, maxLife: 0.42 });
    inkSanctuaries?.spawnBambooLeafBurst?.(boss.x, boss.y, 16, -boss.faceSign, true);
    onAudio?.('qin_blink_vanish', { x: boss.x });
    onVfx?.('cast_ring', { x: boss.x, y: boss.y - 34, color: '#58b4a4' });

    const heroF = Number.isFinite(hero.facing) ? hero.facing : 0;
    const flankJitter = (Math.random() - 0.5) * 0.72;
    const behindAng = heroF + Math.PI + flankJitter;
    const ambDist = 128;
    const tx = clamp(hero.x + Math.cos(behindAng) * ambDist, ARENA_X - ARENA_R + 75, ARENA_X + ARENA_R - 75);
    const ty = clamp(hero.y + Math.sin(behindAng) * ambDist * 0.74, ARENA_Y - ARENA_R * 0.65, ARENA_Y + ARENA_R * 0.65);

    bs.phase = 'vanish';
    bs.dur = boss.phase2 ? 0.34 : 0.42;
    bs.timer = bs.dur;
    bs.targetX = tx;
    bs.targetY = ty;
    bs.hitHero = false;
    bs.chainLeft = chainLeft;
    boss.vanished = true;
    boss.animState = 'blink_vanish';
    boss.castKind = 'blink_dagger';
    boss.glideTarget = null;

    inkSanctuaries?.rustleBambooNear?.(tx, ty, 280, Math.sign(hero.x - tx) || 1);
  }

  function forceMove(moveName, hero, callbacks = {}) {
    if (!hero) return false;
    if (!boss.awake) startDuel({ hero, rematch: false });
    boss.glideTarget = null;
    boss.staggerTimer = 0;
    boss.vanished = false;
    boss.blinkState.phase = 'none';
    boss.attackCd = 1.6;
    if (moveName === 'sonic_blades') {
      boss.animState = 'cast';
      boss.castKind = 'sonic_blades';
      boss.castTimer = 0.65;
      spawnSonicBladeVolley(hero, boss.phase2 ? 4 : 3, 0.24);
      inkSanctuaries?.sliceBambooNear?.(boss.x + Math.cos(boss.facing) * 140, boss.y + Math.sin(boss.facing) * 100, 145, boss.faceSign);
      callbacks.onAudio?.(boss.phase2 ? 'qin_guangling_sweep' : 'qin_ambush_gliss', { x: boss.x });
      return true;
    }
    if (moveName === 'blink_dagger') {
      beginBlinkDaggerAmbush(hero, { chainLeft: boss.phase2 ? 1 : 0, onAudio: callbacks.onAudio, onVfx: callbacks.onVfx });
      return true;
    }
    if (moveName === 'creek_surge') {
      boss.animState = 'cast';
      boss.castKind = 'creek_surge';
      boss.castTimer = 0.72;
      spawnCreekSonicSurge(callbacks.onAudio);
      spawnSonicBladeVolley(hero, 2, 0.32);
      return true;
    }
    if (moveName === 'phase2') {
      boss.hp = Math.min(boss.hp, Math.round(boss.maxHp * 0.50));
      enterPhase2({ onPhase2: callbacks.onPhase2 });
      spawnCreekSonicSurge(callbacks.onAudio);
      return true;
    }
    return false;
  }

  function pickGlideSpot(hero) {
    const angToHero = Math.atan2(hero.y - ARENA_Y, hero.x - ARENA_X);
    const targetAng = angToHero + Math.PI * (0.65 + Math.random() * 0.7);
    const dist = 165 + Math.random() * 145;
    return {
      x: clamp(ARENA_X + Math.cos(targetAng) * dist, ARENA_X - 310, ARENA_X + 310),
      y: clamp(ARENA_Y + Math.sin(targetAng) * dist * 0.68, ARENA_Y - 195, ARENA_Y + 195),
    };
  }

  function update(dt, {
    hero,
    worldFacts = null,
    onAudio = null,
    onVfx = null,
    onHeroGuardBlock = null,
    onHeroHit = null,
    onHeroPerfectParry = null,
    onHeroEvade = null,
    onAegisBreak = null,
    onPhase2 = null,
    onDefeated = null,
  } = {}) {
    if (!hero || !Number.isFinite(dt) || dt <= 0) return;

    if (!boss.defeated && worldFacts && worldFacts.has('boss_qinmo_defeated') && !boss.awake) {
      boss.defeated = true;
      boss.yielded = true;
      boss.animState = 'defeated';
    }

    boss.animTime += dt;
    boss.hitFlash = Math.max(0, boss.hitFlash - dt);
    if ((boss.phaseInvulnTimer || 0) > 0) boss.phaseInvulnTimer = Math.max(0, boss.phaseInvulnTimer - dt);
    boss.strumPulse = Math.max(0, boss.strumPulse - dt * 2.6);
    if (boss.murmur) {
      boss.murmur.life -= dt;
      if (boss.murmur.life <= 0) boss.murmur = null;
    }
    for (let i = boss.afterimages.length - 1; i >= 0; i--) {
      boss.afterimages[i].life -= dt;
      if (boss.afterimages[i].life <= 0) boss.afterimages.splice(i, 1);
    }
    for (let i = boss.slashArcs.length - 1; i >= 0; i--) {
      boss.slashArcs[i].life -= dt;
      if (boss.slashArcs[i].life <= 0) boss.slashArcs.splice(i, 1);
    }
    for (let i = inkNotes.length - 1; i >= 0; i--) {
      const nt = inkNotes[i];
      nt.life -= dt;
      nt.x += nt.vx * dt;
      nt.y += nt.vy * dt;
      if (nt.life <= 0) inkNotes.splice(i, 1);
    }

    const distToHero = Math.hypot(hero.x - boss.x, hero.y - boss.y);

    const bobNow = Math.sin(boss.animTime * 3.2) * 2.2;
    const anchorSy = boss.y - boss.terrainZ * CLIFF_H - (boss.hoverOffset || 0) + (boss.animState === 'staggered' ? 10 : 0) - 44 + bobNow;
    stepRibbon(ribbonL, boss.x - 8, anchorSy, dt, -1, boss.animTime);
    stepRibbon(ribbonR, boss.x + 8, anchorSy, dt, 1, boss.animTime);

    if (!boss.awake) {
      boss.hoverOffset = lerp(boss.hoverOffset, 0, Math.min(1, dt * 6));
      if (distToHero < 520) {
        boss.faceSign = hero.x >= boss.x ? 1 : -1;
        boss.facing = Math.atan2(hero.y - boss.y, hero.x - boss.x);
        boss.murmurCd -= dt;
        if (boss.murmurCd <= 0 && !boss.murmur) {
          boss.murmurCd = 8.5;
          boss.murmur = {
            text: boss.defeated
              ? '知音重逢，可愿再听一曲《广陵散》？'
              : '携刀入竹海者，可敢接我《十面埋伏》？',
            life: 3.6,
            maxLife: 3.6,
          };
          inkNotes.push({
            x: boss.x - 10 + (Math.random() - 0.5) * 24,
            y: boss.y - boss.terrainZ * CLIFF_H - 42,
            vx: (Math.random() - 0.5) * 18,
            vy: -22 - Math.random() * 14,
            glyph: PENTATONIC_GLYPHS[Math.floor(boss.animTime) % 5],
            life: 1.8,
            maxLife: 1.8,
          });
        }
      }
      return;
    }

    if (Math.hypot(hero.x - ARENA_X, hero.y - ARENA_Y) > 960) {
      reset({ defeated: worldFacts ? worldFacts.has('boss_qinmo_defeated') : boss.defeated });
      return;
    }

    if (boss.blinkState.phase !== 'lunge') {
      boss.facing = Math.atan2(hero.y - boss.y, hero.x - boss.x);
      if (Math.abs(Math.cos(boss.facing)) > 0.12) boss.faceSign = Math.cos(boss.facing) >= 0 ? 1 : -1;
    }

    const targetHover = (boss.animState === 'staggered' || boss.animState === 'dagger_lunge' || boss.animState === 'dagger_telegraph')
      ? 0
      : (boss.phase2 ? (22 + Math.sin(boss.animTime * 3.1) * 6) : (boss.animState === 'glide' ? 10 : 4));
    boss.hoverOffset = lerp(boss.hoverOffset, targetHover, Math.min(1, dt * 7));
    boss.airZ = boss.hoverOffset;
    boss.z = boss.terrainZ * CLIFF_H + boss.airZ;
    boss.elevVisual = boss.z;

    const heroFacing = (tx, ty) => {
      const dx = tx - hero.x;
      const dy = ty - hero.y;
      const d = Math.hypot(dx, dy) || 1;
      return (dx / d) * Math.cos(hero.facing || 0) + (dy / d) * Math.sin(hero.facing || 0) >= -0.45;
    };

    if (boss.animState === 'staggered') {
      boss.staggerTimer -= dt;
      if (boss.staggerTimer <= 0) {
        boss.animState = 'glide';
        boss.aegis = boss.maxAegis;
        boss.posture = 0;
        boss.glideTarget = pickGlideSpot(hero);
        boss.attackCd = 0.80;
        onAudio?.('qin_guangling_sweep', { x: boss.x });
      }
    } else if (boss.blinkState.phase !== 'none') {
      const bs = boss.blinkState;
      bs.timer -= dt;
      if (bs.phase === 'vanish') {
        if (bs.timer <= 0) {
          boss.x = bs.targetX;
          boss.y = bs.targetY;
          boss.terrainZ = heightCache.sampleZ(boss.x, boss.y);
          boss.vanished = false;
          resetRibbonsToBoss();
          bs.angle = Math.atan2(hero.y - boss.y, hero.x - boss.x);
          boss.facing = bs.angle;
          boss.faceSign = Math.cos(bs.angle) >= 0 ? 1 : -1;
          const lungeDist = 215;
          bs.lungeEndX = clamp(boss.x + Math.cos(bs.angle) * lungeDist, ARENA_X - ARENA_R + 55, ARENA_X + ARENA_R - 55);
          bs.lungeEndY = clamp(boss.y + Math.sin(bs.angle) * lungeDist * 0.85, ARENA_Y - ARENA_R * 0.65, ARENA_Y + ARENA_R * 0.65);
          bs.phase = 'telegraph';
          bs.dur = boss.phase2 ? 0.42 : 0.52;
          bs.timer = bs.dur;
          boss.animState = 'dagger_telegraph';
          inkSanctuaries?.spawnBambooLeafBurst?.(boss.x, boss.y, 12, boss.faceSign, true);
          onAudio?.('qin_dagger_flash', { x: boss.x });
          onVfx?.('cast_ring', { x: boss.x, y: boss.y - 34, color: '#ff6452' });
        }
      } else if (bs.phase === 'telegraph') {
        if (bs.timer > 0.20) {
          bs.angle = Math.atan2(hero.y - boss.y, hero.x - boss.x);
          boss.facing = bs.angle;
          boss.faceSign = Math.cos(bs.angle) >= 0 ? 1 : -1;
          const lungeDist = 220;
          bs.lungeEndX = clamp(boss.x + Math.cos(bs.angle) * lungeDist, ARENA_X - ARENA_R + 55, ARENA_X + ARENA_R - 55);
          bs.lungeEndY = clamp(boss.y + Math.sin(bs.angle) * lungeDist * 0.85, ARENA_Y - ARENA_R * 0.65, ARENA_Y + ARENA_R * 0.65);
        }
        if (bs.timer <= 0) {
          bs.phase = 'lunge';
          bs.dur = 0.20;
          bs.timer = bs.dur;
          bs.hitHero = false;
          boss.animState = 'dagger_lunge';
          boss.slashArcs.push({
            x1: boss.x,
            y1: boss.y,
            x2: bs.lungeEndX,
            y2: bs.lungeEndY,
            z: boss.terrainZ,
            life: 0.34,
            maxLife: 0.34,
          });
          onAudio?.('iaido_burst', { x: boss.x });
        }
      } else if (bs.phase === 'lunge') {
        const u = 1 - clamp(bs.timer / Math.max(0.01, bs.dur), 0, 1);
        const prevX = boss.x;
        const prevY = boss.y;
        boss.x = lerp(bs.targetX, bs.lungeEndX, u);
        boss.y = lerp(bs.targetY, bs.lungeEndY, u);
        boss.terrainZ = heightCache.sampleZ(boss.x, boss.y);
        if (Math.floor(boss.animTime * 42) !== boss._lastAfTick) {
          boss._lastAfTick = Math.floor(boss.animTime * 42);
          boss.afterimages.push({ x: boss.x, y: boss.y, z: boss.terrainZ, hover: 0, life: 0.28, maxLife: 0.28 });
        }
        const cutCnt = inkSanctuaries?.sliceBambooNear?.(boss.x, boss.y, 56, boss.faceSign) || 0;
        if (cutCnt > 0) onAudio?.('bamboo_slice', { x: boss.x });

        if (!bs.hitHero && hero.hp > 0) {
          const dSeg = distPointToSeg(hero.x, hero.y, prevX, prevY, boss.x, boss.y);
          if (dSeg <= 48) {
            if (hero.combat && hero.combat.parryWindow > 0 && heroFacing(bs.targetX, bs.targetY)) {
              bs.hitHero = true;
              bs.phase = 'none';
              bs.chainLeft = 0;
              boss.animState = 'idle';
              boss.attackCd = 1.25;
              onHeroPerfectParry?.({ x: hero.x + Math.cos(bs.angle + Math.PI) * 20, y: hero.y });
              onAudio?.('parry_perfect', { x: boss.x });
              applyDamageToBoss(24, 55, {
                aegisDmg: 45,
                fromReflection: true,
                onAegisBreak,
                onPhase2,
                onDefeated,
              });
            } else if (hero.iframes > 0) {
              bs.hitHero = true;
              if (!hero.evadeRewarded && hero.animState === 'dash') onHeroEvade?.({ x: hero.x, y: hero.y });
            } else if (hero.animState === 'guard' && heroFacing(bs.targetX, bs.targetY)) {
              bs.hitHero = true;
              onHeroGuardBlock?.(22, Math.cos(bs.angle) * 145, Math.sin(bs.angle) * 85, hero.x, hero.y - 34, bs.angle);
            } else {
              bs.hitHero = true;
              onHeroHit?.(boss.phase2 ? 26 : 21, Math.cos(bs.angle) >= 0 ? 1 : -1, { x: boss.x, y: boss.y });
            }
          }
        }
        if (bs.timer <= 0 && bs.phase === 'lunge') {
          if (bs.chainLeft > 0) {
            beginBlinkDaggerAmbush(hero, { chainLeft: bs.chainLeft - 1, onAudio, onVfx });
          } else {
            bs.phase = 'recover';
            bs.dur = 0.34;
            bs.timer = bs.dur;
            boss.animState = 'idle';
          }
        }
      } else if (bs.phase === 'recover') {
        if (bs.timer <= 0) {
          bs.phase = 'none';
          boss.castKind = null;
          if (boss.phase2) {
            spawnSonicBladeVolley(hero, 3, 0.30);
            onAudio?.('qin_guangling_sweep', { x: boss.x });
          }
          boss.glideTarget = pickGlideSpot(hero);
          boss.animState = 'glide';
          boss.attackCd = boss.phase2 ? 0.92 : 1.25;
        }
      }
    } else {
      if (boss.aegis < boss.maxAegis && boss.aegisRegenDelay <= 0) {
        boss.aegis = Math.min(boss.maxAegis, boss.aegis + 5 * dt);
      } else if (boss.aegisRegenDelay > 0) {
        boss.aegisRegenDelay = Math.max(0, boss.aegisRegenDelay - dt);
      }

      if (boss.glideTarget) {
        const gdx = boss.glideTarget.x - boss.x;
        const gdy = boss.glideTarget.y - boss.y;
        const gd = Math.hypot(gdx, gdy);
        if (gd > 16) {
          const gSpd = boss.phase2 ? 375 : 290;
          const step = Math.min(gd, gSpd * dt);
          boss.x += (gdx / gd) * step;
          boss.y += (gdy / gd) * step;
          boss.terrainZ = heightCache.sampleZ(boss.x, boss.y);
          if (Math.floor(boss.animTime * 18) !== boss._lastAfTick) {
            boss._lastAfTick = Math.floor(boss.animTime * 18);
            boss.afterimages.push({ x: boss.x, y: boss.y, z: boss.terrainZ, hover: boss.hoverOffset, life: 0.28, maxLife: 0.28 });
          }
        } else {
          boss.glideTarget = null;
          boss.animState = 'idle';
        }
      } else if (boss.castTimer > 0) {
        boss.castTimer -= dt;
        if (boss.castTimer <= 0) {
          boss.animState = 'idle';
          boss.castKind = null;
        }
      } else {
        boss.attackCd -= dt;
        if (boss.attackCd <= 0) {
          if (distToHero < 110 && boss.aegis > 20 && Math.random() < 0.45) {
            beginBlinkDaggerAmbush(hero, { chainLeft: boss.phase2 ? 1 : 0, onAudio, onVfx });
          } else {
            const moveSlot = boss.patternIdx % 5;
            boss.patternIdx += 1;
            if (moveSlot === 0) {
              boss.animState = 'cast';
              boss.castKind = 'sonic_blades';
              boss.castTimer = 0.58;
              boss.attackCd = boss.phase2 ? 1.05 : 1.38;
              spawnSonicBladeVolley(hero, boss.phase2 ? 4 : 2, boss.phase2 ? 0.22 : 0.26);
              onAudio?.(boss.phase2 ? 'qin_guangling_sweep' : 'qin_ambush_gliss', { x: boss.x });
              onVfx?.('cast_ring', { x: boss.x, y: boss.y - 36, color: '#8ae2cc' });
            } else if (moveSlot === 1) {
              beginBlinkDaggerAmbush(hero, { chainLeft: boss.phase2 ? 1 : 0, onAudio, onVfx });
            } else if (moveSlot === 2) {
              boss.animState = 'cast';
              boss.castKind = 'five_strings';
              boss.castTimer = 0.70;
              boss.attackCd = boss.phase2 ? 2.0 : 2.4;
              spawnFiveStringSnare(hero);
              onAudio?.('qin_seal_chime', { x: boss.x });
            } else if (moveSlot === 3) {
              boss.animState = 'cast';
              boss.castKind = 'creek_surge';
              boss.castTimer = 0.68;
              boss.attackCd = boss.phase2 ? 1.75 : 2.15;
              spawnCreekSonicSurge(onAudio);
              spawnSonicBladeVolley(hero, boss.phase2 ? 3 : 2, 0.30);
              onVfx?.('cast_ring', { x: boss.x, y: boss.y - 36, color: '#58d4c0' });
            } else {
              boss.animState = 'cast';
              boss.castKind = 'seal_detonation';
              boss.castTimer = 0.64;
              boss.attackCd = boss.phase2 ? 1.85 : 2.25;
              spawnPentatonicSeals(hero);
              boss.glideTarget = pickGlideSpot(hero);
              onAudio?.('qin_seal_chime', { x: boss.x });
            }
          }
        }
      }
    }

    for (let i = sonicBlades.length - 1; i >= 0; i--) {
      const sb = sonicBlades[i];
      sb.life -= dt;
      sb.x += sb.vx * dt;
      sb.y += sb.vy * dt;
      if (sb.trail) {
        sb.trail.push({ x: sb.x, y: sb.y });
        if (sb.trail.length > 9) sb.trail.shift();
      }
      if (sb.life <= 0) { sonicBlades.splice(i, 1); continue; }

      if (inkSanctuaries && (i % 2 === 0 || sb.reflected)) {
        const sliced = inkSanctuaries.sliceBambooNear?.(sb.x, sb.y, 44, sb.vx >= 0 ? 1 : -1) || 0;
        if (sliced > 0) onAudio?.('bamboo_slice', { x: sb.x });
      }
      if (inkSanctuaries && Math.random() < dt * 8 && (inkSanctuaries.sampleBambooWater?.(sb.x, sb.y) || 0) > 0.15) {
        inkSanctuaries.spawnLakeRipple?.(sb.x, sb.y - BASE_Z * CLIFF_H, 42, 0.72, '204, 250, 240');
      }

      if (sb.team === 'enemy' && hero.hp > 0) {
        const dH = Math.hypot(sb.x - hero.x, (sb.y - hero.y) * 1.15);
        if (dH <= 46) {
          const facingBlade = heroFacing(sb.x - sb.vx * 0.15, sb.y - sb.vy * 0.15);
          if (hero.combat && hero.combat.parryWindow > 0 && facingBlade) {
            sb.team = 'hero';
            sb.reflected = true;
            const dxB = boss.x - sb.x;
            const dyB = boss.y - sb.y;
            const dB = Math.hypot(dxB, dyB) || 1;
            const rSpd = 680;
            sb.vx = (dxB / dB) * rSpd;
            sb.vy = (dyB / dB) * rSpd;
            sb.angle = Math.atan2(sb.vy, sb.vx);
            sb.life = 1.4;
            onHeroPerfectParry?.({ x: sb.x, y: sb.y });
            onAudio?.('qin_reflect', { x: sb.x });
            continue;
          }
          if (hero.iframes > 0) {
            if (!hero.evadeRewarded && hero.animState === 'dash') onHeroEvade?.({ x: hero.x, y: hero.y });
            continue;
          }
          if (hero.animState === 'guard' && facingBlade) {
            onHeroGuardBlock?.(sb.postureDmg * 0.72, Math.sign(sb.vx || 1) * 125, Math.sign(sb.vy || 0) * 65, sb.x, sb.y - 34, sb.angle);
            sonicBlades.splice(i, 1);
            continue;
          }
          onHeroHit?.(sb.dmg, sb.vx >= 0 ? 1 : -1, { x: sb.x, y: sb.y });
          sonicBlades.splice(i, 1);
        }
      } else if (sb.team === 'hero' && !boss.vanished) {
        const dB = Math.hypot(sb.x - boss.x, (sb.y - boss.y) * 1.15);
        if (dB <= 54) {
          applyDamageToBoss(28, 44, {
            aegisDmg: 52,
            fromReflection: true,
            onAegisBreak,
            onPhase2,
            onDefeated,
          });
          onAudio?.('parry_perfect', { x: boss.x });
          onVfx?.('reflect_impact', { x: boss.x, y: boss.y - 40 });
          sonicBlades.splice(i, 1);
        }
      }
    }

    for (let i = inkStrings.length - 1; i >= 0; i--) {
      const st = inkStrings[i];
      st.timer += dt;
      if (!st.snapped && st.timer >= st.warnDur) {
        st.snapped = true;
        onAudio?.('qin_string_snap', { x: (st.x1 + st.x2) * 0.5 });
        if (inkSanctuaries) {
          for (let s = 0; s <= 4; s++) {
            const sx = lerp(st.x1, st.x2, s / 4);
            const sy = lerp(st.y1, st.y2, s / 4);
            inkSanctuaries.sliceBambooNear?.(sx, sy, 52, st.x2 >= st.x1 ? 1 : -1);
          }
        }
      }
      if (st.snapped && !st.hitHero && hero.hp > 0) {
        const dLine = distPointToSeg(hero.x, hero.y, st.x1, st.y1, st.x2, st.y2);
        if (dLine <= 24) {
          if (hero.iframes > 0) {
            if (!hero.evadeRewarded && hero.animState === 'dash') onHeroEvade?.({ x: hero.x, y: hero.y });
          } else {
            st.hitHero = true;
            onHeroHit?.(boss.phase2 ? 22 : 18, hero.x >= boss.x ? 1 : -1, { x: hero.x, y: hero.y });
          }
        }
      }
      if (st.timer >= st.warnDur + st.activeDur) inkStrings.splice(i, 1);
    }

    for (let i = sealZones.length - 1; i >= 0; i--) {
      const sz = sealZones[i];
      sz.timer += dt;
      if (!sz.detonated && sz.timer >= sz.warnDur) {
        sz.detonated = true;
        onAudio?.('thunder_strike', { x: sz.x });
        onVfx?.('seal_detonate', { x: sz.x, y: sz.y, r: sz.r });
        inkSanctuaries?.sliceBambooNear?.(sz.x, sz.y, sz.r * 0.95, 1);
        if (hero.hp > 0 && Math.hypot(hero.x - sz.x, (hero.y - sz.y) * 1.25) <= sz.r) {
          if (hero.iframes > 0) {
            if (!hero.evadeRewarded && hero.animState === 'dash') onHeroEvade?.({ x: hero.x, y: hero.y });
          } else {
            onHeroHit?.(boss.phase2 ? 26 : 21, hero.x >= sz.x ? 1 : -1, { x: sz.x, y: sz.y });
          }
        }
      }
      if (sz.detonated) {
        sz.fadeTimer -= dt;
        if (sz.fadeTimer <= 0) sealZones.splice(i, 1);
      }
    }

    const creekSpine = inkSanctuaries?.bamboo?.streamSpine;
    if (creekSpine && creekSpine.length >= 4) {
      for (let i = creekWaves.length - 1; i >= 0; i--) {
        const cw = creekWaves[i];
        cw.life -= dt;
        cw.u += cw.speed * dt;
        if (cw.life <= 0 || cw.u >= 0.88) { creekWaves.splice(i, 1); continue; }
        const fIdx = cw.u * (creekSpine.length - 2);
        const i0 = clamp(Math.floor(fIdx), 0, creekSpine.length - 2);
        const frac = fIdx - i0;
        const a = creekSpine[i0];
        const b = creekSpine[i0 + 1];
        cw.x = lerp(a.x, b.x, frac);
        cw.y = lerp(a.y, b.y, frac);
        cw.angle = Math.atan2(b.y - a.y, b.x - a.x);
        if (Math.random() < dt * 11) {
          inkSanctuaries.spawnLakeRipple?.(cw.x, cw.y - BASE_Z * CLIFF_H, 54, 0.78, '182, 248, 236');
        }
        if (!cw.hitHero && hero.hp > 0 && Math.hypot(hero.x - cw.x, (hero.y - cw.y) * 1.15) <= cw.r) {
          if (hero.combat && hero.combat.parryWindow > 0) {
            cw.hitHero = true;
            onHeroPerfectParry?.({ x: cw.x, y: cw.y });
            onAudio?.('qin_reflect', { x: cw.x });
            creekWaves.splice(i, 1);
          } else if (hero.iframes > 0) {
            cw.hitHero = true;
            if (!hero.evadeRewarded && hero.animState === 'dash') onHeroEvade?.({ x: hero.x, y: hero.y });
          } else {
            cw.hitHero = true;
            onHeroHit?.(boss.phase2 ? 20 : 16, Math.cos(cw.angle) >= 0 ? 1 : -1, { x: cw.x, y: cw.y });
          }
        }
      }
    }
  }

  function drawInstrument(ctx, f, bob, time, sil, painted, isDaggerPose) {
    if (isDaggerPose) {
      ctx.save();
      ctx.translate(f * 15, -30 + bob);
      ctx.rotate(f * -0.14);
      ctx.fillStyle = sil ? DOMAIN_INK : '#2b5e54';
      ctx.fillRect(-5 * f, -2, 6 * f, 4);
      ctx.fillStyle = sil ? DOMAIN_INK : '#eef6f8';
      ctx.beginPath();
      ctx.moveTo(0, -2.2);
      ctx.lineTo(f * 26, 0);
      ctx.lineTo(0, 2.2);
      ctx.closePath();
      ctx.fill();
      if (!sil) {
        ctx.strokeStyle = 'rgba(218, 48, 38, 0.85)';
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(f * 3, 0); ctx.lineTo(f * 24, 0); ctx.stroke();
      }
      if (painted) paintMusicianGrip(ctx, f, boss.phase2, -30, 0, true);
      ctx.restore();
    } else {
      const qinY = -31 + bob + Math.sin(time * 4.0) * 1.8;
      ctx.save();
      ctx.translate(f * 3, qinY);
      ctx.rotate(f * -0.18);
      ctx.fillStyle = sil ? DOMAIN_INK : '#331d13';
      ctx.beginPath();
      ctx.moveTo(-29, -4.0);
      ctx.quadraticCurveTo(-12, -5.8, 8, -4.8);
      ctx.quadraticCurveTo(20, -4.0, 31, -2.8);
      ctx.lineTo(31, 2.8);
      ctx.quadraticCurveTo(20, 4.0, 8, 4.8);
      ctx.quadraticCurveTo(-12, 5.8, -29, 4.0);
      ctx.closePath();
      ctx.fill();
      if (!sil) {
        ctx.fillStyle = '#e8d4a2';
        ctx.fillRect(-23, -3.5, 2.2, 7.0);
        ctx.fillRect(24, -2.6, 1.8, 5.2);
        const vib = boss.strumPulse * Math.sin(time * 75) * 1.8;
        ctx.strokeStyle = boss.strumPulse > 0.15 ? 'rgba(180, 252, 236, 0.96)' : 'rgba(244, 224, 172, 0.86)';
        ctx.lineWidth = 0.72;
        for (const syOff of [-2.0, -0.7, 0.7, 2.0]) {
          ctx.beginPath();
          ctx.moveTo(-22, syOff);
          ctx.quadraticCurveTo(2, syOff + vib, 24, syOff * 0.75);
          ctx.stroke();
        }
      }
      if (painted) paintMusicianGrip(ctx, f, boss.phase2, qinY - bob, boss.strumPulse, false);
      ctx.restore();
    }
  }

  let instrumentSide = 0, musicianView;
  function drawVerletSilkRibbon(ctx, nodes, isPhase2, sil, time) {
    if (!nodes || nodes.length < 3) return;
    const leftPts = [];
    const rightPts = [];
    for (let i = 0; i < nodes.length; i++) {
      const prev = nodes[Math.max(0, i - 1)];
      const next = nodes[Math.min(nodes.length - 1, i + 1)];
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const u = i / (nodes.length - 1);
      const halfW = (2.6 + Math.sin(u * Math.PI * 0.92) * 5.8) * (1 - u * 0.35);
      leftPts.push([nodes[i].x + nx * halfW, nodes[i].y + ny * halfW]);
      rightPts.push([nodes[i].x - nx * halfW, nodes[i].y - ny * halfW]);
    }

    const head = nodes[0];
    const tail = nodes[nodes.length - 1];
    ctx.save();
    if (sil) {
      ctx.fillStyle = DOMAIN_INK;
    } else {
      const grad = ctx.createLinearGradient(head.x, head.y, tail.x, tail.y);
      if (isPhase2) {
        grad.addColorStop(0, 'rgba(28, 72, 68, 0.90)');
        grad.addColorStop(0.55, 'rgba(38, 114, 102, 0.74)');
        grad.addColorStop(0.85, 'rgba(186, 54, 44, 0.50)');
        grad.addColorStop(1, 'rgba(24, 42, 40, 0.08)');
      } else {
        grad.addColorStop(0, 'rgba(226, 238, 232, 0.86)');
        grad.addColorStop(0.38, 'rgba(92, 168, 152, 0.78)');
        grad.addColorStop(0.78, 'rgba(42, 112, 100, 0.52)');
        grad.addColorStop(1, 'rgba(34, 84, 76, 0.05)');
      }
      ctx.fillStyle = grad;
    }

    ctx.beginPath();
    ctx.moveTo(leftPts[0][0], leftPts[0][1]);
    for (let i = 1; i < leftPts.length; i++) ctx.lineTo(leftPts[i][0], leftPts[i][1]);
    for (let i = rightPts.length - 1; i >= 0; i--) ctx.lineTo(rightPts[i][0], rightPts[i][1]);
    ctx.closePath();
    ctx.fill();

    if (!sil) {
      ctx.strokeStyle = isPhase2 ? 'rgba(246, 214, 146, 0.48)' : 'rgba(224, 250, 242, 0.56)';
      ctx.lineWidth = 1.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(leftPts[0][0], leftPts[0][1]);
      for (let i = 1; i < leftPts.length - 1; i++) ctx.lineTo(leftPts[i][0], leftPts[i][1]);
      ctx.stroke();

      const shimmer = 0.45 + 0.35 * Math.sin(time * 6 + tail.x * 0.03);
      ctx.fillStyle = isPhase2 ? `rgba(218, 84, 68, ${shimmer.toFixed(3)})` : `rgba(88, 174, 156, ${shimmer.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(tail.x + (tail.x - nodes[nodes.length - 2].x) * 0.6, tail.y + (tail.y - nodes[nodes.length - 2].y) * 0.6, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawGroundAttacks(ctx, { viewRect, time = 0, renderMode = 'normal' }) {
    const isDomain = renderMode === 'ink_domain';
    if (!viewRect) return;

    ctx.save();
    for (let i = 0; i < sealZones.length; i++) {
      const sz = sealZones[i];
      if (sz.timer < 0) continue;
      const sy = sz.y - BASE_Z * CLIFF_H;
      if (sz.x < viewRect.x1 - 160 || sz.x > viewRect.x2 + 160 || sy < viewRect.y1 - 160 || sy > viewRect.y2 + 160) continue;

      ctx.save();
      ctx.translate(sz.x, sy);
      if (!sz.detonated) {
        const u = clamp(sz.timer / sz.warnDur, 0, 1);
        const danger = u > 0.76;
        const g = ctx.createRadialGradient(0, 0, 6, 0, 0, sz.r);
        g.addColorStop(0, danger ? `rgba(208, 48, 36, ${(0.24 * u).toFixed(3)})` : `rgba(74, 178, 156, ${(0.18 * u).toFixed(3)})`);
        g.addColorStop(0.75, danger ? `rgba(200, 43, 32, ${(0.10 * u).toFixed(3)})` : `rgba(48, 134, 118, ${(0.08 * u).toFixed(3)})`);
        g.addColorStop(1, 'rgba(48, 134, 118, 0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(0, 0, sz.r, sz.r * 0.48, 0, 0, Math.PI * 2); ctx.fill();

        ctx.strokeStyle = danger ? `rgba(210, 48, 36, ${(0.58 + u * 0.40).toFixed(3)})` : `rgba(44, 138, 122, ${(0.38 + u * 0.44).toFixed(3)})`;
        ctx.lineWidth = danger ? 2.5 : 1.7;
        ctx.setLineDash([14, 7]);
        ctx.lineDashOffset = -time * 42;
        ctx.beginPath(); ctx.ellipse(0, 0, sz.r, sz.r * 0.48, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = danger ? 'rgba(255, 224, 186, 0.78)' : 'rgba(182, 246, 232, 0.62)';
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.ellipse(0, 0, sz.r * (1.02 - u * 0.78), sz.r * 0.48 * (1.02 - u * 0.78), 0, 0, Math.PI * 2); ctx.stroke();

        ctx.font = 'bold 28px "Songti SC", "STSong", serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = danger ? 'rgba(208, 44, 34, 0.94)' : 'rgba(24, 44, 38, 0.80)';
        ctx.fillText(sz.glyph, 0, 0);
      } else {
        const f = clamp(sz.fadeTimer / 0.55, 0, 1);
        ctx.globalAlpha = f;
        ctx.strokeStyle = isDomain ? '#c82b20' : '#1b2e2a';
        ctx.lineWidth = 5.5 * f + 1;
        ctx.beginPath(); ctx.ellipse(0, 0, sz.r * (1.30 - f * 0.25), sz.r * 0.48 * (1.30 - f * 0.25), 0, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = isDomain ? 'rgba(200, 43, 32, 0.26)' : 'rgba(32, 74, 68, 0.26)';
        ctx.beginPath(); ctx.ellipse(0, 0, sz.r, sz.r * 0.48, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    for (let i = 0; i < inkStrings.length; i++) {
      const st = inkStrings[i];
      const y1 = st.y1 - BASE_Z * CLIFF_H - 18;
      const y2 = st.y2 - BASE_Z * CLIFF_H - 18;
      ctx.save();
      if (!st.snapped) {
        const u = clamp(st.timer / st.warnDur, 0, 1);
        const hot = u > 0.76;
        const amp = (2.5 + u * 6.5) * Math.sin(time * 62 + i * 2.3);
        const dx = st.x2 - st.x1;
        const dy = y2 - y1;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        ctx.strokeStyle = hot ? `rgba(208, 44, 34, ${(0.58 + u * 0.4).toFixed(3)})` : `rgba(42, 92, 82, ${(0.38 + u * 0.42).toFixed(3)})`;
        ctx.lineWidth = hot ? 2.6 : 1.45;
        ctx.beginPath();
        const segs = 18;
        for (let s = 0; s <= segs; s++) {
          const t = s / segs;
          const wave = Math.sin(t * Math.PI * 3) * amp;
          const px = st.x1 + dx * t + nx * wave;
          const py = y1 + dy * t + ny * wave;
          if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      } else {
        const u = clamp((st.timer - st.warnDur) / st.activeDur, 0, 1);
        const a = 1 - u;
        ctx.strokeStyle = `rgba(200, 43, 32, ${(a * 0.85).toFixed(3)})`;
        ctx.lineWidth = 8.5 * a + 1.5;
        ctx.beginPath(); ctx.moveTo(st.x1, y1); ctx.lineTo(st.x2, y2); ctx.stroke();
        ctx.strokeStyle = `rgba(255, 248, 228, ${(a * 0.96).toFixed(3)})`;
        ctx.lineWidth = 2.4 * a + 0.5;
        ctx.beginPath(); ctx.moveTo(st.x1, y1); ctx.lineTo(st.x2, y2); ctx.stroke();
      }
      ctx.restore();
    }

    const bs = boss.blinkState;
    if (bs.phase === 'telegraph') {
      const u = clamp(1 - bs.timer / Math.max(0.01, bs.dur), 0, 1);
      const y1 = boss.y - boss.terrainZ * CLIFF_H - 22;
      const y2 = bs.lungeEndY - BASE_Z * CLIFF_H - 22;
      ctx.save();
      ctx.strokeStyle = `rgba(218, 48, 38, ${(0.32 + u * 0.58).toFixed(3)})`;
      ctx.lineWidth = 1.6 + u * 1.8;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.moveTo(boss.x, y1);
      ctx.lineTo(bs.lungeEndX, y2);
      ctx.stroke();
      ctx.setLineDash([]);
      const starR = 10 + Math.sin(u * Math.PI) * 16;
      ctx.strokeStyle = `rgba(255, 246, 224, ${(0.55 + u * 0.45).toFixed(3)})`;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(boss.x - starR, y1 - 14); ctx.lineTo(boss.x + starR, y1 - 14);
      ctx.moveTo(boss.x, y1 - 14 - starR * 0.85); ctx.lineTo(boss.x, y1 - 14 + starR * 0.85);
      ctx.stroke();
      ctx.restore();
    }
    for (let i = 0; i < boss.slashArcs.length; i++) {
      const sa = boss.slashArcs[i];
      const a = clamp(sa.life / sa.maxLife, 0, 1);
      const y1 = sa.y1 - sa.z * CLIFF_H - 28;
      const y2 = sa.y2 - sa.z * CLIFF_H - 28;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(38, 128, 114, ${(a * 0.72).toFixed(3)})`;
      ctx.lineWidth = 10 * a + 2;
      ctx.beginPath(); ctx.moveTo(sa.x1, y1); ctx.lineTo(sa.x2, y2); ctx.stroke();
      ctx.strokeStyle = `rgba(248, 252, 248, ${(a * 0.95).toFixed(3)})`;
      ctx.lineWidth = 3.0 * a + 0.6;
      ctx.beginPath(); ctx.moveTo(sa.x1, y1); ctx.lineTo(sa.x2, y2); ctx.stroke();
      ctx.restore();
    }

    for (let i = 0; i < creekWaves.length; i++) {
      const cw = creekWaves[i];
      const csy = cw.y - BASE_Z * CLIFF_H - 4;
      if (cw.x < viewRect.x1 - 110 || cw.x > viewRect.x2 + 110 || csy < viewRect.y1 - 110 || csy > viewRect.y2 + 110) continue;
      const env = Math.sin(clamp(cw.life / cw.maxLife, 0, 1) * Math.PI);
      ctx.save();
      ctx.translate(cw.x, csy);
      ctx.rotate(cw.angle);
      const wg = ctx.createRadialGradient(0, 0, 6, 0, 0, cw.r);
      wg.addColorStop(0, `rgba(176, 248, 236, ${(0.52 * env).toFixed(3)})`);
      wg.addColorStop(0.55, `rgba(38, 152, 142, ${(0.42 * env).toFixed(3)})`);
      wg.addColorStop(1, 'rgba(24, 92, 88, 0)');
      ctx.fillStyle = wg;
      ctx.beginPath(); ctx.arc(0, 0, cw.r, 0, Math.PI * 2); ctx.fill();
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(234, 254, 250, ${(0.88 * env).toFixed(3)})`;
      ctx.lineWidth = 3.8;
      ctx.beginPath(); ctx.arc(-4, 0, cw.r * 0.64, -1.05, 1.05); ctx.stroke();
      ctx.strokeStyle = `rgba(34, 118, 108, ${(0.68 * env).toFixed(3)})`;
      ctx.lineWidth = 6.5;
      ctx.beginPath(); ctx.arc(-14, 0, cw.r * 0.54, -0.88, 0.88); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function collectBossDrawable(drawQueue, { viewRect, hero = null, lockedTarget = null, time = 0, silhouetteOnly = false, renderMode = 'normal' }) {
    const isDomain = renderMode === 'ink_domain';
    const sil = silhouetteOnly || isDomain;
    const sy = boss.y - boss.terrainZ * CLIFF_H;
    if (boss.x < viewRect.x1 - 260 || boss.x > viewRect.x2 + 260 || sy < viewRect.y1 - 260 || sy > viewRect.y2 + 260) return;

    drawQueue.push({
      y: boss.y,
      draw: (ctx) => {
        if (boss.vanished) {
          if (!sil && boss.blinkState.phase === 'vanish') {
            const tx = boss.blinkState.targetX;
            const ty = boss.blinkState.targetY - BASE_Z * CLIFF_H - 18;
            const u = clamp(1 - boss.blinkState.timer / Math.max(0.01, boss.blinkState.dur), 0, 1);
            ctx.save();
            ctx.translate(tx, ty);
            ctx.strokeStyle = `rgba(68, 168, 148, ${(0.22 + u * 0.42).toFixed(3)})`;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.ellipse(0, 14, 34 * (1 - u * 0.45), 14 * (1 - u * 0.45), 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
          return;
        }


        const bob = Math.sin(time * 3.2) * 2.2;
        const hover = boss.hoverOffset || 0;
        const isStag = boss.animState === 'staggered';
        const isDaggerPose = boss.animState === 'dagger_telegraph' || boss.animState === 'dagger_lunge';
        // Keep the zither and both hands on the same side around due north/south.
        if (!instrumentSide || isDaggerPose || Math.abs(Math.cos(boss.facing)) > .25) {
          instrumentSide = boss.faceSign || -1;
        }
        const f = instrumentSide;
        musicianView = facingOctant(boss.facing, musicianView);
        const isLocked = lockedTarget === boss;

        ctx.save();
        if (!sil) {
          for (let k = 0; k < boss.afterimages.length; k++) {
            const af = boss.afterimages[k];
            const afSy = af.y - af.z * CLIFF_H - (af.hover || 0);
            ctx.save();
            ctx.globalAlpha = (af.life / af.maxLife) * 0.36;
            ctx.fillStyle = boss.phase2 ? '#1e3c38' : '#2c544e';
            ctx.beginPath(); ctx.ellipse(af.x, afSy - 32, 16, 28, 0, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
          }
        }

        drawVerletSilkRibbon(ctx, ribbonL, boss.phase2, sil, time);
        drawVerletSilkRibbon(ctx, ribbonR, boss.phase2, sil, time + 1.3);

        ctx.translate(boss.x, sy);
        const shScale = clamp(1 - hover / 75, 0.48, 1);
        ctx.fillStyle = `rgba(18, 22, 20, ${(0.34 * shScale).toFixed(3)})`;
        ctx.beginPath(); ctx.ellipse(0, 4, 26 * shScale, 9 * shScale, 0, 0, Math.PI * 2); ctx.fill();

        if (isLocked && !silhouetteOnly) {
          ctx.strokeStyle = '#c83428'; ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.ellipse(0, 4, 30, 11, 0, 0, Math.PI * 2); ctx.stroke();
        }

        ctx.translate(0, -hover + (isStag ? 10 : 0));
        if (isDaggerPose) {
          ctx.rotate(f * (boss.animState === 'dagger_lunge' ? 0.24 : 0.14));
        }

        if (boss.awake && boss.aegis > 0 && !isStag && !isDaggerPose && !silhouetteOnly) {
          const aRatio = clamp(boss.aegis / boss.maxAegis, 0.15, 1);
          ctx.save();
          ctx.strokeStyle = isDomain ? `rgba(200, 43, 32, ${(0.45 * aRatio).toFixed(3)})` : `rgba(88, 198, 174, ${(0.52 * aRatio).toFixed(3)})`;
          ctx.lineWidth = 1.8;
          ctx.setLineDash([12, 8]);
          ctx.beginPath(); ctx.ellipse(0, -34, 36, 44, 0, 0, Math.PI * 2); ctx.stroke();
          ctx.setLineDash([]);
          ctx.font = 'bold 11px "Songti SC", serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = isDomain ? '#c82b20' : `rgba(194, 246, 232, ${(0.85 * aRatio).toFixed(3)})`;
          for (let g = 0; g < 5; g++) {
            const a = time * (boss.phase2 ? 1.8 : 1.1) + (g / 5) * Math.PI * 2;
            ctx.fillText(PENTATONIC_GLYPHS[g], Math.cos(a) * 38, -34 + Math.sin(a) * 20);
          }
          ctx.restore();
        }

        const sleeveSway = Math.sin(time * (boss.phase2 ? 6.2 : 3.2)) * (boss.phase2 ? 12 : 6) + boss.strumPulse * 10;
        const slvGrad = ctx.createLinearGradient(0, -48 + bob, 0, -14 + bob);
        if (boss.hitFlash > 0) {
          slvGrad.addColorStop(0, '#fff6dc'); slvGrad.addColorStop(1, '#f4e2b8');
        } else if (sil) {
          slvGrad.addColorStop(0, DOMAIN_INK); slvGrad.addColorStop(1, DOMAIN_INK);
        } else if (boss.phase2) {
          slvGrad.addColorStop(0, '#365450'); slvGrad.addColorStop(1, '#192a28');
        } else {
          slvGrad.addColorStop(0, '#e8ece6'); slvGrad.addColorStop(1, '#98bab0');
        }
        ctx.fillStyle = slvGrad;
        ctx.beginPath();
        ctx.moveTo(-8, -46 + bob);
        ctx.quadraticCurveTo(-26, -42 + bob - boss.strumPulse * 6, -37 + sleeveSway * 0.35, -18 + bob);
        ctx.quadraticCurveTo(-20, -13 + bob, -7, -26 + bob);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(8, -46 + bob);
        ctx.quadraticCurveTo(26, -42 + bob - boss.strumPulse * 6, 37 - sleeveSway * 0.35, -18 + bob);
        ctx.quadraticCurveTo(20, -13 + bob, 7, -26 + bob);
        ctx.closePath();
        ctx.fill();

        // Both hands live in instrument space. Sort the entire group, including
        // the dagger grip, behind the robe when the musician faces away.
        const behindRobe = musicianView >= 5 && !sil && !(boss.hitFlash > 0);
        if (behindRobe) drawInstrument(ctx, f, bob, time, sil, true, isDaggerPose);
        const robeG = ctx.createLinearGradient(0, -52 + bob, 0, 6);
        if (boss.hitFlash > 0) {
          robeG.addColorStop(0, '#fff6dc');
          robeG.addColorStop(1, '#f2e0b6');
        } else if (sil) {
          robeG.addColorStop(0, DOMAIN_INK);
          robeG.addColorStop(1, DOMAIN_INK);
        } else if (boss.phase2) {
          robeG.addColorStop(0, '#dfe8e4');
          robeG.addColorStop(0.42, '#4a7a72');
          robeG.addColorStop(0.80, '#1e3a38');
          robeG.addColorStop(1, '#121d1c');
        } else {
          robeG.addColorStop(0, '#f0ede4');
          robeG.addColorStop(0.55, '#dde3dc');
          robeG.addColorStop(0.84, '#4c6d68');
          robeG.addColorStop(1, '#1d2d2c');
        }
        ctx.fillStyle = robeG;
        ctx.beginPath();
        ctx.moveTo(-7, -48 + bob);
        ctx.quadraticCurveTo(-5.5, -34 + bob, -6.5, -26 + bob);
        ctx.quadraticCurveTo(-15, -10 + bob * 0.3, -23 - f * 4, 5);
        ctx.quadraticCurveTo(0, 9, 21 - f * 3, 5);
        ctx.quadraticCurveTo(14, -10 + bob * 0.3, 6.5, -26 + bob);
        ctx.quadraticCurveTo(5.5, -34 + bob, 7, -48 + bob);
        ctx.closePath();
        ctx.fill();

        if (!sil) {
          ctx.strokeStyle = 'rgba(34, 56, 52, 0.72)'; ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(-6, -47 + bob); ctx.lineTo(3, -32 + bob);
          ctx.moveTo(6, -47 + bob); ctx.lineTo(-2, -35 + bob);
          ctx.stroke();

          ctx.fillStyle = boss.phase2 ? '#8f2c24' : '#2d6e62';
          ctx.beginPath();
          ctx.moveTo(-6.8, -29 + bob); ctx.lineTo(6.8, -29 + bob);
          ctx.lineTo(7.4, -24 + bob); ctx.lineTo(-7.4, -24 + bob);
          ctx.closePath(); ctx.fill();
          ctx.strokeStyle = boss.phase2 ? 'rgba(228, 178, 92, 0.85)' : 'rgba(46, 118, 102, 0.85)'; ctx.lineWidth = 2.0;
          ctx.beginPath(); ctx.moveTo(2, -24 + bob); ctx.quadraticCurveTo(5 + sleeveSway * 0.2, -12, 3 + sleeveSway * 0.3, 0); ctx.stroke();
        }

        ctx.strokeStyle = '#181412'; ctx.lineWidth = 2; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-f * 3, -57 + bob);
        ctx.quadraticCurveTo(-f * 15, -46 + bob, -f * 22 + sleeveSway * 0.45, -27 + bob);
        ctx.moveTo(-f * 5, -55 + bob);
        ctx.quadraticCurveTo(-f * 11, -43 + bob, -f * 14 + sleeveSway * 0.3, -30 + bob);
        ctx.stroke();
        const painted = !sil && !(boss.hitFlash > 0) && paintMusician(ctx, f, bob, boss.phase2, musicianView);
        if (!painted) {
          ctx.fillStyle = sil ? DOMAIN_INK : '#f2e6d4';
          ctx.beginPath(); ctx.ellipse(0, -56 + bob, 5.2, 6.0, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#181412';
          ctx.beginPath(); ctx.arc(0, -58.5 + bob, 5.8, Math.PI, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.ellipse(0, -64 + bob, 3.6, 2.8, 0, 0, Math.PI * 2); ctx.fill();
          if (!sil) {
            ctx.strokeStyle = '#b4ece0'; ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.moveTo(-10, -63 + bob); ctx.lineTo(10, -65 + bob); ctx.stroke();
          }
        }

        if (!behindRobe) drawInstrument(ctx, f, bob, time, sil, painted, isDaggerPose);

        if (isStag && !silhouetteOnly) {
          const p = 0.85 + Math.sin(time * 12) * 0.15;
          ctx.fillStyle = 'rgba(220, 42, 32, 0.88)';
          ctx.beginPath(); ctx.arc(0, -34, 6.2 * p, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#ff6a52'; ctx.lineWidth = 2.0;
          ctx.beginPath(); ctx.arc(0, -34, 13 * p, 0, Math.PI * 2); ctx.stroke();
          if (hero && Math.hypot(hero.x - boss.x, hero.y - boss.y) <= 135) {
            ctx.font = 'bold 12px "Songti SC", serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = '#ffe5a8';
            ctx.fillText('E · 断弦破音', 0, -76);
          }
        }

        if (boss.murmur && boss.murmur.life > 0 && !silhouetteOnly) {
          const ma = Math.min(1, boss.murmur.life / 0.45);
          ctx.globalAlpha = ma;
          ctx.font = '11.5px "Songti SC", "STSong", serif';
          ctx.textAlign = 'center';
          const mw = ctx.measureText(boss.murmur.text).width + 20;
          ctx.fillStyle = 'rgba(18, 22, 20, 0.84)';
          ctx.strokeStyle = 'rgba(134, 212, 192, 0.65)';
          ctx.lineWidth = 1.1;
          ctx.beginPath(); ctx.roundRect(-mw * 0.5, -96, mw, 22, 5); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#e8f6f0';
          ctx.fillText(boss.murmur.text, 0, -81);
        }
        ctx.restore();
      },
    });
  }

  function drawProjectilesOverlay(ctx, { viewRect, silhouetteOnly = false, renderMode = 'normal' }) {
    const isDomain = renderMode === 'ink_domain';
    if (!viewRect) return;

    ctx.save();
    for (let i = 0; i < sonicBlades.length; i++) {
      const sb = sonicBlades[i];
      const sy = sb.y - BASE_Z * CLIFF_H - 28;
      if (sb.x < viewRect.x1 - 110 || sb.x > viewRect.x2 + 110 || sy < viewRect.y1 - 110 || sy > viewRect.y2 + 110) continue;
      const isHero = sb.team === 'hero';

      if (!silhouetteOnly && sb.trail && sb.trail.length >= 2) {
        ctx.save();
        ctx.lineCap = 'round';
        for (let t = 1; t < sb.trail.length; t++) {
          const p0 = sb.trail[t - 1];
          const p1 = sb.trail[t];
          const u = t / sb.trail.length;
          ctx.strokeStyle = isHero
            ? `rgba(246, 214, 122, ${(u * 0.42).toFixed(3)})`
            : `rgba(74, 174, 154, ${(u * 0.34).toFixed(3)})`;
          ctx.lineWidth = 1.2 + u * 5.2;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y - BASE_Z * CLIFF_H - 28);
          ctx.lineTo(p1.x, p1.y - BASE_Z * CLIFF_H - 28);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.save();
      ctx.translate(sb.x, sy);
      ctx.rotate(sb.angle);

      if (silhouetteOnly) {
        ctx.fillStyle = DOMAIN_INK;
        ctx.beginPath();
        ctx.arc(0, 0, 18, -1.1, 1.1);
        ctx.quadraticCurveTo(6, 0, 0, -16);
        ctx.fill();
      } else {
        const halo = ctx.createRadialGradient(4, 0, 2, -2, 0, 34);
        if (isHero) {
          halo.addColorStop(0, 'rgba(255, 244, 198, 0.56)');
          halo.addColorStop(0.55, 'rgba(240, 196, 86, 0.24)');
          halo.addColorStop(1, 'rgba(240, 196, 86, 0)');
        } else {
          halo.addColorStop(0, isDomain ? 'rgba(218, 52, 42, 0.46)' : 'rgba(148, 238, 218, 0.46)');
          halo.addColorStop(0.55, isDomain ? 'rgba(180, 36, 28, 0.20)' : 'rgba(42, 124, 112, 0.22)');
          halo.addColorStop(1, 'rgba(32, 92, 84, 0)');
        }
        ctx.fillStyle = halo;
        ctx.beginPath(); ctx.arc(-2, 0, 34, 0, Math.PI * 2); ctx.fill();

        ctx.lineCap = 'round';
        ctx.strokeStyle = isHero ? 'rgba(244, 204, 96, 0.48)' : 'rgba(46, 134, 120, 0.44)';
        ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(-11, 0, 24, -0.92, 0.92); ctx.stroke();

        ctx.fillStyle = isHero ? '#e8b948' : (isDomain ? '#c82b20' : '#1f443e');
        ctx.beginPath();
        ctx.moveTo(19, 0);
        ctx.quadraticCurveTo(9, -24, -10, -28);
        ctx.quadraticCurveTo(5, -10, 11, 0);
        ctx.quadraticCurveTo(5, 10, -10, 28);
        ctx.quadraticCurveTo(9, 24, 19, 0);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = isHero ? '#fff9de' : '#a6f6e4';
        ctx.lineWidth = 1.9;
        ctx.beginPath(); ctx.arc(-2, 0, 19, -0.82, 0.82); ctx.stroke();

        ctx.fillStyle = isHero ? 'rgba(255, 244, 192, 0.78)' : 'rgba(164, 244, 228, 0.74)';
        ctx.beginPath();
        ctx.arc(-8, -16, 1.8, 0, Math.PI * 2);
        ctx.arc(-14, 14, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (!silhouetteOnly && !isDomain) {
      ctx.font = 'bold 13px "Songti SC", serif';
      ctx.textAlign = 'center';
      for (let i = 0; i < inkNotes.length; i++) {
        const nt = inkNotes[i];
        const a = Math.sin(clamp(nt.life / nt.maxLife, 0, 1) * Math.PI) * 0.72;
        ctx.fillStyle = `rgba(54, 134, 118, ${a.toFixed(3)})`;
        ctx.fillText(nt.glyph, nt.x, nt.y);
      }
    }
    ctx.restore();
  }

  /** 供「万物墨录」图鉴直接渲染琴魔·素商实机真容（零代码重复，安全快照恢复！） */
  function drawPreview(ctx, cx, cy, { time = 0, phase2 = false, faceSign = -1, facing = null, dagger = false, silhouetteOnly = false, renderMode = 'normal' } = {}) {
    const snap = {
      x: boss.x, y: boss.y, terrainZ: boss.terrainZ, faceSign: boss.faceSign,
      phase2: boss.phase2, awake: boss.awake, vanished: boss.vanished,
      hoverOffset: boss.hoverOffset, animState: boss.animState, aegis: boss.aegis,
      afterimages: boss.afterimages,
    };
    const savedSide = instrumentSide, savedView = musicianView, savedFacing = boss.facing;
    const rLSnap = ribbonL.map((n) => ({ x: n.x, y: n.y, ox: n.ox, oy: n.oy }));
    const rRSnap = ribbonR.map((n) => ({ x: n.x, y: n.y, ox: n.ox, oy: n.oy }));
    try {
      boss.x = cx;
      boss.y = cy;
      boss.terrainZ = 0;
      instrumentSide = boss.faceSign = faceSign;
      boss.facing = Number.isFinite(facing) ? facing : (faceSign === 1 ? 0 : Math.PI);
      boss.phase2 = Boolean(phase2);
      boss.awake = true;
      boss.vanished = false;
      boss.hoverOffset = phase2 ? (16 + Math.sin(time * 3.0) * 4) : (4 + Math.sin(time * 2.2) * 2);
      boss.animState = dagger ? 'dagger_lunge' : 'idle';
      boss.aegis = boss.maxAegis;
      boss.afterimages = [];
      for (let i = 0; i < ribbonL.length; i++) {
        const u = i / Math.max(1, ribbonL.length - 1);
        const dir = faceSign >= 0 ? -1 : 1;
        ribbonL[i].x = cx + dir * (12 + u * 48) + Math.sin(time * 3.5 - i * 0.7) * (6 * u);
        ribbonL[i].y = cy - 46 - boss.hoverOffset + u * 24 + Math.cos(time * 2.8 - i * 0.6) * (4 * u);
        ribbonR[i].x = cx + dir * (18 + u * 54) + Math.cos(time * 3.2 - i * 0.7) * (7 * u);
        ribbonR[i].y = cy - 42 - boss.hoverOffset + u * 30 + Math.sin(time * 3.1 - i * 0.6) * (5 * u);
      }
      const q = [];
      collectBossDrawable(q, {
        viewRect: { x1: cx - 500, x2: cx + 500, y1: cy - 500, y2: cy + 500 },
        time,
        silhouetteOnly,
        renderMode,
      });
      for (let i = 0; i < q.length; i++) q[i].draw(ctx);
    } finally {
      instrumentSide = savedSide;
      musicianView = savedView;
      boss.facing = savedFacing;
      boss.x = snap.x; boss.y = snap.y; boss.terrainZ = snap.terrainZ; boss.faceSign = snap.faceSign;
      boss.phase2 = snap.phase2; boss.awake = snap.awake; boss.vanished = snap.vanished;
      boss.hoverOffset = snap.hoverOffset; boss.animState = snap.animState; boss.aegis = snap.aegis;
      boss.afterimages = snap.afterimages;
      for (let i = 0; i < ribbonL.length; i++) Object.assign(ribbonL[i], rLSnap[i]);
      for (let i = 0; i < ribbonR.length; i++) Object.assign(ribbonR[i], rRSnap[i]);
    }
  }

  return {
    boss,
    sonicBlades,
    inkStrings,
    sealZones,
    creekWaves,
    reset,
    startDuel,
    forceMove,
    applyDamageToBoss,
    update,
    drawGroundAttacks,
    collectBossDrawable,
    drawProjectilesOverlay,
    drawPreview,
  };
}
