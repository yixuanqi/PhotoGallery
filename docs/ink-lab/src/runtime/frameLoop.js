// 主渲染与实时更新循环（从 main.js 拆分）
import {
  drawClashSparksVfx,
  drawCutFlashVfx,
  drawEarthCleftCracks,
  drawImpactPlumeWave,
  drawInkDomainWaveRing,
  drawInkShockwaveRing,
  INK,
  INK_DOMAIN,
} from '../render/brushEngine.js';
import { clamp, lerp } from '../core/math.js';
import { CONTINUOUS_CLIFF_H, getActorTerrainZ, isSameTerrainLayer, syncActorHeightMirrors } from '../physics/elevation.js';
import { moveActorOnHeightfield, sampleCliffOverlookState } from '../physics/heightMovement.js';
import { findNearestRappelAction, startRappelRide, stepRappelRide } from '../physics/rappelSystem.js';
import { CLIFF_H, resolveBasinAtPoint } from '../terrain/continentSpec.js';
import { buildFactsProxy } from '../world/continentWorld.js';
import { CAMPFIRE_DEFS, lightCampfire } from '../core/saveMemory.js';
import {
  alertEnemyToCombat,
  applyHitToEnemy,
  drawEnemyGroundTelegraphs,
  drawGeneralInk,
  onEnemyAttackParried,
  setEnemyMurmur,
  triggerEnemySuspicion,
  updateGeneralRig,
} from '../combat/enemyRig.js';
import { drawSwordsmanInk, startCombatAction, updateSwordsmanRig } from '../combat/skeletonRig.js';
import {
  drawStageHazardStrikes,
  getNearestBeacon,
  getNearestBladeScar,
  getNearestCampfire,
  getNearestCanalBrazier,
  getNearestDrawbridgeLever,
  getNearestSluiceWheel,
  getNearestStorySpot,
  getNearestTravelerNpc,
  getNearestZiplineEndpoint,
  getNearestZiplinePost,
  getTerrainPhysicsAt,
  getTimePreset,
  getTriggeredRegionExit,
  igniteFireAt,
  isActorInReedCover,
  isHeroInFireHazard,
  isNearAfterlightLamp,
  isNearCampfire,
  isNearTeaShed,
  isSightBlockedByWalls,
  createHeroThrowablesState,
  HIDDEN_WEAPON_ORDER,
  HIDDEN_WEAPONS,
  isLineBlockedBySmoke,
  isPointInSmokeCloud,
  refillHeroThrowables,
  spawnStageRelic,
  throwDistractionPebble,
  throwHiddenWeapon,
  updateHiddenWeaponProjectiles,
  updateWorldStage,
  WORLD_BOUNDS,
} from '../world/worldStage.js';
import {
  collectStageDepthDrawables,
  drawCanalLightingOverlay,
  drawStageDebris,
  drawStageFootprintsDebug,
  drawStageProjectiles,
  drawTeaNpcMurmur,
  drawWorldBackdrop,
  drawWorldForeground,
  drawWorldGroundLayer,
} from '../render/stageRenderer.js';
import { BLADE_SCARS, resolveTravelerDialogue } from '../narrative/worldFacts.js';
import { DEFAULT_REGION_ID, getRegionDef, resolveRegionAtPoint } from '../world/worldRegions.js';
import { drawInkWorldMapOverlay } from '../render/worldMapOverlay.js';
import {
  clampActorToCave,
  collectSurfaceCaveDrawables,
  drawCaveBackdrop,
  drawCaveGroundAndProps,
  drawCaveLightingOverlay,
  getNearestCaveInteractable,
  getNearestSurfaceCaveEntrance,
  getSwordSoulCount,
  getTotalSwordSoulDefs,
  hitCaveBreakables,
  isActorInCaveCoverShadow,
  isCaveLineOfSightBlocked,
} from '../world/worldCaves.js';
import { REST_POINTS } from '../core/worldMemory.js';

export function installFrameLoop(app) {
  // HUD 节点
  const hHpFill = document.getElementById('hero-hp-fill');
  const hHpLag = document.getElementById('hero-hp-lag');
  const hPosFill = document.getElementById('hero-pos-fill');
  const hStamFill = document.getElementById('hero-stam-fill');
  const hGourdEl = document.getElementById('hero-gourd');
  const hThrowableEl = document.getElementById('hero-throwable');
  const hStatusPillsEl = document.getElementById('hero-status-pills');

  function ensureThrowables() {
    if (!app.hero.throwables) app.hero.throwables = createHeroThrowablesState();
    return app.hero.throwables;
  }

  function processWeaponSwitchInputs() {
    if (!app.hero) return;
    const th = ensureThrowables();
    let nextId = null;
    if (app.pendingSelectWeaponId && HIDDEN_WEAPONS[app.pendingSelectWeaponId]) {
      nextId = app.pendingSelectWeaponId;
    } else if (app.pendingCycleWeapon) {
      const idx = HIDDEN_WEAPON_ORDER.indexOf(th.activeId);
      nextId = HIDDEN_WEAPON_ORDER[(idx + 1) % HIDDEN_WEAPON_ORDER.length];
    }
    if (nextId && nextId !== th.activeId) {
      th.activeId = nextId;
      const spec = HIDDEN_WEAPONS[nextId];
      app.audio.play('relic_read');
      const cntTxt = spec.maxAmmo === Infinity ? '无限' : `${th[nextId] || 0}/${spec.maxAmmo}`;
      app.showSaveToast(`切换暗器 · ${spec.name}（${cntTxt}）`, 1.8);
    }
  }

  function tryHeroThrowHiddenWeapon() {
    if (!app.pendingThrow || app.pebbleCd > 0 || app.hero.hp <= 0 || app.hero.combat.activeMove || app.ui.duelResult === 'lose') return;
    const res = throwHiddenWeapon(app.stage, app.hero, { onEffect: app.handleEffect });
    if (res.ok) {
      app.pebbleCd = res.cd || 0.55;
    } else if (res.reason === 'empty') {
      app.pebbleCd = 0.25;
      const spec = HIDDEN_WEAPONS[res.id] || HIDDEN_WEAPONS.pebble;
      app.audio.play('guard_block');
      app.showSaveToast(`${spec.name}已用尽 · 可在营火或据点兵架补充（按 G 切飞石）`, 2.2);
    }
  }

  function handleDartHitEnemy(en, dtObj) {
    if (!en || en.animState === 'dead') return;
    const wasUnaware = en.alertState !== 'combat';
    const isHookLantern = en.archetype === 'hookman' && en.lanternIntact;
    const dmg = wasUnaware ? 14 : 10;
    const pDmg = isHookLantern ? 44 : 20;
    const activeMove = en.combat && en.combat.activeMove;
    const hasHyperArmor = Boolean(activeMove && activeMove.hyperArmor);
    if (isHookLantern) {
      en.lanternIntact = false;
      en.blindTimer = Math.max(en.blindTimer || 0, 3.8);
      en.murmur = { text: '我的灯！……看不清了！', life: 2.4, maxLife: 2.4 };
      app.handleEffect({ type: 'lantern_shatter', x: en.x + (en.faceSign || 1) * 14, y: en.y - 64, faceSign: app.hero.faceSign });
    }
    if (activeMove && !hasHyperArmor && (!en.isBoss || activeMove.fireAt || activeMove.bombAt)) {
      en.combat.activeMove = null;
      en.activeArc = null;
      en.animState = 'stalk';
      en.stunTimer = Math.max(en.stunTimer || 0, 0.72);
    }
    en.hitFlash = 0.16;
    en.hp = Math.max(0, en.hp - dmg);
    en.posture = Math.min(en.maxPosture, (en.posture || 0) + pDmg);
    en.postureRegenDelay = 3.0;
    app.handleEffect({ type: 'dart_hit', x: en.x, y: en.y - 54, faceSign: dtObj.vx >= 0 ? 1 : -1 });
    if (en.hp <= 0) {
      applyHitToEnemy(en, app.hero, { dmg: 20, postureDmg: 20, heavy: false }, {
        onEffect: app.handleEffect,
        mercyEligible: (en.archetype === 'general' && app.worldFacts.hasTruthLead()) || en.archetype === 'yantuo' || en.archetype === 'chiwei' || en.archetype === 'shen',
      });
    } else if (en.posture >= en.maxPosture) {
      en.animState = 'staggered';
      en.staggerTimer = 2.6;
      en.combat.activeMove = null;
      en.activeArc = null;
      app.handleEffect({ type: 'posture_break', x: en.x, y: en.y - 62, faceSign: app.hero.faceSign });
    } else if (wasUnaware) {
      triggerEnemySuspicion(en, app.hero.x, {
        onEffect: app.handleEffect,
        sourceY: app.hero.y,
        duration: 4.0,
        customLine: isHookLantern ? '谁暗算我的灯？！' : '暗器？！谁在暗处！',
      });
      en.suspicion = Math.max(en.suspicion || 0, 0.72);
    }
  }

  function handleSmokeBurst(sx, sy, radius, enemyList) {
    for (const en of enemyList || []) {
      if (!en || en.hiddenMigrated || en.animState === 'dead' || en.standDown) continue;
      if (Math.hypot(en.x - sx, (en.y - sy) * 1.25) <= radius + 20) {
        en.blindTimer = Math.max(en.blindTimer || 0, en.isBoss ? 1.8 : 2.8);
        en.stunTimer = Math.max(en.stunTimer || 0, en.isBoss ? 0.55 : 1.15);
        if (!en.isBoss) {
          en.combat.activeMove = null;
          en.activeArc = null;
          en.animState = 'stalk';
          if (en.alertState === 'combat') {
            en.alertState = 'suspicious';
            en.suspicion = 0.52;
            en.suspiciousTimer = 3.2;
            en.investigateX = sx;
            en.investigateY = sy;
          }
        }
        en.murmur = { text: '咳咳……好毒的黑烟！', life: 2.3, maxLife: 2.3, allowInCombat: true };
      }
    }
  }

  function shockDazeNearbyEnemies(cx, cy, excludeEnemy, enemyList) {
    const list = enemyList || (app.worldState.activeCave ? app.worldState.activeCave.enemies : app.enemies) || [];
    for (const other of list) {
      if (!other || other === excludeEnemy || other.hiddenMigrated || other.animState === 'dead' || other.isBoss || other.standDown) continue;
      if (Math.hypot(other.x - cx, (other.y - cy) * 1.25) <= 215) {
        other.stunTimer = Math.max(other.stunTimer || 0, 1.05);
        const mv = other.combat && other.combat.activeMove;
        if (mv && !mv.hyperArmor) {
          other.combat.activeMove = null;
          other.activeArc = null;
          other.animState = 'stalk';
        }
        if (!other.murmur || other.murmur.life < 0.5) {
          other.murmur = { text: '什么？！好快的刀！', life: 1.5, maxLife: 1.5, allowInCombat: true };
        }
      }
    }
  }
  app.onAssassinationShockwave = (cx, cy, excludeEnemy) => shockDazeNearbyEnemies(cx, cy, excludeEnemy);

  function handlePebbleBonkEnemy(en, pb) {
    if (!en || en.animState === 'dead' || en.alertState === 'combat') return;
    triggerEnemySuspicion(en, pb.x, {
      onEffect: app.handleEffect,
      sourceY: pb.y,
      duration: 4.5,
      customLine: '谁丢的石子？！',
    });
  }
  const zoneTagEl = document.getElementById('zone-tag');
  const bossHudEl = document.getElementById('boss-hud');
  const bossNameEl = document.getElementById('boss-name-label');
  const eHpFill = document.getElementById('enemy-hp-fill');
  const eHpLag = document.getElementById('enemy-hp-lag');
  const ePosFill = document.getElementById('enemy-pos-fill');
  const eStateTag = document.getElementById('enemy-state-tag');
  const fpsEl = document.getElementById('fps-tag');


  function frame(now) {
    const rawDt = Math.min(0.05, Math.max(0.001, (now - app.lastNow) / 1000));
    app.lastNow = now;
    app.fpsSmooth += ((1 / rawDt) - app.fpsSmooth) * 0.1;

    // 轮询标准手柄输入（菜单 / 标题封面 / 舆图 / 地面五键立回）
    const gp = app.gamepad.poll();
    if (gp.connected && (gp.navConfirm || gp.justAttackPressed || gp.justDash || gp.justInteract || gp.justPause)) {
      app.audio.unlock();
    }
    if (gp.connected) {
      if (app.cutsceneDir.active) {
        if (gp.navConfirm || gp.navCancel || gp.justPause) app.skipInkCutscene();
      } else if (app.modalState) {
        const n = app.modalState.options.length;
        const curOpt = app.modalState.options[app.modalState.selectedIdx];
        if (gp.navUp && n > 0) {
          app.modalState.selectedIdx = (app.modalState.selectedIdx - 1 + n) % n;
          app.renderMemoryModal();
        } else if (gp.navDown && n > 0) {
          app.modalState.selectedIdx = (app.modalState.selectedIdx + 1) % n;
          app.renderMemoryModal();
        } else if (gp.navLeft && curOpt && typeof curOpt.onAdjust === 'function') {
          curOpt.onAdjust(-1);
        } else if (gp.navRight && curOpt && typeof curOpt.onAdjust === 'function') {
          curOpt.onAdjust(1);
        } else if (gp.navConfirm && curOpt) {
          curOpt.action();
        } else if ((gp.navCancel || gp.justPause) && app.modalState.onCancel) {
          app.modalState.onCancel();
        }
      } else if (app.ui.onTitleScreen && app.titleState.visible) {
        const n = app.titleState.options.length;
        if (gp.navUp && n > 0) {
          app.titleState.selectedIdx = (app.titleState.selectedIdx - 1 + n) % n;
          app.renderTitleScreen();
        } else if (gp.navDown && n > 0) {
          app.titleState.selectedIdx = (app.titleState.selectedIdx + 1) % n;
          app.renderTitleScreen();
        } else if (gp.navConfirm && app.titleState.options[app.titleState.selectedIdx]) {
          app.titleState.options[app.titleState.selectedIdx].action();
        }
      } else if (app.worldState.mapOpen) {
        if (gp.justMap || gp.navCancel || gp.justPause) app.worldState.mapOpen = false;
      } else if (!app.worldState.transition) {
        if (gp.justPause) {
          if (app.activeLore) app.hideLore();
          else app.openPauseMenu();
        } else if (gp.justMap) {
          app.worldState.mapOpen = !app.worldState.mapOpen;
          if (app.worldState.mapOpen) app.clearAllHeld();
        } else {
          if (gp.justDash) app.pendingDash = true;
          if (gp.justCrouchToggle) app.gpCrouchToggled = !app.gpCrouchToggled;
          if (gp.wantRun || gp.justAttackPressed) app.gpCrouchToggled = false;
          if (gp.justAttackPressed) app.pendingAttackPressed = true;
          if (gp.justAttackReleased) app.pendingAttackReleased = true;
          if (gp.justGuardPressed) app.pendingGuardPressed = true;
          if (gp.justInteract) app.pendingInteract = true;
          if (gp.justDrink) app.pendingDrink = true;
          if (gp.justThrow) app.pendingThrow = true;
          if (gp.justCycleWeapon) app.pendingCycleWeapon = true;
        }
      }
    }

    // 标题封面动态暮沙丹霞孤台远景（实景俯瞰 32,000 × 19,000 真孤台与崖下云雾）
    if (app.ui.onTitleScreen) {
      app.stage.time = (app.stage.time || 0) + rawDt;
      if (app.continent) app.continent.updateMist(rawDt * 0.65);
      const baseZ = app.hero ? (app.hero.terrainZ || 2.0) : 2.0;
      const baseX = app.hero ? app.hero.x + 120 : 10200;
      const baseY = app.hero ? app.hero.y - baseZ * CLIFF_H + 30 : 9650 - 2.0 * CLIFF_H;
      app.camX = lerp(app.camX, baseX + Math.sin(now * 0.00034) * 84, Math.min(1, rawDt * 2.0));
      app.camY = lerp(app.camY, baseY + Math.cos(now * 0.00026) * 24, Math.min(1, rawDt * 2.0));
    }

    app.fx.shake = Math.max(0, app.fx.shake - rawDt * 48);
    const kickDecay = Math.pow(0.0005, rawDt);
    app.fx.camKickX *= kickDecay;
    app.fx.camKickY *= kickDecay;
    if (Math.abs(app.fx.camKickX) < 0.05) app.fx.camKickX = 0;
    if (Math.abs(app.fx.camKickY) < 0.05) app.fx.camKickY = 0;
    app.fx.camZoomPulse += (0 - app.fx.camZoomPulse) * Math.min(1, rawDt * 11);
    app.fx.flashPulse = Math.max(0, app.fx.flashPulse - rawDt * 2.8);
    app.fx.inkContrastFlash = Math.max(0, app.fx.inkContrastFlash - rawDt * 2.6);
    app.fx.impactFrame = Math.max(0, app.fx.impactFrame - rawDt);
    app.fx.hurtVignette = Math.max(0, app.fx.hurtVignette - rawDt * 2.2);
    app.fx.healVignette = Math.max(0, app.fx.healVignette - rawDt * 1.5);
    if (app.saveToastTimer > 0) {
      app.saveToastTimer = Math.max(0, app.saveToastTimer - rawDt);
      if (app.saveToastTimer === 0) app.saveToastEl?.classList.remove('visible');
    }
    if (app.fx.titleTimer > 0) app.fx.titleTimer = Math.max(0, app.fx.titleTimer - rawDt);
    const activeBossMusic = Boolean(
      !app.ui.onTitleScreen && !app.worldState.activeCave
      && app.boss && app.boss.awake && app.boss.animState !== 'dead' && !app.boss.yielded && !app.boss.standDown
      && app.ui.duelResult !== 'lose' && app.hero && app.hero.hp > 0,
    );
    const inAnyCombat = Boolean(!app.worldState.activeCave && app.enemies && app.enemies.some((e) => !e.hiddenMigrated && e.animState !== 'dead' && e.alertState === 'combat'));
    const exploreBiome = app.worldState.activeCave
      ? (app.worldState.activeCave.def.space || 'cave')
      : (app.stage && (app.stage.activeBiome || (app.stage.regionDef && app.stage.regionDef.terrain))) || 'post_main';
    app.audio.updateBossMusic(rawDt, {
      active: activeBossMusic,
      phase: app.boss ? (app.boss.phase3 ? 3 : app.boss.phase2 ? 2 : 1) : 1,
      paused: Boolean(app.ui.paused || app.ui.onTitleScreen || app.modalState || app.worldState.mapOpen || document.hidden),
    });
    app.audio.updateExplorationMusic(rawDt, {
      biome: exploreBiome,
      inCombat: inAnyCombat || activeBossMusic,
      paused: Boolean(app.ui.paused || app.ui.onTitleScreen || app.modalState || app.worldState.mapOpen || document.hidden),
    });
    if (app.cutsceneDir.active) {
      app.cutsceneDir.timer += rawDt;
      app.camX = lerp(app.camX, app.cutsceneDir.targetX, Math.min(1, rawDt * 4.2));
      app.camY = lerp(app.camY, app.cutsceneDir.targetY, Math.min(1, rawDt * 4.2));
      if (app.cutsceneDir.timer >= app.cutsceneDir.duration) {
        app.skipInkCutscene();
      }
    }
    if (app.ui.duelResult === 'lose' && app.worldState.deathModalTimer > 0 && !app.modalState) {
      app.worldState.deathModalTimer = Math.max(0, app.worldState.deathModalTimer - rawDt);
      if (app.worldState.deathModalTimer === 0) app.openDeathChoiceModal();
    }
    if (app.worldState.endingModalTimer > 0 && !app.modalState) {
      app.worldState.endingModalTimer = Math.max(0, app.worldState.endingModalTimer - rawDt);
      if (app.worldState.endingModalTimer === 0 && app.worldState.pendingEnding) {
        const endCfg = app.worldState.pendingEnding;
        app.worldState.pendingEnding = null;
        app.openEndingModal(endCfg);
      }
    }
    if (app.fx.shadowSlow > 0 && !app.ui.paused && !app.modalState) app.fx.shadowSlow = Math.max(0, app.fx.shadowSlow - rawDt);
    if (app.fx.hitstop > 0 && !app.ui.paused && !app.modalState) app.fx.hitstop = Math.max(0, app.fx.hitstop - rawDt);

    // 延迟掉血残影条平滑滑落（让每一次劈斩掉血都看得见重量感，完全无需飘数字）
    if (app.heroHpLag > app.hero.hp) app.heroHpLag = Math.max(app.hero.hp, app.heroHpLag - rawDt * 42);
    else app.heroHpLag = app.hero.hp;
    if (app.boss) {
      if (app.bossHpLag > app.boss.hp) app.bossHpLag = Math.max(app.boss.hp, app.bossHpLag - rawDt * 92);
      else app.bossHpLag = app.boss.hp;
    }

    if (app.worldState.exitCooldown > 0) app.worldState.exitCooldown = Math.max(0, app.worldState.exitCooldown - rawDt);
    if (app.worldState.transition) {
      const tr = app.worldState.transition;
      tr.timer += rawDt;
      if (!tr.swapped && tr.timer >= tr.duration * 0.5) {
        tr.swapped = true;
        if (tr.kind === 'enter_cave') {
          app.performEnterCave(tr.caveId, tr.portalId);
        } else if (tr.kind === 'exit_cave') {
          app.performExitCave(tr.portal);
        } else {
          app.enterRegion(tr.to, {
            arriveX: tr.arriveX,
            arriveY: tr.arriveY,
            arriveFacing: tr.arriveFacing,
          });
        }
      }
      if (tr.timer >= tr.duration) {
        app.worldState.transition = null;
      }
    }

    const slowMult = app.fx.shadowSlow > 0 ? 0.34 : 1.0;
    const dt = (app.ui.paused || app.ui.onTitleScreen || app.cutsceneDir.active || Boolean(app.modalState) || app.worldState.mapOpen || Boolean(app.worldState.transition) || app.fx.hitstop > 0)
      ? 0 : rawDt * app.ui.timeScale * slowMult;

    if (typeof document.hasFocus === 'function' && !document.hasFocus()) app.clearAllHeld();

    // 以 ~12 Hz 平滑同步地貌卷积混响与风沙/流水/篝火常驻声场（暂停、打开舆图或切后台自动静默淡出）
    app.ambienceTimer -= rawDt;
    if (app.ambienceTimer <= 0) {
      app.ambienceTimer = 0.08;
      app.syncSpatialAudio(false);
    }

    if (dt > 0) {
      for (let i = app.fx.cracks.length - 1; i >= 0; i--) { app.fx.cracks[i].life -= dt; if (app.fx.cracks[i].life <= 0) app.fx.cracks.splice(i, 1); }
      for (let i = app.fx.plumes.length - 1; i >= 0; i--) { app.fx.plumes[i].elapsed += dt; if (app.fx.plumes[i].elapsed >= app.fx.plumes[i].duration) app.fx.plumes.splice(i, 1); }
      for (let i = app.fx.clashes.length - 1; i >= 0; i--) { app.fx.clashes[i].elapsed += dt; if (app.fx.clashes[i].elapsed >= app.fx.clashes[i].duration) app.fx.clashes.splice(i, 1); }
      for (let i = app.fx.cutFlashes.length - 1; i >= 0; i--) { app.fx.cutFlashes[i].elapsed += dt; if (app.fx.cutFlashes[i].elapsed >= app.fx.cutFlashes[i].duration) app.fx.cutFlashes.splice(i, 1); }
      for (let i = app.fx.shockwaves.length - 1; i >= 0; i--) { app.fx.shockwaves[i].elapsed += dt; if (app.fx.shockwaves[i].elapsed >= app.fx.shockwaves[i].duration) app.fx.shockwaves.splice(i, 1); }
      for (let i = app.fx.healWisps.length - 1; i >= 0; i--) {
        const hw = app.fx.healWisps[i]; hw.life -= dt; hw.x += hw.vx * dt; hw.y += hw.vy * dt;
        if (hw.life <= 0) app.fx.healWisps.splice(i, 1);
      }
      for (let i = app.fx.inkFlicks.length - 1; i >= 0; i--) {
        const pt = app.fx.inkFlicks[i]; pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 580 * dt; pt.vx *= Math.pow(0.22, dt);
        if (pt.life <= 0) app.fx.inkFlicks.splice(i, 1);
      }
      for (let i = app.fx.shards.length - 1; i >= 0; i--) {
        const sh = app.fx.shards[i]; sh.life -= dt; sh.x += sh.vx * dt; sh.y += sh.vy * dt; sh.vy += 980 * dt; sh.rot += sh.vrot * dt;
        if (sh.y > sh.groundY) { sh.y = sh.groundY; sh.vy *= -0.32; sh.vx *= 0.62; sh.vrot *= 0.5; }
        if (sh.life <= 0) app.fx.shards.splice(i, 1);
      }
      for (let i = app.fx.dustPuffs.length - 1; i >= 0; i--) {
        const pf = app.fx.dustPuffs[i]; pf.life -= dt; pf.x += pf.vx * dt; pf.y += pf.vy * dt; pf.vx *= Math.pow(0.18, dt); pf.vy *= Math.pow(0.30, dt); pf.r += pf.grow * dt;
        if (pf.life <= 0) app.fx.dustPuffs.splice(i, 1);
      }

      // === 隐藏山洞 / 试炼古殿独立更新分支（支持殿内守卫实战、石柱掩体引撞与试锋碑绝学解锁！） ===
      if (app.worldState.activeCave) {
        const caveRt = app.worldState.activeCave;
        const caveEnemies = caveRt.enemies || [];
        caveRt.time += dt;
        for (const br of caveRt.breakables || []) {
          if (br.hitFlash > 0) br.hitFlash = Math.max(0, br.hitFlash - dt);
        }
        if (app.activeLore) {
          app.activeLore.timer -= dt;
          if (app.activeLore.timer <= 0 || (!app.activeLore.freeWalk && Math.hypot(app.hero.x - app.activeLore.x, app.hero.y - app.activeLore.y) > 220)) {
            app.hideLore();
          }
        }
        app.pebbleCd = Math.max(0, app.pebbleCd - dt);
        processWeaponSwitchInputs();
        tryHeroThrowHiddenWeapon();
        if (app.pendingDrink && app.hero.hp > 0 && app.hero.hp < app.hero.maxHp && (app.hero.gourds || 0) > 0 && !app.hero.combat.activeMove && app.hero.dashTimer <= 0 && !app.hero.combat.charging) {
          startCombatAction(app.hero, 'drink_gourd', { onEffect: app.handleEffect });
        }
        const caveMercyTarget = caveEnemies.find((en) => en.animState === 'mercy_kneel' && Math.hypot(en.x - app.hero.x, (en.y - app.hero.y) * 1.4) <= 185);
        const caveStaggered = !caveMercyTarget ? caveEnemies.find((en) => en.animState === 'staggered' && Math.hypot(en.x - app.hero.x, (en.y - app.hero.y) * 1.35) <= 165) : null;
        if (caveMercyTarget && app.pendingInteract && !app.hero.combat.activeMove && app.ui.duelResult !== 'lose') {
          app.pendingInteract = false;
          if (caveMercyTarget.archetype === 'chiwei') app.onChiweiDefeated({ spared: true, bossRig: caveMercyTarget });
          else if (caveMercyTarget.archetype === 'shen') app.onShenDefeated({ spared: true, bossRig: caveMercyTarget });
          else if (caveMercyTarget.archetype === 'yantuo') app.onYantuoDefeated({ spared: true, bossRig: caveMercyTarget });
          else app.onBossDefeated({ spared: true });
        } else if (caveMercyTarget && app.pendingAttackPressed && !app.hero.combat.activeMove && app.ui.duelResult !== 'lose') {
          app.pendingAttackPressed = false;
          if ((caveMercyTarget.mercyLockTimer || 0) <= 0) {
            const dirToE = caveMercyTarget.x >= app.hero.x ? 1 : -1;
            app.hero.faceSign = dirToE;
            app.hero.x = clamp(caveMercyTarget.x - dirToE * 70, caveRt.bounds.x1 + 20, caveRt.bounds.x2 - 20);
            app.hero.y = caveMercyTarget.y;
            startCombatAction(app.hero, 'execute_finisher', { onEffect: app.handleEffect });
          }
        } else if (caveStaggered && app.pendingInteract && !app.hero.combat.activeMove && app.ui.duelResult !== 'lose') {
          app.pendingInteract = false;
          const dirToE = caveStaggered.x >= app.hero.x ? 1 : -1;
          app.hero.faceSign = dirToE;
          app.hero.x = clamp(caveStaggered.x - dirToE * 70, caveRt.bounds.x1 + 20, caveRt.bounds.x2 - 20);
          app.hero.y = caveStaggered.y;
          startCombatAction(app.hero, 'execute_finisher', { onEffect: app.handleEffect });
        } else if (app.pendingInteract && app.ui.duelResult !== 'lose') {
          const nearCave = getNearestCaveInteractable(caveRt, app.hero, app.worldFacts);
          const inCaveCombat = caveEnemies.some((en) => en.animState !== 'dead' && en.alertState === 'combat');
          if (nearCave) {
            if (nearCave.kind === 'portal') {
              app.requestExitCave(nearCave.ref);
            } else if (nearCave.kind === 'trial_stele') {
              if (nearCave.ref.requiresDefeatedFact && !app.worldFacts.has(nearCave.ref.requiresDefeatedFact)) {
                app.showSaveToast(nearCave.ref.blockedToast || '先击败殿中试炼守卫！', 2.8);
              } else {
                const newly = nearCave.ref.abilityKey ? app.worldFacts.set(nearCave.ref.abilityKey, true) : false;
                if (nearCave.ref.soulFactKey) app.worldFacts.set(nearCave.ref.soulFactKey, true);
                if (newly) {
                  app.heroBuild?.addIronShards(1);
                  app.syncHeroSkillsFromFacts();
                  app.audio.play('shrine_solve');
                  app.fx.flashPulse = Math.max(app.fx.flashPulse, 0.34);
                  app.fx.healVignette = Math.max(app.fx.healVignette, 0.55);
                  app.spawnShockwave(nearCave.x, nearCave.y - 36, { maxR: 138, color: INK.GOLD, heavy: true, duration: 0.44 });
                  app.spawnHealWisps(app.hero.x, app.hero.y - 38, 22);
                  app.showAreaTitle('绝 学 初 悟 · 轻 功 见 影', '已解锁 Space 瞬移闪避 · 获玄铁碎锋 ×1', 3.4);
                }
                app.showLore({
                  kind: 'sword_soul',
                  portrait: 'hero',
                  ref: nearCave.ref,
                  x: nearCave.x,
                  y: nearCave.y,
                  title: nearCave.ref.title,
                  lines: nearCave.ref.lines,
                });
              }
            } else if (nearCave.kind === 'mural') {
              if (nearCave.ref.requiresFact && !app.worldFacts.has(nearCave.ref.requiresFact)) {
                app.showSaveToast(nearCave.ref.blockedToast || '条件尚未满足', 2.8);
              } else if (app.activeLore && app.activeLore.title === nearCave.ref.title) {
                app.hideLore();
              } else {
                const newly = nearCave.ref.factKey ? app.worldFacts.set(nearCave.ref.factKey, true) : false;
                if (Array.isArray(nearCave.ref.extraFactKeys)) {
                  for (const ek of nearCave.ref.extraFactKeys) app.worldFacts.set(ek, true);
                }
                app.syncHeroSkillsFromFacts?.();
                app.syncCitadelGarrison?.();
                app.showLore({
                  kind: 'cave_mural',
                  ref: nearCave.ref,
                  x: nearCave.x,
                  y: nearCave.y,
                  title: nearCave.ref.title,
                  lines: nearCave.ref.lines,
                });
                if (newly && nearCave.ref.toastText) app.showSaveToast(nearCave.ref.toastText, 3.2);
                if (newly && nearCave.ref.id === 'mural_dry_well_names') {
                  app.startInkCutscene({
                    x: nearCave.x, y: nearCave.y - 10, zoomBoost: 0.14, duration: 1.85,
                    title: '玄 墨 丙 七', sub: '断浪孤卒 · 沉沙旧名',
                    factKey: 'cinematic_well_true_name',
                  });
                }
              }
            } else if (nearCave.kind === 'shrine_guest') {
              if (inCaveCombat) app.showSaveToast('殿中激战未歇！', 2.0);
              else { app.hideLore(); app.openShrineGuestModal(); }
            } else if (nearCave.kind === 'campfire') {
              if (inCaveCombat) {
                app.showSaveToast('殿中激战未歇，退敌后方可歇脚锻刀', 2.2);
              } else {
                const restId = nearCave.ref.restPointId || 'campfire';
                app.hero.hp = app.hero.maxHp;
                app.hero.posture = 0;
                app.hero.stamina = app.hero.maxStamina || 100;
                const minGourds = (app.hero.skills && app.hero.skills.shatterGuard) ? 4 : 2;
                app.hero.gourds = Math.max(minGourds, app.hero.gourds || 0);
                refillHeroThrowables(app.hero, { full: true });
                app.audio.play('campfire_rest');
                app.fx.flashPulse = 0.20;
                app.fx.healVignette = 0.50;
                app.spawnHealWisps(nearCave.x, nearCave.y - 18, 18);
                app.requestSaveAtRestPoint(restId);
                if (!app.modalState) app.openCampfireModal(restId);
              }
            } else if (nearCave.kind === 'sword_soul') {
              const newly = nearCave.ref.factKey ? app.worldFacts.set(nearCave.ref.factKey, true) : false;
              if (newly) {
                app.audio.play('shrine_solve');
                app.fx.flashPulse = Math.max(app.fx.flashPulse, 0.26);
                app.fx.healVignette = Math.max(app.fx.healVignette, 0.45);
                app.spawnShockwave(nearCave.x, nearCave.y - 18, { maxR: 112, color: INK.GOLD, heavy: true, duration: 0.40 });
                app.spawnHealWisps(app.hero.x, app.hero.y - 38, 16);
                const cnt = getSwordSoulCount(app.worldFacts);
                app.showSaveToast(`已凝古剑魄（共 ${cnt}/${getTotalSwordSoulDefs()} 缕 · 营火可淬炼筋骨）`, 3.4);
              }
              app.showLore({
                kind: 'sword_soul',
                ref: nearCave.ref,
                x: nearCave.x,
                y: nearCave.y,
                title: nearCave.ref.title,
                lines: nearCave.ref.lines,
              });
            }
          }
        }
        const moveXIn = app.ui.duelResult === 'lose' ? 0 : clamp(((app.held.right ? 1 : 0) - (app.held.left ? 1 : 0)) + (gp.connected ? gp.moveX : 0), -1, 1);
        const moveYIn = app.ui.duelResult === 'lose' ? 0 : clamp(((app.held.down ? 1 : 0) - (app.held.up ? 1 : 0)) + (gp.connected ? gp.moveY : 0), -1, 1);
        const cb = caveRt.bounds;
        if (app.heroBuild) app.heroBuild.tickBuffs(dt, app.hero);
        updateSwordsmanRig(app.hero, dt, {
          moveX: moveXIn,
          moveY: moveYIn,
          wantRun: app.held.shift || (gp.connected && gp.wantRun),
          wantCrouch: app.ui.duelResult !== 'lose' && (app.held.crouch || (gp.connected && app.gpCrouchToggled)),
          wantDraw: app.ui.duelResult !== 'lose' && (app.held.draw || (gp.connected && gp.drawHeld)),
          guardPressed: app.ui.duelResult !== 'lose' && app.pendingGuardPressed,
          guardHeld: app.ui.duelResult !== 'lose' && (app.held.guard || (gp.connected && gp.guardHeld)),
          attackPressed: app.ui.duelResult !== 'lose' && app.pendingAttackPressed,
          attackHeld: app.ui.duelResult !== 'lose' && (app.held.attack || (gp.connected && gp.attackHeld)),
          attackReleased: app.ui.duelResult !== 'lose' && app.pendingAttackReleased,
          triggerDash: app.ui.duelResult !== 'lose' && app.pendingDash,
          triggerJump: false,
          windStrength: 0.18,
          bounds: cb,
          terrainPhysics: null,
          combatTargets: caveEnemies,
          onEffect: app.handleEffect,
        });
        clampActorToCave(caveRt, app.hero, app.worldFacts);
        app.hero.inStealthCover = isPointInSmokeCloud(app.stage, app.hero.x, app.hero.y);
        app.hero.inCoverShadow = isActorInCaveCoverShadow(caveRt, app.hero.x, app.hero.y, app.worldFacts);
        updateHiddenWeaponProjectiles(app.stage, caveEnemies, dt, {
          bounds: cb,
          props: caveRt.def.props || [],
          obstacleTest: (px, py) => isCaveLineOfSightBlocked(caveRt, px - 1, py - 1, px + 1, py + 1, app.worldFacts),
          onEffect: app.handleEffect,
          onNoise: (nx, ny, radius) => {
            for (const cen of caveEnemies) {
              if (!cen || cen.animState === 'dead' || cen.alertState === 'combat') continue;
              if (Math.hypot(cen.x - nx, (cen.y - ny) * 1.35) <= radius) {
                triggerEnemySuspicion(cen, nx, { onEffect: app.handleEffect, sourceY: ny, duration: 4.2, customLine: '哪来的响动？' });
              }
            }
          },
          onDartHitEnemy: handleDartHitEnemy,
          onSmokeBurst: (sx, sy, r) => handleSmokeBurst(sx, sy, r, caveEnemies),
          onPebbleBonkEnemy: handlePebbleBonkEnemy,
        });

        // 洞内试炼守卫更新 + 石柱/墨烟真实视线遮挡 + 石柱撞击眩晕 + 攻防裁决
        const heroDeadInCave = app.ui.duelResult === 'lose' || app.hero.hp <= 0 || app.hero.animState === 'dead';
        for (const en of caveEnemies) {
          const prevDead = en.animState === 'dead';
          const caveSightBlocked = isCaveLineOfSightBlocked(caveRt, en.x, en.y, app.hero.x, app.hero.y, app.worldFacts)
            || isLineBlockedBySmoke(app.stage, en.x, en.y, app.hero.x, app.hero.y);
          updateGeneralRig(en, app.hero, dt, {
            windStrength: 0.12,
            bounds: cb,
            allowAttack: !heroDeadInCave,
            sightBlocked: caveSightBlocked,
            stage: null,
            allies: caveEnemies,
            isPrimaryMelee: true,
            onEffect: heroDeadInCave ? null : app.handleEffect,
          });
          // 守卫冲锋撞上殿内立柱 -> 破势眩晕（在试炼神庙内直接教会玩家地形博弈！）
          const preX = en.x, preY = en.y;
          clampActorToCave(caveRt, en, app.worldFacts);
          if (
            en.animState === 'attack' && en.combat && en.combat.activeMove
            && Math.hypot(en.x - preX, en.y - preY) > 2.5
            && ((en.combat.activeMove.lunge || 0) >= 120 || Math.hypot(en.vx || 0, en.vy || 0) >= 160)
          ) {
            en.combat.activeMove = null;
            en.activeArc = null;
            en.posture = en.maxPosture;
            en.animState = 'staggered';
            en.staggerTimer = 2.8;
            en.murmur = { text: '呃……撞柱上了！', life: 2.2, maxLife: 2.2 };
            app.audio.play('pillar_crack');
            app.audio.play('posture_break');
            app.fx.shake = Math.max(app.fx.shake, 10);
            app.spawnShockwave(en.x, en.y - 48, { maxR: 92, color: '#ff5242', heavy: true, duration: 0.34 });
          }
          if (!prevDead && en.animState === 'dead' && en.caveGuardianFactKey) {
            app.worldFacts.set(en.caveGuardianFactKey, true);
            if (!en.isBoss) {
              app.audio.play('shrine_solve');
              const msg = caveRt.id === 'cave_burnt_granary'
                ? '私仓监库已伏诛！快步查封铁匣「东仓朱印粮账」'
                : '试锋刀客已退！快步上前参悟「踏影试锋碑」';
              app.showSaveToast(msg, 3.4);
            }
          }
        }
        // 洞内简洁近战攻防裁决
        const hMove = app.hero.combat.activeMove;
        const hProg = hMove ? app.hero.combat.elapsed / hMove.duration : 0;
        const hActive = Boolean(hMove && !hMove.isHurt && !hMove.isDrink && hProg >= hMove.activeStart && hProg <= hMove.activeEnd);
        for (const en of caveEnemies) {
          if (en.animState === 'dead') continue;
          const eMove = en.combat.activeMove;
          const eProg = eMove ? en.combat.elapsed / eMove.duration : 0;
          const eActive = Boolean(eMove && !eMove.isHurt && !eMove.isEvade && !eMove.isTaunt && eProg >= eMove.activeStart && eProg <= eMove.activeEnd);
          const dist2D = Math.hypot(en.x - app.hero.x, (en.y - app.hero.y) * 1.15);
          if (hActive && app.hero.combat.hitTargets && !app.hero.combat.hitTargets.has(en) && dist2D <= (hMove.reach || 124)) {
            app.hero.combat.hitTargets.add(en);
            en.awake = true;
            applyHitToEnemy(en, app.hero, hMove, {
              onEffect: app.handleEffect,
              mercyEligible: en.archetype === 'chiwei' || en.archetype === 'shen' || en.archetype === 'yantuo',
            });
            if (en.animState === 'dead' && en.caveGuardianFactKey) {
              app.worldFacts.set(en.caveGuardianFactKey, true);
              if (!en.isBoss) {
                app.audio.play('shrine_solve');
                const msg = caveRt.id === 'cave_burnt_granary'
                  ? '私仓监库已伏诛！快步查封铁匣「东仓朱印粮账」'
                  : '试锋刀客已退！快步上前参悟「踏影试锋碑」';
                app.showSaveToast(msg, 3.4);
              }
            }
          }
          if (eActive && !en.combat.didHitHero && app.hero.hp > 0 && dist2D <= (eMove.reach || 118)) {
            en.combat.didHitHero = true;
            if (app.hero.combat.parryWindow > 0) {
              app.hero.combat.parryWindow = 0;
              app.hero.combat.riposteWindow = 0.95;
              app.audio.play('parry_perfect');
              app.fx.hitstop = 0.09; app.fx.shake = 10;
              app.spawnShockwave((app.hero.x + en.x) * 0.5, app.hero.y - 62, { maxR: 96, color: '#ffe696', heavy: true, duration: 0.30 });
              onEnemyAttackParried(en, app.handleEffect);
            } else if (app.hero.iframes > 0) {
              if (!app.hero.evadeRewarded && app.hero.animState === 'dash') {
                app.hero.evadeRewarded = true;
                app.hero.combat.riposteWindow = 0.92;
                app.fx.shadowSlow = 0.28;
                app.audio.play('evade_shadow');
              }
            } else if (app.hero.animState === 'guard') {
              app.hero.posture = Math.min(app.hero.maxPosture, app.hero.posture + 18);
              app.audio.play('guard_block');
              app.fx.shake = 6;
            } else {
              app.hero.hp = Math.max(0, app.hero.hp - (eMove.dmg || 14));
              app.hero.hitFlash = 0.22;
              app.hero.iframes = 0.38;
              if (app.hero.hp <= 0) app.onHeroDefeated(en.faceSign || 1);
              else startCombatAction(app.hero, 'hurt_recoil', { onEffect: app.handleEffect });
            }
          }
        }
        if (hActive && app.hero.combat.hitTargets && !app.hero.combat.hitTargets.has('cave_rock_swing')) {
          const hitX = app.hero.x + Math.cos(app.hero.facing) * 68;
          const hitY = app.hero.y + Math.sin(app.hero.facing) * 56;
          const rockHits = hitCaveBreakables(caveRt, hitX, hitY, 64, hMove.heavy ? 24 : 14, app.worldFacts);
          if (rockHits.length) {
            app.hero.combat.hitTargets.add('cave_rock_swing');
            for (const rh of rockHits) {
              if (rh.kind === 'broken') {
                app.audio.play('pillar_collapse');
                app.fx.shake = Math.max(app.fx.shake, 13);
                app.fx.flashPulse = Math.max(app.fx.flashPulse, 0.24);
                app.spawnSlamDebris(rh.x, rh.y, app.hero.faceSign, true, app.hero.facing);
                app.spawnShockwave(rh.x, rh.y, { maxR: 120, color: '#f2cc7c', heavy: true, duration: 0.38 });
                if (rh.breakable.toastText) app.showSaveToast(rh.breakable.toastText, 3.8);
              } else {
                app.audio.play('pillar_crack');
                app.fx.shake = Math.max(app.fx.shake, 6);
                app.spawnSlamDebris(rh.x, rh.y, app.hero.faceSign, false, app.hero.facing);
              }
            }
          }
        }
        app.pendingDash = false;
        app.pendingJump = false;
        app.pendingAttackPressed = false;
        app.pendingAttackReleased = false;
        app.pendingGuardPressed = false;
        app.pendingInteract = false;
        app.pendingDrink = false;
        app.pendingThrow = false;
        app.pendingCycleWeapon = false;
        app.pendingSelectWeaponId = null;

        const targetCaveX = lerp((cb.x1 + cb.x2) * 0.5, app.hero.x, 0.65);
        const targetCaveY = lerp((cb.y1 + cb.y2) * 0.5, app.hero.y - 16, 0.65);
        app.camX = lerp(app.camX, targetCaveX, Math.min(1, dt * 6.5));
        app.camY = lerp(app.camY, targetCaveY, Math.min(1, dt * 6.5));
      } else {
      app.pebbleCd = Math.max(0, app.pebbleCd - dt);
      if (app.hero._frostWaveCd > 0) app.hero._frostWaveCd = Math.max(0, app.hero._frostWaveCd - dt);
      const factsProxy = buildFactsProxy(app.worldFacts);
      const continent = app.continent;
      const heightCache = continent ? continent.heightCache : null;
      const inSmokeNow = isPointInSmokeCloud(app.stage, app.hero.x, app.hero.y);
      app.hero.inStealthCover = inSmokeNow || (continent
        ? continent.isActorInReedCover(app.hero.x, app.hero.y)
        : isActorInReedCover(app.stage, app.hero.x, app.hero.y));
      app.hero.inCoverShadow = continent
        ? continent.isActorInCoverShadow(app.hero.x, app.hero.y)
        : false;
      if (app.hero.inStealthCover && !app.prevInCover && app.hero.hp > 0) {
        app.audio.play('reed_rustle');
      }
      app.prevInCover = app.hero.inStealthCover;

      // G / 1-3 切换暗器；C 键投掷飞石 / 玄铁飞镖 / 墨烟丸
      processWeaponSwitchInputs();
      tryHeroThrowHiddenWeapon();

      // Q 键饮烈酒葫芦回血（进入 0.58s 启塞畅饮动作：可缓步走位，中段回血，遇险可闪避/架刀打断！）
      if (app.pendingDrink && app.hero.hp > 0 && app.hero.hp < app.hero.maxHp && (app.hero.gourds || 0) > 0 && !app.hero.combat.activeMove && app.hero.dashTimer <= 0 && !app.hero.combat.charging && app.ui.duelResult !== 'lose') {
        startCombatAction(app.hero, 'drink_gourd', { onEffect: app.handleEffect });
      }

      // E / J 情境交互：0) 区域首领单膝待决；1) E 破势处决；2) E 高台天降暗杀；3) E 拐角/烟雾/背刺伏杀；4) 世界物件交互
      for (let i = 0; i < app.enemies.length; i++) {
        app.enemies[i].plungeVulnerable = false;
      }
      const canPromptFinisher = !app.hero.rappelRide && !app.hero.plungeLeap && !app.hero.combat.activeMove && app.hero.hp > 0 && app.ui.duelResult !== 'lose';
      const mercyTarget = app.enemies.find((en) =>
        !en.hiddenMigrated
        && en.animState === 'mercy_kneel'
        && isSameTerrainLayer(en, app.hero)
        && Math.hypot(en.x - app.hero.x, (en.y - app.hero.y) * 1.4) <= 190,
      ) || null;
      const staggeredTarget = !mercyTarget ? app.enemies.find((en) =>
        !en.hiddenMigrated
        && en.animState === 'staggered'
        && isSameTerrainLayer(en, app.hero)
        && Math.hypot(en.x - app.hero.x, (en.y - app.hero.y) * 1.4) <= 178,
      ) : null;

      // 高台天降暗杀锁定：主角高于目标 >= 0.38 层、水平距 <= 235 px 且无全高障碍/山脊遮挡！
      let plungeTarget = null;
      if (canPromptFinisher && !mercyTarget && !staggeredTarget) {
        const hz = app.hero.terrainZ || 0;
        let bestD = 235;
        for (let i = 0; i < app.enemies.length; i++) {
          const en = app.enemies[i];
          if (en.hiddenMigrated || en.animState === 'dead' || en.animState === 'mercy_kneel' || en.standDown || en.yielded) continue;
          const dz = hz - (en.terrainZ || 0);
          if (dz < 0.38) continue;
          const d = Math.hypot(en.x - app.hero.x, (en.y - app.hero.y) * 1.25);
          if (d > 235) continue;
          if (continent && typeof continent.checkLineOfSight === 'function') {
            const pLos = continent.checkLineOfSight(app.hero.x, app.hero.y, hz, en.x, en.y, en.terrainZ || 0, { targetCrouching: false });
            if (pLos.blocked) continue;
          }
          en.plungeVulnerable = true;
          if (d < bestD) { bestD = d; plungeTarget = en; }
        }
      }

      const stealthTarget = (!mercyTarget && !staggeredTarget && !plungeTarget) ? app.enemies.find((en) =>
        !en.hiddenMigrated
        && en.stealthVulnerable && en.alertState !== 'combat' && en.animState !== 'dead'
        && isSameTerrainLayer(en, app.hero),
      ) : null;

      if (mercyTarget && !app.hero.combat.activeMove && app.pendingInteract && app.ui.duelResult !== 'lose') {
        app.pendingInteract = false;
        if (mercyTarget.archetype === 'yantuo') app.onYantuoDefeated({ spared: true, bossRig: mercyTarget });
        else if (mercyTarget.archetype === 'shen') app.onShenDefeated({ spared: true, bossRig: mercyTarget });
        else if (mercyTarget.archetype === 'chiwei') app.onChiweiDefeated({ spared: true, bossRig: mercyTarget });
        else app.onBossDefeated({ spared: true });
      } else if (mercyTarget && !app.hero.combat.activeMove && app.pendingAttackPressed && app.ui.duelResult !== 'lose') {
        app.pendingAttackPressed = false;
        if ((mercyTarget.mercyLockTimer || 0) <= 0) {
          const cb0 = app.curBounds();
          const dirToE = mercyTarget.x >= app.hero.x ? 1 : -1;
          app.hero.faceSign = dirToE;
          app.hero.x = clamp(mercyTarget.x - dirToE * 74, cb0.x1, cb0.x2);
          app.hero.y = mercyTarget.y;
          startCombatAction(app.hero, 'execute_finisher', { onEffect: app.handleEffect });
        }
      } else if (staggeredTarget && !app.hero.combat.activeMove && app.pendingInteract && app.ui.duelResult !== 'lose') {
        app.pendingInteract = false;
        const cb0 = app.curBounds();
        const dirToE = staggeredTarget.x >= app.hero.x ? 1 : -1;
        app.hero.faceSign = dirToE;
        app.hero.x = clamp(staggeredTarget.x - dirToE * 74, cb0.x1, cb0.x2);
        app.hero.y = staggeredTarget.y;
        startCombatAction(app.hero, 'execute_finisher', { onEffect: app.handleEffect });
      } else if (plungeTarget && canPromptFinisher && app.pendingInteract) {
        app.pendingInteract = false;
        const cb0 = app.curBounds();
        const dirToE = plungeTarget.x >= app.hero.x ? 1 : -1;
        let landX = clamp(plungeTarget.x - dirToE * 46, cb0.x1 + 20, cb0.x2 - 20);
        let landY = clamp(plungeTarget.y, cb0.y1 + 20, cb0.y2 - 20);
        let landZ = plungeTarget.terrainZ || 0;
        if (heightCache) {
          const sl = heightCache.sampleSlope(landX, landY);
          if (sl > 0.026) {
            landX = plungeTarget.x;
            landY = plungeTarget.y;
          }
          landZ = heightCache.sampleWalkableZ(landX, landY, factsProxy);
        }
        app.hero.crouching = false;
        app.hero.isStealthSlide = false;
        app.hero.faceSign = dirToE;
        app.hero.facing = Math.atan2(landY - app.hero.y, landX - app.hero.x);
        app.hero.depthFacing = Math.sin(app.hero.facing);
        app.hero.iframes = Math.max(app.hero.iframes, 0.56);
        app.hero.plungeLeap = {
          fromX: app.hero.x,
          fromY: app.hero.y,
          fromZ: app.hero.terrainZ || 0,
          toX: landX,
          toY: landY,
          toZ: landZ,
          target: plungeTarget,
          t: 0,
          duration: 0.34,
          impacted: false,
        };
        app.audio.play('stealth_strike', { pan: app.audioPanAt(plungeTarget.x) });
        startCombatAction(app.hero, 'plunge_cleave', { onEffect: app.handleEffect });
      } else if (stealthTarget && !app.hero.combat.activeMove && app.pendingInteract && app.ui.duelResult !== 'lose') {
        app.pendingInteract = false;
        const cb0 = app.curBounds();
        const dirToE = stealthTarget.x >= app.hero.x ? 1 : -1;
        app.hero.crouching = false;
        app.hero.faceSign = dirToE;
        app.hero.facing = dirToE >= 0 ? 0 : Math.PI;
        app.hero.x = clamp(stealthTarget.x - dirToE * 62, cb0.x1, cb0.x2);
        app.hero.y = stealthTarget.y;
        if (heightCache) {
          app.hero.terrainZ = heightCache.sampleWalkableZ(app.hero.x, app.hero.y, factsProxy);
          syncActorHeightMirrors(app.hero, CONTINUOUS_CLIFF_H);
          app.hero.elevVisual = app.hero.z;
        }
        app.hero.iframes = Math.max(app.hero.iframes, 0.46);
        app.audio.play('stealth_strike', { pan: app.audioPanAt(stealthTarget.x) });
        startCombatAction(app.hero, 'stealth_assassinate', { onEffect: app.handleEffect });
      } else if (app.pendingInteract && app.ui.duelResult !== 'lose' && !app.hero.rappelRide && !app.hero.plungeLeap) {
        const inCombatNow = app.enemies.some((e) => e.animState !== 'dead' && e.alertState === 'combat');
        const rappelAct = continent ? findNearestRappelAction(app.hero, continent.rappelPosts, factsProxy) : null;
        const bladeScarSpot = continent ? continent.getNearestBladeScar(app.hero) : getNearestBladeScar(app.stage, app.hero);
        const travelerSpot = continent ? continent.getNearestTraveler(app.hero) : getNearestTravelerNpc(app.stage, app.hero, app.worldFacts);
        const yieldedBossSpot = !inCombatNow ? app.enemies.find((e) =>
          e.isBoss && (e.yielded || e.standDown) && e.animState !== 'dead'
          && Math.hypot(app.hero.x - e.x, (app.hero.y - e.y) * 1.35) <= 135,
        ) : null;
        const portalSpot = !inCombatNow && continent ? continent.getNearestPortal(app.hero) : null;
        const teaShedSpot = continent ? continent.getNearestTeaShed(app.hero) : null;
        const storySpot = continent ? continent.getNearestStorySpot(app.hero) : getNearestStorySpot(app.stage, app.hero);
        const campSpot = continent ? continent.getNearestCampfire(app.hero) : null;
        const rackSpot = !inCombatNow && continent ? continent.getNearestWeaponRack(app.hero) : null;

        if (rappelAct) {
          if (rappelAct.kind === 'locked_rappel') {
            app.showSaveToast(rappelAct.label, 2.8);
          } else {
            app.audio.play('dash');
            startRappelRide(app.hero, rappelAct.post, rappelAct.kind === 'rappel_down');
          }
        } else if (bladeScarSpot) {
          const scar = BLADE_SCARS[bladeScarSpot.scarId || bladeScarSpot.id];
          if (scar) {
            const newlyLearned = app.worldFacts.set(scar.id, true);
            if (newlyLearned && scar.id === 'trial_heavy_cleave') {
              app.heroBuild?.addIronShards(1);
            }
            app.syncHeroSkillsFromFacts();
            if (newlyLearned) {
              app.audio.play('parry_perfect');
              app.fx.flashPulse = Math.max(app.fx.flashPulse, 0.28);
              app.fx.healVignette = Math.max(app.fx.healVignette, 0.45);
              app.spawnShockwave(bladeScarSpot.x, bladeScarSpot.y - 26, { maxR: 110, color: INK.GOLD, heavy: true, duration: 0.40 });
              app.spawnHealWisps(app.hero.x, app.hero.y - 34, 16);
              if (scar.id === 'trial_heavy_cleave') {
                app.showAreaTitle('绝 学 初 悟 · 崩 山 蓄 力', '已解锁长按 J 崩山斩 · 获玄铁碎锋 ×1', 3.2);
              } else {
                app.showSaveToast(`已悟残锋 · ${scar.name}`, 3.0);
              }
            }
            app.showLore({ kind: 'blade_scar', ref: bladeScarSpot, x: bladeScarSpot.x, y: bladeScarSpot.y, title: scar.title, lines: scar.lines });
          }
        } else if (travelerSpot) {
          const dlg = resolveTravelerDialogue(travelerSpot.travelerId || travelerSpot.id, app.worldFacts, app.hero);
          if (dlg) {
            app.syncHeroSkillsFromFacts();
            if (dlg.rewardGourd) {
              app.hero.gourds = Math.min(4, (app.hero.gourds || 0) + 1);
              app.fx.healVignette = 0.42;
            }
            if (dlg.rewardWhetstone) {
              app.audio.play('parry_perfect');
              app.showSaveToast('已得「寒铁磨石」· 破势威能提升', 3.0);
            }
            app.showLore({ kind: 'traveler', ref: travelerSpot, x: travelerSpot.x, y: travelerSpot.y, title: dlg.title, lines: dlg.lines });
          }
        } else if (yieldedBossSpot) {
          if (app.activeLore && app.activeLore.ref === yieldedBossSpot) app.hideLore();
          else app.interactYieldedBoss(yieldedBossSpot);
        } else if (portalSpot) {
          app.requestEnterCave(portalSpot.caveId, portalSpot.portalId);
        } else if (teaShedSpot) {
          if (inCombatNow) {
            app.showSaveToast('激战未止，脱战后方可入棚歇脚', 2.2);
          } else if (app.activeLore && app.activeLore.title.startsWith('废茶棚')) {
            app.hideLore();
          } else {
            app.interactTeaShed();
          }
        } else if (storySpot) {
          if (storySpot.factKey) {
            app.worldFacts.set(storySpot.factKey, true);
            if (storySpot.factKey === 'read_bounty' && app.globalStoryFlags) {
              app.globalStoryFlags.readBounty = true;
            }
          }
          if (app.activeLore && app.activeLore.title === storySpot.title) app.hideLore();
          else app.showLore(storySpot);
        } else if (campSpot) {
          if (inCombatNow) {
            app.showSaveToast('激战未止，脱战后方可歇脚存记', 2.2);
          } else {
            const litRes = lightCampfire(Array.from(app.worldState.litCampfires), campSpot.id);
            app.worldState.litCampfires = new Set(litRes.litCampfires);
            app.worldState.lastRestPointId = campSpot.id;
            app.hero.hp = app.hero.maxHp;
            app.hero.posture = 0;
            app.hero.stamina = app.hero.maxStamina || 100;
            const minGourds = (app.hero.skills && app.hero.skills.shatterGuard) ? 4 : 2;
            app.hero.gourds = Math.max(minGourds, app.hero.gourds || 0);
            refillHeroThrowables(app.hero, { full: true });
            app.audio.play('campfire_rest');
            app.fx.flashPulse = 0.22;
            app.fx.healVignette = 0.50;
            app.spawnShockwave(campSpot.x, campSpot.y - 14, { maxR: 112, color: '#ffae42', heavy: true, duration: 0.36 });
            app.spawnHealWisps(campSpot.x, campSpot.y - 18, 18);
            if (litRes.isNew) {
              app.showAreaTitle('营 火 初 燃', `已点亮「${campSpot.label}」`, 2.4);
            }
            app.requestSaveAtRestPoint(campSpot.id);
            if (!app.modalState) app.openCampfireModal(campSpot.id);
          }
        } else if (rackSpot) {
          const nowSec = performance.now() * 0.001;
          if (rackSpot._lastLootT && nowSec - rackSpot._lastLootT < 45) {
            app.showSaveToast('这具兵架方才已搜刮过，待会儿再来或回营火补给', 2.2);
          } else {
            const added = refillHeroThrowables(app.hero, { full: false, darts: 3, smokes: 1 });
            if (added.addedDarts > 0 || added.addedSmokes > 0) {
              rackSpot._lastLootT = nowSec;
              app.audio.play('relic_read');
              const parts = [];
              if (added.addedDarts > 0) parts.push(`玄铁飞镖 +${added.addedDarts}`);
              if (added.addedSmokes > 0) parts.push(`墨烟丸 +${added.addedSmokes}`);
              app.showSaveToast(`搜刮据点兵架 · 补得${parts.join('、')}`, 2.6);
            } else {
              app.showSaveToast('随身飞镖与墨烟丸皆已满载', 2.0);
            }
          }
        }
      }

      const rb = app.curBounds();
      if (app.heroBuild) app.heroBuild.tickBuffs(dt, app.hero);
      const terrainPhysics = continent
        ? continent.getTerrainPhysicsAt(app.hero.x, app.hero.y)
        : getTerrainPhysicsAt(app.stage, app.hero.x, app.hero.y, getActorTerrainZ(app.hero));
      const moveXIn = app.ui.duelResult === 'lose' ? 0 : clamp(((app.held.right ? 1 : 0) - (app.held.left ? 1 : 0)) + (gp.connected ? gp.moveX : 0), -1, 1);
      const moveYIn = app.ui.duelResult === 'lose' ? 0 : clamp(((app.held.down ? 1 : 0) - (app.held.up ? 1 : 0)) + (gp.connected ? gp.moveY : 0), -1, 1);

      if (app.hero.rappelRide && heightCache) {
        const rideRef = app.hero.rappelRide;
        const dxR = rideRef.to.x - rideRef.from.x;
        const dyR = rideRef.to.y - rideRef.from.y;
        stepRappelRide(app.hero, dt, { heightCache, facts: factsProxy });
        const pinX = app.hero.x;
        const pinY = app.hero.y;
        const pinZ = app.hero.terrainZ;
        app.hero.vx = 0;
        app.hero.vy = 0;
        app.hero.facing = Math.atan2(dyR, dxR);
        app.hero.depthFacing = Math.sin(app.hero.facing);
        if (Math.abs(dxR) > 8) app.hero.faceSign = dxR >= 0 ? 1 : -1;
        // 滑索期间同步刷新 IK 骨架与衣袂布料，彻底杜绝骨架滞留导致“先下掉再横移”的错位轨迹！
        updateSwordsmanRig(app.hero, dt, {
          moveX: 0,
          moveY: 0,
          wantRun: false,
          wantDraw: false,
          guardPressed: false,
          guardHeld: false,
          attackPressed: false,
          attackHeld: false,
          attackReleased: false,
          triggerDash: false,
          triggerJump: false,
          windStrength: Math.max(0.85, app.stage.windGust || 0.4),
          bounds: rb,
          terrainPhysics: null,
          combatTargets: [],
          onEffect: null,
        });
        app.hero.x = pinX;
        app.hero.y = pinY;
        app.hero.terrainZ = pinZ;
        syncActorHeightMirrors(app.hero, CONTINUOUS_CLIFF_H);
        app.hero.elevVisual = app.hero.z;
      } else if (app.hero.plungeLeap && heightCache) {
        // 高台天降暗杀：抛物线越崖扑落 + 触地贯顶绝杀/破盾 + 周边震慑！
        const pl = app.hero.plungeLeap;
        pl.t += dt;
        const u = clamp(pl.t / pl.duration, 0, 1);
        const easeU = u < 0.5 ? (2 * u * u) : (1 - Math.pow(-2 * u + 2, 2) * 0.5);
        const curX = lerp(pl.fromX, pl.toX, easeU);
        const curY = lerp(pl.fromY, pl.toY, easeU);
        const curZ = lerp(pl.fromZ, pl.toZ, easeU);
        const arcPeak = 52 + Math.max(0, pl.fromZ - pl.toZ) * 40;
        const curAirZ = Math.sin(u * Math.PI) * arcPeak;
        updateSwordsmanRig(app.hero, dt, {
          moveX: 0,
          moveY: 0,
          wantRun: false,
          wantCrouch: false,
          wantDraw: false,
          guardPressed: false,
          guardHeld: false,
          attackPressed: false,
          attackHeld: false,
          attackReleased: false,
          triggerDash: false,
          triggerJump: false,
          windStrength: app.stage.windGust,
          bounds: rb,
          terrainPhysics: null,
          combatTargets: [],
          onEffect: app.handleEffect,
        });
        app.hero.x = curX;
        app.hero.y = curY;
        app.hero.terrainZ = curZ;
        app.hero.airZ = curAirZ;
        app.hero.airborne = curAirZ > 2;
        syncActorHeightMirrors(app.hero, CONTINUOUS_CLIFF_H);
        app.hero.elevVisual = app.hero.z;

        if (u >= 0.78 && !pl.impacted) {
          pl.impacted = true;
          const tgt = pl.target;
          if (tgt && tgt.animState !== 'dead' && !tgt.hiddenMigrated) {
            if (app.hero.combat && app.hero.combat.hitTargets) {
              app.hero.combat.hitTargets.add(tgt);
            }
            const hasArmorWall = Boolean((tgt.archetype === 'shieldman' && tgt.shieldIntact) || (tgt.archetype === 'monolith' && tgt.steleIntact));
            if (tgt.isBoss) {
              applyHitToEnemy(tgt, app.hero, {
                id: 'plunge_cleave', dmg: 88, postureDmg: 72, heavy: true, guardBreak: true, isPlunge: true,
              }, {
                onEffect: app.handleEffect,
                mercyEligible: (tgt.archetype === 'general' && app.worldFacts.hasTruthLead()) || tgt.archetype === 'yantuo' || tgt.archetype === 'chiwei' || tgt.archetype === 'shen',
              });
            } else if (hasArmorWall) {
              tgt.shieldIntact = false;
              tgt.shieldHp = 0;
              tgt.steleIntact = false;
              tgt.steleHp = 0;
              const heavyDmg = Math.max(48, Math.round(tgt.maxHp * 0.58));
              applyHitToEnemy(tgt, app.hero, {
                id: 'plunge_cleave', dmg: heavyDmg, postureDmg: tgt.maxPosture + 20, heavy: true, guardBreak: true, isPlunge: true,
              }, { onEffect: app.handleEffect });
              app.showSaveToast('天降断甲！重盾/石碑应声崩碎', 2.2);
            } else {
              applyHitToEnemy(tgt, app.hero, {
                id: 'plunge_cleave', dmg: Math.max(tgt.hp + 20, 140), postureDmg: tgt.maxPosture, heavy: true, guardBreak: true, isPlunge: true, isStealthKill: true, isExecution: true,
              }, { onEffect: app.handleEffect });
            }
            shockDazeNearbyEnemies(pl.toX, pl.toY, tgt, app.enemies);
          }
          app.audio.play('ground_slam', { pan: app.audioPanAt(pl.toX) });
          app.fx.shake = Math.max(app.fx.shake, 16);
          app.fx.hitstop = Math.max(app.fx.hitstop, 0.11);
          app.spawnShockwave(pl.toX, pl.toY - pl.toZ * CLIFF_H - 12, { maxR: 150, color: '#f0b84a', inkColor: INK.CHAR, heavy: true, squashY: 0.46, duration: 0.42 });
          app.fx.cracks.push({ x: pl.toX, y: pl.toY - pl.toZ * CLIFF_H, faceSign: app.hero.faceSign, scale: 1.15, life: 2.2, angle: app.hero.facing });
        }

        if (u >= 1) {
          app.hero.x = pl.toX;
          app.hero.y = pl.toY;
          app.hero.terrainZ = heightCache.sampleWalkableZ(pl.toX, pl.toY, factsProxy);
          app.hero.airZ = 0;
          app.hero.airborne = false;
          app.hero.plungeLeap = null;
          syncActorHeightMirrors(app.hero, CONTINUOUS_CLIFF_H);
          app.hero.elevVisual = app.hero.z;
        }
      } else {
        const preHeroX = app.hero.x;
        const preHeroY = app.hero.y;
        updateSwordsmanRig(app.hero, dt, {
          moveX: moveXIn,
          moveY: moveYIn,
          wantRun: app.held.shift || (gp.connected && gp.wantRun),
          wantCrouch: app.ui.duelResult !== 'lose' && (app.held.crouch || (gp.connected && app.gpCrouchToggled)),
          wantDraw: app.ui.duelResult !== 'lose' && (app.held.draw || (gp.connected && gp.drawHeld)),
          guardPressed: app.ui.duelResult !== 'lose' && app.pendingGuardPressed,
          guardHeld: app.ui.duelResult !== 'lose' && (app.held.guard || (gp.connected && gp.guardHeld)),
          attackPressed: app.ui.duelResult !== 'lose' && app.pendingAttackPressed,
          attackHeld: app.ui.duelResult !== 'lose' && (app.held.attack || (gp.connected && gp.attackHeld)),
          attackReleased: app.ui.duelResult !== 'lose' && app.pendingAttackReleased,
          triggerDash: app.ui.duelResult !== 'lose' && app.pendingDash,
          triggerJump: app.ui.duelResult !== 'lose' && app.pendingJump,
          windStrength: app.stage.windGust,
          bounds: rb,
          terrainPhysics,
          combatTargets: app.enemies,
          onEffect: app.handleEffect,
        });
        // 零空气墙 12px 子步连续高度场移动：四面真悬崖自然拦截，东崖吊桥/盘山斜坡流畅通行！
        if (heightCache) {
          const reqDx = app.hero.x - preHeroX;
          const reqDy = app.hero.y - preHeroY;
          app.hero.x = preHeroX;
          app.hero.y = preHeroY;
          const moveRes = moveActorOnHeightfield(app.hero, reqDx, reqDy, {
            heightCache,
            facts: factsProxy,
            isDashing: app.hero.dashTimer > 0,
          });
          if (continent && typeof continent.resolvePropCollisions === 'function') {
            const propPush = continent.resolvePropCollisions(app.hero, { pad: 12 });
            if (propPush.pushed) {
              moveActorOnHeightfield(app.hero, propPush.dx, propPush.dy, {
                heightCache,
                facts: factsProxy,
                isDashing: false,
              });
            }
          }
          app.hero.inWater = moveRes.inWater;
          syncActorHeightMirrors(app.hero, CONTINUOUS_CLIFF_H);
          app.hero.elevVisual = app.hero.z;
          if (moveRes.blocked && Math.hypot(app.hero.x - preHeroX, app.hero.y - preHeroY) < 0.25) {
            app.hero.vx *= 0.2;
            app.hero.vy *= 0.2;
          }
          if (moveRes.blockedByGate) {
            const nowSec = performance.now() * 0.001;
            if (!app._gateToastT || nowSec - app._gateToastT > 2.8) {
              app._gateToastT = nowSec;
              app.audio.play('guard_block');
              app.showSaveToast(moveRes.blockedByGate.blockedToast || '关门紧闭，暂无法通行', 2.8);
            }
          }
          heightCache.prefetchAhead(app.hero.x, app.hero.y, app.hero.vx, app.hero.vy);
        }
      }

      // 崖边俯瞰感应（z >= 1.72 且 140/260 px 外落差 >= 0.82 -> 自动拉远推镜俯瞰百丈悬崖！）
      if (heightCache) {
        app.worldState.overlookState = sampleCliffOverlookState(app.hero, {
          heightCache,
          hasIronDecree: factsProxy.has_iron_decree,
          dt,
          state: app.worldState.overlookState,
        });
      }

      // 1024×1024 实体流式唤醒/休眠（仅驱动视野周边 1350 px 敌兵，零全图遍历开销）
      if (continent && continent.entityStreamer) {
        continent.entityStreamer.update(app.hero.x, app.hero.y);
      }
      const nearbyEnemies = app.enemies.filter((e) => !e.hiddenMigrated && (Math.hypot(e.x - app.hero.x, e.y - app.hero.y) <= 1350 || Boolean(e.afterlightState)));
      const combatMelees = nearbyEnemies
        .filter((e) => e.animState !== 'dead' && e.alertState === 'combat' && !e.isBoss && e.archetype !== 'archer' && e.archetype !== 'bomber')
        .sort((a, b) => Math.hypot(a.x - app.hero.x, a.y - app.hero.y) - Math.hypot(b.x - app.hero.x, b.y - app.hero.y));
      const primaryMelee = combatMelees.length ? combatMelees[0] : null;
      const secondaryMelee = combatMelees.length > 1 ? combatMelees[1] : null;
      const activeMeleeList = nearbyEnemies.filter((e) =>
        e.animState === 'attack' && !e.isBoss && e.archetype !== 'archer' && e.archetype !== 'bomber',
      );
      let activeMeleeAttackers = activeMeleeList.length;
      let anotherMeleeFreshWindup = activeMeleeList.some((e) => e.combat && e.combat.elapsed < 0.38);
      const heroDeadNow = app.ui.duelResult === 'lose' || app.hero.hp <= 0 || app.hero.animState === 'dead';
      for (const en of nearbyEnemies) {
        const preEnX = en.x;
        const preEnY = en.y;
        const los = continent && typeof continent.checkLineOfSight === 'function'
          ? continent.checkLineOfSight(
              en.x, en.y, en.terrainZ || 0,
              app.hero.x, app.hero.y, app.hero.terrainZ || 0,
              { targetCrouching: Boolean(app.hero.crouching) },
            )
          : { blocked: false, halfBlocked: false };
        const isFreeAttacker = en.isBoss || en.archetype === 'archer' || en.archetype === 'bomber';
        const isPrimary = en === primaryMelee || isFreeAttacker;
        // 放宽为“1 主攻 + 1 侧翼错峰协攻”（错开 0.38s 前摇防同帧不可防重合，彻底消除贴脸围观！）
        const canSecondaryStrike = en === secondaryMelee && activeMeleeAttackers < 2 && !anotherMeleeFreshWindup;
        const tokenOk = isFreeAttacker || (en === primaryMelee && activeMeleeAttackers < 2) || canSecondaryStrike;
        const wasAttacking = en.animState === 'attack';
        updateGeneralRig(en, app.hero, dt, {
          windStrength: app.stage.windGust,
          bounds: rb,
          allowAttack: !heroDeadNow && tokenOk,
          sightBlocked: los.blocked || isLineBlockedBySmoke(app.stage, en.x, en.y, app.hero.x, app.hero.y),
          halfCover: los.halfBlocked,
          stage: app.stage,
          allies: nearbyEnemies,
          isPrimaryMelee: isPrimary,
          onEffect: heroDeadNow ? null : app.handleEffect,
        });
        if (!wasAttacking && en.animState === 'attack' && !isFreeAttacker) {
          activeMeleeAttackers += 1;
          anotherMeleeFreshWindup = true;
        }
        if (heightCache) {
          const eDx = en.x - preEnX;
          const eDy = en.y - preEnY;
          en.x = preEnX;
          en.y = preEnY;
          moveActorOnHeightfield(en, eDx, eDy, { heightCache, facts: factsProxy, isDashing: false });
          if (continent && typeof continent.resolvePropCollisions === 'function') {
            const ep = continent.resolvePropCollisions(en, { pad: 14 });
            if (ep.pushed) {
              moveActorOnHeightfield(en, ep.dx, ep.dy, { heightCache, facts: factsProxy, isDashing: false });
              // 大世界敌兵高速冲锋撞上完整石柱 -> 石柱崩塌且敌兵破势眩晕！
              if (
                ep.hitProp && ep.hitProp.type === 'pillar' && (ep.hitProp.hp == null || ep.hitProp.hp > 0)
                && en.animState === 'attack' && en.combat && en.combat.activeMove
                && ((en.combat.activeMove.lunge || 0) >= 120 || Math.hypot(en.vx || 0, en.vy || 0) >= 165)
              ) {
                ep.hitProp.hp = 0;
                en.combat.activeMove = null;
                en.activeArc = null;
                en.posture = en.maxPosture;
                en.animState = 'staggered';
                en.staggerTimer = 2.8;
                en.murmur = { text: '呃……撞柱上了！', life: 2.2, maxLife: 2.2 };
                app.audio.play('pillar_collapse', { pan: app.audioPanAt(en.x) });
                app.audio.play('posture_break', { pan: app.audioPanAt(en.x) });
                app.fx.shake = Math.max(app.fx.shake, 11);
                app.spawnShockwave(en.x, en.y - 48, { maxR: 96, color: '#ff5242', heavy: true, duration: 0.34 });
              }
            }
          }
          syncActorHeightMirrors(en, CONTINUOUS_CLIFF_H);
          en.elevVisual = en.z;
        }
      }
      const prevBoss = app.boss;
      app.boss = app.getActiveNearbyBoss();
      if (app.boss && app.boss !== prevBoss) {
        app.bossHpLag = app.boss.hp;
        // 沈孤鸿 / 谢无咎入战前提前预烘 Style E 竞技场分块，确保领域展开当帧重烘 0 次！
        if (app.continent && (app.boss.archetype === 'shen' || app.boss.archetype === 'xiewujiu') && !app.boss._domainPrebaked) {
          app.boss._domainPrebaked = true;
          app.continent.warmUpDomainStyleAround(app.boss.x, app.boss.y - (app.boss.terrainZ || 0) * CLIFF_H, 2);
        }
      }
      // 步进 Style E 玄墨领域展开（0.65s 墨浪）与脱战/胜后 0.55s 退散
      const dom = app.fx.inkDomain;
      if (dom && dom.active) {
        const keepAlive = Boolean(
          !app.worldState.activeCave && app.hero.hp > 0 && app.boss
          && app.boss.animState !== 'dead' && app.boss.animState !== 'mercy_kneel' && !app.boss.standDown
          && ((app.boss.archetype === 'shen' && app.boss.phase2) || (app.boss.archetype === 'xiewujiu' && app.boss.phase3)),
        );
        if (keepAlive) {
          dom.dissolving = false;
          dom.originX = app.boss.x;
          dom.originY = app.boss.y - (app.boss.terrainZ || 0) * CLIFF_H - 36;
          if (dom.progress < 1) {
            dom.progress = Math.min(1, dom.progress + dt / 0.65);
            if (dom.progress >= 1) dom.expanding = false;
          }
        } else {
          dom.expanding = false;
          dom.dissolving = true;
          dom.progress = Math.max(0, dom.progress - dt / 0.55);
          if (dom.progress <= 0) {
            dom.active = false;
            dom.dissolving = false;
          }
        }
      }

      const heroPhase = heroDeadNow || app.hero.animState === 'dash' || Boolean(app.hero.combat.activeMove && app.hero.combat.activeMove.isIaido);
      for (const en of app.enemies) {
        if (en.hiddenMigrated || en.animState === 'dead' || (en.alertState === 'routine' && en.afterlightState)) continue;
        if (!isSameTerrainLayer(app.hero, en)) continue;
        if (!heroPhase) {
          const sx = app.hero.x - en.x, sy = (app.hero.y - en.y) * 1.35;
          const sd = Math.hypot(sx, sy);
          if (sd < 48 && sd > 0.01) {
            const p = (48 - sd) * 0.5;
            app.hero.x = clamp(app.hero.x + (sx / sd) * p, rb.x1, rb.x2);
            app.hero.y = clamp(app.hero.y + (sy / sd) * p / 1.35, rb.y1, rb.y2);
            en.x   = clamp(en.x   - (sx / sd) * p, rb.x1, rb.x2);
            en.y   = clamp(en.y   - (sy / sd) * p / 1.35, rb.y1, rb.y2);
          }
        }
      }
      for (let i = 0; i < app.enemies.length; i++) {
        for (let j = i + 1; j < app.enemies.length; j++) {
          const a = app.enemies[i], b = app.enemies[j];
          if (a.hiddenMigrated || b.hiddenMigrated || a.animState === 'dead' || b.animState === 'dead' || (a.alertState === 'routine' && a.afterlightState) || (b.alertState === 'routine' && b.afterlightState)) continue;
          if (!isSameTerrainLayer(a, b)) continue;
          const sx = a.x - b.x, sy = (a.y - b.y) * 1.35;
          const sd = Math.hypot(sx, sy);
          if (sd < 50 && sd > 0.01) {
            const p = (50 - sd) * 0.5;
            a.x = clamp(a.x + (sx / sd) * p, rb.x1, rb.x2);
            a.y = clamp(a.y + (sy / sd) * p / 1.35, rb.y1, rb.y2);
            b.x = clamp(b.x - (sx / sd) * p, rb.x1, rb.x2);
            b.y = clamp(b.y - (sy / sd) * p / 1.35, rb.y1, rb.y2);
          }
        }
      }

      if (continent) {
        continent.updateMist(dt);
        continent.updateEcology(app.hero, app.enemiesById, app.worldFacts, dt, (sh) => {
          app.audio.play('shrine_solve');
          app.showAreaTitle('据 点 肃 清', `「${sh.name}」危局已解`, 2.4);
        });
      }
      // 推进羽箭、火雷、铁钩、剑气、抛石、油池/烈焰与碎屑物理（传入 nearbyEnemies 保证 O(1) 开销）
      updateWorldStage(app.stage, app.hero, nearbyEnemies, dt, {
        facts: app.worldFacts,
        onEffect: app.handleEffect,
        onHazardHit: app.applyHazardHit,
        obstacleTest: continent ? (px, py, pz) => continent.isPointInsideCoverObstacle(px, py, pz) : null,
        onDartHitEnemy: handleDartHitEnemy,
        onSmokeBurst: (sx, sy, r) => handleSmokeBurst(sx, sy, r, nearbyEnemies),
        onPebbleBonkEnemy: handlePebbleBonkEnemy,
        onNoise: (nx, ny, radius) => {
          const listeners = nearbyEnemies
            .filter((en) => en.animState !== 'dead' && en.alertState !== 'combat' && en.ai.mode !== 'passive')
            .map((en) => ({ en, d: Math.hypot(en.x - nx, (en.y - ny) * 1.35) }))
            .filter((item) => item.d <= radius)
            .sort((a, b) => a.d - b.d)
            .slice(0, 2);
          for (const { en } of listeners) {
            const line = en.archetype === 'general' ? '……石子探路？' : '哪来的石子声？我去瞧瞧……';
            triggerEnemySuspicion(en, nx, { onEffect: app.handleEffect, sourceY: ny, duration: 4.6, customLine: line });
          }
        },
      });
      app.stage.time = (app.stage.time || 0) + dt;
      app.stepStoryDirector(dt);

      app.resolveAllCombat();

      // 32,000 × 19,000 连续流域实时检测（自然浮现水墨地名题款）
      app.regionBannerCd = Math.max(0, app.regionBannerCd - dt);
      const curBasin = resolveBasinAtPoint(app.hero.x, app.hero.y);
      if (curBasin && curBasin.id !== app.worldState.currentRegion) {
        app.worldState.currentRegion = curBasin.id;
        app.audio.setSpace(curBasin.id === 'north_snow' ? 'frost_cliff' : curBasin.id === 'south_river' ? 'south_riverbed' : 'post_main');
        const firstVisitGeo = !app.worldState.visitedRegions.has(curBasin.id);
        app.worldState.visitedRegions.add(curBasin.id);
        if ((firstVisitGeo || app.regionBannerCd <= 0) && app.fx.titleTimer <= 0.2) {
          app.showAreaTitle(curBasin.name.split('').join(' '), curBasin.subTitle, 2.4);
          app.regionBannerCd = 8.0;
        }
      }

      app.pendingDash = false;
      app.pendingJump = false;
      app.pendingAttackPressed = false;
      app.pendingAttackReleased = false;
      app.pendingGuardPressed = false;
      app.pendingInteract = false;
      app.pendingDrink = false;
      app.pendingThrow = false;
      app.pendingCycleWeapon = false;
      app.pendingSelectWeaponId = null;

      const ov = app.worldState.overlookState;
      const heroScreenY = app.hero.y - (app.hero.terrainZ || 0) * CLIFF_H;
      let targetCamX = app.hero.x + Math.cos(app.hero.facing) * 36 + (ov ? ov.camPushX : 0);
      let targetCamY = heroScreenY - 18 + Math.sin(app.hero.facing) * 24 + (ov ? ov.camPushY : 0);
      if (app.boss && app.boss.awake && app.boss.animState !== 'dead') {
        const bossScreenY = app.boss.y - (app.boss.terrainZ || 0) * CLIFF_H;
        targetCamX = app.hero.x * 0.54 + app.boss.x * 0.46;
        targetCamY = (heroScreenY * 0.55 + bossScreenY * 0.45) - 24;
      }
      app.camX = lerp(app.camX, targetCamX, Math.min(1, dt * 5.6));
      app.camY = lerp(app.camY, targetCamY, Math.min(1, dt * 5.6));
      if (ov) {
        app.ui.zoom = lerp(app.ui.zoom, ov.targetZoom * 1.05, Math.min(1, dt * 4.2));
      }
      } // end overworld vs activeCave branch
    }

    // === 渲染五层水墨长卷（零飘字纯沉浸视效） ===
    const t0 = performance.now();
    const silhouetteOnly = app.ui.renderStyle === 'silhouette' || (app.gameSettings.hitFlash && app.fx.impactFrame > 0.008);
    const domState = app.fx.inkDomain;
    const domainActiveVis = Boolean(!app.worldState.activeCave && domState && domState.active && domState.progress > 0.02);
    const activeRenderMode = (domainActiveVis && domState.progress >= 0.42) ? 'ink_domain' : 'normal';

    let autoFit = 1.0;
    if (!app.worldState.activeCave && app.boss && app.boss.awake && app.boss.animState !== 'dead') {
      const gap = Math.hypot(app.hero.x - app.boss.x, (app.hero.y - app.boss.y) * 1.15);
      if (gap > 560) autoFit = clamp(560 / gap, 0.80, 1.0);
    }
    const cutsceneZoomBoost = app.cutsceneDir.active
      ? Math.sin(clamp(app.cutsceneDir.timer / app.cutsceneDir.duration, 0, 1) * Math.PI) * (app.cutsceneDir.zoomBoost || 0.14)
      : 0;
    const effZoom = app.ui.zoom * autoFit * (1 + app.fx.camZoomPulse + cutsceneZoomBoost);
    const shakeScale = app.gameSettings.screenShake ? 1 : 0;
    const shakeOffX = ((app.fx.shake > 0.2 ? Math.sin(now * 0.068) * app.fx.shake * 0.52 * app.fx.shakeDir : 0) + app.fx.camKickX) * shakeScale;
    const shakeOffY = ((app.fx.shake > 0.2 ? Math.cos(now * 0.084) * app.fx.shake * 0.32 : 0) + app.fx.camKickY) * shakeScale;

    app.ctx.save();
    app.ctx.setTransform(app.dpr, 0, 0, app.dpr, 0, 0);
    if (app.worldState.activeCave) {
      drawCaveBackdrop(app.ctx, app.worldState.activeCave, app.viewW, app.viewH, silhouetteOnly);
    } else {
      app.ctx.fillStyle = (silhouetteOnly || activeRenderMode === 'ink_domain') ? INK_DOMAIN.PAPER : '#201c18';
      app.ctx.fillRect(0, 0, app.viewW, app.viewH);
    }
    app.ctx.restore();

    app.charCtx.save();
    app.charCtx.setTransform(1, 0, 0, 1, 0, 0);
    app.charCtx.clearRect(0, 0, app.charCanvas.width, app.charCanvas.height);
    app.charCtx.setTransform(app.dpr, 0, 0, app.dpr, 0, 0);

    app.charCtx.translate(app.viewW * 0.5 + shakeOffX, app.viewH * 0.50 + shakeOffY);
    app.charCtx.scale(effZoom, effZoom);
    app.charCtx.translate(-app.camX, -app.camY);

    const halfViewW = (app.viewW * 0.5) / effZoom;
    const halfViewH = (app.viewH * 0.5) / effZoom;
    const viewRect = {
      x1: app.camX - halfViewW,
      x2: app.camX + halfViewW,
      y1: app.camY - halfViewH,
      y2: app.camY + halfViewH,
    };

    const renderOpts = {
      showSkeleton: app.ui.renderStyle === 'skeleton',
      silhouetteOnly,
      renderMode: activeRenderMode,
      timeId: app.stage.timeId,
      shadowSense: Boolean(app.hero && app.hero.skills && app.hero.skills.shadowSense),
      scoutVision: Boolean(app.hero && app.hero.crouching),
      actorScale: app.worldState.activeCave ? 0.78 : 0.54,
    };

    if (app.worldState.activeCave) {
      drawCaveGroundAndProps(app.charCtx, app.worldState.activeCave, app.hero, app.worldFacts, now * 0.001, silhouetteOnly);
      const caveDrawQ = [{ y: app.hero.y, draw: (c) => drawSwordsmanInk(c, app.bank, app.hero, renderOpts) }];
      for (const cen of app.worldState.activeCave.enemies || []) {
        caveDrawQ.push({ y: cen.y, draw: (c) => drawGeneralInk(c, app.bank, cen, renderOpts) });
      }
      caveDrawQ.sort((a, b) => a.y - b.y);
      for (const item of caveDrawQ) item.draw(app.charCtx);
      drawStageProjectiles(app.charCtx, app.stage, silhouetteOnly, null);
    } else {
      // 1. 32,000 × 19,000 三级流式 2.5D 地形 + 低谷限高云海 + 吊桥/降索 + 远距信标（彻底删除旧平面与红虚线封关空气墙！）
      const factsProxyDraw = buildFactsProxy(app.worldFacts);
      if (app.continent && !silhouetteOnly) {
        app.continent.renderTerrainLayer(app.charCtx, {
          camX: app.camX,
          camY: app.camY,
          zoom: effZoom,
          viewW: app.viewW,
          viewH: app.viewH,
          time: now * 0.001,
          factsProxy: factsProxyDraw,
          renderMode: activeRenderMode,
        });
      }
      drawEnemyGroundTelegraphs(app.charCtx, app.enemies, silhouetteOnly, viewRect);
      for (const cr of app.fx.cracks) {
        drawEarthCleftCracks(app.charCtx, cr.x, cr.y, cr.faceSign, cr.scale, Math.min(1, cr.life / 0.9), silhouetteOnly, cr.angle);
      }
      if (!silhouetteOnly) {
        for (const pf of app.fx.dustPuffs) {
          const a = Math.max(0, pf.life / pf.maxLife);
          const grad = app.charCtx.createRadialGradient(pf.x, pf.y, pf.r * 0.12, pf.x, pf.y, pf.r);
          grad.addColorStop(0, pf.dark ? `rgba(46, 36, 28, ${(a * 0.28).toFixed(3)})` : `rgba(182, 158, 118, ${(a * 0.32).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(46, 36, 28, 0)');
          app.charCtx.fillStyle = grad;
          app.charCtx.beginPath(); app.charCtx.ellipse(pf.x, pf.y, pf.r * 1.25, pf.r * 0.72, 0, 0, Math.PI * 2); app.charCtx.fill();
        }
      }

      // 2. 全大陆 Y 轴统一深度排序队列（营火/茶棚/悬赏榜/古庙门户/残锋/芦苇/石柱/油坛 + 主角 + 活跃敌兵）
      const drawQueue = [];
      if (app.continent) {
        app.continent.collectContinentDepthDrawables(drawQueue, {
          viewRect,
          time: now * 0.001,
          litCampfires: app.worldState.litCampfires,
          worldFacts: app.worldFacts,
          silhouetteOnly,
          renderMode: activeRenderMode,
        });
      }
      const occCache = app.continent
        ? (activeRenderMode === 'ink_domain' ? app.continent.domainVisualCache : app.continent.visualCache)
        : null;
      const useCliffMask = Boolean(app.continent && !silhouetteOnly && occCache);
      const drawWithOcc = (c, entity, drawFn) => {
        if (!useCliffMask) {
          drawFn(c);
          return;
        }
        app.continent.cliffOcclusion.drawActorWithCliffOcclusion(c, entity, drawFn, {
          heightCache: app.continent.heightCache,
          visualCache: occCache,
          factsProxy: factsProxyDraw,
        });
      };

      if (!app.hero.rappelRide) {
        drawQueue.push({
          y: app.hero.y,
          draw: (c) => drawWithOcc(c, app.hero, (targetCtx) => drawSwordsmanInk(targetCtx, app.bank, app.hero, renderOpts)),
        });
      }
      for (const en of app.enemies) {
        if (en.hiddenMigrated) continue;
        const enSy = en.y - (en.elevVisual || 0);
        if (en.x < viewRect.x1 - 240 || en.x > viewRect.x2 + 240 || enSy < viewRect.y1 - 240 || enSy > viewRect.y2 + 240) continue;
        drawQueue.push({
          y: en.y,
          draw: (c) => drawWithOcc(c, en, (targetCtx) => drawGeneralInk(targetCtx, app.bank, en, renderOpts)),
        });
      }
      drawQueue.sort((a, b) => a.y - b.y);
      for (const item of drawQueue) item.draw(app.charCtx);

      // 2.6 绝壁降索铁桩与凌空钢索绘制在角色层之上，确保钢索完整跨越绝壁永不断裂！
      if (app.continent && !silhouetteOnly) {
        app.continent.drawRappelCablesAndPosts(app.charCtx, factsProxyDraw, viewRect);
        if (app.hero.rappelRide) {
          drawSwordsmanInk(app.charCtx, app.bank, app.hero, renderOpts);
          const rr = app.hero.rappelRide;
          if (Number.isFinite(rr.cableX) && Number.isFinite(rr.cableSy)) {
            // 滑索铁钩与摩擦微星
            app.charCtx.save();
            app.charCtx.fillStyle = '#2b221a';
            app.charCtx.strokeStyle = '#d4b483';
            app.charCtx.lineWidth = 1.4;
            app.charCtx.beginPath();
            app.charCtx.arc(rr.cableX, rr.cableSy, 3.6, 0, Math.PI * 2);
            app.charCtx.fill();
            app.charCtx.stroke();
            app.charCtx.fillStyle = '#ffd97d';
            app.charCtx.beginPath();
            app.charCtx.arc(rr.cableX + (rr.to.x >= rr.from.x ? -4 : 4), rr.cableSy - 1, 1.8, 0, Math.PI * 2);
            app.charCtx.fill();
            app.charCtx.restore();
          }
        }
      }

      // 3. 实体羽箭、火雷、铁钩、剑气、抛石与碎屑层（严格按真实地形海拔抬升，箭矢从弓手手心平直飞出！）
      const sampleElevPx = app.continent
        ? (wx, wy) => app.continent.heightCache.sampleWalkableZ(wx, wy, factsProxyDraw) * CLIFF_H
        : null;
      drawStageDebris(app.charCtx, app.stage, silhouetteOnly, sampleElevPx);
      drawStageProjectiles(app.charCtx, app.stage, silhouetteOnly, sampleElevPx);
      if (domainActiveVis && domState.progress < 0.99) {
        const maxR = Math.hypot(app.viewW, app.viewH) / Math.max(0.4, effZoom) * 0.82;
        const easeP = 1 - Math.pow(1 - domState.progress, 2.2);
        drawInkDomainWaveRing(app.charCtx, domState.originX, domState.originY, maxR * easeP, 1 - domState.progress * 0.45, {
          time: now * 0.001,
          label: domState.label,
        });
      }
    }

    for (const pl of app.fx.plumes) {
      drawImpactPlumeWave(app.charCtx, pl.x, pl.y, pl.faceSign, pl.elapsed / pl.duration, pl.heavy, silhouetteOnly, pl.angle);
    }
    for (const sw of app.fx.shockwaves) {
      drawInkShockwaveRing(app.charCtx, sw.x, sw.y, sw.elapsed / sw.duration, {
        maxR: sw.maxR, color: sw.color, inkColor: sw.inkColor,
        heavy: sw.heavy, squashY: sw.squashY, silhouetteOnly,
      });
    }
    for (const cf of app.fx.cutFlashes) {
      drawCutFlashVfx(app.charCtx, cf.x, cf.y, cf.angle, cf.elapsed / cf.duration, {
        heavy: cf.heavy, execution: cf.execution, color: cf.color, silhouetteOnly,
      });
    }
    for (const cl of app.fx.clashes) {
      drawClashSparksVfx(app.charCtx, cl.x, cl.y, cl.elapsed / cl.duration, { perfect: cl.perfect, silhouetteOnly });
    }
    for (const sh of app.fx.shards) {
      const a = Math.min(1, (sh.life / sh.maxLife) * 1.6);
      app.charCtx.save();
      app.charCtx.translate(sh.x, sh.y); app.charCtx.rotate(sh.rot); app.charCtx.globalAlpha = a;
      app.charCtx.fillStyle = silhouetteOnly ? INK.CHAR : '#2a2119';
      app.charCtx.beginPath();
      app.charCtx.moveTo(-sh.size, -sh.size * 0.45); app.charCtx.lineTo(sh.size * 0.85, -sh.size * 0.65);
      app.charCtx.lineTo(sh.size * 0.6, sh.size * 0.7); app.charCtx.lineTo(-sh.size * 0.7, sh.size * 0.4);
      app.charCtx.closePath(); app.charCtx.fill();
      app.charCtx.restore();
    }
    for (const pt of app.fx.inkFlicks) {
      const a = Math.max(0, pt.life / pt.maxLife);
      const spd = Math.hypot(pt.vx, pt.vy);
      const ang = Math.atan2(pt.vy, pt.vx);
      const stretch = Math.min(28, Math.max(4, pt.len * (0.45 + spd / 265)));
      const w = pt.thick * (0.4 + 0.6 * a);
      app.charCtx.save();
      app.charCtx.translate(pt.x, pt.y); app.charCtx.rotate(ang); app.charCtx.globalAlpha = a;
      app.charCtx.fillStyle = silhouetteOnly ? INK.CHAR : pt.color;
      app.charCtx.beginPath();
      app.charCtx.moveTo(stretch * 0.55, 0);
      app.charCtx.quadraticCurveTo(0, w, -stretch * 0.75, 0);
      app.charCtx.quadraticCurveTo(0, -w, stretch * 0.55, 0);
      app.charCtx.closePath(); app.charCtx.fill();
      app.charCtx.restore();
    }
    if (!silhouetteOnly) {
      for (const hw of app.fx.healWisps) {
        const a = Math.sin((hw.life / hw.maxLife) * Math.PI);
        app.charCtx.save();
        app.charCtx.globalAlpha = a * 0.82;
        app.charCtx.fillStyle = hw.color;
        app.charCtx.beginPath();
        app.charCtx.ellipse(hw.x, hw.y, hw.r * 0.7, hw.r * 2.0, 0, 0, Math.PI * 2);
        app.charCtx.fill();
        app.charCtx.restore();
      }
    }

    if (!silhouetteOnly && app.ui.renderStyle === 'ink') {
      app.charCtx.setTransform(1, 0, 0, 1, 0, 0);
      app.charCtx.globalCompositeOperation = 'source-atop';
      app.charCtx.globalAlpha = 0.19;
      app.charCtx.fillStyle = app.toothPattern;
      app.charCtx.fillRect(0, 0, app.charCanvas.width, app.charCanvas.height);
      app.charCtx.globalCompositeOperation = 'source-over';
    }
    app.charCtx.restore();

    // 合成角色层 + 前景掠风芦苇 + 受击/见影/回气屏缘氛围 + 极简地名题款
    app.ctx.save();
    app.ctx.setTransform(1, 0, 0, 1, 0, 0);
    app.ctx.drawImage(app.charCanvas, 0, 0);
    app.ctx.setTransform(app.dpr, 0, 0, app.dpr, 0, 0);
    if (app.worldState.activeCave) {
      drawCaveLightingOverlay(app.ctx, app.worldState.activeCave, app.hero, app.worldFacts, app.camX, app.camY, effZoom, app.viewW, app.viewH, now * 0.001, silhouetteOnly);
    } else if (app.continent && !silhouetteOnly) {
      app.continent.renderPostOverlays(app.ctx, {
        overlookState: app.worldState.overlookState,
        hero: app.hero,
        viewW: app.viewW,
        viewH: app.viewH,
        time: now * 0.001,
        timeId: app.stage ? app.stage.timeId : 'dusk',
        renderMode: activeRenderMode,
      });
      // 崖边俯瞰极简诗意题款
      const ovNow = app.worldState.overlookState;
      if (!app.ui.onTitleScreen && ovNow && ovNow.overlookStrength > 0.35 && ovNow.overlookLabel) {
        app.ctx.save();
        app.ctx.globalAlpha = clamp((ovNow.overlookStrength - 0.35) * 1.6, 0, 0.92);
        app.ctx.font = '13.5px "Songti SC", "STSong", serif';
        app.ctx.textAlign = 'center';
        const tw = app.ctx.measureText(ovNow.overlookLabel).width + 34;
        app.ctx.fillStyle = 'rgba(20, 16, 12, 0.78)';
        app.ctx.strokeStyle = 'rgba(214, 174, 114, 0.38)';
        app.ctx.lineWidth = 1;
        app.ctx.beginPath(); app.ctx.roundRect(app.viewW * 0.5 - tw * 0.5, 22, tw, 28, 14); app.ctx.fill(); app.ctx.stroke();
        app.ctx.fillStyle = '#f0dbb2';
        app.ctx.fillText(ovNow.overlookLabel, app.viewW * 0.5, 40.5);
        app.ctx.restore();
      }
      // 极简情境 E 键交互浮标（降索/营火/门户/茶棚/悬赏/残锋）
      if (!app.ui.onTitleScreen && !app.modalState && !app.worldState.mapOpen && !app.hero.rappelRide) {
        const fProxy = buildFactsProxy(app.worldFacts);
        const rAct = findNearestRappelAction(app.hero, app.continent.rappelPosts, fProxy);
        const pCamp = app.continent.getNearestCampfire(app.hero);
        const pPort = app.continent.getNearestPortal(app.hero);
        const pTea = app.continent.getNearestTeaShed(app.hero);
        const pStory = app.continent.getNearestStorySpot(app.hero);
        const pScar = app.continent.getNearestBladeScar(app.hero);
        const pTrav = app.continent.getNearestTraveler(app.hero);
        let promptTxt = '';
        if (rAct) promptTxt = rAct.kind === 'locked_rappel' ? rAct.label : `E · ${rAct.label}`;
        else if (pScar) promptTxt = `E · ${pScar.label || '参悟残锋'}`;
        else if (pTrav) promptTxt = `E · ${pTrav.label || '交谈'}`;
        else if (pPort) promptTxt = `E · ${pPort.label}`;
        else if (pTea) promptTxt = `E · ${pTea.label}`;
        else if (pStory) promptTxt = `E · 查看「${pStory.title}」`;
        else if (pCamp) {
          const isLit = app.worldState.litCampfires.has(pCamp.id);
          promptTxt = isLit ? `E · 歇脚整备「${pCamp.label}」` : `E · 点亮「${pCamp.label}」`;
        }
        if (promptTxt) {
          app.ctx.save();
          app.ctx.font = 'bold 13px "Songti SC", "STSong", serif';
          app.ctx.textAlign = 'center';
          const tw = app.ctx.measureText(promptTxt).width + 32;
          app.ctx.fillStyle = 'rgba(20, 16, 12, 0.84)';
          app.ctx.strokeStyle = 'rgba(220, 176, 112, 0.55)';
          app.ctx.lineWidth = 1.1;
          app.ctx.beginPath(); app.ctx.roundRect(app.viewW * 0.5 - tw * 0.5, app.viewH - 102, tw, 30, 15); app.ctx.fill(); app.ctx.stroke();
          app.ctx.fillStyle = '#f8e6be';
          app.ctx.fillText(promptTxt, app.viewW * 0.5, app.viewH - 82.5);
          app.ctx.restore();
        }
      }
    }

    if (!silhouetteOnly) {
      const vig = app.ctx.createRadialGradient(app.viewW * 0.5, app.viewH * 0.5, app.viewW * 0.30, app.viewW * 0.5, app.viewH * 0.5, app.viewW * 0.74);
      vig.addColorStop(0, 'rgba(20, 14, 10, 0)');
      vig.addColorStop(1, `rgba(24, 18, 13, ${(0.22 + (app.fx.shadowSlow > 0 ? 0.24 : 0)).toFixed(2)})`);
      app.ctx.fillStyle = vig;
      app.ctx.fillRect(0, 0, app.viewW, app.viewH);

      // 主角受击赤墨屏缘脉冲（替代飘字 -18！）
      if (app.fx.hurtVignette > 0.01) {
        const hv = app.ctx.createRadialGradient(app.viewW * 0.5, app.viewH * 0.5, app.viewW * 0.24, app.viewW * 0.5, app.viewH * 0.5, app.viewW * 0.72);
        hv.addColorStop(0, 'rgba(160, 24, 18, 0)');
        hv.addColorStop(1, `rgba(155, 22, 16, ${(app.fx.hurtVignette * 0.48).toFixed(3)})`);
        app.ctx.fillStyle = hv;
        app.ctx.fillRect(0, 0, app.viewW, app.viewH);
      }
      // 见影闪避银青时空微晕
      if (app.fx.shadowSlow > 0.01) {
        const sv = app.ctx.createRadialGradient(app.viewW * 0.5, app.viewH * 0.5, app.viewW * 0.28, app.viewW * 0.5, app.viewH * 0.5, app.viewW * 0.74);
        sv.addColorStop(0, 'rgba(180, 210, 232, 0)');
        sv.addColorStop(1, `rgba(180, 212, 235, ${(Math.min(1, app.fx.shadowSlow * 3.5) * 0.22).toFixed(3)})`);
        app.ctx.fillStyle = sv;
        app.ctx.fillRect(0, 0, app.viewW, app.viewH);
      }
      // 饮酒回气暖翠微晕
      if (app.fx.healVignette > 0.01) {
        const gv = app.ctx.createRadialGradient(app.viewW * 0.5, app.viewH * 0.5, app.viewW * 0.30, app.viewW * 0.5, app.viewH * 0.5, app.viewW * 0.74);
        gv.addColorStop(0, 'rgba(164, 224, 152, 0)');
        gv.addColorStop(1, `rgba(152, 214, 138, ${(app.fx.healVignette * 0.22).toFixed(3)})`);
        app.ctx.fillStyle = gv;
        app.ctx.fillRect(0, 0, app.viewW, app.viewH);
      }
      if (app.gameSettings.hitFlash && app.fx.flashPulse > 0.01) {
        app.ctx.fillStyle = `rgba(255, 246, 224, ${(app.fx.flashPulse * 0.26).toFixed(3)})`;
        app.ctx.fillRect(0, 0, app.viewW, app.viewH);
      }
      if (app.gameSettings.hitFlash && app.fx.inkContrastFlash > 0.02) {
        app.ctx.fillStyle = `rgba(24, 16, 12, ${(app.fx.inkContrastFlash * 0.18).toFixed(3)})`;
        app.ctx.fillRect(0, 0, app.viewW, app.viewH);
      }
    }

    // 区域 / Boss 极简书法落款（仅开场、见 Boss、胜出三次出现，绝不在交手中弹提示）
    if (app.fx.titleTimer > 0 && !silhouetteOnly) {
      const ta = Math.min(1, app.fx.titleTimer * 1.4, (3.0 - Math.min(3.0, app.fx.titleTimer)) * 3 + 0.6);
      app.ctx.save();
      app.ctx.globalAlpha = clamp(ta, 0, 1);
      app.ctx.textAlign = 'center';
      app.ctx.font = 'bold 28px "Songti SC", "STSong", serif';
      app.ctx.strokeStyle = 'rgba(20, 15, 11, 0.85)';
      app.ctx.lineWidth = 4.2;
      app.ctx.strokeText(app.fx.titleMain, app.viewW * 0.5, app.viewH * 0.24);
      app.ctx.fillStyle = '#f8e6be';
      app.ctx.fillText(app.fx.titleMain, app.viewW * 0.5, app.viewH * 0.24);
      if (app.fx.titleSub) {
        app.ctx.font = '14px "Songti SC", "STSong", serif';
        app.ctx.lineWidth = 2.6;
        app.ctx.strokeText(app.fx.titleSub, app.viewW * 0.5, app.viewH * 0.24 + 28);
        app.ctx.fillStyle = '#e0c696';
        app.ctx.fillText(app.fx.titleSub, app.viewW * 0.5, app.viewH * 0.24 + 28);
      }
      app.ctx.restore();
    }

    // 引擎内水墨镜头演出黑边与落款（1.7~2.2s，随时可按 Space 跳过）
    if (app.cutsceneDir.active && !silhouetteOnly) {
      const cu = clamp(app.cutsceneDir.timer / app.cutsceneDir.duration, 0, 1);
      const env = Math.min(1, cu * 5.0, (1 - cu) * 5.0);
      const barH = Math.round(app.viewH * 0.105 * env);
      app.ctx.save();
      app.ctx.fillStyle = 'rgba(14, 10, 8, 0.94)';
      app.ctx.fillRect(0, 0, app.viewW, barH);
      app.ctx.fillRect(0, app.viewH - barH, app.viewW, barH);
      app.ctx.fillStyle = `rgba(216, 162, 74, ${(0.55 * env).toFixed(3)})`;
      app.ctx.fillRect(0, barH - 1.5, app.viewW, 1.5);
      app.ctx.fillRect(0, app.viewH - barH, app.viewW, 1.5);
      if (app.cutsceneDir.title) {
        app.ctx.globalAlpha = clamp(env, 0, 1);
        app.ctx.textAlign = 'center';
        app.ctx.font = 'bold 30px "Songti SC", "STSong", serif';
        app.ctx.strokeStyle = 'rgba(18, 12, 9, 0.9)';
        app.ctx.lineWidth = 4.4;
        app.ctx.strokeText(app.cutsceneDir.title, app.viewW * 0.5, app.viewH * 0.22);
        app.ctx.fillStyle = '#f8e6be';
        app.ctx.fillText(app.cutsceneDir.title, app.viewW * 0.5, app.viewH * 0.22);
        if (app.cutsceneDir.sub) {
          app.ctx.font = '14.5px "Songti SC", "STSong", serif';
          app.ctx.lineWidth = 2.6;
          app.ctx.strokeText(app.cutsceneDir.sub, app.viewW * 0.5, app.viewH * 0.22 + 30);
          app.ctx.fillStyle = '#e0c696';
          app.ctx.fillText(app.cutsceneDir.sub, app.viewW * 0.5, app.viewH * 0.22 + 30);
        }
      }
      if (barH > 24) {
        app.ctx.globalAlpha = 0.65 * env;
        app.ctx.textAlign = 'right';
        app.ctx.font = '11.5px "Songti SC", "STSong", serif';
        app.ctx.fillStyle = '#cbb38a';
        app.ctx.fillText('Space / Esc 跳过', app.viewW - 22, app.viewH - barH * 0.42);
      }
      app.ctx.restore();
    }

    // 宣纸淡墨切区过渡（0.28s：柔墨轻掩 -> 换域 -> 淡墨退散）
    if (app.worldState.transition) {
      const tr = app.worldState.transition;
      const u = clamp(tr.timer / tr.duration, 0, 1);
      const veilA = Math.sin(u * Math.PI);
      app.ctx.save();
      app.ctx.fillStyle = `rgba(26, 20, 15, ${(veilA * 0.92).toFixed(3)})`;
      app.ctx.fillRect(0, 0, app.viewW, app.viewH);
      app.ctx.restore();
    }

    // 按 Tab 展开 32,000 × 19,000 全大陆水墨舆图
    if (app.worldState.mapOpen) {
      drawInkWorldMapOverlay(app.ctx, app.viewW, app.viewH, {
        currentRegionId: app.worldState.currentRegion,
        visitedRegions: app.worldState.visitedRegions,
        hero: app.hero,
        stageBounds: app.curBounds(),
        bossDefeated: Boolean(app.globalStoryFlags && app.globalStoryFlags.bossDefeated),
        timeLabel: getTimePreset(app.stage).label,
        learnedScars: app.worldFacts.getLearnedScars(),
        earnedSeals: app.worldFacts.getEarnedSeals(),
        worldFacts: app.worldFacts,
        heroBuild: app.heroBuild,
        mapPage: app.worldState.mapPage,
        activeStampType: app.worldState.activeStampType,
        restPoints: REST_POINTS,
        continent: app.continent,
        litCampfires: app.worldState.litCampfires,
      });
    }
    app.ctx.restore();

    // 更新极简半透 HUD（含延迟掉血残影条，去除招式文字解说）
    if (hHpFill) hHpFill.style.width = `${(app.hero.hp / app.hero.maxHp) * 100}%`;
    if (hHpLag)  hHpLag.style.width  = `${(app.heroHpLag / app.hero.maxHp) * 100}%`;
    if (hPosFill) {
      const posRatio = clamp(app.hero.posture / Math.max(1, app.hero.maxPosture), 0, 1);
      hPosFill.style.width = `${posRatio * 100}%`;
      hPosFill.classList.toggle('danger', posRatio >= 0.72);
    }
    if (hStatusPillsEl) {
      const pills = [];
      if (app.hero.combat.drawReady) pills.push('<span class="status-pill">居合就绪</span>');
      if (app.hero.combat.riposteWindow > 0) pills.push('<span class="status-pill">反击窗</span>');
      if (app.hero.combat.emberTimer > 0) pills.push(`<span class="status-pill ember">燃锋 ${app.hero.combat.emberTimer.toFixed(1)}s</span>`);
      if (app.heroBuild && app.heroBuild.state.buffs.fireBladeTimer > 0) pills.push(`<span class="status-pill ember">赤硝刃 ${Math.ceil(app.heroBuild.state.buffs.fireBladeTimer)}s</span>`);
      if (app.heroBuild && app.heroBuild.state.buffs.calmTeaTimer > 0) pills.push(`<span class="status-pill">清心茶 ${Math.ceil(app.heroBuild.state.buffs.calmTeaTimer)}s</span>`);
      if ((app.hero.frostBladeTimer || 0) > 0) pills.push(`<span class="status-pill frost">寒霜刃 ${Math.ceil(app.hero.frostBladeTimer)}s</span>`);
      if (app.hero.posture / Math.max(1, app.hero.maxPosture) >= 0.72) pills.push('<span class="status-pill danger">架势危</span>');
      const nextHtml = pills.join('');
      if (hStatusPillsEl._lastHtml !== nextHtml) {
        hStatusPillsEl.innerHTML = nextHtml;
        hStatusPillsEl._lastHtml = nextHtml;
      }
    }
    if (hStamFill) {
      const stRatio = clamp((app.hero.stamina ?? 100) / Math.max(1, app.hero.maxStamina || 100), 0, 1);
      hStamFill.style.width = `${stRatio * 100}%`;
      hStamFill.classList.toggle('low', stRatio < 0.24);
    }
    if (hGourdEl) hGourdEl.textContent = `酒葫芦 ×${app.hero.gourds || 0}`;
    if (hThrowableEl) {
      const th = ensureThrowables();
      const spec = HIDDEN_WEAPONS[th.activeId] || HIDDEN_WEAPONS.pebble;
      const cntTxt = spec.maxAmmo === Infinity ? '∞' : `${th[spec.id] || 0}/${spec.maxAmmo}`;
      const nextText = `${spec.shortName} ${cntTxt} · C/G`;
      if (hThrowableEl._lastTxt !== nextText) {
        hThrowableEl.textContent = nextText;
        hThrowableEl._lastTxt = nextText;
      }
    }
    if (zoneTagEl) {
      if (app.worldState.activeCave) {
        zoneTagEl.textContent = `${app.worldState.activeCave.def.name} · 室内`;
      } else {
        const basin = resolveBasinAtPoint(app.hero.x, app.hero.y);
        const elev = Number.isFinite(app.hero.terrainZ) ? app.hero.terrainZ : 0;
        zoneTagEl.textContent = `${basin.name} · 海拔 L${elev.toFixed(1)} · ${getTimePreset(app.stage).label}`;
      }
    }
    if (bossHudEl) {
      const showBoss = Boolean(!app.worldState.activeCave && !app.ui.onTitleScreen && app.boss && app.boss.awake && app.boss.animState !== 'dead');
      bossHudEl.classList.toggle('visible', showBoss);
      if (showBoss) {
        if (eHpFill) eHpFill.style.width = `${(app.boss.hp / app.boss.maxHp) * 100}%`;
        if (eHpLag)  eHpLag.style.width  = `${(app.bossHpLag / app.boss.maxHp) * 100}%`;
        if (ePosFill) ePosFill.style.width = `${(app.boss.posture / app.boss.maxPosture) * 100}%`;
        if (bossNameEl) bossNameEl.textContent = app.boss.name || '镇抚司悍将 · 裴骁';
        if (eStateTag) {
          eStateTag.textContent = app.boss.archetype === 'chiwei'
            ? (app.boss.inShadowStealth ? '遁影潜猎' : app.boss.phase2 ? '血苇狂影' : '暗渠影主')
            : app.boss.archetype === 'shen'
              ? (app.boss.phase2 ? '断剑延墨' : '断碑剑宗')
              : app.boss.archetype === 'yantuo'
                ? (app.boss.phase2 ? '弃盾焚营' : '玄铁重壁')
                : app.boss.archetype === 'xiewujiu'
                  ? (app.boss.phase3 ? '血月镇狱' : app.boss.phase2 ? '玄墨惊锋' : '玄墨都督')
                  : (app.boss.phase2 ? '陌刀狂势' : '镇关悍将');
        }
      }
    }
    const frameMs = performance.now() - t0;
    if (fpsEl) fpsEl.textContent = `${Math.round(app.fpsSmooth)} FPS (${frameMs.toFixed(1)}ms)`;

    requestAnimationFrame(frame);
  }

  app.frame = frame;
  app.startLoop = () => {
    app.lastNow = performance.now();
    requestAnimationFrame(frame);
  };
}
