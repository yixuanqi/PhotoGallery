window.Changbai2D = window.Changbai2D || {};

(function (NS) {
  'use strict';

  const Audio = NS.Audio;
  const INK = '#3b2f37';

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  // =========================================================================
  // 《长白冬拾》全大地图原地实景交互引擎 v0.9c
  // 支持 6 大原地实景拾冬物理交互（镜头推近、全触屏/鼠标直操、零弹窗、零文字）：
  // 1) 'ginseng' : 拨开立体冻土块 + 弹性拉红绳提参（护须）
  // 2) 'chaga'   : 爬梯杠杆卡缝撬茸 OR 树干双侧交替落斧砍倒白桦
  // 3) 'stone'   : 找冰缝弱点晶心精准震裂冰壳（防震裂玉石品质分级）
  // 4) 'icefish' : 凿开溪湾冰窟窿 + 观漂黑漂弹性提竿钓细鳞鱼
  // 5) 'honey'   : 枯松树洞火折扇烟熏蜂 + 拖取琥珀椴树雪蜜
  // 6) 'antler'  : 雪踪尽头拨雪抽出冬落鹿角
  // 7) 'antique' : 旧营地拨雪拂霜起出铜烟锅 / 古铜钱
  // =========================================================================
  let active = null;
  let worldHooks = null;

  function setWorldHooks(hooks) { worldHooks = hooks; }
  function isActive() { return !!active; }

  function getCameraOverride() {
    if (!active) return null;
    return {
      x: active.focusX,
      y: active.focusY,
      zoom: active.targetZoom,
      shakeX: active.shakeX || 0,
      shakeY: active.shakeY || 0
    };
  }

  function hidesHeroBirch() {
    return !!(active && active.type === 'chaga' && active.mode === 'axe');
  }

  function hidesGroundPlayer() {
    return !!(active && active.type === 'chaga' && active.mode === 'ladder' && active.climbProgress > 0.04);
  }

  function cancel() {
    if (!active || active.finishing) return;
    active = null;
    if (worldHooks && worldHooks.onStateChange) worldHooks.onStateChange(false);
  }

  function spawnParticle(list, x, y, vx, vy, r, color, strokeColor, life, gravity = 280, shape = 'circle') {
    list.push({
      x, y, vx, vy, r, color, strokeColor,
      age: 0, life, gravity, shape,
      rot: Math.random() * 6.28,
      vrot: (Math.random() - 0.5) * 9
    });
  }

  function updateParticles(list, dt) {
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.age += dt;
      if (p.age >= p.life) { list.splice(i, 1); continue; }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
    }
  }

  function drawParticles(ctx, list) {
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const alpha = clamp(1 - p.age / p.life, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.shape === 'chip') {
        ctx.beginPath();
        ctx.moveTo(-p.r, -p.r * 0.55);
        ctx.lineTo(p.r, -p.r * 0.2);
        ctx.lineTo(p.r * 0.65, p.r * 0.65);
        ctx.lineTo(-p.r * 0.7, p.r * 0.45);
        ctx.closePath();
        ctx.fill();
        if (p.strokeColor) { ctx.strokeStyle = p.strokeColor; ctx.lineWidth = 1.4; ctx.stroke(); }
      } else if (p.shape === 'spark') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(-p.r, 0); ctx.lineTo(p.r, 0);
        ctx.moveTo(0, -p.r); ctx.lineTo(0, p.r);
        ctx.stroke();
      } else if (p.shape === 'smoke') {
        ctx.globalAlpha = alpha * 0.55;
        ctx.beginPath();
        ctx.arc(0, 0, p.r * (1 + (p.age / p.life) * 1.4), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.r, 0, Math.PI * 2);
        ctx.fill();
        if (p.strokeColor) { ctx.strokeStyle = p.strokeColor; ctx.lineWidth = 1.3; ctx.stroke(); }
      }
      ctx.restore();
    }
  }

  function spawnCelebrateSparks(list, x, y, col1 = '#ffe58a', col2 = '#fff8e2') {
    for (let k = 0; k < 20; k++) {
      const ang = (k / 20) * Math.PI * 2 + Math.random() * 0.2;
      const spd = 46 + Math.random() * 76;
      spawnParticle(list, x, y, Math.cos(ang) * spd, Math.sin(ang) * spd - 30, 3 + Math.random() * 3, k % 2 === 0 ? col1 : col2, null, 0.78 + Math.random() * 0.2, 58, 'spark');
    }
  }

  function makeClodPoly(rx, ry, seed) {
    const pts = [];
    for (let k = 0; k < 7; k++) {
      const ang = (k / 7) * Math.PI * 2;
      const jitter = 0.84 + ((seed * 17 + k * 29) % 10) * 0.032;
      pts.push([Math.cos(ang) * rx * jitter, Math.sin(ang) * ry * jitter]);
    }
    return pts;
  }

  function drawClod(ctx, cl, highlight) {
    ctx.save();
    ctx.translate(cl.x, cl.y);
    ctx.rotate(cl.rot);
    ctx.fillStyle = 'rgba(34, 24, 22, 0.30)';
    ctx.beginPath();
    cl.pts.forEach(([px, py], i) => { if (i === 0) ctx.moveTo(px + 2.5, py + 4.5); else ctx.lineTo(px + 2.5, py + 4.5); });
    ctx.closePath(); ctx.fill();

    ctx.fillStyle = cl.tint;
    ctx.strokeStyle = highlight ? '#ffe399' : (cl.strokeCol || INK);
    ctx.lineWidth = highlight ? 2.6 : 2.1;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    cl.pts.forEach(([px, py], i) => { if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); });
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    if (cl.snowCap) {
      ctx.fillStyle = '#f8fbff';
      ctx.beginPath();
      ctx.ellipse(-1.5, -cl.ry * 0.30, cl.rx * 0.68, cl.ry * 0.44, -0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // =========================================================================
  // 1) 原地挖参：拨开立体冻土块 + 弹性拉红绳提参
  // =========================================================================
  function startGinseng(opts) {
    const cx = opts.x, cy = opts.y;
    const whiskers = [
      { id: 0, dx: -24, dy: 10, ctrlX: -14, ctrlY: 16, intact: true, hitHeat: 0 },
      { id: 1, dx: 24,  dy: 9,  ctrlX: 15,  ctrlY: 16, intact: true, hitHeat: 0 },
      { id: 2, dx: -16, dy: 24, ctrlX: -8,  ctrlY: 22, intact: true, hitHeat: 0 },
      { id: 3, dx: 17,  dy: 23, ctrlX: 9,   ctrlY: 22, intact: true, hitHeat: 0 }
    ];
    const clodSpecs = [
      { ox: -16, oy: -12, rx: 18, ry: 13, rot: -0.25 },
      { ox: 15,  oy: -10, rx: 17, ry: 12, rot: 0.20 },
      { ox: -22, oy: 7,   rx: 19, ry: 13, rot: 0.15 },
      { ox: 20,  oy: 9,   rx: 18, ry: 13, rot: -0.18 },
      { ox: -3,  oy: 17,  rx: 20, ry: 12, rot: 0.08 },
      { ox: 4,   oy: -1,  rx: 17, ry: 12, rot: -0.12 },
      { ox: -8,  oy: 4,   rx: 16, ry: 11, rot: 0.28 }
    ];
    const clods = clodSpecs.map((sp, idx) => ({
      id: idx, x: cx + sp.ox, y: cy + sp.oy, vx: 0, vy: 0,
      rx: sp.rx, ry: sp.ry, rot: sp.rot, vrot: 0,
      pts: makeClodPoly(sp.rx, sp.ry, idx + 1),
      cleared: false, snowCap: idx % 3 !== 1,
      tint: idx % 2 === 0 ? '#694c3c' : '#5b4032'
    }));

    active = {
      type: 'ginseng', x: cx, y: cy, focusX: cx, focusY: cy - 18, targetZoom: 2.18,
      hasRootPouch: !!opts.hasRootPouch, phase: 'clods', clods, whiskers,
      dragClod: null, dragOffX: 0, dragOffY: 0, lastPtrX: cx, lastPtrY: cy,
      handleX: cx + 16, handleY: cy - 28, handleVx: 0, handleVy: 0,
      pulling: false, pullProgress: 0, tension: 0, overTensionTime: 0, ginsengLift: 0,
      celebrateTimer: 0, finishing: false, shakeMag: 0, shakeX: 0, shakeY: 0,
      particles: [], onComplete: opts.onComplete
    };
    if (worldHooks && worldHooks.onStateChange) worldHooks.onStateChange(true);
    Audio.playDigBrush(0.95);
  }

  function finishGinseng() {
    if (!active || active.finishing) return;
    active.finishing = true;
    active.phase = 'celebrate';
    active.celebrateTimer = 0.95;
    const broken = active.whiskers.filter(w => !w.intact).length;
    const item = broken === 0
      ? { id: 'ginseng_perfect', name: '极品全须老山参', category: 'herb', basePrice: 125, qualityLabel: '全须完好', iconType: 'ginseng' }
      : (broken === 1
        ? { id: 'ginseng_good', name: '品相老山参', category: 'herb', basePrice: 95, qualityLabel: '微损一须', iconType: 'ginseng' }
        : { id: 'ginseng_broken', name: '断须山参', category: 'herb', basePrice: 68, qualityLabel: '断须', iconType: 'ginseng' });
    Audio.playHarvestSuccess();
    spawnCelebrateSparks(active.particles, active.x, active.y - 32);
    if (worldHooks && worldHooks.stampExcavation) worldHooks.stampExcavation(active.x, active.y, 'ginseng');
    active.rewardItems = [item];
  }

  // =========================================================================
  // 2) 原地采茸（手感全面升级）：
  //    - 爬梯模式：登顶插撬棍 + 左右反复杠杆掰动剥离菌丝
  //    - 挥斧模式：树干双侧交替落斧（连砍同侧咬木回弹）+ 精准方向轰然倒树
  // =========================================================================
  function startChaga(opts) {
    const cx = opts.x, cy = opts.y;
    const mode = opts.mode === 'ladder' ? 'ladder' : 'axe';

    active = {
      type: 'chaga', mode, x: cx, y: cy,
      focusX: cx + (mode === 'ladder' ? 10 : 14),
      focusY: cy - 72,
      targetZoom: 1.76,
      // 爬梯 + 撬棍杠杆手感状态
      climbProgress: 0, climbingDrag: false, lastPtrX: cx, lastPtrY: cy,
      leverAngle: 0, leverVel: 0, leverDragging: false,
      leverTargetDir: 1, // +1 向下/右压，-1 向上/左挑，交替发力触发咔哒剥离！
      leverProgress: 0,  // 0..1 (3.5 次交替撬动即可无损采落)
      leverPopCd: 0,
      chagaDetached: false,
      chagaPopX: cx + 10, chagaPopY: cy - 118, chagaPopVx: 0, chagaPopVy: 0,
      // 挥斧交替落斧手感状态
      chops: 0, maxChops: 4,
      targetSide: 1, // +1 右侧受斧，-1 左侧受斧，交替切口最省力！
      leftNotch: 0, rightNotch: 0,
      chopCooldown: 0, axeSwing: 0, axeSide: 1, axeJamFlash: 0,
      treeWobble: 0, treeWobbleVel: 0,
      treeFalling: false, fallDir: 1, treeAngle: 0, treeAngVel: 0, treeLanded: false,
      swipeActive: false, swipeStartX: 0, swipeStartY: 0,
      celebrateTimer: 0, finishing: false, shakeMag: 0, shakeX: 0, shakeY: 0,
      particles: [], onComplete: opts.onComplete
    };
    if (worldHooks && worldHooks.onStateChange) worldHooks.onStateChange(true);
    Audio.playFootstep('wood');
  }

  function applyLeverSnap(dir) {
    if (!active || active.type !== 'chaga' || active.finishing) return;
    active.leverProgress = clamp(active.leverProgress + 0.34, 0, 1);
    active.leverTargetDir = -dir;
    active.leverPopCd = 0.22;
    active.shakeMag = 3.2;
    Audio.playLeverCreak(0.4 + active.leverProgress * 0.6);

    const chagaX = active.x + 10, chagaY = active.y - 118;
    for (let k = 0; k < 8; k++) {
      spawnParticle(active.particles, chagaX + 4, chagaY, 20 + Math.random() * 65, (Math.random() - 0.5) * 80 - 20, 2.5 + Math.random() * 2.2, k % 2 === 0 ? '#e39c44' : '#573c32', INK, 0.45, 220, 'chip');
    }

    if (active.leverProgress >= 0.99) {
      active.chagaDetached = true;
      active.chagaPopVx = 42;
      active.chagaPopVy = -68;
      Audio.playCoinClink();
      finishChaga();
    }
  }

  function performAxeChop(wx, wy) {
    if (!active || active.type !== 'chaga' || active.mode !== 'axe' || active.treeFalling || active.chopCooldown > 0) return;
    const clickedSide = wx >= active.x ? 1 : -1;
    const isTarget = clickedSide === active.targetSide;

    active.chopCooldown = 0.25;
    active.axeSwing = 1.0;
    active.axeSide = clickedSide;

    const notchX = active.x + clickedSide * 9;
    const notchY = active.y - 26;

    if (!isTarget) {
      // 连砍同侧：斧刃咬木微震回弹（进度仅加半斧）
      active.axeJamFlash = 0.45;
      active.treeWobbleVel = -clickedSide * 0.10;
      active.shakeMag = 2.4;
      Audio.playFootstep('wood');
      for (let k = 0; k < 4; k++) {
        spawnParticle(active.particles, notchX, notchY, clickedSide * (25 + Math.random() * 40), -30 - Math.random() * 35, 2.6, '#d89b62', INK, 0.35, 320, 'chip');
      }
      active.chops += 0.45;
    } else {
      // 精准交替落斧：干脆重击 + 加深该侧楔形斧口 + 树冠震雪！
      active.chops += 1.0;
      if (clickedSide > 0) active.rightNotch++; else active.leftNotch++;
      active.targetSide = -clickedSide;
      active.treeWobbleVel = -clickedSide * (0.24 + active.chops * 0.045);
      active.shakeMag = 5.5 + active.chops * 1.2;
      Audio.playAxeChop();

      for (let k = 0; k < 11; k++) {
        spawnParticle(
          active.particles, notchX, notchY + (Math.random() - 0.5) * 10,
          clickedSide * (45 + Math.random() * 110), -65 - Math.random() * 85,
          3.5 + Math.random() * 3.4, k % 3 === 0 ? '#f6f1e8' : '#d89b62', INK, 0.55 + Math.random() * 0.25, 380, 'chip'
        );
      }
      for (let k = 0; k < 7; k++) {
        spawnParticle(
          active.particles, active.x + (Math.random() - 0.5) * 68, active.y - 142 + (Math.random() - 0.5) * 30,
          (Math.random() - 0.5) * 55, 18 + Math.random() * 35,
          3.2 + Math.random() * 2.5, '#fffdf8', '#9ebad8', 0.72, 125, 'circle'
        );
      }
    }

    if (active.chops >= active.maxChops) {
      active.treeFalling = true;
      active.fallDir = active.rightNotch >= active.leftNotch ? 1 : -1;
      active.treeAngVel = active.fallDir * 0.48;
      Audio.playRootSnap();
    }
  }

  function finishChaga() {
    if (!active || active.finishing) return;
    active.finishing = true;
    active.celebrateTimer = 0.95;
    Audio.playHarvestSuccess();
    const items = active.mode === 'ladder'
      ? [{ id: 'chaga_perfect', name: '极品完整桦树茸', category: 'herb', basePrice: 124, qualityLabel: '撬缝无损', iconType: 'chaga' }]
      : [
          { id: 'chaga_cracked', name: '裂损桦树茸', category: 'herb', basePrice: 74, qualityLabel: '伐桦微裂', iconType: 'chaga' },
          { id: 'birch_wood', name: '优质白桦干柴', category: 'wood', basePrice: 30, qualityLabel: '干爽耐烧', iconType: 'wood' }
        ];
    const bx = active.mode === 'ladder' ? active.x + 14 : active.x + active.fallDir * 88;
    const by = active.mode === 'ladder' ? active.y - 118 : active.y - 10;
    spawnCelebrateSparks(active.particles, bx, by);
    active.rewardItems = items;
  }

  // =========================================================================
  // 3) 原地敲冰取石（手感拉齐：精准敲击冰裂纹弱点晶心，乱砸玉石会震出暗裂！）
  // =========================================================================
  function startStone(opts) {
    const cx = opts.x, cy = opts.y;
    const isJade = opts.kind === 'relic' || opts.kind === 'jade';
    const facetSpecs = [
      { ox: -18, oy: -12, rx: 19, ry: 14, ang: -0.30, wox: -23, woy: -14 },
      { ox: 18,  oy: -10, rx: 18, ry: 14, ang: 0.25,  wox: 24,  woy: -12 },
      { ox: -19, oy: 12,  rx: 18, ry: 13, ang: 0.18,  wox: -24, woy: 14 },
      { ox: 18,  oy: 12,  rx: 19, ry: 13, ang: -0.22, wox: 24,  woy: 14 },
      { ox: 0,   oy: -1,  rx: 20, ry: 15, ang: 0.05,  wox: 0,   woy: -11 }
    ];
    const facets = facetSpecs.map((sp, i) => ({
      id: i, x: cx + sp.ox, y: cy + sp.oy, rx: sp.rx, ry: sp.ry, ang: sp.ang,
      weakX: cx + sp.wox, weakY: cy + sp.woy,
      broken: false, hitFlash: 0
    }));

    active = {
      type: 'stone', kind: isJade ? 'jade' : 'obsidian', rainbow: !!opts.rainbow,
      x: cx, y: cy, focusX: cx, focusY: cy - 10, targetZoom: 2.24,
      facets, stoneDamage: 0, coreFlash: 0,
      gemPop: 0, gemPopVel: 0,
      celebrateTimer: 0, finishing: false, shakeMag: 0, shakeX: 0, shakeY: 0,
      particles: [], onComplete: opts.onComplete
    };
    if (worldHooks && worldHooks.onStateChange) worldHooks.onStateChange(true);
    Audio.playFootstep('ice');
  }

  function strikeIceFacet(wx, wy) {
    if (!active || active.type !== 'stone' || active.finishing) return;

    // 1) 优先判断是否精准敲中任意未碎冰壳的「冰缝弱点晶心」(触屏友好半径 21px)
    let hitWeak = null;
    let bestWeakD = 22;
    for (let i = active.facets.length - 1; i >= 0; i--) {
      const f = active.facets[i];
      if (f.broken) continue;
      const d = Math.hypot(wx - f.weakX, wy - f.weakY);
      if (d < bestWeakD) { bestWeakD = d; hitWeak = f; }
    }

    if (hitWeak) {
      // 精准震裂！整片冰壳沿裂纹干脆崩飞，原石毫发无损！
      hitWeak.broken = true;
      active.shakeMag = 4.6;
      Audio.playFootstep('ice');
      Audio.playCoinClink();
      for (let k = 0; k < 12; k++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 60 + Math.random() * 115;
        spawnParticle(active.particles, hitWeak.x, hitWeak.y, Math.cos(ang) * spd, Math.sin(ang) * spd - 65, 3.6 + Math.random() * 3.8, k % 3 === 0 ? '#ffffff' : '#bfe8ff', '#4b7ba8', 0.55, 340, 'chip');
      }
      for (let k = 0; k < 5; k++) {
        spawnParticle(active.particles, hitWeak.weakX, hitWeak.weakY, (Math.random() - 0.5) * 95, -45 - Math.random() * 50, 4.2, '#fff5b8', null, 0.28, 90, 'spark');
      }
    } else if (Math.hypot(wx - active.x, wy - active.y) < 46) {
      // 偏离弱点乱砸原石中心：会震伤玉石（增加细裂纹），同时顺势震掉最近一块冰壳以防卡关
      active.stoneDamage++;
      active.coreFlash = 1.0;
      active.shakeMag = 6.2;
      Audio.playRootSnap();
      Audio.playFootstep('stone');
      let nearest = null, nd = 999;
      for (let i = 0; i < active.facets.length; i++) {
        const f = active.facets[i];
        if (f.broken) continue;
        const d = Math.hypot(wx - f.x, wy - f.y);
        if (d < nd) { nd = d; nearest = f; }
      }
      if (nearest) {
        nearest.broken = true;
        for (let k = 0; k < 7; k++) {
          spawnParticle(active.particles, nearest.x, nearest.y, (Math.random() - 0.5) * 110, -40 - Math.random() * 65, 3.2, '#bfe8ff', '#4b7ba8', 0.45, 320, 'chip');
        }
      }
    } else {
      return;
    }

    if (active.facets.every(f => f.broken)) {
      active.finishing = true;
      active.celebrateTimer = 0.95;
      active.gemPopVel = 118;
      Audio.playHarvestSuccess();
      const isJade = active.kind === 'jade';
      const dmg = active.stoneDamage;
      const item = isJade
        ? (active.rainbow
          ? (dmg === 0
            ? { id: 'rainbow_songhua_jade', name: '虹光水润松花玉', category: 'stone', basePrice: 158, qualityLabel: '瀑雾虹光极品', iconType: 'jade' }
            : { id: 'songhua_jade_top', name: '水润松花玉原石', category: 'stone', basePrice: 132, qualityLabel: '瀑雾水润', iconType: 'jade' })
          : (dmg === 0
            ? { id: 'songhua_jade_top', name: '无瑕松花玉原石', category: 'stone', basePrice: 132, qualityLabel: '裂冰无瑕', iconType: 'jade' }
            : (dmg === 1
              ? { id: 'songhua_jade', name: '长白松花玉原石', category: 'stone', basePrice: 98, qualityLabel: '微带震纹', iconType: 'jade' }
              : { id: 'songhua_jade_cracked', name: '震裂松花玉', category: 'stone', basePrice: 70, qualityLabel: '震裂', iconType: 'jade' })))
        : (dmg === 0
          ? { id: 'obsidian_top', name: '极品玄晶黑曜岩', category: 'stone', basePrice: 138, qualityLabel: '镜面无瑕', iconType: 'obsidian' }
          : (dmg === 1
            ? { id: 'volcanic_obsidian', name: '北岭火山黑曜岩', category: 'stone', basePrice: 102, qualityLabel: '微带震纹', iconType: 'obsidian' }
            : { id: 'obsidian_cracked', name: '碎棱黑曜岩', category: 'stone', basePrice: 74, qualityLabel: '崩棱', iconType: 'obsidian' }));

      spawnCelebrateSparks(active.particles, active.x, active.y - 10, isJade ? '#aef7d8' : '#b4dcff', '#ffffff');
      if (worldHooks && worldHooks.stampExcavation) worldHooks.stampExcavation(active.x, active.y, 'stone');
      active.rewardItems = [item];
    }
  }

  // =========================================================================
  // 4) 新增玩法①：原地冰钓「凿冰开窟窿 + 观漂黑漂弹性提竿钓冷水鱼」
  // =========================================================================
  function startIceFish(opts) {
    const cx = opts.x, cy = opts.y;
    active = {
      type: 'icefish', deepLake: !!opts.deepLake, x: cx, y: cy, focusX: cx, focusY: cy - 12, targetZoom: 2.08,
      phase: 'chip', // 'chip' (敲冰开窟窿) -> 'wait' (观漂等鱼汛) -> 'reel' (弹性提竿溜鱼) -> 'celebrate'
      chipHits: 0, chipMax: 3,
      // 水下冷水鱼影与鱼汛节奏
      fishAngle: 0.4, fishDist: 28,
      waitTimer: 1.35 + Math.random() * 0.9,
      nibblesLeft: 1 + Math.floor(Math.random() * 2),
      biteActive: false, biteWindow: 0,
      ripples: [],
      // 弹性钓竿提拉状态（对齐拔参红绳的弹性拉扯爽感！）
      rodHandleX: cx + 24, rodHandleY: cy - 42, rodVx: 0, rodVy: 0,
      pulling: false, reelProgress: 0, tension: 0, overTension: 0,
      fishPullDir: 1, fishStruggleTimer: 0.5,
      fishPopY: 0, fishJumpAngle: 0,
      celebrateTimer: 0, finishing: false, shakeMag: 0, shakeX: 0, shakeY: 0,
      particles: [], onComplete: opts.onComplete
    };
    if (worldHooks && worldHooks.onStateChange) worldHooks.onStateChange(true);
    Audio.playFootstep('ice');
  }

  function finishIceFish() {
    if (!active || active.finishing) return;
    active.finishing = true;
    active.phase = 'celebrate';
    active.celebrateTimer = 1.0;
    Audio.playWaterSplash(1.1);
    Audio.playHarvestSuccess();

    const roll = Math.random();
    let item;
    if (active.deepLake) {
      if (roll < 0.36) {
        item = { id: 'sunken_lake_jade', name: '湖底沉玉松花石', category: 'stone', basePrice: 142, qualityLabel: '冰底捞获', iconType: 'jade' };
        active.caughtJade = true;
      } else if (roll < 0.72) {
        item = { id: 'river_jade_fish', name: '锦鳞细鳞鱼王', category: 'fish', basePrice: 148, qualityLabel: '深湖鱼王', iconType: 'fish' };
      } else {
        item = { id: 'lenok_fish', name: '长白细鳞冷水鱼', category: 'fish', basePrice: 116, qualityLabel: '冰湖鲜活', iconType: 'fish' };
      }
    } else {
      item = roll < 0.62
        ? { id: 'lenok_fish', name: '长白细鳞冷水鱼', category: 'fish', basePrice: 112, qualityLabel: '冰窟鲜活', iconType: 'fish' }
        : (roll < 0.90
          ? { id: 'ice_dace', name: '冻溪银尾雅罗鱼', category: 'fish', basePrice: 88, qualityLabel: '银鳞肥美', iconType: 'fish' }
          : { id: 'river_jade_fish', name: '锦鳞细鳞鱼王', category: 'fish', basePrice: 148, qualityLabel: '罕见鱼王', iconType: 'fish' });
    }

    for (let k = 0; k < 14; k++) {
      spawnParticle(active.particles, active.x, active.y, (Math.random() - 0.5) * 110, -55 - Math.random() * 85, 3.2 + Math.random() * 2.5, '#d6f2ff', '#5b94c4', 0.58, 300, 'circle');
    }
    spawnCelebrateSparks(active.particles, active.x, active.y - 34, '#9ee5ff', '#fff7d6');
    if (worldHooks && worldHooks.stampExcavation) worldHooks.stampExcavation(active.x, active.y, 'icehole');
    active.rewardItems = [item];
  }

  // =========================================================================
  // 5) 新增玩法②：原地「老枯松树洞扇烟熏蜂 + 拖取琥珀椴树雪蜜」
  // =========================================================================
  function startHoney(opts) {
    const cx = opts.x, cy = opts.y;
    const holeX = cx + 2, holeY = cy - 56;
    const bees = [];
    for (let i = 0; i < 5; i++) {
      bees.push({
        ang: (i / 5) * Math.PI * 2,
        rad: 16 + (i % 2) * 10,
        spd: (i % 2 === 0 ? 1 : -1) * (2.6 + i * 0.3),
        drowsy: 0, // 0 -> 1 熏晕散开
        gone: false,
        x: holeX, y: holeY
      });
    }
    active = {
      type: 'honey', x: cx, y: cy, holeX, holeY,
      focusX: cx + 4, focusY: cy - 52, targetZoom: 2.05,
      phase: 'smoke', // 'smoke' (扇烟熏蜂) -> 'extract' (拖取琥珀蜂脾) -> 'celebrate'
      bees,
      smokerX: holeX - 42, smokerY: holeY + 22,
      draggingSmoker: false, lastPtrX: holeX - 42, lastPtrY: holeY + 22,
      smokeCooldown: 0, stingCount: 0,
      combX: holeX + 2, combY: holeY - 3,
      draggingComb: false, combPullDist: 0,
      celebrateTimer: 0, finishing: false, shakeMag: 0, shakeX: 0, shakeY: 0,
      particles: [], onComplete: opts.onComplete
    };
    if (worldHooks && worldHooks.onStateChange) worldHooks.onStateChange(true);
    Audio.playSmokeWhoosh(0.8);
  }

  function finishHoney() {
    if (!active || active.finishing) return;
    active.finishing = true;
    active.phase = 'celebrate';
    active.celebrateTimer = 0.95;
    Audio.playHarvestSuccess();
    const item = active.stingCount === 0
      ? { id: 'linden_snow_honey', name: '极品椴树雪蜜', category: 'herb', basePrice: 135, qualityLabel: '晶莹琥珀', iconType: 'honey' }
      : { id: 'wild_winter_honey', name: '老巢带蜡冬蜜', category: 'herb', basePrice: 98, qualityLabel: '微带蜂蜡', iconType: 'honey' };
    spawnCelebrateSparks(active.particles, active.combX, active.combY, '#ffd35c', '#fff6d8');
    active.rewardItems = [item];
  }

  // =========================================================================
  // 6) 新增玩法③：雪踪尽头「拨雪抽出冬落鹿角」
  // =========================================================================
  function startAntler(opts) {
    const cx = opts.x, cy = opts.y;
    const mounds = [
      { ox: -20, oy: -4, rx: 21, ry: 14, rot: -0.2 },
      { ox: 18,  oy: -6, rx: 20, ry: 14, rot: 0.18 },
      { ox: -4,  oy: 10, rx: 22, ry: 13, rot: 0.08 },
      { ox: 4,   oy: -12, rx: 19, ry: 12, rot: -0.14 }
    ].map((sp, idx) => ({
      id: idx, x: cx + sp.ox, y: cy + sp.oy, vx: 0, vy: 0,
      rx: sp.rx, ry: sp.ry, rot: sp.rot, vrot: 0,
      pts: makeClodPoly(sp.rx, sp.ry, idx + 21),
      cleared: false, snowCap: false,
      tint: idx % 2 === 0 ? '#f6fbff' : '#e6f1fc',
      strokeCol: '#7e9ec4'
    }));

    active = {
      type: 'antler', x: cx, y: cy, focusX: cx, focusY: cy - 10, targetZoom: 2.12,
      phase: 'snow', // 'snow' -> 'lift' -> 'celebrate'
      clods: mounds, dragClod: null, dragOffX: 0, dragOffY: 0, lastPtrX: cx, lastPtrY: cy,
      liftProgress: 0, lifting: false, antlerLiftY: 0, antlerAngle: -0.18,
      celebrateTimer: 0, finishing: false, shakeMag: 0, shakeX: 0, shakeY: 0,
      particles: [], onComplete: opts.onComplete
    };
    if (worldHooks && worldHooks.onStateChange) worldHooks.onStateChange(true);
    Audio.playDigBrush(1.0);
  }

  function finishAntler() {
    if (!active || active.finishing) return;
    active.finishing = true;
    active.phase = 'celebrate';
    active.celebrateTimer = 0.95;
    Audio.playHarvestSuccess();
    spawnCelebrateSparks(active.particles, active.x, active.y - 24, '#fff2c2', '#ffffff');
    if (worldHooks && worldHooks.stampExcavation) worldHooks.stampExcavation(active.x, active.y, 'ginseng');
    active.rewardItems = [{
      id: 'winter_antler', name: '长白冬落梅花鹿角', category: 'herb', basePrice: 130, qualityLabel: '完整双叉', iconType: 'antler'
    }];
  }

  // =========================================================================
  // 7) 新增玩法④：旧地窨子雪堆「拨雪拂霜起出老铜器古物」
  // =========================================================================
  function startAntique(opts) {
    const cx = opts.x, cy = opts.y;
    const clods = [
      { ox: -18, oy: -8, rx: 18, ry: 13, rot: -0.2 },
      { ox: 16,  oy: -9, rx: 18, ry: 12, rot: 0.22 },
      { ox: -14, oy: 11, rx: 19, ry: 13, rot: 0.14 },
      { ox: 17,  oy: 10, rx: 18, ry: 12, rot: -0.16 },
      { ox: 0,   oy: 1,  rx: 18, ry: 13, rot: 0.06 }
    ].map((sp, idx) => ({
      id: idx, x: cx + sp.ox, y: cy + sp.oy, vx: 0, vy: 0,
      rx: sp.rx, ry: sp.ry, rot: sp.rot, vrot: 0,
      pts: makeClodPoly(sp.rx, sp.ry, idx + 41),
      cleared: false, snowCap: true,
      tint: idx % 2 === 0 ? '#745e50' : '#655248'
    }));

    active = {
      type: 'antique', x: cx, y: cy, focusX: cx, focusY: cy - 8, targetZoom: 2.20,
      variant: Math.random() < 0.55 ? 'pipe' : 'coins',
      phase: 'clods', // 'clods' -> 'polish' -> 'celebrate'
      clods, dragClod: null, dragOffX: 0, dragOffY: 0, lastPtrX: cx, lastPtrY: cy,
      frostLeft: 1.0, polishing: false, itemPopY: 0,
      celebrateTimer: 0, finishing: false, shakeMag: 0, shakeX: 0, shakeY: 0,
      particles: [], onComplete: opts.onComplete
    };
    if (worldHooks && worldHooks.onStateChange) worldHooks.onStateChange(true);
    Audio.playMetalPing();
  }

  function finishAntique() {
    if (!active || active.finishing) return;
    active.finishing = true;
    active.phase = 'celebrate';
    active.celebrateTimer = 0.95;
    Audio.playCoinClink();
    Audio.playHarvestSuccess();
    spawnCelebrateSparks(active.particles, active.x, active.y - 16, '#ffd778', '#fff5d8');
    if (worldHooks && worldHooks.stampExcavation) worldHooks.stampExcavation(active.x, active.y, 'stone');
    const item = active.variant === 'pipe'
      ? { id: 'brass_pipe', name: '老山客包浆铜烟锅', category: 'stone', basePrice: 128, qualityLabel: '包浆温润', iconType: 'antique' }
      : { id: 'ancient_coins', name: '关东红绳古铜钱串', category: 'stone', basePrice: 118, qualityLabel: '铜声清越', iconType: 'antique' };
    active.rewardItems = [item];
  }

  // =========================================================================
  // 8) 新增玩法⑤：火山地热暖泉「扇散热雾 + 沿晶柱拔采温泉硫磺晶」
  // =========================================================================
  function startSulfur(opts) {
    const cx = opts.x, cy = opts.y;
    const crystals = [
      { id: 0, ox: -16, oy: 4,  h: 26, w: 9,  ang: -0.24, pull: 0, plucked: false, popY: 0 },
      { id: 1, ox: 2,   oy: -3, h: 32, w: 10, ang: 0.06,  pull: 0, plucked: false, popY: 0 },
      { id: 2, ox: 17,  oy: 5,  h: 25, w: 8.5,ang: 0.26,  pull: 0, plucked: false, popY: 0 }
    ];
    active = {
      type: 'sulfur', x: cx, y: cy, focusX: cx, focusY: cy - 16, targetZoom: 2.18,
      phase: 'steam', // 'steam' (扇散烫手硫磺热雾) -> 'pluck' (逐根拔采硫磺晶柱) -> 'celebrate'
      steamHeat: 1.0,
      fannedWhooshCd: 0,
      scaldCount: 0,
      crystals,
      dragCrystal: null,
      fanning: false,
      lastPtrX: cx, lastPtrY: cy,
      celebrateTimer: 0, finishing: false, shakeMag: 0, shakeX: 0, shakeY: 0,
      particles: [], onComplete: opts.onComplete
    };
    if (worldHooks && worldHooks.onStateChange) worldHooks.onStateChange(true);
    Audio.playSmokeWhoosh(0.85);
  }

  function finishSulfur() {
    if (!active || active.finishing) return;
    active.finishing = true;
    active.phase = 'celebrate';
    active.celebrateTimer = 0.95;
    Audio.playHarvestSuccess();
    spawnCelebrateSparks(active.particles, active.x, active.y - 24, '#ffe96b', '#fffbe0');
    if (worldHooks && worldHooks.stampExcavation) worldHooks.stampExcavation(active.x, active.y, 'stone');
    const item = active.scaldCount === 0
      ? { id: 'hot_spring_sulfur_top', name: '晶莹长白硫磺晶', category: 'stone', basePrice: 136, qualityLabel: '暖泉完整晶簇', iconType: 'sulfur' }
      : { id: 'hot_spring_sulfur', name: '温泉暖硫磺晶', category: 'stone', basePrice: 102, qualityLabel: '热雾微损', iconType: 'sulfur' };
    active.rewardItems = [item];
  }


  // =========================================================================
  // 指针交互分发（全世界坐标统一触屏与鼠标）
  // =========================================================================
  function handlePointerDown(wx, wy) {
    if (!active || active.finishing) return false;
    Audio.ensure();

    if (active.type === 'ginseng') {
      if (active.phase === 'clods') {
        for (let i = active.clods.length - 1; i >= 0; i--) {
          const cl = active.clods[i];
          if (cl.cleared) continue;
          if (Math.hypot(wx - cl.x, wy - cl.y) < Math.max(cl.rx, cl.ry) + 18) {
            active.dragClod = cl; active.dragOffX = cl.x - wx; active.dragOffY = cl.y - wy;
            active.lastPtrX = wx; active.lastPtrY = wy;
            Audio.playDigBrush(1.05);
            return true;
          }
        }
      } else if (active.phase === 'pull') {
        if (Math.hypot(wx - active.handleX, wy - active.handleY) < 42 || Math.hypot(wx - active.x, wy - (active.y - 14)) < 48) {
          active.pulling = true; active.lastPtrX = wx; active.lastPtrY = wy;
          Audio.playDigBrush(0.8);
          return true;
        }
      }
      return true;
    }

    if (active.type === 'chaga') {
      if (active.mode === 'ladder') {
        if (active.climbProgress < 0.98) {
          active.climbingDrag = true; active.lastPtrY = wy; active.lastPtrX = wx;
          active.climbProgress = Math.min(1.0, active.climbProgress + 0.18);
          Audio.playFootstep('wood');
          return true;
        } else {
          // 登顶撬棍杠杆阶段：按住手柄上下/左右掰动，也兼容直接点目标方向微撬！
          active.leverDragging = true;
          active.lastPtrX = wx; active.lastPtrY = wy;
          const chagaY = active.y - 118;
          const clickDir = wy >= chagaY ? 1 : -1;
          if (active.leverPopCd <= 0 && clickDir === active.leverTargetDir && Math.abs(wy - chagaY) > 10) {
            active.leverAngle = clickDir * 0.62;
            applyLeverSnap(clickDir);
          }
          return true;
        }
      } else {
        if (!active.treeFalling) {
          active.swipeActive = true; active.swipeStartX = wx; active.swipeStartY = wy;
          if (Math.hypot(wx - active.x, wy - (active.y - 36)) < 96) {
            performAxeChop(wx, wy);
          }
        }
        return true;
      }
    }

    if (active.type === 'stone') {
      strikeIceFacet(wx, wy);
      return true;
    }

    if (active.type === 'icefish') {
      if (active.phase === 'chip') {
        if (Math.hypot(wx - active.x, wy - active.y) < 58) {
          active.chipHits++;
          active.shakeMag = 4.2;
          Audio.playFootstep('ice');
          for (let k = 0; k < 10; k++) {
            spawnParticle(active.particles, active.x + (Math.random() - 0.5) * 20, active.y + (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 110, -45 - Math.random() * 70, 3.2 + Math.random() * 3, '#dcf4ff', '#4b7ba8', 0.48, 320, 'chip');
          }
          if (active.chipHits >= active.chipMax) {
            active.phase = 'wait';
            Audio.playWaterSplash(0.75);
            active.ripples.push({ r: 6, maxR: 32, age: 0 });
          }
        }
        return true;
      } else if (active.phase === 'wait') {
        if (active.biteActive) {
          // 精准抓住黑漂鱼汛！切入弹性提竿溜鱼阶段！
          active.phase = 'reel';
          active.pulling = true;
          active.rodHandleX = clamp(wx, active.x - 42, active.x + 42);
          active.rodHandleY = clamp(wy, active.y - 115, active.y - 24);
          active.shakeMag = 3.8;
          Audio.playWaterSplash(0.95);
          Audio.playCoinClink();
          active.ripples.push({ r: 8, maxR: 38, age: 0 });
        } else {
          // 还没黑漂轻晃水面：轻微点水催鱼
          active.ripples.push({ r: 4, maxR: 22, age: 0 });
          active.waitTimer = Math.max(0.25, active.waitTimer - 0.25);
          Audio.playDigBrush(0.6);
        }
        return true;
      } else if (active.phase === 'reel') {
        active.pulling = true;
        active.rodHandleX = clamp(wx, active.x - 54, active.x + 54);
        active.rodHandleY = clamp(wy, active.y - 122, active.y - 20);
        return true;
      }
      return true;
    }

    if (active.type === 'honey') {
      if (active.phase === 'smoke') {
        // 如果还没熏散蜂群就强行伸手摸树洞蜂巢 -> 小山蜂轻蛰一下震退！
        const beesAlive = active.bees.some(b => !b.gone);
        if (beesAlive && Math.hypot(wx - active.holeX, wy - active.holeY) < 22 && Math.hypot(wx - active.smokerX, wy - active.smokerY) > 26) {
          active.stingCount++;
          active.shakeMag = 5.2;
          Audio.playRootSnap();
          for (let k = 0; k < 6; k++) {
            spawnParticle(active.particles, active.holeX, active.holeY, (Math.random() - 0.5) * 90, (Math.random() - 0.5) * 90, 3.0, '#ffcb47', INK, 0.38, 60, 'spark');
          }
          return true;
        }
        active.draggingSmoker = true;
        active.lastPtrX = wx; active.lastPtrY = wy;
        active.smokerX = clamp(wx, active.holeX - 75, active.holeX + 75);
        active.smokerY = clamp(wy, active.holeY - 45, active.holeY + 55);
        Audio.playSmokeWhoosh(0.7);
        return true;
      } else if (active.phase === 'extract') {
        if (Math.hypot(wx - active.combX, wy - active.combY) < 42) {
          active.draggingComb = true;
          active.lastPtrX = wx; active.lastPtrY = wy;
          Audio.playDigBrush(0.9);
        }
        return true;
      }
      return true;
    }

    if (active.type === 'antler') {
      if (active.phase === 'snow') {
        for (let i = active.clods.length - 1; i >= 0; i--) {
          const cl = active.clods[i];
          if (cl.cleared) continue;
          if (Math.hypot(wx - cl.x, wy - cl.y) < Math.max(cl.rx, cl.ry) + 18) {
            active.dragClod = cl; active.dragOffX = cl.x - wx; active.dragOffY = cl.y - wy;
            active.lastPtrX = wx; active.lastPtrY = wy;
            Audio.playDigBrush(0.95);
            return true;
          }
        }
      } else if (active.phase === 'lift') {
        if (Math.hypot(wx - active.x, wy - (active.y - active.antlerLiftY)) < 54) {
          active.lifting = true; active.lastPtrX = wx; active.lastPtrY = wy;
          Audio.playDigBrush(0.8);
        }
      }
      return true;
    }

    if (active.type === 'antique') {
      if (active.phase === 'clods') {
        for (let i = active.clods.length - 1; i >= 0; i--) {
          const cl = active.clods[i];
          if (cl.cleared) continue;
          if (Math.hypot(wx - cl.x, wy - cl.y) < Math.max(cl.rx, cl.ry) + 18) {
            active.dragClod = cl; active.dragOffX = cl.x - wx; active.dragOffY = cl.y - wy;
            active.lastPtrX = wx; active.lastPtrY = wy;
            Audio.playDigBrush(1.0);
            return true;
          }
        }
      } else if (active.phase === 'polish') {
        active.polishing = true;
        active.lastPtrX = wx; active.lastPtrY = wy;
        Audio.playDigBrush(1.1);
      }
      return true;
    }

    if (active.type === 'sulfur') {
      active.lastPtrX = wx; active.lastPtrY = wy;
      if (active.phase === 'steam') {
        active.fanning = true;
        Audio.playSmokeWhoosh(0.65);
      } else if (active.phase === 'pluck') {
        for (let i = active.crystals.length - 1; i >= 0; i--) {
          const cr = active.crystals[i];
          if (cr.plucked) continue;
          const crx = active.x + cr.ox;
          const cry = active.y + cr.oy - cr.h * 0.5 - cr.pull * 24;
          if (Math.hypot(wx - crx, wy - cry) < 28) {
            active.dragCrystal = cr;
            Audio.playDigBrush(1.1);
            return true;
          }
        }
      }
      return true;
    }
    return false;
  }

  function handlePointerMove(wx, wy) {
    if (!active || active.finishing) return;

    if (active.type === 'ginseng') {
      const dx = wx - active.lastPtrX, dy = wy - active.lastPtrY;
      const spd = Math.hypot(dx, dy);
      active.lastPtrX = wx; active.lastPtrY = wy;

      if (active.phase === 'clods' && active.dragClod) {
        const cl = active.dragClod;
        cl.x = wx + active.dragOffX; cl.y = wy + active.dragOffY;
        cl.vx = dx * 16; cl.vy = dy * 16; cl.rot += dx * 0.012;
        if (spd > 2.2 && Math.random() < 0.45) {
          spawnParticle(active.particles, cl.x, cl.y, -dx * 2 + (Math.random() - 0.5) * 28, -18 - Math.random() * 22, 2.6, '#7d5b47', null, 0.35, 180, 'circle');
        }
        const snapSpeed = active.hasRootPouch ? 34 : 20;
        if (spd > snapSpeed && Math.hypot(cl.x - active.x, cl.y - active.y) < 34) {
          for (let i = 0; i < active.whiskers.length; i++) {
            const w = active.whiskers[i];
            if (!w.intact) continue;
            if (Math.hypot(cl.x - (active.x + w.dx), cl.y - (active.y + w.dy)) < 20) {
              w.hitHeat += 0.65;
              if (w.hitHeat >= 1.0) {
                w.intact = false; active.shakeMag = 4.5; Audio.playRootSnap();
                for (let k = 0; k < 6; k++) spawnParticle(active.particles, active.x + w.dx, active.y + w.dy, (Math.random() - 0.5) * 60, -25 - Math.random() * 35, 2.4, '#e5c68b', INK, 0.42, 200, 'chip');
                break;
              }
            }
          }
        }
        if (Math.hypot(cl.x - active.x, cl.y - active.y) > 54) {
          cl.cleared = true; cl.vrot = (Math.random() - 0.5) * 6; active.dragClod = null;
          Audio.playDigBrush(1.25);
          for (let k = 0; k < 6; k++) spawnParticle(active.particles, cl.x, cl.y, cl.vx * 0.15 + (Math.random() - 0.5) * 50, -22 - Math.random() * 35, 3.0, '#fffdf8', '#9ebad8', 0.42, 210, 'circle');
          checkGinsengClodsCleared();
        }
      } else if (active.phase === 'pull' && active.pulling) {
        active.handleX = clamp(wx, active.x - 56, active.x + 56);
        active.handleY = clamp(wy, active.y - 128, active.y - 16);
      }
      return;
    }

    if (active.type === 'chaga') {
      if (active.mode === 'ladder') {
        if (active.climbingDrag && active.climbProgress < 0.98) {
          const dy = active.lastPtrY - wy;
          active.lastPtrY = wy; active.lastPtrX = wx;
          if (dy > 0.6) {
            const prevStep = Math.floor(active.climbProgress * 6);
            active.climbProgress = Math.min(1.0, active.climbProgress + dy * 0.011);
            if (Math.floor(active.climbProgress * 6) > prevStep) Audio.playFootstep('wood');
          }
        } else if (active.leverDragging && active.climbProgress >= 0.98) {
          // 杠杆跟随手柄角度摆动，掰过目标角度阈值即咔哒剥离一层！
          const pivotX = active.x + 12, pivotY = active.y - 118;
          const rawAng = Math.atan2(wy - pivotY, Math.max(12, wx - pivotX));
          active.leverAngle = clamp(rawAng, -0.82, 0.82);
          if (active.leverPopCd <= 0) {
            if (active.leverTargetDir > 0 && active.leverAngle > 0.42) applyLeverSnap(1);
            else if (active.leverTargetDir < 0 && active.leverAngle < -0.42) applyLeverSnap(-1);
          }
        }
      } else if (active.mode === 'axe' && active.swipeActive && !active.treeFalling) {
        if (Math.hypot(wx - active.swipeStartX, wy - active.swipeStartY) > 34) {
          active.swipeStartX = wx; active.swipeStartY = wy;
          performAxeChop(wx, wy);
        }
      }
      return;
    }

    if (active.type === 'icefish' && active.phase === 'reel' && active.pulling) {
      active.rodHandleX = clamp(wx, active.x - 56, active.x + 56);
      active.rodHandleY = clamp(wy, active.y - 126, active.y - 18);
      return;
    }

    if (active.type === 'honey') {
      const dx = wx - active.lastPtrX, dy = wy - active.lastPtrY;
      const spd = Math.hypot(dx, dy);
      active.lastPtrX = wx; active.lastPtrY = wy;

      if (active.phase === 'smoke' && active.draggingSmoker) {
        active.smokerX = clamp(wx, active.holeX - 78, active.holeX + 78);
        active.smokerY = clamp(wy, active.holeY - 48, active.holeY + 58);
        if (spd > 2.2) {
          // 扇出青色松烟飘向树洞，熏晕围洞山蜂！
          const toHoleX = active.holeX - active.smokerX;
          const toHoleY = active.holeY - active.smokerY;
          const distH = Math.hypot(toHoleX, toHoleY) || 1;
          for (let k = 0; k < 2; k++) {
            spawnParticle(
              active.particles,
              active.smokerX + (Math.random() - 0.5) * 6,
              active.smokerY - 4,
              (toHoleX / distH) * 58 + dx * 2 + (Math.random() - 0.5) * 18,
              (toHoleY / distH) * 58 - 18 + (Math.random() - 0.5) * 16,
              6 + Math.random() * 4, '#d8e0e8', null, 0.72, -24, 'smoke'
            );
          }
          if (active.smokeCooldown <= 0) {
            active.smokeCooldown = 0.24;
            Audio.playSmokeWhoosh(clamp(spd / 12, 0.45, 1.1));
          }
          if (distH < 95) {
            let allGone = true;
            for (let i = 0; i < active.bees.length; i++) {
              const b = active.bees[i];
              if (b.gone) continue;
              b.drowsy = Math.min(1.0, b.drowsy + spd * 0.014);
              if (b.drowsy >= 1.0) b.gone = true;
              else allGone = false;
            }
            if (allGone) {
              active.phase = 'extract';
              active.draggingSmoker = false;
              Audio.playCoinClink();
            }
          }
        }
      } else if (active.phase === 'extract' && active.draggingComb) {
        active.combX = clamp(wx, active.holeX - 55, active.holeX + 65);
        active.combY = clamp(wy, active.holeY - 22, active.holeY + 72);
        active.combPullDist = Math.hypot(active.combX - active.holeX, active.combY - active.holeY);
        if (Math.random() < 0.22) {
          spawnParticle(active.particles, active.combX, active.combY + 8, (Math.random() - 0.5) * 18, 20 + Math.random() * 25, 2.8, '#f5b13d', '#8c5218', 0.45, 180, 'circle');
        }
        if (active.combPullDist > 48) {
          active.draggingComb = false;
          finishHoney();
        }
      }
      return;
    }

    if (active.type === 'antler') {
      const dx = wx - active.lastPtrX, dy = wy - active.lastPtrY;
      active.lastPtrX = wx; active.lastPtrY = wy;
      if (active.phase === 'snow' && active.dragClod) {
        const cl = active.dragClod;
        cl.x = wx + active.dragOffX; cl.y = wy + active.dragOffY;
        cl.vx = dx * 15; cl.vy = dy * 15; cl.rot += dx * 0.01;
        if (Math.hypot(cl.x - active.x, cl.y - active.y) > 52) {
          cl.cleared = true; active.dragClod = null;
          Audio.playDigBrush(1.2);
          for (let k = 0; k < 6; k++) spawnParticle(active.particles, cl.x, cl.y, (Math.random() - 0.5) * 60, -25 - Math.random() * 30, 3.0, '#fffdf8', '#9ebad8', 0.4, 210, 'circle');
          if (active.clods.every(c => c.cleared)) {
            active.phase = 'lift';
            Audio.playCoinClink();
          }
        }
      } else if (active.phase === 'lift' && active.lifting) {
        const pullUp = Math.max(0, active.y - wy);
        active.liftProgress = clamp(Math.max(active.liftProgress, pullUp / 56), 0, 1);
        active.antlerLiftY = active.liftProgress * 34;
        active.antlerAngle = lerp(-0.18, 0.06, active.liftProgress);
        if (Math.random() < 0.25) spawnParticle(active.particles, active.x + (Math.random() - 0.5) * 26, active.y, (Math.random() - 0.5) * 45, -18 - Math.random() * 25, 2.5, '#fffdf8', '#9ebad8', 0.35, 190, 'circle');
        if (active.liftProgress >= 0.96) {
          active.lifting = false;
          finishAntler();
        }
      }
      return;
    }

    if (active.type === 'antique') {
      const dx = wx - active.lastPtrX, dy = wy - active.lastPtrY;
      const spd = Math.hypot(dx, dy);
      active.lastPtrX = wx; active.lastPtrY = wy;
      if (active.phase === 'clods' && active.dragClod) {
        const cl = active.dragClod;
        cl.x = wx + active.dragOffX; cl.y = wy + active.dragOffY;
        cl.vx = dx * 15; cl.vy = dy * 15; cl.rot += dx * 0.01;
        if (Math.hypot(cl.x - active.x, cl.y - active.y) > 52) {
          cl.cleared = true; active.dragClod = null;
          Audio.playDigBrush(1.2);
          if (active.clods.every(c => c.cleared)) {
            active.phase = 'polish';
            Audio.playMetalPing();
          }
        }
      } else if (active.phase === 'polish' && active.polishing) {
        if (spd > 1.5 && Math.hypot(wx - active.x, wy - active.y) < 46) {
          active.frostLeft = Math.max(0, active.frostLeft - spd * 0.0085);
          if (Math.random() < 0.35) {
            spawnParticle(active.particles, wx, wy, (Math.random() - 0.5) * 55, -20 - Math.random() * 30, 2.4, active.frostLeft < 0.35 ? '#ffe182' : '#e6f4ff', null, 0.38, 120, active.frostLeft < 0.35 ? 'spark' : 'circle');
          }
          if (active.frostLeft <= 0.02) {
            active.polishing = false;
            finishAntique();
          }
        }
      }
      return;
    }

    if (active.type === 'sulfur') {
      const dx = wx - active.lastPtrX, dy = wy - active.lastPtrY;
      const spd = Math.hypot(dx, dy);
      active.lastPtrX = wx; active.lastPtrY = wy;
      if (active.phase === 'steam' && active.fanning) {
        if (spd > 2.0) {
          active.steamHeat = Math.max(0, active.steamHeat - spd * 0.0085);
          spawnParticle(active.particles, wx, wy, dx * 3.5 + (Math.random() - 0.5) * 35, -24 - Math.random() * 26, 7 + Math.random() * 4, '#eef7fa', null, 0.55, -28, 'smoke');
          if (active.fannedWhooshCd <= 0) {
            active.fannedWhooshCd = 0.26;
            Audio.playSmokeWhoosh(clamp(spd / 12, 0.4, 1.0));
          }
          if (active.steamHeat <= 0.04) {
            active.phase = 'pluck';
            active.fanning = false;
            Audio.playCoinClink();
          }
        }
      } else if (active.phase === 'pluck' && active.dragCrystal) {
        const cr = active.dragCrystal;
        if (dy < -0.5) {
          cr.pull = clamp(cr.pull + (-dy) * 0.024, 0, 1);
          if (Math.random() < 0.25) {
            spawnParticle(active.particles, active.x + cr.ox, active.y + cr.oy, (Math.random() - 0.5) * 40, -18 - Math.random() * 25, 2.4, '#ffe675', INK, 0.35, 190, 'chip');
          }
          if (cr.pull >= 0.98) {
            cr.plucked = true;
            cr.popY = 26;
            active.dragCrystal = null;
            active.shakeMag = 3.0;
            Audio.playCoinClink();
            spawnCelebrateSparks(active.particles, active.x + cr.ox, active.y + cr.oy - 22, '#ffe870', '#ffffff');
            if (active.crystals.every(c => c.plucked)) {
              finishSulfur();
            }
          }
        }
      }
    }
  }

  function handlePointerUp() {
    if (!active) return;
    if (active.type === 'ginseng' || active.type === 'antler' || active.type === 'antique') {
      if (active.dragClod) {
        const cl = active.dragClod;
        const d = Math.hypot(cl.x - active.x, cl.y - active.y);
        if (d > 40) {
          cl.vx = ((cl.x - active.x) / d) * 110;
          cl.vy = ((cl.y - active.y) / d) * 90;
          cl.cleared = true;
          if (active.type === 'ginseng') checkGinsengClodsCleared();
          else if (active.clods.every(c => c.cleared)) {
            active.phase = active.type === 'antler' ? 'lift' : 'polish';
            Audio.playCoinClink();
          }
        }
        active.dragClod = null;
      }
      active.pulling = false;
      active.lifting = false;
      active.polishing = false;
    } else if (active.type === 'chaga') {
      active.climbingDrag = false;
      active.leverDragging = false;
      active.swipeActive = false;
    } else if (active.type === 'icefish') {
      active.pulling = false;
    } else if (active.type === 'honey') {
      active.draggingSmoker = false;
      active.draggingComb = false;
    } else if (active.type === 'sulfur') {
      active.fanning = false;
      active.dragCrystal = null;
    }
  }

  function checkGinsengClodsCleared() {
    if (!active || active.type !== 'ginseng') return;
    if (active.clods.every(c => c.cleared) && active.phase === 'clods') {
      active.phase = 'pull';
      active.handleX = active.x + 14;
      active.handleY = active.y - 34;
      Audio.playCoinClink();
    }
  }

  // =========================================================================
  // 物理与动画帧更新
  // =========================================================================
  function update(dt, t) {
    if (!active) return;

    if (active.shakeMag > 0.05) {
      active.shakeMag *= Math.pow(0.002, dt);
      active.shakeX = (Math.random() - 0.5) * active.shakeMag * 2;
      active.shakeY = (Math.random() - 0.5) * active.shakeMag * 2;
    } else {
      active.shakeX = 0; active.shakeY = 0;
    }

    updateParticles(active.particles, dt);

    if (active.finishing) {
      if (active.type === 'stone') {
        active.gemPop += active.gemPopVel * dt;
        active.gemPopVel -= 240 * dt;
        if (active.gemPop < 16 && active.gemPopVel < 0) { active.gemPop = 16; active.gemPopVel = 0; }
      } else if (active.type === 'chaga' && active.mode === 'ladder' && active.chagaDetached) {
        active.chagaPopX += active.chagaPopVx * dt;
        active.chagaPopY += active.chagaPopVy * dt;
        active.chagaPopVy += 190 * dt;
      } else if (active.type === 'icefish') {
        active.fishPopY = Math.min(36, active.fishPopY + dt * 78);
        active.fishJumpAngle = Math.sin(t * 22) * 0.24;
      } else if (active.type === 'antique') {
        active.itemPopY = Math.min(20, active.itemPopY + dt * 52);
      }

      active.celebrateTimer -= dt;
      if (active.celebrateTimer <= 0) {
        const doneCb = active.onComplete;
        const rewards = active.rewardItems || [];
        const usedMode = active.mode;
        active = null;
        if (worldHooks && worldHooks.onStateChange) worldHooks.onStateChange(false);
        if (doneCb) doneCb(rewards, usedMode);
      }
      return;
    }

    // 拨土类惯性滑落阻尼
    if (active.clods) {
      for (let i = 0; i < active.clods.length; i++) {
        const cl = active.clods[i];
        if (cl.cleared) {
          cl.x += cl.vx * dt; cl.y += cl.vy * dt;
          cl.vx *= Math.pow(0.012, dt); cl.vy *= Math.pow(0.012, dt);
          cl.rot += cl.vrot * dt; cl.vrot *= Math.pow(0.02, dt);
        }
      }
    }

    if (active.type === 'ginseng' && active.phase === 'pull') {
      const neckX = active.x, neckY = active.y - 12 - active.pullProgress * 30;
      if (!active.pulling) {
        const restX = neckX + 12, restY = neckY - 26;
        active.handleVx += ((restX - active.handleX) * 65 - active.handleVx * 8.5) * dt;
        active.handleVy += ((restY - active.handleY) * 65 - active.handleVy * 8.5) * dt;
        active.handleX += active.handleVx * dt; active.handleY += active.handleVy * dt;
        active.tension = Math.max(0, active.tension - dt * 2.8);
        active.overTensionTime = Math.max(0, active.overTensionTime - dt * 2);
      } else {
        const pullUp = Math.max(0, (neckY - 20) - active.handleY);
        const targetTension = clamp(pullUp / 74, 0, 1.35);
        active.tension += (targetTension - active.tension) * Math.min(1, dt * 10);
        if (active.tension > 0.22) {
          const gain = active.tension > 1.05 ? 0.42 : (0.34 + active.tension * 0.42);
          active.pullProgress = clamp(active.pullProgress + gain * dt, 0, 1);
          if (Math.random() < dt * 14) spawnParticle(active.particles, active.x + (Math.random() - 0.5) * 18, active.y, (Math.random() - 0.5) * 42, -16 - Math.random() * 24, 2.3, '#6b4d3b', null, 0.35, 190, 'circle');
        }
        if (active.tension > 1.08) {
          active.overTensionTime += dt;
          active.shakeMag = Math.max(active.shakeMag, 2.2);
          if (active.overTensionTime > (active.hasRootPouch ? 1.15 : 0.62)) {
            active.overTensionTime = 0;
            const intactW = active.whiskers.find(w => w.intact);
            if (intactW) { intactW.intact = false; active.shakeMag = 4.6; Audio.playRootSnap(); }
          }
        } else {
          active.overTensionTime = Math.max(0, active.overTensionTime - dt * 1.4);
        }
        if (active.pullProgress >= 0.99) { active.pulling = false; finishGinseng(); }
      }
      active.ginsengLift = active.pullProgress * 36;
    }

    if (active.type === 'chaga') {
      if (active.mode === 'ladder') {
        if (active.leverPopCd > 0) active.leverPopCd = Math.max(0, active.leverPopCd - dt);
        if (!active.leverDragging) {
          active.leverVel += (-active.leverAngle * 95 - active.leverVel * 9.5) * dt;
          active.leverAngle += active.leverVel * dt;
        }
      } else {
        if (active.chopCooldown > 0) active.chopCooldown = Math.max(0, active.chopCooldown - dt);
        if (active.axeSwing > 0) active.axeSwing = Math.max(0, active.axeSwing - dt * 4.5);
        if (active.axeJamFlash > 0) active.axeJamFlash = Math.max(0, active.axeJamFlash - dt * 2.5);
        if (!active.treeFalling) {
          active.treeWobbleVel += (-active.treeWobble * 120 - active.treeWobbleVel * 9) * dt;
          active.treeWobble += active.treeWobbleVel * dt;
        } else if (!active.treeLanded) {
          const dir = active.fallDir;
          active.treeAngVel += dir * (2.8 + Math.sin(Math.abs(active.treeAngle)) * 5.2) * dt;
          active.treeAngle += active.treeAngVel * dt;
          if (Math.abs(active.treeAngle) >= 1.46) {
            active.treeAngle = dir * 1.46;
            active.treeLanded = true;
            active.shakeMag = 10.5;
            Audio.playSnowThump(1.0);
            for (let k = 0; k < 24; k++) {
              const dist = 35 + Math.random() * 145;
              spawnParticle(active.particles, active.x + dir * dist, active.y + (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 90, -45 - Math.random() * 85, 4.5 + Math.random() * 4.5, '#fffdf8', '#9ebad8', 0.72, 220, 'circle');
            }
            if (worldHooks && worldHooks.stampExcavation) worldHooks.stampExcavation(active.x + dir * 88, active.y + 4, 'treeFall');
            finishChaga();
          }
        }
      }
    }

    if (active.type === 'stone' && active.coreFlash > 0) {
      active.coreFlash = Math.max(0, active.coreFlash - dt * 4.0);
    }

    if (active.type === 'icefish') {
      // 水波涟漪推进
      for (let i = active.ripples.length - 1; i >= 0; i--) {
        active.ripples[i].age += dt * 1.4;
        if (active.ripples[i].age >= 1) active.ripples.splice(i, 1);
      }
      active.fishAngle += dt * (active.phase === 'reel' ? 4.8 : 1.4);

      if (active.phase === 'wait') {
        if (!active.biteActive) {
          active.waitTimer -= dt;
          if (active.waitTimer <= 0) {
            if (active.nibblesLeft > 0) {
              // 试探轻啄：小涟漪 + 微点漂
              active.nibblesLeft--;
              active.waitTimer = 0.75 + Math.random() * 0.65;
              active.ripples.push({ r: 4, maxR: 22, age: 0 });
              Audio.playDigBrush(0.65);
            } else {
              // 真正黑漂鱼汛！持续 1.65 秒充裕反应窗口
              active.biteActive = true;
              active.biteWindow = 1.65;
              active.shakeMag = 2.6;
              active.ripples.push({ r: 6, maxR: 34, age: 0 });
              Audio.playWaterSplash(0.65);
            }
          }
        } else {
          active.biteWindow -= dt;
          if (active.biteWindow <= 0) {
            // 错过鱼汛，重新等下一波轻啄
            active.biteActive = false;
            active.nibblesLeft = 1;
            active.waitTimer = 1.1;
          }
        }
      } else if (active.phase === 'reel') {
        active.fishStruggleTimer -= dt;
        if (active.fishStruggleTimer <= 0) {
          active.fishStruggleTimer = 0.45 + Math.random() * 0.4;
          active.fishPullDir = -active.fishPullDir;
          active.ripples.push({ r: 5, maxR: 30, age: 0 });
        }
        if (!active.pulling) {
          const restX = active.x + 22, restY = active.y - 36;
          active.rodVx += ((restX - active.rodHandleX) * 60 - active.rodVx * 8.5) * dt;
          active.rodVy += ((restY - active.rodHandleY) * 60 - active.rodVy * 8.5) * dt;
          active.rodHandleX += active.rodVx * dt; active.rodHandleY += active.rodVy * dt;
          active.tension = Math.max(0, active.tension - dt * 2.5);
          active.reelProgress = Math.max(0, active.reelProgress - dt * 0.08);
        } else {
          const pullUp = Math.max(0, (active.y - 24) - active.rodHandleY);
          const targetT = clamp(pullUp / 78 + 0.12 * Math.sin(t * 14), 0, 1.32);
          active.tension += (targetT - active.tension) * Math.min(1, dt * 9);
          if (active.tension > 0.20) {
            active.reelProgress = clamp(active.reelProgress + (0.36 + active.tension * 0.34) * dt, 0, 1);
            if (Math.random() < dt * 13) spawnParticle(active.particles, active.x + (Math.random() - 0.5) * 16, active.y, (Math.random() - 0.5) * 50, -30 - Math.random() * 35, 2.4, '#dcf4ff', '#5c93c2', 0.36, 260, 'circle');
          }
          if (active.tension > 1.12) {
            active.overTension += dt;
            active.shakeMag = Math.max(active.shakeMag, 2.4);
            if (active.overTension > 0.72) {
              // 猛扯脱钩：回退等漂，不卡死
              active.overTension = 0; active.reelProgress = 0; active.pulling = false;
              active.phase = 'wait'; active.biteActive = false; active.waitTimer = 1.0;
              Audio.playRootSnap();
              return;
            }
          } else {
            active.overTension = Math.max(0, active.overTension - dt * 1.6);
          }
          if (active.reelProgress >= 0.99) { active.pulling = false; finishIceFish(); }
        }
      }
    }

    if (active.type === 'honey') {
      if (active.smokeCooldown > 0) active.smokeCooldown = Math.max(0, active.smokeCooldown - dt);
      for (let i = 0; i < active.bees.length; i++) {
        const b = active.bees[i];
        b.ang += b.spd * (1 - b.drowsy * 0.65) * dt;
        const r = b.rad + b.drowsy * 38;
        b.x = active.holeX + Math.cos(b.ang) * r;
        b.y = active.holeY + Math.sin(b.ang) * (r * 0.7) - b.drowsy * 26;
      }
      if (active.phase === 'extract' && !active.draggingComb) {
        active.combX += (active.holeX + 2 - active.combX) * Math.min(1, dt * 8);
        active.combY += (active.holeY - 3 - active.combY) * Math.min(1, dt * 8);
      }
    }

    if (active.type === 'sulfur') {
      if (active.fannedWhooshCd > 0) active.fannedWhooshCd = Math.max(0, active.fannedWhooshCd - dt);
      if (active.phase === 'steam' && Math.random() < dt * 13) {
        spawnParticle(active.particles, active.x + (Math.random() - 0.5) * 32, active.y, (Math.random() - 0.5) * 14, -22 - Math.random() * 18, 6 + Math.random() * 5, '#edf7fa', null, 0.9, -18, 'smoke');
      }
      for (let i = 0; i < active.crystals.length; i++) {
        const cr = active.crystals[i];
        if (!cr.plucked && active.dragCrystal !== cr && cr.pull > 0) {
          cr.pull = Math.max(0, cr.pull - dt * 1.4);
        }
      }
    }
  }

  // =========================================================================
  // 原地实景双层手绘渲染（地面坑/冰窟 + 前景物体与动态指引）
  // =========================================================================
  function drawGinsengBody(ctx, x, y, lift, whiskers, t) {
    const gy = y - lift;
    ctx.save();
    ctx.translate(x, gy);
    ctx.lineCap = 'round';
    whiskers.forEach((w, idx) => {
      const sway = Math.sin(t * 7 + idx) * (lift > 2 ? 1.8 : 0.4);
      const lenMul = w.intact ? 1.0 : 0.34;
      const ex = w.dx * lenMul + sway;
      const ey = w.dy * lenMul + (lift > 6 ? 6 * lenMul : 0);
      ctx.strokeStyle = INK; ctx.lineWidth = 4.2;
      ctx.beginPath(); ctx.moveTo(0, 6); ctx.quadraticCurveTo(w.ctrlX * lenMul, w.ctrlY * lenMul, ex, ey); ctx.stroke();
      ctx.strokeStyle = '#ebd09a'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(0, 6); ctx.quadraticCurveTo(w.ctrlX * lenMul, w.ctrlY * lenMul, ex, ey); ctx.stroke();
    });

    const bodyG = ctx.createLinearGradient(-10, -10, 10, 14);
    bodyG.addColorStop(0, '#fff2cf'); bodyG.addColorStop(0.55, '#e8c483'); bodyG.addColorStop(1, '#c69853');
    ctx.fillStyle = bodyG; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(0, 2, 10.5, 13.5, 0.08, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    ctx.strokeStyle = 'rgba(130, 88, 42, 0.55)'; ctx.lineWidth = 1.4;
    [-3, 2, 7].forEach(yy => { ctx.beginPath(); ctx.moveTo(-6, yy); ctx.quadraticCurveTo(0, yy + 2, 6, yy - 0.5); ctx.stroke(); });

    ctx.strokeStyle = '#477f4d'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.quadraticCurveTo(2, -19, 0, -24); ctx.stroke();
    [[-3, -24], [3, -24], [0, -27]].forEach(([bx, by]) => {
      ctx.fillStyle = '#e54538'; ctx.strokeStyle = INK; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(bx, by, 2.7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    });

    ctx.strokeStyle = '#d9382e'; ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.ellipse(0, -10, 6.5, 2.6, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  function drawGroundLayer(ctx, t) {
    if (!active) return;

    if (active.type === 'ginseng' || active.type === 'antique') {
      const cx = active.x, cy = active.y;
      ctx.save();
      ctx.fillStyle = '#edf5fc'; ctx.strokeStyle = '#9bb8d8'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.ellipse(cx, cy + 2, 48, 32, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      const pitG = ctx.createRadialGradient(cx, cy - 2, 6, cx, cy + 2, 38);
      pitG.addColorStop(0, '#3a261c'); pitG.addColorStop(0.7, '#4f3527'); pitG.addColorStop(1, '#2d1c15');
      ctx.fillStyle = pitG; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.ellipse(cx, cy + 2, 37, 25, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    } else if (active.type === 'stone') {
      const cx = active.x, cy = active.y;
      ctx.save();
      ctx.fillStyle = '#434d60'; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.ellipse(cx, cy + 4, 42, 27, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#2d3544';
      ctx.beginPath(); ctx.ellipse(cx, cy + 2, 31, 19, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (active.type === 'antler') {
      const cx = active.x, cy = active.y;
      ctx.save();
      ctx.fillStyle = '#d6e7f7'; ctx.strokeStyle = '#89accf'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.ellipse(cx, cy + 3, 46, 28, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    } else if (active.type === 'sulfur') {
      const cx = active.x, cy = active.y;
      ctx.save();
      // 温泉硫磺暖岩矿座
      ctx.fillStyle = '#6c5a52'; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.ellipse(cx, cy + 6, 42, 24, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#a68c44';
      ctx.beginPath(); ctx.ellipse(cx, cy + 3, 30, 16, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (active.type === 'icefish') {
      const cx = active.x, cy = active.y;
      ctx.save();
      if (active.phase === 'chip') {
        // 未凿透前的晶蓝冰眼与裂纹
        ctx.fillStyle = 'rgba(218, 242, 255, 0.85)';
        ctx.strokeStyle = '#4e7ea8'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.ellipse(cx, cy, 34, 22, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.0;
        for (let k = 0; k < active.chipHits; k++) {
          const a = k * 2.1 + 0.3;
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * 26, cy + Math.sin(a) * 16); ctx.stroke();
        }
      } else {
        // 凿开的深碧透亮冰窟窿 + 游动冷水细鳞鱼影 + 水波涟漪！
        ctx.fillStyle = '#e8f6ff'; ctx.strokeStyle = '#5a8ab5'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.ellipse(cx, cy + 2, 38, 25, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

        const wg = ctx.createRadialGradient(cx - 4, cy - 4, 4, cx, cy, 32);
        wg.addColorStop(0, '#3e8ca8'); wg.addColorStop(0.65, '#1e5872'); wg.addColorStop(1, '#133b50');
        ctx.save();
        ctx.beginPath(); ctx.ellipse(cx, cy, 31, 20, 0, 0, Math.PI * 2);
        ctx.fillStyle = wg; ctx.fill(); ctx.strokeStyle = '#2d5878'; ctx.lineWidth = 2.2; ctx.stroke();
        ctx.clip();

        // 水下悠闲/挣扎游动的冷水鱼剪影
        if (!active.finishing) {
          const fx = cx + Math.cos(active.fishAngle) * (active.phase === 'reel' ? 8 : 14);
          const fy = cy + Math.sin(active.fishAngle) * (active.phase === 'reel' ? 5 : 9);
          ctx.save();
          ctx.translate(fx, fy);
          ctx.rotate(active.fishAngle + Math.PI * 0.5);
          ctx.fillStyle = 'rgba(130, 212, 232, 0.42)';
          ctx.beginPath(); ctx.ellipse(0, 0, 11, 4.2, 0, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-16, -4); ctx.lineTo(-16, 4); ctx.closePath(); ctx.fill();
          ctx.restore();
        }

        // 扩散涟漪
        active.ripples.forEach(rp => {
          const rad = lerp(rp.r, rp.maxR, rp.age);
          ctx.strokeStyle = `rgba(220, 246, 255, ${(1 - rp.age) * 0.8})`;
          ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.ellipse(cx, cy, rad, rad * 0.65, 0, 0, Math.PI * 2); ctx.stroke();
        });
        ctx.restore();
      }
      ctx.restore();
    }
  }

  function drawForegroundLayer(ctx, t, sprites, playerRig, player) {
    if (!active) return;
    const pulse = 0.5 + 0.5 * Math.sin(t * 6);

    // ---------------------------------------------------------
    // 1) 原地挖参
    // ---------------------------------------------------------
    if (active.type === 'ginseng') {
      const cx = active.x, cy = active.y;
      drawGinsengBody(ctx, cx, cy, active.ginsengLift, active.whiskers, t);
      for (let i = 0; i < active.clods.length; i++) if (active.clods[i].cleared) drawClod(ctx, active.clods[i], false);
      let firstUncleared = null;
      for (let i = 0; i < active.clods.length; i++) {
        if (!active.clods[i].cleared) { drawClod(ctx, active.clods[i], active.dragClod === active.clods[i]); firstUncleared = active.clods[i]; }
      }
      if (active.phase === 'clods' && !active.dragClod && firstUncleared) {
        const ax = firstUncleared.x, ay = firstUncleared.y, off = pulse * 10;
        ctx.save(); ctx.strokeStyle = `rgba(255, 240, 178, ${0.55 + 0.35 * pulse})`; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
        ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + 24 + off, ay - 14 - off * 0.5); ctx.stroke(); ctx.setLineDash([]);
        ctx.beginPath(); ctx.moveTo(ax + 18 + off, ay - 16 - off * 0.5); ctx.lineTo(ax + 26 + off, ay - 15 - off * 0.5); ctx.lineTo(ax + 22 + off, ay - 7 - off * 0.5); ctx.stroke();
        ctx.restore();
      }
      if (active.phase === 'pull' && !active.finishing) {
        const neckX = cx, neckY = cy - 10 - active.ginsengLift;
        const hx = active.handleX, hy = active.handleY;
        const vib = active.tension > 0.85 ? Math.sin(t * 48) * (active.tension - 0.8) * 6 : 0;
        ctx.save();
        const sag = Math.max(0, 14 - active.tension * 18);
        const mx = (neckX + hx) * 0.5 + vib, my = (neckY + hy) * 0.5 + sag;
        ctx.strokeStyle = INK; ctx.lineWidth = 5.4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(neckX, neckY); ctx.quadraticCurveTo(mx, my, hx, hy); ctx.stroke();
        ctx.strokeStyle = active.tension > 1.05 ? '#ff5940' : '#e6392e'; ctx.lineWidth = 3.0;
        ctx.beginPath(); ctx.moveTo(neckX, neckY); ctx.quadraticCurveTo(mx, my, hx, hy); ctx.stroke();

        ctx.strokeStyle = active.tension > 1.05 ? '#ff4e3a' : (active.tension > 0.25 ? '#ffd46b' : '#fff3cf');
        ctx.lineWidth = 3.0;
        ctx.beginPath(); ctx.arc(hx, hy, 14 + pulse * 2.5, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * Math.max(0.08, active.pullProgress)); ctx.stroke();

        ctx.fillStyle = '#f2b844'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(hx, hy, 9.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#473124'; ctx.fillRect(hx - 2.6, hy - 2.6, 5.2, 5.2);

        if (!active.pulling) {
          const ay = hy - 22 - pulse * 7;
          ctx.strokeStyle = `rgba(255, 245, 200, ${0.65 + 0.35 * pulse})`; ctx.lineWidth = 2.8; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          ctx.beginPath(); ctx.moveTo(hx - 7, ay + 6); ctx.lineTo(hx, ay); ctx.lineTo(hx + 7, ay + 6); ctx.stroke();
        }
        ctx.restore();
      }
    }

    // ---------------------------------------------------------
    // 2) 原地采茸（爬梯杠杆撬缝 OR 双侧交替挥斧倒树）
    // ---------------------------------------------------------
    if (active.type === 'chaga') {
      const cx = active.x, cy = active.y;
      if (active.mode === 'ladder') {
        const botX = cx + 44, botY = cy + 6, topX = cx + 16, topY = cy - 126;
        ctx.save(); ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(72, 98, 134, 0.30)'; ctx.lineWidth = 10;
        ctx.beginPath(); ctx.moveTo(botX + 6, botY + 2); ctx.lineTo(topX + 12, topY + 12); ctx.stroke();

        for (let r = 1; r <= 7; r++) {
          const u = r / 8, rx = lerp(botX, topX, u), ry = lerp(botY, topY, u);
          ctx.strokeStyle = INK; ctx.lineWidth = 5.4; ctx.beginPath(); ctx.moveTo(rx - 8, ry); ctx.lineTo(rx + 8, ry); ctx.stroke();
          ctx.strokeStyle = '#df9f62'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(rx - 8, ry); ctx.lineTo(rx + 8, ry); ctx.stroke();
        }
        [-8, 8].forEach(ox => {
          ctx.strokeStyle = INK; ctx.lineWidth = 6.2; ctx.beginPath(); ctx.moveTo(botX + ox, botY); ctx.lineTo(topX + ox, topY); ctx.stroke();
          ctx.strokeStyle = '#c48148'; ctx.lineWidth = 3.0; ctx.beginPath(); ctx.moveTo(botX + ox, botY); ctx.lineTo(topX + ox, topY); ctx.stroke();
        });

        // 桦树茸本体 + 剥离菌丝拉丝效果
        const chagaX = active.chagaDetached ? active.chagaPopX : (cx + 10 + active.leverProgress * 4);
        const chagaY = active.chagaDetached ? active.chagaPopY : (cy - 118 + active.leverAngle * 3.5);
        if (!active.chagaDetached && active.leverProgress > 0.1) {
          ctx.strokeStyle = '#d48d42'; ctx.lineWidth = 1.6;
          [-4, 0, 4].forEach(oy => { ctx.beginPath(); ctx.moveTo(cx + 4, cy - 118 + oy); ctx.lineTo(chagaX - 4, chagaY + oy); ctx.stroke(); });
        }
        ctx.fillStyle = '#47342e'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.ellipse(chagaX, chagaY, 12.5, 9.5, -0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#d9883b';
        ctx.beginPath(); ctx.ellipse(chagaX + 1, chagaY, 6.2, 4.6, -0.2, 0, Math.PI * 2); ctx.fill();

        // 登顶后插入树缝的实体手绘撬棍 + 交替掰动弧形方向箭头！
        if (active.climbProgress >= 0.96 && !active.chagaDetached) {
          const px = cx + 12, py = cy - 118;
          ctx.save();
          // 剥离进度金环
          ctx.strokeStyle = '#ffe28a'; ctx.lineWidth = 3.0;
          ctx.beginPath(); ctx.arc(px, py, 19, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * Math.max(0.08, active.leverProgress)); ctx.stroke();

          ctx.translate(px, py);
          ctx.rotate(active.leverAngle);
          // 铁扁铲前端 + 红缠绳木柄
          ctx.strokeStyle = INK; ctx.lineWidth = 6.2;
          ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(38, 0); ctx.stroke();
          ctx.strokeStyle = '#d8e4f0'; ctx.lineWidth = 3.2;
          ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(14, 0); ctx.stroke();
          ctx.strokeStyle = '#cf8748'; ctx.lineWidth = 3.4;
          ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(38, 0); ctx.stroke();
          ctx.fillStyle = '#e8503e'; ctx.strokeStyle = INK; ctx.lineWidth = 2.0;
          ctx.beginPath(); ctx.arc(38, 0, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.restore();

          // 明确提示下一步应向上挑还是向下压的柔和弧形箭头（零文字！）
          const dir = active.leverTargetDir;
          const arcY = py + dir * (22 + pulse * 5);
          ctx.strokeStyle = `rgba(255, 244, 186, ${0.65 + 0.35 * pulse})`;
          ctx.lineWidth = 2.8; ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(px + 32, arcY - dir * 7); ctx.lineTo(px + 38, arcY); ctx.lineTo(px + 44, arcY - dir * 7);
          ctx.stroke();
        }

        // 梯上攀爬的 Q 版主角背影
        if (active.climbProgress > 0.04) {
          const pu = clamp(active.climbProgress, 0, 1);
          const px = lerp(botX, topX + 6, pu), py = lerp(botY - 6, topY + 26, pu);
          const climbBob = Math.sin(pu * 26) * 2.5;
          ctx.save(); ctx.translate(px, py);
          ctx.fillStyle = '#c94c3e'; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
          ctx.beginPath(); ctx.roundRect(-11, -24 + climbBob, 22, 22, 8); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#f2c15a'; ctx.beginPath(); ctx.roundRect(-10, -25 + climbBob, 20, 6, 3); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#5e4336'; ctx.beginPath(); ctx.arc(0, -32 + climbBob, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#f8f0df'; ctx.beginPath(); ctx.roundRect(-11, -33 + climbBob, 22, 5, 2.5); ctx.fill();
          const armL = Math.sin(pu * 26) * 5;
          ctx.fillStyle = '#fff3de'; ctx.strokeStyle = INK; ctx.lineWidth = 2.0;
          ctx.beginPath(); ctx.arc(-9, -22 - armL, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.beginPath(); ctx.arc(9, -22 + armL, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.restore();
        }

        if (active.climbProgress < 0.96 && !active.climbingDrag) {
          const gy = lerp(botY - 24, topY + 20, active.climbProgress) - 24 - pulse * 7;
          const gx = lerp(botX, topX, active.climbProgress);
          ctx.strokeStyle = `rgba(255, 245, 200, ${0.65 + 0.35 * pulse})`; ctx.lineWidth = 3.0; ctx.lineJoin = 'round';
          ctx.beginPath(); ctx.moveTo(gx - 8, gy + 7); ctx.lineTo(gx, gy); ctx.lineTo(gx + 8, gy + 7); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(gx - 8, gy + 15); ctx.lineTo(gx, gy + 8); ctx.lineTo(gx + 8, gy + 15); ctx.stroke();
        }
        ctx.restore();
      } else {
        // 挥斧交替落斧砍倒白桦
        const birch = sprites.heroBirch, stumpSp = sprites.stump;
        if (active.treeFalling) {
          ctx.save(); ctx.translate(cx, cy);
          const ss = stumpSp.scale * 1.02; ctx.scale(ss, ss);
          ctx.drawImage(stumpSp.canvas, -stumpSp.anchorX, -stumpSp.anchorY);
          ctx.restore();
        }
        ctx.save();
        ctx.translate(cx, cy - (active.treeFalling ? 12 : 0));
        ctx.rotate(active.treeFalling ? active.treeAngle : active.treeWobble);
        const s = birch.trunk.scale * 1.06; ctx.scale(s, s);
        ctx.drawImage(birch.trunk.canvas, -birch.trunk.anchorX, -birch.trunk.anchorY);
        ctx.globalAlpha = 0.78;
        ctx.drawImage(birch.canopy.canvas, -birch.canopy.anchorX, -birch.canopy.anchorY);
        ctx.restore();

        // 树干左右两侧真实楔形斧口
        if (!active.treeFalling) {
          if (active.rightNotch > 0) {
            const d = 5 + active.rightNotch * 4.5;
            ctx.save(); ctx.fillStyle = '#e8c48d'; ctx.strokeStyle = INK; ctx.lineWidth = 2.0;
            ctx.beginPath(); ctx.moveTo(cx + 12, cy - 31); ctx.lineTo(cx + 12 - d, cy - 24); ctx.lineTo(cx + 12, cy - 17); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
          }
          if (active.leftNotch > 0) {
            const d = 5 + active.leftNotch * 4.5;
            ctx.save(); ctx.fillStyle = '#e8c48d'; ctx.strokeStyle = INK; ctx.lineWidth = 2.0;
            ctx.beginPath(); ctx.moveTo(cx - 12, cy - 31); ctx.lineTo(cx - 12 + d, cy - 24); ctx.lineTo(cx - 12, cy - 17); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
          }

          // 当前推荐受斧侧高亮靶环（左/右交替！）
          const side = active.targetSide;
          const tx = cx + side * 24, ty = cy - 25;
          ctx.save();
          ctx.strokeStyle = active.axeJamFlash > 0 ? '#ff6a4f' : `rgba(255, 228, 138, ${0.65 + 0.35 * pulse})`;
          ctx.lineWidth = 3.0;
          ctx.beginPath(); ctx.arc(tx, ty, 14 + pulse * 4, 0, Math.PI * 2); ctx.stroke();

          // 动态卡通伐木斧（自动停在当前受斧侧或随挥斧斩下）
          const drawSide = active.axeSwing > 0 ? active.axeSide : side;
          const sw = active.axeSwing;
          const axeAng = sw > 0 ? lerp(-1.2, 0.55, 1 - sw) : (-0.75 + Math.sin(t * 4.5) * 0.14);
          ctx.translate(cx + drawSide * 38, cy - 18);
          ctx.scale(drawSide, 1);
          ctx.rotate(axeAng);
          if (sw > 0.2) {
            ctx.strokeStyle = `rgba(255, 248, 220, ${sw * 0.85})`; ctx.lineWidth = 5;
            ctx.beginPath(); ctx.arc(0, 0, 28, -1.2, 0.3); ctx.stroke();
          }
          ctx.strokeStyle = INK; ctx.lineWidth = 5.5; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-18, -22); ctx.stroke();
          ctx.strokeStyle = '#c48148'; ctx.lineWidth = 2.6;
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-18, -22); ctx.stroke();
          ctx.fillStyle = '#dde8f5'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.moveTo(-22, -26); ctx.lineTo(-10, -28); ctx.lineTo(-14, -14); ctx.lineTo(-24, -18); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.restore();
        }
      }
    }

    // ---------------------------------------------------------
    // 3) 原地敲冰取石（精准裂纹弱点晶心 + 玉石防震裂展示）
    // ---------------------------------------------------------
    if (active.type === 'stone') {
      const cx = active.x, cy = active.y, isJade = active.kind === 'jade';
      ctx.save();
      ctx.translate(cx, cy - active.gemPop);
      const sc = active.finishing ? (1.16 + Math.sin(t * 9) * 0.05) : 1.0;
      ctx.scale(sc, sc);
      const gGlow = ctx.createRadialGradient(0, 0, 4, 0, 0, 34);
      gGlow.addColorStop(0, active.coreFlash > 0 ? 'rgba(255, 110, 86, 0.72)' : (isJade ? 'rgba(130, 238, 192, 0.58)' : 'rgba(148, 198, 255, 0.52)'));
      gGlow.addColorStop(1, 'rgba(130, 238, 192, 0)');
      ctx.fillStyle = gGlow; ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = isJade ? '#4f9c7f' : '#2e3446'; ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(17, -7); ctx.lineTo(13, 14); ctx.lineTo(-12, 15); ctx.lineTo(-17, -5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = isJade ? '#9ce6c8' : '#7398c6';
      ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(11, -5); ctx.lineTo(0, 4); ctx.lineTo(-10, -4); ctx.closePath(); ctx.fill();

      // 若误砸原石核心，在玉石表面画出暗裂纹提示！
      if (active.stoneDamage > 0) {
        ctx.strokeStyle = 'rgba(30, 24, 34, 0.75)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(-6, -6); ctx.lineTo(2, 2); ctx.lineTo(9, -3);
        if (active.stoneDamage >= 2) { ctx.moveTo(2, 2); ctx.lineTo(-4, 10); }
        ctx.stroke();
      }
      ctx.restore();

      for (let i = 0; i < active.facets.length; i++) {
        const f = active.facets[i];
        if (f.broken) continue;
        ctx.save();
        ctx.translate(f.x, f.y); ctx.rotate(f.ang);
        const iceG = ctx.createLinearGradient(-f.rx, -f.ry, f.rx, f.ry);
        iceG.addColorStop(0, 'rgba(232, 248, 255, 0.90)');
        iceG.addColorStop(0.55, 'rgba(168, 218, 248, 0.84)');
        iceG.addColorStop(1, 'rgba(104, 166, 214, 0.86)');
        ctx.fillStyle = iceG; ctx.strokeStyle = '#3f6c96'; ctx.lineWidth = 2.2; ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(-f.rx * 0.9, -f.ry * 0.35); ctx.lineTo(-f.rx * 0.1, -f.ry * 0.95);
        ctx.lineTo(f.rx * 0.92, -f.ry * 0.25); ctx.lineTo(f.rx * 0.55, f.ry * 0.85); ctx.lineTo(-f.rx * 0.65, f.ry * 0.78);
        ctx.closePath(); ctx.fill(); ctx.stroke();

        // 冰面受力裂纹线指向弱点晶心
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(-f.rx * 0.4, -f.ry * 0.2); ctx.lineTo(0, 0); ctx.lineTo(f.rx * 0.35, f.ry * 0.25); ctx.stroke();
        ctx.restore();

        // 清晰闪烁的弱点晶心光点（引导精准点裂冰缝！）
        ctx.save();
        ctx.strokeStyle = `rgba(255, 244, 178, ${0.65 + 0.35 * pulse})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.arc(f.weakX, f.weakY, 6.5 + pulse * 2.5, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#fff9d6';
        ctx.beginPath(); ctx.arc(f.weakX, f.weakY, 3.0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }

    // ---------------------------------------------------------
    // 4) 新增玩法①：原地冰钓前景（浮漂 / 弹性钓竿 / 跃出细鳞鱼）
    // ---------------------------------------------------------
    if (active.type === 'icefish') {
      const cx = active.x, cy = active.y;
      if (active.phase === 'chip') {
        ctx.save();
        ctx.strokeStyle = `rgba(255, 244, 186, ${0.55 + 0.4 * pulse})`; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(cx, cy, 14 + pulse * 6, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      } else if (active.phase === 'wait') {
        // 漂浮红白手绘浮漂（黑漂时猛然沉水 + 亮起暖金鱼汛双环！）
        const bob = active.biteActive ? 7.5 : Math.sin(t * 4.5) * 2.0;
        const fx = cx, fy = cy - 4 + bob;
        ctx.save();
        // 细钓线连向右上角小短冰钓竿
        ctx.strokeStyle = 'rgba(245, 250, 255, 0.78)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(cx + 36, cy - 52); ctx.quadraticCurveTo(cx + 16, cy - 26, fx, fy - 7); ctx.stroke();

        ctx.fillStyle = '#e8483c'; ctx.strokeStyle = INK; ctx.lineWidth = 2.0;
        ctx.beginPath(); ctx.ellipse(fx, fy - 4, 4.5, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fffdf8';
        ctx.beginPath(); ctx.ellipse(fx, fy + 2, 4.2, 4.5, 0, 0, Math.PI); ctx.fill(); ctx.stroke();

        if (active.biteActive) {
          ctx.strokeStyle = `rgba(255, 224, 118, ${0.75 + 0.25 * pulse})`; ctx.lineWidth = 3.2;
          ctx.beginPath(); ctx.arc(cx, cy, 18 + pulse * 8, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.restore();
      } else if (active.phase === 'reel') {
        // 弹性冰钓线 + 手绘木柄冰钓竿手柄 + 提鱼进度弧！
        const hx = active.rodHandleX, hy = active.rodHandleY;
        const fishX = cx + Math.sin(t * 16) * (6 + active.tension * 5) * active.fishPullDir;
        const fishY = cy - active.reelProgress * 14;
        ctx.save();
        ctx.strokeStyle = INK; ctx.lineWidth = 4.0; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(fishX, fishY); ctx.quadraticCurveTo((fishX + hx) * 0.5, (fishY + hy) * 0.5 + Math.max(0, 14 - active.tension * 16), hx, hy); ctx.stroke();
        ctx.strokeStyle = active.tension > 1.05 ? '#ff5840' : '#eef8ff'; ctx.lineWidth = 2.0;
        ctx.beginPath(); ctx.moveTo(fishX, fishY); ctx.quadraticCurveTo((fishX + hx) * 0.5, (fishY + hy) * 0.5 + Math.max(0, 14 - active.tension * 16), hx, hy); ctx.stroke();

        // 提竿进度弧
        ctx.strokeStyle = active.tension > 1.05 ? '#ff4e3a' : '#8ae4ff'; ctx.lineWidth = 3.0;
        ctx.beginPath(); ctx.arc(hx, hy, 15 + pulse * 2.5, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * Math.max(0.1, active.reelProgress)); ctx.stroke();

        // 手绘木柄冰钓轮
        ctx.fillStyle = '#c98448'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(hx, hy, 9.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff1d0'; ctx.beginPath(); ctx.arc(hx, hy, 3.6, 0, Math.PI * 2); ctx.fill();

        if (!active.pulling) {
          const ay = hy - 22 - pulse * 7;
          ctx.strokeStyle = `rgba(255, 245, 200, ${0.7 + 0.3 * pulse})`; ctx.lineWidth = 2.8; ctx.lineJoin = 'round';
          ctx.beginPath(); ctx.moveTo(hx - 7, ay + 6); ctx.lineTo(hx, ay); ctx.lineTo(hx + 7, ay + 6); ctx.stroke();
        }
        ctx.restore();
      } else if (active.phase === 'celebrate') {
        if (active.caughtJade) {
          ctx.save();
          ctx.translate(cx, cy - active.fishPopY);
          const jg = ctx.createRadialGradient(0, 0, 4, 0, 0, 28);
          jg.addColorStop(0, 'rgba(130, 242, 198, 0.72)'); jg.addColorStop(1, 'rgba(130, 242, 198, 0)');
          ctx.fillStyle = jg; ctx.beginPath(); ctx.arc(0, 0, 28, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#53a88a'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.lineJoin = 'round';
          ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(15, -5); ctx.lineTo(11, 13); ctx.lineTo(-11, 14); ctx.lineTo(-15, -4); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#aef2d7'; ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(9, -4); ctx.lineTo(0, 4); ctx.lineTo(-8, -3); ctx.closePath(); ctx.fill();
          ctx.restore();
        } else {
        // 活蹦乱跳的 Q 版长白细鳞冷水鱼跃出冰窟！
        ctx.save();
        ctx.translate(cx, cy - active.fishPopY);
        ctx.rotate(active.fishJumpAngle);
        const fg = ctx.createLinearGradient(-18, -8, 18, 10);
        fg.addColorStop(0, '#5a94b8'); fg.addColorStop(0.5, '#b6e2f5'); fg.addColorStop(1, '#eef8ff');
        ctx.fillStyle = fg; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.ellipse(0, 0, 20, 9.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#6da6c8';
        ctx.beginPath(); ctx.moveTo(-17, 0); ctx.lineTo(-27, -8); ctx.lineTo(-25, 0); ctx.lineTo(-27, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#3b2f37'; ctx.beginPath(); ctx.arc(11, -2, 2.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(230, 94, 72, 0.7)';
        [[-4, -2], [2, 1], [-8, 2]].forEach(([sx, sy]) => { ctx.beginPath(); ctx.arc(sx, sy, 1.5, 0, Math.PI * 2); ctx.fill(); });
        ctx.restore();
        }
      }
    }

    // ---------------------------------------------------------
    // 5) 新增玩法②：老枯松树洞扇烟熏蜂 + 拖出琥珀雪蜜
    // ---------------------------------------------------------
    if (active.type === 'honey') {
      const hx = active.holeX, hy = active.holeY;
      // 可拖出的晶莹滴蜜蜂脾
      ctx.save();
      ctx.translate(active.combX, active.combY);
      if (active.phase === 'extract' && !active.finishing) {
        ctx.strokeStyle = `rgba(255, 224, 118, ${0.6 + 0.4 * pulse})`; ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.arc(0, 0, 17 + pulse * 3, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = '#eda134'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(0, 0, 13, 15, 0.08, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffe078';
      [[-3, -5], [4, -3], [-1, 4], [5, 5]].forEach(([ox, oy]) => { ctx.beginPath(); ctx.arc(ox, oy, 2.8, 0, Math.PI * 2); ctx.fill(); });
      ctx.restore();

      // 绕洞守巢的 Q 版小山蜂（被熏晕后渐隐飞散）
      active.bees.forEach(b => {
        if (b.gone) return;
        ctx.save();
        ctx.globalAlpha = clamp(1 - b.drowsy * 0.85, 0.15, 1);
        ctx.translate(b.x, b.y);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
        ctx.beginPath(); ctx.ellipse(-2, -4, 4.2, 2.2, -0.4, 0, Math.PI * 2); ctx.ellipse(2, -4, 4.2, 2.2, 0.4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f5be3d'; ctx.strokeStyle = INK; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.ellipse(0, 0, 5.2, 3.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(-1, -3); ctx.lineTo(-1, 3); ctx.moveTo(2, -3); ctx.lineTo(2, 3); ctx.stroke();
        ctx.restore();
      });

      // 阶段一：手绘桦树皮烟筒火折子 + 左右扇烟无字提示
      if (active.phase === 'smoke') {
        const sx = active.smokerX, sy = active.smokerY;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(-0.45);
        ctx.fillStyle = '#d9bfa0'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.roundRect(-6, -12, 12, 24, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ff7b3b'; ctx.beginPath(); ctx.ellipse(0, -12, 4.5, 2.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();

        if (!active.draggingSmoker) {
          const swing = Math.sin(t * 5) * 14;
          ctx.save();
          ctx.strokeStyle = `rgba(255, 244, 194, ${0.65 + 0.35 * pulse})`; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.arc(sx, sy, 16 + pulse * 3, 0, Math.PI * 2); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(sx - 12 + swing, sy + 22); ctx.lineTo(sx + 12 + swing, sy + 22); ctx.stroke();
          ctx.restore();
        }
      } else if (active.phase === 'extract' && !active.draggingComb && !active.finishing) {
        const ay = active.combY + 24 + pulse * 7;
        ctx.save(); ctx.strokeStyle = `rgba(255, 244, 194, ${0.7 + 0.3 * pulse})`; ctx.lineWidth = 2.8; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(active.combX - 7, ay - 6); ctx.lineTo(active.combX, ay); ctx.lineTo(active.combX + 7, ay - 6); ctx.stroke();
        ctx.restore();
      }
    }

    // ---------------------------------------------------------
    // 6) 新增玩法③：拨雪抽出冬落鹿角
    // ---------------------------------------------------------
    if (active.type === 'antler') {
      const cx = active.x, cy = active.y;
      ctx.save();
      ctx.translate(cx, cy - active.antlerLiftY);
      ctx.rotate(active.antlerAngle);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      // 骨白暖褐手绘双叉梅花鹿角
      ctx.strokeStyle = INK; ctx.lineWidth = 9.0;
      ctx.beginPath();
      ctx.moveTo(-24, 6); ctx.quadraticCurveTo(-4, -2, 22, -8);
      ctx.moveTo(-6, 1); ctx.quadraticCurveTo(-12, -16, -20, -24);
      ctx.moveTo(8, -4); ctx.quadraticCurveTo(10, -18, 18, -26);
      ctx.stroke();
      ctx.strokeStyle = '#efe2ca'; ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(-24, 6); ctx.quadraticCurveTo(-4, -2, 22, -8);
      ctx.moveTo(-6, 1); ctx.quadraticCurveTo(-12, -16, -20, -24);
      ctx.moveTo(8, -4); ctx.quadraticCurveTo(10, -18, 18, -26);
      ctx.stroke();
      ctx.restore();

      for (let i = 0; i < active.clods.length; i++) if (active.clods[i].cleared) drawClod(ctx, active.clods[i], false);
      let topClod = null;
      for (let i = 0; i < active.clods.length; i++) {
        if (!active.clods[i].cleared) { drawClod(ctx, active.clods[i], active.dragClod === active.clods[i]); topClod = active.clods[i]; }
      }
      if (active.phase === 'snow' && topClod && !active.dragClod) {
        const off = pulse * 9;
        ctx.save(); ctx.strokeStyle = `rgba(255, 240, 178, ${0.6 + 0.35 * pulse})`; ctx.lineWidth = 2.6; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(topClod.x, topClod.y); ctx.lineTo(topClod.x + 24 + off, topClod.y - 12); ctx.stroke(); ctx.restore();
      } else if (active.phase === 'lift' && !active.finishing) {
        const ay = cy - active.antlerLiftY - 28 - pulse * 7;
        ctx.save(); ctx.strokeStyle = `rgba(255, 245, 200, ${0.7 + 0.3 * pulse})`; ctx.lineWidth = 2.8; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(cx - 7, ay + 6); ctx.lineTo(cx, ay); ctx.lineTo(cx + 7, ay + 6); ctx.stroke();
        ctx.restore();
      }
    }

    // ---------------------------------------------------------
    // 7) 新增玩法④：旧营地拨雪拂霜起出铜烟锅 / 古铜钱
    // ---------------------------------------------------------
    if (active.type === 'antique') {
      const cx = active.x, cy = active.y - active.itemPopY;
      ctx.save();
      ctx.translate(cx, cy);
      if (active.variant === 'pipe') {
        // 老山客长杆铜烟锅
        ctx.strokeStyle = INK; ctx.lineWidth = 6.8; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-22, 8); ctx.lineTo(14, -8); ctx.stroke();
        ctx.strokeStyle = '#754c32'; ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.moveTo(-22, 8); ctx.lineTo(14, -8); ctx.stroke();
        ctx.fillStyle = '#d99e44'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.ellipse(16, -9, 8.5, 6.5, -0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffe59c'; ctx.beginPath(); ctx.ellipse(16, -11, 4.2, 2.2, -0.3, 0, Math.PI * 2); ctx.fill();
      } else {
        // 红绳古铜钱串
        [[-10, 4], [0, -3], [11, 5]].forEach(([ox, oy]) => {
          ctx.fillStyle = '#d99d3e'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.arc(ox, oy, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#3b261d'; ctx.fillRect(ox - 2.6, oy - 2.6, 5.2, 5.2);
        });
        ctx.strokeStyle = '#dc4436'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(-10, 4); ctx.quadraticCurveTo(0, -14, 11, 5); ctx.stroke();
      }
      // 覆盖青霜层（随拂拭逐渐消散！）
      if (active.frostLeft > 0.02) {
        ctx.globalAlpha = active.frostLeft * 0.85;
        ctx.fillStyle = '#e8f5ff';
        ctx.beginPath(); ctx.ellipse(0, 0, 26, 17, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();

      for (let i = 0; i < active.clods.length; i++) if (active.clods[i].cleared) drawClod(ctx, active.clods[i], false);
      for (let i = 0; i < active.clods.length; i++) if (!active.clods[i].cleared) drawClod(ctx, active.clods[i], active.dragClod === active.clods[i]);

      if (active.phase === 'polish' && !active.finishing) {
        const sw = Math.sin(t * 7) * 16;
        ctx.save();
        ctx.strokeStyle = `rgba(255, 240, 172, ${0.65 + 0.35 * pulse})`; ctx.lineWidth = 2.8; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(cx - 14 + sw, cy - 22); ctx.lineTo(cx + 14 + sw, cy - 22); ctx.stroke();
        ctx.restore();
      }
    }

    // ---------------------------------------------------------
    // 8) 新增玩法⑤：火山温泉硫磺晶簇（烫雾消散 + 逐根拔采晶柱）
    // ---------------------------------------------------------
    if (active.type === 'sulfur') {
      const cx = active.x, cy = active.y;
      let nextCrystal = null;
      for (let i = 0; i < active.crystals.length; i++) {
        const cr = active.crystals[i];
        if (cr.plucked) continue;
        if (!nextCrystal) nextCrystal = cr;
        ctx.save();
        ctx.translate(cx + cr.ox, cy + cr.oy - cr.pull * 24);
        ctx.rotate(cr.ang);
        const cg = ctx.createLinearGradient(-cr.w, -cr.h, cr.w, 4);
        cg.addColorStop(0, '#fff7a8');
        cg.addColorStop(0.55, '#f2cf44');
        cg.addColorStop(1, '#c8941e');
        ctx.fillStyle = cg;
        ctx.strokeStyle = active.dragCrystal === cr ? '#ffffff' : INK;
        ctx.lineWidth = 2.4; ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(-cr.w * 0.85, 4);
        ctx.lineTo(-cr.w, -cr.h * 0.68);
        ctx.lineTo(0, -cr.h);
        ctx.lineTo(cr.w, -cr.h * 0.65);
        ctx.lineTo(cr.w * 0.82, 4);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        // 晶柱高光棱
        ctx.fillStyle = 'rgba(255, 254, 224, 0.72)';
        ctx.beginPath(); ctx.moveTo(-cr.w * 0.35, -cr.h * 0.62); ctx.lineTo(0, -cr.h * 0.90); ctx.lineTo(cr.w * 0.25, -cr.h * 0.56); ctx.lineTo(0, -4); ctx.closePath(); ctx.fill();
        ctx.restore();
      }

      // 阶段一：厚暖白硫磺蒸汽覆罩 + 左右轻扇无字提示
      if (active.phase === 'steam') {
        ctx.save();
        ctx.globalAlpha = clamp(active.steamHeat * 0.86, 0.12, 0.86);
        const sg = ctx.createRadialGradient(cx, cy - 12, 6, cx, cy - 12, 48);
        sg.addColorStop(0, 'rgba(255, 253, 240, 0.96)');
        sg.addColorStop(0.65, 'rgba(226, 244, 246, 0.72)');
        sg.addColorStop(1, 'rgba(226, 244, 246, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath(); ctx.arc(cx, cy - 12, 48, 0, Math.PI * 2); ctx.fill();
        ctx.restore();

        const sw = Math.sin(t * 6.5) * 18;
        ctx.save();
        ctx.strokeStyle = `rgba(255, 245, 190, ${0.65 + 0.35 * pulse})`; ctx.lineWidth = 2.8; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(cx - 16 + sw, cy - 34); ctx.lineTo(cx + 16 + sw, cy - 34); ctx.stroke();
        ctx.restore();
      } else if (active.phase === 'pluck' && nextCrystal && !active.dragCrystal && !active.finishing) {
        const ax = cx + nextCrystal.ox;
        const ay = cy + nextCrystal.oy - nextCrystal.h - 14 - pulse * 7;
        ctx.save();
        ctx.strokeStyle = `rgba(255, 245, 195, ${0.7 + 0.3 * pulse})`; ctx.lineWidth = 2.8; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(ax - 7, ay + 6); ctx.lineTo(ax, ay); ctx.lineTo(ax + 7, ay + 6); ctx.stroke();
        ctx.restore();
      }
    }

    drawParticles(ctx, active.particles);
  }

  NS.Harvest = {
    setWorldHooks,
    isActive,
    getCameraOverride,
    hidesHeroBirch,
    hidesGroundPlayer,
    cancel,
    startGinseng,
    startChaga,
    startStone,
    startIceFish,
    startHoney,
    startAntler,
    startAntique,
    startSulfur,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    update,
    drawGroundLayer,
    drawForegroundLayer
  };
})(window.Changbai2D);
