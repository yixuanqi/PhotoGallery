window.MT = window.MT || {};

// v14 Step 2：双海域 10 幕专属动态玩法事件模块
// 第 1 海域《月潮之海》7 幕专属事件：
//   1) 暮光浅海：旧港漂流风灯 & 海鸥引路
//   2) 蓝眼泪深潮：双向荧光暗流赛道 & 声呐水母烟花环
//   3) 血月前兆：巨月大退潮古礁秘匣
//   4) 撞击沸海：截击炽金月陨（冲刺爆金核 + 稳定掉时沙瓶！）
//   5) 尘幕灰海：声呐盲探淤泥埋藏点（Q / 星辉饵显影 + 冲刺掘宝！）
//   6) 沉降回清：巨藻孢子授粉深海珊瑚花（连开 3 朵深海回响礼赞！）
//   7) 破晓晨海：低空晨雾星环 & 破晓鲸跃共振
// 第 2 海域《霜穹冰海》3 幕专属事件：
//   8) 极昼冰雾：冰间湖古船漂流补给箱
//   9) 翡翠粉紫极光：极光高速暖流 & 冰海天使共舞花环
//  10) 冰潮碎裂：厚冰下限时暖潮秘宝晶簇
window.MT.PhaseEvents = (function () {
  var activeRealm = 'moon_sea';
  var prevPhaseId = '';

  // Moon Sea 7-phase pools
  var twilightLanterns = [];   // 1. 暮光漂流风灯
  var biolumStreams = [];      // 2a. 蓝眼泪双向荧光暗流
  var jellyWreaths = [];       // 2b. 沉睡水母烟花环
  var tideChests = [];         // 3. 血月退潮古礁秘匣
  var goldenMeteors = [];      // 4. 沸海炽金月陨（动态下落）
  var meteorSpawnCd = 1.6;
  var ashCaches = [];          // 5. 灰海声呐盲探埋藏点
  var coralFlowers = [];       // 6. 回清巨藻授粉珊瑚花
  var coralBloomCount = 0;
  var coralSporeTrail = [];
  var dawnRings = [];          // 7a. 破晓低空晨雾金环
  var dawnWhales = [];         // 7b. 破晓跃浪小鲸共振

  // Frost Sea 3-phase pools
  var mistCrates = [];         // 8. 极昼古船漂流补给箱
  var auroraStreams = [];      // 9a. 极光暖流带
  var angelRings = [];         // 9b. 冰海天使共舞环
  var thawTreasures = [];      // 10. 冰潮限时秘宝晶簇

  // Shared celebratory watercolor burst particles (fireworks, petals, golden shards)
  var bursts = [];
  var streamToastCd = 0;

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function getMoonBedY(x) {
    return (window.MT.Abyss && window.MT.Abyss.getSeabedY) ? window.MT.Abyss.getSeabedY(x) : 396;
  }

  function getFrostBedY(x) {
    var pIce = window.MT.LevelEngine && window.MT.LevelEngine.getPlugin('frost_sea');
    return (pIce && typeof pIce.getSeabedY === 'function') ? pIce.getSeabedY(x) : 398;
  }

  function grantItemOrStars(itemId, fallbackStars, boat, eras, onEvent, x, y, prefix) {
    var shop = window.MT.Shop;
    var st = (boat && boat.stats) || { starMult: 1 };
    var canDrop = itemId && shop && shop.addItem && (itemId !== 'time_bottle' || (shop.isMoonVaultCracked && shop.isMoonVaultCracked()));
    if (canDrop && shop.addItem(itemId, 1)) {
      var names = { time_bottle: '时沙瓶', coral_bubble: '气泡囊', star_lure: '星辉饵' };
      var label = names[itemId] || '道具';
      if (eras && eras.addPopup) eras.addPopup(x, y - 40, (prefix || '✦ ') + '获「' + label + '」', '#fff3c4');
      if (typeof onEvent === 'function') onEvent('satchel_changed', { picked: itemId });
      return true;
    }
    var bonus = Math.round((fallbackStars || 24) * (st.starMult || 1));
    if (boat) boat.runStars += bonus;
    if (eras && eras.addPopup) eras.addPopup(x, y - 36, (prefix || '') + '+' + bonus + '✦', '#ffeaa4');
    return false;
  }

  function spawnBurst(x, y, count, colRGB, speed, upward) {
    for (var i = 0; i < count; i++) {
      var a = (i / count) * Math.PI * 2 + Math.random() * 0.35;
      var s = (speed || 110) * (0.45 + Math.random() * 0.85);
      bursts.push({
        x: x, y: y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - (upward || 0),
        r: 2.2 + Math.random() * 2.8,
        col: colRGB || '255, 236, 172',
        life: 0.75 + Math.random() * 0.45,
        maxLife: 1.2
      });
    }
  }

  function buildMoonEvents() {
    // 1. 暮光浅海：4 盏海面旧港漂流风灯 + 低飞海鸥指引
    twilightLanterns = [
      { x: 1080, collected: false, phase: 0.2, gullPhase: 0.8 },
      { x: 2560, collected: false, phase: 1.7, gullPhase: 2.3 },
      { x: 5420, collected: false, phase: 3.1, gullPhase: 3.7 },
      { x: 7420, collected: false, phase: 4.6, gullPhase: 5.1 }
    ];

    // 2a. 蓝眼泪深潮：2 段双向荧光暗流赛道（严守双向顺势加速！）
    biolumStreams = [
      { x0: 1220, x1: 2380, y: 145, h: 52, phase: 0.4, motes: [] },
      { x0: 4620, x1: 5860, y: 158, h: 54, phase: 2.1, motes: [] }
    ];
    biolumStreams.forEach(function (bs) {
      for (var i = 0; i < 6; i++) {
        var u = (i + 0.5) / 6;
        bs.motes.push({
          x: bs.x0 + u * (bs.x1 - bs.x0),
          y: bs.y + Math.sin(u * Math.PI * 2 + bs.phase) * 16,
          collected: false,
          phase: i * 0.9
        });
      }
    });

    // 2b. 蓝眼泪深潮：3 处沉睡水母烟花环（按 Q 声呐或游近引爆水彩烟花！）
    jellyWreaths = [
      { x: 1620, y: 185, bloomed: false, bloomAnim: 0, phase: 0.5 },
      { x: 4060, y: 205, bloomed: false, bloomAnim: 0, phase: 2.0 },
      { x: 7340, y: 195, bloomed: false, bloomAnim: 0, phase: 3.6 }
    ];

    // 3. 血月前兆：3 座潮间大退潮古礁秘匣（短促高能抢收！）
    tideChests = [
      { x: 1580, y: 84, opened: false, phase: 0.4 },
      { x: 3960, y: 88, opened: false, phase: 1.9 },
      { x: 6780, y: 86, opened: false, phase: 3.3 }
    ];

    // 4. 撞击沸海：动态截击炽金月陨
    goldenMeteors = [];
    meteorSpawnCd = 1.4;

    // 5. 尘幕灰海：4 处声呐盲探淤泥埋藏点（避开所有现有古碑/热泉/气室）
    var ashXs = [1360, 3620, 5540, 8240];
    ashCaches = ashXs.map(function (ax, idx) {
      return {
        x: ax,
        bedY: getMoonBedY(ax),
        revealed: 0, // 0..1（按 Q 声呐或星辉饵照亮！）
        dug: false,
        phase: idx * 1.4
      };
    });

    // 6. 沉降回清：4 株深海荧光珊瑚花蕾（巨藻孢子授粉连开 3 朵大礼！）
    var flXs = [1740, 4120, 6460, 8620];
    coralFlowers = flXs.map(function (fx, idx) {
      return {
        x: fx,
        bedY: getMoonBedY(fx),
        bloomed: false,
        bloomAnim: 0,
        phase: idx * 1.5
      };
    });
    coralBloomCount = 0;
    coralSporeTrail = [];

    // 7. 破晓晨海：3 组低空晨雾金环（y=-66..-84，W 键轻盈跃浪即可穿过！）+ 2 头破晓跃浪小鲸
    dawnRings = [
      { x: 1420, yOff: -68, passed: false, flash: 0, phase: 0.3 },
      { x: 3560, yOff: -74, passed: false, flash: 0, phase: 1.8 },
      { x: 6620, yOff: -70, passed: false, flash: 0, phase: 3.1 }
    ];
    dawnWhales = [
      { x: 2480, phase: 0.5, resonated: false, flash: 0 },
      { x: 7680, phase: 2.4, resonated: false, flash: 0 }
    ];
  }

  function buildFrostEvents() {
    // 8. 极昼冰雾：3 只冰间湖古船漂流补给箱
    mistCrates = [
      { x: 960,  collected: false, phase: 0.4 },
      { x: 2740, collected: false, phase: 1.9 },
      { x: 5060, collected: false, phase: 3.4 }
    ];

    // 9a. 翡翠粉紫极光：2 段极光高速暖流（双向顺势加速 + 自动驱散极寒！）
    auroraStreams = [
      { x0: 1260, x1: 2300, y: 175, h: 52, phase: 0.6 },
      { x0: 5440, x1: 6820, y: 205, h: 56, phase: 2.3 }
    ];

    // 9b. 翡翠粉紫极光：3 处冰海天使共舞光环
    angelRings = [
      { x: 1840, y: 195, bloomed: false, bloomAnim: 0, phase: 0.8 },
      { x: 4620, y: 215, bloomed: false, bloomAnim: 0, phase: 2.2 },
      { x: 7820, y: 190, bloomed: false, bloomAnim: 0, phase: 3.8 }
    ];

    // 10. 冰潮碎裂：3 处厚冰下限时暖潮秘宝晶簇（无需 Lv3 破冰舱即可在暖潮采掘！）
    var thXs = [1540, 4440, 8980];
    thawTreasures = thXs.map(function (tx, idx) {
      return {
        x: tx,
        bedY: getFrostBedY(tx),
        collected: false,
        phase: idx * 1.6
      };
    });
  }

  function reset(realm) {
    activeRealm = realm || ((window.MT.Eras && window.MT.Eras.getActiveRealm) ? window.MT.Eras.getActiveRealm() : 'moon_sea');
    prevPhaseId = '';
    bursts = [];
    streamToastCd = 0;
    if (activeRealm === 'frost_sea') {
      buildFrostEvents();
    } else {
      buildMoonEvents();
    }
  }

  // 每轮自然重新进入某幕时刷新该幕动态事件，让每一轮循环都有新鲜可玩内容！
  function refreshPhasePoolOnEnter(actId) {
    if (activeRealm === 'moon_sea') {
      if (actId === 'twilight') twilightLanterns.forEach(function (l) { l.collected = false; });
      else if (actId === 'biolum') {
        biolumStreams.forEach(function (bs) { bs.motes.forEach(function (m) { m.collected = false; }); });
        jellyWreaths.forEach(function (jw) { jw.bloomed = false; jw.bloomAnim = 0; });
      } else if (actId === 'storm') {
        tideChests.forEach(function (tc) { tc.opened = false; });
      } else if (actId === 'boil_abyss') {
        goldenMeteors = [];
        meteorSpawnCd = 1.1;
      } else if (actId === 'ash_sea') {
        ashCaches.forEach(function (ac) { ac.dug = false; ac.revealed = 0; });
      } else if (actId === 'kelp_abyss') {
        coralFlowers.forEach(function (cf) { cf.bloomed = false; cf.bloomAnim = 0; });
        coralBloomCount = 0;
      } else if (actId === 'dawn') {
        dawnRings.forEach(function (dr) { dr.passed = false; dr.flash = 0; });
        dawnWhales.forEach(function (dw) { dw.resonated = false; dw.flash = 0; });
      }
    } else {
      if (actId === 'polar_mist') mistCrates.forEach(function (mc) { mc.collected = false; });
      else if (actId === 'aurora_night') angelRings.forEach(function (ar) { ar.bloomed = false; ar.bloomAnim = 0; });
      else if (actId === 'ice_thaw') thawTreasures.forEach(function (tt) { tt.collected = false; });
    }
  }

  function revealBuriedAt(x, y, radius, eras) {
    var revealedAny = false;
    ashCaches.forEach(function (ac) {
      if (ac.dug) return;
      if (Math.hypot(ac.x - x, (ac.bedY - 14) - y) <= (radius || 320)) {
        if (ac.revealed < 0.35 && eras && eras.emitRing) eras.emitRing(ac.x, ac.bedY - 14, '#ffe89c');
        ac.revealed = 1.0;
        revealedAny = true;
      }
    });
    return revealedAny;
  }

  function onActiveSonar(boatX, boatY, radius, boat, eras, onEvent) {
    var eb = eras && eras.getEraBlend ? eras.getEraBlend(boatX) : null;
    var hit = false;

    if (activeRealm === 'moon_sea') {
      var sp = eb && eb.seaPhase;
      // 幕 2 蓝眼泪：声呐引爆沉睡水母烟花环！
      if (sp && (sp.biolum || 0) > 0.25) {
        jellyWreaths.forEach(function (jw) {
          if (jw.bloomed) return;
          if (Math.hypot(boatX - jw.x, boatY - jw.y) <= radius + 110) {
            jw.bloomed = true;
            jw.bloomAnim = 0.05;
            spawnBurst(jw.x, jw.y, 18, '142, 248, 255', 145, 25);
            spawnBurst(jw.x, jw.y, 10, '255, 224, 166', 90, 15);
            if (window.MT.Audio && window.MT.Audio.playFireworkChime) window.MT.Audio.playFireworkChime();
            if (eras && eras.emitRing) eras.emitRing(jw.x, jw.y, '#a4f8ff');
            grantItemOrStars('star_lure', 26, boat, eras, onEvent, jw.x, jw.y, '✦ 水母烟花 · ');
            hit = true;
          }
        });
      }
      // 幕 5 尘幕灰海：声呐盲探显影淤泥埋藏点！
      if (sp && (sp.ashSea || 0) > 0.25) {
        if (revealBuriedAt(boatX, boatY, radius + 120, eras)) {
          if (window.MT.Audio && window.MT.Audio.playResonanceChord) window.MT.Audio.playResonanceChord('crystal');
          if (eras && eras.addPopup) eras.addPopup(boatX, boatY - 46, '◈ 声呐探得灰海埋藏点 · 冲刺掘宝', '#ffeaa2');
          hit = true;
        }
      }
    } else {
      var fp = eb && eb.frostPhase;
      // 冰海幕 2 极光夜：声呐点亮冰海天使共舞花环！
      if (fp && (fp.aurora || 0) > 0.25) {
        angelRings.forEach(function (ar) {
          if (ar.bloomed) return;
          if (Math.hypot(boatX - ar.x, boatY - ar.y) <= radius + 120) {
            ar.bloomed = true;
            ar.bloomAnim = 0.05;
            if (boat) { boat.frostChill = 0; boat.breath = 1.0; }
            spawnBurst(ar.x, ar.y, 18, '255, 206, 232', 135, 20);
            spawnBurst(ar.x, ar.y, 12, '142, 252, 232', 100, 10);
            if (window.MT.Audio && window.MT.Audio.playFireworkChime) window.MT.Audio.playFireworkChime();
            if (eras && eras.emitRing) eras.emitRing(ar.x, ar.y, '#ffd2ea');
            grantItemOrStars('time_bottle', 30, boat, eras, onEvent, ar.x, ar.y, '✦ 天使极光舞 · ');
            hit = true;
          }
        });
      }
    }
    return hit;
  }

  function update(dt, boat, eras, onEvent) {
    if (!boat || !eras) return;
    var t = eras.getTime();
    var eb = eras.getEraBlend ? eras.getEraBlend(boat.x) : null;
    var st = boat.stats || { starMult: 1 };
    var inSub = !!(boat.isDiving || boat.inAbyss);
    if (streamToastCd > 0) streamToastCd = Math.max(0, streamToastCd - dt);

    // 同步当前海域 & 检测切换新幕时刷新该幕事件池
    var curRealm = eras.getActiveRealm ? eras.getActiveRealm() : 'moon_sea';
    if (curRealm !== activeRealm) {
      reset(curRealm);
    }

    if (activeRealm === 'moon_sea') {
      var sp = eb && eb.seaPhase;
      if (sp) {
        if (sp.actId && sp.actId !== prevPhaseId) {
          prevPhaseId = sp.actId;
          refreshPhasePoolOnEnter(sp.actId);
        }

        // === 幕 1：暮光浅海（旧港漂流风灯 & 海鸥引路）===
        if ((sp.twilight || 0) > 0.30) {
          var gotLanterns = 0;
          twilightLanterns.forEach(function (lt) {
            lt.phase += dt * 2.2;
            lt.gullPhase += dt * 3.1;
            if (lt.collected) { gotLanterns++; return; }
            var ly = eras.getSurfaceY(lt.x, t) - 6;
            if (Math.hypot(boat.x - lt.x, boat.y - ly) < 56) {
              lt.collected = true;
              gotLanterns++;
              var stVal = Math.round(18 * (st.starMult || 1));
              boat.runStars += stVal;
              spawnBurst(lt.x, ly, 12, '255, 232, 162', 90, 45);
              if (window.MT.Audio) window.MT.Audio.playHookCatch();
              if (eras.emitRing) eras.emitRing(lt.x, ly, '#ffe8a2');
              if (gotLanterns % 2 === 0) {
                grantItemOrStars('time_bottle', 20, boat, eras, onEvent, lt.x, ly, '✦ 暮光风灯 · ');
              } else if (eras.addPopup) {
                eras.addPopup(lt.x, ly - 34, '+' + stVal + '✦', '#ffeaa4');
              }
            }
          });
        }

        // === 幕 2：蓝眼泪深潮（双向荧光暗流赛道 & 水母烟花环）===
        if ((sp.biolum || 0) > 0.30) {
          biolumStreams.forEach(function (bs) {
            bs.phase += dt * 2.4;
            if (inSub && boat.x >= bs.x0 && boat.x <= bs.x1 && Math.abs(boat.y - bs.y) < bs.h) {
              // 严格双向顺势提速：顺着潜艇自身当前方向加速，绝不强行右推！
              var dirB = Math.abs(boat.vx) > 18 ? (boat.vx > 0 ? 1 : -1) : (boat.facing || 1);
              var capB = 415 + (st.rocketLv || 0) * 20;
              boat.vx = clamp(boat.vx + dirB * 195 * dt, -capB, capB);
              boat.breath = Math.min(1.0, (boat.breath || 0) + 0.14 * dt);
              if (streamToastCd <= 0) {
                streamToastCd = 4.5;
                if (window.MT.Audio && window.MT.Audio.playMantaGlide) window.MT.Audio.playMantaGlide();
              }
            }
            bs.motes.forEach(function (mt) {
              if (mt.collected) return;
              mt.phase += dt * 3.0;
              var my = mt.y + Math.sin(mt.phase) * 5;
              if (inSub && Math.hypot(boat.x - mt.x, boat.y - my) < 52) {
                mt.collected = true;
                var mv = Math.round(8 * (st.starMult || 1));
                boat.runStars += mv;
                boat.breath = Math.min(1.0, (boat.breath || 0) + 0.12);
                if (window.MT.Audio) window.MT.Audio.playHookCatch();
              }
            });
          });
          jellyWreaths.forEach(function (jw) {
            jw.phase += dt * 2.0;
            if (jw.bloomed && jw.bloomAnim < 1) jw.bloomAnim = Math.min(1, jw.bloomAnim + dt * 1.6);
          });
        }

        // === 幕 3：血月前兆（巨月大退潮古礁秘匣）===
        if ((sp.storm || 0) > 0.30) {
          tideChests.forEach(function (tc) {
            tc.phase += dt * 2.6;
            if (tc.opened) return;
            var ty = eras.getSurfaceY(tc.x, t) + tc.y;
            if (Math.hypot(boat.x - tc.x, boat.y - ty) < 58) {
              tc.opened = true;
              spawnBurst(tc.x, ty, 16, '255, 184, 146', 120, 35);
              if (window.MT.Audio && window.MT.Audio.playRelicFound) window.MT.Audio.playRelicFound();
              if (eras.emitRing) eras.emitRing(tc.x, ty, '#ffbfa0');
              var cStar = Math.round(28 * (st.starMult || 1));
              boat.runStars += cStar;
              grantItemOrStars('coral_bubble', 18, boat, eras, onEvent, tc.x, ty, '✦ 退潮秘匣 · ');
            }
          });
        }

        // === 幕 4：撞击沸海（截击炽金月陨：冲刺震碎掉高额星火 + 稳定补给时沙瓶！）===
        if ((sp.boilAbyss || 0) > 0.30) {
          meteorSpawnCd -= dt;
          if (meteorSpawnCd <= 0 && goldenMeteors.length < 3) {
            meteorSpawnCd = 4.6;
            var dirM = (boat.facing || 1);
            var mx = clamp(boat.x + dirM * (190 + Math.random() * 260) + (Math.random() - 0.5) * 160, 620, 9380);
            goldenMeteors.push({
              x: mx,
              y: eras.getSurfaceY(mx, t) + 34,
              vy: 42 + Math.random() * 18,
              r: 22,
              rot: Math.random() * 6.28,
              vRot: (Math.random() - 0.5) * 2.2,
              smashed: false,
              cooled: false
            });
          }
        }
        for (var gi = goldenMeteors.length - 1; gi >= 0; gi--) {
          var gm = goldenMeteors[gi];
          gm.y += gm.vy * dt;
          gm.rot += gm.vRot * dt;
          var gBed = getMoonBedY(gm.x);
          if (inSub && !gm.smashed && Math.hypot(boat.x - gm.x, boat.y - gm.y) < gm.r + 48) {
            var smashing = (boat.abyssDashTimer > 0 || boat.breachSmashTimer > 0 || Math.hypot(boat.vx, boat.vy) > 255);
            if (smashing) {
              gm.smashed = true;
              var mVal = Math.round(36 * (st.starMult || 1));
              boat.runStars += mVal;
              boat.breath = Math.min(1.0, (boat.breath || 0) + 0.25);
              spawnBurst(gm.x, gm.y, 20, '255, 224, 132', 165, 20);
              if (window.MT.Audio && window.MT.Audio.playGoldenMeteorBreak) window.MT.Audio.playGoldenMeteorBreak();
              if (window.MT.RenderWorld && window.MT.RenderWorld.triggerImpact) window.MT.RenderWorld.triggerImpact(0.030, 0.044, 5.2);
              if (eras.emitRing) eras.emitRing(gm.x, gm.y, '#ffe494');
              grantItemOrStars('time_bottle', 24, boat, eras, onEvent, gm.x, gm.y, '✦ 炽金月陨 · ');
            }
          }
          if (gm.smashed || gm.y >= gBed - 14 || (sp && (sp.boilAbyss || 0) < 0.15)) {
            goldenMeteors.splice(gi, 1);
          }
        }

        // === 幕 5：尘幕灰海（声呐盲探埋藏点：Q / 星辉饵显影后，靠近或冲刺掘出！）===
        if ((sp.ashSea || 0) > 0.30) {
          ashCaches.forEach(function (ac) {
            ac.phase += dt * 2.4;
            if (ac.dug) return;
            if (ac.revealed > 0.05) {
              ac.revealed = Math.max(0.18, ac.revealed - dt * 0.05);
            }
            var dCache = Math.hypot(boat.x - ac.x, boat.y - (ac.bedY - 18));
            if (inSub && dCache < 68 && (ac.revealed > 0.12 || boat.abyssDashTimer > 0)) {
              if (boat.abyssDashTimer > 0 || dCache < 44) {
                ac.dug = true;
                var aVal = Math.round(32 * (st.starMult || 1));
                boat.runStars += aVal;
                spawnBurst(ac.x, ac.bedY - 16, 16, '255, 232, 162', 135, 55);
                if (window.MT.Audio && window.MT.Audio.playRelicFound) window.MT.Audio.playRelicFound();
                if (eras.emitRing) eras.emitRing(ac.x, ac.bedY - 16, '#ffe8a4');
                grantItemOrStars('time_bottle', 22, boat, eras, onEvent, ac.x, ac.bedY - 20, '✦ 掘得灰海秘宝 · ');
              }
            }
          });
        }

        // === 幕 6：沉降回清（巨藻孢子授粉深海珊瑚花：游过即绽放，连开 3 朵触发深海回响！）===
        if ((sp.kelpAbyss || 0) > 0.30) {
          if (inSub && Math.hypot(boat.vx, boat.vy) > 45 && Math.random() < dt * 14) {
            coralSporeTrail.push({
              x: boat.x + (Math.random() - 0.5) * 18,
              y: boat.y + (Math.random() - 0.5) * 14,
              r: 1.8 + Math.random() * 1.8,
              life: 0.9,
              maxLife: 0.9
            });
          }
          coralFlowers.forEach(function (cf) {
            cf.phase += dt * 2.1;
            if (cf.bloomed) {
              cf.bloomAnim = Math.min(1, cf.bloomAnim + dt * 2.0);
              return;
            }
            if (inSub && Math.hypot(boat.x - cf.x, boat.y - (cf.bedY - 26)) < 68) {
              cf.bloomed = true;
              cf.bloomAnim = 0.08;
              coralBloomCount++;
              boat.breath = 1.0;
              boat.hull = Math.min(boat.maxHull || 100, (boat.hull || 0) + 12);
              var fStar = Math.round(22 * (st.starMult || 1));
              boat.runStars += fStar;
              spawnBurst(cf.x, cf.bedY - 26, 16, '255, 194, 224', 110, 40);
              if (window.MT.Audio && window.MT.Audio.playCoralBloom) window.MT.Audio.playCoralBloom(coralBloomCount);
              if (eras.emitRing) eras.emitRing(cf.x, cf.bedY - 26, '#ffc8e2');
              if (coralBloomCount === 3) {
                grantItemOrStars('coral_bubble', 36, boat, eras, onEvent, cf.x, cf.bedY - 36, '✦ 珊瑚三绽礼赞 · ');
              } else if (eras.addPopup) {
                eras.addPopup(cf.x, cf.bedY - 48, '✦ 珊瑚绽放 (' + coralBloomCount + '/3) +' + fStar + '✦', '#ffd6ea');
              }
            }
          });
        }

        // === 幕 7：破晓晨海（低空晨雾金环 + 破晓鲸跃共振！）===
        if ((sp.dawn || 0) > 0.30) {
          dawnRings.forEach(function (dr) {
            dr.phase += dt * 2.2;
            if (dr.flash > 0) dr.flash = Math.max(0, dr.flash - dt * 1.4);
            if (dr.passed) return;
            var ry = eras.getSurfaceY(dr.x, t) + dr.yOff;
            if (Math.hypot(boat.x - dr.x, boat.y - ry) < 56) {
              dr.passed = true;
              dr.flash = 1.0;
              var dStar = Math.round(28 * (st.starMult || 1));
              boat.runStars += dStar;
              boat.fuel = window.MT.Config.SURF.MAX_FUEL;
              spawnBurst(dr.x, ry, 16, '255, 238, 178', 115, 20);
              if (window.MT.Audio && window.MT.Audio.playFireworkChime) window.MT.Audio.playFireworkChime();
              if (eras.emitRing) eras.emitRing(dr.x, ry, '#ffeca4');
              if (eras.addPopup) eras.addPopup(dr.x, ry - 40, '✦ 破晓晨雾星环 +' + dStar + '✦', '#fff2c2');
            }
          });
          dawnWhales.forEach(function (dw) {
            dw.phase += dt * 1.5;
            if (dw.flash > 0) dw.flash = Math.max(0, dw.flash - dt * 1.2);
            if (dw.resonated) return;
            // 驾木舟跃出水面贴近破晓鲸跃区域即触发破晓共振！
            if (!boat.isDiving && !boat.inWater && Math.abs(boat.x - dw.x) < 170) {
              dw.resonated = true;
              dw.flash = 1.0;
              var wStar = Math.round(42 * (st.starMult || 1));
              boat.runStars += wStar;
              spawnBurst(dw.x, eras.getSurfaceY(dw.x, t) - 48, 22, '255, 232, 186', 140, 50);
              if (window.MT.Audio && window.MT.Audio.playResonanceChord) window.MT.Audio.playResonanceChord('whale');
              if (eras.emitRing) eras.emitRing(dw.x, eras.getSurfaceY(dw.x, t) - 40, '#ffe4b4');
              grantItemOrStars('time_bottle', 30, boat, eras, onEvent, dw.x, eras.getSurfaceY(dw.x, t) - 55, '✦ 破晓鲸跃共振 · ');
            }
          });
        }
      }
    } else {
      // ==================== 第 2 海域《霜穹冰海》3 幕专属事件 ====================
      var fp = eb && eb.frostPhase;
      if (fp) {
        if (fp.actId && fp.actId !== prevPhaseId) {
          prevPhaseId = fp.actId;
          refreshPhasePoolOnEnter(fp.actId);
        }

        // === 冰海幕 1：极昼冰雾（古船漂流补给箱）===
        if ((fp.polarMist || 0) > 0.30) {
          mistCrates.forEach(function (mc) {
            mc.phase += dt * 2.1;
            if (mc.collected) return;
            var cy = eras.getSurfaceY(mc.x, t) - 2;
            if (Math.hypot(boat.x - mc.x, boat.y - cy) < 58) {
              mc.collected = true;
              spawnBurst(mc.x, cy, 14, '214, 248, 255', 100, 40);
              if (window.MT.Audio && window.MT.Audio.playItemPickup) window.MT.Audio.playItemPickup();
              if (eras.emitRing) eras.emitRing(mc.x, cy, '#d4f8ff');
              grantItemOrStars(Math.random() < 0.55 ? 'coral_bubble' : 'star_lure', 26, boat, eras, onEvent, mc.x, cy, '✦ 古船补给箱 · ');
            }
          });
        }

        // === 冰海幕 2：翡翠粉紫极光（极光高速暖流 & 冰海天使共舞环）===
        if ((fp.aurora || 0) > 0.30) {
          auroraStreams.forEach(function (as) {
            as.phase += dt * 2.3;
            if (inSub && boat.x >= as.x0 && boat.x <= as.x1 && Math.abs(boat.y - as.y) < as.h) {
              var dirA = Math.abs(boat.vx) > 18 ? (boat.vx > 0 ? 1 : -1) : (boat.facing || 1);
              var capA = 410 + (st.rocketLv || 0) * 20;
              boat.vx = clamp(boat.vx + dirA * 185 * dt, -capA, capA);
              boat.frostChill = Math.max(0, (boat.frostChill || 0) - 0.85 * dt);
              boat.breath = Math.min(1.0, (boat.breath || 0) + 0.14 * dt);
            }
          });
          angelRings.forEach(function (ar) {
            ar.phase += dt * 2.2;
            if (ar.bloomed) {
              ar.bloomAnim = Math.min(1, ar.bloomAnim + dt * 1.8);
              return;
            }
            if (inSub && Math.hypot(boat.x - ar.x, boat.y - ar.y) < 62) {
              ar.bloomed = true;
              ar.bloomAnim = 0.08;
              boat.frostChill = 0;
              boat.breath = 1.0;
              spawnBurst(ar.x, ar.y, 18, '255, 206, 232', 130, 18);
              if (window.MT.Audio && window.MT.Audio.playFireworkChime) window.MT.Audio.playFireworkChime();
              if (eras.emitRing) eras.emitRing(ar.x, ar.y, '#ffd8ee');
              grantItemOrStars('time_bottle', 32, boat, eras, onEvent, ar.x, ar.y, '✦ 天使极光环 · ');
            }
          });
        }

        // === 冰海幕 3：冰潮碎裂（厚冰下限时暖潮秘宝晶簇）===
        if ((fp.thaw || 0) > 0.30) {
          thawTreasures.forEach(function (tt) {
            tt.phase += dt * 2.5;
            if (tt.collected) return;
            var ty = tt.bedY - 26;
            if (inSub && Math.hypot(boat.x - tt.x, boat.y - ty) < 64) {
              tt.collected = true;
              var tVal = Math.round(34 * (st.starMult || 1));
              boat.runStars += tVal;
              boat.frostChill = 0;
              spawnBurst(tt.x, ty, 18, '255, 224, 186', 140, 35);
              if (window.MT.Audio && window.MT.Audio.playGoldenMeteorBreak) window.MT.Audio.playGoldenMeteorBreak();
              if (eras.emitRing) eras.emitRing(tt.x, ty, '#ffe2be');
              grantItemOrStars('time_bottle', 20, boat, eras, onEvent, tt.x, ty, '✦ 冰潮秘宝 · ');
            }
          });
        }
      }
    }

    // 更新通用水彩粒子 & 巨藻孢子拖尾
    for (var bi = bursts.length - 1; bi >= 0; bi--) {
      var bp = bursts[bi];
      bp.life -= dt;
      bp.x += bp.vx * dt;
      bp.y += bp.vy * dt;
      bp.vx *= Math.pow(0.22, dt);
      bp.vy *= Math.pow(0.28, dt);
      if (bp.life <= 0) bursts.splice(bi, 1);
    }
    for (var si = coralSporeTrail.length - 1; si >= 0; si--) {
      var spP = coralSporeTrail[si];
      spP.life -= dt;
      spP.y -= 10 * dt;
      if (spP.life <= 0) coralSporeTrail.splice(si, 1);
    }
  }

  // ==================== 水下分层渲染 ====================
  function drawUnderWater(ctx, state) {
    var t = state.t;
    var eb = state.eb;
    var viewLeft = state.viewLeft;
    var viewRight = state.viewRight;
    var art = window.MT.Art;
    var eras = window.MT.Eras;
    var cyanSp = art && art.getGlowSprite ? art.getGlowSprite('cyan') : null;
    var goldSp = art && art.getGlowSprite ? art.getGlowSprite('gold') : null;
    var pinkSp = art && art.getGlowSprite ? art.getGlowSprite('pink') : null;
    var mintSp = art && art.getGlowSprite ? art.getGlowSprite('mint') : null;
    var amberSp = art && art.getGlowSprite ? art.getGlowSprite('amber') : null;

    ctx.save();

    if (activeRealm === 'moon_sea' && eb && eb.seaPhase) {
      var sp = eb.seaPhase;

      // 幕 2 蓝眼泪：双向荧光暗流带 + 沉睡水母烟花环
      if ((sp.biolum || 0) > 0.08) {
        var bMix = clamp(sp.biolum, 0, 1);
        ctx.save();
        biolumStreams.forEach(function (bs) {
          if (bs.x1 < viewLeft - 80 || bs.x0 > viewRight + 80) return;
          ctx.globalAlpha = bMix * 0.56;
          ctx.lineCap = 'round';
          for (var ln = -1; ln <= 1; ln++) {
            ctx.strokeStyle = ln === 0 ? 'rgba(136, 248, 255, 0.58)' : 'rgba(112, 224, 248, 0.28)';
            ctx.lineWidth = ln === 0 ? 3.2 : 1.5;
            ctx.beginPath();
            var xStart = Math.max(bs.x0, Math.floor(viewLeft / 32) * 32);
            var xEnd = Math.min(bs.x1, viewRight + 32);
            for (var sx = xStart; sx <= xEnd; sx += 32) {
              var sy = bs.y + ln * 16 + Math.sin(sx * 0.012 - t * 3.2 + bs.phase + ln) * 9;
              if (sx === xStart) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
            }
            ctx.stroke();
          }
          // 赛道内荧光星尘
          bs.motes.forEach(function (mt) {
            if (mt.collected || mt.x < viewLeft - 40 || mt.x > viewRight + 40) return;
            var my = mt.y + Math.sin(mt.phase) * 5;
            if (cyanSp) {
              ctx.globalAlpha = bMix * 0.85;
              ctx.drawImage(cyanSp, mt.x - 16, my - 16, 32, 32);
            }
            ctx.globalAlpha = bMix;
            ctx.fillStyle = '#e8ffff';
            ctx.beginPath(); ctx.arc(mt.x, my, 3.2, 0, Math.PI * 2); ctx.fill();
          });
        });

        // 沉睡水母烟花环
        jellyWreaths.forEach(function (jw) {
          if (jw.x < viewLeft - 120 || jw.x > viewRight + 120) return;
          var rBase = jw.bloomed ? (32 + jw.bloomAnim * 26) : (32 + Math.sin(jw.phase) * 4);
          ctx.globalAlpha = bMix * (jw.bloomed ? (1 - jw.bloomAnim * 0.65) : 0.90);
          if (cyanSp) {
            var gd = rBase * 3.0;
            ctx.drawImage(cyanSp, jw.x - gd * 0.5, jw.y - gd * 0.5, gd, gd);
          }
          for (var k = 0; k < 6; k++) {
            var a = jw.phase * 0.65 + (k / 6) * Math.PI * 2;
            var jx = jw.x + Math.cos(a) * rBase;
            var jy = jw.y + Math.sin(a) * (rBase * 0.72);
            ctx.fillStyle = jw.bloomed ? '#fff2be' : '#b8f8ff';
            ctx.beginPath(); ctx.arc(jx, jy, jw.bloomed ? 4.2 : 3.2, 0, Math.PI * 2); ctx.fill();
          }
          if (!jw.bloomed) {
            ctx.strokeStyle = 'rgba(182, 250, 255, 0.52)';
            ctx.lineWidth = 1.4;
            ctx.setLineDash([4, 5]);
            ctx.beginPath(); ctx.ellipse(jw.x, jw.y, rBase, rBase * 0.72, 0, 0, Math.PI * 2); ctx.stroke();
            ctx.setLineDash([]);
          }
        });
        ctx.restore();
      }

      // 幕 3 血月前兆：巨月大退潮古礁秘匣
      if ((sp.storm || 0) > 0.08) {
        var sMix = clamp(sp.storm, 0, 1);
        ctx.save();
        tideChests.forEach(function (tc) {
          if (tc.opened || tc.x < viewLeft - 80 || tc.x > viewRight + 80) return;
          var ty = eras.getSurfaceY(tc.x, t) + tc.y;
          var pul = 0.85 + 0.15 * Math.sin(tc.phase * 1.8);
          ctx.globalAlpha = sMix;
          if (amberSp) ctx.drawImage(amberSp, tc.x - 38 * pul, ty - 38 * pul, 76 * pul, 76 * pul);
          // 绘本古铜秘匣造型
          ctx.fillStyle = '#5c3c36';
          ctx.strokeStyle = '#ffcf98';
          ctx.lineWidth = 1.6;
          ctx.beginPath(); art.drawRoundedRect(ctx, tc.x - 13, ty - 9, 26, 18, 4); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#fff0b8';
          ctx.beginPath(); ctx.arc(tc.x, ty, 3.2 * pul, 0, Math.PI * 2); ctx.fill();
        });
        ctx.restore();
      }

      // 幕 4 撞击沸海：截击炽金月陨（炽亮暖金拖尾 + 碎岩内核！）
      if (goldenMeteors.length > 0) {
        ctx.save();
        goldenMeteors.forEach(function (gm) {
          if (gm.x < viewLeft - 100 || gm.x > viewRight + 100) return;
          if (goldSp) {
            ctx.globalAlpha = 0.92;
            ctx.drawImage(goldSp, gm.x - 56, gm.y - 56, 112, 112);
          }
          // 向上升腾的炽金泡尾
          ctx.globalAlpha = 0.52;
          ctx.strokeStyle = '#ffe292';
          ctx.lineWidth = 5;
          ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(gm.x, gm.y - 12); ctx.lineTo(gm.x + Math.sin(t * 7 + gm.rot) * 6, gm.y - 68); ctx.stroke();

          ctx.globalAlpha = 1.0;
          ctx.save();
          ctx.translate(gm.x, gm.y);
          ctx.rotate(gm.rot);
          ctx.fillStyle = '#6c3828';
          ctx.strokeStyle = '#fff0a8';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(-16, -6); ctx.lineTo(-4, -18); ctx.lineTo(14, -10);
          ctx.lineTo(17, 8); ctx.lineTo(2, 16); ctx.lineTo(-14, 10);
          ctx.closePath();
          ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#fff6cc';
          ctx.beginPath(); ctx.arc(0, 0, 5.5, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        });
        ctx.restore();
      }

      // 幕 5 尘幕灰海：声呐盲探埋藏点
      if ((sp.ashSea || 0) > 0.08) {
        var aMix = clamp(sp.ashSea, 0, 1);
        ctx.save();
        ashCaches.forEach(function (ac) {
          if (ac.dug || ac.x < viewLeft - 90 || ac.x > viewRight + 90) return;
          var ay = ac.bedY - 10;
          var rev = ac.revealed;
          ctx.globalAlpha = aMix * (0.28 + rev * 0.72);
          if (goldSp && rev > 0.08) {
            var dG = 66 + Math.sin(ac.phase * 2) * 10;
            ctx.drawImage(goldSp, ac.x - dG * 0.5, ay - dG * 0.5, dG, dG);
          }
          // 平时仅冒极微弱淤泥微泡；声呐/萤饵照亮后绽放暖金同心定位圈！
          ctx.strokeStyle = rev > 0.1 ? 'rgba(255, 236, 164, 0.92)' : 'rgba(196, 212, 224, 0.36)';
          ctx.lineWidth = rev > 0.1 ? 2.0 : 1.1;
          ctx.beginPath(); ctx.arc(ac.x, ay, rev > 0.1 ? (16 + Math.sin(ac.phase * 2.5) * 4) : 7, 0, Math.PI * 2); ctx.stroke();
          if (rev > 0.1) {
            ctx.fillStyle = '#fff5cf';
            ctx.beginPath(); ctx.arc(ac.x, ay, 4.2, 0, Math.PI * 2); ctx.fill();
          }
        });
        ctx.restore();
      }

      // 幕 6 沉降回清：巨藻孢子授粉深海珊瑚花
      if ((sp.kelpAbyss || 0) > 0.08) {
        var kMix = clamp(sp.kelpAbyss, 0, 1);
        ctx.save();
        // 金色孢子拖尾
        coralSporeTrail.forEach(function (spP) {
          var a = clamp(spP.life / spP.maxLife, 0, 1) * kMix;
          ctx.globalAlpha = a * 0.82;
          ctx.fillStyle = '#fff0b2';
          ctx.beginPath(); ctx.arc(spP.x, spP.y, spP.r, 0, Math.PI * 2); ctx.fill();
        });
        coralFlowers.forEach(function (cf) {
          if (cf.x < viewLeft - 90 || cf.x > viewRight + 90) return;
          var fy = cf.bedY - 22;
          var open = cf.bloomAnim;
          ctx.globalAlpha = kMix;
          if (pinkSp) {
            var gd = 44 + open * 46;
            ctx.globalAlpha = kMix * (0.36 + open * 0.54);
            ctx.drawImage(pinkSp, cf.x - gd * 0.5, fy - gd * 0.5, gd, gd);
          }
          ctx.globalAlpha = kMix;
          // 珊瑚花茎
          ctx.strokeStyle = '#48a498';
          ctx.lineWidth = 3.2;
          ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(cf.x, cf.bedY + 4); ctx.lineTo(cf.x, fy + 6); ctx.stroke();
          // 5 片水彩渐变花瓣随 bloomAnim 舒展盛放！
          var petalCount = 5;
          for (var p = 0; p < petalCount; p++) {
            var ang = -Math.PI * 0.5 + (p - 2) * (0.24 + open * 0.34);
            var pLen = 10 + open * 9;
            ctx.save();
            ctx.translate(cf.x, fy + 4);
            ctx.rotate(ang);
            ctx.fillStyle = cf.bloomed ? 'rgba(255, 198, 226, 0.90)' : 'rgba(182, 232, 236, 0.72)';
            ctx.beginPath(); ctx.ellipse(pLen * 0.6, 0, pLen * 0.65, 3.6 + open * 2.0, 0, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
          }
          ctx.fillStyle = cf.bloomed ? '#fff6c4' : '#c8f8ff';
          ctx.beginPath(); ctx.arc(cf.x, fy + 2, 3.6 + open * 2.2, 0, Math.PI * 2); ctx.fill();
        });
        ctx.restore();
      }
    } else if (activeRealm === 'frost_sea' && eb && eb.frostPhase) {
      var fp = eb.frostPhase;

      // 冰海幕 2 极光夜：极光高速暖流 + 冰海天使共舞光环
      if ((fp.aurora || 0) > 0.08) {
        var auM = clamp(fp.aurora, 0, 1);
        ctx.save();
        auroraStreams.forEach(function (as) {
          if (as.x1 < viewLeft - 80 || as.x0 > viewRight + 80) return;
          ctx.globalAlpha = auM * 0.52;
          ctx.lineCap = 'round';
          for (var ln = -1; ln <= 1; ln++) {
            ctx.strokeStyle = ln === 0 ? 'rgba(146, 252, 224, 0.62)' : 'rgba(208, 178, 255, 0.36)';
            ctx.lineWidth = ln === 0 ? 3.4 : 1.6;
            ctx.beginPath();
            var xStart = Math.max(as.x0, Math.floor(viewLeft / 32) * 32);
            var xEnd = Math.min(as.x1, viewRight + 32);
            for (var sx = xStart; sx <= xEnd; sx += 32) {
              var sy = as.y + ln * 16 + Math.sin(sx * 0.011 - t * 3.0 + as.phase + ln) * 10;
              if (sx === xStart) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
            }
            ctx.stroke();
          }
        });
        angelRings.forEach(function (ar) {
          if (ar.x < viewLeft - 120 || ar.x > viewRight + 120) return;
          var rA = ar.bloomed ? (30 + ar.bloomAnim * 24) : (30 + Math.sin(ar.phase) * 4);
          ctx.globalAlpha = auM * (ar.bloomed ? (1 - ar.bloomAnim * 0.65) : 0.92);
          if (pinkSp) ctx.drawImage(pinkSp, ar.x - rA * 1.4, ar.y - rA * 1.4, rA * 2.8, rA * 2.8);
          ctx.strokeStyle = ar.bloomed ? 'rgba(255, 240, 182, 0.84)' : 'rgba(255, 206, 232, 0.68)';
          ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.arc(ar.x, ar.y, rA, 0, Math.PI * 2); ctx.stroke();
          if (mintSp && !ar.bloomed) {
            ctx.drawImage(mintSp, ar.x - 18, ar.y - 18, 36, 36);
          }
        });
        ctx.restore();
      }

      // 冰海幕 3 冰潮碎裂：厚冰下限时暖潮秘宝晶簇
      if ((fp.thaw || 0) > 0.08) {
        var thM = clamp(fp.thaw, 0, 1);
        ctx.save();
        thawTreasures.forEach(function (tt) {
          if (tt.collected || tt.x < viewLeft - 90 || tt.x > viewRight + 90) return;
          var ty = tt.bedY - 24;
          var pul = 0.86 + 0.14 * Math.sin(tt.phase * 2.0);
          ctx.globalAlpha = thM;
          if (goldSp) ctx.drawImage(goldSp, tt.x - 42 * pul, ty - 42 * pul, 84 * pul, 84 * pul);
          ctx.fillStyle = '#ffe8c4';
          ctx.strokeStyle = '#fff8e2';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(tt.x, ty - 16); ctx.lineTo(tt.x + 11, ty);
          ctx.lineTo(tt.x, ty + 14); ctx.lineTo(tt.x - 11, ty);
          ctx.closePath();
          ctx.fill(); ctx.stroke();
        });
        ctx.restore();
      }
    }

    // 共享水彩庆祝微粒
    bursts.forEach(function (bp) {
      var a = clamp(bp.life / bp.maxLife, 0, 1);
      ctx.globalAlpha = a * 0.92;
      ctx.fillStyle = 'rgba(' + bp.col + ', 1)';
      ctx.beginPath(); ctx.arc(bp.x, bp.y, bp.r * a + 0.6, 0, Math.PI * 2); ctx.fill();
    });

    ctx.restore();
  }

  // ==================== 水面及低空分层渲染 ====================
  function drawWorldStructures(ctx, state) {
    var t = state.t;
    var eb = state.eb;
    var viewLeft = state.viewLeft;
    var viewRight = state.viewRight;
    var eras = window.MT.Eras;
    var art = window.MT.Art;
    var goldSp = art && art.getGlowSprite ? art.getGlowSprite('gold') : null;

    ctx.save();

    if (activeRealm === 'moon_sea' && eb && eb.seaPhase) {
      var sp = eb.seaPhase;

      // 幕 1 暮光浅海：水面漂浮旧港暖纸风灯 + 伴飞水彩海鸥剪影
      if ((sp.twilight || 0) > 0.08) {
        var twM = clamp(sp.twilight, 0, 1);
        twilightLanterns.forEach(function (lt) {
          if (lt.collected || lt.x < viewLeft - 90 || lt.x > viewRight + 90) return;
          var ly = eras.getSurfaceY(lt.x, t) - 6;
          var sway = Math.sin(lt.phase) * 0.14;
          ctx.save();
          ctx.globalAlpha = twM;
          ctx.translate(lt.x, ly);
          ctx.rotate(sway);
          if (goldSp) ctx.drawImage(goldSp, -34, -36, 68, 68);
          // 暖金圆纸风灯
          ctx.fillStyle = '#fff2c4';
          ctx.strokeStyle = '#c8884c';
          ctx.lineWidth = 1.4;
          ctx.beginPath(); art.drawRoundedRect(ctx, -7, -14, 14, 16, 4); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#5a3a2e';
          ctx.fillRect(-9, 1, 18, 3.5);
          // 上方低飞水彩海鸥小剪影（纯画面指引漂流灯位置！）
          var gx = Math.sin(lt.gullPhase * 0.7) * 18;
          var gy = -56 + Math.cos(lt.gullPhase) * 8;
          var flap = Math.sin(lt.gullPhase * 2.6) * 4;
          ctx.strokeStyle = 'rgba(255, 246, 232, 0.76)';
          ctx.lineWidth = 1.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(gx - 9, gy + flap); ctx.quadraticCurveTo(gx - 4, gy - 4, gx, gy);
          ctx.quadraticCurveTo(gx + 4, gy - 4, gx + 9, gy + flap);
          ctx.stroke();
          ctx.restore();
        });
      }

      // 幕 7 破晓晨海：玫瑰金低空晨雾星环 + 破晓跃浪小鲸剪影
      if ((sp.dawn || 0) > 0.08) {
        var dM = clamp(sp.dawn, 0, 1);
        dawnRings.forEach(function (dr) {
          if (dr.passed && dr.flash <= 0.02) return;
          if (dr.x < viewLeft - 90 || dr.x > viewRight + 90) return;
          var ry = eras.getSurfaceY(dr.x, t) + dr.yOff + Math.sin(dr.phase) * 4;
          ctx.save();
          ctx.globalAlpha = dM * (dr.passed ? dr.flash : 0.92);
          if (goldSp) ctx.drawImage(goldSp, dr.x - 44, ry - 44, 88, 88);
          ctx.strokeStyle = '#fff0b2';
          ctx.lineWidth = 2.6;
          ctx.beginPath(); ctx.ellipse(dr.x, ry, 14, 30, 0, 0, Math.PI * 2); ctx.stroke();
          ctx.restore();
        });

        dawnWhales.forEach(function (dw) {
          if (dw.x < viewLeft - 180 || dw.x > viewRight + 180) return;
          var leap = Math.max(0, Math.sin(dw.phase));
          if (leap < 0.06) return;
          var wy = eras.getSurfaceY(dw.x, t) + 16 - leap * 68;
          ctx.save();
          ctx.globalAlpha = dM * Math.min(1, leap * 1.4);
          ctx.translate(dw.x, wy);
          ctx.rotate(-0.35 + (1 - leap) * 0.55);
          ctx.fillStyle = dw.resonated ? '#ffe6a8' : '#5286a6';
          ctx.beginPath();
          ctx.ellipse(0, 0, 38, 15, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        });
      }
    } else if (activeRealm === 'frost_sea' && eb && eb.frostPhase) {
      var fp = eb.frostPhase;
      // 冰海幕 1 极昼冰雾：冰间湖缚绳古木补给箱
      if ((fp.polarMist || 0) > 0.08) {
        var mM = clamp(fp.polarMist, 0, 1);
        mistCrates.forEach(function (mc) {
          if (mc.collected || mc.x < viewLeft - 80 || mc.x > viewRight + 80) return;
          var cy = eras.getSurfaceY(mc.x, t) - 2;
          ctx.save();
          ctx.globalAlpha = mM;
          ctx.translate(mc.x, cy);
          ctx.rotate(Math.sin(mc.phase) * 0.10);
          if (goldSp) ctx.drawImage(goldSp, -30, -32, 60, 60);
          ctx.fillStyle = '#6c4c3c';
          ctx.strokeStyle = '#d8b48c';
          ctx.lineWidth = 1.5;
          ctx.beginPath(); art.drawRoundedRect(ctx, -12, -10, 24, 18, 3); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#fff5cf';
          ctx.beginPath(); ctx.arc(0, -13, 3.0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        });
      }
    }

    ctx.restore();
  }

  function getEventStateForAudit() {
    return {
      realm: activeRealm,
      twilightLanternsCollected: twilightLanterns.filter(function (x) { return x.collected; }).length,
      jellyWreathsBloomed: jellyWreaths.filter(function (x) { return x.bloomed; }).length,
      tideChestsOpened: tideChests.filter(function (x) { return x.opened; }).length,
      goldenMeteorCount: goldenMeteors.length,
      ashCachesDug: ashCaches.filter(function (x) { return x.dug; }).length,
      coralBlooms: coralBloomCount,
      dawnRingsPassed: dawnRings.filter(function (x) { return x.passed; }).length,
      dawnWhalesResonated: dawnWhales.filter(function (x) { return x.resonated; }).length,
      mistCratesCollected: mistCrates.filter(function (x) { return x.collected; }).length,
      angelRingsBloomed: angelRings.filter(function (x) { return x.bloomed; }).length,
      thawTreasuresCollected: thawTreasures.filter(function (x) { return x.collected; }).length
    };
  }

  return {
    reset: reset,
    update: update,
    onActiveSonar: onActiveSonar,
    revealBuriedAt: revealBuriedAt,
    drawUnderWater: drawUnderWater,
    drawWorldStructures: drawWorldStructures,
    getEventStateForAudit: getEventStateForAudit
  };
})();
