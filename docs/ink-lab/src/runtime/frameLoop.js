import { combatView, bossCameraWeight } from '../core/combatView.js';
import { STEP_MS, createCombatClock } from '../core/combatClock.js';
// 主渲染与实时更新循环（从 main.js 拆分）
import {
  drawClashSparksVfx,
  drawCutFlashVfx,
  drawEarthCleftCracks,
  drawImpactPlumeWave,
  drawInkDomainWaveRing,
  drawShenInkDomainScreenAtmosphere,
  drawShenInkDomainWorldLayer,
  drawYantuoScorchedEarthField,
  drawYantuoScorchedEarthRim,
  drawYantuoSiegeEmberAtmosphere,
  drawInkShockwaveRing,
  INK,
  INK_DOMAIN,
} from '../render/brushEngine.js';
import { clamp, lerp } from '../core/math.js';
import { CONTINUOUS_CLIFF_H, getActorTerrainZ, initActorHeight, isSameTerrainLayer, syncActorHeightMirrors } from '../physics/elevation.js';
import { canStepToPoint, moveActorOnHeightfield, sampleCliffOverlookState } from '../physics/heightMovement.js';
import { moveEnemySmartOnContinent } from '../physics/enemyNavigation.js';
import { findNearestRappelAction, startRappelRide, stepRappelRide } from '../physics/rappelSystem.js';
import { CLIFF_H, resolveBasinAtPoint } from '../terrain/continentSpec.js';
import { drawHorizonCompassBar } from '../terrain/skylineLayer.js';
import { buildFactsProxy } from '../world/continentWorld.js';
import { CAMPFIRE_DEFS, lightCampfire } from '../core/saveMemory.js';
import {
  alertEnemyToCombat,
  applyHitToEnemy,
  createFlameMinionRig,
  createSteppeWolfRig,
  drawEnemyGroundTelegraphs,
  drawGeneralInk,
  onEnemyAttackParried,
  setEnemyMurmur,
  triggerEnemySuspicion,
  updateGeneralRig,
} from '../combat/enemyRig.js';
import { drawSwordsmanInk, startCombatAction, updateSwordsmanRig } from '../combat/skeletonRig.js';
import { getHeroAttireSpec } from '../combat/heroBuild.js';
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
  getHeroThrowableMax,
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
import { drawCompendiumOverlay } from '../render/compendiumOverlay.js';
import {
  resolveCompendiumIdForEnemy,
  resolveCompendiumIdForProp,
  resolveCompendiumIdForWildlife,
} from '../core/compendiumCatalog.js';
import {
  clampActorToCave,
  collectSurfaceCaveDrawables,
  drawCaveBackdrop,
  drawCaveGroundAndProps,
  drawCaveInkWaves,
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
import { hasActiveCombat, inEnemyUpdateRange } from './combatProximity.js';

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
      const maxCap = getHeroThrowableMax(app.hero, nextId);
      const cntTxt = maxCap === Infinity ? '无限' : `${th[nextId] || 0}/${maxCap}`;
      app.showSaveToast(`切换暗器 · ${spec.name}（${cntTxt}）`, 1.8);
    }
  }

  function isLockCandidateValid(en, maxRange = 640) {
    if (!en || en.hiddenMigrated || en.animState === 'dead' || en.standDown || en.yielded || en.animState === 'mercy_kneel') return false;
    const dz = Math.abs((en.terrainZ || 0) - (app.hero.terrainZ || 0));
    if (dz > 1.15) return false;
    const d = Math.hypot(en.x - app.hero.x, (en.y - app.hero.y) * 1.15);
    return d <= maxRange;
  }

  function findLockCandidates(enemyList, maxRange = 560) {
    const out = [];
    const fx = Math.cos(app.hero.facing || 0);
    const fy = Math.sin(app.hero.facing || 0);
    for (let i = 0; i < enemyList.length; i++) {
      const en = enemyList[i];
      if (!isLockCandidateValid(en, maxRange)) continue;
      const dx = en.x - app.hero.x;
      const dy = en.y - app.hero.y;
      const dist = Math.hypot(dx, dy * 1.15);
      const dot = (dx * fx + dy * fy) / Math.max(1, Math.hypot(dx, dy));
      const score = (en.isBoss ? 220 : 0) + (en.alertState === 'combat' ? 120 : 0) + dot * 110 - dist * 0.45;
      out.push({ en, score, ang: Math.atan2(dy, dx) });
    }
    return out;
  }

  function processLockOnInputs(enemyList) {
    if (app.lockedTarget && !isLockCandidateValid(app.lockedTarget, 680)) {
      const prev = app.lockedTarget;
      app.lockedTarget = null;
      if (prev && prev.animState === 'dead') {
        const nextCands = findLockCandidates(enemyList, 420).filter((c) => c.en.alertState === 'combat' || c.en.isBoss);
        if (nextCands.length) {
          nextCands.sort((a, b) => b.score - a.score);
          app.lockedTarget = nextCands[0].en;
        }
      }
    }
    if (app.pendingLockToggle) {
      app.pendingLockToggle = false;
      if (app.lockedTarget) {
        app.lockedTarget = null;
      } else {
        const cands = findLockCandidates(enemyList, 560);
        if (cands.length) {
          cands.sort((a, b) => b.score - a.score);
          app.lockedTarget = cands[0].en;
          app.audio.play('relic_read');
        }
      }
    } else if (app.pendingLockCycle && app.lockedTarget) {
      app.pendingLockCycle = false;
      const cands = findLockCandidates(enemyList, 560);
      if (cands.length > 1) {
        cands.sort((a, b) => a.ang - b.ang);
        const curIdx = cands.findIndex((c) => c.en === app.lockedTarget);
        app.lockedTarget = cands[(curIdx + 1) % cands.length].en;
        app.audio.play('relic_read');
      }
    }
    app.pendingLockCycle = false;
  }

  function applyTouchSoftAim(enemyList) {
    if (!app.touchControls || !app.touchControls.isEnabled()) return;
    if (app.lockedTarget || app.ui.duelResult === 'lose') return;
    if (!app.pendingAttackPressed && !app.pendingGuardPressed && !app.pendingThrow) return;
    const cands = findLockCandidates(enemyList, 280);
    if (!cands.length) return;
    cands.sort((a, b) => b.score - a.score);
    const tgt = cands[0].en;
    const ang = Math.atan2(tgt.y - app.hero.y, tgt.x - app.hero.x);
    app.hero.facing = ang;
    app.hero.depthFacing = Math.sin(ang);
    if (Math.abs(Math.cos(ang)) > 0.14) app.hero.faceSign = Math.cos(ang) >= 0 ? 1 : -1;
  }

  function startScenicRest(vista) {
    if (!vista || !app.scenicRest || app.worldState.activeCave) return;
    app.scenicRest.active = true;
    app.scenicRest.vista = vista;
    app.scenicRest.elapsed = 0;
    app.lockedTarget = null;
    app.held.crouch = true;
    if (app.hero) {
      app.hero.scenicResting = true;
      app.hero.vx = 0;
      app.hero.vy = 0;
      const ang = Math.atan2(vista.lookDirY || 0, vista.lookDirX || 1);
      app.hero.facing = ang;
      app.hero.depthFacing = Math.sin(ang);
      if (Math.abs(Math.cos(ang)) > 0.14) app.hero.faceSign = Math.cos(ang) >= 0 ? 1 : -1;
    }
    if (vista.factKey && app.worldFacts) {
      const firstDiscover = app.worldFacts.set(vista.factKey, true);
      vista.discovered = true;
      if (firstDiscover) {
        if (app.heroBuild && app.heroBuild.state && app.heroBuild.state.seenVistaBeacons) {
          app.heroBuild.state.seenVistaBeacons.add(vista.id);
        }
        app.audio.play('campfire_rest');
        const tot = app.continent && app.continent.scenicVistas ? app.continent.scenicVistas.countDiscovered(app.worldFacts) : 1;
        app.showSaveToast(`江湖绝景 · 「${vista.name}」(${tot}/8)`, 3.2);
        app.persistWorldMemory?.();
      } else {
        app.audio.play('relic_read');
      }
    } else {
      app.audio.play('campfire_rest');
    }
  }
  function stopScenicRest() {
    if (!app.scenicRest || !app.scenicRest.active) return;
    app.scenicRest.active = false;
    app.held.crouch = false;
    if (app.hero) app.hero.scenicResting = false;
  }
  app.startScenicRest = startScenicRest;
  app.stopScenicRest = stopScenicRest;
  app.triggerGuidingWind = () => {
    if (!app.continent || !app.continent.wayfinder || app.worldState.activeCave || app.ui.onTitleScreen || app.modalState) return;
    const info = app.continent.wayfinder.triggerGuideWind(app.hero, {
      campfires: app.continent.campfires,
      litCampfires: app.worldState.litCampfires,
      strongholds: app.continent.strongholds,
      vistas: app.continent.scenicVistas ? app.continent.scenicVistas.vistas : [],
      wonders: app.continent.geologicalWonders ? app.continent.geologicalWonders.wonders : [],
      sanctuaries: app.continent.inkSanctuaries ? app.continent.inkSanctuaries.sanctuaries : [],
      worldFacts: app.worldFacts,
    }, { manual: true });
    if (info) {
      app.audio.play('reed_rustle');
      app.showSaveToast(`清风引路 · ${info.dirLabel}「${info.label}」(约 ${info.steps} 步)`, 2.8);
    }
  };

  function onQinDemonAegisBreak(qBoss) {
    app.audio.play('qin_aegis_shatter', { pan: app.audioPanAt(qBoss.x) });
    app.fx.hitstop = Math.max(app.fx.hitstop, 0.11);
    app.fx.shake = Math.max(app.fx.shake, 14);
    app.fx.impactFrame = 0.045;
    app.spawnShockwave(qBoss.x, qBoss.y - 36, { maxR: 155, color: '#8ae4ce', inkColor: INK.CHAR, heavy: true, duration: 0.45 });
    app.spawnInkFlicks(qBoss.x, qBoss.y - 36, 1, 22, '#8ae4ce', 1.3, 85);
  }
  function onQinDemonPhase2(qBoss) {
    app.audio.play('qin_guangling_sweep', { pan: app.audioPanAt(qBoss.x) });
    app.fx.shake = Math.max(app.fx.shake, 12);
    app.spawnShockwave(qBoss.x, qBoss.y - 42, { maxR: 168, color: '#78d8c4', inkColor: INK.CHAR, heavy: true, duration: 0.48 });
    app.showAreaTitle('广 陵 绝 响', '二境 · 御琴凌空', 2.3, { seal: '散' });
  }
  function onQinDemonDefeated(qBoss) {
    app.audio.play('guqin_chord', { pan: app.audioPanAt(qBoss.x) });
    app.fx.hitstop = 0.14;
    app.fx.shake = 14;
    app.fx.impactFrame = 0.055;
    app.spawnShockwave(qBoss.x, qBoss.y - 34, { maxR: 185, color: '#f2cc7c', inkColor: INK.CHAR, heavy: true, duration: 0.55 });
    app.spawnHealWisps(app.hero.x, app.hero.y - 28, 18);
    if (app.lockedTarget === qBoss) app.lockedTarget = null;
    if (app.bossRematch && app.bossRematch.active && app.bossRematch.bossKey === 'qinmo') {
      app.finishBossRematch?.({ won: true });
      return;
    }
    app.worldFacts.set('boss_qinmo_defeated', true);
    const firstClaim = app.worldFacts.set('reward_claimed_boss_qinmo', true);
    if (firstClaim) {
      app.heroBuild?.addIronShards(2);
      app.hero.maxHp = (app.hero.maxHp || 120) + 20;
      app.hero.hp = app.hero.maxHp;
      app.hero.maxStamina = (app.hero.maxStamina || 100) + 20;
      app.hero.stamina = app.hero.maxStamina;
      app.hero.gourds = Math.max(app.hero.gourds || 0, app.hero.maxGourds || 3);
      if (typeof app.startQinmoInheritanceRitual === 'function') {
        app.startQinmoInheritanceRitual(qBoss);
      } else {
        app.worldFacts.set('ability_shadow_blink', true);
        app.syncHeroSkillsFromFacts?.();
        app.showAreaTitle('逐 影 传 承', '', 2.2, { seal: '影' });
      }
    } else {
      app.hero.hp = app.hero.maxHp;
      app.showAreaTitle('弦 歌 既 歇', '', 1.9, { seal: '雅' });
    }
    app.persistWorldMemory?.();
  }
  app.startQinDemonDuel = ({ rematch = false } = {}) => {
    const qSys = app.continent && app.continent.qinDemonBoss;
    if (!qSys || app.worldState.activeCave) return;
    stopScenicRest();
    qSys.startDuel({
      hero: app.hero,
      rematch,
      onAwaken: (qBoss) => {
        app.boss = qBoss;
        app.bossHpLag = qBoss.hp;
        app.audio.play('qin_ambush_gliss', { pan: app.audioPanAt(qBoss.x) });
        app.spawnShockwave(qBoss.x, qBoss.y - 34, { maxR: 150, color: '#78d8c4', inkColor: INK.CHAR, heavy: true, duration: 0.45 });
        app.showAreaTitle('琴 魔 · 素 商', '十面埋伏 · 听竹辨影', 2.6, { seal: '琴' });
      },
    });
  };
  app.applyQinDemonHit = (dmg, posDmg, opts = {}) => {
    const qSys = app.continent && app.continent.qinDemonBoss;
    if (!qSys) return null;
    return qSys.applyDamageToBoss(dmg, posDmg, {
      ...opts,
      onAegisBreak: onQinDemonAegisBreak,
      onPhase2: onQinDemonPhase2,
      onDefeated: onQinDemonDefeated,
    });
  };

  function tryHeroThrowHiddenWeapon() {
    if (!app.pendingThrow || app.pebbleCd > 0 || app.hero.hp <= 0 || app.hero.combat.activeMove || app.ui.duelResult === 'lose') return;
    let aimAngle = null;
    if (app.lockedTarget && isLockCandidateValid(app.lockedTarget, 620)) {
      aimAngle = Math.atan2(app.lockedTarget.y - app.hero.y, app.lockedTarget.x - app.hero.x);
      app.hero.facing = aimAngle;
      app.hero.depthFacing = Math.sin(aimAngle);
      if (Math.abs(Math.cos(aimAngle)) > 0.14) app.hero.faceSign = Math.cos(aimAngle) >= 0 ? 1 : -1;
    }
    const res = throwHiddenWeapon(app.stage, app.hero, { aimAngle, onEffect: app.handleEffect });
    if (res.ok) {
      app.pebbleCd = res.cd || 0.55;
    } else if (res.reason === 'empty') {
      app.pebbleCd = 0.25;
      app.audio.play('guard_block');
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
    if (app.continent && app.continent.weather && !app.worldState.activeCave) {
      const wNow = app.continent.weather.getState();
      if ((wNow.stormIntensity || 0) >= 0.30) {
        app.continent.weather.addLightningRod(en.x, en.y, en);
      }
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
    if (!en || en.animState === 'dead') return;
    if (en.archetype === 'chiwei' && en.inShadowStealth) {
      en.inShadowStealth = false;
      en.shadowTimer = 0;
      en.hitFlash = 0.24;
      en.posture = Math.min(en.maxPosture, en.posture + 24);
      en.animState = 'staggered';
      en.staggerTimer = Math.max(en.staggerTimer || 0, 1.0);
      en.combat.activeMove = null;
      en.activeArc = null;
      app.handleEffect?.({ type: 'chiwei_revealed', x: en.x, y: en.y - 54 });
      return;
    }
    if (en.alertState === 'combat') return;
    triggerEnemySuspicion(en, pb.x, {
      onEffect: app.handleEffect,
      sourceY: pb.y,
      duration: 4.5,
      customLine: '谁丢的石子？！',
    });
  }
  const zoneTagEl = document.getElementById('zone-tag');
  const weatherSealEl = document.getElementById('weather-seal');
  const bossHudEl = document.getElementById('boss-hud');
  const bossNameEl = document.getElementById('boss-name-label');
  const eHpFill = document.getElementById('enemy-hp-fill');
  const eHpLag = document.getElementById('enemy-hp-lag');
  const ePosFill = document.getElementById('enemy-pos-fill');
  const eStateTag = document.getElementById('enemy-state-tag');
  const fpsEl = document.getElementById('fps-tag');


  let consecutiveFrameErrors = 0;
  let heartbeatAccum = 0;

  let lastRafNow = null;
  const clock = createCombatClock();

  function frame(now) {
    try {
      const target = app.perfProfile?.targetFps || 60;
      const elapsed = lastRafNow == null || now - lastRafNow > 250 ? STEP_MS : now - lastRafNow;
      lastRafNow = now;
      const tick = clock(elapsed, target);
      const fStart = performance.now();
      for (let i = 0; i < tick.steps; i++) {
        frameCore(app.lastNow + STEP_MS, fStart, tick.interval,
          tick.present && i === tick.steps - 1, tick.alpha);
      }
      if (tick.present) {
        const afterFrameMs = performance.now() - fStart;
        app.perfMonitor?.onAfterFrame?.(afterFrameMs, app._perfFrame);
        app.onAfterFrame?.(afterFrameMs, app._perfFrame);
        consecutiveFrameErrors = 0;
      }
      heartbeatAccum += tick.steps / 60;
      if (heartbeatAccum >= 12.0) {
        heartbeatAccum = 0;
        app.crashLogger?.recordHeartbeat();
      }
    } catch (err) {
      consecutiveFrameErrors += 1;
      app.crashLogger?.logError('FRAME_LOOP_ERROR', err, { consecutiveFrameErrors });
      if (consecutiveFrameErrors >= 6) {
        app.crashLogger?.recordHeartbeat();
        if (typeof app.openCrashDiagnosticModal === 'function') {
          app.openCrashDiagnosticModal(err);
        }
        return;
      }
    }
    requestAnimationFrame(frame);
  }

  function frameCore(now, fStartOuter = null, rafDeltaMs = STEP_MS, present = true, alpha = 1) {
    const tFrameStart = fStartOuter != null ? fStartOuter : performance.now();
    const rawDt = 1 / 60;
    app.lastNow = now;
    const prevX = app.camX, prevY = app.camY;
    if (present) {
      app._frameInterval = (app._frameInterval || STEP_MS) * .9 + rafDeltaMs * .1;
      app.fpsSmooth = 1000 / Math.max(1, app._frameInterval);
    }

    // 轮询标准手柄输入（菜单 / 标题封面 / 舆图 / 地面五键立回）
    const gp = app.gamepad.poll();
    if (gp.connected && (gp.navConfirm || gp.justAttackPressed || gp.justDash || gp.justInteract || gp.justPause)) {
      app.audio.unlock();
    }
    if (gp.connected) {
      if (app.cutsceneDir.active) {
        if (gp.navConfirm || gp.navCancel || gp.justPause) app.skipInkCutscene();
      } else if (app.startupIntro && app.startupIntro.isActive()) {
        if (gp.navConfirm || gp.navCancel || gp.justPause) {
          app.audio.unlock();
          app.startupIntro.skip();
        }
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
          app.audio.play('ui_move');
          app.renderTitleScreen();
        } else if (gp.navDown && n > 0) {
          app.titleState.selectedIdx = (app.titleState.selectedIdx + 1) % n;
          app.audio.play('ui_move');
          app.renderTitleScreen();
        } else if (gp.navConfirm && app.titleState.options[app.titleState.selectedIdx]) {
          app.audio.unlock();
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
          if (gp.justLockToggle) app.pendingLockToggle = true;
        }
      }
    }

    // 10s 宋元水墨开篇过场动画逐帧驱动
    if (app.startupIntro && app.startupIntro.isActive()) {
      app.startupIntro.update(rawDt);
    }
    document.body.classList.toggle('compendium-open', Boolean(app.compendium && app.compendium.open));
    if (present) app.touchControls?.syncVisualState?.();
    const tc = (app.touchControls && app.touchControls.isEnabled()) ? app.touchControls.getState() : null;

    // 初始化主菜单动态暮沙丹霞孤台远景（右侧构图留白，实景俯瞰 56,000 × 35,000 连续水墨大陆）
    if (app.ui.onTitleScreen) {
      app.stage.time = (app.stage.time || 0) + rawDt;
      if (app.continent) app.continent.updateMist(rawDt * 0.65);
      const baseZ = app.hero ? (app.hero.terrainZ || 2.0) : 2.0;
      const baseX = app.hero ? app.hero.x + 150 : 10200;
      const baseY = app.hero ? app.hero.y - baseZ * CLIFF_H + 26 : 9650 - 2.0 * CLIFF_H;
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
    const activeCaveBoss = app.worldState.activeCave
      ? (app.worldState.activeCave.enemies || []).find((e) => e && e.isBoss && e.awake && e.animState !== 'dead' && !e.yielded && !e.standDown)
      : null;
    const musicBoss = activeCaveBoss || (!app.worldState.activeCave ? app.boss : null);
    const activeBossMusic = Boolean(
      !app.ui.onTitleScreen
      && musicBoss && musicBoss.awake && musicBoss.animState !== 'dead' && !musicBoss.yielded && !musicBoss.standDown
      && app.ui.duelResult !== 'lose' && app.hero && app.hero.hp > 0,
    );
    const inAnyCombat = !app.worldState.activeCave && hasActiveCombat(app);
    const curRegId = app.worldState && app.worldState.currentRegion;
    const exploreBiome = app.worldState.activeCave
      ? (app.worldState.activeCave.def.space || 'cave')
      : app.continent && curRegId
        ? ((curRegId === 'north_snow' || curRegId === 'ne_transition')
            ? 'frost_cliff'
            : curRegId === 'citadel'
              ? 'citadel'
              : (curRegId === 'rainforest' || curRegId === 'marsh_pass')
                ? 'rainforest'
                : curRegId === 'grassland'
                  ? 'grassland'
                  : (curRegId === 'south_river' || curRegId === 'sw_transition')
                    ? 'south_riverbed'
                    : 'post_main')
        : (app.stage && (app.stage.activeBiome || (app.stage.regionDef && app.stage.regionDef.terrain))) || 'post_main';
    app.audio.updateBossMusic(rawDt, {
      active: activeBossMusic,
      phase: musicBoss ? (musicBoss.phase3 ? 3 : musicBoss.phase2 ? 2 : 1) : 1,
      style: musicBoss && musicBoss.isQinDemon
        ? 'qin_demon'
        : musicBoss && musicBoss.archetype === 'chiwei'
          ? 'chiwei'
          : musicBoss && musicBoss.archetype === 'shen'
            ? 'shen'
            : musicBoss && musicBoss.archetype === 'yantuo'
              ? 'yantuo'
              : musicBoss && musicBoss.archetype === 'liuqinglan'
                ? 'liuqinglan'
                : musicBoss && musicBoss.archetype === 'chile_windlord'
                  ? 'chile_windlord'
                  : musicBoss && musicBoss.archetype === 'thunder_lord'
                    ? 'thunder_lord'
                    : musicBoss && musicBoss.archetype === 'xiewujiu'
                      ? 'xiewujiu'
                      : (musicBoss && musicBoss.archetype === 'general' ? 'pei_xiao' : 'drum'),
      paused: Boolean(app.ui.paused || app.ui.onTitleScreen || app.modalState || app.worldState.mapOpen || (app.compendium && app.compendium.open) || document.hidden),
    });
    const introActiveNow = Boolean(app.startupIntro && app.startupIntro.isActive());
    app.audio.updateExplorationMusic(rawDt, {
      biome: exploreBiome,
      inCombat: inAnyCombat || activeBossMusic,
      paused: Boolean(app.ui.paused || introActiveNow || app.modalState || app.worldState.mapOpen || (app.compendium && app.compendium.open) || document.hidden),
      titleMode: Boolean(app.ui.onTitleScreen && !introActiveNow),
    });
    if (app.cutsceneDir.active) {
      app.cutsceneDir.timer += rawDt;
      if (typeof app.cutsceneDir.onTick === 'function') {
        app.cutsceneDir.onTick(app.cutsceneDir.timer, app.cutsceneDir.duration, rawDt);
      }
      const rem = app.cutsceneDir.duration - app.cutsceneDir.timer;
      let camGoalX = app.cutsceneDir.targetX;
      let camGoalY = app.cutsceneDir.targetY;
      let spd = app.cutsceneDir.panSpeed || 4.2;
      if (app.cutsceneDir.returnToHero && rem <= 0.58 && app.hero) {
        const heroSy = app.hero.y - (app.hero.terrainZ || 0) * CLIFF_H;
        camGoalX = app.hero.x + Math.cos(app.hero.facing || 0) * 36;
        camGoalY = heroSy - 18 + Math.sin(app.hero.facing || 0) * 24;
        spd = 5.4;
      }
      app.camX = lerp(app.camX, camGoalX, Math.min(1, rawDt * spd));
      app.camY = lerp(app.camY, camGoalY, Math.min(1, rawDt * spd));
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

    if (app.canvas && app.canvas.clientWidth > 1 && app.canvas.clientHeight > 1) {
      if (Math.abs(app.canvas.clientWidth - app.viewW) >= 2 || Math.abs(app.canvas.clientHeight - app.viewH) >= 2) {
        app.resize?.();
      }
    }
    const slowMult = app.fx.shadowSlow > 0 ? 0.34 : 1.0;
    const dt = (app.ui.paused || app.ui.onTitleScreen || app.cutsceneDir.active || Boolean(app.modalState) || app.worldState.mapOpen || (app.compendium && app.compendium.open) || Boolean(app.worldState.transition) || app.fx.hitstop > 0)
      ? 0 : rawDt * app.ui.timeScale * slowMult;

    if (typeof document.hasFocus === 'function' && !document.hasFocus()) app.clearAllHeld();

    // 以 ~12 Hz 平滑同步地貌卷积混响与风沙/流水/篝火常驻声场（暂停、打开舆图或切后台自动静默淡出）
    app.ambienceTimer -= rawDt;
    if (app.ambienceTimer <= 0) {
      app.ambienceTimer = 0.08;
      app.syncSpatialAudio(false);
    }

    // 推进能力传承流光、逐影瞬移残痕与竹海试炼状态（过场期间仍按 rawDt 60FPS 流畅演进！）
    app.updateAbilityInheritance?.(rawDt, dt);
    if (app.worldState.activeCave) {
      const cStep = dt > 0 ? dt : (app.cutsceneDir?.active && !app.ui.paused ? rawDt : 0);
      if (cStep > 0) {
        const cr = app.worldState.activeCave;
        for (let i = (cr.ripples || []).length - 1; i >= 0; i--) {
          cr.ripples[i].life -= cStep;
          if (cr.ripples[i].life <= 0) cr.ripples.splice(i, 1);
        }
        for (let i = (cr.sonarPulses || []).length - 1; i >= 0; i--) {
          cr.sonarPulses[i].life -= cStep;
          if (cr.sonarPulses[i].life <= 0) cr.sonarPulses.splice(i, 1);
        }
        for (let i = (cr.inkSplashes || []).length - 1; i >= 0; i--) {
          cr.inkSplashes[i].life -= cStep;
          if (cr.inkSplashes[i].life <= 0) cr.inkSplashes.splice(i, 1);
        }
      }
    }

    // 镜头演出期间仍推进瞬态水墨粒子与尘烟（让吊桥砸落尘雾、铁链火花流畅播放！）
    const vfxDt = dt > 0 ? dt : (app.cutsceneDir.active && !app.ui.paused ? rawDt : 0);
    if (vfxDt > 0) {
      for (let i = app.fx.cracks.length - 1; i >= 0; i--) { app.fx.cracks[i].life -= vfxDt; if (app.fx.cracks[i].life <= 0) app.fx.cracks.splice(i, 1); }
      for (let i = app.fx.plumes.length - 1; i >= 0; i--) { app.fx.plumes[i].elapsed += vfxDt; if (app.fx.plumes[i].elapsed >= app.fx.plumes[i].duration) app.fx.plumes.splice(i, 1); }
      for (let i = app.fx.clashes.length - 1; i >= 0; i--) { app.fx.clashes[i].elapsed += vfxDt; if (app.fx.clashes[i].elapsed >= app.fx.clashes[i].duration) app.fx.clashes.splice(i, 1); }
      for (let i = app.fx.cutFlashes.length - 1; i >= 0; i--) { app.fx.cutFlashes[i].elapsed += vfxDt; if (app.fx.cutFlashes[i].elapsed >= app.fx.cutFlashes[i].duration) app.fx.cutFlashes.splice(i, 1); }
      for (let i = app.fx.shockwaves.length - 1; i >= 0; i--) { app.fx.shockwaves[i].elapsed += vfxDt; if (app.fx.shockwaves[i].elapsed >= app.fx.shockwaves[i].duration) app.fx.shockwaves.splice(i, 1); }
      for (let i = app.fx.healWisps.length - 1; i >= 0; i--) {
        const hw = app.fx.healWisps[i];
        hw.life -= vfxDt;
        hw.x += (hw.vx || 0) * vfxDt;
        hw.y += (hw.vy || 0) * vfxDt;
        if (hw.life <= 0 || !Number.isFinite(hw.x) || !Number.isFinite(hw.y) || !Number.isFinite(hw.r)) {
          app.fx.healWisps.splice(i, 1);
        }
      }
      for (let i = app.fx.inkFlicks.length - 1; i >= 0; i--) {
        const pt = app.fx.inkFlicks[i];
        pt.life -= vfxDt;
        pt.x += (pt.vx || 0) * vfxDt;
        pt.y += (pt.vy || 0) * vfxDt;
        pt.vy = (pt.vy || 0) + 580 * vfxDt;
        pt.vx = (pt.vx || 0) * Math.pow(0.22, vfxDt);
        if (pt.life <= 0 || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) {
          app.fx.inkFlicks.splice(i, 1);
        }
      }
      for (let i = app.fx.shards.length - 1; i >= 0; i--) {
        const sh = app.fx.shards[i];
        sh.life -= vfxDt;
        sh.x += (sh.vx || 0) * vfxDt;
        sh.y += (sh.vy || 0) * vfxDt;
        sh.vy = (sh.vy || 0) + 980 * vfxDt;
        sh.rot = (sh.rot || 0) + (sh.vrot || 0) * vfxDt;
        if (Number.isFinite(sh.groundY) && sh.y > sh.groundY) { sh.y = sh.groundY; sh.vy *= -0.32; sh.vx *= 0.62; sh.vrot *= 0.5; }
        if (sh.life <= 0 || !Number.isFinite(sh.x) || !Number.isFinite(sh.y)) {
          app.fx.shards.splice(i, 1);
        }
      }
      for (let i = app.fx.dustPuffs.length - 1; i >= 0; i--) {
        const pf = app.fx.dustPuffs[i];
        pf.life -= vfxDt;
        pf.vx = (pf.vx || 0);
        pf.vy = (pf.vy || 0);
        pf.x += pf.vx * vfxDt;
        pf.y += pf.vy * vfxDt;
        pf.vx *= Math.pow(0.18, vfxDt);
        pf.vy *= Math.pow(0.30, vfxDt);
        pf.r = (pf.r || 0) + (pf.grow || 0) * vfxDt;
        if (pf.life <= 0 || !Number.isFinite(pf.x) || !Number.isFinite(pf.y) || !Number.isFinite(pf.r) || pf.r <= 0.5) {
          app.fx.dustPuffs.splice(i, 1);
        }
      }
    }

    if (dt > 0) {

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
        if (app.pendingShadowBlink) {
          app.pendingShadowBlink = false;
          app.tryHeroShadowBlink?.(moveXIn, moveYIn);
        }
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
          const inCaveCombat = hasActiveCombat(app);
          if (nearCave) {
            if (nearCave.kind === 'portal') {
              app.requestExitCave(nearCave.ref);
            } else if (nearCave.kind === 'whistle_relic') {
              const wr = nearCave.ref;
              wr.collected = true;
              app.worldFacts.set('skill_shadow_sense', true);
              app.syncHeroSkillsFromFacts?.();
              app.persistWorldMemory?.();
              app.audio.play('whistle_pulse');
              app.fx.flashPulse = Math.max(app.fx.flashPulse, 0.24);
              app.fx.healVignette = Math.max(app.fx.healVignette, 0.40);
              caveRt.sonarPulses = caveRt.sonarPulses || [];
              caveRt.sonarPulses.push(
                { x: app.hero.x, y: app.hero.y - 24, maxR: 720, life: 1.55, maxLife: 1.55 },
                { x: app.hero.x, y: app.hero.y - 24, maxR: 540, life: 1.15, maxLife: 1.15 },
              );
              app.spawnShockwave(app.hero.x, app.hero.y - 32, { maxR: 135, color: '#94f2de', inkColor: INK.CHAR, heavy: true, duration: 0.42 });
              app.showAreaTitle('听 风 潜 影', '', 2.3, { seal: '听' });
            } else if (nearCave.kind === 'canal_brazier') {
              const br = nearCave.ref;
              br.lit = true;
              app.audio.play('brazier_relight', { pan: app.audioPanAt(br.x) });
              app.fx.flashPulse = Math.max(app.fx.flashPulse, 0.20);
              app.fx.shake = Math.max(app.fx.shake, 5.5);
              app.spawnShockwave(br.x, br.y - 16, { maxR: 145, color: '#ffae48', inkColor: INK.CHAR, heavy: false, duration: 0.36 });
              app.spawnInkFlicks(br.x, br.y - 18, 1, 14, '#ffbe55', 1.05, 58);
              for (const cen of caveEnemies) {
                if (cen && cen.archetype === 'chiwei' && cen.inShadowStealth && Math.hypot(cen.x - br.x, cen.y - br.y) <= 175) {
                  cen.inShadowStealth = false;
                  cen.shadowTimer = 0;
                  cen.hitFlash = 0.24;
                  cen.posture = Math.min(cen.maxPosture, cen.posture + 32);
                  cen.animState = 'staggered';
                  cen.staggerTimer = Math.max(cen.staggerTimer || 0, 1.35);
                  cen.combat.activeMove = null;
                  cen.activeArc = null;
                  app.handleEffect?.({ type: 'chiwei_revealed', x: cen.x, y: cen.y - 58 });
                }
              }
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
                  app.showAreaTitle('绝 学 初 悟 · 轻 功 见 影', tc ? '已解锁「掠」瞬移闪避 · 获玄铁碎锋 ×1' : '已解锁 Space 瞬移闪避 · 获玄铁碎锋 ×1', 3.4);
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
                app.showSaveToast(`古剑魄 · ${cnt}/${getTotalSwordSoulDefs()}`, 2.8);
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
        const moveXIn = app.ui.duelResult === 'lose' ? 0 : clamp(((app.held.right ? 1 : 0) - (app.held.left ? 1 : 0)) + (gp.connected ? gp.moveX : 0) + (tc ? tc.moveX : 0), -1, 1);
        const moveYIn = app.ui.duelResult === 'lose' ? 0 : clamp(((app.held.down ? 1 : 0) - (app.held.up ? 1 : 0)) + (gp.connected ? gp.moveY : 0) + (tc ? tc.moveY : 0), -1, 1);
        const cb = caveRt.bounds;
        if (app.heroBuild) app.heroBuild.tickBuffs(dt, app.hero);
        processLockOnInputs(caveEnemies);
        applyTouchSoftAim(caveEnemies);
        updateSwordsmanRig(app.hero, dt, {
          moveX: moveXIn,
          moveY: moveYIn,
          wantRun: app.held.shift || (gp.connected && gp.wantRun) || Boolean(tc && tc.wantRun),
          wantCrouch: app.ui.duelResult !== 'lose' && (app.held.crouch || (gp.connected && app.gpCrouchToggled) || Boolean(tc && tc.crouchToggled)),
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
          lockedTarget: app.lockedTarget,
          onEffect: app.handleEffect,
        });
        clampActorToCave(caveRt, app.hero, app.worldFacts);
        // 暗渠浅水道主角涉水轻波 + 持有「无灯竹哨」时下蹲 (Z) 定期散发听风声纳脉冲！
        if (caveRt.def.waterChannel) {
          const wc = caveRt.def.waterChannel;
          const inCh = app.hero.y >= wc.y1 && app.hero.y <= wc.y2;
          app.hero.inWater = inCh;
          app._caveHeroRippleCd = Math.max(0, (app._caveHeroRippleCd || 0) - dt);
          if (inCh && Math.hypot(app.hero.vx || 0, app.hero.vy || 0) > 25 && app._caveHeroRippleCd <= 0) {
            app._caveHeroRippleCd = app.hero.crouching ? 0.45 : 0.24;
            caveRt.ripples?.push({ x: app.hero.x, y: app.hero.y + 2, maxR: app.hero.crouching ? 28 : 42, life: 0.72, maxLife: 0.72, bright: false });
          }
        }
        app._whistleSonarCd = Math.max(0, (app._whistleSonarCd || 0) - dt);
        if (app.hero.crouching && app.hero.skills && app.hero.skills.shadowSense && app._whistleSonarCd <= 0) {
          app._whistleSonarCd = 4.6;
          caveRt.sonarPulses?.push({ x: app.hero.x, y: app.hero.y - 24, maxR: 560, life: 1.35, maxLife: 1.35 });
          app.audio.play('whistle_pulse');
        }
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
            stage: caveRt,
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
          if (en.isBoss && en.awake && en.alertState === 'combat' && en.animState !== 'dead' && app.fx.titleTimer > 0 && !app.cutsceneDir?.active) {
            if (!en._clearedEntryTitle) {
              en._clearedEntryTitle = true;
              app.fx.titleTimer = 0;
            }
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
        if (app.stage && app.stage.hazardStrikes && app.stage.hazardStrikes.length) {
          for (let hi = app.stage.hazardStrikes.length - 1; hi >= 0; hi--) {
            const hz = app.stage.hazardStrikes[hi];
            hz.timer -= dt;
            if (hz.timer <= 0) {
              app.stage.hazardStrikes.splice(hi, 1);
              app.handleEffect?.({
                type: 'hazard_strike_detonate',
                x: hz.x, y: hz.y,
                radius: hz.radius,
                slashLen: hz.slashLen || null,
                dmg: hz.dmg,
                postureDmg: hz.postureDmg,
                style: hz.style,
                angle: hz.angle,
              });
            }
          }
        }
        if (caveRt.inkWaves && caveRt.inkWaves.length) {
          for (let wi = caveRt.inkWaves.length - 1; wi >= 0; wi--) {
            const wv = caveRt.inkWaves[wi];
            wv.life -= dt;
            wv.x += wv.vx * dt;
            wv.y += wv.vy * dt;
            if (wv.life <= 0 || wv.x < cb.x1 - 40 || wv.x > cb.x2 + 40 || wv.y < cb.y1 - 40 || wv.y > cb.y2 + 40) {
              caveRt.inkWaves.splice(wi, 1);
              continue;
            }
            if (wv.team === 'enemy' && app.hero.hp > 0) {
              const dH = Math.hypot(wv.x - app.hero.x, (wv.y - (app.hero.y - 26)) * 1.15);
              if (dH <= 46) {
                if (app.hero.combat && app.hero.combat.parryWindow > 0) {
                  wv.team = 'hero';
                  const tgt = wv.owner && wv.owner.animState !== 'dead' ? wv.owner : null;
                  const ang = tgt ? Math.atan2(tgt.y - 24 - wv.y, tgt.x - wv.x) : (wv.angle + Math.PI);
                  wv.vx = Math.cos(ang) * 620;
                  wv.vy = Math.sin(ang) * 620;
                  wv.angle = ang;
                  wv.life = 1.2;
                  app.hero.combat.parryWindow = 0;
                  app.hero.combat.riposteWindow = 0.92;
                  app.audio.play('parry_perfect', { pan: app.audioPanAt(wv.x) });
                  app.fx.hitstop = Math.max(app.fx.hitstop, 0.08);
                  app.fx.shake = Math.max(app.fx.shake, 10);
                  app.spawnClash(wv.x, wv.y, { duration: 0.34, perfect: true });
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
                if (app.hero.animState === 'guard') {
                  app.hero.posture = Math.min(app.hero.maxPosture, app.hero.posture + 16);
                  app.audio.play('guard_block', { pan: app.audioPanAt(wv.x) });
                  caveRt.inkWaves.splice(wi, 1);
                  continue;
                }
                app.hero.hp = Math.max(0, app.hero.hp - (wv.dmg || 16));
                app.hero.hitFlash = 0.22;
                app.hero.iframes = 0.38;
                app.fx.hurtVignette = Math.max(app.fx.hurtVignette, 0.55);
                caveRt.inkWaves.splice(wi, 1);
                if (app.hero.hp <= 0) app.onHeroDefeated(wv.vx >= 0 ? 1 : -1);
                else startCombatAction(app.hero, 'hurt_recoil', { onEffect: app.handleEffect });
              }
            } else if (wv.team === 'hero') {
              for (const cen of caveEnemies) {
                if (!cen || cen.animState === 'dead') continue;
                if (Math.hypot(wv.x - cen.x, (wv.y - (cen.y - 26)) * 1.15) <= 48) {
                  applyHitToEnemy(cen, app.hero, { dmg: 24, postureDmg: 38, heavy: true, guardBreak: true }, {
                    onEffect: app.handleEffect,
                    mercyEligible: cen.archetype === 'chiwei',
                  });
                  caveRt.inkWaves.splice(wi, 1);
                  break;
                }
              }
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
              mercyEligible: en.archetype === 'chiwei' || en.archetype === 'shen' || en.archetype === 'yantuo' || (en.archetype === 'liuqinglan' || en.archetype === 'chile_windlord' || en.archetype === 'thunder_lord'),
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
            if (app.hero.combat.parryWindow > 0 && !eMove.unblockable) {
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
            } else if (app.hero.animState === 'guard' && !eMove.unblockable) {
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
        // 刀锋打火重燃熄灭的暗渠铁灯盆（无需停战按 E，挥刀擦过即可燃火破隐！）
        if (hActive && app.hero.combat.hitTargets && !app.hero.combat.hitTargets.has('cave_brazier_spark')) {
          const spX = app.hero.x + Math.cos(app.hero.facing) * 64;
          const spY = app.hero.y + Math.sin(app.hero.facing) * 52;
          for (const pr of (caveRt.props || [])) {
            if (pr.type !== 'canal_brazier' || pr.lit) continue;
            if (Math.hypot(pr.x - spX, pr.y - spY) <= 78) {
              app.hero.combat.hitTargets.add('cave_brazier_spark');
              pr.lit = true;
              app.audio.play('brazier_relight', { pan: app.audioPanAt(pr.x) });
              app.fx.flashPulse = Math.max(app.fx.flashPulse, 0.18);
              app.fx.shake = Math.max(app.fx.shake, 5.5);
              app.spawnShockwave(pr.x, pr.y - 16, { maxR: 145, color: '#ffae48', inkColor: INK.CHAR, heavy: false, duration: 0.36 });
              app.spawnInkFlicks(pr.x, pr.y - 18, app.hero.faceSign, 14, '#ffbe55', 1.05, 58);
              for (const cen of caveEnemies) {
                if (cen && cen.archetype === 'chiwei' && cen.inShadowStealth && Math.hypot(cen.x - pr.x, cen.y - pr.y) <= 175) {
                  cen.inShadowStealth = false;
                  cen.shadowTimer = 0;
                  cen.hitFlash = 0.24;
                  cen.posture = Math.min(cen.maxPosture, cen.posture + 32);
                  cen.animState = 'staggered';
                  cen.staggerTimer = Math.max(cen.staggerTimer || 0, 1.35);
                  cen.combat.activeMove = null;
                  cen.activeArc = null;
                  app.handleEffect?.({ type: 'chiwei_revealed', x: cen.x, y: cen.y - 58 });
                }
              }
              break;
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
      const inReedNow = continent
        ? continent.isActorInReedCover(app.hero.x, app.hero.y)
        : isActorInReedCover(app.stage, app.hero.x, app.hero.y);
      app.hero.inStealthCover = inSmokeNow || inReedNow;
      app.hero.inCoverShadow = continent
        ? continent.isActorInCoverShadow(app.hero.x, app.hero.y)
        : false;
      if (inReedNow && !app.prevInReedCover && app.hero.hp > 0) {
        app.audio.play('reed_rustle', { pan: 0 });
      }
      app.prevInReedCover = inReedNow;
      app.prevInCover = app.hero.inStealthCover;

      // G / 1-3 切换暗器；C 键投掷飞石 / 玄铁飞镖 / 墨烟丸
      processWeaponSwitchInputs();
      tryHeroThrowHiddenWeapon();

      // Q 键饮烈酒葫芦回血（进入 0.58s 启塞畅饮动作：可缓步走位，中段回血，遇险可闪避/架刀打断！）
      if (app.pendingDrink && app.hero.hp > 0 && app.hero.hp < app.hero.maxHp && (app.hero.gourds || 0) > 0 && !app.hero.combat.activeMove && app.hero.dashTimer <= 0 && !app.hero.combat.charging && app.ui.duelResult !== 'lose') {
        startCombatAction(app.hero, 'drink_gourd', { onEffect: app.handleEffect });
      }

      // E / J 情境交互：0) 区域首领单膝待决；1) E 破势处决；2) E 高台天降暗杀；3) E 拐角/烟雾/背刺伏杀；4) 世界物件交互
      const hx0 = app.hero.x;
      const hy0 = app.hero.y;
      let mercyTarget = null;
      let staggeredTarget = null;
      for (let i = 0; i < app.enemies.length; i++) {
        const en = app.enemies[i];
        if (en.plungeVulnerable) en.plungeVulnerable = false;
        if (en.hiddenMigrated) continue;
        const dx = en.x - hx0;
        const dy = en.y - hy0;
        if (dx > 200 || dx < -200 || dy > 160 || dy < -160) continue;
        if (!mercyTarget && en.animState === 'mercy_kneel' && isSameTerrainLayer(en, app.hero)) {
          const d2 = dx * dx + (dy * 1.4) * (dy * 1.4);
          if (d2 <= 190 * 190) mercyTarget = en;
        } else if (!staggeredTarget && en.animState === 'staggered' && isSameTerrainLayer(en, app.hero)) {
          const d2 = dx * dx + (dy * 1.4) * (dy * 1.4);
          if (d2 <= 178 * 178) staggeredTarget = en;
        }
      }
      if (mercyTarget) staggeredTarget = null;
      const canPromptFinisher = !app.hero.rappelRide && !app.hero.plungeLeap && !app.hero.combat.activeMove && app.hero.hp > 0 && app.ui.duelResult !== 'lose';

      // 高台天降暗杀锁定：主角高于目标 >= 0.38 层、水平距 <= 235 px 且无全高障碍/山脊遮挡！
      let plungeTarget = null;
      if (canPromptFinisher && !mercyTarget && !staggeredTarget) {
        const hz = app.hero.terrainZ || 0;
        let bestD = 235;
        for (let i = 0; i < app.enemies.length; i++) {
          const en = app.enemies[i];
          if (en.hiddenMigrated || en.animState === 'dead' || en.animState === 'mercy_kneel' || en.standDown || en.yielded) continue;
          const dx = en.x - hx0;
          const dy = en.y - hy0;
          if (dx > 240 || dx < -240 || dy > 200 || dy < -200) continue;
          const dz = hz - (en.terrainZ || 0);
          if (dz < 0.38) continue;
          const d = Math.sqrt(dx * dx + (dy * 1.25) * (dy * 1.25));
          if (d > 235) continue;
          if (continent && typeof continent.checkLineOfSight === 'function') {
            const pLos = continent.checkLineOfSight(hx0, hy0, hz, en.x, en.y, en.terrainZ || 0, { targetCrouching: false });
            if (pLos.blocked) continue;
          }
          en.plungeVulnerable = true;
          if (d < bestD) { bestD = d; plungeTarget = en; }
        }
      }

      let stealthTarget = null;
      if (!mercyTarget && !staggeredTarget && !plungeTarget) {
        for (let i = 0; i < app.enemies.length; i++) {
          const en = app.enemies[i];
          if (!en.hiddenMigrated && en.stealthVulnerable && en.alertState !== 'combat' && en.animState !== 'dead' && isSameTerrainLayer(en, app.hero)) {
            stealthTarget = en;
            break;
          }
        }
      }

      if (mercyTarget && !app.hero.combat.activeMove && app.pendingInteract && app.ui.duelResult !== 'lose') {
        app.pendingInteract = false;
        if (mercyTarget.archetype === 'yantuo') app.onYantuoDefeated({ spared: true, bossRig: mercyTarget });
        else if (mercyTarget.archetype === 'shen') app.onShenDefeated({ spared: true, bossRig: mercyTarget });
        else if (mercyTarget.archetype === 'chiwei') app.onChiweiDefeated({ spared: true, bossRig: mercyTarget });
        else if (mercyTarget.archetype === 'liuqinglan') app.onLiuqinglanDefeated({ spared: true, bossRig: mercyTarget });
        else if (mercyTarget.archetype === 'chile_windlord') app.onChileWindlordDefeated({ spared: true, bossRig: mercyTarget });
        else if (mercyTarget.archetype === 'thunder_lord') app.onThunderLordDefeated({ spared: true, bossRig: mercyTarget });
        else app.onBossDefeated({ spared: true });
      } else if (mercyTarget && !app.hero.combat.activeMove && app.pendingAttackPressed && app.ui.duelResult !== 'lose') {
        app.pendingAttackPressed = false;
        if ((mercyTarget.mercyLockTimer || 0) <= 0) {
          const cb0 = app.curBounds();
          const dirToE = mercyTarget.x >= app.hero.x ? 1 : -1;
          const candX = clamp(mercyTarget.x - dirToE * 74, cb0.x1, cb0.x2);
          const candY = mercyTarget.y;
          const altX = clamp(mercyTarget.x + dirToE * 74, cb0.x1, cb0.x2);
          if (!heightCache || canStepToPoint(app.hero.terrainZ || 0, candX, candY, { heightCache, facts: factsProxy }).ok) {
            app.hero.x = candX; app.hero.y = candY; app.hero.faceSign = dirToE;
          } else if (canStepToPoint(app.hero.terrainZ || 0, altX, candY, { heightCache, facts: factsProxy }).ok) {
            app.hero.x = altX; app.hero.y = candY; app.hero.faceSign = -dirToE;
          } else {
            app.hero.faceSign = dirToE;
          }
          startCombatAction(app.hero, 'execute_finisher', { onEffect: app.handleEffect });
        }
      } else if (staggeredTarget && !app.hero.combat.activeMove && app.pendingInteract && app.ui.duelResult !== 'lose') {
        app.pendingInteract = false;
        const cb0 = app.curBounds();
        const dirToE = staggeredTarget.x >= app.hero.x ? 1 : -1;
        const candX = clamp(staggeredTarget.x - dirToE * 74, cb0.x1, cb0.x2);
        const candY = staggeredTarget.y;
        const altX = clamp(staggeredTarget.x + dirToE * 74, cb0.x1, cb0.x2);
        if (!heightCache || canStepToPoint(app.hero.terrainZ || 0, candX, candY, { heightCache, facts: factsProxy }).ok) {
          app.hero.x = candX; app.hero.y = candY; app.hero.faceSign = dirToE;
        } else if (canStepToPoint(app.hero.terrainZ || 0, altX, candY, { heightCache, facts: factsProxy }).ok) {
          app.hero.x = altX; app.hero.y = candY; app.hero.faceSign = -dirToE;
        } else {
          app.hero.faceSign = dirToE;
        }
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
        app.held.crouch = false;
        app.gpCrouchToggled = false;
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
        app.held.crouch = false;
        app.gpCrouchToggled = false;
        const sCandX = clamp(stealthTarget.x - dirToE * 62, cb0.x1, cb0.x2);
        const sCandY = stealthTarget.y;
        const sAltX = clamp(stealthTarget.x + dirToE * 62, cb0.x1, cb0.x2);
        if (!heightCache || canStepToPoint(app.hero.terrainZ || 0, sCandX, sCandY, { heightCache, facts: factsProxy }).ok) {
          app.hero.x = sCandX; app.hero.y = sCandY; app.hero.faceSign = dirToE;
        } else if (canStepToPoint(app.hero.terrainZ || 0, sAltX, sCandY, { heightCache, facts: factsProxy }).ok) {
          app.hero.x = sAltX; app.hero.y = sCandY; app.hero.faceSign = -dirToE;
        } else {
          app.hero.faceSign = dirToE;
        }
        app.hero.facing = app.hero.faceSign >= 0 ? 0 : Math.PI;
        if (heightCache) {
          app.hero.terrainZ = heightCache.sampleWalkableZ(app.hero.x, app.hero.y, factsProxy);
          syncActorHeightMirrors(app.hero, CONTINUOUS_CLIFF_H);
          app.hero.elevVisual = app.hero.z;
        }
        app.hero.iframes = Math.max(app.hero.iframes, 0.46);
        app.audio.play('stealth_strike', { pan: app.audioPanAt(stealthTarget.x) });
        startCombatAction(app.hero, 'stealth_assassinate', { onEffect: app.handleEffect });
      } else if (
        app.pendingInteract && app.ui.duelResult !== 'lose' && !app.hero.combat.activeMove
        && continent && continent.qinDemonBoss && continent.qinDemonBoss.boss.awake
        && continent.qinDemonBoss.boss.animState === 'staggered'
        && Math.hypot(app.hero.x - continent.qinDemonBoss.boss.x, app.hero.y - continent.qinDemonBoss.boss.y) <= 138
      ) {
        app.pendingInteract = false;
        const qB = continent.qinDemonBoss.boss;
        app.hero.faceSign = qB.x >= app.hero.x ? 1 : -1;
        app.hero.facing = Math.atan2(qB.y - app.hero.y, qB.x - app.hero.x);
        startCombatAction(app.hero, 'execute_finisher', { onEffect: app.handleEffect });
        app.audio.play('execution', { pan: app.audioPanAt(qB.x) });
        app.fx.hitstop = 0.12; app.fx.shake = 14; app.fx.impactFrame = 0.05;
        app.spawnCutFlash(qB.x, qB.y - 38, app.hero.faceSign, { heavy: true, execution: true, color: '#78e4cc' });
        app.applyQinDemonHit(82, 0, { aegisDmg: 0, isExecution: true });
      } else if (app.pendingInteract && app.ui.duelResult !== 'lose' && !app.hero.rappelRide && !app.hero.plungeLeap) {
        const inCombatNow = hasActiveCombat(app);
        const rappelAct = continent ? findNearestRappelAction(app.hero, continent.rappelPosts, factsProxy) : null;
        const bladeScarSpot = continent ? continent.getNearestBladeScar(app.hero) : getNearestBladeScar(app.stage, app.hero);
        const travelerSpot = continent ? continent.getNearestTraveler(app.hero) : getNearestTravelerNpc(app.stage, app.hero, app.worldFacts);
        const refugeeSpot = continent && continent.refugeeEvents
          ? continent.refugeeEvents.getNearestInteractable(app.hero, app.worldFacts, 112)
          : null;
        const vistaSpot = !inCombatNow && continent && continent.scenicVistas
          ? continent.scenicVistas.getNearestVista(app.hero, 112)
          : null;
        const sanctuarySpot = !inCombatNow && continent && continent.inkSanctuaries
          ? continent.inkSanctuaries.getNearestInteractable(app.hero, 118)
          : null;
        const yieldedBossSpot = !inCombatNow ? app.enemies.find((e) =>
          e.isBoss && (e.yielded || e.standDown) && e.animState !== 'dead'
          && Math.hypot(app.hero.x - e.x, (app.hero.y - e.y) * 1.35) <= 135,
        ) : null;
        const portalSpot = !inCombatNow && continent ? continent.getNearestPortal(app.hero) : null;
        const teaShedSpot = continent ? continent.getNearestTeaShed(app.hero) : null;
        const storySpot = continent ? continent.getNearestStorySpot(app.hero) : getNearestStorySpot(app.stage, app.hero);
        const campSpot = continent ? continent.getNearestCampfire(app.hero) : null;
        const heroAttireForWf = app.hero.attireSpec || getHeroAttireSpec(app.hero.attireId);
        const waterfallAct = !inCombatNow && continent && typeof continent.getNearestWaterfallAction === 'function'
          ? continent.getNearestWaterfallAction(app.hero, heroAttireForWf)
          : null;
        const watchBeaconSpot = continent && typeof continent.getNearestWatchBeacon === 'function'
          ? continent.getNearestWatchBeacon(app.hero, app.mapFog)
          : null;
        const attireShrineSpot = continent && typeof continent.getNearestAttireShrine === 'function'
          ? continent.getNearestAttireShrine(app.hero, app.worldFacts)
          : null;
        const rackSpot = !inCombatNow && continent ? continent.getNearestWeaponRack(app.hero) : null;

        if (app.scenicRest && app.scenicRest.active) {
          stopScenicRest();
        } else if (rappelAct) {
          if (rappelAct.kind === 'locked_rappel') {
            app.showSaveToast(rappelAct.label, 2.8);
          } else {
            app.audio.play('dash');
            startRappelRide(app.hero, rappelAct.post, rappelAct.kind === 'rappel_down');
          }
        } else if (waterfallAct && (waterfallAct.kind === 'waterfall_dive' || waterfallAct.kind === 'waterfall_ascend')) {
          const wf = waterfallAct.passage;
          const goingDown = waterfallAct.kind === 'waterfall_dive';
          const fromZ = heightCache ? heightCache.sampleZ(app.hero.x, app.hero.y) : (goingDown ? 0 : -1.0);
          const toX = goingDown ? wf.poolSafeX : wf.lipSafeX;
          const toY = goingDown ? wf.poolSafeY : wf.lipSafeY;
          const toZ = heightCache ? heightCache.sampleZ(toX, toY) : (goingDown ? -1.0 : 0.0);
          app.hero.waterfallRide = {
            passage: wf,
            goingDown,
            from: { x: app.hero.x, y: app.hero.y, z: fromZ },
            to: { x: toX, y: toY, z: toZ },
            t: 0,
            dur: goingDown ? 1.35 : 1.48,
          };
          app.audio.play('oasis_spring');
          app.audio.play('dash');
          app.spawnShockwave(app.hero.x, app.hero.y - 12, { maxR: 118, color: '#68e2d0', heavy: true, duration: 0.44 });
        } else if (watchBeaconSpot) {
          if (app.mapFog) app.mapFog.lightBeacon(watchBeaconSpot.id);
          if (watchBeaconSpot.factKey) app.worldFacts.set(watchBeaconSpot.factKey, true);
          app.audio.play('parry_perfect');
          app.audio.play('fire_ignite', { pan: app.audioPanAt(watchBeaconSpot.x) });
          app.fx.flashPulse = Math.max(app.fx.flashPulse, 0.22);
          app.fx.shake = Math.max(app.fx.shake, 7.5);
          app.spawnShockwave(watchBeaconSpot.x, watchBeaconSpot.y - 96, { maxR: 168, color: '#f2ca78', heavy: true, duration: 0.56 });
          app.spawnEmberSparks?.(watchBeaconSpot.x, watchBeaconSpot.y - 104, 18, { speedScale: 1.1, upwardBias: 95, hot: true });
          // 仅落极简 4 字朱印，绝不弹任何攻略或教学 Toast！
          app.showAreaTitle('望 烽 开 图', '', 2.4, { seal: '望' });
          app.persistWorldMemory?.();
        } else if (attireShrineSpot) {
          const sp = getHeroAttireSpec(attireShrineSpot.attireId);
          app.worldFacts.set(attireShrineSpot.factKey, true);
          if (app.heroBuild) {
            app.heroBuild.unlockAttire(sp.id, { autoEquip: true });
            app.heroBuild.applyStatsToHero(app.hero);
          }
          app.audio.play('parry_perfect');
          app.fx.flashPulse = Math.max(app.fx.flashPulse, 0.24);
          const swCol = attireShrineSpot.theme === 'frost' ? '#9ce8ff' : (attireShrineSpot.theme === 'wind' ? '#f0ca72' : '#5bd2ba');
          app.spawnShockwave(attireShrineSpot.x, attireShrineSpot.y - 28, { maxR: 112, color: swCol, heavy: true, duration: 0.42 });
          app.spawnHealWisps(app.hero.x, app.hero.y - 36, 16);
          // 仅落极简 4 字朱印，绝不弹任何攻略或说教式文字提示！
          app.showAreaTitle(sp.titleSpaced, '', 2.3, { seal: sp.seal });
          app.persistWorldMemory?.();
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
                app.showAreaTitle('绝 学 初 悟 · 崩 山 蓄 力', tc ? '已解锁长按「斩」崩山斩 · 获玄铁碎锋 ×1' : '已解锁长按 J 崩山斩 · 获玄铁碎锋 ×1', 3.2);
              } else {
                app.showSaveToast(`已悟残锋 · ${scar.name}`, 3.0);
              }
            }
            app.showLore({ kind: 'blade_scar', ref: bladeScarSpot, x: bladeScarSpot.x, y: bladeScarSpot.y, title: scar.title, lines: scar.lines });
          }
        } else if (refugeeSpot) {
          refugeeSpot.helped = true;
          app.worldFacts.set(refugeeSpot.factKey, true);
          refugeeSpot.murmur = { text: refugeeSpot.thanksLine, life: 4.4, maxLife: 4.4 };
          const rw = refugeeSpot.reward || {};
          if (rw.material && app.heroBuild) app.heroBuild.addMaterial(rw.material, rw.qty || 1);
          if (rw.darts) refillHeroThrowables(app.hero, { full: false, darts: rw.darts, smokes: 0 });
          if (rw.gourd) app.hero.gourds = Math.min(app.hero.maxGourds || 3, (app.hero.gourds || 0) + rw.gourd);
          app.audio.play('shrine_solve');
          app.spawnShockwave(refugeeSpot.x, refugeeSpot.y - 18, {
            maxR: 92, color: '#f2cc7c', heavy: false, duration: 0.36,
          });
          app.showSaveToast(`已施援手「${refugeeSpot.title}」· 获 ${rw.text || '谢礼'}`, 3.2);
          app.persistWorldMemory?.();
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
        } else if (sanctuarySpot) {
          if (sanctuarySpot.kind === 'oasis_spring' || sanctuarySpot.id === 'sanctuary_crescent_oasis') {
            const nowSec = performance.now() * 0.001;
            app.audio.play('oasis_spring');
            app.hero.hp = Math.min(app.hero.maxHp, app.hero.hp + 45);
            app.hero.posture = 0;
            app.fx.healVignette = Math.max(app.fx.healVignette, 0.52);
            app.spawnHealWisps(app.hero.x, app.hero.y - 28, 16);
            app.spawnShockwave(sanctuarySpot.interactX, sanctuarySpot.interactY - 12, { maxR: 112, color: '#78d8c4', heavy: false, squashY: 0.46, duration: 0.42 });
            const oRef = continent.inkSanctuaries.oasis;
            if (!oRef.lastDrinkT || nowSec - oRef.lastDrinkT >= 45) {
              oRef.lastDrinkT = nowSec;
              app.hero.gourds = Math.min(app.hero.maxGourds || 3, (app.hero.gourds || 0) + 1);
              app.showSaveToast('掬饮月牙清泉 · 气血 +45 · 酒葫芦 +1', 2.8);
            } else {
              app.showSaveToast('掬饮月牙清泉 · 涤尘稳架，气血微复', 2.4);
            }
          } else if (sanctuarySpot.kind === 'oasis_fish' && sanctuarySpot.fishRef) {
            const f = sanctuarySpot.fishRef;
            f.caughtCooldown = 28;
            f.jumpZ = 1.0;
            f.jumpVz = 148;
            f.fleeTimer = 2.0;
            app.audio.play('oasis_spring');
            app.hero.hp = Math.min(app.hero.maxHp, app.hero.hp + 35);
            app.hero.stamina = app.hero.maxStamina || 100;
            app.hero.oasisLightStepTimer = 45;
            app.fx.healVignette = Math.max(app.fx.healVignette, 0.45);
            app.spawnShockwave(f.x, f.y, { maxR: 96, color: '#f4c872', heavy: false, squashY: 0.46, duration: 0.40 });
            app.spawnHealWisps(app.hero.x, app.hero.y - 26, 12);
            app.worldFacts.set('oasis_fish_caught', true);
            app.showSaveToast('抄水戏锦鲤 · 气血 +35 · 得「碧泉轻身」45秒！', 3.0);
          } else if (sanctuarySpot.kind === 'oasis_lotus' && sanctuarySpot.lotusRef) {
            const nowSec = performance.now() * 0.001;
            sanctuarySpot.lotusRef.pickedUntil = nowSec + 60;
            app.audio.play('oasis_spring');
            app.hero.gourds = Math.min(app.hero.maxGourds || 3, (app.hero.gourds || 0) + 1);
            app.hero.posture = 0;
            app.hero.hp = Math.min(app.hero.maxHp, app.hero.hp + 25);
            app.spawnShockwave(sanctuarySpot.interactX, sanctuarySpot.interactY, { maxR: 88, color: '#f8d8d0', heavy: false, squashY: 0.46, duration: 0.38 });
            app.showSaveToast('采得月牙白莲 · 酒葫芦 +1 · 架势清零', 2.8);
          } else if (sanctuarySpot.kind === 'oasis_pier') {
            app.audio.play('oasis_spring');
            startScenicRest({
              id: sanctuarySpot.id,
              name: '大漠月牙绿洲 · 临水观鱼',
              x: sanctuarySpot.interactX,
              y: sanctuarySpot.interactY,
              lookDirX: 0.08,
              lookDirY: 0.96,
              verse: sanctuarySpot.verse,
            });
          } else {
            const qBoss = continent.qinDemonBoss ? continent.qinDemonBoss.boss : null;
            const alreadyWon = Boolean((qBoss && qBoss.defeated) || app.worldFacts.has('boss_qinmo_defeated'));
            app.openMemoryModal({
              title: '高山流水 · 竹海听琴台',
              desc: alreadyWon
                ? '琴魔素商已收弦相敬，竹海清风徐来。\n可再邀素商对琴切磋，亦可独抚七弦古琴小憩观景。'
                : '白衣琴魔素商盘坐水榭案前，七弦微鸣。\n她以护体琴罡御敌——完美弹反水墨音刃可将其原路弹回破罡！',
              selectedIdx: 0,
              options: [
                {
                  label: alreadyWon ? '再邀「琴魔 · 素商」对琴切磋' : '试琴问道 · 挑战「琴魔 · 素商」',
                  action: () => {
                    app.closeMemoryModal();
                    app.startQinDemonDuel({ rematch: alreadyWon });
                  },
                },
                {
                  label: '抚七弦古琴 · 听水入画小憩',
                  action: () => {
                    app.closeMemoryModal();
                    app.audio.play('guqin_chord');
                    continent.inkSanctuaries.triggerQinRipple(sanctuarySpot.interactX, sanctuarySpot.interactY);
                    app.hero.hp = Math.min(app.hero.maxHp, app.hero.hp + 30);
                    app.hero.posture = 0;
                    startScenicRest({
                      id: 'scenic_bamboo_qin',
                      name: '高山流水 · 竹海听琴台',
                      x: sanctuarySpot.interactX,
                      y: sanctuarySpot.interactY,
                      lookDirX: -0.78,
                      lookDirY: -0.62,
                      verse: sanctuarySpot.verse,
                    });
                  },
                },
                { label: '暂且离去', action: () => app.closeMemoryModal() },
              ],
              onCancel: () => app.closeMemoryModal(),
            });
          }
        } else if (vistaSpot) {
          startScenicRest(vistaSpot);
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
            const dblRack = Boolean(app.heroBuild && app.heroBuild.state && app.heroBuild.state.rackDoubleRefill);
        const added = refillHeroThrowables(app.hero, { full: false, darts: dblRack ? 6 : 3, smokes: dblRack ? 2 : 1 });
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
      const lockPool = (continent && continent.qinDemonBoss && continent.qinDemonBoss.boss.awake)
        ? [...app.enemies, continent.qinDemonBoss.boss]
        : app.enemies;
      processLockOnInputs(lockPool);
      if (app.heroBuild) app.heroBuild.tickBuffs(dt, app.hero);
      const curWeatherState = continent && continent.weather ? continent.weather.getState() : null;
      if (continent && continent.weather) {
        continent.weather.update(dt, {
          hero: app.hero,
          enemies: app.enemies,
          props: continent.props,
          camX: app.camX,
          camY: app.camY,
          viewW: app.viewW,
          viewH: app.viewH,
          zoom: app._lastEffZoom || app.ui.zoom * (app.viewScale || 1),
          inCave: false,
          paused: Boolean(app.ui.paused || app.modalState || app.worldState.mapOpen),
          onThunderAudio: (kind, opts = {}) => {
            const pan = Number.isFinite(opts.x) ? app.audioPanAt(opts.x) : (opts.pan || 0);
            app.audio.play(kind, { pan });
            if (kind === 'thunder_crack') {
              app.fx.shake = Math.max(app.fx.shake, 8.5);
            }
          },
          onLightningStrike: (st) => {
            app.spawnShockwave(st.x, st.y - 16, { maxR: 138, color: '#cfe4ff', inkColor: INK.CHAR, heavy: true, squashY: 0.48, duration: 0.42 });
            app.spawnInkFlicks(st.x, st.y - 24, 1, 18, '#cfe4ff', 1.25, 95);
            if (continent.decals) {
              continent.decals.addBattleDecal('scorch', st.x, st.y, { radius: 52, maxLife: 26 });
            }
            // 1) 劈碎高处完整石柱并震晕邻近敌兵
            if (st.targetProp && st.targetProp.type === 'pillar' && (st.targetProp.hp == null || st.targetProp.hp > 0)) {
              st.targetProp.hp = 0;
              app.audio.play('pillar_collapse', { pan: app.audioPanAt(st.x) });
            }
            // 2) 金属引雷破盾 + 范围雷击麻痹！
            let shatteredShield = false;
            for (const en of app.enemies) {
              if (!en || en.hiddenMigrated || en.animState === 'dead' || en.standDown || en.yielded || en.animState === 'mercy_kneel') continue;
              const d = Math.hypot(en.x - st.x, (en.y - st.y) * 1.25);
              if (d <= 120) {
                if (en.archetype === 'shieldman' && en.shieldIntact) {
                  en.shieldIntact = false;
                  shatteredShield = true;
                  app.audio.play('shield_shatter', { pan: app.audioPanAt(en.x) });
                } else if (en.archetype === 'monolith' && en.steleIntact) {
                  en.steleIntact = false;
                  shatteredShield = true;
                  app.audio.play('stele_shatter', { pan: app.audioPanAt(en.x) });
                } else if (en.archetype === 'yantuo' && en.shieldIntact) {
                  en.shieldIntact = false;
                  shatteredShield = true;
                  app.audio.play('shield_shatter', { pan: app.audioPanAt(en.x) });
                }
                en.stunTimer = Math.max(en.stunTimer || 0, en.isBoss ? 1.3 : 2.2);
                en.lightningRodTimer = 0;
                applyHitToEnemy(en, { x: st.x, y: st.y, facing: 0, faceSign: 1, combat: {}, inscriptions: {} }, {
                  dmg: en.isBoss ? 34 : 48,
                  postureDmg: 76,
                  heavy: true,
                  guardBreak: true,
                }, {
                  onEffect: app.handleEffect,
                  mercyEligible: (en.archetype === 'general' && app.worldFacts.hasTruthLead()) || en.archetype === 'yantuo' || en.archetype === 'chiwei' || en.archetype === 'shen',
                });
              }
            }
            if (shatteredShield) {
              app.spawnShockwave(st.x, st.y - 24, { maxR: 128, color: '#c4dcff', heavy: true, duration: 0.36 });
            }
            // 3) 落雷引燃邻近油坛/油池 & 辟雷玄羽衣化学响应
            for (const pr of app.stage.props || []) {
              if (pr.type === 'oil_jar' && pr.intact && Math.hypot(pr.x - st.x, pr.y - st.y) <= 105) {
                pr.intact = false;
                igniteFireAt(app.stage, pr.x, pr.y, 96, app.enemies, { onEffect: app.handleEffect, onHazardHit: app.applyHazardHit });
              }
            }
            if (continent.thunderBiome && app.stage && Array.isArray(app.stage.props)) {
              continent.thunderBiome.triggerConductorNear(app.stage.props, app.enemies, st.x, st.y, 118, { onEffect: app.handleEffect, fromLightning: true });
            }
            if (app.hero && app.hero.hp > 0 && Math.hypot(app.hero.x - st.x, (app.hero.y - st.y) * 1.25) <= 84) {
              const attire = app.hero.attireSpec || null;
              const hasRobe = Boolean(attire && (attire.id === 'attire_thunder_robe' || attire.parryLightningEnchant));
              const dmgMult = (attire && typeof attire.lightningDmgMult === 'number') ? attire.lightningDmgMult : 1.0;
              if (hasRobe && app.hero.combat && app.hero.combat.parryWindow > 0) {
                app.hero.combat.parryWindow = 0;
                app.hero.combat.riposteWindow = 1.10;
                app.hero.iframes = Math.max(app.hero.iframes || 0, 0.42);
                app.hero.thunderBladeTimer = Math.max(app.hero.thunderBladeTimer || 0, 8.0);
                app.handleEffect?.({ type: 'thunder_parry_enchant', x: app.hero.x, y: app.hero.y - 46, faceSign: app.hero.faceSign || 1 });
              } else if ((app.hero.iframes || 0) <= 0) {
                const lDmg = Math.max(4, Math.round(25 * dmgMult));
                app.hero.hp = Math.max(1, app.hero.hp - lDmg);
                app.hero.hitFlash = 0.22;
                app.hero.iframes = 0.36;
                if (hasRobe && dmgMult < 0.99) {
                  app.handleEffect?.({ type: 'thunder_robe_mitigate', x: app.hero.x, y: app.hero.y - 38 });
                }
              }
            }
          },
        });
      }
      if (continent && typeof continent.updateHazards === 'function') {
        continent.updateHazards(dt, {
          hero: app.hero,
          enemies: app.enemies,
          stage: app.stage,
        });
      }
      const terrainPhysics = continent
        ? continent.getTerrainPhysicsAt(app.hero.x, app.hero.y, {
            inCoverShadow: Boolean(app.hero.inCoverShadow),
            litCampfires: app.worldState.litCampfires,
          })
        : getTerrainPhysicsAt(app.stage, app.hero.x, app.hero.y, getActorTerrainZ(app.hero));
      app.hero.inDarkZone = Boolean(terrainPhysics && terrainPhysics.inDarkZone);
      app.lastTerrainPhysics = terrainPhysics;
      // 暖火驱寒光环：雨雪天靠近已亮营火或火盆时加速稳架回气
      if (terrainPhysics && terrainPhysics.nearWarmth && app.hero.hp > 0 && app.ui.duelResult !== 'lose') {
        app.hero.posture = Math.max(0, (app.hero.posture || 0) - 18 * dt);
        app.hero.stamina = Math.min(app.hero.maxStamina || 100, (app.hero.stamina || 0) + 14 * dt);
      }
      const moveXIn = app.ui.duelResult === 'lose' ? 0 : clamp(((app.held.right ? 1 : 0) - (app.held.left ? 1 : 0)) + (gp.connected ? gp.moveX : 0) + (tc ? tc.moveX : 0), -1, 1);
      const moveYIn = app.ui.duelResult === 'lose' ? 0 : clamp(((app.held.down ? 1 : 0) - (app.held.up ? 1 : 0)) + (gp.connected ? gp.moveY : 0) + (tc ? tc.moveY : 0), -1, 1);
      // 静坐入画：任意移动、闪避、出招或受惊进入战斗立刻平滑起身恢复操控
      if (app.scenicRest) {
        if (app.scenicRest.active) {
          const wantsWake = Math.hypot(moveXIn, moveYIn) > 0.15
            || app.pendingDash || app.pendingAttackPressed || app.pendingGuardPressed
            || app.held.shift || app.modalState || app.worldState.mapOpen
            || hasActiveCombat(app, 420);
          if (wantsWake) {
            stopScenicRest();
          } else {
            app.scenicRest.elapsed += dt;
            app.scenicRest.blend = lerp(app.scenicRest.blend, 1, Math.min(1, dt * 2.6));
            if (app.hero && app.hero.hp > 0) {
              app.hero.hp = Math.min(app.hero.maxHp, app.hero.hp + 6 * dt);
              app.hero.posture = Math.max(0, (app.hero.posture || 0) - 24 * dt);
            }
          }
        } else if (app.scenicRest.blend > 0.001) {
          app.scenicRest.blend = lerp(app.scenicRest.blend, 0, Math.min(1, dt * 4.5));
          if (app.scenicRest.blend < 0.01) app.scenicRest.blend = 0;
        }
      }

      if (app.hero.waterfallRide && heightCache) {
        const wr = app.hero.waterfallRide;
        wr.t += dt / wr.dur;
        const u = clamp(wr.t, 0, 1);
        const ease = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
        const archAir = Math.sin(u * Math.PI) * (wr.goingDown ? 64 : 88);
        const curX = lerp(wr.from.x, wr.to.x, ease);
        const curY = lerp(wr.from.y, wr.to.y, ease);
        const curZ = lerp(wr.from.z, wr.to.z, ease);
        app.hero.x = curX;
        app.hero.y = curY;
        app.hero.vx = 0;
        app.hero.vy = 0;
        app.hero.facing = wr.goingDown ? Math.PI * 0.5 : -Math.PI * 0.5;
        app.hero.depthFacing = wr.goingDown ? 1 : -1;
        app.hero.terrainZ = curZ;
        app.hero.airZ = archAir;
        syncActorHeightMirrors(app.hero, CONTINUOUS_CLIFF_H);
        app.hero.elevVisual = app.hero.z;

        // 蛟龙戏水青碧飞沫尾迹（纯视觉物理表现，零文字提示！）
        app._wfFoamCd = (app._wfFoamCd || 0) - dt;
        if (app._wfFoamCd <= 0) {
          app._wfFoamCd = 0.05;
          const hSy = app.hero.y - app.hero.elevVisual;
          for (let k = 0; k < 3; k++) {
            const maxL = 0.35 + Math.random() * 0.25;
            app.fx.healWisps.push({
              x: app.hero.x + (Math.random() - 0.5) * 34,
              y: hSy - 10 + (Math.random() - 0.5) * 20,
              vx: (Math.random() - 0.5) * 48,
              vy: wr.goingDown ? -(32 + Math.random() * 48) : (26 + Math.random() * 44),
              r: 3.0 + Math.random() * 2.8,
              color: k === 0 ? '#eefaff' : '#6ae0cc',
              life: maxL,
              maxLife: maxL,
            });
          }
          if (app.fx.healWisps.length > 64) app.fx.healWisps.splice(0, app.fx.healWisps.length - 64);
        }

        if (u >= 1) {
          const landZ = heightCache.sampleZ(wr.to.x, wr.to.y);
          app.hero.x = wr.to.x;
          app.hero.y = wr.to.y;
          initActorHeight(app.hero, landZ, 0, CONTINUOUS_CLIFF_H);
          app.hero.lastSafeX = wr.to.x;
          app.hero.lastSafeY = wr.to.y;
          app.hero.waterfallRide = null;
          app.hero._waterfallTraversals = (app.hero._waterfallTraversals || 0) + 1;
          app.audio.play('oasis_spring');
          app.fx.shake = Math.max(app.fx.shake, 7.0);
          app.spawnShockwave(app.hero.x, app.hero.y - 8, { maxR: 135, color: '#78e6d6', heavy: true, duration: 0.48 });
          if (wr.goingDown) {
            app.showAreaTitle(wr.passage.destRegionName, wr.passage.destSubTitle, 2.8);
          } else {
            app.showAreaTitle(wr.passage.returnRegionName, wr.passage.returnSubTitle, 2.4);
          }
        }
      } else if (app.hero.rappelRide && heightCache) {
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
          app.spawnShockwave(pl.toX, pl.toY - 12, { maxR: 150, color: '#f0b84a', inkColor: INK.CHAR, heavy: true, squashY: 0.46, duration: 0.42 });
          app.fx.cracks.push({ x: pl.toX, y: pl.toY - pl.toZ * CLIFF_H, faceSign: app.hero.faceSign, scale: 1.15, life: 2.2, maxLife: 2.2, angle: app.hero.facing });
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
        if (app.pendingShadowBlink) {
          app.pendingShadowBlink = false;
          app.tryHeroShadowBlink?.(moveXIn, moveYIn);
        }
        const preHeroX = app.hero.x;
        const preHeroY = app.hero.y;
        const softPool = (!app.worldState.activeCave && continent && continent.qinDemonBoss && continent.qinDemonBoss.boss.awake)
          ? [...app.enemies, continent.qinDemonBoss.boss]
          : app.enemies;
        applyTouchSoftAim(softPool);
        updateSwordsmanRig(app.hero, dt, {
          moveX: moveXIn,
          moveY: moveYIn,
          wantRun: app.held.shift || (gp.connected && gp.wantRun) || Boolean(tc && tc.wantRun),
          wantCrouch: app.ui.duelResult !== 'lose' && (app.held.crouch || (gp.connected && app.gpCrouchToggled) || Boolean(tc && tc.crouchToggled)),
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
          combatTargets: (() => {
            const it = app.getIaidoTrialAimTarget?.();
            return it ? [...app.enemies, it] : app.enemies;
          })(),
          lockedTarget: app.lockedTarget,
          inCombatNow: hasActiveCombat(app, 540),
          onEffect: app.handleEffect,
        });
        // 零空气墙 12px 子步连续高度场移动：四面真悬崖自然拦截，东崖吊桥/盘山斜坡流畅通行！
        if (heightCache) {
          const reqDx = app.hero.x - preHeroX;
          const reqDy = app.hero.y - preHeroY;
          app.hero.x = preHeroX;
          app.hero.y = preHeroY;
          const heroCanWaterWalk = Boolean(app.hero.attireSpec && app.hero.attireSpec.noWaterDrag);
          const moveRes = moveActorOnHeightfield(app.hero, reqDx, reqDy, {
            heightCache,
            facts: factsProxy,
            isDashing: app.hero.dashTimer > 0,
            canWaterWalk: heroCanWaterWalk,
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
          const movedDist = Math.hypot(app.hero.x - preHeroX, app.hero.y - preHeroY);
          const reqDist = Math.hypot(reqDx, reqDy);
          if (moveRes.blocked && movedDist < 0.25) {
            app.hero.vx *= 0.2;
            app.hero.vy *= 0.2;
          }
          if (continent && continent.passGuidance) {
            const blockedByCliff = Boolean(
              moveRes.blocked
              && !moveRes.blockedByGate
              && !moveRes.blockedByRail
              && !moveRes.blockedByDeepWater
              && reqDist > 0.6
              && movedDist < reqDist * 0.32,
            );
            const inCbtNow = Boolean(app.enemies && app.enemies.some((e) => e && !e.hiddenMigrated && e.animState !== 'dead' && e.alertState === 'combat' && Math.hypot(e.x - app.hero.x, e.y - app.hero.y) < 520));
            const triggeredPass = continent.passGuidance.updateBlockedState(dt, {
              hero: app.hero,
              blockedByCliff,
              reqDx,
              reqDy,
              factsProxy,
              inCombat: inCbtNow,
            });
            if (triggeredPass && app.fx && Array.isArray(app.fx.dustPuffs)) {
              // 轻微碎石落尘触感反馈（让玩家直观感到前面是实体山岩绝壁，而非空气墙）
              const lift = (app.hero.terrainZ || 0) * CONTINUOUS_CLIFF_H;
              const uDirX = reqDist > 0.01 ? reqDx / reqDist : 0;
              const uDirY = reqDist > 0.01 ? reqDy / reqDist : 1;
              app.fx.dustPuffs.push({
                x: app.hero.x + uDirX * 14,
                y: app.hero.y - lift + uDirY * 8,
                vx: -uDirX * 18 + (Math.random() - 0.5) * 24,
                vy: -22 - Math.random() * 14,
                r: 8,
                grow: 24,
                dark: true,
                life: 0.34,
                maxLife: 0.34,
              });
            }
          }
          if (moveRes.blockedByGate) {
            const nowSec = performance.now() * 0.001;
            if (!app._gateToastT || nowSec - app._gateToastT > 2.8) {
              app._gateToastT = nowSec;
              app.audio.play('guard_block');
              app.showSaveToast(moveRes.blockedByGate.blockedToast || '关门紧闭，暂无法通行', 2.8);
            }
          }
          // 流式预热已统一交由 visualChunkCache 的分帧预算与方向前瞻调度，避免物理帧内同步阻塞构片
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
      const nearbyEnemies = app.enemies.filter((e) => !e.hiddenMigrated && (inEnemyUpdateRange(app.hero, e) || Boolean(e.afterlightState)));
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
          weatherState: curWeatherState,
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
          const isChargeAttack = Boolean(en.animState === 'attack' && en.combat && en.combat.activeMove);
          const navRes = moveEnemySmartOnContinent(en, eDx, eDy, dt, {
            heightCache,
            facts: factsProxy,
            resolvePropCollisions: continent && typeof continent.resolvePropCollisions === 'function' ? continent.resolvePropCollisions : null,
            isPointInsideCoverObstacle: continent && typeof continent.isPointInsideCoverObstacle === 'function' ? continent.isPointInsideCoverObstacle : null,
            allowDetour: !isChargeAttack,
            pad: 14,
          });
          // 大世界敌兵高速冲锋撞上完整石柱 -> 石柱崩塌且敌兵破势眩晕！
          if (
            navRes.hitProp && navRes.hitProp.type === 'pillar' && (navRes.hitProp.hp == null || navRes.hitProp.hp > 0)
            && isChargeAttack
            && ((en.combat.activeMove.lunge || 0) >= 120 || Math.hypot(en.vx || 0, en.vy || 0) >= 165)
          ) {
            navRes.hitProp.hp = 0;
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
          && ((app.boss.archetype === 'shen' && app.boss.awake) || (app.boss.archetype === 'xiewujiu' && app.boss.phase3)),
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


      // 严拓二境「弃盾焚营 · 末日焦土火海」核心博弈步进：
      // 1) 以严拓为圆心的随身焦土火海 (R = 265px)
      // 2) 主角身处火海持续灼烧，越靠近严拓中心伤害越高（外圈 2 / 中圈 4 / 核心 6 点 / 0.80s，无受创硬直不打断拼刀！）
      // 3) 严拓身处火海缓慢回血（+5.5 HP/s，失衡或中霜风寒气时暂停回血，逼玩家积极拆招破势！）
      // 4) 血量 <= 30% 时火海裂口召唤「焦焰火卒」（最多同场 2 名，低血脆韧，斩杀可反震严拓架势！）
      {
        const ytBoss = app.enemies.find((e) => e && e.archetype === 'yantuo' && !e.hiddenMigrated);
        const scorchKeepAlive = Boolean(
          !app.worldState.activeCave && ytBoss && ytBoss.awake && ytBoss.phase2
          && ytBoss.animState !== 'dead' && ytBoss.animState !== 'mercy_kneel'
          && !ytBoss.standDown && !ytBoss.yielded && app.hero.hp > 0,
        );
        if (ytBoss) {
          if (scorchKeepAlive) {
            ytBoss.scorchedAuraProgress = Math.min(1, (ytBoss.scorchedAuraProgress || 0) + dt / 0.85);
            ytBoss.burnTimer = 0; // 身处自身末日火海时免疫灼烧扣血，保证火海回血稳定生效！
            const auraR = 295;
            const dHero = Math.hypot(app.hero.x - ytBoss.x, (app.hero.y - ytBoss.y) / 0.66);
            const heroAttire = app.hero.attireSpec || getHeroAttireSpec(app.hero.attireId);
            const frostArmorActive = Boolean(heroAttire && heroAttire.suppressesYantuoRegen);
            // 冰火化学联动（零文字提示）：身着「冰晶霜甲」踏入火海近距贴身时，寒霜水汽自然压制严拓回血并腾起白雾！
            if (frostArmorActive && ytBoss.scorchedAuraProgress > 0.35 && dHero <= 215) {
              ytBoss.scorchChillTimer = Math.max(ytBoss.scorchChillTimer || 0, 0.85);
            }
            const rainDamp = Boolean(curWeatherState && (curWeatherState.rainIntensity || 0) >= 0.45);
            const chilled = Boolean((ytBoss.scorchChillTimer || 0) > 0 || rainDamp);

            // A) 严拓火海缓慢回血（非失衡、非霜寒/冰晶霜甲压制、不超过二境 56% 气血上限）
            if (ytBoss.scorchedAuraProgress > 0.45 && ytBoss.animState !== 'staggered' && !chilled) {
              const p2Cap = Math.round(ytBoss.maxHp * 0.56);
              if (ytBoss.hp > 1 && ytBoss.hp < p2Cap) {
                ytBoss.hp = Math.min(p2Cap, ytBoss.hp + 5.5 * dt);
                ytBoss.scorchRegenFxTimer = (ytBoss.scorchRegenFxTimer || 0) - dt;
                if (ytBoss.scorchRegenFxTimer <= 0) {
                  ytBoss.scorchRegenFxTimer = 0.72;
                  app.spawnEmberSparks?.(ytBoss.x, ytBoss.y - 42, 4, { speedScale: 0.48, upwardBias: 58, hot: true });
                }
              }
            }

            // B) 主角火海距离递增灼烧（外圈 2 / 中圈 4 / 贴身核心 6 点每 0.80s；身着冰晶霜甲灼烧减免 55% 并滋滋升起淡白寒霜水汽！）
            if (ytBoss.scorchedAuraProgress > 0.40 && dHero <= auraR && app.hero.animState !== 'dash') {
              if (frostArmorActive) {
                app._frostSteamCd = (app._frostSteamCd || 0) - dt;
                if (app._frostSteamCd <= 0) {
                  app._frostSteamCd = 0.24;
                  const hSy = app.hero.y - (app.hero.elevVisual || 0);
                  for (let sk = 0; sk < 3; sk++) {
                    const maxL = 0.42 + Math.random() * 0.28;
                    app.fx.healWisps.push({
                      x: app.hero.x + (Math.random() - 0.5) * 30,
                      y: hSy - 6 - Math.random() * 16,
                      vx: (Math.random() - 0.5) * 26,
                      vy: -(48 + Math.random() * 54),
                      r: 2.6 + Math.random() * 2.4,
                      color: sk === 0 ? '#eefaff' : '#bceeff',
                      life: maxL,
                      maxLife: maxL,
                    });
                  }
                  if (app.fx.healWisps.length > 64) app.fx.healWisps.splice(0, app.fx.healWisps.length - 64);
                }
              }
              ytBoss.scorchTickTimer = (ytBoss.scorchTickTimer || 0) + dt;
              if (ytBoss.scorchTickTimer >= 0.80) {
                ytBoss.scorchTickTimer = 0;
                const closeness = clamp(1 - dHero / auraR, 0, 1);
                let tickDmg = closeness >= 0.64 ? 6 : (closeness >= 0.34 ? 4 : 2);
                const fireMult = heroAttire ? (heroAttire.fireSeaDmgMult ?? 1.0) : 1.0;
                if (fireMult < 1.0) {
                  tickDmg = Math.max(1, Math.round(tickDmg * fireMult));
                } else if (chilled) {
                  tickDmg = Math.max(1, Math.round(tickDmg * 0.55));
                }
                app.hero.hp = Math.max(0, app.hero.hp - tickDmg);
                app.fx.hurtVignette = Math.max(app.fx.hurtVignette || 0, (0.14 + closeness * 0.18) * fireMult);
                if (!frostArmorActive) {
                  app.spawnEmberSparks?.(app.hero.x, app.hero.y - 20, 4 + Math.round(closeness * 3), { speedScale: 0.58, upwardBias: 52 });
                }
                ytBoss._scorchHeroTicks = (ytBoss._scorchHeroTicks || 0) + 1;
                ytBoss._scorchLastDmg = tickDmg;
                ytBoss._scorchFrostSuppressed = frostArmorActive;
                if (app.hero.hp <= 0) {
                  app.onHeroDefeated(ytBoss.x >= app.hero.x ? -1 : 1);
                }
              }
            } else {
              ytBoss.scorchTickTimer = Math.max(0, (ytBoss.scorchTickTimer || 0) - dt * 0.6);
            }


            // B-2) 敌我同焚 · 焦土献祭：火海对严拓己方普通小兵造成极高灼烧（28 点 / 0.42s），烧死的小兵化作炽焰魂火反哺严拓回血 (+52 HP)！
            if (ytBoss.scorchedAuraProgress > 0.35) {
              const sacCap = Math.round(ytBoss.maxHp * 0.68);
              for (let ei = 0; ei < app.enemies.length; ei++) {
                const ally = app.enemies[ei];
                if (!ally || ally === ytBoss || ally.isBoss || ally.isFlameSkull || ally.animState === 'dead' || ally.hiddenMigrated) continue;
                const dAlly = Math.hypot(ally.x - ytBoss.x, (ally.y - ytBoss.y) / 0.66);
                if (dAlly <= auraR) {
                  ally._ytScorchTick = (ally._ytScorchTick || 0) + dt;
                  if (ally._ytScorchTick >= 0.42) {
                    ally._ytScorchTick = 0;
                    const allyDmg = chilled ? 16 : 28;
                    ally.hp = Math.max(0, ally.hp - allyDmg);
                    ally.burnTimer = Math.max(ally.burnTimer || 0, 2.2);
                    ally.hitFlash = 0.14;
                    ally.posture = Math.min(ally.maxPosture || 60, (ally.posture || 0) + 14);
                    app.spawnEmberSparks?.(ally.x, ally.y - 34, 5, { speedScale: 0.62, upwardBias: 56 });
                    if (ally.hp <= 0) {
                      ally.animState = 'dead';
                      ally.deathT = 0;
                      ally.combat.activeMove = null;
                      ally.activeArc = null;
                      ally.glintFlash = null;
                      ytBoss._scorchMinionKills = (ytBoss._scorchMinionKills || 0) + 1;
                      // 冰晶霜甲/霜寒压制期间，同时截断火海献祭回血（寒气熄魂，严拓无法借焚卒回血！）
                      if (!chilled) {
                        const prevYtHp = ytBoss.hp;
                        const nextYtHp = Math.min(sacCap, Math.max(prevYtHp, prevYtHp + 52));
                        const gained = Math.max(0, nextYtHp - prevYtHp);
                        ytBoss.hp = nextYtHp;
                        ytBoss._scorchSacrificeHeal = (ytBoss._scorchSacrificeHeal || 0) + gained;
                        app.handleEffect?.({
                          type: 'yantuo_fire_sacrifice',
                          x: ally.x,
                          y: ally.y - 36,
                          tx: ytBoss.x,
                          ty: ytBoss.y - 52,
                          heal: gained,
                          boss: ytBoss,
                        });
                        if (ytBoss._scorchMinionKills === 1) {
                          setEnemyMurmur(ytBoss, '“焦土献祭——以卒魂燃吾残躯！”', 3.2, { allowInCombat: true });
                        }
                      }
                    }
                  }
                } else {
                  ally._ytScorchTick = Math.max(0, (ally._ytScorchTick || 0) - dt * 0.5);
                }
              }
            }

            // C) 严拓血量 <= 30%：从焦土火海熔岩裂口召唤「焦焰小骷髅」（趴地疾冲自爆，最多同场 3 只，CD 11.5s）
            for (let fi = app.enemies.length - 1; fi >= 0; fi--) {
              const e0 = app.enemies[fi];
              if (e0 && e0.isFlameSkull && e0.animState === 'dead') app.enemies.splice(fi, 1);
            }
            if (ytBoss.flameSummonCd > 0) ytBoss.flameSummonCd = Math.max(0, ytBoss.flameSummonCd - dt);
            if (ytBoss.scorchedAuraProgress > 0.65 && ytBoss.hp > 1 && ytBoss.hp <= ytBoss.maxHp * 0.30 && ytBoss.flameSummonCd <= 0) {
              const aliveMinions = app.enemies.filter((e) => e && e.isFlameSkull && e.animState !== 'dead');
              const need = 3 - aliveMinions.length;
              if (need > 0) {
                ytBoss.flameSummonCd = 11.5;
                ytBoss.flameMinionWaveCount = (ytBoss.flameMinionWaveCount || 0) + 1;
                const bds = app.curBounds();
                const toHeroAng = Math.atan2(app.hero.y - ytBoss.y, app.hero.x - ytBoss.x);
                const spawnOffsets = [-0.42, 0.48, Math.PI * 0.78];
                for (let k = 0; k < need; k++) {
                  const ang = toHeroAng + spawnOffsets[k % spawnOffsets.length];
                  const rad = k === 0 ? 112 : 138;
                  const sx = clamp(ytBoss.x + Math.cos(ang) * rad, bds.x1 + 40, bds.x2 - 40);
                  const sy = clamp(ytBoss.y + Math.sin(ang) * (rad * 0.64), bds.y1 + 40, bds.y2 - 40);
                  const fm = createFlameMinionRig(sx, sy, {
                    summonerId: ytBoss.id || 'boss_yantuo',
                    faction: ytBoss.faction || 'east',
                  });
                  fm.id = `yantuo_skull_${ytBoss.flameMinionWaveCount}_${k}`;
                  fm.regionId = ytBoss.regionId || 'east_road';
                  const zFm = heightCache ? heightCache.sampleZ(sx, sy) : (ytBoss.terrainZ || 1.5);
                  initActorHeight(fm, zFm, 0, CONTINUOUS_CLIFF_H);
                  fm.elevVisual = fm.z;
                  fm.ai.mode = app.ui.aiMode;
                  app.enemies.push(fm);
                  app.spawnEmberSparks?.(sx, sy - 18, 9, { speedScale: 0.85, upwardBias: 68, hot: true });
                }
                app.audio?.play?.('fire_ignite', { pan: app.audioPanAt(ytBoss.x) });
                app.audio?.play?.('yantuo_shield_clang', { pan: app.audioPanAt(ytBoss.x) });
                app.fx.shake = Math.max(app.fx.shake, 9);
                if (ytBoss.flameMinionWaveCount === 1) {
                  setEnemyMurmur(ytBoss, '“焦土燃魂——赤焰火尸，吞尽来敌！”', 3.4, { allowInCombat: true });
                }
              }
            }
          } else {
            ytBoss.scorchedAuraProgress = Math.max(0, (ytBoss.scorchedAuraProgress || 0) - dt / 0.65);
            if (ytBoss.animState === 'dead' || ytBoss.animState === 'mercy_kneel' || ytBoss.standDown || ytBoss.yielded || app.hero.hp <= 0) {
              for (let fi = app.enemies.length - 1; fi >= 0; fi--) {
                if (app.enemies[fi] && app.enemies[fi].isFlameMinion) {
                  app.enemies.splice(fi, 1);
                }
              }
            }
          }
        }
      }


      // M3 敕勒长风主「吹角聚狼」蓄力召狼函数（仅在 cw_wolf_horn_call 未被打断完成吹角时触发，硬上限 <= 2 不堆怪！）
      if (!app.spawnChileHornWolves) {
        app.spawnChileHornWolves = (cwBoss) => {
          if (!cwBoss || cwBoss.animState === 'dead' || cwBoss.standDown || cwBoss.yielded) return 0;
          cwBoss._wolfSummoned = true;
          app.audio.play('cw_wolf_horn', { pan: app.audioPanAt(cwBoss.x) });
          const aliveWolves = app.enemies.filter((e) => e && e.isChileWolf && e.animState !== 'dead').length;
          const needW = Math.max(0, 2 - aliveWolves);
          const bds = app.curBounds();
          const wolfOffsets = [[-145, -95], [-115, 110]];
          for (let k = 0; k < needW; k++) {
            const [ox, oy] = wolfOffsets[k];
            const sx = clamp(cwBoss.x + ox, bds.x1 + 40, bds.x2 - 40);
            const sy = clamp(cwBoss.y + oy, bds.y1 + 40, bds.y2 - 40);
            const wf = createSteppeWolfRig(sx, sy, { name: '风啸苍原狼', startCombat: true });
            wf.id = `chile_wind_wolf_${k}`;
            wf.regionId = 'grassland';
            wf.faction = 'grassland';
            wf.isChileWolf = true;
            const zW = heightCache ? heightCache.sampleZ(sx, sy) : (cwBoss.terrainZ || 0.06);
            initActorHeight(wf, zW, 0, CONTINUOUS_CLIFF_H);
            wf.elevVisual = wf.z;
            wf.ai.mode = app.ui.aiMode;
            app.enemies.push(wf);
          }
          if (needW > 0) {
            if (cwBoss.m3Stats) cwBoss.m3Stats.hornSummons = (cwBoss.m3Stats.hornSummons || 0) + 1;
            app.audio?.play?.('boss_phase2', { pan: app.audioPanAt(cwBoss.x) });
            app.fx.shake = Math.max(app.fx.shake, 8);
            setEnemyMurmur(cwBoss, '“啸风起——双狼随我合围！”', 3.0, { allowInCombat: true });
          }
          return needW;
        };
      }
      {
        const cwBoss = (app.enemies || []).find((e) => e && e.archetype === 'chile_windlord');
        if (cwBoss) {
          if (cwBoss.animState === 'dead' || cwBoss.animState === 'mercy_kneel' || cwBoss.standDown || cwBoss.yielded || app.hero.hp <= 0) {
            for (let wi = app.enemies.length - 1; wi >= 0; wi--) {
              if (app.enemies[wi] && app.enemies[wi].isChileWolf) app.enemies.splice(wi, 1);
            }
          }
        }
      }

      // 东南百丈落日巨瀑物理激流机制（零文字提示！未着蛟龙鳞甲靠近瀑口/瀑底即受激流推回岸边并水花四溅）
      if (!app.worldState.activeCave && !app.hero.waterfallRide && !app.hero.rappelRide && continent && typeof continent.getNearestWaterfallAction === 'function') {
        const curAttireWf = app.hero.attireSpec || getHeroAttireSpec(app.hero.attireId);
        const wfNear = continent.getNearestWaterfallAction(app.hero, curAttireWf);
        if (wfNear && (wfNear.kind === 'waterfall_lip_pushback' || wfNear.kind === 'waterfall_pool_pushback')) {
          const wf = wfNear.passage;
          const safeX = wfNear.kind === 'waterfall_lip_pushback' ? wf.lipSafeX : wf.poolSafeX;
          const safeY = wfNear.kind === 'waterfall_lip_pushback' ? wf.lipSafeY : wf.poolSafeY;
          const pdx = safeX - app.hero.x;
          const pdy = safeY - app.hero.y;
          const plen = Math.hypot(pdx, pdy) || 1;
          const pushSpd = 290;
          const nxP = app.hero.x + (pdx / plen) * pushSpd * dt;
          const nyP = app.hero.y + (pdy / plen) * pushSpd * dt;
          if (heightCache) {
            const nzP = heightCache.sampleZ(nxP, nyP);
            app.hero.x = nxP;
            app.hero.y = nyP;
            app.hero.terrainZ = nzP;
            syncActorHeightMirrors(app.hero, CONTINUOUS_CLIFF_H);
          }
          app.hero._waterfallPushbacks = (app.hero._waterfallPushbacks || 0) + 1;
          app._wfPushFxCd = (app._wfPushFxCd || 0) - dt;
          if (app._wfPushFxCd <= 0) {
            app._wfPushFxCd = 0.22;
            app.audio.play('oasis_spring', { pan: app.audioPanAt(app.hero.x) });
            app.spawnShockwave(app.hero.x, app.hero.y - 6, { maxR: 72, color: '#c4f2fa', heavy: false, squashY: 0.45, duration: 0.34 });
          }
        }
      }

      // 「舆图迷雾」足迹实时擦雾（仅在主角于大世界位移超过 95 px 时增量擦除，零每帧开销！）
      if (app.mapFog && app.hero && !app.worldState.activeCave) {
        app.mapFog.revealTrailAt(app.hero.x, app.hero.y, 1680);
      }

      // 「万物墨录」静默收录扫描（每 0.65s 轻量扫描一次附近草木/生灵/群雄，零弹窗、零 Toast、零干扰！）
      app._compendiumScanCd = (app._compendiumScanCd || 0) - dt;
      if (app._compendiumScanCd <= 0 && app.worldState.discoveredCompendium && app.hero) {
        app._compendiumScanCd = 0.65;
        const disc = app.worldState.discoveredCompendium;
        const hx = app.hero.x, hy = app.hero.y;
        const propsList = app.continent?.props || app.stage?.props || [];
        for (let i = 0; i < propsList.length; i++) {
          const pr = propsList[i];
          if (!pr) continue;
          if (Math.hypot(pr.x - hx, pr.y - hy) <= 520) {
            const cid = resolveCompendiumIdForProp(pr.type);
            if (cid) disc.add(cid);
          }
        }
        const reeds = app.continent?.reeds || app.stage?.reeds || [];
        for (let i = 0; i < reeds.length; i++) {
          const rd = reeds[i];
          if (rd && Math.hypot(rd.x - hx, rd.y - hy) <= 480) {
            disc.add('flora_reed');
            break;
          }
        }
        const wList = app.continent?.livingNature?.wildlife || [];
        for (let i = 0; i < wList.length; i++) {
          const w = wList[i];
          if (w && Math.hypot(w.x - hx, w.y - hy) <= 560) {
            const cid = resolveCompendiumIdForWildlife(w.kind);
            if (cid) disc.add(cid);
          }
        }
        if (app.continent?.inkSanctuaries) {
          const sAmb = app.continent.inkSanctuaries.sampleSanctuaryAmbience?.(hx, hy);
          if (sAmb && sAmb.inSanctuary) {
            if (sAmb.id === 'bamboo_grove') disc.add('flora_bamboo');
            disc.add('fauna_koi');
          }
        }
        const qBoss = app.continent?.qinDemonBoss?.boss;
        if (qBoss && Math.hypot(qBoss.x - hx, qBoss.y - hy) <= 640) {
          disc.add('foe_qinmo');
        }
        for (let i = 0; i < nearbyEnemies.length; i++) {
          const en = nearbyEnemies[i];
          if (!en || en.hiddenMigrated) continue;
          const edx = en.x - hx;
          const edy = en.y - hy;
          if (edx * edx + edy * edy <= 620 * 620) {
            const cid = resolveCompendiumIdForEnemy(en);
            if (cid) disc.add(cid);
          }
        }
      }

      // 仅对视野周边活跃敌兵执行挤开碰撞（从全图 O(N²) 30,000+ 对降至近身 O(k²) ~15 对，零远端空转！）
      const heroPhase = heroDeadNow || app.hero.animState === 'dash' || Boolean(app.hero.combat.activeMove && app.hero.combat.activeMove.isIaido);
      const sepCandidates = [];
      for (let i = 0; i < nearbyEnemies.length; i++) {
        const en = nearbyEnemies[i];
        if (en.hiddenMigrated || en.animState === 'dead' || (en.alertState === 'routine' && en.afterlightState)) continue;
        sepCandidates.push(en);
        if (!heroPhase) {
          const sx = app.hero.x - en.x;
          if (sx > 50 || sx < -50) continue;
          const rawSy = app.hero.y - en.y;
          if (rawSy > 40 || rawSy < -40) continue;
          if (!isSameTerrainLayer(app.hero, en)) continue;
          const sy = rawSy * 1.35;
          const sd2 = sx * sx + sy * sy;
          if (sd2 < 48 * 48 && sd2 > 0.0001) {
            const sd = Math.sqrt(sd2);
            const p = (48 - sd) * 0.5;
            const px = (sx / sd) * p;
            const py = (sy / sd) * p / 1.35;
            if (heightCache) {
              moveActorOnHeightfield(app.hero, px, py, { heightCache, facts: factsProxy, isDashing: false });
              syncActorHeightMirrors(app.hero, CONTINUOUS_CLIFF_H);
              app.hero.elevVisual = app.hero.z;
              moveActorOnHeightfield(en, -px, -py, { heightCache, facts: factsProxy, isDashing: false });
              syncActorHeightMirrors(en, CONTINUOUS_CLIFF_H);
              en.elevVisual = en.z;
            } else {
              app.hero.x = clamp(app.hero.x + px, rb.x1, rb.x2);
              app.hero.y = clamp(app.hero.y + py, rb.y1, rb.y2);
              en.x = clamp(en.x - px, rb.x1, rb.x2);
              en.y = clamp(en.y - py, rb.y1, rb.y2);
            }
          }
        }
      }
      for (let i = 0; i < sepCandidates.length; i++) {
        const a = sepCandidates[i];
        for (let j = i + 1; j < sepCandidates.length; j++) {
          const b = sepCandidates[j];
          const sx = a.x - b.x;
          if (sx > 52 || sx < -52) continue;
          const rawSy = a.y - b.y;
          if (rawSy > 42 || rawSy < -42) continue;
          if (!isSameTerrainLayer(a, b)) continue;
          const sy = rawSy * 1.35;
          const sd2 = sx * sx + sy * sy;
          if (sd2 < 50 * 50 && sd2 > 0.0001) {
            const sd = Math.sqrt(sd2);
            const p = (50 - sd) * 0.5;
            const px = (sx / sd) * p;
            const py = (sy / sd) * p / 1.35;
            if (heightCache) {
              moveActorOnHeightfield(a, px, py, { heightCache, facts: factsProxy, isDashing: false });
              syncActorHeightMirrors(a, CONTINUOUS_CLIFF_H);
              a.elevVisual = a.z;
              moveActorOnHeightfield(b, -px, -py, { heightCache, facts: factsProxy, isDashing: false });
              syncActorHeightMirrors(b, CONTINUOUS_CLIFF_H);
              b.elevVisual = b.z;
            } else {
              a.x = clamp(a.x + px, rb.x1, rb.x2);
              a.y = clamp(a.y + py, rb.y1, rb.y2);
              b.x = clamp(b.x - px, rb.x1, rb.x2);
              b.y = clamp(b.y - py, rb.y1, rb.y2);
            }
          }
        }
      }

      if (continent) {
        continent.updateMist(dt);
        if (continent.decals) continent.decals.update(dt);
        if (continent.livingNature) {
          continent.livingNature.update(dt, {
            hero: app.hero,
            camX: app.camX,
            camY: app.camY,
            viewW: app.viewW,
            viewH: app.viewH,
            zoom: app._lastEffZoom || app.ui.zoom * (app.viewScale || 1),
            time: app.stage ? (app.stage.time || 0) : 0,
            windGust: app.stage ? (app.stage.windGust || 1.0) : 1.0,
            weatherState: continent.weather ? continent.weather.getState() : null,
            onFlutter: (wx) => app.audio.play('bird_flutter', { pan: app.audioPanAt(wx) }),
          });
        }
        if (continent.refugeeEvents) {
          continent.refugeeEvents.update(dt, { hero: app.hero, worldFacts: app.worldFacts });
        }
        if (continent.geologicalWonders) {
          continent.geologicalWonders.update(dt, {
            hero: app.hero,
            worldFacts: app.worldFacts,
            onWonderDiscovered: (w, cnt) => {
              app.audio.play('campfire_rest');
              app.showAreaTitle('天 地 奇 观', `${w.name} (${cnt}/4)`, 3.0);
              app.showSaveToast(w.subTitle, 3.6);
              app.persistWorldMemory?.();
            },
          });
        }
        if (continent.qinDemonBoss) {
          continent.qinDemonBoss.update(dt, {
            hero: app.hero,
            worldFacts: app.worldFacts,
            onAudio: (kind, opts = {}) => {
              const pan = Number.isFinite(opts.x) ? app.audioPanAt(opts.x) : 0;
              app.audio.play(kind, { pan });
            },
            onVfx: (kind, opts = {}) => {
              if (kind === 'cast_ring') {
                app.spawnShockwave(opts.x, opts.y, { maxR: 92, color: opts.color || '#8ae2cc', heavy: false, duration: 0.34 });
              } else if (kind === 'reflect_impact') {
                app.fx.hitstop = Math.max(app.fx.hitstop, 0.08);
                app.fx.shake = Math.max(app.fx.shake, 11);
                app.spawnShockwave(opts.x, opts.y, { maxR: 118, color: '#ffe498', inkColor: INK.CHAR, heavy: true, duration: 0.38 });
                app.spawnInkFlicks(opts.x, opts.y, 1, 16, '#ffe498', 1.2, 65);
              } else if (kind === 'seal_detonate') {
                app.fx.shake = Math.max(app.fx.shake, 9);
                app.spawnShockwave(opts.x, opts.y - 12, { maxR: (opts.r || 80) * 1.25, color: '#8ae4ce', inkColor: INK.CHAR, heavy: true, squashY: 0.48, duration: 0.40 });
                app.spawnInkFlicks(opts.x, opts.y - 16, 1, 16, '#8ae4ce', 1.15, 78);
              }
            },
            onHeroPerfectParry: (pos) => {
              app.hero.combat.parryWindow = 0;
              app.hero.combat.riposteWindow = 0.92;
              app.hero.posture = Math.max(0, app.hero.posture - 18);
              app.fx.hitstop = 0.085;
              app.fx.shake = 11;
              app.fx.camZoomPulse = 0.045;
              app.spawnClash(pos.x, pos.y - 30, { duration: 0.36, perfect: true });
              app.spawnShockwave(pos.x, pos.y - 30, { maxR: 98, color: '#ffe696', heavy: true, duration: 0.34 });
            },
            onHeroEvade: (pos) => {
              app.hero.evadeRewarded = true;
              app.hero.combat.riposteWindow = 0.92;
              app.fx.shadowSlow = 0.26;
              app.audio.play('evade_shadow', { pan: app.audioPanAt(pos.x) });
              app.spawnShockwave(pos.x, pos.y - 36, { maxR: 88, color: '#e6f4ff', duration: 0.30 });
            },
            onHeroGuardBlock: (cost, kvx, kvy, hx, hy, ang) => {
              app.hero.posture = Math.min(app.hero.maxPosture, app.hero.posture + Math.round(cost));
              app.hero.postureRegenDelay = 2.1;
              app.hero.vx = kvx; app.hero.vy = kvy;
              app.audio.play('guard_block', { pan: app.audioPanAt(hx) });
              app.spawnClash(hx, hy, { duration: 0.22, perfect: false });
              app.spawnInkFlicks(hx, hy, -app.hero.faceSign, 6, '#b8e8dc', 0.75, 25, ang);
            },
            onHeroHit: (dmg, knockDir, pos) => {
              if (app.ui.duelResult === 'lose' || app.hero.hp <= 0) return;
              app.hero.hp = Math.max(0, app.hero.hp - dmg);
              app.hero.hitFlash = 0.22;
              app.hero.iframes = 0.38;
              app.fx.hurtVignette = Math.max(app.fx.hurtVignette, 0.58);
              app.fx.shake = Math.max(app.fx.shake, 9);
              app.audio.play('hit_heavy', { pan: app.audioPanAt(pos.x) });
              app.spawnInkFlicks(app.hero.x, app.hero.y - 38, knockDir, 10, '#c82b20', 0.95, 45);
              if (app.hero.hp <= 0) app.onHeroDefeated(knockDir);
              else startCombatAction(app.hero, 'hurt_recoil', { onEffect: app.handleEffect });
            },
            onAegisBreak: onQinDemonAegisBreak,
            onPhase2: onQinDemonPhase2,
            onDefeated: onQinDemonDefeated,
          });
        }
        if ((app.hero.oasisLightStepTimer || 0) > 0) {
          app.hero.oasisLightStepTimer = Math.max(0, app.hero.oasisLightStepTimer - dt);
          app.hero.stamina = Math.min(app.hero.maxStamina || 100, (app.hero.stamina || 0) + 16 * dt);
        }
        // 涉水脚步已由 skeletonRig 统一节拍发声，此处仅在疾冲/高速溅水时补一声轻柔水纹且严格节流，彻底消灭双路水噪互撞！
        const playHeroWaterSplash = () => {
          const tNow = app.stage ? (app.stage.time || 0) : 0;
          if (tNow - (app._lastWaterSplashSfxT || -10) < 0.30) return;
          app._lastWaterSplashSfxT = tNow;
          if (app.hero && app.hero.dashTimer > 0) {
            app.audio.play('water_ripple', { pan: 0 });
          }
        };
        if (continent.rainforestBiome) {
          continent.rainforestBiome.update(dt, {
            hero: app.hero,
            time: app.stage ? (app.stage.time || 0) : 0,
            onWaterSplash: playHeroWaterSplash,
          });
        }
        if (continent.grasslandBiome) {
          continent.grasslandBiome.update(dt, {
            hero: app.hero,
            enemies: nearbyEnemies,
            props: app.stage ? app.stage.props : null,
            onWaterSplash: playHeroWaterSplash,
          });
        }
        if (continent.thunderBiome) {
          continent.thunderBiome.update(dt, {
            hero: app.hero,
            enemies: nearbyEnemies,
            props: app.stage ? app.stage.props : null,
            onEffect: app.handleEffect,
          });
        }
      if (continent.inkSanctuaries) {
          continent.inkSanctuaries.update(dt, {
            hero: app.hero,
            worldFacts: app.worldFacts,
            time: app.stage ? (app.stage.time || 0) : 0,
            weatherState: curWeatherState,
            onSanctuaryDiscovered: (s, cnt) => {
              app.audio.play(s.id === 'sanctuary_bamboo_gorge' ? 'guqin_chord' : 'oasis_spring');
              app.showAreaTitle('山 河 秘 境', `${s.name} (${cnt}/2)`, 3.2);
              app.showSaveToast(s.subTitle, 3.8);
              app.persistWorldMemory?.();
            },
            onWaterSplash: playHeroWaterSplash,
          });
        }
        if (continent.wayfinder) {
          const inCbt = hasActiveCombat(app, 580, nearbyEnemies);
          continent.wayfinder.update(dt, {
            hero: app.hero,
            inCombat: inCbt,
            worldRefs: {
              campfires: continent.campfires,
              litCampfires: app.worldState.litCampfires,
              strongholds: continent.strongholds,
              vistas: continent.scenicVistas ? continent.scenicVistas.vistas : [],
              wonders: continent.geologicalWonders ? continent.geologicalWonders.wonders : [],
              sanctuaries: continent.inkSanctuaries ? continent.inkSanctuaries.sanctuaries : [],
              worldFacts: app.worldFacts,
            },
          });
        }
        if (continent.citadelAllies) {
          continent.citadelAllies.update(dt, {
            hero: app.hero,
            enemies: nearbyEnemies,
            bossStates: app.worldState.bossStates,
            worldFacts: app.worldFacts,
            factsProxy,
            onEffect: app.handleEffect,
            onAllyStrikeEnemy: (ally, targetEn) => {
              if (!targetEn || targetEn.animState === 'dead') return;
              // 商业 ARPG 铁律：谢无咎最后 5% 斩杀线留给主角亲手决断，盟友绝不抢人头！
              let effDmg = ally.dmg || 18;
              if (targetEn.archetype === 'xiewujiu') {
                const floorHp = Math.max(12, Math.round((targetEn.maxHp || 240) * 0.05));
                effDmg = Math.max(0, Math.min(effDmg, targetEn.hp - floorHp));
              }
              applyHitToEnemy(targetEn, { x: ally.x, y: ally.y, facing: ally.facing, faceSign: ally.faceSign, combat: {}, inscriptions: {} }, {
                dmg: effDmg,
                postureDmg: ally.postureDmg || 24,
                heavy: ally.weapon === 'heavy_blade' || ally.weapon === 'modao',
                guardBreak: ally.weapon === 'heavy_blade',
              }, {
                onEffect: app.handleEffect,
                mercyEligible: false,
              });
            },
          });
        }
        continent.updateEcology(app.hero, app.enemiesById, app.worldFacts, dt, (sh) => {
          app.audio.play('shrine_solve');
          // 1. 战场即时回气与暗器/葫芦补给
          app.hero.hp = Math.min(app.hero.maxHp, app.hero.hp + 28);
          app.hero.posture = 0;
          const maxG = app.hero.maxGourds || 3;
          if ((app.hero.gourds || 0) < maxG) app.hero.gourds = Math.min(maxG, (app.hero.gourds || 0) + 1);
          const refilled = refillHeroThrowables(app.hero, { full: false, darts: 2, smokes: 1 });
          app.spawnShockwave(app.hero.x, app.hero.y - 28, {
            maxR: 138, color: '#f2cc7c', inkColor: INK.CHAR, heavy: true, duration: 0.48,
          });

          // 2. 核算全大陆已肃清据点数并发放材料/碎锋/里程碑永久成长！
          const clearedTotal = continent.strongholds.filter(
            (s) => s.cleared || (s.aftermath?.clearFact && app.worldFacts.has(s.aftermath.clearFact)),
          ).length;
          const rw = app.heroBuild ? app.heroBuild.grantStrongholdClearReward(sh, clearedTotal, app.hero) : null;
          const subTitle = rw
            ? `「${sh.name}」已肃清 (${rw.clearedCount}/26) · 获 ${rw.lootText}`
            : `「${sh.name}」危局已解`;
          app.showAreaTitle('据 点 肃 清', subTitle, 3.0);
          if (rw && rw.milestone) {
            app.showSaveToast(`荡寇里程碑 (${rw.milestone.count}/26)：${rw.milestone.title}`, 4.6);
          } else {
            const ammoNote = (refilled.addedDarts > 0 || refilled.addedSmokes > 0)
              ? ` · 补飞镖+${refilled.addedDarts}/墨烟+${refilled.addedSmokes}`
              : '';
            app.showSaveToast(`回气 +28 · 葫芦 +1${ammoNote} · 已自动留记`, 3.2);
          }
          app.persistWorldMemory?.();
        });
      }
      // 推进羽箭、火雷、铁钩、剑气、抛石、油池/烈焰与碎屑物理（传入 nearbyEnemies 保证 O(1) 开销）
      updateWorldStage(app.stage, app.hero, nearbyEnemies, dt, {
        facts: app.worldFacts,
        weatherState: curWeatherState,
        onEffect: app.handleEffect,
        onHazardHit: app.applyHazardHit,
        obstacleTest: continent ? (px, py, pz) => continent.isPointInsideCoverObstacle(px, py, pz) : null,
        onDartHitEnemy: handleDartHitEnemy,
        onDartLanded: (dx, dy) => {
          if (continent && continent.weather && (continent.weather.getState().stormIntensity || 0) >= 0.30) {
            continent.weather.addLightningRod(dx, dy, null);
          }
        },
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
        const nextAudioSpace = (curBasin.id === 'north_snow' || curBasin.id === 'ne_transition')
          ? 'frost_cliff'
          : curBasin.id === 'citadel'
            ? 'citadel'
            : (curBasin.id === 'south_river' || curBasin.id === 'sw_transition')
              ? 'south_riverbed'
              : 'post_main';
        app.audio.setSpace(nextAudioSpace);
        const firstVisitGeo = !app.worldState.visitedRegions.has(curBasin.id);
        app.worldState.visitedRegions.add(curBasin.id);
        if ((firstVisitGeo || app.regionBannerCd <= 0) && app.fx.titleTimer <= 0.2) {
          app.showAreaTitle(curBasin.name.split('').join(' '), curBasin.subTitle, 2.4);
          app.regionBannerCd = 8.0;
        }
      }

      app.pendingDash = false;
      app.pendingShadowBlink = false;
      app.pendingJump = false;
      app.pendingAttackPressed = false;
      app.pendingAttackReleased = false;
      app.pendingGuardPressed = false;
      app.pendingInteract = false;
      app.pendingDrink = false;
      app.pendingThrow = false;
      app.pendingCycleWeapon = false;
      app.pendingSelectWeaponId = null;
      app.pendingLockToggle = false;
      app.pendingLockCycle = false;

      const ov = app.worldState.overlookState;
      const srB = app.scenicRest ? app.scenicRest.blend : 0;
      const srV = app.scenicRest ? app.scenicRest.vista : null;
      const bossWeight = bossCameraWeight(app.hero, app.boss);
      const heroScreenY = app.hero.y - (app.hero.terrainZ || 0) * CLIFF_H;
      let targetCamX = app.hero.x + Math.cos(app.hero.facing) * 36 + (ov ? ov.camPushX : 0);
      let targetCamY = heroScreenY - 18 + Math.sin(app.hero.facing) * 24 + (ov ? ov.camPushY : 0);
      if (srB > 0.02 && srV) {
        targetCamX = lerp(targetCamX, app.hero.x + (srV.lookDirX || 0) * 235, srB);
        targetCamY = lerp(targetCamY, heroScreenY - 34 + (srV.lookDirY || 0) * 165, srB);
      } else if (bossWeight > 0) {
        const bossScreenY = app.boss.y - (app.boss.terrainZ || 0) * CLIFF_H;
        targetCamX = lerp(targetCamX, app.hero.x * 0.54 + app.boss.x * 0.46, bossWeight);
        targetCamY = lerp(targetCamY, heroScreenY * 0.55 + bossScreenY * 0.45 - 24, bossWeight);
      } else if (app.lockedTarget && isLockCandidateValid(app.lockedTarget, 640)) {
        const lockScreenY = app.lockedTarget.y - (app.lockedTarget.terrainZ || 0) * CLIFF_H;
        targetCamX = app.hero.x * 0.72 + app.lockedTarget.x * 0.28;
        targetCamY = (heroScreenY * 0.72 + lockScreenY * 0.28) - 18;
      }
      const camLerpSpd = srB > 0.02 ? 2.4 : 5.6;
      app.camX = lerp(app.camX, targetCamX, Math.min(1, dt * camLerpSpd));
      app.camY = lerp(app.camY, targetCamY, Math.min(1, dt * camLerpSpd));
      if (srB > 0.02) {
        app.ui.zoom = lerp(app.ui.zoom, lerp(0.95, 0.72, srB), Math.min(1, dt * 2.8));
      } else if (ov) {
        app.ui.zoom = lerp(app.ui.zoom, ov.targetZoom * 1.05, Math.min(1, dt * 4.2));
      }
      } // end overworld vs activeCave branch
    }

    if (!present) return;
    const drawDt = Math.min(0.067, rafDeltaMs / 1000);
    app._renderCount = (app._renderCount || 0) + 1;
    // === 渲染五层水墨长卷（零飘字纯沉浸视效） ===
    const t0 = performance.now();
    const profUpdateMs = t0 - tFrameStart;
    let profTerrainBakeMs = 0;
    let profTerrainDrawMs = 0;
    let profEntitiesMs = 0;
    let profPendingChunks = 0;
    let tEnt0 = t0;
    const silhouetteOnly = app.ui.renderStyle === 'silhouette' || (app.gameSettings.hitFlash && app.fx.impactFrame > 0.008);
    const domState = app.fx.inkDomain;
    const domainActiveVis = Boolean(!app.worldState.activeCave && domState && domState.active && domState.progress > 0.02);
    const activeRenderMode = (domainActiveVis && domState.progress >= 0.42) ? 'ink_domain' : 'normal';
    if (typeof document !== 'undefined' && document.body) {
      const wantDomainCls = activeRenderMode === 'ink_domain';
      if (app._lastDomainCls !== wantDomainCls) {
        document.body.classList.toggle('ink-domain-active', wantDomainCls);
        app._lastDomainCls = wantDomainCls;
      }
      const wantScenicCls = Boolean(app.scenicRest && app.scenicRest.active);
      if (app._lastScenicCls !== wantScenicCls) {
        document.body.classList.toggle('scenic-rest-active', wantScenicCls);
        app._lastScenicCls = wantScenicCls;
      }
      const wantCutsceneCls = Boolean(app.cutsceneDir && app.cutsceneDir.active);
      if (app._lastCutsceneCls !== wantCutsceneCls) {
        document.body.classList.toggle('cutscene-active', wantCutsceneCls);
        app._lastCutsceneCls = wantCutsceneCls;
      }
      const wantOverlayCls = Boolean((app.worldState && app.worldState.mapOpen) || (app.compendium && app.compendium.open));
      if (app._lastOverlayCls !== wantOverlayCls) {
        document.body.classList.toggle('canvas-overlay-open', wantOverlayCls);
        app._lastOverlayCls = wantOverlayCls;
      }
      if (!app.ui.onTitleScreen && !app.modalState) {
        app._controlsQuietTimer = (app._controlsQuietTimer || 0) + drawDt;
        const bar = app._controlsBarEl || (app._controlsBarEl = document.getElementById('controls-bar'));
        if (bar && app._controlsQuietTimer > 4.5 && !bar.classList.contains('quiet')) {
          bar.classList.add('quiet');
        }
      }
    }

    let autoFit = 1.0;
    const bossFocus = app.worldState.activeCave ? 0 : bossCameraWeight(app.hero, app.boss);
    if (bossFocus > 0) {
      const gap = Math.hypot(app.hero.x - app.boss.x, (app.hero.y - app.boss.y) * 1.15);
      if (gap > 560) autoFit = lerp(1, clamp(560 / gap, 0.80, 1.0), bossFocus);
    }
    const cutsceneZoomBoost = app.cutsceneDir.active
      ? Math.sin(clamp(app.cutsceneDir.timer / app.cutsceneDir.duration, 0, 1) * Math.PI) * (app.cutsceneDir.zoomBoost || 0.14)
      : 0;
    const baseZoom = app.ui.zoom * (app.viewScale || 1) * autoFit;
    // Fractional camera interpolation without delaying strikes or snapped teleports.
    const blend = alpha < 1 && Math.abs(prevX - app.camX) + Math.abs(prevY - app.camY) < 48
      ? 1 - alpha : 0;
    let viewX = lerp(app.camX, prevX, blend);
    let viewY = lerp(app.camY, prevY, blend);
    let effZoom = baseZoom * (1 + app.fx.camZoomPulse + cutsceneZoomBoost);
    if (app.hero && !app.ui.onTitleScreen && !app.cutsceneDir.active && !(app.scenicRest?.blend > 0.02)) {
      const target = bossFocus > 0 ? app.boss : (app.lockedTarget && isLockCandidateValid(app.lockedTarget, 640) ? app.lockedTarget : null);
      const cam = combatView(app.viewW, app.viewH, viewX, viewY, baseZoom,
        app.hero, target, CLIFF_H, (app._hudSlot?.y || 0) + 70,
        app.touchControls?.isEnabled?.(), app._fitZoom, drawDt);
      viewX = cam.x;
      viewY = cam.y;
      app._fitZoom = cam.zoom < baseZoom - 0.001 ? cam.zoom : 0;
      effZoom = cam.zoom * (1 + app.fx.camZoomPulse);
    } else {
      app._fitZoom = 0;
    }
    app._lastEffZoom = effZoom;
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

    // 直绘主画布 app.ctx：彻底免去每帧全屏 charCanvas 清屏 + 昂贵的 source-atop 遮罩 + 全屏显存拷贝！
    const wCtx = app.ctx;
    wCtx.save();
    wCtx.setTransform(app.dpr, 0, 0, app.dpr, 0, 0);
    wCtx.translate(app.viewW * 0.5, app.viewH * 0.5);
    wCtx.scale(effZoom, effZoom);
    viewX -= shakeOffX / effZoom;
    viewY -= shakeOffY / effZoom;
    app._viewX = viewX;
    app._viewY = viewY;
    wCtx.translate(-viewX, -viewY);

    const halfViewW = (app.viewW * 0.5) / effZoom;
    const halfViewH = (app.viewH * 0.5) / effZoom;
    const viewRect = {
      x1: viewX - halfViewW,
      x2: viewX + halfViewW,
      y1: viewY - halfViewH,
      y2: viewY + halfViewH,
    };

    const renderOpts = {
      showSkeleton: app.ui.renderStyle === 'skeleton',
      silhouetteOnly,
      renderMode: activeRenderMode,
      timeId: app.stage.timeId,
      shadowSense: Boolean(app.hero && app.hero.skills && app.hero.skills.shadowSense),
      scoutVision: Boolean(app.hero && app.hero.crouching),
      suppressMurmur: Boolean(app.fx.titleTimer > 0.05 || (app.cutsceneDir && app.cutsceneDir.active && app.cutsceneDir.title)),
      actorScale: app.worldState.activeCave ? 0.78 : 0.54,
    };

    if (app.worldState.activeCave) {
      drawCaveGroundAndProps(wCtx, app.worldState.activeCave, app.hero, app.worldFacts, now * 0.001, silhouetteOnly, Boolean(app.cutsceneDir && app.cutsceneDir.active));
      drawEnemyGroundTelegraphs(wCtx, app.worldState.activeCave.enemies || [], silhouetteOnly, null);
      drawStageHazardStrikes(wCtx, app.stage, silhouetteOnly, null);
      const caveDrawQ = [{ y: app.hero.y, draw: (c) => drawSwordsmanInk(c, app.bank, app.hero, renderOpts) }];
      for (const cen of app.worldState.activeCave.enemies || []) {
        caveDrawQ.push({ y: cen.y, draw: (c) => drawGeneralInk(c, app.bank, cen, { ...renderOpts, isLockedTarget: cen === app.lockedTarget }) });
      }
      caveDrawQ.sort((a, b) => a.y - b.y);
      for (const item of caveDrawQ) item.draw(wCtx);
      drawCaveInkWaves(wCtx, app.worldState.activeCave, silhouetteOnly);
      drawStageProjectiles(wCtx, app.stage, silhouetteOnly, null);
    } else {
      // 1. 32,000 × 19,000 三级流式 2.5D 地形 + 低谷限高云海 + 吊桥/降索 + 远距信标（彻底删除旧平面与红虚线封关空气墙！）
      const factsProxyDraw = buildFactsProxy(app.worldFacts);
      const tTerr0 = performance.now();
      if (app.continent && !silhouetteOnly) {
        const terrStats = app.continent.renderTerrainLayer(wCtx, {
          camX: viewX,
          camY: viewY,
          zoom: effZoom,
          viewW: app.viewW,
          viewH: app.viewH,
          time: now * 0.001,
          factsProxy: factsProxyDraw,
          litCampfires: app.worldState.litCampfires,
          renderMode: activeRenderMode,
          stage: app.stage,
          hero: app.hero,
          animState: {
            drawbridgeProgress: Number.isFinite(app.worldState.bridgeAnimProgress) ? app.worldState.bridgeAnimProgress : 1,
            ironGateProgress: Number.isFinite(app.worldState.ironGateAnimProgress) ? app.worldState.ironGateAnimProgress : 1,
          },
        });
        if (terrStats) {
          profTerrainBakeMs = terrStats.spentMs || 0;
          profPendingChunks = terrStats.pendingCount || 0;
        }
      }
      const tTerr1 = performance.now();
      profTerrainDrawMs = Math.max(0, (tTerr1 - tTerr0) - profTerrainBakeMs);
      tEnt0 = tTerr1;
      drawEnemyGroundTelegraphs(wCtx, app.enemies, silhouetteOnly, viewRect);
      for (const cr of app.fx.cracks) {
        drawEarthCleftCracks(wCtx, cr.x, cr.y, cr.faceSign, cr.scale, Math.min(1, cr.life / 0.9), silhouetteOnly, cr.angle);
      }
      if (!silhouetteOnly) {
        for (const pf of app.fx.dustPuffs) {
          if (!Number.isFinite(pf.x) || !Number.isFinite(pf.y) || !Number.isFinite(pf.r) || pf.r <= 0.5 || !Number.isFinite(pf.maxLife) || pf.maxLife <= 0) continue;
          const a = clamp(pf.life / pf.maxLife, 0, 1);
          const grad = wCtx.createRadialGradient(pf.x, pf.y, pf.r * 0.12, pf.x, pf.y, pf.r);
          grad.addColorStop(0, pf.dark ? `rgba(46, 36, 28, ${(a * 0.28).toFixed(3)})` : `rgba(182, 158, 118, ${(a * 0.32).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(46, 36, 28, 0)');
          wCtx.fillStyle = grad;
          wCtx.beginPath(); wCtx.ellipse(pf.x, pf.y, pf.r * 1.25, pf.r * 0.72, 0, 0, Math.PI * 2); wCtx.fill();
        }
      }

      // 1.9 严拓二境「弃盾焚营 · 末日焦土火海」地表熔岩火海（以严拓自身为中心随身蔓延！）
      const ytScorchVis = (app.enemies || []).find((e) => e && e.archetype === 'yantuo' && !e.hiddenMigrated && (e.scorchedAuraProgress || 0) > 0.02);
      if (ytScorchVis) {
        const ytSy = ytScorchVis.y - (ytScorchVis.elevVisual || 0);
        drawYantuoScorchedEarthField(wCtx, ytScorchVis.x, ytSy, 295, {
          time: now * 0.001,
          progress: ytScorchVis.scorchedAuraProgress || 0,
          isBelow30: ytScorchVis.hp > 0 && ytScorchVis.hp <= ytScorchVis.maxHp * 0.30,
          chilled: Boolean((ytScorchVis.scorchChillTimer || 0) > 0),
          isDomain: activeRenderMode === 'ink_domain',
        });
      }

      // 2. 全大陆 Y 轴统一深度排序队列（营火/茶棚/悬赏榜/古庙门户/残锋/芦苇/石柱/油坛 + 主角 + 活跃敌兵）
      const drawQueue = [];
      if (ytScorchVis && !silhouetteOnly) {
        const ytSy = ytScorchVis.y - (ytScorchVis.elevVisual || 0);
        drawQueue.push({
          y: ytScorchVis.y + 18,
          draw: (c) => drawYantuoScorchedEarthRim(c, ytScorchVis.x, ytSy, 295, {
            time: now * 0.001,
            progress: ytScorchVis.scorchedAuraProgress || 0,
            isBelow30: ytScorchVis.hp > 0 && ytScorchVis.hp <= ytScorchVis.maxHp * 0.30,
            chilled: Boolean((ytScorchVis.scorchChillTimer || 0) > 0),
            isDomain: activeRenderMode === 'ink_domain',
          }),
        });
      }
      if (app.continent) {
        app.continent.collectContinentDepthDrawables(drawQueue, {
          viewRect,
          time: now * 0.001,
          litCampfires: app.worldState.litCampfires,
          worldFacts: app.worldFacts,
          hero: app.hero,
          stage: app.stage,
          windGust: app.stage ? (app.stage.windGust || 1.0) : 1.0,
          silhouetteOnly,
          renderMode: activeRenderMode,
        });
        if (app.continent.qinDemonBoss) {
          app.continent.qinDemonBoss.collectBossDrawable(drawQueue, {
            viewRect,
            hero: app.hero,
            lockedTarget: app.lockedTarget,
            time: now * 0.001,
            silhouetteOnly,
            renderMode: activeRenderMode,
          });
        }
        if (app.continent.rainforestBiome) {
          app.continent.rainforestBiome.collectDepthDrawables(drawQueue, {
            hero: app.hero,
            viewRect,
            time: now * 0.001,
            windGust: app.stage ? (app.stage.windGust || 1.0) : 1.0,
            silhouetteOnly,
            renderMode: activeRenderMode,
          });
        }
        if (app.continent.grasslandBiome) {
          app.continent.grasslandBiome.collectDepthDrawables(drawQueue, {
            hero: app.hero,
            viewRect,
            time: now * 0.001,
            windGust: app.stage ? (app.stage.windGust || 1.0) : 1.0,
            silhouetteOnly,
            renderMode: activeRenderMode,
          });
        }
        if (app.continent.thunderBiome) {
          app.continent.thunderBiome.collectDepthDrawables(drawQueue, {
            hero: app.hero,
            viewRect,
            time: now * 0.001,
            renderMode: activeRenderMode,
          });
        }
        if (app.continent.inkSanctuaries) {
          app.continent.inkSanctuaries.collectDepthDrawables(drawQueue, {
            hero: app.hero,
            viewRect,
            time: now * 0.001,
            windGust: app.stage ? (app.stage.windGust || 1.0) : 1.0,
            silhouetteOnly,
            renderMode: activeRenderMode,
          });
        }
        if (app.continent.wayfinder) {
          app.continent.wayfinder.collectLandmarkDrawables(drawQueue, {
            viewRect,
            time: now * 0.001,
            silhouetteOnly,
            renderMode: activeRenderMode,
          });
        }
        if (app.continent.passGuidance) {
          app.continent.passGuidance.collectSignpostDrawables(drawQueue, {
            viewRect,
            hero: app.hero,
            time: now * 0.001,
            silhouetteOnly,
            renderMode: activeRenderMode,
          });
        }
        if (app.continent.geologicalWonders) {
          app.continent.geologicalWonders.collectBaseDrawables(drawQueue, {
            viewRect,
            silhouetteOnly,
            renderMode: activeRenderMode,
          });
        }
        if (app.continent.scenicVistas) {
          app.continent.scenicVistas.collectDrawables(drawQueue, {
            hero: app.hero,
            viewRect,
            time: now * 0.001,
            worldFacts: app.worldFacts,
            silhouetteOnly,
            renderMode: activeRenderMode,
          });
        }
        if (app.continent.livingNature) {
          app.continent.livingNature.collectWildlifeDrawables(drawQueue, {
            viewRect,
            silhouetteOnly,
            renderMode: activeRenderMode,
          });
        }
        if (app.continent.refugeeEvents) {
          app.continent.refugeeEvents.collectDrawables(drawQueue, {
            hero: app.hero,
            viewRect,
            time: now * 0.001,
            silhouetteOnly,
            renderMode: activeRenderMode,
          });
        }
        if (app.continent.citadelAllies) {
          app.continent.citadelAllies.collectDrawables(drawQueue, {
            viewRect,
            silhouetteOnly,
            renderMode: activeRenderMode,
          });
        }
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
          ghostAlpha: entity === app.hero ? 0.36 : 0.18,
        });
      };

      if (!app.hero.rappelRide && !app.hero.waterfallRide) {
        drawQueue.push({
          y: app.hero.y,
          draw: (c) => {
            drawWithOcc(c, app.hero, (targetCtx) => drawSwordsmanInk(targetCtx, app.bank, app.hero, renderOpts));
            if (app.continent && !silhouetteOnly) {
              if (app.continent.inkSanctuaries) {
                app.continent.inkSanctuaries.drawHeroWaterSubmersion(c, app.hero, now * 0.001, activeRenderMode);
              }
              if (app.continent.rainforestBiome) {
                app.continent.rainforestBiome.drawHeroWaterSubmersion(c, app.hero, now * 0.001, activeRenderMode);
              }
              if (app.continent.grasslandBiome) {
                app.continent.grasslandBiome.drawHeroWaterSubmersion(c, app.hero, now * 0.001, activeRenderMode);
              }
            }
          },
        });
      }
      for (const en of app.enemies) {
        if (en.hiddenMigrated) continue;
        const enSy = en.y - (en.elevVisual || 0);
        if (en.x < viewRect.x1 - 240 || en.x > viewRect.x2 + 240 || enSy < viewRect.y1 - 240 || enSy > viewRect.y2 + 240) continue;
        drawQueue.push({
          y: en.y,
          draw: (c) => drawWithOcc(c, en, (targetCtx) => drawGeneralInk(targetCtx, app.bank, en, { ...renderOpts, isLockedTarget: en === app.lockedTarget })),
        });
      }
      drawQueue.sort((a, b) => a.y - b.y);
      for (const item of drawQueue) item.draw(wCtx);

      // 2.6 绝壁降索铁桩与凌空钢索绘制在角色层之上，确保钢索完整跨越绝壁永不断裂！
      if (app.continent && !silhouetteOnly) {
        app.continent.drawRappelCablesAndPosts(wCtx, factsProxyDraw, viewRect, now * 0.001);
        if (app.hero.waterfallRide) {
          drawSwordsmanInk(wCtx, app.bank, app.hero, renderOpts);
        }
        if (app.hero.rappelRide) {
          drawSwordsmanInk(wCtx, app.bank, app.hero, renderOpts);
          const rr = app.hero.rappelRide;
          if (Number.isFinite(rr.cableX) && Number.isFinite(rr.cableSy)) {
            // 滑索铁钩与摩擦微星
            wCtx.save();
            wCtx.fillStyle = '#2b221a';
            wCtx.strokeStyle = '#d4b483';
            wCtx.lineWidth = 1.4;
            wCtx.beginPath();
            wCtx.arc(rr.cableX, rr.cableSy, 3.6, 0, Math.PI * 2);
            wCtx.fill();
            wCtx.stroke();
            wCtx.fillStyle = '#ffd97d';
            wCtx.beginPath();
            wCtx.arc(rr.cableX + (rr.to.x >= rr.from.x ? -4 : 4), rr.cableSy - 1, 1.8, 0, Math.PI * 2);
            wCtx.fill();
            wCtx.restore();
          }
        }
      }

      // 3. 实体羽箭、火雷、铁钩、剑气、抛石与碎屑层（严格按真实地形海拔抬升，箭矢从弓手手心平直飞出！）
      const sampleElevPx = app.continent
        ? (wx, wy) => {
            const hc = app.continent.heightCache;
            const zReady = hc.sampleZIfReady ? hc.sampleZIfReady(wx, wy) : hc.sampleWalkableZ(wx, wy, factsProxyDraw);
            return (zReady !== null ? zReady : (app.hero ? (app.hero.terrainZ || 0) : 0)) * CLIFF_H;
          }
        : null;
      if (app.continent && app.continent.geologicalWonders) {
        app.continent.geologicalWonders.drawOverheadLayer(wCtx, {
          viewRect,
          time: now * 0.001,
          windGust: app.stage ? (app.stage.windGust || 1.0) : 1.0,
          silhouetteOnly,
          renderMode: activeRenderMode,
        });
      }
      drawStageDebris(wCtx, app.stage, silhouetteOnly, sampleElevPx);
      drawStageProjectiles(wCtx, app.stage, silhouetteOnly, sampleElevPx);
      if (app.continent && app.continent.qinDemonBoss) {
        app.continent.qinDemonBoss.drawProjectilesOverlay(wCtx, {
          viewRect,
          silhouetteOnly,
          renderMode: activeRenderMode,
        });
      }
      if (app.continent && app.continent.inkSanctuaries && !silhouetteOnly) {
        app.continent.inkSanctuaries.drawParticlesOverlay(wCtx, {
          viewRect,
          time: now * 0.001,
          timeId: app.stage ? app.stage.timeId : 'dusk',
          renderMode: activeRenderMode,
        });
      }
      if (app.continent && app.continent.wayfinder && !silhouetteOnly) {
        app.continent.wayfinder.drawGuideWindWorld(wCtx, {
          hero: app.hero,
          time: now * 0.001,
          renderMode: activeRenderMode,
        });
      }
      if (app.continent && app.continent.passGuidance && !silhouetteOnly && !app.ui.onTitleScreen && !app.worldState.activeCave) {
        app.continent.passGuidance.drawGuidanceWorld(wCtx, {
          hero: app.hero,
          time: now * 0.001,
          renderMode: activeRenderMode,
        });
      }
      if (app.continent && app.continent.rainforestBiome && !silhouetteOnly) {
        app.continent.rainforestBiome.renderForeground(wCtx, {
          camX: viewX,
          camY: viewY,
          hero: app.hero,
          viewRect,
          time: now * 0.001,
          timeId: app.stage ? app.stage.timeId : 'dusk',
          renderMode: activeRenderMode,
        });
      }
      if (app.continent && app.continent.grasslandBiome && !silhouetteOnly) {
        app.continent.grasslandBiome.renderForeground(wCtx, {
          camX: viewX,
          camY: viewY,
          hero: app.hero,
          viewRect,
          time: now * 0.001,
          timeId: app.stage ? app.stage.timeId : 'dusk',
          renderMode: activeRenderMode,
        });
      }
      if (app.continent && app.continent.thunderBiome && !silhouetteOnly) {
        app.continent.thunderBiome.renderForeground(wCtx, {
          camX: viewX,
          camY: viewY,
          viewW: app.viewW,
          viewH: app.viewH,
          zoom: effZoom,
          time: now * 0.001,
          renderMode: activeRenderMode,
        });
      }
      if (app.continent && app.continent.livingNature && !silhouetteOnly) {
        app.continent.livingNature.drawSkyAndParticles(wCtx, {
          viewRect,
          time: now * 0.001,
          timeId: app.stage ? app.stage.timeId : 'dusk',
          weatherState: app.continent.weather ? app.continent.weather.getState() : null,
          renderMode: activeRenderMode,
        });
      }
      if (domainActiveVis && domState.bossId === 'boss_shen') {
        drawShenInkDomainWorldLayer(wCtx, {
          originX: 24150,
          originY: 5450 - 2.5 * CLIFF_H,
          time: now * 0.001,
          phase2: Boolean(app.boss && app.boss.archetype === 'shen' && app.boss.phase2),
          progress: domState.progress,
          viewRect,
        });
      }
      if (domainActiveVis && domState.progress < 0.99) {
        const maxR = Math.hypot(app.viewW, app.viewH) / Math.max(0.4, effZoom) * 0.82;
        const easeP = 1 - Math.pow(1 - domState.progress, 2.2);
        drawInkDomainWaveRing(wCtx, domState.originX, domState.originY, maxR * easeP, 1 - domState.progress * 0.45, {
          time: now * 0.001,
          label: domState.label,
        });
      }
    }

    app.drawInheritanceWorld?.(wCtx, { time: now * 0.001, silhouetteOnly });

    for (const pl of app.fx.plumes) {
      drawImpactPlumeWave(wCtx, pl.x, pl.y, pl.faceSign, pl.elapsed / pl.duration, pl.heavy, silhouetteOnly, pl.angle);
    }
    for (const sw of app.fx.shockwaves) {
      drawInkShockwaveRing(wCtx, sw.x, sw.y, sw.elapsed / sw.duration, {
        maxR: sw.maxR, color: sw.color, inkColor: sw.inkColor,
        heavy: sw.heavy, squashY: sw.squashY, silhouetteOnly,
      });
    }
    for (const cf of app.fx.cutFlashes) {
      drawCutFlashVfx(wCtx, cf.x, cf.y, cf.angle, cf.elapsed / cf.duration, {
        heavy: cf.heavy, execution: cf.execution, color: cf.color, silhouetteOnly,
      });
    }
    for (const cl of app.fx.clashes) {
      drawClashSparksVfx(wCtx, cl.x, cl.y, cl.elapsed / cl.duration, { perfect: cl.perfect, silhouetteOnly });
    }
    for (const sh of app.fx.shards) {
      const a = Math.min(1, (sh.life / sh.maxLife) * 1.6);
      wCtx.save();
      wCtx.translate(sh.x, sh.y); wCtx.rotate(sh.rot); wCtx.globalAlpha = a;
      wCtx.fillStyle = silhouetteOnly ? INK.CHAR : '#2a2119';
      wCtx.beginPath();
      wCtx.moveTo(-sh.size, -sh.size * 0.45); wCtx.lineTo(sh.size * 0.85, -sh.size * 0.65);
      wCtx.lineTo(sh.size * 0.6, sh.size * 0.7); wCtx.lineTo(-sh.size * 0.7, sh.size * 0.4);
      wCtx.closePath(); wCtx.fill();
      wCtx.restore();
    }
    for (const pt of app.fx.inkFlicks) {
      const a = Math.max(0, pt.life / pt.maxLife);
      const spd = Math.hypot(pt.vx, pt.vy);
      const ang = Math.atan2(pt.vy, pt.vx);
      const maxStretch = pt.isEmber ? 9.5 : 15.5;
      const stretch = Math.min(maxStretch, Math.max(2.5, pt.len * (0.38 + spd / 340)));
      const w = pt.thick * (pt.isEmber ? 0.65 : 0.70) * (0.38 + 0.62 * a);
      wCtx.save();
      wCtx.translate(pt.x, pt.y); wCtx.rotate(ang); wCtx.globalAlpha = a * (pt.isEmber ? 0.92 : 0.85);
      wCtx.fillStyle = silhouetteOnly ? INK.CHAR : pt.color;
      wCtx.beginPath();
      wCtx.moveTo(stretch * 0.55, 0);
      wCtx.quadraticCurveTo(0, w, -stretch * 0.65, 0);
      wCtx.quadraticCurveTo(0, -w, stretch * 0.55, 0);
      wCtx.closePath(); wCtx.fill();
      wCtx.restore();
    }
    if (!silhouetteOnly) {
      for (const hw of app.fx.healWisps) {
        const a = Math.sin((hw.life / hw.maxLife) * Math.PI);
        wCtx.save();
        wCtx.globalAlpha = a * 0.82;
        wCtx.fillStyle = hw.color;
        wCtx.beginPath();
        wCtx.ellipse(hw.x, hw.y, hw.r * 0.7, hw.r * 2.0, 0, 0, Math.PI * 2);
        wCtx.fill();
        wCtx.restore();
      }
    }

    if (!silhouetteOnly && app.ui.renderStyle === 'ink') {
      wCtx.setTransform(1, 0, 0, 1, 0, 0);
      wCtx.globalAlpha = 0.14;
      wCtx.fillStyle = app.toothPattern;
      wCtx.fillRect(0, 0, app.canvas.width, app.canvas.height);
      wCtx.globalAlpha = 1;
    }
    wCtx.restore();
    const tEnt1 = performance.now();
    profEntitiesMs = Math.max(0, tEnt1 - tEnt0);

    // 叠绘屏幕空间后处理（天际线 / 天象氛围 / 时辰调色 / 极简指南）
    app.ctx.save();
    app.ctx.setTransform(app.dpr, 0, 0, app.dpr, 0, 0);
    if (app.worldState.activeCave) {
      drawCaveLightingOverlay(app.ctx, app.worldState.activeCave, app.hero, app.worldFacts, viewX, viewY, effZoom, app.viewW, app.viewH, now * 0.001, silhouetteOnly);
      if (!app.ui.onTitleScreen && !app.modalState && !app.worldState.mapOpen) {
        const caveRtNow = app.worldState.activeCave;
        const caveEs = caveRtNow.enemies || [];
        const cMercy = caveEs.find((e) => e && e.animState === 'mercy_kneel' && Math.hypot(e.x - app.hero.x, (e.y - app.hero.y) * 1.25) <= 135);
        const cStag = caveEs.find((e) => e && e.animState === 'staggered' && Math.hypot(e.x - app.hero.x, (e.y - app.hero.y) * 1.25) <= 135);
        const nearCaveNow = getNearestCaveInteractable(caveRtNow, app.hero, app.worldFacts);
        let cTxt = '';
        let cUrg = false;
        if (cMercy) { cTxt = '留其一命'; cUrg = true; }
        else if (cStag) { cTxt = '断弦处决'; cUrg = true; }
        else if (nearCaveNow) {
          cTxt = (nearCaveNow.label || nearCaveNow.ref?.label || nearCaveNow.ref?.title || '交互').replace(/^E\s*·\s*/, '');
        }
        app._hasNearInteractPrompt = Boolean(cTxt);
        app._nearInteractText = cTxt;
        app._nearInteractUrgent = cUrg;
      } else {
        app._hasNearInteractPrompt = false;
        app._nearInteractText = '';
        app._nearInteractUrgent = false;
      }
    } else if (app.continent && !silhouetteOnly) {
      const srState = app.scenicRest;
      const effOverlook = (srState && srState.blend > 0.05 && srState.vista)
        ? {
            overlookStrength: Math.max(app.worldState.overlookState?.overlookStrength || 0, srState.blend),
            overlookDirX: srState.vista.lookDirX || 0,
            overlookDirY: srState.vista.lookDirY || -1,
            overlookLabel: null,
          }
        : app.worldState.overlookState;
      app.continent.renderPostOverlays(app.ctx, {
        overlookState: effOverlook,
        hero: app.hero,
        enemies: app.enemies,
        stage: app.stage,
        litCampfires: app.worldState.litCampfires,
        camX: viewX,
        camY: viewY,
        zoom: effZoom,
        viewW: app.viewW,
        viewH: app.viewH,
        time: now * 0.001,
        timeId: app.stage ? app.stage.timeId : 'dusk',
        renderMode: activeRenderMode,
        scenicPanorama: Boolean(srState && srState.blend > 0.12),
      });
      if (domainActiveVis && domState.bossId === 'boss_shen') {
        drawShenInkDomainScreenAtmosphere(app.ctx, app.viewW, app.viewH, {
          time: now * 0.001,
          phase2: Boolean(app.boss && app.boss.archetype === 'shen' && app.boss.phase2),
          progress: domState.progress,
          camX: viewX,
        });
      }
      if (app.boss && app.boss.archetype === 'yantuo' && app.boss.awake && app.boss.phase2 && app.boss.animState !== 'dead' && !app.boss.standDown) {
        drawYantuoSiegeEmberAtmosphere(app.ctx, app.viewW, app.viewH, {
          time: now * 0.001,
          intensity: 0.92,
        });
      }
      if (srState && srState.blend > 0.02 && app.continent.scenicVistas) {
        app.continent.scenicVistas.drawScenicRestOverlay(app.ctx, srState, {
          viewW: app.viewW,
          viewH: app.viewH,
          time: now * 0.001,
          isTouch: Boolean(tc),
        });
      }
      const ovNow = app.worldState.overlookState;
      const hasOverlookPill = Boolean(!app.ui.onTitleScreen && ovNow && ovNow.overlookStrength > 0.35 && ovNow.overlookLabel);
      const bossHudVisible = bossFocus > 0;
      const showCompassNow = Boolean(
        !app.ui.onTitleScreen &&
        !app.modalState &&
        !app.worldState.mapOpen &&
        !app.worldState.activeCave &&
        !(app.compendium && app.compendium.open) &&
        !(srState && srState.blend > 0.12) &&
        !bossHudVisible &&
        activeRenderMode !== 'ink_domain'
      );
      if (showCompassNow) {
        drawHorizonCompassBar(app.ctx, {
          slot: app._hudSlot,
          viewW: app.viewW,
          viewH: app.viewH,
          hero: app.hero,
          regionLabel: app.stage ? app.stage.regionName : '',
          campfires: app.continent.campfires || [],
          litCampfires: app.worldState.litCampfires,
          watchBeacons: app.continent.watchBeacons || [],
          worldFacts: app.worldFacts,
          renderMode: activeRenderMode,
        });
      }
      if (!app.ui.onTitleScreen && !app.modalState && !app.worldState.mapOpen && !app.worldState.activeCave && !(app.compendium && app.compendium.open)) {
        if (app.continent.wayfinder) {
          app.continent.wayfinder.drawGuideCompassHud(app.ctx, {
            viewW: app.viewW,
            viewH: app.viewH,
            hero: app.hero,
            camX: viewX,
            camY: viewY,
            zoom: effZoom,
            time: now * 0.001,
            renderMode: activeRenderMode,
          });
        }
        if (app.continent.passGuidance) {
          app.continent.passGuidance.drawGuidanceHud(app.ctx, {
            viewW: app.viewW,
            viewH: app.viewH,
            renderMode: activeRenderMode,
            topOffset: hasOverlookPill ? 28 : 0,
          });
        }
      }
      // 崖边俯瞰极简诗意题款（自动排布于顶部水墨罗盘下方，零叠压）
      if (hasOverlookPill) {
        const ovTop = showCompassNow ? 46 : 22;
        app.ctx.save();
        app.ctx.globalAlpha = clamp((ovNow.overlookStrength - 0.35) * 1.6, 0, 0.92);
        app.ctx.font = '13.5px "Songti SC", "STSong", serif';
        app.ctx.textAlign = 'center';
        const tw = app.ctx.measureText(ovNow.overlookLabel).width + 34;
        app.ctx.fillStyle = 'rgba(20, 16, 12, 0.78)';
        app.ctx.strokeStyle = 'rgba(214, 174, 114, 0.38)';
        app.ctx.lineWidth = 1;
        app.ctx.beginPath(); app.ctx.roundRect(app.viewW * 0.5 - tw * 0.5, ovTop, tw, 28, 14); app.ctx.fill(); app.ctx.stroke();
        app.ctx.fillStyle = '#f0dbb2';
        app.ctx.fillText(ovNow.overlookLabel, app.viewW * 0.5, ovTop + 18.5);
        app.ctx.restore();
      }
      // 极简情境 E 键交互浮标（降索/营火/门户/茶棚/悬赏/残锋）
      if (!app.ui.onTitleScreen && !app.modalState && !app.worldState.mapOpen && !app.hero.rappelRide && !(app.scenicRest && app.scenicRest.active)) {
        const fProxy = buildFactsProxy(app.worldFacts);
        const rAct = findNearestRappelAction(app.hero, app.continent.rappelPosts, fProxy);
        const pCamp = app.continent.getNearestCampfire(app.hero);
        const pVista = app.continent.scenicVistas ? app.continent.scenicVistas.getNearestVista(app.hero, 112) : null;
        const pSanc = app.continent.inkSanctuaries ? app.continent.inkSanctuaries.getNearestInteractable(app.hero, 118) : null;
        const pPort = app.continent.getNearestPortal(app.hero);
        const pTea = app.continent.getNearestTeaShed(app.hero);
        const pStory = app.continent.getNearestStorySpot(app.hero);
        const pScar = app.continent.getNearestBladeScar(app.hero);
        const pWfAct = typeof app.continent.getNearestWaterfallAction === 'function'
          ? app.continent.getNearestWaterfallAction(app.hero, app.hero.attireSpec || getHeroAttireSpec(app.hero.attireId))
          : null;
        const pBeacon = typeof app.continent.getNearestWatchBeacon === 'function'
          ? app.continent.getNearestWatchBeacon(app.hero, app.mapFog)
          : null;
        const pAttire = typeof app.continent.getNearestAttireShrine === 'function'
          ? app.continent.getNearestAttireShrine(app.hero, app.worldFacts)
          : null;
        const pTrav = app.continent.getNearestTraveler(app.hero);
        let promptTxt = '';
        let promptUrgent = false;
        const nearMercy = app.enemies.find((e) => e && !e.hiddenMigrated && e.animState === 'mercy_kneel' && Math.hypot(e.x - app.hero.x, (e.y - app.hero.y) * 1.25) <= 135);
        const nearStag = app.enemies.find((e) => e && !e.hiddenMigrated && e.animState === 'staggered' && Math.hypot(e.x - app.hero.x, (e.y - app.hero.y) * 1.25) <= 135)
          || (app.continent.qinDemonBoss && app.continent.qinDemonBoss.boss.awake && app.continent.qinDemonBoss.boss.animState === 'staggered'
              && Math.hypot(app.hero.x - app.continent.qinDemonBoss.boss.x, app.hero.y - app.continent.qinDemonBoss.boss.y) <= 138
              ? app.continent.qinDemonBoss.boss : null);
        const nearStealth = !nearStag && app.enemies.find((e) =>
          e && !e.hiddenMigrated && !e.isBoss && e.animState !== 'dead' && e.alertState !== 'combat'
          && Math.hypot(e.x - app.hero.x, (e.y - app.hero.y) * 1.35) <= 104
          && (app.hero.crouching || ((app.hero.x - e.x) * (e.faceSign || 1) < 0)),
        );
        if (nearMercy) { promptTxt = 'E · 留其一命'; promptUrgent = true; }
        else if (nearStag) { promptTxt = 'E · 断弦处决'; promptUrgent = true; }
        else if (nearStealth) { promptTxt = 'E · 暗袭一击'; promptUrgent = true; }
        else if (rAct) promptTxt = rAct.kind === 'locked_rappel' ? rAct.label : `E · ${rAct.label}`;
        else if (pWfAct && (pWfAct.kind === 'waterfall_dive' || pWfAct.kind === 'waterfall_ascend') && !hasActiveCombat(app)) promptTxt = `E · ${pWfAct.label}`;
        else if (pBeacon) promptTxt = `E · 点亮「${pBeacon.name}」`;
        else if (pAttire) promptTxt = `E · 拾取「${pAttire.label}」`;
        else if (pScar) promptTxt = `E · ${pScar.label || '参悟残锋'}`;
        else if (pTrav) promptTxt = `E · ${pTrav.label || '交谈'}`;
        else if (pPort) promptTxt = `E · ${pPort.label}`;
        else if (pTea) promptTxt = `E · ${pTea.label}`;
        else if (pStory) promptTxt = `E · 查看「${pStory.title}」`;
        else if (pSanc) {
          if (pSanc.id === 'sanctuary_bamboo_gorge' && app.continent.qinDemonBoss) {
            const qB = app.continent.qinDemonBoss.boss;
            promptTxt = qB.awake ? '' : (qB.defeated ? 'E · 听琴台（切磋 / 抚琴）' : 'E · 试琴问道 · 挑战「琴魔 · 素商」');
          } else {
            promptTxt = pSanc.interactPrompt;
          }
        }
        else if (pVista) promptTxt = `E · 静坐观景「${pVista.name}」`;
        else if (pCamp) {
          const isLit = app.worldState.litCampfires.has(pCamp.id);
          promptTxt = isLit ? `E · 歇脚整备「${pCamp.label}」` : `E · 点亮「${pCamp.label}」`;
        }
        app._hasNearInteractPrompt = Boolean(promptTxt);
        app._nearInteractText = promptTxt ? promptTxt.replace(/^E\s*·\s*/, '') : '';
        app._nearInteractUrgent = promptUrgent;
        // 移动端使用底部中央可点击 DOM 情境条 (#touch-context-btn)，彻底消除非可点画布提示叠影！
        if (promptTxt && !tc) {
          const promptY = app.viewH - 102;
          app.ctx.save();
          app.ctx.font = 'bold 13px "Songti SC", "STSong", serif';
          app.ctx.textAlign = 'center';
          const tw = app.ctx.measureText(promptTxt).width + 28;
          app.ctx.fillStyle = 'rgba(20, 16, 12, 0.84)';
          app.ctx.strokeStyle = 'rgba(220, 176, 112, 0.55)';
          app.ctx.lineWidth = 1.1;
          app.ctx.beginPath(); app.ctx.roundRect(app.viewW * 0.5 - tw * 0.5, promptY, tw, 28, 14); app.ctx.fill(); app.ctx.stroke();
          app.ctx.fillStyle = '#f8e6be';
          app.ctx.fillText(promptTxt, app.viewW * 0.5, promptY + 18.5);
          app.ctx.restore();
        }
      } else {
        app._hasNearInteractPrompt = false;
        app._nearInteractText = '';
        app._nearInteractUrgent = false;
      }
    }

    if (!silhouetteOnly && Number.isFinite(app.viewW) && Number.isFinite(app.viewH) && app.viewW > 4 && app.viewH > 4) {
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

    // 极简水墨书法落款 + 朱砂印章绘笔（区域标题与镜头演出严格互斥，绝不叠字！）
    const drawInkCalligraphyStamp = (main, sub, seal, alpha, yPos, fontSize = 29) => {
      if (!main || alpha <= 0.01) return;
      const cx = app.viewW * 0.5;
      app.ctx.save();
      app.ctx.globalAlpha = clamp(alpha, 0, 1);
      app.ctx.font = `bold ${fontSize}px "Songti SC", "STSong", serif`;
      const textW = app.ctx.measureText(main).width;

      // 柔和横向淡墨笔刷底晕（仅带朱砂印章的 Boss 胜出/重大开启时浮现）
      if (seal) {
        const bandW = Math.max(230, textW + 128);
        const bg = app.ctx.createLinearGradient(cx - bandW * 0.5, yPos, cx + bandW * 0.5, yPos);
        bg.addColorStop(0, 'rgba(18, 13, 10, 0)');
        bg.addColorStop(0.22, 'rgba(18, 13, 10, 0.52)');
        bg.addColorStop(0.78, 'rgba(18, 13, 10, 0.52)');
        bg.addColorStop(1, 'rgba(18, 13, 10, 0)');
        app.ctx.fillStyle = bg;
        app.ctx.fillRect(cx - bandW * 0.5, yPos - fontSize * 0.96, bandW, fontSize * 1.38);
      }

      app.ctx.textAlign = 'center';
      app.ctx.strokeStyle = 'rgba(18, 13, 10, 0.88)';
      app.ctx.lineWidth = 4.2;
      app.ctx.strokeText(main, cx, yPos);
      app.ctx.fillStyle = '#f8e8c4';
      app.ctx.fillText(main, cx, yPos);

      // 右侧古雅朱砂方印（《只狼》/ 国画落款质感）
      if (seal) {
        const sx = cx + textW * 0.5 + 16;
        const sy = yPos - fontSize * 0.72;
        const sz = 23;
        app.ctx.fillStyle = 'rgba(164, 34, 24, 0.92)';
        app.ctx.beginPath();
        app.ctx.roundRect(sx, sy, sz, sz, 2.5);
        app.ctx.fill();
        app.ctx.strokeStyle = 'rgba(246, 214, 158, 0.68)';
        app.ctx.lineWidth = 1.0;
        app.ctx.strokeRect(sx + 2, sy + 2, sz - 4, sz - 4);
        app.ctx.font = 'bold 13px "Songti SC", "STSong", serif';
        app.ctx.fillStyle = '#fdf0d4';
        app.ctx.textAlign = 'center';
        app.ctx.fillText(seal, sx + sz * 0.5, sy + sz * 0.74);
      }

      if (sub) {
        app.ctx.font = '14px "Songti SC", "STSong", serif';
        app.ctx.lineWidth = 2.6;
        app.ctx.strokeStyle = 'rgba(18, 13, 10, 0.86)';
        app.ctx.strokeText(sub, cx, yPos + 28);
        app.ctx.fillStyle = '#e0c696';
        app.ctx.fillText(sub, cx, yPos + 28);
      }
      app.ctx.restore();
    };

    // 逐影试锋极简顶栏进度提示（仅在竹海 2 步实机引导期间出现，绝不遮挡战斗视野）
    app.drawInheritanceOverlay?.(app.ctx, { viewW: app.viewW, viewH: app.viewH, silhouetteOnly });

    // 区域 / Boss 极简书法落款（当镜头演出激活时硬屏蔽，彻底杜绝双层叠字！）
    if (app.fx.titleTimer > 0 && !app.cutsceneDir.active && !silhouetteOnly) {
      const maxDur = Math.max(0.6, app.fx.titleMaxDur || 2.6);
      const elapsed = Math.max(0, maxDur - app.fx.titleTimer);
      const ta = Math.min(1, elapsed / 0.24, app.fx.titleTimer / 0.50);
      drawInkCalligraphyStamp(app.fx.titleMain, app.fx.titleSub, app.fx.titleSeal, ta, app.viewH * 0.24, 29);
    }

    // 引擎内水墨镜头演出黑边与落款（随时可按 Space / Esc 跳过）
    if (app.cutsceneDir.active && !silhouetteOnly) {
      const cu = clamp(app.cutsceneDir.timer / app.cutsceneDir.duration, 0, 1);
      const env = Math.min(1, cu * 5.0, (1 - cu) * 5.0);
      const barH = Math.round(app.viewH * 0.098 * env);
      app.ctx.save();
      app.ctx.fillStyle = 'rgba(14, 10, 8, 0.94)';
      app.ctx.fillRect(0, 0, app.viewW, barH);
      app.ctx.fillRect(0, app.viewH - barH, app.viewW, barH);
      app.ctx.fillStyle = `rgba(216, 162, 74, ${(0.50 * env).toFixed(3)})`;
      app.ctx.fillRect(0, barH - 1.5, app.viewW, 1.5);
      app.ctx.fillRect(0, app.viewH - barH, app.viewW, 1.5);
      app.ctx.restore();

      if (app.cutsceneDir.title) {
        drawInkCalligraphyStamp(app.cutsceneDir.title, app.cutsceneDir.sub, app.cutsceneDir.seal, env, app.viewH * 0.22, 31);
      }
      if (barH > 24) {
        app.ctx.save();
        app.ctx.globalAlpha = 0.60 * env;
        app.ctx.textAlign = 'right';
        app.ctx.font = '11.5px "Songti SC", "STSong", serif';
        app.ctx.fillStyle = '#cbb38a';
        app.ctx.fillText(tc ? '轻触跳过' : 'Space / Esc 跳过', app.viewW - 22, app.viewH - barH * 0.42);
        app.ctx.restore();
      }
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
        mapFog: app.mapFog,
      });
    }
    if (app.compendium && app.compendium.open) {
      drawCompendiumOverlay(app.ctx, app.viewW, app.viewH, app.compendium, {
        dt: drawDt,
        discoveredSet: app.worldState.discoveredCompendium,
        continent: app.continent,
        spriteBank: app.continent ? app.continent.spriteBank : null,
        hero: app.hero,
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
      if ((app.hero.shadowBlinkEmpowerTimer || 0) > 0) pills.push(`<span class="status-pill frost">逐影寒锋 ${app.hero.shadowBlinkEmpowerTimer.toFixed(1)}s</span>`);
      else if (app.hero.abilities && app.hero.abilities.shadowBlink && (app.hero.shadowBlinkCd || 0) > 0.05) pills.push(`<span class="status-pill">逐影 ${app.hero.shadowBlinkCd.toFixed(1)}s</span>`);
      if (app.hero.combat.drawReady) pills.push('<span class="status-pill">居合就绪</span>');
      if (app.hero.combat.riposteWindow > 0) pills.push('<span class="status-pill">反击窗</span>');
      if (app.hero.combat.emberTimer > 0) pills.push(`<span class="status-pill ember">燃锋 ${app.hero.combat.emberTimer.toFixed(1)}s</span>`);
      if (app.heroBuild && app.heroBuild.state.buffs.fireBladeTimer > 0) pills.push(`<span class="status-pill ember">赤硝刃 ${Math.ceil(app.heroBuild.state.buffs.fireBladeTimer)}s</span>`);
      if (app.heroBuild && app.heroBuild.state.buffs.calmTeaTimer > 0) pills.push(`<span class="status-pill">清心茶 ${Math.ceil(app.heroBuild.state.buffs.calmTeaTimer)}s</span>`);
      if ((app.hero.frostBladeTimer || 0) > 0) pills.push(`<span class="status-pill frost">寒霜刃 ${Math.ceil(app.hero.frostBladeTimer)}s</span>`);
      if (app.hero.crouching) pills.push(`<span class="status-pill">${tc ? '静步潜行' : '静步潜行 (Z)'}</span>`);
      if ((app.hero.windstrideBlend || 0) >= 0.55) pills.push('<span class="status-pill frost">踏风疾行</span>');
      if ((app.hero.oasisLightStepTimer || 0) > 0) pills.push(`<span class="status-pill frost">碧泉轻身 ${Math.ceil(app.hero.oasisLightStepTimer)}s</span>`);
      const allyCnt = app.continent && app.continent.citadelAllies ? app.continent.citadelAllies.getActiveAllyCount() : 0;
      if (allyCnt > 0 && !app.worldState.activeCave) pills.push(`<span class="status-pill ember">盟友助战 ×${allyCnt}</span>`);
      if (app.lockedTarget) pills.push(`<span class="status-pill">锁定 · ${app.lockedTarget.story?.shortName || app.lockedTarget.name || '敌兵'}</span>`);
      const tp = app.lastTerrainPhysics;
      const wHud = app.continent && app.continent.weather ? app.continent.weather.getState() : null;
      if (tp && !app.worldState.activeCave) {
        if (tp.nearWarmth) pills.push('<span class="status-pill ember">暖火驱寒</span>');
        if (tp.sheltered) pills.push('<span class="status-pill frost">避风掩护</span>');
        else if (tp.galePhase === 'surge') pills.push('<span class="status-pill frost">狂风劲吹</span>');
        else if (tp.galePhase === 'warn') pills.push('<span class="status-pill frost">朔风将至</span>');
        if (tp.frozenRiver) pills.push('<span class="status-pill frost">薄冰渡河</span>');
        else if (tp.onIce) pills.push('<span class="status-pill frost">冰面滑行</span>');
        if (tp.inQuicksand) pills.push('<span class="status-pill ember">流沙阻步</span>');
        if (tp.inDarkZone) pills.push('<span class="status-pill">暗渠阴翳</span>');
      }
      if (wHud && !app.worldState.activeCave) {
        if (wHud.hasActiveLightningThreat || (wHud.activeRodCount || 0) > 0) pills.push('<span class="status-pill danger">雷引破盾</span>');
        else if ((wHud.rainIntensity || 0) >= 0.35) pills.push('<span class="status-pill frost">雨润消音</span>');
        else if ((wHud.fogDensity || 0) >= 0.40) pills.push('<span class="status-pill">雾隐身形</span>');
      }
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
      const maxCap = getHeroThrowableMax(app.hero, spec.id);
      const cntTxt = maxCap === Infinity ? '∞' : `${th[spec.id] || 0}/${maxCap}`;
      const nextText = (app.touchControls && app.touchControls.isEnabled())
        ? `${spec.shortName} ${cntTxt}`
        : `${spec.shortName} ${cntTxt} · C/G`;
      if (hThrowableEl._lastTxt !== nextText) {
        hThrowableEl.textContent = nextText;
        hThrowableEl._lastTxt = nextText;
      }
    }
    if (zoneTagEl) {
      if (app.worldState.activeCave) {
        zoneTagEl.textContent = `${app.worldState.activeCave.def.name} · 室内`;
        if (weatherSealEl) weatherSealEl.style.display = 'none';
      } else {
        const basin = resolveBasinAtPoint(app.hero.x, app.hero.y);
        const elev = Number.isFinite(app.hero.terrainZ) ? app.hero.terrainZ : 0;
        let shortBasin = basin.name.split('·')[0].trim();
        if (app.continent && app.continent.inkSanctuaries) {
          const sAmb = app.continent.inkSanctuaries.sampleSanctuaryAmbience(app.hero.x, app.hero.y);
          if (sAmb.inSanctuary) {
            shortBasin = sAmb.id === 'sanctuary_crescent_oasis' ? '月牙绿洲' : '青绿竹海';
          }
        }
        const shortTime = getTimePreset(app.stage).label.slice(0, 2);
        zoneTagEl.textContent = `${shortBasin} · L${elev.toFixed(1)} · ${shortTime}`;
        if (weatherSealEl && app.continent && app.continent.weather) {
          const wSt = app.continent.weather.getState();
          const showLocalWeather = Boolean(wSt.currentId && wSt.currentId !== 'clear');
          weatherSealEl.style.display = showLocalWeather ? 'inline-flex' : 'none';
          if (showLocalWeather && weatherSealEl._lastW !== wSt.currentId) {
            weatherSealEl._lastW = wSt.currentId;
            weatherSealEl.textContent = wSt.glyph;
            weatherSealEl.dataset.w = wSt.currentId;
            weatherSealEl.title = `战区天象：${wSt.label}`;
          }
        }
      }
    }
    if (bossHudEl) {
      const caveBossNow = app.worldState.activeCave
        ? (app.worldState.activeCave.enemies || []).find((e) => e && e.isBoss && e.awake && e.animState !== 'dead' && !e.yielded && !e.standDown)
        : null;
      const hudBoss = caveBossNow || (bossFocus > 0 ? app.boss : null);
      if (caveBossNow && app.boss !== caveBossNow) {
        app.boss = caveBossNow;
        app.bossHpLag = caveBossNow.hp;
      }
      const showBoss = Boolean(!app.ui.onTitleScreen && hudBoss && hudBoss.awake && hudBoss.animState !== 'dead' && !hudBoss.yielded && !hudBoss.standDown);
      bossHudEl.classList.toggle('visible', showBoss);
      if (showBoss) {
        if (eHpFill) eHpFill.style.width = `${(hudBoss.hp / hudBoss.maxHp) * 100}%`;
        if (eHpLag)  eHpLag.style.width  = `${(app.bossHpLag / hudBoss.maxHp) * 100}%`;
        if (ePosFill) ePosFill.style.width = `${(hudBoss.posture / hudBoss.maxPosture) * 100}%`;
        if (bossNameEl) bossNameEl.textContent = hudBoss.name || '镇抚司悍将 · 裴骁';
        if (eStateTag) {
          eStateTag.textContent = hudBoss.archetype === 'chiwei'
            ? (hudBoss.inShadowStealth ? '遁影潜猎' : hudBoss.phase2 ? '血苇狂影' : '暗渠影主')
            : hudBoss.archetype === 'shen'
              ? ((hudBoss.combat?.activeMove?.isCounterStance)
                  ? '听风横剑 · 轻斩必见切'
                  : hudBoss.phase2 ? '断剑白雪 · 墨锋延刃' : '霜崖问剑 · 玄墨境')
              : hudBoss.archetype === 'yantuo'
                ? (hudBoss.phase2
                    ? (hudBoss.hp <= hudBoss.maxHp * 0.30
                        ? '焦土燃魂 · 召唤赤焰火尸 / 回血'
                        : (hudBoss.scorchChillTimer || 0) > 0
                          ? '焦土火海 · 霜气暂抑'
                          : '弃盾焚营 · 焦土火海 (回血)')
                    : (hudBoss.combat?.activeMove?.isBastionBrace)
                      ? `铁壁固守 · 反抽火雷破盾 (${hudBoss.shieldHp || 0}/4)`
                      : `玄铁重壁 · 盾甲 ${hudBoss.shieldHp || 0}/4`)
                : hudBoss.archetype === 'xiewujiu'
                  ? (hudBoss.phase3 ? '三境 · 独断赤沙' : hudBoss.phase2 ? '二境 · 血月裂穹' : '一境 · 镇抚玄墨')
                  : hudBoss.archetype === 'qinmo'
                    ? (hudBoss.animState === 'staggered' ? '破罡虚弱 · 可处决' : hudBoss.phase2 ? `御琴凌空 · 琴罡 ${Math.round(hudBoss.aegis)}%` : `琴罡护体 ${Math.round(hudBoss.aegis)}%`)
                    : (hudBoss.phase2 ? '陌刀狂势' : '镇关悍将');
        }
      }
    }
    const tFrameEnd = performance.now();
    const frameMs = tFrameEnd - t0;
    const profOverlayMs = Math.max(0, tFrameEnd - tEnt1);
    const totalFrameMs = tFrameEnd - tFrameStart;
    if (!app._perfFrame) app._perfFrame = {};
    app._perfFrame.totalMs = totalFrameMs;
    app._perfFrame.rafMs = rafDeltaMs;
    app._perfFrame.updateMs = profUpdateMs;
    app._perfFrame.terrainBakeMs = profTerrainBakeMs;
    app._perfFrame.terrainDrawMs = profTerrainDrawMs;
    app._perfFrame.entitiesMs = profEntitiesMs;
    app._perfFrame.overlayMs = profOverlayMs;
    app._perfFrame.zoom = effZoom;
    app._perfFrame.pendingChunks = profPendingChunks;
    if (fpsEl) fpsEl.textContent = `${Math.round(app.fpsSmooth)} FPS (${frameMs.toFixed(1)}ms)`;
  }

  const manualClock = createCombatClock();
  app.stepSingleFrame = (dtMs = STEP_MS) => {
    const fStart = performance.now();
    const tick = manualClock(Math.abs(dtMs - STEP_MS) < .001 ? STEP_MS : dtMs);
    for (let i = 0; i < tick.steps; i++) {
      frameCore(app.lastNow + STEP_MS, fStart, tick.interval, i === tick.steps - 1, tick.alpha);
    }
    if (!tick.steps) return;
    const afterStepMs = performance.now() - fStart;
    app.perfMonitor?.onAfterFrame?.(afterStepMs, app._perfFrame);
    app.onAfterFrame?.(afterStepMs, app._perfFrame);
  };
  app.frame = frame;
  app.startLoop = () => {
    app.lastNow = performance.now();
    requestAnimationFrame(frame);
  };
}
