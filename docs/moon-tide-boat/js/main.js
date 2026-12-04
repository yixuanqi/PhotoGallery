window.MT = window.MT || {};

window.MT.Main = (function () {
  var dom = {};
  var running = false;
  var paused = false;
  var docked = false;
  var touchMode = false;
  var lastTime = 0;
  var tipTimer = null;
  var bannerTimer = null;
  var coachKey = 'mt_v7_coach_flags';
  var coachDone = {};
  var coachCooldown = 0;
  var activeBounty = null;
  var bountyFlashTimer = null;
  var completedBounties = 0;
  var activeStageClear = null;
  var codexOpen = false;
  var settingsOpen = false;
  var codexToastTimer = null;

  var input = {
    left: false,
    right: false,
    up: false,
    down: false,
    boost: false,
    joyX: 0,
    joyY: 0
  };

  function cacheDom() {
    dom.canvas = document.getElementById('game-canvas');
    dom.hudTop = document.getElementById('hud-top');
    dom.hullPill = document.getElementById('hull-pill');
    dom.mobPhaseGlyph = document.getElementById('mob-phase-glyph');
    dom.hullFill = document.getElementById('hull-bar-fill');
    dom.starCount = document.getElementById('star-count');
    dom.relicPill = document.getElementById('relic-pill');
    dom.relicCount = document.getElementById('relic-count');
    dom.shrinePill = document.getElementById('shrine-pill');
    dom.shrineCount = document.getElementById('shrine-count');
    dom.comboPill = document.getElementById('combo-pill');
    dom.comboCount = document.getElementById('combo-count');
    dom.envPill = document.getElementById('env-pill');
    dom.eraLabel = document.getElementById('era-label');
    dom.distLabel = document.getElementById('dist-label');
    dom.brassCompass = document.getElementById('brass-compass');
    dom.compassMarks = document.getElementById('compass-marks');
    dom.compassNeedle = document.getElementById('compass-needle');
    dom.compassDepth = document.getElementById('compass-depth');
    dom.climaxBarWrap = document.getElementById('climax-bar-wrap');
    dom.climaxBarFill = document.getElementById('climax-bar-fill');
    dom.phaseGlyph = document.getElementById('phase-glyph');
    dom.satchelBar = document.getElementById('satchel-bar');
    dom.satchelSlots = [
      document.getElementById('satchel-slot-1'),
      document.getElementById('satchel-slot-2'),
      document.getElementById('satchel-slot-3')
    ];
    dom.satchelIcos = [
      document.getElementById('satchel-ico-1'),
      document.getElementById('satchel-ico-2'),
      document.getElementById('satchel-ico-3')
    ];
    dom.satchelCnts = [
      document.getElementById('satchel-cnt-1'),
      document.getElementById('satchel-cnt-2'),
      document.getElementById('satchel-cnt-3')
    ];
    dom.btnCodex = document.getElementById('btn-codex');
    dom.codexHudCount = document.getElementById('codex-hud-count');
    dom.codexToast = document.getElementById('codex-toast');
    dom.codexToastThumb = document.getElementById('codex-toast-thumb');
    dom.codexToastText = document.getElementById('codex-toast-text');
    dom.codexScreen = document.getElementById('codex-screen');
    dom.codexTotalProg = document.getElementById('codex-total-prog');
    dom.codexRelicBlessing = document.getElementById('codex-relic-blessing');
    dom.codexShrineSub = document.getElementById('codex-shrine-sub');
    dom.codexShrineGrid = document.getElementById('codex-shrine-grid');
    dom.codexRelicSub = document.getElementById('codex-relic-sub');
    dom.codexFaunaSub = document.getElementById('codex-fauna-sub');
    dom.codexWonderSub = document.getElementById('codex-wonder-sub');
    dom.codexRelicGrid = document.getElementById('codex-relic-grid');
    dom.codexFaunaGrid = document.getElementById('codex-fauna-grid');
    dom.codexWonderGrid = document.getElementById('codex-wonder-grid');
    dom.codexTabs = document.getElementById('codex-tabs');
    dom.codexTabShrineCnt = document.getElementById('codex-tab-shrine-cnt');
    dom.codexTabRelicCnt = document.getElementById('codex-tab-relic-cnt');
    dom.codexTabFaunaCnt = document.getElementById('codex-tab-fauna-cnt');
    dom.codexTabWonderCnt = document.getElementById('codex-tab-wonder-cnt');
    dom.codexPaneShrines = document.getElementById('codex-pane-shrines');
    dom.codexPaneRelics = document.getElementById('codex-pane-relics');
    dom.codexPaneFauna = document.getElementById('codex-pane-fauna');
    dom.codexPaneWonders = document.getElementById('codex-pane-wonders');
    dom.btnCodexTopClose = document.getElementById('btn-codex-top-close');
    dom.btnCodexClose = document.getElementById('btn-codex-close');
    dom.btnExportPoster = document.getElementById('btn-export-poster');

    dom.detailModal = document.getElementById('detail-modal');
    dom.btnDetailBack = document.getElementById('btn-detail-back');
    dom.btnDetailClose = document.getElementById('btn-detail-close');
    dom.detailKicker = document.getElementById('detail-kicker');
    dom.detailHero = document.getElementById('detail-hero');
    dom.detailTitle = document.getElementById('detail-title');
    dom.detailBadge = document.getElementById('detail-badge');
    dom.detailSubtitle = document.getElementById('detail-subtitle');
    dom.detailBody = document.getElementById('detail-body');
    dom.detailNavGroup = document.getElementById('detail-nav-group');
    dom.btnDetailPrev = document.getElementById('btn-detail-prev');
    dom.detailNavIdx = document.getElementById('detail-nav-idx');
    dom.btnDetailNext = document.getElementById('btn-detail-next');
    dom.btnDetailAction = document.getElementById('btn-detail-action');
    dom.btnSettings = document.getElementById('btn-settings');
    dom.btnMobileHarbor = document.getElementById('btn-mobile-harbor');
    dom.btnMobileMenu = document.getElementById('btn-mobile-menu');
    dom.mobMenuDot = document.getElementById('mob-menu-dot');
    dom.mobileDrawer = document.getElementById('mobile-drawer');
    dom.mobDrawerPhase = document.getElementById('mob-drawer-phase');
    dom.btnMobDrawerClose = document.getElementById('btn-mob-drawer-close');
    dom.mobStatStars = document.getElementById('mob-stat-stars');
    dom.mobStatRelics = document.getElementById('mob-stat-relics');
    dom.mobStatShrines = document.getElementById('mob-stat-shrines');
    dom.btnMobDock = document.getElementById('btn-mob-dock');
    dom.mobDockMeta = document.getElementById('mob-dock-meta');
    dom.btnMobCodex = document.getElementById('btn-mob-codex');
    dom.mobCodexCount = document.getElementById('mob-codex-count');
    dom.btnMobSnap = document.getElementById('btn-mob-snap');
    dom.btnMobMute = document.getElementById('btn-mob-mute');
    dom.mobMuteState = document.getElementById('mob-mute-state');
    dom.btnMobSettings = document.getElementById('btn-mob-settings');
    dom.settingsScreen = document.getElementById('settings-screen');
    dom.setMusicVol = document.getElementById('set-music-vol');
    dom.setMusicVal = document.getElementById('set-music-val');
    dom.setSfxVol = document.getElementById('set-sfx-vol');
    dom.setSfxVal = document.getElementById('set-sfx-val');
    dom.setQualityHint = document.getElementById('set-quality-hint');
    dom.btnQualHigh = document.getElementById('btn-qual-high');
    dom.btnQualEco = document.getElementById('btn-qual-eco');
    dom.btnSettingsTopClose = document.getElementById('btn-settings-top-close');
    dom.btnSettingsClose = document.getElementById('btn-settings-close');
    dom.btnSettingsReset = document.getElementById('btn-settings-reset');
    dom.realmTransition = document.getElementById('realm-transition');
    dom.realmTransitionTitle = document.getElementById('realm-transition-title');
    dom.stampLightbox = document.getElementById('stamp-lightbox');
    dom.lightboxImg = document.getElementById('lightbox-img');
    dom.lightboxTitle = document.getElementById('lightbox-title');
    dom.lightboxLore = document.getElementById('lightbox-lore');
    dom.btnLightboxClose = document.getElementById('btn-lightbox-close');
    dom.tcSonar = document.getElementById('tc-sonar');
    dom.tcSnap = document.getElementById('tc-snap');
    dom.btnDock = document.getElementById('btn-dock');
    dom.btnMute = document.getElementById('btn-mute');
    dom.joyZone = document.getElementById('joy-zone');
    dom.joyKnob = document.getElementById('joy-knob');
    dom.controlsTip = document.getElementById('controls-tip');
    dom.bountyPill = document.getElementById('bounty-pill');
    dom.bountyText = document.getElementById('bounty-text');
    dom.bountyProg = document.getElementById('bounty-prog');
    dom.bountyReward = document.getElementById('bounty-reward');

    dom.eraBanner = document.getElementById('era-banner');
    dom.eraBannerKicker = document.getElementById('era-banner-kicker');
    dom.eraBannerTitle = document.getElementById('era-banner-title');
    dom.eraBannerSub = document.getElementById('era-banner-sub');

    dom.touchControls = document.getElementById('touch-controls');
    dom.tcLeft = document.getElementById('tc-left');
    dom.tcRight = document.getElementById('tc-right');
    dom.tcBoost = document.getElementById('tc-boost');

    dom.titleScreen = document.getElementById('title-screen');
    dom.titleRebirthBadge = document.getElementById('title-rebirth-badge');
    dom.titleMenuList = document.getElementById('title-menu-list');
    dom.titleMenuDesc = document.getElementById('title-menu-desc');
    dom.titleCodexMeta = document.getElementById('title-codex-meta');
    dom.btnPlay = document.getElementById('btn-play');
    dom.btnPlayEndless = document.getElementById('btn-play-endless');
    dom.btnTitleCodex = document.getElementById('btn-title-codex');
    dom.btnReplayIntro = document.getElementById('btn-replay-intro');
    dom.btnTitleSettings = document.getElementById('btn-title-settings');
    dom.rotateHint = document.getElementById('rotate-hint');

    dom.dockScreen = document.getElementById('dock-screen');
    dom.dockKicker = document.getElementById('dock-kicker');
    dom.dockTitle = document.getElementById('dock-title');
    dom.dockRebirthBadge = document.getElementById('dock-rebirth-badge');
    dom.dockNote = document.getElementById('dock-note');
    dom.dockBank = document.getElementById('dock-bank');
    dom.statDist = document.getElementById('stat-dist');
    dom.statStars = document.getElementById('stat-stars');
    dom.statTricks = document.getElementById('stat-tricks');
    dom.statBest = document.getElementById('stat-best');
    dom.waypointSection = document.getElementById('waypoint-section');
    dom.waypointBar = document.getElementById('waypoint-bar');
    dom.shopCoreGrid = document.getElementById('shop-core-grid');
    dom.shopEraHeading = document.getElementById('shop-era-heading');
    dom.shopEraSub = document.getElementById('shop-era-sub');
    dom.shopEraEmpty = document.getElementById('shop-era-empty');
    dom.shopEraGrid = document.getElementById('shop-era-grid');
    dom.supplyGrid = document.getElementById('supply-grid');
    dom.commissionGrid = document.getElementById('commission-grid');
    dom.skinBar = document.getElementById('skin-bar');
    dom.dockTabs = document.getElementById('dock-tabs');
    dom.dockTabSupplyCnt = document.getElementById('dock-tab-supply-cnt');
    dom.dockTabCommDot = document.getElementById('dock-tab-comm-dot');
    dom.dockPaneUpgrades = document.getElementById('dock-pane-upgrades');
    dom.dockPaneSupply = document.getElementById('dock-pane-supply');
    dom.dockPaneCosmetics = document.getElementById('dock-pane-cosmetics');
    dom.btnDockClose = document.getElementById('btn-dock-close');
    dom.btnRelaunch = document.getElementById('btn-relaunch');
    dom.btnDockEndless = document.getElementById('btn-dock-endless');
    dom.btnResetSave = document.getElementById('btn-reset-save');

    dom.finaleScreen = document.getElementById('finale-screen');
    dom.finDist = document.getElementById('fin-dist');
    dom.finStars = document.getElementById('fin-stars');
    dom.finTricks = document.getElementById('fin-tricks');
    dom.finVoyages = document.getElementById('fin-voyages');
    dom.btnFinaleEndless = document.getElementById('btn-finale-endless');
    dom.btnFinaleDock = document.getElementById('btn-finale-dock');

    dom.stageClearScreen = document.getElementById('stage-clear-screen');
    dom.scKicker = document.getElementById('sc-kicker');
    dom.scTitle = document.getElementById('sc-title');
    dom.scPoem = document.getElementById('sc-poem');
    dom.scMetricLabel = document.getElementById('sc-metric-label');
    dom.scTime = document.getElementById('sc-time');
    dom.scStars = document.getElementById('sc-stars');
    dom.scWalls = document.getElementById('sc-walls');
    dom.scRelicsNum = document.getElementById('sc-relics-num');
    dom.scRelicList = document.getElementById('sc-relic-list');
    dom.scUnlockNote = document.getElementById('sc-unlock-note');
    dom.btnScDockNext = document.getElementById('btn-sc-dock-next');
    dom.btnScContinue = document.getElementById('btn-sc-continue');
    dom.btnScReplay = document.getElementById('btn-sc-replay');
  }

  function updateRebirthBadges() {
    var witnessed = window.MT.Shop && window.MT.Shop.isEndlessUnlocked();
    if (dom.titleRebirthBadge) dom.titleRebirthBadge.classList.toggle('hidden', !witnessed);
    if (dom.dockRebirthBadge) dom.dockRebirthBadge.classList.toggle('hidden', !witnessed);
    if (dom.btnPlayEndless) dom.btnPlayEndless.classList.toggle('hidden', !witnessed);
    if (dom.btnDockEndless) dom.btnDockEndless.classList.toggle('hidden', !witnessed);
  }

  function loadCoachFlags() {
    coachDone = {};
    try {
      var raw = window.localStorage && window.localStorage.getItem(coachKey);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') coachDone = parsed;
      }
    } catch (e) {}
  }

  function markCoachDone(id) {
    if (!id || coachDone[id]) return;
    coachDone[id] = true;
    try {
      if (window.localStorage) window.localStorage.setItem(coachKey, JSON.stringify(coachDone));
    } catch (e) {}
  }

  function resetCoachFlags() {
    coachDone = {};
    try {
      if (window.localStorage) window.localStorage.removeItem(coachKey);
    } catch (e) {}
  }

  function showCoachTip(text, durationMs) {
    if (!dom.controlsTip) return;
    dom.controlsTip.textContent = text;
    dom.controlsTip.classList.remove('hidden', 'fade-out');
    if (tipTimer) clearTimeout(tipTimer);
    tipTimer = setTimeout(function () {
      dom.controlsTip.classList.add('fade-out');
    }, durationMs || 4200);
  }

  function updateContextualCoach(dt, boat, eras) {
    if (window.MT.Config && window.MT.Config.EXPLORE_MODE) return;
    if (coachCooldown > 0) {
      coachCooldown -= dt;
      return;
    }
    if (eras.isFinaleActive && eras.isFinaleActive()) return;

    if (boat.hasCarved) markCoachDone('carve');
    if (boat.hasDived && (boat.runBreaches || 0) > 0) markCoachDone('dive');
    if (boat.runFlips > 0) markCoachDone('flip');
    if (boat.hasBoosted) markCoachDone('boost');
    if (boat.grindingRail || boat.runWhalesBounced > 0) markCoachDone('feature');

    var t = eras.getTime();
    var slope = eras.getSurfaceSlope(boat.x, t);
    var curEraC = eras.getCurrentEra(boat.x);

    // 第 1 关核心招牌教学：长按 D 潜入深海蓄力、松开破水冲天！
    // 第 2 关核心招牌教学：踩沉浮玄武岩浮板连跳避开岩浆，趁浮板沉没前跃起！
    if (!coachDone.basalt && curEraC && curEraC.id === 'fire_sea' && boat.x > 13960) {
      markCoachDone('basalt');
      coachCooldown = 5.4;
      showCoachTip(
        touchMode ? '跃上沉浮玄武岩浮板避开岩浆！浮板会下沉，趁沉没前按「火」连跳！' : '跃上沉浮玄武岩浮板避开岩浆！浮板会下沉，趁沉没前按 空格 / A 连跳！',
        5400
      );
      return;
    }

    if (!coachDone.dive && curEraC && curEraC.id === 'moon_sea' && boat.inWater && !boat.isDiving && boat.distanceM > 12) {
      markCoachDone('dive');
      coachCooldown = 5.4;
      showCoachTip(
        touchMode ? '长按 ↻ 潜入深海吃星流并蓄满浮力，松开瞬间破水冲天！' : '长按 D 潜入深海吃星流并蓄满浮力，松开瞬间破水冲天！',
        5200
      );
      return;
    }

    if (!coachDone.flip && !boat.inWater && boat.airTime > 0.22 && boat.airTime < 0.75) {
      markCoachDone('flip');
      coachCooldown = 5.0;
      showCoachTip(
        touchMode ? '空中按住 ↺ / ↻ 空翻，完美落地立刻回满燃料！' : '空中按住 A / D 空翻，顺坡落地回满燃料并加速！',
        4600
      );
      return;
    }

    if (!coachDone.carve && boat.inWater && slope > 0.14 && boat.distanceM > 8) {
      markCoachDone('carve');
      coachCooldown = 5.0;
      showCoachTip(
        touchMode ? '下坡按住 ↻ 压船贴面吃速！' : '下坡按住 D 压船贴面，吃满重力加速！',
        4200
      );
      return;
    }

    if (!coachDone.boost && boat.inWater && slope < -0.13 && boat.distanceM > 14) {
      markCoachDone('boost');
      coachCooldown = 5.0;
      showCoachTip(
        touchMode ? '冲上浪峰按住「火」点火跃浪腾空！' : '冲上浪峰按住 空格 / W 喷火跃浪腾空！',
        4200
      );
      return;
    }

    if (!coachDone.feature) {
      var rails = eras.getGrindRails ? eras.getGrindRails() : [];
      var whales = eras.getWhales ? eras.getWhales() : [];
      var hasRailAhead = rails.some(function (r) { return r.x0 > boat.x + 80 && r.x0 < boat.x + 560; });
      var hasWhaleAhead = whales.some(function (w) { return w.x > boat.x + 80 && w.x < boat.x + 560; });
      if (hasRailAhead) {
        markCoachDone('feature');
        coachCooldown = 5.0;
        showCoachTip('跃上前方架空滑轨：无阻飙速回气并续连技！', 4600);
      } else if (hasWhaleAhead) {
        markCoachDone('feature');
        coachCooldown = 5.0;
        showCoachTip('跃落前方发光鲸背，借力二次冲天！', 4600);
      }
    }
  }

  function pickNextBounty(boat, eraId) {
    var pool = [
      { id: 'flips',  text: '完成 2 次完美空翻',      target: 2,   reward: 40, base: boat.runFlips,       get: function (b) { return b.runFlips; } },
      { id: 'smooth', text: '顺坡切入着陆 3 次',      target: 3,   reward: 35, base: boat.runSmoothLands, get: function (b) { return b.runSmoothLands; } },
      { id: 'fever',  text: '连技 ×3 触发流光狂热',    target: 1,   reward: 50, base: boat.runFevers,      get: function (b) { return b.runFevers; } },
      { id: 'stars',  text: '沿途掠拾 45 颗星火',     target: 45,  reward: 40, base: boat.runStars,       get: function (b) { return b.runStars; } },
      { id: 'dist',   text: '单趟再向前推进 220 m',   target: 220, reward: 45, base: boat.distanceM,      get: function (b) { return b.distanceM; } }
    ];
    if (eraId === 'moon_sea') {
      if (boat.inAbyss) {
        pool.push({ id: 'school', text: '跟随银光沙丁鱼群顺流 2 次', target: 2, reward: 45, base: boat.runSchoolsPassed || 0, get: function (b) { return b.runSchoolsPassed || 0; } });
        pool.push({ id: 'manta',  text: '贴近月影蝠鲼尾流滑翔 1 次', target: 1, reward: 50, base: boat.runMantaGlides || 0, get: function (b) { return b.runMantaGlides || 0; } });
        pool.push({ id: 'angler', text: '鱼鳍冲刺震退深渊提灯鱼',   target: 1, reward: 60, base: boat.runAnglersBanished || 0, get: function (b) { return b.runAnglersBanished || 0; } });
      } else {
        pool.push({ id: 'breach', text: '潜海蓄力并破水冲天 2 次', target: 2, reward: 45, base: boat.runBreaches || 0, get: function (b) { return b.runBreaches || 0; } });
        pool.push({ id: 'smash',  text: '破水或疾驰撞碎海面浮障 2 次', target: 2, reward: 50, base: boat.runDebrisSmashed || 0, get: function (b) { return b.runDebrisSmashed || 0; } });
        pool.push({ id: 'cloud',  text: '飞入高空云带穿越星环 2 次', target: 2, reward: 55, base: boat.runCloudRings || 0, get: function (b) { return b.runCloudRings || 0; } });
        pool.push({ id: 'bell',   text: '破水跃高敲响沉海钟楼',   target: 1, reward: 50, base: boat.runBellsRung || 0, get: function (b) { return b.runBellsRung || 0; } });
        pool.push({ id: 'whale',  text: '借月下蓝鲸群飞升 2 次',   target: 2, reward: 45, base: boat.runWhalesBounced, get: function (b) { return b.runWhalesBounced; } });
      }
    }
    if (eraId === 'fire_sea') {
      pool.push({ id: 'basalt',  text: '踏沉浮玄武岩浮板连跳 3 次', target: 3, reward: 50, base: boat.runBasaltHops || 0, get: function (b) { return b.runBasaltHops || 0; } });
      pool.push({ id: 'geyser',  text: '乘间歇熔岩热柱升空 2 次',   target: 2, reward: 50, base: boat.runGeysersRidden || 0, get: function (b) { return b.runGeysersRidden || 0; } });
      pool.push({ id: 'brazier', text: '跃起电亮月陨弹坑熔炉火盆', target: 1, reward: 60, base: boat.runBraziersLit || 0, get: function (b) { return b.runBraziersLit || 0; } });
    }
    if (eraId === 'ice_winter' || eraId === 'thawed_wasteland' || eraId === 'giant_forest') {
      pool.push({ id: 'grind', text: '架空滑轨累计飙行 60 m', target: 60, reward: 55, base: Math.floor(boat.grindDistM), get: function (b) { return Math.floor(boat.grindDistM); } });
    }
    if (eraId === 'giant_forest') {
      pool.push({ id: 'vine', text: '劈开 2 道荆棘巨藤', target: 2, reward: 65, base: boat.runVinesSliced, get: function (b) { return b.runVinesSliced; } });
    }
    var prevId = activeBounty ? activeBounty.id : null;
    var filtered = pool.filter(function (item) { return item.id !== prevId; });
    var chosen = filtered[Math.floor(Math.random() * filtered.length)] || pool[0];
    activeBounty = chosen;
    renderBountyPill(boat);
  }

  function renderBountyPill(boat) {
    if (!dom.bountyPill || !activeBounty) return;
    var inFinale = window.MT.Eras && window.MT.Eras.isFinaleActive && window.MT.Eras.isFinaleActive();
    if (!running || docked || inFinale) {
      dom.bountyPill.classList.add('hidden');
      return;
    }
    var cur = Math.max(0, activeBounty.get(boat) - activeBounty.base);
    dom.bountyPill.classList.remove('hidden');
    dom.bountyText.textContent = activeBounty.text;
    dom.bountyProg.textContent = Math.min(activeBounty.target, cur) + '/' + activeBounty.target;
    dom.bountyReward.textContent = '+' + activeBounty.reward + '✦';
  }

  function updateBounty(boat, eras) {
    if (!activeBounty || (eras.isFinaleActive && eras.isFinaleActive())) return;
    var cur = Math.max(0, activeBounty.get(boat) - activeBounty.base);
    if (cur >= activeBounty.target) {
      completedBounties += 1;
      var rw = activeBounty.reward;
      boat.runStars += rw;
      window.MT.Audio.playBountyComplete();
      eras.emitRing(boat.x, boat.y - 16, '#ffe89c');
      eras.addPopup(boat.x, boat.y - 68, '✦ 委托达成！+' + rw + '✦', '#fff2b4');
      if (dom.bountyPill) {
        dom.bountyPill.classList.add('done');
        if (bountyFlashTimer) clearTimeout(bountyFlashTimer);
        bountyFlashTimer = setTimeout(function () {
          if (dom.bountyPill) dom.bountyPill.classList.remove('done');
        }, 700);
      }
      var era = eras.getCurrentEra(boat.x);
      pickNextBounty(boat, era ? era.id : 'moon_sea');
    } else {
      renderBountyPill(boat);
    }
  }

  function handlePause(shouldPause) {
    paused = !!shouldPause;
    if (paused) {
      input.left = false;
      input.right = false;
      input.boost = false;
      if (dom.tcLeft) dom.tcLeft.classList.remove('pressed');
      if (dom.tcRight) dom.tcRight.classList.remove('pressed');
      if (dom.tcBoost) dom.tcBoost.classList.remove('pressed');
      window.MT.Audio.suspend();
    } else {
      lastTime = 0;
      window.MT.Audio.resume();
    }
  }

  var mobileDrawerOpen = false;

  function isCompactMobileLayout() {
    var smallScreen = (window.innerWidth <= 920 && window.innerHeight <= 560) || window.innerWidth <= 760;
    var coarsePtr = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    return !!(touchMode || smallScreen || (coarsePtr && window.innerWidth <= 1100));
  }

  function syncMobileHudClass() {
    document.body.classList.toggle('mobile-hud', isCompactMobileLayout());
  }

  function setTouchMode(flag) {
    touchMode = !!flag;
    document.body.classList.toggle('touch-active', !!touchMode);
    syncMobileHudClass();
    if (running && !docked && touchMode) {
      dom.touchControls.classList.remove('hidden');
    } else {
      dom.touchControls.classList.add('hidden');
    }
    renderSatchelHud();
  }

  function openMobileDrawer() {
    if (!running || docked || mobileDrawerOpen || !dom.mobileDrawer) return;
    mobileDrawerOpen = true;
    docked = true;
    input.left = false; input.right = false; input.up = false; input.down = false; input.boost = false;
    input.joyX = 0; input.joyY = 0;
    window.MT.Audio.setBoosting(false, 0);
    updateHUD();
    if (dom.mobMuteState) {
      dom.mobMuteState.textContent = (window.MT.Audio && window.MT.Audio.isMuted && window.MT.Audio.isMuted()) ? '已静音' : '已开启';
    }
    dom.touchControls.classList.add('hidden');
    if (dom.satchelBar) dom.satchelBar.classList.add('hidden');
    dom.mobileDrawer.classList.remove('hidden');
    if (window.MT.Audio && window.MT.Audio.playMenuTick) window.MT.Audio.playMenuTick();
  }

  function closeMobileDrawer(resumeWorld) {
    if (!mobileDrawerOpen) return;
    mobileDrawerOpen = false;
    if (dom.mobileDrawer) dom.mobileDrawer.classList.add('hidden');
    if (resumeWorld !== false) {
      docked = false;
      setTouchMode(touchMode);
      if (window.MT.Audio && window.MT.Audio.playMenuTick) window.MT.Audio.playMenuTick();
    } else {
      docked = false;
    }
  }

  function showEraBanner(kicker, title, sub, durationMs) {
    dom.eraBannerKicker.textContent = kicker;
    dom.eraBannerTitle.textContent = title;
    dom.eraBannerSub.textContent = sub;
    dom.eraBanner.classList.remove('hidden');
    requestAnimationFrame(function () { dom.eraBanner.classList.add('show'); });
    if (bannerTimer) clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () { dom.eraBanner.classList.remove('show'); }, durationMs || 4600);
  }

  function renderWaypoints() {
    var shop = window.MT.Shop;
    var singleSea = window.MT.Config.SINGLE_SCENE_MODE === 'moon_sea';
    var eras = window.MT.Config.ERAS || [];
    var selected = shop.getSelectedStartEra();
    var unlockedCount = shop.getUnlockedEraCount();
    dom.waypointBar.innerHTML = '';

    // v13 开放双海域模式：解锁《霜穹冰海》后展示跨海切航栏，随时在月潮之海与霜穹冰海间自由切换！
    if (window.MT.Config && window.MT.Config.EXPLORE_MODE) {
      dom.btnRelaunch.textContent = '继续探索';
      var frostReady = window.MT.Shop && window.MT.Shop.isFrostUnlocked && window.MT.Shop.isFrostUnlocked();
      if (!frostReady) {
        dom.waypointSection.classList.add('hidden');
        return;
      }
      dom.waypointSection.classList.remove('hidden');
      dom.waypointBar.innerHTML = '';
      var curRealm = (window.MT.Eras && window.MT.Eras.getActiveRealm) ? window.MT.Eras.getActiveRealm() : 'moon_sea';
      [
        { id: 'moon_sea', icon: '◐', label: '第一海域 · 月潮之海', spawnX: 520, cls: 'moon-realm' },
        { id: 'frost_sea', icon: '❄', label: '第二海域 · 霜穹冰海', spawnX: 540, cls: 'frost-realm' }
      ].forEach(function (rm) {
        var isCur = curRealm === rm.id;
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'wp-btn waypoint-btn ' + rm.cls + (isCur ? ' selected active' : '');
        b.innerHTML = '<span>' + rm.icon + ' ' + rm.label + '</span>' + (isCur ? '<span class="wp-now-tag">当前</span>' : '');
        b.addEventListener('click', function () {
          if (curRealm !== rm.id) {
            resumeExploreFromDock();
            switchRealm(rm.id, rm.spawnX);
          }
        });
        dom.waypointBar.appendChild(b);
      });
      return;
    }

    if (singleSea) {
      dom.waypointSection.classList.remove('hidden');
      var curSeaMode = shop.getSelectedSeaStart ? shop.getSelectedSeaStart() : 'surface';
      var seaRoutes = [
        { id: 'surface', label: '✦ 第一幕 · 暮光浅海启航' },
        { id: 'abyss',   label: '◈ 第四幕 · 落月撞击深潜' }
      ];
      seaRoutes.forEach(function (rt) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'wp-btn' + (curSeaMode === rt.id ? ' selected' : '');
        btn.textContent = rt.label;
        btn.addEventListener('click', function () {
          if (shop.setSelectedSeaStart) shop.setSelectedSeaStart(rt.id);
          window.MT.Audio.playHookCatch();
          renderWaypoints();
        });
        dom.waypointBar.appendChild(btn);
      });
      dom.btnRelaunch.textContent = curSeaMode === 'abyss' ? '直入落月撞击 · 深海避难' : '再次启航';
      return;
    }

    if (unlockedCount <= 1) {
      dom.waypointSection.classList.add('hidden');
      dom.btnRelaunch.textContent = '再次启航';
      return;
    }

    dom.waypointSection.classList.remove('hidden');
    eras.forEach(function (era) {
      if (!shop.isEraUnlocked(era.id)) return;
      var cleared = shop.isStageCleared && shop.isStageCleared(era.id);
      var rStat = window.MT.LevelEngine && window.MT.LevelEngine.getRelicStatus ? window.MT.LevelEngine.getRelicStatus(era.id) : null;
      var relicTag = (rStat && rStat.total > 0 && (cleared || rStat.collected > 0)) ? (' ' + rStat.collected + '/' + rStat.total) : '';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wp-btn' + (selected.id === era.id ? ' selected' : '') + (cleared ? ' cleared' : '');
      btn.textContent = (cleared ? '★ ' : '✦ ') + era.shortName + relicTag;
      btn.addEventListener('click', function () {
        if (shop.selectStartEra(era.id)) {
          window.MT.Audio.playHookCatch();
          renderWaypoints();
          dom.btnRelaunch.textContent = '从「' + era.shortName + '」出发';
        }
      });
      dom.waypointBar.appendChild(btn);
    });

    if (unlockedCount < eras.length) {
      var fogBtn = document.createElement('button');
      fogBtn.type = 'button';
      fogBtn.className = 'wp-btn mystery';
      fogBtn.disabled = true;
      fogBtn.textContent = '？ 未知彼端';
      dom.waypointBar.appendChild(fogBtn);
    }

    dom.btnRelaunch.textContent = '从「' + selected.shortName + '」出发';
  }

  function buildShopCard(item, justBoughtId) {
    var shop = window.MT.Shop;
    var lv = shop.getLevel(item.id);
    var cost = shop.getNextCost(item.id);
    var maxed = cost === null;
    var affordable = shop.canBuy(item.id);

    var card = document.createElement('div');
    card.setAttribute('role', 'button');
    card.tabIndex = 0;
    card.className = 'visual-tile'
      + (affordable && !maxed ? ' tile-ready' : '')
      + (maxed ? ' tile-active' : '')
      + (justBoughtId === item.id ? ' bought' : '');

    var pipsHtml = '';
    for (var i = 0; i < item.maxLevel; i++) {
      pipsHtml += '<i class="' + (i < lv ? 'filled' : '') + '"></i>';
    }
    var cornerBadge = maxed
      ? '<span class="tile-corner-badge mint">MAX</span>'
      : (affordable ? ('<span class="tile-corner-badge gold">' + cost + '✦</span>') : ('<span class="tile-corner-badge">' + cost + '✦</span>'));

    card.innerHTML =
      '<div class="tile-visual-stage">' +
        getShopItemSvg(item.id) +
        cornerBadge +
      '</div>' +
      '<div class="tile-name">' + item.name + '</div>' +
      '<div class="tile-foot-row"><span class="tile-pips">' + pipsHtml + '</span><span>Lv.' + lv + '</span></div>';

    card.addEventListener('click', function () {
      openShopItemDetail(item);
    });
    return card;
  }

  function renderShopGrid(justBoughtId) {
    var shop = window.MT.Shop;
    var items = window.MT.Config.SHOP_ITEMS || [];

    dom.dockBank.textContent = String(shop.getBank());
    dom.starCount.textContent = String(shop.getBank());
    dom.shopCoreGrid.innerHTML = '';
    dom.shopEraGrid.innerHTML = '';

    var singleSea = window.MT.Config.SINGLE_SCENE_MODE === 'moon_sea';
    if (dom.shopEraHeading) {
      dom.shopEraHeading.textContent = singleSea ? '二 · 月潮海洋流派改装' : '二 · 生态改装图纸';
    }
    if (dom.shopEraSub) {
      dom.shopEraSub.textContent = singleSea
        ? '深潜 · 风帆 · 声呐 · 破冰'
        : '随远航见闻逐步构思';
    }
    dom.shopEraGrid.classList.toggle('shop-grid-ocean', singleSea);
    dom.shopEraGrid.classList.toggle('shop-grid-era', !singleSea);

    var visibleEraCount = 0;
    items.forEach(function (item) {
      var cat = item.category || 'era';
      if (cat === 'core') {
        dom.shopCoreGrid.appendChild(buildShopCard(item, justBoughtId));
      } else if (singleSea && cat === 'ocean') {
        visibleEraCount++;
        dom.shopEraGrid.appendChild(buildShopCard(item, justBoughtId));
      } else if (!singleSea && cat === 'era' && shop.isBlueprintUnlocked(item.id)) {
        visibleEraCount++;
        dom.shopEraGrid.appendChild(buildShopCard(item, justBoughtId));
      }
    });

    if (dom.shopEraEmpty) {
      dom.shopEraEmpty.classList.toggle('hidden', visibleEraCount > 0);
    }
    dom.shopEraGrid.classList.toggle('hidden', visibleEraCount === 0);
  }

  function openDock(reason) {
    if (docked) return;
    docked = true;
    input.left = false;
    input.right = false;
    input.up = false;
    input.down = false;
    input.boost = false;
    input.joyX = 0;
    input.joyY = 0;
    window.MT.Audio.setBoosting(false, 0);
    window.MT.Audio.setGrinding(false, null, 0);
    if (window.MT.Audio.setUnderwater) window.MT.Audio.setUnderwater(0);

    var boat = window.MT.Physics.getBoat();
    var shop = window.MT.Shop;
    var wasEndless = window.MT.Eras.isEndlessMode && window.MT.Eras.isEndlessMode();
    if (reason !== 'from_finale') {
      shop.depositRun(boat.runStars, boat.distanceM, boat.reachedEras, wasEndless);
      if (window.MT.Config && window.MT.Config.EXPLORE_MODE) {
        boat.runStars = 0;
        boat.hull = boat.maxHull;
        boat.fuel = window.MT.Config.SURF.MAX_FUEL;
        boat.breath = 1.0;
        if (reason === 'hull_broken') {
          var homeX2 = (window.MT.Config.WORLD_CYCLE && window.MT.Config.WORLD_CYCLE.HOME_X) || 520;
          boat.x = homeX2;
          boat.y = window.MT.Eras.getSurfaceY(homeX2, window.MT.Eras.getTime());
          boat.vx = 0; boat.vy = 0;
          boat.isDiving = false; boat.inAbyss = false;
          window.MT.RenderWorld.snapCameraTo(boat.x, boat.y);
        }
      }
    }
    updateRebirthBadges();

    if (reason === 'heat_broken') {
      dom.dockKicker.textContent = '火海高温烤毁船底 · 自动返港';
      dom.dockTitle.textContent = '为木舟焊上隔热底壳';
      dom.dockNote.textContent = '购买「黑曜石隔热底壳」即可抵御火海灼烤，还能把熔岩热柱化作升空跳台。';
    } else if (reason === 'cold_broken') {
      dom.dockKicker.textContent = '尘冬极寒冻损船体 · 自动返港';
      dom.dockTitle.textContent = '给木舟裹上厚棉被！';
      dom.dockNote.textContent = '大火熄灭后迎来尘冬冰原！买床「补丁厚棉被 & 暖炉」就能抵御严寒并在冰川疾驰。';
    } else if (reason === 'rough_broken') {
      dom.dockKicker.textContent = '荒土剧烈颠簸散架 · 自动返港';
      dom.dockTitle.textContent = '为船底焊上黄铜弹簧滑橇';
      dom.dockNote.textContent = '融冰后的陨石荒土坑洼剧烈！装上「黄铜弹簧抗震滑橇」可减震并把颠簸化作高弹回跃。';
    } else if (reason === 'vine_broken') {
      dom.dockKicker.textContent = '林海荆棘巨藤缠损 · 自动返港';
      dom.dockTitle.textContent = '锻造破藤鎏金船首！';
      dom.dockNote.textContent = '巨木林海垂落着坚韧荆棘藤帘！锻造「破藤鎏金船首」即可一往无前劈藤加速并爆出星火。';
    } else if (reason === 'harbor') {
      dom.dockKicker.textContent = '暮光灯塔港 · 泊船整备';
      dom.dockTitle.textContent = '已系缆于灯塔港';
      dom.dockNote.textContent = '木舟已修补如新、燃料与气息回满。改装完毕后点击「继续探索」，将原地解缆无缝回到此刻的海面。';
    } else if (reason === 'hull_broken') {
      dom.dockKicker.textContent = window.MT.Config.EXPLORE_MODE ? '船体受损 · 拖航归港' : '船体耐久耗尽 · 自动返港';
      dom.dockTitle.textContent = window.MT.Config.EXPLORE_MODE ? '已护航回暮光灯塔港' : '暮光船坞 · 整备改装';
      dom.dockNote.textContent = window.MT.Config.EXPLORE_MODE
        ? '已为你修补木舟并保留当前天象与全部探索进度，整备后即可再次启航。'
        : '加固船体或升级推进/滑翔装备，也可选择下方已解锁的纪元驿站直达出发。';
    } else {
      dom.dockKicker.textContent = '暮光船坞 · 整备工坊';
      dom.dockTitle.textContent = '暂泊暮光船坞';
      dom.dockNote.textContent = window.MT.Config.SINGLE_SCENE_MODE === 'moon_sea'
        ? '星火强化潜艇 · 交付邮票换涂装'
        : (shop.getUnlockedBlueprintCount() > 0
          ? '每件生态改装件都会在对应地貌自动展开，在水面则自动收纳，保持木舟轻盈清爽。'
          : '先用沿途拾得的星火强化推进、船体与拾光星环，继续驶向海平线彼端探索未知。');
    }

    var dockSum = document.querySelector('.dock-summary');
    if (window.MT.Config && window.MT.Config.EXPLORE_MODE) {
      if (dockSum) {
        var cpD = shop.getCodexProgress ? shop.getCodexProgress() : { found: 0, total: 26, relicsFound: 0, relicsTotal: 9 };
        var curR2 = (window.MT.Eras && window.MT.Eras.getActiveRealm) ? window.MT.Eras.getActiveRealm() : 'moon_sea';
        var shN = curR2 === 'frost_sea'
          ? ((window.MT.IceShrines && window.MT.IceShrines.getAwakenedCount) ? window.MT.IceShrines.getAwakenedCount() : (shop.getFrostShrineCount ? shop.getFrostShrineCount() : 0))
          : ((window.MT.Shrines && window.MT.Shrines.getAwakenedCount) ? window.MT.Shrines.getAwakenedCount() : (shop.getShrineCount ? shop.getShrineCount() : 0));
        var sTot = shop.getSatchelTotalCount ? shop.getSatchelTotalCount() : 0;
        dockSum.innerHTML =
          '<span>' + (curR2 === 'frost_sea' ? '冰海古碑' : '月潮古碑') + ' <strong>' + shN + ' / 3</strong></span>' +
          '<span>博物手记 <strong>' + cpD.found + ' / ' + cpD.total + '</strong></span>' +
          '<span>沉海遗物 <strong>' + cpD.relicsFound + ' / ' + cpD.relicsTotal + '</strong></span>' +
          '<span>航海行囊 <strong>' + sTot + ' / 9</strong></span>';
      }
    } else {
      dom.statDist.textContent = boat.distanceM + ' m';
      dom.statStars.textContent = '+' + boat.runStars + ' ✦';
      dom.statTricks.textContent = String(boat.runTricks);
      dom.statBest.textContent = wasEndless
        ? ('无尽 ' + shop.getBestEndlessDist() + ' m')
        : (shop.getBestDist() + ' m');
    }

    if (dom.btnResetSave) {
      dom.btnResetSave.classList.remove('arming');
      dom.btnResetSave.textContent = '重置航图';
    }
    renderWaypoints();
    renderShopGrid(null);
    renderCommissionsAndSkins();
    dom.touchControls.classList.add('hidden');
    if (dom.bountyPill) dom.bountyPill.classList.add('hidden');
    if (dom.climaxBarWrap) dom.climaxBarWrap.classList.add('hidden');
    if (dom.stageClearScreen) dom.stageClearScreen.classList.add('hidden');
    dom.finaleScreen.classList.add('hidden');
    if (dom.satchelBar) dom.satchelBar.classList.add('hidden');
    dom.dockScreen.classList.remove('hidden');
  }

  function formatStageTime(sec) {
    var s = Math.max(0, Number(sec) || 0);
    var mins = Math.floor(s / 60);
    var rem = s - mins * 60;
    var secStr = rem < 10 ? ('0' + rem.toFixed(1)) : rem.toFixed(1);
    return (mins < 10 ? ('0' + mins) : String(mins)) + ':' + secStr;
  }

  function openStageClearCard(summary) {
    if (docked) return;
    docked = true;
    input.left = false;
    input.right = false;
    input.up = false;
    input.down = false;
    input.boost = false;
    input.joyX = 0;
    input.joyY = 0;
    window.MT.Audio.setBoosting(false, 0);
    window.MT.Audio.setIceScrape(0, false);
    window.MT.Audio.setGrinding(false, null, 0);
    if (window.MT.Audio.setUnderwater) window.MT.Audio.setUnderwater(0);
    if (window.MT.Audio.setClimaxTension) window.MT.Audio.setClimaxTension(0);

    activeStageClear = summary || { eraId: 'moon_sea', eraName: '月潮之海', nextEraId: 'fire_sea', nextEraName: '陨落火海', nextBlueprintName: '黑曜石隔热壳' };
    var boat = window.MT.Physics.getBoat();
    var shop = window.MT.Shop;
    var curEraId = activeStageClear.eraId || 'moon_sea';
    var curEraName = activeStageClear.eraName || '月潮之海';
    var nextEraId = activeStageClear.nextEraId || 'fire_sea';
    var nextEraName = activeStageClear.nextEraName || '陨落火海';
    var nextBpName = activeStageClear.nextBlueprintName || '黑曜石隔热壳';

    var isSingleClear = !!activeStageClear.singleSceneClear;
    var newlyUnlockedNext = isSingleClear ? shop.markRebirthWitnessed() : shop.unlockEra(nextEraId);
    var clearRec = shop.recordStageClear(curEraId, activeStageClear.timeSec || 0);
    shop.depositRun(boat.runStars, boat.distanceM, boat.reachedEras, false);
    updateRebirthBadges();

    if (dom.scKicker && activeStageClear.kicker) dom.scKicker.textContent = activeStageClear.kicker;
    if (dom.scTitle && activeStageClear.stageTitle) dom.scTitle.textContent = activeStageClear.stageTitle;
    if (dom.scPoem && activeStageClear.stagePoem) dom.scPoem.innerHTML = activeStageClear.stagePoem;
    if (dom.scMetricLabel && activeStageClear.clearStatLabel) dom.scMetricLabel.textContent = activeStageClear.clearStatLabel;

    dom.scTime.textContent = formatStageTime(activeStageClear.timeSec || 0) + (clearRec.isBest ? ' ✦新纪录' : '');
    dom.scStars.textContent = '+' + boat.runStars + ' ✦';
    dom.scWalls.textContent = activeStageClear.clearStatValue || (String(activeStageClear.wallsCleared || 0) + ' 道');

    var rList = activeStageClear.relics || [];
    var ownedCount = 0;
    dom.scRelicList.innerHTML = '';
    rList.forEach(function (r) {
      if (r.owned) ownedCount++;
      var chip = document.createElement('span');
      chip.className = 'sc-relic-chip' + (r.owned ? ' owned' : '');
      chip.textContent = r.owned ? ('◈ ' + r.name) : ('◇ ？？？ · ' + r.hint);
      dom.scRelicList.appendChild(chip);
    });
    dom.scRelicsNum.textContent = ownedCount + '/' + Math.max(3, rList.length);

    if (dom.scUnlockNote) {
      if (isSingleClear) {
        dom.scUnlockNote.textContent = '✦ 已永久解锁「无尽月潮漫游」：四幕海洋天象昼夜循环，自在御风飙分！';
      } else {
        dom.scUnlockNote.textContent = newlyUnlockedNext
          ? ('✦ 已探明新地貌「' + nextEraName + '」· 船坞构思「' + nextBpName + '」图纸')
          : ('✦ 可回港整备后从「' + nextEraName + '」启航，或直接续航冲入下一关');
      }
    }
    if (dom.btnScDockNext) dom.btnScDockNext.textContent = isSingleClear ? '返回暮光船坞整备' : ('回港整备 · 启航' + nextEraName);
    if (dom.btnScContinue) dom.btnScContinue.textContent = isSingleClear ? '启程 · 无尽月潮漫游' : ('直接冲进' + nextEraName);
    if (dom.btnScReplay) dom.btnScReplay.textContent = '重游' + curEraName;

    dom.touchControls.classList.add('hidden');
    if (dom.bountyPill) dom.bountyPill.classList.add('hidden');
    if (dom.climaxBarWrap) dom.climaxBarWrap.classList.add('hidden');
    dom.hudTop.classList.add('hidden');
    dom.stageClearScreen.classList.remove('hidden');
  }

  function resumeExploreFromDock() {
    var boat = window.MT.Physics.getBoat();
    window.MT.Physics.refreshStats();
    boat.hull = boat.maxHull;
    boat.fuel = window.MT.Config.SURF.MAX_FUEL;
    boat.breath = 1.0;
    boat.vx = 0;
    boat.vy = 0;
    var curR = (window.MT.Eras && window.MT.Eras.getActiveRealm) ? window.MT.Eras.getActiveRealm() : 'moon_sea';
    var pCur = window.MT.LevelEngine && window.MT.LevelEngine.getPlugin(curR);
    if (pCur && typeof pCur.resetHarborCooldown === 'function') pCur.resetHarborCooldown();

    docked = false;
    input.left = false; input.right = false; input.up = false; input.down = false; input.boost = false;
    input.joyX = 0; input.joyY = 0;
    dom.dockScreen.classList.add('hidden');
    dom.hudTop.classList.remove('hidden');
    setTouchMode(touchMode);
    window.MT.Audio.playHookCatch();
    updateHUD();
  }

  function getShopItemSvg(id) {
    var c1 = '#ffe8a4', c2 = '#9ef2ff';
    var m = {
      rocket:       '<path d="M5 14l4-6 10-3-3 10-6 4-2-3-3-2z" fill="none" stroke="' + c1 + '" stroke-width="1.6" stroke-linejoin="round"/><path d="M4 18l3-3" stroke="' + c2 + '" stroke-width="1.6" stroke-linecap="round"/>',
      hull:         '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3z" fill="none" stroke="' + c1 + '" stroke-width="1.6" stroke-linejoin="round"/>',
      magnet:       '<path d="M7 5v7a5 5 0 0010 0V5" fill="none" stroke="' + c2 + '" stroke-width="2" stroke-linecap="round"/><path d="M6 6h3M15 6h3" stroke="' + c1 + '" stroke-width="2.2"/>',
      deep_fins:    '<ellipse cx="13" cy="12" rx="7" ry="4.5" fill="none" stroke="' + c2 + '" stroke-width="1.6"/><path d="M3 9v6M6 12h-3M11 16.5h5" stroke="' + c1 + '" stroke-width="1.6" stroke-linecap="round"/>',
      sky_sail:     '<path d="M5 17C8 8 15 5 20 7c-3 5-7 8-15 10z" fill="none" stroke="' + c1 + '" stroke-width="1.6" stroke-linejoin="round"/>',
      tide_sonar:   '<circle cx="12" cy="12" r="2.2" fill="' + c1 + '"/><circle cx="12" cy="12" r="6" fill="none" stroke="' + c2 + '" stroke-width="1.4"/><circle cx="12" cy="12" r="9.5" fill="none" stroke="' + c2 + '" stroke-width="1.1" stroke-dasharray="3 2"/>',
      warm_breaker: '<path d="M14 5a7 7 0 010 14" fill="none" stroke="' + c1 + '" stroke-width="2.4" stroke-linecap="round"/><path d="M5 9l4 3-4 3M10 12h4" stroke="' + c2 + '" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>'
    };
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (m[id] || m.hull) + '</svg>';
  }

  // 古碑纯图解流程图 SVG（一眼看懂解谜动作，告别大段说明文字！）
  function getShrineDiagramSvg(kind, awake) {
    var g = awake ? '#9efce8' : '#ffe89e';
    var b = '#9ef2ff';
    var dim = 'rgba(220,242,255,0.45)';
    if (kind === 'fish_rings') {
      return '<svg viewBox="0 0 180 56" aria-hidden="true">' +
        '<ellipse cx="24" cy="28" rx="14" ry="8" fill="none" stroke="' + g + '" stroke-width="1.8"/>' +
        '<circle cx="30" cy="27" r="2.2" fill="' + b + '"/>' +
        '<path d="M44 24c4-2 8-2 12 0-4 2-8 2-12 0zm0 8c4-2 8-2 12 0-4 2-8 2-12 0z" fill="' + b + '"/>' +
        '<path d="M62 28h16m-4-4l4 4-4 4" fill="none" stroke="' + dim + '" stroke-width="1.6" stroke-linecap="round"/>' +
        '<ellipse cx="94" cy="28" rx="6" ry="17" fill="none" stroke="' + b + '" stroke-width="2.2"/>' +
        '<ellipse cx="116" cy="28" rx="6" ry="17" fill="none" stroke="' + g + '" stroke-width="2.2"/>' +
        '<path d="M128 28h14m-4-4l4 4-4 4" fill="none" stroke="' + g + '" stroke-width="1.6" stroke-linecap="round"/>' +
        '<path d="M150 46V20a8 8 0 0116 0v26z" fill="none" stroke="' + g + '" stroke-width="2"/>' +
        '<circle cx="158" cy="22" r="3" fill="' + g + '"/>' +
        '</svg>';
    }
    if (kind === 'vault_motes') {
      return '<svg viewBox="0 0 180 56" aria-hidden="true">' +
        '<circle cx="24" cy="18" r="9" fill="none" stroke="' + g + '" stroke-width="1.8"/>' +
        '<path d="M24 30v12m-4-4l4 4 4-4" fill="none" stroke="' + g + '" stroke-width="1.6" stroke-linecap="round"/>' +
        '<path d="M42 28h12" stroke="' + dim + '" stroke-width="1.4" stroke-dasharray="3 3"/>' +
        '<circle cx="68" cy="20" r="4" fill="' + g + '"/><circle cx="82" cy="34" r="4" fill="' + g + '"/><circle cx="96" cy="20" r="4" fill="' + g + '"/>' +
        '<path d="M108 28h26m-5-4l5 4-5 4" fill="none" stroke="' + b + '" stroke-width="1.8" stroke-linecap="round"/>' +
        '<path d="M148 46V20a8 8 0 0116 0v26z" fill="none" stroke="' + g + '" stroke-width="2"/>' +
        '<circle cx="156" cy="22" r="2.6" fill="' + g + '"/><circle cx="156" cy="30" r="2.2" fill="' + g + '"/><circle cx="156" cy="38" r="2.2" fill="' + g + '"/>' +
        '</svg>';
    }
    if (kind === 'echo_duet') {
      return '<svg viewBox="0 0 180 56" aria-hidden="true">' +
        '<circle cx="38" cy="28" r="20" fill="none" stroke="' + dim + '" stroke-width="1.3" stroke-dasharray="4 3"/>' +
        '<circle cx="38" cy="28" r="12" fill="none" stroke="' + g + '" stroke-width="2.2"/>' +
        '<text x="38" y="32" text-anchor="middle" font-size="12" font-weight="700" fill="' + g + '">Q</text>' +
        '<path d="M68 28h20m-4-4l4 4-4 4" fill="none" stroke="' + b + '" stroke-width="1.6" stroke-linecap="round"/>' +
        '<circle cx="104" cy="28" r="4" fill="' + g + '"/><circle cx="118" cy="28" r="4" fill="' + g + '"/><circle cx="132" cy="28" r="4" fill="' + g + '"/>' +
        '<path d="M148 46V20a8 8 0 0116 0v26z" fill="none" stroke="' + g + '" stroke-width="2"/>' +
        '<circle cx="156" cy="22" r="3" fill="' + g + '"/>' +
        '</svg>';
    }
    if (kind === 'narwhal_strike') {
      return '<svg viewBox="0 0 180 56" aria-hidden="true">' +
        '<circle cx="24" cy="28" r="11" fill="none" stroke="' + g + '" stroke-width="1.8"/>' +
        '<text x="24" y="32" text-anchor="middle" font-size="11" font-weight="700" fill="' + g + '">Q</text>' +
        '<path d="M44 28h12" stroke="' + dim + '" stroke-width="1.5"/>' +
        '<path d="M64 31c4-8 14-10 24-6l20-3-18 6c-6 4-16 6-26 3z" fill="none" stroke="' + b + '" stroke-width="1.8"/>' +
        '<path d="M114 28h20m-4-4l4 4-4 4" fill="none" stroke="' + g + '" stroke-width="1.6" stroke-linecap="round"/>' +
        '<path d="M144 46l4-24 8-8 8 8 4 24z" fill="none" stroke="' + b + '" stroke-width="1.8" stroke-dasharray="3 2"/>' +
        '<path d="M150 46V22a6 6 0 0112 0v24z" fill="none" stroke="' + g + '" stroke-width="2"/>' +
        '</svg>';
    }
    // prism_2 / prism_3
    var pCnt = kind === 'prism_3' ? 3 : 2;
    return '<svg viewBox="0 0 180 56" aria-hidden="true">' +
      '<path d="M26 4v26l34 10 38-18' + (pCnt === 3 ? ' 30 12 22-8' : ' 52 4') + '" fill="none" stroke="' + b + '" stroke-width="2.4" stroke-linecap="round"/>' +
      '<polygon points="26,22 33,30 26,38 19,30" fill="' + g + '"/>' +
      '<polygon points="60,32 67,40 60,48 53,40" fill="' + g + '"/>' +
      (pCnt === 3 ? '<polygon points="98,14 105,22 98,30 91,22" fill="' + g + '"/>' : '') +
      '<text x="60" y="18" text-anchor="middle" font-size="10" font-weight="700" fill="' + g + '">Q转</text>' +
      '<path d="M148 46V20a8 8 0 0116 0v26z" fill="none" stroke="' + g + '" stroke-width="2"/>' +
      '<circle cx="156" cy="22" r="3" fill="' + g + '"/>' +
      '</svg>';
  }

  function getCodexSvg(icon, found) {
    var col = found ? '#ffe8a4' : 'rgba(182, 198, 222, 0.32)';
    var col2 = found ? '#9ef2ff' : 'rgba(156, 174, 202, 0.24)';
    var map = {
      watch:   '<circle cx="12" cy="13" r="7" fill="none" stroke="' + col + '" stroke-width="1.6"/><path d="M9 3h6M12 3v3M12 13V9M12 13l3 2" stroke="' + col + '" stroke-width="1.5" stroke-linecap="round"/>',
      flute:   '<path d="M4 18L19 6" stroke="' + col + '" stroke-width="2.4" stroke-linecap="round"/><circle cx="9" cy="14" r="1.2" fill="' + col2 + '"/><circle cx="13" cy="11" r="1.2" fill="' + col2 + '"/><circle cx="16" cy="8.5" r="1.2" fill="' + col2 + '"/>',
      lantern: '<path d="M9 5h6M12 3v2M8 8h8l1 8H7l1-8zM9 19h6" fill="none" stroke="' + col + '" stroke-width="1.5" stroke-linejoin="round"/><circle cx="12" cy="12" r="2.2" fill="' + col + '"/>',
      crystal: '<path d="M12 3l4.5 7-4.5 11-4.5-11L12 3z" fill="none" stroke="' + col2 + '" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 3v18" stroke="' + col + '" stroke-width="1.1"/>',
      bell:    '<path d="M12 4v2M7 16c0-4 1.8-8 5-8s5 4 5 8H7zM10.5 18.5a1.5 1.5 0 003 0" fill="none" stroke="' + col + '" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
      sardine: '<path d="M5 10c4-3 8-3 12 0-4 3-8 3-12 0zm12 0l3-2v4l-3-2zM3 16c3-2 6-2 9 0-3 2-6 2-9 0zm9 0l2.5-1.5v3L12 16z" fill="' + col2 + '"/>',
      manta:   '<path d="M12 5c2.5 4 6 6.5 9 7-4 1-6.5 2.5-9 6-2.5-3.5-5-5-9-6 3-.5 6.5-3 9-7zM12 17v4" fill="none" stroke="' + col2 + '" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>',
      jelly:   '<path d="M6 12a6 6 0 0112 0H6z" fill="none" stroke="' + col2 + '" stroke-width="1.6"/><path d="M8 12v7M11 12v8M14 12v7M16.5 12v6" stroke="' + col + '" stroke-width="1.2" stroke-linecap="round"/>',
      angler:  '<ellipse cx="13" cy="14" rx="6" ry="5" fill="none" stroke="' + col2 + '" stroke-width="1.5"/><path d="M19 14l3-3v6l-3-3zM12 9C10 5 6 5 5 9" fill="none" stroke="' + col2 + '" stroke-width="1.4" stroke-linecap="round"/><circle cx="5" cy="10" r="1.8" fill="' + col + '"/>',
      kelp:    '<path d="M9 20c-1-5 2-9 0-15M15 20c1-5-2-9 0-14" fill="none" stroke="' + col2 + '" stroke-width="1.6" stroke-linecap="round"/><circle cx="8" cy="10" r="1.6" fill="' + col + '"/><circle cx="16" cy="9" r="1.6" fill="' + col + '"/>',
      whale:       '<path d="M4 14c1-5 5-7 10-6 2.5.5 4 2.5 5 4l2-3v6l-2-2c-2 2.5-5 3.5-9 3.5-3.5 0-5.5-1-6-2.5z" fill="none" stroke="' + col2 + '" stroke-width="1.6" stroke-linejoin="round"/><circle cx="8" cy="12" r="1" fill="' + col + '"/>',
      wonder_boil: '<path d="M3 10q4.5-3 9 0t9 0" fill="none" stroke="' + col + '" stroke-width="1.6"/><circle cx="12" cy="15" r="3.4" fill="none" stroke="' + col + '" stroke-width="1.5"/><path d="M12 12v6M9.5 14l5 2" stroke="' + col2 + '" stroke-width="1.1"/>',
      wonder_ash:  '<path d="M4 11h16M6 15h12M9 19h6" stroke="' + col2 + '" stroke-width="1.5" stroke-linecap="round"/><circle cx="12" cy="7" r="2.6" fill="none" stroke="' + col + '" stroke-width="1.4"/>',
      wonder_dawn:   '<path d="M3 16h18" stroke="' + col2 + '" stroke-width="1.5" stroke-linecap="round"/><path d="M7 16a5 5 0 0110 0" fill="none" stroke="' + col + '" stroke-width="1.6"/><path d="M12 6v3M6.5 9.5l2 2M17.5 9.5l-2 2" stroke="' + col + '" stroke-width="1.4" stroke-linecap="round"/>',
      wonder_harbor:          '<path d="M9 19l1-10h4l1 10M8 19h8M10 9V6h4v3" fill="none" stroke="' + col + '" stroke-width="1.5" stroke-linejoin="round"/><path d="M4 8l5-1M20 8l-5-1M5 5l4 1M19 5l-4 1" stroke="' + col2 + '" stroke-width="1.3" stroke-linecap="round"/>',
      ice_compass:            '<circle cx="12" cy="12" r="7.5" fill="none" stroke="' + col + '" stroke-width="1.5"/><path d="M12 6l2.2 6-2.2 6-2.2-6L12 6z" fill="none" stroke="' + col2 + '" stroke-width="1.4"/>',
      ice_tusk:               '<path d="M5 17L19 6" stroke="' + col2 + '" stroke-width="2.4" stroke-linecap="round"/><path d="M8 14.5l2 1.2M12 11.5l2 1.2M15.5 8.8l1.6 1" stroke="' + col + '" stroke-width="1.2"/>',
      ice_prism:              '<path d="M12 3l6 9-6 9-6-9 6-9z" fill="none" stroke="' + col2 + '" stroke-width="1.6" stroke-linejoin="round"/><path d="M3 10l6 2M21 14l-6-2" stroke="' + col + '" stroke-width="1.3" stroke-linecap="round"/>',
      ice_lantern:            '<path d="M9 5h6M8 8h8l1 8H7l1-8zM9 19h6" fill="none" stroke="' + col2 + '" stroke-width="1.5"/><circle cx="12" cy="12" r="2.2" fill="' + col + '"/>',
      sea_angel:              '<ellipse cx="12" cy="12" rx="3" ry="6.5" fill="none" stroke="' + col2 + '" stroke-width="1.4"/><path d="M9 11c-3-2-5-1-5 1s2 2 5 1M15 11c3-2 5-1 5 1s-2 2-5 1" fill="none" stroke="' + col2 + '" stroke-width="1.3"/><circle cx="12" cy="10.5" r="1.4" fill="' + col + '"/>',
      aurora_jelly:           '<path d="M6 11a6 6 0 0112 0H6z" fill="none" stroke="' + col2 + '" stroke-width="1.6"/><path d="M8 11v7M12 11v9M16 11v7" stroke="' + col + '" stroke-width="1.2" stroke-linecap="round"/>',
      narwhal:                '<path d="M4 14c1.5-4 5-5.5 9-4.5 2 .5 3 2 3.5 3.5l5-1.5-4.5 2.8c-2 2-5 2.8-8.5 2.5-2.5-.2-4-1-4.5-2.8z" fill="none" stroke="' + col2 + '" stroke-width="1.5" stroke-linejoin="round"/>',
      ice_turtle:             '<path d="M5 15c1-5 5-7 9-6 2.5.6 4 2.5 5 5H5z" fill="none" stroke="' + col2 + '" stroke-width="1.6" stroke-linejoin="round"/><path d="M9 9l2-3 2 3" fill="none" stroke="' + col + '" stroke-width="1.3"/>',
      wonder_polar_mist:      '<path d="M3 16l5-6 4 4 4-5 5 7H3z" fill="none" stroke="' + col2 + '" stroke-width="1.5" stroke-linejoin="round"/><circle cx="17" cy="6.5" r="2" fill="' + col + '"/>',
      wonder_aurora_night:    '<path d="M3 13c4-6 7 3 11-4s5 2 7-1" fill="none" stroke="' + col2 + '" stroke-width="1.8" stroke-linecap="round"/><path d="M4 17c4-4 7 2 11-3s4 1 6-1" fill="none" stroke="' + col + '" stroke-width="1.3" stroke-linecap="round"/>',
      wonder_frost_sanctuary: '<path d="M12 4l4 6-4 10-4-10 4-6z" fill="none" stroke="' + col2 + '" stroke-width="1.6"/><path d="M4 9c4-3 12-3 16 0" fill="none" stroke="' + col + '" stroke-width="1.4" stroke-linecap="round"/>'
    };
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (map[icon] || map.crystal) + '</svg>';
  }

  function openStampLightbox(item, snapUrl) {
    if (!dom.stampLightbox || !dom.lightboxImg || !snapUrl) return;
    dom.lightboxImg.src = snapUrl;
    if (dom.lightboxTitle) dom.lightboxTitle.textContent = item.name || '实景手记';
    if (dom.lightboxLore) dom.lightboxLore.textContent = item.lore || '';
    dom.stampLightbox.classList.remove('hidden');
  }

  function closeStampLightbox() {
    if (dom.stampLightbox) dom.stampLightbox.classList.add('hidden');
  }

  function showCodexToast(payload) {
    if (!dom.codexToast || !dom.codexToastText || !payload) return;
    var tag = payload.kind === 'relic' ? '遗物邮票' : (payload.kind === 'wonder' ? '奇观留影' : (payload.kind === 'shrine' ? '共鸣碑苏醒' : '生态邮票'));
    dom.codexToastText.textContent = tag + ' · ' + payload.name;
    if (dom.codexToastThumb) {
      if (payload.snapshot) {
        dom.codexToastThumb.src = payload.snapshot;
        dom.codexToastThumb.classList.remove('hidden');
      } else {
        dom.codexToastThumb.classList.add('hidden');
      }
    }
    dom.codexToast.classList.remove('hidden');
    requestAnimationFrame(function () { dom.codexToast.classList.add('show'); });
    if (codexToastTimer) clearTimeout(codexToastTimer);
    codexToastTimer = setTimeout(function () {
      dom.codexToast.classList.remove('show');
      setTimeout(function () { dom.codexToast.classList.add('hidden'); }, 380);
    }, 3200);
  }

  var activeDockTab = 'upgrades';
  var activeCodexTab = 'shrines';
  var detailState = null;

  function isDetailModalOpen() {
    return !!(dom.detailModal && !dom.detailModal.classList.contains('hidden'));
  }

  function closeDetailModal() {
    if (!dom.detailModal) return;
    dom.detailModal.classList.add('hidden');
    detailState = null;
  }

  function setDockTab(tabName) {
    activeDockTab = tabName || 'upgrades';
    if (dom.dockTabs) {
      var btns = dom.dockTabs.querySelectorAll('.modal-tab');
      for (var i = 0; i < btns.length; i++) {
        btns[i].classList.toggle('active', btns[i].getAttribute('data-dock-tab') === activeDockTab);
      }
    }
    if (dom.dockPaneUpgrades) dom.dockPaneUpgrades.classList.toggle('hidden', activeDockTab !== 'upgrades');
    if (dom.dockPaneSupply) dom.dockPaneSupply.classList.toggle('hidden', activeDockTab !== 'supply');
    if (dom.dockPaneCosmetics) dom.dockPaneCosmetics.classList.toggle('hidden', activeDockTab !== 'cosmetics');
  }

  function setCodexTab(tabName) {
    activeCodexTab = tabName || 'shrines';
    if (dom.codexTabs) {
      var btns = dom.codexTabs.querySelectorAll('.modal-tab');
      for (var i = 0; i < btns.length; i++) {
        btns[i].classList.toggle('active', btns[i].getAttribute('data-codex-tab') === activeCodexTab);
      }
    }
    if (dom.codexPaneShrines) dom.codexPaneShrines.classList.toggle('hidden', activeCodexTab !== 'shrines');
    if (dom.codexPaneRelics) dom.codexPaneRelics.classList.toggle('hidden', activeCodexTab !== 'relics');
    if (dom.codexPaneFauna) dom.codexPaneFauna.classList.toggle('hidden', activeCodexTab !== 'fauna');
    if (dom.codexPaneWonders) dom.codexPaneWonders.classList.toggle('hidden', activeCodexTab !== 'wonders');
  }

  function getSubSkinPreviewSvg(sk) {
    var h0 = (sk.hull && sk.hull[0]) || '#fff3be';
    var h1 = (sk.hull && sk.hull[1]) || '#f6ca6e';
    var h2 = (sk.hull && sk.hull[2]) || '#db8f52';
    var acc = sk.accent || '#e5725a';
    var rim = sk.rim || '#e6b466';
    var gid = 'subg_' + (sk.id || 'cream');
    return '<svg viewBox="0 0 120 76" aria-hidden="true">' +
      '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="' + h0 + '"/><stop offset="52%" stop-color="' + h1 + '"/><stop offset="100%" stop-color="' + h2 + '"/>' +
      '</linearGradient></defs>' +
      '<path d="M52 24V15c0-3 3-5 6-5h5" fill="none" stroke="' + rim + '" stroke-width="2.8" stroke-linecap="round"/>' +
      '<rect x="44" y="21" width="24" height="12" rx="6" fill="url(#' + gid + ')" stroke="' + rim + '" stroke-width="1.6"/>' +
      '<ellipse cx="62" cy="44" rx="34" ry="18" fill="url(#' + gid + ')" stroke="' + rim + '" stroke-width="2"/>' +
      '<path d="M32 44h60" stroke="' + acc + '" stroke-width="3.4" stroke-linecap="round" opacity="0.88"/>' +
      '<circle cx="67" cy="42" r="7.5" fill="#18324e" stroke="' + rim + '" stroke-width="2.2"/>' +
      '<circle cx="69" cy="40" r="2.2" fill="#e8fbff" opacity="0.85"/>' +
      '<circle cx="48" cy="42" r="5.5" fill="#18324e" stroke="' + rim + '" stroke-width="1.8"/>' +
      '<circle cx="49.5" cy="40.5" r="1.6" fill="#e8fbff" opacity="0.8"/>' +
      '<circle cx="95" cy="43" r="4" fill="#fff4bd"/>' +
      '<path d="M25 36l-8 8 8 8" fill="none" stroke="' + acc + '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
      '</svg>';
  }

  function renderDetailView(cfg) {
    if (!dom.detailModal) return;
    if (dom.detailKicker) dom.detailKicker.textContent = cfg.kicker || '详情';
    if (dom.detailHero) {
      dom.detailHero.className = 'detail-hero' + (cfg.heroClass ? (' ' + cfg.heroClass) : '');
      dom.detailHero.innerHTML = cfg.heroHtml || '';
    }
    if (dom.detailTitle) dom.detailTitle.textContent = cfg.title || '';
    if (dom.detailBadge) {
      dom.detailBadge.textContent = cfg.badge || '';
      dom.detailBadge.className = 'detail-badge' + (cfg.badgeGold ? ' gold' : '') + (cfg.badge ? '' : ' hidden');
    }
    if (dom.detailSubtitle) {
      dom.detailSubtitle.textContent = cfg.subtitle || '';
      dom.detailSubtitle.classList.toggle('hidden', !cfg.subtitle);
    }
    if (dom.detailBody) dom.detailBody.innerHTML = cfg.bodyHtml || '';

    if (dom.btnDetailAction) {
      if (cfg.actionLabel) {
        dom.btnDetailAction.textContent = cfg.actionLabel;
        dom.btnDetailAction.disabled = !!cfg.actionDisabled;
        dom.btnDetailAction.classList.remove('hidden');
      } else {
        dom.btnDetailAction.classList.add('hidden');
      }
    }

    if (dom.detailNavGroup) {
      var hasNav = !!(detailState && detailState.navList && detailState.navList.length > 1);
      dom.detailNavGroup.classList.toggle('hidden', !hasNav);
      if (hasNav && dom.detailNavIdx) {
        dom.detailNavIdx.textContent = (detailState.navIdx + 1) + ' / ' + detailState.navList.length;
      }
    }
    dom.detailModal.classList.remove('hidden');
  }

  function openShopItemDetail(item) {
    var shop = window.MT.Shop;
    function refresh() {
      var lv = shop.getLevel(item.id);
      var cost = shop.getNextCost(item.id);
      var maxed = cost === null;
      var affordable = shop.canBuy(item.id);
      var fullList = item.fullDescs || item.descs || [];
      var tiersHtml = '<div class="detail-tier-list">';
      for (var i = 0; i < item.maxLevel; i++) {
        var cls = (i < lv) ? 'done' : (i === lv ? 'next' : '');
        var tagT = (i < lv) ? '已装配 ✓' : (i === lv ? ('下阶 · ' + item.costs[i] + '✦') : (item.costs[i] + '✦'));
        tiersHtml +=
          '<div class="detail-tier ' + cls + '">' +
            '<span class="detail-tier-lv">Lv.' + (i + 1) + ' · ' + tagT + '</span>' +
            '<span>' + (fullList[i] || item.descs[i] || '') + '</span>' +
          '</div>';
      }
      tiersHtml += '</div>';

      detailState = {
        actionHandler: function () {
          if (shop.buy(item.id)) {
            window.MT.Physics.refreshStats();
            if (item.id === 'tide_sonar' && window.MT.Audio.playSonarPing) window.MT.Audio.playSonarPing();
            else window.MT.Audio.playMountChord(item.id === 'rocket' || item.id === 'deep_fins' ? 'thruster' : (item.id === 'sky_sail' ? 'balloon' : 'lantern'), true);
            renderShopGrid(item.id);
            renderCommissionsAndSkins();
            updateHUD();
            refresh();
          }
        }
      };

      renderDetailView({
        kicker: item.category === 'core' ? '船体核心强化' : '海洋流派改装',
        heroHtml: getShopItemSvg(item.id),
        title: item.name,
        badge: maxed ? ('已满级 Lv.' + item.maxLevel) : ('当前 Lv.' + lv + ' / ' + item.maxLevel),
        badgeGold: maxed || affordable,
        subtitle: item.tag + (item.lore ? (' · ' + item.lore) : ''),
        bodyHtml: tiersHtml,
        actionLabel: maxed ? '已升级至满级' : ('升级至 Lv.' + (lv + 1) + ' · ' + cost + ' ✦'),
        actionDisabled: maxed || !affordable
      });
    }
    refresh();
  }

  function openSupplyItemDetail(it) {
    var shop = window.MT.Shop;
    function refresh() {
      var cnt = shop.getItemCount ? shop.getItemCount(it.id) : 0;
      var cap = it.maxCount || 3;
      var unlocked = shop.isItemShopUnlocked ? shop.isItemShopUnlocked(it.id) : true;
      var canBuy = shop.canBuyItem ? shop.canBuyItem(it.id) : false;

      detailState = {
        actionHandler: function () {
          if (shop.buyItem(it.id)) {
            if (window.MT.Audio && window.MT.Audio.playItemPickup) window.MT.Audio.playItemPickup();
            renderShopGrid(null);
            renderCommissionsAndSkins();
            renderSatchelHud();
            updateHUD();
            refresh();
          }
        }
      };

      renderDetailView({
        kicker: '航海行囊 · 快捷键 [' + it.key + ']',
        heroHtml: getSatchelItemSvg(it.id),
        title: it.name,
        badge: '持有 ' + cnt + ' / ' + cap,
        badgeGold: cnt > 0,
        subtitle: it.desc,
        bodyHtml:
          '<p class="detail-lore">' + (it.detailDesc || it.desc) + '</p>' +
          '<div class="detail-note-box"><strong>获取途径：</strong>' + (it.obtainHint || '船坞补给与海域星潮漂流物拾取。') + '</div>',
        actionLabel: !unlocked ? '亲历一次落月后解锁' : (cnt >= cap ? '行囊已满 (' + cnt + '/' + cap + ')' : ('补给 +1 · ' + it.cost + ' ✦')),
        actionDisabled: !canBuy
      });
    }
    refresh();
  }

  function openCommissionDetail(cm) {
    var shop = window.MT.Shop;
    function refresh() {
      var claimed = shop.isCommissionClaimed && shop.isCommissionClaimed(cm.id);
      var ready = shop.isCommissionReady && shop.isCommissionReady(cm);
      var cSnap = (shop.getSnapshot && shop.getSnapshot(cm.reqId)) || null;

      detailState = {
        actionHandler: function () {
          if (shop.claimCommission(cm.id)) {
            if (window.MT.Audio && window.MT.Audio.playBountyComplete) window.MT.Audio.playBountyComplete();
            renderShopGrid(null);
            renderCommissionsAndSkins();
            renderSatchelHud();
            updateHUD();
            refresh();
          }
        }
      };

      renderDetailView({
        kicker: '守望者博物委托',
        heroClass: cSnap ? 'hero-stamp' : '',
        heroHtml: cSnap ? ('<img src="' + cSnap + '" alt="' + cm.title + '" />') : getCodexSvg(cm.icon || 'crystal', ready || claimed),
        title: cm.title,
        badge: claimed ? '已交付 ✓' : (ready ? '可交付领奖!' : '待拍摄留影'),
        badgeGold: ready || claimed,
        subtitle: '委托报酬：' + cm.rewardLabel,
        bodyHtml:
          '<p class="detail-lore">' + (cm.detailDesc || cm.desc) + '</p>' +
          '<div class="detail-note-box"><strong>验收奖励：</strong>' + cm.rewardLabel + '</div>',
        actionLabel: claimed ? '已交付邮票 ✓' : (ready ? '交付邮票 · 领取奖励' : '尚未拍得对应实景邮票'),
        actionDisabled: !ready || claimed
      });
    }
    refresh();
  }

  function openSubSkinDetail(sk) {
    var shop = window.MT.Shop;
    function refresh() {
      var unlocked = shop.isSkinUnlocked ? shop.isSkinUnlocked(sk.id) : (sk.id === 'cream');
      var curSkin = shop.getSelectedSubSkin ? shop.getSelectedSubSkin() : 'cream';
      var active = curSkin === sk.id;

      detailState = {
        actionHandler: function () {
          if (unlocked && shop.selectSubSkin(sk.id)) {
            if (window.MT.Audio) window.MT.Audio.playHookCatch();
            renderCommissionsAndSkins();
            refresh();
          }
        }
      };

      renderDetailView({
        kicker: 'Q 版小潜艇水彩涂装',
        heroClass: 'hero-sub',
        heroHtml: getSubSkinPreviewSvg(sk),
        title: sk.name,
        badge: active ? '当前使用中' : (unlocked ? '已拥有' : '未解锁'),
        badgeGold: active || unlocked,
        subtitle: sk.tag || '纯净水彩机身涂装',
        bodyHtml:
          '<div class="detail-note-box"><strong>解锁方式：</strong>' + (sk.unlockHint || '初始自带') + '</div>' +
          '<p class="detail-lore">更换涂装不影响任何属性，可在任意泊港整备时随时免费切换机身配色。</p>',
        actionLabel: active ? '当前正在使用 ✓' : (unlocked ? '换上「' + sk.name + '」涂装' : '尚未解锁此涂装'),
        actionDisabled: !unlocked || active
      });
    }
    refresh();
  }

  function openShrineDetail(gList, idx, curRGuide) {
    var shop = window.MT.Shop;
    function showAt(i) {
      var norm = ((i % gList.length) + gList.length) % gList.length;
      var gd = gList[norm];
      var isAw = curRGuide === 'frost_sea'
        ? !!(shop && shop.hasFrostShrine && shop.hasFrostShrine(gd.id))
        : !!(shop && shop.hasShrine && shop.hasShrine(gd.id));
      detailState = { navList: gList, navIdx: norm, renderAt: showAt };

      var steps = gd.detailSteps || [gd.how];
      var stepHtml = '<ol class="detail-step-list">' + steps.map(function (s) { return '<li>' + s + '</li>'; }).join('') + '</ol>';
      if (gd.payoff) {
        stepHtml += '<div class="detail-note-box"><strong>唤醒效果：</strong>' + gd.payoff + '</div>';
      }

      renderDetailView({
        kicker: curRGuide === 'frost_sea' ? '霜穹冰海 · 共鸣古碑' : '月潮之海 · 共鸣古碑',
        heroClass: 'hero-diagram',
        heroHtml: getShrineDiagramSvg(gd.diagram, isAw),
        title: gd.name,
        badge: isAw ? '已唤醒 ✓' : '休眠中',
        badgeGold: isAw,
        subtitle: gd.loc + ' · ' + gd.how,
        bodyHtml: stepHtml,
        actionLabel: ''
      });
    }
    showAt(idx);
  }

  function openCodexDetailList(entries, idx, meta) {
    var shop = window.MT.Shop;
    function showAt(i) {
      var norm = ((i % entries.length) + entries.length) % entries.length;
      var item = entries[norm];
      var found = meta.isFound(item);
      var snapUrl = found && shop && shop.getSnapshot ? shop.getSnapshot(item.id) : null;
      var realmName = item.realm === 'frost_sea' ? '第二海域 · 霜穹冰海' : '第一海域 · 月潮之海';

      detailState = { navList: entries, navIdx: norm, renderAt: showAt };

      var heroClass = (found && snapUrl) ? 'hero-stamp' : '';
      var heroHtml = (found && snapUrl)
        ? ('<img src="' + snapUrl + '" alt="' + item.name + '" />')
        : getCodexSvg(item.icon, found);

      var bodyHtml = '';
      if (found) {
        bodyHtml += '<p class="detail-lore">' + (item.lore || '') + '</p>';
        bodyHtml += '<div class="detail-note-box"><strong>发现方位：</strong>' + (item.hint || realmName) + '</div>';
      } else {
        bodyHtml += '<div class="detail-note-box"><strong>' + meta.hintPrefix + '</strong>' + (item.hint || '继续深入探索这片海域即可发现。') + '</div>';
        bodyHtml += '<p class="detail-lore">尚未收录此条目。抵达对应海域后靠近观察或按 Q 发出主动声呐即可拍录实景水彩邮票。</p>';
      }

      renderDetailView({
        kicker: meta.kicker + ' · ' + realmName,
        heroClass: heroClass,
        heroHtml: heroHtml,
        title: found ? item.name : meta.hiddenLabel,
        badge: found ? '已收录 ✓' : '未发现',
        badgeGold: found,
        subtitle: found ? (snapUrl ? '实景手绘水彩邮票 · 支持 ← → 键翻阅' : '已收录博物条目 · 亲临现场按 P 可补拍邮票') : '探索线索详情',
        bodyHtml: bodyHtml,
        actionLabel: ''
      });
    }
    showAt(idx);
  }

  function buildCodexCard(item, found, extraClass, hiddenLabel, hintPrefix, onOpen) {
    var shop = window.MT.Shop;
    var snapUrl = found && shop && shop.getSnapshot ? shop.getSnapshot(item.id) : null;
    var card = document.createElement('div');
    card.setAttribute('role', 'button');
    card.tabIndex = 0;
    card.className = 'visual-tile codex-gallery-tile' + (extraClass ? (' ' + extraClass) : '') + (found ? ' tile-active' : ' tile-locked');

    if (found && snapUrl) {
      card.innerHTML =
        '<div class="tile-visual-stage stamp-stage">' +
          '<img src="' + snapUrl + '" alt="' + item.name + '" />' +
          '<span class="tile-corner-badge gold">邮票</span>' +
        '</div>' +
        '<div class="tile-name">' + item.name + '</div>';
    } else {
      card.innerHTML =
        '<div class="tile-visual-stage">' +
          getCodexSvg(item.icon, found) +
          (found ? '<span class="tile-corner-badge mint">已录</span>' : '<span class="tile-corner-badge">线索</span>') +
        '</div>' +
        '<div class="tile-name">' + (found ? item.name : hiddenLabel) + '</div>';
    }

    if (typeof onOpen === 'function') {
      card.addEventListener('click', onOpen);
    }
    return card;
  }

  function renderCodexModal() {
    var ce = (window.MT.Config && window.MT.Config.CODEX_ENTRIES) || { relics: [], fauna: [], wonders: [] };
    var shop = window.MT.Shop;
    var prog = shop && shop.getCodexProgress ? shop.getCodexProgress() : { found: 0, total: 26, relicsFound: 0, relicsTotal: 9, faunaFound: 0, faunaTotal: 10, wondersFound: 0, wondersTotal: 7 };

    if (dom.codexTotalProg) dom.codexTotalProg.textContent = prog.found + ' / ' + prog.total;
    if (dom.codexTabRelicCnt) dom.codexTabRelicCnt.textContent = prog.relicsFound + '/' + prog.relicsTotal;
    if (dom.codexTabFaunaCnt) dom.codexTabFaunaCnt.textContent = prog.faunaFound + '/' + prog.faunaTotal;
    if (dom.codexTabWonderCnt) dom.codexTabWonderCnt.textContent = prog.wondersFound + '/' + prog.wondersTotal;

    if (dom.codexRelicSub) dom.codexRelicSub.textContent = prog.relicsFound + '/' + prog.relicsTotal + ' · 点击任意图卡赏析邮票或查看线索';
    if (dom.codexFaunaSub) dom.codexFaunaSub.textContent = prog.faunaFound + '/' + prog.faunaTotal + ' · 点击任意图卡查看生态志与线索';
    if (dom.codexWonderSub) dom.codexWonderSub.textContent = prog.wondersFound + '/' + prog.wondersTotal + ' · 点击任意图卡查看奇观与天象时机';

    if (dom.codexRelicBlessing) {
      var bMsgs = [];
      if (shop && shop.hasMoonRelicBlessing && shop.hasMoonRelicBlessing()) {
        bMsgs.push('✦ 月潮全遗物祝福：航速 +12% · 耗气 -18%');
      }
      if (shop && shop.hasFrostRelicBlessing && shop.hasFrostRelicBlessing()) {
        bMsgs.push('✦ 冰海全遗物祝福：免疫极寒 · 已得「极光琉璃」');
      }
      if (bMsgs.length > 0) {
        dom.codexRelicBlessing.textContent = bMsgs.join('　｜　');
        dom.codexRelicBlessing.classList.remove('hidden');
      } else {
        dom.codexRelicBlessing.classList.add('hidden');
      }
    }

    if (dom.codexShrineGrid) {
      var curRGuide = (window.MT.Eras && window.MT.Eras.getActiveRealm) ? window.MT.Eras.getActiveRealm() : 'moon_sea';
      var guidesAll = (window.MT.Config && window.MT.Config.SHRINE_GUIDES) || {};
      var gList = guidesAll[curRGuide] || guidesAll.moon_sea || [];
      var awakeCntG = 0;
      dom.codexShrineGrid.innerHTML = '';
      gList.forEach(function (gd, idxG) {
        var isAw = curRGuide === 'frost_sea'
          ? !!(shop && shop.hasFrostShrine && shop.hasFrostShrine(gd.id))
          : !!(shop && shop.hasShrine && shop.hasShrine(gd.id));
        if (isAw) awakeCntG++;
        var scard = document.createElement('div');
        scard.className = 'shrine-guide-card' + (isAw ? ' awake' : '');
        scard.innerHTML =
          '<div class="sg-head"><span>' + gd.name + '</span><span class="sg-badge">' + (isAw ? '已唤醒 ✓' : gd.loc.split('·')[0].trim()) + '</span></div>' +
          '<div class="sg-diagram">' + getShrineDiagramSvg(gd.diagram, isAw) + '</div>' +
          '<div class="sg-how">' + gd.how + '</div>' +
          '<div class="sg-more-hint">点击查看详尽步骤 ›</div>';
        scard.addEventListener('click', function () {
          openShrineDetail(gList, idxG, curRGuide);
        });
        dom.codexShrineGrid.appendChild(scard);
      });
      if (dom.codexTabShrineCnt) dom.codexTabShrineCnt.textContent = awakeCntG + '/3';
      if (dom.codexShrineSub) {
        dom.codexShrineSub.textContent = awakeCntG >= 3
          ? (curRGuide === 'frost_sea' ? '3/3 · 极光冰穹圣殿已永恒盛放' : '3/3 · 东海跨海石门已苏醒，点击图卡仍可回顾')
          : (awakeCntG + '/3 · 点击图卡看详尽攻略，水下按 Q 指引方向');
      }
    }

    if (dom.codexRelicGrid) {
      dom.codexRelicGrid.innerHTML = '';
      var relicsArr = ce.relics || [];
      var relicMeta = {
        kicker: '沉海遗物',
        hiddenLabel: '未知遗物',
        hintPrefix: '寻宝线索：',
        isFound: function (it) { return !!(shop && shop.hasRelic && shop.hasRelic(it.realm || 'moon_sea', it.id)); }
      };
      relicsArr.forEach(function (item, idx) {
        var found = relicMeta.isFound(item);
        dom.codexRelicGrid.appendChild(buildCodexCard(item, found, '', '？？？', '线索：', function () {
          openCodexDetailList(relicsArr, idx, relicMeta);
        }));
      });
    }

    if (dom.codexFaunaGrid) {
      dom.codexFaunaGrid.innerHTML = '';
      var faunaArr = ce.fauna || [];
      var faunaMeta = {
        kicker: '深海生态',
        hiddenLabel: '未记录生灵',
        hintPrefix: '栖息海域：',
        isFound: function (it) { return !!(shop && shop.hasFauna && shop.hasFauna(it.id)); }
      };
      faunaArr.forEach(function (item, idx) {
        var found = faunaMeta.isFound(item);
        dom.codexFaunaGrid.appendChild(buildCodexCard(item, found, 'fauna-entry', '未记录生灵', '栖息：', function () {
          openCodexDetailList(faunaArr, idx, faunaMeta);
        }));
      });
    }

    if (dom.codexWonderGrid) {
      dom.codexWonderGrid.innerHTML = '';
      var wonderArr = ce.wonders || [];
      var wonderMeta = {
        kicker: '天象奇观',
        hiddenLabel: '未见证天象',
        hintPrefix: '出现时机：',
        isFound: function (it) { return !!(shop && shop.hasWonder && shop.hasWonder(it.id)); }
      };
      wonderArr.forEach(function (item, idx) {
        var found = wonderMeta.isFound(item);
        dom.codexWonderGrid.appendChild(buildCodexCard(item, found, 'wonder-entry', '未见证天象', '时机：', function () {
          openCodexDetailList(wonderArr, idx, wonderMeta);
        }));
      });
    }

    setCodexTab(activeCodexTab);
  }

  function openCodex() {
    if (docked || codexOpen) return;
    if (!running) {
      window.MT.Audio.init();
      applySavedSettingsToEngine();
      if (dom.titleScreen) {
        dom.titleScreen.classList.remove('title-ready');
        dom.titleScreen.classList.add('hidden');
      }
    }
    codexOpen = true;
    docked = true;
    input.left = false; input.right = false; input.up = false; input.down = false; input.boost = false;
    input.joyX = 0; input.joyY = 0;
    window.MT.Audio.setBoosting(false, 0);
    renderCodexModal();
    if (dom.btnCodexClose) {
      dom.btnCodexClose.textContent = running ? '合上手记 · 继续探索' : '合上手记 · 返回标题';
    }
    dom.touchControls.classList.add('hidden');
    if (dom.satchelBar) dom.satchelBar.classList.add('hidden');
    if (dom.codexScreen) dom.codexScreen.classList.remove('hidden');
    window.MT.Audio.playHookCatch();
  }

  function closeCodex() {
    if (!codexOpen) return;
    codexOpen = false;
    docked = false;
    if (dom.codexScreen) dom.codexScreen.classList.add('hidden');
    if (!running) {
      revealTitleMenu();
    } else {
      setTouchMode(touchMode);
    }
    window.MT.Audio.playHookCatch();
  }

  function applySavedSettingsToEngine() {
    var st = (window.MT.Shop && window.MT.Shop.getSettings) ? window.MT.Shop.getSettings() : { musicVol: 0.85, sfxVol: 0.90, quality: 'high' };
    if (window.MT.Audio && window.MT.Audio.setVolumes) {
      window.MT.Audio.setVolumes(st.musicVol, st.sfxVol);
    }
    if (window.MT.RenderWorld && window.MT.RenderWorld.applyQualitySettings) {
      window.MT.RenderWorld.applyQualitySettings();
    }
    if (dom.setMusicVol) dom.setMusicVol.value = String(Math.round(st.musicVol * 100));
    if (dom.setMusicVal) dom.setMusicVal.textContent = Math.round(st.musicVol * 100) + '%';
    if (dom.setSfxVol) dom.setSfxVol.value = String(Math.round(st.sfxVol * 100));
    if (dom.setSfxVal) dom.setSfxVal.textContent = Math.round(st.sfxVol * 100) + '%';
    if (dom.btnQualHigh) dom.btnQualHigh.classList.toggle('active', st.quality !== 'eco');
    if (dom.btnQualEco) dom.btnQualEco.classList.toggle('active', st.quality === 'eco');
    if (dom.setQualityHint) {
      dom.setQualityHint.textContent = st.quality === 'eco' ? '流畅省电 · 降像素比并精简微粒' : '高清绘本 · 含冷压画纸肌理';
    }
  }

  function openSettings() {
    if (docked || settingsOpen) return;
    if (!running) {
      window.MT.Audio.init();
      if (dom.titleScreen) {
        dom.titleScreen.classList.remove('title-ready');
        dom.titleScreen.classList.add('hidden');
      }
    }
    settingsOpen = true;
    docked = true;
    input.left = false; input.right = false; input.up = false; input.down = false; input.boost = false;
    input.joyX = 0; input.joyY = 0;
    window.MT.Audio.setBoosting(false, 0);
    applySavedSettingsToEngine();
    if (dom.btnSettingsClose) {
      dom.btnSettingsClose.textContent = running ? '返回海域' : '返回标题';
    }
    if (dom.btnSettingsReset) {
      dom.btnSettingsReset.classList.remove('arming');
      dom.btnSettingsReset.textContent = '清空全部存档';
    }
    dom.touchControls.classList.add('hidden');
    if (dom.satchelBar) dom.satchelBar.classList.add('hidden');
    if (dom.settingsScreen) dom.settingsScreen.classList.remove('hidden');
    window.MT.Audio.playHookCatch();
  }

  function closeSettings() {
    if (!settingsOpen) return;
    settingsOpen = false;
    docked = false;
    if (dom.settingsScreen) dom.settingsScreen.classList.add('hidden');
    if (!running) {
      revealTitleMenu();
    } else {
      setTouchMode(touchMode);
    }
    window.MT.Audio.playHookCatch();
  }

  function getSatchelItemSvg(id) {
    var c1 = '#ffe8a4', c2 = '#9ef2ff', c3 = '#ffb8d4';
    if (id === 'time_bottle') {
      return '<svg viewBox="0 0 24 24" aria-hidden="true">' +
        '<path d="M9.5 4h5v3l2.8 3.6A5.5 5.5 0 0112 20a5.5 5.5 0 01-5.3-9.4L9.5 7V4z" fill="none" stroke="' + c2 + '" stroke-width="1.6" stroke-linejoin="round"/>' +
        '<path d="M9.2 14.2c1.6-1 4-1 5.6 0 .4 2-1.2 3.6-2.8 3.6s-3.2-1.6-2.8-3.6z" fill="' + c1 + '" opacity="0.88"/>' +
        '<path d="M10 3h4" stroke="' + c1 + '" stroke-width="1.8" stroke-linecap="round"/>' +
        '</svg>';
    }
    if (id === 'coral_bubble') {
      return '<svg viewBox="0 0 24 24" aria-hidden="true">' +
        '<circle cx="11" cy="13" r="6.5" fill="none" stroke="' + c3 + '" stroke-width="1.7"/>' +
        '<circle cx="17.2" cy="7.5" r="2.6" fill="none" stroke="' + c2 + '" stroke-width="1.4"/>' +
        '<circle cx="9.2" cy="11.2" r="1.6" fill="#ffffff" opacity="0.85"/>' +
        '</svg>';
    }
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="4.2" fill="' + c1 + '" opacity="0.92"/>' +
      '<circle cx="12" cy="12" r="8.2" fill="none" stroke="' + c2 + '" stroke-width="1.3" stroke-dasharray="3 2.5"/>' +
      '<path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2" stroke="' + c1 + '" stroke-width="1.4" stroke-linecap="round"/>' +
      '</svg>';
  }

  function renderSatchelHud() {
    if (!dom.satchelBar) return;
    var shop = window.MT.Shop;
    var items = (window.MT.Config && window.MT.Config.SATCHEL_ITEMS) || [];
    var busyTime = !!(window.MT.Items && window.MT.Items.isTimelapseActive && window.MT.Items.isTimelapseActive());
    var totalNonZero = 0;
    for (var i = 0; i < 3; i++) {
      var slot = dom.satchelSlots && dom.satchelSlots[i];
      var cntEl = dom.satchelCnts && dom.satchelCnts[i];
      var icoEl = dom.satchelIcos && dom.satchelIcos[i];
      var meta = items[i];
      if (!slot || !meta) continue;
      if (icoEl && !icoEl.dataset.inited) {
        icoEl.innerHTML = getSatchelItemSvg(meta.id);
        icoEl.dataset.inited = '1';
      }
      var cnt = shop && shop.getItemCount ? shop.getItemCount(meta.id) : 0;
      if (cnt > 0) totalNonZero++;
      if (cntEl) cntEl.textContent = String(cnt);
      slot.classList.toggle('empty', cnt <= 0);
      slot.classList.toggle('busy', meta.id === 'time_bottle' && busyTime);
    }
    var hideEmptyMobile = isCompactMobileLayout() && totalNonZero === 0;
    dom.satchelBar.classList.toggle('hidden', !running || docked || hideEmptyMobile);
  }

  function triggerSatchelUse(itemId) {
    if (!running || docked || !window.MT.Items || !window.MT.Items.useItem) return;
    var boat = window.MT.Physics.getBoat();
    if (window.MT.Items.useItem(itemId, boat, window.MT.Eras, onLevelEvent)) {
      renderSatchelHud();
      updateHUD();
    }
  }

  function renderCommissionsAndSkins() {
    var shop = window.MT.Shop;
    var comms = (window.MT.Config && window.MT.Config.COMMISSIONS) || [];
    var skins = (window.MT.Config && window.MT.Config.SUB_SKINS) || [];
    var sItems = (window.MT.Config && window.MT.Config.SATCHEL_ITEMS) || [];

    if (dom.dockTabSupplyCnt && shop.getSatchelTotalCount) {
      dom.dockTabSupplyCnt.textContent = shop.getSatchelTotalCount() + '/9';
    }

    if (dom.supplyGrid) {
      dom.supplyGrid.innerHTML = '';
      sItems.forEach(function (it) {
        var cnt = shop.getItemCount ? shop.getItemCount(it.id) : 0;
        var cap = it.maxCount || 3;
        var unlocked = shop.isItemShopUnlocked ? shop.isItemShopUnlocked(it.id) : true;
        var canBuy = shop.canBuyItem ? shop.canBuyItem(it.id) : false;
        var card = document.createElement('div');
        card.setAttribute('role', 'button');
        card.tabIndex = 0;
        card.className = 'visual-tile' + (!unlocked ? ' tile-locked' : (canBuy ? ' tile-ready' : ''));
        var corner = !unlocked
          ? '<span class="tile-corner-badge">待解锁</span>'
          : (cnt >= cap ? '<span class="tile-corner-badge mint">已满</span>' : ('<span class="tile-corner-badge gold">' + it.cost + '✦</span>'));
        card.innerHTML =
          '<div class="tile-visual-stage">' +
            getSatchelItemSvg(it.id) +
            corner +
          '</div>' +
          '<div class="tile-name">' + it.shortName + '</div>' +
          '<div class="tile-foot-row"><span>[' + it.key + '] 键</span><span>·</span><span>' + cnt + ' / ' + cap + '</span></div>';
        card.addEventListener('click', function () {
          openSupplyItemDetail(it);
        });
        dom.supplyGrid.appendChild(card);
      });
    }

    var anyCommReady = false;
    if (dom.commissionGrid) {
      dom.commissionGrid.innerHTML = '';
      comms.forEach(function (cm) {
        var claimed = shop.isCommissionClaimed && shop.isCommissionClaimed(cm.id);
        var ready = shop.isCommissionReady && shop.isCommissionReady(cm);
        if (ready && !claimed) anyCommReady = true;
        var cSnap = (shop.getSnapshot && shop.getSnapshot(cm.reqId)) || null;
        var card = document.createElement('div');
        card.setAttribute('role', 'button');
        card.tabIndex = 0;
        card.className = 'visual-tile' + (claimed ? ' tile-active' : (ready ? ' tile-ready' : ' tile-locked'));
        var badgeHtml = claimed
          ? '<span class="tile-corner-badge mint">已领 ✓</span>'
          : (ready ? '<span class="tile-corner-badge gold">可领奖!</span>' : '<span class="tile-corner-badge">待拍</span>');
        var stageHtml = cSnap
          ? ('<div class="tile-visual-stage stamp-stage"><img src="' + cSnap + '" alt="' + cm.title + '" />' + badgeHtml + '</div>')
          : ('<div class="tile-visual-stage">' + getCodexSvg(cm.icon || 'crystal', ready || claimed) + badgeHtml + '</div>');
        card.innerHTML =
          stageHtml +
          '<div class="tile-name">' + cm.title + '</div>' +
          '<div class="tile-foot-row"><span>' + cm.rewardLabel.split('·')[0].trim() + '</span></div>';
        card.addEventListener('click', function () {
          openCommissionDetail(cm);
        });
        dom.commissionGrid.appendChild(card);
      });
    }
    if (dom.dockTabCommDot) {
      dom.dockTabCommDot.classList.toggle('hidden', !anyCommReady);
    }

    if (dom.skinBar) {
      dom.skinBar.innerHTML = '';
      var curSkin = shop.getSelectedSubSkin ? shop.getSelectedSubSkin() : 'cream';
      skins.forEach(function (sk) {
        var unlocked = shop.isSkinUnlocked ? shop.isSkinUnlocked(sk.id) : (sk.id === 'cream');
        var active = curSkin === sk.id;
        var card = document.createElement('div');
        card.setAttribute('role', 'button');
        card.tabIndex = 0;
        card.className = 'visual-tile' + (active ? ' tile-active' : (unlocked ? '' : ' tile-locked'));
        var badge = active
          ? '<span class="tile-corner-badge gold">使用中</span>'
          : (unlocked ? '<span class="tile-corner-badge mint">已拥有</span>' : '<span class="tile-corner-badge">未解锁</span>');
        card.innerHTML =
          '<div class="tile-visual-stage sub-preview-stage">' +
            getSubSkinPreviewSvg(sk) +
            badge +
          '</div>' +
          '<div class="tile-name">' + sk.name + '</div>';
        card.addEventListener('click', function () {
          openSubSkinDetail(sk);
        });
        dom.skinBar.appendChild(card);
      });
    }
    setDockTab(activeDockTab);
  }

  // v13 Step 2：双海域丝滑跨海航门切换（保留全部船体强化、星火与博物手记存档！）
  var switchingRealm = false;
  function switchRealm(targetRealm, spawnX) {
    if (switchingRealm) return;
    switchingRealm = true;
    var nextRealm = (targetRealm === 'frost_sea') ? 'frost_sea' : 'moon_sea';
    if (nextRealm === 'frost_sea' && window.MT.Shop && window.MT.Shop.unlockFrostRealm) {
      window.MT.Shop.unlockFrostRealm();
    }
    if (window.MT.Audio && window.MT.Audio.playPortalTransit) window.MT.Audio.playPortalTransit();
    if (dom.realmTransitionTitle) {
      dom.realmTransitionTitle.textContent = nextRealm === 'frost_sea' ? '霜穹冰海' : '月潮之海';
    }
    if (dom.realmTransition) dom.realmTransition.classList.add('active');

    setTimeout(function () {
      var prevBoat = window.MT.Physics.getBoat();
      var carriedStars = prevBoat ? (prevBoat.runStars || 0) : 0;
      if (window.MT.Eras && window.MT.Eras.setActiveRealm) window.MT.Eras.setActiveRealm(nextRealm);
      var sx = typeof spawnX === 'number' ? spawnX : 540;
      window.MT.Eras.reset(sx, 'story');
      if (window.MT.LevelEngine) window.MT.LevelEngine.reset(sx, 'story');
      if (window.MT.Items && window.MT.Items.reset) window.MT.Items.reset(nextRealm);
      if (window.MT.PhaseEvents && window.MT.PhaseEvents.reset) window.MT.PhaseEvents.reset(nextRealm);
      var newBoat = window.MT.Physics.reset(sx);
      newBoat.runStars = carriedStars;
      newBoat.facing = nextRealm === 'frost_sea' ? 1 : -1;
      newBoat.facingSmooth = newBoat.facing;
      window.MT.RenderWorld.snapCameraTo(newBoat.x, newBoat.y);
      if (dom.compassMarks) dom.compassMarks.dataset.key = '';
      updateHUD();

      setTimeout(function () {
        if (dom.realmTransition) dom.realmTransition.classList.remove('active');
        switchingRealm = false;
      }, 240);
    }, 420);
  }

  function openFinaleCard() {
    if (docked) return;
    docked = true;
    input.left = false;
    input.right = false;
    input.up = false;
    input.down = false;
    input.boost = false;
    input.joyX = 0;
    input.joyY = 0;
    window.MT.Audio.setBoosting(false, 0);
    window.MT.Audio.setIceScrape(0, false);
    window.MT.Audio.setGrinding(false, null, 0);

    var boat = window.MT.Physics.getBoat();
    var shop = window.MT.Shop;
    shop.markRebirthWitnessed();
    shop.depositRun(boat.runStars, boat.distanceM, boat.reachedEras, false);
    updateRebirthBadges();

    dom.finDist.textContent = boat.distanceM + ' m';
    dom.finStars.textContent = '+' + boat.runStars + ' ✦';
    dom.finTricks.textContent = String(boat.runTricks);
    dom.finVoyages.textContent = shop.getTotalVoyages() + ' 趟';

    dom.touchControls.classList.add('hidden');
    if (dom.bountyPill) dom.bountyPill.classList.add('hidden');
    dom.hudTop.classList.add('hidden');
    dom.finaleScreen.classList.remove('hidden');
  }

  var titleMenuIdx = 0;

  function getVisibleTitleMenuRows() {
    if (!dom.titleMenuList) return [];
    var all = dom.titleMenuList.querySelectorAll('.menu-row');
    var list = [];
    for (var i = 0; i < all.length; i++) {
      if (!all[i].classList.contains('hidden')) list.push(all[i]);
    }
    return list;
  }

  function selectTitleMenuIndex(idx, playTick) {
    var rows = getVisibleTitleMenuRows();
    if (!rows.length) return;
    var norm = ((idx % rows.length) + rows.length) % rows.length;
    var changed = norm !== titleMenuIdx;
    titleMenuIdx = norm;
    for (var i = 0; i < rows.length; i++) {
      rows[i].classList.toggle('is-selected', i === norm);
    }
    if (dom.titleMenuDesc) {
      dom.titleMenuDesc.textContent = rows[norm].getAttribute('data-desc') || '';
    }
    if (playTick && changed && window.MT.Audio && window.MT.Audio.playMenuTick) {
      window.MT.Audio.playMenuTick();
    }
  }

  function syncTitleMenuMeta() {
    if (dom.titleCodexMeta && window.MT.Shop && window.MT.Shop.getCodexProgress) {
      var cpT = window.MT.Shop.getCodexProgress();
      dom.titleCodexMeta.textContent = cpT.found + ' / ' + cpT.total;
    }
  }

  function isTitleMenuVisible() {
    return !running && !docked && !codexOpen && !settingsOpen && dom.titleScreen && !dom.titleScreen.classList.contains('hidden');
  }

  function revealTitleMenu() {
    if (!dom.titleScreen || running) return;
    if (window.MT.RenderWorld && window.MT.RenderWorld.setTitleMenuView) {
      window.MT.RenderWorld.setTitleMenuView(true);
    }
    syncTitleMenuMeta();
    updateRebirthBadges();
    selectTitleMenuIndex(titleMenuIdx, false);
    dom.titleScreen.classList.remove('hidden');
    requestAnimationFrame(function () {
      if (dom.titleScreen && !running) {
        dom.titleScreen.classList.add('title-ready');
      }
    });
  }

  function playOpeningCutscene(fromReplayBtn) {
    if (!window.MT.IntroCutscene || !window.MT.IntroCutscene.start) {
      revealTitleMenu();
      return;
    }
    if (fromReplayBtn) {
      window.MT.Audio.init();
      applySavedSettingsToEngine();
    }
    if (dom.titleScreen) {
      dom.titleScreen.classList.remove('title-ready');
      dom.titleScreen.classList.add('hidden');
    }
    if (dom.hudTop) dom.hudTop.classList.add('hidden');
    if (dom.satchelBar) dom.satchelBar.classList.add('hidden');
    window.MT.IntroCutscene.start({
      onRevealMenu: function () {
        revealTitleMenu();
      },
      onComplete: function () {
        revealTitleMenu();
      }
    });
  }

  function startRun(modeOrFlag) {
    if (window.MT.RenderWorld && window.MT.RenderWorld.setTitleMenuView) {
      window.MT.RenderWorld.setTitleMenuView(false);
    }
    if (window.MT.IntroCutscene && window.MT.IntroCutscene.cancelImmediate) {
      window.MT.IntroCutscene.cancelImmediate();
    }
    window.MT.Audio.init();
    applySavedSettingsToEngine();
    window.MT.Shop.clearFreshBlueprints();
    var isEndless = (modeOrFlag === 'endless');
    var startEra = isEndless
      ? null
      : (modeOrFlag === true ? window.MT.Config.ERAS[0] : window.MT.Shop.getSelectedStartEra());
    var singleSeaMode = window.MT.Config.SINGLE_SCENE_MODE === 'moon_sea';
    var seaStartChoice = (!isEndless && singleSeaMode && modeOrFlag !== true && window.MT.Shop.getSelectedSeaStart)
      ? window.MT.Shop.getSelectedSeaStart()
      : 'surface';
    var impactJumpX = ((window.MT.Config.SEA_VOYAGE && window.MT.Config.SEA_VOYAGE.IMPACT_X) || 14800) - 90;
    var isExpRun = !!(window.MT.Config && window.MT.Config.EXPLORE_MODE);
    var homeX = (window.MT.Config.WORLD_CYCLE && window.MT.Config.WORLD_CYCLE.HOME_X) || 520;
    var spawnX = isExpRun
      ? homeX
      : (isEndless ? 120 : (seaStartChoice === 'abyss' ? impactJumpX : (startEra ? startEra.spawnX : 120)));

    window.MT.Eras.reset(spawnX, isEndless ? 'endless' : 'story');
    if (window.MT.LevelEngine) window.MT.LevelEngine.reset(spawnX, isEndless ? 'endless' : 'story');
    var initRealm = window.MT.Eras.getActiveRealm ? window.MT.Eras.getActiveRealm() : 'moon_sea';
    if (window.MT.Items && window.MT.Items.reset) window.MT.Items.reset(initRealm);
    if (window.MT.PhaseEvents && window.MT.PhaseEvents.reset) window.MT.PhaseEvents.reset(initRealm);
    var boat = window.MT.Physics.reset(spawnX);
    window.MT.RenderWorld.snapCameraTo(boat.x, boat.y);

    running = true;
    docked = false;
    input.left = false;
    input.right = false;
    input.up = false;
    input.down = false;
    input.boost = false;
    input.joyX = 0;
    input.joyY = 0;

    dom.titleScreen.classList.add('hidden');
    dom.dockScreen.classList.add('hidden');
    dom.finaleScreen.classList.add('hidden');
    if (dom.stageClearScreen) dom.stageClearScreen.classList.add('hidden');
    dom.hudTop.classList.remove('hidden');

    if (isEndless) {
      var firstEra = window.MT.Eras.getCurrentEra(boat.x);
      window.MT.Audio.playEraFanfare(firstEra.id);
      var singleMode = window.MT.Config.SINGLE_SCENE_MODE === 'moon_sea';
      showEraBanner(
        singleMode ? '无尽月潮 · 四幕昼夜' : '无尽漫游 · 六境乱序',
        firstEra.name,
        singleMode ? '暮光、蓝眼泪、血潮风暴与破晓将无缝轮回，尽情深潜破水飙分！' : '六大风貌将随机衔接、自然演变，尽情御风飙分！',
        5000
      );
    } else if (startEra && startEra.index > 0) {
      window.MT.Audio.playEraFanfare(startEra.id);
      showEraBanner('驿站直达 · ' + startEra.kicker, startEra.name, startEra.subtitle);
    }

    setTouchMode(touchMode);
    coachCooldown = 1.2;
    if (dom.controlsTip) dom.controlsTip.classList.add('hidden');
    var startEraNow = window.MT.Eras.getCurrentEra(boat.x);
    activeBounty = null;
    if (window.MT.Config && window.MT.Config.EXPLORE_MODE) {
      if (dom.bountyPill) dom.bountyPill.classList.add('hidden');
    } else {
      pickNextBounty(boat, startEraNow ? startEraNow.id : 'moon_sea');
    }
    if (window.MT.Shop && window.MT.Shop.checkAndGrantRelicMilestone) {
      var mOld = window.MT.Shop.checkAndGrantRelicMilestone('moon_sea') || window.MT.Shop.checkAndGrantRelicMilestone('frost_sea');
      if (mOld && typeof window.MT.onRelicMilestone === 'function') {
        setTimeout(function () { window.MT.onRelicMilestone(mOld); }, 550);
      }
    }
    updateHUD();
  }

  function onLevelEvent(kind, payload) {
    if (kind === 'codex_discover' && payload) {
      showCodexToast(payload);
      updateHUD();
      return;
    }
    if (window.MT.Config && window.MT.Config.EXPLORE_MODE) {
      if (kind === 'satchel_changed') {
        renderSatchelHud();
        updateHUD();
        return;
      }
      if (kind === 'shrine_all_awake') {
        showCodexToast({ kind: 'shrine', name: '三座共鸣碑皆已苏醒 · 归返暮光灯塔港' });
        updateHUD();
        return;
      }
      if (kind === 'realm_transit' && payload && payload.targetRealm) {
        switchRealm(payload.targetRealm, payload.spawnX);
        return;
      }
      if (kind === 'harbor_moor' && !docked) {
        if (window.MT.Audio && window.MT.Audio.playHarborMoor) window.MT.Audio.playHarborMoor();
        openDock('harbor');
      }
      return;
    }
    if ((kind === 'act3_climax' || kind === 'abyss_impact') && payload) {
      showEraBanner(payload.kicker, payload.title, payload.subtitle, 5400);
      if (kind === 'abyss_impact') {
        showCoachTip(
          touchMode ? '深海避难：↺ 上浮 · ↻ 下潜 · 「火」鱼鳍冲刺！钻进倒扣沉船银色气室换气！' : '深海避难：A 上浮 · D 下潜 · 空格 鱼鳍冲刺！钻进倒扣沉船银色气室换气！',
          6200
        );
      }
    } else if (kind === 'stage_clear') {
      openStageClearCard(payload);
    }
  }

  function onEraEvent(kind, era) {
    var isEndless = window.MT.Eras.isEndlessMode && window.MT.Eras.isEndlessMode();
    if (kind === 'era_enter' && era) {
      if (isEndless) {
        showEraBanner(era.kicker, era.name, era.subtitle, 4200);
      } else {
        var newlyUnlocked = window.MT.Shop.unlockEra(era.id);
        var bp = newlyUnlocked ? window.MT.Shop.getItemByEra(era.id) : null;
        var sub = bp ? (era.subtitle + '（已记录航路驿站 · 灵光构思「' + bp.name + '」）') : era.subtitle;
        showEraBanner(era.kicker, era.name, sub, 5200);
      }
    } else if (kind === 'finale_enter') {
      dom.controlsTip.classList.add('fade-out');
      dom.touchControls.classList.add('hidden');
      showEraBanner(
        '终章 · 沧海桑田',
        '翡翠海岸 · 新生世界树',
        '大洋重归彼岸，小小木舟缓缓泊于新生世界树下…',
        4200
      );
    } else if (kind === 'finale_complete') {
      openFinaleCard();
    }
  }

  function updateHUD() {
    var boat = window.MT.Physics.getBoat();
    var era = window.MT.Eras.getCurrentEra(boat.x);
    var shop = window.MT.Shop;
    var st = boat.stats;

    var hullPct = Math.max(0, Math.min(100, (boat.hull / boat.maxHull) * 100));
    dom.hullFill.style.width = hullPct.toFixed(1) + '%';
    dom.hullFill.classList.toggle('low', hullPct < 35);
    if (dom.hullPill) dom.hullPill.classList.toggle('full-hull', hullPct >= 95);

    dom.starCount.textContent = String(shop.getBank() + boat.runStars);
    if (dom.relicPill && window.MT.LevelEngine && window.MT.LevelEngine.getRelicStatus) {
      var rStat = window.MT.LevelEngine.getRelicStatus(era.id);
      if (rStat && rStat.total > 0 && !(window.MT.Eras.isFinaleActive && window.MT.Eras.isFinaleActive())) {
        dom.relicPill.classList.remove('hidden');
        dom.relicPill.classList.toggle('complete', rStat.collected >= rStat.total);
        dom.relicCount.textContent = rStat.collected + '/' + rStat.total;
      } else {
        dom.relicPill.classList.add('hidden');
      }
    }
    var inFinale = window.MT.Eras.isFinaleActive && window.MT.Eras.isFinaleActive();
    var isEndless = window.MT.Eras.isEndlessMode && window.MT.Eras.isEndlessMode();
    var ebHud = window.MT.Eras.getEraBlend(boat.x);
    var spHud = ebHud && ebHud.seaPhase;
    var isExpHud = !!(window.MT.Config && window.MT.Config.EXPLORE_MODE);
    if (isExpHud) {
      dom.eraLabel.textContent = '';
      dom.distLabel.textContent = '';
      // 更新极简黄铜水深/方位刻度条
      if (dom.brassCompass && dom.compassNeedle && dom.compassDepth) {
        dom.brassCompass.classList.remove('hidden');
        var wcH = window.MT.Config.WORLD_CYCLE || { MIN_X: 160, MAX_X: 9840 };
        var mapCompassPct = function (wx) {
          var u = Math.max(0, Math.min(1, (wx - wcH.MIN_X) / Math.max(1, wcH.MAX_X - wcH.MIN_X)));
          return 5 + u * 90; // 留出左右 5% 边距，绝不与「西」「东」文字拥挤重叠
        };
        dom.compassNeedle.style.left = mapCompassPct(boat.x).toFixed(1) + '%';

        var curRealmHud = (window.MT.Eras && window.MT.Eras.getActiveRealm) ? window.MT.Eras.getActiveRealm() : 'moon_sea';
        if (dom.compassMarks) {
          if (curRealmHud === 'frost_sea') {
            var pIce = window.MT.LevelEngine && window.MT.LevelEngine.getPlugin('frost_sea');
            var lm = (pIce && pIce.getCompassLandmarks) ? pIce.getCompassLandmarks() : { portalX: 320, arches: [], springs: [], shrines: [] };
            var shArr = lm.shrines || [];
            var fKey = 'frost|' + shArr.map(function (s) { return s.id + (s.awake ? '1' : '0'); }).join(',');
            if (dom.compassMarks.dataset.key !== fKey) {
              dom.compassMarks.dataset.key = fKey;
              var hF = '<i class="compass-dot portal" style="left:' + mapCompassPct(lm.portalX).toFixed(1) + '%" title="返航月潮之海"></i>';
              lm.arches.forEach(function (ia) {
                hF += '<i class="compass-dot cave found" style="left:' + mapCompassPct(ia.x).toFixed(1) + '%" title="' + ia.name + '"></i>';
              });
              lm.springs.forEach(function (sp) {
                hF += '<i class="compass-dot spring" style="left:' + mapCompassPct(sp.x).toFixed(1) + '%" title="海底地热暖泉"></i>';
              });
              shArr.forEach(function (sh) {
                hF += '<i class="compass-dot shrine' + (sh.awake ? ' awake' : '') + '" style="left:' + mapCompassPct(sh.x).toFixed(1) + '%" title="' + sh.name + '"></i>';
              });
              dom.compassMarks.innerHTML = hF;
            }
          } else {
            var cavesInfo = (window.MT.Caves && window.MT.Caves.getCaveListForCompass) ? window.MT.Caves.getCaveListForCompass() : [];
            var shrinesInfo = (window.MT.Shrines && window.MT.Shrines.getShrineListForCompass) ? window.MT.Shrines.getShrineListForCompass() : [];
            var frostOpenC = !!(shop && shop.isFrostUnlocked && shop.isFrostUnlocked());
            var cKey = 'moon|' + (frostOpenC ? '1' : '0') + '|'
              + cavesInfo.map(function (c) { return c.id + (c.discovered ? '1' : '0'); }).join(',')
              + '|' + shrinesInfo.map(function (s) { return s.id + (s.awake ? '1' : '0'); }).join(',');
            if (dom.compassMarks.dataset.key !== cKey) {
              dom.compassMarks.dataset.key = cKey;
              var htmlM = '';
              [2900, 4670, 6120, 8500].forEach(function (lx) {
                htmlM += '<i class="compass-dot" style="left:' + mapCompassPct(lx).toFixed(1) + '%"></i>';
              });
              cavesInfo.forEach(function (cv) {
                htmlM += '<i class="compass-dot cave' + (cv.discovered ? ' found' : '') + '" style="left:' + mapCompassPct(cv.x).toFixed(1) + '%"></i>';
              });
              shrinesInfo.forEach(function (sh) {
                htmlM += '<i class="compass-dot shrine' + (sh.awake ? ' awake' : '') + '" style="left:' + mapCompassPct(sh.x).toFixed(1) + '%" title="' + sh.name + '"></i>';
              });
              if (frostOpenC) {
                htmlM += '<i class="compass-dot portal" style="left:' + mapCompassPct(9640).toFixed(1) + '%" title="星潮跨海航门 · 霜穹冰海"></i>';
              }
              dom.compassMarks.innerHTML = htmlM;
            }
          }
        }

        var depthM = Math.max(0, Math.round((boat.submergeDepth || 0) / 5.2));
        dom.compassDepth.classList.remove('deep', 'cave');
        if (boat.inCave) {
          dom.compassDepth.classList.add('cave');
          dom.compassDepth.textContent = (boat.activeCaveName || '海底秘境') + ' · ' + depthM + ' m';
        } else if (boat.isDiving && depthM >= 2) {
          dom.compassDepth.classList.add('deep');
          dom.compassDepth.textContent = (curRealmHud === 'frost_sea' ? '冰下 ' : '水深 ') + depthM + ' m';
        } else {
          dom.compassDepth.textContent = curRealmHud === 'frost_sea'
            ? (boat.inHarborZone ? '霜穹冰港' : '霜穹冰海')
            : (boat.inHarborZone ? '暮光灯塔港' : '海面');
        }
      }
      var phaseShort = '◐暮光';
      var phaseFull = '◐ 暮光浅海';
      var fpHud = ebHud && ebHud.frostPhase;
      if (fpHud) {
        var fIcons = { polar_mist: '❄冰雾', aurora_night: '✧极光', ice_thaw: '☀冰潮' };
        var fFulls = { polar_mist: '❄ 极昼冰雾', aurora_night: '✧ 翡翠极光', ice_thaw: '☀ 冰潮碎裂' };
        phaseShort = fIcons[fpHud.actId] || '❄冰海';
        phaseFull = fFulls[fpHud.actId] || '❄ 霜穹冰海';
      } else if (spHud) {
        var pIcons = { twilight: '◐暮光', biolum: '✦蓝潮', storm: '◉血月', boil_abyss: '◈沸海', ash_sea: '◌灰海', kelp_abyss: '✧回清', dawn: '☀破晓' };
        var pFulls = { twilight: '◐ 暮光浅海', biolum: '✦ 蓝眼泪深潮', storm: '◉ 血月前兆', boil_abyss: '◈ 撞击沸海', ash_sea: '◌ 尘幕灰海', kelp_abyss: '✧ 沉降回清', dawn: '☀ 破晓晨海' };
        phaseShort = pIcons[spHud.actId] || '◐暮光';
        phaseFull = pFulls[spHud.actId] || '◐ 暮光浅海';
      }
      if (dom.phaseGlyph) dom.phaseGlyph.textContent = phaseShort;
      if (dom.mobPhaseGlyph) dom.mobPhaseGlyph.textContent = phaseShort.charAt(0);
      if (dom.mobDrawerPhase) dom.mobDrawerPhase.textContent = phaseFull;
      renderSatchelHud();
      if (dom.shrinePill && dom.shrineCount) {
        dom.shrinePill.classList.remove('hidden');
        var shAwNow = curRealmHud === 'frost_sea'
          ? ((window.MT.IceShrines && window.MT.IceShrines.getAwakenedCount) ? window.MT.IceShrines.getAwakenedCount() : (shop.getFrostShrineCount ? shop.getFrostShrineCount() : 0))
          : ((window.MT.Shrines && window.MT.Shrines.getAwakenedCount) ? window.MT.Shrines.getAwakenedCount() : (shop.getShrineCount ? shop.getShrineCount() : 0));
        dom.shrineCount.textContent = shAwNow + '/3';
        dom.shrinePill.classList.toggle('complete', shAwNow >= 3);
      }
      var dockPromptText = boat.inPortalZone === 'frost_sea'
        ? '✦ 启航冰海'
        : (boat.inPortalZone === 'moon_sea' ? '✦ 返航月潮' : (boat.inHarborZone ? '⚓ 泊港' : ''));
      if (dom.btnDock) {
        dom.btnDock.textContent = dockPromptText ? (dockPromptText === '⚓ 泊港' ? '⚓ 泊港整备' : dockPromptText) : '船坞整备';
        dom.btnDock.classList.toggle('harbor-ready', !!dockPromptText);
      }
      if (dom.btnMobileHarbor) {
        dom.btnMobileHarbor.classList.toggle('hidden', !dockPromptText);
        if (dockPromptText) dom.btnMobileHarbor.textContent = dockPromptText;
      }
      if (dom.mobStatStars) dom.mobStatStars.textContent = String(shop.getBank() + boat.runStars);
      if (dom.mobStatRelics && dom.relicCount) dom.mobStatRelics.textContent = dom.relicCount.textContent;
      if (dom.mobStatShrines && dom.shrineCount) dom.mobStatShrines.textContent = dom.shrineCount.textContent;
      if (dom.mobCodexCount && shop.getCodexProgress) {
        var cpM = shop.getCodexProgress();
        dom.mobCodexCount.textContent = cpM.found + '/' + cpM.total + ' ›';
      }
      if (dom.mobMenuDot) {
        var commsHud = (window.MT.Config && window.MT.Config.COMMISSIONS) || [];
        var hasReadyComm = commsHud.some(function (cm) { return shop.isCommissionReady && shop.isCommissionReady(cm) && !(shop.isCommissionClaimed && shop.isCommissionClaimed(cm.id)); });
        dom.mobMenuDot.classList.toggle('hidden', !hasReadyComm);
      }
      if (dom.codexHudCount && shop && shop.getCodexProgress) {
        var cp = shop.getCodexProgress();
        dom.codexHudCount.textContent = cp.found + '/' + cp.total;
      }
      if (dom.tcSonar) {
        dom.tcSonar.classList.toggle('cooling', (boat.activeSonarCdFrac || 0) > 0.04);
      }
    } else if (spHud) {
      dom.eraLabel.textContent = isEndless
        ? ('无尽月潮 · ' + spHud.actName)
        : ('月潮之海 · ' + spHud.actName);
      dom.distLabel.textContent = boat.distanceM + ' m';
    } else {
      dom.eraLabel.textContent = inFinale
        ? '翡翠海岸 · 新生世界树'
        : (isEndless ? ('无尽第 ' + (era.seqNum || 1) + ' 境 · ' + era.name) : era.name);
      dom.distLabel.textContent = boat.distanceM + ' m';
    }
    if (dom.climaxBarWrap && dom.climaxBarFill && window.MT.LevelEngine && window.MT.LevelEngine.getClimaxState) {
      var cs = window.MT.LevelEngine.getClimaxState();
      dom.climaxBarWrap.classList.toggle('hidden', !cs.active);
      if (cs.active) {
        dom.climaxBarFill.style.width = Math.round(cs.progress * 100) + '%';
      }
    }

    if (window.MT.Config && window.MT.Config.EXPLORE_MODE) {
      dom.comboPill.classList.add('hidden');
    } else if (boat.feverTimer > 0.05) {
      dom.comboPill.classList.remove('hidden');
      dom.comboPill.classList.add('fever');
      dom.comboPill.innerHTML = '✦ 流光狂热 ×<span id="combo-count">' + Math.max(3, boat.trickCombo) + '</span>';
    } else if (boat.trickCombo >= 2) {
      dom.comboPill.classList.remove('hidden', 'fever');
      dom.comboPill.innerHTML = '连技 ×<span id="combo-count">' + boat.trickCombo + '</span>';
    } else {
      dom.comboPill.classList.add('hidden');
      dom.comboPill.classList.remove('fever');
    }

    dom.envPill.classList.remove('shielded', 'cold', 'rough', 'meadow', 'forest', 'vine-warn');
    if (boat.inFireSea) {
      dom.envPill.classList.remove('hidden');
      dom.envPill.classList.toggle('shielded', st.heatShieldLv >= 1);
      if (st.heatShieldLv >= 3) dom.envPill.textContent = '抗熔护盾 · 免疫高温';
      else if (st.heatShieldLv >= 2) dom.envPill.textContent = '铜散热片 · 蓄热中';
      else if (st.heatShieldLv >= 1) dom.envPill.textContent = '黑曜隔热 · 65%防护';
      else dom.envPill.textContent = '高温炙烤 · 持续掉血';
    } else if (boat.inIceWinter) {
      dom.envPill.classList.remove('hidden');
      dom.envPill.classList.add('cold');
      dom.envPill.classList.toggle('shielded', st.quiltLv >= 1);
      if (st.quiltLv >= 3) dom.envPill.textContent = '羽绒暖被 · 免疫严寒';
      else if (st.quiltLv >= 2) dom.envPill.textContent = '棉被暖炉 · 90%保暖';
      else if (st.quiltLv >= 1) dom.envPill.textContent = '补丁棉被 · 65%保暖';
      else dom.envPill.textContent = '尘冬极寒 · 持续冻损';
    } else if (boat.inWasteland) {
      dom.envPill.classList.remove('hidden');
      dom.envPill.classList.add('rough');
      dom.envPill.classList.toggle('shielded', st.springsLv >= 1);
      if (st.springsLv >= 3) dom.envPill.textContent = '鎏金滑橇 · 高弹避震';
      else if (st.springsLv >= 2) dom.envPill.textContent = '双联弹簧 · 坑洼回跃';
      else if (st.springsLv >= 1) dom.envPill.textContent = '黄铜弹簧 · 65%抗震';
      else dom.envPill.textContent = '坑洼荒土 · 颠簸掉血';
    } else if (boat.inMeadow) {
      dom.envPill.classList.remove('hidden');
      dom.envPill.classList.add('meadow');
      dom.envPill.textContent = st.gliderLv >= 1 ? '风铃滑翔 · 借风远飞' : '春雨青野 · 治愈微风';
    } else if (boat.inForest) {
      dom.envPill.classList.remove('hidden');
      if (st.prowLv >= 1) {
        dom.envPill.classList.add('forest');
        dom.envPill.textContent = st.prowLv >= 2 ? '鎏金船首 · 无伤破藤' : '破藤船首 · 70%减伤';
      } else {
        dom.envPill.classList.add('vine-warn');
        dom.envPill.textContent = '荆棘巨藤 · 需破藤船首';
      }
    } else {
      dom.envPill.classList.add('hidden');
    }
  }

  function bindHold(el, onDown, onUp) {
    el.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      e.stopPropagation();
      el.classList.add('pressed');
      onDown();
    });
    var end = function (e) {
      if (e) e.stopPropagation();
      el.classList.remove('pressed');
      onUp();
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('pointerleave', end);
  }

  function bindEvents() {
    dom.btnPlay.addEventListener('click', function () {
      if (window.MT.Audio && window.MT.Audio.playMenuConfirm) window.MT.Audio.playMenuConfirm();
      startRun('story');
    });
    if (dom.btnTitleCodex) {
      dom.btnTitleCodex.addEventListener('click', function () {
        openCodex();
      });
    }
    if (dom.btnReplayIntro) {
      dom.btnReplayIntro.addEventListener('click', function () {
        if (window.MT.Audio && window.MT.Audio.playMenuConfirm) window.MT.Audio.playMenuConfirm();
        playOpeningCutscene(true);
      });
    }
    if (dom.btnTitleSettings) {
      dom.btnTitleSettings.addEventListener('click', function () {
        openSettings();
      });
    }
    if (dom.titleMenuList) {
      var mRows = dom.titleMenuList.querySelectorAll('.menu-row');
      for (var mr = 0; mr < mRows.length; mr++) {
        (function (rowEl) {
          rowEl.addEventListener('pointerenter', function () {
            var vis = getVisibleTitleMenuRows();
            var idx = vis.indexOf(rowEl);
            if (idx >= 0) selectTitleMenuIndex(idx, true);
          });
          rowEl.addEventListener('focus', function () {
            var vis = getVisibleTitleMenuRows();
            var idx = vis.indexOf(rowEl);
            if (idx >= 0) selectTitleMenuIndex(idx, false);
          });
        })(mRows[mr]);
      }
    }
    if (dom.canvas) {
      dom.canvas.addEventListener('pointerdown', function () {
        if (!running && window.MT.IntroCutscene && window.MT.IntroCutscene.isActive && window.MT.IntroCutscene.isActive()) {
          window.MT.Audio.init();
          applySavedSettingsToEngine();
          window.MT.IntroCutscene.skip();
        }
      });
    }
    function closeDockOverlay() {
      if (window.MT.Config && window.MT.Config.EXPLORE_MODE && running) {
        resumeExploreFromDock();
      } else {
        startRun('story');
      }
    }

    dom.btnRelaunch.addEventListener('click', closeDockOverlay);
    if (dom.btnDockClose) {
      dom.btnDockClose.addEventListener('click', closeDockOverlay);
    }
    if (dom.dockScreen) {
      dom.dockScreen.addEventListener('click', function (e) {
        if (e.target === dom.dockScreen) closeDockOverlay();
      });
    }
    if (dom.btnCodexTopClose) {
      dom.btnCodexTopClose.addEventListener('click', closeCodex);
    }
    if (dom.codexScreen) {
      dom.codexScreen.addEventListener('click', function (e) {
        if (e.target === dom.codexScreen) closeCodex();
      });
    }
    if (dom.btnSettingsTopClose) {
      dom.btnSettingsTopClose.addEventListener('click', closeSettings);
    }
    if (dom.settingsScreen) {
      dom.settingsScreen.addEventListener('click', function (e) {
        if (e.target === dom.settingsScreen) closeSettings();
      });
    }
    if (dom.dockTabs) {
      var dTabBtns = dom.dockTabs.querySelectorAll('.modal-tab');
      for (var dti = 0; dti < dTabBtns.length; dti++) {
        (function (tb) {
          tb.addEventListener('click', function () {
            if (window.MT.Audio && window.MT.Audio.playMenuTick) window.MT.Audio.playMenuTick();
            setDockTab(tb.getAttribute('data-dock-tab'));
          });
        })(dTabBtns[dti]);
      }
    }
    if (dom.codexTabs) {
      var cTabBtns = dom.codexTabs.querySelectorAll('.modal-tab');
      for (var cti = 0; cti < cTabBtns.length; cti++) {
        (function (tb) {
          tb.addEventListener('click', function () {
            if (window.MT.Audio && window.MT.Audio.playMenuTick) window.MT.Audio.playMenuTick();
            setCodexTab(tb.getAttribute('data-codex-tab'));
          });
        })(cTabBtns[cti]);
      }
    }
    if (dom.btnDetailBack) dom.btnDetailBack.addEventListener('click', closeDetailModal);
    if (dom.btnDetailClose) dom.btnDetailClose.addEventListener('click', closeDetailModal);
    if (dom.detailModal) {
      dom.detailModal.addEventListener('click', function (e) {
        if (e.target === dom.detailModal) closeDetailModal();
      });
    }
    if (dom.btnDetailPrev) {
      dom.btnDetailPrev.addEventListener('click', function () {
        if (detailState && detailState.renderAt) detailState.renderAt(detailState.navIdx - 1);
      });
    }
    if (dom.btnDetailNext) {
      dom.btnDetailNext.addEventListener('click', function () {
        if (detailState && detailState.renderAt) detailState.renderAt(detailState.navIdx + 1);
      });
    }
    if (dom.btnDetailAction) {
      dom.btnDetailAction.addEventListener('click', function () {
        if (detailState && typeof detailState.actionHandler === 'function') {
          detailState.actionHandler();
        }
      });
    }
    if (dom.btnPlayEndless) {
      dom.btnPlayEndless.addEventListener('click', function () { startRun('endless'); });
    }
    if (dom.btnDockEndless) {
      dom.btnDockEndless.addEventListener('click', function () { startRun('endless'); });
    }
    if (dom.btnFinaleEndless) {
      dom.btnFinaleEndless.addEventListener('click', function () { startRun('endless'); });
    }
    if (dom.btnFinaleDock) {
      dom.btnFinaleDock.addEventListener('click', function () {
        docked = false;
        openDock('from_finale');
      });
    }
    if (dom.btnScDockNext) {
      dom.btnScDockNext.addEventListener('click', function () {
        var boat = window.MT.Physics.getBoat();
        if (window.MT.LevelEngine) window.MT.LevelEngine.finishStageClearing(boat);
        var nextId = (activeStageClear && activeStageClear.nextEraId) || 'fire_sea';
        window.MT.Shop.selectStartEra(nextId);
        docked = false;
        openDock('from_finale');
      });
    }
    if (dom.btnScContinue) {
      dom.btnScContinue.addEventListener('click', function () {
        var boat = window.MT.Physics.getBoat();
        if (window.MT.LevelEngine) window.MT.LevelEngine.finishStageClearing(boat);
        if (activeStageClear && activeStageClear.singleSceneClear) {
          startRun('endless');
          return;
        }
        var nextId = (activeStageClear && activeStageClear.nextEraId) || 'fire_sea';
        boat.runStars = 0;
        docked = false;
        dom.stageClearScreen.classList.add('hidden');
        dom.hudTop.classList.remove('hidden');
        setTouchMode(touchMode);
        window.MT.Audio.playEraFanfare(nextId);
        var erasCfg = window.MT.Config.ERAS || [];
        var nextEra = erasCfg.filter(function (e) { return e.id === nextId; })[0] || erasCfg[1];
        if (nextEra) showEraBanner(nextEra.kicker, nextEra.name, nextEra.subtitle, 4600);
      });
    }
    if (dom.btnScReplay) {
      dom.btnScReplay.addEventListener('click', function () {
        var curId = (activeStageClear && activeStageClear.eraId) || 'moon_sea';
        window.MT.Shop.selectStartEra(curId);
        startRun('story');
      });
    }
    if (dom.satchelSlots) {
      dom.satchelSlots.forEach(function (slotEl) {
        if (!slotEl) return;
        slotEl.addEventListener('click', function () {
          var itemId = slotEl.getAttribute('data-item');
          if (itemId) triggerSatchelUse(itemId);
        });
      });
    }

    window.MT.onCodexDiscover = function (payload) {
      showCodexToast(payload);
      updateHUD();
    };

    if (dom.btnCodex) {
      dom.btnCodex.addEventListener('click', function () {
        if (codexOpen) closeCodex();
        else if (running && !docked) openCodex();
      });
    }
    if (dom.btnCodexClose) {
      dom.btnCodexClose.addEventListener('click', function () {
        closeCodex();
      });
    }
    if (dom.btnExportPoster) {
      dom.btnExportPoster.addEventListener('click', function () {
        if (!window.MT.Snapshot || !window.MT.Snapshot.exportStampPoster) return;
        dom.btnExportPoster.textContent = '正在装裱长图…';
        window.MT.Snapshot.exportStampPoster(function (res) {
          dom.btnExportPoster.textContent = '导出水彩邮票长图';
          if (res && res.dataUrl) {
            if (window.MT.Audio && window.MT.Audio.playShutterSnap) window.MT.Audio.playShutterSnap();
            openStampLightbox({
              name: '月潮博物邮票长图（' + res.count + ' 枚实景）',
              lore: '长图已生成并尝试下载；在手机或 TapTap 预览中可直接长按图片保存分享！'
            }, res.dataUrl);
          }
        });
      });
    }
    if (dom.btnSettings) {
      dom.btnSettings.addEventListener('click', function () {
        if (settingsOpen) closeSettings();
        else if (running && !docked) openSettings();
      });
    }
    if (dom.btnMobileMenu) {
      dom.btnMobileMenu.addEventListener('click', function () {
        if (mobileDrawerOpen) closeMobileDrawer(true);
        else openMobileDrawer();
      });
    }
    if (dom.btnMobileHarbor) {
      dom.btnMobileHarbor.addEventListener('click', function () {
        if (dom.btnDock) dom.btnDock.click();
      });
    }
    if (dom.btnMobDrawerClose) {
      dom.btnMobDrawerClose.addEventListener('click', function () { closeMobileDrawer(true); });
    }
    if (dom.mobileDrawer) {
      dom.mobileDrawer.addEventListener('click', function (e) {
        if (e.target === dom.mobileDrawer) closeMobileDrawer(true);
      });
    }
    if (dom.btnMobDock) {
      dom.btnMobDock.addEventListener('click', function () {
        closeMobileDrawer(false);
        openDock('manual');
      });
    }
    if (dom.btnMobCodex) {
      dom.btnMobCodex.addEventListener('click', function () {
        closeMobileDrawer(false);
        openCodex();
      });
    }
    if (dom.btnMobSnap) {
      dom.btnMobSnap.addEventListener('click', function () {
        closeMobileDrawer(true);
        setTimeout(function () {
          if (dom.tcSnap) dom.tcSnap.click();
        }, 60);
      });
    }
    if (dom.btnMobMute) {
      dom.btnMobMute.addEventListener('click', function () {
        if (dom.btnMute) dom.btnMute.click();
        if (dom.mobMuteState) {
          dom.mobMuteState.textContent = (window.MT.Audio && window.MT.Audio.isMuted && window.MT.Audio.isMuted()) ? '已静音' : '已开启';
        }
      });
    }
    if (dom.btnMobSettings) {
      dom.btnMobSettings.addEventListener('click', function () {
        closeMobileDrawer(false);
        openSettings();
      });
    }
    window.addEventListener('resize', syncMobileHudClass);
    if (dom.btnSettingsClose) {
      dom.btnSettingsClose.addEventListener('click', function () { closeSettings(); });
    }
    if (dom.setMusicVol) {
      dom.setMusicVol.addEventListener('input', function () {
        var v = Math.max(0, Math.min(1, Number(dom.setMusicVol.value) / 100));
        window.MT.Shop.updateSettings({ musicVol: v });
        applySavedSettingsToEngine();
      });
    }
    if (dom.setSfxVol) {
      dom.setSfxVol.addEventListener('input', function () {
        var v = Math.max(0, Math.min(1, Number(dom.setSfxVol.value) / 100));
        window.MT.Shop.updateSettings({ sfxVol: v });
        applySavedSettingsToEngine();
      });
    }
    if (dom.btnQualHigh) {
      dom.btnQualHigh.addEventListener('click', function () {
        window.MT.Shop.updateSettings({ quality: 'high' });
        applySavedSettingsToEngine();
        window.MT.Audio.playHookCatch();
      });
    }
    if (dom.btnQualEco) {
      dom.btnQualEco.addEventListener('click', function () {
        window.MT.Shop.updateSettings({ quality: 'eco' });
        applySavedSettingsToEngine();
        window.MT.Audio.playHookCatch();
      });
    }
    if (dom.btnSettingsReset) {
      dom.btnSettingsReset.addEventListener('click', function () {
        if (!dom.btnSettingsReset.classList.contains('arming')) {
          dom.btnSettingsReset.classList.add('arming');
          dom.btnSettingsReset.textContent = '再点一次确认清空';
          return;
        }
        window.MT.Shop.resetProgress();
        dom.btnSettingsReset.classList.remove('arming');
        dom.btnSettingsReset.textContent = '已重置，请重新启航';
        applySavedSettingsToEngine();
        if (window.MT.Eras && window.MT.Eras.setActiveRealm) window.MT.Eras.setActiveRealm('moon_sea');
        closeSettings();
        startRun('story');
      });
    }
    if (dom.btnLightboxClose) {
      dom.btnLightboxClose.addEventListener('click', function () {
        closeStampLightbox();
      });
    }
    if (dom.stampLightbox) {
      dom.stampLightbox.addEventListener('click', function (e) {
        if (e.target === dom.stampLightbox) closeStampLightbox();
      });
    }

    function triggerManualSonar() {
      if (!running || docked) return;
      var rId = (window.MT.Eras && window.MT.Eras.getActiveRealm) ? window.MT.Eras.getActiveRealm() : 'moon_sea';
      var pAct = window.MT.LevelEngine && window.MT.LevelEngine.getPlugin(rId);
      if (pAct && typeof pAct.triggerActiveSonar === 'function') {
        pAct.triggerActiveSonar(window.MT.Physics.getBoat(), window.MT.Eras, onLevelEvent);
      }
    }

    // 随时按 P 键重拍当前眼前天象/奇观的实景水彩邮票！
    function triggerManualSnapshot() {
      if (!running || docked || !window.MT.Snapshot) return;
      var boat = window.MT.Physics.getBoat();
      var eb = window.MT.Eras && window.MT.Eras.getEraBlend ? window.MT.Eras.getEraBlend(boat.x) : null;
      var sp = eb && eb.seaPhase;
      var fp = eb && eb.frostPhase;
      var targetId = 'wonder_dawn', targetName = '破晓晨海', targetKind = 'wonder';
      if (fp) {
        if (window.MT.IceShrines && window.MT.IceShrines.isSanctuaryAwake && window.MT.IceShrines.isSanctuaryAwake()) {
          targetId = 'wonder_frost_sanctuary'; targetName = '极光冰穹圣殿';
        } else if (fp.aurora > 0.40) {
          targetId = 'wonder_aurora_night'; targetName = '翡翠粉紫极光';
        } else {
          targetId = 'wonder_polar_mist'; targetName = '极昼冰雾';
        }
      } else {
        if (sp && (sp.boilAbyss || 0) > 0.35) { targetId = 'wonder_boil'; targetName = '沸海沉陨'; }
        else if (sp && (sp.ashSea || 0) > 0.35) { targetId = 'wonder_ash'; targetName = '尘幕灰海'; }
        else if (boat.isDiving) { targetId = 'fauna_kelp'; targetName = '发光海藻林'; targetKind = 'fauna'; }
      }

      if (targetKind === 'wonder' && window.MT.Shop && window.MT.Shop.discoverWonder) window.MT.Shop.discoverWonder(targetId);
      else if (targetKind === 'fauna' && window.MT.Shop && window.MT.Shop.discoverFauna) window.MT.Shop.discoverFauna(targetId);

      var snap = window.MT.Snapshot.captureFromLiveCanvas(targetId, targetName, boat.x, boat.y);
      window.MT.Snapshot.triggerShutterFlash();
      if (window.MT.Audio && window.MT.Audio.playShutterSnap) window.MT.Audio.playShutterSnap();
      showCodexToast({ kind: targetKind, id: targetId, name: targetName, snapshot: snap });
      updateHUD();
    }

    if (dom.tcSonar) {
      dom.tcSonar.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        e.stopPropagation();
        triggerManualSonar();
      });
    }
    if (dom.tcSnap) {
      dom.tcSnap.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        e.stopPropagation();
        triggerManualSnapshot();
      });
    }

    window.MT.onRelicMilestone = function (mRes) {
      if (!mRes) return;
      window.MT.Physics.refreshStats();
      if (window.MT.Audio && window.MT.Audio.playShrineAwaken) window.MT.Audio.playShrineAwaken(3);
      showCodexToast({ kind: 'shrine', name: mRes.title + ' ' + mRes.desc });
      updateHUD();
    };

    if (dom.relicPill) {
      dom.relicPill.addEventListener('click', function () {
        if (running && !docked) openCodex();
      });
    }
    if (dom.shrinePill) {
      dom.shrinePill.addEventListener('click', function () {
        if (running && !docked) openCodex();
      });
    }

    dom.btnDock.addEventListener('click', function () {
      if (!running || docked) return;
      var bNow = window.MT.Physics.getBoat();
      if (bNow && bNow.inPortalZone) {
        var tgt = bNow.inPortalZone;
        switchRealm(tgt, tgt === 'frost_sea' ? 540 : 9380);
        return;
      }
      openDock(bNow && bNow.inHarborZone ? 'harbor' : 'manual');
    });

    dom.btnMute.addEventListener('click', function () {
      window.MT.Audio.init();
      var next = !window.MT.Audio.isMuted();
      window.MT.Audio.setMuted(next);
      dom.btnMute.textContent = next ? '声景：关' : '声景：开';
      if (window.MT.Platform) window.MT.Platform.saveMuted(next);
    });

    if (dom.rotateHint) {
      dom.rotateHint.addEventListener('click', function () { dom.rotateHint.classList.add('dismissed'); });
    }

    if (dom.btnResetSave) {
      dom.btnResetSave.addEventListener('click', function () {
        if (!dom.btnResetSave.classList.contains('arming')) {
          dom.btnResetSave.classList.add('arming');
          dom.btnResetSave.textContent = '再次点击确认重置';
          return;
        }
        window.MT.Shop.resetProgress();
        resetCoachFlags();
        window.MT.Physics.refreshStats();
        updateRebirthBadges();
        dom.btnResetSave.classList.remove('arming');
        dom.btnResetSave.textContent = '已重置航图';
        renderWaypoints();
        renderShopGrid(null);
        renderCommissionsAndSkins();
      });
    }

    window.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'touch') setTouchMode(true);
    }, true);

    window.addEventListener('keydown', function (e) {
      if (touchMode) setTouchMode(false);
      if (!running && window.MT.IntroCutscene && window.MT.IntroCutscene.isActive && window.MT.IntroCutscene.isActive()) {
        if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
          e.preventDefault();
          window.MT.Audio.init();
          applySavedSettingsToEngine();
          window.MT.IntroCutscene.skip();
        }
        return;
      }
      if (e.code === 'KeyG' && !e.repeat && codexOpen) { closeCodex(); return; }
      if (isDetailModalOpen()) {
        if (e.code === 'Escape') { e.preventDefault(); closeDetailModal(); return; }
        if (e.code === 'ArrowLeft' && detailState && detailState.renderAt) { e.preventDefault(); detailState.renderAt(detailState.navIdx - 1); return; }
        if (e.code === 'ArrowRight' && detailState && detailState.renderAt) { e.preventDefault(); detailState.renderAt(detailState.navIdx + 1); return; }
      }
      if (e.code === 'Escape') {
        if (dom.stampLightbox && !dom.stampLightbox.classList.contains('hidden')) { e.preventDefault(); closeStampLightbox(); return; }
        if (mobileDrawerOpen) { e.preventDefault(); closeMobileDrawer(true); return; }
        if (settingsOpen) { e.preventDefault(); closeSettings(); return; }
        if (codexOpen) { e.preventDefault(); closeCodex(); return; }
        if (docked && dom.dockScreen && !dom.dockScreen.classList.contains('hidden')) { e.preventDefault(); closeDockOverlay(); return; }
      }
      if (isTitleMenuVisible()) {
        if (e.code === 'ArrowDown' || e.code === 'KeyS') {
          e.preventDefault();
          window.MT.Audio.init();
          applySavedSettingsToEngine();
          selectTitleMenuIndex(titleMenuIdx + 1, true);
          return;
        }
        if (e.code === 'ArrowUp' || e.code === 'KeyW') {
          e.preventDefault();
          window.MT.Audio.init();
          applySavedSettingsToEngine();
          selectTitleMenuIndex(titleMenuIdx - 1, true);
          return;
        }
        if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) {
          e.preventDefault();
          var vRows = getVisibleTitleMenuRows();
          if (vRows[titleMenuIdx]) vRows[titleMenuIdx].click();
          return;
        }
      }
      if (e.code === 'Escape' && running && !docked) { openSettings(); return; }
      if (!running || docked) return;
      var expK = !!(window.MT.Config && window.MT.Config.EXPLORE_MODE);
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') input.left = true;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') input.right = true;
      if (expK) {
        if (e.code === 'KeyW' || e.code === 'ArrowUp') { e.preventDefault(); input.up = true; }
        if (e.code === 'KeyS' || e.code === 'ArrowDown') { e.preventDefault(); input.down = true; }
        if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') { e.preventDefault(); input.boost = true; }
        if (e.code === 'KeyE' && !e.repeat) {
          var bHarbor = window.MT.Physics.getBoat();
          if (bHarbor && bHarbor.inPortalZone) {
            var tgt = bHarbor.inPortalZone;
            switchRealm(tgt, tgt === 'frost_sea' ? 540 : 9380);
          } else if (bHarbor && bHarbor.inHarborZone) {
            if (window.MT.Audio && window.MT.Audio.playHarborMoor) window.MT.Audio.playHarborMoor();
            openDock('harbor');
          }
        }
        // 开发验收快捷切海：Shift + 1 切月潮之海 / Shift + 2 切霜穹冰海
        if (e.shiftKey && !e.repeat && e.code === 'Digit2') {
          switchRealm('frost_sea', 540);
        } else if (e.shiftKey && !e.repeat && e.code === 'Digit1') {
          switchRealm('moon_sea', 520);
        }
        if (e.code === 'KeyQ' && !e.repeat) {
          triggerManualSonar();
        }
        if (e.code === 'KeyP' && !e.repeat) {
          triggerManualSnapshot();
        }
        if (e.code === 'KeyG' && !e.repeat) {
          if (codexOpen) closeCodex();
          else openCodex();
        }
        // 航海行囊快捷键 1 / 2 / 3（无 Shift 时使用道具；Shift+1/2 保留开发期切海域）
        if (!e.shiftKey && !e.repeat) {
          if (e.code === 'Digit1') triggerSatchelUse('time_bottle');
          else if (e.code === 'Digit2') triggerSatchelUse('coral_bubble');
          else if (e.code === 'Digit3') triggerSatchelUse('star_lure');
        }
      } else if (e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        e.preventDefault();
        input.boost = true;
      }
    });

    window.addEventListener('keyup', function (e) {
      var expK = !!(window.MT.Config && window.MT.Config.EXPLORE_MODE);
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') input.left = false;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') input.right = false;
      if (expK) {
        if (e.code === 'KeyW' || e.code === 'ArrowUp') input.up = false;
        if (e.code === 'KeyS' || e.code === 'ArrowDown') input.down = false;
        if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') input.boost = false;
      } else if (e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        input.boost = false;
      }
    });

    if (dom.joyZone && dom.joyKnob) {
      var joyPtrId = null;
      var joyCenter = { x: 0, y: 0 };
      var maxRad = 40;
      var updateJoy = function (cx, cy) {
        var dx = cx - joyCenter.x;
        var dy = cy - joyCenter.y;
        var d = Math.hypot(dx, dy);
        if (d > maxRad) { dx = (dx / d) * maxRad; dy = (dy / d) * maxRad; }
        input.joyX = dx / maxRad;
        input.joyY = dy / maxRad;
        dom.joyKnob.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
      };
      var resetJoy = function () {
        joyPtrId = null;
        input.joyX = 0;
        input.joyY = 0;
        dom.joyKnob.style.transform = 'translate(0px,0px)';
      };
      dom.joyZone.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        var rect = dom.joyZone.getBoundingClientRect();
        joyPtrId = e.pointerId;
        joyCenter.x = rect.left + rect.width * 0.5;
        joyCenter.y = rect.top + rect.height * 0.5;
        if (dom.joyZone.setPointerCapture) dom.joyZone.setPointerCapture(e.pointerId);
        updateJoy(e.clientX, e.clientY);
      });
      dom.joyZone.addEventListener('pointermove', function (e) {
        if (e.pointerId !== joyPtrId) return;
        e.preventDefault();
        updateJoy(e.clientX, e.clientY);
      });
      dom.joyZone.addEventListener('pointerup', function (e) { if (e.pointerId === joyPtrId) resetJoy(); });
      dom.joyZone.addEventListener('pointercancel', function (e) { if (e.pointerId === joyPtrId) resetJoy(); });
    }

    document.addEventListener('visibilitychange', function () { handlePause(document.hidden); });
    window.addEventListener('pagehide', function () { handlePause(true); });
    window.addEventListener('blur', function () { handlePause(true); });
    window.addEventListener('pageshow', function () { handlePause(false); });
    window.addEventListener('focus', function () { if (!document.hidden) handlePause(false); });
    document.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    bindHold(dom.tcLeft, function () { input.left = true; }, function () { input.left = false; });
    bindHold(dom.tcRight, function () { input.right = true; }, function () { input.right = false; });
    bindHold(dom.tcBoost, function () { input.boost = true; }, function () { input.boost = false; });
  }

  function loop(ts) {
    if (paused) {
      lastTime = 0;
      requestAnimationFrame(loop);
      return;
    }
    var dt = lastTime ? Math.min(0.05, (ts - lastTime) * 0.001) : 0.016;
    lastTime = ts;

    var boat = window.MT.Physics.getBoat();
    var eras = window.MT.Eras;

    var inHitstop = window.MT.RenderWorld.consumeHitstop && window.MT.RenderWorld.consumeHitstop(dt);

    if (running && !docked) {
      if (!inHitstop) {
        window.MT.Physics.update(dt, input, function (reason) {
          openDock(reason);
        });
        eras.update(dt, boat, onEraEvent);
        if (window.MT.LevelEngine) window.MT.LevelEngine.update(dt, boat, eras, onLevelEvent);
        if (window.MT.Items && window.MT.Items.update) window.MT.Items.update(dt, boat, eras, onLevelEvent);
        if (window.MT.PhaseEvents && window.MT.PhaseEvents.update) window.MT.PhaseEvents.update(dt, boat, eras, onLevelEvent);
        updateContextualCoach(dt, boat, eras);
        updateBounty(boat, eras);
      }
      updateHUD();
    } else if (!running) {
      if (window.MT.IntroCutscene && window.MT.IntroCutscene.isActive && window.MT.IntroCutscene.isActive()) {
        window.MT.IntroCutscene.update(dt);
      } else {
        eras.update(dt * 0.55, boat, null);
        boat.y = eras.getSurfaceY(boat.x, eras.getTime());
        boat.localPitch = Math.atan(eras.getSurfaceSlope(boat.x, eras.getTime())) * 0.8;
        boat.angle = boat.localPitch;
      }
    }

    var musicLv = boat.feverTimer > 0 ? 3 : (1 + Math.min(2, Math.floor(boat.trickCombo / 2)));
    var curEra = eras.getCurrentEra(boat.x);
    window.MT.Audio.update(dt, musicLv, eras.getMoonDescent(), curEra ? curEra.id : 'moon_sea');
    if (window.MT.Audio.updateBoatAmbience) {
      window.MT.Audio.updateBoatAmbience(boat, dt);
    }
    window.MT.RenderWorld.render(dt);

    requestAnimationFrame(loop);
  }

  function init() {
    cacheDom();
    if (window.MT.Platform) {
      window.MT.Platform.init(handlePause);
      if (window.MT.Platform.loadMuted()) {
        window.MT.Audio.setMuted(true);
        dom.btnMute.textContent = '声景：关';
      }
    }
    loadCoachFlags();
    window.MT.Shop.load();
    updateRebirthBadges();
    window.MT.Eras.reset(120, 'story');
    if (window.MT.LevelEngine) window.MT.LevelEngine.reset(120, 'story');
    window.MT.Physics.reset(120);
    window.MT.RenderWorld.init(dom.canvas);
    syncMobileHudClass();
    if (isCompactMobileLayout() && ((navigator && navigator.maxTouchPoints > 0) || window.innerWidth <= 920)) {
      touchMode = true;
      document.body.classList.add('touch-active');
    }
    bindEvents();
    playOpeningCutscene(false);
    requestAnimationFrame(loop);
  }

  window.addEventListener('DOMContentLoaded', init);
  return { init: init, startRun: startRun };
})();
