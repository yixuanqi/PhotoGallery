// 叙事导演、NPC 对白与黑边推镜演出子系统（从 main.js 拆分）
import { clamp, lerp } from '../core/math.js';
import { CLIFF_H } from '../terrain/continentSpec.js';
import { getInkPortraitSvg, inferPortraitId } from '../render/inkPortraits.js';
import { setEnemyMurmur } from '../combat/enemyRig.js';
import { getNearestCampfire } from '../world/worldStage.js';
import { DEFAULT_REGION_ID } from '../world/worldRegions.js';
import { resolveShrineGuestDialogue } from '../world/worldCaves.js';

export function installStoryDirector(app) {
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

  // 外延各区域活态剧情剧本（玩家走近视野内且尚未惊动时触发，口吻自然贴合人物境遇）
  const OUTER_REGION_SCENES = {
    '0,-1': [
      ['raider_n1', '灰隼，玄墨密捕令看清没？凡查流民碑的，格杀勿论。', 'archer_n1', '盯紧北碑！景元九年冬那桩旧案，绝不能漏出去。'],
      ['archer_n1', '三百两悬赏贴出去，这帮捉钱客自己就和裴骁拼个两败俱伤。', 'raider_n1', '嘘……风里似有脚步，莫多嘴！'],
    ],
    '0,-2': [
      ['monolith_f1', '寒羽，高台上盯紧山道！听闻又有黑斗笠横刀客入北荒了。', 'archer_f1', '这霜骨绝壁风头一到，连站都站不稳，谁敢硬闯？'],
      ['monolith_f2', '沈剑师在剑冢枯坐三年，究竟在等哪位故人？', 'archer_f1', '不管等谁，悬索未放前，先替剑师守好崖口。'],
    ],
    '0,1': [
      ['raider_s1', '铁芦，暗渠水声涨了，赤苇娘子怕是在水闸那边戒备呢。', 'spearman_s1', '守好这截干河断桥，别教官府鹰犬摸进南边暗渠。'],
    ],
    '0,2': [
      ['hookman_c1', '铁灯，油盆看紧！里头藏着三百口逃荒流民，绝不能放官兵进来。', 'hookman_c2', '放心，水闸秘图我贴身收着，真要逼急了便开闸放水！'],
      ['raider_c1', '暗渠潮得发慌，有人踩水咱们一听水纹便知。', 'hookman_c1', '把灯举稳——娘子说过，渠里灯灭则影现。'],
    ],
    '1,0': [
      ['spearman_e1', '沈羽，老陈托人问了半年，那匣凉州路引当真一直扣在东头？', 'archer_e1', '小声点！严将军奉命封关，上面怕旧部走漏风声呢。'],
    ],
    '2,0': [
      ['shield_e1', '裂雷手，刚才破开的赈粮袋里……漏出来的怎全是红沙？！', 'bomber_e2', '闭嘴！大都督命咱们连夜烧个干净，验粮簿我揣着，别乱看！'],
      ['bomber_e1', '高台火雷备齐了！守住这道火油沟，莫放人近铁闸关。', 'shield_e2', '明白，盾阵死守，绝不退一步！'],
    ],
    '4,0': [
      ['shield_z1', '铁闸关外狼烟起了……那戴斗笠的，真一路杀到总坛来了。', 'archer_z1', '大都督早布好玄墨杀阵——只是南边暗渠若真泄水，底下火药库怕是要糟！'],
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
  const lorePortraitEl = document.getElementById('lore-portrait');
  const loreTitleEl = document.getElementById('lore-title');
  const loreBodyEl = document.getElementById('lore-body');

  // === 轻量级引擎内水墨镜头演出导演（支持多段推镜、自动回镜、无字印章与硬互斥防叠字，随时可按 Space / Esc 跳过） ===
  const cutsceneDir = {
    active: false,
    timer: 0,
    duration: 2.0,
    targetX: 0,
    targetY: 0,
    zoomBoost: 0.14,
    panSpeed: 4.2,
    returnToHero: false,
    title: '',
    sub: '',
    seal: '',
    onTick: null,
    onDone: null,
  };

  function startInkCutscene({
    x,
    y,
    zoomBoost = 0.14,
    panSpeed = 4.2,
    returnToHero = false,
    duration = 2.0,
    title = '',
    sub = '',
    seal = '',
    factKey = null,
    onTick = null,
    onDone = null,
  } = {}) {
    if (factKey && app.worldFacts.has(factKey)) {
      if (typeof onDone === 'function') onDone();
      return false;
    }
    if (factKey) app.worldFacts.set(factKey, true);
    app.clearAllHeld();
    // 硬互斥防叠字：任何镜头演出开启瞬间清空残留的普通区域标题，杜绝双层文字相撞！
    if (app.fx) {
      app.fx.titleTimer = 0;
      app.fx.titleMain = '';
      app.fx.titleSub = '';
      app.fx.titleSeal = '';
    }
    cutsceneDir.active = true;
    app.saveToastTimer = 0;
    app.saveToastEl?.classList.remove('visible');
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.add('cutscene-active');
    }
    cutsceneDir.timer = 0;
    cutsceneDir.duration = Math.max(0.8, duration);
    cutsceneDir.targetX = Number.isFinite(x) ? x : app.camX;
    let liftY = 0;
    if (!app.worldState.activeCave && app.continent && Number.isFinite(x) && Number.isFinite(y)) {
      const hc = app.continent.heightCache;
      const zS = hc.sampleZIfReady ? hc.sampleZIfReady(x, y) : hc.sampleZ(x, y);
      liftY = (zS !== null ? zS : (app.hero ? (app.hero.terrainZ || 0) : 0)) * CLIFF_H;
    }
    cutsceneDir.targetY = Number.isFinite(y) ? (y - liftY) : app.camY;
    cutsceneDir.zoomBoost = zoomBoost;
    cutsceneDir.panSpeed = panSpeed;
    cutsceneDir.returnToHero = Boolean(returnToHero);
    cutsceneDir.title = title || '';
    cutsceneDir.sub = sub || '';
    cutsceneDir.seal = seal || '';
    cutsceneDir.onTick = typeof onTick === 'function' ? onTick : null;
    cutsceneDir.onDone = typeof onDone === 'function' ? onDone : null;
    return true;
  }

  function skipInkCutscene() {
    if (!cutsceneDir.active) return;
    const cb = cutsceneDir.onDone;
    cutsceneDir.active = false;
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.remove('cutscene-active');
    }
    cutsceneDir.onTick = null;
    cutsceneDir.onDone = null;
    cutsceneDir.seal = '';
    cutsceneDir.returnToHero = false;
    if (cb) cb();
  }

  const HERO_REFLECTIONS = {
    lore_north_stele: '（指腹抚过碑尾那道极熟的横刀刻痕——景元九年冬夜的雪声，忽在耳畔回响。）',
    lore_cliff_inscription: '（百日养伤的雪崖旧影一闪而过……你终于想起，自己并非寻常捉钱客。）',
    lore_red_sand_sacks: '（掌心捻碎一撮滚烫赤沙：三千流民与当年同袍的命，竟都换作了总坛私库的银两。）',
  };

  function showLore(spot) {
    const dur = spot.duration || (spot.kind === 'boss_mercy' || spot.kind === 'boss_yield' || spot.kind === 'opening' ? 16.0 : 12.5);
    const outLines = Array.isArray(spot.lines) ? [...spot.lines] : [];
    if (spot.ref && spot.kind === 'lore_tablet' && HERO_REFLECTIONS[spot.ref.id]) {
      outLines.push(HERO_REFLECTIONS[spot.ref.id]);
    }
    app.activeLore = { x: spot.x, y: spot.y, title: spot.title, lines: outLines, timer: dur, freeWalk: Boolean(spot.freeWalk) };
    if (spot.ref && spot.kind === 'relic') {
      spot.ref.read = true;
      if (spot.ref.factKey) {
        const newlySet = app.worldFacts.set(spot.ref.factKey, true);
        app.syncHeroSkillsFromFacts();
        if (newlySet) {
          app.audio.play('shrine_solve');
          app.fx.healVignette = Math.max(app.fx.healVignette, 0.36);
          app.showSaveToast(spot.ref.toastText || '已获关键线索（记入舆图行迹）', 3.4);
        }
      }
    }
    if (spot.kind === 'bounty') {
      app.stage.storyFlags.readBounty = true;
      app.worldFacts.set('read_bounty', true);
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
        lore_liangzhou_gate_seal: 'read_liangzhou_gate_seal',
      };
      const fk = spot.ref.factKey || idToFact[spot.ref.id];
      if (fk) {
        const newlySet = app.worldFacts.set(fk, true);
        if (newlySet && fk === 'obtained_liangzhou_pass') {
          app.showSaveToast('已获「凉州路引匣」（记入舆图行迹）', 2.8);
        }
      }
    }
    if (loreTitleEl) loreTitleEl.textContent = spot.title;
    if (loreBodyEl) loreBodyEl.innerHTML = outLines.map((l) => `<div>${l}</div>`).join('');
    if (lorePortraitEl) {
      const pId = spot.portrait || inferPortraitId(spot.title, spot.kind, spot.ref);
      const svg = getInkPortraitSvg(pId);
      lorePortraitEl.innerHTML = svg;
      lorePortraitEl.classList.toggle('has-portrait', Boolean(svg));
    }
    loreScrollEl?.classList.add('visible');
    if (spot.kind !== 'opening') app.audio.play('relic_read');
  }

  function hideLore() {
    app.activeLore = null;
    loreScrollEl?.classList.remove('visible');
  }

  function getCourtyardGuards() {
    return [app.raiderSoldier, app.spearSoldier, app.archerSoldier].filter(Boolean);
  }

  function interactTeaShed() {
    const shed = app.stage.props.find((p) => p.type === 'tea_shed');
    if (!shed) return;
    const sf = app.stage.storyFlags;
    const guards = getCourtyardGuards();
    const aliveGuards = guards.filter((g) => g.animState !== 'dead').length;
    const bossDead = app.boss && app.boss.animState === 'dead';
    const firstVisit = !sf.talkedTeaNpc;

    let title = '废茶棚 · 断臂伤卒老马';
    let lines;

    const bossSpared = app.worldFacts.has('boss_spared');
    if (app.worldFacts.has('boss_xiewujiu_defeated')) {
      lines = app.worldFacts.has('true_ending_unlocked')
        ? [
            '“凉州总坛的血月总算散了……谢无咎伏诛、假粮旧案大白天下，连这破茶棚的风都暖了几分。”',
            '“残茶尚温，阁下何时累了，赤沙驿永远留你一盏灯。”',
          ]
        : [
            '“听说谢无咎死在总坛了……大仇虽报，沉沙谷三千亡魂的账，终归还得有人记着。”',
            '“若日后还愿重走北碑与南渠，兴许还能替活人多留几条路。”',
          ];
    } else if (bossDead || bossSpared) {
      if (app.worldFacts.has('found_red_sand_sacks')) {
        lines = [
          '“……三十万石赈粮袋里装的全是红沙？！难怪镇抚司急着烧营灭口、贴赏借刀！”',
          '“铁闸关外就是凉州总坛谢无咎。若四方故人皆安、南面水闸已开，此去总坛未必孤军奋战。”',
        ];
      } else if (sf.afterlightLit) {
        lines = [
          '“棚外那盏冷灯亮起来，连风沙声都轻了些……能多留一个活口坐下来喝口热茶，比什么悬赏都强。”',
          '“东关、北崖、南渠都还藏着当年沉沙谷的旧线，阁下歇够了再上路罢。”',
        ];
      } else if (bossSpared && app.worldFacts.has('laochen_pass_given')) {
        lines = [
          '“东关既通、路引也回到了老陈手里，裴百户又保住了性命……这赤沙驿，总算有了点活气。”',
          '“阁下若真要往东查那桩沉沙旧案，记住：无灯暗渠和镇抚司里，还有当年活着的人。”',
        ];
      } else if (bossSpared) {
        lines = [
          '“你竟折印留了裴百户一命……院里那几个活下来的小子，多半已经各自收拾行囊去四方荒野寻活路了。”',
          '“西风沙口、北碑林、南干河床——有空走一遭，说不定还能碰上故人。对了，棚外那盏熄了三年的冷灯，若有心不妨替他们点上。”',
        ];
      } else if (aliveGuards === guards.length) {
        lines = [
          '“东头狼烟起了……裴百户败了，可院里那三个小子一个没少。棚外那盏冷灯空挂了三年，你若点亮它，兴许有人肯回来歇口热茶。”',
          '“北荒残碑、南面干河床与东关古道如今皆已敞开，往四方查去，自有沉沙旧案的下落。”',
        ];
      } else if (aliveGuards === 0) {
        lines = [
          '“狼烟冲天，院里也彻底静了……阿七、老陈、小林，都没撑过今晚。”',
          '“你拿了你想要的。东关以外还有更深的水，走吧。”',
        ];
      } else {
        lines = [
          '“东边烽燧已燃。院里还剩几个喘气的，听见主将倒了，自会收刀散去——棚外冷灯若亮，兴许还会回来歇脚。”',
          '“北碑林、南河床与东关古道藏着悬赏背后的实情，去看看罢。”',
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
    } else if (app.worldFacts.has('read_north_stele') || app.worldFacts.has('intel_north_ambush') || app.worldFacts.has('read_east_order')) {
      lines = [
        '“你去过北碑林或东关了？那你该明白，当年景元九年冬夜放粮救民的是裴百户，如今封路灭口的是镇抚司。”',
        '“真要与裴百户交手，若留他一线生机，兴许能从他口中问出你手中这把长横刀的来历。”',
      ];
    } else if (firstVisit) {
      lines = [
        '“你连当年那几手轻功与重刀都忘了个干净，手上这柄横刀也生了锈——就凭这副伤身子直接去闯东头石门，怕是接不住裴百户三刀。”',
        '“先往西南岸那座「破山古庙」试锋殿走一遭，破了殿中试炼、寻回轻功步法；再进院落借石柱和矮垣历练手感、参悟东院的崩山试锋石。”',
        '“等过得去东头裴百户那一关，断驿四方封关才会真正为你敞开。”',
      ];
    } else {
      const hints = [];
      if (!app.worldFacts.has('ability_dash')) hints.push('西南岸「破山古庙」的踏影试炼');
      if (!app.worldFacts.has('trial_heavy_cleave')) hints.push('断驿东院石门旁的「崩山试锋石」');
      lines = hints.length
        ? [`“莫急着硬拼裴百户——先去探探${hints.join('与')}，寻回身法与玄铁碎锋，再回篝火重锻横刀，胜算便大得多。”`]
        : ['“轻功与崩山劲都寻回来了？进演武坪时留神那两根石柱：诱裴百户冲锋撞柱，能直接震晕他！”'];
    }

    // 仅限本局首次造访赠一次温茶（绝不重复发奖励，也不刷新敌人）
    if (!sf.teaGifted) {
      sf.teaGifted = true;
      if (app.hero.hp < app.hero.maxHp) {
        app.hero.hp = Math.min(app.hero.maxHp, app.hero.hp + 28);
        lines = [...lines, '（老马递来半碗温茶，气血略复。）'];
      } else if ((app.hero.gourds || 0) < 3) {
        app.hero.gourds = (app.hero.gourds || 0) + 1;
        lines = [...lines, '（老马顺手塞来一壶粗酒备身。）'];
      }
      app.fx.healVignette = 0.42;
      app.spawnHealWisps(app.hero.x, app.hero.y - 36, 10);
    }

    sf.talkedTeaNpc = true;
    if (app.stage.teaNpc) {
      app.stage.teaNpc.murmur = null;
      app.stage.teaNpc.cueGestureT = 0;
    }
    openLaomaDialogueModal(title, lines);
  }

  /** 废茶棚 · 断臂伤卒老马多轮可选对话（附水墨肖像，以自然谈话引导世界好奇心） */
  function openLaomaDialogueModal(title, introLines) {
    const sf = app.stage.storyFlags;
    const bossDone = Boolean(sf.bossDefeated || app.worldFacts.has('boss_spared'));
    const ended = app.worldFacts.has('boss_xiewujiu_defeated');

    const askTopic = (subTitle, replyLines) => {
      app.audio.play('relic_read');
      app.openMemoryModal({
        title: subTitle,
        portrait: 'laoma',
        desc: replyLines.join('\n\n'),
        selectedIdx: 0,
        options: [
          { label: '继续与老马攀谈', action: () => openLaomaDialogueModal(title, introLines) },
          { label: '多谢热茶，告辞启程', action: () => app.closeMemoryModal() },
        ],
        onCancel: () => app.closeMemoryModal(),
      });
    };

    const opts = [];
    if (!ended && !bossDone) {
      opts.push({
        label: '问：三百两悬赏与院中守卫究竟怎么回事？',
        action: () => askTopic('老马 · 断驿旧事', [
          '“阿七、老陈、小林三个都是欠饷大半年的苦命兵。裴百户当年在北境救过饥民，上面却突然停了断驿的粮饷，还放出三百两暗赏引捉钱客来杀他。”',
          '“你若不愿见血，趁他们不备贴着南墙矮垣与高苇绕行即可；或先往北荒残碑林查查景元九年冬那桩旧案。”',
        ]),
      });
    }
    if (!ended) {
      opts.push({
        label: '问：四方荒野可有异常风声或隐秘去处？',
        action: () => askTopic('老马 · 荒野风声', [
          '“南岔路那座破山神庙常有走商避风，里头那位孙老头消息灵得很。西风沙口北崖缝里夜里常冒炭烟，干涸古河床荒草中还有口系红布的枯井。”',
          '“荒野大得很，不必急着硬闯石门——哪处见着炊烟、异光或孤鸦惊飞，多半藏着前人留下的真东西。”',
        ]),
      });
    }
    if (bossDone && !ended) {
      opts.push({
        label: '问：凉州总坛与谢无咎此人深浅如何？',
        action: () => askTopic('老马 · 凉州玄墨', [
          '“玄墨大都督谢无咎掌管北境赈粮与密卫，剑走诡谲。听说南边枯河暗渠的水闸直通总坛地底火药库，北面霜骨绝壁还隐居着一位断剑旧师。”',
          '“若能把四方旧案查清、故人皆安，你踏入凉州总坛时，便不再是一个人拔刀。”',
        ]),
      });
    }
    if (ended) {
      const exposed = app.worldFacts.get('ending_path', '') === 'expose';
      opts.push({
        label: '问：总坛事了，西关如今怎样了？',
        action: () => askTopic('老马 · 风止沙平', [
          exposed
            ? '“你没在暗处一刀了结，反把满仓私印真米与账簿摊在天下人眼前……如今商队重走西沙古道，连老朽这破茶棚都热闹起来了。”'
            : '“谢无咎既伏诛，西关总算没人再贴催命悬赏。只是这茶棚仍为你留着一盏长明灯，何时路过，进来喝口热茶罢。”',
        ]),
      });
    }
    opts.push({ label: '多谢热茶，起身启程', action: () => app.closeMemoryModal() });

    app.openMemoryModal({
      title,
      portrait: 'laoma',
      desc: introLines.join('\n\n'),
      selectedIdx: 0,
      options: opts,
      onCancel: () => app.closeMemoryModal(),
    });
  }

  /** 破山神庙 · 避风行客多轮攀谈（以自然流言激发探索好奇心，零任务清单） */
  function openShrineGuestModal() {
    const baseDlg = resolveShrineGuestDialogue(app.worldFacts, app.stage.timeId);
    const ask = (subTitle, lines) => {
      app.audio.play('relic_read');
      app.openMemoryModal({
        title: subTitle,
        portrait: 'guest',
        desc: lines.join('\n\n'),
        selectedIdx: 0,
        options: [
          { label: '再问别处风闻', action: () => openShrineGuestModal() },
          { label: '抱拳告辞', action: () => app.closeMemoryModal() },
        ],
        onCancel: () => app.closeMemoryModal(),
      });
    };
    app.openMemoryModal({
      title: baseDlg.title,
      portrait: 'guest',
      desc: baseDlg.lines.join('\n\n'),
      selectedIdx: 0,
      options: [
        {
          label: '问：西风沙口北崖的炭烟从何而来？',
          action: () => ask('行客风闻 · 西崖炭烟', [
            '“前几日躲沙暴时瞧见西沙口北边崖壁裂了条黑缝，里头飘出极细的焦炭烟。听逃荒的说，那石窟深处有堵松动裂岩，劈开后竟能直接抄到北荒残碑林后头！”',
          ]),
        },
        {
          label: '问：南面干河床的红布枯井是怎么回事？',
          action: () => ask('行客风闻 · 枯井红布', [
            '“干河床荒苇丛里立着口青石枯井，旁头木桩绑着截褪色红布条。井底没水，全是景元九年那场雪夜埋下的旧牌位——风声从井底往东吹，怕是连通着东关山脚。”',
          ]),
        },
        {
          label: '问：北边霜骨绝壁与东面荒营又有何异象？',
          action: () => ask('行客风闻 · 冰瀑与地窖', [
            '“北边霜骨绝壁的冰瀑后头常透出暖黄火光，像是有人在那儿熬过百日伤药；东头焚粮荒营看着烧光了，焦木底下却藏着块带铁环的地窖盖板，里头兴许留着没烧掉的真货。”',
          ]),
        },
        { label: '多谢指点，起身烤火', action: () => app.closeMemoryModal() },
      ],
      onCancel: () => app.closeMemoryModal(),
    });
  }

  /** 构造各区域 Boss 的线索响应战前/开战台词（确保所有 5 位 Boss 均能随线索动态发声） */
  function getBossReactiveLine(b) {
    if (!b) return null;
    const sf = app.stage.storyFlags;
    const guards = getCourtyardGuards();
    const aliveGuards = guards.filter((g) => g.animState !== 'dead').length;
    if (b.archetype === 'general') {
      if (app.worldFacts.hasTruthLead() && !b._spokeTruthIntro) {
        b._spokeTruthIntro = true;
        return '既已查明悬赏灭口真相，何必再替朝堂拔刀？罢了，让我看看你这路刀势！';
      }
      if (sf.usedSidePath && aliveGuards === guards.length && storyDir.bossLineIdx === 0) {
        return '外头竟无一声示警……倒是个懂藏锋的。';
      }
      const lines = BOSS_SOLO_LINES[app.stage.timeId] || BOSS_SOLO_LINES.dusk;
      return lines[storyDir.bossLineIdx % lines.length];
    }
    if (b.archetype === 'shen') {
      if (app.worldFacts.has('read_cave_frost_healing')) {
        return '你去过冰瀑后的药窟了……旧竹笠和三百道冰壁刀痕都还认得？来，让我试你今日的断浪真锋！';
      }
      return app.worldFacts.has('intel_cliff_oath')
        ? '你怀里带着断碑守山令……那刀势，果然是你从沉沙谷活了下来！拔刀让我一验！'
        : '三年风雪未散，能独自闯过霜骨绝壁的横刀客，世间只剩一人。';
    }
    if (b.archetype === 'chiwei') {
      return app.worldFacts.has('intel_canal_valve')
        ? '连水闸秘图都落在你手里了……既不是谢无咎的狗，便接我三招验明正身！'
        : '暗渠之下尽是活命的流民，若为玄墨卫而来，今日便留在此处熄灯。';
    }
    if (b.archetype === 'yantuo') {
      if (app.worldFacts.has('found_real_granary_vault')) {
        return '……荒营地窖底下当真藏着满仓私印真米？！先接住我这面玄铁盾，再把账簿拿给我看！';
      }
      return app.worldFacts.has('found_red_sand_sacks')
        ? '……你说满营麻袋装的全是赤沙？休要妖言惑众！赢过我手中玄铁盾再开口！'
        : '铁闸关外就是凉州总坛。奉旨守关之人，绝不退后半步。';
    }
    if (b.archetype === 'xiewujiu') {
      return app.stage.powderFlooded
        ? '暗渠之水竟倒灌进了火药库……好手段！沉沙谷漏网的死士，今日总坛一并了结！'
        : '三百两悬赏果然把你引到总坛来了。沉沙旧案，今夜随你一同埋葬！';
    }
    return null;
  }

  /** 已折服/留命的 4 位豪杰战后对话（提供江湖指引与跨幕响应，告别战后哑巴木桩） */
  function interactYieldedBoss(b) {
    if (!b) return;
    const ended = app.worldFacts.has('boss_xiewujiu_defeated');
    let title = b.name || '故人';
    let lines;
    if (b.archetype === 'general') {
      title = '赤沙断驿 · 卸印百户裴骁';
      if (ended) {
        lines = [
          '“谢无咎一死，沉沙谷三千亡魂总算闭眼了。这枚百户旧印我埋在烽燧下了，往后西关再无断驿。”',
        ];
      } else {
        const leads = [];
        if (!app.worldFacts.has('boss_shen_defeated')) leads.push('北上霜骨绝壁找断剑师沈孤鸿');
        if (!app.worldFacts.has('drained_canal_gate')) leads.push('南下枯河暗渠见赤苇娘子启水闸');
        if (!app.worldFacts.has('found_red_sand_sacks')) leads.push('东入焚粮荒营查验假粮袋');
        lines = [
          '“既留我一命，这条老命便替你守着断驿后路。真要攻凉州总坛，我必携旧部在城外替你压住箭阵。”',
          leads.length
            ? `“眼下不妨先${leads.join('，或')}——摸清四方虚实，再叩铁闸关不迟。”`
            : '“四方虚实你已了然，铁闸关外便是凉州总坛谢无咎。去把沉沙旧案了结罢！”',
        ];
      }
    } else if (b.archetype === 'shen') {
      title = '绝壁剑冢 · 断碑剑师沈孤鸿';
      lines = ended
        ? ['“谢无咎既伏诛，这霜骨绝壁的朔风也该停一停了。你这路横刀，终究没有辜负沉沙谷那夜。”']
        : [
            app.worldFacts.has('read_cave_frost_healing')
              ? '“冰瀑后那口药锅我一直留着。当年你握刀手抖，如今一刀可斩朔风——去把谢无咎欠下的账一并斩断罢。”'
              : '“昔年你坠崖重伤，我留你在雪崖养伤百日。今日你刀势犹胜当年，去把谢无咎欠下的账一并斩断罢。”',
            app.worldFacts.has('dropped_cliff_zipline')
              ? '“悬索已连东关古烽道。踏入凉州总坛之时，我自会以北崖风铃替你破其外阵。”'
              : '“南侧崖口悬索已为你留好，拉索即可直抵东关古烽道。”',
          ];
    } else if (b.archetype === 'chiwei') {
      title = '无灯水闸 · 暗渠影主赤苇娘子';
      lines = ended
        ? ['“总坛血月散了，渠里三百口人明早便能见天日。这支无灯竹哨，权当流民们谢过恩公。”']
        : [
            '“三年前我们靠这暗渠保住三百流民。你既不是玄墨卫的鹰犬，暗渠上下自当为你让路。”',
            app.worldFacts.has('drained_canal_gate')
              ? '“北闸既开，暗水已倒灌进凉州总坛地下火药库——谢无咎今夜休想再动黑火雷！”'
              : '“去转动北侧水闸绞轮吧：不仅直通东关古烽道，暗渠之水更会直灌凉州总坛火药库。”',
          ];
    } else if (b.archetype === 'yantuo') {
      title = '铁闸关 · 弃甲镇将严拓';
      lines = ended
        ? ['“谢无咎伏法，满营赤沙假粮的冤账终于见了光。待铁闸重修，我自会向朝堂呈上验粮实录。”']
        : [
            '“我严拓奉旨守死铁闸关，直到营火烧穿粮袋，才看见满仓全是红沙……朝堂早已烂透。”',
            app.worldFacts.has('dropped_east_drawbridge')
              ? '“吊桥已落，凉州总坛就在东门之外。我已传令东营旧部收兵，去问谢无咎讨个公道！”'
              : '“先扳下南侧吊桥绞盘打通回驿之路，再出东门直闯凉州总坛吧！”',
          ];
    }
    if (lines) showLore({ kind: 'boss_yield', ref: b, x: b.x, y: b.y, title, lines });
  }

  function stepStoryDirector(dt) {
    // 任何一名敌兵处于激战态时，自动隐藏底部残笺阅读栏，确保战斗零干扰
    const inCombat = app.enemies.some((e) => !e.hiddenMigrated && e.animState !== 'dead' && e.alertState === 'combat');
    if (inCombat && app.activeLore) hideLore();

    if (app.activeLore) {
      app.activeLore.timer -= dt;
      const distOut = !app.activeLore.freeWalk && Math.hypot(app.hero.x - app.activeLore.x, (app.hero.y - app.activeLore.y) * 1.45) > 155;
      if (app.activeLore.timer <= 0 || distOut) {
        hideLore();
      }
    }

    // 为已折服/留命的 Boss 更新近身问话提示标记
    for (const en of app.enemies) {
      if (en.isBoss && (en.yielded || en.standDown) && en.animState !== 'dead') {
        en._heroTalkPrompt = !inCombat && Math.hypot(app.hero.x - en.x, (app.hero.y - en.y) * 1.35) <= 135;
      } else {
        en._heroTalkPrompt = false;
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

    if (app.ui.duelResult === 'lose' || app.hero.hp <= 0 || app.hero.animState === 'dead') return;

    // 阿七与老陈双人日常闲聊（仅战前未收兵且未入茶棚静坐时触发）
    const bothCalm = app.raiderSoldier && app.spearSoldier
      && app.raiderSoldier.animState !== 'dead' && app.spearSoldier.animState !== 'dead'
      && app.raiderSoldier.alertState === 'routine' && app.spearSoldier.alertState === 'routine'
      && !app.raiderSoldier.standDown && !app.spearSoldier.standDown
      && !app.raiderSoldier.afterlightState && !app.spearSoldier.afterlightState;
    if (bothCalm && Math.abs(app.hero.x - 1180) < 680) {
      storyDir.banterCd -= dt;
      if (storyDir.banterCd <= 0) {
        const pool = COURTYARD_BANTER[app.stage.timeId] || COURTYARD_BANTER.dusk;
        const pair = pool[storyDir.banterIdx % pool.length];
        storyDir.banterIdx += 1;
        const s1 = pair[0] === 'raider' ? app.raiderSoldier : app.spearSoldier;
        const s2 = pair[2] === 'raider' ? app.raiderSoldier : app.spearSoldier;
        // 搭话时彼此自然侧目相望
        s1.faceSign = s2.x >= s1.x ? 1 : -1;
        setEnemyMurmur(s1, pair[1], 3.5);
        storyDir.pendingReply = { speaker: s2, text: pair[3], delay: 3.1 };
        storyDir.banterCd = 9.5 + Math.random() * 3.5;
      }
    }

    // 小林东侧理箭独白（仅战前未收兵且未入茶棚静坐时低声自语）
    if (app.archerSoldier && app.archerSoldier.animState !== 'dead' && app.archerSoldier.alertState === 'routine' && !app.archerSoldier.standDown && !app.archerSoldier.afterlightState && Math.abs(app.hero.x - app.archerSoldier.x) < 560) {
      storyDir.archerSoloCd -= dt;
      if (storyDir.archerSoloCd <= 0) {
        const lines = ARCHER_SOLO_LINES[app.stage.timeId] || ARCHER_SOLO_LINES.dusk;
        setEnemyMurmur(app.archerSoldier, lines[storyDir.archerLineIdx % lines.length], 3.5);
        storyDir.archerLineIdx += 1;
        storyDir.archerSoloCd = 8.5 + Math.random() * 4.0;
      }
    }

    // 本局行迹追踪（仅在赤沙断驿主域内追踪院落潜行与东门推进）
    const sf = app.stage.storyFlags;
    const guards = getCourtyardGuards();
    const aliveGuards = guards.filter((g) => g.animState !== 'dead').length;
    if (app.worldState.currentRegion === DEFAULT_REGION_ID) {
      if (!sf.usedSidePath && app.hero.x >= 1650 && app.hero.y >= 565 && aliveGuards > 0) {
        sf.usedSidePath = true;
      }
      if (!sf.reachedMainNode && (app.hero.x >= 1690 || (app.boss && app.boss.awake))) {
        sf.reachedMainNode = true;
      }
    }

    // 废茶棚老马首次西侧接近一次性招呼（茶棚入视野且向东离开西口早段触发；不锁操控、不重播）
    const npc = app.stage.teaNpc;
    if (npc) {
      const anyGuardAlert = guards.some((g) => g.animState !== 'dead' && g.alertState !== 'routine');
      const leftFork = app.hero.x > 840 || app.hero.x < 200;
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
      const halfView = (app.viewW * 0.5) / (app._lastEffZoom || app.ui.zoom * (app.viewScale || 1));
      const teaInView = (npc.x + 76 <= app.camX + halfView) && (npc.x - 86 >= app.camX - halfView);
      const canCue = !npc.greetedOnce
        && !inCombat
        && !anyGuardAlert
        && !app.activeLore
        && aliveGuards === guards.length
        && !sf.talkedTeaNpc && !sf.teaGifted && !sf.reachedMainNode && !sf.usedSidePath && !sf.bossDefeated
        && teaInView
        && app.hero.vx > 20
        && app.hero.x >= 280 && app.hero.x <= 770;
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
        if (Math.hypot(app.hero.x - g.x, (app.hero.y - g.y) * 1.35) < 170) {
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

    // 外延各区域活态剧情剧本：收紧至 520px 屏内可见范围，避免对话在屏幕外播完！
    const regScenes = OUTER_REGION_SCENES[app.worldState.currentRegion];
    if (regScenes && regScenes.length && !inCombat) {
      storyDir.outerSceneCd -= dt;
      if (storyDir.outerSceneCd <= 0) {
        const curIdx = storyDir.outerSceneIdx[app.worldState.currentRegion] || 0;
        const sc = regScenes[curIdx % regScenes.length];
        const s1 = app.enemies.find((e) => !e.hiddenMigrated && e.regionKey === sc[0] && e.animState !== 'dead' && e.alertState === 'routine' && !e.standDown);
        const s2 = app.enemies.find((e) => !e.hiddenMigrated && e.regionKey === sc[2] && e.animState !== 'dead' && e.alertState === 'routine' && !e.standDown);
        const actorLead = s1 || s2;
        if (actorLead && Math.hypot(app.hero.x - actorLead.x, app.hero.y - actorLead.y) < 520) {
          storyDir.outerSceneIdx[app.worldState.currentRegion] = curIdx + 1;
          if (s1 && s2) {
            s1.faceSign = s2.x >= s1.x ? 1 : -1;
            setEnemyMurmur(s1, sc[1], 4.2);
            storyDir.pendingReply = { speaker: s2, text: sc[3], delay: 3.3 };
          } else {
            setEnemyMurmur(actorLead, s1 ? sc[1] : sc[3], 4.2);
          }
          storyDir.outerSceneCd = 11.5 + Math.random() * 3.5;
        } else {
          storyDir.outerSceneCd = 1.2;
        }
      }
    }

    // 扫描身旁任意未开战的区域 Boss（彻底修复外域 4 名 Boss 战前独白因 getActiveNearbyBoss 死锁而不可达的 Bug！）
    let nearRoutineBoss = null;
    let nearRoutineDist = 660;
    for (const en of app.enemies) {
      if (!en.isBoss || en.animState === 'dead' || en.standDown || en.yielded || en.alertState !== 'routine') continue;
      const d = Math.hypot(app.hero.x - en.x, app.hero.y - en.y);
      if (d < nearRoutineDist) { nearRoutineDist = d; nearRoutineBoss = en; }
    }
    if (nearRoutineBoss) {
      if (storyDir.lastBossSpokenRef !== nearRoutineBoss) {
        storyDir.lastBossSpokenRef = nearRoutineBoss;
        storyDir.bossSoloCd = Math.min(storyDir.bossSoloCd, 0.55);
      }
      storyDir.bossSoloCd -= dt;
      if (storyDir.bossSoloCd <= 0) {
        const line = getBossReactiveLine(nearRoutineBoss);
        if (line) {
          setEnemyMurmur(nearRoutineBoss, line, 4.6, { allowInCombat: true });
          nearRoutineBoss._spokeIntro = true;
        }
        storyDir.bossLineIdx += 1;
        storyDir.bossSoloCd = 9.0 + Math.random() * 4.0;
      }
    }
  }

  app.storyDir = storyDir;
  app.cutsceneDir = cutsceneDir;
  app.startInkCutscene = startInkCutscene;
  app.skipInkCutscene = skipInkCutscene;
  app.showLore = showLore;
  app.hideLore = hideLore;
  app.getCourtyardGuards = getCourtyardGuards;
  app.interactTeaShed = interactTeaShed;
  app.openLaomaDialogueModal = openLaomaDialogueModal;
  app.openShrineGuestModal = openShrineGuestModal;
  app.getBossReactiveLine = getBossReactiveLine;
  app.interactYieldedBoss = interactYieldedBoss;
  app.stepStoryDirector = stepStoryDirector;
}
