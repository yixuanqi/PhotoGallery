// 余晖棚灯、败阵复活、首领战果与终局抉择流程（从 main.js 拆分）
import { INK } from '../render/brushEngine.js';
import { clamp, lerp } from '../core/math.js';
import { CLIFF_H } from '../terrain/continentSpec.js';
import { initActorHeight, LEGACY_ELEV_UNIT_PX } from '../physics/elevation.js';
import { beginAfterlightRest, setEnemyMurmur } from '../combat/enemyRig.js';
import { triggerHeroDeath } from '../combat/skeletonRig.js';
import {
  AFTERLIGHT_REST_SPOT,
  buildAfterlightWaypoints,
  isWalkableStagePoint,
  refillHeroThrowables,
  WORLD_BOUNDS,
} from '../world/worldStage.js';
import { BLADE_SCARS } from '../narrative/worldFacts.js';
import { REST_POINTS } from '../core/worldMemory.js';
import { CAMPFIRE_DEFS, DEFAULT_CAMPFIRE_ID } from '../core/saveMemory.js';
import { BOSS_STATES } from '../narrative/bossStateMachine.js';
import { buildFinalChoiceModalData, resolveEnding } from '../narrative/endingResolver.js';

export function installProgressionFlow(app) {
  const AFTERLIGHT_SURVIVOR_PRIORITY = ['raider', 'archer', 'spearman'];

  function selectAfterlightSurvivor() {
    const byArch = { raider: app.raiderSoldier, spearman: app.spearSoldier, archer: app.archerSoldier };
    for (const key of AFTERLIGHT_SURVIVOR_PRIORITY) {
      const g = byArch[key];
      if (g && g.animState !== 'dead') return g;
    }
    return null;
  }

  /** 校验并选取严格离屏且真实可站的入画起点（两端均校验，不满足则原位步行，绝不同屏瞬移） */
  function computeVerifiedOffscreenEntry(chosen) {
    const halfView = (app.viewW * 0.5) / (app._lastEffZoom || app.ui.zoom * (app.viewScale || 1));
    const targetCamX = clamp(
      app.hero.x + app.hero.faceSign * 75,
      WORLD_BOUNDS.x1 + halfView * 0.58,
      WORLD_BOUNDS.x2 - halfView * 0.52,
    );
    const visLeft = Math.min(app.camX, targetCamX) - halfView;
    const visRight = Math.max(app.camX, targetCamX) + halfView;
    const pad = 76;

    if (chosen.x > visRight + pad + 12) {
      const ex = visRight + pad;
      const ey = 516;
      if (ex < chosen.x && ex > visRight + 64 && isWalkableStagePoint(app.stage, ex, ey)) {
        return { x: ex, y: ey };
      }
    } else if (chosen.x < visLeft - pad - 12) {
      const wx = visLeft - pad;
      const wy = 516;
      if (wx > chosen.x && wx < visLeft - 64 && isWalkableStagePoint(app.stage, wx, wy)) {
        return { x: wx, y: wy };
      }
    }
    return null;
  }

  /** 点亮茶棚外沿冷灯（不抢镜头、不锁操控、不强制对白、不耗葫芦、不发数值、不写存档） */
  function activateAfterlight({ immediate = false } = {}) {
    app.stage.storyFlags.afterlightLit = true;
    const lamp = app.stage.props.find((p) => p.type === 'afterlight_lamp');
    if (lamp && immediate) lamp.litT = 1;
    const chosen = selectAfterlightSurvivor();
    if (chosen) {
      chosen.hiddenMigrated = false;
      app.worldFacts.set(`afterlight_host_${chosen.archetype}`, true);
      const offscreenEntry = immediate ? null : computeVerifiedOffscreenEntry(chosen);
      const startX = offscreenEntry ? offscreenEntry.x : chosen.x;
      const startY = offscreenEntry ? offscreenEntry.y : chosen.y;
      const waypoints = immediate
        ? null
        : buildAfterlightWaypoints(app.stage, startX, startY, AFTERLIGHT_REST_SPOT);
      beginAfterlightRest(chosen, {
        targetX: AFTERLIGHT_REST_SPOT.x,
        targetY: AFTERLIGHT_REST_SPOT.y,
        faceSign: AFTERLIGHT_REST_SPOT.faceSign,
        immediate,
        offscreenEntry,
        waypoints,
      });
    }
    if (!immediate) {
      app.audio.play('campfire_rest');
      if (lamp) app.spawnInkFlicks(lamp.x + 20, lamp.y - 52, 1, 8, '#f5c058', 0.45, 55);
    }
  }

  function onHeroDefeated(knockDir = -app.hero.faceSign) {
    if (app.ui.duelResult === 'lose') return;
    app.ui.duelResult = 'lose';
    app.hideLore();
    app.clearAllHeld();
    if (app.bossRematch && app.bossRematch.active) {
      finishBossRematch({ won: false, aborted: false });
      return;
    }
    triggerHeroDeath(app.hero, { knockX: knockDir * 210 });
    app.handleEffect({ type: 'hurt', x: app.hero.x, y: app.hero.y - 68, hitstop: 0.08, shake: 12, zoom: 0.04 });
    // 主角倒下后立即停掉所有存活敌人的连招、追击与亮光，绝不鞭尸
    for (const en of app.enemies) {
      if (en.hiddenMigrated || en.animState === 'dead') continue;
      en.combat.activeMove = null;
      en.activeArc = null;
      en.glintFlash = null;
      en.ai.guardTimer = 0;
      en.alertState = 'routine';
      en.suspicion = 0;
      en.animState = 'stalk';
      en.vx *= 0.2;
      en.vy = 0;
    }
    app.worldState.deathModalTimer = 1.15;
    const isTouchNow = Boolean(app.touchControls && app.touchControls.isEnabled());
    app.syncBanner(isTouchNow ? '命 陨 断 驿 · 轻 触 归 返 营 火' : '命 陨 断 驿 · 按 R 归 返 营 火');
  }

  /** 阵亡后回到最近歇脚营火重整（完整保留已悟残锋、线索与已破局状态，绝不粗暴清空整局进度！） */
  function respawnAtLastCampfire() {
    if (app.modalState) app.closeMemoryModal();
    app.clearAllHeld();
    app.worldState.activeCave = null;
    app.worldState.deathModalTimer = 0;
    const rp = CAMPFIRE_DEFS[app.worldState.lastRestPointId] || CAMPFIRE_DEFS[DEFAULT_CAMPFIRE_ID];
    app.ui.duelResult = null;
    app.syncBanner('');
    app.enterRegion(rp.id, { arriveX: rp.spawnX, arriveY: rp.spawnY, arriveFacing: 0, silentTitle: true });
    app.hero.hp = app.hero.maxHp;
    app.hero.posture = 0;
    app.hero.stamina = app.hero.maxStamina || 100;
    app.hero.gourds = Math.max(2, app.hero.gourds || 0);
    app.hero.animState = 'idle';
    app.hero.deathT = 0;
    app.heroHpLag = app.hero.maxHp;
    app.continent?.unregisterWeatherZone?.('boss_liuqinglan_rain');
    app.continent?.unregisterWeatherZone?.('boss_chile_gale');
    if (app.continent && app.continent.qinDemonBoss && app.continent.qinDemonBoss.boss.awake) {
      app.continent.qinDemonBoss.reset({ defeated: Boolean(app.worldFacts && app.worldFacts.has('boss_qinmo_defeated')) });
    }
    if (app.boss && app.boss.animState !== 'dead' && !app.boss.yielded) {
      app.boss.hp = app.boss.maxHp;
      app.boss.posture = 0;
      app.boss.awake = false;
      app.boss.alertState = 'routine';
      app.bossHpLag = app.boss.maxHp;
    }
    app.showSaveToast(`已于「${rp.label}」重整气息`, 2.6);
    return;
    app.hideLore();

    app.hero.x = rp.spawnX;
    app.hero.y = rp.spawnY;
    app.hero.vx = 0;
    app.hero.vy = 0;
    initActorHeight(app.hero, 0, 0, LEGACY_ELEV_UNIT_PX);
    app.hero.lastSafeX = rp.spawnX;
    app.hero.lastSafeY = rp.spawnY;
    app.hero.lastSafeElev = 0;
    app.hero.faceSign = rp.faceSign || 1;
    app.hero.facing = app.hero.faceSign === 1 ? 0 : Math.PI;
    app.hero.depthFacing = 0;
    app.hero.hp = app.hero.maxHp;
    app.hero.posture = 0;
    app.hero.stamina = app.hero.maxStamina || 100;
    app.hero.iframes = 0.8;
    app.hero.hitFlash = 0;
    app.hero.animState = 'idle';
    app.hero.deathT = 0;
    app.hero.dashTimer = 0;
    app.hero.activeArc = null;
    app.hero.combat.activeMove = null;
    app.hero.combat.charging = false;
    app.hero.combat.guardHeld = false;
    app.hero.combat.parryWindow = 0;
    app.hero.combat.riposteWindow = 0;
    app.hero.combat.drawHold = 0;
    app.hero.combat.drawReady = false;
    app.hero.combat.dashCooldown = 0;
    app.hero.combat.iaidoCooldown = 0;
    const minGourds = (app.hero.skills && app.hero.skills.shatterGuard) ? 4 : 2;
    app.hero.gourds = Math.max(minGourds, app.hero.gourds || 0);
    refillHeroThrowables(app.hero, { full: true });
    app.heroHpLag = app.hero.hp;

    // 清理残留投射物与火场，重置存活敌兵归位回满（已阵亡或已折印归顺者保持状态）
    if (app.stage) {
      if (app.stage.arrows) app.stage.arrows.length = 0;
      if (app.stage.darts) app.stage.darts.length = 0;
      if (app.stage.smokeClouds) app.stage.smokeClouds.length = 0;
      if (app.stage.hooks) app.stage.hooks.length = 0;
      if (app.stage.bombs) app.stage.bombs.length = 0;
      if (app.stage.swordWaves) app.stage.swordWaves.length = 0;
      if (app.stage.hazardStrikes) app.stage.hazardStrikes.length = 0;
      if (app.stage.fireZones) app.stage.fireZones.length = 0;
    }
    for (const en of app.enemies) {
      if (en.animState === 'dead' || en.standDown) continue;
      if (en.homeX != null) en.x = en.homeX;
      if (en.homeY != null) en.y = en.homeY;
      en.vx = 0;
      en.vy = 0;
      en.hp = en.maxHp;
      en.posture = 0;
      en.burnTimer = 0;
      en.oiledTimer = 0;
      en.frozenTimer = 0;
      en.stunTimer = 0;
      en.phase2 = false;
      en.phase3 = false;
      en.mercyTriggered = false;
      en.mercyLockTimer = 0;
      en.awake = false;
      en.alertState = 'routine';
      en.suspicion = 0;
      en.combat.activeMove = null;
      en.activeArc = null;
      en.glintFlash = null;
      en.animState = 'stalk';
      if (en.archetype === 'shieldman' || en.archetype === 'yantuo') {
        en.shieldIntact = true;
        en.shieldHp = en.archetype === 'yantuo' ? 3 : 2;
      }
      if (en.archetype === 'monolith') {
        en.steleIntact = true;
        en.steleHp = 2;
        en.berserkMode = false;
      }
    }
    app.bossHpLag = app.boss ? app.boss.hp : 0;
    app.camX = app.hero.x;
    app.camY = app.hero.y - 72;
    app.audio.play('campfire_rest');
    app.fx.healVignette = 0.55;
    app.spawnHealWisps(app.hero.x, app.hero.y - 36, 16);
    app.showSaveToast(`已归返「${rp.label}」重整刀势`, 2.6);
  }

  function openDeathChoiceModal() {
    const rp = CAMPFIRE_DEFS[app.worldState.lastRestPointId] || CAMPFIRE_DEFS[DEFAULT_CAMPFIRE_ID];
    app.openMemoryModal({
      title: '命陨断驿',
      desc: `刀势既折，可归返「${rp.label}」养伤再战（保留已悟残锋与江湖行迹），或从西口重开新程。`,
      selectedIdx: 0,
      options: [
        {
          label: `归返「${rp.label}」再起`,
          action: () => respawnAtLastCampfire(),
        },
        {
          label: '从西口重行古道（重开本局）',
          action: () => app.retryCurrentRun(),
        },
      ],
      onCancel: () => respawnAtLastCampfire(),
    });
  }

  function finalizeXiewujiuEnding(choicePath = 'slay') {
    const resolved = resolveEnding({
      choice: choicePath,
      bossStates: app.worldState.bossStates,
      facts: app.worldFacts,
    });
    app.worldFacts.set('ending_path', resolved.choice);
    app.worldFacts.set('ending_branch', resolved.endingBranch || resolved.choice);
    app.worldFacts.set('ending_completed', true);
    app.worldFacts.set('dawn_unlocked', true);
    if (resolved.trueEndingUnlocked) app.worldFacts.set('true_ending_unlocked', true);
    if (app.worldState.bossStates) {
      app.worldState.bossStates.xiewujiu = resolved.choice === 'expose' ? 'exposed' : BOSS_STATES.SLAIN;
    }
    // 终局后血月散尽、天光破晓（零重烘切至 dawn，开启全图自由游历）
    if (app.stage) app.stage.timeId = resolved.timeIdAfterEnding || 'dawn';
    app.syncCitadelGarrison?.();

    if (resolved.choice === 'expose') {
      app.audio.play('shrine_solve');
      app.fx.flashPulse = 0.42;
      app.fx.healVignette = 0.70;
      app.spawnShockwave(app.hero.x, app.hero.y - 42, { maxR: 165, color: INK.GOLD, heavy: true, duration: 0.46 });
      app.spawnHealWisps(app.hero.x, app.hero.y - 46, 28);
    } else {
      app.audio.play('execution');
      app.fx.shake = Math.max(app.fx.shake, 16);
      app.fx.inkContrastFlash = 0.72;
      app.spawnCutFlash(app.hero.x + app.hero.faceSign * 56, app.hero.y - 54, app.hero.faceSign, { heavy: true, execution: true, color: '#e02f24' });
      app.spawnInkFlicks(app.hero.x + app.hero.faceSign * 56, app.hero.y - 54, app.hero.faceSign, 28, INK.CINNABAR, 1.35, 86);
    }

    const seals = app.worldFacts.getEarnedSeals();
    const sealSummary = seals.length
      ? `江湖行迹（${seals.length} 印）：${seals.slice(0, 8).map((s) => s.label).join(' · ')}${seals.length > 8 ? ' …' : ''}`
      : '江湖行迹：孤刀直入，未留余印';
    const descText = `${resolved.epilogueText}\n\n${sealSummary}`;

    app.showAreaTitle(
      resolved.areaBanner || (resolved.choice === 'expose' ? '昭 雪 天 下' : '玄 墨 既 破'),
      resolved.subTitle || '',
      2.6,
      { seal: resolved.scrollSeal || (resolved.choice === 'expose' ? '明' : '斩') },
    );
    app.requestSaveAtRestPoint?.(app.worldState.lastRestPointId || 'camp_citadel_inner');
    openEndingModal({
      title: resolved.scrollTitle || resolved.title,
      portrait: 'hero',
      desc: descText,
    });
  }

  function openXiewujiuFinalChoiceModal() {
    app.clearAllHeld();
    const modal = buildFinalChoiceModalData({
      bossStates: app.worldState.bossStates,
      facts: app.worldFacts,
    });
    const opts = modal.options.map((o) => ({
      label: o.label,
      action: () => {
        app.closeMemoryModal();
        finalizeXiewujiuEnding(o.choice);
      },
    }));
    app.openMemoryModal({
      title: modal.title,
      portrait: 'xiewujiu',
      desc: modal.speech,
      selectedIdx: 0,
      options: opts,
      onCancel: null,
    });
  }

  function onXiewujiuDefeated() {
    if (app.worldFacts.has('boss_xiewujiu_defeated')) return;
    app.worldFacts.set('boss_xiewujiu_defeated', true);

    // 谢无咎败退后总坛残兵悉数弃械止戈，确保终局抉择演出不被残留战斗打断！
    for (const en of app.enemies) {
      if (en.animState === 'dead' || en.isBoss) continue;
      if (en.faction === 'citadel' || en.x >= 24600) {
        en.standDown = true;
        en.weaponGrounded = true;
        en.alertState = 'routine';
        en.suspicion = 0;
        en.combat.activeMove = null;
        en.activeArc = null;
        en.animState = 'stalk';
      }
    }
    app.syncCitadelGarrison?.();

    app.audio.play('parry_perfect');
    app.fx.healVignette = 0.55;
    app.fx.flashPulse = 0.32;
    app.spawnHealWisps(app.hero.x, app.hero.y - 46, 20);
    app.worldState.pendingEnding = { kind: 'final_choice' };
    app.worldState.endingModalTimer = 1.25;
  }

  function openEndingModal(cfg) {
    if (!cfg) return;
    if (cfg.kind === 'final_choice') {
      openXiewujiuFinalChoiceModal();
      return;
    }
    app.clearAllHeld();
    app.openMemoryModal({
      title: cfg.title,
      portrait: cfg.portrait || 'hero',
      desc: cfg.desc,
      selectedIdx: 0,
      options: [
        {
          label: '收刀留步 · 继续游历江湖',
          action: () => {
            app.closeMemoryModal();
          },
        },
        {
          label: '重行古道 · 开启新程',
          action: () => app.retryCurrentRun(),
        },
      ],
      onCancel: () => app.closeMemoryModal(),
    });
  }

  function standDownFaction(factionId, remark) {
    for (const en of app.enemies) {
      if (en.faction !== factionId || en.isBoss || en.animState === 'dead') continue;
      en.standDown = true;
      en.weaponGrounded = true;
      en.alertState = 'routine';
      en.suspicion = 0;
      en.combat.activeMove = null;
      en.activeArc = null;
      en.animState = 'stalk';
      if (remark && Math.hypot(en.x - app.hero.x, en.y - app.hero.y) < 920) {
        setEnemyMurmur(en, remark, 4.2);
      }
    }
  }

  function settleSparedBossRig(archetype, explicitRig = null) {
    const caveList = (app.worldState.activeCave && app.worldState.activeCave.enemies) || [];
    const rig = explicitRig
      || caveList.find((e) => e && e.archetype === archetype && e.animState !== 'dead')
      || (app.enemies || []).find((e) => e && e.archetype === archetype && e.animState !== 'dead');
    if (!rig) return;
    rig.yielded = true;
    rig.standDown = true;
    rig.weaponGrounded = true;
    rig.awake = false;
    rig.alertState = 'routine';
    rig.suspicion = 0;
    rig.burnTimer = 0;
    rig.oiledTimer = 0;
    rig.combat.activeMove = null;
    rig.activeArc = null;
    rig.glintFlash = null;
    rig.animState = 'stalk';
    rig.hp = 1;
  }

  function onYantuoDefeated({ spared = false, bossRig = null } = {}) {
    if (app.worldFacts.has('boss_yantuo_defeated')) return;
    app.heroBuild?.addIronShards(1);
    app.worldFacts.set('boss_yantuo_defeated', true);
    app.worldFacts.set('east_iron_gate_open', true);
    app.worldFacts.set('skill_shatter_guard', true);
    const allied = Boolean(spared);
    if (app.worldState.bossStates) {
      app.worldState.bossStates.yantuo = allied ? BOSS_STATES.SPARED_ALLIED : BOSS_STATES.SLAIN;
    }
    const yanRig = bossRig || (app.enemies || []).find((e) => e && e.archetype === 'yantuo') || null;
    if (yanRig) {
      yanRig.shieldIntact = false;
      yanRig.shieldHp = 0;
      yanRig.scorchedAuraProgress = 0;
    }
    if (Array.isArray(app.enemies)) {
      for (let fi = app.enemies.length - 1; fi >= 0; fi--) {
        if (app.enemies[fi] && app.enemies[fi].isFlameMinion) {
          app.enemies.splice(fi, 1);
        }
      }
    }
    if (allied) {
      settleSparedBossRig('yantuo', yanRig);
      if (yanRig) {
        setEnemyMurmur(yanRig, '“铁闸已启……去替边关弟兄讨个公道吧。”', 4.8, { allowInCombat: true });
      }
    }
    app.syncHeroSkillsFromFacts();
    app.hero.gourds = Math.min(4, (app.hero.gourds || 0) + 1);
    app.audio.play('parry_perfect');
    if (allied) {
      standDownFaction('east', '严将军既已认清假粮真相……我等不再替谢无咎卖命！');
    }
    app.syncCitadelGarrison?.();
    // 无字极简演出：推镜至东侧玄铁巨闸，亲眼目睹重闸缓缓对开，仅落 4 字朱印（零长条 Toast、零弹窗叠字！）
    if (!app.worldState.activeCave && app.continent) {
      app.worldState.ironGateAnimProgress = 0;
      let chainFired = false;
      let slamFired = false;
      const gateX = 24440;
      const gateY = 9600;
      const gateZ = 1.50;
      const played = app.startInkCutscene({
        x: app.hero.x,
        y: app.hero.y,
        zoomBoost: -0.06,
        panSpeed: 3.4,
        returnToHero: true,
        duration: 2.65,
        title: '',
        sub: '',
        seal: '',
        factKey: 'cinematic_iron_gate_open',
        onTick: (t) => {
          if (t >= 0.30) {
            app.cutsceneDir.targetX = gateX;
            app.cutsceneDir.targetY = gateY - gateZ * CLIFF_H;
          }
          if (t >= 0.88 && !chainFired) {
            chainFired = true;
            app.audio.play('rope_snap');
            app.spawnClash(gateX, gateY, { duration: 0.34, perfect: true });
          }
          if (t >= 0.88 && t <= 1.68) {
            const u = clamp((t - 0.88) / 0.80, 0, 1);
            app.worldState.ironGateAnimProgress = u * u * (3 - 2 * u);
          } else if (t > 1.68) {
            app.worldState.ironGateAnimProgress = 1;
            if (!slamFired) {
              slamFired = true;
              app.audio.play('ground_slam');
              app.fx.shake = Math.max(app.fx.shake, 12);
              app.spawnSlamDebris(gateX, gateY - 120, 1, true);
              app.spawnSlamDebris(gateX, gateY + 120, 1, true);
              app.spawnShockwave(gateX, gateY, { maxR: 155, color: INK.GOLD, heavy: true, duration: 0.50 });
              app.cutsceneDir.title = '铁 闸 已 开';
              app.cutsceneDir.seal = '启';
            }
          }
        },
        onDone: () => {
          app.worldState.ironGateAnimProgress = 1;
          app.persistWorldMemory?.();
        },
      });
      if (!played) {
        app.worldState.ironGateAnimProgress = 1;
        app.showAreaTitle('铁 闸 已 开', '', 2.1, { seal: '启' });
      }
    } else {
      app.worldState.ironGateAnimProgress = 1;
      app.showAreaTitle('铁 闸 已 开', '', 2.1, { seal: '启' });
    }
  }

  function onShenDefeated({ spared = false, bossRig = null } = {}) {
    if (app.worldFacts.has('boss_shen_defeated')) return;
    app.heroBuild?.addIronShards(1);
    app.worldFacts.set('boss_shen_defeated', true);
    app.worldFacts.set('skill_gale_blade', true);
    const allied = Boolean(spared);
    const shenRig = bossRig || (app.enemies || []).find((e) => e && e.archetype === 'shen') || null;
    if (shenRig) {
      shenRig.swordPlanted = true;
    }
    if (app.worldState.bossStates) {
      app.worldState.bossStates.shen = allied ? BOSS_STATES.SPARED_ALLIED : BOSS_STATES.SLAIN;
    }
    app.continent?.unregisterWeatherZone?.('boss_shen_blizzard');
    if (app.fx && app.fx.inkDomain && app.fx.inkDomain.active) {
      app.fx.inkDomain.expanding = false;
      app.fx.inkDomain.dissolving = true;
    }
    if (allied) {
      settleSparedBossRig('shen', shenRig);
      standDownFaction('cliff', '原来阁下正是沈剑师等候的故人……失礼了，请便！');
      if (shenRig) {
        setEnemyMurmur(shenRig, '“你这路刀势仍藏着沉沙旧风。断剑留此，去以霜风斩开东崖冰壁罢。”', 5.2, { allowInCombat: true });
      }
    }
    app.syncHeroSkillsFromFacts();
    app.syncCitadelGarrison?.();

    const swordX = 24204;
    const swordY = 5430;
    const midX = app.hero ? lerp(app.hero.x, swordX, 0.55) : swordX;
    const midY = app.hero ? lerp(app.hero.y, swordY, 0.55) : swordY;
    let plantedSfx = false;
    let sealed = false;

    const played = app.startInkCutscene({
      x: midX,
      y: midY,
      zoomBoost: 0.12,
      panSpeed: 3.2,
      returnToHero: true,
      duration: 2.60,
      title: '',
      sub: '',
      seal: '',
      factKey: 'cinematic_shen_leave_blank',
      onTick: (t) => {
        if (t >= 0.45 && !plantedSfx) {
          plantedSfx = true;
          app.audio?.play?.('shen_sword_plant', { pan: app.audioPanAt(swordX) });
          app.fx.shake = Math.max(app.fx.shake, 5.5);
          app.spawnInkFlicks?.(swordX, swordY - 22, -1, 16, '#d8f2fc', 1.15, 58);
        }
        if (t >= 1.15 && !sealed) {
          sealed = true;
          app.cutsceneDir.title = '霜 崖 剑 歇';
          app.cutsceneDir.seal = '定';
          app.cutsceneDir.sub = '';
        }
      },
      onDone: () => {
        app.persistWorldMemory?.();
      },
    });
    if (!played) {
      app.audio.play('shen_sword_plant');
      app.showAreaTitle('霜 崖 剑 歇', '', 2.1, { seal: '定' });
    }
    app.persistWorldMemory?.();
  }

  function onLiuqinglanDefeated({ spared = false, bossRig = null } = {}) {
    if (app.worldFacts.has('boss_liuqinglan_defeated')) return;
    app.worldFacts.set('boss_liuqinglan_defeated', true);
    app.heroBuild?.addIronShards(1);
    const allied = Boolean(spared);
    const lqlRig = bossRig || (app.enemies || []).find((e) => e && e.archetype === 'liuqinglan') || null;
    if (allied) {
      app.worldFacts.set('liuqinglan_spared', true);
      settleSparedBossRig('liuqinglan', lqlRig);
      standDownFaction('rainforest', '柳堂主既已收扇……雨林各寨不再阻拦！');
      if (lqlRig) {
        setEnemyMurmur(lqlRig, '“好俊的横刀！此去碧渊瘴散，药宗各寨任君通行。”', 4.8, { allowInCombat: true });
      }
    }
    app.continent?.unregisterWeatherZone?.('boss_liuqinglan_rain');
    if (app.worldState.bossStates) {
      app.worldState.bossStates.liuqinglan = allied ? BOSS_STATES.SPARED_ALLIED : BOSS_STATES.SLAIN;
    }
    app.audio?.play?.('parry_perfect');
    app.fx.flashPulse = Math.max(app.fx.flashPulse || 0, 0.24);
    app.fx.shake = Math.max(app.fx.shake || 0, 8.0);
    if (lqlRig) {
      app.spawnShockwave?.(lqlRig.x, lqlRig.y - 46, { maxR: 168, color: '#78f2bc', heavy: true, duration: 0.56 });
    }
    app.showAreaTitle('瘴 消 碧 渊', '', 2.6, { seal: '岚' });
    app.syncHeroSkillsFromFacts?.();
    app.persistWorldMemory?.();
  }


  function onChileWindlordDefeated({ spared = false, bossRig = null } = {}) {
    if (app.worldFacts.has('boss_chile_defeated')) return;
    app.worldFacts.set('boss_chile_defeated', true);
    app.heroBuild?.addIronShards(1);
    const allied = Boolean(spared);
    const cwRig = bossRig || (app.enemies || []).find((e) => e && e.archetype === 'chile_windlord') || null;
    if (allied) {
      app.worldFacts.set('chile_windlord_spared', true);
      settleSparedBossRig('chile_windlord', cwRig);
      standDownFaction('grassland', '呼延朔既已敛锋……草原各部不再阻拦！');
      if (cwRig) {
        setEnemyMurmur(cwRig, '“好痛快的一场顺风刀！此去牧野万里，长风皆为你让道。”', 4.8, { allowInCombat: true });
      }
    }
    if (Array.isArray(app.enemies)) {
      for (let i = app.enemies.length - 1; i >= 0; i--) {
        if (app.enemies[i] && app.enemies[i].isChileWolf) app.enemies.splice(i, 1);
      }
    }
    app.continent?.unregisterWeatherZone?.('boss_chile_gale');
    if (app.worldState.bossStates) {
      app.worldState.bossStates.chile_windlord = allied ? BOSS_STATES.SPARED_ALLIED : BOSS_STATES.SLAIN;
    }
    app.audio?.play?.('parry_perfect');
    app.fx.flashPulse = Math.max(app.fx.flashPulse || 0, 0.24);
    app.fx.shake = Math.max(app.fx.shake || 0, 8.5);
    if (cwRig) {
      app.spawnShockwave?.(cwRig.x, cwRig.y - 46, { maxR: 176, color: '#f2ca6e', heavy: true, duration: 0.56 });
    }
    app.showAreaTitle('长 风 归 寂', '', 2.6, { seal: '朔' });
    app.syncHeroSkillsFromFacts?.();
    app.persistWorldMemory?.();
  }

  function onThunderLordDefeated({ spared = false, bossRig = null } = {}) {
    if (app.worldFacts.has('boss_thunder_defeated')) return;
    app.worldFacts.set('boss_thunder_defeated', true);
    app.heroBuild?.addIronShards(1);
    const allied = Boolean(spared);
    const tlRig = bossRig || (app.enemies || []).find((e) => e && e.archetype === 'thunder_lord') || null;
    if (allied) {
      app.worldFacts.set('thunder_lord_spared', true);
      settleSparedBossRig('thunder_lord', tlRig);
      standDownFaction('thunder', '伏雷君既已收锋……雷台铜卒不再阻拦！');
      if (tlRig) {
        setEnemyMurmur(tlRig, '“好一柄引雷破势之刃！此去九霄云开，雷台为你让路。”', 4.8, { allowInCombat: true });
      }
    }
    if (app.worldState.bossStates) {
      app.worldState.bossStates.thunder_lord = allied ? BOSS_STATES.SPARED_ALLIED : BOSS_STATES.SLAIN;
    }
    app.audio?.play?.('parry_perfect');
    app.fx.flashPulse = Math.max(app.fx.flashPulse || 0, 0.26);
    app.fx.shake = Math.max(app.fx.shake || 0, 9.0);
    if (tlRig) {
      app.spawnShockwave?.(tlRig.x, tlRig.y - 46, { maxR: 184, color: '#d8c4ff', heavy: true, duration: 0.56 });
    }
    app.showAreaTitle('九 霄 雷 息', '', 2.6, { seal: '霆' });
    app.syncHeroSkillsFromFacts?.();
    app.persistWorldMemory?.();
  }

  function onChiweiDefeated({ spared = false, bossRig = null } = {}) {
    if (app.worldFacts.has('boss_chiwei_defeated')) return;
    app.heroBuild?.addIronShards(1);
    app.worldFacts.set('boss_chiwei_defeated', true);
    const allied = Boolean(spared);
    const caveRt = app.worldState.activeCave;
    const chiRig = bossRig || (caveRt && (caveRt.enemies || []).find((e) => e && e.archetype === 'chiwei')) || null;

    if (allied) {
      app.worldFacts.set('chiwei_spared', true);
      if (chiRig) {
        chiRig.inShadowStealth = false;
        chiRig.stealthAlpha = 1.0;
      }
      settleSparedBossRig('chiwei', chiRig);
      standDownFaction('canal', '赤苇娘子既已放行……暗渠流民谢过义士！');
      if (chiRig) {
        setEnemyMurmur(chiRig, '“暗渠无灯，活下来靠风声与水纹……这支竹哨，接着。”', 4.8, { allowInCombat: true });
      }
    } else if (chiRig) {
      chiRig.inShadowStealth = false;
      chiRig.stealthAlpha = 1.0;
    }
    if (app.worldState.bossStates) {
      app.worldState.bossStates.chiwei = allied ? BOSS_STATES.SPARED_ALLIED : BOSS_STATES.SLAIN;
    }
    app.syncCitadelGarrison?.();

    // 去模板化实景交接（零彩带流光、零发光假人！）：
    // 赤苇将腰间实体「无灯竹哨」随手抛落暗渠湿石，玩家亲手走过去按 E 拾起吹响即刻听风照破暗渠！
    if (caveRt && caveRt.id === 'cave_canal_crypt') {
      const fromX = chiRig ? chiRig.x : 610;
      const fromY = chiRig ? chiRig.y : 235;
      const hx = app.hero ? app.hero.x : 440;
      const hy = app.hero ? app.hero.y : 315;
      const toX = clamp(lerp(fromX, hx, 0.42), caveRt.bounds.x1 + 90, caveRt.bounds.x2 - 140);
      const toY = clamp(lerp(fromY, hy, 0.42) + 26, caveRt.bounds.y1 + 70, caveRt.bounds.y2 - 65);
      if (chiRig) chiRig.whistleDropped = true;

      const relic = {
        fromX,
        fromY,
        toX,
        toY,
        x: fromX,
        y: fromY,
        z: 34,
        rot: 0,
        elapsed: 0,
        flightDur: 0.72,
        landed: false,
        bouncePlayed: false,
        collected: false,
      };
      caveRt.whistleRelic = relic;
      const midX = lerp(fromX, toX, 0.55);
      const midY = lerp(fromY, toY, 0.55);
      let sealed = false;

      const played = app.startInkCutscene({
        x: midX,
        y: midY,
        zoomBoost: 0.12,
        panSpeed: 3.6,
        returnToHero: true,
        duration: 2.15,
        title: '',
        sub: '',
        seal: '',
        factKey: 'cinematic_chiwei_whistle_handoff',
        onTick: (t) => {
          if (t >= 0.20) {
            const fu = clamp((t - 0.20) / relic.flightDur, 0, 1);
            relic.x = lerp(relic.fromX, relic.toX, fu);
            relic.y = lerp(relic.fromY, relic.toY, fu);
            // 真实抛物线 + 触地小弹跳，纯物理质感！
            if (fu < 0.82) {
              const p1 = fu / 0.82;
              relic.z = Math.sin(p1 * Math.PI) * 52 + (1 - p1) * 28;
            } else {
              const p2 = (fu - 0.82) / 0.18;
              relic.z = Math.sin(p2 * Math.PI) * 11;
              if (!relic.bouncePlayed) {
                relic.bouncePlayed = true;
                app.audio?.play?.('pebble_land', { pan: app.audioPanAt(relic.toX) });
                caveRt.ripples?.push({ x: relic.toX, y: relic.toY + 4, maxR: 46, life: 0.85, maxLife: 0.85, bright: true });
              }
            }
            relic.rot = fu < 1 ? (fu * 7.8) : -0.32;
            if (fu >= 1) {
              relic.z = 0;
              relic.landed = true;
            }
          }
          if (t >= 1.02 && !sealed) {
            sealed = true;
            app.cutsceneDir.title = allied ? '赤 苇 息 影' : '暗 渠 断 影';
            app.cutsceneDir.seal = allied ? '止' : '断';
            app.cutsceneDir.sub = '';
          }
        },
        onDone: () => {
          relic.x = relic.toX;
          relic.y = relic.toY;
          relic.z = 0;
          relic.rot = -0.32;
          relic.landed = true;
          app.syncHeroSkillsFromFacts();
          app.persistWorldMemory?.();
        },
      });
      if (!played) {
        relic.x = relic.toX;
        relic.y = relic.toY;
        relic.z = 0;
        relic.rot = -0.32;
        relic.landed = true;
        app.showAreaTitle(allied ? '赤 苇 息 影' : '暗 渠 断 影', '', 2.0, { seal: allied ? '止' : '断' });
      }
      app.syncHeroSkillsFromFacts();
      app.persistWorldMemory?.();
      return;
    }

    // 户外兜底（防软锁）
    app.worldFacts.set('skill_shadow_sense', true);
    app.syncHeroSkillsFromFacts();
    app.audio.play('parry_perfect');
    app.fx.healVignette = 0.45;
    app.showAreaTitle('赤 苇 息 影', '', 2.1, { seal: '止' });
  }

  function onBossDefeated({ spared = false } = {}) {
    if (app.stage.storyFlags.bossDefeated || app.ui.duelResult === 'win') return;
    app.ui.duelResult = 'win';
    app.stage.storyFlags.bossDefeated = true;
    app.stage.storyFlags.reachedMainNode = true;
    const firstPlateauBreakthrough = !app.worldFacts.has('has_iron_decree');
    app.worldFacts.set('has_iron_decree', true);
    app.worldFacts.set('boss_defeated', true);
    if (spared) app.worldFacts.set('boss_spared', true);
    // 战罢立即消散裴骁二境局部赤沙风势，大世界回归零开销晴朗！
    app.continent?.unregisterWeatherZone?.('boss_peixiao_sandstorm');
    if (app.worldState.bossStates) {
      app.worldState.bossStates.pei = spared ? BOSS_STATES.SPARED_ALLIED : BOSS_STATES.SLAIN;
    }
    if (firstPlateauBreakthrough && app.heroBuild) app.heroBuild.addIronShards(2);
    const beacon = app.stage.props.find((p) => p.type === 'beacon');
    if (beacon) beacon.lit = true;
    for (const g of app.getCourtyardGuards()) {
      if (g.animState !== 'dead') {
        g.standDown = true;
        g.weaponGrounded = true;
        g.alertState = 'routine';
        g.suspicion = 0;
        g.combat.activeMove = null;
        g.activeArc = null;
        g.animState = 'stalk';
      }
    }
    app.syncFactsFromWorld();
    if (spared && app.boss) {
      app.boss.standDown = true;
      app.boss.yielded = true;
      app.boss.weaponGrounded = true;
      app.boss.alertState = 'routine';
      app.boss.awake = false;
      app.boss.animState = 'stalk';
      app.boss.hp = 1;
      app.bossHpLag = 0;
      app.audio.play('campfire_rest');
      app.fx.healVignette = 0.35;
      setEnemyMurmur(app.boss, '“这路断浪横刀……你竟还活着。”', 4.6, { allowInCombat: true });
    }

    // === 两幕无缝电影演出：第一幕「拔刀传承」（朱砂鎏金刀意入鞘解锁 K 键拔刀斩）-> 第二幕「东崖吊桥砸落」-> 无弹窗「拔刀试锋」引导 ===
    if (typeof app.startPeiIaidoInheritanceAndBridgeCutscene === 'function') {
      app.startPeiIaidoInheritanceAndBridgeCutscene(app.boss, {
        spared,
        firstPlateauBreakthrough,
      });
    } else {
      app.worldFacts.set('ability_iaido', true);
      app.syncHeroSkillsFromFacts?.();
      app.worldState.bridgeAnimProgress = 1;
      app.showAreaTitle(spared ? '折 印 留 锋' : '断 驿 已 破', '', 2.1, { seal: '启' });
    }
  }

  // ==================== Phase G (N4): 营火「试剑台（Boss Rematch）」独立快照重战 ====================
  const BOSS_REMATCH_SPECS = Object.freeze([
    { key: 'pei',            factKey: 'boss_defeated',            archetype: 'general',        name: '镇抚司悍将 · 裴骁',     shortName: '裴骁',   heroX: 13320, heroY: 9600,  bossX: 13520, bossY: 9600 },
    { key: 'qinmo',          factKey: 'boss_qinmo_defeated',      isQinDemon: true,            name: '青绿竹海 · 琴魔素商',   shortName: '素商',   heroX: 21400, heroY: 13240, bossX: 21400, bossY: 13080 },
    { key: 'shen',           factKey: 'boss_shen_defeated',       archetype: 'shen',           name: '断碑剑宗 · 沈孤鸿',     shortName: '沈孤鸿', heroX: 24020, heroY: 5460,  bossX: 24210, bossY: 5450 },
    { key: 'yantuo',         factKey: 'boss_yantuo_defeated',     archetype: 'yantuo',         name: '镇关铁壁 · 严拓',       shortName: '严拓',   heroX: 23940, heroY: 9600,  bossX: 24140, bossY: 9600 },
    { key: 'liuqinglan',     factKey: 'boss_liuqinglan_defeated', archetype: 'liuqinglan',     name: '碧渊瘴主 · 柳青岚',     shortName: '柳青岚', heroX: 43560, heroY: 29410, bossX: 43760, bossY: 29400 },
    { key: 'chile_windlord', factKey: 'boss_chile_defeated',      archetype: 'chile_windlord', name: '敕勒长风主 · 呼延朔',   shortName: '呼延朔', heroX: 17640, heroY: 29185, bossX: 17840, bossY: 29185 },
    { key: 'thunder_lord',   factKey: 'boss_thunder_defeated',    archetype: 'thunder_lord',   name: '九霄伏雷君 · 陆沧霆',   shortName: '陆沧霆', heroX: 45960, heroY: 11810, bossX: 46180, bossY: 11800 },
    { key: 'xiewujiu',       factKey: 'boss_xiewujiu_defeated',   archetype: 'xiewujiu',       name: '玄墨大都督 · 谢无咎',   shortName: '谢无咎', heroX: 29420, heroY: 9600,  bossX: 29615, bossY: 9600 },
  ]);

  function getUnlockedRematchBosses() {
    if (!app.worldFacts) return [];
    return BOSS_REMATCH_SPECS.filter((sp) => app.worldFacts.has(sp.factKey));
  }

  function clearStageProjectilesForRematch() {
    if (!app.stage) return;
    if (app.stage.arrows) app.stage.arrows.length = 0;
    if (app.stage.darts) app.stage.darts.length = 0;
    if (app.stage.smokeClouds) app.stage.smokeClouds.length = 0;
    if (app.stage.hooks) app.stage.hooks.length = 0;
    if (app.stage.bombs) app.stage.bombs.length = 0;
    if (app.stage.swordWaves) app.stage.swordWaves.length = 0;
    if (app.stage.hazardStrikes) app.stage.hazardStrikes.length = 0;
    if (app.stage.fireZones) app.stage.fireZones.length = 0;
  }

  function startBossRematch(bossKey, originRestId = null) {
    const spec = BOSS_REMATCH_SPECS.find((sp) => sp.key === bossKey);
    if (!spec || !app.hero) return { ok: false, error: `Unknown rematch boss: ${bossKey}` };
    if (app.worldState.activeCave) app.exitCaveToContinent?.();
    if (app.modalState) app.closeMemoryModal?.();
    app.clearAllHeld?.();

    const originCampId = originRestId || app.worldState.lastRestPointId || DEFAULT_CAMPFIRE_ID;
    const snapshot = {
      originRestId: originCampId,
      heroX: app.hero.x,
      heroY: app.hero.y,
      heroFacing: app.hero.facing || 0,
      heroHp: app.hero.hp,
      heroGourds: app.hero.gourds,
      timeId: app.stage ? app.stage.timeId : 'dusk',
      bossKey: spec.key,
      bossPrev: null,
      bossRigRef: null,
    };

    clearStageProjectilesForRematch();
    app.hero.x = spec.heroX;
    app.hero.y = spec.heroY;
    app.hero.vx = 0;
    app.hero.vy = 0;
    app.hero.facing = 0;
    app.hero.faceSign = 1;
    app.hero.hp = app.hero.maxHp;
    app.hero.posture = 0;
    app.hero.stamina = app.hero.maxStamina || 100;
    app.hero.gourds = Math.max(app.hero.maxGourds || 3, app.hero.gourds || 0);
    app.hero.animState = 'idle';
    app.hero.iframes = 0;
    app.heroHpLag = app.hero.maxHp;
    if (app.continent && app.continent.heightCache) {
      app.hero.terrainZ = app.continent.heightCache.sampleZ(spec.heroX, spec.heroY);
    }
    app.syncActiveStage?.();

    if (spec.isQinDemon) {
      app.bossRematch = { active: true, bossKey: spec.key, label: spec.name, shortName: spec.shortName, snapshot };
      app.startQinDemonDuel?.({ rematch: true });
      app.snapCameraToHero?.();
      return { ok: true, bossKey: spec.key, label: spec.name };
    }

    const rig = (app.enemies || []).find((e) => e && e.archetype === spec.archetype);
    if (!rig) {
      app.hero.x = snapshot.heroX;
      app.hero.y = snapshot.heroY;
      app.syncActiveStage?.();
      return { ok: false, error: `Boss rig not found: ${spec.archetype}` };
    }

    snapshot.bossRigRef = rig;
    snapshot.bossPrev = {
      x: rig.x,
      y: rig.y,
      hp: rig.hp,
      posture: rig.posture,
      animState: rig.animState,
      standDown: Boolean(rig.standDown),
      yielded: Boolean(rig.yielded),
      hiddenMigrated: Boolean(rig.hiddenMigrated),
      awake: Boolean(rig.awake),
      alertState: rig.alertState,
      phase2: Boolean(rig.phase2),
      phase3: Boolean(rig.phase3),
      bladeLen: rig.bladeLen,
      shieldIntact: rig.shieldIntact,
      shieldHp: rig.shieldHp,
      miasmaShield: rig.miasmaShield,
      miasmaShieldActive: rig.miasmaShieldActive,
    };

    rig.hiddenMigrated = false;
    rig.standDown = false;
    rig.yielded = false;
    rig.awake = true;
    rig.alertState = 'combat';
    rig.animState = 'stalk';
    rig.x = spec.bossX;
    rig.y = spec.bossY;
    rig.vx = 0;
    rig.vy = 0;
    rig.faceSign = -1;
    rig.facing = Math.PI;
    rig.hp = rig.maxHp;
    rig.posture = 0;
    rig.staggerTimer = 0;
    rig.stunTimer = 0;
    rig.phase2 = false;
    rig.phase3 = false;
    rig.phaseInvulnTimer = 0;
    rig.mercyTriggered = false;
    rig.mercyLockTimer = 0;
    rig.combat.activeMove = null;
    rig.activeArc = null;
    rig.bladeLen = rig.profile?.bladeLen || rig.bladeLen;
    if (rig.archetype === 'yantuo') {
      rig.shieldIntact = true;
      rig.shieldHp = 4;
    }
    if (rig.archetype === 'liuqinglan') {
      rig.miasmaShield = rig.maxMiasmaShield || 100;
      rig.miasmaShieldActive = true;
      rig.miasmaShieldRegenCd = 0;
    }
    if (rig.m3Stats) {
      for (const k of Object.keys(rig.m3Stats)) rig.m3Stats[k] = 0;
    }

    app.boss = rig;
    app.bossHpLag = rig.hp;
    app.bossRematch = { active: true, bossKey: spec.key, label: spec.name, shortName: spec.shortName, snapshot };
    app.snapCameraToHero?.();
    app.audio.play('blood_moon');
    app.showAreaTitle(`试 剑 · ${spec.shortName}`, '独立试剑快照 · 战毕原位归还', 2.4, { seal: '剑' });
    return { ok: true, bossKey: spec.key, label: spec.name, bossHp: rig.hp };
  }

  function finishBossRematch({ won = false, aborted = false } = {}) {
    const rm = app.bossRematch;
    if (!rm || !rm.active) return { ok: false, error: 'No active boss rematch' };
    const snap = rm.snapshot;
    app.bossRematch = null;
    if (app.modalState) app.closeMemoryModal?.();
    app.clearAllHeld?.();
    clearStageProjectilesForRematch();

    if (app.fx && app.fx.inkDomain) {
      app.fx.inkDomain.active = false;
      app.fx.inkDomain.expanding = false;
      app.fx.inkDomain.dissolving = false;
      app.fx.inkDomain.progress = 0;
    }
    app.continent?.unregisterWeatherZone?.('boss_shen_blizzard');
    app.continent?.unregisterWeatherZone?.('boss_liuqinglan_rain');
    app.continent?.unregisterWeatherZone?.('boss_chile_gale');
    app.continent?.unregisterWeatherZone?.('boss_peixiao_sandstorm');

    if (snap.bossKey === 'qinmo' && app.continent && app.continent.qinDemonBoss) {
      app.continent.qinDemonBoss.reset({ defeated: Boolean(app.worldFacts && app.worldFacts.has('boss_qinmo_defeated')) });
    } else if (snap.bossRigRef && snap.bossPrev) {
      const rig = snap.bossRigRef;
      const prev = snap.bossPrev;
      rig.x = prev.x;
      rig.y = prev.y;
      rig.vx = 0;
      rig.vy = 0;
      rig.hp = prev.hp;
      rig.posture = prev.posture;
      rig.animState = prev.animState;
      rig.standDown = prev.standDown;
      rig.yielded = prev.yielded;
      rig.hiddenMigrated = prev.hiddenMigrated;
      rig.awake = prev.awake;
      rig.alertState = prev.alertState;
      rig.phase2 = prev.phase2;
      rig.phase3 = prev.phase3;
      rig.bladeLen = prev.bladeLen;
      if (prev.shieldIntact !== undefined) rig.shieldIntact = prev.shieldIntact;
      if (prev.shieldHp !== undefined) rig.shieldHp = prev.shieldHp;
      if (prev.miasmaShield !== undefined) rig.miasmaShield = prev.miasmaShield;
      if (prev.miasmaShieldActive !== undefined) rig.miasmaShieldActive = prev.miasmaShieldActive;
      rig.combat.activeMove = null;
      rig.activeArc = null;
    }

    if (app.stage && snap.timeId) app.stage.timeId = snap.timeId;
    app.ui.duelResult = null;
    app.syncBanner?.('');
    if (app.hero) {
      app.hero.x = snap.heroX;
      app.hero.y = snap.heroY;
      app.hero.vx = 0;
      app.hero.vy = 0;
      app.hero.facing = snap.heroFacing;
      app.hero.hp = app.hero.maxHp;
      app.hero.posture = 0;
      app.hero.stamina = app.hero.maxStamina || 100;
      app.hero.gourds = Math.max(snap.heroGourds || 0, app.hero.maxGourds || 3);
      app.hero.animState = 'idle';
      app.hero.deathT = 0;
      app.hero.iframes = 0;
      app.heroHpLag = app.hero.maxHp;
      if (app.continent && app.continent.heightCache) {
        app.hero.terrainZ = app.continent.heightCache.sampleZ(snap.heroX, snap.heroY);
      }
    }
    app.lockedTarget = null;
    app.syncActiveStage?.();
    app.snapCameraToHero?.();
    app.audio.play(won ? 'shrine_solve' : 'campfire_rest');
    app.fx.healVignette = 0.45;
    app.showAreaTitle(
      won ? '试 剑 既 毕' : (aborted ? '归 返 营 火' : '试 剑 暂 歇'),
      '',
      2.2,
      { seal: won ? '胜' : '归' },
    );
    return {
      ok: true,
      won: Boolean(won),
      aborted: Boolean(aborted),
      restoredX: Math.round(app.hero ? app.hero.x : 0),
      restoredY: Math.round(app.hero ? app.hero.y : 0),
    };
  }

  app.selectAfterlightSurvivor = selectAfterlightSurvivor;
  app.computeVerifiedOffscreenEntry = computeVerifiedOffscreenEntry;
  app.activateAfterlight = activateAfterlight;
  app.onHeroDefeated = onHeroDefeated;
  app.respawnAtLastCampfire = respawnAtLastCampfire;
  app.openDeathChoiceModal = openDeathChoiceModal;
  app.finalizeXiewujiuEnding = finalizeXiewujiuEnding;
  app.openXiewujiuFinalChoiceModal = openXiewujiuFinalChoiceModal;
  app.onXiewujiuDefeated = onXiewujiuDefeated;
  app.openEndingModal = openEndingModal;
  app.standDownFaction = standDownFaction;
  app.onYantuoDefeated = onYantuoDefeated;
  app.onShenDefeated = onShenDefeated;
  app.onChiweiDefeated = onChiweiDefeated;
  app.onLiuqinglanDefeated = onLiuqinglanDefeated;
  app.onChileWindlordDefeated = onChileWindlordDefeated;
  app.onThunderLordDefeated = onThunderLordDefeated;
  app.onBossDefeated = onBossDefeated;
  app.getUnlockedRematchBosses = getUnlockedRematchBosses;
  app.startBossRematch = startBossRematch;
  app.finishBossRematch = finishBossRematch;
}
