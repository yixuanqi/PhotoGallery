// 余晖棚灯、败阵复活、首领战果与终局抉择流程（从 main.js 拆分）
import { INK } from '../render/brushEngine.js';
import { clamp } from '../core/math.js';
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
    const halfView = (app.viewW * 0.5) / app.ui.zoom;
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
    app.syncBanner('命 陨 断 驿 · 按 R 归 返 营 火');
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
    app.worldFacts.set('ending_completed', true);
    app.worldFacts.set('dawn_unlocked', true);
    if (resolved.trueEndingUnlocked) app.worldFacts.set('true_ending_unlocked', true);
    if (app.worldState.bossStates) {
      app.worldState.bossStates.xiewujiu = resolved.choice === 'expose' ? BOSS_STATES.SPARED_ALLIED : BOSS_STATES.SLAIN;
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
      resolved.choice === 'expose' ? '昭 雪 天 下' : '立 斩 玄 墨',
      resolved.subTitle,
      4.6,
    );
    app.requestSaveAtRestPoint?.(app.worldState.lastRestPointId || 'camp_citadel_inner');
    openEndingModal({
      title: resolved.title,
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
            app.showSaveToast('总坛血月已散，仍可自由游历十二疆域', 3.0);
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
    if (allied) settleSparedBossRig('yantuo', bossRig);
    app.syncHeroSkillsFromFacts();
    app.hero.gourds = Math.min(4, (app.hero.gourds || 0) + 1);
    app.audio.play('parry_perfect');
    app.fx.healVignette = 0.48;
    app.spawnHealWisps(app.hero.x, app.hero.y - 42, 18);
    if (allied) {
      standDownFaction('east', '严将军既已认清假粮真相……我等不再替谢无咎卖命！');
    }
    app.syncCitadelGarrison?.();
    app.showSaveToast(
      allied
        ? '已悟「震甲焚雷」· 铁闸已开，严拓结盟并撤去总坛正门玄铁盾阵！（酒葫芦 +1，玄铁碎锋 +1）'
        : '已悟「震甲焚雷」· 铁闸关已破，可登百级玄石阶强攻总坛正门！（酒葫芦 +1，玄铁碎锋 +1）',
      4.2,
    );
    app.showAreaTitle('铁 闸 既 破', allied ? '严拓结盟 · 正门盾撤' : '斩破铁壁 · 直趋玄石阶', 3.8);
    const scar = BLADE_SCARS.skill_shatter_guard;
    if (scar) {
      app.showLore({ kind: 'boss_yield', ref: null, x: app.hero.x, y: app.hero.y, title: scar.title, lines: scar.lines, freeWalk: true });
    }
  }

  function onShenDefeated({ spared = false, bossRig = null } = {}) {
    if (app.worldFacts.has('boss_shen_defeated')) return;
    app.heroBuild?.addIronShards(1);
    app.worldFacts.set('boss_shen_defeated', true);
    app.worldFacts.set('skill_gale_blade', true);
    const allied = Boolean(spared);
    if (app.worldState.bossStates) {
      app.worldState.bossStates.shen = allied ? BOSS_STATES.SPARED_ALLIED : BOSS_STATES.SLAIN;
    }
    if (allied) {
      app.worldFacts.set('dropped_cliff_zipline', true);
      settleSparedBossRig('shen', bossRig);
      standDownFaction('cliff', '原来阁下正是沈剑师等候的故人……失礼了，请便！');
    }
    app.syncHeroSkillsFromFacts();
    app.syncCitadelGarrison?.();
    app.audio.play('parry_perfect');
    app.fx.healVignette = 0.45;
    app.spawnHealWisps(app.hero.x, app.hero.y - 42, 18);
    app.showSaveToast(
      allied
        ? '已悟剑冢真意 · 「驭风断刃」（北崖长索已放，总坛弓手减半，断碑宗息戈）'
        : '已悟剑冢真意 · 「驭风断刃」（北崖长索永封，可沿东北雪麓归返东线）',
      3.8,
    );
    app.showAreaTitle('霜 崖 问 剑', allied ? '长索已放 · 弓手减半' : '断剑绝崖 · 雪麓归东', 3.8);
    const scar = BLADE_SCARS.skill_gale_blade;
    if (scar) {
      app.showLore({ kind: 'boss_yield', ref: null, x: app.hero.x, y: app.hero.y, title: scar.title, lines: scar.lines, freeWalk: true });
    }
  }

  function onChiweiDefeated({ spared = false, bossRig = null } = {}) {
    if (app.worldFacts.has('boss_chiwei_defeated')) return;
    app.heroBuild?.addIronShards(1);
    app.worldFacts.set('boss_chiwei_defeated', true);
    app.worldFacts.set('skill_shadow_sense', true);
    const allied = Boolean(spared);
    if (allied) {
      app.worldFacts.set('chiwei_spared', true);
      settleSparedBossRig('chiwei', bossRig);
      standDownFaction('canal', '赤苇娘子既已放行……暗渠流民谢过义士！');
    }
    if (app.worldState.bossStates) {
      app.worldState.bossStates.chiwei = allied ? BOSS_STATES.SPARED_ALLIED : BOSS_STATES.SLAIN;
    }
    app.syncHeroSkillsFromFacts();
    app.syncCitadelGarrison?.();
    app.audio.play('parry_perfect');
    app.fx.healVignette = 0.45;
    app.spawnHealWisps(app.hero.x, app.hero.y - 42, 18);
    app.showSaveToast(
      allied
        ? '已悟暗渠真意 · 「听风潜影」（赤苇结盟，可启分洪总闸淹毁总坛火药库！）'
        : '已悟暗渠真意 · 「听风潜影」（仅可启东侧检修闸通行，无法分洪总坛）',
      3.6,
    );
    app.showAreaTitle('赤 苇 息 影', allied ? '结盟分洪可启' : '暗渠独行 · 检修闸通', 3.8);
    const scar = BLADE_SCARS.skill_shadow_sense;
    if (scar) {
      app.showLore({ kind: 'boss_yield', ref: null, x: app.hero.x, y: app.hero.y, title: scar.title, lines: scar.lines, freeWalk: true });
    }
  }

  function onBossDefeated({ spared = false } = {}) {
    if (app.stage.storyFlags.bossDefeated || app.ui.duelResult === 'win') return;
    app.ui.duelResult = 'win';
    app.stage.storyFlags.bossDefeated = true;
    app.stage.storyFlags.reachedMainNode = true;
    const firstPlateauBreakthrough = !app.worldFacts.has('has_iron_decree');
    app.worldFacts.set('has_iron_decree', true);
    app.worldFacts.set('boss_defeated', true);
    app.worldFacts.set('ability_iaido', true);
    if (spared) app.worldFacts.set('boss_spared', true);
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
      app.showLore({
        kind: 'boss_mercy',
        ref: app.boss,
        x: app.boss.x,
        y: app.boss.y,
        freeWalk: true,
        title: '折印留锋 · 裴骁认刀',
        lines: [
          '你收刀归鞘，只取走裴骁腰间半枚百户残印。裴骁单膝拄刀，忽地盯住你刀柄暗纹：',
          '“这路断浪横刀，是三年前沉沙谷押粮死士的绝学……你竟还活着！你怀里那纸悬名录，根本是镇抚司玄墨卫借你之手灭口的催命单！”',
          '（赤沙断驿幸存旧部已散入四方荒野，往西风沙口、北碑林或南干河床游历，或可再逢故人。）',
        ],
      });
      app.showAreaTitle('折 印 留 锋', '沉沙启幕', 4.2);
    } else {
      app.showAreaTitle('此 间 风 止', '悬墨已定', 4.2);
    }
    if (firstPlateauBreakthrough) {
      app.startInkCutscene({
        x: app.hero.x + 120, y: app.hero.y - 24, zoomBoost: 0.10, duration: 2.2,
        title: '断 驿 既 破 · 四 海 初 开',
        sub: '已得断驿铁令 · 东崖吊桥与三面绝壁降索已全部放通 · 获玄铁碎锋 ×2',
        factKey: 'cinematic_great_plateau_open',
      });
      app.showSaveToast('已得断驿铁令！东崖吊桥已落、三面降索已启，四方大世界正式敞开！', 4.6);
    }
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
  app.onBossDefeated = onBossDefeated;
}
