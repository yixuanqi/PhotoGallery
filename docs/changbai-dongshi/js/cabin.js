window.Changbai2D = window.Changbai2D || {};

(function (NS) {
  'use strict';

  const Audio = NS.Audio;
  const Actors = NS.Actors;
  const INK = '#3b261d';

  function getIcons() {
    return NS.Icons || {};
  }

  // 3 位轮换雪夜木屋访客
  const VISITORS = [
    {
      id: 'herbDealer',
      name: '老药商 · 程掌柜',
      favCat: 'herb',
      favIcons: ['ginseng', 'chaga', 'honey'],
      hatColor: '#4c3e4a',
      coatColor: '#6b4735',
      beard: true
    },
    {
      id: 'stoneCollector',
      name: '藏石客 · 沈先生',
      favCat: 'stone',
      favIcons: ['jade', 'obsidian', 'sulfur'],
      hatColor: '#36546b',
      coatColor: '#3e5d75',
      beard: false
    },
    {
      id: 'peddler',
      name: '走山货郎 · 王二哥',
      favCat: 'wood',
      favIcons: ['fish', 'wood', 'antique'],
      hatColor: '#8d5336',
      coatColor: '#8c5d3a',
      beard: false
    }
  ];

  // 四阶山村货架（2 页 × 4 格实物展示：第1页 一~二阶基础装备，第2页 二~四阶深山神装）
  const MARKET_ITEMS = [
    // Page 0: 一~二阶
    { id: 'crampons',    name: '防滑冰爪', price: 90,  iconKey: 'crampons',    once: true,  page: 0, tier: '一阶' },
    { id: 'rootPouch',   name: '护须袋',   price: 110, iconKey: 'pouch',       once: true,  page: 0, tier: '一阶' },
    { id: 'windLantern', name: '防风马灯', price: 150, iconKey: 'windLantern', once: true,  page: 0, tier: '二阶' },
    { id: 'tea',         name: '热姜茶',   price: 25,  iconKey: 'tea',         once: false, page: 0, tier: '补给' },
    // Page 1: 二~四阶
    { id: 'pet_dog',     name: '大黄',     price: 180, iconKey: 'dog',         once: true,  page: 1, tier: '二阶' },
    { id: 'ironSled',    name: '铁木雪橇', price: 240, iconKey: 'ironSled',    once: true,  page: 1, tier: '三阶' },
    { id: 'furCoat',     name: '貂皮大氅', price: 280, iconKey: 'furCoat',     once: true,  page: 1, tier: '三阶' },
    { id: 'compass',     name: '老铜罗盘', price: 340, iconKey: 'compass',     once: true,  page: 1, tier: '四阶' }
  ];

  function isMarketOwned(id) {
    if (id === 'pet_dog') return !!state.upgrades.dogOwned;
    if (id === 'crampons') return !!state.upgrades.crampons;
    if (id === 'rootPouch') return !!state.upgrades.rootPouch;
    if (id === 'windLantern') return !!state.upgrades.windLantern;
    if (id === 'ironSled') return !!state.upgrades.ironSled;
    if (id === 'furCoat') return !!state.upgrades.furCoat;
    if (id === 'compass') return !!state.upgrades.compass;
    return false;
  }

  let uidSeq = 1;

  const state = {
    coins: 45,
    day: 1,
    equippedTool: 'stick',
    ladderLoaded: false,
    teaCount: 1,
    upgrades: {
      crampons: false,
      rootPouch: false,
      windLantern: false,
      dogOwned: false,
      ironSled: false,
      furCoat: false,
      compass: false
    },
    birchState: 'intact',
    bag: [],
    trayUids: [],
    boardUid: null,
    haggleStep: 0,
    visitorPatience: 3,
    cabinOpen: false
  };

  let worldApi = null;
  let toastTimer = 0;

  function currentVisitor() {
    return VISITORS[(state.day - 1) % VISITORS.length];
  }

  function isFavItem(item, visitor) {
    if (!item || !visitor) return false;
    return item.category === visitor.favCat || (visitor.id === 'peddler' && item.category === 'fish');
  }

  function showToast(msg) {
    const el = document.getElementById('worldToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.classList.remove('show'); }, 2400);
  }

  function getJournalBonuses() {
    if (NS.Journal && NS.Journal.getMilestoneBonuses) return NS.Journal.getMilestoneBonuses();
    return {
      unlocked: 0, total: 12, star3: 0,
      hasM3: false, hasM6: false, hasM9: false, hasM12: false,
      staminaRegenMul: 1.0, lanternRangeMul: 1.0, meltSpeedMul: 1.0,
      copperStove: false, priceMul: 1.0, extraPatience: 0,
      speedMul: 1.0, coldResistMul: 1.0, isLegend: false
    };
  }

  function getMaxPatience() {
    return 3 + getJournalBonuses().extraPatience;
  }

  function calcItemValue(item, visitor) {
    let val = item.basePrice;
    if (item.processed) val *= 1.22;
    if (state.upgrades.rootPouch) val *= 1.15;
    val *= getJournalBonuses().priceMul;
    if (visitor) {
      if (isFavItem(item, visitor)) {
        val *= (visitor.id === 'peddler' ? 1.24 : 1.30);
      } else if (visitor.id === 'peddler') {
        val *= 1.06;
      }
    }
    return Math.round(val);
  }

  function getTrayTotal() {
    const v = currentVisitor();
    let sum = 0;
    state.trayUids.forEach(uid => {
      const it = state.bag.find(b => b.uid === uid);
      if (it) sum += calcItemValue(it, v);
    });
    return Math.round(sum * (1 + state.haggleStep * 0.12));
  }

  function addItemsToBag(items) {
    const names = [];
    let newlyUnlocked = null;
    let unlockedMilestone = null;
    items.forEach(raw => {
      const entry = Object.assign({}, raw, {
        uid: uidSeq++,
        processed: false
      });
      state.bag.push(entry);
      names.push(entry.name);
      if (NS.Journal) {
        const res = NS.Journal.recordDiscovery(entry);
        if (res && res.isNew) newlyUnlocked = res.entry.title;
        if (res && res.newMilestone) unlockedMilestone = res.newMilestone;
      }
    });
    renderToolDock();
    if (unlockedMilestone) {
      if (Audio && Audio.playNightChime) Audio.playNightChime();
      if (unlockedMilestone.key === 'm9') state.visitorPatience = Math.max(state.visitorPatience, getMaxPatience());
      showToast(`手账里程碑「${unlockedMilestone.title}」解锁 · ${unlockedMilestone.shortPerk}`);
    } else if (newlyUnlocked) {
      showToast(`手账新录「${newlyUnlocked}」 · 收入 ${names.join(' + ')}`);
    } else {
      showToast('收入背篓：' + names.join(' + '));
    }
    if (worldApi && worldApi.requestSave) worldApi.requestSave();
  }

  // 野外篝火消耗 1 份指定山货（如白桦干柴 `birch_wood`），自动刷新底部背篓计数与存档
  function consumeBagItemById(itemId) {
    const idx = state.bag.findIndex(b => b && b.id === itemId);
    if (idx < 0) return null;
    const removed = state.bag.splice(idx, 1)[0];
    if (state.boardUid === removed.uid) state.boardUid = null;
    state.trayUids = state.trayUids.filter(u => u !== removed.uid);
    renderToolDock();
    if (state.cabinOpen) renderCabinBasket();
    if (worldApi && worldApi.requestSave) worldApi.requestSave();
    return removed;
  }

  function setLadderLoaded(loaded, silent) {
    state.ladderLoaded = !!loaded;
    if (worldApi && worldApi.setSledHeavy) {
      worldApi.setSledHeavy(state.ladderLoaded);
    }
    renderToolDock();
    if (!silent) {
      showToast(state.ladderLoaded ? '折叠木梯已绑上爬犁' : '已卸下折叠木梯');
      if (worldApi && worldApi.requestSave) worldApi.requestSave();
    }
  }

  function selectTool(toolId) {
    Audio.ensure();
    if (toolId === 'tea') {
      drinkHotTea();
      return;
    }
    if (toolId === 'ladder') {
      if (state.equippedTool === 'ladder') {
        setLadderLoaded(!state.ladderLoaded);
      } else {
        state.equippedTool = 'ladder';
        if (!state.ladderLoaded) setLadderLoaded(true);
        else renderToolDock();
      }
      return;
    }
    state.equippedTool = toolId;
    renderToolDock();
  }

  function drinkHotTea() {
    if (state.teaCount <= 0) {
      showToast('热姜茶已喝完，回木屋货架可补充');
      return false;
    }
    state.teaCount--;
    Audio.playTeaSip();
    if (worldApi && worldApi.restoreWarmthFull) {
      worldApi.restoreWarmthFull();
    }
    renderToolDock();
    showToast('热姜茶入喉，冰霜尽散');
    if (worldApi && worldApi.requestSave) worldApi.requestSave();
    return true;
  }

  // ------------------------------------------------------------------
  // 集市买回来的「小土狗大黄」探宝伙伴控制器
  // ------------------------------------------------------------------
  function mountPurchasedDog() {
    if (!worldApi || !NS.PetSlot) return;
    const pPos = worldApi.getPlayerPos();
    const dog = {
      x: pPos.x + 42, y: pPos.y + 24, vx: 0, vy: 0,
      facing: 1, hopPhase: 0, stepAccum: 0, state: 'follow',
      barkCooldown: 0, pawTimer: 0, stuckTimer: 0,
      lastCheckX: pPos.x + 42, lastCheckY: pPos.y + 24, rescueTimer: 0,
      carryingColor: '', carryingHi: ''
    };
    let fetchJob = null; // { spot, phase: 'toTarget'|'grab'|'returning', timer, onComplete }
    const rig = Actors.createDogRig(dog);

    const petObj = {
      get x() { return dog.x; },
      get y() { return dog.y; },
      isFetching() { return !!fetchJob; },
      startFetch(spot, onComplete) {
        if (!spot || fetchJob) return false;
        fetchJob = { spot, phase: 'toTarget', timer: 0, onComplete };
        dog.state = 'fetching';
        dog.carryingColor = '';
        dog.carryingHi = '';
        rig.triggerBark();
        Audio.playDogBark();
        return true;
      },
      update(dt, t, player, env) {
        dog.barkCooldown = Math.max(0, dog.barkCooldown - dt);
        if (dog.rescueTimer > 0) dog.rescueTimer = Math.max(0, dog.rescueTimer - dt);

        // v3.4 大黄轻身涉险叼宝任务状态机（踏薄冰/跃险岩毫不压裂、叼宝飞奔回主人身边！）
        if (fetchJob) {
          const sp = fetchJob.spot;
          if (fetchJob.phase === 'toTarget') {
            const dx = sp.x - dog.x, dy = sp.y - dog.y;
            const d = Math.hypot(dx, dy);
            const spd = 315;
            if (d > 14) {
              dog.vx = (dx / d) * spd;
              dog.vy = (dy / d) * spd;
              dog.x += dog.vx * dt;
              dog.y += dog.vy * dt;
              dog.stepAccum += spd * dt;
              if (dog.stepAccum >= 28) {
                dog.stepAccum = 0;
                worldApi.spawnSnowPuff(dog.x, dog.y);
              }
            } else {
              dog.x = sp.x; dog.y = sp.y;
              dog.vx = 0; dog.vy = 0;
              fetchJob.phase = 'grab';
              fetchJob.timer = 0.28;
              sp.pickedUp = true;
              dog.carryingColor = sp.gemColor || '#68e2bc';
              dog.carryingHi = sp.gemHi || 'rgba(188, 255, 236, 0.90)';
              if (Audio.playNightChime) Audio.playNightChime();
              for (let k = 0; k < 5; k++) worldApi.spawnSnowPuff(sp.x + (Math.random() - 0.5) * 20, sp.y + (Math.random() - 0.5) * 10);
            }
            rig.update(dt, t, dog, { isDigging: false, targetX: sp.x, windX: env.windX });
            return;
          } else if (fetchJob.phase === 'grab') {
            fetchJob.timer -= dt;
            rig.update(dt, t, dog, { isDigging: true, targetX: sp.x, windX: env.windX });
            if (fetchJob.timer <= 0) {
              fetchJob.phase = 'returning';
              rig.triggerBark();
              Audio.playDogBark();
            }
            return;
          } else if (fetchJob.phase === 'returning') {
            const dx = player.x - dog.x, dy = (player.y + 12) - dog.y;
            const d = Math.hypot(dx, dy);
            const spd = 330;
            if (d > 40) {
              dog.vx = (dx / d) * spd;
              dog.vy = (dy / d) * spd;
              dog.x += dog.vx * dt;
              dog.y += dog.vy * dt;
              dog.stepAccum += spd * dt;
              if (dog.stepAccum >= 28) {
                dog.stepAccum = 0;
                worldApi.spawnSnowPuff(dog.x, dog.y);
              }
              rig.update(dt, t, dog, { isDigging: false, targetX: player.x, windX: env.windX });
              return;
            }
            // 成功把孤品交到主角手中！
            const cbDone = fetchJob.onComplete;
            fetchJob = null;
            dog.state = 'follow';
            dog.carryingColor = '';
            dog.carryingHi = '';
            dog.vx = 0; dog.vy = 0;
            rig.triggerBark();
            Audio.playDogBark();
            if (typeof cbDone === 'function') cbDone();
            rig.update(dt, t, dog, { isDigging: false, targetX: player.x, windX: env.windX });
            return;
          }
        }

        const targetSpot = worldApi.findNearestUnharvestedSpot(player.x, player.y, 420);
        let dtx, dty;
        if (dog.rescueTimer > 0) {
          dog.state = 'follow'; dtx = player.x; dty = player.y + 10;
        } else if (targetSpot) {
          dog.state = 'sniffing'; dtx = targetSpot.x - 16; dty = targetSpot.y + 10;
        } else {
          dog.state = 'follow';
          dtx = player.x + Math.cos(t * 0.72) * 76 + 30;
          dty = player.y + Math.sin(t * 0.72) * 50 + 22;
        }

        const ddx = dtx - dog.x, ddy = dty - dog.y;
        const dDist = Math.hypot(ddx, ddy);
        if (dDist > 18) {
          const spd = Math.min(255, dDist * 2.3);
          dog.vx += ((ddx / dDist) * spd - dog.vx) * Math.min(1, dt * 6.5);
          dog.vy += ((ddy / dDist) * spd - dog.vy) * Math.min(1, dt * 6.5);
        } else {
          dog.vx *= Math.pow(0.01, dt);
          dog.vy *= Math.pow(0.01, dt);
          if (dog.state === 'sniffing' && targetSpot) {
            if (!targetSpot.discovered) {
              targetSpot.discovered = true;
              worldApi.revealFog(targetSpot.x, targetSpot.y, 195);
              worldApi.spawnSonar(targetSpot.x, targetSpot.y, 'treasure');
            }
            dog.pawTimer += dt;
            if (dog.pawTimer > 0.32) {
              dog.pawTimer = 0;
              worldApi.spawnSnowPuff(targetSpot.x + (Math.random() - 0.5) * 18, targetSpot.y + (Math.random() - 0.5) * 8);
              if (dog.barkCooldown <= 0) {
                dog.barkCooldown = 4.0; rig.triggerBark(); Audio.playDogBark();
              }
            }
          }
        }

        const resolved = worldApi.movePetWithCollisions(dog.x, dog.y, dog.vx * dt, dog.vy * dt, dog.vx, dog.vy);
        const step = Math.hypot(resolved.x - dog.x, resolved.y - dog.y);
        dog.x = resolved.x; dog.y = resolved.y;

        if (dDist > 38) {
          dog.stuckTimer += dt;
          if (dog.stuckTimer >= 0.8) {
            if (Math.hypot(dog.x - dog.lastCheckX, dog.y - dog.lastCheckY) < 10) dog.rescueTimer = 0.9;
            dog.stuckTimer = 0; dog.lastCheckX = dog.x; dog.lastCheckY = dog.y;
          }
        } else {
          dog.stuckTimer = 0; dog.lastCheckX = dog.x; dog.lastCheckY = dog.y;
        }
        if (Math.hypot(dog.x - player.x, dog.y - player.y) > 450) {
          dog.x = player.x + 36; dog.y = player.y + 18;
        }

        dog.stepAccum += step;
        if (dog.stepAccum >= 22) {
          dog.stepAccum = 0;
          worldApi.stampDogPaw(dog.x, dog.y, Math.atan2(dog.vy, dog.vx));
        }
        const isDig = (dog.state === 'sniffing' && targetSpot && dDist <= 26);
        rig.update(dt, t, dog, { isDigging: isDig, targetX: targetSpot ? targetSpot.x : player.x, windX: env.windX });
      },
      teleportNear(px, py) {
        fetchJob = null;
        dog.carryingColor = ''; dog.carryingHi = '';
        dog.x = px + 40; dog.y = py + 18;
        dog.vx = 0; dog.vy = 0;
        dog.stuckTimer = 0; dog.rescueTimer = 0;
        dog.lastCheckX = dog.x; dog.lastCheckY = dog.y;
      },
      draw(ctx, t) { rig.draw(ctx, dog, t); },
      renderShadow(t, rgbStr) { return { sb: rig.renderShadow(dog, t, rgbStr), x: dog.x, y: dog.y }; }
    };

    NS.PetSlot.mountPet(petObj);
  }

  // ------------------------------------------------------------------
  // 底部极简无字纯手绘 SVG 装备栏（新增《拾冬手账》线装书入口）
  // ------------------------------------------------------------------
  function renderToolDock() {
    const dock = document.getElementById('toolDock');
    if (!dock) return;
    const ICONS = getIcons();
    const jProg = NS.Journal ? NS.Journal.getProgress() : { unseen: 0 };

    const tools = [
      { id: 'stick',   svg: ICONS.stick },
      { id: 'bonePin', svg: ICONS.bonePin },
      { id: 'axe',     svg: ICONS.axe },
      { id: 'ladder',  svg: ICONS.ladder, dot: state.ladderLoaded },
      { id: 'tea',     svg: ICONS.tea,    badge: String(state.teaCount) }
    ];

    let html = '';
    tools.forEach(t => {
      const active = state.equippedTool === t.id || (t.id === 'ladder' && state.ladderLoaded);
      html += `<button class="dock-slot ${active ? 'active' : ''}" data-tool="${t.id}">
        ${t.svg || ''}
        ${t.dot ? '<span class="dock-badge dot"></span>' : ''}
        ${t.badge ? `<span class="dock-badge">${t.badge}</span>` : ''}
      </button>`;
    });

    html += `<div class="dock-sep"></div>
      <button class="dock-meta" id="dockJournalBtn" aria-label="拾冬手账">
        ${ICONS.journal || ''}
        ${jProg.unseen > 0 ? '<span class="dock-badge dot red"></span>' : ''}
      </button>
      <button class="dock-meta" id="dockBagBtn" aria-label="背篓">
        ${ICONS.bag || ''}
        <span class="dock-badge">${state.bag.length}</span>
      </button>
      <div class="dock-meta coin" aria-label="铜钱">
        ${ICONS.coin || ''}
        <span class="dock-badge gold">${state.coins}</span>
      </div>`;

    dock.innerHTML = html;

    dock.querySelectorAll('.dock-slot').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        selectTool(btn.dataset.tool);
      });
    });
    const jBtn = document.getElementById('dockJournalBtn');
    if (jBtn) {
      jBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        Audio.ensure();
        if (NS.Journal) NS.Journal.toggle();
      });
    }
    const bagBtn = document.getElementById('dockBagBtn');
    if (bagBtn) {
      bagBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (state.bag.length === 0) showToast('背篓空空如也');
        else showToast(`背篓 (${state.bag.length})：${state.bag.map(b => b.name).join('、')}`);
      });
    }
  }

  // =========================================================================
  // 去表单化 · 爷爷暖炉木屋全手绘实景交易台面引擎（960 × 540 逻辑画布）
  // =========================================================================
  const CW = 960, CH = 540;

  // 交互热区常量
  const ZONES = {
    lantern:  { x: 108, y: 76, r: 38 },
    ladder:   { x: 158, y: 120, w: 72, h: 152 },
    stoveDog: { x: 20,  y: 230, w: 76, h: 48 },
    clueCard: { x: 538, y: 192, w: 66, h: 62 },
    clueBox:  { x: 204, y: 82,  w: 552, h: 372 },
    cluePrev: { x: 236, y: 406, r: 20 },
    clueNext: { x: 724, y: 406, r: 20 },
    clueClose:{ x: 734, y: 106, r: 18 },
    board:   { x: 38,  y: 294, w: 296, h: 220, cx: 186, cy: 404 },
    tray:    { x: 356, y: 294, w: 386, h: 220 },
    abacus:  { x: 762, y: 298, w: 164, h: 92 },
    deal:    { x: 844, y: 454, r: 52 },
    shelfTabs: [
      { page: 0, label: '一·二阶', x: 644, y: 14, w: 136, h: 26 },
      { page: 1, label: '三·四阶', x: 788, y: 14, w: 136, h: 26 }
    ],
    shelf: [
      { slotIdx: 0, x: 648, y: 52,  w: 132, h: 94 },
      { slotIdx: 1, x: 790, y: 52,  w: 132, h: 94 },
      { slotIdx: 2, x: 648, y: 156, w: 132, h: 94 },
      { slotIdx: 3, x: 790, y: 156, w: 132, h: 94 }
    ]
  };

  // 木屋动态动画状态
  const scene = {
    rafId: 0,
    lastTs: 0,
    t: 0,
    snow: Array.from({ length: 28 }, () => ({
      x: 255 + Math.random() * 350,
      y: 42 + Math.random() * 218,
      r: 1.5 + Math.random() * 2.2,
      vx: -12 - Math.random() * 14,
      vy: 24 + Math.random() * 26
    })),
    particles: [],
    // 访客表情与动作
    visitorMood: 'idle', // 'idle' | 'excited' | 'haggle_ok' | 'haggle_no' | 'sold'
    visitorMoodTimer: 0,
    visitorBounce: 0,
    // 案板交互刷拭状态
    polishProgress: 0,
    brushing: false,
    shelfPage: 0,
    clueOpen: false,
    clueIdx: 0,
    dogHappyTimer: 0,
    brushX: 186, brushY: 404,
    lastBrushX: 186, lastBrushY: 404,
    brushSoundCd: 0,
    boardSealPop: 0,
    // 算盘/成交印/梯子/入夜过渡动画
    abacusAnim: 0,
    dealStampPop: 0,
    ladderPop: 0,
    restFade: 0,
    restPhase: 'idle', // 'idle' | 'out' | 'in'
    hoverZone: '',
    // 从底部背篓拖入画布的拖拽状态
    dragUid: null,
    dragX: 0, dragY: 0,
    dragOverCanvas: false
  };

  function spawnCabinParticle(x, y, vx, vy, r, col, life, shape = 'circle', gravity = 240) {
    scene.particles.push({ x, y, vx, vy, r, col, age: 0, life, shape, gravity });
  }

  function setVisitorMood(mood, dur = 1.6) {
    scene.visitorMood = mood;
    scene.visitorMoodTimer = dur;
    scene.visitorBounce = 1.0;
  }

  // 在 Canvas 上手绘任意山货/货品卡通小图（零外部贴图、清晰可爱）
  function drawItemGraphic(ctx, iconType, x, y, s = 1.0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (iconType === 'ginseng') {
      ctx.strokeStyle = INK; ctx.lineWidth = 4.2;
      ctx.beginPath(); ctx.moveTo(-2, 4); ctx.lineTo(-10, 14); ctx.moveTo(3, 4); ctx.lineTo(10, 14); ctx.stroke();
      ctx.strokeStyle = '#ebd09a'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(-2, 4); ctx.lineTo(-10, 14); ctx.moveTo(3, 4); ctx.lineTo(10, 14); ctx.stroke();
      ctx.fillStyle = '#e8c483'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(0, 1, 8.5, 11.5, 0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#477f4d'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(0, -18); ctx.stroke();
      ctx.fillStyle = '#e54538'; ctx.strokeStyle = INK; ctx.lineWidth = 1.4;
      [[-3, -18], [3, -18], [0, -21]].forEach(([bx, by]) => { ctx.beginPath(); ctx.arc(bx, by, 2.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); });
      ctx.strokeStyle = '#d9382e'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.ellipse(0, -8, 5.5, 2.2, 0, 0, Math.PI * 2); ctx.stroke();
    } else if (iconType === 'chaga') {
      ctx.fillStyle = '#47342e'; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.ellipse(0, 2, 16, 12, -0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#d8883b';
      ctx.beginPath(); ctx.ellipse(1, 2, 8.5, 5.5, -0.1, 0, Math.PI * 2); ctx.fill();
    } else if (iconType === 'pinecone') {
      ctx.fillStyle = '#9c5936'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(0, 2, 10, 13, 0.12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#5e3119'; ctx.lineWidth = 1.8;
      [-3, 3, 9].forEach(yy => { ctx.beginPath(); ctx.moveTo(-7, yy); ctx.quadraticCurveTo(0, yy + 3, 7, yy); ctx.stroke(); });
      ctx.fillStyle = '#fffdf8'; ctx.beginPath(); ctx.ellipse(-1, -8, 7, 3.5, 0, 0, Math.PI * 2); ctx.fill();
    } else if (iconType === 'jade') {
      ctx.fillStyle = '#55a689'; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(14, -5); ctx.lineTo(10, 13); ctx.lineTo(-10, 13); ctx.lineTo(-14, -4); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#a3ebd0';
      ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(8, -3); ctx.lineTo(0, 4); ctx.lineTo(-8, -3); ctx.closePath(); ctx.fill();
    } else if (iconType === 'obsidian') {
      ctx.fillStyle = '#333a4c'; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(-1, -16); ctx.lineTo(14, -6); ctx.lineTo(11, 13); ctx.lineTo(-11, 14); ctx.lineTo(-14, -3); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#9ec6ee'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(-5, -7); ctx.lineTo(3, -10); ctx.lineTo(1, 4); ctx.stroke();
    } else if (iconType === 'fish') {
      ctx.fillStyle = '#7ec2e0'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(2, 0, 15, 7.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#5d9fc2';
      ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(-20, -7); ctx.lineTo(-18, 0); ctx.lineTo(-20, 7); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#2d221c'; ctx.beginPath(); ctx.arc(10, -1.5, 1.8, 0, Math.PI * 2); ctx.fill();
    } else if (iconType === 'honey') {
      ctx.fillStyle = '#eda134'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(0, 2, 12, 14, 0.06, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffe078';
      [[-3, -3], [4, -1], [-1, 6], [4, 7]].forEach(([ox, oy]) => { ctx.beginPath(); ctx.arc(ox, oy, 2.5, 0, Math.PI * 2); ctx.fill(); });
    } else if (iconType === 'antler') {
      ctx.strokeStyle = INK; ctx.lineWidth = 7.0;
      ctx.beginPath(); ctx.moveTo(-16, 8); ctx.quadraticCurveTo(-2, 1, 16, -4); ctx.moveTo(-4, 3); ctx.lineTo(-12, -13); ctx.moveTo(6, -1); ctx.lineTo(14, -15); ctx.stroke();
      ctx.strokeStyle = '#f2e5cd'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(-16, 8); ctx.quadraticCurveTo(-2, 1, 16, -4); ctx.moveTo(-4, 3); ctx.lineTo(-12, -13); ctx.moveTo(6, -1); ctx.lineTo(14, -15); ctx.stroke();
    } else if (iconType === 'antique') {
      ctx.strokeStyle = INK; ctx.lineWidth = 5.6;
      ctx.beginPath(); ctx.moveTo(-16, 9); ctx.lineTo(10, -6); ctx.stroke();
      ctx.strokeStyle = '#7d4f32'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(-16, 9); ctx.lineTo(10, -6); ctx.stroke();
      ctx.fillStyle = '#e5a742'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(12, -7, 7, 5, -0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (iconType === 'sulfur') {
      ctx.fillStyle = '#f3d249'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(-10, 12); ctx.lineTo(-12, -3); ctx.lineTo(-5, -14); ctx.lineTo(2, -5); ctx.lineTo(0, 12); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffe878';
      ctx.beginPath(); ctx.moveTo(-1, 12); ctx.lineTo(1, -6); ctx.lineTo(8, -16); ctx.lineTo(13, -4); ctx.lineTo(9, 12); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (iconType === 'wood') {
      ctx.fillStyle = '#a86d42'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.roundRect(-15, -7, 30, 14, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ebd0a4'; ctx.beginPath(); ctx.ellipse(11, 0, 4, 6.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (iconType === 'dog') {
      ctx.fillStyle = '#e5a657'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(0, 2, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#c9843b';
      ctx.beginPath(); ctx.moveTo(-9, -3); ctx.lineTo(-14, -12); ctx.lineTo(-4, -7); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(9, -3); ctx.lineTo(14, -12); ctx.lineTo(4, -7); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(-4, 0, 1.8, 0, Math.PI * 2); ctx.arc(4, 0, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, 5, 3, 2, 0, 0, Math.PI * 2); ctx.fill();
    } else if (iconType === 'tea') {
      ctx.fillStyle = '#d97538'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.roundRect(-11, -6, 20, 18, 6); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(9, 3, 6, -1.2, 1.2); ctx.stroke();
      ctx.strokeStyle = '#fff5de'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(-5, -10); ctx.quadraticCurveTo(-7, -15, -3, -18); ctx.moveTo(3, -10); ctx.quadraticCurveTo(1, -15, 5, -18); ctx.stroke();
    } else if (iconType === 'crampons') {
      ctx.fillStyle = '#704a36'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-14, 5); ctx.quadraticCurveTo(-8, -8, 12, -2); ctx.lineTo(14, 6); ctx.lineTo(-14, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#dce6f2'; ctx.lineWidth = 2.6;
      [-9, -1, 7].forEach(ox => { ctx.beginPath(); ctx.moveTo(ox, 6); ctx.lineTo(ox + 1, 13); ctx.stroke(); });
    } else if (iconType === 'pouch') {
      ctx.fillStyle = '#b86b43'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.roundRect(-12, -4, 24, 18, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#d98c5f'; ctx.beginPath(); ctx.moveTo(-9, -4); ctx.lineTo(-11, -12); ctx.lineTo(11, -12); ctx.lineTo(9, -4); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#e4483a'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(-11, -2); ctx.lineTo(11, -2); ctx.stroke();
    } else if (iconType === 'windLantern') {
      // 防风铜马灯（暖金光晕 + 铜帽 + 透光玻璃灯罩）
      const lg = ctx.createRadialGradient(0, 2, 2, 0, 2, 18);
      lg.addColorStop(0, 'rgba(255, 232, 138, 0.85)'); lg.addColorStop(1, 'rgba(255, 212, 92, 0)');
      ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(0, 2, 18, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(0, -12, 5.5, Math.PI, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#d4943e';
      ctx.beginPath(); ctx.moveTo(-10, -7); ctx.lineTo(10, -7); ctx.lineTo(7, -12); ctx.lineTo(-7, -12); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff1a8';
      ctx.beginPath(); ctx.roundRect(-8, -7, 16, 17, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffd048'; ctx.beginPath(); ctx.ellipse(0, 2, 3.8, 5.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#b4742a';
      ctx.beginPath(); ctx.roundRect(-10, 9, 20, 5, 2.5); ctx.fill(); ctx.stroke();
    } else if (iconType === 'ironSled') {
      // 铁木重雪橇（玄铁翘刃 + 暖木雪橇架）
      ctx.strokeStyle = '#9ec4df'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-15, 10); ctx.lineTo(10, 10); ctx.quadraticCurveTo(16, 10, 16, 2); ctx.stroke();
      ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(-15, 11.5); ctx.lineTo(10, 11.5); ctx.quadraticCurveTo(17, 11.5, 17, 2); ctx.stroke();
      ctx.fillStyle = '#a8673a';
      ctx.beginPath(); ctx.roundRect(-14, -1, 24, 6, 2.5); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-9, 5); ctx.lineTo(-9, 10); ctx.moveTo(5, 5); ctx.lineTo(5, 10); ctx.stroke();
      ctx.fillStyle = '#d84f3c';
      ctx.beginPath(); ctx.roundRect(-11, -9, 14, 8, 3); ctx.fill(); ctx.stroke();
    } else if (iconType === 'furCoat') {
      // 貂皮暖大氅（深靛袄身 + 暖奶油厚毛领与镶边）
      ctx.fillStyle = '#3b4e6e'; ctx.strokeStyle = INK; ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(-7, -11); ctx.lineTo(7, -11); ctx.lineTo(15, 11); ctx.lineTo(-15, 11);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f6e8d2';
      ctx.beginPath(); ctx.ellipse(0, -10, 10, 5.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillRect(-13, 7, 26, 4.5);
      ctx.strokeStyle = '#d94d3a'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(0, 9); ctx.stroke();
    } else if (iconType === 'compass') {
      // 老山客铜罗盘（古铜盘面 + 朱红指针）
      ctx.fillStyle = '#d49a44'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(0, 1, 13.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fbf2dc';
      ctx.beginPath(); ctx.arc(0, 1, 9.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#d94538';
      ctx.beginPath(); ctx.moveTo(0, -6.5); ctx.lineTo(3.2, 1); ctx.lineTo(-3.2, 1); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3c5472';
      ctx.beginPath(); ctx.moveTo(0, 8.5); ctx.lineTo(3.2, 1); ctx.lineTo(-3.2, 1); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f4c556'; ctx.beginPath(); ctx.arc(0, 1, 2.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }


  // =========================================================================
  // v3.2 雪夜访客「无字手绘寻宝线索图」（纯绘本图形三格推理，零文字说教！）
  // =========================================================================
  const CLUE_SKETCHES = [
    {
      id: 'rainbowJade',
      zone: '②',
      visitorId: 'stoneCollector',
      p1: 'sun', p2: 'waterfallRainbow', p3: 'jade',
      checkDone: () => !!(NS.Journal && NS.Journal.hasRareItem('rainbow_songhua_jade'))
    },
    {
      id: 'nightMoss',
      zone: '①',
      visitorId: 'herbDealer',
      p1: 'moon', p2: 'nightLanternPine', p3: 'ginseng',
      checkDone: () => !!(NS.Journal && (NS.Journal.hasRareItem('night_crystal_moss') || NS.Journal.hasRareItem('night_cinnabar_berry')))
    },
    {
      id: 'iceCave',
      zone: '②',
      visitorId: 'stoneCollector',
      p1: 'finch', p2: 'iceCaveStrike', p3: 'jade',
      checkDone: () => !!(NS.Ecology && NS.Ecology.isUnlocked('lakeIceCave'))
    },
    {
      id: 'snowHare',
      zone: '①',
      visitorId: 'herbDealer',
      p1: 'hare', p2: 'hareTracks', p3: 'ginseng',
      checkDone: () => !!(NS.Journal && NS.Journal.hasRecord('ginseng') && NS.Journal.hasRecord('pinecone'))
    },
    {
      id: 'nightStarFish',
      zone: '②',
      visitorId: 'peddler',
      p1: 'moon', p2: 'nightLakeFish', p3: 'fish',
      checkDone: () => !!(NS.Journal && NS.Journal.hasRareItem('night_starlight_fish'))
    },
    {
      id: 'summitCrystal',
      zone: '④',
      visitorId: 'peddler',
      p1: 'moon', p2: 'summitWindLantern', p3: 'obsidian',
      checkDone: () => !!(NS.Journal && NS.Journal.hasRareItem('tianchi_star_crystal'))
    }
  ];

  function getTodayClueIndex() {
    const v = currentVisitor();
    // 优先展示今日访客关联且尚未完成的线索，其次按天轮换
    for (let i = 0; i < CLUE_SKETCHES.length; i++) {
      const idx = (i + state.day - 1) % CLUE_SKETCHES.length;
      if (CLUE_SKETCHES[idx].visitorId === v.id && !CLUE_SKETCHES[idx].checkDone()) return idx;
    }
    for (let i = 0; i < CLUE_SKETCHES.length; i++) {
      const idx = (i + state.day - 1) % CLUE_SKETCHES.length;
      if (!CLUE_SKETCHES[idx].checkDone()) return idx;
    }
    return (state.day - 1) % CLUE_SKETCHES.length;
  }

  // 绘制纯手绘线索图形单元（零文字！）
  function drawClueGlyph(ctx, glyph, cx, cy, t) {
    ctx.save();
    ctx.translate(cx, cy);
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
    if (glyph === 'sun') {
      ctx.fillStyle = '#f5b842'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#d88228'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + t * 0.25;
        ctx.beginPath(); ctx.moveTo(Math.cos(a) * 22, Math.sin(a) * 22); ctx.lineTo(Math.cos(a) * 30, Math.sin(a) * 30); ctx.stroke();
      }
    } else if (glyph === 'moon') {
      ctx.fillStyle = '#263a66'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(0, 0, 32, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffdf78';
      ctx.beginPath(); ctx.arc(-4, -2, 16, 0.4, Math.PI * 2 - 0.4); ctx.fill();
      ctx.fillStyle = '#263a66';
      ctx.beginPath(); ctx.arc(4, -5, 13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff9e0';
      [[14, -14, 2.4], [18, 4, 2.0], [-18, 12, 1.8]].forEach(([sx, sy, sr]) => {
        ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
      });
    } else if (glyph === 'hare') {
      ctx.fillStyle = '#fffdf9'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.ellipse(-4, 8, 16, 11, -0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(10, -2, 9.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(7, -17, 3.6, 10, -0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(13, -16, 3.6, 10, 0.14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(13, -3, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e88b86'; ctx.beginPath(); ctx.arc(18, -1, 1.6, 0, Math.PI * 2); ctx.fill();
    } else if (glyph === 'finch') {
      ctx.fillStyle = '#5a7392'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.ellipse(0, 2, 16, 12, -0.15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff8ea';
      ctx.beginPath(); ctx.ellipse(2, 6, 12, 7, -0.1, 0, Math.PI); ctx.fill();
      ctx.fillStyle = '#485d78';
      ctx.beginPath(); ctx.moveTo(-4, 0); ctx.quadraticCurveTo(-12, -18, 8, -12); ctx.lineTo(6, 2); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#eb9b38';
      ctx.beginPath(); ctx.moveTo(15, -2); ctx.lineTo(24, 1); ctx.lineTo(15, 4); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(9, -2, 2.0, 0, Math.PI * 2); ctx.fill();
    } else if (glyph === 'waterfallRainbow') {
      // 瀑布 + 七彩虹弧 + 东畔黑岩
      ctx.fillStyle = '#48b2dc'; ctx.strokeStyle = '#2d688a'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.roundRect(-28, -26, 20, 42, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fffef9'; ctx.fillRect(-21, -22, 5, 32);
      ctx.fillStyle = '#2f88b8'; ctx.beginPath(); ctx.ellipse(-18, 18, 18, 7, 0, 0, Math.PI * 2); ctx.fill();
      const cols = ['#ef6c5b', '#f4b844', '#66cb88', '#5cc2ee'];
      cols.forEach((c, ci) => {
        ctx.strokeStyle = c; ctx.lineWidth = 3.0;
        ctx.beginPath(); ctx.moveTo(-10, -8 + ci * 3); ctx.quadraticCurveTo(8, -28 + ci * 3, 22, 12); ctx.stroke();
      });
      ctx.fillStyle = '#485366'; ctx.strokeStyle = INK; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(10, 22); ctx.lineTo(18, 6); ctx.lineTo(30, 10); ctx.lineTo(34, 22); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (glyph === 'nightLanternPine') {
      // 雪夜红松 + 暖金提灯
      ctx.fillStyle = '#2e6858'; ctx.strokeStyle = INK; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(-16, -26); ctx.lineTo(0, 18); ctx.lineTo(-32, 18); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fffdf8'; ctx.beginPath(); ctx.moveTo(-16, -26); ctx.lineTo(-8, -8); ctx.lineTo(-24, -8); ctx.closePath(); ctx.fill();
      drawItemGraphic(ctx, 'windLantern', 18, 4, 1.05);
    } else if (glyph === 'iceCaveStrike') {
      // 冰封岩洞 + 索拨棍敲击火花
      ctx.fillStyle = '#3c4960'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(-24, 20); ctx.quadraticCurveTo(-22, -22, 0, -26); ctx.quadraticCurveTo(22, -22, 24, 20); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#88dcfb'; ctx.strokeStyle = '#32648a'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.roundRect(-14, -18, 28, 36, 6); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(-6, -12); ctx.lineTo(4, 0); ctx.lineTo(-4, 12); ctx.stroke();
      ctx.strokeStyle = '#7e4e2d'; ctx.lineWidth = 4.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(28, -22); ctx.lineTo(8, 2); ctx.stroke();
    } else if (glyph === 'hareTracks') {
      // Y 形雪兔梅花足迹链
      ctx.fillStyle = '#6f96c4';
      [[-24, 14], [-8, 4], [8, -6], [22, -16]].forEach(([tx, ty]) => {
        ctx.beginPath();
        ctx.ellipse(tx + 3, ty - 2, 3.2, 1.8, -0.4, 0, Math.PI * 2);
        ctx.ellipse(tx + 4, ty + 3, 3.2, 1.8, -0.4, 0, Math.PI * 2);
        ctx.ellipse(tx - 3, ty + 2, 2.2, 1.5, -0.4, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (glyph === 'nightLakeFish') {
      // 冻湖冰环 + 提灯星辉鱼影
      ctx.fillStyle = '#246696'; ctx.strokeStyle = '#7cd8f8'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.ellipse(-4, 6, 28, 16, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#92f2ff';
      ctx.beginPath(); ctx.ellipse(-4, 6, 11, 4.5, -0.2, 0, Math.PI * 2); ctx.fill();
      drawItemGraphic(ctx, 'windLantern', 22, -14, 0.85);
    } else if (glyph === 'summitWindLantern') {
      // 天池环崖 + 铜马灯星芒
      ctx.fillStyle = '#1e5898'; ctx.strokeStyle = '#5a82b2'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.ellipse(0, -10, 30, 12, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      drawItemGraphic(ctx, 'windLantern', 0, 12, 1.05);
    } else {
      // 成果珍宝 + 星芒微光
      const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 32 + pulse * 5);
      g.addColorStop(0, 'rgba(255, 224, 124, 0.72)'); g.addColorStop(1, 'rgba(255, 224, 124, 0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 32 + pulse * 5, 0, Math.PI * 2); ctx.fill();
      drawItemGraphic(ctx, glyph, 0, 2, 1.55);
    }
    ctx.restore();
  }

  // =========================================================================
  // v3.2 木屋实景成长摆件（收集图鉴与升级装备自动点亮爷爷的温暖木屋！）
  // =========================================================================
  function drawCabinCeilingAndWallKeepsakes(ctx, t) {
    const j = NS.Journal;
    const ms = getJournalBonuses();
    const has = (k) => !!(j && j.hasRecord && j.hasRecord(k));

    // 1) 房梁挂串：红松塔 & 风干老山参（清爽排布在灯笼左右两侧，绝不挡字！）
    if (has('pinecone')) {
      [[24, 4], [228, 4]].forEach(([bx, by], idx) => {
        const sw = Math.sin(t * 1.9 + idx * 1.6) * 2.5;
        ctx.save();
        ctx.strokeStyle = '#d44c3c'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + sw, by + 34); ctx.stroke();
        drawItemGraphic(ctx, 'pinecone', bx + sw, by + 22, 0.65);
        drawItemGraphic(ctx, 'pinecone', bx + sw * 1.2, by + 40, 0.72);
        ctx.restore();
      });
    }
    if (has('ginseng')) {
      const gx = 56, sw = Math.sin(t * 2.1 + 0.8) * 2.0;
      ctx.save();
      ctx.strokeStyle = '#df4538'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx + sw, 26); ctx.stroke();
      ctx.translate(gx + sw, 40);
      ctx.rotate(Math.PI);
      drawItemGraphic(ctx, 'ginseng', 0, 0, 0.80);
      ctx.restore();
    }

    // 2) 木梯上方墙面：威风梅花鹿角挂架（完全避开「歇至次日」文字，左右舒展！）
    if (has('antler')) {
      ctx.save();
      ctx.translate(184, 86);
      ctx.scale(0.88, 0.88);
      ctx.fillStyle = '#5c3824'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.ellipse(0, 0, 14, 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      [-1, 1].forEach(s => {
        ctx.strokeStyle = INK; ctx.lineWidth = 6.2; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s * 6, -2); ctx.quadraticCurveTo(s * 22, -10, s * 34, -26);
        ctx.moveTo(s * 18, -11); ctx.lineTo(s * 16, -24);
        ctx.moveTo(s * 26, -18); ctx.lineTo(s * 36, -16);
        ctx.stroke();
        ctx.strokeStyle = '#f2e2c4'; ctx.lineWidth = 3.0;
        ctx.stroke();
      });
      ctx.restore();
    }

    // 3) 左墙最西侧：已购「貂皮大氅」挂钩 + 「铁木雪橇」斜倚
    if (state.upgrades.furCoat) {
      ctx.save();
      ctx.translate(22, 114);
      ctx.fillStyle = '#3b4e6e'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-10, -24); ctx.lineTo(10, -24); ctx.lineTo(18, 26); ctx.lineTo(-18, 26);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f6e8d2';
      ctx.beginPath(); ctx.ellipse(0, -22, 12, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillRect(-16, 20, 32, 6);
      ctx.strokeStyle = '#d94d3a'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(0, 22); ctx.stroke();
      ctx.restore();
    }
    if (state.upgrades.ironSled) {
      ctx.save();
      ctx.translate(236, 266);
      ctx.rotate(-0.14);
      ctx.strokeStyle = '#9ec4df'; ctx.lineWidth = 4.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(-8, -74); ctx.quadraticCurveTo(-8, -88, 4, -92); ctx.stroke();
      ctx.fillStyle = '#a8673a'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.roundRect(-4, -70, 12, 68, 4); ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    // 4) 12 印「长白冬拾传奇」：木窗顶梁挂起朱砂金边迎冬锦旗与双红灯笼穗！
    if (ms.isLegend) {
      ctx.save();
      ctx.fillStyle = '#cf3f32'; ctx.strokeStyle = '#ffd878'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.roundRect(390, 4, 86, 24, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff5d8'; ctx.font = '800 12px "PingFang SC", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('冬拾传奇', 433, 20);
      [372, 494].forEach((lx, li) => {
        const sw = Math.sin(t * 2.8 + li) * 2.2;
        ctx.fillStyle = '#e54638'; ctx.strokeStyle = INK; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.ellipse(lx + sw, 18, 9, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#ffd268'; ctx.lineWidth = 2.0;
        ctx.beginPath(); ctx.moveTo(lx + sw, 25); ctx.lineTo(lx + sw * 1.4, 33); ctx.stroke();
      });
      ctx.restore();
    }
  }

  function drawCabinForegroundKeepsakes(ctx, t) {
    const j = NS.Journal;
    const has = (k) => !!(j && j.hasRecord && j.hasRecord(k));
    const hasStarCrystal = !!(j && j.hasRareItem && j.hasRareItem('tianchi_star_crystal'));

    // 1) 炉顶左侧：已购「防风铜马灯」点亮暖金光晕
    if (state.upgrades.windLantern) {
      const lx = 58, ly = 160;
      const g = ctx.createRadialGradient(lx, ly, 4, lx, ly, 44);
      g.addColorStop(0, 'rgba(255, 228, 128, 0.56)');
      g.addColorStop(1, 'rgba(255, 228, 128, 0)');
      ctx.save();
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(lx, ly, 44, 0, Math.PI * 2); ctx.fill();
      drawItemGraphic(ctx, 'windLantern', lx, ly, 0.92);
      ctx.restore();
    }

    // 2) 火炉前暖红格小毯上打盹的「大黄」（点击可抚摸摇尾汪一声！）
    if (state.upgrades.dogOwned) {
      const dx = 58, dy = 266;
      const breath = Math.sin(t * 3.0) * 1.5;
      const happy = scene.dogHappyTimer > 0;
      const wag = Math.sin(t * (happy ? 22 : 4.2)) * (happy ? 7 : 2.4);
      ctx.save();
      // 暖红毛毯
      ctx.fillStyle = '#c84b3c'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.ellipse(dx, dy + 6, 36, 11, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // 蜷曲打盹的大黄身躯
      ctx.fillStyle = '#e5a657';
      ctx.beginPath(); ctx.ellipse(dx - 2, dy - 1 - breath * 0.4, 24, 13 + breath * 0.4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // 翘起摇摆的小尾巴
      ctx.strokeStyle = INK; ctx.lineWidth = 6.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(dx - 22, dy - 4); ctx.quadraticCurveTo(dx - 32, dy - 16 + wag * 0.4, dx - 26 + wag * 0.5, dy - 20); ctx.stroke();
      ctx.strokeStyle = '#e5a657'; ctx.lineWidth = 3.2; ctx.stroke();
      // 趴着的小脑袋与双耳
      const headLift = happy ? -6 : 0;
      ctx.fillStyle = '#eab162'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(dx + 16, dy - 4 + headLift, 11.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#c9843b';
      ctx.beginPath(); ctx.moveTo(dx + 9, dy - 12 + headLift); ctx.lineTo(dx + 5, dy - 20 + headLift); ctx.lineTo(dx + 14, dy - 15 + headLift); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(dx + 22, dy - 12 + headLift); ctx.lineTo(dx + 27, dy - 20 + headLift); ctx.lineTo(dx + 18, dy - 15 + headLift); ctx.closePath(); ctx.fill(); ctx.stroke();
      // 表情：平时弯月睡眼，被抚摸时亮眼笑开！
      ctx.strokeStyle = INK; ctx.lineWidth = 2.0;
      if (happy) {
        ctx.fillStyle = INK;
        ctx.beginPath(); ctx.arc(dx + 13, dy - 5 + headLift, 1.8, 0, Math.PI * 2); ctx.arc(dx + 21, dy - 5 + headLift, 1.8, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(dx + 13, dy - 4 + headLift, 3.0, 0.1 * Math.PI, 0.9 * Math.PI);
        ctx.moveTo(dx + 18, dy - 4 + headLift);
        ctx.arc(dx + 21, dy - 4 + headLift, 3.0, 0.1 * Math.PI, 0.9 * Math.PI);
        ctx.stroke();
      }
      ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(dx + 17, dy - 1 + headLift, 2.5, 1.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // 3) 窗台珍宝实景陈列（左侧玉石/蜂蜜/铜烟锅，右侧黑曜晶簇）
    if (has('jade')) {
      const jx = 278, jy = 250;
      if (hasStarCrystal) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 4.0);
        const sg = ctx.createRadialGradient(jx, jy, 2, jx, jy, 26 + pulse * 6);
        sg.addColorStop(0, 'rgba(154, 248, 255, 0.80)'); sg.addColorStop(1, 'rgba(154, 248, 255, 0)');
        ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(jx, jy, 26 + pulse * 6, 0, Math.PI * 2); ctx.fill();
      }
      drawItemGraphic(ctx, 'jade', jx, jy, 0.82);
    }
    if (has('honey')) {
      drawItemGraphic(ctx, 'honey', 314, 250, 0.78);
    }
    if (has('antique')) {
      drawItemGraphic(ctx, 'antique', 350, 252, 0.78);
    }
    if (has('obsidian')) {
      drawItemGraphic(ctx, 'obsidian', 506, 250, 0.80);
    }
    // 镇山终极孤品「天池冰魄雪莲」窗台琉璃雪莲盏！
    if (j && j.hasRareItem && j.hasRareItem('tianchi_snow_lotus')) {
      const lx = 468, ly = 248;
      const pulse = 0.5 + 0.5 * Math.sin(t * 3.4);
      ctx.save();
      const lg = ctx.createRadialGradient(lx, ly - 4, 2, lx, ly - 4, 26 + pulse * 6);
      lg.addColorStop(0, 'rgba(136, 252, 232, 0.82)');
      lg.addColorStop(0.55, 'rgba(118, 224, 255, 0.34)');
      lg.addColorStop(1, 'rgba(118, 224, 255, 0)');
      ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lx, ly - 4, 26 + pulse * 6, 0, Math.PI * 2); ctx.fill();
      ctx.translate(lx, ly);
      // 多瓣冰晶琉璃雪莲花
      [-0.55, 0.55, -0.25, 0.25, 0].forEach((rot, pi) => {
        ctx.save(); ctx.rotate(rot);
        ctx.fillStyle = pi === 4 ? '#f4ffff' : (pi >= 2 ? '#aef8ff' : '#72dcf6');
        ctx.strokeStyle = '#2c5c78'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.ellipse(0, -7, 4.2, 9.0, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.restore();
      });
      ctx.fillStyle = '#ffe988';
      ctx.beginPath(); ctx.arc(0, -6, 2.8, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // 4) 窗台右下角：雪夜访客留下的「无字手绘寻宝线索笺」（可点击展开大图！）
    const cc = ZONES.clueCard;
    const hovered = scene.hoverZone === 'clueCard';
    const curClue = CLUE_SKETCHES[getTodayClueIndex()];
    const clueDone = curClue && curClue.checkDone();
    ctx.save();
    ctx.translate(cc.x + cc.w * 0.5, cc.y + cc.h * 0.5 + (hovered ? -3 : 0));
    ctx.rotate(-0.08 + (hovered ? 0.04 : 0));
    if (hovered) {
      ctx.fillStyle = 'rgba(255, 224, 134, 0.34)';
      ctx.beginPath(); ctx.roundRect(-36, -34, 72, 68, 10); ctx.fill();
    }
    // 羊皮纸卡片 + 折角
    ctx.fillStyle = '#fbf0d4'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.roundRect(-29, -27, 58, 54, 6); ctx.fill(); ctx.stroke();
    // 顶部朱砂图钉
    ctx.fillStyle = '#d94538'; ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(0, -21, 5.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // 卡面微缩山峰 + 星芒草图符号
    ctx.strokeStyle = '#7c5c42'; ctx.lineWidth = 1.8; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(-18, 14); ctx.lineTo(-6, -4); ctx.lineTo(4, 8); ctx.lineTo(14, -2); ctx.lineTo(20, 14); ctx.stroke();
    ctx.fillStyle = clueDone ? '#4da26c' : '#e69838';
    ctx.beginPath(); ctx.arc(10, -10, 4.5, 0, Math.PI * 2); ctx.fill();
    // 底部极简区号圆印（①/②/④）
    ctx.fillStyle = '#5c3926'; ctx.font = '800 10.5px "PingFang SC", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(curClue ? curClue.zone + ' 线索' : '线索', 0, 23);
    ctx.restore();
  }

  // 展开后的「无字手绘羊皮卷寻宝线索图」（纯 Canvas 2D 三格图画推理！）
  function drawClueOverlay(ctx, t) {
    if (!scene.clueOpen) return;
    const clue = CLUE_SKETCHES[scene.clueIdx] || CLUE_SKETCHES[0];
    const done = clue.checkDone();
    const bx = ZONES.clueBox.x, by = ZONES.clueBox.y, bw = ZONES.clueBox.w, bh = ZONES.clueBox.h;

    ctx.save();
    // 柔和暖暗背景幕
    ctx.fillStyle = 'rgba(24, 16, 14, 0.58)';
    ctx.fillRect(0, 0, CW, CH);

    // 手绘暖黄羊皮卷轴卡片
    ctx.fillStyle = '#f8ecd0'; ctx.strokeStyle = INK; ctx.lineWidth = 4.0;
    ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 18); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(138, 98, 64, 0.35)'; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.roundRect(bx + 10, by + 10, bw - 20, bh - 20, 12); ctx.stroke();

    // 顶部左侧：幕号朱砂圆印（仅一个符号，零长句子！）
    ctx.fillStyle = '#cf4436'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(bx + 42, by + 40, 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff5e2'; ctx.font = '900 16px "PingFang SC", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(clue.zone, bx + 42, by + 46);

    // 顶部中部：6 颗页码圆点（指示共 6 张手绘线索）
    for (let i = 0; i < CLUE_SKETCHES.length; i++) {
      const dx = bx + bw * 0.5 + (i - (CLUE_SKETCHES.length - 1) * 0.5) * 18;
      const isCur = i === scene.clueIdx;
      ctx.fillStyle = isCur ? '#cf4436' : (CLUE_SKETCHES[i].checkDone() ? '#5ba470' : '#c6ae8e');
      ctx.beginPath(); ctx.arc(dx, by + 40, isCur ? 5.2 : 3.6, 0, Math.PI * 2); ctx.fill();
    }

    // 右上角关闭圆钮
    const clz = ZONES.clueClose;
    ctx.fillStyle = '#7c4e32'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(clz.x, clz.y, clz.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#fff3dd'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(clz.x - 6, clz.y - 6); ctx.lineTo(clz.x + 6, clz.y + 6); ctx.moveTo(clz.x + 6, clz.y - 6); ctx.lineTo(clz.x - 6, clz.y + 6); ctx.stroke();

    // 三格无字手绘推理框（[条件/线索]  →  [地貌/互动]  →  [秘宝成果]）
    const panelY = by + 98, panelW = 136, panelH = 166;
    const xs = [bx + 36, bx + 208, bx + 380];
    const glyphs = [clue.p1, clue.p2, clue.p3];
    xs.forEach((px, pi) => {
      ctx.fillStyle = pi === 2 ? '#fff6de' : '#f1e1be';
      ctx.strokeStyle = pi === 2 ? '#d48636' : '#9c7c58';
      ctx.lineWidth = pi === 2 ? 2.8 : 2.2;
      ctx.beginPath(); ctx.roundRect(px, panelY, panelW, panelH, 14); ctx.fill(); ctx.stroke();
      drawClueGlyph(ctx, glyphs[pi], px + panelW * 0.5, panelY + panelH * 0.5, t);
    });

    // 格间手绘墨笔箭头（+ / →）
    ctx.strokeStyle = '#6c4830'; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // 第 1 → 2 格：加号
    const a1x = bx + 190, ay = panelY + panelH * 0.5;
    ctx.beginPath(); ctx.moveTo(a1x - 8, ay); ctx.lineTo(a1x + 8, ay); ctx.moveTo(a1x, ay - 8); ctx.lineTo(a1x, ay + 8); ctx.stroke();
    // 第 2 → 3 格：箭头
    const a2x = bx + 362;
    ctx.beginPath(); ctx.moveTo(a2x - 10, ay); ctx.lineTo(a2x + 10, ay); ctx.lineTo(a2x + 3, ay - 7); ctx.moveTo(a2x + 10, ay); ctx.lineTo(a2x + 3, ay + 7); ctx.stroke();

    // 若已寻获该线索秘宝，斜盖朱砂「已寻」印章！
    if (done) {
      ctx.save();
      ctx.translate(xs[2] + panelW - 26, panelY + 26);
      ctx.rotate(0.22);
      ctx.fillStyle = '#cf4436'; ctx.strokeStyle = '#ffdfc4'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.roundRect(-24, -13, 48, 26, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff5e4'; ctx.font = '900 12.5px "PingFang SC", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('已寻', 0, 5);
      ctx.restore();
    }

    // 左右翻页圆钮（纯图标，零文字）
    [
      { z: ZONES.cluePrev, dir: -1 },
      { z: ZONES.clueNext, dir: 1 }
    ].forEach(({ z, dir }) => {
      ctx.fillStyle = '#e5cfa6'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(z.x + dir * -4, z.y - 7);
      ctx.lineTo(z.x + dir * 5, z.y);
      ctx.lineTo(z.x + dir * -4, z.y + 7);
      ctx.stroke();
    });
    ctx.restore();
  }

  function drawCabinScene(ctx, dt) {
    const t = scene.t;
    const visitor = currentVisitor();

    // 1. 暖松木屋木墙背景 + 炉火柔光漫反射
    const wallG = ctx.createLinearGradient(0, 0, 0, 290);
    wallG.addColorStop(0, '#6c4732');
    wallG.addColorStop(0.55, '#82573d');
    wallG.addColorStop(1, '#5e3c29');
    ctx.fillStyle = wallG;
    ctx.fillRect(0, 0, CW, 286);

    // 横排圆木墙缝
    ctx.strokeStyle = 'rgba(46, 26, 18, 0.36)'; ctx.lineWidth = 3;
    for (let y = 34; y < 280; y += 36) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(CW, y); ctx.stroke();
    }

    // 左侧火炉摇曳暖橙光晕
    const flicker = 0.85 + Math.sin(t * 9.5) * 0.08 + Math.sin(t * 17.3) * 0.05;
    const fireGlow = ctx.createRadialGradient(96, 225, 16, 110, 210, 270);
    fireGlow.addColorStop(0, `rgba(255, 178, 76, ${0.42 * flicker})`);
    fireGlow.addColorStop(0.55, `rgba(255, 134, 54, ${0.16 * flicker})`);
    fireGlow.addColorStop(1, 'rgba(255, 134, 54, 0)');
    ctx.fillStyle = fireGlow;
    ctx.fillRect(0, 0, 420, 320);

    // 2. 左上角：猫冬歇息月牙灯笼（点击歇至次日！）
    const lan = ZONES.lantern;
    const sway = Math.sin(t * 2.2) * 3.5;
    ctx.save();
    ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(lan.x, 0); ctx.lineTo(lan.x + sway, lan.y - 26); ctx.stroke();
    const lg = ctx.createRadialGradient(lan.x + sway, lan.y, 4, lan.x + sway, lan.y, 52);
    lg.addColorStop(0, 'rgba(255, 228, 132, 0.65)'); lg.addColorStop(1, 'rgba(255, 228, 132, 0)');
    ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lan.x + sway, lan.y, 52, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = scene.hoverZone === 'lantern' ? '#ffdd7a' : '#f2b850';
    ctx.strokeStyle = INK; ctx.lineWidth = 3.0;
    ctx.beginPath(); ctx.arc(lan.x + sway, lan.y, 26, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // 弯月符号（直观无歧义表示入夜猫冬歇息！）
    ctx.fillStyle = '#4a3248';
    ctx.beginPath(); ctx.arc(lan.x + sway + 2, lan.y, 12, 0.4, Math.PI * 2 - 0.4); ctx.fill();
    ctx.fillStyle = scene.hoverZone === 'lantern' ? '#ffdd7a' : '#f2b850';
    ctx.beginPath(); ctx.arc(lan.x + sway + 8, lan.y - 2, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff5dc'; ctx.font = '700 11.5px "PingFang SC", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('歇至次日', lan.x + sway, lan.y + 42);
    ctx.restore();

    // 2.5 木屋梁顶与墙壁实景成长摆件（松塔串、干参束、梅花鹿角、貂皮大氅、铁木雪橇、传奇锦旗）
    drawCabinCeilingAndWallKeepsakes(ctx, t);

    // 3. 左侧：爷爷铸铁火炉（手账达成 6 印「暖炉传薪」自动升级为镶铜旺炭铜炉！）
    const isCopperStove = getJournalBonuses().copperStove;
    ctx.save();
    // 烟囱管
    ctx.fillStyle = isCopperStove ? '#7c4c2f' : '#453e46'; ctx.strokeStyle = INK; ctx.lineWidth = 3.2;
    ctx.fillRect(62, 132, 26, 46); ctx.strokeRect(62, 132, 26, 46);
    // 炉体
    ctx.fillStyle = isCopperStove ? '#693c28' : '#3b353e';
    ctx.beginPath(); ctx.roundRect(38, 174, 106, 106, 12); ctx.fill(); ctx.stroke();
    if (isCopperStove) {
      // 镶暖金铜饰边与炉顶铜环
      ctx.strokeStyle = '#e8b054'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.roundRect(43, 179, 96, 96, 9); ctx.stroke();
    }
    // 透出跳动橘红火光的炉门格栅
    ctx.fillStyle = isCopperStove ? '#ffad3b' : '#ff9838';
    ctx.strokeStyle = isCopperStove ? '#f2c15c' : INK;
    ctx.beginPath(); ctx.roundRect(56, 206, 68, 46, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffe57a';
    const fh = 16 + Math.sin(t * 14) * 5;
    ctx.beginPath(); ctx.moveTo(68, 250); ctx.quadraticCurveTo(88, 246 - fh, 92, 250); ctx.quadraticCurveTo(104, 244 - fh * 0.8, 114, 250); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#3b261d'; ctx.lineWidth = 2.6;
    [72, 90, 108].forEach(gx => { ctx.beginPath(); ctx.moveTo(gx, 208); ctx.lineTo(gx, 250); ctx.stroke(); });
    // 炉顶热铜壶
    ctx.fillStyle = '#d18042'; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.ellipse(106, 166, 20, 14, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 250, 236, 0.72)'; ctx.lineWidth = 2.4;
    for (let k = 0; k < 2; k++) {
      const sy = ((t * 18 + k * 14) % 24);
      ctx.beginPath(); ctx.arc(106 + Math.sin(t * 3 + k) * 5, 146 - sy, 4 + sy * 0.14, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();

    // 4. 炉边靠墙：可点击切换绑梯/卸梯的「折叠木梯」
    const ld = ZONES.ladder;
    ctx.save();
    const lp = scene.ladderPop;
    ctx.translate(ld.x + ld.w * 0.5, ld.y + ld.h);
    ctx.rotate(state.ladderLoaded ? -0.05 : -0.18);
    ctx.scale(1 + lp * 0.08, 1 - lp * 0.06);
    if (state.ladderLoaded || scene.hoverZone === 'ladder') {
      ctx.fillStyle = state.ladderLoaded ? 'rgba(255, 212, 118, 0.25)' : 'rgba(255, 250, 236, 0.14)';
      ctx.beginPath(); ctx.roundRect(-30, -148, 60, 150, 12); ctx.fill();
    }
    ctx.lineCap = 'round';
    [-14, 14].forEach(ox => {
      ctx.strokeStyle = INK; ctx.lineWidth = 8.5; ctx.beginPath(); ctx.moveTo(ox, 0); ctx.lineTo(ox, -138); ctx.stroke();
      ctx.strokeStyle = '#c9874c'; ctx.lineWidth = 4.2; ctx.beginPath(); ctx.moveTo(ox, 0); ctx.lineTo(ox, -138); ctx.stroke();
    });
    for (let r = 1; r <= 5; r++) {
      const ry = -r * 24;
      ctx.strokeStyle = INK; ctx.lineWidth = 6.5; ctx.beginPath(); ctx.moveTo(-14, ry); ctx.lineTo(14, ry); ctx.stroke();
      ctx.strokeStyle = '#e0a466'; ctx.lineWidth = 3.0; ctx.beginPath(); ctx.moveTo(-14, ry); ctx.lineTo(14, ry); ctx.stroke();
    }
    // 绑梯红绳结标示
    if (state.ladderLoaded) {
      ctx.strokeStyle = '#e5483a'; ctx.lineWidth = 4.0;
      ctx.beginPath(); ctx.moveTo(-19, -70); ctx.lineTo(19, -62); ctx.stroke();
      ctx.fillStyle = '#e5483a'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(-24, -148, 48, 20, 9); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff8ea'; ctx.font = '700 10.5px "PingFang SC", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('已绑梯', 0, -134);
    } else {
      ctx.fillStyle = 'rgba(42, 30, 26, 0.72)'; ctx.strokeStyle = 'rgba(255,235,200,0.45)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.roundRect(-24, -148, 48, 20, 9); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f5e4ca'; ctx.font = '700 10.5px "PingFang SC", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('绑木梯', 0, -134);
    }
    ctx.restore();

    // 5. 中央雪夜大木窗 + 动态表情 Q 版访客！
    const wx = 252, wy = 36, ww = 362, wh = 228;
    ctx.save();
    ctx.beginPath(); ctx.roundRect(wx, wy, ww, wh, 12);
    const skyG = ctx.createLinearGradient(0, wy, 0, wy + wh);
    skyG.addColorStop(0, '#2a4168'); skyG.addColorStop(0.65, '#4c6f9c'); skyG.addColorStop(1, '#7195bf');
    ctx.fillStyle = skyG; ctx.fill();
    ctx.clip();

    // 远景冷蓝雪松剪影
    ctx.fillStyle = 'rgba(32, 54, 86, 0.55)';
    [[295, 240, 38, 84], [352, 245, 32, 70], [545, 242, 42, 92], [588, 248, 30, 66]].forEach(([tx, ty, tw, th]) => {
      ctx.beginPath(); ctx.moveTo(tx, ty - th); ctx.lineTo(tx + tw, ty); ctx.lineTo(tx - tw, ty); ctx.closePath(); ctx.fill();
    });

    // 窗外飘雪
    ctx.fillStyle = 'rgba(255, 253, 248, 0.78)';
    scene.snow.forEach(s => {
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    });

    // 动态 Q 版访客（呼吸、眨眼、惊喜、摇头、成交欢呼！）
    const vx = wx + ww * 0.50;
    const breath = Math.sin(t * 2.6) * 2.2;
    const bounce = Math.sin(scene.visitorBounce * Math.PI) * 9;
    const shakeX = scene.visitorMood === 'haggle_no' ? Math.sin(t * 28) * 6 * Math.min(1, scene.visitorMoodTimer) : 0;
    const vy = wy + 168 + breath - bounce;

    ctx.save();
    ctx.translate(vx + shakeX, vy);
    // 厚棉大衣
    ctx.fillStyle = visitor.coatColor; ctx.strokeStyle = INK; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.ellipse(0, 52, 58, 46, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // 红围巾
    ctx.fillStyle = '#d95340';
    ctx.beginPath(); ctx.ellipse(0, 18, 36, 13, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // 脸
    ctx.fillStyle = '#ffe0be';
    ctx.beginPath(); ctx.arc(0, -14, 32, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // 腮红
    ctx.fillStyle = 'rgba(242, 120, 108, 0.45)';
    ctx.beginPath(); ctx.ellipse(-16, -8, 6.5, 3.8, 0, 0, Math.PI * 2); ctx.ellipse(16, -8, 6.5, 3.8, 0, 0, Math.PI * 2); ctx.fill();

    // 眼睛（随心情变化：眨眼 / 开心笑眼 / 惊喜发亮 / 皱眉）
    const blink = (t % 3.8) > 3.66;
    ctx.strokeStyle = INK; ctx.fillStyle = INK; ctx.lineWidth = 2.8; ctx.lineCap = 'round';
    if (scene.visitorMood === 'sold' || scene.visitorMood === 'haggle_ok') {
      ctx.beginPath();
      ctx.arc(-11, -15, 5, Math.PI * 1.1, Math.PI * 1.9);
      ctx.moveTo(6, -15);
      ctx.arc(11, -15, 5, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    } else if (blink) {
      ctx.beginPath(); ctx.moveTo(-15, -16); ctx.lineTo(-7, -16); ctx.moveTo(7, -16); ctx.lineTo(15, -16); ctx.stroke();
    } else {
      const er = scene.visitorMood === 'excited' ? 4.2 : 3.2;
      ctx.beginPath(); ctx.arc(-11, -16, er, 0, Math.PI * 2); ctx.arc(11, -16, er, 0, Math.PI * 2); ctx.fill();
      if (scene.visitorMood === 'excited') {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(-12.2, -17.4, 1.5, 0, Math.PI * 2); ctx.arc(9.8, -17.4, 1.5, 0, Math.PI * 2); ctx.fill();
      }
      if (scene.visitorMood === 'haggle_no') {
        ctx.beginPath(); ctx.moveTo(-16, -24); ctx.lineTo(-6, -21); ctx.moveTo(16, -24); ctx.lineTo(6, -21); ctx.stroke();
      }
    }

    // 嘴巴表情
    ctx.strokeStyle = '#5c382e'; ctx.lineWidth = 2.6;
    ctx.beginPath();
    if (scene.visitorMood === 'sold' || scene.visitorMood === 'excited' || scene.visitorMood === 'haggle_ok') {
      ctx.moveTo(-8, -3); ctx.quadraticCurveTo(0, 6, 8, -3);
    } else if (scene.visitorMood === 'haggle_no' || state.visitorPatience <= 0) {
      ctx.moveTo(-7, 2); ctx.quadraticCurveTo(0, -3, 7, 2);
    } else {
      ctx.moveTo(-6, -2); ctx.quadraticCurveTo(0, 3, 6, -2);
    }
    ctx.stroke();

    if (visitor.beard) {
      ctx.fillStyle = '#eef2f6'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(0, 12, 18, 12, 0, 0, Math.PI); ctx.fill(); ctx.stroke();
    }

    // 冬帽
    ctx.fillStyle = visitor.hatColor; ctx.strokeStyle = INK; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.arc(0, -28, 33, Math.PI, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#faf3e4';
    ctx.beginPath(); ctx.roundRect(-35, -38, 70, 14, 6); ctx.fill(); ctx.stroke();

    // 开心招手小手套
    if (scene.visitorMood === 'sold' || scene.visitorMood === 'excited') {
      const wave = Math.sin(t * 14) * 8;
      ctx.fillStyle = '#d95340'; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(46, 12 + wave, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
    ctx.restore();

    // 木窗厚木框 + 窗台积雪
    ctx.strokeStyle = '#54321e'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.roundRect(wx, wy, ww, wh, 12); ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(wx - 4, wy - 4, ww + 8, wh + 8, 14); ctx.stroke();
    ctx.fillStyle = '#fffdf8';
    ctx.beginPath(); ctx.roundRect(wx + 8, wy + wh - 15, ww - 16, 11, 5); ctx.fill();

    // 窗台访客名牌 + 偏好实物图标徽章 + 3 颗议价耐心暖珠
    ctx.save();
    ctx.fillStyle = 'rgba(54, 34, 24, 0.88)'; ctx.strokeStyle = '#e5b878'; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.roundRect(wx + 12, wy + 10, 126, 28, 14); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff3db'; ctx.font = '700 12px "PingFang SC", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(visitor.name, wx + 75, wy + 28);

    // 右上角：偏好高收品类小木牌（纯手绘图形！）
    ctx.fillStyle = 'rgba(54, 34, 24, 0.86)'; ctx.strokeStyle = '#f2c15c'; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.roundRect(wx + ww - 118, wy + 10, 106, 30, 14); ctx.fill(); ctx.stroke();
    visitor.favIcons.forEach((ico, idx) => {
      drawItemGraphic(ctx, ico, wx + ww - 96 + idx * 30, wy + 25, 0.58);
    });

    // 左侧窗边议价耐心灯珠（常规 3 颗，手账 9 印「放山把头」增至 4 颗！）
    const maxPat = getMaxPatience();
    const beadGap = maxPat > 3 ? 20 : 24;
    for (let i = 0; i < maxPat; i++) {
      const py = wy + 60 + i * beadGap;
      const on = i < state.visitorPatience;
      ctx.fillStyle = on ? '#f5b342' : 'rgba(62, 52, 60, 0.65)';
      ctx.strokeStyle = INK; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.arc(wx + 24, py, 6.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();

    // 5.5 窗台珍宝摆件 + 炉顶防风马灯 + 炉前打盹大黄 + 右下角访客手绘线索卡
    drawCabinForegroundKeepsakes(ctx, t);

    // 6. 右上角：手绘四阶「山村小货架」（2 页 × 2×2 木格直点切换与购买）
    ctx.save();
    // 顶部双木牌页签（一·二阶 / 三·四阶）
    ZONES.shelfTabs.forEach(tb => {
      const active = scene.shelfPage === tb.page;
      const pageItems = MARKET_ITEMS.filter(m => m.page === tb.page);
      const hasAffordable = pageItems.some(m => m.once && !isMarketOwned(m.id) && state.coins >= m.price);
      ctx.fillStyle = active ? '#7c4e32' : '#4a2d1d';
      ctx.strokeStyle = active ? '#ffd88a' : INK;
      ctx.lineWidth = active ? 2.4 : 2.0;
      ctx.beginPath(); ctx.roundRect(tb.x, tb.y, tb.w, tb.h + 4, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = active ? '#fff6e0' : '#c8b29b';
      ctx.font = '800 11.5px "PingFang SC", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(tb.label, tb.x + tb.w * 0.5, tb.y + 17);
      if (!active && hasAffordable) {
        ctx.fillStyle = '#f2b844';
        ctx.beginPath(); ctx.arc(tb.x + tb.w - 14, tb.y + 12, 4.2, 0, Math.PI * 2); ctx.fill();
      }
    });

    ctx.fillStyle = '#5c3925'; ctx.strokeStyle = INK; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.roundRect(638, 40, 294, 222, 12); ctx.fill(); ctx.stroke();

    const curPageItems = MARKET_ITEMS.filter(m => m.page === scene.shelfPage);
    ZONES.shelf.forEach((slot, idx) => {
      const m = curPageItems[idx];
      if (!m) return;
      const owned = isMarketOwned(m.id);
      const canBuy = !owned && state.coins >= m.price;
      const hovered = scene.hoverZone === ('shelf_' + m.id);

      ctx.fillStyle = owned ? '#49423a' : (hovered && canBuy ? '#8c5d3f' : '#734a31');
      ctx.strokeStyle = hovered && canBuy ? '#ffd88a' : '#3d2418';
      ctx.lineWidth = hovered && canBuy ? 2.6 : 2.0;
      ctx.beginPath(); ctx.roundRect(slot.x, slot.y, slot.w, slot.h, 8); ctx.fill(); ctx.stroke();

      // 手绘货品实物
      drawItemGraphic(ctx, m.iconKey, slot.x + 34, slot.y + 46, 1.12);

      // 极简名称 + 价牌
      ctx.fillStyle = '#fff3dd'; ctx.font = '700 12.5px "PingFang SC", sans-serif'; ctx.textAlign = 'left';
      ctx.fillText(m.name, slot.x + 62, slot.y + 34);

      if (owned) {
        ctx.save();
        ctx.translate(slot.x + 92, slot.y + 64);
        ctx.rotate(-0.16);
        ctx.fillStyle = '#cf4436'; ctx.strokeStyle = '#ffdfc4'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.roundRect(-24, -12, 48, 24, 6); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff5e4'; ctx.font = '800 11.5px "PingFang SC", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('已收', 0, 4);
        ctx.restore();
      } else {
        ctx.fillStyle = canBuy ? '#ef9d42' : 'rgba(138, 122, 112, 0.55)';
        ctx.strokeStyle = INK; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.roundRect(slot.x + 62, slot.y + 52, 58, 24, 10); ctx.fill(); ctx.stroke();
        ctx.fillStyle = canBuy ? '#2b180a' : '#d6c8bc';
        ctx.font = '800 11.5px "PingFang SC", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(`${m.price}文`, slot.x + 91, slot.y + 68);
      }

      if (m.id === 'tea') {
        ctx.fillStyle = '#3f2820'; ctx.strokeStyle = '#ffd594'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(slot.x + 18, slot.y + 18, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff2d8'; ctx.font = '800 10.5px "PingFang SC", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(`×${state.teaCount}`, slot.x + 18, slot.y + 22);
      } else {
        // 极简阶位小印标（一阶/二阶/三阶/四阶）
        ctx.fillStyle = 'rgba(38, 22, 14, 0.62)';
        ctx.beginPath(); ctx.roundRect(slot.x + 6, slot.y + 6, 28, 15, 5); ctx.fill();
        ctx.fillStyle = '#f2d9a8'; ctx.font = '700 9.5px "PingFang SC", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(m.tier, slot.x + 20, slot.y + 17);
      }
    });
    ctx.restore();

    // 7. 前景实木大柜台桌面
    const deskG = ctx.createLinearGradient(0, 276, 0, CH);
    deskG.addColorStop(0, '#c78c56');
    deskG.addColorStop(0.18, '#b57845');
    deskG.addColorStop(1, '#8c5630');
    ctx.fillStyle = deskG;
    ctx.fillRect(0, 276, CW, CH - 276);
    ctx.fillStyle = '#4a2c1c';
    ctx.fillRect(0, 274, CW, 5);

    // 8. 左台面：手绘「木案板 · 拂霜打理台」
    const bd = ZONES.board;
    const boardItem = state.boardUid ? state.bag.find(b => b.uid === state.boardUid) : null;
    ctx.save();
    ctx.fillStyle = 'rgba(42, 22, 12, 0.30)';
    ctx.beginPath(); ctx.roundRect(bd.x + 6, bd.y + 8, bd.w, bd.h, 18); ctx.fill();

    const boardG = ctx.createLinearGradient(bd.x, bd.y, bd.x, bd.y + bd.h);
    boardG.addColorStop(0, '#ebd0a4'); boardG.addColorStop(1, '#d1a874');
    ctx.fillStyle = boardG;
    ctx.strokeStyle = (scene.dragOverCanvas && scene.dragX < 350) ? '#ffe082' : INK;
    ctx.lineWidth = (scene.dragOverCanvas && scene.dragX < 350) ? 4.2 : 3.2;
    ctx.beginPath(); ctx.roundRect(bd.x, bd.y, bd.w, bd.h, 16); ctx.fill(); ctx.stroke();

    // 案板内凹刀痕木纹
    ctx.strokeStyle = 'rgba(138, 92, 52, 0.35)'; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.roundRect(bd.x + 12, bd.y + 12, bd.w - 24, bd.h - 24, 10); ctx.stroke();

    // 案板小标牌
    ctx.fillStyle = '#6c452c';
    ctx.beginPath(); ctx.roundRect(bd.x + 18, bd.y + 16, 106, 24, 10); ctx.fill();
    ctx.fillStyle = '#fff2d8'; ctx.font = '700 11.5px "PingFang SC", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('案板刷理 +22%', bd.x + 71, bd.y + 32);

    if (boardItem) {
      // 大尺寸绘制当前放在案板上的山货
      drawItemGraphic(ctx, boardItem.iconType, bd.cx, bd.cy + 4, 2.55);

      if (!boardItem.processed) {
        // 未打理时的霜泥尘粒层（随刷拭 progress 实时消散！）
        const remain = 1 - scene.polishProgress;
        if (remain > 0.02) {
          ctx.save();
          ctx.globalAlpha = remain * 0.78;
          ctx.fillStyle = '#e8f3fc';
          [[-24, -14, 16], [22, -10, 15], [-16, 18, 17], [18, 16, 14], [0, 0, 18]].forEach(([ox, oy, r]) => {
            ctx.beginPath(); ctx.arc(bd.cx + ox, bd.cy + 4 + oy, r * (0.6 + remain * 0.4), 0, Math.PI * 2); ctx.fill();
          });
          ctx.restore();
        }

        // 打理进度朱砂圆环
        ctx.strokeStyle = 'rgba(94, 56, 36, 0.25)'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(bd.cx, bd.cy + 4, 58, 0, Math.PI * 2); ctx.stroke();
        if (scene.polishProgress > 0.01) {
          ctx.strokeStyle = '#df533b'; ctx.lineWidth = 5.5; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.arc(bd.cx, bd.cy + 4, 58, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * scene.polishProgress); ctx.stroke();
        }

        // 左右轻刷无字箭头提示 + 随手跟随的手绘鬃毛木刷！
        const bx = scene.brushing ? scene.brushX : (bd.cx + 58 + Math.sin(t * 4.5) * 14);
        const by = scene.brushing ? scene.brushY : (bd.cy + 36);
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(-0.42 + (scene.brushing ? Math.sin(t * 28) * 0.16 : 0));
        ctx.fillStyle = '#f2e0be'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.roundRect(-18, 4, 36, 14, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#b56e3d';
        ctx.beginPath(); ctx.roundRect(-20, -10, 40, 16, 6); ctx.fill(); ctx.stroke();
        ctx.restore();
      } else {
        // 已精理：盖上朱砂「精理」方印，轻点直接上托盘！
        const sc = 1 + scene.boardSealPop * 0.25;
        ctx.save();
        ctx.translate(bd.cx + 56, bd.cy - 34);
        ctx.rotate(-0.14);
        ctx.scale(sc, sc);
        ctx.fillStyle = '#d64436'; ctx.strokeStyle = '#fff2d8'; ctx.lineWidth = 2.0;
        ctx.beginPath(); ctx.roundRect(-26, -13, 52, 26, 6); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff5e2'; ctx.font = '800 12px "PingFang SC", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('已精理', 0, 4);
        ctx.restore();

        // 提示轻点移入右侧托盘
        const px = bd.x + bd.w - 30 + Math.sin(t * 5) * 4;
        ctx.strokeStyle = '#6c3e22'; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(px - 10, bd.cy); ctx.lineTo(px + 6, bd.cy); ctx.moveTo(px, bd.cy - 8); ctx.lineTo(px + 8, bd.cy); ctx.lineTo(px, bd.cy + 8); ctx.stroke();
      }

      // 案板底部山货名与即时估价
      const val = calcItemValue(boardItem, visitor);
      ctx.fillStyle = '#4d2e1e'; ctx.font = '800 13px "PingFang SC", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(`${boardItem.name} · ${val}文`, bd.cx, bd.y + bd.h - 14);
    } else {
      // 空案板轻描提示
      ctx.strokeStyle = 'rgba(122, 82, 48, 0.36)'; ctx.lineWidth = 2.4; ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.arc(bd.cx, bd.cy + 8, 42, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(104, 68, 42, 0.72)'; ctx.font = '700 12.5px "PingFang SC", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('点选或拖入下方山货刷理', bd.cx, bd.cy + 12);
    }
    ctx.restore();

    // 9. 中右台面：手绘「暖木交易托盘」（实物并排陈列！）
    const tr = ZONES.tray;
    ctx.save();
    ctx.fillStyle = 'rgba(42, 22, 12, 0.32)';
    ctx.beginPath(); ctx.roundRect(tr.x + 6, tr.y + 8, tr.w, tr.h, 18); ctx.fill();

    const trayG = ctx.createLinearGradient(tr.x, tr.y, tr.x, tr.y + tr.h);
    trayG.addColorStop(0, '#784c32'); trayG.addColorStop(1, '#593522');
    ctx.fillStyle = trayG;
    ctx.strokeStyle = (scene.dragOverCanvas && scene.dragX >= 350) ? '#ffe082' : INK;
    ctx.lineWidth = (scene.dragOverCanvas && scene.dragX >= 350) ? 4.2 : 3.4;
    ctx.beginPath(); ctx.roundRect(tr.x, tr.y, tr.w, tr.h, 18); ctx.fill(); ctx.stroke();

    // 内盘暖色粗布垫
    ctx.fillStyle = '#f5e7cc'; ctx.strokeStyle = '#9c6e46'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.roundRect(tr.x + 14, tr.y + 14, tr.w - 28, tr.h - 28, 12); ctx.fill(); ctx.stroke();

    // 托盘顶部出价木牌
    const trayTotal = getTrayTotal();
    ctx.fillStyle = '#4e2f1e';
    ctx.beginPath(); ctx.roundRect(tr.x + 24, tr.y + 20, 152, 26, 11); ctx.fill();
    ctx.fillStyle = '#ffe59c'; ctx.font = '800 12.5px "PingFang SC", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(
      state.trayUids.length > 0
        ? `出价 ${trayTotal} 文${state.haggleStep > 0 ? ` (+${state.haggleStep * 12}%)` : ''}`
        : '交易托盘 · 待放山货',
      tr.x + 100, tr.y + 37
    );

    // 托盘实物绘制（最多整齐排布 6 个槽位，更多时动态缩放）
    const trayItems = state.trayUids.map(uid => state.bag.find(b => b.uid === uid)).filter(Boolean);
    if (trayItems.length === 0) {
      ctx.fillStyle = 'rgba(132, 98, 70, 0.56)'; ctx.font = '700 13px "PingFang SC", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('从下方背篓或案板拖放山货至此', tr.x + tr.w * 0.5, tr.y + tr.h * 0.58);
    } else {
      const cols = Math.min(4, Math.max(3, Math.ceil(trayItems.length / 2)));
      const cellW = (tr.w - 56) / cols;
      trayItems.slice(0, 8).forEach((it, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const ix = tr.x + 28 + cellW * (col + 0.5);
        const iy = tr.y + (trayItems.length <= cols ? 128 : (row === 0 ? 94 : 162));
        // 偏好山货金光垫底
        if (isFavItem(it, visitor)) {
          ctx.fillStyle = 'rgba(248, 194, 72, 0.34)';
          ctx.beginPath(); ctx.arc(ix, iy, 30, 0, Math.PI * 2); ctx.fill();
        }
        drawItemGraphic(ctx, it.iconType, ix, iy, trayItems.length <= cols ? 1.48 : 1.18);
        if (it.processed) {
          ctx.fillStyle = '#d94436'; ctx.strokeStyle = '#fff6e4'; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.arc(ix + 18, iy - 16, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
        ctx.fillStyle = '#5c3926'; ctx.font = '700 11px "PingFang SC", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(`${calcItemValue(it, visitor)}文`, ix, iy + (trayItems.length <= cols ? 34 : 26));
      });
    }
    ctx.restore();

    // 10. 最右侧：手绘「木算盘议价」+「朱砂铜钱成交印」
    const ab = ZONES.abacus;
    const canHaggle = state.trayUids.length > 0 && state.visitorPatience > 0 && state.haggleStep < 2;
    ctx.save();
    ctx.globalAlpha = canHaggle ? 1.0 : 0.48;
    ctx.fillStyle = scene.hoverZone === 'abacus' && canHaggle ? '#8c5736' : '#6c4228';
    ctx.strokeStyle = scene.hoverZone === 'abacus' && canHaggle ? '#ffe094' : INK;
    ctx.lineWidth = 3.0;
    ctx.beginPath(); ctx.roundRect(ab.x, ab.y, ab.w, ab.h, 12); ctx.fill(); ctx.stroke();

    // 3 根算盘杆与滑动木算珠
    for (let r = 0; r < 3; r++) {
      const ry = ab.y + 22 + r * 20;
      ctx.strokeStyle = '#dfc398'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(ab.x + 14, ry); ctx.lineTo(ab.x + ab.w - 14, ry); ctx.stroke();
      const shift = Math.sin(scene.abacusAnim * Math.PI * 2 + r) * 14;
      for (let b = 0; b < 4; b++) {
        const bx = ab.x + 30 + b * 24 + (b >= 2 ? 16 : 0) + shift * (b % 2 === 0 ? 1 : -0.6);
        ctx.fillStyle = b % 2 === 0 ? '#d98c44' : '#b86a32';
        ctx.strokeStyle = INK; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.ellipse(bx, ry, 8.5, 6.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
    ctx.fillStyle = '#fff2d8'; ctx.font = '800 12px "PingFang SC", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('拨算盘讨价 +12%', ab.x + ab.w * 0.5, ab.y + ab.h - 8);
    ctx.restore();

    // 朱砂铜钱成交大印
    const dl = ZONES.deal;
    const canDeal = state.trayUids.length > 0;
    ctx.save();
    ctx.translate(dl.x, dl.y);
    const ds = 1 + scene.dealStampPop * 0.16;
    ctx.scale(ds, ds);
    ctx.globalAlpha = canDeal ? 1.0 : 0.45;
    if (canDeal) {
      const dg = ctx.createRadialGradient(0, 0, 12, 0, 0, 66);
      dg.addColorStop(0, 'rgba(255, 206, 98, 0.65)'); dg.addColorStop(1, 'rgba(255, 206, 98, 0)');
      ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(0, 0, 66, 0, Math.PI * 2); ctx.fill();
    }
    const sealG = ctx.createRadialGradient(-12, -14, 8, 0, 0, dl.r);
    sealG.addColorStop(0, '#f79548'); sealG.addColorStop(1, '#cc4b32');
    ctx.fillStyle = sealG;
    ctx.strokeStyle = scene.hoverZone === 'deal' && canDeal ? '#fff5cc' : '#ffecd2';
    ctx.lineWidth = 3.8;
    ctx.beginPath(); ctx.arc(0, 0, dl.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // 印面方孔铜钱与成交字样
    ctx.fillStyle = '#f7c454'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(0, -10, 16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#472c1c'; ctx.fillRect(-4.5, -14.5, 9, 9);
    ctx.fillStyle = '#fff9ec'; ctx.font = '800 14px "PingFang SC", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('叮当成交', 0, 26);
    ctx.restore();

    // 11. 粒子层（刷尘、金星、飞溅铜钱）
    for (let i = 0; i < scene.particles.length; i++) {
      const p = scene.particles[i];
      const a = Math.max(0, 1 - p.age / p.life);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(p.x, p.y);
      if (p.shape === 'coin') {
        ctx.fillStyle = '#f5bf42'; ctx.strokeStyle = INK; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(0, 0, p.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (p.shape === 'spark') {
        ctx.strokeStyle = p.col; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(-p.r, 0); ctx.lineTo(p.r, 0); ctx.moveTo(0, -p.r); ctx.lineTo(0, p.r); ctx.stroke();
      } else {
        ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(0, 0, p.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    // 12. 拖拽中的山货悬浮虚影
    if (scene.dragUid && scene.dragOverCanvas) {
      const dItem = state.bag.find(b => b.uid === scene.dragUid);
      if (dItem) {
        ctx.save();
        ctx.globalAlpha = 0.88;
        drawItemGraphic(ctx, dItem.iconType, scene.dragX, scene.dragY, 1.85);
        ctx.restore();
      }
    }

    // 12.5 展开的无字手绘寻宝线索图卷轴
    drawClueOverlay(ctx, t);

    // 13. 围炉猫冬歇至次日暖夜过渡幕
    if (scene.restFade > 0.01) {
      ctx.fillStyle = `rgba(26, 20, 38, ${scene.restFade * 0.88})`;
      ctx.fillRect(0, 0, CW, CH);
      if (scene.restFade > 0.45) {
        ctx.fillStyle = `rgba(255, 236, 194, ${(scene.restFade - 0.45) * 1.8})`;
        ctx.font = '800 24px "PingFang SC", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(`围炉猫冬 · 第 ${state.day} 日`, CW * 0.5, CH * 0.5);
      }
    }
  }

  function updateCabinAnim(dt) {
    scene.t += dt;
    if (scene.visitorMoodTimer > 0) {
      scene.visitorMoodTimer -= dt;
      if (scene.visitorMoodTimer <= 0) scene.visitorMood = 'idle';
    }
    if (scene.visitorBounce > 0) scene.visitorBounce = Math.max(0, scene.visitorBounce - dt * 3.5);
    if (scene.abacusAnim > 0) scene.abacusAnim = Math.max(0, scene.abacusAnim - dt * 2.8);
    if (scene.dogHappyTimer > 0) scene.dogHappyTimer = Math.max(0, scene.dogHappyTimer - dt);
    if (scene.dealStampPop > 0) scene.dealStampPop = Math.max(0, scene.dealStampPop - dt * 4.0);
    if (scene.ladderPop > 0) scene.ladderPop = Math.max(0, scene.ladderPop - dt * 4.5);
    if (scene.boardSealPop > 0) scene.boardSealPop = Math.max(0, scene.boardSealPop - dt * 3.5);
    if (scene.brushSoundCd > 0) scene.brushSoundCd = Math.max(0, scene.brushSoundCd - dt);

    // 歇至次日淡入淡出
    if (scene.restPhase === 'out') {
      scene.restFade = Math.min(1, scene.restFade + dt * 2.8);
      if (scene.restFade >= 1) {
        performRestNextDay();
        scene.restPhase = 'in';
      }
    } else if (scene.restPhase === 'in') {
      scene.restFade = Math.max(0, scene.restFade - dt * 2.2);
      if (scene.restFade <= 0) scene.restPhase = 'idle';
    }

    // 窗外飘雪推进
    scene.snow.forEach(s => {
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.y > 266) { s.y = 40; s.x = 260 + Math.random() * 355; }
      if (s.x < 248) { s.x = 612; s.y = 40 + Math.random() * 218; }
    });

    // 粒子物理
    for (let i = scene.particles.length - 1; i >= 0; i--) {
      const p = scene.particles[i];
      p.age += dt;
      if (p.age >= p.life) { scene.particles.splice(i, 1); continue; }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
  }

  function cabinLoop(now) {
    if (!state.cabinOpen) { scene.rafId = 0; return; }
    scene.rafId = requestAnimationFrame(cabinLoop);
    const dt = Math.min(0.05, (now - (scene.lastTs || now)) / 1000);
    scene.lastTs = now;
    updateCabinAnim(dt);

    const canvas = document.getElementById('cabinCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(CW * dpr), targetH = Math.round(CH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW; canvas.height = targetH;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, CW, CH);
    drawCabinScene(ctx, dt);
  }

  function clientToCabinXY(clientX, clientY) {
    const canvas = document.getElementById('cabinCanvas');
    if (!canvas) return { x: -1, y: -1, inside: false };
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * CW;
    const y = ((clientY - rect.top) / rect.height) * CH;
    return { x, y, inside: x >= 0 && x <= CW && y >= 0 && y <= CH };
  }

  function hitRect(x, y, r) {
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  function detectHoverZone(x, y) {
    if (Math.hypot(x - ZONES.lantern.x, y - ZONES.lantern.y) < ZONES.lantern.r) return 'lantern';
    if (hitRect(x, y, ZONES.ladder)) return 'ladder';
    if (hitRect(x, y, ZONES.abacus)) return 'abacus';
    if (Math.hypot(x - ZONES.deal.x, y - ZONES.deal.y) < ZONES.deal.r) return 'deal';
    for (let i = 0; i < ZONES.shelf.length; i++) {
      if (hitRect(x, y, ZONES.shelf[i])) return 'shelf_' + ZONES.shelf[i].id;
    }
    return '';
  }

  function putOnBoard(uid) {
    const idxT = state.trayUids.indexOf(uid);
    if (idxT >= 0) state.trayUids.splice(idxT, 1);
    state.boardUid = uid;
    scene.polishProgress = 0;
    Audio.playDigBrush(0.95);
    renderCabinBasket();
  }

  function putOnTray(uid) {
    if (state.boardUid === uid) state.boardUid = null;
    if (state.trayUids.indexOf(uid) < 0) {
      state.trayUids.push(uid);
      state.haggleStep = 0;
      const it = state.bag.find(b => b.uid === uid);
      if (it && isFavItem(it, currentVisitor())) setVisitorMood('excited', 1.8);
      Audio.playDigBrush(1.1);
    }
    renderCabinBasket();
  }

  function removeFromTray(uid) {
    const idx = state.trayUids.indexOf(uid);
    if (idx >= 0) {
      state.trayUids.splice(idx, 1);
      state.haggleStep = 0;
      Audio.playDigBrush(0.8);
      renderCabinBasket();
    }
  }

  function triggerHaggle() {
    if (state.trayUids.length === 0 || state.visitorPatience <= 0 || state.haggleStep >= 2) return;
    scene.abacusAnim = 1.0;
    state.visitorPatience--;
    const ok = state.visitorPatience >= 1 || Math.random() > 0.35;
    if (ok) {
      state.haggleStep++;
      setVisitorMood('haggle_ok', 1.6);
      Audio.playCoinClink();
      showToast('拨算盘还价成功 +12%');
    } else {
      setVisitorMood('haggle_no', 1.6);
      Audio.playRootSnap();
      showToast('访客摆摆手不愿再加价');
    }
    syncCabinTopBadges();
  }

  function triggerDeal() {
    if (state.trayUids.length === 0) return;
    const earned = getTrayTotal();
    state.coins += earned;
    state.bag = state.bag.filter(b => state.trayUids.indexOf(b.uid) < 0);
    if (state.boardUid && !state.bag.find(b => b.uid === state.boardUid)) state.boardUid = null;
    state.trayUids = [];
    state.haggleStep = 0;
    scene.dealStampPop = 1.0;
    setVisitorMood('sold', 2.0);
    Audio.playCoinClink();
    Audio.playHarvestSuccess();

    // 铜钱雨特效飞向桌台
    for (let k = 0; k < 18; k++) {
      spawnCabinParticle(
        430 + (Math.random() - 0.5) * 90, 240,
        (Math.random() - 0.3) * 180, -80 - Math.random() * 140,
        6 + Math.random() * 3, '#f5bf42', 0.95 + Math.random() * 0.3, 'coin', 320
      );
    }
    syncCabinTopBadges();
    renderToolDock();
    renderCabinBasket();
    showToast(`叮当成交 +${earned} 文`);
    if (worldApi && worldApi.requestSave) worldApi.requestSave();
  }

  function buyMarketItem(id) {
    const item = MARKET_ITEMS.find(m => m.id === id);
    if (!item) return;
    const owned = isMarketOwned(id);
    if (owned || state.coins < item.price) {
      if (!owned) showToast(`铜钱不足（需 ${item.price} 文）`);
      return;
    }
    state.coins -= item.price;
    Audio.playCoinClink();

    const curPageItems = MARKET_ITEMS.filter(m => m.page === scene.shelfPage);
    const slotIdx = curPageItems.findIndex(m => m.id === id);
    const slot = slotIdx >= 0 ? ZONES.shelf[slotIdx] : null;
    if (slot) {
      for (let k = 0; k < 14; k++) {
        spawnCabinParticle(slot.x + 66, slot.y + 46, (Math.random() - 0.5) * 130, -40 - Math.random() * 85, 4.5, '#ffe48a', 0.65, 'spark', 120);
      }
    }

    if (id === 'tea') {
      state.teaCount++;
      showToast('购入热姜茶 +1 壶');
    } else if (id === 'crampons') {
      state.upgrades.crampons = true;
      showToast('一阶·防滑冰爪：冰面不打滑、深雪与爬坡大幅省力');
    } else if (id === 'rootPouch') {
      state.upgrades.rootPouch = true;
      showToast('一阶·护须袋：挖参耐拉翻倍、全山货售价 +15%');
    } else if (id === 'windLantern') {
      state.upgrades.windLantern = true;
      showToast('二阶·防风铜马灯：雪夜照明翻倍、融冰提速、显形荧光秘宝');
    } else if (id === 'pet_dog') {
      state.upgrades.dogOwned = true;
      mountPurchasedDog();
      Audio.playDogBark();
      showToast('二阶·「大黄」入队：自动嗅探林中秘宝、夜宝与隐藏冰窟');
    } else if (id === 'ironSled') {
      state.upgrades.ironSled = true;
      showToast('三阶·铁木重雪橇：绑梯满载零减速、滑道极速 +35%');
    } else if (id === 'furCoat') {
      state.upgrades.furCoat = true;
      showToast('三阶·貂皮暖大氅：高海拔与雪夜抗寒 +55%、精力回血加快');
    } else if (id === 'compass') {
      state.upgrades.compass = true;
      if (Audio.playNightChime) Audio.playNightChime();
      showToast('四阶·老山客铜罗盘：随身铜针直指全山珍宝与雪夜秘宝');
    }
    syncCabinTopBadges();
    renderToolDock();
    renderCabinBasket();
    if (worldApi && worldApi.requestSave) worldApi.requestSave();
  }

  function startRestTransition() {
    if (scene.restPhase !== 'idle') return;
    scene.restPhase = 'out';
    Audio.playTeaSip();
  }

  function performRestNextDay() {
    state.day++;
    state.visitorPatience = getMaxPatience();
    state.trayUids = [];
    state.boardUid = null;
    state.haggleStep = 0;
    scene.polishProgress = 0;
    scene.clueOpen = false;
    if (state.birchState === 'harvested') state.birchState = 'intact';
    if (worldApi && worldApi.onAdvanceDay) worldApi.onAdvanceDay(state.birchState);
    syncCabinTopBadges();
    renderCabinBasket();
    showToast(`歇至第 ${state.day} 日 · 新访客已至，山货重现`);
    if (worldApi && worldApi.requestSave) worldApi.requestSave();
  }

  function syncCabinTopBadges() {
    const dayEl = document.getElementById('cabinDayBadge');
    const coinEl = document.getElementById('cabinCoinsBadge');
    if (dayEl) dayEl.textContent = `长白冬拾 · 第 ${state.day} 日`;
    if (coinEl) coinEl.textContent = `${state.coins} 文`;
  }

  // ------------------------------------------------------------------
  // 底部手绘竹背篓横向物品条（支持轻点流转 + 拖拽直放案板/托盘）
  // ------------------------------------------------------------------
  function renderCabinBasket() {
    const bar = document.getElementById('cabinBasketBar');
    if (!bar) return;
    const ICONS = getIcons();
    const visitor = currentVisitor();

    if (state.bag.length === 0) {
      bar.innerHTML = '<div class="basket-empty">竹背篓空空如也 · 推门进山去红松谷、冻湖湾与天池崖拾冬吧</div>';
      return;
    }

    bar.innerHTML = state.bag.map(it => {
      const onTray = state.trayUids.indexOf(it.uid) >= 0;
      const onBoard = state.boardUid === it.uid;
      const fav = isFavItem(it, visitor);
      const val = calcItemValue(it, visitor);
      const iconSvg = ICONS[it.iconType] || ICONS.ginseng;
      return `<div class="basket-tile ${onTray ? 'on-tray' : ''} ${onBoard ? 'on-board' : ''} ${fav ? 'fav' : ''}" data-uid="${it.uid}">
        <div class="bt-ico">${iconSvg}</div>
        <span class="bt-price">${val}文</span>
        ${it.processed ? '<span class="bt-seal">精</span>' : ''}
        ${onTray ? '<span class="bt-tag tray">盘</span>' : (onBoard ? '<span class="bt-tag board">案</span>' : '')}
      </div>`;
    }).join('');

    bar.querySelectorAll('.basket-tile').forEach(tile => {
      tile.addEventListener('pointerdown', (e) => {
        const uid = parseInt(tile.dataset.uid, 10);
        const startX = e.clientX, startY = e.clientY;
        let moved = false;

        function onMove(ev) {
          if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 10) {
            moved = true;
            scene.dragUid = uid;
            const pt = clientToCabinXY(ev.clientX, ev.clientY);
            scene.dragX = pt.x; scene.dragY = pt.y;
            scene.dragOverCanvas = pt.inside;
          }
        }
        function onUp(ev) {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          if (moved && scene.dragUid === uid) {
            const pt = clientToCabinXY(ev.clientX, ev.clientY);
            scene.dragUid = null;
    scene.clueOpen = false;
            scene.dragOverCanvas = false;
            if (pt.inside && pt.y > 260) {
              if (pt.x < 350) putOnBoard(uid);
              else putOnTray(uid);
            }
          } else {
            // 极速单点智能流转：未打理→上案板；已在案板→上托盘；已在托盘→撤回背篓
            const item = state.bag.find(b => b.uid === uid);
            if (!item) return;
            if (state.trayUids.indexOf(uid) >= 0) {
              removeFromTray(uid);
            } else if (state.boardUid === uid) {
              putOnTray(uid);
            } else if (!item.processed) {
              putOnBoard(uid);
            } else {
              putOnTray(uid);
            }
          }
        }
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      });
    });
  }

  function bindCabinCanvasEvents() {
    const canvas = document.getElementById('cabinCanvas');
    if (!canvas) return;

    canvas.addEventListener('pointerdown', (e) => {
      Audio.ensure();
      if (scene.restPhase !== 'idle') return;
      const pt = clientToCabinXY(e.clientX, e.clientY);
      const x = pt.x, y = pt.y;

      // 0) 若正在翻看无字手绘线索图，优先处理翻页与合上
      if (scene.clueOpen) {
        if (Math.hypot(x - ZONES.cluePrev.x, y - ZONES.cluePrev.y) < ZONES.cluePrev.r + 6) {
          scene.clueIdx = (scene.clueIdx + CLUE_SKETCHES.length - 1) % CLUE_SKETCHES.length;
          Audio.playDigBrush(0.8);
          return;
        }
        if (Math.hypot(x - ZONES.clueNext.x, y - ZONES.clueNext.y) < ZONES.clueNext.r + 6) {
          scene.clueIdx = (scene.clueIdx + 1) % CLUE_SKETCHES.length;
          Audio.playDigBrush(0.8);
          return;
        }
        if (Math.hypot(x - ZONES.clueClose.x, y - ZONES.clueClose.y) < ZONES.clueClose.r + 6 || !hitRect(x, y, ZONES.clueBox)) {
          scene.clueOpen = false;
          Audio.playDigBrush(0.7);
          return;
        }
        return;
      }

      // 0.4) 点击窗台右下角访客手绘线索卡展开大图
      if (hitRect(x, y, ZONES.clueCard)) {
        scene.clueIdx = getTodayClueIndex();
        scene.clueOpen = true;
        Audio.playDigBrush(0.85);
        return;
      }

      // 0.6) 点击炉前暖毯打盹的大黄：开心摇尾汪一声！
      if (state.upgrades.dogOwned && hitRect(x, y, ZONES.stoveDog)) {
        scene.dogHappyTimer = 1.8;
        Audio.playDogBark();
        for (let k = 0; k < 8; k++) {
          spawnCabinParticle(64 + (Math.random() - 0.5) * 32, 248, (Math.random() - 0.5) * 60, -40 - Math.random() * 45, 4.2, '#ffd87a', 0.65, 'spark', 90);
        }
        return;
      }

      // 1) 猫冬歇息月牙灯笼
      if (Math.hypot(x - ZONES.lantern.x, y - ZONES.lantern.y) < ZONES.lantern.r) {
        startRestTransition();
        return;
      }

      // 2) 靠墙折叠木梯切换绑梯/卸梯
      if (hitRect(x, y, ZONES.ladder)) {
        scene.ladderPop = 1.0;
        setLadderLoaded(!state.ladderLoaded, false);
        Audio.playFootstep('wood');
        return;
      }

      // 2.8) 货架四阶页签切换
      for (let i = 0; i < ZONES.shelfTabs.length; i++) {
        if (hitRect(x, y, ZONES.shelfTabs[i])) {
          scene.shelfPage = ZONES.shelfTabs[i].page;
          Audio.playFootstep('wood');
          return;
        }
      }

      // 3) 货架实物购买
      const pageItemsClick = MARKET_ITEMS.filter(m => m.page === scene.shelfPage);
      for (let i = 0; i < ZONES.shelf.length; i++) {
        if (pageItemsClick[i] && hitRect(x, y, ZONES.shelf[i])) {
          buyMarketItem(pageItemsClick[i].id);
          return;
        }
      }

      // 4) 拨算盘讨价 +12%
      if (hitRect(x, y, ZONES.abacus)) {
        triggerHaggle();
        return;
      }

      // 5) 朱砂铜钱成交印
      if (Math.hypot(x - ZONES.deal.x, y - ZONES.deal.y) < ZONES.deal.r) {
        triggerDeal();
        return;
      }

      // 6) 案板互动：未精理时按住刷拭；已精理时轻点直接送上交易托盘！
      if (hitRect(x, y, ZONES.board) && state.boardUid) {
        const it = state.bag.find(b => b.uid === state.boardUid);
        if (it) {
          if (!it.processed) {
            scene.brushing = true;
            scene.brushX = x; scene.brushY = y;
            scene.lastBrushX = x; scene.lastBrushY = y;
            Audio.playDigBrush(1.05);
          } else {
            putOnTray(it.uid);
          }
        }
        return;
      }

      // 7) 点击托盘中的实物可将其撤回背篓
      if (hitRect(x, y, ZONES.tray) && state.trayUids.length > 0) {
        const trayItems = state.trayUids.map(uid => state.bag.find(b => b.uid === uid)).filter(Boolean);
        const cols = Math.min(4, Math.max(3, Math.ceil(trayItems.length / 2)));
        const cellW = (ZONES.tray.w - 56) / cols;
        for (let idx = 0; idx < Math.min(8, trayItems.length); idx++) {
          const col = idx % cols, row = Math.floor(idx / cols);
          const ix = ZONES.tray.x + 28 + cellW * (col + 0.5);
          const iy = ZONES.tray.y + (trayItems.length <= cols ? 128 : (row === 0 ? 94 : 162));
          if (Math.hypot(x - ix, y - iy) < 36) {
            removeFromTray(trayItems[idx].uid);
            return;
          }
        }
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      const pt = clientToCabinXY(e.clientX, e.clientY);
      scene.hoverZone = detectHoverZone(pt.x, pt.y);

      if (scene.brushing && state.boardUid) {
        const it = state.bag.find(b => b.uid === state.boardUid);
        if (!it || it.processed) { scene.brushing = false; return; }
        const dx = pt.x - scene.lastBrushX, dy = pt.y - scene.lastBrushY;
        const dist = Math.hypot(dx, dy);
        scene.brushX = pt.x; scene.brushY = pt.y;
        scene.lastBrushX = pt.x; scene.lastBrushY = pt.y;

        if (dist > 1.5 && Math.hypot(pt.x - ZONES.board.cx, pt.y - ZONES.board.cy) < 95) {
          scene.polishProgress = Math.min(1.0, scene.polishProgress + dist * 0.0028);
          if (Math.random() < 0.45) {
            spawnCabinParticle(pt.x, pt.y, (Math.random() - 0.5) * 90, -30 - Math.random() * 55, 3.2, scene.polishProgress > 0.65 ? '#ffe17a' : '#eef6fc', 0.45, scene.polishProgress > 0.65 ? 'spark' : 'circle', 160);
          }
          if (scene.brushSoundCd <= 0) {
            scene.brushSoundCd = 0.22;
            Audio.playDigBrush(1.1 + scene.polishProgress * 0.4);
          }
          if (scene.polishProgress >= 0.99) {
            it.processed = true;
            scene.brushing = false;
            scene.boardSealPop = 1.0;
            Audio.playHarvestSuccess();
            for (let k = 0; k < 14; k++) {
              const a = (k / 14) * Math.PI * 2;
              spawnCabinParticle(ZONES.board.cx, ZONES.board.cy, Math.cos(a) * 85, Math.sin(a) * 85 - 20, 4.5, '#ffe378', 0.65, 'spark', 90);
            }
            renderCabinBasket();
            showToast(`「${it.name}」案板精理完成，估价 +22%！`);
            if (worldApi && worldApi.requestSave) worldApi.requestSave();
          }
        }
      }
    });

    function stopBrush() { scene.brushing = false; }
    window.addEventListener('pointerup', stopBrush);
    window.addEventListener('pointercancel', stopBrush);
  }

  function openCabin() {
    if (state.cabinOpen) return;
    if (NS.Journal && NS.Journal.isOpen()) NS.Journal.close();
    state.cabinOpen = true;
    state.trayUids = [];
    state.boardUid = null;
    state.haggleStep = 0;
    scene.polishProgress = 0;
    scene.visitorMood = 'idle';
    scene.lastTs = performance.now();
    if (worldApi && worldApi.restoreWarmthFull) worldApi.restoreWarmthFull();
    syncCabinTopBadges();
    renderCabinBasket();
    document.getElementById('cabinModal').classList.add('open');
    if (!scene.rafId) scene.rafId = requestAnimationFrame(cabinLoop);
  }

  function closeCabin() {
    state.cabinOpen = false;
    scene.brushing = false;
    scene.dragUid = null;
    document.getElementById('cabinModal').classList.remove('open');
  }

  function init(api) {
    worldApi = api;
    bindCabinCanvasEvents();

    const closeBtn = document.getElementById('cabinCloseBtn');
    if (closeBtn) closeBtn.addEventListener('click', closeCabin);
    const cabinJBtn = document.getElementById('cabinJournalBtn');
    if (cabinJBtn) {
      cabinJBtn.addEventListener('click', () => {
        if (NS.Journal) NS.Journal.open();
      });
    }

    if (NS.Journal) {
      NS.Journal.init();
      NS.Journal.setWorldCallbacks({
        getExploreStats: worldApi.getSceneExploreStats,
        onToggle: () => renderToolDock()
      });
    }
    renderToolDock();
  }

  function isBlockingWorld() {
    return state.cabinOpen
      || (NS.Journal && NS.Journal.isOpen())
      || (NS.Harvest && NS.Harvest.isActive());
  }


  function exportState() {
    return {
      coins: state.coins,
      day: state.day,
      equippedTool: state.equippedTool,
      ladderLoaded: state.ladderLoaded,
      teaCount: state.teaCount,
      upgrades: Object.assign({}, state.upgrades),
      birchState: state.birchState,
      visitorPatience: state.visitorPatience,
      bag: state.bag.map(it => ({
        uid: it.uid,
        id: it.id,
        name: it.name,
        category: it.category,
        basePrice: it.basePrice,
        qualityLabel: it.qualityLabel,
        iconType: it.iconType,
        processed: !!it.processed
      }))
    };
  }

  function importState(saved) {
    if (!saved || typeof saved !== 'object') return;
    state.coins = typeof saved.coins === 'number' ? saved.coins : 45;
    state.day = Math.max(1, parseInt(saved.day, 10) || 1);
    state.equippedTool = saved.equippedTool || 'stick';
    state.ladderLoaded = !!saved.ladderLoaded;
    state.teaCount = typeof saved.teaCount === 'number' ? saved.teaCount : 1;
    state.upgrades = {
      crampons: !!(saved.upgrades && saved.upgrades.crampons),
      rootPouch: !!(saved.upgrades && saved.upgrades.rootPouch),
      windLantern: !!(saved.upgrades && saved.upgrades.windLantern),
      dogOwned: !!(saved.upgrades && saved.upgrades.dogOwned),
      ironSled: !!(saved.upgrades && saved.upgrades.ironSled),
      furCoat: !!(saved.upgrades && saved.upgrades.furCoat),
      compass: !!(saved.upgrades && saved.upgrades.compass)
    };
    state.birchState = saved.birchState || 'intact';
    state.visitorPatience = typeof saved.visitorPatience === 'number' ? saved.visitorPatience : 3;
    state.trayUids = [];
    state.boardUid = null;
    state.haggleStep = 0;

    state.bag = [];
    let maxUid = 0;
    if (Array.isArray(saved.bag)) {
      saved.bag.forEach(raw => {
        if (!raw || !raw.id) return;
        const u = parseInt(raw.uid, 10) || (maxUid + 1);
        if (u > maxUid) maxUid = u;
        state.bag.push(Object.assign({}, raw, { uid: u, processed: !!raw.processed }));
      });
    }
    uidSeq = maxUid + 1;

    if (worldApi && worldApi.setSledHeavy) worldApi.setSledHeavy(state.ladderLoaded);
    if (NS.PetSlot) {
      if (state.upgrades.dogOwned) mountPurchasedDog();
      else NS.PetSlot.unmountPet();
    }
    syncCabinTopBadges();
    renderToolDock();
  }

  function resetState() {
    closeCabin();
    if (NS.Journal && NS.Journal.isOpen()) NS.Journal.close();
    state.coins = 45;
    state.day = 1;
    state.equippedTool = 'stick';
    state.ladderLoaded = false;
    state.teaCount = 1;
    state.upgrades = { crampons: false, rootPouch: false, windLantern: false, dogOwned: false, ironSled: false, furCoat: false, compass: false };
    state.birchState = 'intact';
    state.bag = [];
    state.trayUids = [];
    state.boardUid = null;
    state.haggleStep = 0;
    state.visitorPatience = getMaxPatience();
    uidSeq = 1;
    if (worldApi && worldApi.setSledHeavy) worldApi.setSledHeavy(false);
    if (NS.PetSlot) NS.PetSlot.unmountPet();
    if (NS.Journal) NS.Journal.resetData();
    syncCabinTopBadges();
    renderToolDock();
  }

  NS.Gameplay = {
    init,
    state,
    selectTool,
    setLadderLoaded,
    drinkHotTea,
    addItemsToBag,
    consumeBagItemById,
    openCabin,
    closeCabin,
    showToast,
    isBlockingWorld,
    buyMarketItem,
    setShelfPage: (p) => { scene.shelfPage = p ? 1 : 0; },
    setClueOpen: (open, idx) => { scene.clueOpen = !!open; if (typeof idx === 'number') scene.clueIdx = idx % CLUE_SKETCHES.length; },
    exportState,
    importState,
    resetState,
    renderToolDock
  };
})(window.Changbai2D);
