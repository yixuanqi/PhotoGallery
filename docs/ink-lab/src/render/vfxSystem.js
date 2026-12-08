// 水墨战斗特效、震屏慢放与事件分发子系统（从 main.js 拆分）
import { INK } from './brushEngine.js';
import { clamp, lerp } from '../core/math.js';
import { CLIFF_H } from '../terrain/continentSpec.js';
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
    titleMain: '',
    titleSub: '',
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

  function showAreaTitle(main, sub = '', dur = 2.6) {
    fx.titleMain = main;
    fx.titleSub = sub;
    fx.titleTimer = dur;
  }

  function vfxLiftAt(x, y) {
    if (app.worldState.activeCave || !app.continent || !Number.isFinite(x) || !Number.isFinite(y)) return 0;
    const fp = buildFactsProxy(app.worldFacts);
    const z = app.continent.heightCache.sampleWalkableZ(x, y, fp);
    return Math.max(0, z) * CLIFF_H;
  }

  function spawnClash(x, y, { duration = 0.28, perfect = false } = {}) {
    const sy = y - vfxLiftAt(x, y);
    fx.clashes.push({ x, y: sy, elapsed: 0, duration, perfect });
  }

  function spawnCrack(x, y, { faceSign = 1, angle = null, scale = 1.0, life = 2.8 } = {}) {
    const sy = y - vfxLiftAt(x, y);
    fx.cracks.push({ x, y: sy, faceSign, angle, scale, life, maxLife: life });
    if (fx.cracks.length > 8) fx.cracks.shift();
  }

  function spawnPlume(x, y, { faceSign = 1, angle = null, heavy = false, duration = 0.44 } = {}) {
    const sy = y - vfxLiftAt(x, y);
    fx.plumes.push({ x, y: sy, faceSign, angle, heavy, elapsed: 0, duration });
  }

  function spawnCutFlash(x, y, faceSign, { heavy = false, execution = false, color = INK.CINNABAR, angle = null } = {}) {
    const sy = y - vfxLiftAt(x, y);
    const baseAng = angle != null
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
    const sy = y - vfxLiftAt(x, y);
    fx.shockwaves.push({ x, y: sy, maxR, color, inkColor, heavy, squashY, elapsed: 0, duration });
    if (fx.shockwaves.length > 12) fx.shockwaves.shift();
  }

  function spawnHealWisps(x, y, count = 12) {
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
  }

  function spawnInkFlicks(x, y, faceSign, count, accentColor = INK.CINNABAR, speedScale = 1.0, upwardBias = 70, angle = null) {
    const sy = y - vfxLiftAt(x, y);
    const baseAng = typeof angle === 'number'
      ? angle
      : (faceSign === 1 ? -0.35 : Math.PI + 0.35);
    for (let i = 0; i < count; i++) {
      const ang = baseAng + (Math.random() - 0.5) * 2.05;
      const spd = (150 + Math.random() * 340) * speedScale;
      const maxL = 0.24 + Math.random() * 0.26;
      fx.inkFlicks.push({
        x, y: sy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - upwardBias,
        len: 8 + Math.random() * 14,
        thick: 1.5 + Math.random() * 2.4,
        color: i % 3 === 0 ? accentColor : INK.CHAR,
        life: maxL, maxLife: maxL,
      });
    }
    if (fx.inkFlicks.length > 120) fx.inkFlicks.splice(0, fx.inkFlicks.length - 120);
  }

  function spawnSlamDebris(x, y, faceSign, heavy, angle = null) {
    const sy = y - vfxLiftAt(x, y);
    const f = faceSign || 1;
    const ang = typeof angle === 'number' ? angle : (f === 1 ? 0 : Math.PI);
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
  }

  function audioPanAt(wx) {
    if (!Number.isFinite(wx)) return 0;
    return clamp((wx - app.camX) / Math.max(320, app.viewW * 0.55), -0.65, 0.65);
  }

  function kickCamera(angle, power = 9) {
    const a = typeof angle === 'number' ? angle : (app.hero ? app.hero.facing : 0);
    fx.camKickX = clamp(fx.camKickX + Math.cos(a) * power, -22, 22);
    fx.camKickY = clamp(fx.camKickY + Math.sin(a) * power * 0.75, -18, 18);
  }

  function handleEffect(ev) {
    fx.hitstop = Math.max(fx.hitstop, Math.min(0.15, (ev.hitstop || 0) * 0.72));
    fx.shake = Math.max(fx.shake, ev.shake || 0);
    fx.shakeDir = ev.faceSign || 1;
    fx.camZoomPulse = Math.max(fx.camZoomPulse, ev.zoom || 0);

    if (ev.type === 'crouch_toggle') {
      app.audio.play('reed_rustle', { pan: audioPanAt(ev.x) });
    } else if (ev.type === 'dash') {
      app.audio.play(ev.silent ? 'reed_rustle' : 'dash', { pan: audioPanAt(ev.x) });
    } else if (ev.type === 'footstep') {
      let surf = 'sand';
      if (ev.inWater) surf = 'water';
      else if (ev.onIce || ev.y < -740) surf = 'ice';
      else if (
        app.worldState.activeCave
        || app.worldState.currentRegion === '0,2' || app.worldState.currentRegion === '1,2'
        || app.worldState.currentRegion === '3,0' || app.worldState.currentRegion === '4,0'
        || (app.stage.act1Terrain && app.stage.act1Terrain.isInsideAct1BakedBounds(ev.x, ev.y)
          && ['courtyard', 'arena', 'plateau'].includes(app.stage.act1Terrain.getSurfaceAt(ev.x, ev.y)))
      ) {
        surf = 'stone';
      }
      app.audio.play('footstep', { surface: surf, run: Boolean(ev.run), pan: audioPanAt(ev.x) });
    } else if (ev.type === 'slash_light' || ev.type === 'enemy_whoosh_light') {
      app.audio.play('slash_light');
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
      app.audio.play('slash_heavy');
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
      app.audio.play('jump_takeoff');
      fx.dustPuffs.push({
        x: ev.x, y: ev.y - vfxLiftAt(ev.x, ev.y) - 2, vx: 0, vy: -18,
        r: 11, grow: 38, dark: false, life: 0.30, maxLife: 0.30,
      });
    } else if (ev.type === 'jump_land') {
      app.audio.play('jump_land');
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
      if (ev.bridged) {
        app.showSaveToast('古木轰然架崖 · 独木桥已通！', 2.6);
      }
    } else if (ev.type === 'reed_cut') {
      app.audio.play('reed_cut');
      if (app.heroBuild && Math.random() < 0.22) app.heroBuild.addMaterial('reed_herb', 1);
    } else if (ev.type === 'frost_imbue') {
      app.audio.play('ice_freeze');
      if (app.heroBuild) app.heroBuild.addMaterial('frost_grass', 1);
      fx.flashPulse = Math.max(fx.flashPulse, 0.22);
      spawnShockwave(ev.x, ev.y, { maxR: 98, color: '#b8f2ff', heavy: true, duration: 0.32 });
      spawnInkFlicks(ev.x, ev.y, app.hero ? app.hero.faceSign : 1, 16, '#c8f4ff', 1.10, 58);
      app.showSaveToast('寒髓凝锋 · 24秒内挥刀激发霜风凝冰！（获霜髓晶×1）', 2.6);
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
        if (app.worldFacts.has('read_cave_frost_healing') && awBoss) {
          app.startInkCutscene({
            x: awBoss.x, y: awBoss.y - 26, zoomBoost: 0.14, duration: 1.9,
            title: '断 碑 剑 师 · 沈 孤 鸿', sub: '霜崖百日 · 故人试锋',
            factKey: 'cinematic_frost_reunion',
          });
        } else {
          showAreaTitle('断 碑 剑 师 · 沈 孤 鸿', '霜崖问风', 2.8);
        }
      } else if (ev.archetype === 'yantuo') {
        showAreaTitle('镇 关 铁 壁 · 严 拓', '焦土重甲', 2.8);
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
        showAreaTitle('断 剑 白 雪', '玄墨领域 · 寒锋贯崖', 2.8);
        fx.inkDomain.active = true;
        fx.inkDomain.expanding = true;
        fx.inkDomain.dissolving = false;
        fx.inkDomain.progress = 0;
        fx.inkDomain.bossId = 'boss_shen';
        fx.inkDomain.label = '断剑白雪';
        fx.inkDomain.originX = ev.x;
        fx.inkDomain.originY = ev.y + 42;
        if (app.continent && typeof app.continent.warmUpDomainStyleAround === 'function') {
          const bZ = (ev.boss && ev.boss.terrainZ) || 2.5;
          app.continent.warmUpDomainStyleAround(ev.x, ev.y + 108 - bZ * CLIFF_H, 2);
        }
      } else if (ev.archetype === 'yantuo') {
        showAreaTitle('弃 盾 焚 营', '焦土狂锋', 2.4);
      } else if (ev.archetype === 'xiewujiu') {
        showAreaTitle('玄 墨 惊 锋', '同门绝学', 2.6);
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
        title: '玄 墨 垂 天', sub: '血月领域 · 终局决死',
        factKey: 'cinematic_xiewujiu_p3',
      });
      if (!playedP3) showAreaTitle('玄 墨 垂 天', '血月领域', 2.8);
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
      app.audio.play(ev.heavy ? 'slash_heavy' : 'slash_light');
      spawnSwordWave(app.stage, ev);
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
      app.audio.play('dash');
      spawnShockwave(ev.x, ev.y, { maxR: 72, color: '#8a9aa6', inkColor: INK.CHAR, duration: 0.32 });
    } else if (ev.type === 'chiwei_revealed') {
      app.audio.play('parry_perfect');
      spawnShockwave(ev.x, ev.y, { maxR: 88, color: '#ffe696', heavy: true, duration: 0.30 });
    } else if (ev.type === 'water_ripple') {
      spawnWaterRipple(app.stage, ev.x, ev.y, { subtle: Boolean(ev.subtle), maxR: 38 });
    } else if (ev.type === 'ledge_drop') {
      app.audio.play('pebble_land');
      spawnSlamDebris(ev.x, ev.y, 1, false);
    } else if (ev.type === 'chasm_ledge_hint') {
      if (ev.locked) {
        app.showSaveToast(`深渊过宽 · 需先启机关架设${ev.bridgeLabel || '通路'}`, 2.4);
      } else {
        app.showSaveToast('前有断崖 · 可按 Space 轻功掠跃，或劈倒崖畔古树搭桥', 2.6);
      }
    } else if (ev.type === 'chasm_fall') {
      app.audio.play('hero_hurt');
      fx.hurtVignette = Math.max(fx.hurtVignette, 0.58);
      fx.shake = Math.max(fx.shake, 11);
      spawnShockwave(ev.x, ev.y, { maxR: 86, color: '#9ab0be', inkColor: INK.CHAR, squashY: 0.42, duration: 0.36 });
      app.showSaveToast('踏空坠崖 · 需按 Space 轻功掠跃飞越深渊', 2.4);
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
      app.showSaveToast('坠崖绝杀！', 2.0);
    } else if (ev.type === 'war_drum_pulse') {
      app.audio.play('ground_slam', { pan: audioPanAt(ev.x) });
      fx.shake = Math.max(fx.shake, 5.5);
      spawnShockwave(ev.x, ev.y, { maxR: 220, color: '#e45832', inkColor: INK.CHAR, squashY: 0.46, duration: 0.52 });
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
      app.showSaveToast(shocked > 0 ? '战鼓既裂！敌阵士气大乱，全员震慑破势' : '战鼓已毁，敌营再无擂鼓助威', 3.0);
    } else if (ev.type === 'barricade_break') {
      app.audio.play('pillar_collapse');
      fx.shake = Math.max(fx.shake, 10);
      spawnShockwave(ev.x, ev.y, { maxR: 82, color: '#d8b47c', duration: 0.30 });
    } else if (ev.type === 'cracked_rock_clang') {
      app.audio.play('guard_block', { material: 'stone' });
      spawnClash(ev.x, ev.y, { duration: 0.20, perfect: false });
      app.showSaveToast('岩壁坚硬 · 需蓄力崩山或居合斩破', 2.0);
    } else if (ev.type === 'enemy_deflect_counter') {
      app.audio.play('parry_perfect');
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
        let snuffed = 0;
        for (const pr of app.stage.props) {
          if (pr.type === 'canal_brazier' && pr.lit && Math.hypot(pr.x - ev.x, pr.y - ev.y) < 520 && snuffed < 2) {
            pr.lit = false;
            snuffed += 1;
            spawnShockwave(pr.x, pr.y - 24, { maxR: 74, color: '#8a9aa6', inkColor: INK.CHAR, duration: 0.34 });
          }
        }
        if (ev.enemy) {
          ev.enemy.inShadowStealth = true;
          ev.enemy.shadowTimer = 2.0;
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
        // 严拓二阶段震爆点燃南北双道火油沟！
        for (const tr of app.stage.oilTrenches || []) {
          if (!tr.ignited && Math.hypot((tr.x1 + tr.x2) * 0.5 - ev.x, (tr.y1 + tr.y2) * 0.5 - ev.y) < 520) {
            igniteFireAt(app.stage, (tr.x1 + tr.x2) * 0.5, (tr.y1 + tr.y2) * 0.5, 86, app.enemies, { onEffect: handleEffect, onHazardHit: applyHazardHit });
          }
        }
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
    } else if (ev.type === 'spawn_hazard_strike') {
      spawnHazardStrike(app.stage, ev);
    } else if (ev.type === 'hazard_strike_detonate') {
      app.audio.play(ev.style === 'ember' ? 'fire_ignite' : 'ground_slam');
      fx.shake = Math.max(fx.shake, 11);
      const waveColor = ev.style === 'frost_sword' ? '#c8ecff' : ev.style === 'ember' ? '#ff8e36' : INK.CINNABAR;
      spawnShockwave(ev.x, ev.y, { maxR: ev.radius * 1.15, color: waveColor, heavy: true, squashY: 0.52, duration: 0.34 });
      spawnCrack(ev.x, ev.y, { faceSign: 1, angle: ev.angle || 0, scale: 0.85, life: 2.2 });
      if (ev.style === 'ember') {
        igniteFireAt(app.stage, ev.x, ev.y, ev.radius * 0.9, app.enemies, { onEffect: handleEffect, onHazardHit: applyHazardHit });
      }
      // 真实 2D 命中裁决（支持轻功无敌帧见影躲避！）
      if (app.hero.hp > 0 && Math.hypot(app.hero.x - ev.x, (app.hero.y - ev.y) * 1.25) <= ev.radius) {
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
      app.audio.play('unblockable_warn');
    } else if (ev.type === 'enemy_guard') {
      app.audio.play('guard_block', { material: ev.material || 'garrison', pan: audioPanAt(ev.x) });
      spawnClash(ev.x, ev.y, { duration: 0.24, perfect: false });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign, 6, '#dce8f2', 0.8, 30, ev.angle);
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
      app.audio.play('bow_draw', { pan: audioPanAt(ev.x) });
    } else if (ev.type === 'arrow_fire') {
      app.audio.play('bow_release', { pan: audioPanAt(ev.x) });
      spawnEnemyArrow(app.stage, {
        owner: ev.enemy,
        x: ev.x, y: ev.y,
        targetX: ev.targetX, targetY: ev.targetY,
        speed: ev.speed, dmg: ev.dmg, postureDmg: ev.postureDmg, fiery: ev.fiery,
      });
      spawnInkFlicks(ev.x, ev.y, ev.enemy ? ev.enemy.faceSign : -1, 5, ev.fiery ? '#ff8e36' : INK.PAPER_BRIGHT, 0.72, 18);
    } else if (ev.type === 'arrow_hit_stone') {
      app.audio.play('arrow_hit_stone', { pan: audioPanAt(ev.x) });
      spawnClash(ev.x, ev.y, { duration: 0.18, perfect: false });
    } else if (ev.type === 'pebble_throw') {
      app.audio.play('pebble_throw', { pan: audioPanAt(ev.x) });
    } else if (ev.type === 'pebble_land') {
      app.audio.play('pebble_land', { pan: audioPanAt(ev.x) });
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
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        fx.dustPuffs.push({
          x: ev.x + Math.cos(a) * 32,
          y: ev.y + Math.sin(a) * 16,
          r: 36 + Math.random() * 24,
          life: 0.72,
          maxLife: 0.72,
          dark: true,
        });
      }
    } else if (ev.type === 'stealth_hit') {
      app.audio.play('stealth_strike', { pan: audioPanAt(ev.x) });
      fx.inkContrastFlash = 0.84;
      fx.impactFrame = 0.056;
      spawnClash(ev.x, ev.y, { duration: 0.42, perfect: true });
      spawnCutFlash(ev.x, ev.y, ev.faceSign, { heavy: true, execution: true, color: '#d82820' });
      spawnShockwave(ev.x, ev.y, { maxR: 132, color: '#ff4838', inkColor: INK.CHAR, heavy: true, duration: 0.40 });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign, 30, INK.CINNABAR, 1.48, 92);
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
      if (Math.abs(app.hero.x - ev.x) < 420) app.audio.play('sharpen_tick');
    } else if (ev.type === 'enemy_suspicious') {
      app.audio.play('alert_huh');
    } else if (ev.type === 'enemy_alert') {
      app.audio.play('unblockable_warn');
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
        if (yBoss.archetype === 'chiwei') app.onChiweiDefeated({ spared: true });
        else if (yBoss.archetype === 'shen') app.onShenDefeated({ spared: true });
        else if (yBoss.archetype === 'yantuo') app.onYantuoDefeated({ spared: true });
      }
    } else if (ev.type === 'stealth_hit') {
      app.audio.play('execution', { pan: audioPanAt(ev.x) });
      fx.hitstop = Math.max(fx.hitstop, 0.12);
      fx.shake = Math.max(fx.shake, 14);
      fx.inkContrastFlash = 0.72;
      spawnCutFlash(ev.x, ev.y, ev.faceSign, { heavy: true, execution: true, color: '#d82c22' });
      spawnShockwave(ev.x, ev.y, { maxR: 126, color: '#ff5242', inkColor: INK.CHAR, heavy: true, duration: 0.38 });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign, 28, INK.CINNABAR, 1.4, 84);
      app.onAssassinationShockwave?.(ev.x, ev.y, ev.enemy);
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
          app.showSaveToast(`${deadEn.story?.shortName || deadEn.name}落下一卷密函（近前按 E 拾阅）`, 2.8);
        } else if ((deadEn.isBoss || isHubGuard) && deadEn.story && deadEn.story.relicTitle) {
          spawnStageRelic(app.stage, deadEn.x, deadEn.y, {
            id: `relic_${deadEn.regionKey || deadEn.archetype}`,
            title: deadEn.story.relicTitle,
            lines: deadEn.story.relicLines,
          });
        }
        app.syncFactsFromWorld();
        if (deadEn.isBoss || deadEn === app.boss) {
          if (deadEn.archetype === 'chiwei') {
            app.onChiweiDefeated({ spared: false });
          } else if (deadEn.archetype === 'shen') {
            app.onShenDefeated({ spared: false });
          } else if (deadEn.archetype === 'yantuo') {
            app.onYantuoDefeated({ spared: false });
          } else if (deadEn.archetype === 'xiewujiu') {
            app.onXiewujiuDefeated();
          } else {
            app.onBossDefeated({ spared: false });
          }
        } else {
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
  app.spawnSlamDebris = spawnSlamDebris;
  app.audioPanAt = audioPanAt;
  app.kickCamera = kickCamera;
  app.handleEffect = handleEffect;
  app.applyHazardHit = applyHazardHit;
}
