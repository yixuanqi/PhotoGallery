// Step 4 · 通用 Boss 能力传承过场演出 + 「逐影瞬移」玩家新能力与竹海上手试炼
// 设计目标：
// 1) 为所有 Boss 建立统一的「能力传承过场 -> 视觉化实机试炼 -> 永久解锁」范式；
// 2) 击败琴魔 · 素商后触发 4.2s 无字/极简水墨传影过场（青碧仙帛灵丝自素商离体缠绕主角双袖与横刀 -> 落四字朱印「逐 影 传 承」）；
// 3) 过场结束无缝衔接地景化 2 步竹海上手引导（穿影入环 -> 逐影绕背斩碎青墨幻影），无长弹窗打断；
// 4) 永久赋予玩家「逐影瞬移」（I 键 / 鼠标右键）：265px 穿影跃迁（严格遵循 2.5D 悬崖与墙体安全校验）+ 锁定/正前目标智能绕背 + 1.35s「逐影寒锋」破防增伤！

import { clamp, lerp } from '../core/math.js';
import { CLIFF_H } from '../terrain/continentSpec.js';
import { INK } from '../render/brushEngine.js';
import { moveActorOnHeightfield } from '../physics/heightMovement.js';
import { syncActorHeightMirrors } from '../physics/elevation.js';
import { buildFactsProxy } from '../world/continentWorld.js';

const CONTINUOUS_CLIFF_H = CLIFF_H;
const PENTATONIC_GLYPHS = Object.freeze(['宫', '商', '角', '徵', '羽']);
const IAIDO_GLYPHS = Object.freeze(['拔', '刀', '一', '闪', '锋']);

export function installAbilityInheritance(app) {
  const ritual = {
    active: false,
    id: null,
    theme: 'qinmo', // 'qinmo' (青墨玉光) | 'peixiao' (朱砂赤金刀意)
    elapsed: 0,
    duration: 4.2,
    fromX: 0,
    fromY: 0,
    fromZ: 0,
    toX: 0,
    toY: 0,
    toZ: 0,
    merged: false,
    wisps: [],
  };

  // 裴骁东崖演武坪 2 步「拔刀试锋」上手引导状态（'none' | 'iaido_single' | 'iaido_pierce_pair'）
  const iaidoTrial = {
    active: false,
    step: 'none',
    elapsed: 0,
    stepGraceTimer: 0,
    anchorX: 13460,
    anchorY: 9600,
    targets: [], // { x, y, z, alive, hitFlash }
  };

  const blinkTraces = [];

  const trial = {
    active: false,
    step: 'none',
    elapsed: 0,
    anchorX: 21450,
    anchorY: 13120,
    ringX: 21450,
    ringY: 13120,
    ringZ: 0,
    phantom: null,
    shatterParticles: [],
  };

  function sampleWorldZ(wx, wy) {
    if (app.worldState.activeCave || !app.continent || !app.continent.heightCache) return 0;
    const hc = app.continent.heightCache;
    const z = hc.sampleZIfReady ? hc.sampleZIfReady(wx, wy) : hc.sampleZ(wx, wy);
    return Number.isFinite(z) ? z : (app.hero ? (app.hero.terrainZ || 0) : 0);
  }

  function resetInheritanceVisuals() {
    ritual.active = false;
    ritual.id = null;
    ritual.theme = 'qinmo';
    ritual.wisps.length = 0;
    blinkTraces.length = 0;
    trial.active = false;
    trial.step = 'none';
    trial.phantom = null;
    trial.shatterParticles.length = 0;
    iaidoTrial.active = false;
    iaidoTrial.step = 'none';
    iaidoTrial.targets.length = 0;
  }

  /** 在竹海东侧平坦清坪上遴选安全试炼落点（严格避开木拱桥、九曲清溪与听琴水榭柱基！） */
  function pickCleanClearingSpot(preferredDist = 185, needBackstabClearance = false) {
    const hero = app.hero;
    const sanc = app.continent && app.continent.inkSanctuaries;
    const isSpotClear = (wx, wy) => {
      // 严守东侧竹海清坪范围，远离西侧拱桥 (21400, 13062) 与北侧水榭 (21710, 12968)
      if (wx < 21495 || wx > 21740 || wy < 13010 || wy > 13265) return false;
      if (Math.hypot((wx - 21400) / 145, (wy - 13065) / 92) < 1.0) return false;
      if (Math.hypot((wx - 21710) / 118, (wy - 12965) / 96) < 1.0) return false;
      if (sanc && typeof sanc.sampleBambooWater === 'function') {
        if (sanc.sampleBambooWater(wx, wy) > 0.04) return false;
        if (sanc.sampleBambooWater(wx - 26, wy) > 0.06 || sanc.sampleBambooWater(wx + 26, wy) > 0.06) return false;
      }
      return true;
    };

    const candidates = [
      [21610, 13145],
      [21565, 13055],
      [21655, 13085],
      [21595, 13215],
      [21530, 13130],
      [21680, 13175],
      [21635, 13035],
    ];
    let best = null;
    let bestScore = -1e9;
    for (let i = 0; i < candidates.length; i++) {
      const [cx, cy] = candidates[i];
      if (!isSpotClear(cx, cy)) continue;
      const d = hero ? Math.hypot(cx - hero.x, cy - hero.y) : preferredDist;
      if (hero && d < 110) continue;
      let backBonus = 0;
      if (needBackstabClearance && hero) {
        const ang = Math.atan2(cy - hero.y, cx - hero.x);
        const bx = cx + Math.cos(ang) * 68;
        const by = cy + Math.sin(ang) * 56;
        if (isSpotClear(bx, by)) backBonus = 95;
      }
      const score = backBonus - Math.abs(d - preferredDist);
      if (score > bestScore) {
        bestScore = score;
        best = { x: cx, y: cy };
      }
    }
    return best || { x: 21610, y: 13145 };
  }

  function spawnTrialRingAtSafeSpot() {
    if (!app.hero) return;
    const spot = pickCleanClearingSpot(185, false);
    trial.ringX = spot.x;
    trial.ringY = spot.y;
    trial.ringZ = sampleWorldZ(trial.ringX, trial.ringY);
  }

  function spawnTrialPhantom() {
    const hero = app.hero;
    if (!hero) return;
    const spot = pickCleanClearingSpot(175, true);
    const px = spot.x;
    const py = spot.y;
    const faceToHero = Math.atan2(hero.y - py, hero.x - px);
    trial.phantom = {
      x: px,
      y: py,
      z: sampleWorldZ(px, py),
      facing: faceToHero,
      faceSign: Math.cos(faceToHero) >= 0 ? 1 : -1,
      hp: 1,
      maxHp: 1,
      hitFlash: 0,
      alive: true,
      backstabbedBlink: false,
      shatterT: 0,
    };
    app.continent?.inkSanctuaries?.spawnBambooLeafBurst?.(px, py, 14, 1, true);
    app.spawnShockwave?.(px, py - 34, { maxR: 96, color: '#78e2cc', inkColor: INK.CHAR, heavy: false, duration: 0.36 });
  }

  function startShadowBlinkTrial() {
    if (!app.hero || app.worldState.activeCave) return;
    if (app.worldFacts && app.worldFacts.has('shadow_blink_trial_done')) return;
    trial.active = true;
    trial.step = 'blink_ring';
    trial.elapsed = 0;
    trial.anchorX = 21450;
    trial.anchorY = 13120;
    trial.phantom = null;
    trial.shatterParticles.length = 0;
    spawnTrialRingAtSafeSpot();
  }

  /** 启动「琴魔 · 素商」专属逐影传承过场动画（4.2s 无字/极简水墨传影 -> 自动进入竹海上手引导） */
  function startQinmoInheritanceRitual(qBoss, { forceReplay = false } = {}) {
    if (!app.hero) return false;
    const fromX = qBoss && Number.isFinite(qBoss.x) ? qBoss.x : 21580;
    const fromY = qBoss && Number.isFinite(qBoss.y) ? qBoss.y : 13030;
    const fromZ = qBoss && Number.isFinite(qBoss.terrainZ) ? qBoss.terrainZ : sampleWorldZ(fromX, fromY);
    const toX = app.hero.x;
    const toY = app.hero.y;
    const toZ = app.hero.terrainZ || sampleWorldZ(toX, toY);

    ritual.active = true;
    ritual.id = 'qinmo_shadow_blink';
    ritual.theme = 'qinmo';
    ritual.elapsed = 0;
    ritual.duration = 4.2;
    ritual.fromX = fromX;
    ritual.fromY = fromY;
    ritual.fromZ = fromZ;
    ritual.toX = toX;
    ritual.toY = toY;
    ritual.toZ = toZ;
    ritual.merged = false;
    ritual.wisps = [
      { phase: 0.0, arcSign: 1, amp: 84, color: '#7ae8d2', trail: [] },
      { phase: 0.14, arcSign: -1, amp: 76, color: '#46bfa8', trail: [] },
      { phase: 0.28, arcSign: 1, amp: 52, color: '#f4dc96', trail: [] },
    ];

    const midX = lerp(fromX, toX, 0.5);
    const midY = lerp(fromY, toY, 0.5);
    let launchedAudio = false;

    const unlockAbilityNow = () => {
      app.worldFacts?.set?.('ability_shadow_blink', true);
      app.syncHeroSkillsFromFacts?.();
      app.persistWorldMemory?.();
    };

    const played = app.startInkCutscene({
      x: midX,
      y: midY,
      zoomBoost: 0.16,
      panSpeed: 3.4,
      returnToHero: true,
      duration: 4.2,
      title: '',
      sub: '',
      seal: '',
      factKey: forceReplay ? null : 'cinematic_qinmo_inheritance',
      onTick: (t) => {
        ritual.elapsed = t;
        ritual.toX = app.hero ? app.hero.x : toX;
        ritual.toY = app.hero ? app.hero.y : toY;
        ritual.toZ = app.hero ? (app.hero.terrainZ || toZ) : toZ;

        if (t >= 0.60 && !launchedAudio) {
          launchedAudio = true;
          app.audio?.play?.('qin_blink_vanish', { pan: app.audioPanAt(fromX) });
          app.continent?.inkSanctuaries?.spawnBambooLeafBurst?.(fromX, fromY, 20, Math.sign(toX - fromX) || 1, true);
          app.spawnShockwave?.(fromX, fromY - 38, { maxR: 120, color: '#78e2cc', inkColor: INK.CHAR, heavy: false, duration: 0.45 });
        }

        if (t >= 0.60 && t <= 2.38) {
          const fromSy = fromY - fromZ * CONTINUOUS_CLIFF_H - 42;
          const toSy = ritual.toY - ritual.toZ * CONTINUOUS_CLIFF_H - 42;
          const dx = ritual.toX - fromX;
          const dy = toSy - fromSy;
          const dist = Math.hypot(dx, dy) || 1;
          const nx = -dy / dist;
          const ny = dx / dist;
          for (let i = 0; i < ritual.wisps.length; i++) {
            const w = ritual.wisps[i];
            const wu = clamp((t - (0.60 + w.phase)) / 1.48, 0, 1);
            if (wu <= 0) continue;
            const ease = wu * wu * (3 - 2 * wu);
            const swirl = Math.sin(wu * Math.PI) * w.amp * w.arcSign;
            const spiral = Math.sin(wu * Math.PI * 3.0 + i * 2.1) * 16 * Math.sin(wu * Math.PI);
            const wx = lerp(fromX, ritual.toX, ease) + nx * (swirl + spiral);
            const wy = lerp(fromSy, toSy, ease) + ny * (swirl + spiral) - Math.sin(wu * Math.PI) * 34;
            w.x = wx;
            w.y = wy;
            w.active = wu < 0.99;
            w.trail.push({ x: wx, y: wy });
            if (w.trail.length > 26) w.trail.shift();
          }
        }

        if (t >= 2.25 && !ritual.merged) {
          ritual.merged = true;
          unlockAbilityNow();
          app.audio?.play?.('qin_guangling_sweep', { pan: 0 });
          app.fx.flashPulse = Math.max(app.fx.flashPulse, 0.30);
          app.fx.healVignette = Math.max(app.fx.healVignette, 0.45);
          app.fx.shake = Math.max(app.fx.shake, 9);
          app.spawnShockwave?.(ritual.toX, ritual.toY - 38, { maxR: 168, color: '#78e6ce', inkColor: INK.CHAR, heavy: true, duration: 0.52 });
          app.spawnHealWisps?.(ritual.toX, ritual.toY - 40, 22);
          app.continent?.inkSanctuaries?.spawnBambooLeafBurst?.(ritual.toX, ritual.toY, 22, 1, true);
          app.cutsceneDir.title = '逐 影 传 承';
          app.cutsceneDir.seal = '影';
          app.cutsceneDir.sub = '';
        }
      },
      onDone: () => {
        ritual.active = false;
        ritual.wisps.length = 0;
        unlockAbilityNow();
        startShadowBlinkTrial();
      },
    });

    if (!played) {
      ritual.active = false;
      unlockAbilityNow();
      app.showAreaTitle('逐 影 传 承', '', 2.1, { seal: '影' });
      startShadowBlinkTrial();
    }
    return true;
  }


  /** 东崖演武坪「拔刀试锋」2 步无弹窗实机上手引导（第 1 步：蓄势拔刀斩碎单影；第 2 步：一闪贯穿前后双影！） */
  function spawnIaidoTrialTargets(stepName) {
    const hero = app.hero;
    if (!hero) return;
    iaidoTrial.targets.length = 0;
    const arenaX = 13460;
    const arenaY = 9600;
    // 朝演武坪开阔中心方向布置，严守东崖清坪安全区域（远离石柱/关楼/悬崖边）
    const toCx = arenaX - hero.x;
    const toCy = arenaY - hero.y;
    const dC = Math.hypot(toCx, toCy);
    const dirAng = dC > 120 ? Math.atan2(toCy, toCx) : (Math.abs(Math.cos(hero.facing || 0)) > 0.2 ? (Math.cos(hero.facing || 0) >= 0 ? 0 : Math.PI) : 0);
    const ux = Math.cos(dirAng);
    const uy = Math.sin(dirAng);

    if (stepName === 'iaido_single') {
      const tx = clamp(hero.x + ux * 145, 13180, 13840);
      const ty = clamp(hero.y + uy * 115, 9455, 9745);
      iaidoTrial.targets.push({ x: tx, y: ty, z: sampleWorldZ(tx, ty), alive: true, hitFlash: 0 });
      app.spawnShockwave?.(tx, ty - 34, { maxR: 92, color: '#f2c868', inkColor: INK.CHAR, heavy: false, duration: 0.36 });
    } else if (stepName === 'iaido_pierce_pair') {
      const t1x = clamp(hero.x + ux * 112, 13180, 13780);
      const t1y = clamp(hero.y + uy * 88, 9460, 9740);
      const t2x = clamp(hero.x + ux * 198, 13220, 13860);
      const t2y = clamp(hero.y + uy * 142, 9460, 9740);
      iaidoTrial.targets.push({ x: t1x, y: t1y, z: sampleWorldZ(t1x, t1y), alive: true, hitFlash: 0 });
      iaidoTrial.targets.push({ x: t2x, y: t2y, z: sampleWorldZ(t2x, t2y), alive: true, hitFlash: 0 });
      app.spawnShockwave?.(t1x, t1y - 34, { maxR: 84, color: '#ff6a42', inkColor: INK.CHAR, heavy: false, duration: 0.34 });
      app.spawnShockwave?.(t2x, t2y - 34, { maxR: 96, color: '#f4ce72', inkColor: INK.CHAR, heavy: false, duration: 0.38 });
    }
  }

  function startIaidoTrial({ force = false } = {}) {
    if (!app.hero || app.worldState.activeCave) return false;
    if (!force && app.worldFacts && app.worldFacts.has('iaido_trial_done')) return false;
    iaidoTrial.active = true;
    iaidoTrial.step = 'iaido_single';
    iaidoTrial.elapsed = 0;
    iaidoTrial.stepGraceTimer = 0.12;
    iaidoTrial.anchorX = 13460;
    iaidoTrial.anchorY = 9600;
    spawnIaidoTrialTargets('iaido_single');
    return true;
  }

  /**
   * 击败裴骁专属两幕无缝电影过场（5.45s）：
   * - 第一幕 (0.00s..2.15s)「拔 刀 传 承」：三道朱砂赤焰与鎏金刀意自裴骁陌刀飞渡贯入主角刀鞘，落朱印「拔刀传承」并解锁 K 键拔刀斩；
   * - 第二幕 (2.20s..5.45s)「断 驿 已 破」：推镜东崖断谷 -> 铁索崩断 -> 吊桥轰然砸落尘烟冲天 -> 回镜后无缝开启 2 步「拔刀试锋」引导！
   */
  function startPeiIaidoInheritanceAndBridgeCutscene(peiBoss, {
    spared = false,
    firstPlateauBreakthrough = true,
    forceReplay = false,
  } = {}) {
    if (!app.hero) return false;
    const fromX = peiBoss && Number.isFinite(peiBoss.x) ? peiBoss.x : (app.hero.x + 120);
    const fromY = peiBoss && Number.isFinite(peiBoss.y) ? peiBoss.y : app.hero.y;
    const fromZ = peiBoss && Number.isFinite(peiBoss.terrainZ) ? peiBoss.terrainZ : sampleWorldZ(fromX, fromY);
    const toX = app.hero.x;
    const toY = app.hero.y;
    const toZ = app.hero.terrainZ || sampleWorldZ(toX, toY);

    const playBridgeAct = Boolean(firstPlateauBreakthrough && !app.worldState.activeCave && app.continent);
    const totalDur = playBridgeAct ? 5.45 : 2.75;
    if (playBridgeAct) app.worldState.bridgeAnimProgress = 0;

    ritual.active = true;
    ritual.id = 'peixiao_iaido';
    ritual.theme = 'peixiao';
    ritual.elapsed = 0;
    ritual.duration = 2.20;
    ritual.fromX = fromX;
    ritual.fromY = fromY;
    ritual.fromZ = fromZ;
    ritual.toX = toX;
    ritual.toY = toY;
    ritual.toZ = toZ;
    ritual.merged = false;
    ritual.wisps = [
      { phase: 0.00, arcSign: 1,  amp: 86, color: '#e6422e', trail: [] },
      { phase: 0.12, arcSign: -1, amp: 74, color: '#c42b1c', trail: [] },
      { phase: 0.24, arcSign: 1,  amp: 54, color: '#f6d278', trail: [] },
    ];

    const midX = lerp(fromX, toX, 0.5);
    const midY = lerp(fromY, toY, 0.5);
    const westPierX = 14280;
    const eastPierX = 14920;
    const bridgeY = 9600;
    const camBridgeX = 14560;
    const camBridgeY = bridgeY - 1.80 * CONTINUOUS_CLIFF_H;

    let launchedWisps = false;
    let bridgePanStarted = false;
    let chainSnapped = false;
    let bridgeSlammed = false;

    const unlockIaidoNow = () => {
      app.worldFacts?.set?.('ability_iaido', true);
      app.syncHeroSkillsFromFacts?.();
      app.persistWorldMemory?.();
    };

    const played = app.startInkCutscene({
      x: midX,
      y: midY,
      zoomBoost: 0.14,
      panSpeed: 3.5,
      returnToHero: true,
      duration: totalDur,
      title: '',
      sub: '',
      seal: '',
      factKey: forceReplay ? null : 'cinematic_great_plateau_open',
      onTick: (t) => {
        ritual.elapsed = t;
        ritual.toX = app.hero ? app.hero.x : toX;
        ritual.toY = app.hero ? app.hero.y : toY;
        ritual.toZ = app.hero ? (app.hero.terrainZ || toZ) : toZ;

        // === 第一幕：拔刀传承 (0.00s -> 2.15s) ===
        if (t >= 0.36 && !launchedWisps) {
          launchedWisps = true;
          app.audio?.play?.('pei_iaido_sheath', { pan: app.audioPanAt(fromX) });
          app.spawnShockwave?.(fromX, fromY - 40, { maxR: 125, color: '#f0b858', inkColor: INK.CHAR, heavy: false, duration: 0.42 });
          app.spawnInkFlicks?.(fromX, fromY - 40, Math.sign(toX - fromX) || 1, 18, INK.CINNABAR, 1.25, 64);
        }

        if (t >= 0.36 && t <= 1.60) {
          const fromSy = fromY - fromZ * CONTINUOUS_CLIFF_H - 44;
          const toSy = ritual.toY - ritual.toZ * CONTINUOUS_CLIFF_H - 40;
          const dx = ritual.toX - fromX;
          const dy = toSy - fromSy;
          const dist = Math.hypot(dx, dy) || 1;
          const nx = -dy / dist;
          const ny = dx / dist;
          for (let i = 0; i < ritual.wisps.length; i++) {
            const w = ritual.wisps[i];
            const wu = clamp((t - (0.36 + w.phase)) / 0.98, 0, 1);
            if (wu <= 0) continue;
            const ease = wu * wu * (3 - 2 * wu);
            const swirl = Math.sin(wu * Math.PI) * w.amp * w.arcSign;
            const spiral = Math.sin(wu * Math.PI * 2.8 + i * 2.0) * 14 * Math.sin(wu * Math.PI);
            const wx = lerp(fromX, ritual.toX, ease) + nx * (swirl + spiral);
            const wy = lerp(fromSy, toSy, ease) + ny * (swirl + spiral) - Math.sin(wu * Math.PI) * 30;
            w.x = wx;
            w.y = wy;
            w.active = wu < 0.99;
            w.trail.push({ x: wx, y: wy });
            if (w.trail.length > 24) w.trail.shift();
          }
        }

        if (t >= 1.45 && !ritual.merged) {
          ritual.merged = true;
          unlockIaidoNow();
          app.audio?.play?.('pei_iaido_flash', { pan: 0 });
          app.fx.flashPulse = Math.max(app.fx.flashPulse, 0.32);
          app.fx.shake = Math.max(app.fx.shake, 10);
          app.spawnShockwave?.(ritual.toX, ritual.toY - 38, { maxR: 168, color: INK.GOLD, inkColor: INK.CHAR, heavy: true, duration: 0.50 });
          app.spawnCutFlash?.(ritual.toX, ritual.toY - 40, app.hero?.faceSign || 1, { heavy: true, color: '#f2cc72', angle: 0 });
          app.spawnInkFlicks?.(ritual.toX, ritual.toY - 38, 1, 22, INK.CINNABAR, 1.32, 74);
          app.cutsceneDir.title = '拔 刀 传 承';
          app.cutsceneDir.seal = '斩';
          app.cutsceneDir.sub = '';
        }

        // === 第二幕：东崖断桥铁索崩断砸落 (2.20s -> 5.45s) ===
        if (playBridgeAct && t >= 2.20) {
          if (!bridgePanStarted) {
            bridgePanStarted = true;
            ritual.active = false;
            ritual.wisps.length = 0;
            app.cutsceneDir.title = '';
            app.cutsceneDir.seal = '';
            app.cutsceneDir.zoomBoost = -0.14;
            app.cutsceneDir.panSpeed = 3.4;
          }
          app.cutsceneDir.targetX = camBridgeX;
          app.cutsceneDir.targetY = camBridgeY;

          if (t >= 2.95 && !chainSnapped) {
            chainSnapped = true;
            app.audio?.play?.('rope_snap');
            app.spawnClash?.(westPierX, bridgeY - 40, { duration: 0.34, perfect: true });
            app.spawnClash?.(westPierX, bridgeY + 40, { duration: 0.34, perfect: true });
            app.spawnInkFlicks?.(westPierX, bridgeY, 1, 18, INK.GOLD, 1.15, 78);
            app.fx.shake = Math.max(app.fx.shake, 5.5);
          }
          if (t >= 2.95 && t < 3.73) {
            const u = clamp((t - 2.95) / 0.78, 0, 1);
            app.worldState.bridgeAnimProgress = u * u * u;
          } else if (t >= 3.73) {
            const bt = clamp((t - 3.73) / 0.16, 0, 1);
            const recoil = bt < 1 ? Math.sin(bt * Math.PI) * 0.035 : 0;
            app.worldState.bridgeAnimProgress = 1 - recoil;
            if (!bridgeSlammed) {
              bridgeSlammed = true;
              app.audio?.play?.('ground_slam');
              app.audio?.play?.('pillar_collapse');
              app.fx.shake = Math.max(app.fx.shake, 16);
              app.fx.flashPulse = Math.max(app.fx.flashPulse, 0.22);
              app.spawnSlamDebris?.(eastPierX, bridgeY - 22, 1, true);
              app.spawnSlamDebris?.(eastPierX, bridgeY + 24, 1, true);
              app.spawnShockwave?.(eastPierX, bridgeY, { maxR: 185, color: INK.GOLD, inkColor: INK.CHAR, heavy: true, squashY: 0.42, duration: 0.56 });
              app.cutsceneDir.title = spared ? '折 印 留 锋' : '断 驿 已 破';
              app.cutsceneDir.seal = '启';
              app.cutsceneDir.sub = '';
            }
          }
        }
      },
      onDone: () => {
        ritual.active = false;
        ritual.wisps.length = 0;
        if (playBridgeAct) app.worldState.bridgeAnimProgress = 1;
        unlockIaidoNow();
        startIaidoTrial();
      },
    });

    if (!played) {
      ritual.active = false;
      if (playBridgeAct) app.worldState.bridgeAnimProgress = 1;
      unlockIaidoNow();
      app.showAreaTitle(spared ? '折 印 留 锋' : '断 驿 已 破', '', 2.1, { seal: '启' });
      startIaidoTrial();
    }
    return true;
  }

  /** 东崖「拔刀试锋」判定：必须以 K 键拔刀斩（hMove.isIaido）斩碎赤沙刀影靶！ */
  function checkHeroHitIaidoTrial(hMove) {
    if (!iaidoTrial.active || iaidoTrial.stepGraceTimer > 0 || !iaidoTrial.targets.length || !app.hero) return false;
    if (!hMove || !hMove.isIaido) return false;
    const hero = app.hero;
    const reach = (hMove.reach || 176) + 38;
    const fDirX = Math.cos(hero.facing || 0);
    const fDirY = Math.sin(hero.facing || 0);

    let hitAny = false;
    for (let i = 0; i < iaidoTrial.targets.length; i++) {
      const tg = iaidoTrial.targets[i];
      if (!tg.alive) continue;
      const relX = tg.x - hero.x;
      const relY = (tg.y - hero.y) * 1.12;
      const fwd = relX * fDirX + relY * fDirY;
      const side = Math.abs(-relX * fDirY + relY * fDirX);
      if (fwd >= -85 && fwd <= reach && side <= 86) {
        tg.alive = false;
        hitAny = true;
        app.spawnCutFlash?.(tg.x, tg.y - 44, hero.faceSign, { heavy: true, color: '#ff7048', angle: hero.facing });
        app.spawnShockwave?.(tg.x, tg.y - 38, { maxR: 132, color: INK.GOLD, inkColor: INK.CHAR, heavy: true, duration: 0.44 });
        app.spawnInkFlicks?.(tg.x, tg.y - 42, hero.faceSign, 20, INK.CINNABAR, 1.32, 72, hero.facing);
      }
    }
    if (!hitAny) return false;

    app.audio?.play?.('parry_perfect', { pan: app.audioPanAt(hero.x) });
    app.fx.hitstop = Math.max(app.fx.hitstop, 0.10);
    app.fx.shake = Math.max(app.fx.shake, 11);
    app.fx.impactFrame = Math.max(app.fx.impactFrame, 0.042);

    const allDown = iaidoTrial.targets.every((tg) => !tg.alive);
    if (allDown) {
      if (iaidoTrial.step === 'iaido_single') {
        iaidoTrial.step = 'iaido_pierce_pair';
        iaidoTrial.elapsed = 0;
        iaidoTrial.stepGraceTimer = 0.35;
        spawnIaidoTrialTargets('iaido_pierce_pair');
      } else {
        app.audio?.play?.('pei_iaido_flash', { pan: 0 });
        app.worldFacts?.set?.('iaido_trial_done', true);
        app.persistWorldMemory?.();
        app.showAreaTitle('一 闪 已 成', '', 2.2, { seal: '闪' });
        iaidoTrial.active = false;
        iaidoTrial.step = 'none';
        iaidoTrial.targets.length = 0;
      }
    }
    return true;
  }

  function findShadowBlinkTarget(dirX, dirY) {
    const hero = app.hero;
    if (!hero) return null;

    if (trial.active && trial.step === 'backstab_phantom' && trial.phantom && trial.phantom.alive) {
      const dPh = Math.hypot(trial.phantom.x - hero.x, trial.phantom.y - hero.y);
      if (dPh <= 440) {
        return { kind: 'phantom', ref: trial.phantom, x: trial.phantom.x, y: trial.phantom.y, facing: trial.phantom.facing };
      }
    }

    const validEnemy = (en) => Boolean(
      en && !en.hiddenMigrated && en.animState !== 'dead' && en.animState !== 'defeated'
      && !en.standDown && !en.yielded && !en.vanished && (en.hp === undefined || en.hp > 0)
    );

    if (app.lockedTarget && validEnemy(app.lockedTarget)) {
      const d = Math.hypot(app.lockedTarget.x - hero.x, app.lockedTarget.y - hero.y);
      if (d <= 390) {
        const ef = Number.isFinite(app.lockedTarget.facing)
          ? app.lockedTarget.facing
          : (app.lockedTarget.faceSign === 1 ? 0 : Math.PI);
        return { kind: 'enemy', ref: app.lockedTarget, x: app.lockedTarget.x, y: app.lockedTarget.y, facing: ef };
      }
    }

    const candidates = [];
    if (app.worldState.activeCave) {
      for (const en of app.worldState.activeCave.enemies || []) if (validEnemy(en)) candidates.push(en);
    } else {
      for (const en of app.enemies || []) if (validEnemy(en)) candidates.push(en);
      const qB = app.continent && app.continent.qinDemonBoss ? app.continent.qinDemonBoss.boss : null;
      if (qB && qB.awake && validEnemy(qB)) candidates.push(qB);
    }

    let best = null;
    let bestScore = -1e9;
    for (let i = 0; i < candidates.length; i++) {
      const en = candidates[i];
      const dx = en.x - hero.x;
      const dy = en.y - hero.y;
      const d = Math.hypot(dx, dy);
      if (d < 36 || d > 335) continue;
      const dot = (dx / d) * dirX + (dy / d) * dirY;
      if (dot < 0.18) continue;
      const score = dot * 260 - d * 0.55 + (en.isBoss ? 65 : 0);
      if (score > bestScore) {
        bestScore = score;
        const ef = Number.isFinite(en.facing) ? en.facing : (en.faceSign === 1 ? 0 : Math.PI);
        best = { kind: 'enemy', ref: en, x: en.x, y: en.y, facing: ef };
      }
    }
    return best;
  }

  function executeSafeBlinkMove(destX, destY) {
    const hero = app.hero;
    if (app.worldState.activeCave) {
      const b = app.worldState.activeCave.bounds;
      hero.x = clamp(destX, b.x1 + 22, b.x2 - 22);
      hero.y = clamp(destY, b.y1 + 22, b.y2 - 22);
      return true;
    }
    const hc = app.continent && app.continent.heightCache;
    if (!hc) {
      hero.x = destX;
      hero.y = destY;
      return true;
    }
    const factsProxy = buildFactsProxy(app.worldFacts);
    const reqDx = destX - hero.x;
    const reqDy = destY - hero.y;
    const moveRes = moveActorOnHeightfield(hero, reqDx, reqDy, {
      heightCache: hc,
      facts: factsProxy,
      isDashing: true,
    });
    if (app.continent && typeof app.continent.resolvePropCollisions === 'function') {
      const push = app.continent.resolvePropCollisions(hero, { pad: 12 });
      if (push.pushed) {
        moveActorOnHeightfield(hero, push.dx, push.dy, { heightCache: hc, facts: factsProxy, isDashing: false });
      }
    }
    hero.inWater = moveRes.inWater;
    syncActorHeightMirrors(hero, CONTINUOUS_CLIFF_H);
    hero.elevVisual = hero.z;
    return moveRes.moved;
  }

  function tryHeroShadowBlink(moveXIn = 0, moveYIn = 0) {
    const hero = app.hero;
    if (!hero || hero.hp <= 0 || app.ui.duelResult === 'lose') return false;
    if (!hero.abilities || !hero.abilities.shadowBlink) return false;
    if ((hero.shadowBlinkCd || 0) > 0) return false;
    if (hero.rappelRide || hero.ziplineRide || hero.plungeLeap) return false;
    if (app.cutsceneDir?.active || app.modalState || app.worldState?.mapOpen) return false;

    const mLen = Math.hypot(moveXIn, moveYIn);
    let dirX = mLen > 0.15 ? (moveXIn / mLen) : Math.cos(hero.facing || 0);
    let dirY = mLen > 0.15 ? (moveYIn / mLen) : Math.sin(hero.facing || 0);

    if (trial.active && trial.step === 'blink_ring' && mLen <= 0.15) {
      const rdx = trial.ringX - hero.x;
      const rdy = trial.ringY - hero.y;
      const rd = Math.hypot(rdx, rdy) || 1;
      dirX = rdx / rd;
      dirY = rdy / rd;
    }

    const startX = hero.x;
    const startY = hero.y;
    const startZ = hero.terrainZ || sampleWorldZ(startX, startY);
    const target = findShadowBlinkTarget(dirX, dirY);

    let desiredX = startX + dirX * 265;
    let desiredY = startY + dirY * 225;
    let backstabTarget = null;

    if (target) {
      const toTdx = target.x - startX;
      const toTdy = target.y - startY;
      const toTd = Math.hypot(toTdx, toTdy) || 1;
      desiredX = target.x + (toTdx / toTd) * 68;
      desiredY = target.y + (toTdy / toTd) * 56;
      backstabTarget = target;
    }

    hero.crouching = false;
    hero.combat.activeMove = null;
    hero.combat.charging = false;
    hero.combat.guardHeld = false;
    hero.activeArc = null;
    hero.dashTimer = 0;
    hero.iframes = Math.max(hero.iframes || 0, 0.28);
    hero.shadowBlinkCd = trial.active ? 0.65 : 1.55;
    hero.shadowBlinkEmpowerTimer = 1.35;
    hero.stamina = Math.max(0, (hero.stamina ?? 100) - (trial.active ? 0 : 12));

    executeSafeBlinkMove(desiredX, desiredY);

    if (backstabTarget) {
      const faceAng = Math.atan2(backstabTarget.y - hero.y, backstabTarget.x - hero.x);
      hero.facing = faceAng;
      hero.depthFacing = Math.sin(faceAng);
      if (Math.abs(Math.cos(faceAng)) > 0.12) hero.faceSign = Math.cos(faceAng) >= 0 ? 1 : -1;
      if (backstabTarget.kind === 'phantom' && trial.phantom) {
        trial.phantom.backstabbedBlink = true;
      }
    } else {
      const bAng = Math.atan2(hero.y - startY, hero.x - startX);
      if (Math.hypot(hero.x - startX, hero.y - startY) > 10) {
        hero.facing = bAng;
        hero.depthFacing = Math.sin(bAng);
        if (Math.abs(Math.cos(bAng)) > 0.12) hero.faceSign = Math.cos(bAng) >= 0 ? 1 : -1;
      }
    }

    if (!app.worldState.activeCave && app.continent && app.continent.inkSanctuaries) {
      const midX = (startX + hero.x) * 0.5;
      const midY = (startY + hero.y) * 0.5;
      app.continent.inkSanctuaries.sliceBambooNear?.(midX, midY, 54, hero.faceSign);
      app.continent.inkSanctuaries.spawnBambooLeafBurst?.(startX, startY, 10, hero.faceSign, true);
      app.continent.inkSanctuaries.spawnBambooLeafBurst?.(hero.x, hero.y, 10, -hero.faceSign, true);
    }

    blinkTraces.push({
      x1: startX,
      y1: startY,
      z1: startZ,
      x2: hero.x,
      y2: hero.y,
      z2: hero.terrainZ || sampleWorldZ(hero.x, hero.y),
      isBackstab: Boolean(backstabTarget),
      life: 0.46,
      maxLife: 0.46,
    });
    if (blinkTraces.length > 6) blinkTraces.shift();

    app.audio?.play?.('qin_blink_vanish', { pan: app.audioPanAt(hero.x) });
    app.fx.camZoomPulse = Math.max(app.fx.camZoomPulse, 0.032);
    app.spawnShockwave?.(startX, startY - 34, { maxR: 72, color: '#58c8b4', inkColor: INK.CHAR, heavy: false, duration: 0.30 });
    app.spawnShockwave?.(hero.x, hero.y - 34, { maxR: 88, color: '#96f4e0', inkColor: INK.CHAR, heavy: false, duration: 0.34 });
    app.spawnInkFlicks?.(hero.x, hero.y - 36, hero.faceSign, 12, '#7ce6d2', 1.05, 42, hero.facing);

    if (trial.active && trial.step === 'blink_ring') {
      trial.step = 'backstab_phantom';
      trial.elapsed = 0;
      app.audio?.play?.('qin_reflect', { pan: app.audioPanAt(hero.x) });
      app.spawnShockwave?.(trial.ringX, trial.ringY - 12, { maxR: 118, color: '#96f4e0', heavy: true, squashY: 0.46, duration: 0.40 });
      spawnTrialPhantom();
    }
    return true;
  }

  function checkHeroHitTrialPhantom(hMove) {
    if (!trial.active || trial.step !== 'backstab_phantom' || !trial.phantom || !trial.phantom.alive) return false;
    const hero = app.hero;
    const ph = trial.phantom;
    const reach = (hMove && hMove.reach) || 124;
    const fDirX = Math.cos(hero.facing || 0);
    const fDirY = Math.sin(hero.facing || 0);
    const relX = ph.x - hero.x;
    const relY = (ph.y - hero.y) * 1.12;
    const fwd = relX * fDirX + relY * fDirY;
    const side = Math.abs(-relX * fDirY + relY * fDirX);
    if (fwd < -34 || fwd > reach + 24 || side > 78) return false;

    ph.alive = false;
    ph.hp = 0;
    ph.shatterT = 0.001;
    hero.shadowBlinkEmpowerTimer = 0;

    app.audio?.play?.('qin_aegis_shatter', { pan: app.audioPanAt(ph.x) });
    app.audio?.play?.('guqin_chord', { pan: app.audioPanAt(ph.x) });
    app.fx.hitstop = Math.max(app.fx.hitstop, 0.11);
    app.fx.shake = Math.max(app.fx.shake, 11);
    app.fx.impactFrame = Math.max(app.fx.impactFrame, 0.042);
    app.spawnCutFlash?.(ph.x, ph.y - 42, hero.faceSign, { heavy: true, color: '#8ef6e0', angle: hero.facing });
    app.spawnShockwave?.(ph.x, ph.y - 36, { maxR: 155, color: '#96f6e0', inkColor: INK.CHAR, heavy: true, duration: 0.48 });
    app.spawnInkFlicks?.(ph.x, ph.y - 40, hero.faceSign, 24, '#88eed8', 1.35, 76, hero.facing);
    app.continent?.inkSanctuaries?.spawnBambooLeafBurst?.(ph.x, ph.y, 28, hero.faceSign, true);

    app.worldFacts?.set?.('shadow_blink_trial_done', true);
    app.persistWorldMemory?.();
    app.showAreaTitle('逐 影 已 成', '', 2.2, { seal: '成' });

    const qB = app.continent && app.continent.qinDemonBoss ? app.continent.qinDemonBoss.boss : null;
    if (qB) {
      qB.murmur = { text: '善。此步既成，四海孤锋再无阻滞。', life: 4.4, maxLife: 4.4 };
    }
    trial.active = false;
    trial.step = 'none';
    return true;
  }

  function update(rawDt, dt) {
    const stepT = dt > 0 ? dt : (app.cutsceneDir?.active && !app.ui.paused ? rawDt : 0);
    if (stepT > 0) {
      for (let i = blinkTraces.length - 1; i >= 0; i--) {
        blinkTraces[i].life -= stepT;
        if (blinkTraces[i].life <= 0) blinkTraces.splice(i, 1);
      }
    }
    if (dt > 0 && app.hero) {
      if ((app.hero.shadowBlinkCd || 0) > 0) {
        app.hero.shadowBlinkCd = Math.max(0, app.hero.shadowBlinkCd - dt);
      }
      if ((app.hero.shadowBlinkEmpowerTimer || 0) > 0) {
        app.hero.shadowBlinkEmpowerTimer = Math.max(0, app.hero.shadowBlinkEmpowerTimer - dt);
      }
    }
    if (dt > 0 && trial.active && app.hero) {
      trial.elapsed += dt;
      const qAwake = Boolean(app.continent?.qinDemonBoss?.boss?.awake);
      if (qAwake || app.worldState.activeCave || Math.hypot(app.hero.x - trial.anchorX, app.hero.y - trial.anchorY) > 680) {
        trial.active = false;
        trial.step = 'none';
        trial.phantom = null;
      } else if (trial.phantom && trial.phantom.alive) {
        trial.phantom.facing = Math.atan2(app.hero.y - trial.phantom.y, app.hero.x - trial.phantom.x);
        trial.phantom.faceSign = Math.cos(trial.phantom.facing) >= 0 ? 1 : -1;
      }
    }
    if (dt > 0 && iaidoTrial.active && app.hero) {
      iaidoTrial.elapsed += dt;
      if (iaidoTrial.stepGraceTimer > 0) iaidoTrial.stepGraceTimer = Math.max(0, iaidoTrial.stepGraceTimer - dt);
      if (app.worldState.activeCave || Math.hypot(app.hero.x - iaidoTrial.anchorX, app.hero.y - iaidoTrial.anchorY) > 740) {
        iaidoTrial.active = false;
        iaidoTrial.step = 'none';
        iaidoTrial.targets.length = 0;
      }
    }
  }

  function drawWorld(ctx, { time = 0, silhouetteOnly = false } = {}) {
    if (silhouetteOnly) return;

    if (blinkTraces.length > 0) {
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < blinkTraces.length; i++) {
        const tr = blinkTraces[i];
        const a = clamp(tr.life / tr.maxLife, 0, 1);
        const y1 = tr.y1 - tr.z1 * CONTINUOUS_CLIFF_H - 36;
        const y2 = tr.y2 - tr.z2 * CONTINUOUS_CLIFF_H - 36;
        const dx = tr.x2 - tr.x1;
        const dy = y2 - y1;
        const dist = Math.hypot(dx, dy) || 1;
        const nx = -dy / dist;
        const ny = dx / dist;
        const mx = (tr.x1 + tr.x2) * 0.5 + nx * 16 * Math.sin(a * Math.PI);
        const my = (y1 + y2) * 0.5 + ny * 16 * Math.sin(a * Math.PI);

        ctx.strokeStyle = `rgba(42, 146, 132, ${(a * 0.58).toFixed(3)})`;
        ctx.lineWidth = 14 * a + 2;
        ctx.beginPath();
        ctx.moveTo(tr.x1, y1);
        ctx.quadraticCurveTo(mx, my, tr.x2, y2);
        ctx.stroke();

        ctx.strokeStyle = tr.isBackstab
          ? `rgba(255, 242, 188, ${(a * 0.90).toFixed(3)})`
          : `rgba(196, 252, 240, ${(a * 0.88).toFixed(3)})`;
        ctx.lineWidth = 3.2 * a + 0.6;
        ctx.beginPath();
        ctx.moveTo(tr.x1, y1 - 3);
        ctx.quadraticCurveTo(mx - nx * 5, my - 3 - ny * 5, tr.x2, y2 - 3);
        ctx.stroke();

        ctx.strokeStyle = `rgba(116, 232, 210, ${(a * 0.64).toFixed(3)})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(tr.x1, tr.y1 - tr.z1 * CONTINUOUS_CLIFF_H, 16 + (1 - a) * 28, 7 + (1 - a) * 12, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (ritual.active && ritual.wisps.length > 0) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < ritual.wisps.length; i++) {
        const w = ritual.wisps[i];
        if (!w.trail || w.trail.length < 2) continue;
        const isGold = i === 2;
        const isPei = ritual.theme === 'peixiao';
        const outerRgb = isGold ? '176, 128, 42' : (isPei ? '138, 28, 18' : '22, 88, 80');
        const midRgb   = isGold ? '250, 224, 142' : (isPei ? '236, 76, 44' : '88, 228, 202');
        const coreRgb  = isGold ? '255, 252, 232' : (isPei ? '255, 238, 206' : '238, 255, 250');
        const dotRgb   = isGold ? '255, 236, 170' : (isPei ? '178, 36, 24' : '28, 92, 82');
        for (let t = 1; t < w.trail.length; t++) {
          const u = t / w.trail.length;
          const p0 = w.trail[t - 1];
          const p1 = w.trail[t];
          ctx.strokeStyle = `rgba(${outerRgb}, ${(u * 0.48).toFixed(3)})`;
          ctx.lineWidth = 4.2 + u * 16.5;
          ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
        }
        for (let t = 1; t < w.trail.length; t++) {
          const u = t / w.trail.length;
          const p0 = w.trail[t - 1];
          const p1 = w.trail[t];
          ctx.strokeStyle = `rgba(${midRgb}, ${(u * 0.92).toFixed(3)})`;
          ctx.lineWidth = 2.0 + u * 8.6;
          ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
        }
        for (let t = 1; t < w.trail.length; t++) {
          const u = t / w.trail.length;
          const p0 = w.trail[t - 1];
          const p1 = w.trail[t];
          ctx.strokeStyle = `rgba(${coreRgb}, ${(u * 0.94).toFixed(3)})`;
          ctx.lineWidth = 0.8 + u * 2.8;
          ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
          if (t % 3 === 0 && u > 0.25) {
            const dx = p1.x - p0.x;
            const dy = p1.y - p0.y;
            const d = Math.hypot(dx, dy) || 1;
            const side = (t % 6 === 0 ? 1 : -1) * (5 + u * 9);
            const sx = p1.x - (dy / d) * side;
            const sy = p1.y + (dx / d) * side;
            ctx.fillStyle = `rgba(${dotRgb}, ${(u * 0.74).toFixed(3)})`;
            ctx.beginPath(); ctx.arc(sx, sy, 1.4 + u * 1.8, 0, Math.PI * 2); ctx.fill();
          }
        }
        if (w.active && Number.isFinite(w.x) && Number.isFinite(w.y)) {
          const g = ctx.createRadialGradient(w.x, w.y, 2, w.x, w.y, 30);
          g.addColorStop(0, 'rgba(255, 252, 240, 0.98)');
          g.addColorStop(0.42, `rgba(${midRgb}, 0.64)`);
          g.addColorStop(1, `rgba(${outerRgb}, 0)`);
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(w.x, w.y, 30, 0, Math.PI * 2); ctx.fill();

          ctx.font = 'bold 13.5px "Songti SC", serif';
          ctx.textAlign = 'center';
          ctx.lineWidth = 2.6;
          ctx.strokeStyle = isPei ? 'rgba(38, 16, 12, 0.78)' : 'rgba(18, 36, 32, 0.72)';
          const glyphPool = isPei ? IAIDO_GLYPHS : PENTATONIC_GLYPHS;
          const gl = glyphPool[(i + Math.floor(time * 3)) % 5];
          ctx.strokeText(gl, w.x, w.y - 18);
          ctx.fillStyle = isGold ? '#fff2c4' : (isPei ? '#ffe4c4' : '#e4fff8');
          ctx.fillText(gl, w.x, w.y - 18);
        }
      }
      ctx.restore();
    }

    if (app.hero && (app.hero.shadowBlinkEmpowerTimer || 0) > 0) {
      const emA = clamp(app.hero.shadowBlinkEmpowerTimer / 0.45, 0, 1);
      const hsy = app.hero.y - (app.hero.terrainZ || 0) * CONTINUOUS_CLIFF_H - 36;
      ctx.save();
      ctx.strokeStyle = `rgba(136, 244, 222, ${(emA * 0.65).toFixed(3)})`;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([10, 7]);
      ctx.lineDashOffset = -time * 55;
      ctx.beginPath();
      ctx.ellipse(app.hero.x, hsy, 30, 38, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 4b. 东崖演武坪「拔刀试锋」2 步地景引导（赤金穿身拔刀线 + 裴骁赤沙刀影靶！）
    if (iaidoTrial.active && app.hero && iaidoTrial.targets.length > 0) {
      ctx.save();
      const aliveList = iaidoTrial.targets.filter((tg) => tg.alive);
      if (aliveList.length > 0) {
        const lastTg = aliveList[aliveList.length - 1];
        const hsy = app.hero.y - (app.hero.terrainZ || 0) * CONTINUOUS_CLIFF_H - 26;
        const lsy = lastTg.y - lastTg.z * CONTINUOUS_CLIFF_H - 26;
        const ang = Math.atan2(lsy - hsy, lastTg.x - app.hero.x);
        const endX = lastTg.x + Math.cos(ang) * 48;
        const endY = lsy + Math.sin(ang) * 38;
        // 穿身拔刀朱砂虚线导引
        ctx.strokeStyle = 'rgba(244, 184, 86, 0.62)';
        ctx.lineWidth = 2.0;
        ctx.setLineDash([12, 7]);
        ctx.lineDashOffset = -time * 54;
        ctx.beginPath();
        ctx.moveTo(app.hero.x, hsy);
        ctx.lineTo(endX, endY);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      for (let i = 0; i < aliveList.length; i++) {
        const tg = aliveList[i];
        const tsy = tg.y - tg.z * CONTINUOUS_CLIFF_H;
        const bob = Math.sin(time * 3.8 + i * 1.4) * 2.4;
        ctx.save();
        ctx.translate(tg.x, tsy);
        // 地面赤金试锋环
        const pulse = 0.78 + 0.22 * Math.sin(time * 5.0 + i);
        ctx.strokeStyle = `rgba(232, 92, 54, ${(0.76 * pulse).toFixed(3)})`;
        ctx.lineWidth = 2.0;
        ctx.beginPath(); ctx.ellipse(0, 2, 34, 15, 0, 0, Math.PI * 2); ctx.stroke();

        // 裴骁赤沙刀影剪影（重甲宽肩 + 凤翅铁盔 + 持陌刀架势）
        const aura = ctx.createRadialGradient(0, -38, 6, 0, -38, 56);
        aura.addColorStop(0, 'rgba(242, 132, 62, 0.36)');
        aura.addColorStop(1, 'rgba(186, 42, 28, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath(); ctx.arc(0, -38, 56, 0, Math.PI * 2); ctx.fill();

        ctx.globalAlpha = 0.80 + 0.12 * Math.sin(time * 5.2 + i);
        ctx.fillStyle = '#5a1e18';
        ctx.beginPath();
        ctx.moveTo(-12, -52 + bob);
        ctx.lineTo(12, -52 + bob);
        ctx.lineTo(18, 4);
        ctx.lineTo(-18, 4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#e8b65c';
        ctx.beginPath(); ctx.arc(0, -60 + bob, 6.2, 0, Math.PI * 2); ctx.fill();
        // 虎贲双翅剪影
        ctx.beginPath();
        ctx.moveTo(-8, -62 + bob); ctx.lineTo(-16, -71 + bob); ctx.lineTo(-5, -66 + bob); ctx.closePath(); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(8, -62 + bob); ctx.lineTo(16, -71 + bob); ctx.lineTo(5, -66 + bob); ctx.closePath(); ctx.fill();

        if (i === 0) {
          const isTouchT = Boolean(app.touchControls && app.touchControls.isEnabled());
          ctx.globalAlpha = 0.96;
          ctx.font = 'bold 12.5px "Songti SC", "STSong", serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#ffe8a8';
          ctx.fillText(
            isTouchT
              ? (iaidoTrial.step === 'iaido_single' ? '长按「绝」蓄势金鸣 → 松开拔刀斩' : '长按「绝」穿身拔刀 · 一闪贯双影')
              : (iaidoTrial.step === 'iaido_single' ? '长按 K 蓄势金鸣 → 松开拔刀斩' : '长按 K 穿身拔刀 · 一闪贯双影'),
            0,
            -84,
          );
        }
        ctx.restore();
      }
      ctx.restore();
    }

    if (!trial.active || !app.hero) return;
    ctx.save();
    if (trial.step === 'blink_ring') {
      const rsy = trial.ringY - trial.ringZ * CONTINUOUS_CLIFF_H;
      const hsy = app.hero.y - (app.hero.terrainZ || 0) * CONTINUOUS_CLIFF_H - 22;
      const pulse = 0.78 + 0.22 * Math.sin(time * 4.5);

      ctx.strokeStyle = 'rgba(134, 240, 218, 0.48)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([8, 8]);
      ctx.lineDashOffset = -time * 40;
      ctx.beginPath();
      ctx.moveTo(app.hero.x, hsy);
      ctx.lineTo(trial.ringX, rsy);
      ctx.stroke();
      ctx.setLineDash([]);

      const rg = ctx.createRadialGradient(trial.ringX, rsy, 8, trial.ringX, rsy, 70);
      rg.addColorStop(0, `rgba(148, 248, 228, ${(0.28 * pulse).toFixed(3)})`);
      rg.addColorStop(0.65, `rgba(54, 168, 152, ${(0.18 * pulse).toFixed(3)})`);
      rg.addColorStop(1, 'rgba(54, 168, 152, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.ellipse(trial.ringX, rsy, 70, 34, 0, 0, Math.PI * 2); ctx.fill();

      ctx.strokeStyle = `rgba(164, 250, 234, ${(0.75 * pulse).toFixed(3)})`;
      ctx.lineWidth = 2.0;
      ctx.setLineDash([14, 6]);
      ctx.lineDashOffset = time * 30;
      ctx.beginPath(); ctx.ellipse(trial.ringX, rsy, 56, 26, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);

      const isTouchT = Boolean(app.touchControls && app.touchControls.isEnabled());
      ctx.font = 'bold 13px "Songti SC", "STSong", serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#e4fff8';
      ctx.fillText(isTouchT ? '轻触「影」· 逐影穿环' : 'I / 右键 · 逐影穿环', trial.ringX, rsy - 36);
    } else if (trial.step === 'backstab_phantom' && trial.phantom && trial.phantom.alive) {
      const ph = trial.phantom;
      const psy = ph.y - ph.z * CONTINUOUS_CLIFF_H;
      const bob = Math.sin(time * 3.6) * 2.5;

      const behindAng = Math.atan2(ph.y - app.hero.y, ph.x - app.hero.x);
      const bx = ph.x + Math.cos(behindAng) * 64;
      const by = psy + Math.sin(behindAng) * 36;
      ctx.strokeStyle = 'rgba(255, 232, 154, 0.72)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([8, 5]);
      ctx.beginPath(); ctx.ellipse(bx, by, 26, 12, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);

      ctx.save();
      ctx.translate(ph.x, psy);
      const aura = ctx.createRadialGradient(0, -34, 6, 0, -34, 52);
      aura.addColorStop(0, 'rgba(138, 244, 224, 0.34)');
      aura.addColorStop(1, 'rgba(42, 132, 118, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath(); ctx.arc(0, -34, 52, 0, Math.PI * 2); ctx.fill();

      ctx.globalAlpha = 0.76 + 0.14 * Math.sin(time * 5.0);
      ctx.fillStyle = '#2d7a6e';
      ctx.beginPath();
      ctx.moveTo(-7, -48 + bob);
      ctx.quadraticCurveTo(-18, -16, -22, 4);
      ctx.quadraticCurveTo(0, 8, 22, 4);
      ctx.quadraticCurveTo(18, -16, 7, -48 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#a8f4e4';
      ctx.beginPath(); ctx.arc(0, -56 + bob, 5.5, 0, Math.PI * 2); ctx.fill();

      const isTouchT = Boolean(app.touchControls && app.touchControls.isEnabled());
      ctx.globalAlpha = 0.95;
      ctx.font = 'bold 12.5px "Songti SC", "STSong", serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = ph.backstabbedBlink ? '#ffe89c' : '#d8fff6';
      ctx.fillText(
        isTouchT
          ? (ph.backstabbedBlink ? '「斩」· 逐影斩碎幻影' : '轻触「影」· 绕背瞬移')
          : (ph.backstabbedBlink ? 'J · 逐影斩碎幻影' : 'I / 右键 · 绕背瞬移'),
        0,
        -76,
      );
      ctx.restore();
    }
    ctx.restore();
  }

  function drawOverlay(ctx, { viewW, viewH, silhouetteOnly = false } = {}) {
    if (silhouetteOnly || app.cutsceneDir?.active || app.ui.onTitleScreen) return;
    let label = '';
    let isIaidoBar = false;
    const isTouchT = Boolean(app.touchControls && app.touchControls.isEnabled());
    if (trial.active) {
      label = isTouchT
        ? (trial.step === 'blink_ring'
            ? '逐影试锋 (1/2) · 轻触「影」瞬移掠影'
            : '逐影试锋 (2/2) · 轻触「影」绕背 → 「斩」斩碎青墨幻影')
        : (trial.step === 'blink_ring'
            ? '逐影试锋 (1/2) · 按 I / 右键 瞬移掠影'
            : '逐影试锋 (2/2) · 按 I / 右键 绕背 → J 斩碎青墨幻影');
    } else if (iaidoTrial.active) {
      isIaidoBar = true;
      label = isTouchT
        ? (iaidoTrial.step === 'iaido_single'
            ? '拔刀试锋 (1/2) · 长按「绝」蓄势金鸣 → 松开拔刀斩碎刀影'
            : '拔刀试锋 (2/2) · 长按「绝」蓄势 → 一闪贯穿前后双影')
        : (iaidoTrial.step === 'iaido_single'
            ? '拔刀试锋 (1/2) · 长按 K 纳刀蓄势金鸣 → 松开拔刀斩碎刀影'
            : '拔刀试锋 (2/2) · 长按 K 蓄势 → 一闪贯穿前后双影');
    } else {
      return;
    }
    ctx.save();
    ctx.font = 'bold 13px "Songti SC", "STSong", serif';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(label).width + 36;
    const x = viewW * 0.5 - tw * 0.5;
    const y = 26;
    ctx.fillStyle = isIaidoBar ? 'rgba(30, 16, 12, 0.84)' : 'rgba(14, 24, 22, 0.82)';
    ctx.strokeStyle = isIaidoBar ? 'rgba(238, 176, 78, 0.72)' : 'rgba(122, 228, 206, 0.62)';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.roundRect(x, y, tw, 30, 15); ctx.fill(); ctx.stroke();
    ctx.fillStyle = isIaidoBar ? '#ffecc2' : '#dffef6';
    ctx.fillText(label, viewW * 0.5, y + 19.5);
    ctx.restore();
  }

  function getInheritanceState() {
    return {
      unlocked: Boolean(app.hero && app.hero.abilities && app.hero.abilities.shadowBlink),
      iaidoUnlocked: Boolean(app.hero && app.hero.abilities && app.hero.abilities.iaido),
      ritualActive: ritual.active,
      ritualId: ritual.id,
      ritualMerged: ritual.merged,
      trialActive: trial.active,
      trialStep: trial.step,
      trialDone: Boolean(app.worldFacts && app.worldFacts.has('shadow_blink_trial_done')),
      phantomAlive: Boolean(trial.phantom && trial.phantom.alive),
      phantomBackstabbed: Boolean(trial.phantom && trial.phantom.backstabbedBlink),
      iaidoTrialActive: iaidoTrial.active,
      iaidoTrialStep: iaidoTrial.step,
      iaidoTrialDone: Boolean(app.worldFacts && app.worldFacts.has('iaido_trial_done')),
      iaidoTargetsAlive: iaidoTrial.targets.filter((tg) => tg.alive).length,
      blinkTraceCount: blinkTraces.length,
    };
  }

  app.startQinmoInheritanceRitual = startQinmoInheritanceRitual;
  app.startShadowBlinkTrial = startShadowBlinkTrial;
  app.startPeiIaidoInheritanceAndBridgeCutscene = startPeiIaidoInheritanceAndBridgeCutscene;
  app.startIaidoTrial = startIaidoTrial;
  app.tryHeroShadowBlink = tryHeroShadowBlink;
  app.checkHeroHitTrialPhantom = checkHeroHitTrialPhantom;
  function getIaidoTrialAimTarget() {
    if (!iaidoTrial.active || !iaidoTrial.targets.length || !app.hero) return null;
    const alive = iaidoTrial.targets.filter((tg) => tg.alive);
    if (!alive.length) return null;
    // 双影阶段瞄准远端目标以直线贯穿前后双影！
    const pick = alive[alive.length - 1];
    return {
      x: pick.x,
      y: pick.y,
      terrainZ: pick.z,
      airZ: 0,
      z: pick.z * CONTINUOUS_CLIFF_H,
      animState: 'stalk',
      alertState: 'combat',
      hiddenMigrated: false,
      standDown: false,
      yielded: false,
      combat: {},
    };
  }

  app.checkHeroHitIaidoTrial = checkHeroHitIaidoTrial;
  app.getIaidoTrialAimTarget = getIaidoTrialAimTarget;
  app.updateAbilityInheritance = update;
  app.drawInheritanceWorld = drawWorld;
  app.drawInheritanceOverlay = drawOverlay;
  app.resetInheritanceVisuals = resetInheritanceVisuals;
  app.getInheritanceState = getInheritanceState;
}
