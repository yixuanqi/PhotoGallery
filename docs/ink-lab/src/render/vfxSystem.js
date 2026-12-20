// 水墨战斗特效、震屏慢放与事件分发子系统（从 main.js 拆分）
import { INK } from './brushEngine.js';
import { clamp, lerp } from '../core/math.js';
import { CLIFF_H, resolveBasinAtPoint } from '../terrain/continentSpec.js';
import { buildFactsProxy } from '../world/continentWorld.js';
import {
  applyEnvHazardToEnemy,
  applyHitToEnemy,
  setEnemyMurmur,
  triggerEnemySuspicion,
} from '../combat/enemyRig.js';
import { startCombatAction } from '../combat/skeletonRig.js';
import {
  igniteFireAt,
  spawnMiasmaCloud,
  resolveWeaponEnvHits,
  shatterTempIceNear,
  spawnEnemyArrow,
  spawnEnemyHook,
  spawnFireBomb,
  spawnHazardStrike,
  spawnStageRelic,
  spawnSwordWave,
  spawnTempIceAt,
  spawnWaterRipple,
} from '../world/worldStage.js';

export function installVfxSystem(app) {
  const fx = {
    hitstop: 0,
    shadowSlow: 0,
    shake: 0,
    shakeDir: 1,
    camKickX: 0,
    camKickY: 0,
    camZoomPulse: 0,
    flashPulse: 0,
    inkContrastFlash: 0,
    impactFrame: 0,       // 2~3 帧高对比黑白水墨定格闪帧（处决/破势/弹反）
    hurtVignette: 0,      // 主角受击赤墨暗角脉冲
    healVignette: 0,      // 饮酒回气暖金翠微晕
    inkFlicks: [],
    shards: [],
    dustPuffs: [],
    plumes: [],
    cracks: [],
    clashes: [],
    cutFlashes: [],       // 斩击命中瞬间斜穿身躯的刀光切口
    shockwaves: [],       // 破防/弹反/崩势/爆燃/狂势 扩散水墨气浪环
    healWisps: [],        // 饮酒/拾取葫芦 上升暖金气丝
    titleTimer: 0,
    titleMaxDur: 2.6,
    titleMain: '',
    titleSub: '',
    titleSeal: '',
    inkDomain: {
      active: false,
      expanding: false,
      dissolving: false,
      progress: 0,
      bossId: null,
      label: '',
      originX: 0,
      originY: 0,
    },
  };

  function showAreaTitle(main, sub = '', dur = 2.6, opts = null) {
    fx.titleMain = main || '';
    fx.titleSub = sub || '';
    fx.titleTimer = dur;
    fx.titleMaxDur = Math.max(0.2, dur);
    fx.titleSeal = (opts && opts.seal) ? String(opts.seal) : '';
  }

  function vfxLiftAt(x, y) {
    if (app.worldState.activeCave || !app.continent || !Number.isFinite(x) || !Number.isFinite(y)) return 0;
    const fp = buildFactsProxy(app.worldFacts);
    const z = app.continent.heightCache.sampleWalkableZ(x, y, fp);
    return z * CLIFF_H;
  }

  function spawnClash(x, y, { duration = 0.28, perfect = false } = {}) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const dur = Number.isFinite(duration) && duration > 0.02 ? duration : 0.28;
    const sy = y - vfxLiftAt(x, y);
    fx.clashes.push({ x, y: sy, elapsed: 0, duration: dur, perfect });
  }

  function spawnCrack(x, y, { faceSign = 1, angle = null, scale = 1.0, life = 2.8 } = {}) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const sc = Number.isFinite(scale) && scale > 0.05 ? scale : 1.0;
    const lf = Number.isFinite(life) && life > 0.05 ? life : 2.8;
    const sy = y - vfxLiftAt(x, y);
    fx.cracks.push({ x, y: sy, faceSign, angle: Number.isFinite(angle) ? angle : null, scale: sc, life: lf, maxLife: lf });
    if (fx.cracks.length > 8) fx.cracks.shift();
  }

  function spawnPlume(x, y, { faceSign = 1, angle = null, heavy = false, duration = 0.44 } = {}) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const dur = Number.isFinite(duration) && duration > 0.02 ? duration : 0.44;
    const sy = y - vfxLiftAt(x, y);
    fx.plumes.push({ x, y: sy, faceSign, angle: Number.isFinite(angle) ? angle : null, heavy, elapsed: 0, duration: dur });
  }

  function spawnCutFlash(x, y, faceSign, { heavy = false, execution = false, color = INK.CINNABAR, angle = null } = {}) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const sy = y - vfxLiftAt(x, y);
    const baseAng = Number.isFinite(angle)
      ? angle
      : (faceSign === 1 ? -0.48 : Math.PI + 0.48) + (Math.random() - 0.5) * 0.42;
    fx.cutFlashes.push({
      x, y: sy, angle: baseAng,
      heavy, execution, color,
      elapsed: 0,
      duration: execution ? 0.34 : heavy ? 0.25 : 0.17,
    });
    if (fx.cutFlashes.length > 14) fx.cutFlashes.shift();
  }

  function spawnShockwave(x, y, { maxR = 92, color = INK.GOLD, inkColor = INK.CHAR, heavy = false, squashY = 1.0, duration = 0.32 } = {}) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const mr = Number.isFinite(maxR) && maxR > 2 ? maxR : 92;
    const sq = Number.isFinite(squashY) && squashY > 0.05 ? squashY : 1.0;
    const dur = Number.isFinite(duration) && duration > 0.02 ? duration : 0.32;
    const sy = y - vfxLiftAt(x, y);
    fx.shockwaves.push({ x, y: sy, maxR: mr, color, inkColor, heavy, squashY: sq, elapsed: 0, duration: dur });
    if (fx.shockwaves.length > 12) fx.shockwaves.shift();
  }

  function spawnHealWisps(x, y, count = 12) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const sy = y - vfxLiftAt(x, y);
    for (let i = 0; i < count; i++) {
      const maxL = 0.55 + Math.random() * 0.40;
      fx.healWisps.push({
        x: x + (Math.random() - 0.5) * 44,
        y: sy - Math.random() * 32,
        vx: (Math.random() - 0.5) * 28,
        vy: -(70 + Math.random() * 95),
        r: 2.2 + Math.random() * 2.8,
        color: i % 2 === 0 ? '#b2e89c' : '#ffe696',
        life: maxL, maxLife: maxL,
      });
    }
    if (fx.healWisps.length > 64) fx.healWisps.splice(0, fx.healWisps.length - 64);
  }

  function spawnInkFlicks(x, y, faceSign, count, accentColor = INK.CINNABAR, speedScale = 1.0, upwardBias = 70, angle = null) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const sy = y - vfxLiftAt(x, y);
    const baseAng = Number.isFinite(angle)
      ? angle
      : (faceSign === 1 ? -0.35 : Math.PI + 0.35);
    const spScale = Number.isFinite(speedScale) ? speedScale : 1.0;
    const upBias = Number.isFinite(upwardBias) ? upwardBias : 70;
    for (let i = 0; i < count; i++) {
      const ang = baseAng + (Math.random() - 0.5) * 2.05;
      const spd = (150 + Math.random() * 340) * spScale;
      const maxL = 0.24 + Math.random() * 0.26;
      fx.inkFlicks.push({
        x, y: sy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - upBias,
        len: 8 + Math.random() * 14,
        thick: 1.5 + Math.random() * 2.4,
        color: i % 3 === 0 ? accentColor : INK.CHAR,
        life: maxL, maxLife: maxL,
      });
    }
    if (fx.inkFlicks.length > 120) fx.inkFlicks.splice(0, fx.inkFlicks.length - 120);
  }

  /** 细腻温润的余烬火星粒子（专用于火焰灼烧/蓄爆/献祭：绝不混入长黑针刺！） */
  function spawnEmberSparks(x, y, count = 8, { speedScale = 0.72, upwardBias = 68, hot = false } = {}) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const sy = y - vfxLiftAt(x, y);
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 2.4;
      const spd = (55 + Math.random() * 115) * speedScale;
      const maxL = 0.28 + Math.random() * 0.28;
      const col = hot
        ? (i % 2 === 0 ? '#fff2b0' : '#ff9832')
        : (i % 3 === 0 ? '#ffe082' : (i % 3 === 1 ? '#ff8428' : '#e03e18'));
      fx.inkFlicks.push({
        x: x + (Math.random() - 0.5) * 18,
        y: sy + (Math.random() - 0.5) * 14,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - upwardBias,
        len: 3.2 + Math.random() * 4.2,
        thick: 0.95 + Math.random() * 0.85,
        color: col,
        isEmber: true,
        life: maxL,
        maxLife: maxL,
      });
    }
    if (fx.inkFlicks.length > 120) fx.inkFlicks.splice(0, fx.inkFlicks.length - 120);
  }

  function spawnSlamDebris(x, y, faceSign, heavy, angle = null) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const sy = y - vfxLiftAt(x, y);
    const f = faceSign || 1;
    const ang = Number.isFinite(angle) ? angle : (f === 1 ? 0 : Math.PI);
    const dirX = Math.cos(ang), dirY = Math.sin(ang);
    const shardCount = heavy ? 13 : 8;
    for (let i = 0; i < shardCount; i++) {
      const fwdSpd = 45 + Math.random() * 255;
      const vx = dirX * fwdSpd + (Math.random() - 0.5) * 150;
      const vy = -(185 + Math.random() * (heavy ? 310 : 215)) + dirY * 65;
      const maxL = 0.55 + Math.random() * 0.36;
      fx.shards.push({
        x: x + (Math.random() - 0.5) * 26, y: sy - 2, groundY: sy + dirY * 12 + (Math.random() - 0.5) * 10,
        vx, vy, rot: Math.random() * Math.PI * 2, vrot: (Math.random() - 0.5) * 18,
        size: (heavy ? 3.8 : 2.6) + Math.random() * 4.4, life: maxL, maxLife: maxL,
      });
    }
    const puffCount = heavy ? 10 : 6;
    for (let i = 0; i < puffCount; i++) {
      const side = (i % 2 === 0 ? 1 : -1);
      const latX = -dirY * side, latY = dirX * side;
      const maxL = 0.44 + Math.random() * 0.34;
      fx.dustPuffs.push({
        x: x + latX * (6 + Math.random() * 24) + dirX * 8,
        y: sy - 4 + latY * (4 + Math.random() * 14) + dirY * 6,
        vx: latX * (55 + Math.random() * 120) + dirX * 55,
        vy: -(20 + Math.random() * 64) + dirY * 38,
        r: (10 + Math.random() * 14) * (heavy ? 1.24 : 0.92), grow: 36 + Math.random() * 28,
        dark: i % 3 === 0, life: maxL, maxLife: maxL,
      });
    }
    if (fx.dustPuffs.length > 80) fx.dustPuffs.splice(0, fx.dustPuffs.length - 80);
  }

  function audioPanAt(wx) {
    if (!Number.isFinite(wx)) return 0;
    return clamp((wx - app.camX) / Math.max(320, app.viewW * 0.55), -0.65, 0.65);
  }

  /** 严格 2D 欧氏距离听距裁切与平滑衰减（彻底杜绝屏幕外 NPC 在同 X 列满音量发声！） */
  function spatialAudioOpts(wx, wy, maxDist = 420) {
    if (!app.hero || !Number.isFinite(wx) || !Number.isFinite(wy)) {
      return { pan: audioPanAt(wx), gain: 1.0, dist: 0 };
    }
    const d = Math.hypot(app.hero.x - wx, app.hero.y - wy);
    if (d >= maxDist) return null;
    const gain = Math.pow(clamp(1 - d / maxDist, 0, 1), 1.45);
    return { pan: audioPanAt(wx), gain, dist: Math.round(d) };
  }

  function kickCamera(angle, power = 9) {
    const a = typeof angle === 'number' ? angle : (app.hero ? app.hero.facing : 0);
    fx.camKickX = clamp(fx.camKickX + Math.cos(a) * power, -22, 22);
    fx.camKickY = clamp(fx.camKickY + Math.sin(a) * power * 0.75, -18, 18);
  }

  function resolveFootSurface(ev) {
    if (!ev) return 'sand';
    if (ev.onBridge) {
      const ds = ev.deckSurface;
      return (ds === 'wood' || ds === 'plank' || ds === 'bamboo') ? 'wood' : 'stone';
    }
    if (ev.inWater) return 'water';
    if (ev.onIce) return 'ice';
    if (app.worldState && app.worldState.activeCave) return 'stone';
    let basinId = ev.basinId || null;
    if (!basinId && Number.isFinite(ev.x) && Number.isFinite(ev.y)) {
      const b = resolveBasinAtPoint(ev.x, ev.y);
      if (b && b.id) basinId = b.id;
    }
    if (!basinId && app.worldState) basinId = app.worldState.currentRegion || null;
    if (basinId === 'north_snow' || basinId === 'ne_transition' || basinId === '0,-2' || basinId === '1,-2') {
      return 'ice';
    }
    if (basinId === 'grassland' || basinId === 'rainforest' || basinId === 'marsh_pass') {
      return 'grass';
    }
    if (
      basinId === 'citadel' || basinId === 'citadel_stairs'
      || basinId === 'thunder_plateau' || basinId === 'thunder_gorge'
      || basinId === 'se_transition'
      || basinId === '0,2' || basinId === '1,2' || basinId === '3,0' || basinId === '4,0'
    ) {
      return 'stone';
    }
    return 'sand';
  }

  function handleEffect(ev) {
    fx.hitstop = Math.max(fx.hitstop, Math.min(0.15, (ev.hitstop || 0) * 0.72));
    fx.shake = Math.max(fx.shake, ev.shake || 0);
    fx.shakeDir = ev.faceSign || 1;
    fx.camZoomPulse = Math.max(fx.camZoomPulse, ev.zoom || 0);

    if (ev.type === 'crouch_toggle') {
      app.audio.play('crouch_toggle', { crouching: Boolean(ev.crouching), pan: 0 });
    } else if (ev.type === 'dash') {
      const surf = resolveFootSurface(ev);
      app.audio.play('dash', { surface: surf, silent: Boolean(ev.silent), pan: 0 });
      if (!ev.silent) {
        const backX = -Math.cos(ev.angle || 0);
        const backY = -Math.sin(ev.angle || 0);
        spawnInkFlicks(ev.x + backX * 8, ev.y + 2, backX >= 0 ? 1 : -1, 5, '#b8a88e', 0.72, 26, Math.atan2(backY, backX));
      }
    } else if (ev.type === 'move_stop') {
      const surf = resolveFootSurface(ev);
      app.audio.play('move_stop', { surface: surf, pan: 0, dist: 0 });
    } else if (ev.type === 'footstep') {
      const surf = resolveFootSurface(ev);
      app.audio.play('footstep', {
        surface: surf,
        run: Boolean(ev.run),
        stealth: Boolean(ev.stealth),
        foot: ev.foot || null,
        pan: 0,
        dist: 0,
      });
    } else if (ev.type === 'slash_light' || ev.type === 'enemy_whoosh_light') {
      const panVal = audioPanAt(ev.x);
      if (ev.type === 'enemy_whoosh_light' && ev.moveId && (ev.moveId === 'lql_fan_flurry' || ev.moveId === 'lql_jade_sweep' || ev.moveId === 'lql_venom_dive' || ev.moveId === 'cw_gale_follow' || ev.moveId === 'cw_step_lunge' || ev.moveId === 'tl_volt_cleave' || ev.moveId === 'tl_thunder_dive')) {
        app.audio.play(ev.moveId, { pan: panVal });
      } else if (ev.type === 'enemy_whoosh_light' && ev.moveId && (ev.moveId === 'xw_ceremonial_follow' || ev.moveId === 'xw_counter_riposte' || ev.moveId === 'xw_rapid_duel_flurry' || ev.moveId === 'xw_rapid_duel_mid')) {
        app.audio.play('xw_duel_flurry', { pan: panVal });
      } else if (ev.type === 'enemy_whoosh_light' && ev.moveId === 'xw_ink_surge_sweep') {
        app.audio.play('xw_ink_surge', { pan: panVal });
      } else if (ev.type === 'enemy_whoosh_light' && ev.moveId === 'modao_pommel_bash') {
        app.audio.play('pei_pommel_thud', { pan: panVal });
      } else if (ev.type === 'enemy_whoosh_light' && ev.moveId === 'modao_backstep_drag') {
        app.audio.play('pei_backstep_drag', { pan: panVal });
      } else if (ev.type === 'enemy_whoosh_light' && ev.archetype === 'general') {
        app.audio.play('pei_modao_sweep', { pan: panVal });
      } else if (ev.type === 'enemy_whoosh_light' && ev.archetype === 'chiwei') {
        app.audio.play('chiwei_twin_slice', { pan: panVal });
      } else if (ev.type === 'enemy_whoosh_light' && ev.archetype === 'shen') {
        app.audio.play('shen_swift_blade', { pan: panVal });
      } else if (ev.type === 'enemy_whoosh_light' && (ev.archetype === 'steppe_wolf' || ev.archetype === 'mire_toad')) {
        app.audio.play('beast_wolf_growl', { pan: panVal });
      } else {
        app.audio.play('slash_light', { pan: panVal });
        if (ev.type === 'slash_light' && app.hero && app.hero.combat?.activeMove?.id === 'slash_2') {
          app.audio.play('vocal_kiai_light', { pan: panVal });
        }
      }
      if (ev.type === 'slash_light') {
        spawnInkFlicks(ev.x, ev.y, ev.faceSign, 7, (app.hero && app.hero.frostBladeTimer > 0) ? '#b8f2ff' : INK.CINNABAR, 0.85, 35, ev.angle);
        const galeWaveOk = Boolean(
          app.hero && app.hero.inscriptions && app.hero.inscriptions.galeTassel
          && app.hero.hp > app.hero.maxHp * 0.75
          && app.hero.combat.activeMove && app.hero.combat.activeMove.id === 'slash_1',
        );
        if (app.hero && (app.hero.frostBladeTimer > 0 || galeWaveOk) && (app.hero._frostWaveCd || 0) <= 0) {
          app.hero._frostWaveCd = 0.34;
          spawnSwordWave(app.stage, {
            owner: app.hero, team: 'hero',
            x: ev.x, y: app.hero.y - 52, groundY: app.hero.y,
            angle: typeof ev.angle === 'number' ? ev.angle : app.hero.facing,
            speed: 620, dmg: app.hero.frostBladeTimer > 0 ? 18 : 14, postureDmg: app.hero.frostBladeTimer > 0 ? 24 : 18,
            heavy: false, frost: app.hero.frostBladeTimer > 0, life: 0.78,
          });
        }
      }
    } else if (ev.type === 'slash_heavy_whoosh' || ev.type === 'enemy_whoosh_heavy') {
      const panVal = audioPanAt(ev.x);
      if (ev.type === 'enemy_whoosh_heavy' && ev.moveId && (ev.moveId === 'lql_miasma_vortex' || ev.moveId === 'lql_jade_sweep' || ev.moveId === 'lql_venom_dive' || ev.moveId === 'cw_gale_cleave' || ev.moveId === 'cw_wind_crescent' || ev.moveId === 'cw_whirl_tempest' || ev.moveId === 'cw_gale_charge')) {
        app.audio.play(ev.moveId, { pan: panVal });
      } else if (ev.type === 'enemy_whoosh_heavy' && ev.moveId === 'xw_ceremonial_cleave') {
        app.audio.play('xw_ceremonial_cleave', { pan: panVal });
      } else if (ev.type === 'enemy_whoosh_heavy' && (ev.moveId === 'xw_eclipse_cleft' || ev.moveId === 'xiewujiu_blood_eclipse')) {
        app.audio.play('xw_eclipse_cleft', { pan: panVal });
      } else if (ev.type === 'enemy_whoosh_heavy' && (ev.moveId === 'xw_iaido_duel' || ev.moveId === 'xiewujiu_xuanmo_cross')) {
        app.audio.play('xw_iaido_duel', { pan: panVal });
      } else if (ev.type === 'enemy_whoosh_heavy' && (ev.moveId === 'xw_rapid_duel_finisher' || ev.moveId === 'xw_counter_riposte')) {
        app.audio.play('xw_duel_flurry', { pan: panVal });
      } else if (ev.type === 'enemy_whoosh_heavy' && ev.archetype === 'general') {
        if (ev.moveId === 'modao_whirl_cleave') app.audio.play('pei_whirl_wind', { pan: panVal });
        else if (ev.moveId === 'modao_delay_feint' || ev.moveId === 'modao_unblockable') app.audio.play('pei_feint_growl', { pan: panVal });
        else if (ev.moveId === 'modao_pommel_bash') app.audio.play('pei_pommel_thud', { pan: panVal });
        else if (ev.moveId === 'modao_combo_2' || ev.moveId === 'modao_triple_3' || ev.moveId === 'modao_rush') app.audio.play('pei_flame_cleave', { pan: panVal });
        else app.audio.play('pei_modao_sweep', { pan: panVal });
      } else if (ev.type === 'enemy_whoosh_heavy' && ev.archetype === 'chiwei') {
        app.audio.play('chiwei_crimson_slash', { pan: panVal });
      } else if (ev.type === 'enemy_whoosh_heavy' && ev.archetype === 'shen') {
        app.audio.play('shen_counter_ring', { pan: panVal });
      } else if (ev.type === 'enemy_whoosh_heavy' && ev.archetype === 'yantuo') {
        if (ev.moveId === 'yantuo_flame_cleave' || ev.moveId === 'yantuo_quake_ring') app.audio.play('yantuo_flame_cleave', { pan: panVal });
        else app.audio.play('yantuo_heavy_chop', { pan: panVal });
      } else if (ev.type === 'enemy_whoosh_heavy' && (ev.archetype === 'steppe_wolf' || ev.archetype === 'mire_toad')) {
        app.audio.play('beast_wolf_growl', { pan: panVal });
      } else {
        app.audio.play('slash_heavy', { pan: panVal });
        if (ev.type === 'slash_heavy_whoosh') {
          app.audio.play('vocal_kiai_heavy', { pan: panVal });
        }
      }
      if (ev.type === 'slash_heavy_whoosh') {
        spawnInkFlicks(ev.x, ev.y - 16, ev.faceSign, 10, INK.GOLD, 0.95, 22, ev.angle);
        if (app.hero && app.hero.inscriptions && app.hero.inscriptions.frostGuard && app.hero.combat.activeMove && app.hero.combat.activeMove.id === 'slash_3') {
          spawnSwordWave(app.stage, {
            owner: app.hero, team: 'hero',
            x: ev.x, y: app.hero.y - 52, groundY: app.hero.y,
            angle: typeof ev.angle === 'number' ? ev.angle : app.hero.facing,
            speed: 640, dmg: 22, postureDmg: 28, heavy: true, frost: true, life: 0.84,
          });
        }
      }
    } else if (ev.type === 'shen_blink_step') {
      app.audio.play('dash', { pan: audioPanAt(ev.x2 || ev.x1) });
      app.audio.play('shen_sword_wave', { pan: audioPanAt(ev.x2 || ev.x1) });
      spawnInkFlicks(ev.x1, ev.y1, 1, 14, INK.CHAR, 1.25, 62);
      spawnInkFlicks(ev.x2, ev.y2, -1, 16, INK.CHAR, 1.32, 68);
      spawnCutFlash(ev.x1, ev.y1, 1, { heavy: false, color: '#1b1918', angle: Math.atan2(ev.y2 - ev.y1, ev.x2 - ev.x1) });
    } else if (ev.type === 'pei_iaido_sheath') {
      app.audio.play('pei_iaido_sheath', { pan: audioPanAt(ev.x) });
      spawnShockwave(ev.x, ev.y + 18, { maxR: 72, color: INK.GOLD, inkColor: INK.CHAR, heavy: false, squashY: 0.45, duration: 0.34 });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign || 1, 10, INK.GOLD, 0.95, 34, ev.angle);
    } else if (ev.type === 'pei_iaido_flash') {
      app.audio.play('pei_iaido_flash', { pan: audioPanAt(ev.x) });
      fx.flashPulse = Math.max(fx.flashPulse, 0.30);
      fx.shake = Math.max(fx.shake, 13);
      fx.camZoomPulse = Math.max(fx.camZoomPulse, 0.055);
      spawnShockwave(ev.x, ev.y, { maxR: 112, color: ev.fiery ? '#ff6434' : INK.CINNABAR, inkColor: INK.CHAR, heavy: true, duration: 0.34 });
      spawnCutFlash((ev.x + (ev.x2 || ev.x)) * 0.5, (ev.y + (ev.y2 || ev.y)) * 0.5, ev.faceSign || 1, { heavy: true, color: ev.fiery ? '#ff6a38' : '#e63428', angle: ev.angle });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign || 1, 24, ev.fiery ? '#ff7a3a' : INK.CINNABAR, 1.38, 62, ev.angle);
    } else if (ev.type === 'iaido_burst') {
      app.audio.play('iaido_burst');
      fx.flashPulse = Math.max(fx.flashPulse, 0.28);
      spawnShockwave(ev.x, ev.y, { maxR: 84, color: INK.CINNABAR, heavy: true, duration: 0.26 });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign, 20, INK.CINNABAR, 1.35, 32, ev.angle);
      if (app.hero && (app.hero.frostBladeTimer > 0 || (app.hero.skills && app.hero.skills.galeBlade))) {
        spawnSwordWave(app.stage, {
          owner: app.hero, team: 'hero',
          x: ev.x, y: app.hero.y - 52, groundY: app.hero.y,
          angle: typeof ev.angle === 'number' ? ev.angle : app.hero.facing,
          speed: 700, dmg: 24, postureDmg: 30, heavy: true, frost: true, life: 0.88,
        });
      }
    } else if (ev.type === 'iaido_echo_detonate') {
      app.audio.play('hit_heavy');
      fx.flashPulse = Math.max(fx.flashPulse, 0.22);
      spawnShockwave(ev.x, ev.y, { maxR: 98, color: INK.CINNABAR, heavy: true, duration: 0.28 });
      spawnCutFlash(ev.x, ev.y, ev.faceSign, { heavy: true, color: '#e63428', angle: ev.angle });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign, 18, INK.CINNABAR, 1.30, 48, ev.angle);
      const sx = ev.x2 - ev.x1, sy = ev.y2 - ev.y1;
      const lenSq = Math.max(1, sx * sx + sy * sy);
      for (const en of app.enemies) {
        if (en.animState === 'dead' || en.animState === 'mercy_kneel') continue;
        const t = clamp(((en.x - ev.x1) * sx + (en.y - ev.y1) * sy) / lenSq, 0, 1);
        const px = ev.x1 + sx * t, py = ev.y1 + sy * t;
        if (Math.hypot(en.x - px, (en.y - py) * 1.2) <= 78) {
          applyHitToEnemy(en, app.hero, { dmg: 22, postureDmg: 32, heavy: true, guardBreak: true }, {
            onEffect: handleEffect,
            mercyEligible: en === app.boss && app.worldFacts.hasTruthLead(),
          });
        }
      }
    } else if (ev.type === 'ground_slam') {
      app.audio.play('ground_slam');
      const isPlunge = Boolean(ev.isPlunge);
      const dropBonus = isPlunge ? clamp(1 + ((ev.dropDist || 32) - 36) / 135, 1.0, 1.48) : 1.0;
      fx.flashPulse = Math.max(fx.flashPulse, isPlunge ? 0.36 : (ev.heavy ? 0.30 : 0.14));
      if (isPlunge) fx.impactFrame = Math.max(fx.impactFrame, 0.036);
      spawnCrack(ev.x, ev.y, { faceSign: ev.faceSign || 1, angle: ev.angle, scale: isPlunge ? 1.32 * dropBonus : (ev.heavy ? 1.18 : 0.88), life: 2.8 });
      spawnPlume(ev.x, ev.y, { faceSign: ev.faceSign || 1, angle: ev.angle, heavy: Boolean(ev.heavy), duration: isPlunge ? 0.54 : (ev.heavy ? 0.48 : 0.36) });
      const slamR = (isPlunge ? 136 * dropBonus : (ev.heavy ? 112 : 68)) * (app.hero && app.hero.skills && app.hero.skills.ironBreaker && ev.heavy ? 1.30 : 1.0);
      spawnShockwave(ev.x, ev.y, { maxR: slamR, color: isPlunge ? '#ffe28a' : INK.GOLD, heavy: Boolean(ev.heavy), squashY: 0.42, duration: isPlunge ? 0.38 : 0.34 });

      const hasFrostPower = Boolean(app.hero && ((app.hero.skills && app.hero.skills.galeBlade) || ev.fullFrostCharged || (app.hero.frostBladeTimer || 0) > 0));
      if (ev.heavy && app.hero && hasFrostPower) {
        const isGaleMaster = Boolean(app.hero.skills && app.hero.skills.galeBlade);
        spawnSwordWave(app.stage, {
          owner: app.hero, team: 'hero',
          x: ev.x, y: app.hero.y - 52, groundY: app.hero.y,
          angle: typeof ev.angle === 'number' ? ev.angle : app.hero.facing,
          speed: isGaleMaster ? 720 : 620,
          dmg: isGaleMaster ? 28 : 22,
          postureDmg: isGaleMaster ? 34 : 28,
          heavy: true,
          frost: true,
          life: isGaleMaster ? 1.08 : 0.86,
        });
      }

      if (isPlunge && app.hero) {
        // 天降坠星劈触地 360° 环状震荡裁决：破盾、击飞入渊、劈树、碎冰、塌柱一气呵成！
        resolveWeaponEnvHits(app.stage, app.hero, { id: 'plunge_cleave', reach: 152, heavy: true, guardBreak: true, isPlunge: true }, app.enemies, {
          onEffect: handleEffect,
          onHazardHit: applyHazardHit,
        });
        const didShatterIce = shatterTempIceNear(app.stage, ev.x, ev.y, 96, app.enemies, {
          onEffect: handleEffect,
          onHazardHit: applyHazardHit,
        });
        if (!didShatterIce && hasFrostPower) {
          spawnTempIceAt(app.stage, ev.x, ev.y, app.enemies, { rx: 68, ry: 44, onEffect: handleEffect });
        }
        const plungeRad = 136 * dropBonus;
        for (const en of app.enemies) {
          if (en.animState === 'dead' || en.animState === 'mercy_kneel') continue;
          if (app.hero.combat.hitTargets && app.hero.combat.hitTargets.has(en)) continue;
          const d = Math.hypot(en.x - ev.x, (en.y - ev.y) * 1.2);
          if (d <= plungeRad) {
            if (app.hero.combat.hitTargets) app.hero.combat.hitTargets.add(en);
            en.awake = true;
            applyHitToEnemy(en, app.hero, {
              id: 'plunge_cleave',
              dmg: Math.round(44 * dropBonus),
              postureDmg: Math.round(58 * dropBonus),
              heavy: true,
              guardBreak: true,
              isPlunge: true,
              hitstop: 0.12,
              shake: 18,
              zoom: 0.08,
            }, {
              onEffect: handleEffect,
              mercyEligible: en === app.boss && app.worldFacts.hasTruthLead(),
            });
            const kDx = en.x - ev.x, kDy = en.y - ev.y;
            const kD = Math.hypot(kDx, kDy) || 1;
            en.vx = (kDx / kD) * 310 * dropBonus;
            en.vy = (kDy / kD) * 230 * dropBonus;
          }
        }
      } else if (hasFrostPower) {
        spawnTempIceAt(app.stage, ev.x, ev.y, app.enemies, { rx: 60, ry: 38, onEffect: handleEffect });
      }

      if (ev.ignitesFire) {
        igniteFireAt(app.stage, ev.x, ev.y, 96, app.enemies, { onEffect: handleEffect, onHazardHit: applyHazardHit });
      }
      spawnInkFlicks(ev.x, ev.y - 8, ev.faceSign, isPlunge ? 28 : (ev.heavy ? 22 : 12), INK.GOLD, 1.25, 125, ev.angle);
      spawnSlamDebris(ev.x, ev.y, ev.faceSign, Boolean(ev.heavy), ev.angle);
    } else if (ev.type === 'jump_takeoff') {
      app.audio.play('jump_takeoff', { surface: resolveFootSurface(ev), pan: 0 });
      fx.dustPuffs.push({
        x: ev.x, y: ev.y - vfxLiftAt(ev.x, ev.y) - 2, vx: 0, vy: -18,
        r: 11, grow: 38, dark: false, life: 0.30, maxLife: 0.30,
      });
    } else if (ev.type === 'jump_land') {
      app.audio.play('jump_land', { surface: resolveFootSurface(ev), hard: Boolean(ev.hard), pan: 0 });
      spawnSlamDebris(ev.x, ev.y, app.hero ? app.hero.faceSign : 1, Boolean(ev.hard));
    } else if (ev.type === 'zipline_tick') {
      app.audio.play('zipline_slide');
      spawnInkFlicks(ev.x, ev.y, app.hero ? -app.hero.faceSign : -1, 4, '#ffe696', 0.55, 28);
    } else if (ev.type === 'tree_chop') {
      app.audio.play('tree_chop');
    } else if (ev.type === 'tree_fell') {
      app.audio.play('tree_fell');
      fx.flashPulse = Math.max(fx.flashPulse, 0.22);
      spawnShockwave(ev.x, ev.y, { maxR: 112, color: '#d8b47c', heavy: true, squashY: 0.42, duration: 0.36 });
      spawnSlamDebris(ev.x, ev.y, ev.faceSign || 1, true);
    } else if (ev.type === 'reed_cut') {
      app.audio.play('reed_cut');
      if (app.heroBuild && Math.random() < 0.22) app.heroBuild.addMaterial('reed_herb', 1);
    } else if (ev.type === 'frost_imbue') {
      app.audio.play('ice_freeze');
      if (app.heroBuild) app.heroBuild.addMaterial('frost_grass', 1);
      fx.flashPulse = Math.max(fx.flashPulse, 0.22);
      spawnShockwave(ev.x, ev.y, { maxR: 98, color: '#b8f2ff', heavy: true, duration: 0.32 });
      spawnInkFlicks(ev.x, ev.y, app.hero ? app.hero.faceSign : 1, 16, '#c8f4ff', 1.10, 58);
    } else if (ev.type === 'ice_freeze') {
      app.audio.play('ice_freeze');
      spawnInkFlicks(ev.x, ev.y - 4, 1, 7, '#d4f6ff', 0.65, 36);
    } else if (ev.type === 'ice_shatter') {
      app.audio.play('ice_shatter');
      if (app.heroBuild) app.heroBuild.addMaterial('frost_grass', 1);
      fx.shake = Math.max(fx.shake, 11);
      spawnShockwave(ev.x, ev.y, { maxR: 96, color: '#dff8ff', heavy: true, duration: 0.30 });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign || 1, 16, '#c8f2ff', 1.15, 62);
    } else if (ev.type === 'rope_snap') {
      app.audio.play('rope_snap');
      spawnClash(ev.x, ev.y, { duration: 0.22, perfect: false });
    } else if (ev.type === 'pot_break') {
      app.audio.play('pot_break');
    } else if (ev.type === 'oil_spill') {
      app.audio.play('oil_splash');
      spawnInkFlicks(ev.x, ev.y - 6, 1, 14, INK.CHAR, 0.72, 60);
      spawnShockwave(ev.x, ev.y, { maxR: 72, color: '#4c5c6c', inkColor: INK.CHAR, squashY: 0.34, duration: 0.36 });
    } else if (ev.type === 'fire_ignite') {
      app.audio.play('fire_ignite');
      if (app.continent && app.continent.decals && !app.worldState.activeCave) {
        app.continent.decals.addBattleDecal('scorch', ev.x, ev.y, { radius: Math.max(46, (ev.r || 84) * 0.72), maxLife: 28 });
      }
      fx.shake = Math.max(fx.shake, 14);
      fx.flashPulse = Math.max(fx.flashPulse, 0.28);
      spawnShockwave(ev.x, ev.y, { maxR: (ev.r || 90) * 1.25, color: '#ff8e36', inkColor: '#7a1c14', heavy: true, squashY: 0.44, duration: 0.38 });
      spawnInkFlicks(ev.x, ev.y - 18, 1, 24, '#f08c28', 1.28, 120);
      for (const other of app.enemies) {
        if (other.animState !== 'dead' && other.alertState === 'routine' && Math.abs(other.x - ev.x) < 420) {
          triggerEnemySuspicion(other, ev.x, { onEffect: null, customLine: '走水了？！快看火油坛！' });
        }
      }
    } else if (ev.type === 'pillar_crack') {
      app.audio.play('pillar_crack');
      spawnSlamDebris(ev.x, ev.y - 24, 1, false);
      spawnShockwave(ev.x, ev.y - 36, { maxR: 54, color: '#e8b954', duration: 0.26 });
    } else if (ev.type === 'pillar_collapse') {
      app.audio.play('pillar_collapse');
      fx.flashPulse = Math.max(fx.flashPulse, 0.26);
      fx.impactFrame = Math.max(fx.impactFrame, 0.035);
      spawnShockwave(ev.x + (ev.faceSign || 1) * 46, ev.y, { maxR: 124, color: '#e8c488', heavy: true, squashY: 0.38, duration: 0.42 });
      spawnSlamDebris(ev.x + (ev.faceSign || 1) * 42, ev.y, ev.faceSign || 1, true);
    } else if (ev.type === 'gourd_pickup') {
      app.audio.play('gourd_heal');
      fx.healVignette = 0.55;
      spawnHealWisps(ev.x, ev.y + 42, 12);
    } else if (ev.type === 'boss_awaken') {
      app.stage.bossTriggered = true;
      const awBoss = app.enemies.find((e) => e.isBoss && e.archetype === ev.archetype && !e.yielded && !e.standDown);
      if (awBoss && !awBoss._spokeIntro) {
        const introLine = app.getBossReactiveLine(awBoss);
        if (introLine) {
          setEnemyMurmur(awBoss, introLine, 4.4, { allowInCombat: true });
          awBoss._spokeIntro = true;
        }
      }
      if (ev.archetype === 'chiwei') {
        showAreaTitle('暗 渠 影 主 · 赤 苇 娘 子', '无灯伏影', 2.8);
      } else if (ev.archetype === 'shen') {
        // 全程黑白墨化剑境：惊醒沈孤鸿第一刻即卷起水墨雪崖长卷（不再等到二阶段！）
        fx.inkDomain.active = true;
        fx.inkDomain.expanding = true;
        fx.inkDomain.dissolving = false;
        fx.inkDomain.progress = Math.max(fx.inkDomain.progress || 0, 0.05);
        fx.inkDomain.bossId = 'boss_shen';
        fx.inkDomain.label = '霜崖问剑';
        fx.inkDomain.originX = awBoss ? awBoss.x : ev.x;
        fx.inkDomain.originY = (awBoss ? awBoss.y : ev.y) + 28;
        if (app.continent && typeof app.continent.warmUpDomainStyleAround === 'function') {
          const bZ = (awBoss && awBoss.terrainZ) || 2.5;
          app.continent.warmUpDomainStyleAround(ev.x, ev.y + 88 - bZ * CLIFF_H, 2);
        }
        app.continent?.registerWeatherZone?.({
          id: 'boss_shen_blizzard',
          x: 24150,
          y: 5450,
          radius: 740,
          fadeRadius: 260,
          weatherId: 'blizzard',
          intensity: 0.28,
          active: true,
        });
        if (app.worldFacts.has('read_cave_frost_healing') && awBoss) {
          app.startInkCutscene({
            x: awBoss.x, y: awBoss.y - 26, zoomBoost: 0.14, duration: 1.9,
            title: '断 碑 剑 师 · 沈 孤 鸿', sub: '霜崖百日 · 故人试锋',
            factKey: 'cinematic_frost_reunion',
          });
        } else {
          showAreaTitle('断 碑 剑 师 · 沈 孤 鸿', '霜崖问风 · 玄墨剑境', 2.6, { seal: '鸿' });
        }
      } else if (ev.archetype === 'yantuo') {
        showAreaTitle('镇 关 铁 壁 · 严 拓', '焦土重甲', 2.8);
      } else if (ev.archetype === 'liuqinglan') {
        app.audio.play('lql_miasma_vortex', { pan: audioPanAt(ev.x) });
        showAreaTitle('碧 渊 瘴 主 · 柳 青 岚', '古榕天坑', 2.8, { seal: '岚' });
      } else if (ev.archetype === 'chile_windlord') {
        app.audio.play('steppe_war_horn', { pan: audioPanAt(ev.x) });
        showAreaTitle('敕 勒 长 风 主 · 呼 延 朔', '古牧巨石阵', 2.8, { seal: '朔' });
      } else if (ev.archetype === 'xiewujiu') {
        app.audio.play('blood_moon');
        showAreaTitle('玄 墨 大 都 督 · 谢 无 咎', '血月总坛', 3.0);
      } else if (awBoss) {
        const played = app.startInkCutscene({
          x: awBoss.x, y: awBoss.y - 24, zoomBoost: 0.13, duration: 1.75,
          title: '镇 抚 司 · 裴 骁', sub: '陌刀镇关',
          factKey: 'cinematic_peixiao_reveal',
        });
        if (!played) showAreaTitle('镇 抚 司 · 裴 骁', '陌刀镇关', 2.8);
      } else {
        showAreaTitle('镇 抚 司 · 裴 骁', '陌刀镇关', 2.8);
      }
    } else if (ev.type === 'boss_phase2') {
      app.audio.play('boss_phase2');
      fx.shake = Math.max(fx.shake, 16);
      fx.camZoomPulse = Math.max(fx.camZoomPulse, 0.065);
      fx.inkContrastFlash = 0.68;
      fx.impactFrame = 0.045;
      spawnShockwave(ev.x, ev.y + 24, { maxR: 146, color: '#ff6438', inkColor: INK.CHAR, heavy: true, duration: 0.44 });
      spawnShockwave(ev.x, ev.y + 68, { maxR: 158, color: INK.GOLD, heavy: true, squashY: 0.34, duration: 0.48 });
      spawnInkFlicks(ev.x, ev.y + 20, -1, 28, '#e89834', 1.38, 105);
      if (ev.archetype === 'chiwei') {
        showAreaTitle('血 苇 遁 影', '灯灭刃至', 2.4);
      } else if (ev.archetype === 'shen') {
        showAreaTitle('断 剑 白 雪', '二境 · 墨锋延刃', 2.5, { seal: '雪' });
        fx.inkDomain.active = true;
        fx.inkDomain.expanding = true;
        fx.inkDomain.dissolving = false;
        fx.inkDomain.progress = Math.max(fx.inkDomain.progress || 0, 0.85);
        fx.inkDomain.bossId = 'boss_shen';
        fx.inkDomain.label = '断剑白雪';
        fx.inkDomain.originX = ev.x;
        fx.inkDomain.originY = ev.y + 42;
        if (app.continent && typeof app.continent.warmUpDomainStyleAround === 'function') {
          const bZ = (ev.boss && ev.boss.terrainZ) || 2.5;
          app.continent.warmUpDomainStyleAround(ev.x, ev.y + 108 - bZ * CLIFF_H, 2);
        }
        app.continent?.registerWeatherZone?.({
          id: 'boss_shen_blizzard',
          x: 24150,
          y: 5450,
          radius: 760,
          fadeRadius: 260,
          weatherId: 'blizzard',
          intensity: 0.56,
          active: true,
        });
      } else if (ev.archetype === 'liuqinglan') {
        showAreaTitle('雨 落 瘴 起', '二境 · 翠渊瘴旋', 2.5, { seal: '岚' });
        app.continent?.registerWeatherZone?.({
          id: 'boss_liuqinglan_rain',
          x: 43800,
          y: 29400,
          radius: 780,
          fadeRadius: 280,
          weatherId: 'rain',
          intensity: 0.62,
          active: true,
        });
      } else if (ev.archetype === 'chile_windlord') {
        showAreaTitle('长 风 破 阵', '二境 · 敕勒狂风', 2.5, { seal: '朔' });
        app.continent?.registerWeatherZone?.({
          id: 'boss_chile_gale',
          x: 17800,
          y: 29200,
          radius: 820,
          fadeRadius: 280,
          weatherId: 'sandstorm',
          intensity: 0.52,
          active: true,
        });
      } else if (ev.archetype === 'yantuo') {
        showAreaTitle('弃 盾 焚 营', '二境 · 焦土火海', 2.5, { seal: '拓' });
      } else if (ev.archetype === 'xiewujiu') {
        showAreaTitle('血 月 裂 穹', '二境 · 凌空剑阵', 2.6, { seal: '血' });
      } else if (ev.archetype === 'general') {
        showAreaTitle('血 沙 断 浪', '二境 · 赤焰拔刀', 2.4, { seal: '骁' });
        app.continent?.registerWeatherZone?.({
          id: 'boss_peixiao_sandstorm',
          x: 13460,
          y: 9600,
          radius: 680,
          fadeRadius: 260,
          weatherId: 'sandstorm',
          intensity: 0.54,
          active: true,
        });
      }
    } else if (ev.type === 'boss_phase3') {
      app.audio.play('blood_moon');
      app.audio.play('thunder_strike');
      fx.shake = Math.max(fx.shake, 22);
      fx.camZoomPulse = Math.max(fx.camZoomPulse, 0.085);
      fx.inkContrastFlash = 0.85;
      fx.impactFrame = 0.055;
      fx.hurtVignette = Math.max(fx.hurtVignette, 0.42);
      spawnShockwave(ev.x, ev.y + 24, { maxR: 185, color: '#ff3848', inkColor: '#1a0c18', heavy: true, duration: 0.52 });
      spawnShockwave(ev.x, ev.y + 68, { maxR: 210, color: '#a8b8ff', heavy: true, squashY: 0.36, duration: 0.56 });
      spawnInkFlicks(ev.x, ev.y + 20, -1, 36, '#ff4858', 1.48, 128);
      fx.inkDomain.active = true;
      fx.inkDomain.expanding = true;
      fx.inkDomain.dissolving = false;
      fx.inkDomain.progress = 0;
      fx.inkDomain.bossId = 'boss_xiewujiu';
      fx.inkDomain.label = '玄墨垂天';
      fx.inkDomain.originX = ev.x;
      fx.inkDomain.originY = ev.y + 42;
      if (app.continent && typeof app.continent.warmUpDomainStyleAround === 'function') {
        const bZ = (ev.boss && ev.boss.terrainZ) || 2.5;
        app.continent.warmUpDomainStyleAround(ev.x, ev.y + 108 - bZ * CLIFF_H, 2);
      }
      const playedP3 = app.startInkCutscene({
        x: ev.x, y: ev.y - 12, zoomBoost: 0.16, duration: 1.9,
        title: '独 断 赤 沙', sub: '三境 · 血月终局',
        factKey: 'cinematic_xiewujiu_p3',
      });
      if (!playedP3) showAreaTitle('独 断 赤 沙', '三境 · 血月终局', 2.8, { seal: '咎' });
    } else if (ev.type === 'bomb_fire') {
      app.audio.play('pebble_throw');
      spawnFireBomb(app.stage, ev);
    } else if (ev.type === 'shield_shatter') {
      app.audio.play('pillar_collapse');
      fx.flashPulse = Math.max(fx.flashPulse, 0.30);
      fx.shake = Math.max(fx.shake, 16);
      spawnShockwave(ev.x, ev.y, { maxR: 118, color: '#ffe08a', heavy: true, duration: 0.38 });
      spawnSlamDebris(ev.x, ev.y + 42, ev.faceSign || 1, true);
    } else if (ev.type === 'bomb_hit_hero') {
      if (app.hero.hp > 0 && app.hero.iframes <= 0) {
        app.hero.hp = Math.max(0, app.hero.hp - (ev.dmg || 18));
        app.hero.hitFlash = 0.26;
        app.hero.iframes = 0.42;
        fx.hurtVignette = Math.max(fx.hurtVignette, 0.70);
        if (app.hero.hp <= 0) app.onHeroDefeated(-app.hero.faceSign);
        else startCombatAction(app.hero, 'hurt_recoil', { onEffect: handleEffect });
      }
    } else if (ev.type === 'sword_wave_fire') {
      app.audio.play(ev.frost ? 'shen_sword_wave' : (ev.heavy ? 'slash_heavy' : 'slash_light'), { pan: audioPanAt(ev.x) });
      spawnSwordWave(app.stage, ev);
    } else if (ev.type === 'frost_ice_wall_clink') {
      app.audio.play('ice_freeze', { pan: audioPanAt(ev.x) });
      fx.shake = Math.max(fx.shake, 4.5);
      spawnInkFlicks(ev.x, ev.y, 1, 8, '#c8f2ff', 0.9, 36);
    } else if (ev.type === 'frost_ice_wall_shattered') {
      app.audio.play('ice_shatter', { pan: audioPanAt(ev.x) });
      app.audio.play('shen_sword_wave', { pan: audioPanAt(ev.x) });
      fx.hitstop = Math.max(fx.hitstop, 0.10);
      fx.shake = Math.max(fx.shake, 14);
      fx.flashPulse = Math.max(fx.flashPulse, 0.28);
      spawnSlamDebris(ev.x, ev.y, ev.faceSign || 1, true);
      spawnCutFlash(ev.x, ev.y - 36, ev.faceSign || 1, { heavy: true, color: '#ccf6ff', angle: 0 });
      spawnInkFlicks(ev.x, ev.y - 34, ev.faceSign || 1, 28, '#baefff', 1.38, 86);
      app.worldFacts?.set?.('shen_ice_wall_shattered', true);
      app.worldFacts?.set?.('dropped_cliff_zipline', true);
      app.syncHeroSkillsFromFacts?.();
      app.persistWorldMemory?.();
      showAreaTitle('破 冰 开 崖', '', 2.3, { seal: '破' });
    } else if (ev.type === 'stele_shatter') {
      app.audio.play('pillar_collapse');
      fx.flashPulse = Math.max(fx.flashPulse, 0.28);
      fx.shake = Math.max(fx.shake, 16);
      spawnShockwave(ev.x, ev.y, { maxR: 112, color: '#e8c488', heavy: true, duration: 0.38 });
      spawnSlamDebris(ev.x, ev.y + 42, ev.faceSign || 1, true);
    } else if (ev.type === 'hook_fire') {
      app.audio.play('slash_light');
      spawnEnemyHook(app.stage, {
        owner: ev.enemy,
        x: ev.x, y: ev.y,
        targetX: ev.targetX, targetY: ev.targetY,
      });
    } else if (ev.type === 'lantern_shatter') {
      app.audio.play('pot_break');
      fx.flashPulse = Math.max(fx.flashPulse, 0.24);
      fx.shake = Math.max(fx.shake, 10);
      spawnShockwave(ev.x, ev.y, { maxR: 78, color: '#ffe08a', heavy: true, duration: 0.30 });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign || 1, 18, '#ffbe55', 1.15, 72);
    } else if (ev.type === 'brazier_snuff') {
      app.audio.play('brazier_snuff', { pan: audioPanAt(ev.x) });
      fx.shake = Math.max(fx.shake, 5.5);
      spawnShockwave(ev.x, ev.y, { maxR: 78, color: '#8a9aa6', inkColor: INK.CHAR, duration: 0.36 });
      spawnInkFlicks(ev.x, ev.y, 1, 10, '#6e7c84', 0.9, 44);
    } else if (ev.type === 'chiwei_revealed') {
      app.audio.play('chiwei_reveal', { pan: audioPanAt(ev.x) });
      fx.hitstop = Math.max(fx.hitstop, 0.06);
      fx.shake = Math.max(fx.shake, 9);
      fx.flashPulse = Math.max(fx.flashPulse, 0.24);
      spawnShockwave(ev.x, ev.y, { maxR: 112, color: '#ffe696', heavy: true, duration: 0.36 });
      spawnInkFlicks(ev.x, ev.y, 1, 16, '#ffe28a', 1.15, 62);
    } else if (ev.type === 'water_ripple') {
      if (app.worldState.activeCave && app.worldState.activeCave.ripples) {
        const cr = app.worldState.activeCave.ripples;
        cr.push({
          x: ev.x,
          y: ev.y,
          maxR: ev.bright ? 58 : 42,
          life: ev.bright ? 0.92 : 0.72,
          maxLife: ev.bright ? 0.92 : 0.72,
          bright: Boolean(ev.bright),
        });
        if (cr.length > 26) cr.shift();
        if (ev.bright) app.audio.play('water_ripple', { pan: audioPanAt(ev.x) });
      } else {
        spawnWaterRipple(app.stage, ev.x, ev.y, { subtle: Boolean(ev.subtle), maxR: 38 });
      }
    } else if (ev.type === 'ledge_drop') {
      app.audio.play('pebble_land');
      spawnSlamDebris(ev.x, ev.y, 1, false);
    } else if (ev.type === 'chasm_ledge_hint') {
      // N4 零文字提示：改以微弱岩砾落响与波纹做环境暗示，绝不弹出攻略文字
      app.audio.play('pebble_land', { pan: audioPanAt(ev.x) });
    } else if (ev.type === 'chasm_fall') {
      app.audio.play('hero_hurt');
      fx.hurtVignette = Math.max(fx.hurtVignette, 0.58);
      fx.shake = Math.max(fx.shake, 11);
      spawnShockwave(ev.x, ev.y, { maxR: 86, color: '#9ab0be', inkColor: INK.CHAR, squashY: 0.42, duration: 0.36 });
    } else if (ev.type === 'chasm_enemy_kill') {
      app.audio.play('execution');
      fx.flashPulse = Math.max(fx.flashPulse, 0.24);
      fx.shake = Math.max(fx.shake, 14);
      spawnShockwave(ev.x, ev.y, { maxR: 112, color: '#ffe08a', heavy: true, squashY: 0.42, duration: 0.38 });
      if (app.hero.inscriptions && app.hero.inscriptions.crimsonTassel && app.hero.hp > 0) {
        app.hero.hp = Math.min(app.hero.maxHp, app.hero.hp + 28);
        fx.healVignette = Math.max(fx.healVignette, 0.45);
        spawnHealWisps(app.hero.x, app.hero.y - 40, 12);
      }
    } else if (ev.type === 'war_drum_pulse') {
      const sp = spatialAudioOpts(ev.x, ev.y, 820);
      if (sp) app.audio.play('ground_slam', sp);
      fx.shake = Math.max(fx.shake, 5.5);
      spawnShockwave(ev.x, ev.y, { maxR: 220, color: '#e45832', inkColor: INK.CHAR, squashY: 0.46, duration: 0.52 });
    } else if (ev.type === 'moss_sac_rupture') {
      spawnMiasmaCloud(app.stage, ev.x, ev.y, { r: ev.r || 165, life: 6.5, onEffect: handleEffect });
      for (const en of app.enemies || []) {
        if (!en || en === ev.owner || en.hiddenMigrated || en.animState === 'dead') continue;
        if (Math.hypot(en.x - ev.x, (en.y - ev.y) * 1.35) <= 170) {
          applyEnvHazardToEnemy(en, { dmg: 22, postureDmg: 38, knockX: Math.sign(en.x - ev.x || 1) * 95, label: '菌囊瘴爆', onEffect: handleEffect });
          en.stunTimer = Math.max(en.stunTimer || 0, 1.25);
        }
      }
    } else if (ev.type === 'spore_pod_burst') {
      app.audio.play('pot_break', { pan: audioPanAt(ev.x) });
      fx.shake = Math.max(fx.shake, 7.5);
      spawnShockwave(ev.x, ev.y, { maxR: ev.r || 155, color: '#68e8a2', inkColor: '#1a3828', heavy: false, squashY: 0.48, duration: 0.46 });
      spawnInkFlicks(ev.x, ev.y - 18, 1, 18, '#58d892', 1.25, 72);
    } else if (ev.type === 'vine_rock_drop') {
      app.audio.play('pillar_collapse', { pan: audioPanAt(ev.x) });
      app.audio.play('ground_slam', { pan: audioPanAt(ev.x) });
      fx.hitstop = Math.max(fx.hitstop, 0.065);
      fx.shake = Math.max(fx.shake, 14);
      spawnShockwave(ev.x, ev.y, { maxR: 138, color: '#88c89c', inkColor: INK.CHAR, heavy: true, squashY: 0.46, duration: 0.42 });
      spawnSlamDebris(ev.x, ev.y, ev.faceSign || 1, true);
    } else if (ev.type === 'bamboo_chime_cut') {
      app.audio.play('reed_cut', { pan: audioPanAt(ev.x) });
      app.audio.play('posture_break', { pan: audioPanAt(ev.x) });
      fx.shake = Math.max(fx.shake, 6.5);
      spawnShockwave(ev.x, ev.y, { maxR: 120, color: '#78e6a8', inkColor: '#1a3626', heavy: false, squashY: 0.46, duration: 0.36 });
      spawnInkFlicks(ev.x, ev.y, 1, 12, '#62c484', 1.05, 52);
      for (const en of app.enemies || []) {
        if (!en || en.hiddenMigrated || en.animState === 'dead' || en.standDown) continue;
        if (Math.hypot(en.x - ev.x, en.y - ev.y) <= 580) {
          en.posture = Math.min(en.maxPosture || 60, (en.posture || 0) + (en.isBoss ? 14 : 26));
          en.stunTimer = Math.max(en.stunTimer || 0, en.isBoss ? 0.25 : 0.75);
        }
      }
    } else if (ev.type === 'lql_wind_blades') {
      app.audio.play('lql_wind_blades', { pan: audioPanAt(ev.x) });
      const baseA = typeof ev.angle === 'number' ? ev.angle : 0;
      const spreadList = (ev.enemy && ev.enemy.phase2) ? [-0.26, 0, 0.26] : [-0.22, 0, 0.22];
      for (const offA of spreadList) {
        spawnSwordWave(app.stage, {
          owner: ev.enemy,
          team: 'enemy',
          x: ev.x,
          y: ev.y - 46,
          groundY: ev.y,
          angle: baseA + offA,
          speed: (ev.enemy && ev.enemy.phase2) ? 545 : 510,
          dmg: 14,
          postureDmg: 20,
          heavy: false,
          frost: false,
          windStyle: 'lql_jade',
          life: 1.02,
        });
      }
      spawnInkFlicks(ev.x, ev.y - 46, ev.faceSign || -1, 14, '#70e8a8', 1.15, 58, baseA);
      // M3 天坑毒孢联动：柳青岚扇出翠叶风刃时，若近旁 240px 内有完好毒孢，风势震爆最近一颗化为毒瘴雾！
      if (ev.enemy && ev.enemy.archetype === 'liuqinglan' && app.stage && Array.isArray(app.stage.props)) {
        let bestPod = null;
        let bestD = 240;
        for (const pr of app.stage.props) {
          if (!pr || pr.type !== 'spore_pod' || pr.intact === false) continue;
          const d = Math.hypot(pr.x - ev.x, pr.y - ev.y);
          if (d < bestD) { bestD = d; bestPod = pr; }
        }
        if (bestPod) {
          bestPod.intact = false;
          if (bestPod.regrows) bestPod.regrowTimer = 18.0;
          spawnMiasmaCloud(app.stage, bestPod.x, bestPod.y, { r: 150, life: 6.0, onEffect: handleEffect });
          if (ev.enemy.m3Stats) ev.enemy.m3Stats.sporeDetonations = (ev.enemy.m3Stats.sporeDetonations || 0) + 1;
        }
      }
    } else if (ev.type === 'cw_wind_blades') {
      app.audio.play('cw_wind_crescent', { pan: audioPanAt(ev.x) });
      const baseA = typeof ev.angle === 'number' ? ev.angle : 0;
      const spreads = (ev.enemy && ev.enemy.phase2) ? [-0.22, 0, 0.22] : [-0.14, 0.14];
      for (const offA of spreads) {
        spawnSwordWave(app.stage, {
          owner: ev.enemy,
          team: 'enemy',
          x: ev.x,
          y: ev.y - 50,
          groundY: ev.y,
          angle: baseA + offA,
          speed: (ev.enemy && ev.enemy.phase2) ? 580 : 540,
          dmg: 16,
          postureDmg: 24,
          heavy: Boolean(ev.enemy && ev.enemy.phase2),
          frost: false,
          windStyle: 'chile_gold',
          life: 1.05,
        });
      }
      spawnShockwave(ev.x, ev.y - 46, { maxR: 92, color: '#f0c468', inkColor: '#281e12', heavy: false, duration: 0.30 });
      spawnInkFlicks(ev.x, ev.y - 50, ev.faceSign || -1, 16, '#e8be66', 1.22, 64, baseA);
    } else if (ev.type === 'cw_megalith_crash') {
      app.audio.play('cw_megalith_crash', { pan: audioPanAt(ev.x) });
      app.audio.play('posture_break', { pan: audioPanAt(ev.x) });
      fx.hitstop = Math.max(fx.hitstop, 0.125);
      fx.shake = Math.max(fx.shake, 18);
      fx.camZoomPulse = Math.max(fx.camZoomPulse, 0.075);
      fx.impactFrame = Math.max(fx.impactFrame, 0.04);
      fx.flashPulse = Math.max(fx.flashPulse, 0.26);
      spawnShockwave(ev.x, ev.y, { maxR: 186, color: '#e8c474', inkColor: INK.CHAR, heavy: true, squashY: 0.48, duration: 0.48 });
      spawnShockwave(ev.x, ev.y - 24, { maxR: 118, color: '#d8cbb2', inkColor: '#2a241c', heavy: true, squashY: 0.56, duration: 0.36 });
      spawnSlamDebris(ev.x, ev.y, ev.faceSign || 1, true);
      spawnInkFlicks(ev.x, ev.y - 36, ev.faceSign || 1, 26, '#d8b468', 1.38, 86);
    } else if (ev.type === 'cw_wolf_horn_start') {
      app.audio.play('cw_wolf_horn', { pan: audioPanAt(ev.x) });
      fx.shake = Math.max(fx.shake, 6.5);
      spawnShockwave(ev.x, ev.y - 78, { maxR: 150, color: '#f4ce72', inkColor: '#2a2014', heavy: false, squashY: 0.55, duration: 0.52 });
      spawnInkFlicks(ev.x, ev.y - 82, ev.faceSign || -1, 12, '#f0c864', 1.05, 48);
    } else if (ev.type === 'cw_wolf_horn_summon') {
      app.spawnChileHornWolves?.(ev.enemy);
    } else if (ev.type === 'cw_horn_interrupted') {
      app.audio.play('posture_break', { pan: audioPanAt(ev.x) });
      fx.hitstop = Math.max(fx.hitstop, 0.115);
      fx.shake = Math.max(fx.shake, 15);
      fx.camZoomPulse = Math.max(fx.camZoomPulse, 0.068);
      fx.impactFrame = Math.max(fx.impactFrame, 0.036);
      spawnShockwave(ev.x, ev.y, { maxR: 158, color: '#ffd978', inkColor: '#9c2c1c', heavy: true, duration: 0.42 });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign || 1, 22, '#f4c45c', 1.32, 74);
    } else if (ev.type === 'cw_wind_reflected_hit') {
      app.audio.play('parry_perfect', { pan: audioPanAt(ev.x) });
      app.audio.play('cw_wind_crescent', { pan: audioPanAt(ev.x) });
      fx.hitstop = Math.max(fx.hitstop, 0.105);
      fx.shake = Math.max(fx.shake, 13);
      fx.camZoomPulse = Math.max(fx.camZoomPulse, 0.055);
      spawnClash(ev.x, ev.y, { duration: 0.36, perfect: true });
      spawnShockwave(ev.x, ev.y, { maxR: 138, color: '#ffe48a', inkColor: INK.CHAR, heavy: true, duration: 0.38 });
      spawnInkFlicks(ev.x, ev.y, 1, 20, '#f2c866', 1.26, 68);
    } else if (ev.type === 'lql_shield_shatter') {
      app.audio.play('lql_shield_shatter', { pan: audioPanAt(ev.x) });
      app.audio.play('posture_break', { pan: audioPanAt(ev.x) });
      fx.hitstop = Math.max(fx.hitstop, 0.125);
      fx.shake = Math.max(fx.shake, 16);
      fx.camZoomPulse = Math.max(fx.camZoomPulse, 0.072);
      fx.impactFrame = Math.max(fx.impactFrame, 0.04);
      fx.flashPulse = Math.max(fx.flashPulse, 0.24);
      spawnClash(ev.x, ev.y, { duration: 0.40, perfect: true });
      spawnShockwave(ev.x, ev.y, { maxR: 168, color: '#9effd4', inkColor: '#16382b', heavy: true, duration: 0.44 });
      spawnShockwave(ev.x, ev.y + 10, { maxR: 112, color: '#52e0a4', inkColor: INK.CHAR, heavy: true, squashY: 0.52, duration: 0.34 });
      spawnInkFlicks(ev.x, ev.y, 1, 26, '#84f6c4', 1.38, 82);
    } else if (ev.type === 'thunder_chain_arc') {
      app.audio.play('thunder_chain_arc', { pan: audioPanAt(ev.x) });
      fx.hitstop = Math.max(fx.hitstop, 0.065);
      fx.shake = Math.max(fx.shake, 11);
      spawnShockwave(ev.x, ev.y, { maxR: 136, color: '#d4c4ff', inkColor: '#241b36', heavy: true, duration: 0.38 });
      spawnInkFlicks(ev.x, ev.y, 1, 18, '#c8b0ff', 1.22, 68);
    } else if (ev.type === 'thunder_bell_ring') {
      app.audio.play('thunder_bell_ring', { pan: audioPanAt(ev.x) });
      fx.shake = Math.max(fx.shake, 5.5);
      spawnShockwave(ev.x, ev.y, { maxR: 158, color: '#a8d8c2', inkColor: '#263832', heavy: false, squashY: 0.46, duration: 0.48 });
      spawnInkFlicks(ev.x, ev.y, 1, 12, '#d8c27a', 1.05, 46);
    } else if (ev.type === 'thunder_strike') {
      app.audio.play('thunder_strike', { pan: audioPanAt(ev.x) });
      fx.shake = Math.max(fx.shake, 13);
      spawnShockwave(ev.x, ev.y, { maxR: 148, color: '#d8ccff', inkColor: INK.CHAR, heavy: true, squashY: 0.48, duration: 0.40 });
      spawnInkFlicks(ev.x, ev.y - 24, 1, 18, '#c8b6ff', 1.24, 84);
    } else if (ev.type === 'thunder_robe_mitigate') {
      app.audio.play('thunder_bell_ring', { pan: audioPanAt(ev.x) });
      spawnShockwave(ev.x, ev.y, { maxR: 84, color: '#c4b0ff', inkColor: '#241c38', heavy: false, duration: 0.32 });
      spawnInkFlicks(ev.x, ev.y, 1, 10, '#d8c8ff', 0.95, 42);
    } else if (ev.type === 'thunder_parry_enchant') {
      app.audio.play('parry_perfect', { pan: audioPanAt(ev.x) });
      app.audio.play('thunder_chain_arc', { pan: audioPanAt(ev.x) });
      fx.hitstop = Math.max(fx.hitstop, 0.115);
      fx.shake = Math.max(fx.shake, 14);
      fx.camZoomPulse = Math.max(fx.camZoomPulse, 0.068);
      spawnClash(ev.x, ev.y, { duration: 0.40, perfect: true });
      spawnShockwave(ev.x, ev.y, { maxR: 148, color: '#e2d4ff', inkColor: '#2a1d44', heavy: true, duration: 0.42 });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign || 1, 22, '#cbb4ff', 1.32, 72);
    } else if (ev.type === 'tl_arc_blades') {
      app.audio.play('tl_arc_blades', { pan: audioPanAt(ev.x) });
      const baseA = typeof ev.angle === 'number' ? ev.angle : 0;
      const spreads = (ev.enemy && ev.enemy.phase2) ? [-0.22, 0, 0.22] : [-0.14, 0.14];
      for (const offA of spreads) {
        spawnSwordWave(app.stage, {
          owner: ev.enemy,
          team: 'enemy',
          x: ev.x,
          y: ev.y - 50,
          groundY: ev.y,
          angle: baseA + offA,
          speed: (ev.enemy && ev.enemy.phase2) ? 590 : 545,
          dmg: 16,
          postureDmg: 24,
          heavy: Boolean(ev.enemy && ev.enemy.phase2),
          frost: false,
          windStyle: 'thunder_violet',
          life: 1.06,
        });
      }
      spawnShockwave(ev.x, ev.y - 46, { maxR: 96, color: '#d4c0ff', inkColor: '#241a38', heavy: false, duration: 0.30 });
      spawnInkFlicks(ev.x, ev.y - 50, ev.faceSign || -1, 16, '#c6a8ff', 1.22, 64, baseA);
    } else if (ev.type === 'tl_arc_reflected_hit') {
      app.audio.play('parry_perfect', { pan: audioPanAt(ev.x) });
      app.audio.play('tl_arc_blades', { pan: audioPanAt(ev.x) });
      fx.hitstop = Math.max(fx.hitstop, 0.11);
      fx.shake = Math.max(fx.shake, 14);
      fx.camZoomPulse = Math.max(fx.camZoomPulse, 0.06);
      spawnClash(ev.x, ev.y, { duration: 0.38, perfect: true });
      spawnShockwave(ev.x, ev.y, { maxR: 146, color: '#e6d8ff', inkColor: INK.CHAR, heavy: true, duration: 0.38 });
      spawnInkFlicks(ev.x, ev.y, 1, 22, '#ccb4ff', 1.28, 72);
    } else if (ev.type === 'tl_pillar_overload') {
      app.audio.play('tl_pillar_shock', { pan: audioPanAt(ev.x) });
      app.audio.play('posture_break', { pan: audioPanAt(ev.x) });
      fx.hitstop = Math.max(fx.hitstop, 0.125);
      fx.shake = Math.max(fx.shake, 18);
      fx.camZoomPulse = Math.max(fx.camZoomPulse, 0.078);
      fx.impactFrame = Math.max(fx.impactFrame, 0.04);
      fx.flashPulse = Math.max(fx.flashPulse, 0.28);
      spawnShockwave(ev.x, ev.y, { maxR: 190, color: '#dcd0ff', inkColor: INK.CHAR, heavy: true, squashY: 0.48, duration: 0.48 });
      spawnShockwave(ev.x, ev.y - 26, { maxR: 124, color: '#a890f8', inkColor: '#201830', heavy: true, squashY: 0.56, duration: 0.36 });
      spawnSlamDebris(ev.x, ev.y, ev.faceSign || 1, true);
      spawnInkFlicks(ev.x, ev.y - 36, ev.faceSign || 1, 26, '#c8b4ff', 1.40, 88);
      app.continent?.thunderBiome?.triggerConductorNear?.(app.stage?.props, app.enemies, ev.x, ev.y, 150, { onEffect: handleEffect, fromLightning: true });
    } else if (ev.type === 'tl_sky_ritual_start') {
      app.audio.play('tl_sky_ritual', { pan: audioPanAt(ev.x) });
      fx.shake = Math.max(fx.shake, 6.5);
      spawnShockwave(ev.x, ev.y - 78, { maxR: 156, color: '#d8c4ff', inkColor: '#241a3a', heavy: false, squashY: 0.54, duration: 0.52 });
      spawnInkFlicks(ev.x, ev.y - 84, ev.faceSign || -1, 14, '#c4a8ff', 1.08, 50);
    } else if (ev.type === 'tl_sky_ritual_cast') {
      app.audio.play('tl_storm_rush', { pan: audioPanAt(ev.x) });
      const tb = app.continent && app.continent.thunderBiome;
      if (tb && typeof tb.triggerLightningAt === 'function') {
        tb.triggerLightningAt(ev.x, ev.y, { warnSec: 0.65, targetHero: true });
        tb.triggerLightningAt(ev.x - 135, ev.y + 68, { warnSec: 0.90, targetHero: false });
        tb.triggerLightningAt(ev.x + 125, ev.y - 58, { warnSec: 1.10, targetHero: false });
      }
    } else if (ev.type === 'tl_ritual_interrupted') {
      app.audio.play('tl_ritual_break', { pan: audioPanAt(ev.x) });
      app.audio.play('posture_break', { pan: audioPanAt(ev.x) });
      fx.hitstop = Math.max(fx.hitstop, 0.12);
      fx.shake = Math.max(fx.shake, 16);
      fx.camZoomPulse = Math.max(fx.camZoomPulse, 0.072);
      fx.impactFrame = Math.max(fx.impactFrame, 0.038);
      spawnShockwave(ev.x, ev.y, { maxR: 164, color: '#e6d8ff', inkColor: '#482878', heavy: true, duration: 0.44 });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign || 1, 24, '#d0b8ff', 1.34, 78);
    } else if (ev.type === 'xw_sword_blades') {
      const isCrimson = ev.windStyle === 'xuanmo_crimson' || Boolean(ev.enemy && ev.enemy.phase2);
      app.audio.play(isCrimson ? 'xw_blood_array' : 'xw_ink_surge', { pan: audioPanAt(ev.x) });
      const baseA = typeof ev.angle === 'number' ? ev.angle : 0;
      const spreads = isCrimson ? [-0.24, 0, 0.24] : [-0.14, 0.14];
      for (const offA of spreads) {
        spawnSwordWave(app.stage, {
          owner: ev.enemy,
          team: 'enemy',
          x: ev.x,
          y: ev.y - 52,
          groundY: ev.y,
          angle: baseA + offA,
          speed: isCrimson ? 585 : 535,
          dmg: isCrimson ? 18 : 16,
          postureDmg: isCrimson ? 26 : 22,
          heavy: isCrimson,
          frost: false,
          windStyle: isCrimson ? 'xuanmo_crimson' : 'xuanmo_gold',
          life: 1.08,
        });
      }
      spawnShockwave(ev.x, ev.y - 48, { maxR: 108, color: isCrimson ? '#ff6268' : '#ecc268', inkColor: '#221420', heavy: isCrimson, duration: 0.34 });
      spawnInkFlicks(ev.x, ev.y - 52, ev.faceSign || -1, 18, isCrimson ? '#ff545e' : '#e6be6a', 1.24, 66, baseA);
    } else if (ev.type === 'xw_blade_reflected_hit') {
      app.audio.play('xw_blade_reflect', { pan: audioPanAt(ev.x) });
      fx.hitstop = Math.max(fx.hitstop, 0.115);
      fx.shake = Math.max(fx.shake, 15);
      fx.camZoomPulse = Math.max(fx.camZoomPulse, 0.068);
      spawnClash(ev.x, ev.y, { duration: 0.40, perfect: true });
      spawnShockwave(ev.x, ev.y, { maxR: 154, color: ev.crimson ? '#ff7c74' : '#ffe694', inkColor: INK.CHAR, heavy: true, duration: 0.40 });
      spawnInkFlicks(ev.x, ev.y, 1, 24, ev.crimson ? '#ff6864' : '#f2ca70', 1.32, 76);
    } else if (ev.type === 'xw_ink_ritual_start') {
      app.audio.play('xw_ink_ritual', { pan: audioPanAt(ev.x) });
      fx.shake = Math.max(fx.shake, 7.5);
      spawnShockwave(ev.x, ev.y - 80, { maxR: 168, color: '#ff5c66', inkColor: '#240e18', heavy: false, squashY: 0.54, duration: 0.56 });
      spawnInkFlicks(ev.x, ev.y - 84, ev.faceSign || -1, 16, '#f2ba62', 1.12, 56);
    } else if (ev.type === 'xw_ink_ritual_cast') {
      app.audio.play('xw_eclipse_cleft', { pan: audioPanAt(ev.x) });
      const offsets = [[0, 0, 0.68], [-115, 58, 0.90], [115, -52, 1.08]];
      for (const [ox, oy, dly] of offsets) {
        spawnHazardStrike(app.stage, {
          x: ev.x + ox, y: ev.y + oy,
          radius: 82, delay: dly, dmg: 20, postureDmg: 28, style: 'cleft',
        });
      }
      spawnShockwave(ev.bossX || ev.x, (ev.bossY || ev.y) - 42, { maxR: 196, color: '#ff4c58', inkColor: '#1a0a12', heavy: true, duration: 0.48 });
    } else if (ev.type === 'xw_ritual_interrupted') {
      app.audio.play('xw_ritual_break', { pan: audioPanAt(ev.x) });
      fx.hitstop = Math.max(fx.hitstop, 0.125);
      fx.shake = Math.max(fx.shake, 17);
      fx.camZoomPulse = Math.max(fx.camZoomPulse, 0.078);
      fx.impactFrame = Math.max(fx.impactFrame, 0.042);
      spawnShockwave(ev.x, ev.y, { maxR: 174, color: '#ffd884', inkColor: '#6c1824', heavy: true, duration: 0.46 });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign || 1, 26, '#ff6a64', 1.38, 82);
    } else if (ev.type === 'war_drum_break') {
      app.audio.play('pillar_collapse', { pan: audioPanAt(ev.x) });
      app.audio.play('posture_break', { pan: audioPanAt(ev.x) });
      fx.hitstop = Math.max(fx.hitstop, 0.085);
      fx.shake = Math.max(fx.shake, 14);
      fx.flashPulse = Math.max(fx.flashPulse, 0.24);
      spawnShockwave(ev.x, ev.y, { maxR: 185, color: '#ffd87a', inkColor: INK.CHAR, heavy: true, squashY: 0.46, duration: 0.46 });
      spawnInkFlicks(ev.x, ev.y, 1, 22, '#c83424', 1.35, 76);
      let shocked = 0;
      for (const en of app.enemies || []) {
        if (!en || en.hiddenMigrated || en.animState === 'dead' || en.standDown) continue;
        if (Math.hypot(en.x - ev.x, en.y - ev.y) <= 640) {
          en.drumBuffTimer = 0;
          en.posture = Math.min(en.maxPosture, (en.posture || 0) + (en.isBoss ? 22 : 38));
          en.stunTimer = Math.max(en.stunTimer || 0, en.isBoss ? 0.45 : 1.25);
          if (!en.isBoss && en.combat && en.combat.activeMove && !en.combat.activeMove.hyperArmor) {
            en.combat.activeMove = null;
            en.activeArc = null;
            en.animState = 'stalk';
          }
          if (!en.isBoss) {
            en.murmur = { text: '战鼓被劈碎了！稳住阵脚！', life: 2.2, maxLife: 2.2, allowInCombat: true };
            shocked += 1;
          }
        }
      }
    } else if (ev.type === 'barricade_break') {
      app.audio.play('pillar_collapse');
      fx.shake = Math.max(fx.shake, 10);
      spawnShockwave(ev.x, ev.y, { maxR: 82, color: '#d8b47c', duration: 0.30 });
    } else if (ev.type === 'cracked_rock_clang') {
      app.audio.play('guard_block', { material: 'stone' });
      spawnClash(ev.x, ev.y, { duration: 0.20, perfect: false });
    } else if (ev.type === 'enemy_deflect_counter') {
      app.audio.play('parry_perfect', { pan: audioPanAt(ev.x), weaponClass: ev.weaponClass || 'modao_heavy' });
      fx.hitstop = Math.max(fx.hitstop, 0.065);
      fx.shake = Math.max(fx.shake, 9);
      spawnClash(ev.x, ev.y, { duration: 0.34, perfect: true });
      spawnShockwave(ev.x, ev.y, { maxR: 88, color: '#ffe696', heavy: true, duration: 0.28 });
    } else if (ev.type === 'boss_phase_roar_pulse') {
      app.audio.play('ground_slam');
      fx.shake = Math.max(fx.shake, 18);
      fx.flashPulse = Math.max(fx.flashPulse, 0.26);
      spawnShockwave(ev.x, ev.y - 12, { maxR: 195, color: '#ff6438', inkColor: INK.CHAR, heavy: true, squashY: 0.56, duration: 0.44 });
      // 安全震退贴脸玩家（绝不秒杀，给玩家清晰喘息与阶段换挡仪式感！）
      const rdx = app.hero.x - ev.x, rdy = app.hero.y - ev.y;
      const rd = Math.hypot(rdx, rdy) || 1;
      if (rd < 205 && app.hero.hp > 0 && app.hero.iframes <= 0) {
        app.hero.vx = (rdx / rd) * 440;
        app.hero.vy = (rdy / rd) * 320;
        app.hero.posture = Math.min(app.hero.maxPosture - 1, app.hero.posture + 18);
      }
      // 各 Boss 专属二阶段场地异变！
      if (ev.archetype === 'chiwei') {
        const activeProps = (app.worldState.activeCave && app.worldState.activeCave.props) || app.stage.props || [];
        let snuffed = 0;
        for (const pr of activeProps) {
          if (pr.type === 'canal_brazier' && pr.lit && Math.hypot(pr.x - ev.x, pr.y - ev.y) < 620 && snuffed < 2) {
            pr.lit = false;
            snuffed += 1;
            app.audio.play('brazier_snuff', { pan: audioPanAt(pr.x) });
            spawnShockwave(pr.x, pr.y - 24, { maxR: 82, color: '#8a9aa6', inkColor: INK.CHAR, duration: 0.38 });
          }
        }
        if (ev.enemy) {
          ev.enemy.inShadowStealth = true;
          ev.enemy.shadowTimer = 2.4;
        }
      } else if (ev.archetype === 'shen') {
        // 沈孤鸿二阶段强行唤起满强度朔风！
        if (app.stage.galeState) {
          app.stage.galeState.phase = 'surge';
          app.stage.galeState.strength = 1.0;
          app.stage.galeState.timer = 7.4;
        }
        spawnHazardStrike(app.stage, { x: app.hero.x, y: app.hero.y, radius: 74, delay: 0.85, dmg: 16, postureDmg: 24, style: 'frost_sword' });
      } else if (ev.archetype === 'yantuo') {
        // 严拓二阶段「弃盾焚营 · 末日焦土火海」以自身为中心轰然铺开（不再依赖三块固定油沟！）
        if (ev.enemy) {
          ev.enemy.burnTimer = 0;
          ev.enemy.scorchedAuraProgress = Math.max(ev.enemy.scorchedAuraProgress || 0, 0.35);
        }
        spawnCrack(ev.x, ev.y + 4, { faceSign: 1, scale: 1.32, life: 3.0 });
        spawnEmberSparks(ev.x, ev.y - 18, 20, { speedScale: 1.20, upwardBias: 88, hot: true });
      } else if (ev.archetype === 'general') {
        spawnCrack(ev.x, ev.y + 4, { faceSign: 1, scale: 1.24, life: 3.2 });
      } else if (ev.archetype === 'xiewujiu') {
        spawnCrack(ev.x, ev.y + 4, { faceSign: 1, scale: 1.38, life: 3.6 });
        const isP3 = Boolean(ev.enemy && ev.enemy.phase3);
        const strikeCnt = isP3 ? 3 : 2;
        for (let k = 0; k < strikeCnt; k++) {
          const ang = (k / strikeCnt) * Math.PI * 2 + 0.45;
          spawnHazardStrike(app.stage, {
            x: app.hero.x + Math.cos(ang) * (isP3 ? 96 : 112),
            y: app.hero.y + Math.sin(ang) * (isP3 ? 68 : 78),
            radius: 76, delay: 0.85 + k * 0.14, dmg: 18, postureDmg: 26,
            style: isP3 ? 'ember' : 'cleft',
          });
        }
      }
    } else if (ev.type === 'chiwei_ink_splash') {
      app.audio.play('brazier_snuff', { pan: audioPanAt(ev.x) });
      app.audio.play('slash_heavy', { pan: audioPanAt(ev.x) });
      fx.shake = Math.max(fx.shake, 7.5);
      const caveRt = app.worldState.activeCave;
      const cnt = ev.count || 4;
      const baseA = ev.angle || 0;
      for (let k = 0; k < cnt; k++) {
        const frac = cnt > 1 ? (k / (cnt - 1) - 0.5) * 2 : 0;
        const a = baseA + frac * 0.78;
        const dist = 76 + (1 - Math.abs(frac)) * 78 + (k % 2) * 18;
        const sx = ev.x + Math.cos(a) * dist;
        const sy = ev.y + Math.sin(a) * dist * 0.78;
        if (caveRt && caveRt.inkSplashes) {
          caveRt.inkSplashes.push({
            x: sx, y: sy, angle: a,
            scale: 0.92 + (1 - Math.abs(frac)) * 0.42,
            seed: k * 2.7 + (ev.x * 0.03),
            life: 3.6, maxLife: 3.6,
          });
          if (caveRt.inkSplashes.length > 22) caveRt.inkSplashes.shift();
        }
        spawnInkFlicks(sx, sy - 16, Math.cos(a) >= 0 ? 1 : -1, 8, k % 2 === 0 ? INK.CINNABAR : INK.CHAR, 1.15, 52, a);
      }
    } else if (ev.type === 'chiwei_ink_wave') {
      app.audio.play('slash_heavy', { pan: audioPanAt(ev.x) });
      app.audio.play('water_ripple', { pan: audioPanAt(ev.x) });
      const caveRt = app.worldState.activeCave;
      const angles = ev.spread ? [ev.angle - 0.24, ev.angle + 0.24] : [ev.angle];
      for (const a of angles) {
        if (caveRt && caveRt.inkWaves) {
          caveRt.inkWaves.push({
            owner: ev.owner || null,
            team: 'enemy',
            x: ev.x,
            y: ev.y,
            vx: Math.cos(a) * (ev.speed || 430),
            vy: Math.sin(a) * (ev.speed || 430) * 0.84,
            angle: a,
            dmg: ev.dmg || 16,
            postureDmg: ev.postureDmg || 24,
            life: 1.55,
            maxLife: 1.55,
          });
          if (caveRt.inkWaves.length > 10) caveRt.inkWaves.shift();
        } else {
          spawnSwordWave(app.stage, {
            owner: ev.owner || null, team: 'enemy',
            x: ev.x, y: ev.y, groundY: ev.groundY || ev.y,
            angle: a, speed: ev.speed || 460, dmg: ev.dmg || 16, postureDmg: ev.postureDmg || 24, heavy: true,
          });
        }
      }
    } else if (ev.type === 'spawn_hazard_strike') {
      spawnHazardStrike(app.stage, ev);
    } else if (ev.type === 'hazard_strike_detonate') {
      const isReedCross = ev.style === 'reed_trap';
      const isFrostCrack = ev.style === 'frost_sword';
      const isEmberFissure = ev.style === 'ember';
      const isVine = ev.style === 'vine';
      app.audio.play(isEmberFissure ? 'fire_ignite' : isFrostCrack ? 'ice_shatter' : isVine ? 'lql_vine_eruption' : isReedCross ? 'slash_heavy' : 'ground_slam');
      fx.shake = Math.max(fx.shake, 11);
      const waveColor = isFrostCrack ? '#c8ecff' : isEmberFissure ? '#ff8e36' : INK.CINNABAR;
      if (isEmberFissure) {
        // 焦土爆炎地缝引爆：多道焦橙裂锋 + 地裂焦痕 + 烈焰溅星（零圆形波纹！）
        spawnCutFlash(ev.x, ev.y - 20, 1, { heavy: true, color: '#ff9436', angle: (ev.angle || 0) + 0.45 });
        spawnCutFlash(ev.x, ev.y - 20, -1, { heavy: true, color: '#e63a24', angle: (ev.angle || 0) - 0.45 });
        spawnCrack(ev.x, ev.y, { faceSign: 1, angle: ev.angle || 0, scale: 1.05, life: 2.8 });
        spawnInkFlicks(ev.x, ev.y - 16, 1, 20, '#ff8e36', 1.32, 76, ev.angle || 0);
      } else if (isFrostCrack) {
        spawnCutFlash(ev.x, ev.y - 24, 1, { heavy: true, color: '#ccf6ff', angle: Math.PI * 0.5 });
        spawnCrack(ev.x, ev.y, { faceSign: 1, angle: ev.angle || 0, scale: 1.05, life: 2.6 });
        spawnInkFlicks(ev.x, ev.y - 18, 1, 20, '#baefff', 1.30, 74, ev.angle || 0);
      } else if (isReedCross) {
        const baseA = ev.angle || 0.42;
        const halfLen = (ev.slashLen || (ev.radius || 86) * 2.05) * 0.5;
        for (const a of [baseA + 0.62, baseA - 0.62]) {
          spawnCutFlash(ev.x, ev.y - 18, Math.cos(a) >= 0 ? 1 : -1, { heavy: true, color: '#e63428', angle: a });
          spawnInkFlicks(ev.x, ev.y - 16, Math.cos(a) >= 0 ? 1 : -1, 14, INK.CINNABAR, 1.28, 68, a);
          const caveRt = app.worldState.activeCave;
          if (caveRt && caveRt.inkSplashes) {
            for (const sgn of [-0.55, 0, 0.55]) {
              caveRt.inkSplashes.push({
                x: ev.x + Math.cos(a) * halfLen * sgn,
                y: ev.y + Math.sin(a) * halfLen * sgn * 0.68,
                angle: a, scale: sgn === 0 ? 1.12 : 0.78, seed: a * 3.1 + sgn,
                life: 3.2, maxLife: 3.2,
              });
            }
            if (caveRt.inkSplashes.length > 22) caveRt.inkSplashes.splice(0, caveRt.inkSplashes.length - 22);
          }
        }
      } else {
        spawnShockwave(ev.x, ev.y, { maxR: ev.radius * 1.15, color: waveColor, heavy: true, squashY: 0.52, duration: 0.34 });
        spawnCrack(ev.x, ev.y, { faceSign: 1, angle: ev.angle || 0, scale: 0.85, life: 2.2 });
      }
      if (ev.style === 'ember') {
        igniteFireAt(app.stage, ev.x, ev.y, ev.radius * 0.9, app.enemies, { onEffect: handleEffect, onHazardHit: applyHazardHit });
      } else if (ev.style === 'venom_lob') {
        spawnMiasmaCloud(app.stage, ev.x, ev.y, { r: 88, life: 4.2, onEffect: handleEffect });
        spawnInkFlicks(ev.x, ev.y - 10, 1, 12, '#a8e854', 1.1, 44);
      } else if (ev.style === 'vine') {
        spawnInkFlicks(ev.x, ev.y - 16, 1, 14, '#4cc878', 1.15, 52);
      }
      let hitHazard = false;
      if (app.hero.hp > 0) {
        if (isFrostCrack) {
          const baseA = ev.angle || 0;
          const halfLen = (ev.slashLen || (ev.radius || 78) * 2.15) * 0.5;
          const dx = Math.cos(baseA) * halfLen;
          const dy = Math.sin(baseA) * halfLen * 0.68;
          const x1 = ev.x - dx, y1 = ev.y - dy;
          const x2 = ev.x + dx, y2 = ev.y + dy;
          const sx = x2 - x1, sy = y2 - y1;
          const t = clamp(((app.hero.x - x1) * sx + (app.hero.y - y1) * sy) / (sx * sx + sy * sy || 1), 0, 1);
          hitHazard = Math.hypot(app.hero.x - (x1 + sx * t), app.hero.y - (y1 + sy * t)) <= 38;
        } else if (isReedCross) {
          const baseA = ev.angle || 0.42;
          const halfLen = (ev.slashLen || (ev.radius || 86) * 2.05) * 0.5;
          for (const a of [baseA + 0.62, baseA - 0.62]) {
            const dx = Math.cos(a) * halfLen;
            const dy = Math.sin(a) * halfLen * 0.68;
            const x1 = ev.x - dx, y1 = ev.y - dy;
            const x2 = ev.x + dx, y2 = ev.y + dy;
            const sx = x2 - x1, sy = y2 - y1;
            const t = clamp(((app.hero.x - x1) * sx + (app.hero.y - y1) * sy) / (sx * sx + sy * sy || 1), 0, 1);
            const dist = Math.hypot(app.hero.x - (x1 + sx * t), app.hero.y - (y1 + sy * t));
            if (dist <= 34) { hitHazard = true; break; }
          }
        } else {
          hitHazard = Math.hypot(app.hero.x - ev.x, (app.hero.y - ev.y) * 1.25) <= ev.radius;
        }
      }
      if (hitHazard) {
        if (app.hero.iframes > 0) {
          if (!app.hero.evadeRewarded && app.hero.animState === 'dash') {
            app.hero.evadeRewarded = true;
            app.hero.combat.riposteWindow = 0.92;
            fx.shadowSlow = 0.26;
            app.audio.play('evade_shadow');
          }
        } else {
          app.hero.hp = Math.max(0, app.hero.hp - (ev.dmg || 18));
          app.hero.posture = Math.min(app.hero.maxPosture, app.hero.posture + (ev.postureDmg || 22));
          app.hero.hitFlash = 0.24;
          app.hero.iframes = 0.42;
          fx.hurtVignette = Math.max(fx.hurtVignette, 0.65);
          if (app.hero.hp <= 0) app.onHeroDefeated(-app.hero.faceSign);
          else startCombatAction(app.hero, 'hurt_recoil', { onEffect: handleEffect });
        }
      }
    } else if (ev.type === 'enemy_unblockable_warn') {
      if (ev.archetype === 'steppe_wolf' || ev.archetype === 'mire_toad') {
        app.audio.play('beast_wolf_growl', { pan: audioPanAt(ev.x) });
      }
      app.audio.play('unblockable_warn', { pan: audioPanAt(ev.x) });
    } else if (ev.type === 'yantuo_fire_sacrifice') {
      // 小兵在火海中焚灭化作赤金火魂飞入严拓体内回血！
      app.audio.play('fire_ignite', { pan: audioPanAt(ev.x) });
      fx.shake = Math.max(fx.shake, 5.5);
      spawnEmberSparks(ev.x, ev.y, 12, { speedScale: 0.95, upwardBias: 76 });
      spawnEmberSparks(ev.tx, ev.ty, 10, { speedScale: 0.78, upwardBias: 64, hot: true });
      const sy0 = ev.y - vfxLiftAt(ev.x, ev.y);
      const sy1 = ev.ty - vfxLiftAt(ev.tx, ev.ty);
      for (let k = 0; k < 10; k++) {
        const dur = 0.42 + Math.random() * 0.24;
        const jx = (Math.random() - 0.5) * 28;
        const jy = (Math.random() - 0.5) * 22;
        fx.healWisps.push({
          x: ev.x + jx,
          y: sy0 + jy,
          vx: (ev.tx - (ev.x + jx)) / dur,
          vy: (sy1 - (sy0 + jy)) / dur - 24,
          r: 2.8 + Math.random() * 2.4,
          color: k % 2 === 0 ? '#ff7424' : '#ffe484',
          life: dur,
          maxLife: dur,
        });
      }
      if (fx.healWisps.length > 64) fx.healWisps.splice(0, fx.healWisps.length - 64);
    } else if (ev.type === 'flame_skull_fuse') {
      app.audio.play('fire_ignite', { pan: audioPanAt(ev.x) });
      spawnEmberSparks(ev.x, ev.y, 7, { speedScale: 0.65, upwardBias: 58, hot: true });
    } else if (ev.type === 'flame_skull_explode') {
      app.audio.play('fire_ignite', { pan: audioPanAt(ev.x) });
      app.audio.play('ground_slam', { pan: audioPanAt(ev.x) });
      fx.shake = Math.max(fx.shake, ev.punted ? 12 : 9);
      spawnCutFlash(ev.x, ev.y - 18, 1, { heavy: true, color: '#ff9634', angle: 0.42 });
      spawnCutFlash(ev.x, ev.y - 18, -1, { heavy: true, color: '#e63622', angle: -0.42 });
      spawnEmberSparks(ev.x, ev.y - 18, 18, { speedScale: 1.25, upwardBias: 92, hot: true });
      spawnCrack(ev.x, ev.y, { faceSign: 1, scale: 0.72, life: 2.2 });
      const ytRef = (app.enemies || []).find((e) => e && e.archetype === 'yantuo');
      if (ytRef) ytRef._skullExplosions = (ytRef._skullExplosions || 0) + 1;
      const blastR = ev.radius || 96;
      if (ev.punted) {
        // 被玩家重劈/拔刀抽飞的小火骷髅回轰严拓！
        for (const en of app.enemies || []) {
          if (!en || en.animState === 'dead' || en.isFlameSkull) continue;
          if (Math.hypot(en.x - ev.x, (en.y - ev.y) * 1.25) <= blastR) {
            applyHazardHit(en, {
              dmg: ev.dmg || 36,
              postureDmg: 28,
              knockX: (en.x >= ev.x ? 1 : -1) * 160,
              ignite: false,
              label: '反震焦骷!',
            });
          }
        }
      } else if (app.hero && app.hero.hp > 0 && app.hero.iframes <= 0) {
        if (Math.hypot(app.hero.x - ev.x, (app.hero.y - ev.y) * 1.32) <= blastR) {
          app.hero.hp = Math.max(0, app.hero.hp - (ev.dmg || 16));
          app.hero.hitFlash = 0.24;
          app.hero.iframes = 0.42;
          fx.hurtVignette = Math.max(fx.hurtVignette, 0.58);
          if (app.hero.hp <= 0) app.onHeroDefeated(ev.x >= app.hero.x ? -1 : 1);
          else startCombatAction(app.hero, 'hurt_recoil', { onEffect: handleEffect });
        }
      }
    } else if (ev.type === 'yantuo_shield_clang') {
      app.audio.play('yantuo_shield_clang', { pan: audioPanAt(ev.x) });
      fx.hitstop = Math.max(fx.hitstop, ev.hitstop || 0.055);
      fx.shake = Math.max(fx.shake, ev.shake || 8);
      spawnClash(ev.x, ev.y, { duration: 0.28, perfect: false });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign || 1, 10, '#ffae48', 0.96, 38, ev.angle);
    } else if (ev.type === 'enemy_guard') {
      app.audio.play('guard_block', { material: ev.material || 'garrison', weaponClass: ev.weaponClass || '', pan: audioPanAt(ev.x) });
      spawnClash(ev.x, ev.y, { duration: 0.24, perfect: false });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign, 6, '#dce8f2', 0.8, 30, ev.angle);
    } else if (ev.type === 'ally_strike') {
      app.audio.play(ev.heavy ? 'hit_heavy' : 'hit_cut', { material: 'cloth', pan: audioPanAt(ev.x) });
      spawnCutFlash(ev.x, ev.y, 1, { heavy: Boolean(ev.heavy), color: ev.color || '#f0c46c', angle: ev.angle || 0 });
      spawnInkFlicks(ev.x, ev.y, 1, 10, ev.color || '#f0c46c', 0.95, 48, ev.angle || 0);
      if (ev.heavy) spawnShockwave(ev.x, ev.y + 18, { maxR: 84, color: ev.color || '#f0c46c', heavy: false, squashY: 0.44, duration: 0.30 });
    } else if (ev.type === 'enemy_hit_light') {
      app.audio.play('hit_cut', { material: ev.material || 'cloth', pan: audioPanAt(ev.x) });
      fx.hitstop = Math.max(fx.hitstop, 0.048);
      fx.shake = Math.max(fx.shake, 7.5);
      kickCamera(ev.angle, 8.5);
      spawnCutFlash(ev.x, ev.y, ev.faceSign, { heavy: false, color: '#d93829', angle: ev.angle });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign, 16, INK.CINNABAR, 1.12, 60, ev.angle);
    } else if (ev.type === 'enemy_hit_heavy') {
      app.audio.play('hit_heavy', { material: ev.material || 'cloth', pan: audioPanAt(ev.x) });
      fx.hitstop = Math.max(fx.hitstop, 0.088);
      fx.shake = Math.max(fx.shake, 13.5);
      fx.camZoomPulse = Math.max(fx.camZoomPulse, 0.042);
      kickCamera(ev.angle, 15.0);
      fx.flashPulse = Math.max(fx.flashPulse, 0.24);
      fx.impactFrame = Math.max(fx.impactFrame, 0.036);
      spawnCutFlash(ev.x, ev.y, ev.faceSign, { heavy: true, color: '#f2b84b', angle: ev.angle });
      spawnShockwave(ev.x, ev.y, { maxR: 90, color: '#f2b84b', heavy: true, duration: 0.28 });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign, 26, INK.GOLD, 1.35, 86, ev.angle);
    } else if (ev.type === 'drink_gourd_complete') {
      if (app.hero.hp > 0 && (app.hero.gourds || 0) > 0) {
        app.hero.gourds -= 1;
        app.hero.hp = Math.min(app.hero.maxHp, app.hero.hp + 42);
        app.audio.play('gourd_heal', { pan: audioPanAt(app.hero.x) });
        fx.healVignette = 0.65;
        spawnHealWisps(app.hero.x, app.hero.y - 38, 16);
      }
    } else if (ev.type === 'charge_ready') {
      app.audio.play('charge_ready', { pan: audioPanAt(ev.x) });
      spawnClash(ev.x, ev.y, { duration: 0.24, perfect: true });
      spawnInkFlicks(ev.x, ev.y, app.hero.faceSign, 7, INK.GOLD, 0.85, 36);
    } else if (ev.type === 'iaido_ready') {
      app.audio.play('iaido_ready', { pan: audioPanAt(ev.x) });
      spawnClash(ev.x, ev.y, { duration: 0.22, perfect: true });
      spawnInkFlicks(ev.x, ev.y, app.hero.faceSign, 6, '#f6e7c4', 0.72, 28);
    } else if (ev.type === 'enemy_env_hit') {
      app.audio.play('hit_heavy', { material: ev.material || 'cloth', pan: audioPanAt(ev.x) });
      spawnShockwave(ev.x, ev.y, { maxR: 78, color: '#ff8e36', heavy: true, duration: 0.30 });
      spawnInkFlicks(ev.x, ev.y, 1, 18, '#f08c28', 1.18, 86);
    } else if (ev.type === 'enemy_burn_tick') {
      spawnInkFlicks(ev.x, ev.y, 1, 5, '#ff7b3b', 0.55, 90);
    } else if (ev.type === 'posture_break') {
      app.audio.play('posture_break', { pan: audioPanAt(ev.x) });
      fx.inkContrastFlash = 0.65;
      fx.impactFrame = 0.048;
      spawnClash(ev.x, ev.y, { duration: 0.42, perfect: true });
      spawnShockwave(ev.x, ev.y, { maxR: 122, color: '#ff5242', inkColor: INK.CHAR, heavy: true, duration: 0.38 });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign, 20, '#ff5242', 1.25, 70);
    } else if (ev.type === 'bow_draw') {
      const sp = spatialAudioOpts(ev.x, ev.y, 680);
      if (sp) app.audio.play('bow_draw', sp);
    } else if (ev.type === 'arrow_fire') {
      const sp = spatialAudioOpts(ev.x, ev.y, 760);
      if (sp) app.audio.play(ev.venomDart ? 'reed_cut' : 'bow_release', sp);
      spawnEnemyArrow(app.stage, {
        owner: ev.enemy,
        x: ev.x, y: ev.y,
        targetX: ev.targetX, targetY: ev.targetY,
        speed: ev.speed, dmg: ev.dmg, postureDmg: ev.postureDmg, fiery: ev.fiery, venomDart: ev.venomDart,
      });
      spawnInkFlicks(ev.x, ev.y, ev.enemy ? ev.enemy.faceSign : -1, 5, ev.venomDart ? '#68f2a8' : (ev.fiery ? '#ff8e36' : INK.PAPER_BRIGHT), 0.72, 18);
    } else if (ev.type === 'fern_smoke_burst') {
      app.audio.play('reed_rustle', { pan: audioPanAt(ev.x) });
      spawnShockwave(ev.x, ev.y - 12, { maxR: 78, color: '#78d89a', inkColor: '#1e3e2a', squashY: 0.48, duration: 0.38 });
      spawnInkFlicks(ev.x, ev.y - 18, ev.faceSign || 1, 10, '#62c484', 0.95, 38);
    } else if (ev.type === 'toad_venom_lob') {
      app.audio.play('oil_splash', { pan: audioPanAt(ev.x) });
      spawnInkFlicks(ev.x, ev.y - 24, ev.faceSign || 1, 8, '#b6f05c', 0.9, 32);
      spawnHazardStrike(app.stage, {
        x: ev.targetX,
        y: ev.targetY,
        radius: ev.radius || 76,
        delay: 0.64,
        dmg: ev.dmg || 14,
        postureDmg: ev.postureDmg || 18,
        style: 'venom_lob',
        angle: 0,
      });
    } else if (ev.type === 'arrow_hit_stone') {
      const sp = spatialAudioOpts(ev.x, ev.y, 720);
      if (sp) app.audio.play('arrow_hit_stone', sp);
      spawnClash(ev.x, ev.y, { duration: 0.18, perfect: false });
    } else if (ev.type === 'pebble_throw') {
      app.audio.play('pebble_throw', { pan: audioPanAt(ev.x) });
    } else if (ev.type === 'pebble_land') {
      const hitOasisWater = app.continent && app.continent.inkSanctuaries
        && app.continent.inkSanctuaries.triggerPebbleWaterSplash(ev.x, ev.y);
      const hitRfWater = !hitOasisWater && app.continent && app.continent.rainforestBiome
        && app.continent.rainforestBiome.triggerPebbleWaterSplash(ev.x, ev.y);
      const hitGrWater = !hitOasisWater && !hitRfWater && app.continent && app.continent.grasslandBiome
        && app.continent.grasslandBiome.triggerPebbleWaterSplash(ev.x, ev.y);
      app.audio.play((hitOasisWater || hitRfWater || hitGrWater) ? 'oasis_spring' : 'pebble_land', { pan: audioPanAt(ev.x) });
    } else if (ev.type === 'dart_throw') {
      app.audio.play('slash_light', { pan: audioPanAt(ev.x) });
    } else if (ev.type === 'dart_hit') {
      app.audio.play('parry_normal', { pan: audioPanAt(ev.x) });
      spawnClash(ev.x, ev.y, { duration: 0.24, perfect: false });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign || 1, 10, '#e8f1f6', 0.9, 44);
    } else if (ev.type === 'smoke_throw') {
      app.audio.play('pebble_throw', { pan: audioPanAt(ev.x) });
    } else if (ev.type === 'smoke_burst') {
      app.audio.play('reed_rustle', { pan: audioPanAt(ev.x) });
      app.audio.play('pebble_land', { pan: audioPanAt(ev.x) });
      fx.shake = Math.max(fx.shake, 5.5);
      spawnShockwave(ev.x, ev.y - 16, { maxR: ev.r || 140, color: '#8fa4a8', inkColor: INK.CHAR, squashY: 0.46, duration: 0.45 });
      if (Number.isFinite(ev.x) && Number.isFinite(ev.y)) {
        const sy = ev.y - vfxLiftAt(ev.x, ev.y);
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2;
          const spd = 44 + Math.random() * 58;
          fx.dustPuffs.push({
            x: ev.x + Math.cos(a) * 28,
            y: sy - 8 + Math.sin(a) * 14,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd * 0.48 - (12 + Math.random() * 18),
            r: 32 + Math.random() * 20,
            grow: 30 + Math.random() * 22,
            life: 0.72,
            maxLife: 0.72,
            dark: true,
          });
        }
        if (fx.dustPuffs.length > 80) fx.dustPuffs.splice(0, fx.dustPuffs.length - 80);
      }
    } else if (ev.type === 'stealth_hit') {
      app.audio.play('stealth_strike', { pan: audioPanAt(ev.x) });
      fx.hitstop = Math.max(fx.hitstop, 0.11);
      fx.shake = Math.max(fx.shake, 12);
      fx.inkContrastFlash = 0.84;
      fx.impactFrame = 0.056;
      spawnClash(ev.x, ev.y, { duration: 0.42, perfect: true });
      spawnCutFlash(ev.x, ev.y, ev.faceSign, { heavy: true, execution: true, color: '#d82820' });
      spawnShockwave(ev.x, ev.y, { maxR: 132, color: '#ff4838', inkColor: INK.CHAR, heavy: true, duration: 0.40 });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign, 30, INK.CINNABAR, 1.48, 92);
      app.onAssassinationShockwave?.(ev.x, ev.y, ev.enemy);
      // 听风潜影：暗袭得手瞬间化出隐雾掩护脱身或连环暗杀！
      if (app.hero.skills && app.hero.skills.shadowSense && app.stage.steamClouds) {
        app.stage.steamClouds.push({ x: ev.x, y: app.hero.y, r: 96, life: 4.8, maxLife: 4.8 });
        if (app.stage.steamClouds.length > 10) app.stage.steamClouds.shift();
      }
      if (app.hero.inscriptions && app.hero.inscriptions.crimsonTassel && app.hero.hp > 0) {
        app.hero.hp = Math.min(app.hero.maxHp, app.hero.hp + 28);
        fx.healVignette = Math.max(fx.healVignette, 0.45);
        spawnHealWisps(app.hero.x, app.hero.y - 40, 12);
      }
    } else if (ev.type === 'sharpen_tick') {
      const sp = spatialAudioOpts(ev.x, ev.y, 260);
      if (sp) app.audio.play('sharpen_tick', sp);
    } else if (ev.type === 'enemy_suspicious') {
      const sp = spatialAudioOpts(ev.x, ev.y, 560);
      if (sp) app.audio.play('alert_huh', sp);
    } else if (ev.type === 'enemy_alert') {
      const sp = spatialAudioOpts(ev.x, ev.y, 680);
      if (sp) app.audio.play('enemy_alert', sp);
    } else if (ev.type === 'boss_yielded') {
      app.audio.play('parry_perfect', { pan: audioPanAt(ev.x) });
      fx.hitstop = Math.max(fx.hitstop, 0.12);
      fx.shake = Math.max(fx.shake, 14);
      fx.inkContrastFlash = 0.72;
      spawnClash(ev.x, ev.y, { duration: 0.44, perfect: true });
      spawnShockwave(ev.x, ev.y, { maxR: 132, color: INK.GOLD, inkColor: INK.CHAR, heavy: true, duration: 0.42 });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign || 1, 22, INK.GOLD, 1.32, 74);
      const yBoss = ev.enemy;
      if (yBoss) {
        if (yBoss.archetype === 'chiwei') app.onChiweiDefeated({ spared: true, bossRig: yBoss });
        else if (yBoss.archetype === 'shen') app.onShenDefeated({ spared: true, bossRig: yBoss });
        else if (yBoss.archetype === 'yantuo') app.onYantuoDefeated({ spared: true, bossRig: yBoss });
        else if (yBoss.archetype === 'liuqinglan') app.onLiuqinglanDefeated({ spared: true, bossRig: yBoss });
        else if (yBoss.archetype === 'chile_windlord') app.onChileWindlordDefeated({ spared: true, bossRig: yBoss });
        else if (yBoss.archetype === 'thunder_lord') app.onThunderLordDefeated({ spared: true, bossRig: yBoss });
      }
    } else if (ev.type === 'execution_hit' || ev.type === 'enemy_defeated') {
      if (ev.type === 'execution_hit') {
        app.onAssassinationShockwave?.(ev.x, ev.y, ev.enemy);
      }
      if (ev.type === 'execution_hit' && app.hero.inscriptions && app.hero.inscriptions.crimsonTassel && app.hero.hp > 0) {
        app.hero.hp = Math.min(app.hero.maxHp, app.hero.hp + 28);
        fx.healVignette = Math.max(fx.healVignette, 0.45);
        spawnHealWisps(app.hero.x, app.hero.y - 40, 12);
      }
      if (app.heroBuild && ev.enemy && !ev.enemy.isBoss) {
        app.heroBuild.addMaterial(ev.enemy.archetype === 'bomber' || ev.enemy.archetype === 'shieldman' ? 'iron_nitre' : 'reed_herb', 1);
      }
      app.audio.play('execution', { pan: audioPanAt(ev.x) });
      if (app.continent && app.continent.decals && !app.worldState.activeCave) {
        const dx = (ev.enemy && Number.isFinite(ev.enemy.x)) ? ev.enemy.x : ev.x;
        const dy = (ev.enemy && Number.isFinite(ev.enemy.y)) ? ev.enemy.y : ev.y;
        app.continent.decals.addBattleDecal('ink_blood', dx, dy, {
          angle: ev.angle || 0,
          radius: ev.type === 'execution_hit' ? 48 : 36,
          maxLife: 24,
        });
      }
      fx.hitstop = Math.max(fx.hitstop, ev.type === 'execution_hit' ? 0.125 : 0.068);
      kickCamera(ev.angle, ev.type === 'execution_hit' ? 18.0 : 11.0);
      fx.inkContrastFlash = 0.88;
      fx.impactFrame = ev.type === 'execution_hit' ? 0.068 : 0.045;
      spawnClash(ev.x, ev.y, { duration: 0.46, perfect: true });
      spawnCutFlash(ev.x, ev.y, ev.faceSign, { heavy: true, execution: true, color: '#e02f24' });
      spawnShockwave(ev.x, ev.y, { maxR: 138, color: '#ff4d3b', inkColor: INK.CHAR, heavy: true, duration: 0.42 });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign, 36, INK.CINNABAR, 1.55, 98);
      // 仅 Boss、第 1 幕三卫或携带关键剧情密函的小队长掉落有实质剧情推动的信物（告别满地无意义鸡汤遗言！）
      if (ev.enemy && ev.enemy.animState === 'dead') {
        const deadEn = ev.enemy;
        const isHubGuard = deadEn === app.raiderSoldier || deadEn === app.spearSoldier || deadEn === app.archerSoldier;
        if (deadEn.dropClue) {
          spawnStageRelic(app.stage, deadEn.x, deadEn.y, {
            id: deadEn.dropClue.id,
            title: deadEn.dropClue.title,
            lines: deadEn.dropClue.lines,
            factKey: deadEn.dropClue.factKey || null,
            toastText: deadEn.dropClue.toastText || null,
          });
          spawnShockwave(deadEn.x, deadEn.y - 18, { maxR: 72, color: '#f4d084', heavy: false, duration: 0.42 });
        } else if ((deadEn.isBoss || isHubGuard) && deadEn.story && deadEn.story.relicTitle) {
          spawnStageRelic(app.stage, deadEn.x, deadEn.y, {
            id: `relic_${deadEn.regionKey || deadEn.archetype}`,
            title: deadEn.story.relicTitle,
            lines: deadEn.story.relicLines,
          });
        }
        app.syncFactsFromWorld();
        if (deadEn.isBoss || deadEn === app.boss) {
          if (app.bossRematch && app.bossRematch.active) {
            app.finishBossRematch?.({ won: true });
          } else if (deadEn.archetype === 'chiwei') {
            app.onChiweiDefeated({ spared: false, bossRig: deadEn });
          } else if (deadEn.archetype === 'shen') {
            app.onShenDefeated({ spared: false, bossRig: deadEn });
          } else if (deadEn.archetype === 'yantuo') {
            app.onYantuoDefeated({ spared: false, bossRig: deadEn });
        } else if (deadEn && deadEn.archetype === 'liuqinglan') {
          app.onLiuqinglanDefeated({ spared: false, bossRig: deadEn });
        } else if (deadEn && deadEn.archetype === 'chile_windlord') {
          app.onChileWindlordDefeated({ spared: false, bossRig: deadEn });
        } else if (deadEn && deadEn.archetype === 'thunder_lord') {
          app.onThunderLordDefeated({ spared: false, bossRig: deadEn });
          } else if (deadEn.archetype === 'xiewujiu') {
            app.onXiewujiuDefeated();
          } else {
            app.onBossDefeated({ spared: false });
          }
        } else {
          if (deadEn.isFlameMinion) {
            spawnEmberSparks(deadEn.x, deadEn.y - 36, 12, { speedScale: 0.95, upwardBias: 74, hot: true });
            const ytRef = (app.enemies || []).find((e) => e && e.archetype === 'yantuo' && e.animState !== 'dead');
            if (ytRef && Math.hypot(ytRef.x - deadEn.x, ytRef.y - deadEn.y) <= 300) {
              ytRef.posture = Math.min(ytRef.maxPosture, (ytRef.posture || 0) + 18);
            }
          }
          // 同阵营同伴目睹倒下产生惊呼（暗杀/处决大幅收束惊动半径且尊重残墙/墨烟遮挡，让潜行清场真实有效！）
          const fallenName = (deadEn.story && deadEn.story.shortName) || deadEn.name || '弟兄';
          const isQuietKill = ev.type === 'execution_hit' && Boolean(app.hero.combat && app.hero.combat.activeMove && app.hero.combat.activeMove.isStealthKill);
          const witnessRange = isQuietKill ? 230 : 440;
          for (const other of app.enemies) {
            if (other === deadEn || other.animState === 'dead' || other.isBoss) continue;
            const wd = Math.hypot(other.x - deadEn.x, other.y - deadEn.y);
            if (wd < witnessRange && other.alertState !== 'combat') {
              if (isQuietKill && wd > 130 && app.continent && typeof app.continent.checkLineOfSight === 'function') {
                const wLos = app.continent.checkLineOfSight(other.x, other.y, other.terrainZ || 0, deadEn.x, deadEn.y, deadEn.terrainZ || 0, { targetCrouching: true });
                if (wLos.blocked) continue;
              }
              const cry = `${fallenName}？！……有人闯阵，快戒备！`;
              triggerEnemySuspicion(other, deadEn.x, { onEffect: null, sourceY: deadEn.y, customLine: cry });
              other.suspicion = isQuietKill ? 0.48 : 0.74;
            }
          }
        }
      }
    } else if (ev.type === 'hurt') {
      app.audio.play('hero_hurt');
      fx.hurtVignette = Math.max(fx.hurtVignette, 0.72);
      spawnCutFlash(ev.x, ev.y, -app.hero.faceSign, { heavy: false, color: '#d93829' });
      spawnInkFlicks(ev.x, ev.y, -app.hero.faceSign, 18, INK.CINNABAR, 1.12, 68);
    }
  }

  function applyHazardHit(enemy, cfg) {
    applyEnvHazardToEnemy(enemy, {
      ...cfg,
      mercyEligible: Boolean(enemy === app.boss && enemy.archetype === 'general' && app.worldFacts.hasTruthLead()),
      onEffect: handleEffect,
    });
  }

  app.fx = fx;
  app.showAreaTitle = showAreaTitle;
  app.spawnClash = spawnClash;
  app.spawnCrack = spawnCrack;
  app.spawnPlume = spawnPlume;
  app.spawnCutFlash = spawnCutFlash;
  app.spawnShockwave = spawnShockwave;
  app.spawnHealWisps = spawnHealWisps;
  app.spawnInkFlicks = spawnInkFlicks;
  app.spawnEmberSparks = spawnEmberSparks;
  app.spawnSlamDebris = spawnSlamDebris;
  app.audioPanAt = audioPanAt;
  app.kickCamera = kickCamera;
  app.handleEffect = handleEffect;
  app.applyHazardHit = applyHazardHit;
}
