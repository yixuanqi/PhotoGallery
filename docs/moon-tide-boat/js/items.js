window.MT = window.MT || {};

// v14 Step 1：3 格「极简航海行囊」世界交互与演出模块
// 包含：
//   1) 时沙漂流瓶（Key 1）：1.85s 水彩天幕延时流转演出，平稳切至下一幕天象（自然初见落月后开放掉落与补给）
//   2) 珊瑚气泡囊（Key 2）：水下随时捏碎回满气息、清零冰海极寒、补燃料与微修船体
//   3) 星辉萤饵  （Key 3）：投出 12s 暖金漂浮光球，照亮灰海、召唤银鱼/冰海天使并提前照出暗影提灯鱼
//   4) 海域星潮漂流物：双海域定期浮现发光漂流瓶/珊瑚囊，靠近自动拾取补充行囊（满格自动折算星火）
window.MT.Items = (function () {
  var drifters = [];
  var activeLures = [];
  var bubbleBursts = [];
  var timelapse = null; // { elapsed, dur, startClock, deltaClock, targetName, motes }
  var nextId = 1;

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function getBedY(x, realm) {
    if (realm === 'frost_sea') {
      var pIce = window.MT.LevelEngine && window.MT.LevelEngine.getPlugin('frost_sea');
      if (pIce && typeof pIce.getSeabedY === 'function') return pIce.getSeabedY(x);
      return 398;
    }
    if (window.MT.Abyss && window.MT.Abyss.getSeabedY) return window.MT.Abyss.getSeabedY(x);
    return 396;
  }

  function pickDropItemId() {
    var shop = window.MT.Shop;
    if (!shop || !shop.getItemCount) return 'coral_bubble';
    var impactSeen = !!(shop.isMoonVaultCracked && shop.isMoonVaultCracked());
    var pool = impactSeen
      ? [
          { id: 'time_bottle', w: 0.40 },
          { id: 'coral_bubble', w: 0.30 },
          { id: 'star_lure', w: 0.30 }
        ]
      : [
          { id: 'coral_bubble', w: 0.54 },
          { id: 'star_lure', w: 0.46 }
        ];

    var avail = pool.filter(function (p) { return shop.getItemCount(p.id) < 3; });
    if (avail.length === 0) return null;
    var totalW = 0;
    avail.forEach(function (p) { totalW += p.w; });
    var r = Math.random() * totalW;
    for (var i = 0; i < avail.length; i++) {
      r -= avail[i].w;
      if (r <= 0) return avail[i].id;
    }
    return avail[avail.length - 1].id;
  }

  function buildDrifters(realm) {
    drifters = [];
    // 避开所有古碑/暖泉/遗物核心点，分布于宽阔中层与浅海探索动线上
    var spots = realm === 'frost_sea'
      ? [
          { x: 1120, y: 150 },
          { x: 3180, y: 210 },
          { x: 4920, y: 175 },
          { x: 7520, y: 195 },
          { x: 9040, y: 165 }
        ]
      : [
          { x: 1240, y: 155 },
          { x: 3440, y: 190 },
          { x: 4540, y: 168 },
          { x: 7260, y: 205 },
          { x: 8960, y: 160 }
        ];
    spots.forEach(function (sp, idx) {
      var clampedY = Math.min(sp.y, getBedY(sp.x, realm) - 70);
      drifters.push({
        id: nextId++,
        x: sp.x,
        y: clampedY,
        baseY: clampedY,
        phase: idx * 1.65 + 0.4,
        respawnTimer: 0
      });
    });
  }

  function reset(realm) {
    var r = realm || ((window.MT.Eras && window.MT.Eras.getActiveRealm) ? window.MT.Eras.getActiveRealm() : 'moon_sea');
    activeLures = [];
    bubbleBursts = [];
    timelapse = null;
    buildDrifters(r);
  }

  function getItemMeta(itemId) {
    var list = (window.MT.Config && window.MT.Config.SATCHEL_ITEMS) || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === itemId) return list[i];
    }
    return null;
  }

  function useItem(itemId, boat, eras, onEvent) {
    if (!itemId || !boat || !eras) return false;
    var shop = window.MT.Shop;
    if (!shop || !shop.getItemCount || shop.getItemCount(itemId) <= 0) return false;

    // 1. 时沙漂流瓶：触发 1.85s 水彩延时流转演出，平稳切至下一幕天象！
    if (itemId === 'time_bottle') {
      if (timelapse) return false;
      var nextInfo = eras.getNextPhaseTarget ? eras.getNextPhaseTarget() : null;
      if (!nextInfo) return false;
      if (!shop.useItem('time_bottle')) return false;

      var motes = [];
      for (var m = 0; m < 34; m++) {
        motes.push({
          x: Math.random(),
          y: Math.random(),
          len: 28 + Math.random() * 68,
          spd: 0.45 + Math.random() * 0.75,
          gold: m % 3 !== 0
        });
      }
      timelapse = {
        elapsed: 0,
        dur: 1.85,
        startClock: eras.getWorldClock ? eras.getWorldClock() : 0,
        deltaClock: nextInfo.delta,
        targetName: nextInfo.actName || '下幕潮汐',
        motes: motes
      };
      if (window.MT.Audio && window.MT.Audio.playTimeBottleChime) {
        window.MT.Audio.playTimeBottleChime();
      } else if (window.MT.Audio && window.MT.Audio.playPortalTransit) {
        window.MT.Audio.playPortalTransit();
      }
      if (eras.emitRing) eras.emitRing(boat.x, boat.y, '#ffeaa4');
      if (eras.addPopup) eras.addPopup(boat.x, boat.y - 54, '✦ 时沙流转 · ' + timelapse.targetName, '#fff2ba');
      if (typeof onEvent === 'function') onEvent('satchel_changed', { used: 'time_bottle', targetName: timelapse.targetName });
      return true;
    }

    // 2. 珊瑚气泡囊：瞬间满气、清零冰海极寒、回燃料与微修船体！
    if (itemId === 'coral_bubble') {
      if (!shop.useItem('coral_bubble')) return false;
      boat.breath = 1.0;
      boat.frostChill = 0;
      boat.fuel = Math.min(window.MT.Config.SURF.MAX_FUEL, (boat.fuel || 0) + 0.55);
      boat.hull = Math.min(boat.maxHull || 100, (boat.hull || 0) + 18);
      for (var b = 0; b < 18; b++) {
        var ang = (b / 18) * Math.PI * 2 + Math.random() * 0.25;
        var spd = 45 + Math.random() * 110;
        bubbleBursts.push({
          x: boat.x, y: boat.y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 35,
          r: 2.6 + Math.random() * 3.8,
          life: 0.9 + Math.random() * 0.45,
          maxLife: 1.35,
          pink: b % 3 === 0
        });
      }
      if (window.MT.Audio && window.MT.Audio.playCoralBubblePop) {
        window.MT.Audio.playCoralBubblePop();
      } else if (window.MT.Audio && window.MT.Audio.playAirPocketRefill) {
        window.MT.Audio.playAirPocketRefill();
      }
      if (eras.emitRing) eras.emitRing(boat.x, boat.y, '#ffb8d4');
      if (eras.addPopup) eras.addPopup(boat.x, boat.y - 46, '✦ 珊瑚气泡 · 气息全满', '#ffd4e6');
      if (typeof onEvent === 'function') onEvent('satchel_changed', { used: 'coral_bubble' });
      return true;
    }

    // 3. 星辉萤饵：在前方投出 12s 暖金漂浮光球，照明灰海 + 召唤鱼群/独角鲸 + 照出提灯鱼！
    if (itemId === 'star_lure') {
      if (!shop.useItem('star_lure')) return false;
      var dir = (typeof boat.facing === 'number') ? boat.facing : 1;
      var realm = (eras.getActiveRealm ? eras.getActiveRealm() : 'moon_sea');
      var lx = clamp(boat.x + dir * 64, 220, 9780);
      var ly = clamp(boat.y - 4, 24, getBedY(lx, realm) - 42);
      activeLures.push({
        id: nextId++,
        x: lx, y: ly, baseY: ly,
        vx: dir * 24,
        life: 12.0,
        maxLife: 12.0,
        phase: 0,
        pulseCd: 0
      });
      if (window.MT.Audio && window.MT.Audio.playStarLureCast) {
        window.MT.Audio.playStarLureCast();
      } else if (window.MT.Audio && window.MT.Audio.playSardineShimmer) {
        window.MT.Audio.playSardineShimmer();
      }
      if (eras.emitRing) eras.emitRing(lx, ly, '#ffe89e');
      if (eras.addPopup) eras.addPopup(lx, ly - 40, '✦ 星辉萤饵 · 照亮并吸引生灵', '#fff3c4');
      if (typeof onEvent === 'function') onEvent('satchel_changed', { used: 'star_lure' });
      return true;
    }

    return false;
  }

  function update(dt, boat, eras, onEvent) {
    if (!boat || !eras) return;
    var realm = eras.getActiveRealm ? eras.getActiveRealm() : 'moon_sea';

    // 1. 时沙漂流瓶 1.85s 延时摄影天象流动推进
    if (timelapse) {
      timelapse.elapsed += dt;
      var u = clamp(timelapse.elapsed / timelapse.dur, 0, 1);
      var eased = u < 0.5 ? (2 * u * u) : (1 - Math.pow(-2 * u + 2, 2) * 0.5);
      if (eras.setWorldClock) {
        var durCfg = realm === 'frost_sea'
          ? ((window.MT.Config.FROST_VOYAGE && window.MT.Config.FROST_VOYAGE.DURATION) || 360)
          : ((window.MT.Config.WORLD_CYCLE && window.MT.Config.WORLD_CYCLE.DURATION) || 370);
        var nextClk = (timelapse.startClock + timelapse.deltaClock * eased) % durCfg;
        eras.setWorldClock(nextClk);
      }
      if (u >= 1) {
        timelapse = null;
      }
    }

    // 2. 更新海域发光星潮漂流物拾取
    var shop = window.MT.Shop;
    for (var i = 0; i < drifters.length; i++) {
      var dr = drifters[i];
      if (dr.respawnTimer > 0) {
        dr.respawnTimer = Math.max(0, dr.respawnTimer - dt);
        continue;
      }
      dr.phase += dt * 2.3;
      dr.y = dr.baseY + Math.sin(dr.phase) * 9;
      if (Math.hypot(boat.x - dr.x, boat.y - dr.y) < 52) {
        dr.respawnTimer = 55.0;
        var dropId = pickDropItemId();
        if (dropId && shop && shop.addItem && shop.addItem(dropId, 1)) {
          var meta = getItemMeta(dropId);
          var label = meta ? meta.name : '航海道具';
          if (window.MT.Audio && window.MT.Audio.playItemPickup) window.MT.Audio.playItemPickup();
          else if (window.MT.Audio) window.MT.Audio.playHookCatch();
          if (eras.emitRing) eras.emitRing(dr.x, dr.y, '#ffeaa4');
          if (eras.addPopup) eras.addPopup(dr.x, dr.y - 36, '✦ 拾得「' + label + '」', '#fff3c6');
          if (typeof onEvent === 'function') onEvent('satchel_changed', { picked: dropId });
        } else {
          var st = boat.stats || { starMult: 1 };
          var stars = Math.round(22 * (st.starMult || 1));
          boat.runStars += stars;
          if (window.MT.Audio) window.MT.Audio.playHookCatch();
          if (eras.emitRing) eras.emitRing(dr.x, dr.y, '#c8f6ff');
          if (eras.addPopup) eras.addPopup(dr.x, dr.y - 34, '+' + stars + '✦', '#fff2ba');
        }
      }
    }

    // 3. 更新投放中的星辉萤饵（照亮灰海 + 吸引鱼群/独角鲸 + 识破提灯鱼！）
    for (var li = activeLures.length - 1; li >= 0; li--) {
      var lr = activeLures[li];
      lr.life -= dt;
      lr.phase += dt * 2.8;
      lr.x += lr.vx * dt;
      lr.vx *= Math.pow(0.28, dt);
      lr.y = lr.baseY + Math.sin(lr.phase) * 8;
      lr.pulseCd -= dt;
      if (lr.pulseCd <= 0) {
        lr.pulseCd = 0.65;
        if (realm === 'frost_sea') {
          if (window.MT.IceFauna && window.MT.IceFauna.attractByLure) {
            window.MT.IceFauna.attractByLure(lr.x, lr.y, boat, eras, onEvent);
          }
        } else {
          if (window.MT.AbyssFauna && window.MT.AbyssFauna.attractByLure) {
            window.MT.AbyssFauna.attractByLure(lr.x, lr.y, boat, eras, onEvent);
          }
          if (window.MT.PhaseEvents && window.MT.PhaseEvents.revealBuriedAt) {
            window.MT.PhaseEvents.revealBuriedAt(lr.x, lr.y, 320, eras);
          }
        }
      }
      if (lr.life <= 0) activeLures.splice(li, 1);
    }

    // 4. 更新珊瑚气泡囊绽放微粒
    for (var bi = bubbleBursts.length - 1; bi >= 0; bi--) {
      var bp = bubbleBursts[bi];
      bp.life -= dt;
      bp.x += bp.vx * dt;
      bp.y += bp.vy * dt;
      bp.vx *= Math.pow(0.22, dt);
      bp.vy += (-28 - bp.vy) * Math.min(1, dt * 2.4);
      if (bp.life <= 0) bubbleBursts.splice(bi, 1);
    }
  }

  function drawUnderWater(ctx, state) {
    var viewLeft = state.viewLeft;
    var viewRight = state.viewRight;
    var art = window.MT.Art;
    var goldGlow = art && art.getGlowSprite ? art.getGlowSprite('gold') : null;
    var pinkGlow = art && art.getGlowSprite ? art.getGlowSprite('pink') : null;
    var bubSp = art && art.getBubbleSprite ? art.getBubbleSprite() : null;

    ctx.save();

    // 1. 海域发光漂流瓶/星潮漂流物
    for (var i = 0; i < drifters.length; i++) {
      var dr = drifters[i];
      if (dr.respawnTimer > 0 || dr.x < viewLeft - 70 || dr.x > viewRight + 70) continue;
      var tw = 0.84 + 0.16 * Math.sin(dr.phase * 1.4);
      ctx.save();
      ctx.translate(dr.x, dr.y);
      ctx.rotate(Math.sin(dr.phase * 0.8) * 0.18);

      if (goldGlow) {
        var gd = 64 * tw;
        ctx.globalAlpha = 0.65 * tw;
        ctx.drawImage(goldGlow, -gd * 0.5, -gd * 0.5, gd, gd);
        ctx.globalAlpha = 1.0;
      }

      ctx.fillStyle = 'rgba(212, 248, 255, 0.54)';
      ctx.strokeStyle = 'rgba(255, 246, 212, 0.88)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, 2, 7.5, 9.5, 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();

      ctx.fillStyle = '#c88d58';
      ctx.fillRect(-3, -11.5, 6, 4.5);

      ctx.fillStyle = '#fff4ba';
      ctx.beginPath(); ctx.arc(0, 3.5, 3.6 * tw, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // 2. 投放中的星辉萤饵（大片柔和暖金水彩照明场 + 旋转星屑！）
    for (var li = 0; li < activeLures.length; li++) {
      var lr = activeLures[li];
      if (lr.x < viewLeft - 320 || lr.x > viewRight + 320) continue;
      var fade = clamp(Math.min(lr.life / 1.5, (lr.maxLife - lr.life) / 0.35 + 0.25), 0, 1);
      var pul = 0.90 + 0.10 * Math.sin(lr.phase * 2.2);

      ctx.save();
      ctx.globalAlpha = fade;
      var lightR = 240 * pul;
      var lg = ctx.createRadialGradient(lr.x, lr.y, 8, lr.x, lr.y, lightR);
      lg.addColorStop(0.0, 'rgba(255, 248, 206, 0.44)');
      lg.addColorStop(0.35, 'rgba(255, 224, 146, 0.20)');
      lg.addColorStop(0.75, 'rgba(154, 236, 248, 0.06)');
      lg.addColorStop(1.0, 'rgba(154, 236, 248, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.arc(lr.x, lr.y, lightR, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = '#fffbe0';
      ctx.beginPath(); ctx.arc(lr.x, lr.y, 6.2 * pul, 0, Math.PI * 2); ctx.fill();
      for (var k = 0; k < 3; k++) {
        var ka = lr.phase * 1.6 + (k * Math.PI * 2) / 3;
        var kx = lr.x + Math.cos(ka) * 18;
        var ky = lr.y + Math.sin(ka) * 12;
        ctx.fillStyle = k === 0 ? '#a8f8ff' : '#ffe89c';
        ctx.beginPath(); ctx.arc(kx, ky, 2.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    // 3. 珊瑚气泡囊绽放气泡
    for (var bi = 0; bi < bubbleBursts.length; bi++) {
      var bp = bubbleBursts[bi];
      var ba = clamp(bp.life / bp.maxLife, 0, 1);
      ctx.globalAlpha = ba * 0.88;
      if (bp.pink && pinkGlow) {
        var pd = bp.r * 5.2;
        ctx.drawImage(pinkGlow, bp.x - pd * 0.5, bp.y - pd * 0.5, pd, pd);
      }
      if (bubSp) {
        var bd = bp.r * 2.6;
        ctx.drawImage(bubSp, bp.x - bd * 0.5, bp.y - bd * 0.5, bd, bd);
      } else {
        ctx.strokeStyle = bp.pink ? '#ffc8de' : '#d6f8ff';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(bp.x, bp.y, bp.r, 0, Math.PI * 2); ctx.stroke();
      }
    }

    ctx.restore();
  }

  function drawScreenOverlay(ctx, state) {
    if (!timelapse) return;
    var W = state.W, H = state.H;
    var u = clamp(timelapse.elapsed / timelapse.dur, 0, 1);
    var env = Math.sin(u * Math.PI);

    ctx.save();
    var vg = ctx.createRadialGradient(W * 0.5, H * 0.42, Math.min(W, H) * 0.16, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
    vg.addColorStop(0.0, 'rgba(255, 246, 206, ' + (0.14 * env) + ')');
    vg.addColorStop(0.6, 'rgba(138, 224, 246, ' + (0.12 * env) + ')');
    vg.addColorStop(1.0, 'rgba(18, 32, 62, ' + (0.34 * env) + ')');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    ctx.lineCap = 'round';
    timelapse.motes.forEach(function (m) {
      var mx = ((m.x + u * m.spd * 1.45) % 1.15 - 0.08) * W;
      var my = m.y * H * 0.82;
      ctx.strokeStyle = m.gold
        ? ('rgba(255, 240, 182, ' + (0.45 * env) + ')')
        : ('rgba(164, 246, 255, ' + (0.38 * env) + ')');
      ctx.lineWidth = m.gold ? 2.0 : 1.4;
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.lineTo(mx - m.len * env, my - 4);
      ctx.stroke();
    });

    ctx.globalAlpha = env * 0.94;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff5d4';
    ctx.font = '500 18px "PingFang SC", "Microsoft YaHei", serif';
    ctx.fillText('✦ ' + timelapse.targetName + ' ✦', W * 0.5, H * 0.24);
    ctx.restore();
  }

  return {
    reset: reset,
    useItem: useItem,
    update: update,
    drawUnderWater: drawUnderWater,
    drawScreenOverlay: drawScreenOverlay,
    isTimelapseActive: function () { return !!timelapse; },
    getActiveLureCount: function () { return activeLures.length; },
    getDrifterCount: function () { return drifters.length; }
  };
})();
