// 攻防命中、弹反、飞箭反弹与环境破坏综合裁决（从 main.js 拆分）
import { INK } from '../render/brushEngine.js';
import { clamp } from '../core/math.js';
import { isCombatHeightCompatible } from '../physics/elevation.js';
import {
  alertEnemyToCombat,
  applyHitToEnemy,
  applyReflectedArrowHit,
  onEnemyAttackParried,
} from '../combat/enemyRig.js';
import { startCombatAction } from '../combat/skeletonRig.js';
import {
  fellTreeProp,
  igniteFireAt,
  resolveWeaponEnvHits,
  spawnEnemyArrow,
  spawnFireBomb,
  spawnSwordWave,
} from '../world/worldStage.js';

export function installCombatResolver(app) {
  // === 攻防与环境交互综合裁决（纯视听反馈，零文字打断） ===
  function resolveAllCombat() {
    if (app.ui.duelResult === 'lose') return;

    const hMove = app.hero.combat.activeMove;
    const hProg = hMove ? app.hero.combat.elapsed / hMove.duration : 0;
    const hActive = Boolean(hMove && !hMove.isHurt && !hMove.isDrink && hProg >= hMove.activeStart && hProg <= hMove.activeEnd);

    const sameCombatPlane = (a, b) => isCombatHeightCompatible(a, b, { maxTerrainZDiff: 0.45, maxTotalPxDiff: 22 });
    const heroGuardPostureMult = () => {
      let m = 1.0;
      if (app.hero.skills && app.hero.skills.whetstone) m *= 0.80;
      if (app.hero.skills && app.hero.skills.shatterGuard) m *= 0.78;
      if (app.hero.inscriptions && app.hero.inscriptions.bastionGuard) m *= 0.55;
      return m;
    };
    const heroFacingPoint = (tx, ty, minDot = -0.35) => {
      const dx = tx - app.hero.x;
      const dy = ty - app.hero.y;
      const d = Math.hypot(dx, dy) || 1;
      return (dx / d) * Math.cos(app.hero.facing) + (dy / d) * Math.sin(app.hero.facing) >= minDot;
    };
    const applyHeroGuardBlock = (rawPostureCost, knockVx, knockVy, hitX, hitY, sparkAngle) => {
      const cost = Math.max(4, Math.round(rawPostureCost * heroGuardPostureMult()));
      app.hero.posture = Math.min(app.hero.maxPosture, app.hero.posture + cost);
      app.hero.postureRegenDelay = 2.3;
      app.hero.vx = knockVx;
      app.hero.vy = knockVy;
      app.fx.hitstop = Math.max(app.fx.hitstop, 0.045);
      app.fx.shake = Math.max(app.fx.shake, 6.5);
      app.spawnClash(hitX, hitY, { duration: 0.24, perfect: false });
      if (app.hero.posture >= app.hero.maxPosture) {
        app.hero.posture = 0;
        app.hero.combat.guardHeld = false;
        app.audio.play('hero_guard_break', { pan: app.audioPanAt(hitX) });
        app.fx.hurtVignette = Math.max(app.fx.hurtVignette, 0.65);
        app.spawnShockwave(app.hero.x, app.hero.y - 46, { maxR: 92, color: '#ff5642', heavy: true, duration: 0.32 });
        startCombatAction(app.hero, 'hurt_recoil', { onEffect: null });
      } else {
        app.audio.play('guard_block', { pan: app.audioPanAt(hitX) });
        app.spawnInkFlicks(hitX, hitY, -app.hero.faceSign, 6, '#d8e8f2', 0.75, 25, sparkAngle);
      }
    };

    if (hActive) {
      resolveWeaponEnvHits(app.stage, app.hero, hMove, app.enemies, {
        onEffect: app.handleEffect,
        onHazardHit: app.applyHazardHit,
      });
    }

    for (const en of app.enemies) {
      if (en.hiddenMigrated || en.animState === 'dead') continue;
      const eMove = en.combat.activeMove;
      const eProg = eMove ? en.combat.elapsed / eMove.duration : 0;
      const eActive = Boolean(eMove && !eMove.isHurt && !eMove.isEvade && !eMove.isTaunt && eProg >= eMove.activeStart && eProg <= eMove.activeEnd);

      if (eActive && eMove.heavy) {
        resolveWeaponEnvHits(app.stage, en, eMove, app.enemies, {
          onEffect: app.handleEffect,
          onHazardHit: app.applyHazardHit,
        });
      }

      if (!sameCombatPlane(app.hero, en)) continue;

      const dxHE = en.x - app.hero.x;
      const dyHE = Math.abs(en.y - app.hero.y);
      const midX = (app.hero.x + en.x) * 0.5;
      const midY = (app.hero.y + en.y) * 0.5 - 46;

      const hitSet = app.hero.combat.hitTargets;
      const hCanHitThis = hActive && hitSet && !hitSet.has(en);
      const eCanHitHero = eActive && !en.combat.didHitHero;

      const sepX = app.hero.x - en.x;
      const sepY = app.hero.y - en.y;
      const sepD = Math.hypot(sepX, sepY) || 1;
      const dist2D = Math.hypot(dxHE, (en.y - app.hero.y) * 1.15);

      // A. 全向 2D 双向刀锋对拼（灼金十字星闪 + 气浪环 + 清越金鸣）
      if (hCanHitThis && eCanHitHero && !eMove.unblockable && !hMove.isExecution && dist2D <= 148) {
        hitSet.add(en);
        en.combat.didHitHero = true;
        en.posture = Math.min(en.maxPosture, en.posture + 26);
        en.postureRegenDelay = 3.0;
        app.hero.combat.riposteWindow = 0.88;
        app.hero.iframes = Math.max(app.hero.iframes, 0.32);
        app.hero.vx = (sepX / sepD) * 150;
        app.hero.vy = (sepY / sepD) * 115;
        en.vx = -(sepX / sepD) * 210;
        en.vy = -(sepY / sepD) * 155;

        app.audio.play('parry_perfect', { pan: app.audioPanAt(midX) });
        app.fx.hitstop = 0.105; app.fx.shake = 14; app.fx.camZoomPulse = 0.062; app.fx.inkContrastFlash = 0.54;
        app.fx.impactFrame = 0.036;
        app.spawnClash(midX, midY, { duration: 0.38, perfect: true });
        app.spawnShockwave(midX, midY, { maxR: 108, color: '#ffe696', heavy: true, duration: 0.34 });
        app.spawnInkFlicks(midX, midY, app.hero.faceSign, 16, '#ffe696', 1.15, 50, app.hero.facing);
        if (en.posture >= en.maxPosture) onEnemyAttackParried(en, app.handleEffect);
        continue;
      }

      // B. 主角命中敌兵（3/4 俯视角 2D 朝向扇区判定：朝上/朝下/斜向挥刀均可精准斩中）
      if (hCanHitThis) {
        const reach = hMove.reach || 124;
        const fDirX = Math.cos(app.hero.facing);
        const fDirY = Math.sin(app.hero.facing);
        const relX = en.x - app.hero.x;
        const relY = (en.y - app.hero.y) * 1.12;
        const fwd = relX * fDirX + relY * fDirY;
        const side = Math.abs(-relX * fDirY + relY * fDirX);
        const inFront2D = fwd >= -30 && fwd <= reach && side <= 66;
        if (inFront2D) {
          hitSet.add(en);
          en.awake = true;
          applyHitToEnemy(en, app.hero, hMove, {
            onEffect: app.handleEffect,
            mercyEligible: (en.archetype === 'general' && app.worldFacts.hasTruthLead()) || en.archetype === 'yantuo' || en.archetype === 'chiwei' || en.archetype === 'shen',
          });
        }
      }

      // C. 敌兵命中主角（升级为真 2D 前向扇区判定：敌兵朝北/朝南/斜向挥刃均可命中，主角全向面对即可弹反格挡！）
      if (eCanHitHero && app.hero.hp > 0) {
        const reach = eMove.reach || 135;
        const eAng = typeof en.facing === 'number' ? en.facing : (en.faceSign === 1 ? 0 : Math.PI);
        const eDirX = Math.cos(eAng);
        const eDirY = Math.sin(eAng);
        const relEX = app.hero.x - en.x;
        const relEY = (app.hero.y - en.y) * 1.12;
        const eFwd = relEX * eDirX + relEY * eDirY;
        const eSide = Math.abs(-relEX * eDirY + relEY * eDirX);
        if (eFwd >= -28 && eFwd <= reach && eSide <= 64) {
          // 轻功见影闪避（时间骤缓 + 银墨波纹 + 刀锋燃金反击态）
          if (app.hero.iframes > 0) {
            if (!app.hero.evadeRewarded && app.hero.animState === 'dash') {
              app.hero.evadeRewarded = true;
              app.hero.combat.riposteWindow = 0.95;
              app.fx.shadowSlow = 0.30;
              app.fx.camZoomPulse = 0.05;
              app.audio.play('evade_shadow');
              app.spawnClash(app.hero.x, app.hero.y - 44, { duration: 0.34, perfect: true });
              app.spawnShockwave(app.hero.x, app.hero.y - 42, { maxR: 96, color: '#e6f4ff', inkColor: INK.LIGHT, duration: 0.34 });
            }
            continue;
          }

          const heroViewDot = (-sepX / sepD) * Math.cos(app.hero.facing) + (-sepY / sepD) * Math.sin(app.hero.facing);
          const heroFacingEn = heroViewDot >= -0.25;

          // 完美弹反（高对比黑白一闪 + 灼金星芒 + 双气环 + 刀刃燃金；已悟「燃锋弹反」时刀锋附燃锋金焰 4.5s！）
          if (app.hero.combat.parryWindow > 0 && !eMove.unblockable && heroFacingEn) {
            app.hero.combat.parryWindow = 0;
            app.hero.combat.riposteWindow = 0.92;
            if (app.hero.skills && app.hero.skills.parryEmber) app.hero.combat.emberTimer = 4.5;
            app.hero.iframes = Math.max(app.hero.iframes, 0.28);
            app.hero.vx = (sepX / sepD) * 105;
            app.hero.vy = (sepY / sepD) * 78;

            app.audio.play('parry_perfect', { pan: app.audioPanAt(midX) });
            app.fx.hitstop = 0.108; app.fx.shake = 14; app.fx.camZoomPulse = 0.065; app.fx.inkContrastFlash = 0.52;
            app.kickCamera(Math.atan2(sepY, sepX), 12.0);
            app.fx.impactFrame = 0.036;
            app.spawnClash(midX, midY, { duration: 0.38, perfect: true });
            app.spawnShockwave(midX, midY, { maxR: 112, color: '#ffe696', heavy: true, duration: 0.36 });
            app.spawnInkFlicks(midX, midY, app.hero.faceSign, 16, '#ffe696', 1.12, 48, app.hero.facing);
            onEnemyAttackParried(en, app.handleEffect);
            // 惊雷镡：完美弹反引落苍紫惊雷劈击敌身并短暂麻痹！
            if (app.hero.inscriptions && app.hero.inscriptions.thunderGuard && en.animState !== 'dead' && !en.yielded) {
              app.audio.play('thunder_strike', { pan: app.audioPanAt(en.x) });
              app.spawnShockwave(en.x, en.y - 46, { maxR: 96, color: '#b4d0ff', heavy: true, duration: 0.32 });
              en.stunTimer = Math.max(en.stunTimer || 0, 1.1);
              applyHitToEnemy(en, app.hero, { dmg: 22, postureDmg: 24, guardBreak: true }, {
                onEffect: app.handleEffect,
                mercyEligible: (en.archetype === 'general' && app.worldFacts.hasTruthLead()) || en.archetype === 'yantuo' || en.archetype === 'chiwei' || en.archetype === 'shen',
              });
            }
            continue;
          }

          // 普通架刀格挡（冷银短星 + 低沉铁器磕碰；寒铁磨石/震甲焚雷/玄铁重镡生效减耗）
          if (app.hero.animState === 'guard' && !eMove.unblockable && heroFacingEn) {
            en.combat.didHitHero = true;
            applyHeroGuardBlock(
              (eMove.postureDmg || 20) * 0.72,
              (sepX / sepD) * 195,
              (sepY / sepD) * 140,
              midX, midY, eAng,
            );
            continue;
          }

          // 主角受击（闷钝受创音效 + 赤墨屏缘冲击 + 斩痕喷墨 + 延迟掉血条）
          en.combat.didHitHero = true;
          const dmg = eMove.dmg || 16;
          app.hero.hp = Math.max(0, app.hero.hp - dmg);
          app.hero.hitFlash = 0.24;
          app.hero.iframes = 0.45;
          app.hero.facing = Math.atan2(-sepY, -sepX);
          app.hero.depthFacing = Math.sin(app.hero.facing);
          app.hero.faceSign = en.x >= app.hero.x ? 1 : -1;
          if (app.hero.hp <= 0) {
            app.onHeroDefeated(en.x >= app.hero.x ? -1 : 1);
          } else {
            startCombatAction(app.hero, 'hurt_recoil', { onEffect: app.handleEffect });
          }
        }
      }
    }

    // D-2. 黑火雷挥刀抽飞 / 完美弹反抽回敌阵！（核心机制反制：将敌方黑火雷直接抽向最近敌兵引爆破盾！）
    if (app.stage.bombs && app.stage.bombs.length && app.hero.hp > 0 && (hActive || app.hero.combat.parryWindow > 0)) {
      for (const bm of app.stage.bombs) {
        if (bm.batted) continue;
        if (Math.hypot(bm.x - app.hero.x, (bm.y - app.hero.y) * 1.25) > 96) continue;
        bm.batted = true;
        bm.team = 'hero';
        if (app.hero.skills && app.hero.skills.shatterGuard) {
          bm.dmgMult = 2.0;
          bm.blastRadius = 158;
        }
        bm.fuse = Math.max(bm.fuse, 0.85);
        bm.z = Math.max(bm.z, 26);
        bm.vz = 155;
        let targetEn = null;
        let bestD = 540;
        for (const en of app.enemies) {
          if (en.animState === 'dead') continue;
          const d = Math.hypot(en.x - bm.x, en.y - bm.y);
          if (d < bestD) { bestD = d; targetEn = en; }
        }
        const batSpd = 720;
        if (targetEn) {
          const dx = targetEn.x - bm.x, dy = targetEn.y - bm.y;
          const dd = Math.hypot(dx, dy) || 1;
          bm.vx = (dx / dd) * batSpd;
          bm.vy = (dy / dd) * batSpd;
        } else {
          bm.vx = Math.cos(app.hero.facing) * batSpd;
          bm.vy = Math.sin(app.hero.facing) * batSpd * 0.85;
        }
        app.audio.play('parry_perfect', { pan: app.audioPanAt(bm.x) });
        app.fx.hitstop = (app.hero.skills && app.hero.skills.shatterGuard) ? 0.088 : 0.065;
        app.fx.shake = Math.max(app.fx.shake, (app.hero.skills && app.hero.skills.shatterGuard) ? 14 : 10);
        app.spawnClash(bm.x, bm.y - bm.z, { duration: 0.32, perfect: true });
        app.spawnShockwave(bm.x, bm.y - bm.z, { maxR: (app.hero.skills && app.hero.skills.shatterGuard) ? 112 : 84, color: '#ffe696', heavy: true, duration: 0.30 });
      }
    }

    // D-1. 霜风剑气波裁决（敌方剑气可完美弹反原路折返破势 / 闪避穿过；主角剑气远程破防斩敌！）
    if (app.stage.swordWaves && app.stage.swordWaves.length) {
      for (let i = app.stage.swordWaves.length - 1; i >= 0; i--) {
        const sw = app.stage.swordWaves[i];
        if (sw.team === 'enemy' && app.hero.hp > 0) {
          if (Math.hypot(sw.x - app.hero.x, (sw.groundY - app.hero.y) * 1.15) > 54) continue;
          const facingWave = heroFacingPoint(sw.x - sw.vx * 0.2, sw.groundY - sw.vy * 0.2, -0.35);
          if (app.hero.combat.parryWindow > 0 && facingWave) {
            sw.team = 'hero';
            sw.frost = true;
            sw.vx = -sw.vx * 1.35;
            sw.vy = -sw.vy * 1.35;
            sw.angle = Math.atan2(sw.vy, sw.vx);
            sw.life = 0.95;
            sw.dmg = 34;
            sw.postureDmg = 46;
            app.hero.combat.parryWindow = 0;
            app.hero.combat.riposteWindow = 0.92;
            if (app.hero.skills && app.hero.skills.parryEmber) app.hero.combat.emberTimer = 4.5;
            app.audio.play('parry_perfect', { pan: app.audioPanAt(sw.x) });
            app.fx.hitstop = 0.085; app.fx.shake = 12;
            app.spawnClash(sw.x, sw.y, { duration: 0.36, perfect: true });
            app.spawnShockwave(sw.x, sw.y, { maxR: 98, color: '#d8f4ff', heavy: true, duration: 0.32 });
            continue;
          }
          if (app.hero.iframes > 0) {
            if (!app.hero.evadeRewarded && app.hero.animState === 'dash') {
              app.hero.evadeRewarded = true;
              app.hero.combat.riposteWindow = 0.92;
              app.fx.shadowSlow = 0.26;
              app.audio.play('evade_shadow', { pan: app.audioPanAt(app.hero.x) });
            }
            continue;
          }
          if (app.hero.animState === 'guard' && facingWave) {
            applyHeroGuardBlock(
              (sw.postureDmg || 22) * 0.68,
              Math.sign(sw.vx || 1) * 135,
              Math.sign(sw.vy || 0) * 75,
              sw.x, sw.y, sw.angle,
            );
            app.stage.swordWaves.splice(i, 1);
            continue;
          }
          app.hero.hp = Math.max(0, app.hero.hp - sw.dmg);
          app.hero.hitFlash = 0.22;
          app.hero.iframes = 0.36;
          app.stage.swordWaves.splice(i, 1);
          if (app.hero.hp <= 0) app.onHeroDefeated(sw.vx >= 0 ? 1 : -1);
          else startCombatAction(app.hero, 'hurt_recoil', { onEffect: app.handleEffect });
        } else if (sw.team === 'hero') {
          let consumed = false;
          for (const en of app.enemies) {
            if (en.animState === 'dead' || en.animState === 'mercy_kneel') continue;
            if (Math.hypot(sw.x - en.x, (sw.groundY - en.y) * 1.15) <= 58) {
              if (sw.frost && en.inWater) {
                en.frozenTimer = Math.max(en.frozenTimer || 0, 3.4);
                en.vx = 0;
                en.vy = 0;
              }
              applyHitToEnemy(en, app.hero, { dmg: sw.dmg, postureDmg: sw.postureDmg, heavy: true, guardBreak: true }, {
                onEffect: app.handleEffect,
                mercyEligible: (en.archetype === 'general' && app.worldFacts.hasTruthLead()) || en.archetype === 'yantuo' || en.archetype === 'chiwei' || en.archetype === 'shen',
              });
              consumed = true;
              break;
            }
          }
          if (consumed) app.stage.swordWaves.splice(i, 1);
        }
      }
    }

    // D0. 提灯钩客铁链抛钩裁决（可闪避/弹反破势/一刀斩断；命中则强行将主角拖向钩客光圈！）
    if (app.stage.hooks && app.hero.hp > 0) {
      for (let i = app.stage.hooks.length - 1; i >= 0; i--) {
        const hk = app.stage.hooks[i];
        if (hk.state !== 'out') continue;
        if (Math.hypot(hk.x - app.hero.x, (hk.y - (app.hero.y - 54)) * 1.15) > 42) continue;

        const facingHook = heroFacingPoint(hk.owner ? hk.owner.x : hk.startX, hk.owner ? hk.owner.y : hk.startY, -0.35);
        if (app.hero.combat.parryWindow > 0 && facingHook) {
          app.hero.combat.parryWindow = 0;
          app.hero.combat.riposteWindow = 0.92;
          if (app.hero.skills && app.hero.skills.parryEmber) app.hero.combat.emberTimer = 4.5;
          app.audio.play('parry_perfect', { pan: app.audioPanAt(hk.x) });
          app.fx.hitstop = 0.08; app.fx.shake = 11;
          app.spawnClash(hk.x, hk.y, { duration: 0.34, perfect: true });
          app.spawnShockwave(hk.x, hk.y, { maxR: 92, color: '#ffe696', heavy: true, duration: 0.30 });
          if (hk.owner && hk.owner.animState !== 'dead') {
            hk.owner.posture = Math.min(hk.owner.maxPosture, hk.owner.posture + 36);
            if (hk.owner.posture >= hk.owner.maxPosture) onEnemyAttackParried(hk.owner, app.handleEffect);
          }
          hk.state = 'retract';
          continue;
        }
        if (hActive) {
          app.audio.play('guard_block');
          app.spawnClash(hk.x, hk.y, { duration: 0.20, perfect: false });
          hk.state = 'retract';
          continue;
        }
        if (app.hero.iframes > 0) {
          if (!app.hero.evadeRewarded && app.hero.animState === 'dash') {
            app.hero.evadeRewarded = true;
            app.hero.combat.riposteWindow = 0.92;
            app.fx.shadowSlow = 0.26;
            app.audio.play('evade_shadow');
          }
          continue;
        }
        const pullDx = (hk.owner ? hk.owner.x : hk.startX) - app.hero.x;
        const pullDy = (hk.owner ? hk.owner.y : hk.startY) - app.hero.y;
        const pullD = Math.hypot(pullDx, pullDy) || 1;
        app.hero.hp = Math.max(0, app.hero.hp - 10);
        app.hero.hitFlash = 0.22;
        app.hero.iframes = 0.34;
        app.hero.vx = (pullDx / pullD) * 520;
        app.hero.vy = (pullDy / pullD) * 420;
        app.audio.play('hero_hurt');
        app.fx.hurtVignette = Math.max(app.fx.hurtVignette, 0.55);
        app.fx.shake = Math.max(app.fx.shake, 10);
        hk.state = 'retract';
        if (app.hero.hp <= 0) app.onHeroDefeated(-Math.sign(pullDx || 1));
      }
    }

    // D. 实体羽箭攻防裁决（完美弹反原路反弹破势 / 挥刀空中斩箭 / 架刀格挡 / 轻功见影穿箭！）
    for (let i = app.stage.arrows.length - 1; i >= 0; i--) {
      const ar = app.stage.arrows[i];
      if (ar.team === 'enemy' && app.hero.hp > 0) {
        const hitHero = Math.abs(ar.x - app.hero.x) <= 36
          && Math.abs(ar.groundY - app.hero.y) <= 46
          && Math.abs(ar.y - (app.hero.y - 46)) <= 58;
        if (!hitHero) continue;

        // 1) 完美弹反（L / F 瞬按：正面弧区清越金鸣 + 羽箭化熔金箭芒原路飙射反杀！）
        const facingArrow = heroFacingPoint(ar.x - ar.vx * 0.2, ar.groundY - ar.vy * 0.2, -0.35);
        if (app.hero.combat.parryWindow > 0 && facingArrow) {
          ar.team = 'hero';
          ar.reflected = true;
          ar.life = 1.65;
          ar.dmg = 50;
          ar.postureDmg = 72;
          ar.trail = [{ x: ar.x, y: ar.y }];
          const refSpd = Math.max(980, Math.hypot(ar.vx, ar.vy) * 1.48);
          if (ar.owner && ar.owner.animState !== 'dead') {
            const rx = ar.owner.x - ar.x;
            const ry = (ar.owner.y - 44) - ar.y;
            const rd = Math.hypot(rx, ry) || 1;
            ar.vx = (rx / rd) * refSpd;
            ar.vy = (ry / rd) * refSpd;
          } else {
            ar.vx = -Math.sign(ar.vx || 1) * refSpd;
            ar.vy = -ar.vy * 0.5;
          }
          app.hero.combat.parryWindow = 0;
          app.hero.combat.riposteWindow = 0.92;
          if (app.hero.skills && app.hero.skills.parryEmber) app.hero.combat.emberTimer = 4.5;
          app.hero.iframes = Math.max(app.hero.iframes, 0.24);
          app.hero.faceSign = ar.vx >= 0 ? 1 : -1;

          app.audio.play('arrow_deflect', { pan: app.audioPanAt(ar.x) });
          app.fx.hitstop = 0.088;
          app.fx.shake = 12;
          app.fx.camZoomPulse = 0.055;
          app.fx.inkContrastFlash = 0.46;
          app.fx.impactFrame = 0.030;
          app.spawnClash(ar.x, ar.y, { duration: 0.36, perfect: true });
          app.spawnShockwave(ar.x, ar.y, { maxR: 102, color: '#ffe896', heavy: true, duration: 0.32 });
          app.spawnInkFlicks(ar.x, ar.y, app.hero.faceSign, 16, '#ffe896', 1.18, 42);
          continue;
        }

        // 2) 出刀劈斩：空中一刀断箭！
        if (hActive) {
          app.audio.play('reed_cut', { pan: app.audioPanAt(ar.x) });
          app.spawnClash(ar.x, ar.y, { duration: 0.22, perfect: false });
          app.spawnInkFlicks(ar.x, ar.y, app.hero.faceSign, 8, '#f0e2c4', 0.85, 34);
          app.stage.arrows.splice(i, 1);
          continue;
        }

        // 3) 轻功见影穿箭
        if (app.hero.iframes > 0) {
          if (!app.hero.evadeRewarded && app.hero.animState === 'dash') {
            app.hero.evadeRewarded = true;
            app.hero.combat.riposteWindow = 0.95;
            app.fx.shadowSlow = 0.28;
            app.fx.camZoomPulse = 0.045;
            app.audio.play('evade_shadow', { pan: app.audioPanAt(app.hero.x) });
            app.spawnClash(app.hero.x, app.hero.y - 44, { duration: 0.32, perfect: true });
            app.spawnShockwave(app.hero.x, app.hero.y - 42, { maxR: 92, color: '#e6f4ff', inkColor: INK.LIGHT, duration: 0.32 });
          }
          continue;
        }

        // 4) 普通架刀格挡：正面稳稳磕飞羽箭（满架势会崩防！）
        if (app.hero.animState === 'guard' && facingArrow) {
          applyHeroGuardBlock(
            (ar.postureDmg || 16) * 0.68,
            Math.sign(ar.vx || 1) * 120,
            Math.sign(ar.vy || 0) * 60,
            ar.x, ar.y, Math.atan2(ar.vy, ar.vx),
          );
          app.stage.arrows.splice(i, 1);
          continue;
        }

        // 5) 主角中箭受创
        app.hero.hp = Math.max(0, app.hero.hp - (ar.dmg || 14));
        app.hero.hitFlash = 0.22;
        app.hero.iframes = 0.38;
        const arrowDir = ar.vx >= 0 ? 1 : -1;
        app.hero.faceSign = -arrowDir;
        app.stage.arrows.splice(i, 1);
        if (app.hero.hp <= 0) {
          app.onHeroDefeated(arrowDir);
        } else {
          startCombatAction(app.hero, 'hurt_recoil', { onEffect: app.handleEffect });
        }
      } else if (ar.team === 'hero') {
        // 弹反后的熔金羽箭反杀敌兵！
        for (const en of app.enemies) {
          if (en.animState === 'dead') continue;
          if (Math.abs(ar.x - en.x) <= 36 && Math.abs(ar.groundY - en.y) <= 48) {
            applyReflectedArrowHit(en, {
              dmg: ar.dmg,
              postureDmg: ar.postureDmg,
              knockX: Math.sign(ar.vx) * 240,
              fiery: ar.fiery,
              onEffect: app.handleEffect,
            });
            app.spawnCutFlash(en.x, en.y - 44, Math.sign(ar.vx), { heavy: true, color: '#ffe690' });
            app.stage.arrows.splice(i, 1);
            break;
          }
        }
      }
    }
  }

  app.resolveAllCombat = resolveAllCombat;
}
