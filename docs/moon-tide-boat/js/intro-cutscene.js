window.MT = window.MT || {};

// v14.1 引擎内实时手绘水彩开篇过场动画（7.4 秒，100% 复用游戏真实渲染引擎，零外部视频）
// 演进节奏：
//   0.0s ~ 2.0s  暮光落月与远海灯塔：广角运镜扫过巨月、风化石拱灯塔与海面漂流风灯
//   2.0s ~ 4.4s  孤舟启航与蓝潮微光：小小木舟点亮暖灯滑入港湾，镜头轻俯掠过水下荧光水母与银鱼群
//   4.4s ~ 6.4s  书名浮现《月潮孤舟》：黄金构图定格，弯月徽记与烫金手写书名在海天间缓缓浮现
//   6.4s ~ 7.4s  无缝转入起始菜单：电影遮幅轻盈收起，直接落入实时流动的起始菜单准备解缆探索
window.MT.IntroCutscene = (function () {
  var DURATION = 7.4;
  var HANDOFF_AT = 6.75;

  var active = false;
  var elapsed = 0;
  var skipping = false;
  var skipElapsed = 0;
  var skipDur = 0.42;
  var skipStartState = null;
  var titleSoundFired = false;
  var handoffFired = false;
  var onCompleteCb = null;
  var onRevealMenuCb = null;

  var starDust = [];
  var camState = { x: 1040, y: -42, zoom: 0.78 };

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(e0, e1, x) {
    if (e0 === e1) return x < e0 ? 0 : 1;
    var u = clamp((x - e0) / (e1 - e0), 0, 1);
    return u * u * (3 - 2 * u);
  }

  function easeInOutCubic(u) {
    u = clamp(u, 0, 1);
    return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) * 0.5;
  }

  function seedDust() {
    starDust = [];
    for (var i = 0; i < 32; i++) {
      starDust.push({
        u: (i * 0.6180339) % 1,
        v: 0.14 + ((i * 0.371) % 0.70),
        r: 1.2 + (i % 3) * 0.75,
        spd: 0.018 + (i % 4) * 0.008,
        phase: i * 1.13,
        gold: i % 3 !== 0
      });
    }
  }

  function start(opts) {
    opts = opts || {};
    onCompleteCb = typeof opts.onComplete === 'function' ? opts.onComplete : null;
    onRevealMenuCb = typeof opts.onRevealMenu === 'function' ? opts.onRevealMenu : null;

    active = true;
    elapsed = 0;
    skipping = false;
    skipElapsed = 0;
    skipStartState = null;
    titleSoundFired = false;
    handoffFired = false;
    seedDust();

    var eras = window.MT.Eras;
    var boat = window.MT.Physics && window.MT.Physics.getBoat ? window.MT.Physics.getBoat() : null;
    if (eras) {
      if (eras.setActiveRealm) eras.setActiveRealm('moon_sea');
      eras.reset(260, 'story');
      if (eras.setWorldClock) eras.setWorldClock(18);
    }
    if (window.MT.LevelEngine) window.MT.LevelEngine.reset(260, 'story');
    if (window.MT.Items && window.MT.Items.reset) window.MT.Items.reset('moon_sea');
    if (window.MT.PhaseEvents && window.MT.PhaseEvents.reset) window.MT.PhaseEvents.reset('moon_sea');
    if (window.MT.Physics) {
      boat = window.MT.Physics.reset(260);
    }
    if (boat && eras) {
      boat.x = 245;
      boat.y = eras.getSurfaceY(boat.x, eras.getTime());
      boat.vx = 52;
      boat.vy = 0;
      boat.facing = 1;
      boat.facingSmooth = 1;
      boat.isDiving = false;
      boat.inAbyss = false;
      boat.inWater = true;
      boat.subMorph = 0;
      boat.spotlightStrength = 0;
    }

    camState.x = 1040;
    camState.y = -42;
    camState.zoom = 0.78;

    if (window.MT.Audio && window.MT.Audio.playIntroCue) {
      window.MT.Audio.playIntroCue('open');
    }
  }

  function skip() {
    if (!active || skipping) return;
    skipping = true;
    skipElapsed = 0;
    skipStartState = {
      camX: camState.x,
      camY: camState.y,
      camZoom: camState.zoom,
      clock: (window.MT.Eras && window.MT.Eras.getWorldClock) ? window.MT.Eras.getWorldClock() : 22
    };
  }

  function cancelImmediate() {
    active = false;
    skipping = false;
    onCompleteCb = null;
    onRevealMenuCb = null;
  }

  function finishCutscene() {
    if (!handoffFired && typeof onRevealMenuCb === 'function') {
      handoffFired = true;
      onRevealMenuCb();
    }
    var cb = onCompleteCb;
    active = false;
    skipping = false;
    onCompleteCb = null;
    onRevealMenuCb = null;
    if (typeof cb === 'function') cb();
  }

  function update(dt) {
    if (!active) return false;
    var eras = window.MT.Eras;
    var boat = window.MT.Physics && window.MT.Physics.getBoat ? window.MT.Physics.getBoat() : null;
    if (!eras || !boat) {
      finishCutscene();
      return false;
    }

    // 推进环境水波与水下生态动画（不消耗耐久/气息，保持纯美水彩实景！）
    eras.update(dt * 0.72, boat, null);
    if (window.MT.AbyssFauna && window.MT.AbyssFauna.update) {
      window.MT.AbyssFauna.update(dt * 0.75, boat, eras, null);
    }
    if (window.MT.PhaseEvents && window.MT.PhaseEvents.update) {
      window.MT.PhaseEvents.update(dt * 0.75, boat, eras, null);
    }

    var homeX = (window.MT.Config && window.MT.Config.WORLD_CYCLE && window.MT.Config.WORLD_CYCLE.HOME_X) || 520;
    var tNow = eras.getTime();

    if (skipping) {
      skipElapsed += dt;
      var su = easeInOutCubic(skipElapsed / skipDur);
      boat.x = lerp(boat.x, homeX, Math.min(1, dt * 10));
      boat.y = eras.getSurfaceY(boat.x, tNow);
      boat.localPitch = clamp(Math.atan(eras.getSurfaceSlope(boat.x, tNow)), -0.35, 0.35);
      boat.angle = boat.localPitch;
      boat.vx = 0;

      camState.x = lerp(skipStartState.camX, homeX - 65, su);
      camState.y = lerp(skipStartState.camY, -10, su);
      camState.zoom = lerp(skipStartState.camZoom, 0.94, su);
      if (eras.setWorldClock) eras.setWorldClock(lerp(skipStartState.clock, 22, su));

      if (skipElapsed >= skipDur * 0.45 && !handoffFired && typeof onRevealMenuCb === 'function') {
        handoffFired = true;
        onRevealMenuCb();
      }
      if (skipElapsed >= skipDur) {
        finishCutscene();
      }
      return true;
    }

    elapsed += dt;

    // 1. 天象呼吸曲线：0..2.0s 暖暮光 -> 2.0..4.2s 轻掠蓝眼泪星海微光 -> 4.2..7.4s 归于温润暮光玫瑰金
    var biolumBreath = Math.sin(smoothstep(1.75, 4.75, elapsed) * Math.PI);
    var targetClock = 18 + biolumBreath * 68 + smoothstep(4.6, 7.2, elapsed) * 6;
    if (eras.setWorldClock) eras.setWorldClock(targetClock);

    // 2. 小小木舟优雅滑入灯塔海湾（245 -> 520），随真实海浪起伏
    var sailU = easeInOutCubic(clamp((elapsed - 0.5) / 4.2, 0, 1));
    var prevBoatX = boat.x;
    boat.x = lerp(245, homeX, sailU);
    boat.vx = dt > 0.0001 ? (boat.x - prevBoatX) / dt : 0;
    boat.y = eras.getSurfaceY(boat.x, tNow);
    boat.vy = 0;
    boat.facing = 1;
    boat.facingSmooth = 1;
    boat.inWater = true;
    boat.isDiving = false;
    boat.inAbyss = false;
    boat.subMorph = 0;
    boat.localPitch = clamp(Math.atan(eras.getSurfaceSlope(boat.x, tNow)) * 0.85, -0.34, 0.34);
    boat.angle = boat.localPitch;

    // 3. 电影级三段丝滑运镜（广角扫灯塔 -> 轻俯掠蓝眼泪水下生灵 -> 黄金构图定格出书名！）
    var p1 = easeInOutCubic(clamp(elapsed / 2.2, 0, 1));
    var p2 = easeInOutCubic(clamp((elapsed - 2.0) / 2.6, 0, 1));
    var p3 = easeInOutCubic(clamp((elapsed - 4.4) / 2.6, 0, 1));

    var cx = lerp(1040, 740, p1);
    cx = lerp(cx, 560, p2);
    cx = lerp(cx, homeX - 65, p3);

    // 在第 2.0s ~ 4.4s 镜头轻柔下探，让玩家透过半透明水彩海面瞥见蓝眼泪荧光水母与银鱼群！
    var dipWave = Math.sin(smoothstep(1.9, 4.5, elapsed) * Math.PI);
    var cy = lerp(-44, -14, p1) + dipWave * 46;
    cy = lerp(cy, -10, p3);

    var cz = lerp(0.78, 0.85, p1);
    cz = lerp(cz, 0.93, p2);
    cz = lerp(cz, 0.94, p3);

    camState.x = cx;
    camState.y = cy;
    camState.zoom = cz;

    // 4.45s 书名浮现刹那奏响空灵月潮铃音！
    if (elapsed >= 4.45 && !titleSoundFired) {
      titleSoundFired = true;
      if (window.MT.Audio && window.MT.Audio.playIntroCue) {
        window.MT.Audio.playIntroCue('title');
      }
    }

    // 6.75s 提前柔和呼出起始菜单，与遮幅退场完美叠化，零生硬切屏！
    if (elapsed >= HANDOFF_AT && !handoffFired && typeof onRevealMenuCb === 'function') {
      handoffFired = true;
      onRevealMenuCb();
    }

    if (elapsed >= DURATION) {
      finishCutscene();
    }
    return true;
  }

  function getCameraOverride() {
    if (!active) return null;
    return {
      x: camState.x,
      y: camState.y,
      zoom: camState.zoom
    };
  }

  function drawOverlay(ctx, state) {
    if (!active) return;
    var W = state.W, H = state.H;

    // 1. 电影级上下水彩墨蓝宽银幕遮幅（进场展开，6.3s 后优雅收起，跳过时快收）
    var barFactor;
    if (skipping) {
      barFactor = 1 - smoothstep(0, skipDur * 0.72, skipElapsed);
    } else {
      barFactor = smoothstep(0.0, 0.65, elapsed) * (1 - smoothstep(6.25, 7.25, elapsed));
    }
    var barH = Math.round(Math.min(68, H * 0.088) * barFactor);

    ctx.save();
    if (barH > 1) {
      ctx.fillStyle = 'rgba(11, 16, 34, 0.92)';
      ctx.fillRect(0, 0, W, barH);
      ctx.fillRect(0, H - barH, W, barH);

      // 极细黄铜描边线，呼应全作绘本黄铜罗盘美学
      ctx.strokeStyle = 'rgba(238, 206, 144, ' + (0.34 * barFactor) + ')';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(0, barH + 0.5); ctx.lineTo(W, barH + 0.5);
      ctx.moveTo(0, H - barH - 0.5); ctx.lineTo(W, H - barH - 0.5);
      ctx.stroke();
    }

    // 2. 柔美水彩星尘缓升（贯穿中后段，衬托书名浮现）
    var dustVis = skipping
      ? (1 - smoothstep(0, skipDur * 0.5, skipElapsed))
      : (smoothstep(1.2, 2.6, elapsed) * (1 - smoothstep(6.3, 7.2, elapsed)));
    if (dustVis > 0.02) {
      starDust.forEach(function (sd) {
        var sx = ((sd.u + elapsed * 0.012) % 1) * W;
        var sy = (((sd.v - elapsed * sd.spd) % 1) + 1) % 1 * H;
        var tw = 0.55 + 0.45 * Math.sin(elapsed * 2.8 + sd.phase);
        ctx.fillStyle = sd.gold
          ? ('rgba(255, 240, 192, ' + (0.48 * dustVis * tw) + ')')
          : ('rgba(168, 246, 255, ' + (0.42 * dustVis * tw) + ')');
        ctx.beginPath(); ctx.arc(sx, sy, sd.r, 0, Math.PI * 2); ctx.fill();
      });
    }

    // 3. 4.35s ~ 6.75s 书名主视觉浮现：「月 潮 孤 舟」 + 弯月徽记 + MOON TIDE SKIFF
    var titleAlpha = skipping
      ? 0
      : (smoothstep(4.35, 5.15, elapsed) * (1 - smoothstep(6.25, 6.85, elapsed)));
    if (titleAlpha > 0.01) {
      var titleLift = (1 - smoothstep(4.35, 5.25, elapsed)) * 16 - smoothstep(6.25, 6.85, elapsed) * 10;
      var cx = W * 0.5;
      var cy = Math.max(barH + 92, H * 0.34) + titleLift;

      // 书名背后的极柔月晕烘托（确保高对比度清晰可辨，绝无生硬黑框！）
      var haloR = Math.min(340, W * 0.36);
      var tHalo = ctx.createRadialGradient(cx, cy + 4, 10, cx, cy + 4, haloR);
      tHalo.addColorStop(0.0, 'rgba(18, 26, 52, ' + (0.46 * titleAlpha) + ')');
      tHalo.addColorStop(0.55, 'rgba(24, 34, 62, ' + (0.20 * titleAlpha) + ')');
      tHalo.addColorStop(1.0, 'rgba(24, 34, 62, 0)');
      ctx.fillStyle = tHalo;
      ctx.beginPath(); ctx.ellipse(cx, cy + 4, haloR, haloR * 0.46, 0, 0, Math.PI * 2); ctx.fill();

      ctx.save();
      ctx.globalAlpha = titleAlpha;
      ctx.textAlign = 'center';

      // 手绘弯月与小舟极简徽记
      ctx.strokeStyle = 'rgba(255, 234, 174, 0.88)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy - 52, 10, 0.45, Math.PI * 1.65);
      ctx.stroke();
      ctx.fillStyle = '#fff5d0';
      ctx.beginPath(); ctx.arc(cx + 5, cy - 55, 1.8, 0, Math.PI * 2); ctx.fill();

      // 主书名：《月 潮 孤 舟》
      var titleSize = Math.round(Math.max(36, Math.min(58, W * 0.052)));
      ctx.shadowColor = 'rgba(255, 224, 148, 0.52)';
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#fff8ea';
      ctx.font = '500 ' + titleSize + 'px "Songti SC", "STSong", "Noto Serif SC", "PingFang SC", Georgia, serif';
      ctx.fillText('月　潮　孤　舟', cx, cy + 6);
      ctx.shadowBlur = 0;

      // 细黄铜光丝分割线（随出现动画自中心向两侧轻盈展开）
      var lineHalf = Math.min(132, W * 0.14) * smoothstep(4.55, 5.35, elapsed);
      var lg = ctx.createLinearGradient(cx - lineHalf, cy + 24, cx + lineHalf, cy + 24);
      lg.addColorStop(0.0, 'rgba(255, 232, 174, 0)');
      lg.addColorStop(0.5, 'rgba(255, 236, 182, 0.82)');
      lg.addColorStop(1.0, 'rgba(255, 232, 174, 0)');
      ctx.strokeStyle = lg;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx - lineHalf, cy + 24);
      ctx.lineTo(cx + lineHalf, cy + 24);
      ctx.stroke();

      // 英文副标题与诗意短句
      ctx.fillStyle = 'rgba(246, 222, 168, 0.90)';
      ctx.font = '600 12px Georgia, "Times New Roman", serif';
      ctx.fillText('M O O N   T I D E   S K I F F', cx, cy + 44);
      ctx.restore();
    }

    // 4. 开场 0.0s ~ 0.85s 柔和墨蓝水彩渐明幕布
    if (!skipping && elapsed < 0.90) {
      var fadeIn = 1 - smoothstep(0.0, 0.85, elapsed);
      ctx.fillStyle = 'rgba(12, 17, 36, ' + fadeIn + ')';
      ctx.fillRect(0, 0, W, H);
    }

    // 5. 右下角克制半透明跳过轻提示（0.85s 后浮现，6.2s 隐退）
    var hintA = skipping ? 0 : (smoothstep(0.85, 1.45, elapsed) * (1 - smoothstep(6.0, 6.45, elapsed)));
    if (hintA > 0.02) {
      ctx.save();
      ctx.globalAlpha = hintA * 0.72;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ede6d8';
      ctx.font = '400 12px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('轻触画面或按任意键跳过序幕 ›', W - 24, H - Math.max(18, barH * 0.42));
      ctx.restore();
    }

    ctx.restore();
  }

  return {
    DURATION: DURATION,
    start: start,
    skip: skip,
    cancelImmediate: cancelImmediate,
    update: update,
    getCameraOverride: getCameraOverride,
    drawOverlay: drawOverlay,
    isActive: function () { return active; },
    getElapsed: function () { return elapsed; }
  };
})();
