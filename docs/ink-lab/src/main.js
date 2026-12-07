import {
  createBrushBank,
  drawClashSparksVfx,
  drawCutFlashVfx,
  drawEarthCleftCracks,
  drawImpactPlumeWave,
  drawInkShockwaveRing,
  INK,
} from './brushEngine.js';
import { clamp, lerp } from './combatActions.js';
import { createDuelAudio } from './duelAudio.js';
import {
  alertEnemyToCombat,
  applyEnvHazardToEnemy,
  applyHitToEnemy,
  applyReflectedArrowHit,
  beginAfterlightRest,
  createArcherRig,
  createBomberRig,
  createChiweiRig,
  createGeneralRig,
  createHookmanRig,
  createMonolithRig,
  createRaiderRig,
  createShenRig,
  createShieldmanRig,
  createSpearmanRig,
  createXiewujiuRig,
  createYantuoRig,
  drawEnemyGroundTelegraphs,
  drawGeneralInk,
  onEnemyAttackParried,
  setEnemyMurmur,
  triggerEnemySuspicion,
  updateGeneralRig,
} from './enemyRig.js';
import { createSwordsmanRig, drawSwordsmanInk, startCombatAction, triggerHeroDeath, updateSwordsmanRig } from './skeletonRig.js';
import {
  AFTERLIGHT_REST_SPOT,
  buildAfterlightWaypoints,
  collectStageDepthDrawables,
  createWorldStage,
  cycleTimeOfDay,
  drawCanalLightingOverlay,
  drawStageDebris,
  drawStageFootprintsDebug,
  drawStageHazardStrikes,
  drawStageProjectiles,
  drawTeaNpcMurmur,
  drawWorldBackdrop,
  drawWorldForeground,
  drawWorldGroundLayer,
  fellTreeProp,
  findGrappleTarget,
  getNearestBladeScar,
  getNearestCampfire,
  getNearestCanalBrazier,
  getNearestDrawbridgeLever,
  getNearestSluiceWheel,
  getNearestStorySpot,
  getNearestZiplineEndpoint,
  getNearestZiplinePost,
  getNearestTravelerNpc,
  getTerrainPhysicsAt,
  getTimePreset,
  getTriggeredRegionExit,
  isActorInReedCover,
  isHeroInFireHazard,
  isNearAfterlightLamp,
  isNearCampfire,
  isNearTeaShed,
  igniteFireAt,
  isSightBlockedByWalls,
  isWalkableStagePoint,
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
  throwDistractionPebble,
  updateWorldStage,
  WORLD_BOUNDS,
} from './worldStage.js';
import {
  BLADE_SCARS,
  createWorldFacts,
  resolveTravelerDialogue,
} from './worldFacts.js';
import {
  DEFAULT_REGION_ID,
  drawInkWorldMapOverlay,
  getRegionDef,
  REGION_WARP_SPOTS,
  resolveRegionAtPoint,
  SEAMLESS_OUTER_ENEMIES,
} from './worldRegions.js';
import {
  clearWorldMemory,
  createWorldMemorySnapshot,
  formatMemorySummary,
  loadWorldMemory,
  REST_POINTS,
  saveWorldMemory,
} from './worldMemory.js';

function boot() {
  const canvas = document.getElementById('stage-canvas');
  const ctx = canvas.getContext('2d');
  const bank = createBrushBank();
  const audio = createDuelAudio();
  const paperPattern = ctx.createPattern(bank.paper, 'repeat');
  const toothPattern = ctx.createPattern(bank.inkTooth, 'repeat');

  const charCanvas = document.createElement('canvas');
  const charCtx = charCanvas.getContext('2d');

  let viewW = 1280;
  let viewH = 720;
  let dpr = 1;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewW = Math.max(640, window.innerWidth);
    viewH = Math.max(420, window.innerHeight);
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    charCanvas.width = canvas.width;
    charCanvas.height = canvas.height;
  }
  resize();
  window.addEventListener('resize', resize);

  const ui = {
    zoom: 0.90,
    timeScale: 1.0,
    paused: false,
    aiMode: 'duel',       // duel | parry_drill | passive
    renderStyle: 'ink',   // ink | skeleton | silhouette
    duelResult: null,     // null | 'win' | 'lose'
  };

  let stage, hero, enemies, boss;
  let raiderSoldier, spearSoldier, archerSoldier;
  let camX = 420;
  let activeLore = null;   // { x, y, title, lines, timer }
  let globalStoryFlags = null;
  let worldFacts = createWorldFacts();
  function syncHeroSkillsFromFacts() {
    if (!hero || !hero.skills) return;
    hero.skills.echoIaido = worldFacts.has('scar_echo_iaido');
    hero.skills.doubleBlink = worldFacts.has('scar_double_blink');
    hero.skills.parryEmber = worldFacts.has('scar_parry_ember');
    hero.skills.ironBreaker = worldFacts.has('scar_iron_breaker');
    hero.skills.whetstone = worldFacts.has('laochen_pass_given');
    hero.skills.shadowSense = worldFacts.has('skill_shadow_sense');
    hero.skills.galeBlade = worldFacts.has('skill_gale_blade');
    hero.skills.shatterGuard = worldFacts.has('skill_shatter_guard');
  }
  function syncFactsFromWorld() {
    const sf = globalStoryFlags;
    if (sf) {
      worldFacts.set('talked_tea_npc', Boolean(sf.talkedTeaNpc));
      worldFacts.set('tea_gifted', Boolean(sf.teaGifted));
      worldFacts.set('read_bounty', Boolean(sf.readBounty));
      worldFacts.set('used_side_path', Boolean(sf.usedSidePath));
      worldFacts.set('reached_main_node', Boolean(sf.reachedMainNode));
      worldFacts.set('boss_defeated', Boolean(sf.bossDefeated));
      worldFacts.set('afterlight_lit', Boolean(sf.afterlightLit));
    }
    const hub = worldState.regionCache[DEFAULT_REGION_ID];
    if (hub) {
      if (hub.raiderSoldier) worldFacts.set('guard_raider_alive', hub.raiderSoldier.animState !== 'dead');
      if (hub.spearSoldier) worldFacts.set('guard_spearman_alive', hub.spearSoldier.animState !== 'dead');
      if (hub.archerSoldier) worldFacts.set('guard_archer_alive', hub.archerSoldier.animState !== 'dead');
    }
    syncHeroSkillsFromFacts();
  }
  const worldState = {
    currentRegion: DEFAULT_REGION_ID,
    visitedRegions: new Set([DEFAULT_REGION_ID]),
    regionCache: {},
    savedRegionStates: {},
    mapOpen: false,
    transition: null,      // { to, arriveX, arriveY, arriveFacing, timer, duration, swapped }
    exitCooldown: 0,
  };
  function curBounds() {
    return (stage && stage.bounds) || WORLD_BOUNDS;
  }
  const storyDir = {
    banterCd: 2.2,
    banterIdx: 0,
    pendingReply: null,    // { speaker, text, delay }
    archerSoloCd: 5.5,
    archerLineIdx: 0,
    bossSoloCd: 4.5,
    bossLineIdx: 0,
    outerSceneCd: 2.2,
    outerSceneIdx: {},
  };

  // 外延各区域活态剧情剧本（玩家走近尚未惊动时，实时揭示主线阴谋、Boss 渊源与破阵弱点，告别哑巴木桩怪！）
  const OUTER_REGION_SCENES = {
    '0,-1': [
      ['raider_n1', '灰隼，上面发来的玄墨密捕令看清没？凡探查流民碑的捉钱客，格杀勿论！', 'archer_n1', '盯紧了！那块碑刻着景元九年冬放粮的旧案，绝不能让外人瞧见！'],
      ['archer_n1', '西边断崖那棵老枯树摇摇晃晃的，劈倒了可别让人摸过裂谷去拿残锋。', 'raider_n1', '怕什么，悬赏三百两一贴出去，那帮刀客自己就和裴骁拼个两败俱伤了。'],
    ],
    '0,-2': [
      ['monolith_f1', '寒羽，高台上盯紧点！山下听说又来了个戴斗笠使横刀的，怕是玄墨卫的探子！', 'archer_f1', '放心，这霜骨绝壁朔风骤起时寸步难行，不躲石碑后头根本顶不住！'],
      ['monolith_f2', '沈剑师在东头剑冢闭关三年，就为等当年那位故人归来，咱们绝不能放奸细过崖！', 'archer_f1', '听说沈剑师的断剑悬索直通东关，可得替他守好崖口。'],
    ],
    '0,1': [
      ['raider_s1', '铁芦，刚听见暗渠水声涨了，赤苇娘子怕是在水闸那边戒备玄墨卫呢。', 'spearman_s1', '咱们守好这干河断桥。要是真有替百姓办事的侠客，绕过东边裂谷还有前人留下的步法刀痕。'],
    ],
    '0,2': [
      ['hookman_c1', '铁灯，油盆看紧了！这暗渠里藏着三百口北境逃出来的流民，决不能放官府鹰犬进去。', 'hookman_c2', '水闸秘图我贴身收着呢。真要逼急了，拉开北闸不仅通东关，还能顺水淹了总坛火药库！'],
      ['raider_c1', '踩浅水声音大得很，来人若不走石桥，咱们听水纹就能揪出他！', 'hookman_c1', '把灯举稳了，赤苇娘子说过，暗渠里灯灭则影现。'],
    ],
    '1,0': [
      ['spearman_e1', '沈羽，那箱扣押的凉州归乡路引还封在东头脆岩后头？老陈求了半年也没发下来。', 'archer_e1', '嘘！上头怕放走西关旧部走漏风声，严将军都下死令封关了，咱们少议论！'],
    ],
    '2,0': [
      ['shield_e1', '裂雷手，你刚才扒开那袋赈粮看了没？里面哗啦啦漏出来的全是赤沙！', 'bomber_e2', '闭嘴！谢大都督命咱们连夜烧干净！验粮簿我揣着，等严将军把铁闸一封，死无对证！'],
      ['bomber_e1', '高台火雷备齐了！记住别往自家盾阵扔，万一被人把火雷一刀抽回来，玄铁盾都得炸裂！', 'shield_e2', '少废话，守稳火油沟，一只苍蝇都别放去铁闸关！'],
    ],
    '4,0': [
      ['shield_z1', '铁闸关外狼烟起了……那个戴斗笠的，真从赤沙断驿一路杀到凉州总坛来了。', 'archer_z1', '大都督在殿内早布好了玄墨杀阵！不过……若是南面暗渠水闸开了，底下火药库怕是要遭殃！'],
    ],
  };

  const ARCHER_SOLO_LINES = {
    dusk:  ['这几根箭羽都磨毛了，得趁天黑前理顺。', '希望今晚别真来捉钱客……我还没射过活人呢。'],
    wind:  ['风这么大，箭飞出去起码偏半尺。', '老陈说听见动静就先搭箭，可别把商队给误伤了。'],
    night: ['石门那边黑漆漆的……得盯紧芦苇丛。', '再攒半年饷银，就能把城南两亩地赎回来了。'],
  };

  // 小兵生活对话剧本（按时辰变化，仅未开战时静静流淌，开战瞬间彻底隐去）
  const COURTYARD_BANTER = {
    dusk: [
      ['raider', '老陈，这破刀豁口都磨不平了……三个月没发饷，咱们真要替官府守这鬼地方？', 'spearman', '小声点！裴百户耳朵灵得很。熬过这月，我领了路引就能回凉州见闺女了。'],
      ['raider', '听说西边来了个戴斗笠的捉钱客，专拿悬赏杀官兵。', 'spearman', '莫胡说……裴百户当年可是破过北狄的，真来了人，咱们靠油坛和残柱也未必输。'],
      ['spearman', '阿七，灯笼底下那坛黑油离火远着点，别又毛手毛脚点着了！', 'raider', '知道知道，这不是天黑风凉，借点灯火磨刀嘛。'],
    ],
    wind: [
      ['raider', '呸！一嘴红沙！这种鬼天连骆驼商队都不走，守给谁看？', 'spearman', '风大才容易摸近人，把刀收好，别在这儿偷懒打盹。'],
      ['spearman', '昨夜西口篝火是不是有人来过？灰还温着。', 'raider', '兴许是逃荒的吧……算了，只要别抢咱们那几坛烧酒就行。'],
    ],
    night: [
      ['raider', '老陈……今晚月亮红得瘆人，我眼皮直跳。', 'spearman', '别自己吓自己。守好那盏灯，天一亮就换岗。'],
      ['spearman', '等回了凉州，我要先给闺女买两串糖人，再也不碰这铁枪了。', 'raider', '哈，你这回要是真领到饷银，记得请我喝一坛好酒。'],
    ],
  };

  const BOSS_SOLO_LINES = {
    dusk:  ['又是一日残阳……朝堂那帮人，早就忘了西关还有座断驿。', '这坛酒快见底了，风沙倒还烈得很。'],
    wind:  ['朔风起时，最适合磨锋。', '大朔的气数，就像这断墙一样，风一吹便碎。'],
    night: ['血月照孤关……不知今晚来的是故人，还是捉钱客。', '旧袍未洗，陌刀未钝。'],
  };

  const loreScrollEl = document.getElementById('lore-scroll');
  const loreTitleEl = document.getElementById('lore-title');
  const loreBodyEl = document.getElementById('lore-body');

  function showLore(spot) {
    activeLore = { x: spot.x, y: spot.y, title: spot.title, lines: spot.lines, timer: 9.0 };
    if (spot.ref && spot.kind === 'relic') {
      spot.ref.read = true;
      if (spot.ref.factKey) {
        const newlySet = worldFacts.set(spot.ref.factKey, true);
        syncHeroSkillsFromFacts();
        if (newlySet) {
          audio.play('shrine_solve');
          fx.healVignette = Math.max(fx.healVignette, 0.36);
          showSaveToast(spot.ref.toastText || '已获关键线索（记入舆图行迹）', 3.4);
        }
      }
    }
    if (spot.kind === 'bounty') {
      stage.storyFlags.readBounty = true;
      worldFacts.set('read_bounty', true);
    }
    if (spot.ref && spot.kind === 'lore_tablet') {
      const idToFact = {
        lore_north_stele: 'read_north_stele',
        lore_river_letter: 'read_river_letter',
        lore_west_caravan: 'read_west_caravan',
        lore_east_order: 'read_east_order',
        lore_east_pass_box: 'obtained_liangzhou_pass',
        lore_canal_ledger: 'read_canal_ledger',
        lore_cliff_inscription: 'read_cliff_inscription',
        lore_red_sand_sacks: 'found_red_sand_sacks',
      };
      const fk = spot.ref.factKey || idToFact[spot.ref.id];
      if (fk) {
        const newlySet = worldFacts.set(fk, true);
        if (newlySet && fk === 'obtained_liangzhou_pass') {
          showSaveToast('已获「凉州路引匣」（记入舆图行迹）', 2.8);
        }
      }
    }
    if (loreTitleEl) loreTitleEl.textContent = spot.title;
    if (loreBodyEl) loreBodyEl.innerHTML = spot.lines.map((l) => `<div>${l}</div>`).join('');
    loreScrollEl?.classList.add('visible');
    audio.play('relic_read');
  }

  function hideLore() {
    activeLore = null;
    loreScrollEl?.classList.remove('visible');
  }

  function getCourtyardGuards() {
    return [raiderSoldier, spearSoldier, archerSoldier].filter(Boolean);
  }

  function interactTeaShed() {
    const shed = stage.props.find((p) => p.type === 'tea_shed');
    if (!shed) return;
    const sf = stage.storyFlags;
    const guards = getCourtyardGuards();
    const aliveGuards = guards.filter((g) => g.animState !== 'dead').length;
    const bossDead = boss && boss.animState === 'dead';
    const firstVisit = !sf.talkedTeaNpc;

    let title = '废茶棚 · 断臂伤卒老马';
    let lines;

    const bossSpared = worldFacts.has('boss_spared');
    if (bossDead || bossSpared) {
      if (bossSpared && worldFacts.has('laochen_pass_given')) {
        lines = [
          '“东关既通、路引也回到了老陈手里，裴百户又保住了性命……这赤沙驿，总算有了点活气。”',
          '“阁下若真要往东查那桩沉沙旧案，记住：无灯暗渠和镇抚司里，还有当年活着的人。”',
        ];
      } else if (bossSpared) {
        lines = [
          '“你竟折印留了裴百户一命……院里那几个活下来的小子，多半已经各自收拾行囊去四方荒野寻活路了。”',
          '“西风沙口、北碑林、南干河床——有空走一遭，说不定还能碰上故人。”',
        ];
      } else if (aliveGuards === guards.length) {
        lines = [
          '“东头狼烟起了……裴百户败了，可院里那三个小子一个没少。”',
          '“你这把刀，倒比官府的公文懂分寸。残茶尚温，歇脚再上路罢。”',
        ];
      } else if (aliveGuards === 0) {
        lines = [
          '“狼烟冲天，院里也彻底静了……阿七、老陈、小林，都没撑过今晚。”',
          '“你拿了你想要的。这荒驿，没什么可借的路了。”',
        ];
      } else {
        lines = [
          '“东边烽燧已燃。院里还剩几个喘气的，听见主将倒了，自会收刀散去。”',
          '“风沙会埋了血印，走吧。”',
        ];
      }
    } else if (sf.reachedMainNode) {
      if (aliveGuards === guards.length) {
        lines = [
          '“呵，真让你从南墙根摸过去了——那三个守卫至今还在院里守着空道。”',
          '“石门后头是裴百户亲自坐镇，陌刀沉重，别硬抗，看准刀光弹开。”',
        ];
      } else if (aliveGuards === 0) {
        lines = [
          '“你从正面硬杀过去的……院里连磨刀声都断了。”',
          '“石门后便是裴百户。事已至此，留神他收刀后的慢劈。”',
        ];
      } else {
        lines = [
          '“院里动过刀，倒没想到你还折回茶棚。”',
          '“石门后就是裴百户。若想省些气力，南墙根那条苇沟照旧能绕。”',
        ];
      }
    } else if (aliveGuards < guards.length) {
      lines = [
        '“院里已经见血了……余下的弟兄怕是盯得更紧。”',
        '“棚后南墙外那三段矮垣和苇丛仍能遮住视线，别按 Shift 疾跑，贴墙根轻步就能直接绕到石门外。”',
      ];
    } else if (worldFacts.has('read_north_stele') || worldFacts.has('read_east_order')) {
      lines = [
        '“你去过北碑林或东关了？那你该明白，当年景元九年冬夜放粮救民的是裴百户，如今封路灭口的是镇抚司。”',
        '“真要与裴百户交手，若留他一线生机，兴许能从他口中问出你手中这把长横刀的来历。”',
      ];
    } else if (firstVisit) {
      lines = [
        '“前头三个弟兄都是欠饷苦命人，未必非得见血。”',
        '“棚后南墙塌了半截，趁阿七低头磨刀时，别按 Shift 疾跑，贴着三段矮垣与高苇轻步绕行，能悄声穿过院落、直抵石门外的裴百户路段。”',
      ];
    } else {
      lines = [
        '“记住，别在缺口处按 Shift 疾跑——直接轻步贴着南墙根和芦穗走，三个守卫的视线越不过残垣。”',
      ];
    }

    // 仅限本局首次造访赠一次温茶（绝不重复发奖励，也不刷新敌人）
    if (!sf.teaGifted) {
      sf.teaGifted = true;
      if (hero.hp < hero.maxHp) {
        hero.hp = Math.min(hero.maxHp, hero.hp + 28);
        lines = [...lines, '（老马递来半碗温茶，气血略复。）'];
      } else if ((hero.gourds || 0) < 3) {
        hero.gourds = (hero.gourds || 0) + 1;
        lines = [...lines, '（老马顺手塞来一壶粗酒备身。）'];
      }
      fx.healVignette = 0.42;
      spawnHealWisps(hero.x, hero.y - 36, 10);
    }

    sf.talkedTeaNpc = true;
    if (stage.teaNpc) {
      stage.teaNpc.murmur = null;
      stage.teaNpc.cueGestureT = 0;
    }
    showLore({ kind: 'npc', ref: shed, x: shed.x, y: shed.y, title, lines });
  }

  function stepStoryDirector(dt) {
    // 任何一名敌兵处于激战态时，自动隐藏底部残笺阅读栏，确保战斗零干扰
    const inCombat = enemies.some((e) => e.animState !== 'dead' && e.alertState === 'combat');
    if (inCombat && activeLore) hideLore();

    if (activeLore) {
      activeLore.timer -= dt;
      if (activeLore.timer <= 0 || Math.hypot(hero.x - activeLore.x, (hero.y - activeLore.y) * 1.45) > 135) {
        hideLore();
      }
    }

    if (storyDir.pendingReply) {
      storyDir.pendingReply.delay -= dt;
      if (storyDir.pendingReply.delay <= 0) {
        const rep = storyDir.pendingReply;
        storyDir.pendingReply = null;
        if (rep.speaker && rep.speaker.animState !== 'dead' && rep.speaker.alertState === 'routine') {
          setEnemyMurmur(rep.speaker, rep.text, 3.6);
        }
      }
    }

    if (ui.duelResult === 'lose' || hero.hp <= 0 || hero.animState === 'dead') return;

    // 阿七与老陈双人日常闲聊（仅战前未收兵且未入茶棚静坐时触发）
    const bothCalm = raiderSoldier && spearSoldier
      && raiderSoldier.animState !== 'dead' && spearSoldier.animState !== 'dead'
      && raiderSoldier.alertState === 'routine' && spearSoldier.alertState === 'routine'
      && !raiderSoldier.standDown && !spearSoldier.standDown
      && !raiderSoldier.afterlightState && !spearSoldier.afterlightState;
    if (bothCalm && Math.abs(hero.x - 1180) < 680) {
      storyDir.banterCd -= dt;
      if (storyDir.banterCd <= 0) {
        const pool = COURTYARD_BANTER[stage.timeId] || COURTYARD_BANTER.dusk;
        const pair = pool[storyDir.banterIdx % pool.length];
        storyDir.banterIdx += 1;
        const s1 = pair[0] === 'raider' ? raiderSoldier : spearSoldier;
        const s2 = pair[2] === 'raider' ? raiderSoldier : spearSoldier;
        // 搭话时彼此自然侧目相望
        s1.faceSign = s2.x >= s1.x ? 1 : -1;
        setEnemyMurmur(s1, pair[1], 3.5);
        storyDir.pendingReply = { speaker: s2, text: pair[3], delay: 3.1 };
        storyDir.banterCd = 9.5 + Math.random() * 3.5;
      }
    }

    // 小林东侧理箭独白（仅战前未收兵且未入茶棚静坐时低声自语）
    if (archerSoldier && archerSoldier.animState !== 'dead' && archerSoldier.alertState === 'routine' && !archerSoldier.standDown && !archerSoldier.afterlightState && Math.abs(hero.x - archerSoldier.x) < 560) {
      storyDir.archerSoloCd -= dt;
      if (storyDir.archerSoloCd <= 0) {
        const lines = ARCHER_SOLO_LINES[stage.timeId] || ARCHER_SOLO_LINES.dusk;
        setEnemyMurmur(archerSoldier, lines[storyDir.archerLineIdx % lines.length], 3.5);
        storyDir.archerLineIdx += 1;
        storyDir.archerSoloCd = 8.5 + Math.random() * 4.0;
      }
    }

    // 本局行迹追踪（仅在赤沙断驿主域内追踪院落潜行与东门推进）
    const sf = stage.storyFlags;
    const guards = getCourtyardGuards();
    const aliveGuards = guards.filter((g) => g.animState !== 'dead').length;
    if (worldState.currentRegion === DEFAULT_REGION_ID) {
      if (!sf.usedSidePath && hero.x >= 1650 && hero.y >= 565 && aliveGuards > 0) {
        sf.usedSidePath = true;
      }
      if (!sf.reachedMainNode && (hero.x >= 1690 || (boss && boss.awake))) {
        sf.reachedMainNode = true;
      }
    }

    // 废茶棚老马首次西侧接近一次性招呼（茶棚入视野且向东离开西口早段触发；不锁操控、不重播）
    const npc = stage.teaNpc;
    if (npc) {
      const anyGuardAlert = guards.some((g) => g.animState !== 'dead' && g.alertState !== 'routine');
      const leftFork = hero.x > 840 || hero.x < 200;
      if (npc.murmur) {
        npc.murmur.life -= dt;
        if (inCombat || sf.talkedTeaNpc) {
          npc.murmur = null;
          npc.cueGestureT = 0;
        } else if (anyGuardAlert || leftFork) {
          npc.murmur.life = Math.min(npc.murmur.life, 0.35);
          npc.cueGestureT = Math.min(npc.cueGestureT || 0, 0.35);
        }
        if (npc.murmur && npc.murmur.life <= 0) npc.murmur = null;
      }
      const halfView = (viewW * 0.5) / ui.zoom;
      const teaInView = (npc.x + 76 <= camX + halfView) && (npc.x - 86 >= camX - halfView);
      const canCue = !npc.greetedOnce
        && !inCombat
        && !anyGuardAlert
        && !activeLore
        && aliveGuards === guards.length
        && !sf.talkedTeaNpc && !sf.teaGifted && !sf.reachedMainNode && !sf.usedSidePath && !sf.bossDefeated
        && teaInView
        && hero.vx > 20
        && hero.x >= 280 && hero.x <= 770;
      if (canCue) {
        npc.greetedOnce = true;
        npc.murmur = { text: '借道？来喝口茶。', life: 6.2, maxLife: 6.2 };
        npc.cueGestureT = 2.8;
      }
    }

    // 裴骁战败后，幸存院落守卫低头停手并在玩家路过回访时流露真实回响
    if (sf.bossDefeated) {
      for (const g of guards) {
        if (g.animState === 'dead' || !g.standDown || g.standDownRemarked || g.afterlightState) continue;
        if (Math.hypot(hero.x - g.x, (hero.y - g.y) * 1.35) < 170) {
          g.standDownRemarked = true;
          const line = g.archetype === 'raider'
            ? '裴百户……倒了？罢了，这饷银不要也罢。'
            : g.archetype === 'spearman'
              ? '主将既败，老朽不拦了……还能回凉州见闺女。'
              : '弓已松弦……多谢阁下留手。';
          setEnemyMurmur(g, line, 4.0);
        }
      }
    }

    // 外延各区域活态剧情剧本：玩家步入该域视野且尚未惊动守卫时，触发阵营争执与线索对白！
    const regScenes = OUTER_REGION_SCENES[worldState.currentRegion];
    if (regScenes && regScenes.length && !inCombat) {
      storyDir.outerSceneCd -= dt;
      if (storyDir.outerSceneCd <= 0) {
        const curIdx = storyDir.outerSceneIdx[worldState.currentRegion] || 0;
        const sc = regScenes[curIdx % regScenes.length];
        const s1 = enemies.find((e) => e.regionKey === sc[0] && e.animState !== 'dead' && e.alertState === 'routine' && !e.standDown);
        const s2 = enemies.find((e) => e.regionKey === sc[2] && e.animState !== 'dead' && e.alertState === 'routine' && !e.standDown);
        const actorLead = s1 || s2;
        if (actorLead && Math.hypot(hero.x - actorLead.x, hero.y - actorLead.y) < 780) {
          storyDir.outerSceneIdx[worldState.currentRegion] = curIdx + 1;
          if (s1 && s2) {
            s1.faceSign = s2.x >= s1.x ? 1 : -1;
            setEnemyMurmur(s1, sc[1], 4.2);
            storyDir.pendingReply = { speaker: s2, text: sc[3], delay: 3.4 };
          } else {
            setEnemyMurmur(actorLead, s1 ? sc[1] : sc[3], 4.2);
          }
          storyDir.outerSceneCd = 11.5 + Math.random() * 3.5;
        } else {
          storyDir.outerSceneCd = 1.6;
        }
      }
    }

    // 活跃区域 Boss 战前独白（根据玩家掌握的线索实时变化，而非机械等打！）
    if (boss && boss.animState !== 'dead' && boss.alertState === 'routine' && Math.hypot(hero.x - boss.x, hero.y - boss.y) < 740) {
      storyDir.bossSoloCd -= dt;
      if (storyDir.bossSoloCd <= 0) {
        let line = null;
        if (boss.archetype === 'general') {
          if (worldFacts.hasTruthLead() && storyDir.bossLineIdx === 0) {
            line = '既已查明悬赏灭口真相，何必再替朝堂拔刀？罢了，让我看看你这路刀势！';
          } else if (sf.usedSidePath && aliveGuards === guards.length && storyDir.bossLineIdx === 0) {
            line = '外头竟无一声示警……倒是个懂藏锋的。';
          } else {
            const lines = BOSS_SOLO_LINES[stage.timeId] || BOSS_SOLO_LINES.dusk;
            line = lines[storyDir.bossLineIdx % lines.length];
          }
        } else if (boss.archetype === 'shen') {
          line = worldFacts.has('intel_cliff_oath')
            ? '你怀里带着断碑守山令……那刀势，果然是你从沉沙谷活了下来！拔刀让我一验！'
            : '三年风雪未散，能独自闯过霜骨绝壁的横刀客，世间只剩一人。';
        } else if (boss.archetype === 'chiwei') {
          line = worldFacts.has('intel_canal_valve')
            ? '连水闸秘图都落在你手里了……既不是谢无咎的狗，便接我三招验明正身！'
            : '暗渠之下尽是活命的流民，若为玄墨卫而来，今日便留在此处熄灯。';
        } else if (boss.archetype === 'yantuo') {
          line = worldFacts.has('found_red_sand_sacks')
            ? '……你说满营麻袋装的全是赤沙？休要妖言惑众！赢过我手中玄铁盾再开口！'
            : '铁闸关外就是凉州总坛。奉旨守关之人，绝不退后半步。';
        } else if (boss.archetype === 'xiewujiu') {
          line = stage.powderFlooded
            ? '暗渠之水竟倒灌进了火药库……好手段！沉沙谷漏网的死士，今日总坛一并了结！'
            : '三百两悬赏果然把你引到总坛来了。沉沙旧案，今夜随你一同埋葬！';
        }
        if (line) setEnemyMurmur(boss, line, 4.4);
        storyDir.bossLineIdx += 1;
        storyDir.bossSoloCd = 9.0 + Math.random() * 4.0;
      }
    }
  }
  let camY = 472;
  let heroHpLag = 100;
  let bossHpLag = 240;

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
  };

  function showAreaTitle(main, sub = '', dur = 2.6) {
    fx.titleMain = main;
    fx.titleSub = sub;
    fx.titleTimer = dur;
  }

  function spawnCutFlash(x, y, faceSign, { heavy = false, execution = false, color = INK.CINNABAR, angle = null } = {}) {
    const baseAng = angle != null
      ? angle
      : (faceSign === 1 ? -0.48 : Math.PI + 0.48) + (Math.random() - 0.5) * 0.42;
    fx.cutFlashes.push({
      x, y, angle: baseAng,
      heavy, execution, color,
      elapsed: 0,
      duration: execution ? 0.34 : heavy ? 0.25 : 0.17,
    });
    if (fx.cutFlashes.length > 14) fx.cutFlashes.shift();
  }

  function spawnShockwave(x, y, { maxR = 92, color = INK.GOLD, inkColor = INK.CHAR, heavy = false, squashY = 1.0, duration = 0.32 } = {}) {
    fx.shockwaves.push({ x, y, maxR, color, inkColor, heavy, squashY, elapsed: 0, duration });
    if (fx.shockwaves.length > 12) fx.shockwaves.shift();
  }

  function spawnHealWisps(x, y, count = 12) {
    for (let i = 0; i < count; i++) {
      const maxL = 0.55 + Math.random() * 0.40;
      fx.healWisps.push({
        x: x + (Math.random() - 0.5) * 44,
        y: y - Math.random() * 32,
        vx: (Math.random() - 0.5) * 28,
        vy: -(70 + Math.random() * 95),
        r: 2.2 + Math.random() * 2.8,
        color: i % 2 === 0 ? '#b2e89c' : '#ffe696',
        life: maxL, maxLife: maxL,
      });
    }
  }

  function spawnInkFlicks(x, y, faceSign, count, accentColor = INK.CINNABAR, speedScale = 1.0, upwardBias = 70, angle = null) {
    const baseAng = typeof angle === 'number'
      ? angle
      : (faceSign === 1 ? -0.35 : Math.PI + 0.35);
    for (let i = 0; i < count; i++) {
      const ang = baseAng + (Math.random() - 0.5) * 2.05;
      const spd = (150 + Math.random() * 340) * speedScale;
      const maxL = 0.24 + Math.random() * 0.26;
      fx.inkFlicks.push({
        x, y,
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
        x: x + (Math.random() - 0.5) * 26, y: y - 2, groundY: y + dirY * 12 + (Math.random() - 0.5) * 10,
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
        y: y - 4 + latY * (4 + Math.random() * 14) + dirY * 6,
        vx: latX * (55 + Math.random() * 120) + dirX * 55,
        vy: -(20 + Math.random() * 64) + dirY * 38,
        r: (10 + Math.random() * 14) * (heavy ? 1.24 : 0.92), grow: 36 + Math.random() * 28,
        dark: i % 3 === 0, life: maxL, maxLife: maxL,
      });
    }
  }

  function audioPanAt(wx) {
    if (!Number.isFinite(wx)) return 0;
    return clamp((wx - camX) / Math.max(320, viewW * 0.55), -0.65, 0.65);
  }

  function kickCamera(angle, power = 9) {
    const a = typeof angle === 'number' ? angle : (hero ? hero.facing : 0);
    fx.camKickX = clamp(fx.camKickX + Math.cos(a) * power, -22, 22);
    fx.camKickY = clamp(fx.camKickY + Math.sin(a) * power * 0.75, -18, 18);
  }

  function handleEffect(ev) {
    fx.hitstop = Math.max(fx.hitstop, Math.min(0.15, (ev.hitstop || 0) * 0.72));
    fx.shake = Math.max(fx.shake, ev.shake || 0);
    fx.shakeDir = ev.faceSign || 1;
    fx.camZoomPulse = Math.max(fx.camZoomPulse, ev.zoom || 0);

    if (ev.type === 'dash') {
      audio.play('dash');
    } else if (ev.type === 'slash_light' || ev.type === 'enemy_whoosh_light') {
      audio.play('slash_light');
      if (ev.type === 'slash_light') {
        spawnInkFlicks(ev.x, ev.y, ev.faceSign, 7, (hero && hero.frostBladeTimer > 0) ? '#b8f2ff' : INK.CINNABAR, 0.85, 35, ev.angle);
        if (hero && hero.frostBladeTimer > 0 && (hero._frostWaveCd || 0) <= 0) {
          hero._frostWaveCd = 0.34;
          spawnSwordWave(stage, {
            owner: hero, team: 'hero',
            x: ev.x, y: hero.y - 52, groundY: hero.y,
            angle: typeof ev.angle === 'number' ? ev.angle : hero.facing,
            speed: 620, dmg: 18, postureDmg: 24, heavy: false, frost: true, life: 0.78,
          });
        }
      }
    } else if (ev.type === 'slash_heavy_whoosh' || ev.type === 'enemy_whoosh_heavy') {
      audio.play('slash_heavy');
      if (ev.type === 'slash_heavy_whoosh') spawnInkFlicks(ev.x, ev.y - 16, ev.faceSign, 10, INK.GOLD, 0.95, 22, ev.angle);
    } else if (ev.type === 'iaido_burst') {
      audio.play('iaido_burst');
      fx.flashPulse = Math.max(fx.flashPulse, 0.28);
      spawnShockwave(ev.x, ev.y, { maxR: 84, color: INK.CINNABAR, heavy: true, duration: 0.26 });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign, 20, INK.CINNABAR, 1.35, 32, ev.angle);
      if (hero && (hero.frostBladeTimer > 0 || (hero.skills && hero.skills.galeBlade))) {
        spawnSwordWave(stage, {
          owner: hero, team: 'hero',
          x: ev.x, y: hero.y - 52, groundY: hero.y,
          angle: typeof ev.angle === 'number' ? ev.angle : hero.facing,
          speed: 700, dmg: 24, postureDmg: 30, heavy: true, frost: true, life: 0.88,
        });
      }
    } else if (ev.type === 'iaido_echo_detonate') {
      audio.play('hit_heavy');
      fx.flashPulse = Math.max(fx.flashPulse, 0.22);
      spawnShockwave(ev.x, ev.y, { maxR: 98, color: INK.CINNABAR, heavy: true, duration: 0.28 });
      spawnCutFlash(ev.x, ev.y, ev.faceSign, { heavy: true, color: '#e63428', angle: ev.angle });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign, 18, INK.CINNABAR, 1.30, 48, ev.angle);
      const sx = ev.x2 - ev.x1, sy = ev.y2 - ev.y1;
      const lenSq = Math.max(1, sx * sx + sy * sy);
      for (const en of enemies) {
        if (en.animState === 'dead' || en.animState === 'mercy_kneel') continue;
        const t = clamp(((en.x - ev.x1) * sx + (en.y - ev.y1) * sy) / lenSq, 0, 1);
        const px = ev.x1 + sx * t, py = ev.y1 + sy * t;
        if (Math.hypot(en.x - px, (en.y - py) * 1.2) <= 78) {
          applyHitToEnemy(en, hero, { dmg: 22, postureDmg: 32, heavy: true, guardBreak: true }, {
            onEffect: handleEffect,
            mercyEligible: en === boss && worldFacts.hasTruthLead(),
          });
        }
      }
    } else if (ev.type === 'ground_slam') {
      audio.play('ground_slam');
      const isPlunge = Boolean(ev.isPlunge);
      const dropBonus = isPlunge ? clamp(1 + ((ev.dropDist || 32) - 36) / 135, 1.0, 1.48) : 1.0;
      fx.flashPulse = Math.max(fx.flashPulse, isPlunge ? 0.36 : (ev.heavy ? 0.30 : 0.14));
      if (isPlunge) fx.impactFrame = Math.max(fx.impactFrame, 0.036);
      fx.cracks.push({ x: ev.x, y: ev.y, faceSign: ev.faceSign || 1, angle: ev.angle, scale: isPlunge ? 1.32 * dropBonus : (ev.heavy ? 1.18 : 0.88), life: 2.8, maxLife: 2.8 });
      if (fx.cracks.length > 6) fx.cracks.shift();
      fx.plumes.push({ x: ev.x, y: ev.y, faceSign: ev.faceSign || 1, angle: ev.angle, heavy: Boolean(ev.heavy), elapsed: 0, duration: isPlunge ? 0.54 : (ev.heavy ? 0.48 : 0.36) });
      const slamR = (isPlunge ? 136 * dropBonus : (ev.heavy ? 112 : 68)) * (hero && hero.skills && hero.skills.ironBreaker && ev.heavy ? 1.30 : 1.0);
      spawnShockwave(ev.x, ev.y, { maxR: slamR, color: isPlunge ? '#ffe28a' : INK.GOLD, heavy: Boolean(ev.heavy), squashY: 0.42, duration: isPlunge ? 0.38 : 0.34 });

      const hasFrostPower = Boolean(hero && ((hero.skills && hero.skills.galeBlade) || ev.fullFrostCharged || (hero.frostBladeTimer || 0) > 0));
      if (ev.heavy && hero && hasFrostPower) {
        const isGaleMaster = Boolean(hero.skills && hero.skills.galeBlade);
        spawnSwordWave(stage, {
          owner: hero, team: 'hero',
          x: ev.x, y: hero.y - 52, groundY: hero.y,
          angle: typeof ev.angle === 'number' ? ev.angle : hero.facing,
          speed: isGaleMaster ? 720 : 620,
          dmg: isGaleMaster ? 28 : 22,
          postureDmg: isGaleMaster ? 34 : 28,
          heavy: true,
          frost: true,
          life: isGaleMaster ? 1.08 : 0.86,
        });
      }

      if (isPlunge && hero) {
        // 天降坠星劈触地 360° 环状震荡裁决：破盾、击飞入渊、劈树、碎冰、塌柱一气呵成！
        resolveWeaponEnvHits(stage, hero, { id: 'plunge_cleave', reach: 152, heavy: true, guardBreak: true, isPlunge: true }, enemies, {
          onEffect: handleEffect,
          onHazardHit: applyHazardHit,
        });
        const didShatterIce = shatterTempIceNear(stage, ev.x, ev.y, 96, enemies, {
          onEffect: handleEffect,
          onHazardHit: applyHazardHit,
        });
        if (!didShatterIce && hasFrostPower) {
          spawnTempIceAt(stage, ev.x, ev.y, enemies, { rx: 68, ry: 44, onEffect: handleEffect });
        }
        const plungeRad = 136 * dropBonus;
        for (const en of enemies) {
          if (en.animState === 'dead' || en.animState === 'mercy_kneel') continue;
          if (hero.combat.hitTargets && hero.combat.hitTargets.has(en)) continue;
          const d = Math.hypot(en.x - ev.x, (en.y - ev.y) * 1.2);
          if (d <= plungeRad) {
            if (hero.combat.hitTargets) hero.combat.hitTargets.add(en);
            en.awake = true;
            applyHitToEnemy(en, hero, {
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
              mercyEligible: en === boss && worldFacts.hasTruthLead(),
            });
            const kDx = en.x - ev.x, kDy = en.y - ev.y;
            const kD = Math.hypot(kDx, kDy) || 1;
            en.vx = (kDx / kD) * 310 * dropBonus;
            en.vy = (kDy / kD) * 230 * dropBonus;
          }
        }
      } else if (hasFrostPower) {
        spawnTempIceAt(stage, ev.x, ev.y, enemies, { rx: 60, ry: 38, onEffect: handleEffect });
      }

      if (ev.ignitesFire) {
        igniteFireAt(stage, ev.x, ev.y, 96, enemies, { onEffect: handleEffect, onHazardHit: applyHazardHit });
      }
      spawnInkFlicks(ev.x, ev.y - 8, ev.faceSign, isPlunge ? 28 : (ev.heavy ? 22 : 12), INK.GOLD, 1.25, 125, ev.angle);
      spawnSlamDebris(ev.x, ev.y, ev.faceSign, Boolean(ev.heavy), ev.angle);
    } else if (ev.type === 'jump_takeoff') {
      audio.play('jump_takeoff');
      fx.dustPuffs.push({
        x: ev.x, y: ev.y - 2, vx: 0, vy: -18,
        r: 11, grow: 38, dark: false, life: 0.30, maxLife: 0.30,
      });
    } else if (ev.type === 'jump_land') {
      audio.play('jump_land');
      spawnSlamDebris(ev.x, ev.y, hero ? hero.faceSign : 1, Boolean(ev.hard));
    } else if (ev.type === 'zipline_tick') {
      audio.play('zipline_slide');
      spawnInkFlicks(ev.x, ev.y, hero ? -hero.faceSign : -1, 4, '#ffe696', 0.55, 28);
    } else if (ev.type === 'tree_chop') {
      audio.play('tree_chop');
    } else if (ev.type === 'tree_fell') {
      audio.play('tree_fell');
      fx.flashPulse = Math.max(fx.flashPulse, 0.22);
      spawnShockwave(ev.x, ev.y, { maxR: 112, color: '#d8b47c', heavy: true, squashY: 0.42, duration: 0.36 });
      spawnSlamDebris(ev.x, ev.y, ev.faceSign || 1, true);
      if (ev.bridged) {
        showSaveToast('古木轰然架崖 · 独木桥已通！', 2.6);
      }
    } else if (ev.type === 'frost_imbue') {
      audio.play('ice_freeze');
      fx.flashPulse = Math.max(fx.flashPulse, 0.22);
      spawnShockwave(ev.x, ev.y, { maxR: 98, color: '#b8f2ff', heavy: true, duration: 0.32 });
      spawnInkFlicks(ev.x, ev.y, hero ? hero.faceSign : 1, 16, '#c8f4ff', 1.10, 58);
      showSaveToast('寒髓凝锋 · 24秒内挥刀激发霜风凝冰！', 2.6);
    } else if (ev.type === 'ice_freeze') {
      audio.play('ice_freeze');
      spawnInkFlicks(ev.x, ev.y - 4, 1, 7, '#d4f6ff', 0.65, 36);
    } else if (ev.type === 'ice_shatter') {
      audio.play('ice_shatter');
      fx.shake = Math.max(fx.shake, 11);
      spawnShockwave(ev.x, ev.y, { maxR: 96, color: '#dff8ff', heavy: true, duration: 0.30 });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign || 1, 16, '#c8f2ff', 1.15, 62);
    } else if (ev.type === 'reed_cut') {
      audio.play('reed_cut');
    } else if (ev.type === 'rope_snap') {
      audio.play('rope_snap');
      fx.clashes.push({ x: ev.x, y: ev.y, elapsed: 0, duration: 0.22, perfect: false });
    } else if (ev.type === 'pot_break') {
      audio.play('pot_break');
    } else if (ev.type === 'oil_spill') {
      audio.play('oil_splash');
      spawnInkFlicks(ev.x, ev.y - 6, 1, 14, INK.CHAR, 0.72, 60);
      spawnShockwave(ev.x, ev.y, { maxR: 72, color: '#4c5c6c', inkColor: INK.CHAR, squashY: 0.34, duration: 0.36 });
    } else if (ev.type === 'fire_ignite') {
      audio.play('fire_ignite');
      fx.shake = Math.max(fx.shake, 14);
      fx.flashPulse = Math.max(fx.flashPulse, 0.28);
      spawnShockwave(ev.x, ev.y, { maxR: (ev.r || 90) * 1.25, color: '#ff8e36', inkColor: '#7a1c14', heavy: true, squashY: 0.44, duration: 0.38 });
      spawnInkFlicks(ev.x, ev.y - 18, 1, 24, '#f08c28', 1.28, 120);
      for (const other of enemies) {
        if (other.animState !== 'dead' && other.alertState === 'routine' && Math.abs(other.x - ev.x) < 420) {
          triggerEnemySuspicion(other, ev.x, { onEffect: null, customLine: '走水了？！快看火油坛！' });
        }
      }
    } else if (ev.type === 'pillar_crack') {
      audio.play('pillar_crack');
      spawnSlamDebris(ev.x, ev.y - 24, 1, false);
      spawnShockwave(ev.x, ev.y - 36, { maxR: 54, color: '#e8b954', duration: 0.26 });
    } else if (ev.type === 'pillar_collapse') {
      audio.play('pillar_collapse');
      fx.flashPulse = Math.max(fx.flashPulse, 0.26);
      fx.impactFrame = Math.max(fx.impactFrame, 0.035);
      spawnShockwave(ev.x + (ev.faceSign || 1) * 46, ev.y, { maxR: 124, color: '#e8c488', heavy: true, squashY: 0.38, duration: 0.42 });
      spawnSlamDebris(ev.x + (ev.faceSign || 1) * 42, ev.y, ev.faceSign || 1, true);
    } else if (ev.type === 'gourd_pickup') {
      audio.play('gourd_heal');
      fx.healVignette = 0.55;
      spawnHealWisps(ev.x, ev.y + 42, 12);
    } else if (ev.type === 'boss_awaken') {
      stage.bossTriggered = true;
      if (ev.archetype === 'chiwei') {
        showAreaTitle('暗 渠 影 主 · 赤 苇 娘 子', '无灯伏影', 2.8);
      } else if (ev.archetype === 'shen') {
        showAreaTitle('断 碑 剑 师 · 沈 孤 鸿', '霜崖问风', 2.8);
      } else if (ev.archetype === 'yantuo') {
        showAreaTitle('镇 关 铁 壁 · 严 拓', '焦土重甲', 2.8);
      } else if (ev.archetype === 'xiewujiu') {
        audio.play('blood_moon');
        showAreaTitle('玄 墨 大 都 督 · 谢 无 咎', '血月总坛', 3.0);
      } else {
        showAreaTitle('镇 抚 司 · 裴 骁', '陌刀镇关', 2.8);
      }
    } else if (ev.type === 'boss_phase2') {
      audio.play('boss_phase2');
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
        showAreaTitle('断 剑 延 墨', '寒锋贯崖', 2.4);
      } else if (ev.archetype === 'yantuo') {
        showAreaTitle('弃 盾 焚 营', '焦土狂锋', 2.4);
      } else if (ev.archetype === 'xiewujiu') {
        showAreaTitle('玄 墨 惊 锋', '同门绝学', 2.6);
      }
    } else if (ev.type === 'boss_phase3') {
      audio.play('blood_moon');
      audio.play('thunder_strike');
      fx.shake = Math.max(fx.shake, 22);
      fx.camZoomPulse = Math.max(fx.camZoomPulse, 0.085);
      fx.inkContrastFlash = 0.85;
      fx.impactFrame = 0.055;
      fx.hurtVignette = Math.max(fx.hurtVignette, 0.42);
      spawnShockwave(ev.x, ev.y + 24, { maxR: 185, color: '#ff3848', inkColor: '#1a0c18', heavy: true, duration: 0.52 });
      spawnShockwave(ev.x, ev.y + 68, { maxR: 210, color: '#a8b8ff', heavy: true, squashY: 0.36, duration: 0.56 });
      spawnInkFlicks(ev.x, ev.y + 20, -1, 36, '#ff4858', 1.48, 128);
      showAreaTitle('血 月 镇 狱', '终局血战', 2.8);
    } else if (ev.type === 'bomb_fire') {
      audio.play('pebble_throw');
      spawnFireBomb(stage, ev);
    } else if (ev.type === 'shield_shatter') {
      audio.play('pillar_collapse');
      fx.flashPulse = Math.max(fx.flashPulse, 0.30);
      fx.shake = Math.max(fx.shake, 16);
      spawnShockwave(ev.x, ev.y, { maxR: 118, color: '#ffe08a', heavy: true, duration: 0.38 });
      spawnSlamDebris(ev.x, ev.y + 42, ev.faceSign || 1, true);
    } else if (ev.type === 'bomb_hit_hero') {
      if (hero.hp > 0 && hero.iframes <= 0) {
        hero.hp = Math.max(0, hero.hp - (ev.dmg || 18));
        hero.hitFlash = 0.26;
        hero.iframes = 0.42;
        fx.hurtVignette = Math.max(fx.hurtVignette, 0.70);
        if (hero.hp <= 0) onHeroDefeated(-hero.faceSign);
        else startCombatAction(hero, 'hurt_recoil', { onEffect: handleEffect });
      }
    } else if (ev.type === 'sword_wave_fire') {
      audio.play(ev.heavy ? 'slash_heavy' : 'slash_light');
      spawnSwordWave(stage, ev);
    } else if (ev.type === 'stele_shatter') {
      audio.play('pillar_collapse');
      fx.flashPulse = Math.max(fx.flashPulse, 0.28);
      fx.shake = Math.max(fx.shake, 16);
      spawnShockwave(ev.x, ev.y, { maxR: 112, color: '#e8c488', heavy: true, duration: 0.38 });
      spawnSlamDebris(ev.x, ev.y + 42, ev.faceSign || 1, true);
    } else if (ev.type === 'hook_fire') {
      audio.play('slash_light');
      spawnEnemyHook(stage, {
        owner: ev.enemy,
        x: ev.x, y: ev.y,
        targetX: ev.targetX, targetY: ev.targetY,
      });
    } else if (ev.type === 'lantern_shatter') {
      audio.play('pot_break');
      fx.flashPulse = Math.max(fx.flashPulse, 0.24);
      fx.shake = Math.max(fx.shake, 10);
      spawnShockwave(ev.x, ev.y, { maxR: 78, color: '#ffe08a', heavy: true, duration: 0.30 });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign || 1, 18, '#ffbe55', 1.15, 72);
    } else if (ev.type === 'brazier_snuff') {
      audio.play('dash');
      spawnShockwave(ev.x, ev.y, { maxR: 72, color: '#8a9aa6', inkColor: INK.CHAR, duration: 0.32 });
    } else if (ev.type === 'chiwei_revealed') {
      audio.play('parry_perfect');
      spawnShockwave(ev.x, ev.y, { maxR: 88, color: '#ffe696', heavy: true, duration: 0.30 });
    } else if (ev.type === 'water_ripple') {
      spawnWaterRipple(stage, ev.x, ev.y, { subtle: Boolean(ev.subtle), maxR: 38 });
    } else if (ev.type === 'ledge_drop') {
      audio.play('pebble_land');
      spawnSlamDebris(ev.x, ev.y, 1, false);
    } else if (ev.type === 'chasm_ledge_hint') {
      if (ev.locked) {
        showSaveToast(`深渊过宽 · 需先启机关架设${ev.bridgeLabel || '通路'}`, 2.4);
      } else {
        showSaveToast('前有断崖 · 可按 Space 轻功掠跃，或劈倒崖畔古树搭桥', 2.6);
      }
    } else if (ev.type === 'chasm_fall') {
      audio.play('hero_hurt');
      fx.hurtVignette = Math.max(fx.hurtVignette, 0.58);
      fx.shake = Math.max(fx.shake, 11);
      spawnShockwave(ev.x, ev.y, { maxR: 86, color: '#9ab0be', inkColor: INK.CHAR, squashY: 0.42, duration: 0.36 });
      showSaveToast('踏空坠崖 · 需按 Space 轻功掠跃飞越深渊', 2.4);
    } else if (ev.type === 'chasm_enemy_kill') {
      audio.play('execution');
      fx.flashPulse = Math.max(fx.flashPulse, 0.24);
      fx.shake = Math.max(fx.shake, 14);
      spawnShockwave(ev.x, ev.y, { maxR: 112, color: '#ffe08a', heavy: true, squashY: 0.42, duration: 0.38 });
      showSaveToast('坠崖绝杀！', 2.0);
    } else if (ev.type === 'barricade_break') {
      audio.play('pillar_collapse');
      fx.shake = Math.max(fx.shake, 10);
      spawnShockwave(ev.x, ev.y, { maxR: 82, color: '#d8b47c', duration: 0.30 });
    } else if (ev.type === 'cracked_rock_clang') {
      audio.play('guard_block', { material: 'stone' });
      fx.clashes.push({ x: ev.x, y: ev.y, elapsed: 0, duration: 0.20, perfect: false });
      showSaveToast('岩壁坚硬 · 需蓄力崩山或居合斩破', 2.0);
    } else if (ev.type === 'enemy_deflect_counter') {
      audio.play('parry_perfect');
      fx.hitstop = Math.max(fx.hitstop, 0.065);
      fx.shake = Math.max(fx.shake, 9);
      fx.clashes.push({ x: ev.x, y: ev.y, elapsed: 0, duration: 0.34, perfect: true });
      spawnShockwave(ev.x, ev.y, { maxR: 88, color: '#ffe696', heavy: true, duration: 0.28 });
    } else if (ev.type === 'boss_phase_roar_pulse') {
      audio.play('ground_slam');
      fx.shake = Math.max(fx.shake, 18);
      fx.flashPulse = Math.max(fx.flashPulse, 0.26);
      spawnShockwave(ev.x, ev.y - 12, { maxR: 195, color: '#ff6438', inkColor: INK.CHAR, heavy: true, squashY: 0.56, duration: 0.44 });
      // 安全震退贴脸玩家（绝不秒杀，给玩家清晰喘息与阶段换挡仪式感！）
      const rdx = hero.x - ev.x, rdy = hero.y - ev.y;
      const rd = Math.hypot(rdx, rdy) || 1;
      if (rd < 205 && hero.hp > 0 && hero.iframes <= 0) {
        hero.vx = (rdx / rd) * 440;
        hero.vy = (rdy / rd) * 320;
        hero.posture = Math.min(hero.maxPosture - 1, hero.posture + 18);
      }
      // 各 Boss 专属二阶段场地异变！
      if (ev.archetype === 'chiwei') {
        let snuffed = 0;
        for (const pr of stage.props) {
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
        if (stage.galeState) {
          stage.galeState.phase = 'surge';
          stage.galeState.strength = 1.0;
          stage.galeState.timer = 7.4;
        }
        spawnHazardStrike(stage, { x: hero.x, y: hero.y, radius: 74, delay: 0.85, dmg: 16, postureDmg: 24, style: 'frost_sword' });
      } else if (ev.archetype === 'yantuo') {
        // 严拓二阶段震爆点燃南北双道火油沟！
        for (const tr of stage.oilTrenches || []) {
          if (!tr.ignited && Math.hypot((tr.x1 + tr.x2) * 0.5 - ev.x, (tr.y1 + tr.y2) * 0.5 - ev.y) < 520) {
            igniteFireAt(stage, (tr.x1 + tr.x2) * 0.5, (tr.y1 + tr.y2) * 0.5, 86, enemies, { onEffect: handleEffect, onHazardHit: applyHazardHit });
          }
        }
      } else if (ev.archetype === 'general') {
        fx.cracks.push({ x: ev.x, y: ev.y + 4, faceSign: 1, scale: 1.24, life: 3.2, maxLife: 3.2 });
      } else if (ev.archetype === 'xiewujiu') {
        fx.cracks.push({ x: ev.x, y: ev.y + 4, faceSign: 1, scale: 1.38, life: 3.6, maxLife: 3.6 });
        const isP3 = Boolean(ev.enemy && ev.enemy.phase3);
        const strikeCnt = isP3 ? 3 : 2;
        for (let k = 0; k < strikeCnt; k++) {
          const ang = (k / strikeCnt) * Math.PI * 2 + 0.45;
          spawnHazardStrike(stage, {
            x: hero.x + Math.cos(ang) * (isP3 ? 96 : 112),
            y: hero.y + Math.sin(ang) * (isP3 ? 68 : 78),
            radius: 76, delay: 0.85 + k * 0.14, dmg: 18, postureDmg: 26,
            style: isP3 ? 'ember' : 'cleft',
          });
        }
      }
    } else if (ev.type === 'spawn_hazard_strike') {
      spawnHazardStrike(stage, ev);
    } else if (ev.type === 'hazard_strike_detonate') {
      audio.play(ev.style === 'ember' ? 'fire_ignite' : 'ground_slam');
      fx.shake = Math.max(fx.shake, 11);
      const waveColor = ev.style === 'frost_sword' ? '#c8ecff' : ev.style === 'ember' ? '#ff8e36' : INK.CINNABAR;
      spawnShockwave(ev.x, ev.y, { maxR: ev.radius * 1.15, color: waveColor, heavy: true, squashY: 0.52, duration: 0.34 });
      fx.cracks.push({ x: ev.x, y: ev.y, faceSign: 1, angle: ev.angle || 0, scale: 0.85, life: 2.2, maxLife: 2.2 });
      if (fx.cracks.length > 8) fx.cracks.shift();
      if (ev.style === 'ember') {
        igniteFireAt(stage, ev.x, ev.y, ev.radius * 0.9, enemies, { onEffect: handleEffect, onHazardHit: applyHazardHit });
      }
      // 真实 2D 命中裁决（支持轻功无敌帧见影躲避！）
      if (hero.hp > 0 && Math.hypot(hero.x - ev.x, (hero.y - ev.y) * 1.25) <= ev.radius) {
        if (hero.iframes > 0) {
          if (!hero.evadeRewarded && hero.animState === 'dash') {
            hero.evadeRewarded = true;
            hero.combat.riposteWindow = 0.92;
            fx.shadowSlow = 0.26;
            audio.play('evade_shadow');
          }
        } else {
          hero.hp = Math.max(0, hero.hp - (ev.dmg || 18));
          hero.posture = Math.min(hero.maxPosture, hero.posture + (ev.postureDmg || 22));
          hero.hitFlash = 0.24;
          hero.iframes = 0.42;
          fx.hurtVignette = Math.max(fx.hurtVignette, 0.65);
          if (hero.hp <= 0) onHeroDefeated(-hero.faceSign);
          else startCombatAction(hero, 'hurt_recoil', { onEffect: handleEffect });
        }
      }
    } else if (ev.type === 'enemy_unblockable_warn') {
      audio.play('unblockable_warn');
    } else if (ev.type === 'enemy_guard') {
      audio.play('guard_block', { material: ev.material || 'garrison', pan: audioPanAt(ev.x) });
      fx.clashes.push({ x: ev.x, y: ev.y, elapsed: 0, duration: 0.24, perfect: false });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign, 6, '#dce8f2', 0.8, 30, ev.angle);
    } else if (ev.type === 'enemy_hit_light') {
      audio.play('hit_cut', { material: ev.material || 'cloth', pan: audioPanAt(ev.x) });
      fx.hitstop = Math.max(fx.hitstop, 0.048);
      fx.shake = Math.max(fx.shake, 7.5);
      kickCamera(ev.angle, 8.5);
      spawnCutFlash(ev.x, ev.y, ev.faceSign, { heavy: false, color: '#d93829', angle: ev.angle });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign, 16, INK.CINNABAR, 1.12, 60, ev.angle);
    } else if (ev.type === 'enemy_hit_heavy') {
      audio.play('hit_heavy', { material: ev.material || 'cloth', pan: audioPanAt(ev.x) });
      fx.hitstop = Math.max(fx.hitstop, 0.088);
      fx.shake = Math.max(fx.shake, 13.5);
      fx.camZoomPulse = Math.max(fx.camZoomPulse, 0.042);
      kickCamera(ev.angle, 15.0);
      fx.flashPulse = Math.max(fx.flashPulse, 0.24);
      fx.impactFrame = Math.max(fx.impactFrame, 0.036);
      spawnCutFlash(ev.x, ev.y, ev.faceSign, { heavy: true, color: '#f2b84b', angle: ev.angle });
      spawnShockwave(ev.x, ev.y, { maxR: 90, color: '#f2b84b', heavy: true, duration: 0.28 });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign, 26, INK.GOLD, 1.35, 86, ev.angle);
    } else if (ev.type === 'enemy_env_hit') {
      audio.play('hit_heavy', { material: ev.material || 'cloth' });
      spawnShockwave(ev.x, ev.y, { maxR: 78, color: '#ff8e36', heavy: true, duration: 0.30 });
      spawnInkFlicks(ev.x, ev.y, 1, 18, '#f08c28', 1.18, 86);
    } else if (ev.type === 'enemy_burn_tick') {
      spawnInkFlicks(ev.x, ev.y, 1, 5, '#ff7b3b', 0.55, 90);
    } else if (ev.type === 'posture_break') {
      audio.play('posture_break');
      fx.inkContrastFlash = 0.65;
      fx.impactFrame = 0.048;
      fx.clashes.push({ x: ev.x, y: ev.y, elapsed: 0, duration: 0.42, perfect: true });
      spawnShockwave(ev.x, ev.y, { maxR: 122, color: '#ff5242', inkColor: INK.CHAR, heavy: true, duration: 0.38 });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign, 20, '#ff5242', 1.25, 70);
    } else if (ev.type === 'bow_draw') {
      audio.play('bow_draw');
    } else if (ev.type === 'arrow_fire') {
      audio.play('bow_release');
      spawnEnemyArrow(stage, {
        owner: ev.enemy,
        x: ev.x, y: ev.y,
        targetX: ev.targetX, targetY: ev.targetY,
        speed: ev.speed, dmg: ev.dmg, postureDmg: ev.postureDmg, fiery: ev.fiery,
      });
      spawnInkFlicks(ev.x, ev.y, ev.enemy ? ev.enemy.faceSign : -1, 5, ev.fiery ? '#ff8e36' : INK.PAPER_BRIGHT, 0.72, 18);
    } else if (ev.type === 'arrow_hit_stone') {
      audio.play('arrow_hit_stone');
      fx.clashes.push({ x: ev.x, y: ev.y, elapsed: 0, duration: 0.18, perfect: false });
    } else if (ev.type === 'pebble_throw') {
      audio.play('pebble_throw');
    } else if (ev.type === 'pebble_land') {
      audio.play('pebble_land');
    } else if (ev.type === 'stealth_hit') {
      audio.play('stealth_strike');
      fx.inkContrastFlash = 0.84;
      fx.impactFrame = 0.056;
      fx.clashes.push({ x: ev.x, y: ev.y, elapsed: 0, duration: 0.42, perfect: true });
      spawnCutFlash(ev.x, ev.y, ev.faceSign, { heavy: true, execution: true, color: '#d82820' });
      spawnShockwave(ev.x, ev.y, { maxR: 132, color: '#ff4838', inkColor: INK.CHAR, heavy: true, duration: 0.40 });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign, 30, INK.CINNABAR, 1.48, 92);
    } else if (ev.type === 'sharpen_tick') {
      if (Math.abs(hero.x - ev.x) < 420) audio.play('sharpen_tick');
    } else if (ev.type === 'enemy_suspicious') {
      audio.play('alert_huh');
    } else if (ev.type === 'enemy_alert') {
      audio.play('unblockable_warn');
    } else if (ev.type === 'execution_hit' || ev.type === 'enemy_defeated') {
      audio.play('execution', { pan: audioPanAt(ev.x) });
      fx.hitstop = Math.max(fx.hitstop, ev.type === 'execution_hit' ? 0.125 : 0.068);
      kickCamera(ev.angle, ev.type === 'execution_hit' ? 18.0 : 11.0);
      fx.inkContrastFlash = 0.88;
      fx.impactFrame = ev.type === 'execution_hit' ? 0.068 : 0.045;
      fx.clashes.push({ x: ev.x, y: ev.y, elapsed: 0, duration: 0.46, perfect: true });
      spawnCutFlash(ev.x, ev.y, ev.faceSign, { heavy: true, execution: true, color: '#e02f24' });
      spawnShockwave(ev.x, ev.y, { maxR: 138, color: '#ff4d3b', inkColor: INK.CHAR, heavy: true, duration: 0.42 });
      spawnInkFlicks(ev.x, ev.y, ev.faceSign, 36, INK.CINNABAR, 1.55, 98);
      // 仅 Boss、第 1 幕三卫或携带关键剧情密函的小队长掉落有实质剧情推动的信物（告别满地无意义鸡汤遗言！）
      if (ev.enemy && ev.enemy.animState === 'dead') {
        const deadEn = ev.enemy;
        const isHubGuard = deadEn === raiderSoldier || deadEn === spearSoldier || deadEn === archerSoldier;
        if (deadEn.dropClue) {
          spawnStageRelic(stage, deadEn.x, deadEn.y, {
            id: deadEn.dropClue.id,
            title: deadEn.dropClue.title,
            lines: deadEn.dropClue.lines,
            factKey: deadEn.dropClue.factKey || null,
            toastText: deadEn.dropClue.toastText || null,
          });
          showSaveToast(`${deadEn.story?.shortName || deadEn.name}落下一卷密函（近前按 E 拾阅）`, 2.8);
        } else if ((deadEn.isBoss || isHubGuard) && deadEn.story && deadEn.story.relicTitle) {
          spawnStageRelic(stage, deadEn.x, deadEn.y, {
            id: `relic_${deadEn.regionKey || deadEn.archetype}`,
            title: deadEn.story.relicTitle,
            lines: deadEn.story.relicLines,
          });
        }
        syncFactsFromWorld();
        if (deadEn.isBoss || deadEn === boss) {
          if (deadEn.archetype === 'chiwei') {
            onChiweiDefeated();
          } else if (deadEn.archetype === 'shen') {
            onShenDefeated();
          } else if (deadEn.archetype === 'yantuo') {
            onYantuoDefeated();
          } else if (deadEn.archetype === 'xiewujiu') {
            onXiewujiuDefeated();
          } else {
            onBossDefeated({ spared: false });
          }
        } else {
          // 同阵营同伴目睹倒下产生真实称呼惊呼（按角色自身 shortName，绝不跨区乱喊阿七/小林！）
          const fallenName = (deadEn.story && deadEn.story.shortName) || deadEn.name || '弟兄';
          for (const other of enemies) {
            if (other === deadEn || other.animState === 'dead' || other.isBoss) continue;
            if (Math.hypot(other.x - deadEn.x, other.y - deadEn.y) < 460 && other.alertState !== 'combat') {
              const cry = `${fallenName}？！……有人闯阵，快戒备！`;
              triggerEnemySuspicion(other, deadEn.x, { onEffect: null, sourceY: deadEn.y, customLine: cry });
              other.suspicion = 0.74;
            }
          }
        }
      }
    } else if (ev.type === 'hurt') {
      audio.play('hero_hurt');
      fx.hurtVignette = Math.max(fx.hurtVignette, 0.72);
      spawnCutFlash(ev.x, ev.y, -hero.faceSign, { heavy: false, color: '#d93829' });
      spawnInkFlicks(ev.x, ev.y, -hero.faceSign, 18, INK.CINNABAR, 1.12, 68);
    }
  }

  function applyHazardHit(enemy, cfg) {
    applyEnvHazardToEnemy(enemy, { ...cfg, onEffect: handleEffect });
  }

  const AFTERLIGHT_SURVIVOR_PRIORITY = ['raider', 'spearman', 'archer'];

  function selectAfterlightSurvivor() {
    const byArch = { raider: raiderSoldier, spearman: spearSoldier, archer: archerSoldier };
    for (const key of AFTERLIGHT_SURVIVOR_PRIORITY) {
      const g = byArch[key];
      if (g && g.animState !== 'dead') return g;
    }
    return null;
  }

  /** 校验并选取严格离屏且真实可站的入画起点（两端均校验，不满足则原位步行，绝不同屏瞬移） */
  function computeVerifiedOffscreenEntry(chosen) {
    const halfView = (viewW * 0.5) / ui.zoom;
    const targetCamX = clamp(
      hero.x + hero.faceSign * 75,
      WORLD_BOUNDS.x1 + halfView * 0.58,
      WORLD_BOUNDS.x2 - halfView * 0.52,
    );
    const visLeft = Math.min(camX, targetCamX) - halfView;
    const visRight = Math.max(camX, targetCamX) + halfView;
    const pad = 76;

    if (chosen.x > visRight + pad + 12) {
      const ex = visRight + pad;
      const ey = 516;
      if (ex < chosen.x && ex > visRight + 64 && isWalkableStagePoint(stage, ex, ey)) {
        return { x: ex, y: ey };
      }
    } else if (chosen.x < visLeft - pad - 12) {
      const wx = visLeft - pad;
      const wy = 516;
      if (wx > chosen.x && wx < visLeft - 64 && isWalkableStagePoint(stage, wx, wy)) {
        return { x: wx, y: wy };
      }
    }
    return null;
  }

  /** 点亮茶棚外沿冷灯（不抢镜头、不锁操控、不强制对白、不耗葫芦、不发数值、不写存档） */
  function activateAfterlight({ immediate = false } = {}) {
    stage.storyFlags.afterlightLit = true;
    const lamp = stage.props.find((p) => p.type === 'afterlight_lamp');
    if (lamp && immediate) lamp.litT = 1;
    const chosen = selectAfterlightSurvivor();
    if (chosen) {
      const offscreenEntry = immediate ? null : computeVerifiedOffscreenEntry(chosen);
      const startX = offscreenEntry ? offscreenEntry.x : chosen.x;
      const startY = offscreenEntry ? offscreenEntry.y : chosen.y;
      const waypoints = immediate
        ? null
        : buildAfterlightWaypoints(stage, startX, startY, AFTERLIGHT_REST_SPOT);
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
      audio.play('campfire_rest');
      if (lamp) spawnInkFlicks(lamp.x + 20, lamp.y - 52, 1, 8, '#f5c058', 0.45, 55);
    }
  }

  function onHeroDefeated(knockDir = -hero.faceSign) {
    if (ui.duelResult === 'lose') return;
    ui.duelResult = 'lose';
    hideLore();
    clearAllHeld();
    triggerHeroDeath(hero, { knockX: knockDir * 210 });
    handleEffect({ type: 'hurt', x: hero.x, y: hero.y - 68, hitstop: 0.08, shake: 12, zoom: 0.04 });
    // 主角倒下后立即停掉所有存活敌人的连招、追击与亮光，绝不鞭尸
    for (const en of enemies) {
      if (en.animState === 'dead') continue;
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
    syncBanner('命 陨 断 驿 · 按 R 重 行 古 道');
  }

  function onXiewujiuDefeated() {
    if (worldFacts.has('boss_xiewujiu_defeated')) return;
    worldFacts.set('boss_xiewujiu_defeated', true);
    const hasFullTruth = worldFacts.has('read_north_stele') && worldFacts.has('found_red_sand_sacks');
    const hasAllies = worldFacts.has('boss_spared') || worldFacts.has('laochen_pass_given') || worldFacts.has('drained_canal_gate');
    const trueEnd = hasFullTruth && hasAllies;
    if (trueEnd) worldFacts.set('true_ending_unlocked', true);
    audio.play('parry_perfect');
    audio.play('shrine_solve');
    fx.healVignette = 0.65;
    fx.flashPulse = 0.38;
    spawnHealWisps(hero.x, hero.y - 46, 26);
    if (trueEnd) {
      showAreaTitle('悬 墨 归 心', '沉沙雪冤 · 真结局', 5.0);
      showLore({
        kind: 'ending',
        ref: null,
        x: hero.x,
        y: hero.y,
        title: '终局 · 悬墨归心（真结局）',
        lines: [
          '血月渐散，玄墨大都督谢无咎伏诛于总坛火光之前。三十万石赤沙假粮密账大白天下，景元九年冬的沉沙血案终得雪冤。',
          '东关与凉州城门次第洞开，裴骁、老陈与暗渠流民皆得生路。你收刀入鞘，仍做那名行于大漠风雪间的无名侠客。',
        ],
      });
    } else {
      showAreaTitle('总 坛 烽 灭', '孤刀断仇', 4.6);
      showLore({
        kind: 'ending',
        ref: null,
        x: hero.x,
        y: hero.y,
        title: '终局 · 孤刀断仇',
        lines: [
          '谢无咎倒于断刀之下，凉州镇抚总坛的血月长夜就此终结。',
          '（若先查明北荒流民碑与焚粮营赤沙假袋铁证，并留裴骁/助老陈东归或启暗渠水闸，可解锁「悬墨归心」完整真结局。）',
        ],
      });
    }
  }

  function standDownFaction(factionId, remark) {
    for (const en of enemies) {
      if (en.faction !== factionId || en.isBoss || en.animState === 'dead') continue;
      en.standDown = true;
      en.weaponGrounded = true;
      en.alertState = 'routine';
      en.suspicion = 0;
      en.combat.activeMove = null;
      en.activeArc = null;
      en.animState = 'stalk';
      if (remark && Math.hypot(en.x - hero.x, en.y - hero.y) < 920) {
        setEnemyMurmur(en, remark, 4.2);
      }
    }
  }

  function onYantuoDefeated() {
    if (worldFacts.has('boss_yantuo_defeated')) return;
    worldFacts.set('boss_yantuo_defeated', true);
    worldFacts.set('skill_shatter_guard', true);
    syncHeroSkillsFromFacts();
    hero.gourds = Math.min(4, (hero.gourds || 0) + 1);
    audio.play('parry_perfect');
    fx.healVignette = 0.48;
    spawnHealWisps(hero.x, hero.y - 42, 18);
    standDownFaction('east', '严将军既已认清假粮真相……我等不再替谢无咎卖命！');
    showSaveToast('已悟铁闸真意 · 「震甲焚雷」（东营残部已收兵，可放南侧吊桥！）', 4.0);
    showAreaTitle('铁 闸 既 破', '吊桥可放', 3.8);
  }

  function onShenDefeated() {
    if (worldFacts.has('boss_shen_defeated')) return;
    worldFacts.set('boss_shen_defeated', true);
    worldFacts.set('skill_gale_blade', true);
    syncHeroSkillsFromFacts();
    standDownFaction('cliff', '原来阁下正是沈剑师等候的故人……失礼了，请便！');
    audio.play('parry_perfect');
    fx.healVignette = 0.45;
    spawnHealWisps(hero.x, hero.y - 42, 18);
    showSaveToast('已悟剑冢真意 · 「驭风断刃」（断碑宗守卫已息戈，可放南侧悬索！）', 3.8);
    showAreaTitle('霜 崖 问 剑', '悬索可放', 3.8);
  }

  function onChiweiDefeated() {
    if (worldFacts.has('boss_chiwei_defeated')) return;
    worldFacts.set('boss_chiwei_defeated', true);
    worldFacts.set('skill_shadow_sense', true);
    syncHeroSkillsFromFacts();
    standDownFaction('canal', '赤苇娘子既已放行……暗渠流民谢过义士！');
    audio.play('parry_perfect');
    fx.healVignette = 0.45;
    spawnHealWisps(hero.x, hero.y - 42, 18);
    showSaveToast('已悟暗渠真意 · 「听风潜影」（暗渠护卫已收钩，可启北侧水闸！）', 3.6);
    showAreaTitle('赤 苇 息 影', '水闸可启', 3.8);
  }

  function onBossDefeated({ spared = false } = {}) {
    if (stage.storyFlags.bossDefeated || ui.duelResult === 'win') return;
    ui.duelResult = 'win';
    stage.storyFlags.bossDefeated = true;
    stage.storyFlags.reachedMainNode = true;
    worldFacts.set('boss_defeated', true);
    if (spared) worldFacts.set('boss_spared', true);
    const beacon = stage.props.find((p) => p.type === 'beacon');
    if (beacon) beacon.lit = true;
    for (const g of getCourtyardGuards()) {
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
    syncFactsFromWorld();
    if (spared && boss) {
      boss.standDown = true;
      boss.weaponGrounded = true;
      boss.alertState = 'routine';
      boss.awake = false;
      boss.animState = 'stalk';
      boss.hp = 1;
      bossHpLag = 0;
      audio.play('campfire_rest');
      fx.healVignette = 0.35;
      showLore({
        kind: 'boss_mercy',
        ref: boss,
        x: boss.x,
        y: boss.y,
        title: '折印留锋 · 裴骁认刀',
        lines: [
          '你收刀归鞘，只取走裴骁腰间半枚百户残印。裴骁单膝拄刀，忽地盯住你刀柄暗纹：',
          '“这路断浪横刀，是三年前沉沙谷押粮死士的绝学……你竟还活着！你怀里那纸悬名录，根本是镇抚司玄墨卫借你之手灭口的催命单！”',
          '（赤沙断驿幸存旧部已散入四方荒野，往西风沙口、北碑林或南干河床游历，或可再逢故人。）',
        ],
      });
      showAreaTitle('折 印 留 锋', '沉沙启幕', 4.2);
    } else {
      showAreaTitle('此 间 风 止', '悬墨已定', 4.2);
    }
  }

  const bannerEl = document.getElementById('duel-banner');
  function syncBanner(text) {
    if (!bannerEl) return;
    bannerEl.textContent = text;
    bannerEl.classList.toggle('visible', Boolean(text));
  }

  // 一行短存记提示（自动淡出，不抢焦不挡战斗）
  const saveToastEl = document.getElementById('save-toast');
  let saveToastTimer = 0;
  function showSaveToast(text, dur = 2.6) {
    if (!saveToastEl) return;
    saveToastEl.textContent = text;
    saveToastEl.classList.toggle('visible', Boolean(text));
    saveToastTimer = text ? dur : 0;
  }

  // 键盘可操作的极简水墨续档/覆盖确认浮层
  const modalEl = document.getElementById('memory-modal');
  const modalTitleEl = document.getElementById('memory-title');
  const modalDescEl = document.getElementById('memory-desc');
  const modalOptsEl = document.getElementById('memory-options');
  const modalHintEl = document.getElementById('memory-hint');
  let modalState = null; // { title, desc, options: [{ label, action }], selectedIdx, onCancel }
  let sessionDetachedFromSave = false;

  function renderMemoryModal() {
    if (!modalEl || !modalState) return;
    if (modalTitleEl) modalTitleEl.textContent = modalState.title;
    if (modalDescEl) modalDescEl.textContent = modalState.desc || '';
    if (modalHintEl) {
      modalHintEl.textContent = modalState.onCancel
        ? 'W/S 或 ↑/↓ 选择 · Enter / E 确认 · Esc 取消'
        : 'W/S 或 ↑/↓ 选择 · Enter / E 确认';
    }
    if (modalOptsEl) {
      modalOptsEl.innerHTML = '';
      modalState.options.forEach((opt, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `memory-opt${idx === modalState.selectedIdx ? ' selected' : ''}`;
        btn.textContent = opt.label;
        btn.addEventListener('mouseenter', () => {
          if (!modalState || modalState.selectedIdx === idx) return;
          modalState.selectedIdx = idx;
          renderMemoryModal();
        });
        btn.addEventListener('click', () => {
          btn.blur();
          audio.unlock();
          opt.action();
        });
        modalOptsEl.appendChild(btn);
      });
    }
    modalEl.classList.add('visible');
  }

  function openMemoryModal(cfg) {
    clearAllHeld();
    pendingDash = false;
    pendingJump = false;
    pendingGrapple = false;
    pendingAttackPressed = false;
    pendingAttackReleased = false;
    pendingGuardPressed = false;
    pendingInteract = false;
    pendingDrink = false;
    pendingThrow = false;
    modalState = {
      title: cfg.title || '江湖留记',
      desc: cfg.desc || '',
      options: cfg.options || [],
      selectedIdx: cfg.selectedIdx || 0,
      onCancel: cfg.onCancel || null,
    };
    renderMemoryModal();
  }

  function closeMemoryModal() {
    modalState = null;
    modalEl?.classList.remove('visible');
    clearAllHeld();
  }

  function warmUpRigPoses() {
    const b = curBounds();
    updateSwordsmanRig(hero, 0.001, {
      moveX: 0, moveY: 0, wantRun: false, windStrength: stage.windGust, bounds: b, onEffect: null,
    });
    for (const en of enemies) {
      updateGeneralRig(en, hero, 0.001, {
        windStrength: stage.windGust, bounds: b, allowAttack: false, sightBlocked: true, onEffect: null,
      });
    }
  }

  function clearTransientVfx() {
    fx.cracks.length = 0; fx.plumes.length = 0; fx.clashes.length = 0;
    fx.cutFlashes.length = 0; fx.shockwaves.length = 0; fx.healWisps.length = 0;
    fx.inkFlicks.length = 0; fx.shards.length = 0; fx.dustPuffs.length = 0;
  }

  function snapCameraToHero() {
    const b = curBounds();
    const halfSpanX = (viewW * 0.5) / ui.zoom;
    const halfSpanY = (viewH * 0.5) / ui.zoom;
    const minCamX = b.x1 + halfSpanX * 0.52;
    const maxCamX = b.x2 - halfSpanX * 0.52;
    const minCamY = b.y1 + halfSpanY * 0.48;
    const maxCamY = b.y2 - halfSpanY * 0.48;
    camX = minCamX < maxCamX ? clamp(hero.x + Math.cos(hero.facing) * 40, minCamX, maxCamX) : (b.x1 + b.x2) * 0.5;
    camY = minCamY < maxCamY ? clamp(hero.y - 20 + Math.sin(hero.facing) * 24, minCamY, maxCamY) : (b.y1 + b.y2) * 0.5;
  }

  function markEnemyAlreadyDeadOnStage(targetStage, en) {
    en.hp = 0;
    en.animState = 'dead';
    en.deathT = 1;
    en.posture = en.maxPosture;
    en.alertState = 'routine';
    en.awake = false;
    en.suspicion = 0;
    en.burnTimer = 0;
    en.burnTick = 0;
    en.oiledTimer = 0;
    en.murmur = null;
    en.holdingFlask = false;
    en.combat.activeMove = null;
    en.activeArc = null;
    if (en.story && en.story.relicTitle) {
      spawnStageRelic(targetStage, en.x, en.y, {
        id: `relic_${en.regionKey || en.archetype}`,
        title: en.story.relicTitle,
        lines: en.story.relicLines,
      });
    }
  }

  let hubBossRef = null;
  let regionBannerCd = 0;

  function buildSeamlessWorld(timeId) {
    const st = createWorldStage(timeId, DEFAULT_REGION_ID);
    if (globalStoryFlags) st.storyFlags = globalStoryFlags;
    else globalStoryFlags = st.storyFlags;

    // 1. 赤沙断驿枢纽核心角色（小林登高台俯瞰院落，其余坐标与旧版 100% 兼容！）
    const rSold = createRaiderRig(985, 515, { aggroX: 760, name: '断驿哨刀手 · 阿七' });
    const sSold = createSpearmanRig(1355, 492, { aggroX: 1060, name: '断驿长矛卒 · 老陈' });
    const aSold = createArcherRig(1552, 366, { aggroX: 1180, name: '断驿弓手 · 小林' });
    aSold.elevation = 1;
    aSold.elevVisual = 32;
    const bSold = createGeneralRig(2150, 515, { aggroX: 1710, name: '镇抚司悍将 · 裴骁' });
    rSold.regionKey = 'raider';
    sSold.regionKey = 'spearman';
    aSold.regionKey = 'archer';
    bSold.regionKey = 'boss';

    const list = [rSold, sSold, aSold, bSold];

    // 2. 全境 10 个外延无缝地理区的所有小怪、精英与区域 Boss
    for (const spec of SEAMLESS_OUTER_ENEMIES) {
      const customStory = {
        ...(spec.story || {}),
        ...(spec.shortName ? { shortName: spec.shortName } : {}),
        // 外延非 Boss 杂兵不复用第 1 幕阿七/老陈/小林的默认遗物！
        ...(!spec.isBoss ? { relicTitle: null, relicLines: null } : {}),
      };
      let en;
      if (spec.archetype === 'spearman') en = createSpearmanRig(spec.x, spec.y, { name: spec.name, story: customStory });
      else if (spec.archetype === 'archer') en = createArcherRig(spec.x, spec.y, { name: spec.name, story: customStory });
      else if (spec.archetype === 'hookman') en = createHookmanRig(spec.x, spec.y, { name: spec.name, story: customStory });
      else if (spec.archetype === 'monolith') en = createMonolithRig(spec.x, spec.y, { name: spec.name, story: customStory });
      else if (spec.archetype === 'shieldman') en = createShieldmanRig(spec.x, spec.y, { name: spec.name, story: customStory });
      else if (spec.archetype === 'bomber') en = createBomberRig(spec.x, spec.y, { name: spec.name, story: customStory });
      else if (spec.archetype === 'chiwei') en = createChiweiRig(spec.x, spec.y, { aggroX: spec.aggroX || 2120, name: spec.name, story: customStory });
      else if (spec.archetype === 'shen') en = createShenRig(spec.x, spec.y, { aggroX: spec.aggroX || 2100, name: spec.name, story: customStory });
      else if (spec.archetype === 'yantuo') en = createYantuoRig(spec.x, spec.y, { aggroX: spec.aggroX || 5280, name: spec.name, story: customStory });
      else if (spec.archetype === 'xiewujiu') en = createXiewujiuRig(spec.x, spec.y, { aggroX: spec.aggroX || 6880, name: spec.name, story: customStory });
      else en = createRaiderRig(spec.x, spec.y, { name: spec.name, story: customStory });
      en.regionKey = spec.key;
      en.faction = spec.faction || null;
      en.dropClue = spec.dropClue || null;
      en.elevation = spec.elevation || 0;
      en.elevVisual = (spec.elevation || 0) * 32;
      en.ai.mode = ui.aiMode;
      list.push(en);
    }

    for (const en of list) en.ai.mode = ui.aiMode;
    return { stage: st, enemies: list, raiderSoldier: rSold, spearSoldier: sSold, archerSoldier: aSold, boss: bSold };
  }

  /** 动态查找当前正与主角交战或身处身旁区域的活跃 Boss（无缝支持裴骁 / 赤苇 / 沈孤鸿 / 严拓） */
  function getActiveNearbyBoss() {
    let best = null;
    let bestD = 980;
    for (const en of enemies) {
      if (!en.isBoss || en.animState === 'dead') continue;
      const d = Math.hypot(en.x - hero.x, en.y - hero.y);
      if (en.awake && d < bestD) { bestD = d; best = en; }
    }
    if (best) return best;
    return hubBossRef;
  }

  function enterRegion(regionId, { arriveX = null, arriveY = null, arriveFacing = null, silentTitle = false } = {}) {
    // 无缝大世界：仅用于读档或调试台快捷直达，绝不销毁场景、绝不黑屏切图！
    const def = getRegionDef(regionId);
    const spot = REGION_WARP_SPOTS[def.id] || { x: 318, y: 506, elevation: 0 };
    hero.x = arriveX != null ? arriveX : spot.x;
    hero.y = arriveY != null ? arriveY : spot.y;
    hero.elevation = spot.elevation || 0;
    hero.groundZ = hero.elevation * 32;
    hero.z = hero.groundZ;
    hero.vz = 0;
    hero.airborne = false;
    hero.elevVisual = hero.z;
    hero.lastSafeX = hero.x;
    hero.lastSafeY = hero.y;
    hero.lastSafeElev = hero.elevation;
    if (arriveFacing != null) {
      hero.facing = arriveFacing;
      hero.depthFacing = Math.sin(arriveFacing);
      if (Math.abs(Math.cos(arriveFacing)) > 0.14) hero.faceSign = Math.cos(arriveFacing) >= 0 ? 1 : -1;
    }
    hero.vx = 0; hero.vy = 0; hero.dashTimer = 0;
    hero.grappleZip = null; hero.ziplineRide = null;
    hero.combat.activeMove = null; hero.activeArc = null; hero.animState = 'idle';
    worldState.currentRegion = def.id;
    worldState.visitedRegions.add(def.id);
    hideLore();
    clearTransientVfx();
    audio.setSpace(def.terrain || 'post_main');
    snapCameraToHero();
    warmUpRigPoses();
    if (!silentTitle) showAreaTitle(def.name.split('').join(' '), def.subTitle, 2.3);
  }

  function collectAllRegionStates() {
    const out = {};
    if (!stage) return out;
    // 在无缝世界中统一按 '0,2' / 各外延键收集已击倒敌兵、碎坛、塌柱与碎路障，兼容既有存档校验结构
    const byRegion = {};
    for (const en of enemies) {
      if (en.animState !== 'dead' || !en.regionKey || ['raider', 'spearman', 'archer', 'boss'].includes(en.regionKey)) continue;
      const rid = resolveRegionAtPoint(en.homeX, en.homeY).id;
      if (rid === DEFAULT_REGION_ID) continue;
      if (!byRegion[rid]) byRegion[rid] = { deadEnemies: [], brokenJars: [], collapsedPillars: [], readRelics: [] };
      byRegion[rid].deadEnemies.push(en.regionKey);
    }
    for (const pr of stage.props) {
      const px = pr.x != null ? pr.x : ((pr.x1 + pr.x2) * 0.5);
      const rid = resolveRegionAtPoint(px, pr.y).id;
      if (rid === DEFAULT_REGION_ID && pr.type !== 'wood_barricade' && pr.type !== 'cracked_rock' && pr.type !== 'dead_tree') continue;
      const storeRid = rid === DEFAULT_REGION_ID ? '-1,0' : rid;
      if ((pr.type === 'wine_jar' || pr.type === 'oil_jar') && !pr.intact) {
        if (!byRegion[storeRid]) byRegion[storeRid] = { deadEnemies: [], brokenJars: [], collapsedPillars: [], readRelics: [] };
        byRegion[storeRid].brokenJars.push(pr.id);
      }
      if ((pr.type === 'pillar' || pr.type === 'wood_barricade' || pr.type === 'cracked_rock' || pr.type === 'dead_tree') && pr.hp <= 0) {
        if (!byRegion[storeRid]) byRegion[storeRid] = { deadEnemies: [], brokenJars: [], collapsedPillars: [], readRelics: [] };
        byRegion[storeRid].collapsedPillars.push(pr.id);
      }
    }
    return byRegion;
  }

  function resetSlice(keepTime = false, { silentTitle = false, timeIdOverride = null } = {}) {
    const prevTime = stage ? stage.timeId : 'dusk';
    const nextTime = timeIdOverride || (keepTime ? prevTime : 'dusk');
    globalStoryFlags = {
      talkedTeaNpc: false,
      teaGifted: false,
      readBounty: false,
      usedSidePath: false,
      reachedMainNode: false,
      bossDefeated: false,
      afterlightLit: false,
    };
    worldFacts = createWorldFacts();
    worldState.currentRegion = DEFAULT_REGION_ID;
    worldState.visitedRegions = new Set([DEFAULT_REGION_ID]);
    worldState.regionCache = {};
    worldState.savedRegionStates = {};
    worldState.mapOpen = false;
    worldState.transition = null;
    worldState.exitCooldown = 0;

    const worldInst = buildSeamlessWorld(nextTime);
    worldState.regionCache[DEFAULT_REGION_ID] = worldInst;
    stage = worldInst.stage;
    enemies = worldInst.enemies;
    raiderSoldier = worldInst.raiderSoldier;
    spearSoldier = worldInst.spearSoldier;
    archerSoldier = worldInst.archerSoldier;
    hubBossRef = worldInst.boss;
    boss = hubBossRef;

    hero = createSwordsmanRig(245, 518);
    hero.gourds = 2;
    hero.stamina = hero.maxStamina || 100;

    storyDir.banterCd = 1.6;
    storyDir.pendingReply = null;
    storyDir.archerSoloCd = 5.0;
    storyDir.bossSoloCd = 3.2;
    storyDir.bossLineIdx = 0;
    hideLore();

    heroHpLag = hero.maxHp;
    bossHpLag = boss ? boss.maxHp : 0;
    camX = 430;
    camY = 472;
    ui.duelResult = null;
    fx.hitstop = 0; fx.shadowSlow = 0; fx.shake = 0; fx.impactFrame = 0;
    fx.hurtVignette = 0; fx.healVignette = 0; fx.titleTimer = 0;
    clearTransientVfx();
    syncFactsFromWorld();
    audio.setSpace('post_main');
    syncBanner('');
    syncTimeChips();
    warmUpRigPoses();
    if (!silentTitle) showAreaTitle('赤 沙 断 驿', '孤烟古道', 2.8);
  }

  function applyWorldMemoryToSession(saved) {
    const rp = REST_POINTS[saved.restPoint] || REST_POINTS.campfire;
    resetSlice(false, { silentTitle: true, timeIdOverride: saved.timeId });

    // 永远回到已验证的安全歇脚点坐标，绝不恢复到战斗或陷阱之中
    hero.x = rp.spawnX;
    hero.y = rp.spawnY;
    hero.vx = 0;
    hero.vy = 0;
    hero.faceSign = rp.faceSign || 1;
    hero.hp = clamp(saved.hero.hp, 1, hero.maxHp);
    hero.gourds = clamp(saved.hero.gourds, 0, 4);
    hero.posture = 0;
    heroHpLag = hero.hp;

    // 恢复江湖记忆标记（老马线索、一次性补给已领状态、东门/裴骁/狼烟）
    const sf = stage.storyFlags;
    sf.talkedTeaNpc = Boolean(saved.world.talkedTeaNpc);
    sf.teaGifted = Boolean(saved.world.teaGifted);
    sf.readBounty = Boolean(saved.world.readBounty);
    sf.usedSidePath = Boolean(saved.world.usedSidePath);
    sf.reachedMainNode = Boolean(saved.world.reachedMainNode);
    sf.bossDefeated = Boolean(saved.world.bossDefeated);
    sf.afterlightLit = Boolean(sf.bossDefeated && saved.world.afterlightLit);

    // 恢复酒坛完好状态，防止续档重复刷葫芦
    if (saved.wineJarsIntact) {
      for (const pr of stage.props) {
        if (pr.type === 'wine_jar' && typeof saved.wineJarsIntact[pr.id] === 'boolean') {
          pr.intact = saved.wineJarsIntact[pr.id];
        }
      }
    }

    const beacon = stage.props.find((p) => p.type === 'beacon');
    if (sf.bossDefeated) {
      ui.duelResult = 'win';
      stage.bossTriggered = true;
      if (beacon) beacon.lit = Boolean(saved.world.beaconLit);
    } else {
      ui.duelResult = null;
      stage.bossTriggered = false;
      if (beacon) beacon.lit = false;
    }

    const markEnemyAlreadyDead = (en) => markEnemyAlreadyDeadOnStage(stage, en);

    const guardPairs = [
      ['raider', raiderSoldier],
      ['spearman', spearSoldier],
      ['archer', archerSoldier],
    ];
    for (const [key, g] of guardPairs) {
      const gSaved = saved.guards[key];
      if (gSaved && !gSaved.alive) {
        markEnemyAlreadyDead(g);
      } else {
        g.alertState = 'routine';
        g.awake = false;
        g.suspicion = 0;
        g.standDown = Boolean(sf.bossDefeated || (gSaved && gSaved.standDown));
        g.standDownRemarked = Boolean(gSaved && gSaved.standDownRemarked);
        g.weaponGrounded = Boolean(g.standDown);
      }
    }

    if (sf.bossDefeated || !saved.boss.alive) {
      markEnemyAlreadyDead(boss);
      bossHpLag = 0;
    } else {
      boss.awake = false;
      boss.alertState = 'routine';
      boss.suspicion = 0;
      bossHpLag = boss.maxHp;
    }

    if (Array.isArray(saved.readRelics)) {
      for (const rl of stage.relics) {
        if (saved.readRelics.includes(rl.id)) rl.read = true;
      }
    }

    // 恢复世界事实引擎、已踏足疆域与外延区域持久状态
    worldFacts.hydrate(saved.worldFacts || {});
    syncFactsFromWorld();
    if (worldFacts.has('boss_spared') && boss) {
      boss.hp = 1;
      boss.animState = 'stalk';
      boss.standDown = true;
      boss.weaponGrounded = true;
      boss.awake = false;
      boss.alertState = 'routine';
      bossHpLag = 0;
    }
    worldState.visitedRegions = new Set(Array.isArray(saved.visitedRegions) && saved.visitedRegions.length ? saved.visitedRegions : [DEFAULT_REGION_ID]);
    worldState.savedRegionStates = saved.regionStates ? structuredClone(saved.regionStates) : {};

    // 在无缝大世界中一次性恢复所有区域的阵亡敌兵、碎坛、塌柱与碎路障
    const allDeadKeys = new Set();
    const allBrokenJars = new Set();
    const allBrokenStruct = new Set();
    for (const stObj of Object.values(worldState.savedRegionStates)) {
      if (!stObj) continue;
      for (const k of stObj.deadEnemies || []) allDeadKeys.add(k);
      for (const k of stObj.brokenJars || []) allBrokenJars.add(k);
      for (const k of stObj.collapsedPillars || []) allBrokenStruct.add(k);
    }
    for (const en of enemies) {
      if (en.regionKey && allDeadKeys.has(en.regionKey)) markEnemyAlreadyDead(en);
    }
    for (const pr of stage.props) {
      if ((pr.type === 'wine_jar' || pr.type === 'oil_jar') && allBrokenJars.has(pr.id)) pr.intact = false;
      if ((pr.type === 'pillar' || pr.type === 'wood_barricade' || pr.type === 'cracked_rock') && allBrokenStruct.has(pr.id)) {
        pr.hp = 0;
        if (pr.type === 'pillar') pr.collapseT = 1;
      }
      if (pr.type === 'dead_tree' && allBrokenStruct.has(pr.id)) {
        fellTreeProp(stage, pr, pr.flip || 1, 0, { instant: true });
      }
    }

    sessionDetachedFromSave = false;
    if (sf.bossDefeated && sf.afterlightLit) {
      activateAfterlight({ immediate: true });
    }

    hero.lastSafeX = hero.x;
    hero.lastSafeY = hero.y;
    hero.elevation = 0;
    hero.groundZ = 0;
    hero.z = 0;
    hero.vz = 0;
    hero.airborne = false;
    hero.elevVisual = 0;
    worldState.currentRegion = resolveRegionAtPoint(hero.x, hero.y).id;
    worldState.visitedRegions.add(worldState.currentRegion);
    snapCameraToHero();
    warmUpRigPoses();
    showSaveToast(`已续江湖：${rp.label}`, 2.6);
  }

  function commitSaveSnapshot(snapshot, restPointId) {
    const res = saveWorldMemory(snapshot);
    const rp = REST_POINTS[restPointId];
    if (res.ok) {
      sessionDetachedFromSave = false;
      showSaveToast(`已在${rp ? rp.label : '歇脚处'}落笔存记`, 2.6);
    } else {
      showSaveToast('浏览器未开放本地存记，本局照常游玩', 3.0);
    }
  }

  function requestSaveAtRestPoint(restPointId) {
    const inCombatNow = enemies.some((e) => e.animState !== 'dead' && e.alertState === 'combat');
    if (inCombatNow || hero.hp <= 0 || ui.duelResult === 'lose' || isHeroInFireHazard(stage, hero)) {
      showSaveToast('战事或险情未歇，暂未存记', 2.2);
      return;
    }
    const hubInst = worldState.regionCache[DEFAULT_REGION_ID];
    const hubStage = hubInst ? hubInst.stage : stage;
    const hubGuards = hubInst
      ? { raider: hubInst.raiderSoldier, spearman: hubInst.spearSoldier, archer: hubInst.archerSoldier }
      : { raider: raiderSoldier, spearman: spearSoldier, archer: archerSoldier };
    const hubBoss = hubInst ? hubInst.boss : boss;
    const hubWineJarsIntact = {};
    if (hubStage && hubStage.props) {
      for (const pr of hubStage.props) {
        if (pr.type === 'wine_jar') hubWineJarsIntact[pr.id] = Boolean(pr.intact);
      }
    }
    syncFactsFromWorld();
    const snapshot = createWorldMemorySnapshot({
      restPointId,
      currentRegion: worldState.currentRegion,
      visitedRegions: Array.from(worldState.visitedRegions),
      regionStates: collectAllRegionStates(),
      worldFacts: worldFacts.serialize(),
      stage,
      hero,
      guards: hubGuards,
      boss: hubBoss,
      storyFlags: globalStoryFlags,
      hubWineJarsIntact,
    });
    if (!snapshot) return;

    if (sessionDetachedFromSave) {
      const existing = loadWorldMemory();
      if (existing.status === 'ok' && existing.data) {
        openMemoryModal({
          title: '覆盖已有存记？',
          desc: `已有存记：${formatMemorySummary(existing.data)}。是否以当前重试进度覆盖？`,
          selectedIdx: 0,
          options: [
            {
              label: '保留旧记（暂不覆写）',
              action: () => {
                closeMemoryModal();
                showSaveToast('已保留原有存记', 2.2);
              },
            },
            {
              label: '确认覆盖存记',
              action: () => {
                closeMemoryModal();
                commitSaveSnapshot(snapshot, restPointId);
              },
            },
          ],
          onCancel: () => {
            closeMemoryModal();
            showSaveToast('已保留原有存记', 2.2);
          },
        });
        return;
      }
    }
    commitSaveSnapshot(snapshot, restPointId);
  }

  function openConfirmNewGameModal(savedData) {
    const rp = REST_POINTS[savedData.restPoint];
    openMemoryModal({
      title: '确认覆盖旧记？',
      desc: `此举将抹去「${rp ? rp.label : '歇脚处'}」已有存记并从西口重来，确认继续？`,
      selectedIdx: 0,
      options: [
        {
          label: '取消，返回',
          action: () => openEntryChoiceModal(savedData),
        },
        {
          label: '确认清空并重开',
          action: () => {
            clearWorldMemory();
            sessionDetachedFromSave = false;
            closeMemoryModal();
            resetSlice(false);
            showSaveToast('旧记已清，重行古道', 2.6);
          },
        },
      ],
      onCancel: () => openEntryChoiceModal(savedData),
    });
  }

  function openEntryChoiceModal(savedData) {
    openMemoryModal({
      title: '江湖留记',
      desc: formatMemorySummary(savedData),
      selectedIdx: 0,
      options: [
        {
          label: '继续江湖',
          action: () => {
            closeMemoryModal();
            applyWorldMemoryToSession(savedData);
          },
        },
        {
          label: '重开新程（覆盖旧记）',
          action: () => openConfirmNewGameModal(savedData),
        },
      ],
      onCancel: null,
    });
  }

  function retryCurrentRun() {
    if (modalState) closeMemoryModal();
    clearAllHeld();
    const existing = loadWorldMemory();
    resetSlice(true);
    if (existing.status === 'ok' && existing.data) {
      sessionDetachedFromSave = true;
      showSaveToast('已重试本局（已有存记未改动）', 2.6);
    } else {
      sessionDetachedFromSave = false;
    }
  }

  // 键鼠输入（带失焦/切屏/输入法自动清键，彻底杜绝卡键自动奔跑！）
  const held = { up: false, down: false, left: false, right: false, shift: false, draw: false, attack: false, guard: false };
  let pendingDash = false;
  let pendingJump = false;
  let pendingGrapple = false;
  let pendingAttackPressed = false;
  let pendingAttackReleased = false;
  let pendingGuardPressed = false;
  let pendingInteract = false;
  let pendingDrink = false;
  let pendingThrow = false;
  let pebbleCd = 0;
  let prevInCover = false;

  function clearAllHeld() {
    held.up = false; held.down = false; held.left = false; held.right = false;
    held.shift = false; held.draw = false; held.attack = false; held.guard = false;
  }

  window.addEventListener('blur', clearAllHeld);
  window.addEventListener('pointercancel', clearAllHeld);
  window.addEventListener('compositionstart', clearAllHeld);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearAllHeld();
  });

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) {
      clearAllHeld();
      return;
    }
    audio.unlock();
    if (modalState) {
      const n = modalState.options.length;
      if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        if (!e.repeat && n > 0) {
          modalState.selectedIdx = (modalState.selectedIdx - 1 + n) % n;
          renderMemoryModal();
        }
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS' || e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        if (!e.repeat && n > 0) {
          modalState.selectedIdx = (modalState.selectedIdx + 1) % n;
          renderMemoryModal();
        }
      } else if (e.code === 'Enter' || e.code === 'KeyE' || e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat && modalState.options[modalState.selectedIdx]) {
          modalState.options[modalState.selectedIdx].action();
        }
      } else if (e.code === 'Escape') {
        e.preventDefault();
        if (!e.repeat && modalState.onCancel) modalState.onCancel();
      }
      return;
    }
    if (e.code === 'Tab') {
      e.preventDefault();
      if (!e.repeat && !worldState.transition) {
        worldState.mapOpen = !worldState.mapOpen;
        if (worldState.mapOpen) clearAllHeld();
      }
      return;
    }
    if (worldState.mapOpen) {
      if (e.code === 'Escape' || e.code === 'KeyE') {
        e.preventDefault();
        if (!e.repeat) worldState.mapOpen = false;
      }
      return;
    }
    if (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      e.preventDefault();
    }
    if (e.code === 'KeyW' || e.code === 'ArrowUp') held.up = true;
    if (e.code === 'KeyS' || e.code === 'ArrowDown') held.down = true;
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') held.left = true;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') held.right = true;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') held.shift = true;
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) pendingDash = true; }
    // 收拢冗余操作：暂停跳跃与战斗飞爪，聚焦纯地面高精度五键武侠立回
    if (e.code === 'KeyJ') {
      if (!e.repeat) pendingAttackPressed = true;
      held.attack = true;
    }
    if (e.code === 'KeyK') held.draw = true;
    if (e.code === 'KeyF' || e.code === 'KeyL') {
      if (!e.repeat) pendingGuardPressed = true;
      held.guard = true;
    }
    if (e.code === 'KeyE' && !e.repeat) pendingInteract = true;
    if (e.code === 'KeyQ' && !e.repeat) pendingDrink = true;
    if (e.code === 'KeyC' && !e.repeat) pendingThrow = true;
    if (e.code === 'KeyR' && !e.repeat) { retryCurrentRun(); }
    if (e.code === 'KeyM' && !e.repeat) {
      audio.setMuted(!audio.isMuted());
      updateMuteBtn();
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'KeyW' || e.code === 'ArrowUp') held.up = false;
    if (e.code === 'KeyS' || e.code === 'ArrowDown') held.down = false;
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') held.left = false;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') held.right = false;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') held.shift = false;
    if (e.code === 'KeyJ') {
      if (held.attack) pendingAttackReleased = true;
      held.attack = false;
    }
    if (e.code === 'KeyK') held.draw = false;
    if (e.code === 'KeyF' || e.code === 'KeyL') held.guard = false;
  });

  // 纯键盘战斗控制：画布不再绑定任何鼠标攻击、居合或朝向交互；点画布仅解除右上按钮焦点并解锁音效
  canvas.addEventListener('pointerdown', () => {
    audio.unlock();
    if (document.activeElement && document.activeElement.tagName === 'BUTTON') {
      document.activeElement.blur();
    }
  });

  // 评审调试台绑定
  const bindGroup = (attr, setter) => {
    document.querySelectorAll(`[data-${attr}]`).forEach((btn) => {
      btn.addEventListener('click', () => {
        btn.blur();
        audio.unlock();
        document.querySelectorAll(`[data-${attr}]`).forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        setter(btn.dataset[attr]);
      });
    });
  };
  function syncTimeChips() {
    document.querySelectorAll('[data-tod]').forEach((b) => {
      b.classList.toggle('active', b.dataset.tod === stage.timeId);
    });
  }
  bindGroup('tod', (v) => {
    stage.timeId = v;
    audio.play('campfire_rest');
    fx.flashPulse = 0.16;
  });
  bindGroup('aimode', (v) => {
    ui.aiMode = v;
    for (const en of enemies) { en.ai.mode = v; en.ai.attackCd = 0.5; }
  });
  bindGroup('style', (v) => { ui.renderStyle = v; });
  bindGroup('speed', (v) => {
    if (v === 'pause') ui.paused = true;
    else { ui.paused = false; ui.timeScale = Number(v); }
  });
  bindGroup('zoom', (v) => {
    ui.zoom = clamp(Number(v) || 0.90, 0.72, 1.18);
  });
  canvas.addEventListener('wheel', (e) => {
    if (modalState || worldState.mapOpen) return;
    e.preventDefault();
    const step = e.deltaY > 0 ? -0.05 : 0.05;
    ui.zoom = clamp(Math.round((ui.zoom + step) * 100) / 100, 0.72, 1.16);
    document.querySelectorAll('[data-zoom]').forEach((b) => {
      b.classList.toggle('active', Math.abs(Number(b.dataset.zoom) - ui.zoom) < 0.04);
    });
  }, { passive: false });

  document.querySelectorAll('[data-warp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      btn.blur();
      clearAllHeld();
      audio.unlock();
      worldState.mapOpen = false;
      const targetX = Number(btn.dataset.warp);
      if (worldState.currentRegion !== DEFAULT_REGION_ID) {
        enterRegion(DEFAULT_REGION_ID, { arriveX: targetX, arriveY: 518, arriveFacing: 0, silentTitle: true });
      } else {
        hero.x = targetX;
        hero.y = 518;
        hero.elevation = 0;
        hero.groundZ = 0;
        hero.z = 0;
        hero.vz = 0;
        hero.airborne = false;
        hero.vx = 0; hero.vy = 0;
        snapCameraToHero();
      }
    });
  });
  document.querySelectorAll('[data-region-warp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      btn.blur();
      clearAllHeld();
      audio.unlock();
      worldState.mapOpen = false;
      const rid = btn.dataset.regionWarp;
      const spot = REGION_WARP_SPOTS[rid] || { x: 318, y: 506 };
      enterRegion(rid, { arriveX: spot.x, arriveY: spot.y, arriveFacing: 0 });
    });
  });

  document.getElementById('btn-reset-duel')?.addEventListener('click', (e) => { e.currentTarget.blur(); audio.unlock(); retryCurrentRun(); });
  document.getElementById('btn-load-memory')?.addEventListener('click', (e) => {
    e.currentTarget.blur();
    audio.unlock();
    const res = loadWorldMemory();
    if (res.status === 'ok' && res.data) {
      closeMemoryModal();
      applyWorldMemoryToSession(res.data);
    } else if (res.status === 'unavailable') {
      showSaveToast('浏览器未开放本地存记', 2.4);
    } else if (res.status === 'corrupt' || res.status === 'unsupported_version') {
      showSaveToast('本地存记损坏或版本不兼容', 2.6);
    } else {
      showSaveToast('当前尚无本地存记', 2.2);
    }
  });
  document.getElementById('btn-clear-memory')?.addEventListener('click', (e) => {
    e.currentTarget.blur();
    audio.unlock();
    const res = loadWorldMemory();
    if (res.status === 'empty') {
      showSaveToast('当前尚无本地存记', 2.2);
      return;
    }
    if (res.status === 'unavailable') {
      showSaveToast('浏览器未开放本地存记', 2.4);
      return;
    }
    openMemoryModal({
      title: '确认清空本地存记？',
      desc: res.status === 'ok' && res.data
        ? `即将清空：${formatMemorySummary(res.data)}`
        : '即将清除不可读的旧存记数据。',
      selectedIdx: 0,
      options: [
        { label: '取消', action: () => closeMemoryModal() },
        {
          label: '确认清空存记',
          action: () => {
            clearWorldMemory();
            sessionDetachedFromSave = false;
            closeMemoryModal();
            showSaveToast('已清空本地存记', 2.4);
          },
        },
      ],
      onCancel: () => closeMemoryModal(),
    });
  });
  const muteBtn = document.getElementById('btn-mute');
  function updateMuteBtn() {
    if (muteBtn) muteBtn.textContent = audio.isMuted() ? '音效：关' : '音效：开';
  }
  muteBtn?.addEventListener('click', () => {
    muteBtn.blur();
    audio.unlock();
    audio.setMuted(!audio.isMuted());
    updateMuteBtn();
  });

  const toggleBtn = document.getElementById('btn-panel-toggle');
  const panelEl = document.getElementById('review-panel');
  toggleBtn?.addEventListener('click', () => {
    toggleBtn.blur();
    panelEl?.classList.toggle('collapsed');
    if (toggleBtn) toggleBtn.textContent = panelEl?.classList.contains('collapsed') ? '切片调试台' : '收起';
  });

  // === 攻防与环境交互综合裁决（纯视听反馈，零文字打断） ===
  function resolveAllCombat() {
    if (ui.duelResult === 'lose') return;

    const hMove = hero.combat.activeMove;
    const hProg = hMove ? hero.combat.elapsed / hMove.duration : 0;
    const hActive = Boolean(hMove && !hMove.isHurt && hProg >= hMove.activeStart && hProg <= hMove.activeEnd);

    if (hActive) {
      resolveWeaponEnvHits(stage, hero, hMove, enemies, {
        onEffect: handleEffect,
        onHazardHit: applyHazardHit,
      });
    }

    for (const en of enemies) {
      if (en.animState === 'dead') continue;
      const eMove = en.combat.activeMove;
      const eProg = eMove ? en.combat.elapsed / eMove.duration : 0;
      const eActive = Boolean(eMove && !eMove.isHurt && !eMove.isEvade && !eMove.isTaunt && eProg >= eMove.activeStart && eProg <= eMove.activeEnd);

      if (eActive && eMove.heavy) {
        resolveWeaponEnvHits(stage, en, eMove, enemies, {
          onEffect: handleEffect,
          onHazardHit: applyHazardHit,
        });
      }

      const dxHE = en.x - hero.x;
      const dyHE = Math.abs(en.y - hero.y);
      const midX = (hero.x + en.x) * 0.5;
      const midY = (hero.y + en.y) * 0.5 - 74;

      const hitSet = hero.combat.hitTargets;
      const hCanHitThis = hActive && hitSet && !hitSet.has(en);
      const eCanHitHero = eActive && !en.combat.didHitHero;

      const sepX = hero.x - en.x;
      const sepY = hero.y - en.y;
      const sepD = Math.hypot(sepX, sepY) || 1;
      const dist2D = Math.hypot(dxHE, (en.y - hero.y) * 1.15);

      // A. 全向 2D 双向刀锋对拼（灼金十字星闪 + 气浪环 + 清越金鸣）
      if (hCanHitThis && eCanHitHero && !eMove.unblockable && !hMove.isExecution && dist2D <= 148) {
        hitSet.add(en);
        en.combat.didHitHero = true;
        en.posture = Math.min(en.maxPosture, en.posture + 26);
        en.postureRegenDelay = 3.0;
        hero.combat.riposteWindow = 0.88;
        hero.iframes = Math.max(hero.iframes, 0.32);
        hero.vx = (sepX / sepD) * 150;
        hero.vy = (sepY / sepD) * 115;
        en.vx = -(sepX / sepD) * 210;
        en.vy = -(sepY / sepD) * 155;

        audio.play('parry_perfect');
        fx.hitstop = 0.105; fx.shake = 14; fx.camZoomPulse = 0.062; fx.inkContrastFlash = 0.54;
        fx.impactFrame = 0.036;
        fx.clashes.push({ x: midX, y: midY, elapsed: 0, duration: 0.38, perfect: true });
        spawnShockwave(midX, midY, { maxR: 108, color: '#ffe696', heavy: true, duration: 0.34 });
        spawnInkFlicks(midX, midY, hero.faceSign, 16, '#ffe696', 1.15, 50, hero.facing);
        if (en.posture >= en.maxPosture) onEnemyAttackParried(en, handleEffect);
        continue;
      }

      // B. 主角命中敌兵（3/4 俯视角 2D 朝向扇区判定：朝上/朝下/斜向挥刀均可精准斩中）
      if (hCanHitThis) {
        const reach = hMove.reach || 124;
        const fDirX = Math.cos(hero.facing);
        const fDirY = Math.sin(hero.facing);
        const relX = en.x - hero.x;
        const relY = (en.y - hero.y) * 1.12;
        const fwd = relX * fDirX + relY * fDirY;
        const side = Math.abs(-relX * fDirY + relY * fDirX);
        const inFront2D = fwd >= -30 && fwd <= reach && side <= 66;
        if (inFront2D) {
          hitSet.add(en);
          en.awake = true;
          applyHitToEnemy(en, hero, hMove, {
            onEffect: handleEffect,
            mercyEligible: en === boss && worldFacts.hasTruthLead(),
          });
        }
      }

      // C. 敌兵命中主角（升级为真 2D 前向扇区判定：敌兵朝北/朝南/斜向挥刃均可命中，主角全向面对即可弹反格挡！）
      if (eCanHitHero && hero.hp > 0) {
        const reach = eMove.reach || 135;
        const eAng = typeof en.facing === 'number' ? en.facing : (en.faceSign === 1 ? 0 : Math.PI);
        const eDirX = Math.cos(eAng);
        const eDirY = Math.sin(eAng);
        const relEX = hero.x - en.x;
        const relEY = (hero.y - en.y) * 1.12;
        const eFwd = relEX * eDirX + relEY * eDirY;
        const eSide = Math.abs(-relEX * eDirY + relEY * eDirX);
        if (eFwd >= -28 && eFwd <= reach && eSide <= 64) {
          // 轻功见影闪避（时间骤缓 + 银墨波纹 + 刀锋燃金反击态）
          if (hero.iframes > 0) {
            if (!hero.evadeRewarded && hero.animState === 'dash') {
              hero.evadeRewarded = true;
              hero.combat.riposteWindow = 0.95;
              fx.shadowSlow = 0.30;
              fx.camZoomPulse = 0.05;
              audio.play('evade_shadow');
              fx.clashes.push({ x: hero.x, y: hero.y - 66, elapsed: 0, duration: 0.34, perfect: true });
              spawnShockwave(hero.x, hero.y - 62, { maxR: 96, color: '#e6f4ff', inkColor: INK.LIGHT, duration: 0.34 });
            }
            continue;
          }

          const heroViewDot = (-sepX / sepD) * Math.cos(hero.facing) + (-sepY / sepD) * Math.sin(hero.facing);
          const heroFacingEn = heroViewDot >= -0.25;

          // 完美弹反（高对比黑白一闪 + 灼金星芒 + 双气环 + 刀刃燃金；已悟「燃锋弹反」时刀锋附燃锋金焰 4.5s！）
          if (hero.combat.parryWindow > 0 && !eMove.unblockable && heroFacingEn) {
            hero.combat.parryWindow = 0;
            hero.combat.riposteWindow = 0.92;
            if (hero.skills && hero.skills.parryEmber) hero.combat.emberTimer = 4.5;
            hero.iframes = Math.max(hero.iframes, 0.28);
            hero.vx = (sepX / sepD) * 105;
            hero.vy = (sepY / sepD) * 78;

            audio.play('parry_perfect', { pan: audioPanAt(midX) });
            fx.hitstop = 0.108; fx.shake = 14; fx.camZoomPulse = 0.065; fx.inkContrastFlash = 0.52;
            kickCamera(Math.atan2(sepY, sepX), 12.0);
            fx.impactFrame = 0.036;
            fx.clashes.push({ x: midX, y: midY, elapsed: 0, duration: 0.38, perfect: true });
            spawnShockwave(midX, midY, { maxR: 112, color: '#ffe696', heavy: true, duration: 0.36 });
            spawnInkFlicks(midX, midY, hero.faceSign, 16, '#ffe696', 1.12, 48, hero.facing);
            onEnemyAttackParried(en, handleEffect);
            continue;
          }

          // 普通架刀格挡（冷银短星 + 低沉铁器磕碰）
          if (hero.animState === 'guard' && !eMove.unblockable && heroFacingEn) {
            en.combat.didHitHero = true;
            hero.posture = Math.min(hero.maxPosture, hero.posture + Math.round((eMove.postureDmg || 20) * 0.72));
            hero.postureRegenDelay = 2.4;
            hero.vx = (sepX / sepD) * 195;
            hero.vy = (sepY / sepD) * 140;
            fx.hitstop = 0.052; fx.shake = 7.5;
            fx.clashes.push({ x: midX, y: midY, elapsed: 0, duration: 0.24, perfect: false });

            if (hero.posture >= hero.maxPosture) {
              hero.posture = 0;
              hero.combat.guardHeld = false;
              audio.play('hero_guard_break');
              fx.hurtVignette = Math.max(fx.hurtVignette, 0.65);
              spawnShockwave(hero.x, hero.y - 68, { maxR: 92, color: '#ff5642', heavy: true, duration: 0.32 });
              startCombatAction(hero, 'hurt_recoil', { onEffect: null });
            } else {
              audio.play('guard_block');
              spawnInkFlicks(midX, midY, -hero.faceSign, 6, '#d8e8f2', 0.75, 25, eAng);
            }
            continue;
          }

          // 主角受击（闷钝受创音效 + 赤墨屏缘冲击 + 斩痕喷墨 + 延迟掉血条）
          en.combat.didHitHero = true;
          const dmg = eMove.dmg || 16;
          hero.hp = Math.max(0, hero.hp - dmg);
          hero.hitFlash = 0.24;
          hero.iframes = 0.45;
          hero.facing = Math.atan2(-sepY, -sepX);
          hero.depthFacing = Math.sin(hero.facing);
          hero.faceSign = en.x >= hero.x ? 1 : -1;
          if (hero.hp <= 0) {
            onHeroDefeated(en.x >= hero.x ? -1 : 1);
          } else {
            startCombatAction(hero, 'hurt_recoil', { onEffect: handleEffect });
          }
        }
      }
    }

    // D-2. 黑火雷挥刀抽飞 / 完美弹反抽回敌阵！（核心机制反制：将敌方黑火雷直接抽向最近敌兵引爆破盾！）
    if (stage.bombs && stage.bombs.length && hero.hp > 0 && (hActive || hero.combat.parryWindow > 0)) {
      for (const bm of stage.bombs) {
        if (bm.batted) continue;
        if (Math.hypot(bm.x - hero.x, (bm.y - hero.y) * 1.25) > 96) continue;
        bm.batted = true;
        bm.team = 'hero';
        bm.fuse = Math.max(bm.fuse, 0.85);
        bm.z = Math.max(bm.z, 26);
        bm.vz = 155;
        let targetEn = null;
        let bestD = 540;
        for (const en of enemies) {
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
          bm.vx = Math.cos(hero.facing) * batSpd;
          bm.vy = Math.sin(hero.facing) * batSpd * 0.85;
        }
        audio.play('parry_perfect');
        fx.hitstop = 0.065;
        fx.shake = Math.max(fx.shake, 10);
        fx.clashes.push({ x: bm.x, y: bm.y - bm.z, elapsed: 0, duration: 0.30, perfect: true });
        spawnShockwave(bm.x, bm.y - bm.z, { maxR: 84, color: '#ffe696', heavy: true, duration: 0.28 });
      }
    }

    // D-1. 霜风剑气波裁决（敌方剑气可完美弹反原路折返破势 / 闪避穿过；主角剑气远程破防斩敌！）
    if (stage.swordWaves && stage.swordWaves.length) {
      for (let i = stage.swordWaves.length - 1; i >= 0; i--) {
        const sw = stage.swordWaves[i];
        if (sw.team === 'enemy' && hero.hp > 0) {
          if (Math.hypot(sw.x - hero.x, (sw.groundY - hero.y) * 1.15) > 54) continue;
          if (hero.combat.parryWindow > 0) {
            sw.team = 'hero';
            sw.frost = true;
            sw.vx = -sw.vx * 1.35;
            sw.vy = -sw.vy * 1.35;
            sw.angle = Math.atan2(sw.vy, sw.vx);
            sw.life = 0.95;
            sw.dmg = 34;
            sw.postureDmg = 46;
            hero.combat.parryWindow = 0;
            hero.combat.riposteWindow = 0.92;
            if (hero.skills && hero.skills.parryEmber) hero.combat.emberTimer = 4.5;
            audio.play('parry_perfect');
            fx.hitstop = 0.085; fx.shake = 12;
            fx.clashes.push({ x: sw.x, y: sw.y, elapsed: 0, duration: 0.36, perfect: true });
            spawnShockwave(sw.x, sw.y, { maxR: 98, color: '#d8f4ff', heavy: true, duration: 0.32 });
            continue;
          }
          if (hero.iframes > 0) {
            if (!hero.evadeRewarded && hero.animState === 'dash') {
              hero.evadeRewarded = true;
              hero.combat.riposteWindow = 0.92;
              fx.shadowSlow = 0.26;
              audio.play('evade_shadow');
            }
            continue;
          }
          if (hero.animState === 'guard') {
            hero.posture = Math.min(hero.maxPosture, hero.posture + Math.round(sw.postureDmg * 0.65));
            hero.postureRegenDelay = 2.2;
            audio.play('guard_block');
            fx.clashes.push({ x: sw.x, y: sw.y, elapsed: 0, duration: 0.22, perfect: false });
            stage.swordWaves.splice(i, 1);
            continue;
          }
          hero.hp = Math.max(0, hero.hp - sw.dmg);
          hero.hitFlash = 0.22;
          hero.iframes = 0.36;
          stage.swordWaves.splice(i, 1);
          if (hero.hp <= 0) onHeroDefeated(sw.vx >= 0 ? 1 : -1);
          else startCombatAction(hero, 'hurt_recoil', { onEffect: handleEffect });
        } else if (sw.team === 'hero') {
          let consumed = false;
          for (const en of enemies) {
            if (en.animState === 'dead' || en.animState === 'mercy_kneel') continue;
            if (Math.hypot(sw.x - en.x, (sw.groundY - en.y) * 1.15) <= 58) {
              if (sw.frost && en.inWater) {
                en.frozenTimer = Math.max(en.frozenTimer || 0, 3.4);
                en.vx = 0;
                en.vy = 0;
              }
              applyHitToEnemy(en, hero, { dmg: sw.dmg, postureDmg: sw.postureDmg, heavy: true, guardBreak: true }, {
                onEffect: handleEffect,
                mercyEligible: en === boss && en.archetype === 'general' && worldFacts.hasTruthLead(),
              });
              consumed = true;
              break;
            }
          }
          if (consumed) stage.swordWaves.splice(i, 1);
        }
      }
    }

    // D0. 提灯钩客铁链抛钩裁决（可闪避/弹反破势/一刀斩断；命中则强行将主角拖向钩客光圈！）
    if (stage.hooks && hero.hp > 0) {
      for (let i = stage.hooks.length - 1; i >= 0; i--) {
        const hk = stage.hooks[i];
        if (hk.state !== 'out') continue;
        if (Math.hypot(hk.x - hero.x, (hk.y - (hero.y - 54)) * 1.15) > 42) continue;

        if (hero.combat.parryWindow > 0) {
          hero.combat.parryWindow = 0;
          hero.combat.riposteWindow = 0.92;
          if (hero.skills && hero.skills.parryEmber) hero.combat.emberTimer = 4.5;
          audio.play('parry_perfect');
          fx.hitstop = 0.08; fx.shake = 11;
          fx.clashes.push({ x: hk.x, y: hk.y, elapsed: 0, duration: 0.34, perfect: true });
          spawnShockwave(hk.x, hk.y, { maxR: 92, color: '#ffe696', heavy: true, duration: 0.30 });
          if (hk.owner && hk.owner.animState !== 'dead') {
            hk.owner.posture = Math.min(hk.owner.maxPosture, hk.owner.posture + 36);
            if (hk.owner.posture >= hk.owner.maxPosture) onEnemyAttackParried(hk.owner, handleEffect);
          }
          hk.state = 'retract';
          continue;
        }
        if (hActive) {
          audio.play('guard_block');
          fx.clashes.push({ x: hk.x, y: hk.y, elapsed: 0, duration: 0.20, perfect: false });
          hk.state = 'retract';
          continue;
        }
        if (hero.iframes > 0) {
          if (!hero.evadeRewarded && hero.animState === 'dash') {
            hero.evadeRewarded = true;
            hero.combat.riposteWindow = 0.92;
            fx.shadowSlow = 0.26;
            audio.play('evade_shadow');
          }
          continue;
        }
        const pullDx = (hk.owner ? hk.owner.x : hk.startX) - hero.x;
        const pullDy = (hk.owner ? hk.owner.y : hk.startY) - hero.y;
        const pullD = Math.hypot(pullDx, pullDy) || 1;
        hero.hp = Math.max(0, hero.hp - 10);
        hero.hitFlash = 0.22;
        hero.iframes = 0.34;
        hero.vx = (pullDx / pullD) * 520;
        hero.vy = (pullDy / pullD) * 420;
        audio.play('hero_hurt');
        fx.hurtVignette = Math.max(fx.hurtVignette, 0.55);
        fx.shake = Math.max(fx.shake, 10);
        hk.state = 'retract';
        if (hero.hp <= 0) onHeroDefeated(-Math.sign(pullDx || 1));
      }
    }

    // D. 实体羽箭攻防裁决（完美弹反原路反弹破势 / 挥刀空中斩箭 / 架刀格挡 / 轻功见影穿箭！）
    for (let i = stage.arrows.length - 1; i >= 0; i--) {
      const ar = stage.arrows[i];
      if (ar.team === 'enemy' && hero.hp > 0) {
        const hitHero = Math.abs(ar.x - hero.x) <= 36
          && Math.abs(ar.groundY - hero.y) <= 46
          && Math.abs(ar.y - (hero.y - 68)) <= 58;
        if (!hitHero) continue;

        // 1) 完美弹反（L / F 瞬按：清越金鸣 + 羽箭化熔金箭芒原路飙射反杀！）
        if (hero.combat.parryWindow > 0) {
          ar.team = 'hero';
          ar.reflected = true;
          ar.life = 1.65;
          ar.dmg = 50;
          ar.postureDmg = 72;
          ar.trail = [{ x: ar.x, y: ar.y }];
          const refSpd = Math.max(980, Math.hypot(ar.vx, ar.vy) * 1.48);
          if (ar.owner && ar.owner.animState !== 'dead') {
            const rx = ar.owner.x - ar.x;
            const ry = (ar.owner.y - 68) - ar.y;
            const rd = Math.hypot(rx, ry) || 1;
            ar.vx = (rx / rd) * refSpd;
            ar.vy = (ry / rd) * refSpd;
          } else {
            ar.vx = -Math.sign(ar.vx || 1) * refSpd;
            ar.vy = -ar.vy * 0.5;
          }
          hero.combat.parryWindow = 0;
          hero.combat.riposteWindow = 0.92;
          if (hero.skills && hero.skills.parryEmber) hero.combat.emberTimer = 4.5;
          hero.iframes = Math.max(hero.iframes, 0.24);
          hero.faceSign = ar.vx >= 0 ? 1 : -1;

          audio.play('arrow_deflect');
          fx.hitstop = 0.088;
          fx.shake = 12;
          fx.camZoomPulse = 0.055;
          fx.inkContrastFlash = 0.46;
          fx.impactFrame = 0.030;
          fx.clashes.push({ x: ar.x, y: ar.y, elapsed: 0, duration: 0.36, perfect: true });
          spawnShockwave(ar.x, ar.y, { maxR: 102, color: '#ffe896', heavy: true, duration: 0.32 });
          spawnInkFlicks(ar.x, ar.y, hero.faceSign, 16, '#ffe896', 1.18, 42);
          continue;
        }

        // 2) 出刀劈斩：空中一刀断箭！
        if (hActive) {
          audio.play('reed_cut');
          fx.clashes.push({ x: ar.x, y: ar.y, elapsed: 0, duration: 0.22, perfect: false });
          spawnInkFlicks(ar.x, ar.y, hero.faceSign, 8, '#f0e2c4', 0.85, 34);
          stage.arrows.splice(i, 1);
          continue;
        }

        // 3) 轻功见影穿箭
        if (hero.iframes > 0) {
          if (!hero.evadeRewarded && hero.animState === 'dash') {
            hero.evadeRewarded = true;
            hero.combat.riposteWindow = 0.95;
            fx.shadowSlow = 0.28;
            fx.camZoomPulse = 0.045;
            audio.play('evade_shadow');
            fx.clashes.push({ x: hero.x, y: hero.y - 66, elapsed: 0, duration: 0.32, perfect: true });
            spawnShockwave(hero.x, hero.y - 62, { maxR: 92, color: '#e6f4ff', inkColor: INK.LIGHT, duration: 0.32 });
          }
          continue;
        }

        // 4) 普通架刀格挡：稳稳磕飞羽箭
        if (hero.animState === 'guard') {
          hero.posture = Math.min(hero.maxPosture, hero.posture + Math.round((ar.postureDmg || 16) * 0.65));
          hero.postureRegenDelay = 2.2;
          hero.vx = Math.sign(ar.vx) * 120;
          audio.play('guard_block');
          fx.hitstop = 0.036;
          fx.shake = 5.5;
          fx.clashes.push({ x: ar.x, y: ar.y, elapsed: 0, duration: 0.22, perfect: false });
          spawnInkFlicks(ar.x, ar.y, -Math.sign(ar.vx), 6, '#d8e8f2', 0.72, 24);
          stage.arrows.splice(i, 1);
          continue;
        }

        // 5) 主角中箭受创
        hero.hp = Math.max(0, hero.hp - (ar.dmg || 14));
        hero.hitFlash = 0.22;
        hero.iframes = 0.38;
        const arrowDir = ar.vx >= 0 ? 1 : -1;
        hero.faceSign = -arrowDir;
        stage.arrows.splice(i, 1);
        if (hero.hp <= 0) {
          onHeroDefeated(arrowDir);
        } else {
          startCombatAction(hero, 'hurt_recoil', { onEffect: handleEffect });
        }
      } else if (ar.team === 'hero') {
        // 弹反后的熔金羽箭反杀敌兵！
        for (const en of enemies) {
          if (en.animState === 'dead') continue;
          if (Math.abs(ar.x - en.x) <= 36 && Math.abs(ar.groundY - en.y) <= 48) {
            applyReflectedArrowHit(en, {
              dmg: ar.dmg,
              postureDmg: ar.postureDmg,
              knockX: Math.sign(ar.vx) * 240,
              fiery: ar.fiery,
              onEffect: handleEffect,
            });
            spawnCutFlash(en.x, en.y - 68, Math.sign(ar.vx), { heavy: true, color: '#ffe690' });
            stage.arrows.splice(i, 1);
            break;
          }
        }
      }
    }
  }

  function startHeroZipline(zSpot) {
    if (!zSpot || !hero || hero.hp <= 0 || hero.ziplineRide || hero.grappleZip) return false;
    hero.combat.activeMove = null;
    hero.combat.charging = false;
    hero.combat.guardHeld = false;
    hero.activeArc = null;
    hero.dashTimer = 0;
    hero.ziplineRide = {
      zip: zSpot.zip,
      u: zSpot.u,
      dir: zSpot.dir,
      speed: 680,
      slideSoundCd: 0.05,
    };
    audio.play('grapple_latch');
    fx.shake = Math.max(fx.shake, 5);
    spawnInkFlicks(zSpot.x, zSpot.y - 52, zSpot.dir >= 0 ? 1 : -1, 10, '#ffe49e', 0.85, 42);
    return true;
  }

  function triggerHeroGrapple() {
    if (!hero || hero.hp <= 0 || ui.duelResult === 'lose' || hero.grappleZip || hero.ziplineRide) return;
    if (hero.combat.activeMove && hero.combat.activeMove.isExecution) return;

    // 1) 若正好站在铁索端点旁，按 G/H 直接挂索凌空滑行！
    const nearZip = getNearestZiplineEndpoint(stage, hero, worldFacts);
    if (nearZip) {
      startHeroZipline(nearZip);
      return;
    }

    // 2) 否则搜索前方视野内最佳飞爪目标（锚柱 / 远距滑索端 / 敌兵）
    const target = findGrappleTarget(stage, hero, enemies, worldFacts);
    if (!target) {
      audio.play('grapple_cast');
      return;
    }

    const stamCost = (hero.inscriptions && hero.inscriptions.blinkClasp) ? 8 : 14;
    if ((hero.stamina ?? 100) < stamCost) {
      showSaveToast('内息不足，暂难发爪', 1.4);
      return;
    }
    hero.stamina = Math.max(0, (hero.stamina ?? 100) - stamCost);
    hero.staminaRegenDelay = 0.60;

    let landX = target.tx;
    let landY = target.ty;
    let landElev = target.targetElev || 0;
    if (target.kind === 'enemy' && target.enemy) {
      const en = target.enemy;
      const dx = en.x - hero.x;
      const dy = en.y - hero.y;
      const d = Math.hypot(dx, dy) || 1;
      landX = en.x - (dx / d) * 58;
      landY = en.y - (dy / d) * 44;
      landElev = en.elevation || 0;
      en.awake = true;
      if (en.alertState !== 'combat') alertEnemyToCombat(en, hero, { onEffect: handleEffect, playAwaken: true });
      en.posture = Math.min(en.maxPosture, en.posture + 14);
      en.hitFlash = 0.14;
    }

    const ang = Math.atan2(landY - hero.y, landX - hero.x);
    hero.facing = ang;
    hero.depthFacing = Math.sin(ang);
    if (Math.abs(Math.cos(ang)) > 0.14) hero.faceSign = Math.cos(ang) >= 0 ? 1 : -1;
    hero.combat.activeMove = null;
    hero.combat.charging = false;
    hero.combat.guardHeld = false;
    hero.activeArc = null;
    hero.dashTimer = 0;

    const travelDist = Math.hypot(landX - hero.x, landY - hero.y);
    hero.grappleZip = {
      startX: hero.x,
      startY: hero.y,
      startZ: hero.z || ((hero.elevation || 0) * 32),
      tx: landX,
      ty: landY,
      tz: landElev * 32,
      targetElev: landElev,
      timer: 0,
      duration: clamp(travelDist / 980, 0.16, 0.34),
    };
    audio.play('grapple_cast');
    audio.play('grapple_latch');
    fx.shake = Math.max(fx.shake, 6);
    spawnShockwave(target.tx, target.ty - (target.targetElev || 0) * 32 - 36, { maxR: 54, color: '#ffe49e', duration: 0.24 });
    spawnInkFlicks(target.tx, target.ty - (target.targetElev || 0) * 32 - 36, hero.faceSign, 10, '#ffe092', 0.85, 42);
  }

  let ambienceTimer = 0;

  function sampleAmbienceLevels() {
    if (!stage || !hero) return { nearWater: 0, nearFire: 0, biome: 'post_main' };
    const hx = hero.x;
    const hy = hero.y;
    const biome = stage.activeBiome || (stage.regionDef && stage.regionDef.terrain) || 'post_main';

    // 1) 水流近度：涉水为 1.0；临近浅水渠或蓄水深渊按 380px 平滑衰减；地下暗渠保有极淡潮湿水声底噪
    let nearWater = hero.inWater ? 1.0 : ((biome === 'canal_tunnels' || biome === 'canal_sanctum') ? 0.22 : 0);
    if (nearWater < 1.0) {
      for (const wz of stage.waterZones || []) {
        const qx = clamp(hx, wz.x1, wz.x2);
        const qy = clamp(hy, wz.y1, wz.y2);
        const d = Math.hypot(hx - qx, hy - qy);
        if (d < 380) nearWater = Math.max(nearWater, (1 - d / 380) * 0.88);
      }
      for (const ch of stage.chasms || []) {
        if (ch.style !== 'water') continue;
        const qx = clamp(hx, ch.x1, ch.x2);
        const qy = clamp(hy, ch.y1, ch.y2);
        const d = Math.hypot(hx - qx, hy - qy);
        if (d < 360) nearWater = Math.max(nearWater, (1 - d / 360) * 0.78);
      }
    }

    // 2) 火焰/篝火近度：靠近篝火、点亮油灯盆、烽燧狼烟或燃烧火海按 340px 平滑衰减
    let nearFire = 0;
    for (const fz of stage.fireZones || []) {
      const d = Math.max(0, Math.hypot(hx - fz.x, hy - fz.y) - (fz.r || 60));
      if (d < 340) nearFire = Math.max(nearFire, 1 - d / 340);
    }
    for (const pr of stage.props || []) {
      if ((pr.type === 'campfire' || pr.type === 'canal_brazier' || pr.type === 'beacon') && pr.lit) {
        const d = Math.hypot(hx - pr.x, hy - pr.y);
        if (d < 320) nearFire = Math.max(nearFire, (1 - d / 320) * (pr.type === 'campfire' ? 0.92 : 0.72));
      }
    }
    return { nearWater: clamp(nearWater, 0, 1), nearFire: clamp(nearFire, 0, 1), biome };
  }

  function syncSpatialAudio(force = false) {
    if (!stage || !hero) return;
    const { nearWater, nearFire, biome } = sampleAmbienceLevels();
    const isPausedAudio = Boolean(ui.paused || modalState || worldState.mapOpen || document.hidden);
    if (force) audio.setSpace(biome);
    audio.updateAmbience({
      windGust: stage.windGust || 1.0,
      nearWater,
      nearFire,
      biome,
      paused: isPausedAudio,
    });
  }

  document.addEventListener('visibilitychange', () => {
    syncSpatialAudio(false);
  });

  // HUD 节点
  const hHpFill = document.getElementById('hero-hp-fill');
  const hHpLag = document.getElementById('hero-hp-lag');
  const hPosFill = document.getElementById('hero-pos-fill');
  const hStamFill = document.getElementById('hero-stam-fill');
  const hGourdEl = document.getElementById('hero-gourd');
  const zoneTagEl = document.getElementById('zone-tag');
  const bossHudEl = document.getElementById('boss-hud');
  const bossNameEl = document.getElementById('boss-name-label');
  const eHpFill = document.getElementById('enemy-hp-fill');
  const eHpLag = document.getElementById('enemy-hp-lag');
  const ePosFill = document.getElementById('enemy-pos-fill');
  const eStateTag = document.getElementById('enemy-state-tag');
  const fpsEl = document.getElementById('fps-tag');

  const bootMem = loadWorldMemory();
  if (bootMem.status === 'ok' && bootMem.data) {
    resetSlice(false, { silentTitle: true });
    openEntryChoiceModal(bootMem.data);
  } else {
    resetSlice(false);
    if (bootMem.status === 'corrupt') {
      showSaveToast('旧存记已损坏，已启新程', 3.2);
    } else if (bootMem.status === 'unsupported_version') {
      showSaveToast('存记版本不受支持，已启新程', 3.2);
    } else if (bootMem.status === 'unavailable') {
      showSaveToast('浏览器未开放本地存记，本局照常游玩', 3.0);
    }
  }

  let lastNow = performance.now();
  let fpsSmooth = 60;

  function frame(now) {
    const rawDt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
    lastNow = now;
    fpsSmooth += ((1 / rawDt) - fpsSmooth) * 0.1;

    fx.shake = Math.max(0, fx.shake - rawDt * 48);
    const kickDecay = Math.pow(0.0005, rawDt);
    fx.camKickX *= kickDecay;
    fx.camKickY *= kickDecay;
    if (Math.abs(fx.camKickX) < 0.05) fx.camKickX = 0;
    if (Math.abs(fx.camKickY) < 0.05) fx.camKickY = 0;
    fx.camZoomPulse += (0 - fx.camZoomPulse) * Math.min(1, rawDt * 11);
    fx.flashPulse = Math.max(0, fx.flashPulse - rawDt * 2.8);
    fx.inkContrastFlash = Math.max(0, fx.inkContrastFlash - rawDt * 2.6);
    fx.impactFrame = Math.max(0, fx.impactFrame - rawDt);
    fx.hurtVignette = Math.max(0, fx.hurtVignette - rawDt * 2.2);
    fx.healVignette = Math.max(0, fx.healVignette - rawDt * 1.5);
    if (saveToastTimer > 0) {
      saveToastTimer = Math.max(0, saveToastTimer - rawDt);
      if (saveToastTimer === 0) saveToastEl?.classList.remove('visible');
    }
    if (fx.titleTimer > 0) fx.titleTimer = Math.max(0, fx.titleTimer - rawDt);
    if (fx.shadowSlow > 0 && !ui.paused && !modalState) fx.shadowSlow = Math.max(0, fx.shadowSlow - rawDt);
    if (fx.hitstop > 0 && !ui.paused && !modalState) fx.hitstop = Math.max(0, fx.hitstop - rawDt);

    // 延迟掉血残影条平滑滑落（让每一次劈斩掉血都看得见重量感，完全无需飘数字）
    if (heroHpLag > hero.hp) heroHpLag = Math.max(hero.hp, heroHpLag - rawDt * 42);
    else heroHpLag = hero.hp;
    if (boss) {
      if (bossHpLag > boss.hp) bossHpLag = Math.max(boss.hp, bossHpLag - rawDt * 92);
      else bossHpLag = boss.hp;
    }

    if (worldState.exitCooldown > 0) worldState.exitCooldown = Math.max(0, worldState.exitCooldown - rawDt);
    if (worldState.transition) {
      const tr = worldState.transition;
      tr.timer += rawDt;
      if (!tr.swapped && tr.timer >= tr.duration * 0.5) {
        tr.swapped = true;
        enterRegion(tr.to, {
          arriveX: tr.arriveX,
          arriveY: tr.arriveY,
          arriveFacing: tr.arriveFacing,
        });
      }
      if (tr.timer >= tr.duration) {
        worldState.transition = null;
      }
    }

    const slowMult = fx.shadowSlow > 0 ? 0.34 : 1.0;
    const dt = (ui.paused || Boolean(modalState) || worldState.mapOpen || Boolean(worldState.transition) || fx.hitstop > 0)
      ? 0 : rawDt * ui.timeScale * slowMult;

    if (typeof document.hasFocus === 'function' && !document.hasFocus()) clearAllHeld();

    // 以 ~12 Hz 平滑同步地貌卷积混响与风沙/流水/篝火常驻声场（暂停、打开舆图或切后台自动静默淡出）
    ambienceTimer -= rawDt;
    if (ambienceTimer <= 0) {
      ambienceTimer = 0.08;
      syncSpatialAudio(false);
    }

    if (dt > 0) {
      for (let i = fx.cracks.length - 1; i >= 0; i--) { fx.cracks[i].life -= dt; if (fx.cracks[i].life <= 0) fx.cracks.splice(i, 1); }
      for (let i = fx.plumes.length - 1; i >= 0; i--) { fx.plumes[i].elapsed += dt; if (fx.plumes[i].elapsed >= fx.plumes[i].duration) fx.plumes.splice(i, 1); }
      for (let i = fx.clashes.length - 1; i >= 0; i--) { fx.clashes[i].elapsed += dt; if (fx.clashes[i].elapsed >= fx.clashes[i].duration) fx.clashes.splice(i, 1); }
      for (let i = fx.cutFlashes.length - 1; i >= 0; i--) { fx.cutFlashes[i].elapsed += dt; if (fx.cutFlashes[i].elapsed >= fx.cutFlashes[i].duration) fx.cutFlashes.splice(i, 1); }
      for (let i = fx.shockwaves.length - 1; i >= 0; i--) { fx.shockwaves[i].elapsed += dt; if (fx.shockwaves[i].elapsed >= fx.shockwaves[i].duration) fx.shockwaves.splice(i, 1); }
      for (let i = fx.healWisps.length - 1; i >= 0; i--) {
        const hw = fx.healWisps[i]; hw.life -= dt; hw.x += hw.vx * dt; hw.y += hw.vy * dt;
        if (hw.life <= 0) fx.healWisps.splice(i, 1);
      }
      for (let i = fx.inkFlicks.length - 1; i >= 0; i--) {
        const pt = fx.inkFlicks[i]; pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 580 * dt; pt.vx *= Math.pow(0.22, dt);
        if (pt.life <= 0) fx.inkFlicks.splice(i, 1);
      }
      for (let i = fx.shards.length - 1; i >= 0; i--) {
        const sh = fx.shards[i]; sh.life -= dt; sh.x += sh.vx * dt; sh.y += sh.vy * dt; sh.vy += 980 * dt; sh.rot += sh.vrot * dt;
        if (sh.y > sh.groundY) { sh.y = sh.groundY; sh.vy *= -0.32; sh.vx *= 0.62; sh.vrot *= 0.5; }
        if (sh.life <= 0) fx.shards.splice(i, 1);
      }
      for (let i = fx.dustPuffs.length - 1; i >= 0; i--) {
        const pf = fx.dustPuffs[i]; pf.life -= dt; pf.x += pf.vx * dt; pf.y += pf.vy * dt; pf.vx *= Math.pow(0.18, dt); pf.vy *= Math.pow(0.30, dt); pf.r += pf.grow * dt;
        if (pf.life <= 0) fx.dustPuffs.splice(i, 1);
      }

      pebbleCd = Math.max(0, pebbleCd - dt);
      if (hero._frostWaveCd > 0) hero._frostWaveCd = Math.max(0, hero._frostWaveCd - dt);
      hero.inStealthCover = isActorInReedCover(stage, hero.x, hero.y);
      if (hero.inStealthCover && !prevInCover && hero.hp > 0) {
        audio.play('reed_rustle');
      }
      prevInCover = hero.inStealthCover;

      // G / H 键副手墨铁飞爪（智能锁定高台锚柱 / 铁索道 / 敌兵，空中可按 J 衔接坠星劈！）
      if (pendingGrapple && ui.duelResult !== 'lose') {
        pendingGrapple = false;
        triggerHeroGrapple();
      }

      // C 键抛石声东击西（吸引未开战敌兵转身探查，可引至油坛/灯笼下或绕背暗袭）
      if (pendingThrow && pebbleCd <= 0 && hero.hp > 0 && !hero.combat.activeMove && ui.duelResult !== 'lose') {
        pebbleCd = 0.65;
        throwDistractionPebble(stage, hero, { onEffect: handleEffect });
      }

      // Q 键饮烈酒葫芦回血（纯声画反馈：暖金翠气丝 + 音效 + 血条回升）
      if (pendingDrink && hero.hp > 0 && hero.hp < hero.maxHp && (hero.gourds || 0) > 0 && !hero.combat.activeMove) {
        hero.gourds -= 1;
        hero.hp = Math.min(hero.maxHp, hero.hp + 42);
        audio.play('gourd_heal');
        fx.healVignette = 0.65;
        spawnHealWisps(hero.x, hero.y - 38, 16);
      }

      // E / J 情境交互：0) 裴骁终局待决（E 折印留命 / J 斩落首级）；1) 处决；2) 暗袭；3) 残锋/故人/碑铭/篝火
      const mercyTarget = (boss && boss.animState === 'mercy_kneel' && Math.hypot(boss.x - hero.x, (boss.y - hero.y) * 1.4) <= 185) ? boss : null;
      const staggeredTarget = !mercyTarget ? enemies.find((en) =>
        en.animState === 'staggered' && Math.hypot(en.x - hero.x, (en.y - hero.y) * 1.4) <= 178,
      ) : null;
      const stealthTarget = (!mercyTarget && !staggeredTarget) ? enemies.find((en) =>
        en.stealthVulnerable && en.alertState !== 'combat' && en.animState !== 'dead',
      ) : null;

      if (mercyTarget && !hero.combat.activeMove && pendingInteract && ui.duelResult !== 'lose') {
        pendingInteract = false;
        onBossDefeated({ spared: true });
      } else if (mercyTarget && !hero.combat.activeMove && pendingAttackPressed && ui.duelResult !== 'lose') {
        pendingAttackPressed = false;
        const cb0 = curBounds();
        const dirToE = mercyTarget.x >= hero.x ? 1 : -1;
        hero.faceSign = dirToE;
        hero.x = clamp(mercyTarget.x - dirToE * 74, cb0.x1, cb0.x2);
        hero.y = mercyTarget.y;
        startCombatAction(hero, 'execute_finisher', { onEffect: handleEffect });
      } else if (staggeredTarget && !hero.combat.activeMove && (pendingInteract || pendingAttackPressed) && ui.duelResult !== 'lose') {
        pendingInteract = false;
        pendingAttackPressed = false;
        const cb0 = curBounds();
        const dirToE = staggeredTarget.x >= hero.x ? 1 : -1;
        hero.faceSign = dirToE;
        hero.x = clamp(staggeredTarget.x - dirToE * 74, cb0.x1, cb0.x2);
        hero.y = staggeredTarget.y;
        startCombatAction(hero, 'execute_finisher', { onEffect: handleEffect });
      } else if (stealthTarget && !hero.combat.activeMove && (pendingInteract || pendingAttackPressed) && ui.duelResult !== 'lose') {
        pendingInteract = false;
        pendingAttackPressed = false;
        const cb0 = curBounds();
        const dirToE = stealthTarget.x >= hero.x ? 1 : -1;
        hero.faceSign = dirToE;
        hero.x = clamp(stealthTarget.x - dirToE * 68, cb0.x1, cb0.x2);
        hero.y = stealthTarget.y;
        audio.play('stealth_strike');
        startCombatAction(hero, 'stealth_assassinate', { onEffect: handleEffect });
      } else if (pendingInteract && ui.duelResult !== 'lose') {
        const inCombatNow = enemies.some((e) => e.animState !== 'dead' && e.alertState === 'combat');
        const bladeScarSpot = getNearestBladeScar(stage, hero);
        const travelerSpot = getNearestTravelerNpc(stage, hero, worldFacts);
        const brazierSpot = getNearestCanalBrazier(stage, hero);
        const sluiceSpot = getNearestSluiceWheel(stage, hero);
        const ziplineSpot = getNearestZiplinePost(stage, hero);
        const rideZipSpot = getNearestZiplineEndpoint(stage, hero, worldFacts);
        const drawbridgeSpot = getNearestDrawbridgeLever(stage, hero);
        const storySpot = getNearestStorySpot(stage, hero);
        if (bladeScarSpot) {
          const scar = BLADE_SCARS[bladeScarSpot.id];
          if (scar) {
            const newlyLearned = worldFacts.set(scar.id, true);
            syncHeroSkillsFromFacts();
            if (newlyLearned) {
              audio.play('parry_perfect');
              fx.flashPulse = Math.max(fx.flashPulse, 0.28);
              fx.healVignette = Math.max(fx.healVignette, 0.45);
              spawnShockwave(bladeScarSpot.x, bladeScarSpot.y - 26, { maxR: 110, color: INK.GOLD, heavy: true, duration: 0.40 });
              spawnHealWisps(hero.x, hero.y - 42, 16);
              showSaveToast(`已悟残锋 · ${scar.name}`, 3.0);
            }
            showLore({ kind: 'blade_scar', ref: bladeScarSpot, x: bladeScarSpot.x, y: bladeScarSpot.y, title: scar.title, lines: scar.lines });
          }
        } else if (travelerSpot) {
          const dlg = resolveTravelerDialogue(travelerSpot.id, worldFacts, hero);
          if (dlg) {
            syncHeroSkillsFromFacts();
            if (dlg.rewardGourd) {
              hero.gourds = Math.min(3, (hero.gourds || 0) + 1);
              fx.healVignette = 0.42;
              spawnHealWisps(hero.x, hero.y - 38, 12);
            }
            if (dlg.rewardWhetstone) {
              audio.play('parry_perfect');
              fx.flashPulse = 0.22;
              spawnShockwave(hero.x, hero.y - 42, { maxR: 96, color: INK.GOLD, heavy: true, duration: 0.34 });
              showSaveToast('已得「寒铁磨石」· 破势威能提升', 3.0);
            }
            showLore({ kind: 'traveler', ref: travelerSpot, x: travelerSpot.x, y: travelerSpot.y, title: dlg.title, lines: dlg.lines });
          }
        } else if (brazierSpot && !brazierSpot.lit) {
          brazierSpot.lit = true;
          audio.play('fire_ignite');
          fx.flashPulse = 0.20;
          spawnShockwave(brazierSpot.x, brazierSpot.y - 24, { maxR: 108, color: '#ffae42', heavy: true, duration: 0.34 });
          spawnInkFlicks(brazierSpot.x, brazierSpot.y - 24, 1, 14, '#ff9a36', 0.85, 68);
        } else if (sluiceSpot) {
          const chiweiRef = enemies.find((e) => e.archetype === 'chiwei');
          const bossAliveHere = chiweiRef && chiweiRef.animState !== 'dead';
          if (bossAliveHere) {
            showSaveToast('暗渠影主尚未败退，无法启轮排水', 2.4);
          } else if (!worldFacts.has('drained_canal_gate')) {
            sluiceSpot.opened = true;
            worldFacts.set('drained_canal_gate', true);
            audio.play('pillar_collapse');
            fx.shake = 14;
            fx.flashPulse = 0.24;
            spawnShockwave(sluiceSpot.x, sluiceSpot.y - 20, { maxR: 132, color: '#9cd8e0', heavy: true, duration: 0.42 });
            showSaveToast('水闸已启！北侧暗道现已永久连通「东关古烽道」', 3.4);
          } else {
            showSaveToast('北侧水闸已排水畅通，直行可抵东关古烽道', 2.4);
          }
        } else if (drawbridgeSpot) {
          const yantuoRef = enemies.find((e) => e.archetype === 'yantuo');
          const bossAliveHere = yantuoRef && yantuoRef.animState !== 'dead';
          if (bossAliveHere) {
            showSaveToast('严拓尚在关前，无法扳动吊桥绞盘', 2.4);
          } else if (!worldFacts.has('dropped_east_drawbridge')) {
            drawbridgeSpot.opened = true;
            worldFacts.set('dropped_east_drawbridge', true);
            audio.play('pillar_collapse');
            fx.shake = 14;
            fx.flashPulse = 0.24;
            spawnShockwave(drawbridgeSpot.x, drawbridgeSpot.y - 28, { maxR: 128, color: '#f2cc7c', heavy: true, duration: 0.42 });
            showSaveToast('铁闸吊桥已落！南侧桥口现已永久回连「赤沙断驿」', 3.6);
          } else {
            showSaveToast('吊桥已落，南行即可直返赤沙断驿', 2.4);
          }
        } else if (rideZipSpot && !hero.ziplineRide) {
          startHeroZipline(rideZipSpot);
        } else if (ziplineSpot) {
          const shenRef = enemies.find((e) => e.archetype === 'shen');
          const bossAliveHere = shenRef && shenRef.animState !== 'dead';
          if (bossAliveHere) {
            showSaveToast('沈孤鸿守于剑冢，尚不可放索下崖', 2.4);
          } else if (!worldFacts.has('dropped_cliff_zipline')) {
            ziplineSpot.opened = true;
            worldFacts.set('dropped_cliff_zipline', true);
            audio.play('rope_snap');
            fx.shake = 10;
            fx.flashPulse = 0.22;
            spawnShockwave(ziplineSpot.x, ziplineSpot.y - 36, { maxR: 118, color: '#d8f0ff', heavy: true, duration: 0.38 });
            showSaveToast('悬索已放！南侧崖口现已永久连通「东关古烽道」', 3.4);
          } else {
            showSaveToast('悬索已连东关，行至南侧崖口即可飞索直达', 2.4);
          }
        } else if (isNearAfterlightLamp(stage, hero)) {
          if (!inCombatNow) activateAfterlight({ immediate: false });
        } else if (isNearTeaShed(stage, hero)) {
          if (inCombatNow) {
            showSaveToast('激战未止，脱战后方可入棚歇脚', 2.2);
          } else if (activeLore && activeLore.title.startsWith('废茶棚')) {
            hideLore();
          } else {
            interactTeaShed();
            requestSaveAtRestPoint('tea_shed');
          }
        } else if (storySpot) {
          if (activeLore && activeLore.title === storySpot.title) hideLore();
          else showLore(storySpot);
        } else if (isNearCampfire(stage, hero)) {
          if (inCombatNow) {
            showSaveToast('激战未止，脱战后方可歇脚存记', 2.2);
          } else {
            const camp = getNearestCampfire(stage, hero);
            const restId = (camp && camp.restPointId) || 'campfire';
            hero.hp = hero.maxHp;
            hero.posture = 0;
            hero.stamina = hero.maxStamina || 100;
            const minGourds = (hero.skills && hero.skills.shatterGuard) ? 4 : 2;
            hero.gourds = Math.max(minGourds, hero.gourds || 0);
            cycleTimeOfDay(stage);
            syncTimeChips();
            audio.play('campfire_rest');
            fx.flashPulse = 0.20;
            fx.healVignette = 0.50;
            if (camp) spawnHealWisps(camp.x, camp.y - 18, 18);
            requestSaveAtRestPoint(restId);
          }
        }
      }

      const rb = curBounds();
      const terrainPhysics = getTerrainPhysicsAt(stage, hero.x, hero.y, hero.elevation || 0);
      updateSwordsmanRig(hero, dt, {
        moveX: ui.duelResult === 'lose' ? 0 : ((held.right ? 1 : 0) - (held.left ? 1 : 0)),
        moveY: ui.duelResult === 'lose' ? 0 : ((held.down ? 1 : 0) - (held.up ? 1 : 0)),
        wantRun: held.shift,
        wantDraw: ui.duelResult !== 'lose' && held.draw,
        guardPressed: ui.duelResult !== 'lose' && pendingGuardPressed,
        guardHeld: ui.duelResult !== 'lose' && held.guard,
        attackPressed: ui.duelResult !== 'lose' && pendingAttackPressed,
        attackHeld: ui.duelResult !== 'lose' && held.attack,
        attackReleased: ui.duelResult !== 'lose' && pendingAttackReleased,
        triggerDash: ui.duelResult !== 'lose' && pendingDash,
        triggerJump: ui.duelResult !== 'lose' && pendingJump,
        windStrength: stage.windGust,
        bounds: rb,
        terrainPhysics,
        combatTargets: enemies,
        onEffect: handleEffect,
      });

      const nearbyEnemies = enemies.filter((e) => Math.hypot(e.x - hero.x, e.y - hero.y) <= 1050 || Boolean(e.afterlightState));
      const combatMelees = nearbyEnemies
        .filter((e) => e.animState !== 'dead' && e.alertState === 'combat' && !e.isBoss && e.archetype !== 'archer' && e.archetype !== 'bomber')
        .sort((a, b) => Math.hypot(a.x - hero.x, a.y - hero.y) - Math.hypot(b.x - hero.x, b.y - hero.y));
      const primaryMelee = combatMelees.length ? combatMelees[0] : null;
      const activeMeleeAttackers = nearbyEnemies.filter((e) =>
        e.animState === 'attack' && !e.isBoss && e.archetype !== 'archer' && e.archetype !== 'bomber',
      ).length;
      const heroDeadNow = ui.duelResult === 'lose' || hero.hp <= 0 || hero.animState === 'dead';
      for (const en of nearbyEnemies) {
        const blocked = isSightBlockedByWalls(stage, en.x, en.y, hero.x, hero.y);
        const isFreeAttacker = en.isBoss || en.archetype === 'archer' || en.archetype === 'bomber';
        const isPrimary = en === primaryMelee || isFreeAttacker;
        // 精准单挑节奏：同一时刻仅主攻近战兵贴身压迫出招（远程/Boss 独立运行），彻底杜绝混战乱涌！
        const tokenOk = isFreeAttacker || (en === primaryMelee && activeMeleeAttackers < 1);
        updateGeneralRig(en, hero, dt, {
          windStrength: stage.windGust,
          bounds: rb,
          allowAttack: !heroDeadNow && tokenOk,
          sightBlocked: blocked,
          stage,
          allies: nearbyEnemies,
          isPrimaryMelee: isPrimary,
          onEffect: heroDeadNow ? null : handleEffect,
        });
      }
      const prevBoss = boss;
      boss = getActiveNearbyBoss();
      if (boss && boss !== prevBoss) bossHpLag = boss.hp;

      const heroPhase = heroDeadNow || hero.animState === 'dash' || Boolean(hero.combat.activeMove && hero.combat.activeMove.isIaido);
      for (const en of enemies) {
        if (en.animState === 'dead' || (en.alertState === 'routine' && en.afterlightState)) continue;
        if (!heroPhase) {
          const sx = hero.x - en.x, sy = (hero.y - en.y) * 1.35;
          const sd = Math.hypot(sx, sy);
          if (sd < 48 && sd > 0.01) {
            const p = (48 - sd) * 0.5;
            hero.x = clamp(hero.x + (sx / sd) * p, rb.x1, rb.x2);
            hero.y = clamp(hero.y + (sy / sd) * p / 1.35, rb.y1, rb.y2);
            en.x   = clamp(en.x   - (sx / sd) * p, rb.x1, rb.x2);
            en.y   = clamp(en.y   - (sy / sd) * p / 1.35, rb.y1, rb.y2);
          }
        }
      }
      for (let i = 0; i < enemies.length; i++) {
        for (let j = i + 1; j < enemies.length; j++) {
          const a = enemies[i], b = enemies[j];
          if (a.animState === 'dead' || b.animState === 'dead' || (a.alertState === 'routine' && a.afterlightState) || (b.alertState === 'routine' && b.afterlightState)) continue;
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

      updateWorldStage(stage, hero, enemies, dt, {
        facts: worldFacts,
        onEffect: handleEffect,
        onHazardHit: applyHazardHit,
        onNoise: (nx, ny, radius) => {
          // 优先吸引最近的 1~2 名未开战敌兵走过去探查石子落点（声东击西！）
          const listeners = enemies
            .filter((en) => en.animState !== 'dead' && en.alertState !== 'combat' && en.ai.mode !== 'passive')
            .map((en) => ({ en, d: Math.hypot(en.x - nx, (en.y - ny) * 1.35) }))
            .filter((item) => item.d <= radius)
            .sort((a, b) => a.d - b.d)
            .slice(0, 2);
          for (const { en } of listeners) {
            const line = en.archetype === 'general' ? '……石子探路？' : '哪来的石子声？我去瞧瞧……';
            triggerEnemySuspicion(en, nx, { onEffect: handleEffect, sourceY: ny, duration: 4.6, customLine: line });
          }
        },
      });
      stepStoryDirector(dt);

      resolveAllCombat();

      // 无缝地理分区实时检测（彻底取消黑屏切图，跨入新地貌自然浮现极简水墨地名题款！）
      regionBannerCd = Math.max(0, regionBannerCd - dt);
      const curGeo = resolveRegionAtPoint(hero.x, hero.y);
      if (curGeo && curGeo.id !== worldState.currentRegion) {
        worldState.currentRegion = curGeo.id;
        audio.setSpace(curGeo.terrain || 'post_main');
        const firstVisitGeo = !worldState.visitedRegions.has(curGeo.id);
        worldState.visitedRegions.add(curGeo.id);
        if ((firstVisitGeo || regionBannerCd <= 0) && fx.titleTimer <= 0.2) {
          showAreaTitle(curGeo.name.split('').join(' '), curGeo.subTitle, 2.2);
          regionBannerCd = 8.0;
        }
        // 进入第 12 域凉州总坛时，若前期留过裴骁性命或送还老陈路引，故人旧部于城外压制城楼劲弩助阵！
        if (curGeo.id === '4,0' && !worldFacts.has('citadel_allies_rallied') && (worldFacts.has('laochen_pass_given') || worldFacts.has('boss_spared'))) {
          worldFacts.set('citadel_allies_rallied', true);
          const wallArcher = enemies.find((e) => e.regionKey === 'archer_z1' && e.animState !== 'dead');
          if (wallArcher) {
            wallArcher.hp = Math.max(1, Math.round(wallArcher.maxHp * 0.35));
            wallArcher.posture = Math.round(wallArcher.maxPosture * 0.7);
            wallArcher.standDown = true;
            wallArcher.weaponGrounded = true;
          }
          showSaveToast('老陈与断驿旧部于城外鸣镝牵制，总坛城楼劲弩已退！', 3.6);
        }
      }

      pendingDash = false;
      pendingJump = false;
      pendingGrapple = false;
      pendingAttackPressed = false;
      pendingAttackReleased = false;
      pendingGuardPressed = false;
      pendingInteract = false;
      pendingDrink = false;
      pendingThrow = false;

      let targetCamX = hero.x + Math.cos(hero.facing) * 46;
      let targetCamY = hero.y - 22 - (hero.z || 0) * 0.34 + Math.sin(hero.facing) * 32;
      if (boss && boss.awake && boss.animState !== 'dead') {
        targetCamX = hero.x * 0.54 + boss.x * 0.46;
        targetCamY = (hero.y * 0.55 + boss.y * 0.45) - 24;
      }
      const halfSpanX = (viewW * 0.5) / ui.zoom;
      const halfSpanY = (viewH * 0.5) / ui.zoom;
      const minCamX = rb.x1 + halfSpanX * 0.52;
      const maxCamX = rb.x2 - halfSpanX * 0.52;
      const minCamY = rb.y1 + halfSpanY * 0.48;
      const maxCamY = rb.y2 - halfSpanY * 0.48;
      targetCamX = minCamX < maxCamX ? clamp(targetCamX, minCamX, maxCamX) : (rb.x1 + rb.x2) * 0.5;
      targetCamY = minCamY < maxCamY ? clamp(targetCamY, minCamY, maxCamY) : (rb.y1 + rb.y2) * 0.5;
      camX = lerp(camX, targetCamX, Math.min(1, dt * 6.5));
      camY = lerp(camY, targetCamY, Math.min(1, dt * 6.5));
    }

    // === 渲染五层水墨长卷（零飘字纯沉浸视效） ===
    const t0 = performance.now();
    const silhouetteOnly = ui.renderStyle === 'silhouette' || fx.impactFrame > 0.008;

    let autoFit = 1.0;
    if (boss && boss.awake && boss.animState !== 'dead') {
      const gap = Math.hypot(hero.x - boss.x, (hero.y - boss.y) * 1.15);
      if (gap > 560) autoFit = clamp(560 / gap, 0.80, 1.0);
    }
    const effZoom = ui.zoom * autoFit * (1 + fx.camZoomPulse);
    const shakeOffX = (fx.shake > 0.2 ? Math.sin(now * 0.068) * fx.shake * 0.52 * fx.shakeDir : 0) + fx.camKickX;
    const shakeOffY = (fx.shake > 0.2 ? Math.cos(now * 0.084) * fx.shake * 0.32 : 0) + fx.camKickY;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawWorldBackdrop(ctx, paperPattern, stage, camX, camY, effZoom, viewW, viewH, now * 0.001, silhouetteOnly);
    ctx.restore();

    charCtx.save();
    charCtx.setTransform(1, 0, 0, 1, 0, 0);
    charCtx.clearRect(0, 0, charCanvas.width, charCanvas.height);
    charCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    charCtx.translate(viewW * 0.5 + shakeOffX, viewH * 0.50 + shakeOffY);
    charCtx.scale(effZoom, effZoom);
    charCtx.translate(-camX, -camY);

    const halfViewW = (viewW * 0.5) / effZoom;
    const halfViewH = (viewH * 0.5) / effZoom;
    const viewRect = {
      x1: camX - halfViewW,
      x2: camX + halfViewW,
      y1: camY - halfViewH,
      y2: camY + halfViewH,
    };

    // 1. 世界地面层（按视口动态裁剪） + 2D 招式空间水墨预警 + 延时危险印
    drawWorldGroundLayer(charCtx, stage, silhouetteOnly, worldFacts, viewRect);
    drawEnemyGroundTelegraphs(charCtx, enemies, silhouetteOnly, viewRect);
    drawStageHazardStrikes(charCtx, stage, silhouetteOnly, viewRect);
    if (ui.renderStyle === 'skeleton') {
      drawStageFootprintsDebug(charCtx, stage);
    }
    for (const cr of fx.cracks) {
      drawEarthCleftCracks(charCtx, cr.x, cr.y, cr.faceSign, cr.scale, Math.min(1, cr.life / 0.9), silhouetteOnly, cr.angle);
    }
    if (!silhouetteOnly) {
      for (const pf of fx.dustPuffs) {
        const a = Math.max(0, pf.life / pf.maxLife);
        const grad = charCtx.createRadialGradient(pf.x, pf.y, pf.r * 0.12, pf.x, pf.y, pf.r);
        grad.addColorStop(0, pf.dark ? `rgba(46, 36, 28, ${(a * 0.28).toFixed(3)})` : `rgba(182, 158, 118, ${(a * 0.32).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(46, 36, 28, 0)');
        charCtx.fillStyle = grad;
        charCtx.beginPath(); charCtx.ellipse(pf.x, pf.y, pf.r * 1.25, pf.r * 0.72, 0, 0, Math.PI * 2); charCtx.fill();
      }
    }

    // 2. 全世界 Y 轴统一深度排序队列
    const renderOpts = {
      showSkeleton: ui.renderStyle === 'skeleton',
      silhouetteOnly,
      timeId: stage.timeId,
      shadowSense: Boolean(hero && hero.skills && hero.skills.shadowSense),
    };
    const drawQueue = collectStageDepthDrawables(stage, hero, bank, silhouetteOnly, worldFacts, viewRect);
    drawQueue.push({ y: hero.y + (hero.elevation || 0) * 14, draw: (c) => drawSwordsmanInk(c, bank, hero, renderOpts) });
    for (const en of enemies) {
      if (en.x < viewRect.x1 - 240 || en.x > viewRect.x2 + 240 || en.y < viewRect.y1 - 240 || en.y > viewRect.y2 + 240) continue;
      drawQueue.push({ y: en.y + (en.elevation || 0) * 14, draw: (c) => drawGeneralInk(c, bank, en, renderOpts) });
    }
    drawQueue.sort((a, b) => a.y - b.y);
    for (const item of drawQueue) item.draw(charCtx);
    drawTeaNpcMurmur(charCtx, stage, silhouetteOnly);

    // 3. 纯视觉打击层：碎叶、墨浪、气浪环、斜斩切口、金银火花、碎石、速度飞墨、回气暖丝
    drawStageDebris(charCtx, stage, silhouetteOnly);
    drawStageProjectiles(charCtx, stage, silhouetteOnly);

    // 副手飞爪准星已收拢关闭，保持画面极简纯净
    if (false && !silhouetteOnly && hero.hp > 0 && !hero.grappleZip && !hero.ziplineRide && !worldState.mapOpen) {
      const gTgt = findGrappleTarget(stage, hero, enemies, worldFacts);
      if (gTgt && gTgt.kind === 'enemy' && gTgt.enemy) {
        const gx = gTgt.enemy.x;
        const gy = gTgt.enemy.y - (gTgt.enemy.elevVisual || 0) - 72;
        const gp = 0.72 + Math.sin(now * 0.008) * 0.22;
        charCtx.save();
        charCtx.strokeStyle = `rgba(246, 214, 128, ${(0.72 * gp).toFixed(2)})`;
        charCtx.lineWidth = 1.6;
        charCtx.beginPath();
        charCtx.arc(gx, gy, 14 + gp * 3, 0, Math.PI * 2);
        charCtx.stroke();
        charCtx.font = 'bold 10.5px "Songti SC", serif';
        charCtx.textAlign = 'center';
        charCtx.fillStyle = 'rgba(255, 232, 168, 0.90)';
        charCtx.fillText('G', gx, gy - 19);
        charCtx.restore();
      }
    }
    for (const pl of fx.plumes) {
      drawImpactPlumeWave(charCtx, pl.x, pl.y, pl.faceSign, pl.elapsed / pl.duration, pl.heavy, silhouetteOnly, pl.angle);
    }
    for (const sw of fx.shockwaves) {
      drawInkShockwaveRing(charCtx, sw.x, sw.y, sw.elapsed / sw.duration, {
        maxR: sw.maxR, color: sw.color, inkColor: sw.inkColor,
        heavy: sw.heavy, squashY: sw.squashY, silhouetteOnly,
      });
    }
    for (const cf of fx.cutFlashes) {
      drawCutFlashVfx(charCtx, cf.x, cf.y, cf.angle, cf.elapsed / cf.duration, {
        heavy: cf.heavy, execution: cf.execution, color: cf.color, silhouetteOnly,
      });
    }
    for (const cl of fx.clashes) {
      drawClashSparksVfx(charCtx, cl.x, cl.y, cl.elapsed / cl.duration, { perfect: cl.perfect, silhouetteOnly });
    }
    for (const sh of fx.shards) {
      const a = Math.min(1, (sh.life / sh.maxLife) * 1.6);
      charCtx.save();
      charCtx.translate(sh.x, sh.y); charCtx.rotate(sh.rot); charCtx.globalAlpha = a;
      charCtx.fillStyle = silhouetteOnly ? INK.CHAR : '#2a2119';
      charCtx.beginPath();
      charCtx.moveTo(-sh.size, -sh.size * 0.45); charCtx.lineTo(sh.size * 0.85, -sh.size * 0.65);
      charCtx.lineTo(sh.size * 0.6, sh.size * 0.7); charCtx.lineTo(-sh.size * 0.7, sh.size * 0.4);
      charCtx.closePath(); charCtx.fill();
      charCtx.restore();
    }
    for (const pt of fx.inkFlicks) {
      const a = Math.max(0, pt.life / pt.maxLife);
      const spd = Math.hypot(pt.vx, pt.vy);
      const ang = Math.atan2(pt.vy, pt.vx);
      const stretch = Math.min(28, Math.max(4, pt.len * (0.45 + spd / 265)));
      const w = pt.thick * (0.4 + 0.6 * a);
      charCtx.save();
      charCtx.translate(pt.x, pt.y); charCtx.rotate(ang); charCtx.globalAlpha = a;
      charCtx.fillStyle = silhouetteOnly ? INK.CHAR : pt.color;
      charCtx.beginPath();
      charCtx.moveTo(stretch * 0.55, 0);
      charCtx.quadraticCurveTo(0, w, -stretch * 0.75, 0);
      charCtx.quadraticCurveTo(0, -w, stretch * 0.55, 0);
      charCtx.closePath(); charCtx.fill();
      charCtx.restore();
    }
    if (!silhouetteOnly) {
      for (const hw of fx.healWisps) {
        const a = Math.sin((hw.life / hw.maxLife) * Math.PI);
        charCtx.save();
        charCtx.globalAlpha = a * 0.82;
        charCtx.fillStyle = hw.color;
        charCtx.beginPath();
        charCtx.ellipse(hw.x, hw.y, hw.r * 0.7, hw.r * 2.0, 0, 0, Math.PI * 2);
        charCtx.fill();
        charCtx.restore();
      }
    }

    if (!silhouetteOnly && ui.renderStyle === 'ink') {
      charCtx.setTransform(1, 0, 0, 1, 0, 0);
      charCtx.globalCompositeOperation = 'source-atop';
      charCtx.globalAlpha = 0.19;
      charCtx.fillStyle = toothPattern;
      charCtx.fillRect(0, 0, charCanvas.width, charCanvas.height);
      charCtx.globalCompositeOperation = 'source-over';
    }
    charCtx.restore();

    // 合成角色层 + 前景掠风芦苇 + 受击/见影/回气屏缘氛围 + 极简地名题款
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(charCanvas, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawCanalLightingOverlay(ctx, stage, hero, enemies, camX, camY, effZoom, viewW, viewH, silhouetteOnly);
    drawWorldForeground(ctx, stage, camX, viewW, viewH, now * 0.001, silhouetteOnly);

    if (!silhouetteOnly) {
      const vig = ctx.createRadialGradient(viewW * 0.5, viewH * 0.5, viewW * 0.30, viewW * 0.5, viewH * 0.5, viewW * 0.74);
      vig.addColorStop(0, 'rgba(20, 14, 10, 0)');
      vig.addColorStop(1, `rgba(24, 18, 13, ${(0.22 + (fx.shadowSlow > 0 ? 0.24 : 0)).toFixed(2)})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, viewW, viewH);

      // 主角受击赤墨屏缘脉冲（替代飘字 -18！）
      if (fx.hurtVignette > 0.01) {
        const hv = ctx.createRadialGradient(viewW * 0.5, viewH * 0.5, viewW * 0.24, viewW * 0.5, viewH * 0.5, viewW * 0.72);
        hv.addColorStop(0, 'rgba(160, 24, 18, 0)');
        hv.addColorStop(1, `rgba(155, 22, 16, ${(fx.hurtVignette * 0.48).toFixed(3)})`);
        ctx.fillStyle = hv;
        ctx.fillRect(0, 0, viewW, viewH);
      }
      // 见影闪避银青时空微晕
      if (fx.shadowSlow > 0.01) {
        const sv = ctx.createRadialGradient(viewW * 0.5, viewH * 0.5, viewW * 0.28, viewW * 0.5, viewH * 0.5, viewW * 0.74);
        sv.addColorStop(0, 'rgba(180, 210, 232, 0)');
        sv.addColorStop(1, `rgba(180, 212, 235, ${(Math.min(1, fx.shadowSlow * 3.5) * 0.22).toFixed(3)})`);
        ctx.fillStyle = sv;
        ctx.fillRect(0, 0, viewW, viewH);
      }
      // 饮酒回气暖翠微晕
      if (fx.healVignette > 0.01) {
        const gv = ctx.createRadialGradient(viewW * 0.5, viewH * 0.5, viewW * 0.30, viewW * 0.5, viewH * 0.5, viewW * 0.74);
        gv.addColorStop(0, 'rgba(164, 224, 152, 0)');
        gv.addColorStop(1, `rgba(152, 214, 138, ${(fx.healVignette * 0.22).toFixed(3)})`);
        ctx.fillStyle = gv;
        ctx.fillRect(0, 0, viewW, viewH);
      }
      if (fx.flashPulse > 0.01) {
        ctx.fillStyle = `rgba(255, 246, 224, ${(fx.flashPulse * 0.26).toFixed(3)})`;
        ctx.fillRect(0, 0, viewW, viewH);
      }
      if (fx.inkContrastFlash > 0.02) {
        ctx.fillStyle = `rgba(24, 16, 12, ${(fx.inkContrastFlash * 0.18).toFixed(3)})`;
        ctx.fillRect(0, 0, viewW, viewH);
      }
    }

    // 区域 / Boss 极简书法落款（仅开场、见 Boss、胜出三次出现，绝不在交手中弹提示）
    if (fx.titleTimer > 0 && !silhouetteOnly) {
      const ta = Math.min(1, fx.titleTimer * 1.4, (3.0 - Math.min(3.0, fx.titleTimer)) * 3 + 0.6);
      ctx.save();
      ctx.globalAlpha = clamp(ta, 0, 1);
      ctx.textAlign = 'center';
      ctx.font = 'bold 28px "Songti SC", "STSong", serif';
      ctx.strokeStyle = 'rgba(20, 15, 11, 0.85)';
      ctx.lineWidth = 4.2;
      ctx.strokeText(fx.titleMain, viewW * 0.5, viewH * 0.24);
      ctx.fillStyle = '#f8e6be';
      ctx.fillText(fx.titleMain, viewW * 0.5, viewH * 0.24);
      if (fx.titleSub) {
        ctx.font = '14px "Songti SC", "STSong", serif';
        ctx.lineWidth = 2.6;
        ctx.strokeText(fx.titleSub, viewW * 0.5, viewH * 0.24 + 28);
        ctx.fillStyle = '#e0c696';
        ctx.fillText(fx.titleSub, viewW * 0.5, viewH * 0.24 + 28);
      }
      ctx.restore();
    }

    // 宣纸淡墨切区过渡（0.28s：柔墨轻掩 -> 换域 -> 淡墨退散）
    if (worldState.transition) {
      const tr = worldState.transition;
      const u = clamp(tr.timer / tr.duration, 0, 1);
      const veilA = Math.sin(u * Math.PI);
      ctx.save();
      ctx.fillStyle = `rgba(26, 20, 15, ${(veilA * 0.92).toFixed(3)})`;
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.restore();
    }

    // 按 Tab 展开极简手绘水墨舆图（自动落印已悟残锋与江湖行迹）
    if (worldState.mapOpen) {
      drawInkWorldMapOverlay(ctx, viewW, viewH, {
        currentRegionId: worldState.currentRegion,
        visitedRegions: worldState.visitedRegions,
        hero,
        stageBounds: curBounds(),
        bossDefeated: Boolean(globalStoryFlags && globalStoryFlags.bossDefeated),
        timeLabel: getTimePreset(stage).label,
        learnedScars: worldFacts.getLearnedScars(),
        earnedSeals: worldFacts.getEarnedSeals(),
        worldFacts,
      });
    }
    ctx.restore();

    // 更新极简半透 HUD（含延迟掉血残影条，去除招式文字解说）
    if (hHpFill) hHpFill.style.width = `${(hero.hp / hero.maxHp) * 100}%`;
    if (hHpLag)  hHpLag.style.width  = `${(heroHpLag / hero.maxHp) * 100}%`;
    if (hPosFill) hPosFill.style.width = `${(hero.posture / hero.maxPosture) * 100}%`;
    if (hStamFill) {
      const stRatio = clamp((hero.stamina ?? 100) / Math.max(1, hero.maxStamina || 100), 0, 1);
      hStamFill.style.width = `${stRatio * 100}%`;
      hStamFill.classList.toggle('low', stRatio < 0.24);
    }
    if (hGourdEl) hGourdEl.textContent = `酒葫芦 ×${hero.gourds || 0}`;
    if (zoneTagEl) {
      let zoneName;
      if (worldState.currentRegion === DEFAULT_REGION_ID) {
        if (hero.x < 920 && hero.y < 365) zoneName = '北荒碑道';
        else if (hero.x < 1050 && hero.y > 670) zoneName = '南干河床';
        else if (hero.x < 210) zoneName = '西沙古道';
        else if (hero.x < 640) zoneName = '西口篝火';
        else if (hero.x < 810) zoneName = '废茶棚口';
        else if (hero.x < 1680) zoneName = '断驿院落';
        else zoneName = '烽燧演武坪';
      } else {
        zoneName = getRegionDef(worldState.currentRegion).name;
      }
      zoneTagEl.textContent = `${zoneName} · ${getTimePreset(stage).label}`;
    }
    if (bossHudEl) {
      const showBoss = Boolean(boss && boss.awake && boss.animState !== 'dead');
      bossHudEl.classList.toggle('visible', showBoss);
      if (showBoss) {
        if (eHpFill) eHpFill.style.width = `${(boss.hp / boss.maxHp) * 100}%`;
        if (eHpLag)  eHpLag.style.width  = `${(bossHpLag / boss.maxHp) * 100}%`;
        if (ePosFill) ePosFill.style.width = `${(boss.posture / boss.maxPosture) * 100}%`;
        if (bossNameEl) bossNameEl.textContent = boss.name || '镇抚司悍将 · 裴骁';
        if (eStateTag) {
          eStateTag.textContent = boss.archetype === 'chiwei'
            ? (boss.inShadowStealth ? '遁影潜猎' : boss.phase2 ? '血苇狂影' : '暗渠影主')
            : boss.archetype === 'shen'
              ? (boss.phase2 ? '断剑延墨' : '断碑剑宗')
              : boss.archetype === 'yantuo'
                ? (boss.phase2 ? '弃盾焚营' : '玄铁重壁')
                : boss.archetype === 'xiewujiu'
                  ? (boss.phase3 ? '血月镇狱' : boss.phase2 ? '玄墨惊锋' : '玄墨都督')
                  : (boss.phase2 ? '陌刀狂势' : '镇关悍将');
        }
      }
    }
    const frameMs = performance.now() - t0;
    if (fpsEl) fpsEl.textContent = `${Math.round(fpsSmooth)} FPS (${frameMs.toFixed(1)}ms)`;

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

boot();
